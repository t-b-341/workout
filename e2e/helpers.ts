import { expect, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { E2E_USER_ID } from '../src/lib/supabase/e2eStub';

/**
 * Monday 2026-11-09 10:00 in America/Chicago.
 * That week is CST (UTC−6), so 10:00 local is 16:00 UTC. An absolute instant
 * keeps the browser's calendar day stable when the runner itself is on UTC.
 */
export const FIXED_NOW = new Date('2026-11-09T16:00:00.000Z');

/** Same Chicago morning, `days` after `FIXED_NOW`. Sunday of that week is +6. */
export function fixedNowPlusDays(days: number): Date {
  return new Date(FIXED_NOW.getTime() + days * 24 * 60 * 60 * 1000);
}

/**
 * Freeze `Date.now()` and `new Date()` before the first navigation.
 * `setFixedTime` leaves timers running. Call again to move the frozen instant;
 * do not resume the wall clock.
 */
export async function installFixedClock(page: Page, at: Date = FIXED_NOW): Promise<void> {
  await page.clock.setFixedTime(at);
}

/** Sets the cookie the E2E stub treats as a signed-in session. */
export async function signIn(context: BrowserContext) {
  await context.addCookies([
    {
      name: 'e2e-user',
      value: '1',
      domain: '127.0.0.1',
      path: '/',
      sameSite: 'Lax',
    },
  ]);
}

/** `scrollWidth` noticeably wider than the layout viewport usually means horizontal scroll. */
export async function expectNoHorizontalOverflow(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => {
    const root = document.documentElement;
    return { scrollWidth: root.scrollWidth, clientWidth: root.clientWidth };
  });
  expect(
    scrollWidth,
    `layout overflow: scrollWidth ${scrollWidth} > clientWidth ${clientWidth}`,
  ).toBeLessThanOrEqual(clientWidth + 1);
}

/** Records uncaught page errors and `console.error` lines for the rest of the test. */
export function collectPageErrors(page: Page) {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (error) => {
    pageErrors.push(error instanceof Error ? error.message : String(error));
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  return { pageErrors, consoleErrors };
}

/** Row count in the signed-in Dexie database. Missing database or table counts as 0. */
export async function countDexieRows(page: Page, table: string): Promise<number> {
  return page.evaluate(
    async ({ userId, tableName }: { userId: string; tableName: string }) => {
      const name = `workout-${userId}`;
      const existing = await indexedDB.databases();
      if (!existing.some((db) => db.name === name)) return 0;
      return await new Promise<number>((resolve, reject) => {
        const req = indexedDB.open(name);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(tableName)) {
            db.close();
            resolve(0);
            return;
          }
          const getReq = db.transaction(tableName, 'readonly').objectStore(tableName).count();
          getReq.onerror = () => {
            db.close();
            reject(getReq.error);
          };
          getReq.onsuccess = () => {
            const count = getReq.result;
            db.close();
            resolve(count);
          };
        };
      });
    },
    { userId: E2E_USER_ID, tableName: table },
  );
}

/** Train on Today. Reads "Train · U1" until readiness is answered or skipped, then "Train · U1 · standard". */
export function trainButton(page: Page) {
  return page.getByRole('button', { name: /^Train · / });
}

export async function expectReadinessNeeded(page: Page, templateId: string) {
  await expect(page.getByRole('button', { name: `Train · ${templateId}`, exact: true })).toBeVisible();
}

export async function expectReadinessDone(page: Page, templateId: string) {
  await expect(
    page.getByRole('button', { name: new RegExp(`^Train · ${templateId} · (standard|light|skip)$`) }),
  ).toBeVisible();
}

/**
 * Open the Train sheet and tap "Skip check" until readiness is settled.
 * On WebKit a click that lands before React hydrates is dropped (seen 2/15 in a
 * probe, and as a CI flake), so a single click is not enough.
 */
export async function skipReadiness(page: Page) {
  const skip = page.getByRole('button', { name: 'Skip check' });
  await expect(async () => {
    if (!(await skip.isVisible())) await trainButton(page).click({ timeout: 2_000 });
    await skip.click({ timeout: 2_000 });
    await expect(page.getByTestId('checkin-sheet')).toBeHidden({ timeout: 2_000 });
    await expect(trainButton(page)).toHaveText(/ · (standard|light|skip)$/, { timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

/** Quick Session's own button, beside Check in at the top of Today (task 016). */
export function quickSessionButton(page: Page) {
  return page.getByTestId('today-entry').getByRole('button', { name: 'Quick Session', exact: true });
}

/** Expand "More" on Today (plan, prompts, trackers). It stays open across reloads. */
export async function openMore(page: Page) {
  const more = page.getByRole('button', { name: /^More · / });
  await expect(async () => {
    if ((await more.getAttribute('aria-expanded', { timeout: 2_000 })) !== 'true') await more.click({ timeout: 2_000 });
    await expect(more).toHaveAttribute('aria-expanded', 'true', { timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
}

/**
 * The control is usable on the unscrolled page: its top, centre and bottom edge each win a
 * hit-test, so nothing fixed (bottom nav, Jump bar) covers it (task 005).
 */
export async function expectTappableWithoutScrolling(page: Page, control: Locator, label: string) {
  await expect(control).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  const result = await control.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const covered = [rect.top + 2, rect.top + rect.height / 2, rect.bottom - 2].flatMap((y) => {
      const hit = document.elementFromPoint(x, y);
      return hit && el.contains(hit) ? [] : [`y=${Math.round(y)}: ${hit?.textContent?.trim().slice(0, 40) ?? 'off screen'}`];
    });
    return { covered, bottom: rect.bottom, viewport: window.innerHeight };
  });
  expect(result.covered, `${label} (bottom ${result.bottom}px of ${result.viewport}px) is covered`).toEqual([]);
}

/** Saved weight of one prescription in the signed-in Dexie database. */
export async function prescriptionWeight(page: Page, id: string): Promise<number | undefined> {
  return page.evaluate(
    ({ name, key }) =>
      new Promise<number | undefined>((resolve, reject) => {
        const req = indexedDB.open(name);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const get = db.transaction('prescriptions', 'readonly').objectStore('prescriptions').get(key);
          get.onerror = () => reject(get.error);
          get.onsuccess = () => {
            db.close();
            resolve(get.result?.weight);
          };
        };
      }),
    { name: `workout-${E2E_USER_ID}`, key: id },
  );
}

/** Save one synced setting on the server. Reload afterwards so the app pulls it. */
export async function putServerSetting(page: Page, key: string, value: unknown): Promise<void> {
  await page.evaluate(
    ({ id, userId, settingValue }) => {
      const table = 'e2e:db:user_settings';
      const now = new Date().toISOString();
      const rows = (JSON.parse(localStorage.getItem(table) ?? '[]') as { id: string }[]).filter((r) => r.id !== id);
      const row = { id, user_id: userId, value: settingValue, edited_at: now, updated_at: now };
      localStorage.setItem(table, JSON.stringify([...rows, row]));
    },
    { id: `${E2E_USER_ID}:${key}`, userId: E2E_USER_ID, settingValue: value },
  );
}

/** Synced settings on the server, by key. */
export async function serverSettings(page: Page): Promise<Record<string, unknown>> {
  const raw = await page.evaluate(() => localStorage.getItem('e2e:db:user_settings') ?? '[]');
  const rows = JSON.parse(raw) as { id: string; value: unknown }[];
  return Object.fromEntries(rows.map((row) => [row.id.slice(E2E_USER_ID.length + 1), row.value]));
}

/** Bonk Check-in on Today, beside Check in (task 017). */
export function bonkButton(page: Page) {
  return page.getByTestId('today-entry').getByRole('button', { name: 'Bonk Check-in', exact: true });
}
