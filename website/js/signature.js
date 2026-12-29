// @ts-check
// @adr [[ADR-JS]] {SignatureFeature}
// @guide [[din-5008-css-architektur]]

/**
 * @file signature.js — Bild-Upload, Kompression, Feinjustierung und Persistenz
 * der Unterschrift. #53: ein Upload, nur eine Stelle — der Slot im Fluss
 * zwischen Grußformel und Name. Das Bild ist Gast im Slot (Offset ±60 px,
 * Rotation ±15°, Skalierung), nie freier Overlay auf dem Blatt.
 * Kern statt Addon: Die Unterschrift gehört zum Schlussblock des Briefs;
 * ein Addon müsste Kern-DOM umbauen. Löschbar bleibt sie über Entfernen.
 */

import { deleteBlob, loadBlob, saveBlob } from './binary-storage.js';
import { Constants, notify, registriereBefehl, setzeIconText } from './core.js';

/** Typ-Referenz auf den SettingsManager (nur Typ, kein Laufzeit-Import). */
/** @typedef {import('./settings.js').SettingsManager} SettingsManager */

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Erlaubte Signatur-Bildtypen. SVG wird zusätzlich über die Dateiendung
 * akzeptiert, wenn der Browser einen leeren MIME-Type liefert (z. B. bei
 * Dateien aus manchen Dateiauswahlen oder Betriebssystem-Quellen).
 * @param {File} file
 */
export function istErlaubterSignaturtyp(file) {
  const typ = String(file?.type || '').split(';')[0].trim().toLowerCase();
  const name = String(file?.name || '').toLowerCase();
  if (typ === 'image/png' || typ === 'image/jpeg' || typ === 'image/webp' || typ === 'image/svg+xml') {
    return true;
  }
  return name.endsWith('.svg');
}

/**
 * Prüft, ob die Datei als SVG zu behandeln ist.
 * @param {File} file
 */
function istSvgDatei(file) {
  const typ = String(file?.type || '').split(';')[0].trim().toLowerCase();
  return typ === 'image/svg+xml' || String(file?.name || '').toLowerCase().endsWith('.svg');
}

/**
 * Bereinigt ein hochgeladenes SVG für die Ablage als Bild-Blob:
 *  - entfernt `<script>`-/`<foreignObject>`-Elemente, `on*`-Attribute und
 *    `javascript:`-Links,
 *  - ergänzt fehlende bzw. prozentuale width/height-Angaben aus der viewBox
 *    (Fallback 300×100), damit auch reine viewBox-SVGs nicht auf 0×0
 *    kollabieren,
 *  - stellt den SVG-Namensraum sicher.
 * Ungültiges XML oder ein Nicht-SVG-Wurzelelement liefert null.
 * @param {string} quelltext
 * @returns {string | null}
 */
export function bereinigeSignaturSvg(quelltext) {
  if (typeof quelltext !== 'string' || !quelltext.trim() || typeof DOMParser === 'undefined') return null;
  const doc = new DOMParser().parseFromString(quelltext, 'image/svg+xml');
  const wurzel = doc.documentElement;
  if (wurzel?.localName.toLowerCase() !== 'svg' || doc.getElementsByTagName('parsererror').length > 0) {
    return null;
  }

  const alle = [wurzel, ...wurzel.querySelectorAll('*')];
  for (const element of alle) {
    const tag = element.localName.toLowerCase();
    /* #61 Angriffs-Fixtures: aktive/animierte/externe Inhalte fliegen raus. */
    if (['script', 'foreignobject', 'animate', 'animatetransform', 'animatemotion', 'set', 'mpath', 'iframe', 'object', 'embed', 'link', 'meta', 'base', 'form', 'input', 'button', 'audio', 'video'].includes(tag)) {
      element.remove();
      continue;
    }
    for (const attr of [...element.attributes]) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on')) {
        element.removeAttributeNode(attr);
        continue;
      }
      if (name === 'style' || name === 'src' || name === 'poster') {
        element.removeAttributeNode(attr);
        continue;
      }
      if ((name === 'href' || name === 'xlink:href') && !/^\s*#/.test(attr.value)) {
        /* Nur interne Fragment-Referenzen (#id) bleiben; javascript:, data:,
           http(s): und externe Dateien sind Angriffs-/Trackingfläche. */
        element.removeAttributeNode(attr);
      }
    }
  }

  if (wurzel.getAttribute('xmlns') !== SVG_NS) {
    wurzel.setAttribute('xmlns', SVG_NS);
  }

  const viewBox = (wurzel.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  const hatViewBox = viewBox.length === 4 && viewBox.every(Number.isFinite) && viewBox[2] > 0 && viewBox[3] > 0;
  /** @param {string | null} wert */
  const positiveLaenge = (wert) => {
    if (typeof wert !== 'string' || wert.includes('%')) return false;
    const zahl = Number.parseFloat(wert);
    return Number.isFinite(zahl) && zahl > 0;
  };
  const fallbackBreite = hatViewBox ? viewBox[2] : 300;
  const fallbackHoehe = hatViewBox ? viewBox[3] : 100;
  if (!positiveLaenge(wurzel.getAttribute('width'))) {
    wurzel.setAttribute('width', String(fallbackBreite));
  }
  if (!positiveLaenge(wurzel.getAttribute('height'))) {
    wurzel.setAttribute('height', String(fallbackHoehe));
  }

  const serialisiert = new XMLSerializer().serializeToString(wurzel);
  return serialisiert.includes('<svg') ? serialisiert : null;
}

export class SignatureFeature {
  /**
   * @param {SettingsManager | { settings: any, updateSettings?: () => void } | null} [settingsManager]
   */
  constructor(settingsManager = null) {
    this.settingsManager = settingsManager;
    /** @type {any} */
    this.settings = settingsManager ? settingsManager.settings : {};
    this.imgElement = /** @type {HTMLImageElement | null} */ (document.getElementById('unterschriftsbild-vorschau'));
    this.uploader = /** @type {HTMLInputElement | null} */ (document.getElementById('unterschriftsbild-datei'));
    this.btnAktion = /** @type {HTMLButtonElement | null} */ (document.getElementById('btn-unterschrift-aktion'));
    
    /** @type {{offsetX: number, offsetY: number, scale: number, rot: number}} */
    this.state = { offsetX: 0, offsetY: 0, scale: 0.5, rot: 0 };

    this.bbox = document.getElementById('unterschriftsbild-box');
    this.container = document.getElementById('unterschriftsbild-container');

    // Config: Maximale Dimension für hochauflösende Druck-/PDF-Wiedergabe (< 15 KB WebP)
    this.MAX_DIM = 800;

    /** @type {string | null} */
    this.currentBlobUrl = null;
  }

  init() {
    if (!this.uploader || !this.imgElement) return;

    // Zero-Base64: Alte Base64-Signaturbilder aus Settings restlos bereinigen
    if (this.settings?.signatureImage) {
      this.settings.signatureImage = undefined;
      this.#saveSettings();
    }

    this.uploader.addEventListener('change', (e) => {
      const target = /** @type {HTMLInputElement} */ (e.target);
      const file = target?.files?.[0] ?? null;
      if (file) {
        this.processFile(file);
      }
      if (target) target.value = '';
    });

    if (this.btnAktion) {
      registriereBefehl('unterschrift-aktion', () => {
        if (this.btnAktion?.dataset.state === 'loaded') {
          this.resetImage();
        } else {
          this.uploader?.showPicker();
        }
      });
    }

    this.initWysiwyg();

    // Bild liegt als Blob in IndexedDB; der Restore ist async und erscheint nach dem Paint.
    /* Blob-Restore ist async: der Container (#unterschriftsbild-container) ist
       absolut positioniert und anfangs display:none — das CSS schliesst den
       data:image/svg-Platzhalter im src aus (sheet-common.css). Er erscheint
       mit dem Bild und verschiebt das Blatt nicht, weil er aus dem Fluss ist.
       Akzeptiert wie der Systemschrift-FOUC in font-feature.js (Befund B13:
       die Begruendung "Platz reserviert" war falsch, die Entscheidung richtig).
       Ein Ladefehler bleibt bewusst STILL (entschieden 2026-11-13): Signatur
       ist optional, Speichern meldet Fehler dagegen sichtbar (Toast). */
    void (async () => {
      const blob = await loadBlob('signature');
      if (!blob) return;
      this.#setImageFromBlob(blob);
      this.applyTransform();
      this.#updateButtonState(true);
    })();
  }

  initWysiwyg() {
    const bbox = this.bbox;
    const container = this.container;
    if (!bbox || !container) return;
    if (!bbox.hasAttribute('tabindex')) bbox.setAttribute('tabindex', '0');

    const savedState = this.settings?.signatureState || this.settings?.signature?.transform;
    if (savedState) {
      const klemme = (/** @type {unknown} */ v, /** @type {number} */ min, /** @type {number} */ max, /** @type {number} */ fallback) =>
        typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
      const istAltstand = typeof savedState.x === 'number' && typeof savedState.offsetX !== 'number';
      this.state = {
        offsetX: klemme(savedState.offsetX, -60, 60, 0),
        offsetY: klemme(savedState.offsetY, -60, 60, 0),
        scale: klemme(savedState.scale, 0.15, 2.5, 0.5),
        rot: klemme(savedState.rot, -15, 15, 0)
      };
      if (istAltstand) {
        /* Kein stiller Verlust: Größe/Drehung bleiben, die freie Position
           wird durch den Schlussblock-Anker ersetzt — einmal melden, dann
           neues Modell speichern, damit die Meldung nicht wiederkommt. */
        notify('⚠️ Unterschrift an den Schlussblock verankert — Größe und Drehung übernommen, Position bitte feinjustieren', 'info');
        this.saveState();
      }
    }
    this.applyTransform();

    /** @type {{
     *   action: string | null,
     *   startX: number, startY: number,
     *   centerX: number, centerY: number,
     *   startAngle: number, startDistance: number,
     *   pxToCqw?: number,
     *   initial: {offsetX: number, offsetY: number, scale: number, rot: number} | null
     * }} */
    const interaction = {
      action: null,
      startX: 0, startY: 0,
      centerX: 0, centerY: 0,
      startAngle: 0, startDistance: 0,
      pxToCqw: 0.125,
      initial: null
    };

    /**
     * Startet Drag/Resize/Rotate auf Container, Rahmen oder einem Anfasser.
     * preventDefault + stopPropagation verhindern, dass der Klick an das
     * darunterliegende contenteditable-Feld #text durchfaellt.
     * @param {Event} event
     */
    const startePointerInteraktion = (event) => {
      event.preventDefault();
      event.stopPropagation();
      const e = /** @type {PointerEvent} */ (event);
      bbox.focus({ preventScroll: true });
      const target = e.target instanceof Element ? e.target : bbox;
      const aktionElement = target.closest('[data-aktion]');
      interaction.action = aktionElement instanceof HTMLElement ? (aktionElement.dataset.aktion || 'drag') : 'drag';

      interaction.startX = e.clientX;
      interaction.startY = e.clientY;
      interaction.initial = { ...this.state };

      const rect = bbox.getBoundingClientRect();
      interaction.centerX = rect.left + rect.width / 2;
      interaction.centerY = rect.top + rect.height / 2;

      interaction.startAngle = Math.atan2(e.clientY - interaction.centerY, e.clientX - interaction.centerX);
      interaction.startDistance = Math.hypot(e.clientX - interaction.centerX, e.clientY - interaction.centerY);

      /* 1 CSS-Pixel = 25,4/96 mm; die Zustandswerte sind Prozent der
         Blattbreite (210mm). Viewport-unabhaengig, im Gegensatz zu cqw. */
      interaction.pxToCqw = (25.4 / 96) / 2.1;

      try {
        bbox.setPointerCapture(e.pointerId);
      } catch {
        /* synthetische/beendete Pointer: Interaktion bleibt trotzdem aktiv */
      }
    };
    container.addEventListener('pointerdown', startePointerInteraktion);
    for (const griff of container.querySelectorAll('.unterschriftsbild-griff, .unterschriftsbild-drehgriff')) {
      griff.addEventListener('pointerdown', startePointerInteraktion);
    }

    const SNAP_TARGETS = [0];
    const SNAP_TOLERANCE = 2.5;

    bbox.addEventListener('pointermove', (e) => {
      if (!interaction.action || !interaction.initial) return;
      e.preventDefault();

      if (interaction.action === 'drag') {
        /* Feinjustierung statt Freiflug: Offset relativ zum Anker, ±60 px. */
        const klemme = (/** @type {number} */ v) => Math.max(-60, Math.min(60, v));
        this.state.offsetX = klemme(interaction.initial.offsetX + (e.clientX - interaction.startX));
        this.state.offsetY = klemme(interaction.initial.offsetY + (e.clientY - interaction.startY));
      } else if (interaction.action === 'rotate') {
        const currentAngle = Math.atan2(e.clientY - interaction.centerY, e.clientX - interaction.centerX);
        const deltaRot = (currentAngle - interaction.startAngle) * (180 / Math.PI);
        const rawRot = interaction.initial.rot + deltaRot;

        // Magnetisches Snapping (CAD-Modus)
        const normalized = ((rawRot + 180) % 360 + 360) % 360 - 180;
        let snapped = rawRot;
        for (const target of SNAP_TARGETS) {
          if (Math.abs(normalized - target) <= SNAP_TOLERANCE) {
            snapped = rawRot + (target - normalized);
            break;
          }
        }
        this.state.rot = Math.max(-15, Math.min(15, snapped));
      } else if (interaction.action === 'resize') {
        const currentDist = Math.hypot(e.clientX - interaction.centerX, e.clientY - interaction.centerY);
        const scaleFactor = currentDist / (interaction.startDistance || 1);
        const newScale = interaction.initial.scale * scaleFactor;
        this.state.scale = Math.max(0.15, Math.min(2.5, newScale));
      }
      this.applyTransform();
    });

    bbox.addEventListener('pointerup', (e) => {
      if (interaction.action) {
        bbox.releasePointerCapture(e.pointerId);
        interaction.action = null;
        this.saveState();
      }
    });
    bbox.addEventListener('pointercancel', (e) => {
      if (interaction.action) {
        bbox.releasePointerCapture(e.pointerId);
        interaction.action = null;
      }
    });
  }

  applyTransform() {
    if (this.container) {
      this.container.style.setProperty('--sig-offset-x', `${this.state.offsetX}px`);
      this.container.style.setProperty('--sig-offset-y', `${this.state.offsetY}px`);
      this.container.style.setProperty('--sig-scale', `${this.state.scale}`);
      this.container.style.setProperty('--sig-rot', `${this.state.rot}deg`);
    }
  }

  #saveSettings() {
    if (this.settingsManager && typeof this.settingsManager.updateSettings === 'function') {
      this.settingsManager.updateSettings();
    }
  }

  saveState() {
    if (!this.settings) this.settings = {};
    this.settings.signatureState = { ...this.state };
    this.settings.signatureImage = undefined;
    this.#saveSettings();
  }

  /**
   * Setzt das Vorschaubild aus einem Blob und gibt die vorherige Object-URL frei.
   * @param {Blob} blob
   */
  #setImageFromBlob(blob) {
    if (this.currentBlobUrl) {
      URL.revokeObjectURL(this.currentBlobUrl);
    }
    this.currentBlobUrl = URL.createObjectURL(blob);
    if (this.imgElement) {
      this.imgElement.src = this.currentBlobUrl;
    }
    if (this.container) {
      this.container.dataset.hasImage = 'true';
    }
  }

  /**
   * Kompaktes WebP als Blob in IndexedDB (Key `signature`, siehe [[ADR-BINARY-ASSETS]]).
   * @param {File} file
   */
  async processFile(file) {
    if (file.size > 5 * 1024 * 1024) {
      notify('❌ Bild zu groß — bitte höchstens 5 MB', 'error');
      return;
    }
    if (!istErlaubterSignaturtyp(file)) {
      notify(Constants.TOASTS.SIGNATURE.DECODE_ERROR, 'error');
      return;
    }

    if (istSvgDatei(file)) {
      let text = '';
      try {
        text = await file.text();
      } catch (error) {
        console.warn('[Signature] SVG read failed:', error);
        notify(Constants.TOASTS.SIGNATURE.DECODE_ERROR, 'error');
        return;
      }
      const svg = bereinigeSignaturSvg(text);
      if (!svg) {
        notify(Constants.TOASTS.SIGNATURE.DECODE_ERROR, 'error');
        return;
      }
      try {
        /* SVG bleibt Vektor (scharf in Vorschau, Reload und PDF). Gespeichert
           wird wie bei Rasterbildern ein Blob in IndexedDB — kein Base64 im
           localStorage/Export. */
        const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
        const saved = await saveBlob('signature', blob);
        if (!saved) {
          notify(Constants.TOASTS.SIGNATURE.SAVE_ERROR, 'error');
          return;
        }
        this.#setImageFromBlob(blob);
        this.saveState();
        this.#updateButtonState(true);
      } catch (error) {
        console.warn('[Signature] SVG save failed:', error);
        notify(Constants.TOASTS.SIGNATURE.SAVE_ERROR, 'error');
      }
      return;
    }

    /** @type {ImageBitmap} */
    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
    } catch (error) {
      /* Sichtbar machen: ein nicht decodierbares Bild (z. B. HEIC vom Handy)
         scheiterte bisher nur in der Konsole - der Klick auf "laden" tat
         scheinbar nichts (gemeldet 2026-11-12). */
      console.warn('[Signature] createImageBitmap failed:', error);
      notify(Constants.TOASTS.SIGNATURE.DECODE_ERROR, 'error');
      return;
    }

    const maxDim = this.MAX_DIM || 800;
    const scale = Math.min(1, maxDim / bitmap.width, maxDim / bitmap.height);
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    /* #53/#61: Alpha ehrlich prüfen. JPG und deckende PNGs drucken sonst
       als Weiß-Kasten; warnen statt verstecken (kein Multiply-Trick). */
    try {
      const daten = ctx.getImageData(0, 0, width, height).data;
      let hatAlpha = false;
      for (let i = 3; i < daten.length; i += 16) {
        if (daten[i] < 250) { hatAlpha = true; break; }
      }
      if (!hatAlpha) {
        notify('⚠️ Bild ohne Transparenz — der Hintergrund druckt als Kasten. PNG/WebP mit Alpha ist besser.', 'info');
      }
    } catch {
      /* Alpha-Prüfung ist Beratung, kein Blocker. */
    }

    try {
      const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.82 });
      const saved = await saveBlob('signature', blob);
      if (!saved) {
        notify(Constants.TOASTS.SIGNATURE.SAVE_ERROR, 'error');
        return;
      }

      this.#setImageFromBlob(blob);
      this.saveState();
      this.#updateButtonState(true);
    } catch (error) {
      /* B107: auch dieser Pfad war still. Schlaegt die WebP-Kompression fehl,
         passierte nach dem Klick auf "laden" sichtbar nichts. */
      console.warn('[Signature] convertToBlob / save failed:', error);
      notify(Constants.TOASTS.SIGNATURE.SAVE_ERROR, 'error');
    }
  }

  /**
   * Aktualisiert den 2-Zustände-Button in der Seitenleiste.
   * @param {boolean} hasImage
   */
  #updateButtonState(hasImage) {
    if (!this.btnAktion) return;
    if (hasImage) {
      this.btnAktion.dataset.state = 'loaded';
      setzeIconText(this.btnAktion, 'i-trash', 'Unterschrift / Stempel entfernen');
    } else {
      this.btnAktion.dataset.state = 'empty';
      setzeIconText(this.btnAktion, 'i-pen', 'Unterschrift / Stempel laden');
    }
  }

  resetImage() {
    void deleteBlob('signature');

    if (this.currentBlobUrl) {
      URL.revokeObjectURL(this.currentBlobUrl);
      this.currentBlobUrl = null;
    }

    if (this.imgElement) {
      this.imgElement.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E";
    }

    if (this.container) {
      delete this.container.dataset.hasImage;
    }

    if (this.settings) {
      this.settings.signatureImage = undefined;
      this.settings.signatureState = undefined;
    }
    
    this.state = { offsetX: 0, offsetY: 0, scale: 0.5, rot: 0 };
    this.applyTransform();

    this.#updateButtonState(false);
    this.#saveSettings();
  }
}
