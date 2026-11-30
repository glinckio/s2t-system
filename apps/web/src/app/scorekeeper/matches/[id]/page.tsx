import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { ScoringLoader } from './scoring-screen';

/** Authenticated, client-rendered screen: no static shell to validate for instant navigation. */
export const instant = false;

export default function ScoringPage() {
  return (
    <Suspense fallback={<Skeleton className="m-4 h-96" />}>
      <ScoringLoader />
    </Suspense>
  );
}
