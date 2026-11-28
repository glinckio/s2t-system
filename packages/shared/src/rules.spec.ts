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
  const base = {
    groupStage: { groupCount: 2, qualifiersPerGroup: 0 },
    groupMatchRules: { bestOf: 1, tieBreakPoints: 21 },
  };

  it('accepts group-only division with defaults', () => {
    const parsed = DivisionRules.parse(base);
    expect(parsed.maxReserves).toBe(0);
    expect(parsed.estimatedMatchMinutes).toBe(40);
  });

  it('requires knockout rules when teams qualify', () => {
    const result = DivisionRules.safeParse({
      ...base,
      groupStage: { groupCount: 2, qualifiersPerGroup: 2 },
    });
    expect(result.success).toBe(false);
  });
});
