'use client';

import { useState } from 'react';
import { useCaffeineLogsForDate } from '@/lib/hooks';
import { flushDirty, localUpsert } from '@/lib/sync';
import type { CaffeineLog } from '@/lib/types';
import { CollapsibleCard } from './CollapsibleCard';

function caffeineRowSummary(logs: CaffeineLog[] | undefined): string {
  const total = (logs ?? []).reduce((sum, row) => sum + row.amountMg, 0);
  if (total <= 0) return 'Not logged';
  return `${total} mg`;
}

/** Caffeine for the day, a tracker row on Today. */
export function CaffeineRow({ date }: { date: string }) {
  const logs = useCaffeineLogsForDate(date);
  return (
    <CollapsibleCard sectionId="caffeine" title="Caffeine" summary={caffeineRowSummary(logs)}>
      <CaffeineCard date={date} />
    </CollapsibleCard>
  );
}

function CaffeineCard({ date }: { date: string }) {
  const logs = useCaffeineLogsForDate(date);
  const [busy, setBusy] = useState(false);

  const totalMg = (logs ?? []).reduce(
    (sum, l) => sum + l.amountMg, 0,
  );

  async function logPiece(pieces: number) {
    setBusy(true);
    try {
      await localUpsert('caffeine_logs', {
        id: `caff-${date}-${Date.now()}`,
        date,
        loggedAt: new Date().toISOString(),
        amountMg: 125 * pieces,
        pieces,
        updatedAt: new Date().toISOString(),
      });
      await flushDirty().catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-zinc-800
      bg-zinc-900 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs uppercase tracking-wide
            text-zinc-500">Caffeine</div>
          <div className="text-sm font-medium text-zinc-200">
            {totalMg > 0
              ? `${totalMg}mg today`
              : 'None logged'}
          </div>
        </div>
        {totalMg >= 400 && (
          <span className="text-[10px] text-amber-400
            border border-amber-800/40 rounded-full px-2 py-0.5">
            ≥400mg
          </span>
        )}
      </div>

      <div className="flex gap-2">
        {[1, 2, 3].map(n => (
          <button
            key={n}
            type="button"
            disabled={busy}
            onClick={() => void logPiece(n)}
            className="flex-1 min-h-11 px-1 py-1.5 rounded-xl bg-zinc-800
              border border-zinc-700 text-xs text-zinc-300
              hover:bg-zinc-700 transition-colors
              disabled:opacity-50"
          >
            +{n} ({n * 125}mg)
          </button>
        ))}
      </div>

      {(logs ?? []).length > 0 && (
        <div className="space-y-1">
          {logs!.map(l => (
            <div key={l.id}
              className="flex items-center justify-between
              text-xs text-zinc-500">
              <span>
                {new Date(l.loggedAt).toLocaleTimeString(
                  [], { hour: '2-digit', minute: '2-digit' },
                )} — {l.pieces} piece{l.pieces > 1 ? 's' : ''}
              </span>
              <span className="font-mono">{l.amountMg}mg</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
