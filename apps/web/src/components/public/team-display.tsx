import type { PublicTeam } from '@s2t/shared';
import { cn } from 'cn';
import { sourceLabel } from '@/lib/format';

type Size = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const AVATAR: Record<Size, string> = {
  xs: 'size-5 text-[9px] ring-[1.5px]',
  sm: 'size-7 text-[10px]',
  md: 'size-10 text-xs',
  lg: 'size-14 text-sm',
  xl: 'size-20 text-base',
};
/** Overlap of the two duo photos, proportional to the avatar size. */
const OVERLAP: Record<Size, string> = {
  xs: '-space-x-1.5',
  sm: '-space-x-1.5',
  md: '-space-x-2.5',
  lg: '-space-x-3',
  xl: '-space-x-4',
};
const NAME: Record<Size, string> = {
  xs: 'text-xs',
  sm: 'text-sm',
  md: 'text-base',
  lg: 'text-base sm:text-lg',
  xl: 'text-2xl',
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

/** Round photo with initials fallback (photos are optional). */
export function Avatar({
  name,
  url,
  size = 'md',
  crest = false,
  className,
}: {
  name: string;
  url: string | null;
  size?: Size;
  /** Quartet crest: rounded square, purple tint. */
  crest?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'ring-card inline-flex shrink-0 items-center justify-center overflow-hidden font-semibold ring-2',
        crest
          ? 'bg-brand-subtle text-brand-ink font-display rounded-[30%]'
          : 'text-foreground rounded-full bg-[#e5e7eb] dark:bg-[#374151]',
        AVATAR[size],
        className,
      )}
      aria-hidden
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- small, pre-resized uploads
        <img src={url} alt="" className="size-full object-cover" loading="lazy" />
      ) : (
        initials(name)
      )}
    </span>
  );
}

interface TeamDisplayProps {
  team: PublicTeam | undefined;
  /** Shown when the team is not defined yet (knockout slot). */
  source?: string | null;
  isDuo: boolean;
  size?: Size;
  align?: 'start' | 'end' | 'center';
  /** Stacked (photo above name) for score cards. */
  stacked?: boolean;
  className?: string;
  /** Replaces the default semibold name style (e.g. poster lists). */
  nameClassName?: string;
  /** Overrides each picture's size (venue screens size them to the screen height). */
  pictureClassName?: string;
}

/**
 * Duo: both players' photos + first names (a duo has no team name).
 * Quartet: crest + team name.
 */
export function TeamDisplay({
  team,
  source,
  isDuo,
  size = 'md',
  align = 'start',
  stacked = false,
  className,
  nameClassName,
  pictureClassName,
}: TeamDisplayProps) {
  if (!team) {
    return (
      <span className={cn('text-muted-foreground italic', NAME[size], className)}>
        {sourceLabel(source)}
      </span>
    );
  }

  const players = team.players.map((p) => p.player);
  const title = isDuo ? players.map((p) => p.name.split(' ')[0]).join(' / ') : team.name;

  const pictures = isDuo ? (
    <span className={cn('flex shrink-0', OVERLAP[size])}>
      {players.slice(0, 2).map((p) => (
        <Avatar
          key={p.id}
          name={p.name}
          url={p.photoUrl}
          size={size}
          className={pictureClassName}
        />
      ))}
    </span>
  ) : (
    <Avatar name={team.name} url={team.crestUrl} size={size} crest className={pictureClassName} />
  );

  return (
    <span
      className={cn(
        'flex min-w-0 gap-3',
        stacked ? 'flex-col items-center text-center' : 'items-center',
        !stacked && align === 'end' && 'flex-row-reverse text-right',
        className,
      )}
    >
      {pictures}
      <span className={cn('min-w-0', stacked && 'w-full')}>
        <span
          className={cn(
            'block leading-tight',
            nameClassName ?? 'font-semibold',
            // Score cards are narrow on phones: wrap the names instead of cutting them.
            stacked ? 'line-clamp-2 text-balance break-words' : 'truncate',
            nameClassName ? null : NAME[size],
          )}
        >
          {title}
        </span>
      </span>
    </span>
  );
}
