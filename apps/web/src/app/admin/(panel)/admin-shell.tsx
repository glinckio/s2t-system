'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  ExternalLinkIcon,
  LogOutIcon,
  MenuIcon,
  MonitorIcon,
  TrophyIcon,
  UsersIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { Wordmark } from '@/components/public/public-shell';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster } from '@/components/ui/sonner';
import { useMe } from '@/lib/admin-queries';
import { ApiError, api } from '@/lib/api';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.nav;

const NAV = [
  { href: '/admin/tournaments', label: t.tournaments, icon: TrophyIcon },
  { href: '/admin/users', label: t.users, icon: UsersIcon },
  { href: '/admin/settings', label: t.settings, icon: MonitorIcon },
] as const;

/** Authenticated admin frame. Any 401 from /auth/me sends the user to login. */
export function AdminShell({ children }: { children: ReactNode }) {
  const me = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);

  const unauthenticated = me.error instanceof ApiError && me.error.status === 401;
  const notAdmin = me.data && me.data.role !== 'ADMIN';

  useEffect(() => {
    if (unauthenticated) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    // Scorekeepers have their own area.
    else if (notAdmin) router.replace('/scorekeeper');
  }, [unauthenticated, notAdmin, router, pathname]);

  async function logout() {
    await api.post('/auth/logout').catch(() => undefined);
    queryClient.clear();
    router.replace('/login');
  }

  const nav = (
    <nav className="flex flex-col gap-1" aria-label={messages.admin.title}>
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={() => setMenuOpen(false)}
            aria-current={active ? 'page' : undefined}
            className={`flex items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium transition-colors ${
              active
                ? 'bg-sidebar-primary text-sidebar-primary-foreground shadow-sidebar-primary/40 shadow-[0_6px_20px_-8px]'
                : 'text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
            }`}
          >
            <Icon className="size-4" aria-hidden /> {label}
          </Link>
        );
      })}
      <Link
        href="/"
        target="_blank"
        className="text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground flex items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium transition-colors"
      >
        <ExternalLinkIcon className="size-4" aria-hidden /> {t.publicSite}
      </Link>
    </nav>
  );

  if (!me.data || notAdmin) {
    return (
      <div className="flex flex-1 flex-col gap-4 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="bg-dusk flex min-h-svh flex-1">
      <aside className="bg-sidebar text-sidebar-foreground border-sidebar-border sticky top-0 hidden h-svh w-64 shrink-0 flex-col gap-8 border-r p-5 md:flex">
        <div className="flex flex-col gap-1 px-4">
          <Wordmark className="text-3xl" />
          <p className="text-sidebar-foreground/60 text-xs font-medium tracking-widest uppercase">
            {messages.admin.title}
          </p>
        </div>
        {nav}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="bg-background/70 sticky top-0 z-20 flex h-16 items-center justify-between gap-2 border-b px-4 backdrop-blur-md md:px-6">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger
              render={
                <Button variant="ghost" size="icon" className="md:hidden" aria-label={t.menu}>
                  <MenuIcon />
                </Button>
              }
            />
            <SheetContent
              side="left"
              className="bg-sidebar text-sidebar-foreground border-sidebar-border p-5"
            >
              <SheetTitle className="text-sidebar-foreground mb-4 px-4">
                {messages.admin.title}
              </SheetTitle>
              {nav}
            </SheetContent>
          </Sheet>
          <span className="ml-auto flex min-w-0 items-center gap-2 text-sm">
            <span
              className="bg-brand text-brand-foreground font-score inline-flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold uppercase"
              aria-hidden
            >
              {me.data.name.slice(0, 1)}
            </span>
            <span className="text-muted-foreground truncate">{me.data.name}</span>
          </span>
          <ThemeToggle />
          <Button variant="ghost" size="sm" onClick={logout}>
            <LogOutIcon /> {t.logout}
          </Button>
        </header>
        <main className="flex-1 p-4 md:p-8">{children}</main>
      </div>
      <Toaster richColors position="top-center" />
    </div>
  );
}
