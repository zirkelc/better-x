import { expect, test } from 'vitest';
import { codeEdits, unlinkEdits } from './code-formatter';
import { editTextareaSelection, editsInSelection } from './editor-text';

test(`should keep an insert only when the character before it is selected`, () => {
  // Arrange
  const edits = [
    { start: 4, end: 4, insert: `|` },
    { start: 8, end: 8, insert: `|` },
  ];

  // Act
  const result = editsInSelection(edits, 4, 8);

  // Assert
  expect(result).toEqual([{ start: 8, end: 8, insert: `|` }]);
});

test(`should drop replaces outside the selection`, () => {
  // Arrange
  const edits = [
    { start: 1, end: 2, insert: `X` },
    { start: 5, end: 6, insert: `Y` },
  ];

  // Act
  const result = editsInSelection(edits, 3, 10);

  // Assert
  expect(result).toEqual([{ start: 5, end: 6, insert: `Y` }]);
});

function createTextarea(value: string): HTMLTextAreaElement {
  const textarea = document.createElement('textarea');
  textarea.value = value;
  document.body.appendChild(textarea);
  return textarea;
}

test(`should format only the selected text of the textarea`, () => {
  // Arrange
  const textarea = createTextarea(`run npm test now`);
  textarea.setSelectionRange(4, 12);

  // Act
  editTextareaSelection(textarea, codeEdits);

  // Assert
  expect(textarea.value).toBe(`run 𝚗𝚙𝚖 𝚝𝚎𝚜𝚝 now`);
});

test(`should select the formatted text after the edit`, () => {
  // Arrange
  const textarea = createTextarea(`see vercel.com and docs.vercel.com`);
  textarea.setSelectionRange(4, 14);

  // Act
  editTextareaSelection(textarea, unlinkEdits);

  // Assert
  const selected = textarea.value.slice(
    textarea.selectionStart,
    textarea.selectionEnd,
  );
  expect(selected).toBe(`vercel.‌com`);
  expect(textarea.value).toBe(`see vercel.‌com and docs.vercel.com`);
});

test(`should tell the page that the text changed`, () => {
  // Arrange
  const textarea = createTextarea(`npm`);
  textarea.setSelectionRange(0, 3);
  const values: Array<string> = [];
  textarea.addEventListener('input', () => values.push(textarea.value));

  // Act
  editTextareaSelection(textarea, codeEdits);

  // Assert
  expect(values).toEqual([`𝚗𝚙𝚖`]);
});
