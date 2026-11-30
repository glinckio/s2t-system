import type { Metadata } from 'next';
import { LiveHome } from '@/components/live-home';
import { PublicShell } from '@/components/public/public-shell';
import { TvMode } from './tv-mode';

export const metadata: Metadata = { robots: { index: false } };

/** Big screens at the venue: no interaction, larger type, always on. */
export default function TvPage() {
  return (
    <PublicShell tv className="cursor-none select-none">
      <TvMode />
      <LiveHome tv />
    </PublicShell>
  );
}
