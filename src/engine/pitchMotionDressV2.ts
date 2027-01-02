/**
 * v13.0 the second motion library on the pitch: one watcher, run after the step has been played out.
 *
 * It keeps a note of what every man and the ball looked like a tick ago and reads what the step just
 * did - a man went into a touch / a tackle / a dive, the ball left a foot, a runner turned, a set piece
 * is about to be struck, a goal, a card, the final whistle - and puts the body or the gesture that
 * belongs to it on the man it belongs to. Render-only: it writes `motionVariant*` and its own notes,
 * never a pose, a position, an outcome or a random number, so play is the same with or without it.
 */
import { PITCH_LENGTH_M, PITCH_WIDTH_M } from './pitchBallRoll';
import type { V13GestureId, V13MotionId } from './pitchMotionActionIdsV2';
import {
  dressV13,
  isMotionDressShown,
  isMotionOverlayHost,
  MOTION_DRESS_CONFIG,
  MOTION_DRESS_TIMER_RATE,
  motionRoll,
  playStripOver,
} from './pitchMotionDress';
import { cueGesture, gestureNow, isStandingHost, MOTION_EMOTE_CONFIG } from './pitchMotionEmotes';
import { isV13Motion, ON_THE_TURF_BODIES, resolveV13StripSec } from './pitchMotionV2Timing';
import {
  isCornerPocket,
  pickV13Block,
  pickV13Carrier,
  pickV13Celebration,
  pickV13DefendingHeader,
  pickV13FirstTouch,
  pickV13KeeperDelivery,
  pickV13LiftedSkill,
  pickV13Pass,
  pickV13Save,
  pickV13Shot,
  pickV13Tackle,
  V13_PASS_BASES,
  V13_SAVE_BASES,
  V13_TOUCH_BASES,
} from './pitchMotionLibraryV2';
import type { V13CarrierContext, V13PassContext } from './pitchMotionLibraryV2';
import type {
  BallFlightType,
  DirectorCueState,
  PitchRestartState,
  PitchSimState,
  PitchSpriteAction,
  PlayerAgentState,
} from './pitchSimTypes';
import { GOAL_POST_Y_MAX, GOAL_POST_Y_MIN } from './pitchSkillBallPhysics';

const MEN = 22;
/** The same man takes a carrier / marker body off a gait at most this often (s). */
export const V13_GAIT_BODY_GAP_SEC = 2.6;
/** A V1285 body already on him this tick keeps its place in this share of the moments. */
const V1285_KEEPS_SHARE = 0.42;
/** A set-piece run-up body goes on this long (s) before the strike. */
const RUN_UP_LEAD_SEC = 0.4;
/** A gesture of the wait is not begun with less than this left before the kick, nor before the engine's own signal is out (s). */
const WAIT_GESTURE_MIN_SEC = 0.7;
const WAIT_SIGNAL_SEC = 0.05;
/** A keeper's second save inside this long (s) is the scramble back up. */
const DOUBLE_SAVE_SEC = 6;
/** How long a man just on may wait for a moment to bounce on his toes (s). */
const SUB_HOP_WAIT_SEC = 30;

/** What the last step left behind (render-only, never read by play). */
export interface MotionV2Memory {
  readonly pose: PitchSpriteAction[];
  readonly timer: number[];
  /** The body or gesture he had on. */
  readonly worn: (PitchSpriteAction | null)[];
  readonly right: boolean[];
  /** The way he faced a quarter of a second ago or so (a shot off the turn). */
  readonly angle: number[];
  angleBeat: number;
  readonly speed: number[];
  /** Sim time a gait body may next go on him. */
  readonly freeAt: number[];
  ball: {
    owner: number;
    vx: number;
    vy: number;
    x: number;
    y: number;
    z: number;
    ownedTime: number;
    seq: number;
    elapsed: number;
    flight: BallFlightType;
  };
  beat: number;
  saveAt: [number, number];
  restart: PitchRestartState | null;
  /** The man in a set-piece run-up, the body he is in, and when he is due to strike (sim s). */
  runUp: { man: number; id: V13MotionId; dueAt: number } | null;
  setPieceKey: string;
  /** The gestures of the wait over it, until each man stands there (or gives the engine's own signal). */
  waits: { man: number; id: V13GestureId; faceX: number | null; from: number }[];
  goals: [number, number];
  offsides: number;
  shotResult: string | null;
  lastShooter: number;
  cardKey: string;
  foulKey: string;
  varSeen: boolean;
  whistleSeen: boolean;
  /** The minute each man came on, as last seen (0: from the start). */
  cameOn: number[];
  lastPasser: number;
}

const flat = (a: Pick<PlayerAgentState, 'isHome' | 'slotIndex'>): number => (a.isHome ? 0 : 11) + a.slotIndex;
const manAt = (state: PitchSimState, k: number): PlayerAgentState | undefined =>
  k < 0 ? undefined : k < 11 ? state.homeAgents[k] : state.awayAgents[k - 11];
const teamOf = (state: PitchSimState, isHome: boolean): PlayerAgentState[] => (isHome ? state.homeAgents : state.awayAgents);
const depthOf = (isHome: boolean, x: number): number => (isHome ? x : 1 - x);
const gapM = (ax: number, ay: number, bx: number, by: number): number =>
  Math.hypot((ax - bx) * PITCH_LENGTH_M, (ay - by) * PITCH_WIDTH_M);
const speedOf = (a: Pick<PlayerAgentState, 'vx' | 'vy'>): number => Math.hypot(a.vx * PITCH_LENGTH_M, a.vy * PITCH_WIDTH_M);
const roll = (state: PitchSimState, a: PlayerAgentState, k: number): number =>
  motionRoll(state, a.slotIndex * 197 + (a.isHome ? 29 : 83) + k * 6151);

function createMemory(state: PitchSimState): MotionV2Memory {
  const men = [...state.homeAgents, ...state.awayAgents];
  const fill = <T,>(f: (a: PlayerAgentState | undefined) => T): T[] => Array.from({ length: MEN }, (_, k) => f(men[k]));
  const b = state.ball;
  return {
    pose: fill<PitchSpriteAction>((a) => a?.spriteAction ?? 'idle'),
    timer: fill((a) => a?.spriteAnimTimer ?? 0),
    worn: fill<PitchSpriteAction | null>((a) => a?.motionVariant ?? null),
    right: fill((a) => a?.facingRight ?? true),
    angle: fill((a) => a?.facingAngle ?? 0),
    angleBeat: -1,
    speed: fill(() => 0),
    freeAt: fill(() => 0),
    ball: {
      owner: ownerOf(state),
      vx: b.vx,
      vy: b.vy,
      x: b.x,
      y: b.y,
      z: b.z,
      ownedTime: b.ownedTime,
      seq: b.touchSeq ?? 0,
      elapsed: b.flightElapsed,
      flight: b.flightType,
    },
    beat: -1,
    saveAt: [-99, -99],
    restart: null,
    runUp: null,
    setPieceKey: '',
    waits: [],
    goals: [state.homeGoalsLive, state.awayGoalsLive],
    offsides: offsideCount(state),
    shotResult: null,
    lastShooter: -1,
    cardKey: '',
    foulKey: '',
    varSeen: false,
    whistleSeen: false,
    cameOn: Array.from({ length: MEN }, () => 0),
    lastPasser: -1,
  };
}

function ownerOf(state: PitchSimState): number {
  const b = state.ball;
  return b.ownerIdx === null || b.ownerTeamIsHome === null ? -1 : (b.ownerTeamIsHome ? 0 : 11) + b.ownerIdx;
}

function offsideCount(state: PitchSimState): number {
  return state.stats.offsideCalls ?? 0;
}

function nearestOpponent(state: PitchSimState, a: PlayerAgentState, withKeeper: boolean): { man: PlayerAgentState | null; d: number } {
  let man: PlayerAgentState | null = null;
  let d = Number.POSITIVE_INFINITY;
  const opps = teamOf(state, !a.isHome);
  for (let i = withKeeper ? 0 : 1; i < opps.length; i += 1) {
    const o = opps[i];
    if (o.sentOff) continue;
    const g = gapM(o.x, o.y, a.x, a.y);
    if (g < d) {
      d = g;
      man = o;
    }
  }
  return { man, d };
}

// ============================================================================
// Bodies
// ============================================================================

function dressTouch(state: PitchSimState, mem: MotionV2Memory, a: PlayerAgentState): void {
  const pre = mem.ball;
  // a stretch goes out before the ball is there, every other touch is on it
  if (a.spriteAction !== 'lateral_stretch_reach' && (ownerOf(state) !== flat(a) || state.ball.ownedTime > 0.2)) return;
  // the toe he stretched out got there: the same slide goes on through the touch
  if (a.spriteAction === 'side_trap_cushion' && mem.worn[flat(a)] === 'trap_sliding_toe_rescue') {
    dressV13(state, a, 'trap_sliding_toe_rescue', a.spriteAction, { keep: true });
    return;
  }
  const near = nearestOpponent(state, a, false);
  const dir = a.isHome ? 1 : -1;
  const sp = speedOf(a);
  const bvx = pre.vx * PITCH_LENGTH_M;
  const bvy = pre.vy * PITCH_WIDTH_M;
  const bs = Math.hypot(bvx, bvy);
  const toX = (pre.x - a.x) * PITCH_LENGTH_M;
  const toY = (pre.y - a.y) * PITCH_WIDTH_M;
  const reach = Math.hypot(toX, toY);
  const id = pickV13FirstTouch({
    base: a.spriteAction,
    ballMs: bs,
    ballZ: pre.z,
    alongRun: sp > 0.5 && bs > 0.5 ? (a.vx * PITCH_LENGTH_M * bvx + a.vy * PITCH_WIDTH_M * bvy) / (sp * bs) : 0,
    ballAheadCos: reach > 0.05 ? (Math.cos(a.facingAngle) * toX + Math.sin(a.facingAngle) * toY) / reach : 1,
    reachM: reach,
    speedMs: sp,
    oppM: near.d,
    oppOnBack: near.man !== null && (near.man.x - a.x) * dir > 0.004,
    dri: a.profile.attrs.dri,
    u: roll(state, a, 1),
  });
  if (!id || !mayReplace(state, a, 2)) return;
  // the turning bodies are seen from the side he turns to
  const turns = id === 'trap_turn_press_roll' || id === 'drib_press_spin_out';
  dressV13(state, a, id, a.spriteAction, { faceRight: turns ? !a.facingRight : undefined });
}

/** Shut in down by their corner flag: he turns his back on the man and guards it with his body. */
function dressCornerShield(state: PitchSimState, mem: MotionV2Memory, a: PlayerAgentState): void {
  const k = flat(a);
  if (a.slotIndex === 0 || a.motionVariant || mem.freeAt[k] > state.simTime || ownerOf(state) !== k) return;
  if (!isCornerPocket(depthOf(a.isHome, a.x), Math.abs(a.y - 0.5)) || nearestOpponent(state, a, false).d > 5) return;
  if (dressV13(state, a, 'drib_corner_shield_turn', null, { faceRight: a.facingRight })) mem.freeAt[k] = state.simTime + V13_GAIT_BODY_GAP_SEC * 2;
}

/** A V1285 body put on in this same step keeps its place half of the time. */
function mayReplace(state: PitchSimState, a: PlayerAgentState, k: number): boolean {
  return !a.motionVariant || roll(state, a, 40 + k) >= V1285_KEEPS_SHARE;
}

type CarrierMoment = V13CarrierContext['moment'];

function dressCarrier(
  state: PitchSimState,
  mem: MotionV2Memory,
  a: PlayerAgentState,
  moment: CarrierMoment,
  base: PitchSpriteAction | null,
): boolean {
  const k = flat(a);
  if (a.slotIndex === 0 || state.activeSkillMove || (base === null && mem.freeAt[k] > state.simTime)) return false;
  const near = nearestOpponent(state, a, false);
  const sp = speedOf(a);
  const dir = a.isHome ? 1 : -1;
  const hx = sp > 0.6 ? (a.vx * PITCH_LENGTH_M) / sp : Math.cos(a.facingAngle);
  const hy = sp > 0.6 ? (a.vy * PITCH_WIDTH_M) / sp : Math.sin(a.facingAngle);
  const rx = near.man ? (near.man.x - a.x) * PITCH_LENGTH_M : 0;
  const ry = near.man ? (near.man.y - a.y) * PITCH_WIDTH_M : 0;
  const id = pickV13Carrier({
    moment,
    speedMs: sp,
    oppM: near.d,
    oppAheadM: rx * hx + ry * hy,
    oppSideM: Math.abs(rx * hy - ry * hx),
    oppOnBack: near.man !== null && (near.man.x - a.x) * dir > 0.004,
    depth: depthOf(a.isHome, a.x),
    wide: Math.abs(a.y - 0.5),
    inward: hy * (0.5 - a.y) > 0,
    dri: a.profile.attrs.dri,
    u: roll(state, a, 3),
  });
  if (!id || !mayReplace(state, a, 4)) return false;
  // the drag behind the standing leg starts on the side he came from, the others end on the new one
  const faceRight = moment !== 'turn_new' ? undefined : id === 'drib_cruyff_tuck_behind' ? !a.facingRight : a.facingRight;
  const ok = dressV13(state, a, id, base, { faceRight, keyLead: moment === 'touch' ? 0.06 * MOTION_DRESS_TIMER_RATE : undefined });
  if (ok) mem.freeAt[k] = state.simTime + V13_GAIT_BODY_GAP_SEC;
  return ok;
}

const PASS_FLIGHTS: ReadonlySet<BallFlightType> = new Set<BallFlightType>(['ground_pass', 'through_ball', 'long_switch', 'cross']);
const CLEAR_BASES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>(['power_kick', 'pass_kick', 'volley_kick']);
const HEAD_BASES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'header_jump',
  'shot_diving_header',
  'near_post_flick_header',
]);

/** The man in the way of a shot makes himself big with his hands behind his back. */
function braceForShot(state: PitchSimState, mem: MotionV2Memory, shooter: PlayerAgentState): void {
  const ball = state.ball;
  const goalX = shooter.isHome ? 1 : 0;
  for (const d of teamOf(state, !shooter.isHome)) {
    if (d.slotIndex === 0 || d.sentOff || d.motionVariant || !isMotionOverlayHost(d.spriteAction) || speedOf(d) > 3.6) continue;
    const m = gapM(d.x, d.y, shooter.x, shooter.y);
    if (m > 11 || Math.abs(goalX - d.x) > Math.abs(goalX - shooter.x)) continue;
    // metres off the line of the shot
    const lx = (ball.destX - ball.originX) * PITCH_LENGTH_M;
    const ly = (ball.destY - ball.originY) * PITCH_WIDTH_M;
    const off = Math.abs((d.x - ball.originX) * PITCH_LENGTH_M * ly - (d.y - ball.originY) * PITCH_WIDTH_M * lx) / Math.max(1, Math.hypot(lx, ly));
    if (off > 3.4 || roll(state, d, 25) >= 0.6) continue;
    if (dressV13(state, d, 'def_block_hands_behind', null, { keyLead: 0.12 * MOTION_DRESS_TIMER_RATE })) {
      mem.freeAt[flat(d)] = state.simTime + V13_GAIT_BODY_GAP_SEC;
    }
  }
}

/** The ball has just left a man's foot / head. */
function dressStrike(state: PitchSimState, mem: MotionV2Memory, a: PlayerAgentState): void {
  const ball = state.ball;
  const k = flat(a);
  const base = a.spriteAction;
  const pre = mem.ball;
  const own = pre.owner === k;
  const depth = depthOf(a.isHome, a.x);
  const director = state.director;
  if (mem.runUp && mem.runUp.man === k) return;
  if (a.slotIndex === 0) return;
  if (ball.flightType === 'shot') {
    mem.lastShooter = k;
    const goalX = a.isHome ? 1 : 0;
    const gk = teamOf(state, !a.isHome)[0];
    const near = nearestOpponent(state, a, false);
    const toGoal = Math.atan2((0.5 - a.y) * PITCH_WIDTH_M, (goalX - a.x) * PITCH_LENGTH_M);
    let off = Math.abs(mem.angle[k] - toGoal) % (Math.PI * 2);
    if (off > Math.PI) off = Math.PI * 2 - off;
    const side = a.y < 0.5 ? 1 : -1;
    const penalty = director?.pattern === 'penalty_kick' && director.isHomeAttack === a.isHome && director.scorerIdx === a.slotIndex;
    const id = pickV13Shot({
      base,
      shotStyle: ball.shotStyle,
      strikeZ: ball.originZ,
      endZ: ball.maxArcZ,
      distM: gapM(a.x, a.y, goalX, 0.5),
      farSideM: (ball.destY - 0.5) * PITCH_WIDTH_M * side,
      offGoalDeg: (off * 180) / Math.PI,
      speedMs: mem.speed[k],
      ownedSec: own ? pre.ownedTime : 0,
      defM: near.d,
      keeperM: gk && !gk.sentOff ? gapM(gk.x, gk.y, a.x, a.y) : 30,
      firstTime: !own || pre.ownedTime < 0.22,
      headed: HEAD_BASES.has(base) || ball.shotStyle === 'power_header',
      scramble: director ? director.scrambleMode !== 'none' : false,
      tapIn: director?.scrambleMode === 'tap_in',
      penalty,
      penaltyCentre: director?.pkDirection === 'center',
      sho: a.profile.attrs.sho,
      dri: a.profile.attrs.dri,
      u: roll(state, a, 5),
    });
    if (id && mayReplace(state, a, 6)) dressV13(state, a, id, base);
    braceForShot(state, mem, a);
    return;
  }
  if (!PASS_FLIGHTS.has(ball.flightType)) return;
  mem.lastPasser = k;
  if (HEAD_BASES.has(base)) return;
  // hooked away over his own shoulder: a high ball in his own third met on the full
  if (CLEAR_BASES.has(base) && depth < 0.36 && (a.lastActionId === 'clear_danger' || ball.originZ > 0.08) && ball.maxArcZ > 0.14) {
    if (roll(state, a, 9) < 0.6 && mayReplace(state, a, 10)) dressV13(state, a, 'def_overhead_hook_clear', base);
    return;
  }
  if (!V13_PASS_BASES.has(base)) return;
  const c: V13PassContext = {
    base,
    flight: ball.flightType as V13PassContext['flight'],
    distM: gapM(ball.originX, ball.originY, ball.destX, ball.destY),
    arcZ: ball.maxArcZ,
    fromZ: ball.originZ,
    speedMs: mem.speed[k],
    depth,
    wide: Math.abs(a.y - 0.5),
    firstTime: !own || pre.ownedTime < 0.25,
    destDepth: depthOf(a.isHome, ball.destX),
    destWide: Math.abs(ball.destY - 0.5),
    pas: a.profile.attrs.pas,
    u: roll(state, a, 11),
  };
  const id = pickV13Pass(c);
  if (id && mayReplace(state, a, 12)) dressV13(state, a, id, base);
}

function dressDefender(state: PitchSimState, a: PlayerAgentState): void {
  const base = a.spriteAction;
  const ball = state.ball;
  if (a.slotIndex === 0) return;
  if (base === 'header_jump') {
    // up against their ball into his own third: over everybody
    const against = ball.lastTouchTeamIsHome !== a.isHome || ball.flightType === 'loose';
    const id = against ? pickV13DefendingHeader(depthOf(a.isHome, a.x), Math.abs(ball.originY - 0.5) > 0.2, roll(state, a, 7)) : null;
    if (id && mayReplace(state, a, 8)) dressV13(state, a, id, base);
    return;
  }
  if (base === 'duel_clash') {
    const duel = state.activeDuel;
    if (!duel || duel.carrierIsHome === a.isHome || duel.defenderIdx !== a.slotIndex || roll(state, a, 13) >= 0.55) return;
    // won without a run at it: a foot stabbed in, not a shoulder
    const poke = !duel.carrierWins && speedOf(a) < 3.4 && roll(state, a, 53) < 0.45;
    dressV13(state, a, duel.carrierWins ? 'def_shoulder_charge_lose' : poke ? 'def_poke_lunge_step' : 'def_shoulder_charge_win', base);
    return;
  }
  if (base === 'scramble_get_up' || base === 'foul_get_up') {
    if (roll(state, a, 14) < (base === 'scramble_get_up' ? 0.9 : 0.45)) dressV13(state, a, 'def_scramble_up_rush', base);
    return;
  }
  const shotIn = ball.flightType === 'shot' && ball.ownerIdx === null;
  if (base === 'block_lunge' || (base === 'slide_tackle' && shotIn)) {
    const id = pickV13Block(speedOf(a), gapM(ball.originX, ball.originY, a.x, a.y), roll(state, a, 15));
    if (id && mayReplace(state, a, 16)) dressV13(state, a, id, base);
    return;
  }
  if (base !== 'slide_tackle') return;
  const k = ownerOf(state);
  const man = k >= 0 && k < 11 !== a.isHome ? manAt(state, k) : undefined;
  let fromBehind = false;
  if (man) {
    const vs = speedOf(man);
    const ax = (man.x - a.x) * PITCH_LENGTH_M;
    const ay = (man.y - a.y) * PITCH_WIDTH_M;
    const al = Math.max(0.01, Math.hypot(ax, ay));
    fromBehind = vs > 1 && (ax * man.vx * PITCH_LENGTH_M + ay * man.vy * PITCH_WIDTH_M) / (al * vs) > 0.3;
  }
  const id = pickV13Tackle({
    onMan: man !== undefined,
    speedMs: speedOf(a),
    fromBehind,
    reachM: gapM(a.x, a.y, ball.x, ball.y),
    depth: depthOf(a.isHome, a.x),
    u: roll(state, a, 17),
  });
  if (id && mayReplace(state, a, 18)) dressV13(state, a, id, base);
}

function dressKeeper(state: PitchSimState, mem: MotionV2Memory, gk: PlayerAgentState): void {
  const base = gk.spriteAction;
  const t = gk.isHome ? 0 : 1;
  const ball = state.ball;
  if (base === 'power_kick' || base === 'pass_kick') {
    const rel = state.restartReleasedAt;
    const goalKick =
      (state.restart?.kind === 'goal_kick' && state.restart.teamIsHome === gk.isHome) ||
      (rel != null && rel.restart.kind === 'goal_kick' && rel.restart.teamIsHome === gk.isHome && state.simTime - rel.simTime < 0.3);
    if (goalKick && base === 'power_kick' && roll(state, gk, 19) < 0.72) dressV13(state, gk, 'gk_goal_kick_drive', base);
    return;
  }
  const out = pickV13KeeperDelivery(base, roll(state, gk, 20));
  if (out) {
    dressV13(state, gk, out, base);
    return;
  }
  if (!V13_SAVE_BASES.has(base)) return;
  // v15.6 taken round and down on the grass: that body is no save, and a save's strip ends up in the air
  if ((gk.gkBeatenUntil ?? -1) > state.simTime) return;
  const shot = ball.flightType === 'shot';
  const pre = mem.ball;
  const meetY = shot && ball.ownerIdx === null ? ball.destY : ball.y;
  const id = pickV13Save({
    base,
    z: gk.gkDiveZ ?? Math.max(pre.z, ball.z),
    ballMs: Math.hypot(pre.vx * PITCH_LENGTH_M, pre.vy * PITCH_WIDTH_M),
    postM: Math.min(Math.abs(meetY - GOAL_POST_Y_MIN), Math.abs(meetY - GOAL_POST_Y_MAX)) * PITCH_WIDTH_M,
    sideM: Math.abs(meetY - gk.y) * PITCH_WIDTH_M,
    rangeM: gapM(ball.originX, ball.originY, gk.x, gk.y),
    second: state.simTime - mem.saveAt[t] < DOUBLE_SAVE_SEC,
    u: roll(state, gk, 21),
  });
  mem.saveAt[t] = state.simTime;
  if (id && mayReplace(state, gk, 22)) dressV13(state, gk, id, base);
}

/** His facing has just flipped while he runs: a carrier's turn, a marker beaten and going after his man. */
function dressTurn(state: PitchSimState, mem: MotionV2Memory, a: PlayerAgentState): void {
  if (a.slotIndex === 0 || a.motionVariant || !isMotionOverlayHost(a.spriteAction) || state.restart) return;
  const k = flat(a);
  const owner = ownerOf(state);
  if (owner === k) {
    if (state.ball.ownedTime > 0.35) dressCarrier(state, mem, a, 'turn_new', null);
    return;
  }
  if (owner < 0 || owner < 11 === a.isHome || mem.freeAt[k] > state.simTime || speedOf(a) < 2.2) return;
  const man = manAt(state, owner);
  if (!man || gapM(man.x, man.y, a.x, a.y) > 5 || speedOf(man) < 2.5) return;
  if (roll(state, a, 23) >= 0.4) return;
  if (dressV13(state, a, 'def_beaten_chase_turn', null, { faceRight: a.facingRight })) {
    mem.freeAt[k] = state.simTime + V13_GAIT_BODY_GAP_SEC * 1.6;
  }
}

/** Twice a second: the man closing the carrier down holds him up, or leans on his back. */
function dressMarker(state: PitchSimState, mem: MotionV2Memory): void {
  const owner = manAt(state, ownerOf(state));
  if (!owner || owner.slotIndex === 0 || state.restart || state.activeDuel || state.activeSkillMove) return;
  const near = nearestOpponent(state, owner, false);
  const d = near.man;
  if (!d || d.motionVariant || !isMotionOverlayHost(d.spriteAction) || mem.freeAt[flat(d)] > state.simTime) return;
  const dir = owner.isHome ? 1 : -1;
  const goalSide = (d.x - owner.x) * dir > 0;
  const sp = speedOf(d);
  const backTo = Math.cos(owner.facingAngle) * dir < 0 || owner.spriteAction === 'shield_scan';
  const u = roll(state, d, 24);
  let id: V13MotionId | null = null;
  if (near.d < 2.6 && backTo && goalSide && sp < 3.6 && u < 0.6) id = 'def_back_check_hold';
  else if (near.d > 1.2 && near.d < 5 && goalSide && sp < 3.4 && u < 0.16) id = 'def_sidestep_delay_low';
  if (!id) return;
  const right = owner.x > d.x;
  if (dressV13(state, d, id, null, { faceRight: right })) mem.freeAt[flat(d)] = state.simTime + V13_GAIT_BODY_GAP_SEC * 2;
}

// ============================================================================
// Set pieces
// ============================================================================

/** Seconds to the strike of the staged set piece, its taker and what he is about to do (null: none). */
function readSetPiece(
  state: PitchSimState,
): { key: string; taker: PlayerAgentState; left: number; quick: boolean; kind: 'throw' | 'long_throw' | 'corner' | 'fk' | 'pk' } | null {
  const r = state.restart;
  if (r && r.phase === 'ready') {
    const taker = teamOf(state, r.teamIsHome)[r.takerIdx];
    if (!taker) return null;
    const left = r.readyDuration - r.timer;
    const key = `${r.kind}:${r.teamIsHome ? 'h' : 'a'}${r.takerIdx}:${Math.round(r.spotX * 500)}:${Math.round(r.spotY * 500)}`;
    if (r.kind === 'throw_in') {
      // hurled into the box, or with a skip up to the line well inside their half
      const long = r.throwRoutine === 'long_throw' || (!r.quick && depthOf(r.teamIsHome, r.spotX) > 0.52);
      return { key, taker, left, quick: r.quick, kind: long ? 'long_throw' : 'throw' };
    }
    if (r.kind === 'corner_kick') return { key, taker, left, quick: r.quick || r.cornerDelivery === 'short', kind: 'corner' };
    if (r.kind === 'free_kick') {
      const set = r.fkTier !== undefined && r.fkTier !== 'buildup';
      return { key, taker, left, quick: r.quick || !set, kind: 'fk' };
    }
    return null;
  }
  const d = state.director;
  if (!d || d.live || d.stage !== 'set_piece_setup') return null;
  const kind = d.pattern === 'penalty_kick' ? 'pk' : d.pattern === 'corner_kick' ? 'corner' : d.pattern === 'direct_free_kick' ? 'fk' : null;
  if (!kind) return null;
  const taker = setPieceTaker(state, d);
  if (!taker) return null;
  return { key: `d:${d.key}`, taker, left: d.stageDuration - d.stageTimer, quick: false, kind };
}

/** The man standing over the ball of a staged highlight set piece. */
function setPieceTaker(state: PitchSimState, d: DirectorCueState): PlayerAgentState | null {
  const spot = d.setPieceSpot ?? { x: state.ball.x, y: state.ball.y };
  let best: PlayerAgentState | null = null;
  let bestD = 7;
  for (const a of teamOf(state, d.isHomeAttack)) {
    if (a.slotIndex === 0 || a.sentOff) continue;
    const g = gapM(a.x, a.y, spot.x, spot.y);
    if (g < bestD) {
      bestD = g;
      best = a;
    }
  }
  return best;
}

function runUpBody(kind: 'throw' | 'long_throw' | 'corner' | 'fk' | 'pk', quick: boolean, state: PitchSimState): V13MotionId | null {
  switch (kind) {
    case 'throw':
      return quick || motionRoll(state, 26) < 0.6 ? 'throw_in_quick_release' : null;
    case 'long_throw':
      return 'throw_in_runup_hurl';
    case 'corner':
      return quick ? null : 'corner_inswing_runup';
    case 'fk':
      return quick ? null : 'fk_curl_strike_runup';
    case 'pk':
      return state.director?.pkDirection === 'center' ? 'pk_panenka_dink' : 'pk_power_runup';
  }
}

function stepSetPiece(state: PitchSimState, mem: MotionV2Memory): void {
  const now = state.simTime;
  const sp = readSetPiece(state);
  if (sp && sp.key !== mem.setPieceKey) {
    mem.setPieceKey = sp.key;
    mem.waits.length = 0;
    // the wait: the arm up at the corner, a breath over the free kick, the walk back from the spot
    if (!sp.quick && MOTION_EMOTE_CONFIG.enabled && sp.left > 0.7) {
      const wait: V13GestureId | null =
        sp.kind === 'corner' ? 'corner_arm_raise_signal' : sp.kind === 'fk' ? 'fk_wait_stance_breath' : sp.kind === 'pk' ? 'pk_breath_wait' : null;
      if (wait) mem.waits.push({ man: flat(sp.taker), id: wait, faceX: null, from: now });
      const gk = teamOf(state, !sp.taker.isHome)[0];
      if (gk && sp.kind !== 'throw' && sp.kind !== 'long_throw') {
        mem.waits.push({ man: flat(gk), id: sp.kind === 'fk' ? 'gk_wall_organise_shout' : 'gk_bounce_on_toes', faceX: sp.taker.x, from: now });
      }
    }
  }
  // the engine's own short signal comes a step later: the gesture goes on over it, or once he stands there
  for (let i = mem.waits.length - 1; i >= 0; i -= 1) {
    const w = mem.waits[i];
    const man = manAt(state, w.man);
    if (!sp || !man || sp.left < WAIT_GESTURE_MIN_SEC) {
      mem.waits.splice(i, 1);
      continue;
    }
    const signalling = man.spriteAction === 'call_for_ball' || man.spriteAction === 'set_piece_signal_double';
    if (!signalling && (now - w.from < WAIT_SIGNAL_SEC || !isStandingHost(man))) continue;
    gestureNow(state, man, w.id, signalling ? man.spriteAction : null, w.faceX);
    mem.waits.splice(i, 1);
  }
  const ru = mem.runUp;
  if (ru) {
    const man = manAt(state, ru.man);
    const struck = state.restart === null && (state.director?.stage !== 'set_piece_setup' || !sp);
    if (!man || now > ru.dueAt + 0.25) {
      mem.runUp = null;
    } else if (struck) {
      // struck: the same body goes on over the pose of the strike, from its key frame
      mem.runUp = null;
      dressV13(state, man, ru.id, man.spriteAction, { keyLead: 0, keep: true });
    }
    return;
  }
  if (!sp || sp.left > RUN_UP_LEAD_SEC || sp.left <= 0) return;
  const id = runUpBody(sp.kind, sp.quick, state);
  if (!id) return;
  const throwing = sp.kind === 'throw' || sp.kind === 'long_throw';
  const base = isMotionOverlayHost(sp.taker.spriteAction) ? null : sp.taker.spriteAction;
  if (throwing && base === null) return;
  if (dressV13(state, sp.taker, id, base, { keyLead: sp.left * MOTION_DRESS_TIMER_RATE })) {
    mem.runUp = { man: flat(sp.taker), id, dueAt: now + sp.left };
  }
}

// ============================================================================
// The story of the match
// ============================================================================

const lead = (state: PitchSimState, isHome: boolean): number =>
  isHome ? state.homeGoalsLive - state.awayGoalsLive : state.awayGoalsLive - state.homeGoalsLive;

/** The oldest hand of the best men out there leads them (the armband rule of the pitch). */
function captainOf(state: PitchSimState, isHome: boolean): PlayerAgentState | undefined {
  const men = teamOf(state, isHome).filter((a) => a.slotIndex !== 0 && !a.sentOff);
  return men.sort((a, b) => b.profile.ovr - a.profile.ovr || a.slotIndex - b.slotIndex)[0];
}

function nearestMate(state: PitchSimState, a: PlayerAgentState, maxM: number): PlayerAgentState | undefined {
  let best: PlayerAgentState | undefined;
  let d = maxM;
  for (const m of teamOf(state, a.isHome)) {
    if (m === a || m.sentOff || m.slotIndex === 0) continue;
    const g = gapM(m.x, m.y, a.x, a.y);
    if (g < d) {
      d = g;
      best = m;
    }
  }
  return best;
}

function watchGoal(state: PitchSimState, mem: MotionV2Memory): void {
  const [h, w] = mem.goals;
  if (state.homeGoalsLive === h && state.awayGoalsLive === w) return;
  const scoringIsHome = state.homeGoalsLive > h;
  mem.goals = [state.homeGoalsLive, state.awayGoalsLive];
  const beaten = teamOf(state, !scoringIsHome);
  const gk = beaten[0];
  // the beaten keeper: the turf slapped (always off a dive: he is down there), then a hand on his shoulder
  if (gk && !gk.sentOff && (gk.gkDiveSide || roll(state, gk, 30) < 0.55)) {
    cueGesture(state, gk, 'gk_concede_turf_slap', 0.35, 4, null, true);
  }
  const cb = gk ? nearestMate(state, gk, 14) : undefined;
  if (cb && roll(state, cb, 31) < 0.45) cueGesture(state, cb, 'story_console_pat', 0.9, 3, gk?.x ?? null, true);
  const cap = captainOf(state, !scoringIsHome);
  if (cap && cap !== cb && roll(state, cap, 32) < 0.6) cueGesture(state, cap, 'story_captain_rally_clap', 1.0, 6, null, true);
  // now and then somebody asks for the screen
  const asks = beaten.find((a) => a.slotIndex !== 0 && a !== cap && a !== cb && !a.sentOff && a.profile.position === 'DF');
  if (asks && roll(state, asks, 33) < 0.28) cueGesture(state, asks, 'story_var_square_gesture', 0.5, 2, state.referee?.x ?? null);
}

function dressCelebration(state: PitchSimState, a: PlayerAgentState): void {
  const d = state.director;
  if (!d || !MOTION_EMOTE_CONFIG.enabled) return;
  const scorer = d.scorerIdx === a.slotIndex && d.isHomeAttack === a.isHome;
  const id = pickV13Celebration({
    role: scorer ? 'scorer' : 'mate',
    minute: state.matchMinuteFloat,
    lead: lead(state, a.isHome),
    u: roll(state, a, 34),
  });
  if (id) gestureNow(state, a, id as V13GestureId, 'celebrate');
}

function watchIncidents(state: PitchSimState, mem: MotionV2Memory): void {
  // off the frame: he sinks down with his face in his hands, a mate comes over
  const res = state.lastOpenPlayShotResult ?? null;
  if (res !== mem.shotResult) {
    mem.shotResult = res;
    const shooter = manAt(state, mem.lastShooter);
    if (shooter && res === 'woodwork' && roll(state, shooter, 35) < 0.85) {
      cueGesture(state, shooter, 'story_woodwork_head_hold', 0.35, 3, null, true);
      const mate = nearestMate(state, shooter, 9);
      if (mate && roll(state, mate, 36) < 0.4) cueGesture(state, mate, 'story_console_pat', 1.4, 2.4, shooter.x);
    } else if (shooter && res === 'block' && shooter.slotIndex !== 0) {
      // the block: the two who made it slap hands
      const hero = nearestOpponent(state, shooter, false).man;
      const mate = hero ? nearestMate(state, hero, 7) : undefined;
      if (hero && mate && roll(state, hero, 37) < 0.35) {
        cueGesture(state, hero, 'story_high_five', 0.8, 2.6, mate.x);
        cueGesture(state, mate, 'story_high_five', 0.8, 2.6, hero.x);
      }
    }
  }
  const card = state.cardFlash;
  const cardKey = card ? `${card.isHome}:${card.idx}:${card.color}` : '';
  if (cardKey !== mem.cardKey) {
    mem.cardKey = cardKey;
    if (card) {
      const booked = teamOf(state, card.isHome)[card.idx];
      if (booked && card.color === 'yellow') cueGesture(state, booked, 'story_booking_regret', 0.5, 6, null, true);
      const mate = booked ? nearestMate(state, booked, 26) : undefined;
      if (mate && roll(state, mate, 38) < 0.8) cueGesture(state, mate, 'story_protest_then_calm', 0.4, 4, state.referee?.x ?? null);
    }
  }
  const foul = state.foulSpotHighlight;
  const foulKey = foul ? `${foul.victimIsHome}:${foul.victimIdx}:${foul.foulerIdx}` : '';
  if (foulKey !== mem.foulKey) {
    mem.foulKey = foulKey;
    if (foul) {
      const victim = teamOf(state, foul.victimIsHome)[foul.victimIdx];
      const fouler = teamOf(state, !foul.victimIsHome)[foul.foulerIdx];
      if (victim && victim.slotIndex !== 0 && roll(state, victim, 39) < 0.42) cueGesture(state, victim, 'story_injury_limp', 1.6, 12, null, true);
      const mate = fouler ? nearestMate(state, fouler, 20) : undefined;
      if (mate && roll(state, mate, 46) < 0.22) cueGesture(state, mate, 'story_protest_then_calm', 0.6, 3, state.referee?.x ?? null);
    }
  }
  const vr = state.varReview;
  if (!vr) mem.varSeen = false;
  else if (!mem.varSeen) {
    mem.varSeen = true;
    const men = teamOf(state, !vr.snapshot.attackIsHome).filter((a) => a.slotIndex !== 0 && !a.sentOff);
    const near = men.sort((a, b) => gapM(a.x, a.y, vr.spotX, vr.spotY) - gapM(b.x, b.y, vr.spotX, vr.spotY) || a.slotIndex - b.slotIndex);
    if (near[0]) cueGesture(state, near[0], 'story_var_square_gesture', 0.1, 3, state.referee?.x ?? null);
    if (near[1]) cueGesture(state, near[1], 'def_offside_arm_up', 0.05, 2, state.referee?.x ?? null);
  }
  const offs = offsideCount(state);
  if (offs !== mem.offsides) {
    mem.offsides = offs;
    // the flag is up: the line that caught him has its arms up already
    const defending = teamOf(state, mem.lastPasser >= 11);
    const line = defending
      .filter((a) => a.profile.position === 'DF' && !a.sentOff)
      .sort((a, b) => depthOf(a.isHome, a.x) - depthOf(b.isHome, b.x) || a.slotIndex - b.slotIndex);
    line.slice(0, 2).forEach((a, i) => {
      if (roll(state, a, 47 + i) < 0.85) cueGesture(state, a, 'def_offside_arm_up', 0.05 + i * 0.12, 2);
    });
  }
}

/** A ball played in behind: the last line's arm goes up for the flag as they turn. */
function appealOffside(state: PitchSimState, passer: PlayerAgentState): void {
  const ball = state.ball;
  if (ball.flightType !== 'through_ball' || depthOf(passer.isHome, ball.destX) < 0.62) return;
  let last: PlayerAgentState | undefined;
  for (const a of teamOf(state, !passer.isHome)) {
    if (a.slotIndex === 0 || a.sentOff || a.profile.position !== 'DF') continue;
    if (speedOf(a) > 2 || !isMotionOverlayHost(a.spriteAction)) continue;
    if (!last || depthOf(a.isHome, a.x) < depthOf(last.isHome, last.x)) last = a;
  }
  if (last && roll(state, last, 49) < 0.3) cueGesture(state, last, 'def_offside_arm_up', 0, 0.5);
}

/** The dead ball, and the end: tired men bent double, a sock, a shirt over the face, claps for the stands. */
function watchDeadTime(state: PitchSimState, mem: MotionV2Memory): void {
  const whistle = state.addedTime?.finalWhistle === true;
  if (whistle && !mem.whistleSeen) {
    mem.whistleSeen = true;
    if (state.half === 2) {
      const men = [...state.homeAgents, ...state.awayAgents].filter((a) => !a.sentOff);
      men.forEach((a) => {
        const l = lead(state, a.isHome);
        const u = roll(state, a, 50);
        if (u < (l > 0 ? 0.7 : l === 0 ? 0.35 : 0.2)) cueGesture(state, a, 'story_applause_overhead', 0.15 + u, 3);
        else if (l < 0 && u > 0.6) cueGesture(state, a, 'story_hands_on_knees', 0.1, 3);
      });
    }
    return;
  }
  if (!state.restart || whistle) return;
  const ball = state.ball;
  const minute = state.matchMinuteFloat;
  for (let k = 0; k < MEN; k += 1) {
    const a = manAt(state, k);
    if (!a || a.slotIndex === 0 || a.sentOff || a.motionVariant || a.slotIndex === state.restart.takerIdx) continue;
    if (gapM(a.x, a.y, ball.x, ball.y) < 12) continue;
    const u = roll(state, a, 51);
    if (minute > 60 && a.staminaPct < 58 && u < 0.05) cueGesture(state, a, 'story_hands_on_knees', 0, 0.6);
    else if (minute > 35 && u > 0.05 && u < 0.066) cueGesture(state, a, 'story_shirt_wipe_face', 0, 0.6);
    else if (u > 0.98) cueGesture(state, a, 'story_sock_pull_up', 0, 0.6);
  }
}

/** A man just on (at the break or in the middle of a half): he bounces on the spot, ready, the first time he stands. */
function greetSubs(state: PitchSimState, mem: MotionV2Memory): void {
  for (let k = 0; k < MEN; k += 1) {
    const a = manAt(state, k);
    const at = a?.profile.enteredAtMinute ?? 0;
    if (!a || at === mem.cameOn[k]) continue;
    mem.cameOn[k] = at;
    if (a.slotIndex !== 0 && at > 0 && state.matchMinuteFloat - at < 6) {
      cueGesture(state, a, 'story_sub_on_ready_hop', 0.2, SUB_HOP_WAIT_SEC, null, true);
    }
  }
}

// ============================================================================
// The watcher
// ============================================================================

const CUT_BASES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>(['dribble_cut', 'escape_outside_hook']);
const DUTY_BASES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'duel_clash',
  'slide_tackle',
  'block_lunge',
  'header_jump',
  'scramble_get_up',
  'foul_get_up',
]);

/** Low bodies whose last frames bring him up again, and how long each strip is (s): cut short, the rest plays on. */
const PLAYS_ON: Readonly<Partial<Record<PitchSpriteAction, number>>> = {
  slide_tackle: 0.52,
  recovery_hook_tackle: 0.48,
  standing_poke_tackle: 0.44,
  standing_block_tackle: 0.46,
  foul_late_challenge: 0.53,
  block_lunge: 0.46,
  pass_sliding_save: 0.5,
  shot_stretch_slide_finish: 0.6,
  gk_low_scoop_collect: 0.44,
  foul_get_up: 0.62,
  scramble_get_up: 0.5,
};
/** Bodies that end on the turf, and from where in the strip (share) he is down: he has to get up. */
const ENDS_DOWN: Readonly<Partial<Record<PitchSpriteAction, number>>> = {
  gk_dive: 0.5,
  gk_dive_catch: 0.5,
  gk_low_collapse_save: 0.5,
  shot_diving_header: 0.6,
  foul_trip_fall: 0.6,
  slip_sit_fall: 0.2,
  slip_sprawl_fall: 0.4,
  shot_bicycle_kick: 0.7,
  shot_scissors_volley: 0.7,
};
const ENDS_DOWN_SEC = 0.6;
const DRESSED_DOWN: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'shot_overhead_fall_back',
  'shot_diving_header_low',
  'shot_bundle_chest_in',
  'gk_top_corner_onehand',
  'gk_low_corner_full_stretch',
  'gk_double_save_scramble',
]);
/** Gestures made down on the turf: over, he gets up. */
const GESTURED_DOWN: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'gk_concede_turf_slap',
  'story_late_winner_slide',
  'story_woodwork_head_hold',
]);

/** Nobody goes from the turf to his feet in a blink: the rest of the slide plays on, or he is seen getting up. */
function dressRise(mem: MotionV2Memory, k: number, a: PlayerAgentState, entered: boolean): void {
  const v = a.motionVariant;
  if (v) {
    const over = DRESSED_DOWN.has(v) && isV13Motion(v) && (a.motionVariantTimer ?? 0) >= resolveV13StripSec(v) * MOTION_DRESS_TIMER_RATE;
    if (over) playStripOver(a, 'scramble_get_up', 0);
    return;
  }
  const worn = mem.worn[k];
  if (worn && GESTURED_DOWN.has(worn)) {
    playStripOver(a, 'scramble_get_up', 0);
    return;
  }
  if (!entered) return;
  const was = mem.pose[k];
  const at = mem.timer[k];
  const strip = PLAYS_ON[was];
  if (strip !== undefined) {
    if (at < strip * MOTION_DRESS_TIMER_RATE) playStripOver(a, was, at);
    return;
  }
  const down = ENDS_DOWN[was];
  if (down !== undefined && at >= down * ENDS_DOWN_SEC * MOTION_DRESS_TIMER_RATE) playStripOver(a, 'scramble_get_up', 0);
}

/** A man on the turf keeps the side he went down on until he is up: his run may have turned, he has not. */
function holdSideWhileDown(a: PlayerAgentState): void {
  const worn = a.motionVariant && isMotionDressShown(a) ? a.motionVariant : null;
  if (!ON_THE_TURF_BODIES.has(worn ?? a.spriteAction)) {
    if (a.downFaceRight !== undefined) a.downFaceRight = undefined;
  } else if (a.downFaceRight === undefined) {
    a.downFaceRight = (worn ? a.motionVariantFaceRight : undefined) ?? a.facingRight;
  }
}

/** Every step, once play has been stepped: the second library's bodies and gestures go on. */
export function stepMotionDressV2(state: PitchSimState): void {
  const mem = state.motionV2 ?? (state.motionV2 = createMemory(state));
  const ball = state.ball;
  const owner = ownerOf(state);
  const bodies = MOTION_DRESS_CONFIG.enabled;
  const gestures = MOTION_EMOTE_CONFIG.enabled;
  const seq = ball.touchSeq ?? 0;
  const launched =
    ball.ownerIdx === null &&
    ball.flightType !== 'carry' &&
    ball.flightType !== 'loose' &&
    (mem.ball.owner >= 0 || ball.flightElapsed < mem.ball.elapsed || ball.flightType !== mem.ball.flight);

  if (bodies) {
    stepSetPiece(state, mem);
    if (launched) {
      const kicker = manAt(state, (ball.lastTouchTeamIsHome ? 0 : 11) + ball.lastTouchIdx);
      if (kicker) {
        dressStrike(state, mem, kicker);
        if (gestures) appealOffside(state, kicker);
      }
    }
    const touched = seq !== mem.ball.seq && owner >= 0 && ball.ownedTime > 0.4 && ball.lastTouchIdx === owner % 11;
    for (let k = 0; k < MEN; k += 1) {
      const a = manAt(state, k);
      if (!a || a.sentOff) continue;
      const pose = a.spriteAction;
      const entered = pose !== mem.pose[k] || a.spriteAnimTimer < mem.timer[k] - 0.05;
      if (entered) {
        if (a.slotIndex === 0) dressKeeper(state, mem, a);
        else if (V13_TOUCH_BASES.has(pose)) dressTouch(state, mem, a);
        else if (DUTY_BASES.has(pose)) dressDefender(state, a);
        else if (CUT_BASES.has(pose)) dressCarrier(state, mem, a, 'cut', pose);
        else if (pose === 'shield_scan') dressCornerShield(state, mem, a);
        else if (pose === 'knock_on_sprint') dressCarrier(state, mem, a, 'line', pose);
        else if (pose === 'celebrate') dressCelebration(state, a);
        else {
          const lifted = pickV13LiftedSkill(pose, a.profile.attrs.dri, roll(state, a, 52));
          if (lifted) dressV13(state, a, lifted, pose);
          else if (owner === k && mem.pose[k] === 'dribble_slow_stalk' && isMotionOverlayHost(pose) && speedOf(a) > 2.6) {
            dressCarrier(state, mem, a, 'burst', null);
          }
        }
      }
      if (isMotionOverlayHost(pose)) dressRise(mem, k, a, entered);
      if (a.facingRight !== mem.right[k]) dressTurn(state, mem, a);
      if (touched && owner === k && !a.motionVariant && isMotionOverlayHost(pose) && pose !== 'shield_scan') {
        dressCarrier(state, mem, a, pose === 'dribble_slow_stalk' ? 'slow' : 'touch', null);
      }
    }
  }
  if (gestures) {
    greetSubs(state, mem);
    watchGoal(state, mem);
    watchIncidents(state, mem);
  }
  const beat = Math.floor(state.simTime * 2);
  if (beat !== mem.beat) {
    mem.beat = beat;
    if (bodies) dressMarker(state, mem);
    if (gestures) watchDeadTime(state, mem);
  }

  const quarter = Math.floor(state.simTime * 3);
  const turnRead = quarter !== mem.angleBeat;
  mem.angleBeat = quarter;
  for (let k = 0; k < MEN; k += 1) {
    const a = manAt(state, k);
    if (!a) continue;
    mem.pose[k] = a.spriteAction;
    mem.timer[k] = a.spriteAnimTimer;
    mem.worn[k] = a.motionVariant ?? null;
    mem.right[k] = a.facingRight;
    holdSideWhileDown(a);
    if (turnRead) mem.angle[k] = a.facingAngle;
    mem.speed[k] = speedOf(a);
  }
  const m = mem.ball;
  m.owner = owner;
  m.vx = ball.vx;
  m.vy = ball.vy;
  m.x = ball.x;
  m.y = ball.y;
  m.z = ball.z;
  m.ownedTime = ball.ownedTime;
  m.seq = seq;
  m.elapsed = ball.flightElapsed;
  m.flight = ball.flightType;
  mem.restart = state.restart;
}
