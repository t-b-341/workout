import { expect, test } from '@playwright/test';
import { collectPageErrors, installFixedClock, openMore, signIn } from './helpers';

test.describe('pull-ups', () => {
  test.describe.configure({ timeout: 90_000 });

  test.beforeEach(async ({ context, page }) => {
    await installFixedClock(page);
    await signIn(context);
  });

  test('the weekly tracker is in History, not on Today', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/');
    await openMore(page);
    await expect(page.getByRole('button', { name: /^Cardio this week/ })).toBeVisible();
    await expect(page.getByText('Pull-ups this week')).toHaveCount(0);

    await page.goto('/history?tab=weeks');
    const tracker = page.getByRole('button', { name: /Pull-ups this week/ });
    await expect(tracker).toContainText('0 / 50 reps');
    await tracker.click();
    await page.getByRole('button', { name: 'Log', exact: true }).click();
    await expect(tracker).toContainText('5 / 50 reps');
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test('pull-ups can be added to a Quick/Custom workout and logged', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/');
    await openMore(page);
    await page.getByRole('button', { name: /Quick Session/ }).click();
    await page.getByRole('button', { name: /^Quick\/Custom/ }).click();
    await page.getByRole('button', { name: /^OHP/ }).click();
    const add = page.getByRole('button', { name: '+ Pull-ups', exact: true });
    await add.click();
    await expect(page.getByText('P1 (Bodyweight)', { exact: true })).toBeVisible();
    await expect(add).toHaveCount(0);

    await page.getByRole('button', { name: /^Start/ }).click();
    const logSet = page.getByRole('button', { name: 'Log set', exact: true });
    await expect(logSet).toHaveCount(2);
    await logSet.last().click();
    await expect(logSet).toHaveCount(1);
    await page.getByRole('button', { name: 'Finish Quick Session' }).click();
    await expect(page.getByRole('heading', { name: 'Quick session complete' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('e2e:db:set_logs') ?? '')).toContain('p1_bw');
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test('Quick/Custom has a pull-ups preset', async ({ page }) => {
    await page.goto('/');
    await openMore(page);
    await page.getByRole('button', { name: /Quick Session/ }).click();
    await page.getByRole('button', { name: /^Quick\/Custom/ }).click();
    await page.getByRole('button', { name: /^Pull-ups/ }).click();
    await expect(page.getByText('P1 (Bodyweight)', { exact: true })).toBeVisible();
    // Already in the workout, so there is nothing to add.
    await expect(page.getByRole('button', { name: '+ Pull-ups', exact: true })).toHaveCount(0);
  });
});
