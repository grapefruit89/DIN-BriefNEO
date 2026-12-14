# Datenbestand (`website/data/`)

Alles hier wird von `tools/content.mjs` erzeugt — keine Datei von Hand editieren.

| Datei | Inhalt | Erzeugt von |
|---|---|---|
| `orte.json.gz` | PLZ → Gemeinden (AGS), Ortsteile, Kreis, Bundesland | `node tools/content.mjs plz` |
| `grosskunden.json.gz` | Großempfänger, Behörden, Gerichte je PLZ | `node tools/content.mjs grosskunden` |
| `../tools/data/openplz_localities.json.gz` | Roh-Cache aller PLZ/Gemeinden | `plz --fetch` |
| `../tools/data/wikidata_kreissitze.json` | Kreis → Verwaltungssitz | `plz --fetch` |
| `../tools/data/plz_legacy.json.gz` | eingefrorener Altbestand (Namen, Ortsteile) | manuell, siehe unten |

## Schema `orte.json.gz`

```json
{
  "plz":        ["01945", "53840"],
  "ort":        ["Tettau", "Troisdorf"],
  "district":   [null, "Troisdorf-Mitte, Oberlar, FWH"],
  "state":      ["BB", "NW"],
  "kreis":      ["Landkreis Oberspreewald-Lausitz", "Rhein-Sieg-Kreis"],
  "kreisKey":   ["12066", "05382"],

  "gemeinden": {
    "12066316": ["Tettau",     "12066", 0],
    "12066304": ["Senftenberg","12066", 1],
    "05382068": ["Troisdorf",  "05382", 0],
    "05382060": ["Siegburg",   "05382", 1]
  },
  "plzGemeinden": [
    ["12066316", "12066064", "12066120", "…"],
    ["05382068"]
  ],

  "kreisAnker": {
    "05382": [50.801, 7.204],
    "09184": [48.138, 11.575]
  },

  "quelle": {
    "ort":      "OpenPLZ API (Destatis GV100 + OSM, ODbL)",
    "ortsteil": "Altbestand (OSM, legacy)",
    "sitz":     "Wikidata P440/P36 (CC0), 2 dokumentierte Overrides",
    "stand":    "2026-12-10"
  }
}
```

- `gemeinden[AGS] = [name, kreisKey, isKreisstadt]` — `1` nur für die Kreisstadt
  bzw. die kreisfreie Stadt.
- `plzGemeinden[i]` gehört zu `plz[i]` und listet **alle** amtlichen Gemeinden
  dieser PLZ (Primärgemeinde zuerst). Leer bei reinen Postfach-/Großkunden-PLZ.
- `ort`, `kreis`, `state`, `kreisKey` beschreiben die Primärgemeinde und bleiben
  für alle bestehenden Aufrufer unverändert.
- `kreisAnker[kreisKey] = [lat, lon]` — **ein** Nähe-Punkt je Kreis, auf drei
  Nachkommastellen (~100 m). Quelle ist die Koordinate der Kreisstadt
  (Wikidata `P36` → `P625`), ersatzweise der Kreis selbst (`P625`). Rein für
  `bias=proximity` und den Offline-Bias gedacht, nicht als Adresse.

## Herkunft und Belastbarkeit

| Ebene | Quelle | Amtscharakter |
|---|---|---|
| Gemeinde, Kreis, AGS, Bundesland | Destatis **GV100** über die OpenPLZ API | amtlich |
| PLZ-Gebiete und ihre Gemeindezuordnung | **OpenStreetMap**-Relationen über die OpenPLZ API | community, nicht amtlich |
| Ortsteile | Altbestand aus der früheren GeoNames-Ableitung | community |
| Verwaltungssitz des Kreises | **Wikidata** `P440` → `P36` | community, geprüft |
| Nähe-Anker (Kreisstadt) | **Wikidata** `P36`/`P625` (sonst `P625` des Kreises) | community, CC0 |

Eine amtliche deutsche PLZ-Datenbank gibt es nicht frei verfügbar (siehe
<https://www.openplzapi.org/de/sources/>); die PLZ-Ebene ist deshalb
OSM-basiert. Amtlich sind Gemeindeschlüssel, Kreis und Kreiszuordnung.

Zwei Kreise haben in Wikidata zwei Sitze — hier fest hinterlegt
(`SITZ_OVERRIDES` in `tools/content.mjs`):

| Schlüssel | Kreis | Sitze in Wikidata | verwendet |
|---|---|---|---|
| `01056` | Kreis Pinneberg | Elmshorn, Pinneberg | **Pinneberg** |
| `10043` | Landkreis Neunkirchen | Neunkirchen, Ottweiler | **Ottweiler** (Landratsamt; Neunkirchen ist nur „Kreisstadt“) |

Landkreise, deren Kreisstadt außerhalb des Kreises liegt (München, Kassel,
Trier …), haben keine Mitglieds-Kreisstadt — dort bleibt der Vollton aus.

## Build

```bash
node tools/content.mjs plz --fetch   # erneuert beide Roh-Caches (Netz)
node tools/content.mjs plz           # offline + deterministisch (idempotent)
```

`plz_legacy.json.gz` ist der eingefrorene Stand vor dem Umbau. Er liefert die
gewohnten Kurznamen (`Bonndorf` statt `Bonndorf im Schwarzwald`), die 303
Ortsteile und die Postfach-PLZ, die es nicht mehr amtlich gibt. Ohne diesen
Schnappschuss würde jeder Build den vorigen Output als „Altbestand“ lesen und
die Namen driften.

## Lizenz

Die Datenbank ist ein abgeleitetes Werk aus OpenStreetMap-Inhalten und steht
unter **ODbL 1.0** (Namensnennung, Share-Alike). Bitte bei Weitergabe nennen:

- © OpenStreetMap-Mitwirkende (<https://www.openstreetmap.org/copyright>)
- OpenPLZ API (<https://www.openplzapi.org>)
- Statistisches Bundesamt, Gemeindeverzeichnis GV100

Die Kreissitze stammen aus Wikidata und stehen unter **CC0**.
