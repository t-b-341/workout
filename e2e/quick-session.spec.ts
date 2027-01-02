import { expect, test, type Page } from '@playwright/test';
import { collectPageErrors, countDexieRows, expectNoHorizontalOverflow, installFixedClock, quickSessionButton, signIn } from './helpers';
import { LIFTS } from '../src/lib/seed';

async function openQuickSession(page: Page) {
  await page.goto('/');
  await quickSessionButton(page).click();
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
    await page.getByRole('button', { name: 'Hide Martial arts' }).click();
    await expect(page.getByRole('button', { name: 'Show Martial arts' })).toBeVisible();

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
    await expect(page.getByRole('button', { name: /^Martial arts/ })).toHaveCount(0);
  });

  test('martial arts: classes log on their own, without counting as cardio or a workout', async ({ page }) => {
    const errors = collectPageErrors(page);
    const saved = async () => {
      const raw = await page.evaluate(() => localStorage.getItem('e2e:db:martial_arts_logs') ?? '[]');
      return (JSON.parse(raw) as Record<string, unknown>[]).map((r) => [r.date, r.discipline, r.duration_min]).sort();
    };
    await openQuickSession(page);
    await page.getByRole('button', { name: /^Martial arts/ }).click();
    await expect(page.getByRole('button', { name: 'Log class' })).toBeDisabled();
    for (const name of ['Wrestling', 'Judo', 'BJJ', 'MMA', 'Muay Thai', 'Boxing', 'Striking']) {
      await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
    }
    await page.getByRole('button', { name: 'Judo', exact: true }).click();
    await page.getByRole('button', { name: 'Judo', exact: true }).click();
    await page.getByRole('button', { name: 'Wrestling', exact: true }).click();
    await page.getByRole('button', { name: 'BJJ', exact: true }).click();
    await page.getByRole('button', { name: 'No-Gi', exact: true }).click();
    await page.getByRole('textbox', { name: 'BJJ minutes' }).fill('90');
    await page.getByRole('textbox', { name: 'BJJ notes' }).fill('guard passing');
    await expectNoHorizontalOverflow(page);
    await page.getByRole('button', { name: 'Log 2 classes' }).click();
    await expect(page.getByRole('heading', { name: 'Logged' })).toBeVisible();
    await expect.poll(saved).toEqual([['2026-11-09', 'bjj', 90], ['2026-11-09', 'wrestling', 60]]);
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Check in', exact: true })).toBeVisible();

    await openQuickSession(page);
    await page.getByRole('button', { name: /^Martial arts/ }).click();
    await page.getByRole('button', { name: 'Boxing', exact: true }).click();
    await page.getByRole('button', { name: 'Striking', exact: true }).click();
    await page.getByRole('button', { name: 'Log 2 classes' }).click();
    await expect(page.getByText('Boxing · 60 min')).toBeVisible();
    await expect(page.getByText('Striking · 60 min')).toBeVisible();
    await expect.poll(saved).toContainEqual(['2026-11-09', 'boxing', 60]);
    await expect.poll(saved).toContainEqual(['2026-11-09', 'striking', 60]);

    // An earlier week's class, logged late.
    await openQuickSession(page);
    await page.getByRole('button', { name: /^Martial arts/ }).click();
    await page.getByRole('button', { name: 'Muay Thai', exact: true }).click();
    await page.getByLabel('Date').fill('2026-11-10');
    await expect(page.getByRole('button', { name: 'Log class' })).toBeDisabled();
    await page.getByLabel('Date').fill('2026-11-06');
    await page.getByRole('button', { name: 'Log class' }).click();
    await expect(page.getByRole('heading', { name: 'Logged' })).toBeVisible();
    expect(await countDexieRows(page, 'cardio_logs')).toBe(0);

    await page.goto('/cardio');
    const section = page.getByRole('region', { name: 'Martial arts' });
    await expect(section).toContainText('4 classes · 270 min');
    await expect(section).toContainText('guard passing');
    await expect(page.getByText('No cardio logged yet this week.')).toBeVisible();
    await expect(section.getByText(/^Muay Thai/)).toHaveCount(0);
    await section.getByRole('button', { name: 'Earlier classes (1)' }).click();
    await expect(section.getByText(/^Muay Thai/)).toBeVisible();

    await section.getByRole('button', { name: 'Edit' }).first().click();
    const sheet = page.getByRole('dialog', { name: 'Edit class' });
    await sheet.getByLabel('Class').selectOption('mma');
    await sheet.getByLabel('Duration (min)').fill('45');
    await sheet.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(section.getByText('MMA · 45 min')).toBeVisible();
    await section.getByRole('button', { name: 'Delete' }).first().click();
    await expect(section).toContainText('3 classes ·');
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  async function logUprightRow(page: Page) {
    const scheme = page.getByRole('textbox', { name: 'Upright Barbell Row: weight x sets x reps' });
    await scheme.fill('95x3x8');
    await expect(page.getByText('3×8 @ 95 lb')).toBeVisible();
    await page.getByRole('button', { name: 'Start Quick/Custom' }).click();
    const card = page.locator('#lift-quick-ubr');
    await card.getByRole('button', { name: 'Log set', exact: true }).click();
    await expect(card.locator('[data-set-index="0"]')).toContainText('Done');
    await page.getByRole('button', { name: 'Finish Quick Session' }).click();
    await expect(page.getByRole('heading', { name: 'Quick session complete' })).toBeVisible();
    const rows = await page.evaluate(() => localStorage.getItem('e2e:db:set_logs') ?? '[]');
    expect(JSON.parse(rows)).toEqual([expect.objectContaining({ lift_id: 'ubr', weight: 95, reps: 8 })]);
  }

  test('Quick: a preset can swap to the upright row, with its own family listed first', async ({ page }) => {
    await openQuickSession(page);
    await page.getByRole('button', { name: /^Quick\/Custom/ }).click();
    await page.getByRole('button', { name: /^Row/ }).click();
    await page.getByRole('button', { name: 'Rows & upper back ▾' }).click();
    const picker = page.getByRole('dialog', { name: 'Swap movement' });
    await expect(picker.getByRole('heading', { level: 4 }).first()).toHaveText('Rows & upper back');
    await expect(picker.locator('[data-lift-id]')).toHaveCount(LIFTS.length);
    await picker.getByRole('button', { name: 'Upright Barbell Row' }).click();
    await expect(picker).toBeHidden();
    await logUprightRow(page);
  });

  test('Custom: every exercise is listed by family and the upright row can be added', async ({ page }) => {
    await openQuickSession(page);
    await page.getByRole('button', { name: /^Quick\/Custom/ }).click();
    await page.getByRole('button', { name: /^Custom/ }).click();
    await page.getByRole('button', { name: 'Add movement' }).click();
    const picker = page.getByRole('dialog', { name: 'Add movement' });
    await expect(picker.locator('[data-lift-id]')).toHaveCount(LIFTS.length);
    await expectNoHorizontalOverflow(page);
    const row = picker.getByRole('button', { name: 'Upright Barbell Row' });
    await picker.getByRole('button', { name: 'Core & carry', exact: true }).click();
    await expect(picker.getByRole('button', { name: 'Planks' })).toBeInViewport();
    await expect(row).not.toBeInViewport();
    await picker.getByRole('button', { name: 'Rows & upper back', exact: true }).click();
    await expect(row).toBeInViewport();
    await row.click();
    await expect(picker).toBeHidden();
    await page.getByRole('button', { name: 'Remove OHP (dead-stop)' }).click();
    await logUprightRow(page);
  });

  test('a timed exercise shows seconds, and a typed weight is ignored', async ({ page }) => {
    await openQuickSession(page);
    await page.getByRole('button', { name: /^Quick\/Custom/ }).click();
    await page.getByRole('button', { name: /^Row/ }).click();
    await page.getByRole('button', { name: 'Rows & upper back ▾' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Planks' }).click();
    await expect(page.getByText('1×30 sec', { exact: true })).toBeVisible();
    await page.getByRole('textbox', { name: /^Planks/ }).fill('50x3x45');
    await expect(page.getByText('3×45 sec', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Start Quick/Custom' }).click();
    await page.getByRole('button', { name: 'Log set', exact: true }).click();
    await expect(page.locator('[data-set-index="0"]')).toContainText('Done');
    await page.getByRole('button', { name: 'Finish Quick Session' }).click();
    await expect(page.getByRole('heading', { name: 'Quick session complete' })).toBeVisible();
    const rows = await page.evaluate(() => localStorage.getItem('e2e:db:set_logs') ?? '[]');
    expect(JSON.parse(rows)).toEqual([expect.objectContaining({ lift_id: 'planks', weight: 0, reps: 45 })]);
  });

  const queueTitles = (page: Page) => page.getByRole('region', { name: 'Workout queue' }).getByRole('heading', { level: 3 });

  async function queueWorkout(page: Page, preset: RegExp, scheme: string, name: string) {
    await page.getByRole('button', { name: /^Quick\/Custom/ }).click();
    await page.getByRole('button', { name: preset }).click();
    await page.getByRole('textbox', { name: /weight x sets x reps/ }).fill(scheme);
    await page.getByRole('textbox', { name: 'Queued workout name' }).fill(name);
    await page.getByRole('button', { name: 'Add to queue' }).click();
    await expect(queueTitles(page).last()).toHaveText(name);
  }

  test('queue: add, edit, reorder, delete and clear, without logging any training', async ({ page }) => {
    const errors = collectPageErrors(page);
    await openQuickSession(page);
    const sessionsBefore = await countDexieRows(page, 'session_logs');
    await queueWorkout(page, /^Deadlift/, '315x8x2', 'Heavy pulls');
    await queueWorkout(page, /^Bench/, '185x3x5', 'Bench day');
    await queueWorkout(page, /^OHP/, '95x3x5', 'Press day');
    const region = page.getByRole('region', { name: 'Workout queue' });
    await expect(region.getByText('Deadlift 8×2 @ 315 lb')).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.getByRole('button', { name: 'Edit Heavy pulls' }).click();
    const scheme = page.getByRole('textbox', { name: 'Deadlift: weight x sets x reps' });
    await expect(scheme).toHaveValue('315x8x2');
    await scheme.fill('275x5x3');
    await page.getByRole('button', { name: '+ Pull-ups' }).click();
    await page.getByRole('textbox', { name: 'Queued workout name' }).fill('Pulls');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(queueTitles(page)).toHaveText(['Pulls', 'Bench day', 'Press day']);
    await expect(region.getByText('Deadlift 5×3 @ 275 lb')).toBeVisible();

    await expect(page.getByRole('button', { name: 'Move Pulls up' })).toBeDisabled();
    await page.getByRole('button', { name: 'Move Press day up' }).click();
    await expect(queueTitles(page)).toHaveText(['Pulls', 'Press day', 'Bench day']);
    await page.getByRole('button', { name: 'Move Pulls down' }).click();
    await expect(queueTitles(page)).toHaveText(['Press day', 'Pulls', 'Bench day']);
    await openQuickSession(page);
    await expect(queueTitles(page)).toHaveText(['Press day', 'Pulls', 'Bench day']);

    await page.getByRole('button', { name: 'Delete Pulls' }).click();
    await expect(queueTitles(page)).toHaveText(['Press day', 'Bench day']);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(queueTitles(page)).toHaveText(['Press day', 'Pulls', 'Bench day']);

    await page.getByRole('button', { name: 'Clear queue' }).click();
    await page.getByRole('button', { name: 'Keep' }).click();
    await expect(queueTitles(page)).toHaveCount(3);
    await page.getByRole('button', { name: 'Clear queue' }).click();
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(region).toBeHidden();

    expect(await countDexieRows(page, 'session_logs')).toBe(sessionsBefore);
    expect(await countDexieRows(page, 'set_logs')).toBe(0);
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test('queue: a started workout stays queued until it is finished', async ({ page }) => {
    await openQuickSession(page);
    await queueWorkout(page, /^Deadlift/, '315x8x2', 'Heavy pulls');
    await queueWorkout(page, /^Bench/, '185x3x5', 'Bench day');
    await page.getByRole('button', { name: 'Start Bench day' }).click();
    const card = page.locator('[id^="lift-"]');
    await expect(card.locator('[data-set-index]')).toHaveCount(3);
    await page.getByRole('button', { name: '← Back' }).click();

    await openQuickSession(page);
    await expect(queueTitles(page)).toHaveText(['Heavy pulls', 'Bench day']);
    await page.getByRole('button', { name: 'Start Bench day' }).click();
    await page.getByRole('button', { name: 'Log set', exact: true }).click();
    await expect(card.locator('[data-set-index="0"]')).toContainText('Done');
    await page.getByRole('button', { name: 'Finish Quick Session' }).click();
    await expect(page.getByRole('heading', { name: 'Quick session complete' })).toBeVisible();
    const stored = (table: string) =>
      page.evaluate((t) => JSON.parse(localStorage.getItem(`e2e:db:${t}`) ?? '[]') as unknown[], table);
    expect(await stored('set_logs')).toEqual([expect.objectContaining({ lift_id: 'bp', weight: 185, reps: 5 })]);
    expect(await stored('workout_queue')).toEqual([
      expect.objectContaining({ label: 'Heavy pulls', movements: [{ liftId: 'dl', weight: 315, sets: 8, repMin: 2, repMax: 2 }] }),
    ]);

    await openQuickSession(page);
    await expect(queueTitles(page)).toHaveText(['Heavy pulls']);
  });
});
