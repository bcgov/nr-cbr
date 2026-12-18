import { expect, test } from './fixtures';
import {
  expectSearchDone,
  fieldMessage,
  firstRowId,
  pageHeading,
  pageSubtitle,
} from './helpers/screens';
import { gotoProtected } from './utils';

/**
 * Reports: all twelve render with their criteria and output buttons; each kind of malformed
 * criterion is refused before anything is requested; and one real PDF — a single structure's
 * Structure Detail Report — downloads and is a PDF.
 *
 * READ-ONLY. Only that one report is actually produced: the others, unfiltered, can be large, and
 * a run against a shared environment should not lean on its database for minutes at a time.
 */

type Format = 'CSV' | 'KMZ' | 'PDF';

interface Report {
  path: string;
  id: string;
  title: string;
  subtitle: string;
  formats: Format[];
}

/** Every report with a criteria form (Structure Detail Report is search-then-download, below). */
const REPORTS: Report[] = [
  {
    path: 'site-summary',
    id: 'site-summary',
    title: 'Site – Summary',
    subtitle:
      'The crossing sites, a line each: filter by where they are, their road, maintainer or status.',
    formats: ['CSV', 'KMZ'],
  },
  {
    path: 'structure-inventory-summary',
    id: 'structure-inventory-summary',
    title: 'Structure Inventory – Summary',
    subtitle:
      'One line per structure: filter by what it is built of, where it stands and who maintains it.',
    formats: ['CSV', 'PDF'],
  },
  {
    path: 'structure-inventory-detailed',
    id: 'structure-inventory-detailed',
    title: 'Structure Inventory – Detailed',
    subtitle:
      'A full record per structure: filter by where it stands, who maintains it and when it is due for replacement.',
    formats: ['CSV', 'KMZ', 'PDF'],
  },
  {
    path: 'repairs-summary',
    id: 'repairs-summary',
    title: 'Repairs Summary',
    subtitle:
      'The repairs found on inspections, by structure: filter by their status, priority and safety, and where the structure stands.',
    formats: ['CSV', 'PDF'],
  },
  {
    path: 'monitors-summary',
    id: 'monitors-summary',
    title: 'Monitors Summary',
    subtitle:
      'The monitoring items found on inspections, by structure: filter by their status, and where the structure stands.',
    formats: ['CSV', 'PDF'],
  },
  {
    path: 'inspections-conducted-summary',
    id: 'inspections-conducted-summary',
    title: 'Inspections Conducted – Summary',
    subtitle: 'One line per inspection: filter by when it was done, its status and who did it.',
    formats: ['CSV', 'KMZ', 'PDF'],
  },
  {
    path: 'inspections-conducted-detail',
    id: 'inspections-conducted-detail',
    title: 'Inspections Conducted – Detail',
    subtitle:
      'Each inspection in full: filter by its type, when it was done, its status and who did it.',
    formats: ['CSV', 'KMZ', 'PDF'],
  },
  {
    path: 'inspections-due-summary',
    id: 'inspections-due-summary',
    title: 'Inspections Due – Summary',
    subtitle: 'One line per structure: filter by when its next inspection is planned.',
    formats: ['CSV', 'KMZ', 'PDF'],
  },
  {
    path: 'inspections-due-detailed',
    id: 'inspections-due-detailed',
    title: 'Inspections Due – Detailed',
    subtitle: 'Each structure in detail: filter by when its next inspection is planned.',
    formats: ['CSV', 'KMZ', 'PDF'],
  },
  {
    path: 'inspections-blank',
    id: 'inspections-blank',
    title: 'Inspections – Blank Report',
    subtitle: 'A blank inspection form per structure, to fill in on site.',
    formats: ['CSV', 'PDF'],
  },
  {
    path: 'replacement-structures-summary',
    id: 'replacement-structures-summary',
    title: 'Replacement Structures Summary',
    subtitle:
      'The structures due for a load restriction or replacement: filter by when, where they are held and who maintains them.',
    formats: ['CSV', 'PDF'],
  },
];

for (const report of REPORTS) {
  test(`${report.title}: renders its criteria and ${report.formats.join(', ')} buttons`, async ({
    page,
  }) => {
    await gotoProtected(page, `/reports/${report.path}`);

    await expect(pageHeading(page)).toHaveText(report.title);
    await expect(pageSubtitle(page)).toHaveText(report.subtitle);
    await expect(page.getByTestId(`${report.id}-codes-error`)).toHaveCount(0);
    const form = page.getByTestId(`${report.id}-form`);
    await expect(form).toBeVisible();
    // No report criterion is required.
    await expect(form.locator('.required-asterisk')).toHaveCount(0);
    await expect(page.getByTestId(`${report.id}-reset`)).toBeEnabled();
    const buttons = page.locator(`[data-testid^="${report.id}-run-"]`);
    await expect(buttons).toHaveText(report.formats.map((format) => `Download ${format}`));
    for (const format of report.formats) {
      await expect(page.getByTestId(`${report.id}-run-${format}`)).toBeEnabled();
    }
  });
}

/** A malformed criterion per kind of field, and the message each gives. */
const MALFORMED = [
  {
    report: 'structure-inventory-summary',
    field: 'kiloStart',
    value: 'abc',
    message: 'Kilometres must be a number, e.g. 12.5',
  },
  {
    report: 'replacement-structures-summary',
    field: 'replacementYearStart',
    value: '20',
    message: 'Enter a year as yyyy, e.g. 2030',
  },
  {
    report: 'inspections-conducted-summary',
    field: 'inspectionDateStart',
    value: '2026-1',
    message: 'Enter a month as yyyy/mm, e.g. 2026/01',
  },
] as const;

for (const { report, field, value, message } of MALFORMED) {
  test(`${report}: "${value}" in ${field} is refused and nothing is requested`, async ({
    page,
  }) => {
    await gotoProtected(page, `/reports/${report}`);
    const requested: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/api/v1/reports/')) requested.push(request.url());
    });

    const input = page.getByTestId(`${report}-${field}`);
    await input.fill(value);
    await input.blur();
    await expect(fieldMessage(page, message)).toBeVisible();

    await page.getByTestId(`${report}-run-PDF`).click();
    // Give a request the chance to leave, had validation let one through.
    await page.waitForTimeout(1_000);
    expect(requested).toEqual([]);
  });
}

test('an end month before the start month is refused', async ({ page }) => {
  await gotoProtected(page, '/reports/inspections-conducted-summary');

  await page.getByTestId('inspections-conducted-summary-inspectionDateStart').fill('2026/06');
  const end = page.getByTestId('inspections-conducted-summary-inspectionDateEnd');
  await end.fill('2026/01');
  await end.blur();

  await expect(fieldMessage(page, 'The end month cannot be before the start month')).toBeVisible();
});

test.describe('Structure Detail Report', () => {
  test('finds a structure and downloads its report as a PDF', async ({ page }) => {
    await gotoProtected(page, '/reports/structure-detail');
    await expect(pageHeading(page)).toHaveText('Structure Detail Report');
    await expect(pageSubtitle(page)).toHaveText(
      'The full record of one structure: find it, then download its report.',
    );

    await page.getByTestId('structure-detail-report-search').click();
    await expectSearchDone(page, 'structure-detail-report');
    const structureId = await firstRowId(page, 'structure-detail-report');
    test.skip(!structureId, 'This environment has no structures');

    await page.getByTestId(`structure-detail-report-download-${structureId}`).click();
    const download = page.waitForEvent('download', { timeout: 60_000 });
    await page.getByTestId(`structure-detail-report-run-PDF-${structureId}`).click();
    const file = await download;

    expect(file.suggestedFilename()).toMatch(/^StructureDetailReport_.+_\d{4}-\d{2}-\d{2}\.pdf$/);
    const path = await file.path();
    const { readFileSync } = await import('node:fs');
    expect(readFileSync(path).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  });
});
