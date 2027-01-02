import { expect, test, type Page } from '@playwright/test';
import {
  collectPageErrors,
  countDexieRows,
  expectNoHorizontalOverflow,
  installFixedClock,
  openMore,
  serverSettings,
  signIn,
} from './helpers';

const KEY = 'checkin:hiddenItems:v1';
const GROUPS = ['Morning', 'Intake', 'Mind', 'Body'] as const;
/** Row titles on the page, in order. The switches use the same names. */
const ROWS = [
  'Sleep',
  'Nap',
  'Morning HRV',
  'Morning reflection',
  'Did you eat?',
  'Hydration',
  'Nutrition & macros',
  'Supplements yesterday',
  'Macro trend hint',
  "Day's notes",
  'Stress check',
  'Meditation / mindfulness',
  'Relationship',
  'Bodyweight',
  'Body measurements',
  'Weekly tracking reminder',
  'Last logged',
  'Current injuries & body state',
] as const;

const sheet = (page: Page) => page.getByTestId('visible-items-sheet');
const row = (page: Page, title: string) =>
  page.locator('button[aria-expanded]').filter({ has: page.getByText(title, { exact: true }) });
const toggle = (page: Page, action: 'Hide' | 'Show', name: string) =>
  sheet(page).getByRole('button', { name: `${action} ${name}`, exact: true });

/** Open the sheet, retrying taps that land before React hydrates. */
async function openEdit(page: Page) {
  await expect(async () => {
    if (!(await sheet(page).isVisible())) {
      await page.getByRole('button', { name: 'Edit items', exact: true }).click({ timeout: 2_000 });
    }
    await expect(sheet(page)).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

test.describe('Daily Check-In items', () => {
  test.describe.configure({ timeout: 90_000 });

  test.beforeEach(async ({ context, page }) => {
    await installFixedClock(page);
    await signIn(context);
  });

  test('every item can be hidden and shown again, and the choice is synced', async ({ page }) => {
    const errors = collectPageErrors(page);
    const score = page.getByTestId('daily-recovery-score');
    const headings = GROUPS.map((name) => page.getByRole('heading', { name, exact: true, level: 2 }));
    await page.goto('/recovery');
    await expect(score).toBeVisible();
    for (const title of ROWS) await expect(row(page, title)).toBeVisible();

    await openEdit(page);
    const names = ['Daily recovery score', "Today's recommendations", ...ROWS];
    await expect(sheet(page).getByRole('button', { name: /^Hide / })).toHaveCount(names.length);
    await expectNoHorizontalOverflow(page);
    const gap = await sheet(page).evaluate((el) => window.innerHeight - el.getBoundingClientRect().bottom);
    expect(Math.abs(gap), 'sheet reaches the bottom of the screen').toBeLessThan(2);
    for (const name of names) {
      await toggle(page, 'Hide', name).click();
      await expect(toggle(page, 'Show', name)).toBeVisible();
    }
    await expect
      .poll(async () => Object.entries(await serverSettings(page)).filter(([k, v]) => k.startsWith(`${KEY}:`) && v === true).length)
      .toBe(names.length);
    await sheet(page).getByRole('button', { name: 'Done' }).click();
    await expect(sheet(page)).toBeHidden();

    await page.reload();
    await expect(page.getByText('Everything here is hidden. Tap Edit to show items.')).toBeVisible();
    await expect(score).toHaveCount(0);
    for (const heading of headings) await expect(heading).toHaveCount(0);
    for (const title of ROWS) await expect(row(page, title)).toHaveCount(0);

    await openEdit(page);
    await toggle(page, 'Show', 'Last logged').click();
    await toggle(page, 'Show', 'Daily recovery score').click();
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toBeHidden();
    await expect(row(page, 'Last logged')).toBeVisible();
    await expect(score).toBeVisible();
    await expect(headings[3]!).toBeVisible();
    await expect(headings[0]!).toHaveCount(0);
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test('hiding an item on both pages leaves it on Today', async ({ page }) => {
    await page.goto('/recovery');
    await openEdit(page);
    await toggle(page, 'Hide', 'Supplements yesterday').click();
    await toggle(page, 'Hide', 'Meditation / mindfulness').click();
    await sheet(page).getByRole('button', { name: 'Done' }).click();
    await expect(row(page, 'Supplements yesterday')).toHaveCount(0);

    await page.goto('/');
    await openMore(page);
    await expect(row(page, 'Supplements yesterday')).toBeVisible();
    await expect(row(page, 'Mindfulness')).toBeVisible();
  });

  test('caffeine is logged on Today, not Daily Check-In', async ({ page }) => {
    await page.goto('/');
    await openMore(page);
    const caffeine = row(page, 'Caffeine');
    await expect(caffeine).toContainText('Not logged');
    await caffeine.click();
    const twoPieces = page.getByRole('button', { name: '+2 (250mg)' });
    expect(await twoPieces.evaluate((el) => el.scrollHeight <= el.clientHeight), 'label fits its button').toBe(true);
    await twoPieces.click();
    await expect(caffeine).toContainText('250 mg');
    await expect.poll(() => countDexieRows(page, 'caffeine_logs')).toBe(1);

    await page.goto('/recovery');
    await expect(row(page, 'Hydration')).toBeVisible();
    await expect(caffeine).toHaveCount(0);
  });
});
