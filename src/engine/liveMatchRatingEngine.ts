import type { MatchEvent } from '../types/league';
import type { Position } from '../types/player';

/**
 * v12.78 live match rating: what the broadcast strip shows while the match is on. Pure and
 * deterministic (no noise), read only from what has been shown so far, so it never runs ahead of the
 * pitch. It follows the full-time rating's shape (OVR term, result, goals / assists, clean sheet) and
 * adds the moments the live picture shows (saves, misses, cards, morale, tired legs).
 */

export const LIVE_RATING_MIN = 4.5;
export const LIVE_RATING_MAX = 9.8;
export const LIVE_RATING_BASE = 6.3;

export const LIVE_RATING_GOAL = 1.15;
export const LIVE_RATING_ASSIST = 0.72;
export const LIVE_RATING_SAVE = 0.18;
export const LIVE_RATING_BIG_MISS = -0.15;
export const LIVE_RATING_YELLOW = -0.25;
export const LIVE_RATING_OWN_GOAL = -0.6;
/** conceded by the keeper / a defender (each goal after the first) */
export const LIVE_RATING_CONCEDED_BACK = -0.12;
/** a clean sheet so far, at full time (it builds with the minutes) */
export const LIVE_RATING_CLEAN_BACK = 0.5;
export const LIVE_RATING_CLEAN_MID = 0.12;
/** the score as it stands, at full time (it builds with the minutes) */
export const LIVE_RATING_LEADING = 0.4;
export const LIVE_RATING_TRAILING = -0.35;
export const LIVE_RATING_MORALE_PER_POINT = 0.1;
/** below this stamina the legs show in the rating */
export const LIVE_RATING_TIRED_BELOW = 55;
export const LIVE_RATING_TIRED_PER_PCT = 0.012;
/** a big chance is a miss at or above this xG */
export const LIVE_RATING_BIG_CHANCE_XG = 0.2;

export interface LiveRatingPlayer {
  id: string;
  position: Position;
  ovr: number;
  /** minute the player came on (0 for a starter) */
  enteredAtMinute: number;
  staminaPct: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** The OVR term of the full-time rating. */
export function liveRatingOvrTerm(ovr: number): number {
  return ovr >= 78 ? Math.min(0.28, (ovr - 78) * 0.02) : (ovr - 78) * 0.012;
}

export function computeLiveMatchRatings(params: {
  events: readonly MatchEvent[];
  myTeamId: string;
  players: readonly LiveRatingPlayer[];
  minute: number;
  /** per-player live morale (-3..+3) */
  morale?: Readonly<Record<string, number>> | null;
}): Record<string, number> {
  const { events, myTeamId, players, minute } = params;
  const goals = new Map<string, number>();
  const assists = new Map<string, number>();
  const saves = new Map<string, number>();
  const misses = new Map<string, number>();
  const yellows = new Map<string, number>();
  const ownGoals = new Map<string, number>();
  let gf = 0;
  let ga = 0;
  const bump = (m: Map<string, number>, id: string | undefined) => {
    if (id) m.set(id, (m.get(id) ?? 0) + 1);
  };
  for (const e of events) {
    if (e.minute > minute) continue;
    const mine = e.teamId === myTeamId;
    if (e.type === 'goal') {
      if (mine) {
        gf += 1;
        if (!e.isOwnGoal) {
          bump(goals, e.scorerId);
          bump(assists, e.assistId);
        }
      } else {
        ga += 1;
        if (e.isOwnGoal) bump(ownGoals, e.ownGoalPlayerId);
      }
    } else if (e.type === 'save' && mine) {
      bump(saves, e.scorerId);
    } else if (e.type === 'chance' && mine && (e.xgDelta ?? 0) >= LIVE_RATING_BIG_CHANCE_XG) {
      bump(misses, e.scorerId);
    } else if (e.type === 'yellow' && mine) {
      bump(yellows, e.scorerId);
    }
  }

  const matchEnd = minute > 90 ? 120 : 90;
  const out: Record<string, number> = {};
  for (const p of players) {
    const onFor = Math.max(0, minute - p.enteredAtMinute);
    const share = clamp(onFor / matchEnd, 0, 1);
    const back = p.position === 'GK' || p.position === 'DF';
    const resultTerm = gf > ga ? LIVE_RATING_LEADING : gf < ga ? LIVE_RATING_TRAILING : 0;
    const clean =
      ga === 0 && onFor >= 15 ? (back ? LIVE_RATING_CLEAN_BACK : p.position === 'MF' ? LIVE_RATING_CLEAN_MID : 0) : 0;
    const conceded = back ? Math.max(0, ga - 1) * LIVE_RATING_CONCEDED_BACK : 0;
    const tired =
      p.staminaPct < LIVE_RATING_TIRED_BELOW ? -(LIVE_RATING_TIRED_BELOW - p.staminaPct) * LIVE_RATING_TIRED_PER_PCT : 0;
    const morale = clamp(params.morale?.[p.id] ?? 0, -3, 3) * LIVE_RATING_MORALE_PER_POINT;
    const v =
      LIVE_RATING_BASE +
      liveRatingOvrTerm(p.ovr) +
      (resultTerm + clean) * share +
      (goals.get(p.id) ?? 0) * LIVE_RATING_GOAL +
      (assists.get(p.id) ?? 0) * LIVE_RATING_ASSIST +
      (p.position === 'GK' ? (saves.get(p.id) ?? 0) * LIVE_RATING_SAVE : 0) +
      (misses.get(p.id) ?? 0) * LIVE_RATING_BIG_MISS +
      (yellows.get(p.id) ?? 0) * LIVE_RATING_YELLOW +
      (ownGoals.get(p.id) ?? 0) * LIVE_RATING_OWN_GOAL +
      conceded +
      tired +
      morale;
    out[p.id] = Math.round(clamp(v, LIVE_RATING_MIN, LIVE_RATING_MAX) * 10) / 10;
  }
  return out;
}

/** Players booked so far (the strip's card badge). */
export function bookedPlayerIds(events: readonly MatchEvent[], myTeamId: string, minute: number): Set<string> {
  const out = new Set<string>();
  for (const e of events) {
    if (e.minute > minute || e.teamId !== myTeamId) continue;
    if (e.type === 'yellow' && e.scorerId) out.add(e.scorerId);
  }
  return out;
}

export function formatLiveRating(v: number): string {
  return v.toFixed(1);
}

/** Strip tone for a rating. */
export function liveRatingTone(v: number): 'top' | 'good' | 'plain' | 'poor' {
  if (v >= 8) return 'top';
  if (v >= 7) return 'good';
  if (v >= 6) return 'plain';
  return 'poor';
}
