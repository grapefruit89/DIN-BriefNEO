---
id: adr-data-persistence
title: "ADR-DATA-PERSISTENCE: Daten-Speicherung & Datumshandling"
type: adr
status: active
created: '2026-07-02'
updated: '2026-11-06'
tags:
  - din-briefneo
  - din-briefneo/architecture
  - status/active
  - type/adr
summary: "Dokumentation und Spezifikation für ADR-DATA-PERSISTENCE: Daten-Speicherung & Datumshandling."
anchors: [single-source-of-truth, fail-closed]
doc_links:
  - ADR-ANTIPATTERN
  - longevity-guidelines
code_links:
  - website/js/main.js
  - website/js/persistence.js
depends_on:
---
# ADR-DATA-PERSISTENCE: Daten-Speicherung & Datumshandling

## 1. Context & Problem

**Zuverlässige, wartungsfreie lokale Datenspeicherung.**

- Die Anwendung muss ihre Daten (Inhalte des Briefes, Absenderdaten) zuverlässig lokal speichern können.

- Es gibt keinen Backend-Server und keine Datenbank (rein clientseitige Ausführung über einen lokalen Webserver, siehe [[ADR-RUNTIME-CONTEXT]]).

- Die W3C `Date()` API ist bekanntermaßen fehleranfällig, asymmetrisch und schwer zu parsen, was besonders bei Brief-Daten zu Problemen führt.

## 2. Considered Options

| Option | Beschreibung | Vorteile | Nachteile | Risiken | Bewertung |
|--------|--------------|----------|-----------|---------|---------|
| **Option A** (LocalStorage + Temporal) | `localStorage` für Daten, W3C `Temporal` API für Daten | Zero Dependencies, 100% lokal, persistiert über Sessions hinweg, exaktes Datumshandling | Speichergrenze ca. 5MB, Temporal braucht auf alten iOS Geräten Fallbacks | Keine | **Gewählt** |
| **Option B** (IndexedDB + Moment.js) | `IndexedDB` für große Daten, `Moment.js` für Daten | Viel Speicherplatz | Asynchron (komplex), Library-Abhängigkeit (bricht Zero-Dependency-Regel) | Hohe Wartungskosten | Abgelehnt — gilt für **strukturierte** Daten; Binär-Assets liegen seit 2026-11-06 in IndexedDB, siehe [[ADR-BINARY-ASSETS]] |

## 3. Decision

**Wir haben uns für Option A (LocalStorage + Temporal API) entschieden.**

### Begründung

- `localStorage` (via `Storage-API`) ist die einfachste, stabilste und am längsten unterstützte Methode, Key-Value-Daten synchron lokal abzulegen. Das gilt für **strukturierte** Daten; Binär-Assets (Signaturbild, Schriftdatei) liegen als `Blob` in IndexedDB, siehe [[ADR-BINARY-ASSETS]].

- Der aktuelle Briefzustand (Draft) wird in Echtzeit serialisiert und in `localStorage` abgelegt.

- Zur Generierung von Zeitstempeln (z.B. für den PDF-Export oder das Datum-Feld) wird **ausschließlich** die moderne W3C `Temporal` API genutzt (z.B. `Temporal.Now.plainDateISO()`). Die fehleranfällige `Date()` API ist strikt verboten (außer als absolutes Fallback für alte Safari-Versionen).

### 3.1 Zustandstrennung & 80/20-Architekturgrenze v1.0

- **Dokumentinhalt (`din_draft_current`):** Enthält ausschließlich Textfelder und den Postvermerk (`seitenleiste-postvermerk-select`), frei von UI-Schaltern.
- **Einstellungen & Signatur (`din_settings`):** Beherbergt Workspace-Präferenzen (`theme`, `marks`), Form A/B (`layout`) und die Signaturtransformation (`signatureState`). Das Signaturbild bleibt lokal.
- **Export (Schema v5):** `buildDinLetterPayload` schreibt ein flaches JSON — `layout` (`form`, `copyfit`, `marks`), `fields` (Dokumentinhalt) und `signature.transform`. Nichtbinäre Anteile (Signaturbild, eigene Schrift) sind nicht enthalten; ein separater Container (`.dinletter`) war vorgesehen und wurde **nicht** eingeführt: der Export ist reines `.json` (Nachtrag 2026-11-12, damit die Endung als JSON erkennbar bleibt). Ältere Schemata (v4 und früher) werden beim Import abgelehnt; der LocalStorage-Zustand wird weiterhin über `migrateStorage` behandelt.

## 4. Consequences

### Positive Auswirkungen

- **Wartungsfreiheit:** Keine Datenbanken, keine asynchronen Transactions, keine externen Libraries.

- **Offline-First:** Funktioniert nahtlos ohne Internet.

- **Präzision:** Die W3C Temporal API garantiert absolut exakte ISO-Strings und Datumsberechnungen ohne Zeitzonen-Fehler.

### Risiken & Negative Auswirkungen

- `localStorage` ist auf ca. 5-10 MB begrenzt (reicht für Millionen von Text-Briefen, aber nicht für massive Bildanhänge).

- Die W3C Temporal API ist noch relativ neu (erfordert moderne Browser oder einen minimalen Polyfill/Fallback).

## 5. Implementation & Verification

- Die gesamte Speicherlogik ist in `main.js` (`saveDraftData()`, `loadDraftData()`) implementiert.

- Das W3C Temporal API-Mandat ist in den Anti-Pattern Linter-Regeln verankert.

- Ein Fallback auf `Date()` ist für iOS Safari in `main.js` eingebaut.

## 6. Related Documents

- [[ADR-ANTIPATTERN]]

- [[longevity-guidelines]]

## Angleichung 2026-12-29 (Refs #65)

Ist-Stand: `letterState` ist Sitzungs-SSoT, DOM ist Projektion mit Echo-Regel, Persistenz ist Schema v5 only, Text in localStorage und Binär in IndexedDB.
Status-Wahrheit: `docs/meta/ADR-REGISTER.md`.
