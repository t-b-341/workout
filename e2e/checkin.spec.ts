import { expect, test, type Page } from '@playwright/test';
import {
  collectPageErrors,
  countDexieRows,
  expectNoHorizontalOverflow,
  expectReadinessDone,
  expectReadinessNeeded,
  fixedNowPlusDays,
  installFixedClock,
  openMore,
  serverSettings,
  signIn,
  trainButton,
} from './helpers';

const CORE = ['Mood', 'Energy', 'Focus', 'Mental quickness', 'Irritability', 'Anxiety', 'Hunger'] as const;

const sheet = (page: Page) => page.getByTestId('checkin-sheet');

/** Open a sheet, retrying taps that land before React hydrates (see skipReadiness). */
async function openSheet(page: Page, which: 'Check in' | 'Train') {
  const button = which === 'Train' ? trainButton(page) : page.getByRole('button', { name: 'Check in', exact: true });
  await expect(async () => {
    if (!(await sheet(page).isVisible())) await button.click({ timeout: 2_000 });
    await expect(sheet(page).getByRole('heading', { name: which })).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

/** Tap `value` on the 1–5 row called `label`. */
async function rate(page: Page, label: string, value: number) {
  const row = sheet(page).getByText(label, { exact: true }).locator('xpath=../..');
  await row.getByRole('button', { name: String(value), exact: true }).click();
}

async function answerCore(page: Page, answers: Partial<Record<(typeof CORE)[number], number>> = {}) {
  for (const label of CORE) await rate(page, label, answers[label] ?? 3);
}

const section = (page: Page, name: string) => sheet(page).getByRole('region', { name, exact: true });

const stored = (page: Page, table: string) =>
  page.evaluate((t) => JSON.parse(localStorage.getItem(`e2e:db:${t}`) ?? '[]') as Record<string, unknown>[], table);

/** Rows saved on this device, without waiting for the next upload. */
const dexieRows = (page: Page, table: string) =>
  page.evaluate(async (t) => {
    const done = <T,>(req: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    const name = (await indexedDB.databases()).map((d) => d.name).find((n) => n?.startsWith('workout'));
    if (!name) return [];
    const db = await done(indexedDB.open(name));
    try {
      return (await done(db.transaction(t).objectStore(t).getAll())) as Record<string, unknown>[];
    } finally {
      db.close();
    }
  }, table);

test.describe('check in and train', () => {
  test.describe.configure({ timeout: 90_000 });

  test.beforeEach(async ({ context, page }) => {
    await installFixedClock(page);
    await signIn(context);
    await page.goto('/');
  });

  test('a check-in saves and updates the status line', async ({ page }) => {
    const errors = collectPageErrors(page);
    await expect(page.getByTestId('checkin-status')).toContainText('No check-in yet today');
    await openSheet(page, 'Check in');
    await expect(section(page, 'Training')).toHaveCount(0);
    await expect(sheet(page).getByText('Stress', { exact: true })).toHaveCount(0);
    const save = sheet(page).getByRole('button', { name: 'Save', exact: true });
    await sheet(page).getByRole('button', { name: 'Light', exact: true }).click();
    for (const label of CORE.filter((l) => l !== 'Hunger')) await rate(page, label, { Energy: 4, 'Mental quickness': 5, Anxiety: 2 }[label as string] ?? 3);
    await expect(save).toBeDisabled();
    await rate(page, 'Hunger', 5);
    await expectNoHorizontalOverflow(page);
    await save.click();

    await expect(sheet(page)).toBeHidden();
    await expect(page.getByTestId('checkin-status')).toContainText('Last check-in 10:00am · mood 3 · energy 4');
    await expect.poll(async () => (await stored(page, 'stress_logs')).length).toBe(1);
    const [row] = await stored(page, 'stress_logs');
    expect(row).toMatchObject({ mood: 3, energy: 4, mental_quickness: 5, anxiety: 2, hunger: 5, school_load: 1, sleep_hours: 7.5 });
    expect(row.rating ?? null).toBeNull();

    // Stress is only logged on Daily Check-In, so the check-in doesn't show up there.
    await page.goto('/recovery');
    await expect(page.getByRole('button', { name: /^Stress check/ })).toContainText('Not logged');
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test('supplements ask about yesterday on Today and Daily Check-In', async ({ page }) => {
    const errors = collectPageErrors(page);
    const row = page.getByRole('button', { name: /^Supplements yesterday/ });
    await openMore(page);
    await expect(page.getByRole('button', { name: /^(Day's notes|Macro trend hint)/ })).toHaveCount(0);
    await expect(row).toContainText('Not logged');
    await row.click();
    await expect(page.getByText('What did you take yesterday, Sun 11/8?')).toBeVisible();
    await page.getByRole('checkbox', { name: 'ZMA' }).check();
    await expect(row).toContainText('1 of 4');

    await page.goto('/recovery');
    await expect(row).toContainText('1 of 4');
    await row.click();
    await expect(page.getByRole('checkbox', { name: 'ZMA' })).toBeChecked();
    await page.getByRole('checkbox', { name: 'Creatine' }).check();
    await expect(row).toContainText('2 of 4');
    await expect
      .poll(async () => (await dexieRows(page, 'supplement_logs')).map((r) => [r.date, r.zma, r.creatine]))
      .toEqual([['2026-11-08', true, true]]);
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test('oral health asks about yesterday, on Today only', async ({ page }) => {
    const errors = collectPageErrors(page);
    const row = page.getByRole('button', { name: /^Oral health/ });
    await openMore(page);
    await expect(row).toContainText('Not logged');
    await row.click();
    await expect(page.getByText('What did you do yesterday, Sun 11/8?')).toBeVisible();
    await page.getByRole('button', { name: /^Floss/ }).click();
    await expect(row).toContainText('1 of 4');
    await expect
      .poll(async () => (await dexieRows(page, 'oral_health_logs')).map((r) => [r.date, r.floss, r.brush]))
      .toEqual([['2026-11-08', true, false]]);

    // None replaces the ticks and counts as an answer; tapping it again, or unticking the last item, clears the day.
    const none = page.getByRole('button', { name: 'None', exact: true });
    const floss = page.getByRole('button', { name: /Floss Before/ }); // a ticked item's name starts with ✓
    const rows = async () => (await stored(page, 'oral_health_logs')).map((r) => [r.date, r.floss, r.all_done]);
    await none.click();
    await expect(row).toContainText('None');
    await expect(none).toHaveAttribute('aria-pressed', 'true');
    await expect(floss).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(rows).toEqual([['2026-11-08', false, false]]);
    await page.reload();
    await openMore(page);
    await expect(row).toContainText('None');
    await expect(none).toHaveAttribute('aria-pressed', 'true');
    await none.click();
    await expect(row).toContainText('Not logged');
    await expect.poll(rows).toEqual([]);
    await none.click();
    await floss.click();
    await expect(row).toContainText('1 of 4');
    await expect(none).toHaveAttribute('aria-pressed', 'false');
    await floss.click();
    await expect(row).toContainText('Not logged');
    await expectNoHorizontalOverflow(page);

    await page.goto('/recovery');
    await expect(page.getByRole('button', { name: /^Day's notes/ })).toBeVisible();
    await expect(row).toHaveCount(0);
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test("day's notes and the macro trend hint are on Daily Check-In", async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/recovery');
    await expect(page.getByRole('button', { name: /^Macro trend hint/ })).toContainText('No hint');
    const notes = page.getByRole('button', { name: /^Day's notes/ });
    await expect(notes).toContainText('Empty');
    await notes.click();
    await page.getByRole('textbox', { name: 'Day notes' }).fill('Want to deadlift');
    await page.getByRole('textbox', { name: 'Day notes' }).blur();
    await expect(notes).toContainText('Want to deadlift');
    await expect
      .poll(async () => (await stored(page, 'day_notes')).map((r) => [r.date, r.text]))
      .toEqual([['2026-11-09', 'Want to deadlift']]);
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test('kids day has its own card under Work day, one answer per day', async ({ page }) => {
    const errors = collectPageErrors(page);
    const card = page.getByRole('button', { name: /^Kids day\b/ });
    const yes = page.getByRole('button', { name: 'Yes', exact: true });
    const no = page.getByRole('button', { name: 'No', exact: true });
    const key = 'workout:kidsday:v1:2026-11-09';
    const saved = async () => ((await serverSettings(page))[key] as { kidsDay: boolean | null } | undefined)?.kidsDay;

    await openSheet(page, 'Check in');
    await expect(section(page, 'Core')).toBeVisible();
    await expect(sheet(page).getByText(/kids/i)).toHaveCount(0);
    await sheet(page).getByRole('button', { name: 'Close' }).click();

    await openMore(page);
    await expect(card).toContainText('Not set');
    const workTop = (await page.getByRole('button', { name: /^Work day\b/ }).boundingBox())!.y;
    const kidsTop = (await card.boundingBox())!.y;
    const supplementsTop = (await page.getByRole('button', { name: /^Supplements\b/ }).boundingBox())!.y;
    expect(kidsTop).toBeGreaterThan(workTop);
    expect(kidsTop).toBeLessThan(supplementsTop);

    await card.click();
    await yes.click();
    await expect(card).toContainText('Yes');
    await expect.poll(saved).toBe(true);
    await no.click();
    await expect(no).toHaveAttribute('aria-pressed', 'true');
    await expect(yes).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(saved).toBe(false);
    await expectNoHorizontalOverflow(page);

    await page.reload();
    await openMore(page);
    await expect(no).toHaveAttribute('aria-pressed', 'true');
    await no.click();
    await expect(card).toContainText('Not set');
    await yes.click();
    await expect(card).toContainText('Yes');

    await installFixedClock(page, fixedNowPlusDays(1));
    await page.reload();
    await openMore(page);
    await expect(card).toContainText('Not set');
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test('sleep and wake times give the total that Check in and Train use', async ({ page }) => {
    const errors = collectPageErrors(page);
    const row = page.getByRole('button', { name: /^Sleep last night/ });
    const preview = page.getByTestId('sleep-times-preview');
    const save = page.getByRole('button', { name: 'Save', exact: true });
    const times = async () => (await serverSettings(page))['workout:sleeptimes:v1:2026-11-09'];
    const fill = async (name: string, hour: string, minute: string) => {
      await page.getByRole('textbox', { name: `${name} hour` }).fill(hour);
      await page.getByRole('textbox', { name: `${name} minute` }).fill(minute);
    };

    await openMore(page);
    await expect(row).toContainText('Not logged');
    await row.click();
    await expect(save).toBeDisabled();

    // One time can be saved alone; without both, the slider is still asked.
    await fill('Wake', '6', '45');
    await save.click();
    await expect(row).toContainText('Woke 6:45 AM');
    await openSheet(page, 'Check in');
    await expect(section(page, 'Sleep')).toBeVisible();
    await sheet(page).getByRole('button', { name: 'Close' }).click();

    await fill('Sleep', '10', '30');
    await expect(preview).toContainText('Choose Previous day or Same day');
    await expect(save).toBeDisabled();
    await page.getByRole('button', { name: 'Same day · AM' }).click();
    await expect(preview).toContainText('earlier than wake time');
    await expect(save).toBeDisabled();
    await page.getByRole('button', { name: 'Previous day · PM' }).click();
    await expect(preview).toHaveText('10:30 PM → 6:45 AM · 8h 15m');
    await save.click();
    await expect(row).toContainText('10:30 PM → 6:45 AM · 8h 15m');
    await expect.poll(times).toMatchObject({ sleepMin: -90, wakeMin: 405 });
    await expectNoHorizontalOverflow(page);

    await page.reload();
    await openMore(page);
    await expect(page.getByRole('textbox', { name: 'Sleep hour' })).toHaveValue('10');
    await expect(page.getByRole('button', { name: 'Previous day · PM' })).toHaveAttribute('aria-pressed', 'true');

    await openSheet(page, 'Train');
    await expect(section(page, 'Core')).toBeVisible();
    await expect(section(page, 'Sleep')).toHaveCount(0);
    await answerCore(page);
    await section(page, 'School load').getByRole('button', { name: 'None', exact: true }).click();
    await rate(page, 'Soreness', 1);
    await rate(page, 'Want to train', 5);
    await section(page, 'Training').getByRole('button', { name: 'No', exact: true }).click();
    await sheet(page).getByRole('button', { name: 'See recommendation' }).click();
    await sheet(page).getByRole('button', { name: 'Accept · Standard' }).click();
    await expect(sheet(page)).toBeHidden();
    expect((await dexieRows(page, 'stress_logs')).map((r) => r.sleepHours)).toEqual([8.25]);
    expect((await dexieRows(page, 'readiness_logs')).map((r) => r.sleepHours)).toEqual([8.25]);

    // To bed after midnight: Same day. Clear empties the day.
    await fill('Sleep', '1', '00');
    await page.getByRole('button', { name: 'Same day · AM' }).click();
    await save.click();
    await expect(row).toContainText('1:00 AM → 6:45 AM · 5h 45m');
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(row).toContainText('Not logged');
    await expect(page.getByRole('textbox', { name: 'Sleep hour' })).toHaveValue('');
    await expect.poll(times).toMatchObject({ sleepMin: null, wakeMin: null });
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test('Train after a fresh check-in asks only the training questions', async ({ page }) => {
    await openSheet(page, 'Check in');
    await answerCore(page);
    await sheet(page).getByRole('button', { name: 'None', exact: true }).click();
    await sheet(page).getByRole('button', { name: 'Save', exact: true }).click();
    await expect(sheet(page)).toBeHidden();

    await openSheet(page, 'Train');
    await expect(section(page, 'Training')).toBeVisible();
    for (const name of ['Core', 'School load', 'Sleep', 'Optional']) await expect(section(page, name)).toHaveCount(0);
  });

  test('Train without a check-in asks everything, then the session starts', async ({ page }) => {
    const errors = collectPageErrors(page);
    await expectReadinessNeeded(page, 'U1');
    await openSheet(page, 'Train');
    for (const name of ['Core', 'School load', 'Sleep', 'Training']) await expect(section(page, name)).toBeVisible();
    await answerCore(page);
    await section(page, 'School load').getByRole('button', { name: 'None', exact: true }).click();
    await rate(page, 'Soreness', 1);
    await rate(page, 'Want to train', 5);
    await section(page, 'Training').getByRole('button', { name: 'No', exact: true }).click();
    await sheet(page).getByRole('button', { name: 'See recommendation' }).click();
    await sheet(page).getByRole('button', { name: 'Accept · Standard' }).click();

    await expect(sheet(page)).toBeHidden();
    await expectReadinessDone(page, 'U1');
    expect(await countDexieRows(page, 'stress_logs')).toBe(1);
    expect(await countDexieRows(page, 'readiness_logs')).toBe(1);
    await page.getByRole('button', { name: 'Start workout' }).click();
    await expect(page.getByText('How recovered do you feel right now?')).toBeVisible();
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test('high anxiety offers support', async ({ page }) => {
    await openSheet(page, 'Check in');
    await answerCore(page, { Anxiety: 4 });
    await sheet(page).getByRole('button', { name: 'None', exact: true }).click();
    await sheet(page).getByRole('button', { name: 'Save', exact: true }).click();
    await expect(sheet(page).getByRole('button', { name: 'Thought record' })).toBeVisible();
  });

  test('bodyweight shows a 7-day average on Daily Check-In and in History', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.addInitScript(() => {
      if (localStorage.getItem('e2e:db:bodyweight_logs')) return;
      const row = (date: string, bodyweight: number) => ({
        user_id: '00000000-0000-4000-8000-000000000001', id: `bw-${date}`, date, iso_week: '2026-W45', bodyweight, updated_at: `${date}T12:00:00.000Z`,
      });
      localStorage.setItem('e2e:db:bodyweight_logs', JSON.stringify([row('2026-11-02', 300), row('2026-11-03', 200), row('2026-11-06', 201)]));
    });
    await page.goto('/recovery');
    await page.getByRole('button', { name: /^Bodyweight/ }).click();
    await expect(page.getByText('7-day average 200.5 lb · 2 weigh-ins')).toBeVisible();
    await page.getByLabel('Bodyweight in lb').fill('205');
    await page.getByLabel('Bodyweight in lb').locator('xpath=..').getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('7-day average 202.0 lb · 3 weigh-ins')).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.goto('/history');
    await page.getByRole('tab', { name: 'BW' }).click();
    await expect(page.getByText('Trend (raw + 7-day avg)')).toBeVisible();
    await expect(page.getByText('7-day avg 202.0')).toBeVisible();
    await expectNoHorizontalOverflow(page);
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test('low mood offers support that closes in one tap', async ({ page }) => {
    await openSheet(page, 'Check in');
    await answerCore(page, { Mood: 2 });
    await sheet(page).getByRole('button', { name: 'None', exact: true }).click();
    await sheet(page).getByRole('button', { name: 'Save', exact: true }).click();
    await expect(sheet(page).getByRole('button', { name: 'Thought record' })).toBeVisible();
    await expect(sheet(page).getByRole('button', { name: 'Overwhelm protocol' })).toBeVisible();
    await sheet(page).getByRole('button', { name: 'Done', exact: true }).click();
    await expect(sheet(page)).toBeHidden();
    await expect(page.getByTestId('checkin-status')).toContainText('mood 2');
  });
});
