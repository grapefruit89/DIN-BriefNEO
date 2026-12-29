---
id: immutable-law-catalog
title: "Immutable Law Catalog (MUST-USE vs FORBIDDEN)"
type: reference
status: active
created: '2026-06-26'
updated: '2026-11-06'
tags:
  - din-briefneo
  - din-briefneo/foundation
  - status/active
  - type/reference
summary: "Dokumentation und Spezifikation für Immutable Law Catalog (MUST-USE vs FORBIDDEN)."
doc_links:
  - constitution
  - longevity-guidelines
  - spec
code_links:
depends_on:
sections:
  - klassifikation
  - part-i-must-use-principles
  - part-ii-forbidden-antipatterns
  - part-iii-single-source-keine-15-kopien
  - part-iv-amendment-protocol
  - part-v-enforcement
---
> **Einordnung des Namens.** Was hier „Law" heißt, ist in der Architekturpraxis
> **Architecture Invariants** bzw. **Policy-as-Code** (Vorbild: ArchUnit): Regeln
> mit IDs, die maschinell geprüft werden (`tools/reconciliation.js`,
> `tools/build_db.js`). „Law" ist die bewusst strenge Selbstbindung des Projekts —
> nicht zu verwechseln mit dem fachlichen Regelwerk (DIN 5008), dessen
> Geometrie-Fakten in `docs/norm/din5008-zusammenfassung.md` stehen (eigene Zusammenfassung, kein Normtext). Siehe `docs/meta/SEMANTIC-ANCHORS.md`.

# DIN-BriefNEO — Architectural Law: MUST-USE vs. ANTIPATTERN

**Status:** Bindend. Änderungen nur per ADR und menschlichem Entscheid.
**Override:** Jede Änderung referenziert dieses Dokument in einer ADR.

Dieses Dokument ist die autoritative Quelle für Verbote und Plattformprinzipien. Es wird **referenziert**, nicht an fünfzehn Stellen kopiert. Es enthält nicht die 45 Atomnamen und nicht die DIN-Millimeter.

Die Browser-Baseline steht nur in [[longevity-guidelines]]: **Chrome 158+** (Chrome-only-Spezialisierung).

**Laufzeitkontext:** Die App läuft ausschliesslich über einen lokalen Webserver. `file://` ist seit
ESM + CSP kein unterstütztes Ziel mehr und darf **nicht** als Begründung für Normen herangezogen
werden — siehe [[ADR-RUNTIME-CONTEXT]]. „Offline“ bedeutet in diesem Projekt *netzunabhängig*,
nicht *serverlos*.

------

## Klassifikation

| Stufe | Bedeutung |
| :--- | :--- |
| HARD BAN | Darf nicht eingeführt oder weiterverwendet werden. |
| PREFERRED | Verbindlich bevorzugte moderne Lösung. |
| FALLBACK | Zulässig, wenn Preferred für den konkreten Fall keinen Vorteil hat oder ungeeignet ist. |
| INFO | Begründung oder Verweis, keine eigene Norm. |

Plattform-APIs in den MUST-USE-Tabellen sind PREFERRED native Lösungen. Eine neuere, stabile native Alternative darf sie nach Longevity-Check ersetzen. Das ist kein Gesetzesbruch.

------

## PART I — MUST-USE PRINCIPLES

### HTML Layer

| # | Stufe | MUST-USE | Zweck |
| :--- | :--- | :--- | :--- |
| H1 | HARD BAN Gegenteil | Semantische `<din-…>`-Tags für **instantierte** Atome der 45er Registry. Zonen sind Container, keine Atome. `customElements.define()` ist dafür nicht erforderlich. Implementierungs-Wrapper ohne Fachbedeutung sind verboten. Die Atomliste steht in der Architecture-Registry. | Eine Semantik, keine 15er Pflichtliste, keine 45 JS-Klassen |
| H2 | PREFERRED | Native Popover API wo Overlay/Toolbar/Hinweis gebraucht wird | Browser-Top-Layer statt z-index-JS |
| H3 | HARD BAN Gegenteil | `contenteditable="plaintext-only"` für Metadatenfelder | XSS- und Struktur-Schutz |
| H4 | PREFERRED | `contenteditable="true"` nur im Briefkern | kontrollierte Inline-Formatierung |
| H5 | PREFERRED | Invoker Commands (`commandfor`, `command`) wo nativ tragfähig | weniger Listener |
| H6 | PREFERRED | `<dialog>` für destruktive/modale Aktionen | Fokusfalle, Semantik |
| H7 | HARD BAN Gegenteil | `<script type="module">` | kein Bundler |
| H8 | HARD BAN Gegenteil | Kein Inline-JS außer anti-FOUC / Hydration | Trennung der Schichten |
| H9 | HARD BAN Gegenteil | Eindeutige `id`-Attribute | definiertes Targeting |
| H10 | PREFERRED | Native HTML-Elemente (`<button>`, `<dialog>`, `<label>`) statt ARIA-Rollen und -Attribute | eine Semantik, keine zweite Ebene |
| H11 | PREFERRED | `setHTML()` oder `textContent` als Default; `setHTMLUnsafe()` nur, wo ungefiltertes HTML die bewusste Anforderung ist | Ungefiltertes HTML ist der XSS-Pfad; die native Sanitizer API ist auf der Baseline da |

Es gibt keine Pflicht, ein `<meta name="chrome-minimum-version">` als Gesetz zu führen. Die Baseline steht in den Longevity-Guidelines.

### Storage & Persistence Layer

| # | Stufe | MUST-USE | Zweck |
| :--- | :--- | :--- | :--- |
| S1 | HARD BAN anderer Produktspeicher | `localStorage` für Produktdaten | **Synchron** (Boot-Restore ohne await, kein FOUC), Zero-Dependency, Datenmenge passt (ein Brief + Einstellungen). Andere Speicher-APIs sind nicht „unbrauchbar“, sondern für diesen Kontext nicht gewählt — siehe [[ADR-RUNTIME-CONTEXT]]. **Binär-Assets (Signaturbild, Schriftdatei) sind keine Produktdaten im Sinne dieser Zeile** — siehe A34 |
| S2 | PREFERRED | JSON für gespeicherte Strukturen | prüfbares Format |

### Time

| # | Stufe | MUST-USE | Zweck |
| :--- | :--- | :--- | :--- |
| TM1 | HARD BAN im Produkt | `Temporal` für alle Datums-/Zeitoperationen in `website/` | `Date` ist in `website/` unzulässig. Tooling (`tools/`, `agent/`) ist ausgenommen. `moment.js`, `date-fns`, `luxon` bleiben überall verboten. |

### Tooling & Dependencies

| # | Stufe | MUST-USE | Zweck |
| :--- | :--- | :--- | :--- |
| T1 | HARD BAN Gegenteil | Zero Runtime-Dependencies | Doppelklick auf die HTML-Datei |
| T2 | HARD BAN Gegenteil | Keine CDNs im Produkt | DSGVO, Offline |
| T3 | PREFERRED | System-Font-Stacks, optionale lokale WOFF2 | Offline-Typografie |
| T4 | PREFERRED | Inline-SVG für Icons | keine Icon-Fonts |
| T5 | HARD BAN Gegenteil | Node-Werkzeuge nur Entwicklung, nicht Auslieferung | Grenze Produkt / Tooling |

### Color

| # | Stufe | Regel | Zweck |
| :--- | :--- | :--- | :--- |
| C1 | PREFERRED / FALLBACK | Farbkette **OKLCH → Lab/LCH → HSL → RGB → HEX → Named**. OKLCH ist Stufe 1. Eine niedrigere Stufe nur, wenn die höhere für den Fall keinen sinnvollen Vorteil bietet oder ungeeignet ist. | moderne Farbe ohne Verbot sinnvoller Tokens wie `#fff` |

> **Verschärfung für `website/css/*.css` (2026-11-25):** In CSS-Dateien sind HEX, `rgb()`/`rgba()` und `hsl()`/`hsla()` jetzt per **HARD BAN** (`critical`) ausgeschlossen — Web-Regeln `W4`, `W5`, `W6` in `tools/antipatterns/web.json`. Zulässig sind ausschließlich `oklch()`, `light-dark()`, `color-mix()`, `transparent` und `currentColor`. Außerhalb von `*.css` bleiben `<meta name="theme-color">` in HTML und der Boot-Notfallkasten in `main.js` unberührt.

### Documentation

| # | Stufe | MUST-USE | Zweck |
| :--- | :--- | :--- | :--- |
| D1 | PREFERRED | Markdown + YAML-Frontmatter für Specs, ADRs, Guides | diff- und maschinenlesbar |
| D2 | HARD BAN Gegenteil | Agenten **referenzieren** Constitution, Catalog und Spec per ID | keine Volltext-Spiegelung |
| D3 | HARD BAN Gegenteil | Entwicklungs-Wissensbasis darf den Catalog **indexieren**, nicht als zweite Gesetzesschrift führen | eine SSoT |

------

## PART II — FORBIDDEN ANTIPATTERNS

Soweit nicht anders markiert: HARD BAN.

### Time

| # | ANTIPATTERN | Ersatz | Grund |
| :--- | :--- | :--- | :--- |
| A48 | **jede** Date-API in `website/`: `new Date()`, `Date.parse`, `Date.now`, `.getTime()`, `.getFullYear()`, `.getMonth()`, `.getDate()`, `.getHours()`, `.getMinutes()`, `.getSeconds()`, `.toISOString()`, `.toLocaleDateString()`; `moment.js`, `date-fns`, `luxon` überall | `Temporal` (`Temporal.Now.zonedDateTimeISO('Europe/Berlin')`, `Temporal.PlainDate`, `Temporal.PlainTime`) | HARD BAN im Produkt (verschärft 2026-11-22: auch die **Methoden**, nicht nur die Konstruktoren — sonst kommt Date über `input.getFullYear()` zurück). Gilt für `website/**`. `tools/`, `agent/` und Tests dürfen `Date` nutzen, aber nicht an Produktivcode durchreichen. Legacy-Date-Libraries bleiben projektweit verboten. |
| A50 | `Temporal.Now.plainDateISO()` (und andere `Temporal.Now`-Ableitungen) **ohne explizite IANA-Zeitzone** in `website/` | `Temporal.Now.zonedDateTimeISO('Europe/Berlin').toPlainDate().toString()` — zentral in `51-persistence.js` (`currentISODate()`), referenziert statt neu geschrieben | Ohne Zone nutzt `plainDateISO()` die System-Zeitzone (UTC in CI/VMs/Servern); zwischen 00:00 und ~02:00 deutscher Zeit liefert sie den Vortag → Dateiname/Metadaten widersprechen dem Briefdatum. „Heute" lebt in genau einem Modul (Single Source of Truth). |

### Color, CSS, Struktur

| # | Stufe | ANTIPATTERN | Ersatz | Grund |
| :--- | :--- | :--- | :--- | :--- |
| A16–A20 | FALLBACK-Politik | Farbe **oberhalb** der benötigten Kettenstufe ohne Vorteil erzwingen oder die Kette ignorieren | C1: OKLCH → Lab/LCH → HSL → RGB → HEX → Named | OKLCH bleibt Standard #1; Hex/RGB/HSL/Named sind nicht kategorisch verboten |
| A21 | HARD BAN | CSS-Preprozessoren | natives Nesting + Custom Properties | kein Build |
| A22 | HARD BAN | CSS-in-JS | Stylesheets | JS-Overhead, FOUC, bricht `@layer`-Kaskade und CSP ohne `unsafe-inline` |
| A23 | HARD BAN | `@import` in CSS-Dateien | `<link>` | Ladeblockade |
| A24 | HARD BAN | Produkt-Token ohne Definition in `:root` | Token in `:root` als Literal oder `var(--x, literal)` anlegen. Verbraucher dürfen `var(--token)` nutzen, wenn `--token` in `:root` steht. Rohe `var(--undeclared)` ohne Fallback bleiben verboten. | stilles Versagen |
| A25 | HARD BAN | Inline `style` für Farbe/Layout (`style.color`, `style.background`, `style.display`) | CSS | Ausnahme: kurzlebige Koordinaten am Selektionsanker; CSS Custom Properties für UI-Zustand (Dimmer, Signatur-Transform, Swipe) dürfen per JS gesetzt werden |
| A26 | HARD BAN | `filter: invert(1)` für Dark Mode | `light-dark()` | zerstört Papierfarbe |
| A42 | HARD BAN | doppelte `id` | eindeutige `id` | undefiniertes DOM |
| A43 | HARD BAN | unkontrolliertes Dokument-/Seiten-Scrolling | `overflow` am Dokument begrenzen; internes Scrollen MAY in abgegrenzter UI | Viewport bleibt Brief-Arbeitsfläche |
| A44 | HARD BAN | generisches `div`/`span` **für ein instantiiertes Registry-Atom** | kanonisches `<din-…>` | Kompositionsflächen (gemeinsame Namenszeile) und reine UI dürfen generisch bleiben |
| A45 | HARD BAN | jede Referenz aus `website/` heraus: `../..`, `/docs/`, `/tools/`, absolute Dateisystempfade, sowie **ladende** Verweise (Script/Style/Font/Bild) auf fremde Hosts | ausschliesslich Pfade **relativ innerhalb** `website/` | **`website/` ist auslieferbar.** Kopiert man den Ordner allein auf einen Webserver, muss die App vollstaendig starten — kein `docs/`, kein `tools/`, kein Repo drumherum. Erzwungen von `tools/isolation.js`. Ausgenommen: `@adr`/`@guide`-Kommentare (Traceability ohne Laufzeitwirkung), optionale Fach-APIs per `fetch()` nach der A38-Allowlist und **Same-Origin-URL-Pfade in `fetch()`** (`fetch('/__geokey')`): ein solcher Aufruf laedt keine Datei aus dem Repository, sondern fragt den ausliefernden Server; antwortet er 404, laeuft die App unveraendert weiter (Praezisierung 2026-11-22, `tools/isolation.js`). |
| A46 | HARD BAN | `page-break-before: always` auf Layout-Wurzeln | kontrolliertes Print | leere erste PDF-Seite. **Gegenpflicht:** Sperrt der Viewport per `overflow: hidden` + `height: 100vh` (A43), MUSS `@media print` ihn mit `html, body { overflow: visible; height: auto; }` wieder freigeben — sonst schneidet der Druck ab oder bleibt leer. |
| A47 | HARD BAN | komplexe UI in `contenteditable="true"` | Geschwister außerhalb des Edit-Roots | Browser löscht Innenstruktur |
| A49 | HARD BAN | JS-basiertes Text-Fitting & DOM-Layout-Polling (`scrollWidth > clientWidth`, MutationObserver für Textanpassung, `48-text-fit.js`) | CSS `field-sizing: content`, `overflow: clip`, `text-wrap: balance/pretty`; **Feldbreite begrenzt die Eingabe** (Sperre in `document.js`, DECISION-LOG 2026-11-12). `text-fit` ist Projekt-HARD-BAN (P39). | Verursacht Layout Thrashing, Ruckeln und JS-Overhead. Natives CSS löst die dynamische Feld- und Textanpassung performant und 100% deklarativ. `text-fit` scheidet aus: es verkleinert die Schrift und erzeugt mehrere Schriftgroessen im Brief. |

> **Verschärfung für `website/css/*.css` (2026-11-25):** Die Fallback-Politik (A16–A20) ist in CSS-Dateien ein **HARD BAN** (`critical`): HEX, `rgb()`/`rgba()` und `hsl()`/`hsla()` sind unzulässig (`W4`–`W6` in `tools/antipatterns/web.json`). Nur `oklch()`, `light-dark()`, `color-mix()`, `transparent` und `currentColor` sind erlaubt. HTML-`<meta name="theme-color">` und der Boot-Notfallkasten in `main.js` stehen außerhalb von `*.css` und bleiben von dieser Verschärfung unberührt.

### Storage & Netz

| # | Stufe | ANTIPATTERN | Ersatz | Grund |
| :--- | :--- | :--- | :--- | :--- |
| A34 | HARD BAN in diesem Produkt | IndexedDB **für strukturierte Produktdaten** (Draft, Einstellungen, Keys, Adressen, Schema-Version) | `localStorage` | Asynchron → Boot-Restore bräuchte await und erzeugt FOUC; Transaktions-Overhead ohne Nutzen bei einem Brief. **Ausnahme (2026-11-06): Binär-Assets (Signaturbild, Schriftdatei als `Blob`) dürfen in IndexedDB liegen** — `localStorage` kann nur Strings, jeder andere Binärweg (OPFS, FSA) bleibt verboten. Festgelegt in [[ADR-BINARY-ASSETS]] |
| A35 | HARD BAN in diesem Produkt | OPFS als Produktspeicher | `localStorage` | Für den Nutzer unsichtbarer Speicher (nicht im Dateisystem auffindbar), asynchron, Worker-nah — kein Gewinn gegenüber localStorage bei dieser Datenmenge |
| A36 | HARD BAN in diesem Produkt | File System Access API als **Pflicht**-Speicher | `localStorage` | Erzwingt für jeden Autosave eine Nutzergeste/Permission; als freiwilliger Export-Weg zulässig (siehe `52-import-export.js`) |
| A37 | HARD BAN in diesem Produkt | Service Worker | relative lokale Pfade | Cache-Invalidierung ist eine dauerhafte Wartungslast (Longevity-Ziel: null Wartung); die App lädt ohnehin rein lokal, es gibt nichts zu cachen |
| A38 | HARD BAN | externe CDNs und fremde Script-/CSS-Assets | lokale Ressourcen | Offline / DSGVO. Optionale Fach-APIs sind keine CDNs. Allowlist: Geoapify Geocoding, Photon (optionale Tier-2-Dienste; Grunddaten laufen primär über das lokale 70,5 KB Brotli-Dictionary laut ADR-006). Ohne Key bleibt das optionale Cloud-Feature tot. Kein Host darf Script, Font oder Stylesheet liefern. |

### Abhängigkeiten & Build

| # | Stufe | ANTIPATTERN | Ersatz | Grund |
| :--- | :--- | :--- | :--- | :--- |
| A51 | HARD BAN | Frontend-Frameworks (React, Vue, Svelte, Angular, jQuery) und Build-/Bundler-Schritte (Vite, Webpack, Rollup, Parcel) als Produktbestandteil | Vanilla HTML + CSS + JS-ESM | Jedes Framework zieht eine Toolchain nach, die das Produkt an eine Ökosystem-Generation bindet. Longevity-Ziel ist null Wartung. Node-Werkzeuge in `tools/` bleiben zulässig (T5). |
| A53 | HARD BAN | Utility-Bibliotheken (Lodash, Underscore) und Produkt-Transpiler (TypeScript-Compile, Babel) im Auslieferungspfad | native Array-/Objekt-Methoden; JSDoc + `checkJs` für Typprüfung ohne Compile | ES2023+ deckt den Bedarf nativ. Ein Pflicht-Compile-Schritt macht die ausgelieferte Datei zum Artefakt statt zur Quelle. |
| A54 | HARD BAN | JS-Animationsbibliotheken (GSAP, Anime.js, Motion One) | CSS Transitions, `@keyframes`, `@starting-style`, `transition-behavior: allow-discrete`, View Transitions | Läuft auf dem Compositor statt im Main Thread, ohne Laufzeit-Abhängigkeit. |
| A64 | HARD BAN | Base64-Blobs, Base64-Inlining oder Data-Embedding in Quellcode/Modulen | getrennte, lesbare Rohdateien (z. B. `.json`, `.js`) | Zerstört Git-Diffs, macht Quellcode unlesbar, verletzt strikte Trennung von Code und Daten. |

### JavaScript statt Plattform

| # | Stufe | ANTIPATTERN | Ersatz | Grund |
| :--- | :--- | :--- | :--- | :--- |
| A52 | HARD BAN | `document.execCommand()` in jeder Form — auch `'insertText'`, `'undo'`, `'bold'` | Selection & Range API (`deleteFromDocument()`, `range.insertNode()`); Undo über den History-Stack des `DraftManager` | Deprecated, in Randfällen browserabhängig, und das native Undo kollidiert mit dem eigenen Snapshot-Stack. |
| A55 | HARD BAN | JS-Interzeptoren, die Formatierung auf Plaintext-Feldern abfangen (`beforeInputFormatTypes`, `beforeInputParagraphTypes`, Regex-Sanitizer in `input`-Listenern) | `contenteditable="plaintext-only"` + `enterkeyhint` | Die Engine erzwingt das auf C++-Ebene lückenlos; die JS-Nachbildung war lückenhaft und teuer. |
| A56 | HARD BAN | manuelle Pointer-Drag-Schleifen (`pointerdown`/`pointermove`/`setPointerCapture`) für Swipe-to-Dismiss und manuelle `z-index`-Stapelung bei Toasts | Popover API (`popover="manual"`) im nativen Top-Layer + deklarative CSS-Transitions | Top-Layer beendet den z-index-Wettlauf mit Modals; 60+ Zeilen Pointer-Logik entfallen. |
| A61 | HARD BAN | **Schreibender** `innerHTML`-Zugriff und `setHTMLUnsafe()` zum Parsen von HTML-Strings | `setHTML()`, oder `DOMParser` + `replaceChildren(...doc.body.childNodes)` | XSS-Pfad. **Lesender** `.innerHTML`-Zugriff zum Serialisieren eines Entwurfs ist ausdrücklich zulässig — nur das Zurückschreiben muss gefiltert laufen. |
| A65 | HARD BAN | Dynamische Codeausführung und HTML-Injektion: `eval()`, `new Function()`, String-Form von `setTimeout`/`setInterval`, `insertAdjacentHTML()`, `document.write()` | DOM-API (`createElement`, `textContent`, `setHTML()`), Timer mit Funktionsreferenz | Code aus Strings ist ein XSS- und CSP-Loch und lässt sich im Debugger nicht schrittweise verfolgen; `innerHTML` selbst regelt A61. Gilt für `website/**`. |
| A66 | HARD BAN | Fremd-Frameworks und Utility-Bibliotheken in `website/`: React, Vue, Svelte, Angular, Preact, Alpine, jQuery, lodash, underscore, Ramda, axios, Tailwind, Bootstrap, Bulma | native Plattform-API (DOM, `fetch`, ES-Module) | Eine App ohne Build-Kette braucht keine Abhängigkeiten: jede Bibliothek bringt Bundle-Größe, Update-Zwang und eine zweite Wahrheit. Typischer Modell-Reflex: „nimm dafür eine Bibliothek“. |
| A67 | HARD BAN | CommonJS- und Bundler-Artefakte im Browser-Code: `require(`, `module.exports`, `process.env`, `__dirname` | native ES-Module (`import`/`export`) | Der Browser lädt Module direkt; ein Bundler wäre eine zweite Baustelle. Typischer Modell-Reflex: „baue eine Build-Pipeline“. |
| A68 | HARD BAN | `alert()`, `confirm()`, `prompt()` als Bedienoberfläche | eigenes `<dialog>` (`.glass-dialog`) oder Popover + Toast | Blockiert den Main-Thread, ist nicht stylebar, liegt außerhalb des Top-Layers und ist auf Mobilteilen unzuverlässig. Typischer Modell-Reflex: „nimm `confirm()` für die Rückfrage“. |

### Agenten & Transporte

| # | Stufe | ANTIPATTERN | Ersatz | Grund |
| :--- | :--- | :--- | :--- | :--- |
| A69 | HARD BAN | WebMCP und jeder andere **browser-eingebaute** Agenten-Transport: `document.modelContext`, `registerTool()`, `window.dinBriefAgent`, `addons/webmcp-bridge.js` | genau **ein** Transport — der Live-Kanal (`website/js/live-bridge.js` + `tools/runtime.mjs live`) auf Basis von `website/js/werkzeuge.js` | Am 2026-12-07 ersatzlos entfernt (Nutzer: „das kann ausnahmslos weg"). Ein zweiter Weg in den Brief ist eine zweite Wahrheit, die niemand mehr pflegt. No-Fly-Liste: `tools/no-fly.mjs` (Gesetz G9). |

### Plattform & Browser

| # | Stufe | ANTIPATTERN | Ersatz | Grund |
| :--- | :--- | :--- | :--- | :--- |
| A70 | HARD BAN | Cross-Browser-Umbau und Fallbacks für andere Engines: Firefox-/Safari-Zweige, Polyfills, Vendor-Prefixe (`-webkit-`, `-moz-`), Browser-Weichen (`navigator.userAgent`), Browser-Matrix-Tooling (`browserslist`, `baseline-browser-mapping`), `@supports not` als Ersatz für fehlende Features | ausschließlich Chromium 158+; native Plattform-API ohne Abzweig. Fehlt eine API: Feature streichen, nicht nachbauen | Die genutzten CSS-Features (Anchor Positioning, `appearance: base-select`, Popover, `closedby`) sind in anderen Engines nicht verfügbar; ein Umbau würde das Produkt verwässern. Nutzerentscheidung 2026-12-14: „hier wird **nichts** umgebaut, das bleibt alles so". Mobile ist ebenfalls kein Ziel (eigene App/Plugin). |
| A71 | HARD BAN | ARIA-/Screenreader-Markup: `aria-*`-Attribute, `role=`-Rollen, visuell verborgene Screenreader-Texte jenseits der Eingabefeld-Verstecktechnik | native HTML-Struktur; Zustand in `data-*` (`data-pressed`, `data-selected`, `data-expanded`); `.sr-only` nur zum Verstecken nativer Eingabefelder | Nutzerentscheidung 2026-12-14: „habe ich nicht brauche ich nicht möchte ich nicht". ARIA hatte keinen Nutzen für den Nutzer und war als zweiter Zustandsträger doppelt zu pflegen. |

### UI-Zustand & Semantik

| # | Stufe | ANTIPATTERN | Ersatz | Grund |
| :--- | :--- | :--- | :--- | :--- |
| A57 | HARD BAN für neue Schalter | **binäre** Ein/Aus-Schalter als doppelte `<input type="radio" class="sr-only">` + zwei `<label>` + JS-Zustandssync | `<input type="checkbox" switch>`, Zustand per `:has(#schalter:checked)` (Attribut ist in keinem ausgelieferten Browser implementiert — bis dahin rendert der Browser eine native Checkbox; Größe nicht strecken, sonst wird der Haken zum dunklen Quadrat) | Halber DOM, kein JS. **Abgrenzung zu A60:** mehrwertige Schalter (3+ Zustände, z. B. Form A/B/C) bleiben Radio-Gruppen mit `:has()` — verboten ist nur der Radio-Nachbau eines Booleans. Bestand (`#btn-form-a`) ist bestandsgeschützt. **Abgrenzung Ansicht (2026-11-13):** ein Ansichtswechsel ist keine Einstellung, sondern die Wahl *welcher Inhalt* sichtbar ist (Brief | Einstellungen). Dafür ist eine Radiogruppe im Segment-Design richtig: der Zustand steckt im Namen (WCAG 2.5.3), die Gruppe ist ein Tab-Stopp mit Pfeiltasten, und CSS-only bleibt es ohnehin (`:has(#modus-einstellungen:checked)`). Verboten bleibt der Radio-Nachbau eines *Schalters*, also einer Einstellung mit An/Aus-Wirkung. |
| A58 | HARD BAN | Theme-Wahl als Radio-Segmented-Control mit je einem Button pro Modus | ein zyklischer Toggle (`Auto → Hell → Dunkel`) auf `:root[data-theme]`, dazu `light-dark()` und `color-scheme: light dark` | Zwei Radios können „Auto (System)" baulich nicht ausdrücken und verbrauchen zwei Klickziele. |
| A60 | HARD BAN | globalen UI-Zustand per JS-Klassen schalten (`classList.add('active')` auf Wrapper, um Sektionen ein-/auszublenden) | versteckter nativer Schalter + `:has()` im CSS; JS **nur** für Anti-FOUC-Restore beim Boot und zum Persistieren im `change`-Handler | Der Zustand lebt im DOM statt in einer JS-Variable, ist tastaturbedienbar und überlebt ohne Sync-Code. |
| A62 | HARD BAN | aktive Zustände von Bedienelementen über `classList.add('active')` ausdrücken | `data-pressed="true\|false"`, Styling per `button[data-pressed="true"]` | Eine Quelle für Styling und Zustand, kein zweiter Klassenzustand. |

### Theming & Papier

| # | Stufe | ANTIPATTERN | Ersatz | Grund |
| :--- | :--- | :--- | :--- | :--- |
| A59 | HARD BAN | theme-abhängige Variablen (`--text-primary`, `--bg-surface`) **auf dem DIN-A4-Blatt** verwenden | papier-eigene Token (`--paper-bg`, `--paper-text`) oder feste `oklch()`-Werte | Das Blatt ist WYSIWYG-Abbild des Druckprodukts: **Papier ist weiß, Tinte ist schwarz** — auch im Dark Mode. Das UI-Theme darf nur Sidebar und Viewport-Hintergrund färben (ergänzt A26). |

### Icons & Fonts

| # | Stufe | ANTIPATTERN | Ersatz | Grund |
| :--- | :--- | :--- | :--- | :--- |
| A39 | HARD BAN | Icon-CDNs | Inline-SVG | Offline / DSGVO |
| A40 | HARD BAN | Icon-Fonts | Inline-SVG | unnötige Last |
| A41 | HARD BAN | Google Fonts / Font-Dienste | Systemfonts + optionale lokale WOFF2 | Offline / DSGVO |

### JS/HTML-Altlasten (Amendment 2026-12-29, Issue #43 Bündel 1)

| # | Stufe | ANTIPATTERN | Ersatz | Grund |
| :--- | :--- | :--- | :--- | :--- |
| A72 | HARD BAN | JS-Altlasten in `website/**`: `var`; `==`/`!=` (Ausnahme `== null`); `substr()`; globales `escape()`/`unescape()`; globales `isNaN()`/`isFinite()`; `parseInt()` ohne Radix; `keyCode`/`which`/`keypress`; `unload`-Event; `throw "string"`; `new Array/Object/String/Number/Boolean`; `document.cookie`; `console.log/debug/info` außerhalb des Debug-Gates | `const`/`let`; `===`/`!==`; `slice()`; `encodeURIComponent()`; `Number.isNaN()`; `parseInt(wert, 10)`; `event.key`/`event.code`; `pagehide`; `throw new Error()`; `[]`/`{}`/Konvertierung ohne `new`; `localStorage`/IndexedDB; `debugLog()` | Deprecated oder fehleranfällige Alt-Mechanik; die Plattform kann alles davon nativ und sicherer. `console.warn/error` für echte Fehler und `beforeunload` bleiben erlaubt. Fremdcode `qrcodegen.js` ist für `var`/`==` einzeln ausgenommen. Sonden: W12–W19, W25–W28. |
| A73 | HARD BAN | HTML-Altlasten in `website/**`: Inline-`on*`-Handler; `javascript:`-URLs; Deprecated-Tags/-Attribute (`center`, `font`, `marquee`, `align`, `bgcolor`, …); `tabindex > 0`; `href="#"`; `target="_blank"` ohne `rel="noopener"` | `addEventListener`/Invoker Commands; `<button>`; semantisches HTML + CSS; DOM-Reihenfolge; echte Ziele; `rel="noopener"` | Verhalten gehört nicht ins Markup, Pseudo-Links und Präsentationselemente brechen Semantik, Fokusreihenfolge und Sicherheit. Sonden: W20–W24, W29. |

### CSS/Plattform-Altlasten und Verdrahtungs-Ratsche (Amendment 2026-12-29, Issue #43 Bündel 2/3)

| # | Stufe | ANTIPATTERN | Ersatz | Grund |
| :--- | :--- | :--- | :--- | :--- |
| A74 | HARD BAN / Ratsche | CSS-Altlasten in `website/**`: physische Eigenschaften und `text-align: left/right` (Bestand 50/2 eingefroren, nur sinkend); `word-wrap`/`grid-gap`; `transition: all`; `outline: none` ohne Ersatz (5 eingefroren); `100vh`; `font-size` in px; Layout-Animation (3 eingefroren); `will-change`-Budget 3; `!important`-Budget 98 | logische Eigenschaften, `start`/`end`; `overflow-wrap`/`gap`; Eigenschaften einzeln; `:focus-visible`; `100dvh`; rem/Token; `translate`/`scale`/`opacity`; Kaskade ordnen | Logische Eigenschaften und moderne Einheiten sind Baseline; eingefrorene Bestände dürfen nur sinken, Wachstum bricht das Gate. Sonden: W30–W39. |
| A75 | HARD BAN / Ratsche | Plattform/Sicherheit/i18n: `Math.random` außerhalb Testbrief; `.then`-Ketten (12 eingefroren); Scroll-/Resize-Listener (1); `innerText`; `localeCompare`/`Intl` ohne `'de-DE'` (10 mit `'de'` eingefroren); JSON-Deep-Clone; stille `catch` (5); `test.only`/`test.skip`; hartcodierte Secrets; `http://`-Ressourcen außer lokalem Live-Kanal | `crypto.randomUUID`; `await`; Observer/Scroll-Driven; `textContent`; `'de-DE'` explizit; `structuredClone`; Fehler loggen; Nutzereingabe statt Repo-Secret; https | Determinismus, Sicherheit und ehrliche Fehlerbehandlung; Ratschen frieren Bestand ein statt ihn auf einen Schlag rot zu machen. Sonden: W40–W49. |
| A76 | Ratsche / HARD BAN | Bequemlichkeits-Verdrahtung: Klick-Handler (Bestand 5 eingefroren, nur sinkend, Abbau in #67); eigene Escape-Logik (2 eingefroren); direktes `showModal`/`showPopover` nur mit benannten Ausnahmen (Tab-Lock, Import-Dialog, Core-Wrapper) | Invoker Commands/Custom Commands mit einem delegierten `command`-Listener; natives Light Dismiss; `commandfor`/`command` | HTML vor CSS vor JS: Verhalten, das die Plattform deklarativ kann, wird nicht per JS nachgebaut. Sonden: W50–W52. |

### Regel-Ratsche P1 (Amendment 2026-12-29, Issue #68)

| # | Stufe | ANTIPATTERN | Ersatz | Grund |
| :--- | :--- | :--- | :--- | :--- |
| A77 | HARD BAN / Ratsche | JS-Mechanik in `website/**`: `arguments`-Objekt (Property bleibt erlaubt); `with`-Statement (Temporal `.with()` bleibt erlaubt); Labels; `Proxy`/`Reflect` für State; `toLocale*` ohne `'de-DE'`; `void`-Fire-and-Forget als Zähler-Ratsche (Bestand 36 eingefroren, nur sinkend) | Rest-Parameter; explizite Referenzen; early return; Patch-API; `'de-DE'`/Temporal; `await` + `try/catch` | Alt-Mechanik und stille Fehlerpfade; floating Promises werden sichtbar gezählt statt unsichtbar vermehrt. Sonden: W53–W58. |
| A78 | Ratsche | CSS-Budgets in `website/**`: `z-index` über 100 (Bestand 3 eingefroren); Breiten-Breakpoints `@media min/max-width` (Bestand 2 eingefroren, #44 offen); Selektor-Tiefe über 4 Compounds | Popover Top-Layer, Skala ≤ 100; bestehender Breakpoint/Container-Query; flache Selektoren, Layer/Klassen | Overlay-Krieg, schleichendes Mobil-Layout und Kaskaden-Ketten wachsen sonst still. Sonden: W59, W60, `tools/laws.mjs` ratsche. |
| A79 | HARD BAN / Ratsche | Architektur-Guards: Addon schreibt Storage direkt oder definiert Kern-Geometrie-Tokens; EventBus-Topics außerhalb des Katalogs (`core.js` Events + dokumentiertes `dinbrief:testbrief.generated`) und Bus-Umgehung (Bestand 1); Addon ohne `activate`/`run`, `activate` ohne Abbruchweg, statischer Addon-Import im Kern, Addon-Assets in `index.html`; große Literal-Datenkataloge im Motor (> 39 String-Literale am Stück in `website/js`); tote Pfade in `repository.yaml`; Regel-Ausnahmen ohne Begründung/Ablaufdatum; neue Regeln ab W53 ohne Fixture-Paar; Byte-Budgets (JS 742310, CSS 173349, HTML 43947) und DOM-Budget (517 Elemente) eingefroren; Multi-Tab-Guard (Web Locks + BroadcastChannel + `storage`-Sync) darf nicht still fallen | Kern-Persistenz-API; Tokens nur lesen; `bus.publish(Events.*)`; Registry + lazy `import()`; JSON-Datenkatalog mit `_meta`; Pfade/Ausnahmen/Fixtures pflegen; Wachstum nur begründet mit Budget-Anhebung im selben PR | Löschbarkeit, eine Wahrheit je Topic/Pfad/Ausnahme und ehrliche Budgets statt stiller Regression. Sonden: W61–W63, `tools/laws.mjs` ratsche. |

------


### P0-Ratsche Architekturgrenzen (Amendment 2026-12-29, Issue #68 P0)

| # | Stufe | ANTIPATTERN | Ersatz | Grund |
| A80 | HARD BAN / Ratsche | `filter: invert()` jeder Stärke; Div/Span-als-Button; globale window-Zustände (Bestand 3 eingefroren, nur sinkend); direkte `letterState`-Mutation außerhalb `state.js`; `localStorage` außerhalb Persistenz-Schicht mit benannten Ausnahmen; Kern-Import aus `addons/` außerhalb Registry; Addon-zu-Addon-Import; nicht-modales `dialog.show()` (W52) | Nacht-Tokens; natives `button` mit `commandfor`; Modulzustand; Zustands-Naht `applyValue`; `load/save/remove`; ADDON_REGISTRY; gemeinsame Logik im Kern; `command="show-modal"` | Ausgebaute Mechanismen dürfen nicht zurückkommen; Addons bleiben löschbar, Zustand hat einen Eigentümer. Sonden: W52, W64–W70. IDs W64–W70/A80 sind nach PR #81 (W53–W63, A77–A79) reserviert. |

## PART III — SINGLE SOURCE, KEINE 15 KOPIEN

Der Catalog existiert **einmal**. Andere Dokumente verlinken ihn.

Zulässig: Verweis, generierter Suchindex, Agent-Kontext mit Link/ID.
Unzulässig: den Volltext in Constitution, README, GEMINI, Review-Checklisten und Datenbank-„Gesetzesduplikaten“ zu spiegeln.

> [!warning] Vollzug 2026-10-02
> `ADR-ANTIPATTERN.md` war genau so ein Duplikat: eine zweite, parallel gepflegte Verbotsliste
> mit eigener Nummerierung (`Abschnitt 0–18`). Sie wurde **aufgelöst** — ihre Verbote stehen
> jetzt als `A51`–`A62`, `H11` hier, ihre Begründungen in den thematischen ADRs.
> Code und Doku referenzieren Gesetze **nur noch über die A-/H-/S-/T-ID**, nie über eine
> Abschnittsnummer. Siehe [[DECISION-LOG]], Eintrag 2026-10-02.

------

## PART IV — AMENDMENT PROTOCOL

1. ADR, die dieses Dokument explizit referenziert.
2. Technische Begründung, keine bloße Meinung.
3. Freigabe durch die aktiven Projektverantwortlichen.
4. Nach Freigabe dieser Catalog und die direkten Verweise aktualisieren — nicht fünfzehn Kopien.
5. Entwicklungs-Index bei Bedarf neu aufbauen.

Keine Änderung gilt, bevor 1–4 erledigt sind.

------

## PART V — ENFORCEMENT

Code und Vorschläge, die ein HARD BAN einführen, werden zurückgewiesen.
PREFERRED darf nur zugunsten einer nach Longevity geprüften neueren nativen API weichen.
FALLBACK darf die höhere Kettenstufe nicht ohne konkreten Grund unterlaufen.
Agenten lesen dieses Dokument; sie kopieren es nicht in jedes Prompt.

**Dieses Dokument gilt ab sofort und ersetzt frühere MUST-USE-Listen mit festen Custom-Element-Katalogen und das Redundant-Embedding-Mandat E1–E15.**
