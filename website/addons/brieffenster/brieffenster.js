// @ts-check
// @adr [[ADR-JS]]

/**
 * @file brieffenster.js — DIN-Lang-Umschlag-Vorschau (WYSIWYG, Form A/B).
 * Zeichnet einen maßstabsgetreuen Umschlag (220 × 110 mm) über den gefalteten
 * Briefkopf; das 90 × 45 mm große Sichtfenster gibt Rücksendezeile,
 * Vermerkzone und Empfängeranschrift frei. Reine Geometrie + Passungsprüfung;
 * DOM nur in activate().
 *
 * Das Overlay ist bewusst flach: `#addon-brieffenster-overlay` enthält direkt
 * Fläche, Fenster, Marke, Stempel und Rand. Ein zusätzlicher Wrapper
 * würde nur Schatten und versetzte Rechtecke erzeugen und `dispose()` unnötig
 * aufblähen. Das Ausblenden des restlichen Blattes leistet ausschließlich
 * brieffenster.css über `:root:has(#addon-brieffenster-overlay)`; der Kern
 * bekommt keine Klasse und kein Attribut.
 */

const LINK_ID = 'addon-brieffenster-css';
const OVERLAY_ID = 'addon-brieffenster-overlay';

/* Nachlauf fuer die Formwechsel-Animation. WECHSEL_MS muss zu --dur-slow in
   website/css/base.css passen (der Wert steht dort als 280ms); der Puffer
   deckt die Frame-Verzoegerung bis zum letzten Repaint ab. */
const WECHSEL_MS = 280;
const PUFFER_MS = 80;

/** DIN lang (DL): 220 × 110 mm. */
export const UMSCHLAG = Object.freeze({ widthMm: 220, heightMm: 110 });

/** @returns {{ widthMm: number, heightMm: number }} */
export function umschlagGeometrie() {
  return { ...UMSCHLAG };
}

/**
 * Sichtfenster-Geometrie in Millimetern für DIN lang (DL, 220 × 110 mm).
 * Das Fenster sitzt im Umschlag fest bei 15 mm oben (90 × 45 mm, 4 mm Radius);
 * nur der Umschlag wandert mit der Form, damit die Fensterkante auf der
 * Anschriftfeld-Oberkante liegt (DIN 678 / Wickelfaltung).
 * @param {'form-a' | 'form-b' | string} [form]
 */
export function fensterGeometrie(form = 'form-b') {
  const anschriftTopMm = form === 'form-a' ? 28.9 : 45.8;
  /* Falzmarke 1: 87 mm (Form A) / 105 mm (Form B). Die Unterkante des
     220 x 110 mm-Umschlags liegt exakt auf dieser Falz. */
  const falzMm = form === 'form-a' ? 87 : 105;
  const umschlagTopMm = falzMm - UMSCHLAG.heightMm;
  const umschlagLeftMm = -5;
  const fensterLeftImUmschlagMm = 20 - umschlagLeftMm;
  const fensterTopMm = Number((anschriftTopMm - umschlagTopMm).toFixed(2));
  return {
    /* Sichtfenster relativ zum Briefblatt (= absoluter Prüfrahmen). */
    leftMm: 20,
    topMm: anschriftTopMm,
    widthMm: 90,
    heightMm: 45,
    radiusMm: 4,
    /* Umschlag: Unterkante = Falzmarke 1, horizontal 5 mm Ueberstand. */
    umschlagLeftMm,
    umschlagTopMm,
    blattHoeheMm: falzMm,
    /* Fenster im Umschlag: Oberkante = Anschriftfeld-Oberkante. */
    fensterLeftImUmschlagMm,
    fensterTopMm,
    rueckTopMm: 5,
    rueckHeightMm: 17.7,
    rightMm: 110,
    bottomMm: Number((anschriftTopMm + 45).toFixed(2))
  };
}

/**
 * Prüft, ob Rücksendezeile und Anschrift im Sichtfenster liegen.
 * Rechtecke in Pixeln, relativ zum Viewport; `blatt` liefert den Maßstab.
 * @param {{ blatt: { left: number, top: number, width: number }, rucksende: { left: number, top: number, right: number, bottom: number }, anschrift: { left: number, top: number, right: number, bottom: number }, anschriftZeilen?: number, form?: string }} eingabe
 * @returns {{ passt: boolean, ueberlauf: string[], fenster: ReturnType<typeof fensterGeometrie> }}
 */
export function pruefeFensterPassung(eingabe) {
  const f = fensterGeometrie(eingabe.form);
  const scale = eingabe.blatt.width > 0 ? eingabe.blatt.width / 210 : 1;
  /** @param {{ left: number, top: number, right: number, bottom: number }} r */
  const inMm = (r) => ({
    left: (r.left - eingabe.blatt.left) / scale,
    top: (r.top - eingabe.blatt.top) / scale,
    right: (r.right - eingabe.blatt.left) / scale,
    bottom: (r.bottom - eingabe.blatt.top) / scale
  });
  const ueberlauf = [];
  const rueck = inMm(eingabe.rucksende);
  const anschrift = inMm(eingabe.anschrift);
  /* Die Rücksendezeile sitzt oben im Fenster (17,7-mm-Zone). 2 mm Toleranz,
   * damit ein sauber gesetzter Brief nicht wegen Rundung anschlägt. */
  if (
    rueck.left < f.leftMm ||
    rueck.right > f.rightMm ||
    rueck.top < f.topMm - 2 ||
    rueck.bottom > f.topMm + f.rueckHeightMm
  ) {
    ueberlauf.push('Rücksendezeile');
  }
  if (
    anschrift.left < f.leftMm ||
    anschrift.right > f.rightMm ||
    anschrift.top < f.topMm ||
    anschrift.bottom > f.bottomMm
  ) {
    ueberlauf.push('Anschrift');
  }
  if ((eingabe.anschriftZeilen ?? 0) > 7) ueberlauf.push('Anschrift über 7 Zeilen');
  return { passt: ueberlauf.length === 0, ueberlauf, fenster: f };
}

/* --- Briefmarke: echte Franklin-Marke (USA 1895, Public Domain) ----------
 * Lokal als kompakte WebP-Datei (190 x 220 px, < 15 KB) im Addon. Kein
 * Klick-Durchschalten, keine SVG-Motive; der Wellenstempel steht daneben.
 */

/**
 * Parst SVG-Markup zu einem echten Knoten (kein schreibendes innerHTML,
 * Katalog A61). Der Parser läuft im SVG-Namensraum.
 * @param {string} markup
 * @returns {SVGElement}
 */
function svgKnoten(markup) {
  const doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
  return /** @type {SVGElement} */ (/** @type {unknown} */ (doc.documentElement));
}

/**
 * Wellenstempel mit Entwertungstext (Briefzentrum, Datum).
 * @returns {string}
 */
export function stempelSvg() {
  /** @param {number} y @returns {string} */
  const welle = (y) =>
    `M1 ${y}c2-2.6 5-2.6 7 0s5 2.6 7 0s5-2.6 7 0s5 2.6 7 0s5-2.6 7 0s5 2.6 7 0s5-2.6 7 0s5 2.6 7 0s5-2.6 7 0`;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="brieffenster-stempel" viewBox="0 0 64 28" aria-hidden="true">
    <g fill="none" stroke="currentColor" stroke-width="0.75" stroke-linecap="round">
      <path d="${welle(4)}"/>
      <path d="${welle(9)}"/>
      <path d="${welle(14)}"/>
    </g>
    <text x="2" y="24.6" font-size="3.2" font-weight="600" letter-spacing="0.08" fill="currentColor">BRIEFZENTRUM 53 · 11.12.26</text>
  </svg>`;
}

/** @type {(() => void) | null} */
let cleanup = null;

/** Entfernt Overlay, Stylesheet und Listener. */
export function dispose() {
  if (cleanup) cleanup();
}

/**
 * @param {{ signal?: AbortSignal }} [ctx]
 * @returns {() => void}
 */
export function activate(ctx = {}) {
  dispose();
  if (typeof document === 'undefined') return () => {};

  const blatt = /** @type {HTMLElement | null} */ (document.querySelector('din-blatt'));
  if (!blatt) return () => {};

  const overlay = document.createElement('div');
  overlay.id = OVERLAY_ID;
  overlay.className = 'brieffenster-overlay';
  /* Zero FOUC: ohne geladenes Stylesheet bleibt das Overlay unsichtbar. Die
     Regel `[hidden] { display: none }` steht zusätzlich in brieffenster.css;
     das HTML-Attribut wirkt aber schon vor dem CSS-Load. */
  overlay.hidden = true;
  overlay.setAttribute('aria-hidden', 'true');
  overlay.style.width = `${UMSCHLAG.widthMm}mm`;
  overlay.style.height = `${UMSCHLAG.heightMm}mm`;

  /* Flaches DOM: keine envelope-/frankierung-Wrapper. */
  const flaeche = document.createElement('div');
  flaeche.className = 'brieffenster-flaeche';
  const fenster = document.createElement('div');
  fenster.className = 'brieffenster-fenster';
  const stempel = svgKnoten(stempelSvg());
  const rand = document.createElement('div');
  rand.className = 'brieffenster-rand';
  const badge = document.createElement('span');
  badge.className = 'brieffenster-badge';
  badge.hidden = true;

  /* Echte Franklin-Marke: 190 x 220 px WebP, hochkant 26 x 30 mm. */
  const marke = document.createElement('img');
  marke.className = 'brieffenster-marke';
  marke.src = new URL('./stamp.webp', import.meta.url).href;
  marke.alt = 'Briefmarke Benjamin Franklin, USA 1895';
  marke.decoding = 'async';
  marke.width = 190;
  marke.height = 220;

  overlay.append(flaeche, fenster, marke, stempel, rand, badge);

  /** @type {ReturnType<typeof setTimeout> | 0} */
  let wechselTimer = 0;
  /** @param {string} form */
  const zeichne = (form) => {
    const f = fensterGeometrie(form);
    const vorher = overlay.dataset.form;
    if (vorher && vorher !== form) {
      /* Formwechsel: Blattkante und Fenster relativ zum Umschlag animieren
         mit derselben Kurve wie Anschriftfeld/Umschlag. Beim ersten Reveal
         bleibt das Blatt ohne Transition, damit es nicht von 297mm auf die
         Falzhoehe laeuft. */
      overlay.dataset.wechsel = 'true';
      clearTimeout(wechselTimer);
      wechselTimer = setTimeout(() => { delete overlay.dataset.wechsel; }, WECHSEL_MS + PUFFER_MS);
    }
    overlay.dataset.form = form;
    overlay.style.left = `${f.umschlagLeftMm}mm`;
    overlay.style.top = `${f.umschlagTopMm}mm`;
    overlay.style.setProperty('--bf-win-left', `${f.fensterLeftImUmschlagMm}mm`);
    overlay.style.setProperty('--bf-win-top', `${f.fensterTopMm}mm`);
    overlay.style.setProperty('--bf-win-width', `${f.widthMm}mm`);
    overlay.style.setProperty('--bf-win-height', `${f.heightMm}mm`);
    overlay.style.setProperty('--bf-win-radius', `${f.radiusMm}mm`);
  };

  /* Position vor dem Einhängen setzen: so erscheint das Overlay nie bei top:0
     und läuft auch nicht in die Transition (hidden = kein Layout). */
  zeichne(document.documentElement.dataset.layout === 'form-a' ? 'form-a' : 'form-b');
  blatt.append(overlay);

  const pruefen = () => {
    const rucksende = document.getElementById('rucksendeangabe');
    const feld = document.getElementById('anschriftfeld');
    if (!rucksende || !feld) return;
    const form = document.documentElement.dataset.layout === 'form-a' ? 'form-a' : 'form-b';
    zeichne(form);
    const blattRect = blatt.getBoundingClientRect();
    const adressZeilen = [...feld.querySelectorAll('input, textarea')].filter((el) => el.id !== 'rucksendeangabe');
    let links = Number.POSITIVE_INFINITY;
    let oben = Number.POSITIVE_INFINITY;
    let rechts = Number.NEGATIVE_INFINITY;
    let unten = Number.NEGATIVE_INFINITY;
    for (const el of adressZeilen) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      links = Math.min(links, r.left);
      oben = Math.min(oben, r.top);
      rechts = Math.max(rechts, r.right);
      unten = Math.max(unten, r.bottom);
    }
    const anschrift = Number.isFinite(links)
      ? { left: links, top: oben, right: rechts, bottom: unten }
      : feld.getBoundingClientRect();
    const res = pruefeFensterPassung({
      blatt: { left: blattRect.left, top: blattRect.top, width: blattRect.width },
      rucksende: rucksende.getBoundingClientRect(),
      anschrift,
      anschriftZeilen: adressZeilen.length,
      form
    });
    badge.hidden = res.passt;
    badge.textContent = res.passt ? '' : `Überlauf: ${res.ueberlauf.join(', ')}`;
  };

  const observer = new ResizeObserver(pruefen);
  observer.observe(blatt);
  const anschrift = document.getElementById('anschriftfeld');
  if (anschrift) observer.observe(anschrift);

  /* Formwechsel (data-layout) verschiebt das Anschriftfeld; ohne diesen
     Observer blieb der Umschlag bis zum naechsten Resize auf der alten Form.
     Das Feld animiert 280 ms — nach dem Ende wird erneut geprueft, sonst
     bleibt die Ueberlauf-Warnung vom Zwischenzustand haengen. */
  /** @type {ReturnType<typeof setTimeout> | 0} */
  let layoutTimer = 0;
  const layoutMutation = () => {
    pruefen();
    clearTimeout(layoutTimer);
    layoutTimer = setTimeout(pruefen, WECHSEL_MS + PUFFER_MS);
  };
  const layoutObserver = new MutationObserver(layoutMutation);
  layoutObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-layout'] });

  const rucksende = document.getElementById('rucksendeangabe');
  if (rucksende) rucksende.addEventListener('input', pruefen);
  if (anschrift) anschrift.addEventListener('input', pruefen);
  window.addEventListener('resize', pruefen, { passive: true });
  pruefen();

  /* Erst nach dem Stylesheet zeigen. `hidden` ist bereits gesetzt; damit
     gibt es weder vor noch während des Ladens einen unformatierten Kasten. */
  const link = document.createElement('link');
  link.id = LINK_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./brieffenster.css', import.meta.url).href;
  document.head.append(link);
  const bereit = async () => {
    if (!overlay.isConnected) return;
    /* Formwechsel kann beim Aktivieren noch laufen: erst das Ende der
       Anschriftfeld-Animation abwarten, sonst steht das Fenster schon auf der
       Zielform, waehrend das Feld noch zwischen A/B wandert (Hoehenversatz). */
    const feld = document.getElementById('anschriftfeld');
    const laufend = feld?.getAnimations ? feld.getAnimations().filter((a) => a.playState === 'running') : [];
    if (laufend.length) {
      await Promise.race([
        Promise.all(laufend.map((a) => a.finished.catch(() => {}))),
        new Promise((r) => setTimeout(r, 600)),
      ]);
    }
    if (!overlay.isConnected) return;
    /* Auch das Markenbild vor dem Reveal abwarten: sonst blitzt ein leeres
       Bildfeld auf, bevor die WebP-Datei dekodiert ist. */
    if (marke.complete) {
      await marke.decode().catch(() => {});
    } else {
      await Promise.race([
        new Promise((r) => {
          marke.addEventListener('load', r, { once: true });
          marke.addEventListener('error', r, { once: true });
        }),
        new Promise((r) => setTimeout(r, 800)),
      ]);
    }
    if (!overlay.isConnected) return;
    zeichne(document.documentElement.dataset.layout === 'form-a' ? 'form-a' : 'form-b');
    overlay.hidden = false;
    pruefen();
  };
  link.addEventListener('load', bereit, { once: true });
  link.addEventListener('error', bereit, { once: true });

  cleanup = () => {
    observer.disconnect();
    layoutObserver.disconnect();
    clearTimeout(layoutTimer);
    clearTimeout(wechselTimer);
    rucksende?.removeEventListener('input', pruefen);
    anschrift?.removeEventListener('input', pruefen);
    window.removeEventListener('resize', pruefen);
    overlay.remove();
    link.remove();
    cleanup = null;
  };
  if (ctx.signal) ctx.signal.addEventListener('abort', cleanup, { once: true });
  return cleanup;
}

/**
 * @param {string} action
 * @returns {boolean}
 */
export function run(action) {
  if (action === 'refresh') {
    window.dispatchEvent(new Event('resize'));
    return true;
  }
  if (action === 'dispose') {
    dispose();
    return true;
  }
  return false;
}
