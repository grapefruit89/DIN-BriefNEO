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
const STYLE_ID = 'addon-girocode-css';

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
 * @param {{ signal?: AbortSignal }} [ctx]
 * @returns {() => void}
 */
export function activate(ctx = {}) {
  dispose();
  if (typeof document === 'undefined') return () => {};
  const blatt = document.querySelector('din-blatt');
  if (!blatt) return () => {};

  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `#${PANEL_ID}{position:absolute;right:20mm;bottom:52mm;width:46mm;padding:2mm;background:#fff;color:#000;border:0.3mm solid #000;font:7pt/1.25 system-ui,sans-serif;z-index:5}#${PANEL_ID} input{width:100%;box-sizing:border-box;font:inherit;margin:0 0 1mm}#${PANEL_ID} .gc-code{display:block;width:100%;height:auto;margin-top:1mm}@media print{#${PANEL_ID}{position:absolute;right:20mm;bottom:52mm}}`;
    document.head.append(style);
  }

  const panel = document.createElement('section');
  panel.id = PANEL_ID;
  panel.setAttribute('aria-label', 'GiroCode');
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
    const name = String(feldWert('fuss-firma') ?? feldWert('absender-name') ?? '').trim();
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
    document.getElementById(STYLE_ID)?.remove();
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
