/**
 * v12.79 match morale on the pitch.
 *
 * Each player's morale is read inside the sim from its own live record (goals, keeper saves, big
 * chances missed, bookings, the encouragements in force) on top of where he stood at the half's
 * kick-off, once a match minute - so it is the same at 1x / 2x / 4x. It only leans his choices: a
 * confident player shoots and takes his man on a little more readily, a shaken one gives it simple
 * sooner. How well he does any of it is still his attributes against the opponent.
 */
import type { MatchEvent } from '../types/league';
import {
  computeLiveMorale,
  LIVE_MORALE_MAX,
  LIVE_MORALE_MIN,
  MORALE_LIFT_FADE_PER_MIN,
  MORALE_RECOVERY_PER_MIN,
} from './liveMoraleEngine';
import type { PitchSimState } from './pitchSimTypes';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export {
  LIVE_CONFIDENCE_PASS_LEAN,
  LIVE_CONFIDENCE_SHOOT_LEAN,
  LIVE_CONFIDENCE_TAKE_ON_LEAN,
} from './pitchLiveConfidence';

/** The kick-off morale `minutes` into the half: a setback wears off, a lift fades (the live rates). */
export function driftMoraleBaseline(v: number, minutes: number): number {
  const dt = Math.max(0, minutes);
  if (v < 0) return Math.min(0, v + MORALE_RECOVERY_PER_MIN * dt);
  if (v > 0) return Math.max(0, v - MORALE_LIFT_FADE_PER_MIN * dt);
  return 0;
}

/** -1..1 confidence for a match morale of -3..3. */
export function moraleToConfidence(morale: number): number {
  return Math.round((clamp(morale, LIVE_MORALE_MIN, LIVE_MORALE_MAX) / LIVE_MORALE_MAX) * 1000) / 1000;
}

/** Re-reads every player's confidence at this match minute (called once a minute and after a re-sync). */
export function refreshPitchLiveMorale(state: PitchSimState, minute: number): void {
  const events: MatchEvent[] = state.liveEvents.map((e) => e.event);
  const elapsed = Math.max(0, minute - state.startMinute);
  for (const isHome of [true, false]) {
    const agents = isHome ? state.homeAgents : state.awayAgents;
    if (agents.length === 0) continue;
    const ids = agents.map((a) => a.profile.playerId);
    const orders = (isHome ? state.homeEncouragements : state.awayEncouragements) ?? [];
    const live = computeLiveMorale({
      events,
      userTeamId: isHome ? state.homeTeamId : state.awayTeamId,
      playerIds: ids,
      keeperId: agents[0].profile.playerId,
      minute,
      // the orders before this half are already in its kick-off morale
      encouragements: orders.filter((r) => r.minute >= state.startMinute),
    });
    const base = isHome ? state.homeMoraleBaseline : state.awayMoraleBaseline;
    for (const a of agents) {
      const id = a.profile.playerId;
      const m = driftMoraleBaseline(base?.[id] ?? 0, elapsed) + (live[id] ?? 0);
      a.profile.liveConfidence = moraleToConfidence(m);
    }
  }
}
