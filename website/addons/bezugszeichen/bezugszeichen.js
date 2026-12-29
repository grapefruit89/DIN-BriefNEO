// @ts-check

/**
 * @file website/addons/bezugszeichen/bezugszeichen.js
 * Bezugszeichenzeile nach DIN 5008 — vorbereitet, inaktiv (Issue #49).
 *
 * Nutzer-Entscheidung 2026-12-23: „Können wir im Code anlegen, aber nicht
 * auf dem Brief scharf schalten — das hat in einem privaten Brief nichts
 * zu suchen!"
 *
 * Deshalb gilt hier hart:
 * - Kein Element auf dem Blatt, kein Schalter in der Seitenleiste.
 * - activate() baut nichts, lädt kein Stylesheet, setzt kein Attribut.
 * - Kein Einfluss auf Umbruch, Seitenzahl, Druck oder Export.
 * - Das Datenmodell lebt nur in diesem Addon-Namensraum. Schema v5 und
 *   Export/Import bleiben unverändert; eine Aufnahme ins Schema ist Teil
 *   der späteren Aktivierungsentscheidung, nicht dieser Vorbereitung.
 * - Spurlos löschbar: Ordner löschen plus die eine Registrierungszeile in
 *   website/js/addons.js entfernen — dann ist die Fähigkeit restlos weg.
 */

/** Vorbereitet heißt nicht eingeschaltet (G6). */
export const AKTIV = false;

/**
 * Datenmodell der Bezugszeichenzeile: Leitwörter in DIN-Reihenfolge.
 * Die IDs sind der künftige Feld-Namensraum des Addons, noch keine
 * Schema-v5-Felder.
 */
export const FELDER = Object.freeze([
  Object.freeze({ id: 'bezugs-ihr-zeichen', leitwort: 'Ihr Zeichen' }),
  Object.freeze({ id: 'bezugs-unser-zeichen', leitwort: 'Unser Zeichen' }),
  Object.freeze({ id: 'bezugs-ihr-schreiben-vom', leitwort: 'Ihr Schreiben vom' }),
  Object.freeze({ id: 'bezugs-datum', leitwort: 'Datum' }),
]);

/**
 * Geometrie der Zeile in Millimetern, an den Kern-Tokens verankert:
 * Sie läge unter Anschriftfeld/Informationsblock (Form B: Infoblock
 * endet bei 51 mm, Briefkern beginnt bei 109 mm) und oberhalb des
 * Betreffs. Nur Vorbereitung — gerendert wird nichts.
 */
export const GEOMETRIE_MM = Object.freeze({
  links: 25,
  rechts: 20,
  oberkanteFormB: 51,
  spalten: 4,
});

/**
 * Normalisiert eine künftige Eingabe auf die bekannten Felder:
 * unbekannte Schlüssel fallen weg, Werte werden zu getrimmtem Text,
 * fehlende Felder sind leer. Reine Funktion ohne DOM und ohne Zustand.
 * @param {Record<string, unknown> | null | undefined} eingabe
 * @returns {Record<string, string>}
 */
export function normalisiereBezugszeichen(eingabe) {
  /** @type {Record<string, string>} */
  const ergebnis = {};
  for (const feld of FELDER) {
    const wert = eingabe?.[feld.id];
    ergebnis[feld.id] = typeof wert === 'string' ? wert.trim() : '';
  }
  return ergebnis;
}

/**
 * Addon-Vertrag, bewusst leer: Aktivierung ist eine spätere ausdrückliche
 * Nutzer-Entscheidung. Bis dahin baut activate() nichts und dispose()
 * hat nichts zu entfernen — beide sind mehrfach aufrufbar.
 * @param {{ signal?: AbortSignal }} [_ctx]
 * @returns {() => void}
 */
export function activate(_ctx = {}) {
  return dispose;
}

/** Entfernt nichts, weil nichts gebaut wurde. Mehrfach aufrufbar. */
export function dispose() {}
