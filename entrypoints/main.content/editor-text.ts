/**
 * Text edits inside X's composer, which is a plain textarea.
 *
 * A format is expressed as a list of edits on the whole text, so that a
 * pattern can look at the characters around the selection. Only the edits
 * inside the selection are applied, as one replace, so that a single undo
 * reverts the format.
 */

/** Replace `text[start..end)` with `insert`. `start === end` is a pure insert. */
export interface TextEdit {
  start: number;
  end: number;
  insert: string;
}

/** Apply edits to a plain string. Edits must not overlap. */
export function applyEdits(text: string, edits: Array<TextEdit>): string {
  let result = text;
  for (const edit of [...edits].sort((a, b) => b.start - a.start)) {
    result = result.slice(0, edit.start) + edit.insert + result.slice(edit.end);
  }
  return result;
}

/**
 * Keep the edits that fall inside the selection `[from, to)`, sorted by
 * position. An insert counts as selected when the character before it is.
 */
export function editsInSelection(
  edits: Array<TextEdit>,
  from: number,
  to: number,
): Array<TextEdit> {
  return edits
    .filter((edit) => {
      if (edit.start === edit.end) {
        return edit.start > from && edit.start <= to;
      }
      return edit.start >= from && edit.end <= to;
    })
    .sort((a, b) => a.start - b.start);
}

/**
 * Replace `textarea.value[start..end)` with `text` the way typing does, so the
 * page sees an input event and the user can undo the change. `execCommand` is
 * deprecated and can be missing or refuse the command: then the value is set
 * directly and an input event is sent, which the page sees but undo does not.
 */
function replaceRange(
  textarea: HTMLTextAreaElement,
  start: number,
  end: number,
  text: string,
): void {
  textarea.focus();
  textarea.setSelectionRange(start, end);
  const inserted =
    typeof document.execCommand === 'function' &&
    (text
      ? document.execCommand('insertText', false, text)
      : document.execCommand('delete'));
  if (!inserted) {
    textarea.setRangeText(text, start, end, 'end');
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

/**
 * Apply the edits that `getEdits` returns for the textarea text, limited to
 * the selection, then select the edited text again so the user can repeat or
 * copy it.
 */
export function editTextareaSelection(
  textarea: HTMLTextAreaElement,
  getEdits: (text: string) => Array<TextEdit>,
): void {
  const { selectionStart: from, selectionEnd: to, value } = textarea;
  if (from === to) return;

  const edits = editsInSelection(getEdits(value), from, to);
  if (edits.length === 0) return;

  const start = edits[0].start;
  const end = Math.max(...edits.map((edit) => edit.end));
  const replacement = applyEdits(
    value.slice(start, end),
    edits.map((edit) => ({
      start: edit.start - start,
      end: edit.end - start,
      insert: edit.insert,
    })),
  );

  replaceRange(textarea, start, end, replacement);
  const shift = replacement.length - (end - start);
  textarea.setSelectionRange(from, to + shift);
}
