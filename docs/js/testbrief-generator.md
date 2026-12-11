---
id: testbrief-generator
title: "Testbrief-Generator — Adressleiter, Ankerleiter und Satzbausteine"
type: how-to
status: active
created: '2026-06-26'
updated: '2026-11-27'
tags:
  - din-briefneo
  - din-briefneo/implementation
  - status/active
  - type/guide
summary: "Dokumentation und Richtlinien für Testbrief-Generator — Adressleiter, Ankerleiter und Satzbausteine."
doc_links:
code_links:
depends_on:
sections:
  - 1-grundsatz
  - 2-adressleiter
  - 3-zwei-leitern-person-und-thema
  - 4-betreff-und-text
  - 5-testfaelle-gemessen-am-bestand-vom-2026-11-08
  - 6-offene-datenbefunde
  - 7-generalisierbarkeit
---
# Testbrief-Generator — Adressleiter, Ankerleiter und Satzbausteine

> [!tip] Wozu dieser Guide
> Er beschreibt die Regeln, nach denen der Knopf „Testbrief" aus den Charakterdaten
> in `website/addons/testbrief/figuren.json` einen Empfängerblock und einen
> Text baut. Die Regeln sind Laufzeitlogik in `website/addons/testbrief.js`; die JSON
> bleibt die Quelle der Wahrheit und wird dabei nicht verändert.

## 1. Grundsatz

**Die JSON behauptet, JavaScript formuliert.** Kein Satz und keine Adresszeile darf
eine Tatsache behaupten, die nicht in der JSON steht. Fehlt ein Fakt, entfällt die
Aussage — nicht der Brief.

Daraus folgt: ein kurzer, wahrer Brief ist besser als ein lebendiger, falscher.
Das ist die harte Grenze; Natürlichkeit, Abwechslung und Figurenzahl sind Ziele
darunter, nicht gleichrangig.

## 2. Adressleiter

Für die Anschriftenzeile gilt diese Reihenfolge. Sie wird zur Laufzeit abgearbeitet,
geschrieben wird nur das Ergebnis — nie ein Zwischenschritt.

| Priorität | Quelle | Beispiel |
| :--- | :--- | :--- |
| 1 | belegte Straßenadresse der Figur | `20 Ingram Street` |
| 2 | belegter Gebäudename der Figur | `Der Fuchsbau`, `Sanctuary` |
| 3 | Verneinung oder Platzhalter erkannt | Zeile bleibt leer |
| 4 | keine belegbare Anschrift | Zeile bleibt leer |

**Nicht** erlaubt: erfundene Hausnummern, erfundene Postleitzahlen, aus anderen
Figuren geborgte Straßen. Ein Gebäudename in der Anschriftenzeile ist eine
bewusste Darstellungsentscheidung des Testbriefs („Anschrift des fiktiven
Empfängers"), keine Kanon-Aussage über eine Wohnadresse.

### 2.1 Was die Laufzeit entfernt

| Eingabe | Ausgabe | Grund |
| :--- | :--- | :--- |
| `Ligusterweg 4 (ehem.) / Hogwarts` | `Ligusterweg 4` | erster belegter Teil, Klammerzusatz entfällt |
| `20 Ingram Street (Forest Hills)` | `20 Ingram Street` | Klammerzusatz ist Stadtteil, nicht Straße |
| `Wayne Manor 1007` | `Wayne Manor` | Nummer ist nicht belegt |
| `Schloss Mühlenhof 1` | `Schloss Mühlenhof` | Nummer ist nicht belegt |
| `Hateno-Dorf Haus 1` | `Hateno-Dorf Haus 1` | „Haus" ist Teil der Bezeichnung |
| `Ahri-Residenz 1` | *(leer)* | generierter Platzhalter, kein Kanon |
| `Kein fester Wohnsitz (…)` | *(leer)* | Verneinung, keine Anschrift |

Die Scheinanschrift-Erkennung greift nur, wenn der Stamms des Werts **exakt** dem
Figurennamen entspricht. Kanonische Bezeichnungen wie `Hokage-Residenz` oder
`Broflovski-Residenz` bleiben dadurch erhalten.

## 3. Zwei Leitern: Person und Thema

Ein „Anker" ist der belegte Anknüpfungspunkt. Seit 2026-11-08 gibt es **zwei**
Leitern, weil Personenbezeichnung und Brief-Thema unterschiedliche Anforderungen
haben. Vorher zog beides dieselbe Leiter — deshalb stand fast immer ein Alias im
Betreff und der Gegenstand der Figur kam praktisch nie vor (gemessen: 1,4 %).

**Personenbezeichnung** (`bezeichne()` → `waehleAnker()`):

| Priorität | Feld | Bedingung |
| :--- | :--- | :--- |
| 1 | `alias` | kein Platzhalter, keine bloße Wiederholung des eigenen Namens |
| 2 | `firma` | nur wenn der Wert **eine** Organisation benennt |
| 3 | `hooks` | freie Wahl aus den vorhandenen Stichwörtern |
| 4 | `franchise` | letzter belegter Wert; immer vorhanden |

**Thema des Briefes** (`getCharHook()`) — Hook zuerst:

| Priorität | Feld | Bedingung |
| :--- | :--- | :--- |
| 0 | Alltags-Pool | in rund 35 % der Ziehungen ersetzt eine trockene Amts-Banalität den Hook |
| 1 | `hooks` | ein zufälliger Gegenstand der Figur |
| 2 | `alias` | wie oben |
| 3 | `firma` | wie oben |
| 4 | `franchise` | letzter belegter Wert |

Der Alltags-Pool ist bewusst amtsförmig („ein nicht zugeordneter Pfandbon über
0,25 €", „die falsch befüllte Biotonne") und kollidiert mit der epischen Figur.
`getCharHook(char, rnd)` nimmt eine optionale Zufallsquelle, damit die
35-%-Schwelle deterministisch testbar ist.

Der Grund für die Trennung ist sprachlich: „Bruce Wayne, bekannt für Doppelleben"
wäre als Personenbezeichnung falsch, „zum Vorgang: Batarang" ist als Thema genau
richtig. Deshalb bleibt `bezeichne()` bei Alias-first, während `getCharHook()`
aggressiv auf die Hooks zugreift.

### 3.1 Warum `firma` gefiltert wird

`firma` enthält bei den Comic-Figuren häufig einen Berufs-Blob statt eines
Arbeitgebers:

```
"Musician, adventurer, author; formerly talk show host"
"Haus Stark (Geburtshaus), Faceless Men (zeitweilig)"
```

Solche Werte werden verworfen, sobald sie `;`, `/` oder `formerly`/`ehemalig`
enthalten oder länger als 60 Zeichen sind. Klammerzusätze wie `(freelance)` entfallen.

Ein Alias, der nur den eigenen Namen wiederholt (`Ron` für *Ron Weasley*,
`Bruce Wayne` für *Batman*), ist kein Thema und wird übersprungen.

### 3.2 Warum `alias` in der Personenbezeichnung vorn bleibt

`alias` ist bei 350 von 351 Figuren gefüllt, `hooks` bei 349. Für die
Personenbezeichnung ist der Alias die belastbarere Aussage: Er ist ein Name,
keine Deutung. Ein Hook als Zusatz („bekannt für …") wird nur noch verwendet,
wenn eine Figur weder Alias noch Organisation hat.

### 3.3 Bestand der Hooks (Stand 2026-12-09)

| Kennzahl | Wert |
| :--- | :--- |
| Figuren mit mindestens einem Hook | 349 von 351 (99,4 %) |
| Hooks insgesamt | 861 |
| Hooks je Figur | 2,45 im Schnitt |

Aufnahmeregel für neue Hooks: **nur konkrete Gegenstände** (Gegenstand, Werkzeug,
Waffe, Fahrzeug, Artefakt, Tier, Kleidungsstück, Gericht). Keine Orte, keine
Konzepte („Doppelleben"), keine Attacken („Rasengan"), kein Eigenname der Figur.
Grund: Der Hook wird als Doppelpunkt-Nachtrag eingesetzt; Orte und Konzepte lesen
dort schief, und ein Hook mit Figurnamen macht `bezeichne()` kaputt.

Zwei Figuren haben keine belegbaren Gegenstände (`Dele Adebayo`, `Krachbumm-Ente`).
Sie können deshalb nicht Absender sein, wohl aber Empfänger oder Beteiligte.

### 3.4 Eigene Spalte `fahrzeug`

Das Tupel-Schema hat 15 Spalten; die letzte ist `fahrzeug`. Sie trägt
Fahrzeuge, Raumschiffe, Fluggeräte und Reittiere, die zuvor als Hook geführt
wurden (Batmobil, DeLorean, TARDIS, X-Wing, Pferd, Besen …), sowie eindeutige
Fahrzeugnamen aus dem `hinweis` (Millennium Falcon, Black Pearl, USS
Enterprise). 35 der 351 Figuren haben einen Eintrag.

`resolveFahrzeug(char)` liest und bereinigt das Feld. `generateNerdText()` baut
es als **zweiten Comedy-Anker** in `abmahnung`, `beschwerde`, `schadensersatz`,
`auskunft` und `mahnung` ein: vorschriftswidriges Abstellen, fehlende
Feinstaubplakette oder überfällige Hauptuntersuchung. In positiven Szenarien
bleibt das Fahrzeug außen vor.

### 3.5 Text-Grammatik (`expandText`)

Die Szenariotexte enthalten eine kleine Tracery-Grammatik:

- `[Variante A|Variante B]` wählt inline eine Variante.
- `{tag}` löst einen Eintrag aus `TEXT_BAUSTEINE` auf; `{par_nr}` und
  `{abs_nr}` sind deterministische Zahlen-Generatoren (1–24 bzw. 1–9).
- `expandText(vorlage, kontext, rnd)` arbeitet rekursiv, sodass Tags wieder
  Varianten und Varianten wieder Tags enthalten dürfen.

`generateNerdText()` ergänzt zusätzlich drei lebendige Einschübe: den
Doppel-Fahrzeug-Clash (beide Seiten haben ein Fahrzeug), einen
Hausordnungs-Hinweis bei gleichem Franchise und wechselnde Rollen für die
Dritten (Durchschrift, Protokollführung, sachverständige Begutachtung,
Sammelakte). Alle Zufallsentscheidungen laufen über die optionale
`rnd`-Quelle und sind damit testbar.

## 4. Betreff und Text

Der Betreff setzt das Thema als Nachtrag hinter einen Doppelpunkt. Es gibt sechs
Briefgattungen; **Betreff und Text stammen aus derselben Gattung**, damit
Überschrift und Inhalt nicht auseinanderlaufen:

| Gattung | Betreffmuster |
| :--- | :--- |
| Kündigung | `Außerordentliche Kündigung: <Thema>` |
| Beschwerde | `Dienstaufsichtsbeschwerde: <Thema>` |
| Schadensersatz | `Schadensersatzforderung: <Thema>` |
| Auskunft | `Auskunftsersuchen: <Thema>` |
| Abmahnung | `Abmahnung und Unterlassungsaufforderung: <Thema>` |
| Kooperation | `Angebot einer gemeinsamen Klärung: <Thema>` |

Grund für den Doppelpunkt: Das Thema ist ein nacktes Substantiv ohne bekannten
Kasus. „im Umgang mit Handtuch" wäre grammatisch falsch, „zum Vorgang: Handtuch"
ist kasusneutral und klingt bürokratisch.

Der Text verwendet ausschließlich:

- den Absender mit Personenbezeichnung aus §3,
- den Hook **des Absenders** als Thema (nicht den einer zufälligen Figur),
- den Empfänger mit Namen,
- die belegten Orte beider Seiten,
- die gewürfelten Drittfiguren als **Beteiligte** in einem Schlusssatz.

Frei erfunden ist allein die **Handlung** des Briefes. Sie ist Fiktion des
Testbriefs und behauptet nichts über die Figur.

### 4.1 Besetzung

| Rolle | Regel |
| :--- | :--- |
| Absender | A-Tier (Ikone) mit Hook; Thema ist einer ihrer Hooks |
| Empfänger | anderes Franchise, bevorzugt B/C-Tier (Nebenfigur) |
| Beteiligte | 0–3 Figuren aus dem Rest, nur im Schlusssatz genannt |

Der A-Tier-Score ist ein reiner Proxy aus dem `figuren.json`-Schema (max. 8):
Alias +3, mindestens zwei Hooks +1, mindestens drei Hooks +1, Firma, Ort und
bürgerlicher Name je +1. Ab 8 gilt eine Figur als Ikone (rund 90 der 351).
Kleine Pools ohne A-Tier oder ohne fremdes Franchise fallen sauber auf die
bisherigen Hook- und Identitätsfilter zurück.

`franchise` wird für den Vergleich normalisiert (`Marvel Comics` → `Marvel`,
`Das Lied von Eis und Feuer` → `Game of Thrones`, `BioShock Infinite` → `BioShock`,
`Red Dead Redemption 2` → `Red Dead Redemption`), damit kein Universum an sich
selbst schreibt.

### 4.2 Messung statt Augenmaß

`tools/measure.mjs brief` erzeugt Briefe über dieselben exportierten
Funktionen (`waehleBesetzung`, `getCharHook`, `waehleSzenario`,
`generateNerdText`) und prüft:

| Prüfung | Soll |
| :--- | :--- |
| Absender hat Hook | 100 % |
| Hook im Betreff | 100 % |
| Hook im Text | 100 % |
| Franchise-Kreuzung | 100 % |
| häufigster Hook | < 8 % |
| Szenarien | je 10–25 % |

Das Skript endet mit Exit-Code 1, sobald eine Grenze verletzt ist.

### 4.3 Fiktive Adressen und die PLZ-Erkennung

Der Ortsindex kennt nur echte deutsche Orte. Programmatisch gesetzte
Testbrief-Adressen würden deshalb sonst umgeschrieben oder würden ein
Vorschlags-Popover öffnen: aus „Kleve" wird „47533 Kleve", und bei einer
Fantasy-Firma startet der Großkunden-Lookup.

`setField()` markiert die vier Adressfelder (`empfaenger-ort`,
`empfaenger-firma`, `absender-ort`, `rucksendeangabe`) deshalb mit
`data-autofill-aus`. Die Adress-Erkennung überspringt markierte Felder
vollständig — Orts-Auflösung, Großkunden-Lookup und die Geoapify-Abfrage
für die Absender-PLZ.

Die Marke fällt beim ersten echten `input`-Ereignis mit `isTrusted === true`
wieder weg. Selbst getippte Adressen werden also weiterhin aufgelöst; nur die
Eingaben des Generators bleiben unangetastet.

Ergänzungen aus der 15-Spalten-Migration:

- Weicht `buergerlicherName` von `name` ab, zeigen `fuelleBrief()` und
  `buildAnschriftLines()` den bürgerlichen Namen („Bruce Wayne“ statt
  „Batman“). Ein Alias-Zusatz („, gen. …“) wird nicht mehr erzeugt
  (Vorgabe 2026-12-11).
- Fehlt `plz`, ist aber `ort` gesetzt, liefert `resolvePlz()` eine
  deterministische Sektor-PLZ `9xxxx` (Hash aus dem Ort), gecacht in
  `plzWahl`; ohne Ort bleibt die Zeile leer.

Die Anrede zieht `fuelleBrief()` aus `salutationVarianten()` — derselben
Liste, die das Anrede-Popover anbietet: formal („Sehr geehrte/r“, „Sehr
verehrte/r“), höflich („Guten Tag“, mit Tageszeit), locker („Hallo“, „Liebe/r“)
und neutral („Sehr geehrte Damen und Herren“; bei fehlendem Ansprechpartner
auch die Team-Formen). Gleichverteilt und passend zum Empfänger; der Gruß
folgt dem Stil der gezogenen Anrede (2026-12-11).

Fehlt eine Straße („keine feste Anschrift“, z. B. Piccolo), setzt
`fuelleBrief()` eine plausible Zufallsstraße mit Hausnummer ein
(`zufallsStrasse()`, Anzeige-Fallback, kein Datenfakt).

Der Testbrief setzt `data-testbrief="true"` am `<html>`. Solange es steht,
blendet `sheet-common.css` alle `placeholder`-Ghosttexte auf dem Blatt aus
(„Firma / Institution (optional)“, „Straße & Hausnummer“). Manuelles Leeren
eines Blattfelds (`input` mit `isTrusted`) oder der Reset entfernt das
Attribut wieder — dann sind die Platzhalter zurück.

## 5. Testfälle (gemessen am Bestand vom 2026-11-08)

| Figur | Fall | Straßenzeile | Themenquelle |
| :--- | :--- | :--- | :--- |
| Harry Potter | echte Straße + Vorbehalt | `Ligusterweg 4` | `Feuerblitz` |
| Ron Weasley | Gebäude, keine Straße | `Der Fuchsbau` | `Deluminator` |
| Spider-Man | Straße + Klammerzusatz | `20 Ingram Street` | `Netzschleuder` |
| Batman | erfundene Hausnummer | `Wayne Manor` | `Batarang` |
| Thanos | Schiff | `Sanctuary` | `Unendlichkeitshandschuh` |

Bestand nach den Regeln: **317 von 325** Figuren sind briefbar. Die 8 übrigen haben
keinen belegten Ort (`Unbekannt`, `Unbekannte Stadt`) und werden nicht gezogen.
58 Figuren erhalten eine leere Straßenzeile, weil ihr einziger Wert ein generierter
Platzhalter war.

## 6. Offene Datenbefunde

Diese Punkte sind **Datenqualität**, nicht Laufzeitlogik. Sie werden durch
Kuratierung der JSON gelöst, nicht durch weitere Regeln im Code:

- 63 Werte in `strasse` folgen dem Muster `<Figurenname>-Residenz <n>` und sind
  erfunden. Aktuell werden sie zur Laufzeit verworfen.
- `ort` enthält teils Postleitzahlen, die zu fiktiven Städten gehören
  (`10001 Gotham City`). Die Laufzeit prüft keine PLZ; hier ist Kuratierung nötig.
- `franchise` führt 106 verschiedene Werte, darunter Figurennamen statt Reihen.

## 7. Generalisierbarkeit

Die Trennung „Faktenbestand (JSON) / Auswahlregeln (Laufzeit)" ist nicht
projektspezifisch. Für die `llm_boilerplate` übertragbar ist das Muster:

1. Platzhalter und Scheinwerte werden gegen das eigene Vokabular erkannt, nicht
   gegen eine generische Blacklist.
2. Fallback-Leitern sind explizit und nach Datenlage sortiert, nicht nach
   Plausibilität.
3. Eine leere Zeile ist ein gültiges Ergebnis, kein Fehlerzustand.
