import { randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { buildPrizePool, drawPrizeWinner, personKey, type PoolPlayer } from '@s2t/domain';
import type { PrizePoolSummary, PrizeRequest } from '@s2t/shared';
import { conflict, notFound } from '../common/app-exception.js';
import { DomainEventsService } from '../events/domain-events.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';

/** Prizes raffled among the athletes of a tournament (admin only). */
@Injectable()
export class PrizesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly events: DomainEventsService,
  ) {}

  list(tournamentId: string) {
    return this.prisma.prize.findMany({
      where: { tournamentId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async create(tournamentId: string, input: PrizeRequest) {
    const exists = await this.prisma.tournament.count({ where: { id: tournamentId } });
    if (!exists) throw notFound('tournament');
    this.storage.assertOwnedUrl(input.imageUrl);
    return this.changed(await this.prisma.prize.create({ data: { tournamentId, ...input } }));
  }

  async update(id: string, input: PrizeRequest) {
    this.storage.assertOwnedUrl(input.imageUrl);
    return this.changed(await this.prisma.prize.update({ where: { id }, data: input }));
  }

  async remove(id: string): Promise<void> {
    this.changed(await this.prisma.prize.delete({ where: { id } }));
  }

  async pool(tournamentId: string): Promise<PrizePoolSummary> {
    const [players, winners] = await Promise.all([
      this.athletes(tournamentId),
      this.winnerKeys(tournamentId),
    ]);
    const eligible = buildPrizePool(players, winners);
    return {
      athletes: buildPrizePool(players).length,
      eligible: eligible.length,
      eligibleNames: eligible.map((entry) => entry.name),
    };
  }

  /**
   * Draws a winner among the distinct athletes of confirmed teams, leaving out people
   * who already won another prize of this tournament (one prize per person).
   */
  async draw(id: string) {
    const prize = await this.prisma.prize.findUnique({
      where: { id },
      select: { tournamentId: true, drawnAt: true },
    });
    if (!prize) throw notFound('prize');
    if (prize.drawnAt) throw conflict('PRIZE_ALREADY_DRAWN');

    const [players, winners] = await Promise.all([
      this.athletes(prize.tournamentId),
      this.winnerKeys(prize.tournamentId),
    ]);
    const winner = drawPrizeWinner(buildPrizePool(players, winners), (size) => randomInt(size));

    // Conditional update: two admins clicking at once cannot both draw the same prize.
    const { count } = await this.prisma.prize.updateMany({
      where: { id, drawnAt: null },
      data: { winnerPlayerId: winner.playerId, winnerName: winner.name, drawnAt: new Date() },
    });
    if (count === 0) throw conflict('PRIZE_ALREADY_DRAWN');

    const prizes = await this.list(prize.tournamentId);
    const drawn = prizes.find((p) => p.id === id)!;
    // Public screens (home, TV) play the draw show with every athlete in the jar.
    this.events.publish({
      type: 'prize.drawn',
      payload: {
        tournamentId: prize.tournamentId,
        prize: { id, description: drawn.description, imageUrl: drawn.imageUrl },
        prizeNumber: prizes.indexOf(drawn) + 1,
        prizeCount: prizes.length,
        winnerName: winner.name,
        athleteNames: buildPrizePool(players).map((entry) => entry.name),
      },
    });
    return drawn;
  }

  /** Clears the result so the prize can be drawn again (e.g. winner not present). */
  async undoDraw(id: string) {
    return this.changed(
      await this.prisma.prize.update({
        where: { id },
        data: { winnerPlayerId: null, winnerName: null, drawnAt: null },
      }),
    );
  }

  /** Tells every open admin list of this tournament to refetch. Returns the prize. */
  private changed<T extends { tournamentId: string }>(prize: T): T {
    this.events.publish({ type: 'prizes.changed', tournamentId: prize.tournamentId });
    return prize;
  }

  /** Players of confirmed teams in every division (same person may appear more than once). */
  private async athletes(tournamentId: string): Promise<PoolPlayer[]> {
    const rows = await this.prisma.teamPlayer.findMany({
      where: { team: { registrationStatus: 'CONFIRMED', division: { tournamentId } } },
      orderBy: [{ team: { createdAt: 'asc' } }, { sortOrder: 'asc' }],
      select: { player: { select: { id: true, name: true } } },
    });
    return rows.map((r) => r.player);
  }

  private async winnerKeys(tournamentId: string): Promise<string[]> {
    const won = await this.prisma.prize.findMany({
      where: { tournamentId, winnerName: { not: null } },
      select: { winnerName: true },
    });
    return won.map((p) => personKey(p.winnerName!));
  }
}
