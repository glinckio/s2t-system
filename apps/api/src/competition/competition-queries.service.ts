import { Injectable } from '@nestjs/common';
import { notFound } from '../common/app-exception.js';
import type { RequestUser } from '../common/decorators.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { computeDivisionStandings } from './standings.service.js';

/** Fields every client needs to render a match card (no contact data). */
export const matchViewSelect = {
  id: true,
  divisionId: true,
  stage: true,
  groupId: true,
  round: true,
  position: true,
  teamAId: true,
  teamBId: true,
  teamASourceLabel: true,
  teamBSourceLabel: true,
  courtId: true,
  scheduledAt: true,
  status: true,
  sets: true,
  winnerId: true,
  startedAt: true,
  finishedAt: true,
  version: true,
} satisfies Prisma.MatchSelect;

export type MatchView = Prisma.MatchGetPayload<{ select: typeof matchViewSelect }>;

const matchOrder: Prisma.MatchOrderByWithRelationInput[] = [
  { scheduledAt: { sort: 'asc', nulls: 'last' } },
  { stage: 'asc' },
  { round: 'desc' },
  { position: 'asc' },
];

@Injectable()
export class CompetitionQueriesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Groups with live standings + every match of the division. */
  async division(divisionId: string) {
    const exists = await this.prisma.division.count({ where: { id: divisionId } });
    if (!exists) throw notFound('division');
    const [groups, matches] = await Promise.all([
      computeDivisionStandings(this.prisma, divisionId),
      this.prisma.match.findMany({
        where: { divisionId },
        orderBy: [{ stage: 'asc' }, { round: 'desc' }, { position: 'asc' }],
        select: matchViewSelect,
      }),
    ]);
    return { groups, matches };
  }

  tournamentMatches(tournamentId: string) {
    return this.prisma.match.findMany({
      where: { division: { tournamentId } },
      orderBy: matchOrder,
      select: matchViewSelect,
    });
  }

  /** Open matches of in-progress tournaments; scorekeepers see their courts (or unassigned ones). */
  scorekeeperMatches(user: RequestUser) {
    return this.prisma.match.findMany({
      where: {
        status: { in: ['SCHEDULED', 'IN_PROGRESS'] },
        teamAId: { not: null },
        teamBId: { not: null },
        division: { tournament: { status: 'IN_PROGRESS' } },
        ...(user.role === 'SCOREKEEPER'
          ? {
              OR: [
                { court: { scorekeeperId: user.id } },
                { court: { scorekeeperId: null } },
                { courtId: null },
              ],
            }
          : {}),
      },
      orderBy: matchOrder,
      select: {
        ...matchViewSelect,
        court: { select: { id: true, name: true } },
        teamA: { select: { id: true, name: true } },
        teamB: { select: { id: true, name: true } },
        division: { select: { modality: true, category: true } },
      },
    });
  }

  /** Everything the scoring screen needs in one request. */
  async scorekeeperMatch(matchId: string) {
    const teamSelect = {
      id: true,
      name: true,
      crestUrl: true,
      players: {
        orderBy: { sortOrder: 'asc' },
        select: { player: { select: { id: true, name: true, photoUrl: true } } },
      },
    } satisfies Prisma.TeamSelect;
    const row = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: {
        ...matchViewSelect,
        _count: { select: { rallies: true } },
        court: { select: { id: true, name: true, scorekeeperId: true } },
        teamA: { select: teamSelect },
        teamB: { select: teamSelect },
        division: {
          select: {
            modality: true,
            category: true,
            rules: true,
            tournament: { select: { id: true, name: true, status: true } },
          },
        },
      },
    });
    if (!row) throw notFound('match');
    const { _count, ...match } = row;
    return { ...match, rallyCount: _count.rallies };
  }

  async match(matchId: string) {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: {
        ...matchViewSelect,
        _count: { select: { rallies: true } },
        audits: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            action: true,
            before: true,
            after: true,
            reason: true,
            createdAt: true,
            user: { select: { id: true, name: true } },
          },
        },
      },
    });
    if (!match) throw notFound('match');
    return match;
  }
}
