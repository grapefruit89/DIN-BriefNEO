---
id: spec
title: "Spezifikation (Spec) — DIN-BriefNEO Baseline Features"
type: specification
status: active
created: '2026-06-26'
updated: '2026-09-30'
tags:
  - din-briefneo
  - din-briefneo/foundation
  - status/active
  - type/spec
summary: "Dokumentation und Spezifikation für Spezifikation (Spec) — DIN-BriefNEO Baseline Features."
anchors: [single-source-of-truth, fail-closed]
doc_links:
  - constitution
  - Immutable-Law-Catalog
  - longevity-guidelines
code_links:
depends_on:
---
# Spezifikation (Spec) — DIN-BriefNEO Baseline

Dieses Dokument beschreibt **erforderliches Verhalten**. Es ist nicht die Quelle der Millimeter, nicht der Implementierungsplan und nicht die Roadmap.

Das normative DIN-Brief-Modell inklusive belegter Geometrie steht in der IMR-Registry. HTML implementiert dieses Modell. CSS rendert es. JS erzeugt keine konkurrierende Normquelle.

Ein Brief instantiiert aus der 45er Registry nur die fachlich nötige Teilmenge. Nicht-Vorkommen ist kein Spec-Verstoß. Instantiierte Atome werden als `<din-…>` repräsentiert, ohne `customElements.define()`.

Umsetzung (CSS-Einheiten, Dateinamen, konkrete `data-*`-Attribute) gehört nach Architecture / Implementation.

---

## Feature 1: Vollständiger Briefbogen ohne Dokument-Scroll

**Als** Nutzer **möchte ich** den DIN-A4-Bogen vollständig im Arbeitsbereich sehen.

Akzeptanz:

- Das Blatt behält das Seitenverhältnis von DIN A4 (Proportion 210:297 laut IMR-Dokumentrahmen).
- Das Browser-Dokument scrollt nicht.
- Bei Größenänderung des Fensters bleibt der Bogen vollständig sichtbar und proportional.

## Feature 2: Form A und Form B

**Als** Briefschreiber **möchte ich** zwischen DIN-5008-Form A und Form B wechseln.

Akzeptanz:

- Der Wechsel ist in der UI erreichbar.
- Absenderzone, Anschrift, Infoblock, Falz, Lochung und Briefkern folgen der gewählten Form.
- Die belegten Y-Paare stehen in der IMR-Registry. HTML setzt sie um. Diese Spec wiederholt keine Millimeter.

## Feature 3: Hell- und Dunkelmodus

**Als** Nutzer **möchte ich** hell oder dunkel arbeiten.

Akzeptanz:

- Umschalter in der UI.
- Das Briefpapier bleibt in der Bearbeitung druckklar (helles Papier).
- Der Druck gibt weißes Papier mit dunklem Text aus.

## Feature 4: Lokale Entwürfe

**Als** Briefschreiber **möchte ich** Eingaben nicht verlieren.

Akzeptanz:

- Änderungen werden lokal gesichert.
- Der letzte Entwurf wird beim Öffnen wiederhergestellt.
- Speicherort ist localStorage (siehe Constitution).

## Feature 5: Rückmeldungen und zentrale Meldungstexte

**Als** Entwicklung **möchte ich** Systemrückmeldungen an einem Ort pflegen.

Akzeptanz:

- Nutzerfeedback ist sichtbar (Hinweis oder gleichwertig nativ).
- Meldungstexte und Speicher-Keys liegen nicht verstreut als Magie in jedem Modul.

---

## Bewusst nicht in dieser Spec

- Multipage-Karussell, Templates, CSS-Transforms
- automatischer Form-A/B-Wechsel nach Textlänge
- Geschlechtserkennung / RegExp-Anrede als Foundation-Pflicht
- zeitgesteuerter Dark Mode
- Easter-Egg-Diagnosepaneele
- Feldlisten des aktuellen HTML
- Container-Query-Rezepte, Viewport-Höhen in `vh`
- **Mobile Bedienung** (Entscheidung 2026-12-14): Die App ist 1:1 auf den Monitor
  ausgelegt. Eine mobile Nutzung ist kein Ziel; falls sie kommt, dann als eigene
  App oder Plugin — nicht als responsive Variante dieses Editors.
- **Cross-Browser-Fallbacks**: Ziel ist ausschließlich Chromium 158+ (siehe
  [[GUIDELINES-BROWSER-UPSTREAM]]). Keine Firefox-/Safari-Abzweige.

Solche Themen liegen in Roadmap, ADR oder Implementation.
