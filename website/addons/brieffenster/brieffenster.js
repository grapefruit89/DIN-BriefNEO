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
 * Fläche, Fenster, Klappe, Marke, Stempel und Rand. Ein zusätzlicher Wrapper
 * würde nur Schatten und versetzte Rechtecke erzeugen und `dispose()` unnötig
 * aufblähen. Das Ausblenden des restlichen Blattes leistet ausschließlich
 * brieffenster.css über `:root:has(#addon-brieffenster-overlay)`; der Kern
 * bekommt keine Klasse und kein Attribut.
 */

const LINK_ID = 'addon-brieffenster-css';
const OVERLAY_ID = 'addon-brieffenster-overlay';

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

/* --- Briefmarken: vier eigene, lizenzfreie Vektormotive -------------------
 * Kein externes Bild, kein Base64: reines Inline-SVG. Die Zaehnung entsteht
 * ohne <mask> aus Randkreisen in Umschlagpapierfarbe; dadurch bleibt das Motiv
 * vollstaendig sichtbar. Klick/Tastatur wechselt das Motiv, der Testbrief
 * dreht ebenfalls weiter.
 */

/** @typedef {{ id: string, name: string, motiv: string }} Marke */

/** @type {readonly Marke[]} */
const MARKEN = Object.freeze([
  {
    id: 'ark-reaktor',
    name: 'Ark-Reaktor',
    motiv: `
      <rect x="3" y="3" width="38" height="28" fill="#6f1111"/>
      <g stroke="#f0c451" fill="none" stroke-width="0.5" opacity="0.9">
        <circle cx="22" cy="14.6" r="9"/>
        <circle cx="22" cy="14.6" r="6.9"/>
        <path d="M22 5.6v2.8M22 20.8v3M13 14.6h2.8M28.2 14.6h2.8M15.6 8.2l2 2M28.4 21l-2-2M28.4 8.2l-2 2M15.6 21l2-2"/>
      </g>
      <circle cx="22" cy="14.6" r="4.5" fill="#f0c451"/>
      <circle cx="22" cy="14.6" r="2.6" fill="#ff4b2b"/>
      <circle cx="22" cy="14.6" r="1.1" fill="#ffe9a8"/>`
  },
  {
    id: 'capsule-corp',
    name: 'Capsule Corp',
    motiv: `
      <rect x="3" y="3" width="38" height="28" fill="#0d5d68"/>
      <g transform="rotate(-20 22 14)">
        <rect x="12.5" y="10" width="19" height="8" rx="4" fill="#f1fbff"/>
        <path d="M16.5 10h4v8h-4a4 4 0 0 1 0-8Z" fill="#ffd34d"/>
      </g>
      <text x="22" y="24.6" text-anchor="middle" font-size="2.9" font-weight="700" fill="#eafcff" letter-spacing="0.25">CAPSULE CORP</text>`
  },
  {
    id: 'weisser-baum',
    name: 'Weißer Baum',
    motiv: `
      <rect x="3" y="3" width="38" height="28" fill="#0f3446"/>
      <circle cx="33.4" cy="8.6" r="3.6" fill="#f4ecd8" opacity="0.92"/>
      <g stroke="#f8f4e8" stroke-width="1.15" fill="none" stroke-linecap="round">
        <path d="M22 25.8V15.4"/>
        <path d="M22 20.8 15.6 14.4M22 20.8 28.4 14.4M22 18l-4.4-5M22 18l4.4-5M22 24.4l-6.6-5M22 24.4l6.6-5"/>
      </g>
      <circle cx="22" cy="13.2" r="1.9" fill="#f8f4e8"/>`
  },
  {
    id: 'posthorn',
    name: 'Klassisches Posthorn',
    motiv: `
      <rect x="3" y="3" width="38" height="28" fill="#1b2f6b"/>
      <g fill="none" stroke="#f0c451" stroke-width="1.5" stroke-linecap="round">
        <circle cx="16.4" cy="17.4" r="5.4"/>
        <path d="M21.4 14.4c5.2-3.6 8.8-2 9.8 1.6 1 3.6-.8 6.6-3.6 7.4"/>
        <path d="M27.4 23.4c2.8 0.2 5.2-1.4 6.6-4.4" stroke-width="2.8"/>
      </g>
      <path d="M31.4 10.2l2.6 1.2-1.2 2.6z" fill="#f0c451"/>`
  }
]);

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
 * Baut die Briefmarke als flaches Inline-SVG ohne Maske. Die Zähnung sind
 * Randkreise in Papierfarbe (CSS: `.brieffenster-perf`); das Motiv liegt
 * vollständig im gesicherten Innenfeld. Koordinaten in mm (viewBox 44 × 34).
 * @param {number} index
 * @returns {string}
 */
export function markeSvg(index) {
  const marke = MARKEN[index] ?? MARKEN[0];
  const loecher = [];
  for (let x = 1.5; x <= 42.6; x += 3.1) {
    loecher.push(`<circle cx="${x.toFixed(2)}" cy="1.5" r="1.15"/>`);
    loecher.push(`<circle cx="${x.toFixed(2)}" cy="32.5" r="1.15"/>`);
  }
  for (let y = 1.5; y <= 32.6; y += 3.1) {
    loecher.push(`<circle cx="1.5" cy="${y.toFixed(2)}" r="1.15"/>`);
    loecher.push(`<circle cx="42.5" cy="${y.toFixed(2)}" r="1.15"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" class="brieffenster-marke" viewBox="0 0 44 34" role="button" tabindex="0" aria-label="Briefmarke ${marke.name}">
    <rect x="1.5" y="1.5" width="41" height="31" rx="1.2" fill="#fbfbf4"/>
    <g>
      ${marke.motiv}
      <rect x="3" y="26" width="38" height="4.6" fill="#000" opacity="0.42"/>
      <text x="4.2" y="29.5" font-size="2.6" font-weight="600" fill="#fff" letter-spacing="0.12">DEUTSCHLAND</text>
      <text x="39.8" y="29.7" text-anchor="end" font-size="3.1" font-weight="700" fill="#fff">0,95 €</text>
    </g>
    <g class="brieffenster-perf">${loecher.join('')}</g>
  </svg>`;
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
  const klappe = document.createElement('div');
  klappe.className = 'brieffenster-klappe';
  const stempel = svgKnoten(stempelSvg());
  const rand = document.createElement('div');
  rand.className = 'brieffenster-rand';
  const badge = document.createElement('span');
  badge.className = 'brieffenster-badge';
  badge.hidden = true;

  let markenIndex = 0;
  const marke = svgKnoten(markeSvg(0));
  marke.dataset.motiv = MARKEN[0].id;
  const zeichneMarke = () => {
    const eintrag = MARKEN[markenIndex];
    const neu = svgKnoten(markeSvg(markenIndex));
    /* Nur die Zeichnung tauschen; Klasse, Rolle und Fokus bleiben am Root. */
    marke.replaceChildren(...neu.childNodes);
    marke.dataset.motiv = eintrag.id;
    marke.setAttribute('aria-label', `Briefmarke ${eintrag.name} — klicken zum Wechseln`);
  };
  /** @param {Event} event */
  const wechsleMarke = (event) => {
    event.preventDefault();
    event.stopPropagation();
    markenIndex = (markenIndex + 1) % MARKEN.length;
    zeichneMarke();
  };
  marke.addEventListener('click', wechsleMarke);
  marke.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') wechsleMarke(event);
  });

  overlay.append(flaeche, fenster, klappe, marke, stempel, rand, badge);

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
      wechselTimer = setTimeout(() => { delete overlay.dataset.wechsel; }, 360);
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
    layoutTimer = setTimeout(pruefen, 350);
  };
  const layoutObserver = new MutationObserver(layoutMutation);
  layoutObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-layout'] });

  /* Testbrief generiert: naechstes Motiv, damit die Marke nicht klebt. Das
     eigene Signal feuert auch, wenn `data-testbrief` schon gesetzt war. */
  const testbriefListener = () => {
    markenIndex = (markenIndex + 1) % MARKEN.length;
    zeichneMarke();
  };
  document.addEventListener('dinbrief:testbrief.generated', testbriefListener);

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
    zeichne(document.documentElement.dataset.layout === 'form-a' ? 'form-a' : 'form-b');
    overlay.hidden = false;
    pruefen();
  };
  link.addEventListener('load', bereit, { once: true });
  link.addEventListener('error', bereit, { once: true });

  cleanup = () => {
    observer.disconnect();
    layoutObserver.disconnect();
    document.removeEventListener('dinbrief:testbrief.generated', testbriefListener);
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
