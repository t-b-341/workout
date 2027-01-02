import { expect, test, type Page } from '@playwright/test';
import { collectPageErrors, expectNoHorizontalOverflow, installFixedClock, quickSessionButton, signIn } from './helpers';

async function openMartialArts(page: Page) {
  const option = page.getByRole('button', { name: /^Martial arts/ });
  await page.goto('/');
  await expect(async () => {
    if (!(await option.isVisible())) await quickSessionButton(page).click({ timeout: 2_000 });
    await option.click({ timeout: 2_000 });
    await expect(page.getByRole('heading', { name: 'Martial arts' })).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

async function saved(page: Page) {
  const raw = await page.evaluate(() => localStorage.getItem('e2e:db:martial_arts_logs') ?? '[]');
  return (JSON.parse(raw) as Record<string, unknown>[]).map((r) => [r.discipline, r.gi_style, r.worked_on, r.notes]);
}

test.describe('class details', () => {
  test.describe.configure({ timeout: 90_000 });

  test.beforeEach(async ({ context, page }) => {
    await installFixedClock(page);
    await signIn(context);
    await openMartialArts(page);
  });

  test('BJJ: gi, positions and their techniques are logged, shown, edited and cleared', async ({ page }) => {
    const errors = collectPageErrors(page);
    const press = (name: string) => page.getByRole('button', { name, exact: true }).click();
    const log = page.getByRole('button', { name: 'Log class' });
    await press('BJJ');
    await expect(log).toBeDisabled();
    await expect(page.getByText('Pick Gi or No-Gi to log BJJ.')).toBeVisible();
    await press('Gi');
    await press('No-Gi');
    await expect(log).toBeEnabled();
    await press('Mount');
    await press('Half guard');
    const half = page.getByRole('group', { name: 'Half guard techniques' });
    const mount = page.getByRole('group', { name: 'Mount techniques' });
    await half.getByRole('button', { name: 'Sweeps' }).click();
    await mount.getByRole('button', { name: 'Submissions' }).click();
    await expect(mount.getByRole('button', { name: 'Sweeps' })).toHaveCount(0);
    await page.getByRole('textbox', { name: 'BJJ notes' }).fill('good rounds');
    await expectNoHorizontalOverflow(page);
    await log.click();
    await expect(page.getByText('BJJ (No-Gi) · 60 min')).toBeVisible();
    await expect.poll(() => saved(page)).toEqual([
      ['bjj', 'nogi', [{ name: 'Half guard', types: ['Sweeps'] }, { name: 'Mount', types: ['Submissions'] }], 'good rounds'],
    ]);

    await page.goto('/cardio');
    const section = page.getByRole('region', { name: 'Martial arts' });
    await expect(section).toContainText('BJJ (No-Gi) · 60 min');
    await expect(section).toContainText('Half guard: Sweeps · Mount: Submissions');
    await section.getByRole('button', { name: 'Edit' }).click();
    const sheet = page.getByRole('dialog', { name: 'Edit class' });
    const save = sheet.getByRole('button', { name: 'Save', exact: true });
    await expect(sheet.getByRole('button', { name: 'No-Gi', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await sheet.getByRole('button', { name: 'Gi', exact: true }).click();
    await sheet.getByRole('button', { name: 'Mount', exact: true }).click();
    await sheet.getByLabel('Notes (optional)').fill('');
    await save.click();
    await expect(section).toContainText('BJJ (Gi) · 60 min');
    await expect.poll(() => saved(page)).toEqual([['bjj', 'gi', [{ name: 'Half guard', types: ['Sweeps'] }], null]]);

    // Another class has no gi or positions, so they go, on the server too.
    await section.getByRole('button', { name: 'Edit' }).click();
    await sheet.getByLabel('Class').selectOption('judo');
    await expect(sheet.getByRole('button', { name: 'Half guard', exact: true })).toHaveCount(0);
    await save.click();
    await expect.poll(() => saved(page)).toEqual([['judo', null, null, null]]);
    await page.reload();
    await expect(section).toContainText('Judo · 60 min');
    await expect(section).not.toContainText('Half guard');
    expect(errors.pageErrors, errors.pageErrors.join('\n')).toEqual([]);
  });

  test('Wrestling: techniques are tapped, and an added one becomes a button until removed', async ({ page }) => {
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await button('Wrestling').click();
    await button('Arm drag').click();
    await button('Single leg').click();
    const add = page.getByRole('textbox', { name: 'Add a technique' });
    await add.fill(' Knee  tap');
    await add.press('Enter');
    await expect(button('Knee tap')).toHaveAttribute('aria-pressed', 'true');
    await expect(add).toHaveValue('');
    // Typing one that is listed picks it instead of adding a second button.
    await add.fill('double LEG');
    await button('Add').click();
    await expect(button('Double leg')).toHaveAttribute('aria-pressed', 'true');
    await expectNoHorizontalOverflow(page);
    await button('Log class').click();
    await expect(page.getByText('Single leg, Double leg, Arm drag, Knee tap')).toBeVisible();

    await openMartialArts(page);
    await button('Wrestling').click();
    await expect(button('Knee tap')).toHaveAttribute('aria-pressed', 'false');
    await button('Remove added').click();
    await button('Remove Knee tap').click();
    await expect(button('Remove Knee tap')).toHaveCount(0);
    await expect(button('Knee tap')).toHaveCount(0);
    await page.goto('/cardio');
    await expect(page.getByRole('region', { name: 'Martial arts' })).toContainText('Knee tap');
  });
});
