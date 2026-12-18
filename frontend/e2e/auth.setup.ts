import { existsSync, statSync } from 'node:fs';

import { expect, test as setup, type Locator, type Page } from '@playwright/test';

import { freshTotp } from './totp';
import { gotoWithRetry, STORAGE_STATE } from './utils';

/**
 * Signs in once and saves the session for every other project (see playwright.config.ts).
 *
 * In priority order:
 *
 *   1. A saved session younger than SESSION_REUSE_MS → reused as is.
 *   2. E2E_IDIR_USER and E2E_IDIR_PASSWORD set → signs in programmatically; with
 *      E2E_IDIR_TOTP_SECRET also set it answers the MFA prompt with a generated code (e2e/totp.ts).
 *      This is how CI runs.
 *   3. Otherwise → opens the browser and waits for a person to sign in (`npm run e2e:login`).
 *
 * ## IDIR and MFA
 *
 * CBR signs in through the BC Gov realm's **IDIR - MFA** integration (`kc_idp_hint=azureidir`),
 * which hands over to Azure AD and asks for a second factor. E2E_IDIR_TOTP_SECRET is the base32 key
 * of the test account's "authenticator app" sign-in method, per BC Gov SSO's "Automating MFA with
 * TOTP" — see e2e/README.md for how to get it. It IS the second factor: keep it in a masked secret.
 *
 * Nothing secret reaches the HTML report, which CI uploads: the setup project has trace and
 * screenshots off (playwright.config.ts), and the password and code are typed with `fillSecret`.
 */

/** Where the app lands after sign-in: the protected `/` redirects to LANDING_AFTER_LOGIN. */
const LANDING_PATH = '/dashboard';

/**
 * How long a saved session is reused before signing in again. Every test writes the state back
 * (e2e/fixtures.ts), so this counts from the last test, not the sign-in. Kept under the realm's
 * ~30-minute refresh-token life.
 */
const SESSION_REUSE_MS = 20 * 60_000;

/** How long a person gets to finish an interactive sign-in. */
const INTERACTIVE_SIGN_IN_MS = 5 * 60_000;

const onLanding = (url: URL): boolean => url.pathname.startsWith(LANDING_PATH);

/**
 * Types a value without it reaching the report. `fill()` and the keyboard APIs put the value in the
 * step title (`Fill "<password>"`); `evaluate()` is titled just "Evaluate". The input event is what
 * the Microsoft form listens for, so this reads as typing to it.
 */
const fillSecret = async (locator: Locator, value: string): Promise<void> => {
  await locator.waitFor();
  await locator.evaluate((el, v) => {
    const input = el as HTMLInputElement;
    input.focus();
    input.value = v;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
};

/**
 * Answers the Entra MFA prompt with a TOTP code. If the account's default method is something else
 * (usually an Authenticator push), switches to "Use a verification code" first. If no prompt shows
 * at all — conditional access does not always ask — returns quietly.
 */
const completeTotpChallenge = async (page: Page, secret: string): Promise<void> => {
  const codeInput = page.locator('input[name="otc"], #idTxtBx_SAOTCC_OTC').first();
  const otherWay = page.locator('#signInAnotherWay').first();
  const backToApp = page.waitForURL(onLanding, { timeout: 30_000 });

  const first = await Promise.race([
    codeInput.waitFor({ timeout: 30_000 }).then(() => 'code' as const),
    otherWay.waitFor({ timeout: 30_000 }).then(() => 'other' as const),
    backToApp.then(() => 'done' as const),
  ]).catch(() => 'none' as const);
  backToApp.catch(() => undefined);

  if (first === 'done' || first === 'none') return;

  if (first === 'other') {
    await otherWay.click();
    await page.locator('[data-value="PhoneAppOTP"]').first().click();
    await codeInput.waitFor({ timeout: 30_000 });
  }

  await fillSecret(codeInput, await freshTotp(secret));
  await page
    .locator('#idSubmit_SAOTCC_Continue, input[type="submit"], button[type="submit"]')
    .first()
    .click();
};

/**
 * Clears the screens Microsoft can show between MFA and the redirect back, in whatever order:
 * "Pick an account" (the tile is matched on the account's own address, so a stray second tile is
 * never picked) and "Stay signed in?" (answered No). Returns once back on the landing path, or after
 * 60 s — the caller's own waitForURL is what fails the run if the redirect never comes.
 */
const finishPostMfaPrompts = async (page: Page, idirUser: string): Promise<void> => {
  const localPart = idirUser.split('\\').pop()!.split('@')[0];
  const escaped = localPart.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const pickAccount = page.getByRole('heading', { name: /pick an account/i });
  const accountTile = page.getByText(new RegExp(`^${escaped}@`, 'i')).first();
  const staySignedIn = page.locator('input#idBtn_Back, input[value="No"]').first();

  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (onLanding(new URL(page.url()))) return;

    if (await pickAccount.isVisible().catch(() => false)) {
      await accountTile.click();
      await pickAccount.waitFor({ state: 'hidden', timeout: 30_000 }).catch(() => undefined);
    } else if (await staySignedIn.isVisible().catch(() => false)) {
      await staySignedIn.click();
      await staySignedIn.waitFor({ state: 'hidden', timeout: 30_000 }).catch(() => undefined);
    } else {
      await page.waitForTimeout(500);
    }
  }
};

setup('sign in with IDIR', async ({ page, context }) => {
  if (
    existsSync(STORAGE_STATE) &&
    Date.now() - statSync(STORAGE_STATE).mtimeMs < SESSION_REUSE_MS
  ) {
    return;
  }

  const idirUser = process.env.E2E_IDIR_USER;
  const idirPassword = process.env.E2E_IDIR_PASSWORD;
  const totpSecret = process.env.E2E_IDIR_TOTP_SECRET;
  const programmatic = Boolean(idirUser && idirPassword);

  if (!programmatic && process.env.CI) {
    throw new Error(
      'E2E_IDIR_USER and E2E_IDIR_PASSWORD are not set, and CI cannot sign in interactively. ' +
        'Add them (and E2E_IDIR_TOTP_SECRET) as repository secrets.',
    );
  }
  if (!programmatic) {
    setup.setTimeout(INTERACTIVE_SIGN_IN_MS + 60_000);
  }

  await gotoWithRetry(page, '/');
  await page.getByTestId('landing-button__idir').click();

  if (programmatic) {
    // The sign-in pages are on other origins: Keycloak (loginproxy) hands straight over to Azure AD
    // (login.microsoftonline.com) because of the azureidir hint.
    await page.waitForURL(/loginproxy|login\.microsoftonline\.com|logon/i, { timeout: 30_000 });

    await page.locator('input[type="email"], input[name="loginfmt"]').first().fill(idirUser!);
    await page.locator('input[type="submit"], button[type="submit"]').first().click();

    await fillSecret(
      page.locator('input[type="password"], input[name="passwd"]').first(),
      idirPassword!,
    );
    await page.locator('input[type="submit"], button[type="submit"]').first().click();

    if (totpSecret) {
      await completeTotpChallenge(page, totpSecret);
    }

    await finishPostMfaPrompts(page, idirUser!);
  }

  // Back through /authCallback, where the code is exchanged, to the protected `/` → /dashboard.
  await page.waitForURL(onLanding, {
    timeout: programmatic ? 30_000 : INTERACTIVE_SIGN_IN_MS,
  });

  // Auth and roles resolved: the Dashboard link is in every CBR role's menu.
  await expect(page.getByTestId('side-nav-link-Dashboard')).toBeVisible({ timeout: 30_000 });

  await context.storageState({ path: STORAGE_STATE });
});
