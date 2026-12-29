// @ts-check
// @adr [[ADR-JS]]

/**
 * @file doctor.js — Doctor-Addon (#58): nur Observe/Bericht.
 * Liest Browser-Fähigkeiten, Storage-Quota, Addon-Status, Druckstand
 * und Export-Bereitschaft und zeigt den Befund. Ändert nichts:
 * kein Schreiben in Brief, Storage oder Einstellungen.
 */

import { entferneBefehl, haengeStylesheetEin, registriereBefehl, zeigeWennGestylt } from '../../js/core.js';

const PANEL_ID = 'addon-doctor';
const CSS_ID = 'addon-doctor-css';

/** @type {(() => void) | null} */
let cleanup = null;

/** Entfernt Panel, Stylesheet und Befehl. */
export function dispose() {
  if (cleanup) cleanup();
}

/**
 * Reine Bewertung der gesammelten Rohwerte (testbar ohne DOM).
 * @param {{ temporal: boolean, popover: boolean, quota: number | null, usage: number | null,
 *   addonsAn: string[], platzhalter: number, betreff: boolean, text: boolean }} roh
 * @returns {{ name: string, ok: boolean, detail: string }[]}
 */
export function bewerteBefund(roh) {
  const mb = (/** @type {number} */ b) => `${(b / 1048576).toFixed(1)} MB`;
  return [
    {
      name: 'Browser',
      ok: roh.temporal && roh.popover,
      detail: roh.temporal && roh.popover
        ? 'Temporal + Popover vorhanden (Chromium-158-Baseline)'
        : 'Temporal/Popover fehlt — Chromium 158+ nötig'
    },
    {
      name: 'Storage-Quota',
      ok: roh.quota !== null,
      detail: roh.quota === null
        ? 'Quota nicht abfragbar'
        : `${mb(roh.usage ?? 0)} von ${mb(roh.quota)} belegt`
    },
    {
      name: 'Addons',
      ok: true,
      detail: roh.addonsAn.length ? `an: ${roh.addonsAn.join(', ')}` : 'keine Addons an'
    },
    {
      name: 'Druck',
      ok: true,
      detail: 'Drucken/PDF über „Drucken / PDF“; Versatz in Test & Demo kalibrierbar'
    },
    {
      name: 'Export-Verify',
      ok: roh.betreff && roh.text && roh.platzhalter === 0,
      detail: roh.platzhalter > 0
        ? `${roh.platzhalter} unausgefüllte Platzhalter im Text`
        : roh.betreff && roh.text
          ? 'Betreff und Text vorhanden, keine Platzhalter-Reste'
          : 'Betreff oder Text fehlt noch'
    }
  ];
}

/** @returns {Promise<{ name: string, ok: boolean, detail: string }[]>} */
async function sammleBefund() {
  let quota = null;
  let usage = null;
  try {
    const schaetzung = await navigator.storage?.estimate();
    quota = schaetzung?.quota ?? null;
    usage = schaetzung?.usage ?? null;
  } catch { /* Bericht sagt ehrlich „nicht abfragbar“ */ }
  const addonsAn = [...document.querySelectorAll('input[data-addon-toggle]:checked')]
    .map((el) => /** @type {HTMLInputElement} */ (el).dataset.addonToggle ?? '');
  return bewerteBefund({
    temporal: typeof Temporal !== 'undefined',
    popover: 'popover' in HTMLElement.prototype,
    quota,
    usage,
    addonsAn,
    platzhalter: document.querySelectorAll('#text .vorlage-platzhalter').length,
    betreff: (document.getElementById('betreff')?.textContent ?? '').trim().length > 0,
    text: (document.getElementById('text')?.textContent ?? '').trim().length > 0
  });
}

/**
 * @param {{ signal?: AbortSignal }} [ctx]
 * @returns {() => void}
 */
export function activate(ctx = {}) {
  dispose();
  if (typeof document === 'undefined') return () => {};

  const stil = haengeStylesheetEin(CSS_ID, new URL('./doctor.css', import.meta.url).href);
  const panel = document.createElement('section');
  panel.id = PANEL_ID;
  panel.hidden = true;
  zeigeWennGestylt(panel, stil);
  panel.className = 'doctor-panel nicht-drucken';

  const titel = document.createElement('h3');
  titel.textContent = 'Doctor (nur Bericht)';
  const liste = document.createElement('ul');
  liste.className = 'doctor-liste';
  const knopf = document.createElement('button');
  knopf.type = 'button';
  knopf.className = 'btn';
  knopf.textContent = 'Erneut prüfen';
  knopf.setAttribute('commandfor', PANEL_ID);
  knopf.setAttribute('command', '--doctor-pruefen');

  const zeige = async () => {
    const befund = await sammleBefund();
    liste.replaceChildren(...befund.map((zeile) => {
      const li = document.createElement('li');
      li.dataset.ok = String(zeile.ok);
      li.textContent = `${zeile.ok ? '✓' : '⚠'} ${zeile.name}: ${zeile.detail}`;
      return li;
    }));
  };
  registriereBefehl('doctor-pruefen', () => { zeige().catch((e) => console.warn(e)); });
  panel.append(titel, liste, knopf);
  document.body.append(panel);
  zeige().catch((e) => console.warn(e));

  cleanup = () => {
    entferneBefehl('doctor-pruefen');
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
  if (action === 'dispose') {
    dispose();
    return true;
  }
  return false;
}
