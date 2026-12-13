'use client';

import type { ComponentProps } from 'react';
import { Input } from '@/components/ui/input';
import { fromMoneyInput, MONEY_INPUT } from '@/lib/format';

/** Money field in reais ("150" or "150,50") with an "R$" prefix. Value is the raw text. */
export function MoneyInput({ className, ...props }: Omit<ComponentProps<typeof Input>, 'type'>) {
  return (
    <div className={`relative ${className ?? ''}`}>
      <span className="text-muted-foreground pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm">
        R$
      </span>
      <Input type="text" inputMode="decimal" autoComplete="off" className="pl-9" {...props} />
    </div>
  );
}

/** Parses a MoneyInput value to cents; null when empty or malformed. */
export const parseMoney = (value: string): number | null =>
  MONEY_INPUT.test(value.trim()) ? fromMoneyInput(value) : null;
