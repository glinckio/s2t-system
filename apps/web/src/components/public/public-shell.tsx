import { cn } from 'cn';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { BrandLockup } from '@/components/brand';
import { ThemeToggle } from '@/components/theme-toggle';
import { messages } from '@/messages/pt-BR';

/** Crest + name; kept under the old name for the screens that import it. */
export function Wordmark({ className, subtitle }: { className?: string; subtitle?: string }) {
  return <BrandLockup className={className} subtitle={subtitle} />;
}

/** Logo + theme switch, for public pages without their own navigation. */
export function PublicTopBar() {
  return (
    <div className="relative z-20 mx-auto flex w-full max-w-[1440px] items-center justify-between gap-4 px-5 py-5 sm:px-10">
      <Link href="/" className="rounded-full" aria-label={messages.app.fullName}>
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
        'text-foreground flex min-h-svh flex-1 flex-col',
        tv ? 'dark bg-background' : 'bg-card dark:bg-background',
        className,
      )}
    >
      {bar && <PublicTopBar />}
      {children}
    </div>
  );
}
