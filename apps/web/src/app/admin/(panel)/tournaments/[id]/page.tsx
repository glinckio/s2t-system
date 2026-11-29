import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { TournamentDetail } from './tournament-detail';

export default function TournamentPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <TournamentDetail />
    </Suspense>
  );
}
