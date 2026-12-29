// @ts-check
// @adr [[ADR-DATA-PERSISTENCE]] {LocalStoragePrimitives, ImportExport}
// @adr [[ADR-JS]] {DateFormat, MetadataBridge}
// @adr [[ADR-EVENT-DRIVEN-ARCHITECTURE]]
// @guide [[glossary]]
// @guide [[din-5008-css-architektur]]

/**
 * @file persistence.js — Konsolidierter Speicher-, Datums-, Metadaten- und Export-Layer für DIN-BriefNEO.
 * Bündelt die bisherigen 4 Module:
 *  1. DateFormat (ehem. 47-date-format.js): DIN-Datum via Intl.DateTimeFormat & Temporal API.
 *  2. Storage (ehem. 51-storage.js): System-Konstanten, LocalStorage-Primitives & Migration.
 *  3. Metadata (ehem. 53-metadata.js): Dateinamen-Generierung, PDF-Metadaten & Drucktitel-Schutz.
 *  4. ImportExport (ehem. 52-import-export.js): JSON-Export/Import mit Metadaten-Header und Validierung.
 */

import { Constants, debugLog, notify, registriereBefehl } from './core.js';
import { exportiereMarkdown } from './export-markdown.js';
import { Field } from './field.js';
import { currentISODate } from './format.js';
import { DOCUMENT_SCHEMA_V5 } from './schema.js';
/* =========================================================================================
 * 2. STORAGE PRIMITIVES, CONSTANTS & MIGRATION
 * ========================================================================================= */

/**
 * @typedef {object} DinSettings
 * @property {'auto' | 'light' | 'dark' | string} theme
 * @property {'form-a' | 'form-b' | string} layout
 * @property {boolean} [marks]
 * @property {boolean} [pluginTestbrief]
 * @property {boolean} [debugPanel]
 * @property {boolean} [pluginGeschaeftsangaben] Addon „Geschäftsangaben" (§ 35a)
 * @property {boolean} [pluginGirocode] Addon „GiroCode" (EPC-QR, offline)
 * @property {boolean} [pluginBrieffenster] Addon „Brieffenster" (DIN-Sichtfenster)
 * @property {boolean} [pluginFristenrechner] Addon „Fristenrechner" (§ 193 BGB)
 * @property {boolean} [pluginVorlagen] Addon „Brief-Vorlagen" (#48)
 * @property {boolean} [pluginDoctor] Addon „Doctor" (#58, nur Bericht)
 * @property {number} [nachtHelligkeit] Grundhelligkeit der Nachtpalette (0.38-0.68)
 * @property {boolean} [agentKanal] Live-Kanal eingeschaltet
 * @property {number} [blattBreitePx] Blattbreite in CSS-Pixeln (210 mm = 793,7 px)
 * @property {'px' | 'prozent'} [zoomEinheit] Einheit der Blattgroessen-Anzeige
 * @property {string} [previewFont]
 * @property {'formal' | 'polite' | 'casual' | string} formality
 * @property {20 | 30 | number} [randU]
 * @property {{ offsetX: number, offsetY: number, scale: number, rot: number }} [signatureState] Offset zum Schlussblock-Anker (px)
 * @property {{ x: number, y: number }} [printOffset] Drucker-Versatz (mm), kein Brief-Inhalt
 * @property {'aus' | 'absatz' | 'zeile' | string} [fokusModus] Fokus-Modus (iA-Writer-Stil)
 * @property {boolean} [zenModus] Zen-Modus (Werkzeuge treten beim Tippen zurück)
 */

/**
 * Standard-Einstellungen für UI und Typografie.
 * @type {DinSettings}
 */
/* `layout.copyfit` ist am 2026-11-15 entfernt: es war ein Schalter fuer
 * Kompaktsatz (Schriftgroesse/Zeilenabstand stauchen, um eine Seite zu sparen)
 * und hatte nie einen Leser — nur Speicherfeld, Schema-Pruefung und
 * llms.txt-Beispiel. Alte Dateien mit `layout.copyfit` werden weiterhin
 * importiert: der Schluessel wird ignoriert, nicht abgelehnt. */
export const DEFAULT_SETTINGS = {
  theme: 'auto',
  layout: 'form-b',
  marks: true,
  pluginTestbrief: true,
  /** Debug-Panel in der Seitenleiste einschalten (Standard: aus). */
  debugPanel: false,
  /* Addon „Geschäftsangaben" (§ 35a GmbHG + IBAN/BIC): aus, bis der Nutzer es
   * einschaltet. Ein Addon darf den Brief nicht von selbst veraendern. */
  pluginGeschaeftsangaben: false,
  pluginGirocode: false,
  pluginBrieffenster: false,
  pluginFristenrechner: false,
  pluginVorlagen: false,
  pluginDoctor: false,
  previewFont: 'default',
  /* Ansicht, keine Briefdaten: Nacht-Grundhelligkeit der Palette.
     Der Blatt-Zoom wird bewusst NICHT gespeichert (siehe ansicht.js). */
  nachtHelligkeit: 0.5,
  /* Live-Kanal (tools/mcp-live.mjs): aus, bis der Nutzer ihn einschaltet.
     Der Token entsteht beim Einschalten in der Seite, nicht im Agenten. */
  agentKanal: false,
  /* Blattbreite in CSS-Pixeln (210 mm = 793,7 px) und zuletzt benutzte Einheit. */
  blattBreitePx: 900,
  zoomEinheit: 'px',
  formality: 'formal',
  randU: 20,
  /* #52: Drucker-Eigenschaft, gehört nicht ins Brief-Schema/Export. */
  printOffset: { x: 0, y: 0 },
  /* Fokus-Modus (iA-Writer-Stil): aus, absatz, zeile */
  fokusModus: 'aus',
  zenModus: false
};

/**
 * Eine Semantik für gespeicherte Schalter (B65).
 *
 * Gespeichert wird echtes JSON-Boolean. **Nur ein explizites `false` schaltet
 * aus**; fehlt der Wert oder ist er `null`, gilt der Default der Einstellung —
 * für `marks` und `pluginTestbrief` ist das `true` (siehe DEFAULT_SETTINGS).
 *
 * Kanonische Heimat ist seit D2 `draft-model.js` (der gemeinsame Feld-Kern).
 * Der Name bleibt hier re-exportiert, damit bestehende Importe unverändert
 * funktionieren; `boot.js` importiert ihn inzwischen von dort.
 *
 * @param {unknown} v
 * @returns {boolean}
 */
export { istAn } from './draft-model.js';

/**
 * Zentrale LocalStorage-Schlüssel.
 */
export const STORAGE_KEYS = {
  draft: 'din_draft_current',
  settings: 'din_settings',
  geoapifyKey: 'din_geoapify_key',
  addresses: 'din_local_addresses',
  senderCoords: 'din_sender_coords',
  geoBias: 'din_geo_bias',
  schema: 'din_schema_version'
};

/**
 * Liest einen Rohwert (String) aus dem LocalStorage.
 * @param {string} key
 * @param {string | null} [fallback]
 * @returns {string | null}
 */
export function load(key, fallback = null) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

/**
 * Schreibt einen Rohwert (String) in den LocalStorage.
 * @param {string} key
 * @param {string} value
 * @returns {boolean}
 */
export function save(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** @returns {number} Groesse des localStorage in Bytes (UTF-16), nur Diagnose */
export function speicherBytes() {
  let summe = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const schluessel = localStorage.key(i) || '';
      summe += (schluessel.length + (localStorage.getItem(schluessel) || '').length) * 2;
    }
  } catch {
    return 0;
  }
  return summe;
}

/**
 * Entfernt einen Schlüssel aus dem LocalStorage.
 * @param {string} key
 * @returns {boolean}
 */
export function remove(key) {
  try {
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/**
 * Liest ein JSON-Objekt aus dem LocalStorage.
 * @template T
 * @param {string} key
 * @param {T} fallback
 * @returns {T}
 */
export function loadJSON(key, fallback) {
  const raw = load(key);
  if (raw === null) return fallback;
  try {
    const parsed = JSON.parse(raw);
    if (parsed === null || typeof parsed !== typeof fallback || Array.isArray(parsed) !== Array.isArray(fallback)) {
      return fallback;
    }
    if (typeof fallback === 'object' && !Array.isArray(fallback)) {
      const clean = Object.create(null);
      for (const [k, v] of Object.entries(parsed)) {
        if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype') {
          clean[k] = v;
        }
      }
      return /** @type {T} */ ({ ...fallback, ...clean });
    }
    return /** @type {T} */ (parsed);
  } catch {
    return fallback;
  }
}

/**
 * Serialisiert und schreibt ein JSON-Objekt in den LocalStorage.
 * @param {string} key
 * @param {any} value
 * @returns {boolean}
 */
export function saveJSON(key, value) {
  try {
    return save(key, JSON.stringify(value));
  } catch {
    return false;
  }
}

/**
 * Fragt dauerhaften Speicher an — einmal beim Start, nicht bei jedem Schreiben.
 * saveJSON lief bisher bei jedem Tastendruck-Save durch storage.persist();
 * der Aufruf gehoert in den Boot-Pfad (Idle), nicht in den Renderpfad (#16).
 */
export function requestPersistentStorage() {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return;
  const anfragen = () => {
    navigator.storage.persist().catch((err) => debugLog('[Storage]', err));
  };
  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(anfragen, { timeout: 3000 });
  } else {
    setTimeout(anfragen, 0);
  }
}

/* =========================================================================================
 * 3. METADATA & DOCUMENT IDENTITY BRIDGE
 * ========================================================================================= */

/**
 * @typedef {object} LetterIdentity
 * @property {string} dateStr       ISO-Datum (zoniert, via currentISODate)
 * @property {string} lastName      Absender-Kurzform für Autor/Dateiname
 * @property {string} recipientName Empfänger (Name, sonst Firma)
 * @property {string} subjectClean  Betreff, dateisystem-sicher gekürzt
 * @property {string} fileName      Zusammengesetzter Brief-Dateiname
 */

/**
 * Liest die Identitätsfelder des Schreibens (Datum, Absender, Empfänger, Betreff)
 * zentral aus dem Live-DOM und erzeugt standardisierte Metadaten und Dateinamen.
 * @returns {LetterIdentity}
 */
export function collectLetterIdentity() {
  const dateStr = currentISODate();
  /* Field.getValue statt textContent: alle vier Felder sind native <input>
     (2026-11-12). textContent ist dort immer leer - der Dateiname hiess
     dadurch immer "Absender an Empfaenger". */
  const lastName = Field.getValue(document.getElementById('rucksendeangabe')).split(/[•,]/)[0].replace(/\s/g, '') || 'Absender';
  const empfName = Field.getValue(document.getElementById('empfaenger-name')).replace(/[^\p{L}\p{N}]/gv, '').substring(0, 30);
  const empfFirma = Field.getValue(document.getElementById('empfaenger-firma')).replace(/[^\p{L}\p{N}]/gv, '').substring(0, 30);
  const recipientName = empfName || empfFirma || 'Empfaenger';
  const rawSubject = (Field.getValue(document.getElementById('betreff')) || 'Brief').replace(/[\x00-\x1f\r\n<>:"/\\|?*]/g, ' ').replace(/\s+/g, ' ').trim();
  const subjectClean = (rawSubject || 'Brief').substring(0, 50);
  return {
    dateStr,
    lastName,
    recipientName,
    subjectClean,
    fileName: `${dateStr} - ${subjectClean} - ${lastName} an ${recipientName}`
  };
}

/**
 * Brief-Dateiname nach dem DIN-BriefNEO-Muster — Konsument von
 * collectLetterIdentity(). Genutzt von PDF-Druck und DIN-Brief-Export (.json).
 * @returns {string}
 */
export function buildLetterFileName() {
  return collectLetterIdentity().fileName;
}

/**
 * Kontext-Stack für reentrante beforeprint/afterprint-Zyklen.
 * Verhindert Deadlocks und Metadaten-Leaks bei asynchronen oder mehrfachen beforeprint-Events.
 * @type {Array<{ oldTitle: string, injectedTags: HTMLMetaElement[] }>}
 */
const printContextStack = [];

/**
 * Darf der Draft-Autosave den Dokumenttitel gerade setzen?
 * @returns {boolean}
 */
export function isPrintTitleActive() {
  return printContextStack.length > 0;
}

export const MetadataService = {
  /**
   * Bereitet Titel und Meta-Tags vor dem Drucken vor.
   * Reentrant: Push auf den Kontext-Stack; ein verschachteltes beforeprint erbt
   * den echten Originaltitel des äußersten Aufrufs.
   */
  prepare() {
    this._cleanupInjectedTags();

    // Originaltitel: Wenn der Stack leer ist, ist document.title der echte Originaltitel.
    // Bei verschachteltem Aufruf erbt der neue Kontext den ursprünglichen Titel des ersten Eintrags.
    const currentTitle = document.title;
    const originalTitle = printContextStack.length > 0
      ? printContextStack[0].oldTitle
      : currentTitle;

    const { fileName, dateStr, lastName, recipientName, subjectClean } = collectLetterIdentity();
    document.title = fileName;

    const metaData = {
      author: lastName,
      description: `DIN 5008 Brief an ${recipientName} - ${subjectClean}`,
      keywords: `DIN-Brief, BriefNEO, ${recipientName}, ${dateStr}, Platinum`,
      title: fileName
    };

    const injectedTags = this._injectMetaTags(metaData);
    const ctx = { oldTitle: originalTitle, injectedTags };
    printContextStack.push(ctx);

    return ctx;
  },

  /**
   * Entfernt alle im Head injizierten Print-Metatags.
   */
  _cleanupInjectedTags() {
    const existing = document.head.querySelectorAll('meta[data-injected="true"]');
    for (const tag of existing) {
      tag.remove();
    }
  },

  /**
   * @param {{ author: string, description: string, keywords: string, title: string }} data
   * @returns {HTMLMetaElement[]}
   */
  _injectMetaTags(data) {
    /** @type {HTMLMetaElement[]} */
    const tags = [];
    const mapping = {
      'author': data.author,
      'description': data.description,
      'keywords': data.keywords,
      'application-name': 'DIN-BriefNEO Platinum V5'
    };

    Object.entries(mapping).forEach(([name, content]) => {
      const meta = document.createElement('meta');
      meta.name = name;
      meta.content = content;
      meta.setAttribute('data-injected', 'true');
      document.head.appendChild(meta);
      tags.push(meta);
    });
    return tags;
  },

  /**
   * Stellt Originaltitel wieder her und räumt injizierte Meta-Tags auf.
   * @param {{ oldTitle?: string, injectedTags?: HTMLMetaElement[] } | null} [context]
   */
  restore(context = null) {
    if (context && printContextStack.includes(/** @type {any} */ (context))) {
      const idx = printContextStack.indexOf(/** @type {any} */ (context));
      printContextStack.splice(idx, 1);
    } else if (printContextStack.length > 0) {
      printContextStack.pop();
    }

    this._cleanupInjectedTags();

    // Wenn der Stack wieder komplett leer ist, stellen wir den echten Originaltitel wieder her
    if (printContextStack.length === 0) {
      const restoreTitle = context?.oldTitle;
      if (restoreTitle) {
        document.title = restoreTitle;
      }
    }
  }
};

/* =========================================================================================
 * 4. IMPORT / EXPORT (.json First-Class Format)
 * ========================================================================================= */

/** Interner Format-Tag im Header. Dateiendung ist `.json`. */
export const DINLETTER_FORMAT = 'dinletter';

/**
 * @typedef {object} DinLetterLayout
 * @property {'form-a' | 'form-b'} form
 * @property {boolean} marks
 */

/**
 * @typedef {object} DinLetterSignatureTransform
 * @property {number} offsetX Offset zum Anker in px (-60..60)
 * @property {number} offsetY Offset zum Anker in px (-60..60)
 * @property {number} scale
 * @property {number} rot Grad (-15..15)
 */

/**
 * @typedef {object} DinLetterPayload
 * @property {string} format
 * @property {number} schema_version
 * @property {string} generator
 * @property {string} generated_at
 * @property {{ schema: string[] }} _meta
 * @property {DinLetterLayout} layout
 * @property {(string | boolean)[]} fields
 * @property {{ transform: DinLetterSignatureTransform }} signature
 */

/**
 * @typedef {object} DinLetterParseSuccess
 * @property {true} ok
 * @property {Record<string, string | boolean>} fields
 * @property {Partial<DinLetterLayout>} [layout]
 * @property {{ transform: DinLetterSignatureTransform }} [signature]
 * @property {number} schemaVersion
 */

/**
 * @typedef {object} DinLetterParseError
 * @property {false} ok
 * @property {string} reason
 * @property {string} [error]
 */

/**
 * @typedef {DinLetterParseSuccess | DinLetterParseError} DinLetterParseResult
 */

/**
 * Wandelt altes `<li>`-HTML in `\n`-Text (einmalige Draft-Migration).
 * Kanonische Heimat ist seit D2 `draft-model.js`; der Name bleibt hier
 * re-exportiert, weil Export/Import und Batch-Werkzeuge ihn unter diesem
 * Modul kennen.
 * @param {string} html
 * @returns {string}
 */
export { stripHtmlToPlaintext } from './draft-model.js';

/**
 * Kanonische Schema-Definition für Briefdokumente (Schema v5, Tuple-Format).
 * Definiert die exakte Index-Reihenfolge aller Dokumentenfelder im serialisierten Array.
 * Quelle ist `schema.js` (geteilt mit dem Sitzungszustand); Re-Export bleibt fuer
 * alle bestehenden Importeure (`persistence.js` ist weiter der Speicher-Einstieg).
 */
export { DOCUMENT_SCHEMA_V5 };

/**
 * Baut das Export-Payload (Schema v4, Tuple-Format) aus einem Draft-Objekt und den Einstellungen.
 * Folgt derselben hocheffizienten Tabular-/Tuple-Architektur wie figuren.json (_meta.schema + Werte-Array),
 * statt redundante Feldbezeichner als Key-Value-Blob mitzuschleifen.
 * Nichtbinäre Anteile (Signaturbild, eigene Schrift) sind bewusst nicht enthalten —
 * sie gehören in den separaten Container. PURE — unit-testbar.
 * @param {Record<string, string | boolean>} draft
 * @param {Record<string, any> | null} [settings]
 * @returns {DinLetterPayload}
 */
export function buildDinLetterPayload(draft, settings = null) {
  /** @type {string} */
  let generatedAt;
  try {
    generatedAt = Temporal.Now.zonedDateTimeISO('Europe/Berlin').toString();
  } catch {
    generatedAt = `${currentISODate()}T00:00:00+01:00`;
  }

  const draftObj = (draft && typeof draft === 'object') ? draft : {};

  // Extrahiere Werte in der kanonischen Reihenfolge von DOCUMENT_SCHEMA_V5
  /** @type {(string | boolean)[]} */
  const fields = DOCUMENT_SCHEMA_V5.map((field) => {
    if (field.startsWith('toggle-')) {
      const val = draftObj[field];
      return val === true || val === 'true';
    }
    const val = draftObj[field];
    if (typeof val === 'string') {
      return val.trim();
    }
    return '';
  });

  const s = (settings && typeof settings === 'object') ? settings : {};
  const sig = s.signatureState;
  /* #53: neues Modell (offsetX/offsetY); Altstand x/y = freie Blattposition,
     wird ehrlich auf den Anker migriert (Offset 0), scale/rot bleiben. */
  const klemme = (/** @type {number} */ v, /** @type {number} */ min, /** @type {number} */ max) => Math.max(min, Math.min(max, v));
  const transform = (sig && typeof sig === 'object')
    ? {
        offsetX: klemme(Number(sig.offsetX) || 0, -60, 60),
        offsetY: klemme(Number(sig.offsetY) || 0, -60, 60),
        scale: klemme(Number(sig.scale) || 0.5, 0.15, 2.5),
        rot: klemme(Number(sig.rot) || 0, -15, 15)
      }
    : { offsetX: 0, offsetY: 0, scale: 0.5, rot: 0 };

  return {
    format: DINLETTER_FORMAT,
    schema_version: Constants.SCHEMA_VERSION,
    generator: 'DIN-BriefNEO',
    generated_at: generatedAt,
    _meta: {
      schema: [...DOCUMENT_SCHEMA_V5]
    },
    layout: {
      form: (s.layout === 'form-a' || s.layout === 'form-b') ? s.layout : 'form-b',
      marks: typeof s.marks === 'boolean' ? s.marks : true
    },
    fields,
    signature: { transform }
  };
}

/**
 * Validiert und parsed ein DIN-Brief-JSON-Dokument (ausschließlich Schema v4 Tuple-Format).
 * Frühere Schemata werden nicht mehr unterstützt. PURE — unit-testbar.
 * @param {string | object} input
 * @returns {DinLetterParseResult}
 */
export function parseDinLetterPayload(input) {
  /** Ein Fehler, ein Text: `reason` und `error` sind historisch zwei Namen
   *  für dieselbe Meldung — Aufrufer lesen mal das eine, mal das andere. */
  /** @param {string} text @returns {DinLetterParseResult} */
  const fehler = (text) => ({ ok: false, reason: text, error: text });

  /** @type {any} */
  let data;
  if (typeof input === 'object' && input !== null) {
    data = input;
  } else if (typeof input === 'string') {
    try {
      data = JSON.parse(input.replace(/^\uFEFF/, ''));
    } catch {
      return fehler('Keine gültige JSON-Datei.');
    }
  } else {
    return fehler('Ungültiges Argument (String oder Objekt erwartet).');
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return fehler('Keine gültige DIN-Brief-Datei (.json, Objekt erwartet).');
  }
  if (data.format !== DINLETTER_FORMAT) {
    return fehler(`Falsches Format — erwartet '${DINLETTER_FORMAT}'.`);
  }
  if (data.schema_version !== 5) {
    return fehler(`Nur Schema v5 wird unterstützt (erhalten: v${data.schema_version}).`);
  }
  if (!Array.isArray(data.fields) || !Array.isArray(data._meta?.schema)) {
    return fehler('Ungültiges Schema-v4-Dokument: fields (Array) und _meta.schema (Array) sind zwingend erforderlich.');
  }

  const schema = data._meta.schema;
  if (schema.length !== DOCUMENT_SCHEMA_V5.length) {
    return fehler(`_meta.schema hat ${schema.length} Felder, erwartet ${DOCUMENT_SCHEMA_V5.length}.`);
  }

  /* Eine Schleife für alles (P4, 2026-11-10): Feldname prüfen, kanonische
   * Reihenfolge prüfen, Typ prüfen, Wert übernehmen. Vorher waren es zwei
   * Durchläufe über dasselbe Array. Die Form-Prüfung steht weiterhin zuerst,
   * damit ein kaputter Feldname die spezifischere Meldung bekommt. */
  const rawFields = data.fields;
  const fields = /** @type {Record<string, string | boolean>} */ (Object.create(null));
  for (let i = 0; i < schema.length; i++) {
    const key = schema[i];
    if (typeof key !== 'string' || key === 'constructor' || key === 'prototype' || key === '__proto__' || !/^[A-Za-z][\w-]*$/.test(key)) {
      return fehler(`Ungültiger Feldname '${key}'.`);
    }
    if (key !== DOCUMENT_SCHEMA_V5[i]) {
      return fehler(`_meta.schema[${i}] ist '${key}', erwartet '${DOCUMENT_SCHEMA_V5[i]}'.`);
    }
    const val = rawFields[i];
    if (key.startsWith('toggle-')) {
      if (val !== undefined && typeof val !== 'boolean') {
        return fehler(`Ungültiger Feldtyp bei '${key}'.`);
      }
      fields[key] = val === true;
      continue;
    }
    if (val !== undefined && val !== null && typeof val !== 'string') {
      return fehler(`Ungültiger Feldtyp bei '${key}'.`);
    }
    fields[key] = typeof val === 'string' ? val : '';
  }

  /** @type {Partial<DinLetterLayout>} */
  const layout = Object.create(null);
  if (data.layout !== undefined) {
    const raw = data.layout;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return fehler('Ungültiges layout-Objekt in der Datei.');
    }
    if (raw.form !== undefined) {
      if (raw.form !== 'form-a' && raw.form !== 'form-b') {
        return fehler('Ungültiger layout.form-Wert (form-a oder form-b erwartet).');
      }
      layout.form = raw.form;
    }
    if (raw.marks !== undefined) {
      if (typeof raw.marks !== 'boolean') return fehler('Ungültiger layout.marks-Wert (Boolean erwartet).');
      layout.marks = raw.marks;
    }
  }

  /** @type {{ transform: DinLetterSignatureTransform } | undefined} */
  let signature;
  if (data.signature !== undefined && data.signature !== null) {
    if (typeof data.signature !== 'object' || Array.isArray(data.signature)) {
      return fehler('Ungültiges signature-Objekt in der Datei.');
    }
    const t = data.signature.transform;
    if (t !== undefined && t !== null) {
      if (typeof t !== 'object' || Array.isArray(t)) {
        return fehler('Ungültige Signatur-Transformation.');
      }
      const istZahl = (/** @type {unknown} */ v) => typeof v === 'number' && Number.isFinite(v);
      const neu = istZahl(t.offsetX) && istZahl(t.offsetY);
      const alt = istZahl(t.x) && istZahl(t.y);
      if ((!neu && !alt) || !istZahl(t.scale) || !istZahl(t.rot)) {
        return fehler('Ungültige Koordinaten in signature.transform.');
      }
      const klemme = (/** @type {number} */ v, /** @type {number} */ min, /** @type {number} */ max) => Math.max(min, Math.min(max, v));
      signature = {
        transform: {
          /* Altstand (freie Position) -> Anker-Offset 0, kein stiller Verlust
             von scale/rot; die Position ist im neuen Modell bedeutungslos. */
          offsetX: neu ? klemme(t.offsetX, -60, 60) : 0,
          offsetY: neu ? klemme(t.offsetY, -60, 60) : 0,
          scale: klemme(t.scale, 0.15, 2.5),
          rot: klemme(t.rot, -15, 15)
        }
      };
    }
  }

  return {
    ok: true,
    fields,
    layout: Object.keys(layout).length > 0 ? layout : undefined,
    signature,
    schemaVersion: Constants.SCHEMA_VERSION
  };
}

/**
 * Exportiert das DIN-Brief-Payload über die File System Access API (showSaveFilePicker)
 * oder fällt auf einen Standard-Blob-Download über ein <a>-Element zurück.
 * @param {DinLetterPayload} payload
 * @param {string} [fileName]
 * @returns {Promise<boolean>}
 */
export async function exportDocumentToFile(payload, fileName = buildLetterFileName()) {
  const jsonContent = JSON.stringify(payload, null, 2);
  const fullName = fileName.endsWith('.json') ? fileName : `${fileName}.json`;

  const savePicker = typeof window !== 'undefined' ? /** @type {any} */ (window).showSaveFilePicker : null;
  if (typeof savePicker === 'function') {
    try {
      const handle = await savePicker.call(window, {
        suggestedName: fullName,
        types: [{
          description: 'DIN-Brief Dokument',
          accept: {
            'application/json': ['.json']
          }
        }]
      });
      const writable = await handle.createWritable();
      await writable.write(jsonContent);
      await writable.close();
      return true;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return false;
      }
      console.warn('[Export] File System Access API fehlgeschlagen, Fallback auf Download:', err);
    }
  }

  // Fallback: Blob-Download über temporäres <a>-Element
  try {
    const blob = new Blob([jsonContent], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fullName;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch (err) {
    console.error('[Export] Download fehlgeschlagen:', err);
    notify(Constants.TOASTS.DRAFT.EXPORT_ERROR, 'error');
    return false;
  }
}

/** @type {(() => Record<string, string | boolean>) | null} */
let registeredDraftCollector = null;

/**
 * Registriert den Collector für den aktuellen DOM-Draft.
 * @param {(() => Record<string, string | boolean>) | null} collector
 */
export function registerDraftCollector(collector) {
  registeredDraftCollector = collector;
}

/**
 * Erzeugt das vollständige DIN-Letter-Payload (Objekt), wie es vom Export-Button
 * und vom Live-JSON-Debug-Panel verwendet wird. PURE / SSoT.
 * @param {(() => Record<string, string | boolean>) | null} [draftCollector]
 * @returns {DinLetterPayload}
 */
export function buildDINLetterJSON(draftCollector = null) {
  const collector = draftCollector || registeredDraftCollector;
  let draft;
  try {
    draft = typeof collector === 'function' ? collector() : loadJSON(STORAGE_KEYS.draft, {});
  } catch {
    draft = loadJSON(STORAGE_KEYS.draft, {});
  }
  const settings = loadJSON(STORAGE_KEYS.settings, null);
  return buildDinLetterPayload(draft, settings);
}

/**
 * Setzt einen Schluessel auf den vorher gelesenen Rohwert zurueck.
 * `null` heisst: war vorher nicht vorhanden -> entfernen.
 * @param {string} key
 * @param {string | null} alt
 */
function stelleAltenStandWiederHer(key, alt) {
  if (alt === null) remove(key);
  else save(key, alt);
}

/**
 * Wendet einen geprüften Import an und persistiert ihn im localStorage.
 * Bricht bei Speicherfehlern (saveJSON -> false) sofort ab, ohne reload auszulösen (B55).
 * Seit 2026-11-13 atomar: schlaegt der zweite Schreibvorgang fehl, wird der
 * alte Stand wiederhergestellt (Befund B13: halber Import).
 * D1: `apply` ersetzt den Reload — es bekommt den geprüften Import nach
 * erfolgreichem Speicher-Gate und stellt RAM + DOM ohne Navigation her.
 * @param {any} pendingImport
 * @param {{ reloadFn?: (() => void) | null, apply?: ((pending: any) => void) | null }} [options]
 * @returns {boolean} true bei Erfolg, false bei Speicher-/Renderfehler
 */
export function applyImportedData(pendingImport, { reloadFn = null, apply = null } = {}) {
  if (!pendingImport?.ok) return false;
  /* Alter Stand fuer den Rueckfall. Ohne ihn bleibt bei einem Fehler im
     zweiten Schreibvorgang ein halber Import stehen: Draft neu, Einstellungen
     alt — nach dem Reload ein Mischzustand, den niemand mehr zuordnen kann
     (Befund B13). Die Rueckfall-Schreibvorgaenge koennen selbst scheitern
     (gleiche Quota); dann bleibt wenigstens der Versuch dokumentiert. */
  const altDraft = load(STORAGE_KEYS.draft);
  const altSettings = load(STORAGE_KEYS.settings);
  try {
    const draftGespeichert = saveJSON(STORAGE_KEYS.draft, pendingImport.fields);
    const currentSettings = loadJSON(STORAGE_KEYS.settings, DEFAULT_SETTINGS) || DEFAULT_SETTINGS;
    /** @type {Record<string, any>} */
    const nextSettings = { ...currentSettings };
    const layout = pendingImport.layout;
    if (layout) {
      if (layout.form !== undefined) nextSettings.layout = layout.form;
      if (layout.marks !== undefined) nextSettings.marks = layout.marks;
    }
    if (pendingImport.signature?.transform) {
      nextSettings.signatureState = { ...pendingImport.signature.transform };
    }
    const settingsGespeichert = saveJSON(STORAGE_KEYS.settings, nextSettings);
    // saveJSON gibt bei vollem Speicher false zurück statt zu werfen (B55).
    // Ohne diese Prüfung meldet der Dialog Erfolg und der Reload verwirft den Import.
    if (!draftGespeichert || !settingsGespeichert) {
      stelleAltenStandWiederHer(STORAGE_KEYS.draft, altDraft);
      stelleAltenStandWiederHer(STORAGE_KEYS.settings, altSettings);
      notify(Constants.TOASTS.DRAFT.IMPORT_STORAGE_ERROR, 'error');
      return false;
    }
    if (typeof apply === 'function') {
      /* Nach dem Speicher-Gate: RAM + Projektion. Wirft apply, fängt der
         äußere catch den halben Zustand ab und stellt den alten Speicher her. */
      apply(pendingImport);
      return true;
    }
    if (typeof reloadFn === 'function') {
      reloadFn();
    }
    return true;
  } catch {
    stelleAltenStandWiederHer(STORAGE_KEYS.draft, altDraft);
    stelleAltenStandWiederHer(STORAGE_KEYS.settings, altSettings);
    notify(Constants.TOASTS.DRAFT.IMPORT_STORAGE_ERROR, 'error');
    return false;
  }
}

/**
 * Verdrahtet Export/Import-UI (Sidebar-Buttons, Datei-Input, Confirm-Dialog, Keyboard-Shortcut).
 * @param {{ collectDraft?: () => Record<string, string | boolean>, applyImport?: ((pending: any) => void) | null }} [options]
 */
export function initImportExport({ collectDraft, applyImport = null } = {}) {
  if (typeof collectDraft === 'function') {
    registerDraftCollector(collectDraft);
  }

  const exportBtn = /** @type {HTMLButtonElement | null} */ (document.getElementById('btn-export-dinletter'));
  const copyBtn = /** @type {HTMLButtonElement | null} */ (document.getElementById('btn-copy-dinletter'));
  const importBtn = /** @type {HTMLButtonElement | null} */ (document.getElementById('btn-import-dinletter'));
  const importInput = /** @type {HTMLInputElement | null} */ (document.getElementById('dinletter-uploader'));
  const importDialog = /** @type {HTMLDialogElement | null} */ (document.getElementById('import-dialog'));
  const importFileName = document.getElementById('import-file-name');
  /* DEGRADATION STATT ABBRUCH (Invariante 2026-11-22): Export, Kopieren und
     Import sind drei Features. Jedes wird nur verdrahtet, wenn seine Elemente
     da sind — ein fehlender Import-Knopf darf den Export nicht abschalten.
     Vorher stand hier ein gemeinsamer Guard ueber vier Elemente. */

  /* Markdown (B80): eigener Knopf, eigener Pfad. Fehlt er, bleibt der Rest
     der Ausgabe unberuehrt (Degradation statt Abbruch). */
  const mdBtn = /** @type {HTMLButtonElement | null} */ (document.getElementById('btn-export-md'));
  if (mdBtn) {
    registriereBefehl('markdown', () => {
      const draft = registeredDraftCollector ? registeredDraftCollector() : {};
      /* B107: der Export meldet mit `false`, wenn er scheitert. Vorher wurde
         der Rueckgabewert verworfen - der Klick tat dann sichtbar nichts. */
      if (!exportiereMarkdown(draft)) notify(Constants.TOASTS.DRAFT.EXPORT_ERROR, 'error');
    });
  }

  const handleExport = async () => {
    // Kein DOCUMENT_SAVE_REQUESTED: das Payload entsteht direkt aus dem DOM
    // (collectDraft). Der Request löste nur einen zweiten Speichervorgang aus (B47).
    const payload = buildDINLetterJSON(collectDraft);
    await exportDocumentToFile(payload);
  };

  if (exportBtn) registriereBefehl('exportieren', () => { void handleExport(); });

  if (copyBtn) {
    /* Erfolgs-Feedback bleibt am Button statt als Toast: 2 s „✓ Kopiert",
       danach der Originaltext. Der Text steht im HTML, nicht im JS. */
    const kopierText = copyBtn.textContent;
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let kopierTimer;
    registriereBefehl('kopieren', async () => {
      try {
        const payload = buildDINLetterJSON(collectDraft);
        const jsonContent = JSON.stringify(payload, null, 2);
        await navigator.clipboard.writeText(jsonContent);
        copyBtn.textContent = '✓ Kopiert';
        clearTimeout(kopierTimer);
        kopierTimer = setTimeout(() => {
          copyBtn.textContent = kopierText;
        }, 2000);
      } catch (err) {
        console.error('[Export] Kopieren in Zwischenablage fehlgeschlagen:', err);
        notify(Constants.TOASTS.DRAFT.EXPORT_ERROR, 'error');
      }
    });
  }

  // Globaler Tastatur-Shortcut: Ctrl + S / Cmd + S triggert exportDocumentToFile
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      handleExport();
    }
  });

  if (importBtn && importInput && importDialog) {
    registriereBefehl('importieren', () => {
      importInput.value = '';
      importInput.showPicker();
    });

    /** @type {DinLetterParseResult | null} */
    let pendingImport = null;

    importInput.addEventListener('change', async () => {
      const file = importInput.files?.[0];
      if (!file) return;
      if (file.size > 1024 * 1024) {
        notify(Constants.TOASTS.DRAFT.IMPORT_SIZE_ERROR, 'error');
        return;
      }
      const result = parseDinLetterPayload(await file.text());
      if (!result.ok) {
        notify(Constants.TOASTS.DRAFT.IMPORT_REJECTED(result.reason), 'error');
        return;
      }
      pendingImport = result;
      if (importFileName) {
        let info = file.name;
        const details = [];
        if (result.layout?.form) {
          details.push(`Layout: ${result.layout.form === 'form-a' ? 'Form A' : 'Form B'}`);
        }
        if (result.signature?.transform) {
          details.push('Signatur-Position');
        }
        if (details.length > 0) {
          info += ` (${details.join(', ')})`;
        }
        Field.setValue(importFileName, info);
      }
      importDialog.showModal();
    });

    importDialog.addEventListener('close', () => {
      const confirmed = importDialog.returnValue === 'confirm';
      importDialog.returnValue = '';
      if (!confirmed || !pendingImport?.ok) {
        pendingImport = null;
        return;
      }
      const toApply = pendingImport;
      pendingImport = null;
      applyImportedData(toApply, { apply: applyImport });
    });
  }
}
