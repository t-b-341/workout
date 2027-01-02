import { describe, expect, it } from 'vitest';
import { HISTORY_TABS, historyTabFrom, visibleHistoryTabs } from '../src/lib/historyTabs';

const ids = HISTORY_TABS.map((t) => t.id);

describe('history tabs', () => {
  it('shows everything until something is hidden, keeping the order', () => {
    expect(visibleHistoryTabs([]).map((t) => t.id)).toEqual(ids);
    expect(visibleHistoryTabs(['trends']).map((t) => t.id)).toEqual(ids.filter((id) => id !== 'trends'));
  });

  it('ignores ids it does not know', () => {
    expect(visibleHistoryTabs(['gone'])).toHaveLength(ids.length);
  });

  it('keeps Sessions when every tab is hidden', () => {
    expect(visibleHistoryTabs(ids).map((t) => t.id)).toEqual(['sessions']);
  });

  it('opens the requested tab, or the first one shown', () => {
    const visible = visibleHistoryTabs(['sessions', 'prs']);
    expect(historyTabFrom('weeks', visible)).toBe('weeks');
    for (const raw of [null, 'nope', 'prs', 'sessions']) expect(historyTabFrom(raw, visible)).toBe('trends');
  });
});
