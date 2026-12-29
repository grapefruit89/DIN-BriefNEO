---
status: active
type: index
tags: [din-briefneo, map, aider-map, task-matrix, navigation]
summary: "Kanonische LLM-Map, Verzeichnis-Inventar und Task-to-File-Matrix für DIN-BriefNEO."
---

# DIN-BriefNEO – LLM-Map & Navigationsmatrix

> 🧭 **HINWEIS FÜR AGENTEN:**
> Lies vor jeder Aufgabe zuerst [`AGENTS.md`](AGENTS.md).
> Nutze diese Matrix, um ohne Suchbefehle direkt das richtige Modul anzusteuern.

---

## 1. Verzeichnis-Inventar

| Verzeichnis | Zweck & Inhalt |
| :--- | :--- |
| [`website/`](website/) | Produktive Vanilla Web-App: HTML, CSS, JS-Module, `website/fonts/` (WOFF2) |
| [`docs/`](docs/) | Doku gespiegelt: `docs/css/`, `docs/js/`, `docs/data/`, `docs/norm/`, `docs/meta/` |
| [`tools/`](tools/) | CLI-Werkzeuge: Server (`dev.sh`), Gates (`build_db.js`), Runner |
| `fonts/` | Rohschriften (`.ttf`) und Typografie-Pipeline (`fonts/subset_fonts.py`). **Nicht versioniert** (Lizenz) — Zeichensatz und Aufbau: [`docs/norm/ADR-TYPOGRAPHY.md`](docs/norm/ADR-TYPOGRAPHY.md) |
| [`test/`](test/) | Test-Suite: Unit-Tests, Korpus-Gate, Chrome-Runner; Zahlen in `docs/meta/TEST-DOSSIER.md` ([`test/all.js`](test/all.js)) |
| `skills/` | Agenten-Skills, flach im Root (Pfad in `opencode.json`) |
| `parked/` | Eingefrorene Vorarbeit, bewusst außerhalb von `website/` |
| `.trash/` | Geschützt, nie löschen |
| Root-Dateien | Grund je Eintrag: README, Abschnitt „Repo-Aufbau“ |
| [`docs/archive/batch/`](docs/archive/batch/) | Historische Batch-Verarbeitung, Kontrakte und Kaskaden-Skripte |

---

## 2. Task-to-File-Matrix (1-Zeilen-Disziplin)

| Aufgabe / Thema | Zuerst lesen | Fokus / Testfilter |
| :--- | :--- | :--- |
| **Paste, Caret, Zeilenlimit, contenteditable** | `website/js/document.js`, `website/css/sheet-common.css` | `--filter=DraftManager` |
| **Adress-Autocomplete, PLZ, Großkunden** | `website/js/address.js`, `website/js/address-data.js`, `website/js/geoapify-addon.js` | `--filter="PLZ\|Address"` |
| **Zwischenablage-Parsing** | `website/js/address-paste.js`, `website/js/address.js` | `--filter=Adressblock` |
| **Persistenz, Export/Import, Undo** | `website/js/persistence.js`, `website/js/draft-manager.js` | `--filter="DraftManager\|51-storage"` |
| **Form A/B, Mehrseiten, Umbruch** | `website/css/sheet-multipage.css`, `website/js/multipage-controller.js` | `--filter="Layout\|Scrollbars"` |
| **Anrede, Grußformel, Stil** | `website/js/salutation.js` | `--filter=Salutation` |
| **Aktueller Branch-Stand** | [`docs/meta/BRANCH-anrede-dropdown.md`](docs/meta/BRANCH-anrede-dropdown.md) | siehe dort |
| **Review der Branch-Änderungen** | [`docs/meta/REVIEW-anrede-dropdown.md`](docs/meta/REVIEW-anrede-dropdown.md) | siehe dort |
| **Formatierung (Telefon, Datum, IBAN, Geld)** | `website/js/format.js` | `--filter=format` |
| **Unterschrift, Stempel** | `website/js/signature.js`, `website/css/sheet-common.css` | `--filter=Signature` |
| **Agenten, Werkzeug-Registry, Live-Kanal** | `website/js/werkzeuge.js`, `tools/runtime.mjs`, `docs/js/AGENTEN-KANAL.md` | `--filter="werkzeuge\|Agenten-Kanal"` |
| **Schriften & Subsetting** | `website/js/font-feature.js`, `tools/fonts/subset_fonts.py` | `--filter=FontFeature` |
| **Seitenleiste, Dialoge, Theme** | `website/index.html`, `website/css/sidebar.css`, `website/js/settings.js`, `tools/sidebar-xray.mjs` | `--filter=SettingsManager`, `node tools/sidebar-xray.mjs` |
| **Farbrollen, Paletten, Themes** | `docs/css/ADR-COLOR-ROLES.md`, `website/css/base.css` | `node tools/contrast.mjs` |
| **Boot, FOUC, Reihenfolge** | `website/js/boot.js`, `website/js/boot-state.js`, `website/js/main.js` | `--filter="Zero Scrollbars"` |
| **Druck- & Layout-Messungen** | `tools/measure.mjs` | `node tools/measure.mjs pdf` |
| **Testbrief-Generator & Figuren** | `website/addons/testbrief/testbrief.js`, `figuren.json` | `node tools/measure.mjs brief` |
| **Fitness-Score & SSoT-Gate** | `tools/fitness.mjs` | `node tools/fitness.mjs` |
| **Bezugszeichen (inaktiv, #49)** | `website/addons/bezugszeichen/` | `--filter=Bezugszeichen` |

---

## 3. Live-Fakten & Invarianten (Single Source of Truth)

| Schlüssel | Wert |
| :--- | :--- |
| **Höchste Autorität** | [`docs/norm/Immutable-Law-Catalog.md`](docs/norm/Immutable-Law-Catalog.md) |
| **Vollständiger Wegweiser** | [`docs/meta/AUFGABEN-WEGWEISER.md`](docs/meta/AUFGABEN-WEGWEISER.md) |
| **Begriff & Konzept je Baustein** | [`docs/meta/SEMANTIC-ANCHORS.md`](docs/meta/SEMANTIC-ANCHORS.md) |
| **Lokaler Dev-Server / CDP** | Port `8088` (`./tools/dev.sh`) · Chromium DevTools Port `9222` |
| **Budget-Gates** | `AGENTS.md` ≤ 70 Z / 500 W · `map.md` ≤ 100 Z / 700 W / 5.500 B |
| **Geschützter Mülleimer** | `.trash/` (Invariante von `build_db.js`, niemals löschen) |
