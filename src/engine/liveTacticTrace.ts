/**
 * v12.82.0 what the 2D pitch showed of my tactical choices: per-player counts of the live-played
 * halves (touches, passes, shots, take-ons) and the post-match line for the attacking focal point.
 * Read-only telemetry of the simulation (never fed back into it).
 */
import type { LivePitchPlayerTrace, LivePitchTrace } from '../types/league';
import type { FocalPointMode, PostMatchTacticTrace } from '../types/tactics';
import type { PitchSimState } from './pitchSimTypes';

export type { LivePitchPlayerTrace, LivePitchTrace };

/** One side's per-player counts of a pitch session (the slots map to the men on the pitch in it). */
export function extractPitchSideTrace(state: PitchSimState, isHome: boolean): LivePitchTrace {
  const agents = isHome ? state.homeAgents : state.awayAgents;
  const st = state.stats;
  const touches = isHome ? st.touchesBySlotHome : st.touchesBySlotAway;
  const passes = isHome ? st.passesBySlotHome : st.passesBySlotAway;
  const shots = isHome ? st.openPlayShotsBySlotHome : st.openPlayShotsBySlotAway;
  const takeOns = isHome ? st.takeOnsBySlotHome : st.takeOnsBySlotAway;
  const byPlayerId: Record<string, LivePitchPlayerTrace> = {};
  let teamTouches = 0;
  let teamShots = 0;
  for (const a of agents) {
    const id = a.profile.playerId;
    if (!id) continue;
    const i = a.slotIndex;
    const row: LivePitchPlayerTrace = {
      touches: touches[i] ?? 0,
      passes: passes[i] ?? 0,
      shots: shots[i] ?? 0,
      takeOns: takeOns[i] ?? 0,
    };
    byPlayerId[id] = row;
    if (i !== 0) teamTouches += row.touches;
    teamShots += row.shots;
  }
  return { byPlayerId, teamTouches, teamShots };
}

/** Sum of two traces (sessions of one half, or the two halves); null when both are absent. */
export function mergeLivePitchTrace(
  a: LivePitchTrace | null | undefined,
  b: LivePitchTrace | null | undefined,
): LivePitchTrace | null {
  if (!a) return b ? { ...b, byPlayerId: { ...b.byPlayerId } } : null;
  if (!b) return { ...a, byPlayerId: { ...a.byPlayerId } };
  const byPlayerId: Record<string, LivePitchPlayerTrace> = { ...a.byPlayerId };
  for (const [id, r] of Object.entries(b.byPlayerId)) {
    const p = byPlayerId[id];
    byPlayerId[id] = p
      ? {
          touches: p.touches + r.touches,
          passes: p.passes + r.passes,
          shots: p.shots + r.shots,
          takeOns: p.takeOns + r.takeOns,
        }
      : { ...r };
  }
  return {
    byPlayerId,
    teamTouches: a.teamTouches + b.teamTouches,
    teamShots: a.teamShots + b.teamShots,
  };
}

/** Fewest side touches for a touch share to mean anything (a skipped match shows nothing). */
export const TACTIC_TRACE_MIN_TEAM_TOUCHES = 12;

/** The post-match line of the attacking focal point, from the live-played halves (null = nothing to show). */
export function buildFocalTacticTrace(params: {
  trace: LivePitchTrace | null | undefined;
  focalPoint: { playerId: string; mode: FocalPointMode } | null | undefined;
  playerName: string | null | undefined;
}): PostMatchTacticTrace | null {
  const { trace, focalPoint } = params;
  if (!trace || !focalPoint || trace.teamTouches < TACTIC_TRACE_MIN_TEAM_TOUCHES) return null;
  const row = trace.byPlayerId[focalPoint.playerId];
  if (!row) return null;
  return {
    playerId: focalPoint.playerId,
    playerName: params.playerName ?? '',
    mode: focalPoint.mode,
    touchSharePct: Math.round((row.touches / trace.teamTouches) * 100),
    shots: row.shots,
    teamShots: trace.teamShots,
    takeOns: row.takeOns,
    passes: row.passes,
  };
}
