---
id: adr-register
title: "ADR-Register — Status, Geltung und Doku-Inventur"
type: reference
status: active
created: '2026-12-29'
updated: '2026-12-29'
tags:
  - din-briefneo
  - meta
  - adr
  - inventar
summary: "Einzige Status-Wahrheit für alle 20 ADRs, Doku-Klassifikation gegen main e16a63d und Zuständigkeit je Informationsart; Begründungen bleiben in den ADRs."
doc_links:
  - index
  - FAEHIGKEITSMATRIX
  - ID-REGISTER
code_links:
  - tools/docs-index.mjs
  - AGENTS.md
  - map.md
depends_on:
sections:
  - inventur
  - register
  - eine-wahrheit
  - offen
---

# ADR-Register und Doku-Inventur

Stand: `main` `e16a63d`, geprüft 2026-12-29 (Refs #64, #65).
Dieses Register ist die **einzige Status-Wahrheit** für ADRs. Die ADRs bleiben
an ihrem Ort; ihre Begründungen werden hier nicht kopiert oder gekürzt.
`node tools/docs-index.mjs --check` schlägt fehl, wenn ein ADR im Register
fehlt oder ein relativer Link in `AGENTS.md`, `map.md` oder `README.md` tot ist.

## Inventur `docs/`

158 versionierte Einträge, 2.392.697 B (davon 7 Symlinks im Archiv).
Klassifikation ohne Löschung: **20 Entscheidung** (ADRs unten),
**81 Archiv** (`docs/archive/`, historisch, siehe dortige README),
**57 lebend/Kandidat** (übrige Dateien inkl. 5 PDFs im Docs-Root).
„Tot“ ist für keine Datei bewiesen; Löschen braucht Einzelbeleg und
Luigi-Entscheidung.

| Bereich | Einträge | Bytes | Klasse |
|---|---:|---:|---|
| `archive/` | 81 | 812.304 | Archiv, nicht normativ |
| `meta/` | 25 | 774.983 | lebend/Kandidat, Verlauf |
| Docs-Root inkl. 5 PDFs | 7 | 400.794 | lebend/Kandidat, PDF-Zweck offen |
| `norm/` | 19 | 201.511 | Entscheidung + lebend |
| `js/` | 15 | 110.370 | Entscheidung + lebend |
| `css/` | 7 | 58.399 | Entscheidung + lebend |
| `data/` | 4 | 34.336 | Entscheidung + lebend |

Größter Einzelposten bleibt `docs/meta/DECISION-LOG.md` (532.231 B).
Er ist Verlauf, keine zweite Entscheidungswahrheit. Rotation/Archivierung
ist offen und wird nicht still in diesem PR entschieden. Die 23 Markdown
ohne Status stehen alle im Archiv; der Archiv-Kopf klassifiziert sie
gemeinsam als historisch, statt 23 Dateien mechanisch anzufassen.

## Register

Status-Vokabel: `gilt` = umgesetzt und verbindlich, `proposed` = Entscheidung
offen, `superseded` = ersetzt. Frontmatter nutzt die Schema-Werte
`active`/`draft`/`superseded`; bei Abweichung gilt diese Tabelle und der
ADR-Text wird angeglichen (#65).

| ADR | Status | Ersetzt durch | Zuständiger Code / Beleg |
|---|---|---|---|
| [[ADR-COLOR-ROLES]] | gilt | – | `website/css/base.css`, `tools/contrast.mjs` |
| [[ADR-CSS]] | gilt | – | `website/css/`, ResizeObserver-Ausnahmen benannt |
| [[ADR-MESS-SCHLEIFE]] | gilt | – | `tools/measure.mjs`, `test/all.js` |
| [[ADR-COLUMNAR-DATA]] | gilt | – | `website/data/`, `tools/content.mjs` |
| [[ADR-OFFLINE-ADDRESS-INTELLIGENCE]] | gilt | – | Offline zuerst, Geoapify nur Opt-in |
| [[ADR-ANLAGEN-TEXTAREA]] | gilt | – | `website/js/schema.js` |
| [[ADR-BINARY-ASSETS]] | gilt | – | `website/js/binary-storage.js`; Alt-Key wird nur gelöscht |
| [[ADR-CONTENTEDITABLE-MIGRATION]] | **proposed** | – | Luigi-Entscheidung bauen/verwerfen offen |
| [[ADR-DATA-PERSISTENCE]] | gilt | – | `letterState`, Schema v5, IndexedDB für Binär |
| [[ADR-EVENT-DRIVEN-ARCHITECTURE]] | gilt | – | `website/js/core.js`, sechs Topics |
| [[ADR-JS]] | gilt | – | HTML/CSS vor JS; Modulbestand ist STRUCTURE |
| [[ADR-RUNTIME-CONTEXT]] | gilt | – | HTTP-Server, kein `file://`-Versprechen |
| [[ADR-SENDER-SYNCHRONIZATION]] | gilt | – | `website/js/schema.js`, Eigentümerklassen |
| [[ADR-TOAST-SYSTEM]] | gilt | – | `website/js/core.js` |
| [[ADR-ANTIPATTERN]] | superseded | [[Immutable-Law-Catalog]] | Umschlüsselung bleibt historisch |
| [[ADR-EINSEITEN-STILLGELEGT]] | gilt | – | nur Mehrseiten-Engine aktiv |
| [[ADR-HTML]] | gilt | – | natives HTML, G11 kein ARIA |
| [[ADR-KISS-MINIMAL-JS]] | gilt | – | FOUC-Gate ist bewusste Verschärfung |
| [[ADR-OMNITRACEABILITY]] | gilt, Anspruch ehrlich begrenzt | – | Gates prüfen Form/Links/Register, nicht jede Aussage |
| [[ADR-TYPOGRAPHY]] | gilt | – | Inter Variable; Liberation entfernt |

## Eine Wahrheit pro Information

| Information | Einzige Wahrheit | Alles andere |
|---|---|---|
| Nutzer-Gesetze G1–G11 | `AGENTS.md` | Verweise, keine Kopien |
| Maschinelle Gesetze/Ratsche | `docs/norm/Immutable-Law-Catalog.md` + `tools/antipatterns/` | ADR-ANTIPATTERN nur Historie |
| Architektur-Entscheidung | jeweiliges ADR | Register trägt nur Status |
| ADR-Status | dieses Register | Frontmatter/Text angeglichen |
| Planung/Backlog | GitHub-Issues + Meta #63 | BACKLOG/HANDOFF/ROADMAP sind Verlauf/Kandidaten |
| Entscheidungsverlauf | `docs/meta/DECISION-LOG.md` | keine Norm, keine zweite ADR-Wahrheit |
| Repo-Struktur | generierte `docs/STRUCTURE.md` | Handlisten sind Verweise |
| Testfälle | `test/all.js` + generiertes `docs/meta/TEST-DOSSIER.md` | README/AGENTS/map ohne eigene Zahl |
| Fähigkeiten/Aufrufer | `docs/meta/FAEHIGKEITSMATRIX.md` | Tooling-Übersicht ist Sicht darauf |

## Offen, nicht still entschieden

- Zweck/Ablage der 5 PDFs im Docs-Root.
- Rotation des 532-KB-Decision-Logs und Abgleich von
  BACKLOG/HANDOFF/ROADMAP/SCRATCHPAD gegen Issues.
- Contenteditable-Migration bauen oder begründet verwerfen (Luigi).
- Archiv-Dateien einzeln mit Status-Kopf versehen oder Ordner-Kopf genügt.
