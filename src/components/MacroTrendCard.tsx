'use client';

import { useState } from 'react';
import { useMacroTrendAdvice } from '@/lib/hooks';
import { CollapsibleCard } from './CollapsibleCard';
import { MacroTrendCallout } from './MacroTrendCallout';

const MACRO_TREND_DISMISS_PREFIX = 'workout:macroTrendDismiss:';

function readDismissed(date: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return sessionStorage.getItem(`${MACRO_TREND_DISMISS_PREFIX}${date}`) === '1';
  } catch {
    return false;
  }
}

/** Fueling hint from the 7 days before `date`. Text only; can be dismissed for the day. */
export function MacroTrendCard({ date }: { date: string }) {
  const advice = useMacroTrendAdvice(date);
  const [dismissedDate, setDismissedDate] = useState<string | null>(null);
  // Advice loads on the client only, so waiting for it keeps the first render the same as the server's.
  const dismissed = advice !== undefined && (dismissedDate === date || readDismissed(date));

  const dismiss = () => {
    try {
      sessionStorage.setItem(`${MACRO_TREND_DISMISS_PREFIX}${date}`, '1');
    } catch {
      /* ignore */
    }
    setDismissedDate(date);
  };

  const summary =
    advice === undefined ? '…' : dismissed ? 'Dismissed' : (advice.lines[0] ?? 'No hint');

  return (
    <CollapsibleCard sectionId="checkin-macro" title="Macro trend hint" summary={summary}>
      {advice !== undefined && (dismissed || advice.lines.length === 0) ? (
        <p className="px-1 text-sm text-zinc-500">No fueling hint right now.</p>
      ) : (
        <MacroTrendCallout advice={advice} onDismiss={dismiss} />
      )}
    </CollapsibleCard>
  );
}
