#!/usr/bin/env node
// @ts-check
/**
 * tools/fuzz-fouc.mjs — Zero-FOUC- & Kombinations-Fuzzer (headless Chromium/CDP).
 *
 * Zwei Phasen:
 *   1. Kaltstart-Matrix: alle 128 Kombinationen der gespeicherten UI-Zustaende
 *      (Form A/B, Nacht/Hell, Fokus, Brieffenster, Debug, Geschaeftsangaben,
 *      Legacy-Anlagen) mit CPU-Throttling und kuenstlicher CSS-/Addon-Verzoegerung,
 *      parallel auf 4 Browser-Workern.
 *   2. Wildes Button-Fuzzing + Testbrief + Hektik-Sequenzen/Dialog-Popovers.
 *
 * `--smoke` prueft die 8 repraesentativen Eckfaelle (Form A/B x Hell/Dunkel x
 * Brieffenster/Fokus) plus Testbrief und alle Hektik-/Dialog-Sequenzen in < 12 s.
 *
 * In jedem Animationsframe (rAF) und bei jeder Mutation prueft eine Sonde:
 *   - sichtbare Panels/Overlays ohne geladenes CSS oder mit falschen Maßen,
 *   - Breite/Hoehe von Blatt, Anschriftfeld, Infoblock, Kern, Fenster, Marke,
 *   - Deckungsgleichheit von Sichtfenster und Anschriftfeld,
 *   - Ghost-Platzhalter im Testbrief/Umschlag,
 *   - unzulaessige Geometriespruenge ohne laufende CSS-Transition.
 *
 * Aufruf:
 *   node tools/fuzz-fouc.mjs [--smoke] [--max-combos=N] [--actions=N]
 *                            [--workers=4] [--cpu=4] [--css-delay=50]
 *                            [--settle=N] [--json] [--allow-missing-browser]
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
const smoke = flag('--smoke');
const fehlenderBrowserOk = flag('--allow-missing-browser');
const maxCombos = Number(wert('--max-combos', '0')) || 0;
const maxAktionen = Number(wert('--actions', smoke ? '8' : '60')) || (smoke ? 8 : 60);
const workerAnzahl = Math.max(1, Math.min(4, Number(wert('--workers', '4')) || 4));
const cpuRate = Number(wert('--cpu', '4')) || 4;
const cssDelay = Number(wert('--css-delay', '50')) || 0;
const settleMs = Number(wert('--settle', smoke ? '50' : '120')) || 0;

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
  let letzteInteraktion = -10000;
  for (const typ of ['pointerdown', 'click', 'input', 'change', 'keydown']) {
    window.addEventListener(typ, () => { letzteInteraktion = performance.now(); }, true);
  }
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
          (document.getAnimations && document.getAnimations().length > 0) ||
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
          const fenAnimiert = !!(fen.getAnimations && fen.getAnimations().length > 0);
          if (!animiert && !fenAnimiert && fr && (Math.abs(wr.top - fr.top) > 1.5 || wr.left > fr.left + 1)) {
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
          if (Math.abs(mr.width - 26 * k) > 1.5 || Math.abs(mr.height - 30 * k) > 1.5) {
            melde('fouc', 'marke-groesse', mr.width.toFixed(1) + 'x' + mr.height.toFixed(1));
          }
          if (!(marke instanceof HTMLImageElement) || !(marke.complete && marke.naturalWidth > 0)) {
            melde('fouc', 'marke-bild', 'WebP nicht geladen');
          }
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
        (document.getAnimations && document.getAnimations().length > 0) ||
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
          if (d > 24 && performance.now() - letzteInteraktion > 500) melde('sprung', name, 'd=' + Math.round(d));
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

/**
 * @typedef {{layout:string, theme:string, fokus:boolean, fenster:boolean, debug:boolean, geschaeft:boolean, anlagen?:boolean}} FuzzKombination
 */

/** Volle Matrix: 2^7 = 128 Kaltstarts. */
function kombinationen() {
  /** @type {FuzzKombination[]} */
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

/** 8 repraesentative Eckfaelle fuer den schnellen Entwicklungs-Gate. */
function smokeKombinationen() {
  /** @type {FuzzKombination[]} */
  const liste = [];
  for (const layout of ['form-a', 'form-b']) {
    for (const theme of ['light', 'dark']) {
      for (const variante of ['fenster', 'fokus']) {
        liste.push({
          layout,
          theme,
          fokus: variante === 'fokus',
          fenster: variante === 'fenster',
          debug: false,
          geschaeft: false,
          anlagen: false,
        });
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

  const start = Date.now();
  const phasenMs = { setup: 0, kaltstart: 0, phasen: 0 };
  const phasenDetail = { testbriefMs: 0, wildMs: 0 };
  const statik = await startStaticServer();
  /** @type {Awaited<ReturnType<typeof launch>>[]} */
  const browserListe = [];
  /** @type {any[]} */
  const workers = [];
  const befunde = [];
  const zustandsfehler = [];
  let version = 'unbekannt';

  try {
    const geladen = await Promise.all(
      Array.from({ length: workerAnzahl }, (_, i) =>
        launch({
          headless: true,
          args: ['--window-size=1440,1000'],
          profilPrefix: `din-fuzz-fouc-${i}-`,
        }),
      ),
    );
    browserListe.push(...geladen);
    version = (await browserInfo(browserListe[0].cdpPort))?.Browser || 'unbekannt';
    const basis = `http://127.0.0.1:${statik.port}/website/index.html`;

    /**
     * @param {Awaited<ReturnType<typeof launch>>} browser
     * @param {number} idx
     */
    const starteWorker = async (browser, idx) => {
      const seite = await findeSeite(browser.cdpPort);
      /** @type {Awaited<ReturnType<typeof verbinde>> | null} */
      let cdp = null;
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
      const sondenAntwort = await send('Page.addScriptToEvaluateOnNewDocument', { source: SONDE });
      const sondenId = sondenAntwort?.result?.identifier || null;

      let ladeAlt = -1;
      const warteAufLoad = async (timeout = 20000) => {
        const frist = Date.now() + timeout;
        while (Date.now() < frist) {
          const info = await evaluate(`JSON.stringify({ rs: document.readyState, t: performance.timeOrigin })`)
            .then((roh) => JSON.parse(roh || '{}'))
            .catch(() => ({}));
          if (info.rs === 'complete' && Number(info.t) > 0 && Number(info.t) !== Number(ladeAlt)) {
            return true;
          }
          await sleep(20);
        }
        return false;
      };

      /**
       * @param {Record<string, any>} settings
       * @param {Record<string, any>} draft
       */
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
              testbrief: document.documentElement.getAttribute('data-testbrief')
            });
          })()`),
        );

      /* Erst App laden (ohne Fetch-Interception), damit Origin/localStorage
         stehen und der erste Kaltstart nicht von about:blank aus schreibt. */
      await send('Page.navigate', { url: `${basis}?fuzz=warmup-${idx}` });
      const warmupFrist = Date.now() + 15000;
      while (Date.now() < warmupFrist) {
        const rs = await evaluate('document.readyState').catch(() => '');
        if (rs === 'complete') break;
        await sleep(20);
      }
      await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });

      const navigate = async (url) => {
        ladeAlt = Number(await evaluate('performance.timeOrigin').catch(() => 0)) || 0;
        await send('Page.navigate', { url });
      };

      const reload = async () => {
        ladeAlt = Number(await evaluate('performance.timeOrigin').catch(() => 0)) || 0;
        await send('Page.reload', { ignoreCache: true });
        return warteAufLoad();
      };

      const aufraeumen = async () => {
        if (sondenId) {
          await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: sondenId }).catch(() => {});
        }
        cdp?.close();
      };

      return {
        idx,
        evaluate,
        send,
        warteAufLoad,
        setzeZustand,
        leseBericht,
        messeZustand,
        navigate,
        reload,
        aufraeumen,
      };
    };

    const workerListe = await Promise.all(browserListe.map((b, i) => starteWorker(b, i)));
    workers.push(...workerListe);
    phasenMs.setup = Date.now() - start;

    const alle = smoke ? smokeKombinationen() : kombinationen();
    const auswahl = maxCombos > 0 ? alle.slice(0, maxCombos) : alle;

    if (!alsJson) {
      console.log(farbe.fett(smoke ? '▶ Zero-FOUC-Fuzzer (Smoke)' : '▶ Zero-FOUC-Fuzzer'));
      console.log(
        farbe.grau(
          `  ${version} · CPU ${cpuRate}x · CSS/Addon-Delay ${cssDelay} ms · ${auswahl.length} Kaltstarts · ${workers.length} Worker · ${maxAktionen} Aktionen`,
        ),
      );
      console.log('');
    }

    let naechste = 0;
    let erledigt = 0;

    /**
     * @param {any} w
     * @param {number} i
     */
    const bearbeite = async (w, i) => {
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
        'toggle-fuss': c.geschaeft,
        ...(typeof c.anlagen === 'boolean' ? { 'toggle-anlagen': c.anlagen } : {}),
      };
      await w.setzeZustand(settings, draft);
      await w.navigate(`${basis}?fuzz=${i}&fenster=${c.fenster ? 1 : 0}&fokus=${c.fokus ? 1 : 0}&debug=${c.debug ? 1 : 0}`);
      if (!(await w.warteAufLoad())) {
        zustandsfehler.push(`${i}: Timeout beim Laden (${JSON.stringify(c)})`);
        return;
      }
      let zustand = await w.messeZustand();
      const frist = Date.now() + 2500;
      while (Date.now() < frist) {
        const fertig =
          (!c.fenster || (zustand.fenster && zustand.fensterSichtbar && zustand.fensterCss)) &&
          (!c.fokus || (zustand.fokus && zustand.fokusCss)) &&
          (!c.debug || (zustand.debug && zustand.debugReady)) &&
          String(c.geschaeft) === zustand.geschaeft;
        if (fertig) break;
        await sleep(20);
        zustand = await w.messeZustand();
      }
      await sleep(settleMs);
      zustand = await w.messeZustand();
      const bericht = await w.leseBericht();
      if (!bericht) {
        zustandsfehler.push(`${i}: Sonde fehlt (${JSON.stringify(c)})`);
        return;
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
      pruefe(String(c.geschaeft) === zustand.geschaeft, `Geschaeftsangaben ${zustand.geschaeft}`);
    };

    await Promise.all(
      workers.map(async (w) => {
        for (;;) {
          const i = naechste++;
          if (i >= auswahl.length) break;
          await bearbeite(w, i);
          erledigt++;
          if (!alsJson && (erledigt % 16 === 0 || erledigt === auswahl.length)) {
            console.log(farbe.grau(`  ${erledigt}/${auswahl.length} Kaltstarts geprueft`));
          }
        }
      }),
    );

    phasenMs.kaltstart = Date.now() - start - phasenMs.setup;

    /* --- Testbrief + Umschlag: Ghosttexte und Geometrie (Worker-parallel) --- */
    /**
     * @param {any} w
     * @param {string} layout
     */
    const testbriefAufgabe = async (w, layout) => {
      const tbStart = Date.now();
      const settings = {
        ...BASIS_SETTINGS,
        layout,
        theme: 'light',
        pluginBrieffenster: true,
        fokusModus: 'aus',
      };
      await w.setzeZustand(settings, BASIS_DRAFT);
      await w.navigate(`${basis}?fuzz=testbrief-${layout}`);
      if (!(await w.warteAufLoad())) {
        zustandsfehler.push(`testbrief-${layout}: Timeout`);
        return;
      }
      await sleep(settleMs);
      /* Deterministische Zufallsfolge (Seed 2 waehlt eine Figur mit Firma):
         macht den Testbrief-/Reload-Ghostcheck reproduzierbar. */
      await w.evaluate(`(() => {
        let a = 2 >>> 0;
        Math.random = () => {
          a |= 0; a = (a + 0x6d2b79f5) | 0;
          let t = Math.imul(a ^ (a >>> 15), 1 | a);
          t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
        return 'ok';
      })()`);
      await w.evaluate(`document.getElementById('btn-testbrief')?.click(); 'ok'`);
      const frist = Date.now() + 2500;
      let testbriefAktiv = false;
      while (Date.now() < frist) {
        testbriefAktiv = await w.evaluate(`document.documentElement.getAttribute('data-testbrief') === 'true'`).catch(() => false);
        if (testbriefAktiv) break;
        await sleep(25);
      }
      await sleep(smoke ? 80 : 120);
      const zustand = await w.messeZustand();
      if (!(zustand.fenster && zustand.fensterSichtbar)) {
        zustandsfehler.push(`testbrief-${layout}: Umschlag nicht sichtbar`);
      }
      const ghost = await w.evaluate(`(() => {
        const el = document.getElementById('empfaenger-firma');
        if (!el) return 'fehlt';
        const s = getComputedStyle(el, '::placeholder');
        return el.value === '' ? s.color + ' / ' + s.opacity : 'gefuellt';
      })()`);
      if (ghost !== 'gefuellt' && ghost !== 'rgba(0, 0, 0, 0) / 0') {
        zustandsfehler.push(`testbrief-${layout}: Ghost ${ghost}`);
      }
      const bericht = await w.leseBericht();
      if (bericht) for (const v of bericht.violations) befunde.push({ combo: `testbrief-${layout}`, ...v });

      /* Debounced Autosave (500 ms) sofort flushen (Lifecycle-Pfad der App)
         und den gespeicherten Stand pollen, statt fest zu schlafen. */
      await w.evaluate(`window.dispatchEvent(new Event('pagehide')); 'ok'`);
      const saveFrist = Date.now() + 2000;
      let gespeichert = false;
      while (Date.now() < saveFrist) {
        gespeichert = await w.evaluate(`(() => {
          try {
            const d = JSON.parse(localStorage.getItem('din_draft_current') || '{}');
            return Boolean(d && typeof d.betreff === 'string' && d.betreff.trim() !== '');
          } catch { return false; }
        })()`).catch(() => false);
        if (gespeichert) break;
        await sleep(25);
      }
      if (await w.reload()) {
        await sleep(settleMs);
        const nachReload = JSON.parse(await w.evaluate(`(() => {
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
        const b2 = await w.leseBericht();
        if (b2) for (const v of b2.violations) befunde.push({ combo: `testbrief-${layout}-reload`, ...v });
      } else {
        zustandsfehler.push(`testbrief-${layout}-reload: Timeout`);
      }
      phasenDetail.testbriefMs = Math.max(phasenDetail.testbriefMs, Date.now() - tbStart);
    };

    /* --- Wildes Button-Fuzzing: Zufall, Hektik-Gegenlaeufe, Dialog-Popover --- */
    /** @param {any} w */
    const wildAufgabe = async (w) => {
      const wildStart = Date.now();
      await w.setzeZustand({ ...BASIS_SETTINGS, theme: 'light' }, BASIS_DRAFT);
      await w.navigate(`${basis}?fuzz=wild`);
      if (!(await w.warteAufLoad())) throw new Error('Wild-Phase wurde nicht geladen.');
      await sleep(settleMs);
      /* Auf abgeschlossenen Boot warten, bevor die Hektik-Klicks beginnen. */
      const bootFrist = Date.now() + 2000;
      while (Date.now() < bootFrist) {
        const bereit = await w.evaluate(`document.documentElement.getAttribute('data-booting') !== 'true'`).catch(() => false);
        if (bereit) break;
        await sleep(20);
      }

      const zufall = mulberry32(0xf0c5eed);
      const knoepfe = [
        '#btn-form-a',
        '#btn-form-b',
        '#btn-theme-toggle',
        '#toggle-fokus-modus',
        '#plugin-brieffenster',
        '#toggle-debug',
        '#plugin-geschaeftsangaben',
        '#btn-testbrief',
        '#btn-demo-lang',
        '#btn-reset',
      ];

      /** @param {string} sel */
      const klick = async (sel) => {
        if (sel === '#btn-reset') {
          await w.evaluate(`document.getElementById('btn-reset')?.click(); 'ok'`);
          await sleep(smoke ? 35 : 120);
          await w.evaluate(`(() => {
            const d = document.getElementById('reset-dialog');
            if (d && d.open) { d.querySelector('button[value="confirm"]')?.click(); return 'confirm'; }
            return 'kein-dialog';
          })()`);
          return;
        }
        await w.evaluate(`(() => {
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
        await sleep(
          schwer
            ? (smoke ? 60 : 320)
            : (smoke ? 5 + Math.floor(zufall() * 12) : 30 + Math.floor(zufall() * 90)),
        );
      }

      /* Hektik: schnelle Gegenlaeufe ohne Pause (Doppelklicks inklusive). */
      for (let r = 0; r < 6; r++) {
        for (const sel of ['#btn-form-a', '#btn-form-b', '#plugin-brieffenster', '#plugin-brieffenster', '#toggle-fokus-modus', '#toggle-fokus-modus', '#btn-theme-toggle', '#toggle-debug']) {
          await klick(sel);
        }
        await sleep(smoke ? 15 : 80);
      }
      /* Reset-Dialog bewusst oeffnen/schliessen: deckt den Top-Layer-Pfad ab. */
      await klick('#btn-reset');
      await sleep(smoke ? 40 : 300);
      await sleep(smoke ? 50 : 500);

      const wildBericht = await w.leseBericht();
      if (wildBericht) for (const v of wildBericht.violations) befunde.push({ combo: 'wild', ...v });

      const wildZustand = await w.messeZustand();
      if (wildZustand.fenster && wildZustand.fensterSichtbar && !wildZustand.fensterCss) {
        zustandsfehler.push('wild: Umschlag sichtbar ohne CSS');
      }
      phasenDetail.wildMs = Date.now() - wildStart;
    };

    const testbriefAufgaben = ['form-a', 'form-b'].map((layout, i) => testbriefAufgabe(workers[i % workers.length], layout));
    if (workers.length >= 3) {
      await Promise.all([...testbriefAufgaben, wildAufgabe(workers[2])]);
    } else {
      await Promise.all(testbriefAufgaben);
      await wildAufgabe(workers[0]);
    }

    phasenMs.phasen = Date.now() - start - phasenMs.setup - phasenMs.kaltstart;
    const dauer = Date.now() - start;
    const ok = befunde.length === 0 && zustandsfehler.length === 0;

    if (alsJson) {
      process.stdout.write(
        `${JSON.stringify(
          {
            ok,
            modus: smoke ? 'smoke' : 'full',
            kombinationen: auswahl.length,
            aktionen: maxAktionen,
            worker: workers.length,
            cssDelayMs: cssDelay,
            befunde,
            zustandsfehler,
            dauerMs: dauer,
            phasenMs,
            phasenDetail,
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
      const zusatz = ` · ${befunde.length} Befunde · ${zustandsfehler.length} Zustandsfehler · ${(dauer / 1000).toFixed(1)} s`;
      console.log(ok ? farbe.gruen(`✓ FOUC-Gate${smoke ? ' (Smoke)' : ''} bestanden${zusatz}`) : farbe.rot(`✗ FOUC-Gate fehlgeschlagen${zusatz}`));
    }

    return ok ? 0 : 1;
  } catch (fehler) {
    const meldung = fehler instanceof Error ? fehler.message : String(fehler);
    if (alsJson) process.stdout.write(`${JSON.stringify({ ok: false, error: meldung })}\n`);
    else console.error(farbe.rot(`\n✗ Fuzzer-Fehler: ${meldung}`));
    return 1;
  } finally {
    await Promise.all(workers.map((w) => Promise.race([w.aufraeumen().catch(() => {}), sleep(600)])));
    await Promise.all(browserListe.map((b) => Promise.race([b.close().catch(() => {}), sleep(1200)])));
    statik.server.closeAllConnections?.();
    await Promise.race([statik.close(), sleep(600)]);
  }
}

main().then((code) => {
  process.exitCode = code;
  /* Etwaige CDP-/Socket-Handles duerfen den Prozess nach dem Report nicht
     am Beenden hindern (Output ist zu diesem Zeitpunkt geschrieben). */
  setTimeout(() => process.exit(code), 50);
});
