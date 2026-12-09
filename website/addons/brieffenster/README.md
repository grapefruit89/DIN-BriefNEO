# Brieffenster (DIN 5008)

On-Demand-Addon für den **Sichtfenster-Röntgenblick** auf DIN-lang-Umschläge
(DL / C6/5), Form A und Form B.

## Aktivierung

Standard: **aus**. Schalter **Brieffenster (DIN)** unter „Erweiterungen
(Plugins)“. Das Stylesheet wird beim Aktivieren über
`new URL('./brieffenster.css', import.meta.url).href` injiziert und beim
Deaktivieren entfernt.

## Geometrie

| Form | Fenster links | Fenster oben | Fenster |
| :--- | ---: | ---: | ---: |
| A | 20 mm | 27 mm | 90 × 45 mm |
| B | 20 mm | 45 mm | 90 × 45 mm |

Die Rücksende-Zone liegt bei 5 mm / 17,7 mm; die Trennlinie wird im Overlay
mitgezeichnet. Das Overlay ist `pointer-events: none` und wird im Druck
vollständig ausgeblendet.

## Überlauf-Prüfung

`pruefeFensterPassung()` ist DOM-frei und nimmt Rechtecke in Pixeln plus den
Blatt-Maßstab entgegen. Sie meldet, ob `#rucksendeangabe` oder
`#anschriftfeld` die Stanzkanten verlassen oder die Anschrift mehr als sieben
Zeilen hat. Im UI erscheint dann eine dezente Warn-Badge am Fensterrahmen.

Aktualisiert wird bei `input` in den Adressfeldern, per `ResizeObserver` und
bei Fenster-Resize. `dispose()` entfernt Overlay, Stylesheet, Listener und
Observer.

## API

```js
import { fensterGeometrie, pruefeFensterPassung } from './brieffenster.js';

fensterGeometrie('form-a'); // { leftMm: 20, topMm: 27, widthMm: 90, ... }
pruefeFensterPassung({ blatt, rucksende, anschrift, anschriftZeilen: 8, form: 'form-b' });
```

Zusätzlich: `activate(ctx)`, `dispose()`, `run('refresh' | 'dispose')`.
