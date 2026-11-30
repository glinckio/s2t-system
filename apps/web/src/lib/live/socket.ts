'use client';

import {
  type ClientToServerEvents,
  SOCKET_NAMESPACE,
  type ServerToClientEvents,
} from '@s2t/shared';
import { io, type Socket } from 'socket.io-client';

export type LiveSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: LiveSocket | undefined;

/**
 * One shared connection per browser tab. Reconnects forever with backoff
 * (TVs must recover on their own after Wi-Fi drops or API restarts).
 * NEXT_PUBLIC_SOCKET_URL='' means same origin (production: the proxy routes /socket.io to the API).
 */
export function getLiveSocket(): LiveSocket {
  socket ??= io(
    `${process.env.NEXT_PUBLIC_SOCKET_URL ?? 'http://localhost:3333'}${SOCKET_NAMESPACE}`,
    {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10_000,
      randomizationFactor: 0.5,
    },
  );
  return socket;
}

export type ConnectionState = 'connecting' | 'online' | 'offline';

let everConnected = false;

/** useSyncExternalStore adapter: subscribe to connection changes. */
export function subscribeConnection(onChange: () => void): () => void {
  const live = getLiveSocket();
  const handler = () => {
    if (live.connected) everConnected = true;
    onChange();
  };
  live.on('connect', handler);
  live.on('disconnect', handler);
  live.io.on('reconnect_attempt', handler);
  return () => {
    live.off('connect', handler);
    live.off('disconnect', handler);
    live.io.off('reconnect_attempt', handler);
  };
}

export function getConnectionState(): ConnectionState {
  const live = getLiveSocket();
  if (live.connected) {
    everConnected = true;
    return 'online';
  }
  return everConnected ? 'offline' : 'connecting';
}

export const getServerConnectionState = (): ConnectionState => 'connecting';
