// @ts-check
// @adr [[ADR-JS]]

/**
 * @file vorlagen.js — Brief-Vorlagen als Popover-Dropdown (#48).
 * Öffnen/Schließen/Esc/Light-Dismiss macht der Browser (popover +
 * Invoker Commands), ohne eine Zeile JS. JS nur für den einen
 * unvermeidbaren Schritt: gewählte Vorlage ins Blatt übernehmen —
 * nie still überschreibend, Platzhalter als <mark> erkennbar.
 * Inhalte stehen als <template> in vorlagen.html, nicht als JS-Strings.
 */

import { entferneBefehl, haengeStylesheetEin, registriereBefehl, zeigeWennGestylt } from '../../js/core.js';
import { applyValue } from '../../js/state-binding.js';

const PANEL_ID = 'addon-vorlagen';
const POPOVER_ID = 'addon-vorlagen-popover';
const CSS_ID = 'addon-vorlagen-css';
const FELDER = ['betreff', 'anrede', 'text', 'grussformel'];

/** @type {(() => void) | null} */
let cleanup = null;

/** Entfernt Panel, Popover, Stylesheet und Befehl. */
export function dispose() {
  if (cleanup) cleanup();
}

/**
 * Liest die Vorlagen aus den <template>-Elementen (reine Datenextraktion,
 * testbar ohne Übernahme).
 * @param {Document} doc
 * @returns {{ id: string, titel: string, felder: Record<string, string> }[]}
 */
export function leseVorlagen(doc) {
  return [...doc.querySelectorAll('template[data-vorlage]')].map((el) => {
    const tpl = /** @type {HTMLTemplateElement} */ (el);
    const felder = /** @type {Record<string, string>} */ ({});
    for (const feld of FELDER) {
      felder[feld] = tpl.content.querySelector(`[data-feld="${feld}"]`)?.textContent?.trim() ?? '';
    }
    return { id: tpl.dataset.vorlage ?? '', titel: tpl.dataset.titel ?? '', felder };
  });
}

/**
 * Platzhalter [so] als <mark> erkennbar machen; Rest wird escaped.
 * @param {string} text
 * @returns {string} HTML für einen Absatz
 */
export function markierePlatzhalter(text) {
  const escaped = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return escaped.replace(/\[([^\]]+)\]/g, '<mark class="vorlage-platzhalter">[$1]</mark>');
}

/** @returns {boolean} true, wenn Betreff/Text/Gruß schon Inhalt tragen */
function briefHatInhalt() {
  return FELDER.some((feld) => (document.getElementById(feld)?.textContent ?? '').trim().length > 0);
}

/**
 * @param {{ signal?: AbortSignal }} [ctx]
 * @returns {Promise<() => void>}
 */
export async function activate(ctx = {}) {
  dispose();
  if (typeof document === 'undefined') return () => {};

  const stil = haengeStylesheetEin(CSS_ID, new URL('./vorlagen.css', import.meta.url).href);
  const antwort = await fetch(new URL('./vorlagen.html', import.meta.url));
  const vorlagen = leseVorlagen(new DOMParser().parseFromString(await antwort.text(), 'text/html'));

  const panel = document.createElement('section');
  panel.id = PANEL_ID;
  panel.hidden = true;
  zeigeWennGestylt(panel, stil);
  panel.className = 'vorlagen-panel nicht-drucken';

  const knopf = document.createElement('button');
  knopf.type = 'button';
  knopf.className = 'btn w-full';
  knopf.textContent = 'Vorlage wählen';
  /* Deklarativ: Öffnen/Schließen/Esc/Light-Dismiss ohne JS (#48). */
  knopf.setAttribute('commandfor', POPOVER_ID);
  knopf.setAttribute('command', 'toggle-popover');

  const popover = document.createElement('div');
  popover.id = POPOVER_ID;
  popover.setAttribute('popover', '');
  popover.className = 'vorlagen-popover nicht-drucken';

  const liste = document.createElement('div');
  liste.className = 'vorlagen-liste';
  for (const vorlage of vorlagen) {
    const eintrag = document.createElement('button');
    eintrag.type = 'button';
    eintrag.className = 'btn w-full';
    eintrag.textContent = vorlage.titel;
    eintrag.setAttribute('commandfor', POPOVER_ID);
    eintrag.setAttribute('command', '--vorlage-waehlen');
    eintrag.dataset.vorlage = vorlage.id;
    liste.append(eintrag);
  }

  const bestaetigung = document.createElement('div');
  bestaetigung.className = 'vorlagen-bestaetigung';
  bestaetigung.hidden = true;
  const frage = document.createElement('p');
  frage.textContent = 'Vorhandenen Betreff/Text/Gruß durch die Vorlage ersetzen?';
  const ja = document.createElement('button');
  ja.type = 'button';
  ja.className = 'btn';
  ja.textContent = 'Ersetzen';
  ja.setAttribute('commandfor', POPOVER_ID);
  ja.setAttribute('command', '--vorlage-ersetzen');
  const nein = document.createElement('button');
  nein.type = 'button';
  nein.className = 'btn';
  nein.textContent = 'Abbrechen';
  nein.setAttribute('commandfor', POPOVER_ID);
  nein.setAttribute('command', 'hide-popover');
  bestaetigung.append(frage, ja, nein);
  popover.append(liste, bestaetigung);

  /** @type {{ felder: Record<string, string> } | null} */
  let ausstehend = null;
  const uebernehme = (/** @type {Record<string, string>} */ felder) => {
    applyValue('betreff', felder.betreff, 'addon');
    applyValue('anrede', felder.anrede, 'addon');
    applyValue('text', `<p>${markierePlatzhalter(felder.text)}</p>`, 'addon');
    applyValue('grussformel', felder.grussformel, 'addon');
    popover.hidePopover();
  };
  registriereBefehl('vorlage-waehlen', (quelle) => {
    const vorlage = vorlagen.find((v) => v.id === quelle?.dataset.vorlage);
    if (!vorlage) return;
    if (briefHatInhalt()) {
      /* Kein stilles Überschreiben: erst Bestätigung im selben Popover. */
      ausstehend = vorlage;
      liste.hidden = true;
      bestaetigung.hidden = false;
    } else {
      uebernehme(vorlage.felder);
    }
  });
  registriereBefehl('vorlage-ersetzen', () => {
    if (ausstehend) uebernehme(ausstehend.felder);
    ausstehend = null;
    liste.hidden = false;
    bestaetigung.hidden = true;
  });

  panel.append(knopf, popover);
  document.body.append(panel);

  cleanup = () => {
    entferneBefehl('vorlage-waehlen');
    entferneBefehl('vorlage-ersetzen');
    panel.remove();
    document.getElementById(CSS_ID)?.remove();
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
  if (action === 'dispose') {
    dispose();
    return true;
  }
  return false;
}
