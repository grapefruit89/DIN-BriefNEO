#!/usr/bin/env node
// @ts-check
/**
 * @file tools/content.mjs — Deep Module: Daten-Pipelines & Inhalts-Wächter
 * =========================================================================
 * Bündelt alle Daten-, Dokumentations- und Recherche-Werkzeuge für DIN-BriefNEO:
 * 1. buildPlzData: Columnar-PLZ & State Pipeline (`website/data/orte.json.gz`)
 * 2. buildGrosskunden: Großkunden Columnar Build (`website/data/grosskunden.json.gz`)
 * 3. syncBacklog: Backlog-Tabelle synchronisieren & Drift prüfen (`docs/meta/BACKLOG.md`)
 * 4. generateDossier: Test-Dossier generieren & prüfen (`docs/meta/TEST-DOSSIER.md`)
 * 5. queryFeature: Chrome Platform Status & MDN BCD Upstream Ground-Truth Abfrage
 * 6. checkAdr: Präventiver ADR-Drift-Wächter (Bijektion, Annotation, Zähler, Assets)
 * 7. syncToolDocs: Werkzeugliste in `website/llms.txt` aus `WERKZEUGE` generieren
 *
 * Nutzung:
 *   node tools/content.mjs plz [--download] [--neu]
 *   node tools/content.mjs grosskunden
 *   node tools/content.mjs backlog [--check]
 *   node tools/content.mjs tests [--check]
 *   node tools/content.mjs feature <feature-name> | --milestone <version>
 *   node tools/content.mjs adr [--json]
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const LLMS_PATH = path.join(REPO_ROOT, 'website', 'llms.txt');
const WERKZEUGE_PATH = path.join(REPO_ROOT, 'website', 'js', 'werkzeuge.js');
const TOOLS_START = '<!-- WERKZEUGE:START (generiert aus website/js/werkzeuge.js) -->';
const TOOLS_END = '<!-- WERKZEUGE:END -->';

// ============================================================================
// 1. PLZ & STATES PIPELINE (Data-as-Code)
// ============================================================================

const DATA_DIR = path.join(REPO_ROOT, 'website/data');
const ORTE_PATH = path.join(DATA_DIR, 'orte.json.gz');
const STATES_PATH = path.join(REPO_ROOT, 'tools/data/plz_states.json');

// Bekannte Ausnahmen & Korrekturen (12 fehlende PLZs aus Amtsgraph / 6 Firmensitz-Fehlkodierungen)
const STATE_OVERRIDES = {
  '04861': 'SN',
  '06485': 'ST',
  '06711': 'ST',
  '06772': 'ST',
  '09434': 'SN',
  '22961': 'SH',
  '39628': 'ST',
  '64760': 'HE',
  '87491': 'BY',
  '98694': 'TH',
  '99090': 'TH',
  '99331': 'TH',
  '04160': 'SN',
  '10910': 'BE',
  '11512': 'BE',
  '12678': 'BE',
  '42895': 'NW',
  '47789': 'NW',
};

/* ------------------------------------------------------------------ Caches *
 * Der Build laeuft offline aus zwei committeten Rohdaten-Caches:
 *   tools/data/openplz_localities.json.gz  (OpenPLZ API, Stand beim --fetch)
 *   tools/data/wikidata_kreissitze.json    (Wikidata P440 -> P36)
 * `plz --fetch` erneuert beide. Datenlizenz: OpenPLZ/OSM = ODbL, GV100 =
 * Destatis (amtlich), Wikidata = CC0.
 */
const OPENPLZ_URL = 'https://openplzapi.org/de/Localities';
const WIKIDATA_URL = 'https://query.wikidata.org/sparql';
const OPENPLZ_CACHE = path.join(REPO_ROOT, 'tools/data/openplz_localities.json.gz');
const WIKIDATA_CACHE = path.join(REPO_ROOT, 'tools/data/wikidata_kreissitze.json');
/* Eingefrorener Bestand (Ortsnamen, Ortsteile, Kreise) von vor dem Umbau.
   Der Build ueberschreibt orte.json.gz - ohne Schnappschuss wuerde jeder
   Lauf den vorigen Output als "Altbestand" lesen und Namen driften. */
const LEGACY_PATH = path.join(REPO_ROOT, 'tools/data/plz_legacy.json.gz');

/** Verwaltungssitz laut Wikidata (P36) — zwei belegte Mehrfach-Aussagen. */
const SITZ_OVERRIDES = {
  '01056': 'Pinneberg', // Kreis Pinneberg: Wikidata nennt Elmshorn und Pinneberg
  '10043': 'Ottweiler', // Landkreis Neunkirchen: Neunkirchen ist Titel, Sitz ist Ottweiler
};

const LAND_ZU_CODE = {
  'Baden-Württemberg': 'BW', Bayern: 'BY', Berlin: 'BE', Brandenburg: 'BB',
  Bremen: 'HB', Hamburg: 'HH', Hessen: 'HE', 'Mecklenburg-Vorpommern': 'MV',
  Niedersachsen: 'NI', 'Nordrhein-Westfalen': 'NW', 'Rheinland-Pfalz': 'RP',
  Saarland: 'SL', Sachsen: 'SN', 'Sachsen-Anhalt': 'ST',
  'Schleswig-Holstein': 'SH', 'Thüringen': 'TH',
};

/** Entfernt amtliche Zusaetze: ", Stadt", "/sorbisch", "(Landkreis X)". */
function normalisiereGemeinde(name) {
  return String(name || '')
    .replace(/\s*\/.*$/, '')
    /* Nur mit Komma: sonst wird aus "Neustadt" ein "Neu" (Endung -stadt). */
    .replace(/,\s*(Stadt|Kreisstadt|Markt|Flecken|Kurort|Gemeinde|Hansestadt)\s*$/i, '')
    .replace(/\s*\((?:Landkreis|Kreis|Landeshauptstadt)\s[^)]*\)\s*$/i, '')
    .replace(/^(Lutherstadt|Hansestadt|Landeshauptstadt|Universitätsstadt)\s+/i, '')
    .replace(/\bSt\.?\s/g, 'Sankt ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Vergleichsform fuer Sitz-Matching: ohne Klammern und "am Main"-Zusaetze. */
function basisName(name) {
  return normalisiereGemeinde(name)
    .replace(/\s*\(.*?\)\s*/g, ' ')
    .replace(/\s+(am|an der|in der|im|ob der|bei|i\.)\s+\S+$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Kanonischer Landkreisname: bestehende Schreibweise gewinnt, sonst Regel. */
function kanonischerKreis(name, typ) {
  const n = String(name || '').trim();
  if (/^(Landkreis|Kreis|Stadtkreis|Regionalverband|Städteregion|Bezirk)\b/i.test(n)) return n;
  if (/-Kreis$/i.test(n)) return n;
  if (typ === 'Kreis') return `Kreis ${n}`;
  if (typ === 'Landkreis') return `Landkreis ${n}`;
  return n;
}

/** @param {string} datei @param {string} [label] @returns {any} */
function ladeCache(datei, label) {
  if (!fs.existsSync(datei)) {
    throw new Error(`${label || 'Cache'} fehlt: ${path.relative(REPO_ROOT, datei)} — einmalig "node tools/content.mjs plz --fetch" ausfuehren.`);
  }
  if (datei.endsWith('.gz')) return JSON.parse(zlib.gunzipSync(fs.readFileSync(datei)).toString('utf-8'));
  return JSON.parse(fs.readFileSync(datei, 'utf-8'));
}

/** Laedt alle deutschen PLZ+Gemeinden paginiert (258 Seiten, ~20 s). */
async function holeOpenPlz() {
  /** @type {any[]} */
  const eintraege = [];
  let ohneKreis = 0;
  let page = 1;
  for (;;) {
    const url = new URL(OPENPLZ_URL);
    url.searchParams.set('postalCode', '^[0-9]{5}$');
    url.searchParams.set('page', String(page));
    url.searchParams.set('pageSize', '50');
    const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'DIN-BriefNEO/4.2 (Datenbuild)' } });
    if (!r.ok) throw new Error(`OpenPLZ HTTP ${r.status} auf Seite ${page}`);
    const js = await r.json();
    if (!js.length) break;
    for (const x of js) {
      /* Nicht jede Zeile traegt Kreis/Bundesland (z. B. reine Postfach-PLZ). */
      const d = x.district || {};
      const f = x.federalState || {};
      if (!d.key) ohneKreis++;
      eintraege.push({
        plz: x.postalCode,
        name: x.name,
        ags: x.municipality?.key || '',
        kreis: d.name || '',
        kreisTyp: d.type || '',
        kreisKey: d.key || '',
        land: f.name || '',
      });
    }
    page++;
  }
  eintraege.sort((a, b) => a.plz.localeCompare(b.plz, 'de') || a.name.localeCompare(b.name, 'de'));
  console.log(`      OpenPLZ: ${eintraege.length} Gemeinden in ${page - 1} Seiten geladen (${ohneKreis} ohne Kreis).`);
  return eintraege;
}

/**
 * Liest einen geo:wktLiteral ("Point(lon lat)") zu [lat, lon] auf drei
 * Nachkommastellen. Drei Stellen sind ~100 m — genug fuer einen Naehe-Anker
 * und grob genug, dass daraus kein Wohnort wird.
 * @param {unknown} wkt
 * @returns {number[] | null}
 */
function parseWkt(wkt) {
  const m = /^Point\(\s*(-?[\d.]+)\s+(-?[\d.]+)\s*\)$/.exec(String(wkt ?? '').trim());
  if (!m) return null;
  const lon = Number(m[1]);
  const lat = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return [Math.round(lat * 1000) / 1000, Math.round(lon * 1000) / 1000];
}

/**
 * Laedt Kreis -> Verwaltungssitz (P440 -> P36) und die zugehoerige Koordinate.
 * P625 am Sitz ist die Kreisstadt; fehlt sie, gilt der Kreis-Punkt. Beides
 * CC0, kein zweiter Anbieter.
 */
async function holeWikidata() {
  /* Zwei Abfragen statt einer (gemessen 2026-12-14): der Label-Service
     zusammen mit den beiden Koordinaten-OPTIONALs laeuft in den 60-s-Timeout
     des Endpunkts (HTTP 500, TimeoutException). Getrennt sind beide klein
     (~300 KB) und schnell. Der Merge passiert hier, nicht im Endpunkt. */
  const labelQuery = `SELECT ?key ?item ?itemLabel ?sitzLabel WHERE {
  ?item wdt:P440 ?key . OPTIONAL { ?item wdt:P36 ?sitz }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de,en". } }`;
  const coordQuery = `SELECT ?key ?coord ?sitzCoord WHERE {
  ?item wdt:P440 ?key .
  OPTIONAL { ?item wdt:P625 ?coord }
  OPTIONAL { ?item wdt:P36 ?sitz . OPTIONAL { ?sitz wdt:P625 ?sitzCoord } } }`;

  /** @param {string} query @returns {Promise<any[]>} */
  const hole = async (query) => {
    const r = await fetch(`${WIKIDATA_URL}?format=json&query=${encodeURIComponent(query)}`, {
      headers: { Accept: 'application/sparql-results+json', 'User-Agent': 'DIN-BriefNEO/4.2 (Datenbuild)' },
    });
    if (!r.ok) throw new Error(`Wikidata HTTP ${r.status}`);
    return (await r.json()).results.bindings;
  };

  const labels = await hole(labelQuery);
  const coords = await hole(coordQuery);

  /** @type {Record<string, { sitz: string[], kreis: string, coord: number[] | null }>} */
  const roh = {};
  for (const b of labels) {
    const key = b.key.value;
    if (!roh[key]) roh[key] = { sitz: [], kreis: b.itemLabel?.value || '', coord: null };
    const sitz = b.sitzLabel?.value || '';
    if (sitz && !roh[key].sitz.includes(sitz)) roh[key].sitz.push(sitz);
  }
  for (const b of coords) {
    const key = b.key.value;
    if (!roh[key]) continue;
    /* Sitz-Koordinate gewinnt gegen den Kreis-Punkt: sie ist die Kreisstadt. */
    if (!roh[key].coord) roh[key].coord = parseWkt(b.sitzCoord?.value) || parseWkt(b.coord?.value);
  }

  /* Deterministisch: Schluessel und Sitzlisten sortiert, damit ein erneuter
     Abruf mit anderer Zeilenreihenfolge keine Scheinaenderung erzeugt. */
  /** @type {Record<string, { sitz: string[], kreis: string, coord: number[] | null }>} */
  const kreise = {};
  for (const key of Object.keys(roh).sort()) {
    kreise[key] = { sitz: roh[key].sitz.toSorted(), kreis: roh[key].kreis, coord: roh[key].coord };
  }
  const mitCoord = Object.values(kreise).filter((k) => k.coord).length;
  console.log(`      Wikidata: ${labels.length}+${coords.length} Zeilen, ${Object.keys(kreise).length} Kreisschluessel, ${mitCoord} mit Koordinate.`);
  return kreise;
}

/**
 * Schreibt beide Roh-Caches erst, wenn BEIDE Abrufe vollstaendig sind.
 * Ein Netzfehler auf Seite 117 oder bei Wikidata laesst den alten Cache
 * unangetastet - nie ein leerer oder halber Stand (Vorgabe 2026-12-10).
 * @param {any[]} openplz
 * @param {Record<string, any>} wikidata
 */
/** @param {string} datei @param {unknown} nutzdaten @returns {boolean} */
function cacheIstAktuell(datei, nutzdaten) {
  if (!fs.existsSync(datei)) return false;
  try {
    const alt = ladeCache(datei, 'Cache');
    return JSON.stringify(alt.eintraege ?? alt.kreise) === JSON.stringify(nutzdaten);
  } catch {
    return false;
  }
}

function schreibeCaches(openplz, wikidata) {
  const openGleich = cacheIstAktuell(OPENPLZ_CACHE, openplz);
  const wikiGleich = cacheIstAktuell(WIKIDATA_CACHE, wikidata);
  if (openGleich && wikiGleich) {
    console.log('      Caches unveraendert (keine neuen Daten) - nichts geschrieben.');
    return;
  }
  if (!openGleich) fs.mkdirSync(path.dirname(OPENPLZ_CACHE), { recursive: true });
  if (!openGleich) {
    fs.writeFileSync(OPENPLZ_CACHE, zlib.gzipSync(JSON.stringify({
      quelle: OPENPLZ_URL,
      lizenz: 'ODbL (Gemeindeschluessel: Destatis GV100)',
      erzeugt: new Date().toISOString(),
      eintraege: openplz,
    }), { level: 9 }));
  }
  if (!wikiGleich) {
    fs.writeFileSync(WIKIDATA_CACHE, JSON.stringify({
      quelle: 'https://query.wikidata.org/sparql (P440 = Kreisschluessel, P36 = Verwaltungssitz, P625 = Koordinate)',
      lizenz: 'CC0',
      erzeugt: new Date().toISOString(),
      kreise: wikidata,
    }, null, 1));
  }
  console.log(`      Caches geschrieben: ${openplz.length} Gemeinden, ${Object.keys(wikidata).length} Kreisschluessel.`);
}

/* Reine Behoerden-/Firmennamen im ort-Feld (Legacy-Zeilen ohne amtliche
   Gemeinde). Nur diese Muster werden bereinigt - Ortsnamen wie "Kassel"
   bleiben unangetastet. */
const INSTITUTION = /(GmbH|mbH|\bAG\b|\bKG\b|\be\.\s?V\.|Klinikum|Bibliothek|Universität|Hochschule|Jobcenter|Landratsamt|Stadtverwaltung|Versicherung|Sparkasse|Verlag|BKK|IKK|AOK|Feldpost|Bundesamt|Bundesanstalt|Ministerium|Stiftung|Institut|Kundenservice|Zentrale|Anstalt|Verkehrsbetriebe|Wasserbetriebe|Bundeswehrverband|Post AG|Telekom|Rundfunk|Leitstelle|Bastel-Service|Gesellschaft)/;

/**
 * Zieht einen echten Ortsnamen aus einem Behoerdentitel
 * ("Feldpostleitstelle Mechernich" -> "Mechernich"), aber nur wenn das Wort
 * eine amtliche Gemeinde desselben Kreises ist. Sonst ''.
 * @param {string} name
 * @param {string[]} gemeinden Namen im Kreis
 * @returns {string}
 */
/** Name einer kreisfreien Stadt aus ihrem Kreis-Namen ("Berlin, Stadt"). */
function kreisfreieStadt(kreis) {
  const k = String(kreis || '').trim();
  const m = /^(?:Kreisfreie Stadt|Stadtkreis|Landeshauptstadt|Hansestadt|Freie und Hansestadt)\s+(.+)$/i.exec(k)
    || /^(.+?),\s*(?:Stadt|kreisfreie Stadt|Freie und Hansestadt)$/i.exec(k);
  return m ? m[1].trim() : '';
}

function ortAusName(name, gemeinden) {
  const tokens = String(name).toLowerCase().split(/[^a-zäöüß]+/i).filter((t) => t.length >= 4);
  for (let i = tokens.length - 1; i >= 0; i--) {
    const treffer = gemeinden.find((g) => {
      const n = normalisiereGemeinde(g).toLowerCase();
      return n === tokens[i] || basisName(g) === tokens[i];
    });
    if (treffer) return normalisiereGemeinde(treffer);
  }
  return '';
}

export async function buildPlzData(argv = process.argv.slice(2)) {
  console.log('===========================================================');
  console.log('DIN-BriefNEO: Kanonischer Columnar-PLZ & State Pipeline');
  console.log('===========================================================');

  const sollLaden = argv.includes('--fetch') || argv.includes('--download');
  /** @type {any[]} */
  let openplzRoh;
  /** @type {Record<string, any>} */
  let wikidata;
  if (sollLaden) {
    /* Beide Abrufe zuerst, dann gemeinsam schreiben: ein Fehler mittendrin
       hinterlaesst keinen halben Cache. */
    openplzRoh = await holeOpenPlz();
    wikidata = await holeWikidata();
    if (openplzRoh.length < 7000) {
      throw new Error(`OpenPLZ lieferte nur ${openplzRoh.length} Gemeinden (erwartet > 7000) - Cache bleibt unveraendert.`);
    }
    if (Object.keys(wikidata).length < 300) {
      throw new Error(`Wikidata lieferte nur ${Object.keys(wikidata).length} Kreisschluessel (erwartet > 300) - Cache bleibt unveraendert.`);
    }
    /* B106: Wikidata liefert auch Kreise, die es nach Gebietsreformen nicht
       mehr gibt (gemessen 2026-12-14: 730 Schluessel, 400 im Bestand). Nur die
       Kreise behalten, die OpenPLZ aktuell fuehrt - sonst waechst der tote
       Bestand bei jedem Quartalslauf wieder nach. */
    const aktuelleKreise = new Set(openplzRoh.map((e) => e.kreisKey).filter(Boolean));
    const ohneBezug = Object.keys(wikidata).filter((k) => !aktuelleKreise.has(k));
    if (ohneBezug.length) {
      wikidata = Object.fromEntries(Object.entries(wikidata).filter(([k]) => aktuelleKreise.has(k)));
      console.log(`      Wikidata: ${ohneBezug.length} Kreisschluessel ohne aktuellen Bezug verworfen.`);
    }
    schreibeCaches(openplzRoh, wikidata);
  } else {
    openplzRoh = ladeCache(OPENPLZ_CACHE, 'OpenPLZ-Cache').eintraege;
    wikidata = ladeCache(WIKIDATA_CACHE, 'Wikidata-Cache').kreise;
  }

  /* ---------------------------------------------------------- Altbestand */
  /** @type {Map<string, { ort: string, district: string | null, state: string, kreis: string | null, kreisKey: string | null }>} */
  const alt = new Map();
  const legacyQuelle = fs.existsSync(LEGACY_PATH) ? LEGACY_PATH : ORTE_PATH;
  if (fs.existsSync(legacyQuelle)) {
    const prev = ladeCache(legacyQuelle, 'Altbestand');
    for (let i = 0; i < prev.plz.length; i++) {
      /* Zeilen ohne Bundesland stammen aus einem Lauf, der reine
         Grosskunden-Plz aufgenommen hat; sie gehoeren nicht zum Bestand. */
      if (!prev.ort[i] || !prev.state[i]) continue;
      alt.set(prev.plz[i], {
        ort: prev.ort[i],
        district: (prev.district && prev.district[i]) || null,
        state: prev.state[i],
        kreis: (prev.kreis && prev.kreis[i]) || null,
        kreisKey: (prev.kreisKey && prev.kreisKey[i]) || null,
      });
    }
    console.log(`[1/6] Altbestand: ${alt.size} PLZ aus ${path.relative(REPO_ROOT, legacyQuelle)} (Ortsteile + Legacy-Faelle).`);
  }

  /** @type {Map<string, string>} */
  const grosskundenStadt = new Map();
  if (fs.existsSync(GROSSKUNDEN_TARGET)) {
    const gk = ladeCache(GROSSKUNDEN_TARGET, 'grosskunden.json.gz');
    if (Array.isArray(gk.plz)) gk.plz.forEach((p, i) => grosskundenStadt.set(p, gk.city[i]));
  }

  /* ------------------------------------------- OpenPLZ PLZ -> Gemeinden */
  /** @type {Map<string, any[]>} */
  const jePlz = new Map();
  for (const e of openplzRoh) {
    if (!jePlz.has(e.plz)) jePlz.set(e.plz, []);
    jePlz.get(e.plz).push(e);
  }
  console.log(`[2/6] OpenPLZ: ${jePlz.size} PLZ, ${openplzRoh.length} Gemeinden, davon ${[...jePlz.values()].filter((v) => v.length > 1).length} PLZ mit mehreren Gemeinden.`);

  /* --------------------------------------------- Kanonische Kreisnamen */
  /** @type {Map<string, Map<string, number>>} */
  const kreisNamen = new Map();
  for (const [, e] of alt) {
    if (!e.kreisKey || !e.kreis) continue;
    if (!kreisNamen.has(e.kreisKey)) kreisNamen.set(e.kreisKey, new Map());
    const m = kreisNamen.get(e.kreisKey);
    m.set(e.kreis, (m.get(e.kreis) || 0) + 1);
  }
  /** @param {string} key @param {string} name @param {string} typ */
  const kreisName = (key, name, typ) => {
    const bekannt = kreisNamen.get(key);
    if (bekannt && bekannt.size) return [...bekannt.entries()].sort((a, b) => b[1] - a[1])[0][0];
    return kanonischerKreis(name, typ);
  };

  /* ------------------------------------------------------- Durchgang 1 */
  /** @type {Map<string, { plz: string, ort: string, district: string | null, state: string, kreis: string | null, kreisKey: string | null, ags: string[] }>} */
  const zeilen = new Map();
  /** @type {Map<string, { name: string, kreisKey: string }>} */
  const gemeindeMeta = new Map();
  /** @type {Map<string, number>} */
  const plzJeAgs = new Map();
  /** @type {Map<string, string>} AGS -> bestehender Ortsname (kurz, gewohnt). */
  const legacyName = new Map();

  /* Nur bestehende PLZ + OpenPLZ. Rein neue Grosskunden-Plz (490) waeren eine
     eigene Entscheidung: sie tragen keinen Kreis/Bundesland und wuerden die
     Liste mit Postfach-Zeilen fuellen (2026-12-10). */
  const allePlz = new Set([...jePlz.keys(), ...alt.keys()]);
  const sortiert = [...allePlz].sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));

  let neuOhneAlt = 0, nurAlt = 0, nurGrosskunde = 0, umbenannt = 0;
  /** @type {Set<string>} Legacy-Zeilen ohne echten Ortsnamen (bewusst entfernt). */
  const verworfen = new Set();

  /* Gemeinden je Kreis: Grundlage fuer die Ableitung "Feldpostleitstelle
     Mechernich -> Mechernich" und fuer kreisfreie Staedte (eine Gemeinde). */
  /** @type {Map<string, Set<string>>} */
  const gemeindenJeKreis = new Map();
  for (const e of openplzRoh) {
    if (!e.kreisKey || !e.name) continue;
    if (!gemeindenJeKreis.has(e.kreisKey)) gemeindenJeKreis.set(e.kreisKey, new Set());
    gemeindenJeKreis.get(e.kreisKey).add(e.name);
  }

  /* Amtlicher Name vs. gewohnte Kurzform: "Bonndorf im Schwarzwald" traegt
     den Bestandsnamen "Bonndorf" (Praefix-Treffer), "(Landkreis X)" den
     Basisnamen. */
  /** @param {any[]} liste @param {string} name @returns {any | undefined} */
  const findeGemeinde = (liste, name) => {
    const n = normalisiereGemeinde(name).toLowerCase();
    return liste.find((g) => normalisiereGemeinde(g.name).toLowerCase() === n)
      || liste.find((g) => normalisiereGemeinde(g.name).toLowerCase().startsWith(n + ' '))
      || liste.find((g) => basisName(g.name) === basisName(name));
  };

  for (const plz of sortiert) {
    const gem = jePlz.get(plz) || [];
    const a = alt.get(plz);
    /** @type {string[]} */
    const agsListe = [];
    let ort = '';
    let kreis = a?.kreis ?? null;
    let kreisKey = a?.kreisKey ?? null;
    let land = a?.state || '';

    if (gem.length) {
      /* Primaergemeinde: bestehende Schreibweise gewinnt (minimale Aenderung),
         sonst die erste (alphabetisch sortiert aus dem Cache). */
      const passend = a ? findeGemeinde(gem, a.ort) : null;
      if (passend && a.ort) legacyName.set(passend.ags, a.ort);
      const prim = passend || gem[0];
      /* Bestehende Schreibweise gewinnt ("Bonndorf" statt "Bonndorf im Schwarzwald"). */
      ort = (passend && a?.ort) || normalisiereGemeinde(prim.name);
      kreisKey = prim.kreisKey || kreisKey;
      kreis = kreisName(prim.kreisKey, prim.kreis, prim.kreisTyp) || kreis;
      land = LAND_ZU_CODE[prim.land] || land;
      if (!a) neuOhneAlt++;
      for (const g of gem) {
        /* Gewohnte Kurzform gewinnt ("Bonndorf" statt "Bonndorf im Schwarzwald"). */
        const name = legacyName.get(g.ags) || normalisiereGemeinde(g.name);
        if (!g.ags) continue;
        if (!gemeindeMeta.has(g.ags)) gemeindeMeta.set(g.ags, { name, kreisKey: g.kreisKey });
        agsListe.push(g.ags);
      }
      for (const ags of new Set(agsListe)) plzJeAgs.set(ags, (plzJeAgs.get(ags) || 0) + 1);
      agsListe.sort((x, y) => (x === prim.ags ? -1 : y === prim.ags ? 1 : (gemeindeMeta.get(x)?.name || '').localeCompare(gemeindeMeta.get(y)?.name || '', 'de')));
    } else {
      const gkStadt = (grosskundenStadt.get(plz) || '').trim();
      const bestand = (a?.ort || '').trim();
      /* Grosskunden-city nur uebernehmen, wenn sie selbst ein Ortsname ist -
         dort steht oft derselbe Behoerdenname noch einmal. */
      ort = gkStadt && !INSTITUTION.test(gkStadt) ? gkStadt : bestand;
      if (!a) nurGrosskunde++;
      else nurAlt++;
      if (!ort) continue;
      if (INSTITUTION.test(ort)) {
        const kk = a?.kreisKey || '';
        const liste = [...(gemeindenJeKreis.get(kk) || [])];
        const ausName = ortAusName(ort, liste);
        /* Kreis mit genau einer Gemeinde = kreisfreie Stadt: die ist der Ort. */
        const einzige = !ausName && liste.length === 1 ? normalisiereGemeinde(liste[0]) : '';
        /* Ohne amtliche Gemeindeliste (z. B. Berlin) traegt der Kreisname
           selbst die Stadt ("Berlin, Stadt" -> Berlin). */
        const ausKreis = !liste.length ? kreisfreieStadt(a?.kreis) : '';
        const neu = ausName || einzige || ausKreis;
        if (!neu) { verworfen.add(plz); continue; }
        ort = neu;
        umbenannt++;
      }
    }

    if (!ort) continue;
    zeilen.set(plz, { plz, ort, district: a?.district ?? null, state: land, kreis, kreisKey, ags: agsListe });
  }

  console.log(`[3/6] Zeilen: ${zeilen.size} PLZ (neu ohne Altbestand: ${neuOhneAlt}, nur Altbestand: ${nurAlt}, nur Grosskunde: ${nurGrosskunde}).`);

  /* --------------------------------------- Durchgang 2: isKreisstadt */
  /** @type {Map<string, Array<{ ags: string, name: string }>>} */
  const jeKreis = new Map();
  for (const [ags, meta] of gemeindeMeta) {
    if (!meta.kreisKey) continue;
    if (!jeKreis.has(meta.kreisKey)) jeKreis.set(meta.kreisKey, []);
    jeKreis.get(meta.kreisKey).push({ ags, name: meta.name });
  }

  /** @param {string} key */
  const sitzFuer = (key) => {
    if (SITZ_OVERRIDES[key]) return SITZ_OVERRIDES[key];
    const sitze = wikidata[key]?.sitz || [];
    /* Unbekannte Wikidata-Labels ("Q3951") sind kein Ortsname. */
    return sitze.find((x) => !/^Q\d+$/.test(x)) || '';
  };

  /** @type {Set<string>} */
  const kreisstaedte = new Set();
  const ohneStadt = [];
  const mehrfachStadt = [];
  let kreisfreiOhneSitz = 0;

  for (const [key, liste] of jeKreis) {
    const sitz = sitzFuer(key);
    /** @type {Array<{ ags: string, name: string }>} */
    let kandidaten = [];
    if (sitz) {
      kandidaten = liste.filter((g) => normalisiereGemeinde(g.name).toLowerCase() === normalisiereGemeinde(sitz).toLowerCase());
      if (!kandidaten.length) kandidaten = liste.filter((g) => basisName(g.name) === basisName(sitz));
    } else {
      /* Kein Sitz hinterlegt: kreisfreie Stadt traegt den Kreisschluessel und
         hat die Gemeindekennzahl 000 (05314000 Bonn, 14612000 Dresden). */
      kandidaten = liste.filter((g) => g.ags.endsWith('000') && g.ags.slice(0, 5) === key);
      if (kandidaten.length) kreisfreiOhneSitz++;
    }
    if (!kandidaten.length) { ohneStadt.push(key); continue; }
    if (kandidaten.length > 1) mehrfachStadt.push(`${key}:${kandidaten.length}`);
    /* Tie-Break ohne Heuristik: die Gemeinde mit den meisten PLZ, dann AGS. */
    kandidaten.sort((a, b) => (plzJeAgs.get(b.ags) || 0) - (plzJeAgs.get(a.ags) || 0) || a.ags.localeCompare(b.ags));
    kreisstaedte.add(kandidaten[0].ags);
  }

  console.log(`[4/6] Gemeinden: ${gemeindeMeta.size} · Kreisstaedte: ${kreisstaedte.size} · Kreise ohne Mitglieds-Kreisstadt: ${ohneStadt.length} · kreisfrei erkannt: ${kreisfreiOhneSitz}`);

  /** @type {Record<string, [string, string, number]>} */
  const gemeinden = {};
  for (const [ags, meta] of gemeindeMeta) {
    gemeinden[ags] = [meta.name, meta.kreisKey, kreisstaedte.has(ags) ? 1 : 0];
  }

  /* ---------------------------------------------- Durchgang 3: Asset */
  const columnar = {
    plz: [], ort: [], district: [], state: [], kreis: [], kreisKey: [],
    gemeinden: {},
    plzGemeinden: [],
    quelle: {
      ort: 'OpenPLZ API (Destatis GV100 + OSM, ODbL)',
      ortsteil: 'Altbestand (OSM, legacy)',
      sitz: 'Wikidata P440/P36/P625 (CC0), 2 dokumentierte Overrides',
      stand: new Date().toISOString().slice(0, 10),
    },
  };
  const statesExport = {};


  for (const plz of sortiert) {
    const z = zeilen.get(plz);
    if (!z) continue;
    columnar.plz.push(plz);
    columnar.ort.push(z.ort);
    columnar.district.push(z.district);
    columnar.state.push(z.state);
    columnar.kreis.push(z.kreis);
    columnar.kreisKey.push(z.kreisKey);
    columnar.plzGemeinden.push(z.ags);
    if (z.state) statesExport[plz] = z.state;
  }
  columnar.gemeinden = gemeinden;

  /* ------------------------------------------------- Pruefungen */
  console.log('[5/6] Führe normative Invarianz-Prüfungen durch...');
  const FEHLT = [];
  for (const plz of alt.keys()) if (!zeilen.has(plz) && !verworfen.has(plz)) FEHLT.push(plz);
  if (FEHLT.length) throw new Error(`Normverletzung: ${FEHLT.length} Alt-PLZ verloren (${FEHLT.slice(0, 5).join(', ')})`);
  if (umbenannt || verworfen.size) {
    console.log(`      Ortsnamen bereinigt: ${umbenannt} aus Behoerdentitel abgeleitet, ${verworfen.size} reine Behoerdenzeilen entfernt`);
  }

  const t44 = columnar.plz.indexOf('53844');
  if (!columnar.district[t44]?.includes('Sieglar') || !columnar.district[t44]?.includes('Bergheim')) {
    throw new Error('Normverletzung: Ortsteile von 53844 Troisdorf wurden beschädigt!');
  }
  const erwartet = { '04861': 'SN', '35279': 'HE', '53577': 'RP', '92660': 'BY', '53844': 'NW' };
  for (const [plz, code] of Object.entries(erwartet)) {
    const i = columnar.plz.indexOf(plz);
    if (i >= 0 && columnar.state[i] !== code) throw new Error(`Normverletzung: ${plz} hat ${columnar.state[i]} statt ${code}`);
  }
  const k = (plz) => columnar.kreisKey[columnar.plz.indexOf(plz)];
  if (k('92660') !== k('95514') || k('93333') === k('92660') || k('53840') !== k('53842')) {
    throw new Error('Normverletzung: Kreis-Schluessel verschoben (Neustadt/Troisdorf).');
  }
  if (ohneStadt.length) console.log(`      Hinweis: ${ohneStadt.length} Landkreise haben ihre Kreisstadt ausserhalb (z. B. 09184 Muenchen, 06633 Kassel) — dort bleibt der Vollton aus.`);
  if (mehrfachStadt.length) console.warn(`      WARNUNG: ${mehrfachStadt.length} Kreise mit mehreren Kandidaten: ${mehrfachStadt.slice(0, 5).join(', ')}`);

  const e19 = columnar.plzGemeinden[columnar.plz.indexOf('01945')] || [];
  if (e19.length < 5) throw new Error(`Normverletzung: 01945 hat nur ${e19.length} Gemeinden (erwartet > 5)`);
  console.log(`      ✓ 01945: ${e19.length} Gemeinden · 56581: ${(columnar.plzGemeinden[columnar.plz.indexOf('56581')] || []).length}`);

  /* Kreis-Anker fuer bias=proximity: eine Koordinate je Kreis, aus dem
     Wikidata-Cache (Sitz-P625, sonst Kreis-P625). Die PLZ-Zeilen selbst
     tragen keine Koordinaten — OpenPLZ liefert keine. Additiv, damit alle
     bestehenden Aufrufer unveraendert bleiben. */
  const kreisAnker = {};
  for (const key of new Set(columnar.kreisKey)) {
    const coord = wikidata?.[key]?.coord;
    if (Array.isArray(coord) && coord.length === 2) kreisAnker[key] = coord;
  }
  columnar.kreisAnker = kreisAnker;
  console.log(`      Kreis-Anker: ${Object.keys(kreisAnker).length} Koordinaten.`);

  console.log('[6/6] Komprimiere und speichere Ziel-Assets...');
  const gzBuf = zlib.gzipSync(JSON.stringify(columnar), { level: 9 });
  fs.writeFileSync(ORTE_PATH, gzBuf);
  fs.mkdirSync(path.dirname(STATES_PATH), { recursive: true });
  fs.writeFileSync(STATES_PATH, JSON.stringify(statesExport, null, 2));

  console.log('===========================================================');
  console.log(`✓ ERFOLGREICH: ${columnar.plz.length} Postleitzahlen, ${Object.keys(gemeinden).length} Gemeinden`);
  console.log(`  Ziel:        website/data/orte.json.gz (${(gzBuf.length / 1024).toFixed(1)} KB Gzip)`);
  console.log('===========================================================');
  return 0;
}

// ============================================================================
// 2. GROSSKUNDEN COLUMNAR PIPELINE
// ============================================================================

const GROSSKUNDEN_TARGET = path.join(REPO_ROOT, 'website/data/grosskunden.json.gz');

export function buildGrosskunden() {
  console.log('===========================================================');
  console.log('DIN-BriefNEO: Grosskunden Columnar Build-Pipeline');
  console.log('===========================================================');

  if (!fs.existsSync(GROSSKUNDEN_TARGET)) {
    throw new Error(`Quelldatei nicht gefunden: ${GROSSKUNDEN_TARGET}`);
  }

  const rawGz = fs.readFileSync(GROSSKUNDEN_TARGET);
  const rawJson = JSON.parse(zlib.gunzipSync(rawGz).toString('utf-8'));

  /** @type {Record<string, { name: string, city: string, typ: string, all_names?: string[] }>} */
  const sourceEntries = {};

  if (rawJson.plz && Array.isArray(rawJson.plz)) {
    console.log(`[1/3] Vorhandene Datei ist bereits Columnar (${rawJson.plz.length} Einträge). Re-sortiere...`);
    for (let i = 0; i < rawJson.plz.length; i++) {
      const p = rawJson.plz[i];
      sourceEntries[p] = {
        name: rawJson.name[i] || '',
        city: rawJson.city[i] || '',
        typ: rawJson.typ[i] || 'Firma',
        all_names: rawJson.all_names?.[i] || undefined
      };
    }
  } else {
    console.log(`[1/3] Lese bestehende Key-Value-Map (${Object.keys(rawJson).length} Einträge)...`);
    Object.assign(sourceEntries, rawJson);
  }

  const sortedPlzs = Object.keys(sourceEntries).sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));

  /** @type {{ plz: string[], name: string[], city: string[], typ: string[], all_names: (string[] | null)[] }} */
  const columnar = {
    plz: [],
    name: [],
    city: [],
    typ: [],
    all_names: []
  };

  for (const p of sortedPlzs) {
    const item = sourceEntries[p];
    columnar.plz.push(p);
    columnar.name.push(item.name || '');
    columnar.city.push(item.city || '');
    columnar.typ.push(item.typ || 'Firma');
    columnar.all_names.push(item.all_names && item.all_names.length > 1 ? item.all_names : null);
  }

  console.log(`[2/3] Columnar-Projektion erzeugt: ${columnar.plz.length} Datensätze aufsteigend sortiert.`);
  for (let i = 1; i < columnar.plz.length; i++) {
    if (columnar.plz[i - 1] >= columnar.plz[i]) {
      throw new Error(`Sortierungs-Invarianz verletzt: ${columnar.plz[i - 1]} >= ${columnar.plz[i]}`);
    }
  }

  const jsonBuffer = Buffer.from(JSON.stringify(columnar), 'utf-8');
  const gzBuffer = zlib.gzipSync(jsonBuffer, { level: 9 });

  fs.writeFileSync(GROSSKUNDEN_TARGET, gzBuffer);
  console.log(`[3/3] Erfolgreich geschrieben: ${GROSSKUNDEN_TARGET}`);
  console.log(`      Vorher: ${(rawGz.length / 1024).toFixed(1)} KB -> Nachher: ${(gzBuffer.length / 1024).toFixed(1)} KB`);
  console.log('===========================================================');
  return 0;
}

// ============================================================================
// 3. BACKLOG SYNCHRONISATION & DRIFT CHECK
// ============================================================================

const BACKLOG_DATEI = path.join(REPO_ROOT, 'docs/meta/BACKLOG.md');

export function syncBacklog(argv = process.argv.slice(2)) {
  const CHECK = argv.includes('--check');

  const text = fs.readFileSync(BACKLOG_DATEI, 'utf-8');
  /* "Eingefroren — Feature-Stopp" ist kein offener Punkt: die Eintraege dort
     bleiben absichtlich liegen, bis der Nutzer sie freigibt. Nur was davor
     steht, zaehlt in der Uebersicht. */
  const einfrierStart = text.search(/^## 🧊 Eingefroren/m);
  const offenText = einfrierStart === -1 ? text : text.slice(0, einfrierStart);
  const eintraege = [...offenText.matchAll(/^### (B\d+) · (.+?) · \*\*([SMLN])\*\* · (⭐+)/gm)]
    .map(([, nr, titel, aufwand, roi]) => ({ nr, titel, aufwand, roi }))
    .sort((a, b) => Number(a.nr.slice(1)) - Number(b.nr.slice(1)));

  const tabelle = [
    '## Übersicht',
    '',
    `${eintraege.length} ${eintraege.length === 1 ? 'offener Punkt' : 'offene Punkte'}. Details unterhalb, nach Art gruppiert.`,
    '',
    '| Nr | Aufgabe | Aufwand | Nutzen |',
    '|---|---|:---:|:---:|',
    ...eintraege.map((e) => `| **${e.nr}** | ${e.titel.replace(/\|/g, '\\|')} | ${e.aufwand} | ${e.roi} |`),
  ].join('\n');

  const treffer = text.match(/^## Übersicht\n[\s\S]*?(?=^## )/m);
  if (!treffer) {
    console.error('BACKLOG.md: Abschnitt "## Übersicht" fehlt');
    return 1;
  }

  const ist = treffer[0].trimEnd();
  const soll = tabelle.trimEnd();

  if (ist === soll) {
    console.log(`Backlog-Tabelle aktuell (${eintraege.length} Einträge).`);
    return 0;
  }

  if (CHECK) {
    console.error('Backlog-Tabelle driftet gegen die Einträge. Neu schreiben: node tools/content.mjs backlog');
    return 1;
  }

  fs.writeFileSync(BACKLOG_DATEI, text.replace(treffer[0], `${soll}\n`), 'utf-8');
  console.log(`Backlog-Tabelle neu geschrieben (${eintraege.length} Einträge).`);
  return 0;
}

// ============================================================================
// 4. TEST-DOSSIER GENERATOR & CHECK
// ============================================================================

const TEST_ALL_DATEI = path.join(REPO_ROOT, 'test/all.js');
const DOSSIER_ZIEL = path.join(REPO_ROOT, 'docs/meta/TEST-DOSSIER.md');

export function generateDossier(argv = process.argv.slice(2)) {
  const CHECK = argv.includes('--check');

  const zeilen = fs.readFileSync(TEST_ALL_DATEI, 'utf-8').split('\n');

  /** @type {{ name: string, indent: number }[]} */
  const stapel = [];
  const gruppen = new Map();
  let ohneGruppe = 0;

  const reDescribe = /^(\s*)describe\(\s*(['"`])(.*?)\2/;
  const reIt = /^(\s*)it\(\s*(['"`])(.*?)\2/;
  const reEnde = /^(\s*)\}\);\s*$/;

  for (const zeile of zeilen) {
    const d = zeile.match(reDescribe);
    if (d) {
      stapel.push({ name: d[3], indent: d[1].length });
      continue;
    }
    if (zeile.match(reIt)) {
      if (!stapel.length) { ohneGruppe++; continue; }
      const pfad = stapel.map((s) => s.name).join(' › ');
      gruppen.set(pfad, (gruppen.get(pfad) ?? 0) + 1);
      continue;
    }
    const e = zeile.match(reEnde);
    if (e && stapel.length && stapel[stapel.length - 1].indent === e[1].length) stapel.pop();
  }

  const gesamt = [...gruppen.values()].reduce((a, b) => a + b, 0) + ohneGruppe;
  const liste = [...gruppen.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de'));

  const inhalt = `---
id: "test-dossier"
title: "Test-Dossier: was die ${gesamt} Fälle abdecken"
status: "active"
type: "reference"
created: "2026-11-15"
updated: "2026-11-15"
tags:
- din-briefneo
- meta
- tests
- dossier
doc_links:
- '[[AGENTS]]'
- '[[AUFGABEN-WEGWEISER]]'
code_links:
- 'test/all.js'
depends_on: []
supersedes: []
---

# Test-Dossier

**Erzeugt von \`tools/content.mjs tests\` — nicht von Hand bearbeiten.**
\`node tools/content.mjs tests --check\` bricht ab, wenn dieses Verzeichnis nicht
mehr zu \`test/all.js\` passt.

**Zahl:** ${gesamt} Fälle in ${liste.length} Gruppen${ohneGruppe ? ` plus ${ohneGruppe} ohne Gruppe` : ''}.
Gezählt per Textsuche über \`describe(\`/\`it(\` am Zeilenanfang — auskommentierte
und dynamisch erzeugte Fälle zählen **nicht** mit. Die Einzelfälle stehen im
Lauf (\`node tools/runtime.mjs test\`); hier steht, **wo** sie liegen und **wie
dick** ein Bereich abgedeckt ist.

| Gruppe | Fälle |
|---|---:|
${liste.map(([pfad, n]) => `| ${pfad.replace(/\|/g, '\\|')} | ${n} |`).join('\n')}
`;

  const soll = `${inhalt.replace(/\n{3,}/g, '\n\n').trimEnd()}\n`;
  const ist = fs.existsSync(DOSSIER_ZIEL) ? fs.readFileSync(DOSSIER_ZIEL, 'utf-8') : '';

  if (ist === soll) {
    console.log(`Test-Dossier aktuell (${gesamt} Fälle, ${liste.length} Gruppen).`);
    return 0;
  }
  if (CHECK) {
    console.error('docs/meta/TEST-DOSSIER.md weicht von test/all.js ab.');
    console.error('Neu schreiben: node tools/content.mjs tests');
    return 1;
  }
  fs.writeFileSync(DOSSIER_ZIEL, soll, 'utf-8');
  console.log(`TEST-DOSSIER.md neu erzeugt (${gesamt} Fälle, ${liste.length} Gruppen, ${soll.split('\n').length} Zeilen).`);
  return 0;
}

// ============================================================================
// 5. CHROME PLATFORM STATUS & MDN BCD UPSTREAM GROUND-TRUTH
// ============================================================================

async function fetchChromeStatus(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
  const text = await res.text();
  const cleanJson = text.replace(/^\)\]\}'\r?\n/, '');
  return JSON.parse(cleanJson);
}

async function queryByMilestone(ms) {
  console.log(`\n🔍 Abfrage Chrome Platform Status für Milestone ${ms}...`);
  const url = `https://chromestatus.com/api/v0/features?milestone=${encodeURIComponent(ms)}`;
  const data = await fetchChromeStatus(url);

  console.log(`📦 Gesamt: ${data.total_count || 0} Features in Chrome ${ms}\n`);
  const byType = data.features_by_type || {};

  for (const [groupName, features] of Object.entries(byType)) {
    if (!features || features.length === 0) continue;
    console.log(`\n=== ${groupName.toUpperCase()} (${features.length}) ===`);
    for (const f of features) {
      console.log(`  • ${f.name} [ID: ${f.id}]`);
      if (f.summary) {
        const shortSummary = f.summary.replace(/[\r\n]+/g, ' ').substring(0, 100);
        console.log(`    ↳ ${shortSummary}...`);
      }
    }
  }
}

async function queryByFeature(term) {
  console.log(`\n🔍 Suche Upstream-Status für Feature: "${term}"...`);
  const url = `https://chromestatus.com/api/v0/features?q=${encodeURIComponent(term)}`;
  const data = await fetchChromeStatus(url);

  const features = data.features || [];
  if (features.length === 0) {
    console.log(`\n⚠️  Kein Feature zu "${term}" in Chrome Platform Status gefunden.`);
    console.log(`   ↳ Hinweis: Wenn ein CSS/JS-Feature hier nicht existiert (z. B. "string-set"),`);
    console.log(`     wurde es von Chromium weder implementiert noch vorgeschlagen.\n`);
    return;
  }

  console.log(`\n✓ ${features.length} Treffer auf chromestatus.com gefunden:\n`);

  features.slice(0, 10).forEach((f, idx) => {
    const desktopMs = f.browsers?.chrome?.desktop || f.browsers?.chrome?.status?.milestone_str || 'Unbekannt';
    const statusText = f.browsers?.chrome?.status?.text || (typeof desktopMs === 'number' ? `Enabled (M${desktopMs})` : desktopMs);
    const category = f.category || 'Web Platform';

    console.log(`${idx + 1}. ${f.name}`);
    console.log(`   Status:    ${statusText} (Chrome Desktop: ${desktopMs})`);
    console.log(`   Kategorie: ${category}`);
    if (f.summary) {
      const summaryClean = f.summary.replace(/[\r\n]+/g, ' ').substring(0, 140);
      console.log(`   Info:      ${summaryClean}...`);
    }
    console.log(`   Link:      https://chromestatus.com/feature/${f.id}\n`);
  });
}

export async function queryFeature(args = process.argv.slice(2)) {
  if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
    console.log(`
Nutzung:
  node tools/content.mjs feature <feature-name>
  node tools/content.mjs feature --milestone <version>

Beispiele:
  node tools/content.mjs feature popover
  node tools/content.mjs feature "anchor positioning"
  node tools/content.mjs feature string-set
  node tools/content.mjs feature --milestone 150
`);
    return 0;
  }

  const milestoneIndex = args.indexOf('--milestone');
  const milestone = milestoneIndex !== -1 ? args[milestoneIndex + 1] : null;
  const query = milestone ? null : args.join(' ').trim();

  try {
    if (milestone) await queryByMilestone(milestone);
    else if (query) await queryByFeature(query);
  } catch (err) {
    console.error(`❌ Fehler beim Abfragen von chromestatus.com: ${err.message}`);
    return 1;
  }
  return 0;
}

// ============================================================================
// 6. ADR DRIFT GUARD
// ============================================================================

export function parseCodeLinks(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const content = fs.readFileSync(filePath, 'utf8');
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return [];
  const fm = match[1];
  const lines = fm.split(/\r?\n/);
  let inCodeLinks = false;
  const links = [];
  for (const line of lines) {
    if (/^code_links:\s*$/.test(line)) {
      inCodeLinks = true;
      continue;
    }
    if (inCodeLinks) {
      if (/^\s+-\s+['"]?([^'"]+)['"]?/.test(line)) {
        const m = line.match(/^\s+-\s+['"]?([^'"]+)['"]?/);
        if (m) links.push(m[1].trim());
      } else if (/^[a-zA-Z_]/.test(line)) {
        inCodeLinks = false;
      }
    }
  }
  return links;
}

export function runAdrCheck() {
  const cssAdrPath = path.join(REPO_ROOT, 'docs/css/ADR-CSS.md');
  const jsAdrPath = path.join(REPO_ROOT, 'docs/js/ADR-JS.md');

  // Regel 1: 1:1-Bijektion code_links ↔ Dateisystem
  const cssCodeLinks = parseCodeLinks(cssAdrPath);
  const jsCodeLinks = parseCodeLinks(jsAdrPath);

  const physicalCssDir = path.join(REPO_ROOT, 'website/css');
  const physicalCss = fs.existsSync(physicalCssDir)
    ? fs.readdirSync(physicalCssDir).filter(f => f.endsWith('.css')).map(f => 'website/css/' + f).sort()
    : [];

  const physicalJsDir = path.join(REPO_ROOT, 'website/js');
  const physicalJs = fs.existsSync(physicalJsDir)
    ? fs.readdirSync(physicalJsDir).filter(f => f.endsWith('.js') && !f.endsWith('.d.ts')).map(f => 'website/js/' + f).sort()
    : [];

  const orphanCodeLinks = [];
  for (const link of [...cssCodeLinks, ...jsCodeLinks]) {
    if (!fs.existsSync(path.join(REPO_ROOT, link))) {
      orphanCodeLinks.push(link);
    }
  }

  const missingCss = physicalCss.filter(f => !cssCodeLinks.includes(f));
  const missingJs = physicalJs.filter(f => !jsCodeLinks.includes(f));

  const regel1Ok = orphanCodeLinks.length === 0 && missingCss.length === 0 && missingJs.length === 0;

  // Regel 2: Annotation-Guard
  const missingAnnotation = [];
  for (const jsFile of physicalJs) {
    const absPath = path.join(REPO_ROOT, jsFile);
    const lines = fs.readFileSync(absPath, 'utf8').split(/\r?\n/).slice(0, 5);
    const hasAdr = lines.some(line => /@adr\s+\[\[.+?\]\]/.test(line));
    if (!hasAdr) {
      missingAnnotation.push(jsFile);
    }
  }
  const regel2Ok = missingAnnotation.length === 0;

  // Regel 3: Registry-Zähler
  const cssContent = fs.existsSync(cssAdrPath) ? fs.readFileSync(cssAdrPath, 'utf8') : '';
  const jsContent = fs.existsSync(jsAdrPath) ? fs.readFileSync(jsAdrPath, 'utf8') : '';

  const cssMatch = cssContent.match(/exakt\s*[*_]*\s*(\d+)\s*[*_]*\s*aktive/i);
  const jsMatch = jsContent.match(/Die\s*[*_]*\s*(\d+)\s*[*_]*\s*Module/i);

  const cssCounter = cssMatch ? parseInt(cssMatch[1], 10) : null;
  const jsCounter = jsMatch ? parseInt(jsMatch[1], 10) : null;

  const regel3CssOk = cssCounter === cssCodeLinks.length;
  const regel3JsOk = jsCounter === jsCodeLinks.length;
  const regel3Ok = regel3CssOk && regel3JsOk;

  // Regel 4: Verwaiste Assets
  const adrFiles = [];
  function collectAdrs(dir) {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory() && ent.name !== 'archive') collectAdrs(full);
      else if (ent.isFile() && ent.name.startsWith('ADR-') && ent.name.endsWith('.md')) adrFiles.push(full);
    }
  }
  collectAdrs(path.join(REPO_ROOT, 'docs'));
  adrFiles.sort();
  const fileRefRegex = /(?:`|"|\x27|\b)([a-zA-Z0-9_\-\.\/]+\.(?:css|js|json\.gz|svg))(?:`|"|\x27|\b)/g;

  const findings = [];

  for (const adrPath of adrFiles) {
    const file = path.basename(adrPath);
    const content = fs.readFileSync(adrPath, 'utf8');
    const lines = content.split(/\r?\n/);
    let inFence = false;
    let inAntipattern = false;

    lines.forEach((line, idx) => {
      if (line.trim().startsWith('```')) {
        inFence = !inFence;
        return;
      }
      if (inFence) return;

      if (line.includes('Antipattern') || file === 'ADR-ANTIPATTERN.md') {
        inAntipattern = true;
      }
      if (inAntipattern && line.startsWith('## ') && !line.includes('Antipattern')) {
        inAntipattern = false;
      }
      if (inAntipattern) return;

      const lower = line.toLowerCase();
      if (
        lower.includes('bündelt') ||
        lower.includes('vormalig') ||
        lower.includes('ehemals') ||
        lower.includes('gelöscht') ||
        lower.includes('entfernt') ||
        lower.includes('entfallen') ||
        lower.includes('berichtigt') ||
        lower.includes('optionales release-artefakt') ||
        lower.includes('z.b.') ||
        lower.includes('eliminated') ||
        lower.includes('hard ban')
      ) {
        return;
      }

      if (line.includes('Moment.js')) return;
      if (file === 'ADR-HTML.md' && (line.includes('link rel="stylesheet"') || line.includes('script type="module"'))) return;
      if (file === 'ADR-EVENT-DRIVEN-ARCHITECTURE.md' && (line.includes('44-address-domain.js') || line.includes('51-persistence.js'))) return;

      let match;
      while ((match = fileRefRegex.exec(line)) !== null) {
        const ref = match[1];
        if (ref.startsWith('http') || ref.startsWith('@') || ref.startsWith('api.') || ref.includes('node_modules')) continue;

        let exists = false;
        const checkPath = path.resolve(REPO_ROOT, ref);
        if (fs.existsSync(checkPath)) exists = true;
        if (!exists && !ref.includes('/')) {
          const candidates = [
            path.join(REPO_ROOT, 'website/js', ref),
            path.join(REPO_ROOT, 'website/css', ref),
            path.join(REPO_ROOT, 'website/data', ref),
            path.join(REPO_ROOT, 'website/assets', ref),
            path.join(REPO_ROOT, 'tools', ref)
          ];
          for (const c of candidates) {
            if (fs.existsSync(c)) { exists = true; break; }
          }
        }

        if (!exists) {
          findings.push({ file, line: idx + 1, reference: ref });
        }
      }
    });
  }

  findings.sort((a, b) => {
    if (a.file === 'ADR-TOAST-SYSTEM.md' && b.file !== 'ADR-TOAST-SYSTEM.md') return -1;
    if (b.file === 'ADR-TOAST-SYSTEM.md' && a.file !== 'ADR-TOAST-SYSTEM.md') return 1;
    if (a.file !== b.file) return a.file.localeCompare(b.file);
    return a.line - b.line;
  });

  const exitCode = (regel1Ok && regel2Ok && regel3Ok) ? 0 : 1;

  return {
    regel1: {
      status: regel1Ok ? 'ok' : 'error',
      css: { expected: physicalCss.length, actual: cssCodeLinks.length, missing: missingCss },
      js: { expected: physicalJs.length, actual: jsCodeLinks.length, missing: missingJs },
      orphan_code_links: orphanCodeLinks
    },
    regel2: {
      status: regel2Ok ? 'ok' : 'error',
      files_checked: physicalJs.length,
      missing_annotation: missingAnnotation
    },
    regel3: {
      status: regel3Ok ? 'ok' : 'error',
      adr_css: { counter: cssCounter, code_links: cssCodeLinks.length },
      adr_js: { counter: jsCounter, code_links: jsCodeLinks.length }
    },
    regel4: {
      status: findings.length > 0 ? 'warning' : 'ok',
      findings
    },
    exit_code: exitCode
  };
}

function printAdrHuman(res) {
  console.log('adr-check — Ergebnis\n');

  const totalRegistered = res.regel1.css.actual + res.regel1.js.actual;
  const totalExpected = res.regel1.css.expected + res.regel1.js.expected;
  if (res.regel1.status === 'ok') {
    console.log(`Regel 1 (Bijektion): ✅ ${totalRegistered}/${totalExpected} Dateien registriert`);
  } else {
    console.log(`Regel 1 (Bijektion): ❌ Fehler (${totalRegistered}/${totalExpected} registriert)`);
    if (res.regel1.orphan_code_links.length > 0) {
      console.log(`  - Nicht-existente code_links: ${res.regel1.orphan_code_links.join(', ')}`);
    }
    if (res.regel1.css.missing.length > 0) {
      console.log(`  - Fehlend in ADR-CSS.md: ${res.regel1.css.missing.join(', ')}`);
    }
    if (res.regel1.js.missing.length > 0) {
      console.log(`  - Fehlend in ADR-JS.md: ${res.regel1.js.missing.join(', ')}`);
    }
  }

  if (res.regel2.status === 'ok') {
    console.log(`Regel 2 (Annotation): ✅ ${res.regel2.files_checked}/${res.regel2.files_checked} Dateien haben @adr-Tag`);
  } else {
    console.log(`Regel 2 (Annotation): ❌ Fehlende Tags in ${res.regel2.missing_annotation.join(', ')}`);
  }

  if (res.regel3.status === 'ok') {
    console.log(`Regel 3 (Registry-Zähler): ✅ ADR-CSS ${res.regel3.adr_css.counter}/${res.regel3.adr_css.code_links}, ADR-JS ${res.regel3.adr_js.counter}/${res.regel3.adr_js.code_links}`);
  } else {
    console.log(`Regel 3 (Registry-Zähler): ❌ Zähler-Abweichung (CSS: ${res.regel3.adr_css.counter} vs ${res.regel3.adr_css.code_links}, JS: ${res.regel3.adr_js.counter} vs ${res.regel3.adr_js.code_links})`);
  }

  if (res.regel4.findings.length === 0) {
    console.log('Regel 4 (Verwaiste Assets): ✅ Keine verwaisten Assets gefunden');
  } else {
    console.log(`Regel 4 (Verwaiste Assets): ⚠ ${res.regel4.findings.length} Funde`);
    for (const f of res.regel4.findings) {
      const extra = f.reference === 'layout.css' ? ' (nicht existent)' : '';
      console.log(`  - ${f.file}:${f.line} → ${f.reference}${extra}`);
    }
  }

  console.log('');
  if (res.exit_code === 0) {
    if (res.regel4.findings.length > 0) {
      console.log('Status: PASS (Regel 1-3 OK, Regel 4 nur Warnungen)');
    } else {
      console.log('Status: PASS (Alle Regeln OK)');
    }
  } else {
    console.log('Status: FAIL (Fehler in Regel 1, 2 oder 3)');
  }
  console.log(`Exit-Code: ${res.exit_code}`);
}

export function checkAdr(argv = process.argv.slice(2)) {
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(`Usage: node tools/content.mjs adr [options]

Präventiver ADR-Drift-Wächter für DIN-BriefNEO.
Prüft die 4 Regeln:
  Regel 1: 1:1-Bijektion code_links ↔ Dateisystem (ADR-CSS, ADR-JS)
  Regel 2: Annotation-Guard (@adr [[...]] in den ersten 5 Zeilen von website/js/*.js)
  Regel 3: Registry-Zähler (Textzähler vs. code_links.length)
  Regel 4: Verwaiste Assets (Referenzen auf gelöschte Dateien in docs/10-architecture/ADR-*.md)

Optionen:
  --json       Maschinenlesbare JSON-Ausgabe
  --help       Hilfe anzeigen`);
    return 0;
  }

  const res = runAdrCheck();

  if (argv.includes('--json')) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    printAdrHuman(res);
  }

  return res.exit_code;
}

// ============================================================================
// 7. WERKZEUG-DOKU (Single Source: website/js/werkzeuge.js)
// ============================================================================

/** @param {string} text */
function reEscape(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Schreibt die 15 Werkzeugnamen und -beschreibungen aus der Registry in den
 * markierten Block von `website/llms.txt`. Kein zweiter Katalog, keine Drift.
 * @param {string[]} [args]
 * @returns {Promise<number>}
 */
async function syncToolDocs(args = []) {
  const check = args.includes('--check');
  const { WERKZEUGE } = await import(pathToFileURL(WERKZEUGE_PATH).href);
  const zeilen = WERKZEUGE.map((/** @type {any} */ werkzeug) =>
    `- \`${werkzeug.name}\` — ${String(werkzeug.description || '').replace(/\s+/g, ' ').trim()}`
  );
  const block = [TOOLS_START, ...zeilen, TOOLS_END].join('\n');
  const alt = fs.readFileSync(LLMS_PATH, 'utf8');
  const muster = new RegExp(`${reEscape(TOOLS_START)}[\\s\\S]*?${reEscape(TOOLS_END)}`);
  if (!muster.test(alt)) {
    console.error('llms.txt: Werkzeug-Marker fehlen (WERKZEUGE:START/END).');
    return 1;
  }
  const neu = alt.replace(muster, block);
  if (check) {
    if (neu !== alt) {
      console.error('llms.txt driftet gegen WERKZEUGE. Neu schreiben: npm run docs:tools');
      return 1;
    }
    console.log(`llms.txt: ${WERKZEUGE.length} Werkzeuge aktuell.`);
    return 0;
  }
  fs.writeFileSync(LLMS_PATH, neu);
  console.log(`llms.txt: ${WERKZEUGE.length} Werkzeuge aus der Registry geschrieben.`);
  return 0;
}

// ============================================================================
// CLI DISPATCHER
// ============================================================================

function printUsage() {
  console.log(`
DIN-BriefNEO Content Module (tools/content.mjs)
==============================================
Kanonischer Daten- und Inhaltsmanager.

Befehle:
  plz          Baut das verlustfreie Columnar-PLZ-Asset (orte.json.gz)
               Optionen: --fetch (kanonisch; --download ist Alias), --neu
  grosskunden  Kompiliert das Großkundenverzeichnis (grosskunden.json.gz)
  backlog      Synchronisiert die BACKLOG.md Übersichtstabelle
               Optionen: --check (prüft auf Drift)
  tests        Erzeugt docs/meta/TEST-DOSSIER.md aus test/all.js
               Optionen: --check (prüft auf Drift)
  tools        Schreibt die Werkzeugliste in website/llms.txt aus WERKZEUGE
               Optionen: --check (prüft auf Drift)
  feature      Fragt chromestatus.com nach Feature-Status ab
               Optionen: <name>, --milestone <version>
  adr          Führt den präventiven ADR-Drift-Check aus
               Optionen: --json, --help

Beispiele:
  node tools/content.mjs plz
  node tools/content.mjs backlog --check
  node tools/content.mjs tests --check
  node tools/content.mjs tools --check
  node tools/content.mjs feature popover
  node tools/content.mjs adr
`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const [cmd, ...args] = process.argv.slice(2);

  if (!cmd || cmd === '--help' || cmd === '-h') {
    printUsage();
    process.exit(0);
  }

  try {
    switch (cmd) {
      case 'plz':
        await buildPlzData(args);
        break;
      case 'grosskunden':
        buildGrosskunden();
        break;
      case 'backlog':
        process.exitCode = syncBacklog(args);
        break;
      case 'tests':
      case 'dossier':
        process.exitCode = generateDossier(args);
        break;
      case 'tools':
        process.exitCode = await syncToolDocs(args);
        break;
      case 'feature':
        process.exitCode = await queryFeature(args);
        break;
      case 'adr':
        process.exitCode = checkAdr(args);
        break;
      default:
        console.error(`Unbekannter Befehl: "${cmd}". Siehe --help.`);
        process.exit(1);
    }
  } catch (err) {
    console.error(`\n❌ FEHLER in content.mjs [${cmd}]:`, err instanceof Error ? err.message : err);
    process.exit(1);
  }
}
