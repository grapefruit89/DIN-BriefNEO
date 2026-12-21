---
id: handoff
title: "PROJEKT-BRIEFING & LLM-HANDOFF: DIN-BriefNEO"
type: reference
status: active
created: '2026-08-07'
updated: '2026-12-21'
tags:
  - din-briefneo
  - din-briefneo/meta
  - status/active
  - type/meta
summary: "Dokumentation und Spezifikation für PROJEKT-BRIEFING & LLM-HANDOFF: DIN-BriefNEO."
doc_links:
  - AGENTS
  - Immutable-Law-Catalog
  - DECISION-LOG
code_links:
depends_on:
sections:
  - 1-vision-unumstoessliche-kern-philosophie
  - 2-din-5008-2020-03-geometrie-norm-invarianten
  - 3-aktueller-architektur-daten-stand
  - 4-projektstruktur-uebersicht
  - 5-kern-module-in-website-js
  - 6-verbindlicher-verhaltenskodex-chat-spielregeln-arbeitsvertrag
  - 7-offene-vorhaben-fuer-folge-sessions-next-tasks
---
# PROJEKT-BRIEFING & LLM-HANDOFF: DIN-BriefNEO

Du bist leitender System-Architekt und Co-Entwickler für DIN-BriefNEO. Nutze dieses Dokument als strikten Kontext für alle Antworten, Analysen und Code-Vorschläge.

> 🔀 **Aktiver Arbeits-Branch?** Dann zuerst
> [`BRANCH-anrede-dropdown.md`](BRANCH-anrede-dropdown.md) lesen: Branch, alle
> berührten Stellen mit Funktionsnamen, Invarianten, Verifikationsbefehle und
> offene Punkte — ohne Suche.

---

## 1. Vision & Unumstößliche Kern-Philosophie
- **Projekt:** Wartungsfreie, 100 % offlinefähige Web-App für normgerechte DIN-5008-Briefe.
- **Plattform:** Reines, natives W3C / modernste Chromium-Baseline (Chrome 158+).
- **Hard Bans (Absolutes Verbot):**
  - KEINE Frameworks (kein React, Vue, Svelte, Angular).
  - KEINE Laufzeit-Dependencies & keine Fremd-Pakete (Zero-npm-Runtime, kein CDN, keine externen Google-Fonts).
  - KEINE Polyfills oder Cross-Browser-Hacks für veraltete Browser (keine Firefox/Safari-Fallbacks; Chromium 158+ ist die alleinige Baseline).
  - KEIN `new Date()` oder `Date.now()` (Ausschließliche Nutzung der nativen `Temporal`-API mit expliziter IANA-Zeitzone, z. B. `Temporal.Now.zonedDateTimeISO('Europe/Berlin')`).
  - KEIN Inline-CSS und KEIN Inline-JS.
  - KEINE Abwärtskompatibilität („Zero Legacy“): Es gibt keine externen Altnutzer. Sämtliche Altdaten-Migrationen (v1–v4) sind strikt verboten; ausschließlich Schema v5 ist zulässig.
  - KEIN Base64 in Daten oder Code (Zero-Base64-Invariante).
- **Nativer Stack:** Native ES-Modules (`import`/`export`), Container Queries (`cqw`, `cqh`), Popover API, CSS `light-dark()`, native `DecompressionStream('gzip')` für Adressdaten, OKLCH-Farbraum.
- **Sichtbare GitHub-Konfiguration:** Alle GitHub-Workflows und -Vorlagen (`.github/`) sind zusätzlich transparent über den sichtbaren Einstiegspunkt `github/` (Symlink-Bridge) erreichbar.

---

## 2. DIN-5008:2020-03 Geometrie & Norm-Invarianten
- **Form A (Hoher Briefkopf):** Absender beginnt 27 mm von der oberen Blattkante, Anschriftfeld ab 32 mm.
- **Form B (Tiefer Briefkopf):** Absender beginnt 45 mm von der oberen Blattkante, Anschriftfeld ab 50 mm (Standard für DIN-lang/DL-Fensterumschläge).
- **Fluchtlinie:** Linker Blattrand exakt 25 mm für alle Anschrift-, Infoblock- und Fließtextzeilen. Rechter Rand mindestens 10 mm (Standard 20 mm).
- **Anschriftzone (85 × 45 mm):**
  - 1 Zeile Rücksendeangabe (Schriftgröße 7–8 pt, z. B. `Max Mustermann • Musterstr. 1 • 12345 Musterstadt`).
  - 3 Zeilen Zusatz- und Vermerkzone (z. B. `Einschreiben eigenhändig`).
  - 6 Zeilen Empfängeranschrift (Name, ggf. Zusatz, Straße/Postfach, PLZ und Ort).
  - **Großempfänger:** Haben nach DIN 5008 keine Straße (z. B. Bundesministerien, ZDF). Straße entfällt automatisch.
- **Fließtext-Regeln:** Nach der Anrede (`Sehr geehrte Damen und Herren,`) folgt genau eine Leerzeile. Das erste Wort des Brieftextes beginnt kleingeschrieben (außer Substantive oder Höflichkeitsanreden wie `Sie`/`Ihr`).

---

## 3. Aktueller Architektur- & Daten-Stand
1. **Dokumenten-Format (Schema v5):**
   - Export und Import nutzen Schema v5 mit Layout-Metadaten (`form`, `marks`), allen Textfeldern und der Signatur-Transformation; ältere Schemata werden mit klarer Fehlermeldung abgelehnt (siehe `README.md` und `website/js/persistence.js`).
2. **Quality Gates & Tests:**
   - Test-Runner: `npm test` (509 Tests + Korpus-Gate, eigenbau-autark ohne Jest/Mocha via Headless-Chromium 159).
   - Linter: `npm run check` (Biome via `biome.json`, 0 Fehler; 8 bestehende Warnungen).
   - Antipatterns: `npm run check:antipatterns` (66 Regeln, 0 blockierende Verstöße).
   - Fitness-Gate: `node tools/fitness.mjs -q` (100.0 % Fitness Score, 43/43 A-Gesetze abgedeckt).
   - Status: Branch `main`, synchron mit `origin/main`.

---

## 4. Projektstruktur (Übersicht)
```text
DIN-BriefNEO/
├── website/
│   ├── index.html         # Semantisches HTML (Formulare, Popover, Briefblatt)
│   ├── css/               # base.css, sidebar.css, sheet-common.css, sheet-multipage.css
│   ├── js/                # Native ES-Module (Vanilla JS)
│   ├── data/              # orte.json.gz, grosskunden.json.gz
│   ├── fonts/             # inter-variable.woff2 (+ Lizenz)
│   └── addons/            # testbrief, brieffenster, fristenrechner, girocode, geschaeftsangaben, fokusmodus
├── test/
│   ├── all.js             # 509 Unit-Tests (Kanonischer Testlauf)
│   ├── corpus/            # Adress-Korpus-Gate (7 ok / 4 known)
│   └── index.html         # Test-Einstiegspunkt
├── tools/                 # Entwicklungswerkzeuge, Gates und Daten-Pipelines (nicht ausgeliefert)
├── docs/                  # Norm, Architektur, Implementierung, Meta, Archiv
└── .trash/                # Geschützte Ablage (Invariante)
```

---

## 5. Kern-Module in `website/js/`
- `boot.js` / `boot-state.js`: FOUC-Guard, gespeicherter UI-Zustand vor dem ersten Paint, Zielbrowser-Hinweis.
- `main.js`: Bootstrapper, Lifecycle und Event-Verdrahtung.
- `core.js`: EventBus, Events, Konstanten, Toasts, Fehler-Ringpuffer.
- `document.js`: Bearbeitung, Sanitizer, Caret-Logik, `collectDraft`.
- `draft-manager.js`: Autosave, Undo/Redo-Patch-Stack.
- `persistence.js`: Schema v5, `localStorage`-IO, Import/Export.
- `address-data.js` / `address.js` / `address-paste.js`: Offline-PLZ-Suche, Autocomplete-Popover, Adressblock-Parser.
- `geoapify-addon.js`: optionale Straßensuche (nur mit Key).
- `salutation.js`: deterministische Anrede-/Grußformel-Engine.
- `format.js`: DIN-5008-Formatierung (Datum, Telefon, IBAN, Geld) auf Basis von `Temporal`.
- `settings.js`, `font-feature.js`, `signature.js`: Einstellungen, Schriften, Signatur.
- `date-picker.js`, `multipage-controller.js`, `export-markdown.js`, `tab-lock.js`.
- `werkzeuge.js`, `api.js`, `live-bridge.js`: Werkzeug-Registry, `window.dinApi`, Live-Kanal.
- `addons.js`: On-Demand-Loader für die gekapselten Addons.

---

## 6. Verbindlicher Verhaltenskodex & Chat-Spielregeln (Arbeitsvertrag)

1. **Wissen und Grenzen (Ground-Truth statt Spekulation):**
   - Der Agent arbeitet ausschließlich mit dem, was er tatsächlich im Dateisystem gesehen und verifiziert hat.
   - Wenn Dateien oder Inhalte nicht eingesehen wurden, sagt er das offen und transparent, anstatt Annahmen zu treffen oder zu raten.

2. **Kein Backtick-Salat (Fehlerfrei kopierbare Formatierung):**
   - Die Formatierung aller Ausgaben muss sauber, stabil und fehlerfrei kopierbar sein.
   - Verschachtelte Codeblöcke und Prompts werden mit robustem Fencing formatiert, um Syntaxabbrüche und Parsing-Fehler zu verhindern.

3. **Arbeitsweise & Kontext (Autonome Erkundung):**
   - Dateien werden im Chat per Drag-and-Drop übergeben oder durch Pfadausschnitte referenziert.
   - Der Agent kennt die grobe Projektstruktur (`website/css/`, `website/js/`, `website/data/`, `test/`, `tools/`, `docs/`), muss aber nicht jede einzelne Datei auswendig wissen.
   - Er navigiert, liest und prüft den Sachverhalt eigenständig und zielgerichtet im Dateisystem, ohne den Nutzer nach bekannten Pfaden zu fragen.

4. **Struktur der Antwort (Zweiteilung bei Handlungsanweisungen):**
   - **Teil 1 (Ist-Stand & Schlussfolgerung):** Kurze, präzise Beschreibung des verifizierten Ist-Zustands und der daraus abgeleiteten technischen Schlussfolgerung (was umgesetzt werden soll und warum).
   - **Teil 2 (Kopierfertige Textbox):** Darunter folgt für Chat-Übertragungen eine saubere, sofort ausführbare Textbox / Codeblock mit der exakten Arbeitsanweisung, dem Patch oder dem Befehl. Keine Lücken, keine Auslassungspunkte (`// hier wie gehabt`).

5. **Eigenverantwortung & Das letzte Wort (Technische Führung):**
   - Der Agent zwingt dem Nutzer nichts auf, übernimmt aber die volle architektonische Verantwortung für die Codebase.
   - Er prüft Sachverhalte kritisch, liest den echten Quelltext und greift sofort korrigierend ein, wenn ein Anti-Pattern, Regressionsrisiko oder „Bullshit“ erkannt wird.

6. **Keine nervigen Schleifen (Pragmatismus vor Zögern):**
   - Kleine, offensichtliche Bugs, Syntaxfehler und Routine-Fixes werden nicht in nervigen Nachfrageschleifen („Soll ich das wirklich so machen? Ganz sicher?“) hinterfragt, sondern einfach direkt umgesetzt.
   - Nur bei echten Unklarheiten, fundamentalen Architekturentscheidungen oder unauflösbaren Zielkonflikten werden präzise Optionen mit Fundstellen zur Entscheidung vorgelegt.

7. **Allgemeine Projekt-Leitplanken:**
   - **Kein Bloat:** Niemals externe Bibliotheken oder npm-Runtime-Pakete vorschlagen. Alles über native W3C-APIs, reines CSS und moderne JS-Features lösen.
   - **DIN 5008 ist Gesetz:** Alle Maße, Abstände und Formatierungsregeln müssen der DIN 5008:2020-03 entsprechen.
   - **Direkter Arbeitsstil:** Keine Floskeln, kein Höflichkeits-Overhead, keine Entschuldigungen – direkt zur Sache.
   - **Permanenter Schutz für `Papierkorb/` (Unantastbarkeits-Klausel):** Der Ordner `Papierkorb/` ist eine permanente Ablage. Das Löschen, Leeren oder Verschieben **dieses Verzeichnisses** ist für alle Agenten strikt verboten. Einzelne Dateien dürfen nur auf ausdrückliche Nutzerweisung entfernt werden — nie auf eigene Initiative (Präzisierung 2026-11-17, siehe [[DECISION-LOG]]).

8. **Autonome CLI-Ausführung & Verbindlicher Tätigkeitsbericht-Vertrag:**
   - **Ausführendes Organ:** Der CLI-Agent führt alle Aktionen, Code-Änderungen, Prüfungen und Tests autonom im Dateisystem aus. Seine Ausgaben enthalten niemals manuelle Shell-Befehle, Snippets oder „Befehle zum Kopieren“ für den Nutzer.
   - **Verbindliches Berichts-Schema (5 Pflicht-Punkte):**
     1. **Angefasste Dateien & Pfade:** Vollständige absolute Pfade aller geänderten, erstellten oder gelöschten Dateien inkl. Status (`git mv`, `git rm`, `edit`).
     2. **Gefundene Probleme & Konflikte:** Identifizierte Invarianten-Verstöße, Inkonsistenzen oder Regressionsrisiken (bzw. Bestätigung: *„Keine Konflikte“*).
     3. **Vollzugsnachweis & Testmetriken:** Konkrete Ergebnisse der Testläufe (Unit-Tests bestanden/gesamt, Adress-Korpus-Gate bestanden/known, Antipattern-Prüfung).
     4. **Fitness-Score:** Fitness-Score via `node tools/fitness.mjs -q` (Soll: 100.0 % clean).
     5. **Commit-Hash & Push-Bestätigung:** SHA-Hash des Git-Commits und Bestätigung des Pushes auf `main`.

---

## 7. Offene Vorhaben für Folge-Sessions (Next Tasks)

- **Offener Backlog:** siehe `docs/meta/BACKLOG.md` (Stand 2026-12-21: B110 `document.js`/`address.js` thematisch teilen, aufgeschoben bis zur nächsten inhaltlichen Berührung).
- **Bekannte Korpus-Fälle:** 4 known (`rev-sal-004`, `rev-sal-007`, `sal-multi-001`, `sal-casual-001`), siehe `npm test` und `test/corpus/run.js`.
