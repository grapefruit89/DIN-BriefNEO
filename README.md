<p align="center">
  <img src="envelope.svg" width="72" alt="DIN-BriefNEO Logo">
</p>

<h1 align="center">DIN-BriefNEO</h1>

<p align="center">
  <strong>Normgerechte Briefe nach DIN 5008 schreiben, drucken, als PDF speichern — Form A und Form B.</strong><br>
  Kostenlos, ohne Konto, ohne Installation: Die App läuft im Browser (Chromium 158+),
  und deine Daten bleiben lokal auf deinem Rechner.
</p>

<p align="center">
  <img src="website/og-image.png" width="720" alt="DIN-BriefNEO: Brief-Editor nach DIN 5008 (Blatt-Ausschnitt; echter App-Screenshot noch offen, Refs #39)">
</p>

<p align="center">
  <a href="https://grapefruit89.github.io/DIN-BriefNEO/"><strong>🚀 Live-App auf GitHub Pages öffnen</strong></a>
</p>

---

## In Kürze

Brief schreiben wie auf Papier, Form A oder B wählen, drucken oder als PDF
speichern. Kein Konto, keine Installation, Daten bleiben lokal; nur die
optionale Adresssuche fragt auf Wunsch einen externen Dienst. Details zu
Bedienung und Datenschutz stehen unten, Architektur danach.

## 🏛️ Die 5 Architektur-Säulen

### 1. Zero-Dependency & Zero-Build
- **100 % nativer W3C-Standard:** Reines HTML5, modernstes CSS und modulare ES-Module (`<script type="module">`).
- **Baseline Chromium 158+ (Chrome only):** Wir nutzen modernste Webplattform-APIs ohne Polyfills, ohne Vendor-Präfixe und ohne Altlasten. Getestet mit Chromium 159. Außerhalb der Zielumgebung zeigt die App einen Hinweis; es gibt keine Fallbacks oder Cross-Browser-Zweige.
- **Kein Frontend-Build:** Kein Node-Build-Schritt für die Ausführung der Web-App, keine Bundler (kein Vite, kein Webpack, kein Rollup), keine Frameworks (kein React, Vue oder Svelte). Der Code im Editor ist der Code im Browser.
- **Wartungsfrei heißt hier:** keine Laufzeitabhängigkeiten und kein Build; die Zielbrowser-Baseline (Chromium 158+) und die verwendeten Plattform-APIs werden bewusst gepflegt.

### 2. Single Source of Truth (SSoT) & Columnar Gzip
- **Kompakt & Blitzschnell:** 10.184 deutsche Postleitzahlen, Orte und Bezirke komprimiert in verlustfreiem Columnar-JSON als [`website/data/orte.json.gz`](website/data/orte.json.gz) (81.745 B).
- **Native Dekomprimierung:** Laden im Browser via standardisierter `DecompressionStream('gzip')`-Streaming-API in unter 1 ms bei Tastendruck.
- **Data-as-Code Pipeline:** Kompiliert bit-deterministisch mit Level 9 und `mtime=0` über [`tools/content.mjs`](tools/content.mjs).
- **Automatisierte Pflege:** Quartalsweise automatische Updates via GitHub Actions ([`.github/workflows/update_plz_data.yml`](.github/workflows/update_plz_data.yml)).

### 3. Schema v5
- **Typisierter Payload:** [`website/js/persistence.js`](website/js/persistence.js) schreibt `schema_version: 5` mit Layout-Metadaten (`form`, `marks`), allen Textfeldern und der Signatur-Transformation.
- **Strenge Annahme:** Importiert wird ausschließlich v5. Ältere Stände werden mit klarer Fehlermeldung abgelehnt, statt halb migriert zu werden — ein Brief, der stillschweigend anders aussieht, ist schlimmer als eine Fehlermeldung.

### 4. Datensicherheit & Zero-Base64-Invariante
- **Clientseitig:** Sämtliche Daten verbleiben im Browser des Nutzers. Kein Tracking, keine Telemetrie.
- **Offline:** Kein Netzwerk nötig; ein lokaler/statischer HTTP-Server liefert `website/` aus (`file://` reicht wegen nativer ES-Module nicht). Kein Service Worker.
- **Installierbar, ehrlich:** [`website/manifest.webmanifest`](website/manifest.webmanifest) + Icon machen die App in Chromium installierbar (eigenes Fenster, Homescreen). **Kein Service Worker:** Installierbarkeit ist kein Offline-Versprechen — ohne Netz startet die installierte App nur, wenn der Browser die Dateien noch im HTTP-Cache hat; Daten bleiben lokal, PLZ-Daten werden geladen.
- **Eine optionale externe Verbindung:** Die Adresssuche fragt auf Wunsch Geoapify (`api.geoapify.com`) — nur beim Tippen im Straßenfeld, nie automatisch. Ohne Netz arbeitet alles andere normal weiter.
- **Strikte Speichertrennung:**
  - `localStorage` dient als SSoT für reine Text-Entwürfe und UI-Einstellungen.
  - Clientseitige `IndexedDB` ([`website/js/binary-storage.js`](website/js/binary-storage.js)) dient als isolierter Speicher für Binär-Blobs (WOFF2-Fonts, Signatur-Grafiken) – **strikte Ablehnung von Base64 im LocalStorage**.

### 5. Die Entscheidungs-Leiter (HTML vor CSS vor JS)
> **Das unumstößliche Kern-Dogma von DIN-BriefNEO:**  
> **Alles, was im HTML gemacht werden kann, machen wir im HTML.**  
> **Alles, was dort nicht geht, machen wir mit CSS.**  
> **Und erst wenn CSS nachweislich nicht ausreicht, kommt JavaScript:**  
> 👉 **`JavaScript = Krücke`** — es ist das letzte Mittel, niemals das erste.

1. **HTML5 First:** Native Formular-Validierung (`pattern`, `minlength`, `maxlength`), Popover API, native Dialoge mit Invoker Commands (`commandfor`) und `contenteditable="plaintext-only"`.
2. **CSS Declarative:** State-Modeling über `:has()`, `@starting-style`, Container Queries, OKLCH-Farbraum (`color-mix()`), logische Properties und A4-Druckisolierung (`@media print`).
3. **Minimal Surgical JS:** Kein `new Date()` (ausschließlich `Temporal`), kein `innerHTML`, kein `eval` — durch Antipattern-Regeln maschinell erzwungen (siehe unten).

---

## 🧭 Gestaltungsprinzipien

Zwei Sätze, an denen jede UI-Änderung gemessen wird. Beide stammen aus
Anthropics `frontend-design`-Skill — hier sind sie keine Stilfrage, sondern
Prüfregel.

> **„Motion that answers a person's action is welcome when it shows what
> changed."**

Bewegung ist eine Antwort, keine Dekoration. Auf einen Klick darf etwas
antworten: Farbe, Rahmen, Innen-Schatten, LED. Was dabei **nie** passieren
darf, ist eine Positionsänderung — kein Hüpfen beim Überfahren, kein Sprung
beim Einrasten, kein Scrollen als Nebenwirkung. Im Projekt heißt das
„Pattex" und ist als **G2** maschinell geprüft
([`tools/seitenleisten-budget.mjs`](tools/seitenleisten-budget.mjs)).

> **„Structural devices encode information rather than decorate it."**

Trennlinien, Rahmen, Nummern und Etiketten sind nur berechtigt, wenn sie
etwas aussagen. Die sechs Divider der Seitenleiste sind deshalb am
2026-12-03 entfallen: die Überschrift trug die Trennung bereits, der Strich
war Verzierung. Umgekehrt bleibt der Akzentrahmen am eingerasteten Schalter —
er sagt „dieser Zustand ist an".

Prüffrage vor jedem Umbau: **Was sagt dieses Element?** Lässt es sich
streichen, ohne dass Information verloren geht, gehört es gestrichen.

---

## 🅰️ Typografie

Der Brief braucht keine Systemschrift, um richtig auszusehen — er bringt seine eigene mit.

### Mitgeliefert (im Repo, SIL OFL 1.1)

| Datei | Größe | Rolle |
|---|---|---|
| `website/fonts/inter-variable.woff2` | 34.556 B (33,7 KiB) | **einzige Datei** für den ganzen Brief: `wght` 100–900, aktiv 400 (Fließtext), 600 (`b`/`strong`/`.font-bold`), 700 (`#betreff`) |

- **Warum Inter:** Die „1" hat in Liberation Sans einen Fußbalken unter dem Stamm (Arial und Inter setzen den Stamm auf die Grundlinie), und Liberation Sans bietet upstream keine Zwischengewichte. Inter löst beides — der Preis: Inter ist zu Arial **nicht** metrisch identisch, der Brief bricht also anders um als ein Arial-Brief (DIN 5008 Kap. 20.7.1 nennt Arial und Helvetica).
- **Variable Font statt zwei Schnitte:** `opsz` ist auf 18pt eingefroren, `wght` bleibt 100–900 variabel. Das Budget liegt bei 38 KiB (38.912 B); die Datei bleibt mit 4,3 KiB Reserve darunter.
- **Liberation Sans und die statischen Inter-Schnitte sind restlos entfernt:** keine WOFF2-Dateien, keine Lizenzdatei, kein `@font-face`, kein Preset, keine Option in der Schriftauswahl. `--font-brief-stack` lautet `"Test-Inter", system-ui, -apple-system, sans-serif`.
- **Zeichenvorrat und Ist-Abdeckung:** [`website/fonts/README.md`](website/fonts/README.md) — 187 Soll-Codepoints (QWERTZ + DIN 5008), 179 tatsächlich in Inter, bewusst ohne Kyrillisch/Griechisch/CJK.
- **QWERTZ-/DIN-Zeichensatz:** ASCII, Umlaute, ẞ, typografische Anführungszeichen, `§`, `€`, Rechen- und Maßzeichen sowie Akut `´`, Guillemets `« »` und `à ç è é` für deutsche Tastaturen und Namen wie „Renée" oder „François". Keine fremden Alphabete — was fehlt, fällt auf die Systemschrift zurück.
- **Einheitliche optische Größe:** `font-size-adjust: 0.535` normalisiert die x-Höhe über alle Schriften, auch in den Eingabefeldern.

### Lokale Testschriften (`fonts/`, nicht im Repo)

`fonts/` ist komplett gitignoriert. Der Dev-Server listet es unter `/__fonts` aus, die App baut daraus die Gruppe „Nur lokal" und lädt per `FontFace`-API. Auf GitHub Pages gibt es weder Liste noch Dateien.

### Eigene Schriftarten (lokal in IndexedDB)

Eigene Schriftdateien (`.woff2`, `.ttf`, `.otf`) können über „Eigene Schriftart laden" eingebunden werden. Sie werden lokal in IndexedDB (`briefneo-assets`) gespeichert, bleiben dauerhaft erhalten und werden per `font-size-adjust: 0.535` auf das DIN-5008-Raster skaliert.

---

## ⌨️ Bedienung

- **Kalender** ([`website/js/date-picker.js`](website/js/date-picker.js)): Monatsgitter auf `Temporal`, Pfeiltasten, „Heute".
- **Agenten-API** ([`website/js/api.js`](website/js/api.js)): `window.dinApi` mit `hilfe()`, `lesen()`, `setzen(id, wert)`, `anrede()`, `adresse()`, `datum()`, `exportieren()` — ein Agent kann den Brief füllen, ohne das DOM zu kennen.
- **Debug-Panel** ([`website/addons/debug-panel/debug-panel.js`](website/addons/debug-panel/debug-panel.js)): zeigt, welche Anrede- und Adressteile erkannt wurden, mit Kopierknöpfen.

---

## 🤖 Agenten

Der Brief lässt sich von einem externen Agenten schreiben. Eine
Fähigkeitsschicht (`window.dinApi`), eine Registry (`website/js/werkzeuge.js`),
**ein** Transport:

- **Live-Kanal** (zero-dependency): `node tools/runtime.mjs live` öffnet einen
  Dienst auf `127.0.0.1`. In der App unter *Einstellungen → Agent verbinden*
  „Zugriff erlauben" einschalten, „Verbindung kopieren" drücken — der Agent
  arbeitet mit `curl` gegen `/api`, ohne Token, ohne Debug-Port.
- **Konsole**: `window.dinApi` steht nach dem Boot bereit, ohne Flag.


Details, MCP-Konfiguration und Grenzen:
[`docs/js/AGENTEN-KANAL.md`](docs/js/AGENTEN-KANAL.md).

---

## 💻 Entwickler-Workflow

### 1. Lokaler Start

Wegen nativer ES-Module und CORS-Regeln muss die App über einen statischen HTTP-Server serviert werden (`file://` genügt nicht):

```bash
# Linux (einziger Standard): alter Kram weg, No-Cache-Server auf 8088, Debug-Browser mit CDP auf 9222
./tools/dev.sh
./tools/dev.sh status     # Ports, Prozesse und Tabs
./tools/dev.sh --vanilla  # wie oben, aber Logs + Dev-Caches vorher leeren
./tools/dev.sh stop       # Server, Live-Kanal und Debug-Browser beenden
```

Die App ist anschließend unter `http://127.0.0.1:8088/index.html` erreichbar.

**Wichtig:** `tools/dev.sh` liefert `website/` als Wurzel aus und beendet vorher deterministisch alte Dev-Server (`serve.mjs`, `static-server.mjs`, `python http.server` auf 8088) sowie Debug-Browser der eigenen Profile. Die Dev-Extras `/__fonts` (lokale Schriften) und `/__geokey` (Geoapify-Key aus `~/.secrets/`) bleiben verfügbar, weil `tools/static-server.mjs` das Repo-Wurzelverzeichnis selbst kennt. Der Arbeits-Browser (`~/.config/net.imput.helium`, CDP 9223) wird nie angefasst.

### 2. Lokale Quality Gates

```bash
npm run check                # Biome Linter & Formatierung (website/)
npm test                     # Headless-Chrome-Tests + Korpus-Gate (Zahlen: docs/meta/TEST-DOSSIER.md)
npm run check:antipatterns   # 125 Antipattern-Regeln gegen die A-Gesetze A1–A80
node tools/din.mjs fitness   # Fitness Gate (muss 100.0 % clean erreichen)
node tools/din.mjs laws      # Alle Verfassungs-Sonden prüfen
```

### 3. Git-Hooks scharfschalten

```bash
git config core.hooksPath githooks
```

Der `pre-commit`-Hook fährt Linter, Tests, Antipattern- und Fitness-Gate.

---

## 🗂️ Repo-Aufbau: Warum der Root so aussieht

Jeder Eintrag im Root hat einen Grund; was ein Werkzeug nur im Root
findet, bleibt dort und wird hier erklärt statt versteckt:

| Eintrag | Grund |
| :--- | :--- |
| `website/` | Die ausgelieferte App — das Produkt |
| `docs/`, `test/`, `tools/` | Dokumentation, Test-Suite, Gates und Werkzeuge |
| `README.md`, `CHANGELOG.md`, `LICENSE` | Einstieg, Änderungen, Lizenz |
| `AGENTS.md`, `map.md` | Verbindliche Regeln und Wegweiser für Agenten |
| `CLAUDE.md`, `GEMINI.md` | Symlinks auf `AGENTS.md` — Claude Code bzw. Gemini CLI erwarten genau diese Namen im Root |
| `opencode.json` | OpenCode-Konfiguration; OpenCode liest sie im Root, sie zeigt auf `skills/` |
| `skills/` | Agenten-Skills, bewusst flach im Root (Entscheidung in `repository.yaml`), Pfad steht in `opencode.json` |
| `parked/` | Eingefrorene Vorarbeit außerhalb von `website/`, damit dort nur ausgelieferter Code steht |
| `.trash/` | Geschützt, wird nicht gelöscht (Repo-Invariante) |
| `github` | Symlink auf `.github/`, damit Workflows und Templates sichtbar sind statt versteckt |
| `githooks/` | Pre-Commit-Hook (`git config core.hooksPath githooks`) |
| `repository.yaml` | Maschinenlesbare Taxonomie; das Fitness-Gate erzwingt sie |
| `package.json`, `biome.json`, `jsconfig.json` | Werkzeug-Konfiguration, die im Root liegen muss |
| `envelope.svg` | Logo oben in dieser README |

---

## 📜 Lizenz & Sicherheit

**Code:** [MIT-Lizenz](LICENSE) — frei nutzen, modifizieren und weitergeben.

**Schriften:** Die mitgelieferten Schriften stehen unter **SIL Open Font License 1.1**, die Lizenztexte liegen neben den Dateien:

| Schrift | Lizenz | Datei |
|---|---|---|
| Inter | SIL OFL 1.1 (© The Inter Project Authors) | [`website/fonts/LICENSE-Inter.txt`](website/fonts/LICENSE-Inter.txt) |

**Nicht im Repo und nie ausgeliefert:** Aptos (Microsoft) und Michelangelus (Gusto IDS, „All rights reserved") liegen ausschließlich lokal in `fonts/` und sind über die veröffentlichte Seite nicht erreichbar.

Sicherheitsmeldungen bitte vertraulich über [Private Vulnerability Reporting](.github/SECURITY.md) melden.
