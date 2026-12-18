import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import {
  ClientEvent,
  type ClientToServerEvents,
  type ServerToClientEvents,
  SOCKET_NAMESPACE,
  SocketRoom,
  type SubscribeAck,
  SubscribeRequest,
} from '@s2t/shared';
import type { Namespace, Socket } from 'socket.io';

/** A TV or phone follows the home page and at most a few tournaments. */
const MAX_ROOMS_PER_SOCKET = 5;

export type LiveNamespace = Namespace<ClientToServerEvents, ServerToClientEvents>;
type LiveSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

/**
 * Public, read-only realtime channel. Clients only choose which rooms to follow;
 * every state change is pushed by LivePublisher after it is committed.
 */
@WebSocketGateway({ namespace: SOCKET_NAMESPACE })
export class LiveGateway {
  @WebSocketServer()
  server!: LiveNamespace;

  @SubscribeMessage(ClientEvent.subscribe)
  async subscribe(
    @ConnectedSocket() client: LiveSocket,
    @MessageBody() body: unknown,
  ): Promise<SubscribeAck> {
    const room = roomFor(body);
    if (!room) return { ok: false, error: 'INVALID_ROOM' };
    const joined = [...client.rooms].filter((r) => r !== client.id);
    if (!joined.includes(room) && joined.length >= MAX_ROOMS_PER_SOCKET) {
      return { ok: false, error: 'TOO_MANY_ROOMS' };
    }
    await client.join(room);
    return { ok: true };
  }

  @SubscribeMessage(ClientEvent.unsubscribe)
  async unsubscribe(
    @ConnectedSocket() client: LiveSocket,
    @MessageBody() body: unknown,
  ): Promise<SubscribeAck> {
    const room = roomFor(body);
    if (!room) return { ok: false, error: 'INVALID_ROOM' };
    await client.leave(room);
    return { ok: true };
  }
}

function roomFor(body: unknown): string | null {
  const parsed = SubscribeRequest.safeParse(body);
  if (!parsed.success) return null;
  const request = parsed.data;
  if ('home' in request) return SocketRoom.home();
  if ('chargeId' in request) return SocketRoom.charge(request.chargeId);
  return SocketRoom.tournament(request.tournamentId);
}
