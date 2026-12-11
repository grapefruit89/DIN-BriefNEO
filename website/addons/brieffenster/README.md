# Brieffenster (DIN 5008)

On-Demand-Addon für die **DIN-Lang-Umschlag-Vorschau (WYSIWYG)** auf
DIN-lang-Umschläge (DL / C6/5), Form A und Form B.

## Aktivierung

Standard: **aus**. Schalter **Brieffenster (DIN)** unter „DIN-Brief Layout“
im Brief-Menü. Das Stylesheet wird beim Aktivieren über
`new URL('./brieffenster.css', import.meta.url).href` injiziert und beim
Deaktivieren entfernt.

## Umschlag und Fenster

Der Umschlag liegt maßstabsgetreu und **horizontal mittig** über dem
gefalteten Brief: **220 × 110 mm** Papier auf 210 mm Blatt, also `left:
-5 mm` mit je 5 mm Überstand. Seine **Unterkante liegt exakt auf Falzmarke 1**
(87 mm Form A / 105 mm Form B); das Blatt wird dafür auf genau diese Höhe
gekürzt und geclippt.

| Form | Blatthöhe bis Falz 1 | Umschlag-Oberkante | Fenster absolut (Blatt) |
| :--- | ---: | ---: | ---: |
| A | 87 mm | −23 mm | 20 / 28,9 mm · 90 × 45 mm · r 4 mm |
| B | 105 mm | −5 mm | 20 / 45,8 mm · 90 × 45 mm · r 4 mm |

Im Umschlag sitzt das Fenster **25 mm** von der linken Kante (20-mm-Blattkante
+ 5 mm Überstand); seine Oberkante liegt exakt auf der Anschriftfeld-Oberkante
(51,9 mm bei Form A, 50,8 mm bei Form B im Umschlag). Die 17,7-mm-Zusatz-/
Vermerkzone würde sonst als leerer Streifen über der Rücksendezeile stehen:
Die Zeilenabstände zwischen Rücksendezeile, Vermerk und Anschrift bleiben
im Sichtfenster **exakt identisch** mit dem offenen Briefblatt; es gibt keine
künstliche Verschiebung einzelner Felder. Der restliche
Umschlag ist **blickdicht** (100 % Deckkraft, SVG-Stanzmaske mit 4-mm-Radius).

Gezeichnet werden eine blickdichte Papierfläche, ein einzelner feiner
Fensterrahmen (ohne Innen-Schatten) sowie oben
rechts die echte **Franklin-Briefmarke** (USA 1895, 1 Cent, US Post Office)
als kompakte WebP-Datei `stamp.webp` (190 × 220 px, < 15 KB), angezeigt mit
26 × 30 mm. Daneben steht der **Wellenstempel** `BRIEFZENTRUM 53 ·
11.12.26`. Einen Klickwechsel gibt es nicht mehr; das Bild wird vor dem
Reveal des Overlays dekodiert. Der Umschlag passt sich dem Nachtmodus an
(`--blatt-hintergrund`).

## Briefmarke & Lizenz

`stamp.webp` ist die 1895er US-1-Cent-Marke „Benjamin Franklin“ (US Post
Office, **Public Domain**; Quelle: Wikimedia Commons,
`File:Benjamin Franklin2 1895 Issue-1c.jpg`). Kein Klickwechsel, keine
Fremdmotive.

## Flaches DOM und Zero FOUC

`#addon-brieffenster-overlay` enthält **direkt** Fläche, Fenster,
Briefmarke, Stempel, Rand und Badge — keinen `envelope`- oder
`frankierung`-Wrapper. Die Briefmarke ist ein einzelnes `<img>` mit
`stamp.webp`, kein Container und kein Klick-Handler darum.

Das Overlay wird mit `hidden` angelegt; `brieffenster.css` hält
`#addon-brieffenster-overlay[hidden] { display: none }` fest. Erst der
`load`-Event des Stylesheets entfernt `hidden`. Dadurch gibt es weder vor
noch während des Ladens einen unformatierten Kasten.

## Eingetütet-Modus

Solange das Addon aktiv ist, liegt der Brief **im** Umschlag. Die Regel hängt
ausschließlich am vorhandenen Overlay:

```css
:root:has(#addon-brieffenster-overlay:not([hidden])) din-blatt {
  height: 105mm;                 /* Form A: 87mm */
  overflow: clip;
  overflow-clip-margin: 30mm;    /* laesst nur den Umschlag ueber die Falzkante */
}
:root:has(#addon-brieffenster-overlay:not([hidden])) din-blatt > … { visibility: hidden }
```

Damit endet das Blatt exakt an Falzmarke 1; alles darunter ist geklippt und
unsichtbar. Der Umschlag darf mit seiner Unterkante auf der Falz und mit
seinem Überstand liegen, weil die Clip-Margin nur für ihn reicht. So schaut
weder Blattkante noch Folgeseite unter dem Umschlag heraus. Im Fenster liegt eine weiße Papierfläche hinter der
Anschrift. Der Kern bekommt **keine Klasse und kein Attribut**; `dispose()`
entfernt Overlay und Stylesheet, damit verschwindet auch die Ausblendung.
Diese Regeln gelten nur im `@media screen`; der Druck zeigt weiterhin den
vollständigen Brief, das Overlay ist dort `display: none !important`.

Das Overlay ist vollständig `pointer-events: none`; die Marke ist rein
dekorativ.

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

fensterGeometrie('form-a');    // { leftMm: 20, topMm: 28.9, fensterTopMm: 51.9, fensterLeftImUmschlagMm: 25, umschlagLeftMm: -5, umschlagTopMm: -23, blattHoeheMm: 87, radiusMm: 4, ... }
umschlagGeometrie();           // { widthMm: 220, heightMm: 110 }
pruefeFensterPassung({ blatt, rucksende, anschrift, anschriftZeilen: 8, form: 'form-b' });
```

Zusätzlich: `stempelSvg()` für den Wellenstempel, `activate(ctx)`,
`dispose()`, `run('refresh' | 'dispose')`.
