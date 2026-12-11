// @ts-check
// @adr [[ADR-JS]]

/**
 * @file brieffenster.js — DIN-Lang-Umschlag-Vorschau (WYSIWYG, Form A/B).
 * Zeichnet einen maßstabsgetreuen Umschlag (220 × 110 mm) über den gefalteten
 * Briefkopf; das 90 × 45 mm große Sichtfenster gibt Rücksendezeile,
 * Vermerkzone und Empfängeranschrift frei. Reine Geometrie + Passungsprüfung;
 * DOM nur in activate().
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
 * Das Fenster sitzt im Umschlag FEST bei 20 mm / 15 mm (90 × 45 mm, 4 mm
 * Radius); nur der Umschlag wandert mit der Form, damit das Fenster über dem
 * Anschriftfeld liegt (DIN 678 / Wickelfaltung).
 * @param {'form-a' | 'form-b' | string} [form]
 */
export function fensterGeometrie(form = 'form-b') {
  /* Anschriftfeld-Oberkante aus base.css (SSoT): 28,9 mm (Form A) /
     45,8 mm (Form B). Der Umschlag beginnt 15 mm über dem Fenster, also bei
     13,9 / 30,8 mm; das Fenster selbst bleibt im Umschlag immer bei 15 mm. */
  const anschriftTopMm = form === 'form-a' ? 28.9 : 45.8;
  const fensterTopMm = 15;
  const umschlagLeftMm = -5;
  /* Der 220-mm-Umschlag liegt mittig auf dem 210-mm-Blatt. Damit das
     Anschriftfeld (25..110 mm) vollstaendig im 90-mm-Fenster bleibt, sitzt
     das Fenster 25 mm (= 20 mm Blattkante) von der Umschlagkante: 5 mm des
     Ueberstands liegen links vor dem Fenster. */
  const fensterLeftImUmschlagMm = 20 - umschlagLeftMm;
  return {
    /* Sichtfenster relativ zum Briefblatt (= absoluter Prüfrahmen). */
    leftMm: 20,
    topMm: anschriftTopMm,
    widthMm: 90,
    heightMm: 45,
    radiusMm: 4,
    /* Feste Fensterlage im Umschlag und die daraus folgende Umschlagkante.
       220 mm Umschlag auf 210 mm Blatt = 5 mm Ueberstand je Seite. */
    fensterTopMm,
    fensterLeftImUmschlagMm,
    umschlagLeftMm,
    umschlagTopMm: Number((anschriftTopMm - fensterTopMm).toFixed(2)),
    rueckTopMm: 5,
    rueckHeightMm: 17.7,
    rightMm: 110,
    bottomMm: anschriftTopMm + 45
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
 * aus einer Maske (weisse Flaeche minus Randloecher), das Fenster bleibt
 * blickdicht. Klick auf die Marke wechselt das Motiv; der Testbrief dreht
 * ebenfalls weiter.
 */

/** @typedef {{ id: string, name: string, motiv: string }} Marke */

/** @type {readonly Marke[]} */
const MARKEN = Object.freeze([
  {
    id: 'ark-reaktor',
    name: 'Ark-Reaktor',
    motiv: `
      <rect x="2.2" y="2.2" width="39.6" height="29.6" fill="#6f1111"/>
      <g stroke="#f0c451" fill="none" stroke-width="0.5" opacity="0.9">
        <circle cx="22" cy="15.4" r="9.4"/>
        <circle cx="22" cy="15.4" r="7.2"/>
        <path d="M22 4.6v3M22 23.2v3M9.6 15.4h3M31.4 15.4h3M13.4 6.8l2 2M30.6 22l-2-2M30.6 6.8l-2 2M13.4 22l2-2"/>
      </g>
      <circle cx="22" cy="15.4" r="4.7" fill="#f0c451"/>
      <circle cx="22" cy="15.4" r="2.7" fill="#ff4b2b"/>
      <circle cx="22" cy="15.4" r="1.1" fill="#ffe9a8"/>`
  },
  {
    id: 'capsule-corp',
    name: 'Capsule Corp',
    motiv: `
      <rect x="2.2" y="2.2" width="39.6" height="29.6" fill="#0d5d68"/>
      <g transform="rotate(-20 22 15)">
        <rect x="12.5" y="11" width="19" height="8" rx="4" fill="#f1fbff"/>
        <path d="M16.5 11h4v8h-4a4 4 0 0 1 0-8Z" fill="#ffd34d"/>
      </g>
      <text x="22" y="27.4" text-anchor="middle" font-size="2.9" font-weight="700" fill="#eafcff" letter-spacing="0.25">CAPSULE CORP</text>`
  },
  {
    id: 'weisser-baum',
    name: 'Weißer Baum',
    motiv: `
      <rect x="2.2" y="2.2" width="39.6" height="29.6" fill="#0f3446"/>
      <circle cx="33.4" cy="8.6" r="3.6" fill="#f4ecd8" opacity="0.92"/>
      <g stroke="#f8f4e8" stroke-width="1.15" fill="none" stroke-linecap="round">
        <path d="M22 30.8V16"/>
        <path d="M22 21.5 15.6 15M22 21.5 28.4 15M22 18.5l-4.4-5M22 18.5l4.4-5M22 26l-6.6-5M22 26l6.6-5"/>
      </g>
      <circle cx="22" cy="13.6" r="1.9" fill="#f8f4e8"/>`
  },
  {
    id: 'posthorn',
    name: 'Klassisches Posthorn',
    motiv: `
      <rect x="2.2" y="2.2" width="39.6" height="29.6" fill="#1b2f6b"/>
      <g fill="none" stroke="#f0c451" stroke-width="1.5" stroke-linecap="round">
        <circle cx="16.4" cy="18.4" r="5.4"/>
        <path d="M21.4 15.4c5.2-3.6 8.8-2 9.8 1.6 1 3.6-.8 6.6-3.6 7.4"/>
        <path d="M27.4 24.4c2.8 0.2 5.2-1.4 6.6-4.4" stroke-width="2.8"/>
      </g>
      <path d="M31.4 11.2l2.6 1.2-1.2 2.6z" fill="#f0c451"/>`
  }
]);

/** @type {number} */
let markenSerie = 0;

/**
 * Parst ein SVG-Markup zu einem echten Knoten (kein schreibendes innerHTML,
 * Katalog A61). Der Parser laeuft im SVG-Namensraum.
 * @param {string} markup
 * @returns {SVGElement}
 */
function svgKnoten(markup) {
  const doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
  return /** @type {SVGElement} */ (/** @type {unknown} */ (doc.documentElement));
}

/**
 * Baut die Briefmarke als Inline-SVG: Zahnung per Maske, Wertaufdruck und
 * das gewaehlte Motiv. Alle Koordinaten in Millimetern (viewBox 44 × 34).
 * @param {number} index
 * @param {string} uid
 * @returns {string}
 */
export function markeSvg(index, uid = 'bf-marke') {
  const marke = MARKEN[index] ?? MARKEN[0];
  const loecher = [];
  for (let x = 1.5; x <= 42.6; x += 3.1) {
    loecher.push(`<circle cx="${x.toFixed(2)}" cy="0" r="1.2" fill="#000"/>`);
    loecher.push(`<circle cx="${x.toFixed(2)}" cy="34" r="1.2" fill="#000"/>`);
  }
  for (let y = 1.5; y <= 32.6; y += 3.1) {
    loecher.push(`<circle cx="0" cy="${y.toFixed(2)}" r="1.2" fill="#000"/>`);
    loecher.push(`<circle cx="44" cy="${y.toFixed(2)}" r="1.2" fill="#000"/>`);
  }
  return `<svg class="brieffenster-marke-svg" viewBox="0 0 44 34" role="img" aria-label="Briefmarke ${marke.name}">
    <defs>
      <mask id="${uid}-perf" maskUnits="userSpaceOnUse" x="0" y="0" width="44" height="34">
        <rect width="44" height="34" fill="#fff"/>
        ${loecher.join('')}
      </mask>
      <clipPath id="${uid}-innen"><rect x="2.2" y="2.2" width="39.6" height="29.6" rx="0.7"/></clipPath>
    </defs>
    <rect width="44" height="34" fill="#fbfbf4" mask="url(#${uid}-perf)"/>
    <g clip-path="url(#${uid}-innen)">
      ${marke.motiv}
      <rect x="2.2" y="26.8" width="39.6" height="5" fill="#000" opacity="0.45"/>
      <text x="4.2" y="30.4" font-size="2.6" font-weight="600" fill="#fff" letter-spacing="0.12">DEUTSCHLAND</text>
      <text x="39.8" y="30.6" text-anchor="end" font-size="3.1" font-weight="700" fill="#fff">0,95 €</text>
    </g>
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
  return `<svg class="brieffenster-stempel-svg" viewBox="0 0 64 28" aria-hidden="true">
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

  if (!document.getElementById(LINK_ID)) {
    const link = document.createElement('link');
    link.id = LINK_ID;
    link.rel = 'stylesheet';
    link.href = new URL('./brieffenster.css', import.meta.url).href;
    document.head.append(link);
  }

  const blatt = /** @type {HTMLElement | null} */ (document.querySelector('din-blatt'));
  if (!blatt) return () => {};
  const overlay = document.createElement('div');
  overlay.id = OVERLAY_ID;
  overlay.className = 'brieffenster-overlay';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.style.width = `${UMSCHLAG.widthMm}mm`;
  overlay.style.height = `${UMSCHLAG.heightMm}mm`;

  /* Eine blickdichte Papierflaeche mit echtem 4-mm-Stanzfenster. Die Maske
     schneidet das Fenster exakt bei 20/15 mm (90 × 45 mm) aus; dadurch bleibt
     kein Betreff durchscheinen und die Ecken sind rund. */
  const envelope = document.createElement('div');
  envelope.className = 'brieffenster-envelope';
  const flaeche = document.createElement('div');
  flaeche.className = 'brieffenster-flaeche';
  const fenster = document.createElement('div');
  fenster.className = 'brieffenster-fenster';
  const klappe = document.createElement('div');
  klappe.className = 'brieffenster-klappe';
  const frankierung = document.createElement('div');
  frankierung.className = 'brieffenster-frankierung';
  const marke = document.createElement('button');
  marke.type = 'button';
  marke.className = 'brieffenster-marke';
  marke.title = 'Briefmarke wechseln';
  const stempel = document.createElement('div');
  stempel.className = 'brieffenster-stempel';
  stempel.replaceChildren(svgKnoten(stempelSvg()));
  const uid = `bf-marke-${++markenSerie}`;
  let markenIndex = 0;
  const zeichneMarke = () => {
    const m = MARKEN[markenIndex];
    marke.dataset.motiv = m.id;
    marke.replaceChildren(svgKnoten(markeSvg(markenIndex, uid)));
    marke.setAttribute('aria-label', `Briefmarke ${m.name} — klicken zum Wechseln`);
  };
  marke.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    markenIndex = (markenIndex + 1) % MARKEN.length;
    zeichneMarke();
  });
  zeichneMarke();
  frankierung.append(marke, stempel);
  const rand = document.createElement('div');
  rand.className = 'brieffenster-rand';
  const badge = document.createElement('span');
  badge.className = 'brieffenster-badge';
  badge.hidden = true;
  envelope.append(flaeche, fenster, klappe, frankierung, rand);
  overlay.append(envelope, badge);
  blatt.append(overlay);
  /* Eingetuetet: alles ausser Anschriftfeld und Umschlag verschwindet, damit
     keine Blattkante und keine Folgeseite unter dem Umschlag herausschaut. */
  blatt.classList.add('brieffenster-eingetuetet');

  /** @param {string} form */
  const zeichne = (form) => {
    const f = fensterGeometrie(form);
    overlay.dataset.form = form;
    /* Das Fenster ist im Umschlag fix (20/15 mm); der ganze Umschlag wandert
       mit der Form, damit das Fenster auf dem Anschriftfeld sitzt, und liegt
       horizontal mittig (220 mm auf 210 mm = je 5 mm Ueberstand). */
    overlay.style.left = `${f.umschlagLeftMm}mm`;
    overlay.style.top = `${f.umschlagTopMm}mm`;
    overlay.style.setProperty('--bf-win-left', `${f.fensterLeftImUmschlagMm}mm`);
    overlay.style.setProperty('--bf-win-top', `${f.fensterTopMm}mm`);
    overlay.style.setProperty('--bf-win-width', `${f.widthMm}mm`);
    overlay.style.setProperty('--bf-win-height', `${f.heightMm}mm`);
    overlay.style.setProperty('--bf-win-radius', `${f.radiusMm}mm`);
  };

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

  cleanup = () => {
    observer.disconnect();
    layoutObserver.disconnect();
    document.removeEventListener('dinbrief:testbrief.generated', testbriefListener);
    clearTimeout(layoutTimer);
    rucksende?.removeEventListener('input', pruefen);
    anschrift?.removeEventListener('input', pruefen);
    window.removeEventListener('resize', pruefen);
    blatt.classList.remove('brieffenster-eingetuetet');
    overlay.remove();
    document.getElementById(LINK_ID)?.remove();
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
