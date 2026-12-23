/**
 * v13.0 which steps a man is drawn taking. The engine names a gait by what he is doing (jogging, jockeying,
 * waiting); this looks at how he really moves - forward, backward or across the way he faces, off the mark,
 * round a bend, on tired legs - and draws the strip whose feet do that, on its own stride clock.
 *
 * Render-only: it reads where the step left him and writes only `gait*` fields the simulation never reads.
 */
import { resolveGaitTravel, VIEW_HEADING } from './pitchGaitStrips';
import {
  resolveFacingOctant,
  resolveLocomotionStrideLength,
  resolvePitchSpriteRowForOctant,
} from './pitchSimTypes';
import type { PitchSimState, PitchSpriteAction } from './pitchSimTypes';

export const GAIT_DRESS_CONFIG = { enabled: true };

const LENGTH_M = 105;
const WIDTH_M = 68;
const DEG = Math.PI / 180;

/** Below this he is standing (m/s): the engine's own pose is drawn. */
export const GAIT_MOVE_ON_MS = 0.5;
export const GAIT_MOVE_OFF_MS = 0.3;
/** A strip is worn at least this long before the next one (s). */
export const GAIT_HOLD_SEC = 0.3;
/** A man leaving a standstill is drawn from the middle of a planted step, at his full height (share of a stride). */
const GAIT_START_PHASE = 0.22;
/** Movement this far (deg) off his facing is a step across; past the second, a step back. */
export const GAIT_SIDE_FROM_DEG = 52;
export const GAIT_BACK_FROM_DEG = 128;
const GAIT_TURN_HYSTERESIS_DEG = 13;
/** Off the mark: pulling away this hard (m/s2), below this pace (m/s). */
export const GAIT_ACCEL_ON_MS2 = 4.2;
const GAIT_ACCEL_OFF_MS2 = 1.4;
const GAIT_ACCEL_TOP_MS = 7;
/** Round a bend: this much pull to the side (m/s2) at a run (m/s). */
export const GAIT_LEAN_ON_MS2 = 9;
const GAIT_LEAN_OFF_MS2 = 5;
const GAIT_LEAN_FROM_MS = 4.6;
/** Heavy legs: stamina under this (held to the second), and only while he is not sprinting. */
export const GAIT_TIRED_STAMINA = 38;
const GAIT_TIRED_HELD = 43;
/** The view follows his run closely: every degree off it is a boot across the grass. */
const GAIT_OCTANT_HYSTERESIS_DEG = 6;
const VELOCITY_TAU_SEC = 0.07;
const ACCEL_TAU_SEC = 0.12;

export type GaitWay = 'forward' | 'side' | 'back';

/** The drawn gait of one body (a player or the referee). */
export interface GaitDressState {
  /** the strip he is drawn in (null: the engine's own pose) */
  action: PitchSpriteAction | null;
  row: number;
  /** stride phase (cycles) and what this step added to it (negative: the strip runs backwards) */
  phase: number;
  phaseStep: number;
  /** his smoothed movement over the ground (m/s) */
  vx: number;
  vy: number;
  way: GaitWay;
  octant: number;
  /** seconds in this strip, and the pull along / across his run (m/s2) */
  held: number;
  along: number;
  across: number;
  tired: boolean;
  /** standing his man up (a jockey who has stopped): drawn in a set stance */
  set: boolean;
}

export function createGaitDress(): GaitDressState {
  return {
    action: null,
    row: 0,
    phase: 0,
    phaseStep: 0,
    vx: 0,
    vy: 0,
    way: 'forward',
    octant: 0,
    held: GAIT_HOLD_SEC,
    along: 0,
    across: 0,
    tired: false,
    set: false,
  };
}

/** The poses that stand for "on his feet, moving or waiting": only these are drawn as steps. */
const WALKING_HOSTS: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'idle',
  'gk_ready',
  'jog',
  'sprint',
  'walk_scan',
  'tempo_stride',
  'chase_sprint',
  'jostle_sprint',
  'decel_plant_cut',
  'backpedal_track',
  'jockey_defend',
  'gk_sidestep_shuffle',
  'gk_sprint_rush',
  'gk_backpedal_track',
  'call_for_ball',
  'shield_scan',
  'duel_clash',
]);
/** With the ball: his strip is the engine's (the touches are timed to it); only the way he is seen follows his run. */
const CARRY_HOSTS: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'dribble_run',
  'dribble_sprint',
  'knock_on_sprint',
  'dribble_slow_stalk',
  'stop_and_go_burst',
  'gk_hold_walk_cradle',
  'gk_hold_jog_scan',
]);
const RUN_HOSTS: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'sprint',
  'chase_sprint',
  'jostle_sprint',
]);

const angleDiff = (a: number, b: number): number => {
  let d = a - b;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
};

function resolveWay(off: number, was: GaitWay): GaitWay {
  const h = GAIT_TURN_HYSTERESIS_DEG;
  const side = GAIT_SIDE_FROM_DEG + (was === 'forward' ? h : -h);
  const back = GAIT_BACK_FROM_DEG + (was === 'back' ? -h : h);
  return off < side ? 'forward' : off > back ? 'back' : 'side';
}

export interface GaitPick {
  readonly host: PitchSpriteAction;
  readonly way: GaitWay;
  readonly speed: number;
  /** pull along / across his run (m/s2); across + = to his right */
  readonly along: number;
  readonly across: number;
  readonly tired: boolean;
  readonly keeper: boolean;
  readonly was: PitchSpriteAction | null;
}

/** The strip for a man moving like this (pure). */
export function pickGaitStrip(c: GaitPick): PitchSpriteAction {
  const { host, way, speed, was } = c;
  const jockeying = host === 'jockey_defend' || host === 'duel_clash';
  if (way === 'back') {
    if (c.keeper) return 'gk_backpedal_track';
    if (jockeying) return 'gait_jockey_retreat';
    return speed < (was === 'gait_walk_back' ? 2 : 1.7) ? 'gait_walk_back' : 'backpedal_track';
  }
  if (way === 'side') {
    if (c.keeper) return 'gk_sidestep_shuffle';
    if (jockeying) return 'jockey_defend';
    return speed < (was === 'gait_side_walk' ? 1.9 : 1.6) ? 'gait_side_walk' : 'gait_side_shuffle';
  }
  if (host === 'duel_clash') return speed > 4.2 ? 'jostle_sprint' : 'gait_shield_run';
  if (host === 'shield_scan') return 'gait_shield_run';
  if (host === 'jockey_defend') return speed > 5 ? 'chase_sprint' : 'gait_jockey_press';
  if (host === 'call_for_ball' && speed > 1.4) return 'gait_call_run';
  if (c.keeper) {
    return host === 'gk_sprint_rush' || speed > 3.4 ? 'gk_sprint_rush' : speed > 1.6 ? 'gait_jockey_press' : 'walk_scan';
  }
  if (host === 'decel_plant_cut') return 'decel_plant_cut';
  // round a bend
  const leaning = was === 'gait_curve_lean_in' || was === 'gait_curve_lean_out';
  if (speed > GAIT_LEAN_FROM_MS - (leaning ? 0.6 : 0)) {
    const pull = Math.abs(c.across);
    if (pull > (leaning ? GAIT_LEAN_OFF_MS2 : GAIT_LEAN_ON_MS2)) {
      return c.across > 0 ? 'gait_curve_lean_in' : 'gait_curve_lean_out';
    }
  }
  // off the mark
  const driving = was === 'gait_accel_drive';
  if (
    speed > 1.2 &&
    speed < GAIT_ACCEL_TOP_MS + (driving ? 0.6 : 0) &&
    c.along > (driving ? GAIT_ACCEL_OFF_MS2 : GAIT_ACCEL_ON_MS2)
  ) {
    return 'gait_accel_drive';
  }
  if (RUN_HOSTS.has(host) && speed > 4.4) return host;
  const slower = was === 'walk_scan' || was === 'gait_tired_walk';
  if (speed < (slower ? 2.5 : 2.1)) return c.tired ? 'gait_tired_walk' : 'walk_scan';
  const jogging = was === 'jog' || was === 'gait_tired_jog';
  if (speed < (jogging ? 4.9 : 4.4)) return c.tired ? 'gait_tired_jog' : 'jog';
  const striding = was === 'tempo_stride';
  if (speed < (striding ? 7.4 : 6.8)) return 'tempo_stride';
  return 'sprint';
}

export interface GaitBody {
  readonly x: number;
  readonly y: number;
  readonly prevX: number;
  readonly prevY: number;
  readonly facingAngle: number;
  readonly facingRight: boolean;
  readonly spriteAction: PitchSpriteAction;
  readonly animPhase: number;
  readonly staminaPct?: number;
}

/** One step of a body's drawn gait: `dt` is wall time at normal playback. */
export function stepGaitDress(g: GaitDressState, body: GaitBody, dt: number, keeper: boolean): void {
  const dxm = (body.x - body.prevX) * LENGTH_M;
  const dym = (body.y - body.prevY) * WIDTH_M;
  const kv = Math.min(1, dt / VELOCITY_TAU_SEC);
  const pvx = g.vx;
  const pvy = g.vy;
  g.vx += (dxm / dt - g.vx) * kv;
  g.vy += (dym / dt - g.vy) * kv;
  const speed = Math.hypot(g.vx, g.vy);
  if (speed > 0.2) {
    const ax = (g.vx - pvx) / dt;
    const ay = (g.vy - pvy) / dt;
    const ka = Math.min(1, dt / ACCEL_TAU_SEC);
    g.along += ((ax * g.vx + ay * g.vy) / speed - g.along) * ka;
    // + = pulled to the right of his run (y runs down the pitch, toward the lens)
    g.across += ((ay * g.vx - ax * g.vy) / speed - g.across) * ka;
  } else {
    g.along = 0;
    g.across = 0;
  }
  const stamina = body.staminaPct ?? 100;
  g.tired = stamina < (g.tired ? GAIT_TIRED_HELD : GAIT_TIRED_STAMINA);
  g.held += dt;
  g.phaseStep = 0;
  g.set = false;

  const host = body.spriteAction;
  const carry = CARRY_HOSTS.has(host);
  if (!carry && !WALKING_HOSTS.has(host)) {
    g.action = null;
    g.held = GAIT_HOLD_SEC;
    return;
  }
  if (speed < (g.action ? GAIT_MOVE_OFF_MS : GAIT_MOVE_ON_MS)) {
    g.set = host === 'jockey_defend' && !keeper;
    g.action = null;
    g.held = GAIT_HOLD_SEC;
    return;
  }

  const move = Math.atan2(g.vy, g.vx) / DEG;
  const face = Math.atan2(Math.sin(body.facingAngle) * WIDTH_M, Math.cos(body.facingAngle) * LENGTH_M) / DEG;
  const off = angleDiff(move, face);
  const free = g.action === null || g.held >= GAIT_HOLD_SEC;
  const hostChanged = carry !== (g.action !== null && CARRY_HOSTS.has(g.action));
  let next: PitchSpriteAction = g.action ?? host;
  if (carry) {
    next = host;
    g.way = 'forward';
  } else if (free || hostChanged) {
    g.way = resolveWay(Math.abs(off), g.way);
    // the pull across his run, seen from the way he is drawn: into the picture is the lens side
    const mirrored = Math.cos(move * DEG) < 0;
    next = pickGaitStrip({
      host,
      way: g.way,
      speed,
      along: g.along,
      across: mirrored ? -g.across : g.across,
      tired: g.tired,
      keeper,
      was: g.action,
    });
  }
  if (next !== g.action) {
    g.held = 0;
    // from a standstill he goes off on a planted boot, standing at his full height
    if (g.action === null && !carry) g.phase = Math.floor(g.phase) + GAIT_START_PHASE;
    g.action = next;
  }

  // seen the way his feet go: along his run, or with it square to him / behind him
  const travel = resolveGaitTravel(next);
  const faceDeg = travel === 'forward' ? move : travel === 'back' ? move + 180 : off > 0 ? move - 90 : move + 90;
  g.octant = resolveFacingOctant(
    Math.atan2(Math.sin(faceDeg * DEG) / WIDTH_M, Math.cos(faceDeg * DEG) / LENGTH_M),
    g.octant,
    GAIT_OCTANT_HYSTERESIS_DEG,
  );
  const oct = g.octant;
  const right = oct === 0 || oct === 1 || oct === 7 ? true : oct === 3 || oct === 4 || oct === 5 ? false : body.facingRight;
  g.row = resolvePitchSpriteRowForOctant(oct, right);

  const strideM = resolveLocomotionStrideLength(next) * LENGTH_M;
  if (strideM <= 0) return;
  const was = g.phase;
  if (carry) {
    // the ball's touches run on the engine's own stride clock
    g.phaseStep = 0;
    const engineStep = body.animPhase - was;
    g.phase = body.animPhase;
    if (Math.abs(engineStep) < 0.5) g.phaseStep = engineStep;
    return;
  }
  const step = Math.hypot(dxm, dym) / strideM;
  g.phaseStep = step * resolveGaitPlayDirection(next, g.row, g.vx, g.vy);
  g.phase += g.phaseStep;
}

/** +1, or -1 when a sideways strip has to run backwards for the way he goes. */
export function resolveGaitPlayDirection(action: PitchSpriteAction, row: number, vx: number, vy: number): 1 | -1 {
  if (resolveGaitTravel(action) !== 'side') return 1;
  const t = (VIEW_HEADING[row >> 1] + 90) * DEG;
  const mirror = (row & 1) === 1 ? -1 : 1;
  return Math.cos(t) * mirror * vx + Math.sin(t) * vy >= 0 ? 1 : -1;
}

/** Every body's drawn gait, once a step, after the positions are settled. */
export function stepGaitDresses(state: PitchSimState, dt: number): void {
  if (!(dt > 0)) return;
  for (const team of [state.homeAgents, state.awayAgents]) {
    for (const a of team) {
      const g = (a.gaitDress ??= createGaitDress());
      stepGaitDress(g, a, dt, a.slotIndex === 0);
    }
  }
  const ref = state.referee;
  if (ref) stepGaitDress((ref.gaitDress ??= createGaitDress()), ref, dt, false);
}

export function isGaitDressShown(g: GaitDressState | undefined): g is GaitDressState & { action: PitchSpriteAction } {
  return GAIT_DRESS_CONFIG.enabled && g !== undefined && g.action !== null;
}

/** Standing still in a jockey: the set stance is drawn in place of a stopped step. */
export function isGaitSetShown(g: GaitDressState | undefined): boolean {
  return GAIT_DRESS_CONFIG.enabled && g !== undefined && g.action === null && g.set;
}
