import type { BallFlightType, SimVec2 } from './pitchSimTypes';

/**
 * v12.42 world 1280x624 -> 1600x780 (+25% each way, same 2.05:1 frame / 2.14:1 turf). The camera
 * zooms in by the same factor (resolveTargetCamScale), so a 64x64 player keeps its on-screen size
 * while the grass around him grows to 1.56x the area.
 */
/**
 * v15.1 the turf 1500x700 -> 1740x812 (+16% each way), drawing only: the match is played on the same 105 x 68 m. The
 * v15.0 figures are larger than the ones before, so men stood in front of one another more often; now there is grass
 * between them again. The camera zooms in by the same factor, so a man, the ball and the lines keep their size.
 */
export const PITCH_WORLD_W = 1856;
export const PITCH_WORLD_H = 904;
export const PITCH_WORLD_PAD_X = 58;
export const PITCH_WORLD_PAD_Y = 46;
export const PITCH_WORLD_TURF_W = PITCH_WORLD_W - PITCH_WORLD_PAD_X * 2; // 1740
export const PITCH_WORLD_TURF_H = PITCH_WORLD_H - PITCH_WORLD_PAD_Y * 2; // 812
/** v15.1 what the camera zooms in by to keep a man's size on the larger world (1856 / 1600 by width, 904 / 780 by height). */
export const CAMERA_WORLD_GROWTH = 1.16;
/** v12.42: world px of the new turf per world px of the v12.41 1200px turf (1.25). */
export const PITCH_WORLD_LEGACY_SCALE = PITCH_WORLD_TURF_W / 1200;

/**
 * v12.57 how high (world px) a ball at sim height `z` is drawn. The sim is in physical units (the
 * crossbar 0.38 = 2.44 m, a head ~0.29), the sprites ~55 px tall: near the turf the lift follows the
 * sprites (a header meets the head, the crossbar sits above the keeper's gloves), then it eases off so
 * a lofted switch (~0.9) still peaks inside the frame. v12.56 drew every height at a flat 28 px / unit.
 */
export const PITCH_BALL_LIFT_LINEAR_PX = 190;
export const PITCH_BALL_LIFT_CEIL_PX = 112;
/** The sim's resting height of the ball (its centre on the turf: drawn at no lift). */
export const PITCH_BALL_REST_Z = 0.015;
export function resolvePitchBallLiftPx(z: number): number {
  const h = z - PITCH_BALL_REST_Z;
  if (!(h > 0)) return 0;
  return PITCH_BALL_LIFT_CEIL_PX * Math.tanh((PITCH_BALL_LIFT_LINEAR_PX * h) / PITCH_BALL_LIFT_CEIL_PX);
}
/** The crossbar's sim height (mirrors `GOAL_CROSSBAR_Z` of the ball physics) and its drawn lift. */
export const PITCH_GOAL_CROSSBAR_Z = 0.38;
export const PITCH_GOAL_CROSSBAR_LIFT_PX = resolvePitchBallLiftPx(PITCH_GOAL_CROSSBAR_Z);

export const CAMERA_DEADZONE_RADIUS = 0.018;
export const CAMERA_TELEPORT_SNAP_DIST = 0.28;
export const CAMERA_LOOKAHEAD_GAIN_X = 0.22;
export const CAMERA_LOOKAHEAD_GAIN_Y = 0.16;
export const CAMERA_LOOKAHEAD_MAX_RADIUS = 0.11;
export const CAMERA_LOOKAHEAD_RATE = 5.0;
export const CAMERA_SCALE_RATE = 4.2;
export const CAMERA_FRAMING_BLEND = 0.35;
export const CAMERA_SHAKE_DECAY_RATE = 4.2;
/** v15.0 `4 → 7`: the figures are half as large again, the old thump was lost under them. */
export const CAMERA_SHAKE_MAX_OFFSET_PX = 7.0;
/**
 * v12.84 the shake is one weighty thump, not a buzz: a single low-frequency push and a soft counter-sway
 * (was a 7~12 Hz sinusoid mix that made every sprite shimmer). Mostly vertical, like a heavy impact.
 */
export const CAMERA_SHAKE_RECOIL_HZ = 3.4;
export const CAMERA_SHAKE_KICK_X = 0.34;
export const CAMERA_SHAKE_KICK_Y = 0.94;
/** v13.0 how far a hit leans the thump toward the way the ball went. */
export const CAMERA_PUNCH_ALONG = 0.55;
/** v12.84 a later cue of the same strike (fx cue, director stage) only restarts the thump when clearly bigger. */
export const CAMERA_SHAKE_RETRIGGER_MARGIN = 0.12;

/**
 * v13.0 the far stand: with the action up by the far touchline the frame may rise this far (world px) past the
 * edge of the grass, so a man standing on that line (the taker of a throw-in) is seen whole. It opens as the
 * action comes within `CAMERA_TOP_ROOM_FROM` of the world's top and is fully open at `CAMERA_TOP_ROOM_FULL`.
 */
export const CAMERA_TOP_ROOM_WORLD_PX = 56;
export const CAMERA_TOP_ROOM_FROM = 0.32;
export const CAMERA_TOP_ROOM_FULL = 0.12;

export type PitchCameraSpeedMult = 1 | 2 | 4;
export type PitchCameraMode = 'wide_tv' | 'action_zoom';

export interface PitchCameraState {
  x: number;
  y: number;
  focusX: number;
  focusY: number;
  lookAheadX: number;
  lookAheadY: number;
  camScale: number;
  trauma: number;
  shakeClock: number;
  /** v12.84 seconds since the current thump started (its single push and counter-sway) */
  shakeAge: number;
  /** v13.0 which way this thump pushes the frame first (the way the ball went, softened). */
  shakeKickX: number;
  shakeKickY: number;
  shakeOffsetX: number;
  shakeOffsetY: number;
  lastTargetX: number;
  lastTargetY: number;
  initialized: boolean;
  halfViewX: number;
  halfViewY: number;
  pixelScale: number;
  scaleX: number;
  scaleY: number;
  /** v13.0 how far (world px) the frame may rise past the top of the world now. */
  topRoom: number;
}

export interface PitchCameraStepInput {
  targetX: number;
  targetY: number;
  velX: number;
  velY: number;
  frameDelta: number;
  viewW: number;
  viewH: number;
  speedMult: PitchCameraSpeedMult;
  flightType?: BallFlightType;
  cameraMode?: PitchCameraMode;
  isBoxAction?: boolean;
  framingAnchorX?: number | null;
  framingAnchorY?: number | null;
  framingBlend?: number;
  /** v12.50 brief push-in at the whistle (1 = none, capped at 1.2) */
  zoomBoost?: number;
  /** v13.0 there is a stand to show past the far touchline: the frame may rise to it. */
  farStand?: boolean;
}

export interface PitchCameraProjection {
  pixelScale: number;
  scaleX: number;
  scaleY: number;
  originWorldX: number;
  originWorldY: number;
  shakeOffsetX: number;
  shakeOffsetY: number;
  halfViewX: number;
  halfViewY: number;
  viewMinPitchX: number;
  viewMaxPitchX: number;
  viewMinPitchY: number;
  viewMaxPitchY: number;
  worldToScreen: (wx: number, wy: number) => SimVec2;
  pitchToScreen: (nx: number, ny: number) => SimVec2;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function pitchNormToWorldPx(nx: number, ny: number): SimVec2 {
  return {
    x: PITCH_WORLD_PAD_X + nx * PITCH_WORLD_TURF_W,
    y: PITCH_WORLD_PAD_Y + ny * PITCH_WORLD_TURF_H,
  };
}

export function pitchNormToWorldNorm(nx: number, ny: number): SimVec2 {
  return {
    x: (PITCH_WORLD_PAD_X + nx * PITCH_WORLD_TURF_W) / PITCH_WORLD_W,
    y: (PITCH_WORLD_PAD_Y + ny * PITCH_WORLD_TURF_H) / PITCH_WORLD_H,
  };
}

export function worldNormToPitchNorm(wxNorm: number, wyNorm: number): SimVec2 {
  return {
    x: (wxNorm * PITCH_WORLD_W - PITCH_WORLD_PAD_X) / PITCH_WORLD_TURF_W,
    y: (wyNorm * PITCH_WORLD_H - PITCH_WORLD_PAD_Y) / PITCH_WORLD_TURF_H,
  };
}

export function resolveCameraFollowRate(speedMult: PitchCameraSpeedMult): number {
  if (speedMult === 4) return 14.0;
  if (speedMult === 2) return 10.5;
  return 6.5;
}

export function resolveTargetCamScale(
  speedMult: PitchCameraSpeedMult,
  flightType?: BallFlightType,
  viewW?: number,
  viewH?: number,
  cameraMode: PitchCameraMode = 'wide_tv',
  isBoxAction = false,
): number {
  // v12.42: every zoom is scaled up with the 1.25x world (1280 -> 1600) so that
  // baseFitScale (viewW / 1600, 0.8x) x camScale keeps the v12.41 on-screen player size
  let baseScale: number;
  if (cameraMode === 'action_zoom') {
    if (speedMult === 4) baseScale = 1.68;
    else if (flightType === 'long_switch') baseScale = 1.78;
    else if (speedMult === 2) baseScale = 1.88;
    else if (isBoxAction) baseScale = 2.05;
    else baseScale = 1.96;
  } else {
    if (speedMult === 4) baseScale = 1.28;
    else if (flightType === 'long_switch') baseScale = 1.26;
    else if (speedMult === 2) baseScale = 1.36;
    else if (isBoxAction) baseScale = 1.54;
    else baseScale = 1.42;
  }

  baseScale = Number((baseScale * CAMERA_WORLD_GROWTH).toFixed(4));

  if (viewW && viewH && viewW > 0 && viewH > 0) {
    const pitchAspect = PITCH_WORLD_W / PITCH_WORLD_H;
    const viewAspect = viewW / viewH;
    if (viewAspect > pitchAspect * 1.15) {
      const ratioOver = viewAspect / pitchAspect - 1.15;
      const boost =
        cameraMode === 'action_zoom'
          ? speedMult === 4
            ? clamp(1 + ratioOver * 0.06, 1.0, 1.05)
            : clamp(1 + ratioOver * 0.08, 1.0, 1.06)
          : speedMult === 4
            ? clamp(1 + ratioOver * 0.04, 1.0, 1.03)
            : clamp(1 + ratioOver * 0.06, 1.0, 1.04);
      return Number((baseScale * boost).toFixed(4));
    }
  }
  return baseScale;
}

export function createPitchCameraState(
  initialX = 0.5,
  initialY = 0.5,
  speedMult: PitchCameraSpeedMult = 1,
  cameraMode: PitchCameraMode = 'wide_tv',
): PitchCameraState {
  const startScale = resolveTargetCamScale(
    speedMult,
    undefined,
    undefined,
    undefined,
    cameraMode,
  );
  return {
    x: clamp(initialX, 0, 1),
    y: clamp(initialY, 0, 1),
    focusX: clamp(initialX, 0, 1),
    focusY: clamp(initialY, 0, 1),
    lookAheadX: 0,
    lookAheadY: 0,
    camScale: startScale,
    trauma: 0,
    shakeClock: 0,
    shakeAge: 0,
    shakeKickX: CAMERA_SHAKE_KICK_X,
    shakeKickY: CAMERA_SHAKE_KICK_Y,
    shakeOffsetX: 0,
    shakeOffsetY: 0,
    lastTargetX: clamp(initialX, 0, 1),
    lastTargetY: clamp(initialY, 0, 1),
    initialized: false,
    halfViewX: 0.25,
    halfViewY: 0.25,
    pixelScale: 1,
    scaleX: 1,
    scaleY: 1,
    topRoom: 0,
  };
}

export function resetPitchCamera(
  cam: PitchCameraState,
  x = 0.5,
  y = 0.5,
  speedMult: PitchCameraSpeedMult = 1,
  cameraMode: PitchCameraMode = 'wide_tv',
): void {
  const cx = clamp(x, 0, 1);
  const cy = clamp(y, 0, 1);
  cam.x = cx;
  cam.y = cy;
  cam.focusX = cx;
  cam.focusY = cy;
  cam.lookAheadX = 0;
  cam.lookAheadY = 0;
  cam.camScale = resolveTargetCamScale(
    speedMult,
    undefined,
    undefined,
    undefined,
    cameraMode,
  );
  cam.trauma = 0;
  cam.shakeOffsetX = 0;
  cam.shakeOffsetY = 0;
  cam.lastTargetX = cx;
  cam.lastTargetY = cy;
  cam.topRoom = 0;
  cam.initialized = false;
}

export function addCameraTrauma(
  cam: PitchCameraState,
  amount: number,
  speedMult: PitchCameraSpeedMult,
): void {
  if (speedMult === 4) {
    cam.trauma = 0;
    return;
  }
  if (cam.trauma <= 0.05) {
    cam.shakeAge = 0;
    cam.shakeKickX = CAMERA_SHAKE_KICK_X;
    cam.shakeKickY = CAMERA_SHAKE_KICK_Y;
  }
  cam.trauma = clamp(cam.trauma + Math.max(0, amount), 0, 1);
}

export type PitchMicroShakeKind = 'tackle' | 'power_shot' | 'gk_save' | 'woodwork' | 'goal';

const MICRO_SHAKE_TRAUMA: Readonly<Record<PitchMicroShakeKind, number>> = {
  tackle: 0.52,
  power_shot: 0.72,
  gk_save: 0.76,
  woodwork: 0.86,
  goal: 0.98,
};

/**
 * v12.36 render-only key-moment damped micro shake (zero shake in regular duels or at 4x).
 * v15.0 a slide that wins the ball gets a small one of its own (`tackle`).
 * v12.84 one thump per impact: a cue that arrives while a thump of about the same size is still on
 * (the strike's fx cue, then its director stage) never stacks into a longer, buzzing shake.
 */
export function triggerMicroCameraShake(
  cam: PitchCameraState,
  kind: PitchMicroShakeKind,
  speedMult: PitchCameraSpeedMult,
  /** v13.0 the way the ball was travelling (radians on the pitch): the frame gives with it a little. */
  alongAngle?: number,
): void {
  if (speedMult === 4) {
    cam.trauma = 0;
    return;
  }
  const amount = MICRO_SHAKE_TRAUMA[kind];
  if (amount <= cam.trauma + CAMERA_SHAKE_RETRIGGER_MARGIN) return;
  cam.trauma = clamp(amount, 0, 1);
  cam.shakeAge = 0;
  if (alongAngle === undefined || !Number.isFinite(alongAngle)) {
    cam.shakeKickX = CAMERA_SHAKE_KICK_X;
    cam.shakeKickY = CAMERA_SHAKE_KICK_Y;
  } else {
    // still one thump of the same weight, only leaned toward the way the ball went
    const kx = CAMERA_SHAKE_KICK_X * 0.4 + CAMERA_PUNCH_ALONG * Math.cos(alongAngle);
    const ky = CAMERA_SHAKE_KICK_Y * 0.62 + CAMERA_PUNCH_ALONG * Math.sin(alongAngle);
    const k = 1 / Math.max(1, Math.hypot(kx, ky));
    cam.shakeKickX = kx * k;
    cam.shakeKickY = ky * k;
  }
}

function clampCameraCenterToBounds(
  cx: number,
  cy: number,
  halfViewX: number,
  halfViewY: number,
  topRoom: number,
): SimVec2 {
  const top = topRoom / PITCH_WORLD_H;
  return {
    x: halfViewX >= 0.5 ? 0.5 : clamp(cx, halfViewX, 1 - halfViewX),
    y: halfViewY >= 0.5 ? 0.5 - top : clamp(cy, halfViewY - top, 1 - halfViewY),
  };
}

export function stepPitchCamera(
  cam: PitchCameraState,
  input: PitchCameraStepInput,
): PitchCameraState {
  const dt = clamp(input.frameDelta, 0, 0.1);
  const viewW = Math.max(1, input.viewW);
  const viewH = Math.max(1, input.viewH);

  let rawX = clamp(input.targetX, 0, 1);
  let rawY = clamp(input.targetY, 0, 1);
  if (
    input.framingAnchorX !== undefined &&
    input.framingAnchorX !== null &&
    input.framingAnchorY !== undefined &&
    input.framingAnchorY !== null
  ) {
    const blend = clamp(input.framingBlend ?? CAMERA_FRAMING_BLEND, 0, 1);
    rawX = lerp(rawX, clamp(input.framingAnchorX, 0, 1), blend);
    rawY = lerp(rawY, clamp(input.framingAnchorY, 0, 1), blend);
  }

  const targetCamScale = resolveTargetCamScale(
    input.speedMult,
    input.flightType,
    viewW,
    viewH,
    input.cameraMode ?? 'wide_tv',
    Boolean(input.isBoxAction),
  ) * clamp(input.zoomBoost ?? 1, 1, 1.2);

  if (!cam.initialized) {
    cam.focusX = rawX;
    cam.focusY = rawY;
    cam.x = rawX;
    cam.y = rawY;
    cam.lookAheadX = 0;
    cam.lookAheadY = 0;
    cam.camScale = targetCamScale;
    cam.lastTargetX = rawX;
    cam.lastTargetY = rawY;
    cam.initialized = true;
  } else {
    const jumpDist = Math.hypot(rawX - cam.lastTargetX, rawY - cam.lastTargetY);
    if (jumpDist > CAMERA_TELEPORT_SNAP_DIST) {
      cam.focusX = rawX;
      cam.focusY = rawY;
      cam.x = rawX;
      cam.y = rawY;
      cam.lookAheadX = 0;
      cam.lookAheadY = 0;
      cam.camScale = targetCamScale;
    } else {
      // 1) Circular deadzone filter
      const dzDx = rawX - cam.focusX;
      const dzDy = rawY - cam.focusY;
      const dzDist = Math.hypot(dzDx, dzDy);
      if (dzDist > CAMERA_DEADZONE_RADIUS && dzDist > 1e-6) {
        const overflow = dzDist - CAMERA_DEADZONE_RADIUS;
        cam.focusX += (dzDx / dzDist) * overflow;
        cam.focusY += (dzDy / dzDist) * overflow;
      }

      // 2) Separate exponential easing for directional look-ahead
      let desiredLaX = input.velX * CAMERA_LOOKAHEAD_GAIN_X;
      let desiredLaY = input.velY * CAMERA_LOOKAHEAD_GAIN_Y;
      const laMag = Math.hypot(desiredLaX, desiredLaY);
      if (laMag > CAMERA_LOOKAHEAD_MAX_RADIUS && laMag > 1e-6) {
        const scale = CAMERA_LOOKAHEAD_MAX_RADIUS / laMag;
        desiredLaX *= scale;
        desiredLaY *= scale;
      }
      const laT = 1 - Math.exp(-CAMERA_LOOKAHEAD_RATE * dt);
      cam.lookAheadX = lerp(cam.lookAheadX, desiredLaX, laT);
      cam.lookAheadY = lerp(cam.lookAheadY, desiredLaY, laT);

      // 3) Frame-rate independent smooth follow
      const followRate = resolveCameraFollowRate(input.speedMult);
      const followT = 1 - Math.exp(-followRate * dt);
      const goalX = cam.focusX + cam.lookAheadX;
      const goalY = cam.focusY + cam.lookAheadY;
      cam.x = lerp(cam.x, goalX, followT);
      cam.y = lerp(cam.y, goalY, followT);

      // 4) Smooth isotropic camScale transitions
      const scaleT = 1 - Math.exp(-CAMERA_SCALE_RATE * dt);
      cam.camScale = lerp(cam.camScale, targetCamScale, scaleT);
    }

    cam.lastTargetX = rawX;
    cam.lastTargetY = rawY;
  }

  // v13.0 room above the far touchline, opened and closed at the frame's own pace
  const near = clamp((CAMERA_TOP_ROOM_FROM - rawY) / (CAMERA_TOP_ROOM_FROM - CAMERA_TOP_ROOM_FULL), 0, 1);
  const roomGoal = input.farStand ? CAMERA_TOP_ROOM_WORLD_PX * near * near * (3 - 2 * near) : 0;
  cam.topRoom = lerp(cam.topRoom, roomGoal, 1 - Math.exp(-resolveCameraFollowRate(input.speedMult) * dt));

  // 5) Isotropic pixel density + strict view-rect bounds clamping
  const baseFitScale = Math.max(viewW / PITCH_WORLD_W, viewH / PITCH_WORLD_H);
  const pixelScale = Math.max(0.05, baseFitScale * cam.camScale);
  cam.pixelScale = pixelScale;
  cam.scaleX = pixelScale;
  cam.scaleY = pixelScale;

  const halfViewX = viewW / (2 * pixelScale * PITCH_WORLD_W);
  const halfViewY = viewH / (2 * pixelScale * PITCH_WORLD_H);
  cam.halfViewX = halfViewX;
  cam.halfViewY = halfViewY;

  const clamped = clampCameraCenterToBounds(cam.x, cam.y, halfViewX, halfViewY, cam.topRoom);
  cam.x = clamped.x;
  cam.y = clamped.y;

  // 6) Post-follow trauma^2 shake (real-world dt decay, never feeds back into cam.x/y)
  cam.shakeClock += dt;
  cam.shakeAge += dt;
  if (input.speedMult === 4) {
    cam.trauma = 0;
    cam.shakeOffsetX = 0;
    cam.shakeOffsetY = 0;
  } else {
    cam.trauma = Math.max(0, cam.trauma - CAMERA_SHAKE_DECAY_RATE * dt);
    if (cam.trauma <= 0.001) {
      cam.shakeOffsetX = 0;
      cam.shakeOffsetY = 0;
    } else {
      const speedShakeMult = input.speedMult === 2 ? 0.5 : 1.0;
      const mag =
        cam.trauma *
        cam.trauma *
        CAMERA_SHAKE_MAX_OFFSET_PX *
        speedShakeMult;
      // v12.84 a single push and a soft counter-sway (low frequency: the whole frame moves as one)
      const wave = Math.cos(cam.shakeAge * CAMERA_SHAKE_RECOIL_HZ * Math.PI * 2);
      cam.shakeOffsetX = mag * cam.shakeKickX * wave;
      cam.shakeOffsetY = mag * cam.shakeKickY * wave;
    }
  }

  return cam;
}

export function computeCameraProjection(
  cam: PitchCameraState,
  viewW: number,
  viewH: number,
): PitchCameraProjection {
  const safeW = Math.max(1, viewW);
  const safeH = Math.max(1, viewH);
  const baseFitScale = Math.max(safeW / PITCH_WORLD_W, safeH / PITCH_WORLD_H);
  const pixelScale = Math.max(0.05, baseFitScale * cam.camScale);
  const halfViewX = safeW / (2 * pixelScale * PITCH_WORLD_W);
  const halfViewY = safeH / (2 * pixelScale * PITCH_WORLD_H);
  const clamped = clampCameraCenterToBounds(cam.x, cam.y, halfViewX, halfViewY, cam.topRoom);

  // v12.84 the shake moves the frame by whole pixels, so every sprite shifts together (no shimmer)
  const originWorldX =
    safeW * 0.5 - clamped.x * PITCH_WORLD_W * pixelScale + Math.round(cam.shakeOffsetX);
  const originWorldY =
    safeH * 0.5 - clamped.y * PITCH_WORLD_H * pixelScale + Math.round(cam.shakeOffsetY);

  const minPitch = worldNormToPitchNorm(
    clamped.x - halfViewX,
    clamped.y - halfViewY,
  );
  const maxPitch = worldNormToPitchNorm(
    clamped.x + halfViewX,
    clamped.y + halfViewY,
  );

  const worldToScreen = (wx: number, wy: number): SimVec2 => ({
    x: originWorldX + wx * pixelScale,
    y: originWorldY + wy * pixelScale,
  });

  const pitchToScreen = (nx: number, ny: number): SimVec2 => ({
    x:
      originWorldX +
      (PITCH_WORLD_PAD_X + nx * PITCH_WORLD_TURF_W) * pixelScale,
    y:
      originWorldY +
      (PITCH_WORLD_PAD_Y + ny * PITCH_WORLD_TURF_H) * pixelScale,
  });

  return {
    pixelScale,
    scaleX: pixelScale,
    scaleY: pixelScale,
    originWorldX,
    originWorldY,
    shakeOffsetX: cam.shakeOffsetX,
    shakeOffsetY: cam.shakeOffsetY,
    halfViewX,
    halfViewY,
    viewMinPitchX: clamp(minPitch.x, 0, 1),
    viewMaxPitchX: clamp(maxPitch.x, 0, 1),
    viewMinPitchY: clamp(minPitch.y, 0, 1),
    viewMaxPitchY: clamp(maxPitch.y, 0, 1),
    worldToScreen,
    pitchToScreen,
  };
}
