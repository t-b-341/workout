import { expect, test, type Page } from '@playwright/test';
import { collectPageErrors, expectNoHorizontalOverflow, installFixedClock, serverSettings, signIn } from './helpers';

const KEY = 'history:hiddenTabs:v1';
const sheet = (page: Page) => page.getByTestId('visible-items-sheet');
const tabs = (page: Page) => page.getByRole('tablist', { name: 'History' }).getByRole('tab');
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
const toggle = (page: Page, action: 'Hide' | 'Show', name: string) =>
  sheet(page).getByRole('button', { name: `${action} ${name}`, exact: true });

/** Open the sheet, retrying taps that land before React hydrates. */
async function openCategories(page: Page) {
  await expect(async () => {
    if (!(await sheet(page).isVisible())) {
      await page.getByRole('button', { name: 'Categories', exact: true }).click({ timeout: 2_000 });
    }
    await expect(sheet(page)).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

test.describe('History categories', () => {
  test.describe.configure({ timeout: 90_000 });

  test.beforeEach(async ({ context, page }) => {
    await installFixedClock(page);
    await signIn(context);
  });

  test('categories can be hidden, stay hidden, and Show all brings them back', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/history?tab=prs');
    await expect(tabs(page)).toHaveCount(17);
    await expect(tab(page, 'PRs')).toHaveAttribute('aria-selected', 'true');

    await openCategories(page);
    const showAll = sheet(page).getByRole('button', { name: 'Show all', exact: true });
    await expect(showAll).toBeDisabled();
    await expectNoHorizontalOverflow(page);
    for (const name of ['Sessions', 'PRs']) {
      await toggle(page, 'Hide', name).click();
      await expect(toggle(page, 'Show', name)).toBeVisible();
    }
    await sheet(page).getByRole('button', { name: 'Done' }).click();
    await expect(tabs(page)).toHaveCount(15);
    // The open category was hidden, so the first one shown opens instead.
    await expect(tab(page, 'Trends')).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => serverSettings(page)).toEqual({ [`${KEY}:sessions`]: true, [`${KEY}:prs`]: true });

    await page.goto('/history');
    await expect(tabs(page)).toHaveCount(15);
    await expect(tab(page, 'Trends')).toHaveAttribute('aria-selected', 'true');
    await openCategories(page);
    await showAll.click();
    await expect(toggle(page, 'Hide', 'Sessions')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toBeHidden();
    await expect(tabs(page)).toHaveCount(17);
    await expect(tab(page, 'Sessions')).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => serverSettings(page)).toEqual({ [`${KEY}:sessions`]: false, [`${KEY}:prs`]: false });
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test('the last category cannot be hidden', async ({ page }) => {
    await page.goto('/history');
    await openCategories(page);
    const hides = sheet(page).getByRole('button', { name: /^Hide / });
    for (let left = 17; left > 1; left--) {
      await expect(hides).toHaveCount(left);
      await hides.first().click();
    }
    await expect(hides).toHaveCount(1);
    await expect(toggle(page, 'Hide', 'Strength Balance')).toBeDisabled();
    await sheet(page).getByRole('button', { name: 'Done' }).click();
    await expect(tabs(page)).toHaveCount(1);
    await expect(tab(page, 'Strength Balance')).toHaveAttribute('aria-selected', 'true');
  });
});
