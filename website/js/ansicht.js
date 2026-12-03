// @ts-check
// @adr [[ADR-CSS]]

/**
 * @file ansicht.js — Benutzer-Anzeige: Blatt-Zoom und Nachtpalette.
 *
 * Beides sind **Ansichts-Sachen**, keine Briefdaten: sie ändern nichts am
 * Dokument, nur wie es auf dem Bildschirm erscheint. Deshalb liegen sie hier
 * zusammen und werden aus `settings.js` beim Start angewandt — damit eine
 * Einstellung den Reload überlebt, auch ohne offenes Debug-Panel.
 *
 * Gespeichert wird in `din_settings`:
 *   `nachtHelligkeit`   Grundhelligkeit der Nachtpalette, 0.38–0.68
 *
 * Gespeichert wird die **Blattbreite in Pixeln** (`blattBreitePx`) und die
 * zuletzt benutzte Einheit (`zoomEinheit`). Ein Faktor wäre falsch: er
 * multipliziert sich mit jeder Änderung der Grundgröße (Befund 2026-11-24:
 * 900 px wurden durch einen alten Faktor 1,04 zu 936 px).
 */

import { DEFAULT_SETTINGS, loadJSON, STORAGE_KEYS, saveJSON } from './persistence.js';

/**
 * Abgeleitete Nacht-Tokens: [Name, Abstand zur Basis, Chroma, Hue].
 * Anthrazit statt Graublau: Chroma 0.004 — bei so wenig Buntstich ist der
 * Farbton praktisch neutral, der Token bleibt aber im gleichen Farbraum.
 * Der Schreibtisch liegt bewusst **unter** der Leiste (`-0.08`), damit das
 * helle Papier Tiefe bekommt.
 * @type {Array<[string, number, string, number]>}
 */
const NACHT_TOKENS = [
  ['--c-viewport-night', -0.08, '0.004', 250],
  ['--c-seitenleiste-night', 0.08, '0.004', 250],
  ['--c-card-night', 0.14, '0.004', 250],
  ['--c-border-night', -0.06, '0.005', 250],
  ['--c-segment-night', 0.03, '0.004', 250],
  ['--c-blatt-night', 0.26, '0.004', 250]
];

/** Erlaubte Spanne der Nacht-Grundhelligkeit. */
export const NACHT_MIN = 0.38;
export const NACHT_MAX = 0.68;
/** Erlaubte Spanne des Zooms (1 = 100 %). */

/**
 * @param {number} basis Grundhelligkeit 0.38–0.68
 * @returns {string} fertiger CSS-Block (für die Zwischenablage)
 */
export function nachtCss(basis) {
  const zeilen = NACHT_TOKENS.map(([name, abstand, chroma, hue]) => {
    const l = Math.max(0, Math.min(1, basis + abstand)).toFixed(3);
    return `  ${name}: oklch(${l} ${chroma} ${hue});`;
  });
  return `/* Nachtpalette, Grundhelligkeit ${basis.toFixed(2)} */\n:root {\n${zeilen.join('\n')}\n}`;
}

/**
 * Setzt die Nachtpalette auf `:root`. Inline gesetzt heißt: gilt für diese
 * Sitzung; der gespeicherte Wert wird beim nächsten Start wieder angewandt.
 * @param {number} basis
 * @returns {void}
 */
export function wendeNachtpalette(basis) {
  const wert = Math.max(NACHT_MIN, Math.min(NACHT_MAX, Number(basis) || 0.5));
  /* Nur die Basis: die Tokens leiten sich in CSS per calc() ab. So kann der
     erste Paint (boot.js) denselben Weg nehmen wie der Regler. */
  document.documentElement.style.setProperty('--nacht-basis', String(wert));
}

/**
 * WCAG-Kontrast der Nachtpalette (kleinster Text-Wert) für das Debug-Badge.
 * Spiegel der FIXEN Tokens aus website/css/base.css; die verbindliche
 * CI-Quelle ist tools/contrast.mjs (gleiche Formel, gleiche Paare).
 * @param {number} basis 0.38–0.68
 * @returns {{value: number, ok: boolean}}
 */
export function nachtKontrastMin(basis) {
  /** @param {number} x @returns {number} */
  const clamp = (x) => Math.min(1, Math.max(0, x));
  /** @param {number} L @param {number} C @param {number} h @returns {number} */
  const lum = (L, C, h) => {
    const a = C * Math.cos((h * Math.PI) / 180);
    const b = C * Math.sin((h * Math.PI) / 180);
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = L - 0.0894841775 * a - 1.291485548 * b;
    const l = l_ ** 3;
    const m = m_ ** 3;
    const s = s_ ** 3;
    const R = clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
    const G = clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
    const B = clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
    return 0.2126 * R + 0.7152 * G + 0.0722 * B;
  };
  /** @param {number} a @param {number} b @returns {number} */
  const cr = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const card = lum(basis + 0.14, 0.004, 250);
  const side = lum(basis + 0.08, 0.004, 250);
  const text = lum(0.085, 0.006, 250);
  const muted = lum(0.155, 0.02, 250);
  const accentText = lum(0.15, 0.1, 260);
  const anthracite = lum(0.2, 0.02, 260);
  const accent = lum(0.33, 0.12, 260);
  const white = lum(1, 0, 0);
  const value = Math.min(
    cr(text, side),
    cr(text, card),
    cr(muted, side),
    cr(muted, card),
    cr(accentText, side),
    cr(accentText, card),
    cr(anthracite, card),
    cr(white, accent),
  );
  return { value: Math.round(value * 100) / 100, ok: value >= 4.5 };
}

/** Erlaubte Blattbreite in CSS-Pixeln. */
export const BREITE_MIN = 400;
/**
 * Blattbreite in CSS-Pixeln, die am Referenzmonitor 1:1 ist.
 *
 * Herleitung Pixel -> Zoll -> Zentimeter:
 *   108,8 ppi = sqrt(2560² + 1440²) / 27 Zoll   (Referenzmonitor)
 *   900 px / 108,8 ppi = 8,27 Zoll
 *   8,27 Zoll * 2,54   = 21,0 cm Papier
 * CSS nimmt fest 96 px/Zoll an; 21 cm waeren dort 793,7 px. Auf 109 ppi wirkt
 * das Blatt deshalb 12 % zu klein — 900 / 793,7 = 1,134 gleicht das aus.
 * Anderer Monitor = andere Dichte, siehe Debug-Panel.
 */
export const BREITE_ORIGINAL = 900;
export const BREITE_MAX = 1200;
/** 210 mm bei 96 dpi — nur fuer die Rechnung im Kommentar, nicht fuer die Anzeige. */
export const MM_PX = 793.7;

/**
 * Setzt die Blattbreite. Das CSS rechnet `zoom = breite / 793.7`; hier wird nur
 * die Breite geschrieben, damit es keinen zweiten Faktor gibt, der sich mit
 * etwas anderem multipliziert (Befund 2026-11-24: 900 px wurden durch einen
 * gespeicherten Zoom zu 936 px).
 * @param {number} px
 * @returns {number} die angewandte Breite
 */
export function wendeBlattBreite(px) {
  const wert = Math.round(Math.max(BREITE_MIN, Math.min(BREITE_MAX, Number(px) || 900)));
  document.documentElement.style.setProperty('--blatt-breite-px', String(wert));
  return wert;
}

/** Seitenverhaeltnis DIN A4 (297 / 210) — fuer die Hoehenrechnung. */
const A4_HOEHE_FAKTOR = 297 / 210;

/**
 * Groesste Breite, die in eine Flaeche passt — bei A4-Seitenverhaeltnis.
 *
 * Die Hoehe waechst mit der Breite (Faktor 297/210), deshalb ist die Hoehe
 * meist die Engstelle: 900 px Breite sind 1273 px Hoehe und passen auf keinem
 * 1080er-Monitor. Reine Rechnung, ohne DOM — dadurch testbar.
 * @param {number} platzBreite
 * @param {number} platzHoehe
 * @returns {number} passende Breite in px
 */
export function breiteFuerFlaeche(platzBreite, platzHoehe) {
  const nachHoehe = Math.max(0, platzHoehe) / A4_HOEHE_FAKTOR;
  return Math.max(BREITE_MIN, Math.round(Math.min(Math.max(0, platzBreite), nachHoehe)));
}

/**
 * Groesste Blattbreite, die **komplett** in den Arbeitsbereich passt.
 *
 * `clientHeight`/`clientWidth` enthalten den Innenabstand von `#viewport`
 * (40/20/80 px). Frueher wurde pauschal 40 px abgezogen — das Blatt ragte
 * dadurch um den Rest des Polsters heraus. Jetzt wird das echte Polster
 * gelesen. Nur eine Anzeige-Hilfe, keine Aenderung am Brief.
 * @param {number} [rand] zusaetzlicher Sicherheitsabstand in px
 * @returns {number} passende Breite in px
 */
export function passendeBreite(rand = 0) {
  const vp = document.getElementById('viewport');
  if (!vp) return BREITE_ORIGINAL;
  const cs = getComputedStyle(vp);
  /** @param {string} name @returns {number} */
  const polster = (name) => Number.parseFloat(cs.getPropertyValue(name)) || 0;
  const platzBreite = vp.clientWidth - polster('padding-left') - polster('padding-right') - rand;
  const platzHoehe = vp.clientHeight - polster('padding-top') - polster('padding-bottom') - rand;
  return breiteFuerFlaeche(platzBreite, platzHoehe);
}

/**
 * Setzt die Blattbreite **einmal pro Fenstergroesse** — unabhaengig davon,
 * wie viele Seiten der Brief hat.
 *
 * Das ist die harte Regel (2026-12-03, Nutzervorgabe): ein DIN-A4-Blatt hat
 * immer dieselben Masse. Es gibt keine zweite Blattgroesse fuer „mehrseitig".
 * Deshalb haengt die Breite hier NICHT an der Seitenzahl — frueher stand hier
 * `passeBlattAn(seiten)`, und beim Uebergang auf Seite 2 expandierte das Blatt
 * sichtbar (gemessen: 706 -> 900 px). Scrollen ist die einzige Folge
 * zusaetzlicher Seiten, nie eine Groessenaenderung.
 *
 * Die Deckelung greift nur nach unten: wer im Debug-Panel kleiner gestellt
 * hat, behaelt seine Groesse. Der Zoom ist reine Anzeige — er aendert weder
 * den Brief noch die Seitenzahl.
 * @returns {number} angewandte Breite in px
 */
export function passeBlattAn() {
  const gespeichert = loadJSON(STORAGE_KEYS.settings, DEFAULT_SETTINGS);
  const wunsch =
    typeof gespeichert.blattBreitePx === 'number' ? gespeichert.blattBreitePx : BREITE_ORIGINAL;
  return wendeBlattBreite(Math.min(wunsch, passendeBreite(2)));
}

/**
 * Setzt die Blattbreite sofort und nach jedem Fensterwechsel neu.
 *
 * Nur die Fenstergroesse aendert die Blattgroesse, nie die Seitenzahl.
 */
export function initBlattEinpassung() {
  passeBlattAn();
  let timer = 0;
  window.addEventListener('resize', () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(passeBlattAn, 150);
  });
}

/**
 * Liest die gespeicherten Anzeige-Werte und wendet sie an. Wird beim Start
 * gerufen — unabhängig davon, ob das Debug-Panel offen ist.
 * @returns {void}
 */
export function wendeGespeicherteAnsicht() {
  const gespeichert = loadJSON(STORAGE_KEYS.settings, DEFAULT_SETTINGS);
  wendeBlattBreite(typeof gespeichert.blattBreitePx === 'number' ? gespeichert.blattBreitePx : 900);
  wendeNachtpalette(
    typeof gespeichert.nachtHelligkeit === 'number' ? gespeichert.nachtHelligkeit : 0.5
  );
}

/**
 * Schreibt einen Anzeige-Wert in `din_settings`, ohne andere Felder zu verlieren.
 * @param {'nachtHelligkeit' | 'blattBreitePx' | 'zoomEinheit'} feld
 * @param {number | string} wert
 * @returns {void}
 */
export function speichereAnsicht(feld, wert) {
  const werte = loadJSON(STORAGE_KEYS.settings, DEFAULT_SETTINGS);
  /** @type {Record<string, unknown>} */ (werte)[feld] = wert;
  saveJSON(STORAGE_KEYS.settings, werte);
}
