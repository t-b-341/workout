import { expect, test } from '@playwright/test';
import { collectPageErrors, expectNoHorizontalOverflow, installFixedClock, signIn } from './helpers';
import { seedHistoryWeeks } from './seed';

test.describe('best numbers', () => {
  test.describe.configure({ timeout: 90_000 });

  // 52 weekly bench sets of 5, 100 lb up to 355 lb on Mon 2026-11-02.
  test('PRs shows all-time bests and filters by exercise, reps and time', async ({ context, page }) => {
    const errors = collectPageErrors(page);
    await installFixedClock(page);
    await signIn(context);
    await page.addInitScript(seedHistoryWeeks, 52);
    await page.goto('/history?tab=prs');
    const bests = page.getByTestId('best-row');
    await expect(bests).toHaveCount(1, { timeout: 20_000 });
    await expect(bests).toContainText('5 reps');
    await expect(bests).toContainText('355 lb');
    await expect(bests).toContainText('Nov 2, 2026');

    // Otherwise WebKit here draws its own white box behind the light text.
    await expect(page.getByRole('combobox', { name: 'Exercise' })).toHaveCSS('appearance', 'none');
    await page.getByRole('combobox', { name: 'When' }).selectOption({ label: 'August 2026' });
    await expect(bests).toContainText('310 lb');
    await expect(bests).toContainText('Aug 31, 2026');
    await page.getByRole('combobox', { name: 'Exercise' }).selectOption({ label: 'Bench Press' });
    await page.getByRole('combobox', { name: 'Reps' }).selectOption({ label: '5' });
    await expect(bests).toContainText('310 lb');
    await expect(page).toHaveURL(/when=2026-08/);
    await expectNoHorizontalOverflow(page);

    // The exercise page and back keeps the filters.
    await page.getByRole('link', { name: 'Bench Press' }).click();
    await expect(page.getByRole('heading', { name: 'Bench Press' })).toBeVisible();
    await page.goBack();
    await expect(bests).toContainText('310 lb');

    // A combination with nothing in it says so, and clearing brings everything back.
    await page.goto('/history?tab=prs&reps=3&when=2026-08');
    await expect(page.getByText('No sets match these filters.')).toBeVisible();
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(bests).toContainText('355 lb');

    await page.getByRole('button', { name: 'Timeline' }).click();
    await expect(bests).toHaveCount(0);
    await expect(page.getByText('Showing 30 of 52')).toBeVisible();
    await page.getByRole('button', { name: 'Bests' }).click();
    await expect(bests).toHaveCount(1);
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });
});
