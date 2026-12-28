import { expect, test, type Page } from '@playwright/test';
import { collectPageErrors, expectNoHorizontalOverflow, installFixedClock, serverSettings, signIn } from './helpers';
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
    // One finished U1, a week ago (2026-11-02).
    await page.addInitScript(seedHistoryWeeks, 1);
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
});
