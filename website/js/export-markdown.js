// @ts-check
// @adr [[ADR-JS]]

/**
 * @file export-markdown.js — Brief als Markdown-Datei (.md).
 *
 * Warum: Druck/PDF und `.json` sind die einzigen Ausgabeformen. Wer den Brief
 * in einer Mail oder einem Textprogramm braucht, musste den Text bisher von
 * Hand markieren. `.txt` bringt gegenüber Druck keinen eigenen Wert (derselbe
 * reine Text ohne Struktur), `.md` schon — Überschriften, Absätze, Zitate.
 *
 * Invarianten:
 * 1. Keine zweite Wahrheit: gelesen wird derselbe Draft, den `collectDraft()`
 *    liefert (die IDs der Felder, keine DOM-Abfrage hier).
 * 2. Reine Funktion (`briefAlsMarkdown`) + eine dünne Download-Hülle; der Test
 *    prüft die Funktion, nicht den Browser-Dialog.
 * 3. Kein neuer Zustand, kein Netz: `Blob` + `URL.createObjectURL`.
 */

/**
 * @typedef {Record<string, string | boolean>} DraftMap
 */

const MONATE = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember'
];

/**
 * Wandelt den Rich-Text des Briefkerns in Markdown.
 * Unterstützt genau das, was der Editor erzeugen kann: Absätze, Zeilenumbrüche,
 * fett, kursiv, durchgestrichen, Zitate und Aufzählungen.
 * @param {string} html
 * @returns {string}
 */
export function richTextAlsMarkdown(html) {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');

  /** @param {Node} knoten @returns {string} */
  const inline = (knoten) => {
    let text = '';
    for (const kind of knoten.childNodes) {
      if (kind.nodeType === Node.TEXT_NODE) {
        text += kind.textContent ?? '';
        continue;
      }
      if (!(kind instanceof HTMLElement)) continue;
      const tag = kind.tagName.toLowerCase();
      if (tag === 'br') {
        text += '  \n';
        continue;
      }
      const innen = inline(kind);
      if (tag === 'b' || tag === 'strong') text += innen.trim() ? `**${innen}**` : innen;
      else if (tag === 'i' || tag === 'em') text += innen.trim() ? `*${innen}*` : innen;
      else if (tag === 's' || tag === 'del' || tag === 'strike') text += innen.trim() ? `~~${innen}~~` : innen;
      else text += innen;
    }
    return text;
  };

  /** @type {string[]} */
  const bloecke = [];
  /** @param {Node} knoten */
  const block = (knoten) => {
    if (knoten.nodeType === Node.TEXT_NODE) {
      const roh = (knoten.textContent ?? '').trim();
      if (roh) bloecke.push(roh);
      return;
    }
    if (!(knoten instanceof HTMLElement)) return;
    const tag = knoten.tagName.toLowerCase();
    if (tag === 'blockquote') {
      const innen = inline(knoten).trim();
      if (innen) {
        bloecke.push(
          innen
            .split('\n')
            .map((zeile) => `> ${zeile}`.trimEnd())
            .join('\n')
        );
      }
      return;
    }
    if (tag === 'ul' || tag === 'ol') {
      const eintraege = [...knoten.querySelectorAll('li')].map((li) => inline(li).trim()).filter(Boolean);
      if (eintraege.length) bloecke.push(eintraege.map((e) => `- ${e}`).join('\n'));
      return;
    }
    if (tag === 'p' || tag === 'div') {
      const innen = inline(knoten).trim();
      if (innen) bloecke.push(innen);
      return;
    }
    for (const kind of knoten.childNodes) block(kind);
  };

  for (const kind of doc.body.childNodes) block(kind);
  return bloecke.filter(Boolean).join('\n\n');
}

/**
 * Baut die Markdown-Fassung des Briefes aus dem Draft.
 * @param {DraftMap} draft
 * @returns {string}
 */
export function briefAlsMarkdown(draft) {
  const text = (/** @type {string} */ id) => {
    const wert = draft[id];
    return typeof wert === 'string' ? wert.trim() : '';
  };

  /** @type {string[]} */
  const teile = [];
  const betreff = text('betreff').replace(/\s*\n\s*/g, ' ');
  teile.push(`# ${betreff || 'Brief'}`);

  const empfaenger = ['empfaenger-firma', 'empfaenger-name', 'empfaenger-strasse', 'empfaenger-ort']
    .map(text)
    .filter(Boolean);
  if (empfaenger.length) teile.push(empfaenger.join('  \n'));

  const ort = text('abschluss-ort') || text('ort');
  const datum = text('datum');
  if (ort || datum) teile.push([ort, datum].filter(Boolean).join(', '));

  const anrede = text('anrede');
  if (anrede) teile.push(anrede);

  const kern = richTextAlsMarkdown(text('text'));
  if (kern) teile.push(kern);

  const gruss = text('grussformel');
  if (gruss) teile.push(gruss);

  const name = text('absender-name');
  if (name) teile.push(name);

  const anlagen = text('anlagen-angabe')
    .split(/\r?\n/)
    .map((z) => z.trim())
    .filter(Boolean);
  if (anlagen.length) {
    teile.push(['**Anlagen**', ...anlagen.map((a) => `- ${a}`)].join('\n'));
  }

  return `${teile.filter(Boolean).join('\n\n')}\n`;
}

/**
 * Dateiname aus dem Datum: `brief-2026-12-07.md`.
 * @param {string} datumText z. B. „7. Dezember 2026"
 * @returns {string}
 */
export function markdownDateiname(datumText) {
  const treffer = String(datumText || '').match(/(\d{1,2})\.\s*([A-Za-zÄÖÜäöüß]+)\s+(\d{4})/);
  if (!treffer) return 'brief.md';
  const monat = MONATE.findIndex((m) => m.toLowerCase() === treffer[2].toLowerCase()) + 1;
  if (!monat) return 'brief.md';
  const tag = String(treffer[1]).padStart(2, '0');
  return `brief-${treffer[3]}-${String(monat).padStart(2, '0')}-${tag}.md`;
}

/**
 * Lädt den Brief als `.md` herunter. Kein Zustand, kein Netz.
 * @param {DraftMap} draft
 * @returns {boolean} false, wenn kein Download möglich war
 */
export function exportiereMarkdown(draft) {
  try {
    const inhalt = briefAlsMarkdown(draft);
    const name = markdownDateiname(typeof draft.datum === 'string' ? draft.datum : '');
    const blob = new Blob([inhalt], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anker = document.createElement('a');
    anker.href = url;
    anker.download = name;
    anker.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch (fehler) {
    console.error('[Markdown-Export] fehlgeschlagen:', fehler);
    return false;
  }
}
