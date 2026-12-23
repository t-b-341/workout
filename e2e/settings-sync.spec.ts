import { expect, test, type Page } from '@playwright/test';
import { E2E_USER_ID } from '../src/lib/supabase/e2eStub';
import { installFixedClock, serverSettings, signIn } from './helpers';

const DB_NAME = `workout-${E2E_USER_ID}`;
const autoRaiseOn = (page: Page) => page.getByRole('button', { name: 'Turn off automatic increases' });
const autoRaiseOff = (page: Page) => page.getByRole('button', { name: 'Turn on automatic increases' });
const hideTemplate = (page: Page, id: string) => page.getByRole('button', { name: `Hide ${id}`, exact: true });
const showTemplate = (page: Page, id: string) => page.getByRole('button', { name: `Show ${id}`, exact: true });

async function openSettings(page: Page) {
  await page.goto('/settings');
  await expect(page.getByText('Raise weights automatically')).toBeVisible({ timeout: 20_000 });
}

/** Same origin, but not the app, so nothing holds the database open. */
async function leaveApp(page: Page) {
  await page.goto('/manifest.json');
}

/** A device that has never opened the app. The stub's server is in localStorage and stays. */
async function becomeFreshDevice(page: Page) {
  await leaveApp(page);
  await page.evaluate(
    (name) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.deleteDatabase(name);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
        req.onblocked = () => reject(new Error('database still open'));
      }),
    DB_NAME,
  );
}

/** Rebuild the app's database as version 41 left it, with these settings in `meta`. */
async function rebuildAsVersion41(page: Page, meta: { key: string; value: unknown }[]) {
  await leaveApp(page);
  await page.evaluate(
    async ({ name, rows }) => {
      const done = <T,>(req: IDBRequest<T>) =>
        new Promise<T>((resolve, reject) => {
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
      const current = await done(indexedDB.open(name));
      const stores = [...current.objectStoreNames].filter((store) => store !== 'user_settings');
      const tx = current.transaction(stores);
      const schema = stores.map((store) => {
        const os = tx.objectStore(store);
        const indexes = [...os.indexNames].map((index) => {
          const { keyPath, unique, multiEntry } = os.index(index);
          return { index, keyPath, unique, multiEntry };
        });
        return { store, keyPath: os.keyPath, indexes };
      });
      current.close();
      await done(indexedDB.deleteDatabase(name));

      // Dexie stores version 41 as 410.
      const open = indexedDB.open(name, 410);
      open.onupgradeneeded = () => {
        for (const { store, keyPath, indexes } of schema) {
          const os = open.result.createObjectStore(store, { keyPath });
          for (const { index, keyPath: path, ...options } of indexes) os.createIndex(index, path, options);
        }
        for (const row of rows) open.transaction!.objectStore('meta').put(row);
      };
      (await done(open)).close();
    },
    { name: DB_NAME, rows: meta },
  );
}

test.describe('synced settings', () => {
  test.describe.configure({ timeout: 90_000 });

  test.beforeEach(async ({ context, page }) => {
    await installFixedClock(page);
    await signIn(context);
  });

  test('a setting reaches a fresh device', async ({ page }) => {
    await openSettings(page);
    await autoRaiseOff(page).click();
    await hideTemplate(page, 'U1').click();
    await expect(showTemplate(page, 'U1')).toBeVisible();
    await expect
      .poll(() => serverSettings(page))
      .toEqual({ 'progression:autoRaise:v1': true, 'today:disabledTemplates:v1:U1': true });

    await becomeFreshDevice(page);
    await openSettings(page);
    await expect(autoRaiseOn(page)).toBeVisible();
    await expect(showTemplate(page, 'U1')).toBeVisible();
    await expect(hideTemplate(page, 'L1')).toBeVisible();
  });

  test('settings from before the update are kept, uploaded and still editable', async ({ page }) => {
    await openSettings(page);
    await rebuildAsVersion41(page, [
      { key: 'progression:autoRaise:v1', value: true },
      { key: 'today:disabledTemplates:v1', value: ['U1', 'L1'] },
      { key: 'overwhelm:contacts:v1', value: [{ name: 'Sam' }] },
    ]);
    await openSettings(page);
    await expect(autoRaiseOn(page)).toBeVisible();
    await expect(showTemplate(page, 'U1')).toBeVisible();
    // Contacts stay on this device, so only the two settings are uploaded.
    const carried = {
      'progression:autoRaise:v1@phone': true,
      'today:disabledTemplates:v1@phone': ['U1', 'L1'],
    };
    await expect.poll(() => serverSettings(page)).toEqual(carried);

    await showTemplate(page, 'U1').click();
    await expect.poll(() => serverSettings(page)).toEqual({ ...carried, 'today:disabledTemplates:v1:U1': false });

    await becomeFreshDevice(page);
    await openSettings(page);
    await expect(autoRaiseOn(page)).toBeVisible();
    await expect(hideTemplate(page, 'U1')).toBeVisible();
    await expect(showTemplate(page, 'L1')).toBeVisible();
  });
});
