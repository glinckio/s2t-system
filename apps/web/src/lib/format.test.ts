import { describe, expect, it } from 'vitest';
import {
  deadlineParts,
  formatDeadline,
  formatEventDate,
  formatMonth,
  fromDateInput,
  fromDateTimeLocal,
  matchPhaseLabel,
  roundLabel,
  slugify,
  sourceLabel,
  toDateInput,
  toDateTimeLocal,
} from './format';

describe('deadlines (Brazil time)', () => {
  // 2027-02-07T02:59Z = Saturday 06/02 23:59 in São Paulo.
  const iso = '2027-02-07T02:59:00.000Z';

  it('formats in São Paulo, not UTC', () => {
    expect(formatDeadline(iso)).toBe('06/02 às 23:59');
    expect(deadlineParts(iso, new Date('2027-02-01T12:00:00.000Z'))).toEqual({
      day: '06.02',
      weekday: 'sáb',
      time: '23:59',
      daysLeft: 5,
    });
  });

  it('counts calendar days in Brazil', () => {
    // 06/02 22:00 in São Paulo (already 07/02 in UTC) is still the same day.
    expect(deadlineParts(iso, new Date('2027-02-07T01:00:00.000Z')).daysLeft).toBe(0);
    expect(deadlineParts(iso, new Date('2027-02-07T12:00:00.000Z')).daysLeft).toBe(-1);
  });
});

describe('format', () => {
  it('slugifies Portuguese names', () => {
    expect(slugify('Torneio de Verão 2027 — Praia!')).toBe('torneio-de-verao-2027-praia');
    expect(slugify('  Ação  ')).toBe('acao');
  });

  it('labels knockout rounds', () => {
    expect(roundLabel(2)).toBe('Final');
    expect(roundLabel(4)).toBe('Semifinal');
    expect(roundLabel(8)).toBe('Quartas de final');
    expect(roundLabel(64)).toContain('64');
  });

  it('renders bracket sources', () => {
    expect(sourceLabel('G:0:1')).toBe('1º Grupo A');
    expect(sourceLabel('G:2:2')).toBe('2º Grupo C');
    expect(sourceLabel('W:4:1')).toBe('Vencedor Semifinal 2');
    expect(sourceLabel(null)).toBe('A definir');
    expect(sourceLabel('garbage')).toBe('A definir');
  });

  it('round-trips datetime-local values', () => {
    const iso = fromDateTimeLocal('2027-02-13T08:30')!;
    expect(toDateTimeLocal(iso)).toBe('2027-02-13T08:30');
    expect(fromDateTimeLocal('')).toBeNull();
    expect(toDateTimeLocal(null)).toBe('');
  });
});

describe('compareMatches', () => {
  const m = (scheduledAt: string | null, stage: string, round: number, position = 0) => ({
    scheduledAt,
    stage,
    round,
    position,
  });
  it('orders by time, groups before knockout, rounds in play order', async () => {
    const { compareMatches } = await import('./format');
    const list = [
      m(null, 'KNOCKOUT', 2),
      m(null, 'GROUP', 3),
      m(null, 'KNOCKOUT', 4),
      m('2027-02-13T11:00:00Z', 'GROUP', 2),
      m(null, 'GROUP', 1),
      m('2027-02-13T08:00:00Z', 'GROUP', 3),
    ];
    expect([...list].sort(compareMatches)).toEqual([
      m('2027-02-13T08:00:00Z', 'GROUP', 3),
      m('2027-02-13T11:00:00Z', 'GROUP', 2),
      m(null, 'GROUP', 1),
      m(null, 'GROUP', 3),
      m(null, 'KNOCKOUT', 4),
      m(null, 'KNOCKOUT', 2),
    ]);
  });
});

describe('tournament date', () => {
  it('shows the calendar day without shifting to the day before in Brazil', () => {
    expect(formatEventDate('2027-02-13T00:00:00.000Z')).toBe('sábado, 13 de fevereiro de 2027');
    expect(formatEventDate('2027-02-13T00:00:00.000Z', 'short')).toBe('13 de fev. de 2027');
    expect(formatEventDate(null)).toBe('—');
  });

  it('round-trips the date input', () => {
    expect(toDateInput('2027-02-13T00:00:00.000Z')).toBe('2027-02-13');
    expect(toDateInput(null)).toBe('');
    expect(fromDateInput('2027-02-13')).toBe('2027-02-13');
    expect(fromDateInput('')).toBeNull();
  });
});

describe('double elimination labels', () => {
  it('names losers-bracket slots and phases', () => {
    expect(sourceLabel('L:4:1')).toBe('Perdedor Semifinal 2');
    expect(sourceLabel('L:2:0')).toBe('Perdedor Final');
    expect(sourceLabel('W:2:0')).toBe('Vencedor Final');
    expect(sourceLabel('R:3:0')).toBe('Vencedor Repescagem 3.1');
    expect(matchPhaseLabel({ stage: 'LOSERS', round: 2 })).toBe('Repescagem — 2ª rodada');
    expect(matchPhaseLabel({ stage: 'GRAND_FINAL', round: 1 })).toBe('Grande final');
    expect(matchPhaseLabel({ stage: 'KNOCKOUT', round: 4 })).toBe('Semifinal');
    expect(matchPhaseLabel({ stage: 'GROUP', round: 3 })).toBe('Rodada 3');
  });
});

describe('formatMonth', () => {
  it('names the month in pt-BR, capitalized', () => {
    expect(formatMonth('2026-12')).toBe('Dezembro de 2026');
    expect(formatMonth('2027-01')).toBe('Janeiro de 2027');
  });
});
