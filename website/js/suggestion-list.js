// @ts-check
// @adr [[ADR-JS]] {Vorschlagsliste}
// @guide [[din-5008-css-architektur]]

/**
 * @file suggestion-list.js — EIN Bedien-Gerüst für Vorschlagslisten.
 *
 * Warum: PLZ-Liste, Straßen-Liste, Anrede-Liste und die Anschrift-Suche
 * brauchten jeweils dieselbe Mechanik (bauen, klicken, Pfeile, Enter, Escape,
 * Blur) — vier Kopien mit eigenen Feinheiten. Dieser Helfer macht daraus eine
 * Stelle; die Listen liefern nur noch Inhalt und die Aktion beim Klick.
 *
 * Bewusst NICHT hier: die PLZ-Liste (Farben je Stadtteil, Ausklappen von
 * Städten, Firmen-Badges) — die hat echte Fachlogik, kein Gerüst.
 *
 * BEDIENMUSTER (woran sich das Geraet orientiert):
 *  - **WAI-ARIA Combobox/Listbox**: `role=option`, `aria-selected`,
 *    `aria-expanded`; Auswahl NUR durch explizite Aktion (Klick/Enter).
 *  - **Light Dismiss** der Popover-API: Klick ausserhalb und Esc schliessen von
 *    selbst; `blur` behandeln wir zusaetzlich, weil ein Auto-Popover beim
 *    Wegtabben offen bliebe.
 *  - **Expliziter Zustand statt Hover**: Hover ist keine Auswahl (Vorgabe
 *    2026-11-22) — deshalb keine Vorauswahl ohne Interaktion.
 *
 * Verhalten (einheitlich für alle Nutzer dieses Helfers):
 *  - Öffnen per Klick (nicht per Fokus: ein Klick löst focus aus und gilt für
 *    einen auto-Popover als "außerhalb" — er würde sofort wieder schließen)
 *  - Tippen hält die Liste offen und aktualisiert den Inhalt
 *  - Pfeil ↑/↓ wählt, Enter übernimmt, Escape schließt bis zum nächsten Klick
 *  - Blur schließt
 */

import { hidePopoverSafe, showPopoverSafe } from './core.js';

/** 20 mm = 75,6 px bei 96 dpi (DIN 5008 Blattrand, gemessen 2026-11-22). */
export const BLATTRAND_PX = 76;

/**
 * Reine Rechnung: wie hoch darf eine Liste unter `oben` werden?
 * Bezug ist AUSSCHLIESSLICH das Blatt (Vorgabe 2026-11-22: "das dropdown soll
 * absolut zu din a4 seite sein, zu nichts anderem - die din a4 seite ist der
 * arbeitsbereich"). Das Fenster ist nur der Notbezug, wenn es kein Blatt gibt.
 * @param {{ oben: number, blattUnten?: number, viewportUnten: number, rand?: number }} lage
 * @returns {number} nutzbare Hoehe in px (mindestens 220)
 */
export function satzspiegelHoehe({ oben, blattUnten, viewportUnten, rand = BLATTRAND_PX }) {
  /* Kein min(Fenster, Blatt) mehr: das Fenster hat hier nichts zu melden.
     Liegt der Blatt-Unterrand ausserhalb des Sichtbereichs, reicht die Liste
     dorthin - beim Scrollen folgt sie dem Feld. */
  const unten = blattUnten ?? viewportUnten;
  return Math.max(220, unten - rand - oben - 8);
}

/**
 * Setzt die Hoehe einer Vorschlagsliste so, dass sie bis 20 mm vor den
 * Blatt-Unterrand reicht (Blatt = `#kern`). Wird nicht geklemmt, wenn die
 * Liste kuerzer ist — `max-height` deckelt nur.
 *
 * Bezugsrahmen ist der **Satzspiegel** (DIN 5008: 25 mm links, 20 mm rechts,
 * 20 mm unten), nicht das Browserfenster — Vorgabe 2026-11-22: "die DIN-A4-Seite
 * ist der Arbeitsbereich".
 * @param {HTMLElement} popover
 * @param {HTMLElement} feldEl Ankerfeld (die Liste haengt darunter)
 */
export function klemmeAnSatzspiegel(popover, feldEl) {
  if (!popover || !feldEl) return;
  const feldRect = feldEl.getBoundingClientRect();
  const blatt = document.getElementById('kern')?.getBoundingClientRect();
  /* Unterkante der ERSTEN Seite, nicht von #kern: im Mehrseiten-Modus ist
     #kern ein Multicol-Container ueber alle Seiten (column-wrap: wrap), seine
     Unterkante liegt dann auf Seite 2, 3, ... A4 ist 210 x 297 mm, also
     laesst sich die Seitenhoehe aus der Breite ableiten. */
  const ersteSeiteUnten = blatt ? blatt.top + (blatt.width * 297) / 210 : undefined;
  const hoehe = satzspiegelHoehe({
    /* 4 px = Abstand des Popovers zum Feld (margin-top: var(--space-xs)). */
    oben: feldRect.bottom + 4,
    blattUnten: ersteSeiteUnten,
    viewportUnten: window.innerHeight
  });
  popover.style.maxHeight = `${Math.round(hoehe)}px`;
}

/**
 * Verbindet ein Feld mit seiner Vorschlagsliste nach dem WAI-ARIA-Combobox-
 * Muster (APG „Combobox with Listbox Popup"). Vier Angaben gehoeren dazu:
 * `role="combobox"` am Feld, `aria-controls` auf die Liste, `aria-expanded`
 * fuer offen/geschlossen und `aria-activedescendant` fuer die markierte Zeile.
 *
 * Ohne `role="combobox"` ignoriert ein Screenreader `aria-expanded` am
 * Textfeld und liest die Liste nie vor — die Pfeiltasten bewegen dann eine
 * Auswahl, die nur farblich sichtbar ist (Befund 2026-12-14).
 * @param {HTMLElement} feld
 * @param {HTMLElement} popover
 */
export function verbindeCombobox(feld, popover) {
  if (!popover.id) return;
  feld.setAttribute('role', 'combobox');
  feld.setAttribute('aria-autocomplete', 'list');
  feld.setAttribute('aria-controls', popover.id);
  if (!feld.hasAttribute('aria-expanded')) feld.setAttribute('aria-expanded', 'false');
}

/**
 * Meldet die markierte Zeile, OHNE den Fokus aus dem Feld zu nehmen — genau
 * dafuer ist `aria-activedescendant` da. Ohne ID wird die Angabe entfernt.
 * @param {HTMLElement} feld
 * @param {HTMLElement | null | undefined} li
 */
export function markiereAktiv(feld, li) {
  if (li?.id) feld.setAttribute('aria-activedescendant', li.id);
  else feld.removeAttribute('aria-activedescendant');
}

/**
 * @typedef {object} Vorschlag
 * @property {string} text        Haupttext, z. B. "Kettelerstraße 5"
 * @property {string} [zusatz]    Zusatz, z. B. "· 53844 Troisdorf"
 * @property {any} [wert]         Nutzlast fuer `beiWahl` (Standard: text)
 * @property {string} [gruppe]    Optional: Farbgruppe (data-gruppe im li)
 */

/**
 * Standard-Zeichner: eine Zeile `text` plus optionaler `zusatz`.
 * `optionen.aktuell` markiert den passenden Eintrag, `optionen.hinweis`
 * erscheint als nicht waehlbare Zeile (0 Treffer).
 * @param {Vorschlag[]} liste
 * @param {HTMLElement} popover
 * @param {Record<string, any>} optionen
 */
function standardZeichne(liste, popover, optionen) {
  if (!liste.length && optionen.hinweis) {
    const li = document.createElement('li');
    li.className = 'suggestion-hint';
    li.textContent = String(optionen.hinweis);
    popover.appendChild(li);
    return;
  }
  const aktuell = String(optionen.aktuell || '').trim();
  liste.forEach((v, index) => {
    const li = document.createElement('li');
    li.className = 'suggestion-item';
    li.dataset.typ = v.gruppe ? 'stadt' : 'adresse';
    if (v.gruppe) li.dataset.gruppe = v.gruppe;
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', v.text === aktuell ? 'true' : 'false');
    li.dataset.index = String(index);

    const main = document.createElement('span');
    main.className = 'suggestion-main';
    const text = document.createElement('span');
    text.className = 'city-val';
    text.textContent = v.text;
    main.appendChild(text);
    if (v.zusatz) {
      const zusatz = document.createElement('span');
      zusatz.className = 'city-sub';
      zusatz.textContent = v.zusatz;
      main.appendChild(zusatz);
    }
    li.appendChild(main);
    popover.appendChild(li);
  });
}

/**
 * EIN Bedien-Geruest fuer alle Vorschlagslisten: ARIA, Pfeile/Enter/Escape/Tab,
 * Blur, Klick-Delegation, Oeffnen/Schliessen. Das Zeichnen der Zeilen kommt aus
 * `cfg.zeichne`; die Fachlogik (was passiert bei Auswahl) aus `cfg.beiWahl`.
 *
 * `cfg.felder` erlaubt mehrere Comboboxen auf EINEM Popover (PLZ/Firma/Absender).
 * `cfg.umlauf` laesst die Pfeile am Ende weiterlaufen (PLZ-Liste).
 * `cfg.beiWahl` gibt `true` zurueck, wenn die Liste offen bleiben soll
 * (Stadt -> PLZ-Unterliste); sonst schliesst das Geruest.
 *
 * @param {object} cfg
 * @param {HTMLElement | string | null} [cfg.feld]
 * @param {(HTMLElement | string | null)[]} [cfg.felder]
 * @param {string | HTMLElement} cfg.popover
 * @param {(liste: any[], popover: HTMLElement, optionen: Record<string, any>) => void} [cfg.zeichne]
 * @param {(v: any, ctx: { feld: HTMLElement, meta: Record<string, any> }) => boolean | void} [cfg.beiWahl]
 * @param {() => void} [cfg.beiEscape]
 * @param {() => void} [cfg.nachWahl]
 * @param {(popover: HTMLElement, feld: HTMLElement) => void} [cfg.groesse]
 * @param {boolean} [cfg.umlauf]
 * @returns {{ rendere: (liste: any[], optionen?: Record<string, any>) => void, schliessen: () => void, leeren: () => void, zerstoeren: () => void }}
 */
export function verbindeListe(cfg) {
  const roh = cfg.felder || (cfg.feld ? [cfg.feld] : []);
  /** @type {HTMLElement[]} */
  const felder = [];
  for (const f of roh) {
    const el = typeof f === 'string' ? document.getElementById(f) : f;
    if (el instanceof HTMLElement) felder.push(el);
  }
  const popover =
    typeof cfg.popover === 'string' ? document.getElementById(cfg.popover) : cfg.popover;
  if (!felder.length || !(popover instanceof HTMLElement)) {
    return { rendere: () => {}, schliessen: () => {}, leeren: () => {}, zerstoeren: () => {} };
  }
  for (const f of felder) verbindeCombobox(f, popover);

  /** @type {any[]} */
  let eintraege = [];
  /** @type {Record<string, any>} */
  let meta = {};
  /** @type {HTMLElement | null} */
  let letzterTraeger = null;

  const feldAktiv = () => {
    const fokus = felder.find((f) => f === document.activeElement);
    return fokus || letzterTraeger || felder[0];
  };
  const waehlbar = () =>
    /** @type {HTMLElement[]} */ ([...popover.querySelectorAll('li[data-index]')]);

  /**
   * @param {HTMLElement[]} items
   * @param {number} index
   * @param {HTMLElement} [traeger]
   */
  const markiere = (items, index, traeger) => {
    items.forEach((li, i) => {
      li.setAttribute('aria-selected', String(i === index));
    });
    markiereAktiv(traeger || feldAktiv(), items[index]);
  };

  const schliessen = () => {
    hidePopoverSafe(popover);
    for (const f of felder) {
      f.setAttribute('aria-expanded', 'false');
      f.removeAttribute('aria-activedescendant');
    }
  };

  /** @param {any} v @param {HTMLElement} [traeger] */
  const waehle = (v, traeger) => {
    const ziel = traeger || feldAktiv();
    const weiter = cfg.beiWahl?.(v, { feld: ziel, meta });
    if (weiter === true) return; // Unterliste: Liste bleibt offen
    schliessen();
    cfg.nachWahl?.();
  };

  /**
   * @param {any[]} liste
   * @param {Record<string, any>} [optionen]
   */
  const rendere = (liste, optionen = {}) => {
    eintraege = Array.isArray(liste) ? liste : [];
    meta = optionen;
    popover.replaceChildren();
    for (const f of felder) f.removeAttribute('aria-activedescendant');
    const zeichne = cfg.zeichne || standardZeichne;
    zeichne(eintraege, popover, optionen);
    const rows = waehlbar();
    rows.forEach((li, i) => {
      if (popover.id) li.id = `${popover.id}-opt-${i}`;
    });
    /* Kein automatisches aria-activedescendant beim Neuaufbau: die alte Zeile
       ist ungueltig, und ein Screenreader wuerde sonst eine Zeile vorlesen,
       die der Nutzer nie erreicht hat. Erst die Pfeiltaste markiert aktiv. */
    if (typeof optionen.vorauswahl === 'number' && rows[optionen.vorauswahl]) {
      markiere(rows, optionen.vorauswahl, feldAktiv());
    }
    klemmeAnSatzspiegel(popover, feldAktiv());
    cfg.groesse?.(popover, feldAktiv());
    const hatInhalt = rows.length > 0 || Boolean(optionen.hinweis);
    if (hatInhalt) showPopoverSafe(popover);
    else hidePopoverSafe(popover);
    const aktiv = feldAktiv();
    for (const f of felder) {
      f.setAttribute('aria-expanded', String(f === aktiv && hatInhalt));
    }
  };

  const leeren = () => {
    popover.replaceChildren();
    eintraege = [];
  };

  /** @param {KeyboardEvent} ev */
  const beiTaste = (ev) => {
    if (!popover.matches(':popover-open')) return;
    const items = waehlbar();
    if (!items.length) return;
    const traeger = ev.currentTarget instanceof HTMLElement ? ev.currentTarget : feldAktiv();
    letzterTraeger = traeger;
    const idx = items.findIndex((li) => li.getAttribute('aria-selected') === 'true');
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      const richtung = ev.key === 'ArrowDown' ? 1 : -1;
      let neu;
      if (idx < 0) {
        neu = richtung < 0 && cfg.umlauf ? items.length - 1 : 0;
      } else if (cfg.umlauf) {
        neu = (idx + richtung + items.length) % items.length;
      } else {
        neu = Math.max(0, Math.min(items.length - 1, idx + richtung));
      }
      markiere(items, neu, traeger);
    } else if (ev.key === 'Enter') {
      const v = eintraege[Number(items[Math.max(idx, 0)]?.dataset.index ?? 0)];
      if (v) {
        ev.preventDefault();
        waehle(v, traeger);
      }
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      cfg.beiEscape?.();
      schliessen();
    } else if (ev.key === 'Tab') {
      schliessen();
    }
  };

  let guard = false;
  /** @param {MouseEvent} ev */
  const beiMaus = (ev) => {
    const li = ev.target instanceof Element ? ev.target.closest('li[data-index]') : null;
    if (!(li instanceof HTMLElement)) return;
    const v = eintraege[Number(li.dataset.index)];
    if (v === undefined) return;
    /* Fokus im Feld halten: sonst schliesst ein Klick die Liste, bevor er greift. */
    ev.preventDefault();
    guard = true;
    setTimeout(() => {
      guard = false;
    }, 100);
    waehle(v, feldAktiv());
  };
  /** @param {MouseEvent} ev */
  const beiKlick = (ev) => {
    if (guard) return;
    const li = ev.target instanceof Element ? ev.target.closest('li[data-index]') : null;
    if (!(li instanceof HTMLElement)) return;
    const v = eintraege[Number(li.dataset.index)];
    if (v !== undefined) waehle(v, feldAktiv());
  };

  const beiBlur = () => schliessen();

  for (const f of felder) {
    f.addEventListener('keydown', beiTaste);
    f.addEventListener('blur', beiBlur);
  }
  popover.addEventListener('mousedown', beiMaus);
  popover.addEventListener('click', beiKlick);

  return {
    rendere,
    schliessen,
    leeren,
    zerstoeren: () => {
      for (const f of felder) {
        f.removeEventListener('keydown', beiTaste);
        f.removeEventListener('blur', beiBlur);
        f.removeAttribute('aria-activedescendant');
      }
      popover.removeEventListener('mousedown', beiMaus);
      popover.removeEventListener('click', beiKlick);
    }
  };
}

/**
 * Fertige Vorschlagsliste mit Datenbezug: Tippen -> `cfg.hole` -> `rendere`.
 * Bedienung, ARIA und Zeichnen kommen aus `verbindeListe`.
 *
 * @param {object} cfg
 * @param {string | HTMLElement} cfg.feld
 * @param {string | HTMLElement} cfg.popover
 * @param {(text: string) => Array<Vorschlag> | Promise<Array<Vorschlag>>} cfg.hole
 * @param {(vorschlag: Vorschlag) => void} cfg.beiWahl
 * @param {number} [cfg.verzoegerung]
 * @param {(popover: HTMLElement, feld: HTMLElement) => void} [cfg.groesse]
 * @param {string} [cfg.leer]
 * @param {() => string} [cfg.aktuell]
 * @param {boolean} [cfg.statisch]
 * @param {(liste: any[], popover: HTMLElement, optionen: Record<string, any>) => void} [cfg.zeichne]
 * @returns {{ zerstoeren: () => void }}
 */
export function initVorschlagsliste(cfg) {
  const feld = typeof cfg.feld === 'string' ? document.getElementById(cfg.feld) : cfg.feld;
  const popover =
    typeof cfg.popover === 'string' ? document.getElementById(cfg.popover) : cfg.popover;
  if (!(feld instanceof HTMLElement) || !(popover instanceof HTMLElement)) {
    return { zerstoeren: () => {} };
  }

  /** @type {any} */
  let timer = null;
  /** @type {number} */
  let lauf = 0;
  let unterdrueckt = false;

  const liste = verbindeListe({
    felder: [feld],
    popover,
    zeichne: cfg.zeichne,
    groesse: cfg.groesse,
    beiWahl: (v) => {
      cfg.beiWahl(v);
      return false;
    },
    beiEscape: () => {
      /* Bleibt zu, bis das Feld neu geklickt wird — sonst öffnet der nächste
         Tastendruck sie sofort wieder. */
      unterdrueckt = true;
    },
    nachWahl: () => {
      unterdrueckt = false;
      /** @type {any} */ (feld).focus?.();
    }
  });

  const wert = () => (cfg.aktuell ? cfg.aktuell() : /** @type {any} */ (feld).value ?? '');

  const zeige = async () => {
    if (unterdrueckt) return;
    if (cfg.statisch && popover.matches(':popover-open') && popover.childElementCount > 0) return;
    const meinLauf = ++lauf;
    const geliefert = await cfg.hole(String(wert() || '').trim());
    if (meinLauf !== lauf) return; // veraltete Antwort
    const treffer = Array.isArray(geliefert) ? geliefert : [];
    liste.rendere(treffer, {
      aktuell: String(wert() || '').trim(),
      hinweis: cfg.leer
    });
  };

  const verzoegert = () => {
    if (timer) clearTimeout(timer);
    if (cfg.verzoegerung && cfg.verzoegerung > 0) {
      timer = setTimeout(() => {
        timer = null;
        void zeige();
      }, cfg.verzoegerung);
    } else {
      void zeige();
    }
  };

  const oeffne = () => {
    unterdrueckt = false;
    verzoegert();
  };

  const beiKlick = () => oeffne();
  /** @param {Event} ev */
  const beiEingabe = (ev) => {
    /* Nur ECHTE Eingaben oeffnen die Liste: eine Tastatur-/Paste-Eingabe ist
       ein InputEvent MIT inputType. Programmgesteuertes Fuellen (Testbrief,
       Formatierer) schickt ein nacktes `new Event('input')` ohne inputType —
       das liess alle Listen kurz aufblitzen (gemeldet 2026-11-22: "Testbrief
       triggert auch alle Dropdowns"). Tests, die InputEvent mit inputType
       senden, laufen weiter. */
    if (!(ev instanceof InputEvent) || !ev.inputType) return;
    unterdrueckt = false;
    verzoegert();
  };

  feld.addEventListener('click', beiKlick);
  feld.addEventListener('input', beiEingabe);

  return {
    zerstoeren: () => {
      if (timer) clearTimeout(timer);
      feld.removeEventListener('click', beiKlick);
      feld.removeEventListener('input', beiEingabe);
      liste.zerstoeren();
    }
  };
}
