#!/usr/bin/env node
// @ts-check
/**
 * seitenleisten-budget.mjs — Gate G2: weder die Leiste noch eine Zone scrollt.
 *
 * Die Invariante ist „die Leiste scrollt nie". Sie ist keine Absicht, sondern
 * eine Messung: bei 1280x720, 1024x700 und 1024x600 muss in BEIDEN Modi
 * (Brief, Einstellungen) `scrollHeight <= clientHeight` fuer die Leiste UND
 * jede sichtbare `.seitenleiste-zone` gelten. Zusaetzlich darf keine Zone
 * `overflow-y: auto|scroll` erlauben (dann waere inneres Scrollen nur eine
 * Frage des Inhalts).
 *
 * Warum nicht in tools/fitness.mjs: das arbeitet statisch (Dateien, Regeln,
 * SSoT) und hat keinen Browser. Layout laesst sich nur im Browser messen —
 * gleiche Bauform wie tools/measure.mjs und tools/contrast.mjs.
 *
 * Aufruf:
 *   node tools/seitenleisten-budget.mjs           Pflicht-Viewports, Exit 1 bei Ueberlauf
 *   node tools/seitenleisten-budget.mjs --json    maschinenlesbar
 *   node tools/seitenleisten-budget.mjs --alle     zusaetzlich 1366x768
 */
import path from 'node:path';
import { findBrowser, launch, findeSeite, verbinde, REPO_ROOT, startStaticServer } from './runtime.mjs';

const WEBSITE = path.join(REPO_ROOT, 'website');
const PRUEFUNG = [
  [1280, 720],
  [1024, 700],
  [1024, 600],
];
const ZUSATZ = [[1366, 768]];
const MODI = ['brief', 'einstellungen'];

const argv = process.argv.slice(2);
const alsJson = argv.includes('--json');
const mitZusatz = argv.includes('--alle');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** @type {{ w: number, h: number, modus: string, pflicht: boolean, leiste: any, zonen: any[], verletzt: boolean }[]} */
const ergebnisse = [];

const browserFehlt = () => {
  if (alsJson) process.stdout.write(`${JSON.stringify({ ok: true, skipped: true })}\n`);
  else console.log('SKIP: kein Browser gefunden — Sidebar-Budget nicht gemessen.');
  process.exit(0);
};

if (!findBrowser()) browserFehlt();

const statik = await startStaticServer(WEBSITE);
let browser;
try {
  browser = await launch({ headless: true, url: 'about:blank', profilPrefix: 'din-sidebar-' });
} catch {
  await statik.close();
  browserFehlt();
}

const ziel = await findeSeite(browser.cdpPort);
if (!ziel?.webSocketDebuggerUrl) {
  await browser.close();
  await statik.close();
  browserFehlt();
}

const cdp = await verbinde(ziel.webSocketDebuggerUrl);
await cdp.send('Page.enable');
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
await cdp.send('Page.navigate', { url: `http://127.0.0.1:${statik.port}/index.html?budget=${Date.now()}` });
await sleep(2500);

const MESSUNG = `(() => {
  const leiste = document.getElementById('seitenleiste');
  if (!leiste) return null;
  const messe = (el) => {
    const s = getComputedStyle(el);
    return {
      clientH: Math.round(el.clientHeight),
      scrollH: Math.round(el.scrollHeight),
      clientW: Math.round(el.clientWidth),
      scrollW: Math.round(el.scrollWidth),
      overflowX: s.overflowX,
      overflowY: s.overflowY,
    };
  };
  const zonen = [...leiste.querySelectorAll('.seitenleiste-zone')]
    .filter((z) => getComputedStyle(z).display !== 'none')
    .map((z) => ({ id: z.id, ...messe(z) }));
  return { leiste: messe(leiste), zonen };
})()`;

for (const [w, h] of [...PRUEFUNG, ...(mitZusatz ? ZUSATZ : [])]) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  const pflicht = PRUEFUNG.some(([pw, ph]) => pw === w && ph === h);
  for (const modus of MODI) {
    await cdp.evaluate(`(() => {
      const radio = document.getElementById('modus-${modus}');
      if (radio) radio.checked = true;
    })()`);
    await sleep(120);
    const m = await cdp.evaluate(MESSUNG);
    if (!m) continue;
    const leiste = {
      clientH: m.leiste.clientH,
      scrollH: m.leiste.scrollH,
      overH: m.leiste.scrollH - m.leiste.clientH,
      overW: m.leiste.scrollW - m.leiste.clientW,
    };
    const zonen = m.zonen.map((/** @type {any} */ z) => ({
      id: z.id,
      clientH: z.clientH,
      scrollH: z.scrollH,
      overH: z.scrollH - z.clientH,
      overW: z.scrollW - z.clientW,
      scrollbarErlaubt: /^(auto|scroll)$/.test(z.overflowY) || /^(auto|scroll)$/.test(z.overflowX),
    }));
    const verletzt =
      leiste.overH > 0 ||
      leiste.overW > 0 ||
      zonen.some((/** @type {any} */ z) => z.overH > 0 || z.overW > 0 || z.scrollbarErlaubt);
    ergebnisse.push({ w, h, modus, pflicht, leiste, zonen, verletzt });
  }
}

cdp.close();
await browser.close();
await statik.close();

const verletzt = ergebnisse.filter((e) => e.pflicht && e.verletzt);

if (alsJson) {
  process.stdout.write(`${JSON.stringify({ ok: verletzt.length === 0, ergebnisse }, null, 2)}\n`);
} else {
  console.log('Sidebar-Budget (Leiste + innere Zonen: scrollHeight <= clientHeight, kein Scroll-Overflow)');
  for (const e of ergebnisse) {
    const marke = !e.pflicht ? 'außerhalb Budget' : e.verletzt ? 'VERLETZT' : 'ok';
    console.log(
      `  ${String(e.w).padStart(4)}x${String(e.h).padEnd(4)} ${e.modus.padEnd(14)} Leiste ${String(e.leiste.clientH).padStart(4)}/${String(e.leiste.scrollH).padStart(4)}  ${marke}`
    );
    for (const z of e.zonen) {
      const zMarke = z.overH > 0 || z.overW > 0 || z.scrollbarErlaubt ? 'VERLETZT' : 'ok';
      console.log(
        `      #${z.id.padEnd(14)} ${String(z.clientH).padStart(4)}/${String(z.scrollH).padStart(4)}  ${zMarke}${z.scrollbarErlaubt ? ' (overflow erlaubt Scrollen)' : ''}`
      );
    }
  }
  if (verletzt.length) {
    console.error(`\nFEHLER: ${verletzt.length} Messung(en) ueber dem G2-Budget. Kuerzen, nicht scrollen lassen.`);
  } else {
    console.log('\nok: Leiste und Zonen scrollen im unterstuetzten Bereich nicht.');
  }
}

process.exit(verletzt.length ? 1 : 0);
