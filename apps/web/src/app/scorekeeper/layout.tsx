import { type ReactNode, Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { ScorekeeperShell } from './scorekeeper-shell';

/** Authenticated, client-rendered area: no static shell worth prefetching. */
export const instant = false;

export default function ScorekeeperLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<Skeleton className="m-4 h-64" />}>
      <ScorekeeperShell>{children}</ScorekeeperShell>
    </Suspense>
  );
}
