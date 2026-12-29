// @ts-check
// @adr [[ADR-JS]] {Debug}
// @guide [[din-5008-css-architektur]]

/**
 * @file debug-panel.js — füllt das Debug-Panel mit Werten.
 *
 * Das Panel selbst steht als **statisches Markup** in `index.html`; sichtbar
 * wird es allein über CSS (`:root:has(#toggle-debug:checked) #debug-panel`).
 * Hier steht deshalb nur: Werte holen und in vorhandene `<dd>` schreiben.
 * Das × im Panel ist ein `<label for="toggle-debug">` und schaltet den
 * Schalter nativ aus — kein JS zum Schließen.
 *
 * Geladen wird das Modul nur, wenn der Schalter an ist (Addon-Registry,
 * `data-addon-toggle="debug"`), und die Aktualisierung läuft nur,
 * solange das Panel sichtbar ist. Markup und CSS bleiben statisch im Kern
 * (`index.html`/`sidebar.css`) — der FOUC-Guard (`data-debug-bereit`)
 * haengt daran; dieses Addon fuellt nur die Werte.
 *
 * Bewusst NICHT: eigene Sonden, Zähler im Produktivpfad, Diagramme.
 */

import { flacheVorschlaege, ortsVorschlaege, vorschlagZusatz } from '../../js/address.js';
import { AddressIntelligence } from '../../js/address-data.js';
import { BREITE_MAX, BREITE_ORIGINAL, nachtCss, nachtKontrastMin, passendeBreite, speichereAnsicht, wendeBlattBreite, wendeNachtpalette } from '../../js/ansicht.js';
import { holeLog, registriereBefehl } from '../../js/core.js';
import { collectDraft } from '../../js/document.js';
import { feldWert } from '../../js/field.js';
import { aktuelleStunde, formatZahl } from '../../js/format.js';
import { geoCacheGroesse } from '../../js/geo-cache.js';
import { strassenSuchPfad } from '../../js/geoapify-addon.js';
import { buildDINLetterJSON, DEFAULT_SETTINGS, load, loadJSON, speicherBytes, STORAGE_KEYS } from '../../js/persistence.js';
import { aktuelleTonalitaet, SALUTATION_TONES, salutationVarianten } from '../../js/salutation.js';

/** @param {number} bytes @returns {string} */
const alsKb = (bytes) => `${formatZahl(Math.round(bytes / 102.4) / 10)} KB`;

/** @type {ReturnType<typeof setInterval> | null} */
let timer = null;

/** @returns {Record<string, string>} alles, was im Panel steht */
function leseWerte() {
  /** @type {Record<string, string>} */
  const werte = {};
  for (const liste of document.querySelectorAll('#debug-panel dl')) {
    const namen = liste.querySelectorAll('dt');
    const werteEl = liste.querySelectorAll('dd');
    namen.forEach((dt, i) => {
      werte[dt.textContent.trim()] = werteEl[i]?.textContent || '';
    });
  }
  return werte;
}

/**
 * Woher die Strassensuche ihre Naehe nimmt — eine Zeile, damit im Kopiertext
 * steht, welcher Punkt gerade wirkt (Absender-PLZ, IP oder Bonn).
 * @returns {string}
 */
function biasText() {
  const absender = /** @type {{ lat?: number, lon?: number } | null} */ (
    loadJSON(STORAGE_KEYS.senderCoords, null)
  );
  if (typeof absender?.lat === 'number' && typeof absender?.lon === 'number') {
    return `Absender-PLZ ${absender.lat.toFixed(2)}/${absender.lon.toFixed(2)} (lokal, 0 Requests)`;
  }
  const ip = /** @type {{ lat?: number, lon?: number, ts?: number, ort?: string } | null} */ (
    loadJSON(STORAGE_KEYS.geoBias, null)
  );
  if (typeof ip?.lat === 'number' && typeof ip?.lon === 'number') {
    const stunden = Math.max(0, Math.round((Temporal.Now.zonedDateTimeISO('Europe/Berlin').epochMilliseconds - Number(ip.ts || 0)) / 3_600_000));
    return `${ip.ort || 'IP'} ${ip.lat.toFixed(2)}/${ip.lon.toFixed(2)} (ip, vor ${stunden} h)`;
  }
  return 'kein Punkt - Suche ohne bias (Geoapify nutzt die Client-IP)';
}

/**
 * Was das Dropdown eines Feldes anbieten wuerde — je Feld mit **Feld-ID**,
 * aktuellem Wert und allen Angeboten, damit eine KI die Ausgabe einer Instanz
 * zuordnen kann (Vorgabe 2026-11-22).
 *
 * Eine Zeile ist entweder reiner Text (Anrede, Gruesse, Strassen) oder ein
 * Ortsvorschlag mit Rohfeldern (`zeile` + `felder`).
 * @typedef {{ zeile: string, felder: string }} OrtsDumpZeile
 * @typedef {{ id: string, aktuell: string, werte: Array<string | OrtsDumpZeile>, grund?: 'kurz' | 'kein-key' | 'keine-treffer' }} DropdownInhalt
 * @param {string} art
 * @returns {Promise<DropdownInhalt | null>}
 */
async function dropdownInhalt(art) {
  /** @param {string} id @returns {string} */
  const wert = (id) => {
    const el = document.getElementById(id);
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return el.value.trim();
    return (el?.textContent || '').trim();
  };

  if (art === 'anrede') {
    const varianten = salutationVarianten(
      wert('empfaenger-name'),
      wert('empfaenger-firma'),
      aktuelleStunde()
    );
    return {
      id: 'anrede',
      aktuell: wert('anrede'),
      werte: varianten.map((v) => `${v.anrede}   [${v.ton}]`)
    };
  }

  if (art === 'gruss') {
    const ton = aktuelleTonalitaet();
    return {
      id: 'grussformel',
      aktuell: wert('grussformel'),
      werte: [...SALUTATION_TONES[/** @type {keyof typeof SALUTATION_TONES} */ (ton)].closings]
    };
  }

  if (art === 'ort-empf' || art === 'ort-abs') {
    const id = art === 'ort-empf' ? 'empfaenger-ort' : 'absender-ort';
    const eingabe = wert(id);
    /* Dieselbe Funktion wie das Feld (ortsVorschlaege) — sonst meldet die
       Kopie fuer "537" null Treffer, waehrend das Feld fuenf zeigt. */
    /* Dieselbe Orts-Regel wie das Feld (istOrt): Grossempfaenger-PLZ wie
       53840 Troisdorf bleibt ein Ort, auch wenn dort ein Betrieb sitzt. */
    const nurOrte = ortsTreffer(eingabe);
    /* Das Ortsverzeichnis ist lokal - hier ist weder ein Key noch ein Netz im
       Spiel. Die fruehere Sammelmeldung "kein Key" war hier schlicht falsch. */
    const ortsGrund = eingabe.length < 3 ? 'kurz' : 'keine-treffer';
    /** @type {Map<string, Set<string>>} */
    const kreiseJeName = new Map();
    for (const eintrag of nurOrte) {
      const n = eintrag.name || eintrag.city || '';
      if (!n) continue;
      let set = kreiseJeName.get(n);
      if (!set) {
        set = new Set();
        kreiseJeName.set(n, set);
      }
      set.add(eintrag.plz ? AddressIntelligence.getKreisKey(eintrag.plz) || '' : '');
    }
    return {
      id,
      aktuell: eingabe,
      grund: nurOrte.length ? undefined : ortsGrund,
      /* Kopf = sichtbare Zeile, darunter der komplette Rohdatensatz
         (2026-12-10): PLZ, AGS, Kreis, Ortsteile, Grosskunde und Herkunft.
         Nur so laesst sich eine auffaellige Zeile bis zur Quelle verfolgen. */
      werte: nurOrte.slice(0, 40).map((i) => {
        const mehrereKreise = (kreiseJeName.get(i.name || i.city || '')?.size || 0) > 1;
        return ortsDump(i, mehrereKreise);
      })
    };
  }

  /* Strasse: derselbe Pfad-Bauer wie die echte Suche, aber ohne Cache. */
  const id = art === 'strasse-empf' ? 'empfaenger-strasse' : 'absender-strasse';
  const eingabe = wert(id);
  if (eingabe.length < 3) return { id, aktuell: eingabe, werte: [], grund: 'kurz' };
  const key = load(STORAGE_KEYS.geoapifyKey, '');
  if (!key) return { id, aktuell: eingabe, werte: [], grund: 'kein-key' };
  try {
    const antwort = await fetch(`https://api.geoapify.com${strassenSuchPfad(eingabe, key)}`);
    const daten = await antwort.json();
    const treffer = (daten?.results || []).filter((/** @type {any} */ r) => r.street);
    return {
      id,
      aktuell: eingabe,
      werte: treffer.map(
        (/** @type {any} */ r) =>
          `${[r.street, r.housenumber].filter(Boolean).join(' ')} · ${[r.postcode, r.city].filter(Boolean).join(' ')}`
      )
    };
  } catch {
    return { id, aktuell: eingabe, werte: [], grund: 'keine-treffer' };
  }
}

/**
 * Trefferliste wie im sichtbaren Dropdown (Vorgabe 2026-12-10):
 *  - 5 Ziffern (auch nach Autofill "53840 Troisdorf") -> `zeilenFuerPlz`,
 *    damit Mehrfach-Gemeinden wie 56581 alle Zeilen zeigen;
 *  - 3-4 Ziffern -> `lookupPrefix(…, 15)` wie `wireOrtEingabe`;
 *  - Text -> `ortsVorschlaege` (nur Orte).
 * Danach dieselbe Verdichtung wie der Renderer (`flacheVorschlaege`).
 * @param {string} eingabe
 * @returns {any[]}
 */
function ortsTreffer(eingabe) {
  const ai = AddressIntelligence;
  const text = String(eingabe || '').trim();
  /** @type {any[]} */
  let items = [];
  const mitPlz = text.match(/^(\d{5})\b/);
  if (mitPlz) {
    items = ai.zeilenFuerPlz(mitPlz[1], ai.plzToCity.get(mitPlz[1]) || '');
  } else if (/^\d{3,4}$/.test(text)) {
    items = ai.lookupPrefix(text, 15);
  } else if (text.length >= 3) {
    items = ortsVorschlaege(text, 24, { nurOrte: true }).items || [];
  }
  const istPlzListe = items.length > 0 && items.every((i) => i.isSinglePlz && i.plz);
  return flacheVorschlaege(items, istPlzListe ? Number.POSITIVE_INFINITY : 24);
}

/**
 * Kopfzeile eines Ortsvorschlags plus kompakte Rohdaten
 * (ags, kreis, kreisKey, stufe). Der Kreis erscheint als Zusatz nur, wenn der
 * Name in der Liste mehrdeutig ist - genau wie im Dropdown.
 * @param {any} i Vorschlag aus `ortsTreffer`
 * @param {boolean} mehrereKreise
 * @returns {{ zeile: string, felder: string }}
 */
function ortsDump(i, mehrereKreise) {
  const ai = AddressIntelligence;
  const plz = String(i.plz || '');
  const zusatz = vorschlagZusatz(i, { mehrereKreise });
  const zeile = `${plz ? `${plz} ` : ''}${i.city || i.name || ''}${zusatz ? ` · ${zusatz}` : ''}`;
  const stufe = typeof i.kreisstadt === 'boolean' ? (i.kreisstadt ? 'voll' : 'leicht') : '—';
  const felder = [
    `ags=${String(i.ags || '—')}`,
    `kreis=${plz ? ai.getKreis(plz) || '—' : '—'}`,
    `kreisKey=${plz ? ai.getKreisKey(plz) || '—' : '—'}`,
    `stufe=${stufe}`
  ].join(' · ');
  return { zeile, felder };
}

/**
 * Maschinenlesbarer Block: Feld-ID, aktueller Wert, Angebote. Der aktuelle
 * Wert wird in der Liste markiert, damit sichtbar ist, was zusammenpasst.
 * @param {DropdownInhalt} inhalt
 * @returns {string[]}
 */
export function blockText(inhalt) {
  const zeilen = [
    `feld id: ${inhalt.id}`,
    `aktueller wert: ${inhalt.aktuell || '(leer)'}`,
    `mögliche werte (${inhalt.werte.length}):`
  ];
  if (inhalt.werte.length === 0) {
    /* Drei verschiedene Ursachen, drei verschiedene Saetze: vorher stand
       "Eingabe zu kurz, kein Key oder keine Treffer" fuer alles zusammen und
       fuehrte bei "53" zu der Frage, wie viele Treffer es denn gaebe. */
    if (inhalt.grund === 'kurz') zeilen.push('  (keine — Eingabe zu kurz, mindestens 3 Zeichen)');
    else if (inhalt.grund === 'kein-key') zeilen.push('  (keine — für Straßen fehlt der Geoapify-Key)');
    else zeilen.push('  (keine Treffer für diese Eingabe)');
    return zeilen;
  }
  /* Nur EINMAL markieren: im Strassenfeld steht oft nur der Name
     ("Kirchstraße"), und mehrere Treffer beginnen damit. Der erste ist der
     aktuelle — sonst behauptet die Kopie, es seien zwei. */
  const aktuell = inhalt.aktuell.toLowerCase();
  let markiert = false;
  for (const eintrag of inhalt.werte) {
    const text = typeof eintrag === 'string' ? eintrag : eintrag.zeile;
    const passt = !markiert && aktuell && text.toLowerCase().startsWith(aktuell);
    if (passt) markiert = true;
    zeilen.push(`  - ${text}${passt ? '   <- aktuell' : ''}`);
    /* Vollstaendiger Rohdatensatz (nur Ortslisten liefern `felder`). */
    if (typeof eintrag === 'object' && eintrag?.felder) {
      zeilen.push(`      ${eintrag.felder}`);
    }
  }
  return zeilen;
}

/** @param {unknown} wert @returns {string} */
function alsJson(wert) {
  try {
    return JSON.stringify(wert, null, 2);
  } catch {
    return JSON.stringify(String(wert), null, 2);
  }
}

/**
 * @param {HTMLElement} knopf
 * @param {() => Promise<void>} aktion
 */
async function mitFeedback(knopf, aktion) {
  const original = knopf.textContent;
  try {
      await aktion();
      knopf.textContent = '✓ Kopiert';
    } catch (err) {
      knopf.textContent = '✗ Fehler';
      console.error('[Debug-panel] Kopieren fehlgeschlagen:', err);
    }
  setTimeout(() => {
    knopf.textContent = original;
  }, 2000);
}

function verdrahteKnoepfe() {
  const jsonKnopf = document.getElementById('dbg-copy-json');
  const logKnopf = document.getElementById('dbg-copy-log');
  if (jsonKnopf) {
    registriereBefehl('dbg-copy-json', () => void mitFeedback(jsonKnopf, async () => {
      let erzeugt = '';
      try {
        erzeugt = Temporal.Now.zonedDateTimeISO('Europe/Berlin').toString();
      } catch {
        erzeugt = '';
      }
      const nutzlast = {
        erzeugt,
        debug: leseWerte(),
        brief: buildDINLetterJSON(collectDraft),
        fehler: holeLog()
      };
      await navigator.clipboard.writeText(alsJson(nutzlast));
    }));
  }
  registriereBefehl('dbg-liste', (knopf) => {
    if (!knopf) return;
    const art = knopf.dataset.dbgListe || '';
    void mitFeedback(knopf, async () => {
      /** @type {string[]} */
      let zeilen;
      /* Drei Bloecke, je ein Knopf: Anrede+Gruss, Strassen, PLZ+Ort.
         Strassen und Orte immer als PAAR (Absender + Empfaenger), damit der
         Zusammenhang in der Zwischenablage erhalten bleibt. */
      /** @type {Record<string, { titel: string, arten: string[] }>} */
      const gruppen = {
        'anrede-gruss': { titel: 'Anrede & Grußformel', arten: ['anrede', 'gruss'] },
        strassen: { titel: 'Straßen (Absender & Empfänger)', arten: ['strasse-abs', 'strasse-empf'] },
        orte: { titel: 'PLZ + Ort (Absender & Empfänger)', arten: ['ort-abs', 'ort-empf'] }
      };
      const gruppe = gruppen[art];
      if (gruppe) {
        const bloecke = await Promise.all(gruppe.arten.map((a) => dropdownInhalt(a)));
        zeilen = [gruppe.titel, '-'.repeat(gruppe.titel.length)];
        if (art === 'anrede-gruss') zeilen.push(`Tonalität: ${aktuelleTonalitaet()}`);
        if (art === 'strassen') zeilen.push(`Bias: ${biasText()}`);
        zeilen.push('');
        for (const block of bloecke) {
          if (!block) continue;
          zeilen.push(...blockText(block), '');
        }
      } else {
        const block = await dropdownInhalt(art);
        zeilen = block ? blockText(block) : [`feld id: ${art}`, '(nicht verfügbar)'];
      }
      await navigator.clipboard.writeText(zeilen.join('\n').trimEnd());
    });
  });

  if (logKnopf) {
    registriereBefehl('dbg-copy-log', () => void mitFeedback(logKnopf, async () => {
      const log = holeLog();
      const text = log.length
        ? log.map((e) => `[${e.stufe}] #${e.nr} ${e.text}`).join('\n')
        : 'Keine Fehler oder Warnungen im Ringpuffer.';
      await navigator.clipboard.writeText(text);
    }));
  }
}

/** Einmalige Initialisierung: Werte schreiben und sichtbarkeitsabhängig takten. */
/* ------------------------------------------------- Ansicht: Nacht + Größe */

/**
 * Zwei Debug-Regler: Nacht-Grundhelligkeit und Blattgröße.
 *
 * Die Blattgröße läuft über **Pixel**, nicht über Prozent oder einen Faktor:
 * 210 mm sind bei 96 dpi 793,7 px, also ist 900 px = 113,4 %. Ein gespeicherter
 * Faktor multiplizierte sich mit jeder Änderung der Grundgröße (Befund
 * 2026-11-24: 900 px wurden durch einen alten Faktor zu 936 px). Prozent ist
 * nur eine Anzeige- und Schrittweite.
 */
function initAnsichtRegler() {
  const nacht = /** @type {HTMLInputElement | null} */ (document.getElementById('dbg-nacht'));
  const nachtWert = document.getElementById('dbg-nacht-wert');
  const nachtStatus = document.getElementById('dbg-nacht-status');
  const nachtKontrast = document.getElementById('dbg-kontrast');

  let timerNacht = 0;
  if (nacht && nachtWert) {
    const anwenden = () => {
      const basis = Number(nacht.value) / 100;
      wendeNachtpalette(basis);
      speichereAnsicht('nachtHelligkeit', basis);
      nachtWert.textContent = basis.toFixed(2).replace('.', ',');
      if (nachtKontrast) {
        const k = nachtKontrastMin(basis);
        nachtKontrast.textContent = `min ${k.value.toFixed(2).replace('.', ',')} ${k.ok ? '✓' : '✗'}`;
        nachtKontrast.dataset.ok = String(k.ok);
      }
      if (nachtStatus) nachtStatus.textContent = 'dauerhaft gespeichert';
      clearTimeout(timerNacht);
      const css = nachtCss(basis);
      timerNacht = setTimeout(() => {
        navigator.clipboard?.writeText(css).catch(() => {});
      }, 350);
    };
    nacht.addEventListener('input', anwenden);
    nacht.value = String(Math.round((loadJSON(STORAGE_KEYS.settings, DEFAULT_SETTINGS).nachtHelligkeit ?? 0.5) * 100));
    anwenden();
  }

  const palette = /** @type {HTMLSelectElement | null} */ (document.getElementById('dbg-palette'));
  if (palette) {
    palette.addEventListener('change', () => {
      if (palette.value) document.documentElement.dataset.palette = palette.value;
      else delete document.documentElement.dataset.palette;
    });
  }

  const minus = document.getElementById('dbg-breite-minus');
  const plus = document.getElementById('dbg-breite-plus');
  const knopfPx = document.getElementById('dbg-einheit-px');
  const knopfProzent = document.getElementById('dbg-einheit-prozent');
  const wert = document.getElementById('dbg-breite-wert');
  if (!minus || !plus || !wert) return;

  const gelesen = loadJSON(STORAGE_KEYS.settings, DEFAULT_SETTINGS);
  let breite = typeof gelesen.blattBreitePx === 'number' ? gelesen.blattBreitePx : BREITE_ORIGINAL;
  /** @type {'px' | 'prozent'} */
  let einheit = gelesen.zoomEinheit === 'prozent' ? 'prozent' : 'px';

  const zuruecksetzen = /** @type {HTMLButtonElement | null} */ (document.getElementById('dbg-breite-original'));

  /**
   * @param {boolean} [speichern] false beim ersten Zeigen: reine Anzeige ist
   *   keine Entscheidung des Nutzers und darf die gespeicherte Wunschbreite
   *   nicht ueberschreiben.
   */
  const zeige = (speichern = true) => {
    const px = wendeBlattBreite(breite);
    breite = px;
    if (speichern) speichereAnsicht('blattBreitePx', px);
    /* Der Zuruecksetzen-Knopf erscheint nur, wenn der Standard verstellt ist. */
    if (zuruecksetzen) zuruecksetzen.hidden = px === BREITE_ORIGINAL;
    wert.textContent =
      einheit === 'px'
        ? `${px} px`
        : `${Math.round((px / BREITE_ORIGINAL) * 100)} %`;
    if (knopfPx) knopfPx.setAttribute('data-pressed', String(einheit === 'px'));
    if (knopfProzent) knopfProzent.setAttribute('data-pressed', String(einheit === 'prozent'));
  };

  /* Schritt: in px genau 1 px, in Prozent 1 % von 793,7 = 7,937 px. */
  /* 1 % = ein Hundertstel der Blattgroesse (900 px), also 9 px. */
  const schritt = () => (einheit === 'px' ? 1 : Math.round(BREITE_ORIGINAL / 100));
  /* Halten wiederholt: 350 ms warten, dann alle 50 ms ein Schritt.
     Ein einfacher Klick bleibt ein Schritt — der Klick nach pointerdown wird
     deshalb unterdrueckt, Tastatur (Enter/Leertaste) loest weiterhin click aus. */
  /**
   * @param {HTMLElement} knopf
   * @param {number} richtung -1 oder 1
   */
  const wiederholen = (knopf, richtung) => {
    let anlauf = 0;
    let takt = 0;
    let perZeiger = false;
    const schrittWeiter = () => {
      breite += richtung * schritt();
      zeige();
    };
    const stoppen = () => {
      clearTimeout(anlauf);
      clearInterval(takt);
      anlauf = 0;
      takt = 0;
    };
    knopf.addEventListener('pointerdown', (ereignis) => {
      ereignis.preventDefault();
      perZeiger = true;
      schrittWeiter();
      stoppen();
      anlauf = setTimeout(() => {
        takt = setInterval(schrittWeiter, 50);
      }, 350);
    });
    for (const art of ['pointerup', 'pointerleave', 'pointercancel']) {
      knopf.addEventListener(art, stoppen);
    }
    knopf.addEventListener('click', (ereignis) => {
      if (perZeiger) {
        perZeiger = false;
        ereignis.preventDefault();
        return;
      }
      schrittWeiter();
    });
  };
  wiederholen(/** @type {HTMLElement} */ (minus), -1);
  wiederholen(/** @type {HTMLElement} */ (plus), 1);
  registriereBefehl('dbg-einheit-px', () => {
    einheit = 'px';
    speichereAnsicht('zoomEinheit', 'px');
    zeige();
  });
  registriereBefehl('dbg-einheit-prozent', () => {
    einheit = 'prozent';
    speichereAnsicht('zoomEinheit', 'prozent');
    zeige();
  });
  /* Einpassen: Breite so anpassen, dass Breite UND Hoehe hineinpassen.
     Erneuter Klick stellt die Originalbreite (900 px) wieder her (Toggle). */
  registriereBefehl('dbg-einpassen', () => {
    const passend = Math.min(BREITE_MAX, passendeBreite());
    if (breite === passend) {
      breite = BREITE_ORIGINAL;
    } else {
      breite = passend;
    }
    zeige();
  });
  registriereBefehl('dbg-original', () => {
    breite = BREITE_ORIGINAL;
    zeige();
  });
  zeige(false);
}

/* ------------------------------------------------------------------- Init *//* ------------------------------------------------------------------- Init *//* ------------------------------------------------------------------- Init */export function initDebugPanel() {
  initAnsichtRegler();
  if (timer) return;
  verdrahteKnoepfe();
  aktualisiere();
  /* Erst nach dem ersten Wertschreiben sichtbar machen (CSS-Regel haengt an
     diesem Attribut). Sonst blitzt das Panel beim Hard-Reload mit den
     HTML-Defaults auf, weil der Schalter schon vor dem Import steht. Der
     Aufruf liegt in derselben Aufgabe wie `aktualisiere()` - der Browser
     malt also keine Zwischenstufe. */
  document.getElementById('debug-panel')?.setAttribute('data-debug-bereit', 'true');
  timer = setInterval(() => {
    /* Nur arbeiten, solange der Schalter an ist. (offsetParent taugt hier
       nicht: das Panel ist `position: fixed` und hat deshalb immer null.) */
    const panel = document.getElementById('debug-panel');
    if (panel && getComputedStyle(panel).display !== 'none') aktualisiere();
  }, 1500);
}

/**
 * Addon-Vertrag: activate startet wie bisher `initDebugPanel()`, dispose
 * stoppt den Takt und nimmt das Bereitschafts-Attribut zurueck, damit das
 * Panel beim Wiedereinschalten erst nach dem ersten Wertschreiben erscheint
 * (FOUC-Guard). Die Befehle bleiben registriert (Map-Eintraege, beim
 * Reaktivieren ueberschrieben) — wie vor dem Umzug.
 * @returns {() => void} dispose
 */
export function activate() {
  initDebugPanel();
  return dispose;
}

export function dispose() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  document.getElementById('debug-panel')?.removeAttribute('data-debug-bereit');
}

export function aktualisiere() {
  /** @param {string} id @param {string | number} wert */
  const setze = (id, wert) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(wert);
  };

  const ai = AddressIntelligence;
  if (ai.isReady) {
    setze('dbg-plz', formatZahl(ai.plzToCity.size));
    setze('dbg-orte', formatZahl(ai.ortList.length));
    setze('dbg-ortsteile', formatZahl(ai.districts.size));
    setze('dbg-bundesland', formatZahl(ai.states.size));
  }

  const cache = geoCacheGroesse();
  const adressbuch = /** @type {unknown[]} */ (loadJSON(STORAGE_KEYS.addresses, []));
  setze('dbg-adressbuch', formatZahl(Array.isArray(adressbuch) ? adressbuch.length : 0));
  setze('dbg-cache', `${formatZahl(cache.eintraege)} · ${alsKb(cache.bytes)} · ${formatZahl(cache.gewaehlt)} gewählt`);
  setze('dbg-speicher', alsKb(speicherBytes()));
  setze('dbg-entwurf', alsKb((load(STORAGE_KEYS.draft, '') || '').length * 2));
  setze('dbg-gedruckt', formatZahl(Number(load('din_print_count', '0') || '0') || 0));

  const root = document.documentElement;
  setze('dbg-layout', root.dataset.layout === 'form-a' ? 'Form A' : 'Form B');
  setze('dbg-unterrand', getComputedStyle(root).getPropertyValue('--rand-u').trim() || '–');
  setze('dbg-schrift', getComputedStyle(root).getPropertyValue('--active-font-family').trim().slice(0, 26) || '–');
  /* Uhrzeit zeigt, welche Anrede-Variante gerade "passt". */
  const stunde = aktuelleStunde();
  setze('dbg-uhr', stunde === null ? '–' : `${String(stunde).padStart(2, '0')} Uhr`);

  /* Fehler-Ring: Anzahl + die letzten Meldungen (kopierbar ueber den Knopf). */
  const log = holeLog();
  const fehler = log.filter((e) => e.stufe === 'error').length;
  setze('dbg-fehler', log.length === 0 ? 'keine' : `${formatZahl(log.length)} (${formatZahl(fehler)} Fehler)`);
  const logListe = document.getElementById('debug-log');
  if (logListe) {
    logListe.replaceChildren();
    for (const e of log.slice(-6)) {
      const dt = document.createElement('dt');
      dt.textContent = `${e.stufe} #${e.nr}`;
      const dd = document.createElement('dd');
      dd.textContent = e.text;
      logListe.append(dt, dd);
    }
  }

  /* Dynamischer Teil: belegte Adressfelder + offene Vorschlagsliste. */
  const felder = document.getElementById('debug-felder');
  if (!felder) return;
  felder.replaceChildren();

  /** @param {string} name @param {string} wert */
  const zeile = (name, wert) => {
    const dt = document.createElement('dt');
    dt.textContent = name;
    const dd = document.createElement('dd');
    dd.textContent = wert;
    felder.append(dt, dd);
  };

  const namen = [
    ['empfaenger-firma', 'Empf. Firma'],
    ['empfaenger-name', 'Empf. Name'],
    ['empfaenger-strasse', 'Empf. Straße'],
    ['empfaenger-ort', 'Empf. Ort'],
    ['absender-name', 'Abs. Name'],
    ['absender-strasse', 'Abs. Straße'],
    ['absender-ort', 'Abs. Ort'],
    ['rucksendeangabe', 'Rücksendezeile']
  ];
  for (const [id, label] of namen) {
    const wert = String(feldWert(id) ?? '').trim();
    if (wert) zeile(label, wert);
  }

  const popover = document.querySelector('[popover]:popover-open');
  if (popover) {
    const anzahl = popover.querySelectorAll('li').length;
    zeile('Offene Liste', `${popover.id || '(ohne id)'} · ${formatZahl(anzahl)} Einträge`);
  }
  /* Die Inhalte selbst holt man sich je Feld ueber die sechs Knoepfe oben -
     abtippen war genau der Pain, den das Panel abstellen soll. */
}
