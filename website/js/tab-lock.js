// @ts-check
// @adr [[ADR-JS]]

/**
 * @file tab-lock.js — genau ein Tab pro Browserprofil (B81).
 *
 * Warum: Zwei Tabs desselben Briefs überschreiben sich. Das `storage`-Event
 * warnt zwar („Der Brief wurde in einem anderen Tab aktualisiert."), aber wenn
 * beide tippen, gewinnt der letzte Speichervorgang. Nutzerentscheidung
 * 2026-11-22: den zweiten Tab **sperren**, nicht den Konflikt dokumentieren.
 *
 * Mechanik (nativ, keine Bibliothek):
 * 1. `navigator.locks.request('briefneo-tab-lock', { mode: 'exclusive' })` —
 *    der Browser räumt die Sperre beim Schließen des Tabs selbst auf, kein
 *    Heartbeat, kein Polling.
 * 2. Wer die Sperre nicht bekommt, sieht ein `<dialog>`-Overlay statt der
 *    Arbeitsfläche (showModal macht den Rest inert).
 * 3. „Hier übernehmen" schickt über einen `BroadcastChannel` eine Anfrage; der
 *    haltende Tab gibt frei und zeigt dasselbe Overlay. Danach hält der andere.
 *
 * Grenze: Sperren gelten pro Origin. Dev-Server (127.0.0.1:8088) und
 * Produktions-Domain sind verschiedene Origins und stören sich nicht.
 */

const SPERRE = 'briefneo-tab-lock';
const KANAL = 'briefneo-tabs';

/**
 * Bindet die Tab-Sperre. Ohne Web Locks (oder ohne Dialog im DOM): nichts.
 * @returns {void}
 */
export function initTabLock() {
  const dialog = /** @type {HTMLDialogElement | null} */ (document.getElementById('tab-sperre'));
  const knopf = /** @type {HTMLButtonElement | null} */ (document.getElementById('tab-uebernehmen'));
  if (!(dialog instanceof HTMLDialogElement) || typeof navigator === 'undefined' || !('locks' in navigator)) {
    return;
  }

  const kanal = typeof BroadcastChannel === 'function' ? new BroadcastChannel(KANAL) : null;
  /** @type {null | (() => void)} */
  let freigeben = null;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let anzeigeTimer = null;

  const zeige = () => {
    if (anzeigeTimer !== null) return;
    /* Kurz warten: der erste Tab bekommt die Sperre in derselben Task, ein
       Aufblitzen des Overlays wäre nur Flackern. */
    anzeigeTimer = setTimeout(() => {
      anzeigeTimer = null;
      if (!dialog.open) dialog.showModal();
    }, 250);
  };

  const verstecke = () => {
    if (anzeigeTimer !== null) {
      clearTimeout(anzeigeTimer);
      anzeigeTimer = null;
    }
    if (dialog.open) dialog.close();
  };

  /** @type {() => void} */
  const halte = () => {
    zeige();
    navigator.locks
      .request(SPERRE, { mode: 'exclusive' }, () => {
        verstecke();
        return new Promise((resolve) => {
          freigeben = () => {
            freigeben = null;
            resolve(undefined);
          };
        });
      })
      .then(() => {
        /* Sperre abgegeben (Übergabe oder Tab zu): wieder anstellen. */
        halte();
      });
  };

  halte();

  kanal?.addEventListener('message', (ereignis) => {
    const daten = /** @type {{ typ?: string }} */ (ereignis.data || {});
    if (daten.typ === 'anfrage' && freigeben) freigeben();
  });

  knopf?.addEventListener('click', () => kanal?.postMessage({ typ: 'anfrage' }));
}
