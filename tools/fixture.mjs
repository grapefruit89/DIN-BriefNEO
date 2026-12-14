#!/usr/bin/env node
// @ts-check
/**
 * @file fixture.mjs — Test-Felder aus der echten App generieren.
 *
 * Warum: `test/index.html` ist ein Nachbau der App. Am 2026-12-14 standen dort
 * Adressfelder als `contenteditable`-Divs bei gleichzeitig nativen `<input>` in
 * der App; zwei Fehler (fehlendes `role="combobox"`, fehlendes `enterkeyhint`)
 * waren dadurch bei 475 grünen Tests unsichtbar. Der Nachbau bleibt nötig
 * (Unit-Tests brauchen eine kleine Seite), aber die Feld-Markup soll nicht von
 * Hand gepflegt werden.
 *
 * Dieses Werkzeug kopiert die acht Test-Felder per ID aus
 * `website/index.html` zwischen die Marker in `test/index.html`.
 *
 * Aufruf:
 *   node tools/fixture.mjs           # Block schreiben
 *   node tools/fixture.mjs --check   # Exit 1 bei Abweichung (CI, Pre-Commit)
 *
 * Was NICHT kopiert wird: die übrigen 19 Atom-Felder. Sie würden den Entwurf
 * der Unit-Tests verändern (collectDraft/resetDraft arbeiten über alle Felder).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'website', 'index.html');
const TEST = path.join(ROOT, 'test', 'index.html');

const START = '<!-- fixture:felder:start -->';
const ENDE = '<!-- fixture:felder:end -->';

/** Felder, die die Unit-Tests brauchen (Reihenfolge = Reihenfolge im Block). */
const FELDER = [
  'text',
  'anlagen-angabe',
  'betreff',
  'empfaenger-firma',
  'empfaenger-name',
  'empfaenger-strasse',
  'empfaenger-ort',
  'anrede'
];

/** Fixture-Inhalt, den die App nicht liefert (nur Anfangswert für Tests). */
const INHALT = { 'anlagen-angabe': 'Anlage 1' };

const LEERLAUF = new Set(['input', 'img', 'br', 'hr', 'meta', 'link']);

/**
 * Schneidet ein Element per ID aus dem App-HTML.
 * @param {string} html
 * @param {string} id
 */
function element(html, id) {
  const re = new RegExp(`<([a-z][a-z0-9-]*)\\b[^>]*\\bid="${id}"[^>]*>`);
  const treffer = re.exec(html);
  if (!treffer) throw new Error(`website/index.html: kein Element mit id="${id}"`);
  const tag = treffer[1];
  const offen = treffer[0];
  if (LEERLAUF.has(tag)) return offen;
  const ende = html.indexOf(`</${tag}>`, treffer.index + offen.length);
  if (ende < 0) throw new Error(`website/index.html: </${tag}> zu id="${id}" fehlt`);
  const inhalt = tag === 'textarea' ? INHALT[id] || '' : '';
  return `${offen}${inhalt}</${tag}>`;
}

/** @param {string} html */
function block(html) {
  const zeilen = [START, ...FELDER.map((id) => element(html, id)), ENDE];
  return zeilen.join('\n');
}

function main() {
  const pruefen = process.argv.includes('--check');
  const app = fs.readFileSync(APP, 'utf8');
  const test = fs.readFileSync(TEST, 'utf8');

  const soll = block(app);
  const start = test.indexOf(START);
  const ende = test.indexOf(ENDE);
  if (start < 0 || ende < 0 || ende < start) {
    console.error('test/index.html: Marker fixture:felder:start/end fehlen.');
    return 1;
  }
  const ist = test.slice(start, ende + ENDE.length);

  if (ist === soll) {
    console.log(`Fixture-Felder aktuell (${FELDER.length} Felder).`);
    return 0;
  }
  if (pruefen) {
    console.error('Fixture-Felder driften gegen website/index.html.');
    console.error('Neu schreiben: node tools/fixture.mjs');
    return 1;
  }
  fs.writeFileSync(TEST, test.slice(0, start) + soll + test.slice(ende + ENDE.length), 'utf8');
  console.log(`Fixture-Felder neu geschrieben (${FELDER.length} Felder).`);
  return 0;
}

process.exit(main());
