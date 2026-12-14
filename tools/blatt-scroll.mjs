#!/usr/bin/env node
// @ts-check
/**
 * blatt-scroll.mjs — Gate für G1 und G7 (Nutzer-Gesetze, AGENTS.md §0).
 *
 * G1: Das Blatt ist 900 px breit — immer. Kein Einpassen, kein Skalieren,
 *     nicht abhängig von der Seitenzahl.
 * G7: Gescrollt wird nur bei einem mehrseitigen Blatt oder wenn der Nutzer
 *     selbst vergrößert (Mausrad, Strg+Plus, Debug-Regler). Ein einseitiges
 *     Blatt bei Standardgröße darf nicht scrollen.
 *
 * Warum im Browser: Beides ist Layout, keine Regel. Statisch prüfbar ist nur
 * die Zahl 900; ob gescrollt wird, entscheidet `scrollHeight`. Gleiche Bauform
 * wie tools/seitenleisten-budget.mjs.
 *
 * Aufruf:
 *   node tools/blatt-scroll.mjs           Prüfung, Exit 1 bei Verletzung
 *   node tools/blatt-scroll.mjs --json    maschinenlesbar
 */
import path from 'node:path';
import { findBrowser, findeSeite, launch, REPO_ROOT, startStaticServer, verbinde } from './runtime.mjs';

const WEBSITE = path.join(REPO_ROOT, 'website');
const alsJson = process.argv.slice(2).includes('--json');
/** Muss hoch genug sein, dass ein 1273-px-Blatt hineinpasst (900 px * 297/210). */
const FENSTER = [1600, 1300];
const ERWARTETE_BREITE = 900;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const fehlt = () => {
  if (alsJson) process.stdout.write(`${JSON.stringify({ ok: true, skipped: true })}\n`);
  else console.log('SKIP: kein Browser gefunden — Blatt-Scroll-Gate nicht gemessen.');
  process.exit(0);
};

if (!findBrowser()) fehlt();

const statik = await startStaticServer(WEBSITE);
let browser;
try {
  browser = await launch({ headless: true, url: 'about:blank', profilPrefix: 'din-blatt-' });
} catch {
  await statik.close();
  fehlt();
}

const ziel = await findeSeite(browser.cdpPort);
if (!ziel?.webSocketDebuggerUrl) {
  await browser.close();
  await statik.close();
  fehlt();
}

const cdp = await verbinde(ziel.webSocketDebuggerUrl);
await cdp.send('Page.enable');
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
await cdp.send('Emulation.setDeviceMetricsOverride', {
  width: FENSTER[0],
  height: FENSTER[1],
  deviceScaleFactor: 1,
  mobile: false,
});
await cdp.send('Page.navigate', { url: `http://127.0.0.1:${statik.port}/index.html?gate=${Date.now()}` });
await sleep(2800);

const MESSUNG = `(() => {
  const vp = document.getElementById('viewport');
  const b = document.querySelector('din-blatt');
  if (!vp || !b) return null;
  return {
    breite: Math.round(b.getBoundingClientRect().width),
    links: Math.round(b.getBoundingClientRect().left * 10) / 10,
    clientH: Math.round(vp.clientHeight),
    scrollH: Math.round(vp.scrollHeight),
    scrollt: vp.scrollHeight > vp.clientHeight + 1,
  };
})()`;

/** @type {{ schritt: string, breite: number, links: number, scrollt: boolean, soll: boolean, ok: boolean }[]} */
const schritte = [];

const warteAufMessung = async (sollScrollen, timeout = 12000) => {
  const frist = Date.now() + timeout;
  while (Date.now() < frist) {
    const m = await cdp.evaluate(MESSUNG);
    if (m && m.breite === ERWARTETE_BREITE && m.scrollt === sollScrollen) return;
    await sleep(100);
  }
};

const pruefe = async (schritt, sollScrollen) => {
  const m = await cdp.evaluate(MESSUNG);
  const ok = Boolean(m) && m.breite === ERWARTETE_BREITE && m.scrollt === sollScrollen;
  schritte.push({ schritt, breite: m?.breite ?? 0, links: m?.links ?? 0, scrollt: m?.scrollt ?? false, soll: sollScrollen, ok });
};

await warteAufMessung(false, 12000);
await pruefe('eine Seite', false);

/* Mehrseitig: der Addon-Text liefert echte 3 Seiten (keine Attrappe). */
await cdp.evaluate(`(async () => {
  const mod = await import('/addons/testbrief/testbrief.js');
  const t = document.getElementById('text');
  t.replaceChildren(...mod.erstelleLangenDemoText());
  t.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`);
await warteAufMessung(true);
await pruefe('drei Seiten', true);

await cdp.evaluate(`(() => {
  const t = document.getElementById('text');
  t.replaceChildren();
  t.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`);
await warteAufMessung(false, 5000);
await pruefe('wieder eine Seite', false);

/* Bewusstes Vergroessern (Debug-Regler) darf Scrollen erlauben — G7. */
await cdp.evaluate(`(async () => {
  const m = await import('/js/ansicht.js');
  m.wendeBlattBreite(1200);
  return true;
})()`);
let gezoomt = null;
const zoomFrist = Date.now() + 4000;
while (Date.now() < zoomFrist) {
  gezoomt = await cdp.evaluate(MESSUNG);
  if (gezoomt && gezoomt.breite === 1200 && gezoomt.scrollt === true) break;
  await sleep(100);
}
schritte.push({
  schritt: 'gezoomt (1200 px)',
  breite: gezoomt?.breite ?? 0,
  links: gezoomt?.links ?? 0,
  scrollt: gezoomt?.scrollt ?? false,
  soll: true,
  ok: Boolean(gezoomt) && gezoomt.breite === 1200 && gezoomt.scrollt === true,
});

cdp.close();
await browser.close();
await statik.close();

const verletzt = schritte.filter((s) => !s.ok);

/* Kein seitlicher Shift (Nutzerbefund 2026-12-10): Scrollbar-Gutter reserviert
   symmetrisch, damit das zentrierte Blatt beim Wechsel 1 <-> 3 Seiten an
   derselben x-Position bleibt. Der Zoom-Schritt hat eine andere Blattbreite
   und bleibt deshalb aussen vor. */
const seitenLinks = schritte.filter((s) => s.schritt !== 'gezoomt (1200 px)').map((s) => s.links);
const seitenStabil = new Set(seitenLinks).size === 1;

if (alsJson) {
  process.stdout.write(`${JSON.stringify({ ok: verletzt.length === 0 && seitenStabil, fenster: FENSTER, seitenLinks, schritte }, null, 2)}\n`);
} else {
  console.log(`Blatt-Gate G1/G7 (${FENSTER[0]}x${FENSTER[1]}, Blatt ${ERWARTETE_BREITE} px)`);
  for (const s of schritte) {
    const marke = s.ok ? 'ok' : 'VERLETZT';
    console.log(
      `  ${s.schritt.padEnd(20)} ${String(s.breite).padStart(4)} px  scrollt: ${s.scrollt ? 'ja ' : 'nein'}  (soll: ${s.soll ? 'ja ' : 'nein'})  ${marke}`
    );
  }
  if (verletzt.length) {
    console.error('\nFEHLER: G1 (Blatt 900 px) oder G7 (Scrollen nur mehrseitig/gezoomt) verletzt.');
  }
  if (!seitenStabil) {
    console.error(`FEHLER: Blatt springt seitlich (left: ${seitenLinks.join(' / ')} px) — Scrollbar-Gutter fehlt.`);
  }
  if (!verletzt.length && seitenStabil) {
    console.log('\nok: Blatt 900 px in jedem Zustand; linker Rand stabil; Scrollen nur mehrseitig oder bewusst gezoomt.');
  }
}

process.exit(verletzt.length || !seitenStabil ? 1 : 0);
