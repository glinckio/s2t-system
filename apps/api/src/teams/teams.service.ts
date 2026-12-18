import { Injectable } from '@nestjs/common';
import { validateRoster, resolveTeamName } from '@s2t/domain';
import {
  DivisionRules,
  type ChangeTeamStatusRequest,
  type ContactInput,
  type PlayerInput,
  type RegistrationSource,
  type TeamRegistrationStatus,
  type UpdateTeamRequest,
} from '@s2t/shared';
import { conflict, notFound, unprocessable } from '../common/app-exception.js';
import { assertVersionedUpdate, isUniqueViolation } from '../common/prisma-errors.js';
import type { Prisma } from '../generated/prisma/client.js';
import { DomainEventsService } from '../events/domain-events.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';

export interface NewTeam {
  /** Quartet only; a duo is named after its players. */
  name?: string | null | undefined;
  crestUrl?: string | null | undefined;
  seed?: number | null | undefined;
  contact: ContactInput;
  players: PlayerInput[];
  status: TeamRegistrationStatus;
  source: RegistrationSource;
  consentAt?: Date | null;
  termsAcceptedAt?: Date | null;
  confirmedById?: string | null;
}

/** Allowed registration status changes (admin). */
const STATUS_TRANSITIONS: Record<TeamRegistrationStatus, readonly TeamRegistrationStatus[]> = {
  PENDING_PAYMENT: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PENDING_PAYMENT', 'CANCELLED'],
  CANCELLED: ['PENDING_PAYMENT'],
};

const teamInclude = {
  players: { orderBy: { sortOrder: 'asc' }, include: { player: true } },
} satisfies Prisma.TeamInclude;

@Injectable()
export class TeamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly events: DomainEventsService,
  ) {}

  list(divisionId: string, status?: TeamRegistrationStatus) {
    return this.prisma.team.findMany({
      where: { divisionId, ...(status ? { registrationStatus: status } : {}) },
      orderBy: [{ seed: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
      include: teamInclude,
    });
  }

  async get(id: string) {
    const team = await this.prisma.team.findUnique({ where: { id }, include: teamInclude });
    if (!team) throw notFound('team');
    return team;
  }

  async create(divisionId: string, input: NewTeam) {
    const division = await this.loadDivision(divisionId);
    if (division.hasMatches) throw conflict('DIVISION_LOCKED');
    this.validatePlayers(division, input.players);
    this.storage.assertOwnedUrl(input.crestUrl);
    const name = resolveTeamName(division.modality, input.players, input.name);

    const confirmed = input.status === 'CONFIRMED';
    try {
      const team = await this.prisma.$transaction(async (tx) => {
        // Spots: a confirmed team, or a public registration, needs a free spot.
        // Pending teams added by the admin are allowed beyond it (waiting list).
        if (confirmed || input.source === 'PUBLIC_FORM') {
          await assertFreeSpot(tx, divisionId, division.rules.maxTeams);
        }
        return tx.team.create({
          data: {
            divisionId,
            name,
            crestUrl: input.crestUrl ?? null,
            seed: input.seed ?? null,
            registrationStatus: input.status,
            source: input.source,
            contactName: input.contact.name,
            contactPhone: input.contact.phone,
            contactEmail: input.contact.email ?? null,
            consentAt: input.consentAt ?? null,
            termsAcceptedAt: input.termsAcceptedAt ?? null,
            paymentConfirmedAt: confirmed ? new Date() : null,
            paymentConfirmedById: confirmed ? (input.confirmedById ?? null) : null,
            players: { create: toPlayerCreates(input.players) },
          },
          include: teamInclude,
        });
      });
      this.events.publish({ type: 'tournament.updated', tournamentId: division.tournamentId });
      return team;
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict('TEAM_NAME_TAKEN', { name });
      throw error;
    }
  }

  async update(id: string, input: UpdateTeamRequest) {
    const team = await this.prisma.team.findUnique({ where: { id }, select: { divisionId: true } });
    if (!team) throw notFound('team');
    const division = await this.loadDivision(team.divisionId);
    if (input.players) {
      this.validatePlayers(division, input.players);
      // Roster changes after the draw are fine (names/photos), composition rules still apply.
    }
    this.storage.assertOwnedUrl(input.crestUrl);
    if (input.seed !== undefined && division.hasMatches) throw conflict('DIVISION_LOCKED');

    const { version, players, contact, name: inputName, ...fields } = input;
    // A duo's name always follows its players; a quartet keeps its own name.
    const name =
      division.modality === 'DUO'
        ? players
          ? resolveTeamName('DUO', players, null)
          : undefined
        : inputName === undefined
          ? undefined
          : resolveTeamName('QUARTET', [], inputName);
    try {
      await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.team.updateMany({
          where: { id, version },
          data: {
            ...fields,
            ...(name !== undefined ? { name } : {}),
            ...(contact
              ? {
                  contactName: contact.name,
                  contactPhone: contact.phone,
                  contactEmail: contact.email ?? null,
                }
              : {}),
            version: { increment: 1 },
          },
        });
        await assertVersionedUpdate(
          count,
          () => tx.team.findUnique({ where: { id }, select: { version: true } }),
          'team',
        );
        if (players) {
          const old = await tx.teamPlayer.findMany({
            where: { teamId: id },
            select: { playerId: true },
          });
          await tx.teamPlayer.deleteMany({ where: { teamId: id } });
          await tx.player.deleteMany({
            where: { id: { in: old.map((p) => p.playerId) }, teams: { none: {} } },
          });
          await tx.team.update({
            where: { id },
            data: { players: { create: toPlayerCreates(players) } },
          });
        }
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict('TEAM_NAME_TAKEN', { name });
      throw error;
    }
    this.events.publish({ type: 'tournament.updated', tournamentId: division.tournamentId });
    return this.get(id);
  }

  async changeStatus(id: string, input: ChangeTeamStatusRequest, adminId: string) {
    const team = await this.prisma.team.findUnique({
      where: { id },
      select: { registrationStatus: true, divisionId: true },
    });
    if (!team) throw notFound('team');
    const division = await this.loadDivision(team.divisionId);
    // Groups are built from confirmed teams; changing who plays after that breaks the draw.
    if (division.hasMatches) throw conflict('DIVISION_LOCKED');
    if (!STATUS_TRANSITIONS[team.registrationStatus].includes(input.status)) {
      throw conflict('TEAM_INVALID_STATUS_CHANGE', {
        from: team.registrationStatus,
        to: input.status,
      });
    }

    const confirmed = input.status === 'CONFIRMED';
    const count = await this.prisma.$transaction(async (tx) => {
      if (confirmed) await assertFreeSpot(tx, team.divisionId, division.rules.maxTeams);
      const result = await tx.team.updateMany({
        where: { id, version: input.version, registrationStatus: team.registrationStatus },
        data: {
          registrationStatus: input.status,
          paymentConfirmedAt: confirmed ? new Date() : null,
          paymentConfirmedById: confirmed ? adminId : null,
          version: { increment: 1 },
        },
      });
      return result.count;
    });
    await assertVersionedUpdate(
      count,
      () => this.prisma.team.findUnique({ where: { id }, select: { version: true } }),
      'team',
    );
    this.events.publish({ type: 'tournament.updated', tournamentId: division.tournamentId });
    return this.get(id);
  }

  async remove(id: string): Promise<void> {
    const team = await this.prisma.team.findUnique({ where: { id }, select: { divisionId: true } });
    if (!team) throw notFound('team');
    const division = await this.loadDivision(team.divisionId);
    if (division.hasMatches) throw conflict('DIVISION_LOCKED');

    await this.prisma.$transaction(async (tx) => {
      const players = await tx.teamPlayer.findMany({
        where: { teamId: id },
        select: { playerId: true },
      });
      await tx.team.delete({ where: { id } });
      await tx.player.deleteMany({
        where: { id: { in: players.map((p) => p.playerId) }, teams: { none: {} } },
      });
    });
    this.events.publish({ type: 'tournament.updated', tournamentId: division.tournamentId });
  }

  async loadDivision(divisionId: string) {
    const division = await this.prisma.division.findUnique({
      where: { id: divisionId },
      select: {
        id: true,
        tournamentId: true,
        modality: true,
        category: true,
        rules: true,
        _count: { select: { matches: true } },
      },
    });
    if (!division) throw notFound('division');
    const rules = DivisionRules.parse(division.rules);
    return { ...division, rules, hasMatches: division._count.matches > 0 };
  }

  private validatePlayers(
    division: Awaited<ReturnType<TeamsService['loadDivision']>>,
    players: PlayerInput[],
  ): void {
    const errors = validateRoster(
      {
        modality: division.modality,
        category: division.category,
        maxReserves: division.rules.maxReserves,
      },
      players,
    );
    if (errors.length > 0) throw unprocessable(errors[0]!, { errors });
    for (const player of players) this.storage.assertOwnedUrl(player.photoUrl);
  }
}

function toPlayerCreates(players: PlayerInput[]) {
  return players.map((p, sortOrder) => ({
    sortOrder,
    player: { create: { name: p.name, gender: p.gender, photoUrl: p.photoUrl ?? null } },
  }));
}

/**
 * Fails with DIVISION_FULL when the confirmed teams already fill the division. The
 * division row is locked first, so two confirmations racing for the last spot cannot
 * both pass.
 */
export async function assertFreeSpot(
  tx: Prisma.TransactionClient,
  divisionId: string,
  maxTeams: number,
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM divisions WHERE id = ${divisionId}::uuid FOR UPDATE`;
  const confirmed = await tx.team.count({
    where: { divisionId, registrationStatus: 'CONFIRMED' },
  });
  if (confirmed >= maxTeams) throw conflict('DIVISION_FULL', { maxTeams, confirmed });
}
