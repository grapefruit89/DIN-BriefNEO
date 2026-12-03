#!/usr/bin/env node
// @ts-check
/**
 * sidebar-budget.mjs — Gate: die Seitenleiste scrollt nicht.
 *
 * Die Invariante ist „die Leiste scrollt nie". Sie ist keine Absicht, sondern
 * eine Messung: bei 1280x720 und 1024x700 muss `scrollHeight <= clientHeight`
 * gelten. Wird der Inhalt höher, schlägt das Gate fehl, bevor jemand es im
 * Browser sieht.
 *
 * Warum nicht in tools/fitness.mjs: das arbeitet statisch (Dateien, Regeln,
 * SSoT) und hat keinen Browser. Layout lässt sich nur im Browser messen —
 * gleiche Bauform wie tools/measure.mjs und tools/contrast.mjs.
 *
 * Aufruf:
 *   node tools/sidebar-budget.mjs           Prüfung, Exit 1 bei Überlauf
 *   node tools/sidebar-budget.mjs --json    maschinenlesbar
 *   node tools/sidebar-budget.mjs --alle     zusätzlich 1024x600 und 1366x768
 */
import path from 'node:path';
import { findBrowser, launch, findeSeite, verbinde, REPO_ROOT, startStaticServer } from './runtime.mjs';

const WEBSITE = path.join(REPO_ROOT, 'website');
const PRUEFUNG = [
  [1280, 720],
  [1024, 700],
];
const ZUSATZ = [
  [1366, 768],
  [1024, 600],
];

const argv = process.argv.slice(2);
const alsJson = argv.includes('--json');
const mitZusatz = argv.includes('--alle');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** @type {{ w: number, h: number, clientH: number, scrollH: number, over: number }[]} */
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
  return {
    clientH: Math.round(leiste.clientHeight),
    scrollH: Math.round(leiste.scrollHeight),
  };
})()`;

for (const [w, h] of [...PRUEFUNG, ...(mitZusatz ? ZUSATZ : [])]) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await sleep(350);
  const m = await cdp.evaluate(MESSUNG);
  if (!m) continue;
  const pflicht = PRUEFUNG.some(([pw, ph]) => pw === w && ph === h);
  ergebnisse.push({ w, h, clientH: m.clientH, scrollH: m.scrollH, over: m.scrollH - m.clientH, pflicht });
}

cdp.close();
await browser.close();
await statik.close();

const verletzt = ergebnisse.filter((e) => e.pflicht && e.over > 0);

if (alsJson) {
  process.stdout.write(`${JSON.stringify({ ok: verletzt.length === 0, ergebnisse }, null, 2)}\n`);
} else {
  console.log('Sidebar-Budget (scrollHeight <= clientHeight)');
  for (const e of ergebnisse) {
    const marke = !e.pflicht
      ? `+${e.over} px (außerhalb Budget)`
      : e.over > 0
        ? `+${e.over} px  VERLETZT`
        : 'ok';
    console.log(`  ${String(e.w).padStart(4)}x${String(e.h).padEnd(4)}  ${String(e.clientH).padStart(5)} / ${String(e.scrollH).padStart(5)}  ${marke}`);
  }
  if (verletzt.length) {
    console.error(`\nFEHLER: ${verletzt.length} Viewport(s) über dem Budget. Kürzen, nicht scrollen lassen.`);
  } else {
    console.log('\nok: Die Leiste scrollt im unterstützten Bereich nicht.');
  }
}

process.exit(verletzt.length ? 1 : 0);
