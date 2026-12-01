import type { LiveMatch, PublicCourt, PublicDivision, PublicTournament } from '@s2t/shared';
import { type Podium, podiumFor } from './live';

/** A match that just ended on a court, to be announced on the public screens. */
export interface FinishedAnnouncement {
  kind: 'match';
  /** Unique per finish (a reopened and re-finished match is announced again). */
  key: string;
  match: LiveMatch;
  division: PublicDivision;
  court: PublicCourt | null;
}

/**
 * Finishes older than this are not announced: a screen that reconnects after a long
 * outage should not replay games that ended minutes ago. Generous to absorb clock skew
 * between the API and the TV.
 */
export const ANNOUNCE_MAX_AGE_MS = 5 * 60_000;

/**
 * Matches that went from being played to FINISHED between two snapshots of the same
 * tournament (walkovers are not games, so they are not announced). Oldest finish first.
 */
export function newlyFinished(
  prev: PublicTournament | null,
  next: PublicTournament | null,
  now = Date.now(),
): FinishedAnnouncement[] {
  if (!prev || !next || prev === next || prev.id !== next.id) return [];

  const before = new Map<string, LiveMatch>();
  for (const division of prev.divisions) {
    for (const match of division.matches) before.set(match.id, match);
  }
  const courts = new Map(next.courts.map((c) => [c.id, c]));

  const found: FinishedAnnouncement[] = [];
  for (const division of next.divisions) {
    for (const match of division.matches) {
      if (match.status !== 'FINISHED' || !match.winnerId) continue;
      const old = before.get(match.id);
      if (!old || old.status === 'FINISHED' || old.status === 'WALKOVER') continue;
      if (match.finishedAt && now - Date.parse(match.finishedAt) > ANNOUNCE_MAX_AGE_MS) continue;
      found.push({
        kind: 'match',
        key: `${match.id}:${match.version}`,
        match,
        division,
        court: match.courtId ? (courts.get(match.courtId) ?? null) : null,
      });
    }
  }

  return found.sort((a, b) => (a.match.finishedAt ?? '').localeCompare(b.match.finishedAt ?? ''));
}

/** A division whose final placings (champion, runner-up, 3rd) were just decided. */
export interface PodiumAnnouncement {
  kind: 'podium';
  key: string;
  division: PublicDivision;
  podium: Podium;
}

export type Announcement = FinishedAnnouncement | PodiumAnnouncement;

const closedAt = (m: LiveMatch) =>
  (m.status === 'FINISHED' || m.status === 'WALKOVER') && m.finishedAt
    ? Date.parse(m.finishedAt)
    : null;

/** Divisions that had no podium in the previous snapshot and have one now. */
export function newlyDecidedPodiums(
  prev: PublicTournament | null,
  next: PublicTournament | null,
  now = Date.now(),
): PodiumAnnouncement[] {
  if (!prev || !next || prev === next || prev.id !== next.id) return [];

  const found: PodiumAnnouncement[] = [];
  for (const division of next.divisions) {
    const before = prev.divisions.find((d) => d.id === division.id);
    if (!before || podiumFor(before)) continue;
    const podium = podiumFor(division);
    if (!podium) continue;
    const times = division.matches.map(closedAt).filter((t): t is number => t !== null);
    if (times.length > 0 && now - Math.max(...times) > ANNOUNCE_MAX_AGE_MS) continue;
    found.push({
      kind: 'podium',
      key: `podium:${division.id}:${podium.champion}`,
      division,
      podium,
    });
  }
  return found;
}

/**
 * Everything to announce between two snapshots: finished matches first, podiums last
 * (the big finale). The match that decided a podium is not announced on its own:
 * the podium tells that story.
 */
export function announcementsFor(
  prev: PublicTournament | null,
  next: PublicTournament | null,
  now = Date.now(),
): Announcement[] {
  const podiums = newlyDecidedPodiums(prev, next, now);
  const decided = new Set(podiums.map((p) => p.division.id));
  const matches = newlyFinished(prev, next, now).filter((m) => !decided.has(m.division.id));
  return [...matches, ...podiums];
}
