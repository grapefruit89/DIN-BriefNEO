# Fitness-Audit — Was „100 %" beweist und was nicht

> **Stand:** Audit gegen `main` `7adab99` (2026-12-29, PR #71 gemergt).
> **Art:** Erklär- und Belegbericht. Dieser Bericht ändert **keine**
> Score-Gewichte, Schwellen, Severities oder Gate-Semantik und schlägt
> solche Änderungen auch nicht vor — das wäre eine Entscheidung von Luigi.
> **Einzige Code-Korrektur im selben PR:** das `docs/STRUCTURE.md`-Template
> in `tools/fitness.mjs` nannte nicht existierende Verzeichnisse (Befund 8);
> es beschreibt jetzt das reale flache Layout. Dazu ein veralteter
> Kommentar zur Neutral-Severity (Befund 1).
> **Zeilennummern** gelten für `main` `7adab99` und verschieben sich
> nach dem Merge dieses PR (z. B. `tools/fitness.mjs:1478` → `:1489`).

## Bottom Line

„Fitness Score: 100.0 %" heißt exakt: *kein `critical`-Log und das
ungewichtete Mittel aus vier Dimensionen (Metadata, Coherence,
Conformance, Features) ist 100.* Es heißt **nicht**: „alles geprüft,
alles gut". Mehrere Prüfungen können still ausfallen, sich selbst
heilen, Treffer melden ohne zu zählen oder nur informativ sein — und
der Score bleibt trotzdem 100. Das Gate ist als Ratsche gegen bekannte
Verstöße brauchbar; als Vollständigkeitsbeweis ist es das nicht. Die
neun Befunde unten sind die Stellen, an denen ein grüner Lauf weniger
aussagt, als er klingt.

## Befunde

### 1. Score-Arithmetik: ungewichtetes Mittel, `warning`/`info` neutral, `low` unsichtbar im Erfolg

- `npm run check:full` startet 9 Jobs parallel und danach `npm test`
  sequenziell (`package.json:15`).
- Der Score ist das **ungewichtete** Mittel der vier Dimensionen
  (`tools/fitness.mjs:1212`). Eine Dimension mit wenigen Checks wiegt
  genauso viel wie eine mit Hunderten; innerhalb einer Dimension zählt
  jeder Check gleich, egal wie wichtig.
- Bestanden ist der Lauf genau dann, wenn kein `critical`-Log existiert
  **und** der Score ≥ 100 ist (`tools/fitness.mjs:1213`, `:1502`).
  Weil der Score bei 100 gedeckelt ist, heißt ≥ 100 praktisch = 100:
  jeder gezählte Fehlschlag in irgendeiner Dimension macht den Lauf rot.
- `warning`/`info` sind neutral (`NEUTRAL_SEVERITIES`,
  `tools/fitness.mjs:239`): Treffer werden gemeldet, aber aus dem
  Nenner entfernt (`:1162`), blockieren also nie. Feinheit: Eine
  neutrale Regel **ohne** Treffer zählt dagegen als bestanden im Nenner
  (`:497-499`) — der alte Kommentar „zählen auch nicht in den Nenner"
  war so pauschal falsch und ist in diesem PR präzisiert.
- `low`-Logs (z. B. Doku > 400 Zeilen, `:1054`; Taxonomie-Skip, `:724`)
  senken den Score nicht und blockieren nicht. Im Quiet-Erfolgsfall
  werden nur neutrale Hinweise ausgegeben (`:1623-1629`) — ein
  `low`-Log ist dann **unsichtbar**, obwohl der Lauf Erfolg meldet.

**Gegenbeispiel:** Eine Doku-Datei mit 401 Zeilen plus ein übersprungener
Taxonomie-Check erzeugen zwei `low`-Logs; `node tools/fitness.mjs -q`
meldet trotzdem `100.0 %`. Das Suffix `(clean)` erscheint im aktuellen
Repo nicht, weil zwei neutrale Dauerhinweise existieren und ausgegeben
werden — die `low`-Logs bleiben daneben trotzdem unsichtbar.

### 2. Selbstheilung: Das Gate repariert, statt Drift zu melden

- `fitness.mjs` regeneriert `docs/STRUCTURE.md` **vor** der
  Reconciliation (`tools/fitness.mjs:1478` vor `:1480`). Der
  Freshness-Check auf den Stand-Hash (`:1062-1073`) prüft danach eine
  Datei, die der Lauf gerade selbst geschrieben hat — er kann im
  Normalpfad gar nicht fehlschlagen. Drift zwischen committeter
  `STRUCTURE.md` und Template wird still überschrieben statt rot zu
  werden; sichtbar wird sie nur als unerwartetes Git-Diff nach dem Lauf.
- `npm run docs:tests` (`package.json:26`) ruft `content.mjs tests`
  **ohne** `--check` auf und schreibt das Test-Dossier neu
  (`tools/content.mjs:862-871`: ohne `CHECK` wird geschrieben, nicht
  verglichen). `check:full`/`check:fast` enthalten `docs:tests` — ein
  veraltetes Dossier macht den Lauf also nicht rot, es wird ersetzt.

**Gegenbeispiel:** `docs/STRUCTURE.md` von Hand verfälschen, dann
`node tools/fitness.mjs -q` — Exit 0, Datei wieder korrekt, kein Hinweis.

### 3. Gemeldete, aber nicht gezählte Verstöße

- Ein ungültiger Relationstyp im Frontmatter erzeugt ein `high`-Log
  (`tools/fitness.mjs:1083-1090`), aber wenn das Ziel existiert, zählt
  die Relation trotzdem als bestanden (`linksPassed++`, `:1092-1093`).
  Der Coherence-Score bleibt 100; das `high`-Log blockiert nicht
  (nur `critical` und Score < 100 tun das, Befund 1) und ist im
  Quiet-Erfolg unsichtbar.
- Der Taxonomie-Check ist **fail-open**: Wirft er eine Exception, wird
  ein `low`-Log geschrieben, die Verstoßliste geleert (`:720-728`) und
  der Check anschließend als bestanden gezählt (`:729-730`).

**Gegenbeispiel:** `relations: [{type: quatsch, target: existierende-datei}]`
→ `high`-Log, Coherence 100 %, Lauf grün und quiet.

### 4. Stille Lücken in den Antipattern-Schichten

- Die Schichten `web` und `project` werden als **optional** geladen
  (`tools/fitness.mjs:229-232` mit `isOptional=true`, `:140-142`):
  Fehlt eine Schicht, lädt das Gate selbst still mit weniger Regeln
  weiter — ohne Warnung, ohne Score-Abzug. Nur `base.json` ist Pflicht
  (`:225`). Ob der Lauf insgesamt grün bleibt, entscheidet aber ein
  anderes Gate (siehe Gegenbeispiel).
- Regel **P25** (`tools/antipatterns/project.json:418`, `severity:
  critical`) hat ein leeres Pattern (`"pattern": ""`) und ist als
  `check: "review"` deklariert, also als **manuelle Prüfung** — kein
  automatischer Check. Leere Patterns werden nie geprüft
  (`tools/fitness.mjs:477`: `else if (rule.pattern)`), die Regel zählt
  aber als geprüft und bestanden (`:495-499`). Ein kritisches Verbot,
  das strukturell nie feuern kann, erhöht den Nenner der bestandenen
  Regeln.
- Der Custom-Check **A38** (`tools/fitness.mjs:242`) hängt an der
  Regel-ID `A38` — eine solche Regel existiert in keiner der drei
  JSON-Schichten (dort gibt es nur `catalog_ref: ["A38"]`, z. B. P2).
  Der Code ist tot; die eigentliche A38-Durchsetzung liegt in
  `tools/laws.mjs` (Isolation-Sonde), nicht hier.

**Gegenbeispiel (live geprüft):** `tools/antipatterns/project.json`
umbenennen → Lauf endet mit **Exit 1**, weil das Wegweiser-Gate die
Datei vermisst; die optionale Schicht allein hätte ihn nicht gestoppt.
`tools/antipatterns/web.json` umbenennen → Lauf bleibt **grün**, aber
die Gesetzes-Abdeckung fällt sichtbar auf **38/43**.

### 5. Korpus: 80 Fälle, 7 durchsetzbar

Von 80 Fällen in `test/corpus/address-cases.json` werden 69 übersprungen
(nur Parser-Erwartungen, Parser ist entfallen; `test/corpus/run.js:40-48`),
4 sind `known_fail` (`:63-67`, Exit bleibt 0) und nur **7** sind echte,
durchsetzbare Anrede-Checks. „Korpus-Gate grün" beweist also 7 Fälle,
nicht 80. Die Zahl steht ehrlich in der Ausgabe (`7 ok, 0 fail,
4 known, 69 skipped`, `:89`), geht aber in der Kurzform „Korpus grün"
verloren.

### 6. Kontrast: Nacht-Override nur informativ, Tint-Luminanz ohne Linearisierung

- Tag und Nacht-Default (`--nacht-basis: 0.50`) müssen AA erfüllen;
  der Override-Bereich 0.38–0.46 (und bis 0.68) wird nur ausgegeben
  und ist ohne `--all` kein Fehler (`tools/contrast.mjs:9-11`,
  `:186-194`, `:201-206`). Wer dunkler dimmt als der Default, kann
  unter AA fallen, ohne dass das Gate rot wird — bewusste Politik,
  aber eben kein AA-Beweis für den ganzen Reglerbereich.
- Die Tint-Prüfung (getönte Vorschlagszeilen) rechnet die Luminanz
  falsch: `oklchZuSrgb` liefert gamma-kodierte sRGB-Werte
  (`tools/contrast.mjs:140-143`), `srgbLuminanz` gewichtet sie aber
  direkt, ohne vorher zu linearisieren (`:150-152`), während
  `luminance()` für die Hauptpaare korrekt linear rechnet (`:36-49`).
  Das Mischen des Hintergrunds als Alpha-Blend im gamma-kodierten Raum
  (`:146-148`, `:167`) ist dagegen **kein** Fehler — es entspricht dem
  Alpha-Compositing des Browsers. Der echte Fehler ist allein die
  fehlende Linearisierung vor der Luminanz. Korrekt gerechnet fällt
  der Tint-Kontrast am Tag von **6,75 auf 5,95** und in der Nacht von
  **10,05 auf 4,76** — die ausgegebenen Tint-Verhältnisse sind damit
  systematisch zu günstig, keine WCAG-Werte.
- Ortston 0 ist ausgeschlossen (`:157`: `nummer > 0`); geprüft werden
  nur die Töne 1..n. Ob Ton 0 real vorkommt, entscheidet die CSS —
  das Gate deckt ihn jedenfalls nicht ab.

### 7. Browser-Gates: Skip = Exit 0, leere Messung = bestanden

- Blatt-Scroll- und Sidebar-Budget-Gate beenden sich bei fehlendem
  Browser, Launch-Fehler oder fehlender Seite mit `SKIP` und
  **Exit 0** (`tools/blatt-scroll.mjs:31-53`,
  `tools/seitenleisten-budget.mjs:43-65`). In `check:full` zählt das
  als bestandener Job. Für diese beiden Gates sind G1/G2/G7 auf einer
  Maschine ohne Chromium damit ungemessen grün. Dass ganz `check:full`
  ohne Browser grün durchläuft, ist damit **nicht** belegt — belegt ist
  nur der Skip-Exit-0 von Blatt- und Sidebar-Gate.
- Die Sidebar-Messung überspringt `null`-Ergebnisse still
  (`tools/seitenleisten-budget.mjs:102-103`: `if (!m) continue;`).
  **Hypothese (aus dem Code abgeleitet, nicht durchgespielt):** Fehlt
  `#seitenleiste` in allen Modi/Viewports, ist `ergebnisse` leer,
  `verletzt` leer — Exit 0 ohne eine einzige Messung (`:130`, `:155`).
- Der Test-Runner wertet `failed === 0` als Erfolg
  (`tools/runtime.mjs:484`); ein Lauf mit `total: 0` (kein einziger
  Test ausgeführt) bestünde damit ebenfalls. Auch das ist aus dem Code
  abgeleitet, nicht live durchgespielt.

**Gegenbeispiel:** Blatt- oder Sidebar-Gate ohne installierten Browser
starten — `SKIP`, Exit 0, nichts gemessen. (Ein früher hier genanntes
`npm test -- --filter`-Beispiel war falsch: Das Argument geht an den
Korpus-Runner am Ende der Kette, nicht an den Test-Runner.)

### 8. Generierte Struktur beschrieb ein Repo, das es nicht gibt (in diesem PR gefixt)

Das Template in `generateStructureMap` (`tools/fitness.mjs`, bisher
`:1415-1436`) listete Verzeichnisse, die nicht existieren:
`tools/runtime/`, `tools/measure/`, `tools/fitness/`, `tools/laws/`,
`tools/content/`, `tools/oneoff/`, `docs/fonts/`, `docs/addons/`,
`docs/audit/`. Real ist das Layout flach: `tools/runtime.mjs`,
`tools/measure.mjs`, `tools/fitness.mjs`, `tools/laws.mjs`,
`tools/content.mjs` usw. als Einzeldateien; unter `docs/` existieren
`css/`, `js/`, `data/`, `norm/`, `meta/`, `archive/`. Weil das Gate die
Datei selbst regeneriert (Befund 2), stand die falsche Struktur
dauerhaft in `docs/STRUCTURE.md`, ohne je aufzufallen. Dieser PR
korrigiert Template und regenerierte `STRUCTURE.md` auf das reale
Layout — reine Beschreibungskorrektur, keine Semantikänderung.

### 9. Veraltete Doku-Aussagen rund um die Gates

- Mehrere Dokumente verweisen noch auf `tools/build_db.js` (z. B.
  `docs/norm/glossary.md:54`, `docs/meta/SEMANTIC-ANCHORS.md:42`,
  `map.md` Verzeichnis-Inventar) — die Datei existiert nicht mehr,
  der Einstieg ist `tools/fitness.mjs`. (Historische Treffer in
  `docs/archive/` und datierten Chroniken sind davon ausgenommen.)
- „43/43 A-Gesetze abgedeckt" (`docs/meta/tooling-overview.md:84`,
  `docs/meta/HANDOFF.md:76`) ist eine **Info-Ausgabe**, kein Gate:
  `tools/laws.mjs:1659-1661` druckt die Abdeckung nur; rot wird der
  Lauf allein bei `violations` (`:1650-1655`). Fiele die Abdeckung auf
  40/43 ohne neue Verletzung, bliebe alles grün.
- `check:full` ist nicht „full": Der Fixture-Check
  (`tools/fixture.mjs --check`, `package.json:17`) läuft nur in CI
  (`.github/workflows/fitness.yml:56`), nicht in `check:full`.
- `npm run docs:index` (`package.json:23`) ist ein Alias auf
  `node tools/fitness.mjs -q` — identisch zu `check:fitness` (`:22`),
  nicht der Docs-Index-Check (`docs-index`, `:29`, mit Bindestrich).
  Wer `docs:index` für einen Index-Check hält, prüft in Wahrheit
  zweimal Fitness und nie den Index.

## Ehrliche Lücken dieses Audits

- Geprüft wurde statisch am Code von `7adab99`; die Gegenbeispiele sind
  aus dem Code abgeleitet, nicht alle einzeln live durchgespielt
  (Ausnahme: der Fitness-Lauf in der PR-Beschreibung).
- Nicht auditiert: Inhalt und Trefferqualität der einzelnen
  Antipattern-Regexe, die FOUC-Matrix (`tools/fuzz-fouc.mjs`), Biome,
  die Laws-Sonden im Detail und die CI-Konfiguration über Befund 9
  hinaus.
- Ob die beschriebenen Verhaltensweisen (neutrale Severities,
  Skip-Exit-0, informativer Nacht-Override) gewollte Politik oder
  Versehen sind, entscheidet dieser Bericht nicht. Er macht nur
  sichtbar, was ein grüner Lauf jeweils **nicht** beweist.

## Was dieser PR tut — und was nicht

- **Tut:** diesen Bericht ablegen; das `STRUCTURE.md`-Template auf das
  reale flache Layout korrigieren (inkl. regenerierter
  `docs/STRUCTURE.md`); einen veralteten Neutral-Severity-Kommentar
  präzisieren.
- **Tut nicht:** Gewichte, Schwellen, Severities oder Gate-Semantik
  ändern oder vorschlagen. Jede solche Änderung braucht eine
  ausdrückliche Entscheidung von Luigi und einen eigenen PR.
