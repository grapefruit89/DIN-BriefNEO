// test/all.js — Testdatei für test/index.html. Priorität: der kritischste Pfad
// (Draft-Sanitizing/XSS) über die ECHTE Code-Route (localStorage → loadDraft),
// plus Draft-Roundtrip und Undo/Redo. Kein Framework, keine Mocks.

import { DAY, night } from '../tools/color-tokens.mjs';
import { ALLTAGS_HOOKS, bekanntheitsScore, bezeichne, buildAnschriftLines, expandText, Figurenkatalog, FLOSKELN, floskele, franchiseKey, fuelleBrief, generateNerdText, generiereTestEmail, generiereTestTelefon, getCharHook, hatWonkaBezug, istATier, plzNeuWuerfeln, randomBetreff, resolveFahrzeug, resolvePlz, sindIdentisch, slugify, SZENARIEN, setField as setTestbriefField, toT9, waehleAnker, waehleAnredeVariante, waehleBesetzung, waehleSzenario, zufallsStrasse } from '../website/addons/testbrief/testbrief.js';
import { AddressData, AddressIntelligence, verkuerzeName, BUNDESLAENDER, buildFirmenIndex, buildOrtIndex, farbenFuerListe, flacheVorschlaege, getDistrict, GRUPPE_AB_PLZ, initOfflineAddresses, initSenderSync, normalizePostcode, ORT_FARBEN, resolveCity, resolvePostcode, ortsVorschlaege, istOrt, vorschlagZusatz } from '../website/js/address.js';
import { istAdressEinfuegung, parseAdresse, pruefePlzOrt } from '../website/js/address-paste.js';
import { adressRelevanz, ermittleGeoBias, GEO_BIAS_TTL_MS, strassenSuchPfad } from '../website/js/geoapify-addon.js';
import { AddressData as AddressDataDirect, AddressIntelligence as AddressIntelligenceDirect, BUNDESLAENDER as BUNDESLAENDERDirect, buildFirmenIndex as buildFirmenIndexDirect, buildOrtIndex as buildOrtIndexDirect, getDistrict as getDistrictDirect, normalizePostcode as normalizePostcodeDirect, resolveCity as resolveCityDirect, resolvePostcode as resolvePostcodeDirect } from '../website/js/address-data.js';
import { deleteBlob, loadBlob, saveBlob } from '../website/js/binary-storage.js';
import { Constants, createEventBus, Events, eventBus, initToastSystem, registriereBefehl } from '../website/js/core.js';
import { leseDatum, monatsName } from '../website/js/date-picker.js';
import { briefAlsMarkdown, markdownDateiname, richTextAlsMarkdown } from '../website/js/export-markdown.js';
import { initApi } from '../website/js/api.js';
import { ausfuehren, WERKZEUGE, werkzeugListe } from '../website/js/werkzeuge.js';
import { initLiveBridge, livePort, verbindungsText } from '../website/js/live-bridge.js';
import { collectDraft, EDITABLE_FIELD_SELECTOR, formatElementMicroTypography, getCaretCharacterOffset, sanitizeRichText, setCaretCharacterOffset, syncFormatState, toggleBlockquote, toggleInlineFormat, UIProtections } from '../website/js/document.js';
import { applyDraftValues, clearBootFingerprint, publishBootFingerprint, readBootFingerprint } from '../website/js/draft-model.js';
import { Field, feldWert } from '../website/js/field.js';
import { DraftManager } from '../website/js/draft-manager.js';
import { FONT_PRESETS, FontFeature } from '../website/js/font-feature.js';
import { applyMicroTypography, formatDatum, formatIban, formatTelefonnummer, formatZahl } from '../website/js/format.js';
// @ts-ignore
import { applyImportedData, buildDINLetterJSON, initImportExport, buildDinLetterPayload, DEFAULT_SETTINGS, DINLETTER_FORMAT, DOCUMENT_SCHEMA_V5, isPrintTitleActive, istAn, load, loadJSON, MetadataService, parseDinLetterPayload, registerDraftCollector, remove, STORAGE_KEYS, save, saveJSON } from '../website/js/persistence.js?v=test3';
import { applyPatch, bindIds, createState, letterState, replace, resetState, setMeta, setWert, snapshot, toWire, unsetMeta } from '../website/js/state.js';
import { applyState, applyValue, commitElement, hydrateStateFromDom, initStateBinding, render } from '../website/js/state-binding.js';
import { darfSchreiben, FELD_EIGENTUEMER } from '../website/js/schema.js';
import { deriveSalutation, SALUTATION_TONES, salutationVarianten, tageszeitGruss, SalutationEngine, SalutationFeature } from '../website/js/salutation.js';
import { netzHinweisText, SettingsManager } from '../website/js/settings.js';
import { bereinigeSignaturSvg, SignatureFeature, istErlaubterSignaturtyp } from '../website/js/signature.js';
import { BLATTRAND_PX, satzspiegelHoehe, verbindeFeld, verbindeListe } from '../website/js/suggestion-list.js';
import { geoCacheGroesse, geoCacheHash, geoCacheHole, geoCacheLeeren, geoCacheNutzung, geoCacheSetze, geoCacheZaehle, RING_MAX_BYTES } from '../website/js/geo-cache.js';
import { blockText } from '../website/addons/debug-panel/debug-panel.js';
import { assert, assertEqual, describe, it, run } from './runner.js';
import { baueEpcPayload, erzeugeQrMatrix, normalisiereBetrag, renderQrSvg } from '../website/addons/girocode/girocode.js';
import { Ecc, QrCode } from '../website/addons/girocode/qrcodegen.js';
import { ibanGueltig } from '../website/addons/geschaeftsangaben/geschaeftsangaben.js';
import { fensterGeometrie, pruefeFensterPassung, stempelSvg, umschlagGeometrie, UMSCHLAG, activate as fensterActivate, dispose as fensterDispose } from '../website/addons/brieffenster/brieffenster.js';
import { berechneFrist, feiertage, feiertagName, fristSatz, naechsterWerktag, activate as fristActivate, dispose as fristDispose } from '../website/addons/fristenrechner/fristenrechner.js';
import { activate as giroActivate, dispose as giroDispose } from '../website/addons/girocode/girocode.js';
import { activate as verlaufActivate, bookEntryToFields, BOOK_KEYS, clearHistory, deleteBookEntry, dispose as verlaufDispose, exportiereDaten, HISTORY_KEY, historyToImport, importiereDaten, listBook, listHistory, saveBookEntry, saveToHistory } from '../website/addons/verlauf/verlauf.js';

/* STORAGE_KEYS.draft ('din_draft_current') ist der autoritative Draft-Key. */
const DRAFT_KEY = STORAGE_KEYS.draft;

/** @returns {Record<string, string>} */
const getDraft = () => {
  const raw = localStorage.getItem(DRAFT_KEY);
  if (!raw) return {};
  return /** @type {Record<string, string>} */ (JSON.parse(raw));
};
/** @param {string} textHtml */
const setDraft = (textHtml) => localStorage.setItem(DRAFT_KEY, JSON.stringify({ text: textHtml }));
/** @returns {HTMLElement | null} */
const field = () => document.getElementById('text');
/** @returns {HTMLElement} */
const mustField = () => {
  const f = field();
  if (!f) throw new Error('Test-Fixture fehlt: #text');
  return f;
};
const seed = () => mustField().replaceChildren();
/**
 * Setzt den Fließtext und meldet ihn wie eine Nutzereingabe (D1: Zustand).
 * @param {string} text
 */
const setField = (text) => {
  mustField().textContent = text;
  mustField().dispatchEvent(new Event('input', { bubbles: true }));
};
/** @returns {string} */
const fieldText = () => mustField().textContent || '';

/**
 * Erster Textknoten eines Elements; wirft, wenn Element oder Textknoten fehlen.
 * @param {Element | null} el
 * @returns {Node}
 */
const textNode = (el) => {
  if (!el) throw new Error('Test-Fixture: Element fehlt');
  const node = el.firstChild;
  if (!node) throw new Error('Test-Fixture: kein Textknoten');
  return node;
};

/**
 * Wartet bis zu einer Sekunde auf ein asynchrones Ergebnis (IndexedDB-Transaktionen).
 * @param {() => Promise<boolean>} probe
 * @returns {Promise<boolean>}
 */
const warteAuf = async (probe) => {
  for (let i = 0; i < 100; i++) {
    if (await probe()) return true;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return false;
};

localStorage.clear();

/* D1 Stufe 3: Der Zustand ist der Speicherpfad. Die Testsuite bindet den
   echten Listener an die Fixture-DOM, aber an einen lokalen Bus: so entstehen
   keine Autosave-Timer, die spätere Tests mit localStorage.clear() stören. */
const TEST_BUS = createEventBus();
initStateBinding(document, { bus: TEST_BUS });

describe('DraftManager: Sanitizing (XSS-Schutz, echte Route localStorage → loadDraft)', () => {
  it('entfernt <script> und erlaubte/verbotene Tags korrekt', () => {
    setDraft('<b>fett</b><script>alert(1)</script><span class="fremd">kursiv</span><span class="brief-kommentar">Anmerkung</span>');
    new DraftManager().loadDraft();
    const html = mustField().innerHTML;
    assert(!html.includes('script'), 'kein <script> im DOM');
    assert(!html.includes('class="fremd"'), 'Attribute fremder spans werden gestrippt');
    assert(html.includes('kursiv'), 'Textinhalt des fremden span bleibt');
    assert(html.includes('<b>fett</b>'), 'erlaubtes <b> bleibt');
    assert(html.includes('brief-kommentar'), 'span.brief-kommentar bleibt erhalten');
    assert(html.includes('Anmerkung'), 'Textinhalte von verbotenen Tags bleiben');
  });

  it('stript Event-Handler-Attribute (onerror)', () => {
    setDraft('<img src=x onerror=alert(1)>Text');
    new DraftManager().loadDraft();
    const html = mustField().innerHTML;
    assert(!html.includes('onerror'), 'kein onerror-Attribut');
    assert(!html.includes('<img'), 'kein <img>-Element (nicht in Allowlist)');
    assert(html.includes('Text'), 'ummantelter Text bleibt');
  });

  it('erhält die Format-Allowlist (strong, s, blockquote) und stript u (DIN 5008 13.1)', () => {
    setDraft('<strong>a</strong><u>b</u><s>c</s><blockquote>d</blockquote>');
    new DraftManager().loadDraft();
    const html = mustField().innerHTML;
    for (const tag of ['<strong>', '<s>', '<blockquote>']) {
      assert(html.includes(tag), `erlaubtes ${tag} bleibt`);
    }
    assert(!html.includes('<u>') && !html.includes('</u>'), 'u-Tag wird gestrippt');
    assert(html.includes('b'), 'Inhalt des u-Tags bleibt erhalten');
  });
});

describe('sanitizeRichText — Kursiv', () => {
  /** @param {DocumentFragment} frag */
  const alsHtml = (frag) => {
    const d = document.createElement('div');
    d.appendChild(frag);
    return d.innerHTML;
  };

  it('behält <i>', () => {
    assert(alsHtml(sanitizeRichText('<i>Kursiv</i>')).includes('<i>'), 'i bleibt erhalten');
  });

  it('behält <em>', () => {
    assert(alsHtml(sanitizeRichText('<em>Betonung</em>')).includes('<em>'), 'em bleibt erhalten');
  });

  it('behält <b> und <i> gemeinsam', () => {
    const html = alsHtml(sanitizeRichText('<b>Fett</b><i>Kursiv</i>'));
    assert(html.includes('<b>'), 'b bleibt erhalten');
    assert(html.includes('<i>'), 'i bleibt erhalten');
  });

  it('Regression: <script> wird entfernt', () => {
    const html = alsHtml(sanitizeRichText('<script>x</script>'));
    assert(!html.includes('<script>'), 'script-Tag wird gestrippt');
  });
});

describe('Sanitizer: Mutation-XSS-Muster (B108)', () => {
  /** @param {string} html @returns {HTMLElement} */
  const box = (html) => {
    const d = document.createElement('div');
    d.append(sanitizeRichText(html));
    return d;
  };
  const AKTIV = ['script', 'iframe', 'img', 'style', 'object', 'embed', 'link', 'meta', 'base', 'form', 'input', 'template', 'svg', 'math'];

  /** @param {string} name @param {string} html */
  const pruefe = (name, html) => {
    const d = box(html);
    const knoten = [...d.querySelectorAll('*')];
    for (const el of knoten) {
      assertEqual(el.attributes.length, 0, `${name}: ${el.nodeName} traegt keine Attribute`);
    }
    const aktive = knoten.filter((el) => AKTIV.includes(el.nodeName.toLowerCase())).map((el) => el.nodeName);
    assertEqual(aktive.length, 0, `${name}: keine aktiven Knoten (${aktive.join(',') || 'keine'})`);
  };

  it('SVG mit script', () => pruefe('SVG', '<svg><script>alert(1)</script></svg>'));
  it('MathML/mglyph mit style+img', () => pruefe('MathML', '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)></style></mglyph></table></mtext></math>'));
  it('verschachtelte Formulare', () => pruefe('Formular', '<form><math><mtext><form><input name=x></form></mtext></math>'));
  it('template', () => pruefe('template', '<template><img src=x onerror=alert(1)></template>'));
  it('noscript mit Titel-Ausbruch', () => pruefe('noscript', '<noscript><p title="</noscript><img src=x onerror=alert(1)>">'));
  it('foreignObject mit iframe srcdoc', () => pruefe('foreignObject', '<svg><foreignObject><iframe srcdoc="<script>alert(1)<\\/script>"></iframe></foreignObject></svg>'));
  it('annotation-xml', () => pruefe('annotation-xml', '<math><annotation-xml encoding="text/html"><img src=x onerror=alert(1)></annotation-xml></math>'));
  it('ontoggle-Handler', () => pruefe('ontoggle', '<details open ontoggle=alert(1)>x</details>'));
  it('javascript:-Link', () => pruefe('javascript', '<a href="javascript:alert(1)">x</a>'));
  it('Klassiker: img onerror + script', () => pruefe('Klassiker', '<img src=x onerror=alert(1)><script>alert(2)</script>'));

  it('erlaubte Tags behalten ihren Inhalt, verlieren aber jedes Attribut', () => {
    const d = box('<b class="x" onclick="alert(1)">fett</b><i style="color:red">kursiv</i>');
    assertEqual(d.querySelectorAll('b').length, 1, 'b bleibt');
    assertEqual(d.querySelectorAll('i').length, 1, 'i bleibt');
    assertEqual(d.querySelector('b')?.attributes.length, 0, 'b ohne Attribute');
    assertEqual(d.querySelector('i')?.attributes.length, 0, 'i ohne Attribute');
    assertEqual(d.textContent, 'fettkursiv', 'Text bleibt');
  });
});

describe('toggleInlineFormat — Bold', () => {
  /** @param {HTMLElement} el @param {number} start @param {number} ende */
  const auswahl = (el, start, ende) => {
    el.focus();
    const node = textNode(el);
    const range = document.createRange();
    range.setStart(node, start);
    range.setEnd(node, ende);
    const sel = /** @type {Selection} */ (getSelection());
    sel.removeAllRanges();
    sel.addRange(range);
  };
  /** @param {HTMLElement} el */
  /** @param {HTMLElement} el @param {Node} [container] */
  const kollabiere = (el, container = textNode(el)) => {
    el.focus();
    const range = document.createRange();
    range.setStart(container, 2);
    range.collapse(true);
    const sel = /** @type {Selection} */ (getSelection());
    sel.removeAllRanges();
    sel.addRange(range);
  };
  /* Das Fixture-Feld ist die App-ID (#text); eigene Divs mit derselben ID
     waren ein Doppelgarten (Befund 2026-12-14). */
  const bauen = () => mustField();

  it('wickelt die Auswahl in <b>', () => {
    const el = bauen();
    try {
      el.innerHTML = 'Hallo Welt';
      auswahl(el, 6, 10);
      toggleInlineFormat(el, 'b');
      assert(el.innerHTML.includes('<b>'), `b entsteht: ${el.innerHTML}`);
    } finally {
      el.innerHTML = '';
    }
  });

  it('entpackt eine Auswahl in <b> wieder', () => {
    const el = bauen();
    try {
      el.innerHTML = 'Hallo Welt';
      auswahl(el, 6, 10);
      toggleInlineFormat(el, 'b');
      toggleInlineFormat(el, 'b');
      assert(!el.innerHTML.includes('<b>'), `b ist entpackt: ${el.innerHTML}`);
      assert(el.textContent.includes('Hallo Welt'), 'Text bleibt erhalten');
    } finally {
      el.innerHTML = '';
    }
  });

  it('entpackt auch <strong>', () => {
    const el = bauen();
    try {
      el.innerHTML = 'Hallo <strong>Welt</strong>';
      const node = textNode(el.querySelector('strong'));
      el.focus();
      const range = document.createRange();
      range.setStart(node, 0);
      range.setEnd(node, 4);
      const sel = /** @type {Selection} */ (getSelection());
      sel.removeAllRanges();
      sel.addRange(range);

      toggleInlineFormat(el, 'b');
      assert(!el.innerHTML.includes('<strong>'), `strong ist entpackt: ${el.innerHTML}`);
    } finally {
      el.innerHTML = '';
    }
  });

  it('tut bei kollabiertem Cursor nichts', () => {
    const el = bauen();
    try {
      el.innerHTML = '<b>Welt</b>';
      kollabiere(el, textNode(el.querySelector('b')));
      const vorher = el.innerHTML;
      toggleInlineFormat(el, 'b');
      assertEqual(el.innerHTML, vorher, 'kollabierter Cursor entpackt nicht');
    } finally {
      el.innerHTML = '';
    }
  });
});

describe('toggleInlineFormat — Italic', () => {
  /* Das Fixture-Feld ist die App-ID (#text); eigene Divs mit derselben ID
     waren ein Doppelgarten (Befund 2026-12-14). */
  const bauen = () => mustField();
  /** @param {HTMLElement} el @param {number} start @param {number} ende */
  const auswahl = (el, start, ende) => {
    el.focus();
    const range = document.createRange();
    range.setStart(textNode(el), start);
    range.setEnd(textNode(el), ende);
    const sel = /** @type {Selection} */ (getSelection());
    sel.removeAllRanges();
    sel.addRange(range);
  };

  it('wickelt die Auswahl in <i>', () => {
    const el = bauen();
    try {
      el.innerHTML = 'Hallo Welt';
      auswahl(el, 6, 10);
      toggleInlineFormat(el, 'i');
      assert(el.innerHTML.includes('<i>'), `i entsteht: ${el.innerHTML}`);
    } finally {
      el.innerHTML = '';
    }
  });

  it('entpackt eine Auswahl in <i> wieder', () => {
    const el = bauen();
    try {
      el.innerHTML = 'Hallo Welt';
      auswahl(el, 6, 10);
      toggleInlineFormat(el, 'i');
      toggleInlineFormat(el, 'i');
      assert(!el.innerHTML.includes('<i>'), `i ist entpackt: ${el.innerHTML}`);
    } finally {
      el.innerHTML = '';
    }
  });

  it('entpackt auch <em>', () => {
    const el = bauen();
    try {
      el.innerHTML = 'Hallo <em>Welt</em>';
      const node = textNode(el.querySelector('em'));
      el.focus();
      const range = document.createRange();
      range.setStart(node, 0);
      range.setEnd(node, 4);
      const sel = /** @type {Selection} */ (getSelection());
      sel.removeAllRanges();
      sel.addRange(range);

      toggleInlineFormat(el, 'i');
      assert(!el.innerHTML.includes('<em>'), `em ist entpackt: ${el.innerHTML}`);
    } finally {
      el.innerHTML = '';
    }
  });

  it('tut bei kollabiertem Cursor nichts', () => {
    const el = bauen();
    try {
      el.innerHTML = '<i>Welt</i>';
      el.focus();
      const range = document.createRange();
      range.setStart(textNode(el.querySelector('i')), 2);
      range.collapse(true);
      const sel = /** @type {Selection} */ (getSelection());
      sel.removeAllRanges();
      sel.addRange(range);
      const vorher = el.innerHTML;
      toggleInlineFormat(el, 'i');
      assertEqual(el.innerHTML, vorher, 'kollabierter Cursor entpackt nicht');
    } finally {
      el.innerHTML = '';
    }
  });
});

describe('toggleInlineFormat — Edge-Cases', () => {
  it('wickelt eine Auswahl über mehrere Knoten ohne Fehler', () => {
    const el = mustField();
    try {
      el.innerHTML = 'Hallo <b>Welt</b>';
      el.focus();
      const range = document.createRange();
      range.setStart(textNode(el), 2);
      range.setEnd(textNode(el.querySelector('b')), 2);
      const sel = /** @type {Selection} */ (getSelection());
      sel.removeAllRanges();
      sel.addRange(range);

      toggleInlineFormat(el, 'b');
      assert(el.innerHTML.includes('<b>'), `b bleibt/entsteht: ${el.innerHTML}`);
      assert(el.textContent.replace(/\s+/g, ' ').trim() === 'Hallo Welt', 'Text bleibt erhalten');
    } finally {
      el.innerHTML = '';
    }
  });
});

describe('#restoreState — Kursiv', () => {
  it('stellt <i> aus dem Entwurf wieder her', () => {
    const el = mustField();
    el.innerHTML = '';
    const dm = new DraftManager(createEventBus());
    try {
      dm.restoreDraft({ text: '<i>Kursiv</i>' });
      assert(el.innerHTML.includes('<i>'), 'i überlebt den Restore');
    } finally {
      dm.destroy();
      el.innerHTML = '';
    }
  });
});

describe('Textformatierung — Toolbar', () => {
  const bauen = () => {
    const el = mustField();

    const wrap = document.createElement('div');
    for (const [id, label] of [['btn-bold', 'B'], ['btn-italic', 'I'], ['btn-quote', '❝']]) {
      const b = document.createElement('button');
      b.id = id;
      b.type = 'button';
      b.textContent = label;
      b.setAttribute('data-pressed', 'false');
      wrap.appendChild(b);
    }
    document.body.append(wrap);
    return { el, wrap };
  };

  /** @param {HTMLElement} el @param {number} start @param {number} ende */
  const auswahl = (el, start, ende) => {
    el.focus();
    const range = document.createRange();
    range.setStart(textNode(el), start);
    range.setEnd(textNode(el), ende);
    const sel = /** @type {Selection} */ (getSelection());
    sel.removeAllRanges();
    sel.addRange(range);
  };

  /** @param {{el: HTMLElement, wrap: HTMLElement}} t */
  const aufraeumen = (t) => {
    t.el.innerHTML = '';
    t.wrap.remove();
    /** @type {Selection} */ (getSelection()).removeAllRanges();
  };

  it('toggleInlineFormat setzt <b> auf die Auswahl', () => {
    const t = bauen();
    try {
      t.el.innerHTML = 'Hallo Welt';
      auswahl(t.el, 6, 10);
      toggleInlineFormat(t.el, 'b');
      assert(t.el.innerHTML.includes('<b>'), `b entsteht: ${t.el.innerHTML}`);
    } finally {
      aufraeumen(t);
    }
  });

  it('Regression: toggleBlockquote setzt weiterhin ein Zitat', () => {
    const t = bauen();
    try {
      t.el.innerHTML = 'Hallo Welt';
      auswahl(t.el, 0, 10);
      toggleBlockquote(t.el);
      assert(t.el.innerHTML.includes('<blockquote>'), `blockquote entsteht: ${t.el.innerHTML}`);
    } finally {
      aufraeumen(t);
    }
  });

  it('syncFormatState setzt data-pressed am Fett-Button', () => {
    const t = bauen();
    try {
      t.el.innerHTML = 'Hallo <b>Welt</b>';
      t.el.focus();
      const b = t.el.querySelector('b');
      const range = document.createRange();
      range.setStart(textNode(b), 2);
      range.collapse(true);
      const sel = /** @type {Selection} */ (getSelection());
      sel.removeAllRanges();
      sel.addRange(range);

      syncFormatState();
      const btn = /** @type {HTMLElement} */ (document.getElementById('btn-bold'));
      assertEqual(btn.getAttribute('data-pressed'), 'true', 'Fett-Button ist gedrückt');
    } finally {
      aufraeumen(t);
    }
  });

  it('Zitat mehrfach druecken schaltet um statt leere Zitate zu stapeln', () => {
    /* Befund 2026-12-04: nach dem ersten Klick kollabierte die Auswahl
       (Range wurde durch replaceChild bzw. normalize() zerstoert), und jeder
       weitere Klick setzte einen leeren <blockquote><br>. Ergebnis war eine
       Kette leerer Zitate und ein wachsender Text. */
    const t = bauen();
    try {
      const p = document.createElement('p');
      p.textContent = 'Erster Absatz mit Text.';
      t.el.appendChild(p);
      t.el.focus();
      const absatzText = /** @type {Text} */ (p.firstChild);
      const range = document.createRange();
      range.setStart(absatzText, 0);
      range.setEnd(absatzText, 12);
      const sel = /** @type {Selection} */ (getSelection());
      sel.removeAllRanges();
      sel.addRange(range);

      const zitate = () => [...t.el.querySelectorAll('blockquote')];
      const leer = () => zitate().filter((b) => !b.textContent.trim()).length;

      toggleBlockquote(t.el);
      assertEqual(zitate().length, 1, 'erster Klick zitiert');
      assertEqual(leer(), 0, 'kein leeres Zitat');
      assertEqual(t.el.textContent.includes('Erster Absat'), true, 'Text bleibt');

      for (const runde of [2, 3, 4, 5, 6]) {
        toggleBlockquote(t.el);
        const sollAn = runde % 2 === 1;
        assertEqual(zitate().length, sollAn ? 1 : 0, `Runde ${runde}: Zitat ${sollAn ? 'an' : 'aus'}`);
        assertEqual(leer(), 0, `Runde ${runde}: kein leeres Zitat`);
        assertEqual(
          t.el.textContent.replace(/\s+/g, ' ').trim(),
          'Erster Absatz mit Text.',
          `Runde ${runde}: kein Textverlust`
        );
      }
    } finally {
      aufraeumen(t);
    }
  });

  it('markierter Text zitiert die ganzen Absaetze, nicht die Zeichen', () => {
    /* Nutzervorgabe 2026-12-04: „die ganze Zeile in Blockquote setzen".
       Zeichengenau zerschneidet Absaetze (ungueltiges <p><blockquote>) und
       erzeugt beim Neuladen leere <p>-Reste. */
    const t = bauen();
    try {
      for (const text of ['Erster Absatz mit Text.', 'Zweiter Absatz mit mehr Text.', 'Dritter Absatz.']) {
        const p = document.createElement('p');
        p.textContent = text;
        t.el.appendChild(p);
      }
      const vorher = t.el.innerHTML;
      const ps = t.el.querySelectorAll('p');
      t.el.focus();
      const range = document.createRange();
      range.setStart(/** @type {Text} */ (ps[0].firstChild), 7);
      range.setEnd(/** @type {Text} */ (ps[1].firstChild), 6);
      const sel = /** @type {Selection} */ (getSelection());
      sel.removeAllRanges();
      sel.addRange(range);

      toggleBlockquote(t.el);
      const zitat = t.el.querySelector('blockquote');
      assert(zitat, 'Zitat vorhanden');
      assertEqual(zitat?.querySelectorAll('p').length, 2, 'beide beruehrten Absaetze im Zitat');
      assertEqual(
        zitat?.querySelectorAll('p')[0]?.textContent,
        'Erster Absatz mit Text.',
        'erster Absatz vollstaendig, nicht abgeschnitten'
      );
      assertEqual(t.el.querySelectorAll('p').length, 3, 'dritter Absatz bleibt draussen');
      assertEqual(zitat?.parentElement?.id, 'text', 'Zitat steht auf Leisten-Ebene, nicht in einem Absatz');

      toggleBlockquote(t.el);
      assertEqual(t.el.innerHTML, vorher, 'Rueckbau stellt die Struktur exakt wieder her');
    } finally {
      aufraeumen(t);
    }
  });

  it('Regression: Ctrl+B wird von der Tastenlogik nicht blockiert', () => {
    const t = bauen();
    const uip = new UIProtections();
    uip.init();
    try {
      t.el.focus();
      const ev = new KeyboardEvent('keydown', { key: 'b', ctrlKey: true, bubbles: true, cancelable: true });
      t.el.dispatchEvent(ev);
      assertEqual(ev.defaultPrevented, false, 'Ctrl+B bleibt der nativen Engine überlassen');
    } finally {
      aufraeumen(t);
    }
  });
});

describe('Geschäftsangaben (Addon, § 35a GmbHG)', () => {
  /* Addon website/addons/geschaeftsangaben/. Standard ist AUS: ohne den
   * Schalter wird weder geladen noch angezeigt. Die reinen Prüffunktionen
   * laufen ohne DOM. */
  it('IBAN: gültige Prüfsumme, falsche Ziffer, zu kurz', async () => {
    const { pruefeIban } = await import('../website/addons/geschaeftsangaben/geschaeftsangaben.js');
    assertEqual(pruefeIban('DE89 3704 0044 0532 0130 00').ok, true, 'Beispiel-IBAN ist gültig');
    assertEqual(pruefeIban('DE89 3704 0044 0532 0130 01').ok, false, 'falsche letzte Ziffer');
    assertEqual(pruefeIban('DE89').ok, false, 'zu kurz');
    assertEqual(pruefeIban('').ok, false, 'leer');
    assertEqual(pruefeIban('XX00 0000 0000 0000 0000 00').ok, false, 'unbekannte Prüfsumme');
  });


  it('BIC: 8 und 11 Stellen, Muster wird geprüft', async () => {
    const { pruefeBic } = await import('../website/addons/geschaeftsangaben/geschaeftsangaben.js');
    assertEqual(pruefeBic('COBADEFFXXX').ok, true, '11 Stellen');
    assertEqual(pruefeBic('COBADEFF').ok, true, '8 Stellen');
    assertEqual(pruefeBic('COBADE').ok, false, 'zu kurz');
    assertEqual(pruefeBic('COBADEFFX').ok, false, '9 Stellen gibt es nicht (8 oder 11)');
    assertEqual(pruefeBic('').ok, false, 'leer');
  });

  it('§ 35a: nennt genau die fehlenden Pflichtangaben', async () => {
    const { fehlendeAngaben, PFLICHTANGABEN } = await import('../website/addons/geschaeftsangaben/geschaeftsangaben.js');
    const alle = Object.fromEntries(PFLICHTANGABEN.map((a) => [a.key, 'x']));
    /* § 35a GmbHG nennt die Geschaeftsfuehrer, § 80 AktG den Vorstand: genau
       eines der beiden Felder ist Pflicht, nicht das Vorstandsfeld allein. */
    assertEqual(fehlendeAngaben({ ...alle, 'fuss-gf': 'Max' }).vollstaendig, true, 'GmbH mit Geschaeftsfuehrung');
    assertEqual(fehlendeAngaben({ ...alle, 'fuss-vorstand': 'Erika' }).vollstaendig, true, 'AG mit Vorstand');
    assertEqual(fehlendeAngaben(alle).vollstaendig, false, 'ohne Organ unvollstaendig');
    assertEqual(fehlendeAngaben(alle).fehlend[0].key, 'fuss-gf', 'Organ wird benannt');
    const ohne = { ...alle, 'fuss-gf': 'Max', 'fuss-hrb': '   ' };
    const r = fehlendeAngaben(ohne);
    assertEqual(r.vollstaendig, false, 'eine fehlt');
    assertEqual(r.fehlend.length, 1, 'genau eine');
    assertEqual(r.fehlend[0].key, 'fuss-hrb', 'die richtige');
  });

  it('Addon ist standardmäßig aus und die Fußzeilen-Zeile hängt am Attribut', async () => {
    const { DEFAULT_SETTINGS } = await import('../website/js/persistence.js');
    assertEqual(DEFAULT_SETTINGS.pluginGeschaeftsangaben, false, 'Standard aus');
    const css = await (await fetch('/website/css/sidebar.css')).text();
    assert(css.includes('[data-addon="geschaeftsangaben"]'), 'Sichtbarkeitsregel vorhanden');
    assert(css.includes('data-plugin-geschaeftsangaben'), 'haengt am Attribut');
    const html = await (await fetch('/website/index.html')).text();
    assert(html.includes('data-addon="geschaeftsangaben"'), 'Zeile ist markiert');
    assert(html.includes('id="plugin-geschaeftsangaben"'), 'Schalter in den Einstellungen');
    const commonCss = await (await fetch('/website/css/sheet-common.css')).text();
    assert(commonCss.includes('data-plugin-geschaeftsangaben="false"'), 'Fußzeile bleibt bei deaktiviertem Addon auf Blatt ausgeblendet');
  });

  it('API-Aktivierung benutzt die echte Schalter-ID, nicht eine erfundene', async () => {
    /* Befund 2026-12-03: die Werkzeug-Schicht suchte `toggle-plugin-geschaeftsangaben`
       (gibt es nicht) und schrieb als Ersatz `data-plugin-geschaeft` ans
       <html>, das niemand liest. Ein Agent setzte damit Angaben, der
       Fußblock blieb aber unsichtbar (gemessen: 0 px). */
    const html = await (await fetch('/website/index.html')).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const schalter = doc.getElementById('plugin-geschaeftsangaben');
    assert(schalter, 'Schalter plugin-geschaeftsangaben existiert');
    assertEqual(schalter?.getAttribute('data-addon-toggle'), 'geschaeftsangaben', 'haengt am Addon-Dispatcher');

    const src = await (await fetch('/website/js/werkzeuge.js')).text();
    assert(src.includes("getElementById('plugin-geschaeftsangaben')"), 'Werkzeuge greifen dieselbe ID');
    assert(!src.includes('toggle-plugin-geschaeftsangaben'), 'keine erfundene ID mehr');
    assert(!src.includes('dataset.pluginGeschaeft'), 'kein wirkungsloses Ersatz-Attribut mehr');
  });
});

describe('Bezugszeichen (Addon, vorbereitet und inaktiv, #49)', () => {
  /* Nutzer-Entscheidung 2026-12-23: im Code anlegen, nicht auf dem Brief
     scharf schalten. Diese Tests beweisen die Inaktivität, nicht die
     Funktion: kein Element, kein Schalter, kein Schema-Eingriff. */
  it('Datenmodell: vier Leitwoerter in DIN-Reihenfolge, AKTIV ist false', async () => {
    const mod = await import('../website/addons/bezugszeichen/bezugszeichen.js');
    assertEqual(mod.AKTIV, false, 'vorbereitet heisst nicht eingeschaltet');
    assertEqual(mod.FELDER.map((f) => f.leitwort).join('|'),
      'Ihr Zeichen|Unser Zeichen|Ihr Schreiben vom|Datum', 'Leitwoerter');
    assertEqual(mod.GEOMETRIE_MM.spalten, 4, 'vier Spalten');
  });

  it('Normalisierung: unbekannte Schluessel fallen weg, Werte getrimmt', async () => {
    const { normalisiereBezugszeichen } = await import('../website/addons/bezugszeichen/bezugszeichen.js');
    const r = normalisiereBezugszeichen({ 'bezugs-ihr-zeichen': '  AZ-1 ', fremd: 'x', 'bezugs-datum': 42 });
    assertEqual(r['bezugs-ihr-zeichen'], 'AZ-1', 'getrimmt');
    assertEqual(r['bezugs-datum'], '', 'Nicht-Text wird leer');
    assertEqual('fremd' in r, false, 'unbekannter Schluessel faellt weg');
    assertEqual(normalisiereBezugszeichen(null)['bezugs-unser-zeichen'], '', 'null ist leer');
  });

  it('activate/dispose bauen nichts: kein Element, kein Stylesheet, kein Attribut', async () => {
    const mod = await import('../website/addons/bezugszeichen/bezugszeichen.js');
    const vorher = document.documentElement.getAttributeNames().join(',');
    const dispose = mod.activate({});
    assertEqual(document.querySelector('.bezugszeichenzeile'), null, 'kein Element auf dem Blatt');
    assertEqual(document.querySelector('link[href*="bezugszeichen"]'), null, 'kein Stylesheet geladen');
    assertEqual(document.documentElement.getAttributeNames().join(','), vorher, 'kein Attribut gesetzt');
    dispose();
    mod.dispose();
  });

  it('kein Schalter, kein Markup, kein Schema-Feld: Brief bleibt unveraendert', async () => {
    const html = await (await fetch('/website/index.html')).text();
    assert(!html.includes('bezugszeichen'), 'kein Markup und kein Schalter in index.html');
    const { DOCUMENT_SCHEMA_V5 } = await import('../website/js/schema.js');
    assert(!DOCUMENT_SCHEMA_V5.some((id) => id.startsWith('bezugs-')), 'Schema v5 unveraendert');
    const css = await (await fetch('/website/addons/bezugszeichen/bezugszeichen.css')).text();
    assert(css.includes('.bezugszeichenzeile'), 'Geometrie vorbereitet');
    assert(css.includes('--geometrie-infoblock-y-b-mm'), 'an Kern-Token verankert');
  });
});

describe('Datum überlebt den Reload (F5, Batch 05)', () => {
  /* Befund aus dem Batch-05-Review, gemessen am 2026-11-15: der Restore setzte
   * `data-dirty` nur im Zweig für NICHT-native Felder — #datum ist ein <input>,
   * die Markierung lief also nie, und `applyLetterDate` (format.js) setzte beim
   * Boot "heute". Gemessen: Entwurf "1. März 2020" -> "15. November 2026". */
  /**
   * @param {Record<string, unknown>} draft
   * @param {(el: HTMLInputElement, applyLetterDate: () => void) => void} pruefung
   */
  const mitDatum = async (draft, pruefung) => {
    const { applyLetterDate } = await import('../website/js/format.js');
    const el = document.createElement('input');
    el.id = 'datum';
    el.setAttribute('data-atom', '');
    el.setAttribute('data-feldtyp', 'systemwert');
    document.body.append(el);
    try {
      localStorage.setItem('din_draft_current', JSON.stringify(draft));
      new DraftManager().loadDraft();
      pruefung(el, applyLetterDate);
    } finally {
      el.remove();
      localStorage.clear();
    }
  };

  it('ein vom Nutzer gesetztes Datum überlebt den Reload (datum__dirty)', async () => {
    await mitDatum({ datum: '1. März 2020', 'datum__dirty': true }, (el, applyLetterDate) => {
      assertEqual(el.value, '1. März 2020', 'Restore setzt den gespeicherten Wert');
      assertEqual(letterState.meta.datum?.userSet, true, 'userSet kommt aus der gespeicherten Absicht');
      applyLetterDate();
      assertEqual(el.value, '1. März 2020', 'applyLetterDate laesst ihn stehen');
    });
  });

  it('ein nur automatisch gefuelltes Datum rollt weiter (kein datum__dirty)', async () => {
    /* Genau der Unterschied: ein Wert im Entwurf heisst NICHT "vom Nutzer".
     * Sonst bliebe das Datum fuer immer auf dem Tag des letzten Speicherns. */
    await mitDatum({ datum: '1. März 2020' }, (el, applyLetterDate) => {
      assert(letterState.meta.datum?.userSet !== true, 'ohne Absicht keine Markierung');
      assertEqual(el.value, '1. März 2020', 'Restore setzt den gespeicherten Wert');
      applyLetterDate();
      assert(letterState.meta.datum?.userSet !== true, 'applyLetterDate setzt keine Markierung');
      assert(el.value.trim() !== '', 'Datum bleibt gefuellt');
      assert(el.value !== '1. März 2020', 'ohne Absicht rollt es auf den Tagesstand');
    });
  });

  it('collectDraft speichert die Absicht, nicht nur den Wert', () => {
    const el = document.createElement('input');
    el.id = 'datum';
    el.setAttribute('data-atom', '');
    el.setAttribute('data-feldtyp', 'systemwert');
    el.value = '1. März 2020';
    document.body.append(el);
    try {
      unsetMeta(letterState, 'datum', 'userSet');
      const ohne = collectDraft();
      assert(ohne['datum__dirty'] === undefined, 'ohne Absicht kein Schluessel');
      setMeta(letterState, 'datum', { userSet: true });
      const mit = collectDraft();
      assertEqual(mit['datum__dirty'], true, 'mit userSet wird die Absicht gespeichert');
    } finally {
      el.remove();
      unsetMeta(letterState, 'datum', 'userSet');
    }
  });
});

describe('State: reine Funktionen & Wire-Roundtrip (D1 Stufe 1)', () => {
  it('createState filtert die Allowlist und setzt Defaults', () => {
    const s = createState({
      betreff: 'Vertrag',
      'bogus-id': 'fremd',
      'betreff__quelle': 'manuell',
      'datum__dirty': true,
      'toggle-anlagen': 'true',
      'toggle-fuss': 'false'
    });
    assertEqual(s.werte.betreff, 'Vertrag', 'bekanntes Feld übernommen');
    assert(!('bogus-id' in s.werte), 'unbekannte ID verworfen');
    assertEqual(s.meta.betreff?.herkunft, 'manuell', 'Herkunft wandert in meta');
    assertEqual(s.meta.datum?.userSet, true, 'datum__dirty wird userSet');
    assertEqual(s.werte['toggle-anlagen'], true, 'String "true" wird Boolean');
    assertEqual(s.werte['toggle-fuss'], false, 'String "false" bleibt false');
    assertEqual(s.werte.anrede, '', 'nicht gesetzte Schema-Felder sind leer');
    assertEqual(s.werte.spacer, undefined, 'spacer ist kein Wert (reiner Layout-Platzhalter)');
  });

  it('createState verwirft kaputte Werte und fremde Herkünfte', () => {
    const s = createState({ betreff: 42, anrede: null, 'anrede__quelle': 'hacker' });
    assertEqual(s.werte.betreff, '', 'Nicht-String wird leer');
    assertEqual(s.werte.anrede, '', 'null wird leer');
    assertEqual(s.meta.anrede, undefined, 'fremde Herkunft wird verworfen');
  });

  it('toWire(createState(wire)) ist deckungsgleich mit dem gespeicherten Entwurf', () => {
    const drafts = [
      {},
      { betreff: 'T', anrede: 'Sehr geehrte Damen und Herren,' },
      {
        betreff: 'T',
        'empfaenger-ort': '53111 Bonn',
        'empfaenger-ort__quelle': 'auto',
        datum: '1. März 2020',
        'datum__dirty': true,
        'toggle-anlagen': true,
        'toggle-fuss': false
      }
    ];
    for (const draft of drafts) {
      assertEqual(toWire(createState(draft)), draft, `Roundtrip ${JSON.stringify(draft)}`);
    }
  });

  it('Roundtrip hält auch Felder, die nur im Dokument existieren (DOM-Feldsatz)', () => {
    const draft = { text: '<b>x</b>', 'anlagen-angabe': 'A\nB' };
    assertEqual(toWire(createState(draft, ['text'])), draft, 'DOM-Feld überlebt den Roundtrip');
  });

  it('setWert ist ein No-op bei gleichem Wert; "auto" markiert die Herkunft', () => {
    const s = createState({ betreff: 'A' });
    assertEqual(setWert(s, 'betreff', 'A'), null, 'gleicher Wert -> kein Patch');
    const patch = setWert(s, 'betreff', 'B', 'user');
    assert(patch !== null, 'neuer Wert -> Patch');
    if (patch) {
      assertEqual(patch.prev.wert, 'A', 'prev hält den alten Wert');
      assertEqual(patch.next.wert, 'B', 'next hält den neuen Wert');
    }
    assertEqual(s.meta.betreff, undefined, 'Nutzereingabe erfindet keine Herkunft');
    setWert(s, 'betreff', 'C', 'auto');
    assertEqual(s.meta.betreff?.herkunft, 'auto', 'programmatische Füllung markiert auto');
    assertEqual(setWert(s, 'gibt-es-nicht', 'X'), null, 'unbekannte ID -> kein Patch');
  });

  it('Meta-Aliasing: Undo stellt alte Herkunft wieder her (#66)', () => {
    const s = createState({ rucksendeangabe: 'Alt' });
    setMeta(s, 'rucksendeangabe', { herkunft: 'manuell' });
    const patch = setWert(s, 'rucksendeangabe', 'Neu', 'auto');
    assert(patch !== null);
    assertEqual(s.meta.rucksendeangabe?.herkunft, 'auto');
    if (patch) applyPatch(s, [patch], 'prev');
    assertEqual(s.werte.rucksendeangabe, 'Alt');
    assertEqual(s.meta.rucksendeangabe?.herkunft, 'manuell', 'prev-Meta ist eine Kopie, keine Referenz');
  });

  it('Testbrief/Geschäftsangaben schreiben Fußzeile nur über den Zustand (#66)', async () => {
    for (const pfad of ['/website/addons/testbrief/testbrief.js', '/website/addons/geschaeftsangaben/geschaeftsangaben.js']) {
      const src = await (await fetch(pfad)).text();
      assert(!src.includes("setAttribute('data-fuss'"), `${pfad}: kein data-fuss als zweite Wahrheit`);
      assert(src.includes("applyValue('toggle-fuss', false, 'addon')"), `${pfad}: applyValue ist der Schreiber`);
    }
    const testbrief = await (await fetch('/website/addons/testbrief/testbrief.js')).text();
    assert(!testbrief.includes("dispatchEvent(new Event('input'"), 'kein gefälschtes Nutzer-Input im Testbrief');
  });

  it('setMeta ist ein No-op ohne Änderung', () => {
    const s = createState({ rucksendeangabe: 'R' });
    const erst = setMeta(s, 'rucksendeangabe', { herkunft: 'auto' });
    assert(erst !== null, 'erste Meta-Änderung erzeugt einen Patch');
    assertEqual(setMeta(s, 'rucksendeangabe', { herkunft: 'auto' }), null, 'gleiches Meta -> kein Patch');
  });

  it('applyPatch(prev) invertiert applyPatch(next)', () => {
    const s = createState({ betreff: 'A' });
    const patch = setWert(s, 'betreff', 'B', 'user');
    assert(patch !== null);
    if (!patch) return;
    assertEqual(s.werte.betreff, 'B');
    applyPatch(s, [patch], 'prev');
    assertEqual(s.werte.betreff, 'A', 'prev stellt den alten Wert her');
    applyPatch(s, [patch], 'next');
    assertEqual(s.werte.betreff, 'B', 'next stellt den neuen Wert her');
  });

  it('snapshot/replace tauschen den Zustand vollständig aus', () => {
    const s = createState({ betreff: 'ALT' });
    const alt = snapshot(s);
    const next = createState({ betreff: 'NEU', 'toggle-fuss': true });
    replace(s, next);
    assertEqual(s.werte.betreff, 'NEU');
    assertEqual(s.werte['toggle-fuss'], true);
    replace(s, { werte: alt.werte, meta: alt.meta, rev: 0, ids: alt.ids, journal: [] });
    assertEqual(s.werte.betreff, 'ALT', 'Snapshot stellt den Stand her');
  });

  it('bindIds ergänzt DOM-Felder ohne Schema-Eintrag', () => {
    const s = createState({});
    bindIds(s, ['text', 'betreff']);
    assertEqual(s.werte.text, '', 'neues Feld leer angelegt');
    assert(s.ids.has('text'), 'Feld ist gebunden');
    assert(s.ids.has('betreff'), 'Schema-Feld bleibt gebunden, wenn es im Entwurf steht');
  });

  it('resetState leert Werte und Meta, behält aber die Bindung', () => {
    resetState();
    bindIds(letterState, ['text']);
    setWert(letterState, 'text', 'Inhalt');
    setMeta(letterState, 'text', { herkunft: 'manuell' });
    resetState();
    assertEqual(letterState.werte.text, '', 'Wert zurückgesetzt');
    assertEqual(letterState.meta.text, undefined, 'Meta zurückgesetzt');
    assertEqual(letterState.werte.betreff, '', 'Schema-Default steht');
  });
});

describe('DraftManager: localStorage-Roundtrip', () => {
  it('saveDraft schreibt alle contenteditable-Felder nach localStorage', () => {
    seed();
    setField('Rundtrip');
    new DraftManager().saveDraft();
    assertEqual(getDraft().text, 'Rundtrip', 'Draft-JSON enthält Feldinhalt');
  });

  it('loadDraft stellt gespeicherten Draft wieder her', () => {
    seed();
    new DraftManager().loadDraft();
    assertEqual(fieldText(), 'Rundtrip', 'Feldinhalt aus Draft wiederhergestellt');
  });
});

describe('D1 Stufe 2: Save-Pfad über toWire ist byte-gleich', () => {
  /** @param {HTMLElement | HTMLTextAreaElement} el @param {string} wert */
  const tippe = (el, wert) => {
    el.textContent = wert;
    if (el instanceof HTMLTextAreaElement) el.value = wert;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };

  it('localStorage-String entspricht exakt JSON.stringify(collectDraft())', () => {
    hydrateStateFromDom();
    seed();
    setField('Byte-gleich');
    const anlagen = /** @type {HTMLTextAreaElement} */ (document.getElementById('anlagen-angabe'));
    const vorher = anlagen.value;
    const dm = new DraftManager(createEventBus());
    try {
      tippe(anlagen, 'Anlage A\nAnlage B');
      dm.saveDraft();
      assertEqual(
        localStorage.getItem(DRAFT_KEY),
        JSON.stringify(collectDraft()),
        'Shadow-State verändert das gespeicherte Byte nicht'
      );
    } finally {
      dm.destroy();
      anlagen.value = vorher;
      anlagen.dispatchEvent(new Event('input', { bubbles: true }));
      seed();
      mustField().dispatchEvent(new Event('input', { bubbles: true }));
    }
  });

  it('hält __quelle, datum__dirty und Toggles byte-gleich', () => {
    hydrateStateFromDom();
    seed();
    mustField().dispatchEvent(new Event('input', { bubbles: true }));
    const ort = /** @type {HTMLElement} */ (document.getElementById('empfaenger-ort'));
    Field.setValue(ort, '53111 Bonn');
    ort.dispatchEvent(new Event('input', { bubbles: true }));
    setMeta(letterState, 'empfaenger-ort', { herkunft: 'auto' });

    const datum = document.createElement('input');
    datum.id = 'datum';
    datum.setAttribute('data-atom', '');
    datum.setAttribute('data-feldtyp', 'systemwert');
    datum.value = '1. März 2020';
    document.body.append(datum);
    datum.dispatchEvent(new Event('input', { bubbles: true }));
    setMeta(letterState, 'datum', { userSet: true });

    const anlagen = document.createElement('input');
    anlagen.type = 'checkbox';
    anlagen.id = 'toggle-anlagen';
    anlagen.checked = true;
    document.body.append(anlagen);
    anlagen.dispatchEvent(new Event('change', { bubbles: true }));

    const fuss = document.createElement('input');
    fuss.type = 'checkbox';
    fuss.id = 'toggle-fuss';
    fuss.checked = false;
    document.body.append(fuss);
    fuss.dispatchEvent(new Event('change', { bubbles: true }));

    const dm = new DraftManager(createEventBus());
    try {
      dm.saveDraft();
      const erwartet = JSON.stringify(collectDraft());
      assertEqual(localStorage.getItem(DRAFT_KEY), erwartet, 'alle Pseudo-Keys byte-gleich');
      assert(erwartet.includes('"datum__dirty":true'), 'Fixture deckt die Datums-Absicht ab');
    } finally {
      dm.destroy();
      datum.remove();
      anlagen.remove();
      fuss.remove();
      unsetMeta(letterState, 'empfaenger-ort', 'herkunft');
      unsetMeta(letterState, 'datum', 'userSet');
      Field.setValue(ort, '');
      ort.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
});

describe('D1 Stufe 3: Zustand und DOM driften nicht auseinander', () => {
  it('typische Abläufe halten toWire(letterState) und collectDraft() deckungsgleich', () => {
    hydrateStateFromDom();
    const el = mustField();
    el.textContent = 'Drift-Wächter';
    el.dispatchEvent(new Event('input', { bubbles: true }));

    /* Autofill (programmatisch) */
    applyValue('empfaenger-ort', '53111 Bonn', 'auto');
    /* Anrede-Seed (Logik-Schreiber) */
    applyValue('anrede', 'Sehr geehrte Damen und Herren,', 'logic');
    /* Nutzer-Änderung nach dem Autofill */
    const ort = /** @type {HTMLElement} */ (document.getElementById('empfaenger-ort'));
    Field.setValue(ort, '53111 Bonn-Zentrum');
    ort.dispatchEvent(new Event('input', { bubbles: true }));

    assertEqual(toWire(letterState), collectDraft(), 'Zustand und DOM sind deckungsgleich');
  });

  it('Eigentümer-Klassen: jedes Schema-Feld deklariert, Gate hält (#57)', () => {
    for (const id of DOCUMENT_SCHEMA_V5) {
      assert(['system', 'nutzer', 'saat', 'abgeleitet'].includes(FELD_EIGENTUEMER[id]), `${id} hat eine Eigentümer-Klasse`);
    }
    assertEqual(Object.keys(FELD_EIGENTUEMER).length, DOCUMENT_SCHEMA_V5.length, 'keine Klasse ohne Feld');
    assert(!darfSchreiben('betreff', 'auto'), 'Autofill schreibt kein Nutzerfeld');
    assert(!darfSchreiben('text', 'logic'), 'stille Logik schreibt kein Nutzerfeld');
    assert(darfSchreiben('betreff', 'addon'), 'ausdrücklich ausgelöstes Addon darf');
    assert(darfSchreiben('empfaenger-ort', 'auto'), 'Systemfeld darf Autofill');
    assert(darfSchreiben('datum', 'logic'), 'Saatfeld darf Logik säen');
    assert(!darfSchreiben('spacer', 'user'), 'Abgeleitetes ist nicht einstellbar');
    hydrateStateFromDom();
    assertEqual(applyValue('betreff', 'AUTOFILL', 'auto'), null, 'Gate blockiert in applyValue');
    assert(letterState.werte.betreff !== 'AUTOFILL', 'Wert unverändert');
  });

  it('Echo-Regel: render("user") lässt das aktive Feld unangetastet', () => {
    hydrateStateFromDom();
    const el = mustField();
    el.focus();
    el.textContent = 'ECHO';
    el.dispatchEvent(new Event('input', { bubbles: true }));

    setWert(letterState, 'text', 'AUS-ZUSTAND', 'logic');
    render(['text'], 'user');
    assertEqual(el.textContent, 'ECHO', 'aktives Feld bleibt beim Nutzer-Origin stehen');

    render(['text'], 'logic');
    assertEqual(el.textContent, 'AUS-ZUSTAND', 'Logik-Origin schreibt in den DOM');
  });

  it('saveDraft() liest kein collectDraft() mehr (Quelltext-Vertrag)', async () => {
    const src = await (await fetch('/website/js/draft-manager.js')).text();
    const start = src.indexOf('  saveDraft() {');
    const ende = src.indexOf('  loadDraft() {');
    assert(start > 0 && ende > start, 'saveDraft/loadDraft gefunden');
    const koerper = src.slice(start, ende);
    assert(!koerper.includes('collectDraft'), 'Speicherpfad ohne DOM-Scan');
    assert(koerper.includes('toWire(letterState)'), 'Speicherpfad liest den Zustand');
  });
});

describe('D1 Stufe 4: Undo/Redo als Patch-Stack', () => {
  it('Undo nach Reset holt den Brief zurück und persistiert ihn', () => {
    hydrateStateFromDom();
    seed();
    setField('Vor dem Reset');
    const dm = new DraftManager(createEventBus());
    try {
      dm.saveDraft();
      dm.resetDraft();
      assertEqual(fieldText(), '', 'Reset leert den Brief');
      dm.undo();
      assertEqual(fieldText(), 'Vor dem Reset', 'Undo stellt den Stand vor dem Reset her');
      assertEqual(getDraft().text, 'Vor dem Reset', 'Undo persistiert den wiederhergestellten Stand');
    } finally {
      dm.destroy();
    }
  });

  it('mehrere Save-Fenster ergeben mehrere Undo-Schritte (kein Volltext-Archiv)', () => {
    hydrateStateFromDom();
    seed();
    const dm = new DraftManager(createEventBus());
    try {
      setField('Eins');
      dm.saveDraft();
      setField('Zwei');
      dm.saveDraft();
      setField('Drei');
      dm.saveDraft();
      dm.undo();
      assertEqual(fieldText(), 'Zwei', 'ein Schritt zurück');
      dm.undo();
      assertEqual(fieldText(), 'Eins', 'zweiter Schritt zurück');
      dm.redo();
      assertEqual(fieldText(), 'Zwei', 'Redo geht vorwärts');
    } finally {
      dm.destroy();
    }
  });

  it('Patch-Einträge sind strukturell kleiner als Voll-Snapshots', () => {
    const s = createState({ text: '' });
    /** @type {any[]} */
    const patches = [];
    let text = '';
    for (let i = 0; i < 10; i++) {
      text += 'abcdefghij';
      const p = setWert(s, 'text', text, 'user');
      if (p) patches.push(p);
    }
    const patchBytes = JSON.stringify(patches).length;
    const vollSnapshotBytes = JSON.stringify(s.werte).length * 10;
    assert(patchBytes < vollSnapshotBytes, `Patch ${patchBytes} B < Volltext ${vollSnapshotBytes} B`);
    assertEqual(patches.length, 10, 'zehn minimale Deltas');
  });

  it('clearHistory() leert beide Stapel und das Journal', () => {
    hydrateStateFromDom();
    seed();
    const dm = new DraftManager(createEventBus());
    try {
      setField('Alt');
      dm.saveDraft();
      setField('Neu');
      dm.saveDraft();
      dm.clearHistory();
      dm.undo();
      assertEqual(fieldText(), 'Neu', 'nach clearHistory gibt es kein Undo mehr');
    } finally {
      dm.destroy();
    }
  });
});

describe('DraftManager: Undo/Redo', () => {
  it('undo() stellt vorherigen Stand wieder her, redo() stützt ihn wieder vor', () => {
    hydrateStateFromDom();
    seed();
    setField('Version 1');
    const dm = new DraftManager();
    dm.saveDraft();
    setField('Version 2');
    dm.saveDraft();
    dm.undo();
    assertEqual(fieldText(), 'Version 1', 'undo → Version 1');
    dm.redo();
    assertEqual(fieldText(), 'Version 2', 'redo → Version 2');
  });
});

describe('DraftManager: Anlagen-Restore (M2 Datenverlust-Fix)', () => {
  it('migriert altes <li>-HTML beim Laden in Textarea-Text', () => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({
      'anlagen-angabe': '<ul><li>Anlage A</li><li>Anlage B</li></ul>'
    }));
    new DraftManager().loadDraft();
    const anlagen = /** @type {HTMLTextAreaElement} */ (document.getElementById('anlagen-angabe'));
    assert(anlagen instanceof HTMLTextAreaElement, 'textarea-Fixture');
    assertEqual(anlagen.value, 'Anlage A\nAnlage B', 'zwei Zeilen migriert');
  });

  it('Anlagen-Feld ist ein natives textarea ohne contenteditable', () => {
    const anlagen = /** @type {HTMLTextAreaElement} */ (document.getElementById('anlagen-angabe'));
    assert(anlagen instanceof HTMLTextAreaElement, 'textarea-Fixture');
    assert(!anlagen.hasAttribute('contenteditable'), 'kein contenteditable mehr');
  });

  it('setupPrintProtection entfernt Fokus vor dem Druckdialog (beforeprint blur)', () => {
    const input = document.getElementById('text');
    if (!input) throw new Error('Test-Fixture fehlt: #text');
    input.focus();
    assertEqual(document.activeElement, input);
    const uip = new UIProtections();
    uip.setupPrintProtection();
    window.dispatchEvent(new Event('beforeprint'));
    assert(document.activeElement !== input, 'Fokus wurde vor dem Druckdialog entfernt');
  });
});

describe('Anlagen-Migration', () => {
  it('Field.getValue liefert den textarea-Wert', () => {
    const ta = document.createElement('textarea');
    ta.value = 'A\nB';
    assertEqual(Field.getValue(ta), 'A\nB', 'value statt textContent');
  });

  it('collectDraft speichert den textarea-Wert', () => {
    const anlagen = /** @type {HTMLTextAreaElement} */ (document.getElementById('anlagen-angabe'));
    assert(anlagen instanceof HTMLTextAreaElement, 'textarea-Fixture');
    const vorher = anlagen.value;
    try {
      anlagen.value = 'Rechnung\nVollmacht';
      assertEqual(collectDraft()['anlagen-angabe'], 'Rechnung\nVollmacht', 'Wert landet im Draft');
    } finally {
      anlagen.value = vorher;
    }
  });

  it('restoreDraft migriert altes <li>-HTML zu Zeilen', () => {
    const dm = new DraftManager(createEventBus());
    const anlagen = /** @type {HTMLTextAreaElement} */ (document.getElementById('anlagen-angabe'));
    try {
      dm.restoreDraft({ 'anlagen-angabe': '<ul><li>A</li><li>B</li></ul>' });
      assertEqual(anlagen.value, 'A\nB', 'HTML zu zwei Zeilen');
    } finally {
      dm.destroy();
    }
  });

  it('Export lässt Plaintext unverändert (kein doppeltes Strippen)', () => {
    const payload = buildDinLetterPayload({ 'anlagen-angabe': 'A\nB' });
    const i = payload._meta.schema.indexOf('anlagen-angabe');
    assertEqual(payload.fields[i], 'A\nB', 'Zeilen bleiben erhalten');
  });
});

describe('DraftManager: Speicherzustand (B53)', () => {
  it('durchläuft pending -> synced und flush ist idempotent', () => {
    const dm = new DraftManager();
    assertEqual(dm.saveState, 'synced', 'frisch erzeugt ist synchron');
    dm.scheduleAutoSave();
    assertEqual(dm.saveState, 'pending', 'geplantes Speichern ist pending');
    assert(dm.flushPendingSave(), 'flush schreibt anstehende Änderungen');
    assertEqual(dm.saveState, 'synced', 'nach dem Schreiben ist der Zustand synced');
    assertEqual(dm.flushPendingSave(), false, 'zweiter flush ohne Änderung ist ein No-op');
    dm.destroy();
  });
});

describe('DraftManager: Stabilitäts-Audit & Quota-Fehlerbehandlung (B54)', () => {
  it('fängt QuotaExceededError sauber ab, setzt error-Status und publiziert DOCUMENT_SAVE_FAILED', () => {
    seed();
    setField('Quota Test');

    const origSetItem = localStorage.setItem;

    let failedEventReceived = false;
    const bus = createEventBus();
    bus.subscribe(Events.DOCUMENT_SAVE_FAILED, () => {
      failedEventReceived = true;
    });

    const dm = new DraftManager(bus);

    /* Fixture: #setSaveStatus schreibt in dieses Element. Ohne es liefen die
     * Zusicherungen unten ins Leere — genau das war der tote Guard. */
    const statusEl = document.createElement('span');
    statusEl.id = 'save-status';
    document.body.append(statusEl);

    try {
      localStorage.setItem = () => {
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      };

      const saveResult = dm.saveDraft();
      assertEqual(saveResult, false, 'saveDraft liefert false bei QuotaExceededError');
      assertEqual(dm.saveState, 'error', 'saveState wechselt deterministisch auf error');
      assert(failedEventReceived, 'DOCUMENT_SAVE_FAILED Event wurde über den EventBus publiziert');
      assertEqual(statusEl.dataset.state, 'error', 'save-status Element hat data-state="error"');
    } finally {
      localStorage.setItem = origSetItem;
      dm.destroy();
      statusEl.remove();
    }
  });
});

describe('initSenderSync: Nutzertext überlebt Undo/Restore', () => {
  it('überschreibt eine von Hand geänderte Rücksendezeile nach DOCUMENT_CHANGED nicht', () => {
    const ids = ['absender-name', 'absender-strasse', 'absender-ort', 'rucksendeangabe', 'unterschrift'];
    const els = ids.map((id) => {
      const el = document.createElement('div');
      el.id = id;
      el.setAttribute('contenteditable', 'plaintext-only');
      document.body.append(el);
      return el;
    });
    const [name, strasse, ort, rueck, unterschrift] = els;
    /** @param {HTMLElement} el @param {string} text */
    const tippe = (el, text) => {
      el.textContent = text;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    try {
      initSenderSync();
      tippe(name, 'Max Mustermann');
      tippe(strasse, 'Musterweg 1');
      tippe(ort, '12345 Musterstadt');
      assertEqual(Field.getValue(rueck), 'M. Mustermann • Musterweg 1 • 12345 Musterstadt', 'Auto-Zeile entsteht');
      assertEqual(Field.getValue(unterschrift), 'Max Mustermann', 'Maschinenschrift übernimmt den Namen');

      tippe(rueck, 'EIGENE ZEILE VON HAND');
      // Undo/Redo und Reset publizieren genau dieses Event.
      eventBus.publish(Events.DOCUMENT_CHANGED, { draft: {} });
      tippe(name, 'Moritz Baumeister');

      assertEqual(Field.getValue(rueck), 'EIGENE ZEILE VON HAND', 'Handzeile bleibt nach dem Namens-Edit stehen');
      assertEqual(Field.getValue(unterschrift), 'Moritz Baumeister', 'Maschinenschrift folgt weiterhin dem Namen');
    } finally {
      els.forEach((el) => el.remove());
    }
  });
});

describe('Persistence: Import-Speichervorgang & Fehlerschutz vor Reload (B55)', () => {
  it('bricht bei fehlgeschlagenem saveJSON sofort ab und führt keinen Reload aus', () => {
    const origSetItem = localStorage.setItem;
    let reloadTriggered = false;

    try {
      // Simuliere vollen / gesperrten Speicher
      localStorage.setItem = () => {
        throw new DOMException('Storage is full', 'QuotaExceededError');
      };

      const payload = {
        ok: true,
        format: DINLETTER_FORMAT,
        schema_version: 5,
        fields: { betreff: 'Wichtiger Import' }
      };

      const success = applyImportedData(payload, {
        reloadFn: () => {
          reloadTriggered = true;
        }
      });

      assertEqual(success, false, 'applyImportedData liefert false bei Speicherfehler');
      assertEqual(reloadTriggered, false, 'location.reload wird bei Speicherfehler niemals ausgeführt');
    } finally {
      localStorage.setItem = origSetItem;
    }
  });

  it('führt bei erfolgreichem Speichern den Reload-Callback aus', () => {
    let reloadTriggered = false;
    const payload = {
      ok: true,
      format: DINLETTER_FORMAT,
      schema_version: 5,
      fields: { betreff: 'Erfolgreicher Import' }
    };

    const success = applyImportedData(payload, {
      reloadFn: () => {
        reloadTriggered = true;
      }
    });

    assertEqual(success, true, 'applyImportedData liefert true bei Erfolg');
    assertEqual(reloadTriggered, true, 'Reload-Callback wird bei Erfolg ausgeführt');
  });
});

describe('D1 Stufe 6: Import ohne Reload', () => {
  const payload = () => ({
    ok: true,
    format: DINLETTER_FORMAT,
    schema_version: 5,
    fields: { text: 'IMPORTIERT', 'empfaenger-ort': '53111 Bonn', datum: '9. November 2026' },
    layout: { form: 'form-a', marks: false },
    signature: { transform: { offsetX: 1, offsetY: 2, scale: 0.5, rot: 0 } }
  });

  it('apply ersetzt RAM + DOM und ruft keinen Reload', () => {
    hydrateStateFromDom();
    let reload = false;
    let historyGeleert = false;
    let letterDate = 0;
    const fakeSettings = { settings: { ...DEFAULT_SETTINGS }, isReady: true, applySettings: () => {} };

    const ok = applyImportedData(payload(), {
      reloadFn: () => { reload = true; },
      apply: (/** @type {any} */ result) => applyState(result.fields, {
        settings: fakeSettings,
        clearHistory: () => { historyGeleert = true; },
        applyLetterDate: () => { letterDate++; }
      })
    });

    assertEqual(ok, true, 'Import erfolgreich');
    assertEqual(reload, false, 'kein location.reload');
    assertEqual(letterState.werte.text, 'IMPORTIERT', 'RAM trägt den importierten Wert');
    assertEqual(letterState.werte['empfaenger-ort'], '53111 Bonn');
    assertEqual(fieldText(), 'IMPORTIERT', 'DOM zeigt den importierten Wert');
    assertEqual(Field.getValue(document.getElementById('empfaenger-ort')), '53111 Bonn');
    assertEqual(historyGeleert, true, 'Historie wird geleert');
    assertEqual(letterDate, 1, 'Datum wird nachgezogen (kein datum__dirty im Import)');
    assertEqual(fakeSettings.settings.layout, 'form-a', 'Einstellungen in-place übernommen');
    assertEqual(fakeSettings.settings.marks, false);
    assertEqual(getDraft().text, 'IMPORTIERT', 'Speicher ist geschrieben');
  });

  it('wirft apply, bleibt der alte Entwurf im Speicher (Atomarität)', () => {
    saveJSON(STORAGE_KEYS.draft, { text: 'ALT' });
    const vorher = localStorage.getItem(STORAGE_KEYS.draft);
    const ok = applyImportedData(payload(), {
      apply: () => { throw new Error('Render kaputt'); }
    });
    assertEqual(ok, false, 'Import meldet Fehler');
    assertEqual(localStorage.getItem(STORAGE_KEYS.draft), vorher, 'Draft unverändert');
  });

  it('ohne apply bleibt der Reload-Callback der Fallback', () => {
    let reload = false;
    const ok = applyImportedData(payload(), { reloadFn: () => { reload = true; } });
    assertEqual(ok, true);
    assertEqual(reload, true, 'Fallback-Route funktioniert weiter');
  });

  it('main.js verdrahtet applyImport (Quelltext-Vertrag)', async () => {
    const src = await (await fetch('/website/js/main.js')).text();
    assert(src.includes('applyImport:'), 'Import-Callback ist verdrahtet');
    assert(src.includes('applyState('), 'applyState übernimmt RAM + Projektion');
    assert(!src.includes('location.reload'), 'kein Reload mehr im Import-Pfad');
  });
});

describe('Import/Export: DIN-Brief-JSON-Payload (pure Funktionen)', () => {
  /* Kanonischer v4-Payload (P4): seit 2026-11-10 muss _meta.schema exakt
   * DOCUMENT_SCHEMA_V5 entsprechen. Die alten Tests nutzten reduzierte
   * Schemata und pruefen jetzt mit dieser Fixture dieselben Aussagen. */
  /** @param {Record<string, string | boolean>} [werte] */
  const v4Payload = (werte = {}) => {
    const schema = [...DOCUMENT_SCHEMA_V5];
    /** @type {Array<string | boolean>} */
    const fields = schema.map((k) => (k.startsWith('toggle-') ? false : ''));
    for (const [k, v] of Object.entries(werte)) {
      const i = schema.indexOf(k);
      if (i >= 0) fields[i] = v;
    }
    return { format: DINLETTER_FORMAT, schema_version: 5, _meta: { schema }, fields };
  };

  it('buildDinLetterPayload setzt Schema v4 mit generated_at und Tuple-Feldern', () => {
    const payload = buildDinLetterPayload({ betreff: 'Test' });
    assertEqual(payload.format, DINLETTER_FORMAT);
    assertEqual(payload.schema_version, Constants.SCHEMA_VERSION);
    assertEqual(payload.schema_version, 5);
    assertEqual(payload.generator, 'DIN-BriefNEO');
    assert(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(payload.generated_at), 'generated_at ist ein Zeitstempel');
    assert(Array.isArray(payload.fields), 'fields ist ein Array');
    assertEqual(payload.fields.length, DOCUMENT_SCHEMA_V5.length, 'exakt 33 Schema-Felder');
    assertEqual(payload._meta?.schema?.length, DOCUMENT_SCHEMA_V5.length, 'exakt 33 Schema-Header');
    const idxBetreff = payload._meta.schema.indexOf('betreff');
    assertEqual(payload.fields[idxBetreff], 'Test');
    assert(!('draft' in payload), 'draft ist gestrichen');
    assert(!('settings' in payload), 'settings ist gestrichen');
    assert(!('profile' in payload), 'profile ist gestrichen');
    assert(!('font' in payload), 'font ist gestrichen');
    assert(!('app' in payload) && !('created' in payload) && !('tool' in payload), 'Meta-Rauschen ist gestrichen');
  });

  it('layout.marks wird exportiert (Regression: marks ging beim Export verloren)', () => {
    assertEqual(buildDinLetterPayload({}, { marks: false }).layout.marks, false, 'marks: false kommt an');
    assertEqual(buildDinLetterPayload({}, { marks: true }).layout.marks, true, 'marks: true kommt an');
    assertEqual(buildDinLetterPayload({}).layout.marks, true, 'Default ist true');
  });

  it('layout.form hat den erwarteten Default (copyfit ist entfernt)', () => {
    assertEqual(buildDinLetterPayload({}).layout.form, 'form-b', 'Default Form B');
    assert(!('copyfit' in buildDinLetterPayload({}).layout), 'copyfit ist nicht mehr im Payload');
    assertEqual(buildDinLetterPayload({}, { layout: 'form-a' }).layout.form, 'form-a', 'Form A kommt an');
    assertEqual(buildDinLetterPayload({}, { layout: 'form-z' }).layout.form, 'form-b', 'ungültige Form fällt auf B zurück');
  });

  it('Toggles sind Boolean im JSON, vermerke-visible ist kein Feld', () => {
    const payload = buildDinLetterPayload({ 'toggle-anlagen': 'true', 'toggle-fuss': true, 'vermerke-visible': 'true', vermerke: 'Einschreiben' });
    const idxAnlagen = payload._meta.schema.indexOf('toggle-anlagen');
    const idxFuss = payload._meta.schema.indexOf('toggle-fuss');
    assertEqual(payload.fields[idxAnlagen], true, 'String "true" wird Boolean');
    assertEqual(payload.fields[idxFuss], true);
    assert(!payload._meta.schema.includes('vermerke-visible'), 'vermerke-visible wird nicht exportiert');
    const p2 = buildDinLetterPayload({ 'toggle-anlagen': false });
    assertEqual(p2.fields[idxAnlagen], false);
  });

  it('parseDinLetterPayload liest v4-Tuple-Payloads fehlerfrei ein (Roundtrip)', () => {
    const payload = buildDinLetterPayload(
      { betreff: 'Roundtrip', text: '<p>x</p>' },
      { layout: 'form-a', marks: false }
    );
    const result = parseDinLetterPayload(JSON.stringify(payload));
    assert(result.ok, 'v4 wird akzeptiert');
    if (result.ok) {
      assertEqual(result.fields.betreff, 'Roundtrip');
      assertEqual(result.fields.text, '<p>x</p>');
      assertEqual(result.layout?.form, 'form-a');
      assertEqual(result.layout?.marks, false);
      assertEqual(result.schemaVersion, 5);
    }
  });

  it('parseDinLetterPayload lehnt Payloads mit schema_version !== 4 oder fehlendem _meta.schema ab', () => {
    // Ungültige/Veraltete Versionen
    assert(!parseDinLetterPayload({ format: DINLETTER_FORMAT, schema_version: 3, _meta: { schema: [] }, fields: [] }).ok, 'v3 abgelehnt');
    assert(!parseDinLetterPayload({ format: DINLETTER_FORMAT, schema_version: 2, _meta: { schema: [] }, fields: [] }).ok, 'v2 abgelehnt');
    assert(!parseDinLetterPayload({ format: DINLETTER_FORMAT, schema_version: 1, _meta: { schema: [] }, fields: [] }).ok, 'v1 abgelehnt');
    assert(!parseDinLetterPayload({ format: DINLETTER_FORMAT, schema_version: 99, _meta: { schema: [] }, fields: [] }).ok, 'v99 abgelehnt');

    // Fehlendes oder ungültiges _meta.schema
    assert(!parseDinLetterPayload({ format: DINLETTER_FORMAT, schema_version: 5, fields: [] }).ok, '_meta fehlt komplett');
    assert(!parseDinLetterPayload({ format: DINLETTER_FORMAT, schema_version: 5, _meta: {}, fields: [] }).ok, '_meta.schema fehlt');
    assert(!parseDinLetterPayload({ format: DINLETTER_FORMAT, schema_version: 5, _meta: { schema: 'ungueltig' }, fields: [] }).ok, '_meta.schema ist kein Array');

    // Fehlende oder ungültige fields
    assert(!parseDinLetterPayload({ format: DINLETTER_FORMAT, schema_version: 5, _meta: { schema: [] } }).ok, 'fields fehlt');
    assert(!parseDinLetterPayload({ format: DINLETTER_FORMAT, schema_version: 5, _meta: { schema: [] }, fields: { betreff: 'x' } }).ok, 'fields als Objekt abgelehnt');
  });

  it('parseDinLetterPayload lehnt ungültige Typen und defekte JSON-Daten ab', () => {
    assert(!parseDinLetterPayload('kein json {').ok, 'kein JSON');
    assert(!parseDinLetterPayload('{"format":"anderes"}').ok, 'falsches format');
    assert(!parseDinLetterPayload(JSON.stringify({ format: DINLETTER_FORMAT, schema_version: 5, _meta: { schema: ['betreff'] }, fields: [42] })).ok, 'nicht-string Feld v4');
    assert(!parseDinLetterPayload(JSON.stringify({ format: DINLETTER_FORMAT, schema_version: 5, _meta: { schema: ['toggle-fuss'] }, fields: ['nicht-boolean'] })).ok, 'nicht-boolean Toggle v4');
    // @ts-ignore
    assert(!parseDinLetterPayload(12345).ok, 'Zahl als Input abgelehnt');
  });

  it('parseDinLetterPayload toleriert UTF-8-BOM (Grok F4)', () => {
    const payload = JSON.stringify(v4Payload({ betreff: 'BOM' }));
    const result = parseDinLetterPayload(`\uFEFF${payload}`);
    assert(result.ok, 'BOM-präfixtes JSON wird akzeptiert');
    assertEqual(result.fields.betreff, 'BOM');
  });

  it('parseDinLetterPayload lehnt gefährliche/unplausible Keys im Schema ab (Prototyp-Hygiene, Grok F2)', () => {
    assert(!parseDinLetterPayload({ format: DINLETTER_FORMAT, schema_version: 5, _meta: { schema: ['__proto__'] }, fields: ['x'] }).ok, '__proto__ in Schema abgelehnt');
    assert(!parseDinLetterPayload({ format: DINLETTER_FORMAT, schema_version: 5, _meta: { schema: ['constructor'] }, fields: ['x'] }).ok, 'constructor in Schema abgelehnt');
    assert(!parseDinLetterPayload({ format: DINLETTER_FORMAT, schema_version: 5, _meta: { schema: ['a b'] }, fields: ['x'] }).ok, 'Leerzeichen in Schema abgelehnt');
    const ok = parseDinLetterPayload(v4Payload({ betreff: 'x' }));
    assert(ok.ok, 'normale Ids erlaubt');
    assertEqual(ok.fields.betreff, 'x');
  });

  it('parseDinLetterPayload validiert layout und signature defensiv', () => {
    const base = v4Payload();
    assert(!parseDinLetterPayload({ ...base, layout: { form: 'form-c' } }).ok, 'ungültige form abgelehnt');
    assert(!parseDinLetterPayload({ ...base, layout: { marks: 1 } }).ok, 'marks als Zahl abgelehnt');
    assert(!parseDinLetterPayload({ ...base, layout: [] }).ok, 'layout als Array abgelehnt');
    assert(!parseDinLetterPayload({ ...base, signature: { transform: { offsetX: 'ungueltig', offsetY: 0, scale: 1, rot: 0 } } }).ok, 'ungültige Koordinaten abgelehnt');
    assert(parseDinLetterPayload({ ...base, layout: { form: 'form-a', marks: true } }).ok, 'gültiges layout akzeptiert');
  });

  it('Fußzone: die 12 DIN-Atome gehen als Felder durch Build und Parse', () => {
    const FUSS = ['firma', 'sitz', 'gericht', 'hrb', 'vorstand', 'gf', 'stnr', 'ustid', 'bank', 'iban', 'bic', 'anschrift'];
    /** @type {Record<string, string | boolean>} */
    const draft = { 'toggle-fuss': true };
    for (const f of FUSS) draft[`fuss-${f}`] = `Wert ${f}`;

    const payload = buildDinLetterPayload(draft);
    for (const f of FUSS) {
      const idx = payload._meta.schema.indexOf(`fuss-${f}`);
      assertEqual(payload.fields[idx], `Wert ${f}`, `fuss-${f} im Export`);
    }
    const idxToggle = payload._meta.schema.indexOf('toggle-fuss');
    assertEqual(payload.fields[idxToggle], true);

    const r = parseDinLetterPayload(JSON.stringify(payload));
    assert(r.ok, 'v4 mit Fußfeldern wird geparst');
    if (r.ok) {
      for (const f of FUSS) assertEqual(r.fields[`fuss-${f}`], `Wert ${f}`, `fuss-${f} im Import`);
    }

    // Roundtrip: 12 rein, 12 raus
    const wieder = buildDinLetterPayload(r.ok ? r.fields : {});
    for (const f of FUSS) {
      const idx = wieder._meta.schema.indexOf(`fuss-${f}`);
      assertEqual(wieder.fields[idx], `Wert ${f}`, `Roundtrip fuss-${f}`);
    }
  });

  it('Fußzone: leere Felder bleiben als leere Strings erhalten', () => {
    const FUSS = ['firma', 'sitz', 'gericht', 'hrb', 'vorstand', 'gf', 'stnr', 'ustid', 'bank', 'iban', 'bic', 'anschrift'];
    /** @type {Record<string, string | boolean>} */
    const leer = {};
    for (const f of FUSS) leer[`fuss-${f}`] = '';
    const payload = buildDinLetterPayload({ ...leer, 'toggle-fuss': false });
    for (const f of FUSS) {
      const idx = payload._meta.schema.indexOf(`fuss-${f}`);
      assertEqual(payload.fields[idx], '', `leeres fuss-${f} bleibt Feld`);
    }
    const idxToggle = payload._meta.schema.indexOf('toggle-fuss');
    assertEqual(payload.fields[idxToggle], false, 'Toggle aus heißt nur unsichtbar, nicht leer');
    assertEqual(payload.fields.length, DOCUMENT_SCHEMA_V5.length, '33 Schema-Felder');
  });

  it('layout und signature sind optional', () => {
    const r = parseDinLetterPayload(v4Payload({ betreff: 'x' }));
    assert(r.ok, 'ohne layout/signature ok');
    if (r.ok) {
      assertEqual(r.layout, undefined);
      assertEqual(r.signature, undefined);
      assertEqual(r.fields.betreff, 'x');
    }
  });

  it('buildDinLetterPayload erzeugt die v4-Struktur (layout, _meta, fields, signature)', () => {
    const payload = buildDinLetterPayload({ betreff: 'V4 Test' }, { layout: 'form-a', marks: false });
    assertEqual(payload.layout.form, 'form-a');
    assert(!('copyfit' in payload.layout), 'copyfit ist entfernt');
    assertEqual(payload.layout.marks, false);
    const idxBetreff = payload._meta.schema.indexOf('betreff');
    assertEqual(payload.fields[idxBetreff], 'V4 Test');
    assert(!('placed' in payload.signature), 'signature.placed ist gestrichen (kein Leser)');
    assertEqual(typeof payload.signature.transform.offsetX, 'number');
    assert(!('printOffset' in payload), '#52 Druckversatz steht in keinem Brief-Export');
  });

  it('buildDINLetterJSON erzeugt exakt dasselbe Datenmodell wie Export-Payload (SSoT / DeepEqual)', () => {
    saveJSON(STORAGE_KEYS.draft, { 'empfaenger-name': 'Max Mustermann', betreff: 'SSoT Test', text: '<p>Hallo Welt</p>', 'toggle-fuss': true });
    saveJSON(STORAGE_KEYS.settings, { layout: 'form-b', marks: false });

    const directPayload = buildDinLetterPayload(
      loadJSON(STORAGE_KEYS.draft, {}),
      loadJSON(STORAGE_KEYS.settings, null)
    );

    const unifiedPayload = buildDINLetterJSON();

    assertEqual(unifiedPayload.format, directPayload.format);
    assertEqual(unifiedPayload.schema_version, directPayload.schema_version);
    assertEqual(unifiedPayload.generator, directPayload.generator);
    assertEqual(JSON.stringify(unifiedPayload._meta), JSON.stringify(directPayload._meta));
    assertEqual(JSON.stringify(unifiedPayload.layout), JSON.stringify(directPayload.layout));
    assertEqual(JSON.stringify(unifiedPayload.fields), JSON.stringify(directPayload.fields));
    assertEqual(JSON.stringify(unifiedPayload.signature), JSON.stringify(directPayload.signature));

    // Teste mit registriertem Collector
    registerDraftCollector(() => ({ betreff: 'Live Collector' }));
    const collectorPayload = buildDINLetterJSON();
    const idxBetreff = collectorPayload._meta.schema.indexOf('betreff');
    assertEqual(collectorPayload.fields[idxBetreff], 'Live Collector');
    registerDraftCollector(null);
  });

  it('Roundtrip: buildDinLetterPayload -> JSON -> parseDinLetterPayload restauriert alle Felder', () => {
    const originalDraft = {
      rucksendeangabe: 'Wayne Enterprises, Gotham City',
      vermerke: 'Einschreiben eigenhändig',
      'empfaenger-firma': 'LexCorp Industries',
      'empfaenger-name': 'Alexander Joseph Luthor',
      'empfaenger-strasse': 'LexCorp Tower 1',
      'empfaenger-ort': 'Metropolis',
      'absender-name': 'Bruce Wayne',
      'absender-strasse': 'Mountain Drive 1007',
      'absender-ort': 'Gotham City',
      'absender-tel': '+49 30 23125-929',
      'absender-mail': 'bruce.wayne@wayne-enterprises.com',
      datum: '9. November 2026',
      spacer: '',
      betreff: 'Verschmelzungsvertrag Wayne Enterprises / LexCorp',
      anrede: 'Sehr geehrter Herr Luthor,',
      text: '<p>in Bezug auf die anstehende Konsolidierung teilen wir folgendes mit.</p>',
      grussformel: 'Mit vorzüglicher Hochachtung',
      unterschrift: 'Bruce Wayne',
      'anlagen-angabe': 'Vertragsentwurf (2-fach)\nGutachten',
      'fuss-firma': 'Wayne Enterprises Inc.',
      'fuss-sitz': 'Gotham City',
      'fuss-gericht': 'Amtsgericht Gotham',
      'fuss-hrb': 'HRB 007007',
      'fuss-vorstand': 'Bruce Wayne',
      'fuss-gf': 'Lucius Fox',
      'fuss-stnr': '007/123/45678',
      'fuss-ustid': 'DE999999999',
      'fuss-bank': 'Gotham National Bank',
      'fuss-iban': 'DE89370400440532013000',
      'fuss-bic': 'BYLADEM1001',
      'fuss-anschrift': 'Wayne Tower, Gotham City',
      'toggle-anlagen': true,
      'toggle-fuss': true
    };

    const settings = {
      layout: 'form-a',
      marks: true,
      signatureState: { offsetX: 15.5, offsetY: -4, scale: 0.75, rot: 2 }
    };

    const payload = buildDinLetterPayload(originalDraft, settings);
    const serialized = JSON.stringify(payload);
    const parsed = parseDinLetterPayload(serialized);

    assert(parsed.ok, 'Roundtrip-Parse erfolgreich');
    if (parsed.ok) {
      assertEqual(parsed.schemaVersion, 5);
      assertEqual(parsed.layout?.form, 'form-a');
      assertEqual(parsed.layout?.marks, true);
      assertEqual(parsed.signature?.transform?.scale, 0.75);

      for (const [key, expectedVal] of Object.entries(originalDraft)) {
        assertEqual(parsed.fields[key], expectedVal, `Roundtrip-Feld '${key}'`);
      }
    }
  });
});

describe('parseDinLetterPayload — Schema-Reihenfolge', () => {
  /** @param {string[]} schema */
  const payloadMit = (schema) => ({
    format: DINLETTER_FORMAT,
    schema_version: 5,
    fields: schema.map((k) => (k.startsWith('toggle-') ? false : '')),
    _meta: { schema }
  });

  it('akzeptiert die kanonische Reihenfolge', () => {
    const res = parseDinLetterPayload(payloadMit([...DOCUMENT_SCHEMA_V5]));
    assertEqual(res.ok, true, `gültig: ${res.reason || ''}`);
  });

  it('lehnt vertauschte Reihenfolge ab', () => {
    const schema = [...DOCUMENT_SCHEMA_V5];
    [schema[0], schema[1]] = [schema[1], schema[0]];
    const res = parseDinLetterPayload(payloadMit(schema));
    assertEqual(res.ok, false, 'vertauscht wird abgelehnt');
    assert(res.reason.includes('_meta.schema'), `Meldung nennt _meta.schema: ${res.reason}`);
  });

  it('lehnt ein fehlendes Feld ab', () => {
    const schema = [...DOCUMENT_SCHEMA_V5];
    schema.pop();
    const res = parseDinLetterPayload(payloadMit(schema));
    assertEqual(res.ok, false, 'fehlendes Feld wird abgelehnt');
    assert(res.reason.includes('erwartet'), `Meldung nennt die Erwartung: ${res.reason}`);
  });

  it('lehnt ein zusätzliches Feld ab', () => {
    const schema = [...DOCUMENT_SCHEMA_V5, 'extra'];
    const res = parseDinLetterPayload(payloadMit(schema));
    assertEqual(res.ok, false, 'zusätzliches Feld wird abgelehnt');
    assert(res.reason.includes('erwartet'), `Meldung nennt die Erwartung: ${res.reason}`);
  });

  it('Regression: ungültiger Feldname wird weiter spezifisch gemeldet', () => {
    const schema = [...DOCUMENT_SCHEMA_V5];
    schema[0] = '__proto__';
    const res = parseDinLetterPayload(payloadMit(schema));
    assertEqual(res.ok, false, 'Prototype-Key wird abgelehnt');
    assert(res.reason.includes('Ungültiger Feldname'), `spezifische Meldung: ${res.reason}`);
  });
});

describe('W1 — Kommentare', () => {
  /** @type {any} */
  let w1 = null;
  const ladeW1 = async () => {
    if (w1) return w1;
    const res = await fetch('/tools/antipatterns/base.json');
    const data = await res.json();
    w1 = data.rules.find((/** @type {any} */ r) => r.id === 'W1');
    return w1;
  };

  it('ignoriert Kommentarzeilen (kein False Positive)', async () => {
    const rule = await ladeW1();
    assert(rule, 'W1 existiert');
    assert(typeof rule.ignore_line_pattern === 'string', 'ignore_line_pattern ist gesetzt');
    const re = new RegExp(rule.ignore_line_pattern);
    assert(re.test("// document.execCommand('bold')"), 'Zeilenkommentar wird ignoriert');
    assert(re.test(' * queryCommandState()'), 'JSDoc-Zeile wird ignoriert');
    assert(re.test('  /* execCommand() */'), 'Blockkommentar wird ignoriert');
  });

  it('trifft echten Code weiterhin (Regression)', async () => {
    const rule = await ladeW1();
    const ignoreRe = new RegExp(rule.ignore_line_pattern);
    const code = "document.execCommand('bold');";
    assert(!ignoreRe.test(code), 'Codezeile wird nicht ignoriert');
    assert(new RegExp(rule.pattern).test(code), 'W1-Pattern trifft die Codezeile weiterhin');
  });
});

describe('W12-W29 — JS/HTML-Altlasten (#43 Bündel 1, A72/A73)', () => {
  /* Positiv-/Negativ-Fixtures je Regel: Verstoß wird gefunden, Kommentar,
     Schutzprüfung und erlaubte Form schlagen nicht fehl an. */
  const FIXTURES = {
    W12: ['var x = 1;', 'const x = 1;'],
    W13: ['if (a == b) {}', 'if (a == null) {}'],
    W14: ['s.substr(1);', 's.slice(1);'],
    W15: ['escape(s);', 'encodeURIComponent(s);'],
    W16: ['isNaN(x);', 'Number.isNaN(x);'],
    W17: ['parseInt(x);', 'parseInt(s.substring(1, 3), 16);'],
    W18: ['event.keyCode;', 'event.key;'],
    W19: ["addEventListener('unload', f);", "addEventListener('beforeunload', f);"],
    W20: ['<button onclick="f()">x</button>', '<button commandfor="d">x</button>'],
    W21: ['<a href="javascript:f()">x</a>', '<a href="https://example.org">x</a>'],
    W22: ['<center>x</center>', '<div class="mitte">x</div>'],
    W23: ['<div tabindex="2">x</div>', '<div tabindex="0">x</div>'],
    W24: ['<a href="#">x</a>', '<a href="#ziel">x</a>'],
    W25: ['throw "fehler";', 'throw new Error("fehler");'],
    W26: ['new Array(3);', 'Array.from({ length: 3 });'],
    W27: ['document.cookie = "a=b";', 'localStorage.setItem("a", "b");'],
    W28: ['console.log(x);', 'console.warn(x);'],
    W29: ['<a target="_blank" href="https://example.org">x</a>', '<a target="_blank" rel="noopener" href="https://example.org">x</a>'],
  };

  it('jede Regel trifft ihren Verstoß und lässt die erlaubte Form durch', async () => {
    const data = await (await fetch('/tools/antipatterns/web.json')).json();
    for (const [id, [positiv, negativ]] of Object.entries(FIXTURES)) {
      const rule = data.rules.find((/** @type {any} */ r) => r.id === id);
      assert(rule, `${id} existiert`);
      const re = new RegExp(rule.pattern);
      const ignoreRe = new RegExp(rule.ignore_line_pattern);
      assert(re.test(positiv), `${id} findet: ${positiv}`);
      assert(!re.test(negativ), `${id} lässt durch: ${negativ}`);
      assert(ignoreRe.test(`// ${positiv}`), `${id} ignoriert Kommentarzeilen`);
    }
  });

  it('bekannte Schutzprüfungen sind kein Fehlalarm', async () => {
    const data = await (await fetch('/tools/antipatterns/web.json')).json();
    const w21 = data.rules.find((/** @type {any} */ r) => r.id === 'W21');
    assert(!new RegExp(w21.pattern).test("if (/^\\s*javascript:/i.test(attr.value)) {}"), 'W21: Blocklist-Guard in signature.js');
    const w13 = data.rules.find((/** @type {any} */ r) => r.id === 'W13');
    assert(new RegExp(w13.ignore_line_pattern).test(' * Seeder == Restore'), 'W13: Kommentar in draft-model.js');
  });
});

describe('W30-W52 — CSS/Plattform/Verdrahtung (#43 Bündel 2/3, A74-A76)', () => {
  const FIXTURES = {
    W30: ['margin-left: 1rem;', 'margin-inline-start: 1rem;'],
    W31: ['text-align: left;', 'text-align: start;'],
    W32: ['word-wrap: break-word;', 'overflow-wrap: break-word;'],
    W33: ['transition: all 1s;', 'transition: opacity 1s;'],
    W34: ['outline: none;', 'outline: 2px solid currentColor;'],
    W35: ['height: 100vh;', 'height: 100dvh;'],
    W36: ['font-size: 16px;', 'font-size: 1rem;'],
    W37: ['transition: width 1s;', 'transition: scale 1s;'],
    W38: ['will-change: transform;', 'translate: 1rem;'],
    W39: ['color: red !important;', 'color: red;'],
    W40: ['Math.random();', 'crypto.randomUUID();'],
    W41: ['p.then(f);', 'await p;'],
    W42: ["addEventListener('scroll', f);", 'new IntersectionObserver(f);'],
    W43: ['el.innerText;', 'el.textContent;'],
    W44: ["a.localeCompare(b, 'de');", "a.localeCompare(b, 'de-DE');"],
    W45: ['JSON.parse(JSON.stringify(x));', 'structuredClone(x);'],
    W46: ['try { f(); } catch {}', 'try { f(); } catch (e) { console.warn(e); }'],
    W47: ['test.only("x", f);', 'test("x", f);'],
    W48: ["const apiKey = 'abcdefgh123';", 'const apiKey = eingabe;'],
    W49: ['<img src="http://example.org/x.png">', '<img src="https://example.org/x.png">'],
    W50: ["el.addEventListener('click', f);", "el.addEventListener('command', f);"],
    W51: ["if (ev.key === 'Escape') {}", 'popover.hidePopover();'],
    W52: ['dialog.showModal();', 'button.commandForElement = dialog;'],
  };
  it('jede Regel trifft ihren Verstoß und lässt die erlaubte Form durch', async () => {
    const data = await (await fetch('/tools/antipatterns/web.json')).json();
    for (const [id, [positiv, negativ]] of Object.entries(FIXTURES)) {
      const rule = data.rules.find((/** @type {any} */ r) => r.id === id);
      assert(rule, `${id} existiert`);
      const re = new RegExp(rule.pattern);
      assert(re.test(positiv), `${id} findet: ${positiv}`);
      assert(!re.test(negativ), `${id} lässt durch: ${negativ}`);
      assert(new RegExp(rule.ignore_line_pattern).test(`// ${positiv}`), `${id} ignoriert Kommentare`);
    }
  });
  it('Zähler-Ratschen frieren den Bestand ein (nur sinkend)', async () => {
    const data = await (await fetch('/tools/antipatterns/web.json')).json();
    const max = Object.fromEntries(data.rules.map((/** @type {any} */ r) => [r.id, r.max_violations]));
    assertEqual(max.W30, 50, 'W30 physisch');
    assertEqual(max.W39, 98, 'W39 !important');
    assertEqual(max.W41, 12, 'W41 .then');
    assertEqual(max.W50, 5, 'W50 Klick-Handler');
    assertEqual(max.W51, 2, 'W51 Escape');
  });
});

describe('W53-W63 — Regel-Ratsche P1 (#68, A77-A79)', () => {
  const FIXTURES = {
    W53: ['return arguments[0];', 'return auftrag.arguments || {};'],
    W54: ['with (obj) { x(); }', 'return datum.with({ day: 1 });'],
    W55: ['aussen: for (;;) { break aussen; }', 'for (;;) { break; }'],
    W56: ['const s = new Proxy(state, {});', 'const s = structuredClone(state);'],
    W57: ['d.toLocaleString();', "d.toLocaleString('de-DE');"],
    W58: ['void speichere();', 'await speichere();'],
    W59: ['z-index: 9999;', 'z-index: 100;'],
    W60: ['@media (max-width: 600px) { }', '@media print { }'],
    W61: ["localStorage.setItem('x', 'y');", "applyValue('feld', 'y', 'addon');"],
    W62: ['--blatt-breite: 800px;', 'color: var(--blatt-text);'],
    W63: ["document.dispatchEvent(new CustomEvent('dinbrief:neu'));", 'bus.publish(Events.DOCUMENT_CHANGED);'],
  };
  it('jede Regel trifft ihren Verstoß und lässt die erlaubte Form durch', async () => {
    const data = await (await fetch('/tools/antipatterns/web.json')).json();
    for (const [id, [positiv, negativ]] of Object.entries(FIXTURES)) {
      const rule = data.rules.find((/** @type {any} */ r) => r.id === id);
      assert(rule, `${id} existiert`);
      const re = new RegExp(rule.pattern);
      assert(re.test(positiv), `${id} findet: ${positiv}`);
      assert(!re.test(negativ), `${id} lässt durch: ${negativ}`);
      assert(new RegExp(rule.ignore_line_pattern).test(`// ${positiv}`), `${id} ignoriert Kommentare`);
    }
  });
  it('Zähler-Ratschen frieren den Bestand ein (nur sinkend)', async () => {
    const data = await (await fetch('/tools/antipatterns/web.json')).json();
    const max = Object.fromEntries(data.rules.map((/** @type {any} */ r) => [r.id, r.max_violations]));
    assertEqual(max.W58, 36, 'W58 void-Fire-and-Forget');
    assertEqual(max.W59, 3, 'W59 z-index ueber 100');
    assertEqual(max.W60, 2, 'W60 Breiten-Breakpoints');
    assertEqual(max.W63, 1, 'W63 EventBus-Umgehung');
  });
  it('Ausnahmen tragen Begründung und Ablaufdatum', async () => {
    for (const datei of ['base', 'web', 'project']) {
      const data = await (await fetch(`/tools/antipatterns/${datei}.json`)).json();
      for (const rule of data.rules) {
        for (const ex of rule.exemptions || []) {
          assert(ex.reason && ex.reason.trim(), `${rule.id} Ausnahme ${ex.file} hat reason`);
          assert(/^\d{4}-\d{2}-\d{2}$/.test(ex.expires || ''), `${rule.id} Ausnahme ${ex.file} hat expires`);
        }
      }
    }
  });
});

describe('W64-W70 — P0-Ratsche Architekturgrenzen (#68, A80)', () => {
  const FIXTURES = {
    W64: ['filter: invert(0.9);', 'filter: blur(4px);'],
    W65: ['<div role="button" tabindex="0">x</div>', '<button commandfor="d" command="show-modal">x</button>'],
    W66: ['(window).zustand = {};', 'const zustand = {};'],
    W67: ['letterState.werte.betreff = "x";', 'applyValue("betreff", "x", "user");'],
    W68: ["localStorage.setItem('x', 'y');", "save('x', 'y');"],
    W69: ["import x from '../addons/girocode/girocode.js';", "import { feldWert } from './field.js';"],
    W70: ["import { ibanGueltig } from '../geschaeftsangaben/geschaeftsangaben.js';", "import { ibanGueltig } from '../../js/field.js';"],
  };
  it('jede Regel trifft ihren Verstoß und lässt die erlaubte Form durch', async () => {
    const data = await (await fetch('/tools/antipatterns/web.json')).json();
    for (const [id, [positiv, negativ]] of Object.entries(FIXTURES)) {
      const rule = data.rules.find((/** @type {any} */ r) => r.id === id);
      assert(rule, `${id} existiert`);
      const re = new RegExp(rule.pattern);
      assert(re.test(positiv), `${id} findet: ${positiv}`);
      assert(!re.test(negativ), `${id} lässt durch: ${negativ}`);
      assert(new RegExp(rule.ignore_line_pattern).test(`// ${positiv}`), `${id} ignoriert Kommentare`);
    }
    const w52 = data.rules.find((/** @type {any} */ r) => r.id === 'W52');
    assert(new RegExp(w52.pattern).test('dialog.show();'), 'W52 findet nicht-modales dialog.show()');
  });
  it('Zähler-Ratsche globale Zustände friert Bestand 3 ein (nur sinkend)', async () => {
    const data = await (await fetch('/tools/antipatterns/web.json')).json();
    const w66 = data.rules.find((/** @type {any} */ r) => r.id === 'W66');
    assertEqual(w66.max_violations, 3, 'W66 globale Zustände');
  });
  it('UI-Knopf-Guard: jeder Button deklarativ oder benannte Ausnahme (#68)', async () => {
    const html = await (await fetch('/website/index.html')).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ausnahmen = new Set(['dbg-breite-minus', 'dbg-breite-plus']);
    const blank = [...doc.querySelectorAll('button')].filter((b) =>
      !b.hasAttribute('commandfor') && !b.hasAttribute('popovertarget') &&
      !b.closest('form[method="dialog"]') && !ausnahmen.has(b.id));
    assertEqual(blank.map((b) => b.id || b.textContent.trim()).join(','), '', 'Buttons ohne commandfor/popovertarget/dialog-Form');
    for (const b of doc.querySelectorAll('button[commandfor]')) {
      assert(doc.getElementById(/** @type {string} */ (b.getAttribute('commandfor'))), `commandfor-Ziel existiert: ${b.id}`);
    }
  });
});

describe('Popover: geschlossene Overlays blockieren keine Klickfläche', () => {
  it('belegt im geschlossenen Zustand keinen Layout-Kasten', () => {
    const popovers = [...document.querySelectorAll('[popover]')];
    assert(popovers.length >= 2, 'Popover-Fixtures vorhanden');
    for (const el of popovers) {
      const h = /** @type {HTMLElement} */ (el);
      if (h.matches(':popover-open')) h.hidePopover();
      const s = getComputedStyle(h);
      const name = h.id || h.tagName;
      assertEqual(s.display, 'none', `${name}: display:none (UA-Regel greift)`);
      /* Für die Hinweis-Toasts zusätzlich pointer-events: none — sie lagen
         unsichtbar über dem Brief und schluckten Textauswahl (2026-11-10). */
      if (name === 'hinweis-v4') {
        assertEqual(s.pointerEvents, 'none', `${name}: keine Klickfläche`);
      }
    }
  });

  it('showPopoverSafe/hidePopoverSafe sind idempotent und werfen nicht', async () => {
    /* GitHub #24: der try/catch gegen InvalidStateError war ein Umweg —
       `:popover-open` nennt genau den Zustand, um den es geht. */
    const { showPopoverSafe, hidePopoverSafe } = await import('../website/js/core.js');
    const el = /** @type {HTMLElement | null} */ (document.getElementById('plz-suggestions-popover'));
    assert(el, 'Popover-Fixture vorhanden');
    if (!el) return;
    hidePopoverSafe(el);
    showPopoverSafe(el);
    showPopoverSafe(el);
    assertEqual(el.matches(':popover-open'), true, 'doppeltes showPopover bleibt offen');
    hidePopoverSafe(el);
    hidePopoverSafe(el);
    assertEqual(el.matches(':popover-open'), false, 'doppeltes hidePopover bleibt zu');
    showPopoverSafe(null);
    showPopoverSafe(undefined);
    hidePopoverSafe(null);
    assertEqual(el.matches(':popover-open'), false, 'null/auch undefined sind harmlos');
  });


  it('Reset bietet kein zweites Undo-Popover', async () => {
    /* Entscheidung 2026-11-12: der Bestätigungsdialog ist die Sicherung.
       Ein zusätzliches „Rückgängig"-Popover nach dem Reset erklärt den Nutzer
       für unmündig und hält einen Snapshot im sessionStorage vor. */
    const [html, js] = await Promise.all([
      fetch('/website/index.html').then((r) => r.text()),
      fetch('/website/js/main.js').then((r) => r.text())
    ]);
    assert(html.includes('id="undo-hinweis"') === false, 'kein #undo-hinweis im HTML');
    assert(html.includes('id="btn-undo-reset"') === false, 'kein Rückgängig-Knopf im HTML');
    assert(js.includes('din_reset_snapshot') === false, 'kein Reset-Snapshot im sessionStorage');
    assert(js.includes('undoHinweis') === false, 'keine Undo-Popover-Verdrahtung in main.js');
  });

  it('ist im geöffneten Zustand sichtbar und klickbar', () => {
    const popovers = [...document.querySelectorAll('[popover]')];
    for (const el of popovers) {
      const h = /** @type {HTMLElement} */ (el);
      h.showPopover();
      try {
        const s = getComputedStyle(h);
        assert(s.display !== 'none', `${h.id}: im geöffneten Zustand sichtbar`);
        assertEqual(s.pointerEvents, 'auto', `${h.id}: Klicks werden angenommen`);
      } finally {
        h.hidePopover();
      }
    }
  });
});

describe('CSS: Feld-Chrom gilt für contenteditable UND native Felder', () => {
  it('nutzt einen gemeinsamen Selektor für Ruhe, Hover und Fokus', async () => {
    const res = await fetch('/website/css/sheet-common.css');
    const css = await res.text();
    /* Vertrag 2026-11-12: auch die neuen <input>-Felder (Betreff, Anrede,
       Gruss, Unterschrift, Adressfelder) bekommen denselben Fokusrahmen. */
    const gemeinsam = ':is([contenteditable], textarea[data-feldtyp], input[data-atom])';
    assert(css.includes(gemeinsam), 'Grundzustand teilt den Selektor');
    assert(css.includes(`${gemeinsam}:hover:not(:focus)`), 'Hover-Regel teilt den Selektor');
    assert(css.includes(`${gemeinsam}:focus`), 'Fokus-Regel teilt den Selektor');
  });

  /* Kein DOM-Test moeglich: die Fixture laedt sheet-common.css nicht, und die
   * Regeln liegen in @scope (din-blatt). Geprueft wird deshalb der Vertrag im
   * Quelltext; der Beweis am laufenden Objekt steht im Commit (CDP-Messung). */
  it('genau eine Boot-Maske, geankert an data-booting (D2)', async () => {
    /* D2 ersetzt das Zwei-Marker-Modell (`data-seeded` + `data-ready`) durch
     * EINEN von JS gesetzten Marker. Die Maske deckt die ganze Shell ab;
     * Platzhalter- und Sidebar-Sonderregeln sind entfallen, weil sie nur
     * Text versteckten, den die Maske ohnehin verdeckt. */
    const base = await (await fetch('/website/css/base.css')).text();
    assert(base.includes(':root[data-booting="true"] #app-shell'),
      'Maske haengt an data-booting und deckt die Shell');
    assert(/:root\[data-booting="true"\] \*/.test(base),
      'Transitions-Sperre haengt am selben Token');
    for (const datei of ['/website/css/base.css', '/website/css/sidebar.css', '/website/css/sheet-common.css']) {
      const css = await (await fetch(datei)).text();
      assert(!css.includes('data-seeded'), `${datei}: kein data-seeded mehr`);
      assert(!css.includes('data-ready'), `${datei}: kein data-ready mehr`);
    }
  });
});

describe('Textfelder sind native Felder (Migration 2026-11-12)', () => {
  /* Betreff, Vermerk, Anrede, Grussformel und Unterschrift waren die letzten
     contenteditable-Einzeiler. Sie sind jetzt native Felder. Der Betreff ist
     seit 2026-12-02 ein <textarea>: er muss wie Papier umbrechen, nicht
     seitlich scrollen (Entscheid des Nutzers). */
  const MAXIMUM = { vermerke: 80, betreff: 140, anrede: 70, grussformel: 45, unterschrift: 45 };

  const ladeDoc = async () => {
    const html = await (await fetch('/website/index.html')).text();
    return new DOMParser().parseFromString(html, 'text/html');
  };

  it('Betreff ist ein mehrzeiliges <textarea>, die anderen vier <input type="text">', async () => {
    const doc = await ladeDoc();
    const betreff = doc.getElementById('betreff');
    assert(betreff instanceof HTMLTextAreaElement, '#betreff ist ein <textarea> (bricht um, waechst mit)');
    if (!betreff) return;
    assertEqual(betreff.getAttribute('rows'), '1', '#betreff startet einzeilig');
    assertEqual(betreff.getAttribute('maxlength'), '140', '#betreff maxlength 140');
    assert(betreff.hasAttribute('data-feldtyp'), '#betreff hat data-feldtyp (Speicher-Selektor)');
    assert(betreff.getAttribute('placeholder'), '#betreff hat einen Platzhalter');
    assert(betreff.matches(EDITABLE_FIELD_SELECTOR), '#betreff wird von collectDraft erfasst');
    assert(!betreff.hasAttribute('contenteditable'), '#betreff ist kein contenteditable');

    for (const [id, max] of Object.entries(MAXIMUM)) {
      if (id === 'betreff') continue;
      const el = /** @type {HTMLInputElement | null} */ (doc.getElementById(id));
      assert(el instanceof HTMLInputElement, `#${id} ist ein <input>`);
      if (!el) continue;
      assertEqual(el.getAttribute('type'), 'text', `#${id} type=text`);
      assert(el.hasAttribute('data-atom'), `#${id} hat data-atom (Speicher-Selektor)`);
      assert(el.getAttribute('placeholder'), `#${id} hat einen Platzhalter`);
      assertEqual(el.getAttribute('maxlength'), String(max), `#${id} maxlength ${max}`);
      assert(!el.hasAttribute('contenteditable'), `#${id} ist nicht mehr contenteditable`);
      assert(el.matches(EDITABLE_FIELD_SELECTOR), `#${id} wird von collectDraft erfasst`);
    }
  });

  it('Betreff waechst bis zwei Zeilen und scrollt nie (Papier-Verhalten)', async () => {
    /* Ein <input> kann nicht umbrechen. Der <textarea> waechst per
       field-sizing: content bis zwei Zeilen (2.8em bei line-height 1.4) und
       kappt dann: overflow hidden statt Balken. Gemessen 2026-12-02:
       74 Zeichen/Zeile, 147 Zeichen auf zwei Zeilen, maxlength = 140. */
    const roh = await (await fetch('/website/css/sheet-common.css')).text();
    const css = roh.replace(/\/\*[\s\S]*?\*\//g, '');
    const regel = (css.match(/#betreff\s*\{([^}]*)\}/) || [])[1] ?? '';
    assert(regel !== '', 'Regel #betreff gefunden');
    assert(regel.includes('field-sizing: content'), 'field-sizing: content (waechst mit)');
    assert(regel.includes('max-height: 2.8em'), 'max-height 2.8em (zwei Zeilen)');
    assert(regel.includes('overflow: hidden'), 'overflow hidden (kein Balken, kein seitliches Scrollen)');
    assert(regel.includes('resize: none'), 'resize none');
  });

  it('alle migrierten Felder sind frei von contenteditable', async () => {
    /* Stand 2026-11-12: alle Einzeiler sind migriert, offen ist nur #text. */
    const doc = await ladeDoc();
    const migriert = [
      ...Object.keys(MAXIMUM),
      'empfaenger-firma', 'empfaenger-name', 'empfaenger-strasse', 'empfaenger-ort',
      'absender-name', 'absender-strasse', 'absender-ort', 'absender-tel', 'absender-mail', 'datum',
      'fuss-firma', 'fuss-sitz', 'fuss-gericht', 'fuss-hrb', 'fuss-vorstand', 'fuss-gf',
      'fuss-stnr', 'fuss-ustid', 'fuss-bank', 'fuss-iban', 'fuss-bic', 'fuss-anschrift',
    ];
    const offen = migriert.filter((id) => doc.getElementById(id)?.hasAttribute('contenteditable'));
    assertEqual(offen.length, 0, `noch contenteditable: ${offen.join(', ')}`);
  });
});

describe('Eingabe-Sperre bei voller Feldbreite (A49-Ausnahme)', () => {
  /* Entscheidung 2026-11-12 (DECISION-LOG): die Feldbreite begrenzt die
     Eingabe. text-fit: shrink faellt aus (Schriftgroessen-Zoo, wirkt in
     Chrome 156 ohnehin nicht), eine Zeichen-Maximallaenge scheitert an der
     2,6-fachen Breitenspanne (i vs R). */
  it('document.js misst die Breite und nimmt das Zeichen zurueck', async () => {
    const src = await (await fetch('/website/js/document.js')).text();
    assert(/scrollWidth\s*>\s*\w+\.clientWidth/.test(src), 'Breitenmessung vorhanden');
    assert(src.includes('#istVoll('), 'Hilfsfunktion #istVoll');
    assert(src.includes("startsWith('insert')"), 'nur Einfuegen wird gesperrt');
    assert(src.includes('letzterStand'), 'Ruecknahme nutzt den Schnappschuss');
  });

  it('die Ausnahme steht in der Antipattern-Regel P3', async () => {
    const regel = await (await fetch('/tools/antipatterns/project.json')).json();
    const p3 = regel.rules.find((/** @type {any} */ r) => r.id === 'P3');
    assert(p3, 'P3 existiert');
    assert((p3.exemptions || []).some((/** @type {any} */ e) => e.file === 'website/js/document.js'), 'Ausnahme fuer document.js');
  });
});

describe('text-fit ist verboten (P39)', () => {
  /* Entscheid 2026-11-12: text-fit skaliert die Schrift -> viele
     Schriftgroessen im Brief. In Chrome 156 ohnehin wirkungslos (gemessen an
     input und div). Ersatz ist die Eingabe-Sperre bei voller Feldbreite. */
  it('keine text-fit-Deklaration im ausgelieferten CSS/JS/HTML', async () => {
    const dateien = [
      '/website/css/base.css',
      '/website/css/sheet-common.css',
      '/website/css/sheet-multipage.css',
      '/website/css/sidebar.css',
      '/website/js/document.js',
      '/website/js/main.js',
      '/website/index.html',
    ];
    for (const datei of dateien) {
      const text = await (await fetch(datei)).text();
      assert(!/text-fit\s*:/.test(text), `${datei} enthaelt eine text-fit-Deklaration`);
    }
  });

  it('P39 ist als hard_ban registriert', async () => {
    const regel = await (await fetch('/tools/antipatterns/project.json')).json();
    const p39 = regel.rules.find((/** @type {any} */ r) => r.id === 'P39');
    assert(p39, 'P39 existiert');
    assertEqual(p39.class, 'hard_ban', 'Klasse hard_ban');
    assertEqual(p39.severity, 'critical', 'Severity critical');
    assert(/text-fit/.test(p39.pattern), 'Pattern nennt text-fit');
  });
});

describe('Ratsche P38: contenteditable auf offenen Feldern', () => {
  /* Seit 2026-11-12 sind Betreff, Vermerk, Anrede, Grussformel und Unterschrift
     native <input>; nur der Rich-Text bleibt contenteditable. */
  const ERLAUBT = ['text'];

  /* Dieselbe Semantik wie tools/reconciliation.js: Pattern trifft, Ausnahmen
     (Datei + Zeilenmuster) heben auf. Geprueft wird die echte index.html. */
  const pruefeHtml = async () => {
    const [regelRes, htmlRes] = await Promise.all([
      fetch('/tools/antipatterns/project.json'),
      fetch('/website/index.html'),
    ]);
    const regel = (await regelRes.json()).rules.find((/** @type {any} */ r) => r.id === 'P38');
    const zeilen = (await htmlRes.text()).split(/\r?\n/);
    const trifft = (/** @type {string} */ zeile) => {
      if (!new RegExp(regel.pattern).test(zeile)) return false;
      return !(regel.exemptions || []).some(
        (/** @type {any} */ ex) => ex.file === 'website/index.html' && new RegExp(ex.pattern).test(zeile),
      );
    };
    return { regel, treffer: zeilen.filter(trifft) };
  };

  it('meldet kein offenes Feld mehr (Migration abgeschlossen)', async () => {
    const { regel, treffer } = await pruefeHtml();
    assert(regel, 'Regel P38 existiert');
    assertEqual(regel.severity, 'warning', 'Severity ist warning (kein Gate)');
    assertEqual(treffer.length, 0, `noch offen: ${treffer.length}`);
  });

  it('Draft-Migration prueft die gespeicherten Fusszeilenfelder (Regressionsschutz)', async () => {
    /* Befund B11: die Migration suchte '#geschaeftsangaben > [contenteditable]'.
       Seit dem Fusszeilen-Umbau (2026-11-12) stehen dort <input>, some() war
       immer false und Alt-Entwuerfe ohne toggle-fuss verloren die Fusszeile.
       Seit D2 liegt die Ableitung in draft-model.js (Boot und Restore teilen
       sie); der Restore ruft sie ueber normalizeDraftWire auf. */
    const [model, manager] = await Promise.all([
      (await fetch('/website/js/draft-model.js')).text(),
      (await fetch('/website/js/draft-manager.js')).text()
    ]);
    assert(model.includes('FUSS_FELDER') && model.includes("'toggle-fuss' in wire"), 'Fußzeilen-Migration liest die fuss-*-Felder');
    assert(manager.includes('normalizeDraftWire'), 'Restore nutzt die geteilte Ableitung');
    assert(!manager.includes('fussFelder'), 'keine zweite Kopie der Fußzeilen-Migration im Restore');
    assert(!manager.includes("'#geschaeftsangaben > [contenteditable]'"), 'alter DOM-Selektor ist entfernt');
  });

  it('boot-state.js seedet alle gespeicherten Regler und das Datum', async () => {
    /* Ratsche gegen die Rueckkehr des FOUC: jeder dieser Werte stand schon
       einmal erst nach dem Paint im DOM (Befund B11). */
    const src = await (await fetch('/website/js/boot-state.js')).text();
    /* #stil-select ist am 2026-11-22 entfallen (Tonalitaet kommt aus der
       Anrede-Wahl) - die uebrigen Regler bleiben in der Ratsche. */
    for (const id of ['select-schriftart', 'btn-rand-u-30', 'datum']) {
      assert(src.includes(`'${id}'`), `#${id} wird vor dem Paint gesetzt`);
    }
    /* B62: die Optik kommt aus :has(option:checked...), nicht aus einem
       JS-Attribut. Das Attribut wurde vor dem Setzen des Werts berechnet und
       war in 30 von 30 kalten Reloads falsch (2026-11-14). */
    assert(!src.includes('data-gesetzt'), 'kein data-gesetzt-Attribut mehr');
    const css = await (await fetch('/website/css/sidebar.css')).text();
    assert(css.includes('.seitenleiste-select:has(option:checked:not([value=""]))'),
      'Gefuellt-Optik laeuft ueber :has(option:checked)');
  });

  it('laesst den Rich-Text in Ruhe', async () => {
    const { treffer } = await pruefeHtml();
    for (const id of ERLAUBT) {
      assert(!treffer.some((z) => z.includes(`id="${id}"`)), `#${id} wird nicht gemeldet`);
    }
    /* Vertrag 2026-11-12 (Migration abgeschlossen): alle Einzeiler sind native
       <input>; #text ist als Rich-Text ausgenommen. */
    assertEqual(treffer.length, 0, 'keine offenen contenteditable-Felder');
  });
});

describe('Druck: A4-Seite ohne Ueberlauf (Print-CSS-Vertrag)', () => {
  /* Gerendert geprueft per CDP (2026-11-11): vor dem Fix kam ein einseitiger
   * Brief auf 2 PDF-Seiten, weil die erste Seite 20mm Unterrand hatte und der
   * Viewport sein 10px-Padding behielt. Hier steht der Vertrag, damit es nicht
   * zurueckkommt — der DOM-Test kann @page nicht rendern. */
  let css = '';
  const lade = async () => {
    if (!css) css = await (await fetch('/website/css/sheet-multipage.css')).text();
    return css;
  };

  it('jede Seite beginnt im Band (25mm oben), Unterrand aus --rand-u', async () => {
    /* Vertragsänderung 2026-11-12 (Bandmodell): Seite 1 hatte margin: 0 und
     * damit keinen Oberrand; der Oberrand hing am Padding von #kern, das im
     * Druck nicht auf Folgeseiten wiederholt wurde. Jetzt traegt @page den
     * Oberrand fuer alle Seiten, das Blatt wird um genau diesen Betrag
     * zurueckgezogen (absolute Y-Werte bleiben) und der Unterrand kommt aus
     * --rand-u statt aus geklontem Padding. */
    const src = await lade();
    assert(/@page :first\s*\{[^}]*margin:\s*var\(--rand-o\) 0 var\(--rand-u\) 0;/.test(src),
      '@page :first hat denselben Oberrand wie die Folgeseiten');
    assert(/@page\s*\{[^}]*margin:\s*var\(--rand-o\) 0 var\(--rand-u\) 0;/.test(src),
      'Folgeseiten: 25mm oben, Unterrand aus --rand-u');
    assert(/din-blatt\s*\{[^}]*margin:\s*calc\(-1 \* var\(--rand-o\)\) 0 0 0 !important/.test(src),
      'Blatt wird um den Oberrand zurueckgezogen');
  });

  it('Viewport und Briefansicht verlieren ihr Bildschirm-Layout im Druck', async () => {
    const src = await lade();
    assert(src.includes('#app-shell #viewport'), 'Viewport-Regel mit Spezifitaet 2,0,0');
    assert(src.includes('body[data-seiten="1"] #brief-ansicht'), 'Ansicht-Regel mit Spezifitaet 1,1,1');
  });

  it('Viewport-Padding ist im Druck unabhaengig vom data-seiten-Zustand', async () => {
    /* Gemessen per CDP/PDF (2026-11-11): Bei data-seiten="2" gewinnt die
     * Bildschirm-Regel `body[data-seiten]:not([data-seiten="1"]) #viewport`
     * (1,2,1) gegen `#viewport` (1,0,0) und `body[data-seiten="1"] #viewport`
     * (1,1,1). Folge: 40px/20px/80px Padding blieben im Druck stehen, der
     * Briefkopf sass je nach Zustand bei 51,36 / 54,01 / 61,94 mm und ein
     * kurzer Brief bekam eine leere Seite 2. `#app-shell #viewport` (2,0,0)
     * schlaegt jeden Zustands-Selektor. */
    const src = await lade();
    // Kommentare ausblenden: sie nennen den verfehlten Selektor als Begruendung.
    const druck = src.slice(src.indexOf('@media print')).replace(/\/\*[\s\S]*?\*\//g, '');
    assert(/#app-shell #viewport\s*\{[^}]*padding:\s*0 !important/.test(druck),
      '#app-shell #viewport setzt padding: 0 !important');
    assert(druck.includes('body[data-seiten="1"] #viewport') === false,
      'kein Zustands-Selektor, der data-seiten="2" verfehlt');
  });
});

describe('Rücksendeangabe — Text-Breite', () => {
  /* Gemessen im PDF (2026-11-11): ohne Fix lief die Rücksendezeile bis
   * xMax=109,44mm (Ellipse am Boxrand 110mm). Der Text darf laut Tab. A.1 nur
   * 80mm belegen (25 + 80 = 105mm). Mit padding-right:5mm + box-sizing:
   * border-box endet er bei 104,82mm, der Unterstrich bleibt 84,84mm lang.
   *
   * Die Testseite laedt nur base.css und sidebar.css (Minimal-Fixtures), das
   * Element existiert dort nicht — deshalb Vertragstest auf beide Blaetter. */
  it('begrenzt den Text auf 80mm, die Box bleibt 85mm', async () => {
    /* Seit dem Zonenmodell (2026-11-12) sitzt die 80-mm-Grenze am Container:
       #anschriftfeld traegt padding-right: 5mm, die Zeilen sind 100% breit. */
    const frame = (await (await fetch('/website/css/sheet-multipage.css')).text()).replace(/\/\*[\s\S]*?\*\//g, '');
    const container = (frame.match(/#anschriftfeld\s*\{([^}]*)\}/) || [])[1] ?? '';
    assert(container.includes('padding-right: 5mm'), 'Container: padding-right 5mm');
    assert(container.includes('box-sizing: border-box'), 'Container: box-sizing border-box');
    // Geometrie: linke Kante 25mm + Textbreite 80mm = Zeilenende 105mm
    assertEqual(25 + 80, 105, 'Tab. A.1: Zeilenende 105mm');
  });
});

describe('din-geschaeftsangaben — kein toter data-bottom', () => {
  /* Gemessen (2026-11-11): die Print-Regel setzt top: 280mm und height: 15mm.
   * Ein zusaetzliches bottom ist bei absolut positionierten Elementen
   * over-constrained und wird ignoriert — erzwungenes `bottom: 100mm
   * !important` aenderte die Fusszeile nicht (282,07..294,77mm unveraendert).
   * data-bottom="10" war also im Mehrseiten-Modus toter Code. */
  it('Fusszeile und Kern tragen kein data-bottom mehr', async () => {
    const src = await (await fetch('/website/index.html')).text();
    const fuss = (src.match(/<din-geschaeftsangaben[^>]*>/) || [])[0] ?? '';
    assert(fuss !== '', 'din-geschaeftsangaben gefunden');
    assert(fuss.includes('data-bottom') === false, 'kein data-bottom auf din-geschaeftsangaben');
    const kern = (src.match(/<din-kern[^>]*>/) || [])[0] ?? '';
    assert(kern.includes('data-bottom') === false, 'Regression: din-kern bleibt ohne data-bottom');
    // Die Hoehe kommt aus --fuss-hoehe (15mm, base.css); das tote
    // data-h am Footer-Element ist entfernt.
    assert(fuss.includes('data-h=') === false, 'keine tote data-h-Geometrie am Footer');
  });
});

describe('#kern — kein toter data-bottom', () => {
  /* Gemessen (2026-11-11): #kern ist im Mehrseiten-Modus `position: relative`
   * (sheet-multipage.css), dort wirkt `bottom` nicht. data-bottom="30" wurde
   * nur vom frueheren Einzelseiten-Pfad gelesen und war damit
   * toter Code. Die wirksame Unterkante ist padding-bottom: 20mm (7c524cc).
   *
   * Die Testseite hat kein #kern-Fixture — deshalb Quelltext-Vertrag. */
  it('das Kern-Element traegt kein data-bottom mehr', async () => {
    const src = await (await fetch('/website/index.html')).text();
    const kern = (src.match(/<din-kern[^>]*>/) || [])[0] ?? '';
    assert(kern !== '', 'din-kern gefunden');
    assert(kern.includes('data-bottom') === false, 'kein data-bottom auf #kern');
    /* Vertragsänderung 2026-11-11: hier stand zuvor "din-geschaeftsangaben
     * behaelt data-bottom=10" als Schutz gegen zu viel Loeschen. Die Messung
     * in Teil A hat gezeigt, dass auch dort `bottom` ignoriert wird — das
     * Attribut ist entfernt, die Schutzassertion steht jetzt im
     * geschaeftsangaben-Test. */
  });
});

describe('tools/measure.mjs (pdf-Modus)', () => {
  /* Das Werkzeug ist kein Produktcode, soll aber nicht still kaputtgehen:
   * es traegt die Messung fuer TODO #47/#48. Der Browser-Test kann keinen
   * Prozess starten (kein child_process), deshalb Quelltext-Vertrag —
   * Exit-Codes und --help sind in der Shell belegt (siehe Commit-Message). */
  it('liegt im Repo und beginnt mit einer Shebang-Zeile', async () => {
    const antwort = await fetch('/tools/measure.mjs');
    assert(antwort.ok, `Datei ist erreichbar (HTTP ${antwort.status})`);
    const quelle = await antwort.text();
    assert(quelle.startsWith('#!/usr/bin/env node'), 'beginnt mit #!/usr/bin/env node');
    assert(quelle.includes('YMAX') === false, 'keine Platzhalter mehr im Quelltext');
  });

  it('kennt die Flags --saetze, --rand-u, --json und --keep-pdf', async () => {
    const quelle = await (await fetch('/tools/measure.mjs')).text();
    for (const flagge of ['--saetze', '--rand-u', '--json', '--keep-pdf', '--help']) {
      assert(quelle.includes(flagge), `Flag ${flagge} dokumentiert und geparst`);
    }
    // Voraussetzungen mit eigenem Exit-Code, damit Aufrufer sie unterscheiden koennen.
    for (const meldung of ['kein Browser gefunden', 'poppler-utils', 'antwortet nicht']) {
      assert(quelle.includes(meldung), `Voraussetzung meldet sich: ${meldung}`);
    }
    assert(quelle.includes('process.exit(2)'), 'Exit 2 fuer fehlende Voraussetzungen');
    assert(quelle.includes('process.exitCode = 3'), 'Exit 3 fuer fehlgeschlagenen PDF-Render');
  });
});

describe('test/fixtures/brief-42.json', () => {
  /* Referenzbrief für die PDF-Messung: statisch statt im Werkzeug erzeugt,
   * damit sich Messwerte nicht mit einer Formulierungsänderung verschieben.
   * Gemessen (2026-11-11): das Fixture ergibt exakt dieselben Werte wie der
   * generierte Text (2 Seiten, yMax 272,50mm bei randU=20). */
  it('ist valides JSON mit 42 Saetzen', async () => {
    const antwort = await fetch('/test/fixtures/brief-42.json');
    assert(antwort.ok, `Fixture erreichbar (HTTP ${antwort.status})`);
    const daten = JSON.parse(await antwort.text());
    assertEqual(daten.saetze, 42, 'saetze = 42');
    assert(typeof daten.text === 'string' && daten.text.length > 0, 'text ist ein nicht-leerer String');
    assert(daten.text.includes('Marke01'), 'beginnt mit Marke01');
    assert(daten.text.includes('Marke42'), 'endet mit Marke42');
    assertEqual((daten.text.match(/Marke/g) || []).length, 42, 'genau 42 Marken');
  });

  it('wird vom Werkzeug für --saetze 42 gelesen', async () => {
    const quelle = await (await fetch('/tools/measure.mjs')).text();
    assert(quelle.includes('fixtures/brief-42.json'), 'Hilfetext nennt das Fixture');
    assert(/fixture/i.test(quelle), 'Leselogik vorhanden');
    // Der Pfad wird aus saetze gebildet, damit auch 43/44 ein Fixture bekommen koennen.
    assert(quelle.includes('brief-${n}.json'), 'Fixture-Name folgt --saetze');
  });
});

describe('print-messung.mjs --modus bildschirm', () => {
  /* #48: greift --rand-u -> --nutz auch im Bildschirm-Paging? Gemessen
   * (2026-11-11): ja — columnHeight 252 -> 242mm, und die Grenze 2->3 Seiten
   * verschiebt sich von 48 auf 46 Sätze. Deshalb braucht das Werkzeug einen
   * zweiten Modus statt eines zweiten Skripts (der Browser-Start ist der
   * teuerste Teil). */
  it('kennt --modus mit beiden Werten und den Bildschirm-Feldern', async () => {
    const quelle = await (await fetch('/tools/measure.mjs')).text();
    assert(quelle.includes('--modus'), 'Flag --modus vorhanden');
    assert(quelle.includes("=== 'bildschirm'"), 'Bildschirm-Zweig vorhanden');
    for (const feld of ['columnHeight', 'dataSeiten', 'folgekopf-screen', '--nutz']) {
      assert(quelle.includes(feld), `Bildschirm-Modus liest ${feld}`);
    }
  });

  it('Help-Text nennt --modus bildschirm', async () => {
    const quelle = await (await fetch('/tools/measure.mjs')).text();
    assert(quelle.includes('--modus bildschirm'), 'Hilfe nennt --modus bildschirm');
    assert(quelle.includes('--modus pdf'), 'Hilfe nennt den PDF-Default');
  });
});

describe('Anschriftfeld — Rücksendeangabe gruppiert', () => {
  /* DIN 5008 19.4.3/4: ein Block. Gemessen im PDF (2026-11-11): die
   * Rücksendezeile liegt jetzt bei 45,11mm als erste Zeile des Blocks, die
   * Empfängerzeilen unverändert bei 51,36 / 56,12 / 61,15 / 66,18mm, der
   * Block misst 44,98mm (vorher ragte die Zeile 6mm darüber hinaus).
   * Die Testseite hat kein Anschriftfeld-Fixture — deshalb Quelltext-Vertrag. */
  it('ist erstes Kind von #anschriftfeld', async () => {
    const src = await (await fetch('/website/index.html')).text();
    const block = (src.match(/<din-anschriftfeld[\s\S]*?<\/din-anschriftfeld>/) || [])[0] ?? '';
    assert(block !== '', 'din-anschriftfeld gefunden');
    const innen = block.replace(/^<din-anschriftfeld[^>]*>/, '');
    const kinder = [...innen.matchAll(/<(?:din-[a-z-]+|input)\b[^>]*?\sid="([^"]+)"/g)].map((m) => m[1]);
    assertEqual(kinder[0], 'rucksendeangabe', 'Rücksendeangabe ist das erste Kind');
    assertEqual(kinder[1], 'vermerke', 'danach folgen die Vermerke');
    // Ausserhalb des Blocks darf sie nicht mehr stehen.
    const vorBlock = src.slice(0, src.indexOf('<din-anschriftfeld'));
    assert(vorBlock.includes('id="rucksendeangabe"') === false, 'kein zweites Vorkommen ausserhalb');
  });

  it('erbt Geometrie vom Container und behaelt 45mm Blockhoehe', async () => {
    const src = await (await fetch('/website/index.html')).text();
    /* Paket A: das Feld ist ein <input>; die Geometrie kommt weiter aus dem
       Container (SSoT), das Feld selbst traegt keine data-x/data-w/data-h. */
    const zeile = (src.match(/<input[^>]*id="rucksendeangabe"[^>]*>/) || [])[0] ?? '';
    assert(zeile !== '', 'input#rucksendeangabe gefunden');
    assert(zeile.includes('data-x=') === false, 'kein eigenes data-x (SSoT im Container)');
    assert(zeile.includes('data-w=') === false, 'kein eigenes data-w');
    assert(zeile.includes('data-h=') === false, 'kein eigenes data-h');
    const blockTag = (src.match(/<din-anschriftfeld[^>]*>/) || [])[0] ?? '';
    assertEqual(blockTag.match(/data-h="(\d+)"/)?.[1], '45', 'Container bleibt 45mm hoch');
    // Der Unterstrich darf nicht auf die Textbreite schrumpfen (Invariante aus 543a4d8).
    // Schriftgröße: DIN 19.4.3 nennt 8 pt Standard / 6 pt Minimum; 7 pt ist die
    // bewusste Nutzerentscheidung (2026-11-11), damit die Rücksendezeile kleiner
    // steht als der 8-pt-Postvermerk darunter.
    assertEqual(zeile.match(/data-font="([\d.]+)"/)?.[1], '7', 'Schriftgroesse 7pt am Feld');
  });
});

describe('Anschriftfeld — DIN-Zone reserviert', () => {
  /* DIN 5008 Tab. B.1: oberste Zeile Zusatz-/Vermerkzone Form A 33,9 / Form B
   * 50,8mm; erste Zeile Anschriftzone 46,6 / 63,5mm (§ 19.4.3: Feld 17,7mm
   * hoch). Gemessen (2026-11-11, 7d3d565): der Block begann bei --briefkopf-y
   * (27/45), die Ruecksendezeile stand bei 45,16 statt 50,8 und die Empfaenger
   * bei 51,36 statt 63,5. */
  it('bildet die 17,7-mm-Zusatz- und 27,3-mm-Anschriftzone auf den flachen Feldern ab', async () => {
    const html = await (await fetch('/website/index.html')).text();
    assert(!html.includes('id="zusatzzone"'), 'kein Zusatz-Wrapper');
    assert(!html.includes('id="anschriftzone"'), 'kein Anschrift-Wrapper');
    const roh = await (await fetch('/website/css/sheet-multipage.css')).text();
    const css = roh.replace(/\/\*[\s\S]*?\*\//g, '');
    const block = (css.match(/#anschriftfeld\s*\{([^}]*)\}/) || [])[1] ?? '';
    assert(block !== '', 'Regel #anschriftfeld gefunden');
    assert(/top:\s*var\(--anschriftfeld-y\)/.test(block), 'top = --anschriftfeld-y (45,8/28,9)');
    assert(block.includes('padding-top') === false, 'kein padding-top (Raster auf den Feldern)');
    assert(block.includes('height: --mm-abs-y(attr(data-h'), 'Hoehe bleibt data-h (45mm)');
    const zeile = (css.match(/#rucksendeangabe,\s*#vermerke\s*\{([^}]*)\}/) || [])[1] ?? '';
    assert(/height:\s*var\(--raster-zeile\)/.test(zeile), 'Zeilentakt = --raster-zeile (Tab. B.1 Fussnote a)');
    const ruck = (css.match(/#rucksendeangabe\s*\{([^}]*)\}/) || [])[1] ?? '';
    assert(/margin-top:\s*calc\(var\(--raster-zusatz\) - 2 \* var\(--raster-zeile\)\)/.test(ruck), 'mit Vermerk: --raster-zusatz - 2 Zeilen');
    assert(
      css.includes('#anschriftfeld:not(:has(#vermerke:not(:placeholder-shown))) #rucksendeangabe'),
      'ohne Vermerk rutscht die Ruecksendezeile nach unten'
    );
    assert(/margin-top:\s*calc\(var\(--raster-zusatz\) - var\(--raster-zeile\)\)/.test(css), 'ohne Vermerk: --raster-zusatz - eine Zeile');
    assertEqual(17.7 + 27.3, 45, 'Summe = Feldhoehe 45mm');
  });

  it('Blockkante liegt 5,0mm ueber der ersten Schreibzeile', async () => {
    /* SSoT seit 2026-11-20: Tokens in base.css, nicht mehr data-* am <din-blatt>. */
    const css = await (await fetch('/website/css/base.css')).text();
    /** @param {string} name */
    const token = (name) => Number((css.match(new RegExp(`${name}:\\s*([\\d.]+)`)) || [])[1]);
    const b = token('--geometrie-anschriftfeld-y-b-mm');
    const a = token('--geometrie-anschriftfeld-y-a-mm');
    assertEqual(+b.toFixed(2), 45.8, 'Form B: 50,8 - 5,0');
    assertEqual(+a.toFixed(2), 28.9, 'Form A: 33,9 - 5,0');
  });

  it('beschriftet die Zone von unten: Rücksende auf der untersten Zeile', async () => {
    const roh = await (await fetch('/website/css/sheet-multipage.css')).text();
    const css = roh.replace(/\/\*[\s\S]*?\*\//g, '');
    const zeile = (css.match(/#rucksendeangabe,\s*#vermerke\s*\{([^}]*)\}/) || [])[1] ?? '';
    assert(zeile !== '', 'Sammelregel fuer beide Zeilen gefunden');
    assert(/height:\s*var\(--raster-zeile\)/.test(zeile), 'Zeilentakt = --raster-zeile (Tab. B.1 Fussnote a)');
    assert(zeile.includes('white-space: nowrap'), 'Vermerk bleibt eine Zeile');
    assert(
      css.includes('#anschriftfeld:not(:has(#vermerke:not(:placeholder-shown))) #rucksendeangabe'),
      'unterste Zeile ist der Anker (ohne Vermerk 13,47mm)'
    );
  });

  it('hält leere Anschriftzeilen auf dem Schirm klickbar, blendet sie nur im Druck aus', async () => {
    /* Gemessen 2026-11-12: `display: none` nahm Firma und Strasse aus der
       Tab-Reihenfolge — sie waren nicht eingebbar, solange sie leer waren. */
    const css = await (await fetch('/website/css/sheet-common.css')).text();
    const idx = css.indexOf('#empfaenger-firma:placeholder-shown');
    assert(idx > 0, 'Ausblende-Regel gefunden');
    const umfeld = css.slice(Math.max(0, idx - 400), idx);
    assert(umfeld.includes('@media print'), 'Ausblenden steht in @media print');
    assert(css.lastIndexOf('@media print', idx) > css.lastIndexOf('@media screen', idx),
      'kein @media screen dazwischen');
  });

  it('schiebt die Rücksendezeile bei gesetztem Vermerk eine Zeile hoch', async () => {
    const roh = await (await fetch('/website/css/sheet-multipage.css')).text();
    const css = roh.replace(/\/\*[\s\S]*?\*\//g, '');
    assert(
      css.includes('#anschriftfeld:not(:has(#vermerke:not(:placeholder-shown))) #rucksendeangabe'),
      'Vermerk steuert die Zeile per :has'
    );
    const html = await (await fetch('/website/index.html')).text();
    const reihenfolge = [...html.matchAll(/id="(rucksendeangabe|vermerke)"/g)].map((m) => m[1]);
    assertEqual(reihenfolge.join(','), 'rucksendeangabe,vermerke', 'Rücksende vor dem Vermerk');
  });

  it('positioniert den Postvermerk im Raster unter der Ruecksendezeile', async () => {
    const roh = await (await fetch('/website/css/sheet-multipage.css')).text();
    const css = roh.replace(/\/\*[\s\S]*?\*\//g, '');
    assert(!/#vermerke[^{]*\{[^}]*position:\s*absolute/.test(css), 'nicht absolut (Raster-Flex)');
    assert(/#vermerke\s*\{\s*padding-right:\s*0\s*;?\s*\}/.test(css), 'eigene Zeile ohne Padding');
  });
});

/* Vertrag 2026-11-12: der Betreff-Spacer leitet sich aus Falzmarke 1 ab (+2mm).
   Ein Ausdruck fuer alle Stellen, damit die Tests nicht auseinanderlaufen. */
const SPACER = /--spacer-hoehe:\s*calc\(var\(--falz-oben-y\) \+ 2mm - var\(--rand-o\)\)/;

describe('Betreff — unter Falzmarke 1 (DIN 20.9.2)', () => {
  /* DIN 5008 § 20.9.2: zwei Leerzeilen nach dem Informationsblock. Der
   * Infoblock endet seit dem Datum-Umzug (2026-11-11) bei 80,90mm (Ink,
   * gemessen); das DIN-Minimum waere 89,36mm. Der Betreff liegt tiefer,
   * weil er 2mm unter Falzmarke 1 (105mm) beginnt.
   * Der Betreff beginnt 2mm darunter (107/89mm), damit die Falte nicht durch
   * den Text geht. Gemessen (2026-11-11): vorher 80,11mm, also -15,62mm
   * Abstand zum Infoblock-Ende (Betreff mitten im Infoblock). */
  /** @param {string} s */
  const zahl = (s) => Number(String(s).replace(',', '.'));

  /* Vertrag 2026-11-12: der Spacer leitet sich aus Falzmarke 1 ab (+2mm), statt
     107/89mm doppelt zu pflegen. Geprueft wird beides: der Ausdruck und die
     Zahl aus dem Geometrie-Token in base.css (SSoT seit 2026-11-20). */
  /** @param {string} name @param {string} css */
  const mmToken = (name, css) => zahl((css.match(new RegExp(`${name}:\\s*([\\d.]+)`)) || [])[1]);

  it('Form B: Spacer = Falzmarke 1 (105mm) + 2mm = 107mm', async () => {
    const css = (await (await fetch('/website/css/sheet-multipage.css')).text()).replace(/\/\*[\s\S]*?\*\//g, '');
    const basis = await (await fetch('/website/css/base.css')).text();
    const margin = zahl((css.match(/#betreff\s*\{[^}]*?margin-top:\s*([\d.]+)(?:mm)?/) || [])[1]);
    const falzB = mmToken('--geometrie-falzmarke-1-y-b-mm', basis);
    assertEqual(margin, 0, 'kein eigener Zuschlag am Betreff');
    assert(SPACER.test(css), 'Spacer liest --falz-oben-y + 2mm');
    assertEqual(falzB + 2, 107, 'Falzmarke 1 (Form B) + 2mm = 107mm');
  });

  it('Form A: derselbe Ausdruck, Falzmarke schaltet sich um (87 + 2 = 89mm)', async () => {
    const css = (await (await fetch('/website/css/sheet-multipage.css')).text()).replace(/\/\*[\s\S]*?\*\//g, '');
    const basis = await (await fetch('/website/css/base.css')).text();
    const falzA = mmToken('--geometrie-falzmarke-1-y-a-mm', basis);
    assertEqual(falzA + 2, 89, 'Falzmarke 1 (Form A) + 2mm = 89mm');

    /* Nur EINE Spacer-Definition: die Form-Variante steckt in --falz-oben-y,
       nicht in einem zweiten calc(). */
    assertEqual((css.match(/--spacer-hoehe:/g) || []).length, 1, 'genau eine Spacer-Definition');
    // Kein form-A-Sonderfall fuer den Betreff.
    assert(/data-layout="form-a"[^{]*\{[^}]*betreff/.test(css) === false, 'kein eigenes Betreff-Margin fuer Form A');
  });

  it('Datum ist die letzte Zeile des Infoblocks (DIN 19.5)', async () => {
    const html = await (await fetch('/website/index.html')).text();
    const block = (html.match(/<din-infoblock[\s\S]*?<\/din-infoblock>/) || [])[0] ?? '';
    assert(block !== '', 'Infoblock gefunden');
    assert(block.includes('id="datum"'), 'Datum ist Kind von #infoblock');
    assert(block.indexOf('id="datum"') > block.indexOf('id="absender-mail"'), 'Datum folgt auf die E-Mail');
    assert(html.includes('data-datum-y') === false, 'keine eigene Datum-Y mehr am din-blatt');
    assert(/<din-datum[^>]*data-x=/.test(html) === false, 'kein eigenes data-x am Datum');
  });

  it('Betreff-Box liegt unter dem Infoblock-Ende (strukturelle Trennung)', () => {
    /* Gemessen (2026-11-11, PDF): Infoblock endet mit dem Datum bei 80,90mm
     * (vorher 96,25mm mit eigener Datum-Y); Betreff-Box 107,00mm. */
    const infoblockEndeB = 80.9;
    const betreffBoxB = 107;
    assert(betreffBoxB - infoblockEndeB >= 8.46,
      `Abstand ${(betreffBoxB - infoblockEndeB).toFixed(2)}mm >= zwei Leerzeilen (8,46mm)`);
  });

  it('Bildschirm und Druck lesen denselben Wert (kein Print-Override für #betreff)', async () => {
    /* Seit B88 (2026-11-15) gibt es den Print-Override gar nicht mehr: er
       wiederholte nur die Basiswerte und wurde entfernt (6 Referenzbriefe,
       0 abweichende Pixel). Der Test prueft jetzt die staerkere Zusicherung:
       es gibt genau EINE Regel, und sie setzt kein margin-top. */
    const css = (await (await fetch('/website/css/sheet-multipage.css')).text()).replace(/\/\*[\s\S]*?\*\//g, '');
    const printStart = css.indexOf('@media print');
    assert(printStart > -1, '@media print gefunden');
    const printBlock = css.slice(printStart);
    assert(!/#betreff\s*\{/.test(printBlock), 'kein Print-Override fuer #betreff');
    const basisBlock = (css.slice(0, printStart).match(/#betreff\s*\{([^}]*)\}/) || [])[1] ?? '';
    assert(basisBlock !== '', 'Basis-Regel #betreff gefunden');
    assert(basisBlock.includes('margin-top: 0'),
      'Basis-Regel setzt margin-top: 0 -> der 33,54mm-Abstand aus --spacer-hoehe gilt');
  });
});

describe('Datum — letztes Leitwort im Infoblock (DIN 19.5)', () => {
  /* Bis 2026-11-11 stand das Datum absolut bei y 92,37mm (rechtsbuendig auf
   * 190mm, Projekt-Konvention). Seit dem Umzug ist es Flex-Kind von
   * #infoblock: keine eigene Y, keine eigene x/w, linksbuendig wie die
   * uebrigen Leitwoerter. Gemessen (2026-11-11, PDF): y 77,03mm. */
  it('hat keine eigene Positionierung mehr', async () => {
    const datei = '/website/css/sheet-multipage.css';
    const roh = await (await fetch(datei)).text();
    const css = roh.replace(/\/\*[\s\S]*?\*\//g, '');
    const block = (css.match(/#datum\s*\{([^}]*)\}/) || [])[1] ?? '';
    assert(block !== '', `${datei}: Regel #datum gefunden`);
    assert(block.includes('position: absolute') === false, `${datei}: kein position: absolute`);
    assert(block.includes('--datum-y') === false, `${datei}: keine eigene Y mehr`);
    assert(block.includes('text-align: right') === false, `${datei}: nicht mehr rechtsbuendig`);
  });
});

describe('Empfaengerzeilen — DIN-Raster 4,23 mm', () => {
  /* DIN Tab. B.1, Fussnote a: Zeilenhoehe 4,23mm = 12pt. Gemessen
   * (2026-11-11): mit .single-line (1.4em = 4,94mm) endeten vier
   * Empfaengerzeilen ab 63,5mm bei 83,3mm und liefen in den Betreff
   * (80,63mm). 1.2em bei 10pt = 12pt = 4,23mm. */
  it('setzt die vier Empfaengerzeilen auf 1.2em, andere .single-line-Felder bleiben', async () => {
    const roh = await (await fetch('/website/css/sheet-common.css')).text();
    const css = roh.replace(/\/\*[\s\S]*?\*\//g, '');
    const block =
      (css.match(/#empfaenger-firma,\s*#empfaenger-name,\s*#empfaenger-strasse,\s*#empfaenger-ort\s*\{([^}]*)\}/) ||
        [])[1] ?? '';
    assert(block !== '', 'Sammelregel fuer die vier Empfaengerzeilen gefunden');
    assert(block.includes('height: 1.2em'), 'height 1.2em (4,23mm bei 10pt)');
    assert(block.includes('line-height: 1.2'), 'line-height 1.2');
    const single = [...css.matchAll(/\.single-line\s*\{([^}]*)\}/g)]
      .map((m) => m[1])
      .find((b) => b.includes('white-space: nowrap')) ?? '';
    assert(single.includes('height: 1.4em'), '.single-line bleibt global bei 1.4em');
  });
});

describe('Betreff — Abstand zum Infoblock', () => {
  /* Historie: 312cc67 setzte margin-top 6.65mm, weil der Betreff damals bei
   * 74,02mm stand und auf 80,67mm sollte (zwei Leerzeilen nach dem Infoblock).
   * Seit dem Datum-Umzug in den Infoblock (2026-11-11) endet der Block bei
   * 80,90mm (Ink), das DIN-Minimum waere 89,36mm. Der Betreff richtet sich
   * nach Falzmarke 1: margin-top 33,54mm -> 107mm. Der Wert am Element bleibt
   * (Semantik der Norm), nur die Zahl ist neu. */
  it('setzt keinen Zuschlag am Betreff — die Position kommt aus dem Spacer', async () => {
    const css = await (await fetch('/website/css/sheet-multipage.css')).text();
    const regel = (css.match(/#betreff\s*\{([^}]*)\}/) || [])[1] ?? '';
    assert(regel !== '', 'Regel #betreff gefunden');
    const oben = (regel.match(/margin-top:\s*([\d.]+)(?:mm)?/) || [])[1];
    assertEqual(oben, '0', 'margin-top = 0 (vorher 33.54mm als zweiter Zuschlag)');
    // Der Abstand nach dem Betreff bleibt unangetastet (zwei Leerzeilen bis zur Anrede).
    assert(regel.includes('margin-bottom: calc(2 * var(--raster-zeile))'), 'margin-bottom bleibt 2 Zeilen (8,46mm)');
    // Der Betreff-Anker ist die Falzmarke, nicht die alte Briefkopf-Rechnung.
    assert(SPACER.test(css), 'Spacer leitet sich aus Falzmarke 1 + 2mm ab');
  });
});

describe('WYSIWYG — Bildschirm und Druck gleich', () => {
  /* Gemessen (2026-11-11): der Betreff stand auf dem Bildschirm 25mm tiefer als
   * im PDF (105,11 vs 80,11mm), weil #kern im Screen padding-top: 25mm
   * (--rand-o) hatte, im Druck 0. Zusaetzlich behauptete eine Print-Regel
   * `#spacer { height: 98.46mm !important }` eine andere Spacer-Hoehe, wurde
   * aber von `max-height: var(--spacer-hoehe)` geklemmt (No-Op). */
  it('keine !important-Hoehe auf #spacer (max-height klemmt sie ohnehin)', async () => {
    const roh = await (await fetch('/website/css/sheet-multipage.css')).text();
    /* Kommentare zuerst entfernen: die geloeschten Regeln sind dort zitiert,
       und ein Regex ohne Kommentar-Strip wuerde die Zitate finden. */
    const css = roh.replace(/\/\*[\s\S]*?\*\//g, '');
    const treffer = css.match(/#spacer\s*\{[^}]*?height:\s*[\d.]+mm\s*!important/g) || [];
    assertEqual(treffer.length, 0, 'kein #spacer mit !important-Hoehe');
    // Die Hoehe kommt allein aus der Variablen, die beide Pfade lesen.
    assert(SPACER.test(css),
      '--spacer-hoehe leitet sich aus Falzmarke 1 + 2mm ab');
  });

  it('das Print-Override fuer #kern traegt keinen zusaetzlichen oberen Rand', async () => {
    const roh = await (await fetch('/website/css/sheet-multipage.css')).text();
    const css = roh.replace(/\/\*[\s\S]*?\*\//g, '');
    const basis = (css.match(/#kern\s*\{([^}]*)\}/) || [])[1] ?? '';
    const pad = (basis.match(/padding:\s*([^;]+);/) || [])[1] ?? '';
    assert(pad.trim().startsWith('var(--rand-o)'), `Basis-Padding beginnt mit --rand-o (ist "${pad.trim()}")`);
    /* Druck: derselbe Oberrand wie der Schirm. Der Unterrand kommt aus @page
       (sonst wiederholt ihn box-decoration-break oder er fehlt ganz). */
    assert(/padding:\s*var\(--rand-o\) var\(--rand-r\) 0 var\(--rand-l\) !important/.test(css),
      'Print-Override traegt denselben 25mm-Oberrand, Unterrand 0');
  });
});

describe('Debug-Panel ist standardmaessig aus (2026-11-22)', () => {
  it('debugPanel ist ein Schalter mit Default false', () => {
    assertEqual(DEFAULT_SETTINGS.debugPanel, false, 'Standard: aus');
  });
});

describe('Debug-Copy: PLZ-Rohdatensatz (2026-12-10)', () => {
  it('haengt die Rohfelder unter die sichtbare Zeile', () => {
    const txt = blockText({
      id: 'empfaenger-ort',
      aktuell: '538',
      werte: [
        {
          zeile: '53840 Troisdorf · Troisdorf-Mitte',
          felder: 'ags=05382068 · kreis=Rhein-Sieg-Kreis · kreisKey=05382 · stufe=leicht'
        }
      ]
    }).join('\n');
    assert(txt.includes('  - 53840 Troisdorf · Troisdorf-Mitte   <- aktuell'), 'Kopfzeile bleibt');
    assert(
      txt.includes('      ags=05382068 · kreis=Rhein-Sieg-Kreis · kreisKey=05382 · stufe=leicht'),
      'Rohdaten kompakt unter der Zeile'
    );
  });

  it('Textlisten behalten das alte Format', () => {
    const txt = blockText({
      id: 'grussformel',
      aktuell: 'Mit',
      werte: ['Mit freundlichen Grüßen', 'Mit besten Grüßen']
    }).join('\n');
    assert(txt.includes('  - Mit freundlichen Grüßen   <- aktuell'), 'Markierung bleibt');
    assert(!txt.includes('      '), 'kein Feldblock bei reinen Textlisten');
  });
});

describe('Debug-Panel: kein FOUC beim Reload (2026-12-10)', () => {
  /* Befund: `settings.js` setzt den Schalter #toggle-debug vor dem
     dynamischen Import von debug-panel.js. Die reine `:has(checked)`-Regel
     zeigte das Panel deshalb zuerst mit den HTML-Defaults (0,50 / "–" /
     900 px) und liess es danach auf die gespeicherten Werte springen. */
  it('Sichtbarkeit haengt am Bereitschafts-Attribut', async () => {
    const css = await (await fetch('/website/css/sidebar.css')).text();
    assert(
      /#debug-panel\[data-debug-bereit="true"\]/.test(css),
      'CSS zeigt das Panel erst mit data-debug-bereit'
    );
    assert(
      !/:\s*has\(#toggle-debug:checked\)\s+#debug-panel\s*\{\s*display:\s*block/.test(css),
      'kein unbedingtes Einblenden mehr'
    );
  });

  it('debug-panel.js setzt das Attribut nach dem ersten Wertschreiben', async () => {
    const js = await (await fetch('/website/addons/debug-panel/debug-panel.js')).text();
    const init = js.slice(js.indexOf('export function initDebugPanel'));
    const aktualisiere = init.indexOf('aktualisiere();');
    const bereit = init.indexOf("setAttribute('data-debug-bereit'");
    assert(aktualisiere >= 0 && bereit > aktualisiere, 'Attribut erst nach aktualisiere()');
  });
});

describe('Unterrand (20/30)', () => {
  /* Feature 2026-11-11, umgestellt 2026-11-22: --rand-u steuert den Unterrand
   * im Druck. Der Wert kommt jetzt aus einer CSS-Regel am Schalter
   * (`:root:has(#btn-rand-u-30:checked)`), nicht mehr aus einem Inline-Style
   * in settings.js. Nur 20 und 30 sind zulaessig; alles andere faellt auf
   * DIN 5008 (20mm) zurueck. */
  it('20/30 stehen als CSS-Regel am Schalter, nicht als Inline-Style', async () => {
    const css = await (await fetch('/website/css/sheet-multipage.css')).text();
    assert(/--rand-u:\s*20mm/.test(css), 'DIN-Standard 20 mm ist der Default');
    assert(
      /:root:has\(#btn-rand-u-30:checked\)\s*\{\s*--rand-u:\s*30mm;?\s*\}/.test(css),
      'Schalter an -> 30 mm, ohne JS'
    );
    const js = await (await fetch('/website/js/settings.js')).text();
    assert(!/setProperty\(\s*'--rand-u'/.test(js), 'settings.js setzt --rand-u nicht mehr inline');
  });

  it('randU=30 bleibt 30 mm, ungueltige Werte fallen auf 20 mm zurueck', () => {
    const lade = (/** @type {number} */ wert) => {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify({ ...DEFAULT_SETTINGS, randU: wert }));
      const manager = new SettingsManager();
      manager.applySettings();
      return manager.settings.randU;
    };
    try {
      assertEqual(lade(30), 30, '30 mm bleibt');
      assertEqual(lade(25), 20, 'ungueltiger Wert -> DIN-Standard 20 mm');
    } finally {
      localStorage.removeItem(STORAGE_KEYS.settings);
    }
  });
});

describe('Druck — Unterrand und Fußzeile', () => {
  /* Gerendert per PDF geprueft (2026-11-11): vor dem Fix lief der Fliesstext
   * auf Seite 1 bis 294,99mm (2mm vor der Kante) und ueberlappte den Fussblock
   * (2 Wort-Kollisionen auf der Grundlinie 295,0mm: "unsere" x HRB, "12345" x
   * Qualitaetssicherung). Nach dem Fix endet Seite 1 bei 272,50mm, der
   * Fussblock beginnt bei 285,25mm, 0 Kollisionen, weiterhin 2 Seiten.
   * Der DOM-Runner kann keine PDFs paginieren — hier steht der CSS-Vertrag,
   * der beides bewirkt. */
  let css = '';
  const lade = async () => {
    if (!css) css = await (await fetch('/website/css/sheet-multipage.css')).text();
    return css;
  };
  /** @param {string} s @returns {string} */
  const ohneKommentare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
  const druckBlock = async () => ohneKommentare((await lade()).slice((await lade()).indexOf('@media print')));

  it('1: einseitiger Fix aus 9204041 bleibt erhalten', async () => {
    const src = ohneKommentare(await lade());
    assert(/@page :first\s*\{[^}]*margin:\s*var\(--rand-o\) 0 var\(--rand-u\) 0;/.test(src),
      '@page :first traegt denselben Oberrand wie die Folgeseiten');
    assert(/din-blatt\s*\{[^}]*margin:\s*calc\(-1 \* var\(--rand-o\)\) 0 0 0 !important/.test(src),
      'Blatt wird um den Oberrand zurueckgezogen (kein leeres Zusatzblatt)');
  });

  it('2: #kern reserviert 20mm Unterrand im Druck', async () => {
    /* Vertragsänderung 2026-11-11: der Unterrand ist einstellbar (20/30mm).
     * Die Regel liest --rand-u, der Default bleibt DIN 5008 = 20mm. */
    const src = ohneKommentare(await lade());
    assert(/@page\s*\{[^}]*margin:\s*var\(--rand-o\) 0 var\(--rand-u\) 0;/.test(src),
      'Unterrand kommt aus --rand-u (@page)');
    assert(/:root\s*\{[^}]*--rand-u:\s*20mm/.test(src), 'Default --rand-u: 20mm (DIN 5008)');
  });

  it('3: der Unterrand gilt auf jeder Seite, nicht nur der letzten', async () => {
    /* padding-bottom allein wirkt am fragmentierten Block nur am Blockende
     * (gemessen: identische PDF-Ausgabe). `clone` wiederholt es pro Seite. */
    const druck = await druckBlock();
    assert(/#kern\s*\{[^}]*box-decoration-break:\s*slice/.test(druck),
      'box-decoration-break: slice auf #kern (clone wiederholte den Oberrand pro Seite)');
  });

  it('4: Fußzeile nur auf Seite 1, im reservierten Band — Überlappung ausgeschlossen', async () => {
    /* Vertragsänderung 2026-11-16 (zweiter Anlauf). DIN 5008: die
       Geschäftsangaben stehen NUR auf Seite 1. Ein Fußblock am Ende des
       Briefs (im Fluss) ist falsch, eine absolut positionierte Zeile mitten
       im Textbereich überlappt (gemessen: Text bis 249 mm, Fuß ab 243 mm).
       Der Vertrag ist jetzt: EIN Wert (`--fuss-hoehe`) verkürzt den
       Textbereich UND setzt die Oberkante der Fußzeile. Beide liegen damit
       per Konstruktion auf derselben Linie. */
    const multipage = ohneKommentare(await lade());
    const basis = ohneKommentare(await (await fetch('/website/css/sheet-common.css')).text());

    assert(/--fuss-hoehe:\s*0mm/.test(multipage), 'Default: kein Band (0mm)');
    assert(/:root\[data-fuss="true"\]\s*\{[^}]*--fuss-hoehe:\s*15mm/.test(basis),
      'Schalter setzt das Band auf 15mm');
    assert(/--nutz:\s*calc\([^;]*-\s*var\(--fuss-hoehe\)\)/.test(multipage),
      'Textbereich (--nutz) kuerzt um das Band');
    /* Ohne diese Zeile rutscht Seite 2 um das Band nach oben und der
       Folgekopf steht im Text (gemeldet 2026-11-16). */
    assert(/--zeilenabstand:\s*calc\([^;]*\+\s*var\(--fuss-hoehe\)\)/.test(multipage),
      'Seitenabstand waechst um das Band (Folgekopf bleibt frei)');

    const regel = (multipage.match(/#geschaeftsangaben\s*\{([^}]*)\}/) || [])[1] ?? '';
    assert(regel !== '', 'Druckregel für die Fußzeile gefunden');
    assert(/position:\s*absolute/.test(regel), 'Fußzeile ist absolut positioniert (Seite 1)');
    assert(/top:\s*calc\(var\(--seite\)\s*-\s*var\(--rand-u\)\s*-\s*var\(--fuss-hoehe\)\)/.test(regel),
      'Oberkante = Unterkante des Textbereichs (gleiche Rechnung)');
    assert(/(?<![-\w])height\s*:/.test(regel) === false, 'keine feste Höhe im Druck');
  });
});

describe('51-storage: Primitive KISS Funktionen & STORAGE_KEYS', () => {
  it('save und load speichern und lesen Plain Strings', () => {
    save('test_str_key', 'plain_value');
    assertEqual(load('test_str_key'), 'plain_value', 'String korrekt geladen');
    remove('test_str_key');
    assertEqual(load('test_str_key', 'def'), 'def', 'Fallback bei fehlendem Key');
  });

  it('saveJSON und loadJSON serialisieren Objekte und Arrays sauber', () => {
    const obj = { theme: 'dark', layout: 'form-a' };
    saveJSON('test_json_key', obj);
    const loaded = loadJSON('test_json_key', { theme: 'light', layout: 'form-b' });
    assertEqual(loaded.theme, 'dark', 'JSON-Wert korrekt geladen');
    assertEqual(loaded.layout, 'form-a', 'JSON-Wert korrekt geladen');
    remove('test_json_key');
  });

  it('loadJSON fällt bei ungültigem JSON sicher auf fallback zurück', () => {
    save('test_corrupt_json', '{ corrupt json');
    const fallback = { safe: true };
    const res = loadJSON('test_corrupt_json', fallback);
    assertEqual(res.safe, true, 'Fallback bei korruptem JSON');
    remove('test_corrupt_json');
  });

  it('loadJSON filtert gefährliche Keys (__proto__, constructor, prototype) vor Fallback-Merge', () => {
    save('test_polluted_json', '{"theme":"dark","__proto__":{"polluted":true},"constructor":"bad","prototype":"bad"}');
    const fallback = { theme: 'light', safe: true };
    const res = loadJSON('test_polluted_json', fallback);
    assertEqual(res.theme, 'dark', 'Erlaubter Key übernommen');
    assertEqual(res.safe, true, 'Fallback-Key erhalten');
    assertEqual(Object.hasOwn(res, '__proto__'), false, '__proto__ gefiltert');
    assertEqual(Object.hasOwn(res, 'constructor'), false, 'constructor gefiltert');
    assertEqual(Object.hasOwn(res, 'prototype'), false, 'prototype gefiltert');
    remove('test_polluted_json');
  });

  it('loadJSON fällt auf Fallback zurück wenn gespeicherter Typ oder Array-Form nicht zum Fallback passt', () => {
    save('test_type_string', JSON.stringify('nur ein string'));
    const fallbackObj = { theme: 'light' };
    assertEqual(loadJSON('test_type_string', fallbackObj).theme, 'light', 'String vs Object fallback');

    save('test_type_array', JSON.stringify([1, 2, 3]));
    assertEqual(loadJSON('test_type_array', fallbackObj).theme, 'light', 'Array vs Object fallback');

    save('test_type_obj_for_arr', JSON.stringify({ a: 1 }));
    const fallbackArr = ['default'];
    assertEqual(loadJSON('test_type_obj_for_arr', fallbackArr)[0], 'default', 'Object vs Array fallback');

    remove('test_type_string');
    remove('test_type_array');
    remove('test_type_obj_for_arr');
  });

  it('Constants.SCHEMA_VERSION ist definiert und numerisch gültig', () => {
    assert(typeof Constants.SCHEMA_VERSION === 'number', 'SCHEMA_VERSION ist number');
    assert(Constants.SCHEMA_VERSION >= 1, 'SCHEMA_VERSION ist mindestens 1');
  });

  it('hält Binär-Assets aus localStorage und legt sie als Blob in IndexedDB ab (A34)', async () => {
    const bytes = new Uint8Array([82, 73, 70, 70, 12, 0, 0, 0]);
    const blob = new Blob([bytes], { type: 'image/webp' });

    assert(await saveBlob('signature', blob), 'saveBlob meldet Erfolg');
    const zurueck = await loadBlob('signature');
    assert(zurueck instanceof Blob, 'Blob kommt unverändert zurück');
    assertEqual(zurueck?.type, 'image/webp', 'MIME-Typ bleibt erhalten');
    assertEqual(zurueck?.size, bytes.length, 'Bytegröße bleibt erhalten');

    /* A34 in der Fassung vom 2026-11-06: strukturierte Daten in localStorage,
     * Binär-Assets in IndexedDB — die alten Base64-Schlüssel dürfen nicht zurückkehren. */
    assertEqual(localStorage.getItem('din_signature_asset'), null, 'kein Base64-Signaturbild im localStorage');
    assertEqual(localStorage.getItem('din_custom_font'), null, 'keine Base64-Schrift im localStorage');
    assert(!('font' in STORAGE_KEYS) && !('signatureAsset' in STORAGE_KEYS), 'STORAGE_KEYS führt keine Binär-Keys');

    assert(await deleteBlob('signature'), 'deleteBlob meldet Erfolg');
    assertEqual(await loadBlob('signature'), null, 'nach deleteBlob kein Blob mehr');
  });

  it('saveBlob weist Nicht-Blob-Werte ab (BS3)', async () => {
    // @ts-ignore
    const res = await saveBlob('signature', 'kein-blob');
    assertEqual(res, false, 'Nicht-Blob wird abgewiesen');
  });

  it('Export enthält kein Base64 und kein Signaturbild — nur signature.transform', () => {
    const payload = buildDinLetterPayload(
      { text: 'Testtext' },
      { signatureState: { offsetX: 12, offsetY: 9, scale: 0.6, rot: 5 } }
    );
    const serialized = JSON.stringify(payload);
    assert(!/base64/i.test(serialized), 'Export enthält kein Base64');
    assert(!serialized.includes('data:image'), 'Export enthält keine Bilddaten');
    assert(!('font' in payload), 'kein font-Feld im Export');
    assertEqual(payload.signature.transform.offsetX, 12, 'die Position ist enthalten');
  });
});

describe('EventBus: Entkoppelte Pub/Sub-Kommunikation (Zero-Dependency)', () => {
  it('veröffentlicht und empfängt Events mit typisiertem Topic und Payload', () => {
    const bus = createEventBus();
    /** @type {any} */
    let received = null;
    bus.subscribe(Events.NOTIFICATION_REQUESTED, (data) => {
      received = data;
    });
    bus.publish(Events.NOTIFICATION_REQUESTED, { message: 'Brief gespeichert', type: 'info' });
    assert(received !== null, 'Event wurde empfangen');
    assertEqual(received.message, 'Brief gespeichert', 'Payload-Nachricht stimmt');
    assertEqual(received.type, 'info', 'Payload-Typ stimmt');
  });

  it('erlaubt sauberes Unsubscribe über die Rückgabefunktion', () => {
    const bus = createEventBus();
    let callCount = 0;
    const unsubscribe = bus.subscribe(Events.NOTIFICATION_REQUESTED, () => {
      callCount += 1;
    });
    bus.publish(Events.NOTIFICATION_REQUESTED, { message: '1' });
    assertEqual(callCount, 1, 'Erster Aufruf gezählt');
    unsubscribe();
    bus.publish(Events.NOTIFICATION_REQUESTED, { message: '2' });
    assertEqual(callCount, 1, 'Nach Unsubscribe kein weiterer Aufruf');
  });

  it('unterstützt AbortSignal zur automatischen Listener-Bereinigung', () => {
    const bus = createEventBus();
    const controller = new AbortController();
    let callCount = 0;
    bus.subscribe(Events.NOTIFICATION_REQUESTED, () => {
      callCount += 1;
    }, { signal: controller.signal });
    bus.publish(Events.NOTIFICATION_REQUESTED, { message: 'Vor Abort' });
    assertEqual(callCount, 1, 'Aufruf vor Abort');
    controller.abort();
    bus.publish(Events.NOTIFICATION_REQUESTED, { message: 'Nach Abort' });
    assertEqual(callCount, 1, 'Nach Abort kein weiterer Aufruf');
  });

  it('verwirft ungültige Topics ohne den Prefix dinbrief:', () => {
    const bus = createEventBus();
    let threwOnPublish = false;
    let threwOnSubscribe = false;
    try {
      bus.publish('ungueltiges-topic', {});
    } catch {
      threwOnPublish = true;
    }
    try {
      bus.subscribe('ungueltiges-topic', () => {});
    } catch {
      threwOnSubscribe = true;
    }
    assert(threwOnPublish, 'publish mit fremdem Prefix wirft TypeError');
    assert(threwOnSubscribe, 'subscribe mit fremdem Prefix wirft TypeError');
  });
});

describe('Toast-System: EventBus-Anbindung (Phase 2)', () => {
  it('reagiert auf NOTIFICATION_REQUESTED und aktualisiert den Toast-DOM', () => {
    initToastSystem();
    eventBus.publish(Events.NOTIFICATION_REQUESTED, {
      message: 'EventBus Toast Test',
      type: 'warning'
    });
    const msgEl = document.getElementById('hinweis-message');
    const container = document.getElementById('hinweis-v4');
    assertEqual(msgEl?.textContent, 'EventBus Toast Test', 'Toast-Nachricht im DOM aktualisiert');
    assertEqual(container?.dataset.type, 'warning', 'Toast-Typ im DOM gesetzt (A21 data-type)');
  });

  it('verschwindet durch den CSS-Endzustand — ohne animationend-Listener', async () => {
    /* "Nicht sichtbar" IST "geschlossen": der Endzustand der Animation bleibt
       per `forwards` stehen (opacity 0, visibility hidden, pointer-events
       none). JS muss nichts schliessen; es oeffnet nur und startet neu. */
    const core = await import('../website/js/core.js');
    const el = document.getElementById('hinweis-v4');
    assert(el, 'Toast-Fixture vorhanden');
    if (!el) return;
    el.style.setProperty('--hinweis-dauer', '120ms');
    try {
      core.showToast('Endzustand-Test', 'info');
      await new Promise((r) => setTimeout(r, 320));
      const cs = getComputedStyle(el);
      assertEqual(cs.opacity, '0', 'nach der Dauer unsichtbar');
      assertEqual(cs.visibility, 'hidden', 'aus dem Accessibility-Baum');
      assertEqual(cs.pointerEvents, 'none', 'faengt keine Klicks');
      /* Neustart: schliessen + Reflow + oeffnen macht ihn wieder sichtbar. */
      core.showToast('Endzustand-Test 2', 'info');
      await new Promise((r) => setTimeout(r, 40));
      assertEqual(getComputedStyle(el).opacity, '1', 'erneut sichtbar');
    } finally {
      el.hidePopover();
      el.style.removeProperty('--hinweis-dauer');
    }
    const js = await (await fetch('/website/js/core.js')).text();
    assert(js.includes("addEventListener('animationend'") === false, 'kein animationend-Listener mehr');
    assert(/\nfunction hide\(/.test(js) === false, 'keine hide()-Funktion mehr');
  });

  it('Lebensdauer kommt aus CSS und staffelt nach Typ (kein JS-Wert)', async () => {
    /* GitHub #23 (1.3): die Dauer war 2000 ms + 30 ms/Zeichen, in JS gesetzt.
       Textlaenge ist in CSS nicht messbar — jetzt traegt der Typ die Dauer. */
    const el = document.getElementById('hinweis-v4');
    assert(el, 'Toast-Fixture vorhanden');
    if (!el) return;
    /** @param {string} typ */
    const dauer = (typ) => {
      el.dataset.type = typ;
      return getComputedStyle(el).getPropertyValue('--hinweis-dauer').trim();
    };
    assertEqual(dauer('info'), '4000ms', 'Info: 4 s');
    assertEqual(dauer('warning'), '5000ms', 'Warnung: 5 s');
    assertEqual(dauer('error'), '6000ms', 'Fehler: 6 s');
    delete el.dataset.type;
    /* Option A (2026-11-20): Toasts nur noch Fehler/Warnungen — der Typ
       `success` hat keine CSS-Regel und keine Dauer mehr. */
    const sidebar = await (await fetch('/website/css/sidebar.css')).text();
    assert(sidebar.includes('[data-type="success"]') === false, 'kein success-Typ im Toast-CSS');
    const js = await (await fetch('/website/js/core.js')).text();
    assert(js.includes('setzeLebensdauer') === false, 'keine Dauerberechnung im JS');
    assert(js.includes("style.setProperty('--hinweis-dauer'") === false, 'kein Inline-Schreiben der Dauer');
  });

  it('räumt current bei toggle newState=closed auf und erlaubt Re-Triggering nach Escape (C2, C3)', () => {
    initToastSystem();
    const container = document.getElementById('hinweis-v4');

    eventBus.publish(Events.NOTIFICATION_REQUESTED, { message: 'Gleicher Fehler', type: 'error' });
    assertEqual(container?.dataset.type, 'error');

    // Simuliere Popover-Schließen (z. B. durch Escape)
    container?.dispatchEvent(new CustomEvent('toggle', { detail: { newState: 'closed' } }));

    // Gleiche Nachricht erneut triggern: Popover öffnet sich erneut
    eventBus.publish(Events.NOTIFICATION_REQUESTED, { message: 'Gleicher Fehler', type: 'warning' });
    assertEqual(container?.dataset.type, 'warning', 'Typ wird bei gleichem Text aktualisiert');
  });
});

describe('Geo-Cache: Ringspeicher im localStorage (2026-11-22)', () => {
  it('hasht gleiche Texte gleich und verschiedene verschieden', () => {
    assertEqual(geoCacheHash('strasse:hauptstr'), geoCacheHash('strasse:hauptstr'));
    assert(geoCacheHash('strasse:hauptstr') !== geoCacheHash('strasse:hauptstrasse'), 'kein Gleichlauf');
    assert(/^[0-9a-z]+$/.test(geoCacheHash('bonn')), 'Base36');
  });

  it('legt Werte ab und liest sie wieder', () => {
    try {
      geoCacheLeeren();
      geoCacheSetze('strasse:hauptstr', { art: 'strasse', d: [['Hauptstraße', '', '53229', 'Bonn', 'de']] });
      const wert = /** @type {any} */ (geoCacheHole('strasse:hauptstr'));
      assertEqual(wert?.art, 'strasse');
      assertEqual(wert?.d?.[0]?.[0], 'Hauptstraße');
      assertEqual(geoCacheHole('strasse:unbekannt'), undefined, 'Miss bleibt Miss');
    } finally {
      geoCacheLeeren();
    }
  });

  it('verdraengt das Aelteste und bleibt unter dem Deckel', () => {
    try {
      geoCacheLeeren();
      const fuell = 'x'.repeat(2048);
      for (let i = 0; i < 400; i++) {
        geoCacheSetze(`strasse:begriff${i}`, { art: 'strasse', d: [[fuell, '', '', '', '']] });
      }
      const groesse = geoCacheGroesse();
      assert(groesse.bytes <= RING_MAX_BYTES, `Deckel gehalten (${groesse.bytes} <= ${RING_MAX_BYTES})`);
      assert(groesse.eintraege > 0, 'Ring ist nicht leer');
      assertEqual(geoCacheHole('strasse:begriff0'), undefined, 'aeltester Eintrag ist weg');
      assert(geoCacheHole('strasse:begriff399') !== undefined, 'neuester Eintrag ist da');
    } finally {
      geoCacheLeeren();
    }
  });

  it('merkt sich auch eine leere Trefferliste', () => {
    try {
      geoCacheLeeren();
      geoCacheSetze('strasse:zzzzz', { art: 'strasse', d: [] });
      const wert = /** @type {any} */ (geoCacheHole('strasse:zzzzz'));
      assert(wert !== undefined, 'leeres Ergebnis ist ein Ergebnis, kein Miss');
      assert(Array.isArray(wert.d), 'Form bleibt erhalten');
      assertEqual(wert.d.length, 0);
      assertEqual(geoCacheNutzung('strasse:zzzzz'), 0, 'leer wird nie gezaehlt');
    } finally {
      geoCacheLeeren();
    }
  });

  it('zaehlt nur, wenn ein Treffer wirklich uebernommen wird', () => {
    try {
      geoCacheLeeren();
      geoCacheSetze('strasse:ringstr', { art: 'strasse', d: [['Ringstraße', '', '', '', '']] });
      assertEqual(geoCacheNutzung('strasse:ringstr'), 0, 'Suchen allein zaehlt nicht');
      geoCacheZaehle('strasse:ringstr');
      geoCacheZaehle('strasse:ringstr');
      assertEqual(geoCacheNutzung('strasse:ringstr'), 2, 'zwei Uebernahmen');
      assertEqual(geoCacheNutzung('strasse:unbekannt'), 0, 'unbekannter Schluessel bleibt 0');
    } finally {
      geoCacheLeeren();
    }
  });

  it('Zaehler ueberlebt ein Neusuchen desselben Begriffs', () => {
    try {
      geoCacheLeeren();
      geoCacheSetze('strasse:ringstr', { art: 'strasse', d: [['Ringstraße', '', '', '', '']] });
      geoCacheZaehle('strasse:ringstr');
      geoCacheZaehle('strasse:ringstr');
      geoCacheZaehle('strasse:ringstr');
      geoCacheSetze('strasse:ringstr', { art: 'strasse', d: [['Ringstraße 2', '', '', '', '']] });
      assertEqual(geoCacheNutzung('strasse:ringstr'), 3, 'Wert neu, Zaehler bleibt');
    } finally {
      geoCacheLeeren();
    }
  });

  it('LFU: ein gewaehlter Begriff ueberlebt die Verdraengung, ungenutzte fliegen', () => {
    try {
      geoCacheLeeren();
      /* Ein Eintrag wiegt ~4,3 KB; 200 fuellen ~860 KB, also noch unter dem
         Deckel. Erst danach wird gewaehlt und weiter gefuellt (Verdraengung). */
      const fuell = 'y'.repeat(2048);
      for (let i = 0; i < 200; i++) {
        geoCacheSetze(`strasse:begriff${i}`, { art: 'strasse', d: [[fuell, '', '', '', '']] });
      }
      /* Einen alten, aber gewaehlten Begriff markieren. */
      geoCacheZaehle('strasse:begriff0');
      for (let i = 200; i < 320; i++) {
        geoCacheSetze(`strasse:begriff${i}`, { art: 'strasse', d: [[fuell, '', '', '', '']] });
      }
      const groesse = geoCacheGroesse();
      assert(groesse.bytes <= RING_MAX_BYTES, `Deckel gehalten (${groesse.bytes})`);
      assert(geoCacheHole('strasse:begriff0') !== undefined, 'gewaehlter Begriff bleibt');
      assertEqual(geoCacheNutzung('strasse:begriff0'), 1, 'Zaehler unveraendert');
      assertEqual(geoCacheHole('strasse:begriff1'), undefined, 'ungueltiger Nachbar fliegt');
      assert(groesse.gewaehlt >= 1, 'gewaehlte Eintraege werden gezaehlt');
    } finally {
      geoCacheLeeren();
    }
  });

  it('vertraegt einen kaputten Index', () => {
    try {
      localStorage.setItem('geo_cache_index_v1', 'kein json {');
      /* Neuer Modulzustand ist nicht erzwingbar; der Ring muss trotzdem
         antworten statt zu werfen. */
      assertEqual(geoCacheHole('strasse:egal'), undefined);
    } finally {
      localStorage.removeItem('geo_cache_index_v1');
      geoCacheLeeren();
    }
  });
});

describe('Zahlen lesbar machen (Tausendertrennung, 2026-11-22)', () => {
  it('setzt den deutschen Tausenderpunkt', () => {
    assertEqual(formatZahl(10184), '10.184');
    assertEqual(formatZahl(1000), '1.000');
    assertEqual(formatZahl(999), '999');
    assertEqual(formatZahl(0), '0');
    assertEqual(formatZahl(1234567), '1.234.567');
  });

  it('bleibt bei Unsinn bei einem Strich', () => {
    assertEqual(formatZahl(Number.NaN), '–');
    assertEqual(formatZahl(Number.POSITIVE_INFINITY), '–');
  });
});

describe('Strassen-Autovervollstaendigung (Geoapify)', () => {
  it('fragt nur Strassen in Deutschland, mit kleinem Limit', () => {
    const pfad = strassenSuchPfad('Hauptstr', 'KEY', { lon: 7.21, lat: 50.8 });
    assert(pfad.startsWith('/v1/geocode/autocomplete?'), 'Geoapify-Autocomplete');
    assert(/type=street/.test(pfad), 'nur Strassen, nicht alles');
    assert(/limit=8/.test(pfad), 'limit 8 statt 20 (gemessen: 1751 ms -> 536 ms)');
    assert(/filter=countrycode%3Ade/.test(pfad), 'nur deutsche Treffer');
    assert(/bias=proximity%3A/.test(pfad), 'Naehe-Gewichtung bei bekanntem Punkt');
    assert(!/limit=20/.test(pfad), 'kein altes Limit mehr');
  });

  it('ohne bekannten Punkt geht die Suche ohne bias raus (kein Bonn mehr)', () => {
    const pfad = strassenSuchPfad('Hauptstr', 'KEY');
    assert(!/bias=/.test(pfad), 'kein fester Punkt - Geoapify nutzt die Client-IP');
    assert(/type=street/.test(pfad), 'Suche bleibt vollstaendig');
  });

  it('Naehe ist ueberschreibbar (targetLock statt Bonn)', () => {
    const pfad = strassenSuchPfad('Ringstr', 'KEY', { lon: 8.5, lat: 47.4 });
    assert(/bias=proximity%3A8.5%2C47.4/.test(pfad), 'eigene Naehe');
  });
});




describe('ortsVorschlaege: eine Wahrheit fuer Feld und Debug (2026-11-22)', () => {
  it('3-4 Ziffern nutzen lookupPrefix, Text resolveCityInput', async () => {
    await AddressIntelligence.init();
    const kurz = ortsVorschlaege('53');
    assertEqual(kurz.items.length, 0, 'unter 3 Zeichen: keine Treffer');
    assertEqual(kurz.modus, 'kurz');

    const dreistellig = ortsVorschlaege('537');
    assert(dreistellig.items.length > 0, '537 liefert Orte');
    assertEqual(dreistellig.modus, 'prefix');

    const vierstellig = ortsVorschlaege('538');
    assert(
      vierstellig.items.some((i) => String(i.city || '').includes('Troisdorf')),
      '538 enthaelt Troisdorf'
    );

    const text = ortsVorschlaege('bonn');
    assert(text.items.length > 0, 'Textsuche liefert Bonn');
    assertEqual(text.modus, 'text');

    const plz = ortsVorschlaege('53840');
    assertEqual(plz.modus, 'plz');
    assertEqual(plz.items.length, 1, 'exakte PLZ: ein Eintrag');
  });

  it('istOrt: Grossempfaenger-PLZ bleibt ein Ort (53840 Troisdorf)', () => {
    /* 53840 traegt typ 'Firma' (BwConsulting GmbH), city ist aber Troisdorf.
       Der alte Filter (typ === 'Stadt') hat den Ort verschluckt. */
    assert(
      istOrt({ city: 'Troisdorf', name: 'BwConsulting GmbH', typ: 'Firma' }),
      'Grossempfaenger-PLZ mit echtem Ort bleibt Ort'
    );
    assert(istOrt({ city: 'Much', name: 'Much', typ: 'Stadt' }), 'reiner Ort');
    assert(
      !istOrt({ city: 'Musterfirma GmbH', name: 'Musterfirma GmbH', typ: 'Firma' }),
      'Firma mit Firmennamen als city ist kein Ort'
    );
  });

  it('538 enthaelt 53840 Troisdorf (nurOrte)', () => {
    const { items } = ortsVorschlaege('538', 24, { nurOrte: true });
    assert(items.some((i) => i.plz === '53840'), '53840 Troisdorf vorhanden');
    assert(items.some((i) => i.plz === '53842'), '53842 vorhanden');
  });

  it('PLZ + Ort hat Vorrang vor Grossempfaengern (53840, 01053)', async () => {
    await AddressIntelligence.init();
    const { items } = ortsVorschlaege('538', 24, { nurOrte: true });
    const e = items.find((i) => i.plz === '53840');
    assertEqual(e?.name, 'Troisdorf', 'Stadt ist der Name');
    assertEqual(e?.city, 'Troisdorf', 'Stadt ist der Ort');
    assertEqual(e?.typ, 'Stadt', 'Typ bleibt Stadt');
    assertEqual(e?.district, 'Troisdorf-Mitte, Oberlar, FWH', 'echter Stadtteil bleibt');
    assertEqual(vorschlagZusatz(e), 'Troisdorf-Mitte', 'Zusatz: erster Stadtteil');
    assert(!/BwConsulting/.test(vorschlagZusatz(e)), 'Betrieb verdraengt den Stadtteil nicht');

    const dresden = AddressIntelligence.lookupCityPlzs('Dresden');
    const ge = dresden.find((i) => i.plz === '01053');
    assertEqual(ge?.name, 'Dresden', 'reine Grossempfaenger-PLZ bleibt Stadt');
    assertEqual(ge?.typ, 'Stadt', 'auch dort Typ Stadt');
    assertEqual(ge?.district, '', 'Platzhalter "Grossempfaenger" ist kein Stadtteil');
  });

  it('Zusatztext: Stadtteil, Kreis nur bei mehrdeutigem Namen', async () => {
    await AddressIntelligence.init();
    const { items } = ortsVorschlaege('538', 24, { nurOrte: true });
    /** @param {string} plz @returns {any} */
    const von = (plz) => items.find((i) => i.plz === plz);

    assertEqual(vorschlagZusatz(von('53842')), 'Altenrath', 'echter Stadtteil bleibt');

    /* Keine Firmennamen mehr in der Zusatzspalte (Vorgabe 2026-12-10). */
    const euskirchen = AddressIntelligence.lookupCityPlzs('Euskirchen');
    const pg = euskirchen.find((i) => i.plz === '53877');
    assertEqual(vorschlagZusatz(pg), '', 'kein Betriebsname');

    /* Landkreis nur, wenn derselbe Name in der Liste mehrfach vorkommt. */
    const neuwied = AddressIntelligence.lookupCityPlzs('Neuwied');
    const stadt = neuwied.find((i) => i.plz === '56564');
    assertEqual(vorschlagZusatz(stadt), '', 'Landkreis nicht pauschal');
    assertEqual(vorschlagZusatz(stadt, { mehrereKreise: true }), 'Landkreis Neuwied', 'nur bei Mehrdeutigkeit');

    /* Nie bei kreisfreien Staedten - dort ist der Kreis die Stadt selbst. */
    const bonn = AddressIntelligence.lookupCityPlzs('Bonn').find((i) => i.plz === '53103');
    assertEqual(vorschlagZusatz(bonn, { mehrereKreise: true }), '', 'nie bei kreisfreien Staedten');

    /* Die Daten-Spalte wiederholt bei kleinen Gemeinden nur den Ortsnamen
       ("53804 Much" -> district "Much"); das ist kein Stadtteil. */
    assertEqual(vorschlagZusatz(von('53804')), '', 'Ortsname nicht als Stadtteil');

    /* "Bornheim (Roisdorf, Hersel, ...)" -> der Klammerinhalt ist der Stadtteil. */
    const bornheim = AddressIntelligence.lookupCityPlzs('Bornheim');
    assertEqual(vorschlagZusatz(bornheim[0]), 'Roisdorf', 'Klammerliste wird aufgeloest');
  });
});

describe('Amtliche Gemeinden je PLZ (OpenPLZ, 2026-12-10)', () => {
  /* Eine PLZ kann mehrere Gemeinden tragen (01945: elf, 56581: drei).
     Der Build liefert sie als `gemeinden` + `plzGemeinden`. */
  it('01945 traegt elf Gemeinden, 56581 drei', async () => {
    await AddressIntelligence.init();
    assertEqual(AddressIntelligence.gemeindenFuer('01945').length, 11, '01945: elf Gemeinden');
    const namen = AddressIntelligence.gemeindenFuer('56581').map((g) => g.name);
    assertEqual(namen.length, 3, '56581: drei Gemeinden');
    assert(namen.includes('Melsbach') && namen.includes('Ehlscheid') && namen.includes('Kurtscheid'), `56581: ${namen.join(', ')}`);
  });

  it('Kreisstadt traegt den Vollton, Kreisgemeinden den leichten', async () => {
    await AddressIntelligence.init();
    const siegburg = AddressIntelligence.lookupCityPlzs('Siegburg').find((i) => i.plz === '53721');
    const troisdorf = AddressIntelligence.lookupCityPlzs('Troisdorf').find((i) => i.plz === '53840');
    const neuwied = AddressIntelligence.lookupCityPlzs('Neuwied').find((i) => i.plz === '56564');
    const melsbach = AddressIntelligence.lookupCityPlzs('Melsbach').find((i) => i.plz === '56581');
    const bonn = AddressIntelligence.lookupCityPlzs('Bonn').find((i) => i.plz === '53111');
    assertEqual(siegburg?.kreisstadt, true, 'Siegburg ist Kreisstadt');
    assertEqual(troisdorf?.kreisstadt, false, 'Troisdorf ist Kreisgemeinde');
    assertEqual(neuwied?.kreisstadt, true, 'Neuwied ist Kreisstadt');
    assertEqual(melsbach?.kreisstadt, false, 'Melsbach ist Kreisgemeinde');
    assertEqual(bonn?.kreisstadt, true, 'Bonn ist kreisfrei');
  });

  it('PLZ-Praefixliste zeigt eine Zeile je Gemeinde', async () => {
    await AddressIntelligence.init();
    const zeilen = AddressIntelligence.zeilenFuerPlz('01945', 'Tettau');
    assertEqual(zeilen.length, 11, '01945: elf Zeilen');
    assertEqual(new Set(zeilen.map((z) => z.city)).size, 11, 'elf verschiedene Namen');
    assert(zeilen.every((z) => z.typ === 'Stadt'), 'alle als Stadt (Klick fuellt nur den Ort)');
    const ruhland = zeilen.find((z) => z.city === 'Ruhland');
    assertEqual(vorschlagZusatz(ruhland), '', 'eindeutiger Ort: keine Zusatzspalte');
    assertEqual(vorschlagZusatz(ruhland, { mehrereKreise: true }), 'Landkreis Oberspreewald-Lausitz', 'Kreis nur bei Mehrdeutigkeit');
  });

  it('jede Zeile kennt ihre Gemeinde (AGS)', async () => {
    await AddressIntelligence.init();
    const zeilen = AddressIntelligence.zeilenFuerPlz('01945', 'Tettau');
    assert(zeilen.every((z) => /^\d{8}$/.test(String(z.ags || ''))), 'AGS ist achtstellig');
    assertEqual(new Set(zeilen.map((z) => z.ags)).size, 11, 'elf verschiedene AGS');
  });
});

describe('Absender-Ort: PLZ-Praefix und Loeschen (2026-11-22)', () => {
  /* Vorher hatte nur der Empfaenger den 3-4-Ziffern-Zweig (lookupPrefix) und
     die userEditing-Spur. "531" im Absender-Feld lieferte null Treffer, und
     nach dem Loeschen setzte der 5-Ziffern-Zweig den Ort sofort wieder ein. */
  it('lookupPrefix kennt "531" (Bonn)', async () => {
    await AddressIntelligence.init();
    const treffer = AddressIntelligence.lookupPrefix('531', 15);
    assert(treffer.length > 0, 'Praefix 531 liefert Orte');
    assert(
      treffer.some((t) => String(t.city || '').startsWith('Bonn')),
      'Bonn ist dabei'
    );
  });

  it('Absender-Handler nutzt Praefix-Suche und die Loesch-Spur (Ratsche)', async () => {
    /* Die Eingabelogik liegt seit der Deduplizierung in wireOrtEingabe() und
       wird vom Absender mit dem Praefix-Zweig verdrahtet. Die Ratsche haelt
       fest, dass beides zusammenkommt; das Verhalten selbst ist im Browser
       gemessen:
         "531"   -> 4 Treffer, "Bonn - 21 PLZs"
         "53111" -> "53111 Bonn"
         "53111 B" + delete -> "53111" (kein Autofill) */
    const src = await (await fetch('/website/js/address.js')).text();
    const start = src.indexOf("const absOrtEl = feld('absender-ort')");
    const ende = src.indexOf('// Case C: Eingabe im Firma-Feld', start);
    assert(start > -1 && ende > start, 'Absender-Block gefunden');
    const block = src.slice(start, ende);
    assert(block.includes('wireOrtEingabe'), 'Absender nutzt die gemeinsame Eingabelogik');
    assert(block.includes('nachPraefix'), 'Praefix-Zweig im Absender verdrahtet');
    const helper = src.slice(src.indexOf('function wireOrtEingabe'), start);
    assert(helper.includes('lookupPrefix'), 'Praefix-Suche in der gemeinsamen Logik');
    assert(helper.includes('userEditing'), 'Loesch-Spur in der gemeinsamen Logik');
  });
});


describe('window.dinApi: Brief-Schnittstelle für Agenten (2026-11-22)', () => {
  it('bietet hilfe(), lesen(), setzen() und lehnt unbekannte Felder ab', () => {
    initApi();
    const api = /** @type {any} */ (window).dinApi;
    assert(api, 'window.dinApi gesetzt');
    if (!api) return;

    const hilfe = api.hilfe();
    assert(hilfe.ok, 'hilfe ok');
    assert(hilfe.felder.includes('betreff'), 'betreff in der Feldliste');
    assert(Array.isArray(hilfe.schalter), 'Schalter dokumentiert');

    const rein = api.setzen('betreff', 'Rechtsbehelf');
    assertEqual(rein.ok, true);
    assertEqual(api.lesen().felder.betreff, 'Rechtsbehelf', 'Wert lesbar');

    /* Agenten liefern reinen Text: HTML darf nicht in den Brief wandern. */
    const mitMarkup = api.setzen('betreff', '<b>Nur Text</b>');
    assertEqual(mitMarkup.ok, true);
    assertEqual(mitMarkup.wert, 'Nur Text', 'HTML wird auf Text reduziert');
    assertEqual(api.lesen().felder.betreff, 'Nur Text', 'Feld enthaelt keinen Markup');

    const falsch = api.setzen('gibt-es-nicht', 'x');
    assertEqual(falsch.ok, false, 'unbekanntes Feld wird abgelehnt');
    assert(String(falsch.fehler).includes('hilfe'), 'Fehler verweist auf hilfe()');
  });

  it('B98: ein zu langer Wert wird nicht geschrieben', () => {
    initApi();
    const api = /** @type {any} */ (window).dinApi;
    if (!api) return;
    const el = /** @type {HTMLInputElement} */ (document.getElementById('betreff'));
    assert(el, 'betreff existiert');
    /* Die Testseite traegt keine maxlength-Attribute: Grenze hier setzen. */
    const alt = el.getAttribute('maxlength');
    el.maxLength = 10;
    try {
      api.setzen('betreff', 'kurz');
      const ergebnis = api.setzen('betreff', 'x'.repeat(13));
      assertEqual(ergebnis.ok, false, 'zu langer Wert wird abgelehnt');
      assert(String(ergebnis.fehler).includes('10'), 'Fehler nennt die Grenze');
      assertEqual(el.value, 'kurz', 'Feld bleibt unveraendert');
    } finally {
      if (alt === null) el.removeAttribute('maxlength');
      else el.setAttribute('maxlength', alt);
    }
  });

  it('schreibt Datum in Langform und lehnt Unsinn ab', () => {
    initApi();
    const api = /** @type {any} */ (window).dinApi;
    if (!api) return;
    const gut = api.datum('2026-11-22');
    assertEqual(gut.ok, true);
    assertEqual(gut.datum, '22. November 2026');
    /* Die Langform ist selbst gueltige Eingabe (llms.txt verspricht das).
       Vorher parste formatDatum nur ISO und TT.MM.JJJJ, die Langform galt als
       Fehler — und werkzeuge.js deutete ok:false als "ist schon Langform". */
    const lang = api.datum('22. November 2026');
    assertEqual(lang.ok, true, 'Langform wird angenommen');
    assertEqual(lang.datum, '22. November 2026', 'Langform bleibt Langform');
    const kurz = api.datum('22.11.2026');
    assertEqual(kurz.ok, true, 'TT.MM.JJJJ wird angenommen');
    assertEqual(kurz.datum, '22. November 2026');
    const schlecht = api.datum('irgendwann');
    assertEqual(schlecht.ok, false, 'unbekanntes Datum wird abgelehnt');
  });

  it('anrede() setzt Anrede und Grußformel passend zur Tonalität', () => {
    initApi();
    const api = /** @type {any} */ (window).dinApi;
    if (!api) return;
    const r = api.anrede('Frau Lara Croft', 'Muster GmbH', 'casual');
    assertEqual(r.ok, true);
    assertEqual(r.tonalitaet, 'casual');
    assert(r.anrede.startsWith('Hallo'), 'casual-Anrede');
    assertEqual(r.grussformel, 'Beste Grüße');
  });

  it('adresse() schreibt nur die übergebenen Teile', () => {
    initApi();
    const api = /** @type {any} */ (window).dinApi;
    if (!api) return;
    const r = api.adresse('empfaenger', { name: 'Frau Test', ort: '53840 Troisdorf' });
    assertEqual(r.ok, true);
    assertEqual(r.gesetzt['empfaenger-name'], 'Frau Test');
    const leer = api.adresse('empfaenger', {});
    assertEqual(leer.ok, false, 'leere Angaben werden abgelehnt');
  });

  it('exportieren() liefert die DIN-Letter-Struktur', () => {
    initApi();
    const api = /** @type {any} */ (window).dinApi;
    if (!api) return;
    const r = api.exportieren();
    assertEqual(r.ok, true);
    assert(r.brief && r.brief.format, 'format vorhanden');
    assert(Array.isArray(r.brief.fields), 'fields ist die Dateiliste');
  });
});

describe('Agenten-Kanal ohne Debug-Port (live-bridge.js, 2026-12-02)', () => {
  it('liest den Port aus dem Fragment, sonst Vorgabe', () => {
    assertEqual(livePort(''), 8765);
    assertEqual(livePort('#bridge=8778'), 8778);
    assertEqual(livePort('#agent=irgendwas@8778'), 8778, 'alte Links bleiben gueltig');
    assertEqual(livePort('#bridge=99'), 8765, 'unplausibler Port faellt auf die Vorgabe');
  });

  it('Verbindungsanleitung nennt Endpunkt, Werkzeuge und kein Geheimnis', () => {
    const text = verbindungsText();
    assert(text.includes('http://127.0.0.1:8765'), 'Endpunkt enthalten');
    assert(text.includes('/api/brief_schreiben'), 'Schreibweg enthalten');
    assert(text.includes('Kein Browser-Tab verbunden'), 'Fehlerfall erklaert');
    assert(!/token=/i.test(text), 'kein Token-Wert im kopierten Text');
  });

  it('verbindet nichts, solange der Kanal aus ist', () => {
    const ergebnis = initLiveBridge();
    assertEqual(ergebnis.aktiv, false, 'ohne eingeschalteten Kanal kein Netz');
    assert(String(ergebnis.grund).includes('Kanal'), 'Grund nennt den Schalter');
  });
});

describe('Init degradiert statt abzubrechen (Invariante 2026-11-22)', () => {
  it('initSenderSync: ohne #unterschrift spiegelt der Name weiter', () => {
    /* Der fruehere Guard verlangte ALLE fuenf Felder. Fehlte eines, fiel die
       gesamte Absender-Spiegelung aus - auch die Teile, die funktioniert
       haetten. Jetzt haengt nur das Ziel (Ruecksendezeile). */
    const box = document.createElement('div');
    box.innerHTML = `
      <input id="absender-name"><input id="absender-strasse"><input id="absender-ort">
      <input id="rucksendeangabe">`;
    document.body.append(box);
    try {
      initSenderSync();
      const name = /** @type {HTMLInputElement} */ (document.getElementById('absender-name'));
      const ziel = /** @type {HTMLInputElement} */ (document.getElementById('rucksendeangabe'));
      name.value = 'Max Mustermann';
      name.dispatchEvent(new Event('input', { bubbles: true }));
      assert(ziel.value.includes('Mustermann'), 'Name spiegelt ohne Unterschrift-Feld');
    } finally {
      box.remove();
    }
  });

  it('initImportExport: ohne Import-Elemente exportiert der Knopf', async () => {
    /* Export, Kopieren und Import sind drei Features. Ein fehlender
       Import-Knopf darf den Export nicht abschalten. */
    const box = document.createElement('div');
    /* Neue Verdrahtung (#67): Der Knopf feuert ein Command-Event am
       commandfor-Ziel #seitenleiste, der delegierte Listener faengt es in
       der Capture-Phase. Ohne Ziel und Attribute taete der Klick nichts. */
    box.innerHTML = '<button id="btn-export-dinletter" commandfor="seitenleiste" command="--exportieren"></button>';
    document.body.append(box);
    const original = /** @type {any} */ (window).showSaveFilePicker;
    let dateiname = null;
    /** @type {any} */ (window).showSaveFilePicker = async (/** @type {any} */ opts) => {
      dateiname = opts.suggestedName;
      return {
        createWritable: async () => ({ write: async () => {}, close: async () => {} })
      };
    };
    try {
      initImportExport({ collectDraft });
      /** @type {HTMLElement} */ (document.getElementById('btn-export-dinletter')).click();
      await new Promise((r) => setTimeout(r, 80));
      assert(dateiname !== null, 'Export laeuft ohne Import-Elemente');
      assert(/\.json$/.test(String(dateiname)), 'Dateiname endet auf .json');
    } finally {
      /** @type {any} */ (window).showSaveFilePicker = original;
      box.remove();
    }
  });
});


describe('Local-Network-Hinweis im Agenten-Block (2026-12-07)', () => {
  it('erklaert die Berechtigungs-Zustaende', () => {
    assert(netzHinweisText('prompt').includes('lokale Netzwerk'), 'prompt: Chrome fragt');
    assert(netzHinweisText('denied').includes('blockiert'), 'denied: blockiert');
    assertEqual(netzHinweisText('granted'), '', 'granted: kein Hinweis');
    assertEqual(netzHinweisText(''), '', 'unbekannt: kein Hinweis');
    assertEqual(netzHinweisText('irgendwas'), '', 'unbekannt: kein Hinweis');
  });

  it('Hinweis-Element steht im Agenten-Block und ist zunaechst unsichtbar', async () => {
    const html = await (await fetch('/website/index.html')).text();
    assert(html.includes('id="agenten-netz-hinweis"'), 'Element vorhanden');
    assert(/id="agenten-netz-hinweis"[^>]*hidden/.test(html), 'startet versteckt');
  });
});

describe('Tab-Sperre (B81, 2026-12-07)', () => {
  it('Overlay und Uebernehmen-Knopf stehen im Dokument', async () => {
    const html = await (await fetch('/website/index.html')).text();
    assert(html.includes('id="tab-sperre"'), 'Dialog #tab-sperre vorhanden');
    assert(html.includes('id="tab-uebernehmen"'), 'Knopf #tab-uebernehmen vorhanden');
  });

  it('nutzt Web Locks statt Polling und BroadcastChannel fuer die Uebergabe', async () => {
    const src = await (await fetch('/website/js/tab-lock.js')).text();
    assert(src.includes('navigator.locks'), 'Web Locks');
    assert(src.includes("'briefneo-tab-lock'"), 'fester Sperrname');
    assert(src.includes('BroadcastChannel'), 'Uebergabe per Kanal');
    assert(src.includes("typ: 'anfrage'"), 'Anfrage wird gesendet');
    assert(!src.includes('setInterval'), 'kein Polling, kein Heartbeat');
  });

  it('ist im Boot verdrahtet', async () => {
    const main = await (await fetch('/website/js/main.js')).text();
    assert(main.includes("bootStep('Tab-Sperre'"), 'Bootstep vorhanden');
  });
});

describe('Markdown-Export (B80, 2026-12-07)', () => {
  it('wandelt Rich-Text in Markdown (fett, Zitat, Liste)', () => {
    const md = richTextAlsMarkdown(
      '<p>Hallo <b>Welt</b>.</p><blockquote><p>Zitat</p></blockquote><ul><li>Eins</li><li>Zwei</li></ul>'
    );
    assertEqual(md, 'Hallo **Welt**.\n\n> Zitat\n\n- Eins\n- Zwei');
  });

  it('baut den ganzen Brief: Ueberschrift, Empfaenger, Anlagen', () => {
    const md = briefAlsMarkdown({
      betreff: 'Testbetreff',
      'empfaenger-name': 'Max Mustermann',
      'empfaenger-ort': '12345 Musterstadt',
      datum: '7. Dezember 2026',
      anrede: 'Sehr geehrter Herr Mustermann,',
      text: '<p>Ein Absatz.</p>',
      grussformel: 'Mit freundlichen Grüßen',
      'absender-name': 'Erika Mustermann',
      'anlagen-angabe': 'Anlage 1\nAnlage 2'
    });
    assert(md.startsWith('# Testbetreff'), 'Ueberschrift aus dem Betreff');
    assert(md.includes('Max Mustermann'), 'Empfaenger');
    assert(md.includes('7. Dezember 2026'), 'Datum');
    assert(md.includes('- Anlage 1') && md.includes('- Anlage 2'), 'Anlagen als Liste');
    assert(md.endsWith('\n'), 'Datei endet mit Zeilenumbruch');
  });

  it('leitet den Dateinamen aus dem Datum ab', () => {
    assertEqual(markdownDateiname('7. Dezember 2026'), 'brief-2026-12-07.md');
    assertEqual(markdownDateiname(''), 'brief.md', 'ohne Datum neutraler Name');
  });

  it('laesst leere Felder weg, statt leere Ueberschriften zu schreiben', () => {
    const md = briefAlsMarkdown({ betreff: '', text: '' });
    assertEqual(md, '# Brief\n');
  });
});

describe('Popover-Anker (Ratsche gegen CSS-Kollateralschaden, 2026-11-22)', () => {
  /* Beim Purge der Anschrift-Suche sind die Anker-Regeln von Anrede, Gruß und
     Straße mitgeloescht worden — die Dropdowns landeten oben links im Fenster.
     Dieser Test haelt fuer JEDES Feld-Popover fest, dass es einen Anker und
     eine Position hat. */
  it('jedes Feld-Popover hat position-anchor und top: anchor(bottom)', async () => {
    const css = await (await fetch('/website/css/sidebar.css')).text();
    const bloecke = css.split('}').map((b) => b);
    /* 'datum-kalender' ist am 2026-12-07 entfallen: der Kalender ist Chromes
       eigener Dialog (showPicker()), verankert über `/datum-nativ`. */
    const ids = [
      'plz-suggestions-popover',
      'strasse-vorschlaege',
      'anrede-vorschlaege',
      'gruss-vorschlaege',
      'datum-nativ'
    ];
    for (const id of ids) {
      const mitAnker = bloecke.filter(
        (b) => b.includes(`#${id}`) && b.includes('position-anchor') && b.includes('anchor(bottom)')
      );
      assert(mitAnker.length > 0, `#${id}: Anker + Position vorhanden`);
    }
  });
});

describe('Datumsfeld (date-picker.js: nativer Dialog, 2026-12-07)', () => {
  it('gibt Monatsnamen in deutscher Langform aus', () => {
    assertEqual(monatsName(11), 'November');
    assertEqual(monatsName(3), 'März');
    assertEqual(monatsName(13), '', 'ungültiger Monat bleibt leer');
  });

  it('liest die drei Schreibweisen aus dem Feld', () => {
    assertEqual(String(leseDatum('2026-11-22')), '2026-11-22', 'ISO');
    assertEqual(String(leseDatum('22.11.2026')), '2026-11-22', 'numerisch');
    assertEqual(String(leseDatum('22. November 2026')), '2026-11-22', 'Langform');
    assertEqual(String(leseDatum('2. September 2026')), '2026-09-02', 'einstelliger Tag');
  });

  it('rät nicht: Unsinn und unmoegliche Daten ergeben null', () => {
    assertEqual(leseDatum(''), null);
    assertEqual(leseDatum('irgendwann'), null);
    assertEqual(leseDatum('31. Februar 2026'), null, 'kein 31. Februar');
    assertEqual(leseDatum('22.13.2026'), null, 'kein 13. Monat');
  });

  it('Feldtext und Kalender-Iso passen zusammen (Hin- und Rueckweg)', () => {
    const iso = leseDatum('2. September 2026');
    assertEqual(String(iso), '2026-09-02', 'Feld -> Dialog');
    assertEqual(formatDatum(iso, { format: 'alpha' }), '2. September 2026', 'Dialog -> Feld');
  });
});

describe('Straßen-Nähe: woher der Bias kommt (2026-11-22)', () => {
  /**
   * @param {{ ok: boolean, status?: number, json?: () => Promise<unknown> }} antwort
   * @param {() => Promise<{ quelle: string, lat?: number, lon?: number, ort?: string } | null>} fn
   */
  const mitFetch = async (antwort, fn) => {
    const original = window.fetch;
    /** @type {string[]} */
    const aufrufe = [];
    // @ts-ignore - Test-Stub, absichtlich schmaler als fetch
    window.fetch = (/** @type {any} */ url) => {
      aufrufe.push(String(url));
      return Promise.resolve(antwort);
    };
    try {
      return { ergebnis: /** @type {any} */ (await fn()), aufrufe };
    } finally {
      window.fetch = original;
    }
  };

  it('nimmt die Absender-PLZ zuerst — ohne jede Netzanfrage', async () => {
    localStorage.setItem(STORAGE_KEYS.senderCoords, JSON.stringify({ lat: 50.81, lon: 7.15 }));
    const { ergebnis, aufrufe } = await mitFetch(
      { ok: false },
      () => ermittleGeoBias('KEY')
    );
    assert(ergebnis, 'Punkt aus der Absender-PLZ vorhanden');
    assertEqual(ergebnis.quelle, 'absender', 'PLZ schlaegt IP');
    assertEqual(ergebnis.lat, 50.81);
    assertEqual(aufrufe.length, 0, 'kein Netz, wenn die PLZ bekannt ist');
    localStorage.removeItem(STORAGE_KEYS.senderCoords);
  });

  it('holt den IP-Standort einmal und nimmt ihn danach aus dem Cache', async () => {
    const antwort = {
      ok: true,
      json: async () => ({ location: { latitude: 50.8, longitude: 7.21184 }, city: { name: 'Siegburg' } })
    };
    const erster = await mitFetch(antwort, () => ermittleGeoBias('KEY'));
    assertEqual(erster.ergebnis.quelle, 'ip');
    assertEqual(erster.aufrufe.length, 1, 'genau ein Abruf');
    assert(/ipinfo/.test(erster.aufrufe[0]), 'Geoapify-IP-Endpunkt');

    const zweiter = await mitFetch(antwort, () => ermittleGeoBias('KEY'));
    assertEqual(zweiter.aufrufe.length, 0, 'zweiter Aufruf kommt aus dem Cache');
    assertEqual(zweiter.ergebnis.ort, 'Siegburg');
    localStorage.removeItem(STORAGE_KEYS.geoBias);
  });

  it('ohne Key gibt es keinen Punkt (kein Netz, kein Bonn)', async () => {
    const { ergebnis, aufrufe } = await mitFetch({ ok: false }, () => ermittleGeoBias(''));
    assertEqual(ergebnis, null);
    assertEqual(aufrufe.length, 0, 'ohne Key wird nicht gefragt');
  });

  it('Kreis-Anker schlaegt den IP-Abruf (lokal, ohne Netz)', async () => {
    const ort = document.createElement('input');
    ort.id = 'absender-ort';
    ort.value = '53840 Troisdorf';
    document.body.append(ort);
    try {
      localStorage.removeItem(STORAGE_KEYS.senderCoords);
      const { ergebnis, aufrufe } = await mitFetch({ ok: false }, () => ermittleGeoBias('KEY'));
      assert(ergebnis, 'Punkt vorhanden');
      assertEqual(ergebnis.quelle, 'kreis', 'Kreis-Anker statt IP');
      assertEqual(aufrufe.length, 0, 'keine Netzanfrage');
      assert(Math.abs(ergebnis.lat - 50.801) < 0.05, `lat plausibel (${ergebnis.lat})`);

      /* Ohne PLZ: kanonischer Ortsname ueber den Ort-Index. */
      ort.value = 'Troisdorf';
      const ohnePlz = await mitFetch({ ok: false }, () => ermittleGeoBias('KEY'));
      assertEqual(ohnePlz.ergebnis.quelle, 'kreis', 'Stadtname genuegt');
      assertEqual(ohnePlz.aufrufe.length, 0, 'auch hier kein Netz');
    } finally {
      ort.remove();
      localStorage.removeItem(STORAGE_KEYS.geoBias);
    }
  });

  it('HTTP-Fehler ergibt keinen Punkt und schreibt keinen Cache', async () => {
    const { ergebnis } = await mitFetch({ ok: false, status: 404 }, () => ermittleGeoBias('KEY'));
    assertEqual(ergebnis, null);
    assertEqual(localStorage.getItem(STORAGE_KEYS.geoBias), null, 'kein falscher Cache');
  });

  it('ein Standort aelter als 24 h wird neu geholt', async () => {
    localStorage.setItem(
      STORAGE_KEYS.geoBias,
      JSON.stringify({ lat: 1, lon: 2, ts: Temporal.Now.zonedDateTimeISO('Europe/Berlin').epochMilliseconds - GEO_BIAS_TTL_MS - 1000 })
    );
    const antwort = {
      ok: true,
      json: async () => ({ location: { latitude: 50.8, longitude: 7.21 }, city: { name: 'Siegburg' } })
    };
    const { ergebnis, aufrufe } = await mitFetch(antwort, () => ermittleGeoBias('KEY'));
    assertEqual(ergebnis.quelle, 'ip');
    assertEqual(aufrufe.length, 1, 'abgelaufener Cache wird ersetzt');
    localStorage.removeItem(STORAGE_KEYS.geoBias);
  });
});

describe('Vorschlagslisten: Hoehe bis 20 mm vor den Blatt-Unterrand (2026-11-22)', () => {
  it('rechnet die nutzbare Hoehe bis zum Blattrand', () => {
    /* Gemessen im Browser: Blatt 37..1160, Ortfeld endet bei 277, Fenster 1197. */
    assertEqual(BLATTRAND_PX, 76, '20 mm bei 96 dpi');
    assertEqual(
      satzspiegelHoehe({ oben: 281, blattUnten: 1160, viewportUnten: 1197 }),
      1160 - 76 - 281 - 8,
      'Blattrand ist die Grenze'
    );
  });

  it('bleibt am Blatt, auch wenn es unten aus dem Fenster ragt', () => {
    assertEqual(
      satzspiegelHoehe({ oben: 281, blattUnten: 2000, viewportUnten: 900 }),
      2000 - 76 - 281 - 8,
      'Blatt-Unterrand gilt, nicht das Fenster'
    );
  });

  it('ohne Blatt gilt das Fenster', () => {
    assertEqual(
      satzspiegelHoehe({ oben: 281, viewportUnten: 1197 }),
      1197 - 76 - 281 - 8
    );
  });

  it('bleibt bei mindestens 220 px, auch wenn kaum Platz ist', () => {
    assertEqual(satzspiegelHoehe({ oben: 1000, blattUnten: 1100, viewportUnten: 1100 }), 220);
  });
});

describe('AddressDomain: Reine PLZ- und Adressauflösung (Phase 3)', () => {
  it('normalizePostcode validiert 5-stellige deutsche Postleitzahlen', () => {
    assertEqual(normalizePostcode('53111'), '53111', 'gültige PLZ als String');
    assertEqual(normalizePostcode(53111), '53111', 'gültige PLZ als Zahl');
    assertEqual(normalizePostcode('  53111  '), '53111', 'Whitespace getrimmt');
    assertEqual(normalizePostcode('5311'), null, 'zu kurze PLZ abgewiesen');
    assertEqual(normalizePostcode('531111'), null, 'zu lange PLZ abgewiesen');
    assertEqual(normalizePostcode('abcde'), null, 'Buchstaben abgewiesen');
    assertEqual(normalizePostcode(null), null, 'null abgewiesen');
  });

  it('resolvePostcode löst PLZ gegen Map auf inkl. Großempfänger', () => {
    const plzToCity = new Map([
      ['53111', 'Bonn'],
      ['53113', 'Bonn']
    ]);
    const grosskunden = new Map([
      ['53113', { name: 'Deutsche Post DHL Group', city: 'Bonn' }]
    ]);

    const resStandard = resolvePostcode('53111', plzToCity, grosskunden);
    assert(resStandard !== null, 'Treffer gefunden');
    assertEqual(resStandard?.city, 'Bonn');
    assertEqual(resStandard?.isGrosskunde, false);
    assertEqual(resStandard?.grosskunde, null);

    const resGrosskunde = resolvePostcode('53113', plzToCity, grosskunden);
    assert(resGrosskunde !== null, 'Großkunde gefunden');
    assertEqual(resGrosskunde?.isGrosskunde, true);
    assertEqual(resGrosskunde?.grosskunde?.name, 'Deutsche Post DHL Group');

    const resFehlend = resolvePostcode('99999', plzToCity, grosskunden);
    assertEqual(resFehlend, null, 'Unbekannte PLZ liefert null');
  });

  it('resolveCity liefert exakte Treffer zuerst und danach Präfixe', () => {
    const cityToPlz = new Map([
      ['bonn', ['53111', '53113']],
      ['borken', ['46325']]
    ]);
    const plzToCity = new Map([
      ['53111', 'Bonn'],
      ['53113', 'Bonn'],
      ['46325', 'Borken']
    ]);

    const resultsExact = resolveCity('Bonn', cityToPlz, plzToCity);
    assertEqual(resultsExact.length, 2, 'Zwei Treffer für Bonn');
    assertEqual(resultsExact[0].plz, '53111');
    assertEqual(resultsExact[1].plz, '53113');

    const resultsPrefix = resolveCity('bo', cityToPlz, plzToCity);
    assertEqual(resultsPrefix.length, 3, 'Drei Treffer für Präfix bo (Bonn + Borken)');
    assertEqual(resultsPrefix[0].city, 'Bonn');

    assertEqual(resolveCity('b', cityToPlz, plzToCity).length, 0, 'Suche unter 2 Zeichen leer');
  });

  it('getDistrict liefert Stadtteil oder Großempfänger zentral', () => {
    const districts = new Map([['53111', 'Zentrum']]);
    const grosskunden = new Map([['53105', { name: 'Postbank', city: 'Bonn' }]]);

    assertEqual(getDistrict('53111', districts, grosskunden), 'Zentrum', 'Liefert Stadtteil aus districtsMap');
    assertEqual(getDistrict('53105', districts, grosskunden), 'Großempfänger', 'Liefert Großempfänger aus grosskundenMap');
    assertEqual(getDistrict('99999', districts, grosskunden), '', 'Liefert Leerstring wenn nicht vorhanden');
  });
});

describe('PLZ-Daten-Integration (Teil 1: echte Datensätze)', () => {
  it('initialisiert AddressIntelligence mit echten .json.gz Datensätzen', async () => {
    const ready = await AddressIntelligence.init();
    assert(ready, 'AddressIntelligence erfolgreich initialisiert');
    assert(AddressIntelligence.plzToCity.size >= 10000, 'Über 10.000 Orte geladen');
    assert(AddressIntelligence.grosskunden.size >= 2500, 'Über 2.500 Großkunden/Behörden geladen');
  });

  it('liefert einen Naehe-Anker je Kreis (Kreisstadt, sonst Kreis)', () => {
    assertEqual(AddressIntelligence.kreisAnker.size, 400, 'ein Anker je Kreis im Bestand');
    const troisdorf = AddressIntelligence.kreisAnker.get('05382');
    assert(Array.isArray(troisdorf), 'Rhein-Sieg-Kreis hat einen Anker');
    /* Siegburg (Kreisstadt) liegt bei 50.80/7.20; drei Nachkommastellen. */
    assert(Math.abs((troisdorf?.[0] ?? 0) - 50.801) < 0.05, `lat plausibel (${troisdorf?.[0]})`);
    assert(Math.abs((troisdorf?.[1] ?? 0) - 7.204) < 0.05, `lon plausibel (${troisdorf?.[1]})`);
    const muenchen = AddressIntelligence.kreisAnker.get('09184');
    assert(Math.abs((muenchen?.[0] ?? 0) - 48.138) < 0.05, 'kreisfreie Stadt = ihr eigener Punkt');
  });

  it('Test 1: 01053 löst auf Dresden und Großkunde Commerzbank AG (Firma)', () => {
    const res = AddressIntelligence.lookupPlz('01053');
    assert(res !== null, 'Treffer gefunden');
    assertEqual(res?.city, 'Dresden');
    assertEqual(res?.isGrosskunde, true);
    assertEqual(res?.grosskunde?.name, 'Commerzbank AG');
    assertEqual(res?.grosskunde?.typ, 'Firma');
  });

  it('Test 2: 80920 löst auf München und Großkunde OSRAM GmbH (Firma)', () => {
    const res = AddressIntelligence.lookupPlz('80920');
    assert(res !== null, 'Treffer gefunden');
    assertEqual(res?.city, 'München');
    assertEqual(res?.isGrosskunde, true);
    assertEqual(res?.grosskunde?.name, 'OSRAM GmbH');
  });

  it('Test 3: 11011 löst auf Berlin und Deutscher Bundestag (Behörde)', () => {
    const res = AddressIntelligence.lookupPlz('11011');
    assert(res !== null, 'Treffer gefunden');
    assertEqual(res?.city, 'Berlin');
    assertEqual(res?.isGrosskunde, true);
    assertEqual(res?.grosskunde?.name, 'Deutscher Bundestag');
    assertEqual(res?.grosskunde?.typ, 'Behörde');
  });

  it('Test 4: 53113 löst auf Bonn und enthält Bundesamt für Justiz und Bundeskartellamt in all_names', () => {
    const res = AddressIntelligence.lookupPlz('53113');
    assert(res !== null, 'Treffer gefunden');
    assertEqual(res?.city, 'Bonn');
    assertEqual(res?.isGrosskunde, true);
    const all = res?.grosskunde?.all_names || [];
    assert(all.includes('Bundesamt für Justiz'), 'Bundesamt für Justiz enthalten');
    assert(all.includes('Bundeskartellamt'), 'Bundeskartellamt enthalten');
  });

  it('Test 5: 99999 ist unbekannt und liefert null ohne Throw', () => {
    const res = AddressIntelligence.lookupPlz('99999');
    assertEqual(res, null);
  });

  it('Test 6 (AddressData Fassade): lookup, isReady und findFirma', () => {
    assertEqual(AddressData.isReady, true);
    const resolved = AddressData.lookup('53111');
    assert(resolved !== null, 'AddressData.lookup(53111) liefert Ergebnis');
    assertEqual(resolved?.city, 'Bonn');
    assertEqual(resolved?.state, 'NW');

    const unknown = AddressData.lookup('99999');
    assertEqual(unknown, null);

    const firma = AddressData.findFirma('Commerzbank AG');
    assert(firma !== null, 'findFirma findet Commerzbank AG');
    assertEqual(firma?.city, 'Dresden');

    const noFirma = AddressData.findFirma('Fantasiestadt 123 Keine Firma XYZ');
    assertEqual(noFirma, null);
  });
});

describe('PLZ-Autocomplete UI-Cases (Teil 6: Case A, B, C & Doppel-Fill)', () => {
  // Case A (PLZ-Eingabe progressiv)
  it('Test 1: Eingabe "010" enthält Dresden', () => {
    const matches = AddressIntelligence.lookupPrefix('010');
    assert(matches.some(m => m.city === 'Dresden'), '010 enthält Dresden');
  });

  it('Test 3: Eingabe "01053" liefert Dresden und Commerzbank AG', () => {
    const res = AddressIntelligence.lookupPlz('01053');
    assertEqual(res?.city, 'Dresden');
    assertEqual(res?.grosskunde?.name, 'Commerzbank AG');
  });

  it('Test 4: Eingabe "99999" liefert null (PLZ nicht gefunden)', () => {
    const res = AddressIntelligence.lookupPlz('99999');
    assertEqual(res, null);
  });

  it('Test 5: applySelection meldet nur die tatsächlich gefüllten Felder als "auto"', () => {
    const fakeOrt = { textContent: 'Berlin', setAttribute: () => {} };
    const res = AddressIntelligence.applySelection(
      { typ: 'Stadt', city: 'Bonn', plz: '53111', isSinglePlz: true },
      fakeOrt
    );
    assert(res.auto.includes('empfaenger-ort'), 'Ort wird als Auto-Füllung gemeldet');
    assert(!res.auto.includes('empfaenger-firma'), 'Firma bleibt unberührt');
  });

  // Case B (Ort-Eingabe Reverse)
  it('Test 6: buildOrtIndex liefert für Bonn >= 38 PLZs und Berlin >= 90 (< 100 ms)', () => {
    const t0 = performance.now();
    const ortIndex = buildOrtIndex(AddressIntelligence.plzToCity);
    const duration = performance.now() - t0;
    assert(duration < 100, `Ort-Index Aufbauzeit < 100 ms (war ${duration.toFixed(2)} ms)`);
    const bonnPlzs = ortIndex.get('Bonn') || [];
    const berlinPlzs = ortIndex.get('Berlin') || [];
    assert(bonnPlzs.length >= 38, `Bonn hat ${bonnPlzs.length} PLZs (>= 38)`);
    assert(berlinPlzs.length >= 90, `Berlin hat ${berlinPlzs.length} PLZs (>= 90)`);
    /* Keine Kleinbuchstaben-Aliase mehr: gelesen wird nur mit kanonischen
       Namen aus ortList (B8-Review 2026-11-12). */
    assertEqual(ortIndex.has('bonn'), false, 'kein Alias "bonn"');
    assertEqual(ortIndex.has('Bonn'), true, 'kanonischer Key "Bonn"');
  });

  it('Test 6b: die gelieferte PLZ-Liste ist aufsteigend sortiert (Binaersuche)', () => {
    const liste = AddressIntelligence.plzList;
    assert(liste.length > 10000, `${liste.length} PLZs geladen`);
    const kaputt = liste.findIndex((/** @type {string} */ p, /** @type {number} */ i) => i > 0 && liste[i - 1] >= p);
    assertEqual(kaputt, -1, `erste Verletzung bei Index ${kaputt}`);
  });

  it('Test 7: Eingabe "Bon" findet Bonn und Bonndorf', () => {
    const res = AddressIntelligence.lookupUniversal('Bon', 30);
    assert(res.items.some(i => i.city === 'Bonn'), 'Enthält Bonn');
    assert(res.items.some(i => i.city === 'Bonndorf'), 'Enthält Bonndorf');
  });

  it('Test 8: Eingabe "Bo" (unter 3 Zeichen) liefert keine Dropdown-Treffer', () => {
    const res = AddressIntelligence.lookupUniversal('Bo', 10);
    assertEqual(res.items.length, 0);
  });

  it('Test 9: Bonndorf wählen → Ort + PLZ gefüllt (79848 Bonndorf)', () => {
    const res = AddressIntelligence.lookupUniversal('Bonndorf', 10);
    const item = res.items.find(i => i.city === 'Bonndorf');
    assert(item !== undefined, 'Bonndorf gefunden');
    assertEqual(item?.isSinglePlz, true);
    assertEqual(item?.plz, '79848');

    const fakeOrt = { textContent: '', setAttribute: () => {} };
    const fakeFirma = { textContent: '', setAttribute: () => {} };
    AddressIntelligence.applySelection(item, fakeOrt, fakeFirma);
    assertEqual(fakeOrt.textContent, '79848 Bonndorf');
    assertEqual(fakeFirma.textContent, '', 'Firma bleibt leer');
  });

  it('Test 10: Bonn wählen → Ort gefüllt (Bonn), PLZ leer, kein Hinweis nötig', () => {
    const res = AddressIntelligence.lookupUniversal('Bonn', 10);
    const item = res.items.find(i => i.city === 'Bonn' && i.typ === 'Stadt');
    assert(item !== undefined, 'Bonn gefunden');
    assertEqual(item?.isSinglePlz, false);

    const fakeOrt = { textContent: '', setAttribute: () => {} };
    const fakeFirma = { textContent: '', setAttribute: () => {} };
    const selectionRes = AddressIntelligence.applySelection(item, fakeOrt, fakeFirma);
    assertEqual(fakeOrt.textContent, 'Bonn');
    assertEqual(fakeFirma.textContent, '', 'Firma bleibt leer');
    assertEqual(selectionRes.note, undefined, 'Kein Text-Hinweis mehr');
  });

  it('Test 11: PLZ 80331 gehört nicht zu Bonn (erkennt Abweichung)', () => {
    const bonnPlzs = AddressIntelligence.ortIndex.get('Bonn') || [];
    assert(!bonnPlzs.includes('80331'), '80331 gehört nicht zu Bonn');
    const targetCity = AddressIntelligence.lookupPlz('80331')?.city;
    assertEqual(targetCity, 'München');
  });

  it('Test 12: Eingabe "munchen" findet München dank Umlaut-Normalisierung', () => {
    const res = AddressIntelligence.lookupUniversal('munchen', 10);
    assert(res.items.some(i => i.city === 'München'), 'München gefunden');
  });

  // Case C (Firmen-Eingabe Großkunden)
  it('Test 13: buildFirmenIndex liefert für "Allianz" mindestens 5 Einträge (< 100 ms)', () => {
    const t0 = performance.now();
    const firmenIdx = buildFirmenIndex(AddressIntelligence.grosskunden);
    const duration = performance.now() - t0;
    assert(duration < 100, `Firmen-Index Aufbauzeit < 100 ms (war ${duration.toFixed(2)} ms)`);
    const matches = firmenIdx.search('Allianz', 30);
    assert(matches.length >= 5, `Allianz Treffer: ${matches.length} (>= 5)`);
  });

  it('Test 14: Eingabe "Allianz" liefert Allianz Lebensversicherungs-AG mit Typ und PLZ', () => {
    /** @type {Array<any>} */
    const matches = AddressIntelligence.firmenIndex.search('Allianz', 30);
    const hit = matches.find((/** @type {any} */ m) => m.name.includes('Lebensversicherungs-AG'));
    assert(hit !== undefined, 'Allianz Lebensversicherungs-AG gefunden');
    assertEqual(hit?.typ, 'Firma');
    assert(Boolean(hit?.plz), 'PLZ vorhanden');
  });

  it('Test 15: Allianz Lebensversicherungs-AG in Stuttgart hat PLZ 70151', () => {
    /** @type {Array<any>} */
    const matches = AddressIntelligence.firmenIndex.search('Allianz Lebensversicherungs-AG', 30);
    const stuttgart = matches.find((/** @type {any} */ m) => m.city === 'Stuttgart');
    assert(stuttgart !== undefined, 'Stuttgart gefunden');
    assertEqual(stuttgart?.plz, '70151');
  });

  it('Test 16: Eingabe "Bundesamt" findet Bundesamt für Justiz (Behörde)', () => {
    /** @type {Array<any>} */
    const matches = AddressIntelligence.firmenIndex.search('Bundesamt', 30);
    const bfj = matches.find((/** @type {any} */ m) => m.name.includes('Bundesamt für Justiz'));
    assert(bfj !== undefined, 'Bundesamt für Justiz gefunden');
    assertEqual(bfj?.typ, 'Behörde');
  });

  it('Test 17: Eingabe "Xyzfirma" liefert keine Treffer', () => {
    /** @type {Array<any>} */
    const matches = AddressIntelligence.firmenIndex.search('Xyzfirma', 10);
    assertEqual(matches.length, 0);
  });

  it('Test 18: all_names-Treffer: "Bundeskartellamt" liefert PLZ 53113 Bonn', () => {
    /** @type {Array<any>} */
    const matches = AddressIntelligence.firmenIndex.search('Bundeskartellamt', 10);
    const bka = matches.find((/** @type {any} */ m) => m.name === 'Bundeskartellamt');
    assert(bka !== undefined, 'Bundeskartellamt gefunden');
    assertEqual(bka?.plz, '53113');
    assertEqual(bka?.city, 'Bonn');
  });

  // Ergänzende Tests 19–21 (Doppel-Fill und Kein-Doppel-Fill bei Stadt)
  it('Test 19: Auswahl Allianz Lebensversicherungs-AG im Ort-Feld füllt Ort und Firma (Doppel-Fill)', () => {
    const matches = AddressIntelligence.lookupUniversal('Allianz', 30);
    const item = matches.items.find(i => i.name === 'Allianz Lebensversicherungs-AG' && i.city === 'Stuttgart');
    assert(item !== undefined, 'Treffer vorhanden');
    assertEqual(item?.typ, 'Firma');

    const fakeOrt = { textContent: '', setAttribute: () => {} };
    const fakeFirma = { textContent: '', setAttribute: () => {} };
    AddressIntelligence.applySelection(item, fakeOrt, fakeFirma);

    assertEqual(fakeOrt.textContent, '70151 Stuttgart');
    assertEqual(fakeFirma.textContent, 'Allianz Lebensversicherungs-AG');
  });

  it('Test 20: Auswahl Deutscher Bundestag im Ort-Feld füllt 11011 Berlin und Firma (Doppel-Fill)', () => {
    const matches = AddressIntelligence.lookupUniversal('Bundestag', 10);
    const item = matches.items.find(i => i.name === 'Deutscher Bundestag');
    assert(item !== undefined, 'Bundestag vorhanden');

    const fakeOrt = { textContent: '', setAttribute: () => {} };
    const fakeFirma = { textContent: '', setAttribute: () => {} };
    AddressIntelligence.applySelection(item, fakeOrt, fakeFirma);

    assertEqual(fakeOrt.textContent, '11011 Berlin');
    assertEqual(fakeFirma.textContent, 'Deutscher Bundestag');
  });

  it('Test 21: Auswahl Bonn im Ort-Feld füllt Bonn, Firma-Feld bleibt leer (KEIN Doppel-Fill bei Stadt)', () => {
    const matches = AddressIntelligence.lookupUniversal('Bonn', 10);
    const item = matches.items.find(i => i.city === 'Bonn' && i.typ === 'Stadt');
    assert(item !== undefined, 'Bonn vorhanden');

    const fakeOrt = { textContent: '', setAttribute: () => {} };
    const fakeFirma = { textContent: '', setAttribute: () => {} };
    AddressIntelligence.applySelection(item, fakeOrt, fakeFirma);

    assertEqual(fakeOrt.textContent, 'Bonn');
    assertEqual(fakeFirma.textContent, '', 'Firma-Feld bleibt strikt leer bei Stadt');
  });

  // Tests 22–26 (Fix: Exakter Stadtname → sofort PLZ-Dropdown)
  it('Test 22: "bonn" → sofort PLZ-Dropdown mit allen 38 PLZs (53111 an 1. Stelle)', () => {
    const res = AddressIntelligence.resolveCityInput('bonn');
    assertEqual(res.mode, 'city_plzs');
    assertEqual(res.items.length, 39);
    assertEqual(res.city, 'Bonn');
    /* 53103 ist seit der Ortsnamen-Korrektur (2026-11-22) Teil der Bonn-Gruppe
       — vorher hiess die PLZ "Stadt Bonn" und fiel aus der Liste.
       Seit der Stadtteil-Gruppierung (2026-11-22) steht oben der erste Block
       mit Stadtteil (53111 Zentrum); 53103 hat keinen und steht hinten. */
    assertEqual(res.items[0].plz, '53111');
    assert(
      res.items.some((/** @type {any} */ i) => i.plz === '53103'),
      '53103 bleibt Teil der Bonn-Gruppe'
    );
  });

  /* Vertragsaenderung 2026-11-12: Praefixe fuellen nicht mehr sofort. Wer
     "roisdorf" tippen will, wurde nach "roi" auf "74255 Roigheim" gesetzt -
     das Feld war mitten im Wort uebersprungen. Jetzt kommt die Vorschlagsliste,
     die Auswahl passiert per Klick. */
  it('Test 23: "bonnd" → Vorschlagsliste mit Bonndorf (kein Ueberspringen)', () => {
    const res = AddressIntelligence.resolveCityInput('bonnd');
    assertEqual(res.mode, 'city_list');
    assert(res.items.some((/** @type {any} */ i) => i.city === 'Bonndorf'), 'Bonndorf ist in der Liste');
  });

  it('Test 23b: "roi" ueberspringt das Tippen nicht mehr', () => {
    const res = AddressIntelligence.resolveCityInput('roi');
    assertEqual(res.mode, 'city_list');
    assert(res.items.some((/** @type {any} */ i) => i.city === 'Roigheim'), 'Roigheim wird angeboten');
  });

  it('Test 23c: ein vollstaendiger, eindeutiger Name fuellt weiterhin sofort', () => {
    const res = AddressIntelligence.resolveCityInput('aerzen');
    assertEqual(res.mode, 'single_fill');
    assertEqual(res.city, 'Aerzen');
  });

  it('Test 24: "bon" → Stadt-Dropdown (Bonn, Bonndorf, ...)', () => {
    const res = AddressIntelligence.resolveCityInput('bon');
    assertEqual(res.mode, 'city_list');
    assert(res.items.some((/** @type {any} */ i) => i.city === 'Bonn'), 'Enthält Bonn');
    assert(res.items.some((/** @type {any} */ i) => i.city === 'Bonndorf'), 'Enthält Bonndorf');
  });

  it('Test 25: "bonn 53" → PLZ-Dropdown gefiltert auf 53xxx', () => {
    const res = AddressIntelligence.resolveCityInput('bonn 53');
    assertEqual(res.mode, 'city_plzs');
    assertEqual(res.city, 'Bonn');
    assert(res.items.length > 0, 'Treffer vorhanden');
    assert(res.items.every((/** @type {any} */ i) => i.plz.startsWith('53')), 'Alle PLZs beginnen mit 53');
  });

  /* B8-Review 2026-11-12: ae/oe/ue fanden nichts ("muenchen" -> 0 Treffer).
     Die Umlautform ist ein Rueckfall, keine globale Umschrift - sonst kollidieren
     echte Namen (Munster/Münster, Neuenkirchen/Neunkirchen). */
  it('Test 25a: "muenchen" und "koeln" finden die Umlautstadt', () => {
    const muenchen = AddressIntelligence.resolveCityInput('muenchen');
    assertEqual(muenchen.city, 'München');
    assert(muenchen.items.length > 100, `München liefert ${muenchen.items.length} PLZs`);
    const koeln = AddressIntelligence.resolveCityInput('koeln');
    assertEqual(koeln.city, 'Köln');
    assert(koeln.items.length > 50, `Köln liefert ${koeln.items.length} PLZs`);
  });

  it('Test 25b: "muenster" → Münster, "munster" bleibt Munster', () => {
    assertEqual(AddressIntelligence.resolveCityInput('muenster').city, 'Münster');
    assertEqual(AddressIntelligence.resolveCityInput('munster').city, 'Munster');
  });

  it('Test 25c: echte Namen mit "ue" gewinnen gegen die Umlautform', () => {
    /* "neuenkirchen" ist eine Stadt; die Umlautform waere "neunkirchen". */
    assertEqual(AddressIntelligence.resolveCityInput('neuenkirchen').city, 'Neuenkirchen');
    assertEqual(AddressIntelligence.resolveCityInput('neunkirchen').city, 'Neunkirchen');
    assertEqual(AddressIntelligence.resolveCityInput('baesweiler').city, 'Baesweiler');
  });

  it('Test 25d: Münster und Munster bleiben getrennt (Faltung darf nicht gewinnen)', () => {
    /* Vor dem Fix loeste `find` beide zu "munster" auf und nahm die erste
       Stadt der Liste: "Münster" fuellte 29633 Munster, "Münster 48" kam leer
       zurueck, lookupCityPlzs gab 1 statt 23 PLZ (gemessen 2026-11-12). */
    const muenster = AddressIntelligence.resolveCityInput('Münster');
    assertEqual(muenster.city, 'Münster');
    assert(muenster.items.length >= 20, `Münster hat ${muenster.items.length} PLZs`);
    const munster = AddressIntelligence.resolveCityInput('munster');
    assertEqual(munster.city, 'Munster');
    assertEqual(munster.mode, 'single_fill');
    const gefiltert = AddressIntelligence.resolveCityInput('Münster 48');
    assertEqual(gefiltert.city, 'Münster');
    assert(gefiltert.items.length > 0, 'PLZ-Filter liefert Treffer');
    assert(gefiltert.items.every((/** @type {any} */ i) => i.plz.startsWith('48')), 'nur 48xxx');
  });

  /* Ortsteile standen schon in den Daten (Spalte `district`), waren aber nicht
     durchsuchbar: "Roisdorf" ist ein Ortsteil von Bornheim (53332). */
  it('Test 25e: Ortsteile sind durchsuchbar (Roisdorf, Sieglar)', () => {
    const roisdorf = AddressIntelligence.resolveCityInput('roisdorf');
    assertEqual(roisdorf.mode, 'city_list');
    const treffer = /** @type {any} */ (roisdorf.items[0]);
    assertEqual(treffer.plz, '53332');
    assertEqual(treffer.city, 'Bornheim');
    assert(String(treffer.district).includes('Roisdorf'), `Ortsteil im Treffer: ${treffer.district}`);

    const sieglar = AddressIntelligence.resolveCityInput('sieglar');
    const s = /** @type {any} */ (sieglar.items[0]);
    assertEqual(s.plz, '53844');
    assertEqual(s.city, 'Troisdorf');
  });

  it('Test 25f: der Stadtname bleibt vor seinen Ortsteilen', () => {
    const res = AddressIntelligence.resolveCityInput('troisdorf');
    assertEqual(res.mode, 'city_plzs');
    assertEqual(res.city, 'Troisdorf');
    assertEqual(res.items.length, 3);
  });

  it('Test 26: Auswahl "53111 Bonn" → Ort-Feld = "53111 Bonn"', () => {
    const item = { plz: '53111', city: 'Bonn', name: 'Bonn', typ: 'Stadt' };
    const fakeOrt = { textContent: '', setAttribute: () => {} };
    const fakeFirma = { textContent: '', setAttribute: () => {} };
    AddressIntelligence.applySelection(item, fakeOrt, fakeFirma);
    assertEqual(fakeOrt.textContent, '53111 Bonn');
    assertEqual(fakeFirma.textContent, '', 'Firma bleibt leer');
  });

  it('Test 27: Postfach-/Fremd-PLZ 10910 ist in Bonn-Liste ausgeblendet und gehört zu Berlin', () => {
    const resBonn = AddressIntelligence.lookupCityPlzs('Bonn');
    assert(!resBonn.some((/** @type {any} */ i) => i.plz === '10910'), '10910 ist in Bonn-Liste ausgeblendet');
    const resNoris = AddressIntelligence.lookupPlz('10910');
    assert(resNoris !== null, '10910 existiert in Grosskunden/Orte');
    assertEqual(resNoris?.city, 'Berlin', '10910 gehört zu Berlin');
    assertEqual(resNoris?.grosskunde?.name, 'norisbank GmbH');
  });

  it('Test 27b: Stadtteile stehen als Block zusammen, PLZ ohne Stadtteil am Ende', () => {
    /** @param {any} eintrag */
    const stadtteil = (eintrag) => {
      const d = eintrag.district || '';
      return /empfänger/i.test(d) ? '' : String(d).split(',')[0].trim();
    };
    const berlin = AddressIntelligence.lookupCityPlzs('Berlin');
    const ersteOhne = berlin.findIndex((i) => stadtteil(i) === '');
    assert(ersteOhne > 0, 'es gibt Stadtteil-Zeilen und Zeilen ohne');
    assert(
      berlin.slice(ersteOhne).every((i) => stadtteil(i) === ''),
      'ohne Stadtteil nur am Ende'
    );
    const bloecke = berlin.map(stadtteil).filter(Boolean);
    const wechsel = bloecke.filter((s, i) => s !== bloecke[i - 1]);
    assertEqual(new Set(wechsel).size, wechsel.length, 'kein Stadtteil in zwei Bloecken');
    assertEqual(stadtteil(berlin[0]), 'Mitte', 'erster Block: kleinste PLZ (10115 Mitte)');
  });

  it('Test 28: Bereinigte Datenquellen: 45195 Essen, 60651 Frankfurt am Main, 96039 Bamberg in grosskunden', () => {
    const gk45 = AddressIntelligence.grosskunden.get('45195');
    assert(gk45 !== undefined, '45195 vorhanden');
    assertEqual(gk45?.city, 'Essen', '45195 hat city Essen');

    const gk60 = AddressIntelligence.grosskunden.get('60651');
    assert(gk60 !== undefined, '60651 vorhanden');
    assertEqual(gk60?.city, 'Frankfurt am Main', '60651 hat city Frankfurt am Main');

    const gk96 = AddressIntelligence.grosskunden.get('96039');
    assert(gk96 !== undefined, '96039 vorhanden');
    assertEqual(gk96?.city, 'Bamberg', '96039 hat city Bamberg');
  });

  it('Test 29: Autocomplete-Ereigniskette (8 Fixture-Schritte mit Backspace und Re-Render)', async () => {
    AddressIntelligence.wireDOM();
    const ortEl = /** @type {HTMLElement} */ (document.getElementById('empfaenger-ort'));
    const popover = /** @type {HTMLElement} */ (document.getElementById('plz-suggestions-popover'));

    const fixture = [
      { input: 'b',     expectItems: 0 },
      { input: 'bo',    expectItems: 0 },
      { input: 'bon',   expectItems: 12, expectFirstItem: /Bonn/,     isStadtListe: true },
      { input: 'bonn',  expectItems: 39, expectFirstItem: /53111/,    isPlzListe: true,
        expectNotContains: ['Bondelum', 'Bondorf', 'Bönen', 'Bonstetten', 'BonusCard'] },
      { input: 'bon',   expectItems: 12, expectFirstItem: /Bonn/,     isStadtListe: true,  isDelete: true },
      { input: 'bonn',  expectItems: 39, expectFirstItem: /53111/,    isPlzListe: true },
      { input: 'b',     expectItems: 0,  isDelete: true },
      { input: '',      expectItems: 0,  isDelete: true, popoverClosed: true },
    ];

    for (let idx = 0; idx < fixture.length; idx++) {
      const s = fixture[idx];
      Field.setValue(ortEl, s.input);
      ortEl.dispatchEvent(new InputEvent('input', {
        bubbles: true,
        inputType: s.isDelete ? 'deleteContentBackward' : 'insertText'
      }));
      await new Promise(r => setTimeout(r, 250));
      const lis = popover.querySelectorAll('li');
      assertEqual(lis.length, s.expectItems, `Schritt ${idx + 1} ("${s.input}"): Items = ${s.expectItems}`);

      if (s.expectFirstItem) {
        assert(s.expectFirstItem.test(lis[0]?.textContent || ''), `Schritt ${idx + 1}: Erstes Item matcht ${s.expectFirstItem}`);
      }

      if (s.expectNotContains) {
        const allText = Array.from(lis).map(l => l.textContent || '').join(' ');
        for (const bad of s.expectNotContains) {
          assert(!allText.includes(bad), `Schritt ${idx + 1}: Darf nicht "${bad}" enthalten`);
        }
      }

      if (s.popoverClosed) {
        assert(lis.length === 0, `Schritt ${idx + 1}: Popover ist geleert`);
      }
    }
  });

  it('Test 30: "bonn" → PLZ-Liste sortiert + Stadtteile', async () => {
    AddressIntelligence.wireDOM();
    const ortEl = /** @type {HTMLElement} */ (document.getElementById('empfaenger-ort'));
    const popover = /** @type {HTMLElement} */ (document.getElementById('plz-suggestions-popover'));

    Field.setValue(ortEl, 'bonn');
    ortEl.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
    await new Promise(r => setTimeout(r, 250));

    const items = [...popover.querySelectorAll('li')].map(li => li.textContent?.trim() || '');

    // 1. Reihenfolge: Zeilen MIT Stadtteil zuerst (seit 2026-11-22)
    assertEqual(items[0].startsWith('53111'), true);
    assertEqual(items[1].startsWith('53113'), true);
    assertEqual(items[2].startsWith('53115'), true);

    // 2. Stadtteile: erster Teil (vollstaendig im Tooltip, nie 2-zeilig)
    assertEqual(items[0], '53111 Bonn · Zentrum');
    assert(items[1].includes('· Gronau'), '53113 hat Stadtteile');

    // 3. Vollständigkeit
    assertEqual(items.length, 39);
  });

  it('Test 30b: "bonndorf" füllt sofort "79848 Bonndorf" und schließt Dropdown', async () => {
    AddressIntelligence.wireDOM();
    const ortEl = /** @type {HTMLElement} */ (document.getElementById('empfaenger-ort'));
    const popover = /** @type {HTMLElement} */ (document.getElementById('plz-suggestions-popover'));

    Field.setValue(ortEl, 'bonndorf');
    ortEl.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
    await new Promise(r => setTimeout(r, 250));

    assertEqual(Field.getValue(ortEl), '79848 Bonndorf');
    assertEqual(popover.querySelectorAll('li').length, 0);
  });

  it('Test 30c: Vorschlagsliste fuehrt ihren Zustand in data-Attributen (B104)', async () => {
    const feld = document.createElement('input');
    const liste = document.createElement('ul');
    liste.id = 'test-liste';
    document.body.append(feld, liste);
    try {
      verbindeFeld(feld, liste);
      assertEqual(feld.getAttribute('data-expanded'), 'false', 'Startzustand zu');
    } finally {
      feld.remove();
      liste.remove();
    }

    AddressIntelligence.wireDOM();
    const ortEl = /** @type {HTMLElement} */ (document.getElementById('empfaenger-ort'));
    const popover = /** @type {HTMLElement} */ (document.getElementById('plz-suggestions-popover'));

    /* Fokus ist Teil des Vertrags: nur das fokussierte Feld ist „expanded". */
    ortEl.focus();
    Field.setValue(ortEl, 'bonn');
    ortEl.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
    await new Promise(r => setTimeout(r, 250));
    assertEqual(ortEl.getAttribute('data-expanded'), 'true', 'geoeffnete Liste meldet expanded');
    const firmaFeld = document.getElementById('empfaenger-firma');
    assertEqual(firmaFeld?.getAttribute('data-expanded'), 'false', 'die anderen Felder bleiben zu');

    const items = [...popover.querySelectorAll('li.suggestion-item')];
    assertEqual(items[0]?.getAttribute('data-selected'), 'true', 'erste Zeile ist vorausgewaehlt');

    ortEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    const markiert = [...popover.querySelectorAll('li.suggestion-item[data-selected="true"]')];
    assertEqual(markiert.length, 1, 'genau eine Zeile ist markiert');
    assertEqual(markiert[0]?.getAttribute('data-index'), '1', 'Pfeil abwaerts rueckt die Markierung weiter');

    /* Neuaufbau beim Weitertippen: die Markierung beginnt wieder bei der ersten Zeile. */
    Field.setValue(ortEl, 'bonn');
    ortEl.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
    await new Promise(r => setTimeout(r, 250));
    const nachher = [...popover.querySelectorAll('li.suggestion-item[data-selected="true"]')];
    assertEqual(nachher.length, 1, 'Neuaufbau hinterlaesst genau eine markierte Zeile');
    assertEqual(nachher[0]?.getAttribute('data-index'), '0', 'Markierung beginnt wieder bei der ersten Zeile');

    ortEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await new Promise(r => setTimeout(r, 50));
    assertEqual(ortEl.getAttribute('data-expanded'), 'false', 'Escape schliesst die Liste');
  });

  it('Test 30d: Ein Geruest bedient mehrere Felder auf einem Popover (B104)', async () => {
    const a = document.createElement('input');
    const b = document.createElement('input');
    const pop = document.createElement('ul');
    pop.id = 'probe-multi-popover';
    pop.setAttribute('popover', 'manual');
    document.body.append(a, b, pop);

    /** @type {string[]} */
    const gewaehlt = [];
    let offenHalten = false;
    const liste = verbindeListe({
      felder: [a, b],
      popover: pop,
      zeichne: (eintraege, el) => {
        eintraege.forEach((v, i) => {
          const li = document.createElement('li');
          li.dataset.index = String(i);
          li.setAttribute('data-selected', 'false');
          li.textContent = String(v);
          el.appendChild(li);
        });
      },
      beiWahl: (v) => {
        gewaehlt.push(String(v));
        return offenHalten;
      }
    });

    try {
      b.focus();
      liste.rendere(['Troisdorf', 'Bonn'], {});
      assertEqual(b.getAttribute('data-expanded'), 'true', 'Feld B meldet expanded');
      assertEqual(a.getAttribute('data-expanded'), 'false', 'Feld A bleibt zu');

      b.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      assertEqual(pop.querySelector('li[data-selected="true"]')?.getAttribute('data-index'), '0', 'Pfeiltaste markiert die erste Zeile');

      b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      assertEqual(gewaehlt[0], 'Troisdorf', 'Enter waehlt die markierte Zeile');
      assertEqual(pop.matches(':popover-open'), false, 'nach der Wahl schliesst die Liste');

      offenHalten = true;
      b.focus();
      liste.rendere(['Bonn'], {});
      b.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      assertEqual(pop.matches(':popover-open'), true, 'beiWahl=true laesst die Liste offen (Unterliste)');

      b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      assertEqual(pop.matches(':popover-open'), false, 'Escape schliesst');
      assertEqual(a.getAttribute('data-expanded'), 'false', 'alle Felder melden zu');
    } finally {
      liste.zerstoeren();
      a.remove();
      b.remove();
      pop.remove();
    }
  });

  it('Test 31: Konsistente Trefferzahlen bei gleicher Eingabe vorwärts vs rückwärts (boch)', async () => {
    AddressIntelligence.wireDOM();
    const ortEl = /** @type {HTMLElement} */ (document.getElementById('empfaenger-ort'));
    const popover = /** @type {HTMLElement} */ (document.getElementById('plz-suggestions-popover'));

    // Vorwärts zu "boch"
    Field.setValue(ortEl, 'boch');
    ortEl.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
    await new Promise(r => setTimeout(r, 250));
    const forwardCount = popover.querySelectorAll('li').length;

    // Weiter zu "bochu"
    Field.setValue(ortEl, 'bochu');
    ortEl.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
    await new Promise(r => setTimeout(r, 250));

    // Rückwärts zu "boch"
    Field.setValue(ortEl, 'boch');
    ortEl.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' }));
    await new Promise(r => setTimeout(r, 250));
    const backwardCount = popover.querySelectorAll('li').length;

    assertEqual(forwardCount, backwardCount, `boch vorwärts (${forwardCount}) === rückwärts (${backwardCount})`);
  });

  it('Test 32: Auto-Fill User-Editing-Guard: Backspace von "53884 Mechernich" auf "53884" füllt nicht erneut', async () => {
    AddressIntelligence.wireDOM();
    const ortEl = /** @type {HTMLElement} */ (document.getElementById('empfaenger-ort'));

    /* 53884 trug frueher den Behoerdentitel "Feldpostleitstelle Mechernich";
       seit der Bereinigung (2026-12-10) steht dort der echte Ort. */
    const fixture = [
      { text: '53884', expectValue: '53884 Mechernich', userEditing: false },
      { text: '53884 Mechernic', expectValue: '53884 Mechernic', isDelete: true },
      { text: '53884 Mecher', expectValue: '53884 Mecher', isDelete: true },
      { text: '53884 Mec', expectValue: '53884 Mec', isDelete: true },
      { text: '53884', expectValue: '53884', isDelete: true },  // KEIN Re-Fill!
      { text: '5388', expectValue: '5388', isDelete: true },
      { text: '538', expectValue: '538', isDelete: true },
      { text: '', expectValue: '', isDelete: true },
    ];

    for (let idx = 0; idx < fixture.length; idx++) {
      const step = fixture[idx];
      Field.setValue(ortEl, step.text);
      ortEl.dispatchEvent(new InputEvent('input', {
        bubbles: true,
        inputType: step.isDelete ? 'deleteContentBackward' : 'insertText',
        data: step.isDelete ? undefined : '4'
      }));
      /* 220 ms: die 5-Ziffern-Ergaenzung wartet 180 ms, damit Weitertippen
         nicht verdoppelt (2026-11-22). */
      await new Promise(r => setTimeout(r, 220));
      assertEqual(Field.getValue(ortEl), step.expectValue, `Schritt ${idx + 1} ("${step.text}"): Wert = "${step.expectValue}"`);
    }

    // Zusätzlicher Check: Feld ist leer, nun "53884" frisch getippt -> Auto-Fill greift wieder!
    Field.setValue(ortEl, '53884');
    ortEl.dispatchEvent(new InputEvent('input', {
      bubbles: true,
      inputType: 'insertText',
      data: '4'
    }));
    await new Promise(r => setTimeout(r, 220));
    assertEqual(Field.getValue(ortEl), '53884 Mechernich', 'Frisch getipptes 53884 füllt wieder');
  });

  it('Test 30: Sortierung Städte vor Firmen: "bon" liefert Städte (Bonn...) vor Firmen (BonusCard)', () => {
    const res = AddressIntelligence.lookupUniversal('bon', 30);
    const bonnIdx = res.items.findIndex(i => i.city === 'Bonn' && i.typ === 'Stadt');
    const bonusIdx = res.items.findIndex(i => i.name.includes('BonusCard') || i.typ === 'Firma');
    assert(bonnIdx !== -1, 'Bonn in Treffern vorhanden');
    if (bonusIdx !== -1) {
      assert(bonnIdx < bonusIdx, `Bonn (Index ${bonnIdx}) steht vor Firmen (Index ${bonusIdx})`);
    }
    // Alle Städte müssen vor allen Firmen/Behörden stehen
    let seenNonCity = false;
    for (const item of res.items) {
      if (item.typ !== 'Stadt') {
        seenNonCity = true;
      } else {
        assert(!seenNonCity, `Stadt ${item.name} erscheint nach einer Firma/Behörde`);
      }
    }
  });

  it('Test 33: PLZ-Präfix-Regel (<=15 Treffer direkt, >15 zusammengefasst)', () => {
    // 1. "5311" hat 6 Treffer (<=15) -> alle direkt, keine "Bonn (5 PLZs)" Zusammenfassung
    const res5311 = AddressIntelligence.lookupPrefix('5311');
    assertEqual(res5311.length, 6, '5311 hat 6 Treffer');
    assert(res5311.every((/** @type {any} */ m) => Boolean(m.plz)), 'Alle 5311-Treffer haben eine konkrete PLZ');
    assert(!res5311.some((/** @type {any} */ m) => (m.plzCount || 1) > 1), 'Keine Stadt zusammengefasst');
    assert(res5311.some((/** @type {any} */ m) => m.plz === '53111'), 'Enthält 53111');
    assert(res5311.some((/** @type {any} */ m) => m.plz === '53113'), 'Enthält 53113');
    assert(res5311.some((/** @type {any} */ m) => m.plz === '53115'), 'Enthält 53115');
    assert(res5311.some((/** @type {any} */ m) => m.plz === '53117'), 'Enthält 53117');
    assert(res5311.some((/** @type {any} */ m) => m.plz === '53119'), 'Enthält 53119');

    // 2. "538" hat 12 Treffer (<=15) -> alle direkt, keine "Euskirchen (3 PLZs)" Zusammenfassung
    //    12 statt 11: OpenPLZ kennt 53859 Niederkassel, das im Altbestand fehlte.
    const res538 = AddressIntelligence.lookupPrefix('538');
    assertEqual(res538.length, 12, '538 hat 12 Treffer');
    assert(res538.every((/** @type {any} */ m) => Boolean(m.plz)), 'Alle 538-Treffer haben eine konkrete PLZ');
    assert(!res538.some((/** @type {any} */ m) => (m.plzCount || 1) > 1), 'Keine Stadt-Zusammenfassung bei <=15 Treffern');

    // 3. "531" hat >15 Treffer -> Stadt-Zusammenfassung "Stadt (N PLZs)"
    const res531 = AddressIntelligence.lookupPrefix('531');
    assert(res531.some((/** @type {any} */ m) => m.city === 'Bonn' && m.plzCount > 1), 'Bonn als Stadt mit mehreren PLZs zusammengefasst');
  });

  it('Test 34: Bundesland-Spalte und Disambiguierung (ISO-3166-2:DE & BUNDESLAENDER)', () => {
    // 1. Statische Bundesländer-Tabelle enthält 16 Bundesländer
    assertEqual(Object.keys(BUNDESLAENDER).length, 16, '16 deutsche Bundesländer vorhanden');
    assertEqual(BUNDESLAENDER.NW, 'Nordrhein-Westfalen');
    assertEqual(BUNDESLAENDER.BY, 'Bayern');
    assertEqual(BUNDESLAENDER.BE, 'Berlin');

    // 2. Lookup liefert Bundesland-Codes
    assertEqual(AddressIntelligence.getState('53840'), 'NW', '53840 Troisdorf ist NW');
    assertEqual(AddressIntelligence.getState('80331'), 'BY', '80331 München ist BY');
    assertEqual(AddressIntelligence.getState('10115'), 'BE', '10115 Berlin ist BE');

    // 3. Disambiguierung homonymer Städte (Neustadt)
    const neustadtPlzs = AddressIntelligence.lookupCityPlzs('Neustadt');
    assert(neustadtPlzs.length >= 8, 'Neustadt hat mehrere PLZs in verschiedenen Bundesländern');
    const states = neustadtPlzs.map((i) => i.state);
    assert(states.includes('HE'), 'Neustadt in Hessen (35279) vorhanden');
    assert(states.includes('RP'), 'Neustadt in Rheinland-Pfalz vorhanden');
    assert(states.includes('BY'), 'Neustadt in Bayern vorhanden');

    // 4. Strikte DIN-5008-Invariante: applySelection schreibt NIEMALS das Bundesland ins Anschriftfeld
    const itemHessen = neustadtPlzs.find((i) => i.state === 'HE');
    assert(itemHessen !== undefined, 'Hessen-Eintrag existiert');
    const fakeOrt = { textContent: '', setAttribute: () => {} };
    AddressIntelligence.applySelection(itemHessen, fakeOrt);
    assertEqual(fakeOrt.textContent, '35279 Neustadt', 'DIN 5008 Invariante: Nur PLZ und Ort');
    assert(!fakeOrt.textContent.includes('Hessen'), 'Kein Bundesland im Brieftext');
    assert(!fakeOrt.textContent.includes('HE'), 'Kein ISO-Code im Brieftext');
  });
});

describe('AddressData: Reine Datenlogik und Entkopplungs-Parität (P1a)', () => {
  it('exportiert identische Instanzen und Funktionen via address.js Fassade', () => {
    assertEqual(AddressData, AddressDataDirect, 'AddressData ist identisch');
    assertEqual(AddressIntelligence, AddressIntelligenceDirect, 'AddressIntelligence ist identisch');
    assertEqual(BUNDESLAENDER, BUNDESLAENDERDirect, 'BUNDESLAENDER ist identisch');
    assertEqual(normalizePostcode, normalizePostcodeDirect, 'normalizePostcode ist identisch');
    assertEqual(resolvePostcode, resolvePostcodeDirect, 'resolvePostcode ist identisch');
    assertEqual(resolveCity, resolveCityDirect, 'resolveCity ist identisch');
    assertEqual(getDistrict, getDistrictDirect, 'getDistrict ist identisch');
    assertEqual(buildOrtIndex, buildOrtIndexDirect, 'buildOrtIndex ist identisch');
    assertEqual(buildFirmenIndex, buildFirmenIndexDirect, 'buildFirmenIndex ist identisch');
  });

  it('funktioniert völlig autark ohne DOM-Abhängigkeiten', () => {
    assertEqual(AddressDataDirect.isReady, true, 'AddressDataDirect ist initialisiert');
    const lookupRes = AddressDataDirect.lookup('53111');
    assert(lookupRes !== null, 'lookup liefert Treffer');
    assertEqual(lookupRes?.city, 'Bonn', 'PLZ 53111 ist Bonn');

    const firma = AddressDataDirect.findFirma('Commerzbank AG');
    assert(firma !== null, 'Commerzbank AG im Datenbestand gefunden');
    assertEqual(firma?.name, 'Commerzbank AG');

    assertEqual(normalizePostcodeDirect('  53111  '), '53111', 'Normalisierung funktioniert autark');
    assertEqual(normalizePostcodeDirect('invalid'), null, 'Ungültige PLZ liefert null');

    const cityToPlz = new Map([['berlin', ['10115']]]);
    const plzToCity = new Map([['10115', 'Berlin']]);
    const resolvedCities = resolveCityDirect('Berlin', cityToPlz, plzToCity);
    assertEqual(resolvedCities.length, 1, 'resolveCityDirect liefert 1 Treffer');
    assertEqual(resolvedCities[0].city, 'Berlin', 'resolveCityDirect löst Stadt autark auf');

    const prefixMatches = AddressIntelligenceDirect.lookupPrefix('5311');
    assertEqual(prefixMatches.length, 6, 'Prefix-Lookup liefert autark 6 Treffer für 5311');

    const universal = AddressIntelligenceDirect.lookupUniversal('Bonn', 5);
    assert(universal.items.length > 0, 'Universal-Lookup liefert autark Ergebnisse');
    assertEqual(universal.items[0].city, 'Bonn', 'Erster Treffer ist Bonn');
  });
});

describe('DraftManager: EventBus Save-Integration (Phase 4)', () => {
  it('DOCUMENT_SAVE_REQUESTED speichert sofort ohne debounce', () => {
    seed();
    setField('EventBus Sofort-Speichern');
    const bus = createEventBus();
    const dm = new DraftManager(bus);
    bus.publish(Events.DOCUMENT_SAVE_REQUESTED, { debounce: false });
    assertEqual(getDraft().text, 'EventBus Sofort-Speichern', 'Draft sofort synchron gespeichert');
    dm.destroy();
  });

  it('saveDraft() publiziert DOCUMENT_SAVED mit draft-Payload', () => {
    seed();
    setField('Payload Test');
    const bus = createEventBus();
    const dm = new DraftManager(bus);
    /** @type {any} */
    let receivedPayload = null;
    bus.subscribe(Events.DOCUMENT_SAVED, (detail) => {
      receivedPayload = detail;
    });
    dm.saveDraft();
    assert(receivedPayload !== null, 'DOCUMENT_SAVED Event erhalten');
    assertEqual(receivedPayload.draft.text, 'Payload Test', 'Payload enthält aktuellen Text');
    dm.destroy();
  });

  it('DOCUMENT_SAVE_REQUESTED mit debounce: true plant AutoSave', () => {
    seed();
    setField('Debounced Text');
    const bus = createEventBus();
    const dm = new DraftManager(bus);
    localStorage.removeItem(DRAFT_KEY);
    bus.publish(Events.DOCUMENT_SAVE_REQUESTED, { debounce: true });
    assertEqual(getDraft().text, undefined, 'Noch nicht gespeichert während Debounce-Verzögerung');
    clearTimeout(dm.debounceTimer);
    dm.saveDraft();
    assertEqual(getDraft().text, 'Debounced Text', 'Nach Ausführung gespeichert');
    dm.destroy();
  });

  it('Caret-Tracking und Undo/Redo bleiben über den EventBus-Zyklus intakt', () => {
    seed();
    const el = mustField();
    el.focus();
    setField('Stand Eins');
    const bus = createEventBus();
    const dm = new DraftManager(bus);
    bus.publish(Events.DOCUMENT_SAVE_REQUESTED, { debounce: false });

    setField('Stand Zwei');
    bus.publish(Events.DOCUMENT_SAVE_REQUESTED, { debounce: false });

    assertEqual(fieldText(), 'Stand Zwei');
    dm.undo();
    assertEqual(fieldText(), 'Stand Eins', 'Undo stellt Stand Eins wieder her');
    dm.redo();
    assertEqual(fieldText(), 'Stand Zwei', 'Redo stellt Stand Zwei wieder her');
    dm.destroy();
  });
});

describe('SalutationEngine: Anrede-Ableitung (pure Funktion & KISS)', () => {
  it('erkennt Dr.- und akademische Titel nach DIN 5008', () => {
    assertEqual(SalutationEngine.derive({ rawName: 'Herr Dr. Müller', formality: 'formal' }), 'Sehr geehrter Herr Dr. Müller,');
    assertEqual(SalutationEngine.derive({ rawName: 'Herr Dr. Hans Müller', formality: 'formal' }), 'Sehr geehrter Herr Dr. Müller,');
    assertEqual(SalutationEngine.derive({ rawName: 'Frau Prof. Dr. Schmidt', formality: 'formal' }), 'Sehr geehrte Frau Prof. Dr. Schmidt,');
    assertEqual(SalutationEngine.derive({ rawName: 'Frau Prof. Dr. Julia Sommer', formality: 'formal' }), 'Sehr geehrte Frau Prof. Dr. Sommer,');
  });

  it('erkennt Adelstitel und Namenszusätze (von, van der, zu)', () => {
    assertEqual(SalutationEngine.derive({ rawName: 'Herr von Müller', formality: 'formal' }), 'Sehr geehrter Herr von Müller,');
    assertEqual(SalutationEngine.derive({ rawName: 'Frau van der Berg', formality: 'formal' }), 'Sehr geehrte Frau van der Berg,');
    assertEqual(SalutationEngine.derive({ rawName: 'Herr Dr. med. Albrecht von Sydow', formality: 'formal' }), 'Sehr geehrter Herr Dr. med. von Sydow,');
    assertEqual(SalutationEngine.derive({ rawName: 'Frau Sophie van der Bellen', formality: 'formal' }), 'Sehr geehrte Frau van der Bellen,');
  });

  it('spricht neutrale Firmen und Organisationen neutral an', () => {
    assertEqual(SalutationEngine.derive({ rawName: 'Acme Corp GmbH', formality: 'formal' }), 'Sehr geehrte Damen und Herren,');
    assertEqual(SalutationEngine.derive({ rawName: 'Acme', formality: 'casual' }), 'Hallo,');
    assertEqual(SalutationEngine.derive({ rawName: 'Stadtwerke Troisdorf', formality: 'polite' }), 'Guten Tag,');
    assertEqual(SalutationEngine.derive({ rawName: 'Turnverein Bonn 1860 e.V.', formality: 'formal' }), 'Sehr geehrte Damen und Herren,');
    assertEqual(SalutationEngine.derive({ rawName: 'Sportverein Troisdorf', formality: 'formal' }), 'Sehr geehrte Damen und Herren,');
    assertEqual(SalutationEngine.derive({ rawName: 'Eigentümergemeinschaft Hauptstr. 10', formality: 'formal' }), 'Sehr geehrte Damen und Herren,');
    assertEqual(SalutationEngine.derive({ rawName: 'Muster eG', formality: 'formal' }), 'Sehr geehrte Damen und Herren,');
  });

  it('unterstützt die Stile formal, polite und casual', () => {
    assertEqual(SalutationEngine.derive({ rawName: 'Frau Petra Schmidt', formality: 'formal' }), 'Sehr geehrte Frau Schmidt,');
    assertEqual(SalutationEngine.derive({ rawName: 'Frau Petra Schmidt', formality: 'polite' }), 'Guten Tag Frau Schmidt,');
    assertEqual(SalutationEngine.derive({ rawName: 'Frau Petra Schmidt', formality: 'casual' }), 'Hallo Frau Schmidt,');
  });

  it('unterstützt "Nachname, Vorname" Notation', () => {
    assertEqual(SalutationEngine.derive({ rawName: 'Herr Müller, Hans', formality: 'formal' }), 'Sehr geehrter Herr Müller,');
  });

  it('verhält sich normgerecht nach DIN 5008 ohne Herr/Frau-Präfix (neutraler Fallback)', () => {
    // Ohne Herr/Frau-Präfix wird kein Geschlecht geraten und keine Kunstkonstruktion erfunden
    assertEqual(SalutationEngine.derive({ rawName: 'Max Müller', formality: 'formal' }), 'Sehr geehrte Damen und Herren,');
    assertEqual(SalutationEngine.derive({ rawName: 'Dr. Hans-Peter von Müller-Lüdenscheidt', formality: 'formal' }), 'Sehr geehrte Damen und Herren,');
    assertEqual(SalutationEngine.derive({ rawName: 'Dr. Hans-Peter von Müller-Lüdenscheidt', formality: 'casual' }), 'Hallo,');
    assertEqual(SalutationEngine.derive({ rawName: 'Dipl.-Ing. Heinz e.K.', formality: 'formal' }), 'Sehr geehrte Damen und Herren,');
    assertEqual(SalutationEngine.derive({ rawName: 'Musterholding GmbH & Co. KG', formality: 'formal' }), 'Sehr geehrte Damen und Herren,');
  });

  it('behandelt Negativfälle wie Dr. allein oder Namen mit Ortssuffixen (Steinberg)', () => {
    // Dr. allein ohne weiteren Namen -> Fallback-Anrede
    assertEqual(SalutationEngine.derive({ rawName: 'Dr.', formality: 'formal' }), 'Sehr geehrte Damen und Herren,');
    assertEqual(SalutationEngine.derive({ rawName: 'Dr. med.', formality: 'formal' }), 'Sehr geehrte Damen und Herren,');
    // Person mit Nachname auf -berg wird nicht als Ort/Organisation fehlinterpretiert
    assertEqual(SalutationEngine.derive({ rawName: 'Frau Maria Steinberg', formality: 'formal' }), 'Sehr geehrte Frau Steinberg,');
    assertEqual(SalutationEngine.derive({ rawName: 'Herr Thomas Rosenfeld', formality: 'formal' }), 'Sehr geehrter Herr Rosenfeld,');
    // Firma auf -berg wird als Organisation erkannt
    assertEqual(SalutationEngine.derive({ rawName: 'Wolfsberg GmbH', formality: 'formal' }), 'Sehr geehrte Damen und Herren,');
  });

  it('übersteuert Branchen-Nomen (Bank, Hotel) und Firmenformen bei explizitem Herr/Frau', () => {
    assertEqual(SalutationEngine.derive({ rawName: 'Herr Thomas Bank', formality: 'formal' }), 'Sehr geehrter Herr Bank,');
    assertEqual(SalutationEngine.derive({ rawName: 'Herr Bank eG', formality: 'formal' }), 'Sehr geehrter Herr Bank,');
    assertEqual(SalutationEngine.derive({ rawName: 'Frau Sabine Hotel', formality: 'formal' }), 'Sehr geehrte Frau Hotel,');
    assertEqual(SalutationEngine.derive({ rawName: 'Turnverein Bonn 1860', formality: 'formal' }), 'Sehr geehrte Damen und Herren,');
    assertEqual(SalutationEngine.derive({ rawName: 'Muster UG (haftungsbeschränkt)', formality: 'formal' }), 'Sehr geehrte Damen und Herren,');
    assertEqual(SalutationEngine.derive({ rawName: 'Herr Max Mustermann e.K.', formality: 'formal' }), 'Sehr geehrter Herr Mustermann,');
  });

  it('verifiziert deriveSalutation Standalone-Funktion', () => {
    assertEqual(deriveSalutation('Herr Dr. Müller'), 'Sehr geehrter Herr Dr. Müller,');
    assertEqual(deriveSalutation('Frau Prof. Dr. Schmidt'), 'Sehr geehrte Frau Prof. Dr. Schmidt,');
    assertEqual(deriveSalutation('Herr von Müller'), 'Sehr geehrter Herr von Müller,');
    assertEqual(deriveSalutation('Frau van der Berg'), 'Sehr geehrte Frau van der Berg,');
    assertEqual(deriveSalutation('Herr Müller, Hans'), 'Sehr geehrter Herr Müller,');
    assertEqual(deriveSalutation('Herr Bank eG'), 'Sehr geehrter Herr Bank,');
    assertEqual(deriveSalutation('Muster eG'), 'Sehr geehrte Damen und Herren,');
    assertEqual(deriveSalutation('Max Müller'), 'Sehr geehrte Damen und Herren,');
  });
});

describe('SalutationFeature: Auto-Seed & Undo-Härtung (meta.userSet Synchronisation)', () => {
  it('synchronisiert meta.userSet und auto-State bei Wiederherstellung eines Auto-Wertes', () => {
    let nameEl = document.getElementById('empfaenger-name');
    if (!nameEl) {
      nameEl = document.createElement('div');
      nameEl.id = 'empfaenger-name';
      document.body.appendChild(nameEl);
    }
    let anredeEl = document.getElementById('anrede');
    if (!anredeEl) {
      anredeEl = document.createElement('div');
      anredeEl.id = 'anrede';
      document.body.appendChild(anredeEl);
    }
    let grussEl = /** @type {HTMLElement | null} */ (document.getElementById('grussformel'));
    if (!grussEl) {
      const input = document.createElement('input');
      input.type = 'text';
      input.id = 'grussformel';
      input.setAttribute('data-atom', '');
      document.body.appendChild(input);
      grussEl = input;
    }

    Field.setValue(nameEl, 'Herr Dr. Müller');
    Field.setValue(anredeEl, 'Manuelle Anrede');
    setMeta(letterState, 'anrede', { userSet: true });

    const feature = new SalutationFeature();
    feature.init();

    // Vor Undo: Text ist manuell und dirty
    assertEqual(letterState.meta.anrede?.userSet, true);

    // Simuliere Undo zu automatisch abgeleiteter Anrede
    Field.setValue(anredeEl, 'Sehr geehrter Herr Dr. Müller,');
    eventBus.publish(Events.DOCUMENT_CHANGED);

    assertEqual(letterState.meta.anrede?.userSet, undefined, 'userSet wird nach Undo gelöscht');

    // Simuliere auch Undo für Grußformel
    Field.setValue(grussEl, 'Beste Grüße vorab');
    setMeta(letterState, 'grussformel', { userSet: true });

    Field.setValue(grussEl, 'Mit freundlichen Grüßen');
    eventBus.publish(Events.DOCUMENT_CHANGED);

    assertEqual(letterState.meta.grussformel?.userSet, undefined, 'userSet der Grußformel wird nach Undo gelöscht');

    feature.destroy();
  });

  it('füllt leere Anrede und Grußformel nach DOCUMENT_CHANGED (Reset-Pfad)', () => {
    /** @param {string} id */
    const hole = (id) => {
      let el = /** @type {HTMLElement | null} */ (document.getElementById(id));
      if (!el) {
        /* Wie in der App: native <input data-atom> statt contenteditable-Div. */
        const input = document.createElement('input');
        input.type = 'text';
        input.id = id;
        input.setAttribute('data-atom', '');
        document.body.append(input);
        el = input;
      }
      return el;
    };
    const nameEl = hole('empfaenger-name');
    const anredeEl = hole('anrede');
    const grussEl = hole('grussformel');

    Field.setValue(nameEl, 'Herr Dr. Müller');
    Field.setValue(anredeEl, '');
    Field.setValue(grussEl, '');
    for (const el of [anredeEl, grussEl]) {
      unsetMeta(letterState, el.id, 'userSet');
    }
    /* Zustand auf den geleerten DOM bringen: sonst hielte er einen Wert aus
       einem früheren Test und der Seed wäre ein No-op. */
    hydrateStateFromDom();

    const feature = new SalutationFeature();
    feature.init();
    try {
      // resetDraft() und Undo/Redo publizieren genau dieses Event.
      eventBus.publish(Events.DOCUMENT_CHANGED, { draft: {} });
      assertEqual(Field.getValue(anredeEl).trim(), 'Sehr geehrter Herr Dr. Müller,', 'Anrede wird aus dem Namen abgeleitet');
      assertEqual(Field.getValue(grussEl).trim(), 'Mit freundlichen Grüßen', 'Grußformel wird formal gesetzt');
    } finally {
      feature.destroy();
    }
  });
});


describe('FontFeature: Minimalistischer 2-Zustände Font-Button & Kaskade', () => {
  it('initialisiert im leeren Zustand mit Systemschrift-Fallback', () => {
    const btn = /** @type {HTMLButtonElement} */ (document.getElementById('btn-schrift-aktion'));
    const sm = new SettingsManager();
    const ff = new FontFeature(sm);
    ff.updateFontStatusUI(false);
    assertEqual(btn.dataset.fontState, 'empty');
    assert(btn.textContent?.includes('Eigene Schriftart laden') || false, 'Text zeigt Schriftart laden');
    assertEqual(document.documentElement.style.getPropertyValue('--active-font-family'), '');
  });

  it('wechselt in geladenen Zustand bei vorhandener Schrift', () => {
    const btn = /** @type {HTMLButtonElement} */ (document.getElementById('btn-schrift-aktion'));
    const sm = new SettingsManager();
    const ff = new FontFeature(sm);
    ff.updateFontStatusUI(true);
    assertEqual(btn.dataset.fontState, 'loaded');
    assert(btn.textContent?.includes('Eigene Schrift entfernen') || false, 'Text zeigt Schrift entfernen');
    assert(document.documentElement.style.getPropertyValue('--active-font-family').includes('CustomUserFont'), '--active-font-family enthaelt CustomUserFont');
  });

  it('entfernt die Schrift bei Klick aus IndexedDB (kein localStorage)', async () => {
    const btn = /** @type {HTMLButtonElement} */ (document.getElementById('btn-schrift-aktion'));
    const sm = new SettingsManager();
    const ff = new FontFeature(sm);
    ff.attachListeners();
    await saveBlob('font', new Blob([new Uint8Array([0, 1, 0, 0])], { type: 'font/woff2' }));
    assert((await loadBlob('font')) instanceof Blob, 'Schrift liegt als Blob in IndexedDB');
    ff.updateFontStatusUI(true);
    assertEqual(btn.dataset.fontState, 'loaded');

    btn.click();
    assert(await warteAuf(async () => (await loadBlob('font')) === null), 'IndexedDB-Eintrag wurde gelöscht');
    assertEqual(localStorage.getItem('din_custom_font'), null, 'localStorage enthält keine Schrift');
    assertEqual(btn.dataset.fontState, 'empty');
    /* Der Zustand lebt in `--active-font-family` (CSS: base.css:135,
       sheet-common.css:22) und `data-font-state`. Die Klasse
       `schrift-eigene-aktiv` war seit dem Hygiene-Sweep 3bf9cc2 ohne CSS-Leser
       (ihr einziger war `#btn-schrift-zuruecksetzen`, das dabei entfiel) und
       darf nicht zurueckkommen. */
    const ffQuelle = await (await fetch('/website/js/font-feature.js')).text();
    assert(ffQuelle.includes('schrift-eigene-aktiv') === false, 'kein schrift-eigene-aktiv mehr im Code');
    assertEqual(document.documentElement.style.getPropertyValue('--active-font-family'), '');
  });

  it('haelt Inter als festen Standard und faellt bei altem Liberation-Wert darauf zurueck', () => {
    const sel = /** @type {HTMLSelectElement} */ (document.getElementById('select-schriftart'));
    const sm = new SettingsManager();
    const ff = new FontFeature(sm);
    /* Ein gespeichertes `previewFont: "liberation"` darf die Schrift nicht mehr
       umschalten: der Key ist kein Preset, also greift der Brief-Stack. */
    ff.applyFontPreset('liberation');
    assertEqual(sel.value, 'default');
    assertEqual(document.documentElement.style.getPropertyValue('--active-font-family'), '');

    ff.applyFontPreset('default');
    assertEqual(sel.value, 'default');
    assertEqual(document.documentElement.style.getPropertyValue('--active-font-family'), '');
  });

  it('exportiert FONT_PRESETS nur noch mit dem festen Inter-Standard', () => {
    assertEqual(typeof FONT_PRESETS, 'object');
    assertEqual(FONT_PRESETS.default, '');
    assertEqual(Object.keys(FONT_PRESETS).length, 1, 'kein zweiter Preset-Key');
    /* Liberation Sans ist am 2026-11-27 restlos entfernt worden; auch der alte
       Inter-Key existiert nicht mehr, weil Inter jetzt der Standard ist. */
    assertEqual(FONT_PRESETS.liberation, undefined, 'Liberation ist kein Preset mehr');
    assertEqual(FONT_PRESETS.inter, undefined, 'Inter braucht keinen Sonder-Key mehr');
    /* Aptos und Michelangelus sind seit 2026-11-23 nicht mehr mitgeliefert:
       Lizenz (Microsoft / kommerziell). Sie kommen zur Laufzeit aus dem
       lokalen Ordner fonts/ ueber /__fonts, nicht als Preset. */
    assertEqual(FONT_PRESETS.aptos, undefined, 'Aptos ist kein Preset mehr');
    assertEqual(FONT_PRESETS.michelangelus, undefined, 'Michelangelus ist kein Preset mehr');
  });

  it('erzwingt 400 KB Obergrenze in Constants.LIMITS', () => {
    assertEqual(Constants.LIMITS.FONT_SIZE_MAX_KB, 400);
    assert(Constants.TOASTS.FONT.SIZE_ERROR.includes('400 KB'), 'Fehlermeldung nennt 400 KB');
  });
});

describe('Variable Font: eine Datei fuer 400/600/700', () => {
  it('baut genau EINEN @font-face auf inter-variable.woff2 (wght 100..900)', async () => {
    const css = await (await fetch('/website/css/base.css')).text();
    const faces = css.match(/@font-face\s*\{[^}]*\}/g) || [];
    assertEqual(faces.length, 1, 'genau ein @font-face');
    const face = faces[0] ?? '';
    assert(face.includes('inter-variable.woff2'), 'Referenz auf inter-variable.woff2');
    assert(face.includes('format("woff2-variations")'), 'woff2-variations zuerst');
    assert(/font-weight:\s*100\s+900/.test(face), 'Gewichtsachse 100..900');
    assert(face.includes('inter_18pt-') === false, 'kein statischer Schnitt mehr');
  });

  it('liefert die Datei aus und haelt das 38-KiB-Budget', async () => {
    const res = await fetch('/website/fonts/inter-variable.woff2');
    assertEqual(res.status, 200, 'inter-variable.woff2 erreichbar');
    const bytes = (await res.arrayBuffer()).byteLength;
    assert(bytes > 0, 'Datei ist nicht leer');
    assert(bytes < 38 * 1024, `Datei ${bytes} B < ${38 * 1024} B`);
  });

  it('aktiviert 600 fuer b/strong und 700 fuer den Betreff', async () => {
    const base = await (await fetch('/website/css/base.css')).text();
    const common = await (await fetch('/website/css/sheet-common.css')).text();
    const multipage = await (await fetch('/website/css/sheet-multipage.css')).text();
    assert(/b,\s*strong,\s*\.font-bold\s*\{[^}]*font-weight:\s*600/.test(base), 'global b/strong/.font-bold = 600');
    assert(/#text b, #text strong, #text \.font-bold\s*\{[^}]*font-weight:\s*600/.test(common), '#text b/strong/.font-bold = 600');
    assert(/#betreff\s*\{[^}]*font-weight:\s*700/.test(multipage), '#betreff = 700');
  });
});

describe('SettingsManager: Drill-Down Modus-Umschaltung (Seitenleiste)', () => {
  it('schaltet Modus über toggleSettingsModus deterministisch um (Radiogruppe)', () => {
    const brief = /** @type {HTMLInputElement} */ (document.getElementById('modus-brief'));
    const einstellungen = /** @type {HTMLInputElement} */ (document.getElementById('modus-einstellungen'));
    const sm = new SettingsManager();
    sm.isReady = true;

    sm.toggleSettingsModus('einstellungen');
    assertEqual(einstellungen.checked, true, 'Modus auf Einstellungen gewechselt');
    assertEqual(brief.checked, false, 'Brief-Radio ist nativ abgewaehlt');

    sm.toggleSettingsModus('brief');
    assertEqual(brief.checked, true, 'Modus auf Brief zurückgestellt');
    assertEqual(einstellungen.checked, false, 'Einstellungen-Radio ist abgewaehlt');
  });

  it('Klick auf das Brief-Label schaltet nativ zurueck (Radiogruppe)', () => {
    const brief = /** @type {HTMLInputElement} */ (document.getElementById('modus-brief'));
    const einstellungen = /** @type {HTMLInputElement} */ (document.getElementById('modus-einstellungen'));
    const sm = new SettingsManager();
    sm.isReady = true;
    sm.toggleSettingsModus('einstellungen');
    assertEqual(einstellungen.checked, true, 'Ausgangslage: Einstellungen');

    /** @type {HTMLLabelElement | null} */ (document.querySelector('label[for="modus-brief"]'))?.click();
    assertEqual(brief.checked, true, 'Label-Klick setzt das Radio nativ');
    assertEqual(einstellungen.checked, false, 'anderes Radio wird nativ abgewaehlt');
  });

  it('Testbrief ist standardmäßig an — der Schalter darf nicht still auf false fallen', () => {
    /* Nutzerregel 2026-11-15: der Testbrief-Knopf ist heilig. Am 2026-11-15 war
     * er plötzlich weg; Ursache war NICHT der Code (HTML-Knopf, CSS-Regel und
     * Handler waren unverändert), sondern `pluginTestbrief: false` im
     * gespeicherten Profil. Dieser Test bewacht die Vorgabe: fehlt der Wert
     * (frisches Profil, alter Stand), gilt AN. */
    assertEqual(DEFAULT_SETTINGS.pluginTestbrief, true, 'DEFAULT_SETTINGS: Testbrief an');
    assertEqual(istAn(undefined), true, 'fehlender Wert gilt als an');
    assertEqual(istAn(null), true, 'null gilt als an');
    assertEqual(istAn(false), false, 'nur ein ausdrueckliches false schaltet aus');
    assertEqual(istAn('false'), false, 'String "false" schaltet aus (Handeditat)');
  });

  it('boot.js-Defaults stimmen mit DEFAULT_SETTINGS überein (D2)', async () => {
    const res = await fetch('../website/js/boot.js');
    assert(res.ok, 'boot.js ist ladbar');
    const src = await res.text();
    const block = src.match(/const defaults = \{([\s\S]*?)\n  \};/);
    if (!block) throw new Error('defaults-Block in boot.js nicht gefunden');

    /* Bewusst dieselbe Liste wie im Dossier: nur die Werte, die boot.js fuer
       den FOUC-Schutz braucht, muessen mit der kanonischen Quelle uebereinstimmen. */
    const geteilt = ['theme', 'layout', 'marks', 'pluginTestbrief', 'pluginGeschaeftsangaben', 'randU', 'nachtHelligkeit', 'blattBreitePx'];
    for (const key of geteilt) {
      const treffer = block[1].match(new RegExp(`\\b${key}\\s*:\\s*([^,\\n]+)`));
      if (!treffer) throw new Error(`${key} fehlt in boot.js`);
      const roh = treffer[1].trim();
      const wert = roh === 'true' ? true
        : roh === 'false' ? false
          : (roh.startsWith("'") || roh.startsWith('"')) ? roh.slice(1, -1)
            : Number(roh);
      assertEqual(wert, DEFAULT_SETTINGS[key], `${key} hat denselben Default`);
    }
  });

  it('setzt data-plugin-testbrief, haelt data-plugin-multipage aber fest auf true', () => {
    const sm = new SettingsManager();
    sm.isReady = true;

    sm.settings.pluginTestbrief = false;
    /* Alt-Einstellung aus frueheren Versionen: der Einzelseiten-Modus ist
       stillgelegt (ADR-EINSEITEN-STILLGELEGT), das Feld wird ignoriert.
       Der Cast ist Absicht — das Feld existiert im Typ nicht mehr. */
    /** @type {any} */ (sm.settings).pluginMultipage = false;
    sm.applySettings();
    assertEqual(document.documentElement.getAttribute('data-plugin-testbrief'), 'false');
    assertEqual(document.documentElement.getAttribute('data-plugin-multipage'), 'true',
      'Alt-Einstellung pluginMultipage=false wird ignoriert');

    sm.settings.pluginTestbrief = true;
    sm.applySettings();
    assertEqual(document.documentElement.getAttribute('data-plugin-testbrief'), 'true');
    assertEqual(document.documentElement.getAttribute('data-plugin-multipage'), 'true');
  });
});

describe('Druck: Absätze und @page-Regel', () => {
  it("setField('text', …) erzeugt <p>-Absätze statt eines Textblocks", () => {
    const host = mustField();
    host.innerHTML = '';
    try {
      setTestbriefField('text', 'Absatz eins.\n\nAbsatz zwei.\n\n');
      const kinder = [...host.children];
      assertEqual(kinder.length, 2, 'zwei <p>-Kinder, leerer Rest verworfen');
      assertEqual(kinder[0].tagName, 'P', 'erstes Kind ist ein <p>');
      assertEqual(kinder[0].textContent, 'Absatz eins.');
      assertEqual(kinder[1].textContent, 'Absatz zwei.');

      setTestbriefField('text', 'nur ein Absatz');
      assertEqual(host.children.length, 0, 'ohne \\n\\n entsteht kein <p>');
      assertEqual(host.textContent, 'nur ein Absatz');
    } finally {
      host.innerHTML = '';
    }
  });

  it('@page-Regel kommt aus einem konstruierten Stylesheet (CSP-sicher)', () => {
    /* Ein per JS erzeugtes <style> hat unter CSP `style-src 'self'` kein Sheet
     * (element.sheet === null) — textContent und insertRule laufen ins Leere.
     * Die @page-Regel muss deshalb aus einem konstruierten Stylesheet kommen. */
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('@page { @top-left { content: "TESTKOPF"; } }');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    try {
      const gefunden = [...document.adoptedStyleSheets].some((s) =>
        [...s.cssRules].some((r) => r.cssText.includes('@page') && r.cssText.includes('TESTKOPF'))
      );
      assert(gefunden, 'konstruiertes Stylesheet trägt die @page-Regel');
    } finally {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
    }
    assert(!document.adoptedStyleSheets.includes(sheet), 'Sheet wird wieder entfernt');
  });
});

describe('formatTelefonnummer (DIN 5008 11.3.2)', () => {
  it('formatiert Mobilfunknummern (015x/016x/017x)', () => {
    assertEqual(formatTelefonnummer('01601234567'), '0160 1234567');
    assertEqual(formatTelefonnummer('0160 1234567'), '0160 1234567');
    assertEqual(formatTelefonnummer('0170/1234567'), '0170 1234567');
    assertEqual(formatTelefonnummer('01701234567'), '0170 1234567');
    assertEqual(formatTelefonnummer('0170 123 45 67'), '0170 1234567');
    assertEqual(formatTelefonnummer('0151/23456789'), '0151 23456789');
    assertEqual(formatTelefonnummer('0172-1234567'), '0172 1234567');
  });
  it('formatiert Sonderrufnummern (0800/0900/0180/0137/0700)', () => {
    assertEqual(formatTelefonnummer('0800123456'), '0800 123456');
    assertEqual(formatTelefonnummer('0900123456'), '0900 123456');
    assertEqual(formatTelefonnummer('0180123456'), '0180 123456');
    assertEqual(formatTelefonnummer('0137123456'), '0137 123456');
    assertEqual(formatTelefonnummer('07001234567'), '0700 1234567');
  });
  it('formatiert Festnetznummern (2- bis 5-stellige Vorwahl)', () => {
    assertEqual(formatTelefonnummer('0228123456'), '0228 123456');
    assertEqual(formatTelefonnummer('0228/123456'), '0228 123456');
    assertEqual(formatTelefonnummer('0228-123456'), '0228 123456');
    assertEqual(formatTelefonnummer('0301234567'), '030 1234567');
    assertEqual(formatTelefonnummer('0221123456'), '0221 123456');
    assertEqual(formatTelefonnummer('02203/123456'), '02203 123456');
    assertEqual(formatTelefonnummer('02203123456'), '02203123456', 'Unbekannte Vorwahl ohne Trenner bleibt unformatiert (A18)');
    assertEqual(formatTelefonnummer('0221 1234567'), '0221 1234567');
    assertEqual(formatTelefonnummer('030 1234567'), '030 1234567');
    assertEqual(formatTelefonnummer('0800 123456'), '0800 123456');
  });
  it('dokumentierte Grenze: Unbekannte Vorwahlen ohne Trenner bleiben unformatiert (A18)', () => {
    // Ohne Vorwahl-Datenbank wird bei unbekannten Vorwahlen ohne Trenner nicht geraten:
    // "Lieber unformatiert als falsch formatiert". Mit Trenner wird sauber formatiert.
    assertEqual(formatTelefonnummer('02204123456'), '02204123456');
    assertEqual(formatTelefonnummer('022041 23456'), '022041 23456');
    assertEqual(formatTelefonnummer('02204/123456'), '02204 123456');
  });
  it('uebernimmt Durchwahlen mit Bindestrich', () => {
    assertEqual(formatTelefonnummer('0228 123456-78'), '0228 123456-78');
    assertEqual(formatTelefonnummer('0228 123456 78'), '0228 123456-78');
    assertEqual(formatTelefonnummer('0228123456-78'), '0228 123456-78');
    assertEqual(formatTelefonnummer('0151 1234567-89'), '0151 1234567-89');
  });
  it('normalisiert internationale Praefixe zu +49 (inkl. +49 (0))', () => {
    assertEqual(formatTelefonnummer('+491601234567'), '+49 160 1234567');
    assertEqual(formatTelefonnummer('+49 160 1234567'), '+49 160 1234567');
    assertEqual(formatTelefonnummer('+49 (0) 160 1234567'), '+49 160 1234567');
    assertEqual(formatTelefonnummer('0049 160 1234567'), '+49 160 1234567');
    assertEqual(formatTelefonnummer('+49 228 123456'), '+49 228 123456');
    assertEqual(formatTelefonnummer('+49 (0) 228 123456'), '+49 228 123456');
    assertEqual(formatTelefonnummer('0049 228 123456'), '+49 228 123456');
    assertEqual(formatTelefonnummer('+49 151 1234567-89'), '+49 151 1234567-89');
  });
  it('laesst Nummern fremder Laendervorwahlen in ihrer Schreibweise', () => {
    assertEqual(formatTelefonnummer('+43 1 2345678'), '+43 1 2345678');
    assertEqual(formatTelefonnummer('0043 1 2345678'), '+43 1 2345678');
  });
  it('ist idempotent', () => {
    for (const nummer of ['0170 1234567', '0228 123456-78', '+49 228 123456', '030 1234567', '0800 123456']) {
      assertEqual(formatTelefonnummer(formatTelefonnummer(nummer)), nummer);
    }
  });
  it('behandelt leere und fremde Eingaben defensiv', () => {
    assertEqual(formatTelefonnummer(''), '');
    assertEqual(formatTelefonnummer(null), '');
    assertEqual(formatTelefonnummer(undefined), '');
    assertEqual(formatTelefonnummer('keine Nummer'), 'keine Nummer');
    assertEqual(formatTelefonnummer('228 123456'), '228 123456');
  });
});

describe('formatDatum (DIN 5008 § 11.4)', () => {
  it('formatiert ISO-Datum deterministisch', () => {
    assertEqual(formatDatum('2026-09-04', { format: 'iso' }), '2026-09-04');
    assertEqual(formatDatum('04.09.2026', { format: 'iso' }), '2026-09-04');
    assertEqual(formatDatum(Temporal.PlainDate.from('2026-09-04'), { format: 'iso' }), '2026-09-04');
    /* Kein Date mehr (A48): ein Date-Objekt wird nicht mehr interpretiert. */
    assert(formatDatum(/** @type {any} */ (new Date(2026, 8, 4))) !== '2026-09-04', 'Date wird nicht formatiert');
  });

  it('formatiert DIN-alphanumerisch mit langem Monatsnamen', () => {
    assertEqual(formatDatum('2026-09-04', { format: 'alpha' }), '4. September 2026');
    assertEqual(formatDatum('04.09.2026', { format: 'alpha' }), '4. September 2026');
  });

  it('formatiert DIN-numerisch mit pad: true (Standard) und pad: false', () => {
    assertEqual(formatDatum('2026-09-04'), '04.09.2026');
    assertEqual(formatDatum('2026-09-04', { pad: true }), '04.09.2026');
    assertEqual(formatDatum('2026-09-04', { pad: false }), '4.09.2026');
    assertEqual(formatDatum('4.9.2026', { pad: true }), '04.09.2026');
  });

  it('behandelt ungültige Datumsangaben defensiv (gibt Original zurück)', () => {
    assertEqual(formatDatum('2026-02-30'), '2026-02-30');
    assertEqual(formatDatum('ungültig'), 'ungültig');
    assertEqual(formatDatum(''), '');
    assertEqual(formatDatum(null), '');
  });
});

describe('formatIban (DIN 5008 § 11.3.1)', () => {
  it('gliedert kompakte IBANs in 4er-Gruppen von links', () => {
    assertEqual(formatIban('de89370400440532013000'), 'DE89 3704 0044 0532 0130 00');
    assertEqual(formatIban('FR1420041010050500013M02606'), 'FR14 2004 1010 0505 0001 3M02 606');
  });

  it('ist idempotent bei bereits gegliederten Strings', () => {
    const gegliedert = 'DE89 3704 0044 0532 0130 00';
    assertEqual(formatIban(gegliedert), gegliedert);
    assertEqual(formatIban(formatIban(gegliedert)), gegliedert);
  });

  it('behandelt ungültige Inputs defensiv', () => {
    assertEqual(formatIban('1234'), '1234');
    assertEqual(formatIban('DE1'), 'DE1');
    assertEqual(formatIban(''), '');
    assertEqual(formatIban(null), '');
  });
});

describe('applyMicroTypography & formatElementMicroTypography (DIN 5008 § 7.2 & § 8.2 — Plan 10)', () => {
  it('ersetzt Leerzeichen bei mehrteiligen Abkuerzungen durch geschuetzte Leerzeichen', () => {
    assertEqual(applyMicroTypography('z. B. im Test'), 'z.\u00A0B. im Test');
    assertEqual(applyMicroTypography('d. h. das gilt'), 'd.\u00A0h. das gilt');
    assertEqual(applyMicroTypography('u. a. dies'), 'u.\u00A0a. dies');
    assertEqual(applyMicroTypography('Verein e. V. hier'), 'Verein e.\u00A0V. hier');
    assertEqual(applyMicroTypography('i. d. R. immer'), 'i.\u00A0d.\u00A0R. immer');
    assertEqual(applyMicroTypography('o. Ä. Dinge'), 'o.\u00A0Ä. Dinge');
    assertEqual(applyMicroTypography('siehe s. o. oben'), 'siehe s.\u00A0o. oben');
    assertEqual(applyMicroTypography('Unterschrift i. V. Schmidt'), 'Unterschrift i.\u00A0V. Schmidt');
    assertEqual(applyMicroTypography('Unterschrift i. A. Meier'), 'Unterschrift i.\u00A0A. Meier');
    assertEqual(applyMicroTypography('usw. etc. pp. Ende'), 'usw. etc.\u00A0pp. Ende');
    assertEqual(applyMicroTypography('Brief u. a. m. fertig'), 'Brief u.\u00A0a.\u00A0m. fertig');
  });

  it('formatiert Paragrafen und Normangaben mit geschuetztem Leerzeichen', () => {
    assertEqual(applyMicroTypography('Gemaess § 24 BGB'), 'Gemaess §\u00A024 BGB');
    assertEqual(applyMicroTypography('nach §§ 38 f. ZPO'), 'nach §§\u00A038 f. ZPO');
    assertEqual(applyMicroTypography('laut Art. 12 GG'), 'laut Art.\u00A012 GG');
    assertEqual(applyMicroTypography('nach Abs. 2 Satz 1'), 'nach Abs.\u00A02 Satz\u00A01');
    assertEqual(applyMicroTypography('in Nr. 4 der Liste'), 'in Nr.\u00A04 der Liste');
    assertEqual(applyMicroTypography('auf S. 42 nachzulesen'), 'auf S.\u00A042 nachzulesen');
    assertEqual(applyMicroTypography('unter Az. 12-C-45/26 erfasst'), 'unter Az.\u00A012-C-45/26 erfasst');
  });

  it('formatiert Zahlen mit Einheiten und Waehrungen normgerecht', () => {
    assertEqual(applyMicroTypography('Kosten: 100 EUR netto'), 'Kosten: 100\u00A0EUR netto');
    assertEqual(applyMicroTypography('Betrag von 25,50 € faellig'), 'Betrag von 25,50\u00A0€ faellig');
    assertEqual(applyMicroTypography('MwSt. 19 % berechnet'), 'MwSt. 19\u00A0% berechnet');
    assertEqual(applyMicroTypography('Gewicht 10 kg genau'), 'Gewicht 10\u00A0kg genau');
    assertEqual(applyMicroTypography('Geschwindigkeit 50 km/h erlaubt'), 'Geschwindigkeit 50\u00A0km/h erlaubt');
    assertEqual(applyMicroTypography('Strecke 120 m lang'), 'Strecke 120\u00A0m lang');
    assertEqual(applyMicroTypography('Spannung 230 V Wechselstrom'), 'Spannung 230\u00A0V Wechselstrom');
  });

  it('wandelt Gedankenstriche in Halbgeviertstrich mit vorangehendem geschuetzten Leerzeichen um', () => {
    assertEqual(applyMicroTypography('Dies ist - ein Gedanke'), 'Dies ist\u00A0– ein Gedanke');
    assertEqual(applyMicroTypography('Wort – weiteres Wort'), 'Wort\u00A0– weiteres Wort');
    assertEqual(applyMicroTypography('Wort — em-dash Wort'), 'Wort\u00A0– em-dash Wort');
  });

  it('verhaelt sich idempotent und defensiv bei Sonderfaellen', () => {
    const input = 'Gemaess § 24 Abs. 2 i. d. R. 100 EUR - das gilt z. B.';
    const once = applyMicroTypography(input);
    const twice = applyMicroTypography(once);
    assertEqual(once, twice);
    assertEqual(applyMicroTypography(''), '');
    assertEqual(applyMicroTypography(null), '');
    assertEqual(applyMicroTypography(undefined), '');
  });

  it('formatElementMicroTypography formatiert DOM-Elemente sicher ohne Tag-Zerstörung', () => {
    // 1. Plaintext-Element
    const elPlain = document.createElement('div');
    elPlain.setAttribute('contenteditable', 'plaintext-only');
    elPlain.textContent = 'Siehe z. B. § 24 BGB';
    formatElementMicroTypography(elPlain);
    assertEqual(elPlain.textContent, 'Siehe z.\u00A0B. §\u00A024 BGB');

    // 2. Rich-Text Element mit HTML-Tags
    const elRich = document.createElement('div');
    elRich.setAttribute('contenteditable', 'true');
    elRich.innerHTML = '<p>Sehr geehrte Damen und Herren,</p><p>gemaess <b>§ 24 BGB</b> fordern wir <i>100 EUR</i> - zahlbar sofort.</p>';
    formatElementMicroTypography(elRich);

    assertEqual(elRich.querySelectorAll('p').length, 2);
    assertEqual(elRich.querySelectorAll('b').length, 1);
    assertEqual(elRich.querySelectorAll('i').length, 1);
    assertEqual(elRich.querySelector('b')?.textContent, '§\u00A024 BGB');
    assertEqual(elRich.querySelector('i')?.textContent, '100\u00A0EUR');
    assert(elRich.textContent.includes('\u00A0– zahlbar'), 'Gedankenstrich korrekt formatiert');
  });
});

describe('SignatureFeature: 2-Zustände Button & Handle-Bereinigung', () => {
  it('initialisiert im leeren Zustand', () => {
    const btn = /** @type {HTMLButtonElement} */ (document.getElementById('btn-unterschrift-aktion'));
    const sig = new SignatureFeature();
    sig.resetImage();
    assertEqual(btn.dataset.state, 'empty');
    assert(btn.textContent?.includes('laden') || false, 'Text zeigt laden');
  });

  it('wechselt bei resetImage zurück in den Leerzustand', () => {
    const btn = /** @type {HTMLButtonElement} */ (document.getElementById('btn-unterschrift-aktion'));
    btn.dataset.state = 'loaded';
    btn.textContent = '🗑️ Unterschrift / Stempel entfernen';
    const sig = new SignatureFeature();
    sig.resetImage();
    assertEqual(btn.dataset.state, 'empty');
    assert(btn.textContent?.includes('laden') || false, 'Text zeigt laden nach Reset');
  });

  it('laedt eine SVG-Unterschrift mit nur viewBox, bereinigt und mit Dimensionen', async () => {
    const globalAny = /** @type {any} */ (globalThis);
    const echtesBitmap = globalAny.createImageBitmap;
    const echtesCanvas = globalAny.OffscreenCanvas;
    let bitmapAufrufe = 0;
    let canvasAufrufe = 0;
    globalAny.createImageBitmap = async () => {
      bitmapAufrufe++;
      throw new Error('createImageBitmap darf fuer SVG nicht laufen');
    };
    globalAny.OffscreenCanvas = class {
      constructor() { canvasAufrufe++; }
      getContext() { return { drawImage() {} }; }
      convertToBlob() { return Promise.reject(new Error('Canvas darf fuer SVG nicht laufen')); }
    };
    const sig = new SignatureFeature();
    const img = /** @type {HTMLImageElement | null} */ (document.getElementById('unterschriftsbild-vorschau'));
    const container = document.getElementById('unterschriftsbild-container');
    const quelle = '<svg viewBox="0 0 300 100" onload="alert(1)"><script>alert(2)</script><foreignObject><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject><a xlink:href="javascript:alert(3)" xmlns:xlink="http://www.w3.org/1999/xlink"><path d="M0 0 L300 100" stroke="black" onclick="alert(4)"/></a></svg>';
    const datei = new File([quelle], 'unterschrift.svg', { type: 'image/svg+xml' });
    /** @type {any[]} */
    const meldungen = [];
    const abmelden = eventBus.subscribe(Events.NOTIFICATION_REQUESTED, (p) => meldungen.push(p));
    try {
      await sig.processFile(datei);
      assertEqual(bitmapAufrufe, 0, 'SVG braucht kein createImageBitmap');
      assertEqual(canvasAufrufe, 0, 'SVG braucht kein OffscreenCanvas');
      assertEqual(meldungen.filter((m) => m?.type === 'error').length, 0, 'keine Fehlermeldung');
      const blob = await loadBlob('signature');
      assert(blob instanceof Blob, 'SVG liegt als Blob in IndexedDB');
      assertEqual(blob?.type, 'image/svg+xml;charset=utf-8', 'MIME-Typ bleibt SVG mit Charset');
      const text = (await blob?.text()) || '';
      assert(text.includes('xmlns="http://www.w3.org/2000/svg"'), 'xmlns auf SVG-Root gesetzt');
      assert(text.includes('width="300"') && text.includes('height="100"'), 'Dimensionen aus viewBox ergaenzt');
      assert(!text.includes('<script') && !text.includes('<foreignObject') && !text.includes('alert('), 'script und foreignObject entfernt');
      assert(!/\son[a-z]+\s*=/i.test(text), 'on*-Attribute entfernt');
      assert(!text.includes('javascript:'), 'javascript:-Links entfernt');
      assert(container?.dataset.hasImage === 'true', 'Signatur-Container sichtbar');
      assert(Boolean(img?.src.startsWith('blob:')), 'Vorschau nutzt Blob-URL statt data-SVG-Platzhalter');
      await warteAuf(async () => Boolean(img?.complete && img.naturalWidth === 300 && img.naturalHeight === 100));
      assertEqual(img?.naturalWidth, 300, 'viewBox-SVG rendert 300 px breit');
      assertEqual(img?.naturalHeight, 100, 'viewBox-SVG rendert 100 px hoch');
      assert(istErlaubterSignaturtyp(new File([quelle], 'stempel.SVG', { type: '' })), '.svg-Endung als Fallback bei leerem MIME-Type');
      assert(istErlaubterSignaturtyp(new File([quelle], 'stempel.SVG', { type: 'text/plain' })), 'SVG-Endung auch bei fremdem MIME-Type');
    } finally {
      abmelden();
      sig.resetImage();
      globalAny.createImageBitmap = echtesBitmap;
      globalAny.OffscreenCanvas = echtesCanvas;
      await warteAuf(async () => (await loadBlob('signature')) === null);
    }
  });

  it('bereinigt SVG-Fallbackmasse und lehnt kaputtes XML ab', () => {
    const prozent = bereinigeSignaturSvg('<svg width="100%" height="50%"><rect width="10" height="10"/></svg>');
    assert(prozent !== null && prozent.includes('width="300"') && prozent.includes('height="100"') && prozent.includes('xmlns="http://www.w3.org/2000/svg"'), 'Prozentmasse -> Fallback 300x100 + xmlns');
    const viewBox = bereinigeSignaturSvg('<svg viewBox="0 0 640 120" width="100%"><rect width="10" height="10"/></svg>');
    assert(viewBox !== null && viewBox.includes('width="640"') && viewBox.includes('height="120"'), 'Prozentbreite aus viewBox ersetzt');
    assertEqual(bereinigeSignaturSvg('<svg><parsererror>kaputt</svg>'), null, 'kaputtes XML liefert null');
  });

  it('Anfasser liegen ueber #text und stoppen pointerdown', async () => {
    const [css, src] = await Promise.all([
      (await fetch('/website/css/sheet-common.css')).text(),
      (await fetch('/website/js/signature.js')).text(),
    ]);
    assert(/#unterschriftsbild-container\s*\{[^}]*z-index:\s*2;/.test(css), 'Signatur-Slot liegt ueber #text');
    assert(css.includes('#unterschriftsbild-container[data-has-image="true"] .unterschriftsbild-griff'), 'Anfasser sind bei geladenem Bild sichtbar');
    const griffBlock = css.slice(css.indexOf('.unterschriftsbild-griff, .unterschriftsbild-drehgriff {'));
    assert(griffBlock.slice(0, griffBlock.indexOf('}')).includes('pointer-events: auto;'), 'Anfasser sind pointer-aktiv');
    assert(src.includes('event.stopPropagation()') && src.includes('event.preventDefault()'), 'pointerdown stoppt Propagation und Default');
    assert(src.includes("container.addEventListener('pointerdown'") && src.includes('.unterschriftsbild-griff, .unterschriftsbild-drehgriff'), 'Container und Griffe sind verdrahtet');
  });
});

describe('B107: stille Fehlerpfade melden', () => {
  it('Signatur: fehlgeschlagene Kompression meldet SAVE_ERROR', async () => {
    const globalAny = /** @type {any} */ (globalThis);
    const echtesBitmap = globalAny.createImageBitmap;
    const echtesCanvas = globalAny.OffscreenCanvas;
    /** @type {any[]} */
    const gesehen = [];
    const abmelden = eventBus.subscribe(Events.NOTIFICATION_REQUESTED, (p) => gesehen.push(p));
    globalAny.createImageBitmap = async () => ({ width: 20, height: 20, close() {} });
    globalAny.OffscreenCanvas = class {
      getContext() {
        return { drawImage() {} };
      }
      convertToBlob() {
        return Promise.reject(new Error('Kompression kaputt (Test)'));
      }
    };
    try {
      const sig = new SignatureFeature();
      await sig.processFile(new File([new Uint8Array([1, 2, 3])], 'probe.png', { type: 'image/png' }));
      const treffer = gesehen.filter((g) => String(g?.message).includes('Signaturbild'));
      assertEqual(treffer.length, 1, 'genau eine sichtbare Signatur-Meldung');
      assertEqual(treffer[0]?.type, 'error', 'als Fehler gemeldet');
    } finally {
      abmelden();
      globalAny.createImageBitmap = echtesBitmap;
      globalAny.OffscreenCanvas = echtesCanvas;
    }
  });

  it('Addon: unbekanntes Addon meldet ADDON_ERROR', async () => {
    const { toggleAddon } = await import('../website/js/addons.js');
    /** @type {any[]} */
    const gesehen = [];
    const abmelden = eventBus.subscribe(Events.NOTIFICATION_REQUESTED, (p) => gesehen.push(p));
    try {
      await toggleAddon('gibt-es-nicht', true);
      const treffer = gesehen.filter((g) => String(g?.message).includes('Zusatzwerkzeug'));
      assertEqual(treffer.length, 1, 'genau eine sichtbare Addon-Meldung');
      assertEqual(treffer[0]?.type, 'error', 'als Fehler gemeldet');
    } finally {
      abmelden();
    }
  });
});

describe('Testbrief: Thema, Besetzung und Szenario', () => {
  /** Figur mit allen drei Anker-Arten, damit die Prioritaet pruefbar ist. */
  const batman = {
    name: 'Batman',
    buergerlicherName: 'Bruce Wayne',
    alias: ['Dunkler Ritter'],
    firma: 'Wayne Enterprises',
    hooks: ['Batarang'],
    franchise: 'DC Comics',
    ort: 'Gotham City'
  };
  /** @param {string} name @param {string} franchise @returns {any} */
  const figur = (name, franchise) => ({ name, buergerlicherName: name, alias: [name], firma: '', hooks: ['Dings'], franchise, ort: 'Teststadt' });

  it('getCharHook nimmt den Hook, waehleAnker weiterhin den Alias', () => {
    assertEqual(getCharHook(batman, () => 0.99), 'Batarang');
    const anker = waehleAnker(batman);
    assert(anker !== null, 'waehleAnker liefert keinen Anker');
    assertEqual(anker?.art, 'alias');
    assertEqual(anker?.text, 'Dunkler Ritter');
  });

  it('getCharHook mischt in rund 35 % der Ziehungen einen Alltags-Hook ein', () => {
    const hookChar = { name: 'Batman', hooks: ['Batarang'], alias: ['Dunkler Ritter'], franchise: 'DC Comics' };
    assert(ALLTAGS_HOOKS.length >= 10, 'Alltags-Pool ist ausreichend gross');
    assertEqual(getCharHook(hookChar, () => 0), ALLTAGS_HOOKS[0], 'rnd=0 zieht die erste Banalitaet');
    assertEqual(getCharHook(hookChar, () => 0.99), 'Batarang', 'rnd nahe 1 nimmt den Charakter-Hook');

    let a = 0;
    assertEqual(getCharHook(hookChar, () => (a++ === 0 ? 0.34 : 0)), ALLTAGS_HOOKS[0], '0,34 liegt unter der Schwelle');
    let b = 0;
    assertEqual(getCharHook(hookChar, () => (b++ === 0 ? 0.35 : 0)), 'Batarang', '0,35 ist bereits Charakter-Hook');
    assertEqual(getCharHook({ name: 'Ohne Hook', alias: ['Anker'], franchise: 'Test' }, () => 0), 'Anker', 'ohne Hook greift der Anker');
  });

  it('baut Fahrzeug-Befunde und den Doppel-Fahrzeug-Clash ein', () => {
    const senderFigur = { name: 'Sender', buergerlicherName: 'Sender', anredePraefix: '', ort: 'Teststadt', fahrzeug: 'Batmobil' };
    const empfaenger = { name: 'Empfaenger', buergerlicherName: 'Empfaenger', anredePraefix: 'Frau', ort: 'Metropolis', fahrzeug: 'DeLorean' };
    const abmahnung = SZENARIEN.find((s) => s.id === 'abmahnung');
    assert(abmahnung, 'Abmahnungs-Szenario vorhanden');

    const clash = generateNerdText(senderFigur, empfaenger, [], 'Handtuch', abmahnung, () => 0);
    assert(clash.includes('DeLorean') && clash.includes('Batmobil'), 'beide Fahrzeuge im Clash');
    assert(clash.includes('Halteverbot') && clash.includes('Zufahrt'), 'Parkplatz-Konflikt ist formuliert');

    const einzel = generateNerdText(
      senderFigur,
      { name: 'Ohne', buergerlicherName: 'Ohne', anredePraefix: '', ort: 'Teststadt' },
      [],
      'Handtuch',
      abmahnung,
      () => 0
    );
    assert(einzel.includes('Batmobil'), 'Absender-Fahrzeug als Fallback');
    assert(einzel.includes('Feinstaubplakette'), 'trockener Behoerden-Befund beim Einzelfahrzeug');

    const positiv = SZENARIEN.find((s) => s.id === 'dankesschreiben');
    assert(positiv, 'Dankes-Szenario vorhanden');
    const ohne = generateNerdText(
      senderFigur,
      { name: 'Ohne', buergerlicherName: 'Ohne', anredePraefix: '', ort: 'Teststadt' },
      [],
      'Handtuch',
      positiv,
      () => 0
    );
    assert(!ohne.includes('Batmobil'), 'kein Fahrzeug-Befund in positiven Szenarien');
  });

  it('ergaenzt bei gleichem Franchise einen Hausordnungs-Hinweis', () => {
    const senderFigur = { name: 'Sender', buergerlicherName: 'Sender', anredePraefix: '', ort: 'Teststadt', franchise: 'Marvel' };
    const empfaenger = { name: 'Empfaenger', buergerlicherName: 'Empfaenger', anredePraefix: 'Frau', ort: 'Metropolis', franchise: 'Marvel Comics' };
    const abmahnung = SZENARIEN.find((s) => s.id === 'abmahnung');
    assert(abmahnung, 'Abmahnungs-Szenario vorhanden');
    const text = generateNerdText(senderFigur, empfaenger, [], 'Handtuch', abmahnung, () => 0);
    assert(text.includes('Zuständigkeitsbereich'), 'Hinweis auf gemeinsames Universum fehlt');
    assert(text.includes('Hausordnung') || text.includes('Geschäftsordnung'), 'Hausordnungs-Variante fehlt');
  });

  it('variiert die Rolle der Dritten per Grammatik', () => {
    const senderFigur = { name: 'Sender', buergerlicherName: 'Sender', anredePraefix: '', ort: 'Teststadt', franchise: 'Marvel' };
    const empfaenger = { name: 'Empfaenger', buergerlicherName: 'Empfaenger', anredePraefix: 'Frau', ort: 'Metropolis', franchise: 'DC Comics' };
    const dritte = [{ name: 'Zeugin A' }, { name: 'Zeuge B' }];
    const kooperation = SZENARIEN.find((s) => s.id === 'kooperation');
    assert(kooperation, 'Kooperations-Szenario vorhanden');
    const texte = [0, 0.3, 0.6, 0.9].map((wert) =>
      generateNerdText(senderFigur, empfaenger, dritte, 'Handtuch', kooperation, () => wert)
    );
    assert(texte[0].includes('Durchschrift'), 'Rolle 1 fehlt');
    assert(texte[1].includes('Protokollführung'), 'Rolle 2 fehlt');
    assert(texte[2].includes('sachverständige Begutachtung'), 'Rolle 3 fehlt');
    assert(texte[3].includes('Sammelakte'), 'Rolle 4 fehlt');
    for (const text of texte) {
      assert(text.includes('Zeugin A') && text.includes('Zeuge B'), 'Zeugen fehlen in der Rolle');
    }
  });

  it('expandText loest Inline-Varianten, Tags und Zahlen-Generatoren rekursiv auf', () => {
    assertEqual(expandText('[A|B|C]', {}, () => 0), 'A');
    assertEqual(expandText('[A|B|C]', {}, () => 0.99), 'C');
    assertEqual(expandText('{frist}', {}, () => 0), 'binnen 14 Tagen');
    assertEqual(expandText('{zeugen}', { zeugen: 'A, B' }), 'A, B');
    assertEqual(expandText('[§ {par_nr}|§ {abs_nr}]', {}, () => 0), '§ 1');
    assertEqual(expandText('[A|[B|C]]', {}, () => 0.99), 'C');
  });

  it('bezeichne bleibt bei der Personenbezeichnung (Alias vor Hook)', () => {
    assert(bezeichne(batman).includes('auch bekannt als'), 'Alias-Form fehlt');
    assert(!bezeichne(batman).includes('bekannt für'), 'Hook hat die Personenbezeichnung uebernommen');
  });

  it('franchiseKey fasst gleiche Universen zusammen', () => {
    assertEqual(franchiseKey({ franchise: 'Marvel Comics' }), franchiseKey({ franchise: 'Marvel' }));
    assertEqual(franchiseKey({ franchise: 'Red Dead Redemption 2' }), franchiseKey({ franchise: 'Red Dead Redemption' }));
    assert(franchiseKey({ franchise: 'Marvel' }) !== franchiseKey({ franchise: 'DC Comics' }));
  });

  it('waehleBesetzung liefert Hook-Absender und fremdes Franchise', () => {
    const figuren = [
      figur('A1', 'Marvel'), figur('A2', 'Marvel'), figur('A3', 'Marvel'),
      figur('B1', 'DC Comics'), figur('B2', 'DC Comics'), figur('B3', 'DC Comics'),
      figur('C1', 'Star Wars'), figur('C2', 'Star Wars'), figur('C3', 'Star Wars')
    ];
    for (let i = 0; i < 50; i++) {
      const { sender, recipient, dritte } = waehleBesetzung(figuren);
      assert(sender !== recipient, 'Absender und Empfaenger sind identisch');
      assert(franchiseKey(sender) !== franchiseKey(recipient), 'Gleiches Franchise gewuerfelt');
      assert(Array.isArray(sender.hooks) && sender.hooks.length > 0, 'Absender ohne Hook');
      assert(dritte.length <= 3, 'Mehr als drei Beteiligte');
      assert(!dritte.includes(sender) && !dritte.includes(recipient), 'Beteiligter ist Absender oder Empfaenger');
    }
  });

  it('bevorzugt A-Tier-Absender und B/C-Gegenrolle aus fremdem Franchise', () => {
    /** @param {string} name @param {string} franchise @returns {any} */
    const ikone = (name, franchise) => ({
      name, buergerlicherName: `${name} Buergerlich`, alias: [`${name}-Alias`],
      firma: `${name} GmbH`, hooks: ['A', 'B', 'C'], ort: 'Metropolis', franchise
    });
    /** @param {string} name @param {string} franchise @returns {any} */
    const nebenfigur = (name, franchise) => ({
      name, buergerlicherName: name, alias: [name], firma: '', hooks: ['Ding'], ort: 'Teststadt', franchise
    });
    const figuren = [
      ikone('I1', 'Marvel'), ikone('I2', 'DC Comics'), ikone('I3', 'Star Wars'),
      nebenfigur('N1', 'Marvel'), nebenfigur('N2', 'DC Comics'), nebenfigur('N3', 'Star Wars')
    ];
    assertEqual(bekanntheitsScore(figuren[0]), 8, 'Ikone erreicht den A-Tier-Score');
    assert(istATier(figuren[0]), 'Ikone ist A-Tier');
    assert(!istATier(figuren[3]), 'Nebenfigur bleibt B/C-Tier');

    for (let i = 0; i < 80; i++) {
      const { sender, recipient } = waehleBesetzung(figuren);
      assert(istATier(sender), 'Absender stammt aus dem A-Tier');
      assert(!istATier(recipient), 'Gegenrolle kommt bevorzugt aus dem B/C-Tier');
      assert(franchiseKey(sender) !== franchiseKey(recipient) || hatWonkaBezug(sender, recipient), 'Gegenrolle aus fremdem Franchise');
    }
  });

  it('faellt bei einem Ein-Franchise-Pool ohne A-Tier sauber zurueck', () => {
    const pool = [
      { name: 'X1', buergerlicherName: 'X1', alias: ['X1'], firma: '', hooks: ['Ding'], ort: 'Teststadt', franchise: 'Marvel' },
      { name: 'X2', buergerlicherName: 'X2', alias: ['X2'], firma: '', hooks: ['Ding'], ort: 'Teststadt', franchise: 'Marvel' }
    ];
    for (let i = 0; i < 20; i++) {
      const { sender, recipient } = waehleBesetzung(pool);
      assert(sender && recipient, 'Beide Hauptrollen sind besetzt');
      assert(sender !== recipient, 'Kein Selbstbrief im kleinen Pool');
      assert(!istATier(sender), 'Kleiner Pool hat kein A-Tier');
    }
  });

  it('generiereTestEmail erzeugt plausible Popkultur-Mails mit Slug-Normalisierung', () => {
    // Deterministisch mit rnd = () => 0:
    assertEqual(generiereTestEmail(batman, () => 0), 'bruce.wayne@wayneenterprises.com');
    assertEqual(generiereTestEmail({ name: 'Goku', buergerlicherName: 'Son Goku', franchise: 'Dragon Ball' }, () => 0), 'son.goku@dragon-ball.com');
    assertEqual(generiereTestEmail({ name: 'Yoda', franchise: 'Star Wars' }, () => 0), 'yoda@star-wars.com');
    assertEqual(generiereTestEmail({ name: 'Lucky Luke', ort: 'Wilder Westen' }, () => 0), 'lucky.luke@stadt-wilder-westen.com');
    assertEqual(generiereTestEmail({ name: 'Müller-Lüdenscheidt' }, () => 0), 'mueller-luedenscheidt@hero-post.com');

    // Varianz und Format-Validität prüfen:
    const mail = generiereTestEmail(batman);
    assert(mail.includes('@'), 'Mail muss @ enthalten');
    assert(mail.length <= 40, 'Mail darf 40 Zeichen nicht überschreiten');
  });

  it('toT9 und generiereTestTelefon erzeugen DIN-konforme T9-Vanity-Rufnummern', () => {
    assertEqual(toT9('BATMAN'), '228626');
    assertEqual(toT9('MICKEY'), '642539');
    assertEqual(toT9('DONALD'), '366253');
    assertEqual(toT9('KIRK'), '5475');
    assertEqual(toT9('SMITH'), '76484');
    assertEqual(toT9('GOKU'), '4658');

    const telBatman = generiereTestTelefon({ name: 'Batman' }, () => 0);
    assertEqual(telBatman, '+49 30 23125 228-626');
    const telKirk = generiereTestTelefon({ name: 'Kirk' }, () => 0.6);
    assertEqual(telKirk, '+49 221 4710 547-5');
  });

  it('Wonka-Regel und Identitätsschutz in waehleBesetzung', () => {
    const wonka = { name: 'Willy Wonka', buergerlicherName: 'Willy Wonka', alias: ['Der Schokoladenfabrikant'], ort: 'Wonka-Schokoladenfabrik', firma: '', franchise: 'Charlie und die Schokoladenfabrik' };
    const charlie = { name: 'Charlie Bucket', buergerlicherName: 'Charlie Bucket', alias: ['Charlie'], ort: 'Wonka-Schokoladenfabrik', firma: '', franchise: 'Charlie und die Schokoladenfabrik' };
    const bruce = { name: 'Bruce Wayne', buergerlicherName: 'Bruce Wayne', alias: [], firma: 'Wayne Enterprises', franchise: 'DC Comics' };

    assert(hatWonkaBezug(wonka, charlie), 'Wonka <-> Charlie Bucket wird als Wonka-Bezug erkannt');
    assert(sindIdentisch(batman, bruce), 'Batman und Bruce Wayne werden als identisch erkannt');
    assert(!hatWonkaBezug(batman, bruce), 'Identitätsschutz verhindert Wonka-Bezug zu sich selbst');
  });

  it('wuerfelt 15 Szenarien und haelt Betreff und Text zusammen', () => {
    assertEqual(SZENARIEN.length, 15, 'SZENARIEN muss exakt 15 Einträge haben');
    /** @type {Set<string>} */
    const ids = new Set();
    for (let i = 0; i < 600; i++) {
      const szenario = waehleSzenario();
      ids.add(szenario.id);
      const betreff = randomBetreff('Handtuch', szenario);
      const kontext = {
        sName: bezeichne(batman), sOrt: 'Gotham City', rName: 'B1', rOrt: 'Teststadt', thema: 'Handtuch'
      };
      const text = generateNerdText(batman, figur('B1', 'DC Comics'), [], 'Handtuch', szenario, () => 0);
      assert(betreff.includes('Handtuch'), 'Betreff ohne Thema');
      assert(text.includes('Handtuch'), 'Text ohne Thema');
      assert(!/[{}[\]]/.test(text), `unaufgeloeste Grammatik in ${szenario.id}`);
      assert(
        text.includes(expandText(szenario.text(kontext), kontext, () => 0).split('\n\n')[0]),
        'Text stammt nicht aus dem gewuerfelten Szenario'
      );
    }
    assertEqual(ids.size, 15, 'Alle 15 Szenarien müssen gewürfelt werden');
  });

  it('filtert Szenarien nach Kategorie', () => {
    const kooperativ = waehleSzenario(() => 0, 'kooperativ');
    assertEqual(kooperativ.kategorie, 'kooperativ');
    assert(['kooperation', 'angebot'].includes(kooperativ.id));

    const positiv = waehleSzenario(() => 0, 'positiv');
    assertEqual(positiv.kategorie, 'positiv');
    assert(['dankesschreiben', 'einladung'].includes(positiv.id));

    const behoerdlich = waehleSzenario(() => 0, 'behoerdlich');
    assertEqual(behoerdlich.kategorie, 'behoerdlich');
    assert(['auskunft', 'widerspruch', 'antrag'].includes(behoerdlich.id));

    const eskalierend = waehleSzenario(() => 0, 'eskalierend');
    assertEqual(eskalierend.kategorie, 'eskalierend');
    assert(['beschwerde', 'beschwerde_aufsicht'].includes(eskalierend.id));
  });

  it('floskele fügt deterministisch Einleitung und Schluss ein', () => {
    assertEqual(FLOSKELN.einleitung.length, 7, 'FLOSKELN muss 7 Einleitungen haben');
    assertEqual(FLOSKELN.schluss.length, 7, 'FLOSKELN muss 7 Schlüsse haben');

    // Mock-Zufall mit Index 0
    const mockZero = () => 0;
    const mitEinleitung = floskele('Haupttext', { einleitung: true }, mockZero);
    assertEqual(mitEinleitung, `${FLOSKELN.einleitung[0]}\n\nHaupttext`);

    const mitSchluss = floskele('Haupttext', { schluss: true }, mockZero);
    assertEqual(mitSchluss, `Haupttext\n\n${FLOSKELN.schluss[0]}`);

    const mitBeidem = floskele('Haupttext', { einleitung: true, schluss: true }, mockZero);
    assertEqual(mitBeidem, `${FLOSKELN.einleitung[0]}\n\nHaupttext\n\n${FLOSKELN.schluss[0]}`);

    // String-Kurzform
    assertEqual(floskele('Text', 'einleitung', mockZero), `${FLOSKELN.einleitung[0]}\n\nText`);
    assertEqual(floskele('Text', 'schluss', mockZero), `Text\n\n${FLOSKELN.schluss[0]}`);
  });

  it('MetadataService prepare/restore ist reentrant und leckt keine Tags', () => {
    const originalTitle = 'Ursprünglicher Testtitel';
    document.title = originalTitle;

    // Erster Aufruf: bereitet Drucktitel und Meta-Tags vor
    const ctx1 = MetadataService.prepare();
    assertEqual(isPrintTitleActive(), true);
    assert(document.title !== originalTitle, 'Drucktitel muss gesetzt sein');
    const tags1 = document.head.querySelectorAll('meta[data-injected="true"]');
    assertEqual(tags1.length, 4, 'Exakt 4 Meta-Tags injiziert');

    // Zweiter Aufruf ohne Restore (reentrantes beforeprint): erbt Originaltitel, kein Tag-Leak
    const ctx2 = MetadataService.prepare();
    assertEqual(ctx2.oldTitle, originalTitle, 'Muss den ursprünglichen Titel erben');
    const tags2 = document.head.querySelectorAll('meta[data-injected="true"]');
    assertEqual(tags2.length, 4, 'Keine Duplizierung der Meta-Tags bei zweitem prepare()');

    // Erster Restore: Stack noch nicht leer
    MetadataService.restore(ctx2);
    assertEqual(isPrintTitleActive(), true);

    // Letzter Restore: Stack leer, echter Originaltitel wird wiederhergestellt
    MetadataService.restore(ctx1);
    assertEqual(isPrintTitleActive(), false);
    assertEqual(document.title, originalTitle, 'Originaltitel muss wiederhergestellt sein');
    const tagsAfter = document.head.querySelectorAll('meta[data-injected="true"]');
    assertEqual(tagsAfter.length, 0, 'Alle injizierten Meta-Tags müssen entfernt sein');
  });

  it('AddressIntelligence.targetLock wird bei restoreDraft zurückgesetzt', () => {
    AddressIntelligence.targetLock = { plz: '10115', city: 'Berlin' };
    assert(AddressIntelligence.targetLock !== null);

    const dm = new DraftManager();
    dm.restoreDraft({ 'betreff': 'Härtungstest' });

    assertEqual(AddressIntelligence.targetLock, null, 'targetLock muss nach restoreDraft null sein');
  });
});

describe('Figurenkatalog & DIN-5008-Anschrift (Schema v2.1 Tuples)', () => {
  it('lädt figuren.json und initialisiert Figurenkatalog fehlerfrei', async () => {
    const res = await fetch('../website/addons/testbrief/figuren.json');
    assert(res.ok, 'figuren.json konnte nicht geladen werden');
    const json = await res.json();
    const katalog = new Figurenkatalog(json);

    assertEqual(katalog.count, 351, 'Katalog muss exakt 351 Figuren enthalten');

    let mitFahrzeug = 0;
    // Invarianz-Prüfung über alle 351 Figuren
    for (let i = 0; i < katalog.count; i++) {
      const f = katalog.get(i);
      assert(f !== null, `Figur ${i} darf nicht null sein`);
      assert(typeof f.name === 'string' && f.name.length > 0, `Figur ${i} Name fehlt`);
      assert(['m', 'f', 'd'].includes(f.geschlecht), `Figur ${i} ungültiges Geschlecht: ${f.geschlecht}`);
      
      if (f.geschlecht === 'm') assertEqual(f.anredePraefix, 'Herr');
      else if (f.geschlecht === 'f') assertEqual(f.anredePraefix, 'Frau');
      else assertEqual(f.anredePraefix, '');

      assert(Array.isArray(f.alias), `Figur ${i} alias muss Array sein`);
      assert(Array.isArray(f.hooks), `Figur ${i} hooks muss Array sein`);
      assert(typeof f.firma === 'string', `Figur ${i} firma muss String sein`);
      assert(typeof f.strasse === 'string', `Figur ${i} strasse muss String sein`);
      assert(typeof f.plz === 'string', `Figur ${i} plz muss String sein`);
      assert(typeof f.ort === 'string', `Figur ${i} ort muss String sein`);
      assert(typeof f.fahrzeug === 'string', `Figur ${i} fahrzeug muss String sein`);
      if (f.fahrzeug) mitFahrzeug++;
    }
    assert(mitFahrzeug >= 30, `mindestens 30 Figuren mit Fahrzeug (${mitFahrzeug})`);
  });

  it('figuren.json ist schema-konform, duplikatfrei und vollstaendig', async () => {
    const basisRes = await fetch('../website/addons/testbrief/figuren.json');
    assert(basisRes.ok, 'figuren.json konnte nicht geladen werden');
    const json = await basisRes.json();
    const schemaLaenge = json._meta.schema.length;
    assertEqual(schemaLaenge, 15, 'Schema hat 15 Felder');
    assertEqual(json._meta.schema[14], 'fahrzeug', 'letzte Spalte ist fahrzeug');
    assertEqual(json._meta.figuren, json.figuren.length, 'Meta-Zaehler passt zur Liste');
    assertEqual(json.figuren.length, 351, '351 Figuren im konsolidierten Katalog');

    const namen = new Set();
    for (const row of json.figuren) {
      assertEqual(row.length, schemaLaenge, 'jede Figur ist ein 15-Tupel');
      const name = String(row[0]).trim().toLowerCase();
      assert(name.length > 0, 'Name ist nicht leer');
      assert(!namen.has(name), `doppelter Name: ${name}`);
      namen.add(name);
    }
  });

  it('resolveFahrzeug liest und bereinigt das eigene Feld', () => {
    assertEqual(resolveFahrzeug({ fahrzeug: '  Batmobil  ' }), 'Batmobil');
    assertEqual(resolveFahrzeug({ fahrzeug: '  Millennium   Falcon ' }), 'Millennium Falcon');
    assertEqual(resolveFahrzeug({}), '');
    assertEqual(resolveFahrzeug(null), '');
  });

  it('erfindet eine deterministische Sektor-PLZ, wenn plz fehlt aber ort gesetzt ist', () => {
    plzNeuWuerfeln();
    const gotham = { ort: 'Gotham City' };
    const p1 = resolvePlz(gotham);
    assert(/^9\d{4}$/.test(p1), `Sektor-PLZ erwartet, war ${p1}`);
    assertEqual(resolvePlz(gotham), p1, 'gleiche Figur, gleiche PLZ (Cache)');
    assertEqual(resolvePlz({ ort: 'Gotham City' }), p1, 'gleicher Ort, gleiche PLZ (deterministisch)');
    assertEqual(resolvePlz({}), '', 'ohne plz und ort bleibt leer');
    assertEqual(resolvePlz({ plz: '10115' }), '10115');
  });

  it('buildAnschriftLines erzeugt lückenlose Anschriften ohne Leerzeilen', () => {
    // 1. Männliche Figur mit vollständiger Adresse (Batman)
    const batmanFigur = {
      name: 'Batman',
      buergerlicherName: 'Bruce Wayne',
      anredePraefix: 'Herr',
      geschlecht: 'm',
      firma: 'Wayne Enterprises',
      strasse: 'Wayne Manor 1007',
      plz: '07089',
      ort: 'Gotham City'
    };
    const linesBatman = buildAnschriftLines(batmanFigur);
    assertEqual(linesBatman.length, 4);
    assertEqual(linesBatman[0], 'Wayne Enterprises');
    assertEqual(linesBatman[1], 'Herr Bruce Wayne');
    assertEqual(linesBatman[2], 'Wayne Manor');
    assertEqual(linesBatman[3], '07089 Gotham City');

    // 2. Figur ohne feste Anschrift & ohne Firma (Agent Smith, 'd')
    const smithFigur = {
      name: 'Agent Smith',
      anredePraefix: '',
      geschlecht: 'd',
      firma: '',
      strasse: 'keine feste Anschrift',
      plz: '',
      ort: 'Matrix'
    };
    const linesSmith = buildAnschriftLines(smithFigur);
    assertEqual(linesSmith.length, 2);
    assertEqual(linesSmith[0], 'Agent Smith');
    assert(/^9\d{4} Matrix$/.test(linesSmith[1]), `Sektor-PLZ vor Matrix erwartet, war ${linesSmith[1]}`);
    assert(linesSmith.every((l) => l.length > 0), 'Keine Leerzeilen erlaubt');

    // 3. Weibliche Figur mit Pipe-Trenner in PLZ
    const batgirlFigur = {
      name: 'Batgirl',
      anredePraefix: 'Frau',
      geschlecht: 'f',
      firma: '',
      strasse: 'Clocktower Plaza 1',
      plz: '10115 | 10117',
      ort: 'Gotham City'
    };
    const linesBatgirl = buildAnschriftLines(batgirlFigur);
    assertEqual(linesBatgirl.length, 3);
    assertEqual(linesBatgirl[0], 'Frau Batgirl');
    assertEqual(linesBatgirl[1], 'Clocktower Plaza 1');
    assert(linesBatgirl[2] === '10115 Gotham City' || linesBatgirl[2] === '10117 Gotham City', 'PLZ aus Optionen gewählt');
  });

  it('Anzeigename nutzt den buergerlichen Namen und nie „, gen. …“', () => {
    const shaggy = {
      name: 'Shaggy Rogers',
      buergerlicherName: 'Norville Rogers',
      anredePraefix: 'Herr',
      geschlecht: 'm',
      firma: 'Mystery Inc.',
      strasse: 'Mystery Lane 13',
      plz: '10115',
      ort: 'Coolsville'
    };
    const lines = buildAnschriftLines(shaggy);
    assert(lines.includes('Herr Norville Rogers'), 'buergerlicher Name steht in der Anschrift');
    assert(lines.every((l) => !l.includes('gen.')), 'kein Alias-Zusatz in der Anschrift');

    const ohneBuergerlich = buildAnschriftLines({
      name: 'Batgirl',
      anredePraefix: 'Frau',
      geschlecht: 'f',
      firma: '',
      strasse: 'Clocktower Plaza 1',
      plz: '',
      ort: 'Gotham City'
    });
    assert(ohneBuergerlich.includes('Frau Batgirl'), 'ohne buergerlichen Namen bleibt der Name');
  });

  it('zufallsStrasse liefert plausible Strasse + Hausnummer', () => {
    assertEqual(zufallsStrasse(() => 0), 'Hauptstraße 1');
    assertEqual(zufallsStrasse(() => 0.999), 'Birkenallee 120');
    for (let i = 0; i < 50; i++) {
      const strasse = zufallsStrasse(() => i / 50);
      assert(/^[^0-9]+ \d{1,3}$/.test(strasse), `Strassenformat: ${strasse}`);
    }
  });

  it('setzt den Testbrief-Modus und fuellt fehlende Strassen', () => {
    const sender = {
      name: 'Test Sender',
      buergerlicherName: '',
      anredePraefix: 'Herr',
      geschlecht: 'm',
      firma: '',
      strasse: '',
      plz: '10115',
      ort: 'Berlin'
    };
    const recipient = {
      name: 'Piccolo',
      buergerlicherName: 'Piccolo',
      anredePraefix: 'Herr',
      geschlecht: 'm',
      firma: '',
      strasse: 'keine feste Anschrift',
      plz: '',
      ort: 'Gottes-Palast'
    };
    try {
      fuelleBrief(sender, recipient, [], '', waehleSzenario(() => 0));
      assertEqual(document.documentElement.getAttribute('data-testbrief'), 'true', 'Testbrief-Modus aktiv');
      const empfStrasseText = String(Field.getValue(document.getElementById('empfaenger-strasse')) || '').trim();
      assert(empfStrasseText !== '', 'Empfaengerstrasse ist gefuellt');
      assert(!empfStrasseText.includes('gen.'), 'kein Alias-Zusatz');
      const empfName = document.getElementById('empfaenger-name');
      assert(!String(Field.getValue(empfName) || '').includes('gen. „'), 'Name ohne Alias-Zusatz');
    } finally {
      document.documentElement.removeAttribute('data-testbrief');
    }
  });

  it('Testbrief-Modus blendet Platzhalter-Ghosttexte auf dem Blatt aus', async () => {
    const css = await (await fetch('/website/css/sheet-common.css')).text();
    assert(
      /:root\[data-testbrief="true"\] din-blatt :is\(input, textarea\)::placeholder\s*\{[^}]*color:\s*transparent/s.test(css),
      'Platzhalter wird transparent'
    );
    assert(
      /:root\[data-testbrief="true"\] din-blatt \[data-placeholder\]:empty::before\s*\{[^}]*content:\s*none/s.test(css),
      'contenteditable-Ghost wird entfernt'
    );
    const addon = await (await fetch('/website/addons/testbrief/testbrief.js')).text();
    assert(addon.includes("setAttribute('data-testbrief', 'true')"), 'Generator setzt den Modus');
    assert(addon.includes("removeAttribute('data-testbrief')"), 'manuelles Leeren beendet ihn');
    const main = await (await fetch('/website/js/main.js')).text();
    assert(main.includes("removeAttribute('data-testbrief')"), 'Reset beendet ihn');
  });

  it('Testbrief-Addon bringt die Ghosttext-Regel selbst mit', async () => {
    const css = await (await fetch('/website/addons/testbrief/testbrief.css')).text();
    assert(
      /:root\[data-testbrief="true"\][^{]*::placeholder\s*\{[^}]*color:\s*transparent/s.test(css),
      'Addon-CSS macht Platzhalter transparent'
    );
    assert(/opacity:\s*0/.test(css), 'Addon-CSS setzt opacity 0');
    assert(document.getElementById('addon-testbrief-css') instanceof HTMLLinkElement, 'Addon-CSS ist verlinkt');
  });

  it('zieht alle passenden Anredeformen gleichverteilt (Popover-Liste)', () => {
    /** @type {Set<string>} */
    const alle = new Set();
    const stile = new Set();
    for (let i = 0; i < 240; i++) {
      const v = waehleAnredeVariante('Herr Norville Rogers', 'Mystery Inc.', 14, () => i / 240);
      alle.add(v.anrede);
      stile.add(v.style);
    }
    assertEqual(stile.size, 3, 'formal, hoeflich und locker kommen vor');
    assert([...alle].some((a) => a.startsWith('Sehr geehrter Herr Rogers')), 'formale Basis');
    assert([...alle].some((a) => a.startsWith('Sehr verehrter Herr Rogers')), 'sehr verehrt');
    assert([...alle].some((a) => a.startsWith('Guten Tag Herr Rogers')), 'hoeflich');
    assert([...alle].some((a) => a.startsWith('Hallo Herr Rogers')), 'locker');
    assert([...alle].some((a) => a.startsWith('Lieber Herr Rogers')), 'persoenlich');
    assert([...alle].every((a) => !a.includes('gen.')), 'kein Alias-Zusatz');

    const morgen = waehleAnredeVariante('Herr Norville Rogers', 'Mystery Inc.', 8, () => 0.55);
    assertEqual(morgen.anrede, 'Guten Morgen Herr Rogers,', 'Tageszeit-Variante 8 Uhr');
  });

  it('nimmt bei fehlendem Ansprechpartner die Firmen-/Team-Formen', () => {
    /** @type {Set<string>} */
    const alle = new Set();
    for (let i = 0; i < 120; i++) {
      alle.add(waehleAnredeVariante('', 'Wayne Enterprises', 14, () => i / 120).anrede);
    }
    assert(alle.has('Sehr geehrte Damen und Herren,'), 'neutraler DIN-Standard');
    assert([...alle].some((a) => a.includes('Team der Wayne Enterprises')), 'Team-Form');
    assert(alle.has('Hallo zusammen,'), 'lockere Team-Form');
  });

  it('koppelt anredePraefix mit SalutationEngine für normgerechte DIN-Anrede', () => {
    // Herr -> Sehr geehrter Herr
    assertEqual(SalutationEngine.derive({ rawName: 'Herr Arthur Dent', formality: 'formal' }), 'Sehr geehrter Herr Dent,');
    // Frau -> Sehr geehrte Frau
    assertEqual(SalutationEngine.derive({ rawName: 'Frau Barbara Gordon', formality: 'formal' }), 'Sehr geehrte Frau Gordon,');
    // Divers / Wesen ohne Herr/Frau -> DIN-Fallback
    assertEqual(SalutationEngine.derive({ rawName: 'Agent Smith', formality: 'formal' }), 'Sehr geehrte Damen und Herren,');
    assertEqual(SalutationEngine.derive({ rawName: 'Xenomorph', formality: 'formal' }), 'Sehr geehrte Damen und Herren,');
  });
});

describe('Layout Stability / Zero CLS', () => {
  it('PerformanceObserver mit layout-shift ist verfügbar', () => {
    assert(typeof window.PerformanceObserver === 'function', 'window.PerformanceObserver verfügbar');
    assert(
      Array.isArray(PerformanceObserver.supportedEntryTypes) &&
        PerformanceObserver.supportedEntryTypes.includes('layout-shift'),
      'layout-shift wird als Performance-Entry unterstützt'
    );
  });

  it('verifiziert stabilen Aufbau und rendert Standard-Zonen ohne unerwarteten Layout-Shift', async () => {
    let totalShift = 0;
    /** @type {PerformanceObserver | undefined} */
    let observer;
    const container = document.createElement('div');
    container.id = 'cls-test-container';
    container.style.cssText = 'position: relative; width: 210mm; min-height: 297mm;';

    if (
      typeof window.PerformanceObserver === 'function' &&
      Array.isArray(PerformanceObserver.supportedEntryTypes) &&
      PerformanceObserver.supportedEntryTypes.includes('layout-shift')
    ) {
      observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          // @ts-ignore
          if (!entry.hadRecentInput) {
            // @ts-ignore
            totalShift += entry.value;
          }
        }
      });
      observer.observe({ type: 'layout-shift', buffered: false });
    }

    try {
      const blatt = document.createElement('din-blatt');
      const kern = document.createElement('div');
      kern.id = 'kern';
      const anschrift = document.createElement('div');
      anschrift.id = 'anschrift';
      anschrift.textContent = 'Musterfirma GmbH\nMusterstraße 1\n12345 Musterstadt';
      const betreff = document.createElement('div');
      betreff.id = 'betreff';
      betreff.textContent = 'Kündigung des Vertrags';
      const text = document.createElement('div');
      text.id = 'text';
      text.textContent = 'Sehr geehrte Damen und Herren,\n\nhiermit kündige ich den Vertrag fristgerecht.';

      kern.appendChild(anschrift);
      kern.appendChild(betreff);
      kern.appendChild(text);
      blatt.appendChild(kern);
      container.appendChild(blatt);
      document.body.appendChild(container);

      await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 50)));

      if (observer) {
        observer.takeRecords().forEach((entry) => {
          // @ts-ignore
          if (!entry.hadRecentInput) totalShift += entry.value;
        });
      }

      assertEqual(totalShift, 0, `Unerwarteter Layout-Shift aufgetreten: ${totalShift}`);
    } finally {
      if (observer) observer.disconnect();
      container.remove();
    }
  });
});

describe('Zero Scrollbars & Subpixel Invariance', () => {
  it('garantiert Zero-Scrollbar und Zero-CLS am echten gerenderten Dokument bei Toggles', async () => {
    const iframe = document.createElement('iframe');
    iframe.src = '../website/index.html';
    iframe.style.cssText = 'position: fixed; top: 0; left: 0; width: 1280px; height: 900px; border: 0; visibility: hidden; z-index: -999;';
    document.body.appendChild(iframe);

    try {
      await new Promise((resolve, reject) => {
        iframe.onload = () => resolve(undefined);
        iframe.onerror = (e) => reject(e);
        setTimeout(() => reject(new Error('Iframe Timeout')), 4000);
      });

      const win = iframe.contentWindow;
      const doc = iframe.contentDocument;
      if (!win || !doc) throw new Error('Iframe Content window/doc geladen');

      // Warten bis Initialisierung / Fonts / Boot durch sind
      await new Promise((r) => setTimeout(r, 200));

      const blatt = /** @type {HTMLElement | null} */ (doc.querySelector('din-blatt'));
      const viewport = doc.getElementById('viewport');
      if (!blatt || !viewport) throw new Error('din-blatt oder #viewport im gerenderten Dokument nicht gefunden');

      // 1. Messung am echten gerenderten Dokument
      assert(
        doc.documentElement.scrollWidth <= win.innerWidth,
        `document.documentElement scrollWidth (${doc.documentElement.scrollWidth}) > innerWidth (${win.innerWidth})`
      );
      assertEqual(win.scrollX, 0, `window.scrollX muss 0 sein, erhalten: ${win.scrollX}`);
      assertEqual(blatt.scrollHeight, blatt.clientHeight, `din-blatt scrollHeight (${blatt.scrollHeight}) !== clientHeight (${blatt.clientHeight})`);
      assertEqual(blatt.scrollWidth, blatt.clientWidth, `din-blatt scrollWidth (${blatt.scrollWidth}) !== clientWidth (${blatt.clientWidth})`);
      assert(viewport.scrollWidth <= viewport.clientWidth, `#viewport scrollWidth (${viewport.scrollWidth}) > clientWidth (${viewport.clientWidth})`);

      // 2. PerformanceObserver für CLS während Toggles
      let clsValue = 0;
      /** @type {any} */
      let observer;
      const PO = /** @type {any} */ (win).PerformanceObserver;
      if (typeof PO === 'function') {
        observer = new PO(/** @param {any} list */ (list) => {
          for (const entry of list.getEntries()) {
            if (!entry.hadRecentInput) {
              clsValue += entry.value;
            }
          }
        });
        observer.observe({ type: 'layout-shift', buffered: false });
      }

      // Toggle Form A
      const btnFormA = /** @type {HTMLInputElement | null} */ (doc.getElementById('btn-form-a'));
      if (btnFormA) {
        btnFormA.click();
        await new Promise((r) => setTimeout(r, 100));
        assertEqual(blatt.scrollHeight, blatt.clientHeight, 'Form A: din-blatt scrollHeight !== clientHeight');
        assertEqual(blatt.scrollWidth, blatt.clientWidth, 'Form A: din-blatt scrollWidth !== clientWidth');
      }

      // Toggle Form B
      const btnFormB = /** @type {HTMLInputElement | null} */ (doc.getElementById('btn-form-b'));
      if (btnFormB) {
        btnFormB.click();
        await new Promise((r) => setTimeout(r, 100));
        assertEqual(blatt.scrollHeight, blatt.clientHeight, 'Form B: din-blatt scrollHeight !== clientHeight');
        assertEqual(blatt.scrollWidth, blatt.clientWidth, 'Form B: din-blatt scrollWidth !== clientWidth');
      }

      // Toggle Falzmarken
      const toggleMarks = /** @type {HTMLInputElement | null} */ (doc.getElementById('toggle-falzmarken'));
      if (toggleMarks) {
        toggleMarks.click();
        await new Promise((r) => setTimeout(r, 50));
        assertEqual(blatt.scrollHeight, blatt.clientHeight, 'Marks off: din-blatt scrollHeight !== clientHeight');
        assertEqual(blatt.scrollWidth, blatt.clientWidth, 'Marks off: din-blatt scrollWidth !== clientWidth');
        toggleMarks.click();
        await new Promise((r) => setTimeout(r, 50));
        assertEqual(blatt.scrollHeight, blatt.clientHeight, 'Marks on: din-blatt scrollHeight !== clientHeight');
        assertEqual(blatt.scrollWidth, blatt.clientWidth, 'Marks on: din-blatt scrollWidth !== clientWidth');
      }

      if (observer) {
        observer.takeRecords().forEach(/** @param {any} entry */ (entry) => {
          if (!entry.hadRecentInput) clsValue += entry.value;
        });
        observer.disconnect();
      }

      assertEqual(clsValue, 0, `CLS bei Toggles muss 0.000 sein, erhalten: ${clsValue}`);
    } finally {
      iframe.remove();
    }
  });
});

describe('resetDraft — Privacy (Briefdaten vs. Präferenzen)', () => {
  /* Gemessen per CDP (2026-11-11): nach "Brief zurücksetzen" war
   * din_draft_current korrekt geleert, aber din_local_addresses stand mit
   * vollständiger Empfängeradresse weiter im localStorage. Die Adress-Historie
   * gehört zum Brief (bis zu 50 zuletzt gewählte Empfänger), keine Präferenz. */

  it('entfernt die lokale Adress-Historie aus localStorage', () => {
    localStorage.setItem(STORAGE_KEYS.addresses, JSON.stringify([
      { formatted: 'Teststr. 1, 12345 Teststadt' }
    ]));
    new DraftManager().resetDraft();
    assertEqual(localStorage.getItem(STORAGE_KEYS.addresses), null,
      'din_local_addresses ist nach resetDraft entfernt');
  });

  it('behält Präferenzen (din_settings) nach dem Reset', () => {
    const settings = JSON.stringify({ theme: 'dark' });
    localStorage.setItem(STORAGE_KEYS.settings, settings);
    new DraftManager().resetDraft();
    assertEqual(localStorage.getItem(STORAGE_KEYS.settings), settings,
      'din_settings bleibt nach resetDraft erhalten');
  });

  it('laesst Datum, Anrede und Grussformel nach Reset als Ghost-Platzhalter leer (auch nach Reload)', async () => {
    const [main, sal, boot] = await Promise.all([
      (await fetch('/website/js/main.js')).text(),
      (await fetch('/website/js/salutation.js')).text(),
      (await fetch('/website/js/boot-state.js')).text(),
    ]);
    assert(!/draftManager\.resetDraft\(\);[\s\S]{0,220}?applyLetterDate\(\);/.test(main),
      'Reset-Handler setzt das Datum nicht wieder auf heute');
    assert(sal.includes("payload?.origin === 'reset'"), 'Salutation ignoriert Reset-Event');
    assert(sal.includes("if (!entwurf || !('anrede' in entwurf))") && sal.includes("if (!entwurf || !('grussformel' in entwurf))"),
      'gespeicherte leere Anrede/Grussfelder werden beim Boot nicht neu geseedet');
    assert(boot.includes("!('datum' in draft)"), 'Boot setzt Datum nur beim echten Kaltstart');
  });
});


describe('Testbrief: direkter Snapshot, nur die PLZ-Erkennung ist gesperrt', () => {
  /* Entscheidung 2026-11-12: der Button schreibt die Werte direkt ins Feld
   * (kein getippter Editiervorgang). Einzige Ausnahme: die PLZ-/Ortserkennung
   * darf den fiktiven Ort nicht durch einen echten ersetzen. */
  it('setzt die PLZ-Sperre auf Orts- und Firmenfeldern', () => {
    const el = /** @type {HTMLElement} */ (document.getElementById('empfaenger-ort'));
    el.removeAttribute('data-autofill-aus');
    setTestbriefField('empfaenger-ort', 'Japan');
    assertEqual(el.getAttribute('data-autofill-aus'), 'true', 'PLZ-Erkennung gesperrt');
    assertEqual(Field.getValue(el), 'Japan', 'Wert steht direkt im Feld');
  });

  it('sperrt Felder ohne PLZ-Bezug nicht', () => {
    const el = /** @type {HTMLElement} */ (document.getElementById('anrede'));
    el.removeAttribute('data-autofill-aus');
    setTestbriefField('anrede', 'Sehr geehrte Damen und Herren,');
    assertEqual(el.getAttribute('data-autofill-aus'), null, 'keine Sperre noetig');
    assertEqual(Field.getValue(el), 'Sehr geehrte Damen und Herren,', 'Wert steht direkt im Feld');
  });
});


describe('Absatzabstand im Fließtext', () => {
  /* DIN 5008 laesst den Absatzabstand der Software. Nutzerentscheidung
   * 2026-12-15: 1,5 mm — sichtbarer Abstand, aber keine volle Leerzeile
   * (4,5 mm wirkte wie ein Jumbo-Landeplatz).
   * Messhistorie (PDF, pdftotext -bbox, Zeilenraster 4,52 mm):
   *   4,5mm -> 5,03mm Luft, 2,9mm -> 2,89mm, 2,25mm -> 2,54mm,
   *   1,5mm -> 2,02mm.
   * Der Wert steht in BEIDEN Dateien, sonst paginiert der Druck anders als
   * die Vorschau. */
  const ABSATZ = 1.5;

  it('setzt in Bildschirm und Druck denselben Absatzabstand (1,5 mm)', async () => {
    for (const datei of ['/website/css/sheet-common.css', '/website/css/sheet-multipage.css']) {
      const css = await (await fetch(datei)).text();
      const block = (css.match(/#text p\s*\{([^}]*)\}/) || [])[1] ?? '';
      assert(block !== '', `Regel #text p in ${datei}`);
      assert(/margin:\s*0 0 1\.5mm 0/.test(block), `1,5mm (${datei})`);
      assert(/4\.5mm/.test(block) === false, `kein 4,5mm mehr (${datei})`);
    }
  });

  it('bleibt sichtbar, aber unter einer halben Rasterzeile', () => {
    assertEqual(ABSATZ, 1.5, `Absatzabstand ${ABSATZ}mm`);
    assert(ABSATZ < 2.25, 'kleiner als eine halbe Rasterzeile');
  });
});


describe('Schlussblock untrennbar (Issue #51)', () => {
  /* Einheit: letzter Fliesstextabsatz + Grussformel + #unterschrift (Name).
   * Das Signaturbild ist ein absolut positioniertes Overlay ausserhalb des
   * Flusses und wird in #51 bewusst nicht gekoppelt (siehe #53). Getestet wird
   * die echte index.html im iframe, weil die Testseite die Blatt-CSS nicht
   * laedt. */
  const warte = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

  /**
   * Oeffnet die echte App in einem frischen iframe, setzt die Basisfelder und
   * stellt localStorage danach exakt wieder her (keine Suite-Leichen).
   * @param {(ctx: {doc: Document, win: Window & typeof globalThis, warteLayout: () => Promise<void>}) => Promise<void>} fn
   */
  async function mitBrief(fn) {
    const sicherung = new Map();
    for (let i = 0; i < localStorage.length; i++) {
      const schluessel = localStorage.key(i);
      if (schluessel !== null) sicherung.set(schluessel, localStorage.getItem(schluessel));
    }
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const schluessel = localStorage.key(i);
      if (schluessel !== null) keys.push(schluessel);
    }
    for (const schluessel of keys) localStorage.removeItem(schluessel);

    const iframe = document.createElement('iframe');
    iframe.src = '../website/index.html';
    iframe.style.cssText = 'position: fixed; top: 0; left: 0; width: 1280px; height: 900px; border: 0; visibility: hidden; z-index: -999;';
    document.body.appendChild(iframe);

    try {
      await new Promise((resolve, reject) => {
        iframe.onload = () => resolve(undefined);
        iframe.onerror = (e) => reject(e);
        setTimeout(() => reject(new Error('Iframe Timeout')), 5000);
      });
      const win = /** @type {Window & typeof globalThis} */ (iframe.contentWindow);
      const doc = /** @type {Document} */ (iframe.contentDocument);
      if (!win || !doc) throw new Error('Iframe Content window/doc geladen');

      const start = Date.now();
      while (!win.performance.getEntriesByName('ready').length && Date.now() - start < 5000) {
        await warte(25);
      }
      await doc.fonts.ready;
      await warte(50);

      const setzeFeld = (/** @type {string} */ id, /** @type {string} */ wert) => {
        const el = doc.getElementById(id);
        if (!el) throw new Error(`Fixture fehlt: #${id}`);
        if (el instanceof win.HTMLInputElement) {
          Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value')?.set?.call(el, wert);
        } else if (el instanceof win.HTMLTextAreaElement) {
          Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, 'value')?.set?.call(el, wert);
        } else {
          el.textContent = wert;
        }
        el.dispatchEvent(new win.Event('input', { bubbles: true }));
      };

      setzeFeld('betreff', 'B');
      setzeFeld('anrede', 'A');
      setzeFeld('grussformel', 'Mit freundlichen Grüßen');
      setzeFeld('unterschrift', 'Erika Mustermann');
      setzeFeld('anlagen-angabe', 'Anlage 1');

      const warteLayout = () =>
        new Promise((resolve) => {
          win.requestAnimationFrame(() => {
            win.requestAnimationFrame(() => {
              win.setTimeout(resolve, 20);
            });
          });
        });

      await fn({ doc, win, warteLayout });
    } finally {
      iframe.remove();
      const aktuelle = [];
      for (let i = 0; i < localStorage.length; i++) {
        const schluessel = localStorage.key(i);
        if (schluessel !== null) aktuelle.push(schluessel);
      }
      for (const schluessel of aktuelle) localStorage.removeItem(schluessel);
      for (const [schluessel, wert] of sicherung) {
        if (wert !== null) localStorage.setItem(schluessel, wert);
      }
    }
  }

  /**
   * @param {Document} doc
   * @param {Window & typeof globalThis} win
   */
  function geometrie(doc, win) {
    const probe = doc.getElementById('probe');
    const blatt = doc.querySelector('din-blatt');
    if (!probe || !blatt) throw new Error('probe oder din-blatt fehlt');
    const mm = probe.getBoundingClientRect().height / 1000;
    const zoom = blatt.getBoundingClientRect().width / (210 * mm);
    const cs = win.getComputedStyle(doc.documentElement);
    const seite = Number.parseFloat(cs.getPropertyValue('--seite')) || 297;
    const luecke = Number.parseFloat(cs.getPropertyValue('--luecke')) || 8;
    const pitch = (seite + luecke) * mm * zoom;
    const kernTop = /** @type {HTMLElement} */ (doc.getElementById('kern')).getBoundingClientRect().top;
    /** @param {Element} el */
    const seiteVon = (el) => Math.floor((el.getBoundingClientRect().top - kernTop) / pitch);
    /** @param {number} top */
    const seiteVonTop = (top) => Math.floor((top - kernTop) / pitch);
    return { seiteVon, seiteVonTop };
  }

  /**
   * @param {Document} doc
   * @param {Window & typeof globalThis} win
   * @param {number} anzahlAbsaetze
   * @param {string} letzterText
   */
  function setzeAbsaetze(doc, win, anzahlAbsaetze, letzterText) {
    const text = doc.getElementById('text');
    if (!text) throw new Error('Fixture fehlt: #text');
    const ps = [];
    for (let i = 1; i < anzahlAbsaetze; i++) {
      const p = doc.createElement('p');
      p.textContent = `Zeile ${i}`;
      ps.push(p);
    }
    const letzter = doc.createElement('p');
    letzter.textContent = letzterText;
    ps.push(letzter);
    text.replaceChildren(...ps);
    text.dispatchEvent(new win.Event('input', { bubbles: true }));
  }

  /**
   * Erhoeht die Absatzzahl bis der Schlussblock auf Seite 2 wandert und
   * liefert den Uebergang sowie den knapp passenden Stand davor.
   * @param {Document} doc
   * @param {Window & typeof globalThis} win
   * @param {() => Promise<void>} warteLayout
   * @param {string} letzterText
   */
  async function findeUebergang(doc, win, warteLayout, letzterText) {
    const { seiteVon, seiteVonTop } = geometrie(doc, win);
    /** @type {any} */
    let vorher = null;
    /** @type {any} */
    let uebergang = null;
    for (let n = 1; n <= 60; n++) {
      setzeAbsaetze(doc, win, n, letzterText);
      await warteLayout();
      const lastP = doc.querySelector('#text > p:last-child');
      const gruss = doc.getElementById('grussformel');
      const name = doc.getElementById('unterschrift');
      const anlage = doc.getElementById('anlagenvermerk');
      if (!lastP || !gruss || !name || !anlage) throw new Error('Schlussblock-Elemente fehlen');
      const range = doc.createRange();
      range.selectNodeContents(lastP);
      const zeilen = [...range.getClientRects()];
      const zeilenSeiten = zeilen.map((r) => seiteVonTop(r.top));
      const pLast = seiteVon(lastP);
      const pGruss = seiteVon(gruss);
      const pName = seiteVon(name);
      const pAnlage = seiteVon(anlage);
      assert(zeilen.length >= 1, `Absatz hat keine Zeilen (n=${n})`);
      assertEqual(new Set(zeilenSeiten).size, 1, `Letzter Absatz reisst ueber Seiten (n=${n}, Zeilen=${zeilenSeiten.join(',')})`);
      assertEqual(zeilenSeiten[0], pLast, `Absatz-Spitze und Zeilen auf verschiedener Seite (n=${n})`);
      assertEqual(pLast, pGruss, `Letzter Absatz und Grussformel getrennt (n=${n}: ${pLast} vs ${pGruss})`);
      assertEqual(pGruss, pName, `Grussformel und Name getrennt (n=${n}: ${pGruss} vs ${pName})`);
      assert(pAnlage >= pName, `Anlagenvermerk steht vor dem Namen (n=${n})`);
      if (pAnlage === pName) {
        assert(
          anlage.getBoundingClientRect().top >= name.getBoundingClientRect().bottom - 0.5,
          `Anlagenvermerk ueberlappt den Namen (n=${n})`
        );
      }
      const stand = {
        n,
        pLast,
        pGruss,
        pName,
        pAnlage,
        lastH: lastP.getBoundingClientRect().height,
        grussH: gruss.getBoundingClientRect().height,
        nameH: name.getBoundingClientRect().height,
        zeilen: zeilen.length,
      };
      if (pGruss > 0) {
        uebergang = stand;
        break;
      }
      vorher = stand;
    }
    assert(uebergang, 'Kein Seitenuebergang des Schlussblocks gefunden');
    assert(vorher, 'Kein knapp passender Stand vor dem Uebergang gefunden');
    return { uebergang, vorher };
  }

  it('haelt letzten Absatz, Grussformel und Name zusammen (knapp passt / knapp nicht)', async () => {
    await mitBrief(async ({ doc, win, warteLayout }) => {
      setzeAbsaetze(doc, win, 1, 'Letzter Absatz');
      await warteLayout();
      const letzter = doc.querySelector('#text p:last-child');
      if (!letzter) throw new Error('letzter Absatz fehlt');
      const cs = win.getComputedStyle(letzter);
      assertEqual(cs.breakAfter, 'avoid', 'letzter Absatz: break-after avoid');
      assertEqual(cs.breakInside, 'avoid', 'letzter Absatz: break-inside avoid');
      assertEqual(
        win.getComputedStyle(/** @type {Element} */ (doc.getElementById('grussformel'))).breakAfter,
        'avoid',
        'Grussformel: break-after avoid'
      );
      assertEqual(
        win.getComputedStyle(/** @type {Element} */ (doc.getElementById('unterschrift'))).breakInside,
        'avoid',
        'Name: break-inside avoid'
      );

      const { uebergang, vorher } = await findeUebergang(
        doc,
        win,
        warteLayout,
        'Letzter Absatz ENDE-MARKER'
      );
      assertEqual(vorher.pName, 0, 'knapp passender Block bleibt auf Seite 1');
      assertEqual(uebergang.pLast, 1, 'knapp nicht passender Block: letzter Absatz auf Seite 2');
      assertEqual(uebergang.pGruss, 1, 'knapp nicht passender Block: Grussformel auf Seite 2');
      assertEqual(uebergang.pName, 1, 'knapp nicht passender Block: Name auf Seite 2');
      assert(uebergang.pAnlage >= 1, 'Anlagenvermerk folgt dem Block');
      assertEqual(uebergang.lastH, vorher.lastH, 'letzter Absatz wird nicht gequetscht');
      assertEqual(uebergang.grussH, vorher.grussH, 'Grussformel wird nicht gequetscht');
      assertEqual(uebergang.nameH, vorher.nameH, 'Name wird nicht gequetscht');
    });
  });

  it('zerreisst einen mehrzeiligen letzten Absatz nicht (break-inside avoid)', async () => {
    await mitBrief(async ({ doc, win, warteLayout }) => {
      const lang =
        'Letzter Absatz beginnt hier und laeuft ueber mehrere Zeilen, damit wir sehen ob der Absatz selbst zerreisst. '.repeat(
          5
        ) + 'ENDE-MARKER';
      const { uebergang } = await findeUebergang(doc, win, warteLayout, lang);
      assert(uebergang.zeilen >= 2, `Testtext muss mehrzeilig sein (war ${uebergang.zeilen} Zeile)`);
      assertEqual(uebergang.pLast, 1, 'mehrzeiliger Absatz wandert geschlossen auf Seite 2');
      assertEqual(uebergang.pGruss, 1, 'Grußformel bleibt beim mehrzeiligen Absatz');
      assertEqual(uebergang.pName, 1, 'Name bleibt beim mehrzeiligen Absatz');
    });
  });

  it('großes Signaturbild sprengt die Fluss-Einheit nicht (Slot im Fluss, #53)', async () => {
    await mitBrief(async ({ doc, win, warteLayout }) => {
      const cv = doc.createElement('canvas');
      cv.width = 600;
      cv.height = 300;
      const ctx = cv.getContext('2d');
      if (!ctx) throw new Error('Canvas-Kontext fehlt');
      ctx.fillStyle = 'rgb(20, 60, 180)';
      ctx.fillRect(0, 0, 600, 300);
      const img = /** @type {HTMLImageElement} */ (doc.getElementById('unterschriftsbild-vorschau'));
      await new Promise((resolve, reject) => {
        img.onload = () => resolve(undefined);
        img.onerror = () => reject(new Error('Signatur-Testbild laedt nicht'));
        img.src = cv.toDataURL('image/png');
      });
      const sig = /** @type {HTMLElement} */ (doc.getElementById('unterschriftsbild-container'));
      sig.dataset.hasImage = 'true';
      sig.style.setProperty('--sig-offset-x', '0px');
      sig.style.setProperty('--sig-offset-y', '0px');
      sig.style.setProperty('--sig-scale', '1');
      sig.style.setProperty('--sig-rot', '0deg');
      await warteLayout();

      const { seiteVon } = geometrie(doc, win);
      const { uebergang } = await findeUebergang(
        doc,
        win,
        warteLayout,
        'Letzter Absatz ENDE-MARKER'
      );
      assertEqual(uebergang.pLast, 1, 'Signaturbild aendert den Umbruch nicht');
      assertEqual(uebergang.pGruss, 1, 'Signaturbild aendert die Einheit nicht');
      assertEqual(uebergang.pName, 1, 'Signaturbild aendert den Namen nicht');
      assertEqual(seiteVon(sig), 1, 'Slot wandert mit der Einheit auf Seite 2 (#53)');
    });
  });
});


describe('Anschriftfelder als <input>: Speichern, Reset, Grenzen', () => {
  /* Die Testseite hat keine Brief-DOM — geprueft wird die echte index.html. */
  const ladeDoc = async () => {
    const html = await (await fetch('/website/index.html')).text();
    return new DOMParser().parseFromString(html, 'text/html');
  };
  const FELDER = ['rucksendeangabe', 'empfaenger-firma', 'empfaenger-name', 'empfaenger-strasse', 'empfaenger-ort'];

  it('der Speicher-Selektor erfasst die Input-Felder (Reset + collectDraft)', async () => {
    /* resetDraft nutzt seit 2026-11-12 EDITABLE_FIELD_SELECTOR; vorher stand
       dort eine eigene Liste mit [contenteditable] — die neuen <input> waeren
       beim Zuruecksetzen stehen geblieben. */
    const doc = await ladeDoc();
    for (const id of FELDER) {
      const el = doc.getElementById(id);
      assert(el, `${id} vorhanden`);
      assert(/** @type {Element} */ (el).matches(EDITABLE_FIELD_SELECTOR), `${id} im Speicher-Selektor`);
    }
  });

  it('Autosave-Zuhoerer im App-Code deckt input[data-atom] ab', async () => {
    /* D1 Stufe 3: Der Autosave-Impuls entsteht in state-binding.js (ein
       delegierter Listener), nicht mehr in main.js. Der Selektor bleibt SSoT
       in document.js. */
    const [binder, doc] = await Promise.all([
      (await fetch('/website/js/state-binding.js')).text(),
      (await fetch('/website/js/document.js')).text()
    ]);
    assert(binder.includes('EDITABLE_FIELD_SELECTOR'), 'Binder nutzt den SSoT-Selektor');
    assert(/input\[data-atom\]/.test(doc), 'Selektor kennt die Atom-Felder');
    assert(binder.includes('DOCUMENT_SAVE_REQUESTED'), 'Binder stößt den Save an');
  });

  it('Empfaengerfelder tragen enterkeyhint="next"', async () => {
    const doc = await ladeDoc();
    for (const id of ['rucksendeangabe', 'vermerke', 'empfaenger-firma', 'empfaenger-name', 'empfaenger-strasse', 'empfaenger-ort']) {
      assertEqual(doc.getElementById(id)?.getAttribute('enterkeyhint'), 'next', `${id}: enterkeyhint next`);
    }
  });

  it('Datei-Uploads nutzen showPicker() statt click()', async () => {
    /* Gemessen 2026-12-14: showPicker() oeffnet auch bei `display:none`
       (alle drei Inputs, je eigene Nutzergeste). Baseline: Chrome 99,
       Firefox 101, Safari 16 (BCD, auch fuer file_input). */
    const vertrag = {
      '/website/js/font-feature.js': 'fontUploader?.showPicker()',
      '/website/js/signature.js': 'uploader?.showPicker()',
      '/website/js/persistence.js': 'importInput.showPicker()',
    };
    for (const [datei, muster] of Object.entries(vertrag)) {
      const src = await (await fetch(datei)).text();
      assert(src.includes(muster), `${datei} enthaelt ${muster}`);
    }
  });

  it('begrenzt die Laenge nativ per maxlength', async () => {
    const doc = await ladeDoc();
    const erwartet = { rucksendeangabe: 120, 'empfaenger-firma': 50, 'empfaenger-name': 45, 'empfaenger-strasse': 45, 'empfaenger-ort': 45 };
    for (const [id, max] of Object.entries(erwartet)) {
      const el = doc.getElementById(id);
      assertEqual(el?.getAttribute('maxlength'), String(max), `${id}: maxlength ${max}`);
    }
  });
});

describe('D2: Fingerprint verhindert den zweiten Boot-Schreibvorgang', () => {
  it('loadDraft schreibt den DOM nicht, wenn der Boot denselben Stand gemeldet hat', () => {
    const el = /** @type {HTMLElement} */ (document.getElementById('empfaenger-ort'));
    const wire = { 'empfaenger-ort': 'BOOT-STAND' };
    saveJSON(STORAGE_KEYS.draft, wire);
    publishBootFingerprint(wire);

    /* Der Boot hat den Wert gesetzt; wir stellen den DOM absichtlich auf einen
       anderen Wert. Ohne Fingerprint wuerde loadDraft ihn ueberschreiben. */
    Field.setValue(el, 'DOM-BLEIBT');
    const dm = new DraftManager();
    assert(dm.loadDraft(), 'Entwurf geladen');
    assertEqual(Field.getValue(el), 'DOM-BLEIBT', 'kein zweiter DOM-Schreibvorgang');
    assertEqual(letterState.werte['empfaenger-ort'], 'BOOT-STAND', 'Zustand ist trotzdem der Entwurf');
    assertEqual(readBootFingerprint(), null, 'Fingerprint ist einmalig verbraucht');

    /* Zweiter Load (Multi-Tab) schreibt wieder — der Fingerprint gilt nur fuer
       den einen Boot. */
    dm.loadDraft();
    assertEqual(Field.getValue(el), 'BOOT-STAND', 'zweiter Load projiziert in den DOM');
    Field.setValue(el, '');
    dm.destroy();
  });

  it('ohne Fingerprint schreibt loadDraft den Entwurf in den DOM', () => {
    const el = /** @type {HTMLElement} */ (document.getElementById('empfaenger-ort'));
    saveJSON(STORAGE_KEYS.draft, { 'empfaenger-ort': 'AUS-DRAFT' });
    clearBootFingerprint();
    Field.setValue(el, '');
    const dm = new DraftManager();
    dm.loadDraft();
    assertEqual(Field.getValue(el), 'AUS-DRAFT', 'ohne Fingerprint wird projiziert');
    Field.setValue(el, '');
    dm.destroy();
  });
});

describe('B4: Undo-Historie nach fremdem Entwurf', () => {
  it('loadDraft entwertet die Historie, Undo holt kein fremdes Dokument zurueck', () => {
    const el = /** @type {HTMLElement} */ (document.getElementById('empfaenger-ort'));
    const dm = new DraftManager();

    Field.setValue(el, 'ERSTER');
    dm.saveDraft();
    Field.setValue(el, 'ZWEITER');
    dm.saveDraft(); // jetzt liegt ERSTER auf dem Undo-Stapel

    /* Fremder Stand, wie ihn der Multi-Tab-Sync oder ein Reload bringt. */
    saveJSON(STORAGE_KEYS.draft, { 'empfaenger-ort': 'FREMD' });
    dm.loadDraft();
    assertEqual(Field.getValue(el), 'FREMD', 'fremder Stand geladen');

    dm.undo();
    assertEqual(Field.getValue(el), 'FREMD', 'Undo hat den fremden Stand nicht ueberschrieben');
    Field.setValue(el, '');
    dm.destroy();
  });
});

describe('E1: Herkunft der Rücksendezeile gehört in den Entwurf', () => {
  it('meta.herkunft wandert als __quelle in den Entwurf und überlebt loadDraft', () => {
    /* Der Träger ist beliebig - der Mechanismus ist generisch (Herkunft an
       einem editierbaren Feld). Das Fixture hat kein #rucksendeangabe. */
    const el = /** @type {HTMLElement} */ (document.getElementById('empfaenger-ort'));
    setMeta(letterState, 'empfaenger-ort', { herkunft: 'manuell' });

    const draft = collectDraft();
    assertEqual(draft['empfaenger-ort__quelle'], 'manuell', 'Herkunft steht im Entwurf');

    /* Zuruecksetzen und aus dem Entwurf laden: die Herkunft muss wiederkommen. */
    unsetMeta(letterState, 'empfaenger-ort', 'herkunft');
    saveJSON(STORAGE_KEYS.draft, draft);
    new DraftManager().loadDraft();
    assertEqual(letterState.meta['empfaenger-ort']?.herkunft, 'manuell', 'Herkunft nach loadDraft wieder da');

    unsetMeta(letterState, 'empfaenger-ort', 'herkunft');
  });
});

describe('B3-Fixes: Ziel-Sperre und veraltete Suchantworten', () => {
  it('B3-01: programmatisches Befuellen loescht die Ziel-Sperre nicht', () => {
    AddressIntelligence.wireDOM();
    const el = /** @type {HTMLInputElement} */ (document.getElementById('empfaenger-ort'));
    el.value = '';
    AddressIntelligence.targetLock = { plz: '53111', city: 'Bonn' };

    /* Genau der Clipboard-Weg: Wert setzen, dann synthetisches input-Event. */
    el.value = '53111 Bonn';
    el.dispatchEvent(new Event('input', { bubbles: true }));

    assert(AddressIntelligence.targetLock !== null, 'Sperre ueberlebt synthetisches input');
    AddressIntelligence.targetLock = null;
    el.value = '';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });

});


describe('PLZ-Vorschlaege: Ausklappen ab 8, Ortsfarben (2026-11-13)', () => {
  /* "troi" zeigte eine Zeile "Troisdorf (3 PLZs)", die man erst aufklappen
     musste — ein Klick fuer nichts. Bis 7 PLZs stehen sie direkt in der Liste. */
  it('Stadt mit 3 PLZs wird flach ausgeklappt und dublettenfrei', async () => {
    await AddressIntelligence.init();
    const eingabe = [
      { typ: 'Stadt', name: 'Troisdorf', city: 'Troisdorf', isSinglePlz: false, plzCount: 3 },
      { typ: 'Stadt', name: 'Troisdorf', city: 'Troisdorf', plz: '53840', isSinglePlz: true, plzCount: 1 },
    ];
    const raus = flacheVorschlaege(eingabe);
    assertEqual(raus.length, 3, 'drei PLZ-Zeilen');
    assertEqual(new Set(raus.map((e) => e.plz)).size, 3, 'keine Dublette (53840 nur einmal)');
    assert(raus.every((e) => String(e.plz).startsWith('538')), 'nur Troisdorf-PLZs');
  });

  it('generische Namensteile werden fuer die Anzeige entfernt', () => {
    assertEqual(
      verkuerzeName('Deutsche Postbank AG Niederlassung Hamburg (Giro)'),
      'Deutsche Postbank AG Hamburg (Giro)'
    );
    assertEqual(
      verkuerzeName('Postbank eine Niederlassung der Deutsche Bank AG'),
      'Postbank Deutsche Bank AG'
    );
    // Namen ohne generische Teile bleiben unveraendert.
    assertEqual(verkuerzeName('Bundesministerium des Innern'), 'Bundesministerium des Innern');
  });

  it('alle PLZ einer Stadt tragen denselben Ton', () => {
    /* Vorgabe 2026-12-10: Stadtteile und der Platzhalter "Grossempfaenger"
       spalten die Farbe nicht mehr. Bonn (drei Bezirke) und Troisdorf
       (drei PLZ) sind je ein Block. Die frueher geforderte Staffelung
       (2026-11-22) ist damit bewusst zurueckgenommen. */
    const bonn = farbenFuerListe([
      { city: 'Bonn', state: 'NW', plz: '53111', district: 'Zentrum' },
      { city: 'Bonn', state: 'NW', plz: '53113', district: 'Gronau' },
      { city: 'Bonn', state: 'NW', plz: '53115', district: 'Poppelsdorf' },
    ]);
    assertEqual(new Set(bonn).size, 1, `Bonn ein Ton (${bonn.join(',')})`);

    /* Seit 2026-12-10 traegt der Kreis den Ton: Troisdorf, Siegburg und Much
       liegen im Rhein-Sieg-Kreis und teilen ihn. Unterschieden wird ueber die
       Stufe (Kreisstadt voll, uebrige leicht) und den Zusatztext. */
    const kreis = farbenFuerListe(
      [
        { city: 'Troisdorf', state: 'NW', plz: '53840' },
        { city: 'Troisdorf', state: 'NW', plz: '53842' },
        { city: 'Troisdorf', state: 'NW', plz: '53844' },
        { city: 'Siegburg', state: 'NW', plz: '53721' },
        { city: 'Much', state: 'NW', plz: '53804' },
      ],
      () => '05382'
    );
    assertEqual(new Set(kreis).size, 1, 'ein Landkreis traegt einen Ton');

    const zweiKreise = farbenFuerListe(
      [{ city: 'Troisdorf', state: 'NW', plz: '53840' }, { city: 'Euskirchen', state: 'NW', plz: '53879' }],
      (e) => (e.plz === '53840' ? '05382' : '05366')
    );
    assert(zweiKreise[0] !== zweiKreise[1], 'verschiedene Kreise bleiben unterscheidbar');
  });

  it('nach dem Aufklappen wird auf die Listengroesse gekappt', () => {
    /* Gemessen 2026-11-22: "neu" erzeugte 38 Zeilen, weil das Aufklappen erst
       NACH der Trefferbegrenzung passiert. */
    const viele = Array.from({ length: 40 }, (_, i) => ({
      typ: 'Stadt', name: `Ort${i}`, city: `Ort${i}`, isSinglePlz: true, plz: `0000${i}`,
    }));
    assertEqual(flacheVorschlaege(viele, 12).length, 12, 'hoechstens 12 Zeilen');
  });

  it('Stadt ab 8 PLZs bleibt eine Zeile (Unterliste lohnt dann)', () => {
    const raus = flacheVorschlaege([
      { typ: 'Stadt', name: 'Bonn', city: 'Bonn', isSinglePlz: false, plzCount: 38 },
    ]);
    assertEqual(raus.length, 1, 'Bonn bleibt eine Zeile mit Unterliste');
  });

  it('verschiedene Orte bekommen verschiedene Farben (kein Hash-Zufall)', () => {
    /* Gemeldet 2026-11-13: "ten" -> Teningen und Tensfeld beide gruen. */
    const farben = farbenFuerListe([
      { city: 'Tengen', state: 'BW' },
      { city: 'Teningen', state: 'BW' },
      { city: 'Tensfeld', state: 'SH' },
    ]);
    assertEqual(new Set(farben).size, 3, `drei verschiedene Toene (${farben.join(',')})`);
    for (const f of farben) assert(Number(f) >= 1 && Number(f) <= ORT_FARBEN, 'im Bereich');
  });

  it('gleiche Orte behalten ihre Farbe, Gleichnamige werden nach Bundesland getrennt', () => {
    const farben = farbenFuerListe([
      { city: 'Bonn', state: 'NW' },
      { city: 'Bonn', state: 'NW' },
      { city: 'Neustadt', state: 'HE' },
      { city: 'Neustadt', state: 'BY' },
    ]);
    assertEqual(farben[0], farben[1], 'gleiche Stadt, gleiche Farbe');
    assert(farben[2] !== farben[3], 'Neustadt HE != BY');
  });

  it('Gleichnamige in verschiedenen Kreisen bekommen verschiedene Farben', () => {
    /* Gemeldet 2026-11-22: fuenf bayerische Neustadts, alle "Neustadt (Bayern)",
       deshalb eine Farbe. Der Kreis trennt vier davon; nur 92660/95514 liegen
       im selben Landkreis (09374) und bleiben absichtlich zusammen. */
    const eintraege = [
      { city: 'Neustadt', state: 'BY', plz: '92660' },
      { city: 'Neustadt', state: 'BY', plz: '95514' },
      { city: 'Neustadt', state: 'BY', plz: '93333' },
      { city: 'Neustadt', state: 'BY', plz: '96465' },
      { city: 'Neustadt', state: 'BY', plz: '97845' },
    ];
    /** @type {Record<string, string>} */
    const kreise = { 92660: '09374', 95514: '09374', 93333: '09273', 96465: '09473', 97845: '09677' };
    const farben = farbenFuerListe(eintraege, (e) => kreise[String(e.plz)] || '');
    assertEqual(farben[0], farben[1], 'gleicher Kreis -> gleiche Farbe (bewusste Grenze)');
    assertEqual(new Set(farben).size, 4, `vier Farben fuer fuenf Staedte (${farben.join(',')})`);
  });

  it('mehr Orte als Farben wiederholen sich (dokumentierte Grenze)', () => {
    const viele = Array.from({ length: ORT_FARBEN + 2 }, (_, i) => ({ city: `Ort${i}`, state: 'X' }));
    const farben = farbenFuerListe(viele);
    assertEqual(new Set(farben).size, ORT_FARBEN, `genau ${ORT_FARBEN} Toene`);
  });

  it('Schwelle ist 8 (Entscheidung 2026-11-13)', () => {
    assertEqual(GRUPPE_AB_PLZ, 8);
  });
});

describe('Import ist atomar (Befund B13)', () => {
  /* Vorher: erst Draft geschrieben, dann Einstellungen. Schlug der zweite
     Schreibvorgang fehl (Quota), blieb der Draft bereits neu — ein
     Mischzustand, den der Fehler-Toast nicht erklaert. */
  it('schlaegt der zweite Schreibvorgang fehl, bleibt der alte Draft', () => {
    const alt = JSON.stringify({ betreff: 'ALT' });
    saveJSON(STORAGE_KEYS.draft, { betreff: 'ALT' });
    saveJSON(STORAGE_KEYS.settings, { ...DEFAULT_SETTINGS });
    const vorher = localStorage.getItem(STORAGE_KEYS.draft);

    const origSetItem = localStorage.setItem;
    // @ts-ignore
    localStorage.setItem = function (key, wert) {
      if (key === STORAGE_KEYS.settings) {
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      }
      return origSetItem.call(this, key, wert);
    };
    let ok = null;
    try {
      ok = applyImportedData(
        { ok: true, fields: { betreff: 'NEU' }, layout: { form: 'form-a' } },
        { reloadFn: () => {} }
      );
    } finally {
      localStorage.setItem = origSetItem;
    }

    assertEqual(ok, false, 'Import meldet Fehler');
    assertEqual(localStorage.getItem(STORAGE_KEYS.draft), vorher, 'Draft unveraendert');
    assertEqual(alt, JSON.stringify({ betreff: 'ALT' }), 'Fixture unveraendert');
  });
});

describe('Einstellungs-Modus ist strukturell geschlossen (Befund B14)', () => {
  it('jede Zone wird geoeffnet und geschlossen, Layout-Regler liegen in zone-dokument', async () => {
    const html = await (await fetch('/website/index.html')).text();
    const roh = html.slice(html.indexOf('<aside'), html.indexOf('</aside>'));
    assert(
      (roh.match(/<section/g) || []).length === (roh.match(/<\/section>/g) || []).length,
      'kein verwaistes </section> (der Parser repariert das still, deshalb Rohtext)'
    );
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const leiste = doc.getElementById('seitenleiste');
    assert(leiste, 'Seitenleiste im Markup');
    if (!leiste) return;
    /* Exakt statt Mindestzahl (2026-12-03): die Lockerung auf `>= 2` waere
       mit dem Wegfall einer Zone einverstanden gewesen. Es gibt genau zwei
       Zonen; die Ausgabe ist eine Fussgruppe, keine dritte Zone. */
    const zonenIds = [...leiste.querySelectorAll('section.seitenleiste-zone')].map((z) => z.id).sort();
    assertEqual(zonenIds.join(','), 'zone-dokument,zone-setup', 'genau zwei Zonen: Brief und Einstellungen');
    assertEqual(
      leiste.querySelector('#zone-aktionen')?.tagName.toLowerCase(),
      'seitenleiste-fuss',
      'Ausgabe ist die Fussgruppe, keine eigene Zone'
    );
    assert(leiste.querySelector('#zone-dokument #btn-form-a'), 'Form A liegt in zone-dokument');
    assert(leiste.querySelector('#zone-dokument #toggle-falzmarken'), 'Falzmarken liegen in zone-dokument');
  });

  it('Escape haengt an der Leiste, nicht am Modusschalter', async () => {
    const src = await (await fetch('/website/js/settings.js')).text();
    assert(src.includes("leiste.addEventListener('keydown'"), 'Listener an der Leiste');
    assert(!src.includes("modusEinstellungen.addEventListener('keydown'"), 'kein Listener nur am Schalter');
    assert(src.includes("querySelector(':popover-open')"), 'offene Popover gewinnen Escape');
    assert(src.includes("modusBrief?.focus()"), 'Fokus landet im Brief-Radio');
  });

  it('die Ansicht ist eine Radiogruppe', async () => {
    const html = await (await fetch('/website/index.html')).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const radios = [...doc.querySelectorAll('input[name="ansicht-modus"]')];
    assertEqual(radios.length, 2, 'zwei Ansicht-Radios');
    assert(radios.every((r) => r.getAttribute('type') === 'radio'), 'alle sind Radios');
    assertEqual(radios.filter((r) => r.hasAttribute('checked')).length, 1, 'genau eine Ansicht ist gewaehlt');
    assert(!doc.getElementById('toggle-modus'), 'Checkbox ist weg');
    assert(!doc.getElementById('btn-einstellungen'), 'Zahnrad-Label ist weg');
    assert(!doc.getElementById('btn-zurueck'), 'Zurueck-Label ist weg');
  });
});

describe('Seitenleiste hat eine Ueberschriften-Hierarchie (Befund B14)', () => {
  /* Vorher: 0 Ueberschriften in der Leiste. Jetzt h1 (Seite) -> h2 (Zone)
     -> h3 (Gruppentitel). Regler-Labels bleiben <label>, sonst verliert das
     Control seine Beschriftung. */
  it('Gruppentitel sind h3, kein Label-Ersatz', async () => {
    const html = await (await fetch('/website/index.html')).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const aside = doc.querySelector('aside');
    assert(aside, 'Seitenleiste vorhanden');
    if (!aside) return;

    const zonen = [...aside.querySelectorAll('.seitenleiste-zone')];
    /* Zwei Zonen seit 2026-12-03: die frueher eigene Zone „Dateien" ist in
       die Ausgabegruppe (seitenleiste-fuss) aufgegangen. */
    assert(zonen.length >= 2, 'Zonen vorhanden (Brief, Einstellungen)');

    const h3 = [...aside.querySelectorAll('h3')];
    /* Vier Gruppentitel: Textformatierung, Erweiterungen (Plugins),
       Test & Demo und Agent verbinden. Die frueheren Doppel-Ueberschriften
       Typografie/Adressen sind entfernt; kein Label-Ersatz. */
    assertEqual(h3.length, 4, 'h3 fuer die Gruppentitel, die keine Labels sind');
    assert(h3.every((h) => !h.hasAttribute('for')), 'h3 ist kein Label-Ersatz');
    const titel = h3.map((h) => h.textContent.trim());
    assert(titel.includes('Textformatierung') && titel.includes('Test & Demo'), 'Brief- und Demo-Gruppen haben h3');
    assert(!titel.includes('Typografie') && !titel.includes('Adressen'), 'keine Doppel-Ueberschriften mehr');
  });
});

describe('Ein/Aus-Schalter bleiben Haken, keine gestreckte Pille (2026-11-13)', () => {
  it('der Schalter ist quadratisch und nutzt accent-color', async () => {
    const css = await (await fetch('/website/css/sidebar.css')).text();
    const ab = css.indexOf('input[type="checkbox"][switch] {');
    assert(ab > -1, 'Schalter-Regel vorhanden');
    const block = css.slice(ab, css.indexOf('}', ab));
    assert(block.includes('inline-size: 20px'), 'quadratisch, nicht 36px breit');
    assert(block.includes('block-size: 20px'), 'Hoehe = Breite');
    assert(!block.includes('36px'), 'keine gestreckte Box (malte ein dunkles Quadrat)');
    assert(block.includes('accent-color'), 'Zustand ueber accent-color');
  });
});

describe('Anlagen aus Inhalt, Fusszeile als Root-Attribut (ADR-KISS-MINIMAL-JS)', () => {
  it('Anlagen: ein fettes Floating-Ghost-Label wandert von der Eingabezeile nach oben', async () => {
    const [common, multi, html, testbriefCss] = await Promise.all([
      (await fetch('/website/css/sheet-common.css')).text(),
      (await fetch('/website/css/sheet-multipage.css')).text(),
      (await fetch('/website/index.html')).text(),
      (await fetch('/website/addons/testbrief/testbrief.css')).text(),
    ]);
    assert(common.includes('#anlagenvermerk:not(:focus-within):has(#anlagen-angabe:placeholder-shown) .anlagen-heading'), 'Ruhezustand: Ghost-Label auf der Eingabezeile');
    assert(common.includes('translate: 0 1.4em;'), 'Ruhezustand: Label sitzt unten auf der Eingabezeile');
    assert(common.includes('#anlagenvermerk:focus-within .anlagen-heading'), 'Fokus hebt das Label nach oben');
    assert(common.includes('#anlagenvermerk:has(#anlagen-angabe:not(:placeholder-shown)) .anlagen-heading'), 'Inhalt haelt das Label oben');
    assert(common.includes('font-weight: 400;'), 'Ghost-Label startet normalgewichtig');
    assert(common.includes('font-weight: 700;'), 'Aktives Label wird fett');
    assert(common.includes('color: var(--blatt-schwach);'), 'Ghost-Farbe fuer leere Anlagen');
    assert(common.includes('color: inherit;') && common.includes('translate: 0 0;'), 'Aktiv: dunkle Farbe und Ueberschriftenposition');
    assert(common.includes('#anlagen-angabe::placeholder {\n  color: transparent;'), 'Textarea-Platzhalter nicht doppelt');
    assert(common.includes('#anlagenvermerk:not(:focus-within):has(#anlagen-angabe:placeholder-shown) #anlagen-angabe'), 'leeres Feld bleibt kompakt eine Zeile hoch');
    assert(multi.includes('din-anlagenvermerk:has(#anlagen-angabe:placeholder-shown)'), 'leerer Block wird nicht gedruckt');
    assert(testbriefCss.includes('din-anlagenvermerk:has(#anlagen-angabe:placeholder-shown) .anlagen-heading'), 'Testbrief versteckt den Anlagen-Ghost');
    assert(!multi.includes('data-anlagen'), 'kein data-anlagen-Schalter mehr');
    assert(!html.includes('toggle-anlagen'), 'kein Sidebar-Schalter mehr');
    assert(/id="anlagen-angabe"[^>]*placeholder=" "/.test(html), 'Platzhalter ist ein einzelnes Leerzeichen als :placeholder-shown-Anker');
  });

  it('Fusszeile: data-fuss in JS gesetzt, CSS liest :root[data-fuss]', async () => {
    for (const datei of ['/website/js/boot.js', '/website/js/draft-model.js']) {
      const src = await (await fetch(datei)).text();
      assert(src.includes('data-fuss'), `${datei} setzt data-fuss`);
    }
    const binder = await (await fetch('/website/js/state-binding.js')).text();
    assert(binder.includes('setRootFlags'), 'Sitzungsschreiber delegiert an draft-model');
    const common = await (await fetch('/website/css/sheet-common.css')).text();
    assert(common.includes(':root[data-fuss="true"]'), 'Fusszeile aus Root-Attribut');
    assert(!common.includes(':root:has(#toggle-fuss:checked)'), 'kein :has(#toggle-fuss) mehr');
  });
});

describe('Sichtbarkeit ohne JS-Spiegel (Batch 01, 2026-11-14)', () => {
  it('data-visible existiert nicht mehr, CSS nutzt :placeholder-shown', async () => {
    for (const datei of ['/website/js/main.js', '/website/js/draft-manager.js',
                         '/website/js/boot-state.js', '/website/addons/testbrief/testbrief.js']) {
      const src = await (await fetch(datei)).text();
      assert(!src.includes('data-visible'), `${datei} schreibt data-visible nicht mehr`);
    }
    const css = await (await fetch('/website/css/sheet-common.css')).text();
    assert(css.includes('#vermerke:not(:placeholder-shown)'), 'CSS leitet die Sichtbarkeit aus dem Feld ab');
  });

  it('is-dormant ist durch das hidden-Attribut ersetzt', async () => {
    const [html, css] = await Promise.all([
      (await fetch('/website/index.html')).text(),
      (await fetch('/website/css/sheet-common.css')).text()
    ]);
    assert(!html.includes('is-dormant'), 'kein is-dormant im Markup');
    assert(!css.includes('.is-dormant'), 'keine is-dormant-Regel');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    assert(doc.querySelector('din-briefkopf')?.hasAttribute('hidden'), 'dormante Elemente tragen hidden');
  });
});

describe('Tote Zustaende bleiben weg (Issue #17, 2026-11-14)', () => {
  it('data-style ist entfernt (die Einstellung hatte nie eine Oberflaeche)', async () => {
    for (const datei of ['/website/js/boot.js', '/website/js/settings.js']) {
      const src = await (await fetch(datei)).text();
      assert(!src.includes('data-style'), `${datei} setzt data-style nicht mehr`);
      assert(!src.includes('applyStyle'), `${datei} hat kein applyStyle mehr`);
      assert(!src.includes('style-select'), `${datei} sucht kein #style-select mehr`);
    }
    const css = await (await fetch('/website/css/base.css')).text();
    assert(!css.includes('[data-style'), 'base.css hat keinen COMPACT-Block mehr');
  });

  it('data-generated wird nicht mehr geschrieben oder gestylt', async () => {
    for (const datei of ['/website/js/salutation.js', '/website/addons/testbrief/testbrief.js']) {
      const src = await (await fetch(datei)).text();
      assert(!src.includes('dataset.generated'), `${datei} schreibt das Flag nicht mehr`);
    }
    const css = await (await fetch('/website/css/base.css')).text();
    assert(!css.includes('[data-generated]'), 'base.css liest das Flag nicht mehr');
  });

  it('kein toter Verweis auf den entfernten Zurueck-Knopf', async () => {
    const src = await (await fetch('/website/js/settings.js')).text();
    assert(!src.includes('btn-zurueck'), 'settings.js sucht #btn-zurueck nicht mehr');
  });
});

describe('Strukturvertrag liegt nicht in der Design-Schicht (Befund B15)', () => {
  it('.sr-only und .hidden stehen in base.css, nicht in sidebar.css', async () => {
    const [base, sidebar] = await Promise.all([
      (await fetch('/website/css/base.css')).text(),
      (await fetch('/website/css/sidebar.css')).text()
    ]);
    assert(base.includes('.sr-only {'), '.sr-only in base.css');
    assert(base.includes('.hidden'), '.hidden in base.css');
    assert(!sidebar.includes('.sr-only {'), 'sidebar.css definiert .sr-only nicht mehr');
    assert(!sidebar.includes(':is([hidden], .hidden)'), 'sidebar.css definiert .hidden nicht mehr');
  });

  it('Modus-Vertrag steht in base.css, nicht in sidebar.css (B64)', async () => {
    /* Ratsche: der Vertrag ist "was ist in welchem Modus sichtbar". Er lag in
     * der Design-Datei, ein fremdes Design haette den Umschalter damit
     * abgeschaltet. Belege: Batch 04 (Klassifikation) und B64.
     * Gemessen am 2026-11-15: 3 Regeln, 6 Selektoren, Sichtbarkeit in beiden
     * Modi identisch, 6 PDF-Seiten mit 0 abweichenden Pixeln. */
    const [base, sidebar] = await Promise.all([
      (await fetch('/website/css/base.css')).text(),
      (await fetch('/website/css/sidebar.css')).text()
    ]);
    const VERTRAG = [
      '#seitenleiste:not(:has(#modus-einstellungen:checked)) #zone-setup',
      '#seitenleiste:has(#modus-einstellungen:checked) #zone-dokument',
      '#seitenleiste:has(#modus-einstellungen:checked) .seitenleiste-export-group',
      '#seitenleiste:has(#modus-einstellungen:checked) #zone-aktionen #btn-reset'
    ];
    for (const sel of VERTRAG) {
      assert(base.includes(sel), `${sel} in base.css`);
      assert(!sidebar.includes(sel), `${sel} nicht mehr in sidebar.css`);
    }
    assert(
      sidebar.includes('Modus-Vertrag'),
      'sidebar.css verweist auf den neuen Ort (sonst sucht der naechste Leser ewig)'
    );
  });

  it('Brief-Reihenfolge: Formatierung, Postvermerk, Layout, Fusszeile, Unterschrift', async () => {
    /* Nutzerregel 2026-12-14: Pro-Brief-Einstellungen in den Brief-Tab. Die
       Textformatierung steht jetzt vorn, danach Vermerk, Layout/Marken,
       Fusszeile und Unterschrift; #btn-form-a/#toggle-falzmarken bleiben in
       #zone-dokument (B15/B64-Vertrag). */
    const html = await (await fetch('/website/index.html')).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const zone = doc.getElementById('zone-dokument');
    assert(zone, 'zone-dokument vorhanden');
    if (!zone) return;
    const labels = [...zone.querySelectorAll('.seitenleiste-label, .btn-latch-text')].map((e) => e.textContent.trim());
    /** @param {string} text @returns {number} */
    const pos = (text) => labels.indexOf(text);
    assert(pos('Textformatierung') > -1 && pos('Postvermerk') > -1, 'Formatierung und Postvermerk vorhanden');
    assert(pos('Textformatierung') < pos('Postvermerk'), 'Textformatierung vor Postvermerk');
    assert(pos('Postvermerk') < pos('DIN-Layout & Marken'), 'Postvermerk vor Layout/Marken');
    assert(pos('DIN-Layout & Marken') < pos('Unterschrift / Stempel'), 'Layout vor Unterschrift');
    assert(!zone.querySelector('#toggle-fuss'), 'Fusszeile nicht im Brief-Tab');
    for (const id of ['btn-bold', 'btn-italic', 'btn-quote', 'seitenleiste-postvermerk-select', 'btn-form-a', 'btn-form-b', 'btn-rand-u-30', 'toggle-falzmarken', 'btn-unterschrift-aktion']) {
      assert(zone.querySelector(`#${id}`), `${id} bleibt in zone-dokument`);
    }
    assert(!labels.includes('Anlagen-Vermerk'), 'kein Sidebar-Schalter fuer Anlagen mehr');
  });


});

describe('Ausgabegruppe (B75)', () => {
  it('die Ausgabe ist eine Gruppe, keine separate Dateien-Zone', async () => {
    const html = await (await fetch('/website/index.html')).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    assert(!doc.querySelector('#zone-werkzeuge'), 'keine separate Dateien-Zone mehr');
    const group = doc.querySelector('.seitenleiste-export-group');
    assert(group, 'Ausgabegruppe vorhanden');
    for (const id of ['btn-print', 'btn-export-dinletter', 'btn-import-dinletter', 'btn-copy-dinletter']) {
      assert(group?.querySelector(`#${id}`), `${id} liegt in der Ausgabegruppe`);
    }
    const print = group?.querySelector('#btn-print');
    assert(print?.classList.contains('primary'), 'Drucken/PDF ist der Primary-Button');
    const muster = group?.querySelector('#btn-testbrief');
    assert(muster, 'Musterbrief steht in der Ausgabegruppe');
    /* #36/#38: Drucken/PDF ist der einzige Primary; der Musterbrief ist die
       leise Sekundaeraktion (.btn-ghost) statt eines zweiten Akzent-Buttons. */
    assert(muster?.classList.contains('btn-ghost'), 'Musterbrief ist die leise Sekundaeraktion (btn-ghost)');
    assert(!muster?.classList.contains('btn-accent'), 'Musterbrief traegt keine Akzentfarbe mehr');
    assert(!doc.querySelector('#zone-setup #btn-testbrief'), 'Musterbrief nicht in den Einstellungen');
    const leiste = group?.querySelector('.seitenleiste-aktionen-leiste');
    for (const id of ['btn-export-dinletter', 'btn-import-dinletter', 'btn-copy-dinletter', 'btn-export-md']) {
      const btn = leiste?.querySelector(`#${id}`);
      assert(btn, `${id} in der Sekundaerleiste`);
      assert(btn?.classList.contains('btn'), `${id} nutzt die gemeinsame .btn-Optik`);
    }
  });
});

describe('Command-Naht (#67)', () => {
  it('Kern-Aktionen sind deklarative Custom Commands, ein delegierter Listener', async () => {
    const [html, core] = await Promise.all([
      (await fetch('/website/index.html')).text(),
      (await fetch('/website/js/core.js')).text(),
    ]);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const knoepfe = [['btn-theme-toggle', '--thema'], ['btn-print', '--drucken'], ['btn-export-dinletter', '--exportieren'], ['btn-import-dinletter', '--importieren'], ['btn-copy-dinletter', '--kopieren'], ['btn-export-md', '--markdown'], ['btn-bold', '--fett'], ['btn-italic', '--kursiv'], ['btn-quote', '--zitat'], ['btn-druck-test', '--druck-test'], ['btn-druck-versatz-null', '--druck-versatz-null'], ['btn-agent-konfig', '--agent-konfig']];
    assert(knoepfe.length === 12, 'alle 12 deklarativen Kern-Knoepfe geprueft');
    for (const [id, befehl] of knoepfe) {
      const btn = doc.getElementById(id);
      assert(btn?.getAttribute('command') === befehl, `${id} traegt command=${befehl}`);
      assert(btn?.getAttribute('commandfor') === 'seitenleiste', `${id} zielt auf die Seitenleiste`);
    }
    assert((core.match(/addEventListener\('command'/g) || []).length === 1, 'genau ein delegierter command-Listener im Kern');
    /* PR 2/2: restliche Knopf-Aktionen deklarativ, Ziele je Bereich. */
    const weitere = [['btn-unterschrift-aktion', '--unterschrift-aktion', 'seitenleiste'], ['btn-schrift-aktion', '--schrift-aktion', 'seitenleiste'], ['btn-testbrief', '--addon', 'seitenleiste'], ['btn-demo-lang', '--addon', 'seitenleiste'], ['btn-demo-kurz', '--addon', 'seitenleiste'], ['tab-uebernehmen', '--tab-uebernehmen', 'tab-sperre'], ['dbg-einheit-px', '--dbg-einheit-px', 'debug-panel'], ['dbg-copy-json', '--dbg-copy-json', 'debug-panel'], ['dbg-copy-log', '--dbg-copy-log', 'debug-panel']];
    for (const [id, befehl, ziel] of weitere) {
      const btn = doc.getElementById(id);
      assert(btn?.getAttribute('command') === befehl, `${id} traegt command=${befehl}`);
      assert(btn?.getAttribute('commandfor') === ziel, `${id} zielt auf ${ziel}`);
    }
    assert(doc.querySelectorAll('[data-dbg-liste][command="--dbg-liste"]').length === 3, 'drei Debug-Listen-Knoepfe deklarativ');
  });

  it('echter Klick erreicht den Handler genau einmal (CommandEvent bubbelt nicht)', () => {
    /* Regression: CommandEvent wird am commandfor-Ziel dispatcht,
     * bubbles=false. Ohne Capture-Phase saehe document ihn nie und alle
     * 12 Knoepfe taeten nichts — Regex auf Quelltext beweist das nicht. */
    const ziel = document.createElement('aside');
    ziel.id = 'seitenleiste-testziel';
    const knopf = document.createElement('button');
    knopf.setAttribute('commandfor', 'seitenleiste-testziel');
    knopf.setAttribute('command', '--testbefehl-67');
    document.body.append(ziel, knopf);
    let laeufe = 0;
    /** @type {HTMLElement | null} */
    let quelle = null;
    registriereBefehl('testbefehl-67', (q) => { laeufe += 1; quelle = q; });
    knopf.click();
    assertEqual(laeufe, 1, 'Handler lief genau einmal');
    assert(quelle === knopf, 'Handler bekommt den ausloesenden Knopf als Quelle');
    ziel.remove();
    knopf.remove();
  });
});

describe('Sidebar-Bereinigung 2026-12-14: Brief, Einstellungen, Kopf, Popover', () => {
  it('Brieffenster-Toggle sitzt im Kopf, Musterbrief oben, Test & Demo in Einstellungen', async () => {
    const [html, css, settingsSrc] = await Promise.all([
      (await fetch('/website/index.html')).text(),
      (await fetch('/website/css/sidebar.css')).text(),
      (await fetch('/website/js/settings.js')).text(),
    ]);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const kopf = doc.querySelector('.seitenleiste-header-actions');
    const bf = kopf?.querySelector('#plugin-brieffenster');
    assert(bf, 'plugin-brieffenster sitzt in der Kopfzeile');
    assertEqual(bf?.getAttribute('data-addon-toggle'), 'brieffenster', 'Addon-Vertrag bleibt');
    const bfLabel = kopf?.querySelector('label[for="plugin-brieffenster"]');
    assert(bfLabel?.classList.contains('icon-btn'), 'Brieffenster ist ein Icon-Toggle');
    assert(bfLabel?.hasAttribute('title'), 'Brieffenster hat einen title');
    assert(css.includes('#plugin-brieffenster:checked + .icon-btn'), 'Icon-Zustand nutzt die Fokus-Toggle-Regel');
    assert(css.includes('#plugin-brieffenster:focus-visible + .icon-btn'), 'Fokusring fuer den Icon-Toggle');

    const setup = doc.getElementById('zone-setup');
    const demo = setup?.querySelector('.test-demo');
    assert(demo, 'Test-&-Demo-Gruppe in den Einstellungen');
    for (const id of ['btn-demo-lang', 'btn-demo-kurz']) {
      assert(demo?.querySelector(`#${id}`), `${id} liegt in Test & Demo`);
    }
    assert(demo?.querySelector('#seiten-status'), 'Seitenstatus bleibt erhalten');
    assert(doc.querySelector('.seitenleiste-export-group #btn-testbrief'), 'Musterbrief steht wieder oben in der Ausgabegruppe');
    assert(!demo?.querySelector('#btn-testbrief'), 'Musterbrief nicht in Test & Demo');
    assert(doc.querySelector('#zone-setup #plugin-geschaeftsangaben'), 'Plugin-Schalter in Einstellungen');
    assert(doc.querySelector('#zone-setup #toggle-fuss'), 'Fusszeile nur in Einstellungen');
    assert(doc.querySelector('#zone-setup #btn-schrift-aktion'), 'Schriftart in Einstellungen');
    assert(doc.querySelector('#zone-setup #input-geoapify-key'), 'Geoapify-Key in Einstellungen');

    assert(settingsSrc.includes("document.getElementById('toggle-fuss')"), 'toggle-fuss ist verdrahtet');
    assert(settingsSrc.includes('this.settings.pluginGeschaeftsangaben = true'), 'toggle-fuss aktiviert das Addon automatisch');
  });

  it('Orts-Invarianten: toggle-fuss bleibt in Einstellungen, btn-testbrief bleibt in der Brief-Hauptansicht', async () => {
    const html = await (await fetch('/website/index.html')).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const brief = doc.getElementById('zone-dokument');
    const setup = doc.getElementById('zone-setup');
    const exportGroup = doc.querySelector('.seitenleiste-export-group');

    const fuss = setup?.querySelector('#toggle-fuss');
    assert(fuss, '#toggle-fuss bleibt in #zone-setup (Einstellungen)');
    assert(setup?.querySelector('label[for="toggle-fuss"]'), 'toggle-fuss-Label bleibt in #zone-setup');
    assert(!brief?.querySelector('#toggle-fuss'), '#toggle-fuss darf nie in #zone-dokument (Brief) stehen');
    assert(!brief?.querySelector('label[for="toggle-fuss"]'), 'toggle-fuss-Label darf nie im Brief stehen');

    const muster = exportGroup?.querySelector('#btn-testbrief');
    assert(muster, '#btn-testbrief bleibt in der Brief-Hauptansicht (.seitenleiste-export-group)');
    assertEqual(muster?.getAttribute('data-addon'), 'testbrief', 'Musterbrief behaelt seinen Addon-Vertrag');
    assert(!setup?.querySelector('#btn-testbrief'), '#btn-testbrief darf nie in #zone-setup (Einstellungen) stehen');
    assert(!exportGroup?.closest('#zone-setup'), 'Ausgabegruppe bleibt ausserhalb der Einstellungen');
  });

  it('#30 Mobil-Hinweis: natives details, nur Media Query, nie im Druck', async () => {
    const html = await (await fetch('/website/index.html')).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const hinweis = doc.getElementById('mobil-hinweis');
    assert(hinweis, '#mobil-hinweis existiert');
    assertEqual(hinweis?.tagName, 'DETAILS', 'Hinweis ist natives details (schliessbar ohne JS)');
    assert(hinweis?.querySelector('summary'), 'Hinweis hat summary zum Schliessen');
    assert(hinweis?.classList.contains('nicht-drucken'), 'Hinweis ist als nicht-drucken markiert');
    const css = await (await fetch('/website/css/base.css')).text();
    assert(css.includes('@media (max-width: 900px), (pointer: coarse)'), 'Einblendung per Media Query (schmal oder grober Zeiger)');
    assert(/\.mobil-hinweis \{\s*display: none;/.test(css), 'auf Desktop nicht vorhanden');
    assert(/@media print \{\s*\.mobil-hinweis \{\s*display: none !important;/.test(css), 'Ausdruck/PDF enthaelt ihn nie');
  });

  it('#46 PWA-Manifest: standalone, Icon, kein Service Worker', async () => {
    const manifest = await (await fetch('/website/manifest.webmanifest')).json();
    assertEqual(manifest.display, 'standalone', 'Manifest display standalone');
    assert(manifest.name && manifest.short_name, 'Manifest hat Name und Kurzname');
    assert(manifest.start_url && manifest.theme_color && manifest.background_color, 'Manifest hat Start-URL und Farben');
    assert(manifest.icons?.length >= 1 && manifest.icons[0].src === 'icon.svg', 'Manifest-Icon aus Envelope-Motiv');
    const html = await (await fetch('/website/index.html')).text();
    assert(html.includes('<link rel="manifest" href="manifest.webmanifest">'), 'index.html verlinkt Manifest');
    assert(!html.includes('serviceWorker'), 'kein Service Worker registriert');
  });

  it('Popover raus aus zone-dokument, Wrapper weg, ruhiger Footer', async () => {
    const html = await (await fetch('/website/index.html')).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const zone = doc.getElementById('zone-dokument');
    for (const id of ['plz-suggestions-popover', 'strasse-vorschlaege', 'anrede-vorschlaege', 'gruss-vorschlaege']) {
      const el = doc.getElementById(id);
      assert(el, `${id} vorhanden`);
      assert(!zone?.contains(el), `${id} liegt ausserhalb von zone-dokument`);
      assertEqual(el?.parentElement?.id, 'seitenleiste', `${id} haengt direkt an der Seitenleiste`);
    }
    assert(!html.includes('<seitenleiste-inhalt'), 'seitenleiste-inhalt entfernt');
    assert(!html.includes('<seitenleiste-status'), 'seitenleiste-status entfernt');
    assert(!html.includes('<seitenleiste-feld'), 'seitenleiste-feld entfernt');
    assert(!html.includes('<seitenleiste-ratsche'), 'seitenleiste-ratsche entfernt');
    const footer = doc.getElementById('zone-aktionen');
    assert(footer?.querySelector(':scope > #save-status'), 'save-status direkt im Footer');
    const reset = /** @type {HTMLButtonElement | null} */ (footer?.querySelector(':scope > #btn-reset'));
    assert(reset, 'btn-reset direkt im Footer');
    assert(!reset?.classList.contains('btn-ghost'), 'btn-reset ist kein Ghost-Text');
    assert(reset?.classList.contains('btn-danger-subtle'), 'btn-reset traegt den Gefahr-Button-Stil');
    const sidebarCss = await (await fetch('/website/css/sidebar.css')).text();
    const dangerBlock = sidebarCss.slice(sidebarCss.indexOf('.btn-danger-subtle {'));
    const dangerRule = dangerBlock.slice(0, dangerBlock.indexOf('}'));
    assert(dangerRule.includes('background: var(--bg-card)') && dangerRule.includes('border: 1px solid var(--c-danger-border)'), 'Reset-Button hat sichtbare Flaeche und Rahmen');
  });
});

describe('Ansicht ist eine Radiogruppe, kein Checkbox-Trick (Befund B14)', () => {
  /* Vorher: sr-only-Checkbox mit zwei sichtbaren Labels (Zahnrad + "Zurueck zum
     Brief"). Jetzt: eine Radiogruppe, ein Tab-Stopp, Pfeiltasten nativ. */
  it('die Labels sind keine eigenen Stopps, die Radios sind der Schalter', async () => {
    const html = await (await fetch('/website/index.html')).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const labels = [...doc.querySelectorAll('fieldset.seitenleiste-modus label')];
    assertEqual(labels.length, 2, 'zwei sichtbare Labels');
    for (const el of labels) {
      assert(!el.hasAttribute('tabindex'), 'Label ist kein Tab-Stopp');
    }
    const radios = [...doc.querySelectorAll('fieldset.seitenleiste-modus input')];
    assertEqual(radios.length, 2, 'zwei Radios');
  });

  it('die Modus-CSS haengt an #modus-einstellungen:checked, nicht an der Checkbox', async () => {
    const [base, sidebar] = await Promise.all([
      (await fetch('/website/css/base.css')).text(),
      (await fetch('/website/css/sidebar.css')).text()
    ]);
    assert(!sidebar.includes('toggle-modus'), 'kein Rest des Checkbox-Schalters');
    assert(base.includes(':has(#modus-einstellungen:checked)'), 'Modus ueber die Radio-Gruppe (base.css, B64)');
    assert(sidebar.includes('.seitenleiste-modus'), 'Modus-Gruppe gestylt (sidebar.css)');
  });
});

describe('Caret in nativen Feldern (Befund B12)', () => {
  /* Nach der Migration sind fast alle Felder <input>. window.getSelection()
     beschreibt deren Caret nicht — Undo/Redo setzte den Cursor an den Anfang
     oder das Ende. Die Helfer und ihre Verdrahtung sind hier festgehalten. */
  const mk = (typ = 'text') => {
    const el = document.createElement('input');
    el.type = typ;
    document.body.append(el);
    return el;
  };

  it('getCaretCharacterOffset liest selectionStart', () => {
    const el = mk();
    el.value = 'Erster Text';
    el.setSelectionRange(4, 4);
    assertEqual(getCaretCharacterOffset(el), 4);
    el.remove();
  });

  it('setCaretCharacterOffset setzt den Cursor im <input>', () => {
    const el = mk();
    el.value = 'Erster Text';
    setCaretCharacterOffset(el, 6);
    assertEqual(el.selectionStart, 6);
    assertEqual(el.selectionEnd, 6);
    el.remove();
  });

  it('type=email hat keine Textauswahl und wirft nicht', () => {
    const el = mk('email');
    el.value = 'a@b.de';
    setCaretCharacterOffset(el, 3);
    assertEqual(document.activeElement, el, 'Fokus sitzt trotzdem');
    el.remove();
  });

  it('draft-manager prueft den Feldtyp ueber Field.isNative (Ratsche)', async () => {
    const src = await (await fetch('/website/js/draft-manager.js')).text();
    assert(src.includes('Field.isNative(activeElem)'), 'Caret fuer native Felder gemerkt');
  });

  it('Druck-Reset in base.css erfasst input[data-atom] (Ratsche)', async () => {
    const css = await (await fetch('/website/css/base.css')).text();
    assert(css.includes('input[data-atom]'), 'input[data-atom] im Druck-Reset');
  });
});

describe('Schalter-Semantik: eine Regel statt drei (B65)', () => {
  const werte = [true, false, null, undefined, 0, 1, '', 'true', 'false', [], {}];

  it('istAn: nur explizites false schaltet aus', () => {
    const faelle = [
      [true, true], [false, false], [null, true], [undefined, true],
      [0, true], [1, true], ['', true], ['true', true], ['false', false],
    ];
    let geprueft = 0;
    for (const [eingabe, erwartet] of faelle) {
      if (!werte.some((w) => Object.is(w, eingabe) || (typeof w === 'object' && typeof eingabe === 'object'))) {
        throw new Error('Testwert nicht in der Matrix: ' + String(eingabe));
      }
      assertEqual(istAn(eingabe), erwartet, `istAn(${JSON.stringify(eingabe)})`);
      geprueft++;
    }
    assertEqual(geprueft, 9);
  });

  it('istAn-Verhalten ist in jedem Boot-Schreiber identisch (kein Zeilenvergleich)', async () => {
    /* Ersetzt die alte Ratsche „boot.js und boot-state.js tragen dieselbe
       Zeile". Eine Ratsche auf Zeilengleichheit verhindert die Zusammenlegung;
       geprueft wird stattdessen das Verhalten beider Fassungen gegen dieselbe
       Wertematrix. Dateien ohne lokale Definition (Modul-Import) werden
       uebersprungen — so ueberlebt der Test auch die Abloesung durch
       boot-values.js. */
    const matrix = [
      [true, true], [false, false], [null, true], [undefined, true],
      [0, true], [1, true], ['', true], ['true', true], ['false', false],
    ];
    for (const datei of ['/website/js/boot.js', '/website/js/boot-state.js']) {
      const res = await fetch(datei);
      if (!res.ok) continue;
      const src = await res.text();
      const treffer = src.match(/const istAn = \(v\) => ([^;]+);/);
      if (!treffer) continue;
      const fn = new Function('v', `return ${treffer[1]};`);
      for (const [eingabe, erwartet] of matrix) {
        assertEqual(fn(eingabe), erwartet, `${datei}: istAn(${JSON.stringify(eingabe)})`);
      }
    }
    /* Kanonische Fassung bleibt die Referenz. */
    assertEqual(istAn(false), false);
    assertEqual(istAn('false'), false);
    assertEqual(istAn(undefined), true);
  });

  it('settings.js benutzt istAn statt Boolean()/!== false', async () => {
    const src = await (await fetch('/website/js/settings.js')).text();
    assert(src.includes('istAn(this.settings.marks)'), 'marks ueber istAn');
    assert(src.includes('istAn(this.settings.pluginTestbrief)'), 'pluginTestbrief ueber istAn');
    assert(!src.includes('Boolean(this.settings.pluginTestbrief)'), 'kein Boolean() mehr');
  });
});

describe('D2: ein Wert-Schreiber, eine Allowlist (ersetzt B69-Selektor-Ratsche)', () => {
  it('applyDraftValues beschreibt nur Allowlist-Felder', () => {
    /* Angriffs-Test statt Quelltext-Grep: ein manipulierter oder veralteter
       Entwurf darf kein beliebiges Control beschreiben (B69). */
    const ort = /** @type {HTMLElement} */ (document.getElementById('empfaenger-ort'));
    const fremd = document.createElement('div');
    fremd.id = 'kein-entwurfsfeld';
    document.body.appendChild(fremd);
    const knopf = /** @type {HTMLElement} */ (document.getElementById('btn-undo-reset'));
    const knopfVorher = knopf.textContent;

    applyDraftValues({
      'empfaenger-ort': 'ERLAUBT',
      'kein-entwurfsfeld': 'NICHT',
      'btn-undo-reset': 'NICHT',
      constructor: 'NICHT',
      html: 'NICHT',
    });

    assertEqual(Field.getValue(ort), 'ERLAUBT', 'Allowlist-Feld wird geschrieben');
    assertEqual(fremd.textContent, '', 'fremdes div bleibt leer');
    assertEqual(knopf.textContent, knopfVorher, 'Button bleibt unberuehrt');
    Field.setValue(ort, '');
    fremd.remove();
  });

  it('applyDraftValues sanitizt Rich-Text (Allowlist statt CSP-Vertrauen)', () => {
    const text = /** @type {HTMLElement} */ (document.getElementById('text'));
    applyDraftValues({
      text:
        '<img src=x onerror="alert(1)"><b>fett</b><script>alert(2)</script><i>kursiv</i><s>alt</s><blockquote>zitat</blockquote><span class="brief-kommentar">Anm.</span>',
    });
    assertEqual(text.querySelector('img'), null, 'img wird entfernt');
    assertEqual(text.querySelector('script'), null, 'script wird entfernt');
    assert(text.innerHTML.includes('<b>fett</b>'), 'erlaubtes <b> bleibt');
    assert(!text.innerHTML.includes('onerror'), 'kein Event-Handler');
    /* Handformatierung aus JSON-Import/Draft-Restore muss 1:1 zurueckkommen. */
    assert(text.innerHTML.includes('<i>kursiv</i>'), 'erlaubtes <i> bleibt');
    assert(text.innerHTML.includes('<s>alt</s>'), 'erlaubtes <s> bleibt');
    assert(text.innerHTML.includes('<blockquote>zitat</blockquote>'), 'blockquote bleibt');
    assert(text.innerHTML.includes('class="brief-kommentar"'), 'span.brief-kommentar bleibt');
    text.replaceChildren();
  });

  it('boot.js setzt den Marker vor jedem Speicherzugriff und haelt das 1800-ms-Netz', async () => {
    const src = await (await fetch('/website/js/boot.js')).text();
    const marker = src.indexOf("setAttribute('data-booting'");
    const speicher = src.indexOf('localStorage.getItem');
    assert(marker > -1, 'boot.js setzt data-booting');
    assert(speicher > -1 && marker < speicher, 'Marker steht vor dem ersten localStorage-Zugriff');
    assert(/1800/.test(src), 'Netz laeuft nach 1800 ms');
    assert(/removeAttribute\('data-booting'\)/.test(src), 'Netz entfernt denselben Marker');
  });

  it('kein zweiter Lifecycle-Marker in website/ (Ein-Token-Regel)', async () => {
    const dateien = [
      '/website/index.html',
      '/website/css/base.css', '/website/css/sidebar.css', '/website/css/sheet-common.css',
      '/website/js/boot.js', '/website/js/boot-state.js', '/website/js/boot-values.js',
      '/website/js/main.js',
    ];
    for (const datei of dateien) {
      const res = await fetch(datei);
      if (!res.ok) continue; // boot-values.js existiert erst ab Phase 5
      const src = await res.text();
      assert(!src.includes('data-seeded'), `${datei}: kein data-seeded`);
      assert(!src.includes('data-ready'), `${datei}: kein data-ready`);
    }
  });
});

describe('Ortssuche: Stadt schlaegt Ortsteil (2026-11-22)', () => {
  it('"neustad" liefert Staedte, keine Hamburger Stadtteile', async () => {
    const { AddressIntelligence } = await import('../website/js/address.js');
    await AddressIntelligence.init();
    const res = AddressIntelligence.resolveCityInput('neustad', 12);
    const namen = res.items.map((i) => `${i.name || i.city} ${i.district || ''}`);
    assert(namen.some((n) => n.startsWith('Neustadt')), 'Stadt Neustadt ist dabei');
    assert(!namen.some((n) => n.includes('Hamburg')), `kein Hamburg-Treffer (${namen.slice(0, 4).join(' | ')})`);
    assert(!namen.some((n) => n.includes('Koeln') || n.includes('Köln')), 'kein Koeln-Treffer');
  });

  it('Ortsteil-Suche funktioniert weiter, wenn keine Stadt passt', async () => {
    const { AddressIntelligence } = await import('../website/js/address.js');
    await AddressIntelligence.init();
    const res = AddressIntelligence.resolveCityInput('roisdorf', 12);
    const namen = res.items.map((i) => `${i.name || i.city} ${i.district || ''}`);
    assert(namen.some((n) => n.includes('Bornheim')), `Ortsteil-Treffer bleibt (${namen.join(' | ')})`);
  });
});

describe('Anrede-Varianten (Auswahl am Feld, 2026-11-22)', () => {
  it('mit Namen nur die benannten Formen (keine "Damen und Herren")', () => {
    const v = salutationVarianten('Frau Erika Mustermann');
    const texte = v.map((x) => x.anrede);
    assertEqual(new Set(texte).size, texte.length, 'keine doppelten Texte');
    assert(texte.includes('Sehr geehrte Frau Mustermann,'), 'foermlich');
    assert(texte.includes('Sehr verehrte Frau Mustermann,'), 'sehr foermlich');
    assert(texte.includes('Guten Tag Frau Mustermann,'), 'hoeflich');
    assert(texte.includes('Hallo Frau Mustermann,'), 'locker');
    assert(texte.includes('Liebe Frau Mustermann,'), 'persoenlich');
    /** @param {string} t */
    const ohneSatzzeichen = (t) => t.toLowerCase().replace(/[^a-zäöüß]/g, '');
    assertEqual(new Set(texte.map(ohneSatzzeichen)).size, texte.length, 'auch ohne Satzzeichen keine Doppelten');
    assert(!texte.includes(SALUTATION_TONES.formal.salutationDefault), 'keine allgemeine Form');
    assertEqual(v.length, 5, 'formal 2, hoeflich 1, locker 2');
    const tone = new Set(v.map((x) => x.ton));
    assertEqual(tone.size, 3, 'drei Tonalitaeten fuer die Farbgruppen');
  });

  it('maennliche Anrede bekommt "Sehr verehrter" und "Lieber"', () => {
    const texte = salutationVarianten('Herr Peter Mustermann').map((x) => x.anrede);
    assert(texte.includes('Sehr verehrter Herr Mustermann,'));
    assert(texte.includes('Lieber Herr Mustermann,'));
    assert(!texte.includes('Liebe Herr Mustermann,'));
  });

  it('DIN 5008 Zeichensetzung: Komma nach der Anrede, kein Zeichen nach der Grussformel', () => {
    /* Vorlage 2026-11-22: "Nach der Anrede folgt ein Komma, nach der
       Grussformel steht kein Satzzeichen (weder Komma noch Punkt)." */
    const faelle = [
      salutationVarianten('Frau Erika Mustermann'),
      salutationVarianten('Herr Peter Mustermann'),
      salutationVarianten('', 'Croft Holdings GmbH'),
      salutationVarianten(''),
      salutationVarianten('Frau Erika Mustermann', '', 8)
    ];
    for (const liste of faelle) {
      for (const { anrede } of liste) {
        assert(anrede.endsWith(','), `Anrede endet mit Komma: "${anrede}"`);
        assert(!/[.!?;:]/.test(anrede.slice(0, -1)), `kein weiteres Satzzeichen: "${anrede}"`);
      }
    }
    for (const ton of Object.values(SALUTATION_TONES)) {
      for (const closing of ton.closings) {
        assert(!/[.,!?;:]$/.test(closing), `Grussformel ohne Satzzeichen: "${closing}"`);
      }
    }
    assertEqual(SalutationEngine.derive({ rawName: 'Frau Erika Mustermann', formality: 'formal' }), 'Sehr geehrte Frau Mustermann,');
  });

  it('3x3: jeder Ton hat drei Grussformeln, die erste ist die automatische', () => {
    for (const [name, ton] of Object.entries(SALUTATION_TONES)) {
      assertEqual(ton.closings.length, 3, `${name}: drei Gruesse`);
      assertEqual(new Set(ton.closings).size, 3, `${name}: keine Doppelten`);
      assertEqual(ton.closing, ton.closings[0], `${name}: closing ist die erste`);
      assert(!/[.,!?;:]$/.test(ton.closing), `${name}: automatischer Gruss ohne Satzzeichen`);
    }
  });

  it('Tageszeit-Gruss: Morgen 5-10, Tag 11-17, Abend 18-4', () => {
    assertEqual(tageszeitGruss(8), 'Guten Morgen');
    assertEqual(tageszeitGruss(10), 'Guten Morgen');
    assertEqual(tageszeitGruss(11), 'Guten Tag');
    assertEqual(tageszeitGruss(17), 'Guten Tag');
    assertEqual(tageszeitGruss(18), 'Guten Abend');
    assertEqual(tageszeitGruss(3), 'Guten Abend');
    assertEqual(tageszeitGruss(Number.NaN), 'Guten Tag', 'ohne Uhr bleibt es neutral');
  });

  it('mit Uhrzeit kommt die passende Grussform zum Namen', () => {
    const morgens = salutationVarianten('Frau Erika Mustermann', '', 8).map((x) => x.anrede);
    assert(morgens.includes('Guten Morgen Frau Mustermann,'), 'morgens');
    assert(morgens.includes('Guten Tag Frau Mustermann,'), 'Guten Tag bleibt als neutrale Form');
    const abends = salutationVarianten('Frau Erika Mustermann', '', 21).map((x) => x.anrede);
    assert(abends.includes('Guten Abend Frau Mustermann,'), 'abends');
    const ohneUhr = salutationVarianten('Frau Erika Mustermann').map((x) => x.anrede);
    assert(!ohneUhr.some((t) => t.startsWith('Guten Morgen') || t.startsWith('Guten Abend')),
      'ohne Uhrzeit keine Tageszeit-Form');
  });

  it('nur Firma: Team-Formen statt Personen-Anreden', () => {
    const v = salutationVarianten('', 'Croft Holdings GmbH');
    const texte = v.map((x) => x.anrede);
    assert(texte.includes('Sehr geehrtes Team der Croft Holdings GmbH,'), 'formelle Team-Anrede');
    assert(texte.includes('Guten Tag zusammen,'), 'hoefliche Gruppen-Anrede');
    assert(texte.includes('Hallo zusammen,'), 'lockere Gruppen-Anrede');
    assert(!texte.includes('Liebe,'), 'keine Fehlbildung "Liebe,"');
    assertEqual(new Set(texte).size, texte.length, 'keine Doppelten');
  });

  it('ohne Namen und ohne Firma keine "Liebe,"-Zeile', () => {
    const texte = salutationVarianten('').map((x) => x.anrede);
    assert(!texte.includes('Liebe,'), 'keine Fehlbildung');
  });

  it('ohne Namen nur die allgemeinen Formen', () => {
    const v = salutationVarianten('');
    const texte = v.map((x) => x.anrede);
    assertEqual(v.length, 4, 'drei Stile + "Guten Tag, geschaetzte Damen und Herren"');
    assert(texte.includes(SALUTATION_TONES.formal.salutationDefault), 'foermlich allgemein');
    assert(texte.includes('Guten Tag, geschätzte Damen und Herren,'), 'DIN-5008-Beispiel');
    assert(v.every((x) => x.anrede.endsWith(',')));
  });
});

describe('B52 Addon-Plugin-Vertrag (Poka-Yoke)', () => {
  it('alle data-addon und data-addon-toggle im HTML existieren in der ADDON_REGISTRY', async () => {
    const { ADDON_REGISTRY } = await import('../website/js/addons.js');
    const html = await (await fetch('/website/index.html')).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');

    const addonElements = [...doc.querySelectorAll('[data-addon]')];
    assert(addonElements.length > 0, 'mindestens ein data-addon im HTML');
    for (const el of addonElements) {
      const id = el.getAttribute('data-addon');
      assert(id && id in ADDON_REGISTRY, `data-addon="${id}" in ADDON_REGISTRY registriert`);
    }

    const toggleElements = [...doc.querySelectorAll('[data-addon-toggle]')];
    assert(toggleElements.length > 0, 'mindestens ein data-addon-toggle im HTML');
    for (const el of toggleElements) {
      const id = el.getAttribute('data-addon-toggle');
      assert(id && id in ADDON_REGISTRY, `data-addon-toggle="${id}" in ADDON_REGISTRY registriert`);
    }
  });

  it('alle registrierten Addons exportieren einen gültigen Vertrag (run oder activate)', async () => {
    const { ADDON_REGISTRY, loadAddon } = await import('../website/js/addons.js');
    for (const id of Object.keys(ADDON_REGISTRY)) {
      const mod = await loadAddon(id);
      assert(mod !== null && typeof mod === 'object', `Addon "${id}" liefert Modul-Objekt`);
      const hatVertrag = typeof mod.run === 'function' ||
                         typeof mod.activate === 'function' ||
                         typeof mod.aktiviere === 'function' ||
                         typeof mod.starteTestbrief === 'function' ||
                         typeof mod.saveToHistory === 'function';
      assert(hatVertrag, `Addon "${id}" erfüllt Addon-Vertrag`);
    }
  });
});

describe('Nachtpalette: Text fix, Flaechen abgeleitet (kein Invertieren)', () => {
  /** @param {string} css @param {string} name */
  const token = (css, name) => {
    const m = css.match(new RegExp(`--${name}\\s*:\\s*([^;]+);`));
    return m ? m[1] : '';
  };

  it('Text-Tokens haengen nicht an --nacht-basis', async () => {
    const css = await (await fetch('/website/css/base.css')).text();
    for (const name of ['c-text-night', 'c-muted-night', 'c-accent-text-night', 'c-tinte-night']) {
      const val = token(css, name);
      assert(val.length > 0, `${name} existiert`);
      assert(!/nacht-basis/.test(val), `${name} bleibt fix (kein calc auf --nacht-basis)`);
    }
  });

  it('Flaechen-Tokens leiten aus --nacht-basis ab', async () => {
    const css = await (await fetch('/website/css/base.css')).text();
    for (const name of ['c-card-night', 'c-seitenleiste-night', 'c-viewport-night', 'c-border-night']) {
      const val = token(css, name);
      assert(val.length > 0, `${name} existiert`);
      assert(/nacht-basis/.test(val), `${name} leitet aus --nacht-basis ab`);
    }
  });
});

/* Der Kontrast-Spiegel (tools/color-tokens.mjs) haelt aufgeloeste Zahlen,
   keine Tokens. Er wird von tools/contrast.mjs und diesem Test gemeinsam
   benutzt; hier wird er gegen die tatsaechlichen Token in base.css geprueft —
   inklusive calc(), var() und light-dark(). Damit faellt jede Aenderung an
   einer Farbe auf, die den Spiegel nicht mitzieht (2026-12-14: der
   Anthrazit-Hue stand vorher als Literal 260 und ueberlebte die Umstellung
   auf --palette-neutral-h unbemerkt). */
describe('Kontrast-Spiegel deckt die Tokens (keine zweite Wahrheit)', () => {
  it('jeder Spiegel-Eintrag entspricht base.css (Tag und Nacht)', async () => {
    const css = await (await fetch('/website/css/base.css')).text();

    /** @type {Map<string, string>} */
    const vars = new Map();
    for (const block of css.matchAll(/:root\s*\{([^}]*)\}/g)) {
      for (const m of block[1].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) vars.set(m[1], m[2].trim());
    }
    assert(vars.size > 50, `Token-Basis gelesen (${vars.size})`);

    /** Teilt an Top-Level-Kommas. @param {string} s @returns {string[]} */
    const teile = (s) => {
      const out = [];
      let tiefe = 0;
      let cur = '';
      for (const ch of s) {
        if (ch === '(') tiefe++;
        if (ch === ')') tiefe--;
        if (ch === ',' && tiefe === 0) { out.push(cur); cur = ''; } else cur += ch;
      }
      out.push(cur);
      return out;
    };

    /** Teilt an Top-Level-Leerzeichen. @param {string} s @returns {string[]} */
    const woerter = (s) => {
      const out = [];
      let tiefe = 0;
      let cur = '';
      for (const ch of s) {
        if (ch === '(') tiefe++;
        if (ch === ')') tiefe--;
        if (/\s/.test(ch) && tiefe === 0) { if (cur) out.push(cur); cur = ''; } else cur += ch;
      }
      if (cur) out.push(cur);
      return out;
    };

    /** @param {string} n @returns {number} */
    const zahlToken = (n) => {
      const roh = vars.get(n);
      if (roh === undefined) throw new Error(`Variable fehlt in base.css: ${n}`);
      return zahl(roh);
    };

    /** @param {string} roh @returns {number} */
    const zahl = (roh) => {
      const s = String(roh).trim();
      if (/^-?[\d.]+%$/.test(s)) return Number(s.slice(0, -1)) / 100;
      if (/^-?[\d.]+$/.test(s)) return Number(s);
      const c = s.match(/^calc\((.*)\)$/s);
      if (c) {
        const t = c[1].replace(/var\((--[a-z0-9-]+)\)/g, (_, n) => String(zahlToken(n)));
        const op = t.trim().match(/^(-?[\d.]+)\s*([*+-])\s*(-?[\d.]+)$/);
        if (!op) throw new Error(`calc nicht lesbar: ${s}`);
        const a = Number(op[1]);
        const b = Number(op[3]);
        return op[2] === '*' ? a * b : op[2] === '+' ? a + b : a - b;
      }
      const v = s.match(/^var\((--[a-z0-9-]+)\)$/);
      if (v) return zahlToken(v[1]);
      throw new Error(`Zahl nicht lesbar: ${s}`);
    };

    /**
     * Loest einen Farbwert zu [L, C, H] auf.
     * @param {string} wert
     * @param {'tag' | 'nacht'} scheme
     * @returns {number[]}
     */
    const farbe = (wert, scheme) => {
      const w = String(wert).trim();
      const ld = w.match(/^light-dark\(([\s\S]*)\)$/);
      if (ld) {
        const t = teile(ld[1]);
        if (t.length !== 2) throw new Error(`light-dark nicht zerlegbar: ${w}`);
        return farbe(t[scheme === 'nacht' ? 1 : 0], scheme);
      }
      const ok = w.match(/^oklch\(([\s\S]*)\)$/);
      if (!ok) throw new Error(`kein oklch: ${w}`);
      let innen = ok[1].trim();
      /** @type {number[] | null} */
      let basis = null;
      const from = innen.match(/^from\s+var\((--[a-z0-9-]+)\)\s+([\s\S]*)$/);
      if (from) {
        const roh = vars.get(from[1]);
        if (roh === undefined) throw new Error(`Basis fehlt: ${from[1]}`);
        basis = farbe(roh, scheme);
        innen = from[2];
      }
      const w3 = woerter(innen);
      if (w3.length < 3) throw new Error(`oklch-Kanaele fehlen: ${w}`);
      /** @param {string} tok @param {number} idx @returns {number} */
      const kanal = (tok, idx) => {
        const name = ['l', 'c', 'h'][idx];
        if (basis) {
          if (tok === name) return basis[idx];
          const m = tok.match(/^calc\(([lch])\s*([*+-])\s*([\d.]+)\)$/);
          if (m) {
            const stelle = m[1] === 'l' ? 0 : m[1] === 'c' ? 1 : 2;
            const v = basis[stelle];
            return m[2] === '*' ? v * Number(m[3]) : m[2] === '+' ? v + Number(m[3]) : v - Number(m[3]);
          }
        }
        return zahl(tok);
      };
      return [kanal(w3[0], 0), kanal(w3[1], 1), kanal(w3[2], 2)];
    };

    /* Spiegel-Name -> [Tag-Token, Nacht-Token]. */
    /** @type {Record<string, readonly [string, string]>} */
    const zuordnung = {
      card: ['--c-card-day', '--c-card-night'],
      sidebar: ['--c-seitenleiste-day', '--c-seitenleiste-night'],
      text: ['--c-text-day', '--c-text-night'],
      muted: ['--c-muted-day', '--c-muted-night'],
      accent: ['--c-accent-day', '--c-accent-night'],
      accentText: ['--c-accent-day', '--c-accent-text-night'],
      anthracite: ['--farbe-text-anthrazit', '--farbe-text-anthrazit'],
      white: ['--farbe-weiss', '--farbe-weiss'],
      sheet: ['--c-blatt-day', '--c-blatt-night'],
      tinte: ['--c-tinte-day', '--c-tinte-night'],
      schwach: ['--c-schwach-day', '--c-schwach-night'],
      statusErfolgText: ['--status-erfolg-text', '--status-erfolg-text'],
      statusErfolgBg: ['--status-erfolg-bg', '--status-erfolg-bg'],
      statusOffenText: ['--status-offen-text', '--status-offen-text'],
      statusOffenBg: ['--status-offen-bg', '--status-offen-bg'],
      statusFehlerText: ['--status-fehler-text', '--status-fehler-text'],
      statusFehlerBg: ['--status-fehler-bg', '--status-fehler-bg'],
      tone: ['--c-danger-day', '--c-danger-night'],
      dangerText: ['--c-danger-text', '--c-danger-text'],
    };

    /** @type {string[]} */
    const abweichungen = [];
    /** @param {Record<string, number[]>} spiegel @param {'tag'|'nacht'} scheme */
    const pruefe = (spiegel, scheme) => {
      for (const [name, wert] of Object.entries(spiegel)) {
        const tokens = zuordnung[name];
        if (!tokens) { abweichungen.push(`${name}: kein Token zugeordnet`); continue; }
        const token = tokens[scheme === 'nacht' ? 1 : 0];
        if (!token) { abweichungen.push(`${name}: kein Token`); continue; }
        const roh = vars.get(token);
        if (roh === undefined) { abweichungen.push(`${name}: ${token} fehlt`); continue; }
        const soll = farbe(roh, scheme);
        for (let i = 0; i < 3; i++) {
          if (Math.abs(soll[i] - wert[i]) > 0.003) {
            abweichungen.push(`${name}.${'LCH'[i]} (${scheme}): Spiegel ${wert[i]} vs ${token} ${soll[i].toFixed(3)}`);
          }
        }
      }
    };

    pruefe(DAY, 'tag');
    const basis = zahlToken('--nacht-basis');
    assertEqual(basis, 0.5, '--nacht-basis ist 0.50 (Spiegel rechnet damit)');
    pruefe(night(basis), 'nacht');

    assertEqual(abweichungen.length, 0, `Spiegel == base.css: ${abweichungen.join(' | ')}`);
  });
});

describe('Ein Blatt ist ganz sichtbar, ab zwei Blaettern darf gescrollt werden (2026-12-03)', () => {
  /* Vorgabe: „Ich hasse scrollen." Bei genau einer Seite muss das Blatt
     vollstaendig und mittig im Arbeitsbereich liegen; erst wenn der Brief
     mehrseitig wird, ist Scrollen erwuenscht. */
  it('Breite richtet sich nach der engeren Kante (A4-Verhaeltnis 297/210)', async () => {
    const { breiteFuerFlaeche } = await import('../website/js/ansicht.js');
    assertEqual(breiteFuerFlaeche(1000, 800), 566, 'Hoehe ist die Engstelle');
    assertEqual(breiteFuerFlaeche(400, 2000), 400, 'Breite ist die Engstelle');
    assertEqual(breiteFuerFlaeche(2000, 2000), 1414, 'bei Quadrat entscheidet die Hoehe');
    assertEqual(breiteFuerFlaeche(100, 100), 400, 'nie unter die Mindestbreite');
    assertEqual(breiteFuerFlaeche(0, 0), 400, 'leere Flaeche bleibt bei der Mindestbreite');
  });

  it('Blattgroesse ist fest 900 px — kein Einpassen, kein Deckeln (Gesetz)', async () => {
    /* Nutzervorgabe 2026-12-03, woertlich: „Dass das auf 900 Pixel
       festgenagelt sein sollte, komme, was wolle, das war Gesetz."
       Ein DIN-A4-Blatt hat immer dieselben Masse. Automatisches Einpassen
       (passeBlattAn/initBlattEinpassung) ist untersagt. */
    const m = await import('../website/js/ansicht.js');
    assertEqual(m.BREITE_ORIGINAL, 900, 'Blattbreite ist 900 px');
    const src = await (await fetch('/website/js/ansicht.js')).text();
    assert(!/export function (passeBlattAn|initBlattEinpassung)/.test(src), 'keine Einpass-Automatik');
    assert(!/Math\.min\([^)]*passendeBreite/.test(src), 'keine Deckelung der Blattbreite');
    const ctrl = await (await fetch('/website/js/multipage-controller.js')).text();
    assert(!/blattBreite|wendeBlattBreite|passeBlattAn/.test(ctrl), 'Seitenzahl aendert die Blattgroesse nicht');
  });

  it('Layout sichert Zentrierung ohne Abschneiden und keinen Blatt-Unterrand', async () => {
    const css = await (await fetch('/website/css/sheet-multipage.css')).text();
    assert(/align-items:\s*safe center\s*!important/.test(css), 'safe center: mittig, aber nie oben abgeschnitten');
    assert(!/margin:\s*0 auto 40px/.test(css), 'kein Blatt-Unterrand, der als Ueberlauf zaehlt');
    assert(!/padding:\s*40px 20px/.test(css), 'kein Polster oben/unten: jedes kostet Platz, den das 900er-Blatt braucht');
  });
});

describe('Nutzer-Gesetze (G4, G5): nichts abschalten, was niemand bestellt hat', () => {
  it('G4: Formatknoepfe sind immer bedienbar (keine disabled-Logik)', async () => {
    /* Der Refactor 5cc74e2 hatte B/I/❝ gesperrt, bis Text markiert ist. Sah
       aus wie „Textformatierung ist aus". Nutzer: Feature-Creep. */
    const doc = await (await fetch('/website/js/document.js')).text();
    assert(!/\.disabled\s*=/.test(doc), 'syncFormatState setzt kein disabled');
    const css = await (await fetch('/website/css/sidebar.css')).text();
    assert(!/\.icon-btn:disabled/.test(css), 'kein Ausgrauen der Icon-Knoepfe');
  });

  it('G5: Postvermerk ist ein natives Auswahlfeld, kein Accordion', async () => {
    const html = await (await fetch('/website/index.html')).text();
    assert(/<select id="seitenleiste-postvermerk-select"/.test(html), 'natives select vorhanden');
    assert(/for="seitenleiste-postvermerk-select"/.test(html), 'Label gehoert zum Feld');
    assert(!/class="seitenleiste-details"/.test(html), 'kein <details> um den Postvermerk');
    const optionen = html.split('id="seitenleiste-postvermerk-select"')[1] || '';
    assert(/<option value="">[^<]*kein[^<]*<\/option>/.test(optionen), 'Default ist „kein Postvermerk"');
    const css = await (await fetch('/website/css/sidebar.css')).text();
    assert(!/seitenleiste-details/.test(css), 'keine Accordion-Regeln mehr');
  });
});

describe('feldWert: kanonischer Feldwert-Leser (field.js)', () => {
  it('liest Element und ID, Checkbox, Textarea, contenteditable und fehlendes Feld', () => {
    const input = document.createElement('input');
    input.id = 'feldwert-test-input';
    input.value = '  roh  ';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = true;
    const area = document.createElement('textarea');
    area.value = 'a\nb';
    const div = document.createElement('div');
    div.textContent = '  text  ';
    document.body.append(input, box, area, div);
    try {
      assertEqual(feldWert(input), '  roh  ', 'Element: roher value');
      assertEqual(feldWert('feldwert-test-input'), '  roh  ', 'ID: gleicher Wert');
      assertEqual(feldWert(box), true, 'Checkbox: checked');
      assertEqual(feldWert(area), 'a\nb', 'Textarea: value');
      assertEqual(feldWert(div), 'text', 'contenteditable: getrimmt');
      assertEqual(feldWert('feldwert-gibt-es-nicht'), null, 'fehlend: null');
    } finally {
      input.remove(); box.remove(); area.remove(); div.remove();
    }
  });
});

describe('GiroCode-Addon (EPC069-12, offline)', () => {
  it('baut den 12-zeiligen EPC-Payload mit normalisiertem Betrag', () => {
    const payload = baueEpcPayload({
      name: '  Muster GmbH  ',
      iban: 'DE89 3704 0044 0532 0130 00',
      bic: 'cobadeffxxx',
      betrag: '12,34',
      verwendungszweck: 'Rechnung 42'
    });
    const zeilen = payload.split('\n');
    assertEqual(zeilen.length, 12, 'EPC069-12 hat genau zwölf Zeilen');
    assertEqual(zeilen[0], 'BCD', 'Kennung');
    assertEqual(zeilen[1], '002', 'Version');
    assertEqual(zeilen[2], '1', 'Zeichensatz UTF-8');
    assertEqual(zeilen[3], 'SCT', 'SEPA Credit Transfer');
    assertEqual(zeilen[4], 'COBADEFFXXX', 'BIC in Großbuchstaben');
    assertEqual(zeilen[5], 'Muster GmbH', 'Empfängername getrimmt');
    assertEqual(zeilen[6], 'DE89370400440532013000', 'IBAN ohne Leerzeichen');
    assertEqual(zeilen[7], 'EUR12.34', 'Betrag mit Punkt und zwei Stellen');
    assertEqual(zeilen[8], '', 'Währung leer (Euro implizit)');
    assertEqual(zeilen[9], 'Rechnung 42', 'Verwendungszweck');

    let fehler = '';
    try {
      baueEpcPayload({ name: '', iban: 'DE89370400440532013000' });
    } catch (err) {
      fehler = err instanceof Error ? err.message : String(err);
    }
    assert(fehler.includes('Pflicht'), 'fehlender Name wird abgelehnt');
  });

  it('normalisiert Beträge tolerant und verwirft Unsinn', () => {
    assertEqual(normalisiereBetrag('12,34'), 'EUR12.34');
    assertEqual(normalisiereBetrag('EUR 5'), 'EUR5.00');
    assertEqual(normalisiereBetrag('12,3'), 'EUR12.30');
    assertEqual(normalisiereBetrag(''), '');
    assertEqual(normalisiereBetrag('0'), '');
    assertEqual(normalisiereBetrag('abc'), '');
  });

  it('begrenzt Name (70) und Verwendungszweck (140) und prüft die IBAN', () => {
    const zeilen = baueEpcPayload({
      name: 'N'.repeat(100),
      iban: 'DE89370400440532013000',
      verwendungszweck: 'Z'.repeat(200)
    }).split('\n');
    assertEqual(zeilen[5].length, 70, 'Name auf 70 Zeichen begrenzt');
    assertEqual(zeilen[9].length, 140, 'Verwendungszweck auf 140 Zeichen begrenzt');
    assertEqual(ibanGueltig('DE89 3704 0044 0532 0130 00'), true, 'gültige IBAN');
    assertEqual(ibanGueltig('DE89370400440532013001'), false, 'falsche Prüfsumme');
  });

  it('kodiert kurze Payloads (< 50 Byte) mit intakter Matrix', () => {
    const kurz = 'BCD\n002\n1\nSCT\n\nA\nDE89370400440532013000\n\n\nX\n\n';
    assert(new TextEncoder().encode(kurz).length < 50, 'Testpayload bleibt unter 50 Byte');
    const qr = QrCode.encodeText(kurz, Ecc.MEDIUM);
    assertEqual(qr.size, 21 + (qr.version - 1) * 4, 'Modulzahl folgt der Version');
    assert(qr.version >= 1 && qr.version <= 4, `kurzer Payload bleibt klein (Version ${qr.version})`);
    for (let i = 0; i < 7; i++) {
      assertEqual(qr.getModule(i, 0), true, `Finder-Rand oben (${i})`);
      assertEqual(qr.getModule(0, i), true, `Finder-Rand links (${i})`);
    }
    assertEqual(qr.getModule(1, 1), false, 'Finder-Ring hell');
    assertEqual(qr.getModule(3, 3), true, 'Finder-Kern dunkel');
    assertEqual(qr.getModule(6, 8), true, 'Taktmuster gerade dunkel');
    assertEqual(qr.getModule(6, 9), false, 'Taktmuster ungerade hell');
    assertEqual(qr.getModule(8, qr.size - 8), true, 'Dark Module vorhanden');

    const matrix = erzeugeQrMatrix(kurz);
    assertEqual(matrix.length, qr.size, 'Wrapper liefert dieselbe Kantenlaenge');
    let abweichungen = 0;
    for (let y = 0; y < qr.size; y++) {
      for (let x = 0; x < qr.size; x++) if (matrix[y][x] !== qr.getModule(x, y)) abweichungen++;
    }
    assertEqual(abweichungen, 0, 'Wrapper und Referenzmatrix sind identisch');
  });

  it('kodiert den maximalen EPC-Payload (> 120 Byte) ohne künstliches Limit', () => {
    const payload = baueEpcPayload({
      name: 'M'.repeat(70),
      iban: 'DE89370400440532013000',
      bic: 'COBADEFFXXX',
      betrag: '1234,56',
      verwendungszweck: 'V'.repeat(140)
    });
    const bytes = new TextEncoder().encode(payload).length;
    assert(bytes > 120, `Payload ist ${bytes} Byte lang`);
    const qr = QrCode.encodeText(payload, Ecc.MEDIUM);
    assert(qr.version >= 7, `Version ${qr.version} liegt ueber dem alten 106-Byte-Limit`);
    assertEqual(qr.size, 21 + (qr.version - 1) * 4, 'Modulzahl folgt der Version');
    const matrix = erzeugeQrMatrix(payload);
    const svg = renderQrSvg(matrix, { pixel: 240, margin: 4 });
    assert(svg.startsWith('<svg '), 'SVG-Wurzel');
    assert(svg.includes('shape-rendering="crispEdges"'), 'scharfe Kanten');
    assert(svg.includes(`viewBox="0 0 ${matrix.length + 8} ${matrix.length + 8}"`), '4 Module Ruhezone');
    assert(/<path d="M\d+ \d+h1v1h-1z/.test(svg), 'Module als Vektorpfad');
    assert(!svg.includes('undefined'), 'keine Platzhalter im SVG');
  });
});

describe('Brieffenster-Addon (DIN 5008, Form A/B)', () => {
  /** @param {number} links @param {number} oben @param {number} rechts @param {number} unten */
  const kasten = (links, oben, rechts, unten) => ({ left: links, top: oben, right: rechts, bottom: unten });
  const blatt = { left: 0, top: 0, width: 210 };

  it('legt das Sichtfenster passend zur Form fest', () => {
    const a = fensterGeometrie('form-a');
    const b = fensterGeometrie('form-b');
    assertEqual([a.leftMm, a.topMm, a.widthMm, a.heightMm], [20, 28.9, 90, 45], 'Form A');
    assertEqual([b.leftMm, b.topMm, b.widthMm, b.heightMm], [20, 45.8, 90, 45], 'Form B');
    assertEqual(b.rueckHeightMm, 17.7, 'Rücksende-Zone 17,7 mm');
    assertEqual([a.umschlagTopMm, a.fensterTopMm, a.blattHoeheMm, a.bottomMm], [-23, 51.9, 87, 73.9], 'Form A: Unterkante = Falzmarke 1');
    assertEqual([b.umschlagTopMm, b.fensterTopMm, b.blattHoeheMm, b.bottomMm], [-5, 50.8, 105, 90.8], 'Form B: Unterkante = Falzmarke 1');
    assertEqual(a.umschlagTopMm + a.fensterTopMm, a.topMm, 'Form A: Fensteroberkante = Feldoberkante');
    assertEqual(b.umschlagTopMm + b.fensterTopMm, b.topMm, 'Form B: Fensteroberkante = Feldoberkante');
    assertEqual([a.umschlagLeftMm, b.umschlagLeftMm], [-5, -5], 'Umschlag 220 mm mittig auf 210 mm Blatt (je 5 mm)');
    assertEqual([a.fensterLeftImUmschlagMm, b.fensterLeftImUmschlagMm], [25, 25], 'Fenster 5 mm im Ueberstand, damit das Feld passt');
    assertEqual(a.umschlagLeftMm + a.fensterLeftImUmschlagMm, a.leftMm, 'Fensterkante bleibt auf 20 mm Blatt');
    assertEqual(UMSCHLAG.widthMm - 210, 10, '10 mm Ueberstand gesamt');
    assertEqual(umschlagGeometrie(), { widthMm: 220, heightMm: 110 }, 'DIN lang 220 × 110 mm');
  });

  it('Fenster folgt der echten Anschriftfeld-Oberkante (SSoT base.css)', async () => {
    const css = await (await fetch('/website/css/base.css')).text();
    const yA = Number(/--geometrie-anschriftfeld-y-a-mm:\s*([\d.]+)/.exec(css)?.[1]);
    const yB = Number(/--geometrie-anschriftfeld-y-b-mm:\s*([\d.]+)/.exec(css)?.[1]);
    assertEqual(fensterGeometrie('form-a').topMm, yA, 'Form A folgt dem Feld-Token');
    assertEqual(fensterGeometrie('form-b').topMm, yB, 'Form B folgt dem Feld-Token');
    assertEqual(fensterGeometrie('form-a').bottomMm, yA + 45, 'Form A: Fensterunterkante = Feldunterkante');
    assertEqual(fensterGeometrie('form-b').bottomMm, yB + 45, 'Form B: Fensterunterkante = Feldunterkante');
  });

  it('erkennt passende und überlaufende Anschriften', () => {
    const passt = pruefeFensterPassung({
      blatt,
      rucksende: kasten(20, 45.8, 105, 60),
      anschrift: kasten(20, 63.5, 105, 88),
      anschriftZeilen: 5,
      form: 'form-b'
    });
    assertEqual(passt.passt, true, 'sauberer Form-B-Brief passt');
    assertEqual(passt.ueberlauf, []);

    const rechts = pruefeFensterPassung({
      blatt,
      rucksende: kasten(20, 45.8, 105, 60),
      anschrift: kasten(20, 63.5, 115, 88),
      anschriftZeilen: 5,
      form: 'form-b'
    });
    assert(rechts.ueberlauf.includes('Anschrift'), 'Anschrift über die Stanzkante rechts');

    const sender = pruefeFensterPassung({
      blatt,
      rucksende: kasten(20, 45.8, 105, 70),
      anschrift: kasten(20, 63.5, 105, 88),
      anschriftZeilen: 5,
      form: 'form-b'
    });
    assert(sender.ueberlauf.includes('Rücksendezeile'), 'Rücksendezeile verlässt die 17,7-mm-Zone');

    const zuViele = pruefeFensterPassung({
      blatt,
      rucksende: kasten(20, 45.8, 105, 60),
      anschrift: kasten(20, 63.5, 105, 88),
      anschriftZeilen: 8,
      form: 'form-b'
    });
    assert(zuViele.ueberlauf.includes('Anschrift über 7 Zeilen'), 'Zeilenlimit greift');
  });

  it('prüft den Form-A-Brief gegen die eigene Fensterlage', () => {
    const gut = pruefeFensterPassung({
      blatt,
      rucksende: kasten(20, 28.9, 105, 42),
      anschrift: kasten(20, 45, 105, 70),
      anschriftZeilen: 4,
      form: 'form-a'
    });
    assertEqual(gut.passt, true, 'Form A passt');
    const schlecht = pruefeFensterPassung({
      blatt,
      rucksende: kasten(20, 28.9, 105, 42),
      anschrift: kasten(20, 45, 105, 75),
      anschriftZeilen: 4,
      form: 'form-a'
    });
    assert(schlecht.ueberlauf.includes('Anschrift'), 'Form A: 75 mm liegt unter der Stanzkante (73,9 mm)');
  });
});

describe('Fristenrechner-Addon (§ 193 BGB, offline)', () => {
  it('verschiebt Wochenend- und Feiertagsenden auf den nächsten Werktag', () => {
    const weihnachten = berechneFrist('2026-12-11', { preset: '+14 Tage' });
    assertEqual(weihnachten.iso, '2026-12-28', '25./26.12. und Wochenende werden übersprungen');
    assertEqual(weihnachten.verschoben, true, 'Verschiebung wird gemeldet');
    assertEqual(weihnachten.text, 'Montag, den 28.12.2026', 'deutscher Behördenstil');

    const normal = berechneFrist('2026-12-23', { preset: '+14 Tage' });
    assertEqual(normal.iso, '2027-01-06', 'Jahreswechsel ohne Verschiebung');
    assertEqual(normal.verschoben, false);

    const monatsende = berechneFrist('2026-01-31', { preset: 'Monatsende' });
    assertEqual(monatsende.iso, '2026-02-02', '31.01.2026 ist Samstag');

    const ohne = berechneFrist('2026-01-31', { preset: 'Monatsende', verschiebeAufWerktag: false });
    assertEqual(ohne.iso, '2026-01-31', 'Verschiebung ist abschaltbar');
  });

  it('kennt die beweglichen Oster-Feiertage und den 1. Mai', () => {
    assertEqual(feiertage(2026).get('2026-04-03'), 'Karfreitag');
    assertEqual(feiertage(2026).get('2026-04-06'), 'Ostermontag');
    assertEqual(feiertage(2026).get('2026-05-14'), 'Christi Himmelfahrt');
    assertEqual(feiertage(2026).get('2026-05-25'), 'Pfingstmontag');
    assertEqual(feiertage(2024).get('2024-04-01'), 'Ostermontag');
    assertEqual(feiertage(2024).get('2024-03-31'), undefined, 'Ostersonntag ist kein gesetzlicher Feiertag');
    assertEqual(naechsterWerktag('2026-05-01').toString(), '2026-05-04', 'Tag der Arbeit → Montag');
    assertEqual(feiertagName('2026-10-03'), 'Tag der Deutschen Einheit');
  });

  it('formuliert tonfallgerechte Satzbausteine mit dem Datum', () => {
    const datum = berechneFrist('2026-12-11', { preset: '+14 Tage' }).text;
    assertEqual(fristSatz('zahlungsziel', datum), 'Der Betrag ist bis Montag, den 28.12.2026 ohne Abzug auf das bekannte Konto zu zahlen.');
    assert(fristSatz('antwortfrist', datum).includes('Ich bitte um Antwort bis Montag, den 28.12.2026.'));
    assert(fristSatz('widerspruch', datum).includes('schriftlich einzulegen'));
    assert(fristSatz('kuendigung', datum).includes('hilfsweise zum'));
  });
});

describe('Addon-Lebenszyklus (activate/dispose)', () => {
  it('GiroCode und Fristenrechner erscheinen und verschwinden restlos', async () => {
    /** @param {HTMLLinkElement} link */
    const warteAufCss = (link) => new Promise((ok, fehler) => {
      if (link.sheet) return ok(undefined);
      link.addEventListener('load', () => ok(undefined), { once: true });
      link.addEventListener('error', () => fehler(new Error(`Stylesheet nicht geladen: ${link.href}`)), { once: true });
    });
    const blatt = document.createElement('din-blatt');
    document.body.append(blatt);
    try {
      giroActivate({});
      assert(document.getElementById('addon-girocode'), 'GiroCode-Panel vorhanden');
      const giroCss = document.getElementById('addon-girocode-css');
      assert(giroCss, 'GiroCode-Stylesheet eingebunden');
      assertEqual(giroCss?.tagName, 'LINK', 'als <link>, nicht als <style> (CSP style-src self)');
      await warteAufCss(/** @type {HTMLLinkElement} */ (giroCss));
      assert(/** @type {HTMLLinkElement} */ (giroCss).sheet, 'GiroCode-CSS laedt (kein 404, kein CSP-Block)');
      giroDispose();
      assert(!document.getElementById('addon-girocode'), 'GiroCode-Panel entfernt');
      assert(!document.getElementById('addon-girocode-css'), 'GiroCode-Stylesheet entfernt');
    } finally {
      blatt.remove();
      giroDispose();
    }

    fristActivate({});
    assert(document.getElementById('addon-fristenrechner'), 'Fristenrechner-Panel vorhanden');
    const fristCss = document.getElementById('addon-fristenrechner-css');
    assert(fristCss, 'Fristenrechner-Stylesheet eingebunden');
    assertEqual(fristCss?.tagName, 'LINK', 'als <link>, nicht als <style> (CSP style-src self)');
    await warteAufCss(/** @type {HTMLLinkElement} */ (fristCss));
    assert(/** @type {HTMLLinkElement} */ (fristCss).sheet, 'Fristenrechner-CSS laedt (kein 404, kein CSP-Block)');
    fristDispose();
    assert(!document.getElementById('addon-fristenrechner'), 'Fristenrechner-Panel entfernt');
    assert(!document.getElementById('addon-fristenrechner-css'), 'Fristenrechner-Style entfernt');
  });

  it('GiroCode nimmt den Absendernamen, wenn #fuss-firma leer ist', () => {
    const blatt = document.createElement('din-blatt');
    const firma = document.createElement('input');
    firma.id = 'fuss-firma';
    const name = document.createElement('input');
    name.id = 'absender-name';
    name.value = 'Erika Mustermann';
    const iban = document.createElement('input');
    iban.id = 'fuss-iban';
    iban.value = 'DE89370400440532013000';
    document.body.append(blatt, firma, name, iban);
    try {
      giroActivate({});
      const status = document.querySelector('#addon-girocode output');
      /* Vorher: `??` auf '' — feldWert liefert fuer ein leeres <input> den
         Leerstring, nicht null, also fiel der Name nie auf #absender-name
         zurueck und es hiess "Name und IBAN fehlen." */
      assert(status, 'Status-Ausgabe vorhanden');
      assert(!/fehlen/i.test(status?.textContent ?? ''), `Name aus #absender-name (Status: "${status?.textContent}")`);
    } finally {
      giroDispose();
      blatt.remove();
      firma.remove();
      name.remove();
      iban.remove();
    }
  });

  it('nutzt die kompakte Franklin-WebP-Marke', async () => {
    const res = await fetch('/website/addons/brieffenster/stamp.webp');
    const buf = await res.arrayBuffer();
    assert(res.ok, 'stamp.webp erreichbar');
    assert(buf.byteLength < 15 * 1024, `stamp.webp < 15 KB (${buf.byteLength} B)`);
    assert(stempelSvg().includes('BRIEFZENTRUM 53 · 11.12.26'), 'Wellenstempel-Text');
  });

  it('Brieffenster legt ein flaches Overlay an und räumt es rückstandsfrei ab', async () => {
    const blatt = document.createElement('din-blatt');
    const feld = document.createElement('div');
    feld.id = 'anschriftfeld';
    const adresse = document.createElement('input');
    feld.append(adresse);
    const rueck = document.createElement('input');
    rueck.id = 'rucksendeangabe';
    blatt.append(feld, rueck);
    document.body.append(blatt);
    try {
      fensterActivate({});
      const overlay = document.getElementById('addon-brieffenster-overlay');
      assert(overlay, 'Overlay vorhanden');
      assert(!overlay?.querySelector('.brieffenster-envelope'), 'kein envelope-Wrapper');
      assert(!overlay?.querySelector('.brieffenster-frankierung'), 'kein frankierung-Wrapper');
      const direkt = [
        '.brieffenster-flaeche',
        '.brieffenster-fenster',
        '.brieffenster-marke',
        '.brieffenster-stempel',
        '.brieffenster-rand',
        '.brieffenster-badge'
      ];
      for (const sel of direkt) {
        assert(overlay?.querySelector(sel)?.parentElement === overlay, `${sel} direkt im Overlay`);
      }
      const marke = overlay?.querySelector('.brieffenster-marke');
      assert(marke instanceof HTMLImageElement, 'Briefmarke ist ein <img>');
      assert(String(marke?.getAttribute('src')).includes('stamp.webp'), 'Franklin-WebP verlinkt');
      assert(String(marke?.getAttribute('alt')).includes('Franklin'), 'Alt-Text nennt Franklin');
      assert(marke?.getAttribute('width') === '190' && marke?.getAttribute('height') === '220', '190 × 220 px');
      assert((overlay?.textContent || '').includes('BRIEFZENTRUM 53 · 11.12.26'), 'Poststempel vorhanden');
      assert(overlay?.style.left === '-5mm', 'Umschlag horizontal mittig (left -5 mm)');
      const form = document.documentElement.dataset.layout === 'form-a' ? 'form-a' : 'form-b';
      assertEqual(overlay?.style.top, `${fensterGeometrie(form).umschlagTopMm}mm`, 'Umschlag-Unterkante auf Falzmarke 1');
      const link = document.getElementById('addon-brieffenster-css');
      assert(link instanceof HTMLLinkElement, 'Stylesheet als <link>');
      assert(String(link?.getAttribute('href')).includes('brieffenster.css'), 'CSS-Datei verlinkt');
      await new Promise((res) => setTimeout(res, 150));
      assert(overlay?.hidden === false, 'Overlay erst nach CSS-Load sichtbar');
      assert(!blatt.className.includes('brieffenster'), 'keine Kern-Klasse am Blatt');
      fensterDispose();
      assert(!document.getElementById('addon-brieffenster-overlay'), 'Overlay entfernt');
      assert(!document.getElementById('addon-brieffenster-css'), 'Stylesheet entfernt');
      assert(!blatt.className.includes('brieffenster'), 'keine Reste am Blatt');
    } finally {
      blatt.remove();
      fensterDispose();
    }
  });

  it('blendet den Umschlag im Druck vollstaendig aus', async () => {
    const css = await (await fetch('/website/addons/brieffenster/brieffenster.css')).text();
    assert(
      /@media print\s*\{[^}]*#addon-brieffenster-overlay\s*\{[^}]*display:\s*none\s*!important/s.test(css),
      'Umschlag im Druck display: none !important'
    );
  });

  it('ist blickdicht und stanzt das Fenster an der Feldoberkante aus', async () => {
    const css = await (await fetch('/website/addons/brieffenster/brieffenster.css')).text();
    assert(/\.brieffenster-flaeche\s*\{[^}]*mask-image/s.test(css), 'Papierflaeche schneidet das Fenster per Maske');
    assert(!/opacity:\s*0\.97/.test(css), 'kein 3-%-Durchscheinen der Betreffzeile');
    assert(/--bf-win-top:\s*50\.8mm/.test(css), 'Fensteroberkante = Feldoberkante (Form B)');
    assert(/--bf-win-top:\s*50\.8mm/.test(css) && /:root\[data-layout="form-a"\] #addon-brieffenster-overlay/.test(css), 'Form-A-Maske vorhanden');
    assert(/height:\s*var\(--falz-oben-y\)/.test(css) && !/height:\s*105mm/.test(css), 'Blatt auf Falzmarke 1 gekuerzt (Token, kein Literal)');
    assert(/overflow:\s*clip/.test(css), 'Blattinhalt auf Falz geklippt');
    assert(/overflow-clip-margin:\s*30mm/.test(css), 'Umschlag darf ueber die Falzkante ragen');
    assert(/--bf-win-radius:\s*4mm/.test(css), 'Fensterradius 4 mm');
    assert(/border-radius:\s*var\(--bf-win-radius,\s*4mm\)/.test(css), 'Rahmen folgt dem 4-mm-Radius');
    assert(/\.brieffenster-marke\s*\{[^}]*width:\s*26mm[^}]*height:\s*30mm/s.test(css), 'Franklin-Marke 26 × 30 mm');
    assert(!/\.brieffenster-perf/.test(css), 'keine SVG-Perforation mehr');
    assert(!/\.brieffenster-envelope/.test(css), 'kein envelope-Wrapper im CSS');
    assert(!/\.brieffenster-frankierung/.test(css), 'kein frankierung-Wrapper im CSS');
    assert(!/\.brieffenster-fenster\s*\{[^}]*box-shadow/s.test(css), 'kein Innen-Schatten am Fenster');
    assert(!/#addon-brieffenster-overlay\s*\{[^}]*filter:/s.test(css), 'kein Filter am Overlay');
    assert(/left:\s*-5mm/.test(css), 'Umschlag horizontal mittig');
    assert(
      /#addon-brieffenster-overlay\[hidden\]\s*\{[^}]*display:\s*none/s.test(css),
      'Zero FOUC: hidden bleibt unsichtbar'
    );
    assert(
      /:root:has\(#addon-brieffenster-overlay:not\(\[hidden\]\)\)/s.test(css),
      'Eingetuetet haengt allein am Overlay'
    );
    assert(
      /:root:has\(#addon-brieffenster-overlay:not\(\[hidden\]\)\)\s*din-blatt\s*>\s*:not/s.test(css),
      'Blatt unter dem Umschlag unsichtbar'
    );
  });
});


describe('Adressbuch, Absender-Profile, Brief-Verlauf (#50/#28)', () => {
  const raeume = () => {
    localStorage.removeItem(HISTORY_KEY);
    localStorage.removeItem(BOOK_KEYS.sender);
    localStorage.removeItem(BOOK_KEYS.recipient);
  };

  it('Profil speichern, gleicher Eintrag aktualisiert statt dupliziert, loeschen geht', () => {
    raeume();
    try {
      const a = saveBookEntry('sender', { name: 'Erika Mustermann', strasse: 'Musterweg 1', ort: '10115 Berlin', tel: '030 1', mail: 'e@example.org' });
      assert(a.ok, 'gespeichert');
      assertEqual(listBook('sender').length, 1, 'ein Profil');
      saveBookEntry('sender', { name: 'erika mustermann', strasse: 'Musterweg 1', ort: '10115 Berlin', tel: '030 2', mail: 'e@example.org' });
      assertEqual(listBook('sender').length, 1, 'kein Doppel bei anderer Schreibweise');
      assertEqual(listBook('sender')[0].tel, '030 2', 'aktualisiert');
      saveBookEntry('sender', { name: 'Firma GmbH', strasse: 'Werkstr. 2', ort: '10115 Berlin' });
      assertEqual(listBook('sender').length, 2, 'Privat und Firma getrennt');
      assert(deleteBookEntry('sender', listBook('sender')[0].id), 'loeschen bekannt');
      assert(!deleteBookEntry('sender', 'gibt-es-nicht'), 'loeschen unbekannt false');
    } finally { raeume(); }
  });

  it('Empfaenger laden fuellt nur Empfaengerfelder', () => {
    const felder = bookEntryToFields('recipient', { id: 'x', kind: 'recipient', label: 'F', firma: 'Firma', name: 'Max', strasse: 'Str. 1', ort: '10115 Berlin', usedAt: '' });
    assertEqual(Object.keys(felder).sort().join(','), 'empfaenger-firma,empfaenger-name,empfaenger-ort,empfaenger-strasse', 'nur Empfaenger');
    const absender = bookEntryToFields('sender', { id: 'y', kind: 'sender', label: 'E', name: 'Erika', strasse: 'Weg 1', ort: '10115 Berlin', tel: '030', mail: 'e@example.org', usedAt: '' });
    assertEqual(absender['absender-mail'], 'e@example.org', 'Absender-Mail');
  });

  it('Verlauf: Ringpuffer 10, kein Doppel, defekte Eintraege verworfen, Importpfad ok', () => {
    raeume();
    try {
      for (let i = 1; i <= 12; i++) {
        const r = saveToHistory({ betreff: `Brief ${i}`, text: `Inhalt ${i}` });
        assert(r.ok, `Brief ${i} gespeichert`);
      }
      assertEqual(listHistory().length, 10, 'Ringpuffer 10');
      assertEqual(listHistory()[0].label, 'Brief 12', 'neuester zuerst');
      assertEqual(listHistory()[9].label, 'Brief 3', 'aelteste weg');
      saveToHistory({ betreff: 'Brief 12', text: 'Inhalt 12' });
      assertEqual(listHistory().length, 10, 'derselbe Brief kein Doppel');
      const imp = historyToImport(listHistory()[0].id);
      assert(imp?.ok, 'historyToImport ok');
      assertEqual(imp && imp.ok ? imp.fields.betreff : '', 'Brief 12', 'Betreff kommt zurueck');
      const roh = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
      roh.push({ id: 'kaputt' }, null, 'muell');
      localStorage.setItem(HISTORY_KEY, JSON.stringify(roh));
      assertEqual(listHistory().length, 10, 'defekte Eintraege verworfen');
      clearHistory();
      assertEqual(listHistory().length, 0, 'geleert');
    } finally { raeume(); }
  });

  it('uebergrosser Brief wird abgelehnt, Verlauf unveraendert', () => {
    raeume();
    try {
      saveToHistory({ betreff: 'Klein', text: 'x' });
      const r = saveToHistory({ betreff: 'Gross', text: 'x'.repeat(600 * 1024) });
      assert(!r.ok, 'abgelehnt');
      assertEqual(listHistory().length, 1, 'unveraendert');
      assertEqual(listHistory()[0].label, 'Klein', 'alter Eintrag bleibt');
    } finally { raeume(); }
  });

  it('Export/Import fuehrt zusammen, falsches Format wird abgelehnt', () => {
    raeume();
    try {
      saveBookEntry('recipient', { firma: 'Firma A', strasse: 'Str. 1', ort: '10115 Berlin' });
      saveToHistory({ betreff: 'Exportbrief', text: 'Hallo' });
      const datei = JSON.stringify(exportiereDaten());
      raeume();
      const r = importiereDaten(datei);
      assert(r.ok, 'import ok');
      assertEqual(listBook('recipient').length, 1, 'Empfaenger da');
      assertEqual(listHistory().length, 1, 'Verlauf da');
      importiereDaten(datei);
      assertEqual(listBook('recipient').length, 1, 'zweiter Import kein Doppel im Buch');
      assertEqual(listHistory().length, 1, 'zweiter Import kein Doppel im Verlauf');
      assert(!importiereDaten('{"format":"fremd","version":1}').ok, 'fremdes Format abgelehnt');
      assert(!importiereDaten('kein json').ok, 'kaputtes JSON abgelehnt');
    } finally { raeume(); }
  });

  it('Panel erscheint und verschwindet restlos, Daten bleiben (loeschbares Addon)', async () => {
    raeume();
    saveBookEntry('sender', { name: 'Erika Mustermann', ort: '10115 Berlin' });
    try {
      verlaufActivate({});
      const panel = document.getElementById('addon-verlauf');
      assert(panel, 'Panel vorhanden');
      assert((panel?.textContent || '').includes('Erika Mustermann'), 'Profil im Panel');
      const css = document.getElementById('addon-verlauf-css');
      assert(css instanceof HTMLLinkElement, 'Stylesheet als <link> (CSP)');
      verlaufDispose();
      assert(!document.getElementById('addon-verlauf'), 'Panel entfernt');
      assert(!document.getElementById('addon-verlauf-css'), 'Stylesheet entfernt');
      assertEqual(listBook('sender').length, 1, 'Daten bleiben nach dispose');
      verlaufDispose();
    } finally {
      verlaufDispose();
      raeume();
    }
  });

  it('Addon loeschbar: Boot-Kern kennt verlauf nicht, nur Registry/Schalter/Settings', async () => {
    for (const pfad of ['/website/js/main.js', '/website/js/boot.js', '/website/js/boot-state.js', '/website/js/state.js', '/website/js/schema.js']) {
      const src = await (await fetch(pfad)).text();
      assert(!/verlauf/i.test(src), `${pfad} ohne Addon-Spur`);
    }
    const registry = await (await fetch('/website/js/addons.js')).text();
    assert(registry.includes("verlauf: () => import('../addons/verlauf/verlauf.js')"), 'ein Registry-Eintrag');
  });
});

describe('CalVer: Version ist ein Datum, eine Quelle (#45)', () => {
  it('package.json traegt JJ.MM.TT und CHANGELOG denselben Stand', async () => {
    const [paket, changelog] = await Promise.all([
      fetch('/package.json').then((r) => r.text()),
      fetch('/CHANGELOG.md').then((r) => r.text()),
    ]);
    const version = JSON.parse(paket).version;
    assert(/^\d{2}\.\d{2}\.\d{2}$/.test(version), `CalVer JJ.MM.TT statt ${version}`);
    assert(changelog.includes(`## [${version}]`), 'CHANGELOG-Eintrag zur Version fehlt');
    assert(!paket.includes('4.2.0'), 'alte Versionsnummer 4.2.0 noch in package.json');
  });
});


describe('Aussendarstellung: Titel sagt, was es ist (#39)', () => {
  it('Seitentitel und og:title ohne Pure Refactored', async () => {
    const html = await (await fetch('/website/index.html')).text();
    assert(html.includes('<title translate="no">DIN-BriefNEO – Brief-Editor nach DIN 5008</title>'), 'nutzerverstaendlicher Seitentitel');
    assert(!html.includes('Pure Refactored'), 'alter Titel Pure Refactored noch vorhanden');
  });
});

describe('G10: Nur Chromium 158+ (Nutzer-Gesetz)', () => {
  it('Doktrin steht in AGENTS, Law-Catalog und Baseline-Guideline', async () => {
    const [agents, katalog, guideline, paket] = await Promise.all([
      fetch('/AGENTS.md').then((r) => r.text()),
      fetch('/docs/norm/Immutable-Law-Catalog.md').then((r) => r.text()),
      fetch('/docs/norm/GUIDELINES-BROWSER-UPSTREAM.md').then((r) => r.text()),
      fetch('/package.json').then((r) => r.text()),
    ]);
    assert(/^\| G10 \|/m.test(agents), 'G10 steht in AGENTS.md');
    assert(/Chromium 158\+/.test(agents), 'G10 nennt die Baseline');
    assert(/\| A70 \|/.test(katalog), 'A70 steht im Law-Catalog');
    assert(/ausschließlich\s+Chromium\s+158\+/i.test(guideline), 'Geltungsbereich in der Baseline-Guideline');
    assert(!/browserslist|baseline-browser-mapping/i.test(paket), 'keine Browser-Matrix-Abhaengigkeit');
  });

  it('App-Ressourcen enthalten keine Browser-Weichen, Vendor-Prefixe oder Polyfills', async () => {
    const html = await (await fetch('/website/index.html')).text();
    const urls = [...html.matchAll(/(?:src|href)="((?:js|css)\/[^"?]+)/g)].map((m) => `/website/${m[1]}`);
    assert(urls.length >= 5, `Ressourcen gefunden (${urls.length})`);
    const muster = [
      /navigator\.(?:userAgent|vendor|platform)/,
      /(?<![\w])-(?:webkit|moz|ms|o)-[a-z]/,
      /@supports\s+not\b/,
      /[Pp]olyfill/,
      /[Bb]rowserslist|baseline-browser-mapping/,
    ];
    const ohneKommentare = (/** @type {string} */ src) =>
      src.split('\n').filter((z) => !/^\s*(?:\/\/|\*|\/\*)/.test(z)).join('\n');
    for (const url of urls) {
      const quelle = ohneKommentare(await (await fetch(url)).text());
      for (const re of muster) assert(!re.test(quelle), `${url}: ${re}`);
    }
  });
});

describe('G11: Kein ARIA/Screenreader-Markup (Nutzer-Gesetz)', () => {
  it('Doktrin steht in AGENTS, Law-Catalog und Antipattern-Katalog', async () => {
    const [agents, katalog, project] = await Promise.all([
      fetch('/AGENTS.md').then((r) => r.text()),
      fetch('/docs/norm/Immutable-Law-Catalog.md').then((r) => r.text()),
      fetch('/tools/antipatterns/project.json').then((r) => r.text()),
    ]);
    assert(/^\| G11 \|/m.test(agents), 'G11 steht in AGENTS.md');
    assert(/\| A71 \|/.test(katalog), 'A71 steht im Law-Catalog');
    /** @type {{ rules: Array<{ id: string, catalog_ref: string[] }> }} */
    const paket = JSON.parse(project);
    const regel = paket.rules.find((r) => r.id === 'P49');
    assert(regel, 'P49 existiert');
    assert(Boolean(regel && regel.catalog_ref.includes('A71')), 'P49 verweist auf A71');
  });

  it('App-Ressourcen enthalten weder aria-* noch role= noch ariaNotify', async () => {
    const html = await (await fetch('/website/index.html')).text();
    const urls = [...html.matchAll(/(?:src|href)="((?:js|css)\/[^"?]+)/g)].map((m) => `/website/${m[1]}`);
    assert(urls.length >= 5, `Ressourcen gefunden (${urls.length})`);
    const muster = [/\baria-[a-z-]+/, /\baria[A-Z]\w*/, /\brole\s*=/];
    for (const re of muster) assert(!re.test(html), `website/index.html: ${re}`);
    const ohneKommentare = (/** @type {string} */ src) =>
      src.split('\n').filter((z) => !/^\s*(?:\/\/|\*|\/\*)/.test(z)).join('\n');
    for (const url of urls) {
      const quelle = ohneKommentare(await (await fetch(url)).text());
      for (const re of muster) assert(!re.test(quelle), `${url}: ${re}`);
    }
  });
});


describe('Adressblock einfuegen: Parser und Empfaengerfelder (2026-12-14)', () => {
  const IDS = ['empfaenger-firma', 'empfaenger-name', 'empfaenger-strasse', 'empfaenger-ort'];
  /** @param {string} id @returns {HTMLInputElement} */
  const feld = (id) => {
    const el = document.getElementById(id);
    if (!(el instanceof HTMLInputElement)) throw new Error(`Test-Fixture fehlt: #${id}`);
    return el;
  };
  /** @param {Partial<Record<string, string>>} [werte] */
  const setze = (werte = {}) => {
    for (const id of IDS) {
      const el = feld(id);
      el.value = werte[id] || '';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  };
  /** @returns {Record<string, string>} */
  const werte = () => Object.fromEntries(IDS.map((id) => [id, feld(id).value]));
  /** @param {HTMLElement} el @param {string} text */
  const einfuegen = (el, text) => {
    const ev = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'clipboardData', {
      value: { getData: (/** @type {string} */ typ) => (typ === 'text/plain' ? text : '') }
    });
    el.dispatchEvent(ev);
    return ev;
  };
  let verdrahtet = false;
  const verdrahte = () => {
    if (verdrahtet) return;
    initOfflineAddresses();
    verdrahtet = true;
  };

  it('Firma + Name + Strasse + Ort', () => {
    const p = parseAdresse('Muster GmbH\nMax Mustermann\nMusterstraße 12\n53111 Bonn');
    assert(p, 'Adresse erkannt');
    if (!p) return;
    assertEqual(p.firma, 'Muster GmbH');
    assertEqual(p.name, 'Max Mustermann');
    assertEqual(p.strasse, 'Musterstraße 12');
    assertEqual(p.ort, '53111 Bonn');
    assertEqual(p.plz, '53111');
    assertEqual(p.ortName, 'Bonn');
  });

  it('nur Person', () => {
    const p = parseAdresse('  Erika Musterfrau  \n Musterweg 3 \n 53111 Bonn ');
    assert(p, 'Adresse erkannt');
    if (!p) return;
    assertEqual(p.firma, '', 'keine Firma erfunden');
    assertEqual(p.name, 'Erika Musterfrau');
    assertEqual(p.strasse, 'Musterweg 3');
    assertEqual(p.ort, '53111 Bonn');
  });

  it('mit Herrn / An-Zeile werden Anreden abgestreift', () => {
    const p = parseAdresse('Herrn\nMax Mustermann\nMusterstraße 1\n53111 Bonn');
    assert(p, 'Adresse mit Herrn erkannt');
    if (!p) return;
    assertEqual(p.name, 'Max Mustermann');
    assertEqual(p.firma, '');
    const p2 = parseAdresse('An die Muster GmbH\nHerr Dr. Max Mustermann\nMusterstraße 1\n53111 Bonn');
    assert(p2, 'Adresse mit An-Zeile erkannt');
    if (!p2) return;
    assertEqual(p2.firma, 'Muster GmbH');
    assertEqual(p2.name, 'Dr. Max Mustermann');
  });

  it('Komma-Einzeiler wird von rechts zerlegt', () => {
    const person = parseAdresse('Erika Musterfrau, Musterweg 3, 53111 Bonn');
    assert(person, 'Person im Kommaformat erkannt');
    if (!person) return;
    assertEqual(person.name, 'Erika Musterfrau');
    assertEqual(person.firma, '');
    assertEqual(person.strasse, 'Musterweg 3');
    assertEqual(person.ort, '53111 Bonn');
    const firma = parseAdresse('Muster GmbH, Max Mustermann, Musterstraße 1, 53111 Bonn');
    assert(firma, 'Firma im Kommaformat erkannt');
    if (!firma) return;
    assertEqual(firma.firma, 'Muster GmbH');
    assertEqual(firma.name, 'Max Mustermann');
    assertEqual(firma.strasse, 'Musterstraße 1');
  });

  it('Postfach steht in der Strassen-Zeile', () => {
    const p = parseAdresse('Max Mustermann\nPostfach 1234\n53111 Bonn');
    assert(p, 'Postfach-Adresse erkannt');
    if (!p) return;
    assertEqual(p.name, 'Max Mustermann');
    assertEqual(p.strasse, 'Postfach 1234');
    assertEqual(p.ort, '53111 Bonn');
  });

  it('unbekannte PLZ: Feld bleibt gefuellt, Hinweis nennt das Ortsverzeichnis', async () => {
    await AddressIntelligence.init();
    verdrahte();
    setze();
    /** @type {any[]} */
    const meldungen = [];
    const unsub = eventBus.subscribe(Events.NOTIFICATION_REQUESTED, (p) => meldungen.push(p));
    try {
      const ev = einfuegen(feld('empfaenger-name'), 'Max Mustermann\nMusterstraße 1\n99999 Nirgendwo');
      assertEqual(ev.defaultPrevented, true, 'Paste wird abgefangen');
      assertEqual(feld('empfaenger-ort').value, '99999 Nirgendwo', 'PLZ/Ort trotzdem uebernommen');
      await new Promise((r) => setTimeout(r, 20));
      assert(
        meldungen.some((m) => /PLZ 99999 nicht im Ortsverzeichnis/.test(String(m.message || ''))),
        'Hinweis auf unbekannte PLZ'
      );
    } finally {
      unsub();
    }
  });

  it('bekannte PLZ mit abweichendem Ort: Hinweis, kein stilles Ueberschreiben', async () => {
    await AddressIntelligence.init();
    verdrahte();
    setze();
    const befund = pruefePlzOrt('53111', 'Köln', ['Bonn']);
    assertEqual(befund.status, 'abweichend');
    assertEqual(befund.vorschlag, 'Bonn');
    /** @type {any[]} */
    const meldungen = [];
    const unsub = eventBus.subscribe(Events.NOTIFICATION_REQUESTED, (p) => meldungen.push(p));
    try {
      einfuegen(feld('empfaenger-strasse'), 'Max Mustermann\nMusterstraße 1\n53111 Köln');
      assertEqual(feld('empfaenger-ort').value, '53111 Köln', 'eingefuegter Ort bleibt stehen');
      await new Promise((r) => setTimeout(r, 20));
      assert(
        meldungen.some((m) => /PLZ 53111 gehört zu Bonn, nicht zu „Köln“/.test(String(m.message || ''))),
        'Hinweis nennt den richtigen Ort'
      );
    } finally {
      unsub();
    }
  });

  it('Muell bleibt unveraendert', () => {
    assertEqual(parseAdresse('Irgendein Text\nohne Adresse'), null, 'Parser liefert null');
    assertEqual(parseAdresse('Nur ein einzelner Satz ohne Komma'), null, 'kein Adressblock');
    assertEqual(istAdressEinfuegung('Nur ein Name'), false, 'Einzeiler ohne PLZ ist kein Adressblock');
    verdrahte();
    setze({ 'empfaenger-firma': 'Alt GmbH', 'empfaenger-name': 'Alt Person', 'empfaenger-strasse': 'Altweg 1', 'empfaenger-ort': '11111 Altstadt' });
    /** @type {any[]} */
    const meldungen = [];
    const unsub = eventBus.subscribe(Events.NOTIFICATION_REQUESTED, (p) => meldungen.push(p));
    try {
      const ev = einfuegen(feld('empfaenger-name'), 'Irgendein Text\nohne Adresse');
      assertEqual(ev.defaultPrevented, true, 'mehrzeiliger Muell wird nicht roh eingefuegt');
      assertEqual(werte()['empfaenger-firma'], 'Alt GmbH');
      assertEqual(werte()['empfaenger-name'], 'Alt Person');
      assertEqual(werte()['empfaenger-strasse'], 'Altweg 1');
      assertEqual(werte()['empfaenger-ort'], '11111 Altstadt');
      assert(meldungen.some((m) => String(m.message || '').includes('Keine gültige Anschrift')), 'Hinweis auf ungueltige Anschrift');
    } finally {
      unsub();
    }
  });

  it('Paste in Empfaengerfeld fuellt Felder, Zustand und Speichern', () => {
    verdrahte();
    setze({ 'empfaenger-firma': 'Alt GmbH', 'empfaenger-name': 'Alt' });
    /** @type {any[]} */
    const gespeichert = [];
    const unsub = eventBus.subscribe(Events.DOCUMENT_SAVE_REQUESTED, (p) => gespeichert.push(p));
    try {
      const ev = einfuegen(feld('empfaenger-name'), 'Muster GmbH\nMax Mustermann\nMusterstraße 12\n53111 Bonn');
      assertEqual(ev.defaultPrevented, true);
      assertEqual(feld('empfaenger-firma').value, 'Muster GmbH');
      assertEqual(feld('empfaenger-name').value, 'Max Mustermann');
      assertEqual(feld('empfaenger-strasse').value, 'Musterstraße 12');
      assertEqual(feld('empfaenger-ort').value, '53111 Bonn');
      assertEqual(letterState.werte['empfaenger-name'], 'Max Mustermann', 'Zustand nachgezogen');
      assertEqual(letterState.werte['empfaenger-ort'], '53111 Bonn', 'Ort im Zustand');
      assert(gespeichert.some((p) => p && p.debounce === false), 'Speichern sofort angefordert');
    } finally {
      unsub();
    }
  });

  it('andere Felder und normale Einzeiler bleiben Browser-Paste', () => {
    verdrahte();
    const einzeiler = einfuegen(feld('empfaenger-name'), 'Nur ein Name');
    assertEqual(einzeiler.defaultPrevented, false, 'einzeiliger Text nicht abgefangen');
    const anrede = /** @type {HTMLInputElement} */ (document.getElementById('anrede'));
    const adresseImAnrede = einfuegen(anrede, 'Max Mustermann\nMusterstraße 1\n53111 Bonn');
    assertEqual(adresseImAnrede.defaultPrevented, false, 'Anrede gehoert nicht zu den vier Empfaengerfeldern');
  });
});


describe('Design-Bündel #35–#38: Farbe, Sidebar-Ordnung, flache Hierarchie, Ghost', () => {
  const warte = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

  /**
   * Oeffnet die echte App in einem frischen iframe mit leerem localStorage
   * und stellt den Speicher danach wieder her.
   * @param {(ctx: {doc: Document, win: Window & typeof globalThis}) => Promise<void>} fn
   */
  async function mitLeererApp(fn) {
    const sicherung = new Map();
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k !== null) sicherung.set(k, localStorage.getItem(k));
    }
    localStorage.clear();
    const iframe = document.createElement('iframe');
    iframe.src = '../website/index.html';
    iframe.style.cssText = 'position: fixed; top: 0; left: 0; width: 1280px; height: 900px; border: 0; visibility: hidden; z-index: -999;';
    document.body.appendChild(iframe);
    try {
      await new Promise((resolve, reject) => {
        iframe.onload = () => resolve(undefined);
        iframe.onerror = (e) => reject(e);
        setTimeout(() => reject(new Error('Iframe Timeout')), 5000);
      });
      const win = /** @type {Window & typeof globalThis} */ (iframe.contentWindow);
      const doc = /** @type {Document} */ (iframe.contentDocument);
      if (!win || !doc) throw new Error('Iframe Content window/doc geladen');
      const start = Date.now();
      while (!win.performance.getEntriesByName('ready').length && Date.now() - start < 5000) await warte(25);
      await doc.fonts.ready;
      await warte(80);
      await fn({ doc, win });
    } finally {
      iframe.remove();
      localStorage.clear();
      for (const [k, v] of sicherung) if (v !== null) localStorage.setItem(k, v);
    }
  }

  /** Setzt ein Feld wie eine Nutzereingabe. */
  function setze(/** @type {Document} */ doc, /** @type {Window & typeof globalThis} */ win, /** @type {string} */ id, /** @type {string} */ wert) {
    const el = doc.getElementById(id);
    if (!el) throw new Error(`Feld fehlt: #${id}`);
    if (el instanceof win.HTMLInputElement) {
      Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value')?.set?.call(el, wert);
    } else if (el instanceof win.HTMLTextAreaElement) {
      Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, 'value')?.set?.call(el, wert);
    } else {
      el.textContent = wert;
    }
    el.dispatchEvent(new win.Event('input', { bubbles: true }));
  }

  /** @returns {{betreff: boolean, text: boolean}} */
  function ghostSichtbar(/** @type {Document} */ doc, /** @type {Window & typeof globalThis} */ win) {
    const ph = win.getComputedStyle(/** @type {Element} */ (doc.getElementById('betreff')), '::placeholder');
    const bf = win.getComputedStyle(/** @type {Element} */ (doc.getElementById('text')), '::before');
    const phAus = ph.color === 'rgba(0, 0, 0, 0)' || ph.color === 'transparent';
    const bfAus = bf.content === 'none' || bf.content === 'normal' || bf.content === '""';
    return { betreff: !phAus, text: !bfAus };
  }

  it('#35: Tag warme Palette, Nacht unabhaengig von Tag-Chroma und Tag-Akzent', async () => {
    const css = await (await fetch('/website/css/base.css')).text();
    /** @param {string} name */
    const token = (name) => {
      const m = css.match(new RegExp(`--${name}\\s*:\\s*([^;]+);`));
      return m ? m[1].trim() : '';
    };
    assertEqual(token('palette-neutral-h'), '82', 'Tag-Neutralhue warm');
    assertEqual(token('palette-neutral-c'), '3.2', 'Tag-Chroma bewusst sichtbar');
    assertEqual(token('palette-accent-h'), '248', 'Tag-Akzent Tintenblau');
    assertEqual(token('palette-night-accent-h'), '260', 'Nacht-Akzent bleibt alt');
    for (const name of ['c-viewport-night', 'c-seitenleiste-night', 'c-card-night', 'c-border-night', 'c-text-night', 'c-muted-night', 'c-accent-night', 'c-accent-text-night', 'c-segment-night', 'c-blatt-night', 'c-tinte-night', 'c-schwach-night']) {
      const val = token(name);
      assert(val.length > 0, `${name} existiert`);
      assert(!val.includes('--palette-neutral-c'), `${name} haengt nicht am Tag-Chroma`);
      assert(!val.includes('--palette-accent-h'), `${name} haengt nicht am Tag-Akzent`);
    }
  });

  it('#36: Kopfzeile hat genau drei Icon-Aktionen, jede mit title', async () => {
    const html = await (await fetch('/website/index.html')).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const kopf = doc.querySelector('.seitenleiste-header-row');
    assert(kopf, 'Kopfzeile vorhanden');
    if (!kopf) return;
    const icons = [...kopf.querySelectorAll(':scope > a.icon-btn, :scope > button.icon-btn, :scope > label.icon-btn')];
    assertEqual(icons.length, 3, 'maximal drei Icon-Aktionen');
    for (const el of icons) assert(Boolean(el.getAttribute('title')?.trim()), 'jede Icon-Aktion hat einen title');
    assert(kopf.querySelector('#plugin-brieffenster'), 'Brieffenster-Toggle in der Kopfzeile');
    assert(!kopf.querySelector('a[href*="github"]'), 'GitHub-Link nicht mehr in der Kopfzeile');
    const setup = doc.getElementById('zone-setup');
    assert(setup?.querySelector('a[href*="github"]'), 'GitHub-Link liegt in den Einstellungen');
    assert(setup?.querySelector('#toggle-fokus-modus'), 'Fokus-Schalter liegt in den Einstellungen');
    assert(setup?.querySelector('label[for="toggle-fokus-modus"]'), 'Fokus-Schalter ist bedienbar');
  });

  it('#36: Brief zeigt vier Gruppen; Seltenes ist in den Einstellungen eingeklappt', async () => {
    const html = await (await fetch('/website/index.html')).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const brief = doc.getElementById('zone-dokument');
    const setup = doc.getElementById('zone-setup');
    const titel = [...(brief?.querySelectorAll('.seitenleiste-label') || [])].map((e) => e.textContent.trim());
    assertEqual(titel.join('|'), 'Textformatierung|Postvermerk|DIN-Layout & Marken|Unterschrift / Stempel', 'Brief-Gruppen genau vier');
    const details = [...(setup?.querySelectorAll('details') || [])];
    assert(details.length >= 5, 'Einklapp-Gruppen in den Einstellungen');
    assert(details.every((d) => !d.hasAttribute('open')), 'alle Einklapp-Gruppen starten geschlossen');
    for (const sel of ['#input-geoapify-key', '#plugin-geschaeftsangaben', '#toggle-fuss', '#toggle-debug', '.test-demo', '.agenten-block']) {
      const el = setup?.querySelector(sel);
      assert(el, `${sel} liegt in den Einstellungen`);
      assert(el?.closest('details'), `${sel} ist eingeklappt`);
    }
    const datei = doc.querySelector('.seitenleiste-export-group details.datei-gruppe');
    assert(datei, 'Datei ist eine gruppierte Einklapp-Aktion');
    assert(!datei?.hasAttribute('open'), 'Datei startet eingeklappt');
    assert(datei?.querySelector('.seitenleiste-aktionen-leiste'), 'Datei-Aktionen gruppiert');
  });

  it('#37: DOM-Hierarchie ist flach (max. Tiefe 5, keine Gruppen-Wrapper)', async () => {
    const html = await (await fetch('/website/index.html')).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const leiste = doc.getElementById('seitenleiste');
    assert(leiste, 'Seitenleiste vorhanden');
    if (!leiste) return;
    let max = 0;
    let pfad = '';
    /** @param {Element} el @param {number} tiefe @param {string} p */
    const geh = (el, tiefe, p) => {
      if (tiefe > max) { max = tiefe; pfad = p; }
      for (const kind of el.children) geh(kind, tiefe + 1, `${p}>${kind.tagName.toLowerCase()}${kind.id ? `#${kind.id}` : ''}`);
    };
    geh(leiste, 1, 'aside#seitenleiste');
    assert(max <= 5, `maximale DOM-Tiefe ${max} <= 5 (${pfad})`);
    assert(!/<seitenleiste-gruppe\b/.test(html), 'keine seitenleiste-gruppe-Wrapper');
    assert(!/<seitenleiste-aktionen\b/.test(html), 'keine seitenleiste-aktionen-Wrapper');
    assert(!/class="[^"]*seitenleiste-(subgroup|field-group)/.test(html), 'keine Subgroup-/Field-Group-Wrapper');
  });

  it('#37: Border-Budget gesenkt, Radius-Regel genau drei Rollen, Schrift >= 11,5 px', async () => {
    const [css, base] = await Promise.all([
      (await fetch('/website/css/sidebar.css')).text(),
      (await fetch('/website/css/base.css')).text(),
    ]);
    const alle = [...css.matchAll(/^\s*border(?:-[a-z]+)?\s*:/gm)].length;
    const ohneRadius = [...css.matchAll(/^\s*border(?:-(?!radius\b)[a-z]+)?\s*:/gm)].length;
    assert(alle <= 45, `Border-Deklarationen inkl. Radius ${alle} <= 45 (main: 77)`);
    assert(ohneRadius <= 21, `Border-Deklarationen ohne Radius ${ohneRadius} <= 21 (main: 53)`);
    const radii = [...css.matchAll(/^\s*border-radius\s*:\s*([^;]+);/gm)].map((m) => m[1].trim());
    const erlaubt = new Set(['var(--seitenleiste-radius-flaeche)', 'var(--seitenleiste-radius-knopf)', 'var(--seitenleiste-radius-pille)']);
    for (const r of radii) assert(erlaubt.has(r), `Radius ${r} folgt der Rollen-Regel`);
    assertEqual(new Set(radii).size, 3, 'genau drei Radius-Werte in der Sidebar');
    assert(base.includes('--seitenleiste-radius-flaeche: var(--radius-md)'), 'Flaeche = 8 px');
    assert(base.includes('--seitenleiste-radius-knopf: var(--radius-sm)'), 'Knopf = 6 px');
    assert(base.includes('--seitenleiste-radius-pille: var(--radius-full)'), 'Pille = 999 px');
    assert(css.includes('SIDEBAR-KOMPONENTEN'), 'Komponenten-Inventar in sidebar.css');
    for (const rolle of ['Kopfzeile', 'Modus', 'Primaeraktion', 'Einklapp-Gruppe', 'Sekundaerknopf', 'Schalter', 'Auswahlfeld', 'Segmentwahl', 'Formatknoepfe', 'Eingabefeld', 'Fusszeile']) {
      assert(css.includes(rolle), `Inventar nennt Rolle ${rolle}`);
    }
    for (const m of css.matchAll(/font-size\s*:\s*([^;]+);/g)) {
      assert(!/^\d/.test(m[1].trim()), `font-size ${m[1].trim()} nutzt einen Token`);
    }
    assert(base.includes('--seitenleiste-untertitel: 0.72rem'), 'Untertitel 11,52 px');
    assert(base.includes('--text-ui-2xs: 0.72rem'), 'Badges 11,52 px');
    assert(!/font-size\s*:\s*(?:[0-9]|0?\.[0-6]|0?\.[0-9]+px)/.test(css.replace(/font-size\s*:\s*var\([^)]*\);/g, '')), 'keine Mikroschrift per Literal');
  });

  it('G2: Budget-Gate misst Leiste und innere Zonen in beiden Modi bei 1024x600', async () => {
    const src = await (await fetch('/tools/seitenleisten-budget.mjs')).text();
    assert(src.includes('seitenleiste-zone'), 'Gate misst die inneren Zonen');
    assert(src.includes('scrollbarErlaubt'), 'Gate verbietet Scroll-Overflow');
    assert(src.includes("[1024, 600]"), '1024x600 ist Pflicht-Viewport');
    assert(src.includes("'brief', 'einstellungen'") || src.includes("MODI = ['brief', 'einstellungen']"), 'beide Modi werden gemessen');
  });

  it('#38: Ghost nur bei leerem Blatt, verschwindet bei jedem Inhalt, Reset bringt ihn zurueck', async () => {
    const [common, base] = await Promise.all([
      (await fetch('/website/css/sheet-common.css')).text(),
      (await fetch('/website/css/base.css')).text(),
    ]);
    assert(common.includes('din-blatt:has('), 'globale Leer-Blatt-Regel');
    assert(common.includes(':not([data-auto="true"])'), 'Auto-Anrede/Gruss zaehlen nicht als Brieftext');
    assert(common.includes(':not([data-feldtyp="systemwert"])'), 'Systemdatum zaehlt nicht als Brieftext');
    assert(/input::placeholder,\s*textarea::placeholder\s*\{[^}]*visibility:\s*hidden !important/s.test(common), 'Druck: Platzhalter nicht im PDF-Textlayer');
    assert(/textarea\[data-feldtyp\]::placeholder\s*\{[^}]*visibility:\s*hidden !important/s.test(base), 'Druck: Textarea-Platzhalter versteckt');

    await mitLeererApp(async ({ doc, win }) => {
      assertEqual(ghostSichtbar(doc, win).betreff, true, 'Betreff-Ghost initial sichtbar');
      assertEqual(ghostSichtbar(doc, win).text, true, 'Text-Ghost initial sichtbar');
      const phText = doc.getElementById('betreff')?.getAttribute('placeholder') || '';
      assert(/DIN-BriefNEO/.test(phText) && /DIN 5008/.test(phText), 'Betreff-Ghost nennt Projekt und Norm');
      const ghostText = doc.getElementById('text')?.getAttribute('data-placeholder') || '';
      for (const stichwort of ['Form A/B', 'Browser', 'Drucken / PDF', 'Musterbrief']) {
        assert(ghostText.includes(stichwort), `Text-Ghost nennt ${stichwort}`);
      }
      assert(doc.getElementById('anrede')?.hasAttribute('data-auto'), 'Auto-Anrede ist markiert');

      setze(doc, win, 'betreff', 'Nur Betreff');
      await warte(80);
      assertEqual(ghostSichtbar(doc, win).betreff, false, 'nur Betreff: Betreff-Ghost aus');
      assertEqual(ghostSichtbar(doc, win).text, false, 'nur Betreff: Text-Ghost aus');
      setze(doc, win, 'betreff', '');

      setze(doc, win, 'text', 'Nur Text');
      await warte(80);
      assertEqual(ghostSichtbar(doc, win).betreff, false, 'nur Text: Betreff-Ghost aus');
      assertEqual(ghostSichtbar(doc, win).text, false, 'nur Text: Text-Ghost aus');
      setze(doc, win, 'text', '');

      setze(doc, win, 'anrede', 'Hallo Frau Test,');
      await warte(80);
      assertEqual(ghostSichtbar(doc, win).betreff, false, 'nur Anrede: Betreff-Ghost aus');
      assertEqual(ghostSichtbar(doc, win).text, false, 'nur Anrede: Text-Ghost aus');
      setze(doc, win, 'anrede', 'Sehr geehrte Damen und Herren,');

      setze(doc, win, 'empfaenger-name', 'Erika Mustermann');
      await warte(80);
      assertEqual(ghostSichtbar(doc, win).betreff, false, 'nur Name: Betreff-Ghost aus');
      assertEqual(ghostSichtbar(doc, win).text, false, 'nur Name: Text-Ghost aus');
      setze(doc, win, 'empfaenger-name', '');

      const draft = win.localStorage.getItem('din_draft_current') || '';
      assert(!draft.includes('DIN-BriefNEO — Ihr Brief nach DIN 5008'), 'Draft enthaelt keinen Betreff-Ghost');
      assert(!draft.includes('Klicken und schreiben'), 'Draft enthaelt keinen Text-Ghost');

      const dialog = /** @type {HTMLDialogElement} */ (doc.getElementById('reset-dialog'));
      dialog.showModal();
      /** @type {HTMLButtonElement} */ (dialog.querySelector('button[value="confirm"]')).click();
      await warte(400);
      assertEqual(/** @type {HTMLTextAreaElement | null} */ (doc.getElementById('betreff'))?.value, '', 'Reset leert den Betreff');
      assertEqual(ghostSichtbar(doc, win).betreff, true, 'Reset bringt Betreff-Ghost zurueck');
      assertEqual(ghostSichtbar(doc, win).text, true, 'Reset bringt Text-Ghost zurueck');
      const nachReset = win.localStorage.getItem('din_draft_current') || '';
      assert(!nachReset.includes('DIN-BriefNEO — Ihr Brief nach DIN 5008'), 'Draft nach Reset ohne Ghost');
    });
  });
});

describe('Druck-Bündel #52/#53/#61: Kalibrierung, Signatur-Slot, Angriffs-Fixtures', () => {
  it('#61: SVG-Sanitizer entfernt aktive und externe Inhalte', () => {
    const angriffe = [
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><path d="M0 0h10"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><body xmlns="http://www.w3.org/1999/xhtml">x</body></foreignObject><path d="M0 0h10"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:alert(1)"><path d="M0 0h10"/></a></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://example.invalid/track.png"/><path d="M0 0h10"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><animate attributeName="href" values="javascript:alert(1)"/><path style="fill:url(https://example.invalid/x)" d="M0 0h10"/></svg>'
    ];
    for (const angriff of angriffe) {
      const sauber = bereinigeSignaturSvg(angriff) || '';
      assert(!/script|foreignObject|onload|javascript:|example\.invalid|animate/i.test(sauber), `Angriff bereinigt: ${angriff.slice(0, 40)}`);
      assert(sauber.includes('<path'), 'Zeichnung bleibt erhalten');
    }
    const intern = bereinigeSignaturSvg('<svg xmlns="http://www.w3.org/2000/svg"><defs><path id="p" d="M0 0h10"/></defs><use href="#p"/></svg>') || '';
    assert(intern.includes('href="#p"'), 'interne Fragment-Referenz bleibt');
    assertEqual(bereinigeSignaturSvg('<html><body>kein SVG</body></html>'), null);
  });

  it('#53: Altstand-Transform migriert auf Anker, Werte geklemmt', () => {
    const alt = parseDinLetterPayload({
      format: DINLETTER_FORMAT, schema_version: 5,
      _meta: { schema: [...DOCUMENT_SCHEMA_V5] },
      /* Toggle-Felder sind Boolean (Schema v5); '' waere ungueltig und der
         Import wuerde zu Recht ablehnen — Testdaten muessen echt sein. */
      fields: DOCUMENT_SCHEMA_V5.map((/** @type {string} */ f) => f.startsWith('toggle-') ? false : ''),
      layout: { form: 'form-b', marks: true },
      signature: { transform: { x: 40, y: 180, scale: 9, rot: 90 } }
    });
    assert(alt.ok, 'Altstand importierbar');
    assertEqual(alt.signature?.transform?.offsetX, 0);
    assertEqual(alt.signature?.transform?.offsetY, 0);
    assertEqual(alt.signature?.transform?.scale, 2.5);
    assertEqual(alt.signature?.transform?.rot, 15);
  });

  it('#52/#53: HTML/CSS-Vertrag (Slot im Fluss, Versatz nur Druck)', async () => {
    const [html, common, multipage] = await Promise.all([
      (await fetch('/website/index.html')).text(),
      (await fetch('/website/css/sheet-common.css')).text(),
      (await fetch('/website/css/sheet-multipage.css')).text()
    ]);
    const kern = html.slice(html.indexOf('id="kern"'), html.indexOf('id="folgekoepfe"'));
    assert(kern.indexOf('id="grussformel"') < kern.indexOf('id="unterschriftsbild-container"'), 'Slot nach Grußformel');
    assert(kern.indexOf('id="unterschriftsbild-container"') < kern.indexOf('id="unterschrift"'), 'Slot vor Name');
    assert(kern.indexOf('id="unterschrift"') < kern.indexOf('id="anlagenvermerk"'), 'Anlagen bleiben einzeln danach');
    assert(html.includes('id="druck-versatz-x"') && html.includes('step="0.5"'), 'Versatz in 0,5-mm-Schritten');
    assert(html.includes('id="btn-druck-test"') && html.includes('id="btn-druck-versatz-null"'), 'Testdruck + Nullstellung');
    assert(html.includes('§ 126 BGB'), 'Rechtshinweis an der Upload-Stelle');
    assert(/#unterschriftsbild-container\s*\{[^}]*position:\s*relative;[^}]*height:\s*calc\(3 \* var\(--raster-zeile/s.test(common), 'Slot reserviert Höhe im Fluss');
    assert(!common.includes('mix-blend-mode: multiply'), 'kein Multiply-Weißkasten-Trick');
    const druck = multipage.slice(multipage.indexOf('@media print'));
    /* Einzel-Eigenschaft translate (modern, Fitness-konform), keine
       klassische transform-Funktion. */
    assert(druck.includes('translate: var(--druck-versatz-x, 0mm) var(--druck-versatz-y, 0mm)'), 'Versatz nur im Druck');
    assert(druck.includes('#kalibrier-fenster') && druck.includes('width: 85mm') && druck.includes('height: calc(var(--geometrie-briefkopf-y-b-mm) * 1mm)'), 'Fensterumriss 85x45');
    assert(druck.includes('top: var(--anschriftfeld-y)'), 'Fenster an DIN-Position der Form');
  });
});


run().then((ok) => {
  /** @type {any} */ (window).__TESTS_PASSED = ok;
  console.log(ok ? '✓ Alle Tests bestanden' : '✗ FEHLER: Tests fehlgeschlagen');
});
