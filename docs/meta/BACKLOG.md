---
id: backlog
title: "Backlog — offene Baustellen nach Aufwand und ROI"
type: reference
status: active
created: '2026-10-02'
updated: '2026-12-07'
tags:
  - din-briefneo
  - meta
  - planung
  - backlog
summary: "Dokumentation und Spezifikation für Backlog — offene Baustellen nach Aufwand und ROI."
doc_links:
  - [[AGENTS]]
  - [[DECISION-LOG]]
  - [[BACKLOG-ARCHIV]]
  - [[ROADMAP]]
code_links:
  - website/js/document.js
  - website/css/sheet-multipage.css
  - tools/laws.mjs
depends_on:
sections:
  - architektur-technik
  - neue-features
  - addons
  - entscheidungen-doku
  - eingefroren
---
# Backlog — offene Aufgaben (To-do)

**Diese Datei ist die To-do-Liste: nur offene Punkte.** Erledigtes wird beim
Abschluss nach [[BACKLOG-ARCHIV]] verschoben, nicht hier abgehakt. Wer hier
etwas sucht, sucht eine Aufgabe — keine Historie. Die Historie der
Entscheidungen steht im [[DECISION-LOG]].

Abgeleitet aus den historischen Audits vom 2026-10-02 (archiviert).
Nicht normativ — die **Regeln** stehen in [[AGENTS]] §5, die **Begründungen** im
[[DECISION-LOG]]. Dieses Dokument hält nur, *was noch zu tun ist*.

**Aufteilung:** vier Abteilungen — **Architektur & Technik**, **Neue Features**,
**Addons**, **Entscheidungen & Doku** — plus **Eingefroren** für den Feature-Stopp.

**Aufwand:** S ≤ 1 Sitzung · M = 1–2 Sitzungen · L = Full Mode mit `specs/` + ADR · N = nur Entscheidung/Doku
**ROI:** Nutzen pro Aufwand — ⭐⭐⭐ hoch, ⭐ niedrig

---

**Erledigte und abgelehnte Einträge** stehen in [[BACKLOG-ARCHIV]] — mit
denselben IDs, damit Verweise (z. B. `B7`) weiter auflösen.

## 🏗️ Architektur & Technik

Schulden, Gates, Messbarkeit. Diese Punkte ändern, **wie** die App gebaut ist.

**Aufräum-Audit 2026-12-07 (Over-Engineering, gemessen):** Klassisches
Über-Engineering gibt es hier nicht — `userAgent`, `execCommand`, `attachEvent`,
`-webkit-`/`-moz-` und `@supports` haben **0 Treffer**. Eingedampft wurden
stattdessen die echten Reste: `sheet.css` (355 Zeilen, 12,6 KiB, wurde nie
geladen), drei tote Formatierer in `format.js` (124 Zeilen, nur von Tests
aufgerufen), der doppelte Feld-Selektor in `boot-state.js` (~15 Zeilen, seit dem
Modul-Umbau unnötig), 39× derselbe `:is(…)`-Block in `sidebar.css` (~4 KB) und
sieben `typeof`-Guards für APIs, die Chrome 150 immer hat (~10 Zeilen).

Was bewusst **nicht** angefasst wird: `sheet-multipage.css` (56 `!important`
sind der eingefrorene B59-Komplex), `suggestion-list.js` (die Höhenklemmung
kann CSS Anchor Positioning nicht), `debug-panel.js` und `testbrief.js` (beide
lazy, 0 Byte im Nutzerbetrieb).

### B100 · `enforceLineLimits()` entzerren · **M** · ⭐⭐
**Befund:** `website/js/document.js:595–990` — **395 Zeilen** in einem Handler:
Enter-Sperren je Feldtyp, Absatz-Normalisierung nach dem Einfügen,
Unterstrengungs-Block (DIN 13.1), Caret-Schutz gegen Chromes Multicol-Sprung.
Jeder Block davon fixt einen gemeldeten Fehler; zusammen ist es unwartbar.

**Auftrag:** Aufteilen in benannte Funktionen (Enter-Sperre, Paste-Normalisierung,
Caret-Schutz) **und** prüfen, welche Teile Chromes `beforeinput`/`plaintext-only`
heute selbst erledigt. Keine Verhaltensänderung ohne Vorher/Nachher-Messung.

**Abnahme:** Zeilen pro Funktion < 80 · `npm test` unverändert grün · Caret springt
in `#kern` nicht (Mehrseiten, gedrosselte CPU) · Unterstreichen bleibt blockiert.

### B101 · Demo-Daten des Musterbriefs verkleinern · **S** · ⭐
**Befund:** `website/addons/testbrief/figuren.json` = **138 KiB** (297 Figuren,
729 Hooks) für einen Generator, der nur auf Klick läuft. Das Addon selbst
(1534 Zeilen) ist im Betrieb kostenlos — die Daten sind es nicht: beim Klick
werden ~205 KB geladen.

**Auftrag:** Katalog auf die Figuren kürzen, die die Szenarien wirklich brauchen
(oder Szenarien auf einen kleineren Satz umstellen). Kein Verlust an
Beispielvielfalt für die 5 Musterbrief-Typen.

**Abnahme:** `figuren.json` < 80 KiB · Musterbrief erzeugt weiter jeden Szenarientyp
· `npm test` grün.

### B102 · Farbcodierung der Ortsvorschläge auf den Prüfstand · **S** · ⭐
**Befund:** `address.js:694` `farbenFuerListe()` (Goldwinkel-Verteilung, Schlüssel
aus Name + Bundesland + Kreis) plus **21 CSS-Regeln** `[data-ort-farbe="N"]` in
`sidebar.css`. Aufwand auf beiden Seiten für eine Farbe pro Vorschlagszeile.

**Auftrag:** Entscheiden — bleibt die Codierung (dann gehören beide Hälften in
einen Kommentar, der den Zweck nennt) oder fällt sie weg (dann JS + 21 Regeln).
Kein stilles Abschalten: es ist eine sichtbare UX-Eigenschaft.

**Abnahme:** Entscheidung im DECISION-LOG · je nach Ausgang ≤ 60 Zeilen JS und
21 Regeln weniger oder ein dokumentierter Grund.

## ✨ Neue Features

Produktideen mit Auftrag. Sie ändern, **was** die App kann — nicht, wie sie gebaut ist.

*Zurzeit kein offener Punkt.*

## 🧩 Addons

Eigene Erweiterungen nach dem Muster `website/addons/`: per `import()` beim Klick
geladen, **nie** im Boot-Pfad.

*Zurzeit kein offener Punkt.*

## 📚 Entscheidungen & Doku

Offene Entscheidungen und Dokumentationslücken. Brauchen eine Antwort, keinen Code.

*Zurzeit kein offener Punkt.*

## 🧊 Eingefroren — erst nach Stabilisierung (Feature-Stopp)

**Regel: keine neuen Produkt-Features, solange offene Bugfix- und Technik-Punkte
nicht abgeschlossen sind.** Die Einträge hier sind Konzepte, keine Aufgaben. Sie
werden erst wieder bearbeitet, wenn dieser Abschnitt leer ist *und* du den
einzelnen Punkt ausdrücklich bestellst (G6: kein Feature-Creep).

### B25 · Vorkonfigurierte Brief-Vorlagen (JSON-Muster) · **M** · ⭐⭐⭐
**Kontext:** Übernommen aus GitHub-Issue #13. Ein leerer Briefeditor ist für Erstnutzer eine Hürde.
**Ziel:** Vorkonfigurierte Vorlagen / Musterbriefe für typische Alltagsfälle bereitstellen:
- Privatbrief (Standard)
- Kündigung (Vertrag / Wohnung)
- Mahnung / Fristsetzung
- Formloser Antrag (Behörde)
**Umsetzung:** Vorlagen als leichtgewichtige, validierte `.dinletter` JSON-Payloads (Schema v2) vorhalten, die per UI-Auswahl direkt in den Editor geladen werden können.

### B26 · Optionale DIN-5008-Validatoren (Anschrift-Zeilenlimit & IBAN) · **S** · ⭐⭐
**Kontext:** Übernommen aus GitHub-Issue #4.
**Ziel:** Zwei zusätzliche defensive Norm- und Syntaxprüfungen:
1. **6-Zeilen-Limit im Anschriftfeld:** DIN 5008 Kap. 19.4.3 begrenzt den Inhalt des Anschriftfeldes auf maximal 6 Zeilen (Zusatz- und Vermerkzone 3 Zeilen + Anschriftzone 6 Zeilen = 9 Zeilen Gesamtraum). Eine optische Warnung (z. B. via Pseudo-Element oder sanftem Toast), wenn der Text 6 Zeilen übersteigt.
2. **IBAN-Prüfziffer (Modulo-97):** Reine Syntax- und Prüfziffern-Validierung für im Brieftext oder Fußbereich erkannte IBANs nach ISO 7064 (Modulo-97-10) zur Vermeidung von Zahlendrehern.

**Priorität: ZZZ — zuletzt.** Bewusst geparkt: reine Komfort-Validierung
(Zeilenlimit-Anzeige, IBAN-Modulo-97), kein Schaden belegt. Wird nicht
angefasst, solange irgendetwas anderes offen ist.

**Ergänzung 2026-11-15 (GitHub #21):** Der Vorschlag dort trennt drei Dinge sauber, und nur die zwei kleinen gehören hierher:
- **Formatieren** ist reine Algorithmik und existiert (`formatIban` in `format.js`) — nichts zu tun.
- **IBAN prüfen** ist Modulo-97 über BigInt, ein paar Zeilen — das ist der Kern dieses Eintrags.
- **BIC formal prüfen** ist ein Regex (`^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$`), 0 Byte Daten — passt dazu, gleicher Aufwand.
- **Bankname zu BIC** ist ein eigenes Vorhaben und steht als B91 im Abschnitt „Neue Features" — eine Datenquelle ist ein Pflegeversprechen, keine Zeile Code.

### B32 · Brief-Verlauf und zwei Adressbücher (Addon `verlauf`) · **S** · ⭐⭐⭐⭐
**GitHub-Issue:** [#28](https://github.com/grapefruit89/DIN-BriefNEO/issues/28)
**Kontext:** Re-integriert aus archivierten Entwurfsmustern. Verhindert Datenverlust bei versehentlichem Leeren oder Überschreiben des Entwurfs.
**Ziel:** Automatisches oder semi-automatisches Archivieren von Briefständen:
- **Datenhaltung:** Eigener LocalStorage-Key `din_history` mit maximal 10 Einträgen (FIFO-Ringspeicher).
- **Trigger:** Gespeichert wird automatisch beim Drucken/PDF-Export sowie über einen expliziten UI-Button („In Verlauf sichern“).
- **Metadaten pro Eintrag:** `{ id, timestamp, empfaengerName, betreff, schema_version: 2, data }`.
- **UI:** Schlankes `<details>`-Element in der Seitenleiste („Verlauf (letzte 10)“) mit Datum, Empfänger und Betreff.
- **Sicherheit & Integrität:** Beim Wiederherstellen (`restoreState`) wird die bestehende Allowlist-Bereinigung (`sanitizeRichText`) zwingend durchlaufen. Bei ungespeicherten Änderungen am aktuellen Entwurf erfolgt eine Sicherheitsabfrage.

**Vorarbeit liegt außerhalb des Produkts (seit 2026-12-07):**
`parked/addon-verlauf/` — `verlauf.js` (Datenschicht, kein DOM) und `README.md`
(Konzept, Datenmodell, Quota-Rechnung). **Nicht** in `website/`: dort liegt nur
ausgelieferter, aktiv genutzter Code. Zurückholen heißt: Ordner nach
`website/addons/verlauf/` verschieben, Registry-Eintrag in `js/addons.js`
ergänzen, UI bauen.

**Drei Teile, eine Ablage:**
- **Verlauf**: 10 Briefe, gespeichert als **Export-Payload**; Wiederherstellen
  über `parseDinLetterPayload` → `applyImportedData` (der geprüfte Import-Pfad,
  kein zweiter Restore-Weg).
- **Absender-Adressbuch**: Name, Straße, Ort, Telefon, Mail.
- **Empfänger-Adressbuch**: Firma, Name, Straße, Ort.

**Warum eigene Schlüssel:** `din_local_addresses` ist die *abgeleitete*
Such-Historie, und `draft-manager.js` löscht sie beim Zurücksetzen (Privacy,
Zeile 476–482). Ein vom Nutzer getipptes Adressbuch darf dabei nicht
verschwinden — also `din_addressbook_sender` / `din_addressbook_recipient`.

**Funktionsprobe (Browser, 2026-11-15):** dynamisch importiert auf
`127.0.0.1:8088` — 12 Speicherungen → 10 Einträge (neuester „Brief 12",
ältester „Brief 3"), Doppel-Speicherung → gleiche id mit neuem Zeitstempel,
600-KB-Brief → `ok:false` und Verlauf unverändert, `historyToImport` →
`ok:true` mit Feldern und Layout, Adressbuch-Duplikat (Groß-/Kleinschreibung)
→ 1 Eintrag, Löschen unbekannter id → `false`. Die `localStorage`-Schlüssel
wurden danach zurückgesetzt.

**Offen bis zur Aktivierung:** wann gespeichert wird (Empfehlung: nur bei
Druck/Export, sonst zehn Fassungen desselben Briefes), ob „Zurücksetzen" den
Verlauf mitlöscht, und ob der Empfänger automatisch ins Buch wandert (Empfehlung:
nur auf Klick). Die UI fehlt bewusst — dieses Addon ist die Datenschicht.

### B91 · BIC → Bankname als Erweiterung (Addon) · **M** · ⭐⭐
**Herkunft:** GitHub #21. Material für eine Erweiterung, nicht für den Kern.

**Was es wäre:** Wer eine IBAN eintippt, sieht den Banknamen — und wer eine BIC
tippt, bekommt sie auf gültige Form geprüft.

| Teil | Aufwand | Daten |
|---|---|---|
| BIC **formal** prüfen (`^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$`) | Minuten | 0 Byte |
| BLZ → BIC + Bankname (Deutschland) | Tage | Bundesbank-CSV ~0,3 MB → extrahierte JSON **80–120 KB** |
| Internationale Banknamen (`lobax/banknames`, pro Land) | Tage | pro Land ähnlich; nur was unterstützt wird |

**Die eigentliche Entscheidung ist nicht der Code, sondern die Daten:** eine
mitgelieferte Tabelle ist ein Pflegeversprechen (Bankfusionen, neue BLZ). Sie
muss entweder versioniert mit Quelle und Datum im Repo liegen (dann ist sie
Teil des Produkts) oder gar nicht. Ein externer Dienst scheidet aus —
Offline-First und Zero-Dependency sind Gesetz (A1, A37).

**Bedingung:** nur lazy laden (beim Fokussieren des BIC-Felds), nicht beim
Start; sonst kostet die Idee 80–120 KB auf dem kritischen Pfad, die 99 % der
Briefe nie brauchen.

**Stand 2026-11-15:** die **Formprüfung** ist gebaut und liegt als Addon
`website/addons/geschaeftsangaben/` (Schalter „Geschäftsangaben (§ 35a)" in den
Einstellungen, Standard aus): `pruefeIban` (Mod-97), `formatiereIban`,
`pruefeBic` (ISO 9362) und `fehlendeAngaben` (§ 35a). Getestet in
`test/all.js` („Geschäftsangaben (Addon)").

**Offen bleibt genau der Punkt, der diesen Backlog-Eintrag ausmacht:** die
**Daten** für BLZ → BIC/Bankname (Bundesbank-CSV, extrahiert 80–120 KB) und die
Entscheidung, ob ein solches Pflegeversprechen ins Produkt gehört. Solange sie
fehlt, prüft das Addon die Form, nicht die Existenz der Bank.
