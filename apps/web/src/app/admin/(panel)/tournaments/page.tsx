import { TournamentsList } from './tournaments-list';

/** Authenticated, client-rendered screen: no static shell to validate for instant navigation. */
export const instant = false;

export default function TournamentsPage() {
  return <TournamentsList />;
}
