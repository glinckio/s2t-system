import { LiveHome } from '@/components/live-home';
import { PrizeDrawOverlay } from '@/components/public/prize-draw-show';
import { PublicShell } from '@/components/public/public-shell';

export default function HomePage() {
  return (
    <PublicShell bar={false}>
      <LiveHome />
      {/* Prize draws started in the admin play here and on the TV. */}
      <PrizeDrawOverlay />
    </PublicShell>
  );
}
