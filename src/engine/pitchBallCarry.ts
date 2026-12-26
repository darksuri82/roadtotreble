/**
 * v15.1 the ball at a man's feet, as it is drawn. The match moves it on real metres, and the figures are drawn twice as
 * large as real men, so a touch that is half a metre in front of him stood well clear of his boots: the ball ran beside
 * the player instead of with him. Here it is drawn on the steps he is drawn taking: out in front of the leading boot on
 * a run, on the boot that plays it in a trick or a trap, where the strike will meet it in a wind-up. A knock well past
 * him still runs away from him. Drawing only: the match, its touches and its results read the ball's own place.
 *
 * Everything is in sprite px (the 64-px logical cell), on the turf seen by the camera (y down the screen).
 */
import { GROUND_DEPTH_RATIO, resolveGaitTravel, VIEW_HEADING } from './pitchGaitStrips';
import { isDistanceSyncedLocomotion, PITCH_SPRITE_FRAMES, poseForFrameView } from './pitchPixelSprites';
import { computePoseAnchors, resolveSdPoseLift, SD_SPRITE_CENTER_X, SD_TIER_METRICS } from './pitchSdSpriteRig';
import type { PitchSpriteAction } from './pitchSimTypes';

/** How far in front of the toe the ball's middle lies when he touches it (the ball is drawn 16 px across). */
const TOUCH_GAP_PX = 6;
/** On a run: how much of a boot's way back the ball stays out in front of him (0: glued to the boot). */
const ROLL_SHARE = 0.42;
/** How much the ball goes by the way the figure is drawn looking, over the way he runs. */
const DRAWN_WAY_SHARE = 0.65;
/** How far up the screen from his ground point it may lie, by the way he is drawn (side, to the lens, away, front, back). */
const HIGHEST_BY_VIEW: readonly number[] = [-1, 1, -5, 2, -10];
/** A ball further along his run than this was knocked past him: it runs away from him, this much of the rest of the way. */
const KNOCKED_PAST_PX = 32;
const KNOCKED_PAST_SHARE = 0.6;
/** Off a run: how close to the boot nearest to it the ball is drawn (nearer and it would hide the boot). */
const FOOT_GAP_PX = 7;
const FOOT_CLEAR_PX = 5;
/** ... and beyond this it is not at his feet at all. */
const FOOT_REACH_PX = 26;
const STRIKE_GAP_PX = 5;
/** A ball at a strike's wind-up is moved to the boot's contact point by no more than this. */
const STRIKE_PULL_MAX_PX = 16;
/** Off the turf by this much (sim height) it is no longer drawn at the boot. */
const LIFT_FREE_Z = 0.05;
const LIFT_GONE_Z = 0.12;
const LETTING_GO_SEC = 0.05;
const TAKING_UP_SEC = 0.075;
const EASE_ON_FOOT_SEC = 0.045;
/** A jump further than this is a new scene (a restart, a goal), not a touch. */
const NEW_SCENE_PX = 60;

export interface BootPoints {
  /** right toe, right heel, left toe, left heel: x along the screen, y down it (0: his ground point) */
  readonly x: readonly number[];
  readonly y: readonly number[];
  /** how high each boot is off the turf */
  readonly up: readonly [number, number];
}

const BOOTS = new Map<number, BootPoints>();
const CONTACT = new Map<string, { frame: number; right: boolean } | null>();

/** Where the boots of a drawn frame are on the turf (facing right). */
export function resolveBootPoints(frameIndex: number, view: number): BootPoints {
  const key = frameIndex * 8 + view;
  const hit = BOOTS.get(key);
  if (hit) return hit;
  const pose = poseForFrameView(frameIndex, view);
  const seen = computePoseAnchors(pose, SD_TIER_METRICS.M);
  const flat = computePoseAnchors({ ...pose, elev: 0, legElev: 0 }, SD_TIER_METRICS.M);
  const tilt = pose.legElev ?? pose.elev ?? 0;
  const low = Math.max(flat.heelR.y, flat.toeR.y, flat.heelL.y, flat.toeL.y);
  const lift = Math.max(Math.round(pose.air ?? 0), resolveSdPoseLift(pose), 0);
  const pts = [seen.toeR, seen.heelR, seen.toeL, seen.heelL];
  const made: BootPoints = {
    x: pts.map((p) => p.x - SD_SPRITE_CENTER_X),
    y: pts.map((p) => p.z * tilt),
    up: [low - Math.max(flat.toeR.y, flat.heelR.y) + lift, low - Math.max(flat.toeL.y, flat.heelL.y) + lift],
  };
  BOOTS.set(key, made);
  return made;
}

/** The frame a strip strikes the ball on, and with which boot (null: it does not strike it). */
export function resolveStrikeContact(frameIndex: number): { frame: number; right: boolean } | null {
  const { action, localFrame } = PITCH_SPRITE_FRAMES[frameIndex];
  const hit = CONTACT.get(action);
  if (hit !== undefined) return hit;
  let found: { frame: number; right: boolean } | null = null;
  const start = frameIndex - localFrame;
  for (let f = start; f < PITCH_SPRITE_FRAMES.length && PITCH_SPRITE_FRAMES[f].action === action; f += 1) {
    const smear = poseForFrameView(f, 0).smear;
    if (!smear) continue;
    found = { frame: f, right: smear.leg === 'R' };
    break;
  }
  CONTACT.set(action, found);
  return found;
}

export interface BallCarryBody {
  /** who he is (any number that is his alone) */
  readonly id: number;
  /** the frame and the row he is drawn with */
  readonly frameIndex: number;
  readonly row: number;
  /** what the figure is moved off its ground point by */
  readonly lockX: number;
  readonly lockY: number;
  /** the ball's own place from his ground point */
  readonly ballX: number;
  readonly ballY: number;
  readonly ballZ: number;
  /** his run on the screen (any length; short: he stands) */
  readonly runX: number;
  readonly runY: number;
  readonly running: boolean;
}

export interface BallCarryState {
  /** how far from its own place the ball is drawn */
  x: number;
  y: number;
  /** what is left of the last change of hands (or feet) */
  restX: number;
  restY: number;
  restSec: number;
  key: number;
}

/** Nobody has it and it is drawn where it is (fast-forward, a new half). */
export function clearBallCarry(state: BallCarryState): void {
  state.x = 0;
  state.y = 0;
  state.restX = 0;
  state.restY = 0;
  state.key = -1;
}

export const createBallCarry = (): BallCarryState => ({ x: 0, y: 0, restX: 0, restY: 0, restSec: LETTING_GO_SEC, key: -1 });

const DEG = Math.PI / 180;
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

interface CarrySpot {
  x: number;
  y: number;
  /** changes when he plays it another way (the picture eases over instead of jumping) */
  mode: number;
}

const spot: CarrySpot = { x: 0, y: 0, mode: 0 };

function runSpot(c: BallCarryBody, boots: BootPoints, mirror: number): void {
  // in front of the figure as it is drawn (one of eight ways round), leaning to the way he really goes
  const len = Math.hypot(c.runX, c.runY);
  const look = VIEW_HEADING[c.row >> 1] * DEG;
  const vx = Math.cos(look) * mirror;
  const vy = Math.sin(look) * GROUND_DEPTH_RATIO;
  const vl = Math.hypot(vx, vy);
  const dx = (vx / vl) * DRAWN_WAY_SHARE + (c.runX / len) * (1 - DRAWN_WAY_SHARE);
  const deep = (vy / vl) * DRAWN_WAY_SHARE + (c.runY / len) * (1 - DRAWN_WAY_SHARE);
  // up the pitch it lies behind him, half hidden: kept lower, beside his boots and not at his waist
  const dy = deep < 0 ? deep * 0.55 : deep;
  const dl = Math.max(1e-6, Math.hypot(dx, dy));
  const ux = dx / dl;
  const uy = dy / dl;
  const along = c.ballX * ux + c.ballY * uy;
  const across = -c.ballX * uy + c.ballY * ux;
  let lead = -99;
  for (let i = 0; i < 4; i += 1) lead = Math.max(lead, (boots.x[i] * mirror + c.lockX) * ux + (boots.y[i] + c.lockY) * uy);
  const far = resolveLeadReach(c.frameIndex, c.row >> 1);
  const ahead = lead + (Math.max(far, lead) - lead) * ROLL_SHARE + TOUCH_GAP_PX + Math.max(0, along - KNOCKED_PAST_PX) * KNOCKED_PAST_SHARE;
  // turning on it: while it is still behind him it is drawn where it is
  const front = smooth(-5, 6, along);
  const a = along + (ahead - along) * front;
  const side = across * (1 - 0.55 * front);
  const s = front > 0.5 ? clamp(side, -5, 5) : side;
  spot.x = a * ux - s * uy;
  const y = a * uy + s * ux;
  // seen from the side it lies by his boots, not up behind his legs
  spot.y = y + (Math.max(y, HIGHEST_BY_VIEW[c.row >> 1] + c.lockY) - y) * front;
  spot.mode = 1;
}

/** A strip of steps going the way he looks (a trap, a trick or a turn on the move plays it off a boot instead). */
const isForwardRun = (action: PitchSpriteAction): boolean =>
  (action === 'dribble_run' || isDistanceSyncedLocomotion(action)) && resolveGaitTravel(action) === 'forward';

const LEAD = new Map<string, number>();
/** The furthest a strip puts a boot in front of him (in its own view: along the way it is drawn going). */
function resolveLeadReach(frameIndex: number, view: number): number {
  const { action, localFrame } = PITCH_SPRITE_FRAMES[frameIndex];
  const key = `${action}:${view}`;
  const hit = LEAD.get(key);
  if (hit !== undefined) return hit;
  let far = 0;
  for (let f = frameIndex - localFrame; f < PITCH_SPRITE_FRAMES.length && PITCH_SPRITE_FRAMES[f].action === action; f += 1) {
    const b = resolveBootPoints(f, view);
    for (const i of [0, 2]) far = Math.max(far, Math.hypot(b.x[i], b.y[i]));
  }
  LEAD.set(key, far);
  return far;
}

function footSpot(c: BallCarryBody, boots: BootPoints, mirror: number): void {
  let best = Number.POSITIVE_INFINITY;
  let fx = 0;
  let fy = 0;
  let foot = 0;
  const grounded = Math.min(boots.up[0], boots.up[1]);
  for (let i = 0; i < 4; i += 1) {
    const side = i >> 1;
    const x = boots.x[i] * mirror + c.lockX;
    const y = boots.y[i] + c.lockY;
    // a boot held high does not have the ball
    const d = Math.hypot(c.ballX - x, c.ballY - y) + Math.max(0, boots.up[side] - grounded - 6) * 1.5;
    if (d >= best) continue;
    best = d;
    fx = x;
    fy = y;
    foot = side;
  }
  const gx = c.ballX - fx;
  const gy = c.ballY - fy;
  const gap = Math.hypot(gx, gy);
  const keep = gap <= FOOT_GAP_PX ? gap : FOOT_GAP_PX + Math.max(0, gap - FOOT_REACH_PX);
  const k = gap > 1e-6 ? keep / gap : 1;
  const clear = Math.max(0, FOOT_CLEAR_PX - gap);
  const look = VIEW_HEADING[c.row >> 1] * DEG;
  spot.x = fx + gx * k + Math.cos(look) * mirror * clear;
  spot.y = fy + gy * k + Math.sin(look) * GROUND_DEPTH_RATIO * clear;
  spot.mode = 2 + foot;
}

function strikeSpot(c: BallCarryBody, contact: { frame: number; right: boolean }, mirror: number): void {
  const at = resolveBootPoints(contact.frame, c.row >> 1);
  const i = contact.right ? 0 : 2;
  // off the toe, the way the leg goes through it
  const reach = Math.max(1, Math.hypot(at.x[i], at.y[i]));
  const x = at.x[i] * mirror * (1 + STRIKE_GAP_PX / reach) + c.lockX;
  const y = at.y[i] * (1 + STRIKE_GAP_PX / reach) + c.lockY;
  const dx = x - c.ballX;
  const dy = y - c.ballY;
  const d = Math.hypot(dx, dy);
  const k = d > STRIKE_PULL_MAX_PX ? STRIKE_PULL_MAX_PX / d : 1;
  spot.x = c.ballX + dx * k;
  spot.y = c.ballY + dy * k;
  spot.mode = 4;
}

/**
 * One picture: how far from its own place the ball is drawn. `body` is the man who has it (null: nobody, or it is in
 * the air or in his hands), `dt` the seconds of play since the last picture. `struck` is the man who has just struck it:
 * it sets off from his boot, wherever the match had it.
 */
export function stepBallCarry(state: BallCarryState, body: BallCarryBody | null, dt: number, struck: BallCarryBody | null = null): BallCarryState {
  let toX = 0;
  let toY = 0;
  let key = -1;
  if (body) {
    const free = smooth(LIFT_FREE_Z, LIFT_GONE_Z, body.ballZ);
    if (free < 1) {
      const boots = resolveBootPoints(body.frameIndex, body.row >> 1);
      const mirror = (body.row & 1) === 1 ? -1 : 1;
      const contact = resolveStrikeContact(body.frameIndex);
      if (contact) {
        if (body.frameIndex <= contact.frame) strikeSpot(body, contact, mirror);
        else footSpot(body, boots, mirror);
      } else if (body.running && Math.hypot(body.runX, body.runY) > 1e-6 && isForwardRun(PITCH_SPRITE_FRAMES[body.frameIndex].action)) {
        runSpot(body, boots, mirror);
      } else {
        footSpot(body, boots, mirror);
      }
      toX = (spot.x - body.ballX) * (1 - free);
      toY = (spot.y - body.ballY) * (1 - free);
      key = body.id * 8 + spot.mode;
    }
  }
  if (key < 0 && state.key >= 0 && struck && struck.id === state.key >> 3) {
    const contact = resolveStrikeContact(struck.frameIndex);
    if (contact && struck.frameIndex <= contact.frame + 1 && struck.ballZ < LIFT_GONE_Z) {
      strikeSpot(struck, contact, (struck.row & 1) === 1 ? -1 : 1);
      state.x = spot.x - struck.ballX;
      state.y = spot.y - struck.ballY;
    }
  }
  if (key !== state.key) {
    state.restX = state.x - toX;
    state.restY = state.y - toY;
    state.restSec = key < 0 ? LETTING_GO_SEC : state.key >= 0 && state.key >> 3 === key >> 3 ? EASE_ON_FOOT_SEC : TAKING_UP_SEC;
    if (Math.hypot(state.restX, state.restY) > NEW_SCENE_PX) {
      state.restX = 0;
      state.restY = 0;
    }
    state.key = key;
  }
  const left = Math.exp(-Math.max(0, dt) / state.restSec);
  state.restX *= left;
  state.restY *= left;
  state.x = toX + state.restX;
  state.y = toY + state.restY;
  return state;
}
