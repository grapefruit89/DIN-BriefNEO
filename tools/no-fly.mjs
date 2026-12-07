#!/usr/bin/env node
// @ts-check
/**
 * @file no-fly.mjs — No-Fly-Liste: Namen, die es im Projekt nicht mehr gibt.
 *
 * Warum es das gibt: Am 2026-12-07 ist der WebMCP-Pfad entfernt worden (der
 * Pfad, über den ein browser-eingebauter Agent die Werkzeuge direkt aufrief).
 * Ein entfernter Pfad lebt in Doku und Listen weiter, wenn ihn niemand
 * mechanisch sucht — genau das war nach dem ersten Purge passiert. Diese Datei
 * ist die Blacklist: Jeder Name darin darf nur noch in den Dateien stehen, die
 * ihn ausdrücklich für tot erklären oder seine Entfernung belegen.
 *
 * Aufruf:
 *   node tools/no-fly.mjs          # Gate: Exit 1 bei Treffer
 *   node tools/no-fly.mjs --list   # die Liste selbst ausgeben
 *
 * Geltung: AGENTS.md §0 G9, Immutable-Law-Catalog A69.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Die Blacklist. `muster` läuft zeilenweise über jede Textdatei. */
const NO_FLY = [
  {
    name: 'WebMCP',
    muster: /webmcp/i,
    grund:
      'Browser-eingebauter Agenten-Transport (W3C-Entwurf, Chrome-Flag). Am 2026-12-07 ersatzlos entfernt: der Brief hat genau einen Transport — den Live-Kanal auf 127.0.0.1.',
    seit: '2026-12-07'
  },
  {
    name: 'window.dinBriefAgent',
    muster: /\bdinBriefAgent\b/,
    grund:
      'Globaler Vertrag desselben entfernten Pfads. Erhalten sind nur `ausfuehren()` und `werkzeugListe()` in website/js/werkzeuge.js.',
    seit: '2026-12-07'
  },
  {
    name: 'document.modelContext',
    muster: /modelContext/,
    grund:
      'API, an der sich der Browser-Agent bediente. In diesem Projekt nicht implementiert, nicht nachgebaut, nicht dokumentiert.',
    seit: '2026-12-07'
  }
];

/**
 * Dateien, die den Namen nennen dürfen — sie erklären ihn für tot (Gesetz,
 * Katalog), belegen seine Entfernung (Entscheidungsprotokoll, Archiv) oder
 * sind die Liste selbst.
 */
const ERLAUBT = new Set([
  'AGENTS.md',
  'docs/norm/Immutable-Law-Catalog.md',
  'docs/meta/DECISION-LOG.md',
  'docs/meta/BACKLOG-ARCHIV.md',
  'tools/no-fly.mjs',
  'tools/antipatterns/project.json'
]);

/* Historie ist kein Verstoß: Archiv, Papierkorb und aufgezeichnete Traces
 * zeigen, was einmal war. Sie zu bereinigen würde Vergangenheit fälschen. */
const SKIP_DIRS = new Set(['.git', 'node_modules', 'build', '.trash', 'docs/archive', 'test/traces']);
const SKIP_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.woff2', '.woff', '.gz', '.pdf', '.zip']);

/** @param {string} datei @returns {string[]} */
function liesbareZeilen(datei) {
  try {
    return fs.readFileSync(datei, 'utf8').split(/\r?\n/);
  } catch {
    return [];
  }
}

function main() {
  if (process.argv.includes('--list')) {
    console.log('No-Fly-Liste (Gesetz G9 · Katalog A69)\n');
    for (const eintrag of NO_FLY) {
      console.log(`  ${eintrag.name}  (seit ${eintrag.seit})`);
      console.log(`    ${eintrag.grund}\n`);
    }
    console.log(`Erlaubte Fundstellen: ${[...ERLAUBT].join(', ')}`);
    return 0;
  }

  /** @type {{ datei: string, zeile: number, text: string, eintrag: typeof NO_FLY[number] }[]} */
  const treffer = [];
  let geprueft = 0;

  /** @param {string} dir */
  function lauf(dir) {
    let eintraege = [];
    try {
      eintraege = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const eintrag of eintraege) {
      const voll = path.join(dir, eintrag.name);
      const rel = path.relative(ROOT, voll).replace(/\\/g, '/');
      if (eintrag.isDirectory()) {
        if (SKIP_DIRS.has(eintrag.name) || SKIP_DIRS.has(rel)) continue;
        lauf(voll);
        continue;
      }
      if (SKIP_EXT.has(path.extname(eintrag.name).toLowerCase())) continue;
      if (eintrag.isSymbolicLink()) continue; // Alias (CLAUDE.md → AGENTS.md): Ziel wird selbst geprüft
      if (ERLAUBT.has(rel)) continue;
      geprueft++;
      liesbareZeilen(voll).forEach((zeile, i) => {
        for (const kandidat of NO_FLY) {
          if (kandidat.muster.test(zeile)) {
            treffer.push({ datei: rel, zeile: i + 1, text: zeile.trim(), eintrag: kandidat });
          }
        }
      });
    }
  }

  lauf(ROOT);

  if (treffer.length === 0) {
    console.log(`ok: No-Fly-Liste eingehalten (${NO_FLY.length} Namen, ${geprueft} Dateien geprüft).`);
    return 0;
  }

  console.error(`🔴 No-Fly-Verstoß: ${treffer.length} Fundstelle(n) in ${new Set(treffer.map((t) => t.datei)).size} Datei(en).\n`);
  for (const t of treffer) {
    console.error(`  ${t.datei}:${t.zeile}  [${t.eintrag.name}]`);
    console.error(`    ${t.text.slice(0, 140)}`);
    console.error(`    → ${t.eintrag.grund}\n`);
  }
  console.error('Erlaubt sind nur: ' + [...ERLAUBT].join(', '));
  return 1;
}

process.exit(main());
