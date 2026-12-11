# Brieffenster (DIN 5008)

On-Demand-Addon für die **DIN-Lang-Umschlag-Vorschau (WYSIWYG)** auf
DIN-lang-Umschläge (DL / C6/5), Form A und Form B.

## Aktivierung

Standard: **aus**. Schalter **Brieffenster (DIN)** unter „Erweiterungen
(Plugins)“. Das Stylesheet wird beim Aktivieren über
`new URL('./brieffenster.css', import.meta.url).href` injiziert und beim
Deaktivieren entfernt.

## Umschlag und Fenster

Der Umschlag liegt maßstabsgetreu und **horizontal mittig** über dem
gefalteten Brief: **220 × 110 mm** Papier auf 210 mm Blatt, also `left:
-5 mm` mit je 5 mm Überstand. Das Fenster sitzt **fest** im Umschlag — 15 mm
oben, 90 × 45 mm, 4 mm Radius (DIN 678 / C6/5) — und wandert nie. Nur der
ganze Umschlag verschiebt sich mit der Form:

| Form | Fenster absolut (Blatt) | Umschlag-Oberkante | Umschlag links |
| :--- | ---: | ---: | ---: |
| A | 20 / 28,9 mm | 13,9 mm | −5 mm |
| B | 20 / 45,8 mm | 30,8 mm | −5 mm |

Im Umschlag sitzt das Fenster **25 mm** von der linken Kante: die 5 mm
Blattüberstand liegen vor dem Fenster, damit das 85 mm breite Anschriftfeld
(25–110 mm) vollständig sichtbar bleibt. Die 20-mm-Blattkante bleibt die
Fensterkante.

Die Fensteroberkante ist die Anschriftfeld-Oberkante aus `base.css`
(`--geometrie-anschriftfeld-y-a/b-mm`) — nur so liegt das 45 mm hohe Feld
vollständig im Fenster. Die 17,7 mm hohe Zusatz-/Vermerkzone sitzt am oberen
Fensterrand. Das Fenster gibt Rücksendezeile, Vermerkzone und
Empfängeranschrift frei; der restliche Umschlag ist **blickdicht** (100 %
Deckkraft, SVG-Maske mit echtem 4-mm-Stanzfenster).

Gezeichnet werden eine blickdichte Papierfläche, eine angedeutete untere
Klappe, ein einzelner feiner Fensterrahmen (ohne Innen-Schatten) sowie oben
rechts eine **Briefmarke** (40 × 30 mm). Die Zähnung entsteht **ohne
`<mask>`** aus Randkreisen in Papierfarbe (`.brieffenster-perf`), damit das
Motiv vollständig sichtbar bleibt. Dazu kommen Wertaufdruck `0,95 €`,
`DEUTSCHLAND` und ein **Wellenstempel** `BRIEFZENTRUM 53 · 11.12.26`. Vier
eigene, lizenzfreie Vektormotive wechseln per Klick/Tastatur und bei jedem
neuen Testbrief: Ark-Reaktor (Rot-Gold), Capsule Corp, Weißer Baum,
Klassisches Posthorn. Der Umschlag passt sich dem Nachtmodus an
(`--blatt-hintergrund`).

## Flaches DOM und Zero FOUC

`#addon-brieffenster-overlay` enthält **direkt** Fläche, Fenster, Klappe,
Briefmarke, Stempel, Rand und Badge — keinen `envelope`- oder
`frankierung`-Wrapper. Die Briefmarke ist selbst das `<svg>`-Root
(`role="button"`, `tabindex="0"`), kein Container darum.

Das Overlay wird mit `hidden` angelegt; `brieffenster.css` hält
`#addon-brieffenster-overlay[hidden] { display: none }` fest. Erst der
`load`-Event des Stylesheets entfernt `hidden`. Dadurch gibt es weder vor
noch während des Ladens einen unformatierten Kasten.

## Eingetütet-Modus

Solange das Addon aktiv ist, liegt der Brief **im** Umschlag. Die Regel hängt
ausschließlich am vorhandenen Overlay:

```css
:root:has(#addon-brieffenster-overlay:not([hidden])) din-blatt > … { visibility: hidden }
```

Damit werden alle Blattkinder außer Anschriftfeld und Overlay unsichtbar
(Layout bleibt stehen), sodass weder Blattkante noch Folgeseite unter dem
Umschlag herausschaut. Im Fenster liegt eine weiße Papierfläche hinter der
Anschrift. Der Kern bekommt **keine Klasse und kein Attribut**; `dispose()`
entfernt Overlay und Stylesheet, damit verschwindet auch die Ausblendung.
Diese Regeln gelten nur im `@media screen`; der Druck zeigt weiterhin den
vollständigen Brief, das Overlay ist dort `display: none !important`.

Das Overlay ist `pointer-events: none`; nur die Briefmarke ist klickbar
(`pointer-events: auto`).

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

fensterGeometrie('form-a');    // { leftMm: 20, topMm: 28.9, fensterTopMm: 15, fensterLeftImUmschlagMm: 25, umschlagLeftMm: -5, umschlagTopMm: 13.9, radiusMm: 4, ... }
markeSvg(0);                   // flaches SVG ohne <mask>, Zähnung als .brieffenster-perf
umschlagGeometrie();           // { widthMm: 220, heightMm: 110 }
pruefeFensterPassung({ blatt, rucksende, anschrift, anschriftZeilen: 8, form: 'form-b' });
```

Zusätzlich: `markeSvg(index)` und `stempelSvg()` für die Inline-SVGs,
`activate(ctx)`, `dispose()`, `run('refresh' | 'dispose')`.
