// ============================================================================
// v12.42 Active goalkeeper: sweeping out to loose / slow balls, claiming crosses, the 1v1 rush, and
// angle tracking while the Director plays a highlight (never touching a confirmed outcome).
// ============================================================================

import { isInsidePenaltyBox, PENALTY_BOX_DEPTH, PENALTY_BOX_HALF_WIDTH } from './pitchBallRoll';
import { isBallOutOfPlay, isLongBallTargetMan, STRONG_TARGET_MAN_AER } from './pitchRestartEngine';
import {
  applyAgentSteering,
  atkX,
  catchBallInKeeperHands,
  claimBallForKeeper,
  clamp,
  getAttackDepth,
  bodyGapM,
  FOOT_REACH_M,
  GK_HANDS_REACH_M,
  INTERCEPT_MAX_Z,
  isLooseBall,
  launchBallFlight,
  lerp,
  nextSimRng,
  predictLooseBallMeetPoint,
  recordBallTouch,
  setAgentPose,
  GK_HELD_BALL_Z,
  GK_HOLD_BOUNCE_CYCLE_SEC,
  isKeeperHeldBounceCycleDone,
  isKeeperHoldPose,
  isLiveOpenPlay,
  resolveKeeperHoldGait,
} from './pitchSkillBallPhysics';
import { meterDist, PITCH_LENGTH_M, PITCH_WIDTH_M } from './pitchBallRoll';
import { resolveAgentComposure, resolveAgentFootballIq } from './pitchTacticalParams';
import { hashUnit } from './pitchOffsideEngine';
import { isKeeperBeaten } from './pitchOneOnOne';
import { dressKeeperPunch } from './pitchMotionDress';
import type {
  PitchKeeperDistribution,
  PitchKeeperDistributionMode,
  PitchSimState,
  PlayerAgentState,
  TeamTacticalDoctrine,
} from './pitchSimTypes';

/** A loose / slow ball the keeper sweeps out to must be this close to his goal line (sweeper keeper 0.26). */
export const GK_RUSH_MAX_DEPTH = 0.19;
export const GK_RUSH_MAX_DEPTH_SWEEPER = 0.26;
export const GK_RUSH_MAX_Y_OFFSET = 0.3;
/** He goes when he gets there no later than this after the quickest opponent. */
export const GK_RUSH_ETA_MARGIN = 0.06;
/** Flat out off the line (sprintDemand 1.0). */
export const GK_RUSH_SPEED_BOOST = 1.15;
/** A pass this slow (or slower) is one he can come for. */
export const GK_SLOW_PASS_MAX_SPEED = 0.22;
/** With an opponent this close to the ball he clears it first time (gk_sweep_clear). */
export const GK_FIRST_TIME_CLEAR_OPP_DIST = 0.06;
export const GK_FIRST_TIME_CLEAR_REACH = 0.026;
/** Crosses dropping into this zone (own depth <= 0.095, |y - 0.5| <= 0.16) are his. */
export const GK_CLAIM_MAX_DEPTH = 0.095;
export const GK_CLAIM_MAX_Y_OFFSET = 0.16;
export const GK_CLAIM_MAX_Z = 0.42;
export const GK_CLAIM_REACH = 0.034;
/** v12.52 a claimed cross is caught at the top of his leap: his hands reach this far from his centre (m). */
export const GK_CLAIM_REACH_M = 1.8;
/** v12.52 the low collapse onto a long touch reaches the ball at his full length (m). */
export const GK_SMOTHER_REACH_M = 1.8;
/** 1v1: a carrier through on goal inside this own depth brings him off his line along the bisector. */
export const GK_ONE_V_ONE_MAX_DEPTH = 0.2;
export const GK_ONE_V_ONE_DEPTH_MIN = 0.06;
export const GK_ONE_V_ONE_DEPTH_MAX = 0.12;
export const GK_ONE_V_ONE_DEPTH_MAX_SWEEPER = 0.15;
/** A touch this long (ball-to-carrier) with the ball this close to him: he dives / sweeps at it. */
export const GK_LONG_TOUCH_DIST = 0.022;
export const GK_LONG_TOUCH_REACH = 0.075;
/** Pressed keeper: an opponent within 0.15 makes him decide within 0.25s. */
export const GK_PRESSED_RADIUS = 0.15;
export const GK_PRESSED_DECISION_SEC = 0.25;
/**
 * v12.45 a loose ball at his feet (<= 0.032, below 0.22) is taken at once: in his box with the hands
 * (scoop / mid catch, 0 ms), or cleared first time when an opponent is within 0.065.
 */
export const GK_LOOSE_CLAIM_REACH = 0.032;
export const GK_LOOSE_CLAIM_MAX_Z = 0.22;
export const GK_LOOSE_CLEAR_OPP_DIST = 0.065;
/** In his box he comes for a slow loose ball when no team-mate is clearly closer and facing it. */
export const GK_BOX_LOOSE_MAX_SPEED = 0.26;
export const GK_BOX_MATE_CLEARLY_CLOSER_SEC = 0.12;
/** A cross with an opponent this close to the drop is punched, not caught. */
export const GK_PUNCH_CONTEST_DIST = 0.042;
export const GK_PUNCH_MIN_Z = 0.18;
/** How hard a punch leaves the fists: up the pitch and toward his side (m/s). */
export const GK_PUNCH_OUT_MS = 19;
export const GK_PUNCH_WIDE_MS = 8;
/** 1v1: he spreads himself (star block) once the carrier is this close. */
export const GK_SPREAD_CARRIER_DIST = 0.06;
/**
 * v12.54 1v1 composure: inside this gap he stops coming and holds his ground, set low, for 0.35-0.75 s
 * by his composure - the striker has to commit first (closer than the spread gap, the block goes in).
 */
export const GK_HOLD_GROUND_START_DIST = 0.105;
export const GK_HOLD_GROUND_MIN_SEC = 0.35;
export const GK_HOLD_GROUND_MAX_SEC = 0.75;
/** v12.54 the split-step set: an opponent on the ball within ~22 m of goal, not yet in his face. */
export const GK_SPLIT_STEP_MAX_DEPTH = 0.21;
export const GK_SPLIT_STEP_MAX_Y_OFFSET = 0.26;
export const GK_SPLIT_STEP_MIN_GAP_M = 7;
export const GK_SPLIT_STEP_MAX_GK_SPEED_MS = 3.2;
export const GK_SPLIT_STEP_COOLDOWN_SEC = 3.0;
export const GK_SPLIT_STEP_SEC = 0.32;
/**
 * v12.54 the ball at his feet under a press: a composed keeper rolls it under his sole while the man is
 * still 6-12 m away (the press is drawn in, the lane behind it opens), and with the man on top of him
 * (< 3 m) sells the clearance and cuts it past him (the presser is wrong-footed).
 */
export const GK_SOLE_BAIT_MIN_DIST = 0.06;
export const GK_SOLE_BAIT_MAX_DIST = 0.12;
export const GK_SOLE_BAIT_MIN_COMPOSURE = 66;
export const GK_SOLE_BAIT_MIN_SEC = 0.35;
export const GK_SOLE_BAIT_MAX_SEC = 0.6;
export const GK_FAKE_CUT_MAX_DIST = 0.03;
export const GK_FAKE_CUT_MIN_COMPOSURE = 74;
export const GK_FAKE_CUT_SEC = 0.5;
export const GK_FAKE_CUT_WRONG_FOOT_SEC = 0.45;
export const GK_FOOT_COMPOSURE_COOLDOWN_SEC = 6;
/** v12.54 the wave up the pitch (calm / punt holds with 3+ of his own still deep) and the bounce. */
export const GK_WAVE_PUSH_UP_AT_SEC = 0.35;
export const GK_WAVE_PUSH_UP_SEC = 0.55;
export const GK_WAVE_DEEP_DEPTH = 0.34;
export const GK_WAVE_MAX_SPEED_MS = 1.0;
export const GK_HOLD_BOUNCE_FROM_SEC = 0.3;
/** He starts a bounce only with this much of his hold left (the release then waits for the catch). */
export const GK_HOLD_BOUNCE_MIN_LEFT_SEC = 0.55;
export const GK_HOLD_BOUNCE_SHARE = 0.55;
/** v12.58 how long into a hold he may still stand to bounce it / wave the line up before walking it out (s). */
export const GK_HOLD_SETTLE_MAX_SEC = 1.4;
/** Inside his own penalty area (16.5m x 40.3m on 105 x 68) - v12.54 the shared Law 1 box. */
const OWN_BOX_DEPTH = PENALTY_BOX_DEPTH;
const OWN_BOX_HALF_WIDTH = PENALTY_BOX_HALF_WIDTH;

export interface GoalkeeperStepContext {
  state: PitchSimState;
  isHome: boolean;
  agents: PlayerAgentState[];
  oppAgents: PlayerAgentState[];
  doctrine: TeamTacticalDoctrine;
  dt: number;
}

export function isSweeperKeeper(gk: PlayerAgentState): boolean {
  return gk.profile.assignedRole === 'sweeper_keeper' || gk.profile.sweeperGkBias > 0.55;
}

/**
 * The point `depth` (in pitch-length units) out from the centre of his goal on the line to the ball,
 * measured in metres so the angle is the real one on a 105 x 68 pitch.
 */
export function resolveKeeperBisectorPoint(
  isHome: boolean,
  ballX: number,
  ballY: number,
  depth: number,
): { x: number; y: number } {
  const goalX = isHome ? 0 : 1;
  const mx = (ballX - goalX) * 105;
  const my = (ballY - 0.5) * 68;
  const len = Math.max(1e-6, Math.hypot(mx, my));
  const r = depth * 105;
  return {
    x: clamp(goalX + ((mx / len) * r) / 105, 0.02, 0.98),
    y: clamp(0.5 + ((my / len) * r) / 68, 0.3, 0.7),
  };
}

/** Angle-tracking depth off the line: 0.035 with the ball close, 0.065 with it far away. */
export function resolveKeeperTrackingDepth(ballOwnDepth: number): number {
  return 0.035 + clamp((ballOwnDepth - 0.1) / 0.4, 0, 1) * 0.03;
}

function etaOf(agent: PlayerAgentState, x: number, y: number, boost = 1): number {
  return Math.hypot(agent.x - x, agent.y - y) / Math.max(0.06, agent.profile.baseMaxSpeed * boost);
}

function nearestOutfieldDist(agents: readonly PlayerAgentState[], x: number, y: number): number {
  let best = 9;
  for (let i = 1; i < agents.length; i += 1) {
    if (agents[i].sentOff) continue; // v12.51 walking off after a red card
    const d = Math.hypot(agents[i].x - x, agents[i].y - y);
    if (d < best) best = d;
  }
  return best;
}

/** First-time clearance toward the touchline on the ball's side (a team-mate there if there is one). */
function keeperFirstTimeClear(ctx: GoalkeeperStepContext, gk: PlayerAgentState): void {
  const { state, isHome, agents } = ctx;
  const ball = state.ball;
  const toY = ball.y < 0.5 ? 0.14 : 0.86;
  const toX = atkX(isHome, 0.42);
  let target = agents[1];
  let bestD = 9;
  for (let i = 1; i < agents.length; i += 1) {
    if (agents[i].sentOff) continue; // v12.51 walking off after a red card
    const d = Math.hypot(agents[i].x - toX, agents[i].y - toY);
    if (d < bestD) {
      bestD = d;
      target = agents[i];
    }
  }
  state.carrierHoldTimer = 0;
  state.carrierDecisionDelay = 0.36;
  state.stats.passesAttempted += 1;
  launchBallFlight({
    state,
    flightType: 'long_switch',
    fromX: ball.x,
    fromY: ball.y,
    toX,
    toY,
    targetTeamIsHome: isHome,
    targetIdx: target.slotIndex,
    passerIsHome: isHome,
    passerIdx: gk.slotIndex,
    speedOverride: 0.5,
    maxArcZ: 0.6,
  });
  setAgentPose(gk, 'gk_sweep_clear', 0.4, 'none');
  state.stats.gkFirstTimeClears = (state.stats.gkFirstTimeClears ?? 0) + 1;
}

/** v12.45 the punch: fist through the ball, up and out toward the touchline on its side. */
function keeperPunchClear(ctx: GoalkeeperStepContext, gk: PlayerAgentState): void {
  const { state, isHome } = ctx;
  const ball = state.ball;
  const side = ball.y < 0.5 ? -1 : 1;
  ball.ownerTeamIsHome = null;
  ball.ownerIdx = null;
  ball.flightType = 'loose';
  ball.flightProgress = 1;
  ball.flightElapsed = 0;
  ball.flightPath = [];
  ball.receptionWindow = 0;
  ball.passTargetTeamIsHome = null;
  ball.passTargetIdx = null;
  ball.passPattern = null;
  ball.shotStyle = null;
  // v13.0 a fist sends it about twenty metres, not the length of the pitch (it used to leave at 65 m/s)
  ball.vx = (isHome ? 1 : -1) * GK_PUNCH_OUT_MS / PITCH_LENGTH_M;
  ball.vy = (side * GK_PUNCH_WIDE_MS) / PITCH_WIDTH_M;
  ball.vz = 0.85;
  ball.spinZ = 0;
  ball.spinY = 0;
  recordBallTouch(ball, isHome, gk.slotIndex);
  gk.touchCooldown = Math.max(gk.touchCooldown, 0.3);
  setAgentPose(gk, 'gk_punch_clear', 0.47, 'none');
  // v12.85 both fists into a crowded six-yard box (render-only)
  dressKeeperPunch(state, gk);
  state.carrierHoldTimer = 0;
  state.stats.gkPunches = (state.stats.gkPunches ?? 0) + 1;
}

function isInOwnBox(isHome: boolean, x: number, y: number): boolean {
  return isInsidePenaltyBox(getAttackDepth(isHome, x), y);
}

/** v12.45 a keeper's hands on a ball in his box: the scoop below the knee, the catch above it. */
function keeperHandsClaim(state: PitchSimState, gk: PlayerAgentState, isHome: boolean, z: number): void {
  catchBallInKeeperHands(state, gk, isHome, z > 0.12 ? 'gk_mid_catch' : 'gk_low_scoop_collect', z > 0.12 ? 0.33 : 0.44);
}

function setKeeperMode(state: PitchSimState, gk: PlayerAgentState, mode: PlayerAgentState['gkMode']): void {
  if (gk.gkMode === mode) return;
  gk.gkMode = mode;
  // v12.54 a new phase: the next 1v1 starts with a fresh hold
  if (mode !== 'one_v_one') gk.gkHoldGroundUntil = null;
  if (mode === 'sweep') state.stats.gkSweeps = (state.stats.gkSweeps ?? 0) + 1;
  else if (mode === 'one_v_one') state.stats.gkRushes = (state.stats.gkRushes ?? 0) + 1;
}

/** v12.49 the keeper attacks a Director loose ball only with this head start over every attacker. */
export const GK_DIRECTOR_LOOSE_HEAD_START_SEC = 0.12;

function steerKeeperOntoDirectorLooseBall(ctx: GoalkeeperStepContext, gk: PlayerAgentState): boolean {
  const { state, isHome, agents, oppAgents, doctrine, dt } = ctx;
  const ball = state.ball;
  if (!isLooseBall(ball) || ball.z > 0.18 || isBallOutOfPlay(ball)) return false;
  const meet = predictLooseBallMeetPoint(ball, gk, GK_RUSH_SPEED_BOOST);
  const inBox = getAttackDepth(isHome, meet.x) <= 0.157 && Math.abs(meet.y - 0.5) <= 0.296;
  if (!inBox) return false;
  const gkT = Math.hypot(meet.x - gk.x, meet.y - gk.y) / (Math.max(0.06, gk.profile.baseMaxSpeed) * GK_RUSH_SPEED_BOOST);
  let atkT = 99;
  for (let i = 1; i < oppAgents.length; i += 1) {
    const o = oppAgents[i];
    const m = predictLooseBallMeetPoint(ball, o, 1.2);
    atkT = Math.min(atkT, Math.hypot(m.x - o.x, m.y - o.y) / (Math.max(0.06, o.profile.baseMaxSpeed) * 1.2));
  }
  if (gkT + GK_DIRECTOR_LOOSE_HEAD_START_SEC > atkT) return false;
  setKeeperMode(state, gk, 'sweep');
  gk.roleAction = 'keeper';
  applyAgentSteering({
    agent: gk,
    targetX: meet.x,
    targetY: meet.y,
    sprintDemand: 1,
    teammates: agents,
    jockeyBallPos: { x: ball.x, y: ball.y },
    doctrine,
    dt,
    skipSeparation: true,
    noArriveSlowdown: true,
    speedBoost: GK_RUSH_SPEED_BOOST,
    isDefendingTeam: true,
  });
  if (Math.hypot(ball.x - gk.x, ball.y - gk.y) <= 0.06) setAgentPose(gk, 'gk_one_v_one_spread', 0.16, 'none');
  return true;
}

/**
 * v12.42 the defending keeper's decisions for this tick. Returns true when it moved him (the caller
 * then leaves him alone), false to fall back to his ordinary positioning.
 */
/**
 * v12.54 the split-step set: an opponent on the ball comes into shooting range - the keeper times a
 * small hop and lands set on his toes (once per approach, never while he is on the move or rushing).
 */
function maybeKeeperSplitStep(state: PitchSimState, gk: PlayerAgentState, carrier: PlayerAgentState, isHome: boolean): void {
  if (gk.spriteActionLockTimer > 0 || gk.gkBallInHands || carrier.sentOff) return;
  if (state.simTime - (gk.gkSplitStepAt ?? -99) < GK_SPLIT_STEP_COOLDOWN_SEC) return;
  if (getAttackDepth(isHome, carrier.x) > GK_SPLIT_STEP_MAX_DEPTH) return;
  if (Math.abs(carrier.y - 0.5) > GK_SPLIT_STEP_MAX_Y_OFFSET) return;
  if (meterDist(carrier.x - gk.x, carrier.y - gk.y) < GK_SPLIT_STEP_MIN_GAP_M) return;
  if (Math.hypot(gk.vx * PITCH_LENGTH_M, gk.vy * PITCH_WIDTH_M) > GK_SPLIT_STEP_MAX_GK_SPEED_MS) return;
  gk.gkSplitStepAt = state.simTime;
  setAgentPose(gk, 'gk_split_step_set', GK_SPLIT_STEP_SEC, 'none');
  state.stats.gkSplitSteps = (state.stats.gkSplitSteps ?? 0) + 1;
}

/** (1) Cross claim: a cross / long ball from the opponents dropping into his zone. true = he went for it. */
function stepKeeperCrossClaim(ctx: GoalkeeperStepContext, gk: PlayerAgentState): boolean {
  const { state, isHome, agents, oppAgents, doctrine, dt } = ctx;
  const ball = state.ball;
  if (
    ball.ownerIdx === null &&
    (ball.flightType === 'cross' || ball.flightType === 'long_switch') &&
    ball.flightProgress < 1 &&
    ball.lastTouchTeamIsHome === !isHome &&
    getAttackDepth(isHome, ball.destX) <= GK_CLAIM_MAX_DEPTH &&
    Math.abs(ball.destY - 0.5) <= GK_CLAIM_MAX_Y_OFFSET
  ) {
    setKeeperMode(state, gk, 'claim');
    gk.roleAction = 'keeper';
    applyAgentSteering({
      agent: gk,
      targetX: ball.destX,
      targetY: ball.destY,
      sprintDemand: 1,
      teammates: agents,
      jockeyBallPos: { x: ball.x, y: ball.y },
      doctrine,
      dt,
      skipSeparation: true,
      speedBoost: GK_RUSH_SPEED_BOOST,
      isDefendingTeam: true,
    });
    // v12.52 metres: his hands at the top of his leap, not a 3.6 m bubble
    const reach = bodyGapM(gk, ball.x, ball.y);
    if (ball.flightProgress >= 0.55 && ball.z <= GK_CLAIM_MAX_Z && reach <= GK_CLAIM_REACH_M) {
      // v12.45: a contested high ball is punched; otherwise the leap-and-catch (or a chest-high catch)
      const claimZ = ball.z;
      if (claimZ >= GK_PUNCH_MIN_Z && nearestOutfieldDist(oppAgents, ball.x, ball.y) <= GK_PUNCH_CONTEST_DIST) {
        keeperPunchClear(ctx, gk);
      } else {
        catchBallInKeeperHands(
          state,
          gk,
          isHome,
          claimZ >= 0.2 ? 'gk_high_claim' : 'gk_mid_catch',
          claimZ >= 0.2 ? 0.5 : 0.33,
        );
        state.stats.gkClaims = (state.stats.gkClaims ?? 0) + 1;
      }
      setKeeperMode(state, gk, null);
    }
    return true;
  }
  return false;
}

/** v12.88 a live attack's keeper runs at this pace (m/s, start and boost folded in) for a cross. */
export const GK_LIVE_CLAIM_RUN_MS = 7;
/** v12.88 ... after this reading of the delivery (s). */
export const GK_LIVE_CLAIM_READ_SEC = 0.15;

/** v12.88 ... and an attacker attacks the drop at this pace (m/s), his head a metre out in front. */
export const GK_LIVE_CLAIM_ATTACKER_RUN_MS = 7.5;
export const GK_LIVE_CLAIM_ATTACKER_REACH_M = 1;
/** v12.88 ... and he is there this much sooner than any attacker (s): only a ball nobody is attacking. */
export const GK_LIVE_CLAIM_MARGIN_SEC = 0.8;

/**
 * v12.88 a cross in a live attack that is his: he gets to it before it drops (over his zone, his run
 * against what is left of its flight) and before any attacker does. One he cannot reach, or one an
 * attacker meets first, he leaves: off his line for it, the goal would be empty.
 */
export function isLiveCrossReachableForKeeper(
  ball: Pick<PitchSimState['ball'], 'ownerIdx' | 'flightType' | 'flightProgress' | 'flightDuration' | 'lastTouchTeamIsHome' | 'destX' | 'destY'>,
  isHome: boolean,
  gk: Pick<PlayerAgentState, 'x' | 'y'>,
  attackers: readonly Pick<PlayerAgentState, 'x' | 'y' | 'sentOff'>[],
): boolean {
  if (ball.ownerIdx !== null || (ball.flightType !== 'cross' && ball.flightType !== 'long_switch')) return false;
  if (ball.flightProgress >= 1 || ball.lastTouchTeamIsHome !== !isHome) return false;
  if (getAttackDepth(isHome, ball.destX) > GK_CLAIM_MAX_DEPTH || Math.abs(ball.destY - 0.5) > GK_CLAIM_MAX_Y_OFFSET) return false;
  const remainSec = (1 - ball.flightProgress) * ball.flightDuration;
  const gapM = Math.max(0, meterDist(ball.destX - gk.x, ball.destY - gk.y) - GK_CLAIM_REACH_M);
  if (gapM > GK_LIVE_CLAIM_RUN_MS * Math.max(0, remainSec - GK_LIVE_CLAIM_READ_SEC)) return false;
  const keeperSec = GK_LIVE_CLAIM_READ_SEC + gapM / GK_LIVE_CLAIM_RUN_MS;
  // the attacker who meets the drop first (index 0 is their keeper)
  for (let i = 1; i < attackers.length; i += 1) {
    const a = attackers[i];
    if (a.sentOff) continue;
    const runM = Math.max(0, meterDist(ball.destX - a.x, ball.destY - a.y) - GK_LIVE_CLAIM_ATTACKER_REACH_M);
    if (runM / GK_LIVE_CLAIM_ATTACKER_RUN_MS <= keeperSec + GK_LIVE_CLAIM_MARGIN_SEC) return false;
  }
  return true;
}

export function stepGoalkeeperIntelligence(ctx: GoalkeeperStepContext): boolean {
  const { state, isHome, agents, oppAgents, doctrine, dt } = ctx;
  const gk = agents[0];
  const ball = state.ball;
  if (!gk) return false;
  const gkIsCarrier = ball.ownerTeamIsHome === isHome && ball.ownerIdx === 0;
  if (gkIsCarrier) {
    setKeeperMode(state, gk, null);
    // v12.47 ball in his hands (or just dropped for the short pass): he walks it to his release spot
    if (!state.director && (gk.gkBallInHands || state.keeperDistribution?.teamIsHome === isHome)) {
      steerKeeperHoldingBall(ctx, gk);
      return true;
    }
    return false;
  }
  const ballOwnDepth = getAttackDepth(isHome, ball.x);

  // v15.5 the man through on goal is taking him round (the move plays him), or has just done it
  if (state.liveResolve && !state.restart) {
    const beaten = isKeeperBeaten(state, gk);
    if (beaten || (state.activeSkillMove?.keeperRound && state.activeSkillMove.isHome !== isHome)) {
      setKeeperMode(state, gk, null);
      if (beaten) {
        gk.vx *= 0.7;
        gk.vy *= 0.7;
      }
      gk.roleAction = 'keeper';
      return true;
    }
  }

  // Director highlight: he tracks the angle and stays out of the way (the outcome is the record's)
  // v15.5 a live attack that has a man through on goal is a real 1v1: he comes out to meet him
  const facesOneOnOne = Boolean(state.director?.live) && Boolean(state.oneOnOne) && state.oneOnOne?.isHome !== isHome;
  const dir = facesOneOnOne ? null : state.director;
  if (dir) {
    // v12.88 a live attack is open play: the cross he gets to before it drops and before any attacker
    // is his to claim or punch (once off his line he goes through with it); the rest he holds the angle
    if (
      dir.isHomeAttack !== isHome &&
      isLiveOpenPlay(state) &&
      (gk.gkMode === 'claim' || isLiveCrossReachableForKeeper(ball, isHome, gk, oppAgents)) &&
      stepKeeperCrossClaim(ctx, gk)
    ) {
      return true;
    }
    setKeeperMode(state, gk, null);
    if (dir.isHomeAttack === isHome) return false;
    // v12.54 the set before the shot (pose only: the record still decides the outcome)
    if ((dir.stage === 'approach' || dir.stage === 'execute_route') && ball.ownerTeamIsHome === !isHome && ball.ownerIdx !== null) {
      const dirCarrier = oppAgents[ball.ownerIdx];
      if (dirCarrier) maybeKeeperSplitStep(state, gk, dirCarrier, isHome);
    }
    if (gk.directorSteerAt === state.simTime) return true;
    if (dir.stage === 'shot_flight' || dir.stage === 'set_piece_setup') return true;
    // v12.49 a loose low ball in his box he clearly gets to before every attacker: he goes for it
    // (a confirmed goal's route turns his touch into a spill toward the attackers - he never watches)
    if ((dir.stage === 'approach' || dir.stage === 'execute_route') && steerKeeperOntoDirectorLooseBall(ctx, gk)) {
      return true;
    }
    // v13.0 beaten: he stays down where the dive left him (he used to jump up and jog after the ball)
    const beaten = dir.stage === 'reveal' && dir.outcome === 'goal';
    const p = beaten ? gk : resolveKeeperBisectorPoint(isHome, ball.x, ball.y, resolveKeeperTrackingDepth(ballOwnDepth));
    applyAgentSteering({
      agent: gk,
      targetX: p.x,
      targetY: p.y,
      sprintDemand: beaten ? 0 : 0.55,
      teammates: agents,
      jockeyBallPos: { x: ball.x, y: ball.y },
      doctrine,
      dt,
      skipSeparation: true,
      isDefendingTeam: true,
    });
    gk.roleAction = 'keeper';
    return true;
  }

  if (state.restart || state.kickoffPending || state.varReview || isBallOutOfPlay(ball)) {
    setKeeperMode(state, gk, null);
    return false;
  }
  if (ball.ownerTeamIsHome === isHome) {
    setKeeperMode(state, gk, null);
    return false;
  }
  const sweeper = isSweeperKeeper(gk);

  if (stepKeeperCrossClaim(ctx, gk)) return true;

  // (2) 1v1: an opponent through on goal - off his line along the bisector, at the ball on a long touch
  const carrier =
    ball.ownerTeamIsHome === !isHome && ball.ownerIdx !== null ? oppAgents[ball.ownerIdx] : undefined;
  if (carrier && !state.activeSkillMove && !state.activeDuel) {
    const carrierOwnDepth = getAttackDepth(isHome, carrier.x);
    let through = carrierOwnDepth <= GK_ONE_V_ONE_MAX_DEPTH && Math.abs(carrier.y - 0.5) <= 0.3;
    if (through) {
      for (let i = 1; i < agents.length; i += 1) {
        if (agents[i].sentOff) continue; // v12.51 walking off after a red card
        const a = agents[i];
        if (getAttackDepth(isHome, a.x) < carrierOwnDepth - 0.005 && Math.abs(a.y - carrier.y) <= 0.12) {
          through = false;
          break;
        }
      }
    }
    if (through) {
      setKeeperMode(state, gk, 'one_v_one');
      gk.roleAction = 'keeper';
      const maxDepth = sweeper ? GK_ONE_V_ONE_DEPTH_MAX_SWEEPER : GK_ONE_V_ONE_DEPTH_MAX;
      const depth = clamp(carrierOwnDepth - 0.05, GK_ONE_V_ONE_DEPTH_MIN, maxDepth);
      const ballToCarrier = Math.hypot(ball.x - carrier.x, ball.y - carrier.y);
      const gkToBall = Math.hypot(ball.x - gk.x, ball.y - gk.y);
      if (ballToCarrier > GK_LONG_TOUCH_DIST && gkToBall < GK_LONG_TOUCH_REACH && ball.z < INTERCEPT_MAX_Z) {
        // The touch is too long: he goes at the ball - smothers it in his box, sweeps it away outside
        applyAgentSteering({
          agent: gk,
          targetX: ball.x,
          targetY: ball.y,
          sprintDemand: 1,
          teammates: agents,
          jockeyBallPos: { x: ball.x, y: ball.y },
          doctrine,
          dt,
          skipSeparation: true,
          noArriveSlowdown: true,
          speedBoost: 1.2,
          isDefendingTeam: true,
        });
        // v12.52 the collapse reaches the ball at his full length (m), not from 3.8 m away
        if (bodyGapM(gk, ball.x, ball.y) <= GK_SMOTHER_REACH_M) {
          const inBox =
            getAttackDepth(isHome, gk.x) <= OWN_BOX_DEPTH && Math.abs(gk.y - 0.5) <= OWN_BOX_HALF_WIDTH;
          if (inBox) {
            // v12.45 the low collapse onto the long touch (smothered at the striker's feet)
            catchBallInKeeperHands(state, gk, isHome, 'gk_low_collapse_save', 0.5);
          } else {
            keeperFirstTimeClear(ctx, gk);
          }
          setKeeperMode(state, gk, null);
        }
        return true;
      }
      const p = resolveKeeperBisectorPoint(isHome, ball.x, ball.y, depth);
      // v12.54 holding his ground: inside ~11 m he stops coming, sets low and makes the striker commit
      // first (0.35-0.75 s by his composure); the striker closing to the spread gap ends it at once
      const carrierGap = Math.hypot(carrier.x - gk.x, carrier.y - gk.y);
      if (
        gk.gkHoldGroundUntil == null &&
        carrierGap <= GK_HOLD_GROUND_START_DIST &&
        carrierGap > GK_SPREAD_CARRIER_DIST &&
        gk.spriteActionLockTimer <= 0
      ) {
        const comp01 = clamp((resolveAgentComposure(gk.profile, { staminaPct: gk.staminaPct }) - 55) / 40, 0, 1);
        const holdSec = lerp(GK_HOLD_GROUND_MIN_SEC, GK_HOLD_GROUND_MAX_SEC, comp01);
        gk.gkHoldGroundUntil = state.simTime + holdSec;
        setAgentPose(gk, 'gk_smother_hold_ground', holdSec, 'none');
        state.stats.gkHoldGrounds = (state.stats.gkHoldGrounds ?? 0) + 1;
      }
      let holding = gk.gkHoldGroundUntil != null && state.simTime < gk.gkHoldGroundUntil;
      if (holding && carrierGap <= GK_SPREAD_CARRIER_DIST) {
        // the striker has committed: the block goes in now
        gk.gkHoldGroundUntil = state.simTime;
        if (gk.spriteAction === 'gk_smother_hold_ground') gk.spriteActionLockTimer = 0;
        holding = false;
      }
      applyAgentSteering({
        agent: gk,
        targetX: holding ? lerp(gk.x, p.x, 0.2) : p.x,
        targetY: holding ? lerp(gk.y, p.y, 0.5) : p.y,
        sprintDemand: holding ? 0.3 : 1,
        teammates: agents,
        jockeyBallPos: { x: ball.x, y: ball.y },
        doctrine,
        dt,
        skipSeparation: true,
        speedBoost: holding ? undefined : GK_RUSH_SPEED_BOOST,
        isDefendingTeam: true,
      });
      if (holding) return true;
      // v12.45 set and spread (star block) as the striker arrives
      if (
        Math.hypot(carrier.x - gk.x, carrier.y - gk.y) <= GK_SPREAD_CARRIER_DIST &&
        gk.spriteAction !== 'gk_one_v_one_spread' &&
        gk.spriteActionLockTimer <= 0
      ) {
        setAgentPose(gk, 'gk_one_v_one_spread', 0.53, 'none');
        state.stats.gkSpreads = (state.stats.gkSpreads ?? 0) + 1;
      }
      return true;
    }
    // v12.54 not through, but on the ball in shooting range: the split-step set
    maybeKeeperSplitStep(state, gk, carrier, isHome);
  }

  // (3) A loose ball / a slow pass into his zone that he reaches first: off his line, flat out
  if (ball.ownerIdx === null && ball.flightType !== 'shot' && ball.flightType !== 'cross') {
    const loose = ball.flightType === 'loose' || ball.flightProgress >= 1;
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    const slowPass =
      !loose &&
      (ball.flightType === 'ground_pass' || ball.flightType === 'through_ball') &&
      ball.lastTouchTeamIsHome === !isHome &&
      ball.z < INTERCEPT_MAX_Z &&
      ballSpeed <= GK_SLOW_PASS_MAX_SPEED;
    if (loose || slowPass) {
      // v12.45 (freeze fix) the ball at his feet is never left standing: hands in the box (0 ms),
      // a first-time clear with an opponent closing in
      // v12.52 his hands / feet have to reach it (m)
      const gkToBallNow = bodyGapM(gk, ball.x, ball.y);
      if (gkToBallNow <= GK_HANDS_REACH_M && ball.z <= GK_LOOSE_CLAIM_MAX_Z && gk.touchCooldown <= 0) {
        if (nearestOutfieldDist(oppAgents, ball.x, ball.y) <= GK_LOOSE_CLEAR_OPP_DIST) {
          keeperFirstTimeClear(ctx, gk);
          setKeeperMode(state, gk, null);
          return true;
        }
        if (isInOwnBox(isHome, ball.x, ball.y)) {
          if (ball.lastTouchTeamIsHome !== isHome) {
            keeperHandsClaim(state, gk, isHome, ball.z);
          } else {
            // a team-mate's ball: he takes it with his feet (Law 12), still at once
            claimBallForKeeper(state, gk, isHome);
            setAgentPose(gk, 'trap_sole_kill', 0.36, 'none');
          }
          state.stats.gkLooseClaims = (state.stats.gkLooseClaims ?? 0) + 1;
          setKeeperMode(state, gk, null);
          return true;
        }
      }
      const px = loose ? clamp(ball.x + ball.vx * 0.25, 0.01, 0.99) : ball.destX;
      const py = loose ? clamp(ball.y + ball.vy * 0.25, 0.02, 0.98) : ball.destY;
      const maxDepth = sweeper ? GK_RUSH_MAX_DEPTH_SWEEPER : GK_RUSH_MAX_DEPTH;
      if (getAttackDepth(isHome, px) <= maxDepth && Math.abs(py - 0.5) <= GK_RUSH_MAX_Y_OFFSET) {
        const gkEta = etaOf(gk, px, py, GK_RUSH_SPEED_BOOST);
        let oppEta = 99;
        for (let i = 1; i < oppAgents.length; i += 1) oppEta = Math.min(oppEta, etaOf(oppAgents[i], px, py));
        let mateEta = 99;
        let mateIdx = -1;
        for (let i = 1; i < agents.length; i += 1) {
          if (agents[i].sentOff) continue; // v12.51 walking off after a red card
          const e = etaOf(agents[i], px, py);
          if (e < mateEta) {
            mateEta = e;
            mateIdx = i;
          }
        }
        // v12.45 a slow loose ball in his own box is his unless a team-mate is clearly closer AND
        // facing it (a defender running back toward his own goal leaves it to the keeper)
        const boxLoose =
          loose && isInOwnBox(isHome, px, py) && Math.hypot(ball.vx, ball.vy) <= GK_BOX_LOOSE_MAX_SPEED;
        let mateFacesBall = false;
        if (mateIdx > 0) {
          const m = agents[mateIdx];
          mateFacesBall = (px - m.x) * Math.cos(m.facingAngle) + (py - m.y) * Math.sin(m.facingAngle) > 0;
        }
        const mateTakesIt = boxLoose
          ? mateEta < gkEta - GK_BOX_MATE_CLEARLY_CLOSER_SEC && mateFacesBall && mateEta < oppEta
          : mateEta < gkEta - 0.15 && mateEta < oppEta;
        const goes = gkEta < oppEta + GK_RUSH_ETA_MARGIN + (boxLoose ? 0.1 : 0) && !mateTakesIt;
        if (goes || gk.gkMode === 'sweep') {
          if (!goes && gkEta > oppEta + GK_RUSH_ETA_MARGIN + 0.25) {
            // Beaten to it: back to his goal
            setKeeperMode(state, gk, null);
            return false;
          }
          setKeeperMode(state, gk, 'sweep');
          gk.roleAction = 'keeper';
          const gkToBall = Math.hypot(ball.x - gk.x, ball.y - gk.y);
          // v12.52 his boot has to reach it (m)
          if (loose && bodyGapM(gk, ball.x, ball.y) <= FOOT_REACH_M * 1.15 && ball.z < INTERCEPT_MAX_Z) {
            if (nearestOutfieldDist(oppAgents, ball.x, ball.y) <= GK_FIRST_TIME_CLEAR_OPP_DIST) {
              keeperFirstTimeClear(ctx, gk);
              setKeeperMode(state, gk, null);
              return true;
            }
          }
          applyAgentSteering({
            agent: gk,
            targetX: px,
            targetY: py,
            sprintDemand: 1,
            teammates: agents,
            jockeyBallPos: { x: ball.x, y: ball.y },
            doctrine,
            dt,
            skipSeparation: true,
            noArriveSlowdown: gkToBall > 0.03,
            speedBoost: GK_RUSH_SPEED_BOOST,
            isDefendingTeam: true,
          });
          return true;
        }
      }
    }
  }

  setKeeperMode(state, gk, null);
  return false;
}

/** v12.42 a keeper on the ball with an opponent within 0.15 decides inside 0.25s. */
export function capPressedKeeperDecision(state: PitchSimState, isHome: boolean): void {
  const ball = state.ball;
  if (ball.ownerTeamIsHome !== isHome || ball.ownerIdx !== 0) return;
  const gk = (isHome ? state.homeAgents : state.awayAgents)[0];
  const opps = isHome ? state.awayAgents : state.homeAgents;
  if (!gk) return;
  // v12.54 the press can arrive at any moment of his hold, not only when he decides
  if (tryKeeperFootComposure(state, gk, isHome, opps, isHome ? state.homeDoctrine : state.awayDoctrine)) return;
  const near = nearestOutfieldDist(opps, gk.x, gk.y);
  // v12.54 his sole bait / fake-and-cut runs its beat; the man arriving on top of him ends the bait
  const fc = state.gkFootComposure;
  if (fc && fc.isHome === isHome && state.simTime < fc.until) {
    if (fc.kind !== 'sole_bait' || near > GK_FAKE_CUT_MAX_DIST * 1.15) return;
    fc.until = state.simTime;
    state.carrierDecisionDelay = Math.min(state.carrierDecisionDelay, state.carrierHoldTimer);
    return;
  }
  if (near <= GK_PRESSED_RADIUS) {
    state.carrierDecisionDelay = Math.min(state.carrierDecisionDelay, GK_PRESSED_DECISION_SEC);
  }
}

/**
 * v12.54 the keeper's composure with the ball at his feet in his own third. A composed keeper with the
 * press coming (6-12 m, closing) rolls it under his sole and waits for the man to commit (0.35-0.6 s):
 * the press is drawn in and the lane behind it opens for the pass that follows. With the man already on
 * top of him (< 3 m) a very composed one sells the clearance and cuts it past him (wrong-footed).
 * true = the decision is this move (the pass comes on the next decision).
 */
export function tryKeeperFootComposure(
  state: PitchSimState,
  gk: PlayerAgentState,
  isHome: boolean,
  opps: readonly PlayerAgentState[],
  doctrine: TeamTacticalDoctrine,
): boolean {
  if (gk.slotIndex !== 0 || gk.gkBallInHands || state.director || state.restart || state.keeperDistribution) return false;
  if (state.ball.ownerTeamIsHome !== isHome || state.ball.ownerIdx !== 0) return false;
  if (state.simTime < (gk.gkFootComposureCooldownUntil ?? 0)) return false;
  const fcActive = state.gkFootComposure;
  if (fcActive && fcActive.isHome === isHome && state.simTime < fcActive.until) return false;
  if (getAttackDepth(isHome, gk.x) > 0.3) return false;
  let pressIdx = -1;
  let d = 99;
  for (let i = 1; i < opps.length; i += 1) {
    const o = opps[i];
    if (o.sentOff) continue; // v12.51 walking off after a red card
    const od = Math.hypot(o.x - gk.x, o.y - gk.y);
    if (od < d) {
      d = od;
      pressIdx = i;
    }
  }
  if (pressIdx < 0) return false;
  const presser = opps[pressIdx];
  const tx = gk.x - presser.x;
  const ty = gk.y - presser.y;
  const tl = Math.max(1e-4, Math.hypot(tx, ty));
  const closing = (presser.vx * tx + presser.vy * ty) / tl;
  const comp = resolveAgentComposure(gk.profile, { staminaPct: gk.staminaPct, teamComposure: doctrine.composure });
  const key = `gkfc|${state.homeTeamId}|${state.awayTeamId}|${isHome ? 1 : 0}|${state.ball.touchSeq ?? 0}`;
  const dir = isHome ? 1 : -1;
  if (d < GK_FAKE_CUT_MAX_DIST) {
    if (comp < GK_FAKE_CUT_MIN_COMPOSURE) return false;
    const skill = clamp((comp - GK_FAKE_CUT_MIN_COMPOSURE) / 20, 0, 1) * 0.6 + clamp((gk.profile.attrs.dri - 40) / 40, 0, 1) * 0.4;
    if (hashUnit(`${key}|cut`) >= 0.2 + skill * 0.55) return false;
    // sells the clearance, then the inside of the boot takes it across, away from the man
    const side = gk.y >= presser.y ? 1 : -1;
    gk.targetX = clamp(gk.x + dir * 0.008, 0.02, 0.98);
    gk.targetY = clamp(gk.y + side * 0.032, 0.06, 0.94);
    gk.carrierPhase = 'carry_space';
    gk.lastActionId = 'gk_fake_cut';
    setAgentPose(gk, 'gk_calm_fake_cut', GK_FAKE_CUT_SEC, 'none');
    presser.wrongFootedTimer = Math.max(presser.wrongFootedTimer, GK_FAKE_CUT_WRONG_FOOT_SEC);
    state.gkFootComposure = { isHome, kind: 'fake_cut', until: state.simTime + GK_FAKE_CUT_SEC, pressIdx };
    gk.gkFootComposureCooldownUntil = state.simTime + GK_FOOT_COMPOSURE_COOLDOWN_SEC;
    state.carrierDecisionDelay = state.carrierHoldTimer + GK_FAKE_CUT_SEC;
    state.stats.gkCalmFakeCuts = (state.stats.gkCalmFakeCuts ?? 0) + 1;
    return true;
  }
  if (d < GK_SOLE_BAIT_MIN_DIST || d > GK_SOLE_BAIT_MAX_DIST || closing < 0.02) return false;
  if (comp < GK_SOLE_BAIT_MIN_COMPOSURE) return false;
  const skill = clamp((comp - GK_SOLE_BAIT_MIN_COMPOSURE) / 25, 0, 1);
  if (hashUnit(`${key}|bait`) >= 0.3 + skill * 0.5) return false;
  const pauseSec = lerp(GK_SOLE_BAIT_MIN_SEC, GK_SOLE_BAIT_MAX_SEC, hashUnit(`${key}|len`) * (0.5 + skill * 0.5));
  gk.targetX = gk.x;
  gk.targetY = gk.y;
  gk.carrierPhase = 'draw_and_release';
  gk.lastActionId = 'gk_sole_bait';
  setAgentPose(gk, 'gk_foot_sole_bait', pauseSec, 'none');
  state.gkFootComposure = { isHome, kind: 'sole_bait', until: state.simTime + pauseSec, pressIdx };
  gk.gkFootComposureCooldownUntil = state.simTime + GK_FOOT_COMPOSURE_COOLDOWN_SEC;
  state.carrierDecisionDelay = state.carrierHoldTimer + pauseSec;
  state.stats.gkSoleBaits = (state.stats.gkSoleBaits ?? 0) + 1;
  return true;
}

// ============================================================================
// v12.47 keeper distribution: the ball in his hands -> hold & scan -> overarm throw / side volley
// (fast counter), roll / drop to feet + short pass (calm build-up), or a high punt (slow and safe).
// ============================================================================

/** Law 12: the ball leaves his hands within six seconds (the cap sits a breath under it). */
export const GK_HOLD_MAX_SEC = 6;
const GK_HOLD_CAP_SEC = GK_HOLD_MAX_SEC - 0.3;
export const GK_FAST_COUNTER_HOLD_MIN_SEC = 0.45;
export const GK_FAST_COUNTER_HOLD_MAX_SEC = 0.9;
export const GK_CALM_HOLD_MIN_SEC = 1.05;
export const GK_CALM_HOLD_MAX_SEC = 1.85;
export const GK_PUNT_HOLD_MIN_SEC = 2.0;
export const GK_PUNT_HOLD_MAX_SEC = 3.2;
/** A Director highlight about to start: he gets rid of it at once. */
export const GK_HOLD_CUE_IMMINENT_SEC = 0.45;
/** Overarm throw 20-42 m (apex 0.24-0.38), side volley 35-62 m (apex 0.22-0.36, driven at 0.52). */
export const GK_OVERARM_MIN_M = 20;
export const GK_OVERARM_MAX_M = 42;
export const GK_OVERARM_ARC_MIN_Z = 0.24;
export const GK_OVERARM_ARC_MAX_Z = 0.38;
export const GK_OVERARM_SPEED = 0.46;
export const GK_SIDE_VOLLEY_MIN_M = 35;
export const GK_SIDE_VOLLEY_MAX_M = 62;
export const GK_SIDE_VOLLEY_ARC_MIN_Z = 0.22;
export const GK_SIDE_VOLLEY_ARC_MAX_Z = 0.36;
export const GK_SIDE_VOLLEY_SPEED = 0.52;
/** Punt 45-68 m, a high ball (apex 0.45-0.60). */
export const GK_PUNT_MIN_M = 45;
export const GK_PUNT_MAX_M = 68;
export const GK_PUNT_ARC_MIN_Z = 0.45;
export const GK_PUNT_ARC_MAX_Z = 0.6;
/** Roll out to a free man 8-30 m away; the drop to feet then a short pass to one 8-34 m away. */
export const GK_ROLL_MIN_M = 8;
export const GK_ROLL_MAX_M = 30;
export const GK_ROLL_SPEED = 0.34;
export const GK_DROP_PASS_MAX_M = 34;
export const GK_DROP_TO_FEET_SEC = 0.43;
export const GK_DROP_PASS_SPEED = 0.4;
/** Four or more of them still in our half: there is space to counter into. */
export const GK_COUNTER_SPACE_OPPS = 4;
/** A throw / roll target needs this much room (nearest opponent) and this clear a line. */
const GK_THROW_MIN_SPACE = 0.045;
const GK_THROW_MIN_LANE = 0.026;
const GK_ROLL_MIN_SPACE = 0.06;
const GK_ROLL_MIN_LANE = 0.034;
/** Where he walks with it: the edge of the six-yard box (calm) .. toward the box edge (punt). */
const GK_HOLD_SPOT_DEPTH = { fast_counter: 0.1, calm_buildup: 0.065, slow_safe_punt: 0.125 } as const;
const GK_HOLD_SPOT_DEMAND = { fast_counter: 0.55, calm_buildup: 0.18, slow_safe_punt: 0.28 } as const;

export interface KeeperDistributionModeParams {
  tactic: TeamTacticalDoctrine['tactic'];
  attackUrgency: number;
  protectUrgency: number;
  keeperRole: string | null | undefined;
  keeperKic: number;
  keeperIq: number;
  keeperComposure: number;
  /** opponents (outfield) still in our half when he has it */
  oppsInOurHalf: number;
  hasTargetMan: boolean;
  roll: number;
}

export interface KeeperDistributionModeDecision {
  mode: PitchKeeperDistributionMode;
  fast: number;
  calm: number;
  punt: number;
}

/**
 * v12.47 how the keeper gets it out: a counter side / a chasing side / their men left upfield = the
 * fast throw or volley; a possession side / a ball-playing keeper = the calm roll or drop; a side
 * protecting a lead / a line keeper / a weak kicker = the slow, safe punt.
 */
export function chooseKeeperDistributionMode(p: KeeperDistributionModeParams): KeeperDistributionModeDecision {
  let fast = 0.18;
  let calm = 0.42;
  let punt = 0.22;
  if (p.tactic === 'counter') {
    fast += 0.3;
    punt += 0.1;
    calm -= 0.18;
  } else if (p.tactic === 'possession') {
    calm += 0.38;
    punt -= 0.14;
  } else if (p.tactic === 'gegenpressing') {
    fast += 0.14;
  } else if (p.tactic === 'wingplay') {
    fast += 0.06;
    calm += 0.04;
  }
  fast += Math.max(0, p.attackUrgency) * 0.38;
  punt += Math.max(0, p.protectUrgency) * 0.5;
  calm -= Math.max(0, p.protectUrgency) * 0.14;
  if (p.keeperRole === 'sweeper_keeper') {
    calm += 0.2;
    fast += 0.08;
    punt -= 0.1;
  } else if (p.keeperRole === 'line_shot_stopper') {
    punt += 0.18;
    calm -= 0.1;
  }
  const tech = clamp((p.keeperKic + p.keeperIq) / 2 - 72, -16, 16);
  calm += tech * 0.012;
  punt -= tech * 0.008;
  // v12.58 continuous curves (no step at a kicking or a head-count threshold)
  punt += 0.1 * logistic((64 - p.keeperKic) / 2.5);
  fast += clamp((p.keeperIq - 72) * 0.006, -0.08, 0.1);
  calm += clamp((p.keeperComposure - 72) * 0.006, -0.1, 0.1);
  fast +=
    -0.08 +
    0.4 * logistic((p.oppsInOurHalf - (GK_COUNTER_SPACE_OPPS - 0.5)) / 0.3) +
    Math.max(0, p.oppsInOurHalf - GK_COUNTER_SPACE_OPPS) * 0.05;
  if (p.hasTargetMan) punt += 0.08;
  fast = Math.max(0.02, fast);
  calm = Math.max(0.02, calm);
  punt = Math.max(0.02, punt);
  const total = fast + calm + punt;
  const r = clamp(p.roll, 0, 0.999999) * total;
  const mode: PitchKeeperDistributionMode = r < fast ? 'fast_counter' : r < fast + calm ? 'calm_buildup' : 'slow_safe_punt';
  return { mode, fast: fast / total, calm: calm / total, punt: punt / total };
}

function logistic(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

/** v12.58 share of the fast releases a keeper of this kicking puts into the driven side volley (else the throw). */
export function resolveKeeperSideVolleyShare(kic: number): number {
  return clamp(0.08 + 0.8 * logistic((kic - 70) / 6), 0.05, 0.88);
}

function distanceMeters(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot((ax - bx) * 105, (ay - by) * 68);
}

/** Closest an opponent stands to the line from (ax, ay) to (bx, by). */
function laneClearance(opps: readonly PlayerAgentState[], ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = Math.max(1e-6, dx * dx + dy * dy);
  let best = 9;
  for (let i = 1; i < opps.length; i += 1) {
    const o = opps[i];
    const t = clamp(((o.x - ax) * dx + (o.y - ay) * dy) / len2, 0, 1);
    best = Math.min(best, Math.hypot(o.x - (ax + dx * t), o.y - (ay + dy * t)));
  }
  return best;
}

interface DistributionTarget {
  idx: number;
  toX: number;
  toY: number;
  distM: number;
}

/** The best free team-mate between minM and maxM (forward first for a throw, closest-safe for a roll). */
/**
 * v12.58 how well he reads a release (0..1): his kicking / hands, his reading of the game and his calm.
 * A sharp, composed keeper sees a man free in a thinner gap; a nervous one wants more room (a curve,
 * no cut-off).
 */
export function resolveKeeperReleaseReadSkill(gk: PlayerAgentState): number {
  const kic = gk.profile.attrs.gk?.kic ?? 72;
  const iq = resolveAgentFootballIq(gk.profile);
  const comp = resolveAgentComposure(gk.profile, { staminaPct: gk.staminaPct });
  return clamp((kic * 0.4 + iq * 0.35 + comp * 0.25 - 52) / 38, 0, 1);
}

/** v12.58 the room / lane a release needs, scaled by his read (x1.3 for a raw keeper .. x0.7 for the best). */
export function resolveKeeperReleaseNeedScale(gk: PlayerAgentState): number {
  return 1.3 - 0.6 * resolveKeeperReleaseReadSkill(gk);
}

/** v12.58 extra looking time a keeper takes when nothing is on yet (calm / counter). */
export const GK_CALM_EXTRA_LOOK_SEC = 1.8;
export const GK_FAST_EXTRA_LOOK_SEC = 0.55;

/** v12.58 nothing on yet: he keeps it a moment longer, re-reading at once (false: no time left). */
function extendKeeperLook(plan: PitchKeeperDistribution, maxExtraSec: number): boolean {
  const used = plan.extraLookSec ?? 0;
  if (used >= maxExtraSec - 1e-6 || plan.timer >= GK_HOLD_CAP_SEC - 0.6) return false;
  const add = Math.min(0.6, maxExtraSec - used, GK_HOLD_CAP_SEC - 0.6 - plan.timer);
  if (add <= 0.05) return false;
  plan.extraLookSec = used + add;
  plan.holdSec = plan.timer + add;
  plan.scanTimer = GK_HOLD_SCAN_SEC;
  return true;
}

function pickDistributionTarget(
  gk: PlayerAgentState,
  isHome: boolean,
  agents: readonly PlayerAgentState[],
  opps: readonly PlayerAgentState[],
  minM: number,
  maxM: number,
  minSpaceBase: number,
  minLaneBase: number,
  forward: boolean,
): DistributionTarget | null {
  const dir = isHome ? 1 : -1;
  const needScale = resolveKeeperReleaseNeedScale(gk);
  const minSpace = minSpaceBase * needScale;
  const minLane = minLaneBase * needScale;
  let best: DistributionTarget | null = null;
  let bestScore = -999;
  for (let i = 1; i < agents.length; i += 1) {
    if (agents[i].sentOff) continue; // v12.51 walking off after a red card
    const a = agents[i];
    // the man he throws to is met a stride ahead of his run (forward) / where he stands (short)
    const toX = clamp(a.x + (forward ? dir * 0.018 + a.vx * 0.3 : a.vx * 0.15), 0.04, 0.96);
    const toY = clamp(a.y + a.vy * (forward ? 0.3 : 0.15), 0.05, 0.95);
    const distM = distanceMeters(gk.x, gk.y, toX, toY);
    if (distM < minM || distM > maxM) continue;
    if ((toX - gk.x) * dir < 0.02) continue;
    const space = nearestOutfieldDist(opps, toX, toY);
    if (space < minSpace) continue;
    const lane = laneClearance(opps, gk.x, gk.y, toX, toY);
    if (lane < minLane) continue;
    const gain = getAttackDepth(isHome, toX);
    const score = forward
      ? gain * 2.2 + Math.min(space, 0.14) * 6 + Math.min(lane, 0.1) * 3
      : Math.min(space, 0.16) * 8 + Math.min(lane, 0.12) * 6 - Math.abs(distM - 18) * 0.012;
    if (score > bestScore) {
      bestScore = score;
      best = { idx: i, toX, toY, distM };
    }
  }
  return best;
}

/** A point along the line to (toX, toY) at a distance clamped into [minM, maxM] metres. */
function clampLandingMeters(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  minM: number,
  maxM: number,
): { x: number; y: number } {
  const dm = Math.max(1e-4, distanceMeters(fromX, fromY, toX, toY));
  const k = clamp(dm, minM, maxM) / dm;
  return { x: clamp(fromX + (toX - fromX) * k, 0.05, 0.95), y: clamp(fromY + (toY - fromY) * k, 0.08, 0.92) };
}

function bumpDistributionStat(state: PitchSimState, mode: PitchKeeperDistributionMode): void {
  if (mode === 'fast_counter') state.stats.gkDistFastCounter = (state.stats.gkDistFastCounter ?? 0) + 1;
  else if (mode === 'calm_buildup') state.stats.gkDistCalmBuildup = (state.stats.gkDistCalmBuildup ?? 0) + 1;
  else state.stats.gkDistSlowPunt = (state.stats.gkDistSlowPunt ?? 0) + 1;
}

function startKeeperDistribution(
  state: PitchSimState,
  gk: PlayerAgentState,
  isHome: boolean,
  cueImminent: boolean,
): PitchKeeperDistribution {
  const agents = isHome ? state.homeAgents : state.awayAgents;
  const opps = isHome ? state.awayAgents : state.homeAgents;
  const doctrine = isHome ? state.homeDoctrine : state.awayDoctrine;
  let oppsInOurHalf = 0;
  for (let i = 1; i < opps.length; i += 1) if (getAttackDepth(isHome, opps[i].x) < 0.5) oppsInOurHalf += 1;
  let hasTargetMan = false;
  for (let i = 1; i < agents.length; i += 1) {
    if (agents[i].sentOff) continue; // v12.51 walking off after a red card
    if (isLongBallTargetMan(agents[i]) || agents[i].profile.attrs.aer >= STRONG_TARGET_MAN_AER) hasTargetMan = true;
  }
  const decision = chooseKeeperDistributionMode({
    tactic: doctrine.tactic,
    attackUrgency: doctrine.attackUrgency,
    protectUrgency: doctrine.protectUrgency,
    keeperRole: gk.profile.assignedRole ?? null,
    keeperKic: gk.profile.attrs.gk?.kic ?? 72,
    keeperIq: resolveAgentFootballIq(gk.profile),
    keeperComposure: resolveAgentComposure(gk.profile, { staminaPct: gk.staminaPct }),
    oppsInOurHalf,
    hasTargetMan,
    roll: nextSimRng(state),
  });
  const mode = decision.mode;
  const holdRoll = nextSimRng(state);
  let holdSec =
    mode === 'fast_counter'
      ? lerp(GK_FAST_COUNTER_HOLD_MIN_SEC, GK_FAST_COUNTER_HOLD_MAX_SEC, holdRoll)
      : mode === 'calm_buildup'
        ? lerp(GK_CALM_HOLD_MIN_SEC, GK_CALM_HOLD_MAX_SEC, holdRoll)
        : lerp(GK_PUNT_HOLD_MIN_SEC, GK_PUNT_HOLD_MAX_SEC, holdRoll);
  if (cueImminent) holdSec = Math.min(holdSec, GK_HOLD_CUE_IMMINENT_SEC);
  const plan: PitchKeeperDistribution = {
    teamIsHome: isHome,
    mode,
    holdSec: Math.min(holdSec, GK_HOLD_CAP_SEC),
    timer: 0,
    spotX: atkX(isHome, GK_HOLD_SPOT_DEPTH[mode]),
    spotY: clamp(0.5 + (gk.y - 0.5) * 0.5, 0.4, 0.6),
    dropTimer: null,
    dropTargetIdx: null,
    scanTimer: 0,
    scans: 0,
  };
  rescanKeeperRelease(state, gk, isHome, plan, 1);
  return plan;
}

/** v12.58 the man his release is shaping up to go to (the same reads the release itself makes). */
function resolveKeeperReleaseAim(
  gk: PlayerAgentState,
  isHome: boolean,
  agents: readonly PlayerAgentState[],
  opps: readonly PlayerAgentState[],
  mode: PitchKeeperDistributionMode,
): DistributionTarget | null {
  if (mode === 'fast_counter') {
    return (
      pickDistributionTarget(gk, isHome, agents, opps, GK_OVERARM_MIN_M, GK_SIDE_VOLLEY_MAX_M, GK_THROW_MIN_SPACE, GK_THROW_MIN_LANE * 0.6, true) ??
      null
    );
  }
  if (mode === 'calm_buildup') {
    return pickDistributionTarget(gk, isHome, agents, opps, GK_ROLL_MIN_M, GK_DROP_PASS_MAX_M, GK_ROLL_MIN_SPACE * 0.8, GK_ROLL_MIN_LANE * 0.8, false);
  }
  return null;
}

/** v12.58 how far to the release side he walks it (share of the target's offset) / how deep (attack depth). */
const GK_ROAM_SIDE_SHARE = { fast_counter: 0.32, calm_buildup: 0.45, slow_safe_punt: 0.12 } as const;
const GK_ROAM_DEPTH = { fast_counter: 0.105, calm_buildup: 0.075, slow_safe_punt: 0.138 } as const;
/** He re-reads the picture (a scan) this often while he holds it. */
export const GK_HOLD_SCAN_SEC = 0.55;

/**
 * v12.58 a scan with the ball in his hands: who it is shaping up to go to, and where in his box he
 * walks it to release it from - toward that side for a throw / a roll, up to the box edge for a punt.
 * `blend` 1 sets the spot, less eases it toward the new read (he does not zig-zag).
 */
function rescanKeeperRelease(
  state: PitchSimState,
  gk: PlayerAgentState,
  isHome: boolean,
  plan: PitchKeeperDistribution,
  blend: number,
): void {
  const agents = isHome ? state.homeAgents : state.awayAgents;
  const opps = isHome ? state.awayAgents : state.homeAgents;
  const aim = resolveKeeperReleaseAim(gk, isHome, agents, opps, plan.mode);
  plan.aimIdx = aim?.idx ?? null;
  const aimY = aim ? aim.toY : 0.5 + (gk.y - 0.5) * 0.5;
  const sideShare = GK_ROAM_SIDE_SHARE[plan.mode];
  const ty = clamp(0.5 + (aimY - 0.5) * sideShare, 0.5 - OWN_BOX_HALF_WIDTH + 0.07, 0.5 + OWN_BOX_HALF_WIDTH - 0.07);
  const tDepth = clamp(GK_ROAM_DEPTH[plan.mode] + (aim ? Math.min(0.02, getAttackDepth(isHome, aim.toX) * 0.02) : 0), 0.03, OWN_BOX_DEPTH - 0.025);
  const tx = atkX(isHome, tDepth);
  plan.spotX = lerp(plan.spotX, tx, blend);
  plan.spotY = lerp(plan.spotY, ty, blend);
  // his look alternates: the far side first, then the man it is shaping up to go to
  const scans = plan.scans ?? 0;
  const lookAtAim = aim !== null && scans % 2 === 1;
  plan.lookX = lookAtAim && aim ? aim.toX : atkX(isHome, 0.45);
  plan.lookY = lookAtAim && aim ? aim.toY : clamp(1 - aimY, 0.15, 0.85);
}

/** The ball leaves his hands: an aerial throw / volley / punt or a roll along the grass. */
function releaseKeeperBall(
  state: PitchSimState,
  gk: PlayerAgentState,
  isHome: boolean,
  flightType: 'ground_pass' | 'long_switch',
  target: { idx: number; x: number; y: number },
  speed: number | undefined,
  arcZ: number | undefined,
  pose: 'gk_overarm_throw' | 'gk_side_volley_drop' | 'gk_throw_roll' | 'gk_punt_kick' | 'pass_kick',
  lockSec: number,
): void {
  launchBallFlight({
    state,
    flightType,
    fromX: state.ball.x,
    fromY: state.ball.y,
    toX: target.x,
    toY: target.y,
    targetTeamIsHome: isHome,
    targetIdx: target.idx,
    passerIsHome: isHome,
    passerIdx: gk.slotIndex,
    speedOverride: speed,
    maxArcZ: arcZ,
    arcColor: flightType === 'long_switch' ? '#38bdf8' : undefined,
  });
  gk.gkBallInHands = false;
  setAgentPose(gk, pose, lockSec, 'none');
  gk.touchCooldown = Math.max(gk.touchCooldown, 0.3);
  state.carrierHoldTimer = 0;
  const style =
    pose === 'gk_overarm_throw'
      ? 'overarm'
      : pose === 'gk_side_volley_drop'
        ? 'side_volley'
        : pose === 'gk_throw_roll'
          ? 'roll'
          : pose === 'gk_punt_kick'
            ? 'punt'
            : 'drop_pass';
  const styles = (state.stats.gkDistStyles ??= {});
  styles[style] = (styles[style] ?? 0) + 1;
}

/** The long punt: to the target man / the most advanced forward, 45-68 m, a high ball. */
function puntKeeperBall(state: PitchSimState, gk: PlayerAgentState, isHome: boolean): void {
  const agents = isHome ? state.homeAgents : state.awayAgents;
  let idx = -1;
  let score = -999;
  for (let i = 1; i < agents.length; i += 1) {
    if (agents[i].sentOff) continue; // v12.51 walking off after a red card
    const a = agents[i];
    const s =
      getAttackDepth(isHome, a.x) * 60 +
      a.profile.attrs.aer * 0.3 +
      (isLongBallTargetMan(a) ? 10 : 0) -
      Math.abs(a.y - 0.5) * 20;
    if (s > score) {
      score = s;
      idx = i;
    }
  }
  const tgt = agents[Math.max(1, idx)] ?? agents[1];
  if (!tgt) return;
  const errAng = nextSimRng(state) * Math.PI * 2;
  const err = 0.012 + clamp((80 - (gk.profile.attrs.gk?.kic ?? 72)) / 400, 0, 0.06);
  const aimed = clampLandingMeters(
    state.ball.x,
    state.ball.y,
    tgt.x + Math.cos(errAng) * err,
    tgt.y + Math.sin(errAng) * err,
    GK_PUNT_MIN_M,
    GK_PUNT_MAX_M,
  );
  releaseKeeperBall(
    state,
    gk,
    isHome,
    'long_switch',
    { idx: tgt.slotIndex, x: aimed.x, y: aimed.y },
    undefined,
    lerp(GK_PUNT_ARC_MIN_Z, GK_PUNT_ARC_MAX_Z, nextSimRng(state)),
    'gk_punt_kick',
    0.5,
  );
}

/**
 * v12.47 the keeper's distribution with the ball in his hands (called every open-play tick before the
 * carrier decision). Returns true while it owns the keeper's decision (the carrier decision waits).
 * Nobody may challenge him while he holds it (the tackle / duel / press release paths skip slot 0).
 */
export function stepKeeperDistributionDecision(state: PitchSimState, dt: number, cueImminent: boolean): boolean {
  const ball = state.ball;
  // hands off a ball he no longer owns
  for (const side of [true, false]) {
    const gk = (side ? state.homeAgents : state.awayAgents)[0];
    if (gk?.gkBallInHands && !(ball.ownerTeamIsHome === side && ball.ownerIdx === 0)) gk.gkBallInHands = false;
  }
  let plan = state.keeperDistribution ?? null;
  if (plan && !(ball.ownerTeamIsHome === plan.teamIsHome && ball.ownerIdx === 0)) {
    state.keeperDistribution = null;
    plan = null;
  }
  if (state.director || state.restart || state.kickoffPending || state.varReview || state.cardFoul) return false;
  if (ball.ownerTeamIsHome === null || ball.ownerIdx !== 0) return false;
  const isHome = ball.ownerTeamIsHome;
  const gk = (isHome ? state.homeAgents : state.awayAgents)[0];
  if (!gk) return false;
  if (!plan) {
    if (!gk.gkBallInHands) return false;
    plan = startKeeperDistribution(state, gk, isHome, cueImminent);
    // v12.54 a calm / safe hold: he may bounce it between looks, and waves a deep back line up once
    if (plan.mode !== 'fast_counter') {
      const key = `gkhold|${state.homeTeamId}|${state.awayTeamId}|${isHome ? 1 : 0}|${ball.touchSeq ?? 0}`;
      plan.bounceWanted = hashUnit(`${key}|bounce`) < GK_HOLD_BOUNCE_SHARE;
      // v12.58 once or twice, then he walks it out
      plan.bounceCount = hashUnit(`${key}|bounces`) < 0.35 ? 2 : 1;
      const mates = isHome ? state.homeAgents : state.awayAgents;
      let deep = 0;
      for (let i = 1; i < mates.length; i += 1) {
        if (!mates[i].sentOff && getAttackDepth(isHome, mates[i].x) <= GK_WAVE_DEEP_DEPTH) deep += 1;
      }
      plan.waveWanted = deep >= 3 && hashUnit(`${key}|wave`) < 0.75;
    }
    state.keeperDistribution = plan;
    bumpDistributionStat(state, plan.mode);
  }
  const agents = isHome ? state.homeAgents : state.awayAgents;
  const opps = isHome ? state.awayAgents : state.homeAgents;

  // (b) dropped to his feet: the short pass once the ball is down at his feet
  if (plan.dropTimer !== null) {
    plan.dropTimer -= dt;
    if (plan.dropTimer > 0) return true;
    const atFeet = Math.hypot(ball.x - gk.x, ball.y - gk.y) <= 0.03 && ball.z < 0.05;
    if (!atFeet && plan.dropTimer > -0.6) return true;
    state.keeperDistribution = null;
    const short = atFeet
      ? pickDistributionTarget(gk, isHome, agents, opps, GK_ROLL_MIN_M, GK_DROP_PASS_MAX_M, GK_ROLL_MIN_SPACE * 0.8, GK_ROLL_MIN_LANE * 0.8, false)
      : null;
    if (short) {
      releaseKeeperBall(
        state,
        gk,
        isHome,
        'ground_pass',
        { idx: short.idx, x: short.toX, y: short.toY },
        GK_DROP_PASS_SPEED,
        undefined,
        'pass_kick',
        0.24,
      );
      state.tacticalLabel = '후방 빌드업';
      state.tacticalLabelTeamIsHome = isHome;
      return true;
    }
    // nobody free: his ordinary on-the-ball decision takes it from here
    state.carrierDecisionDelay = Math.min(state.carrierDecisionDelay, state.carrierHoldTimer + 0.1);
    return false;
  }

  // (a) holding it: scan, then release
  plan.timer += dt;
  // v12.58 he re-reads the picture as he walks it out (the spot eases toward the new read)
  plan.scanTimer = (plan.scanTimer ?? 0) + dt;
  if (plan.scanTimer >= GK_HOLD_SCAN_SEC && plan.timer < plan.holdSec - 0.15) {
    plan.scanTimer = 0;
    plan.scans = (plan.scans ?? 0) + 1;
    state.stats.gkHoldScans = (state.stats.gkHoldScans ?? 0) + 1;
    rescanKeeperRelease(state, gk, isHome, plan, 0.45);
  }
  if (gk.spriteAction === 'gk_getup_with_ball' && !plan.gotUp) {
    plan.gotUp = true;
    state.stats.gkGetups = (state.stats.gkGetups ?? 0) + 1;
  }
  if (gk.spriteActionLockTimer <= 0 && !gk.gkGetupPending) {
    // v12.54 the hold by his pace (the cradled walk / the jog under one arm / the standing scan); standing
    // with time left he waves a deep line up once, or bounces it between looks
    const speedMs = Math.hypot(gk.vx * PITCH_LENGTH_M, gk.vy * PITCH_WIDTH_M);
    // v12.58 the bounce ends once the ball is back in his hands after its last cycle: then he walks it out
    const bouncing = gk.spriteAction === 'gk_hold_bounce';
    const bounceDone =
      bouncing && isKeeperHeldBounceCycleDone(gk.spriteAnimTimer, plan.bounceCount ?? 1) && ball.z >= GK_HELD_BALL_Z - 0.02;
    let pose = resolveKeeperHoldGait(speedMs, bounceDone ? 'gk_hold_scan' : gk.spriteAction);
    if (!bouncing && speedMs < GK_WAVE_MAX_SPEED_MS && plan.waveWanted && !plan.waved && plan.timer >= GK_WAVE_PUSH_UP_AT_SEC) {
      plan.waved = true;
      pose = 'gk_wave_push_up';
      state.stats.gkWavePushUps = (state.stats.gkWavePushUps ?? 0) + 1;
    } else if (
      pose === 'gk_hold_scan' &&
      plan.bounceWanted &&
      !plan.bounced &&
      plan.timer >= GK_HOLD_BOUNCE_FROM_SEC &&
      plan.holdSec - plan.timer >= GK_HOLD_BOUNCE_MIN_LEFT_SEC
    ) {
      plan.bounced = true;
      pose = 'gk_hold_bounce';
      gk.spriteAnimTimer = 0;
      // the bounces are his own time: the walk-out and the release still follow them (inside the six seconds)
      plan.holdSec = Math.min(GK_HOLD_CAP_SEC, plan.holdSec + GK_HOLD_BOUNCE_CYCLE_SEC * (plan.bounceCount ?? 1));
      state.stats.gkHoldBounces = (state.stats.gkHoldBounces ?? 0) + 1;
    }
    setAgentPose(gk, pose, pose === 'gk_wave_push_up' ? GK_WAVE_PUSH_UP_SEC : 0.2, 'none');
  }
  if (plan.timer < plan.holdSec && plan.timer < GK_HOLD_CAP_SEC) return true;
  if (gk.spriteActionLockTimer > 0 && !isKeeperHoldPose(gk.spriteAction) && plan.timer < GK_HOLD_CAP_SEC) return true;
  // the bounced ball is released from his hands, never off the turf
  if (gk.spriteAction === 'gk_hold_bounce' && ball.z < GK_HELD_BALL_Z - 0.02 && plan.timer < GK_HOLD_CAP_SEC) return true;

  if (plan.mode === 'fast_counter') {
    const throwTo = pickDistributionTarget(gk, isHome, agents, opps, GK_OVERARM_MIN_M, GK_OVERARM_MAX_M, GK_THROW_MIN_SPACE, GK_THROW_MIN_LANE, true);
    const volleyTo = pickDistributionTarget(gk, isHome, agents, opps, GK_SIDE_VOLLEY_MIN_M, GK_SIDE_VOLLEY_MAX_M, GK_THROW_MIN_SPACE, GK_THROW_MIN_LANE * 0.6, true);
    // v12.58 nobody free yet: a counter keeper takes one more quick look before going long
    if (!throwTo && !volleyTo && extendKeeperLook(plan, GK_FAST_EXTRA_LOOK_SEC)) return true;
    // the volley when there is a man free further up (and he can strike it), else the throw
    const kic = gk.profile.attrs.gk?.kic ?? 72;
    // v12.58 the driven volley by his kicking on a curve (no kicking cut-off)
    const useVolley = volleyTo !== null && (throwTo === null || nextSimRng(state) < resolveKeeperSideVolleyShare(kic));
    state.keeperDistribution = null;
    if (useVolley && volleyTo) {
      releaseKeeperBall(
        state,
        gk,
        isHome,
        'long_switch',
        { idx: volleyTo.idx, x: volleyTo.toX, y: volleyTo.toY },
        GK_SIDE_VOLLEY_SPEED,
        lerp(GK_SIDE_VOLLEY_ARC_MIN_Z, GK_SIDE_VOLLEY_ARC_MAX_Z, nextSimRng(state)),
        'gk_side_volley_drop',
        0.5,
      );
      state.tacticalLabel = '역습 전환';
      state.tacticalLabelTeamIsHome = isHome;
      return true;
    }
    if (throwTo) {
      releaseKeeperBall(
        state,
        gk,
        isHome,
        'long_switch',
        { idx: throwTo.idx, x: throwTo.toX, y: throwTo.toY },
        GK_OVERARM_SPEED,
        lerp(GK_OVERARM_ARC_MIN_Z, GK_OVERARM_ARC_MAX_Z, nextSimRng(state)),
        'gk_overarm_throw',
        0.53,
      );
      state.tacticalLabel = '역습 전환';
      state.tacticalLabelTeamIsHome = isHome;
      return true;
    }
    // nobody free to counter through: the safe long punt
    puntKeeperBall(state, gk, isHome);
    return true;
  }

  if (plan.mode === 'calm_buildup') {
    const rollTo = pickDistributionTarget(gk, isHome, agents, opps, GK_ROLL_MIN_M, GK_ROLL_MAX_M, GK_ROLL_MIN_SPACE, GK_ROLL_MIN_LANE, false);
    const dropTo = rollTo
      ? null
      : pickDistributionTarget(gk, isHome, agents, opps, GK_ROLL_MIN_M, GK_DROP_PASS_MAX_M, GK_ROLL_MIN_SPACE * 0.8, GK_ROLL_MIN_LANE * 0.8, false);
    // v12.58 nobody free yet: he walks it across and looks again while his full-backs get wide
    if (!rollTo && !dropTo && extendKeeperLook(plan, GK_CALM_EXTRA_LOOK_SEC)) return true;
    // the overarm throw out to a man wide / further up when the short ones are covered
    if (!rollTo && !dropTo) {
      const throwTo = pickDistributionTarget(gk, isHome, agents, opps, GK_OVERARM_MIN_M, GK_OVERARM_MAX_M, GK_THROW_MIN_SPACE, GK_THROW_MIN_LANE, true);
      if (throwTo) {
        state.keeperDistribution = null;
        releaseKeeperBall(
          state,
          gk,
          isHome,
          'long_switch',
          { idx: throwTo.idx, x: throwTo.toX, y: throwTo.toY },
          GK_OVERARM_SPEED,
          lerp(GK_OVERARM_ARC_MIN_Z, GK_OVERARM_ARC_MAX_Z, nextSimRng(state)),
          'gk_overarm_throw',
          0.53,
        );
        state.tacticalLabel = '후방 빌드업';
        state.tacticalLabelTeamIsHome = isHome;
        return true;
      }
    }
    const kic = gk.profile.attrs.gk?.kic ?? 72;
    const dropShare = clamp(0.32 + (kic - 72) * 0.012, 0.15, 0.6);
    if (rollTo && nextSimRng(state) >= dropShare) {
      state.keeperDistribution = null;
      releaseKeeperBall(
        state,
        gk,
        isHome,
        'ground_pass',
        { idx: rollTo.idx, x: rollTo.toX, y: rollTo.toY },
        GK_ROLL_SPEED,
        undefined,
        'gk_throw_roll',
        0.53,
      );
      state.tacticalLabel = '후방 빌드업';
      state.tacticalLabelTeamIsHome = isHome;
      return true;
    }
    // v12.58 still nothing on after the extra look: a keeper who reads it drops it and plays out
    // himself (his on-the-ball decision), a raw one kicks it long (by his read, on a curve)
    const playsOut =
      rollTo !== null || dropTo !== null || nextSimRng(state) < 0.15 + 0.6 * resolveKeeperReleaseReadSkill(gk);
    if (playsOut) {
      // drops it to his feet (it falls from his hands as a real ball) and plays it short
      gk.gkBallInHands = false;
      ball.vx = gk.vx;
      ball.vy = gk.vy;
      ball.vz = -0.1;
      setAgentPose(gk, 'gk_drop_to_feet', GK_DROP_TO_FEET_SEC, 'none');
      plan.dropTimer = GK_DROP_TO_FEET_SEC;
      plan.dropTargetIdx = rollTo?.idx ?? null;
      return true;
    }
    state.keeperDistribution = null;
    puntKeeperBall(state, gk, isHome);
    return true;
  }

  state.keeperDistribution = null;
  puntKeeperBall(state, gk, isHome);
  return true;
}

/** v12.47 while he holds it he walks it to his release spot inside the box, scanning. */
function steerKeeperHoldingBall(ctx: GoalkeeperStepContext, gk: PlayerAgentState): void {
  const { state, isHome, agents, doctrine, dt } = ctx;
  const plan = state.keeperDistribution;
  const mode = plan?.mode ?? 'calm_buildup';
  // v12.58 he settles before he walks it out: he plants for the bounce / the wave he wants and while
  // he does them (a short window - then he walks on regardless)
  const settling =
    plan != null &&
    plan.dropTimer === null &&
    (gk.spriteAction === 'gk_hold_bounce' ||
      gk.spriteAction === 'gk_wave_push_up' ||
      (plan.timer < GK_HOLD_SETTLE_MAX_SEC && ((plan.bounceWanted === true && !plan.bounced) || (plan.waveWanted === true && !plan.waved))));
  const tx = plan && !settling ? plan.spotX : gk.x;
  const ty = plan && !settling ? plan.spotY : gk.y;
  const depth = clamp(getAttackDepth(isHome, tx), 0.02, OWN_BOX_DEPTH - 0.02);
  applyAgentSteering({
    agent: gk,
    targetX: atkX(isHome, depth),
    targetY: clamp(ty, 0.5 - OWN_BOX_HALF_WIDTH + 0.06, 0.5 + OWN_BOX_HALF_WIDTH - 0.06),
    sprintDemand: plan?.dropTimer !== null && plan ? 0.05 : GK_HOLD_SPOT_DEMAND[mode],
    teammates: agents,
    doctrine,
    dt,
    skipSeparation: true,
  });
  // v12.58 standing with it he looks where he is reading (the far side, then the man it is going to)
  if (plan && plan.lookX !== undefined && plan.lookY !== undefined && Math.hypot(gk.vx, gk.vy) < 0.012) {
    const look = Math.atan2(plan.lookY - gk.y, plan.lookX - gk.x);
    gk.heading = look;
    gk.facingAngle = look;
  }
  gk.roleAction = 'keeper';
}
