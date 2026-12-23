import { expect, test, type Page } from '@playwright/test';
import { E2E_USER_ID } from '../src/lib/supabase/e2eStub';
import { installFixedClock, prescriptionWeight, putServerSetting, serverSettings, signIn, skipReadiness } from './helpers';
import { seedHistoryWeeks } from './seed';

type DevWindow = {
  __workoutDev?: {
    importCompletedSession: (input: {
      durationMin: number;
      lifts: { liftId: string; weight: number; reps: number }[];
    }) => Promise<{ sessionId: string }>;
  };
};

/** Polls because a background sync briefly empties the table. */
async function expectPushPressWeight(page: Page, weight: number) {
  await expect.poll(() => prescriptionWeight(page, `${E2E_USER_ID}-U1-pp-10`)).toBe(weight);
}

async function turnOn(page: Page) {
  await page.goto('/settings');
  const on = page.getByRole('button', { name: 'Turn off automatic increases' });
  // Retried like `skipReadiness`: WebKit sometimes drops a tap right after a page load.
  await expect(async () => {
    if (!(await on.isVisible())) {
      await page.getByRole('button', { name: 'Turn on automatic increases' }).click({ timeout: 2_000 });
    }
    await expect(on).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  // The switch moves before the save finishes, and the next step loads a new page.
  await expect.poll(async () => (await serverSettings(page))['progression:autoRaise:v1']).toBe(true);
}

/** Monday's Push Press is 2 sets of 3–6 at 145, so 6 and 6 earns the next weight. */
async function finishPushPressAtTopReps(page: Page) {
  await page.goto('/');
  await skipReadiness(page);
  await page.getByRole('button', { name: 'Start workout' }).click();
  await page.getByRole('button', { name: '5', exact: true }).click();
  const card = page.locator('[id^="lift-"]').first();
  await expect(card).toContainText('Push Press');
  for (let set = 0; set < 2; set++) {
    const more = card.getByRole('button', { name: /increase reps$/ }).first();
    for (let rep = 0; rep < 3; rep++) await more.click();
    await card.getByRole('button', { name: 'Log set' }).first().click();
    // The card folds up after its last set.
    if (set === 0) await expect(card.getByText('Done', { exact: true })).toHaveCount(1);
    else await expect(card.getByRole('button', { name: /2 sets done - top 145 x 6/ })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Finish session' }).click();
  await expect(page.getByRole('heading', { name: 'Workout complete!' })).toBeVisible();
}

async function importPushPress(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Today' })).toBeVisible();
  await page.waitForFunction(() => Boolean((window as unknown as DevWindow).__workoutDev));
  await page.evaluate(() =>
    (window as unknown as DevWindow).__workoutDev!.importCompletedSession({
      durationMin: 30,
      lifts: [{ liftId: 'pp', weight: 145, reps: 6 }],
    }),
  );
  const rows = await page.evaluate(() => localStorage.getItem('e2e:db:session_logs') ?? '[]');
  expect(JSON.parse(rows)).toEqual([expect.objectContaining({ completed_at: expect.any(String) })]);
}

async function openBlockPrompt(page: Page) {
  await page.goto('/program');
  await expect(page.getByRole('heading', { name: 'Program' }).first()).toBeVisible();
  // The suite clock's Monday then starts week 1 of block 2.
  await putServerSetting(page, 'mesocycle:config', { startDate: '2026-10-05', accumulation: 4, deload: 1 });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Apply suggestion' })).toBeVisible();
}

test.describe('raise weights automatically', () => {
  test.describe.configure({ timeout: 90_000 });

  test.beforeEach(async ({ context, page }) => {
    await installFixedClock(page);
    await signIn(context);
  });

  test('off by default: finishing a planned day keeps the weight', async ({ page }) => {
    await finishPushPressAtTopReps(page);
    const recap = page.getByRole('dialog');
    await expect(recap.getByRole('heading', { name: 'Progression' })).toHaveCount(0);
    await expect(page.getByText(/advanced|heavier next session/)).toHaveCount(0);
    await recap.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByText('You can still edit sets below.')).toBeVisible();
    await expect(page.getByText('Re-run progression')).toHaveCount(0);
    await expectPushPressWeight(page, 145);

    await page.getByRole('button', { name: /recap/i }).click();
    await expect(page.getByRole('heading', { name: 'Session recap' })).toBeVisible();
    await expect(page.getByRole('dialog').getByRole('heading', { name: 'Progression' })).toHaveCount(0);
  });

  test('on: finishing a planned day raises the weight', async ({ page }) => {
    await turnOn(page);
    await finishPushPressAtTopReps(page);
    await expect(page.getByRole('dialog').getByText('1 advanced')).toBeVisible();
    await expectPushPressWeight(page, 150);
    await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('button', { name: 'Re-run progression' })).toBeVisible();
  });

  test('off: importing a workout keeps the weight', async ({ page }) => {
    await importPushPress(page);
    await expectPushPressWeight(page, 145);
  });

  test('on: importing a workout raises the weight', async ({ page }) => {
    await turnOn(page);
    await importPushPress(page);
    await expectPushPressWeight(page, 150);
  });

  test('the block prompt offers new weights only when on', async ({ page }) => {
    await page.addInitScript(seedHistoryWeeks, 5);
    await openBlockPrompt(page);
    await expect(page.getByRole('button', { name: 'Apply starting weights' })).toHaveCount(0);
    await turnOn(page);
    await page.goto('/program');
    await expect(page.getByRole('button', { name: 'Apply starting weights' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Apply suggestion' })).toBeVisible();
  });
});
