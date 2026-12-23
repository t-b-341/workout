import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeDb } from './fakeDb';

type Row = Record<string, unknown>;

const world = vi.hoisted(() => ({
  db: null as unknown,
  online: true,
  tick: 0,
  /** Runs once after `workout_queue` rows are read but before they reach the device. */
  beforeAnswer: null as null | (() => Promise<void>),
  duringUpload: null as null | (() => Promise<void>),
  tables: new Map<string, Map<string, Record<string, unknown>>>(),
}));

vi.mock('../src/lib/db', () => ({ getDb: () => world.db }));

/** One server for every device, with the `guard_edit` rule from the user_settings migration. */
vi.mock('../src/lib/supabase/client', () => {
  const table = (name: string) => {
    if (!world.tables.has(name)) world.tables.set(name, new Map());
    return world.tables.get(name)!;
  };
  const failed = { data: null, error: { message: 'Failed to fetch' } };
  const from = (name: string) => ({
    upsert: async (row: Row, opts?: { ignoreDuplicates?: boolean }) => {
      if (!world.online) return failed;
      const old = table(name).get(String(row.id));
      if (old && opts?.ignoreDuplicates) return { error: null };
      if (old && Date.parse(String(row.edited_at)) < Date.parse(String(old.edited_at))) return { error: null };
      const updated_at = new Date(Date.UTC(2026, 0, 1) + ++world.tick).toISOString();
      table(name).set(String(row.id), structuredClone({ ...old, ...row, updated_at }));
      const during = world.duringUpload;
      world.duringUpload = null;
      await during?.();
      return { error: null };
    },
    delete: () => ({
      eq: async (_: string, id: string) => {
        if (!world.online) return failed;
        table(name).delete(id);
        return { error: null };
      },
    }),
    select: () => {
      let after = '';
      const query = {
        gt: (_: string, value: string) => {
          after = value;
          return query;
        },
        order: () => query,
        range: async (first: number, last: number) => {
          if (!world.online) return failed;
          const data = structuredClone([...table(name).values()])
            .filter((row) => String(row.updated_at) > after)
            .slice(first, last + 1);
          if (name === 'workout_queue') {
            const during = world.beforeAnswer;
            world.beforeAnswer = null;
            await during?.();
          }
          return { data, error: null };
        },
      };
      return query;
    },
  });
  const session = { user: { id: 'user-1' } };
  return {
    createClient: () => ({
      from,
      auth: { onAuthStateChange: () => {}, getSession: async () => ({ data: { session } }) },
    }),
  };
});

import { loadFavoriteLiftIds as loadFavorites, toggleFavoriteLift } from '@/lib/favoriteLifts';
import { loadProgramTargetsStored, saveProgramTargetsStored } from '@/lib/programExportTargets';
import { loadRecoveryPrefs, patchRecoveryPrefs } from '@/lib/recoveryPrefs';
import { nextEditedAt } from '@/lib/settings';
import { carriedSettingsFromMeta, deviceKindFrom, type DeviceKind } from '@/lib/settingsCarry';
import { enqueueDirty, flushDirty, localDelete, localUpsert, pullAll } from '@/lib/sync';
import { getAutoRaise, getHidePrescribed, setAutoRaise, setHidePrescribed } from '@/lib/todayPrefs';
import { loadWellnessTargets, saveWellnessTargets } from '@/lib/wellnessTargets';
import { buildWorkdayLogsExport, saveWorkday } from '@/lib/workday';

const HOUR = 3_600_000;
let clock = Date.UTC(2026, 11, 23, 8);

function on(device: FakeDb) {
  world.db = device;
}

/** A device upgraded from Dexie v41 with these settings in `meta`. */
async function upgraded(kind: DeviceKind, meta: Record<string, unknown>): Promise<FakeDb> {
  const device = createFakeDb();
  on(device);
  const rows = Object.entries(meta).map(([key, value]) => ({ key, value }));
  for (const row of carriedSettingsFromMeta(rows, kind, new Date(clock).toISOString())) {
    await device.user_settings.put(row);
    await enqueueDirty('user_settings', row.id);
  }
  return device;
}

/** What AppShell does on start. */
async function boot(device: FakeDb) {
  on(device);
  await flushDirty();
  await pullAll({ full: true });
  await flushDirty();
}

/** What AppShell does when the connection returns or the app is reopened. */
async function resume(device: FakeDb) {
  on(device);
  await pullAll();
  await flushDirty();
}

/** `putSetting` uploads in the background; let that settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

async function edit(device: FakeDb, change: () => Promise<unknown>, { offline = false } = {}) {
  on(device);
  clock += HOUR;
  vi.setSystemTime(clock);
  world.online = !offline;
  await change();
  await settle();
  world.online = true;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(clock);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  world.tables.clear();
  world.online = true;
  world.duringUpload = null;
  world.beforeAnswer = null;
});

describe('first sync', () => {
  const favorites = (...ids: string[]) => ({ 'favorite-lifts:v1': { ids } });

  for (const order of ['pc first', 'phone first']) {
    it(`gives both devices the phone's settings, ${order}`, async () => {
      const phone = await upgraded('phone', {
        'progression:autoRaise:v1': false,
        ...favorites('bp', 'sq'),
        'workout:workday:v1:2026-12-20': { shift: 'am', updatedAt: '2026-12-20T09:00:00.000Z' },
      });
      const pc = await upgraded('pc', {
        'progression:autoRaise:v1': true,
        'today:hidePrescribed:v1': true,
        ...favorites('dl'),
        'workout:workday:v1:2026-12-20': { shift: 'pm', updatedAt: '2026-12-20T09:00:00.000Z' },
        'workout:workday:v1:2026-12-21': { shift: 'off', updatedAt: '2026-12-21T09:00:00.000Z' },
      });
      for (const device of order === 'pc first' ? [pc, phone, pc] : [phone, pc, phone]) await boot(device);

      for (const device of [phone, pc]) {
        on(device);
        expect(await getAutoRaise()).toBe(false);
        expect(await loadFavorites()).toEqual(['bp', 'sq']);
        // Only the PC had this one, so it fills the gap.
        expect(await getHidePrescribed()).toBe(true);
        const days = buildWorkdayLogsExport((await device.user_settings.toArray()) as never);
        expect(days.map(({ date, shift }) => [date, shift])).toEqual([['2026-12-20', 'am'], ['2026-12-21', 'off']]);
      }
    });
  }

  it('keeps an edit made on the PC before the phone first synced', async () => {
    const phone = await upgraded('phone', { 'progression:autoRaise:v1': false, ...favorites('bp', 'sq') });
    const pc = await upgraded('pc', { 'progression:autoRaise:v1': false });
    await boot(pc);
    await edit(pc, () => setAutoRaise(true));
    await edit(pc, () => toggleFavoriteLift('dl'));
    await boot(phone);
    expect(await getAutoRaise()).toBe(true);
    expect(await loadFavorites()).toEqual(['bp', 'sq', 'dl']);
  });

  it('keeps the first of two PCs, and a new device receives everything', async () => {
    await boot(await upgraded('pc', favorites('bp')));
    const second = await upgraded('pc', favorites('dl'));
    await boot(second);
    expect(await loadFavorites()).toEqual(['bp']);
    const fresh = createFakeDb();
    await boot(fresh);
    expect(await loadFavorites()).toEqual(['bp']);
  });

  it('keeps old settings through a first start with no connection', async () => {
    const phone = await upgraded('phone', favorites('bp'));
    world.online = false;
    await boot(phone);
    expect(await loadFavorites()).toEqual(['bp']);
    world.online = true;
    await resume(phone);
    const pc = createFakeDb();
    await boot(pc);
    expect(await loadFavorites()).toEqual(['bp']);
  });

  it('carries only synced settings', () => {
    const rows = ['mesocycle:config', 'overwhelm:contacts:v1', 'sync:watermark:lifts', 'mesocycle:lastBoundaryPrompt:v1']
      .map((key) => ({ key, value: {} }));
    expect(carriedSettingsFromMeta(rows, 'phone', '').map((r) => r.id)).toEqual(['mesocycle:config@phone']);
  });
});

describe('later changes', () => {
  let phone: FakeDb;
  let pc: FakeDb;
  beforeEach(async () => {
    phone = createFakeDb();
    pc = createFakeDb();
    await boot(phone);
    await boot(pc);
  });

  it('keeps an offline edit when the connection returns, and passes it on', async () => {
    await edit(pc, () => setHidePrescribed(false));
    await resume(phone);
    await edit(phone, () => setHidePrescribed(true), { offline: true });
    await resume(phone);
    expect(await getHidePrescribed()).toBe(true);
    await resume(pc);
    expect(await getHidePrescribed()).toBe(true);
    expect(await phone.dirty.toArray()).toEqual([]);
  });

  for (const restart of [true, false]) {
    it(`lets a newer edit beat an older offline one, ${restart ? 'after a restart' : 'on resume'}`, async () => {
      await edit(phone, () => setHidePrescribed(true), { offline: true });
      await edit(pc, () => setHidePrescribed(false));
      await (restart ? boot : resume)(phone);
      expect(await getHidePrescribed()).toBe(false);
      await resume(pc);
      expect(await getHidePrescribed()).toBe(false);
      expect(await phone.dirty.toArray()).toEqual([]);
    });
  }

  it('merges different items and fields changed on two devices', async () => {
    const targets = await loadWellnessTargets();
    await edit(phone, async () => {
      await toggleFavoriteLift('bp');
      await patchRecoveryPrefs({ bottleRefillOz: 24 });
      await saveWellnessTargets({ ...targets, cardioWeeklyMin: 200 });
      await saveWorkday('2026-12-22', 'am');
    }, { offline: true });
    await edit(pc, async () => {
      await toggleFavoriteLift('dl');
      await patchRecoveryPrefs({ hydrationTargetMl: 3000 });
      await saveWellnessTargets({ ...targets, mindfulnessDailyMin: 15 });
      await saveWorkday('2026-12-23', 'pm');
    });
    await resume(phone);
    await resume(pc);
    for (const device of [phone, pc]) {
      on(device);
      expect(await loadFavorites()).toEqual(['bp', 'dl']);
      expect(await loadRecoveryPrefs()).toMatchObject({ bottleRefillOz: 24, hydrationTargetMl: 3000 });
      expect(await loadWellnessTargets()).toMatchObject({ cardioWeeklyMin: 200, mindfulnessDailyMin: 15 });
      expect(buildWorkdayLogsExport((await device.user_settings.toArray()) as never)).toHaveLength(2);
    }
  });

  it('passes on switching off, clearing a day and removing a target', async () => {
    const before = await loadProgramTargetsStored();
    await edit(phone, async () => {
      await toggleFavoriteLift('bp');
      await saveWorkday('2026-12-22', 'am');
    });
    await resume(pc);
    await edit(phone, async () => {
      await toggleFavoriteLift('bp');
      await saveWorkday('2026-12-22', null);
      await saveProgramTargetsStored(before, [{ ...before[0], label: 'Renamed' }, ...before.slice(2)]);
    });
    await resume(pc);
    expect(await loadFavorites()).toEqual([]);
    expect(buildWorkdayLogsExport((await pc.user_settings.toArray()) as never)).toEqual([]);
    const after = await loadProgramTargetsStored();
    expect(after[0].label).toBe('Renamed');
    expect(after.map((t) => t.id)).toEqual(before.filter((_, i) => i !== 1).map((t) => t.id));
  });

  it('uploads a second change made while the first is uploading', async () => {
    await edit(phone, () => setHidePrescribed(true), { offline: true });
    world.duringUpload = async () => {
      vi.setSystemTime(clock + 1000);
      await setHidePrescribed(false);
    };
    await flushDirty();
    await settle();
    await flushDirty();
    await resume(pc);
    expect(await getHidePrescribed()).toBe(false);
  });

  it('dates an edit after the value it replaces, even on a slow clock', () => {
    expect(nextEditedAt('2026-12-23T10:00:00.000+00:00', Date.UTC(2026, 11, 23, 9))).toBe('2026-12-23T10:00:00.001Z');
    expect(nextEditedAt(undefined, 0)).toBe('1970-01-01T00:00:00.000Z');
  });
});

describe('full pull of other tables', () => {
  const stored = async (device: FakeDb) => (await device.workout_queue.toArray()).map((row) => row.id).sort();

  it('leaves alone what was added, edited or deleted while the server was answering', async () => {
    const device = createFakeDb();
    on(device);
    for (const id of ['edited', 'deleted']) await localUpsert('workout_queue', { id, label: 'old' } as never);
    await flushDirty();
    await device.workout_queue.put({ id: 'deleted-elsewhere' });
    await localUpsert('workout_queue', { id: 'waiting' });
    world.beforeAnswer = async () => {
      await localUpsert('workout_queue', { id: 'added' });
      await localUpsert('workout_queue', { id: 'edited', label: 'new' } as never);
      await localDelete('workout_queue', 'deleted');
      await flushDirty();
    };
    await pullAll({ full: true });
    expect(await stored(device)).toEqual(['added', 'edited', 'waiting']);
    expect(await device.workout_queue.get('edited')).toMatchObject({ label: 'new' });
    expect(await device.dirty.toArray()).toEqual([]);

    await pullAll({ full: true });
    expect(await stored(device)).toEqual(['added', 'edited', 'waiting']);
  });
});

describe('deviceKindFrom', () => {
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148';
  const android = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/131.0 Mobile Safari/537.36';
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15';
  const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36';
  it.each([
    [iphone, 5, 390, 'phone'],
    [android, 5, 412, 'phone'],
    ['desktop site on an iPhone: ' + mac, 5, 390, 'phone'],
    ['iPad: ' + mac, 5, 820, 'pc'],
    ['touch laptop: ' + windows, 10, 864, 'pc'],
    [windows, 0, 1080, 'pc'],
  ])('%s, %d touch points, %dpx → %s', (userAgent, maxTouchPoints, screenShortSide, kind) => {
    expect(deviceKindFrom({ userAgent, maxTouchPoints, screenShortSide })).toBe(kind);
  });
});
