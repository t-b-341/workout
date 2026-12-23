import { expect, test, type Page } from '@playwright/test';
import { collectPageErrors, expectNoHorizontalOverflow, installFixedClock, signIn } from './helpers';
import { seedHistoryWeeks } from './seed';

const card = (page: Page) => page.getByRole('region', { name: 'Road ahead' });

test.describe('road ahead', () => {
  test.describe.configure({ timeout: 90_000 });

  test.beforeEach(async ({ context, page }) => {
    await installFixedClock(page);
    await signIn(context);
  });

  test('shows where a rising lift could go, and further out on request', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.addInitScript(seedHistoryWeeks, 10);
    await page.goto('/lifts/bp');
    const summary = card(page).getByText(/^Could be around .* by /);
    await expect(summary).toBeVisible({ timeout: 20_000 });
    await expect(card(page).getByRole('button', { name: '12 wk' })).toHaveAttribute('aria-pressed', 'true');
    await expect(card(page).getByRole('img')).toHaveAccessibleName(/Could be around/);
    await expect(card(page).getByText('5 Bench Press days in the last 6 weeks')).toBeVisible();

    const at12 = await summary.textContent();
    const sixMonths = card(page).getByRole('button', { name: '6 mo' });
    await sixMonths.click();
    await expect(sixMonths).toHaveAttribute('aria-pressed', 'true');
    await expect(summary).not.toHaveText(at12!);

    await expect(card(page)).not.toContainText(/declining|behind|streak|missed/i);
    await expectNoHorizontalOverflow(page);
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test('says what it needs when there is little history', async ({ page }) => {
    await page.addInitScript(seedHistoryWeeks, 2);
    await page.goto('/lifts/bp');
    await expect(
      card(page).getByText('A few more weeks of Bench Press and the road ahead appears here'),
    ).toBeVisible({ timeout: 20_000 });
    await expect(card(page).getByRole('button')).toHaveCount(0);
  });

  test('stays away when nothing is logged', async ({ page }) => {
    await page.goto('/lifts/bp');
    await expect(page.getByText('No completed sets yet for this lift.')).toBeVisible({ timeout: 20_000 });
    await expect(card(page)).toHaveCount(0);
  });
});
