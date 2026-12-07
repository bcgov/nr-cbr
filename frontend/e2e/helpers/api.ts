import { expect, type APIResponse, type Page } from '@playwright/test';

/**
 * Calls CBR's API as the signed-in test account, for the write specs' setup reads and cleanup.
 *
 * The write itself is always done through the UI; this is for what the UI does not offer (finding a
 * usable road, deleting what a failed test left behind) and for checking what was stored.
 *
 * The token is read from the page's localStorage on every call rather than once, because the app
 * renews it in the background (a rotating refresh token, see e2e/fixtures.ts) and a copy taken at
 * the start of a long test may have expired by its cleanup. The base URL is the app's own:
 * `window.config.VITE_BACKEND_URL` when the deployment sets one, otherwise `/api` on the same origin
 * (Caddy proxies it when deployed, Vite does locally).
 */

interface ApiTarget {
  token: string;
  base: string;
}

const target = async (page: Page): Promise<ApiTarget> => {
  const found = await page.evaluate(() => {
    const key = Object.keys(window.localStorage).find((name) => name.startsWith('oidc.user:'));
    const user = key
      ? (JSON.parse(window.localStorage.getItem(key) ?? '{}') as { access_token?: string })
      : {};
    const config = ((window as unknown as { config?: Record<string, string> }).config ??
      {}) as Record<string, string>;
    const basePath = (config.VITE_BASE_PATH ?? '').replace(/\/$/, '');
    const base = config.VITE_BACKEND_URL || `${basePath}/api`;
    return {
      token: user.access_token ?? '',
      base: new URL(base, window.location.origin).toString().replace(/\/$/, ''),
    };
  });
  if (!found.token) {
    throw new Error('No access token in the page: open a signed-in page before calling the API.');
  }
  return found;
};

const call = async (
  page: Page,
  method: 'GET' | 'DELETE',
  path: string,
  params?: Record<string, string>,
): Promise<APIResponse> => {
  const { token, base } = await target(page);
  return page.request.fetch(`${base}${path}`, {
    method,
    params,
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    failOnStatusCode: false,
    maxRedirects: 0,
    timeout: 30_000,
  });
};

/** GETs JSON, or undefined on 204/404 (the "nothing there" answers). Any other failure throws. */
export const apiGet = async <T>(
  page: Page,
  path: string,
  params?: Record<string, string>,
): Promise<T | undefined> => {
  const response = await call(page, 'GET', path, params);
  if (response.status() === 204 || response.status() === 404) return undefined;
  expect(response.status(), `GET ${path}`).toBe(200);
  return (await response.json()) as T;
};

/**
 * DELETEs, treating 404 as done — cleanup runs after the UI may already have deleted the record.
 * Anything else but 204 throws with the server's sentence (a 409 names what is in the way).
 */
export const apiDelete = async (page: Page, path: string): Promise<void> => {
  const response = await call(page, 'DELETE', path);
  if (response.status() === 204 || response.status() === 404) return;
  throw new Error(
    `DELETE ${path} → ${response.status()}: ${(await response.text()).slice(0, 300)}`,
  );
};

/**
 * Deletes what a write test created, newest first, whether the test passed or failed.
 *
 * Register each record as soon as its key is known — before asserting anything about it — so a
 * failing assertion still leaves it on the stack. A step that the test itself completes (the UI
 * delete at the end) is marked `done()` and skipped; one that fails does not stop the others, and
 * every failure is reported together at the end.
 */
export class CleanupStack {
  private readonly tasks: { label: string; active: boolean; run: () => Promise<void> }[] = [];

  defer(label: string, run: () => Promise<void>): { done: () => void } {
    const task = { label, active: true, run };
    this.tasks.push(task);
    return {
      done: () => {
        task.active = false;
      },
    };
  }

  async run(): Promise<void> {
    const failures: string[] = [];
    for (const task of [...this.tasks].reverse()) {
      if (!task.active) continue;
      try {
        await task.run();
        task.active = false;
      } catch (error) {
        failures.push(`${task.label}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    if (failures.length > 0) {
      throw new Error(
        `Cleanup left records behind — delete them by hand:\n  ${failures.join('\n  ')}`,
      );
    }
  }
}

/**
 * A suffix unique to this run, for Site # and Structure # (each at most 14 characters): the clock in
 * base 36, 8 characters, so `E2E` + suffix is 11. The clock rather than the CI run id, so a re-run
 * never collides with a record an earlier attempt failed to clean up.
 */
export const runSuffix = (): string => Date.now().toString(36).toUpperCase();
