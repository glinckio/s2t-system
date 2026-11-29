import { type ReactNode, Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { AdminShell } from './admin-shell';

/**
 * The panel is authenticated and client-rendered: there is no useful static shell to
 * prefetch, so it opts out of instant-navigation validation (Next 16 Partial Prefetching).
 */
export const instant = false;

/**
 * It reads the URL (usePathname) and the session at runtime, so it streams in behind
 * Suspense after the static shell.
 */
export default function PanelLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 flex-col gap-4 p-6">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}
