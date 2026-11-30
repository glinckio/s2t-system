import { LiveHome } from '@/components/live-home';
import { PublicShell } from '@/components/public/public-shell';

export default function HomePage() {
  return (
    <PublicShell bar={false}>
      <LiveHome />
    </PublicShell>
  );
}
