import { describe, expect, it } from 'vitest';
import { expectDomainError } from '../test-utils.js';
import { buildPrizePool, drawPrizeWinner, personKey } from './prize-pool.js';

describe('personKey', () => {
  it('ignores case, accents and extra spaces', () => {
    expect(personKey('  José   da SILVA ')).toBe('jose da silva');
    expect(personKey('Joao Conceição')).toBe(personKey('JOÃO conceicao'));
  });
});

describe('buildPrizePool', () => {
  it('puts a player in two divisions in the pot once', () => {
    const pool = buildPrizePool([
      { id: 'p1', name: 'Ana Souza' },
      { id: 'p2', name: 'Bruno Lima' },
      { id: 'p3', name: 'ana  souza' },
      { id: 'p4', name: 'Bruno Lima' },
    ]);
    expect(pool).toEqual([
      { key: 'ana souza', playerId: 'p1', name: 'Ana Souza' },
      { key: 'bruno lima', playerId: 'p2', name: 'Bruno Lima' },
    ]);
  });

  it('leaves out people who already won', () => {
    const pool = buildPrizePool(
      [
        { id: 'p1', name: 'Ana Souza' },
        { id: 'p2', name: 'Bruno Lima' },
      ],
      ['ana souza'],
    );
    expect(pool.map((e) => e.name)).toEqual(['Bruno Lima']);
  });

  it('skips blank names', () => {
    expect(buildPrizePool([{ id: 'p1', name: '   ' }])).toEqual([]);
  });
});

describe('drawPrizeWinner', () => {
  const pool = buildPrizePool([
    { id: 'p1', name: 'Ana' },
    { id: 'p2', name: 'Bruno' },
    { id: 'p3', name: 'Carla' },
  ]);

  it('returns the entry at the random index', () => {
    const sizes: number[] = [];
    const winner = drawPrizeWinner(pool, (size) => {
      sizes.push(size);
      return 2;
    });
    expect(winner.name).toBe('Carla');
    expect(sizes).toEqual([3]);
  });

  it('fails on an empty pot', () => {
    expectDomainError(() => drawPrizeWinner([], () => 0), 'PRIZE_POOL_EMPTY');
  });

  it('rejects an index out of range', () => {
    expect(() => drawPrizeWinner(pool, () => 3)).toThrow(RangeError);
    expect(() => drawPrizeWinner(pool, () => 0.5)).toThrow(RangeError);
  });
});
