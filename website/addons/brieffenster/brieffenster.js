// @ts-check
// @adr [[ADR-JS]]

/**
 * @file brieffenster.js — DIN-5008-Sichtfenster (Form A/B) als Röntgen-Overlay.
 * Reine Geometrie + Passungsprüfung; DOM nur in activate().
 */

const LINK_ID = 'addon-brieffenster-css';
const OVERLAY_ID = 'addon-brieffenster-overlay';

/**
 * Sichtfenster-Geometrie in Millimetern für DIN lang (DL, 220 × 110 mm).
 * @param {'form-a' | 'form-b' | string} [form]
 */
export function fensterGeometrie(form = 'form-b') {
  const topMm = form === 'form-a' ? 27 : 45;
  return {
    leftMm: 20,
    topMm,
    widthMm: 90,
    heightMm: 45,
    rueckTopMm: 5,
    rueckHeightMm: 17.7,
    rightMm: 110,
    bottomMm: topMm + 45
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
  const trenn = document.createElement('div');
  trenn.className = 'brieffenster-trenn';
  const badge = document.createElement('span');
  badge.className = 'brieffenster-badge';
  badge.hidden = true;
  overlay.append(trenn, badge);
  blatt.append(overlay);

  /** @param {string} form */
  const zeichne = (form) => {
    const f = fensterGeometrie(form);
    overlay.style.left = `${(f.leftMm / 210) * 100}%`;
    overlay.style.top = `${(f.topMm / 297) * 100}%`;
    overlay.style.width = `${(f.widthMm / 210) * 100}%`;
    overlay.style.height = `${(f.heightMm / 297) * 100}%`;
    trenn.style.top = `${(f.rueckHeightMm / 45) * 100}%`;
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
  const rucksende = document.getElementById('rucksendeangabe');
  if (rucksende) rucksende.addEventListener('input', pruefen);
  if (anschrift) anschrift.addEventListener('input', pruefen);
  window.addEventListener('resize', pruefen, { passive: true });
  pruefen();

  cleanup = () => {
    observer.disconnect();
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
