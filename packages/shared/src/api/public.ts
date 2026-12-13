import type { Category, Modality, TournamentStatus } from '../enums.js';
import type { DivisionRules } from '../rules.js';
import type { DisplaySettings } from './admin.js';
import type { LiveGroup, LiveMatch } from '../socket-events.js';

/** Shapes returned by the public endpoints (JSON: dates as ISO strings). */
export interface PublicPlayer {
  id: string;
  name: string;
  photoUrl: string | null;
}

export interface PublicTeam {
  id: string;
  name: string;
  crestUrl: string | null;
  players: { player: PublicPlayer }[];
}

export interface PublicCourt {
  id: string;
  name: string;
  sortOrder: number;
}

export interface PublicDivision {
  id: string;
  modality: Modality;
  category: Category;
  rules: DivisionRules;
  /** Null only on divisions created before banners were required. */
  bannerUrl: string | null;
  /** Registration fee per team (per pair in DUO), in cents. Null = not announced. */
  entryFeeCents: number | null;
  sortOrder: number;
  teams: PublicTeam[];
  groups: LiveGroup[];
  matches: LiveMatch[];
}

export interface PublicTournament {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  location: string | null;
  postalCode: string | null;
  addressStreet: string | null;
  addressNumber: string | null;
  addressDistrict: string | null;
  addressCity: string | null;
  addressState: string | null;
  /** Calendar day as ISO at UTC midnight; format it in UTC (see formatEventDate). */
  date: string | null;
  /** ISO instant; past it the public form refuses registrations. Null = no deadline. */
  registrationDeadline: string | null;
  /** ISO instant; informational. */
  paymentDeadline: string | null;
  /** Rulebook PDF; null = not published. */
  rulebookUrl: string | null;
  status: TournamentStatus;
  version: number;
  courts: PublicCourt[];
  divisions: PublicDivision[];
}

export interface FeaturedResponse {
  tournament: PublicTournament | null;
  display: DisplaySettings;
}
