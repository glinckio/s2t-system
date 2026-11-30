import { MatchesScreen } from './matches-screen';

/** Authenticated, client-rendered screen: no static shell to validate for instant navigation. */
export const instant = false;

export default function ScorekeeperHome() {
  return <MatchesScreen />;
}
