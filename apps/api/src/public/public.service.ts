import { Injectable } from '@nestjs/common';
import { acceptsRegistrations } from '@s2t/domain';
import type { PublicRegistrationRequest } from '@s2t/shared';
import { conflict, notFound } from '../common/app-exception.js';
import { matchViewSelect } from '../competition/competition-queries.service.js';
import { computeDivisionStandings } from '../competition/standings.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CaptchaService } from '../teams/captcha.service.js';
import { TeamsService } from '../teams/teams.service.js';
import { TournamentsService } from '../tournaments/tournaments.service.js';

/**
 * Public view of a tournament. Never exposes contact data or pending registrations:
 * only CONFIRMED teams are listed (business rule: paid teams are the ones that play).
 */
const publicTournamentSelect = {
  id: true,
  slug: true,
  name: true,
  description: true,
  location: true,
  postalCode: true,
  addressStreet: true,
  addressNumber: true,
  addressDistrict: true,
  addressCity: true,
  addressState: true,
  date: true,
  registrationDeadline: true,
  paymentDeadline: true,
  rulebookUrl: true,
  status: true,
  version: true,
  courts: { orderBy: { sortOrder: 'asc' }, select: { id: true, name: true, sortOrder: true } },
  divisions: {
    orderBy: { sortOrder: 'asc' },
    select: {
      id: true,
      modality: true,
      category: true,
      rules: true,
      bannerUrl: true,
      entryFeeCents: true,
      sortOrder: true,
      teams: {
        where: { registrationStatus: 'CONFIRMED' },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          crestUrl: true,
          players: {
            orderBy: { sortOrder: 'asc' },
            select: { player: { select: { id: true, name: true, photoUrl: true } } },
          },
        },
      },
    },
  },
} satisfies Prisma.TournamentSelect;

@Injectable()
export class PublicService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tournaments: TournamentsService,
    private readonly teams: TeamsService,
    private readonly captcha: CaptchaService,
  ) {}

  /** Snapshot for the home page (tournament chosen by the admin), or null. */
  async featured() {
    const id = await this.tournaments.getFeaturedId();
    const display = await this.tournaments.getDisplay();
    if (!id) return { tournament: null, display };
    const tournament = await this.prisma.tournament.findFirst({
      where: { id, status: { not: 'DRAFT' } },
      select: publicTournamentSelect,
    });
    return { tournament: tournament ? await this.withCompetition(tournament) : null, display };
  }

  async bySlug(slug: string) {
    const tournament = await this.prisma.tournament.findFirst({
      where: { slug, status: { not: 'DRAFT' } },
      select: publicTournamentSelect,
    });
    if (!tournament) throw notFound('tournament');
    return this.withCompetition(tournament);
  }

  /**
   * Adds groups (with live standings) and matches to each division, so one request
   * gives the home page everything it needs (realtime deltas arrive via socket).
   */
  private async withCompetition<T extends { divisions: { id: string }[] }>(tournament: T) {
    const divisions = await Promise.all(
      tournament.divisions.map(async (division) => {
        const [groups, matches] = await Promise.all([
          computeDivisionStandings(this.prisma, division.id),
          this.prisma.match.findMany({
            where: { divisionId: division.id },
            orderBy: [{ stage: 'asc' }, { round: 'desc' }, { position: 'asc' }],
            select: matchViewSelect,
          }),
        ]);
        return { ...division, groups, matches };
      }),
    );
    return { ...tournament, divisions };
  }

  async register(slug: string, input: PublicRegistrationRequest, remoteIp: string | undefined) {
    await this.captcha.verify(input.captchaToken, remoteIp);

    const tournament = await this.prisma.tournament.findUnique({
      where: { slug },
      select: {
        id: true,
        status: true,
        registrationDeadline: true,
        paymentDeadline: true,
        registrationInstructions: true,
      },
    });
    if (!tournament) throw notFound('tournament');
    if (!acceptsRegistrations(tournament.status, tournament.registrationDeadline)) {
      throw conflict('REGISTRATION_CLOSED');
    }

    const division = await this.teams.loadDivision(input.divisionId);
    if (division.tournamentId !== tournament.id) throw notFound('division');

    const acceptedAt = new Date();
    const team = await this.teams.create(input.divisionId, {
      name: input.teamName,
      crestUrl: input.crestUrl,
      contact: input.contact,
      players: input.players,
      status: 'PENDING_PAYMENT',
      source: 'PUBLIC_FORM',
      consentAt: acceptedAt,
      termsAcceptedAt: acceptedAt,
    });

    return {
      teamId: team.id,
      status: team.registrationStatus,
      registrationInstructions: tournament.registrationInstructions,
      paymentDeadline: tournament.paymentDeadline,
    };
  }
}
