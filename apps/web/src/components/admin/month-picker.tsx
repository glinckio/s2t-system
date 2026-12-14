'use client';

import { monthKeyOf, shiftMonth } from '@s2t/domain';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { formatMonth } from '@/lib/format';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.training;

/** Month being looked at ("YYYY-MM"), starting at the current month in Brazil time. */
export function useMonth() {
  return useState(() => monthKeyOf(new Date()));
}

/** "‹ Dezembro de 2026 ›" with a shortcut back to the current month. */
export function MonthPicker({
  month,
  onChange,
}: {
  month: string;
  onChange: (month: string) => void;
}) {
  const current = monthKeyOf(new Date());
  return (
    <div className="surface flex items-center gap-1 rounded-xl p-1">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t.previousMonth}
        title={t.previousMonth}
        onClick={() => onChange(shiftMonth(month, -1))}
      >
        <ChevronLeftIcon />
      </Button>
      <span className="min-w-40 text-center text-sm font-semibold" aria-live="polite">
        {formatMonth(month)}
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t.nextMonth}
        title={t.nextMonth}
        onClick={() => onChange(shiftMonth(month, 1))}
      >
        <ChevronRightIcon />
      </Button>
      {month !== current && (
        <Button variant="ghost" size="sm" onClick={() => onChange(current)}>
          {t.currentMonth}
        </Button>
      )}
    </div>
  );
}
