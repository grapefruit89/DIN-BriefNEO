#!/usr/bin/env node
// @ts-check
/**
 * sidebar-xray.mjs — CDP-Diagnose und Gate fuer die Seitenleiste.
 *
 * Misst die berechnete Sidebar über Headless-Chromium (
 * `tools/runtime.mjs`): Geometrie, sichtbare Elemente, Ueberlappungen und
 * Ueberlauf. Zustandsmatrix:
 *  - Viewports: 1280x720, 1024x700 (G2/Pflicht) und 1024x600 (kompakt)
 *  - Modus: Brief | Einstellungen (B64)
 *  - Theme: light | dark (`data-theme`)
 *  - Status: Gespeichert | Speichern… | Fehler beim Speichern!
 *  - Interaktion: `:focus-visible` und `:hover` auf #btn-reset und den
 *    benachbarten Aktions-Buttons (#btn-print, #btn-export-dinletter,
 *    #btn-export-md)
 *
 * Aufruf:
 *   node tools/sidebar-xray.mjs         kompakte Zusammenfassung, Exit 1 bei Befund
 *   node tools/sidebar-xray.mjs --json  vollstaendiger Report (maschinenlesbar)
 */
import path from 'node:path';
import { findBrowser, launch, findeSeite, verbinde, REPO_ROOT, startStaticServer } from './runtime.mjs';

const WEBSITE = path.join(REPO_ROOT, 'website');
const VIEWPORTS = [
  { w: 1280, h: 720, klasse: 'Pflicht (G2)' },
  { w: 1024, h: 700, klasse: 'Pflicht (G2)' },
  { w: 1024, h: 600, klasse: 'kompakt' },
];
const MODI = ['brief', 'einstellungen'];
const THEMES = ['light', 'dark'];
const STATUSSE = [
  { key: 'saved', label: 'Gespeichert' },
  { key: 'dirty', label: 'Speichern…' },
  { key: 'error', label: 'Fehler beim Speichern!' },
];
const INTERAKTIONS_ZIELE = ['#btn-reset', '#btn-print', '#btn-export-dinletter', '#btn-export-md'];
const PSEUDOS = ['focus-visible', 'hover'];

const argv = process.argv.slice(2);
const alsJson = argv.includes('--json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * In-Page-Snapshot. Liefert die vier Pflichtfelder `ansicht`, `leiste`,
 * `ausserhalb`, `ueberlappungen`; `elemente` nur auf Wunsch (Basiszustand).
 * @param {boolean} mitElementen
 */
const snapshotAusdruck = (mitElementen) => `(() => {
  const root = document.getElementById('seitenleiste');
  if (!root) return JSON.stringify({ fehler: 'seitenleiste fehlt' });
  const rect = (el) => {
    const r = el.getBoundingClientRect();
    return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), r: +r.right.toFixed(1), b: +r.bottom.toFixed(1) };
  };
  const css = (el) => {
    const s = getComputedStyle(el);
    return { display: s.display, position: s.position, overflow: s.overflow, overflowX: s.overflowX, overflowY: s.overflowY, zIndex: s.zIndex, flex: s.flexDirection, gap: s.gap, margin: s.margin, padding: s.padding, border: s.border, color: s.color, background: s.backgroundColor, opacity: s.opacity, pointerEvents: s.pointerEvents, transform: s.transform, translate: s.translate };
  };
  const name = (el) => el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.classList.length ? '.' + [...el.classList].join('.') : '');
  const beschreibe = (el) => ({
    el: name(el),
    tag: el.tagName.toLowerCase(),
    id: el.id || null,
    cls: [...el.classList],
    text: (el.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 80),
    rect: rect(el),
    style: css(el),
    attrs: Object.fromEntries([...el.attributes]
      .filter((a) => /^(data-|command|popover|title|hidden)/.test(a.name))
      .map((a) => [a.name, a.value]))
  });
  const rr = root.getBoundingClientRect();
  /* Sichtbarer Ausschnitt: innere Scroll-/Clip-Container schneiden ihre Kinder,
     die Wurzel selbst schneidet bewusst nicht (sonst liefe ein Austritt aus der
     Leiste unbemerkt durch). */
  const sichtRekt = (el) => {
    const r = el.getBoundingClientRect();
    let left = r.left, top = r.top, right = r.right, bottom = r.bottom;
    for (let p = el.parentElement; p && p !== root; p = p.parentElement) {
      const s = getComputedStyle(p);
      const schneidetX = s.overflowX === 'hidden' || s.overflowX === 'auto' || s.overflowX === 'scroll' || s.overflowX === 'clip';
      const schneidetY = s.overflowY === 'hidden' || s.overflowY === 'auto' || s.overflowY === 'scroll' || s.overflowY === 'clip';
      if (!schneidetX && !schneidetY) continue;
      const pr = p.getBoundingClientRect();
      if (schneidetX) { left = Math.max(left, pr.left); right = Math.min(right, pr.right); }
      if (schneidetY) { top = Math.max(top, pr.top); bottom = Math.min(bottom, pr.bottom); }
    }
    return { left, top, right, bottom, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
  };
  const sichtbar = [];
  for (const el of root.querySelectorAll('*')) {
    if (el.namespaceURI !== 'http://www.w3.org/1999/xhtml') continue;
    if (el.closest('.sr-only')) continue;
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') continue;
    const r = sichtRekt(el);
    if (r.width > 0 && r.height > 0) sichtbar.push({ el, r });
  }
  const elemente = sichtbar.map((x) => x.el);
  const ausserhalb = sichtbar.filter(({ r }) => {
    return r.left < rr.left - 1 || r.right > rr.right + 1 || r.top < rr.top - 1 || r.bottom > rr.bottom + 1;
  }).map(({ el }) => beschreibe(el));
  const ueberlappungen = [];
  for (let i = 0; i < sichtbar.length; i++) {
    for (let j = i + 1; j < sichtbar.length; j++) {
      const a = sichtbar[i], b = sichtbar[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 1 && h > 1) ueberlappungen.push({ a: name(a.el), b: name(b.el), w: +w.toFixed(1), h: +h.toFixed(1) });
    }
  }
  const modus = document.querySelector('input[name="ansicht-modus"]:checked')?.value || null;
  const statusEl = document.getElementById('save-status');
  const ansicht = {
    viewport: [innerWidth, innerHeight],
    dpr: devicePixelRatio,
    theme: document.documentElement.getAttribute('data-theme'),
    modus,
    form: document.querySelector('input[name="layout-form"]:checked')?.value || null,
    status: statusEl ? { state: statusEl.dataset.state || null, text: statusEl.textContent || '' } : null,
    aktiv: document.activeElement?.id || document.activeElement?.tagName || null
  };
  const leiste = {
    ...beschreibe(root),
    clientH: root.clientHeight,
    clientW: root.clientWidth,
    scrollH: root.scrollHeight,
    scrollW: root.scrollWidth,
    over: root.scrollHeight - root.clientHeight,
    overW: root.scrollWidth - root.clientWidth,
    scrollTop: root.scrollTop,
    scrollLeft: root.scrollLeft,
    stylesheets: [...document.styleSheets].map((s) => s.href).filter(Boolean)
  };
  const daten = { ansicht, leiste, ausserhalb, ueberlappungen };
  if (${mitElementen}) daten.elemente = elemente.map(beschreibe);
  return JSON.stringify(daten);
})()`;

const browserFehlt = () => {
  if (alsJson) process.stdout.write(`${JSON.stringify({ ok: true, skipped: true })}\n`);
  else console.log('SKIP: kein Browser gefunden — Sidebar-X-Ray nicht gemessen.');
  process.exit(0);
};

if (!findBrowser()) browserFehlt();

const statik = await startStaticServer(WEBSITE);
let browser;
try {
  browser = await launch({ headless: true, url: 'about:blank', profilPrefix: 'din-sidebar-xray-' });
} catch {
  await statik.close();
  browserFehlt();
}

try {
  const ziel = await findeSeite(browser.cdpPort);
  const cdp = await verbinde(ziel.webSocketDebuggerUrl);
  await cdp.send('Page.enable');
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${statik.port}/index.html?xray=${Date.now()}` });
  await sleep(2500);

  const dokument = await cdp.send('DOM.getDocument', { depth: 1 });
  const wurzelNodeId = dokument?.result?.root?.nodeId;
  /** @type {Record<string, number>} */
  const knotenIds = {};
  for (const selektor of INTERAKTIONS_ZIELE) {
    const treffer = await cdp.send('DOM.querySelector', { nodeId: wurzelNodeId, selector: selektor });
    knotenIds[selektor] = treffer?.result?.nodeId || 0;
  }

  /** @type {any[]} */
  const ergebnisse = [];
  for (const vp of VIEWPORTS) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 1, mobile: false });
    for (const modus of MODI) {
      for (const theme of THEMES) {
        for (const status of STATUSSE) {
          await cdp.evaluate(`(() => {
            document.documentElement.setAttribute('data-theme', ${JSON.stringify(theme)});
            const modusRadio = document.querySelector('input[name="ansicht-modus"][value=${JSON.stringify(modus)}]');
            if (modusRadio) {
              modusRadio.checked = true;
              modusRadio.dispatchEvent(new Event('change', { bubbles: true }));
            }
            const st = document.getElementById('save-status');
            if (st) {
              st.dataset.state = ${JSON.stringify(status.key)};
              st.textContent = ${JSON.stringify(status.label)};
              st.title = ${JSON.stringify(status.label)};
            }
          })()`);
          await sleep(60);

          const basisRoh = await cdp.evaluate(snapshotAusdruck(true));
          if (!basisRoh || basisRoh.includes('"fehler"')) throw new Error('Sidebar-Snapshot fehlgeschlagen.');
          const basis = JSON.parse(basisRoh);
          ergebnisse.push({
            viewport: vp,
            modus,
            theme,
            status: status.key,
            statusText: status.label,
            interaktion: null,
            ok: basis.leiste.scrollH <= basis.leiste.clientH && basis.ausserhalb.length === 0 && basis.ueberlappungen.length === 0,
            ansicht: basis.ansicht,
            leiste: basis.leiste,
            ausserhalb: basis.ausserhalb,
            ueberlappungen: basis.ueberlappungen,
            elemente: basis.elemente,
          });

          for (const selektor of INTERAKTIONS_ZIELE) {
            const nodeId = knotenIds[selektor] || 0;
            if (!nodeId) continue;
            for (const pseudo of PSEUDOS) {
              await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [pseudo] });
              const roh = await cdp.evaluate(snapshotAusdruck(false));
              await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
              if (!roh || roh.includes('"fehler"')) throw new Error('Sidebar-Snapshot fehlgeschlagen.');
              const daten = JSON.parse(roh);
              ergebnisse.push({
                viewport: vp,
                modus,
                theme,
                status: status.key,
                statusText: status.label,
                interaktion: { ziel: selektor, pseudo },
                ok: daten.leiste.scrollH <= daten.leiste.clientH && daten.ausserhalb.length === 0 && daten.ueberlappungen.length === 0,
                ansicht: daten.ansicht,
                leiste: daten.leiste,
                ausserhalb: daten.ausserhalb,
                ueberlappungen: daten.ueberlappungen,
              });
            }
          }
        }
      }
    }
  }

  cdp.close();

  const verletzt = ergebnisse.filter((e) => !e.ok);
  const report = {
    ok: verletzt.length === 0,
    matrix: {
      viewports: VIEWPORTS,
      modi: MODI,
      themes: THEMES,
      status: STATUSSE,
      interaktionsZiele: INTERAKTIONS_ZIELE,
      pseudos: PSEUDOS,
    },
    zusammenfassung: {
      faelle: ergebnisse.length,
      verletzt: verletzt.length,
      scrollUeberlauf: ergebnisse.filter((e) => e.leiste.scrollH > e.leiste.clientH).length,
      ausserhalb: ergebnisse.filter((e) => e.ausserhalb.length > 0).length,
      ueberlappungen: ergebnisse.filter((e) => e.ueberlappungen.length > 0).length,
    },
    ergebnisse,
  };

  if (alsJson) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    console.log('Sidebar-X-Ray');
    console.log(`  Faelle: ${report.zusammenfassung.faelle} · Verletzt: ${report.zusammenfassung.verletzt}`);
    for (const e of verletzt.slice(0, 40)) {
      const teile = [];
      if (e.leiste.scrollH > e.leiste.clientH) teile.push(`scroll ${e.leiste.scrollH}/${e.leiste.clientH}`);
      if (e.ausserhalb.length) teile.push(`ausserhalb=${e.ausserhalb.map((/** @type {any} */ x) => x.el).join(',')}`);
      if (e.ueberlappungen.length) teile.push(`ueberlappung=${e.ueberlappungen.map((/** @type {any} */ x) => `${x.a}x${x.b}`).join(',')}`);
      const interaktion = e.interaktion ? ` ${e.interaktion.pseudo}@${e.interaktion.ziel}` : '';
      console.log(`  ✗ ${e.viewport.w}x${e.viewport.h} ${e.modus} ${e.theme} ${e.status}${interaktion}: ${teile.join(' · ')}`);
    }
    if (verletzt.length > 40) console.log(`  … und ${verletzt.length - 40} weitere`);
    if (verletzt.length === 0) {
      console.log('  ok: 0 Ueberlappungen, 0 herausragende Elemente, scrollH <= clientHeight in allen Zustaenden.');
    }
  }
  await browser.close();
  await statik.close();
  process.exit(verletzt.length ? 1 : 0);
} catch (fehler) {
  await browser?.close();
  await statik.close();
  console.error(`✗ Sidebar-X-Ray fehlgeschlagen: ${fehler instanceof Error ? fehler.message : String(fehler)}`);
  process.exit(1);
}
