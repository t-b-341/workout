'use client';

import { saveKidsDay, useKidsDayForDate } from '@/lib/kidsDay';
import { PillButton } from './WorkdayCard';

/** Kids day today? One answer per day; tap it again to clear. */
export function KidsDayCard({ date }: { date: string }) {
  const selected = useKidsDayForDate(date)?.kidsDay ?? null;
  const toggle = (next: boolean) => {
    void saveKidsDay(date, selected === next ? null : next);
  };

  return (
    <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 space-y-3">
      <div className="text-sm font-medium">Kids day today?</div>
      <div className="flex flex-wrap gap-2">
        <PillButton label="Yes" sub="" active={selected === true} onClick={() => toggle(true)} />
        <PillButton label="No" sub="" active={selected === false} onClick={() => toggle(false)} />
      </div>
    </div>
  );
}
