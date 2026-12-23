import { describe, expect, it } from 'vitest';
import { buildQuickPrescriptions, parseSetScheme } from '@/lib/quickSession';

describe('parseSetScheme', () => {
  it('reads weight x sets x reps', () => {
    expect(parseSetScheme('315x8x2')).toEqual({ weight: 315, sets: 8, reps: 2 });
  });

  it.each(['315X8X2', ' 315 x 8 x 2 ', '315×8×2', '315*8*2'])('accepts %s', (text) => {
    expect(parseSetScheme(text)).toEqual({ weight: 315, sets: 8, reps: 2 });
  });

  it('accepts decimal and zero weight', () => {
    expect(parseSetScheme('47.5x3x5')).toEqual({ weight: 47.5, sets: 3, reps: 5 });
    expect(parseSetScheme('0x5x3')).toEqual({ weight: 0, sets: 5, reps: 3 });
  });

  it.each(['', '315', '315x8', '315x8x', '315x0x2', '315x8x0', '315x21x2', '-5x3x3', '315x2.5x2', 'abc'])(
    'rejects "%s"',
    (text) => {
      expect(parseSetScheme(text)).toBeNull();
    },
  );
});

describe('buildQuickPrescriptions', () => {
  it('gives a duplicated lift its own id, so its sets are tracked separately', () => {
    const ids = buildQuickPrescriptions(['dl', 'bp', 'dl', 'dl'], [], [], new Map(), 'coffee').map((p) => p.id);
    expect(ids).toEqual(['quick-dl', 'quick-bp', 'quick-dl-2', 'quick-dl-3']);
  });

  it('starts timed exercises at a usable duration, not 1-2 seconds or minutes', () => {
    const [plank, liss, row] = buildQuickPrescriptions(['planks', 'liss', 'ubr'], [], [], new Map(), 'coffee');
    expect(plank).toMatchObject({ repMin: 30, repMax: 30, notes: 'Quick session' });
    expect(liss).toMatchObject({ repMin: 20, repMax: 20, notes: 'Quick session' });
    expect(row).toMatchObject({ repMin: 1, repMax: 2 });
  });
});
