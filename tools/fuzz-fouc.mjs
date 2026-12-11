#!/usr/bin/env node
// @ts-check
/**
 * tools/fuzz-fouc.mjs — Zero-FOUC- & Kombinations-Fuzzer (headless Chromium/CDP).
 *
 * Zwei Phasen:
 *   1. Kaltstart-Matrix: alle Kombinationen der gespeicherten UI-Zustaende
 *      (Form A/B, Nacht/Hell, Fokus, Brieffenster, Debug, Geschaeftsangaben,
 *      Anlagen) mit CPU-Throttling und kuenstlicher CSS-/Addon-Verzoegerung.
 *   2. Wildes Button-Fuzzing: Toggles, Formulare, Testbrief, Langer Text,
 *      Reset und Briefmarken-Klick in zufaelligen und gegenlaeufigen Folgen.
 *
 * In jedem Animationsframe (rAF) und bei jeder Mutation prueft eine Sonde:
 *   - sichtbare Panels/Overlays ohne geladenes CSS oder mit falschen Maßen,
 *   - Breite/Hoehe von Blatt, Anschriftfeld, Infoblock, Kern, Fenster, Marke,
 *   - Deckungsgleichheit von Sichtfenster und Anschriftfeld,
 *   - Ghost-Platzhalter im Testbrief/Umschlag,
 *   - unzulaessige Geometriespruenge ohne laufende CSS-Transition.
 *
 * Aufruf:
 *   node tools/fuzz-fouc.mjs [--max-combos=N] [--actions=N] [--cpu=4]
 *                            [--css-delay=120] [--settle=900] [--json]
 *                            [--allow-missing-browser]
 */

import { existsSync } from 'node:fs';
import {
  browserInfo,
  findBrowser,
  findeSeite,
  launch,
  startStaticServer,
  verbinde,
} from './runtime.mjs';

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const wert = (name, fallback) => {
  const treffer = argv.find((a) => a.startsWith(`${name}=`));
  return treffer ? treffer.slice(name.length + 1) : fallback;
};

const alsJson = flag('--json');
const fehlenderBrowserOk = flag('--allow-missing-browser');
const maxCombos = Number(wert('--max-combos', '0')) || 0;
const maxAktionen = Number(wert('--actions', '60')) || 60;
const cpuRate = Number(wert('--cpu', '4')) || 4;
const cssDelay = Number(wert('--css-delay', '120')) || 0;
const settleMs = Number(wert('--settle', '900')) || 900;

const tty = Boolean(process.stdout.isTTY);
const farbe = {
  gruen: (s) => (tty ? `\x1b[32m${s}\x1b[0m` : s),
  rot: (s) => (tty ? `\x1b[31m${s}\x1b[0m` : s),
  gelb: (s) => (tty ? `\x1b[33m${s}\x1b[0m` : s),
  grau: (s) => (tty ? `\x1b[90m${s}\x1b[0m` : s),
  fett: (s) => (tty ? `\x1b[1m${s}\x1b[0m` : s),
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* -------------------------------------------------------------------------
 * Sonde (laeuft in der Seite, vor jedem Dokumentstart)
 * ------------------------------------------------------------------------- */

const SONDE = `
(() => {
  if (window.__foucProbe) return;
  const V = window.__foucProbe = {
    violations: [],
    frames: 0,
    mutations: 0,
    done: false,
    started: performance.now()
  };
  const seen = new Set();
  const jetzt = () => Math.round(performance.now());
  const melde = (kind, target, detail) => {
    const key = kind + '|' + target + '|' + detail;
    if (seen.has(key)) return;
    seen.add(key);
    if (V.violations.length < 80) V.violations.push({ t: jetzt(), kind, target, detail });
  };
  const sichtbar = (el) => {
    if (!el) return false;
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.01) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0.5 && r.height > 0.5;
  };
  const mm = () => {
    const b = document.querySelector('din-blatt');
    const r = b ? b.getBoundingClientRect() : null;
    return r && r.width > 0 ? r.width / 210 : 0;
  };
  const cssDa = (id) => {
    const l = document.getElementById(id);
    return !!(l && l.sheet);
  };
  const last = new Map();
  let loadedAt = 0;
  window.addEventListener('load', () => { loadedAt = performance.now(); }, { once: true });

  const pruefe = () => {
    V.frames++;
    const k = mm();
    const blatt = document.querySelector('din-blatt');
    const br = blatt ? blatt.getBoundingClientRect() : null;

    if (blatt && br && sichtbar(blatt) && Math.abs(br.width - 900) > 1) {
      melde('fouc', 'din-blatt', 'Breite ' + br.width.toFixed(1) + ' statt 900');
    }

    const feld = document.getElementById('anschriftfeld');
    const fr = feld ? feld.getBoundingClientRect() : null;
    if (feld && fr && sichtbar(feld) && k > 0) {
      if (Math.abs(fr.width - 85 * k) > 2 || Math.abs(fr.height - 45 * k) > 2) {
        melde('fouc', 'anschriftfeld', fr.width.toFixed(1) + 'x' + fr.height.toFixed(1));
      }
    }

    const kern = document.getElementById('kern');
    if (kern && sichtbar(kern) && br) {
      const kr = kern.getBoundingClientRect();
      if (Math.abs(kr.width - br.width) > 2) melde('fouc', 'kern', 'Breite ' + kr.width.toFixed(1));
    }

    const info = document.getElementById('infoblock');
    if (info && sichtbar(info) && k > 0) {
      const soll = Number(info.dataset.w || 65) * k;
      const ir = info.getBoundingClientRect();
      if (Math.abs(ir.width - soll) > 2) melde('fouc', 'infoblock', ir.width.toFixed(1) + ' statt ' + soll.toFixed(1));
    }

    const ov = document.getElementById('addon-brieffenster-overlay');
    if (ov && !ov.hidden) {
      if (!cssDa('addon-brieffenster-css')) melde('fouc', 'brieffenster', 'sichtbar vor CSS');
      if (k > 0 && br) {
        const or = ov.getBoundingClientRect();
        if (Math.abs(or.width - 220 * k) > 2 || Math.abs(or.height - 110 * k) > 2) {
          melde('fouc', 'brieffenster-groesse', or.width.toFixed(1) + 'x' + or.height.toFixed(1));
        }
        if (Math.abs(or.left - br.left + 5 * k) > 1.5) {
          melde('geometrie', 'brieffenster-links', (or.left - br.left).toFixed(1));
        }
        const form = ov.dataset.form === 'form-a' ? 'form-a' : 'form-b';
        /* Waehrend der 280-ms-Formtransition sind Zwischenwerte gewollt;
           geprueft wird der Endzustand. Der Fenster-/Feld-Versatz wird
           dagegen in jedem Frame geprueft (weiter unten). */
        const animiert = !!(
          (ov.getAnimations && ov.getAnimations().length > 0) ||
          (blatt && blatt.getAnimations && blatt.getAnimations().length > 0) ||
          (feld && feld.getAnimations && feld.getAnimations().length > 0)
        );
        if (!animiert) {
          const sollOben = (form === 'form-a' ? -23 : -5) * k;
          if (Math.abs(or.top - br.top - sollOben) > 1.5) {
            melde('geometrie', 'brieffenster-oben', (or.top - br.top).toFixed(1));
          }
          const sollHoehe = (form === 'form-a' ? 87 : 105) * k;
          if (Math.abs(br.height - sollHoehe) > 1.5) {
            melde('geometrie', 'blatt-hoehe', br.height.toFixed(1));
          }
          if (Math.abs(or.bottom - br.bottom) > 1.5) {
            melde('geometrie', 'umschlag-unten', (or.bottom - br.bottom).toFixed(1));
          }
        }
        const fen = ov.querySelector('.brieffenster-fenster');
        if (fen) {
          const wr = fen.getBoundingClientRect();
          if (Math.abs(wr.width - 90 * k) > 1.5 || Math.abs(wr.height - 45 * k) > 1.5) {
            melde('fouc', 'sichtfenster-groesse', wr.width.toFixed(1) + 'x' + wr.height.toFixed(1));
          }
          if (fr && (Math.abs(wr.top - fr.top) > 1.5 || wr.left > fr.left + 1)) {
            melde('geometrie', 'fenster-anschrift', 'dTop=' + (wr.top - fr.top).toFixed(1) + ' dLeft=' + (wr.left - fr.left).toFixed(1));
          }
        }
        const stempel = ov.querySelector('.brieffenster-stempel');
        if (stempel && cssDa('addon-brieffenster-css')) {
          const sr = stempel.getBoundingClientRect();
          if (sr.width < 100) melde('fouc', 'stempel', 'Breite ' + sr.width.toFixed(1));
        }
        const marke = ov.querySelector('.brieffenster-marke');
        if (marke) {
          const mr = marke.getBoundingClientRect();
          if (Math.abs(mr.width - 40 * k) > 2 || Math.abs(mr.height - 30 * k) > 2) {
            melde('fouc', 'marke-groesse', mr.width.toFixed(1) + 'x' + mr.height.toFixed(1));
          }
          if (marke.querySelector('mask')) melde('fouc', 'marke-maske', '<mask> vorhanden');
          if (marke.querySelectorAll('.brieffenster-perf circle').length < 20) {
            melde('fouc', 'marke-perforation', 'zu wenige Randkreise');
          }
          if (!marke.querySelector('rect, circle, path')) melde('fouc', 'marke-motiv', 'kein Motiv');
        }
      }
    }

    const dbg = document.getElementById('debug-panel');
    if (dbg) {
      const s = getComputedStyle(dbg);
      if (s.display !== 'none') {
        if (dbg.getAttribute('data-debug-bereit') !== 'true') {
          melde('fouc', 'debug-panel', 'sichtbar vor data-debug-bereit');
        }
        if (dbg.getBoundingClientRect().width < 200 || s.position !== 'fixed') {
          melde('fouc', 'debug-panel', 'unstyled');
        }
      }
    }

    if (blatt && blatt.getAttribute('data-fokus') && !cssDa('addon-fokusmodus-css')) {
      melde('fouc', 'fokusmodus', 'data-fokus vor CSS');
    }

    for (const el of document.querySelectorAll('dialog[open], [popover]:popover-open')) {
      const r = el.getBoundingClientRect();
      if (r.width < 120 || r.height < 60) {
        melde('fouc', 'dialog/popover', el.tagName + ' ' + r.width.toFixed(1) + 'x' + r.height.toFixed(1));
      }
    }

    for (const el of document.querySelectorAll('.folgekopf-screen')) {
      if (sichtbar(el) && br && k > 0) {
        const wr = el.getBoundingClientRect();
        /* Der Folgekopf spannt den Textbereich (210 - 25 - 20 = 165 mm),
           nicht das ganze Blatt. */
        if (Math.abs(wr.width - 165 * k) > 2) {
          melde('fouc', 'folgekopf', 'Breite ' + wr.width.toFixed(1));
          break;
        }
      }
    }

    const tbrief = document.documentElement.getAttribute('data-testbrief') === 'true';
    const ovAktiv = !!(ov && !ov.hidden);
    if (tbrief || ovAktiv) {
      for (const id of ['empfaenger-firma', 'absender-tel', 'absender-mail']) {
        const el = document.getElementById(id);
        if (!el || el.value !== '') continue;
        const ps = getComputedStyle(el, '::placeholder');
        if (ps.color !== 'rgba(0, 0, 0, 0)' || ps.opacity !== '0') {
          melde('ghost', id, ps.color + ' / ' + ps.opacity);
        }
      }
    }

    if (loadedAt && performance.now() - loadedAt > 300 && br) {
      /* Relative Lage zum Blatt messen: Seitenumbruch verschiebt das ganze
         Blatt (safe center) und ist kein FOUC. Nur die Blattbreite ist absolut
         unveraenderlich (G1); die Fenster-/Anschrift-Lage wird relativ zum
         Blatt und zueinander geprueft. */
      const animiert = !!(
        (ov && ov.getAnimations && ov.getAnimations().length > 0) ||
        (feld && feld.getAnimations && feld.getAnimations().length > 0)
      );
      const ziele = [
        ['blatt', blatt],
        ['anschrift', feld],
        ['overlay', ov],
        ['fenster', ov ? ov.querySelector('.brieffenster-fenster') : null]
      ];
      for (const [name, el] of ziele) {
        if (!el) continue;
        const r = el.getBoundingClientRect();
        const rel = { l: r.left - br.left, t: r.top - br.top, w: r.width, h: r.height };
        const prev = last.get(name);
        const sicht = sichtbar(el);
        if (prev && prev.s && sicht && !animiert) {
          const d =
            name === 'blatt'
              ? Math.abs(rel.w - prev.w)
              : Math.max(
                  Math.abs(rel.l - prev.l),
                  Math.abs(rel.t - prev.t),
                  Math.abs(rel.w - prev.w),
                  Math.abs(rel.h - prev.h)
                );
          if (d > 24) melde('sprung', name, 'd=' + Math.round(d));
        }
        last.set(name, { ...rel, s: sicht });
      }
    }

    if (V.frames < 4000) requestAnimationFrame(pruefe);
    else V.done = true;
  };

  requestAnimationFrame(pruefe);
  const observer = new MutationObserver(() => {
    V.mutations++;
    const ov = document.getElementById('addon-brieffenster-overlay');
    if (ov && !ov.hidden && !cssDa('addon-brieffenster-css')) {
      melde('fouc', 'brieffenster', 'Overlay sichtbar vor CSS (Mutation)');
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
`;

/* -------------------------------------------------------------------------
 * Basis-Zustaende
 * ------------------------------------------------------------------------- */

/** @type {Record<string, any>} */
const BASIS_SETTINGS = {
  theme: 'auto',
  layout: 'form-b',
  marks: true,
  pluginTestbrief: true,
  debugPanel: false,
  pluginGeschaeftsangaben: false,
  pluginGirocode: false,
  pluginBrieffenster: false,
  pluginFristenrechner: false,
  previewFont: 'default',
  nachtHelligkeit: 0.5,
  agentKanal: false,
  blattBreitePx: 900,
  zoomEinheit: 'px',
  formality: 'formal',
  randU: 20,
  fokusModus: 'aus',
  zenModus: false,
};

const BASIS_DRAFT = {
  'toggle-anlagen': false,
  'toggle-fuss': false,
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function kombinationen() {
  /** @type {Array<{layout:string,theme:string,fokus:boolean,fenster:boolean,debug:boolean,geschaeft:boolean,anlagen:boolean}>} */
  const liste = [];
  for (const layout of ['form-a', 'form-b']) {
    for (const theme of ['light', 'dark']) {
      for (const fokus of [false, true]) {
        for (const fenster of [false, true]) {
          for (const debug of [false, true]) {
            for (const geschaeft of [false, true]) {
              for (const anlagen of [false, true]) {
                liste.push({ layout, theme, fokus, fenster, debug, geschaeft, anlagen });
              }
            }
          }
        }
      }
    }
  }
  return liste;
}

/* -------------------------------------------------------------------------
 * Hauptlauf
 * ------------------------------------------------------------------------- */

async function main() {
  if (!findBrowser()) {
    const meldung = 'Kein Chromium gefunden (CHROME_BIN setzen oder Chromium installieren).';
    if (fehlenderBrowserOk) {
      console.log(farbe.grau(`SKIP: ${meldung}`));
      return 0;
    }
    console.error(farbe.rot(`FEHLER: ${meldung}`));
    return 1;
  }

  const statik = await startStaticServer();
  const browser = await launch({
    headless: true,
    args: ['--window-size=1440,1000'],
    profilPrefix: 'din-fuzz-fouc-',
  });
  /** @type {Awaited<ReturnType<typeof verbinde>> | null} */
  let cdp = null;
  /** @type {string | null} */
  let sondenId = null;

  const aufraeumen = async () => {
    if (cdp && sondenId) {
      await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: sondenId }).catch(() => {});
    }
    cdp?.close();
    await browser.close();
    await statik.close();
  };

  const befunde = [];
  const zustandsfehler = [];
  const start = Date.now();

  try {
    const seite = await findeSeite(browser.cdpPort);
    const version = (await browserInfo(browser.cdpPort))?.Browser || 'unbekannt';
    cdp = await verbinde(seite.webSocketDebuggerUrl, {
      onEvent(method, params) {
        if (method === 'Fetch.requestPaused') {
          const url = params.request?.url || '';
          const langsam = /\.css(\?|$)/.test(url) || url.includes('/addons/');
          const warte = langsam ? cssDelay : 0;
          setTimeout(() => {
            cdp?.send('Fetch.continueRequest', { requestId: params.requestId }).catch(() => {});
          }, warte);
        }
      },
    });
    const { send, evaluate } = cdp;

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Network.enable');
    await send('Network.setCacheDisabled', { cacheDisabled: true });
    await send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
    await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    const sondenAntwort = await send('Page.addScriptToEvaluateOnNewDocument', { source: SONDE });
    sondenId = sondenAntwort?.result?.identifier || null;

    const basis = `http://127.0.0.1:${statik.port}/website/index.html`;

    const warteAufLoad = async (timeout = 20000) => {
      const frist = Date.now() + timeout;
      while (Date.now() < frist) {
        const zustand = await evaluate('document.readyState').catch(() => '');
        if (zustand === 'complete') return true;
        await sleep(50);
      }
      return false;
    };

    const setzeZustand = async (settings, draft) => {
      await evaluate(`(() => {
        localStorage.setItem('din_settings', ${JSON.stringify(JSON.stringify(settings))});
        localStorage.setItem('din_draft_current', ${JSON.stringify(JSON.stringify(draft))});
        return true;
      })()`);
    };

    const leseBericht = async () =>
      JSON.parse(
        await evaluate(`JSON.stringify(window.__foucProbe ? {
          violations: window.__foucProbe.violations,
          frames: window.__foucProbe.frames,
          mutations: window.__foucProbe.mutations
        } : null)`),
      );

    const messeZustand = async () =>
      JSON.parse(
        await evaluate(`(() => {
          const ov = document.getElementById('addon-brieffenster-overlay');
          const dbg = document.getElementById('debug-panel');
          const blatt = document.querySelector('din-blatt');
          return JSON.stringify({
            layout: document.documentElement.dataset.layout,
            theme: document.documentElement.dataset.theme,
            fokus: blatt ? blatt.getAttribute('data-fokus') : null,
            fokusCss: !!document.getElementById('addon-fokusmodus-css'),
            fenster: !!ov,
            fensterSichtbar: !!ov && !ov.hidden,
            fensterCss: !!document.getElementById('addon-brieffenster-css'),
            debug: dbg ? getComputedStyle(dbg).display !== 'none' : false,
            debugReady: dbg ? dbg.getAttribute('data-debug-bereit') === 'true' : false,
            geschaeft: document.documentElement.getAttribute('data-plugin-geschaeftsangaben'),
            anlagen: document.documentElement.getAttribute('data-anlagen'),
            testbrief: document.documentElement.getAttribute('data-testbrief')
          });
        })()`),
      );

    await send('Page.navigate', { url: `${basis}?fuzz=warmup` });
    if (!(await warteAufLoad())) throw new Error('Warmup wurde nicht fertig geladen.');

    const alle = kombinationen();
    const auswahl = maxCombos > 0 ? alle.slice(0, maxCombos) : alle;

    if (!alsJson) {
      console.log(farbe.fett('▶ Zero-FOUC-Fuzzer'));
      console.log(
        farbe.grau(
          `  ${version} · CPU ${cpuRate}x · CSS/Addon-Delay ${cssDelay} ms · ${auswahl.length} Kaltstarts · ${maxAktionen} Aktionen`,
        ),
      );
      console.log('');
    }

    for (let i = 0; i < auswahl.length; i++) {
      const c = auswahl[i];
      const settings = {
        ...BASIS_SETTINGS,
        layout: c.layout,
        theme: c.theme,
        pluginBrieffenster: c.fenster,
        debugPanel: c.debug,
        pluginGeschaeftsangaben: c.geschaeft,
        fokusModus: c.fokus ? 'absatz' : 'aus',
        zenModus: c.fokus,
      };
      const draft = {
        ...BASIS_DRAFT,
        'toggle-anlagen': c.anlagen,
        'toggle-fuss': c.geschaeft,
      };
      await setzeZustand(settings, draft);
      await send('Page.navigate', {
        url: `${basis}?fuzz=${i}&fenster=${c.fenster ? 1 : 0}&fokus=${c.fokus ? 1 : 0}&debug=${c.debug ? 1 : 0}`,
      });
      if (!(await warteAufLoad())) {
        zustandsfehler.push(`${i}: Timeout beim Laden (${JSON.stringify(c)})`);
        continue;
      }
      await sleep(settleMs);
      /* Addon-CSS darf unter CPU-Throttling/Verzoegerung spaeter kommen:
         auf den erwarteten Endzustand warten, statt ihn nach fester Zeit
         zu erzwingen. Die Sonde laeuft derweil weiter. */
      let zustand = await messeZustand();
      const frist = Date.now() + 2500;
      while (Date.now() < frist) {
        const fertig = (!c.fenster || zustand.fensterSichtbar) && (!c.fokus || zustand.fokus);
        if (fertig) break;
        await sleep(100);
        zustand = await messeZustand();
      }
      const bericht = await leseBericht();
      if (!bericht) {
        zustandsfehler.push(`${i}: Sonde fehlt (${JSON.stringify(c)})`);
        continue;
      }
      for (const v of bericht.violations) befunde.push({ combo: i, c, ...v });

      const pruefe = (bedingung, text) => {
        if (!bedingung) zustandsfehler.push(`${i}: ${text} (${JSON.stringify(c)})`);
      };
      pruefe(zustand.layout === c.layout, `Layout ${zustand.layout} statt ${c.layout}`);
      pruefe(zustand.theme === c.theme, `Theme ${zustand.theme} statt ${c.theme}`);
      pruefe(c.fokus ? Boolean(zustand.fokus) : !zustand.fokus, `Fokus ${zustand.fokus}`);
      pruefe(c.fokus ? zustand.fokusCss : !zustand.fokusCss, `Fokus-CSS ${zustand.fokusCss}`);
      pruefe(c.fenster ? zustand.fenster && zustand.fensterSichtbar : !zustand.fenster, `Fenster ${zustand.fenster}/${zustand.fensterSichtbar}`);
      pruefe(c.fenster ? zustand.fensterCss : !zustand.fensterCss, `Fenster-CSS ${zustand.fensterCss}`);
      pruefe(c.debug ? zustand.debug && zustand.debugReady : !zustand.debug, `Debug ${zustand.debug}/${zustand.debugReady}`);
      pruefe(
        String(c.geschaeft) === zustand.geschaeft,
        `Geschaeftsangaben ${zustand.geschaeft}`,
      );
      pruefe(String(c.anlagen) === zustand.anlagen, `Anlagen ${zustand.anlagen}`);

      if (!alsJson && (i + 1) % 16 === 0) {
        console.log(farbe.grau(`  ${i + 1}/${auswahl.length} Kaltstarts geprueft`));
      }
    }

    /* --- Testbrief + Umschlag: Ghosttexte und Geometrie --- */
    for (const layout of ['form-a', 'form-b']) {
      const settings = {
        ...BASIS_SETTINGS,
        layout,
        theme: 'light',
        pluginBrieffenster: true,
        fokusModus: 'aus',
      };
      await setzeZustand(settings, BASIS_DRAFT);
      await send('Page.navigate', { url: `${basis}?fuzz=testbrief-${layout}` });
      if (!(await warteAufLoad())) {
        zustandsfehler.push(`testbrief-${layout}: Timeout`);
        continue;
      }
      await sleep(settleMs);
      await evaluate(`document.getElementById('btn-testbrief')?.click(); 'ok'`);
      await sleep(1200);
      const zustand = await messeZustand();
      if (!(zustand.fenster && zustand.fensterSichtbar)) {
        zustandsfehler.push(`testbrief-${layout}: Umschlag nicht sichtbar`);
      }
      const ghost = await evaluate(`(() => {
        const el = document.getElementById('empfaenger-firma');
        if (!el) return 'fehlt';
        const s = getComputedStyle(el, '::placeholder');
        return el.value === '' ? s.color + ' / ' + s.opacity : 'gefuellt';
      })()`);
      if (ghost !== 'gefuellt' && ghost !== 'rgba(0, 0, 0, 0) / 0') {
        zustandsfehler.push(`testbrief-${layout}: Ghost ${ghost}`);
      }
      const bericht = await leseBericht();
      if (bericht) for (const v of bericht.violations) befunde.push({ combo: `testbrief-${layout}`, ...v });

      /* Kaltstart mit gespeichertem Testbrief-Inhalt: Der Umschlag muss auch
         nach dem Reload ohne Ghost-Text und ohne FOUC stehen. */
      await sleep(1000);
      await send('Page.reload', { ignoreCache: true });
      if (await warteAufLoad()) {
        await sleep(settleMs);
        const nachReload = JSON.parse(await evaluate(`(() => {
          const el = ['empfaenger-firma', 'absender-tel', 'absender-mail']
            .map((id) => document.getElementById(id))
            .find((e) => e && e.value === '');
          if (!el) return JSON.stringify({ leer: null });
          const s = getComputedStyle(el, '::placeholder');
          return JSON.stringify({ leer: el.id, color: s.color, opacity: s.opacity });
        })()`));
        if (nachReload.leer && (nachReload.color !== 'rgba(0, 0, 0, 0)' || nachReload.opacity !== '0')) {
          zustandsfehler.push(`testbrief-${layout}-reload: Ghost ${nachReload.leer} ${nachReload.color}/${nachReload.opacity}`);
        }
        const b2 = await leseBericht();
        if (b2) for (const v of b2.violations) befunde.push({ combo: `testbrief-${layout}-reload`, ...v });
      } else {
        zustandsfehler.push(`testbrief-${layout}-reload: Timeout`);
      }
    }

    /* --- Wildes Button-Fuzzing --- */
    await setzeZustand({ ...BASIS_SETTINGS, theme: 'light' }, BASIS_DRAFT);
    await send('Page.navigate', { url: `${basis}?fuzz=wild` });
    if (!(await warteAufLoad())) throw new Error('Wild-Phase wurde nicht geladen.');
    await sleep(settleMs);

    const zufall = mulberry32(0xf0c5eed);
    const knoepfe = [
      '#btn-form-a',
      '#btn-form-b',
      '#btn-theme-toggle',
      '#toggle-fokus-modus',
      '#plugin-brieffenster',
      '#toggle-debug',
      '#plugin-geschaeftsangaben',
      '#toggle-anlagen',
      '#btn-testbrief',
      '#btn-demo-lang',
      '#btn-reset',
      '.brieffenster-marke',
    ];

    const klick = async (sel) => {
      if (sel === '#btn-reset') {
        await evaluate(`document.getElementById('btn-reset')?.click(); 'ok'`);
        await sleep(120);
        await evaluate(`(() => {
          const d = document.getElementById('reset-dialog');
          if (d && d.open) { d.querySelector('button[value="confirm"]')?.click(); return 'confirm'; }
          return 'kein-dialog';
        })()`);
        return;
      }
      await evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(sel)});
        if (!el) return 'fehlt';
        el.click();
        return 'ok';
      })()`);
    };

    const aktionen = [];
    for (let i = 0; i < maxAktionen; i++) {
      if (i % 13 === 0) {
        const sel = knoepfe[Math.floor(zufall() * knoepfe.length)];
        aktionen.push(sel, sel);
      } else if (i % 19 === 0) {
        aktionen.push('#btn-form-a', '#btn-form-b');
      } else {
        aktionen.push(knoepfe[Math.floor(zufall() * knoepfe.length)]);
      }
    }

    for (let i = 0; i < aktionen.length; i++) {
      await klick(aktionen[i]);
      const schwer = /testbrief|demo-lang|reset/.test(aktionen[i]);
      await sleep(schwer ? 320 : 30 + Math.floor(zufall() * 90));
    }

    /* Hektik: schnelle Gegenlaeufe ohne Pause (Doppelklicks inklusive). */
    for (let r = 0; r < 6; r++) {
      for (const sel of ['#btn-form-a', '#btn-form-b', '#plugin-brieffenster', '#plugin-brieffenster', '#toggle-fokus-modus', '#toggle-fokus-modus', '#btn-theme-toggle', '#toggle-debug']) {
        await klick(sel);
      }
      await sleep(80);
    }
    /* Reset-Dialog bewusst oeffnen/schliessen: deckt den Top-Layer-Pfad ab. */
    await klick('#btn-reset');
    await sleep(300);
    await sleep(500);

    const wildBericht = await leseBericht();
    if (wildBericht) for (const v of wildBericht.violations) befunde.push({ combo: 'wild', ...v });

    const wildZustand = await messeZustand();
    if (wildZustand.fenster && wildZustand.fensterSichtbar && !wildZustand.fensterCss) {
      zustandsfehler.push('wild: Umschlag sichtbar ohne CSS');
    }

    const dauer = Date.now() - start;
    const ok = befunde.length === 0 && zustandsfehler.length === 0;

    if (alsJson) {
      process.stdout.write(
        `${JSON.stringify(
          {
            ok,
            kombinationen: auswahl.length,
            aktionen: aktionen.length,
            befunde,
            zustandsfehler,
            dauerMs: dauer,
            browser: version,
          },
          null,
          2,
        )}\n`,
      );
    } else {
      const gruppiert = new Map();
      for (const b of befunde) {
        const key = `${b.kind}|${b.target}|${b.detail}`;
        gruppiert.set(key, (gruppiert.get(key) || 0) + 1);
      }
      for (const [key, anzahl] of gruppiert) {
        const [kind, target, detail] = key.split('|');
        console.log(farbe.rot(`  ✗ ${kind}: ${target} — ${detail} (${anzahl}x)`));
      }
      for (const f of zustandsfehler) console.log(farbe.rot(`  ✗ Zustand: ${f}`));
      const zusatz = ` · ${befunde.length} Befunde · ${zustandsfehler.length} Zustandsfehler · ${Math.round(dauer / 1000)} s`;
      console.log(ok ? farbe.gruen(`✓ FOUC-Gate bestanden${zusatz}`) : farbe.rot(`✗ FOUC-Gate fehlgeschlagen${zusatz}`));
    }

    return ok ? 0 : 1;
  } catch (fehler) {
    const meldung = fehler instanceof Error ? fehler.message : String(fehler);
    if (alsJson) process.stdout.write(`${JSON.stringify({ ok: false, error: meldung })}\n`);
    else console.error(farbe.rot(`\n✗ Fuzzer-Fehler: ${meldung}`));
    return 1;
  } finally {
    await aufraeumen();
  }
}

main().then((code) => {
  process.exitCode = code;
});
