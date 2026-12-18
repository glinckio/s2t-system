'use client';

import type {
  AuthUser,
  Charge,
  ChargeStatus,
  MailSettings,
  WhatsAppStatus,
  DisplaySettings,
  Expense,
  FinanceSummary,
  LiveMatch,
  PaymentReceipt,
  Prize,
  PrizePoolSummary,
  Student,
  StudentPayment,
  TrainingClass,
} from '@s2t/shared';
import { useQueries, useQuery } from '@tanstack/react-query';
import type {
  Court,
  Division,
  DivisionCompetition,
  MatchDetail,
  Team,
  TournamentDetail,
  TournamentListItem,
  User,
} from './admin-types';
import { api } from './api';

/** Query keys in one place so mutations invalidate the right caches. */
export const qk = {
  me: ['admin', 'me'] as const,
  tournaments: ['admin', 'tournaments'] as const,
  tournament: (id: string) => ['admin', 'tournament', id] as const,
  divisions: (tournamentId: string) => ['admin', 'divisions', tournamentId] as const,
  courts: (tournamentId: string) => ['admin', 'courts', tournamentId] as const,
  prizes: (tournamentId: string) => ['admin', 'prizes', tournamentId] as const,
  prizePool: (tournamentId: string) => ['admin', 'prizes', tournamentId, 'pool'] as const,
  teams: (divisionId: string) => ['admin', 'teams', divisionId] as const,
  allTeams: ['admin', 'teams'] as const,
  competition: (divisionId: string) => ['admin', 'competition', divisionId] as const,
  allCompetition: ['admin', 'competition'] as const,
  match: (id: string) => ['admin', 'match', id] as const,
  matches: (tournamentId: string) => ['admin', 'matches', tournamentId] as const,
  users: ['admin', 'users'] as const,
  featured: ['admin', 'settings', 'featured'] as const,
  display: ['admin', 'settings', 'display'] as const,
  // Training classes & bookkeeping: any change refetches everything under 'training'.
  training: ['admin', 'training'] as const,
  trainingClasses: ['admin', 'training', 'classes'] as const,
  students: ['admin', 'training', 'students'] as const,
  payments: (month: string) => ['admin', 'training', 'payments', month] as const,
  receipts: ['admin', 'training', 'receipts'] as const,
  expenses: ['admin', 'training', 'expenses'] as const,
  financeSummary: (month: string) => ['admin', 'training', 'summary', month] as const,
  charges: ['admin', 'charges'] as const,
  chargesList: (status: ChargeStatus | 'ALL') => ['admin', 'charges', 'list', status] as const,
  charge: (id: string) => ['admin', 'charges', 'one', id] as const,
  billingStatus: ['admin', 'charges', 'status'] as const,
  whatsapp: ['admin', 'settings', 'whatsapp'] as const,
  mail: ['admin', 'settings', 'mail'] as const,
};

export const useMe = () =>
  useQuery({ queryKey: qk.me, queryFn: () => api.get<AuthUser>('/auth/me'), retry: false });

export const useTournaments = () =>
  useQuery({
    queryKey: qk.tournaments,
    queryFn: () => api.get<TournamentListItem[]>('/tournaments'),
  });

export const useTournament = (id: string) =>
  useQuery({
    queryKey: qk.tournament(id),
    queryFn: () => api.get<TournamentDetail>(`/tournaments/${id}`),
  });

export const useDivisions = (tournamentId: string) =>
  useQuery({
    queryKey: qk.divisions(tournamentId),
    queryFn: () => api.get<Division[]>(`/tournaments/${tournamentId}/divisions`),
  });

export const useCourts = (tournamentId: string) =>
  useQuery({
    queryKey: qk.courts(tournamentId),
    queryFn: () => api.get<Court[]>(`/tournaments/${tournamentId}/courts`),
  });

export const usePrizes = (tournamentId: string) =>
  useQuery({
    queryKey: qk.prizes(tournamentId),
    queryFn: () => api.get<Prize[]>(`/tournaments/${tournamentId}/prizes`),
  });

export const usePrizePool = (tournamentId: string) =>
  useQuery({
    queryKey: qk.prizePool(tournamentId),
    queryFn: () => api.get<PrizePoolSummary>(`/tournaments/${tournamentId}/prizes/pool`),
  });

export const useTeams = (divisionId: string | undefined) =>
  useQuery({
    queryKey: qk.teams(divisionId ?? ''),
    queryFn: () => api.get<Team[]>(`/divisions/${divisionId}/teams`),
    enabled: Boolean(divisionId),
  });

export const useCompetition = (divisionId: string | undefined) =>
  useQuery({
    queryKey: qk.competition(divisionId ?? ''),
    queryFn: () => api.get<DivisionCompetition>(`/divisions/${divisionId}/competition`),
    enabled: Boolean(divisionId),
  });

export const useMatch = (id: string | undefined) =>
  useQuery({
    queryKey: qk.match(id ?? ''),
    queryFn: () => api.get<MatchDetail>(`/matches/${id}`),
    enabled: Boolean(id),
  });

export const useUsers = () =>
  useQuery({ queryKey: qk.users, queryFn: () => api.get<User[]>('/users') });

export const useFeatured = () =>
  useQuery({
    queryKey: qk.featured,
    queryFn: () => api.get<{ tournamentId: string | null }>('/settings/featured-tournament'),
  });

export const useDisplay = () =>
  useQuery({ queryKey: qk.display, queryFn: () => api.get<DisplaySettings>('/settings/display') });

export const useTournamentMatches = (tournamentId: string, options?: { live?: boolean }) =>
  useQuery({
    queryKey: qk.matches(tournamentId),
    queryFn: () => api.get<LiveMatch[]>(`/tournaments/${tournamentId}/matches`),
    // The agenda follows the automatic queues as matches start and finish.
    refetchInterval: options?.live ? 15_000 : false,
  });

/** teamId → name across all divisions of a tournament. */
export function useTeamNames(divisionIds: string[]): Map<string, string> {
  return useQueries({
    queries: divisionIds.map((id) => ({
      queryKey: qk.teams(id),
      queryFn: () => api.get<Team[]>(`/divisions/${id}/teams`),
    })),
    combine: (results) =>
      new Map(results.flatMap((r) => (r.data ?? []).map((team) => [team.id, team.name] as const))),
  });
}

export const useTrainingClasses = () =>
  useQuery({
    queryKey: qk.trainingClasses,
    queryFn: () => api.get<TrainingClass[]>('/training-classes'),
  });

export const useStudents = () =>
  useQuery({ queryKey: qk.students, queryFn: () => api.get<Student[]>('/students') });

export const useStudentPayments = (month: string) =>
  useQuery({
    queryKey: qk.payments(month),
    queryFn: () => api.get<StudentPayment[]>(`/student-payments?month=${month}`),
  });

export const useReceipts = () =>
  useQuery({
    queryKey: qk.receipts,
    queryFn: () => api.get<PaymentReceipt[]>('/receipts'),
    // Receipts arrive from WhatsApp in the background.
    refetchInterval: 30_000,
  });

export const useExpenses = () =>
  useQuery({ queryKey: qk.expenses, queryFn: () => api.get<Expense[]>('/expenses') });

export const useFinanceSummary = (month: string) =>
  useQuery({
    queryKey: qk.financeSummary(month),
    queryFn: () => api.get<FinanceSummary>(`/finance/summary?month=${month}`),
  });

export const useCharges = (status: ChargeStatus | 'ALL') =>
  useQuery({
    queryKey: qk.chargesList(status),
    queryFn: () => api.get<Charge[]>(status === 'ALL' ? '/charges' : `/charges?status=${status}`),
  });

export const useCharge = (id: string | null) =>
  useQuery({
    queryKey: qk.charge(id ?? ''),
    queryFn: () => api.get<Charge>(`/charges/${id}`),
    enabled: Boolean(id),
  });

export const useBillingStatus = () =>
  useQuery({
    queryKey: qk.billingStatus,
    queryFn: () => api.get<{ enabled: boolean }>('/charges/status'),
  });

/** While the QR code is on screen, the state is checked every few seconds to see it linked. */
export const useWhatsAppStatus = (waitingForPhone: boolean) =>
  useQuery({
    queryKey: qk.whatsapp,
    queryFn: () => api.get<WhatsAppStatus>('/settings/whatsapp'),
    refetchInterval: (query) =>
      waitingForPhone && query.state.data?.state !== 'open' ? 3_000 : false,
  });

export const useMailSettings = () =>
  useQuery({ queryKey: qk.mail, queryFn: () => api.get<MailSettings>('/settings/mail') });
