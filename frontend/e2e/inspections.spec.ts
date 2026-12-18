import { expect, test } from './fixtures';
import {
  expectSearchDone,
  fieldMessage,
  firstRowId,
  pageHeading,
  pageSubtitle,
  requiredMarker,
} from './helpers/screens';
import { can } from './helpers/session';
import { gotoProtected } from './utils';

/**
 * Inspections: the search, an inspection's page and the Add Inspection form.
 *
 * READ-ONLY: searches run and inspections open; Add Inspection is filled only far enough to show its
 * validation and is never saved.
 */

test.describe('Inspection Search', () => {
  test.beforeEach(async ({ page }) => {
    await gotoProtected(page, '/inspection/inspection-search');
  });

  test('renders its criteria, none of them required', async ({ page }) => {
    await expect(pageHeading(page)).toHaveText('Inspection Search');
    await expect(pageSubtitle(page)).toHaveText('Find inspections and check their status');
    await expect(
      page.getByTestId('inspection-search-form').locator('.required-asterisk'),
    ).toHaveCount(0);
  });

  test('a malformed month is refused before searching', async ({ page }) => {
    await page.getByTestId('inspection-search-inspectionDateStart').fill('2026-1');
    await page.getByTestId('inspection-search-inspectionDateStart').blur();

    await expect(fieldMessage(page, 'Enter a month as yyyy/mm, e.g. 2026/01')).toBeVisible();
    await page.getByTestId('inspection-search-submit').click();
    await expect(page.getByTestId('inspection-search-results')).toHaveCount(0);
  });

  test('an end month before the start month is refused', async ({ page }) => {
    await page.getByTestId('inspection-search-inspectionDateStart').fill('2026/06');
    await page.getByTestId('inspection-search-inspectionDateEnd').fill('2026/01');
    await page.getByTestId('inspection-search-inspectionDateEnd').blur();

    await expect(fieldMessage(page, 'Must be on or after Inspection date from')).toBeVisible();
  });

  test('an empty search returns inspections', async ({ page }) => {
    await page.getByTestId('inspection-search-submit').click();
    const results = await expectSearchDone(page, 'inspection-search');

    await expect(results).toContainText(/Inspections — \d+ match(es)?/);
    for (const header of ['Id', 'Inspection Date', 'Site #', 'Structure Name', 'Status']) {
      await expect(results.getByRole('columnheader', { name: header, exact: true })).toBeVisible();
    }
  });
});

test.describe('Inspection', () => {
  test('every tab opens without an error', async ({ page }) => {
    await gotoProtected(page, '/inspection/inspection-search');
    await page.getByTestId('inspection-search-submit').click();
    await expectSearchDone(page, 'inspection-search');
    const inspectionId = await firstRowId(page, 'inspection');
    test.skip(!inspectionId, 'This environment has no inspections');

    await gotoProtected(page, `/inspection/${inspectionId}`);
    await expect(page.getByTestId('inspection-detail-loading')).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByTestId('inspection-detail-error')).toHaveCount(0);
    // "Inspection 2025/05/08 · 61-001": the date, then the structure.
    await expect(pageHeading(page)).toHaveText(/^Inspection .+ · .+/);

    for (const key of [
      'inspection',
      'condition',
      'hazards',
      'documents',
      'repairs',
      'monitoring',
    ]) {
      const tab = page.getByTestId(`inspection-tab-${key}`);
      await tab.click();
      await expect(tab, key).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByText(/could not be loaded/), key).toHaveCount(0);
    }
  });

  test('the status history opens and closes', async ({ page }) => {
    await gotoProtected(page, '/inspection/inspection-search');
    await page.getByTestId('inspection-search-submit').click();
    await expectSearchDone(page, 'inspection-search');
    const inspectionId = await firstRowId(page, 'inspection');
    test.skip(!inspectionId, 'This environment has no inspections');

    await gotoProtected(page, `/inspection/${inspectionId}`);
    await page.getByTestId('status-history-open').click();

    const dialog = page.getByTestId('status-history-dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
  });

  test('an unknown inspection says it was not found', async ({ page }) => {
    await gotoProtected(page, '/inspection/999999999');

    await expect(page.getByTestId('inspection-detail-error')).toContainText(
      'Inspection not found',
      {
        timeout: 30_000,
      },
    );
  });
});

test.describe('Add Inspection (form only — never saved)', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!can('inspectionWrite'), 'Adding an inspection needs Level 1 or above');
    await gotoProtected(page, '/inspection/new');
  });

  test('opens on the Inspection tab with its required fields marked', async ({ page }) => {
    await expect(pageHeading(page)).toHaveText('Add Inspection');
    for (const key of ['inspection', 'condition', 'hazards']) {
      await expect(page.getByTestId(`inspection-tab-${key}`)).toBeVisible();
    }
    await expect(page.getByTestId('inspection-tab-inspection')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    for (const id of ['inspection-structure', 'inspection-typeCode', 'inspection-statusCode']) {
      await expect(requiredMarker(page, id), id).toBeVisible();
    }
    await expect(page.getByTestId('inspection-outstanding-summary')).toContainText(
      /\d+ required items? outstanding/,
    );
  });

  test('Structure # is listed as outstanding from the start', async ({ page }) => {
    // Counted in the tab's list before any field is touched; beside the field only once refused.
    await expect(page.getByTestId('inspection-inspection-errors')).toContainText(
      'Structure # is required.',
    );
  });

  test('a future inspection date is refused', async ({ page }) => {
    const nextYear = new Date().getFullYear() + 1;
    const date = page.getByTestId('inspection-date');
    await date.fill(`${nextYear}/01/01`);
    await date.blur();

    await expect(fieldMessage(page, 'Date of Inspection must not be after today.')).toBeVisible();
  });

  test('the Condition tab waits for a structure', async ({ page }) => {
    await page.getByTestId('inspection-tab-condition').click();

    await expect(page.getByTestId('condition-no-structure')).toHaveText(
      'Choose the structure on the Inspection tab to see its questions.',
    );
  });
});
