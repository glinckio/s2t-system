import type { DivisionRules } from '@s2t/shared';
import { describe, expect, it } from 'vitest';
import { describeFormat, rulesSummary } from './division-summary';

describe('describeFormat', () => {
  it('groups + elimination: best 3rd places and total matches', () => {
    // The organizer's example: 3 groups of 4, 8 qualify.
    expect(
      describeFormat({ format: 'GROUPS_KNOCKOUT', groupCount: 3, qualifiers: 8, maxTeams: 12 }),
    ).toEqual([
      'Divisão cheia: 12 times → 3 grupos de 4.',
      'Passam 8: os 2 primeiros de cada grupo + os 2 melhores 3º colocados.',
      'A eliminatória começa nas Quartas de final (chave de 8).',
      'Total: 25 jogos.',
    ]);
  });

  it('groups + elimination: even split, uneven groups and byes', () => {
    expect(
      describeFormat({ format: 'GROUPS_KNOCKOUT', groupCount: 2, qualifiers: 4, maxTeams: 7 }),
    ).toEqual([
      'Divisão cheia: 7 times → 2 grupos de 3 a 4.',
      'Passam 4: os 2 primeiros de cada grupo.',
      'A eliminatória começa na Semifinal (chave de 4).',
      'Total: 12 jogos.',
    ]);
    expect(
      describeFormat({ format: 'GROUPS_KNOCKOUT', groupCount: 3, qualifiers: 6, maxTeams: 9 }),
    ).toContain('2 times passam direto (folga) das Quartas de final.');
  });

  it('describes a full division', () => {
    expect(
      describeFormat({ format: 'GROUPS_KNOCKOUT', groupCount: 2, qualifiers: 4, maxTeams: 8 })[0],
    ).toBe('Divisão cheia: 8 times → 2 grupos de 4.');
    expect(
      describeFormat({ format: 'ROUND_ROBIN', groupCount: 1, qualifiers: 0, maxTeams: 5 }),
    ).toEqual([
      'Divisão cheia: 5 times jogam todos contra todos: cada time faz 4 jogos e o 1º da tabela é o campeão.',
      'Total: 10 jogos.',
    ]);
  });

  it('single elimination: bracket size, byes and matches', () => {
    expect(
      describeFormat({ format: 'SINGLE_ELIMINATION', groupCount: 1, qualifiers: 0, maxTeams: 6 }),
    ).toEqual([
      'Divisão cheia: 6 times numa chave de 8, começando nas Quartas de final.',
      '2 times passam direto (folga) das Quartas de final.',
      'Total: 5 jogos.',
    ]);
  });

  it('double elimination: bracket, losers bracket and 2n − 2 matches', () => {
    expect(
      describeFormat({ format: 'DOUBLE_ELIMINATION', groupCount: 1, qualifiers: 0, maxTeams: 6 }),
    ).toEqual([
      'Divisão cheia: 6 times na chave dos vencedores (chave de 8, começando nas Quartas de final); quem perde vai para a repescagem e só sai com duas derrotas.',
      '2 times passam direto (folga) das Quartas de final.',
      'A grande final é um jogo só: campeão dos vencedores × campeão da repescagem.',
      'Total: 10 jogos.',
    ]);
  });

  it('warns about formats that make no sense', () => {
    const tooMany = describeFormat({
      format: 'GROUPS_KNOCKOUT',
      groupCount: 2,
      qualifiers: 10,
      maxTeams: 8,
    });
    expect(tooMany.at(-1)).toBe('Atenção: passam mais times do que as 8 vagas.');
    expect(
      describeFormat({ format: 'GROUPS_KNOCKOUT', groupCount: 2, qualifiers: 8, maxTeams: 8 }),
    ).toContain('Atenção: todos os times passam — a fase de grupos não elimina ninguém.');
    expect(
      describeFormat({ format: 'GROUPS_KNOCKOUT', groupCount: 4, qualifiers: 2, maxTeams: 16 }),
    ).toContain('Atenção: com menos de 4 classificados, nem todo 1º colocado passa.');
  });
});

describe('rulesSummary', () => {
  const oneSet = { bestOf: 1, setPoints: 21, tieBreakPoints: 15 } as const;
  const bestOf3 = { bestOf: 3, setPoints: 21, tieBreakPoints: 15 } as const;

  it('describes each format in one or two short lines', () => {
    const groups: DivisionRules = {
      format: 'GROUPS_KNOCKOUT',
      maxTeams: 12,
      maxReserves: 0,
      groupStage: { groupCount: 3, qualifiers: 8 },
      groupMatchRules: oneSet,
      knockoutMatchRules: bestOf3,
      estimatedMatchMinutes: 30,
    };
    expect(rulesSummary(groups)).toEqual([
      'Fase de grupos + eliminatória · 3 grupos · passam 8',
      'Fase de grupos: 1 set · Eliminatória: Melhor de 3 sets',
    ]);
    expect(rulesSummary({ ...groups, format: 'ROUND_ROBIN', groupStage: undefined })).toEqual([
      'Pontos corridos (todos contra todos)',
      'Fase de grupos: 1 set',
    ]);
    expect(
      rulesSummary({ ...groups, format: 'SINGLE_ELIMINATION', groupStage: undefined }),
    ).toEqual(['Eliminatória simples', 'Eliminatória: Melhor de 3 sets']);
  });
});
