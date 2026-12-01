import type TestAgent from 'supertest/lib/agent.js';
import {
  contact,
  createTestApp,
  loginAgent,
  resetDatabase,
  type TestContext,
  BANNER_URL,
} from './utils.js';

interface MatchView {
  id: string;
  stage: 'GROUP' | 'KNOCKOUT' | 'LOSERS' | 'GRAND_FINAL';
  groupId: string | null;
  round: number;
  position: number;
  teamAId: string | null;
  teamBId: string | null;
  teamASourceLabel: string | null;
  teamBSourceLabel: string | null;
  status: string;
  sets: { a: number; b: number }[];
  winnerId: string | null;
  version: number;
  courtId: string | null;
  scheduledAt: string | null;
}

interface CompetitionView {
  groups: {
    groupId: string;
    name: string;
    teamIds: string[];
    rows: { teamId: string; rank: number; wins: number; tiedByDraw: boolean }[];
  }[];
  matches: MatchView[];
}

const oneSet = { bestOf: 1, tieBreakPoints: 21 };
/** Groups + knockout: `qualifiers` = total teams that reach the bracket. */
const groupsKnockout = (groupCount: number, qualifiers: number) => ({
  format: 'GROUPS_KNOCKOUT',
  maxTeams: 16,
  groupStage: { groupCount, qualifiers },
  groupMatchRules: oneSet,
  knockoutMatchRules: oneSet,
  estimatedMatchMinutes: 30,
});
const singleElimination = {
  format: 'SINGLE_ELIMINATION',
  maxTeams: 16,
  groupMatchRules: oneSet,
  knockoutMatchRules: oneSet,
};
const roundRobin = { format: 'ROUND_ROBIN', maxTeams: 16, groupMatchRules: oneSet };

describe('Competition flow (e2e)', () => {
  let ctx: TestContext;
  let admin: TestAgent;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(async () => {
    await resetDatabase(ctx.prisma);
    ({ agent: admin } = await loginAgent(ctx));
  });
  afterAll(() => ctx.app.close());

  async function setup(teamCount: number, rules: object) {
    const t = await admin
      .post('/api/tournaments')
      .send({ name: 'Verão', slug: 'verao', postalCode: '88302000', date: '2027-02-13' })
      .expect(201);
    const tournamentId: string = t.body.id;
    const d = await admin
      .post(`/api/tournaments/${tournamentId}/divisions`)
      .send({ bannerUrl: BANNER_URL, modality: 'DUO', category: 'MALE', rules })
      .expect(201);
    const divisionId: string = d.body.id;
    const courts = [];
    for (const name of ['Quadra 1', 'Quadra 2']) {
      courts.push(
        (await admin.post(`/api/tournaments/${tournamentId}/courts`).send({ name }).expect(201))
          .body,
      );
    }
    // strength[i] = teamCount - i: lower index always wins (deterministic standings).
    const teams: { id: string; strength: number }[] = [];
    for (let i = 0; i < teamCount; i++) {
      const res = await admin
        .post(`/api/divisions/${divisionId}/teams`)
        .send({
          name: `Time ${i + 1}`,
          contact,
          confirmed: true,
          players: [
            { name: `J${i}a`, gender: 'MALE' },
            { name: `J${i}b`, gender: 'MALE' },
          ],
        })
        .expect(201);
      teams.push({ id: res.body.id, strength: teamCount - i });
    }
    await status(tournamentId, 'REGISTRATION_OPEN');
    await status(tournamentId, 'REGISTRATION_CLOSED');
    return { tournamentId, divisionId, courts, teams };
  }

  async function status(tournamentId: string, next: string) {
    const current = await admin.get(`/api/tournaments/${tournamentId}`).expect(200);
    return admin
      .post(`/api/tournaments/${tournamentId}/status`)
      .send({ version: current.body.version, status: next })
      .expect(200);
  }

  const competition = async (divisionId: string): Promise<CompetitionView> =>
    (await admin.get(`/api/divisions/${divisionId}/competition`).expect(200)).body;

  const getMatch = async (id: string): Promise<MatchView> =>
    (await admin.get(`/api/matches/${id}`).expect(200)).body;

  /** Stronger team wins 21-(10 + strength difference capped). */
  async function playManual(match: MatchView, strength: Map<string, number>) {
    const aWins = strength.get(match.teamAId!)! > strength.get(match.teamBId!)!;
    const sets = [aWins ? { a: 21, b: 12 } : { a: 12, b: 21 }];
    await admin
      .post(`/api/matches/${match.id}/score`)
      .send({ version: match.version, sets })
      .expect(200);
  }

  it('runs a full tournament: draw → schedule → live scoring → knockout → champion', async () => {
    const { tournamentId, divisionId, courts, teams } = await setup(8, groupsKnockout(2, 4));
    const strength = new Map(teams.map((t) => [t.id, t.strength]));

    // ── Draw ──
    await admin.post(`/api/divisions/${divisionId}/draw`).expect(204);
    await admin.post(`/api/divisions/${divisionId}/draw`).expect(409);
    let comp = await competition(divisionId);
    expect(comp.groups.map((g) => g.teamIds.length)).toEqual([4, 4]);
    expect(comp.matches.filter((m) => m.stage === 'GROUP')).toHaveLength(12);
    expect(new Set(comp.groups.flatMap((g) => g.teamIds)).size).toBe(8);

    // Redo the draw before anything is played.
    await admin.delete(`/api/divisions/${divisionId}/draw`).expect(204);
    await admin.post(`/api/divisions/${divisionId}/draw`).expect(204);
    comp = await competition(divisionId);

    // Teams are locked after the draw.
    const lockedTeam = await admin
      .post(`/api/teams/${teams[0]!.id}/status`)
      .send({ version: 1, status: 'CANCELLED' })
      .expect(409);
    expect(lockedTeam.body.code).toBe('DIVISION_LOCKED');

    // ── Automatic court queues ──
    // The division plays on both courts; the system plans every match (court + projected time).
    const divisions = await admin.get(`/api/tournaments/${tournamentId}/divisions`).expect(200);
    const divisionRow = divisions.body.find((d: { id: string }) => d.id === divisionId);
    await admin
      .patch(`/api/divisions/${divisionId}`)
      .send({ version: divisionRow.version, courtIds: courts.map((c: { id: string }) => c.id) })
      .expect(200);
    comp = await competition(divisionId);
    const group = comp.matches.filter((m) => m.stage === 'GROUP');
    expect(group.every((m) => m.courtId && m.scheduledAt)).toBe(true);
    const byTime = [...group].sort((x, y) => x.scheduledAt!.localeCompare(y.scheduledAt!));
    const at8 = new Date('2027-02-13T08:00:00-03:00').getTime();
    // Two courts → the first two matches start together at 08:00, on different courts.
    expect(byTime.slice(0, 2).map((m) => new Date(m.scheduledAt!).getTime())).toEqual([at8, at8]);
    expect(byTime[0]!.courtId).not.toBe(byTime[1]!.courtId);
    // Nobody plays two matches at the same time.
    for (const slot of new Set(group.map((m) => m.scheduledAt))) {
      const teamsAtOnce = group
        .filter((m) => m.scheduledAt === slot)
        .flatMap((m) => [m.teamAId, m.teamBId]);
      expect(new Set(teamsAtOnce).size).toBe(teamsAtOnce.length);
    }
    // First match of each court.
    const m1 = byTime.find((m) => m.courtId === courts[0].id);
    const m2 = byTime.find((m) => m.courtId === courts[1].id);

    // ── Cannot score before the tournament starts ──
    const early = await admin
      .post(`/api/matches/${m1!.id}/start`)
      .send({ version: m1!.version })
      .expect(409);
    expect(early.body.code).toBe('TOURNAMENT_NOT_IN_PROGRESS');
    await status(tournamentId, 'IN_PROGRESS');

    // ── Live scoring with undo and concurrency ──
    let live = await getMatch(m1!.id);
    live = (
      await admin.post(`/api/matches/${live.id}/start`).send({ version: live.version }).expect(200)
    ).body;
    const stale = await admin
      .post(`/api/matches/${live.id}/points`)
      .send({ version: live.version - 1, side: 'A' })
      .expect(409);
    expect(stale.body.code).toBe('VERSION_CONFLICT');

    const aWins = strength.get(live.teamAId!)! > strength.get(live.teamBId!)!;
    const winnerSide = aWins ? 'A' : 'B';
    const loserSide = aWins ? 'B' : 'A';
    for (let i = 0; i < 5; i++) {
      live = (
        await admin
          .post(`/api/matches/${live.id}/points`)
          .send({ version: live.version, side: loserSide })
          .expect(200)
      ).body;
    }
    live = (
      await admin.post(`/api/matches/${live.id}/undo`).send({ version: live.version }).expect(200)
    ).body;
    expect(live.sets).toEqual([aWins ? { a: 0, b: 4 } : { a: 4, b: 0 }]);
    for (let i = 0; i < 21; i++) {
      live = (
        await admin
          .post(`/api/matches/${live.id}/points`)
          .send({ version: live.version, side: winnerSide })
          .expect(200)
      ).body;
    }
    expect(live.status).toBe('FINISHED');
    expect(live.winnerId).toBe(aWins ? live.teamAId : live.teamBId);
    const afterEnd = await admin
      .post(`/api/matches/${live.id}/points`)
      .send({ version: live.version, side: 'A' })
      .expect(409);
    expect(afterEnd.body.code).toBe('MATCH_ALREADY_FINISHED');

    // Undo the winning point reopens the match; replay it.
    live = (
      await admin.post(`/api/matches/${live.id}/undo`).send({ version: live.version }).expect(200)
    ).body;
    expect(live.status).toBe('IN_PROGRESS');
    live = (
      await admin
        .post(`/api/matches/${live.id}/points`)
        .send({ version: live.version, side: winnerSide })
        .expect(200)
    ).body;
    expect(live.status).toBe('FINISHED');

    // ── Scorekeeper restricted to their court ──
    const { agent: keeper, user: keeperUser } = await loginAgent(ctx, 'SCOREKEEPER');
    const { user: otherKeeper } = await loginAgent(ctx, 'SCOREKEEPER');
    await admin
      .put(`/api/courts/${courts[1].id}`)
      .send({ name: 'Quadra 2', scorekeeperId: otherKeeper.id })
      .expect(200);
    const second = await getMatch(m2!.id);
    const forbidden = await keeper
      .post(`/api/matches/${second.id}/start`)
      .send({ version: second.version })
      .expect(403);
    expect(forbidden.body.code).toBe('MATCH_COURT_FORBIDDEN');
    await admin
      .put(`/api/courts/${courts[1].id}`)
      .send({ name: 'Quadra 2', scorekeeperId: keeperUser.id })
      .expect(200);
    const list = await keeper.get('/api/scorekeeper/matches').expect(200);
    expect(list.body.some((m: MatchView) => m.id === second.id)).toBe(true);
    const keeperWo = await keeper
      .post(`/api/matches/${second.id}/walkover`)
      .send({ version: second.version, winner: 'A' })
      .expect(403);
    expect(keeperWo.body.code).toBe('FORBIDDEN');

    // ── Walkover (admin) on the second match, then the rest by manual score ──
    const woWinner = strength.get(second.teamAId!)! > strength.get(second.teamBId!)! ? 'A' : 'B';
    const wo = await admin
      .post(`/api/matches/${second.id}/walkover`)
      .send({ version: second.version, winner: woWinner, reason: 'Time não compareceu' })
      .expect(200);
    expect(wo.body).toMatchObject({
      status: 'WALKOVER',
      sets: [woWinner === 'A' ? { a: 21, b: 0 } : { a: 0, b: 21 }],
    });

    const earlyKnockout = await admin.post(`/api/divisions/${divisionId}/knockout`).expect(409);
    expect(earlyKnockout.body.code).toBe('GROUP_MATCHES_PENDING');

    comp = await competition(divisionId);
    for (const match of comp.matches.filter((m) => m.status === 'SCHEDULED')) {
      await playManual(match, strength);
    }

    // Manual correction keeps the same winner and is audited.
    const corrected = await getMatch(comp.matches[2]!.id);
    const sameWinnerA = corrected.winnerId === corrected.teamAId;
    await admin
      .post(`/api/matches/${corrected.id}/score`)
      .send({
        version: corrected.version,
        sets: [sameWinnerA ? { a: 23, b: 21 } : { a: 21, b: 23 }],
        reason: 'Placar anotado errado',
      })
      .expect(200);
    const invalidScore = await admin
      .post(`/api/matches/${corrected.id}/score`)
      .send({ version: corrected.version + 1, sets: [{ a: 21, b: 20 }] })
      .expect(422);
    expect(invalidScore.body.code).toBe('SCORE_INVALID_SET');
    const audited = await getMatch(corrected.id);
    expect(
      (audited as unknown as { audits: { action: string; reason: string }[] }).audits[0],
    ).toMatchObject({
      action: 'MANUAL_SCORE',
      reason: 'Placar anotado errado',
    });

    // ── Standings: strongest team of each group first, 3-2-1-0 wins ──
    comp = await competition(divisionId);
    for (const group of comp.groups) {
      expect(group.rows.map((r) => r.wins)).toEqual([3, 2, 1, 0]);
      const expected = [...group.teamIds].sort((a, b) => strength.get(b)! - strength.get(a)!);
      expect(group.rows.map((r) => r.teamId)).toEqual(expected);
    }

    // ── Knockout ──
    await admin.post(`/api/divisions/${divisionId}/knockout`).expect(204);
    await admin.post(`/api/divisions/${divisionId}/knockout`).expect(409);
    comp = await competition(divisionId);
    const semis = comp.matches.filter((m) => m.stage === 'KNOCKOUT' && m.round === 4);
    const final = () => comp.matches.find((m) => m.stage === 'KNOCKOUT' && m.round === 2)!;
    expect(semis).toHaveLength(2);
    expect(final()).toMatchObject({ teamAId: null, teamBId: null });
    // By campaign: the 1st places are seeds 1–2 and face the 2nd places (seed 1 × seed 4).
    for (const semi of semis) {
      expect(semi.teamASourceLabel).toMatch(/^G:\d:1$/);
      expect(semi.teamBSourceLabel).toMatch(/^G:\d:2$/);
    }

    // Stronger team always wins → each semifinal's stronger team reaches the final, in its slot
    // (semi 0 feeds side A, semi 1 feeds side B). The draw is random, so this is not
    // necessarily the two strongest teams overall.
    const stronger = (m: MatchView) =>
      strength.get(m.teamAId!)! > strength.get(m.teamBId!)! ? m.teamAId : m.teamBId;
    const expectedFinalists = semis.map(stronger);
    for (const semi of semis) await playManual(semi, strength);
    comp = await competition(divisionId);
    expect([final().teamAId, final().teamBId]).toEqual(expectedFinalists);
    const strongest = [...teams].sort((a, b) => b.strength - a.strength);

    // Final started → semifinal results are locked.
    let finalMatch = await getMatch(final().id);
    finalMatch = (
      await admin
        .post(`/api/matches/${finalMatch.id}/start`)
        .send({ version: finalMatch.version })
        .expect(200)
    ).body;
    const semi0 = await getMatch(semis[0]!.id);
    const locked = await admin
      .post(`/api/matches/${semi0.id}/reset`)
      .send({ version: semi0.version })
      .expect(409);
    expect(locked.body.code).toBe('MATCH_NEXT_ALREADY_STARTED');

    const finishing = await admin.post(`/api/tournaments/${tournamentId}/status`).send({
      version: (await admin.get(`/api/tournaments/${tournamentId}`)).body.version,
      status: 'FINISHED',
    });
    expect(finishing.status).toBe(422);
    expect(finishing.body.code).toBe('TOURNAMENT_MATCHES_PENDING');

    await playManual(finalMatch, strength);
    expect((await getMatch(finalMatch.id)).winnerId).toBe(strongest[0]!.id);
    await status(tournamentId, 'FINISHED');

    // ── Public snapshot includes standings and matches ──
    await admin.put('/api/settings/featured-tournament').send({ tournamentId }).expect(200);
    const pub = await ctx.http().get('/api/public/featured').expect(200);
    const division = pub.body.tournament.divisions[0];
    expect(division.groups).toHaveLength(2);
    expect(division.matches).toHaveLength(15);
    expect(JSON.stringify(pub.body)).not.toContain('audits');
  });

  it('requires a draw when a 3-way tie decides qualification', async () => {
    const { tournamentId, divisionId } = await setup(3, groupsKnockout(1, 2));
    await admin.post(`/api/divisions/${divisionId}/draw`).expect(204);
    await status(tournamentId, 'IN_PROGRESS');

    // Perfect cycle: every team wins once 21-19 → all criteria tied.
    let comp = await competition(divisionId);
    for (const match of comp.matches) {
      await admin
        .post(`/api/matches/${match.id}/score`)
        .send({ version: match.version, sets: [{ a: 21, b: 19 }] })
        .expect(200);
    }
    comp = await competition(divisionId);
    expect(comp.groups[0]!.rows.every((r) => r.tiedByDraw)).toBe(true);

    const blocked = await admin.post(`/api/divisions/${divisionId}/knockout`).expect(409);
    expect(blocked.body).toMatchObject({
      code: 'STANDINGS_DRAW_REQUIRED',
      details: { groups: ['A'] },
    });

    // Admin records the draw.
    const drawOrder = comp.groups[0]!.teamIds;
    const division = await ctx.prisma.division.findUniqueOrThrow({ where: { id: divisionId } });
    await admin
      .patch(`/api/divisions/${divisionId}`)
      .send({ version: division.version, drawOrder })
      .expect(200);

    comp = await competition(divisionId);
    expect(comp.groups[0]!.rows.map((r) => r.teamId)).toEqual(drawOrder);
    expect(comp.groups[0]!.rows.some((r) => r.tiedByDraw)).toBe(false);

    await admin.post(`/api/divisions/${divisionId}/knockout`).expect(204);
    comp = await competition(divisionId);
    const finalMatch = comp.matches.find((m) => m.stage === 'KNOCKOUT')!;
    expect([finalMatch.teamAId, finalMatch.teamBId]).toEqual([drawOrder[0], drawOrder[1]]);
  });

  it('rejects a draw when there are not enough confirmed teams', async () => {
    const { divisionId } = await setup(3, groupsKnockout(2, 2));
    const res = await admin.post(`/api/divisions/${divisionId}/draw`).expect(422);
    expect(res.body.code).toBe('GROUPS_NOT_ENOUGH_TEAMS');
  });

  async function playAllPending(divisionId: string, strength: Map<string, number>) {
    for (let guard = 0; guard < 20; guard++) {
      const open = (await competition(divisionId)).matches.filter(
        (m) => m.status === 'SCHEDULED' && m.teamAId && m.teamBId,
      );
      if (open.length === 0) return;
      for (const m of open) await playManual(await getMatch(m.id), strength);
    }
  }

  it('single elimination: bracket from confirmed teams, byes to seeds, champion', async () => {
    const { tournamentId, divisionId, teams } = await setup(6, singleElimination);
    await admin.post(`/api/divisions/${divisionId}/draw`).expect(204);
    let comp = await competition(divisionId);
    expect(comp.groups).toHaveLength(0);
    // 6 teams → bracket of 8: 2 quarterfinals + 2 semifinals + final.
    expect(comp.matches.filter((m) => m.round === 8)).toHaveLength(2);
    expect(comp.matches.filter((m) => m.round === 4)).toHaveLength(2);
    expect(comp.matches.filter((m) => m.round === 2)).toHaveLength(1);
    // Two teams go straight to the semifinals (byes).
    const semis = comp.matches.filter((m) => m.round === 4);
    expect(semis.filter((m) => m.teamAId !== null)).toHaveLength(2);
    expect(comp.matches.every((m) => m.stage === 'KNOCKOUT')).toBe(true);

    await status(tournamentId, 'IN_PROGRESS');
    const strength = new Map(teams.map((t) => [t.id, t.strength]));
    await playAllPending(divisionId, strength);
    comp = await competition(divisionId);
    const final = comp.matches.find((m) => m.round === 2)!;
    expect(final.status).toBe('FINISHED');
    // Groups + knockout endpoint is not used by this format.
    const ko = await admin.post(`/api/divisions/${divisionId}/knockout`).expect(422);
    expect(ko.body.code).toBe('KNOCKOUT_NOT_CONFIGURED');
  });

  it('groups + knockout: qualifiers come from the overall table (best 2nd place)', async () => {
    // 9 teams in 3 groups of 3, 4 qualify → the three 1st places + the best 2nd.
    const { tournamentId, divisionId, teams } = await setup(9, groupsKnockout(3, 4));
    await admin.post(`/api/divisions/${divisionId}/draw`).expect(204);
    await status(tournamentId, 'IN_PROGRESS');
    const strength = new Map(teams.map((t) => [t.id, t.strength]));
    await playAllPending(divisionId, strength);

    await admin.post(`/api/divisions/${divisionId}/knockout`).expect(204);
    const comp = await competition(divisionId);
    const semis = comp.matches.filter((m) => m.stage === 'KNOCKOUT' && m.round === 4);
    expect(semis).toHaveLength(2);
    const qualified = semis.flatMap((m) => [m.teamAId, m.teamBId]);
    const firsts = comp.groups.map((g) => g.rows[0]!.teamId);
    expect(qualified.filter((id) => firsts.includes(id!))).toHaveLength(3);
    // The 4th qualifier is a 2nd place, labelled by its group position.
    const labels = semis.flatMap((m) => [m.teamASourceLabel]).filter(Boolean);
    expect(labels.every((l) => l!.startsWith('G:'))).toBe(true);
  });

  it('round robin: one table with everybody, no bracket', async () => {
    const { divisionId } = await setup(5, roundRobin);
    await admin.post(`/api/divisions/${divisionId}/draw`).expect(204);
    const comp = await competition(divisionId);
    expect(comp.groups).toHaveLength(1);
    expect(comp.groups[0]!.teamIds).toHaveLength(5);
    expect(comp.matches).toHaveLength(10); // 5 × 4 / 2
    expect(comp.matches.every((m) => m.stage === 'GROUP')).toBe(true);
  });

  it('rejects more qualifiers than confirmed teams', async () => {
    const { divisionId } = await setup(3, groupsKnockout(1, 4));
    const res = await admin.post(`/api/divisions/${divisionId}/draw`).expect(422);
    expect(res.body.code).toBe('BRACKET_QUALIFIERS_EXCEED_TEAMS');
  });

  it('double elimination: losers drop to the losers bracket, grand final decides', async () => {
    const { tournamentId, divisionId, teams } = await setup(6, {
      ...singleElimination,
      format: 'DOUBLE_ELIMINATION',
    });
    await admin.post(`/api/divisions/${divisionId}/draw`).expect(204);
    let comp = await competition(divisionId);
    // 6 teams → 2n − 2 = 10 matches across three stages.
    expect(comp.matches).toHaveLength(10);
    expect(comp.matches.filter((m) => m.stage === 'GRAND_FINAL')).toHaveLength(1);
    expect(comp.matches.filter((m) => m.stage === 'LOSERS').length).toBeGreaterThan(0);

    await status(tournamentId, 'IN_PROGRESS');
    const strength = new Map(teams.map((t) => [t.id, t.strength]));

    // A first-round winners match: its loser must appear in the losers bracket.
    const opener = comp.matches.find(
      (m) => m.stage === 'KNOCKOUT' && m.round === 8 && m.teamAId && m.teamBId,
    )!;
    await playManual(await getMatch(opener.id), strength);
    const played = await getMatch(opener.id);
    const loser = played.winnerId === played.teamAId ? played.teamBId : played.teamAId;
    comp = await competition(divisionId);
    const dropped = comp.matches.find(
      (m) => m.stage === 'LOSERS' && (m.teamAId === loser || m.teamBId === loser),
    );
    expect(dropped).toBeDefined();

    // Undoing the result takes both teams back out of the next matches.
    await admin
      .post(`/api/matches/${played.id}/reset`)
      .send({ version: played.version })
      .expect(200);
    comp = await competition(divisionId);
    expect(
      comp.matches.some(
        (m) => m.stage !== 'KNOCKOUT' && (m.teamAId === loser || m.teamBId === loser),
      ),
    ).toBe(false);

    await playAllPending(divisionId, strength);
    comp = await competition(divisionId);
    const grandFinal = comp.matches.find((m) => m.stage === 'GRAND_FINAL')!;
    expect(grandFinal.status).toBe('FINISHED');
    // Stronger team always wins → the strongest team (Time 1) is champion.
    const strongest = teams.reduce((a, b) => (a.strength > b.strength ? a : b)).id;
    expect(grandFinal.winnerId).toBe(strongest);
    expect(comp.matches.every((m) => m.status === 'FINISHED')).toBe(true);
  });
});
