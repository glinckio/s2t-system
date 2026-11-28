import type { MatchUpdatedPayload, PublicTournament, StandingsUpdatedPayload } from '@s2t/shared';

/**
 * Pure reducers that merge socket events into the REST snapshot.
 * Return the SAME object when nothing changes, so React skips re-renders.
 */

export function applyMatchUpdated(
  tournament: PublicTournament,
  payload: MatchUpdatedPayload,
): PublicTournament {
  if (payload.tournamentId !== tournament.id) return tournament;
  const division = tournament.divisions.find((d) => d.id === payload.divisionId);
  if (!division) return tournament;

  const index = division.matches.findIndex((m) => m.id === payload.match.id);
  const current = index === -1 ? undefined : division.matches[index];
  // Events carry full state; anything not newer than what we have is stale.
  if (current && current.version >= payload.match.version) return tournament;

  const matches =
    index === -1
      ? [...division.matches, payload.match]
      : division.matches.map((m, i) => (i === index ? payload.match : m));

  return replaceDivision(tournament, { ...division, matches });
}

export function applyStandingsUpdated(
  tournament: PublicTournament,
  payload: StandingsUpdatedPayload,
): PublicTournament {
  if (payload.tournamentId !== tournament.id) return tournament;
  const division = tournament.divisions.find((d) => d.id === payload.divisionId);
  if (!division) return tournament;
  return replaceDivision(tournament, { ...division, groups: payload.groups });
}

function replaceDivision(
  tournament: PublicTournament,
  division: PublicTournament['divisions'][number],
): PublicTournament {
  return {
    ...tournament,
    divisions: tournament.divisions.map((d) => (d.id === division.id ? division : d)),
  };
}
