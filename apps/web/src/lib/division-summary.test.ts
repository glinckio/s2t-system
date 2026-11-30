import { describe, expect, it } from 'vitest';
import { describeFormat } from './division-summary';

describe('describeFormat', () => {
  it('explains groups and the knockout entry round', () => {
    expect(describeFormat({ groupCount: 2, qualifiersPerGroup: 2, teams: 8 })).toEqual([
      '8 times → 2 grupos de 4.',
      'Os 2 melhores de cada grupo avançam: 4 times começam na Semifinal.',
    ]);
  });

  it('shows uneven groups and byes', () => {
    expect(describeFormat({ groupCount: 3, qualifiersPerGroup: 2, teams: 10 })).toEqual([
      '10 times → 3 grupos de 3 a 4.',
      'Os 2 melhores de cada grupo avançam: 6 times começam nas Quartas de final.',
      '2 times passam direto (folga) das Quartas de final.',
    ]);
  });

  it('uses an example when the teams are not known yet', () => {
    expect(describeFormat({ groupCount: 1, qualifiersPerGroup: 0 })).toEqual([
      'Exemplo: com 4 times → 1 grupo de 4.',
      'Sem mata-mata: todos jogam contra todos e o 1º do grupo é o campeão.',
    ]);
  });

  it('flags formats that make no sense', () => {
    expect(describeFormat({ groupCount: 2, qualifiersPerGroup: 0, teams: 8 })[1]).toContain(
      'mais de um campeão',
    );
    expect(describeFormat({ groupCount: 1, qualifiersPerGroup: 1, teams: 4 })[1]).toContain(
      'pelo menos 2 times',
    );
    expect(describeFormat({ groupCount: 2, qualifiersPerGroup: 4, teams: 8 })).toContain(
      'Atenção: todos os times do grupo avançam — a fase de grupos não elimina ninguém.',
    );
    expect(describeFormat({ groupCount: 0, qualifiersPerGroup: 0 })).toEqual([]);
  });
});
