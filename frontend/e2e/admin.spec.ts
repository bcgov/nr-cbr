import { expect, test } from './fixtures';
import { blur, fieldMessage, pageHeading, pageSubtitle, requiredMarker } from './helpers/screens';
import { can } from './helpers/session';
import { gotoProtected } from './utils';

/**
 * Administration: Bulletin Message — the one route the app guards by role (CBR_ADMIN), not just
 * hides from the menu. READ-ONLY: the message is edited only to show its validation, then Cancel
 * restores the saved text. Never saved.
 */

test('a non-administrator is sent to Unauthorized', async ({ page }) => {
  test.skip(can('admin'), 'The test account is an administrator');

  await page.goto('/admin/bulletin-message');

  await expect(page).toHaveURL(/\/unauthorized$/);
  await expect(page.getByText('Unauthorized Access')).toBeVisible();
});

test.describe('Bulletin Message', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!can('admin'), 'Bulletin Message is for CBR_ADMIN only');
    await gotoProtected(page, '/admin/bulletin-message');
    await expect(page.getByTestId('bulletin-admin-load-error')).toHaveCount(0);
    await expect(page.getByTestId('bulletin-admin-message')).toBeVisible({ timeout: 20_000 });
  });

  test('shows the message, required, with a preview', async ({ page }) => {
    await expect(pageHeading(page)).toHaveText('Bulletin Message');
    await expect(pageSubtitle(page)).toHaveText(
      'The notice users see on the Dashboard, where they land after login.',
    );
    await expect(requiredMarker(page, 'bulletin-admin-message')).toBeVisible();
    await expect(page.getByTestId('bulletin-admin-preview')).toBeVisible();
    await expect(page.getByTestId('bulletin-admin-save')).toBeEnabled();
    await expect(page.getByTestId('bulletin-admin-cancel')).toBeEnabled();
  });

  test('an empty message is refused, and Cancel restores the saved one', async ({ page }) => {
    const message = page.getByTestId('bulletin-admin-message');
    const saved = await message.inputValue();

    await message.fill('');
    await blur(message);
    await expect(fieldMessage(page, 'Bulletin Message is required.')).toBeVisible();

    await page.getByTestId('bulletin-admin-cancel').click();
    await expect(message).toHaveValue(saved);
  });
});
