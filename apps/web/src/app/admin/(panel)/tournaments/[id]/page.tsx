import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { TournamentDetail } from './tournament-detail';

/** Authenticated, client-rendered screen: no static shell to validate for instant navigation. */
export const instant = false;

export default function TournamentPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <TournamentDetail />
    </Suspense>
  );
}
