# Änderungen

Versionen sind Daten im Format `JJ.MM.TT` (CalVer): Die Version sagt,
von wann der Stand ist. Einträge stehen in Nutzer-Sprache, neueste zuerst.

## [26.12.29] – 2026-12-29

### Neu

- Mobil-Hinweis: Auf schmalen Bildschirmen erklärt die App kurz, dass sie
  für den Monitor gebaut ist — schließbar, ohne etwas zu blockieren.
- Installierbar in Chromium: Manifest und Icon geben der App ein eigenes
  Fenster. Kein Service Worker, also kein Offline-Versprechen: Ohne Netz
  startet sie nur, wenn der Browser die Dateien noch im Cache hat.

### Geändert

- Versionsnummern sind jetzt Daten (`JJ.MM.TT`) statt `4.2.0`.
  Einzige Quelle ist `package.json`; ein Test macht Drift rot.

## [26.12.24] – 2026-12-24

### Geändert

- Warmes Papier statt kaltem Grau, flachere Seitenleiste, klarere
  Hierarchie; Nachtansicht unverändert.

### Behoben

- Grußformel, Unterschriftsraum und gedruckter Name bleiben beim
  Seitenumbruch eine Einheit und reißen nicht mehr auseinander.

## Frühere Stände

Vor dem 24.12.2026 lief das Projekt unter der Versionsnummer `4.2.0`
(Tag `v4.2.0`). Einzelne Änderungen aus dieser Zeit stehen im
[Decision-Log](docs/meta/DECISION-LOG.md), nicht hier — nachträglich
erfundene Release-Notizen wären schlechter als ehrlich grobe.
