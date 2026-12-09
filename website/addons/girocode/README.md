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
- Baut den 12-zeiligen EPC069-12-Payload (`BCD`, `002`, `1` = UTF-8, `SCT`,
  BIC, Name, IBAN, `EUR12.34`, Währung, Verwendungszweck, Referenz, Text).
- Erzeugt daraus ein `<svg>` mit `shape-rendering="crispEdges"` und 4 Modulen
  Ruhezone; Betrag und Verwendungszweck sind im Panel editierbar.

## QR-Encoder: vendored statt Eigenbau

`qrcodegen.js` ist die **unveränderte Single-File-Implementierung** von
**Project Nayuki** ([QR-Code-generator](https://www.nayuki.io/page/qr-code-generator-library),
MIT-Lizenz, Original-Lizenzheader im Kopf). Erzeugt wurde sie einmalig aus
`typescript-javascript/qrcodegen.ts` (tsc 5.9, `target ES2020`, `module ES2020`);
angehängt ist nur die ESM-Fassade:

```js
export const QrCode = qrcodegen.QrCode;
export const Ecc = QrCode.Ecc;
```

Damit gibt es **keinen Eigenbau** mehr für Reed-Solomon, Masken, Bitstrom oder
Versionswahl. Die Bibliothek deckt QR-Version 1–40 (alle 4 ECC-Stufen, alle
Segmente) ab; das frühere 106-Byte-Limit ist weg. `Ecc.MEDIUM` entspricht der
GiroCode-Empfehlung (ca. 15 % Redundanz).

**Typen:** `qrcodegen.d.ts` beschreibt die öffentliche API für `@ts-check` und
`tsc -p jsconfig.json`. Der Fremdrumpf selbst ist in `jsconfig.json` und
`biome.json` vom internen Prüflauf ausgenommen — nicht weil er ungeprüft wäre,
sondern weil eine 1:1-Vendoring-Datei nicht mit JSDoc umgeschrieben wird; die
Grenze zum Repo-Code ist über die Fassade streng typisiert.

## Reine API (DOM-frei)

```js
import { baueEpcPayload, erzeugeQrMatrix, renderQrSvg } from './girocode.js';
import { QrCode, Ecc } from './qrcodegen.js';

const payload = baueEpcPayload({
  name: 'Muster GmbH', iban: 'DE89370400440532013000',
  bic: 'COBADEFFXXX', betrag: '12,34', verwendungszweck: 'Rechnung 42'
});
const svg = renderQrSvg(erzeugeQrMatrix(payload));

// oder direkt gegen die Referenzbibliothek:
const qr = QrCode.encodeText(payload, Ecc.MEDIUM);
qr.size;                  // Module pro Kante
qr.getModule(x, y);       // true = dunkel
```

Zusätzlich: `activate(ctx)`, `dispose()`, `run('payload', daten)`,
`run('dispose')`.

## Grenzen

Nur die EPC-Felder sind begrenzt (Name ≤ 70, Verwendungszweck ≤ 140 Zeichen);
die QR-Version wählt die Bibliothek passend zur Payload-Größe. Jenseits der
QR-Grenze (2953 Byte) wirft `QrCode.encodeText` einen `RangeError`, den das
Panel anzeigt. Kein Netz, keine Library zur Laufzeit außer der vendored Datei,
kein `innerHTML`.
