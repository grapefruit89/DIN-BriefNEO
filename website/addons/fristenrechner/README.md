# Fristenrechner (§ 193 BGB)

On-Demand-Addon für rechtsnahe Fristen und Termine — offline, ohne Netz und
ohne Datumsbibliothek.

## Aktivierung

Standard: **aus**. Schalter **Fristenrechner** unter „Erweiterungen
(Plugins)“. Das Panel erscheint unten rechts (im Druck ausgeblendet).

## Reine Datumslogik

```js
import { berechneFrist, feiertage, fristSatz } from './fristenrechner.js';

berechneFrist('2026-12-23', { preset: '+14 Tage' }); // § 193 BGB angewandt
berechneFrist('2026-12-31', { preset: '+7 Tage' });  // Jahreswechsel
fristSatz('zahlungsziel', 'Mittwoch, den 23.12.2026');
```

Unterstützte Presets: `+7 Tage`, `+14 Tage`, `+30 Tage`, `+4 Wochen`,
`Monatsende`, `Nächster Werktag`; eigene `tage`/`wochen` sind möglich.

Berücksichtigt werden Wochenenden und die bundeseinheitlichen gesetzlichen
Feiertage inklusive der beweglichen Oster-Feiertage (Gauß/Spencer-Jones):
Karfreitag, Ostermontag, Christi Himmelfahrt, Pfingstmontag, Neujahr, 1. Mai,
3. Oktober, 25./26. Dezember. Fällt das Fristende auf Sa/So/Feiertag, wird es
auf den nächsten Werktag verschoben (abschaltbar über
`verschiebeAufWerktag: false`).

## Einfügen in den Brief

Vier tonfallgerechte Satzbausteine (Zahlungsziel, Antwortfrist,
Widerspruchsfrist, Kündigungsfrist) werden per Klick an der aktuellen
Cursorposition in `#text` eingefügt; ohne Selection entsteht ein neuer
`<p>`-Absatz. Das Addon löst `Events.DOCUMENT_CHANGED` aus.

Zusätzlich: `activate(ctx)`, `dispose()`, `run('berechne', { start, optionen })`,
`run('dispose')`.
