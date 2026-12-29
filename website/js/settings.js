// @ts-check
// @adr [[ADR-JS]] {SettingsManager}
// @guide [[glossary]]
// @guide [[din-5008-css-architektur]]

/**
 * @file settings.js — Layout, Theme, Hilfslinien und Plugins (SettingsManager).
 * Die Signatur-Engine liegt in `signature.js`, das Font-Management in `font-feature.js`.
 */

import { toggleAddon } from './addons.js';
import { wendeGespeicherteAnsicht } from './ansicht.js';
import { Events, eventBus, registriereBefehl, transitionOn } from './core.js';
import { DEFAULT_SETTINGS, istAn, loadJSON, STORAGE_KEYS, saveJSON } from './persistence.js';
import { applyValue } from './state-binding.js';

export { FONT_PRESETS } from './font-feature.js';

/**
 * Setzt ein Attribut nur, wenn es abweicht.
 *
 * Der Zustand wird EINMAL vor dem Paint gesetzt (boot.js im <head>,
 * boot-state.js am Body-Ende). Nach dem Paint darf dieselbe Stelle ihn
 * hoechstens bestaetigen — sonst entstehen zwei Schreiber und damit die
 * FOUC-Klasse, die wir 2026-11-12 mehrfach hatten (DECISION-LOG).
 * @param {Element} el
 * @param {string} name
 * @param {string} wert
 */
function setzeAttribut(el, name, wert) {
  if (el.getAttribute(name) !== wert) el.setAttribute(name, wert);
}

/**
 * @param {HTMLInputElement | null} box
 * @param {boolean} wert
 */
function setzeSchalter(box, wert) {
  if (box && box.checked !== wert) box.checked = wert;
}

/* =========================================================================================
 * 1. SETTINGS MANAGER
 * ========================================================================================= */

export class SettingsManager {
  /** Erstes applyTheme ist der Initial-Apply — dort ist kein Crossfade sinnvoll. */
  #themeBooted = false;

  constructor() {
    /** @type {import('./persistence.js').DinSettings & { previewFont?: string }} */
    this.settings = loadJSON(STORAGE_KEYS.settings, DEFAULT_SETTINGS);
    this.btnFormA = document.getElementById('btn-form-a');
    this.btnFormB = document.getElementById('btn-form-b');
    this.seitenleiste = document.getElementById('seitenleiste');
    this.btnThemeToggle = document.getElementById('btn-theme-toggle');
    this.btnMarksSwitch = /** @type {HTMLInputElement | null} */ (document.getElementById('toggle-falzmarken'));
    this.debugSwitch = /** @type {HTMLInputElement | null} */ (document.getElementById('toggle-debug'));
    this.pluginGeschaeftSwitch = /** @type {HTMLInputElement | null} */ (document.getElementById('plugin-geschaeftsangaben'));
    this.pluginGiroSwitch = /** @type {HTMLInputElement | null} */ (document.getElementById('plugin-girocode'));
    this.pluginFensterSwitch = /** @type {HTMLInputElement | null} */ (document.getElementById('plugin-brieffenster'));
    this.pluginFristSwitch = /** @type {HTMLInputElement | null} */ (document.getElementById('plugin-fristenrechner'));
    this.pluginVorlagenSwitch = /** @type {HTMLInputElement | null} */ (document.getElementById('plugin-vorlagen'));
    this.pluginDoctorSwitch = /** @type {HTMLInputElement | null} */ (document.getElementById('plugin-doctor'));
    this.btnFokusSwitch = /** @type {HTMLInputElement | null} */ (document.getElementById('toggle-fokus-modus'));

    this.isReady = false;
  }

  init() {
    this.applySettings();
    /* Zoom und Nachtpalette gelten sofort — auch ohne offenes Debug-Panel. */
    wendeGespeicherteAnsicht();
    this.attachListeners();
    this.isReady = true;
  }

  applySettings() {
    /* Whitelist wie in boot.js: nur form-a/form-b. Ohne sie landet ein
       beliebiger Wert aus localStorage im Attribut, auf das die Blattgeometrie
       hoert (Befund Batch 02, B66). */
    const layout = this.settings.layout === 'form-a' ? 'form-a' : 'form-b';
    setzeAttribut(document.documentElement, 'data-layout', layout);
    if (layout === 'form-a') {
      setzeSchalter(/** @type {HTMLInputElement | null} */ (this.btnFormA), true);
      setzeSchalter(/** @type {HTMLInputElement | null} */ (this.btnFormB), false);
    } else {
      setzeSchalter(/** @type {HTMLInputElement | null} */ (this.btnFormA), false);
      setzeSchalter(/** @type {HTMLInputElement | null} */ (this.btnFormB), true);
    }

    const currentTheme = this.settings.theme || 'auto';
    this.applyTheme(currentTheme);

    setzeSchalter(/** @type {HTMLInputElement | null} */ (this.btnMarksSwitch), istAn(this.settings.marks));
    setzeSchalter(/** @type {HTMLInputElement | null} */ (this.debugSwitch), this.settings.debugPanel === true);
    setzeSchalter(/** @type {HTMLInputElement | null} */ (this.pluginGeschaeftSwitch), this.settings.pluginGeschaeftsangaben === true);
    setzeSchalter(/** @type {HTMLInputElement | null} */ (this.pluginGiroSwitch), this.settings.pluginGirocode === true);
    setzeSchalter(/** @type {HTMLInputElement | null} */ (this.pluginFensterSwitch), this.settings.pluginBrieffenster === true);
    setzeSchalter(/** @type {HTMLInputElement | null} */ (this.pluginFristSwitch), this.settings.pluginFristenrechner === true);
    setzeSchalter(/** @type {HTMLInputElement | null} */ (this.pluginVorlagenSwitch), this.settings.pluginVorlagen === true);
    setzeSchalter(/** @type {HTMLInputElement | null} */ (this.pluginDoctorSwitch), this.settings.pluginDoctor === true);

    /* Unterrand 20/30mm: steuert --rand-u, das im Druck das padding-bottom
     * von #kern setzt. Nur zwei Werte — alles andere faellt auf DIN 5008
     * (20mm) zurueck.
     * Der Wert steht seit 2026-11-22 als CSS-Regel in sheet-multipage.css
     * (`:root:has(#btn-rand-u-30:checked) { --rand-u: 30mm; }`). Hier wird nur
     * der Schalter gestellt und der Inline-Wert von boot.js abgegeben (der
     * FOUC-Schutz vor dem ersten Paint) — danach ist die CSS-Regel die einzige
     * Quelle. */
    const randU = this.settings.randU === 30 ? 30 : 20;
    this.settings.randU = randU;
    const randUSwitch = document.getElementById('btn-rand-u-30');
    if (randUSwitch instanceof HTMLInputElement) setzeSchalter(randUSwitch, randU === 30);
    document.documentElement.style.removeProperty('--rand-u');

    this.#applyPrintOffset();
    this.#spiegleLayoutFlags();
    this.#applyPlugins();
  }

  /**
   * Layout-Flags als data-Attribute am <html>. Das CSS liest sie; die
   * Checkboxen sind nur noch Bedienoberfläche. Der Boot-Block setzt denselben
   * Zustand vor dem ersten Paint — hier wird er nach jedem Settings-Update
   * nachgezogen (und korrigiert, falls das Boot-Script scheiterte).
   */
  /**
   * Plugin-Schalter: Body-Attribut fuer CSS. Der Mehrseiten-Modus ist fest
   * eingeschaltet ([[ADR-EINSEITEN-STILLGELEGT]]): kein Stylesheet-Tausch,
   * kein Umschalt-Signal mehr — ein altes `pluginMultipage: false` im
   * localStorage wird bewusst ignoriert.
   */
  #applyPlugins() {
    const testbrief = istAn(this.settings.pluginTestbrief);

    document.documentElement.setAttribute('data-plugin-testbrief', String(testbrief));
    document.documentElement.setAttribute(
      'data-plugin-geschaeftsangaben',
      this.settings.pluginGeschaeftsangaben === true ? 'true' : 'false',
    );
    document.documentElement.setAttribute('data-plugin-multipage', 'true');
    document.documentElement.setAttribute('data-plugin-girocode', this.settings.pluginGirocode === true ? 'true' : 'false');
    document.documentElement.setAttribute('data-plugin-brieffenster', this.settings.pluginBrieffenster === true ? 'true' : 'false');
    document.documentElement.setAttribute('data-plugin-fristenrechner', this.settings.pluginFristenrechner === true ? 'true' : 'false');

    const fokusGespeichert = Boolean(this.settings.fokusModus && this.settings.fokusModus !== 'aus');
    if (this.btnFokusSwitch) {
      this.btnFokusSwitch.checked = fokusGespeichert;
    }
    if (fokusGespeichert) {
      void toggleAddon('fokusmodus', true).then(async () => {
        const { invokeAddon } = await import('./addons.js');
        await invokeAddon('fokusmodus', 'setFokus', true);
      });
    }
    /* Persistierte Plugin-Schalter auch nach einem Reload anwenden: sonst
     * zeigt der Schalter „an", aber das Addon fehlt bis zum nächsten Klick. */
    if (this.settings.pluginGirocode === true) void toggleAddon('girocode', true);
    if (this.settings.pluginBrieffenster === true) void toggleAddon('brieffenster', true);
    if (this.settings.pluginFristenrechner === true) void toggleAddon('fristenrechner', true);
    if (this.settings.pluginVorlagen === true) toggleAddon('vorlagen', true).catch((e) => console.warn(e));
    if (this.settings.pluginDoctor === true) toggleAddon('doctor', true).catch((e) => console.warn(e));
    if (this.settings.debugPanel === true) void toggleAddon('debug', true);
  }

  /** #52: Druckversatz normalisieren (0,5-mm-Schritte, ±10 mm), CSS-Variablen
   * setzen (wirken nur in @media print) und Eingaben spiegeln. */
  #applyPrintOffset() {
    const roh = this.settings.printOffset;
    const norm = (/** @type {unknown} */ v) => {
      const n = typeof v === 'number' && Number.isFinite(v) ? v : 0;
      return Math.max(-10, Math.min(10, Math.round(n * 2) / 2));
    };
    const x = norm(roh?.x);
    const y = norm(roh?.y);
    this.settings.printOffset = { x, y };
    document.documentElement.style.setProperty('--druck-versatz-x', `${x}mm`);
    document.documentElement.style.setProperty('--druck-versatz-y', `${y}mm`);
    const ix = document.getElementById('druck-versatz-x');
    const iy = document.getElementById('druck-versatz-y');
    if (ix instanceof HTMLInputElement && document.activeElement !== ix) ix.value = String(x);
    if (iy instanceof HTMLInputElement && document.activeElement !== iy) iy.value = String(y);
  }

  #spiegleLayoutFlags() {
    const root = document.documentElement;
    setzeAttribut(root, 'data-marks', this.settings.marks === false ? 'false' : 'true');
  }

  /**
   * @param {'auto' | 'light' | 'dark' | string} theme
   */
  applyTheme(theme) {
    const validThemes = ['auto', 'light', 'dark'];
    const active = validThemes.includes(theme) ? theme : 'auto';
    this.settings.theme = active;

    const updateDOM = () => {
      /* Nur am <html>: `:root[data-theme]` plus `[data-theme] body` deckt den
         Body bereits ab. Das zweite Attribut am <body> war eine Dublette und
         wurde zusaetzlich erst nach dem Paint gesetzt (Befund Batch 02). */
      document.documentElement.setAttribute('data-theme', active);

      if (this.btnThemeToggle) {
        /* Die Icon-Auswahl haengt an :root[data-theme] — boot.js setzt das
         * Attribut blockierend vor dem ersten Paint. Hier nur noch der Titel. */
        const titles = /** @type {Record<string, string>} */ ({ auto: 'Darstellung: Automatisch (System)', light: 'Darstellung: Helles Design', dark: 'Darstellung: Dunkles Design' });
        this.btnThemeToggle.setAttribute('title', titles[active] || 'Darstellung: Automatisch');
      }
    };

    const themeUnchanged = document.documentElement.getAttribute('data-theme') === active;
    if (!themeUnchanged && this.isReady && this.#themeBooted) {
      transitionOn(document, updateDOM);
    } else {
      updateDOM();
    }
    this.#themeBooted = true;
  }

  /**
   * Schaltet zwischen Brief-Modus und Einstellungs-Modus der Seitenleiste um.
   * @param {'brief' | 'einstellungen'} [force]
   */
  toggleSettingsModus(force) {
    const brief = /** @type {HTMLInputElement | null} */ (document.getElementById('modus-brief'));
    const einstellungen = /** @type {HTMLInputElement | null} */ (document.getElementById('modus-einstellungen'));
    if (!brief || !einstellungen) return;
    const ziel = force === undefined
      ? (einstellungen.checked ? brief : einstellungen)
      : (force === 'einstellungen' ? einstellungen : brief);
    /* Radiogruppe: checked auf einem Radio loest das andere nativ. Die Gruppe
       ist EIN Tab-Stopp, Pfeiltasten schalten, der Zustand steckt im Namen.
       Kein JS-Zustand, keine Klasse, kein zweites Label (Befund B14). */
    ziel.checked = true;
    ziel.dispatchEvent(new Event('change', { bubbles: true }));
  }

  updateSettings() {
    const live = loadJSON(STORAGE_KEYS.settings, DEFAULT_SETTINGS);
    if (typeof live.nachtHelligkeit === 'number') this.settings.nachtHelligkeit = live.nachtHelligkeit;
    if (typeof live.blattBreitePx === 'number') this.settings.blattBreitePx = live.blattBreitePx;
    if (live.zoomEinheit) this.settings.zoomEinheit = live.zoomEinheit;

    const gespeichert = saveJSON(STORAGE_KEYS.settings, this.settings);
    if (!gespeichert) {
      // saveJSON schluckt Quota-Fehler und gibt false zurück; ohne diese Prüfung
      // verschwände der Zustand still (B46).
      eventBus.publish(Events.DOCUMENT_SAVE_FAILED, {
        message: 'Einstellungen konnten nicht gespeichert werden (Speicher voll?).'
      });
    }
    this.applySettings();
  }

  /**
   * Layout-Wechsel (Form A/B): Synchrones Umschalten ohne FOUC/Morphing.
   * @param {'form-a' | 'form-b'} layout
   */
  changeLayout(layout) {
    this.settings.layout = layout;
    /* Kein eigenes setzeAttribut mehr: updateSettings() laeuft im selben Task
       und ruft applySettings(), das das Attribut setzt. Zwei Schreiber fuer
       denselben Wert waren der Rest der zweiten Spur (B63). */
    this.updateSettings();
  }

  /**
   * Unterrand umschalten (20mm DIN 5008 | 30mm).
   * @param {number} wert
   */
  changeRandU(wert) {
    this.settings.randU = wert === 30 ? 30 : 20;
    this.updateSettings();
  }

  attachListeners() {
    /* Escape fuehrt aus dem Einstellungs-Modus zurueck. Der Schalter ist ein
       Ansichtswechsel; ohne Tastenausgang sitzt man dort fest. Bindung hier,
       nicht in toggleSettingsModus: der Modus wird rein ueber die native
       Checkbox geschaltet (CSS), toggleSettingsModus laeuft dabei nie. */
    const modusEinstellungen = /** @type {HTMLInputElement | null} */ (document.getElementById('modus-einstellungen'));
    const modusBrief = /** @type {HTMLInputElement | null} */ (document.getElementById('modus-brief'));
    /* Escape haengt an der Leiste, nicht an der Checkbox. Vorher kam man nur
       heraus, wenn der Fokus auf dem Schalter stand; wer in der Schriftart-
       Liste oder im Key-Feld stand, sass fest (Befund B14, gemessen 2026-11-13).
       Offene Popover schliessen zuerst - die liegen im Top-Layer, aber im DOM
       in der Leiste, also wuerde Escape sonst zwei Dinge gleichzeitig tun. */
    const leiste = document.getElementById('seitenleiste');
    if (leiste) {
      leiste.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        if (document.querySelector(':popover-open')) return;
        if (!modusEinstellungen?.checked) return;
        event.preventDefault();
        this.toggleSettingsModus('brief');
        /* Der Fokus darf nicht in der gerade ausgeblendeten Zone bleiben. */
        modusBrief?.focus();
      });
    }

    if (this.btnFormA) {
      this.btnFormA.addEventListener('change', () => {
        if (!this.isReady) return;
        this.changeLayout('form-a');
      });
    }
    if (this.btnFormB) {
      this.btnFormB.addEventListener('change', () => {
        if (!this.isReady) return;
        this.changeLayout('form-b');
      });
    }

    if (this.btnThemeToggle) {
      registriereBefehl('thema', () => {
        if (!this.isReady) return;
        /** @type {Record<string, string>} */
        const cycle = { auto: 'light', light: 'dark', dark: 'auto' };
        const current = this.settings.theme || 'auto';
        const next = cycle[current] || 'auto';
        this.settings.theme = next;
        this.updateSettings();
      });
    }

    const marksSwitch = this.btnMarksSwitch;
    if (marksSwitch) {
      marksSwitch.addEventListener('change', () => {
        if (!this.isReady) return;
        this.settings.marks = marksSwitch.checked;
        this.updateSettings();
      });
    }

    const randUSwitch = /** @type {HTMLInputElement | null} */ (document.getElementById('btn-rand-u-30'));
    if (randUSwitch) {
      randUSwitch.addEventListener('change', () => {
        if (!this.isReady) return;
        this.changeRandU(randUSwitch.checked ? 30 : 20);
      });
    }

    const debugSwitch = this.debugSwitch;
    if (debugSwitch) {
      debugSwitch.addEventListener('change', () => {
        if (!this.isReady) return;
        this.settings.debugPanel = debugSwitch.checked;
        this.updateSettings();
      });
    }

    /* Der Fuss-Schalter in den Einstellungen schaltet das Addon automatisch mit
       ein, wenn es noch aus ist (Nutzerregel 2026-12-14: Fusszeile anzeigen). */
    const fussSwitch = /** @type {HTMLInputElement | null} */ (document.getElementById('toggle-fuss'));
    if (fussSwitch) {
      fussSwitch.addEventListener('change', () => {
        if (!this.isReady) return;
        if (!fussSwitch.checked || this.settings.pluginGeschaeftsangaben === true) return;
        this.settings.pluginGeschaeftsangaben = true;
        this.updateSettings();
        void toggleAddon('geschaeftsangaben', true);
      });
    }

    const pluginGeschaeft = this.pluginGeschaeftSwitch;
    if (pluginGeschaeft) {
      pluginGeschaeft.addEventListener('change', () => {
        if (!this.isReady) return;
        this.settings.pluginGeschaeftsangaben = pluginGeschaeft.checked;
        this.updateSettings();
        if (pluginGeschaeft.checked) {
          applyValue('toggle-fuss', true, 'addon');
        } else {
          applyValue('toggle-fuss', false, 'addon');
        }
        eventBus.publish(Events.DOCUMENT_SAVE_REQUESTED, { debounce: true });
        /* Addon über zentralen AddonManager aktivieren/deaktivieren */
        void toggleAddon('geschaeftsangaben', pluginGeschaeft.checked);
      });
    }

    const pluginGiro = this.pluginGiroSwitch;
    if (pluginGiro) {
      pluginGiro.addEventListener('change', () => {
        if (!this.isReady) return;
        this.settings.pluginGirocode = pluginGiro.checked;
        this.updateSettings();
        void toggleAddon('girocode', pluginGiro.checked);
      });
    }

    const pluginFenster = this.pluginFensterSwitch;
    if (pluginFenster) {
      pluginFenster.addEventListener('change', () => {
        if (!this.isReady) return;
        this.settings.pluginBrieffenster = pluginFenster.checked;
        this.updateSettings();
        void toggleAddon('brieffenster', pluginFenster.checked);
      });
    }

    const pluginFrist = this.pluginFristSwitch;
    if (pluginFrist) {
      pluginFrist.addEventListener('change', () => {
        if (!this.isReady) return;
        this.settings.pluginFristenrechner = pluginFrist.checked;
        this.updateSettings();
        void toggleAddon('fristenrechner', pluginFrist.checked);
      });
    }

    const pluginVorlagen = this.pluginVorlagenSwitch;
    if (pluginVorlagen) {
      pluginVorlagen.addEventListener('change', () => {
        if (!this.isReady) return;
        this.settings.pluginVorlagen = pluginVorlagen.checked;
        this.updateSettings();
        toggleAddon('vorlagen', pluginVorlagen.checked).catch((e) => console.warn(e));
      });
    }

    const pluginDoctor = this.pluginDoctorSwitch;
    if (pluginDoctor) {
      pluginDoctor.addEventListener('change', () => {
        if (!this.isReady) return;
        this.settings.pluginDoctor = pluginDoctor.checked;
        this.updateSettings();
        toggleAddon('doctor', pluginDoctor.checked).catch((e) => console.warn(e));
      });
    }

    /* #52: Kalibrierung — Eingaben, Nullstellung (G4), Fenster-Testdruck. */
    const versatzX = document.getElementById('druck-versatz-x');
    const versatzY = document.getElementById('druck-versatz-y');
    const versatzAendern = () => {
      if (!this.isReady) return;
      this.settings.printOffset = {
        x: versatzX instanceof HTMLInputElement ? Number(versatzX.value) || 0 : 0,
        y: versatzY instanceof HTMLInputElement ? Number(versatzY.value) || 0 : 0
      };
      this.updateSettings();
    };
    versatzX?.addEventListener('change', versatzAendern);
    versatzY?.addEventListener('change', versatzAendern);
    registriereBefehl('druck-versatz-null', () => {
      this.settings.printOffset = { x: 0, y: 0 };
      this.updateSettings();
    });
    registriereBefehl('druck-test', () => {
      document.documentElement.dataset.printMode = 'kalibrierung';
      window.print();
    });
    window.addEventListener('afterprint', () => {
      delete document.documentElement.dataset.printMode;
    });

    if (this.btnFokusSwitch) {
      this.btnFokusSwitch.addEventListener('change', () => {
        if (!this.isReady) return;
        const aktiv = this.btnFokusSwitch?.checked ?? false;
        this.settings.fokusModus = aktiv ? 'absatz' : 'aus';
        this.settings.zenModus = aktiv;
        this.updateSettings();
        void toggleAddon('fokusmodus', aktiv).then(async () => {
          const { invokeAddon } = await import('./addons.js');
          await invokeAddon('fokusmodus', 'setFokus', aktiv);
        });
      });
    }

  }
}

/* =========================================================================================
 * 2. AGENTEN-HILFE (Werkzeuge und Live-Kanal)
 * ========================================================================================= */

/**
 * Liest die Einstellungen so, wie sie gerade gespeichert sind.
 * @returns {import('./persistence.js').DinSettings}
 */
function agentenEinstellungen() {
  return /** @type {import('./persistence.js').DinSettings} */ (
    loadJSON(STORAGE_KEYS.settings, DEFAULT_SETTINGS)
  );
}

/** @type {typeof import('./live-bridge.js') | null} */
let liveBridge = null;
/** @type {number} */
let werkzeugAnzahl = 0;

/** @returns {Promise<typeof import('./live-bridge.js')>} */
async function ladeLiveBridge() {
  liveBridge ??= await import('./live-bridge.js');
  return liveBridge;
}

/** @returns {Promise<void>} */
async function ladeWerkzeugAnzahl() {
  if (werkzeugAnzahl) return;
  const { werkzeugListe } = await import('./werkzeuge.js');
  werkzeugAnzahl = werkzeugListe().length;
}

const kanalOffen = () => liveBridge?.kanalOffen() ?? false;
const kanalVerbunden = () => liveBridge?.kanalVerbunden() ?? false;

/**
 * Schaltet den Kanal ein und startet ihn. Kein Token mehr: der Dienst prüft
 * den Origin der Seite, nicht ein Geheimnis (siehe live-bridge.js).
 * @returns {Promise<typeof import('./live-bridge.js')>}
 */
async function agentenKanalEinschalten() {
  const einstellungen = agentenEinstellungen();
  if (einstellungen.agentKanal !== true) {
    saveJSON(STORAGE_KEYS.settings, { ...einstellungen, agentKanal: true });
  }
  const bridge = await ladeLiveBridge();
  if (!bridge.kanalOffen()) bridge.kanalStarten();
  return bridge;
}

/**
 * Text für den Local-Network-Access-Hinweis im Agenten-Block.
 * `granted` und unbekannte Zustände ergeben keinen Hinweis.
 * @param {string} zustand Wert aus `navigator.permissions.query().state`
 * @returns {string}
 */
export function netzHinweisText(zustand) {
  if (zustand === 'prompt') {
    return 'Chrome fragt beim ersten Verbinden nach Zugriff auf das lokale Netzwerk — bitte erlauben.';
  }
  if (zustand === 'denied') {
    return 'Zugriff auf das lokale Netzwerk ist blockiert (Site-Einstellungen).';
  }
  return '';
}

export function initAgentenHilfe() {
  const status = document.getElementById('agenten-info-status');
  const kanalStatus = document.getElementById('agenten-kanal-status');
  const schalter = /** @type {HTMLInputElement | null} */ (document.getElementById('toggle-agent-kanal'));
  const knopfLive = /** @type {HTMLButtonElement | null} */ (document.getElementById('btn-agent-konfig'));
  if (!status) return;

  /** @type {(stand: { verbunden: boolean }) => void} */
  /* Der Schalter zeigt die ABSICHT des Nutzers (gespeicherte Einstellung),
     nicht den Verbindungszustand. Vorher setzte `kanalOffen()` den Haken: ein
     fehlgeschlagener Verbindungsversuch (CORS, noch keine Freigabe, Dienst
     aus) nahm dem Nutzer damit sichtbar den Schalter wieder weg — er ließ sich
     nicht einschalten (gemeldet 2026-12-07). */
  const zeigeKanal = (stand) => {
    const gewuenscht = agentenEinstellungen().agentKanal === true;
    if (schalter) schalter.checked = gewuenscht;
    if (kanalStatus) {
      kanalStatus.textContent = stand.verbunden
        ? 'verbunden'
        : kanalOffen()
          ? 'wartet auf deinen Agenten'
          : gewuenscht
            ? 'keine Verbindung'
            : 'aus';
    }
    status.textContent = [
      werkzeugAnzahl ? `${werkzeugAnzahl} Werkzeuge` : 'Werkzeuge',
      agentenEinstellungen().agentKanal === true ? 'Zugriff erlaubt' : 'kein Zugriff'
    ].join(' · ');
  };

  let statusAbonniert = false;
  /** @param {typeof import('./live-bridge.js') | null} m */
  const abonniereStatus = (m) => {
    if (!m || statusAbonniert) return;
    m.aufKanalStatus(zeigeKanal);
    statusAbonniert = true;
  };
  /* Die Zahl steht im Info-Popover. Sie wird erst beim Öffnen (oder wenn der
     Kanal ohnehin läuft) aus der Registry geholt — sonst zöge `werkzeuge.js`
     wieder in den Boot. */
  const ladeAnzahl = () =>
    ladeWerkzeugAnzahl()
      .catch(() => {})
      .then(() => zeigeKanal({ verbunden: kanalVerbunden() }));

  const info = document.getElementById('agenten-info');
  info?.addEventListener('toggle', (ev) => {
    if (/** @type {any} */ (ev).newState === 'open') void ladeAnzahl();
  });

  if (agentenEinstellungen().agentKanal === true) {
    void ladeLiveBridge().then((m) => {
      abonniereStatus(m);
      void ladeAnzahl();
      zeigeKanal({ verbunden: m.kanalVerbunden() });
    });
  }
  zeigeKanal({ verbunden: false });

  /* Chromes Local Network Access: Ohne erteilte Berechtigung bleibt jede
     Verbindung zu 127.0.0.1 im Zustand "prompt" haengen — die Leiste saehe
     dann aus wie ein Defekt (gemessen 2026-12-07: fetch laeuft in den Timeout,
     EventSource bleibt CONNECTING). Hier steht der Grund, nicht die Mechanik. */
  const netzHinweis = document.getElementById('agenten-netz-hinweis');
  let berechtigungBeobachtet = false;
  const zeigeNetzHinweis = async () => {
    if (!netzHinweis) return;
    let zustand = '';
    try {
      const status = await navigator.permissions.query(
        /** @type {any} */ ({ name: 'local-network-access' })
      );
      zustand = status.state;
      /* Sobald der Nutzer die Freigabe erteilt, sofort verbinden — ohne diesen
         Zuhörer bliebe der Kanal bis zum nächsten Reload tot. */
      if (!berechtigungBeobachtet) {
        berechtigungBeobachtet = true;
        status.addEventListener('change', () => {
          void zeigeNetzHinweis();
          if (status.state === 'granted' && agentenEinstellungen().agentKanal === true && !kanalOffen()) {
            void ladeLiveBridge().then((m) => {
              abonniereStatus(m);
              m.kanalStarten();
              zeigeKanal({ verbunden: m.kanalVerbunden() });
            });
          }
        });
      }
    } catch {
      /* Chrome-Version ohne diese Berechtigung: kein Hinweis, kein Fehler. */
      zustand = '';
    }
    const text = netzHinweisText(zustand);
    netzHinweis.textContent = text;
    netzHinweis.hidden = text === '';
  };
  void zeigeNetzHinweis();

  schalter?.addEventListener('change', () => {
    const einstellungen = agentenEinstellungen();
    if (schalter.checked) {
      void agentenKanalEinschalten().then((m) => {
        abonniereStatus(m);
        void ladeAnzahl();
        zeigeKanal({ verbunden: m.kanalVerbunden() });
        void zeigeNetzHinweis();
      });
    } else {
      saveJSON(STORAGE_KEYS.settings, { ...einstellungen, agentKanal: false });
      liveBridge?.kanalStoppen();
      zeigeKanal({ verbunden: false });
    }
  });

  /**
   * Kopiert einen Text und quittiert kurz am Knopf.
   * @param {HTMLButtonElement | null} knopf
   * @param {() => string} text
   * @returns {Promise<void>}
   */
  const kopiere = async (knopf, text) => {
    if (!knopf) return;
    const beschriftung = knopf.dataset.beschriftung || knopf.textContent || '';
    knopf.dataset.beschriftung = beschriftung;
    let geklappt = false;
    try {
      await navigator.clipboard.writeText(text());
      geklappt = true;
    } catch {
      geklappt = false;
    }
    knopf.textContent = geklappt ? '✓ Kopiert' : '✗ gesperrt';
    setTimeout(() => {
      knopf.textContent = beschriftung;
    }, 1500);
  };

  /* Ein Klick: Kanal einschalten und die Anleitung in die Zwischenablage.
     Der Text nennt Endpunkt, Werkzeuge und den haeufigsten Fehlerfall. */
  if (knopfLive) registriereBefehl('agent-konfig', async () => {
    const m = await agentenKanalEinschalten();
    abonniereStatus(m);
    void ladeAnzahl();
    zeigeKanal({ verbunden: m.kanalVerbunden() });
    await kopiere(knopfLive, () => m.verbindungsText());
  });

  window.addEventListener('storage', (ereignis) => {
    if (ereignis.key === STORAGE_KEYS.settings) {
      const akt = agentenEinstellungen();
      if (!akt.agentKanal && liveBridge?.kanalOffen()) {
        liveBridge.kanalStoppen();
      }
    }
  });
}
