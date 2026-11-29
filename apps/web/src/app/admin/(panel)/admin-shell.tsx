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
            className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm ${
              active ? 'bg-muted font-medium' : 'hover:bg-muted/60'
            }`}
          >
            <Icon className="size-4" aria-hidden /> {label}
          </Link>
        );
      })}
      <Link
        href="/"
        target="_blank"
        className="hover:bg-muted/60 flex items-center gap-2 rounded-md px-3 py-2 text-sm"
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
    <div className="flex min-h-svh flex-1">
      <aside className="bg-muted/30 hidden w-60 shrink-0 flex-col gap-6 border-r p-4 md:flex">
        <p className="px-3 font-semibold">{messages.admin.title}</p>
        {nav}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between gap-2 border-b px-4">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger
              render={
                <Button variant="ghost" size="icon" className="md:hidden" aria-label={t.menu}>
                  <MenuIcon />
                </Button>
              }
            />
            <SheetContent side="left" className="p-4">
              <SheetTitle className="mb-4 px-3">{messages.admin.title}</SheetTitle>
              {nav}
            </SheetContent>
          </Sheet>
          <span className="text-muted-foreground ml-auto truncate text-sm">{me.data.name}</span>
          <Button variant="ghost" size="sm" onClick={logout}>
            <LogOutIcon /> {t.logout}
          </Button>
        </header>
        <main className="flex-1 p-4 md:p-6">{children}</main>
      </div>
      <Toaster richColors position="top-center" />
    </div>
  );
}
