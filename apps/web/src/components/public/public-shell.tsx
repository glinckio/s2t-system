import { cn } from 'cn';
import type { ReactNode } from 'react';

/** Dark sports look for every public screen (phones, desktop, TVs). */
export function PublicShell({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn('dark bg-background text-foreground flex min-h-svh flex-1 flex-col', className)}
    >
      {children}
    </div>
  );
}
