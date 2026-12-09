import type {
  BallFlightType,
  PitchOffsideSnapshot,
  PitchSimState,
  PlayerAgentState,
} from './pitchSimTypes';

// ============================================================================
// v12.42 FIFA Law 11 - offside
// ----------------------------------------------------------------------------
// A player is in an offside position when any part of him that can score is in the opponents' half
// and nearer to their goal line than both the ball and the second-last opponent (the keeper counts).
// Being there is no offence: he is penalised only when, at the moment a team-mate plays the ball, he
// is in that position and then becomes involved (here: he is the next player to touch the ball).
// No offence from a throw-in, goal kick or corner kick, nor when the ball comes to him from a
// deliberate play / deflection of an opponent. The restart is an indirect free kick to the defending
// side where the offence happened.
// ============================================================================

/** Halfway line: a player in his own half is never in an offside position. */
export const OFFSIDE_HALFWAY_X = 0.5;
/** Level is onside; a body part beyond the line by more than this (~0.4 m) is offside. */
export const OFFSIDE_POSITION_TOLERANCE = 0.004;
/** Pre-pass hold: attackers wait this far onside of the line (a stride inside it). */
export const OFFSIDE_HOLD_MARGIN = 0.008;
/** Line-breaker strikers and high off-ball IQ ride the line tighter. */
export const OFFSIDE_HOLD_MARGIN_ELITE = 0.006;
/** A low-IQ or over-eager runner sometimes leaves this much too early and gets caught. */
export const OFFSIDE_EARLY_LEAVE_MIN = 0.008;
export const OFFSIDE_EARLY_LEAVE_MAX = 0.016;
/** VAR: only close calls (within ~1.7 m) in the final third are reviewed, at most once per 35 s. */
export const VAR_REVIEW_CLOSE_MARGIN = 0.018;
export const VAR_REVIEW_MIN_DEPTH = 0.72;
export const VAR_REVIEW_COOLDOWN_SEC = 35;
export const VAR_REVIEW_MIN_SEC = 1.8;
export const VAR_REVIEW_MAX_SEC = 2.2;
/** The verdict replaces `VAR CHECK` this long into the review. */
export const VAR_VERDICT_AT_SEC = 0.9;
/** Render-only slow motion while the review picture is up (the fixed 1/60 s sim step is untouched). */
export const VAR_REVIEW_SLOWMO_PACE = 0.22;
/** A Director `var_offside` scorer really stands 0.5 - 1.5 m beyond the line when the pass is struck. */
export const DIRECTOR_VAR_OFFSIDE_MIN_EXCESS = 0.0048;
export const DIRECTOR_VAR_OFFSIDE_MAX_EXCESS = 0.014;
/** Any Director goal / save / chance scorer is at least level when the pass is struck. */
export const DIRECTOR_ONSIDE_HOLD_MARGIN = 0.006;

export const VAR_CHECK_TITLE = 'VAR CHECK · 오프사이드 판독 중';
export const VAR_VERDICT_TITLE_IFK = 'VAR 판정 · 오프사이드 (간접 프리킥)';
export const VAR_VERDICT_TITLE_NO_GOAL = 'VAR 판정 · 오프사이드 (NO GOAL)';

/** Restarts that can never produce an offside offence (Law 11.3). */
export const OFFSIDE_EXEMPT_RESTARTS = ['throw_in', 'goal_kick', 'corner_kick', 'penalty_kick'] as const;

function depthOf(attackIsHome: boolean, x: number): number {
  return attackIsHome ? x : 1 - x;
}

function xOfDepth(attackIsHome: boolean, depth: number): number {
  return attackIsHome ? depth : 1 - depth;
}

/**
 * The second-last opponent of the defending side (all 11, keeper counted): the one with the second
 * greatest depth toward the attacked goal line.
 */
export function resolveSecondLastDefender(
  defenders: ReadonlyArray<Pick<PlayerAgentState, 'x' | 'y'> & { slotIndex?: number }>,
  attackIsHome: boolean,
): { idx: number; x: number; y: number } {
  let firstIdx = -1;
  let firstDepth = -Infinity;
  let secondIdx = -1;
  let secondDepth = -Infinity;
  for (let i = 0; i < defenders.length; i += 1) {
    const d = depthOf(attackIsHome, defenders[i].x);
    if (d > firstDepth) {
      secondIdx = firstIdx;
      secondDepth = firstDepth;
      firstIdx = i;
      firstDepth = d;
    } else if (d > secondDepth) {
      secondIdx = i;
      secondDepth = d;
    }
  }
  if (secondIdx < 0) {
    return { idx: firstIdx, x: firstIdx >= 0 ? defenders[firstIdx].x : OFFSIDE_HALFWAY_X, y: 0.5 };
  }
  const def = defenders[secondIdx];
  return { idx: def.slotIndex ?? secondIdx, x: def.x, y: def.y };
}

/**
 * Offside line X: the second-last defender, the ball and the halfway line - whichever is nearest the
 * attacked goal line (home attacks +x).
 */
export function computeOffsideLineX(
  defenders: ReadonlyArray<Pick<PlayerAgentState, 'x' | 'y'>>,
  ballX: number,
  attackIsHome: boolean,
): number {
  const second = resolveSecondLastDefender(defenders, attackIsHome);
  const depth = Math.max(
    depthOf(attackIsHome, second.x),
    depthOf(attackIsHome, ballX),
    OFFSIDE_HALFWAY_X,
  );
  return xOfDepth(attackIsHome, depth);
}

/** How far beyond the line the player stands (pitch units; <= 0 level or onside). */
export function resolveOffsideExcess(playerX: number, offsideLineX: number, attackIsHome: boolean): number {
  return depthOf(attackIsHome, playerX) - depthOf(attackIsHome, offsideLineX);
}

/** Own half is always onside; otherwise offside beyond the line by more than the tolerance. */
export function isInOffsidePosition(playerX: number, offsideLineX: number, attackIsHome: boolean): boolean {
  if (depthOf(attackIsHome, playerX) <= OFFSIDE_HALFWAY_X) return false;
  return resolveOffsideExcess(playerX, offsideLineX, attackIsHome) > OFFSIDE_POSITION_TOLERANCE;
}

/** The furthest X an attacker may hold before the pass (the line, a stride on the onside side). */
export function resolveOnsideHoldX(offsideLineX: number, attackIsHome: boolean, margin: number): number {
  const depth = Math.max(OFFSIDE_HALFWAY_X, depthOf(attackIsHome, offsideLineX) - margin);
  return xOfDepth(attackIsHome, depth);
}

/** The live offside line for `attackIsHome` right now (defending side's 11 + the ball). */
export function computeLiveOffsideLineX(state: PitchSimState, attackIsHome: boolean): number {
  const defenders = attackIsHome ? state.awayAgents : state.homeAgents;
  return computeOffsideLineX(defenders, state.ball.x, attackIsHome);
}

/**
 * Called by launchBallFlight right after the kicker's touch was recorded: freezes the offside picture
 * of a pass (Director passes too, for telemetry and the VAR picture). Throw-ins, goal kicks, corners,
 * kick-offs, shots and rebounds never create one.
 */
export function recordPassOffsideSnapshot(
  state: PitchSimState,
  params: { passerIsHome: boolean; passerIdx: number; flightType: BallFlightType; physicalBounce?: boolean },
): void {
  if (params.physicalBounce) return;
  if (params.flightType === 'shot' || params.flightType === 'carry' || state.kickoffPending) {
    state.passOffsideSnapshot = null;
    return;
  }
  const released = state.restartReleasedAt;
  if (
    released &&
    released.simTime === state.simTime &&
    released.restart.teamIsHome === params.passerIsHome &&
    released.restart.kind !== 'free_kick'
  ) {
    state.passOffsideSnapshot = null;
    return;
  }
  state.passOffsideSnapshot = buildOffsideSnapshot(state, params.passerIsHome, params.passerIdx);
  state.stats.offsideSnapshots = (state.stats.offsideSnapshots ?? 0) + 1;
}

/** The offside picture for `attackIsHome` with the ball where it is now (kicker `passerIdx`). */
export function buildOffsideSnapshot(
  state: PitchSimState,
  attackIsHome: boolean,
  passerIdx: number,
): PitchOffsideSnapshot {
  const attackers = attackIsHome ? state.homeAgents : state.awayAgents;
  const defenders = attackIsHome ? state.awayAgents : state.homeAgents;
  const ball = state.ball;
  const second = resolveSecondLastDefender(defenders, attackIsHome);
  const lineX = computeOffsideLineX(defenders, ball.x, attackIsHome);
  const offsideIdxs: number[] = [];
  const attackerX: number[] = [];
  const attackerY: number[] = [];
  for (let i = 0; i < attackers.length; i += 1) {
    const a = attackers[i];
    attackerX.push(a.x);
    attackerY.push(a.y);
    if (i === passerIdx) continue;
    if (isInOffsidePosition(a.x, lineX, attackIsHome)) offsideIdxs.push(i);
  }
  return {
    seq: ball.touchSeq ?? 0,
    attackIsHome,
    passerIdx,
    lineX,
    defenderIdx: second.idx,
    defenderLineX: second.x,
    defenderY: second.y,
    ballX: ball.x,
    ballY: ball.y,
    offsideIdxs,
    attackerX,
    attackerY,
    simTime: state.simTime,
    director: state.director !== null,
  };
}

export interface PitchOffsideCall {
  attackIsHome: boolean;
  offenderIdx: number;
  /** How far beyond the line he stood when the ball was played. */
  margin: number;
  /** Where he became involved (indirect free kick spot). */
  spotX: number;
  spotY: number;
  snapshot: PitchOffsideSnapshot;
}

/**
 * The first touch after a pass decides it: a team-mate who was in an offside position when the ball
 * was played is penalised. An opponent's touch (deliberate play / deflection), the passer's own touch,
 * a dead ball or a Director route clears the picture.
 */
export function stepOffsideWatch(state: PitchSimState): PitchOffsideCall | null {
  const snap = state.passOffsideSnapshot;
  if (!snap) return null;
  if (snap.director !== (state.director !== null) || state.restart || state.kickoffPending) {
    state.passOffsideSnapshot = null;
    return null;
  }
  const ball = state.ball;
  if ((ball.touchSeq ?? 0) <= snap.seq) return null;
  state.passOffsideSnapshot = null;
  if (snap.director) return null;
  if (ball.lastTouchTeamIsHome !== snap.attackIsHome) return null;
  const idx = ball.lastTouchIdx;
  if (idx === snap.passerIdx || !snap.offsideIdxs.includes(idx)) return null;
  const offender = (snap.attackIsHome ? state.homeAgents : state.awayAgents)[idx];
  if (!offender) return null;
  return {
    attackIsHome: snap.attackIsHome,
    offenderIdx: idx,
    margin: resolveOffsideExcess(snap.attackerX[idx] ?? offender.x, snap.lineX, snap.attackIsHome),
    spotX: offender.x,
    spotY: offender.y,
    snapshot: snap,
  };
}

/** Is this offside call worth a VAR review (close, in the final third, cooldown over)? */
export function shouldReviewOffsideWithVar(
  call: Pick<PitchOffsideCall, 'attackIsHome' | 'margin' | 'spotX'>,
  cooldown: number,
): boolean {
  return (
    cooldown <= 0 &&
    call.margin <= VAR_REVIEW_CLOSE_MARGIN &&
    depthOf(call.attackIsHome, call.spotX) >= VAR_REVIEW_MIN_DEPTH
  );
}

/** Banner line of a VAR review at `timer` seconds. */
export function resolveVarReviewTitle(timer: number, fromDirector: boolean): string {
  if (timer < VAR_VERDICT_AT_SEC) return VAR_CHECK_TITLE;
  return fromDirector ? VAR_VERDICT_TITLE_NO_GOAL : VAR_VERDICT_TITLE_IFK;
}

/**
 * Deterministic 0..1 from a string key (the Director's var_offside depth is picked without drawing
 * from the match RNG, so the rest of the match stream is unchanged).
 */
export function hashUnit(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10007) / 10007;
}

/** How far beyond the line a Director var_offside scorer runs before the pass (0.0060 - 0.0125). */
export function resolveDirectorVarOffsideExcess(key: string): number {
  return 0.006 + hashUnit(key) * 0.0065;
}
