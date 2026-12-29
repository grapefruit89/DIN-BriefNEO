---
id: adr-color-roles
title: "ADR: Farb-Rollen nach dem Radix-12-Stufen-Modell (OKLCH-nativ)"
type: adr
status: active
created: '2026-12-03'
updated: '2026-12-03'
tags:
  - din-briefneo
  - din-briefneo/css
  - farbe
  - tokens
summary: "12 semantische Farbrollen (Radix-Modell) als OKLCH-Tokens; keine Palette oder Bibliothek uebernommen."
doc_links:
  - ADR-CSS
  - Immutable-Law-Catalog
code_links:
  - website/css/base.css
  - tools/contrast.mjs
depends_on:
  - ADR-CSS
---

# ADR: Farb-Rollen nach dem Radix-12-Stufen-Modell

## Status

Aktiv (2026-12-03). Rollen-Aliase und Paletten-Basis liegen in
`website/css/base.css`; die Paletten-Vorschau ist Debug-only.

## Quelle

- **Radix Colors** — https://www.radix-ui.com/colors (abgerufen 2026-12-03).
- Lizenz: **MIT** — https://github.com/radix-ui/colors/blob/main/LICENSE.
- **Übernommen:** das 12-Stufen-Rollenmodell (Semantik der Stufen 1–12).
- **Nicht übernommen:** die Hex-/P3-Farbwerte, das npm-Paket, die
  APCA-Grenzen als Gate, die `.dark`-Klasse.

## Warum nicht die Palette

1. Radix liefert sRGB-Hex und P3. `tools/contrast.mjs` rechnet OKLCH → linear
   sRGB mit `clamp()`; P3-Farben würden still geklemmt und das Gate segnet
   eine Farbe ab, die der Nutzer anders sieht.
2. Das Projekt hat mit `--c-*-day/night`, `light-dark()` und dem Kontrast-Gate
   bereits eine eigene SSoT. Eine zweite Palette wäre eine zweite Wahrheit.
3. Kein CDN, kein npm-Runtime, kein Build.

## Unser Modell

Vier Basiswerte steuern alle UI-Farben:

| Variable | Bedeutung | Default |
|---|---|---|
| `--palette-neutral-h` | Hue der UI-Grautoene | 250 |
| `--palette-neutral-c` | Chroma-Multiplikator | 1 |
| `--palette-accent-h` | Hue des Akzents | 260 |
| `--palette-accent-c` | Chroma-Multiplikator | 1 |

Die `--c-*`-Tokens leiten daraus ab; `light-dark()` trennt Tag/Nacht. Der
Nachtmodus bleibt an `--nacht-basis` gekoppelt (Flächen), Text bleibt fix
(Invariante, maschinell geprüft in `test/all.js`).

## Rollen (Stufe → Token)

| Stufe | Rolle | Token |
|---:|---|---|
| 1 | App-Hintergrund | `--surface-app` |
| 2 | subtiler Hintergrund | `--surface-subtle` |
| 3 | Komponenten-Fläche | `--surface-component` |
| 4 | Hover | `--surface-hover` |
| 5 | Active | `--surface-active` |
| 6 | subtile Border | `--border-subtle` |
| 7/8 | starke Border / Fokus | `--border-strong` |
| 9 | Solid | `--accent-solid` |
| 10 | Solid Hover | `--accent-solid-hover` |
| 11 | schwacher Text | `--text-muted` |
| 12 | starker Text | `--text-primary` |

Die Aliase sind absichtlich noch ohne Verbraucher; die Migration der Regeln
auf die Rollen ist ein eigener Schritt.

## Kontrast

- Wahrheit ist `tools/contrast.mjs` (WCAG 2.x, 4.5 für Text).
- APCA (Radix) ist Referenz, kein Gate: WCAG 2.x ist die Projekt-Baseline.
- UI-Grenzen (3:1) sind noch **nicht** im Gate; das ist ein offener Punkt.

## Paletten-Vorschau

`[data-palette="…"]` überschreibt nur die vier Basiswerte. Vorschau im
Debug-Panel (`#dbg-palette`), nicht persistiert. Eine gewählte Palette wird
erst nach Kontrastlauf zum Default.

## Dateien

- `website/css/base.css` — Basisvariablen, Rollen, Presets
- `website/addons/debug-panel/debug-panel.js` — Vorschau-Auswahl
- `tools/contrast.mjs` — Gate

## Angleichung 2026-12-29 (Refs #65)

Palette seit PR #56: warmes Papier, Neutral-Hue 82, Chroma-Faktor 3,2, Akzent-Hue 248; Nachtbasis bleibt G3 0,50. Das Rollenmodell gilt, die alten Farbwerte sind Historie.
Status-Wahrheit: `docs/meta/ADR-REGISTER.md`.
