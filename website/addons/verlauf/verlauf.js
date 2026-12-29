// @ts-check
// @adr [[ADR-JS]]

/* addons/verlauf/verlauf.js — Adressbuch, Absender-Profile, Brief-Verlauf
 * (#50 + #28). Datenschicht aus `parked/addon-verlauf/` übernommen und um
 * die Oberfläche (activate/dispose) ergänzt.
 *
 * Warum als Addon: die Datei bringt keine Kernaufgabe mit. Ohne sie schreibt,
 * druckt und speichert die Anwendung unverändert. Sie wird nur über die
 * Registry geladen (Schalter „Adressbuch & Verlauf“), nie im Boot-Pfad.
 * Ordner löschen = Funktion weg; die gespeicherten Daten bleiben liegen,
 * bis der Nutzer sie selbst löscht (kein stiller Datenverlust).
 *
 * Entscheidungen (#50/#28, offene Produktfragen eng ausgelegt):
 * - Einträge entstehen nur auf ausdrücklichen Klick, nie still.
 * - Verlauf speichert nur per Knopf, nicht bei Autosave/Druck.
 * - „Brief zurücksetzen“ löscht weder Bücher noch Verlauf; eigener
 *   Löschweg im Panel mit Bestätigung.
 * - Mehrere Absender-Profile sind erlaubt (Privat/Firma getrennt).
 * - Export/Import als eigene JSON-Datei, nicht im Kern-Schema-Export.
 *
 * Was hier NICHT passiert:
 * - kein neues Briefformat: ein Verlaufs-Eintrag ist ein **Export-Payload**
 *   (`buildDinLetterPayload`), und Wiederherstellen geht über den geprüften
 *   Import-Pfad (`parseDinLetterPayload` → `applyImportedData`)
 * - kein Signaturbild: das liegt in IndexedDB (`binary-storage.js`) und wird
 *   vom Verlauf weder kopiert noch gelöscht
 * - kein Netz: alles bleibt lokal in eigenen Storage-Keys
 */

import { entferneBefehl, haengeStylesheetEin, notify, registriereBefehl, zeigeWennGestylt } from '../../js/core.js';
import { feldWert } from '../../js/field.js';
import {
  applyImportedData,
  buildDinLetterPayload,
  exportDocumentToFile,
  loadJSON,
  parseDinLetterPayload,
  saveJSON,
} from '../../js/persistence.js';
import { letterState, toWire } from '../../js/state.js';
import { applyValue } from '../../js/state-binding.js';

/* =========================================================================================
 * 1. GRENZEN UND SCHLUESSEL
 * ========================================================================================= */

/** Verlaufs-Schlüssel. Bewusst NICHT `STORAGE_KEYS.*`: der Verlauf ist ein
 *  Archiv, kein Entwurf. */
export const HISTORY_KEY = 'din_history';

/** Zehn Briefe, wie im Backlog beschrieben. */
export const HISTORY_LIMIT = 10;

/** Zusätzliche Deckelung nach Bytes — ein Brief mit viel Rich-Text kann
 *  einzeln schon groß sein. 512 KiB passen sicher in die übliche 5-MB-Quota. */
export const HISTORY_BYTES = 512 * 1024;

/**
 * Eigene Schlüssel für die Adressbücher.
 *
 * Bewusst NICHT `STORAGE_KEYS.addresses` (`din_local_addresses`): dort liegt
 * die *abgeleitete* Adress-Historie aus der Suche, und `draft-manager.js`
 * löscht sie beim Zurücksetzen bewusst ("gehoert zum Brief, nicht zu den
 * Praeferenzen", Zeile 476–482). Ein Adressbuch ist dagegen vom Nutzer
 * getippt — es darf nicht verschwinden, weil jemand den Brief zurücksetzt.
 */
export const BOOK_KEYS = /** @type {const} */ ({
  sender: 'din_addressbook_sender',
  recipient: 'din_addressbook_recipient',
});

/* =========================================================================================
 * 2. BRIEF-VERLAUF
 * ========================================================================================= */

/**
 * @typedef {object} HistoryEntry
 * @property {string} id
 * @property {string} savedAt ISO-Zeitstempel
 * @property {string} label Anzeigename (Betreff, sonst Empfänger, sonst Datum)
 * @property {object} payload Export-Payload (Format `dinletter`)
 */

/**
 * Zeitstempel in Berliner Zeit. `Temporal` ist Baseline (Chrome 150+, A48/TM1);
 * die Legacy-`Date`-API ist im Projekt gesperrt. Faellt `Temporal` aus, bleibt
 * der Zeitstempel leer — die Reihenfolge haengt ohnehin an der Array-Position
 * (neueste zuerst), nicht am String.
 * @returns {string}
 */
function jetztIso() {
  try {
    return Temporal.Now.zonedDateTimeISO('Europe/Berlin').toString();
  } catch {
    return '';
  }
}

/** @param {unknown} roh */
function istEintrag(roh) {
  return Boolean(
    roh && typeof roh === 'object' &&
    /** @type {any} */ (roh).payload &&
    typeof /** @type {any} */ (roh).id === 'string' &&
    Array.isArray(/** @type {any} */ (roh).payload.fields),
  );
}

/**
 * Alle Einträge, neueste zuerst. Defekte Einträge werden verworfen, nicht
 * repariert: ein halber Payload lässt sich nicht wiederherstellen.
 * @returns {HistoryEntry[]}
 */
export function listHistory() {
  const roh = /** @type {unknown[]} */ (loadJSON(HISTORY_KEY, []));
  if (!Array.isArray(roh)) return [];
  return /** @type {HistoryEntry[]} */ (roh.filter(istEintrag));
}

/**
 * Baut die Kennung. `crypto.randomUUID` ist in Chrome 150+ in sicheren
 * Kontexten vorhanden; der Fallback hält die Funktion auch auf `file://`
 * benutzbar.
 * @returns {string}
 */
let zaehler = 0;
function neueId() {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  if (c && typeof c.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    c.getRandomValues(bytes);
    return `h-${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
  }
  zaehler += 1;
  return `h-${zaehler}`;
}

/**
 * Anzeigename eines Eintrags: Betreff, sonst Empfänger, sonst Datum.
 * @param {object} payload
 * @returns {string}
 */
export function labelAusPayload(payload) {
  const felder = /** @type {any} */ (payload)?.fields;
  const schema = /** @type {any} */ (payload)?._meta?.schema;
  if (!Array.isArray(felder) || !Array.isArray(schema)) return 'Brief';
  /** @param {string} name @returns {string} */
  const lies = (name) => {
    const i = schema.indexOf(name);
    const wert = i > -1 ? felder[i] : '';
    if (typeof wert !== 'string') return '';
    /* Tags per Index-Scan entfernen statt Regex-replace (CodeQL:
       incomplete-multi-character-sanitization, wie laws.mjs). */
    let text = '';
    let pos = 0;
    for (;;) {
      const start = wert.indexOf('<', pos);
      if (start < 0) { text += wert.slice(pos); break; }
      text += wert.slice(pos, start);
      const ende = wert.indexOf('>', start + 1);
      if (ende < 0) break;
      pos = ende + 1;
    }
    return text.trim();
  };
  return lies('betreff') || lies('empfaenger-firma') || lies('empfaenger-name') || lies('datum') || 'Brief';
}

/**
 * Zwei Payloads beschreiben denselben Brief? Vergleich über die Feldwerte und
 * das Layout — nicht über `generated_at`, sonst wäre jeder Autosave neu.
 * @param {object} a
 * @param {object} b
 * @returns {boolean}
 */
function gleicherBrief(a, b) {
  try {
    return JSON.stringify({ f: /** @type {any} */ (a).fields, l: /** @type {any} */ (a).layout }) ===
      JSON.stringify({ f: /** @type {any} */ (b).fields, l: /** @type {any} */ (b).layout });
  } catch {
    return false;
  }
}

/** @param {object} payload */
function groesse(payload) {
  try {
    return JSON.stringify(payload).length;
  } catch {
    return HISTORY_BYTES + 1;
  }
}

/**
 * Legt einen Brief in den Verlauf. Ist es derselbe wie der neueste Eintrag,
 * wird nur der Zeitstempel erneuert (kein Doppel-Eintrag nach Autosave).
 *
 * @param {Record<string, string | boolean>} draft
 * @param {Record<string, any> | null} [settings]
 * @param {{ limit?: number, bytes?: number }} [optionen]
 * @returns {{ ok: boolean, eintraege: number }} `ok: false` heißt: Speicher voll
 *   oder Brief zu groß — der Verlauf bleibt dann unverändert.
 */
export function saveToHistory(draft, settings = null, optionen = {}) {
  const limit = optionen.limit ?? HISTORY_LIMIT;
  const maxBytes = optionen.bytes ?? HISTORY_BYTES;
  const payload = buildDinLetterPayload(draft, settings);
  const groesseBrief = groesse(payload);
  if (groesseBrief > maxBytes) return { ok: false, eintraege: listHistory().length };

  const bisher = listHistory();
  const kopf = bisher[0];
  /** @type {HistoryEntry} */
  const eintrag = {
    id: kopf && gleicherBrief(kopf.payload, payload) ? kopf.id : neueId(),
    savedAt: jetztIso(),
    label: labelAusPayload(payload),
    payload,
  };

  const ohneDoppel = kopf && eintrag.id === kopf.id ? bisher.slice(1) : bisher;
  const liste = [eintrag, ...ohneDoppel].slice(0, limit);

  /* Byte-Deckel: von hinten verwerfen, bis es passt. Mindestens ein Eintrag
     bleibt stehen, auch wenn er den Deckel allein überschreitet — sonst wäre
     der Verlauf bei großen Briefen dauerhaft leer. */
  const passt = () => liste.reduce((s, e) => s + groesse(e.payload), 0) <= maxBytes;
  while (liste.length > 1 && !passt()) liste.pop();

  return { ok: saveJSON(HISTORY_KEY, liste), eintraege: liste.length };
}

/**
 * @param {string} id
 * @returns {boolean} true, wenn etwas entfernt wurde
 */
export function deleteHistoryEntry(id) {
  const bisher = listHistory();
  const rest = bisher.filter((e) => e.id !== id);
  if (rest.length === bisher.length) return false;
  return saveJSON(HISTORY_KEY, rest);
}

/** @returns {boolean} */
export function clearHistory() {
  return saveJSON(HISTORY_KEY, []);
}

/**
 * Wandelt einen Verlaufseintrag in das, was `applyImportedData` erwartet.
 * Der Rückgabewert ist das Ergebnis des geprüften Parsers — kein eigener
 * Wiederherstellungsweg, keine zweite Wahrheit.
 * @param {string} id
 * @returns {import('../../js/persistence.js').DinLetterParseResult | null}
 */
export function historyToImport(id) {
  const eintrag = listHistory().find((e) => e.id === id);
  if (!eintrag) return null;
  return parseDinLetterPayload(eintrag.payload);
}

/* =========================================================================================
 * 3. ADRESSBÜCHER
 * ========================================================================================= */

/**
 * Ein Adressbuch-Eintrag spiegelt **1:1 die Brief-Felder**. Es wird nichts
 * zerlegt (Straße/Hausnummer, PLZ/Ort): das ist Aufgabe des Parsers, nicht des
 * Buchs. Was der Nutzer im Brief stehen hat, steht auch hier.
 *
 * @typedef {object} BookEntry
 * @property {string} id
 * @property {'sender' | 'recipient'} kind
 * @property {string} label Anzeigename (Name, Firma oder erste Zeile)
 * @property {string} [name]
 * @property {string} [firma]
 * @property {string} [strasse]
 * @property {string} [ort]
 * @property {string} [tel]
 * @property {string} [mail]
 * @property {string} usedAt ISO-Zeitstempel der letzten Verwendung
 */

/**
 * @param {'sender' | 'recipient'} kind
 * @returns {BookEntry[]}
 */
export function listBook(kind) {
  const schluessel = BOOK_KEYS[kind];
  if (!schluessel) return [];
  const roh = /** @type {unknown[]} */ (loadJSON(schluessel, []));
  if (!Array.isArray(roh)) return [];
  return /** @type {BookEntry[]} */ (
    roh.filter((e) => Boolean(e && typeof e === 'object' && /** @type {any} */ (e).id))
  );
}

/**
 * Anzeigename: Name, sonst Firma, sonst Straße/Ort.
 * @param {Partial<BookEntry>} eintrag
 * @returns {string}
 */
export function bookLabel(eintrag) {
  return [eintrag.name, eintrag.firma, eintrag.strasse, eintrag.ort]
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .find(Boolean) || 'Ohne Namen';
}

/**
 * Legt einen Eintrag an oder aktualisiert ihn. Gleichheit wird über die
 * Adressbestandteile geprüft, nicht über die ID — sonst entstünde bei jedem
 * Speichern ein neuer Eintrag.
 *
 * @param {'sender' | 'recipient'} kind
 * @param {{ name?: string, firma?: string, strasse?: string, ort?: string, tel?: string, mail?: string }} daten
 * @returns {{ ok: boolean, eintrag: BookEntry }}
 */
export function saveBookEntry(kind, daten) {
  const schluessel = BOOK_KEYS[kind];
  /** @type {BookEntry} */
  const eintrag = {
    id: neueId(),
    kind,
    label: '',
    name: (daten.name || '').trim(),
    firma: (daten.firma || '').trim(),
    strasse: (daten.strasse || '').trim(),
    ort: (daten.ort || '').trim(),
    tel: (daten.tel || '').trim(),
    mail: (daten.mail || '').trim(),
    usedAt: jetztIso(),
  };
  eintrag.label = bookLabel(eintrag);

  const bisher = listBook(kind);
  /** @param {BookEntry} a @param {BookEntry} b @returns {boolean} */
  const gleich = (a, b) =>
    ['name', 'firma', 'strasse', 'ort'].every(
      (k) => String(/** @type {any} */ (a)[k] || '').toLowerCase() === String(/** @type {any} */ (b)[k] || '').toLowerCase(),
    );
  const vorhanden = bisher.find((e) => gleich(e, eintrag));
  const liste = vorhanden
    ? bisher.map((e) => (e.id === vorhanden.id ? { ...eintrag, id: vorhanden.id } : e))
    : [eintrag, ...bisher];

  return { ok: saveJSON(schluessel, liste), eintrag };
}

/**
 * @param {'sender' | 'recipient'} kind
 * @param {string} id
 * @returns {boolean}
 */
export function deleteBookEntry(kind, id) {
  const bisher = listBook(kind);
  const rest = bisher.filter((e) => e.id !== id);
  if (rest.length === bisher.length) return false;
  return saveJSON(BOOK_KEYS[kind], rest);
}

/**
 * Baut aus einem Eintrag die Brief-Felder. Der Aufrufer setzt sie über
 * `Field.setValue` — hier wird nichts ins DOM geschrieben.
 * @param {'sender' | 'recipient'} kind
 * @param {BookEntry} eintrag
 * @returns {Record<string, string>}
 */
export function bookEntryToFields(kind, eintrag) {
  /* Absichtlich ausgeschrieben statt ueber eine Tabelle: die beiden Formulare
     haben unterschiedliche Felder, und eine Liste mit fuenf Namen fuer vier
     Ziel-IDs war genau die Sorte Verschiebung, die man nicht sieht. */
  if (kind === 'sender') {
    return {
      'absender-name': eintrag.name || '',
      'absender-strasse': eintrag.strasse || '',
      'absender-ort': eintrag.ort || '',
      'absender-tel': eintrag.tel || '',
      'absender-mail': eintrag.mail || '',
    };
  }
  return {
    'empfaenger-firma': eintrag.firma || '',
    'empfaenger-name': eintrag.name || '',
    'empfaenger-strasse': eintrag.strasse || '',
    'empfaenger-ort': eintrag.ort || '',
  };
}

/* =========================================================================================
 * 4. EXPORT / IMPORT (eigene Datei, nicht im Kern-Schema-Export)
 * ========================================================================================= */

export const EXPORT_FORMAT = 'verlauf-export';

/** @returns {{ format: string, version: number, sender: BookEntry[], recipient: BookEntry[], history: HistoryEntry[] }} */
export function exportiereDaten() {
  return {
    format: EXPORT_FORMAT,
    version: 1,
    sender: listBook('sender'),
    recipient: listBook('recipient'),
    history: listHistory(),
  };
}

/**
 * Führt eine Export-Datei mit dem Bestand zusammen (nichts wird ersetzt):
 * Bücher über die Gleichheitsprüfung von `saveBookEntry`, Verlauf über die
 * Eintrags-ID, danach Ringpuffer- und Byte-Deckel wie beim Speichern.
 * @param {unknown} eingabe geparstes JSON oder Rohtext
 * @returns {{ ok: boolean, sender: number, recipient: number, history: number }}
 */
export function importiereDaten(eingabe) {
  const leer = { ok: false, sender: 0, recipient: 0, history: 0 };
  let daten = eingabe;
  if (typeof eingabe === 'string') {
    try { daten = JSON.parse(eingabe); } catch { return leer; }
  }
  if (!daten || typeof daten !== 'object') return leer;
  const d = /** @type {any} */ (daten);
  if (d.format !== EXPORT_FORMAT || d.version !== 1) return leer;

  let sender = 0;
  let recipient = 0;
  for (const kind of /** @type {const} */ (['sender', 'recipient'])) {
    const liste = Array.isArray(d[kind]) ? d[kind] : [];
    for (const roh of liste) {
      if (!roh || typeof roh !== 'object') continue;
      const { ok } = saveBookEntry(kind, roh);
      if (ok) { if (kind === 'sender') sender += 1; else recipient += 1; }
    }
  }

  let history = 0;
  const fremd = Array.isArray(d.history) ? d.history.filter(istEintrag) : [];
  if (fremd.length > 0) {
    const bekannt = new Set(listHistory().map((e) => e.id));
    const neu = fremd.filter((/** @type {HistoryEntry} */ e) => !bekannt.has(e.id));
    const liste = [...listHistory(), ...neu].slice(0, HISTORY_LIMIT);
    const passt = () => liste.reduce((s, e) => s + groesse(e.payload), 0) <= HISTORY_BYTES;
    while (liste.length > 1 && !passt()) liste.pop();
    if (saveJSON(HISTORY_KEY, liste)) history = neu.length;
  }
  return { ok: true, sender, recipient, history };
}

/* =========================================================================================
 * 5. OBERFLÄCHE (activate/dispose, Panel fest positioniert — G2 Pattex:
 *    die Seitenleiste bekommt keinen neuen Inhalt und springt nie)
 * ========================================================================================= */

const PANEL_ID = 'addon-verlauf';
const CSS_ID = 'addon-verlauf-css';
const BEFEHL = 'verlauf-aktion';

/** @type {(() => void) | null} */
let cleanup = null;

/** Entfernt Panel, Stylesheet und Befehl. Daten bleiben liegen. */
export function dispose() {
  if (cleanup) cleanup();
}

/** @param {string} id @returns {string} */
function feldText(id) {
  const wert = feldWert(id);
  return typeof wert === 'string' ? wert.trim() : '';
}

/**
 * @param {{ signal?: AbortSignal }} [ctx]
 * @returns {() => void}
 */
export function activate(ctx = {}) {
  dispose();
  if (typeof document === 'undefined') return () => {};

  const stil = haengeStylesheetEin(CSS_ID, new URL('./verlauf.css', import.meta.url).href);
  const panel = document.createElement('section');
  panel.id = PANEL_ID;
  panel.hidden = true;
  zeigeWennGestylt(panel, stil);
  panel.className = 'verlauf-panel nicht-drucken';

  const status = document.createElement('output');
  status.className = 'verlauf-status';

  /** @param {string} text @param {string} aktion @param {Record<string, string>} [daten] */
  const knopf = (text, aktion, daten = {}) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-kompakt';
    b.textContent = text;
    b.setAttribute('commandfor', PANEL_ID);
    b.setAttribute('command', `--${BEFEHL}`);
    b.dataset.aktion = aktion;
    for (const [k, v] of Object.entries(daten)) b.dataset[k] = v;
    return b;
  };

  /** @param {string} titel @param {HTMLElement[]} kinder */
  const gruppe = (titel, kinder) => {
    const details = document.createElement('details');
    details.className = 'verlauf-gruppe';
    const summary = document.createElement('summary');
    summary.textContent = titel;
    details.append(summary, ...kinder);
    return details;
  };

  /** @param {'sender' | 'recipient'} kind */
  const buchZeilen = (kind) => {
    const eintraege = listBook(kind);
    if (eintraege.length === 0) {
      const leer = document.createElement('p');
      leer.className = 'verlauf-leer';
      leer.textContent = 'Noch keine Einträge.';
      return [leer];
    }
    return eintraege.map((e) => {
      const zeile = document.createElement('div');
      zeile.className = 'verlauf-zeile';
      const name = document.createElement('span');
      name.textContent = e.label;
      zeile.append(
        name,
        knopf('Laden', 'buch-laden', { kind, id: e.id }),
        knopf('Löschen', 'buch-loeschen', { kind, id: e.id }),
      );
      return zeile;
    });
  };

  const verlaufZeilen = () => {
    const eintraege = listHistory();
    if (eintraege.length === 0) {
      const leer = document.createElement('p');
      leer.className = 'verlauf-leer';
      leer.textContent = 'Noch keine Briefe im Verlauf.';
      return [leer];
    }
    return eintraege.map((e) => {
      const zeile = document.createElement('div');
      zeile.className = 'verlauf-zeile';
      const name = document.createElement('span');
      name.textContent = e.label;
      zeile.append(
        name,
        knopf('Wiederherstellen', 'verlauf-laden', { id: e.id }),
        knopf('Löschen', 'verlauf-loeschen', { id: e.id }),
      );
      return zeile;
    });
  };

  const datei = document.createElement('input');
  datei.type = 'file';
  datei.accept = 'application/json,.json';
  datei.hidden = true;

  const zeichne = () => {
    const titel = document.createElement('h3');
    titel.textContent = 'Adressbuch & Verlauf';
    const hinweis = document.createElement('p');
    hinweis.className = 'verlauf-hinweis';
    hinweis.textContent = 'Alles bleibt lokal in diesem Browser. Einträge entstehen nur per Klick.';
    panel.replaceChildren(
      titel,
      hinweis,
      gruppe('Absender-Profile', [
        knopf('Aktuellen Absender merken', 'buch-merken', { kind: 'sender' }),
        ...buchZeilen('sender'),
      ]),
      gruppe('Empfänger-Adressbuch', [
        knopf('Aktuellen Empfänger merken', 'buch-merken', { kind: 'recipient' }),
        ...buchZeilen('recipient'),
      ]),
      gruppe('Brief-Verlauf (letzte 10)', [
        knopf('Aktuellen Brief in den Verlauf', 'verlauf-merken'),
        ...verlaufZeilen(),
        knopf('Verlauf leeren', 'verlauf-leeren'),
      ]),
      gruppe('Export / Import', [
        knopf('Daten exportieren', 'export'),
        knopf('Daten importieren', 'import'),
      ]),
      status,
      datei,
    );
  };

  /** @param {string} text */
  const melde = (text) => { status.textContent = text; };

  /** @param {HTMLElement | null} quelle */
  const onAktion = async (quelle) => {
    const aktion = quelle?.dataset.aktion;
    const kind = /** @type {'sender' | 'recipient'} */ (quelle?.dataset.kind || 'sender');
    const id = quelle?.dataset.id || '';
    if (aktion === 'buch-merken') {
      const daten = kind === 'sender'
        ? { name: feldText('absender-name'), strasse: feldText('absender-strasse'), ort: feldText('absender-ort'), tel: feldText('absender-tel'), mail: feldText('absender-mail') }
        : { firma: feldText('empfaenger-firma'), name: feldText('empfaenger-name'), strasse: feldText('empfaenger-strasse'), ort: feldText('empfaenger-ort') };
      if (!Object.values(daten).some(Boolean)) { melde('Nichts zu merken: Felder sind leer.'); return; }
      const { ok, eintrag } = saveBookEntry(kind, daten);
      melde(ok ? `Gemerkt: ${eintrag.label}` : 'Speichern fehlgeschlagen (Speicher voll?).');
      zeichne();
    } else if (aktion === 'buch-laden') {
      const eintrag = listBook(kind).find((e) => e.id === id);
      if (!eintrag) return;
      /* Nur die Adressfelder, Rest des Briefs unverändert; über die Naht
         mit Origin 'addon' (ausdrücklicher Nutzer-Klick, #57). */
      for (const [feld, wert] of Object.entries(bookEntryToFields(kind, eintrag))) {
        applyValue(feld, wert, 'addon');
      }
      melde(`Geladen: ${eintrag.label}`);
    } else if (aktion === 'buch-loeschen') {
      if (deleteBookEntry(kind, id)) melde('Eintrag gelöscht.');
      zeichne();
    } else if (aktion === 'verlauf-merken') {
      const { ok, eintraege } = saveToHistory(toWire(letterState));
      melde(ok ? `Im Verlauf (${eintraege} Briefe).` : 'Brief zu groß oder Speicher voll — Verlauf unverändert.');
      zeichne();
    } else if (aktion === 'verlauf-laden') {
      const ergebnis = historyToImport(id);
      if (!ergebnis?.ok) { melde('Eintrag ist defekt und wurde nicht geladen.'); return; }
      /* Geprüfter Import-Pfad; Reload stellt RAM + Projektion her wie beim
         Datei-Import. Aktueller Brief wird ersetzt. */
      if (!applyImportedData(ergebnis, { reloadFn: () => window.location.reload() })) {
        melde('Wiederherstellen fehlgeschlagen (Speicher voll?).');
      }
    } else if (aktion === 'verlauf-loeschen') {
      if (deleteHistoryEntry(id)) melde('Verlaufseintrag gelöscht.');
      zeichne();
    } else if (aktion === 'verlauf-leeren') {
      /* Zwei-Schritt-Bestätigung statt Dialog: erster Klick schärft. */
      if (quelle && quelle.dataset.scharf !== 'ja') {
        quelle.dataset.scharf = 'ja';
        quelle.textContent = 'Wirklich leeren?';
        return;
      }
      clearHistory();
      melde('Verlauf geleert. Adressbücher bleiben.');
      zeichne();
    } else if (aktion === 'export') {
      const ok = await exportDocumentToFile(
        /** @type {any} */ (exportiereDaten()),
        'adressbuch-verlauf.json',
      );
      melde(ok ? 'Exportiert.' : 'Export abgebrochen.');
    } else if (aktion === 'import') {
      datei.click();
    }
  };

  const onDatei = async () => {
    const file = datei.files?.[0];
    datei.value = '';
    if (!file) return;
    const ergebnis = importiereDaten(await file.text());
    if (!ergebnis.ok) {
      notify('Import abgelehnt: keine Adressbuch-/Verlaufs-Datei.', 'error');
      melde('Import abgelehnt: falsches Format.');
      return;
    }
    melde(`Importiert: ${ergebnis.sender} Absender, ${ergebnis.recipient} Empfänger, ${ergebnis.history} Briefe.`);
    zeichne();
  };
  datei.addEventListener('change', onDatei);

  registriereBefehl(BEFEHL, onAktion);
  zeichne();
  document.body.append(panel);

  cleanup = () => {
    entferneBefehl(BEFEHL);
    datei.removeEventListener('change', onDatei);
    panel.remove();
    document.getElementById(CSS_ID)?.remove();
    cleanup = null;
  };
  if (ctx.signal) ctx.signal.addEventListener('abort', cleanup, { once: true });
  return cleanup;
}

/**
 * @param {string} action
 * @returns {boolean}
 */
export function run(action) {
  if (action === 'dispose') { dispose(); return true; }
  return false;
}
