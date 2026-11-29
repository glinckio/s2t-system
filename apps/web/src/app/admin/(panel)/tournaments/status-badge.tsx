import type { TournamentStatus } from '@s2t/shared';
import { Badge } from '@/components/ui/badge';
import { messages } from '@/messages/pt-BR';

const VARIANT: Record<TournamentStatus, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  DRAFT: 'outline',
  REGISTRATION_OPEN: 'default',
  REGISTRATION_CLOSED: 'secondary',
  IN_PROGRESS: 'default',
  FINISHED: 'secondary',
};

export function StatusBadge({ status }: { status: TournamentStatus }) {
  return <Badge variant={VARIANT[status]}>{messages.tournamentStatus[status]}</Badge>;
}
