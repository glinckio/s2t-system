import { z } from 'zod';

/** A prize (voucher or item) raffled among the athletes of a tournament. */
export const PrizeRequest = z.object({
  /** What is being raffled ("Voucher de R$ 100 na loja X", "Bola oficial"). */
  description: z.string().trim().min(1).max(500),
  imageUrl: z.url().nullish(),
  sortOrder: z.number().int().min(0).default(0),
});
export type PrizeRequest = z.infer<typeof PrizeRequest>;

/** Admin API response (JSON: dates are ISO strings). */
export interface Prize {
  id: string;
  tournamentId: string;
  description: string;
  imageUrl: string | null;
  sortOrder: number;
  /** Player picked by the draw (null while not drawn, or if the player was deleted). */
  winnerPlayerId: string | null;
  /** Winner's name as registered when drawn (kept even if the team is removed). */
  winnerName: string | null;
  drawnAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** How many distinct people are in the pot right now. */
export interface PrizePoolSummary {
  /** Distinct athletes of confirmed teams (each person once across divisions). */
  athletes: number;
  /** Athletes still eligible (not yet winners of another prize). */
  eligible: number;
  /** Names of the eligible athletes (what goes "in the jar" on the draw screen). */
  eligibleNames: string[];
}
