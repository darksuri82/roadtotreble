/**
 * v12.82.0 what the 2D pitch showed of my tactical choices: per-player counts of the live-played
 * halves (touches, passes, shots, take-ons; v12.84.0 regains, the line's steps, their ace) and the
 * post-match line for the core axis (attacking or defensive).
 * Read-only telemetry of the simulation (never fed back into it).
 */
import type { LivePitchAceTrace, LivePitchPlayerTrace, LivePitchTrace, LiveTacticMarks, TacticId } from '../types/league';
import { isDefensiveFocalMode, type FocalPointMode, type PostMatchTacticTrace } from '../types/tactics';
import { findOpponentAce } from './pitchCoreAxis';
import type { PitchSimState } from './pitchSimTypes';

export type { LivePitchAceTrace, LivePitchPlayerTrace, LivePitchTrace };

function readSideMarks(state: PitchSimState, isHome: boolean): LiveTacticMarks {
  const side = isHome ? 'home' : 'away';
  const marks = state.stats.sideMarks?.[side];
  return {
    oneTouch: state.stats.passLedger?.[side].one_touch.ok ?? 0,
    oppHalfWins: marks?.oppHalfWins ?? 0,
    behindAttacks: marks?.behindAttacks ?? 0,
    wideAttacks: marks?.wideAttacks ?? 0,
  };
}

function sumMarks(a: LiveTacticMarks | undefined, b: LiveTacticMarks | undefined): LiveTacticMarks | undefined {
  if (!a || !b) return a ?? b;
  return {
    oneTouch: a.oneTouch + b.oneTouch,
    oppHalfWins: a.oppHalfWins + b.oppHalfWins,
    behindAttacks: a.behindAttacks + b.behindAttacks,
    wideAttacks: a.wideAttacks + b.wideAttacks,
  };
}

/** v15.7 the one thing each tactic is about, counted on the pitch (a balanced side has no such thing). */
const TACTIC_MARKS: Partial<Record<TacticId, { key: keyof LiveTacticMarks; label: string }>> = {
  possession: { key: 'oneTouch', label: '원터치 패스' },
  counter: { key: 'behindAttacks', label: '뒷공간 공격' },
  gegenpressing: { key: 'oppHalfWins', label: '상대 진영에서 뺏은 공' },
  wingplay: { key: 'wideAttacks', label: '측면 공격' },
};

const SINCE_LABELS = { 2: '후반', 3: '연장', 4: '연장 후반' } as const;

/** The full-time line on what my tactic did, next to the other side's count (null: nothing to show). */
export function readTacticMark(
  trace: LivePitchTrace | null | undefined,
  tactic: TacticId,
): { label: string; mine: number; theirs: number } | null {
  const mark = TACTIC_MARKS[tactic];
  if (!mark || !trace?.marks || !trace.oppMarks) return null;
  const mine = trace.marks[mark.key];
  const theirs = trace.oppMarks[mark.key];
  const since = trace.marksSince ? `${SINCE_LABELS[trace.marksSince]} ` : '';
  return mine + theirs > 0 ? { label: `${since}${mark.label}`, mine, theirs } : null;
}

/** One side's per-player counts of a pitch session (the slots map to the men on the pitch in it). */
export function extractPitchSideTrace(state: PitchSimState, isHome: boolean): LivePitchTrace {
  const agents = isHome ? state.homeAgents : state.awayAgents;
  const st = state.stats;
  const touches = isHome ? st.touchesBySlotHome : st.touchesBySlotAway;
  const passes = isHome ? st.passesBySlotHome : st.passesBySlotAway;
  const shots = isHome ? st.openPlayShotsBySlotHome : st.openPlayShotsBySlotAway;
  const takeOns = isHome ? st.takeOnsBySlotHome : st.takeOnsBySlotAway;
  // v12.84.0 the defensive core axis line: regains per man, the line's steps, their ace
  const core = st.coreAxis;
  const regains = core ? (isHome ? core.regainsBySlotHome : core.regainsBySlotAway) : null;
  const deepRegains = core ? (isHome ? core.deepRegainsBySlotHome : core.deepRegainsBySlotAway) : null;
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
      regains: regains?.[i] ?? 0,
      deepRegains: deepRegains?.[i] ?? 0,
    };
    byPlayerId[id] = row;
    if (i !== 0) teamTouches += row.touches;
    teamShots += row.shots;
  }
  const oppAgents = isHome ? state.awayAgents : state.homeAgents;
  const oppTouchArr = isHome ? st.touchesBySlotAway : st.touchesBySlotHome;
  const oppShotArr = isHome ? st.openPlayShotsBySlotAway : st.openPlayShotsBySlotHome;
  let oppTouches = 0;
  let oppShots = 0;
  for (const o of oppAgents) {
    if (o.slotIndex !== 0) oppTouches += oppTouchArr[o.slotIndex] ?? 0;
    oppShots += oppShotArr[o.slotIndex] ?? 0;
  }
  const ace = findOpponentAce(oppAgents);
  const oppAce: LivePitchAceTrace | null = ace
    ? {
        playerId: ace.profile.playerId,
        name: ace.profile.name,
        touches: oppTouchArr[ace.slotIndex] ?? 0,
        shots: oppShotArr[ace.slotIndex] ?? 0,
      }
    : null;
  return {
    byPlayerId,
    teamTouches,
    teamShots,
    trapSteps: core?.trapStepsBySide[isHome ? 0 : 1] ?? 0,
    // offside calls against the other side
    oppOffsides: st.offsideCallsBySide?.[isHome ? 1 : 0] ?? 0,
    oppTouches,
    oppShots,
    oppAce,
    marks: readSideMarks(state, isHome),
    oppMarks: readSideMarks(state, !isHome),
  };
}

/** Two sessions' reads of their ace: summed for the same man, else the busier one. */
function mergeAce(
  a: LivePitchAceTrace | null | undefined,
  b: LivePitchAceTrace | null | undefined,
): LivePitchAceTrace | null {
  if (!a) return b ? { ...b } : null;
  if (!b) return { ...a };
  if (a.playerId === b.playerId) {
    return { ...a, touches: a.touches + b.touches, shots: a.shots + b.shots };
  }
  return b.touches > a.touches ? { ...b } : { ...a };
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
    if (!p) {
      byPlayerId[id] = { ...r };
      continue;
    }
    const row: LivePitchPlayerTrace = {
      touches: p.touches + r.touches,
      passes: p.passes + r.passes,
      shots: p.shots + r.shots,
      takeOns: p.takeOns + r.takeOns,
    };
    // v12.84.0 regains only where a session counted them (an older trace keeps its shape)
    if (p.regains !== undefined || r.regains !== undefined) row.regains = (p.regains ?? 0) + (r.regains ?? 0);
    if (p.deepRegains !== undefined || r.deepRegains !== undefined) {
      row.deepRegains = (p.deepRegains ?? 0) + (r.deepRegains ?? 0);
    }
    byPlayerId[id] = row;
  }
  const merged: LivePitchTrace = {
    byPlayerId,
    teamTouches: a.teamTouches + b.teamTouches,
    teamShots: a.teamShots + b.teamShots,
  };
  const sumOpt = (x: number | undefined, y: number | undefined): number | undefined =>
    x === undefined && y === undefined ? undefined : (x ?? 0) + (y ?? 0);
  const trapSteps = sumOpt(a.trapSteps, b.trapSteps);
  if (trapSteps !== undefined) merged.trapSteps = trapSteps;
  const oppOffsides = sumOpt(a.oppOffsides, b.oppOffsides);
  if (oppOffsides !== undefined) merged.oppOffsides = oppOffsides;
  const oppTouches = sumOpt(a.oppTouches, b.oppTouches);
  if (oppTouches !== undefined) merged.oppTouches = oppTouches;
  const oppShots = sumOpt(a.oppShots, b.oppShots);
  if (oppShots !== undefined) merged.oppShots = oppShots;
  if (a.oppAce !== undefined || b.oppAce !== undefined) merged.oppAce = mergeAce(a.oppAce, b.oppAce);
  const marks = sumMarks(a.marks, b.marks);
  const oppMarks = sumMarks(a.oppMarks, b.oppMarks);
  if (marks) merged.marks = marks;
  if (oppMarks) merged.oppMarks = oppMarks;
  const since = b.marksSince ?? a.marksSince;
  if (since) merged.marksSince = since;
  return merged;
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
  const line: PostMatchTacticTrace = {
    playerId: focalPoint.playerId,
    playerName: params.playerName ?? '',
    mode: focalPoint.mode,
    touchSharePct: Math.round((row.touches / trace.teamTouches) * 100),
    shots: row.shots,
    teamShots: trace.teamShots,
    takeOns: row.takeOns,
    passes: row.passes,
  };
  // v12.84.0 a defensive core axis reads what he and his line did against them
  if (isDefensiveFocalMode(focalPoint.mode)) {
    const oppTouches = trace.oppTouches ?? 0;
    const ace = trace.oppAce ?? null;
    line.defense = {
      regains: row.regains ?? 0,
      deepRegains: row.deepRegains ?? 0,
      trapSteps: trace.trapSteps ?? 0,
      oppOffsides: trace.oppOffsides ?? 0,
      oppShots: trace.oppShots ?? 0,
      aceName: ace?.name ?? null,
      aceShots: ace?.shots ?? 0,
      aceTouchSharePct: ace && oppTouches > 0 ? Math.round((ace.touches / oppTouches) * 100) : 0,
    };
  }
  return line;
}
