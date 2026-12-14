// @ts-check
// @adr [[ADR-JS]]

/**
 * @file girocode.js — Offline-GiroCode (EPC069-12) als Vektor-SVG.
 * Der QR-Encoder ist die vendored Referenzbibliothek `./qrcodegen.js`
 * (Project Nayuki, MIT, Single-File-ESM); keine Netzabfrage.
 */

import { feldWert } from '../../js/field.js';
import { ibanGueltig } from '../geschaeftsangaben/geschaeftsangaben.js';
import { Ecc, QrCode } from './qrcodegen.js';

const PANEL_ID = 'addon-girocode';
const CSS_ID = 'addon-girocode-css';

/* -------------------------------------------------------------------------
 * EPC069-12 / GiroCode
 * ---------------------------------------------------------------------- */

/**
 * @param {unknown} wert
 * @returns {string} Betrag als „EUR12.34“ oder ''
 */
export function normalisiereBetrag(wert) {
  const roh = String(wert ?? '').replace(/\s+/g, '').replace(',', '.');
  const treffer = /^(?:EUR)?(\d+(?:\.\d{1,2})?)$/i.exec(roh);
  if (!treffer) return '';
  const zahl = Number(treffer[1]);
  if (!Number.isFinite(zahl) || zahl <= 0) return '';
  return `EUR${zahl.toFixed(2)}`;
}

/**
 * Baut den 12-zeiligen EPC-Payload (UTF-8, SCT).
 * @param {{ name?: string, iban?: string, bic?: string, betrag?: string, verwendungszweck?: string }} daten
 * @returns {string}
 */
export function baueEpcPayload(daten) {
  const name = String(daten.name ?? '').trim().slice(0, 70);
  const iban = String(daten.iban ?? '').replace(/\s+/g, '').toUpperCase();
  const bic = String(daten.bic ?? '').replace(/\s+/g, '').toUpperCase();
  const betrag = normalisiereBetrag(daten.betrag);
  const zweck = String(daten.verwendungszweck ?? '').trim().slice(0, 140);
  if (!name || !iban) throw new Error('Name und IBAN sind Pflicht.');
  return ['BCD', '002', '1', 'SCT', bic, name, iban, betrag, '', zweck, '', ''].join('\n');
}

/* -------------------------------------------------------------------------
 * QR-Encoder: vendored Referenzbibliothek (Project Nayuki, MIT)
 * ---------------------------------------------------------------------- */

/**
 * Erzeugt die QR-Matrix (true = dunkel) über `QrCode.encodeText`.
 * ECC Level M entspricht der GiroCode-Empfehlung (ca. 15 % Redundanz).
 * Version und Maske waehlt die Bibliothek normgerecht selbst.
 * @param {string} text
 * @returns {boolean[][]}
 */
export function erzeugeQrMatrix(text) {
  const qr = QrCode.encodeText(String(text ?? ''), Ecc.MEDIUM);
  /** @type {boolean[][]} */
  const matrix = [];
  for (let y = 0; y < qr.size; y++) {
    const zeile = [];
    for (let x = 0; x < qr.size; x++) zeile.push(qr.getModule(x, y));
    matrix.push(zeile);
  }
  return matrix;
}

/**
 * Rendert die Matrix als SVG-String (Ruhezone 4 Module, crispEdges).
 * @param {boolean[][]} matrix
 * @param {{ pixel?: number, margin?: number, label?: string }} [optionen]
 * @returns {string}
 */
export function renderQrSvg(matrix, optionen = {}) {
  const margin = optionen.margin ?? 4;
  const pixel = optionen.pixel ?? 132;
  const n = matrix.length;
  const gesamt = n + margin * 2;
  let pfad = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) pfad += `M${c + margin} ${r + margin}h1v1h-1z`;
    }
  }
  const label = String(optionen.label ?? 'GiroCode').replace(/[<>&"]/g, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pixel}" height="${pixel}" viewBox="0 0 ${gesamt} ${gesamt}" shape-rendering="crispEdges" role="img" aria-label="${label}"><rect width="100%" height="100%" fill="#fff"/><path d="${pfad}" fill="#000"/></svg>`;
}

/* -------------------------------------------------------------------------
 * On-Demand-Oberfläche
 * ---------------------------------------------------------------------- */

/** @type {(() => void) | null} */
let cleanup = null;

/** Entfernt Panel, Stylesheet und Listener. */
export function dispose() {
  if (cleanup) cleanup();
}

/**
 * Haengt das Addon-Stylesheet als <link> ein. Ein <style>-Knoten waere unter
 * `style-src 'self'` blockiert (CSP in index.html) und das Panel bliebe
 * ungestylt und falsch positioniert.
 * @returns {HTMLLinkElement}
 */
function ensureStylesheet() {
  const vorhanden = /** @type {HTMLLinkElement | null} */ (document.getElementById(CSS_ID));
  if (vorhanden) return vorhanden;
  const link = document.createElement('link');
  link.id = CSS_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./girocode.css', import.meta.url).href;
  document.head.append(link);
  return link;
}

/**
 * Macht das Panel sichtbar, sobald das Stylesheet geladen ist. Bei einem
 * Ladefehler ebenfalls — lieber ungestylt als unsichtbar.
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
  const blatt = document.querySelector('din-blatt');
  if (!blatt) return () => {};

  const stil = ensureStylesheet();

  const panel = document.createElement('section');
  panel.id = PANEL_ID;
  panel.setAttribute('aria-label', 'GiroCode');
  panel.hidden = true;
  zeigeWennGestylt(panel, stil);
  const titel = document.createElement('strong');
  titel.textContent = 'GiroCode';
  const betrag = document.createElement('input');
  betrag.type = 'text';
  betrag.placeholder = 'Betrag (z. B. 12,34)';
  betrag.setAttribute('aria-label', 'Betrag');
  const zweck = document.createElement('input');
  zweck.type = 'text';
  zweck.placeholder = 'Verwendungszweck';
  zweck.setAttribute('aria-label', 'Verwendungszweck');
  const status = document.createElement('output');
  status.setAttribute('aria-live', 'polite');
  const code = document.createElement('div');
  code.className = 'gc-code';
  panel.append(titel, betrag, zweck, status, code);

  /** @returns {void} */
  const neu = () => {
    /* feldWert liefert fuer ein vorhandenes, leeres <input> den Leerstring,
       nicht null — `??` griffe dort nie. Deshalb mit `||` verketten. */
    const name =
      String(feldWert('fuss-firma') || '').trim() ||
      String(feldWert('absender-name') || '').trim();
    const iban = String(feldWert('fuss-iban') ?? '').trim();
    const bic = String(feldWert('fuss-bic') ?? '').trim();
    if (!name || !iban) {
      status.textContent = 'Name und IBAN fehlen.';
      code.replaceChildren();
      return;
    }
    if (!ibanGueltig(iban)) {
      status.textContent = 'IBAN-Prüfsumme stimmt nicht.';
      code.replaceChildren();
      return;
    }
    try {
      const payload = baueEpcPayload({ name, iban, bic, betrag: betrag.value, verwendungszweck: zweck.value });
      const svg = renderQrSvg(erzeugeQrMatrix(payload), { pixel: 160, label: 'GiroCode' });
      const dokument = new DOMParser().parseFromString(svg, 'image/svg+xml');
      code.replaceChildren(document.importNode(dokument.documentElement, true));
      status.textContent = payload.split('\n')[7] || 'ohne Betrag';
    } catch (err) {
      status.textContent = err instanceof Error ? err.message : 'GiroCode nicht erzeugbar.';
      code.replaceChildren();
    }
  };

  betrag.addEventListener('input', neu);
  zweck.addEventListener('input', neu);
  const quellen = ['fuss-firma', 'fuss-iban', 'fuss-bic', 'absender-name'];
  const onQuelle = () => neu();
  for (const id of quellen) document.getElementById(id)?.addEventListener('input', onQuelle);
  const ziel = document.getElementById('geschaeftsangaben');
  if (ziel?.parentElement) ziel.parentElement.insertBefore(panel, ziel);
  else blatt.append(panel);
  neu();

  cleanup = () => {
    betrag.removeEventListener('input', neu);
    zweck.removeEventListener('input', neu);
    for (const id of quellen) document.getElementById(id)?.removeEventListener('input', onQuelle);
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
  if (action === 'payload') {
    return baueEpcPayload(arg ?? {});
  }
  if (action === 'dispose') {
    dispose();
    return true;
  }
  return false;
}
