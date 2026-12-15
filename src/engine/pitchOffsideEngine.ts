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
/**
 * Level is onside; a body part beyond the line by more than this is offside. v12.58: one turf pixel
 * (1/1500 of the length, ~7 cm) - what the VAR picture shows is what is judged (was 0.004, ~0.4 m: a
 * man visibly beyond the drawn line was given onside).
 */
export const OFFSIDE_POSITION_TOLERANCE = 1 / 1500;
/** Pre-pass hold: attackers wait this far onside of the line (a stride inside it). */
export const OFFSIDE_HOLD_MARGIN = 0.008;
/** Line-breaker strikers and high off-ball IQ ride the line tighter. */
export const OFFSIDE_HOLD_MARGIN_ELITE = 0.006;

// ----------------------------------------------------------------------------
// v12.42.1 timed runs: the runner on the line reads the carrier and sets off a beat before the ball is
// played, so he is already at speed when it is. Too early and he is beyond the line when it is played -
// if the passer cannot see it (a tight one rarely can be seen from the ball) and plays it, he is flagged.
// How early he tends to go, and how much he varies, comes from his IQ, his role and his team's style.
// ----------------------------------------------------------------------------

/** He means to reach the line this long before the release he reads (0 = as the ball is played). */
export const TIMED_RUN_IDEAL_LEAD_SEC = 0;
/** An average runner errs this much on the early side (the ball is often played a beat before he reads it). */
export const TIMED_RUN_BASE_BIAS_SEC = 0.3;
/** The release he read has not come this long after it: he checks back onside. */
export const TIMED_RUN_GIVE_UP_SEC = 0.25;
/** After checking back he holds the line this long before timing another run. */
export const TIMED_RUN_REST_SEC = 1.2;
/** A released runner attacks the space this far beyond the line. */
export const TIMED_RUN_BEYOND = 0.07;
/** A runner within this of the line (behind it, ~12 m) can time a run off it. */
export const TIMED_RUN_RIDE_DEPTH = 0.12;

export interface TimedRunStyle {
  /** Football IQ of the runner (40..99). */
  iq: number;
  /** Lives on the last defender's shoulder (line-breaker / poacher): gambles a beat earlier. */
  shoulderRunner: boolean;
  /** Target man: he comes short for it, he does not gamble on the line. */
  targetMan: boolean;
  /** His team's style: -1 short .. +1 direct. */
  passLengthBias: number;
  /** His team's style: 0..1 urgency to break on the turnover. */
  counterSprintUrgency: number;
  /** His team's style: 0..1 patience on the ball. */
  buildUpPatience: number;
  /** A counter is on (the transition window is open): everybody goes sooner. */
  rushedCounter: boolean;
}

/** Mean timing error (seconds, + = early) of a runner of this style. */
export function resolveTimedRunBiasSec(style: TimedRunStyle): number {
  const iq = Math.min(99, Math.max(40, style.iq));
  return (
    TIMED_RUN_BASE_BIAS_SEC +
    (75 - iq) * 0.004 +
    (style.shoulderRunner ? 0.05 : 0) +
    (style.targetMan ? -0.08 : 0) +
    style.passLengthBias * 0.1 +
    (style.counterSprintUrgency - 0.5) * 0.2 -
    (style.buildUpPatience - 0.5) * 0.16 +
    (style.rushedCounter ? 0.06 : 0)
  );
}

/** Spread of his timing (seconds): a sharp runner is consistent, a low-IQ one is all over the place. */
export function resolveTimedRunSpreadSec(style: TimedRunStyle): number {
  const iq = Math.min(99, Math.max(40, style.iq));
  return (0.07 + (100 - iq) * 0.0035) * (style.rushedCounter ? 1.2 : 1);
}

/** The passer's picture of the line is this old: 0.55 s for the worst reader, 0.25 s for the best. */
export const PASSER_SCAN_LAG_MAX_SEC = 0.55;
export const PASSER_SCAN_LAG_MIN_SEC = 0.25;

/** How old the passer's picture of the runner and the line is when he plays it (by his IQ, 0..1). */
export function resolvePasserScanLagSec(iqNorm: number): number {
  const q = Math.min(1, Math.max(0, iqNorm));
  return PASSER_SCAN_LAG_MAX_SEC - (PASSER_SCAN_LAG_MAX_SEC - PASSER_SCAN_LAG_MIN_SEC) * q;
}

/**
 * Seconds a runner needs to cover `dist` from his speed `v0` toward it, accelerating at `accel` up to
 * `vMax` (he reads his own run-up: from deep, or from a standing start, he goes sooner).
 */
export function resolveRunUpSec(dist: number, v0: number, accel: number, vMax: number): number {
  if (dist <= 0) return 0;
  const vm = Math.max(0.02, vMax);
  const a = Math.max(0.05, accel);
  const v = Math.min(vm, Math.max(0, v0));
  const tAcc = (vm - v) / a;
  const dAcc = v * tAcc + 0.5 * a * tAcc * tAcc;
  if (dist <= dAcc) return (-v + Math.sqrt(v * v + 2 * a * dist)) / a;
  return tAcc + (dist - dAcc) / vm;
}

/**
 * How long before the release he reads coming he sets off: the ideal run-up plus his style's bias and a
 * deterministic draw of his spread (no match RNG is used, so the rest of the match stream is unchanged).
 */
export function resolveTimedRunLeadSec(key: string, style: TimedRunStyle): number {
  // three uniform draws make a bell-shaped one (sd 1); the salt leads so each key is mixed through
  const z = (hashUnit(`a|${key}`) + hashUnit(`b|${key}`) + hashUnit(`c|${key}`) - 1.5) * 2;
  return Math.max(0, TIMED_RUN_IDEAL_LEAD_SEC + resolveTimedRunBiasSec(style) + resolveTimedRunSpreadSec(style) * z);
}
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

/**
 * Restarts whose ball, received directly, can never produce an offside offence (Law 11.3: throw-in,
 * goal kick, corner kick). A penalty kick is not one of them in the Law: it is listed because nobody but
 * the kicker may be ahead of the ball when it is taken, so no picture is needed for it.
 */
export const OFFSIDE_EXEMPT_RESTARTS = ['throw_in', 'goal_kick', 'corner_kick', 'penalty_kick'] as const;

/**
 * v12.58 only a scripted (multiplayer) Director route is exempt from the open-play judgement: a live
 * attack (`director.live`) is open play and is judged like any other pass.
 */
export function isScriptedDirectorActive(state: Pick<PitchSimState, 'director'>): boolean {
  return state.director !== null && state.director !== undefined && !state.director.live;
}

/** What set the line in a picture: the second-last opponent, the ball, or halfway. */
export function resolveOffsideLineSource(
  defenderX: number,
  ballX: number,
  attackIsHome: boolean,
): 'defender' | 'ball' | 'halfway' {
  const dDef = depthOf(attackIsHome, defenderX);
  const dBall = depthOf(attackIsHome, ballX);
  if (dDef >= dBall && dDef >= OFFSIDE_HALFWAY_X) return 'defender';
  if (dBall >= OFFSIDE_HALFWAY_X) return 'ball';
  return 'halfway';
}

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
  defenders: ReadonlyArray<Pick<PlayerAgentState, 'x' | 'y'> & { slotIndex?: number; sentOff?: boolean }>,
  attackIsHome: boolean,
): { idx: number; x: number; y: number } {
  let firstIdx = -1;
  let firstDepth = -Infinity;
  let secondIdx = -1;
  let secondDepth = -Infinity;
  for (let i = 0; i < defenders.length; i += 1) {
    // v12.51 a man walking off after a red card plays nobody onside
    if (defenders[i].sentOff) continue;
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
  defenders: ReadonlyArray<Pick<PlayerAgentState, 'x' | 'y'> & { sentOff?: boolean }>,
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
  params: {
    passerIsHome: boolean;
    passerIdx: number;
    flightType: BallFlightType;
    physicalBounce?: boolean;
    targetIdx?: number | null;
  },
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
  state.passOffsideSnapshot.targetIdx = params.targetIdx ?? null;
  state.stats.offsideSnapshots = (state.stats.offsideSnapshots ?? 0) + 1;
}

/**
 * v12.58 Law 11.2: a shot is the ball played by a team-mate too. A man who stood offside when it was
 * struck and plays the rebound off the keeper's save, the frame or a defender's deflection commits an
 * offence. Called by the shot launch right after the shooter's touch was recorded. If the shooter was
 * himself offside when the pass to him was played, that pending picture stays: his shot is the offence.
 */
export function recordShotOffsideSnapshot(state: PitchSimState, shooterIsHome: boolean, shooterIdx: number): void {
  if (state.kickoffPending) return;
  const pending = state.passOffsideSnapshot;
  if (
    pending &&
    pending.attackIsHome === shooterIsHome &&
    pending.passerIdx !== shooterIdx &&
    pending.offsideIdxs.includes(shooterIdx) &&
    (state.ball.touchSeq ?? 0) > pending.seq
  ) {
    return;
  }
  const snap = buildOffsideSnapshot(state, shooterIsHome, shooterIdx);
  snap.shot = true;
  snap.targetIdx = null;
  state.passOffsideSnapshot = snap;
  state.stats.offsideShotSnapshots = (state.stats.offsideShotSnapshots ?? 0) + 1;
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
    director: isScriptedDirectorActive(state),
    lineSource: resolveOffsideLineSource(second.x, ball.x, attackIsHome),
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
 * v12.42.1 Law 11 "interfering with an opponent": the man the ball was played to, offside when it was
 * played, is still penalised when a defender reaches it first while he is right there challenging for it
 * (within this radius of the ball at the defender's touch).
 */
export const OFFSIDE_CHALLENGE_RADIUS = 0.045;
/** ... closer than this (~1.2 m) he is in it anyway; further out he must be closing on the ball this fast. */
export const OFFSIDE_CHALLENGE_NEAR = 0.012;
export const OFFSIDE_CHALLENGE_CLOSING_SPEED = 0.02;

/**
 * The first touch after a pass (or shot) decides it: a team-mate who was in an offside position when the
 * ball was played is penalised. An opponent's deliberate play clears the picture unless the offside
 * target was challenging him for the ball; v12.58 Law 11.2: a deflection off an opponent or a deliberate
 * save does not - the picture stands and the next touch decides. The passer's own touch, a dead ball or a
 * scripted Director route clears it too.
 */
export function stepOffsideWatch(state: PitchSimState): PitchOffsideCall | null {
  const snap = state.passOffsideSnapshot;
  if (!snap) return null;
  if (snap.director !== isScriptedDirectorActive(state) || state.restart || state.kickoffPending) {
    state.passOffsideSnapshot = null;
    return null;
  }
  const ball = state.ball;
  const seq = ball.touchSeq ?? 0;
  if (seq <= snap.seq) return null;
  if (snap.director) {
    state.passOffsideSnapshot = null;
    return null;
  }
  if (ball.lastTouchTeamIsHome !== snap.attackIsHome) {
    const kind = ball.lastTouchKind ?? 'play';
    if (kind !== 'play') {
      const challenge = resolveOffsideChallenge(state, snap);
      if (challenge) {
        state.passOffsideSnapshot = null;
        return challenge;
      }
      // the ball came off him: the phase goes on from the same picture
      snap.seq = seq;
      state.stats.offsideDeflectionKeeps = (state.stats.offsideDeflectionKeeps ?? 0) + 1;
      return null;
    }
    state.passOffsideSnapshot = null;
    return resolveOffsideChallenge(state, snap);
  }
  state.passOffsideSnapshot = null;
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

/** The offside target challenging the defender who reached the ball first (Law 11 interference), if any. */
function resolveOffsideChallenge(state: PitchSimState, snap: PitchOffsideSnapshot): PitchOffsideCall | null {
  const idx = snap.targetIdx;
  if (idx === null || idx === undefined || idx === snap.passerIdx || !snap.offsideIdxs.includes(idx)) return null;
  const offender = (snap.attackIsHome ? state.homeAgents : state.awayAgents)[idx];
  if (!offender) return null;
  const dx = state.ball.x - offender.x;
  const dy = state.ball.y - offender.y;
  const dist = Math.hypot(dx, dy);
  if (dist > OFFSIDE_CHALLENGE_RADIUS) return null;
  // he has to be going for it (closing on the ball), not jogging back out of play
  if (dist > OFFSIDE_CHALLENGE_NEAR && (offender.vx * dx + offender.vy * dy) / dist < OFFSIDE_CHALLENGE_CLOSING_SPEED) return null;
  state.stats.offsideChallengeCalls = (state.stats.offsideChallengeCalls ?? 0) + 1;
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
