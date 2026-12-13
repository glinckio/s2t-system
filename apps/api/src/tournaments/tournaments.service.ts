import { Injectable } from '@nestjs/common';
import { assertTournamentTransition } from '@s2t/domain';
import {
  DisplaySettings,
  type ChangeTournamentStatusRequest,
  type CreateTournamentRequest,
  type UpdateTournamentRequest,
} from '@s2t/shared';
import { conflict, notFound } from '../common/app-exception.js';
import { assertVersionedUpdate, isUniqueViolation } from '../common/prisma-errors.js';
import { DomainEventsService } from '../events/domain-events.service.js';
import { replanQueues } from '../competition/queue.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';

const FEATURED_KEY = 'featuredTournamentId';
const DISPLAY_KEY = 'display';

@Injectable()
export class TournamentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: DomainEventsService,
    private readonly storage: StorageService,
  ) {}

  list() {
    return this.prisma.tournament.findMany({
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      include: {
        _count: { select: { divisions: true, courts: true } },
        // Card cover: the first division that has a banner.
        divisions: {
          where: { bannerUrl: { not: null } },
          orderBy: { sortOrder: 'asc' },
          select: { bannerUrl: true },
          take: 1,
        },
      },
    });
  }

  async get(id: string) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id },
      include: {
        divisions: { orderBy: { sortOrder: 'asc' } },
        courts: { orderBy: { sortOrder: 'asc' } },
      },
    });
    if (!tournament) throw notFound('tournament');
    return tournament;
  }

  async create(input: CreateTournamentRequest) {
    this.storage.assertOwnedDocumentUrl(input.rulebookUrl);
    try {
      return await this.prisma.tournament.create({ data: input });
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict('SLUG_TAKEN', { slug: input.slug });
      throw error;
    }
  }

  async update(id: string, input: UpdateTournamentRequest) {
    const { version, ...data } = input;
    this.storage.assertOwnedDocumentUrl(data.rulebookUrl);
    try {
      const { count } = await this.prisma.tournament.updateMany({
        where: { id, version },
        data: { ...data, version: { increment: 1 } },
      });
      await assertVersionedUpdate(count, () => this.findVersion(id), 'tournament');
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict('SLUG_TAKEN', { slug: data.slug });
      throw error;
    }
    if (data.date !== undefined || data.firstMatchTime !== undefined) {
      await this.prisma.$transaction((tx) => replanQueues(tx, id));
      this.events.publish({ type: 'schedule.updated', tournamentId: id });
    }
    this.events.publish({ type: 'tournament.updated', tournamentId: id });
    return this.get(id);
  }

  /** Only drafts without teams can be deleted; anything else is history. */
  async remove(id: string): Promise<void> {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id },
      select: { status: true, divisions: { select: { _count: { select: { teams: true } } } } },
    });
    if (!tournament) throw notFound('tournament');
    const hasTeams = tournament.divisions.some((d) => d._count.teams > 0);
    if (tournament.status !== 'DRAFT' || hasTeams) throw conflict('TOURNAMENT_NOT_DELETABLE');

    await this.prisma.$transaction([
      this.prisma.systemSetting.deleteMany({ where: { key: FEATURED_KEY, value: { equals: id } } }),
      this.prisma.tournament.delete({ where: { id } }),
    ]);
    this.events.publish({ type: 'tournament.updated', tournamentId: id });
  }

  async changeStatus(id: string, input: ChangeTournamentStatusRequest) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id },
      select: { status: true, divisions: { select: { _count: { select: { matches: true } } } } },
    });
    if (!tournament) throw notFound('tournament');

    const openMatchCount = await this.prisma.match.count({
      where: { division: { tournamentId: id }, status: { in: ['SCHEDULED', 'IN_PROGRESS'] } },
    });
    assertTournamentTransition(tournament.status, input.status, {
      divisionCount: tournament.divisions.length,
      divisionsWithMatches: tournament.divisions.filter((d) => d._count.matches > 0).length,
      openMatchCount,
    });

    const { count } = await this.prisma.tournament.updateMany({
      where: { id, version: input.version, status: tournament.status },
      data: { status: input.status, version: { increment: 1 } },
    });
    await assertVersionedUpdate(count, () => this.findVersion(id), 'tournament');
    // Starting the day moves the projection from "planned" to "from now on".
    await this.prisma.$transaction((tx) => replanQueues(tx, id));
    this.events.publish(
      { type: 'tournament.updated', tournamentId: id },
      { type: 'schedule.updated', tournamentId: id },
    );
    return this.get(id);
  }

  async getDisplay(): Promise<DisplaySettings> {
    const setting = await this.prisma.systemSetting.findUnique({ where: { key: DISPLAY_KEY } });
    const parsed = DisplaySettings.safeParse(setting?.value ?? {});
    return parsed.success ? parsed.data : DisplaySettings.parse({});
  }

  async setDisplay(input: DisplaySettings): Promise<DisplaySettings> {
    await this.prisma.systemSetting.upsert({
      where: { key: DISPLAY_KEY },
      create: { key: DISPLAY_KEY, value: input },
      update: { value: input },
    });
    // Home/TV clients refetch the snapshot (which carries display settings).
    this.events.publish({ type: 'featured.changed', tournamentId: await this.getFeaturedId() });
    return input;
  }

  async getFeaturedId(): Promise<string | null> {
    const setting = await this.prisma.systemSetting.findUnique({ where: { key: FEATURED_KEY } });
    return typeof setting?.value === 'string' ? setting.value : null;
  }

  async setFeatured(tournamentId: string | null): Promise<{ tournamentId: string | null }> {
    if (tournamentId === null) {
      await this.prisma.systemSetting.deleteMany({ where: { key: FEATURED_KEY } });
      this.events.publish({ type: 'featured.changed', tournamentId: null });
      return { tournamentId: null };
    }
    await this.findVersion(tournamentId).then((t) => {
      if (!t) throw notFound('tournament');
    });
    await this.prisma.systemSetting.upsert({
      where: { key: FEATURED_KEY },
      create: { key: FEATURED_KEY, value: tournamentId },
      update: { value: tournamentId },
    });
    this.events.publish({ type: 'featured.changed', tournamentId });
    return { tournamentId };
  }

  private findVersion(id: string) {
    return this.prisma.tournament.findUnique({ where: { id }, select: { version: true } });
  }
}
