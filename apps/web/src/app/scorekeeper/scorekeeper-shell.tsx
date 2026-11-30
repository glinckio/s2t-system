'use client';

import type { AuthUser } from '@s2t/shared';
import { useQueryClient } from '@tanstack/react-query';
import { LogOutIcon } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { type ReactNode, useEffect } from 'react';
import { Wordmark } from '@/components/public/public-shell';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster } from '@/components/ui/sonner';
import { useMe } from '@/lib/admin-queries';
import { ApiError, api } from '@/lib/api';
import { messages } from '@/messages/pt-BR';

const USER_KEY = 's2t:scorekeeper-user';

function rememberUser(user: AuthUser) {
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // ignore
  }
}

function lastKnownUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

function forgetUser() {
  try {
    localStorage.removeItem(USER_KEY);
  } catch {
    // ignore
  }
}

/** Minimal frame for phones: the scoring screen needs every pixel. */
export function ScorekeeperShell({ children }: { children: ReactNode }) {
  const me = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const unauthenticated = me.error instanceof ApiError && me.error.status === 401;
  const scoring = pathname.startsWith('/scorekeeper/matches/');
  // Offline (API unreachable): keep working with the last known user. Every request is
  // still authorized by the API when it is sent.
  const user = me.data ?? (me.isError && !unauthenticated ? lastKnownUser() : null);

  useEffect(() => {
    if (me.data) rememberUser(me.data);
  }, [me.data]);

  useEffect(() => {
    if (unauthenticated) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [unauthenticated, router, pathname]);

  async function logout() {
    forgetUser();
    await api.post('/auth/logout').catch(() => undefined);
    queryClient.clear();
    router.replace('/login');
  }

  if (!user) return <Skeleton className="m-4 h-64" />;

  return (
    <div className="bg-card dark:bg-background flex min-h-svh flex-1 flex-col">
      {/* The scoring screen draws its own header: every pixel goes to the score. */}
      {!scoring && (
        <header className="flex h-16 shrink-0 items-center justify-between gap-2 border-b px-4">
          <Wordmark subtitle={messages.scorekeeper.title} />
          <span className="text-muted-foreground ml-auto truncate text-sm">{user.name}</span>
          <ThemeToggle />
          <Button
            variant="ghost"
            size="icon"
            onClick={logout}
            aria-label={messages.admin.nav.logout}
          >
            <LogOutIcon />
          </Button>
        </header>
      )}
      <main className="flex min-h-0 flex-1 flex-col">{children}</main>
      <Toaster richColors position="top-center" />
    </div>
  );
}
