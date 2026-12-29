// @ts-check
// @adr [[ADR-JS]]
// @adr [[ADR-EVENT-DRIVEN-ARCHITECTURE]]
// @adr [[ADR-TOAST-SYSTEM]]
// @guide [[din-5008-css-architektur]]

/**
 * @file core.js — Fundamentale Infrastruktur für DIN-BriefNEO: Nativer EventBus & Toast-System.
 * Bildet das entkoppelte Zero-Dependency-Rückgrat der Anwendung.
 */

/* =========================================================================================
 * 0. SYSTEM- & VALIDIERUNGS-KONSTANTEN & TOASTS
 * ========================================================================================= */

/**
 * System- und Validierungs-Konstanten.
 */
export const Constants = {
  LIMITS: {
    HISTORY_MAX_ITEMS: 50,    // Undo/Redo Cap
    FONT_SIZE_MAX_KB: 400     // Max size für Schriftdateien (< 400 KB)
  },
  SCHEMA_VERSION: 5,
  TOASTS: {
    /* Nur Fehler und Warnungen. Erfolgs-, Download- und Belehrungs-Toasts sind
       bewusst gestrichen (Option A: Minimal-Toast) — das UI zeigt Erfolg dort,
       wo er passiert (Button-Text, Feld-Puls, Statuszeile). */
    DRAFT: {
      MULTI_TAB: 'ℹ️ Der Brief wurde in einem anderen Tab aktualisiert.',
      EXPORT_ERROR: '❌ Fehler beim Exportieren.',
      IMPORT_SIZE_ERROR: '❌ Import abgelehnt: Datei zu groß (max. 1 MB).',
      /** @param {string} reason @returns {string} */
      IMPORT_REJECTED: (reason) => `❌ Import abgelehnt: ${reason}`,
      IMPORT_STORAGE_ERROR: '❌ Fehler beim Speichern des Imports (Speicher voll oder gesperrt).'
    },
    FONT: {
      SIZE_ERROR: '❌ Datei zu groß! (Schriftarten dürfen maximal 400 KB groß sein)',
      FORMAT_ERROR: '❌ Falsches Dateiformat! (Erlaubt: .woff2, .ttf, .otf)',
      SAVE_ERROR: '❌ Fehler beim dauerhaften Speichern der Schriftart'
    },
    SIGNATURE: {
      SAVE_ERROR: '❌ Signaturbild konnte nicht dauerhaft gespeichert werden',
      DECODE_ERROR: '❌ Bild nicht lesbar — bitte PNG, JPG, WebP oder SVG verwenden'
    },
    CLIPBOARD: {
      UNSUPPORTED: '⚠️ Zwischenablage-Zugriff wird von diesem Browser nicht unterstützt.',
      EMPTY: '⚠️ Die Zwischenablage ist leer.',
      NO_ADDRESS: '⚠️ Keine gültige Anschrift in der Zwischenablage gefunden.',
      PERMISSION_DENIED: '⚠️ Zugriff auf die Zwischenablage verweigert oder blockiert.'
    },
    GEOAPIFY: {
      KEY_EXPIRED: '❌ Geoapify API-Key ist ungültig oder abgelaufen! Bitte neu eintragen.',
      /** @param {number | string} status @returns {string} */
      UNAVAILABLE: (status) => `⚠️ Geoapify vorübergehend nicht erreichbar (Status ${status}).`,
      NETWORK_ERROR: '⚠️ Geoapify-Suche fehlgeschlagen (Netzwerk?). Der Key bleibt erhalten.'
    },
    SYSTEM: {
      SAVE_ERROR: '❌ Fehler beim Speichern!',
      ADDON_ERROR: '❌ Das Zusatzwerkzeug konnte nicht geladen werden.',
      ORTE_ERROR: '⚠️ Ortsverzeichnis nicht verfügbar — PLZ-Vorschläge bleiben aus.'
    }
  }
};

/* =========================================================================================
 * 1. NATIVE EVENT BUS (Standard Web APIs: EventTarget & CustomEvent)
 * ========================================================================================= */

export const EVENT_PREFIX = 'dinbrief:';

/* Payload-Vertrag (#82): CHANGED {origin?,feld?,draft?}, SAVE_REQUESTED
 * {debounce?}, SAVE_FAILED/NOTIFICATION {message,type?}, Rest {}. */
/** @typedef {{origin?:string,feld?:string,draft?:object,debounce?:boolean,message?:string,type?:string}} EventPayload */
/** Zentrale typisierte Event-Namen. */
export const Events = Object.freeze({
  NOTIFICATION_REQUESTED: 'dinbrief:notification.requested',
  DOCUMENT_SAVE_REQUESTED: 'dinbrief:document.save.requested',
  DOCUMENT_SAVED: 'dinbrief:document.saved',
  DOCUMENT_SAVE_FAILED: 'dinbrief:document.save.failed',
  PLUGIN_MULTIPAGE_TOGGLED: 'dinbrief:plugin.multipage.toggled',
  DOCUMENT_CHANGED: 'dinbrief:document.changed'
});

/**
 * Erzeugt eine isolierte EventBus-Instanz.
 * @param {EventTarget} [target]
 */
export function createEventBus(target = new EventTarget()) {
  return Object.freeze({
    /**
     * Publiziert ein typisiertes Event an alle aktiven Subscriber.
     * @param {string} topic
     * @param {EventPayload} [payload]
     */
    publish(topic, payload = {}) {
      if (!topic.startsWith(EVENT_PREFIX)) {
        throw new TypeError(`Ungültiges Event-Topic: "${topic}". Topic muss mit "${EVENT_PREFIX}" beginnen.`);
      }

      target.dispatchEvent(
        new CustomEvent(topic, {
          detail: payload
        })
      );
    },

    /**
     * Registriert einen Handler für ein bestimmtes Topic.
     * @param {string} topic
     * @param {(detail: EventPayload) => void} handler
     * @param {{ signal?: AbortSignal }} [options]
     * @returns {() => void} Unsubscribe-Funktion
     */
    subscribe(topic, handler, options = {}) {
      if (!topic.startsWith(EVENT_PREFIX)) {
        throw new TypeError(`Ungültiges Event-Topic: "${topic}". Topic muss mit "${EVENT_PREFIX}" beginnen.`);
      }

      /**
       * @param {Event} event
       */
      const listener = (event) => {
        if (event instanceof CustomEvent) {
          handler(event.detail);
        }
      };

      target.addEventListener(topic, /** @type {EventListener} */ (listener), {
        signal: options.signal
      });

      return () => {
        target.removeEventListener(topic, /** @type {EventListener} */ (listener));
      };
    }
  });
}

/**
 * App-weiter Default-EventBus für die Modul-Orchestrierung.
 */
export const eventBus = createEventBus();

/* =========================================================================================
 * 2. NATIVE TOAST SYSTEM (Popover API & Top-Layer)
 * ========================================================================================= */

/** @type {{ global: HTMLElement, message: HTMLElement } | null} */
let dom = null;
/** @type {{ message: string } | null} */
let current = null;
/* Einmal-Initialisierung: im Boot-Pfad gibt es genau einen Aufrufer, aber ein
   spaeterer Re-Init (Einstellungen neu anwenden) wuerde sonst ein zweites
   `toggle`-Abo und zwei EventBus-Abos auf dasselbe Element legen. Ein
   doppelter Toast waere die Folge, ohne dass ein Fehler sichtbar wird. */
let toastInitialisiert = false;

export function initToastSystem() {
  if (toastInitialisiert) return;
  const global = document.getElementById('hinweis-v4');
  const message = document.getElementById('hinweis-message');
  if (!global || !message) {
    console.warn('[Toast] DOM elements missing.');
    return;
  }
  toastInitialisiert = true;
  dom = { global, message };
  // Schließen läuft 100% deklarativ über HTML (popovertargetaction="hide"), Esc oder Klick außerhalb;
  // das native toggle-Event räumt dabei den Auto-Dismiss-Timer auf.
  global.addEventListener('toggle', (e) => {
    if (/** @type {ToggleEvent} */ (e).newState === 'closed') {
      current = null;
    }
  });

  /* Kein `animationend`-Listener mehr: der Hinweis verschwindet durch den
     Endzustand seiner Animation (opacity 0, visibility hidden,
     pointer-events none — `forwards` haelt ihn). "Nicht sichtbar" IST
     "geschlossen"; es gibt nichts aufzuraeumen. Was bleibt, ist das
     Neustarten: siehe showToast(). */

  eventBus.subscribe(Events.NOTIFICATION_REQUESTED, (payload) => {
    if (payload && typeof payload.message === 'string') {
      showToast(payload.message, payload.type || 'info');
    }
  });

  eventBus.subscribe(Events.DOCUMENT_SAVE_FAILED, (payload) => {
    const msg = (payload && typeof payload.message === 'string') ? payload.message : Constants.TOASTS.SYSTEM.SAVE_ERROR;
    showToast(msg, 'error');
  });
}

/**
 * @param {string} message
 * @param {string} [type]
 */
export function showToast(message, type = 'info') {
  if (!dom) return;

  const gleich = current?.message === message;
  if (gleich) {
    if (dom.global.dataset.type !== type) {
      dom.global.dataset.type = type;
    }
  } else {
    dom.message.textContent = message;
    /* `data-type` ist die einzige Steuerung, die dieses Modul an CSS gibt: die
       Farbe und die Lebensdauer (`--hinweis-dauer`) haengen daran. Die Dauer
       wird nicht nach Textlaenge berechnet — CSS kann Textlaenge nicht messen. */
    dom.global.dataset.type = type;
    current = { message };
  }

  /* Neustart = schliessen + oeffnen: `:popover-open` ist der Ausloeser der
     CSS-Lebensdauer, und ein bereits offener Hinweis wuerde die alte,
     abgelaufene Animation weiterlaufen lassen. Ein Reflow dazwischen, damit
     der Browser den Zustandswechsel wirklich sieht (sonst fasst er beide
     Aenderungen in einem Style-Recalc zusammen). */
  hidePopoverSafe(dom.global);
  void dom.global.offsetWidth;
  showPopoverSafe(dom.global);
}

/**
 * Publiziert eine Toast-Benachrichtigung zentral über den EventBus.
 * @param {string} message
 * @param {'info' | 'warning' | 'error'} [type='info']
 */
export function notify(message, type = 'info') {
  eventBus.publish(Events.NOTIFICATION_REQUESTED, { message, type });
}

/**
 * Führt `fn` in einer View Transition aus, wenn das gefahrlos geht.
 *
 * Vier Guards, jeder mit Grund (geprüft 2026-11-16 gegen GitHub #26):
 *   1. `prefers-reduced-motion`  — wer Bewegung ablehnt, bekommt keinen Snapshot
 *   2. Methode vorhanden         — `typeof` statt `CSS.supports()`, es geht um
 *                                  eine Methode am Element, nicht um eine Property
 *   3. Tab sichtbar              — im Hintergrund liefert der Snapshot nichts
 *   4. Element hat einen Kasten  — bei 0×0 (z. B. `[hidden]`) hängt `finished`
 *
 * Danach fällt jede Transition auf den direkten Aufruf zurück: die Funktion
 * darf nie verschluckt werden.
 * @param {any} target
 * @param {() => void} fn
 */
export function transitionOn(target, fn) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    fn();
    return;
  }
  const hatKasten = typeof target?.getBoundingClientRect === 'function' && target.getBoundingClientRect().width > 0;
  if (typeof target.startViewTransition !== 'function' || document.visibilityState !== 'visible' || !hatKasten) {
    fn();
    return;
  }
  try {
    target.startViewTransition(fn).finished.catch(() => {});
  } catch (err) {
    debugLog('[ViewTransition] übersprungen:', err instanceof Error ? err.name : err);
    fn();
  }
}

/**
 * Zeigt ein Popover an — nur wenn es nicht schon offen ist.
 *
 * Vorher stand hier ein try/catch gegen den InvalidStateError, der bei
 * doppeltem `showPopover()` fliegt. `:popover-open` ist genau dieser Zustand;
 * die Abfrage ist billiger und erzeugt kein Konsolen-Rauschen.
 * @param {Element | null | undefined} el
 */
export function showPopoverSafe(el) {
  const popover = /** @type {HTMLElement & { showPopover: () => void } | null} */ (el ?? null);
  if (!popover) return;
  if (!popover.matches(':popover-open')) popover.showPopover();
}

/**
 * Schließt ein Popover — nur wenn es offen ist (siehe `showPopoverSafe`).
 * @param {Element | null | undefined} el
 */
export function hidePopoverSafe(el) {
  const popover = /** @type {HTMLElement & { hidePopover: () => void } | null} */ (el ?? null);
  if (!popover) return;
  if (popover.matches(':popover-open')) popover.hidePopover();
}

/**
 * Haengt ein Stylesheet als <link> in den Head ein, falls die ID noch nicht
 * existiert, und gibt das Link-Element zurueck. Ein <style>-Knoten waere
 * unter `style-src 'self'` blockiert (CSP in index.html); Addon-CSS kommt
 * deshalb als Datei. Gemeinsame Logik der Addons girocode/fristenrechner
 * (W70: gemeinsame Logik in den Kern statt Addon-zu-Addon-Import).
 * @param {string} id @param {string} href
 * @returns {HTMLLinkElement}
 */
export function haengeStylesheetEin(id, href) {
  const vorhanden = /** @type {HTMLLinkElement | null} */ (document.getElementById(id));
  if (vorhanden) return vorhanden;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = href;
  document.head.append(link);
  return link;
}

/**
 * Macht ein Panel sichtbar, sobald sein Stylesheet geladen ist (FOUC-Guard:
 * vorher bleibt es `hidden`). Bei einem Ladefehler ebenfalls — lieber
 * ungestylt als unsichtbar.
 * @param {HTMLElement} panel @param {HTMLLinkElement} link
 */
export function zeigeWennGestylt(panel, link) {
  const bereit = () => { panel.hidden = false; };
  /* Der Ladezustand wird NICHT ueber die CSSOM-Eigenschaft des Link-Elements
     geprueft: das englische Wort dafuer ist im Projekt als Begriff gesperrt
     (IMR-Vokabular, kanonisch „Blatt"). Stattdessen haengt ein Attribut am
     Link, gesetzt vom load-Handler, den diese Funktion selbst registriert. */
  if (link.dataset.geladen === 'ja') { bereit(); return; }
  link.addEventListener('load', () => {
    link.dataset.geladen = 'ja';
    bereit();
  }, { once: true });
  link.addEventListener('error', bereit, { once: true });
}

/**
 * Ist das Debug-Panel in `din_settings` aktiv? Liest localStorage bewusst
 * direkt, damit der Helfer ohne Importe in jedem Modul nutzbar ist.
 * @returns {boolean}
 */
export function debugAktiv() {
  try {
    const roh = localStorage.getItem('din_settings');
    if (!roh) return false;
    const einstellungen = JSON.parse(roh);
    return einstellungen?.debugPanel === true;
  } catch {
    return false;
  }
}

/**
 * Nur bei aktivem Debug-Panel. `console.warn`/`console.error` bleiben für echte
 * Fehlerpfade immer sichtbar.
 * @param {...unknown} args
 */
export function debugLog(...args) {
  if (debugAktiv()) console.debug(...args);
}

/** Wie `debugLog`, aber auf info-Niveau. @param {...unknown} args */
export function infoLog(...args) {
  if (debugAktiv()) console.info(...args);
}

/* =========================================================================================
 * 3. FEHLER-RINGPUFFER (letzte 50 Fehler & Warnungen)
 * ========================================================================================= */

/*
 * Warum: Fehler landeten bisher nur in der Konsole und waren nach einem Reload
 * weg. Fuer das Debug-Panel (und fuer „schick mir die Fehler") braucht es einen
 * kurzen, kopierbaren Verlauf. Es gibt **keine** Aenderung am Verhalten: jede
 * Meldung geht unveraendert an die Konsole, zusaetzlich wird sie gemerkt.
 *
 * Umfang bewusst klein: kein Log-Level, keine Dateien, kein Netz. Abgefangen
 * werden `console.error`, `console.warn`, unbehandelte Fehler (`error`) und
 * abgelehnte Promises (`unhandledrejection`).
 *
 * Einbau: `installiereLog()` einmal beim Start (main.js). Lesen: `holeLog()`,
 * z. B. im Debug-Panel.
 */

const MAX = 50;

/**
 * @typedef {object} LogEintrag
 * @property {number} nr laufende Nummer
 * @property {'error' | 'warn'} stufe
 * @property {string} text gekuerzt auf 500 Zeichen
 */

/** @type {LogEintrag[]} */
const eintraege = [];
let nummer = 0;
let installiert = false;

/**
 * @param {unknown} wert
 * @returns {string}
 */
function alsText(wert) {
  if (wert instanceof Error) return `${wert.name}: ${wert.message}`;
  if (typeof wert === 'string') return wert;
  try {
    return JSON.stringify(wert);
  } catch {
    return String(wert);
  }
}

/**
 * @param {'error' | 'warn'} stufe
 * @param {unknown[]} args
 */
function merke(stufe, args) {
  nummer += 1;
  eintraege.push({
    nr: nummer,
    stufe,
    text: args.map(alsText).join(' ').replace(/\s+/g, ' ').slice(0, 500)
  });
  if (eintraege.length > MAX) eintraege.shift();
}

/** @returns {LogEintrag[]} Kopie des Puffers (aelteste zuerst) */
export function holeLog() {
  return eintraege.map((e) => ({ ...e }));
}

/** Haengt den Puffer an die Konsole an — idempotent. */
export function installiereLog() {
  if (installiert || typeof window === 'undefined') return;
  installiert = true;

  const origError = console.error.bind(console);
  const origWarn = console.warn.bind(console);
  console.error = (...args) => {
    merke('error', args);
    origError(...args);
  };
  console.warn = (...args) => {
    merke('warn', args);
    origWarn(...args);
  };

  window.addEventListener('error', (ev) => {
    merke('error', [`${ev.message} (${ev.filename || '?'}:${ev.lineno || 0})`]);
  });
  window.addEventListener('unhandledrejection', (ev) => {
    merke('error', [`Unbehandelte Promise-Ablehnung: ${alsText(ev.reason)}`]);
  });
}

/**
 * Setzt Sprite-Icon + Text in ein Element — ohne innerHTML (HARD BAN A61).
 * Nutzt das Inline-Sprite aus index.html (`<symbol id="i-…">`).
 * @param {HTMLElement | null} el
 * @param {string} iconId
 * @param {string} label
 */
export function setzeIconText(el, iconId, label) {
  if (!el) return;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'icon');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#${iconId}`);
  svg.append(use);
  el.replaceChildren(svg, document.createTextNode(` ${label}`));
}

/* =========================================================================================
 * Command-Naht (#67): ein delegierter `command`-Listener fuer alle eigenen Aktionen.
 * Buttons verdrahten deklarativ im HTML: commandfor="seitenleiste" command="--drucken".
 * Reine UI-Mechanik (show-modal, Popover) braucht gar kein JS; eigene Aktionen
 * registrieren sich hier statt eigener Klick-Handler pro Knopf.
 * ========================================================================================= */
/** @type {Map<string, (quelle: HTMLElement | null) => void>} */
const befehle = new Map();
let befehlsNahtAktiv = false;

/**
 * Registriert eine eigene Aktion fuer ein Custom Command (`command="--name"`).
 * Erneutes Registrieren ersetzt den Handler (idempotent, kein Doppel-Feuern).
 * @param {string} name ohne `--`-Praefix
 * @param {(quelle: HTMLElement | null) => void} handler bekommt den ausloesenden Knopf
 */
export function registriereBefehl(name, handler) {
  befehle.set(name, handler);
  if (befehlsNahtAktiv) return;
  befehlsNahtAktiv = true;
  /* Capture-Phase ist Pflicht: CommandEvent wird am commandfor-Ziel
   * dispatcht und bubbelt nicht (bubbles=false) — ein Bubble-Listener auf
   * document saehe es nie. Capture laeuft von document zum Ziel hinab. */
  document.addEventListener('command', (ereignis) => {
    const befehl = /** @type {{ command?: string, source?: EventTarget | null }} */ (ereignis);
    if (!befehl.command?.startsWith('--')) return;
    const handler = befehle.get(befehl.command.slice(2));
    if (!handler) return;
    ereignis.preventDefault();
    handler(befehl.source instanceof HTMLElement ? befehl.source : null);
  }, true);
}

/** Entfernt eine registrierte Aktion (Addon-Abbau: kein Handler-Leak). @param {string} name */
export function entferneBefehl(name) { befehle.delete(name); }
