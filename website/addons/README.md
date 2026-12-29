# Addons (`website/addons/`)

Optionale Funktionen liegen ausschließlich hier — je Addon ein eigener Ordner
mit JS-Modul, CSS und README. Der Kern (`website/js/`) bleibt frei von
addon-spezifischem Markup, CSS und Zustand (AGENTS.md §1a, G6).

## Vertrag

Jedes Addon exportiert:

- `activate(ctx)` — baut sein UI, injiziert sein Stylesheet und verkabelt
  Listener/Observer. `ctx.signal` bricht sauber ab.
- `dispose()` — entfernt DOM, Stylesheet, Listener, Observer und Timer
  restlos; mehrfach aufrufbar.
- optional `run(action, arg, ctx)` für den deklarativen Dispatcher
  (`data-addon-action`).

Registrierung erfolgt in `website/js/addons.js`; Schalter und Persistenz
bleiben in `website/js/settings.js`. Ein Addon darf Kerngeometrie nur lesen,
nicht verändern.

## Bestand

| Addon | Zweck |
| :--- | :--- |
| `brieffenster/` | DIN-Lang-Umschlag-Vorschau (220 × 110 mm, Sichtfenster 90 × 45 mm) |
| `fokusmodus/` | Dimmt periphere Blattfelder beim Schreiben |
| `fristenrechner/` | Fristen nach § 193 BGB inkl. Feiertage |
| `geschaeftsangaben/` | Fußzeile nach § 35a GmbHG |
| `girocode/` | EPC069-12-GiroCode als SVG |
| `testbrief/` | Popkultur-Testbrief-Generator |
| `bezugszeichen/` | Bezugszeichenzeile — vorbereitet, inaktiv (#49), kein Rendering |
| `vorlagen/` | Brief-Vorlagen als Popover-Dropdown (#48) |
| `doctor/` | Doctor-Bericht, nur Observe (#58) |
| `debug-panel/` | Debug-Panel-Werte (Schalter „Debug-Panel“); Markup/CSS statisch im Kern, FOUC-Guard |
