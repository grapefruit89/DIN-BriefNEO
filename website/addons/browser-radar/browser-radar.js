// @ts-check
// @adr [[ADR-JS]]

/**
 * @file browser-radar.js — Live-Radar für Browser-Fähigkeiten (#31).
 * Kandidaten stehen als Daten in kandidaten.json (figuren.json-Muster:
 * Motor kennt keine Fähigkeit). Beim Aktivieren läuft jede Probe gegen
 * den laufenden Browser: grüne Lampe heißt „kann er jetzt“, rote
 * „fehlt noch“, graue „ehrlich manuell“. Kein Polyfill, kein Flag,
 * kein Netz außer der eigenen JSON-Datei. Standard aus, lazy,
 * restlos löschbar: Ordner weg = Funktion weg.
 */

import { entferneBefehl, haengeStylesheetEin, registriereBefehl, zeigeWennGestylt } from '../../js/core.js';

const PANEL_ID = 'addon-browser-radar';
const CSS_ID = 'addon-browser-radar-css';
const GRUPPEN = ['Druck', 'Typografie', 'Struktur'];

/**
 * @typedef {{ art: string, wert: string }} Probe
 * @typedef {{ id: string, name: string, gruppe: string, status: string,
 *   probe: Probe, nutzen: string, quelle: string }} Kandidat
 */

/**
 * Eine Probe gegen eine Umgebung ausführen.
 * @param {Probe} probe
 * @param {any} [umgebung] window-ähnlich; für Tests injizierbar
 * @returns {boolean | null} true = verfügbar, false = fehlt, null = manuell
 */
export function pruefeProbe(probe, umgebung = globalThis) {
  try {
    if (probe.art === 'css') return umgebung.CSS.supports(probe.wert);
    if (probe.art === 'supports') return umgebung.CSS.supports(probe.wert);
    if (probe.art === 'element') {
      const [klasse, eigenschaft] = probe.wert.split('.');
      const konstruktor = umgebung[klasse];
      return Boolean(konstruktor && eigenschaft in konstruktor.prototype);
    }
    if (probe.art === 'api') {
      let ziel = umgebung;
      for (const teil of probe.wert.split('.')) {
        if (ziel == null) return false;
        ziel = ziel[teil];
      }
      return ziel !== undefined;
    }
    return null;
  } catch {
    return false;
  }
}

/**
 * Lampe und Wort für einen Kandidaten.
 * @param {Kandidat} kandidat
 * @param {boolean | null} ergebnis
 * @returns {{ lampe: string, wort: string }}
 */
export function lampenZustand(kandidat, ergebnis) {
  if (kandidat.status === 'verworfen') return { lampe: 'grau', wort: 'verworfen' };
  if (ergebnis === null) return { lampe: 'grau', wort: 'manuell prüfen' };
  if (kandidat.status === 'erledigt') {
    return ergebnis ? { lampe: 'gruen', wort: 'im Einsatz' } : { lampe: 'rot', wort: 'im Einsatz, aber fehlt?!' };
  }
  return ergebnis ? { lampe: 'gruen', wort: 'verfügbar' } : { lampe: 'rot', wort: 'fehlt noch' };
}

/** @param {HTMLElement} panel */
function zeigeFehler(panel) {
  const fehler = document.createElement('p');
  fehler.textContent = 'Kandidaten konnten nicht geladen werden.';
  panel.replaceChildren(fehler);
}

/** @type {(() => void) | null} */
let cleanup = null;

/** Entfernt Panel, Stylesheet und Befehl. */
export function dispose() {
  if (cleanup) cleanup();
}

/**
 * @param {Kandidat} kandidat
 * @returns {HTMLElement}
 */
function zeile(kandidat) {
  const { lampe, wort } = lampenZustand(kandidat, pruefeProbe(kandidat.probe));
  const li = document.createElement('li');
  li.dataset.kandidat = kandidat.id;
  li.dataset.lampe = lampe;
  const punkt = document.createElement('span');
  punkt.className = 'radar-lampe';
  punkt.dataset.lampe = lampe;
  punkt.title = wort;
  const name = document.createElement('strong');
  name.textContent = kandidat.name;
  const zustand = document.createElement('span');
  zustand.className = 'radar-zustand';
  zustand.textContent = wort;
  const nutzen = document.createElement('small');
  nutzen.textContent = kandidat.nutzen;
  li.append(punkt, name, zustand, nutzen);
  return li;
}

/**
 * @param {HTMLElement} panel
 * @param {Kandidat[]} kandidaten
 */
function fuelle(panel, kandidaten) {
  panel.replaceChildren();
  const titel = document.createElement('h3');
  titel.textContent = 'Browser-Radar';
  const browser = document.createElement('small');
  browser.textContent = 'Live-Proben gegen diesen Browser · Baseline Chromium 158+';
  panel.append(titel, browser);

  const offen = kandidaten.filter((k) => k.status === 'kandidat');
  const gruen = offen.filter((k) => pruefeProbe(k.probe) === true).length;
  const bilanz = document.createElement('output');
  bilanz.textContent = `${gruen} von ${offen.length} Kandidaten sind jetzt verfügbar`;
  panel.append(bilanz);

  for (const gruppe of GRUPPEN) {
    const inGruppe = offen.filter((k) => k.gruppe === gruppe);
    if (!inGruppe.length) continue;
    const kopf = document.createElement('h4');
    kopf.textContent = gruppe;
    const liste = document.createElement('ul');
    liste.append(...inGruppe.map(zeile));
    panel.append(kopf, liste);
  }

  for (const [status, kopfText] of [['erledigt', 'Schon im Einsatz'], ['verworfen', 'Bewusst verworfen']]) {
    const teil = kandidaten.filter((k) => k.status === status);
    if (!teil.length) continue;
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = `${kopfText} (${teil.length})`;
    const liste = document.createElement('ul');
    liste.append(...teil.map(zeile));
    details.append(summary, liste);
    panel.append(details);
  }

  const neu = document.createElement('button');
  neu.type = 'button';
  neu.className = 'btn';
  neu.textContent = 'Proben erneut laufen lassen';
  neu.setAttribute('commandfor', 'seitenleiste');
  neu.setAttribute('command', '--radar-neu');
  panel.append(neu);
}

/**
 * @param {{ signal?: AbortSignal }} [ctx]
 * @returns {() => void}
 */
export function activate(ctx = {}) {
  dispose();
  if (typeof document === 'undefined') return () => {};

  const stil = haengeStylesheetEin(CSS_ID, new URL('./browser-radar.css', import.meta.url).href);
  const panel = document.createElement('section');
  panel.id = PANEL_ID;
  panel.hidden = true;
  zeigeWennGestylt(panel, stil);
  panel.className = 'browser-radar-panel nicht-drucken';
  const ladeText = document.createElement('p');
  ladeText.textContent = 'Proben laufen …';
  panel.append(ladeText);
  document.body.append(panel);

  let abgebrochen = false;
  const laden = async () => {
    const antwort = await fetch(new URL('./kandidaten.json', import.meta.url));
    const daten = await antwort.json();
    if (!abgebrochen) fuelle(panel, daten.kandidaten);
  };
  registriereBefehl('radar-neu', () => laden().catch(() => zeigeFehler(panel)));
  laden().catch(() => zeigeFehler(panel));

  cleanup = () => {
    abgebrochen = true;
    entferneBefehl('radar-neu');
    panel.remove();
    document.getElementById(CSS_ID)?.remove();
    cleanup = null;
  };
  if (ctx.signal) ctx.signal.addEventListener('abort', cleanup, { once: true });
  return cleanup;
}
