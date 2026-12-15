import { POST_PATH_REGEX, SELECTORS } from '../../utils/constants';

/** True when the current pathname is a post detail page like /<user>/status/<id>. */
export function isPostPage(): boolean {
  return POST_PATH_REGEX.test(location.pathname);
}

/**
 * Elements of the post itself. A quoted post is a nested article with its
 * own timestamp and menu, so elements inside it do not belong to `article`.
 */
function queryOwn(article: Element, selector: string): Array<Element> {
  return Array.from(article.querySelectorAll(selector)).filter(
    (element) => element.closest(SELECTORS.ARTICLE) === article,
  );
}

/** Canonical post URL, read from the timestamp link of the post. */
export function getPostUrl(article: Element): string | null {
  const link = queryOwn(article, SELECTORS.POST_TIME_LINK)[0];
  if (link instanceof HTMLAnchorElement && link.href) {
    return link.href;
  }
  return null;
}

/**
 * The More menu in the post header: the first menu button of the post that
 * is not one of the engagement buttons (repost and share also open menus).
 */
export function findPostMenuButton(article: Element): Element | null {
  return (
    queryOwn(article, SELECTORS.MENU_BUTTON).find(
      (button) => !button.closest(SELECTORS.ENGAGEMENT),
    ) ?? null
  );
}
