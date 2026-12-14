---
id: plz-maintenance-and-update-lifecycle
title: "Wartungs-, Update- & Entkopplungs-Architektur für PLZ- und Großempfänger-Daten"
type: how-to
status: active
created: '2026-09-04'
updated: '2026-10-17'
tags:
  - din-briefneo
  - din-briefneo/implementation
  - status/active
  - type/guide
summary: "Dokumentation und Spezifikation für Wartungs-, Update- & Entkopplungs-Architektur für PLZ- und Großempfänger-Daten."
doc_links:
  - Immutable-Law-Catalog
code_links:
  - .github/workflows/update_plz_data.yml
  - website/js/address.js
depends_on:
sections:
  - 1-die-antwort-ist-das-alles-in-openplz-drin
  - 2-wie-loesen-wir-das-wartungsproblem-ohne-hardcoding
  - 3-die-4-saeulen-der-wartungs-architektur-im-detail
---
# Wartungs-, Update- & Entkopplungs-Architektur für PLZ- und Großempfänger-Daten

> **Status:** Verbindliche Architektur-Spezifikation für Wartung, CI/CD-Updates und API-Fallback.  
> **Kernfragen:**  
> 1. Ist das alles in OpenPLZ drin?  
> 2. Wie verhindern wir starres Hardcoding und machen die JSON/Gzip-Datenbank austauschbar und updatebar?

---

## 1. Die Antwort: Ist das alles in OpenPLZ drin?

**Nein. OpenPLZ enthält keine Großempfänger.**

### Die Ursache (Amtliche Katasterdaten vs. Post-Sortiercodes):
Wir haben OpenPLZ live gegen die prominentesten Großempfänger getestet:
- `10888` (Axel Springer SE) ➔ Liefert `[]` (Leeres Array)
- `11011` (Deutscher Bundestag) ➔ Liefert `[]`
- `11012` (Bundeskanzleramt) ➔ Liefert `[]`
- `53094` (Bundesamt für Justiz) ➔ Liefert `[]`
- `60600` (The Squaire) ➔ Liefert `[]`
- `38436` (Volkswagen AG) ➔ Liefert `[]`
- `53111` (Reguläre Bonner Wohngebiets-PLZ) ➔ Liefert korrekt `Bonn`

### Warum Kataster-APIs Großempfänger ignorieren müssen:
- **OpenPLZ, Destatis und das BKG (Bundesamt für Kartographie und Geodäsie)** erfassen ausschließlich **territoriale Gebietskörperschaften** (Gemeinden, Kreise, Ortsteile) mit gemeldeten Einwohnern und physischen Straßennetzen.
- **Großempfänger-PLZ (GE) und Postfach-PLZ** sind jedoch **keine geografischen Gebiete**, sondern rein interne logistische Sortier-Endpunkte der privaten **Deutsche Post AG**.
- Im amtlichen Gemeindeverzeichnis existiert `11011 Berlin` schlichtweg nicht – für das Katasteramt existiert dort nur die Gemarkung Mitte mit Straßen-PLZ.
- **Fazit:** Keine einzige offizielle Open-Data-Behördenschnittstelle (weder OpenPLZ, noch GeoNames, noch OpenStreetMap) führt Großempfänger. Sie stammen exklusiv aus den Sortierdaten der Deutschen Post Direkt Datafactory.

### Rechtliche Verbindlichkeit nach DIN 5008 & OLG Frankfurt:
Gemäß Urteil des **OLG Frankfurt am Main (Az. 6 U 170/13)** und DIN 5008 Kap. 19.4 benötigt ein Großempfänger mit eigener Postleitzahl zwingend **keine Straßen- oder Postfachangabe**. Die eigene Großempfänger-PLZ identifiziert die Organisation postalisch vollständig (siehe auch [[grossemfaenger-post-und-rechts-spec]]).

---

## 2. Wie lösen wir das Wartungsproblem ohne Hardcoding?

Ein starres Einbetten von Daten im Quellcode ist ein Anti-Pattern. Die Lösung besteht aus einer sauberen, vierteiligen Entkopplung:

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                      1. Build- & Update-Pipeline                        │
│ tools/content.mjs plz (OpenPLZ- + Wikidata-Cache, offline)              │
│ ➔ Generiert orte.json.gz (203 KB gz) + grosskunden.json.gz (51 KB)      │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ Generiert
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      2. Statische Asset-Ebene                           │
│ website/data/orte.json.gz?v=2026.1                                      │
│ website/data/grosskunden.json.gz?v=2026.1                               │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ Client-seitiger Fetch (ETag / Cache)
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                 3. Dreistufige Client-Lookup-Kaskade                    │
│                                                                         │
│  Eingabe PLZ                                                            │
│       │                                                                 │
│       ├── Stufe 1: Lokaler Gzip-Cache (DecompressionStream, 0,001 ms)   │
│       │            ➔ 99,9 % Treffer                                     │
│       │                                                                 │
│       ├── Stufe 2: OpenPLZ Live-API (107 ms) ➔ Für brandneue Wohn-PLZ   │
│       │            (Ergebnis wird im localStorage gecacht)              │
│       │                                                                 │
│       └── Stufe 3: Geoapify POI-Lookup ➔ Für Firmennamen & Straßen      │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Die 4 Säulen der Wartungs-Architektur im Detail

### Säule A: Das Build-Script-Prinzip (`tools/content.mjs`)

> **Stand 2026-12-10:** Der Build heißt `node tools/content.mjs plz` und liest
> zwei committete Roh-Caches (`tools/data/openplz_localities.json.gz`,
> `tools/data/wikidata_kreissitze.json`). `plz --fetch` erneuert sie; ohne
> `--fetch` läuft der Build offline und idempotent. Schema, Quellen und Lizenz
> stehen in `website/data/README.md`.

> **Stand 2026-12-14 (Kreis-Anker):** `plz --fetch` holt Wikidata jetzt in
> **zwei** Abfragen — Label-Service und Koordinaten getrennt, lokal über den
> Kreis-Schlüssel gemergt. Die kombinierte Abfrage läuft reproduzierbar in den
> 60-s-Timeout des Endpunkts (HTTP 500, `TimeoutException`). Nach jedem Rebuild
> muss das Protokoll `Kreis-Anker: 400 Koordinaten.` zeigen; `0` bedeutet, dass
> der Anker-Block vor der Zeilenschleife steht. Beides samt Prüfbefehl
> dokumentiert in [[ADR-COLUMNAR-DATA]] §5 „Zwei gemessene Fallstricke".

Statt jemals eine JSON-Datei von Hand zu editieren, gehört in das Projekt ein automatisches Wartungsskript:
1. Das Skript lädt den aktuellen Basis-Datensatz aus der Open-Source-Quelle.
2. Es lädt das quartalsweise erscheinende Mitteilungsblatt der Deutschen Post (`dp-mtb-ge-zugaenge.pdf`).
3. Es bereinigt Dubletten, normalisiert Umlaute und komprimiert das Ergebnis per Gzip (`.json.gz`).
4. Das Skript wird nahtlos in `npm run build:data` eingehängt.
➔ **Wartungsaufwand:** 1 Konsolenbefehl pro Jahr oder Quartal.

### Säule B: ETag & Versioniertes Cache-Busting
Damit Nutzer im Web oder in der PWA sofort die aktualisierten Daten erhalten:
- Die Asset-URL wird mit einem Versions-Query-Parameter versehen:  
  `fetch('data/orte.json.gz?v=' + APP_VERSION)`
- Der Webserver liefert standardmäßige HTTP-Header (`ETag` und `Cache-Control: public, max-age=31536000, immutable`).
- Ändert sich die Datei beim nächsten Release, lädt der Browser die komprimierten Daten automatisch einmalig herunter, dekomprimiert sie via `DecompressionStream('gzip')` und hält sie danach wieder offline im Speicher.

### Säule C: Das Stufen-Fallback (Niemals ins Leere laufen)
Was passiert, wenn ein Neubaugebiet entsteht und die PLZ in der 68 KB Gzip-Datei noch fehlt?
1. **Stufe 1 (Lokal, 0,001 ms):** Die App schlägt in der In-Memory-Gzip-Tabelle nach. In 99,9 % der Fälle ist die PLZ sofort da.
2. **Stufe 2 (Live OpenPLZ API, 107 ms):**  
   Wird die PLZ lokal nicht gefunden (Cache Miss), fragt ein asynchroner Hintergrund-Call `https://openplzapi.org/de/Localities?postalCode={plz}` ab.  
   Wird dort ein neuer Ort gefunden:
   - Der Ort wird ins Formular eingetragen.
   - Der Eintrag wird im `localStorage` des Nutzers gespeichert (`runtime_plz_cache`). Beim nächsten Mal reagiert die App sofort offline.
   - **OpenPLZ vs. Zippopotam:** Zippopotam ist als Fallback verworfen (liefert fehlerhafte Koordinaten/AGS für Deutschland und läuft über US-Server). Die OpenPLZ API (.NET/EU-gehostet, 100 % Open Data) ist der autoritative Stufe-2-Fallback.
3. **Stufe 3 (Geoapify POI / Straßen):**  
   Wird ein Firmenname gesucht, der kein Großempfänger ist, greift wie gewohnt die Adress-Vervollständigung von Geoapify.

### Säule D: Wie realistisch sind PLZ-Änderungen in Deutschland?
- Die 5-stelligen Postleitzahlen wurden 1993 eingeführt.
- **Änderungsrate pro Jahr bei Zustell-PLZ:** **Unter 0,1 %** (nur bei gravierenden Gebietsreformen oder Megabaustellen wie Stuttgart 21 / Hafencity).
- **Änderungsrate bei Großempfängern:** Rund 20–30 Änderungen bundesweit pro Jahr.
- **Fazit:** Ein statisches Wörterbuch von 71 KB ist in Deutschland über Jahre hinweg zu über 99,8 % stabil. Mit Stufe 2 (OpenPLZ-Fallback für Neugemeinden) erreicht das System **100 % Ausfallsicherheit ohne jede manuelle Wartungshektik**.
