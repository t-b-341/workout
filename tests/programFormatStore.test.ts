import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SettingGroup } from '@/lib/settings';

const store = vi.hoisted(() => ({
  items: new Map<string, unknown>(),
  sessions: new Map<string, unknown>(),
  local: new Map<string, string>(),
}));

vi.mock('../src/lib/settings', () => ({
  loadSettingGroup: async (key: string): Promise<SettingGroup> => {
    expect(key).toBe('program:format:v1');
    return { base: undefined, items: [...store.items].map(([item, value]) => ({ item, value })) };
  },
  putSettingItems: async (key: string, values: Record<string, unknown>) => {
    expect(key).toBe('program:format:v1');
    await Promise.resolve();
    for (const [item, value] of Object.entries(values)) store.items.set(item, value);
  },
}));
vi.mock('../src/lib/db', () => ({
  getDb: () => ({ session_logs: { get: async (id: string) => store.sessions.get(id) } }),
}));

import { DEFAULT_PROGRAM_FORMAT, type ProgramFormat } from '@/lib/programFormat';
import { changesFromGroup, updateProgramFormat } from '@/lib/programFormatStore';
import { readTodayPlanPreference, writeTodayPlanPreference } from '@/lib/todayPlanPreference';

const TODAY = '2026-11-09';
const saved = () => store.items.get(TODAY) as ProgramFormat;

beforeEach(() => {
  store.items.clear();
  store.sessions.clear();
  store.local.clear();
  vi.useFakeTimers({ now: new Date(`${TODAY}T12:00:00`) });
  const localStorage = {
    getItem: (k: string) => store.local.get(k) ?? null,
    setItem: (k: string, v: string) => void store.local.set(k, v),
    removeItem: (k: string) => void store.local.delete(k),
  };
  vi.stubGlobal('window', { localStorage });
});

describe('changesFromGroup', () => {
  it('sorts by the date each format starts, whatever the edit order, and ignores other items', () => {
    const items = [
      { item: '2026-11-09', value: { format: 'cardioWeek' } },
      { item: 'junk', value: { format: 'rotation' } },
      { item: '2026-11-02', value: { format: 'rotation' } },
    ];
    expect(changesFromGroup({ base: undefined, items }).map((c) => [c.from, c.value.format])).toEqual([
      ['2026-11-02', 'rotation'],
      ['2026-11-09', 'cardioWeek'],
    ]);
  });
});

describe('updateProgramFormat', () => {
  it('saves the whole format under today, starting from the one in force', async () => {
    store.items.set('2026-11-02', { ...DEFAULT_PROGRAM_FORMAT, format: 'rotation', rotation: ['L1', 'U1'] });
    await updateProgramFormat((f) => ({ ...f, format: 'cardioWeek' }));
    expect(saved()).toEqual({ ...DEFAULT_PROGRAM_FORMAT, format: 'cardioWeek', rotation: ['L1', 'U1'] });
    expect(store.items.get('2026-11-02')).toMatchObject({ format: 'rotation' });
  });

  it('applies both of two quick changes', async () => {
    await Promise.all([
      updateProgramFormat((f) => ({ ...f, format: 'rotation' })),
      updateProgramFormat((f) => ({ ...f, rotation: f.rotation.slice(1) })),
    ]);
    expect(saved().format).toBe('rotation');
    expect(saved().rotation).toEqual(DEFAULT_PROGRAM_FORMAT.rotation.slice(1));
  });

  it("drops today's saved pick, so the new format decides", async () => {
    writeTodayPlanPreference({ date: TODAY, templateId: 'U3' });
    await updateProgramFormat((f) => ({ ...f, format: 'rotation' }));
    expect(readTodayPlanPreference()).toBeNull();
  });

  it('keeps the pick once that workout has started', async () => {
    writeTodayPlanPreference({ date: TODAY, templateId: 'U3' });
    store.sessions.set(`${TODAY}-U3`, { startedAt: `${TODAY}T15:00:00.000Z` });
    await updateProgramFormat((f) => ({ ...f, format: 'rotation' }));
    expect(readTodayPlanPreference()?.templateId).toBe('U3');
  });
});
