/**
 * v15.7 where a side's spell on the ball began (won in play and how far up, or from a throw-in, a free
 * kick, a corner, the kick-off), and the things each side did that its tactic is about. Reads only: the
 * goal's name and the full-time line about my tactic come from here, nothing on the pitch does.
 */
import { PITCH_LENGTH_M, PITCH_WIDTH_M } from './pitchBallRoll';
import type { AttackRouteId } from '../types/league';
import type { PitchRestartKind, PitchSimState } from './pitchSimTypes';

export interface PitchBallWon {
  isHome: boolean;
  /** simTime the spell began */
  t: number;
  /** 0 = on his own goal line, 1 = on theirs */
  depth: number;
  /** null: won in play */
  from: PitchRestartKind | 'kick_off' | null;
}

/** What one side did of the things the tactics are about (its one-touch passes are in the pass ledger). */
export interface PitchSideMarks {
  /** balls won in play in the other side's half */
  oppHalfWins: number;
  /** attacks that went for the space behind their line / that went down the wing */
  behindAttacks: number;
  wideAttacks: number;
}

const WIDE_ROUTES: ReadonlySet<AttackRouteId> = new Set<AttackRouteId>(['early_cross', 'cutback', 'u_buildup_switch']);

/** A goal from a ball won in play this far up came from the press. */
export const HIGH_WIN_MIN_DEPTH = 0.6;
/** A ball counts as won once the side has kept it this long (a toe poked at it is not one) (s). */
export const BALL_WON_KEEP_SEC = 0.5;
/** A ball in from the wing: struck this far out from the middle (m), from this deep, into the box. */
export const WIDE_BALL_FROM_M = 15;
export const WIDE_BALL_MIN_DEPTH = 0.72;
const BOX_DEPTH = 1 - 16.5 / PITCH_LENGTH_M;
const BOX_HALF_WIDTH_M = 20.16;

function depthOf(isHome: boolean, x: number): number {
  return isHome ? x : 1 - x;
}

function marksOf(state: PitchSimState, isHome: boolean): PitchSideMarks {
  const marks = (state.stats.sideMarks ??= {
    home: { oppHalfWins: 0, behindAttacks: 0, wideAttacks: 0 },
    away: { oppHalfWins: 0, behindAttacks: 0, wideAttacks: 0 },
  });
  return isHome ? marks.home : marks.away;
}

/** Every step of a live-decided half, after the ball has moved: whose spell it is and where it began. */
export function stepBallWon(state: PitchSimState): void {
  const won = state.ballWon ?? null;
  if (state.kickoffPending) {
    state.ballWon = { isHome: state.kickoffPending.teamIsHome, t: state.simTime, depth: 0.5, from: 'kick_off' };
    return;
  }
  const released = state.restartReleasedAt;
  if (released && released !== state.ballWonRestartSeen) {
    state.ballWonRestartSeen = released;
    const { kind, teamIsHome, spotX } = released.restart;
    state.ballWon = { isHome: teamIsHome, t: released.simTime, depth: depthOf(teamIsHome, spotX), from: kind };
    return;
  }
  const { ownerIdx, ownerTeamIsHome, x } = state.ball;
  if (state.restart || ownerIdx === null || ownerTeamIsHome === null) return;
  if (!won || won.isHome !== ownerTeamIsHome) {
    state.ballWon = { isHome: ownerTeamIsHome, t: state.simTime, depth: depthOf(ownerTeamIsHome, x), from: won ? null : 'kick_off' };
    state.ballWonCounted = false;
    return;
  }
  if (!state.ballWonCounted && won.from === null && state.simTime - won.t >= BALL_WON_KEEP_SEC) {
    state.ballWonCounted = true;
    if (won.depth > 0.5) marksOf(state, won.isHome).oppHalfWins += 1;
  }
}

/** A pass struck from the wing into the box. */
export function isWideBall(isHome: boolean, from: { x: number; y: number }, to: { x: number; y: number }): boolean {
  const outM = (v: number) => Math.abs(v - 0.5) * PITCH_WIDTH_M;
  return (
    depthOf(isHome, from.x) >= WIDE_BALL_MIN_DEPTH &&
    outM(from.y) >= WIDE_BALL_FROM_M &&
    depthOf(isHome, to.x) >= BOX_DEPTH &&
    outM(to.y) <= BOX_HALF_WIDTH_M &&
    outM(to.y) < outM(from.y)
  );
}

/** A live attack begins: what the side is going for. */
export function noteAttackRoute(state: PitchSimState, isHome: boolean, route: AttackRouteId): void {
  if (route === 'through_ball') marksOf(state, isHome).behindAttacks += 1;
  else if (WIDE_ROUTES.has(route)) marksOf(state, isHome).wideAttacks += 1;
}
