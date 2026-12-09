# GiroCode (EPC069-12)

On-Demand-Addon für einen **offline erzeugten GiroCode** als scharfes
Vektor-`<svg>` im Zahlungsbereich des Briefbogens.

## Aktivierung

Standard: **aus**. In den Einstellungen unter „Erweiterungen (Plugins)“ den
Schalter **GiroCode (EPC-QR)** einschalten. Der Kern lädt das Modul erst dann
(`ADDON_REGISTRY.girocode`), das Stylesheet wird vom Addon selbst injiziert.

## Was es tut

- Liest Kontoinhaber (`#fuss-firma`, sonst `#absender-name`), IBAN (`#fuss-iban`)
  und optional BIC (`#fuss-bic`) aus dem Brief.
- Validiert die IBAN über die vorhandene Mod-97-Logik (`ibanGueltig` aus dem
  Geschäftsangaben-Addon) — keine zweite Prüfkopie.
- Baut den 12-zeiligen EPC069-12-Payload (`BCD`, `002`, `1`, `SCT`, BIC, Name,
  IBAN, `EUR12.34`, Zweck, Remittance, leer, leer).
- Erzeugt eine QR-Matrix (Byte-Mode, ECC M, Version 1–6) ohne DOM und rendert
  daraus ein `<svg>` mit `shape-rendering="crispEdges"` und 4 Modulen Ruhezone.
- Betrag und Verwendungszweck sind direkt im Panel editierbar; Änderungen an
  IBAN/BIC/Name aktualisieren den Code live.

## Reine API (DOM-frei)

```js
import { baueEpcPayload, erzeugeQrMatrix, renderQrSvg } from './girocode.js';

const payload = baueEpcPayload({
  name: 'Muster GmbH', iban: 'DE89370400440532013000',
  bic: 'COBADEFFXXX', betrag: '12,34', verwendungszweck: 'Rechnung 42'
});
const svg = renderQrSvg(erzeugeQrMatrix(payload));
```

Zusätzlich: `activate(ctx)`, `dispose()`, `run('payload', daten)`,
`run('dispose')`.

## Grenzen

Der Encoder deckt Version 1–6 (ECC M) ab, also rund 106 Byte. Längere Payloads
werfen einen `RangeError`; das Panel zeigt die Meldung an. Kein Netz, keine
Library, kein `innerHTML`.
