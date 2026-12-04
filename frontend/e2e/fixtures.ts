import { test as base } from '@playwright/test';

import { installStaticAssetCache, STORAGE_STATE } from './utils';

/**
 * The `test` every signed-in spec imports, instead of `@playwright/test`'s.
 *
 * WHY: BC Gov SSO issues a **rotating** refresh token — each renewal mints a new one and invalidates
 * the one before. Every test's context is created from the same saved state (playwright.config.ts),
 * so if test 1 renews, test 2 would start from a refresh token that has already been spent: renewal
 * refused, and every later test fails on auth rather than on what it tests. So the state — the
 * oidc user in localStorage, see e2e/utils — is written back after each test.
 *
 * Safe only because the suite runs serially (`workers: 1`): no two contexts ever hold the same
 * refresh token at once. The setup project saves the first state itself and uses the base `test`.
 */
export const test = base.extend<{ persistRotatedSession: void }>({
  // Overridden rather than done in an auto fixture: the route has to be on the context before the
  // page exists. The second parameter is Playwright's `use`, renamed — calling it `use` inside a
  // function named `page` makes the react-hooks lint rule read it as React's `use` hook.
  page: async ({ context }, runTest) => {
    await installStaticAssetCache(context);
    const page = await context.newPage();
    await runTest(page);
  },

  persistRotatedSession: [
    async ({ context }, use) => {
      await use();
      // May fail if the test closed its own context; the next test then starts from the last good
      // state, which is still valid unless this test renewed.
      await context.storageState({ path: STORAGE_STATE }).catch(() => undefined);
    },
    { auto: true },
  ],
});

export { expect } from '@playwright/test';
export type { Locator, Page } from '@playwright/test';
