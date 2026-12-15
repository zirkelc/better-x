import { CLASS_PREFIX, SELECTORS } from '../../utils/constants';
import { getMirrorRange } from './composer';
import { editTextareaSelection, type TextEdit } from './editor-text';

const TOOLBAR_CLASS = `${CLASS_PREFIX}-format-toolbar`;
const FORMAT_BTN_CLASS = `${CLASS_PREFIX}-format-btn`;

/**
 * Zero-width non-joiner. Placed right after the dot of a domain, it stops X
 * from turning the domain into a link while the text looks unchanged.
 */
const ZWNJ = '\u200C';

/** A dot between a letter or digit and a following letter, e.g. `foo.ai`. */
const DOMAIN_DOT_PATTERN = /(?<=[\p{L}\p{N}])\.(?=\p{L})/gu;

/** A dot followed by the zero-width non-joiner that unlinks it. */
const UNLINKED_DOT_PATTERN = new RegExp(`\\.${ZWNJ}`, 'g');

/** Material Design "link_off" icon. */
const UNLINK_ICON_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 7h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1 0 1.43-.98 2.63-2.31 2.98l1.46 1.46C20.88 15.61 22 13.95 22 12c0-2.76-2.24-5-5-5zm-1 4h-2.19l2 2H16zM2 4.27l3.11 3.11C3.29 8.12 2 9.91 2 12c0 2.76 2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1 0-1.59 1.21-2.9 2.76-3.07L8.73 11H8v2h2.73L13 15.27V17h1.73l4.01 4L20 19.74 3.27 3 2 4.27z"/></svg>';

/** Convert a character to Mathematical Monospace Unicode. */
function toMonospace(char: string): string {
  const code = char.charCodeAt(0);
  if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d670 + code - 65);
  if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d68a + code - 97);
  if (code >= 48 && code <= 57) return String.fromCodePoint(0x1d7f6 + code - 48);
  return char;
}

/** Convert a Mathematical Monospace character back to regular ASCII. */
function fromMonospace(char: string): string {
  const code = char.codePointAt(0);
  if (code === undefined) return char;
  if (code >= 0x1d670 && code <= 0x1d689) return String.fromCharCode(65 + code - 0x1d670);
  if (code >= 0x1d68a && code <= 0x1d6a3) return String.fromCharCode(97 + code - 0x1d68a);
  if (code >= 0x1d7f6 && code <= 0x1d7ff) return String.fromCharCode(48 + code - 0x1d7f6);
  return char;
}

/** One edit per character that `convert` changes. */
function charEdits(
  text: string,
  convert: (char: string) => string,
): Array<TextEdit> {
  const edits: Array<TextEdit> = [];
  let offset = 0;
  for (const char of text) {
    const converted = convert(char);
    if (converted !== char) {
      edits.push({ start: offset, end: offset + char.length, insert: converted });
    }
    offset += char.length;
  }
  return edits;
}

export function codeEdits(text: string): Array<TextEdit> {
  return charEdits(text, toMonospace);
}

/**
 * Make unlinked domains linkable again. The dot and the zero-width
 * non-joiner form one grapheme cluster, and the browser does not allow a
 * selection edge between them, so the pair is replaced as a whole.
 */
function relinkEdits(text: string): Array<TextEdit> {
  return Array.from(text.matchAll(UNLINKED_DOT_PATTERN), (match) => ({
    start: match.index,
    end: match.index + 2,
    insert: '.',
  }));
}

/** Convert monospace back to ASCII and make unlinked domains linkable again. */
export function normalEdits(text: string): Array<TextEdit> {
  return [...charEdits(text, fromMonospace), ...relinkEdits(text)];
}

/** Insert a zero-width non-joiner after each domain dot so X does not link it. */
export function unlinkEdits(text: string): Array<TextEdit> {
  return Array.from(text.matchAll(DOMAIN_DOT_PATTERN), (match) => ({
    start: match.index + 1,
    end: match.index + 1,
    insert: ZWNJ,
  }));
}

/**
 * Pick the direction of the link toggle from the selected text: relink when
 * it already holds an unlinked domain, unlink otherwise.
 */
export function linkToggleEdits(
  selectedText: string,
): (text: string) => Array<TextEdit> {
  return selectedText.includes(`.${ZWNJ}`) ? relinkEdits : unlinkEdits;
}

type ButtonContent = { text: string } | { svg: string };

/** Only one composer has the focus, so one toolbar serves all of them. */
let toolbarElement: HTMLElement | null = null;

function buildFormatButton(
  label: string,
  content: ButtonContent,
  onClick: () => void,
): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.className = FORMAT_BTN_CLASS;
  btn.type = 'button';
  btn.setAttribute('aria-label', label);
  btn.title = label;
  if ('svg' in content) {
    btn.innerHTML = content.svg;
  } else {
    btn.textContent = content.text;
  }

  /** Keep the focus and the selection in the textarea. */
  btn.addEventListener('mousedown', (e) => e.preventDefault());
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    onClick();
  });

  return btn;
}

/** The composer textarea that has the focus and a non-empty selection. */
function getSelectedTextarea(): HTMLTextAreaElement | null {
  const active = document.activeElement;
  if (!(active instanceof HTMLTextAreaElement)) return null;
  if (!active.matches(SELECTORS.TEXTAREA)) return null;
  if (active.selectionStart === active.selectionEnd) return null;
  return active;
}

function editSelectedText(getEdits: (text: string) => Array<TextEdit>): void {
  const textarea = getSelectedTextarea();
  if (textarea) editTextareaSelection(textarea, getEdits);
}

function getToolbar(): HTMLElement {
  if (toolbarElement) return toolbarElement;
  const toolbar = document.createElement('div');
  toolbar.className = TOOLBAR_CLASS;
  toolbar.setAttribute('role', 'toolbar');
  toolbar.setAttribute('aria-label', 'Better X formatting');
  toolbar.hidden = true;
  toolbar.append(
    buildFormatButton('Code', { text: '</>' }, () => editSelectedText(codeEdits)),
    buildFormatButton('Normal', { text: 'Aa' }, () => editSelectedText(normalEdits)),
    buildFormatButton('No link', { svg: UNLINK_ICON_SVG }, () => {
      const textarea = getSelectedTextarea();
      if (!textarea) return;
      const { selectionStart, selectionEnd, value } = textarea;
      const selected = value.slice(selectionStart, selectionEnd);
      editTextareaSelection(textarea, linkToggleEdits(selected));
    }),
  );
  document.body.appendChild(toolbar);
  toolbarElement = toolbar;
  return toolbar;
}

function hideToolbar(): void {
  if (toolbarElement) toolbarElement.hidden = true;
}

/** Show the toolbar centered below the last line of the selection. */
function updateToolbar(): void {
  const textarea = getSelectedTextarea();
  if (!textarea) {
    hideToolbar();
    return;
  }
  const range = getMirrorRange(
    textarea,
    textarea.selectionStart,
    textarea.selectionEnd,
  );
  const rects = range
    ? Array.from(range.getClientRects()).filter((r) => r.width > 0)
    : [];
  const lastRect = rects.at(-1);
  if (!lastRect) {
    hideToolbar();
    return;
  }
  const lastLine = rects.filter((r) => Math.abs(r.top - lastRect.top) < 2);
  const left = Math.min(...lastLine.map((r) => r.left));
  const right = Math.max(...lastLine.map((r) => r.right));

  const toolbar = getToolbar();
  toolbar.hidden = false;
  const margin = 8;
  const halfWidth = toolbar.offsetWidth / 2;
  const center = Math.min(
    Math.max((left + right) / 2, halfWidth + margin),
    window.innerWidth - halfWidth - margin,
  );
  toolbar.style.left = `${center}px`;
  toolbar.style.top = `${lastRect.bottom + margin}px`;
}

let updateHandle: number | null = null;

/** Coalesce updates to one per frame, after X has re-rendered the mirror. */
function scheduleUpdate(): void {
  if (updateHandle !== null) return;
  updateHandle = requestAnimationFrame(() => {
    updateHandle = null;
    updateToolbar();
  });
}

export function initCodeFormatter(): () => void {
  document.addEventListener('selectionchange', scheduleUpdate);
  document.addEventListener('focusout', scheduleUpdate);
  window.addEventListener('scroll', scheduleUpdate, true);
  window.addEventListener('resize', scheduleUpdate);

  return () => {
    document.removeEventListener('selectionchange', scheduleUpdate);
    document.removeEventListener('focusout', scheduleUpdate);
    window.removeEventListener('scroll', scheduleUpdate, true);
    window.removeEventListener('resize', scheduleUpdate);
    if (updateHandle !== null) {
      cancelAnimationFrame(updateHandle);
      updateHandle = null;
    }
    cleanupCodeFormatter();
  };
}

export function cleanupCodeFormatter(): void {
  toolbarElement?.remove();
  toolbarElement = null;
}
