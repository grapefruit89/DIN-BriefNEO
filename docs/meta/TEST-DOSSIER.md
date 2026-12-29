---
id: "test-dossier"
title: "Test-Dossier: was die 551 Fälle abdecken"
status: "active"
type: "reference"
created: "2026-11-15"
updated: "2026-11-15"
tags:
- din-briefneo
- meta
- tests
- dossier
doc_links:
- '[[AGENTS]]'
- '[[AUFGABEN-WEGWEISER]]'
code_links:
- 'test/all.js'
depends_on: []
supersedes: []
---

# Test-Dossier

**Erzeugt von `tools/content.mjs tests` — nicht von Hand bearbeiten.**
`node tools/content.mjs tests --check` bricht ab, wenn dieses Verzeichnis nicht
mehr zu `test/all.js` passt.

**Zahl:** 551 Fälle in 141 Gruppen.
Gezählt per Textsuche über `describe(`/`it(` am Zeilenanfang — auskommentierte
und dynamisch erzeugte Fälle zählen **nicht** mit. Die Einzelfälle stehen im
Lauf (`node tools/runtime.mjs test`); hier steht, **wo** sie liegen und **wie
dick** ein Bereich abgedeckt ist.

| Gruppe | Fälle |
|---|---:|
| PLZ-Autocomplete UI-Cases (Teil 6: Case A, B, C & Doppel-Fill) | 47 |
| Testbrief: Thema, Besetzung und Szenario | 19 |
| Import/Export: DIN-Brief-JSON-Payload (pure Funktionen) | 16 |
| Figurenkatalog & DIN-5008-Anschrift (Schema v2.1 Tuples) | 13 |
| State: reine Funktionen & Wire-Roundtrip (D1 Stufe 1) | 12 |
| Sanitizer: Mutation-XSS-Muster (B108) | 11 |
| Adressblock einfuegen: Parser und Empfaengerfelder (2026-12-14) | 10 |
| PLZ-Vorschlaege: Ausklappen ab 8, Ortsfarben (2026-11-13) | 10 |
| 51-storage: Primitive KISS Funktionen & STORAGE_KEYS | 9 |
| Anrede-Varianten (Auswahl am Feld, 2026-11-22) | 9 |
| formatTelefonnummer (DIN 5008 11.3.2) | 9 |
| SalutationEngine: Anrede-Ableitung (pure Funktion & KISS) | 9 |
| Geo-Cache: Ringspeicher im localStorage (2026-11-22) | 8 |
| PLZ-Daten-Integration (Teil 1: echte Datensätze) | 8 |
| Adressbuch, Absender-Profile, Brief-Verlauf (#50/#28) | 7 |
| Design-Bündel #35–#38: Farbe, Sidebar-Ordnung, flache Hierarchie, Ghost | 7 |
| Addon-Lebenszyklus (activate/dispose) | 6 |
| Anschriftfeld — DIN-Zone reserviert | 6 |
| applyMicroTypography & formatElementMicroTypography (DIN 5008 § 7.2 & § 8.2 — Plan 10) | 6 |
| FontFeature: Minimalistischer 2-Zustände Font-Button & Kaskade | 6 |
| Straßen-Nähe: woher der Bias kommt (2026-11-22) | 6 |
| Textformatierung — Toolbar | 6 |
| window.dinApi: Brief-Schnittstelle für Agenten (2026-11-22) | 6 |
| Anschriftfelder als <input>: Speichern, Reset, Grenzen | 5 |
| Betreff — unter Falzmarke 1 (DIN 20.9.2) | 5 |
| Caret in nativen Feldern (Befund B12) | 5 |
| Geschäftsangaben (Addon, § 35a GmbHG) | 5 |
| GiroCode-Addon (EPC069-12, offline) | 5 |
| ortsVorschlaege: eine Wahrheit fuer Feld und Debug (2026-11-22) | 5 |
| parseDinLetterPayload — Schema-Reihenfolge | 5 |
| SettingsManager: Drill-Down Modus-Umschaltung (Seitenleiste) | 5 |
| Sidebar-Bereinigung 2026-12-14: Brief, Einstellungen, Kopf, Popover | 5 |
| SignatureFeature: 2-Zustände Button & Handle-Bereinigung | 5 |
| AddressDomain: Reine PLZ- und Adressauflösung (Phase 3) | 4 |
| Amtliche Gemeinden je PLZ (OpenPLZ, 2026-12-10) | 4 |
| Anlagen-Migration | 4 |
| Bezugszeichen (Addon, vorbereitet und inaktiv, #49) | 4 |
| Brieffenster-Addon (DIN 5008, Form A/B) | 4 |
| D1 Stufe 3: Zustand und DOM driften nicht auseinander | 4 |
| D1 Stufe 4: Undo/Redo als Patch-Stack | 4 |
| D1 Stufe 6: Import ohne Reload | 4 |
| D2: ein Wert-Schreiber, eine Allowlist (ersetzt B69-Selektor-Ratsche) | 4 |
| Datumsfeld (date-picker.js: nativer Dialog, 2026-12-07) | 4 |
| DraftManager: EventBus Save-Integration (Phase 4) | 4 |
| Druck — Unterrand und Fußzeile | 4 |
| EventBus: Entkoppelte Pub/Sub-Kommunikation (Zero-Dependency) | 4 |
| formatDatum (DIN 5008 § 11.4) | 4 |
| Markdown-Export (B80, 2026-12-07) | 4 |
| Popover: geschlossene Overlays blockieren keine Klickfläche | 4 |
| Ratsche P38: contenteditable auf offenen Feldern | 4 |
| sanitizeRichText — Kursiv | 4 |
| Toast-System: EventBus-Anbindung (Phase 2) | 4 |
| toggleInlineFormat — Bold | 4 |
| toggleInlineFormat — Italic | 4 |
| Vorschlagslisten: Hoehe bis 20 mm vor den Blatt-Unterrand (2026-11-22) | 4 |
| Agenten-Kanal ohne Debug-Port (live-bridge.js, 2026-12-02) | 3 |
| Datum überlebt den Reload (F5, Batch 05) | 3 |
| DraftManager: Anlagen-Restore (M2 Datenverlust-Fix) | 3 |
| DraftManager: Sanitizing (XSS-Schutz, echte Route localStorage → loadDraft) | 3 |
| Druck-Bündel #52/#53/#61: Kalibrierung, Signatur-Slot, Angriffs-Fixtures | 3 |
| Druck: A4-Seite ohne Ueberlauf (Print-CSS-Vertrag) | 3 |
| Ein Blatt ist ganz sichtbar, ab zwei Blaettern darf gescrollt werden (2026-12-03) | 3 |
| Einstellungs-Modus ist strukturell geschlossen (Befund B14) | 3 |
| formatIban (DIN 5008 § 11.3.1) | 3 |
| Fristenrechner-Addon (§ 193 BGB, offline) | 3 |
| resetDraft — Privacy (Briefdaten vs. Präferenzen) | 3 |
| Schalter-Semantik: eine Regel statt drei (B65) | 3 |
| Schlussblock untrennbar (Issue #51) | 3 |
| Strassen-Autovervollstaendigung (Geoapify) | 3 |
| Strukturvertrag liegt nicht in der Design-Schicht (Befund B15) | 3 |
| Tab-Sperre (B81, 2026-12-07) | 3 |
| Textfelder sind native Felder (Migration 2026-11-12) | 3 |
| Tote Zustaende bleiben weg (Issue #17, 2026-11-14) | 3 |
| Variable Font: eine Datei fuer 400/600/700 | 3 |
| W53-W63 — Regel-Ratsche P1 (#68, A77-A79) | 3 |
| W64-W70 — P0-Ratsche Architekturgrenzen (#68, A80) | 3 |
| Absatzabstand im Fließtext | 2 |
| Absender-Ort: PLZ-Praefix und Loeschen (2026-11-22) | 2 |
| AddressData: Reine Datenlogik und Entkopplungs-Parität (P1a) | 2 |
| Anlagen aus Inhalt, Fusszeile als Root-Attribut (ADR-KISS-MINIMAL-JS) | 2 |
| Anschriftfeld — Rücksendeangabe gruppiert | 2 |
| Ansicht ist eine Radiogruppe, kein Checkbox-Trick (Befund B14) | 2 |
| B107: stille Fehlerpfade melden | 2 |
| B52 Addon-Plugin-Vertrag (Poka-Yoke) | 2 |
| Command-Naht (#67) | 2 |
| CSS: Feld-Chrom gilt für contenteditable UND native Felder | 2 |
| D1 Stufe 2: Save-Pfad über toWire ist byte-gleich | 2 |
| D2: Fingerprint verhindert den zweiten Boot-Schreibvorgang | 2 |
| Debug-Copy: PLZ-Rohdatensatz (2026-12-10) | 2 |
| Debug-Panel: kein FOUC beim Reload (2026-12-10) | 2 |
| DraftManager: localStorage-Roundtrip | 2 |
| Druck: Absätze und @page-Regel | 2 |
| Eingabe-Sperre bei voller Feldbreite (A49-Ausnahme) | 2 |
| G10: Nur Chromium 158+ (Nutzer-Gesetz) | 2 |
| G11: Kein ARIA/Screenreader-Markup (Nutzer-Gesetz) | 2 |
| Init degradiert statt abzubrechen (Invariante 2026-11-22) | 2 |
| Layout Stability / Zero CLS | 2 |
| Local-Network-Hinweis im Agenten-Block (2026-12-07) | 2 |
| Nachtpalette: Text fix, Flaechen abgeleitet (kein Invertieren) | 2 |
| Nutzer-Gesetze (G4, G5): nichts abschalten, was niemand bestellt hat | 2 |
| Ortssuche: Stadt schlaegt Ortsteil (2026-11-22) | 2 |
| Persistence: Import-Speichervorgang & Fehlerschutz vor Reload (B55) | 2 |
| print-messung.mjs --modus bildschirm | 2 |
| SalutationFeature: Auto-Seed & Undo-Härtung (meta.userSet Synchronisation) | 2 |
| Sichtbarkeit ohne JS-Spiegel (Batch 01, 2026-11-14) | 2 |
| test/fixtures/brief-42.json | 2 |
| Testbrief: direkter Snapshot, nur die PLZ-Erkennung ist gesperrt | 2 |
| text-fit ist verboten (P39) | 2 |
| tools/measure.mjs (pdf-Modus) | 2 |
| Unterrand (20/30) | 2 |
| W1 — Kommentare | 2 |
| W12-W29 — JS/HTML-Altlasten (#43 Bündel 1, A72/A73) | 2 |
| W30-W52 — CSS/Plattform/Verdrahtung (#43 Bündel 2/3, A74-A76) | 2 |
| WYSIWYG — Bildschirm und Druck gleich | 2 |
| Zahlen lesbar machen (Tausendertrennung, 2026-11-22) | 2 |
| #kern — kein toter data-bottom | 1 |
| #restoreState — Kursiv | 1 |
| Ausgabegruppe (B75) | 1 |
| Aussendarstellung: Titel sagt, was es ist (#39) | 1 |
| B3-Fixes: Ziel-Sperre und veraltete Suchantworten | 1 |
| B4: Undo-Historie nach fremdem Entwurf | 1 |
| Betreff — Abstand zum Infoblock | 1 |
| CalVer: Version ist ein Datum, eine Quelle (#45) | 1 |
| Datum — letztes Leitwort im Infoblock (DIN 19.5) | 1 |
| Debug-Panel ist standardmaessig aus (2026-11-22) | 1 |
| din-geschaeftsangaben — kein toter data-bottom | 1 |
| DraftManager: Speicherzustand (B53) | 1 |
| DraftManager: Stabilitäts-Audit & Quota-Fehlerbehandlung (B54) | 1 |
| DraftManager: Undo/Redo | 1 |
| E1: Herkunft der Rücksendezeile gehört in den Entwurf | 1 |
| Ein/Aus-Schalter bleiben Haken, keine gestreckte Pille (2026-11-13) | 1 |
| Empfaengerzeilen — DIN-Raster 4,23 mm | 1 |
| feldWert: kanonischer Feldwert-Leser (field.js) | 1 |
| Import ist atomar (Befund B13) | 1 |
| initSenderSync: Nutzertext überlebt Undo/Restore | 1 |
| Kontrast-Spiegel deckt die Tokens (keine zweite Wahrheit) | 1 |
| Popover-Anker (Ratsche gegen CSS-Kollateralschaden, 2026-11-22) | 1 |
| Rücksendeangabe — Text-Breite | 1 |
| Seitenleiste hat eine Ueberschriften-Hierarchie (Befund B14) | 1 |
| toggleInlineFormat — Edge-Cases | 1 |
| Zero Scrollbars & Subpixel Invariance | 1 |
