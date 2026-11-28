import type { Category, Modality, TournamentStatus } from '@s2t/shared';

/** All user-facing copy lives here (UI is pt-BR; code stays English). */
export const messages = {
  app: {
    name: 'S2T',
    description: 'Torneios de vôlei de areia ao vivo',
  },
  home: {
    comingSoon: 'Em breve',
    comingSoonDescription: 'Nenhum torneio em destaque no momento.',
    loading: 'Carregando…',
    loadError: 'Não foi possível carregar o torneio. Tentando novamente…',
    liveNow: 'Ao vivo agora',
    noLiveMatches: 'Nenhum jogo em andamento.',
    toBeDefined: 'A definir',
  },
  connection: {
    connecting: 'Conectando…',
    online: 'Ao vivo',
    offline: 'Reconectando…',
  },
  modality: { DUO: 'Dupla', QUARTET: 'Quarteto' } satisfies Record<Modality, string>,
  category: {
    FEMALE: 'Feminino',
    MALE: 'Masculino',
    MIXED: 'Misto',
  } satisfies Record<Category, string>,
  tournamentStatus: {
    DRAFT: 'Rascunho',
    REGISTRATION_OPEN: 'Inscrições abertas',
    REGISTRATION_CLOSED: 'Inscrições encerradas',
    IN_PROGRESS: 'Em andamento',
    FINISHED: 'Finalizado',
  } satisfies Record<TournamentStatus, string>,
} as const;
