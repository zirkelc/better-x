import { afterEach, expect, test } from 'vitest';
import { DEFAULT_SETTINGS } from '../../utils/settings';
import { startObserver } from './observer';

let stopObserver: (() => void) | null = null;

afterEach(() => {
  stopObserver?.();
  stopObserver = null;
  document.body.innerHTML = '';
});

/**
 * Wait long enough for a MutationObserver batch to be delivered and for the
 * scan it schedules to run on the next frame.
 */
function flush(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setTimeout(resolve, 0));
    });
  });
}

/** A post as X first inserts it: permalink present, More menu not yet rendered. */
function createArticle(id: string): HTMLElement {
  const article = document.createElement('article');
  article.innerHTML = `
    <div class="header">
      <a id="_R_${id}_-time" href="/zirkelc_/status/${id}">7m</a>
      <div class="actions"></div>
    </div>
    <div id="_R_${id}_-counts" role="group">
      <div data-engagement-action="retweet">
        <button type="button" aria-haspopup="menu" aria-label="0 reposts. Repost"></button>
      </div>
    </div>`;
  return article;
}

/** The More menu, which X renders into the header in a later mutation batch. */
function appendMenuButton(article: Element): void {
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-haspopup', 'menu');
  button.setAttribute('aria-label', 'More');
  article.querySelector('.actions')!.appendChild(button);
}

/** A composer with the hidden mirror behind the textarea and the empty ring slot. */
function createComposer(): HTMLElement {
  const composer = document.createElement('div');
  composer.setAttribute('data-composer', 'v1');
  composer.innerHTML = `
    <form>
      <div class="grid">
        <div aria-hidden="true"><div><br></div></div>
        <textarea aria-label="What's happening?"></textarea>
      </div>
      <div class="attachments mt-3 empty:hidden"></div>
      <div class="toolbar">
        <div class="audience empty:hidden"><button type="button" aria-label="Choose audience"></button></div>
        <div class="slot flex empty:hidden"></div>
        <button type="button">Post</button>
      </div>
    </form>`;
  return composer;
}

function typeInto(textarea: HTMLTextAreaElement, value: string): void {
  textarea.value = value;
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
}

test(`should add the open-in-new-tab button when the post renders before its More menu`, async () => {
  // Arrange
  const timeline = document.createElement('div');
  document.body.appendChild(timeline);
  stopObserver = startObserver({ ...DEFAULT_SETTINGS });

  // Act
  const article = createArticle('2054537652595011933');
  timeline.appendChild(article);
  await flush();
  appendMenuButton(article);
  await flush();

  // Assert
  const opener = article.querySelector('a.better-x-opener');
  expect(article.querySelectorAll('a.better-x-opener').length).toBe(1);
  expect(opener?.getAttribute('href')).toBe(
    `${location.origin}/zirkelc_/status/2054537652595011933`,
  );
  expect(opener?.previousElementSibling?.getAttribute('aria-label')).toBe('More');
});

test(`should add the open-in-new-tab button when the post is already complete`, async () => {
  // Arrange
  const timeline = document.createElement('div');
  document.body.appendChild(timeline);
  stopObserver = startObserver({ ...DEFAULT_SETTINGS });

  // Act
  const article = createArticle('2029478703701340633');
  appendMenuButton(article);
  timeline.appendChild(article);
  await flush();

  // Assert
  expect(article.querySelectorAll('a.better-x-opener').length).toBe(1);
});

test(`should not add a second button when the post re-renders`, async () => {
  // Arrange
  const timeline = document.createElement('div');
  document.body.appendChild(timeline);
  stopObserver = startObserver({ ...DEFAULT_SETTINGS });
  const article = createArticle('2054537652595011933');
  timeline.appendChild(article);
  appendMenuButton(article);
  await flush();

  // Act
  timeline.appendChild(document.createElement('div'));
  await flush();

  // Assert
  expect(article.querySelectorAll('a.better-x-opener').length).toBe(1);
});

test(`should link the quoted post to its own URL, not to the outer post`, async () => {
  // Arrange
  const timeline = document.createElement('div');
  document.body.appendChild(timeline);
  stopObserver = startObserver({ ...DEFAULT_SETTINGS });
  const quote = createArticle('2');
  const article = createArticle('1');
  article.appendChild(quote);
  appendMenuButton(article);

  // Act
  timeline.appendChild(article);
  await flush();

  // Assert
  const openers = Array.from(article.querySelectorAll('a.better-x-opener'));
  expect(openers.map((a) => a.getAttribute('href'))).toEqual([
    `${location.origin}/zirkelc_/status/1`,
  ]);
});

test(`should show the character count in the ring slot while the composer has text`, async () => {
  // Arrange
  const composer = createComposer();
  document.body.appendChild(composer);
  stopObserver = startObserver({ ...DEFAULT_SETTINGS });
  await flush();
  const textarea = composer.querySelector('textarea')!;

  // Act
  typeInto(textarea, 'Hello example.ai');

  // Assert
  const counter = composer.querySelector<HTMLElement>('.better-x-counter');
  expect(counter?.parentElement?.classList.contains('slot')).toBe(true);
  expect(counter?.textContent).toBe('29');
  expect(counter?.hidden).toBe(false);
});

test(`should hide the character count when the composer is empty`, async () => {
  // Arrange
  const composer = createComposer();
  document.body.appendChild(composer);
  stopObserver = startObserver({ ...DEFAULT_SETTINGS });
  await flush();
  const textarea = composer.querySelector('textarea')!;
  typeInto(textarea, 'Hello');

  // Act
  typeInto(textarea, '');

  // Assert
  const counter = composer.querySelector<HTMLElement>('.better-x-counter');
  expect(counter?.hidden).toBe(true);
});
