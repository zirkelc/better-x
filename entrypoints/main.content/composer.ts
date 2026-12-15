import { SELECTORS } from '../../utils/constants';

/**
 * X's composer is a plain textarea with transparent text. A hidden mirror
 * element sits in the same grid cell, with the same font and width, and draws
 * the text: one child per line, with links, mentions and hashtags in colored
 * spans. So the mirror's text nodes are where the text is on screen.
 */
export function getMirror(textarea: Element): HTMLElement | null {
  const mirror = textarea.parentElement?.querySelector(':scope > [aria-hidden="true"]');
  return mirror instanceof HTMLElement ? mirror : null;
}

/**
 * The slot where X shows its progress ring. Other parts of the composer use
 * the same `empty:hidden` class: the audience group, which holds buttons, and
 * the attachment area below the text, which comes before the toolbar. So the
 * slot is the last one without buttons. In a thread, only the post that has
 * the focus has a toolbar, so the search is limited to its own form.
 */
export function findRingSlot(textarea: Element): Element | null {
  const scope = textarea.closest('form') ?? textarea.closest(SELECTORS.COMPOSER);
  if (!scope) return null;
  return (
    Array.from(scope.querySelectorAll(SELECTORS.RING_SLOT))
      .filter((slot) => !slot.querySelector('button'))
      .at(-1) ?? null
  );
}

function getTextNodes(root: Node): Array<Text> {
  const nodes: Array<Text> = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    nodes.push(node as Text);
    node = walker.nextNode();
  }
  return nodes;
}

/** DOM position in the mirror of a character offset in the textarea value. */
function toMirrorPoint(
  mirror: Element,
  value: string,
  offset: number,
): { node: Node; offset: number } | null {
  const before = value.slice(0, offset).split('\n');
  const line = mirror.children[before.length - 1];
  if (!line) return null;
  let remaining = before[before.length - 1].length;
  for (const node of getTextNodes(line)) {
    if (remaining <= node.data.length) {
      return { node, offset: remaining };
    }
    remaining -= node.data.length;
  }
  /** An empty line holds only a <br>. */
  return remaining === 0 ? { node: line, offset: 0 } : null;
}

/**
 * Range in the mirror that covers `value[start..end)` of the textarea. Its
 * client rects are where that text is on screen. Null when the mirror does
 * not match the value, for example between an input and X's re-render.
 */
export function getMirrorRange(
  textarea: HTMLTextAreaElement,
  start: number,
  end: number,
): Range | null {
  const mirror = getMirror(textarea);
  if (!mirror) return null;
  const { value } = textarea;
  if (mirror.children.length !== value.split('\n').length) return null;
  const from = toMirrorPoint(mirror, value, start);
  const to = toMirrorPoint(mirror, value, end);
  if (!from || !to) return null;
  const range = document.createRange();
  range.setStart(from.node, from.offset);
  range.setEnd(to.node, to.offset);
  return range;
}
