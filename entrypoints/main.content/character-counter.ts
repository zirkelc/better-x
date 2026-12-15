import { CHAR_LIMIT, CLASS_PREFIX, WARNING_THRESHOLD } from '../../utils/constants';
import { getCharCount } from '../../utils/text';
import { findRingSlot, getMirror } from './composer';

const COUNTER_CLASS = `${CLASS_PREFIX}-counter`;

type CounterState = { element: HTMLElement; cleanup: () => void };

/**
 * Per-textarea counter state. Used to dedupe re-init calls and to move the
 * counter when X moves the toolbar, for example to another post of a thread.
 */
const stateByTextarea = new WeakMap<Element, CounterState>();

function getCounterState(used: number): 'normal' | 'warning' | 'over' {
  const remaining = CHAR_LIMIT - used;
  if (remaining < 0) return 'over';
  if (remaining <= WARNING_THRESHOLD) return 'warning';
  return 'normal';
}

function createCounterElement(): HTMLElement {
  const counter = document.createElement('div');
  counter.className = COUNTER_CLASS;
  counter.setAttribute('role', 'status');
  counter.setAttribute('aria-live', 'polite');
  return counter;
}

/** Show the count while there is text. Hidden, like X's ring, when the composer is empty. */
function updateCounter(counter: HTMLElement, text: string): void {
  const used = getCharCount(text);
  counter.textContent = String(used);
  counter.dataset.state = getCounterState(used);
  counter.hidden = text.length === 0;
}

/**
 * Mount the counter in the slot of X's progress ring, so it sits to the left
 * of the ring. X shows the ring only from about 220 characters, so the
 * counter does not wait for it. Call again on each DOM change: it removes the
 * counter when the toolbar leaves the textarea's form and adds it back when
 * the toolbar returns.
 */
export function initCharacterCounter(
  textarea: HTMLTextAreaElement,
): (() => void) | null {
  const slot = findRingSlot(textarea);
  const existing = stateByTextarea.get(textarea);
  if (existing && slot && existing.element.parentElement === slot) {
    return null;
  }
  existing?.cleanup();
  if (!slot) return null;

  const counter = createCounterElement();
  slot.insertBefore(counter, slot.firstChild);
  const update = () => updateCounter(counter, textarea.value);
  update();

  textarea.addEventListener('input', update);

  /**
   * X can set the value without an input event, for example when it clears
   * the composer after posting. The mirror re-renders on every value change.
   */
  const mirror = getMirror(textarea);
  const mirrorObserver = new MutationObserver(update);
  if (mirror) {
    mirrorObserver.observe(mirror, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }

  const cleanup = () => {
    mirrorObserver.disconnect();
    textarea.removeEventListener('input', update);
    counter.remove();
    if (stateByTextarea.get(textarea)?.element === counter) {
      stateByTextarea.delete(textarea);
    }
  };

  stateByTextarea.set(textarea, { element: counter, cleanup });
  return cleanup;
}
