import { CLASS_PREFIX, DATA_INITIALIZED } from '../../utils/constants';
import { getCharCount } from '../../utils/text';
import { getMirror, getMirrorRange } from './composer';

const OVERLAY_CLASS = `${CLASS_PREFIX}-overlay`;
const WORD_CLASS = `${CLASS_PREFIX}-word`;
const HIGHLIGHTED_CLASS = 'highlighted';

interface DOMToken {
  text: string;
  node: Text;
  startOffset: number;
  endOffset: number;
}

interface PositionedDOMToken extends DOMToken {
  rects: Array<DOMRect>;
}

/** Shared tooltip element */
let tooltipElement: HTMLElement | null = null;

/** Shared canvas context for text measurement */
let measureCanvas: CanvasRenderingContext2D | null = null;

/**
 * Get or create a canvas context for text measurement
 */
function getMeasureContext(): CanvasRenderingContext2D {
  if (!measureCanvas) {
    const canvas = document.createElement('canvas');
    measureCanvas = canvas.getContext('2d')!;
  }
  return measureCanvas;
}

/**
 * Measure text width using canvas
 */
function measureTextWidth(text: string, font: string): number {
  const ctx = getMeasureContext();
  ctx.font = font;
  return ctx.measureText(text).width;
}

/**
 * Get or create the shared tooltip element
 */
function getTooltip(): HTMLElement {
  if (!tooltipElement) {
    tooltipElement = document.createElement('div');
    tooltipElement.className = `${CLASS_PREFIX}-tooltip`;
    tooltipElement.setAttribute('role', 'tooltip');
    document.body.appendChild(tooltipElement);
  }
  return tooltipElement;
}

/**
 * Show tooltip at position
 */
function showTooltip(x: number, y: number, content: string): void {
  const tooltip = getTooltip();
  tooltip.textContent = content;
  tooltip.style.left = `${x}px`;
  tooltip.style.top = `${y}px`;
  tooltip.classList.add('visible');
}

/**
 * Hide tooltip
 */
function hideTooltip(): void {
  if (tooltipElement) {
    tooltipElement.classList.remove('visible');
  }
}

/**
 * Extract tokens directly from DOM text nodes
 * Each token stores a reference to its text node and offsets within that node
 */
function extractTokensFromDOM(container: Element): Array<DOMToken> {
  const tokens: Array<DOMToken> = [];

  const walker = document.createTreeWalker(
    container,
    NodeFilter.SHOW_TEXT,
    null,
  );

  let node = walker.nextNode() as Text | null;

  while (node) {
    const text = node.textContent || '';
    let i = 0;

    while (i < text.length) {
      const char = text[i];

      if (/\s/.test(char)) {
        /** Skip whitespace */
        i++;
      } else {
        /** Collect word characters */
        let j = i;
        while (j < text.length && !/\s/.test(text[j])) {
          j++;
        }
        tokens.push({
          text: text.slice(i, j),
          node,
          startOffset: i,
          endOffset: j,
        });
        i = j;
      }
    }

    node = walker.nextNode() as Text | null;
  }

  return tokens;
}

/**
 * Merge rects that sit next to each other on the same line. Some characters
 * inside a word (for example a zero-width non-joiner) split the word into
 * two rects, and the width filter below would otherwise drop the shorter one.
 */
export function mergeLineRects(rects: Array<DOMRect>): Array<DOMRect> {
  const tolerance = 1.5;
  const merged: Array<DOMRect> = [];
  for (const rect of rects) {
    const last = merged.at(-1);
    if (
      last &&
      Math.abs(last.top - rect.top) < tolerance &&
      Math.abs(last.bottom - rect.bottom) < tolerance &&
      Math.abs(last.right - rect.left) < tolerance
    ) {
      merged[merged.length - 1] = new DOMRect(
        last.left,
        last.top,
        rect.right - last.left,
        last.height,
      );
    } else {
      merged.push(rect);
    }
  }
  return merged;
}

/**
 * Measure token position using Range API
 * Token already contains its text node reference and offsets
 */
function measureTokenRects(
  token: DOMToken,
  textElement: Element,
): Array<DOMRect> | null {
  try {
    const range = document.createRange();
    range.setStart(token.node, token.startOffset);
    range.setEnd(token.node, token.endOffset);
    const rects = range.getClientRects();

    /** Get computed font for accurate text measurement */
    const computedStyle = window.getComputedStyle(textElement);
    const font = `${computedStyle.fontWeight} ${computedStyle.fontSize} ${computedStyle.fontFamily}`;
    const textWidth = measureTextWidth(token.text, font);

    /** Filter out phantom rects - only keep rects with width close to measured text */
    const tolerance = 4;
    return mergeLineRects(
      Array.from(rects).filter((r) => r.width > 0 && r.height > 0),
    )
      .filter((r) => {
        /** Reject rects way wider than the text (phantom rects spanning line breaks) */
        if (r.width > textWidth + tolerance) return false;
        /** Reject very narrow rects that are likely phantom fragments */
        if (r.width < textWidth * 0.5 && textWidth > 10) return false;
        return true;
      })
      .map((rect) => {
        /** Clamp width to measured text width */
        if (rect.width > textWidth) {
          return new DOMRect(rect.left, rect.top, textWidth, rect.height);
        }
        return rect;
      });
  } catch {
    return null;
  }
}

/**
 * Create overlay container
 */
function createOverlayElement(): HTMLElement {
  const overlay = document.createElement('div');
  overlay.className = OVERLAY_CLASS;
  return overlay;
}

/**
 * Create word box elements (multiple for multiline words)
 */
function createTokenElements(
  token: PositionedDOMToken,
  index: number,
): Array<HTMLElement> {
  const elements: Array<HTMLElement> = [];

  for (const rect of token.rects) {
    const el = document.createElement('div');
    el.className = WORD_CLASS;

    el.style.left = `${rect.left}px`;
    el.style.top = `${rect.top}px`;
    el.style.width = `${rect.width}px`;
    el.style.height = `${rect.height}px`;

    el.dataset.text = token.text;
    el.dataset.chars = String(getCharCount(token.text));
    el.dataset.index = String(index);

    elements.push(el);
  }

  return elements;
}

/** Index of the token whose box contains the point, or null. */
function findTokenAtPoint(
  tokenBoxes: Map<number, Array<HTMLElement>>,
  x: number,
  y: number,
): number | null {
  for (const [index, boxes] of tokenBoxes) {
    for (const box of boxes) {
      const left = parseFloat(box.style.left);
      const top = parseFloat(box.style.top);
      const width = parseFloat(box.style.width);
      const height = parseFloat(box.style.height);
      if (x >= left && x <= left + width && y >= top && y <= top + height) {
        return index;
      }
    }
  }
  return null;
}

/**
 * Initialize word overlay for a composer textarea. The textarea gets the
 * mouse events, and the mirror behind it gives the positions of the words.
 */
export function initWordOverlay(
  textarea: HTMLTextAreaElement,
): (() => void) | null {
  const initAttr = textarea.getAttribute(DATA_INITIALIZED);
  if (initAttr?.includes('wordoverlay')) {
    return null;
  }
  const mirror = getMirror(textarea);
  if (!mirror) return null;

  const overlay = createOverlayElement();
  document.body.appendChild(overlay);

  /** Map of token index to box elements (multiple for multiline) */
  const tokenBoxes: Map<number, Array<HTMLElement>> = new Map();

  /** Current tokens */
  let currentTokens: Array<DOMToken> = [];

  /** Currently highlighted box index */
  let highlightedIndex: number | null = null;

  /**
   * Clear any existing highlight
   */
  function clearHighlight(): void {
    if (highlightedIndex !== null) {
      const boxes = tokenBoxes.get(highlightedIndex);
      if (boxes) {
        for (const box of boxes) {
          box.classList.remove(HIGHLIGHTED_CLASS);
        }
      }
      highlightedIndex = null;
    }
    hideTooltip();
  }

  /**
   * Highlight a specific box by index
   */
  function highlightBox(index: number): void {
    if (index === highlightedIndex) {
      return;
    }

    clearHighlight();

    const boxes = tokenBoxes.get(index);
    const token = currentTokens[index];

    if (boxes && boxes.length > 0 && token) {
      for (const box of boxes) {
        box.classList.add(HIGHLIGHTED_CLASS);
      }
      highlightedIndex = index;

      /** Position tooltip at first box (topmost) */
      const firstBox = boxes[0];
      const rect = firstBox.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const topY = rect.top - 35;

      const charCount = firstBox.dataset.chars || '0';
      showTooltip(centerX, topY, `Word: ${charCount} chars`);
    }
  }

  /**
   * Show selection tooltip if there's a selection (no bounding boxes)
   */
  function showSelectionTooltip(): boolean {
    const { selectionStart, selectionEnd, value } = textarea;
    if (selectionStart === selectionEnd) {
      return false;
    }

    const range = getMirrorRange(textarea, selectionStart, selectionEnd);
    if (!range) {
      return false;
    }
    /** Use first rect for tooltip position (topmost line) */
    const firstRect =
      Array.from(range.getClientRects()).find((r) => r.width > 0) ??
      range.getBoundingClientRect();
    const centerX = firstRect.left + firstRect.width / 2;
    const topY = firstRect.top - 35;

    const charCount = getCharCount(value.slice(selectionStart, selectionEnd));
    clearHighlight();
    showTooltip(centerX, topY, `Selection: ${charCount} chars`);
    return true;
  }

  /**
   * Handle mousemove on textarea
   */
  function handleMouseMove(e: MouseEvent): void {
    /** Check for selection first - takes precedence */
    if (showSelectionTooltip()) {
      return;
    }

    const tokenIndex = findTokenAtPoint(tokenBoxes, e.clientX, e.clientY);
    if (tokenIndex === null) {
      clearHighlight();
      return;
    }

    highlightBox(tokenIndex);
  }

  /**
   * Handle selection change. The textarea's selection is not part of the
   * document selection, but Chrome and Firefox still fire this event for it.
   */
  function handleSelectionChange(): void {
    if (document.activeElement !== textarea) return;
    if (!showSelectionTooltip() && highlightedIndex === null) {
      hideTooltip();
    }
  }

  /**
   * Handle mouseleave on textarea
   */
  function handleMouseLeave(): void {
    clearHighlight();
  }

  /**
   * Update overlay with current tokens
   */
  function updateOverlay(): void {
    currentTokens = extractTokensFromDOM(mirror!);

    /** Clear existing boxes */
    overlay.innerHTML = '';
    tokenBoxes.clear();
    highlightedIndex = null;

    /** Create word boxes */
    for (let i = 0; i < currentTokens.length; i++) {
      const token = currentTokens[i];

      const rects = measureTokenRects(token, mirror!);
      if (!rects || rects.length === 0) {
        continue;
      }

      const positionedToken: PositionedDOMToken = { ...token, rects };
      const elements = createTokenElements(positionedToken, i);
      for (const el of elements) {
        overlay.appendChild(el);
      }
      tokenBoxes.set(i, elements);
    }
  }

  /** Initial render */
  updateOverlay();

  /** Add mouse event listeners to textarea */
  textarea.addEventListener('mousemove', handleMouseMove);
  textarea.addEventListener('mouseleave', handleMouseLeave);

  /** Listen for selection changes */
  document.addEventListener('selectionchange', handleSelectionChange);

  /** Update on text changes: X re-renders the mirror after every change */
  const scheduleUpdate = () => {
    requestAnimationFrame(updateOverlay);
  };
  const textObserver = new MutationObserver(scheduleUpdate);
  textObserver.observe(mirror, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  /** Update on scroll/resize */
  window.addEventListener('scroll', scheduleUpdate, true);
  window.addEventListener('resize', scheduleUpdate);

  /** Use ResizeObserver for textarea size changes */
  const resizeObserver = new ResizeObserver(scheduleUpdate);
  resizeObserver.observe(textarea);

  /** Mark as initialized */
  const currentAttr = textarea.getAttribute(DATA_INITIALIZED) || '';
  textarea.setAttribute(
    DATA_INITIALIZED,
    currentAttr ? `${currentAttr},wordoverlay` : 'wordoverlay',
  );

  return () => {
    textarea.removeEventListener('mousemove', handleMouseMove);
    textarea.removeEventListener('mouseleave', handleMouseLeave);
    document.removeEventListener('selectionchange', handleSelectionChange);
    textObserver.disconnect();
    resizeObserver.disconnect();
    window.removeEventListener('scroll', scheduleUpdate, true);
    window.removeEventListener('resize', scheduleUpdate);
    overlay.remove();

    const attr = textarea.getAttribute(DATA_INITIALIZED) || '';
    const newAttr = attr
      .split(',')
      .filter((v) => v !== 'wordoverlay')
      .join(',');
    if (newAttr) {
      textarea.setAttribute(DATA_INITIALIZED, newAttr);
    } else {
      textarea.removeAttribute(DATA_INITIALIZED);
    }
  };
}

/**
 * Cleanup shared tooltip
 */
export function cleanupWordOverlayTooltip(): void {
  if (tooltipElement) {
    tooltipElement.remove();
    tooltipElement = null;
  }
}
