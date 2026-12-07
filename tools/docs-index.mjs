#!/usr/bin/env node
// @ts-check
/**
 * docs-index.mjs — erzeugt und prüft die Doku-Landkarte in docs/index.md.
 *
 * Problem (2026-12-07 gemessen): docs/ hat 126 Dateien, aber nur 14 waren von
 * docs/index.md aus erreichbar. Die kuratierte Landkarte nennt die wichtigen
 * Dokumente beim Namen — sie kann nicht jede Datei einzeln pflegen. Deshalb
 * gibt es am Ende von docs/index.md einen erzeugten Block mit jeder aktiven
 * Datei, und dieser Lauf prüft, dass keine neue Datei darin fehlt.
 *
 * docs/archive/ ist ausgenommen: eingefroren, nicht mehr normativ, und die
 * Regel würde sonst genau das verlangen, was das Archiv ausschließt.
 *
 * Aufruf:
 *   node tools/docs-index.mjs              Bericht (fehlende Dateien listen)
 *   node tools/docs-index.mjs --write      Block in docs/index.md neu schreiben
 *   node tools/docs-index.mjs --check      Exit 1, wenn eine aktive Datei fehlt
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = path.join(ROOT, 'docs');
const INDEX = path.join(DOCS, 'index.md');
const START = '<!-- docs-index:start -->';
const ENDE = '<!-- docs-index:end -->';

/** @param {string} dir @returns {string[]} */
function alleMarkdown(dir) {
  /** @type {string[]} */
  const raus = [];
  for (const eintrag of fs.readdirSync(dir, { withFileTypes: true })) {
    const voll = path.join(dir, eintrag.name);
    if (eintrag.isDirectory()) raus.push(...alleMarkdown(voll));
    else if (eintrag.name.endsWith('.md')) raus.push(voll);
  }
  return raus.sort();
}

/** @param {string} datei */
function kopf(datei) {
  const text = fs.readFileSync(datei, 'utf8');
  const feld = (name) => {
    const m = text.match(new RegExp(`^${name}:\\s*(.+)$`, 'm'));
    return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
  };
  return { id: feld('id'), titel: feld('title'), summary: feld('summary') };
}

/**
 * Erreichbarkeit: Wiki-Links `[[Dateiname]]` und Markdown-Links `](pfad.md)`.
 *
 * Wiki-Links lösen auf den **Dateistamm** auf (Basename ohne `.md`), nicht auf
 * die Frontmatter-`id` — genau so prüft es `tools/laws.mjs` (`stems`). Die
 * erste Fassung dieses Werkzeugs nahm die `id` (klein geschrieben) und erzeugte
 * damit 54 tote Links, die das Gate sofort gemeldet hat (2026-12-07).
 * @param {string} text
 * @param {Map<string, string[]>} stammZuDateien
 * @param {string[]} bekannt
 * @returns {Set<string>}
 */
function verlinkte(text, stammZuDateien, bekannt) {
  const ziel = new Set();
  for (const [, stamm] of text.matchAll(/\[\[([^\]|#]+)/g)) {
    for (const datei of stammZuDateien.get(stamm.trim()) || []) ziel.add(datei);
  }
  for (const [, pfad] of text.matchAll(/\]\(([^)]+\.md)\)/g)) {
    const voll = path.normalize(path.join(DOCS, pfad.replace(/^\.\//, '')));
    if (bekannt.includes(voll)) ziel.add(voll);
  }
  return ziel;
}

const dateien = alleMarkdown(DOCS).filter((d) => !d.includes(`${path.sep}archive${path.sep}`));
/** @type {Map<string, string[]>} Dateistamm -> Dateien (aktive Docs) */
const stammZuDateien = new Map();
for (const d of dateien) {
  const stamm = path.basename(d, '.md');
  if (!stammZuDateien.has(stamm)) stammZuDateien.set(stamm, []);
  stammZuDateien.get(stamm)?.push(d);
}

const indexText = fs.readFileSync(INDEX, 'utf8');
/* Geprueft wird die GANZE Datei, inklusive des erzeugten Blocks — sonst
   meldete --check nach --write weiterhin jede Datei als fehlend (gemessen
   2026-12-07). Der Block ist Teil der Landkarte, nicht ihr Gegenteil. */
const ohneBlock = indexText.includes(START)
  ? indexText.slice(0, indexText.indexOf(START)) + indexText.slice(indexText.indexOf(ENDE) + ENDE.length)
  : indexText;
const erreicht = verlinkte(indexText, stammZuDateien, dateien);

/** @param {string} datei */
const anzeige = (datei) => {
  const { titel } = kopf(datei);
  const stamm = path.basename(datei, '.md');
  const rel = path.relative(DOCS, datei).replace(/\\/g, '/');
  const eindeutig = (stammZuDateien.get(stamm) || []).length === 1;
  return eindeutig ? `- [[${stamm}]] — ${titel || rel}` : `- [${rel}](${rel}) — ${titel || ''}`;
};

/** @type {Map<string, string[]>} */
const nachOrdner = new Map();
for (const d of dateien) {
  if (d === INDEX) continue;
  const ordner = path.relative(DOCS, path.dirname(d)).replace(/\\/g, '/') || '.';
  if (!nachOrdner.has(ordner)) nachOrdner.set(ordner, []);
  nachOrdner.get(ordner)?.push(d);
}

const fehlend = dateien.filter((d) => d !== INDEX && !erreicht.has(d));

const block = [
  START,
  '## 📇 Vollständiger Dateiindex',
  '',
  'Erzeugt von `node tools/docs-index.mjs --write` — nicht von Hand pflegen.',
  'Jede aktive Datei unter `docs/` ist von hier aus erreichbar; `docs/archive/`',
  'bleibt ausgenommen (eingefroren). Das Gate `node tools/docs-index.mjs --check`',
  'schlägt fehl, sobald eine Datei fehlt.',
  '',
  ...[...nachOrdner.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([ordner, liste]) => [
      `### \`docs/${ordner === '.' ? '' : `${ordner}/`}\``,
      '',
      ...liste.map(anzeige),
      '',
    ]),
  ENDE,
].join('\n');

if (process.argv.includes('--write')) {
  fs.writeFileSync(INDEX, `${ohneBlock.trimEnd()}\n\n${block}\n`);
  console.log(`docs/index.md: ${dateien.length - 1} Dateien im Index erfasst.`);
} else if (fehlend.length === 0) {
  console.log(`docs/index.md: alle ${dateien.length - 1} aktiven Dateien erreichbar.`);
} else if (process.argv.includes('--check')) {
  console.error(`FEHLER: ${fehlend.length} Doku-Datei(en) sind von docs/index.md nicht erreichbar:`);
  for (const f of fehlend.slice(0, 15)) console.error(`  ${path.relative(ROOT, f)}`);
  if (fehlend.length > 15) console.error(`  … und ${fehlend.length - 15} weitere`);
  console.error('\nAbhilfe: neue Datei ins Verzeichnis legen, dann `node tools/docs-index.mjs --write`.');
  process.exit(1);
} else {
  console.log(`${fehlend.length} von ${dateien.length - 1} Dateien nicht erreichbar (--check zeigt sie).`);
}
