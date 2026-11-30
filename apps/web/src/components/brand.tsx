import { cn } from 'cn';
import Image from 'next/image';
import { messages } from '@/messages/pt-BR';

/** Team crest in a round frame (the PNG has a dark square background). */
export function Logo({ className, label = false }: { className?: string; label?: boolean }) {
  return (
    <span
      className={cn(
        'relative inline-flex size-10 shrink-0 overflow-hidden rounded-full bg-[#0b1020]',
        className,
      )}
    >
      <Image
        src="/logo.png"
        alt={label ? messages.app.fullName : ''}
        fill
        sizes="96px"
        className="scale-[1.18] object-cover"
        priority
      />
    </span>
  );
}

/** Crest + "SÓ DOIS TOQUES" in wide Archivo (header of every screen). */
export function BrandLockup({
  className,
  subtitle,
  size = 'md',
}: {
  className?: string;
  /** Second line under the name ("Organização", "Mesário"). */
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  return (
    <span
      className={cn('inline-flex items-center', size === 'lg' ? 'gap-3.5' : 'gap-2.5', className)}
    >
      <Logo className={size === 'lg' ? 'size-12 sm:size-14' : undefined} />
      <span className="flex flex-col leading-[1.15]">
        <span
          className={cn(
            'font-display tracking-[-0.02em] uppercase',
            size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-lg sm:text-2xl' : 'text-base',
          )}
        >
          {messages.app.fullName}
        </span>
        {subtitle && <span className="text-muted-foreground text-xs">{subtitle}</span>}
      </span>
    </span>
  );
}

/** "Open de Verão Praia Brava" → ["Open de Verão", "Praia Brava"] (second part accented). */
export function splitTournamentName(name: string): [string, string] {
  const words = name.trim().split(/\s+/);
  if (words.length < 3) return [name, ''];
  const tail = /^\d+$/.test(words.at(-1)!) || words.length >= 4 ? 2 : 1;
  return [words.slice(0, -tail).join(' '), words.slice(-tail).join(' ')];
}

/**
 * Tournament name in Archivo 800 with the last words in purple italics.
 * `breakLine` puts the accent on its own line (heroes).
 */
export function TournamentTitle({
  name,
  breakLine = false,
  accentClassName = 'text-brand-ink',
}: {
  name: string;
  breakLine?: boolean;
  accentClassName?: string;
}) {
  const [lead, accent] = splitTournamentName(name);
  if (!accent) return <>{name}</>;
  return (
    <>
      {lead} {breakLine && <br />}
      <span className={cn('italic', accentClassName)}>{accent}</span>
    </>
  );
}
