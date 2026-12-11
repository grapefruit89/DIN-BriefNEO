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
Rücksendezeile und Vermerk rücken deshalb im Umschlag-Modus visuell an die
Feldoberkante, die Anschriftzeilen behalten ihre DIN-Position. Der restliche
Umschlag ist **blickdicht** (100 % Deckkraft, SVG-Stanzmaske mit 4-mm-Radius).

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
