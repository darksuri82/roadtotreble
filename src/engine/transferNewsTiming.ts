import type { TransferNewsTiming, TransferOccurredPhase } from '../types/dynasty';

/** Offseason deals are only reported during the opening rounds of the new season. */
export const OFFSEASON_TRANSFER_NEWS_MAX_ROUND = 2;
/** Mid-season window deals are only reported within this many rounds after the deal. */
export const MID_SEASON_TRANSFER_NEWS_TTL_ROUNDS = 2;
/** Pre-v11.5 (untimed) events can never be reported after this round. */
export const LEGACY_TRANSFER_NEWS_MAX_ROUND = 3;
const MAX_PUBLISHED_TRANSFER_NEWS_KEYS = 60;

export interface TransferNewsTimedEvent extends TransferNewsTiming {
  /** Legacy round field (0/undefined = offseason on world logs, 1 = offseason on rival events) */
  round?: number;
}

/**
 * v11.5.0 strict timing gate: a transfer event may become a "fresh transfer" article only
 * (a) in the season it happened, (b) inside its short publication window, (c) exactly once.
 */
export function isTransferNewsTimely(
  ev: TransferNewsTimedEvent,
  now: { seasonNumber: number; round: number },
): boolean {
  if (ev.newsPublished) return false;
  if (now.round < 1) return false;
  if (ev.seasonNumber !== undefined && ev.seasonNumber !== now.seasonNumber) return false;

  if (!ev.occurredPhase) {
    // Legacy save: no explicit timing → never resurface once the season is under way
    if (now.round > LEGACY_TRANSFER_NEWS_MAX_ROUND) return false;
    const legacyRound = ev.round ?? 0;
    return legacyRound <= 1
      ? now.round <= OFFSEASON_TRANSFER_NEWS_MAX_ROUND
      : now.round >= legacyRound &&
          now.round - legacyRound <= MID_SEASON_TRANSFER_NEWS_TTL_ROUNDS;
  }

  if (ev.occurredPhase === 'offseason') {
    return now.round <= OFFSEASON_TRANSFER_NEWS_MAX_ROUND;
  }
  const occurredRound = ev.occurredRound ?? ev.round ?? 0;
  return (
    now.round >= occurredRound &&
    now.round - occurredRound <= MID_SEASON_TRANSFER_NEWS_TTL_ROUNDS
  );
}

export function getRivalBetrayalNewsKey(ev: { id: string }): string {
  return `betrayal-${ev.id}`;
}

export function getWorldTransferNewsKey(ev: { playerId: string; toClubName: string }): string {
  return `world-trade-${ev.playerId}-${ev.toClubName}`;
}

export function mergePublishedTransferNewsKeys(
  prev: readonly string[] | undefined,
  added: readonly string[],
): string[] | undefined {
  if (added.length === 0) return prev ? [...prev] : undefined;
  const merged = [...(prev ?? []).filter((k) => !added.includes(k)), ...added];
  return merged.slice(-MAX_PUBLISHED_TRANSFER_NEWS_KEYS);
}

/** Flags events whose article has been published. Returns the same array when nothing changed. */
export function markTransferNewsPublished<T extends TransferNewsTiming>(
  events: T[] | undefined,
  publishedKeys: readonly string[] | undefined,
  keyOf: (ev: T) => string,
): T[] | undefined {
  if (!events || events.length === 0 || !publishedKeys || publishedKeys.length === 0) {
    return events;
  }
  const keySet = new Set(publishedKeys);
  let changed = false;
  const next = events.map((ev) => {
    if (ev.newsPublished || !keySet.has(keyOf(ev))) return ev;
    changed = true;
    return { ...ev, newsPublished: true };
  });
  return changed ? next : events;
}

/** Stamps explicit timing on events that carry none (e.g. offseason logs seeded into a new season). */
export function stampTransferTiming<T extends TransferNewsTiming>(
  ev: T,
  timing: { seasonNumber: number; occurredPhase: TransferOccurredPhase; occurredRound: number },
): T {
  if (ev.occurredPhase) return ev;
  return { ...ev, ...timing, seasonNumber: ev.seasonNumber ?? timing.seasonNumber };
}
