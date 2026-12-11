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
  return {
    /* Sichtfenster relativ zum Briefblatt (= absoluter Prüfrahmen). */
    leftMm: 20,
    topMm: anschriftTopMm,
    widthMm: 90,
    heightMm: 45,
    radiusMm: 4,
    /* Feste Fensterlage im Umschlag und die daraus folgende Umschlagkante. */
    fensterTopMm,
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
  frankierung.textContent = 'Porto';
  const rand = document.createElement('div');
  rand.className = 'brieffenster-rand';
  const badge = document.createElement('span');
  badge.className = 'brieffenster-badge';
  badge.hidden = true;
  envelope.append(flaeche, fenster, klappe, frankierung, rand);
  overlay.append(envelope, badge);
  blatt.append(overlay);

  /** @param {string} form */
  const zeichne = (form) => {
    const f = fensterGeometrie(form);
    overlay.dataset.form = form;
    /* Das Fenster ist im Umschlag fix (20/15 mm); der ganze Umschlag wandert
       mit der Form, damit das Fenster auf dem Anschriftfeld sitzt. */
    overlay.style.top = `${f.umschlagTopMm}mm`;
    overlay.style.setProperty('--bf-win-left', `${f.leftMm}mm`);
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
  const rucksende = document.getElementById('rucksendeangabe');
  if (rucksende) rucksende.addEventListener('input', pruefen);
  if (anschrift) anschrift.addEventListener('input', pruefen);
  window.addEventListener('resize', pruefen, { passive: true });
  pruefen();

  cleanup = () => {
    observer.disconnect();
    layoutObserver.disconnect();
    clearTimeout(layoutTimer);
    rucksende?.removeEventListener('input', pruefen);
    anschrift?.removeEventListener('input', pruefen);
    window.removeEventListener('resize', pruefen);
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
