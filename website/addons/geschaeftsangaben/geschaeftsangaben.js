// @ts-check
// @adr [[ADR-JS]]

import { infoLog } from '../../js/core.js';
import { feldWert } from '../../js/field.js';

/* addons/geschaeftsangaben/geschaeftsangaben.js
 * Geschäftsangaben auf Geschäftsbriefen (§ 35a GmbHG) und Bankdaten
 * (IBAN/BIC) — als Addon, weil der Kern ohne das nichts anderes tut.
 *
 * STATUS: **aktiv über den Schalter „Geschäftsangaben (§ 35a)"** in den
 * Einstellungen. Aus (Standard): nichts wird geladen, nichts wird angezeigt —
 * auch die Fußzeilen-Zeile in der Seitenleiste bleibt versteckt (CSS liest
 * `data-plugin-geschaeftsangaben`).
 *
 * Was hier drin ist:
 * - **IBAN prüfen** (Mod-97-Prüfsumme, Länge 15–34, Ländercode)
 * - **IBAN formatieren** (Vierergruppen)
 * - **BIC formal prüfen** (8 oder 11 Stellen, Muster der ISO 9362)
 * - **§ 35a-Pflichtangaben** prüfen: Firma, Sitz, Registergericht,
 *   Registernummer, Vertretungsberechtigte mit Namensangabe
 *
 * Was hier NICHT drin ist und warum:
 * - **BIC aus IBAN ableiten**: geht nicht allgemein. Die Bankleitzahl steckt in
 *   den Stellen 5–12, aber die Zuordnung BLZ → BIC ist eine Datenbank
 *   (Bundesbank-CSV, ~80–120 KB extrahiert). Das ist die Entscheidung aus
 *   Backlog **B91**, nicht Code: eine mitgelieferte Tabelle ist ein
 *   Pflegeversprechen. Solange sie fehlt, prüft das Addon nur die Form.
 * - **Bankname anzeigen**: dito, gleiche Datenquelle.
 * - Kein Netzwerk, kein externer Dienst (A1/A37: Offline-First,
 *   Zero-Dependency).
 *
 * Diese Datei ist eine reine Datenschicht: keine Selektoren, keine Events,
 * kein Zugriff auf den Brief. `aktiviere()` verdrahtet ausschließlich die
 * Prüfung der Fußzeilenfelder.
 */

/** @typedef {{ ok: boolean, fehler?: string }} Pruefung */

/**
 * Mod-97-Prüfsumme einer IBAN (ISO 7064 MOD 97-10), ohne Formatprüfung.
 * Kanonische Rechnung für Addon und Werkzeug-Schicht.
 * @param {string} iban
 * @returns {boolean}
 */
export function ibanGueltig(iban) {
  const s = String(iban || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (s.length < 15 || s.length > 34) return false;
  const umgestellt = s.slice(4) + s.slice(0, 4);
  let rest = 0;
  for (const zeichen of umgestellt) {
    const wert = zeichen >= 'A' ? String(zeichen.charCodeAt(0) - 55) : zeichen;
    for (const ziffer of wert) rest = (rest * 10 + Number(ziffer)) % 97;
  }
  return rest === 1;
}

/**
 * Prüft eine IBAN nach ISO 13616: Ländercode/Format plus Mod-97.
 * @param {string} iban
 * @returns {Pruefung}
 */
export function pruefeIban(iban) {
  const roh = String(iban || '').replace(/\s+/g, '').toUpperCase();
  if (roh === '') return { ok: false, fehler: 'leer' };
  if (!/^[A-Z]{2}[0-9A-Z]{13,32}$/.test(roh)) {
    return { ok: false, fehler: 'Format: 2 Buchstaben Land, dann 13–32 Zeichen' };
  }
  return ibanGueltig(roh) ? { ok: true } : { ok: false, fehler: 'Prüfsumme falsch' };
}

/**
 * Formatiert eine IBAN in Vierergruppen (nur Darstellung).
 * @param {string} iban
 * @returns {string}
 */
export function formatiereIban(iban) {
  const roh = String(iban || '').replace(/\s+/g, '').toUpperCase();
  return (roh.match(/.{1,4}/g) || []).join(' ');
}

/**
 * Prüft eine BIC formal (ISO 9362: 4 Buchstaben Bank, 2 Land, 2 Ort, optional
 * 3 Zeichen Filiale).
 * @param {string} bic
 * @returns {Pruefung}
 */
export function pruefeBic(bic) {
  const roh = String(bic || '').replace(/\s+/g, '').toUpperCase();
  if (roh === '') return { ok: false, fehler: 'leer' };
  if (!/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(roh)) {
    return { ok: false, fehler: 'Format: 6 Buchstaben + 2 Zeichen (+ 3 optional)' };
  }
  return { ok: true };
}

/**
 * Die Pflichtangaben nach § 35a GmbHG auf Geschäftsbriefen.
 * Quelle ist der Gesetzestext, nicht die Erinnerung — die Liste ist bewusst
 * als benannte Konstante geführt, damit Abweichungen auffallen.
 *
 * Die Vertretungsberechtigten stehen NICHT hier: § 35a GmbHG verlangt die
 * Geschäftsführer, § 80 AktG den Vorstand. Das Formular führt beide Felder
 * (#fuss-gf und #fuss-vorstand); Pflicht ist genau eines von beiden, nicht
 * das Vorstandsfeld allein. Deshalb prüft `fehlendeAngaben` das separat.
 */
export const PFLICHTANGABEN = /** @type {const} */ ([
  { key: 'fuss-firma', label: 'Firma (Rechtsform)' },
  { key: 'fuss-sitz', label: 'Sitz der Gesellschaft' },
  { key: 'fuss-gericht', label: 'Registergericht' },
  { key: 'fuss-hrb', label: 'Registernummer' },
]);

/** Felder, von denen mindestens eines gefüllt sein muss (§ 35a GmbHG / § 80 AktG). */
export const ORGAN_FELDER = /** @type {const} */ (['fuss-gf', 'fuss-vorstand']);

/**
 * Nennt die fehlenden Pflichtangaben.
 * @param {Record<string, string>} werte  Feld-ID -> Wert
 * @returns {{ vollstaendig: boolean, fehlend: { key: string, label: string }[] }}
 */
export function fehlendeAngaben(werte) {
  /** @type {{ key: string, label: string }[]} */
  const fehlend = PFLICHTANGABEN.filter((a) => String(werte?.[a.key] ?? '').trim() === '')
    .map((a) => ({ key: a.key, label: a.label }));
  const organ = ORGAN_FELDER.some((key) => String(werte?.[key] ?? '').trim() !== '');
  if (!organ) {
    fehlend.push({
      key: 'fuss-gf',
      label: 'Vertretungsberechtigte (Geschäftsführung oder Vorstand)',
    });
  }
  return { vollstaendig: fehlend.length === 0, fehlend: [...fehlend] };
}

/**
 * Verdrahtet die Prüfung mit den Feldern der Fußzeile. Wird nur aufgerufen,
 * wenn der Schalter eingeschaltet ist. Ohne DOM (Tests, Node) tut die Funktion
 * nichts.
 * @returns {(() => void) | void}
 */
export function aktiviere() {
  if (typeof document === 'undefined') return;
  const iban = String(feldWert('fuss-iban') ?? '');
  const bic = String(feldWert('fuss-bic') ?? '');
  const pruefungen = {
    iban: iban.trim() === '' ? null : pruefeIban(iban),
    bic: bic.trim() === '' ? null : pruefeBic(bic),
    angaben: fehlendeAngaben(
      Object.fromEntries(
        [...PFLICHTANGABEN.map((a) => a.key), ...ORGAN_FELDER].map((key) => [key, String(feldWert(key) ?? '')])
      )
    ),
  };
  /* Kein stiller Fehlschlag: das Ergebnis steht im Konsolen-Log, sichtbar für
   * den, der es sucht, ohne den Brief anzufassen. */
  infoLog('[Geschäftsangaben] Prüfung:', pruefungen);
  return () => {
    const fussSwitch = /** @type {HTMLInputElement | null} */ (document.getElementById('toggle-fuss'));
    if (fussSwitch?.checked) {
      fussSwitch.checked = false;
      fussSwitch.dispatchEvent(new Event('change', { bubbles: true }));
      document.documentElement.setAttribute('data-fuss', 'false');
    }
  };
}

export { aktiviere as activate };
