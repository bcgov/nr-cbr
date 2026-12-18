import { expect, test, type Locator, type Page } from './fixtures';
import { apiDelete, apiGet, CleanupStack, runSuffix } from './helpers/api';
import { expectSearchDone, pageHeading } from './helpers/screens';
import { can } from './helpers/session';
import { gotoProtected } from './utils';

/**
 * Inventory writes: a site and a culvert, from creation through edits to deletion.
 *
 * WRITES TO THE ENVIRONMENT. Every write goes through the UI, as a user would make it; every record
 * is registered for deletion through the API the moment its key is known, and deleted whether the
 * test passes or fails (helpers/api.ts `CleanupStack`). The test ends by deleting the structure and
 * the site through the UI too, so cleanup normally has nothing left to do.
 *
 * Created records are named `E2E…` (Site # and Structure #), so anything a broken cleanup leaves
 * behind is easy to find.
 *
 * Inspections are deliberately not written: one created in the app (In Progress or Submitted) can
 * never be deleted — only an offline one can — and it would pin its structure and site in place too.
 *
 * No seeded data. The site needs a road LRMOPS knows, which no test can create, so one is borrowed
 * at runtime from an existing crossing site whose road lies in a single district.
 *
 * Never retried: a retry would create a second set of records.
 */

test.describe.configure({ retries: 0 });

interface Paged<T> {
  content: T[];
}
interface SiteRow {
  id: string;
}
interface SiteDetail {
  crossingSiteTypeCode: string | null;
  forestFileId: string | null;
  roadSectionId: string | null;
}
interface RoadSection {
  districts: unknown[];
}
interface Documents {
  documents: { id: string; filename: string }[];
}

/** How many existing sites are tried for a usable road before giving up. */
const ROAD_CANDIDATES = 25;

/**
 * A road for the new site: the Project File ID# and Br. of an existing crossing site, where that
 * road lies in exactly one district — so choosing it fills Forest District without the pop-up.
 */
const borrowRoad = async (
  page: Page,
): Promise<{ forestFileId: string; roadSectionId: string } | undefined> => {
  const sites = await apiGet<Paged<SiteRow>>(page, '/v1/sites/search', {
    pageSize: String(ROAD_CANDIDATES),
  });
  for (const { id } of sites?.content ?? []) {
    const site = await apiGet<SiteDetail>(page, `/v1/sites/${encodeURIComponent(id)}`);
    if (site?.crossingSiteTypeCode !== 'CRS' || !site.forestFileId || !site.roadSectionId) continue;
    const road = await apiGet<RoadSection>(page, '/v1/roads', {
      forestFileId: site.forestFileId,
      roadSectionId: site.roadSectionId,
    });
    if (road?.districts.length === 1) {
      return { forestFileId: site.forestFileId, roadSectionId: site.roadSectionId };
    }
  }
  return undefined;
};

/** Picks the first real option of a native select, skipping the blank and any of `except`. */
const selectFirstOption = async (select: Locator, except: string[] = []): Promise<string> => {
  await expect(select).toBeEnabled({ timeout: 15_000 });
  await expect
    .poll(async () => (await select.locator('option').count()) > 1, { timeout: 15_000 })
    .toBe(true);
  const values = await select
    .locator('option')
    .evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
  const value = values.find((candidate) => candidate !== '' && !except.includes(candidate));
  if (!value) throw new Error(`No usable option in ${await select.getAttribute('id')}`);
  await select.selectOption(value);
  return value;
};

/** The smallest well-formed PDF: one empty page. Clean for the virus scan, and a few hundred bytes. */
const TINY_PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n' +
    '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 72 72]>>endobj\n' +
    'trailer<</Root 1 0 R>>\n%%EOF\n',
);

/** Sources that also need Year Added to Inventory (structureRules SOURCES_NEEDING_YEAR_ADDED). */
const SOURCES_NEEDING_YEAR_ADDED = ['IR', 'INSR', 'ITM', 'IFS', 'IIO'];

/**
 * The run's records, deleted in `afterEach` rather than a `finally` in the test: on a timeout the
 * test body is abandoned and the page closed before a `finally` could use it, while `afterEach` runs
 * with the page still open.
 */
let cleanup = new CleanupStack();

test.afterEach(async () => {
  await cleanup.run();
});

test('a site and a culvert: add, edit, comment, attach, delete', async ({ page }) => {
  test.skip(
    !can('destructive'),
    'Adding and deleting sites needs Level 2, P.Eng or Inspection Reviewer',
  );
  test.setTimeout(240_000);

  const suffix = runSuffix();
  const siteId = `E2E${suffix}`;
  const structureName = `E2E${suffix}`;
  const crossingName = `E2E crossing ${suffix}`;
  cleanup = new CleanupStack();
  let structureId: string | undefined;

  await gotoProtected(page, '/inventory/add-site');
  const road = await borrowRoad(page);
  test.skip(!road, `None of ${ROAD_CANDIDATES} sites has a road in a single district`);

  await test.step('Add Site saves a new crossing site', async () => {
    await expect(pageHeading(page)).toHaveText('Add Site');
    await page.getByTestId('site-form-siteId').fill(siteId);
    await page.getByTestId('site-form-crossingSiteStatusCode').selectOption('ACT');
    await page.getByTestId('site-form-crossingSiteTypeCode').selectOption('CRS');
    await page.getByTestId('site-form-structureInspectionStatusCode').selectOption('INS');
    await page.getByTestId('site-form-forestFileId').fill(road!.forestFileId);
    await page.getByTestId('site-form-roadSectionId').fill(road!.roadSectionId);
    await page.getByTestId('site-form-roadSectionId').blur();
    await page.getByTestId('site-form-crossingName').fill(crossingName);
    await page.getByTestId('site-form-pointOfCommencementDistance').fill('1.5');
    // 50° N, 122° W — the form takes the longitude unsigned and stores it negative.
    await page.getByTestId('site-form-latitudeDegrees').fill('50');
    await page.getByTestId('site-form-latitudeMinutes').fill('0');
    await page.getByTestId('site-form-latitudeSeconds').fill('0');
    await page.getByTestId('site-form-longitudeDegrees').fill('122');
    await page.getByTestId('site-form-longitudeMinutes').fill('0');
    await page.getByTestId('site-form-longitudeSeconds').fill('0');

    // The road resolves and fills the district: nothing is left outstanding. Saving before then
    // is refused, since Forest District is still empty while the road is being looked up.
    await expect(page.getByTestId('add-site-outstanding')).toHaveCount(0, { timeout: 20_000 });

    const created = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        new URL(response.url()).pathname.endsWith('/v1/sites'),
    );
    await page.getByTestId('add-site-save').click();
    const response = await created;
    if (response.ok()) {
      cleanup.defer(`site ${siteId}`, () => apiDelete(page, `/v1/sites/${siteId}`));
    }
    expect(response.status(), await response.text()).toBe(200);

    await expect(page).toHaveURL(new RegExp(`/inventory/site/${siteId}$`));
    await expect(pageHeading(page)).toHaveText(`Site ${siteId}`);
    await expect(page.getByTestId('site-detail-card')).toContainText(crossingName, {
      ignoreCase: true,
    });
  });

  await test.step('Editing the site saves the change', async () => {
    const renamed = `${crossingName} edited`;
    await page.getByTestId('site-detail-edit').click();
    await page.getByTestId('site-form-crossingName').fill(renamed);
    await page.getByTestId('site-detail-save').click();

    await expect(page.getByTestId('site-detail-save')).toHaveCount(0, { timeout: 20_000 });
    await page.reload();
    await expect(page.getByTestId('site-detail-card')).toContainText(renamed, {
      ignoreCase: true,
      timeout: 30_000,
    });
  });

  await test.step('Add Structure saves a culvert on the site', async () => {
    await page.getByTestId('site-detail-add-structure').click();
    await expect(page).toHaveURL(new RegExp(`/inventory/site/${siteId}/add-structure$`));
    await expect(pageHeading(page)).toHaveText('Add Structure');

    await page.getByTestId('add-structure-name').fill(structureName);
    await page.getByTestId('add-structure-type').selectOption('CUL');
    await selectFirstOption(page.getByTestId('structure-sourceCode'), SOURCES_NEEDING_YEAR_ADDED);
    await page.getByTestId('culvert-culvertNumber').fill('1');
    await page.getByTestId('culvert-lengthMetres').fill('12');
    await page.getByTestId('culvert-openingHeightMm').fill('900');
    await page.getByTestId('culvert-openingWidthMm').fill('900');
    // Not open-bottom (it needs a substructure too) and not Other (it needs details).
    await selectFirstOption(page.getByTestId('culvert-culvertTypeCode'), ['OPN']);
    await selectFirstOption(page.getByTestId('culvert-materialCode'), ['OTH']);

    await expect(page.getByTestId('add-structure-outstanding-summary')).toHaveCount(0, {
      timeout: 15_000,
    });

    const created = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        new URL(response.url()).pathname.endsWith('/v1/structures'),
    );
    await page.getByTestId('add-structure-save').click();
    const response = await created;
    if (response.ok()) {
      structureId = ((await response.json()) as { id: string }).id;
      const id = structureId;
      // Documents block a structure's delete, so they go first — registered after, run before.
      cleanup.defer(`structure ${id}`, () => apiDelete(page, `/v1/structures/${id}`));
      cleanup.defer(`documents of structure ${id}`, async () => {
        const listed = await apiGet<Documents>(page, `/v1/structures/${id}/documents`);
        for (const document of listed?.documents ?? []) {
          await apiDelete(page, `/v1/structures/${id}/documents/${document.id}`);
        }
      });
    }
    expect(response.status(), await response.text()).toBe(201);

    await expect(page).toHaveURL(new RegExp(`/inventory/structure/${structureId}$`));
    await expect(pageHeading(page)).toHaveText(/^Structure /);
    await expect(page.getByTestId('structure-detail-error')).toHaveCount(0);
  });

  await test.step('A general comment is added', async () => {
    const text = `E2E comment ${suffix}`;
    // Comments are on the Details tab; the page opens on Information.
    await page.getByTestId('structure-tab-details').click();
    const card = page.getByTestId('structure-section-comments');
    await card.getByTestId('structure-section-comments-add').click();
    await page.getByTestId('comment-text').fill(text);
    await page.getByTestId('comment-save').click();

    await expect(page.getByTestId('comment-dialog')).toHaveCount(0, { timeout: 20_000 });
    await expect(card).toContainText(text, { timeout: 20_000 });
  });

  await test.step('A document is attached', async () => {
    const filename = `e2e-${suffix.toLowerCase()}.pdf`;
    await page.getByTestId('structure-tab-documents').click();
    await expect(page.getByTestId('structure-documents-loading')).toHaveCount(0, {
      timeout: 30_000,
    });
    await page.getByTestId('structure-documents-add').click();

    await page
      .locator('.documents-add input[type="file"]')
      .setInputFiles({ name: filename, mimeType: 'application/pdf', buffer: TINY_PDF });
    await selectFirstOption(page.locator('select[id^="add-file-type-"]'), ['OTH']);
    await page.getByRole('button', { name: 'Save files' }).click();

    await expect(page.getByTestId('add-files-batch-error')).toHaveCount(0);
    // Until the upload is stored: the button reads "Adding files…" meanwhile, so "Save files"
    // going is not the end of it. Ask for the document itself.
    await expect
      .poll(
        async () =>
          (await apiGet<Documents>(page, `/v1/structures/${structureId}/documents`))?.documents.map(
            (document) => document.filename,
          ) ?? [],
        { timeout: 60_000 },
      )
      .toContain(filename);
  });

  await test.step('The structure is deleted from Structure Search', async () => {
    // The document blocks the delete; removing it is cleanup, not what this step tests.
    const listed = await apiGet<Documents>(page, `/v1/structures/${structureId}/documents`);
    for (const document of listed?.documents ?? []) {
      await apiDelete(page, `/v1/structures/${structureId}/documents/${document.id}`);
    }

    await gotoProtected(page, `/inventory/structure-search?siteId=${siteId}`);
    await expectSearchDone(page, 'structure-search');
    const row = page.getByTestId(`structure-row-${structureId}`);
    // Delete sits on the row itself; there is no selection any more.
    await page.getByTestId(`structure-delete-${structureId}`).click();
    const dialog = page.getByRole('dialog', { name: /^Delete structure / });
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();

    await expect(row).toHaveCount(0, { timeout: 20_000 });
    expect(await apiGet(page, `/v1/structures/${structureId}`)).toBeUndefined();
  });

  await test.step('The site is deleted from Site Search', async () => {
    await gotoProtected(page, '/inventory/site-search');
    await page.getByTestId('site-search-siteId').fill(siteId);
    await page.getByTestId('site-search-submit').click();
    await expectSearchDone(page, 'site-search');
    await page.getByTestId(`site-delete-${siteId}`).click();
    const dialog = page.getByRole('dialog', { name: 'Delete site' });
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();

    await expect(page.getByTestId(`site-delete-${siteId}`)).toHaveCount(0, { timeout: 20_000 });
    expect(await apiGet(page, `/v1/sites/${siteId}`)).toBeUndefined();
  });
});
