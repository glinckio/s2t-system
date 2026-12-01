import type { PublicTeam } from '@s2t/shared';
import { cn } from 'cn';
import type { CSSProperties } from 'react';

import { Avatar } from './team-display';

/** Deterministic pseudo-random in [0, 1): same values on every render, no impure render. */
export const rand = (i: number, n: number) => {
  const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Inline animation for one element (each piece of an announcement has its own beat).
 * `data-anim` lets prefers-reduced-motion turn it off.
 */
export function anim(
  name: string,
  seconds: number,
  delay = 0,
  easing = 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  extra = 'both',
): { style: CSSProperties; 'data-anim': true } {
  return {
    style: { animation: `${name} ${seconds}s ${delay}s ${easing} ${extra}` },
    'data-anim': true,
  };
}

/** Duo: first names ("Ana / Bia"); quartet: team name. */
export function teamTitle(team: PublicTeam | undefined, isDuo: boolean): string {
  if (!team) return '';
  return isDuo ? team.players.map((p) => p.player.name.split(' ')[0]).join(' / ') : team.name;
}

/** Big photos of a team: both players overlapping (duo) or the crest (quartet). */
export function TeamPhotos({
  team,
  isDuo,
  className,
  overlap = '-space-x-[4vh]',
}: {
  team: PublicTeam;
  isDuo: boolean;
  /** Size, text size and ring of each photo. */
  className: string;
  overlap?: string;
}) {
  if (!isDuo) {
    return <Avatar name={team.name} url={team.crestUrl} crest className={className} />;
  }
  return (
    <span className={cn('relative flex', overlap)}>
      {team.players.slice(0, 2).map(({ player }) => (
        <Avatar key={player.id} name={player.name} url={player.photoUrl} className={className} />
      ))}
    </span>
  );
}

/** "+2": how many announcements are still waiting. */
export function QueueBadge({ waiting }: { waiting: number }) {
  if (waiting <= 0) return null;
  return (
    <span className="poster-cond bg-ink/80 absolute top-[3vh] right-[3vw] z-10 px-[2vh] py-[0.8vh] text-[clamp(1rem,2.6vh,1.8rem)] text-white">
      +{waiting}
    </span>
  );
}

/** Thin bar along the bottom showing how long the announcement stays. */
export function TimerBar({ ms, className }: { ms: number; className?: string }) {
  return (
    <div className="absolute inset-x-0 bottom-0 z-10 h-[0.8vh] bg-white/15">
      <div
        className={cn('h-full origin-left', className)}
        style={{ animation: `carousel-progress ${ms}ms linear both` }}
      />
    </div>
  );
}

/** Confetti rain over the whole screen. */
export function Confetti({
  colors,
  count = 64,
  delay = 0.5,
}: {
  colors: string[];
  count?: number;
  /** Seconds before the first pieces fall. */
  delay?: number;
}) {
  return (
    <div aria-hidden data-confetti className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: count }, (_, i) => {
        const width = 0.8 + rand(i, 4) * 1.1;
        const round = rand(i, 5) > 0.6;
        return (
          <span
            key={i}
            className="absolute top-0"
            style={
              {
                left: `${rand(i, 1) * 100}%`,
                width: `${width}vh`,
                height: `${round ? width : width * 2.2}vh`,
                background: colors[i % colors.length],
                borderRadius: round ? '50%' : '1px',
                '--drift': `${(rand(i, 6) - 0.5) * 24}vw`,
                '--spin': `${360 + rand(i, 7) * 720}deg`,
                animation: `winner-confetti ${3 + rand(i, 3) * 2.5}s ${delay + rand(i, 2) * 2.4}s cubic-bezier(0.3, 0.2, 0.6, 1) infinite both`,
              } as CSSProperties
            }
          />
        );
      })}
    </div>
  );
}
