// @ts-check
// @adr [[ADR-DATA-PERSISTENCE]] {SchemaV5}

/**
 * @file schema.js — Kanonische Feld-Reihenfolge des Briefdokuments (Schema v5).
 * Eigene Datei, weil sowohl der Export (persistence.js) als auch der
 * Sitzungszustand (state.js) dieselbe Liste brauchen — ein Import von
 * persistence.js aus dem Zustand heraus würde einen Modul-Zyklus erzeugen.
 * Reine Daten, kein Laufzeitcode.
 */

/**
 * Kanonische Schema-Definition für Briefdokumente (Schema v5, Tuple-Format).
 * Definiert die exakte Index-Reihenfolge aller Dokumentenfelder im serialisierten Array.
 */
export const DOCUMENT_SCHEMA_V5 = [
  'rucksendeangabe', 'vermerke',
  'empfaenger-firma', 'empfaenger-name', 'empfaenger-strasse', 'empfaenger-ort',
  'absender-name', 'absender-strasse', 'absender-ort', 'absender-tel', 'absender-mail',
  'datum', 'spacer', 'betreff', 'anrede', 'text', 'grussformel', 'unterschrift',
  'anlagen-angabe',
  'fuss-firma', 'fuss-sitz', 'fuss-gericht', 'fuss-hrb', 'fuss-vorstand', 'fuss-gf',
  'fuss-stnr', 'fuss-ustid', 'fuss-bank', 'fuss-iban', 'fuss-bic', 'fuss-anschrift',
  'toggle-anlagen', 'toggle-fuss'
];

/**
 * Eigentümer-Klasse je Feld (#57, Echo-Regel-Landkarte):
 * - system:    Logik/Autofill/Spiegelung ist Wahrheit, darf schreiben.
 * - nutzer:    Nur Nutzer oder ausdrücklich von ihm ausgelöste Aktion
 *              (Addon-Klick, Agenten-API, Import) schreibt; Autofill nie.
 * - saat:      Default wird gesät, danach gehört das Feld dem Nutzer
 *              (userSet-Muster: Datum, Anrede, Gruß, Postvermerk).
 * - abgeleitet: Aus Geometrie/Regeln berechnet, nicht direkt einstellbar.
 * Kein Feld ohne Klasse — Gate in test/all.js.
 * @type {Record<string, 'system'|'nutzer'|'saat'|'abgeleitet'>}
 */
export const FELD_EIGENTUEMER = {
  'rucksendeangabe': 'system',
  'vermerke': 'saat',
  'empfaenger-firma': 'system',
  'empfaenger-name': 'nutzer',
  'empfaenger-strasse': 'system',
  'empfaenger-ort': 'system',
  'absender-name': 'nutzer',
  'absender-strasse': 'nutzer',
  'absender-ort': 'system',
  'absender-tel': 'nutzer',
  'absender-mail': 'nutzer',
  'datum': 'saat',
  'spacer': 'abgeleitet',
  'betreff': 'nutzer',
  'anrede': 'saat',
  'text': 'nutzer',
  'grussformel': 'saat',
  'unterschrift': 'nutzer',
  'anlagen-angabe': 'nutzer',
  'fuss-firma': 'nutzer',
  'fuss-sitz': 'nutzer',
  'fuss-gericht': 'nutzer',
  'fuss-hrb': 'nutzer',
  'fuss-vorstand': 'nutzer',
  'fuss-gf': 'nutzer',
  'fuss-stnr': 'nutzer',
  'fuss-ustid': 'nutzer',
  'fuss-bank': 'nutzer',
  'fuss-iban': 'nutzer',
  'fuss-bic': 'nutzer',
  'fuss-anschrift': 'nutzer',
  'toggle-anlagen': 'nutzer',
  'toggle-fuss': 'nutzer'
};

/**
 * Darf ein Schreiber mit diesem Origin das Feld schreiben? (#57-Gate)
 * Autofill ('auto') und stille Logik ('logic') schreiben nie Nutzer-
 * oder abgeleitete Felder. Ausdrücklich ausgelöste Aktionen
 * ('user'/'addon'/'remote'/Import/Reset/Undo/Redo) dürfen Nutzerfelder.
 * @param {string} id
 * @param {string} origin
 * @returns {boolean}
 */
export function darfSchreiben(id, origin) {
  const klasse = FELD_EIGENTUEMER[id];
  if (!klasse) return true; // DOM-Feld außerhalb des Schemas
  if (klasse === 'abgeleitet') return origin === 'import' || origin === 'reset';
  if (klasse === 'nutzer') return origin !== 'auto' && origin !== 'logic';
  return true;
}
