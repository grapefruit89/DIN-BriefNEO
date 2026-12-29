---
id: transfer-log
title: "Transfer-Log — DIN-Muster in andere Repos"
type: reference
status: active
created: '2026-12-29'
updated: '2026-12-29'
tags:
  - din-briefneo
  - meta
  - transfer
summary: "Herkunft und Ziel transportierter Muster; Umsetzung steht im Empfänger-Issue, Ergebnis wird hier ergänzt."
doc_links:
  - ADR-REGISTER
  - FAEHIGKEITSMATRIX
code_links: []
depends_on: []
---

# Transfer-Log

Regel: Hier stehen nur Herkunft, Ziel und Ergebnis. Muster, Anpassung und
Akzeptanz stehen im Empfänger-Issue. Transport heißt nicht Umsetzung.
Sobald ein Transfer entschieden ist, kommt hier eine Ergebniszeile dazu;
sind alle entschieden, wird das Log geschlossen statt Museum zu werden.
Refs #62, Meta #63.

| Muster aus DIN-BriefNEO | Ziel | Stand 2026-12-29 | Ergebnis |
|---|---|---|---|
| Addon-Löschbarkeit für Viewer-Extras | [markdown-viewer#57](https://github.com/grapefruit89/markdown-viewer/issues/57) | offen | noch nicht entschieden |
| Antipattern-Katalog mit Fixtures | [logorepo#24](https://github.com/grapefruit89/logorepo/issues/24) | offen | noch nicht entschieden |

Eingehende Transfers werden nicht hier doppelt geführt: Doctor bleibt
Kandidat (#58), Metadaten-Karte verworfen (#59), Budget-Ratsche in #55
gefaltet (#60), Sanitizer-Fixtures in #53 gefaltet (#61).
