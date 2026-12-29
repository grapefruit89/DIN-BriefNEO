// @ts-check
/**
 * Minimale Feld-Abstraktion. Wird bei der Migration zur vollen
 * Field-API ausgebaut. Heute: input/textarea vs. contenteditable.
 */
export const Field = {
  /** @param {Node | Element | null} el */
  isNative(el) {
    return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
  },
  /**
   * @param {Node | Element | null} el
   * @returns {string}
   */
  getValue(el) {
    if (!el) return '';
    if (Field.isNative(el)) return /** @type {HTMLInputElement | HTMLTextAreaElement} */ (el).value;
    return el.textContent || '';
  },
  /**
   * @param {Node | Element | null} el
   * @param {string} v
   */
  setValue(el, v) {
    if (!el) return;
    if (Field.isNative(el)) {
      /** @type {HTMLInputElement | HTMLTextAreaElement} */ (el).value = v;
    } else {
      el.textContent = v;
    }
  }
};

/**
 * Kanonischer Feldwert-Leser für alle Schichten: akzeptiert ein Element oder
 * eine Element-ID. Checkboxen liefern boolean, native Textfelder ihren rohen
 * `value` (Trimmen entscheidet der Aufrufer), alles andere den getrimmten
 * `textContent`. Fehlt das Feld, kommt `null`.
 * @param {string | Element | { textContent?: string | null } | null | undefined} ziel
 * @returns {string | boolean | null}
 */
export function feldWert(ziel) {
  const el = typeof ziel === 'string' ? document.getElementById(ziel) : ziel;
  if (!el) return null;
  if (el instanceof HTMLInputElement) {
    if (el.type === 'checkbox') return el.checked;
    return el.value;
  }
  if (el instanceof HTMLTextAreaElement) return el.value;
  return (/** @type {{ textContent?: string | null }} */ (el).textContent || '').trim();
}

/**
 * Mod-97-Prüfsumme einer IBAN (ISO 7064 MOD 97-10), ohne Formatprüfung.
 * Kanonische Rechnung für Addon und Werkzeug-Schicht.
 * @param {string} iban
 * @returns {boolean}
 */
export function ibanGueltig(iban) {
  const s = String(iban || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (s.length < 15 || s.length > 34) return false;
  const umgestellt = s.slice(4) + s.slice(0, 4);
  let rest = 0;
  for (const zeichen of umgestellt) {
    const wert = zeichen >= 'A' ? String(zeichen.charCodeAt(0) - 55) : zeichen;
    for (const ziffer of wert) rest = (rest * 10 + Number(ziffer)) % 97;
  }
  return rest === 1;
}
