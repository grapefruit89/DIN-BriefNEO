#!/usr/bin/env node
/**
 * tools/contrast.mjs — WCAG-Kontrast-Gate (zero dependency).
 *
 * Rechnet die echten Farb-Tokens aus website/css/base.css nach (OKLCH ->
 * linear sRGB -> relative Luminanz) und prueft die Text/Hintergrund-Paare.
 *
 * Politik:
 *   - Tagmodus und Nacht-Default (--nacht-basis 0.50) MUESSEN AA erfuellen.
 *   - Der Override-Bereich 0.38–0.68 wird immer ausgegeben, ist aber nur mit
 *     --all ein Fehler (der Nutzer darf bewusst dunkler dimmen).
 *
 * Aufruf:
 *   node tools/contrast.mjs            # Gate (Default + Tag), Tabelle
 *   node tools/contrast.mjs --all      # jeder Basiswert muss AA erfuellen
 *   node tools/contrast.mjs --min 7    # AAA statt AA
 *   node tools/contrast.mjs --quiet    # nur Fehler
 */

import fs from 'node:fs';

const MIN = (() => {
  const i = process.argv.indexOf('--min');
  const v = i >= 0 ? Number(process.argv[i + 1]) : 4.5;
  return Number.isFinite(v) && v > 0 ? v : 4.5;
})();
const ALL = process.argv.includes('--all');
const QUIET = process.argv.includes('--quiet');

const clamp = (x) => Math.min(1, Math.max(0, x));

/** OKLCH -> relative Luminanz Y (WCAG). */
function luminance(L, C, h) {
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
}

function ratio(a, b) {
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return (hi + 0.05) / (lo + 0.05);
}

/* Tokenspiegel von website/css/base.css. Wer dort eine Farbe aendert, zieht
   hier nach — der Test "Nachtpalette: Text fix" haelt die Rollen fest. */
const DAY = {
  card: [1, 0, 0],
  sidebar: [0.965, 0.005, 250],
  text: [0.15, 0.02, 250],
  muted: [0.45, 0.02, 250],
  accent: [0.4, 0.14, 260],
  anthracite: [0.2, 0.02, 250],
  white: [1, 0, 0],
  sheet: [1, 0, 0],
  tinte: [0, 0, 0],
  schwach: [0.5, 0, 0],
  statusErfolgText: [0.38, 0.12, 145],
  statusErfolgBg: [0.94, 0.04, 145],
  statusOffenText: [0.42, 0.14, 65],
  statusOffenBg: [0.95, 0.05, 65],
  statusFehlerText: [0.4, 0.18, 25],
  statusFehlerBg: [0.95, 0.05, 25],
  tone: [0.55, 0.22, 25],
  dangerText: [0.34, 0.22, 25],
};

function night(basis) {
  return {
    card: [basis + 0.14, 0.004, 250],
    sidebar: [basis + 0.08, 0.004, 250],
    text: [0.085, 0.006, 250],
    muted: [0.155, 0.02, 250],
    accentText: [0.15, 0.1, 260],
    accent: [0.33, 0.12, 260],
    anthracite: [0.2, 0.02, 250],
    white: [1, 0, 0],
    sheet: [basis + 0.26, 0.004, 250],
    tinte: [0.09, 0.004, 250],
    schwach: [0.36, 0.004, 250],
    statusErfolgText: [0.85, 0.14, 145],
    statusErfolgBg: [0.24, 0.05, 145],
    statusOffenText: [0.88, 0.14, 65],
    statusOffenBg: [0.26, 0.06, 65],
    statusFehlerText: [0.9, 0.15, 25],
    statusFehlerBg: [0.26, 0.08, 25],
    tone: [0.33, 0.18, 25],
    dangerText: [0.1, 0.099, 25],
  };
}

/* color-mix(in oklch, ton p%, flaeche): OKLCH interpoliert L und C linear.
   Fuer die Toenungen gilt das Alpha-Overlay ueber der jeweiligen Flaeche —
   effektiv dieselbe Rechnung. Der Nacht-Hover der Sidebar-Schaltflaeche ist
   dagegen KEIN Overlay, sondern angehobene Flaeche (Karte ueber Sidebar). */
const mix = (ton, p, flaeche) => [
  ton[0] * p + flaeche[0] * (1 - p),
  ton[1] * p + flaeche[1] * (1 - p),
  ton[2],
];

/** @param {Record<string, number[]>} t @param {boolean} isNight */
function pairs(t, isNight) {
  const accentText = isNight ? t.accentText : t.accent;
  return [
    ['text / Sidebar', t.text, t.sidebar],
    ['text / Karte', t.text, t.card],
    ['muted / Sidebar', t.muted, t.sidebar],
    ['muted / Karte', t.muted, t.card],
    ['Akzent-Text / Sidebar', accentText, t.sidebar],
    ['Akzent-Text / Karte', accentText, t.card],
    ['.btn (Anthrazit / Karte)', t.anthracite, t.card],
    ['Primaer (Weiss / Akzent)', t.white, t.accent],
    ['Blatt-Text / Blatt', t.tinte, t.sheet],
    ['Blatt-schwach / Blatt', t.schwach, t.sheet],
    /* Status-Pillen: Text und Flaeche sind ein Paar und gehoeren zusammen
       geprueft. */
    ['Status Erfolg (Pille)', t.statusErfolgText, t.statusErfolgBg],
    ['Status Offen (Pille)', t.statusOffenText, t.statusOffenBg],
    ['Status Fehler (Pille)', t.statusFehlerText, t.statusFehlerBg],
    /* Gefahr: Text auf Karte, auf Sidebar und auf beiden Hover-Flaechen.
       Nachts ist der Text mit 0.10 fast schwarz — auf den hellen
       No-Flip-Flaechen ist ein gesaettigtes Rot nicht AA-faehig. Die
       Hover-Flaeche der Sidebar-Schaltflaeche wird nachts ANGEHOBEN
       (Karte ueber Sidebar) statt getoent, sonst waere 4,5 unerreichbar. */
    ['.btn.danger (Text/Karte)', t.dangerText, t.card],
    ['.btn.danger:hover (Text/15 % Ton)', t.dangerText, mix(t.tone, 0.15, t.card)],
    ['.btn-danger-subtle (Text/Sidebar)', t.dangerText, t.sidebar],
    [
      '.btn-danger-subtle:hover (Text/Hoverflaeche)',
      t.dangerText,
      isNight ? mix(t.card, 0.8, t.sidebar) : mix(t.tone, 0.1, t.sidebar),
    ],
  ];
}

/** @param {Record<string, number[]>} t @param {boolean} isNight @param {string} label */
function check(t, isNight, label) {
  const rows = pairs(t, isNight).map(([name, fg, bg]) => {
    const v = ratio(luminance(...fg), luminance(...bg));
    return { name, v, ok: v >= MIN };
  });
  return { label, rows, ok: rows.every((r) => r.ok) };
}

function print(result) {
  if (!QUIET) {
    console.log(`\n${result.label}`);
    for (const r of result.rows) {
      console.log(`  ${r.ok ? 'OK  ' : 'FAIL'} ${r.v.toFixed(2).padStart(6)}  ${r.name}`);
    }
  }
  for (const r of result.rows) {
    if (!r.ok) console.error(`✗ ${result.label}: ${r.name} = ${r.v.toFixed(2)} (< ${MIN})`);
  }
}

/* ------------------------------------------------------------------ *
 * Getoente Vorschlagszeilen (data-ort-stufe="leicht"): --text-muted steht
 * auf color-mix(in oklch, <ortston> 7%, transparent) ueber der Karte.
 * Der Mix wird wie im Browser als sRGB-Alpha-Blend nachgerechnet; geprueft
 * wird der schlechteste aller 21 Ortstoene gegen Karte und Seitenleiste.
 * ------------------------------------------------------------------ */
function oklchZuSrgb(L, C, h) {
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const lin = [
    4.0767416621 * l_ ** 3 - 3.3077115913 * m_ ** 3 + 0.2309699292 * s_ ** 3,
    -1.2684380046 * l_ ** 3 + 2.6097574011 * m_ ** 3 - 0.3413193965 * s_ ** 3,
    -0.0041960863 * l_ ** 3 - 0.7034186147 * m_ ** 3 + 1.707614701 * s_ ** 3,
  ];
  return lin.map((x) => {
    const v = clamp(x);
    return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
  });
}

function mischeSrgb(vorne, hinten, anteil) {
  return vorne.map((v, i) => v * anteil + hinten[i] * (1 - anteil));
}

function srgbLuminanz([r, g, b]) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const CSS_BASE = fs.readFileSync(new URL('../website/css/base.css', import.meta.url), 'utf-8');
const ORTSTOENE = [...CSS_BASE.matchAll(/--ort-ton-(\d+):\s*oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)\)/g)]
  .map((m) => ({ nummer: Number(m[1]), srgb: oklchZuSrgb(Number(m[2]), Number(m[3]), Number(m[4])) }))
  .filter((t) => t.nummer > 0);

function toenuungPruefen(t, isNight, label) {
  const flaechen = [
    ['Karte', t.card],
    ['Sidebar', t.sidebar],
  ];
  let worst = { v: Infinity, name: '' };
  for (const ton of ORTSTOENE) {
    for (const [flaeche, farbe] of flaechen) {
      const bg = mischeSrgb(ton.srgb, oklchZuSrgb(...farbe), 0.07);
      const v = ratio(luminance(...t.muted), srgbLuminanz(bg));
      if (v < worst.v) worst = { v, name: `Ton ${ton.nummer} / ${flaeche}` };
    }
  }
  return { label, rows: [{ name: `muted / 7 % Ortston (${worst.name})`, v: worst.v, ok: worst.v >= MIN }], ok: worst.v >= MIN };
}

const day = check(DAY, false, 'Tag');
print(day);
if (!QUIET) {
  const tintTag = toenuungPruefen(DAY, false, 'Tag');
  console.log(`\n${tintTag.label} — getoente Zeile (data-ort-stufe="leicht")`);
  for (const r of tintTag.rows) console.log(`  ${r.ok ? 'OK  ' : 'FAIL'} ${r.v.toFixed(2).padStart(6)}  ${r.name}`);
}

const defaultNight = check(night(0.5), true, 'Nacht @ 0.50 (Default)');
print(defaultNight);

if (!QUIET) {
  console.log('\nOverride-Bereich 0.38–0.68 (informativ, Fehler nur mit --all):');
  for (let i = 38; i <= 68; i += 2) {
    const b = i / 100;
    const r = check(night(b), true, `Nacht @ ${b.toFixed(2)}`);
    const worst = r.rows.reduce((m, x) => (x.v < m.v ? x : m), r.rows[0]);
    console.log(`  ${b.toFixed(2)}  min ${worst.v.toFixed(2).padStart(6)} ${worst.ok ? 'OK  ' : 'FAIL'}  (${worst.name})`);
  }
}

const tintTag = toenuungPruefen(DAY, false, 'Tag');
const tintNacht = toenuungPruefen(night(0.5), true, 'Nacht @ 0.50 (Default)');
if (!tintTag.ok) console.error(`✗ Tag: ${tintTag.rows[0].name} = ${tintTag.rows[0].v.toFixed(2)} (< ${MIN})`);
if (!tintNacht.ok) console.error(`✗ Nacht: ${tintNacht.rows[0].name} = ${tintNacht.rows[0].v.toFixed(2)} (< ${MIN})`);

let failed = !day.ok || !defaultNight.ok || !tintTag.ok || !tintNacht.ok;
if (ALL) {
  for (let i = 38; i <= 68; i += 1) {
    if (!check(night(i / 100), true, `Nacht @ ${(i / 100).toFixed(2)}`).ok) failed = true;
  }
}

if (failed) {
  console.error(`\n✗ Kontrast-Gate fehlgeschlagen (Minimum ${MIN}).`);
  process.exit(1);
}
if (!QUIET) console.log(`\n✓ Kontrast-Gate bestanden (Minimum ${MIN}).`);
