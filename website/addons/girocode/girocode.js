// @ts-check
// @adr [[ADR-JS]]

/**
 * @file girocode.js — Offline-GiroCode (EPC069-12) als Vektor-SVG.
 * Byte-Mode-QR, ECC M, Version 1–6; keine Netzabfrage, keine Library.
 */

import { feldWert } from '../../js/field.js';
import { ibanGueltig } from '../geschaeftsangaben/geschaeftsangaben.js';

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
 * QR-Encoder (Byte-Mode, ECC M, Version 1–6)
 * ---------------------------------------------------------------------- */

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();

/** @param {number} a @param {number} b */
function mul(a, b) {
  return a && b ? EXP[LOG[a] + LOG[b]] : 0;
}

/** @param {number[]} a @param {number[]} b */
function polyMul(a, b) {
  const out = new Array(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) out[i + j] ^= mul(a[i], b[j]);
  return out;
}

/** @param {number} grad */
function rsGenerator(grad) {
  let poly = [1];
  for (let i = 0; i < grad; i++) poly = polyMul(poly, [1, EXP[i]]);
  return poly.slice(1);
}

/** @param {number[]} daten @param {number} grad */
function rsRest(daten, grad) {
  const gen = rsGenerator(grad);
  const rest = new Array(grad).fill(0);
  for (const byte of daten) {
    const faktor = byte ^ rest[0];
    rest.shift();
    rest.push(0);
    if (faktor) for (let i = 0; i < grad; i++) rest[i] ^= mul(gen[i], faktor);
  }
  return rest;
}

const KAPAZITAET = [14, 26, 42, 62, 84, 106];
const DATEN_CW = [16, 28, 44, 64, 86, 108];
const BLOCK_LEN = [[16], [28], [44], [32, 32], [43, 43], [27, 27, 27, 27]];
const EC_LEN = [[10], [16], [26], [18, 18], [24, 24], [16, 16, 16, 16]];
const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34]];

/**
 * Erzeugt die QR-Matrix (true = dunkel) als reine Boolean-Matrix.
 * @param {string} text
 * @returns {boolean[][]}
 */
export function erzeugeQrMatrix(text) {
  const bytes = [...new TextEncoder().encode(String(text ?? ''))];
  const version = KAPAZITAET.findIndex((kap) => bytes.length <= kap) + 1;
  if (version < 1) throw new RangeError('Payload zu lang für QR-Version 1–6 (ECC M).');

  // Bitstrom: Modus 0100, 8-Bit-Länge, Bytes, Terminator, Padding.
  const bits = [];
  /** @param {number} wert @param {number} laenge */
  const schiebe = (wert, laenge) => {
    for (let i = laenge - 1; i >= 0; i--) bits.push((wert >> i) & 1);
  };
  schiebe(4, 4);
  schiebe(bytes.length, 8);
  for (const byte of bytes) schiebe(byte, 8);
  const kapBits = DATEN_CW[version - 1] * 8;
  for (let i = 0; i < 4 && bits.length < kapBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const codewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | (bits[i + j] ?? 0);
    codewords.push(byte);
  }
  const pads = [0xec, 0x11];
  while (codewords.length < DATEN_CW[version - 1]) codewords.push(pads[(codewords.length - (bits.length / 8)) % 2] ?? 0xec);

  // RS-Blöcke und Interleaving.
  const blocks = [];
  let offset = 0;
  for (let i = 0; i < BLOCK_LEN[version - 1].length; i++) {
    const laenge = BLOCK_LEN[version - 1][i];
    const daten = codewords.slice(offset, offset + laenge);
    blocks.push({ daten, ec: rsRest(daten, EC_LEN[version - 1][i]) });
    offset += laenge;
  }
  const strom = [];
  const maxDaten = Math.max(...blocks.map((b) => b.daten.length));
  for (let i = 0; i < maxDaten; i++) for (const b of blocks) if (i < b.daten.length) strom.push(b.daten[i]);
  const maxEc = Math.max(...blocks.map((b) => b.ec.length));
  for (let i = 0; i < maxEc; i++) for (const b of blocks) strom.push(b.ec[i]);

  const size = 21 + (version - 1) * 4;
  const matrix = Array.from({ length: size }, () => Array(size).fill(false));
  const reserved = Array.from({ length: size }, () => Array(size).fill(false));
  /** @param {number} r @param {number} c @param {boolean} wert */
  const setze = (r, c, wert) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    matrix[r][c] = wert;
    reserved[r][c] = true;
  };
  /** @param {number} r @param {number} c */
  const finder = (r, c) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const innen = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const rand = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const kern = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setze(r + dr, c + dc, innen && (rand || kern));
      }
    }
  };
  finder(0, 0);
  finder(0, size - 7);
  finder(size - 7, 0);

  for (let i = 8; i < size - 8; i++) {
    setze(6, i, i % 2 === 0);
    setze(i, 6, i % 2 === 0);
  }

  const positionen = ALIGN[version - 1];
  for (const r of positionen) {
    for (const c of positionen) {
      if (reserved[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) setze(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
    }
  }

  // Formatbits: 5 Datenbits (ECC M = 00, Maske 0) + 10 BCH-Bits, XOR-Maske.
  /** @param {number} wert */
  const bchStellen = (wert) => {
    let n = 0;
    while (wert !== 0) {
      wert >>>= 1;
      n++;
    }
    return n - 1;
  };
  const formatRoh = (0 << 3) | 0;
  let div = formatRoh << 10;
  while (bchStellen(div) - bchStellen(0x537) >= 0) div ^= 0x537 << (bchStellen(div) - bchStellen(0x537));
  const formatBits = ((formatRoh << 10) | div) ^ 0x5412;

  /**
   * Setzt die 15 Formatbits an beiden Plätzen und reserviert sie.
   * @param {number} wert
   */
  const setzeFormat = (wert) => {
    for (let i = 0; i < 15; i++) {
      const bit = ((wert >> i) & 1) === 1;
      if (i < 6) setze(i, 8, bit);
      else if (i < 8) setze(i + 1, 8, bit);
      else setze(size - 15 + i, 8, bit);
      if (i < 8) setze(8, size - i - 1, bit);
      else if (i < 9) setze(8, 15 - i, bit);
      else setze(8, 15 - i - 1, bit);
    }
    setze(size - 8, 8, true);
  };
  // Platzhalter reserviert die Formatzone vor der Datenmaskierung.
  setzeFormat(formatBits);

  // Datenbits im Zickzack setzen.
  let bitIndex = 0;
  let aufwaerts = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < size; i++) {
      const row = aufwaerts ? size - 1 - i : i;
      for (let j = 0; j < 2; j++) {
        const c = col - j;
        if (reserved[row][c]) continue;
        const byte = strom[Math.floor(bitIndex / 8)] ?? 0;
        matrix[row][c] = ((byte >> (7 - (bitIndex % 8))) & 1) === 1;
        bitIndex++;
      }
    }
    aufwaerts = !aufwaerts;
  }

  // Maske 0: (r + c) % 2 === 0.
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) if (!reserved[r][c] && (r + c) % 2 === 0) matrix[r][c] = !matrix[r][c];
  }

  setzeFormat(formatBits);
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
