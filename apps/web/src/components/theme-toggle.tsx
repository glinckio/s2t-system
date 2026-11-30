'use client';

import { MoonIcon, SunIcon } from 'lucide-react';
import { useTheme } from 'next-themes';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { messages } from '@/messages/pt-BR';

/**
 * Light/dark switch. Icons and label swap via the `dark` class (CSS), so the server
 * render matches whatever theme next-themes applies before hydration.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Button
      variant="ghost"
      size="icon"
      className={cn('rounded-full', className)}
      onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
    >
      <SunIcon className="hidden dark:block" aria-hidden />
      <MoonIcon className="dark:hidden" aria-hidden />
      <span className="sr-only dark:hidden">{messages.theme.toDark}</span>
      <span className="sr-only hidden dark:inline">{messages.theme.toLight}</span>
    </Button>
  );
}
