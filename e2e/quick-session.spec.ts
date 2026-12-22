import { expect, test, type Page } from '@playwright/test';
import { collectPageErrors, expectNoHorizontalOverflow, installFixedClock, openMore, signIn } from './helpers';

async function openQuickSession(page: Page) {
  await page.goto('/');
  await openMore(page);
  await page.getByRole('button', { name: /Quick Session/ }).click();
}

test.describe('quick session', () => {
  test.describe.configure({ timeout: 90_000 });

  test.beforeEach(async ({ context, page }) => {
    await installFixedClock(page);
    await signIn(context);
  });

  test('315x8x2 gives eight sets of 2 at 315, each completed on its own', async ({ page }) => {
    const errors = collectPageErrors(page);
    await openQuickSession(page);
    await page.getByRole('button', { name: /^Quick\/Custom/ }).click();
    await page.getByRole('button', { name: /^Deadlift/ }).click();
    const scheme = page.getByRole('textbox', { name: /weight x sets x reps/ });
    await scheme.fill('315x8');
    await expect(page.getByText('Type it like 315x8x2')).toBeVisible();
    await scheme.fill('315x8x2');
    await expect(page.getByText('8×2 @ 315 lb')).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.getByRole('button', { name: 'Start Quick/Custom' }).click();

    const card = page.locator('[id^="lift-"]');
    await expect(card.locator('[data-set-index]')).toHaveCount(8);
    await page.getByRole('button', { name: 'Log set', exact: true }).click();
    await expect(card.locator('[data-set-index="0"]')).toContainText('Done');
    await expect(card.getByText('Done', { exact: true })).toHaveCount(1);
    await page.getByRole('button', { name: 'Log set', exact: true }).click();
    await expect(card.locator('[data-set-index="1"]')).toContainText('Done');
    await expect(card.getByText('Done', { exact: true })).toHaveCount(2);

    await page.getByRole('button', { name: 'Finish Quick Session' }).click();
    await expect(page.getByRole('heading', { name: 'Quick session complete' })).toBeVisible();
    const rows = await page.evaluate(() => localStorage.getItem('e2e:db:set_logs') ?? '[]');
    expect(JSON.parse(rows)).toEqual([
      expect.objectContaining({ lift_id: 'dl', weight: 315, reps: 2, set_index: 0 }),
      expect.objectContaining({ lift_id: 'dl', weight: 315, reps: 2, set_index: 1 }),
    ]);
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test('a duplicated lift keeps its own sets', async ({ page }) => {
    await openQuickSession(page);
    await page.getByRole('button', { name: /^Quick\/Custom/ }).click();
    await page.getByRole('button', { name: /^Deadlift/ }).click();
    await page.getByRole('button', { name: 'Duplicate Deadlift' }).click();
    const scheme = page.getByRole('textbox', { name: /weight x sets x reps/ });
    await scheme.first().fill('315x3x2');
    await scheme.last().fill('275x5x5');
    await page.getByRole('button', { name: 'Start Quick/Custom' }).click();
    const cards = page.locator('[id^="lift-"]');
    await expect(cards.nth(0).locator('[data-set-index]')).toHaveCount(3);
    await expect(cards.nth(1).locator('[data-set-index]')).toHaveCount(5);
    await page.getByRole('button', { name: '+ Add set' }).last().click();
    await expect(cards.nth(1).locator('[data-set-index]')).toHaveCount(6);
    await expect(cards.nth(0).locator('[data-set-index]')).toHaveCount(3);
    await page.getByRole('button', { name: 'Log set', exact: true }).first().click();
    await expect(cards.nth(0).getByText('Done', { exact: true })).toHaveCount(1);
    await expect(cards.nth(1).getByText('Done', { exact: true })).toHaveCount(0);
  });

  test('turning off the other workout lengths skips the length picker', async ({ page }) => {
    await openQuickSession(page);
    for (const name of [/^Quick\/Custom/, /^Top Set/, /^Full/]) await expect(page.getByRole('button', { name })).toBeVisible();
    await expect(page.getByText(/coffee/i)).toHaveCount(0);

    await page.goto('/settings');
    await page.getByRole('button', { name: 'Hide Top Set' }).click();
    await page.getByRole('button', { name: 'Hide Full' }).click();
    await expect(page.getByRole('button', { name: 'Show Full' })).toBeVisible();

    await openQuickSession(page);
    await expect(page.getByRole('heading', { name: 'Quick/Custom' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Deadlift/ })).toBeVisible();
    await page.getByRole('button', { name: '← Back' }).click();
    await expect(page.getByRole('button', { name: 'Check in', exact: true })).toBeVisible();

    await page.goto('/settings');
    await page.getByRole('button', { name: 'Show Full' }).click();
    await expect(page.getByRole('button', { name: 'Hide Full' })).toBeVisible();
    await openQuickSession(page);
    await expect(page.getByRole('button', { name: /^Full/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Top Set/ })).toHaveCount(0);
  });
});
