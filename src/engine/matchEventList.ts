import type { MatchEvent, MatchPlayerRating, MatchResult } from '../types/league';

/**
 * v12.59.0 a match's full event list, extra time included, every event once.
 *
 * Since the engine merges extra time into `result.events` (and still keeps `extraTime.etEvents`), a
 * reader that appended `etEvents` again listed every extra-time goal twice - the same goal shown twice
 * in a UCL knockout's record. Older saves keep extra time in `etEvents` only. This appends only the
 * extra-time events the list does not already hold (counted, so two real identical events both stay).
 */
export function matchEventIdentityKey(e: MatchEvent): string {
  return [
    e.type,
    e.minute,
    e.half,
    e.addedMinute ?? '',
    e.teamId,
    e.scorerId ?? e.scorerName ?? '',
    e.assistId ?? e.assistName ?? '',
    e.isPenalty ? 'p' : '',
    e.isOwnGoal ? 'og' : '',
    e.subOutName ?? '',
    e.subInName ?? '',
  ].join('|');
}

export function getAllMatchEvents(result: Pick<MatchResult, 'events' | 'extraTime'>): MatchEvent[] {
  const events = result.events ?? [];
  const et = result.extraTime?.etEvents ?? [];
  if (et.length === 0) return events;
  const have = new Map<string, number>();
  for (const e of events) {
    const k = matchEventIdentityKey(e);
    have.set(k, (have.get(k) ?? 0) + 1);
  }
  const missing: MatchEvent[] = [];
  for (const e of et) {
    const k = matchEventIdentityKey(e);
    const n = have.get(k) ?? 0;
    if (n > 0) have.set(k, n - 1);
    else missing.push(e);
  }
  return missing.length > 0 ? [...events, ...missing] : events;
}

/** v15.4 the men of one side who were sent off in a match (extra time included). */
export function listSentOffPlayerIds(
  result: Pick<MatchResult, 'events' | 'extraTime'>,
  teamId: string,
): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const ev of getAllMatchEvents(result)) {
    if (ev.type === 'red' && ev.teamId === teamId && ev.scorerId) ids.add(ev.scorerId);
  }
  return ids;
}

/** Who a player on the match record is, for a credit row the ratings lack. */
export interface MatchCreditRosterEntry {
  playerName: string;
  position: MatchPlayerRating['position'];
  subPosition: MatchPlayerRating['subPosition'];
}

/** What a goal / an assist adds to a match rating (the result engine's own terms). */
const CREDIT_GOAL_RATING = 1.15;
const CREDIT_ASSIST_RATING = 0.72;
/** A credit row's rating before its goals / assists (a plain match). */
const CREDIT_ROW_BASE_RATING = 6.4;

function clampRating(v: number): number {
  return Math.round(Math.max(4.2, Math.min(10, v)) * 10) / 10;
}

/**
 * v12.59.0 the match record is what a scorer is credited from. The season's goals / assists / ratings
 * are read from `playerRatings` only, so a goal the record shows had to be on a rating row too: a
 * live-resolved goal by a man the result engine had not rated (another XI on the pitch, a substitute
 * the engine did not bring on), or an extra-time goal re-played after a touchline order, used to leave
 * the user's scorer with nothing - no goal, no assist, no rating change.
 *
 * Each goal / assist on the record (extra time included, every event once) is put on its man's row:
 * a row whose count differs is set to the record's (its rating moved by the same terms), and a man
 * the ratings lack gets a row (when `rosterOf` knows him). A side whose goals are not all named by id
 * (an old save) is only ever raised, never lowered.
 */
export function reconcileMatchCreditRatings(
  result: MatchResult,
  rosterOf: (teamId: string, playerId: string) => MatchCreditRosterEntry | undefined,
): MatchResult {
  const goals = new Map<string, number>();
  const assists = new Map<string, number>();
  const firstMinute = new Map<string, number>();
  const names = new Map<string, string>();
  const goalsUntrusted = new Set<string>();
  const assistsUntrusted = new Set<string>();
  const touch = (key: string, minute: number) => {
    const at = firstMinute.get(key);
    if (at === undefined || minute < at) firstMinute.set(key, minute);
  };
  for (const ev of getAllMatchEvents(result)) {
    if (ev.type !== 'goal' || ev.isOwnGoal) continue;
    if (ev.scorerId) {
      const k = `${ev.teamId}:${ev.scorerId}`;
      goals.set(k, (goals.get(k) ?? 0) + 1);
      touch(k, ev.minute);
      if (ev.scorerName) names.set(k, ev.scorerName);
    } else {
      goalsUntrusted.add(ev.teamId);
    }
    if (ev.assistId) {
      const k = `${ev.teamId}:${ev.assistId}`;
      assists.set(k, (assists.get(k) ?? 0) + 1);
      touch(k, ev.minute);
      if (ev.assistName) names.set(k, ev.assistName);
    } else if (ev.assistName) {
      assistsUntrusted.add(ev.teamId);
    }
  }

  let changed = false;
  const seen = new Set<string>();
  const rows = result.playerRatings.map((r) => {
    const k = `${r.teamId}:${r.playerId}`;
    seen.add(k);
    const g = goals.get(k) ?? 0;
    const a = assists.get(k) ?? 0;
    const nextGoals = goalsUntrusted.has(r.teamId) ? Math.max(r.goals, g) : g;
    const nextAssists = assistsUntrusted.has(r.teamId) ? Math.max(r.assists, a) : a;
    if (nextGoals === r.goals && nextAssists === r.assists) return r;
    changed = true;
    return {
      ...r,
      goals: nextGoals,
      assists: nextAssists,
      rating: clampRating(
        r.rating + (nextGoals - r.goals) * CREDIT_GOAL_RATING + (nextAssists - r.assists) * CREDIT_ASSIST_RATING,
      ),
    };
  });

  const isEt = Boolean(result.extraTime) || getAllMatchEvents(result).some((ev) => ev.minute > 90);
  const matchEnd = isEt ? 120 : 90;
  for (const k of new Set([...goals.keys(), ...assists.keys()])) {
    if (seen.has(k)) continue;
    const sep = k.indexOf(':');
    const teamId = k.slice(0, sep);
    const playerId = k.slice(sep + 1);
    const who = rosterOf(teamId, playerId);
    if (!who) continue;
    const g = goals.get(k) ?? 0;
    const a = assists.get(k) ?? 0;
    const minute = firstMinute.get(k) ?? 0;
    // he was on for the part of the match his first goal / assist fell in
    const from = minute <= 45 ? 0 : minute <= 90 ? 45 : 90;
    changed = true;
    rows.push({
      playerId,
      playerName: who.playerName || names.get(k) || playerId,
      teamId,
      position: who.position,
      subPosition: who.subPosition,
      rating: clampRating(CREDIT_ROW_BASE_RATING + g * CREDIT_GOAL_RATING + a * CREDIT_ASSIST_RATING),
      goals: g,
      assists: a,
      xg: 0,
      minutesPlayed: Math.max(1, matchEnd - from),
      ...(from > 0 ? { isSub: true } : {}),
    });
  }
  if (!changed) return result;

  let mom = rows[0];
  for (const r of rows) {
    if (!mom || r.rating > mom.rating || (r.rating === mom.rating && r.goals + r.assists > mom.goals + mom.assists)) {
      mom = r;
    }
  }
  return {
    ...result,
    playerRatings: rows,
    momPlayerId: mom?.playerId ?? result.momPlayerId,
    momPlayerName: mom?.playerName ?? result.momPlayerName,
    momRating: mom?.rating ?? result.momRating,
  };
}
