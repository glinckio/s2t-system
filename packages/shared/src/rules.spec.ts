import { describe, expect, it } from 'vitest';
import { DivisionRules, MatchRules } from './rules.js';

describe('MatchRules', () => {
  it('defaults setPoints to 21', () => {
    expect(MatchRules.parse({ bestOf: 3, tieBreakPoints: 15 }).setPoints).toBe(21);
  });

  it('rejects even bestOf', () => {
    expect(MatchRules.safeParse({ bestOf: 2, tieBreakPoints: 15 }).success).toBe(false);
  });
});

describe('DivisionRules', () => {
  const match = { bestOf: 1, tieBreakPoints: 21 } as const;

  it('accepts a round robin with defaults', () => {
    const parsed = DivisionRules.parse({
      format: 'ROUND_ROBIN',
      maxTeams: 6,
      groupMatchRules: match,
    });
    expect(parsed.maxReserves).toBe(0);
    expect(parsed.estimatedMatchMinutes).toBe(40);
  });

  it('requires groups and bracket rules for groups + knockout', () => {
    expect(
      DivisionRules.safeParse({ format: 'GROUPS_KNOCKOUT', maxTeams: 12, groupMatchRules: match })
        .success,
    ).toBe(false);
    expect(
      DivisionRules.safeParse({
        format: 'GROUPS_KNOCKOUT',
        maxTeams: 12,
        groupStage: { groupCount: 3, qualifiers: 8 },
        groupMatchRules: match,
        knockoutMatchRules: match,
      }).success,
    ).toBe(true);
  });

  it('requires bracket rules for single elimination', () => {
    expect(
      DivisionRules.safeParse({ format: 'SINGLE_ELIMINATION', maxTeams: 8, groupMatchRules: match })
        .success,
    ).toBe(false);
  });

  it('needs at least 2 qualifiers', () => {
    expect(
      DivisionRules.safeParse({
        format: 'GROUPS_KNOCKOUT',
        maxTeams: 8,
        groupStage: { groupCount: 1, qualifiers: 1 },
        groupMatchRules: match,
        knockoutMatchRules: match,
      }).success,
    ).toBe(false);
  });

  it('cannot qualify more teams than spots', () => {
    expect(
      DivisionRules.safeParse({
        format: 'GROUPS_KNOCKOUT',
        maxTeams: 6,
        groupStage: { groupCount: 2, qualifiers: 8 },
        groupMatchRules: match,
        knockoutMatchRules: match,
      }).success,
    ).toBe(false);
  });
});
