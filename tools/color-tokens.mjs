// @ts-check
/**
 * color-tokens.mjs — Spiegel der Farb-Tokens aus `website/css/base.css`.
 *
 * Warum eine eigene Datei: `tools/contrast.mjs` rechnet im Node-Prozess, der
 * Test `Kontrast-Spiegel deckt die Tokens` laeuft im Browser. Beide brauchen
 * dieselben Zahlen — eine zweite Kopie waere eine zweite Wahrheit. Der Test
 * vergleicht diese Tabelle gegen die tatsaechlichen Token in base.css
 * (inklusive `calc()` und `light-dark()`), damit Aenderungen dort auffallen.
 *
 * Zahlen hier nur aendern, wenn base.css sich aendert.
 */

/** Tagwerte der Tokenspiegel. */
export const DAY = {
  card: [1, 0, 0],
  sidebar: [0.965, 0.005, 250],
  text: [0.15, 0.02, 250],
  muted: [0.45, 0.02, 250],
  accent: [0.4, 0.14, 260],
  anthracite: [0.2, 0.02, 250],
  white: [1, 0, 0],
  sheet: [1, 0, 0],
  tinte: [0, 0, 0],
  schwach: [0.5, 0, 0],
  statusErfolgText: [0.38, 0.12, 145],
  statusErfolgBg: [0.94, 0.04, 145],
  statusOffenText: [0.42, 0.14, 65],
  statusOffenBg: [0.95, 0.05, 65],
  statusFehlerText: [0.4, 0.18, 25],
  statusFehlerBg: [0.95, 0.05, 25],
  tone: [0.55, 0.22, 25],
  dangerText: [0.34, 0.22, 25],
};

/**
 * Nachtwerte. Flaechen rechnen aus `--nacht-basis`; der Test prueft sie bei
 * der in base.css hinterlegten Basis (0.50).
 * @param {number} basis
 */
export function night(basis) {
  return {
    card: [basis + 0.16, 0.008, 85],
    sidebar: [basis + 0.1, 0.01, 85],
    text: [0.085, 0.006, 85],
    muted: [0.155, 0.02, 85],
    accentText: [0.15, 0.1, 260],
    accent: [0.33, 0.12, 260],
    anthracite: [0.2, 0.02, 250],
    white: [1, 0, 0],
    sheet: [basis + 0.26, 0.008, 85],
    tinte: [0.09, 0.004, 85],
    schwach: [0.36, 0.006, 85],
    statusErfolgText: [0.85, 0.14, 145],
    statusErfolgBg: [0.24, 0.05, 145],
    statusOffenText: [0.88, 0.14, 65],
    statusOffenBg: [0.26, 0.06, 65],
    statusFehlerText: [0.9, 0.15, 25],
    statusFehlerBg: [0.26, 0.08, 25],
    tone: [0.33, 0.18, 25],
    dangerText: [0.1, 0.099, 25],
  };
}
