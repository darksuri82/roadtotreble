import type { LiveHalfOutcome } from '../engine/liveResolveMerge';

/**
 * v15.7 the half of the 2D match as it has been watched so far, put aside while it is played. The save itself
 * only takes a half in when it ends, so a reload in the middle used to throw away the goals already seen.
 */
const WATCHED_HALF_KEY = 'rtt_watched_half_v1';

export interface WatchedHalf {
  slot: 'career' | 'story';
  fixtureId: string;
  outcome: LiveHalfOutcome;
}

export function keepWatchedHalf(half: WatchedHalf): void {
  try {
    window.localStorage.setItem(WATCHED_HALF_KEY, JSON.stringify(half));
  } catch {
    /* a full quota only loses the part watched */
  }
}

export function dropWatchedHalf(): void {
  try {
    window.localStorage.removeItem(WATCHED_HALF_KEY);
  } catch {
    /* nothing to drop */
  }
}

/** The half put aside for this match of this save, if there is one. */
export function readWatchedHalf(slot: WatchedHalf['slot'], fixtureId: string): LiveHalfOutcome | null {
  try {
    const half = JSON.parse(window.localStorage.getItem(WATCHED_HALF_KEY) ?? 'null') as WatchedHalf | null;
    if (half?.slot !== slot || half.fixtureId !== fixtureId) return null;
    return Array.isArray(half.outcome?.events) && half.outcome.metrics ? half.outcome : null;
  } catch {
    return null;
  }
}
