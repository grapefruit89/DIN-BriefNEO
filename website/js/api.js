// @ts-check
// @adr [[ADR-JS]]
/**
 * @file api.js — `window.dinApi`: die Brief-Schnittstelle für Agenten und Skripte.
 *
 * Warum: Ein Agent soll den Brief **schreiben** können, ohne das DOM zu
 * interpretieren. Alles hier ist ein dünner Aufsatz auf vorhandener Logik —
 * `applyValue` (Rendering + Persistenz), `ortsVorschlaege`, `formatDatum`,
 * `salutationVarianten`, `buildDINLetterJSON`. Keine zweite Wahrheit, keine
 * Fremdbibliothek, keine Netzverbindung.
 *
 * Bewusst NICHT enthalten: Drucken, Datei-Dialoge (Unterschrift/Schrift),
 * Dialoge. Diese brauchen eine Nutzergeste und bleiben dem Menschen vorbehalten.
 *
 * Antwortformat: immer ein Objekt mit `ok: true/false` — nie werfen, damit ein
 * Agent aus dem Ergebnis lernen kann statt aus einem Stacktrace.
 */

import { Events, eventBus } from './core.js';
import { collectDraft, draftFieldIds } from './document.js';
import { stripHtmlToPlaintext } from './draft-model.js';
import { formatDatum } from './format.js';
import { buildDINLetterJSON } from './persistence.js';
import { SALUTATION_TONES, SalutationEngine, salutationVarianten } from './salutation.js';
import { applyValue } from './state-binding.js';

/** Felder, die die API beschreiben darf (Reihenfolge = Briefablauf). */
export const API_FELDER = [
  'empfaenger-firma',
  'empfaenger-name',
  'empfaenger-strasse',
  'empfaenger-ort',
  'absender-name',
  'absender-strasse',
  'absender-ort',
  'absender-tel',
  'absender-mail',
  'datum',
  'vermerke',
  'betreff',
  'anrede',
  'text',
  'grussformel',
  'unterschrift',
  'anlagen-angabe',
  'fuss-firma',
  'fuss-sitz',
  'fuss-gericht',
  'fuss-hrb',
  'fuss-vorstand',
  'fuss-gf',
  'fuss-stnr',
  'fuss-ustid',
  'fuss-bank',
  'fuss-iban',
  'fuss-bic',
  'fuss-anschrift'
];

/** Schalter, die die API umlegen darf. */
export const API_SCHALTER = ['toggle-anlagen', 'toggle-fuss', 'toggle-falzmarken', 'toggle-fokus-modus'];

/**
 * @typedef {{ ok: true } & Record<string, unknown>} ApiOk
 * @typedef {{ ok: false, fehler: string, feld?: string, max?: number, laenge?: number, rolle?: string, gesetzt?: Record<string, string> }} ApiFehler
 */

/**
 * @param {string} id
 * @returns {HTMLElement | null}
 */
function element(id) {
  return document.getElementById(id);
}

/**
 * Agenten schreiben reinen Text. Fett, Kursiv, Durchgestrichen, Zitate und
 * `span.brief-kommentar` entstehen ausschliesslich von Hand im Editor; ein
 * HTML-String von aussen (WebMCP, Live-Bridge, Konsole) wird deshalb vor dem
 * Schreiben auf Text reduziert. Der JSON-Import und der Draft-Restore laufen
 * **nicht** hier durch — dort haelt `sanitizeRichText` die Format-Allowlist.
 * @param {unknown} wert
 * @returns {string}
 */
function alsPlaintext(wert) {
  const text = String(wert ?? '');
  /* Nur echter Markup wird angefasst: "Betrag < 100 EUR" bleibt unveraendert. */
  if (!/<[a-z!/][^>]*>/i.test(text)) return text;
  /* Absatzgrenzen vor dem Tag-Strip retten: sonst kleben "</p><p>" ohne
     Trenner zusammen. <br> und <li> behandelt stripHtmlToPlaintext selbst. */
  const mitUmbruechen = text.replace(/<\/(?:p|div|blockquote|li|h[1-6])\s*>/gi, '\n');
  return stripHtmlToPlaintext(mitUmbruechen);
}

/**
 * Schreibt ein Feld und meldet die Aenderung.
 *
 * `applyValue` ist der **Programm**-Schreiber: es schreibt DOM + Zustand,
 * feuert aber bewusst kein `input` (sonst Endlosschleifen). Genau dieses
 * Signal brauchen die Kopplungen — die Ruecksendezeile (`initSenderSync`)
 * haengt an `DOCUMENT_CHANGED`, nicht am DOM-Event.
 *
 * Der Wert wird hier auf reinen Text reduziert (siehe `alsPlaintext`); alle
 * API-Wege (`setzen`, `adresse`, `anrede`, `datum`) laufen durch diese Naht.
 * @param {string} id
 * @param {unknown} wert
 * @returns {string} der tatsaechlich geschriebene Text
 */
function schreibe(id, wert) {
  const text = alsPlaintext(wert);
  applyValue(id, text, 'logic');
  eventBus.publish(Events.DOCUMENT_CHANGED, { origin: 'logic', feld: id });
  eventBus.publish(Events.DOCUMENT_SAVE_REQUESTED, { debounce: true });
  return text;
}

/**
 * Prüft einen Text gegen die echte Feldgrenze (B98).
 *
 * `maxlength` greift nur bei Tastatureingaben. Ein Agent schreibt
 * programmatisch daran vorbei, bekommt „0 Fehler" und der Druck schneidet den
 * Rest wortlos ab. Deshalb prüft die Naht selbst.
 * @param {string} id
 * @param {string} text
 * @returns {{ max: number, laenge: number } | null}
 */
function grenze(id, text) {
  const el = element(id);
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return null;
  if (el.maxLength <= 0) return null;
  if (text.length <= el.maxLength) return null;
  return { max: el.maxLength, laenge: text.length };
}

/**
 * Wert eines Feldes (Input/Textarea oder contenteditable).
 * @param {string} id
 * @returns {string | boolean | null}
 */
export function feldWert(id) {
  const el = element(id);
  if (!el) return null;
  if (el instanceof HTMLInputElement) {
    if (el.type === 'checkbox') return el.checked;
    return el.value;
  }
  if (el instanceof HTMLTextAreaElement) return el.value;
  return (el.textContent || '').trim();
}

/**
 * Baut `window.dinApi`. Ohne die Felder im DOM passiert nichts (Test/CLI).
 * @returns {void}
 */
export function initApi() {
  if (!element('betreff')) return;

  const api = {
    version: '1.0',

    /**
     * Was die API kann — maschinenlesbar, damit ein Agent nicht raten muss.
     * @returns {ApiOk}
     */
    hilfe() {
      return {
        ok: true,
        version: api.version,
        felder: API_FELDER,
        schalter: API_SCHALTER,
        funktionen: {
          lesen: 'lesen() → alle Feldwerte',
          setzen: 'setzen(id, wert) → ein Feld schreiben (String oder boolean bei Schaltern); HTML wird auf reinen Text reduziert',
          anrede: 'anrede(name, firma?, tonalitaet?) → Anrede + Grußformel, tonalitaet: formal|polite|casual',
          adresse: 'adresse("empfaenger"|"absender", {firma?, name?, strasse?, ort?})',
          datum: 'datum("2026-11-22" | "22.11.2026" | "22. November 2026") → schreibt die Langform',
          exportieren: 'exportieren() → DIN-Letter-JSON-Objekt'
        },
        hinweis: 'Drucken, Datei-Uploads und Dialoge sind bewusst nicht Teil der API.'
      };
    },

    /**
     * Alle Feldwerte lesen.
     * @returns {ApiOk}
     */
    lesen() {
      /** @type {Record<string, string | boolean | null>} */
      const werte = {};
      for (const id of API_FELDER) {
        const wert = feldWert(id);
        if (wert !== null) werte[id] = wert;
      }
      for (const id of API_SCHALTER) {
        const el = element(id);
        if (el instanceof HTMLInputElement) werte[id] = el.checked;
      }
      const ids = draftFieldIds(document);
      return { ok: true, felder: werte, anzahlFelder: ids.length };
    },

    /**
     * Ein Feld schreiben.
     * @param {string} id
     * @param {string | boolean} wert
     * @returns {ApiOk | ApiFehler}
     */
    setzen(id, wert) {
      if (typeof id !== 'string' || !id) return { ok: false, fehler: 'id fehlt' };
      if (API_SCHALTER.includes(id)) {
        const el = element(id);
        if (!(el instanceof HTMLInputElement)) return { ok: false, fehler: `Schalter ${id} nicht vorhanden` };
        el.checked = Boolean(wert);
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return { ok: true, id, wert: el.checked };
      }
      if (!API_FELDER.includes(id)) {
        return { ok: false, fehler: `unbekanntes Feld "${id}" — hilfe() zeigt die Liste` };
      }
      const el = element(id);
      if (!el) return { ok: false, fehler: `Feld "${id}" nicht im Dokument` };
      const lang = grenze(id, alsPlaintext(wert));
      if (lang) {
        return {
          ok: false,
          fehler: `„${id}" ist ${lang.laenge} Zeichen lang, erlaubt sind ${lang.max}. Wert nicht geschrieben.`,
          feld: id,
          max: lang.max,
          laenge: lang.laenge
        };
      }
      const geschrieben = schreibe(id, wert);
      return { ok: true, id, wert: geschrieben };
    },

    /**
     * Anrede und Grußformel setzen. Ohne Tonalität wird die aus dem Namen
     * abgeleitete Variante genommen (erste), sonst die passende Stufe.
     * @param {string} name
     * @param {string} [firma]
     * @param {'formal' | 'polite' | 'casual'} [tonalitaet]
     * @returns {ApiOk | ApiFehler}
     */
    anrede(name, firma = '', tonalitaet = 'formal') {
      if (!String(name || '').trim()) return { ok: false, fehler: 'name fehlt' };
      const varianten = salutationVarianten(name, firma, null);
      const ton = tonalitaet in SALUTATION_TONES ? tonalitaet : 'formal';
      const treffer = varianten.find((v) => v.style === ton) ?? varianten[0];
      if (!treffer) return { ok: false, fehler: 'keine Anrede-Variante gefunden' };
      schreibe('anrede', treffer.anrede);
      schreibe('grussformel', SalutationEngine.getClosing(treffer.style));
      return {
        ok: true,
        anrede: treffer.anrede,
        grussformel: SalutationEngine.getClosing(treffer.style),
        tonalitaet: treffer.style,
        weitereVarianten: varianten.map((v) => v.anrede)
      };
    },

    /**
     * Adressblock setzen. Leere Angaben werden übersprungen (nichts wird
     * gelöscht, was der Nutzer schon eingetragen hat).
     * @param {'empfaenger' | 'absender'} rolle
     * @param {{ firma?: string, name?: string, strasse?: string, ort?: string }} daten
     * @returns {ApiOk | ApiFehler}
     */
    adresse(rolle, daten = {}) {
      if (rolle !== 'empfaenger' && rolle !== 'absender') {
        return { ok: false, fehler: 'rolle muss "empfaenger" oder "absender" sein' };
      }
      /** @type {Record<string, string>} */
      const gesetzt = {};
      /** @type {string[]} */
      const fehler = [];
      const paare = [
        ['firma', `${rolle}-firma`],
        ['name', `${rolle}-name`],
        ['strasse', `${rolle}-strasse`],
        ['ort', `${rolle}-ort`]
      ];
      for (const [schluessel, feldId] of paare) {
        const wert = String(daten[/** @type {keyof typeof daten} */ (schluessel)] ?? '').trim();
        if (!wert) continue;
        if (!element(feldId)) continue;
        const lang = grenze(feldId, wert);
        if (lang) {
          fehler.push(`„${feldId}" ist ${lang.laenge} Zeichen lang, erlaubt sind ${lang.max}. Wert nicht geschrieben.`);
          continue;
        }
        gesetzt[feldId] = schreibe(feldId, wert);
      }
      if (Object.keys(gesetzt).length === 0) {
        return {
          ok: false,
          fehler: fehler.length ? fehler.join(' ') : 'keine verwertbaren Angaben (firma, name, strasse, ort)'
        };
      }
      /* Teilweise geschrieben: die passenden Felder stehen, der Ueberlauf wird
         gemeldet statt still gekuerzt (B98). */
      if (fehler.length) {
        return { ok: false, rolle, gesetzt, fehler: fehler.join(' ') };
      }
      return { ok: true, rolle, gesetzt };
    },

    /**
     * Datum in deutscher Langform schreiben.
     * @param {string} eingabe ISO, TT.MM.JJJJ oder Langform
     * @returns {ApiOk | ApiFehler}
     */
    datum(eingabe) {
      const formatiert = formatDatum(String(eingabe || ''), { format: 'alpha' });
      if (!formatiert || formatiert === String(eingabe || '')) {
        return { ok: false, fehler: `Datum "${eingabe}" nicht erkannt (ISO, TT.MM.JJJJ oder Langform)` };
      }
      schreibe('datum', formatiert);
      return { ok: true, datum: formatiert };
    },

    /**
     * Brief als JSON (dieselbe Struktur wie „Speichern (.json)").
     * @returns {ApiOk}
     */
    exportieren() {
      return { ok: true, brief: buildDINLetterJSON(collectDraft) };
    }
  };

  /** @type {any} */ (window).dinApi = api;
}
