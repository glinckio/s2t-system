'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRightIcon,
  LogOutIcon,
  MenuIcon,
  MonitorIcon,
  TrophyIcon,
  UsersIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { BrandLockup } from '@/components/brand';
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

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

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

  const item =
    'flex h-11 items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors [&_svg]:size-[18px]';

  const nav = (
    <nav className="flex flex-col gap-0.5" aria-label={messages.admin.title}>
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={() => setMenuOpen(false)}
            aria-current={active ? 'page' : undefined}
            className={`${item} ${
              active
                ? 'bg-sidebar-primary text-sidebar-primary-foreground font-semibold'
                : 'text-sidebar-foreground hover:bg-sidebar-accent'
            }`}
          >
            <Icon aria-hidden /> {label}
          </Link>
        );
      })}
      <Link
        href="/"
        target="_blank"
        className={`${item} text-sidebar-foreground hover:bg-sidebar-accent`}
      >
        <ArrowUpRightIcon aria-hidden /> {t.publicSite}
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

  const user = (
    <div className="flex items-center gap-2.5 rounded-[14px] border p-2.5">
      <span
        className="bg-muted inline-flex size-8 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold"
        aria-hidden
      >
        {initials(me.data.name)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[13px] font-semibold">{me.data.name}</span>
        <span className="text-muted-foreground text-xs">{messages.role[me.data.role]}</span>
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={logout}
        aria-label={t.logout}
        title={t.logout}
      >
        <LogOutIcon />
      </Button>
    </div>
  );

  return (
    <div className="bg-background flex min-h-svh flex-1">
      <aside className="bg-sidebar text-sidebar-foreground border-sidebar-border sticky top-0 hidden h-svh w-60 shrink-0 flex-col gap-5 border-r px-3 py-[18px] md:flex">
        <BrandLockup subtitle={messages.app.organization} size="sm" className="px-1.5" />
        {nav}
        <div className="mt-auto flex flex-col gap-2">
          <ThemeToggle className="self-start" />
          {user}
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="bg-card sticky top-0 z-20 flex h-16 items-center justify-between gap-2 border-b px-4 md:hidden">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger
              render={
                <Button variant="ghost" size="icon" aria-label={t.menu}>
                  <MenuIcon />
                </Button>
              }
            />
            <SheetContent
              side="left"
              className="bg-sidebar text-sidebar-foreground border-sidebar-border flex flex-col gap-5 p-4"
            >
              <SheetTitle className="sr-only">{messages.admin.title}</SheetTitle>
              <BrandLockup subtitle={messages.app.organization} size="sm" />
              {nav}
              <div className="mt-auto">{user}</div>
            </SheetContent>
          </Sheet>
          <BrandLockup size="sm" />
          <ThemeToggle />
        </header>
        <main className="flex-1 px-4 pt-[22px] pb-10 md:px-7">{children}</main>
      </div>
      <Toaster richColors position="top-center" />
    </div>
  );
}
