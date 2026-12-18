import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * Locators and waits shared by the signed-in specs. Every selector here is one the app sets on
 * purpose (a data-testid, a role, a heading) rather than a Carbon class, except where noted.
 */

/** How long one search or report may take: a wide query on a cold Oracle cache can be slow. */
export const SEARCH_TIMEOUT_MS = 45_000;

/** The page's h1 — every screen opens with PageTitle's `<h1>`. */
export const pageHeading = (page: Page): Locator => page.getByRole('heading', { level: 1 }).first();

/** The subtitle under the h1 (Subtitle's `<p class="subtitle-section">`). */
export const pageSubtitle = (page: Page): Locator => page.locator('p.subtitle-section').first();

/** The app's single toast (NotificationProvider) — it has no test id, so its Carbon class. */
export const toast = (page: Page, kind?: 'error' | 'warning' | 'success' | 'info'): Locator =>
  page.locator(kind ? `.cds--toast-notification--${kind}` : '.cds--toast-notification');

/**
 * A side-nav section: the `<li>` that `side-nav-menu-<section>` names (Carbon puts the test id on the
 * item, not its button), holding the section's button and its menu items.
 */
const sectionItem = (page: Page, section: string): Locator =>
  page.getByTestId(`side-nav-menu-${section}`);

/** A side-nav section's button: the one carrying `aria-expanded`. */
export const sectionButton = (page: Page, section: string): Locator =>
  sectionItem(page, section).getByRole('button', { name: section, exact: true });

/**
 * A side-nav section's button — expanded nav only (Desktop Chrome is wide enough). Opens it if it
 * is closed, so its children can be read and clicked.
 */
export const openSection = async (page: Page, section: string): Promise<Locator> => {
  const button = sectionButton(page, section);
  await expect(button).toBeVisible();
  if ((await button.getAttribute('aria-expanded')) !== 'true') {
    await button.click();
  }
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  return button;
};

/** The labels of a side-nav section's children, in order. */
export const sectionItems = async (page: Page, section: string): Promise<string[]> => {
  await openSection(page, section);
  const items = sectionItem(page, section).locator('[data-testid^="side-nav-menu-item-"]');
  return (await items.allTextContents()).map((text) => text.trim());
};

/**
 * A field's label carries the required marker: `requiredLabel` appends
 * `<span class="required-asterisk" aria-hidden="true"> *</span>`.
 */
export const requiredMarker = (page: Page, fieldId: string): Locator =>
  page.locator(`label[for="${fieldId}"] .required-asterisk`);

/**
 * An inline field message with this text — Carbon's `.cds--form-requirement` under the field, used
 * for both errors (`invalidText`) and warnings (`warnText`). Scoped to that class on purpose: the
 * "outstanding" summary lists the same sentences, and a bare text match would find those instead.
 */
export const fieldMessage = (page: Page, text: string | RegExp): Locator =>
  page.locator('.cds--form-requirement').filter({ hasText: text });

/** Leaves the focused field — the moment a required-field error first shows (useFieldErrors). */
export const blur = async (field: Locator): Promise<void> => {
  await field.focus();
  await field.blur();
};

/**
 * Waits for a search to finish: the results container, with the loading skeleton gone. Gives the
 * test its own extra budget so a slow query is not cut short by the test timeout.
 */
export const expectSearchDone = async (page: Page, feature: string): Promise<Locator> => {
  test.info().setTimeout(test.info().timeout + SEARCH_TIMEOUT_MS);
  const results = page.getByTestId(`${feature}-results`);
  await expect(results.or(page.getByTestId(`${feature}-error`))).toBeVisible({
    timeout: SEARCH_TIMEOUT_MS,
  });
  await expect(page.getByTestId(`${feature}-loading`)).toHaveCount(0, {
    timeout: SEARCH_TIMEOUT_MS,
  });
  await expect(page.getByTestId(`${feature}-error`), 'the search failed').toHaveCount(0);
  return results;
};

/** The body rows of a search's results, by their `<feature>-row-<id>` test ids. */
export const resultRows = (page: Page, rowPrefix: string): Locator =>
  page.locator(`[data-testid^="${rowPrefix}-row-"]`);

/**
 * The id in a result row's test id (`site-row-123` → `123`), or undefined when the search found
 * nothing — callers skip with a reason rather than fail on an empty environment.
 */
export const firstRowId = async (page: Page, rowPrefix: string): Promise<string | undefined> => {
  const row = resultRows(page, rowPrefix).first();
  if ((await row.count()) === 0) return undefined;
  const testId = await row.getAttribute('data-testid');
  return testId?.slice(`${rowPrefix}-row-`.length);
};
