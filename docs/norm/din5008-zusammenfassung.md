---
id: din5008-zusammenfassung
title: "DIN 5008 — eigene Zusammenfassung der Brief-Geometrie"
type: reference
status: active
created: '2026-12-23'
updated: '2026-12-23'
tags: [din-briefneo, norm, din5008, brief]
summary: "Selbst formulierte Zusammenfassung der für DIN-BriefNEO relevanten Maß- und Gestaltungsfakten der DIN 5008:2020-03. Kein Normtext."
doc_links:
  - spec
  - Immutable-Law-Catalog
  - ADR-TYPOGRAPHY
  - IMR-Registry
code_links:
  - website/css/base.css
  - website/css/sheet-common.css
  - website/css/sheet-multipage.css
depends_on:
  - spec
---

# DIN 5008 — eigene Zusammenfassung

> **Hinweis:** Diese Datei ist eine selbst formulierte Zusammenfassung der
> Maß- und Gestaltungsfakten, die DIN-BriefNEO umsetzt. Sie enthält **keinen
> Normtext**. Die verbindliche Fassung der DIN 5008:2020-03 gibt es
> kostenpflichtig bei DIN Media. Eine frühere Volltext-Arbeitsfassung wurde
> am 2026-12-23 aus diesem öffentlichen Repository entfernt (Issue #40).

## Brief-Geometrie (Fakten)

| Thema | Wert |
|---|---|
| Formen | Form A: hochgestelltes Anschriftfeld, Briefkopf 27 mm. Form B: tiefgestelltes Anschriftfeld, Briefkopf 45 mm. |
| Raster | 2,5 mm; Zeilenhöhe 4,23 mm (12 pt) |
| Zusatz-/Vermerkzone | 17,7 × 85 mm, mit integrierter Rücksendeangabe |
| Anschriftzone | 27,3 × 85 mm; Form B: erste Anschriftzeile bei 63,5 mm |
| Informationsblock | Rechts neben der Anschrift, Leitwörter und Bezugszeichen in fester Reihenfolge |
| Falzmarken | Form A: 87 mm und 192 mm; Form B: 105 mm und 210 mm (von oben) |
| Lochmarke | 148,5 mm (Blattmitte) |

## Gestaltung (eigene Worte)

- Fließtext nicht unter 10 pt; Absätze durch eine Leerzeile trennen.
- Betreff: Abstand zum Informationsblock und zur Anrede je zwei Leerzeilen, kein Punkt am Ende.
- Anlagenvermerk: mindestens drei Leerzeilen Abstand zu Gruß bzw. Firmenbezeichnung, nach dem Unterzeichner eine Leerzeile.
- Seitennummerierung „Seite X von Y“ vorzugsweise rechtsbündig in der Fußzeile, auch auf Seite 1.
- Datumsangabe in der Langform (z. B. „23. Dezember 2026“) oder numerisch nach ISO-Reihenfolge.

## Wo die Umsetzung steht

- Geometrie als CSS-Tokens: `website/css/sheet-multipage.css`, `website/css/sheet-common.css`
- Typografie-Entscheidungen: `docs/norm/ADR-TYPOGRAPHY.md`
- Fachmodell: `docs/norm/IMR-Registry.md`, `docs/norm/spec.md`
