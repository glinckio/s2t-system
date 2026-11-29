import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { ScoringLoader } from './scoring-screen';

export default function ScoringPage() {
  return (
    <Suspense fallback={<Skeleton className="m-4 h-96" />}>
      <ScoringLoader />
    </Suspense>
  );
}
