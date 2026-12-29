---
id: faehigkeitsmatrix
title: "Fähigkeitsmatrix — Aufgaben, Dateien, Aufrufer, Entscheidungen"
type: reference
status: active
created: '2026-12-29'
updated: '2026-12-29'
tags:
  - din-briefneo
  - meta
  - inventar
summary: "Eine Zeile pro Fähigkeit: Problem, Dateien/Belege, Typ, Aufrufer, Eingang/Ausgang, Format, Abhängigkeiten, Überlappung und Entscheidung. Stand main bd06af3, aus dem Script-Inventar verifiziert, keine neue Inventurrunde."
doc_links:
  - [[tooling-overview]]
  - [[ID-REGISTER]]
  - [[Feature-Matrix]]
code_links:
  - package.json
  - tools/fitness.mjs
  - tools/runtime.mjs
depends_on:
sections:
  - anwendung
  - addons
  - tools-gates-tests
  - ci-deploy
  - altlast-trash
  - entscheidungen-offen
---

# Fähigkeitsmatrix — DIN-BriefNEO

Stand: `main` `bd06af3` (2026-12-29). Eine Zeile pro **Fähigkeit/Aufgabe**,
nicht pro Datei. Quelle ist das Script-Inventar vom selben Tag, gegen diesen
Stand verifiziert; keine neue Inventurrunde. Unbekanntes ist als **offen**
markiert, nichts geraten. Testbrief: **behalten, unverändert** (Luigi-Gesetz).

Spalten: Problem/Aufgabe | Dateien/Belege | Typ | Aufrufer |
Eingang → Ausgang | Format | Abhängigkeiten | Überlappung | Entscheidung.

## Anwendung

| Problem/Aufgabe | Dateien/Belege | Typ | Aufrufer | Eingang → Ausgang | Format | Abhängigkeiten | Überlappung | Entscheidung |
|---|---|---|---|---|---|---|---|---|
| Boot ohne FOUC, Thema vor Paint | `website/js/boot.js`, `website/js/boot-state.js`, `website/index.html:27` (CSP) | UI-Addon | Browser | HTML → DOM/Zustand vor Paint | JS | Browser-API | zwei Boot-Dateien, ähnliche Idee | behalten (Boot-Split ist Entscheidung) |
| App-Einstieg, Module initialisieren | `website/js/main.js` (427 LOC) | UI-Addon | Browser | Import-Graph → laufende App | JS | Browser-API | keine | behalten |
| EventBus, Command-Naht, Toasts | `website/js/core.js` (`registriereBefehl`) | UI-Addon | Browser | CustomEvent/Command → Handler | JS | Browser-API | keine | behalten |
| Briefzustand als SSoT | `website/js/state.js`, `website/js/schema.js` | UI-Addon | Browser | Werte/Meta → letterState | JS | Browser-API | keine | behalten |
| DOM↔State-Naht, Echo-Regel | `website/js/state-binding.js` | UI-Addon | Browser | DOM-Events ↔ State, Save-Anforderung | JS | Browser-API | keine | behalten |
| Feld-Abstraktion | `website/js/field.js` (52 LOC) | UI-Addon | Browser | Feld-ID → Wert/Format | JS | Browser-API | ähnliche Idee zu format/state | parken (Falten nur mit Messung) |
| Dokumentmodell und Render | `website/js/document.js` (1052 LOC) | UI-Addon | Browser | State → Blatt-DOM | JS | Browser-API | Monolith, mehrere Verantwortlichkeiten | parken (eigenes Issue) |
| Entwürfe modellieren/verwalten | `website/js/draft-model.js`, `website/js/draft-manager.js` | UI-Addon | Browser | Entwürfe ↔ Liste/Auswahl | JS | Browser-API | keine | behalten |
| Persistenz Text, Import/Export | `website/js/persistence.js` (922 LOC, 23 Exporte) | UI-Addon | Browser | State ↔ localStorage/Datei | JS | Browser-API | Monolith | parken (eigenes Issue) |
| Binär-Blobs speichern | `website/js/binary-storage.js` | UI-Addon | Browser | Blob ↔ IndexedDB | JS | Browser-API | keine | behalten |
| Adresseingabe, Vorschläge, Paste | `website/js/address.js` (1127 LOC), `website/js/address-paste.js`, `website/js/suggestion-list.js` | UI-Addon | Browser | Eingabe → Empfängerfelder | JS | Browser-API | address.js Monolith | behalten, Aufteilung parken |
| Offline-PLZ/Ortsdaten | `website/js/address-data.js` (1394 LOC) | Build-Daten | Browser | PLZ → Ort/Vorschlag | JS/Datendatei | Browser-API | Daten+Logik gemischt | behalten |
| Online-Adresssuche optional | `website/js/geoapify-addon.js` (612 LOC), `website/js/geo-cache.js` | UI-Addon | Browser | Anfrage → Vorschläge, Cache | JS | externes Tool (Geoapify, opt-in) | liegt in `js/` statt `addons/` | parken (Inhaltsentscheidung Luigi) |
| Anrede/Gruß erzeugen | `website/js/salutation.js` | UI-Addon | Browser | Name/Titel → Anrede/Gruß | JS | Browser-API | keine | behalten |
| Formatierung (Datum, IBAN u. a.) | `website/js/format.js` | UI-Addon | Browser | Rohwert → Anzeige | JS | Browser-API | keine | behalten |
| Datum wählen nativ | `website/js/date-picker.js` (`showPicker()`) | UI-Addon | Browser | Klick → natives Datum | JS | Browser-API | keine | behalten |
| Zoom/Nachtpalette | `website/js/ansicht.js` | UI-Addon | Browser | Regler → CSS-Tokens | JS | Browser-API | OKLCH/WCAG-Duplikat zu `tools/contrast.mjs`, Drift belegt | zusammenführen oder Badge löschen (Luigi-Entscheidung) |
| Einstellungen/Seitenleiste | `website/js/settings.js` (673 LOC) | UI-Addon | Browser | Schalter → State/CSS | JS | Browser-API | viele Verantwortlichkeiten | behalten |
| Signatur-Slot/Bild | `website/js/signature.js` | UI-Addon | Browser | Bild/Offset → Slot im Fluss | JS | Browser-API | keine | behalten |
| Schrift-Upload/Feature | `website/js/font-feature.js` (454 LOC) | UI-Addon | Browser | Font-Datei → Blatt-Schrift | JS | Browser-API | Addon-Grenze: liegt in `js/` | in Modul/Addon (Boot/FOUC-Nachweis nötig) |
| Markdown-Export | `website/js/export-markdown.js` | UI-Addon | Browser | State → Markdown-Datei | JS | Browser-API | keine | behalten |
| Mehrseiten-Umbruch | `website/js/multipage-controller.js` | UI-Addon | Browser | Inhaltshöhe → Seiten | JS | Browser-API | Formel 3× im Repo, Extraktion spart netto nichts | behalten, Ratsche statt Abstraktion |
| Ein Tab pro Profil | `website/js/tab-lock.js` | UI-Addon | Browser | Storage-Event → Sperr-Dialog | JS | Browser-API | keine | behalten |
| Agenten-API im Browser | `website/js/api.js` (`window.dinApi`) | UI-Addon | Browser/manuell | Aufruf → Brief-State | JS | Browser-API | Registry-Überlappung zu werkzeuge.js | behalten, SSOT klären |
| Agenten-Registry/Ausführung | `website/js/werkzeuge.js` (944 LOC, 15 Werkzeuge) | UI-Addon | Browser | Werkzeugname → Ausführung, llms.txt-Quelle | JS | Browser-API | dritte Registry neben api/din | behalten (SSOT), Sichten generieren |
| Live-Kanal zum Agenten | `website/js/live-bridge.js` | UI-Addon | Browser/manuell | HTTP lokal ↔ Registry | JS | Browser-API, lokaler Dienst | keine; Risiko opt-in ohne Token | behalten, Risiko offen |
| Debug-UI | `website/addons/debug-panel/debug-panel.js` | Diagnose | Browser/manuell | Messwerte → Panel | JS | Browser-API | Markup/CSS statisch im Kern (FOUC-Guard) | behalten (Addon, Schritt 5) |
| Addon-Registry/Dispatcher | `website/js/addons.js` | UI-Addon | Browser | Schalter → activate/dispose | JS | Browser-API | keine | behalten |

## Addons

| Problem/Aufgabe | Dateien/Belege | Typ | Aufrufer | Eingang → Ausgang | Format | Abhängigkeiten | Überlappung | Entscheidung |
|---|---|---|---|---|---|---|---|---|
| Testbriefe erzeugen | `website/addons/testbrief/testbrief.js` (1833 LOC, 49 Exporte), `figuren.json` | UI-Addon | Browser | Figur/Daten → Testbrief | JS/JSON | Browser-API | Monolith | **behalten, unverändert** |
| Umschlag-Vorschau | `website/addons/brieffenster/` | UI-Addon | Browser | Adresse → Fenster-Geometrie | JS/CSS | Browser-API | keine | behalten |
| Fokusmodus | `website/addons/fokusmodus/` | UI-Addon | Browser | Schalter → Ansicht | JS/CSS | Browser-API | keine | behalten |
| Fristenrechner | `website/addons/fristenrechner/` | UI-Addon | Browser | Datum/Frist → Ergebnis | JS/CSS | Browser-API | Stylesheet-Loader identisch zu girocode | zusammenführen (Loader-Paar) |
| Geschäftsangaben | `website/addons/geschaeftsangaben/` | UI-Addon | Browser | Angaben → Fußzeile | JS/CSS | Browser-API | keine | behalten |
| EPC-QR/GiroCode | `website/addons/girocode/girocode.js`, `qrcodegen.js` (vendored Nayuki, 848 LOC) | UI-Addon | Browser | Zahlungsdaten → SVG-QR | JS | Browser-API | Stylesheet-Loader identisch zu fristenrechner | behalten, Loader zusammenführen; Fremdcode nicht anfassen |
| Bezugszeichen vorbereiten | `website/addons/bezugszeichen/` (`AKTIV = false`) | UI-Addon | niemand (ruhend) | Datenmodell → nichts Sichtbares | JS/CSS | Browser-API | keine | behalten, inaktiv per #49 |

## Tools, Gates, Tests

| Problem/Aufgabe | Dateien/Belege | Typ | Aufrufer | Eingang → Ausgang | Format | Abhängigkeiten | Überlappung | Entscheidung |
|---|---|---|---|---|---|---|---|---|
| Fitness-Score, Text-Invarianten | `tools/fitness.mjs` (1704 LOC) | Gate/Generator | CI/npm/din | Repo → Score/Exit, schreibt `docs/STRUCTURE.md` | MJS | Node-Stdlib, tsc | Gate+Generator in einer Datei | behalten, Motor-Entkopplung parken (#55) |
| Gesetzes-Sonden | `tools/laws.mjs` (1908 LOC, 8 Sonden) | Gate | fitness | Repo → Befunde | MJS | Node-Stdlib | nur über fitness verdrahtet | behalten |
| Antipattern-Ratsche | `tools/antipatterns/{base,web,project}.json` (125 Regeln) | Gate | fitness/CI | Muster → Treffer/Exit | JSON | Node-Stdlib | keine | behalten |
| No-Fly-Tabubegriffe | `tools/no-fly.mjs` | Gate | CI/npm | Repo → Exit | MJS | Node-Stdlib | Teilmenge der Ratsche, eigener Zweck | behalten |
| Kontrast messen | `tools/contrast.mjs` | Gate | CI/npm | OKLCH-Tokens → Kontrastwerte/Exit | MJS | Node-Stdlib | Duplikat/Drift zu `ansicht.js`-Badge | behalten, Badge-Entscheidung offen |
| Browser-Laufzeit, Tests, CDP | `tools/runtime.mjs` (1028 LOC) | Gate/Diagnose | npm/CI | Chromium → Testergebnis/Exit | MJS | Node-Stdlib, Chromium | CDP-Client dupliziert in measure | behalten (tragende Infrastruktur) |
| Messen (PDF/Layout/Pixel) | `tools/measure.mjs` (706 LOC) | Diagnose | manuell/din | Chromium → Messwerte | MJS | Node-Stdlib, Chromium | echtes CDP-Duplikat zu runtime, Verhalten nicht identisch | zusammenführen (nur CDP-Schicht, Restdifferenz benennen) |
| FOUC-Matrix | `tools/fuzz-fouc.mjs` (922 LOC) | Gate | CI/npm | 128 Fälle → Exit | MJS | Node-Stdlib, Chromium | keine | behalten |
| Seitenleisten-Budget G2 | `tools/seitenleisten-budget.mjs` | Gate | CI/npm | Layout → Exit | MJS | Node-Stdlib, Chromium | sidebar-xray ist Obermenge | behalten |
| Blatt-Scroll G7 | `tools/blatt-scroll.mjs` | Gate | CI/npm | Layout → Exit | MJS | Node-Stdlib, Chromium | keine | behalten |
| Sidebar-Diagnose | `tools/sidebar-xray.mjs` (297 LOC) | Diagnose | manuell | Layout → Bericht | MJS | Node-Stdlib, Chromium | unverdrahtet, Obermenge des Budget-Gates | behalten als Diagnose oder löschen (Luigi) |
| Browser-Audit-Seite | `tools/browser-audit.html` (563 LOC) | Diagnose | niemand | Browser → Bericht | HTML/JS | Browser-API | unverdrahtet, verstößt gegen eigene Regeln | löschen nach Abgleich (Kandidat) |
| Daten/Doku generieren | `tools/content.mjs` (1375 LOC) | Generator/Build-Daten | npm/din/CI | Quellen → PLZ-Daten, llms.txt, Dossier, Backlog | MJS | Node-Stdlib | drei Verantwortlichkeiten, Großkunden ohne Provenienz | parken (Aufteilung eigenes Issue) |
| Werkzeug-Katalog/CLI | `tools/din.mjs` (461 LOC) | Diagnose | manuell/npm | Befehl → Dispatch/Katalog | MJS | Node-Stdlib | dritte Registry neben package.json/werkzeuge.js | behalten, Katalog generieren |
| Dev-Server/Browser starten | `tools/dev.sh` (411 LOC) | Diagnose | manuell | Aufruf → Server+Browser | Shell | Bash, Chromium | Bash-Duplikat von runtime-Logik | ersetzen durch runtime-Aufrufe (prüfen) |
| Fonts subsetten | `tools/fonts/subset_fonts.py` (204 LOC) | Build-Daten | manuell | Font → woff2-Subset | Python | externes Tool (fontTools, undeklariert) | keine | behalten, Abhängigkeit deklarieren |
| Doku-Index erzeugen/prüfen | `tools/docs-index.mjs` | Generator/Gate | CI/npm | docs/ → Index-Abschnitt/Exit | MJS | Node-Stdlib | einer von vier Doku-Generatoren | behalten |
| Fixture-Konsistenz | `tools/fixture.mjs` (103 LOC) | Gate | CI/Hook | Fixtures → Exit | MJS | Node-Stdlib | keine | behalten |
| Farb-Tokens spiegeln | `tools/color-tokens.mjs` (63 LOC) | Build-Daten | manuell | CSS-Tokens → Spiegel | MJS | Node-Stdlib | Hand-Spiegel der CSS-Tokens | parken (Generierung prüfen) |
| Unit-/Verhaltenstests | `test/all.js` (9056 LOC, 515 Tests) | Gate | npm/CI | Chromium → Ergebnis/Exit | JS | Browser-API, Chromium | Monolith, eigenes Mini-Framework | parken (eigenes Issue) |
| Korpus-Tests | `test/corpus/run.js` (96 LOC) | Gate | npm/CI | 80 Fälle → 7 ok / 4 known / Rest skip | JS | Node-Stdlib | Partition-Versprechen offen | behalten, Lücke offen |
| npm-Scripts verdrahten | `package.json` (24 Scripts, 0 Dependencies) | CI-Deploy | npm/CI | Befehl → Tool-Aufruf | JSON | Node-Stdlib, Biome global | check:fast/full Shell-Orchester dupliziert | behalten, Biome deklarieren |

## CI und Deploy

| Problem/Aufgabe | Dateien/Belege | Typ | Aufrufer | Eingang → Ausgang | Format | Abhängigkeiten | Überlappung | Entscheidung |
|---|---|---|---|---|---|---|---|---|
| Fitness/Checks in CI | `.github/workflows/fitness.yml` | CI-Deploy | CI | Push/PR → Checks | YAML | GitHub Actions, Chromium | Pfadfilter lässt `biome.json` ungeprüft | behalten, Filter prüfen |
| Deploy GitHub Pages | `.github/workflows/` (Deploy-Workflow) | CI-Deploy | CI | main → Live-Seite | YAML | GitHub Actions | ungegatet parallel zu Fitness | zusammenführen (Deploy ans Gate) |
| PLZ-Daten-Update | Bot-Commit im Workflow | Build-Daten | CI | Quelle → Daten-Commit | YAML | GitHub Actions | `GITHUB_TOKEN` + skip-ci: deployed nie | ersetzen/fixen (still veraltet) |
| Abhängigkeiten aktualisieren | kein Dependabot vorhanden | CI-Deploy | niemand | — | — | — | Biome-Version dreifach hartcodiert | offen (Luigi-Entscheidung) |

## Altlast `.trash/` (gruppiert)

| Problem/Aufgabe | Dateien/Belege | Typ | Aufrufer | Eingang → Ausgang | Format | Abhängigkeiten | Überlappung | Entscheidung |
|---|---|---|---|---|---|---|---|---|
| Historische Skripte aufbewahren | `.trash/` (43 Skripte, 6605 LOC) | Diagnose | niemand | — | JS/Python/Shell | offen je Datei | geschützte Invariante, nicht löschen | behalten, gruppiert |
| Wildcard-Freigaben schreiben | `.trash/enable_auto_approval.py` | Diagnose | niemand | Start → Freigabe-Dateien | Python | offen | gefährlichster toter Pfad | parken (nie starten, Luigi entscheidet) |

## Entscheidungen offen

- Kontrast-Badge in `ansicht.js`: löschen oder an CI binden (G3).
- Unverdrahtete 1566 LOC (sidebar-xray, browser-audit, measure-Gate): löschen oder verdrahten.
- Geoapify-Addon-Grenze und Live-Kanal ohne Token: Inhalts-/Sicherheitsentscheidung.
- A38-Allowlist: toter Check, echte Aufrufe als Template-Literale unsichtbar, Schutz nur CSP — eigener Sicherheits-PR mit Negativ-Fixtures.
- Registries (api/werkzeuge/din/package.json): eine SSOT, generierte Sichten, eigener Plan.
- Monolithen (test/all.js, document.js, persistence.js, address.js, content.mjs): eigene Issues, keine blinde Aufteilung.
