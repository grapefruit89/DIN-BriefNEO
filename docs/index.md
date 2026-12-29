---
id: index
title: "DIN-Brief Neo — Zentraler Dokumentations- & Architektur-Hub"
type: reference
status: active
created: '2026-07-03'
updated: '2026-12-07'
tags:
  - din-briefneo
  - docs
summary: "Dokumentation und Spezifikation für DIN-Brief Neo — Zentraler Dokumentations- & Architektur-Hub."
doc_links:
code_links:
depends_on:
---
# DIN-Brief Neo: Zentraler Dokumentations- & Architektur-Hub

> **Willkommen im Dokumentationszentrum von DIN-Brief Neo.**  
> Autarker, serverloser DIN-5008-Briefbogen im Browser (Form A & B) — 100% offline-fähig, null Build-Tools, null externe Laufzeit-Abhängigkeiten, optimiert für Chrome 158+ (Standard-Baseline).

Werkzeug für die Sichtprüfung: **[AI-AGENTS-CLI.md](meta/AI-AGENTS-CLI.md)** (Chrome DevTools MCP an die laufende App).

---

## 🏛️ Modulare 1:1 Dokumentations-Architektur

Die Dokumentation spiegelt die Struktur der Web-Applikation (`website/`) 1:1 wider, ergänzt um normative Vorgaben, Metadaten und Archiv:

```
docs/
├── norm/        --> Verfassung, Gesetze, DIN 5008 Spezifikation, IMR-Registry & Repository-Schema
├── css/         --> CSS-Architektur, ADR-CSS, B59-Layer-Plan, No-Scroll
├── js/          --> JS-Architektur, ADRs, Laufzeit, Testing, Salutation
├── data/        --> Adress- und Großempfänger-Intelligenz, PLZ-Maintenance
├── fonts/       --> Typografie & Font-Pipeline
├── addons/      --> Erweiterungen (Testbrief-Generator etc.)
├── meta/        --> Projektgedächtnis, DECISION-LOG, BACKLOG, Tooling, Wegweiser
└── archive/     --> Historische Einmal-Artefakte & Alt-Pläne (nicht mehr normativ)
```

---

### 1. `docs/norm/` — Verfassungsebene & Normative Spezifikationen
*Unveränderliche Projektprinzipien, Gesetze und DIN-Standards.*
- **[[constitution]]** ⭐⭐⭐ — Unveränderliche Projektprinzipien und die kanonische Quellenhierarchie.
- **[[Immutable-Law-Catalog]]** ⭐⭐⭐ — Normative Gesetzestexte: Stufe 1 (HARD BAN) bis Stufe 3 (FALLBACK).
- **[[din5008-zusammenfassung]]** ⭐⭐⭐ — Form A & Form B Bemaßung, Faltmarken, Abstände (eigene Zusammenfassung, kein Normtext).
- **[[spec]]** ⭐⭐⭐ — Fachliche Spezifikation aller Benutzerfunktionen (WAS das Produkt leistet).
- **[[IMR-Registry]]** ⭐⭐⭐ — Alleinige Quelle der Wahrheit (SSoT) für alle 45 Custom Tags und Millimetermaße.
- **[[longevity-guidelines]]** ⭐⭐ — 10-Jahres-Technologiekriterien und Browser-Baseline.
- **[[ADR-HTML]]** — Semantische HTML-Struktur, WYSIWYG & Native Popovers.
- **[[ADR-KISS-MINIMAL-JS]]** ⭐⭐⭐ — 80/20-Prinzip, pragmatische FOUC-Toleranz und Minimal-JavaScript.
- **[[ADR-OMNITRACEABILITY]]** ⭐⭐ — Bidirektionale Verknüpfung von Quellcode und Dokumentation.
- **[[glossary]]** — Zentrales Projektglossar (Ubiquitous Language von A bis Z).

---

### 2. `docs/css/` — Stylesheet-Architektur & Drucklayout
*Layout, Druckvorstufe (@media print) und Container Queries (Spiegel zu `website/css/`).*
- **[[ADR-CSS]]** — Container Queries, Falzmarken, Viewport-Sizing, oklch.
- **[[din-5008-css-architektur]]** — DIN-5008-Layout und Druckvorstufe.
- **[[ADR-MESS-SCHLEIFE]]** — Mess-Schleifen-Architektur.
- **[[B59-LAYER-PLAN]]** — B59-Layout-Layering.
- **[[ADR-COLOR-ROLES]]** — 12-Stufen-Farbrollen (Radix-Modell), OKLCH-nativ.
- **[[no-scroll-techniques]]** — Zero-Scroll-Garantie: TextFit-Squeezing und A4-Viewport-Anpassung.

---

### 3. `docs/js/` — JavaScript-Architektur & Engines
*Laufzeit, Event-Bus und Business-Logik (Spiegel zu `website/js/`).*
- **[[ADR-JS]]** — ES-Module, Temporal API, Zero-Framework-Regel.
- **[[Salutation-Engine]]** — Anrede-Logik: 80/20 B2B-Standard, 3 verbindliche Pärchen, Offline-Vornamenerkennung.
- **[[datenfluss-und-laufzeit]]** — Datenfluss & Laufzeitverhalten: verifizierter Ist-Stand.
- **[[ADR-EVENT-DRIVEN-ARCHITECTURE]]** — Entkoppelter EventBus und Reaktionskette.
- **[[ADR-DATA-PERSISTENCE]]** — localStorage-Souveränität und synchroner Speicher-Manager.
- **[[ADR-TOAST-SYSTEM]]** — Entkoppeltes Toast-System im Top-Layer.
- **[[ADR-SENDER-SYNCHRONIZATION]]** — Automatische Absender-Spiegelung.
- **[[testing-guide]]** — Validierungs-Checklisten und Testausführung.

---

### 4. `docs/data/` — Address Intelligence & Stammdaten
*Spiegel zu `website/data/`.*
- **[[ADR-OFFLINE-ADDRESS-INTELLIGENCE]]** — 70,5 KB Brotli-Dictionary als Offline-Primärquelle (Tier 1).
- **[[ADR-COLUMNAR-DATA]]** — Spaltenbasiertes Datenformat für High-Speed Scanning.
- **[[grossemfaenger-post-und-rechts-spec]]** — Post- und Rechtsvorgaben für Großempfänger.
- **[[plz-maintenance-and-update-lifecycle]]** — Lifecycle und Updates der PLZ-Daten.

---

### 5. `docs/fonts/` — Typografie & Font-Pipeline
*Spiegel zu `fonts/` und `website/fonts/`.*
- **[[ADR-TYPOGRAPHY]]** — Lokale System- & Subset-Fonts, Schriftgrößen, Schriftschnitte.

---

### 6. `docs/addons/` — Erweiterungen
*Spiegel zu `website/addons/`.*
- **[[testbrief-generator]]** — Erzeugung synthetischer Testbriefe für visuelle Regressionstests.

---

### 7. `docs/meta/` — Projektgedächtnis, Status & Werkzeuge
*Historische Protokolle, Statusberichte und Wissensmanagement.*
- **[[DECISION-LOG]]** — Lebende Entscheidungs- und Begründungschronik (append-only).
- **[[Feature-Matrix]]** — Übersicht aller Features mit Reifegrad und Status.
- **[[AUFGABEN-WEGWEISER]]** — Orientierungshilfe für Entwicklungsaufgaben.
- **[[SCRATCHPAD]]** — bewusst zurückgestellte, noch nicht entschiedene Punkte (kein Backlog).
- **`docs/meta/schema-v6.json`** — Frontmatter-Schema V6 (Pflichtfelder, Typen).
- **[[tooling-overview]]** — Bestandsaufnahme aller Hilfswerkzeuge in `tools/`.
- **[[FAEHIGKEITSMATRIX]]** — Fähigkeitsmatrix: Aufgaben, Dateien, Aufrufer, Entscheidungen.
- [[ADR-REGISTER]] — ADR-Status, Doku-Inventur, eine Wahrheit pro Information
- [[TRANSFER-LOG]] — DIN-Muster in andere Repos, Ergebniszeilen
- **[[TEMPLATES]]** — Vorlagen für neue Architektur-Entscheidungen und Guides.

---

### 8. `docs/archive/` — Archiv
*Historische Einmal-Artefakte (Reviews, Audits, Snapshots, überholte Pläne).*

Historische Einmal-Artefakte (Reviews, Audits, Snapshots) — nicht Teil des aktiven Doku-Satzes, aber aus Nachvollziehbarkeit behalten:
- `review_grok.md`, `review2_grok.md`, `chatgpt-review-prompt.md` — externe Reviews
- `architecture-drift-audit-2026-08-27.md` — erster Architektur-Drift-Durchlauf
- `FOUNDATION-RESTORATION-PLAN.md`, `PROJECT.md` — abgeschlossene Planungen

---

## ⚡ Eiserne Leitregeln für Entwickler & KI-Agenten

1. **Keine Frameworks / Kein Build-Schritt:** Ausschließlich natives HTML5, modernstes CSS3 und Vanilla JavaScript (.js mit ESM).
2. **Offline-Garantie:** Alle Kernfunktionen müssen **ohne Internetverbindung** laufen — kein CDN, keine Fremd-Fonts, kein Tracking, kein Backend. Ein **lokaler Webserver ist dagegen Voraussetzung** (`<script type="module">` + CSP schliessen `file://` aus, siehe [`README.md`](../README.md) und [[AGENTS]]). „Offline" heisst hier netzunabhängig, nicht serverlos.
3. **Single Source of Truth:** Definitionen existieren an genau einem Ort. Niemals Fakten oder Geometrien in Prompts oder Checklisten duplizieren.
4. **Main-Branch-Only:** Keine Feature-Branches. Alle Änderungen fließen sauber verifiziert direkt in `main`.

<!-- docs-index:start -->
## 📇 Vollständiger Dateiindex

Erzeugt von `node tools/docs-index.mjs --write` — nicht von Hand pflegen.
Jede aktive Datei unter `docs/` ist von hier aus erreichbar; `docs/archive/`
bleibt ausgenommen (eingefroren). Das Gate `node tools/docs-index.mjs --check`
schlägt fehl, sobald eine Datei fehlt.

### `docs/`

- [[STRUCTURE]] — Repo-Struktur — DIN-BriefNEO

### `docs/css/`

- [[ADR-COLOR-ROLES]] — ADR: Farb-Rollen nach dem Radix-12-Stufen-Modell (OKLCH-nativ)
- [[ADR-CSS]] — ADR-CSS: CSS Architecture, Constraints & Single Source of Truth (SSOT)
- [[ADR-MESS-SCHLEIFE]] — ADR-MESS-SCHLEIFE: Vier Ebenen für visuelle Bugs (Heatmap, PDF-Millimeter, Kollision, Mechanismus)
- [[B59-LAYER-PLAN]] — B59: was @layer hier kann, was nicht — und in welcher Reihenfolge
- [[CHROME-CSS-RADAR]] — Chrome-CSS-Radar 2026 — was kommt, was wir schon nutzen
- [[din-5008-css-architektur]] — DIN 5008 CSS-Architektur — Layout-Philosophie & Feature-Referenz
- [[no-scroll-techniques]] — Guide: No-Scroll-Techniken (Viewport-Perfect Layouts)

### `docs/data/`

- [[ADR-COLUMNAR-DATA]] — ADR-013: Verlustfreies Columnar-JSON & Deterministische Daten-Pipeline
- [[ADR-OFFLINE-ADDRESS-INTELLIGENCE]] — ADR-006: Offline Address Intelligence (Brotli Compact Engine & Fallback Architecture)
- [[grossemfaenger-post-und-rechts-spec]] — Großempfänger der Deutschen Post: Rechtliche Grundlagen, Normen & Datenarchitektur
- [[plz-maintenance-and-update-lifecycle]] — Wartungs-, Update- & Entkopplungs-Architektur für PLZ- und Großempfänger-Daten

### `docs/js/`

- [[ADR-ANLAGEN-TEXTAREA]] — ADR-ANLAGEN-TEXTAREA: Anlagenangabe als natives textarea
- [[ADR-BINARY-ASSETS]] — ADR-BINARY-ASSETS: Binär-Assets in IndexedDB (A34-Präzisierung, S3 gestrichen)
- [[ADR-CONTENTEDITABLE-MIGRATION]] — ADR-CONTENTEDITABLE-MIGRATION: Einzeilige Felder von contenteditable zu input/textarea
- [[ADR-DATA-PERSISTENCE]] — ADR-DATA-PERSISTENCE: Daten-Speicherung & Datumshandling
- [[ADR-EVENT-DRIVEN-ARCHITECTURE]] — ADR-EVENT-DRIVEN-ARCHITECTURE: Ereignisgesteuerte Client-Architektur
- [[ADR-JS]] — ADR-JS: JavaScript Architecture, Constraints & Single Source of Truth (SSOT)
- [[ADR-RUNTIME-CONTEXT]] — ADR-RUNTIME-CONTEXT: Lokaler Webserver als einziger Laufzeitkontext
- [[ADR-SENDER-SYNCHRONIZATION]] — ADR-005: Sender Synchronization Logic (Absenderblock → Rücksendezeile)
- [[ADR-TOAST-SYSTEM]] — ADR-TOAST: Toast-System Architektur & Registry
- [[AGENTEN-KANAL]] — Agenten-Zugang: der Live-Kanal (127.0.0.1)
- [[Salutation-Engine]] — Salutation & Logic Engine — 80/20 B2B-Standard (SPEC-002)
- [[datenfluss-und-laufzeit]] — Datenfluss & Laufzeitverhalten — verifizierter Ist-Stand
- [[geoapify-autocomplete]] — Guide: Geoapify Autocomplete Implementierung
- [[testbrief-generator]] — Testbrief-Generator — Adressleiter, Ankerleiter und Satzbausteine
- [[testing-guide]] — Test-Architektur & Qualitätssicherung

### `docs/meta/`

- [[ADR-REGISTER]] — ADR-Register — Status, Geltung und Doku-Inventur
- [[AI-AGENTS-CLI]] — Sichtpruefung: Chrome DevTools MCP an die laufende App
- [[ARBEITSANWEISUNG-GEOCODING-BENCHMARK]] — Arbeitsanweisung: Geocoding Benchmark (Geoapify vs. Nominatim vs. Photon)
- [[AUFGABEN-WEGWEISER]] — Aufgaben-Wegweiser — Absicht → Datei → Test → Gate
- [[BACKLOG-ARCHIV]] — Backlog — erledigte und abgelehnte Einträge
- [[BACKLOG]] — Backlog — offene Baustellen nach Aufwand und ROI
- [[BENCHMARK-GEOCODING-2026-11-20]] — Geocoding-Benchmark — Ergebnisbericht (Geoapify vs. Nominatim vs. Photon)
- [[BRANCH-anrede-dropdown]] — BRANCH-STATUS: experiment/anrede-dropdown
- [[DECISION-LOG-2026-H1]] — DECISION-LOG Archiv — Mai–August 2026
- [[DECISION-LOG]] — Chronologisches Entscheidungs-Log: DECISION-LOG.md
- [[FAEHIGKEITSMATRIX]] — Fähigkeitsmatrix — Aufgaben, Dateien, Aufrufer, Entscheidungen
- [[Feature-Matrix]] — Feature-Matrix — aktueller Produktumfang
- [[HANDOFF]] — PROJEKT-BRIEFING & LLM-HANDOFF: DIN-BriefNEO
- [[ID-REGISTER]] — ID-Register — Nummernkreise, Vergabe und Auslauf
- [[INIT-INVARIANTE]] — Init-Invariante: Initialisierung degradiert, sie bricht nicht ab
- [[PERFEKTER-PROMPT]] — Was ein perfekter Prompt für diesen Agenten enthält
- [[PLATTFORM-WATCHLIST]] — Plattform-Watchlist: Was Chrome angekündigt hat und wann es uns trifft
- [[REVIEW-anrede-dropdown]] — REVIEW: experiment/anrede-dropdown — alle angefassten Stellen, Risiken, Prüfungen
- [[ROADMAP]] — Roadmap — echte Zukunft des Produkts
- [[SCRATCHPAD]] — Scratchpad — 'sollten wir reinschauen', noch nicht entschieden
- [[SEMANTIC-ANCHORS]] — SEMANTIC-ANCHORS: Projektbegriffe und ihre etablierten Namen
- [[TEMPLATES]] — Vorlagen für Dokumente (ADR & Guide)
- [[TEST-DOSSIER]] — Test-Dossier: was die 544 Fälle abdecken
- [[TRANSFER-LOG]] — Transfer-Log — DIN-Muster in andere Repos
- [[salutation-review-todo]] — To-do & Review-Auftrag: Salutation-Engine Grenzfälle (4/80 Korpus-Fälle)
- [[tooling-overview]] — Tool-Inventur — tools/

### `docs/norm/`

- [[ADR-ANTIPATTERN]] — ADR-ANTIPATTERN: aufgelöst in den Immutable Law Catalog
- [[ADR-EINSEITEN-STILLGELEGT]] — ADR-EINSEITEN-STILLGELEGT: Einzelseiten-Modus abgeschaltet
- [[ADR-HTML]] — ADR-HTML: HTML Architecture, Constraints & Single Source of Truth (SSOT)
- [[ADR-KISS-MINIMAL-JS]] — ADR-KISS-MINIMAL-JS: 80/20-Prinzip, pragmatische FOUC-Toleranz und Minimal-JavaScript
- [[ADR-OMNITRACEABILITY]] — ADR-OMNI: OmniTraceability System
- [[ADR-TYPOGRAPHY]] — ADR-TYPOGRAPHY: DIN 5008 Font-Subsetting & Typografie-Architektur
- [[ARCHITECTURE-MAP]] — Architecture-Map — Lade-Trigger, Abhängigkeiten, Kaskade
- [[GUIDELINES-BROWSER-UPSTREAM]] — Upstream Ground-Truth & Browser-Features
- [[IMR-Registry]] — IMR 4.0 — DIN 5008 Tag-Registry (normatives Master-Modell)
- [[Immutable-Law-Catalog]] — Immutable Law Catalog (MUST-USE vs FORBIDDEN)
- [[constitution]] — Verfassung (Constitution) — DIN-BriefNEO
- [[din5008-zusammenfassung]] — DIN 5008 — eigene Zusammenfassung der Brief-Geometrie
- [[glossary]] — Fachbegriff-Glossar — DIN-BriefNEO
- [[icon-system-und-quellen]] — Icon-System & SVG-Quellen
- [[llm-modern-web-playbook-2026]] — LLM Modern Web Playbook 2026: Anweisungen für KIs & Entwickler
- [[longevity-guidelines]] — Guide: Longevity & W3C Native Standards Guidelines
- [[spec]] — Spezifikation (Spec) — DIN-BriefNEO Baseline Features

<!-- docs-index:end -->
