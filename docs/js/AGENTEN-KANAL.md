---
id: agenten-kanal
title: "Agenten-Zugang: der Live-Kanal (127.0.0.1)"
type: reference
status: active
created: '2026-11-23'
updated: '2026-12-07'
tags:
  - din-briefneo
  - agent
  - integration
summary: "Wie ein externer Agent den offenen Brief-Tab steuert: Werkzeug-Registry, Live-Kanal auf 127.0.0.1, Grenzen."
doc_links:
  - [[DECISION-LOG]]
  - [[STRUCTURE]]
code_links:
  - website/js/werkzeuge.js
  - website/js/api.js
  - tools/runtime.mjs
depends_on:
sections:
  - kurzfassung
  - die-werkzeuge
  - der-kanal
  - grenzen
  - pruefen
---
# Agenten-Zugang

> **Kurzfassung:** Zwei Schichten. `api.js` schreibt den Brief
> (`window.dinApi`). `website/js/werkzeuge.js` beschreibt dieselben Fähigkeiten
> als Werkzeuge (Name, Beschreibung, JSON-Schema) und führt sie aus. Transport
> ist **ausschließlich** der Live-Kanal: die Seite meldet sich bei
> `127.0.0.1` — kein Debug-Port, kein Token, kein Server im Netz.

## Die Werkzeuge

> **In der App:** Einstellungen → *Agent verbinden*. Drei Zeilen: Schalter,
> Status, Kopierknopf. „Zugriff erlauben" entscheidet, ob ein Agent schreiben
> darf. „Verbindung kopieren" legt eine Anleitung mit kopierfertigen
> `curl`-Zeilen in die Zwischenablage.

`website/js/werkzeuge.js` definiert 15 Werkzeuge; dieselbe Liste liefert
`werkzeugListe()` an den Kanal (`tools/list`) und an die Statuszeile.

| Werkzeug | Wirkung | readOnly |
|---|---|---|
| `brief_hilfe` | Feld-IDs, Schalter, Signaturen | ja |
| `brief_lesen` | alle Feldwerte + Schalterstand | ja |
| `brief_setzen` | ein Feld oder ein Schalter | nein |
| `brief_adresse_setzen` | Empfänger/Absender (leere Teile bleiben stehen) | nein |
| `brief_anrede_setzen` | Anrede + Grußformel nach Tonalität | nein |
| `brief_datum_setzen` | Datum in deutscher Langform | nein |
| `brief_tonalitaet_setzen` | Tonalität + Stilvertrag (Anrede/Grußformel passend) | nein |
| `brief_fuss_setzen` | § 35a-Fuß in einem Aufruf (inkl. IBAN-Format) | nein |
| `brief_seiten` | Seitenzahl, Zeilen pro Seite, Warnung bei fast leeren Seiten | ja |
| `brief_layout_setzen` | Form A (Briefkopf 27 mm) oder Form B (45 mm) | nein |
| `brief_ort_pruefen` | PLZ gegen 10.184 Orte offline prüfen, Ort abgleichen | ja |
| `brief_strasse_suchen` | Geoapify-Straßensuche (nur mit Key) | ja |
| `brief_pruefen` | Befunde: Pflichtfelder, Datum, PLZ, IBAN, BIC, Tonalität, Seiten | ja |
| `brief_schreiben` | kompletter Brief in einem Aufruf | nein |
| `brief_exportieren` | DIN-Letter-JSON | ja |

## Der Kanal

```bash
node tools/runtime.mjs live --check          # Kanal starten, Werkzeuge zeigen
node tools/runtime.mjs live --dienst --port=8765
```

Ablauf: Seite öffnen → Einstellungen → *Agent verbinden* → „Zugriff erlauben"
einschalten → „Verbindung kopieren" → Block in den Agenten einfügen. Der Agent
arbeitet dann mit `curl` gegen `http://127.0.0.1:8765`.

**Erste Verbindung in Chrome 158+:** Der Browser fragt einmal nach Zugriff auf
das lokale Netzwerk („Local Network Access"). Ohne diese Freigabe bleibt der
Kanal im Zustand *verbinden* hängen — `GET /api` antwortet dann zwar, aber mit
`tab: false`, und im Tab bleibt der `EventSource` auf `CONNECTING`. Die
Seitenleiste nennt den Grund; nach „Zulassen" verbindet sie sich von selbst.
Ist der Zugriff in den Site-Einstellungen blockiert, hilft nur dort das
Zurücksetzen.

| Endpunkt | Wirkung |
|---|---|
| `GET /api` | `{ tab: true/false, werkzeuge: [...] }` — steht der Tab? |
| `GET /api/<name>` | Werkzeug ohne Argumente ausführen |
| `POST /api/<name>` | Werkzeug mit JSON-Argumenten ausführen |

- **Kein Token.** Der Dienst hört nur auf `127.0.0.1`, prüft den `Host`-Header
  (`127.0.0.1:PORT` oder `localhost:PORT`) und lässt Browser-Anfragen nur vom
  erlaubten Origin zu; `/events` und `/result` sind zusätzlich an den erlaubten
  Origin gebunden (sonst `403`).
- **Eine Wahrheit:** Werkzeugliste und -logik liegen in
  `website/js/werkzeuge.js` — keine Kopie im Werkzeug.
- **CSP:** `connect-src` erlaubt `http://127.0.0.1:*`; nur die Seite selbst
  spricht dort.

## Grenzen (bewusst)

- **Kein Netz, kein Backend.** Jede Ausführung passiert im Browser des Nutzers.
- **Datei- und Druckdialoge bleiben beim Menschen.** `window.print()` und
  Uploads brauchen eine echte Nutzergeste und sind keine Werkzeuge.
- **Ein Browserprofil ist der Speicher.** Entwürfe liegen im `localStorage`
  des gesteuerten Profils.
- **Ein Tab.** Der Kanal spricht mit genau dem Tab, der „Zugriff erlauben"
  gesetzt hat; ist er zu, antwortet `GET /api` mit `tab: false`.

## Prüfen

```bash
npm test                                   # 509 Tests, inkl. Werkzeug-Registry
node tools/runtime.mjs live --check        # 15 Werkzeuge am Kanal
node tools/fitness.mjs                     # Gates
```
