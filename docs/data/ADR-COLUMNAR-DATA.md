---
id: adr-columnar-data
title: "ADR-013: Verlustfreies Columnar-JSON & Deterministische Daten-Pipeline"
type: adr
status: active
created: '2026-11-09'
updated: '2026-11-09'
tags:
  - din-briefneo
  - data
summary: "Dokumentation und Spezifikation für ADR-013: Verlustfreies Columnar-JSON & Deterministische Daten-Pipeline."
anchors: [single-source-of-truth, fail-closed]
doc_links:
code_links:
depends_on:
---
# ADR-013: Verlustfreies Columnar-JSON & Deterministische Daten-Pipeline

## 1. Kontext & Problemstellung

Die Adress- und PLZ-Intelligenz von DIN-BriefNEO arbeitet 100 % clientseitig und offline (Tier-1-Lookup gemäß [[ADR-OFFLINE-ADDRESS-INTELLIGENCE]]). Historisch war der Datenbestand in `website/data/` jedoch fragmentiert und redundant gewachsen:
1. **Datei-Dubletten:** `de_plz_ort.json.gz` und `orte.json.gz` waren identische Zwillinge (je 68 KB, identischer SHA256 `c5e4c12c815741d3`), ebenso `de_grosskunden_plz.json.gz` und `grosskunden.json.gz` (je 55 KB).
2. **Daten-Fragmentierung:** Ortsteile (`de_districts.json.gz`) waren in einer separaten Datei ausgelagert, wodurch mehrere asynchrone HTTP-Requests und Mapping-Schritte im Client nötig waren.
3. **V8-Engine Overhead bei Key-Value / Objekt-Arrays:**
   - Ein Key-Value-Dictionary (`{ "53840": "Troisdorf", ... }`) kann weder Ortsteile noch Bundesländer verlustfrei abbilden.
   - Ein klassisches Objekt-Array (`[{ plz: "53840", ort: "Troisdorf", ... }]`) erzeugt über 10.000 einzelne JS-Objekt-Allokationen im Heap und erhöht den Garbage-Collection-Druck (GC-Pressure).
4. **Fehlende Disambiguierung gleichnamiger Orte:** Orte wie *Neustadt*, *Münster* oder *Hausen* existieren mehrfach in unterschiedlichen Bundesländern. Ohne Bundesland-Zuordnung im UI war eine gezielte Auswahl unmöglich.

---

## 2. Entscheidung: Spaltenbasiertes Columnar-JSON

Wir konsolidieren den gesamten deutschen PLZ-, Orts-, Ortsteil- und Bundesland-Bestand in einer einzigen, spaltenbasierten Datei `website/data/orte.json.gz`.

### Benchmark-Vergleich (10.184 PLZ-Datensätze)

| Format | Heap-Speicher (V8) | Parse-Zeit (V8) | Payload (Gzip) | Index-Erstellung |
|---|:---:|:---:|:---:|:---:|
| **Key-Value Map** | 982,3 KB | 0,99 ms | 55,0 KB | 3,7 ms (Object.entries) |
| **Objekt-Array** | 628,6 KB | 1,84 ms | 57,8 KB | 2,9 ms (Array-Loop) |
| **Columnar-JSON (Dieser Standard)** | **335,3 KB** | **0,89 ms** | **66,7 KB** | **1,6 ms (Index-Schleife)** |

**Vorteile des Columnar-Formats:**
* **-65,8 % V8-Heap-Bedarf:** Der Browser allokiert exakt 4 flache `FixedArray`-Speicherblöcke im RAM statt 10.184 Einzelobjekten.
* **Single-Pass-Iteration:** Keine Zwischenobjekte, keine `Object.entries()`-Kosten.
* **Verlustfreie Ortsteile & Bundesländer:** Jede Zeile $i$ verknüpft PLZ, Hauptort, Ortsteil(e) und ISO-Bundesland-Kürzel.

---

## 3. Dateistruktur in `website/data/`

Nach der Bereinigung verbleiben exakt drei schlanke, autoritative Datensätze. `orte.json.gz` wiegt **203,0 KB gzip** (Stand 2026-12-14, mit Kreis-Ankern; ohne sie 199,6 KB), `grosskunden.json.gz` 51,4 KB.

### 1. `website/data/orte.json.gz` (203,0 KB gzip, 10.189 PLZ)
Kanonische spaltenbasierte Datenbank aller 10.189 deutschen Postleitzahlen:
```json
{
  "plz": ["01067", "53840", "53844", "92660"],
  "ort": ["Dresden", "Troisdorf", "Troisdorf", "Neustadt"],
  "district": [null, "Troisdorf-Mitte, Oberlar, FWH", "Bergheim, Eschmar, Müllekoven, Sieglar", null],
  "state": ["SN", "NW", "NW", "BY"],
  "kreis": ["Kreisfreie Stadt Dresden", "Rhein-Sieg-Kreis", "Rhein-Sieg-Kreis", "Landkreis Neustadt an der Waldnaab"],
  "kreisKey": ["14612", "05382", "05382", "09374"],
  "kreisAnker": { "14612": [51.049, 13.738], "05382": [50.801, 7.204], "09374": [49.731, 12.171] }
}
```
* `plz`: 5-stellige deutsche Postleitzahl (String, strikt aufsteigend sortiert).
* `ort`: Offizieller Gemeindename / Hauptort.
* `district`: Eingemeindete Ortsteile, Stadtteile oder Leitbereiche (oder `null`).
* `state`: 2-Zeichen ISO-3166-2:DE Bundesland-Code (`NW`, `BY`, `BE`, `BW`, `HE`, etc.).
* `kreis`: Landkreis bzw. kreisfreie Stadt aus der Quelle (`null` ohne `--download`).
* `kreisKey`: 5-stelliger Kreisschlüssel (`09374`) — trennt gleichnamige Orte in
  verschiedenen Landkreisen (Neustadt an der Waldnaab vs. Neustadt am Kulm).
  Bewusste Grenze: Gemeinden desselben Landkreises bleiben ununterscheidbar
  (92660/95514), dafür wäre der 8-stellige AGS aus dem Destatis-Verzeichnis nötig.
* `kreisAnker`: **ein** Nähe-Punkt je Kreis, `[lat, lon]` auf drei Nachkommastellen
  (~100 m). Quelle ist die Kreisstadt (Wikidata `P36` → `P625`), ersatzweise der
  Kreis selbst (`P625`). Alle 400 Kreise im Bestand haben einen Anker. Rein für
  `bias=proximity` und den Offline-Bias gedacht — **keine** Adresse, kein Wohnort.
  Additiv: ältere Dateien ohne das Feld laufen unverändert (Map bleibt leer).

### 2. `website/data/grosskunden.json.gz` (55,0 KB)
Behörden-, Gerichts-, Rundfunk- und Firmen-Großempfänger mit eigener PLZ nach DIN 5008 (Wegfall der Straßenzeile):
```json
{
  "11011": { "city": "Berlin", "name": "Deutscher Bundestag", "typ": "Behörde" },
  "53094": { "city": "Bonn", "name": "Bundesamt für Justiz", "typ": "Behörde" },
  "50656": { "city": "Köln", "name": "Westdeutscher Rundfunk", "typ": "Institution" }
}
```

*Hinweis:* Der ehemalige Teilkatalog `bundesbehoerden.json.gz` (498 Behörden) ist zu 100 % in `grosskunden.json.gz` integriert; die redundante Zwischendatei wurde bereinigt.

---

## 4. Datenherkunft & Lizenzen

| Datensatz | Primärquelle | Lizenz | Bereinigungs- & Qualitätsregeln |
|---|---|---|---|
| **Zustell-PLZ & Orte** | OpenPLZ API (Destatis GV100 + OSM) und Wikidata (P440→P36) | ODbL 1.0 / CC0 | Gemeinde, Kreis und AGS amtlich (GV100); PLZ-Gebiete OSM-basiert; Kreissitze aus Wikidata; 0 Firmen in orte. |
| **Kreis-Anker (Nähe-Punkt)** | Wikidata `P36` → `P625` (Kreisstadt), ersatzweise `P625` des Kreises | CC0 | Ein Anker je Kreis (400/400), drei Nachkommastellen (~100 m). Zweite SPARQL-Abfrage ohne Label-Service, lokal gemergt (§5). Nicht für Adressen oder Entfernungssortierung. |
| **Ortsteile** | OpenStreetMap / Postal Boundaries | ODbL / Open Data | Aggregiert pro PLZ (z. B. Troisdorf 53840/53842/53844); historische Dubletten entfernt. |
| **Bundesland-Codes** | ISO-3166-2:DE / Statistisches Bundesamt | Gemeinfrei | Falschzuordnungen aus Firmensitzen bereinigt (z. B. norisbank 10910 -> BE statt NW). |
| **Großkunden** | DPAG Mitteilungsblatt & service.bund.de | Amtliches Werk / Fair Use | Typ-Klassifikation in *Behörde*, *Gericht*, *Institution*, *Firma*. |

> **Gesperrt:** Die frühere GeoNames-Anbindung (Archiv, Download-URL, Cache-Name) ist am 2026-12-14 aus dem Build entfernt worden — Bestandslücken und eine dritte Lizenz. `tools/fitness.mjs` schlägt mit einem Critical-Fehler fehl, sobald einer dieser drei Einstiegspunkte im Repo wieder auftaucht; das blosse Wort „GeoNames" bleibt als Provenienz-Hinweis erlaubt.

---

## 5. Reproduzierbarkeit (Der 5-Jahres-Befehl)

Die Kompilierung des Datensatzes ist 100 % deterministisch, offline-fähig und benötigt keine externen Netzwerkverbindungen.

### Der Rebuild-Befehl:
```bash
npm run build:data
# bzw. direkt via Node.js:
node tools/content.mjs plz

# Optional vorher: beide Roh-Caches neu holen (Netz, OpenPLZ + Wikidata)
node tools/content.mjs plz --fetch
```

### Was der Befehl ausführt:
1. Liest die Roh-Caches `tools/data/openplz_localities.json.gz` und `tools/data/wikidata_kreissitze.json` (offline, deterministisch).
2. Ergänzt den eingefrorenen Altbestand `tools/data/plz_legacy.json.gz` (Kurznamen, Ortsteile, Postfach-PLZ).
3. Leitet Kreis, Bundesland und Kreisstadt ab und schreibt `tools/data/plz_states.json`.
4. Sortiert strikt numerisch nach PLZ (`01067` bis `99998`).
5. Führt Sanity- und Invarianz-Prüfungen durch (Mindestanzahl Gemeinden/Kreise, homonyme Neustadt-Codes).
6. Leitet die **Kreis-Anker** (`kreisAnker`, siehe §4) aus dem Wikidata-Cache ab — **nach** der Zeilenschleife, weil sie `kreisKey` liest.
7. Schreibt gzip-Level 9 nach `website/data/orte.json.gz`.

### Zwei gemessene Fallstricke (2026-12-14)

Beide sind beim Einbau der Kreis-Anker aufgetreten und würden bei der nächsten
Änderung erneut Zeit kosten. Sie stehen deshalb hier, nicht nur im Code.

#### 1. Die kombinierte SPARQL-Abfrage läuft in den Endpunkt-Timeout

Eine **einzige** Abfrage mit Label-Service **und** beiden Koordinaten-`OPTIONAL`s
scheitert reproduzierbar:

```sparql
SELECT ?key ?item ?itemLabel ?sitzLabel ?coord ?sitzCoord WHERE {
  ?item wdt:P440 ?key . OPTIONAL { ?item wdt:P36 ?sitz }
  OPTIONAL { ?item wdt:P625 ?coord }
  OPTIONAL { ?sitz wdt:P625 ?sitzCoord }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de,en". } }
```

Antwort: **HTTP 502 / 500** nach dem 60-Sekunden-Limit des Endpunkts, im Fehlerkörper
`java.util.concurrent.TimeoutException`. Die Query ist nicht falsch — sie ist zu teuer.

Getrennt gehen beide Hälften durch (gemessen):

| Teilabfrage | Antwort | Größe |
|---|---|---|
| Label-Service (`?itemLabel`, `?sitzLabel`), ohne Koordinaten | HTTP 200 | 310.310 B |
| Koordinaten (`P625` am Kreis und am Sitz), ohne Label-Service | HTTP 200 | 303.177 B |

`holeWikidata()` in `tools/content.mjs` stellt deshalb **zwei** Anfragen und
führt sie lokal über den Kreis-Schlüssel zusammen. Der Merge ist die einzige
Stelle, die beide Ergebnisformen kennt; ein Label-Service in der Koordinaten-
Abfrage darf **nicht** wieder hinzukommen.

#### 2. Die Reihenfolge im Build entscheidet über 400 oder 0 Anker

Der Anker-Block liest `columnar.kreisKey`. Steht er **vor** der Schleife, die
die Zeilen füllt, ist das Array leer und der Build meldet:

```text
Kreis-Anker: 0 Koordinaten.
```

Das ist kein Fehler mit Absturz — der Build endet mit „ERFOLGREICH" und einer
Datei **ohne** Anker. Die Zeile im Build-Protokoll ist die einzige Warnung.
Erwartet wird:

```text
Kreis-Anker: 400 Koordinaten.
```

Prüfbefehl nach jedem Rebuild (Parser, nicht Sichtprüfung):

```bash
node -e "const z=require('zlib'),f=require('fs');
console.log(Object.keys(JSON.parse(z.gunzipSync(f.readFileSync('website/data/orte.json.gz'))).kreisAnker).length)"
# → 400
```

---

## 6. Normative DIN-5008-Invariante

* **UI-Darstellung:** Im Dropdown der Seitenleiste (`suggestionsPopover`) wird das Bundesland bei Homonymen zur Orientierung angezeigt:  
  `35279 Neustadt (Hessen)`  
  `53577 Neustadt (Rheinland-Pfalz)`  
  `92660 Neustadt (Bayern)`
* **Briefblatt-Invariante (Strikt DIN 5008):**  
  Beim Klick oder bei der Übernahme landet im Anschriftfeld des Briefes ausnahmslos `[PLZ] [Ort]` (z. B. `35279 Neustadt`). **Weder das Bundesland noch der ISO-Code werden jemals in den Brief übernommen.**
