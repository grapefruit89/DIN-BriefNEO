---
id: adr-html
title: "ADR-HTML: HTML Architecture, Constraints & Single Source of Truth (SSOT)"
type: adr
status: active
created: '2026-06-26'
updated: '2026-12-14'
tags:
  - din-briefneo
  - norm
summary: "Dokumentation und Spezifikation für ADR-HTML: HTML Architecture, Constraints & Single Source of Truth (SSOT)."
anchors: [single-source-of-truth, fail-closed]
doc_links:
code_links:
depends_on:
sections:
  - 1-context-problemstellung
  - 2-grundlegende-architektur-entscheidungen
  - 3-single-source-of-truth-html-komponenten-dom-registry
  - 4-antipattern-deprecation-registry-verbotene-html-praktiken
  - 4-1-komponenten-regel-brief-feld-vs-ui
  - 5-konsequenzen-entwickler-direktiven
  - 6-related-documents
---
# ADR-HTML: HTML Architecture, Constraints & Single Source of Truth (SSOT)

## 1. Context & Problemstellung

**Strikte HTML5-Semantik und nativer Top-Layer vs. überladene Div-Suppen und JavaScript-Dialoge.**

Klassische Web-Editoren und Office-Nachbildungen leiden häufig unter unübersichtlichen, tief verschachtelten `<div>`-Strukturen, fragilen JavaScript-Dialog-Bibliotheken und asynchron montierten DOM-Knoten. Solche Ansätze führen zu unvorhersehbarem Tastaturfokus, Barrierefreiheitslücken und `z-index`-Konflikten.

In DIN-Brief Neo ist die HTML-Architektur als **minimalistischer, semantischer Dokumenten- und Komponentenbaum** aufgebaut. Durch den konsequenten Einsatz moderner Web-Platform-Standards (Chrome 158+ / Baseline 2024–2026) übernimmt die HTML-Ebene deklarativ Aufgaben, die früher hunderte Zeilen JavaScript erforderten:
- Vollständige Trennung von DIN-Geometriebereichen über semantische Custom Elements (`<din-*>`).
- Native Top-Layer-Platzierung für Popovers, Kontext-Toolbars und Toasts ohne `z-index`.
- Deklarative Modal-Steuerung über native Command Invoker (`commandfor`, `command`).
- Hardwarebeschleunigter Schutz vor Rich-Text- und Zeilenumbruch-Einschleusung via `contenteditable="plaintext-only"` und `enterkeyhint="done"`.
- Semantische Binärschalter über den W3C-Standard `<input type="checkbox" switch>`.

---

## 2. Grundlegende Architektur-Entscheidungen

1. **Semantische Element-Haken als erstklassige DOM-Bürger.**
   Das Briefblatt nutzt **zwölf** registrierte `<din-*>`-Elemente
   (`<din-blatt>`, `<din-briefkopf>`, `<din-anschriftfeld>`, `<din-infoblock>`,
   `<din-kern>`, `<din-text>`, `<din-anlagenvermerk>`, `<din-geschaeftsangaben>`,
   `<din-seitennummerierung>`, `<din-falzmarke-1>`, `<din-falzmarke-2>`,
   `<din-lochmarke>`) und daneben **native Eingaben mit `data-atom`** für die
   einzelnen Felder. Maßgeblich ist [[IMR-Registry]]: Ist die Eingabe eines
   Atoms nativ, trägt das Feld die Atom-ID und `data-atom`; nur nicht-native
   Atome bleiben `<din-*>`-Elemente.

   **Präzisierung (2026-11-13):** Das sind **keine** registrierten Custom
   Elements. `customElements.define` wird im ganzen Projekt nicht aufgerufen;
   `document.querySelector('din-text').matches(':defined')` ist `false`. Ein
   Name mit Bindestrich ist ein *potenzielles* Custom Element und als solches
   gültiges HTML — unregistriert bleibt das Element ohne Lifecycle, ohne
   Shadow DOM und ohne `:defined`. Das ist Absicht: die Namen sind semantische
   Haken für DOM-Lesbarkeit und `@scope`, keine Komponenten.
2. **Strict WYSIWYG & In-Place Editing.**
   Eingaben finden *ausschließlich* direkt auf dem virtuellen Papierbogen statt.
   Eine Ausnahme ist der Postvermerk: `#seitenleiste-postvermerk-select` ist der
   **einzige Schreiber** des Feldes `#vermerke` (siehe §3.2). Alles andere wird
   nicht in der Seitenleiste gespiegelt; die Sidebar trägt globale
   Konfigurationen (Theming, DIN-Layout-Form, Schriftart, Addons, Schalter).
3. **Eingabeschutz über native Feldtypen.**
   Alle einzeiligen Metadaten- und Anschriftfelder sind echte `<input>`-Elemente
   (`type="text"`, `tel`, `email`) mit `data-atom`. `contenteditable="true"` auf
   Einzeilern bleibt verboten (Catalog A55); ein `<input>` braucht diesen Schutz
   nicht, weil die Browser-Engine Formatierung und Zeilenumbrüche gar nicht erst
   zulässt. `enterkeyhint`, `maxlength`, `autocapitalize` und `spellcheck` sind
   je Feld gesetzt. JS-Keydown- und BeforeInput-Interzeptoren entfallen.
4. **Strikt reglementierte Rich-Text-Zone.**
   Genau **ein** Element ist `contenteditable="true"`: der Brieftext
   (`<din-text id="text">`). Betreff und Anlagen sind `<textarea>`-Elemente
   (`#betreff`, `#anlagen-angabe`), also native Mehrzeiler ohne Rich-Text.
5. **Contenteditable Integrity Isolation (Catalog A47).**
   Interaktive oder strukturelle Elemente (z. B. `#unterschriftsbild-container`
   mit `<img id="unterschriftsbild-vorschau">`) stehen als Geschwister
   außerhalb von `contenteditable`, damit Texteingabe den inneren DOM-Baum
   nicht zerstören kann.
6. **Top-Layer-Mandat für Overlays (Popover API & `<dialog>`).**
   Schwebende Elemente nutzen `popover="auto"` — Vorschlagslisten,
   `#agenten-info` und der Hinweis `#hinweis-v4`. Modale Dialoge nutzen
   `<dialog>` (`#reset-dialog`, `#import-dialog`, `#tab-sperre`,
   `#din-info-dialog`), wo sinnvoll mit `<form method="dialog">` und
   `closedby="any"`.
7. **Deklarative Invoker / Command API.**
   `#btn-din-info` und `#btn-reset` öffnen ihre Dialoge ohne JavaScript:
   `commandfor="din-info-dialog|reset-dialog" command="show-modal"`.
8. **Semantische Schalter als native Checkboxen.**
   Die Schalter sind `<input type="checkbox" class="sr-only">` plus
   `<label for="…">` mit Latch-Optik. Kein `switch`-Attribut, keine
   Radio-Container, keine nachgebaute Toggle-Logik: der Zustand liegt im
   Formular-Element, die Darstellung im CSS (`:checked + label`).
9. **CSS Custom Properties als Single Source of Truth für DIN-Geometrie.**
   Die millimetergenauen Normkoordinaten für Form A und Form B stehen als
   dimensionslose Tokens in `website/css/base.css` (`--geometrie-*`). Das
   `<din-blatt>` trägt keine Geometrie-Attribute; `sheet-common.css` und
   `sheet-multipage.css` formen die Tokens per `--mm-y(var(--…))` innerhalb
   von `@scope (din-blatt)`.

---

## 3. Single Source of Truth: HTML-Komponenten- & DOM-Registry

Die gesamte Benutzeroberfläche liegt in **einer** HTML-Datei:
`website/index.html`. Kennzahlen werden gemessen, nicht gepflegt:

```bash
wc -l website/index.html                    # Zeilen
grep -o '<din-[a-z0-9-]*' website/index.html | sort -u   # registrierte Elemente
grep -c 'data-atom' website/index.html      # native Atom-Träger
```

Stand 2026-12-14: **622 Zeilen**, **12** `<din-*>`-Elemente, **27** native
Atom-Träger, **1** `contenteditable`, **4** Dialoge, **6** Popover. Die Zahlen
stehen hier nur als datierter Messwert — Line-Number-Verweise sind 2026-12-14
entfernt worden, weil sie die Hauptursache der Drift waren.

### 3.1 Dokumentkopf

* **Sicherheit:** `Content-Security-Policy` als Meta (u. a. `default-src 'self'`,
  `script-src 'self'`, `style-src 'self'`, `connect-src` nur Geoapify und
  `127.0.0.1:*`, `object-src 'none'`), `referrer` auf
  `strict-origin-when-cross-origin`.
* **Metadaten:** `theme-color` für hell und dunkel, `description`, `canonical`,
  Open-Graph- und Twitter-Karten, `llms.txt` als `alternate`. Titel und
  Markenbegriffe im `<h1>` tragen `translate="no"`, damit Übersetzer
  „DIN-BriefNEO" und „DIN 5008" nicht zerlegen.
* **Favicon:** als `data:`-URI eingebettetes SVG — keine zusätzliche Anfrage.
* **Schriften:** `rel="preload"` für `fonts/inter-variable.woff2`.
* **Stylesheets (Reihenfolge = Kaskade):** `base.css`, `sidebar.css`,
  `sheet-common.css`, `sheet-multipage.css`, jeweils mit `?v=…`-Cache-Buster.
  Es gibt **keinen** `@layer`-Vorabblock; geschichtet wird über die
  Ladereihenfolge, `sheet-multipage.css` nutzt zusätzlich `@layer screen`.
  Druckregeln liegen in den `sheet-*.css` (`@media print`), nicht in einer
  eigenen `print.css`.
* **Skripte:** `boot.js` klassisch im `<head>` (setzt Theme/Layout/Marken vor
  dem ersten Frame), danach `boot-state.js` und `main.js` als ES-Module.

### 3.2 App-Shell & Seitenleiste (`<aside id="seitenleiste">`)

Ein `<aside id="seitenleiste">`, gegliedert in
`<seitenleiste-*>`-Kompositionshaken (bewusst kein `din-`-Präfix, siehe
[[IMR-Registry]] „Namespace"):

* **`<seitenleiste-kopf>`:** GitHub-Link, Fokus-Modus
  (`#toggle-fokus-modus` + Label), Theme-Umschalter `#btn-theme-toggle`
  (Auto → Hell → Dunkel), Info-Dialog `#btn-din-info` per Invoker Command.
* **`<fieldset class="seitenleiste-modus">`:** Radiogruppe
  `name="ansicht-modus"` (`#modus-brief`, `#modus-einstellungen`) als
  Segmented Control.
* **`<seitenleiste-schnellstart>`:** `#btn-testbrief`, `#btn-print`,
  `#btn-export-dinletter`, `#btn-import-dinletter` (mit verstecktem
  `#dinletter-uploader`), `#btn-copy-dinletter`, `#btn-export-md`.
* **`<section id="zone-dokument">`:** Postvermerk
  (`#seitenleiste-postvermerk-select`, nativer `<select>` mit
  `appearance: base-select`), Textformatierung (`#btn-bold`, `#btn-italic`,
  `#btn-quote`), Brief-Optionen (`#toggle-falzmarken`,
  `#toggle-fuss`, Addon-Schalter), DIN-Layout als Radiogruppe
  `name="layout-form"` (`#btn-form-a`, `#btn-form-b`, `#btn-rand-u-30`),
  Unterschrift (`#btn-unterschrift-aktion`, `#unterschriftsbild-datei`).
* **`<section id="zone-setup">`:** Typografie (`#select-schriftart`,
  `#btn-schrift-aktion`, `#font-uploader`), Adressen
  (`#input-geoapify-key`), Addons (`#plugin-*`, `#toggle-debug`),
  Agent-Kanal (`#toggle-agent-kanal`).
* **`<seitenleiste-fuss id="zone-aktionen">`:** `#btn-reset` mit
  `commandfor="reset-dialog"`.

### 3.3 Der DIN-A4-Bogen (`<din-blatt>`)

`<din-blatt class="blatt-theme seite-1">`
enthält:

| Element | Aufgabe |
|---|---|
| `din-falzmarke-1/2`, `din-lochmarke` | System-Atome mit `data-w` (Randbreite) |
| `din-briefkopf` (hidden) | Briefkopf-Zone; Sichtbarkeit steuert das Layout |
| `din-anschriftfeld#anschriftfeld` | Rücksendezeile, Postvermerk, Empfänger (native Inputs) |
| `din-infoblock#infoblock` | Absenderzeilen, Telefon, E-Mail, Datum (native Inputs); `#datum-nativ` ist der unsichtbare `type="date"`-Picker |
| `din-kern#kern` | `#betreff` (textarea), `#anrede`, `din-text#text`, `#grussformel`, `#unterschrift`, Anlagen |
| `din-anlagenvermerk` | Label + `#anlagen-angabe` (textarea) |
| `din-geschaeftsangaben` | zwölf Fußzeilen-Inputs (Firma, Sitz, Gericht, HRB, Organe, Steuer, Bank) und `din-seitennummerierung` |
| `#unterschriftsbild-container` | Bild-Signatur außerhalb von `contenteditable` |

**Atom-Träger:** Atome mit nativem Eingabefeld (27 Stück) sitzen auf
`<input>`/`<textarea>` mit `id` und `data-atom`; nur nicht-native Atome bleiben
`<din-*>`-Elemente. `data-feldtyp` markiert abweichendes Verhalten
(`betreff`, `mehrzeilig`, `rich mehrzeilig`, `systemwert`).

**Feld-Attribute:** Alle Eingaben tragen `autocomplete="off"`. Native
Adress-Autofill ist damit aus — bewusste Datenschutz-Voreinstellung: Adressen
bleiben im Entwurf, nicht im Browser-Adressbuch. Wer Autofill will, ersetzt die
Werte durch die Tokens (`name`, `street-address`, `postal-code`,
`address-level2`, `tel`, `email`); dann füllt der Browser den Absenderblock.
`enterkeyhint` ist auf allen einzeiligen Feldern gesetzt (`next`, im Infoblock
zuletzt `done`, Datum `done`).

#### DIN-Geometrie-Tokens (`website/css/base.css`)

* `--blatt-breite: 210`, `--blatt-hoehe: 297` (dimensionslos, Umrechnung über `--mm`),
  `--blatt-breite-px: 900` (G1).
* `--geometrie-lochmarke-y-mm: 148.5`.
* **Form B (Default):** `--geometrie-briefkopf-y-b-mm: 45`,
  `--geometrie-anschriftfeld-y-b-mm: 45.8`, `--geometrie-infoblock-y-b-mm: 51`,
  `--geometrie-kern-y-b-mm: 109`, `--geometrie-falzmarke-1-y-b-mm: 105`,
  `--geometrie-falzmarke-2-y-b-mm: 210`.
* **Form A:** `--geometrie-briefkopf-y-a-mm: 27`,
  `--geometrie-anschriftfeld-y-a-mm: 28.9`, `--geometrie-infoblock-y-a-mm: 34`,
  `--geometrie-kern-y-a-mm: 91`, `--geometrie-falzmarke-1-y-a-mm: 87`,
  `--geometrie-falzmarke-2-y-a-mm: 192`.

### 3.4 Top-Layer: Dialoge, Popover, Vorschlagslisten

| Element | Typ | Aufgabe |
|---|---|---|
| `#reset-dialog` | `<dialog>` | Zurücksetzen, `commandfor` vom Fuß-Button |
| `#import-dialog` | `<dialog>` | Import-Rückfrage |
| `#tab-sperre` | `<dialog>` | Zweiter Tab (Web Locks), `showModal()` |
| `#din-info-dialog` | `<dialog>` | DIN-5008-Leitfaden, `closedby="any"` |
| `#plz-suggestions-popover` | `<ul popover="auto">` | Orts-/PLZ-Vorschläge für drei Felder |
| `#strasse-vorschlaege`, `#anrede-vorschlaege`, `#gruss-vorschlaege` | `<ul popover="auto">` | gemeinsame Listen aus `suggestion-list.js` |
| `#agenten-info` | `popover="auto"` | Agenten-Hinweis |
| `#hinweis-v4` | `popover="auto"` | Toast/Status |

Die vier Vorschlagslisten tragen ihren Zustand in `data-*`-Attributen:
`data-expanded` am Feld zeigt offen/geschlossen, `data-selected` an der Zeile
markiert die Auswahl. Bedienung, Tastatur und Zeichnen setzen `verbindeListe()`
und `verbindeFeld()` in `website/js/suggestion-list.js`; alle vier Listen nutzen
dieselben Helfer. Kein ARIA.

### 3.5 Boot & Rehydration

* `boot.js` (head, klassisch) setzt `data-theme`, Layoutform und Marken auf
  `<html>`, bevor der erste Frame gezeichnet wird.
* `boot-state.js` (Modul, nach dem Body) seedet die gespeicherten
  Bedienzustände (Form, Postvermerk, Schalter) über denselben Schreibpfad wie
  der Restore.
* `main.js` verdrahtet Manager, Listener und Addons.

---

## 4. Antipattern- & Deprecation-Registry (Verbotene HTML-Praktiken)

Folgende HTML-Strukturen und Alt-Muster sind im gesamten Repository **strikt verboten (HARD BAN)**:

| HTML-Konstrukt / Antipattern | Frühere Verwendung | Status | Verboten durch | Moderner Ersatz (Web Platform 2026) |
| :--- | :--- | :---: | :--- | :--- |
| **Generische Div-Suppe** | Reine `<div>`-Verschachtelungen für Briefelemente | 🚫 **HARD BAN** | Longevity Guidelines, ADR-HTML | Registrierte `<din-*>`-Zonen und -System-Atome; Eingabe-Atome als natives `<input>`/`<textarea>` mit `data-atom`. |
| **Mirror-Editing in Sidebar** | Doppelte Textfelder in Sidebar und Blatt | 🚫 **HARD BAN** | ADR-HTML Abs. 2, WYSIWYG | Reines In-Place WYSIWYG Editing direkt auf dem `<din-blatt>`-Blatt. |
| **`contenteditable="true"` auf Einzeilern** | Standard-Editable für Anschrift, Betreff, Datum | 🚫 **HARD BAN** | Catalog A55, Probe P4 | Natives `<input>`/`<textarea>` mit `data-atom` (Browser blockt Formatierung und Umbrüche strukturell). `contenteditable="plaintext-only"` nur für nicht-native Ausgabe-Atome. |
| **`<img>` innerhalb von `contenteditable`** | Unterschriften-Grafik im Fließtext | 🚫 **HARD BAN** | Immutable Law Catalog A47 | Kapselung in separatem `#unterschriftsbild-container` als Geschwister-Element außerhalb von ContentEditable. |
| **Eigene `<div>`-Modals mit `z-index`** | Manuell geschichtete Overlays und Dialoge | 🚫 **HARD BAN** | Catalog A56, Probe P5 | Native HTML Popover API (`popover`) und `<dialog>` im Browser-Top-Layer. |
| **JS-Event-Listener für Dialog-Öffnung** | `btn.addEventListener('click', () => dialog.showModal())` | 🚫 **HARD BAN** | Modern DOM Standards 2026 | Deklarative HTML Command Invokers (`commandfor="reset-dialog" command="show-modal"`). |
| **Radio-Controls für Binärschalter** | Segmented Control ("An" / "Aus") für Schalter in der Seitenleiste | ⚠️ **DEPRECATED** | Catalog A57, Prio 5 | `<input type="checkbox" class="sr-only">` + `<label for="…">` mit `:checked`-Darstellung (z. B. `#toggle-falzmarken`). |
| **`scroll`-relevante Attribute / Tags** | Scroll-Container, `overflow-scroll`-Klassen | 🚫 **HARD BAN** | Zero-Scroll-Mandat, CI-Gate | Physisches A4-Papier scrollt niemals. Der Begriff `scroll` ist in `website/*.html` komplett verboten. |

---

## 4.1 Komponenten-Regel: Brief-Feld vs. UI

Ein Element auf dem DIN-A4-Blatt, das ein DIN-5008-Feld instanziiert, trägt die
Atom-ID aus dem Inventar. Zwei Träger sind zulässig ([[IMR-Registry]], IMR-8):

1. **Natives Feld** — wenn das Inventar `"eingabe": "input"` oder `"textarea"`
   führt, sitzt die Atom-ID auf genau diesem Element und es trägt `data-atom`.
   Das ist heute der Regelfall (27 Felder).
2. **`<din-*>`-Element** — für Atome ohne native Eingabe, für Zonen
   (`<din-anschriftfeld>`, `<din-infoblock>`, `<din-kern>`) und System-Atome
   (`<din-falzmarke-1>`, `<din-lochmarke>`).

UI-Elemente (Seitenleiste, Buttons, Dialoge, Wrapper) sind `<div>`, `<button>`,
`<aside>`, `<dialog>` mit semantischen Klassen und tragen keinen `din-`-Präfix.

| Fall | Beispiel | Zulässig |
| :--- | :--- | :---: |
| Brief-Feld (Atom, nativ) | `<input id="empfaenger-name" data-atom>` | ✅ |
| Brief-Feld (Atom, nicht nativ) | `<din-text id="text">` | ✅ |
| Container auf dem Blatt (Zone) | `<din-anschriftfeld id="anschriftfeld">…</din-anschriftfeld>` | ✅ |
| UI-Steuerung | `<button id="btn-print" class="btn primary">Drucken</button>` | ✅ |
| Wrapper ohne DIN-Bezug | `<div class="unterschrift-zeile">…</div>` | ✅ |
| DIN-Feld als fremdes Element | `<div id="fuss-spalte-1" class="fuss-spalte">` | 🚫 |

Der letzte Fall ist der Grund für diese Regel: Die Fußzone trug bis 2026-11-06
drei freie `<div contenteditable>` statt der Atome aus [[IMR-Registry]] — der
Inhalt war damit nicht an die Norm gebunden und die Spaltenzuordnung stand
nirgends.

**Durchsetzung (maschinell):** `tools/laws.mjs` prüft, dass jedes Inventar-Atom
mit ID ein Element dieses Namens in beiden HTML-Dateien hat (IMR-3), dass
Export-Atome ein Eingabeelement tragen (IMR-4) und dass die ID auf dem
Atom-Tag **oder** dem im Inventar genannten nativen Feld sitzt (IMR-8).

---

## 5. Konsequenzen & Entwickler-Direktiven

1. **Zero Div Soup:** Neue Komponenten müssen semantisch benannt und als eigenständige HTML-Tags realisiert werden.
2. **Top-Layer First:** Jedes Menü, Dropdown und jeder Dialog muss native Popovers oder das `<dialog>`-Element nutzen.
3. **Eingabeschutz:** Jedes neue Datenfeld auf dem Briefbogen ist zuerst ein natives `<input>`/`<textarea>` mit `data-atom` (Einzeiler ohne Rich-Text). `contenteditable="plaintext-only"` ist der Rückfall für Atome, die kein natives Feld tragen können.
4. **Single Source of Truth:** Jedes neue Attribut, Custom Element oder Steuerelement in `website/index.html` muss zwingend in diesem Dokument (`ADR-HTML.md`) nachgeführt werden.

---

## 6. Related Documents

- [[ADR-CSS]]
- [[ADR-JS]]
- [[ADR-ANTIPATTERN]]
- [[longevity-guidelines]]

---

### Feature Checks

```javascript feature-check
// f("Feature Name", Bedingung, "Chrome XXX", "Status")
f("HTML Popover API", typeof HTMLElement !== "undefined" && "popover" in HTMLElement.prototype, "Chrome 114", "Produktiv"),
f("HTML Dialog Element", typeof HTMLDialogElement !== "undefined", "Chrome 37", "Produktiv"),
f("HTML contenteditable plaintext-only", typeof document !== "undefined" && "plaintextOnly" in document.createElement("div"), "Chrome 131", "Produktiv"),
f("HTML Checkbox Switch", typeof document !== "undefined" && "switch" in document.createElement("input"), "Chrome 135", "Verfuegbar (nicht eingesetzt)"),
f("HTML Command Invoker API", typeof HTMLButtonElement !== "undefined" && "commandForElement" in HTMLButtonElement.prototype, "Chrome 135", "Produktiv"),
f("HTML enterkeyhint Attribut", typeof document !== "undefined" && "enterKeyHint" in document.createElement("input"), "Chrome 77", "Produktiv")
```

## Angleichung 2026-12-29 (Refs #65)

Sidebar ist flach gebaut, Ghost-Text darf nicht in Druck/PDF lecken, und G11 gilt: kein ARIA/Screenreader-Markup, Zustand über `data-*`. Komponentenbestand steht in STRUCTURE.
Status-Wahrheit: `docs/meta/ADR-REGISTER.md`.
