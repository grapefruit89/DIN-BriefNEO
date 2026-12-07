// @ts-check
// @adr [[ADR-JS]]

/**
 * @file live-bridge.js — die Seite wählt sich bei einem lokalen Agenten ein.
 *
 * Warum es das gibt: Ein Agent in der Kommandozeile sieht die Seite nicht und
 * braucht einen Transport — und zwar einen ohne Debug-Port: **die Seite ruft
 * an.** Sie öffnet einen Server-Sent-Events-Kanal
 * zu `http://127.0.0.1:8765`, empfängt Werkzeugaufrufe und antwortet per
 * `fetch`. Der Agent spricht mit `tools/runtime.mjs`, nicht mit dem Browser.
 *
 * Invarianten:
 * 1. **Ohne eingeschalteten Kanal passiert nichts.** Kein Timer, kein Netz —
 *    die veröffentlichte Seite verhält sich für Besucher exakt wie vorher.
 * 2. Ausgeführt wird über `ausfuehren()` aus werkzeuge.js: die einzige
 *    Werkzeug-Registry des Projekts.
 * 3. Kein Schreibzugriff auf Dateien, kein Upload, keine Dialoge — nur das,
 *    was auch `dinApi` kann.
 * 4. **Kein Token.** Der Dienst hört nur auf 127.0.0.1 und lässt ausschließlich
 *    den Origin dieser Seite durch. Ein Geheimnis wäre eine zweite Stelle, die
 *    auseinanderlaufen kann (Nachtrag 2026-12-02: genau ein Benutzerkonto).
 */

import { showToast } from './core.js';
import { DEFAULT_SETTINGS, loadJSON, STORAGE_KEYS } from './persistence.js';
import { ausfuehren } from './werkzeuge.js';

/** Vorgabe-Port; die CSP erlaubt jeden Port auf 127.0.0.1. */
export const BRIDGE_PORT = 8765;

/** Port aus dem Hash: `#bridge=8778` oder ein alter Link `#agent=…@8778`. */
const PORT_MUSTER = /(?:^|[#&])(?:bridge=|agent=[^@&\s]*@)(\d{2,5})/;

/**
 * Liest den Port aus dem Hash, sonst die Vorgabe.
 * @param {string} [hash] Standard: `location.hash`
 * @returns {number}
 */
export function livePort(hash = typeof location === 'undefined' ? '' : location.hash) {
  const treffer = String(hash || '').match(PORT_MUSTER);
  const port = treffer ? Number(treffer[1]) : BRIDGE_PORT;
  return Number.isInteger(port) && port > 1024 && port < 65536 ? port : BRIDGE_PORT;
}

/**
 * Der Text, den „Verbindung kopieren" in die Zwischenablage legt.
 *
 * Zielgruppe ist ein Agent, der dieses Projekt NICHT kennt und keinen
 * Inspector, kein CDP und kein MCP-Werkzeug hat. Deshalb: erst prüfen, dann
 * handeln, mit kopierfertigen curl-Zeilen. Die frühere mcp.servers-Konfiguration
 * ist raus (2026-12-03): ein Agent ohne Shell braucht sie, ein Agent mit Shell
 * wird davon nur verwirrt. Der Dienst läuft auch ohne MCP (`--dienst`).
 * @param {number} [port]
 * @returns {string}
 */
export function verbindungsText(port = BRIDGE_PORT) {
  const basis = `http://127.0.0.1:${port}`;
  return [
    'DIN-BriefNEO: der Brief liegt im offenen Browser-Tab.',
    'Es gibt keine Datei: was du schreibst, erscheint sofort beim Menschen.',
    `Alles läuft über ${basis} — kein Token, kein Debug-Port, kein CDP.`,
    '',
    'SCHRITT 1 — steht der Kanal?',
    `  curl -s ${basis}/api`,
    '  "tab": true    → verbunden, weiter mit Schritt 2.',
    '  keine Antwort  → Dienst starten:',
    `      node <PFAD>/tools/runtime.mjs live --dienst --port=${port}`,
    '  "tab": false   → der Mensch muss in der Seitenleiste unter',
    '      "Agent verbinden" den Schalter "Zugriff erlauben" einschalten.',
    '',
    'SCHRITT 2 — arbeiten (JSON, nur 127.0.0.1)',
    `  curl -s  ${basis}/api/brief_hilfe`,
    '      IMMER ZUERST: Feld-IDs, Pflichtfelder, Grenzen, Schalter.',
    `  curl -s  ${basis}/api/brief_lesen`,
    '      Aktueller Brief als JSON.',
    `  curl -s  ${basis}/api/brief_pruefen`,
    '      Offene Befunde: was fehlt, was ist zu lang.',
    `  curl -s  ${basis}/api/brief_seiten`,
    '      Seitenzahl und Umbruch.',
    `  curl -sX POST ${basis}/api/brief_setzen \\`,
    "       -H 'Content-Type: application/json' \\",
    '       -d \'{"feld":"betreff","wert":"Ihr Text"}\'',
    `  curl -sX POST ${basis}/api/brief_schreiben \\`,
    "       -H 'Content-Type: application/json' \\",
    '       -d \'{"empfaenger":{"name":"…","strasse":"…","ort":"…"},"betreff":"…","text":"…"}\'',
    '',
    'Ein einzelnes Feld ist brief_setzen, ein ganzer Brief brief_schreiben.',
    'Feld-IDs nie raten — brief_hilfe liefert sie.',
    '',
    'Kommt "Kein Browser-Tab verbunden", ist Schritt 1 unvollständig.',
    'Der Tab muss offen bleiben: der Brief lebt dort, nicht auf der Platte.',
  ].join('\n');
}

/**
 * Verbindet die Seite mit dem lokalen Dienst, wenn der Kanal eingeschaltet ist.
 * EventSource verbindet bei Abbruch selbst neu; ein eigener Retry ist unnötig.
 * @returns {{ ok: boolean, aktiv: boolean, grund?: string, port?: number }}
 */
export function initLiveBridge() {
  const gespeichert = /** @type {{ agentKanal?: boolean }} */ (loadJSON(STORAGE_KEYS.settings, DEFAULT_SETTINGS));
  if (gespeichert.agentKanal !== true) return { ok: true, aktiv: false, grund: 'Kanal aus' };
  kanalStarten(livePort());
  return { ok: true, aktiv: true, port: livePort() };
}

/* --------------------------------------------------------------- Kanalsteuerung */

/** @type {{ port: number, beenden: () => void } | null} */
let aktuelle = null;
let istVerbunden = false;

/* Wiederverbinden mit wachsendem Abstand (3 s, 6 s, 12 s, 24 s, max 30 s).
 * Nötig, weil Chrome den ersten Versuch hart schließt (CORS, Local-Network-
 * Access, Dienst noch nicht gestartet) und EventSource dann NICHT selbst
 * weiterversucht — es bleibt auf CLOSED. Ohne diesen Timer müsste der Nutzer
 * den Schalter aus- und wieder einschalten. */
let neuversuchTimer = 0;
let neuversuchZaehler = 0;

/** Will der Nutzer den Kanal? Die Einstellung ist die Absicht, nicht der Zustand. */
function kanalGewuenscht() {
  return loadJSON(STORAGE_KEYS.settings, DEFAULT_SETTINGS).agentKanal === true;
}

/** @param {number} port */
function planeNeuversuch(port) {
  if (neuversuchTimer || !kanalGewuenscht()) return;
  const wartezeit = Math.min(30000, 3000 * 2 ** neuversuchZaehler);
  neuversuchZaehler += 1;
  neuversuchTimer = setTimeout(() => {
    neuversuchTimer = 0;
    if (kanalOffen() || !kanalGewuenscht()) return;
    kanalStarten(port);
  }, wartezeit);
}

/**
 * Meldet, ob der Kanal aktuell aktiv mit einem Server verbunden ist.
 * @returns {boolean}
 */
export function kanalVerbunden() {
  return istVerbunden;
}

/** @type {(stand: { verbunden: boolean, port?: number }) => void} */
let statusMelder = () => {};

/**
 * Meldet jeden Verbindungswechsel (verbunden/getrennt) an eine Stelle.
 * @param {(stand: { verbunden: boolean, port?: number }) => void} melder
 * @returns {void}
 */
export function aufKanalStatus(melder) {
  statusMelder = melder;
}

/**
 * Öffnet den Kanal zum lokalen Server. Ein bereits offener Kanal wird ersetzt.
 *
 * Ohne Token: Der Dienst hört nur auf 127.0.0.1 und lässt ausschließlich den
 * Origin dieser Seite durch. Ein Geheimnis würde hier nur eine zweite Stelle
 * schaffen, die auseinanderlaufen kann (gemessen 2026-12-02: auf diesem Rechner
 * gibt es genau einen Benutzer mit Login-Shell).
 * @param {number} [port]
 * @returns {{ port: number }}
 */
export function kanalStarten(port = BRIDGE_PORT) {
  kanalStoppen();
  const basis = `http://127.0.0.1:${port}`;

  /** @type {EventSource} */
  const quelle = new EventSource(`${basis}/events`);
  let warVerbunden = false;

  quelle.addEventListener('open', () => {
    istVerbunden = true;
    neuversuchZaehler = 0;
    if (neuversuchTimer) {
      clearTimeout(neuversuchTimer);
      neuversuchTimer = 0;
    }
    if (!warVerbunden) {
      showToast('Agent verbunden — schreibbereit', 'kurz');
      warVerbunden = true;
    }
    statusMelder({ verbunden: true, port });
  });

  /* EventSource versucht es selbst weiter; wenn der Server 403 liefert oder schließt, sauber stoppen */
  quelle.addEventListener('error', () => {
    istVerbunden = false;
    if (quelle.readyState === EventSource.CLOSED) {
      statusMelder({ verbunden: false, port });
      kanalStoppen();
      planeNeuversuch(port);
    } else {
      statusMelder({ verbunden: false, port });
    }
  });

  quelle.addEventListener('close', () => {
    istVerbunden = false;
    kanalStoppen();
  });

  quelle.addEventListener('call', async (ereignis) => {
    const roh = /** @type {MessageEvent} */ (ereignis).data;
    /** @type {{ id?: string, name?: string, arguments?: Record<string, unknown> }} */
    let auftrag;
    try {
      auftrag = JSON.parse(String(roh));
    } catch {
      return;
    }
    if (!auftrag.id || !auftrag.name) return;
    const ergebnis = await ausfuehren(auftrag.name, auftrag.arguments || {});
    void fetch(`${basis}/result`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: auftrag.id, result: ergebnis })
    }).catch(() => {
      /* Der Agent ist weg — der nächste Aufruf kommt über den Kanal neu. */
    });
  });

  aktuelle = { port, beenden: () => quelle.close() };
  return { port };
}

/**
 * Schließt den Kanal. Ohne Kanal passiert nichts.
 * @returns {void}
 */
export function kanalStoppen() {
  istVerbunden = false;
  if (neuversuchTimer) {
    clearTimeout(neuversuchTimer);
    neuversuchTimer = 0;
  }
  neuversuchZaehler = 0;
  if (!aktuelle) return;
  aktuelle.beenden();
  aktuelle = null;
  statusMelder({ verbunden: false });
}

/**
 * Steht der Kanal gerade? (Für die Anzeige, nicht für die Verbindung.)
 * @returns {boolean}
 */
export function kanalOffen() {
  return aktuelle !== null;
}
