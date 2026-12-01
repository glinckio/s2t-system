'use client';

import type { PublicTeam } from '@s2t/shared';
import { cn } from 'cn';
import { Crown } from 'lucide-react';
import type { CSSProperties } from 'react';

import type { PodiumAnnouncement as PodiumItem } from '@/lib/public/finished-matches';
import { messages } from '@/messages/pt-BR';
import {
  anim,
  Confetti,
  QueueBadge,
  rand,
  TeamPhotos,
  TimerBar,
  teamTitle,
} from './announcement-parts';

const t = messages.public;

/** How long a podium stays on screen (the reveal alone takes ~6 s). */
export const PODIUM_SHOW_MS = 16_000;

const GOLD = '#f5b82e';
const SILVER = '#d7dde6';
const BRONZE = '#d9894f';

/** Reveal beats, in seconds: 3rd place, then runner-up, then the champion. */
const BEAT = { third: 1.2, second: 2.7, champion: 4.5 };

type Place = 1 | 2 | 3;

const PLACE: Record<
  Place,
  { color: string; label: string; block: string; width: string; photo: string; at: number }
> = {
  1: {
    color: GOLD,
    label: t.champion,
    block: 'h-[25vh]',
    width: 'w-[30vw]',
    photo: 'size-[17vh] text-[5vh] ring-[0.7vh]',
    at: BEAT.champion,
  },
  2: {
    color: SILVER,
    label: t.runnerUp,
    block: 'h-[19vh]',
    width: 'w-[24vw]',
    photo: 'size-[12vh] text-[3.6vh] ring-[0.5vh]',
    at: BEAT.second,
  },
  3: {
    color: BRONZE,
    label: t.third,
    block: 'h-[14vh]',
    width: 'w-[24vw]',
    photo: 'size-[10vh] text-[3vh] ring-[0.5vh]',
    at: BEAT.third,
  },
};

/**
 * The grand finale of a division: a podium that rises place by place (3rd, 2nd, then
 * a white flash and the champion with crown, fireworks and gold rain).
 */
export function PodiumAnnouncement({
  item,
  leaving,
  waiting,
  interactive,
  onSkip,
}: {
  item: PodiumItem;
  leaving: boolean;
  waiting: number;
  interactive: boolean;
  onSkip: () => void;
}) {
  const { division, podium } = item;
  const isDuo = division.modality === 'DUO';
  const team = (id: string | null) => division.teams.find((x) => x.id === id);
  const champion = team(podium.champion);
  const runnerUp = team(podium.runnerUp);
  const thirds = podium.third.map(team).filter((x): x is PublicTeam => !!x);
  const divisionLabel = `${messages.modality[division.modality]} ${messages.category[division.category]}`;

  return (
    <div
      role="alert"
      aria-label={`${t.podium} ${divisionLabel} — ${t.champion}: ${teamTitle(champion, isDuo)}`}
      onClick={interactive ? onSkip : undefined}
      className={cn(
        'fixed inset-0 z-[100] overflow-hidden bg-[#0b1020] text-white select-none',
        interactive ? 'cursor-pointer' : 'pointer-events-none cursor-none',
        leaving ? 'animate-winner-out' : 'animate-winner-in',
      )}
    >
      {/* Stage lights: purple wash, gold glow on the podium, two swinging beams */}
      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 70% 55% at 50% 100%, ${GOLD}33, transparent 70%), radial-gradient(ellipse 90% 70% at 50% 0%, #6d2ec0aa, transparent 70%)`,
        }}
      />
      <Beam side="left" color="#c4a1f5" />
      <Beam side="right" color={GOLD} />

      {/* Gold rays behind the champion, from the moment they appear */}
      <div
        aria-hidden
        className="absolute bottom-[18vh] left-1/2 size-[150vmax] -translate-x-1/2 translate-y-1/2"
        {...anim('winner-fade', 1.2, BEAT.champion)}
      >
        <div
          className="animate-winner-spin size-full opacity-[0.16]"
          style={{
            background: `repeating-conic-gradient(from 0deg, ${GOLD} 0deg 6deg, transparent 6deg 20deg)`,
            maskImage: 'radial-gradient(circle, #000 0%, transparent 55%)',
          }}
        />
      </div>

      {/* Giant watermark */}
      <span
        aria-hidden
        className="poster-big absolute top-[6vh] left-1/2 -translate-x-1/2 text-[38vh] leading-none whitespace-nowrap text-white/[0.04]"
      >
        {t.podium}
      </span>

      <div className="relative flex h-full flex-col items-center px-[4vw] pt-[4vh] pb-[1.2vh]">
        <span
          className="poster-cond bg-brand inline-flex items-center px-[3vh] py-[0.7vh] text-[clamp(1.2rem,4vh,3rem)] leading-none text-white shadow-[0.7vh_0.7vh_0_#000]"
          {...anim('winner-drop', 0.7, 0.3)}
        >
          {divisionLabel}
        </span>
        <h2
          className="poster-big mt-[1.6vh] text-[clamp(3rem,13vh,10rem)] drop-shadow-[0_1vh_0_rgb(0_0_0/0.45)]"
          {...anim('winner-slam', 0.75, 0.55)}
        >
          {t.podium}
        </h2>

        {/* The podium: 2nd | 1st | 3rd */}
        <div className="mt-auto flex w-full items-end justify-center gap-[1.2vw]">
          <Step place={2} teams={runnerUp ? [runnerUp] : []} isDuo={isDuo} />
          <Step place={1} teams={champion ? [champion] : []} isDuo={isDuo} />
          <Step place={3} teams={thirds} isDuo={isDuo} />
        </div>
      </div>

      <Fireworks />
      <Confetti colors={[GOLD, '#fff6d5', '#ffffff', '#c4a1f5']} count={80} delay={BEAT.champion} />

      {/* The flash that announces the champion */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-white opacity-0"
        {...anim('podium-flash', 0.9, BEAT.champion, 'ease-out')}
      />

      <QueueBadge waiting={waiting} />
      <TimerBar ms={PODIUM_SHOW_MS} className="bg-sun" />
    </div>
  );
}

function Step({ place, teams, isDuo }: { place: Place; teams: PublicTeam[]; isDuo: boolean }) {
  const p = PLACE[place];
  const champion = place === 1;
  const shared = teams.length > 1;

  return (
    <div className={cn('flex flex-col items-center', p.width)}>
      <div
        className={cn(
          'flex w-full',
          // Shared 3rd place (both semifinal losers): side by side, same size as a single 3rd.
          shared ? 'items-start justify-center gap-[1.4vw]' : 'flex-col items-center gap-[1vh]',
        )}
        {...anim('winner-pop', 0.8, p.at + (champion ? 0.35 : 0.45))}
      >
        {teams.map((team) => (
          <div
            key={team.id}
            className={cn(
              'flex flex-col items-center gap-[0.8vh]',
              shared ? 'min-w-0 flex-1' : 'w-full',
            )}
          >
            <div className="relative">
              {champion && (
                <Crown
                  aria-hidden
                  fill={GOLD}
                  strokeWidth={1.5}
                  className="absolute -top-[7.5vh] left-1/2 z-10 size-[9vh] -translate-x-1/2 text-[#8a5a00] drop-shadow-[0_0.6vh_1.2vh_rgb(245_184_46/0.6)]"
                  {...anim('podium-crown', 1, BEAT.champion + 1)}
                />
              )}
              <TeamPhotos
                team={team}
                isDuo={isDuo}
                overlap={champion ? '-space-x-[3.4vh]' : '-space-x-[2.2vh]'}
                className={
                  shared ? 'size-[min(10vh,4.6vw)] text-[min(3vh,1.4vw)] ring-[0.5vh]' : p.photo
                }
              />
            </div>
            <p
              className={cn(
                'poster-big max-w-full text-center text-balance',
                champion
                  ? 'text-[clamp(1.8rem,6.4vh,5rem)]'
                  : shared
                    ? 'text-[clamp(0.85rem,2.8vh,2rem)]'
                    : 'text-[clamp(1.1rem,3.6vh,2.6rem)]',
              )}
              style={
                champion
                  ? {
                      background: `linear-gradient(110deg, ${GOLD} 35%, #fff6d5 50%, ${GOLD} 65%)`,
                      backgroundSize: '250% 100%',
                      WebkitBackgroundClip: 'text',
                      backgroundClip: 'text',
                      color: 'transparent',
                      animation: `podium-shine 3s ${BEAT.champion + 1.4}s ease-in-out infinite both`,
                    }
                  : { color: p.color }
              }
              data-anim
            >
              {teamTitle(team, isDuo)}
            </p>
          </div>
        ))}
      </div>

      {/* The block itself */}
      <div
        className={cn('relative mt-[2vh] flex w-full origin-bottom flex-col items-center', p.block)}
        style={{
          background: `linear-gradient(to bottom, ${p.color}40, ${p.color}10 60%, transparent)`,
          borderTop: `1.2vh solid ${p.color}`,
          boxShadow: champion ? `0 -3vh 8vh -2vh ${GOLD}66` : undefined,
          animation: `podium-rise 0.9s ${p.at}s cubic-bezier(0.2, 0.8, 0.2, 1) both`,
        }}
        data-anim
      >
        <span
          className="poster-big mt-[1.4vh] leading-none"
          style={{ color: p.color, fontSize: champion ? '13vh' : place === 2 ? '9vh' : '6.5vh' }}
        >
          {place}
        </span>
        <span
          className="poster-cond text-[clamp(0.8rem,2.2vh,1.5rem)] tracking-[0.18em]"
          style={{ color: p.color }}
        >
          {p.label}
        </span>
      </div>
    </div>
  );
}

function Beam({ side, color }: { side: 'left' | 'right'; color: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        'absolute -top-[6vh] h-[130vh] w-[34vw] origin-top',
        side === 'left' ? 'left-[6vw]' : 'right-[6vw]',
      )}
      style={{
        background: `linear-gradient(to bottom, ${color}55, transparent 80%)`,
        clipPath: 'polygon(45% 0, 55% 0, 100% 100%, 0 100%)',
        filter: 'blur(6px)',
        animation: `podium-beam 4.5s ${side === 'left' ? 0 : -2.25}s ease-in-out infinite alternate both`,
      }}
      data-anim
    />
  );
}

/** Bursts around the stage, starting with the champion. */
const BURSTS = [
  { x: 18, y: 26, delay: 0 },
  { x: 80, y: 20, delay: 0.5 },
  { x: 50, y: 14, delay: 1.1 },
  { x: 30, y: 44, delay: 1.7 },
  { x: 72, y: 46, delay: 2.2 },
];
const SPARKS = 18;

function Fireworks() {
  return (
    <div aria-hidden data-confetti className="pointer-events-none absolute inset-0">
      {BURSTS.map((burst, b) =>
        Array.from({ length: SPARKS }, (_, i) => {
          const angle = (i / SPARKS) * Math.PI * 2;
          const reach = 13 + rand(b * SPARKS + i, 9) * 7;
          const color = [GOLD, '#ffffff', '#c4a1f5', '#fff6d5'][(b + i) % 4];
          return (
            <span
              key={`${b}-${i}`}
              className="absolute size-[0.9vh] rounded-full"
              style={
                {
                  left: `${burst.x}%`,
                  top: `${burst.y}%`,
                  background: color,
                  boxShadow: `0 0 1.4vh ${color}`,
                  '--x': `${Math.cos(angle) * reach}vh`,
                  '--y': `${Math.sin(angle) * reach}vh`,
                  animation: `podium-firework 2.6s ${BEAT.champion + 0.4 + burst.delay}s cubic-bezier(0.1, 0.7, 0.3, 1) infinite both`,
                } as CSSProperties
              }
            />
          );
        }),
      )}
    </div>
  );
}
