// @ts-check
// @adr [[ADR-OFFLINE-ADDRESS-INTELLIGENCE]]
// @adr [[ADR-JS]]
// @adr [[ADR-EVENT-DRIVEN-ARCHITECTURE]]
// @guide [[din-5008-css-architektur]]

/**
 * @file address.js — Konsolidierter Adress-, PLZ- und Geocoding-Cluster für DIN-BriefNEO (DOM- & UI-Layer).
 * Re-exportiert die rein datengetriebenen Lookup-Funktionen aus `address-data.js`.
 * Bündelt:
 *  1. AddressIntelligence.wireDOM & initSenderSync: Offline PLZ- und Großempfänger-Engine.
 */

import {
  AddressData,
  AddressIntelligence,
  BUNDESLAENDER,
  buildFirmenIndex,
  buildOrtIndex,
  fetchGzipJson,
  getDistrict,
  lowerBound,
  normalizePostcode,
  normalizeText,
  resolveCity,
  resolvePostcode
} from './address-data.js';
import { Events, eventBus, hidePopoverSafe, showPopoverSafe } from './core.js';
import { setCaretToEnd } from './document.js';
import { Field } from './field.js';
import { formatZahl } from './format.js';
import { letterState, setMeta } from './state.js';
import { applyValue, commitElement } from './state-binding.js';
import { klemmeAnSatzspiegel, markiereAktiv, verbindeCombobox } from './suggestion-list.js';

export {
  AddressData,
  AddressIntelligence,
  BUNDESLAENDER,
  buildFirmenIndex,
  buildOrtIndex,
  fetchGzipJson,
  getDistrict,
  lowerBound,
  normalizePostcode,
  normalizeText,
  resolveCity,
  resolvePostcode
};

/**
 * Statische Formular-Knoten einmal auflösen statt bei jedem Event erneut.
 * `isConnected` fängt den Fall ab, dass ein Element ersetzt wurde (Tests,
 * Re-Mount) — dann wird genau einmal neu gesucht.
 * @type {Map<string, HTMLElement | null>}
 */
const feldCache = new Map();

/** @param {string} id @returns {HTMLElement | null} */
export function feld(id) {
  let el = feldCache.get(id);
  if (!el?.isConnected) {
    el = document.getElementById(id);
    feldCache.set(id, el);
  }
  return el;
}

/**
 * Bewegt die Auswahl in einer ARIA-Listbox mit Umlauf und markiert sie.
 * Beide Vorschlagslisten (offline und Geoapify) nutzen dieselbe Routine.
 * @param {HTMLElement[]} items
 * @param {number} von Index der aktuellen Auswahl (-1 = keine)
 * @param {1 | -1} richtung
 * @returns {number} neuer Index
 */
function navigiereListe(items, von, richtung) {
  const naechster = von < 0
    ? (richtung > 0 ? 0 : items.length - 1)
    : (von + richtung + items.length) % items.length;
  for (const [idx, item] of items.entries()) {
    item.setAttribute('aria-selected', String(idx === naechster));
  }
  items[naechster]?.scrollIntoView({ block: 'nearest' });
  return naechster;
}

/**
 * Eine Delegation pro Popover statt zwei Listener pro Eintrag. Die Vorschlags-
 * listen werden bei jedem Tastendruck neu gebaut (`replaceChildren`); Listener
 * an den Einträgen würden dabei jedes Mal neu allokiert und verworfen.
 */
/** @type {WeakMap<Element, {items: any[], select: (item: any) => void, guard: boolean}>} */
const listSelectionState = new WeakMap();

/**
 * @param {HTMLElement | null} popoverEl
 * @param {any[]} items
 * @param {(item: any) => void} select
 */
export function bindListSelection(popoverEl, items, select) {
  if (!popoverEl) return;
  listSelectionState.set(popoverEl, { items, select, guard: false });
  if (popoverEl.dataset.delegated === 'true') return;
  popoverEl.dataset.delegated = 'true';

  /** @param {Event} e */
  const handle = (e) => {
    const target = e.target instanceof Element ? e.target.closest('li[data-index]') : null;
    if (!(target instanceof HTMLElement)) return;
    const state = listSelectionState.get(popoverEl);
    if (!state) return;

    if (e.type === 'keydown') {
      const ke = /** @type {KeyboardEvent} */ (e);
      if (ke.key !== 'Enter' && ke.key !== ' ') return;
      e.preventDefault();
    } else if (e.type === 'mousedown') {
      e.preventDefault(); /* Fokus im Eingabefeld halten (Desktop) */
      state.guard = true;
      setTimeout(() => { state.guard = false; }, 100);
    } else if (state.guard) {
      return; /* click nach mousedown: bereits behandelt */
    }

    const item = state.items[Number(target.dataset.index)];
    if (item) state.select(item);
  };

  popoverEl.addEventListener('mousedown', handle);
  popoverEl.addEventListener('click', handle);
  popoverEl.addEventListener('keydown', handle);
}

/**
 * Vorschlags-Limit: schmale Viewports bekommen weniger Einträge.
 * Die Zahl ist Datenlogik (wie viele Treffer die Liste aufnimmt), keine Layout-Regel —
 * deshalb hier zentral und nicht im CSS.
 */
  const SUGGESTION_BREAKPOINT_PX = 600;
/* 24 statt 12: das Popover reicht bis kurz vor den Blattrand (~25 Zeilen). */
const maxSuggestions = () => (window.innerWidth < SUGGESTION_BREAKPOINT_PX ? 10 : 24);

/**
 * Gemeinsame Eingabelogik der beiden Ort-Felder (Empfänger, Absender):
 * Nutzerabsicht aus `inputType`, 180 ms bei genau fünf Ziffern, danach
 * Präfix- und Textsuche. Nur die Trefferbehandlung unterscheidet sich und
 * kommt als Hook herein — Gruppierung, Sortierung und Rendering bleiben dort.
 * @param {HTMLElement} el
 * @param {{
 *   beiKurz: () => void,
 *   nachPlz: (treffer: any) => void,
 *   nachPraefix: (treffer: any[]) => void,
 *   nachText: (ergebnis: any, nutzerEditiert: boolean) => void,
 *   verzoegerungMs?: number,
 *   autofillAus?: boolean,
 *   leerLoeschtEditing?: boolean,
 *   textNurOhneZiffer?: boolean
 * }} hooks
 * @returns {{ stop: () => void, resetEditing: () => void }}
 */
function wireOrtEingabe(el, hooks) {
  /** @type {any} */
  let timer = null;
  let userEditing = false;
  const verzoegerung = hooks.verzoegerungMs ?? 0;

  /** @param {() => void} lauf */
  const spaeter = (lauf) => {
    if (verzoegerung <= 0) {
      lauf();
      return;
    }
    timer = setTimeout(() => {
      timer = null;
      lauf();
    }, verzoegerung);
  };

  el.addEventListener('input', (/** @type {Event} */ event) => {
    if (hooks.autofillAus && el.hasAttribute('data-autofill-aus')) return;
    if (!(event instanceof InputEvent) || !event.inputType) return;

    if (event.inputType.startsWith('delete')) userEditing = true;
    else if (event.inputType === 'insertText' && /\d/.test(event.data || '')) userEditing = false;

    const raw = Field.getValue(el).trim();
    if (!raw && hooks.leerLoeschtEditing) userEditing = false;
    if (timer) clearTimeout(timer);

    if (raw.length < 3) {
      hooks.beiKurz();
      return;
    }

    /* Fünf Ziffern: 180 ms warten, damit Weitertippen nicht mitten im Wort
       ergaenzt ("53250 Bonn" wurde sonst "53250 Bonn Bonn"). */
    const plz = raw.match(/^(\d{5})$/);
    if (plz) {
      timer = setTimeout(() => {
        timer = null;
        if (Field.getValue(el).trim() !== raw) return;
        const treffer = AddressIntelligence.lookupPlz(plz[1]);
        /* `nachPlz` meldet mit `true`, dass es eine Auswahlliste geoeffnet hat
           (PLZ mit mehreren Gemeinden) - die darf nicht sofort geleert werden. */
        const listeOffen = treffer && !userEditing ? hooks.nachPlz(treffer) : false;
        if (!listeOffen) hooks.beiKurz();
      }, 180);
      return;
    }

    /* Drei oder vier Ziffern: PLZ-Präfix. */
    const praefix = raw.match(/^(\d{3,4})$/);
    if (praefix) {
      const kandidaten = praefix[1];
      spaeter(() => {
        const treffer = AddressIntelligence.lookupPrefix(kandidaten, 15);
        if (treffer.length > 0) hooks.nachPraefix(treffer);
        else hooks.beiKurz();
      });
      return;
    }

    /* Reiner Zahlrest (z. B. sechs Ziffern) ist beim Empfänger keine
       Textsuche — der Absender sucht dagegen immer. */
    if (hooks.textNurOhneZiffer && /^\d/.test(raw)) {
      hooks.beiKurz();
      return;
    }

    spaeter(() => {
      hooks.nachText(AddressIntelligence.resolveCityInput(raw, maxSuggestions()), userEditing);
    });
  });

  return {
    stop: () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    },
    resetEditing: () => {
      userEditing = false;
    }
  };
}


/** Listener-Register (ersetzt data-wired am Ort-Feld). */
let adressfelderVerdrahtet = false;

/**
 * Wires the recipient address block in the DOM for instant offline autocomplete.
 */
AddressIntelligence.wireDOM = function wireDOM() {
  const empfOrtEl = feld('empfaenger-ort');
  const empfFirmaEl = feld('empfaenger-firma');
  const empfStrasseEl = feld('empfaenger-strasse');

  if (!empfOrtEl) return;
  if (adressfelderVerdrahtet) return;
  adressfelderVerdrahtet = true;

  // Popover suggestions container
  const suggestionsPopover = feld('plz-suggestions-popover');
  if (!suggestionsPopover) return;

  /** @type {any} */
  let firmaDebounceTimer = null;
  /** @type {{ stop: () => void, resetEditing: () => void } | null} */
  let empfOrtEingabe = null;

  const clearPopover = () => {
    if (empfOrtEingabe) empfOrtEingabe.stop();
    if (firmaDebounceTimer) {
      clearTimeout(firmaDebounceTimer);
      firmaDebounceTimer = null;
    }
    hidePopoverSafe(suggestionsPopover);
    suggestionsPopover.replaceChildren();
  };

  // userEditing wird im input-Handler direkt aus event.inputType abgeleitet
  // (delete vs. insertText). Die früheren beforeinput/keydown-Listener waren
  // doppelt; nur der Popover-Klick muss den Zustand zurücksetzen.
  suggestionsPopover.addEventListener('mousedown', () => {
    if (empfOrtEingabe) empfOrtEingabe.resetEditing();
  });

  // Schutz vor Überschreiben: Manuelle Tastatureingaben entwerten den Auto-Ursprung
  /** @param {HTMLElement} el */
  const trackManualInput = (el) => {
    el.addEventListener('input', (/** @type {Event} */ e) => {
      const ev = /** @type {InputEvent} */ (e);
      if (!ev.isComposing) {
        /* Nur ein echtes Nutzereingreifen raeumt die Ziel-Sperre ab und hebt
         * data-autofill-aus auf. Sonst loescht ein programmatisch gefuelltes
         * Feld seine eigene Sperre: der Clipboard-Import setzt targetLock und
         * schickt danach ein synthetisches input-Event (B3-01, geprueft
         * 2026-11-12). `isTrusted` ist bei dispatchEvent() false. */
        if (ev.isTrusted) {
          if (el === empfOrtEl) AddressIntelligence.targetLock = null;
          el.removeAttribute('data-autofill-aus');
          /* Herkunft ist jetzt Nutzertext: ersetzt data-autofilled. */
          setMeta(letterState, el.id, { herkunft: 'manuell' });
        }
      }
    });
  };
  trackManualInput(empfOrtEl);
  if (empfFirmaEl) trackManualInput(empfFirmaEl);

  // Eingabe im Ort-Feld (Case A & B & Universelles Suchfeld)
  empfOrtEingabe = wireOrtEingabe(empfOrtEl, {
    autofillAus: true,
    leerLoeschtEditing: true,
    textNurOhneZiffer: true,
    beiKurz: clearPopover,
    nachPlz: (res) => {
      /* Mehrere amtliche Gemeinden an dieser PLZ (01945: elf) sind eine
         Auswahl, kein Autofill (Vorgabe 2026-12-10). */
      const gemeinden = AddressIntelligence.gemeindenFuer(res.plz);
      if (gemeinden.length > 1) {
        const zeilen = AddressIntelligence.zeilenFuerPlz(res.plz, res.city);
        renderUniversalSuggestions(zeilen, zeilen.length, empfOrtEl, empfFirmaEl, empfStrasseEl, suggestionsPopover, null, true);
        return true;
      }
      const completed = `${res.plz} ${res.city}`;
      applyValue('empfaenger-ort', completed, 'auto');
      AddressIntelligence.targetLock = { plz: res.plz, city: res.city };

      /* Kein automatisches Firmenfeld mehr: PLZ + Ort ist der Zweck des
         Feldes. Ein Grossempfaenger an der PLZ fuellt hoechstens den
         Strassen-Platzhalter, nie das Firmenfeld (2026-12-10). */
      if (res.isGrosskunde && res.grosskunde && empfStrasseEl && !Field.getValue(empfStrasseEl).trim()) {
        empfStrasseEl.setAttribute('data-placeholder', '(Großempfänger – Straße entfällt)');
      }

      eventBus.publish(Events.DOCUMENT_SAVE_REQUESTED, { debounce: false });
    },
    nachPraefix: (matches) => {
      const isDirectPlzList = matches.every((m) => m.isSinglePlz && m.plz);
      renderUniversalSuggestions(matches, matches.length, empfOrtEl, empfFirmaEl, empfStrasseEl, suggestionsPopover, null, isDirectPlzList);
    },
    nachText: (res, nutzerEditiert) => {
      if (res.mode === 'single_fill' && res.plz && res.city && !nutzerEditiert) {
        applyValue('empfaenger-ort', `${res.plz} ${res.city}`, 'auto');
        AddressIntelligence.targetLock = { plz: res.plz, city: res.city };
        setCaretToEnd(empfOrtEl);
        eventBus.publish(Events.DOCUMENT_SAVE_REQUESTED, { debounce: false });
        clearPopover();
        return;
      }
      if (res.items.length > 0) {
        const isPlzList = res.mode === 'city_plzs';
        renderUniversalSuggestions(res.items, res.totalCount, empfOrtEl, empfFirmaEl, empfStrasseEl, suggestionsPopover, null, isPlzList);
      } else {
        clearPopover();
      }
    }
  });

  /* Absender-Ort: dieselbe Offline-Liste wie der Empfänger, aber bewusst OHNE
     Großkunden und ohne Firmenfeld — der Absender ist eine Person oder Stelle,
     keine Behörde. Die Liste hängt per CSS-Anker an DIESEM Feld
     (--anchor-absender-ort), damit sie immer darunter aufklappt. */
  const absOrtEl = feld('absender-ort');
  if (absOrtEl) {
    /** @param {string} plz @param {string} city */
    const schreibeAbsender = (plz, city) => {
      applyValue('absender-ort', `${plz || ''} ${city || ''}`.trim(), 'auto');
      /* initSenderSync haengt an DOCUMENT_CHANGED (bisher nur Undo/Redo/Reset).
         Ohne dieses Signal blieb die Ruecksendezeile leer, wenn der Ort aus der
         Vorschlagsliste kam statt getippt zu werden (gemeldet 2026-11-22). */
      eventBus.publish(Events.DOCUMENT_CHANGED, { origin: 'auto', feld: 'absender-ort' });
      eventBus.publish(Events.DOCUMENT_SAVE_REQUESTED, { debounce: false });
    };

    /** @param {Array<any>} liste @param {boolean} [alle] */
    const zeichneAbsender = (liste, alle = false) =>
      renderUniversalSuggestions(
        liste,
        liste.length,
        absOrtEl,
        null,
        null,
        suggestionsPopover,
        absOrtEl,
        alle,
        {
          nurOrte: true,
          /** @param {any} item */
          beiWahl: (item) => {
            /* Stadtsammelzeile ("Neustadt (9 PLZs)"): erst die PLZ zeigen. */
            if ((item.plzCount || 0) > 1 && !item.plz) {
              zeichneAbsender(AddressIntelligence.lookupCityPlzs(item.city), true);
              return true;
            }
            schreibeAbsender(item.plz || '', item.city || item.name || '');
            setCaretToEnd(absOrtEl);
            hidePopoverSafe(suggestionsPopover);
            return true;
          }
        }
      );

    /* Wie beim Empfaenger: Loeschen ist Nutzerabsicht. Ohne diese Spur hat der
       5-Ziffern-Zweig den Ort nach dem Loeschen sofort wieder eingesetzt
       ("53111 B" -> "53111" -> "53111 Bonn", gemeldet 2026-11-22). */
    wireOrtEingabe(absOrtEl, {
      verzoegerungMs: 120,
      beiKurz: () => hidePopoverSafe(suggestionsPopover),
      nachPlz: (res) => {
        const gemeinden = AddressIntelligence.gemeindenFuer(res.plz);
        if (gemeinden.length > 1) {
          zeichneAbsender(AddressIntelligence.zeilenFuerPlz(res.plz, res.city), true);
          return true;
        }
        schreibeAbsender(res.plz, res.city);
      },
      nachPraefix: (matches) => {
        const isPlzList = matches.every((m) => m.isSinglePlz && m.plz);
        zeichneAbsender(matches, isPlzList);
      },
      nachText: (res) => zeichneAbsender(res.items, res.mode === 'city_plzs')
    });
  }

  // Case C: Eingabe im Firma-Feld (Großkunden & Behörden Direkt-Lookup)
  if (empfFirmaEl) {
    empfFirmaEl.addEventListener('input', (/** @type {Event} */ ev) => {
      // Fiktive Testbrief-Firma: kein Grosskunden-Lookup.
      if (empfFirmaEl.hasAttribute('data-autofill-aus')) return;
      if (!(ev instanceof InputEvent) || !ev.inputType) return;
      const rawText = Field.getValue(empfFirmaEl).trim();

      if (firmaDebounceTimer) clearTimeout(firmaDebounceTimer);

      if (rawText.length < 3) {
        clearPopover();
        return;
      }

      firmaDebounceTimer = setTimeout(() => {
        const maxItems = maxSuggestions();
        /** @type {Array<any>} */
        const matches = AddressIntelligence.firmenIndex ? AddressIntelligence.firmenIndex.search(rawText, maxItems) : [];
        if (matches.length > 0) {
          const formatted = matches.map((/** @type {any} */ m) => ({
            plz: m.plz,
            name: m.name,
            city: m.city,
            typ: m.typ,
            district: AddressIntelligence.getDistrict(m.plz),
            isSinglePlz: true
          }));
          renderUniversalSuggestions(formatted, matches.length, empfOrtEl, empfFirmaEl, empfStrasseEl, suggestionsPopover, empfFirmaEl);
        } else {
          clearPopover();
        }
      }, 150);
    });
  }

  // Keyboard navigation in suggestions popover
  /** @param {KeyboardEvent} e */
  const handleKeyNav = (e) => {
    if (!suggestionsPopover.matches(':popover-open')) return;

    const items = Array.from(suggestionsPopover.querySelectorAll('li:not([aria-disabled="true"])'));
    if (items.length === 0) return;

    const feldEl = e.currentTarget instanceof HTMLElement ? e.currentTarget : null;
    const currentIndex = items.findIndex(item => item.getAttribute('aria-selected') === 'true');

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const neu = navigiereListe(
        /** @type {HTMLElement[]} */ (items),
        currentIndex,
        e.key === 'ArrowDown' ? 1 : -1
      );
      /* Die Auswahl bleibt im Feld; der Screenreader erfaehrt die markierte
         Zeile ueber aria-activedescendant (WAI-ARIA-Combobox). */
      if (feldEl) markiereAktiv(feldEl, /** @type {HTMLElement} */ (items[neu]));
    } else if (e.key === 'Enter') {
      if (items.length > 0) {
        e.preventDefault();
        const targetIndex = Math.max(currentIndex, 0);
        items[targetIndex]?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      hidePopoverSafe(suggestionsPopover);
      if (feldEl) feldEl.removeAttribute('aria-activedescendant');
    }
  };

  /* Alle drei Felder fuellen dasselbe Popover: Tab/Blur schliesst die Liste
     (Hover ist kein Zustand, gemeldet 2026-11-22), keydown navigiert sie.
     Ohne den keydown hier reagierte die Absender-Liste nicht auf Pfeile/Enter
     (gemessen 2026-11-22). */
  const comboboxFelder = /** @type {HTMLElement[]} */ (
    [empfOrtEl, empfFirmaEl, absOrtEl].filter((el) => el instanceof HTMLElement)
  );
  for (const el of comboboxFelder) {
    verbindeCombobox(el, suggestionsPopover);
    el.addEventListener('blur', () => {
      hidePopoverSafe(suggestionsPopover);
      el.removeAttribute('aria-activedescendant');
    });
    /* Tippen entwertet die markierte Zeile sofort — der Neuaufbau ist
       debounced, die Markierung darf nicht so lange auf eine alte ID zeigen. */
    el.addEventListener('input', () => el.removeAttribute('aria-activedescendant'));
    el.addEventListener('keydown', handleKeyNav);
  }
  /* Ein Popover, drei Comboboxen: `aria-expanded` folgt dem nativen
     `toggle`-Ereignis, damit es keinen zweiten Zustandspfad gibt. */
  suggestionsPopover.addEventListener('toggle', (e) => {
    const offen = /** @type {ToggleEvent} */ (e).newState === 'open';
    for (const el of comboboxFelder) {
      /* Eine Liste, drei Felder: nur das fokussierte Feld ist „expanded". */
      el.setAttribute('aria-expanded', String(offen && document.activeElement === el));
      if (!offen) el.removeAttribute('aria-activedescendant');
    }
  });
};

/**
 * Ab dieser PLZ-Zahl lohnt eine Stadt-Zeile mit Unterliste.
 *
 * Darunter ist die Unterliste nur ein zusaetzlicher Klick fuer dieselbe
 * Information: "troi" zeigte eine Zeile "Troisdorf (3 PLZs)", die man erst
 * aufklappen musste (gemeldet 2026-11-12). Bis 7 PLZs stehen sie direkt in
 * der Liste, ab 8 bleibt die Zeile (sonst wird die Liste lang und unruhig).
 */
export const GRUPPE_AB_PLZ = 8;

/**
 * Klappt Stadt-Zeilen mit wenigen PLZs direkt in die Liste aus.
 *
 * Name vs. Zweck (docs/meta/SEMANTIC-ANCHORS.md, Abschnitt 3): "flach" meint
 * die DATENFORM (Sammelzeilen zu Einzelzeilen), das Muster heisst
 * **Progressive Disclosure**.
 *
 * Muster: **Progressive Disclosure** — grosse Staedte bleiben eine Zeile
 * ("Neustadt · 9 PLZs"), kleine klappen sofort auf. Ueber `GRUPPE_AB_PLZ`
 * entscheidet die Datenlage, nicht die Ansicht.
 *
 *
 * Entfernt dabei Dubletten: `resolveCityInput('troi')` liefert sowohl
 * "Troisdorf (3 PLZs)" als auch "Troisdorf 53840" — nach dem Ausklappen waere
 * die 53840 zweimal da. Der Schluessel enthaelt den Typ, damit eine Behoerde
 * mit derselben PLZ nicht verschwindet.
 * @param {Array<any>} liste
 * @param {number} [limit] Obergrenze der AUSGEGEBENEN Zeilen. Ohne sie lieferte
 *   "neu" 38 Zeilen, obwohl die Liste auf 12 Treffer begrenzt war (gemessen
 *   2026-11-22) — das Aufklappen passiert nach der Begrenzung.
 * @returns {Array<any>}
 */
export function flacheVorschlaege(liste, limit = Number.POSITIVE_INFINITY) {
  const out = [];
  const gesehen = new Set();
  for (const item of liste) {
    if (out.length >= limit) break;
    const plzAnzahl = item.plzCount || 0;
    const ausklappen = item.typ === 'Stadt' && !item.isSinglePlz && plzAnzahl > 1 && plzAnzahl < GRUPPE_AB_PLZ;
    for (const eintrag of ausklappen ? AddressIntelligence.lookupCityPlzs(item.city) : [item]) {
      /* PLZ + Gemeinde: mehrere Gemeinden an einer PLZ (01945) sind eigene
         Zeilen, keine Dubletten (2026-12-10). */
      const schluessel = `${eintrag.typ || ''}|${eintrag.plz || ''}|${eintrag.city || eintrag.name || ''}`;
      if (gesehen.has(schluessel)) continue;
      gesehen.add(schluessel);
      out.push(eintrag);
      if (out.length >= limit) break;
    }
  }
  return out;
}

/**
 * Kuerzt generische Bestandteile aus Organisationsnamen fuer die ANZEIGE
 * ("Deutsche Postbank AG Niederlassung Hamburg (Giro)" -> "Deutsche Postbank AG
 * Hamburg (Giro)"). Gesucht und gespeichert wird weiter der volle Name; der
 * Tooltip der Zeile zeigt ihn.
 * @param {string} name
 * @returns {string}
 */
export function verkuerzeName(name) {
  return String(name || '')
    .replace(/\b(?:eine\s+)?(?:Niederlassung|Filiale|Geschäftsstelle|Hauptverwaltung|Belegarchiv)(?:\s+(?:der|des))?\s*/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Anzahl der Ortstoene. Reihenfolge im CSS: Goldwinkel-Abstaende (weit auseinander). */
export const ORT_FARBEN = 20;

/**
 * Vergibt die Pastellfarben (1..ORT_FARBEN) in der Reihenfolge der Liste.
 *
 * Nicht per Hash: dabei fielen zwei verschiedene Orte regelmaessig auf
 * denselben Ton ("ten" -> Teningen und Tensfeld beide gruen, gemeldet
 * 2026-11-13). Hier bekommt jeder NEUE Ort den naechsten freien Ton, gleiche
 * Orte (auch spaeter in der Liste) denselben. Damit sind benachbarte Gruppen
 * immer unterscheidbar, solange die Liste nicht mehr als ORT_FARBEN Orte hat;
 * danach wiederholen sich die Toene.
 *
 * Der Schluessel besteht aus Name + Bundesland + Kreis - ohne Stadtteil.
 * Stadtteile und der Platzhalter "Grossempfaenger" spalten die Farbe nicht
 * mehr: alle PLZ einer Stadt tragen denselben Vollton (Troisdorf 53840/42/44,
 * Neuwied 56562-56567, Bonn ein Ton statt drei; Vorgabe 2026-12-10).
 * Das Bundesland allein reichte nicht: "neustadt" liefert fuenf bayerische
 * Staedte, die alle als "Neustadt (Bayern)" erscheinen (gemessen 2026-11-22).
 * Mit dem Kreis werden vier davon getrennt; nur 92660/95514 bleiben zusammen,
 * weil sie im selben Landkreis liegen - dafuer waere der 8-stellige
 * Gemeindeschluessel noetig.
 *
 * @param {Array<any>} eintraege
 * @param {(eintrag: any) => string} [kreisVon] liefert den Kreis-Schluessel
 *   je Eintrag (die Liste selbst traegt ihn nicht immer).
 * @returns {string[]} Farbe je Eintrag, gleiche Laenge wie `eintraege`
 */
export function farbenFuerListe(eintraege, kreisVon) {
  const jeOrt = new Map();
  let naechste = 1;
  return eintraege.map((eintrag) => {
    const kreis = eintrag.kreisKey || (kreisVon ? kreisVon(eintrag) : '') || '';
    /* Ein Ton je Kreis: alle Gemeinden eines Landkreises teilen ihn, die
       Kreisstadt traegt ihn voll, die uebrigen abgeschwaecht (data-ort-stufe).
       Ohne Kreis (Altbestand) bleibt der Ortsname der Schluessel. */
    const ort = kreis || `${eintrag.city || eintrag.name || ''}|${eintrag.state || ''}`;
    if (!jeOrt.has(ort)) {
      jeOrt.set(ort, String(naechste));
      naechste = (naechste % ORT_FARBEN) + 1;
    }
    return jeOrt.get(ort);
  });
}

/**
 * Zusatztext einer Vorschlagszeile in fester Rangfolge (Vorgabe 2026-12-10):
 *  1. echter Stadtteil        -> "Altenrath"
 *  2. sonst Grossempfaenger    -> "BwConsulting GmbH"
 *  3. sonst Landkreis          -> "Landkreis Neuwied"
 * Der Platzhalter "Grossempfaenger" ist kein Stadtteil und faellt durch.
 * @param {any} item Vorschlag (braucht `district`, `plz`, `typ`)
 * @returns {string} Zusatz ohne fuehrendes "·", leer wenn nichts passt
 */
export function vorschlagZusatz(item, { mehrereKreise = false } = {}) {
  if (!item || (item.typ && item.typ !== 'Stadt')) return '';
  const city = String(item.city || item.name || '').trim();
  const stadtteil = ersterStadtteil(item.district, city);
  if (stadtteil) return stadtteil;
  /* Der Kreis ist reine Disambiguierung: nur wenn derselbe Ortsname in dieser
     Liste in mehreren Kreisen vorkommt (Neustadt), nie pauschal und nie bei
     kreisfreien Staedten - dort waere "Kreisfreie Stadt Bonn" nur die Stadt
     selbst (Vorgabe 2026-12-10). Betriebsnamen erscheinen hier nicht mehr. */
  if (!mehrereKreise || !item.plz) return '';
  const kreis = AddressIntelligence.getKreis(item.plz) || '';
  if (!kreis || istKreisfreierKreis(kreis)) return '';
  return kreis;
}

/** @param {string} kreis @returns {boolean} */
function istKreisfreierKreis(kreis) {
  return (
    /^(Kreisfreie Stadt|Stadtkreis|Landeshauptstadt|Hansestadt|Freie und Hansestadt)\b/i.test(kreis) ||
    /,\s*(?:kreisfreie Stadt|Stadt|Freie und Hansestadt)\s*$/i.test(kreis)
  );
}

/**
 * Erster echter Stadtteil aus der Daten-Spalte. Drei Aufraeumarbeiten, weil
 * die Spalte drei Formen kennt (gemessen 2026-12-10):
 *  - "Much"                 = nur der Ortsname wiederholt -> kein Stadtteil
 *  - "Bornheim (Roisdorf)"  = Stadt plus Klammerliste -> "Roisdorf"
 *  - "Troisdorf-Mitte, ..." = echte Teile -> erster davon
 * @param {unknown} district
 * @param {string} city
 * @returns {string}
 */
function ersterStadtteil(district, city) {
  const roh = String(district ?? '').trim();
  if (!roh || /empfänger/i.test(roh)) return '';
  const klammer = roh.match(/^([^()]+?)\s*\(([^)]*)\)$/);
  const basis = klammer && klammer[1].trim().toLowerCase() === city.toLowerCase()
    ? klammer[2].split(',')[0].trim()
    : roh.split(',')[0].trim();
  return basis.toLowerCase() === city.toLowerCase() ? '' : basis;
}

/**
 * Renders the suggestions popover with type badges and color coding.
 * @param {Array<any>} matches
 * @param {number} totalCount
 * @param {HTMLElement} ortEl
 * @param {HTMLElement | null} firmaEl
 * @param {HTMLElement | null} strasseEl
 * @param {HTMLElement} popoverEl
 * @param {HTMLElement | null} [anchorEl]
 * @param {boolean} [isPlzList=false]
 * @param {{ nurOrte?: boolean, beiWahl?: (item: any) => boolean }} [optionen]
 *   `nurOrte`: Firmen/Behoerden ausblenden (Absender). `beiWahl`: eigene
 *   Auswahl-Logik; `true` = behandelt.
 */
/* @review 2026-11-22 EINZIGER Renderer fuer Ortslisten (Empfaenger + Absender).
   Optionen: nurOrte (keine Firmen im Absender), beiWahl (eigene Auswahl).
   Nicht wieder eine zweite Kopie daneben bauen. */
function renderUniversalSuggestions(matches, totalCount, ortEl, firmaEl, strasseEl, popoverEl, anchorEl = null, isPlzList = false, optionen = {}) {
  /* Neuaufbau: die Markierung der alten Liste ist damit ungueltig. Das
     fokussierte Feld ist der Traeger — anchorEl ist bei den Ort-Pfaden null. */
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.removeAttribute('aria-activedescendant');
  }
  const render = () => {
    popoverEl.replaceChildren();

    /**
     * @param {string} cls
     * @param {string} text
     * @returns {HTMLSpanElement}
     */
    const span = (cls, text) => {
      const s = document.createElement('span');
      s.className = cls;
      Field.setValue(s, text);
      return s;
    };

    /** @param {any} item */
    const selectItem = (item) => {
      /* Eigene Auswahl (Absender-Ort): der Aufrufer entscheidet, was mit dem
         Treffer passiert, und meldet mit `true`, dass er ihn behandelt hat. */
      if (optionen.beiWahl?.(item)) return;
      /* Stadtteil-Gruppe (grosse Stadt): deren PLZ anzeigen. */
      if (Array.isArray(item.plzs)) {
        renderUniversalSuggestions(item.plzs, item.plzs.length, ortEl, firmaEl, strasseEl, popoverEl, anchorEl, true);
        return;
      }
      // Stadt mit mehreren PLZs: sofort die PLZ-Liste öffnen.
      if (item.typ === 'Stadt' && !item.isSinglePlz) {
        const plzs = AddressIntelligence.lookupCityPlzs(item.city);
        renderUniversalSuggestions(plzs, plzs.length, ortEl, firmaEl, strasseEl, popoverEl, anchorEl, true);
        return;
      }

      const auswahl = AddressIntelligence.applySelection(item, ortEl, firmaEl, strasseEl);
      for (const id of auswahl.auto) {
        const el = document.getElementById(id);
        if (el) commitElement(el, 'auto', { renderIt: false });
      }
      AddressIntelligence.targetLock = { city: item.city, plz: item.plz };
      setCaretToEnd(anchorEl || ortEl);
      eventBus.publish(Events.DOCUMENT_SAVE_REQUESTED, { debounce: false });
      hidePopoverSafe(popoverEl);
    };

    /* Exakte Stadt-Treffer (city_plzs) zeigen ALLE PLZ dieser Stadt; nur
       gemischte Vorschlagslisten werden auf die Listengroesse gekappt. */
    /* Reihenfolge: erst Orte (Stadtteile), dann Behörden/Gerichte, dann Firmen.
       Innerhalb der Blöcke bleibt die Trefferreihenfolge erhalten. */
    const rang = (/** @type {any} */ e) => {
      const t = (e.typ || 'Stadt').toLowerCase();
      if (t === 'stadt') return 0;
      if (t === 'behörde' || t === 'behoerde' || t === 'gericht') return 1;
      return 2;
    };
    /* Der Absender zeigt nur Orte: eine Stadt bringt aus lookupCityPlzs auch
       ihre Grossempfaenger mit, die gehoeren nicht in die Ruecksendezeile.
       Bei einer Grossempfaenger-PLZ (53840 = BwConsulting, city Troisdorf)
       bleibt der ORT der Text der Zeile - der Betrieb gehoert ins Firmenfeld,
       nicht in die Rucksendezeile (gemeldet 2026-11-22). */
    const quelle = optionen.nurOrte
      ? matches.filter(istOrt).map((e) => {
          if (e.city && e.name && e.city !== e.name) {
            return { ...e, name: e.city, typ: 'Stadt' };
          }
          return e;
        })
      : matches;
    const eintraege = flacheVorschlaege(quelle, isPlzList ? Number.POSITIVE_INFINITY : maxSuggestions())
      .toSorted((a, b) => {
        const ra = rang(a);
        const rb = rang(b);
        if (ra !== rb) return ra - rb;
        /* Innerhalb von Block 1: Zeilen MIT Stadtteil zuerst, die ohne
           Zusatzangabe (219 von 284 in Berlin) nach hinten. */
        if (ra === 0) {
          const ha = a.district ? 0 : 1;
          const hb = b.district ? 0 : 1;
          if (ha !== hb) return ha - hb;
        }
        return 0;
      });

    if (!eintraege.length) {
      hidePopoverSafe(popoverEl);
      return;
    }

    /* Farbe: alle PLZ einer Stadt tragen denselben Ton (Stadt + Land + Kreis).
       Das Bundesland und der Kreis trennen nur Gleichnamige in verschiedenen
       Regionen - dort bleibt der Name mehrdeutig. */
    const farben = farbenFuerListe(eintraege, (e) => (e.plz ? AddressIntelligence.getKreisKey(e.plz) : ''));

    /* Kommt ein Ortsname in dieser Liste in mehreren Kreisen vor? Nur dann
       zeigt die Zusatzspalte den Kreis. */
    /** @type {Map<string, Set<string>>} */
    const kreiseJeName = new Map();
    for (const e of eintraege) {
      const n = e.name || e.city || '';
      if (!n) continue;
      let set = kreiseJeName.get(n);
      if (!set) {
        set = new Set();
        kreiseJeName.set(n, set);
      }
      set.add(e.plz ? AddressIntelligence.getKreisKey(e.plz) || '' : '');
    }

    eintraege.forEach((item, index) => {
      const li = document.createElement('li');
      li.className = 'suggestion-item';
      /* Stabile ID fuer aria-activedescendant am Feld (WAI-ARIA-Combobox).
         Die Liste wird bei jedem Tastendruck neu gebaut; der Index ist stabil. */
      if (popoverEl.id) li.id = `${popoverEl.id}-opt-${index}`;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', index === 0 ? 'true' : 'false');
      /* Ortsfarbe: verschiedene Orte = verschiedene Toene, gleiche Stadt
         durchgehend gleich (siehe farbenFuerListe). */
      /* Großempfänger/Behörden bekommen KEINE Ortsfarbe: sie sind keine Orte,
         und eine lange Liste davon soll ruhig bleiben (2026-11-22). */
      if ((item.typ || 'Stadt') === 'Stadt') li.dataset.ortFarbe = farben[index];

      // Typ als Datum ins Markup; das Aussehen entscheidet das CSS (beide Listen).
      const typLower = (item.typ || '').toLowerCase();
      li.dataset.typ = typLower === 'behörde' ? 'behoerde' : typLower || 'city';
      /* Kreisstadt = voller Ton, uebrige Gemeinden desselben Kreises = leicht.
         Ohne amtliche Gemeinde (Altbestand) bleibt es beim bisherigen Vollton. */
      if ((item.typ || 'Stadt') === 'Stadt' && typeof item.kreisstadt === 'boolean') {
        li.dataset.ortStufe = item.kreisstadt ? 'voll' : 'leicht';
      }

      const leftWrapper = document.createElement('span');
      leftWrapper.className = 'suggestion-main';

      // PLZ falls vorhanden
      if (item.plz) {
        leftWrapper.appendChild(span('plz-val', item.plz));
        leftWrapper.appendChild(document.createTextNode(' '));
      }

      // Name
      leftWrapper.appendChild(span('city-val', verkuerzeName(item.name)));

      /* Kein [Firma]/[Behörde]-Badge mehr: der Typ steckt in der Farbe des
         Balkens und der Schrift (CSS, data-typ). Die Stadt steht als Zusatz. */
      if (item.typ && item.typ !== 'Stadt') {
        leftWrapper.appendChild(span('city-sub', `· ${item.city}`));
      } else if (!item.isSinglePlz && (item.plzCount || 0) > 1) {
        leftWrapper.appendChild(span('city-sub', `· ${formatZahl(item.plzCount)} PLZs`));
      }

      li.appendChild(leftWrapper);

      /* Zusatz in fester Rangfolge: Stadtteil, sonst Grossempfaenger-Name,
         sonst Landkreis (siehe vorschlagZusatz). Nur Anzeige - der Klick
         fuellt weiterhin allein das Ortsfeld. */
      const mehrereKreise = (kreiseJeName.get(item.name || item.city || '')?.size || 0) > 1;
      const zusatz = vorschlagZusatz(item, { mehrereKreise });
      const extraText = zusatz ? `· ${zusatz}` : '';
      /* WCAG 1.4.1 ("Farbe nie als einziges Mittel"): Bei Firmen, Behoerden und
         Gerichten steckt der Typ sonst NUR in der Farbe (data-typ -> color).
         Deshalb zusaetzlich als Text - im Tooltip und fuer Vorleseprogramme
         (.sr-only), ohne die Liste lauter zu machen (Vorgabe 2026-11-22). */
      const typWort = item.typ && item.typ !== 'Stadt' ? String(item.typ) : '';
      const titelZusatz = typWort || zusatz;
      if (titelZusatz) li.title = `${item.name || item.city || ''} — ${titelZusatz}`;
      if (typWort) {
        const nurVorlesen = document.createElement('span');
        nurVorlesen.className = 'sr-only';
        nurVorlesen.textContent = ` — ${typWort}`;
        li.appendChild(nurVorlesen);
      }
      if (extraText) {
        li.appendChild(document.createTextNode(' '));
        li.appendChild(span('district-val', extraText));
      }

      li.dataset.index = String(index);
      popoverEl.appendChild(li);
    });

    // Hinweiszeile wenn mehr Treffer als Limit vorhanden (NICHT bei reinen PLZ-Listen einer Stadt!)
    // Valide ARIA-Hierarchie: Als li[role="option"][aria-disabled="true"] im ul[role="listbox"]
    const maxItems = maxSuggestions();
    if (!isPlzList && totalCount > maxItems) {
      const hintLi = document.createElement('li');
      hintLi.className = 'suggestion-hint';
      hintLi.setAttribute('role', 'option');
      hintLi.setAttribute('aria-disabled', 'true');
      hintLi.setAttribute('aria-selected', 'false');
      Field.setValue(hintLi, `${formatZahl(totalCount)} Treffer – tippe weiter`);
      popoverEl.appendChild(hintLi);
    }

    bindListSelection(popoverEl, eintraege, selectItem);
    /* So weit nach unten wie das Blatt erlaubt (20 mm Rand) — weniger
       Scrollen bei langen Listen (Vorgabe 2026-11-22). */
    klemmeAnSatzspiegel(popoverEl, /** @type {HTMLElement} */ (anchorEl || ortEl));
  };

  render();

  showPopoverSafe(popoverEl);
}

/**
 * Abbreviates the first name (e.g., "Moritz Baumeister" -> "M. Baumeister")
 * @param {string} fullName
 * @returns {string}
 */
function abbreviateName(fullName) {
  if (!fullName) return '';
  const parts = fullName.trim().split(/\s+/);
  if (parts.length < 2) return fullName;
  let idx = 0;
  const titles = [];
  while (idx < parts.length - 1 && parts[idx].endsWith('.')) {
    titles.push(parts[idx]);
    idx++;
  }
  if (idx >= parts.length - 1) return fullName;
  const firstName = parts[idx];
  const rest = parts.slice(idx + 1).join(' ');
  const prefix = titles.length ? `${titles.join(' ')} ` : '';
  return `${prefix}${firstName.charAt(0).toUpperCase()}. ${rest}`;
}


/**
 * Synchronizes the sender information from the info block to the return address line
 * and the signature name.
 */
export function initSenderSync() {
  const infoName = feld('absender-name');
  const infoStreet = feld('absender-strasse');
  const infoCity = feld('absender-ort');
  const absender = feld('rucksendeangabe');
  const unterschrift = feld('unterschrift');

  /* DEGRADATION STATT ABBRUCH (Invariante 2026-11-22): nur das Ziel ist
     Pflicht — ohne Ruecksendezeile gibt es nichts zu spiegeln. Jedes Quellfeld
     wird einzeln verdrahtet; fehlt eines, bleibt sein Segment leer
     (Field.getValue(null) === ''), die anderen arbeiten weiter. Vorher stand
     hier ein Guard ueber ALLE fuenf Felder: ein fehlendes Feld haette die
     ganze Absender-Spiegelung abgeschaltet. */
  if (!absender) return;

  /** @param {HTMLElement | null} el @returns {string} */
  const lies = (el) => Field.getValue(el).trim();

  /* Segment-Spiegelung (Vorgabe 2026-11-22): die Ruecksendezeile besteht aus
     hoechstens drei Teilen (Name • Strasse • Ort). Ein Feld aendert nur SEIN
     Segment — ein von Hand editierter Ort bleibt stehen, wenn spaeter der Name
     geaendert wird. */
  /** @type {string[]} */
  let segmente = ['', '', ''];
  /* Nur eine Zeile mit drei Teilen laesst sich feldweise spiegeln. Wer etwas
     Freies hineinschreibt ("EIGENE ZEILE VON HAND"), behaelt sie komplett. */
  let strukturiert = true;
  /**
   * @param {string} text
   * @param {boolean} [manuell] true = Nutzer hat getippt (dann entscheidet die
   *   Struktur, ob feldweise gespiegelt werden darf); false = wir lesen nur.
   */
  const setzeSegmente = (text, manuell = false) => {
    const teile = String(text || '').split(' • ');
    if (manuell) strukturiert = teile.length >= 3 || String(text || '').trim() === '';
    segmente = [0, 1, 2].map((i) => (teile[i] ?? '').trim());
  };
  setzeSegmente(lies(absender));

  /** @type {'unklar'|'auto'|'manuell'} */
  let unterschriftModus = 'unklar';
  let schreibeGerade = false;

  /** @param {HTMLElement | null} el @param {string} wert */
  const schreibe = (el, wert) => {
    if (!el) return;
    schreibeGerade = true;
    Field.setValue(el, wert);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    schreibeGerade = false;
  };

  /**
   * Uebernimmt genau ein Absenderfeld in sein Segment und schreibt die Zeile.
   * @param {number} i
   * @param {string} roh
   */
  const spiegleFeld = (i, roh) => {
    if (!strukturiert) return;
    if (segmente.every((p) => p === '')) {
      /* Leere Zeile: alle drei Teile aus den Feldern aufbauen. */
      segmente = [abbreviateName(lies(infoName)), lies(infoStreet), lies(infoCity)];
    } else {
      segmente[i] = i === 0 ? abbreviateName(roh.trim()) : roh.trim();
    }
    const neu = segmente.filter((p) => p.length > 0).join(' • ');
    if (lies(absender) !== neu) schreibe(absender, neu);
  };

  /* Von Hand geaendert: Segmente aus dem Text uebernehmen. Ab dann bleiben sie
     stehen, bis das zugehoerige Absenderfeld wieder angefasst wird. */
  absender.addEventListener('input', () => {
    if (schreibeGerade) return;
    setzeSegmente(lies(absender), true);
    setMeta(letterState, 'rucksendeangabe', { herkunft: 'manuell' });
  });

  unterschrift?.addEventListener('input', () => {
    if (schreibeGerade) return;
    unterschriftModus = 'manuell';
  });

  const spiegleUnterschrift = () => {
    if (!unterschrift) return; /* Feld nicht vorhanden: nichts zu spiegeln. */
    const name = lies(infoName);
    const jetzt = lies(unterschrift);
    if (unterschriftModus === 'unklar') {
      unterschriftModus = jetzt === '' || jetzt === name ? 'auto' : 'manuell';
    }
    if (unterschriftModus === 'auto' && jetzt !== name) schreibe(unterschrift, name);
  };

  /* Quelle -> Segment in einer Tabelle: input-Listener und das
     DOCUMENT_CHANGED-Update benutzen dieselbe Zuordnung. */
  /** @type {Array<[string, HTMLElement | null, number]>} */
  const quellfelder = [
    ['absender-name', infoName, 0],
    ['absender-strasse', infoStreet, 1],
    ['absender-ort', infoCity, 2]
  ];

  for (const [, el, i] of quellfelder) {
    el?.addEventListener('input', () => {
      spiegleFeld(i, lies(el));
      if (i === 0) spiegleUnterschrift();
    });
  }

  eventBus.subscribe(Events.DOCUMENT_CHANGED, (/** @type {any} */ payload) => {
    /* Undo/Redo/Reset: Segmente aus dem Zustand neu lesen.
       Auswahl aus einer Vorschlagsliste (payload.feld): NUR dieses Segment
       nachziehen - sonst blieb die Zeile beim getippten Fragment stehen
       (gemeldet 2026-11-22: "Kettelers" statt "Kettelerstrasse"). */
    const quelle = quellfelder.find(([id]) => id === payload?.feld);
    if (quelle) {
      const [, el, i] = quelle;
      spiegleFeld(i, lies(el));
    } else {
      setzeSegmente(lies(absender));
    }
    spiegleUnterschrift();
  });
}

/* =========================================================================================
 * 5. OFFLINE-ORTSVORSCHLAEGE
 * ========================================================================================= */

/**
 * Ist der Eintrag ein ORT (und keine Firma)?
 *
 * `typ` allein reicht nicht: Grossempfaenger-PLZ wie 53840 Troisdorf tragen
 * `typ: 'Firma'` (BwConsulting GmbH), sind aber ein Ort — `city` ist Troisdorf,
 * `name` der Betrieb. Umgekehrt traegt 53718 den Firmennamen als `city`
 * ("Ahrens + Sieberz"): dort ist `city === name` und es ist kein Ort.
 *
 * Regel: Ort, wenn `city` und `name` sich unterscheiden (dann ist `name` der
 * Betrieb) ODER der Typ ausdruecklich 'Stadt' ist.
 * @param {{ typ?: string, city?: string, name?: string }} eintrag
 * @returns {boolean}
 */
export function istOrt(eintrag) {
  if (!eintrag) return false;
  const city = String(eintrag.city || '');
  const name = String(eintrag.name || '');
  if (city && name && city !== name) return true;
  return (eintrag.typ || 'Stadt') === 'Stadt';
}

/**
 * Ortsvorschlaege fuer PLZ + Ort — **eine** Wahrheit fuer Feld und Debug-Ausgabe.
 *
 * Drei Faelle, gemessen 2026-11-22:
 *   - genau 5 Ziffern  -> lookupPlz (exakter Ort, `modus: 'plz'`)
 *   - 3-4 Ziffern      -> lookupPrefix ("537" -> Siegburg, Hennef, ...)
 *   - Text ab 3 Zeichen-> resolveCityInput (Orte, PLZ-Listen, Firmen)
 *
 * Der Debug-Pfad nutzte vorher nur `resolveCityInput` und meldete fuer "537"
 * null Treffer, obwohl das Feld fuenf zeigte (gemeldet 2026-11-22).
 *
 * @param {string} raw
 * @param {number} [max]
 * @param {{ nurOrte?: boolean }} [opts]
 * @returns {{ items: any[], modus: 'kurz' | 'plz' | 'prefix' | 'text' }}
 */
export function ortsVorschlaege(raw, max = 24, { nurOrte = false } = {}) {
  const text = String(raw || '').trim();
  if (text.length < 3) return { items: [], modus: 'kurz' };

  if (/^\d{5}$/.test(text)) {
    const res = AddressIntelligence.lookupPlz(text);
    return { items: res ? [res] : [], modus: 'plz' };
  }

  const nur = (/** @type {any[]} */ items) => (nurOrte ? items.filter(istOrt) : items);

  const prefix = text.match(/^(\d{3,4})$/);
  if (prefix) {
    return {
      items: nur(AddressIntelligence.lookupPrefix(prefix[1], Math.max(max, 15))),
      modus: 'prefix'
    };
  }

  const res = AddressIntelligence.resolveCityInput(text, max);
  return { items: nur(res.items || []), modus: 'text' };
}

/**
 * Felder, deren erster Fokus die Offline-Datensätze nachlädt. `wireDOM()`
 * braucht keine Daten und läuft sofort; `init()` ist idempotent (#initPromise)
 * und wird von `werkzeuge.js` bei Bedarf ohnehin selbst abgewartet.
 */
const ADRESS_FELDER = [
  'empfaenger-ort',
  'absender-ort',
  'empfaenger-strasse',
  'absender-strasse',
  'empfaenger-firma'
];

/**
 * Startet den Offline-Kern: Listener sofort, Daten erst beim ersten Fokus
 * (spart 131 KiB beim Default-Start). Kein Netz — Geoapify lebt getrennt in
 * `geoapify-addon.js`.
 */
export function initOfflineAddresses() {
  AddressIntelligence.wireDOM();
  const beiFokus = () => void AddressIntelligence.init();
  for (const id of ADRESS_FELDER) {
    document.getElementById(id)?.addEventListener('focus', beiFokus, { once: true, passive: true });
  }
}
