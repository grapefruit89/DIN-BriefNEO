---
id: scratchpad
title: "Scratchpad — 'sollten wir reinschauen', noch nicht entschieden"
status: active
type: reference
created: '2026-12-03'
updated: '2026-12-03'
tags:
  - din-briefneo
  - din-briefneo/meta
  - scratchpad
  - status/active
summary: "Sammelstelle für bewusst zurückgestellte, noch nicht entschiedene Punkte. Kein Backlog, keine Zusage."
doc_links:
  - BACKLOG
  - ROADMAP
  - HANDOFF
code_links: []
depends_on: []
---

# Scratchpad — „sollten wir reinschauen"

> **Was hier hinein gehört:** Punkte, die bewusst **nicht** umgesetzt wurden, weil sie
> Meinung, Tradeoff oder Feature sind — nicht Defekt. Kein Eintrag ist eine Zusage.
> Entschieden? Dann nach [[BACKLOG]] (offen) oder [[DECISION-LOG]] (entschieden) verschieben.

## 2026-12-03 — Nacht-Kontrast & Sidebar (umgesetzt)

Beschlossen: Fläche bleibt `--nacht-basis: 0.50` (Nutzerhelligkeit, kein Aufhellen),
**kein Invertieren**. Der AA-Fix läuft über die Schrift-Rollen:

- `--c-muted-night` 0.31 → **0.155** (Mittelgrau lag bei 3.07:1).
- Neuer Token `--c-accent-text-night` **0.15**; `--accent-text` trennt „Akzent als Text"
  von `--accent-color` (Fläche, 0.33).
- Am gerenderten Element gemessen (Chrome 160, dark): muted **4.56**, accent-text
  **4.63 / 5.90**, text-primary **4.84**, `.btn` **5.38**, Primärbutton **12.44**.
- Debug-Regler bleibt im Debug-Panel (bewusst), Slider jetzt **100 %** der Spalte
  statt Browser-Default (~129 px).
- Persistenz war bereits vorhanden (`din_settings.nachtHelligkeit`).

Sidebar-IA:
- [x] Gruppen-Überschriften in Einstellungen: Typografie / Adressen / Erweiterungen / Agent.
- [x] Unterschrift / Stempel → Brief-Zone.
- [x] Fokus-Modus → Header (Icon-Toggle, `aria-label`, Fokus-Ring).
- [x] Unterrand 30 mm → Brief-Zone (Layout-Fieldset).
- [x] DIN-Leitfaden → Header (Info-Icon).
- [x] Ausgabe konsolidiert: Öffnen/Kopieren zu Drucken/Export; Zone „Dateien" entfällt.

**Fernziel:** mehrere Farbschemata über Rollen-Tokens. `accent-color` (Fläche) vs.
`accent-text` (Text) ist der erste Schritt; Themes überschreiben später nur die `--c-*-Tokens`.

## 2026-12-03 — Runde 2: Kontrast-Gate, Badge, SVG (umgesetzt)

- [x] Live-Badge am Nacht-Regler: `min 4,56 ✓` / `2,99 ✗` (muted/primary/accent gegen Sidebar/Karte).
- [x] `tools/contrast.mjs` (WCAG, OKLCH→sRGB→Y); `npm run check:contrast`; CI-Step in `fitness.yml`.
  Default 0.50 + Tag müssen AA; Override-Bereich informativ, `--all` macht ihn strikt.
- [x] SVG-Sprite mit 16 Lucide-Icons; Emoji aus Buttons/Latches entfernt (B/I/❝ bleiben Glyphen).
- [x] `setzeIconText()` in `core.js` (DOM-API statt `innerHTML`, HARD BAN A61).

## Offen aus dem Review `abcus ai.txt`

- [x] Icon-Sprache vereinheitlichen — Lucide-SVG-Sprite (16 Icons), Emoji raus.
- [ ] Leerzustand im Blatt mit Hinweis + Musterbrief-Knopf.
- [ ] Shortcuts sichtbar machen (heute nur `title`/`aria-label`).
- [ ] `font-display: optional` + Font-Preload (Tradeoff: 1. Aufruf auf langsamer Leitung bleibt Fallback).
- [ ] Dynamische Imports für `webmcp.js` / Adressdienste.
- [ ] View Transitions für Form-A/B-Wechsel und Theme-Toggle.
- [ ] Postvermerk in `<details>` oder unter die Brief-Optionen.

## Bereits umgesetzt (2026-12-03)

- B/I/❝ nur bei gültiger Auswahl in `#text` aktiv; sichtbarer Disabled-Stil; Unit-Test.
- Export-Button `💾 Speichern` → `💾 Exportieren` (Trennung vom Autosave „Gespeichert").

## Verifizierte Korrekturen am Review

- „18 Modul-Importe" → tatsächlich **19** (auf `main` und `pr-review-27`).
- Fokus-Modus liegt **nach** Form A/B im Brief-Bereich, nicht „zwischen den Brief-Optionen".
- Shortcuts stehen auch in `aria-label`, nicht nur im `title`.
- Emoji-Zählung „10/2/5" nicht reproduzierbar (statisch: 15 Emoji, 2 SVG, 17 ohne bei 34 Buttons).
- `selectionchange`-Listener existiert bereits (`website/js/document.js`), es fehlte nur der `disabled`-Zustand.

## FCP/FOUT-Messung (2026-12-03, Chrome unstable 160, CDP 9333)

Eingefrorene Kopie, Cache-Bypass, je 3 Läufe; Median:

| Profil | FCP | Font-Ende | Delta | FOUT | CLS |
|---|---:|---:|---:|:---:|---:|
| ungedrosselt | 92 ms | 52 ms | −40 | nein | ≈0 |
| 6× CPU | 204 ms | 116 ms | −88 | nein | 0 |
| Slow 4G | 2796 ms | 2923 ms | +127 | ja | ≈0 |
| 6× CPU + Slow 4G | 2856 ms | 2943 ms | +87 | ja | ≈0 |
| 6× CPU + Fast 3G | 2804 ms | 2942 ms | +138 | ja | ≈0 |

**Befund:** Richtung des Reviews bestätigt (FOUT nur unter Netz-Drosselung, CLS ≈ 0).
Absolutzahlen nicht reproduzierbar; Slow 4G und Fast 3G fallen in dieser Chrome-160/CDP-Kombination
zusammen (Preset-Artefakt, ~570 ms Fixkosten pro Request). Rohdaten: `/tmp/opencode/fcp-results.md` (flüchtig).

## Wo To-do-Listen & Roadmaps liegen (Stand 2026-12-03)

**Kanonisch / aktiv (`docs/meta/`):**

| Datei | Rolle |
|---|---|
| [[BACKLOG]] | **Die** To-do-Liste: nur offene Punkte nach Aufwand/ROI |
| [[ROADMAP]] | Produkt-Zukunft |
| [[HANDOFF]] §7 | Next Tasks für Folge-Sessions |
| [[PLATTFORM-WATCHLIST]] | Chrome-Plattform-Beobachtung |
| [[salutation-review-todo]] | To-do Salutation-Engine (4/80 Korpus) |
| [[AUFGABEN-WEGWEISER]] | Absicht → Datei → Test → Gate |
| [[ARBEITSANWEISUNG-GEOCODING-BENCHMARK]] | Plan Geocoding-Benchmark |
| [[B59-LAYER-PLAN]] | Plan `@layer`-Reihenfolge (`docs/css/`) |
| [[CHROME-CSS-RADAR]] | CSS-Radar (`docs/css/`) |
| `tools/CONSOLIDATION-BLUEPRINT.md` | Tool-Konsolidierung; Etappen 2–6 offen |
| [[BACKLOG-ARCHIV]] | erledigte Backlog-Einträge |
| [[Feature-Matrix]] | Umfang & Reifegrad (kein TODO) |
| [[DECISION-LOG]] / `DECISION-LOG-2026-H1` | Entscheidungen (kein TODO) |

**Archiviert / eingefroren (`docs/archive/`):**

- `docs/archive/todo-2026-11/` — 17 Pläne/Reviews + `done/` (nicht normativ)
- `docs/archive/batch/STATUS.md` — offen nur B94/B95; verweist auf [[BACKLOG]]
- `docs/archive/legacy-readmes/`, `AGENTS-LEGACY.md`, `dead-code-audit-2026-11-05.md`, `upstream-befund-2026-11-10.md`

**Im Code:** praktisch keine To-do-Kommentare. `TODO/FIXME`-Treffer sind fast alle Platzhalter
(`COBADEFFXXX`, `ADR-XXX`, `Chrome XXX`); der einzige echte Verweis ist `test/all.js:2046` („TODO #47/#48").

> **Pflegeregel:** offene Punkte nur in [[BACKLOG]]; [[HANDOFF]] §7 zeigt dorthin.
> `docs/archive/` bleibt unangetastet. Dieser Scratchpad sammelt nur Unentschiedenes.
