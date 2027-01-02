import type { LiveHalfOutcome } from '../engine/liveResolveMerge';

/**
 * v15.7 the half of the 2D match as it has been watched so far, put aside while it is played. The save itself
 * only takes a half in when it ends, so a reload in the middle used to throw away the goals already seen.
 */
const WATCHED_HALF_KEY = 'rtt_watched_half_v1';
/** ... and the match settled for it, until its result window has been closed (a second reload opens it again). */
const CUT_OFF_RESULT_KEY = 'rtt_cut_off_result_v1';

export interface WatchedHalf {
  slot: 'career' | 'story';
  fixtureId: string;
  /** the match's own seed: fixture ids come round again every season */
  seed: string | undefined;
  outcome: LiveHalfOutcome;
}

export interface CutOffResult {
  slot: 'career' | 'story';
  fixtureId: string;
  /** some of it was still to be played when it was cut off */
  hadMore: boolean;
}

function put(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* a full quota only loses the part watched */
  }
}

function drop(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* nothing to drop */
  }
}

function take<T>(key: string): T | null {
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

export const keepWatchedHalf = (half: WatchedHalf): void => put(WATCHED_HALF_KEY, half);
export const dropWatchedHalf = (): void => drop(WATCHED_HALF_KEY);

/** The half put aside for this match of this save, if there is one. */
export function readWatchedHalf(slot: WatchedHalf['slot'], match: { fixtureId: string; resultSeed?: string }): LiveHalfOutcome | null {
  const half = take<WatchedHalf>(WATCHED_HALF_KEY);
  if (half?.slot !== slot || half.fixtureId !== match.fixtureId || half.seed !== match.resultSeed) return null;
  return Array.isArray(half.outcome?.events) && half.outcome.metrics ? half.outcome : null;
}

export const keepCutOffResult = (result: CutOffResult): void => put(CUT_OFF_RESULT_KEY, result);
export const dropCutOffResult = (): void => drop(CUT_OFF_RESULT_KEY);
export const readCutOffResult = (): CutOffResult | null => take<CutOffResult>(CUT_OFF_RESULT_KEY);
