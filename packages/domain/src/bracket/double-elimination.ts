import { ErrorCode } from '@s2t/shared';
import { DomainError } from '../errors/domain-error.js';
import type { Side } from '../scoring/types.js';
import { buildFirstRound, type Seeded } from './bracket.js';
import type { SlotSource } from './knockout.js';

export type EliminationBracket = 'WINNERS' | 'LOSERS' | 'GRAND_FINAL';

/** Where the winner or the loser of a match goes next. */
export interface SlotTarget {
  key: string;
  side: Side;
}

export interface PlannedEliminationMatch {
  /** Stable id inside the plan, used to wire `winnerTo` / `loserTo`. */
  key: string;
  bracket: EliminationBracket;
  /** Winners: round size (8 = quarterfinal… 2 = final). Losers: round number 1..n. Grand final: 1. */
  round: number;
  position: number;
  teamAId: string | null;
  teamBId: string | null;
  sourceA: SlotSource;
  sourceB: SlotSource;
  /** Null after the grand final. */
  winnerTo: SlotTarget | null;
  /** Winners bracket only: the loser drops to the losers bracket (null = eliminated). */
  loserTo: SlotTarget | null;
}

type Flow =
  | { kind: 'team'; teamId: string; source: SlotSource }
  | { kind: 'empty' }
  | { kind: 'winner'; key: string }
  | { kind: 'loser'; key: string };

interface Node {
  key: string;
  bracket: EliminationBracket;
  round: number;
  position: number;
  a: Flow;
  b: Flow;
  winnerTo: SlotTarget | null;
  loserTo: SlotTarget | null;
}

const EMPTY: Flow = { kind: 'empty' };
const sideOf = (index: number): Side => (index % 2 === 0 ? 'A' : 'B');
const winnersKey = (round: number, position: number) => `W${round}-${position}`;
const losersKey = (round: number, position: number) => `L${round}-${position}`;
const GRAND_FINAL = 'GF';

/**
 * Double elimination for `seeded` teams (seed order). Losing once drops a team to the
 * losers bracket; losing twice eliminates it. The winners-bracket champion meets the
 * losers-bracket champion in a single grand final.
 *
 * Losers bracket for a winners bracket of size N (rounds N, N/2 … 2):
 * - round 1: losers of the first winners round, paired;
 * - even rounds ("drop" rounds): survivors face the losers of the next winners round,
 *   in reversed order every other drop to avoid immediate rematches;
 * - odd rounds: survivors play each other;
 * - the last round faces the loser of the winners final.
 *
 * Byes (missing teams) are resolved statically: a match with one empty side does not
 * exist — the other side goes straight to the next match, in either bracket.
 */
export function planDoubleElimination(seeded: readonly Seeded[]): PlannedEliminationMatch[] {
  if (seeded.length < 3) {
    throw new DomainError(ErrorCode.BRACKET_NOT_ENOUGH_QUALIFIERS, {
      count: seeded.length,
      min: 3,
    });
  }
  const first = buildFirstRound(seeded);
  const size = first.size;
  const nodes = new Map<string, Node>();
  const order: Node[] = [];
  const add = (node: Node) => {
    nodes.set(node.key, node);
    order.push(node);
  };

  // ── Winners bracket (same shape as single elimination) ──
  first.pairs.forEach((pair, position) => {
    add({
      key: winnersKey(size, position),
      bracket: 'WINNERS',
      round: size,
      position,
      a: { kind: 'team', teamId: pair.a.teamId, source: pair.a.source },
      b: pair.b ? { kind: 'team', teamId: pair.b.teamId, source: pair.b.source } : EMPTY,
      winnerTo: null,
      loserTo: null,
    });
  });
  for (let round = size / 2; round >= 2; round /= 2) {
    for (let position = 0; position < round / 2; position++) {
      add({
        key: winnersKey(round, position),
        bracket: 'WINNERS',
        round,
        position,
        a: { kind: 'winner', key: winnersKey(round * 2, position * 2) },
        b: { kind: 'winner', key: winnersKey(round * 2, position * 2 + 1) },
        winnerTo: null,
        loserTo: null,
      });
    }
  }
  for (const node of order) {
    node.winnerTo =
      node.round > 2
        ? {
            key: winnersKey(node.round / 2, Math.floor(node.position / 2)),
            side: sideOf(node.position),
          }
        : { key: GRAND_FINAL, side: 'A' };
  }

  // ── Losers bracket ──
  const winnersRounds: number[] = [];
  for (let round = size; round >= 2; round /= 2) winnersRounds.push(round);
  const losersRounds = 2 * (winnersRounds.length - 1);

  let count = size / 4;
  for (let j = 1; j <= losersRounds; j++) {
    if (j > 1 && j % 2 === 1) count /= 2;
    const dropRound = j % 2 === 0 ? winnersRounds[j / 2]! : null;
    const reversed = j % 4 === 2;
    for (let position = 0; position < count; position++) {
      let a: Flow;
      let b: Flow;
      if (j === 1) {
        a = { kind: 'loser', key: winnersKey(size, position * 2) };
        b = { kind: 'loser', key: winnersKey(size, position * 2 + 1) };
      } else if (dropRound !== null) {
        const from = reversed ? count - 1 - position : position;
        a = { kind: 'winner', key: losersKey(j - 1, position) };
        b = { kind: 'loser', key: winnersKey(dropRound, from) };
        nodes.get(winnersKey(dropRound, from))!.loserTo = {
          key: losersKey(j, position),
          side: 'B',
        };
      } else {
        a = { kind: 'winner', key: losersKey(j - 1, position * 2) };
        b = { kind: 'winner', key: losersKey(j - 1, position * 2 + 1) };
      }
      add({
        key: losersKey(j, position),
        bracket: 'LOSERS',
        round: j,
        position,
        a,
        b,
        winnerTo:
          j === losersRounds
            ? { key: GRAND_FINAL, side: 'B' }
            : j % 2 === 1
              ? { key: losersKey(j + 1, position), side: 'A' }
              : { key: losersKey(j + 1, Math.floor(position / 2)), side: sideOf(position) },
        loserTo: null,
      });
    }
  }
  for (let position = 0; position < size / 2; position++) {
    nodes.get(winnersKey(size, position))!.loserTo = {
      key: losersKey(1, Math.floor(position / 2)),
      side: sideOf(position),
    };
  }

  // ── Grand final ──
  add({
    key: GRAND_FINAL,
    bracket: 'GRAND_FINAL',
    round: 1,
    position: 0,
    a: { kind: 'winner', key: winnersKey(2, 0) },
    b: { kind: 'winner', key: losersKey(losersRounds, 0) },
    winnerTo: null,
    loserTo: null,
  });

  return resolveByes(nodes, order);
}

/**
 * Drops matches that have an empty side (byes) and re-wires everything around them:
 * the remaining side flows to where the dropped match's winner would have gone.
 */
function resolveByes(nodes: Map<string, Node>, order: readonly Node[]): PlannedEliminationMatch[] {
  const removed = new Map<string, Flow>(); // key → what flows out as "winner"

  const resolve = (flow: Flow): Flow => {
    if (flow.kind === 'winner' && removed.has(flow.key)) return removed.get(flow.key)!;
    if (flow.kind === 'loser' && removed.has(flow.key)) return EMPTY; // a bye has no loser
    return flow;
  };

  for (const node of order) {
    node.a = resolve(node.a);
    node.b = resolve(node.b);
    if (node.a.kind === 'empty') removed.set(node.key, node.b);
    else if (node.b.kind === 'empty') removed.set(node.key, node.a);
  }

  // Follow dropped matches to the first real destination.
  const land = (target: SlotTarget | null): SlotTarget | null => {
    let current = target;
    while (current && removed.has(current.key)) {
      current = nodes.get(current.key)!.winnerTo;
    }
    return current;
  };

  // Byes can empty whole losers rounds: number the remaining ones 1, 2, 3… for display.
  const losersRounds = [
    ...new Set(
      order.filter((n) => n.bracket === 'LOSERS' && !removed.has(n.key)).map((n) => n.round),
    ),
  ].sort((a, b) => a - b);
  const displayRound = (node: Node) =>
    node.bracket === 'LOSERS' ? losersRounds.indexOf(node.round) + 1 : node.round;

  const sourceOf = (flow: Flow): SlotSource => {
    switch (flow.kind) {
      case 'team':
        return flow.source;
      case 'winner': {
        const from = nodes.get(flow.key)!;
        return from.bracket === 'LOSERS'
          ? { kind: 'LOSERS_WINNER', round: displayRound(from), position: from.position }
          : { kind: 'WINNER', round: from.round, position: from.position };
      }
      case 'loser': {
        const from = nodes.get(flow.key)!;
        return { kind: 'LOSER', round: from.round, position: from.position };
      }
      case 'empty':
        throw new Error('empty slots never reach a real match');
    }
  };

  return order
    .filter((node) => !removed.has(node.key))
    .map((node) => ({
      key: node.key,
      bracket: node.bracket,
      round: displayRound(node),
      position: node.position,
      teamAId: node.a.kind === 'team' ? node.a.teamId : null,
      teamBId: node.b.kind === 'team' ? node.b.teamId : null,
      sourceA: sourceOf(node.a),
      sourceB: sourceOf(node.b),
      winnerTo: land(node.winnerTo),
      loserTo: land(node.loserTo),
    }));
}
