import type { MatchRules } from '@s2t/shared';
import { describe, expect, it } from 'vitest';
import {
  conflictDetected,
  displayState,
  enqueuePoint,
  enqueueUndo,
  hasPendingUndo,
  headConfirmed,
  headRejected,
  initialQueue,
  requestFor,
  resolveConflict,
  serverUpdated,
  type ServerMatch,
} from './queue';

const rules: MatchRules = { bestOf: 1, setPoints: 21, tieBreakPoints: 21 };
const server = (over: Partial<ServerMatch> = {}): ServerMatch => ({
  version: 5,
  status: 'IN_PROGRESS',
  sets: [{ a: 3, b: 2 }],
  rallyCount: 5,
  ...over,
});

describe('scoring queue', () => {
  it('shows pending points immediately (optimistic, domain rules)', () => {
    let q = initialQueue(server());
    q = enqueuePoint(q, 'A', 'id-1');
    q = enqueuePoint(q, 'B', 'id-2');
    expect(displayState(q, rules).sets).toEqual([{ a: 4, b: 3 }]);
  });

  it('undo drops an unsent point locally (works offline)', () => {
    let q = initialQueue(server());
    q = enqueuePoint(q, 'A', 'id-1');
    q = enqueueUndo(q);
    expect(q.pending).toEqual([]);
    expect(requestFor(q)).toBeNull();
  });

  it('undo of a confirmed point is queued and targets the last rally', () => {
    let q = initialQueue(server());
    q = enqueueUndo(q);
    expect(hasPendingUndo(q)).toBe(true);
    expect(requestFor(q)).toEqual({ path: 'undo', body: { version: 5, sequence: 5 } });
  });

  it('does not predict points queued after a pending undo', () => {
    let q = initialQueue(server());
    q = enqueueUndo(q);
    q = enqueuePoint(q, 'A', 'id-1');
    expect(displayState(q, rules).sets).toEqual([{ a: 3, b: 2 }]);
  });

  it('sends the head with the confirmed version and moves on when confirmed', () => {
    let q = enqueuePoint(enqueuePoint(initialQueue(server()), 'A', 'id-1'), 'A', 'id-2');
    expect(requestFor(q)).toEqual({
      path: 'points',
      body: { version: 5, side: 'A', clientActionId: 'id-1' },
    });
    q = headConfirmed(q, server({ version: 6, sets: [{ a: 4, b: 2 }], rallyCount: 6 }));
    expect(requestFor(q)?.body).toEqual({ version: 6, side: 'A', clientActionId: 'id-2' });
    // display stays consistent while the second point is in flight
    expect(displayState(q, rules).sets).toEqual([{ a: 5, b: 2 }]);
  });

  it('a retry resends the exact same request (idempotent on the server)', () => {
    const q = enqueuePoint(initialQueue(server()), 'B', 'id-1');
    expect(requestFor(q)).toEqual(requestFor(q));
  });

  it('pauses on conflict and lets the scorekeeper resend or discard', () => {
    let q = enqueuePoint(initialQueue(server()), 'A', 'id-1');
    q = conflictDetected(q, server({ version: 9, sets: [{ a: 3, b: 4 }], rallyCount: 7 }));
    expect(q.conflict).toBe(true);
    expect(requestFor(q)).toBeNull();
    expect(displayState(q, rules).sets).toEqual([{ a: 4, b: 4 }]);

    const resent = resolveConflict(q, 'resend');
    expect(requestFor(resent)?.body).toMatchObject({ version: 9, clientActionId: 'id-1' });
    expect(resolveConflict(q, 'discard').pending).toEqual([]);
  });

  it('drops a head the server rejected for good', () => {
    const q = headRejected(enqueuePoint(initialQueue(server()), 'A', 'id-1'));
    expect(q.pending).toEqual([]);
  });

  it('accepts newer server state only while idle', () => {
    const idle = initialQueue(server());
    const newer = server({ version: 8, sets: [{ a: 10, b: 2 }] });
    expect(serverUpdated(idle, newer).server.version).toBe(8);
    expect(serverUpdated(idle, server({ version: 4 }))).toBe(idle);
    const busy = enqueuePoint(idle, 'A', 'id-1');
    expect(serverUpdated(busy, newer)).toBe(busy);
  });

  it('stops predicting past the end of the match', () => {
    let q = initialQueue(server({ sets: [{ a: 20, b: 10 }] }));
    q = enqueuePoint(q, 'A', 'id-1');
    q = enqueuePoint(q, 'A', 'id-2');
    const state = displayState(q, rules);
    expect(state).toMatchObject({ finished: true, winner: 'A', sets: [{ a: 21, b: 10 }] });
  });
});
