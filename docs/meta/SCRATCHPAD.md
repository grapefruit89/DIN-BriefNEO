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
- [x] `font-display: optional` + Font-Preload — gemessen, siehe unten.
- [x] Dynamische Imports für `werkzeuge.js` — gemessen, **kein Gewinn**, verworfen.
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

## Fremdmessung aus `abcus ai.txt` (2026-12-03, **nicht nachgemessen**)

Quelle: Bericht eines Abacus-AI-Agenten, der im Repo-Root landete und am
2026-12-03 nach Prüfung gelöscht wurde. Messumgebung dort: **Chrome 150
(Electron/AbacusAIDesktop) über CDP**, Cache aus, CPU-/Netz-Drosselung.
Status: **`unverified`** — hier nicht reproduziert. Die eigene Messung oben
(Chrome 160) bestätigt die *Richtung*, nicht die Absolutwerte.

### 1. FOUC-Ursache ist `font-display: swap` (`website/css/base.css:172`)

| Profil | FCP | Font-Ende | Delta | FOUT |
|---|---:|---:|---:|:---:|
| 1× CPU, kein Netz | 156 ms | 140 ms | −16 | nein |
| 6× CPU, kein Netz | 476 ms | 253 ms | −223 | nein |
| Slow 4G | 1504 ms | 1626 ms | **+122** | **ja** |
| 6× CPU + Slow 4G | 1772 ms | 1823 ms | +51 | **ja** |
| 6× CPU + Fast 3G | 5496 ms | 6924 ms | **+1428** | **ja** |

CLS in allen Läufen **0**: `font-size-adjust: 0.535` auf `din-blatt`, Metrik-
differenz Inter↔Fallback nur **−0,87 %** (−5,1 px auf 582 px). Es springt
nichts, nur die Glyphenform tauscht.

**Konsequenz:** `font-display: optional` + Font-Preload ist hier gefahrlos —
erster Aufruf bleibt notfalls Fallback, danach kommt die Schrift aus dem Cache.
Der FOUT verschwindet konstruktiv statt kosmetisch. (Offener Punkt oben.)

### 2. Negativ-Ergebnis: `modulepreload` macht es schlechter

19× `modulepreload` → FCP-Median **184 ms** gegenüber **160 ms** unverändert
(Bereich 176–252 ms). Ursache: die Preloads konkurrieren mit den vier
render-blockierenden CSS-Dateien um dieselben Verbindungen, und CSS gate-t den FCP.

Font-Preload allein: FCP neutral, Schrift ~11 ms früher (110 statt 121 ms).

**Konsequenz: nicht einbauen.** Kein Backlog-Eintrag, nur dieser Vermerk.

### 3. Modul-Wasserfall und Kandidaten für dynamische Importe

Zeitachse (dort gemessen): `main.js` 40 ms → 18 statische Importe 144 ms →
Welle 3 153–162 ms → `multipage-controller.js` 172 ms. 104 ms Lücke.
Hier verifiziert: `website/js/main.js` hat tatsächlich **19** statische Importe.

Kandidaten für `import()` bei Bedarf: `werkzeuge.js` **44 KB**, `address.js`
**66 KB**, `persistence.js` **34 KB** — alle drei werden beim Start geladen,
obwohl sie erst bei Interaktion gebraucht werden.

Startlast dort: 39 Requests / 802 KB. Größte Posten: `sidebar.css` 66 KB,
`address.js` 66 KB, `orte.json.gz` 82 KB, `grosskunden.json.gz` 53 KB,
`address-data.js` 45 KB, `werkzeuge.js` 44 KB.

### 4. Boot-Maske: leeres Blatt bis zum FCP

| Profil | first-paint | FCP | leeres Blatt |
|---|---:|---:|---:|
| Slow 4G | 1260 ms | 1504 ms | 244 ms |
| Fast 3G | 4432 ms | 5496 ms | 1064 ms |

Bewusste Entscheidung („Blatt liegt auf dem Tisch"), kein Defekt. Nur als
Größenordnung notiert, damit niemand es später für einen Fehler hält.

## 2026-12-03 — FOUC-Fix umgesetzt, dynamische Importe verworfen

Messstrecke: frisches Chrome-Profil je Lauf (Cache leer), CDP-Bypass,
Chrome 160 unstable headless, 5 Läufe je Variante, Median + Bereich.
`fast` = ungedrosselt, `slow` = Slow 4G (1,6/0,75 Mbit, 150 ms RTT) + 4× CPU.

### 1. FOUC: Ursache bestätigt und behoben

Textbreiten-Sonde (16 px, `Test-Inter` → sonst `system-ui`), Breite nach dem
ersten Paint gegen Breite nach 2 s:

| Zustand | Breite Start | Breite Ende | Delta |
|---|---:|---:|---:|
| `font-display: swap` | 654,33 px | 608,09 px | **−46,24 px** |
| `font-display: optional` + Preload | 608,09 px | 608,09 px | **0** |

Mit Preload kommt die Schrift **vor** dem ersten Bild: `inter-variable.woff2`
34 KB, 192–196 ms, FCP 224 ms (fast). Der späte Tausch entfällt, Inter bleibt.
Nebenbefund: der Fallback ist **nicht** metrisch identisch — die Sonde misst
7,5 % Breitenunterschied (der Review nannte −0,87 %; das gilt allenfalls für
x-Höhe über `font-size-adjust: 0.535`, nicht für die Vorschubbreiten).
Auf sehr langsamen Leitungen bleibt der erste Aufruf deshalb im Fallback.

### 2. Dynamische Importe: gemessen, kein Gewinn, zurückgebaut

Umbau (testweise): `werkzeuge.js` nicht mehr statisch in `main.js`, sondern per
`import()` — einmal im Idle, einmal erst nach `load`.

| Variante | FCP fast | FCP slow | DCL slow |
|---|---:|---:|---:|
| Baseline | 272 ms | 1712 ms | 4147 ms |
| `import()` im Idle | 228 ms | 1720 ms | 4154 ms |
| `import()` nach `load` | 280 ms | 1728 ms | 4154 ms |

Alles innerhalb der Streuung (FCP-Spanne 208–304 ms). Ursache laut
Ressourcen-Zeiten: `werkzeuge.js` ist **nicht** der Bremsklotz, sondern
`address-data.js` (44 KB) — der DCL hängt daran, nicht an den 43 KB der
Agenten-Werkzeuge. `requestIdleCallback` feuert zudem schon während des
Netz-Wartens, ist also kein Deferral. **Entscheidung: bleibt wie es ist.**
Der Umbau kostete drei Dateien (main/settings/werkzeuge) plus Re-Render-Signal —
für null messbaren Gewinn.

### 3. Ungültige Messung (verworfen)

Die Idee, die zwei Module per `Network.setBlockedURLs` zu blockieren, ist
**kein** brauchbares A/B: `main.js` importiert sie statisch, das Blockieren
tötet den ganzen Modul-Graphen (13 statt 34 Requests, DCL 1723 statt 4147 ms).
Die Zahl beschreibt „Seite ohne App", nicht „App ohne Agenten-Module".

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
