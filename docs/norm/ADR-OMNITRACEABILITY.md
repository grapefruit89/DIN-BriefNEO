---
id: adr-omnitraceability
title: "ADR-OMNI: OmniTraceability System"
type: adr
status: active
created: '2026-07-06'
updated: '2026-11-17'
tags:
  - din-briefneo
  - din-briefneo/architecture
  - status/active
  - type/adr
  - tech/llm
summary: "Dokumentation und Spezifikation für ADR-OMNI: OmniTraceability System."
anchors: [single-source-of-truth, fail-closed]
doc_links:
  - constitution
code_links:
  - tools/fitness.mjs
depends_on:
---
# ADR-OMNI: OmniTraceability System

Das OmniTraceability-System garantiert, dass Quellcode und Dokumentation niemals asynchron laufen. Es schlägt die Brücke zwischen `website/` und `docs/`, sodass jede logische Entität immer zweifelsfrei auf ihre architektonischen Entscheidungen (ADRs) und Implementierungs-Richtlinien (Guides) zurückgeführt werden kann.

## 1. Context & Problem

**Nachvollziehbarkeit und Langlebigkeit**

- Das DIN-BriefNEO Projekt zielt auf maximale Langlebigkeit und Nachvollziehbarkeit.

- Bisherige Systeme wiesen Inkonsistenzen auf, da Dokumentations-Metadaten nicht standardisiert und maschinell auslesbar waren.

- Das Crawlen von `venv` und `node_modules` führte zu Build-Failures (Fitness Violations).

- Die Function-Traceability Matrix wurde manuell gepflegt — extrem fehleranfällig.

## 2. Considered Options

| Option | Beschreibung | Vorteile | Nachteile | Bewertung |
|--------|--------------|----------|-----------|---------|
| **Option A** (Python & V6) | Strikte Nutzung von Schema V6 + `build_db.py` für Matrix-Generierung. | SQLite-Integration, saubere Crawler-Ausnahmen, maschinenlesbar. | Python-Abhängigkeit im Build, Migration aller Alt-Dokumente nötig. | **Gewählt** |
| **Option B** (JS-Only) | `build_db.js` als primärer Generator, lockere Frontmatter-Regeln. | Keine Migration nötig. | Schlechte LLM-Integration, anfällig für manuelle Fehler, nicht zukunftssicher. | Abgelehnt |

## 3. Decision

**Wir haben uns für Option A (Python-Based Matrix Generation & Strict Frontmatter V6) entschieden.**

### Begründung

- **Frontmatter Schema V6:** Jede Markdown-Datei in `docs/` muss standardisierte Felder enthalten (`created`, `updated`, `doc_links`, `code_links`). Grundlage für SQLite-Import und Obsidian Graph-Views.

- **Automatisierte Traceability Matrix:** `Function-Traceability.md` wird vollautomatisiert durch `tools/build_db.js` generiert und extern unter `~/.din-briefneo/build/` abgelegt. Das Skript extrahiert `@adr`- und `@guide`-Metadaten aus dem Source Code.

- **Crawler Exclusions:** `reconciliation.js` und `build_db.js` ignorieren zwingend `venv/`, `node_modules/`, `.agents/`, `.claude/` — eliminiert False-Positives im Evolutionary Fitness Score.

- **Branchless Workflow:** Alle KI-Agenten arbeiten streng auf `main` (Solo-Entwickler-Paradigma).

## 4. Consequences

### Positive Auswirkungen

- **100% SSoT:** Code und Dokumentation sind bidirektional gekoppelt.

- **Automatisierte Abhängigkeiten:** `doc_links`/`code_links` und die Matrix machen immer klar, welcher Code von welcher Architektur-Entscheidung abhängt ("Source" und "Sink").

- **Sauberer Build-Prozess:** Keine fehlschlagenden Fitness Checks durch Drittanbieter-Code.

### Langfristige Auswirkungen

- **Zukunftssichere Vektorisierung:** Schema V6 bereitet alle Markdown-Dateien optimal für RAG und Vektor-Datenbanken (`sqlite-vec`) vor.

## 5. Phase 2: Semantik, Chunking & Bundling (Roadmap)

### 5.1 Robuster Markdown-Parser (`markdown-it-py`)

Regex-basierte Extraktion in `build_db.py` wird durch `markdown-it-py` (inkl. `markdown-it-wikilink` Plugin) ersetzt. Verhindert Parsing-Fehler, ermöglicht zuverlässige Extraktion von Headings und Links.

### 5.2 Semantisches Chunking (`tbl_concept_chunks`)

Dokumente werden an `##`-Headings aufgespalten statt als Ganzes geladen. Erhöht die Präzision der semantischen Suche in `sqlite-vec` drastisch.

### 5.3 Inkrementeller Build (`content_hash`)

`build_db.py` liest `updated`- und `content_hash`-Felder aus. Unveränderte Dateien werden beim Build übersprungen.

### 5.4 Wiki Bundler / Context Pack Generator

`wiki_bundler.py` aggregiert den Architektur-Kontext für KI-Agenten in ein einziges Artefakt. Mit `--scope`-Parameter für feature-spezifische Context Packs. Siehe [[tooling-overview]].

## 6. Betrieb & Wartung — How-To

Dieses System ist auf 3–5 Jahre Wartbarkeit ausgelegt. Aktiv am Quellcode verankert, nicht nur Freitext-Wiki.

### Szenario A: Neues Feature entwickeln

1. **Entscheidung fällen:** Erstelle ein neues ADR aus `docs/30-meta/TEMPLATES.md`.
2. **Code schreiben:** Erstelle die Code-Datei, z.B. `website/js/feature.js`.
3. **Traceability herstellen:** Setze in Zeile 1 den Header-Kommentar:
   ```javascript
   /* @adr [[ADR-NEUES-FEATURE]] */
   ```
4. **Build:** Führe `node tools/build_db.js` aus. Das Feature erscheint automatisch in der Matrix (`Code-Referenzen.md` und `Function-Traceability.md`, abgelegt unter `~/.din-briefneo/build/`).

### Szenario B: Architektur verworfen (Refactoring)

1. **Code löschen:** Lösche oder überschreibe den nicht mehr benötigten Code in `website/`.
2. **ADR archivieren:** Ändere das Frontmatter auf `status: deprecated`.
3. **Kontext bewahren:** Füge unter "Consequences" kurz ein, warum das Konzept verworfen wurde. Das Wissen bleibt als Lektion erhalten.

### Szenario C: Globaler CSS-Bug behoben

1. **Kein neues ADR nötig:** Korrektur bestehender Logik ohne neue Architektur-Entscheidung — Code einfach schreiben. Die Verknüpfung bleibt bestehen.
2. **Matrix manuell annotieren:** Falls die Datei eine Ausnahme darstellt (z.B. externes Polyfill), unter "Manuelle Notizen" in der Function-Traceability-Matrix eintragen.

## 7. Relationales Architekturmodell (SQLite)

Das Frontmatter aller `docs/`-Dateien und die Header-Kommentare der `website/`-Dateien bilden ein klares SQL-Schema ab:

- **`tbl_concepts`:** Wird aus YAML-Frontmatter extrahiert (`id`, `title`, `type`, `status`).
- **`tbl_code_entities`:** Wird aus Dateien in `website/` extrahiert.
- **`tbl_concept_links`:** Mapping-Tabelle aus `doc_links`, `code_links` sowie `@adr`/`@guide` Code-Tags.

```sql
SELECT title FROM tbl_concepts WHERE type = 'adr' AND status = 'active';
```

Siehe [[tooling-overview]] für vollständige Werkzeug-Inventur.

## 8. Implementation & Verification

- `tools/migrate_frontmatter.py` wurde erfolgreich angewandt, um Altlasten in Schema V6 zu überführen (Skript ist nicht mehr im Repo, nur noch in der Historie).

- `node tools/build_db.js` garantiert durch Reality Reconciliation einen Evolutionary Fitness Score von 100 %. Auf `main` erzwingt `.github/workflows/fitness.yml` denselben Lauf, lokal der Pre-Commit-Hook (`githooks/pre-commit`).

- Kein Feature darf `main` erreichen, wenn seine Traceability-Kette gebrochen ist — das Fitness Gate blockiert den Release-Prozess automatisch.

## 9. Compliance & bekannte Einschränkungen

Technologische Leitplanken stehen im [[Immutable-Law-Catalog]] (u. a. FileSystem Access A36, OPFS A35, SVG T4, Sanitizer statt `innerHTML`); die Status-Ebenen „Aktiv/Geplant/Roadmap/Experimentell" sind ein Rahmen, keine zweite Liste. Dieser Abschnitt ersetzt die frühere manuelle `Architecture-Compliance-Matrix`; die ADR↔Datei-Zuordnung selbst ist generiert (Function-Traceability, Code-Referenzen unter `~/.din-briefneo/build/`).

**Bekannte Einschränkungen:**
1. **IMR & Multi-Page-Synchronisation:** Die Registry beschreibt das fachliche Modell; die Implementierung synchronisiert über DOM-IDs primär Seite 1. Folgeseiten erhalten Kopfdaten nicht automatisch (aktuell akzeptiert — Kopfdaten stehen auf Seite 1).
2. **PDF-Metadaten (Print-to-PDF):** XMP-Metadaten gelangen über `window.print()` nicht in den PDF-Stream; der Dateiname läuft über `document.title`.

## Angleichung 2026-12-29 (Refs #65)

Anspruch ehrlich begrenzt: Fitness/docs-index prüfen Form, Links, Register-Vollständigkeit und generierte Sichten. Sie beweisen nicht jede inhaltliche Aussage; ADR-Audits bleiben nötig.
Status-Wahrheit: `docs/meta/ADR-REGISTER.md`.
