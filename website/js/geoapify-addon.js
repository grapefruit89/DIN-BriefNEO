// @ts-check
// @adr [[ADR-JS]]
// @guide [[geoapify-autocomplete]]

/**
 * @file geoapify-addon.js — optionaler Geoapify-Dienst (Strassen-Autocomplete).
 *
 * Einzige Stelle mit Geoapify-Netzlogik: Key-Heartbeat, Host-Failover,
 * Cache, IP-Bias und die beiden Strassenfelder. `address.js` bleibt der
 * Offline-Kern ohne Netz. Ein Anbieterwechsel (Photon/Nominatim) tauscht nur
 * diese Datei; die Schnittstelle bleibt `initGeoapifyAddon()` und
 * `sucheStrassen(suche, max)`.
 */

import { feld } from './address.js';
import { AddressIntelligence } from './address-data.js';
import { debugLog, Events, eventBus } from './core.js';
import { Field } from './field.js';
import { geoCacheHole, geoCacheSetze, geoCacheZaehle } from './geo-cache.js';
import { load, loadJSON, STORAGE_KEYS, save, saveJSON } from './persistence.js';
import { applyValue } from './state-binding.js';
import { initVorschlagsliste } from './suggestion-list.js';

/* Geoapify laeuft auf zwei erreichbaren Hosts mit identischer API
   (geprueft 2026-11-15: beide antworten auf eine ungueltige Key-Anfrage mit
   demselben 401-Body). Der zweite wird nur benutzt, wenn der erste mit
   5xx oder Netzwerkfehler ausfaellt — bei 4xx ist die Anfrage falsch, dann
   hilft kein anderer Host. */
const GEOAPIFY_HOSTS = ['https://api.geoapify.com', 'https://api-eu.geoapify.com'];

/**
 * Holt JSON mit Host-Failover. Pro Versuch ein eigener Timeout, sonst waere
 * der zweite Versuch schon abgelaufen, wenn der erste ihn verbraucht hat.
 * @param {string} pfad Pfad inkl. Query, beginnend mit "/"
 * @param {AbortController} controller
 * @returns {Promise<{ antwort: Response, host: string }>}
 */
async function holeMitFailover(pfad, controller) {
  let letzterFehler = null;
  for (const host of GEOAPIFY_HOSTS) {
    try {
      const antwort = await fetch(host + pfad, {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
      });
      if (antwort.ok || antwort.status < 500) return { antwort, host };
      letzterFehler = new Error(`HTTP ${antwort.status} von ${host}`);
    } catch (err) {
      if (/** @type {Error} */ (err).name === 'AbortError') throw err;
      letzterFehler = err;
    }
  }
  throw letzterFehler ?? new Error('Kein Geoapify-Host erreichbar');
}

/**
 * Wie lange ein per IP ermittelter Standort gilt. Ein Tag reicht: der Punkt
 * soll die Naehe gewichten, nicht einen Aufenthaltsverlauf aufzeichnen.
 */
export const GEO_BIAS_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Naehe-Anker aus dem eigenen Datenbestand: Absender-Ort -> PLZ -> Kreis.
 * Rein lokal, kein Netz. Gibt null zurueck, sobald irgendetwas fehlt —
 * dann greift die naechste Stufe.
 * @returns {[number, number] | null}
 */
function kreisAnkerAusAbsender() {
  const ortFeld = feld('absender-ort');
  const roh = String(Field.getValue(ortFeld) || '').trim();
  if (!roh) return null;
  const plzTreffer = roh.match(/\b(\d{5})\b/);
  let plz = plzTreffer ? plzTreffer[1] : '';
  if (!plz) {
    /* Ohne PLZ: kanonischen Ortsnamen aufloesen. Die Tippliste liefert
       kanonische Namen, die Kleinform deckt abweichende Schreibweise ab. */
    const kanonisch = AddressIntelligence.ortLowerIndex?.get(roh.toLowerCase()) || roh;
    const plzs = AddressIntelligence.ortIndex?.get(kanonisch);
    if (Array.isArray(plzs) && plzs.length) plz = plzs[0];
  }
  if (!plz) return null;
  const kreisKey = AddressIntelligence.getKreisKey(plz);
  if (!kreisKey) return null;
  const anker = AddressIntelligence.kreisAnker?.get(kreisKey);
  return Array.isArray(anker) && anker.length === 2 ? /** @type {[number, number]} */ (anker) : null;
}

/**
 * Naehe-Punkt fuer die Strassensuche — drei Stufen, keine davon ein neuer
 * Empfaenger:
 *
 *   1. `din_sender_coords` — Koordinaten der **Absender-PLZ**. Sie entstehen
 *      lokal beim Tippen der PLZ und kosten 0 Netzanfragen.
 *      Das ist der genaueste Punkt, den die App ohne Zutun hat.
 *   2. **Kreis-Anker** aus dem eigenen Datenbestand (`kreisAnker` in
 *      orte.json.gz, Wikidata P36/P625, CC0): `#absender-ort` -> PLZ ->
 *      Kreis-Schluessel -> Koordinate. Kreis-Ebene (~3-10 km), 0 Netzanfragen,
 *      kein zusaetzlicher Empfaenger. Greift nur, wenn 1. leer ist.
 *   3. IP-Standort ueber Geoapify (`/v1/ipinfo`), 24 h zwischengespeichert.
 *      Derselbe Empfaenger wie jede Strassensuche, dieselbe Datenkategorie
 *      (die IP sieht Geoapify ohnehin bei jeder Suche) — kein neuer Abfluss.
 *      Gemessen 2026-11-22: Stadt-Ebene, ~5 km genau (Troisdorf -> Siegburg).
 *   4. nichts — dann geht die Suche **ohne** `bias` raus. Das ist bewusst
 *      besser als ein fester Punkt (frueher Bonn): ohne Bias nutzt Geoapify
 *      die Client-IP als Kontext, was fuer den Nutzer naeher liegt als eine
 *      fremde Stadt (gemessen 2026-11-22: ohne bias kamen regionale Treffer).
 *
 * Der Punkt geht als `bias=proximity:` in die Suche und **schraenkt nichts
 * ein**: Geoapify dokumentiert "bias influences ranking without excluding
 * matches" (Address Autocomplete API). Alle Treffer bleiben, die nahen oben.
 *
 * @param {string} [key]
 * @returns {Promise<{ lat: number, lon: number, quelle: 'absender' | 'kreis' | 'ip', ort?: string, ts?: number } | null>}
 */
export async function ermittleGeoBias(key) {
  const absender = /** @type {{ lat?: number, lon?: number } | null} */ (
    loadJSON(STORAGE_KEYS.senderCoords, null)
  );
  if (typeof absender?.lat === 'number' && typeof absender?.lon === 'number') {
    return { lat: absender.lat, lon: absender.lon, quelle: 'absender' };
  }

  /* Kreis-Anker: lokal, kostenlos, ohne Empfaenger. Bewusst VOR dem
     IP-Standort — der ist groeber und der einzige Pfad mit Netzanfrage. */
  const anker = kreisAnkerAusAbsender();
  if (anker) return { lat: anker[0], lon: anker[1], quelle: 'kreis' };

  const zwischen = /** @type {{ lat?: number, lon?: number, ts?: number, ort?: string } | null} */ (
    loadJSON(STORAGE_KEYS.geoBias, null)
  );
  if (
    typeof zwischen?.lat === 'number' &&
    typeof zwischen?.lon === 'number' &&
    Temporal.Now.zonedDateTimeISO('Europe/Berlin').epochMilliseconds - Number(zwischen.ts || 0) < GEO_BIAS_TTL_MS
  ) {
    return /** @type {any} */ ({ ...zwischen, quelle: 'ip' });
  }

  if (!key) return null;

  try {
    const antwort = await fetch(`https://api.geoapify.com/v1/ipinfo?apiKey=${encodeURIComponent(key)}`);
    if (!antwort.ok) return null;
    const daten = await antwort.json();
    const lat = daten?.location?.latitude;
    const lon = daten?.location?.longitude;
    if (typeof lat !== 'number' || typeof lon !== 'number') return null;
    const eintrag = { lat, lon, quelle: 'ip', ort: daten?.city?.name || '', ts: Temporal.Now.zonedDateTimeISO('Europe/Berlin').epochMilliseconds };
    saveJSON(STORAGE_KEYS.geoBias, eintrag);
    return /** @type {any} */ (eintrag);
  } catch {
    /* offline, CSP oder kein Netz: ohne Bias fragen (Geoapify nutzt die IP). */
    return null;
  }
}

/**
 * Query fuer die Strassen-Autovervollstaendigung (Geoapify).
 * `type=street` und ein kleines Limit sind der ganze Geschwindigkeits-
 * unterschied (gemessen 2026-11-22, gleiche Leitung):
 *   limit=20, ohne type .................. 1751 ms
 *   limit=8,  type=street ................  536 ms (2. Lauf 353 ms)
 * `filter=countrycode:de` bleibt noetig: ohne ihn kamen oesterreichische
 * Treffer zu "Hauptstrasse" (gemessen). Mit type=street kostet er kaum.
 * `bias=proximity` ist eine weiche Relevanz-Gewichtung (**proximity bias**):
 * Naegeles Treffer zuerst, ohne fremde Treffer auszuschliessen.
 * @param {string} text
 * @param {string} key
 * @param {{ lon: number, lat: number } | null} [bias]
 * @returns {string}
 */
export function strassenSuchPfad(text, key, bias) {
  const params = new URLSearchParams({
    text,
    apiKey: key,
    lang: 'de',
    limit: '8',
    type: 'street',
    filter: 'countrycode:de',
    format: 'json'
  });
  /* Nur wenn ein Punkt bekannt ist. Sonst lieber ohne Bias: Geoapify nimmt
     dann die Client-IP als Kontext — naeher am Nutzer als jede feste Stadt. */
  if (bias) params.set('bias', `proximity:${bias.lon},${bias.lat}`);
  return `/v1/geocode/autocomplete?${params.toString()}`;
}

/**
 * @typedef {object} AddressEntry
 * @property {string} street
 * @property {string} housenumber
 * @property {string} postcode
 * @property {string} city
 * @property {string} formatted
 * @property {string} [source]
 */

/**
 * Relevanz eines Geoapify-Treffers fuer die eingegebene Suche (0 = bester).
 *
 * Vorher standen die Treffer in Antwort-Reihenfolge (bei lokal zuerst, dann
 * remote) — fuer den Nutzer wirkte das zufaellig. PLZ-Treffer zaehlen vor
 * Stadt vor "irgendwo enthalten".
 * @param {{ street?: string, postcode?: string, city?: string, formatted?: string }} item
 * @param {string} query
 * @returns {number} 0..5
 */
export function adressRelevanz(item, query) {
  const q = String(query || '').trim().toLowerCase();
  const plz = String(item.postcode || '');
  const street = String(item.street || '').toLowerCase();
  const city = String(item.city || '').toLowerCase();
  const alles = String(item.formatted || '').toLowerCase();
  if (!q) return 5;
  if (/^\d+$/.test(q) && plz === q) return 0;
  if (/^\d+$/.test(q) && plz.startsWith(q)) return 1;
  if (street.startsWith(q)) return 2;
  if (city.startsWith(q)) return 3;
  if (alles.includes(q)) return 4;
  return 5;
}

/**
 * Verdrahtet den optionalen Geoapify-Dienst: Key-Heartbeat, Cache,
 * Absender-Koordinaten und Strassen-Autocomplete beider Felder. Ohne
 * Key-Feld im DOM passiert nichts (Offline-Kern laeuft unabhaengig).
 */
export function initGeoapifyAddon() {
  const inputGeoapifyKey = /** @type {HTMLInputElement | null} */ (feld('input-geoapify-key'));
  const statusEl = feld('geoapify-status');
  /* Nur der Key ist Pflicht. Die Anschrift-Suche ist am 2026-11-22 entfallen
     (Nutzer: "wir suchen nicht in einer potentiellen Zwischenablage"); damit
     haengen Key-Status, Strassen- und Ortssuche nicht mehr an einem Feld,
     das es nicht mehr gibt. */
  if (!inputGeoapifyKey) return;

  /**
   * @param {'valid' | 'invalid' | 'pending' | 'error' | ''} status
   * @param {string} [text]
   */
  function setGeoapifyState(status, text = '') {
    if (inputGeoapifyKey) inputGeoapifyKey.dataset.status = status;
    if (statusEl) {
      statusEl.dataset.status = status;
      Field.setValue(statusEl, text);
    }
  }

  /**
   * Dev-Komfort: hat der lokale Server einen Key (`/__geokey`, aus
   * `~/.secrets/geoapify`), wird er wie eine Eingabe gespeichert. Auf einem
   * normalen Webserver antwortet der Pfad mit 404 — dann bleibt alles beim
   * gewohnten Weg (Feld ausfuellen). Kein Fehler, kein Rauschen.
   */
  const holeDevGeokey = async () => {
    if (load(STORAGE_KEYS.geoapifyKey, '')) return;
    try {
      const antwort = await fetch('/__geokey', { cache: 'no-store' });
      if (!antwort.ok) return;
      const key = (await antwort.text()).trim();
      if (!key) return;
      save(STORAGE_KEYS.geoapifyKey, key);
      if (inputGeoapifyKey) inputGeoapifyKey.value = key;
      setGeoapifyState('valid', '✓ Key lokal geladen.');
    } catch {
      /* kein Dev-Server, offline oder CORS: normaler Weg */
    }
  };
  void holeDevGeokey();

  /** @type {any} */
  let keyDebounceTimeout = null;
  // Load initial settings
  const savedKey = load(STORAGE_KEYS.geoapifyKey, '') || '';
  inputGeoapifyKey.value = savedKey;

  if (!savedKey) {
    setGeoapifyState('', '');
  } else {
    setGeoapifyState('valid', '✓ Key aktiv und gespeichert.');
    validateKeyWithHeartbeat(savedKey);
  }

  // Key input handler with Heartbeat Validation
  inputGeoapifyKey.addEventListener('input', () => {
    clearTimeout(keyDebounceTimeout);
    const val = inputGeoapifyKey.value.trim();

    if (!val) {
      save(STORAGE_KEYS.geoapifyKey, '');
      setGeoapifyState('', '');
      return;
    }

    setGeoapifyState('pending', '⏳ Prüfe Key…');
    keyDebounceTimeout = setTimeout(() => {
      validateKeyWithHeartbeat(val);
    }, 500);
  });

  /**
   * @param {string} key
   */
  async function validateKeyWithHeartbeat(key) {
    if (!key) {
      save(STORAGE_KEYS.geoapifyKey, '');
      setGeoapifyState('', '');
      return;
    }

    try {
      const res = await fetch(`https://api.geoapify.com/v1/geocode/autocomplete?text=Bonn&limit=1&apiKey=${encodeURIComponent(key)}`, {
        signal: AbortSignal.timeout(8000),
      });
      // Guard gegen asynchrone Race Conditions: Gilt IMMER (auch initial)
      if (!inputGeoapifyKey || inputGeoapifyKey.value.trim() !== key) return;

      if (res.ok) {
        save(STORAGE_KEYS.geoapifyKey, key);
        setGeoapifyState('valid', '✓ Key aktiv und gespeichert.');
      } else if (res.status === 401 || res.status === 403) {
        save(STORAGE_KEYS.geoapifyKey, '');
        setGeoapifyState('invalid', '✗ Key ungültig (401/403).');
      } else {
        // 429/5xx: Server vorübergehend nicht bereit -> Key behalten
        save(STORAGE_KEYS.geoapifyKey, key);
        setGeoapifyState('error', '⚠️ Server nicht erreichbar – Key beibehalten.');
      }
    } catch {
      if (!inputGeoapifyKey || inputGeoapifyKey.value.trim() !== key) return;
      // Netzwerk/Timeout: Key behalten und valid bleiben (Offline-Resilienz)
      save(STORAGE_KEYS.geoapifyKey, key);
      setGeoapifyState('error', '⚠️ Offline / Netzwerkfehler – Key nicht geprüft.');
    }
  }

  /* Zwei Ebenen: Session-Map (sofort, LRU) und ein Ring im localStorage, der
     auch einen Reload ueberlebt (geo-cache.js, 512 KB). Strasse-Treffer werden
     dafuer auf die Felder gekuerzt, die die Liste braucht: 9,8 KB -> 0,4 KB je
     Suchbegriff (gemessen 2026-11-22), 1 MB fasst damit ~2.900 statt ~104. */
  /** @type {Map<string, AddressEntry[]>} */
  const apiCache = new Map();
  const CACHE_MAX = 100;

  /** @param {string} key @returns {AddressEntry[] | undefined} */
  function mapHole(key) {
    const wert = apiCache.get(key);
    if (wert) {
      apiCache.delete(key);
      apiCache.set(key, wert);
    }
    return wert;
  }

  /** @param {string} key @param {AddressEntry[]} wert */
  function mapSetze(key, wert) {
    if (apiCache.size >= CACHE_MAX) {
      const aeltester = apiCache.keys().next().value;
      if (typeof aeltester === 'string') apiCache.delete(aeltester);
    }
    apiCache.set(key, wert);
  }

  /** @param {string} key @returns {AddressEntry[] | undefined} */
  function cacheHole(key) {
    const ausMap = mapHole(key);
    if (ausMap) return ausMap;
    const roh = /** @type {any} */ (geoCacheHole(key));
    if (!roh || !Array.isArray(roh.d)) return undefined;
    /* Im Ring liegen Strasse-Treffer als Zeilen [street, hausnr, plz, ort, land]
       (9,8 KB -> 0,4 KB), Adressfelder-Treffer unveraendert als Objekte. */
    const wert = /** @type {AddressEntry[]} */ (
      roh.art === 'strasse'
        ? roh.d.map((/** @type {any[]} */ r) => ({
            street: r[0],
            housenumber: r[1],
            postcode: r[2],
            city: r[3],
            country_code: r[4]
          }))
        : roh.d
    );
    mapSetze(key, wert);
    return wert;
  }

  /** @param {string} key @param {AddressEntry[]} wert */
  function cacheSetze(key, wert) {
    mapSetze(key, wert);
    if (key.startsWith('strasse:')) {
      geoCacheSetze(key, {
        art: 'strasse',
        d: wert.map((/** @type {any} */ r) => [
          r.street || '',
          r.housenumber || '',
          r.postcode || '',
          r.city || '',
          r.country_code || ''
        ])
      });
    } else {
      geoCacheSetze(key, { art: 'adresse', d: wert });
    }
  }

  /* Verbindung vorwaermen, sobald der Nutzer das Feld anfasst: der erste
     Tastendruck trifft dann auf eine offene Verbindung statt auf DNS+TLS.
     Bewusst per JS statt als <link rel="preconnect"> in index.html: A38
     verbietet dort jeden externen Verweis. Hier oeffnet es nur einen Socket
     zu einem Origin, den die CSP ohnehin fuer fetch erlaubt. */
  let vorgewaermt = false;
  function waermeVerbindungVor() {
    if (vorgewaermt) return;
    vorgewaermt = true;
    for (const host of GEOAPIFY_HOSTS) {
      const link = document.createElement('link');
      link.rel = 'preconnect';
      link.href = host;
      link.crossOrigin = 'anonymous';
      document.head.append(link);
    }
  }

  // Geoapify für Absender PLZ → speichert Lat/Lon für Proximity Bias
  const absenderPlzOrtEl = feld('absender-ort') || feld('rucksendeangabe');
  if (absenderPlzOrtEl) {
    /** @type {any} */
    let absenderTimeout = null;
    absenderPlzOrtEl.addEventListener('input', () => {
      // Fiktiver Testbrief-Ort: kein Geoapify-Abruf fuer eine Fantasie-PLZ.
      if (absenderPlzOrtEl.hasAttribute('data-autofill-aus')) return;
      if (!navigator.onLine) return;
      clearTimeout(absenderTimeout);
      absenderTimeout = setTimeout(() => {
        const key = load(STORAGE_KEYS.geoapifyKey, '');
        if (!key) return;
        /* Field.getValue, nicht textContent: bei einem <input> ist textContent
           immer leer. Das Feld ist seit 2026-11-12 ein <input> — der Zugriff
           ueber Field ist deshalb Pflicht, nicht Vorsorge (B3-Review, Befund
           B12/S6). */
        const text = Field.getValue(absenderPlzOrtEl).trim();
        const match = text.match(/(\d{5})/);
        if (match) {
          const plz = match[1];
          void (async () => {
            const antwort = await fetch(
              `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(plz)}&type=postcode&filter=countrycode:de&format=json&apiKey=${encodeURIComponent(key)}&limit=1`,
              { signal: AbortSignal.timeout(8000) }
            );
            const daten = await antwort.json();
            const result = daten?.results?.[0];
            if (result?.lat && result?.lon) {
              saveJSON(STORAGE_KEYS.senderCoords, { lat: result.lat, lon: result.lon });
            }
          })().catch((err) => debugLog('[Address]', err));
        }
      }, 500);
    });
  }

  /* Strassen-Vorschlaege (Geoapify) fuer BEIDE Strassenfelder: Absender und
     Empfaenger. Bedienung kommt aus `initVorschlagsliste`; hier stehen nur
     Abruf (mit LRU-Cache) und was beim Klick passiert.
     - gesucht wird nur der getippte Name, unabhaengig von anderen Feldern
     - Relevanz per Naehe (Standard Bonn)
     - ohne API-Key oder ohne Netz: keine Liste (offline-first)
     - laufende Anfrage wird beim naechsten Tastendruck abgebrochen */
  const strassePopover = feld('strasse-vorschlaege');
  if (strassePopover) {
    /** @type {AbortController | null} */
    let strassenController = null;
    /* Schluessel der zuletzt angezeigten Strasse-Treffer. Beim Klick wird er
       gezaehlt (LFU: gewaehlte Begriffe bleiben laenger im Ring). */
    let letzterStrassenSchluessel = '';

    /** @param {any} r Geoapify-Treffer @returns {{ text: string, zusatz: string, wert: any }} */
    const zuVorschlag = (r) => ({
      text: [r.street, r.housenumber].filter(Boolean).join(' '),
      zusatz: `· ${[r.postcode, r.city].filter(Boolean).join(' ')}`,
      wert: r
    });

    /* @review 2026-11-22 EIN Abruf fuer beide Strassenfelder (initStrasse ruft
       diese Funktion zweimal). AbortController bricht die Vorabfrage ab;
       leere Treffer werden als Negative-Cache abgelegt. */
    /** @type {ReturnType<typeof ermittleGeoBias> | null} */
    let geoBiasLauf = null;
    /** @param {string} text */
    const holeStrassen = async (text) => {
      if (text.length < 3 || !navigator.onLine) return [];
      const key = load(STORAGE_KEYS.geoapifyKey, '');
      if (!key) return [];
      const schluessel = `strasse:${text.toLowerCase()}`;
      letzterStrassenSchluessel = schluessel;
      const ausCache = cacheHole(schluessel);
      /* Auch eine LEERE Trefferliste ist ein Ergebnis: sonst fragt jeder
         erneute Tastendruck dieselbe nichtsnutzige Zeichenfolge wieder an
         (Vorgabe 2026-11-22: "alle Ergebnisse speichern"). */
      if (ausCache) return ausCache.map(zuVorschlag);

      strassenController?.abort();
      strassenController = new AbortController();
      try {
        /* Einmal ermitteln, nicht je Tastendruck. Scheitert der IP-Weg,
           wird der Lauf verworfen, damit ein spaeterer Versuch neu darf. */
        geoBiasLauf ??= ermittleGeoBias(key);
        const bias = await geoBiasLauf;
        /* Kein Punkt ermittelbar: Lauf verwerfen (spaeterer Versuch darf neu)
           und die Suche ohne bias stellen — Geoapify nutzt dann die IP. */
        if (!bias) geoBiasLauf = null;
        const { antwort } = await holeMitFailover(
          strassenSuchPfad(text, key, bias),
          strassenController
        );
        if (!antwort.ok) return [];
        const daten = await antwort.json();
        const treffer = (daten?.results || []).filter((/** @type {any} */ r) => r.street);
        if (!treffer.length) {
          cacheSetze(schluessel, []);
          return [];
        }
        cacheSetze(schluessel, /** @type {any} */ (treffer));
        return treffer.map(zuVorschlag);
      } catch (err) {
        /* Abbruch ist kein Fehler: der naechste Tastendruck fragt neu. */
        if (/** @type {Error} */ (err)?.name !== 'AbortError') {
          debugLog('[Address] Strassen-Vorschlaege fehlgeschlagen:', err);
        }
        return [];
      }
    };

    /** @param {string} feldId @param {string} ortId */
    const initStrasse = (feldId, ortId) => {
      const el = feld(feldId);
      if (!el) return;
      /* Erster Tastendruck: Socket vorwaermen (derselbe Weg wie beim
         Adress-Suchfeld, kein externer Verweis im HTML -> A38 bleibt gruen). */
      el.addEventListener('focus', waermeVerbindungVor);
      initVorschlagsliste({
        feld: el,
        popover: strassePopover,
        /* 180 ms statt 350: das Geoapify-Beispiel antwortet beim Tippen
           schneller (Vorgabe 2026-11-22: "etwas langsam"). */
        verzoegerung: 180,
        hole: holeStrassen,
        beiWahl: (/** @type {any} */ v) => {
          const r = v.wert || {};
          /* Erst hier zaehlt der Begriff als "gebraucht" - nicht beim Tippen.
             Das ist die Admission-Policy des Rings (siehe geo-cache.js):
             nur eine Uebernahme ins Feld macht eine Abfrage wertvoll. */
          geoCacheZaehle(letzterStrassenSchluessel);
          applyValue(feldId, v.text, 'auto');
          /* Passende PLZ/Ort immer mitschreiben. */
          const ortFeld = feld(ortId);
          const plzOrt = `${r.postcode || ''} ${r.city || ''}`.trim();
          if (ortFeld && plzOrt) {
            applyValue(ortId, plzOrt, 'auto');
            AddressIntelligence.targetLock = { plz: r.postcode || '', city: r.city || '' };
            eventBus.publish(Events.DOCUMENT_CHANGED, { origin: 'auto', feld: ortId });
          }
          eventBus.publish(Events.DOCUMENT_CHANGED, { origin: 'auto', feld: feldId });
          eventBus.publish(Events.DOCUMENT_SAVE_REQUESTED, { debounce: false });
        }
      });
    };

    initStrasse('absender-strasse', 'absender-ort');
    initStrasse('empfaenger-strasse', 'empfaenger-ort');
  }
}


/**
 * Anbieterneutrale Strassensuche fuer Werkzeuge/Agenten. Liefert nur die
 * Felder, die `brief_strasse_suchen` zusagt — kein Geoapify-Objekt nach aussen.
 * @param {string} suche
 * @param {number} [max]
 * @returns {Promise<{ ok: true, suche: string, treffer: Array<{ strasse: string, plz: string, ort: string, treffer: string }> } | { ok: false, fehler: string }>}
 */
export async function sucheStrassen(suche, max = 5) {
  const feldEl = /** @type {HTMLInputElement | null} */ (document.getElementById('input-geoapify-key'));
  const key = String(feldEl?.value || load(STORAGE_KEYS.geoapifyKey, '') || '').trim();
  if (!key) return { ok: false, fehler: 'Kein Geoapify-Key hinterlegt (Einstellungen → API-Key).' };

  try {
    const bias = await ermittleGeoBias(key).catch(() => null);
    /* Pfad + Host wie im Popover: `strassenSuchPfad` liefert nur den Pfad,
       `holeMitFailover` ergaenzt Host, Timeout und den zweiten Endpunkt. */
    const { antwort } = await holeMitFailover(strassenSuchPfad(suche, key, bias), new AbortController());
    if (!antwort.ok) return { ok: false, fehler: `Geoapify antwortet ${antwort.status}` };
    const daten = await antwort.json();
    /* `format=json` liefert `results`; die GeoJSON-Form (ohne format) liefert
       `features`. Beides wird auf dieselben Felder abgebildet. */
    const roh = Array.isArray(daten.results)
      ? daten.results
      : (daten.features ?? []).map((/** @type {any} */ feature) => feature.properties ?? {});
    const grenze = Math.min(10, Math.max(1, Number(max) || 5));
    const treffer = roh
      .sort((/** @type {any} */ a, /** @type {any} */ b) => adressRelevanz(a, suche) - adressRelevanz(b, suche))
      .slice(0, grenze)
      .map((/** @type {any} */ eigenschaften) => ({
        strasse: [eigenschaften.street, eigenschaften.housenumber].filter(Boolean).join(' '),
        plz: eigenschaften.postcode ?? '',
        ort: eigenschaften.city ?? '',
        treffer: eigenschaften.formatted ?? ''
      }));
    return { ok: true, suche, treffer };
  } catch (problem) {
    return { ok: false, fehler: problem instanceof Error ? problem.message : String(problem) };
  }
}
