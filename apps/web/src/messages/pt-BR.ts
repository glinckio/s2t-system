import type { TournamentStatus } from '@s2t/shared';

/** All user-facing copy lives here (UI is pt-BR; code stays English). */
export const messages = {
  app: {
    name: 'S2T',
    description: 'Torneios de vôlei de areia ao vivo',
  },
  home: {
    comingSoon: 'Em breve',
    comingSoonDescription: 'Nenhum torneio em destaque no momento.',
  },
  tournamentStatus: {
    DRAFT: 'Rascunho',
    REGISTRATION_OPEN: 'Inscrições abertas',
    REGISTRATION_CLOSED: 'Inscrições encerradas',
    IN_PROGRESS: 'Em andamento',
    FINISHED: 'Finalizado',
  } satisfies Record<TournamentStatus, string>,
} as const;
