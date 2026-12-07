// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { followExternal, openExternal, popupsWork } from './external';

const BROWSER_PAGE = 'http://localhost:3000/';

function serveFrom(url: string) {
  (window as unknown as { jsdom: { reconfigure(options: { url: string }): void } }).jsdom.reconfigure({ url });
}

/** A desktop window on the system the user agent names, with the runtime's endpoint behind fetch. */
function desktop(userAgent: string) {
  serveFrom('http://wails.localhost/');
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 200 }));
}

const LINUX = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';

/** The addresses handed to the runtime's Browser.OpenURL. */
function opened(fetch: ReturnType<typeof desktop>): string[] {
  return fetch.mock.calls.map(([path, init]) => {
    expect(path).toBe('/wails/runtime');
    expect(init?.method).toBe('POST');
    const body = JSON.parse(String(init?.body));
    expect(body).toMatchObject({ object: 9, method: 0 });
    return body.args.url;
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  serveFrom(BROWSER_PAGE);
});

describe('openExternal', () => {
  it('opens a tab without an opener in a browser', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    openExternal('https://github.com/junkerderprovinz/arrowloop');
    expect(open).toHaveBeenCalledWith('https://github.com/junkerderprovinz/arrowloop', '_blank', 'noopener,noreferrer');
  });

  it('asks the runtime to open the address in the system browser in a desktop window', () => {
    const fetch = desktop(LINUX);
    const open = vi.spyOn(window, 'open');
    openExternal('https://github.com/junkerderprovinz/arrowloop');
    expect(opened(fetch)).toEqual(['https://github.com/junkerderprovinz/arrowloop']);
    expect(open).not.toHaveBeenCalled();
  });

  it('hands a mail address to the system in a desktop window', () => {
    const fetch = desktop(MAC);
    const open = vi.spyOn(window, 'open');
    openExternal('mailto:hello@halleluja.design?subject=ArrowLoop%20Feedback');
    expect(opened(fetch)).toEqual(['mailto:hello@halleluja.design?subject=ArrowLoop%20Feedback']);
    expect(open).not.toHaveBeenCalled();
  });
});

describe('followExternal', () => {
  const APK = 'https://github.com/junkerderprovinz/arrowloop/releases/latest/download/arrowloop-android-arm64.apk';

  /** Clicks an anchor wired the way the App tab wires its links, and says whether the browser would still follow it. */
  function clickAnchor(href: string): boolean {
    const { container } = render(createElement('a', { href, target: '_blank', onClick: followExternal }, 'APK'));
    return fireEvent.click(container.querySelector('a')!);
  }

  it('leaves the anchor to the browser', () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    expect(clickAnchor(APK)).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('sends the anchor to the system browser in a desktop window', () => {
    const fetch = desktop(MAC);
    expect(clickAnchor(APK)).toBe(false);
    expect(opened(fetch)).toEqual([APK]);
  });
});

describe('popupsWork', () => {
  it('is true in a browser', () => {
    expect(popupsWork()).toBe(true);
  });

  it.each([
    ['Windows', true, WINDOWS],
    ['macOS', false, MAC],
    ['Linux', false, LINUX],
  ])('in a desktop window on %s is %s', (_, works, userAgent) => {
    desktop(userAgent);
    expect(popupsWork()).toBe(works);
  });
});
