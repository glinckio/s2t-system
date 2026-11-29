'use client';

import { useEffect } from 'react';

/** Hour (local) of the daily reload: picks up new deploys and clears any long-running state. */
const RELOAD_HOUR = 4;

function msUntilNextReload(now = new Date()): number {
  const next = new Date(now);
  next.setHours(RELOAD_HOUR, 0, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  return next.getTime() - now.getTime();
}

/** TV behaviour: keep the screen awake and reload once a day. Renders nothing. */
export function TvMode() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    const acquire = async () => {
      try {
        if ('wakeLock' in navigator) lock = await navigator.wakeLock.request('screen');
      } catch {
        // not supported / denied: TVs usually have their own "never sleep" setting
      }
    };
    void acquire();
    const onVisible = () => document.visibilityState === 'visible' && void acquire();
    document.addEventListener('visibilitychange', onVisible);
    const reload = setTimeout(() => window.location.reload(), msUntilNextReload());
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      clearTimeout(reload);
      void lock?.release();
    };
  }, []);
  return null;
}
