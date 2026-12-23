/**
 * v12.85 the motion library on the pitch: render-only bodies dressed over the pose the engine chose.
 *
 * The engine keeps its own pose, lock and outcome (every check that reads `spriteAction` sees what it
 * saw before), so play, its RNG stream and its results are the same with or without the dressing. A
 * man only *looks* different: the body is picked from the situation he is in (the shot he hits, the
 * pass, the first touch, what the carrier just decided, the tackle, the keeper's save) and it plays on
 * its own clock. It is drawn while the engine pose is still the one it dresses, or (a running stride
 * after a strike, the carrier's own bodies) while he is in a running / shielding pose; the moment the
 * engine puts him in any other body the dressing is gone.
 *
 * Nothing here draws a random number: the cosmetic roll is a hash of the tick and the man.
 */
import { PITCH_LENGTH_M, PITCH_WIDTH_M } from './pitchBallRoll';
import { resolveLineGuardMargins, resolveSecondsToLineBand } from './pitchLineAwareness';
import type { V13MotionId } from './pitchMotionActionIdsV2';
import { isMotionEmoteShown, noteDefensiveWin, resolveEmoteHoldSec } from './pitchMotionEmotes';
import {
  isV1285Emote,
  isV1285Motion,
  resolveCarrierMotionVariant,
  resolveDefensiveHeaderBody,
  resolveDuelSwerveBody,
  resolveFirstTouchBodyVariant,
  resolveKeeperPunchBody,
  resolveKeeperSaveBodyVariant,
  resolveLineFoldBody,
  resolvePassBodyVariant,
  resolveShotBodyVariant,
  resolveTackleBodyVariant,
  V1285_MOTION_LOCK_SEC,
} from './pitchMotionLibrary';
import { dressStartTimer, isV13Body, isV13Gesture, resolveV13StripSec } from './pitchMotionV2Timing';
import type { BallFlightType, PitchShotStyleId, PitchSimState, PitchSpriteAction, PlayerAgentState } from './pitchSimTypes';
import { GOAL_POST_Y_MAX, GOAL_POST_Y_MIN } from './pitchSkillBallPhysics';

/** One-shot strips advance at this timer rate (the renderer's default one-shot rate). */
export const MOTION_DRESS_TIMER_RATE = 1.4;
/** A dressing left on a man this far past its strip (timer units, x its length) is dropped. */
const MOTION_DRESS_GC_MULT = 2;

/** A dressing not yet drawn is kept this long (timer units) for the engine pose to hand over. */
const MOTION_DRESS_FRESH_TIMER = 0.15 * MOTION_DRESS_TIMER_RATE;

/** Switched off only by the parity tests (the sim must play the same with and without it). */
export const MOTION_DRESS_CONFIG = { enabled: true };

/** The running / standing / shielding poses a dressing plays on over (it never hides another body). */
const MOTION_OVERLAY_HOSTS: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'idle',
  'jog',
  'sprint',
  'dribble_run',
  'dribble_sprint',
  'knock_on_sprint',
  'chase_sprint',
  'jostle_sprint',
  'shield_scan',
  'jockey_defend',
  'walk_scan',
  'tempo_stride',
  'dribble_slow_stalk',
  'stop_and_go_burst',
  'decel_plant_cut',
  'backpedal_track',
  'gk_ready',
  'gk_sidestep_shuffle',
  'gk_split_step_set',
  'gk_sprint_rush',
  'gk_backpedal_track',
]);

export function isMotionOverlayHost(action: PitchSpriteAction): boolean {
  return MOTION_OVERLAY_HOSTS.has(action);
}

/** Deterministic cosmetic roll in [0, 1) from the tick and a salt (no RNG draw). */
export function motionRoll(state: Pick<PitchSimState, 'simTime'>, salt: number): number {
  const tick = Math.floor(state.simTime * 60 + 0.5);
  let h = Math.imul(tick ^ 0x1b873593, 0x9e3779b1) ^ Math.imul(salt + 0x61c88647, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

const manSalt = (agent: Pick<PlayerAgentState, 'slotIndex' | 'isHome'>, k: number): number =>
  agent.slotIndex * 131 + (agent.isHome ? 17 : 71) + k * 7919;

const speedMs = (vx: number, vy: number): number => Math.hypot(vx * PITCH_LENGTH_M, vy * PITCH_WIDTH_M);
const gapM = (ax: number, ay: number, bx: number, by: number): number =>
  Math.hypot((ax - bx) * PITCH_LENGTH_M, (ay - by) * PITCH_WIDTH_M);
const depthOf = (isHome: boolean, x: number): number => (isHome ? x : 1 - x);

function clearDress(agent: PlayerAgentState): void {
  agent.motionVariant = null;
  agent.motionVariantBase = null;
  agent.motionVariantTimer = 0;
  agent.motionVariantKeyLead = undefined;
  agent.motionVariantFaceRight = undefined;
}

/**
 * Puts a library body on a man over `base` (the engine pose it dresses; null: a body over his running /
 * shielding gait). Its clock starts where the base strip's is, so a strip the engine started part-way
 * (a keeper set to meet the ball) is met at the same moment.
 */
function dress(
  state: PitchSimState,
  agent: PlayerAgentState,
  variant: PitchSpriteAction,
  base: PitchSpriteAction | null,
): boolean {
  if (!MOTION_DRESS_CONFIG.enabled || !isV1285Motion(variant) || variant === base) return false;
  agent.motionVariant = variant;
  agent.motionVariantBase = base;
  agent.motionVariantTimer = dressStartTimer(agent, base);
  agent.motionVariantKeyLead = undefined;
  const counts = state.stats.motionDressCounts ?? (state.stats.motionDressCounts = {});
  counts[variant] = (counts[variant] ?? 0) + 1;
  return true;
}

export interface V13DressOptions {
  /** Its key frame is drawn this long (timer units) from now (absent: on the key frame of the pose it dresses). */
  readonly keyLead?: number;
  /** The side it is seen from (a turning body: the side he turns to); absent: his own facing. */
  readonly faceRight?: boolean;
  /** The same body going on over his next pose: not counted again. */
  readonly keep?: boolean;
}

/** v13.0 a body of the second library goes on (over a V1285 body this step put on: that one is not counted). */
export function dressV13(
  state: PitchSimState,
  agent: PlayerAgentState,
  variant: V13MotionId,
  base: PitchSpriteAction | null,
  opts: V13DressOptions = {},
): boolean {
  if (!MOTION_DRESS_CONFIG.enabled || !isV13Body(variant)) return false;
  const counts = state.stats.motionDressCounts ?? (state.stats.motionDressCounts = {});
  const had = agent.motionVariant;
  if (had && had !== variant && isV1285Motion(had) && (counts[had] ?? 0) > 0) counts[had] = (counts[had] ?? 1) - 1;
  agent.motionVariant = variant;
  agent.motionVariantBase = base;
  agent.motionVariantTimer = opts.keyLead === undefined ? dressStartTimer(agent, base) : 0;
  agent.motionVariantKeyLead = opts.keyLead;
  agent.motionVariantFaceRight = opts.faceRight;
  if (!opts.keep) counts[variant] = (counts[variant] ?? 0) + 1;
  return true;
}

/** An engine strip itself played on over his next step (the rest of a slide, a man getting up): never counted. */
export function playStripOver(agent: PlayerAgentState, strip: PitchSpriteAction, fromTimer: number): void {
  if (!MOTION_DRESS_CONFIG.enabled) return;
  agent.motionVariant = strip;
  agent.motionVariantBase = null;
  agent.motionVariantTimer = Math.max(0, fromTimer);
  agent.motionVariantKeyLead = undefined;
  agent.motionVariantFaceRight = agent.downFaceRight ?? agent.facingRight;
}

/**
 * The engine put a man in a pose (setAgentPose): a new body ends the dressing, except his running /
 * shielding poses it plays on over. A kick restarted is a new kick.
 */
export function onEnginePoseSet(agent: PlayerAgentState, pose: PitchSpriteAction, changed: boolean): void {
  if (!agent.motionVariant || !changed) return;
  if (MOTION_OVERLAY_HOSTS.has(pose) && pose !== agent.motionVariantBase) return;
  clearDress(agent);
}

/** Whether a man's dressing is drawn now (the engine pose is the one it dresses, or a host pose). */
export function isMotionDressShown(
  agent: Pick<PlayerAgentState, 'spriteAction' | 'motionVariant' | 'motionVariantBase'> &
    Partial<Pick<PlayerAgentState, 'vx' | 'vy'>>,
): boolean {
  const v = agent.motionVariant;
  if (!v) return false;
  // v12.85+ a small gesture: over its engine pose, or over a host while he is unhurried
  if (isV1285Emote(v) || isV13Gesture(v)) return isMotionEmoteShown(agent);
  return agent.spriteAction === agent.motionVariantBase || MOTION_OVERLAY_HOSTS.has(agent.spriteAction);
}

/** The body a man is dressed in now (null: his engine pose). Timing is the renderer's (its strip end). */
export function resolveDressedMotion(
  agent: Pick<PlayerAgentState, 'spriteAction' | 'motionVariant' | 'motionVariantBase'> &
    Partial<Pick<PlayerAgentState, 'vx' | 'vy'>>,
): PitchSpriteAction | null {
  return isMotionDressShown(agent) ? (agent.motionVariant ?? null) : null;
}

/** Every step: the dressings' clocks run on; one the engine has put out of sight, or long done, is dropped. */
export function stepMotionDress(state: PitchSimState, dt: number): void {
  const seq = state.ball.touchSeq ?? 0;
  if (seq !== state.motionDressSeenSeq) {
    state.motionDressSeenSeq = seq;
    dressCarrierTouch(state);
  }
  for (let t = 0; t < 2; t += 1) {
    const team = t === 0 ? state.homeAgents : state.awayAgents;
    for (let i = 0; i < team.length; i += 1) {
      const a = team[i];
      const v = a.motionVariant;
      if (!v) continue;
      // a fresh dressing waits a blink for the engine's own body to hand over to the gait it plays over
      if (!isMotionDressShown(a) && (a.motionVariantTimer ?? 0) > MOTION_DRESS_FRESH_TIMER) {
        clearDress(a);
        continue;
      }
      const timer = (a.motionVariantTimer ?? 0) + dt * MOTION_DRESS_TIMER_RATE;
      // a gesture is gone once played (a celebration run once held); a library body a while after
      const limit = isV1285Emote(v) || isV13Gesture(v)
        ? resolveEmoteHoldSec(v) * MOTION_DRESS_TIMER_RATE
        : (isV1285Motion(v) ? V1285_MOTION_LOCK_SEC[v] : isV13Body(v) ? resolveV13StripSec(v) : 0.5) *
          MOTION_DRESS_TIMER_RATE *
          MOTION_DRESS_GC_MULT;
      if (timer > limit) clearDress(a);
      else a.motionVariantTimer = timer;
    }
  }
}

// ============================================================================
// Shots
// ============================================================================

/** The ball as it came to the shooter (read before the strike overwrites it). */
export interface ShotDressPre {
  readonly firstTime: boolean;
  readonly inVx: number;
  readonly inVy: number;
  /** Where the ball he struck was last played from, and whether that was a pull-back from the byline zone. */
  readonly fromCutback: boolean;
}

export function captureShotDressPre(state: PitchSimState, shooter: PlayerAgentState): ShotDressPre {
  const ball = state.ball;
  const own = ball.ownerTeamIsHome === shooter.isHome && ball.ownerIdx === shooter.slotIndex;
  const firstTime = !own || ball.ownedTime < 0.22;
  const fromCutback =
    (firstTime &&
      ball.lastTouchTeamIsHome === shooter.isHome &&
      ball.lastTouchIdx !== shooter.slotIndex &&
      isCutbackOrigin(shooter, ball.originX, ball.originY)) ||
    // v12.88 the reception resets the ball's origin to his feet: a finish straight off the pull-back he
    // just took (touch and sweep) is read from the note left at the reception
    (own && state.simTime - (shooter.motionCutbackAt ?? -99) <= CUTBACK_FINISH_WINDOW_SEC);
  return { firstTime, inVx: ball.vx, inVy: ball.vy, fromCutback };
}

/** v12.88 a touch-and-sweep off a pull-back still reads as the cut-back finish this long after the take (sim s). */
export const CUTBACK_FINISH_WINDOW_SEC = 0.9;

/** The pass came back from the byline zone (deep and wide) to a man behind it. */
function isCutbackOrigin(receiver: PlayerAgentState, originX: number, originY: number): boolean {
  const oDepth = depthOf(receiver.isHome, originX);
  return oDepth >= 0.86 && Math.abs(originY - 0.5) >= 0.12 && depthOf(receiver.isHome, receiver.x) < oDepth;
}

/**
 * v12.88 render-only: at a reception (before the ball is reset to his feet), remember a team-mate's
 * pull-back from the byline zone, for the finish that may follow it.
 */
export function noteCutbackReception(
  state: PitchSimState,
  receiver: PlayerAgentState,
  passerTeamIsHome: boolean | null,
  passerIdx: number | null,
  originX: number,
  originY: number,
): void {
  if (receiver.slotIndex === 0) return;
  if (passerTeamIsHome !== receiver.isHome || passerIdx === null || passerIdx === receiver.slotIndex) return;
  if (!isCutbackOrigin(receiver, originX, originY)) return;
  receiver.motionCutbackAt = state.simTime;
}

function nearestOpponentM(state: PitchSimState, agent: PlayerAgentState, outfieldOnly: boolean): number {
  const opps = agent.isHome ? state.awayAgents : state.homeAgents;
  let best = Number.POSITIVE_INFINITY;
  for (let i = outfieldOnly ? 1 : 0; i < opps.length; i += 1) {
    const o = opps[i];
    if (o.sentOff) continue;
    const d = gapM(o.x, o.y, agent.x, agent.y);
    if (d < best) best = d;
  }
  return best;
}

export function dressShotBody(
  state: PitchSimState,
  shooter: PlayerAgentState,
  strikePose: PitchSpriteAction,
  shotStyle: PitchShotStyleId,
  strikeZ: number,
  toX: number,
  toY: number,
  pre: ShotDressPre,
): void {
  if (!MOTION_DRESS_CONFIG.enabled) return;
  const goalX = shooter.isHome ? 1 : 0;
  const keeper = (shooter.isHome ? state.awayAgents : state.homeAgents)[0];
  const shotDx = (toX - shooter.x) * PITCH_LENGTH_M;
  const shotDy = (toY - shooter.y) * PITCH_WIDTH_M;
  const inMx = pre.inVx * PITCH_LENGTH_M;
  const inMy = pre.inVy * PITCH_WIDTH_M;
  const inSpeed = Math.hypot(inMx, inMy);
  const shotLen = Math.hypot(shotDx, shotDy);
  const along = inSpeed > 0.5 && shotLen > 0.01 ? Math.abs((inMx * shotDx + inMy * shotDy) / (inSpeed * shotLen)) : 1;
  const variant = resolveShotBodyVariant({
    shotStyle,
    basePose: strikePose,
    strikeZ,
    distM: gapM(shooter.x, shooter.y, goalX, 0.5),
    nearestDefM: nearestOpponentM(state, shooter, true),
    keeperGapM: keeper ? gapM(keeper.x, keeper.y, shooter.x, shooter.y) : 40,
    firstTime: pre.firstTime,
    fromCutback: pre.fromCutback,
    incomingAlongCos: along,
    incomingSpeedMs: pre.firstTime ? inSpeed : 0,
    sho: shooter.profile.attrs.sho,
    dri: shooter.profile.attrs.dri,
    u: motionRoll(state, manSalt(shooter, 1)),
  });
  dress(state, shooter, variant, strikePose);
}

// ============================================================================
// Passes
// ============================================================================

export function dressPassBody(
  state: PitchSimState,
  passer: PlayerAgentState,
  kickPose: PitchSpriteAction,
  flightType: BallFlightType,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  maxArcZ: number,
  firstTime: boolean,
): void {
  if (!MOTION_DRESS_CONFIG.enabled || passer.slotIndex === 0) return;
  const dir = passer.isHome ? 1 : -1;
  const ft =
    flightType === 'ground_pass' || flightType === 'through_ball' || flightType === 'long_switch' || flightType === 'cross'
      ? flightType
      : 'other';
  // a man tight on his back, on the side he attacks, and his run not toward their goal
  const opps = passer.isHome ? state.awayAgents : state.homeAgents;
  let backPressed = false;
  for (let i = 1; i < opps.length; i += 1) {
    const o = opps[i];
    if (o.sentOff) continue;
    if (gapM(o.x, o.y, passer.x, passer.y) < 2.6 && (o.x - passer.x) * dir > 0.004) {
      backPressed = true;
      break;
    }
  }
  const runAttack = (passer.vx * dir * PITCH_LENGTH_M) / Math.max(0.5, speedMs(passer.vx, passer.vy));
  const variant = resolvePassBodyVariant({
    basePose: kickPose,
    flightType: ft,
    distM: gapM(fromX, fromY, toX, toY),
    passerDepth: depthOf(passer.isHome, fromX),
    passerWide: Math.abs(fromY - 0.5),
    backward: (toX - fromX) * dir < -0.006,
    maxArcZ,
    firstTime,
    backToGoalPressed: backPressed && runAttack < 0.2,
    clearance: passer.lastActionId === 'clear_danger',
    u: motionRoll(state, manSalt(passer, 2)),
  });
  dress(state, passer, variant, kickPose);
}

// ============================================================================
// First touch
// ============================================================================

export interface FirstTouchDressInput {
  readonly pose: PitchSpriteAction;
  readonly turn: boolean;
  readonly receiveZ: number;
  /** Nearest opponent (normalized units) and whether he is on the receiver's attack side. */
  readonly nearOpp: number;
  readonly oppOnBack: boolean;
  readonly openBody: boolean;
  readonly inVx: number;
  readonly inVy: number;
  readonly eliteTechnician: boolean;
  readonly clumsy: boolean;
  /** v12.88 the ball came down out of a lofted pass / switch / cross (not a pass along the grass). */
  readonly aerialDrop?: boolean;
}

export function dressFirstTouch(state: PitchSimState, receiver: PlayerAgentState, c: FirstTouchDressInput): void {
  if (!MOTION_DRESS_CONFIG.enabled || receiver.slotIndex === 0) return;
  const dir = receiver.isHome ? 1 : -1;
  const rSpeed = speedMs(receiver.vx, receiver.vy);
  const inSpeed = speedMs(c.inVx, c.inVy);
  const runWithBall =
    rSpeed > 4 &&
    inSpeed > 0.5 &&
    (receiver.vx * c.inVx * PITCH_LENGTH_M * PITCH_LENGTH_M + receiver.vy * c.inVy * PITCH_WIDTH_M * PITCH_WIDTH_M) /
      (rSpeed * inSpeed) >
      0.5;
  const variant = resolveFirstTouchBodyVariant({
    basePose: c.pose,
    turn: c.turn,
    receiveZ: c.receiveZ,
    // facing his own goal, or the ball played up to him from behind that he stands to meet
    backToAttack:
      Math.cos(receiver.facingAngle) * dir < -0.25 ||
      (!runWithBall && inSpeed > 0.5 && (c.inVx * PITCH_LENGTH_M * dir) / inSpeed > 0.35),
    nearestOppM: c.nearOpp * PITCH_LENGTH_M,
    oppOnBack: c.oppOnBack,
    onTheRun: runWithBall,
    openBody: c.openBody,
    dri: receiver.profile.attrs.dri,
    eliteTechnician: c.eliteTechnician,
    clumsy: c.clumsy,
    aerialDrop: c.aerialDrop === true,
    u: motionRoll(state, manSalt(receiver, 3)),
  });
  if (variant) dress(state, receiver, variant, c.pose);
}

// ============================================================================
// The carrier
// ============================================================================

function wrapAngle(a: number): number {
  let v = a;
  while (v > Math.PI) v -= Math.PI * 2;
  while (v < -Math.PI) v += Math.PI * 2;
  return v;
}

/** After the carrier's decision: the body of what he just chose (over his gait / his shield). */
export function dressCarrierDecision(state: PitchSimState, carrier: PlayerAgentState): void {
  if (!MOTION_DRESS_CONFIG.enabled || carrier.slotIndex === 0) return;
  if (carrier.motionVariant || state.activeSkillMove || state.activeDuel) return;
  if (!MOTION_OVERLAY_HOSTS.has(carrier.spriteAction)) return;
  const ball = state.ball;
  if (ball.ownerTeamIsHome !== carrier.isHome || ball.ownerIdx !== carrier.slotIndex) return;
  const variant = resolveCarrierBody(state, carrier, carrier.lastActionId ?? '');
  if (variant && dress(state, carrier, variant, null)) carrier.motionDressAt = state.simTime;
}

/** A carrier on a run takes one of these bodies on an ordinary touch (never the hold / the take-on ones). */
const CARRIER_TOUCH_BODIES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'sole_roll_split',
  'fake_cross_chop',
  'winger_cut_inside',
  'shield_arm_bar_run',
  'body_swerve_lean',
  'head_up_scan_carry',
  'post_spin_off_shoulder',
  'stutter_step_freeze',
]);
/** One carrier body on a touch per man at most this often (s): seen now and then, not on every stride. */
export const CARRIER_TOUCH_DRESS_GAP_SEC = 2.2;
/** The touch's own key frame is drawn this long after the touch (timer units: a loaded beat first). */
const CARRIER_TOUCH_KEY_LEAD = 0.06 * MOTION_DRESS_TIMER_RATE;

/** The ball was just touched: a carrier knocking it on his run may take a body for it. */
function dressCarrierTouch(state: PitchSimState): void {
  if (!MOTION_DRESS_CONFIG.enabled || state.activeSkillMove || state.activeDuel || state.restart) return;
  const ball = state.ball;
  if (ball.ownerIdx === null || ball.ownerTeamIsHome === null || ball.z > 0.03) return;
  if (ball.lastTouchIdx !== ball.ownerIdx || ball.lastTouchTeamIsHome !== ball.ownerTeamIsHome) return;
  if (ball.ownedTime < 0.4) return;
  const carrier = (ball.ownerTeamIsHome ? state.homeAgents : state.awayAgents)[ball.ownerIdx];
  if (!carrier || carrier.slotIndex === 0 || carrier.motionVariant) return;
  if (!MOTION_OVERLAY_HOSTS.has(carrier.spriteAction) || carrier.spriteAction === 'shield_scan') return;
  if (state.simTime - (carrier.motionDressAt ?? -99) < CARRIER_TOUCH_DRESS_GAP_SEC) return;
  const variant = resolveCarrierBody(state, carrier, 'dribble_carry');
  if (!variant || !CARRIER_TOUCH_BODIES.has(variant)) return;
  if (dress(state, carrier, variant, null)) {
    carrier.motionDressAt = state.simTime;
    carrier.motionVariantKeyLead = CARRIER_TOUCH_KEY_LEAD;
  }
}

function resolveCarrierBody(state: PitchSimState, carrier: PlayerAgentState, actionId: string): PitchSpriteAction | null {
  const dir = carrier.isHome ? 1 : -1;
  const opps = carrier.isHome ? state.awayAgents : state.homeAgents;
  let n1: PlayerAgentState | null = null;
  let n2: PlayerAgentState | null = null;
  let d1 = Number.POSITIVE_INFINITY;
  let d2 = Number.POSITIVE_INFINITY;
  for (let i = 0; i < opps.length; i += 1) {
    const o = opps[i];
    if (o.sentOff) continue;
    const d = gapM(o.x, o.y, carrier.x, carrier.y);
    if (d < d1) {
      n2 = n1;
      d2 = d1;
      n1 = o;
      d1 = d;
    } else if (d < d2) {
      n2 = o;
      d2 = d;
    }
  }
  const sp = speedMs(carrier.vx, carrier.vy);
  // his run in metres (the facing when he is near standing)
  const hx = sp > 0.6 ? (carrier.vx * PITCH_LENGTH_M) / sp : Math.cos(carrier.facingAngle);
  const hy = sp > 0.6 ? (carrier.vy * PITCH_WIDTH_M) / sp : Math.sin(carrier.facingAngle);
  const rel = (o: PlayerAgentState | null): { along: number; side: number } => {
    if (!o) return { along: 0, side: 0 };
    const rx = (o.x - carrier.x) * PITCH_LENGTH_M;
    const ry = (o.y - carrier.y) * PITCH_WIDTH_M;
    return { along: rx * hx + ry * hy, side: rx * hy - ry * hx };
  };
  const r1 = rel(n1);
  const r2 = rel(n2);
  const oppOnBack = n1 !== null && (n1.x - carrier.x) * dir > 0.004;
  const tx = carrier.targetX - carrier.x;
  const ty = carrier.targetY - carrier.y;
  const turn =
    Math.hypot(tx, ty) > 0.004 && sp > 0.6
      ? Math.abs(wrapAngle(Math.atan2(ty * PITCH_WIDTH_M, tx * PITCH_LENGTH_M) - Math.atan2(hy, hx)))
      : 0;
  const inward = ty * (0.5 - carrier.y) > 0;
  const margins = resolveLineGuardMargins(carrier.profile.attrs.dri ?? 60, 70);
  return resolveCarrierMotionVariant({
    actionId,
    backToAttack: hx * dir < -0.25,
    nearestOppM: d1,
    secondOppM: d2,
    oppOnBack,
    oppAlongside: n1 !== null && Math.abs(r1.along) < 1.2 && Math.abs(r1.side) < 2,
    oppsEitherSide: n1 !== null && n2 !== null && r1.along > -0.5 && r2.along > -0.5 && r1.side * r2.side < 0,
    depth: depthOf(carrier.isHome, carrier.x),
    wide: Math.abs(carrier.y - 0.5),
    secondsToLine: resolveSecondsToLineBand(carrier.x, carrier.y, carrier.vx, carrier.vy, margins),
    inwardTurn: inward ? turn : -turn,
    speedMs: sp,
    nearestAheadM: n1 !== null ? r1.along : -1,
    dri: carrier.profile.attrs.dri,
    u: motionRoll(state, manSalt(carrier, 4)),
  });
}

/** The line guard folded his run off the line: the ride along it / the drag back at the byline. */
export function dressLineFold(
  state: PitchSimState,
  carrier: PlayerAgentState,
  line: 'side' | 'end' | 'corner',
  bylineFold: boolean,
): void {
  if (!MOTION_DRESS_CONFIG.enabled) return;
  // one fold body per run along a line (the guard folds touch after touch while he rides it)
  if (state.simTime - (carrier.motionDressAt ?? -99) < CARRIER_TOUCH_DRESS_GAP_SEC) return;
  const dir = carrier.isHome ? 1 : -1;
  const opps = carrier.isHome ? state.awayAgents : state.homeAgents;
  let near = Number.POSITIVE_INFINITY;
  let onBack = false;
  for (let i = 0; i < opps.length; i += 1) {
    const o = opps[i];
    if (o.sentOff) continue;
    const d = gapM(o.x, o.y, carrier.x, carrier.y);
    if (d < near) {
      near = d;
      onBack = (o.x - carrier.x) * dir > 0.004;
    }
  }
  const body = resolveLineFoldBody(line, bylineFold, near, onBack, motionRoll(state, manSalt(carrier, 11)));
  if (dress(state, carrier, body, carrier.spriteAction)) carrier.motionDressAt = state.simTime;
}

/** A duel won by the carrier: the lean past a man who went in, instead of his exit touch. */
export function dressDuelSwerve(
  state: PitchSimState,
  carrier: PlayerAgentState,
  defenderLunging: boolean,
  exitPose: PitchSpriteAction,
): void {
  if (!MOTION_DRESS_CONFIG.enabled) return;
  const variant = resolveDuelSwerveBody(defenderLunging, carrier.profile.attrs.dri, motionRoll(state, manSalt(carrier, 5)));
  if (variant) dress(state, carrier, variant, exitPose);
}

// ============================================================================
// Defending and the keeper
// ============================================================================

/**
 * A tackle the engine resolved (its slide pose is set): the body the man really went in with. `victim`
 * is the man he took it off (null: a pass cut out).
 */
export function dressTackleBody(
  state: PitchSimState,
  tackler: PlayerAgentState,
  victim: PlayerAgentState | null,
  won: boolean,
): void {
  // v12.85+ a ball won now and then earns a small roar (and a team-mate's clap)
  if (won) noteDefensiveWin(state, tackler, 'tackle');
  if (!MOTION_DRESS_CONFIG.enabled || tackler.slotIndex === 0 || tackler.spriteAction !== 'slide_tackle') return;
  let fromBehind = false;
  const ball = state.ball;
  const man =
    victim ??
    (ball.ownerIdx !== null && ball.ownerTeamIsHome === !tackler.isHome
      ? (ball.ownerTeamIsHome ? state.homeAgents : state.awayAgents)[ball.ownerIdx]
      : null);
  if (man) {
    const vs = speedMs(man.vx, man.vy);
    if (vs > 1) {
      const ax = (man.x - tackler.x) * PITCH_LENGTH_M;
      const ay = (man.y - tackler.y) * PITCH_WIDTH_M;
      const al = Math.max(0.01, Math.hypot(ax, ay));
      fromBehind = (ax * man.vx * PITCH_LENGTH_M + ay * man.vy * PITCH_WIDTH_M) / (al * vs) > 0.3;
    }
  }
  const variant = resolveTackleBodyVariant({
    won,
    fromBehind,
    tacklerSpeedMs: speedMs(tackler.vx, tackler.vy),
    reachM: gapM(tackler.x, tackler.y, ball.x, ball.y),
    def: tackler.profile.attrs.def,
    u: motionRoll(state, manSalt(tackler, 6)),
  });
  dress(state, tackler, variant, 'slide_tackle');
}

/** A shot met by a man who set himself in its way: side-on, braced, the arms tucked behind. */
export function dressShotBlock(state: PitchSimState, blocker: PlayerAgentState): void {
  noteDefensiveWin(state, blocker, 'block');
  if (!MOTION_DRESS_CONFIG.enabled || blocker.slotIndex === 0) return;
  const base = blocker.spriteAction;
  if (base !== 'block_lunge' && base !== 'slide_tackle') return;
  const set = speedMs(blocker.vx, blocker.vy) < (base === 'block_lunge' ? 3.2 : 1.6);
  if (set && motionRoll(state, manSalt(blocker, 10)) < 0.75) dress(state, blocker, 'block_sideon_brace', base);
}

/** A header won in the air: in his own half, by the side defending it, the clearance. */
export function dressDefensiveHeader(state: PitchSimState, winner: PlayerAgentState): void {
  if (!MOTION_DRESS_CONFIG.enabled || winner.slotIndex === 0 || winner.spriteAction !== 'header_jump') return;
  const depth = depthOf(winner.isHome, winner.x);
  const defending = state.possessionIsHome !== winner.isHome || depth < 0.5;
  if (defending && depth < 0.5) noteDefensiveWin(state, winner, 'header');
  const variant = resolveDefensiveHeaderBody(defending && depth < 0.5, depth, motionRoll(state, manSalt(winner, 7)));
  dress(state, winner, variant, 'header_jump');
}

/** A shot parried from a fresh body (not a set he was already in, not the dive). */
export function dressKeeperSave(
  state: PitchSimState,
  gk: PlayerAgentState,
  parryPose: PitchSpriteAction,
  inVx: number,
  inVy: number,
): void {
  if (!MOTION_DRESS_CONFIG.enabled || gk.slotIndex !== 0 || gk.spriteAction !== parryPose) return;
  const ball = state.ball;
  // v13.0 the posts of the pitch itself (the goal is drawn and played wider than a real 7.32 m one)
  const postGap = Math.min(Math.abs(ball.y - GOAL_POST_Y_MIN), Math.abs(ball.y - GOAL_POST_Y_MAX)) * PITCH_WIDTH_M;
  const variant = resolveKeeperSaveBodyVariant({
    basePose: parryPose,
    postGapM: postGap,
    shotSpeedMs: speedMs(inVx, inVy),
    rangeM: gapM(ball.originX, ball.originY, gk.x, gk.y),
    z: ball.z,
    u: motionRoll(state, manSalt(gk, 8)),
  });
  dress(state, gk, variant, parryPose);
}

/** The keeper punches a cross: both fists into a crowded six-yard box. */
export function dressKeeperPunch(state: PitchSimState, gk: PlayerAgentState): void {
  if (!MOTION_DRESS_CONFIG.enabled || gk.spriteAction !== 'gk_punch_clear') return;
  let bodies = 0;
  for (let t = 0; t < 2; t += 1) {
    const team = t === 0 ? state.homeAgents : state.awayAgents;
    for (let i = 1; i < team.length; i += 1) {
      const a = team[i];
      if (!a.sentOff && gapM(a.x, a.y, gk.x, gk.y) < 3) bodies += 1;
    }
  }
  dress(state, gk, resolveKeeperPunchBody(bodies, motionRoll(state, manSalt(gk, 9))), 'gk_punch_clear');
}
