import { describe, expect, it } from 'vitest';
import { groupLiftsByFamily, movementFamily } from '@/lib/movementFamilies';
import { LIFTS } from '@/lib/seed';
import type { Lift } from '@/lib/types';

const familyOf = (id: string) => movementFamily(LIFTS.find((l) => l.id === id)!);
const custom = (extra: Partial<Lift>): Lift => ({
  id: 'mystery', name: 'Mystery', equipment: 'barbell', loadUnit: 'lb', repUnit: 'reps', increment: 5, ...extra,
});

describe('groupLiftsByFamily', () => {
  it('lists every catalog exercise exactly once', () => {
    const ids = groupLiftsByFamily(LIFTS).flatMap((g) => g.lifts.map((l) => l.id));
    expect([...ids].sort()).toEqual(LIFTS.map((l) => l.id).sort());
  });

  it('gives every catalog exercise a real family', () => {
    expect(LIFTS.filter((l) => movementFamily(l) === 'Other').map((l) => l.id)).toEqual([]);
  });

  it('keeps an exercise with no pattern, last, under Other', () => {
    const groups = groupLiftsByFamily([custom({}), ...LIFTS]);
    expect(groups.at(-1)).toEqual({ family: 'Other', lifts: [custom({})] });
  });

  it('puts the current family first without dropping the rest', () => {
    const groups = groupLiftsByFamily(LIFTS, 'Hinge');
    expect(groups[0].family).toBe('Hinge');
    expect(groups.flatMap((g) => g.lifts)).toHaveLength(LIFTS.length);
    expect(new Set(groups.map((g) => g.family)).size).toBe(groups.length);
  });

  it('uses catalog order, whatever order the database returns', () => {
    const squats = groupLiftsByFamily([...LIFTS].reverse()).find((g) => g.family === 'Squat')!;
    expect(squats.lifts.map((l) => l.id)).toEqual([
      'back_squat', 'back_squat_paused', 'front_squat', 'breathing_back_squat', 'zercher_squat', 'bss',
    ]);
  });
});

describe('movementFamily', () => {
  it.each([
    ['ubr', 'Rows & upper back'],
    ['bbr', 'Rows & upper back'],
    ['p1_bw', 'Pull-ups'],
    ['supinated_barbell_curls', 'Arms'],
    ['barbell_wrist_curl', 'Arms'],
    ['ddl', 'Hinge'],
    ['snatch_pull', 'Snatch'],
    ['cj', 'Clean'],
    ['btn_jerk', 'Jerk'],
    ['bonk_carry', 'Core & carry'],
    ['liss', 'Cardio'],
  ])('%s is in %s', (id, family) => {
    expect(familyOf(id)).toBe(family);
  });

  it('groups an exercise outside the catalog by its pattern', () => {
    expect(movementFamily(custom({ pattern: 'hinge' }))).toBe('Hinge');
  });
});
