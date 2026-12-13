import type {
  Category,
  DivisionRules,
  Gender,
  LiveGroup,
  LiveMatch,
  Modality,
  RegistrationSource,
  TeamRegistrationStatus,
  TournamentStatus,
  UserRole,
} from '@s2t/shared';

/** Admin API responses (JSON: dates are ISO strings). */
export interface Tournament {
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
  status: TournamentStatus;
  registrationInstructions: string | null;
  /** ISO instants; null = not set. */
  registrationDeadline: string | null;
  paymentDeadline: string | null;
  rulebookUrl: string | null;
  /** Local time of the first match (e.g. 08:00). */
  firstMatchTime: string;
  version: number;
  createdAt: string;
}

export interface TournamentListItem extends Tournament {
  _count: { divisions: number; courts: number };
  /** First division with a banner (card cover). */
  divisions: { bannerUrl: string | null }[];
}

export interface Division {
  id: string;
  tournamentId: string;
  modality: Modality;
  category: Category;
  rules: DivisionRules;
  /** Null only on divisions created before banners were required. */
  bannerUrl: string | null;
  /** Registration fee per team (per pair in DUO), in cents. Null = not announced. */
  entryFeeCents: number | null;
  drawOrder: string[];
  sortOrder: number;
  version: number;
  _count?: { teams: number; matches: number };
  /** Courts this division plays on. */
  courts?: { courtId: string }[];
}

export interface Court {
  id: string;
  tournamentId: string;
  name: string;
  sortOrder: number;
  scorekeeperId: string | null;
  /** Divisions played on this court, in order. */
  divisions?: { divisionId: string }[];
}

export interface TournamentDetail extends Tournament {
  divisions: Division[];
  courts: Court[];
}

export interface Player {
  id: string;
  name: string;
  gender: Gender;
  photoUrl: string | null;
}

export interface Team {
  id: string;
  divisionId: string;
  name: string;
  crestUrl: string | null;
  seed: number | null;
  registrationStatus: TeamRegistrationStatus;
  source: RegistrationSource;
  contactName: string;
  contactPhone: string;
  contactEmail: string | null;
  consentAt: string | null;
  /** Registration terms incl. parental consent for minors (public form). */
  termsAcceptedAt: string | null;
  paymentConfirmedAt: string | null;
  version: number;
  createdAt: string;
  players: { sortOrder: number; player: Player }[];
}

export interface DivisionCompetition {
  groups: LiveGroup[];
  matches: LiveMatch[];
}

export interface ScoreAuditEntry {
  id: string;
  action: string;
  before: unknown;
  after: unknown;
  reason: string | null;
  createdAt: string;
  user: { id: string; name: string } | null;
}

export interface MatchDetail extends LiveMatch {
  _count: { rallies: number };
  audits: ScoreAuditEntry[];
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
}
