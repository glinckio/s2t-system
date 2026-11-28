import { Injectable } from '@nestjs/common';
import { computeStandings, type StandingRow } from '@s2t/domain';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Db } from './division-context.js';
import { toStandingsMatch } from './match-mapping.js';

export interface GroupStandings {
  groupId: string;
  name: string;
  sortOrder: number;
  teamIds: string[];
  rows: StandingRow[];
}

/**
 * Standings are always recomputed from closed matches (never stored incrementally),
 * so a corrected score can never leave the table inconsistent.
 */
@Injectable()
export class StandingsService {
  constructor(private readonly prisma: PrismaService) {}

  forDivision(divisionId: string, db: Db = this.prisma): Promise<GroupStandings[]> {
    return computeDivisionStandings(db, divisionId);
  }
}

export async function computeDivisionStandings(
  db: Db,
  divisionId: string,
): Promise<GroupStandings[]> {
  const division = await db.division.findUnique({
    where: { id: divisionId },
    select: {
      drawOrder: true,
      groups: {
        orderBy: { sortOrder: 'asc' },
        select: {
          id: true,
          name: true,
          sortOrder: true,
          teams: { select: { teamId: true } },
          matches: {
            where: { stage: 'GROUP' },
            select: { status: true, teamAId: true, teamBId: true, winnerId: true, sets: true },
          },
        },
      },
    },
  });
  if (!division) return [];

  return division.groups.map((group) => {
    const teamIds = group.teams.map((t) => t.teamId);
    const matches = group.matches.map(toStandingsMatch).filter((m) => m !== null);
    return {
      groupId: group.id,
      name: group.name,
      sortOrder: group.sortOrder,
      teamIds,
      rows: computeStandings(teamIds, matches, { drawOrder: division.drawOrder }),
    };
  });
}
