---
status: active
type: instructions
tags: [din-briefneo, agents, rules, governance]
summary: "Verbindliche Agenten-Leitplanken, Verfassungs-Invarianten und Kern-Workflows für DIN-BriefNEO."
---

# DIN-BriefNEO – Agenten-Verhaltensvertrag & Invarianten

> 🚨 **PFLICHT VOR JEDER AUFGABE:**
> 1. Vor jeder Aktion zuerst diese Datei (`AGENTS.md`) und [`map.md`](map.md) lesen.
> 2. Über die **Task-to-File-Matrix in `map.md`** punktgenau die Zieldatei ansteuern.
> 3. **Zero Rawhammering:** Kein blindes `grep -r`, kein spekulatives Suchen im Codebaum.

---

## 0. Unantastbare Nutzer-Gesetze (nur mit wörtlichem Auftrag)

**Gesetz, nicht Vorschlag** — nicht anfassen, nicht umdeuten, auch nicht „nur
kurz zum Testen". Änderung nur, wenn der Nutzer sie im selben Turn **wörtlich**
verlangt (z. B. „ändere G1"). Wer eines verletzt, hat einen Fehler gemacht:
zurückbauen, nicht verteidigen.
| ID | Gesetz | Maschinell durchgesetzt durch |
| :-- | :--- | :--- |
| G1 | Das DIN-A4-Blatt ist **900 px** breit. Immer. Kein Einpassen, kein Skalieren, nicht abhängig von Fenstergröße, Zoom oder Seitenzahl. Passt es nicht, kommt Scrollen dazu. | `test/all.js` → „Blattgroesse ist fest 900 px — kein Einpassen, kein Deckeln (Gesetz)" |
| G2 | Die Seitenleiste scrollt **nie**, ist ~300 px breit, und Icons/Buttons verschieben sich nicht („Pattex": Effekt erlaubt, Layoutsprung nicht). | `tools/seitenleisten-budget.mjs` (CI + pre-commit Stufe 6) |
| G3 | Nachtflächen bleiben bei `--nacht-basis: 0.50`; Kontrast wird über Text-Tokens gelöst, **nie** durch `filter: invert()`. | `tools/contrast.mjs` + `test/all.js` → „Nachtpalette" |
| G4 | Keine Abschalt- oder Sperrlogik an Bedienelementen, die niemand bestellt hat (B/I/❝ waren `disabled`, bis der Nutzer es zurückbaute). | `test/all.js` → „Nutzer-Gesetze" |
| G5 | Der Postvermerk ist ein **natives `<select>` mit Label** — kein Accordion, kein `<details>`, kein JavaScript. | `test/all.js` → „Nutzer-Gesetze" |
| G6 | **Kein Feature-Creep.** Nichts ergänzen, abschalten, ausgrauen oder sperren, was nicht wörtlich bestellt ist. Gilt auch für „offensichtlich sinnvolle" Extras. (G4 ist ein Fall davon.) | `test/all.js` → „Nutzer-Gesetze" (G4) + Review-Pflicht |
| G7 | Gescrollt wird **nur** bei einem mehrseitigen Blatt oder wenn der Nutzer selbst vergrößert (Mausrad, Strg+Plus, Debug-Regler). Ein einseitiges Blatt in Standardgröße scrollt nicht. | `tools/blatt-scroll.mjs` (CI) |
| G8 | Der kopierte Verbindungstext muss für einen Agenten **ohne** Inspector, CDP und MCP direkt ausführbar sein (curl-Zeilen, zwei Schritte). | manuell geprüft (Messung am laufenden Kanal 8765) |
| G9 | **No-Fly: WebMCP.** `document.modelContext`, `window.dinBriefAgent` und jeder browser-eingebaute Agenten-Transport sind verboten — es gibt genau **einen** Weg in den Brief, den Live-Kanal. Nicht vorschlagen, nicht einbauen, nicht erwähnen. | `tools/no-fly.mjs` (CI + pre-commit) + `tools/antipatterns/project.json` → P47 (Katalog A69) |
| G10 | **Nur Chromium 158+.** Keine Firefox-/Safari-Fallbacks, keine Polyfills, keine Browser-Weichen, kein Umbau für andere Engines — auch nicht „nur mal testen". Die App bleibt 1:1 Monitor; mobil nur als eigene App/Plugin. Nicht vorschlagen, nicht einbauen. | `tools/antipatterns/project.json` → P48 (Katalog A70) + Test „G10" in `test/all.js` (CI + pre-commit) |
| G11 | **Kein ARIA/Screenreader-Markup.** Keine `aria-*`, kein `role=`, keine Screenreader-Texte; Zustand über `data-*`. Nicht wieder einbauen. | `tools/antipatterns/project.json` → P49 (Katalog A71) + Test „P49" in `test/all.js` |
G1 vs. G7: ein 900-px-Blatt ist 1273 px hoch und scrollt auf einem 1080er-Monitor zwangsläufig — Physik, kein Grund, das Blatt zu verkleinern (G1 gilt). **Orts-Invarianten (unverrückbar, Nutzerauftrag 2026-12-14):** `#toggle-fuss` gehört ausschließlich in `#zone-setup` (Einstellungen), nie in `#zone-dokument`; `#btn-testbrief` gehört ausschließlich in `.seitenleiste-export-group` (Brief-Hauptansicht), nie in `#zone-setup`; maschinell geprüft in `test/all.js` („Orts-Invarianten …“) und als Orts-Ratsche in `tools/laws.mjs`.

Neue Gesetze kommen nur durch den Nutzer dazu: Satz zitieren, ID vergeben,
Probe in `test/all.js` ergänzen, hier eintragen.

---

## 1. Absolute Sicherheits- & Verfassungs-Invarianten

1. **Höchste Autorität:** [`docs/norm/Immutable-Law-Catalog.md`](docs/norm/Immutable-Law-Catalog.md) steht über allem. Bei Konflikten gilt immer der Law Catalog.
2. **Vanilla Web & Zero-Build:** Ausschließlich reines HTML5, CSS (OKLCH, modern) und native ES-Module. **Kein Webpack, kein Vite, kein Babel, kein TypeScript, kein Runtime-Framework**.
3. **Persistenz & Datenintegrität:** `localStorage` nur für Text-Entwürfe (`din_draft`); `IndexedDB` für Binär-Blobs. Kein Base64 in JS-Modulen (Law A64).
4. **Verfassungsschutz:** `.trash/` ist eine geschützte Invariante und darf nicht gelöscht werden. `website/fonts/` enthält die produktiven `.woff2`-Dateien.
5. **Verworfen bleibt verworfen:** Abgelehnte Features in `docs/archive/` oder `docs/meta/DECISION-LOG.md` werden niemals ohne expliziten Nutzerauftrag reaktiviert.
6. **Addon-Architektur:** Neue optionale Funktionen leben gekapselt unter `website/addons/<name>/` mit `activate()`/`dispose()`; Details in [`website/addons/README.md`](website/addons/README.md). Kein Feature-Creep im Kern (G6).

---

## 2. Kanonische CLI-Werkzeuge & Workflows
| Aufgabe | Kanonischer Befehl | Funktion |
| :--- | :--- | :--- |
| **Lokale Vorschau** | `./tools/dev.sh` (`din-dev`) | Server Port 8088 (no-cache) + Debug-Browser (CDP `:9222`); beendet alte Instanzen deterministisch |
| **Unit- & Korpus-Tests** | `npm test` | Führt Chromium Unit-Tests & Korpus-Gate aus; Zahlen stehen generiert in `docs/meta/TEST-DOSSIER.md` |
| **Fitness-Gate & SSoT** | `node tools/fitness.mjs` | Reality Reconciliation, Fitness-Score muss 100% sein |
| **Wegweiser-Gate** | `node tools/fitness.mjs repo-map` | Prüft Pfad-Existenz und Vollständigkeit der JS-Module |

---

## 3. Checkliste vor & nach jeder Code-Änderung

1. Vor der Bearbeitung: `map.md` prüfen und nur die zuständige Datei öffnen.
2. Keine Annahmen bei Layout-Fragen: Visuelle Messungen per `node tools/measure.mjs pdf` verifizieren.
3. Gates: Entwicklung/normale Commits nur `npm run check:fast` (< 20 s inkl. FOUC-Smoke, 8 Eckfälle); `npm run check:full` (128er-FOUC-Matrix) nur einmalig vor `git push`, bei Boot-/CSS-Ladeketten oder in CI.
4. Ausführliche Richtlinien, Historie und Rollen: Siehe [`docs/meta/AUFGABEN-WEGWEISER.md`](docs/meta/AUFGABEN-WEGWEISER.md) und [`docs/archive/AGENTS-LEGACY.md`](docs/archive/AGENTS-LEGACY.md).
