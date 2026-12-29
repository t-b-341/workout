import { expect, test } from '@playwright/test';
import { collectPageErrors, countDexieRows, expectNoHorizontalOverflow, installFixedClock, serverSettings, signIn } from './helpers';
import { E2E_USER_ID } from '../src/lib/supabase/e2eStub';

test.describe('steps', () => {
  test.describe.configure({ timeout: 90_000 });

  test.beforeEach(async ({ context, page }) => {
    await installFixedClock(page);
    await signIn(context);
  });

  test('a daily total replaces the on-feet tracker, with a 7-day average', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/cardio');
    const card = page.getByRole('region', { name: 'Steps' });
    const total = card.getByLabel('Total steps');
    const save = card.getByRole('button', { name: 'Save steps' });
    const average = card.getByTestId('steps-average');
    await expect(average).toContainText('Nothing logged');
    await expect(page.getByRole('button', { name: 'On feet' })).toHaveCount(0);

    await total.fill('lots');
    await expect(card.getByText(/Enter a whole number/)).toBeVisible();
    await expect(save).toBeDisabled();
    await total.fill('9,000');
    await save.click();
    await expect(card.getByRole('button', { name: 'Saved' })).toBeVisible();
    await expect(average).toHaveText('7-day average 9,000 · 1 day logged');

    await card.getByLabel('Day').fill('2026-11-08');
    await expect(total).toHaveValue('');
    await total.fill('6000');
    await save.click();
    await expect(average).toHaveText('7-day average 7,500 · 2 days logged');
    await expect.poll(async () => (await serverSettings(page))['workout:steps:v1:2026-11-08']).toMatchObject({ steps: 6000 });
    await expect.poll(async () => (await serverSettings(page))['workout:steps:v1:2026-11-09']).toMatchObject({ steps: 9000 });
    await expect(page.getByText('No cardio logged yet this week.')).toBeVisible();
    expect(await countDexieRows(page, 'cardio_logs')).toBe(0);
    await expectNoHorizontalOverflow(page);

    await page.reload();
    await expect(total).toHaveValue('9,000');
    await card.getByRole('button', { name: 'Clear' }).click();
    await expect(total).toHaveValue('');
    await expect(average).toHaveText('7-day average 6,000 · 1 day logged');
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test('older on-feet entries still show and count', async ({ page }) => {
    await page.goto('/cardio');
    await page.evaluate((userId) => {
      const row = {
        id: 'cardio-old', user_id: userId, date: '2026-11-09', type: 'occupational',
        duration_min: 170, shift_hours: 8.5, updated_at: '2026-11-09T12:00:00.000Z',
      };
      localStorage.setItem('e2e:db:cardio_logs', JSON.stringify([row]));
    }, E2E_USER_ID);
    await page.reload();
    await expect(page.getByText('On feet · 170 min (8.5 hr shift)')).toBeVisible();
    await expect(page.getByText(/^170 \/ \d+ min$/)).toBeVisible();
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await expect(page.getByRole('dialog').getByText('On feet')).toBeVisible();
  });
});
