import { expect, test } from '@playwright/test';

import { ANONYMOUS } from './utils';

/** Smoke test: the deployed frontend serves the landing page to an anonymous visitor. */
test.use({ storageState: ANONYMOUS });

test('landing page renders', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/CBR/i);
});
