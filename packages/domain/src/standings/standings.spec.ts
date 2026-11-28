import { describe, expect, it } from 'vitest';
import { computeStandings, resolveHeadToHead, type StandingsMatch } from './standings.js';

/** Single-set match helper: first team listed wins `w`-`l`. */
const win = (winner: string, loser: string, w = 21, l = 15): StandingsMatch => ({
  teamAId: winner,
  teamBId: loser,
  sets: [{ a: w, b: l }],
  winner: 'A',
});

const order = (rows: { teamId: string }[]) => rows.map((r) => r.teamId);

describe('computeStandings', () => {
  it('ranks by wins first', () => {
    const rows = computeStandings(
      ['A', 'B', 'C'],
      [win('A', 'B', 21, 19), win('A', 'C', 21, 19), win('B', 'C', 21, 19)],
    );
    expect(order(rows)).toEqual(['A', 'B', 'C']);
    expect(rows[0]).toMatchObject({
      rank: 1,
      played: 2,
      wins: 2,
      losses: 0,
      setsWon: 2,
      setsLost: 0,
      pointsFor: 42,
      pointsAgainst: 38,
      tiedByDraw: false,
    });
  });

  it('breaks equal wins by point ratio', () => {
    // A, B, C each win once; ratios differ.
    const rows = computeStandings(
      ['A', 'B', 'C'],
      [win('A', 'B', 21, 5), win('B', 'C', 21, 19), win('C', 'A', 21, 19)],
    );
    // A: 40/26, B: 26/40, C: 40/40
    expect(order(rows)).toEqual(['A', 'C', 'B']);
  });

  it('uses head-to-head when wins and ratio are equal (2 teams)', () => {
    // A and B: 2 wins, 61/50 each; A beat B. C and D: 1 win, separated by ratio.
    const rows = computeStandings(
      ['D', 'C', 'B', 'A'],
      [
        win('A', 'B', 21, 19),
        win('C', 'A', 21, 19),
        win('A', 'D', 21, 10),
        win('B', 'C', 21, 19),
        win('B', 'D', 21, 10),
        win('D', 'C', 21, 10),
      ],
    );
    expect(rows.find((r) => r.teamId === 'A')).toMatchObject({ pointsFor: 61, pointsAgainst: 50 });
    expect(rows.find((r) => r.teamId === 'B')).toMatchObject({ pointsFor: 61, pointsAgainst: 50 });
    expect(order(rows)).toEqual(['A', 'B', 'C', 'D']);
    expect(rows.every((r) => !r.tiedByDraw)).toBe(true);
  });

  it('falls back to draw on a perfect cycle and flags the teams', () => {
    const matches = [win('X', 'Y', 21, 19), win('Y', 'Z', 21, 19), win('Z', 'X', 21, 19)];
    const rows = computeStandings(['Z', 'Y', 'X'], matches);
    expect(order(rows)).toEqual(['X', 'Y', 'Z']); // id order until the admin draws
    expect(rows.every((r) => r.tiedByDraw)).toBe(true);
  });

  it('applies the persisted draw order without flagging', () => {
    const matches = [win('X', 'Y', 21, 19), win('Y', 'Z', 21, 19), win('Z', 'X', 21, 19)];
    const rows = computeStandings(['X', 'Y', 'Z'], matches, { drawOrder: ['Z', 'X', 'Y'] });
    expect(order(rows)).toEqual(['Z', 'X', 'Y']);
    expect(rows.every((r) => !r.tiedByDraw)).toBe(true);
  });

  it('flags only teams missing from a partial draw order', () => {
    const matches = [win('X', 'Y', 21, 19), win('Y', 'Z', 21, 19), win('Z', 'X', 21, 19)];
    const rows = computeStandings(['X', 'Y', 'Z'], matches, { drawOrder: ['Z'] });
    expect(order(rows)).toEqual(['Z', 'X', 'Y']);
    expect(rows.every((r) => r.tiedByDraw)).toBe(true);
  });

  it('treats a team with no points conceded as infinite ratio', () => {
    // P and Q: 1 win each. P conceded 0 (infinite), Q 25/23.
    const rows = computeStandings(['Q', 'P', 'R'], [win('P', 'R', 21, 0), win('Q', 'R', 25, 23)]);
    expect(order(rows)).toEqual(['P', 'Q', 'R']);
  });

  it('two infinite ratios are equal and go to head-to-head/draw', () => {
    const rows = computeStandings(
      ['Q', 'P', 'R', 'S'],
      [win('P', 'R', 21, 0), win('Q', 'S', 21, 0), win('R', 'S', 21, 19), win('S', 'R', 21, 19)],
    );
    expect(order(rows).slice(0, 2)).toEqual(['P', 'Q']);
    expect(rows[0]!.tiedByDraw).toBe(true);
  });

  it('ignores matches against teams outside the group', () => {
    const rows = computeStandings(['A', 'B'], [win('A', 'B'), win('B', 'OUT'), win('OUT', 'A')]);
    expect(rows.map((r) => r.played)).toEqual([1, 1]);
  });

  it('handles teams that have not played (all tied)', () => {
    const rows = computeStandings(['B', 'A'], []);
    expect(order(rows)).toEqual(['A', 'B']);
    expect(rows.every((r) => r.tiedByDraw && r.played === 0)).toBe(true);
  });

  it('counts sets and points over multiple sets', () => {
    const match: StandingsMatch = {
      teamAId: 'A',
      teamBId: 'B',
      sets: [
        { a: 21, b: 18 },
        { a: 17, b: 21 },
        { a: 15, b: 12 },
      ],
      winner: 'A',
    };
    const [first, second] = computeStandings(['A', 'B'], [match]);
    expect(first).toMatchObject({ teamId: 'A', setsWon: 2, setsLost: 1, pointsFor: 53 });
    expect(second).toMatchObject({ teamId: 'B', setsWon: 1, setsLost: 2, pointsAgainst: 53 });
  });

  it('respects winner B', () => {
    const rows = computeStandings(
      ['A', 'B'],
      [{ teamAId: 'A', teamBId: 'B', sets: [{ a: 10, b: 21 }], winner: 'B' }],
    );
    expect(order(rows)).toEqual(['B', 'A']);
  });
});

describe('resolveHeadToHead', () => {
  it('restarts the mini-table among remaining teams after one is separated', () => {
    // W beats everyone; X, Y, Z form a perfect cycle among themselves.
    // Their W matches have different scores: counting them would rank Y > Z > X,
    // but CBV restarts among X, Y, Z only, so they stay tied and go to draw.
    const matches = [
      win('W', 'X', 21, 5),
      win('W', 'Y', 21, 18),
      win('W', 'Z', 21, 10),
      win('X', 'Y', 21, 19),
      win('Y', 'Z', 21, 19),
      win('Z', 'X', 21, 19),
    ];
    const drawn = new Set<string>();
    const result = resolveHeadToHead(['X', 'Y', 'Z', 'W'], matches, {}, drawn);
    expect(result).toEqual(['W', 'X', 'Y', 'Z']);
    expect([...drawn].sort()).toEqual(['X', 'Y', 'Z']);
  });

  it('separates a 3-way tie by mini-table ratio, then 2-way by direct match', () => {
    // Mini-table among X, Y, Z only (all 1 win):
    // X: 50/57, Z: 50/61, Y: 46/61 → X, Z, Y
    const matches = [
      win('X', 'Y', 21, 15),
      win('Y', 'Z', 21, 19),
      win('Z', 'X', 21, 19),
      win('W', 'X', 21, 10),
      win('W', 'Y', 21, 10),
      win('W', 'Z', 21, 10),
    ];
    expect(resolveHeadToHead(['Y', 'Z', 'X'], matches)).toEqual(['X', 'Z', 'Y']);
  });
});
