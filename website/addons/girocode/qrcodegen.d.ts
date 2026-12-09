/* Type-Fassade fuer die vendored Nayuki-Bibliothek (MIT, siehe qrcodegen.js).
 * Die Implementierung bleibt unveraendert; diese Datei beschreibt nur die
 * oeffentliche API fuer `tsc -p jsconfig.json` und @ts-check-Konsumenten. */

export class QrCode {
  static encodeText(text: string, ecl: QrCode.Ecc): QrCode;
  static encodeBinary(data: readonly number[], ecl: QrCode.Ecc): QrCode;
  static encodeSegments(
    segs: readonly QrSegment[],
    ecl: QrCode.Ecc,
    minVersion?: number,
    maxVersion?: number,
    mask?: number,
    boostEcl?: boolean
  ): QrCode;
  readonly version: number;
  readonly size: number;
  readonly errorCorrectionLevel: QrCode.Ecc;
  readonly mask: number;
  readonly segments: readonly QrSegment[];
  getModule(x: number, y: number): boolean;
}

export namespace QrCode {
  class Ecc {
    static readonly LOW: Ecc;
    static readonly MEDIUM: Ecc;
    static readonly QUARTILE: Ecc;
    static readonly HIGH: Ecc;
    readonly ordinal: number;
    readonly formatBits: number;
  }
}

export class QrSegment {
  static makeBytes(data: readonly number[]): QrSegment;
  static makeNumeric(digits: string): QrSegment;
  static makeAlphanumeric(text: string): QrSegment;
  static makeSegments(text: string): QrSegment[];
  static makeEci(assignVal: number): QrSegment;
  static isAlphanumeric(text: string): boolean;
  static isNumeric(text: string): boolean;
  readonly mode: QrSegment.Mode;
  readonly numChars: number;
  readonly bitData: readonly boolean[];
  static getTotalBits(segs: readonly QrSegment[], version: number): number;
}

export namespace QrSegment {
  class Mode {
    static readonly NUMERIC: Mode;
    static readonly ALPHANUMERIC: Mode;
    static readonly BYTE: Mode;
    static readonly KANJI: Mode;
    static readonly ECI: Mode;
    readonly modeBits: number;
    numCharCountBits(ver: number): number;
  }
}

export const Ecc: typeof QrCode.Ecc;
