// @ts-check
// @adr [[ADR-JS]]

/**
 * @file fristenrechner.js — Offline-Fristen- und Terminrechner (§ 193 BGB).
 * Reine Temporal-Datumslogik (kein `Date`, TM1/A48) plus kleine On-Demand-
 * Oberfläche; keine Netzabfragen, keine Bibliothek.
 */

import { entferneBefehl, Events, eventBus, registriereBefehl } from '../../js/core.js';
import { commitElement } from '../../js/state-binding.js';

const WOCHENTAGE = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const PANEL_ID = 'addon-fristenrechner';
const CSS_ID = 'addon-fristenrechner-css';

/**
 * Nimmt `Temporal.PlainDate` oder einen ISO-String (JJJJ-MM-TT).
 * @param {string | Temporal.PlainDate} wert
 * @returns {Temporal.PlainDate}
 */
function alsDatum(wert) {
  if (wert instanceof Temporal.PlainDate) return wert;
  const treffer = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(wert ?? ''));
  if (!treffer) return Temporal.PlainDate.from({ year: 1970, month: 1, day: 1 });
  try {
    return Temporal.PlainDate.from(
      { year: Number(treffer[1]), month: Number(treffer[2]), day: Number(treffer[3]) },
      { overflow: 'reject' }
    );
  } catch {
    return Temporal.PlainDate.from({ year: 1970, month: 1, day: 1 });
  }
}

/** @param {Temporal.PlainDate} datum @param {number} tage @returns {Temporal.PlainDate} */
function plusTage(datum, tage) {
  return datum.add({ days: tage });
}

/** @param {Temporal.PlainDate} datum @returns {Temporal.PlainDate} */
function monatsEnde(datum) {
  return datum.with({ day: datum.daysInMonth });
}

/**
 * Ostersonntag nach Gauß/Spencer-Jones.
 * @param {number} jahr
 * @returns {{ monat: number, tag: number }}
 */
function ostern(jahr) {
  const a = jahr % 19;
  const b = Math.floor(jahr / 100);
  const c = jahr % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31);
  const tag = ((h + l - 7 * m + 114) % 31) + 1;
  return { monat, tag };
}

/**
 * Bundeseinheitliche gesetzliche Feiertage (ohne rein landesspezifische).
 * @param {number} jahr
 * @returns {Map<string, string>} ISO-Datum -> Name
 */
export function feiertage(jahr) {
  const e = ostern(jahr);
  const osternDatum = Temporal.PlainDate.from({ year: jahr, month: e.monat, day: e.tag });
  /** @type {Map<string, string>} */
  const tage = new Map();
  /** @param {Temporal.PlainDate} d @param {string} name */
  const setze = (d, name) => tage.set(d.toString(), name);
  setze(Temporal.PlainDate.from({ year: jahr, month: 1, day: 1 }), 'Neujahr');
  setze(plusTage(osternDatum, -2), 'Karfreitag');
  setze(plusTage(osternDatum, 1), 'Ostermontag');
  setze(Temporal.PlainDate.from({ year: jahr, month: 5, day: 1 }), 'Tag der Arbeit');
  setze(plusTage(osternDatum, 39), 'Christi Himmelfahrt');
  setze(plusTage(osternDatum, 50), 'Pfingstmontag');
  setze(Temporal.PlainDate.from({ year: jahr, month: 10, day: 3 }), 'Tag der Deutschen Einheit');
  setze(Temporal.PlainDate.from({ year: jahr, month: 12, day: 25 }), '1. Weihnachtstag');
  setze(Temporal.PlainDate.from({ year: jahr, month: 12, day: 26 }), '2. Weihnachtstag');
  return tage;
}

/**
 * @param {string | Temporal.PlainDate} datum
 * @param {boolean} [mitFeiertagen=true]
 * @returns {string | null} Feiertagsname oder null
 */
export function feiertagName(datum, mitFeiertagen = true) {
  if (!mitFeiertagen) return null;
  const d = alsDatum(datum);
  return feiertage(d.year).get(d.toString()) ?? null;
}

/**
 * Verschiebt auf den nächsten Werktag (Mo–Fr, kein bundeseinheitlicher Feiertag).
 * @param {string | Temporal.PlainDate} datum
 * @param {boolean} [mitFeiertagen=true]
 * @returns {Temporal.PlainDate}
 */
export function naechsterWerktag(datum, mitFeiertagen = true) {
  let d = alsDatum(datum);
  for (let i = 0; i < 14; i++) {
    const wochenende = d.dayOfWeek >= 6;
    if (!wochenende && !feiertagName(d, mitFeiertagen)) return d;
    d = plusTage(d, 1);
  }
  return d;
}

/**
 * @param {string | Temporal.PlainDate} datum
 * @returns {string} z. B. „Mittwoch, den 23.12.2026“
 */
export function formatiereFrist(datum) {
  const d = alsDatum(datum);
  const tag = String(d.day).padStart(2, '0');
  const monat = String(d.month).padStart(2, '0');
  return `${WOCHENTAGE[d.dayOfWeek - 1]}, den ${tag}.${monat}.${d.year}`;
}

/**
 * @typedef {object} FristOptionen
 * @property {string} [preset]
 * @property {number} [tage]
 * @property {number} [wochen]
 * @property {boolean} [beruecksichtigeFeiertage]
 * @property {boolean} [verschiebeAufWerktag]
 */

/**
 * Berechnet das Fristende. Presets: +7 Tage, +14 Tage, +30 Tage, +4 Wochen,
 * Monatsende, Nächster Werktag. Danach gilt § 193 BGB (Wochenende/Feiertag →
 * nächster Werktag), sofern nicht abgeschaltet.
 * @param {string | Temporal.PlainDate} startDatum
 * @param {FristOptionen} [optionen]
 * @returns {{ datum: Temporal.PlainDate, iso: string, text: string, verschoben: boolean, feiertag: string | null }}
 */
export function berechneFrist(startDatum, optionen = {}) {
  const start = alsDatum(startDatum);
  const preset = String(optionen.preset ?? '+14 Tage');
  const mitFeiertagen = optionen.beruecksichtigeFeiertage !== false;
  /** @type {Temporal.PlainDate} */
  let ziel = start;

  if (preset === '+7 Tage') ziel = plusTage(start, 7);
  else if (preset === '+14 Tage') ziel = plusTage(start, 14);
  else if (preset === '+30 Tage') ziel = plusTage(start, 30);
  else if (preset === '+4 Wochen') ziel = plusTage(start, 28);
  else if (preset === 'Monatsende') ziel = monatsEnde(start);
  else if (preset === 'Nächster Werktag') ziel = naechsterWerktag(start, mitFeiertagen);
  else {
    const tage = Number(optionen.tage);
    const wochen = Number(optionen.wochen);
    const summe = (Number.isFinite(tage) ? tage : 0) + (Number.isFinite(wochen) ? wochen * 7 : 0);
    ziel = plusTage(start, summe || 14);
  }

  let verschoben = false;
  if (optionen.verschiebeAufWerktag !== false) {
    const werktag = naechsterWerktag(ziel, mitFeiertagen);
    verschoben = !werktag.equals(ziel);
    ziel = werktag;
  }

  return {
    datum: ziel,
    iso: ziel.toString(),
    text: formatiereFrist(ziel),
    verschoben,
    feiertag: feiertagName(ziel, mitFeiertagen)
  };
}

/**
 * Tonfallgerechte Satzbausteine. Die Frist wird als fertig formatierter
 * deutscher Datumstext eingesetzt.
 * @param {'zahlungsziel' | 'antwortfrist' | 'widerspruch' | 'kuendigung' | string} art
 * @param {string} datumText
 * @returns {string}
 */
export function fristSatz(art, datumText) {
  switch (art) {
    case 'zahlungsziel':
      return `Der Betrag ist bis ${datumText} ohne Abzug auf das bekannte Konto zu zahlen.`;
    case 'antwortfrist':
      return `Ich bitte um Antwort bis ${datumText}.`;
    case 'widerspruch':
      return `Der Widerspruch ist bis ${datumText} schriftlich einzulegen.`;
    case 'kuendigung':
      return `Die Kündigung wird hilfsweise zum ${datumText} ausgesprochen.`;
    default:
      return `Frist bis ${datumText}.`;
  }
}

/** @type {(() => void) | null} */
let cleanup = null;

/** Entfernt Panel, Stylesheet und Listener. */
export function dispose() {
  if (cleanup) cleanup();
}

/**
 * Haengt das Addon-Stylesheet als <link> ein. Ein <style>-Knoten waere unter
 * `style-src 'self'` blockiert (CSP in index.html).
 * @returns {HTMLLinkElement}
 */
function ensureStylesheet() {
  const vorhanden = /** @type {HTMLLinkElement | null} */ (document.getElementById(CSS_ID));
  if (vorhanden) return vorhanden;
  const link = document.createElement('link');
  link.id = CSS_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./fristenrechner.css', import.meta.url).href;
  document.head.append(link);
  return link;
}

/**
 * Macht das Panel sichtbar, sobald das Stylesheet geladen ist — bei einem
 * Ladefehler ebenfalls, lieber ungestylt als unsichtbar.
 * @param {HTMLElement} panel @param {HTMLLinkElement} link
 */
function zeigeWennGestylt(panel, link) {
  const bereit = () => { panel.hidden = false; };
  /* Der Ladezustand wird NICHT ueber die CSSOM-Eigenschaft des Link-Elements
     geprueft: das englische Wort dafuer ist im Projekt als Begriff gesperrt
     (IMR-Vokabular, kanonisch „Blatt"). Stattdessen haengt ein Attribut am
     Link, gesetzt vom load-Handler, den diese Funktion selbst registriert. */
  if (link.dataset.geladen === 'ja') { bereit(); return; }
  link.addEventListener('load', () => {
    link.dataset.geladen = 'ja';
    bereit();
  }, { once: true });
  link.addEventListener('error', bereit, { once: true });
}

/**
 * @param {{ signal?: AbortSignal }} [ctx]
 * @returns {() => void}
 */
export function activate(ctx = {}) {
  dispose();
  if (typeof document === 'undefined') return () => {};

  const stil = ensureStylesheet();

  const panel = document.createElement('section');
  panel.id = PANEL_ID;
  panel.hidden = true;
  zeigeWennGestylt(panel, stil);
  panel.className = 'fristenrechner-panel nicht-drucken';

  const titel = document.createElement('h3');
  titel.textContent = 'Fristenrechner';
  const start = document.createElement('input');
  start.type = 'date';
  start.value = Temporal.Now.zonedDateTimeISO('Europe/Berlin').toPlainDate().toString();
  const preset = document.createElement('select');
  for (const p of ['+7 Tage', '+14 Tage', '+30 Tage', '+4 Wochen', 'Monatsende', 'Nächster Werktag']) {
    const option = document.createElement('option');
    option.value = p;
    option.textContent = p;
    preset.append(option);
  }
  preset.value = '+14 Tage';
  const ausgabe = document.createElement('output');
  const auswahl = document.createElement('select');
  for (const [wert, label] of [
    ['zahlungsziel', 'Zahlungsziel'],
    ['antwortfrist', 'Antwortfrist'],
    ['widerspruch', 'Widerspruchsfrist'],
    ['kuendigung', 'Kündigungsfrist']
  ]) {
    const option = document.createElement('option');
    option.value = wert;
    option.textContent = label;
    auswahl.append(option);
  }
  const knopf = document.createElement('button');
  knopf.type = 'button';
  knopf.className = 'btn';
  knopf.textContent = 'Satz einfügen';

  /** @returns {string} */
  const aktualisiere = () => {
    const res = berechneFrist(start.value, { preset: preset.value });
    ausgabe.textContent = `${res.text}${res.verschoben ? ' (verschoben)' : ''}`;
    return res.text;
  };

  const onInsert = () => {
    const text = document.getElementById('text');
    if (!text) return;
    const satz = fristSatz(auswahl.value, aktualisiere());
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && text.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      range.insertNode(document.createTextNode(satz));
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    } else {
      const absatz = document.createElement('p');
      absatz.textContent = satz;
      text.append(absatz);
    }
    /* Ehrlicher Addon-Commit statt gefälschtem Nutzer-Input (#66):
       DOM trägt die Cursor-Einfügung, die Naht übernimmt als 'addon'. */
    commitElement(text, 'addon');
    eventBus.publish(Events.DOCUMENT_CHANGED, { origin: 'addon', feld: 'text' });
    eventBus.publish(Events.DOCUMENT_SAVE_REQUESTED, { debounce: true });
  };

  start.addEventListener('input', aktualisiere);
  preset.addEventListener('change', aktualisiere);
  knopf.setAttribute('commandfor', 'seitenleiste');
  knopf.setAttribute('command', '--fristen-einfuegen');
  registriereBefehl('fristen-einfuegen', onInsert);
  panel.append(titel, start, preset, ausgabe, auswahl, knopf);
  document.body.append(panel);
  aktualisiere();

  cleanup = () => {
    start.removeEventListener('input', aktualisiere);
    preset.removeEventListener('change', aktualisiere);
    entferneBefehl('fristen-einfuegen');
    panel.remove();
    document.getElementById(CSS_ID)?.remove();
    cleanup = null;
  };
  if (ctx.signal) ctx.signal.addEventListener('abort', cleanup, { once: true });
  return cleanup;
}

/**
 * @param {string} action
 * @param {any} [arg]
 * @returns {boolean | string}
 */
export function run(action, arg) {
  if (action === 'berechne') {
    const res = berechneFrist(arg?.start ?? Temporal.Now.zonedDateTimeISO('Europe/Berlin').toPlainDate(), arg?.optionen ?? {});
    return res.text;
  }
  if (action === 'dispose') {
    dispose();
    return true;
  }
  return false;
}
