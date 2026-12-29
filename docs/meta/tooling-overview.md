---
id: tooling-overview
title: "Tool-Inventur — tools/"
type: reference
status: active
created: '2026-08-07'
updated: '2026-12-07'
tags:
  - din-briefneo
  - meta
summary: "Dokumentation und Spezifikation für Tool-Inventur — tools/."
doc_links:
  - [[AGENTS]]
  - [[BACKLOG]]
  - [[STRUCTURE]]
code_links:
  - tools/fitness.mjs
  - tools/laws.mjs
  - tools/content.mjs
  - tools/runtime.mjs
  - tools/measure.mjs
  - tools/din.mjs
depends_on:
sections:
  - aufruf
  - aktives-kern-tooling
  - gates
  - hilfswerkzeuge
  - workflow
  - tool-result-schema-vokabular
  - plan-execute-verify
---
# Tool-Inventur — tools/

> **Stand 2026-12-07.** Diese Inventur beschreibt den **Ist-Stand** der
> Werkzeuge: fünf Deep Modules, eine Handvoll eigenständiger Gates, keine
> Build-Kette, keine externen npm-Pakete, kein SQLite. Alles, was hier steht,
> ist mit `node tools/din.mjs tools` abgleichbar.
>
> Die frühere Fassung (bis 2026-12-07) nannte `build_db.js`,
> `reconciliation.js`, `test-runner.mjs`, `build_plz_data.mjs`,
> `debug-session.mjs`, `check-feature.js` und `adr-check.js`. **Keine dieser
> Dateien existiert.** Sie sind in den fünf Modulen aufgegangen; die Namen
> leben nur noch in der Git-Historie und im `DECISION-LOG`.

## Aufruf

```bash
node tools/din.mjs              # Hilfe-Baum: alle Bereiche und Befehle
node tools/din.mjs tools        # Werkzeug-Landkarte (Textform)
node tools/din.mjs tools --json # dieselbe Landkarte maschinenlesbar
```

`din` ist der einzige Einstiegspunkt. Es kennt acht Bereiche — `test`,
`fitness`, `laws`, `dev`, `measure`, `data`, `docs`, `content` — und delegiert
an die Module. Unbekannte Flags gehen unverändert an das Kindskript.
Exit-Codes: `0` ok · `1` Gate/Test rot · `2` Aufruf- oder Vorbedingung fehlt ·
`3` IO/Render.

## Aktives Kern-Tooling

| Säule | Datei | Rolle |
|---|---|---|
| **Einstieg** | `tools/din.mjs` | Routing, Hilfe-Baum, Werkzeug-Landkarte. Meldet jede Datei in `tools/`, die nicht katalogisiert ist. |
| **Laufzeit** | `tools/runtime.mjs` | Deep Module: statischer Server (Port 8088, `no-store`), Headless-Browser-Start, CDP-Verbindung, Unit-Runner, Live-Kanal (`live`, SSE + `/api`), Debug-Sitzung mit Flight-Recorder. |
| **Messen** | `tools/measure.mjs` | Geometrie (Blatt, Zonen), Druck/PDF, TTC-Timing, Testbriefe, Pixel-Diff. |
| **Fitness** | `tools/fitness.mjs` | Score-Engine (Metadata, Kohärenz, Konformität, Features), Antipattern-Scanner, Wegweiser-Gate, Erzeuger von `docs/STRUCTURE.md` samt Stand-Hash, Code-Thermometer. |
| **Gesetze** | `tools/laws.mjs` | Sieben Verfassungs-Sonden: IMR, Struktur, Isolation, Links, Terme, Abdeckung, IDs. Prüft u. a., dass jedes HARD-BAN-Gesetz eine wirksame Sonde hat. |
| **Inhalte** | `tools/content.mjs` | Columnar-PLZ- und Großkunden-Pipeline, Backlog-Tabelle (`backlog`), Test-Dossier (`tests`), Chrome-Feature-Check, ADR-Check. |
| **Schriften** | `tools/fonts/subset_fonts.py` | DIN-5008-WOFF2-Subsetting (`fontTools`): Umlaute, ẞ, tnum, Brüche, Maße, Sonderzeichen. |
| **Dev-Starter** | `tools/dev.sh` | Server 8088 + Debug-Browser (CDP 9222), beendet Altprozesse deterministisch; `start\|stop\|status\|live\|key`. |

## Gates

Jedes Gate ist ein eigener Prozess mit Exit-Code. Sie laufen im pre-commit
(Stufen 1–7) **und** in der CI (`.github/workflows/fitness.yml`).

| Gate | Befehl | Erzwingt |
|---|---|---|
| **Biome** | `npm run check` | Lint und Format in `website/` (Version aus `biome.json`). |
| **Unit-Tests** | `node tools/runtime.mjs test` | **515 Fälle** in `test/index.html`, headless über CDP. `npm test` ruft zusätzlich den Korpus. |
| **Adress-Korpus** | `node test/corpus/run.js` | 7 ok, 0 fail, 4 known, 69 skipped (nur die Anrede-Kategorie ist aktiv). |
| **Antipatterns** | `npm run check:antipatterns` | `tools/antipatterns/{base,web,project}.json` — 125 Regeln (49 Projektregeln P1–P49, 70 Web-Regeln W1–W70, 6 Basisregeln). |
| **Fitness** | `node tools/fitness.mjs` | Score muss **100 %** sein; 43/43 A-Gesetze abgedeckt; Doku-Größen und Stand-Hashes stimmen. |
| **Kontrast** | `node tools/contrast.mjs` | WCAG AA in Tag- und Nachtpalette (G3). |
| **Seitenleiste** | `node tools/seitenleisten-budget.mjs` | Die Leiste scrollt nie, ~300 px, kein Layoutsprung (G2). |
| **Blatt** | `node tools/blatt-scroll.mjs` | 900 px fest, Scrollen nur mehrseitig oder bewusst gezoomt (G1/G7). |
| **FOUC & Geometrie** | `npm run check:fouc` (`--smoke`: `node tools/fuzz-fouc.mjs --smoke`) | Kaltstart-Matrix (128 Kaltstarts, 4 Worker) + Button-Fuzzing: Panels/Overlays erst nach CSS-Load sichtbar, keine Geometriespruenge oder Ghost-Text; `--smoke` prueft die 8 Eckfaelle in < 12 s |
| **Gates (Entwicklung)** | `npm run check:fast` | Schnelle Pflicht-Gates inkl. FOUC-Smoke (< 20 s) fuer Entwicklung und normale Commits |
| **Gates (Pre-Push/CI)** | `npm run check:full` | Volle Gates inkl. 128er-FOUC-Matrix; einmalig vor `git push` und in GitHub Actions. |
| **Doku-Landkarte** | `node tools/docs-index.mjs --check` | Jede aktive Datei unter `docs/` ist von `docs/index.md` erreichbar (68/68). |
| **No-Fly** | `node tools/no-fly.mjs` | Entfernte Pfade bleiben entfernt (G9/A69); `--list` gibt die Blacklist aus. |

`node tools/fitness.mjs repo-map` prüft zusätzlich, dass jeder in der
Task-to-File-Matrix genannte Pfad existiert.

## Hilfswerkzeuge

| Datei | Zweck |
|---|---|
| `tools/docs-index.mjs --write` | Erzeugt den Dateiindex in `docs/index.md` neu (`--check` prüft nur). |
| `tools/antipatterns/*.json` | Regeln mit `catalog_ref` auf den Law Catalog; eine HARD-BAN-Regel mit `severity: info` wird als Abdeckungslücke gemeldet. |
| `tools/browser-audit.html` | Manuelle Prüfseite für Browser-APIs. |
| `tools/boilerplate.config.json` | Konfiguration der Boilerplate-Prüfung. |
| `tools/checks.json` | Prüf-Katalog als Daten (#55): eine Zeile pro Sub-Gate, `fitness.mjs` ist nur der Läufer. |
| `tools/budgets.json` | Budget-Ratsche als Daten (#60 in #55 gefaltet): Byte-/DOM-/Addon-/Asset-Budgets. |
| `tools/CONSOLIDATION-BLUEPRINT.md` | Historischer Konsolidierungsplan (2026-11-27) — Historie, kein Wegweiser. |
| `tools/data/` | Rohdaten und Ableitungen der Daten-Pipelines. |

## Workflow

```bash
npm run check             # Biome
npm test                  # 515 Unit-Tests + Korpus
node tools/fitness.mjs    # Score 100 % + Gesetzesabdeckung + Struktur
node tools/no-fly.mjs     # G9/A69
```

Vor einem Commit läuft zusätzlich `githooks/pre-commit` (sieben Stufen, siehe
`AGENTS.md` §3). `docs/STRUCTURE.md` wird von `fitness.mjs` erzeugt — nie von
Hand ändern, der Stand-Hash bricht sonst.

## Tool Result Schema & Vokabular

Dieses Kapitel legt fest, in welcher Form Tools in diesem Repository ihr
Ergebnis berichten und welche Begriffe welche Bedeutung haben.

### Ist-Stand

Der Fitness-Gate (`tools/fitness.mjs`) nutzt bereits ein festes Vokabular:

- **Severity-Stufen**: `critical`, `high`, `medium`, `low`
- **Score-Kategorien**: `metadata`, `coherence`, `conformance`, `features`
  (Gesamtscore ist der Durchschnitt)
- **Erfolgskriterium**: `success = true` genau dann, wenn kein Log-Eintrag
  `severity: critical` hat. Der Schwellwert 100 % ist separat in `AGENTS.md`
  verbindlich.

### Zielbild: Canonical Tool Result Schema

```json
{
  "operation": "validate",
  "status": "ok",
  "summary": "Kurzer, einzeiliger Klartext-Satz was passiert ist",
  "data": {},
  "artifacts": [],
  "warnings": [],
  "errors": [],
  "metadata": {
    "tool": "tools/fitness.mjs",
    "timestamp": "ISO-8601",
    "duration_ms": 0
  }
}
```

| Feld | Bedeutung |
|---|---|
| `operation` | ausgeführte Operation (Vokabular unten) |
| `status` | Ausgang (Vokabular unten) |
| `summary` | Kurzfassung für Menschen, kein Ersatz für `data` |
| `data` | strukturierte Nutzdaten |
| `artifacts` | Pfade erzeugter Dateien |
| `warnings` / `errors` | Listen von Strings oder Objekten |
| `metadata` | Herkunft, Zeitstempel, Laufzeit |

### Operationsvokabular

| Operation | Bedeutung |
|---|---|
| discover | Vorhandenes auffinden, ohne es zu bewerten |
| inspect | Einen bekannten Gegenstand näher untersuchen |
| analyze | Muster in bereits gefundenen Daten erkennen |
| plan | Einen Schritt vorschlagen, ohne ihn auszuführen |
| execute | Eine Änderung tatsächlich vornehmen |
| generate | Neue Datei / neuen Inhalt erzeugen |
| validate | Gegen eine feste Regel prüfen (z. B. Fitness Gate) |
| verify | Ein Ergebnis gegen die ursprüngliche Absicht gegenprüfen |
| test | Automatisierten Test ausführen |
| audit | Umfassende, meist manuell ausgelöste Tiefenprüfung |
| migrate | Struktur-/Formatwechsel an bestehenden Daten |
| report | Ergebnisse für Menschen aufbereiten (kein neuer Fakt) |

### Statusvokabular

| Status | Bedeutung |
|---|---|
| ok | Erfolgreich, keine Einschränkung |
| warning | Erfolgreich, aber mit Auffälligkeit |
| failed | Nicht erfolgreich, aber kontrolliert beendet |
| blocked | Konnte wegen fehlender Voraussetzung nicht starten |
| skipped | Bewusst nicht ausgeführt |
| changed | Hat den Zustand des Repositories verändert |
| unchanged | Hat geprüft, aber nichts verändert |

### Evidence-Level bei Recherche-Behauptungen

```json
{
  "claim": "Popover-API wird von allen evergreen Browsern unterstützt",
  "evidence_tier": 2,
  "source": "https://caniuse.com/mdn-api_htmlelement_popover",
  "confidence": "high"
}
```

### Ephemer vs. persistent

Tool-Ergebnisse sind standardmäßig **ephemer** (Rückgabewert des Aufrufs). Nur
bewusst erzeugte Artefakte werden unter festen Pfaden persistiert (z. B.
`docs/STRUCTURE.md`, `docs/index.md`, `docs/meta/TEST-DOSSIER.md`). Zeitstempel
gehören in `metadata`, nicht in den Dateinamen.

### Plan → Execute → Verify

Operationen der Kategorie `plan` dürfen niemals im selben Schritt `execute`
sein. Nach jedem `execute` folgt ein `verify`-Schritt.
