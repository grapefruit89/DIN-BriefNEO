# Addon: Bezugszeichenzeile — vorbereitet, inaktiv (#49)

**Status:** angelegt, **nicht scharf geschaltet**. Nutzer-Entscheidung
2026-12-23: „Können wir im Code anlegen, aber nicht auf dem Brief scharf
schalten — das hat in einem privaten Brief nichts zu suchen!"

Inaktiv heißt hier beweisbar:

- kein Element auf dem Blatt, kein Schalter in der Seitenleiste,
- `activate()` baut nichts, lädt kein Stylesheet, setzt kein Attribut,
- kein Einfluss auf Umbruch, Seitenzahl, Druck oder Export,
- Schema v5 und Export/Import unverändert.

## Was vorbereitet ist

| Teil | Inhalt |
| :--- | :--- |
| `bezugszeichen.js` | Datenmodell `FELDER` (Ihr Zeichen / Unser Zeichen / Ihr Schreiben vom / Datum), `GEOMETRIE_MM`, reine Funktion `normalisiereBezugszeichen`, leerer Addon-Vertrag `activate`/`dispose`, `AKTIV = false` |
| `bezugszeichen.css` | Geometrie der Zeile an den Kern-Tokens — wird nirgends geladen |

## Was bewusst fehlt

- **Kein Rendering, keine UI.** Aktivierung ist eine spätere ausdrückliche
  Nutzer-Entscheidung (G6: vorbereitet heißt nicht eingeschaltet).
- **Keine Schema-Aufnahme.** Die Feld-IDs leben nur im Addon-Namensraum.
  Ob und wie sie in Schema/Export/Import und die Agenten-API kommen,
  entscheidet die Aktivierung — nicht diese Vorbereitung. Sonst änderte
  ein ruhendes Addon das Exportformat aller Briefe.

## Spurlos löschen

Ordner `website/addons/bezugszeichen/` löschen und die eine
Registrierungszeile `bezugszeichen` in `website/js/addons.js` entfernen.
Blatt, Druck und Export bleiben identisch — sie waren es schon vorher.
