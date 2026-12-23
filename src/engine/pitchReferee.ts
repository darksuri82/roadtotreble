/**
 * v12.50 the referee: a cosmetic figure on the pitch (never touches the ball, never blocks a lane).
 * He runs a diagonal system 10-18 m off the ball, sprints to a foul, blows (arm up), points the
 * fouled side's way and holds the card up while it is shown. Deterministic: no randomness drawn.
 */
import { PITCH_LENGTH_M, PITCH_WIDTH_M } from './pitchBallRoll';
import type { PitchRefereeState, PitchSimState, PitchSpriteAction } from './pitchSimTypes';
import {
  advanceLocomotionAnimPhase,
  computeAgentAnimTimerRate,
  resolveFacingOctant,
  resolvePitchSpriteRowForOctant,
} from './pitchSimTypes';

/** Open play: how far off the ball he keeps (normalized, along / across). */
export const REFEREE_OFFSET_ALONG = 0.11;
export const REFEREE_OFFSET_ACROSS = 0.17;
/** Real legs (m/s, m/s^2): a referee runs 7-8 m/s at most. */
export const REFEREE_RUN_MS = 6.2;
export const REFEREE_SPRINT_MS = 7.6;
export const REFEREE_ACCEL_MS2 = 5.5;
/** He stops this far from the foul spot to show the card / point (m). */
export const REFEREE_FOUL_STAND_M = 4.5;
/** The whistle + point gesture after a foul, and the card held up (s). */
export const REFEREE_SIGNAL_SEC = 0.95;

/** v13.0 no player this near him as a kick-off is staged (m). */
const KICKOFF_REFEREE_ROOM_M = 3.5;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

export function createRefereeState(): PitchRefereeState {
  return {
    x: 0.5,
    y: 0.34,
    prevX: 0.5,
    prevY: 0.34,
    vx: 0,
    vy: 0,
    facingRight: true,
    facingAngle: 0,
    facingOctant: 0,
    spriteRow: 0,
    spriteAction: 'idle',
    spriteAnimTimer: 0,
    animPhase: 0,
    signalTimer: 0,
    signalKey: '',
  };
}

/** Where he wants to be: the foul spot (a few metres off) while it is up, else the diagonal off the ball. */
export function resolveRefereeTarget(state: PitchSimState): { x: number; y: number; urgent: boolean } {
  const ref = state.referee;
  const b = state.ball;
  const foul = state.foulSpotHighlight;
  const card = state.cardFlash;
  if (foul && foul.ttl > 0) {
    return standOff(ref ? ref.x : 0.5, ref ? ref.y : 0.5, foul.x, foul.y, true);
  }
  if (card && card.ttl > 0) {
    const agents = card.isHome ? state.homeAgents : state.awayAgents;
    const booked = agents[card.idx];
    if (booked) return standOff(ref ? ref.x : 0.5, ref ? ref.y : 0.5, booked.x, booked.y, true);
  }
  const r = state.restart;
  const px = r ? r.spotX : b.x;
  const py = r ? r.spotY : b.y;
  // the diagonal: behind play toward the centre spot, across toward the middle of the pitch
  const along = px < 0.5 ? REFEREE_OFFSET_ALONG : -REFEREE_OFFSET_ALONG;
  const across = py < 0.5 ? REFEREE_OFFSET_ACROSS : -REFEREE_OFFSET_ACROSS;
  return {
    x: clamp(px + along * 0.7, 0.14, 0.86),
    y: clamp(py + across, 0.1, 0.9),
    urgent: false,
  };
}

function standOff(fromX: number, fromY: number, spotX: number, spotY: number, urgent: boolean) {
  const dxm = (fromX - spotX) * PITCH_LENGTH_M;
  const dym = (fromY - spotY) * PITCH_WIDTH_M;
  const d = Math.hypot(dxm, dym);
  if (d < 1e-3) return { x: spotX, y: clamp(spotY + REFEREE_FOUL_STAND_M / PITCH_WIDTH_M, 0.03, 0.97), urgent };
  return {
    x: clamp(spotX + (dxm / d) * (REFEREE_FOUL_STAND_M / PITCH_LENGTH_M), 0.02, 0.98),
    y: clamp(spotY + (dym / d) * (REFEREE_FOUL_STAND_M / PITCH_WIDTH_M), 0.03, 0.97),
    urgent,
  };
}

/** v13.0 a kick-off is staged: he waits where he will run from, by the circle, on the first side with room for him. */
export function placeRefereeForKickoff(state: PitchSimState): void {
  const ref = state.referee;
  if (!ref) return;
  const spot = resolveRefereeTarget(state);
  const men = [...state.homeAgents, ...state.awayAgents];
  const roomAt = (x: number, y: number) =>
    Math.min(...men.map((a) => Math.hypot((a.x - x) * PITCH_LENGTH_M, (a.y - y) * PITCH_WIDTH_M)));
  const sides = [
    [spot.x, spot.y],
    [1 - spot.x, spot.y],
    [spot.x, 1 - spot.y],
    [1 - spot.x, 1 - spot.y],
  ] as const;
  const [x, y] = sides.find(([sx, sy]) => roomAt(sx, sy) > KICKOFF_REFEREE_ROOM_M) ?? sides[0];
  Object.assign(ref, { x, y, prevX: x, prevY: y, vx: 0, vy: 0, spriteAction: 'idle', spriteAnimTimer: 0, signalTimer: 0 });
}

/** One fixed step of the referee (moved after the players, before rendering). */
export function stepReferee(state: PitchSimState, dt: number): void {
  const ref = state.referee;
  if (!ref) return;
  ref.prevX = ref.x;
  ref.prevY = ref.y;

  // A new foul / card: blow, point, show it (one gesture per event)
  const foul = state.foulSpotHighlight;
  const card = state.cardFlash;
  const key =
    card && card.ttl > 0
      ? `c${card.isHome ? 'h' : 'a'}${card.idx}`
      : foul && foul.ttl > 0
        ? `f${foul.victimIsHome ? 'h' : 'a'}${foul.victimIdx}`
        : '';
  if (key && key !== ref.signalKey) {
    ref.signalKey = key;
    ref.signalTimer = REFEREE_SIGNAL_SEC;
    ref.spriteAnimTimer = 0;
  } else if (!key) {
    ref.signalKey = '';
  }

  const tgt = resolveRefereeTarget(state);
  const vxm = ref.vx * PITCH_LENGTH_M;
  const vym = ref.vy * PITCH_WIDTH_M;
  const toX = (tgt.x - ref.x) * PITCH_LENGTH_M;
  const toY = (tgt.y - ref.y) * PITCH_WIDTH_M;
  const dist = Math.hypot(toX, toY);
  const top = tgt.urgent ? REFEREE_SPRINT_MS : dist > 12 ? REFEREE_RUN_MS : Math.min(REFEREE_RUN_MS, 1.2 + dist * 0.35);
  // checked in time: never faster than he can stop from on this distance
  const want = dist > 0.4 ? Math.min(top, Math.sqrt(2 * REFEREE_ACCEL_MS2 * 0.6 * Math.max(0, dist - 0.4)) + 0.3) : 0;
  const desX = dist > 1e-6 ? (toX / dist) * want : 0;
  const desY = dist > 1e-6 ? (toY / dist) * want : 0;
  let ax = (desX - vxm) * 5;
  let ay = (desY - vym) * 5;
  const am = Math.hypot(ax, ay);
  if (am > REFEREE_ACCEL_MS2) {
    ax = (ax / am) * REFEREE_ACCEL_MS2;
    ay = (ay / am) * REFEREE_ACCEL_MS2;
  }
  const nvx = vxm + ax * dt;
  const nvy = vym + ay * dt;
  ref.vx = nvx / PITCH_LENGTH_M;
  ref.vy = nvy / PITCH_WIDTH_M;
  ref.x = clamp(ref.x + ref.vx * dt, 0.01, 0.99);
  ref.y = clamp(ref.y + ref.vy * dt, 0.02, 0.98);
  const speedM = Math.hypot(nvx, nvy);

  // Facing: where he runs, or the foul / the fouled side's way while he signals
  if (ref.signalTimer > 0) {
    ref.signalTimer = Math.max(0, ref.signalTimer - dt);
    const attackRight = foul ? foul.victimIsHome : card ? !card.isHome : ref.facingRight;
    ref.facingAngle = attackRight ? 0 : Math.PI;
    ref.facingRight = attackRight;
  } else if (speedM > 0.5) {
    ref.facingAngle = Math.atan2(ref.vy, ref.vx);
    if (Math.abs(nvx) > 0.4) ref.facingRight = nvx > 0;
  } else {
    // standing: he watches the ball
    const bx = state.ball.x - ref.x;
    ref.facingAngle = Math.atan2(state.ball.y - ref.y, bx);
    if (Math.abs(bx) > 0.01) ref.facingRight = bx > 0;
  }
  ref.facingOctant = resolveFacingOctant(ref.facingAngle, ref.facingOctant);
  ref.spriteRow = resolvePitchSpriteRowForOctant(ref.facingOctant, ref.facingRight);

  const action: PitchSpriteAction =
    ref.signalTimer > 0
      ? 'call_for_ball'
      : speedM < 0.45
        ? 'idle'
        : speedM < 2.2
          ? 'walk_scan'
          : speedM < 5.2
            ? 'jog'
            : 'sprint';
  if (action !== ref.spriteAction) {
    ref.spriteAction = action;
    if (action === 'call_for_ball' || action === 'idle') ref.spriteAnimTimer = 0;
  }
  const stepX = ref.x - ref.prevX;
  // stride travel is measured on screen like the players' (turf 1500 x 700 px)
  const stepY = ((ref.y - ref.prevY) * 700) / 1500;
  ref.animPhase = advanceLocomotionAnimPhase(ref.animPhase, ref.spriteAction, Math.hypot(stepX, stepY), dt);
  ref.spriteAnimTimer += dt * computeAgentAnimTimerRate(ref.spriteAction, speedM / PITCH_LENGTH_M);
}
