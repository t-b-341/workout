import { expect, test, type Page } from '@playwright/test';
import { bonkButton, collectPageErrors, expectNoHorizontalOverflow, installFixedClock, signIn } from './helpers';

const sheet = (page: Page) => page.getByTestId('bonk-sheet');
const answer = (page: Page, name: string) => sheet(page).getByRole('button', { name, exact: true });
const stored = (page: Page, table = 'bonk_checkins') =>
  page.evaluate((t) => JSON.parse(localStorage.getItem(`e2e:db:${t}`) ?? '[]') as Record<string, unknown>[], table);

/** Retries taps that land before React hydrates (see skipReadiness). */
async function openSheet(page: Page) {
  await expect(async () => {
    if (!(await sheet(page).isVisible())) await bonkButton(page).click({ timeout: 2_000 });
    await expect(sheet(page)).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

test.describe('Bonk Check-in', () => {
  test.describe.configure({ timeout: 90_000 });

  test.beforeEach(async ({ context, page }) => {
    await installFixedClock(page);
    await signIn(context);
  });

  test('a No saves with two answers', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/');
    await openSheet(page);
    await expect(answer(page, 'Save')).toBeDisabled();
    await answer(page, '2').click();
    await expect(answer(page, 'Save')).toBeDisabled();
    await answer(page, 'No').click();
    await expect(sheet(page).getByRole('group', { name: 'What helped?' })).toHaveCount(0);
    await answer(page, '3').click();
    await expect(sheet(page).getByRole('group', { name: 'What helped?' })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await answer(page, 'Save').click();
    await expect(sheet(page)).toBeHidden();
    await expect.poll(async () => (await stored(page)).length).toBe(1);
    expect((await stored(page))[0]).toMatchObject({ date: '2026-11-09', desire: 3, drank: false, drinks: null });
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test('a Yes for last night survives a reload, can be edited to No, and deleted with undo', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/');
    await openSheet(page);
    await answer(page, 'Last night').click();
    await answer(page, '4').click();
    await answer(page, 'Yes').click();
    await answer(page, 'More drinks').click();
    await sheet(page).getByLabel('Last drink').fill('00:30');
    await answer(page, 'social').click();
    await answer(page, 'Save').click();
    await expect(sheet(page)).toBeHidden();
    await expect.poll(async () => (await stored(page)).length).toBe(1);
    expect((await stored(page))[0]).toMatchObject({
      date: '2026-11-08',
      desire: 4,
      drank: true,
      drinks: 2,
      last_drink_at: '2026-11-09T06:30:00.000Z',
      context: ['social'],
    });

    await page.goto('/history?tab=bonk');
    await page.reload();
    const entry = page.getByTestId('bonk-entry');
    await expect(entry).toContainText('Desire 4 · 2 drinks');
    await expect(entry).toContainText('last drink 12:30am');

    await entry.getByRole('button', { name: 'Edit' }).click();
    await answer(page, 'No').click();
    await answer(page, 'Save').click();
    await expect(entry).toContainText('didn’t drink');
    await expect.poll(async () => (await stored(page))[0]).toMatchObject({ drank: false, drinks: null, last_drink_at: null });

    await entry.getByRole('button', { name: 'Delete' }).click();
    await expect(entry).toHaveCount(0);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(entry).toHaveCount(1);
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test('tapped drinks save on their own, fill in the check-in and are not counted twice', async ({ page }) => {
    const errors = collectPageErrors(page);
    await installFixedClock(page, new Date('2026-11-10T02:00:00.000Z')); // Monday 8:00pm
    await page.goto('/');
    await openSheet(page);
    const counter = sheet(page).getByRole('region', { name: 'Drink counter' });
    await counter.getByRole('button', { name: '+ 1 drink' }).click();
    await expect(counter).toContainText('1 drink tapped');
    await installFixedClock(page, new Date('2026-11-10T03:15:00.000Z')); // 9:15pm
    await counter.getByRole('button', { name: '+ 1 drink' }).click();
    await expect(counter).toContainText('2 drinks tapped');
    await expect(sheet(page).getByLabel('Drinks', { exact: true })).toHaveText('2');
    await expect(sheet(page).getByLabel('Last drink')).toHaveValue('21:15');
    await expectNoHorizontalOverflow(page);
    await expect.poll(async () => (await stored(page, 'bonk_drinks')).length).toBe(2);

    // Nothing else answered: the drinks are kept.
    await page.reload();
    await openSheet(page);
    await expect(counter).toContainText('2 drinks tapped');

    // Correct the first drink to 7:30pm.
    const first = counter.getByLabel('Drink time').last();
    await expect(first).toHaveValue('20:00');
    await first.fill('19:30');
    await first.blur();
    await expect
      .poll(async () => (await stored(page, 'bonk_drinks')).map((d) => d.logged_at).sort())
      .toEqual(['2026-11-10T01:30:00.000Z', '2026-11-10T03:15:00.000Z']);

    // Tapped after the sheet was opened, and still covered by this check-in.
    await installFixedClock(page, new Date('2026-11-10T03:30:00.000Z')); // 9:30pm
    await counter.getByRole('button', { name: '+ 1 drink' }).click();
    await expect(counter).toContainText('3 drinks tapped');
    await answer(page, '3').click();
    await answer(page, 'Save').click();
    await expect(sheet(page)).toBeHidden();
    await expect.poll(async () => (await stored(page))[0]).toMatchObject({ date: '2026-11-09', drank: true, drinks: 3 });

    // Already covered by that check-in, so a new one starts blank.
    await openSheet(page);
    await expect(counter).toContainText('3 drinks tapped');
    await expect(answer(page, 'Yes')).toHaveAttribute('aria-pressed', 'false');

    await page.goto('/history?tab=bonk');
    const day = page.getByRole('region', { name: 'Mon 11/9' });
    await expect(day).toContainText('3 drinks');
    await day.getByRole('button', { name: 'Remove' }).first().click();
    await expect(day.getByLabel('Drink time')).toHaveCount(2);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(day.getByLabel('Drink time')).toHaveCount(3);
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test('patterns compare the mornings after, once there is enough data', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.addInitScript(() => {
      const day = (d: number) => `2026-10-${String(d).padStart(2, '0')}`;
      const meta = { user_id: 'e2e-user', updated_at: '2026-11-01T00:00:00.000Z' };
      const bonk = [];
      const sleep = [];
      for (let i = 0; i < 10; i += 1) {
        const drank = i < 5;
        const date = day(12 + i);
        // 9pm in Chicago (CDT) is 02:00 UTC the next day.
        bonk.push({ ...meta, id: `b${i}`, date, logged_at: `${day(13 + i)}T02:00:00.000Z`, desire: drank ? 4 : 2, drank, drinks: drank ? 2 : null, context: drank ? ['stress'] : null });
        sleep.push({ ...meta, id: `s${i}`, date: day(13 + i), sleep_hours: drank ? 6 : 8, sleep_quality: 3 });
      }
      localStorage.setItem('e2e:db:bonk_checkins', JSON.stringify(bonk));
      localStorage.setItem('e2e:db:sleep_logs', JSON.stringify(sleep));
    });
    await page.goto('/history?tab=bonk');
    const card = page.getByRole('region', { name: 'Bonk patterns' });
    await expect(card.getByRole('row', { name: /Sleep that night/ })).toContainText(/6\.0 h.*8\.0 h/, { timeout: 20_000 });
    await expect(card.getByRole('row', { name: /Next-day mood/ })).toContainText('Needs 5 more after drinking and 5 more after no drinks');
    await expect(card).toContainText('With “stress”: 4.0');
    await expect(card).toContainText('In the evening: 3.0');
    await expectNoHorizontalOverflow(page);
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });
});
