// @ts-check
// @adr [[ADR-JS]]
// @adr [[ADR-EVENT-DRIVEN-ARCHITECTURE]]

/**
 * @file document.js — Konsolidierter Dokumenten- und Editor-Core für DIN-BriefNEO.
 * Bündelt:
 *  1. Native Selection- und Caret-Helfer (W3C Range / TreeWalker)
 *  2. UIProtections (Zeilenlimits, Paste-Flattening, Blockquote-Shortcut, Anlagen-Liste)
 *  3. DraftManager liegt seit 2026-11-08 in `draft-manager.js`.
 */

import {
  EDITABLE_FIELD_SELECTOR,
  readField,
  sanitizeRichText,
  writeField,
} from './draft-model.js';
import { Field } from './field.js';
import { applyMicroTypography } from './format.js';
import { letterState, setMeta } from './state.js';

/* Der Feld-Kern (Sanitizer, Selektor, readField/writeField, istAn) liegt seit
 * D2 in `draft-model.js`, weil ihn auch der Boot-Pfad importieren muss. Die
 * Namen bleiben hier re-exportiert, damit bestehende Importe unverändert
 * funktionieren. */
export { EDITABLE_FIELD_SELECTOR, readField, sanitizeRichText, writeField };

/* =========================================================================================
 * 0.1 MIKRO-TYPOGRAFIE (DIN 5008 § 7.2 & § 8.2)
 * ========================================================================================= */

/**
 * Wendet DIN-5008-Mikrotypografie (geschützte Leerzeichen) auf ein HTML-Element an (§ 7.2 & § 8.2).
 * Traversiert Textknoten sicher via TreeWalker oder setzt textContent bei Plaintext.
 * @param {HTMLElement | Element} element
 * @returns {boolean} true, wenn der Feldwert dabei verändert wurde
 */
export function formatElementMicroTypography(element) {
  if (!element || !(element instanceof HTMLElement)) return false;
  /* Native Felder (Betreff, Anrede, Gruss, Unterschrift, Adressfelder):
     Wert ueber `value` statt TreeWalker - ein <input> hat keine Textknoten
     (Migration 2026-11-12). */
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    const roh = element.value || '';
    const formatiert = applyMicroTypography(roh);
    if (roh !== formatiert) {
      Field.setValue(element, formatiert);
      return true;
    }
    return false;
  }
  if (element.getAttribute('contenteditable') === 'plaintext-only') {
    const raw = element.textContent || '';
    const formatted = applyMicroTypography(raw);
    if (raw !== formatted) {
      Field.setValue(element, formatted);
      return true;
    }
    return false;
  }
  const doc = element.ownerDocument || document;
  const walker = doc.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let geaendert = false;
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if (node.nodeValue) {
      const val = node.nodeValue;
      const formatted = applyMicroTypography(val);
      if (val !== formatted) {
        node.nodeValue = formatted;
        geaendert = true;
      }
    }
  }
  return geaendert;
}

/* =========================================================================================
 * 1. SELECTION & CARET UTILITIES (W3C Standard)
 * ========================================================================================= */

/**
 * Ermittelt den relativen Zeichen-Offset des Carets innerhalb eines Elements.
 * @param {Element} element
 * @returns {number}
 */
export function getCaretCharacterOffset(element) {
  /* Native Felder zuerst: window.getSelection() beschreibt den Caret in einem
     <input> nicht (liefert 0). Seit der Migration 2026-11-12 sind fast alle
     Felder <input> — vorher wurde der Caret dort nie gemerkt (Befund B12/S1).
     type=email/number haben keine Textauswahl, selectionStart ist dann null. */
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    return typeof element.selectionStart === 'number' ? element.selectionStart : 0;
  }
  const selection = element.ownerDocument?.defaultView?.getSelection();
  if (!selection || selection.rangeCount === 0) return 0;
  const range = selection.getRangeAt(0);
  const before = range.cloneRange();
  before.selectNodeContents(element);
  before.setEnd(range.endContainer, range.endOffset);
  return before.toString().length;
}

/**
 * Setzt das Caret präzise an einen Zeichen-Offset innerhalb eines Elements (via TreeWalker).
 * @param {HTMLElement} element
 * @param {number} offset
 */
export function setCaretCharacterOffset(element, offset) {
  element.focus();
  /* Native Felder: setSelectionRange statt Range/TreeWalker. try/catch, weil
     type=email und type=number keine Textauswahl besitzen (InvalidStateError);
     dort bleibt es beim reinen Fokussieren. */
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    try {
      element.setSelectionRange(offset, offset);
    } catch {
      /* Feldtyp ohne Textauswahl: Fokus genuegt */
    }
    return;
  }
  /* offset 0 hiess bisher nur "fokussieren" — dann entscheidet der Browser,
     wo der Caret landet. Fuer contenteditable ein Range am Elementanfang
     (B5-Review 2026-11-12). */
  if (offset <= 0) {
    const docRef = element.ownerDocument;
    const sel = docRef.defaultView?.getSelection();
    if (!sel) return;
    const r = docRef.createRange();
    r.setStart(element, 0);
    r.collapse(true);
    sel.removeAllRanges();
    sel.addRange(r);
    return;
  }
  const documentRef = element.ownerDocument;
  const selection = documentRef.defaultView?.getSelection();
  if (!selection) return;
  const range = documentRef.createRange();
  const walker = documentRef.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let remaining = offset;
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const length = node.textContent?.length || 0;
    if (remaining <= length) {
      range.setStart(node, remaining);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
      return;
    }
    remaining -= length;
  }
  setCaretToEnd(element);
}

/**
 * Platziert das Caret am Ende des Elements.
 * @param {HTMLElement} element
 */
export function setCaretToEnd(element) {
  /* Native Felder: Range am Element funktioniert dort nicht, der Cursor
     springt ans Ende nur ueber setSelectionRange (Migration 2026-11-12). */
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    const ende = element.value.length;
    element.setSelectionRange(ende, ende);
    return;
  }
  const selection = element.ownerDocument.defaultView?.getSelection();
  if (!selection) return;
  const range = element.ownerDocument.createRange();
  range.selectNodeContents(element);
  range.collapse(false);
  selection.removeAllRanges();
  selection.addRange(range);
}

/* =========================================================================================
 * 2. UI PROTECTIONS (Zeilenlimits, Paste-Schutz, Anlagen-Struktur)
 * ========================================================================================= */

/** Fallback-Länge für Einzeiler ohne eigenen Eintrag in FIELD_MAX_LENGTHS. */
const SINGLE_LINE_MAX = 50;

/** Mindestabstand des Carets zum Rand des Scrollbereichs, in Pixeln. */
const CARET_ABSTAND = 8;

/**
 * Letzter gueltiger Stand je Feld, aufgenommen bei `beforeinput`.
 * Grund (A49-Ausnahme, siehe DECISION-LOG 2026-11-12): ein Feld, das die
 * Breite fuellt, darf keine Eingabe mehr annehmen — sonst schiebt der Browser
 * den Text aus dem Feld und das zuerst Geschriebene verschwindet.
 * @type {WeakMap<HTMLElement, {wert: string, start: number, ende: number}>}
 */
const letzterStand = new WeakMap();

const FIELD_MAX_LENGTHS = Object.freeze(/** @type {Record<string, number>} */ ({
  'rucksendeangabe': 85,
  'empfaenger-firma': 50,
  'empfaenger-name': 45,
  'empfaenger-strasse': 45,
  'empfaenger-ort': 45,
  'absender-name': 40,
  'absender-strasse': 40,
  'absender-ort': 40,
  'absender-tel': 30,
  'absender-mail': 40,
  'vermerke': 80,
  'datum': 35,
  'betreff': 140,
  'anrede': 70,
  'grussformel': 45,
  'unterschrift': 45,
  'fuss-firma': 60,
  'fuss-sitz': 40,
  'fuss-gericht': 60,
  'fuss-hrb': 30,
  'fuss-vorstand': 60,
  'fuss-gf': 60,
  'fuss-stnr': 30,
  'fuss-ustid': 20,
  'fuss-bank': 40,
  'fuss-iban': 34,
  'fuss-bic': 11,
  'fuss-anschrift': 60
}));

/* Blockelemente, die im Brief als eigene Zeile stehen. Alles andere gilt als
   inline und darf in einem Absatz bleiben. */
const BLOCK_ELEMENTE = new Set([
  'P', 'DIV', 'BLOCKQUOTE', 'UL', 'OL', 'LI', 'TABLE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'PRE', 'HR',
]);

/**
 * @param {Node | null} knoten
 * @returns {boolean} true fuer Text und Inline-Elemente (b, i, span, …)
 */
function istInline(knoten) {
  if (!knoten) return false;
  if (knoten.nodeType === Node.TEXT_NODE) return true;
  if (knoten.nodeType !== Node.ELEMENT_NODE) return false;
  return !BLOCK_ELEMENTE.has(/** @type {Element} */ (knoten).nodeName);
}

/**
 * Rich-Text-Light: Schaltet Zitat (<blockquote>) im Text per W3C Range API um.
 * Öffentlich, weil die Sidebar-Toolbar denselben Weg nutzt wie Ctrl+Q —
 * die native formatBlock-Variante ist per A52 gesperrt und erzeugt zudem <p>.
 *
 * Regel (Nutzer, 2026-12-04): zitiert wird die **ganze Zeile**, also jeder
 * Absatz, den die Auswahl berührt — nicht die markierten Zeichen. Zeichen-
 * genau zu zitieren zerschneidet Absätze: <p><blockquote>…</blockquote>rest</p>
 * ist ungültiges HTML, der Parser repariert es beim Laden zu leeren <p>-Resten,
 * und bei mehrfachem Drücken stapelten sich leere Zitate. Mit ganzen Absätzen
 * ist der Umbau umkehrbar: <p> rein, <p> raus, gleiche Struktur.
 * @param {HTMLElement} textEl
 */
export function toggleBlockquote(textEl) {
  const selection = window.getSelection();
  if (!selection?.anchorNode || !textEl.contains(selection.anchorNode)) return;

  const elem = selection.anchorNode instanceof Element ? selection.anchorNode : selection.anchorNode.parentElement;
  const bq = elem ? elem.closest('blockquote') : null;

  if (bq && textEl.contains(bq)) {
    rueckbauZitat(textEl, bq, selection);
    return;
  }

  if (selection.rangeCount === 0) return;
  const range = selection.getRangeAt(0);

  /* Die berührten Absätze sammeln: vom Block des Auswahlanfangs bis zum Block
     des Auswahlendes, auf der Ebene der direkten Kinder von #text. */
  const anfang = kindBeiStart(range, textEl) ?? kindBeiEnde(range, textEl);
  const endeBlock = kindBeiEnde(range, textEl) ?? anfang;

  if (anfang && endeBlock && anfang.parentNode === textEl) {
    const bloecke = [];
    /** @type {Node | null} */
    let knoten = anfang;
    while (knoten) {
      bloecke.push(knoten);
      if (knoten === endeBlock) break;
      knoten = knoten.nextSibling;
    }
    const zitat = document.createElement('blockquote');
    textEl.insertBefore(zitat, anfang);
    for (const block of bloecke) zitat.appendChild(block);
    const neueRange = document.createRange();
    neueRange.selectNodeContents(zitat);
    selection.removeAllRanges();
    selection.addRange(neueRange);
  } else {
    /* Kein Absatz im Spiel (Cursor direkt auf Leisten-Ebene): ein leeres
       Zitat an der Cursorposition, wie bisher. */
    const zitat = document.createElement('blockquote');
    zitat.appendChild(document.createElement('br'));
    range.insertNode(zitat);
    const neueRange = document.createRange();
    neueRange.selectNodeContents(zitat);
    selection.removeAllRanges();
    selection.addRange(neueRange);
  }

  textEl.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * Hebt ein Zitat auf: die Absätze wandern zurück auf Leisten-Ebene, die
 * Auswahl bleibt auf ihnen stehen — damit der nächste Klick wieder zitiert
 * und nicht ein leeres Zitat anhängt.
 * @param {HTMLElement} textEl
 * @param {Element} bq
 * @param {Selection} selection
 */
function rueckbauZitat(textEl, bq, selection) {
  const parent = bq.parentNode;
  if (!parent) return;
  const erster = bq.firstChild;
  const letzter = bq.lastChild;

  while (bq.firstChild) parent.insertBefore(bq.firstChild, bq);
  bq.remove();

  /* Reste früherer zeichengenauer Zitate: nackter Text auf Leisten-Ebene
     bekommt seinen Absatz zurück. Blöcke (ein <p> pro zitierter Zeile)
     bleiben, wie sie sind. */
  if (parent === textEl && istInline(erster)) {
    const lauf = [];
    let knoten = erster;
    while (knoten && istInline(knoten)) {
      lauf.push(knoten);
      knoten = knoten.nextSibling;
    }
    if (lauf.length > 0) {
      const absatz = document.createElement('p');
      parent.insertBefore(absatz, lauf[0]);
      for (const k of lauf) absatz.appendChild(k);
    }
  }

  /* Range erst NACH dem Verschieben: jedes replaceChild/remove zieht Ranges,
     die vorher auf die Kinder zeigten, auf den Entfernungspunkt zusammen. */
  if (erster && letzter && erster.parentNode && letzter.parentNode) {
    const zurueck = document.createRange();
    zurueck.setStartBefore(erster);
    zurueck.setEndAfter(letzter);
    selection.removeAllRanges();
    selection.addRange(zurueck);
  }
  textEl.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * Das direkte Kind von `textEl`, in dem der Knoten steckt (Absatz, Zitat, …).
 * @param {Node} knoten
 * @param {HTMLElement} textEl
 * @returns {Node | null}
 */
function blockEbene(knoten, textEl) {
  if (knoten === textEl) return null;
  let el = knoten.nodeType === Node.ELEMENT_NODE ? /** @type {Element} */ (knoten) : knoten.parentElement;
  while (el && el.parentNode !== textEl) el = el.parentElement;
  return el && el.parentNode === textEl ? el : null;
}

/**
 * Das Kind von textEl, an dem die Auswahl beginnt. Der Rand einer Range kann
 * auf textEl selbst liegen (`setStartBefore(absatz)`); dann steht der Knoten
 * hinter dem Offset.
 * @param {Range} range
 * @param {HTMLElement} textEl
 * @returns {Node | null}
 */
function kindBeiStart(range, textEl) {
  if (range.startContainer === textEl) return textEl.childNodes[range.startOffset] || null;
  return blockEbene(range.startContainer, textEl);
}

/**
 * Das Kind von textEl, an dem die Auswahl endet. Bei einer Grenze auf textEl
 * ist das der Knoten VOR dem Offset.
 * @param {Range} range
 * @param {HTMLElement} textEl
 * @returns {Node | null}
 */
function kindBeiEnde(range, textEl) {
  if (range.endContainer === textEl) return textEl.childNodes[range.endOffset - 1] || null;
  return blockEbene(range.endContainer, textEl);
}

/**
 * Findet das nächste Vorfahren-Element mit dem gesuchten Tag.
 * @param {Node | null} node
 * @param {'b' | 'i'} tagName
 * @param {HTMLElement} boundary
 * @returns {Element | null}
 */
function findAncestor(node, tagName, boundary) {
  const aliases = tagName === 'b' ? ['B', 'STRONG'] : ['I', 'EM'];
  let el = node instanceof Element ? node : node?.parentElement;
  while (el && el !== boundary) {
    if (aliases.includes(el.tagName)) return el;
    el = el.parentElement;
  }
  return null;
}

/**
 * Wickelt die aktuelle Selektion in <tagName> oder entpackt sie wieder.
 * Range-API, A52-konform: kein nativer Editing-Befehl, keine Zustandsabfrage.
 * @param {HTMLElement} textEl
 * @param {'b' | 'i'} tagName
 */
export function toggleInlineFormat(textEl, tagName) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return;
  if (!sel.anchorNode || !textEl.contains(sel.anchorNode)) return;

  /* Kollabierter Cursor: nichts tun. Der Test auf einen Vorfahren muesste sonst
   * das ganze <b>/<i> entpacken, in dem der Cursor steht — und "Fett-Modus fuer
   * das naechste Zeichen" ist bewusst nicht gebaut. */
  if (sel.isCollapsed) return;

  const existing = findAncestor(sel.anchorNode, tagName, textEl);

  if (existing) {
    const parent = existing.parentNode;
    if (!parent) return;
    while (existing.firstChild) parent.insertBefore(existing.firstChild, existing);
    parent.removeChild(existing);
    parent.normalize();
  } else {
    const range = sel.getRangeAt(0);
    const wrapper = document.createElement(tagName);
    try {
      range.surroundContents(wrapper);
    } catch {
      /* Range ueberspannt mehrere Knoten oder ragt in ein Nachbarelement:
       * dann extrahieren und einsetzen statt umschliessen. */
      wrapper.appendChild(range.extractContents());
      range.insertNode(wrapper);
    }
    sel.removeAllRanges();
    const newRange = document.createRange();
    newRange.selectNodeContents(wrapper);
    sel.addRange(newRange);
  }

  textEl.normalize();
  textEl.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * Spiegelt den Formatierungszustand an die drei Sidebar-Buttons.
 *
 * Nur Anzeige: welcher Stil an der Cursorposition schon gesetzt ist. Die
 * Knoepfe bleiben immer bedienbar. Eine Sperre (`disabled`, bis etwas
 * markiert ist) stand hier vom 2026-12-03 bis zum selben Tag und ist wieder
 * raus — sie hat die Leiste blass aussehen lassen wie ein Defekt.
 */
export function syncFormatState() {
  const textEl = document.getElementById('text');
  if (!textEl) return;
  const bold = /** @type {HTMLButtonElement | null} */ (document.getElementById('btn-bold'));
  const italic = /** @type {HTMLButtonElement | null} */ (document.getElementById('btn-italic'));
  const quote = /** @type {HTMLButtonElement | null} */ (document.getElementById('btn-quote'));
  if (!bold || !italic || !quote) return;

  const sel = window.getSelection();
  const anchorNode = sel && sel.rangeCount > 0 ? sel.anchorNode : null;
  const inText = Boolean(anchorNode && textEl.contains(anchorNode));

  /* Keine Zustandsabfrage (A52): der Zustand wird am DOM abgelesen. */
  const el = inText && anchorNode ? (anchorNode instanceof Element ? anchorNode : anchorNode.parentElement) : null;
  bold.setAttribute('aria-pressed', String(Boolean(el?.closest('b, strong'))));
  italic.setAttribute('aria-pressed', String(Boolean(el?.closest('i, em'))));
  quote.setAttribute('aria-pressed', String(Boolean(el?.closest('blockquote'))));
}

/** Verdrahtet Fokus-, Blur- und Selection-Sync. Aufruf aus main.js. */
export function initFormatSync() {
  const textEl = document.getElementById('text');
  if (!textEl) return;
  textEl.addEventListener('focus', syncFormatState);
  textEl.addEventListener('blur', syncFormatState);
  document.addEventListener('selectionchange', syncFormatState);
  syncFormatState();
}

export class UIProtections {
  /** Drossel fuer die Screenreader-Ansage (einmal pro 1,5 s reicht). */
  #letzteVollMeldung = 0;

  constructor() {
    /** @type {HTMLElement | null} */
    this.text = document.getElementById('text');
    this.initialized = false;
  }

  init() {
    if (this.initialized) return;
    this.enforceLineLimits();
    this.setupPrintProtection();
    this.setupCaretSichtbarkeit();
    this.initialized = true;
  }

  /**
   * Haelt den Caret nach einer Eingabe im Blick (Befund 2026-12-02).
   *
   * Chromium scrollt nach jedem Tastendruck den Caret per „reveal“ in Sicht.
   * Im Briefkern (`#kern`) ist der Text ein Multi-Column-Container: der
   * Caret steht oft in einem Textlauf, der ueber mehrere Spalten fragmentiert
   * ist. Chromium nimmt dann das Rechteck des ERSTEN Fragments und springt
   * seitenweise nach oben — der Nutzer loescht ein Zeichen und sieht plotzlich
   * eine ganz andere Seite (gemeldet: Sprung bis zu vier Seiten).
   *
   * Der Sprung passiert NACH dem input-Event (gemessen 2026-12-02: im Handler
   * ist `scrollTop` noch richtig, erst der naechste Frame steht falsch). Also
   * wird im naechsten Frame die Position von vorher wiederhergestellt.
   *
   * Komfortzone: Bleibt der Caret dabei zwischen 20 % und 80 % der Hoehe,
   * bleibt das Blatt stehen (Papier scrollt nicht). Laeuft er darueber hinaus,
   * wird er einmal auf die Mitte gezogen — ruhiges Blatt, Caret nie am Rand.
   */
  setupCaretSichtbarkeit() {
    this.text?.addEventListener('input', (event) => this.#halteCaretImBlick(event));
  }

  /**
   * @param {Event} event
   */
  #halteCaretImBlick(event) {
    const text = this.text;
    const scroller = text?.closest('#viewport');
    if (!text || !scroller || event.target !== text) return;
    /* IME: waehrend der Komposition ist der sichtbare Text ein Zwischenstand. */
    if (event instanceof InputEvent && event.isComposing) return;

    const topVorher = scroller.scrollTop;
    /* requestAnimationFrame statt setTimeout: der falsche Sprung wird sonst
       einen Frame lang sichtbar, weil die Korrektur erst nach dem Paint kaeme. */
    window.requestAnimationFrame(() => {
      const rechteck = this.#caretRechteck(text);
      if (!rechteck) return;
      const kasten = scroller.getBoundingClientRect();
      /* Y-Position im Scrollinhalt — unabhaengig von der aktuellen Scrollage. */
      const imInhalt = rechteck.top - kasten.top + scroller.scrollTop;
      const hoehe = scroller.clientHeight;
      /* Komfortzone (2026-12-02): solange der Caret zwischen 20 % und 80 % der
         Hoehe steht, bleibt das Blatt stehen — Papier scrollt nicht. Laeuft er
         darueber hinaus (oder ganz heraus), wird er einmal auf die Mitte
         gezogen. Die Mitte liegt innerhalb der Zone, deshalb schwingt nichts. */
      const rand = Math.max(CARET_ABSTAND, hoehe * 0.2);
      const position = imInhalt - topVorher;
      let ziel = topVorher;
      if (position < rand || position > hoehe - rand) ziel = imInhalt - hoehe / 2;
      const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      ziel = Math.min(Math.max(0, ziel), max);
      if (Math.abs(ziel - scroller.scrollTop) >= 1) scroller.scrollTop = ziel;
    });
  }

  /**
   * Client-Rechteck des Carets. `null`, wenn der Caret nicht in diesem Feld
   * steht oder die Auswahl kein messbares Rechteck hat.
   * @param {HTMLElement} text
   * @returns {DOMRect | null}
   */
  #caretRechteck(text) {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || !selection.anchorNode) return null;
    if (!text.contains(selection.anchorNode)) return null;
    const range = selection.getRangeAt(0).cloneRange();
    range.collapse(true);
    const rects = range.getClientRects();
    const rechteck = rects.length > 0 ? rects[0] : range.getBoundingClientRect();
    if (!rechteck) return null;
    return rechteck.height > 0 || rechteck.width > 0 ? rechteck : null;
  }

  setupPrintProtection() {
    window.addEventListener('beforeprint', () => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      this.#normalisiereAbsaetze();
      document.querySelectorAll('[contenteditable], input[data-atom], textarea[data-feldtyp]').forEach((el) => {
        formatElementMicroTypography(el);
      });
    });
  }

  enforceLineLimits() {
    const root = document.querySelector('din-blatt') || document;

    root.addEventListener('keydown', (e) => this.#handleDocumentKeydown(e));
    root.addEventListener('beforeinput', (e) => this.#handleFormatShortcuts(e));
    root.addEventListener('paste', (e) => this.#handleDocumentPaste(e));
    root.addEventListener('input', (e) => this.#handleInputLimit(e));
    root.addEventListener('focusout', (e) => {
      const target = e.target instanceof Element
        ? e.target.closest('[contenteditable], input[data-atom], textarea[data-feldtyp]')
        : null;
      if (target instanceof HTMLElement) {
        formatElementMicroTypography(target);
        if (target.id === 'text') this.#normalisiereAbsaetze();
      }
    });
  }

  /**
   * Alle `contenteditable`-Regeln an einer Stelle: Umbruchschutz, Rich-Text-
   * Shortcuts und DIN-5008-Verbote. Als benannte Methode testbar.
   * @param {Event} event
   */
  #handleDocumentKeydown(event) {
    const keyboardEvent = /** @type {KeyboardEvent} */ (event);

    /* Betreff ist ein <textarea> (2026-12-02), damit er umbricht und
       mitwaechst. Als <input> war ein Absatzumbruch konstruktiv unmoeglich;
       das bleibt so — der Betreff ist EIN logischer Absatz, Umbrueche macht
       nur das Layout. IME-Enter (Kompositionsende) darf nicht abgefangen
       werden. */
    if (!keyboardEvent.isComposing
        && keyboardEvent.target instanceof HTMLElement
        && keyboardEvent.target.id === 'betreff'
        && keyboardEvent.key === 'Enter') {
      keyboardEvent.preventDefault();
      return;
    }

    const target = keyboardEvent.target instanceof Element ? keyboardEvent.target.closest('[contenteditable]') : null;
    if (!target || !(target instanceof HTMLElement)) return;

    // Rich-Text-Light: Blockquote-Shortcut (Ctrl+Q / Cmd+Q) für Text
    if (target.id === 'text' && (keyboardEvent.ctrlKey || keyboardEvent.metaKey) && keyboardEvent.key.toLowerCase() === 'q') {
      keyboardEvent.preventDefault();
      toggleBlockquote(target);
      return;
    }

    // DIN 5008 13.1: Keine Unterstreichung — Ctrl+U / Cmd+U blockieren
    if ((keyboardEvent.ctrlKey || keyboardEvent.metaKey) && keyboardEvent.key.toLowerCase() === 'u') {
      keyboardEvent.preventDefault();
      return;
    }

    if (keyboardEvent.key !== 'Enter') return;
    if (target.dataset.feldtyp?.includes('mehrzeilig')) return;

    if (target.dataset.feldtyp?.includes('zweizeilig')) {
      if (this.#istZweizeiligVoll(target)) keyboardEvent.preventDefault();
      return;
    }

    // Nur den Umbruch blockieren. Das Weiterspringen übernimmt der Browser
    // über die Tab-Reihenfolge (DOM-Order), kein nachgebautes Formularverhalten.
    keyboardEvent.preventDefault();
  }

  /**
   * Zweizeilig-Guard: textContent kennt weder <br> noch <div> als Umbruch (B41).
   * Gezählt werden alle drei Formen, ohne Layout-Read (innerText würde A49 verletzen).
   * @param {HTMLElement} target
   * @returns {boolean}
   */
  #istZweizeiligVoll(target) {
    const textUmbruch = Field.getValue(target).split('\n').length - 1;
    const harteUmbruch = target.querySelectorAll('br').length;
    const blockUmbruch = target.querySelectorAll(':scope > div, :scope > p').length;
    return textUmbruch + harteUmbruch + blockUmbruch >= 1;
  }

  /**
   * Wandelt eingefuegten/GETIPPTEN Fliesstext in Absatz-Elemente um.
   *
   * Warum: `#text` hat `white-space: pre-line`. Zwei Zeilenumbrueche ergeben
   * dort eine VOLLE Leerzeile (4,5 mm), waehrend die Generator-Absaetze als
   * `<p>` nur den Absatzabstand (2,9 mm) bekommen. Derselbe Brief sah je nach
   * Herkunft des Textes unterschiedlich aus (gemeldet 2026-11-12: "der Abstand
   * ist ja eine komplette Zeile").
   *
   * Laeuft beim Verlassen des Feldes, nicht bei jedem Tastendruck — sonst
   * wuerde das Umschreiben den Cursor verschieben.
   */
  #normalisiereAbsaetze() {
    const text = this.text;
    if (!text) return;
    /* Nur reiner Text: sobald Absaetze/Zitate da sind, ist alles gut. */
    if (text.querySelector('p, blockquote, ul, ol')) return;
    /* Reine Blockstruktur (Enter erzeugt <div>): Inhalt verschieben, damit
       Fett/Kursiv erhalten bleibt - kein Neuaufbau aus Text. */
    const kinder = [...text.children];
    const bloecke = kinder.filter((k) => k.tagName === 'DIV' || k.tagName === 'P');
    if (bloecke.length > 0 && bloecke.length === kinder.length) {
      for (const block of bloecke) {
        if (block.tagName === 'P') continue;
        const p = document.createElement('p');
        p.append(...block.childNodes);
        block.replaceWith(p);
      }
      if (document.activeElement === text) setCaretToEnd(text);
      text.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }

    /* Text mit Leerzeilen: nur anfassen, wenn ausser <br> nichts drin ist -
       sonst ginge Inline-Formatierung verloren. */
    if (kinder.some((k) => k.tagName !== 'BR')) return;
    const roh = this.#textMitUmbruechen(text);
    if (!roh.includes('\n\n')) return;

    const absaetze = roh.split(/\n{2,}/).map((a) => a.trim()).filter((a) => a.length > 0);
    if (absaetze.length < 2) return;

    const hatteFokus = document.activeElement === text;
    text.replaceChildren(
      ...absaetze.map((absatz) => {
        const p = document.createElement('p');
        const zeilen = absatz.split('\n');
        zeilen.forEach((zeile, i) => {
          if (i > 0) p.appendChild(document.createElement('br'));
          p.appendChild(document.createTextNode(zeile));
        });
        return p;
      })
    );
    if (hatteFokus) setCaretToEnd(text);
    text.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /**
   * Text mit Absatz-Umbruechen aus dem DOM — ohne `innerText`.
   *
   * `innerText` wuerde rendern (Layout-Read, A49-Naehe) und Biome verbietet es.
   * Fuer unsere Zwecke reicht die Struktur: `<br>` ist ein Zeilenumbruch,
   * ein Blockknoten (`div`, `p`, `li`, `blockquote`) ist ein Absatz und
   * bekommt eine Leerzeile als Trenner.
   * @param {HTMLElement} wurzel
   * @returns {string}
   */
  #textMitUmbruechen(wurzel) {
    let aus = '';
    /** @param {Node} knoten */
    const gehe = (knoten) => {
      for (const kind of knoten.childNodes) {
        if (kind.nodeType === Node.TEXT_NODE) {
          aus += kind.nodeValue ?? '';
          continue;
        }
        if (!(kind instanceof HTMLElement)) continue;
        if (kind.tagName === 'BR') {
          aus += '\n';
          continue;
        }
        const istBlock = ['DIV', 'P', 'LI', 'BLOCKQUOTE'].includes(kind.tagName);
        if (istBlock && aus && !aus.endsWith('\n\n')) aus += '\n\n';
        gehe(kind);
        if (istBlock && !aus.endsWith('\n\n')) aus += '\n\n';
      }
    };
    gehe(wurzel);
    return aus;
  }

  /**
   * DIN 5008 13.1: Unterstreichung blockieren; sonst nur durchreichen.
   * Enthaelt die Eingabe-Sperre bei voller Feldbreite und den Absatz-Aufraeumer
   * fuer #text.
   * @param {Event} event
   */
  #handleFormatShortcuts(event) {
    const inputEvent = /** @type {InputEvent} */ (event);
    if (inputEvent.inputType === 'formatUnderline') {
      inputEvent.preventDefault();
      return;
    }

    /* Absaetze: nach Einfuegen oder einem Absatzumbruch einmal aufraeumen
       (nicht bei jedem Zeichen - innerText kostet Layout). Steht VOR der
       input/textarea-Pruefung: #text ist ein contenteditable. */
    if (inputEvent.target instanceof HTMLElement && inputEvent.target.id === 'text'
        && ['insertFromPaste', 'insertParagraph', 'insertLineBreak'].includes(inputEvent.inputType ?? '')) {
      /* setTimeout statt requestAnimationFrame: in Hintergrund-Tabs wird rAF
         gedrosselt, dann bliebe der Text unnormalisiert (gemessen 2026-11-12). */
      window.setTimeout(() => this.#normalisiereAbsaetze(), 0);
    }

    /* A49-Ausnahme (DECISION-LOG 2026-11-12): Feldbreite ist die Grenze.
       Was drin steht, bleibt drin; der Text wird nicht aus dem Feld geschoben. */
    const ziel = inputEvent.target;
    if (!(ziel instanceof HTMLInputElement || ziel instanceof HTMLTextAreaElement)) return;

    letzterStand.set(ziel, {
      wert: ziel.value,
      start: ziel.selectionStart ?? 0,
      ende: ziel.selectionEnd ?? 0
    });

    if (!(inputEvent.inputType ?? '').startsWith('insert')) return;
    /* Auswahl ersetzen ist erlaubt - das kuerzt den Text, statt ihn zu schieben. */
    const hatAuswahl = (ziel.selectionStart ?? 0) !== (ziel.selectionEnd ?? 0);
    if (!hatAuswahl && this.#istVoll(ziel)) {
      inputEvent.preventDefault();
      this.#meldeVoll(ziel);
    }
  }

  /**
   * „Feld voll": kurzer optischer Stopp und eine Ansage fuer Screenreader.
   * Bewusst kein Toast (Nutzerwunsch 2026-11-12) — das Feld selbst zeigt den
   * Stopp: roter Rahmen plus 180-ms-Ruckeln, danach wieder normal.
   * @param {HTMLElement} feld
   */
  #meldeVoll(feld) {
    feld.setAttribute('data-voll', 'true');
    /* Attribut nach kurzer Zeit wegnehmen: so startet der naechste Versuch die
       Animation neu. Timeout statt animationend, damit auch
       prefers-reduced-motion (keine Animation) den Rahmen wieder abraeumt. */
    window.setTimeout(() => feld.removeAttribute('data-voll'), 450);

    /* performance.now(): die Legacy-Datums-API ist per A48/TM1 verboten. */
    const jetzt = performance.now();
    if (jetzt - this.#letzteVollMeldung < 1500) return;
    this.#letzteVollMeldung = jetzt;
    try {
      if (typeof document.ariaNotify === 'function') {
        document.ariaNotify('Feld voll, kein Platz mehr', { priority: 'normal' });
      }
    } catch {
      /* Experimentelle API darf den Eingabepfad nie blockieren. */
    }
  }

  /**
   * Text passt nicht mehr in die Feldbreite.
   * `scrollWidth > clientWidth` ist die einzige verlaessliche Messung: eine
   * Zeichen-Maximallaenge scheitert an der 2,6-fachen Breitenspanne zwischen
   * "i" und "R" (gemessen 2026-11-12: 624px Feld = 140x i, aber 53x R).
   * @param {HTMLElement} feld
   * @returns {boolean}
   */
  #istVoll(feld) {
    return feld.scrollWidth > feld.clientWidth + 1;
  }

  /**
   * Paste: Mehrzeiliges in Einzeiler einebnen, Zweizeiler begrenzen, im
   * Fließtext Plaintext mit erhaltenen Umbrüchen einsetzen.
   * @param {Event} event
   */
  #handleDocumentPaste(event) {
    const clipboardEvent = /** @type {ClipboardEvent} */ (event);
    const ziel = clipboardEvent.target instanceof HTMLElement ? clipboardEvent.target : null;

    const clipboardData = clipboardEvent.clipboardData || /** @type {any} */ (clipboardEvent).originalEvent?.clipboardData;
    const pastedText = clipboardData ? clipboardData.getData('text/plain') : '';
    if (!pastedText) return;

    /* Betreff ist ein <textarea>: der Browser wuerde Zeilenumbrueche
       ungefiltert uebernehmen. Bei einem <input> hat er sie frueher selbst zu
       Leerzeichen geglaettet — das stellen wir hier her. */
    if (ziel?.id === 'betreff' && ziel instanceof HTMLTextAreaElement) {
      clipboardEvent.preventDefault();
      this.#fuegeInTextareaEin(ziel, pastedText.replace(/[\r\n]+/g, ' '));
      return;
    }

    const target = clipboardEvent.target instanceof Element ? clipboardEvent.target.closest('[contenteditable]') : null;
    if (!target || !(target instanceof HTMLElement)) return;

    // Rich-Text-Light: Plaintext-Paste im Text erhält Zeilenumbrüche, streift aber fremdes HTML/CSS ab
    if (target.id === 'text') {
      clipboardEvent.preventDefault();
      const selection = window.getSelection();
      if (!selection?.rangeCount) return;
      const range = selection.getRangeAt(0);
      range.deleteContents();

      const lines = pastedText.split(/\r?\n/);
      const fragment = document.createDocumentFragment();
      for (const [i, line] of lines.entries()) {
        if (i > 0) fragment.appendChild(document.createElement('br'));
        if (line) fragment.appendChild(document.createTextNode(line));
      }
      const lastChild = fragment.lastChild;
      range.insertNode(fragment);
      if (lastChild) {
        range.setStartAfter(lastChild);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      target.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }

    if (target.dataset.feldtyp?.includes('mehrzeilig')) return;

    // Einzeiler & Zweizeiler (plaintext-only): Umbrüche glätten, wenn nötig
    const isSingleLine = target.classList.contains('single-line');
    const isTwoLine = target.dataset.feldtyp?.includes('zweizeilig');

    if (isSingleLine && /[\r\n]/.test(pastedText)) {
      clipboardEvent.preventDefault();
      this.#insertPlainTextAtCursor(pastedText.replace(/[\r\n]+/g, ' '), target);
    } else if (isTwoLine && pastedText.split(/\r?\n/).length > 2) {
      clipboardEvent.preventDefault();
      const twoLines = pastedText.split(/\r?\n/).slice(0, 2).join('\n');
      this.#insertPlainTextAtCursor(twoLines, target);
    }
  }

  /**
   * Fügt Plaintext an der aktuellen Cursorposition ein (Law A52 konform via Selection API).
   * @param {string} textToInsert
   * @param {HTMLElement} target
   */
  #insertPlainTextAtCursor(textToInsert, target) {
    const selection = window.getSelection();
    if (!selection?.rangeCount) return;
    selection.deleteFromDocument();
    const node = document.createTextNode(textToInsert);
    selection.getRangeAt(0).insertNode(node);
    selection.collapseToEnd();
    target.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /**
   * Fuegt Text an der Caretposition eines nativen <textarea> ein.
   *
   * Die Selection-API kennt den Caret in Formularfeldern nicht (sie liefert
   * dort ein leeres Range) — deshalb `selectionStart`/`selectionEnd`.
   * `maxlength` greift nur bei Tastatureingaben; ein programmatisches
   * Einfuegen umgeht es, deshalb wird die Grenze hier mitgezogen.
   * @param {HTMLTextAreaElement} feld
   * @param {string} text
   */
  #fuegeInTextareaEin(feld, text) {
    const wert = feld.value;
    const start = feld.selectionStart ?? wert.length;
    const ende = feld.selectionEnd ?? start;
    const max = FIELD_MAX_LENGTHS[feld.id] ?? 0;
    const platz = max > 0 ? Math.max(0, max - (wert.length - (ende - start))) : text.length;
    const einzufuegen = text.slice(0, platz);
    feld.value = wert.slice(0, start) + einzufuegen + wert.slice(ende);
    const position = start + einzufuegen.length;
    feld.setSelectionRange(position, position);
    feld.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /**
   * Längenbegrenzung beim direkten Tippen auf Einzeilern.
   * @param {Event} event
   */
  #handleInputLimit(event) {
    const target = event.target instanceof Element
      ? event.target.closest('[contenteditable], input[data-atom]')
      : null;
    if (!target || !(target instanceof HTMLElement)) return;
    if (target.id === 'text') return; // Haupttext bleibt flexibel
    /* Absicht statt Wert: der Nutzer setzt das Datum selbst (ersetzt
       data-dirty; Persistenz bleibt `datum__dirty`, s. state.toWire). */
    if (target.id === 'datum') setMeta(letterState, 'datum', { userSet: true });

    const maxLimit = FIELD_MAX_LENGTHS[target.id] || (target.classList.contains('single-line') ? SINGLE_LINE_MAX : 0);

    /* 1) Zeichen-Deckel.
       Field.getValue statt textContent: der Selektor oben verspricht
       input[data-atom], dort ist textContent immer leer und das Limit griff nie
       (B5-Review 2026-11-12). */
    if (maxLimit > 0) {
      const text = Field.getValue(target);
      if (text.length > maxLimit) {
        const gekuerzt = text.substring(0, maxLimit);
        Field.setValue(target, gekuerzt);
        if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
          target.setSelectionRange(gekuerzt.length, gekuerzt.length);
        }
      }
    }

    /* 2) Breiten-Deckel (A49-Ausnahme): ein Zeichen, das nicht mehr passt,
       wird zurueckgenommen. Sonst scrollt das Feld und der Anfang verschwindet. */
    if ((target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) && this.#istVoll(target)) {
      const alt = letzterStand.get(target);
      if (alt) {
        Field.setValue(target, alt.wert);
        target.setSelectionRange(alt.start, alt.ende);
        this.#meldeVoll(target);
      }
    }
  }

  destroy() {}
}

/* =========================================================================================
 * 3. DRAFT COLLECTION (Feldwerte einsammeln, Selektor, Laengenlimits)
 *    DraftManager selbst liegt in draft-manager.js.
 * ========================================================================================= */

/**
 * Die IDs, die collectDraft() tatsächlich einsammelt (gleiche Allowlist:
 * contenteditable, textarea[data-feldtyp], input[data-atom]; Systemwerte nur
 * #datum). SSoT für den gebundenen Feldsatz des Zustands.
 * @param {Document | Element} [root]
 * @returns {string[]}
 */
export function draftFieldIds(root = document) {
  /** @type {string[]} */
  const ids = [];
  root.querySelectorAll('[contenteditable], textarea[data-feldtyp], input[data-atom]').forEach((elem) => {
    if (!elem.id || (elem.getAttribute('data-feldtyp') === 'systemwert' && elem.id !== 'datum')) return;
    ids.push(elem.id);
  });
  return ids;
}

/**
 * Sammelt den aktuellen Zustand aller editierbaren Felder direkt aus dem Live-DOM.
 * Rich-Text-Felder werden vor der Ausgabe mit sanitizeRichText abgesichert.
 * @returns {Record<string, string | boolean>}
 */
export function collectDraft() {
  /** @type {Record<string, string | boolean>} */
  const draft = {};

  if (typeof document === 'undefined') return draft;

  document.querySelectorAll('[contenteditable], textarea[data-feldtyp], input[data-atom]').forEach(elem => {
    // #datum ist ein Systemwert, den der Nutzer bewusst aendern darf (Befund 1.2).
    // Der Anlagentext wird immer gespeichert, auch bei ausgeschaltetem Toggle (1.3) -
    // sonst ist er nach dem naechsten Reload endgueltig weg.
    if (!elem.id || (elem.getAttribute('data-feldtyp') === 'systemwert' && elem.id !== 'datum')) return;
    draft[elem.id] = readField(elem);

    /* Herkunft eines gespiegelten Feldes ("auto"/"manuell") mitnehmen, damit
     * sie Undo/Redo und den Draft-Reload ueberlebt (E1, 2026-11-12). Seit D1
     * liegt sie im Zustand- Meta, nicht mehr in einem DOM-Attribut. */
    const quelle = letterState.meta[elem.id]?.herkunft;
    if (quelle) draft[`${elem.id}__quelle`] = quelle;
  });

  document.querySelectorAll('select[data-speichern]').forEach(elem => {
    const sel = /** @type {HTMLSelectElement} */ (elem);
    if (sel.id) draft[sel.id] = sel.value;
  });

  /* Absicht statt Wert: `meta.datum.userSet` sagt „der Nutzer hat das Datum
   * gesetzt". Ohne diesen Schluessel ist nach dem Reload nicht mehr
   * entscheidbar, ob "1. März 2020" getippt wurde oder ob dort noch der
   * Tagesstand vom letzten Speichern steht (F5, Batch 05). Additiv: alte
   * Entwuerfe ohne den Schluessel verhalten sich wie bisher. */
  if (letterState.meta.datum?.userSet) draft.datum__dirty = true;

  const anlagenSwitch = /** @type {HTMLInputElement | null} */ (document.getElementById('toggle-anlagen'));
  if (anlagenSwitch) {
    draft['toggle-anlagen'] = anlagenSwitch.checked;
  }

  const fussSwitch = /** @type {HTMLInputElement | null} */ (document.getElementById('toggle-fuss'));
  if (fussSwitch) {
    draft['toggle-fuss'] = fussSwitch.checked;
  }

  return draft;
}
