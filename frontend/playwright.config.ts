import { defineConfig, devices } from '@playwright/test';

import { baseURL, STORAGE_STATE } from './e2e/utils';

/**
 * Playwright E2E config. See e2e/README.md for how to run it.
 *
 * Targets E2E_BASE_URL (or BASE_URL), defaulting to http://localhost:3000. Signed-in specs run
 * against that environment's real backend and Oracle data — read-only, except
 * inventory-write.spec.ts, which creates records and deletes them again (e2e/README.md).
 *
 * Auth:
 *   1. The `setup` project (e2e/auth.setup.ts) signs in with IDIR — programmatically when
 *      E2E_IDIR_USER / E2E_IDIR_PASSWORD / E2E_IDIR_TOTP_SECRET are set (CI), otherwise by waiting for
 *      a person (`npm run e2e:login`) — and saves the session to STORAGE_STATE.
 *   2. `chromium` starts every test from that state; e2e/fixtures.ts writes it back after each one.
 *   Anonymous specs opt out with `test.use({ storageState: ANONYMOUS })`.
 */
export default defineConfig({
  // A test's own ceiling. Searches against a cold Oracle cache can take a while; each search helper
  // adds its own budget on top (e2e/helpers/screens.ts).
  timeout: 90_000,
  testDir: './e2e',
  // Serial. Every test shares one rotating refresh token through STORAGE_STATE; parallel workers
  // would race its renewal and leave some contexts signed out.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [['line'], ['list', { printSteps: true }], ['html', { open: 'never' }]],
  use: {
    baseURL,
    // Never trace in CI: a trace embeds the context's storage — the test account's tokens — and CI
    // uploads playwright-report as an artifact. Reproduce locally with traces instead.
    trace: process.env.CI ? 'off' : 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  projects: [
    {
      name: 'setup',
      testMatch: /auth\.setup\.ts/,
      // Keycloak → Azure AD → TOTP, and the TOTP helper may wait for a fresh 30 s window.
      timeout: 60_000,
      // No trace, screenshot or video for sign-in: a trace records every action's arguments
      // verbatim, and a screenshot can catch the MFA page.
      use: { ...devices['Desktop Chrome'], trace: 'off', screenshot: 'off', video: 'off' },
    },
    {
      name: 'chromium',
      // Desktop Chrome is 1280 px wide: Carbon's lg breakpoint, so the side nav starts expanded and
      // sections are `side-nav-menu-*` (on md and below they are the collapsed rail's buttons).
      use: { ...devices['Desktop Chrome'], storageState: STORAGE_STATE },
      dependencies: ['setup'],
    },
  ],
});
