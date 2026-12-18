import { expect, test } from './fixtures';
import {
  openSection,
  pageHeading,
  pageSubtitle,
  sectionButton,
  sectionItems,
} from './helpers/screens';
import { can } from './helpers/session';
import { gotoProtected } from './utils';

/**
 * The signed-in shell: where sign-in lands, the header, the side nav for the test account's role,
 * the section redirects, and the catch-all pages. Read-only.
 */

/** The twelve reports, in the order the menu lists them (en dashes, as the app writes them). */
const REPORTS = [
  'Site – Summary',
  'Structure Inventory – Summary',
  'Structure Inventory – Detailed',
  'Structure Detail Report',
  'Repairs Summary',
  'Monitors Summary',
  'Inspections Conducted – Summary',
  'Inspections Conducted – Detail',
  'Inspections Due – Summary',
  'Inspections Due – Detailed',
  'Inspections – Blank Report',
  'Replacement Structures Summary',
];

test.describe('dashboard', () => {
  test('the signed-in root lands on the Dashboard', async ({ page }) => {
    await gotoProtected(page, '/');

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(pageHeading(page)).toHaveText('Dashboard');
    await expect(pageSubtitle(page)).toHaveText('Welcome to the Corporate Bridge Register.');
    await expect(page).toHaveTitle('CBR - Dashboard');
  });

  test('shows the bulletin, or says there is none', async ({ page }) => {
    await gotoProtected(page, '/dashboard');

    // The bulletin renders nothing while loading and nothing on error, so its section appearing is
    // the proof that GET /api/v1/bulletin answered.
    const bulletin = page.getByTestId('dashboard-bulletin');
    await expect(bulletin).toBeVisible({ timeout: 20_000 });
    await expect(bulletin.getByRole('heading', { name: 'Bulletin' })).toBeVisible();
    await expect(
      page.getByTestId('dashboard-bulletin-message').or(page.getByTestId('dashboard-no-bulletin')),
    ).toBeVisible();
  });
});

test.describe('header', () => {
  test('the product name links back to the Dashboard', async ({ page }) => {
    await gotoProtected(page, '/inventory/site-search');

    await page
      .getByTestId('bc-header__header')
      .getByRole('link', { name: /Corporate Bridge Register/ })
      .click();

    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test('User settings opens the profile, naming the IDIR account', async ({ page }) => {
    await gotoProtected(page, '/dashboard');

    await page.getByRole('button', { name: 'User settings' }).click();

    const panel = page.getByTestId('header-panel');
    await expect(panel.getByRole('heading', { name: 'My Profile' })).toBeVisible();
    await expect(panel).toContainText(/IDIR: \S+/);
    await expect(panel.getByText('Log out')).toBeVisible();
  });
});

test.describe('side nav', () => {
  test.beforeEach(async ({ page }) => {
    await gotoProtected(page, '/dashboard');
  });

  test('Dashboard is a top-level link', async ({ page }) => {
    await expect(page.getByTestId('side-nav-link-Dashboard')).toBeVisible();
  });

  test('Inventory lists what the account may do', async ({ page }) => {
    const expected = [
      ...(can('destructive') ? ['Add Site'] : []),
      'Site Search',
      'Structure Search',
    ];

    expect(await sectionItems(page, 'Inventory')).toEqual(expected);
  });

  test('Inspection lists what the account may do', async ({ page }) => {
    const expected = ['Inspection Search', ...(can('inspectionWrite') ? ['Add Inspection'] : [])];

    expect(await sectionItems(page, 'Inspection')).toEqual(expected);
  });

  test('Reports lists all twelve reports, in order', async ({ page }) => {
    expect(await sectionItems(page, 'Reports')).toEqual(REPORTS);
  });

  test('Administration appears for an administrator only', async ({ page }) => {
    const section = page.getByTestId('side-nav-menu-Administration');
    if (can('admin')) {
      expect(await sectionItems(page, 'Administration')).toEqual(['Bulletin Message']);
    } else {
      await expect(section).toHaveCount(0);
    }
  });

  test('a menu item opens its page, and its section stays open there', async ({ page }) => {
    await openSection(page, 'Inventory');
    await page.getByTestId('side-nav-menu-item-Structure Search').click();

    await expect(page).toHaveURL(/\/inventory\/structure-search$/);
    await expect(pageHeading(page)).toHaveText('Structure Search');
    await expect(sectionButton(page, 'Inventory')).toHaveAttribute('aria-expanded', 'true');
  });

  test('the How-to guide opens a PDF in a new tab', async ({ page }) => {
    const guide = page.getByTestId('side-nav-link-how-to-guide');
    test.skip((await guide.count()) === 0, 'No how-to guide is configured on this target');

    await expect(guide).toHaveAttribute('href', /\/cbr-guide-.+\.pdf$/);
    await expect(guide).toHaveAttribute('target', '_blank');
  });
});

test.describe('section addresses', () => {
  for (const [section, landing] of [
    ['/inventory', '/inventory/site-search'],
    ['/inspection', '/inspection/inspection-search'],
    ['/reports', '/reports/site-summary'],
  ] as const) {
    test(`${section} opens ${landing}`, async ({ page }) => {
      await gotoProtected(page, section);

      await expect(page).toHaveURL(new RegExp(`${landing}$`));
    });
  }
});

test.describe('catch-all pages', () => {
  test('an unknown path shows Not Found inside the app', async ({ page }) => {
    await gotoProtected(page, '/no-such-page');

    await expect(pageHeading(page)).toHaveText('Not Found');
    await expect(page.getByText('The page you are looking for does not exist.')).toBeVisible();
    // Signed in, the catch-all keeps the Layout — the user can navigate away.
    await expect(page.getByTestId('side-nav-link-Dashboard')).toBeVisible();
  });

  test('/unauthorized explains the refusal', async ({ page }) => {
    // RoleErrorPage renders without the Layout, so not gotoProtected.
    await page.goto('/unauthorized');

    await expect(page.getByText('Unauthorized Access')).toBeVisible();
    await expect(
      page.getByText('You do not have the necessary permissions to view this page.'),
    ).toBeVisible();
  });
});
