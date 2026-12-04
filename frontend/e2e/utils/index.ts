import { join } from 'node:path';

import { test, type BrowserContext, type Page, type Response, type Route } from '@playwright/test';

/**
 * Playwright helpers shared by the setup project and every spec.
 *
 * `baseURL` is resolved from E2E_BASE_URL (or BASE_URL) so the same suite runs against local dev, a
 * PR preview and TEST — CI passes the deployed host in (see .github/workflows/reusable-tests.yml).
 */
export const baseURL = process.env.E2E_BASE_URL ?? process.env.BASE_URL ?? 'http://localhost:3000';

/**
 * Where the signed-in browser state is saved by auth.setup.ts and restored for every test.
 *
 * CBR keeps the oidc-client-ts user — tokens included — in localStorage (`oidc.user:…`, see
 * src/services/keycloak.ts), which Playwright's storageState captures, so this one file is the whole
 * session. Only the sign-in redirect's PKCE state lives in sessionStorage, and that is spent by the
 * time the app lands. Gitignored (`/frontend/e2e/.auth/`).
 */
export const STORAGE_STATE = join(process.cwd(), 'e2e', '.auth', 'user.json');

/** No cookies, no storage: for specs that must run as an anonymous visitor. */
export const ANONYMOUS = { cookies: [], origins: [] };

type FulfillBody = NonNullable<NonNullable<Parameters<Route['fulfill']>[0]>['body']>;

interface CachedAsset {
  status: number;
  contentType: string;
  body: FulfillBody;
}

const staticAssetCache = new Map<string, CachedAsset>();

const STATIC_ASSET_PATH =
  /^\/(assets|fonts)\/|^\/config\.js$|\.(js|css|woff2?|ttf|otf|png|jpe?g|svg|ico)$/i;

/** True when `pathname` is a static frontend asset rather than an HTML route or an API call. */
export const isStaticAssetPath = (pathname: string): boolean =>
  !pathname.startsWith('/api/') && STATIC_ASSET_PATH.test(pathname);

/**
 * Serves GET requests for static assets from memory after their first download. Playwright gives
 * every test a fresh browser context, which empties the HTTP cache, so without this the frontend
 * pod would re-serve the whole Vite bundle for every test. Documents and `/api/*` always go live.
 */
const fulfillWithAssetCache = async (route: Route): Promise<void> => {
  const request = route.request();
  if (request.method() !== 'GET' || request.resourceType() === 'document') {
    await route.continue();
    return;
  }

  const key = new URL(request.url()).pathname;
  const cached = staticAssetCache.get(key);
  if (cached) {
    await route.fulfill(cached);
    return;
  }

  try {
    const response = await route.fetch({ timeout: 10_000 });
    const body = await response.body();
    const status = response.status();
    const contentType = response.headers()['content-type'] ?? 'application/octet-stream';
    if (status === 200) {
      staticAssetCache.set(key, { status, contentType, body });
    }
    await route.fulfill({ status, contentType, body });
  } catch {
    await route.abort('timedout').catch(() => undefined);
  }
};

/** Caches `/assets/*`, `/fonts/*`, `/config.js` and images across the tests of this worker. */
export const installStaticAssetCache = async (context: BrowserContext): Promise<void> => {
  const { origin } = new URL(baseURL);
  await context.route(
    (url) => url.origin === origin && isStaticAssetPath(url.pathname),
    (route) => fulfillWithAssetCache(route),
  );
};

const TRANSIENT_NAV_ERROR =
  /TimeoutError|Timeout \d+ms exceeded|net::ERR_CONNECTION_REFUSED|net::ERR_CONNECTION_RESET|net::ERR_TIMED_OUT|net::ERR_NETWORK_CHANGED|net::ERR_ABORTED|NS_ERROR_CONNECTION_REFUSED|NS_ERROR_NET_RESET|ECONNREFUSED/;

const isTransientNavigationError = (err: unknown): boolean => {
  const message = err instanceof Error ? err.message : String(err);
  const name = err instanceof Error ? err.name : '';
  return TRANSIENT_NAV_ERROR.test(`${name}: ${message}`);
};

/** How many times a navigation is tried, and the pause before each retry. */
const NAV_ATTEMPTS = 4;
const NAV_BACKOFF_MS = [1_500, 3_000, 5_000];

/**
 * Records a retried navigation so a run shows how often the deployment refused it: a line in the
 * log and a `navigation-retry` annotation in the HTML report.
 */
const logNavigationRetry = (path: string, attempt: number, err: unknown): void => {
  const reason = (err instanceof Error ? err.message : String(err)).split('\n')[0];
  const description = `${path} attempt ${attempt} failed: ${reason}`;
  // eslint-disable-next-line no-console -- the CI log is where a flaky deployment shows up
  console.warn(`[navigation-retry] ${description}`);
  try {
    test.info().annotations.push({ type: 'navigation-retry', description });
  } catch {
    // Outside a running test there is nothing to annotate.
  }
};

/**
 * Navigates to `path`, retrying with backoff when the route or the pod briefly refuses, drops or
 * stalls the navigation (mid-redeploy, say). Any other error fails at once.
 */
export const gotoWithRetry = async (page: Page, path: string): Promise<Response | null> => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await page.goto(path, { timeout: 10_000, waitUntil: 'domcontentloaded' });
    } catch (err) {
      if (attempt >= NAV_ATTEMPTS || !isTransientNavigationError(err)) {
        throw err;
      }
      logNavigationRetry(path, attempt, err);
      await page.waitForTimeout(NAV_BACKOFF_MS[attempt - 1]);
    }
  }
};

/**
 * Opens a page on the signed-in side and waits for the Layout header — which means the auth
 * provider has hydrated and the `<Loading withOverlay>` screen is gone.
 *
 * Retries (as gotoWithRetry) when the navigation fails or the bundle never mounts. A page that
 * rendered something else (the landing page, Unauthorized, an error boundary) is not retried; on the
 * final failure the error carries the URL, a body excerpt and the console, so a run shows whether
 * the session had expired, the app crashed or the pod was down.
 */
export const gotoProtected = async (page: Page, path: string): Promise<void> => {
  const consoleMessages: string[] = [];
  const pageErrors: string[] = [];
  const onConsole = (msg: { type(): string; text(): string }) => {
    consoleMessages.push(`[${msg.type()}] ${msg.text()}`);
  };
  const onPageError = (err: Error) => {
    pageErrors.push(err.message);
  };
  page.on('console', onConsole);
  page.on('pageerror', onPageError);

  try {
    for (let attempt = 1; ; attempt++) {
      try {
        await page.goto(path, { timeout: 10_000, waitUntil: 'domcontentloaded' });
        await page.getByTestId('bc-header__header').waitFor({ timeout: 20_000 });
        break;
      } catch (err) {
        const currentUrl = page.url();
        const uncommitted =
          currentUrl === 'about:blank' || currentUrl.startsWith('chrome-error://');
        const rootEmpty = await page
          .evaluate(() => (document.getElementById('root')?.innerHTML.trim().length ?? 0) === 0)
          .catch(() => true);
        if (
          attempt >= NAV_ATTEMPTS ||
          (!uncommitted && !rootEmpty) ||
          !isTransientNavigationError(err)
        ) {
          throw err;
        }
        logNavigationRetry(path, attempt, err);
        await page.waitForTimeout(NAV_BACKOFF_MS[attempt - 1]);
      }
    }
  } catch (err) {
    const url = page.url();
    // Signed out, a protected path renders the public route set's Not Found (it has no such route),
    // and `/` renders the landing page — either way, no session.
    const signedOut = await page
      .getByTestId('landing-button__idir')
      .or(page.getByRole('heading', { name: 'Not Found' }))
      .first()
      .isVisible()
      .catch(() => false);
    const bodyText = await page
      .evaluate(() => document.body?.innerText?.slice(0, 600) ?? '(no body)')
      .catch(() => '(unavailable)');
    throw new Error(
      `gotoProtected("${path}") never showed the signed-in header.\n` +
        (signedOut
          ? '  Signed out (landing or Not Found, no header): the saved session has expired — run `npm run e2e:login`.\n'
          : '') +
        `  Current URL : ${url}\n` +
        `  Body text   : ${bodyText.replace(/\s+/g, ' ')}\n` +
        `  Console (${consoleMessages.length}): ${consoleMessages.slice(-15).join(' | ') || '(none)'}\n` +
        `  Page errors (${pageErrors.length}): ${pageErrors.join(' | ') || '(none)'}\n` +
        `  Original    : ${err instanceof Error ? err.message : String(err)}`,
    );
  } finally {
    page.off('console', onConsole);
    page.off('pageerror', onPageError);
  }
};
