import { CLASS_PREFIX, SELECTORS } from '../../utils/constants';
import { findPostMenuButton, getPostUrl, isPostPage } from './post';

const OPENER_CLASS = `${CLASS_PREFIX}-opener`;
const OPENER_INIT_ATTR = 'data-better-x-opener-init';

/** Material "open in new" icon, fits X's icon set at 18px. */
const ICON_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7zM5 5h6V3H3v18h18v-8h-2v6H5V5z"/></svg>';

function createOpenerButton(url: string): HTMLAnchorElement {
  const a = document.createElement('a');
  a.className = OPENER_CLASS;
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.setAttribute('aria-label', 'Open post in new tab');
  a.title = 'Open post in new tab';
  a.innerHTML = ICON_SVG;
  /** Block X's article-level click handler so it doesn't navigate the current tab. */
  const stop = (e: Event) => e.stopPropagation();
  a.addEventListener('click', stop);
  a.addEventListener('mousedown', stop);
  a.addEventListener('mouseup', stop);
  return a;
}

/**
 * Insert the opener right after the More button, so the visual order is
 * [More][opener]. The button's parent is the flex row of header actions.
 */
export function initPostOpenButton(article: Element): void {
  if (article.hasAttribute(OPENER_INIT_ATTR)) return;
  const url = getPostUrl(article);
  if (!url) return;
  const menuButton = findPostMenuButton(article);
  const container = menuButton?.parentElement;
  if (!menuButton || !container) return;

  container.insertBefore(createOpenerButton(url), menuButton.nextElementSibling);
  article.setAttribute(OPENER_INIT_ATTR, '1');
}

export function initAllPostOpenButtons(): void {
  if (isPostPage()) return;
  const articles = document.querySelectorAll(SELECTORS.ARTICLE);
  articles.forEach(initPostOpenButton);
}
