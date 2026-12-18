import { expect, test, type Page } from './fixtures';
import {
  blur,
  expectSearchDone,
  fieldMessage,
  firstRowId,
  pageHeading,
  pageSubtitle,
  requiredMarker,
  resultRows,
} from './helpers/screens';
import { can } from './helpers/session';
import { gotoProtected } from './utils';

/**
 * Inventory: Site Search, Site, Structure Search, Structure, Add Site and Add Structure.
 *
 * READ-ONLY against the environment's data: searches run and records open, but nothing is ever
 * saved — the add forms are filled only far enough to show their validation, and inline edits are
 * cancelled. Steps that need a record skip with a reason when the environment has none.
 */

/** Runs an empty Site Search (it returns every site, a page at a time) and returns a site id. */
const anySiteId = async (page: Page): Promise<string | undefined> => {
  await gotoProtected(page, '/inventory/site-search');
  await page.getByTestId('site-search-submit').click();
  await expectSearchDone(page, 'site-search');
  return firstRowId(page, 'site');
};

/** Runs an empty Structure Search and returns a structure id. */
const anyStructureId = async (page: Page): Promise<string | undefined> => {
  await gotoProtected(page, '/inventory/structure-search');
  await page.getByTestId('structure-search-submit').click();
  await expectSearchDone(page, 'structure-search');
  return firstRowId(page, 'structure');
};

test.describe('Site Search', () => {
  test.beforeEach(async ({ page }) => {
    await gotoProtected(page, '/inventory/site-search');
  });

  test('renders its criteria, none of them required', async ({ page }) => {
    await expect(pageHeading(page)).toHaveText('Site Search');
    await expect(pageSubtitle(page)).toHaveText('Find a site and open its record');
    const form = page.getByTestId('site-search-form');
    for (const label of [
      'Site #',
      'Project file ID#',
      'Br.',
      'Forest service road',
      'Crossing name',
    ]) {
      // First: a lookup's label names its list box as well as its input.
      await expect(form.getByLabel(label, { exact: true }).first()).toBeVisible();
    }
    await expect(form.locator('.required-asterisk')).toHaveCount(0);
    await expect(page.getByTestId('site-search-reset')).toBeEnabled();
    await expect(page.getByTestId('site-search-submit')).toBeEnabled();
  });

  test('Management Area waits for a forest district', async ({ page }) => {
    await expect(page.getByTestId('site-search-managementOrgUnit')).toContainText(
      'Select a forest district first',
    );
  });

  test('a non-numeric kilometre is refused before searching', async ({ page }) => {
    await page.getByTestId('site-search-kiloStart').fill('abc');

    await expect(fieldMessage(page, 'Kilometres must be a number, e.g. 12.5')).toBeVisible();
    await page.getByTestId('site-search-submit').click();
    await expect(page.getByTestId('site-search-results')).toHaveCount(0);
  });

  test('an empty search returns sites, and a Site # opens its site', async ({ page }) => {
    await page.getByTestId('site-search-submit').click();
    const results = await expectSearchDone(page, 'site-search');

    await expect(results).toContainText(/Sites — \d+ match(es)?/);
    const siteId = await firstRowId(page, 'site');
    test.skip(!siteId, 'This environment has no sites');

    await resultRows(page, 'site').first().getByRole('link', { name: siteId }).click();
    await expect(page).toHaveURL(new RegExp(`/inventory/site/${siteId}$`));
    await expect(pageHeading(page)).toHaveText(`Site ${siteId}`);
  });

  test('Clear empties the criteria', async ({ page }) => {
    await page.getByTestId('site-search-siteId').fill('ABC');
    await page.getByTestId('site-search-reset').click();

    await expect(page.getByTestId('site-search-siteId')).toHaveValue('');
  });
});

test.describe('Site', () => {
  test('shows the site read-only, with its edit control only for editors', async ({ page }) => {
    const siteId = await anySiteId(page);
    test.skip(!siteId, 'This environment has no sites');

    await gotoProtected(page, `/inventory/site/${siteId}`);
    await expect(page.getByTestId('site-detail-loading')).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByTestId('site-detail-error')).toHaveCount(0);
    await expect(pageHeading(page)).toHaveText(`Site ${siteId}`);
    await expect(pageSubtitle(page)).toHaveText(
      'Location, tenure and access for this crossing site.',
    );
    await expect(
      page.getByTestId('site-detail-card').getByRole('heading', { name: 'Site' }),
    ).toBeVisible();

    const edit = page.getByTestId('site-detail-edit');
    if (!(can('write') || can('destructive'))) {
      await expect(edit).toHaveCount(0);
      return;
    }
    // Open the inline editor and leave it again — never Save.
    await edit.click();
    await expect(page.getByTestId('site-detail-save')).toBeVisible();
    await page.getByTestId('site-detail-cancel').click();
    await expect(page.getByTestId('site-detail-save')).toHaveCount(0);
    await expect(edit).toBeVisible();
  });

  test('an unknown site says it could not be loaded', async ({ page }) => {
    await gotoProtected(page, '/inventory/site/NO-SUCH-SITE-E2E');

    await expect(page.getByTestId('site-detail-error')).toBeVisible({ timeout: 30_000 });
  });
});

test.describe('Structure Search', () => {
  test.beforeEach(async ({ page }) => {
    await gotoProtected(page, '/inventory/structure-search');
  });

  test('renders its criteria, none of them required', async ({ page }) => {
    await expect(pageHeading(page)).toHaveText('Structure Search');
    await expect(pageSubtitle(page)).toHaveText('Find a structure and open its record');
    await expect(
      page.getByTestId('structure-search-form').locator('.required-asterisk'),
    ).toHaveCount(0);
  });

  test('a malformed year is refused before searching', async ({ page }) => {
    // The year ranges are behind Show more filters.
    await page.getByTestId('structure-search-more').click();
    const year = page.getByTestId('structure-search-yearBuiltStart');
    await year.fill('20');
    await year.blur();

    await expect(fieldMessage(page, 'Enter a year as yyyy, e.g. 2030')).toBeVisible();
    await page.getByTestId('structure-search-submit').click();
    await expect(page.getByTestId('structure-search-results')).toHaveCount(0);
  });

  test('an empty search returns structures, and a Structure # opens its page', async ({ page }) => {
    await page.getByTestId('structure-search-submit').click();
    const results = await expectSearchDone(page, 'structure-search');

    await expect(results).toContainText(/Structures — \d+ match(es)?/);
    const structureId = await firstRowId(page, 'structure');
    test.skip(!structureId, 'This environment has no structures');

    const row = resultRows(page, 'structure').first();
    // The first link in the row is the Structure # (the Site # one opens a new tab).
    await row.getByRole('link').first().click();
    await expect(page).toHaveURL(new RegExp(`/inventory/structure/${structureId}$`));
    await expect(pageHeading(page)).toHaveText(/^Structure /);
  });

  test('row actions match the role', async ({ page }) => {
    await page.getByTestId('structure-search-submit').click();
    await expectSearchDone(page, 'structure-search');
    const structureId = await firstRowId(page, 'structure');
    test.skip(!structureId, 'This environment has no structures');

    // Archive (or Unarchive, on an archived row) and Delete sit on each row, for Level 2 and up.
    const row = resultRows(page, 'structure').first();
    const archive = row.locator(
      '[data-testid^="structure-archive-"], [data-testid^="structure-unarchive-"]',
    );
    const remove = row.locator('[data-testid^="structure-delete-"]');
    if (can('destructive')) {
      await expect(archive).toBeEnabled();
      await expect(remove).toBeEnabled();
    } else {
      await expect(archive).toHaveCount(0);
      await expect(remove).toHaveCount(0);
    }
  });
});

test("a ?siteId= link searches that site's structures straight away", async ({ page }) => {
  const siteId = await anySiteId(page);
  test.skip(!siteId, 'This environment has no sites');

  await gotoProtected(page, `/inventory/structure-search?siteId=${encodeURIComponent(siteId!)}`);

  await expectSearchDone(page, 'structure-search');
});

test.describe('Structure', () => {
  test('every tab opens without an error', async ({ page }) => {
    const structureId = await anyStructureId(page);
    test.skip(!structureId, 'This environment has no structures');

    await gotoProtected(page, `/inventory/structure/${structureId}`);
    await expect(page.getByTestId('structure-detail-loading')).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByTestId('structure-detail-error')).toHaveCount(0);
    await expect(pageHeading(page)).toHaveText(/^Structure /);

    const tabs = page.locator('[data-testid^="structure-tab-"]');
    const count = await tabs.count();
    expect(
      count,
      'Information, Details, Documents & Photos, Inspections, Repairs, Monitoring at least',
    ).toBeGreaterThanOrEqual(6);
    for (let i = 0; i < count; i++) {
      const tab = tabs.nth(i);
      const name = (await tab.textContent())?.trim();
      await tab.click();
      await expect(tab, `tab ${name}`).toHaveAttribute('aria-selected', 'true');
      // No tab's own load failed: none of the red "could not be loaded" notices.
      await expect(page.getByText(/could not be loaded/), `tab ${name}`).toHaveCount(0);
    }
  });

  test('Documents & Photos lists the files, or says there are none', async ({ page }) => {
    const structureId = await anyStructureId(page);
    test.skip(!structureId, 'This environment has no structures');

    await gotoProtected(page, `/inventory/structure/${structureId}`);
    await page.getByTestId('structure-tab-documents').click();

    const tab = page.getByTestId('structure-documents-tab');
    await expect(page.getByTestId('structure-documents-loading')).toHaveCount(0, {
      timeout: 30_000,
    });
    await expect(page.getByTestId('structure-documents-error')).toHaveCount(0);
    await expect(
      tab
        .getByTestId('structure-documents-empty')
        .or(tab.locator('[data-testid^="structure-document-"]').first()),
    ).toBeVisible();
    // Adding documents is for destructive roles only.
    await expect(page.getByTestId('structure-documents-add')).toHaveCount(
      can('destructive') ? 1 : 0,
    );
  });

  test('an unknown structure says it was not found', async ({ page }) => {
    await gotoProtected(page, '/inventory/structure/999999999');

    await expect(page.getByTestId('structure-detail-error')).toContainText('Structure not found', {
      timeout: 30_000,
    });
  });
});

test.describe('Add Site (form only — never saved)', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!can('destructive'), 'Adding a site needs Level 2, P.Eng or Inspection Reviewer');
    await gotoProtected(page, '/inventory/add-site');
  });

  test('marks its required fields and counts what is outstanding', async ({ page }) => {
    await expect(pageHeading(page)).toHaveText('Add Site');
    for (const id of [
      'site-form-siteId',
      'site-form-crossingSiteStatusCode',
      'site-form-crossingSiteTypeCode',
      'site-form-structureInspectionStatusCode',
      'site-form-forestFileId',
    ]) {
      await expect(requiredMarker(page, id), id).toBeVisible();
    }
    // No banner above the tab (business, 2026-12-01): the tab's own list says what is outstanding.
    await expect(page.getByTestId('add-site-outstanding')).toContainText('Site # is required.');
  });

  test('a required field says so once it is left empty', async ({ page }) => {
    await blur(page.getByTestId('site-form-siteId'));

    await expect(fieldMessage(page, 'Site # is required.')).toBeVisible();
  });

  test('Site # is upper-cased on leaving it', async ({ page }) => {
    const siteNumber = page.getByTestId('site-form-siteId');
    await siteNumber.fill('e2e-lower');
    await siteNumber.blur();

    await expect(siteNumber).toHaveValue('E2E-LOWER');
  });

  test('a Site # already in use is flagged as you type', async ({ page }) => {
    const existing = await anySiteId(page);
    test.skip(!existing, 'This environment has no sites');
    await gotoProtected(page, '/inventory/add-site');

    await page.getByTestId('site-form-siteId').fill(existing!);

    await expect(fieldMessage(page, 'A site with this number already exists.')).toBeVisible({
      timeout: 15_000,
    });
  });

  test('coordinates outside BC warn without blocking', async ({ page }) => {
    await page.getByTestId('site-form-latitudeDegrees').fill('30');

    await expect(fieldMessage(page, 'Outside BC — latitude is usually 48–60.')).toBeVisible();
  });

  test('leaving with unsaved changes asks first', async ({ page }) => {
    await page.getByTestId('site-form-crossingName').fill('E2E — never saved');
    await page.getByTestId('add-site-cancel').click();

    const dialog = page.getByRole('dialog', { name: /Leave without saving\?/ });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Leave' }).click();
    await expect(page).toHaveURL(/\/inventory\/site-search$/);
  });
});

test.describe('Add Structure (form only — never saved)', () => {
  test('marks its required fields and counts what is outstanding', async ({ page }) => {
    test.skip(
      !can('destructive'),
      'Adding a structure needs Level 2, P.Eng or Inspection Reviewer',
    );
    const siteId = await anySiteId(page);
    test.skip(!siteId, 'This environment has no sites');

    await gotoProtected(page, `/inventory/site/${encodeURIComponent(siteId!)}/add-structure`);

    await expect(pageHeading(page)).toHaveText('Add Structure');
    await expect(pageSubtitle(page)).toHaveText(`A new structure for site ${siteId}.`);
    await expect(page.getByTestId('add-structure-site')).toHaveValue(siteId!);
    for (const id of ['add-structure-name', 'add-structure-type']) {
      await expect(requiredMarker(page, id), id).toBeVisible();
    }
    await expect(page.getByTestId('add-structure-outstanding-summary')).toContainText(
      /\d+ required items? outstanding/,
    );

    await blur(page.getByTestId('add-structure-name'));
    await expect(fieldMessage(page, 'Structure # is required.')).toBeVisible();
  });
});
