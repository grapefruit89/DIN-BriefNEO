# DIN-BriefNEO — CSS-Architektur & Stylesheet-Landkarte (`website/css/`)

> **Stand:** 10. Dezember 2026  
> **Umfang:** 4 aktive Stylesheets (`base.css`, `sidebar.css`, `sheet-common.css`, `sheet-multipage.css`)  
> **Plattform:** Reines natives Chromium 158+ Baseline (CSS `@function`, CSS Multi-column L2, Container Queries, OKLCH, native Popovers)

---

## 1. Stylesheet-Übersicht & Metriken

| Datei | Zeilen | Regeln | Bytes | Primäre Rolle | Zuständigkeit |
|---|:---:|:---:|:---:|---|---|
| [`base.css`](file:///home/moritz/repos/DIN-BriefNEO/website/css/base.css) | 708 | 51 | 30,7 KB | Reset, Tokens, Mathematik | Design-Tokens (OKLCH), Typografie-Stacks, relative `@function` (`--mm-rel-x`, `--mm-rel-y`, `--pt-rel`), App-Shell-Grid & gemeinsame Print-Resets |
| [`sheet-common.css`](file:///home/moritz/repos/DIN-BriefNEO/website/css/sheet-common.css) | 810 | 83 | 26,4 KB | DIN-5008-Geometrie (Gemeinsam) | Token-Mapping (`din-blatt { --briefkopf-y: --mm-y(var(--geometrie-…)) }`), Falz- & Lochmarken, Anschriftfeld, Infoblock, Hilfslinien, Unterschrift |
| [`sheet-multipage.css`](file:///home/moritz/repos/DIN-BriefNEO/website/css/sheet-multipage.css) | 655 | 48 | 23,5 KB | Mehrseiten-Layout (Screen/Print) | Absolute `@function` (`--mm-abs-x`, `--mm-abs-y`, `--pt-abs`), CSS Multicol Level 2 Spaltenfluss, Paged Media `@page` & dynamische Folgeköpfe |
| [`sidebar.css`](file:///home/moritz/repos/DIN-BriefNEO/website/css/sidebar.css) | 1.827 | 257 | 58,0 KB | App-Shell & UI-Komponenten | Werkzeugleiste, Form A/B Umschalter, Drag&Drop, Toasts (`#hinweis-v4`), Popovers, Adress-Vorschläge, Badges |

> Metrik-Stand 2026-12-10. **Regeln** = Selektorblöcke inkl. verschachtelter `@media`-Blöcke (ohne Kommentare, ohne `@`-Regeln und Keyframe-Schritte); **KB** = KiB (1024 Byte).

---

## 2. Kaskaden-Ablauf & Lade-Reihenfolge (Cascade Flow)

Die Stylesheets werden bewusst und ausschließlich über statische `<link rel="stylesheet">`-Tags im HTML-`<head>` von [`website/index.html`](file:///home/moritz/repos/DIN-BriefNEO/website/index.html) eingebunden:

```html
<!-- 1. Tokens, Basis-Reset & DIN-Mathematik (@function) -->
<link rel="stylesheet" href="css/base.css">

<!-- 2. UI-Shell, Sidebar-Steuerung, Dialoge & Popovers -->
<link rel="stylesheet" href="css/sidebar.css">

<!-- 3. Gemeinsame DIN-5008-Blattgeometrie & Faltmarken -->
<link rel="stylesheet" href="css/sheet-common.css">

<!-- 4. Blatt-Schnittstelle: fest mehrseitig (Einzelseiten-Modus stillgelegt) -->
<link rel="stylesheet" href="css/sheet-multipage.css">
```

### Cascade-Hierarchie:
1. **`base.css`**: Legt die CSS Custom Properties auf `:root` fest und deklariert die standardisierten mathematischen CSS Functions (`@function`).
2. **`sidebar.css`**: Definiert alle isolierten Bedienelemente außerhalb des Briefblatts. Beeinflusst das Blatt nicht (0 Custom-Property-Kollisionen).
3. **`sheet-common.css`**: Etabliert das Custom Element `<din-blatt>` als `container-type: inline-size` und berechnet DIN-Felder deterministisch via `attr(data-* type(<number>))` und `cqw`/`cqh`.
4. **`sheet-multipage.css`**: Das spezialisierte Mehrseiten-Layout-Sheet vervollständigt den Kaskaden-Baum für den Inhaltskern (`#kern`, `#text`).

---

## 3. CSS-Schichten-Modell

```
┌────────────────────────────────────────────────────────────────────────┐
│ Layer 4: Utility-, Status- & Animations-Layer                          │
│   :root[data-theme], [data-plugin-*], [data-ueberlauf], @keyframes     │
└───────────────────┬────────────────────────────────────────────────────┘
                    │
┌───────────────────▼────────────────────────────────────────────────────┐
│ Layer 3: UI- & Seitenleisten-Layer                                     │
│   sidebar.css (Toolbar, Popovers, Segmented Controls, Badges, Toast)   │
└───────────────────┬────────────────────────────────────────────────────┘
                    │
┌───────────────────▼────────────────────────────────────────────────────┐
│ Layer 2: DIN-5008-Layout- & Blatt-Layer                                │
│   sheet-common.css · sheet-multipage.css                               │
│   (Form A/B Geometrie, Faltmarken, Paged Media @page, Print-Resets)    │
└───────────────────┬────────────────────────────────────────────────────┘
                    │
┌───────────────────▼────────────────────────────────────────────────────┐
│ Layer 1: Reset- & Shell-Layer                                          │
│   base.css (#app-shell Grid, Viewport-Scroll, Focus-Rings)             │
└───────────────────┬────────────────────────────────────────────────────┘
                    │
┌───────────────────▼────────────────────────────────────────────────────┐
│ Layer 0: Design-Tokens & Mathematische Funktionen                      │
│   base.css (:root OKLCH-Farben, Typografie-Stacks, @function Formeln)   │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Risiko-Prüfung & Neuralgische Punkte

### 4.1 Zirkuläre Importe & Lade-Konflikte
- **`@import`-Audit:** **0 Vorkommen.** Keine einzige Datei nutzt `@import`. Dadurch entfallen Netzwerkkaskaden und Latenzen auf dem Critical Rendering Path (FCP) vollständig.
- **Kein Sheet-Austausch mehr:** `sheet-multipage.css` ist fest verlinkt und damit render-blockierend — es gibt keinen Pfad mehr, auf dem ein zweites Layout nach dem ersten Paint nachrücken könnte.
  - Der frühere Einzelseiten-Modus (`sheet.css`) ist stillgelegt und entfernt: siehe [ADR-EINSEITEN-STILLGELEGT](file:///home/moritz/repos/DIN-BriefNEO/docs/norm/ADR-EINSEITEN-STILLGELEGT.md).
  - Ein `link.href`-Tausch ist **nicht** render-blockierend; genau daran hing der gemessene FOUC (38 ms nackter Dokumentfluss, danach Blattlayout).

### 4.2 Custom Properties Single Source of Truth (SSoT)
- **Root-Definitionen:**
  - Alle globalen Variablen sind auf `:root` bzw. `:root[data-theme]` in `base.css` deklariert (OKLCH Farbräume, Typografie, Schattierungen).
  - Die statische DIN-Geometrie steht ebenfalls auf `:root` (`base.css`, „2a. DIN-5008-GEOMETRIE": `--blatt-breite`, `--blatt-hoehe`, `--geometrie-*-y-*-mm`). `din-blatt` formt sie in Positions-Tokens (`--briefkopf-y`, `--falz-oben-y`, `--infoblock-y`, …) um — das HTML trägt keine Geometrie mehr.
- **Undeclared Variables Check:**
  - Alle Parameter (`--mm`, `--points`) sind Argumente nativer `@function`-Deklarationen.
  - Dynamische Variablen (`--sig-x`, `--sig-y`, `--sig-scale`, `--sig-rot`, `--i`) besitzen konsistente Fallback-Defaults (`var(--sig-x, 11.9cqw)`).
- **Namensraum-Kollisionen:**
  - Ein Kreuzvergleich zwischen den Custom Properties von `sidebar.css` und den Blatt-Stylesheets ergab exakt **0 Überschneidungen**. Komponenten überschreiben niemals versehentlich Blatt-Variablen.

### 4.3 Geometrie-Invarianz nach DIN 5008
- **Zentrale Maße Form A vs. Form B:**
  - Form B (Standard): Faltmarke 1 bei 105 mm, Anschriftfeld 45,8 mm, Infoblock Y = 51 mm.
  - Form A: Faltmarke 1 bei 87 mm, Anschriftfeld 28,9 mm, Infoblock Y = 34 mm.
- **Single Source of Truth im CSS:**
  - Die numerischen Maße stehen als Tokens in [`base.css`](file:///home/moritz/repos/DIN-BriefNEO/website/css/base.css) (`--geometrie-falzmarke-1-y-b-mm: 105`, `--geometrie-falzmarke-1-y-a-mm: 87`).
  - [`sheet-common.css`](file:///home/moritz/repos/DIN-BriefNEO/website/css/sheet-common.css) transformiert diese Werte über `var(...)` und `@function --mm-y()` in physische Millimeter bzw. Punkte.
  - Das `<din-blatt>` trägt keine `data-*`-Geometrie mehr; `tools/imr.js` prüft Tokens und HTML-Freiheit.

### 4.4 Print- vs. Screen-Isolierung
- **Druck-Resets:**
  - [`base.css`](file:///home/moritz/repos/DIN-BriefNEO/website/css/base.css) setzt im `@media print`-Block `color-scheme: light !important`, schaltet alle interaktiven Outlines ab und erzwingt `print-color-adjust: exact`.
  - [`sheet-multipage.css`](file:///home/moritz/repos/DIN-BriefNEO/website/css/sheet-multipage.css) unterdrückt garantiert alle Bildschirmelemente:
    ```css
    aside, .nicht-drucken, [popover], #hinweis-v4, #font-uploader,
    .unterschriftsbild-griff, .unterschriftsbild-drehgriff,
    #anschriftfeld::after { display: none !important; }
    ```
- **Spezifitäts-Hygiene:**
  - `!important` wird fast ausschließlich im Print-Block verwendet, um Browser-Defaults (wie automatische Druckränder oder Farbinversionen) zu überschreiben. Screen-Styles kommen ohne Spezifitätskriege aus.

---

## 5. Sidebar-Komponenten-Inventar (#37)

Jedes Bedienmuster der Seitenleiste ist **genau einmal** in `sidebar.css` definiert; die Zustände (Hover, Aktiv, Fokus, Deaktiviert) kommen aus denselben Tokens (`--accent-color`, `--focus-ring`, `--bg-card`, `--segment-bg`, `--text-muted`).

| Rolle | Muster / Selektor | Verwendung |
|---|---|---|
| Kopfzeile | `seitenleiste-kopf.seitenleiste-header-row.seitenleiste-header-actions` + `.icon-btn` | genau drei Icon-Aktionen (Brieffenster, Farbschema, DIN-Leitfaden), jede mit `title` |
| Moduswahl | `.seitenleiste-modus > .segmented-control` | Brief / Einstellungen |
| Primäraktion | `.btn.primary` | Drucken / PDF |
| Einklapp-Gruppe | `details.seitenleiste-einklapp` + `summary` | Datei, Geoapify-Key, Plugins, Test & Demo, Debug, Agent (natives HTML, kein JS) |
| Sekundärknopf | `.btn` | Datei-Aktionen, Schrift, Unterschrift, Demo, Kopieren |
| Leiser Knopf | `.btn.btn-ghost` | Musterbrief laden |
| Schalter | `input.sr-only` + `label.btn-latch` + `.btn-latch-led` | Falzmarken, Unterrand, Fokus, Plugins, Agent |
| Auswahlfeld | `select.seitenleiste-select` | Postvermerk, Schriftart |
| Segmentwahl | `.segmented-control` | Modus, Form A/B |
| Formatknöpfe | `.btn.btn-format` | Fett, Kursiv, Zitat |
| Eingabefeld | `.input-field` | Geoapify-Key |
| Fußzeile | `seitenleiste-fuss`, `.save-status`, `.btn-danger-subtle` | Speicherstatus, Brief zurücksetzen |
| Popover / Overlay | `.vorschlag-liste`, `.agenten-popover`, `#hinweis-v4`, `.glass-dialog` | Vorschläge, Agent-Info, Toasts, Dialoge |

**Regeln (maschinell geprüft in `test/all.js`):**
- **Radius:** genau drei Rollen — `--seitenleiste-radius-flaeche` (8 px, Flächen wie Popover/Dialog/Toast), `--seitenleiste-radius-knopf` (6 px, Buttons/Controls/Zeilen), `--seitenleiste-radius-pille` (999 px, Pillen/LEDs). Kein anderer `border-radius`-Wert in `sidebar.css`.
- **Schrift:** UI-Text ≥ 11,5 px (`--seitenleiste-untertitel: 0.72rem`, `--text-ui-2xs: 0.72rem`); Gruppenlabels einheitlich `.seitenleiste-label` (12 px, 600).
- **Border-Budget:** 77 → 45 `border*`-Deklarationen inkl. Radius (ohne Radius 53 → 21), gemessen am Regex `^\s*border(?:-[a-z]+)?\s*:`. Keine Gruppenboxen mit Rahmen; Trennung über Fläche und Abstand.
- **DOM-Tiefe:** maximale Tiefe in `#seitenleiste` 5 (vorher 7, 1-basiert ab `<aside>`); keine `seitenleiste-gruppe`-/`seitenleiste-untergruppe`-Wrapper mehr.
