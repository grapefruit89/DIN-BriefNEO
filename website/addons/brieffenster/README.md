# Brieffenster (DIN 5008)

On-Demand-Addon für die **DIN-Lang-Umschlag-Vorschau (WYSIWYG)** auf
DIN-lang-Umschläge (DL / C6/5), Form A und Form B.

## Aktivierung

Standard: **aus**. Schalter **Brieffenster (DIN)** unter „Erweiterungen
(Plugins)“. Das Stylesheet wird beim Aktivieren über
`new URL('./brieffenster.css', import.meta.url).href` injiziert und beim
Deaktivieren entfernt.

## Umschlag und Fenster

Der Umschlag liegt maßstabsgetreu über dem gefalteten Briefkopf:
**220 × 110 mm** Papier. Das Fenster sitzt **fest** im Umschlag — 20 mm links,
15 mm oben, 90 × 45 mm, 4 mm Radius (DIN 678 / C6/5) — und wandert nie. Nur
der ganze Umschlag verschiebt sich mit der Form:

| Form | Fenster absolut (Blatt) | Umschlag-Oberkante | Fenster im Umschlag |
| :--- | ---: | ---: | :--- |
| A | 20 / 28,9 mm | 13,9 mm | 20 / 15 mm · 90 × 45 mm · r 4 mm |
| B | 20 / 45,8 mm | 30,8 mm | 20 / 15 mm · 90 × 45 mm · r 4 mm |

Die Fensteroberkante ist die Anschriftfeld-Oberkante aus `base.css`
(`--geometrie-anschriftfeld-y-a/b-mm`) — nur so liegt das 45 mm hohe Feld
vollständig im Fenster. Die 17,7 mm hohe Zusatz-/Vermerkzone sitzt am oberen
Fensterrand. Das Fenster gibt Rücksendezeile, Vermerkzone und
Empfängeranschrift frei; der restliche Umschlag ist **blickdicht** (100 %
Deckkraft, SVG-Maske mit echtem 4-mm-Stanzfenster).

Gezeichnet werden eine blickdichte Papierfläche, eine angedeutete untere
Klappe, eine Frankierzone oben rechts und ein feiner Fensterrahmen mit
Innenkante. Der Umschlag passt sich dem Nachtmodus an
(`--blatt-hintergrund`).

Das Overlay ist `pointer-events: none` und wird im Druck mit
`display: none !important` vollständig ausgeblendet.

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
import { fensterGeometrie, umschlagGeometrie, pruefeFensterPassung } from './brieffenster.js';

fensterGeometrie('form-a');    // { leftMm: 20, topMm: 28.9, fensterTopMm: 15, umschlagTopMm: 13.9, radiusMm: 4, ... }
umschlagGeometrie();           // { widthMm: 220, heightMm: 110 }
pruefeFensterPassung({ blatt, rucksende, anschrift, anschriftZeilen: 8, form: 'form-b' });
```

Zusätzlich: `activate(ctx)`, `dispose()`, `run('refresh' | 'dispose')`.
