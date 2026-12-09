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
