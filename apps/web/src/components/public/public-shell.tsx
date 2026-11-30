import { cn } from 'cn';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ThemeToggle } from '@/components/theme-toggle';
import { messages } from '@/messages/pt-BR';

/** S2T wordmark: condensed sports type with a sunset dot. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'font-score inline-flex items-baseline text-2xl font-extrabold tracking-wide uppercase',
        className,
      )}
    >
      {messages.app.name}
      <span className="bg-brand ml-0.5 inline-block size-1.5 rounded-full" aria-hidden />
    </span>
  );
}

/** Logo + theme switch, for public pages without their own navigation. */
export function PublicTopBar() {
  return (
    <div className="relative z-20 mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-5 sm:px-8 lg:px-10">
      <Link href="/" className="rounded-md" aria-label={messages.app.name}>
        <Wordmark />
      </Link>
      <ThemeToggle />
    </div>
  );
}

/**
 * Frame for every public screen (phones, desktop, TVs). Follows the visitor's theme;
 * `tv` forces the dark arena look (no interaction on TVs). `bar={false}` when the page
 * draws its own navigation (the home).
 */
export function PublicShell({
  children,
  className,
  tv = false,
  bar = !tv,
}: {
  children: ReactNode;
  className?: string;
  tv?: boolean;
  bar?: boolean;
}) {
  return (
    <div
      className={cn(
        'bg-dusk text-foreground flex min-h-svh flex-1 flex-col',
        tv && 'dark',
        className,
      )}
    >
      {bar && <PublicTopBar />}
      {children}
    </div>
  );
}
