import { expect, test, type Page } from '@playwright/test';
import {
  collectPageErrors,
  expectNoHorizontalOverflow,
  expectReadinessNeeded,
  fixedNowPlusDays,
  installFixedClock,
  openMore,
  serverSettings,
  signIn,
  skipReadiness,
  trainButton,
} from './helpers';
import { seedHistoryWeeks } from './seed';

const card = (page: Page) => page.getByRole('region', { name: 'Current format' });

async function openProgram(page: Page) {
  await page.goto('/program');
  await expect(card(page).getByRole('radio', { name: /^Standard week/ })).toBeVisible({ timeout: 20_000 });
}

/** A click that lands before React hydrates is dropped on WebKit, so retry until it sticks. */
async function chooseFormat(page: Page, name: RegExp) {
  const radio = card(page).getByRole('radio', { name });
  await expect(async () => {
    await radio.check({ timeout: 2_000 });
    await expect(radio).toBeChecked({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
}

test.describe('program format', () => {
  test.describe.configure({ timeout: 90_000 });

  test.beforeEach(async ({ context, page }) => {
    await installFixedClock(page);
    await signIn(context);
    // One finished U1, a week ago (2026-11-02). Seeded once, not on every load, so later sessions stay on the server.
    await page.goto('/manifest.json');
    await page.evaluate(seedHistoryWeeks, 1);
  });

  test('choosing the rotation is saved, synced and survives a reload', async ({ page }) => {
    await openProgram(page);
    await expect(card(page).getByRole('radio', { name: /^Standard week/ })).toBeChecked();
    await chooseFormat(page, /^A\/B\/C rotation/);
    await expect(card(page).getByText('Next: B (L1) · last: A, Nov 2')).toBeVisible();
    await expect
      .poll(async () => (await serverSettings(page))['program:format:v1:2026-11-09'])
      .toMatchObject({ format: 'rotation' });

    await openProgram(page);
    await expect(card(page).getByRole('radio', { name: /^A\/B\/C rotation/ })).toBeChecked();
    await expect(card(page).getByText('Next: B (L1) · last: A, Nov 2')).toBeVisible();
  });

  test('edits the loop and the cardio week', async ({ page }) => {
    const errors = collectPageErrors(page);
    await openProgram(page);
    await chooseFormat(page, /^A\/B\/C rotation/);
    await card(page).getByRole('button', { name: 'Edit order' }).click();
    await expect(card(page).getByRole('button', { name: 'Move U1 up' })).toBeDisabled();
    await card(page).getByRole('button', { name: 'Move L1 up' }).click();
    await card(page).getByRole('button', { name: 'Remove U3' }).click();
    await expect(card(page).getByText('Next: C (U2) · last: B, Nov 2')).toBeVisible();
    await expect(card(page).getByRole('button', { name: 'Add U3' })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expect
      .poll(async () => (await serverSettings(page))['program:format:v1:2026-11-09'])
      .toMatchObject({ rotation: ['L1', 'U1', 'U2', 'L2', 'L3'] });

    await chooseFormat(page, /^Upper\/lower \+ cardio/);
    await expect(card(page).getByText('4 lifting days, 2 cardio days')).toBeVisible();
    await card(page).getByRole('button', { name: 'Edit days' }).click();
    await card(page).getByRole('combobox', { name: 'Sunday' }).selectOption('cardio');
    await expect(card(page).getByText('4 lifting days, 3 cardio days')).toBeVisible();
    await expectNoHorizontalOverflow(page);
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test('Schedule lists the loop as up next, without dates or missed days', async ({ page }) => {
    await openProgram(page);
    await chooseFormat(page, /^A\/B\/C rotation/);
    const upNext = page.getByRole('list', { name: 'Up next' });
    await expect(upNext.getByRole('button')).toHaveText([
      /B · L1.*Lower \(Full\)/,
      /C · U2/,
      /D · L2/,
      /E · U3/,
      /F · L3/,
      /A · U1/,
    ]);
    await expect(page.locator('#schedule-body')).not.toContainText(/missed/i);
    await expect(page.getByRole('button', { name: 'A · U1', exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await upNext.getByRole('button', { name: /C · U2/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Up next: C' });
    await expect(sheet.getByRole('button', { name: 'Use on Today · U2' })).toBeVisible();
    await expect(sheet.getByRole('button', { name: /skip/i })).toHaveCount(0);
  });

  test('Schedule shows cardio days that link to Cardio', async ({ page }) => {
    await openProgram(page);
    await chooseFormat(page, /^Upper\/lower \+ cardio/);
    const wednesday = page.locator('#schedule-body').getByRole('link', { name: /Wed 11\/11.*Cardio/ });
    await expect(wednesday).toHaveAttribute('href', '/cardio');
    await expect(page.locator('#schedule-body')).not.toContainText('Sun 11/15');
  });

  /** Choose a format in Program and wait until it is saved. */
  async function saveFormat(page: Page, name: RegExp, id: string) {
    await openProgram(page);
    await chooseFormat(page, name);
    await expect
      .poll(async () => Object.entries(await serverSettings(page)).filter(([key]) => key.startsWith('program:format')))
      .toEqual([[expect.any(String), expect.objectContaining({ format: id })]]);
  }

  test('Today moves to the next workout in the loop as soon as the format changes', async ({ page }) => {
    await page.goto('/');
    await expectReadinessNeeded(page, 'U1');
    await saveFormat(page, /^A\/B\/C rotation/, 'rotation');
    await page.goto('/');
    await expectReadinessNeeded(page, 'L1');
    await openMore(page);
    await expect(page.getByRole('heading', { name: 'Lower (Full)', exact: true })).toBeVisible();
  });

  test('a finished workout stays on Today until tomorrow', async ({ page }) => {
    await saveFormat(page, /^A\/B\/C rotation/, 'rotation');
    await page.goto('/');
    await expectReadinessNeeded(page, 'L1');
    await skipReadiness(page);
    await page.getByRole('button', { name: 'Start workout' }).click();
    await page.getByRole('button', { name: '5', exact: true }).click();
    await page.getByRole('button', { name: 'Log set', exact: true }).first().click();
    await page.getByRole('button', { name: 'Finish session' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
    await expect(page.getByText('You can still edit sets below.')).toBeVisible();

    await page.goto('/');
    await expect(trainButton(page)).toHaveText(/^Train · L1/);
    await expect(page.getByText('You can still edit sets below.')).toBeVisible();

    await installFixedClock(page, fixedNowPlusDays(1));
    await page.goto('/');
    await expectReadinessNeeded(page, 'U2');
  });

  test('a cardio day asks for cardio and still offers the next workout', async ({ page }) => {
    const errors = collectPageErrors(page);
    await installFixedClock(page, fixedNowPlusDays(2));
    await saveFormat(page, /^Upper\/lower \+ cardio/, 'cardioWeek');
    await page.goto('/');
    const card = page.getByRole('region', { name: 'Cardio day' });
    await expect(card).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('checkin-status')).toHaveText('No check-in yet today · Cardio day');
    await expect(trainButton(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Start workout' })).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    await card.getByRole('link', { name: 'Log cardio' }).click();
    await page.getByRole('button', { name: 'Log LISS' }).click();
    await expect(page.getByText('No cardio logged yet this week.')).toHaveCount(0);
    await page.goto('/');
    await expect(card.getByRole('heading', { name: 'Cardio day · done' })).toBeVisible();

    await card.getByRole('button', { name: 'Do U2 instead' }).click();
    await expectReadinessNeeded(page, 'U2');
    await expect(card).toHaveCount(0);
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test('HRV and naps can be logged on a cardio day without counting as training', async ({ page }) => {
    await installFixedClock(page, fixedNowPlusDays(2));
    await saveFormat(page, /^Upper\/lower \+ cardio/, 'cardioWeek');
    await page.goto('/recovery');
    const rmssd = page.getByRole('spinbutton', { name: 'RMSSD' });
    const nap = page.getByRole('button', { name: '20 min', exact: true });
    // Retried: a tap that lands before the page is ready is dropped.
    await expect(async () => {
      if (!(await rmssd.isVisible())) await page.getByRole('button', { name: /^Morning HRV/ }).click({ timeout: 2_000 });
      await expect(rmssd).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 20_000 });
    await page.getByRole('button', { name: /^Nap/ }).click();
    await expect(rmssd).toBeEnabled();
    await rmssd.fill('42');
    await page.getByRole('button', { name: 'Save HRV' }).click();
    // The nap card adds to the saved row, so wait until the page has it.
    await expect(page.getByRole('button', { name: /^Morning HRV.*42/ })).toBeVisible();
    await nap.click();
    await expect
      .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('e2e:db:readiness_logs') ?? '[]')))
      .toContainEqual(expect.objectContaining({ hrv_rmssd: 42, nap_duration_min: 20 }));

    await page.goto('/');
    const card = page.getByRole('region', { name: 'Cardio day' });
    await expect(card).toBeVisible();
    await openMore(page);
    await expect(page.getByText(/Did you train/)).toHaveCount(0);
    await card.getByRole('button', { name: 'Do U2 instead' }).click();
    await expectReadinessNeeded(page, 'U2');
  });

  test('Sunday: a rest day in the cardio week, and an ordinary day in the rotation', async ({ page }) => {
    await installFixedClock(page, fixedNowPlusDays(6));
    await saveFormat(page, /^Upper\/lower \+ cardio/, 'cardioWeek');
    await page.goto('/');
    await expect(page.getByRole('region', { name: 'Rest day' })).toContainText('Nothing planned today.');

    await saveFormat(page, /^A\/B\/C rotation/, 'rotation');
    await page.goto('/');
    await expectReadinessNeeded(page, 'L1');
    await skipReadiness(page);
    await expect(page.getByText("Monday's workout", { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Start workout' })).toBeVisible();
  });
});
