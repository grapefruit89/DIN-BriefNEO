// @ts-check
// @adr [[ADR-JS]]

/**
 * @file date-picker.js — Datumswahl über den nativen Kalender von Chrome.
 *
 * Warum kein eigener Kalender mehr (2026-12-07): Chrome bringt den
 * Datumsdialog mit. `showPicker()` öffnet ihn ohne eine Zeile Gitter-Layout,
 * Wochentagslogik oder Monatsnavigation — aufgerufen aus einem echten Klick
 * (Nutzergeste), sonst wirft der Browser `NotAllowedError`. Der frühere
 * Eigenbau (`date-picker.js`, 330 Zeilen) ist ersatzlos entfallen; der Befund
 * der Messung steht im DECISION-LOG.
 *
 * Das Feld `#datum` bleibt **Freitext** und zeigt das deutsche Langformat
 * („2. September 2026", `formatDatum(…, { format: 'alpha' })`). Ein
 * `<input type="date">` kann dieses Format nicht anzeigen — es zeigt immer
 * `TT.MM.JJJJ`. Deshalb liegt der native Input unsichtbar am Feld: er öffnet
 * nur den Dialog und schreibt das Ergebnis ins Textfeld zurück.
 *
 * Zeitrechnung ausschließlich über Temporal (A48/A50).
 */

import { formatDatum } from './format.js';

/** Monatsnamen in deutscher Langform, Index 1 = Januar. */
const MONATE = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember'
];

/**
 * @param {number} monat 1..12
 * @returns {string} leerer String bei ungültigem Monat
 */
export function monatsName(monat) {
  return MONATE[monat - 1] ?? '';
}

/**
 * Liest ein Datum aus dem Feldtext. Versteht ISO (`2026-11-22`), numerisch
 * (`22.11.2026`) und Langform (`22. November 2026`).
 * @param {string} text
 * @returns {Temporal.PlainDate | null}
 */
export function leseDatum(text) {
  const roh = String(text || '').trim();
  if (!roh) return null;

  const iso = roh.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return baue(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const numerisch = roh.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (numerisch) return baue(Number(numerisch[3]), Number(numerisch[2]), Number(numerisch[1]));

  const lang = roh.match(/^(\d{1,2})\.\s*([A-Za-zÄÖÜäöüß]+)\s+(\d{4})$/);
  if (lang) {
    const name = lang[2].toLowerCase();
    for (let m = 1; m <= 12; m++) {
      if (monatsName(m).toLowerCase() === name) return baue(Number(lang[3]), m, Number(lang[1]));
    }
  }
  return null;
}

/**
 * @param {number} jahr
 * @param {number} monat
 * @param {number} tag
 * @returns {Temporal.PlainDate | null}
 */
function baue(jahr, monat, tag) {
  try {
    /* overflow:'reject' ist Pflicht: der Default ('constrain') macht aus dem
       31. Februar stillschweigend den 28. — genau das soll der Leser nicht
       als vermeintlich gueltige Eingabe zurueckbekommen. */
    return Temporal.PlainDate.from({ year: jahr, month: monat, day: tag }, { overflow: 'reject' });
  } catch {
    /* z. B. 31. Februar: kein gueltiges Datum. */
    return null;
  }
}

/**
 * Bindet den nativen Datumsdialog an `#datum`. Ohne beide Elemente: nichts.
 * @returns {void}
 */
export function initDatePicker() {
  const feld = /** @type {HTMLInputElement | null} */ (document.getElementById('datum'));
  const nativ = /** @type {HTMLInputElement | null} */ (document.getElementById('datum-nativ'));
  if (!(feld instanceof HTMLInputElement) || !(nativ instanceof HTMLInputElement)) return;

  /* Der Dialog schreibt in den nativen Input; von dort aus ins Textfeld —
     dieselben zwei Events, die auch der alte Kalender ausgelöst hat
     (`input` setzt meta.datum.userSet, `change` bedient den Rest). */
  const uebernehmen = () => {
    if (!nativ.value) return;
    feld.value = formatDatum(nativ.value, { format: 'alpha' });
    feld.dispatchEvent(
      new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText', data: feld.value })
    );
    feld.dispatchEvent(new Event('change', { bubbles: true }));
    feld.focus();
  };

  /* Vor dem Öffnen: getippten Text lesen, damit der Dialog im richtigen Monat
     startet. Unlesbares bleibt leer — der Dialog öffnet dann auf „heute". */
  const oeffnen = () => {
    const gelesen = leseDatum(feld.value);
    nativ.value = gelesen ? gelesen.toString() : '';
    try {
      nativ.showPicker();
    } catch {
      /* Ohne Nutzergeste verweigert Chrome den Dialog (NotAllowedError).
         Dann passiert nichts — das Feld bleibt tippbar. */
    }
  };

  feld.addEventListener('click', oeffnen);
  feld.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' || (ev.altKey && ev.key === 'ArrowDown')) {
      ev.preventDefault();
      oeffnen();
    }
  });
  nativ.addEventListener('change', uebernehmen);
}
