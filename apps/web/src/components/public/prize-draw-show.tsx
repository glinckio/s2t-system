'use client';

import type { PrizeDrawnPayload } from '@s2t/shared';
import { cn } from 'cn';
import { type CSSProperties, useEffect, useId, useMemo, useRef, useState } from 'react';
import { getLiveSocket } from '@/lib/live/socket';
import { jarLayout } from '@/lib/public/jar-layout';
import { messages } from '@/messages/pt-BR';
import './prize-draw-show.css';

const t = messages.prizeDraw;
const GOLD = '#f5b82e';
const BALL_COLORS = ['#6d2ec0', GOLD, '#ffffff', '#1f9fb4', '#ef5d8f', '#f08a24', '#3fbf7f'];

/** Show timeline (ms). Nobody touches the TV: every step runs on its own. */
const INTRO_MS = 2500;
const SHAKE_MS = 3500;
const EJECT_MS = 1500;
/** Winner stays on screen like the podium announcement, then the show closes. */
const REVEAL_MS = 16_000;

type Phase = 'intro' | 'shaking' | 'eject' | 'reveal';

interface QueuedDraw extends PrizeDrawnPayload {
  seq: number;
}

/** Deterministic pseudo-random in [0, 1) (stable layout between renders). */
const rand = (i: number, n: number) => {
  const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const firstName = (name: string) => name.split(' ')[0] ?? name;

/**
 * Public screens (home, TV): when the admin starts a prize draw, the API broadcasts
 * `prize.drawn` and this plays the show. Draws arriving meanwhile wait their turn.
 */
export function PrizeDrawOverlay() {
  const [queue, setQueue] = useState<QueuedDraw[]>([]);
  const seq = useRef(0);

  useEffect(() => {
    const socket = getLiveSocket();
    const onDrawn = (payload: PrizeDrawnPayload) =>
      setQueue((q) => [...q, { ...payload, seq: ++seq.current }]);
    socket.on('prize.drawn', onDrawn);
    return () => {
      socket.off('prize.drawn', onDrawn);
    };
  }, []);

  const current = queue[0];
  if (!current) return null;
  return (
    <PrizeDrawShow
      key={current.seq}
      draw={current}
      onDone={() => setQueue((q) => q.filter((d) => d.seq !== current.seq))}
    />
  );
}

function PrizeDrawShow({ draw, onDone }: { draw: PrizeDrawnPayload; onDone: () => void }) {
  const [phase, setPhase] = useState<Phase>('intro');
  const [ticker, setTicker] = useState('');
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);

  // Mixed so the jar does not look alphabetical; stable for this draw.
  const names = useMemo(
    () =>
      draw.athleteNames
        .map((name, i) => ({ name, order: rand(i, draw.athleteNames.length) }))
        .sort((a, b) => a.order - b.order)
        .map((entry) => entry.name),
    [draw.athleteNames],
  );

  useEffect(() => {
    let at = INTRO_MS;
    const timers = [
      setTimeout(() => setPhase('shaking'), at),
      setTimeout(() => setPhase('eject'), (at += SHAKE_MS)),
      setTimeout(() => setPhase('reveal'), (at += EJECT_MS)),
      setTimeout(() => doneRef.current(), at + REVEAL_MS),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  // Names flashing under the jar while it shakes.
  useEffect(() => {
    if (phase !== 'shaking' || names.length === 0) return;
    const id = setInterval(() => {
      setTicker(names[Math.floor(Math.random() * names.length)] ?? '');
    }, 90);
    return () => clearInterval(id);
  }, [phase, names]);

  const revealed = phase === 'reveal';

  return (
    <div
      role="alert"
      aria-label={`${t.badge}: ${draw.prize.description}`}
      className={cn(
        'pds-overlay',
        phase === 'shaking' && 'pds-shaking',
        'fixed inset-0 z-[110] flex flex-col overflow-hidden bg-[#0b1020] text-white select-none',
      )}
    >
      {/* Stage light */}
      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 80% 60% at 50% 0%, #6d2ec0bb, transparent 70%), radial-gradient(ellipse 60% 45% at 50% 100%, ${GOLD}2a, transparent 70%)`,
        }}
      />

      <PrizeHeader draw={draw} hidden={revealed} />

      {/* The jar and the ball that comes out of it */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center py-[1%]">
        <div className={cn('relative h-full', revealed && 'pds-away')}>
          <Jar names={names} lidOff={phase === 'eject' || revealed} />
        </div>
      </div>

      <div className="relative z-10 flex h-[11%] flex-col items-center justify-center">
        {phase === 'shaking' ? (
          <p className="poster-big text-[6vh] whitespace-nowrap text-white/85">{ticker}</p>
        ) : (
          !revealed && (
            <p className="poster-cond text-[3.2vh] tracking-wide text-white/60">
              {t.inJar(names.length)}
            </p>
          )
        )}
      </div>

      {revealed && <Reveal draw={draw} />}
    </div>
  );
}

function PrizeHeader({ draw, hidden }: { draw: PrizeDrawnPayload; hidden: boolean }) {
  return (
    <header
      className={cn(
        'relative z-10 flex h-[24%] flex-col items-center justify-center gap-[1.6vh] px-[6%] text-center transition-opacity duration-500',
        hidden && 'opacity-0',
      )}
    >
      <span className="poster-cond bg-brand inline-flex items-center px-[2.4vh] py-[0.6vh] text-[clamp(1rem,3vh,2.4rem)] leading-none shadow-[0.6vh_0.6vh_0_#000]">
        {t.badge} · {t.prizeOf(draw.prizeNumber, draw.prizeCount)}
      </span>
      <div className="pds-rise flex items-center gap-[3vh]">
        {draw.prize.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- user-uploaded, already resized
          <img
            src={draw.prize.imageUrl}
            alt=""
            className="h-[13vh] max-w-[28vw] rounded-[1.4vh] object-contain shadow-[0_1.4vh_4vh_rgb(0_0_0/0.5)] ring-[0.4vh] ring-white/20"
          />
        )}
        <h2 className="poster-big max-w-[60vw] text-left text-[clamp(1.6rem,5.6vh,5rem)] leading-[1.02] text-balance">
          {draw.prize.description}
        </h2>
      </div>
    </header>
  );
}

/** Jar drawing units: 100 wide × 118 tall (same aspect as the jar box). */
const JAR_W = 100;
const JAR_H = 118;

/** Glass body outline: neck opening, round shoulders, straight sides, soft base. */
function bodyPath(x: (v: number) => number, y: (v: number) => number): string {
  return [
    `M${x(30)} ${y(24)}`,
    `C${x(30)} ${y(32)} ${x(7)} ${y(31)} ${x(7)} ${y(45)}`,
    `L${x(7)} ${y(103)}`,
    `C${x(7)} ${y(112)} ${x(13)} ${y(116)} ${x(22)} ${y(116)}`,
    `L${x(78)} ${y(116)}`,
    `C${x(87)} ${y(116)} ${x(93)} ${y(112)} ${x(93)} ${y(103)}`,
    `L${x(93)} ${y(45)}`,
    `C${x(93)} ${y(31)} ${x(70)} ${y(32)} ${x(70)} ${y(24)}`,
    'Z',
  ].join(' ');
}
const BODY = bodyPath(
  (v) => v,
  (v) => v,
);
/** Same outline in 0..1 units, to clip the balls (follows the jar at any size). */
const BODY_CLIP = bodyPath(
  (v) => +(v / JAR_W).toFixed(4),
  (v) => +(v / JAR_H).toFixed(4),
);

/**
 * Glass apothecary jar with one ball per athlete: back glass, the balls (clipped to the
 * glass outline), then the front glass with its reflections and the gold lid. Everything
 * is a % of the jar, so it follows the screen size; ball text uses the jar's cqw.
 */
function Jar({ names, lidOff }: { names: string[]; lidOff: boolean }) {
  const balls = useMemo(() => jarLayout(names.length), [names.length]);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const ref = (name: string) => `url(#${name}-${id})`;

  return (
    <div className="pds-jar [container-type:inline-size] relative aspect-[100/118] h-full">
      {/* Spotlight behind the jar and its shadow on the floor */}
      <div
        aria-hidden
        className="absolute top-[18%] left-1/2 aspect-square w-[150%] -translate-x-1/2 rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgb(196 161 245 / 0.28), rgb(109 46 192 / 0.12) 40%, transparent 68%)',
        }}
      />
      <div
        aria-hidden
        className="absolute -bottom-[3%] left-1/2 h-[7%] w-[96%] -translate-x-1/2 rounded-[50%]"
        style={{ background: 'radial-gradient(ellipse, rgb(0 0 0 / 0.55), transparent 70%)' }}
      />

      {/* Back glass */}
      <svg
        aria-hidden
        viewBox={`0 0 ${JAR_W} ${JAR_H}`}
        className="absolute inset-0 size-full overflow-visible"
      >
        <defs>
          <linearGradient id={`back-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#c4a1f5" stopOpacity="0.16" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0.05" />
          </linearGradient>
          <clipPath id={`clip-${id}`} clipPathUnits="objectBoundingBox">
            <path d={BODY_CLIP} />
          </clipPath>
        </defs>
        <path d={BODY} fill={ref('back')} />
        <ellipse cx="50" cy="113" rx="40" ry="3.2" fill="#000" opacity="0.25" />
      </svg>

      {/* Balls, clipped to the glass */}
      <div className="absolute inset-0" style={{ clipPath: ref('clip') }}>
        <div className="absolute bottom-[2.5%] left-[9%] aspect-square w-[82%]">
          {balls.map((ball, i) => {
            const color = BALL_COLORS[i % BALL_COLORS.length]!;
            const dark = color === '#ffffff' || color === GOLD;
            return (
              <span
                key={i}
                className="pds-ball absolute flex items-center justify-center overflow-hidden rounded-full text-center leading-none font-bold"
                style={
                  {
                    width: `${ball.size}%`,
                    height: `${ball.size}%`,
                    left: `${ball.left}%`,
                    bottom: `${ball.bottom}%`,
                    fontSize: `${ball.size * 0.17}cqw`,
                    background: `radial-gradient(circle at 34% 28%, rgb(255 255 255 / 0.95) 0 5%, rgb(255 255 255 / 0.3) 13%, transparent 28%), radial-gradient(circle at 45% 40%, ${color} 50%, color-mix(in srgb, ${color} 62%, #000) 100%)`,
                    color: dark ? '#1a1033' : '#ffffff',
                    textShadow: dark ? 'none' : '0 0.15cqw 0.3cqw rgb(0 0 0 / 0.45)',
                    boxShadow: `0 ${ball.size * 0.04}cqw ${ball.size * 0.08}cqw rgb(0 0 0 / 0.35)`,
                    '--delay': `${-rand(i, 3) * 2}s`,
                    '--bob': `${1.6 + rand(i, 4) * 1.4}s`,
                    '--bx': `${(rand(i, 5) - 0.5) * 14}%`,
                    '--by': `${-rand(i, 6) * 14}%`,
                    '--tx': `${(rand(i, 7) - 0.5) * 90}%`,
                    '--ty': `${-25 - rand(i, 8) * 110}%`,
                    '--rot': `${(rand(i, 9) - 0.5) * 140}deg`,
                  } as CSSProperties
                }
              >
                <span className="max-w-[86%] truncate">{firstName(names[i] ?? '')}</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* Front glass: cylinder shading, reflections, outline, neck and rim */}
      <svg
        aria-hidden
        viewBox={`0 0 ${JAR_W} ${JAR_H}`}
        className="pointer-events-none absolute inset-0 size-full overflow-visible"
      >
        <defs>
          <linearGradient id={`front-${id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.22" />
            <stop offset="0.18" stopColor="#ffffff" stopOpacity="0.04" />
            <stop offset="0.75" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0.16" />
          </linearGradient>
          <linearGradient id={`shine-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.75" />
            <stop offset="0.6" stopColor="#ffffff" stopOpacity="0.25" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={BODY} fill={ref('front')} />
        <path
          d="M13.5 50 C11.5 68 11.5 88 14.5 104 L18 104 C15.6 88 15.6 68 17.6 50 Z"
          fill={ref('shine')}
        />
        <path
          d="M84.5 54 C86.2 63 86.2 71 85.2 80 L83.4 80 C84.3 71 84.3 63 82.6 54 Z"
          fill={ref('shine')}
          opacity="0.6"
        />
        <path
          d="M17 38 C22 32 31 30 40 29.5"
          fill="none"
          stroke="#fff"
          strokeOpacity="0.6"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <path d={BODY} fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.1" />
        <ellipse
          cx="50"
          cy="111.5"
          rx="35"
          ry="2.6"
          fill="none"
          stroke="#fff"
          strokeOpacity="0.18"
          strokeWidth="0.8"
        />
        <rect
          x="30"
          y="16.5"
          width="40"
          height="8"
          fill="#fff"
          fillOpacity="0.07"
          stroke="#fff"
          strokeOpacity="0.45"
          strokeWidth="0.9"
        />
        <line
          x1="33.5"
          y1="17.5"
          x2="33.5"
          y2="23.5"
          stroke="#fff"
          strokeOpacity="0.55"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <rect
          x="26.5"
          y="21.5"
          width="47"
          height="3.6"
          rx="1.8"
          fill="#fff"
          fillOpacity="0.16"
          stroke="#fff"
          strokeOpacity="0.6"
          strokeWidth="0.8"
        />
      </svg>

      {/* Gold lid (flies off when the ball comes out) */}
      <svg
        aria-hidden
        viewBox="0 0 100 18"
        className={cn(
          'absolute top-0 left-0 z-20 h-[15.25%] w-full overflow-visible drop-shadow-[0_1cqw_1.5cqw_rgb(0_0_0/0.45)]',
          lidOff && 'pds-lid-off',
        )}
      >
        <defs>
          <linearGradient id={`gold-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff1b8" />
            <stop offset="0.45" stopColor={GOLD} />
            <stop offset="1" stopColor="#a8680f" />
          </linearGradient>
        </defs>
        <rect x="43.5" y="1" width="13" height="6" rx="3" fill={ref('gold')} />
        <ellipse cx="47.5" cy="2.6" rx="2.6" ry="0.9" fill="#fff6d5" opacity="0.8" />
        <path d="M25 11.5 C27 5.6 73 5.6 75 11.5 Z" fill={ref('gold')} />
        <path
          d="M31 9 C38 6.8 50 6.4 58 6.8"
          fill="none"
          stroke="#fff6d5"
          strokeOpacity="0.8"
          strokeWidth="0.8"
          strokeLinecap="round"
        />
        <rect x="22" y="10.5" width="56" height="7" rx="2.2" fill={ref('gold')} />
        {Array.from({ length: 17 }, (_, i) => (
          <line
            key={i}
            x1={25 + i * 3}
            y1="11.8"
            x2={25 + i * 3}
            y2="16.2"
            stroke="#7a4a05"
            strokeOpacity="0.35"
            strokeWidth="0.7"
          />
        ))}
        <line
          x1="23.5"
          y1="11.4"
          x2="76.5"
          y2="11.4"
          stroke="#fff6d5"
          strokeOpacity="0.75"
          strokeWidth="0.6"
        />
      </svg>

      {lidOff && <EjectedBall />}
    </div>
  );
}

/** Gold ball that jumps out of the open jar. */
function EjectedBall() {
  return (
    <span
      aria-hidden
      className="pds-eject poster-big absolute top-[9%] left-1/2 z-30 flex aspect-square w-[20%] items-center justify-center rounded-full text-[11cqw] text-[#1a1033]"
      style={{
        background: `radial-gradient(circle at 32% 28%, #fff6d5, ${GOLD} 45%, #b9791a)`,
        boxShadow: `0 0 6cqw 1cqw rgb(245 184 46 / 0.5), inset -2.6cqw -3cqw 0 rgb(0 0 0 / 0.18)`,
      }}
    >
      ?
    </span>
  );
}

function Reveal({ draw }: { draw: PrizeDrawnPayload }) {
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-[2.4vh] px-[5%] text-center">
      {/* Rays behind the name */}
      <div
        aria-hidden
        className="absolute top-1/2 left-1/2 size-[150vmax] -translate-x-1/2 -translate-y-1/2"
      >
        <div
          className="pds-rays size-full opacity-[0.14]"
          style={{
            background: `repeating-conic-gradient(from 0deg, ${GOLD} 0deg 6deg, transparent 6deg 20deg)`,
            maskImage: 'radial-gradient(circle, #000 0%, transparent 55%)',
          }}
        />
      </div>
      <Confetti />

      <span
        className="pds-rise poster-cond bg-sun relative px-[3vh] py-[0.8vh] text-[clamp(1.2rem,4.4vh,3.6rem)] leading-none text-[#1a1033] shadow-[0.7vh_0.7vh_0_#000]"
        style={{ animationDelay: '0.2s' }}
      >
        {t.winnerLabel}
      </span>
      <p
        className="pds-shine poster-big relative max-w-[92%] text-[clamp(2.6rem,15vh,14rem)] leading-[0.95] text-balance"
        style={{ animationDelay: '0.35s, 1.3s' }}
      >
        {draw.winnerName}
      </p>
      <div
        className="pds-rise relative flex items-center gap-[2vh]"
        style={{ animationDelay: '0.9s' }}
      >
        {draw.prize.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- user-uploaded, already resized
          <img
            src={draw.prize.imageUrl}
            alt=""
            className="h-[12vh] rounded-[1vh] object-contain ring-[0.3vh] ring-white/20"
          />
        )}
        <div className="flex flex-col items-start text-left">
          <span className="poster-cond text-[2.4vh] tracking-wide text-white/60">{t.takes}</span>
          <span className="poster-cond max-w-[50vw] text-[3.8vh] leading-tight">
            {draw.prize.description}
          </span>
        </div>
      </div>

      {/* How long the winner stays on screen */}
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-[0.8vh] bg-white/15">
        <div
          className="pds-timer bg-sun h-full origin-left"
          style={{ animationDuration: `${REVEAL_MS}ms` }}
        />
      </div>

      {/* Flash on the reveal */}
      <div
        aria-hidden
        className="pds-flash pointer-events-none absolute inset-0 bg-white opacity-0"
      />
    </div>
  );
}

function Confetti() {
  const colors = [GOLD, '#fff6d5', '#ffffff', '#c4a1f5', '#ef5d8f'];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: 80 }, (_, i) => {
        const width = 0.8 + rand(i, 4) * 1.1;
        const round = rand(i, 5) > 0.6;
        return (
          <span
            key={i}
            className="pds-confetti absolute top-0"
            style={
              {
                left: `${rand(i, 1) * 100}%`,
                width: `${width}vh`,
                height: `${round ? width : width * 2.2}vh`,
                background: colors[i % colors.length],
                borderRadius: round ? '50%' : '1px',
                '--drift': `${(rand(i, 6) - 0.5) * 24}vw`,
                '--spin': `${360 + rand(i, 7) * 720}deg`,
                '--fall': `${3 + rand(i, 3) * 2.5}s`,
                '--delay': `${0.2 + rand(i, 2) * 2.4}s`,
              } as CSSProperties
            }
          />
        );
      })}
    </div>
  );
}
