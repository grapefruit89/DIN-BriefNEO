// @ts-check
// @adr [[ADR-OFFLINE-ADDRESS-INTELLIGENCE]]
// @adr [[ADR-JS]]

/**
 * @file address-paste.js — Reiner Parser für eingefügte Empfängeranschriften.
 *
 * Nimmt einen mehrzeiligen oder kommagetrennten Adressblock aus der
 * Zwischenablage und liefert die vier Empfängerfelder plus PLZ/Ort. Keine
 * DOM-Zugriffe, kein Zustand, keine Netzabfrage: dieselbe Funktion läuft im
 * Browser, in Node und in Tests. Die PLZ ist der Anker; die Prüfung gegen das
 * lokale Ortsverzeichnis macht `pruefePlzOrt` als reine Funktion.
 */

import { normalizeText } from './address-data.js';

/**
 * @typedef {object} GeparsteAdresse
 * @property {string} firma
 * @property {string} name
 * @property {string} strasse
 * @property {string} ort      PLZ und Ort (Feldwert für `empfaenger-ort`)
 * @property {string} plz
 * @property {string} ortName
 */

/**
 * @typedef {object} OrtBefund
 * @property {'ok' | 'unbekannt' | 'abweichend' | 'ohne-plz'} status
 * @property {string} hinweis
 * @property {string} [vorschlag]
 */

const PLZ_ORT = /^(\d{5})[ \t]+(.+)$/;
const STRASSEN_WORT = /(?:straße|strasse|str\.|weg|allee|platz|ring|gasse|damm|ufer)/iu;
const POSTFACH = /^postfach\b/iu;
const FIRMA_WORT =
  /(?:gmbh|mbh|\bag\b|kgaa|\bkg\b|\bohg\b|\bug\b|e\.?\s?v\.?|e\.?\s?k\.?|\bse\b|\bltd\b|\binc\b|\bcorp\b|stiftung|verband|verein|institut|\bamt\b|behörde|behoerde|landkreis|stadtwerke|\bstadt\b|gemeinde|kanzlei|praxis|klinik|universität|universitaet|hochschule|schule|\bbank\b|versicherung|finanzamt|gericht|firma)/iu;

/**
 * Zählt ein Einfügen in einem der vier Empfängerfelder als Adressblock?
 * Mehrzeilig immer; einzeilig nur, wenn eine PLZ mit Ort darin steht.
 * @param {unknown} text
 * @returns {boolean}
 */
export function istAdressEinfuegung(text) {
  const roh = String(text ?? '').replace(/\r\n?/g, '\n').trim();
  if (!roh) return false;
  if (roh.includes('\n')) return true;
  return /\b\d{5}[ \t]+\S/.test(roh);
}

/**
 * @param {string} line
 * @returns {boolean}
 */
function istStrasse(line) {
  if (POSTFACH.test(line)) return true;
  return STRASSEN_WORT.test(line) && /\d/.test(line);
}

/**
 * @param {string} line
 * @returns {boolean}
 */
function siehtNachFirma(line) {
  return FIRMA_WORT.test(line);
}

/**
 * Entfernt Anreden wie „Herrn“, „Frau“ oder „An die …“ am Zeilenanfang und
 * trimmt. Leere Reste fallen im Aufrufer weg.
 * @param {string} line
 * @returns {string}
 */
function bereinigeZeile(line) {
  let s = line.replace(/\s+/g, ' ').trim();
  s = s.replace(/^An\b\s*(?:(?:die|den|das|dem|der)[ \t]+)?/iu, '');
  s = s.replace(/^(?:Herrn|Herr|Frau)\b[.:]?[ \t]*/iu, '');
  return s.trim();
}

/**
 * @param {string[]} teile
 * @returns {GeparsteAdresse | null}
 */
function verteile(teile) {
  const bereinigt = teile.map(bereinigeZeile).filter(Boolean);
  if (!bereinigt.length) return null;

  const [erste, ...rest] = bereinigt;
  let firma = '';
  let name = '';
  if (bereinigt.length === 1) {
    if (siehtNachFirma(erste)) firma = erste;
    else name = erste;
  } else {
    firma = erste;
    name = rest[rest.length - 1];
  }
  return { firma, name, strasse: '', ort: '', plz: '', ortName: '' };
}

/**
 * Zerlegt eine kommagetrennte Einzelzeile von rechts:
 * „Firma, Name, Straße 1, 12345 Ort“.
 * @param {string} zeile
 * @returns {GeparsteAdresse | null}
 */
function parseKommaZeile(zeile) {
  const teile = zeile.split(',').map((t) => t.trim()).filter(Boolean);
  if (teile.length < 2) return null;
  const ortTeil = teile[teile.length - 1];
  const ortMatch = ortTeil.match(PLZ_ORT);
  if (!ortMatch) return null;
  const plz = ortMatch[1];
  const ortName = ortMatch[2].replace(/\s+/g, ' ').trim();
  if (!ortName) return null;

  const davor = teile.slice(0, -1);
  let strasse = '';
  if (davor.length && istStrasse(davor[davor.length - 1])) {
    strasse = davor.pop() ?? '';
  }
  const basis = verteile(davor);
  if (!basis && !strasse) return null;
  const ergebnis = basis ?? { firma: '', name: '', strasse: '', ort: '', plz: '', ortName: '' };
  ergebnis.strasse = strasse;
  ergebnis.ort = `${plz} ${ortName}`;
  ergebnis.plz = plz;
  ergebnis.ortName = ortName;
  return ergebnis;
}

/**
 * Parst einen eingefügten deutschen Adressblock.
 *
 * Regeln (bewusst schmal, DIN-5008-nah):
 *  - Zeilen trimmen, leere Zeilen verwerfen.
 *  - Anrede-/Anschriftszeilen wie „Herr“, „Herrn“, „Frau“, „An …“ abstreifen.
 *  - Letzte Zeile mit `^\d{5}\s+Ort` ist PLZ/Ort (der Anker).
 *  - Die Zeile darüber mit Straßenkennung + Hausnummer (oder `Postfach`) ist die Straße.
 *  - Davor: erste Zeile Firma, letzte Zeile Name; eine einzelne Zeile wird
 *    anhand üblicher Firmenformen als Firma oder Name eingeordnet.
 *  - Einzeilig mit Kommas wird von rechts zerlegt.
 *
 * @param {unknown} text
 * @returns {GeparsteAdresse | null}
 */
export function parseAdresse(text) {
  const roh = String(text ?? '').replace(/\r\n?/g, '\n').trim();
  if (!roh) return null;
  const zeilen = roh.split('\n').map((z) => z.replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (!zeilen.length) return null;

  if (zeilen.length === 1 && zeilen[0].includes(',')) {
    return parseKommaZeile(zeilen[0]);
  }

  let ortIndex = -1;
  /** @type {RegExpMatchArray | null} */
  let ortMatch = null;
  for (let i = zeilen.length - 1; i >= 0; i--) {
    const m = zeilen[i].match(PLZ_ORT);
    if (m) {
      ortIndex = i;
      ortMatch = m;
      break;
    }
  }
  if (!ortMatch) return null;
  const plz = ortMatch[1];
  const ortName = ortMatch[2].replace(/\s+/g, ' ').trim();
  if (!ortName) return null;

  let strasse = '';
  if (ortIndex > 0 && istStrasse(zeilen[ortIndex - 1])) {
    strasse = zeilen[ortIndex - 1];
    zeilen.splice(ortIndex - 1, 1);
    ortIndex--;
  }

  const davor = zeilen.slice(0, ortIndex);
  const basis = verteile(davor);
  if (!basis && !strasse) return null;
  const ergebnis = basis ?? { firma: '', name: '', strasse: '', ort: '', plz: '', ortName: '' };
  ergebnis.strasse = strasse;
  ergebnis.ort = `${plz} ${ortName}`;
  ergebnis.plz = plz;
  ergebnis.ortName = ortName;
  return ergebnis;
}

/**
 * Prüft PLZ/Ort gegen das lokale Ortsverzeichnis. Reine Funktion: die
 * bekannten Gemeindenamen liefert der Aufrufer (Browser: `AddressIntelligence`).
 * Unbekannte PLZ oder ein abweichender Ort werden nie still umgeschrieben —
 * der Befund ist nur ein Hinweis für eine Benachrichtigung.
 * @param {string} plz
 * @param {string} ortName
 * @param {string[]} bekannteOrte
 * @returns {OrtBefund}
 */
export function pruefePlzOrt(plz, ortName, bekannteOrte = []) {
  if (!plz) return { status: 'ohne-plz', hinweis: '' };
  const namen = [...new Set(bekannteOrte.map((n) => String(n || '').trim()).filter(Boolean))];
  if (!namen.length) {
    return {
      status: 'unbekannt',
      hinweis: `PLZ ${plz} nicht im Ortsverzeichnis.`,
      vorschlag: ''
    };
  }
  const gesucht = normalizeText(ortName);
  const passt =
    gesucht &&
    namen.some((n) => {
      const kandidat = normalizeText(n);
      return kandidat === gesucht || (gesucht.length >= 3 && (kandidat.startsWith(gesucht) || gesucht.startsWith(kandidat)));
    });
  if (passt) return { status: 'ok', hinweis: '' };
  const vorschlag = namen.join('/');
  return {
    status: 'abweichend',
    vorschlag,
    hinweis: `PLZ ${plz} gehört zu ${vorschlag}, nicht zu „${ortName}“.`
  };
}
