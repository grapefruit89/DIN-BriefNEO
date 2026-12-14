// @ts-check
// @adr [[ADR-JS]]

/**
 * @file website/addons/fokusmodus/fokusmodus.js
 * =============================================================================
 * Fokus-Modus & Zen-Modus Addon (iA-Writer-Philosophie)
 *
 * Zwei wählbare Stufen:
 * 1. "aus": Keine visuellen Eingriffe.
 * 2. "absatz": Nur der aktuell bearbeitete Absatz / Block leuchtet mit 100%,
 *    alle anderen Absätze treten sanft in den Hintergrund (28% Opacity).
 * Sowie optional Zen-Modus: Seitenleiste verblasst beim Tippen dezent.
 * =============================================================================
 */

let currentMode = 'aus';
let zenEnabled = false;
/** Erst nach dem CSS-Load darf der Fokus-Zustand sichtbar werden (kein FOUC). */
let stylesheetReady = false;
/** @type {ReturnType<typeof setTimeout> | null} */
let typingTimer = null;
/** @type {(() => void) | null} */
let cleanupFn = null;

const LINK_ID = 'addon-fokusmodus-css';

/**
 * Injeziert das Addon-Stylesheet isoliert in den Head, falls noch nicht vorhanden.
 */
function ensureStylesheet() {
  if (document.getElementById(LINK_ID)) return;
  const link = document.createElement('link');
  link.id = LINK_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./fokusmodus.css', import.meta.url).href;
  link.addEventListener(
    'load',
    () => {
      if (document.getElementById(LINK_ID) !== link) return;
      stylesheetReady = true;
      applyState();
    },
    { once: true },
  );
  document.head.appendChild(link);
}

/**
 * Entfernt das Addon-Stylesheet rückstandslos.
 */
function removeStylesheet() {
  const link = document.getElementById(LINK_ID);
  if (link) link.remove();
  stylesheetReady = false;
}

/**
 * Aktualisiert die .fokus-aktiv Klasse auf dem aktiven Paragraphen in #text.
 * Wichtig: Wenn der aktive Absatz derselbe bleibt (beim normalen Tippen),
 * erfolgt KEINE DOM-Mutation (verhindert Text-Stauchung und Re-Layout).
 */
function updateParagraphFocus() {
  if (currentMode === 'aus' || !stylesheetReady) return;

  const sel = window.getSelection();
  const textContainer = document.getElementById('text');
  if (!textContainer) return;

  const node = sel?.anchorNode;
  const isInside = Boolean(node && textContainer.contains(node));

  let target = null;
  if (isInside && node) {
    let curr = node.nodeType === Node.ELEMENT_NODE ? /** @type {Element} */ (node) : node.parentElement;
    while (curr && curr.parentElement !== textContainer && curr !== textContainer) {
      curr = curr.parentElement;
    }
    if (curr && curr !== textContainer) {
      target = curr;
    }
  }

  const currentAktiv = textContainer.querySelector('.fokus-aktiv');
  if (currentAktiv === target) {
    return;
  }

  if (currentAktiv) currentAktiv.classList.remove('fokus-aktiv');
  if (target) target.classList.add('fokus-aktiv');
}

/**
 * Schreibt den aktuellen Modus ins DOM: `din-blatt[data-fokus]`,
 * `body[data-fokus-aktiv]`, `body[data-zen]`, `is-typing` und die
 * `.fokus-aktiv`-Klasse. Einzige Stelle, die diese Zustände setzt oder
 * entfernt; die Aufrufer aendern nur `currentMode`/`zenEnabled`.
 * @param {{ reset?: boolean }} [optionen] reset entfernt alles (dispose).
 */
function applyState({ reset = false } = {}) {
  /* Vor dem CSS-Load bleibt das Blatt unberuehrt: sonst dimmt der Zustand
     nach dem Laden sichtbar nach (FOUC). Beim Reset immer aufraeumen. */
  if (!stylesheetReady && !reset) return;
  const fokusAktiv = !reset && currentMode !== 'aus';
  const zenAktiv = !reset && zenEnabled;

  const blatt = document.querySelector('din-blatt');
  if (blatt) {
    if (fokusAktiv) blatt.setAttribute('data-fokus', currentMode);
    else blatt.removeAttribute('data-fokus');
  }

  if (fokusAktiv) document.body.setAttribute('data-fokus-aktiv', 'true');
  else document.body.removeAttribute('data-fokus-aktiv');

  if (zenAktiv) document.body.setAttribute('data-zen', 'true');
  else document.body.removeAttribute('data-zen');

  /* is-typing gehoert zum Zen-Tippen. Ohne Fokus oder ohne Zen darf der
     Blur nicht weiterlaufen (die alten Resets entfernten es dort). */
  if (!fokusAktiv || !zenAktiv) document.body.classList.remove('is-typing');

  const textContainer = document.getElementById('text');
  if (textContainer) {
    textContainer.querySelectorAll('.fokus-aktiv').forEach((el) => {
      el.classList.remove('fokus-aktiv');
    });
  }
  if (fokusAktiv) updateParagraphFocus();
}

/**
 * Aktiviert das Addon mit sauberem Lebenszyklus.
 * @param {{ signal?: AbortSignal }} [ctx]
 * @returns {Promise<() => void>}
 */
export async function activate(ctx = {}) {
  /* Idempotent: ein zweiter activate()-Aufruf (z. B. nach dem Race in
     addons.js oder nach einem Re-Mount) darf die window/document-Listener
     nicht doppelt registrieren. dispose() raeumt die alte Runde ab. */
  dispose();
  ensureStylesheet();
  applyState();

  const seitenleiste = document.getElementById('seitenleiste');

  // Zen-Modus Listener
  /** @param {Event} e */
  const onUserTyping = (e) => {
    if (!zenEnabled) return;
    const target = /** @type {Element | null} */ (e.target);
    if (target?.closest?.('#text')) {
      document.body.classList.add('is-typing');
      if (typingTimer) clearTimeout(typingTimer);
      typingTimer = setTimeout(() => {
        document.body.classList.remove('is-typing');
      }, 1600);
    }
  };

  const onPointerEnter = () => {
    document.body.classList.remove('is-typing');
  };

  const onSelectionChange = () => {
    updateParagraphFocus();
  };

  window.addEventListener('keydown', onUserTyping, { passive: true });
  window.addEventListener('input', onUserTyping, { passive: true });
  seitenleiste?.addEventListener('pointerenter', onPointerEnter, { passive: true });
  document.addEventListener('selectionchange', onSelectionChange, { passive: true });
  document.addEventListener('click', onSelectionChange, { passive: true });

  /* Heisst bewusst nicht `dispose`: der Modul-Export gleichen Namens wird am
     Anfang von activate() aufgerufen, und ein lokales `const dispose` wuerde
     diesen Aufruf in die Temporal Dead Zone ziehen. */
  const aufraeumen = () => {
    window.removeEventListener('keydown', onUserTyping);
    window.removeEventListener('input', onUserTyping);
    seitenleiste?.removeEventListener('pointerenter', onPointerEnter);
    document.removeEventListener('selectionchange', onSelectionChange);
    document.removeEventListener('click', onSelectionChange);
    if (typingTimer) clearTimeout(typingTimer);
    applyState({ reset: true });
    removeStylesheet();
  };

  if (ctx?.signal) {
    ctx.signal.addEventListener('abort', aufraeumen, { once: true });
  }

  cleanupFn = aufraeumen;
  return aufraeumen;
}

/**
 * Universeller run()-Vertrag für Aktionsaufrufe.
 * @param {string} action
 * @param {any} [arg]
 * @param {any} [_ctx]
 */
export async function run(action, arg, _ctx = {}) {
  if (action === 'setFokus' || action === 'toggle') {
    const aktiv = Boolean(arg);
    currentMode = aktiv ? 'absatz' : 'aus';
    zenEnabled = aktiv;
    if (aktiv) ensureStylesheet();
    applyState();
    return aktiv;
  }

  if (action === 'setMode') {
    currentMode = arg === 'aus' ? 'aus' : 'absatz';
    if (currentMode !== 'aus') ensureStylesheet();
    applyState();
    return currentMode;
  }

  if (action === 'setZen') {
    zenEnabled = Boolean(arg);
    if (zenEnabled) ensureStylesheet();
    applyState();
    return zenEnabled;
  }

  if (action === 'dispose') {
    if (cleanupFn) cleanupFn();
    return true;
  }

  return false;
}

export function dispose() {
  if (cleanupFn) cleanupFn();
  /* Die Referenz muss weg: sonst zeigt sie nach dem Abraeumen auf einen
     disposed Zustand, und ein zweiter Aufruf liefe erneut durch. */
  cleanupFn = null;
}
