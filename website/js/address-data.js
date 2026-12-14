// @ts-check
// @adr [[ADR-OFFLINE-ADDRESS-INTELLIGENCE]]
// @adr [[ADR-JS]]

/**
 * @file address-data.js — Rein datengetriebene, DOM-freie Lookup-, Index- und Dekomprimierungs-Logik.
 * Bündelt:
 *  1. Native Gzip-Decompression (DecompressionStream API) von `orte.json.gz` und `grosskunden.json.gz`.
 *  2. Zustandslose Domain- und Normalisierungs-Funktionen (PLZ, Orte, Bezirke, Bundesländer).
 *  3. Sortierte Indizes (Binary Search lowerBound, Ort- und Firmen-Indizes).
 *  4. AddressIntelligence (Kern-Datenspeicher und Offline-Lookup-Engine).
 *  5. AddressData (Unveränderliche Fassade für entkoppelten Zugriff).
 *
 * Garantiert frei von DOM-Aufrufen und von Seiteneffekten beim Import (kann in
 * Web-Workern, Node.js und Headless-Tools laufen). Der gemeinsame Feldwert-Leser
 * `feldWert` wird aus `field.js` übernommen und nur mit vorhandenem Element benutzt.
 */

import { feldWert } from './field.js';

/**
 * Statisches Lookup-Objekt für deutsche Bundesländer (ISO-3166-2:DE -> Vollname).
 * Dient der visuellen Disambiguierung gleichnamiger Orte im Vorschlags-Popover.
 * @type {Record<string, string>}
 */
export const BUNDESLAENDER = {
  BW: 'Baden-Württemberg',
  BY: 'Bayern',
  BE: 'Berlin',
  BB: 'Brandenburg',
  HB: 'Bremen',
  HH: 'Hamburg',
  HE: 'Hessen',
  MV: 'Mecklenburg-Vorpommern',
  NI: 'Niedersachsen',
  NW: 'Nordrhein-Westfalen',
  RP: 'Rheinland-Pfalz',
  SL: 'Saarland',
  SN: 'Sachsen',
  ST: 'Sachsen-Anhalt',
  SH: 'Schleswig-Holstein',
  TH: 'Thüringen'
};

/* =========================================================================================
 * 1. NATIVE GZIP DECOMPRESSION (DecompressionStream API)
 * ========================================================================================= */

/**
 * Lädt eine gzip-komprimierte JSON-Datei und gibt das geparste Objekt zurück.
 * Liefert `null` statt zu werfen — die Aufrufer degradieren bewusst sanft
 * (leere Indizes statt Absturz).
 * @param {string} path Pfad relativ zum Dokument, z. B. 'data/orte.json.gz'
 * @returns {Promise<any|null>}
 */
export async function fetchGzipJson(path) {
  try {
    const response = await fetch(path);
    if (!response.ok) return null;
    const stream = response.body?.pipeThrough(new DecompressionStream('gzip'));
    if (!stream) return null;
    return JSON.parse(await new Response(stream).text());
  } catch (err) {
    console.warn(`[gzip] Laden fehlgeschlagen: ${path}`, err);
    return null;
  }
}

/* =========================================================================================
 * 2. PURE DOMAIN FUNCTIONS (Zustandslose Fachlogik)
 * ========================================================================================= */

/**
 * @typedef {object} GrosskundeEntry
 * @property {string} name
 * @property {string} city
 * @property {string} [typ]
 * @property {string[]} [all_names]
 * @property {boolean} [is_building]
 * @property {string} [notes]
 */

/**
 * @typedef {object} PlzLookupResult
 * @property {string} plz
 * @property {string} city
 * @property {string | null} [state]
 * @property {boolean} isGrosskunde
 * @property {GrosskundeEntry | null} grosskunde
 */

/**
 * Validiert und normalisiert eine deutsche Postleitzahl.
 * @param {unknown} input
 * @returns {string | null} 5-stellige PLZ oder null
 */
export function normalizePostcode(input) {
  if (typeof input !== 'string' && typeof input !== 'number') return null;
  const str = String(input).trim();
  return /^\d{5}$/.test(str) ? str : null;
}

/**
 * Löst eine 5-stellige PLZ gegen die In-Memory-Maps auf.
 * @param {string} plz
 * @param {Map<string, string>} plzToCityMap
 * @param {Map<string, GrosskundeEntry> | null} [grosskundenMap]
 * @param {Map<string, string> | null} [statesMap]
 * @returns {PlzLookupResult | null}
 */
export function resolvePostcode(plz, plzToCityMap, grosskundenMap = null, statesMap = null) {
  const normPlz = normalizePostcode(plz);
  if (!normPlz) return null;

  const grosskunde = grosskundenMap?.get(normPlz) || null;
  const city = plzToCityMap.get(normPlz) || grosskunde?.city || null;
  if (!city) return null;

  const state = statesMap?.get(normPlz) || null;

  return {
    plz: normPlz,
    city,
    state,
    isGrosskunde: !!grosskunde,
    grosskunde
  };
}

/**
 * Ermittelt den Stadtteil oder die Großempfänger-Bezeichnung für eine PLZ.
 * @param {string} plz
 * @param {Map<string, string> | null} [districtsMap]
 * @param {Map<string, GrosskundeEntry> | null} [grosskundenMap]
 * @returns {string}
 */
export function getDistrict(plz, districtsMap = null, grosskundenMap = null) {
  if (districtsMap?.has(plz)) return districtsMap.get(plz) || '';
  if (grosskundenMap?.has(plz)) return 'Großempfänger';
  return '';
}

/**
 * Löst Städtenamen oder Präfixe in eine Liste von passenden Postleitzahlen auf.
 * @param {string} query
 * @param {Map<string, string[]>} cityToPlzMap
 * @param {Map<string, string>} plzToCityMap
 * @param {number} [limit=10]
 * @param {Map<string, string> | null} [districtsMap]
 * @param {Map<string, GrosskundeEntry> | null} [grosskundenMap]
 * @returns {{ plz: string, city: string, district?: string }[]}
 */
export function resolveCity(query, cityToPlzMap, plzToCityMap, limit = 10, districtsMap = null, grosskundenMap = null) {
  const q = String(query || '').toLowerCase().trim();
  if (q.length < 2) return [];

  /** @type {{ plz: string, city: string, district?: string }[]} */
  const results = [];

  // 1. Exakte Treffer zuerst
  const exactPlzs = cityToPlzMap.get(q);
  if (exactPlzs) {
    const canonicalCity = plzToCityMap.get(exactPlzs[0]) || query;
    for (const plz of exactPlzs) {
      results.push({ plz, city: canonicalCity, district: getDistrict(plz, districtsMap, grosskundenMap) });
      if (results.length >= limit) return results;
    }
  }

  // 2. Präfix-Treffer
  for (const [normCity, plzs] of cityToPlzMap.entries()) {
    if (normCity !== q && normCity.startsWith(q)) {
      const canonicalCity = plzToCityMap.get(plzs[0]) || normCity;
      for (const plz of plzs) {
        results.push({ plz, city: canonicalCity, district: getDistrict(plz, districtsMap, grosskundenMap) });
        if (results.length >= limit) return results;
      }
    }
  }

  return results;
}

/* =========================================================================================
 * 3. INDICES & SEARCH ALGORITHMS
 * ========================================================================================= */

/**
 * Normalisiert Text für fehlertolerante Suche (lowercase, Umlaute).
 * @param {string} text
 * @returns {string}
 */
export function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ß/g, 'ss');
}

/**
 * Findet den kanonischen Stadtnamen: erst die tatsaechliche Schreibweise,
 * dann die Faltung. Notwendig, weil "Munster" und "Münster" beide zu "munster"
 * falten und `find` sonst die erste Stadt der Liste nimmt.
 * Gemessen 2026-11-12 vor dem Fix: `resolveCityInput('Münster')` fuellte
 * "29633 Munster", `'Münster 48'` lieferte eine leere PLZ-Liste und
 * `lookupCityPlzs('Münster')` gab 1 statt 23 PLZ.
 * @param {string} name
 * @returns {string | null}
 */
function findeStadt(name) {
  const gesucht = String(name || '').trim();
  if (!gesucht) return null;
  /* Die beiden Indizes werden in `init()` in ortList-Reihenfolge aufgebaut:
     der erste Eintrag je Schluessel ist damit genau der Treffer, den die
     frueheren `ortList.find`-Scans geliefert haben - nur ohne 11.000-fache
     Normalisierung pro Tastendruck. */
  const gleich = AddressIntelligence.ortLowerIndex.get(gesucht.toLowerCase());
  if (gleich) return gleich;
  return AddressIntelligence.ortNormIndex.get(normalizeText(gesucht)) ?? null;
}

/**
 * Alle Staedte, deren normalisierter Name mit `prefix` beginnt.
 * `ortNormList` ist nach Normalform sortiert, `lowerBound` steigt direkt ein.
 * @param {string} prefix
 * @returns {string[]}
 */
function orteMitPraefix(prefix) {
  const normen = AddressIntelligence.ortNormList;
  const start = lowerBound(normen, prefix);
  /** @type {string[]} */
  const treffer = [];
  for (let i = start; i < normen.length && normen[i].startsWith(prefix); i++) {
    treffer.push(AddressIntelligence.ortNormCities[i]);
  }
  return treffer;
}

/**
 * Existiert ueberhaupt eine Stadt mit diesem normalisierten Praefix?
 * @param {string} prefix
 * @returns {boolean}
 */
function hatOrtPraefix(prefix) {
  const normen = AddressIntelligence.ortNormList;
  const start = lowerBound(normen, prefix);
  return start < normen.length && normen[start].startsWith(prefix);
}

/**
 * Staedte, deren Schreibweise (klein) mit `prefix` beginnt — fuer die
 * Praefix-Pruefung im exakten Stadt-Zweig.
 * @param {string} prefix
 * @returns {string[]}
 */
function orteMitSchreibPraefix(prefix) {
  const schreibweisen = AddressIntelligence.ortLowerList;
  const start = lowerBound(schreibweisen, prefix);
  /** @type {string[]} */
  const treffer = [];
  for (let i = start; i < schreibweisen.length && schreibweisen[i].startsWith(prefix); i++) {
    treffer.push(AddressIntelligence.ortLowerCities[i]);
  }
  return treffer;
}

/**
 * Schreibt in ein Feld, egal ob natives <input>/<textarea> oder contenteditable.
 * `address-data.js` bleibt ohne DOM-Abfragen - die Unterscheidung ist Duck-Typing
 * auf `value`. Seit der Umstellung der Empfaengerfelder auf <input> (2026-11-12)
 * lief `textContent` ins Leere: ein Klick auf einen Vorschlag aenderte das Feld
 * nicht (gemeldet 2026-11-12: "neustad" -> PLZ-Liste -> Klick ohne Wirkung).
 * @param {any} el
 * @param {string} text
 */
function schreibeFeld(el, text) {
  if (!el) return;
  if ('value' in el) el.value = text;
  else el.textContent = text;
}

/**
 * Erzeugt den Ort-Index (Stadtname -> Liste von PLZs) (Case B).
 * @param {Map<string, string>} plzToCityMap
 * @returns {Map<string, string[]>}
 */
export function buildOrtIndex(plzToCityMap) {
  /** @type {Map<string, string[]>} */
  const ortIndex = new Map();
  for (const [plz, city] of plzToCityMap.entries()) {
    const canonical = city.trim();
    let list = ortIndex.get(canonical);
    if (!list) {
      list = [];
      ortIndex.set(canonical, list);
    }
    list.push(plz);
    /* Keine Kleinbuchstaben-Aliase mehr: `ortIndex` wird ausschliesslich mit
       kanonischen Namen aus `ortList` gelesen (lookupCityPlzs, lookupUniversal,
       applySelection). Die Aliase waren toter Ballast und machten jede Stadt
       doppelt sichtbar (B8-Review 2026-11-12). */
  }
  return ortIndex;
}

/**
 * Erzeugt den Ortsteil-Index (Ortsteil -> PLZ + Stadt) aus der Spalte `district`.
 * Die Datenbank fuehrt Ortsteile als Text: "Bornheim (Roisdorf, Hersel, Merten,
 * Sechtem)" oder "Troisdorf-Mitte, Oberlar, FWH". Ohne diesen Index findet die
 * Suche "Roisdorf" nicht, obwohl der Ortsteil in den Daten steht.
 * @param {Map<string, string>} districtsMap
 * @returns {Map<string, Array<{ plz: string, city: string, name: string }>>}
 */
export function buildOrtsteilIndex(districtsMap) {
  /** @type {Map<string, Array<{ plz: string, city: string, name: string }>>} */
  const index = new Map();
  for (const [plz, roh] of districtsMap.entries()) {
    const city = AddressIntelligence.plzToCity.get(plz) || '';
    const stadtNorm = normalizeText(city);
    const teile = String(roh || '')
      .replace(/[()]/g, ', ')
      .split(/[,;/]/)
      .map((teil) => teil.trim())
      .filter((teil) => teil.length >= 3);
    for (const teil of teile) {
      const norm = normalizeText(teil);
      if (!norm || norm === stadtNorm) continue;
      let liste = index.get(norm);
      if (!liste) {
        liste = [];
        index.set(norm, liste);
      }
      if (!liste.some((eintrag) => eintrag.plz === plz)) liste.push({ plz, city, name: teil });
    }
  }
  return index;
}

/**
 * Erzeugt den durchsuchbaren Firmen- & Großkunden-Index aus grosskunden.json.gz (Case C).
 * Indexiert auch all_names (Behörden-Mehrfachbelegungen).
 * @param {Map<string, GrosskundeEntry>} grosskundenMap
 */
export function buildFirmenIndex(grosskundenMap) {
  /** @type {Array<{ plz: string, name: string, city: string, typ: string, normName: string }>} */
  const entries = [];
  /** @type {Map<string, Array<{ plz: string, name: string, city: string, typ: string }>>} */
  const mapByName = new Map();

  for (const [plz, info] of grosskundenMap.entries()) {
    if (!info) continue;
    const name = info.name || '';
    const city = info.city || '';
    const typ = info.typ || 'Firma';
    const normName = normalizeText(name);

    const item = { plz, name, city, typ, normName };
    entries.push(item);

    let list = mapByName.get(normName);
    if (!list) {
      list = [];
      mapByName.set(normName, list);
    }
    list.push(item);

    if (Array.isArray(info.all_names)) {
      for (const alt of info.all_names) {
        if (alt && alt !== name) {
          const altNorm = normalizeText(alt);
          const altItem = { plz, name: alt, city, typ, normName: altNorm };
          entries.push(altItem);
          let aList = mapByName.get(altNorm);
          if (!aList) {
            aList = [];
            mapByName.set(altNorm, aList);
          }
          aList.push(altItem);
        }
      }
    }
  }

  /* Praefix-Suchindex: die Einfuege-Reihenfolge von `entries` bleibt der
     Ausgabevertrag (get()-Fallback und Treffer-Reihenfolge haengen daran).
     Fuer die Suche liegt eine nach `normName` sortierte Referenzliste
     daneben, damit `lowerBound` in O(log n) einsteigt. */
  const sortedEntries = entries.toSorted((a, b) =>
    a.normName < b.normName ? -1 : a.normName > b.normName ? 1 : 0
  );
  const normKeys = sortedEntries.map((e) => e.normName);
  const position = new Map(entries.map((e, i) => [e, i]));

  return {
    entries,
    /**
     * @param {string} name
     */
    get(name) {
      const q = normalizeText(name);
      return mapByName.get(q) || entries.filter(e => e.normName.startsWith(q));
    },
    /**
     * @param {string} query
     * @param {number} [limit=12]
     */
    search(query, limit = 12) {
      const nq = normalizeText(query);
      if (nq.length < 3) return [];
      const start = lowerBound(normKeys, nq);
      /** @type {typeof entries} */
      const prefixMatches = [];
      for (let i = start; i < normKeys.length && normKeys[i].startsWith(nq); i++) {
        prefixMatches.push(sortedEntries[i]);
      }
      /* Sortierung ist nur ein Such-Index: vor der Rueckgabe die
         Einfuege-Reihenfolge wiederherstellen (identische Ausgabe). */
      prefixMatches.sort((a, b) => (position.get(a) ?? 0) - (position.get(b) ?? 0));
      if (prefixMatches.length >= limit) return prefixMatches.slice(0, limit);
      if (nq.length >= 5) {
        const containsMatches = entries.filter(e => !e.normName.startsWith(nq) && e.normName.includes(nq));
        return [...prefixMatches, ...containsMatches].slice(0, limit);
      }
      return prefixMatches;
    }
  };
}

/**
 * Binary Search (lowerBound) für O(log n) Direkteinstieg im sortierten Array.
 * @param {string[]} arr
 * @param {string} target
 * @returns {number}
 */
export function lowerBound(arr, target) {
  let low = 0;
  let high = arr.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (arr[mid] < target) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }
  return low;
}

/* =========================================================================================
 * 4. ADDRESS INTELLIGENCE (Kern-Datenspeicher & Offline-Engine)
 * ========================================================================================= */

/**
 * AddressIntelligence: Ultra-fast 100% Offline German Postal & Großempfänger Engine.
 * Powered by 87 KB PLZ-Datenbank mit nativer DecompressionStream-PIP.
 */
export class AddressIntelligence {
  /** @type {Map<string, string>} */
  static plzToCity = new Map();

  /** @type {Map<string, GrosskundeEntry>} */
  static grosskunden = new Map();

  /** @type {Map<string, string>} */
  static districts = new Map();

  /** @type {Map<string, string>} */
  static states = new Map();

  /** @type {Map<string, string>} Landkreis-Name je PLZ (Daten-Spalte `kreis`). */
  static kreis = new Map();

  /** @type {Map<string, string>} 5-stelliger Kreis-Schluessel je PLZ (`kreisKey`). */
  static kreisKey = new Map();

  /** @type {Map<string, { name: string, kreisKey: string, kreisstadt: boolean }>} Gemeinde je AGS. */
  static gemeinden = new Map();

  /**
   * Naehe-Anker je Kreis: 5-stelliger Kreis-Schluessel -> [lat, lon]
   * (drei Nachkommastellen, ~100 m). Quelle: Wikidata P36/P625, gebaut von
   * tools/content.mjs. Additiv — aeltere Datensaetze ohne das Feld laufen
   * unveraendert weiter (dann ist die Map leer).
   * @type {Map<string, [number, number]>}
   */
  static kreisAnker = new Map();

  /** @type {Map<string, string[]>} Amtliche Gemeinden (AGS) je PLZ. */
  static plzGemeinden = new Map();

  /** @type {Map<string, boolean>} Ist dieser Ortsname Kreisstadt? (fuer Sammelzeilen) */
  static kreisstadtJeName = new Map();

  /** @type {Map<string, string[]>} */
  static ortIndex = new Map();
  /** @type {Map<string, Array<{ plz: string, city: string, name: string }>> | null} Lazy: erst beim ersten Ortsteil-Lookup gebaut. */
  static ortsteilIndex = null;

  /** @type {string[]} */
  static ortList = [];

  /** @type {string[]} Vor-normalisierte Stadtnamen, aufsteigend sortiert. */
  static ortNormList = [];
  /** @type {string[]} Stadtnamen in der Reihenfolge von `ortNormList`. */
  static ortNormCities = [];
  /** @type {string[]} Stadtnamen in Kleinschreibung, aufsteigend sortiert. */
  static ortLowerList = [];
  /** @type {string[]} Stadtnamen in der Reihenfolge von `ortLowerList`. */
  static ortLowerCities = [];
  /** @type {Map<string, string>} Schreibweise (klein) -> erster kanonischer Name. */
  static ortLowerIndex = new Map();
  /** @type {Map<string, string>} Normalform -> erster kanonischer Name. */
  static ortNormIndex = new Map();

  /** @type {string[]} */
  static plzList = [];

  /** @type {string[]} */

  /** @type {any} */
  static firmenIndex = null;

  /** @type {{ plz?: string, city: string } | null} */
  /* Etabliert: *sticky search context* — die zuletzt gewaehlte Stadt als
     Kontext fuer die naechste Suche (Strasse/Anschrift). Der Name "Lock"
     stammt aus der Sperr-Funktion, nicht aus Nebenlaeufigkeit; siehe
     docs/meta/SEMANTIC-ANCHORS.md, Abschnitt 3. */
  static targetLock = null;

  /** @type {boolean} */
  static isReady = false;

  /** @type {Promise<boolean> | null} */
  static #initPromise = null;

  /**
   * @param {string} plz
   * @returns {string}
   */
  static getDistrict(plz) {
    return getDistrict(plz, AddressIntelligence.districts, AddressIntelligence.grosskunden);
  }

  /**
   * @param {string} plz
   * @returns {string} ISO-3166-2:DE Code (z. B. 'NW', 'BY')
   */
  static getState(plz) {
    const p = normalizePostcode(plz) || plz;
    return AddressIntelligence.states.get(p) || '';
  }

  /**
   * Landkreis-Name einer PLZ (z. B. 'Landkreis Kelheim').
   * Dient der Anzeige, wenn ein Ortsname mehrfach in der Liste steht.
   * @param {string} plz
   * @returns {string}
   */
  static getKreis(plz) {
    const p = normalizePostcode(plz) || plz;
    return AddressIntelligence.kreis.get(p) || '';
  }

  /**
   * 5-stelliger Kreis-Schluessel einer PLZ (z. B. '09273').
   * Dient der Farbgruppierung: gleicher Name in verschiedenen Kreisen sind
   * verschiedene Orte (Neustadt an der Waldnaab vs. Neustadt am Kulm).
   * @param {string} plz
   * @returns {string}
   */
  static getKreisKey(plz) {
    const p = normalizePostcode(plz) || plz;
    return AddressIntelligence.kreisKey.get(p) || '';
  }

  /**
   * Amtliche Gemeinden einer PLZ (AGS, Name, Kreisstadt-Status). Leer, wenn
   * die PLZ nur im Altbestand steht (Postfach/Grosskunde ohne Gemeinde).
   * @param {string} plz
   * @returns {Array<{ ags: string, name: string, kreisKey: string, kreisstadt: boolean }>}
   */
  static gemeindenFuer(plz) {
    const p = normalizePostcode(plz) || plz;
    const liste = AddressIntelligence.plzGemeinden.get(p) || [];
    /** @type {Array<{ ags: string, name: string, kreisKey: string, kreisstadt: boolean }>} */
    const raus = [];
    for (const ags of liste) {
      const g = AddressIntelligence.gemeinden.get(ags);
      if (g) raus.push({ ags, name: g.name, kreisKey: g.kreisKey, kreisstadt: g.kreisstadt });
    }
    return raus;
  }

  /**
   * Farbstufe einer Zeile: Kreisstadt/kreisfrei = true, sonst false.
   * Legacy-PLZ ohne amtliche Gemeinde sind bewusst `false` (leicht), damit
   * nur die echte Kreisstadt den vollen Balken traegt (Vorgabe 2026-12-10).
   * @param {string} plz
   * @param {string} [name]
   * @returns {boolean}
   */
  static ortStufe(plz, name = '') {
    const gemeinden = AddressIntelligence.gemeindenFuer(plz);
    if (!gemeinden.length) return false;
    const treffer = gemeinden.find((g) => g.name === name) || gemeinden[0];
    return Boolean(treffer?.kreisstadt);
  }

  /**
   * Vorschlagszeilen einer PLZ: eine je amtlicher Gemeinde, Primaergemeinde
   * zuerst. Ohne amtliche Gemeinde (Postfach/Grosskunde) genau eine Zeile mit
   * dem Bestandsnamen. `district` haengt an der PLZ und steht nur in der
   * ersten Zeile.
   * @param {string} plz
   * @param {string} [primaerName]
   * @returns {Array<any>}
   */
  static zeilenFuerPlz(plz, primaerName = '') {
    const p = normalizePostcode(plz) || plz;
    const gemeinden = AddressIntelligence.gemeindenFuer(p);
    const district = AddressIntelligence.echterStadtteil(p);
    const state = AddressIntelligence.getState(p);
    if (!gemeinden.length) {
      const name = (primaerName || AddressIntelligence.plzToCity.get(p) || '').trim();
      if (!name) return [];
      return [{ plz: p, name, city: name, typ: 'Stadt', kreisstadt: false, district, state, plzCount: 1, isSinglePlz: true }];
    }
    gemeinden.sort((a, b) => (a.name === primaerName ? -1 : b.name === primaerName ? 1 : a.name.localeCompare(b.name, 'de')));
    return gemeinden.map((g, index) => ({
      plz: p,
      name: g.name,
      city: g.name,
      typ: 'Stadt',
      ags: g.ags,
      kreisstadt: g.kreisstadt,
      district: index === 0 ? district : '',
      state,
      plzCount: 1,
      isSinglePlz: true
    }));
  }

  /**
   * Echter Stadtteil einer PLZ. Der Datenwert "Großempfänger" ist ein
   * Platzhalter fuer reine Grossempfaenger-PLZ und kein Stadtteil; er wird
   * weder angezeigt noch im Farbschluessel verwendet (2026-12-10).
   * @param {string} plz
   * @returns {string}
   */
  static echterStadtteil(plz) {
    const d = AddressIntelligence.getDistrict(plz) || '';
    return /empfänger/i.test(d) ? '' : d;
  }

  /**
   * Initializes the in-memory database by decompressing the gzip datasets.
   * Runs in under 1ms via native C++ DecompressionStream.
   * @returns {Promise<boolean>}
   */
  static async init() {
    if (AddressIntelligence.isReady) return true;
    if (AddressIntelligence.#initPromise) return AddressIntelligence.#initPromise;

    AddressIntelligence.#initPromise = (async () => {
      try {
        /* Direkter Asset-Pfad statt drei sequenzieller Fallback-Fetches:
           `import.meta.url` zeigt immer auf `website/js/`, egal ob Seite,
           Testlauf oder Pages-Deploy. */
        const [plzData, grossData] = await Promise.all([
          fetchGzipJson(new URL('../data/orte.json.gz', import.meta.url).href),
          fetchGzipJson(new URL('../data/grosskunden.json.gz', import.meta.url).href)
        ]);
        if (!plzData) {
          console.warn('[AddressIntelligence] Datensatz orte.json.gz nicht ladbar — PLZ-Automatik inaktiv.');
          return false;
        }

        // Build PLZ -> City, Districts & States index (strikte Columnar-Validierung nach ADR-013)
        if (!plzData?.plz || !Array.isArray(plzData.plz)) {
          throw new Error('Ungueltiges Datenformat: Columnar-Schema erwartet.');
        }

        const { plz, ort, district, state } = plzData;
        /* Optional: Kreis-Spalten. Fehlen sie (aeltere Datei), bleibt alles
           wie vorher - nur ohne Kreis-Disambiguierung. */
        const kreisArr = Array.isArray(plzData.kreis) ? plzData.kreis : [];
        const kreisKeyArr = Array.isArray(plzData.kreisKey) ? plzData.kreisKey : [];
        /* Columnar-Schema ist oben hart geprueft - der Object.keys-Fallback war
           unerreichbar (B8-Review 2026-11-12). */
        AddressIntelligence.plzList = plz;

        if (AddressIntelligence.plzList.length > 1) {
          const aufsteigend = AddressIntelligence.plzList.every((p, i, a) => i === 0 || a[i - 1] < p);
          if (!aufsteigend) {
            /* Nicht nur melden: eine Binaersuche auf unsortierten Daten liefert
               still falsche Treffer. Sortieren kostet nur im Fehlerfall etwas
               (B8-Review 2026-11-12). Der Build (tools/content.mjs plz) sortiert
               bereits; ein Test wacht zusaetzlich darueber. */
            console.error('[AddressIntelligence] plzList war nicht aufsteigend sortiert - sortiere nach.');
            /* toSorted() statt Kopie + sort() (modern-web-guidance,
               legacy-scan 2026-12-04): gleiches Ergebnis, eine Kopie weniger
               im Code. Chrome 110+, Node 20+ — beides vorhanden. */
            AddressIntelligence.plzList = AddressIntelligence.plzList.toSorted((a, b) =>
              a.localeCompare(b, 'de', { numeric: true })
            );
          }
        }

        const len = plz.length;
        for (let i = 0; i < len; i++) {
          const p = plz[i];
          const city = ort[i];
          const dist = district ? district[i] : null;
          const st = state ? state[i] : null;

          AddressIntelligence.plzToCity.set(p, city);
          if (dist) {
            AddressIntelligence.districts.set(p, dist);
          }
          if (st) {
            AddressIntelligence.states.set(p, st);
          }
          const kr = kreisArr[i];
          if (kr) AddressIntelligence.kreis.set(p, kr);
          const krk = kreisKeyArr[i];
          if (krk) AddressIntelligence.kreisKey.set(p, krk);
        }

        /* Kreis-Anker (optional, additiv): Kreis-Schluessel -> [lat, lon]. */
        const ankerDict = plzData.kreisAnker && typeof plzData.kreisAnker === 'object' ? plzData.kreisAnker : {};
        for (const [key, koord] of Object.entries(ankerDict)) {
          if (Array.isArray(koord) && typeof koord[0] === 'number' && typeof koord[1] === 'number') {
            AddressIntelligence.kreisAnker.set(key, [koord[0], koord[1]]);
          }
        }

        /* Amtliche Gemeinden: AGS-Dictionary + PLZ-Zuordnung. Aeltere Dateien
           ohne diese Spalten laufen unveraendert weiter (eine Zeile je PLZ). */
        const gemDict = plzData.gemeinden && typeof plzData.gemeinden === 'object' ? plzData.gemeinden : {};
        for (const [ags, wert] of Object.entries(gemDict)) {
          const tupel = Array.isArray(wert) ? wert : [wert?.name, wert?.kreisKey, wert?.isKreisstadt];
          const [name, key, stadt] = tupel;
          if (!name) continue;
          AddressIntelligence.gemeinden.set(ags, {
            name: String(name),
            kreisKey: String(key || ''),
            kreisstadt: stadt === 1 || stadt === true
          });
        }
        for (const g of AddressIntelligence.gemeinden.values()) {
          const bisher = AddressIntelligence.kreisstadtJeName.get(g.name);
          AddressIntelligence.kreisstadtJeName.set(g.name, Boolean(bisher) || g.kreisstadt);
        }
        const plzGem = Array.isArray(plzData.plzGemeinden) ? plzData.plzGemeinden : [];
        for (let i = 0; i < plzGem.length && i < len; i++) {
          const liste = plzGem[i];
          if (Array.isArray(liste) && liste.length) AddressIntelligence.plzGemeinden.set(plz[i], liste);
        }

        // Build Großempfänger index (Columnar oder Legacy-KV)
        if (grossData?.plz && Array.isArray(grossData.plz)) {
          const gPlz = grossData.plz;
          const gName = grossData.name;
          const gCity = grossData.city;
          const gTyp = grossData.typ;
          const gAll = grossData.all_names;
          const gLen = gPlz.length;
          for (let i = 0; i < gLen; i++) {
            /** @type {GrosskundeEntry} */
            const entry = {
              city: gCity[i],
              name: gName[i],
              typ: gTyp[i]
            };
            if (gAll?.[i]) {
              entry.all_names = gAll[i];
            }
            AddressIntelligence.grosskunden.set(gPlz[i], entry);
          }
        } else {
          const gross = grossData || {};
          for (const plz in gross) {
            AddressIntelligence.grosskunden.set(plz, /** @type {GrosskundeEntry} */ (gross[plz]));
          }
        }

        // Indizes für Case A, B, C aufbauen (< 15 ms)
        AddressIntelligence.ortIndex = buildOrtIndex(AddressIntelligence.plzToCity);
        /* Jede amtliche Gemeinde muss suchbar sein - auch wenn sie nicht die
           Primaergemeinde ihrer PLZ ist (56581 Ehlscheid neben Melsbach). */
        for (const [p, agsListe] of AddressIntelligence.plzGemeinden) {
          for (const ags of agsListe) {
            const g = AddressIntelligence.gemeinden.get(ags);
            if (!g) continue;
            let plzs = AddressIntelligence.ortIndex.get(g.name);
            if (!plzs) {
              plzs = [];
              AddressIntelligence.ortIndex.set(g.name, plzs);
            }
            if (!plzs.includes(p)) plzs.push(p);
          }
        }
        AddressIntelligence.ortList = Array.from(AddressIntelligence.ortIndex.keys()).toSorted((a, b) => a.localeCompare(b, 'de'));

        /* Vor-normalisierte, nach Normalform sortierte Stadtliste für
           lowerBound-Praefixsuche. Die Reihenfolge der Normalformen ist die
           Code-Unit-Ordnung, weil `lowerBound` mit `<` vergleicht. */
        const normPaare = AddressIntelligence.ortList.map((city) => ({ city, norm: normalizeText(city) }));
        normPaare.sort((a, b) => (a.norm < b.norm ? -1 : a.norm > b.norm ? 1 : 0));
        AddressIntelligence.ortNormList = normPaare.map((p) => p.norm);
        AddressIntelligence.ortNormCities = normPaare.map((p) => p.city);

        /* Dieselbe Idee fuer die Schreibweise-Pruefung im exakten Stadt-Zweig. */
        const schreibPaare = AddressIntelligence.ortList.map((city) => ({ city, lower: city.toLowerCase() }));
        schreibPaare.sort((a, b) => (a.lower < b.lower ? -1 : a.lower > b.lower ? 1 : 0));
        AddressIntelligence.ortLowerList = schreibPaare.map((p) => p.lower);
        AddressIntelligence.ortLowerCities = schreibPaare.map((p) => p.city);

        /* Erster Eintrag je Schluessel gewinnt - exakt das Verhalten der
           frueheren linearen `ortList.find`-Scans. */
        AddressIntelligence.ortLowerIndex = new Map();
        AddressIntelligence.ortNormIndex = new Map();
        for (const city of AddressIntelligence.ortList) {
          const lower = city.toLowerCase();
          if (!AddressIntelligence.ortLowerIndex.has(lower)) AddressIntelligence.ortLowerIndex.set(lower, city);
          const norm = normalizeText(city);
          if (!AddressIntelligence.ortNormIndex.has(norm)) AddressIntelligence.ortNormIndex.set(norm, city);
        }

        AddressIntelligence.firmenIndex = buildFirmenIndex(AddressIntelligence.grosskunden);

        AddressIntelligence.isReady = true;
        return true;
      } catch (err) {
        console.warn('[AddressIntelligence] Initialization error:', err);
        return false;
      }
    })();

    /* Fehlschlag nicht cachen: sonst bleibt die PLZ-Engine fuer den Rest der
       Seitenlebensdauer tot, obwohl ein spaeterer Versuch (z.B. nach kurzem
       Netzausfall) erfolgreich waere (B8-Review 2026-11-12). */
    void (async () => {
      const ok = await AddressIntelligence.#initPromise;
      if (!ok) AddressIntelligence.#initPromise = null;
    })();

    return AddressIntelligence.#initPromise;
  }

  /**
   * Instant PLZ lookup (0.001 ms).
   * @param {string} plz 5-digit postal code
   * @returns {PlzLookupResult | null}
   */
  static lookupPlz(plz) {
    return resolvePostcode(plz, AddressIntelligence.plzToCity, AddressIntelligence.grosskunden, AddressIntelligence.states);
  }

  /**
   * Case A: PLZ-Präfix-Suche (3–4 Ziffern).
   * Regel:
   * - Bei <= 15 Treffern: ALLE passenden PLZs direkt anzeigen (keine Zusammenfassung).
   * - Bei > 15 Treffern: Stadt-Zusammenfassung mit Anzahl ("Stadt (N PLZs)") nach Häufigkeit.
   * @param {string} prefix 3-4 digits
   * @param {number} [limit=15]
   * @returns {Array<{ plz?: string, name: string, city: string, typ: string, district?: string, state?: string, plzCount: number, isSinglePlz: boolean, ags?: string, kreisstadt?: boolean }>}
   */
  static lookupPrefix(prefix, limit = 15) {
    const p = String(prefix || '').trim();
    if (p.length < 3 || p.length > 4 || !/^\d+$/.test(p)) return [];

    /** @type {Array<{ plz: string, city: string }>} */
    const matches = [];
    /** @type {Map<string, string[]>} */
    const cityMap = new Map();

    /* sortedPlzArray war dieselbe Referenz wie plzList - der Fallback war tot. */
    const plzs = AddressIntelligence.plzList;

    // Binary Search (lowerBound) für O(log n) Direkteinstieg im sortierten PLZ-Array
    const low = lowerBound(plzs, p);

    const totalPlzs = plzs.length;
    for (let i = low; i < totalPlzs; i++) {
      const plz = plzs[i];
      if (!plz.startsWith(p)) break;
      const city = AddressIntelligence.plzToCity.get(plz);
      if (!city) continue;
      matches.push({ plz, city });
      /* Jede PLZ kann mehrere amtliche Gemeinden tragen (01945: elf). Alle
         gehoeren in die Stadt-Zusammenfassung, nicht nur die Primaergemeinde. */
      const namen = new Set([city, ...AddressIntelligence.gemeindenFuer(plz).map((g) => g.name)]);
      for (const name of namen) {
        let list = cityMap.get(name);
        if (!list) {
          list = [];
          cityMap.set(name, list);
        }
        list.push(plz);
      }
    }

    // REGEL 1: Wenn <= 15 Treffer -> alle PLZs direkt anzeigen
    if (matches.length <= 15) {
      const sortedMatches = matches.toSorted((a, b) => a.plz.localeCompare(b.plz, 'de'));
      /** @type {any[]} */
      const zeilen = [];
      for (const m of sortedMatches) {
        zeilen.push(...AddressIntelligence.zeilenFuerPlz(m.plz, m.city));
      }
      return zeilen.slice(0, limit);
    }

    // REGEL 2: Wenn > 15 Treffer -> Stadt-Zusammenfassung nach Häufigkeit
    const sorted = Array.from(cityMap.entries()).toSorted((a, b) => {
      const diff = b[1].length - a[1].length;
      if (diff !== 0) return diff;
      return a[0].localeCompare(b[0], 'de');
    });

    return sorted.slice(0, limit).map(([city, plzs]) => {
      const einer = plzs.length === 1 ? plzs[0] : '';
      return {
        plz: einer || undefined,
        name: city,
        city,
        typ: 'Stadt',
        kreisstadt: einer
          ? AddressIntelligence.ortStufe(einer, city)
          : Boolean(AddressIntelligence.kreisstadtJeName.get(city)),
        district: einer ? AddressIntelligence.echterStadtteil(einer) : '',
        state: einer ? AddressIntelligence.getState(einer) : '',
        plzCount: plzs.length,
        isSinglePlz: plzs.length === 1
      };
    });
  }

  /**
   * Baut den Ortsteil-Index erst beim ersten Bedarf. Die Regex-Zerlegung
   * aller `district`-Texte kostet Startzeit, wird aber nur gebraucht, wenn
   * eine Suche keinen Stadt-Treffer hat.
   * @returns {Map<string, Array<{ plz: string, city: string, name: string }>>}
   */
  static ensureOrtsteilIndex() {
    if (!AddressIntelligence.ortsteilIndex) {
      AddressIntelligence.ortsteilIndex = buildOrtsteilIndex(AddressIntelligence.districts);
    }
    return AddressIntelligence.ortsteilIndex;
  }

  /**
   * Universelle Suche (Städte + Firmen/Behörden/Gerichte/Institutionen).
   * Regel: Städte immer zuerst, Firmen danach.
   * @param {string} query
   * @param {number} [limit=12]
   * @returns {{ totalCount: number, items: Array<{ plz?: string, name: string, city: string, typ: string, district?: string, state?: string, isSinglePlz?: boolean, plzCount?: number, ags?: string, kreisstadt?: boolean }> }}
   */
  static lookupUniversal(query, limit = 12) {
    const rawQ = String(query || '').trim();
    const nq = normalizeText(rawQ);
    if (nq.length < 3) return { totalCount: 0, items: [] };

    // Exakter Prefix-Match auf den tatsächlich eingegebenen String
    const searchPrefix = nq;

    /** @type {Array<{ plz?: string, name: string, city: string, typ: string, district?: string, state?: string, isSinglePlz?: boolean, plzCount?: number, ags?: string, kreisstadt?: boolean }>} */
    const cityItems = [];

    // 1. Städte-Suche (Praefix per lowerBound statt 11.000-facher Normalisierung)
    const normen = AddressIntelligence.ortNormList;
    const start = lowerBound(normen, searchPrefix);
    for (let i = start; i < normen.length && normen[i].startsWith(searchPrefix); i++) {
      const city = AddressIntelligence.ortNormCities[i];
      const plzs = AddressIntelligence.ortIndex.get(city) || [];
      if (plzs.length === 1) {
        const singlePlz = plzs[0];
        cityItems.push({
          plz: singlePlz,
          name: city,
          city: city,
          typ: 'Stadt',
          kreisstadt: AddressIntelligence.ortStufe(singlePlz, city),
          district: AddressIntelligence.getDistrict(singlePlz),
          state: AddressIntelligence.getState(singlePlz),
          isSinglePlz: true,
          plzCount: 1
        });
      } else {
        cityItems.push({
          name: city,
          city: city,
          typ: 'Stadt',
          kreisstadt: Boolean(AddressIntelligence.kreisstadtJeName.get(city)),
          district: '',
          isSinglePlz: false,
          plzCount: plzs.length
        });
      }
    }

    /* 1b. Ortsteile: "Roisdorf" -> 53332 Bornheim. Die Spalte `district`
       fuehrt sie als Text; der Index macht sie durchsuchbar.
       NUR als Rueckfall: gibt es einen Stadt-Treffer, sind Ortsteile falsch.
       Gemeldet 2026-11-22: "neustad" listete neben den Neustadt-Staedten auch
       "Hamburg (Neustadt)" und "Koeln (Neustadt-Nord)" - wer Neustadt tippt,
       meint die Stadt, nicht ein Viertel. */
    /** @type {typeof cityItems} */
    const ortsteilItems = [];
    const schonDrin = new Set(cityItems.map((i) => `${i.plz || ''}|${i.city}`));
    for (const [ortsteil, treffer] of (cityItems.length > 0 ? [] : AddressIntelligence.ensureOrtsteilIndex())) {
      if (!ortsteil.startsWith(searchPrefix)) continue;
      for (const eintrag of treffer) {
        const schluessel = `${eintrag.plz}|${eintrag.city}`;
        if (schonDrin.has(schluessel)) continue;
        schonDrin.add(schluessel);
        ortsteilItems.push({
          plz: eintrag.plz,
          name: eintrag.city,
          city: eintrag.city,
          typ: 'Stadt',
          district: eintrag.name,
          state: AddressIntelligence.getState(eintrag.plz),
          isSinglePlz: true,
          plzCount: 1
        });
      }
    }

    // Sortierung Städte:
    // 1. Exakter Stadt-Treffer zuerst
    // 2. Städte mit mehreren PLZs (Großstädte/Zentren) vor 1-PLZ-Orten
    // 3. Alphabetisch
    const sortedCityItems = cityItems.toSorted((a, b) => {
      const aNorm = normalizeText(a.name);
      const bNorm = normalizeText(b.name);
      const aIsExact = aNorm === nq || a.name.toLowerCase() === rawQ.toLowerCase();
      const bIsExact = bNorm === nq || b.name.toLowerCase() === rawQ.toLowerCase();
      if (aIsExact && !bIsExact) return -1;
      if (!aIsExact && bIsExact) return 1;

      const aCount = a.plzCount || 1;
      const bCount = b.plzCount || 1;
      if (aCount !== bCount && (aCount > 1 || bCount > 1)) {
        return bCount - aCount;
      }

      return a.name.localeCompare(b.name, 'de');
    });

    // 2. Firmen/Behörden-Suche (3. Firmen/Behörden alphabetisch)
    /** @type {Array<any>} */
    /* Ohne Deckel zaehlen, aber nur die ersten limit*2 aufbereiten: der
       Hinweis "N Treffer - tippe weiter" zeigte sonst die gekappte Zahl
       (B8-Review 2026-11-12). */
    const firmenMatches = AddressIntelligence.firmenIndex
      ? AddressIntelligence.firmenIndex.search(searchPrefix, Number.MAX_SAFE_INTEGER)
      : [];
    const firmenItems = firmenMatches.slice(0, limit * 2).map((/** @type {any} */ f) => ({
      plz: f.plz,
      name: f.name,
      city: f.city,
      typ: f.typ,
      district: AddressIntelligence.getDistrict(f.plz),
      isSinglePlz: true
    }));
    const sortedFirmenItems = firmenItems.toSorted((a, b) => a.name.localeCompare(b.name, 'de'));

    const sortedOrtsteilItems = ortsteilItems.toSorted((a, b) => a.name.localeCompare(b.name, 'de'));
    const totalCount = sortedCityItems.length + sortedOrtsteilItems.length + firmenMatches.length;
    // Städte immer zuerst, danach Firmen/Behörden
    const items = [...sortedCityItems, ...sortedOrtsteilItems, ...sortedFirmenItems].slice(0, limit);

    return { totalCount, items };
  }

  /**
   * Liefert alle PLZs einer bestimmten Stadt (sortiert aufsteigend), optional gefiltert nach PLZ-Präfix.
   * Führt einen Plausibilitäts-Check durch und schließt fremde Leitregionen/Postfach-Anomalien aus.
   * @param {string} cityName
   * @param {string} [plzPrefix='']
   * @returns {Array<{ plz: string, name: string, city: string, typ: string, district: string, state?: string, isSinglePlz: boolean, ags?: string, kreisstadt?: boolean }>}
   */
  static lookupCityPlzs(cityName, plzPrefix = '') {
    const normTarget = normalizeText(cityName);
    const canonicalCity = findeStadt(cityName) || cityName;
    const allPlzs = AddressIntelligence.ortIndex.get(canonicalCity) || [];
    const prefix = String(plzPrefix || '').trim();

    // Plausibilitäts-Check: Ermittle dominante Leitbereich-Ziffer der Stadt
    const digitCounts = new Map();
    const distinctStates = new Set();
    for (const p of allPlzs) {
      const d = p[0];
      digitCounts.set(d, (digitCounts.get(d) || 0) + 1);
      const st = AddressIntelligence.states.get(p);
      if (st) distinctStates.add(st);
    }
    let dominantD = '';
    let maxCount = 0;
    for (const [d, count] of digitCounts.entries()) {
      if (count > maxCount) {
        maxCount = count;
        dominantD = d;
      }
    }

    // Prüfe, ob es sich um gleichnamige Orte in unterschiedlichen Bundesländern handelt (z. B. Neustadt)
    const isMultiStateHomonym = distinctStates.size > 1;

    const plausibel = allPlzs.filter(p => {
      if (!isMultiStateHomonym && allPlzs.length >= 5 && dominantD && p[0] !== dominantD) {
        return false;
      }
      const gk = AddressIntelligence.grosskunden.get(p);
      if (gk?.city && normalizeText(gk.city) !== normTarget) {
        return false;
      }
      return true;
    });

    const filtered = prefix ? plausibel.filter(p => p.startsWith(prefix)) : plausibel;

    /* @review 2026-11-22 Gruppierung der PLZ-Liste (Stadtteile als Block, ohne
       Stadtteil nach unten). Betrifft 11 Staedte; Test 'Stadtteile stehen als
       Block zusammen'. */
    /* Muster: `ORDER BY stadtteil NULLS LAST, plz` (SQL:2003) — erst die
       Gruppen mit Wert, die ohne Wert ans Ende. Gruppieren statt nur sortieren
       (gemeldet 2026-11-22: "Berlin ist noch
       Chaos"): Rein nach PLZ standen die Stadtteile kreuz und quer, weil jede
       PLZ ihren eigenen Stadtteil traegt ("10318 Karlshorst", dann vier PLZ
       ohne Stadtteil, dann "10405 Prenzlauer Berg"; Moabit/Tiergarten
       wechselten sich ab). Jetzt: erst die PLZ MIT Stadtteil, Stadtteile
       zusammenhaengend, Bloecke nach ihrer kleinsten PLZ; dann die PLZ ohne
       Stadtteil. Betrifft 11 Staedte mit gemischten Daten (Berlin, Hamburg,
       Muenchen, Koeln, Bonn ...).
       "Grossempfaenger" ist ein Datenplatzhalter, kein Stadtteil - diese Zeilen
       zaehlen als "ohne" und bleiben wie bisher nach PLZ bei den uebrigen. */
    /** @param {string} plz @returns {string} */
    const stadtteil = (plz) => {
      const d = AddressIntelligence.getDistrict(plz) || '';
      return /empfänger/i.test(d) ? '' : String(d).split(',')[0].trim();
    };
    /** @type {Map<string, string>} Stadtteil -> kleinste PLZ (Blockreihenfolge) */
    const erstePlz = new Map();
    for (const p of filtered) {
      const s = stadtteil(p);
      if (s && !erstePlz.has(s)) erstePlz.set(s, p);
    }

    const sorted = filtered.toSorted((a, b) => {
      const isSonderA = !AddressIntelligence.districts.has(a) && AddressIntelligence.grosskunden.has(a) ? 1 : 0;
      const isSonderB = !AddressIntelligence.districts.has(b) && AddressIntelligence.grosskunden.has(b) ? 1 : 0;
      if (isSonderA !== isSonderB) return isSonderA - isSonderB;
      const sa = stadtteil(a);
      const sb = stadtteil(b);
      if (!sa !== !sb) return sa ? -1 : 1;
      if (sa && sb && sa !== sb) {
        return String(erstePlz.get(sa)).localeCompare(String(erstePlz.get(sb)), 'de');
      }
      return a.localeCompare(b, 'de');
    });

    return sorted.map(plz => {
      /* Die Zeile gehoert der angefragten Gemeinde; bei mehreren Gemeinden an
         derselben PLZ gewinnt der passende AGS, sonst die Primaergemeinde. */
      const gemeinden = AddressIntelligence.gemeindenFuer(plz);
      const treffer = gemeinden.find((g) => g.name === canonicalCity) || gemeinden[0] || null;
      return {
        plz,
        name: treffer?.name || canonicalCity,
        city: treffer?.name || canonicalCity,
        typ: 'Stadt',
        ...(treffer ? { ags: treffer.ags, kreisstadt: treffer.kreisstadt } : { kreisstadt: false }),
        district: AddressIntelligence.echterStadtteil(plz),
        state: AddressIntelligence.getState(plz),
        isSinglePlz: true
      };
    });
  }

  /**
   * Löst Texteingaben im Ort-Feld auf:
   * - Exakter Stadtmatch oder 1 einzelner Präfixmatch -> direkt PLZs oder Sofort-Fill
   * - Stadt + PLZ-Filter (z. B. "bonn 53") -> gefilterte PLZs
   * - Mehrere Städte -> universelle Stadtauswahl
   * @param {string} rawText
   * @param {number} [limit=12]
   * @returns {{ mode: 'single_fill' | 'city_plzs' | 'city_list', city?: string, plz?: string, items: Array<any>, totalCount: number }}
   */
  static resolveCityInput(rawText, limit = 12) {
    const text = String(rawText || '').trim();
    if (text.length < 3) return { mode: 'city_list', items: [], totalCount: 0 };

    // 1. Fall: Stadt + PLZ-Filter (z. B. "bonn 53", "st. augustin 53" oder "münchen 80" via /v flag)
    const cityPlzMatch = text.match(/^([\p{L}\s\-\/.]+?)\s+(\d{1,5})$/v);
    if (cityPlzMatch) {
      const cityPart = cityPlzMatch[1].trim();
      const plzPrefix = cityPlzMatch[2].trim();
      const normPart = normalizeText(cityPart);

      const exactCity = findeStadt(cityPart);
      const prefixCities = exactCity ? [] : orteMitPraefix(normPart);
      const targetCity = exactCity || (prefixCities.length === 1 ? prefixCities[0] : null);

      if (targetCity) {
        const plzs = AddressIntelligence.lookupCityPlzs(targetCity, plzPrefix);
        return {
          mode: 'city_plzs',
          city: targetCity,
          items: plzs,
          totalCount: plzs.length
        };
      }
    }

    // 2. Fall: Reiner Text (z. B. "bonn", "bonnd", "bon")
    let nq = normalizeText(text);
    let exactCity = findeStadt(text);
    let suchtext = text;

    /* Umlaut-Schreibweise (B8-Review 2026-11-12): `normalizeText` faltet ä/ö/ü,
       aber nicht ae/oe/ue - "muenchen" und "koeln" fanden nichts. Eine globale
       Umschrift waere falsch: sie kollidiert mit echten Namen (Munster/
       Muenster, Neuenkirchen/Neunkirchen - gemessen: 130 geaenderte Keys,
       5 neue Kollisionen).
       Regel: die tatsaechliche Schreibweise gewinnt. Wer "neuenkirchen" oder
       "baesweiler" tippt, meint die gleichnamige Stadt. Erst wenn keine Stadt
       genau so heisst, wird die Umlautform probiert - und nur, wenn die
       Rohform gar nichts findet, auch als Praefix. */
    if (/ae|oe|ue/i.test(text)) {
      const mitUmlaut = text.replace(/ae/gi, 'ä').replace(/oe/gi, 'ö').replace(/ue/gi, 'ü');
      const nqUmlaut = normalizeText(mitUmlaut);
      const gleichGeschrieben = AddressIntelligence.ortLowerIndex.get(text.toLowerCase()) ?? null;
      /* Erst die Schreibweise treffen ("münster" -> Münster), dann die Faltung.
         Nur die Faltung reicht nicht: "munster" und "münster" falten beide zu
         "munster", `find` nimmt dann die erste Stadt der Liste. */
      const exactUmlaut = AddressIntelligence.ortLowerIndex.get(mitUmlaut.toLowerCase())
        ?? AddressIntelligence.ortNormIndex.get(nqUmlaut)
        ?? null;
      if (exactUmlaut && !gleichGeschrieben) {
        suchtext = mitUmlaut;
        nq = nqUmlaut;
        exactCity = exactUmlaut;
      } else if (!exactCity && !hatOrtPraefix(nq)) {
        if (hatOrtPraefix(nqUmlaut)) {
          suchtext = mitUmlaut;
          nq = nqUmlaut;
        }
      }
    }

    // Regel 1: Exakter Match auf Stadtname
    if (exactCity) {
      const plzs = AddressIntelligence.ortIndex.get(exactCity) || [];
      /* Sofort fuellen nur, wenn der Name der EINZIGE Treffer ist. Ist er
         Praefix einer zweiten Stadt, wuerde das Feld mitten im Tippen
         uebersprungen (gemeldet 2026-11-12: "roi" -> "74255 Roigheim,
         waehrend "roisdorf" getippt werden sollte).
         Geprueft wird die Schreibweise, nicht die Faltung: "munster" ist kein
         Praefix von "Münster", auch wenn beide zu "munster" falten. */
      const gleichnamige = orteMitSchreibPraefix(text.toLowerCase());
      if (plzs.length === 1 && gleichnamige.length === 1) {
        return {
          mode: 'single_fill',
          city: exactCity,
          plz: plzs[0],
          items: [],
          totalCount: 1
        };
      }
      const items = AddressIntelligence.lookupCityPlzs(exactCity);
      return {
        mode: 'city_plzs',
        city: exactCity,
        items,
        totalCount: items.length
      };
    }

    /* Hier stand Regel 2: Praefix mit genau 1 Stadt-Match und 1 PLZ wurde
       sofort gefuellt ("bonnd" -> "79848 Bonndorf"). Das ueberspringt aber
       jeden laengeren Namen, der mit demselben Praefix beginnt - wer "roisdorf"
       tippen will, stand nach drei Zeichen in Roigheim (gemeldet 2026-11-12).
       Jetzt: Vorschlagsliste, Auswahl per Klick. */

    // Regel 3: Reiner Text liefert die Stadt-Auswahlliste
    const univ = AddressIntelligence.lookupUniversal(suchtext, limit);
    // Wenn Städte matchen: reine Stadtliste anzeigen (Firmen nur wenn keine Städte matchen)
    const hasCities = univ.items.some(i => i.typ === 'Stadt');
    const items = hasCities ? univ.items.filter(i => i.typ === 'Stadt') : univ.items;

    return {
      mode: 'city_list',
      items,
      totalCount: items.length
    };
  }

  /**
   * Wendet die Auswahl eines Eintrags aus dem Autocomplete auf die DOM-Elemente an.
   * Erzwingt strikte Trennung:
   * - Stadt: füllt NUR das Ort-Feld, Firma-Feld bleibt unberührt!
   * - Firma/Behörde: Doppel-Fill (Ort-Feld = "PLZ City", Firma-Feld = Name).
   * Die Herkunft ("auto") meldet die Funktion als ID-Liste zurück; der
   * Aufrufer schreibt sie in den Zustand (dieses Modul bleibt DOM-frei).
   * @param {any} item
   * @param {{ textContent: string | null, setAttribute?: (k: string, v: string) => void }} ortEl
   * @param {{ textContent: string | null, setAttribute?: (k: string, v: string) => void } | null} [firmaEl]
   * @param {{ textContent: string | null, setAttribute?: (k: string, v: string) => void } | null} [strasseEl]
   * @returns {{ note?: string, auto: string[] }}
   */
  static applySelection(item, ortEl, firmaEl = null, strasseEl = null) {
    /** @type {string[]} */
    const auto = [];
    if (!item) return { auto };

    if (item.typ === 'Stadt') {
      schreibeFeld(ortEl, item.plz ? `${item.plz} ${item.city}` : item.city);
      auto.push('empfaenger-ort');
      return { auto };
    }

    if (item.plz && item.city) {
      schreibeFeld(ortEl, `${item.plz} ${item.city}`);
      auto.push('empfaenger-ort');
    }
    if (firmaEl) {
      schreibeFeld(firmaEl, item.name);
      auto.push('empfaenger-firma');
    }
    if (strasseEl && !String(feldWert(strasseEl) ?? '').trim()) {
      strasseEl.setAttribute?.('data-placeholder', '(Großempfänger – Straße entfällt)');
    }
    return { auto };
  }

  /**
   * Wires the recipient address block in the DOM for instant offline autocomplete.
   * Wird in address.js implementiert.
   * @type {() => void}
   */
  /* Deklarations-Stub: address.js weist dieser Klasse spaeter die echte
     wireDOM-Funktion zu. Ohne den Stub verweigert die Typpruefung die
     Zuweisung (B8-Review 2026-11-12: "leer" ist Absicht, nicht toter Code). */
  static wireDOM() {}
}

/* =========================================================================================
 * 5. ADDRESS DATA FACADE
 * ========================================================================================= */

/**
 * Unveränderliche Fassade für den entkoppelten Zugriff auf Adress- und Firmen-Datenbestände.
 * Schirmt Konsumenten von Interna der AddressIntelligence ab.
 */
export const AddressData = Object.freeze({
  get isReady() {
    return AddressIntelligence.isReady;
  },
  /**
   * @param {string} plz 5-stellige Postleitzahl
   * @returns {{ plz: string, city: string, state: string, district: string, isGrosskunde: boolean, grosskunde: any } | null}
   */
  lookup(plz) {
    if (!AddressIntelligence.isReady) return null;
    const resolved = AddressIntelligence.lookupPlz(plz);
    if (!resolved) return null;
    return {
      plz: resolved.plz,
      city: resolved.city,
      state: resolved.state || AddressIntelligence.getState(plz),
      district: AddressIntelligence.echterStadtteil(plz),
      isGrosskunde: resolved.isGrosskunde,
      grosskunde: resolved.grosskunde
    };
  },
  /**
   * @param {string} text
   * @returns {any | null}
   */
  findFirma(text) {
    if (!AddressIntelligence.isReady || !AddressIntelligence.firmenIndex) return null;
    const matches = AddressIntelligence.firmenIndex.get(text);
    if (!Array.isArray(matches) || matches.length === 0) return null;
    const exact = matches.find((m) => normalizeText(m.name) === normalizeText(text));
    return exact || null;
  }
});
