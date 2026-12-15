import { SELECTORS } from '../../utils/constants';
import { getPostUrl, isPostPage } from './post';

/** Find the canonical post URL for the post enclosing the given event target. */
function findPostUrl(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null;
  const article = target.closest(SELECTORS.ARTICLE);
  return article ? getPostUrl(article) : null;
}

function handleContextMenu(event: MouseEvent): void {
  const url = isPostPage() ? null : findPostUrl(event.target);
  void browser.runtime
    .sendMessage({ type: 'better-x:tweet-url', url })
    .catch(() => {
      /** Service worker may be unavailable on some pages; ignore. */
    });
}

export function initPostContextMenu(): () => void {
  document.addEventListener('contextmenu', handleContextMenu, true);
  return () => {
    document.removeEventListener('contextmenu', handleContextMenu, true);
  };
}
