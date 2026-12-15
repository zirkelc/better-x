/** Character limit for tweets */
export const CHAR_LIMIT = 280;

/** Warning threshold - show yellow when remaining chars <= this */
export const WARNING_THRESHOLD = 20;

/**
 * Selectors for X DOM elements. X's web app has almost no test ids, so these
 * rely on semantic attributes, ARIA and id suffixes.
 */
export const SELECTORS = {
  /** Root of a post composer: inline on the home timeline, the compose modal, a reply */
  COMPOSER: '[data-composer]',
  /** Plain textarea of a composer. Its text is transparent: a mirror behind it draws it */
  TEXTAREA: '[data-composer] textarea',
  /**
   * Candidates for the slot that holds X's progress ring. The slot is empty,
   * and hidden by the `empty:hidden` class, until the text gets long.
   */
  RING_SLOT: '[class~="empty:hidden"]',
  /** Post in a timeline, a profile or a thread. A quoted post is a nested article */
  ARTICLE: 'article',
  /** Timestamp link of a post. Its id ends with `-time` and it links to the post */
  POST_TIME_LINK: 'a[id$="-time"][href*="/status/"]',
  /** Menu button. In a post header, this is the More menu */
  MENU_BUTTON: 'button[aria-haspopup="menu"]',
  /** Reply, repost, like, bookmark and share buttons of a post */
  ENGAGEMENT: '[data-engagement-action], [role="group"]',
} as const;

/** URL pathname pattern for individual post pages: /<user>/status/<id>... */
export const POST_PATH_REGEX = /^\/[^/]+\/status\/\d+/;

/** CSS class prefix for our elements */
export const CLASS_PREFIX = 'better-x';

/** Data attribute to mark initialized elements */
export const DATA_INITIALIZED = 'data-better-x-init';
