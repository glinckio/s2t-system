import type { Metadata } from 'next';
import { LiveHome } from '@/components/live-home';
import { PrizeDrawOverlay } from '@/components/public/prize-draw-show';
import { PublicShell } from '@/components/public/public-shell';
import { TvMode } from './tv-mode';

export const metadata: Metadata = { robots: { index: false } };

/**
 * Big screens at the venue: exactly the home page, but nobody uses a mouse there — no
 * cursor, no hover, no clicks, no theme or "TV mode" buttons. Always on, and always
 * light: `force-light` overrides the stored/system theme (see globals.css).
 */
export default function TvPage() {
  return (
    <PublicShell
      bar={false}
      className="force-light pointer-events-none h-svh cursor-none overflow-hidden select-none [&_*]:cursor-none"
    >
      <TvMode />
      <LiveHome tv />
      <PrizeDrawOverlay />
    </PublicShell>
  );
}
