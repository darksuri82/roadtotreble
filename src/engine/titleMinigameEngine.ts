import type { ManagerAvatarConfig } from '../types/game';

export const MINIGAME_WIDTH = 420;
export const MINIGAME_HEIGHT = 162;

export const PITCH_LEFT = 32;
export const PITCH_RIGHT = 388;
export const PITCH_TOP = 50;
export const PITCH_BOTTOM = 152;
export const PITCH_CENTER_X = (PITCH_LEFT + PITCH_RIGHT) / 2; // 210
export const PITCH_CENTER_Y = (PITCH_TOP + PITCH_BOTTOM) / 2; // 101

export const GOAL_TOP = 80;
export const GOAL_BOTTOM = 122;
export const GOAL_DEPTH = 14;

export const ACTOR_RADIUS = 9.5;
export const BALL_RADIUS = 4.5;
export const GOAL_CELEBRATION_DURATION = 1.15;
export const KICK_HITSTOP_SECONDS = 0.025;

export interface MinigameInput {
  moveX: number; // -1..1
  moveY: number; // -1..1
  kickPressed: boolean; // edge-triggered or held with cooldown
}

export interface MinigameActor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingX: number;
  facingY: number;
  stepPhase: number;
  idlePhase: number;
  lean: number; // smoothed visual tilt (-1..1)
  kickCooldown: number;
  kickAnimTimer: number;
  kickAnimDuration: number;
  kickDirX: number;
  kickDirY: number;
  dustCooldown: number;
  celebrateJumpPhase: number;
}

export interface BallTrailPoint {
  x: number;
  y: number;
  z: number;
  life: number;
  maxLife: number;
}

export interface MinigameBall {
  x: number;
  y: number;
  z: number; // 2.5D height above turf
  vx: number;
  vy: number;
  vz: number;
  spinAngle: number;
  lastTouch: 'player' | 'rival' | null;
  trail: BallTrailPoint[];
  trailTimer: number;
}

export interface MinigameParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface ImpactRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface SwingArcFx {
  x: number;
  y: number;
  angle: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface NetRippleState {
  intensity: number; // 0..1
  impactY: number;
  phase: number;
}

export interface CameraFlashFx {
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

export interface GoalCelebrationState {
  scorer: 'player' | 'rival';
  timer: number;
  duration: number;
}

export interface RivalVisualProfile {
  avatar: ManagerAvatarConfig;
  primaryColor: string;
  secondaryColor: string;
}

export interface MinigameWorld {
  time: number;
  hitstopTimer: number;
  playerScore: number;
  rivalScore: number;
  player: MinigameActor;
  rival: MinigameActor;
  ball: MinigameBall;
  particles: MinigameParticle[];
  impactRings: ImpactRing[];
  swingArcs: SwingArcFx[];
  netRippleLeft: NetRippleState;
  netRippleRight: NetRippleState;
  cameraFlashes: CameraFlashFx[];
  goalCelebration: GoalCelebrationState | null;
  rivalKickPauseTimer: number;
  cornerStuckTimer: number;
  ambientFlashTimer: number;
  ledScrollPx: number;
  rngState: number;
}

export interface StepMinigameResult {
  scoredBy: 'player' | 'rival' | null;
  kickedByPlayer: boolean;
  hitstopTriggered: boolean;
}

function nextRand(world: MinigameWorld): number {
  let x = (world.rngState + 0x6d2b79f5) | 0;
  world.rngState = x;
  x = Math.imul(x ^ (x >>> 15), 1 | x);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function createActor(x: number, y: number, facingX: number): MinigameActor {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    facingX,
    facingY: 0,
    stepPhase: 0,
    idlePhase: facingX > 0 ? 0 : Math.PI * 0.65,
    lean: 0,
    kickCooldown: 0,
    kickAnimTimer: 0,
    kickAnimDuration: 0.22,
    kickDirX: facingX,
    kickDirY: 0,
    dustCooldown: 0,
    celebrateJumpPhase: 0,
  };
}

function createBall(): MinigameBall {
  return {
    x: PITCH_CENTER_X,
    y: PITCH_CENTER_Y,
    z: 8,
    vx: 0,
    vy: 0,
    vz: 0,
    spinAngle: 0,
    lastTouch: null,
    trail: [],
    trailTimer: 0,
  };
}

export function createInitialMinigameWorld(
  initialPlayerScore = 0,
  initialRivalScore = 0,
): MinigameWorld {
  return {
    time: 0,
    hitstopTimer: 0,
    playerScore: initialPlayerScore,
    rivalScore: initialRivalScore,
    player: createActor(PITCH_LEFT + 76, PITCH_CENTER_Y, 1),
    rival: createActor(PITCH_RIGHT - 76, PITCH_CENTER_Y, -1),
    ball: createBall(),
    particles: [],
    impactRings: [],
    swingArcs: [],
    netRippleLeft: { intensity: 0, impactY: PITCH_CENTER_Y, phase: 0 },
    netRippleRight: { intensity: 0, impactY: PITCH_CENTER_Y, phase: 0 },
    cameraFlashes: [],
    goalCelebration: null,
    rivalKickPauseTimer: 0,
    cornerStuckTimer: 0,
    ambientFlashTimer: 0.7,
    ledScrollPx: 0,
    rngState: 0x20261204,
  };
}

export function resetKickoff(world: MinigameWorld): void {
  world.player.x = PITCH_LEFT + 76;
  world.player.y = PITCH_CENTER_Y;
  world.player.vx = 0;
  world.player.vy = 0;
  world.player.facingX = 1;
  world.player.facingY = 0;
  world.player.lean = 0;
  world.player.kickAnimTimer = 0;
  world.player.kickCooldown = 0.12;
  world.player.celebrateJumpPhase = 0;

  world.rival.x = PITCH_RIGHT - 76;
  world.rival.y = PITCH_CENTER_Y;
  world.rival.vx = 0;
  world.rival.vy = 0;
  world.rival.facingX = -1;
  world.rival.facingY = 0;
  world.rival.lean = 0;
  world.rival.kickAnimTimer = 0;
  world.rival.kickCooldown = 0.25;
  world.rival.celebrateJumpPhase = 0;

  world.ball.x = PITCH_CENTER_X;
  world.ball.y = PITCH_CENTER_Y;
  world.ball.z = 10;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 20;
  world.ball.lastTouch = null;
  world.ball.trail = [];
  world.goalCelebration = null;
  world.cornerStuckTimer = 0;
  world.hitstopTimer = 0;
}

export function resetMinigameScore(world: MinigameWorld): void {
  world.playerScore = 0;
  world.rivalScore = 0;
  world.netRippleLeft.intensity = 0;
  world.netRippleRight.intensity = 0;
  world.particles = [];
  world.impactRings = [];
  world.swingArcs = [];
  resetKickoff(world);
}

/**
 * Picks a high-contrast rival pixel manager outfit so player & rival
 * are always unmistakably distinct on the night turf.
 */
export function pickRivalProfile(userPrimaryColor = '#10b981'): RivalVisualProfile {
  const clean = userPrimaryColor.trim().replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = Number.parseInt(full.slice(0, 2), 16) || 16;
  const g = Number.parseInt(full.slice(2, 4), 16) || 185;
  const b = Number.parseInt(full.slice(4, 6), 16) || 129;

  const isUserReddish = r > 175 && r - g > 65 && r - b > 45;
  if (isUserReddish) {
    return {
      avatar: {
        gender: 'male',
        skinTone: 'peach',
        hairStyle: 'slick',
        hairColor: 'silver',
        outfit: 'team_tracksuit',
      },
      primaryColor: '#2563eb',
      secondaryColor: '#fde047',
    };
  }
  return {
    avatar: {
      gender: 'male',
      skinTone: 'warm',
      hairStyle: 'parted',
      hairColor: 'black',
      outfit: 'team_tracksuit',
    },
    primaryColor: '#e11d48',
    secondaryColor: '#fef08a',
  };
}

function spawnDustBurst(
  world: MinigameWorld,
  x: number,
  y: number,
  dirX: number,
  dirY: number,
  count: number,
): void {
  const colors = ['#34d399', '#86efac', '#d6d3d1', '#15803d'];
  for (let i = 0; i < count; i += 1) {
    const spread = (nextRand(world) - 0.5) * 1.4;
    const baseAngle = Math.atan2(-dirY, -dirX) + spread;
    const spd = 16 + nextRand(world) * 28;
    world.particles.push({
      x: x + (nextRand(world) - 0.5) * 5,
      y: y + (nextRand(world) - 0.5) * 3,
      z: 1,
      vx: Math.cos(baseAngle) * spd,
      vy: Math.sin(baseAngle) * spd * 0.65,
      vz: 28 + nextRand(world) * 34,
      size: nextRand(world) > 0.55 ? 2 : 1,
      color: colors[Math.floor(nextRand(world) * colors.length)],
      life: 0.24 + nextRand(world) * 0.18,
      maxLife: 0.42,
      gravity: 190,
    });
  }
}

function spawnKickSparks(
  world: MinigameWorld,
  x: number,
  y: number,
  z: number,
  dirX: number,
  dirY: number,
  colorMain: string,
): void {
  world.impactRings.push({
    x,
    y: y - z * 0.6,
    radius: 3,
    maxRadius: 18,
    color: colorMain,
    life: 0.2,
    maxLife: 0.2,
  });

  const sparkColors = ['#ffffff', '#fef08a', colorMain, '#38bdf8'];
  for (let i = 0; i < 8; i += 1) {
    const angle =
      Math.atan2(dirY, dirX) + (nextRand(world) - 0.5) * 1.9;
    const spd = 48 + nextRand(world) * 78;
    world.particles.push({
      x,
      y,
      z: Math.max(2, z),
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd,
      vz: 36 + nextRand(world) * 60,
      size: i % 3 === 0 ? 2 : 1,
      color: sparkColors[i % sparkColors.length],
      life: 0.22 + nextRand(world) * 0.16,
      maxLife: 0.38,
      gravity: 220,
    });
  }
}

function spawnGoalFireworks(
  world: MinigameWorld,
  scorer: 'player' | 'rival',
): void {
  const originX = scorer === 'player' ? PITCH_RIGHT - 6 : PITCH_LEFT + 6;
  const originY = PITCH_CENTER_Y;
  const palette =
    scorer === 'player'
      ? ['#fde047', '#34d399', '#ffffff', '#38bdf8', '#fbbf24']
      : ['#fb7185', '#fde047', '#ffffff', '#f97316'];

  for (let i = 0; i < 28; i += 1) {
    const angle = nextRand(world) * Math.PI * 2;
    const spd = 42 + nextRand(world) * 105;
    world.particles.push({
      x: originX + (nextRand(world) - 0.5) * 10,
      y: originY + (nextRand(world) - 0.5) * 24,
      z: 4 + nextRand(world) * 8,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd * 0.75,
      vz: 65 + nextRand(world) * 95,
      size: nextRand(world) > 0.4 ? 2 : 1,
      color: palette[Math.floor(nextRand(world) * palette.length)],
      life: 0.55 + nextRand(world) * 0.55,
      maxLife: 1.1,
      gravity: 165,
    });
  }

  // Center stadium confetti burst too
  for (let i = 0; i < 16; i += 1) {
    const angle = nextRand(world) * Math.PI * 2;
    const spd = 25 + nextRand(world) * 65;
    world.particles.push({
      x: PITCH_CENTER_X + (nextRand(world) - 0.5) * 70,
      y: PITCH_TOP + 12 + (nextRand(world) - 0.5) * 18,
      z: 18 + nextRand(world) * 12,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd * 0.5,
      vz: 40 + nextRand(world) * 65,
      size: 2,
      color: palette[Math.floor(nextRand(world) * palette.length)],
      life: 0.65 + nextRand(world) * 0.45,
      maxLife: 1.1,
      gravity: 120,
    });
  }

  // Crowd camera flashes explosion
  for (let i = 0; i < 10; i += 1) {
    world.cameraFlashes.push({
      x: 56 + nextRand(world) * (MINIGAME_WIDTH - 112),
      y: 22 + nextRand(world) * 13,
      life: 0.14 + nextRand(world) * 0.18,
      maxLife: 0.32,
    });
  }
}

function updateActorMovement(
  world: MinigameWorld,
  actor: MinigameActor,
  inputX: number,
  inputY: number,
  dt: number,
  maxSpeed: number,
  accel: number,
  friction: number,
): void {
  let ix = inputX;
  let iy = inputY;
  const inputLen = Math.hypot(ix, iy);
  if (inputLen > 1) {
    ix /= inputLen;
    iy /= inputLen;
  }

  if (actor.kickCooldown > 0) actor.kickCooldown = Math.max(0, actor.kickCooldown - dt);
  if (actor.kickAnimTimer > 0) actor.kickAnimTimer = Math.max(0, actor.kickAnimTimer - dt);
  if (actor.dustCooldown > 0) actor.dustCooldown = Math.max(0, actor.dustCooldown - dt);

  const prevSpeed = Math.hypot(actor.vx, actor.vy);

  if (inputLen > 0.05) {
    const dot =
      prevSpeed > 15
        ? (actor.vx * ix + actor.vy * iy) / (prevSpeed * Math.min(1, inputLen))
        : 1;
    // Extra turn grip when reversing direction + turf dust puff!
    const turnBoost = dot < -0.2 ? 1.55 : dot < 0.3 ? 1.2 : 1.0;
    actor.vx += ix * accel * turnBoost * dt;
    actor.vy += iy * accel * turnBoost * dt;

    if (dot < -0.25 && prevSpeed > 52 && actor.dustCooldown <= 0) {
      spawnDustBurst(world, actor.x, actor.y + 2, ix, iy, 3);
      actor.dustCooldown = 0.16;
    }

    // Smoothly track facing vector
    actor.facingX = ix;
    actor.facingY = iy;
  } else {
    // Smooth exponential-like deceleration
    const damp = Math.max(0, 1 - friction * dt);
    if (prevSpeed > 65 && actor.dustCooldown <= 0) {
      spawnDustBurst(world, actor.x, actor.y + 2, -actor.vx / prevSpeed, -actor.vy / prevSpeed, 2);
      actor.dustCooldown = 0.2;
    }
    actor.vx *= damp;
    actor.vy *= damp;
    if (Math.hypot(actor.vx, actor.vy) < 2) {
      actor.vx = 0;
      actor.vy = 0;
    }
  }

  // Clamp velocity softly (allow slight overshoot during kick lunge, decaying back)
  const curSpeed = Math.hypot(actor.vx, actor.vy);
  const softCap = actor.kickAnimTimer > 0.1 ? maxSpeed * 1.18 : maxSpeed;
  if (curSpeed > softCap) {
    const scale = softCap / curSpeed;
    actor.vx *= scale;
    actor.vy *= scale;
  }

  actor.x += actor.vx * dt;
  actor.y += actor.vy * dt;

  // Keep actors inside the playable pitch
  const minX = PITCH_LEFT + ACTOR_RADIUS - 1;
  const maxX = PITCH_RIGHT - ACTOR_RADIUS + 1;
  const minY = PITCH_TOP + ACTOR_RADIUS - 2;
  const maxY = PITCH_BOTTOM - ACTOR_RADIUS + 1;

  if (actor.x < minX) {
    actor.x = minX;
    if (actor.vx < 0) actor.vx *= -0.2;
  } else if (actor.x > maxX) {
    actor.x = maxX;
    if (actor.vx > 0) actor.vx *= -0.2;
  }
  if (actor.y < minY) {
    actor.y = minY;
    if (actor.vy < 0) actor.vy *= -0.2;
  } else if (actor.y > maxY) {
    actor.y = maxY;
    if (actor.vy > 0) actor.vy *= -0.2;
  }

  // Step & idle animation phases + smooth lean
  const speed = Math.hypot(actor.vx, actor.vy);
  actor.idlePhase += dt * 3.8;
  if (speed > 8) {
    actor.stepPhase += speed * dt * 0.18;
  }
  const targetLean = clamp(actor.vx / Math.max(1, maxSpeed), -1, 1);
  actor.lean += (targetLean - actor.lean) * Math.min(1, dt * 14);
}

function tryActorKick(
  world: MinigameWorld,
  actor: MinigameActor,
  who: 'player' | 'rival',
): { kicked: boolean; hitBall: boolean } {
  if (actor.kickCooldown > 0) return { kicked: false, hitBall: false };

  const faceLen = Math.hypot(actor.facingX, actor.facingY) || 1;
  const fx = actor.facingX / faceLen;
  const fy = actor.facingY / faceLen;

  actor.kickCooldown = who === 'player' ? 0.28 : 0.56;
  actor.kickAnimTimer = actor.kickAnimDuration;
  actor.kickDirX = fx;
  actor.kickDirY = fy;

  // Forward lunge impulse into the kick
  actor.vx += fx * 38;
  actor.vy += fy * 38;

  // Pixel swing arc FX at kicking foot
  const arcX = actor.x + fx * 10;
  const arcY = actor.y + fy * 7 - 2;
  world.swingArcs.push({
    x: arcX,
    y: arcY,
    angle: Math.atan2(fy, fx),
    color: who === 'player' ? '#fef08a' : '#fda4af',
    life: 0.13,
    maxLife: 0.13,
  });

  spawnDustBurst(world, actor.x - fx * 3, actor.y + 2, fx, fy, 2);

  // Check ball contact inside generous arcade strike reach
  const ball = world.ball;
  const dx = ball.x - actor.x;
  const dy = ball.y - actor.y;
  const dist = Math.hypot(dx, dy);
  const kickReach = ACTOR_RADIUS + BALL_RADIUS + 12;

  if (dist <= kickReach && ball.z < 18) {
    // Blend aiming direction (player facing) with actor->ball vector for intuitive aiming
    const bx = dist > 0.001 ? dx / dist : fx;
    const by = dist > 0.001 ? dy / dist : fy;
    let shotX = fx * 0.58 + bx * 0.42;
    let shotY = fy * 0.58 + by * 0.42;
    const slen = Math.hypot(shotX, shotY) || 1;
    shotX /= slen;
    shotY /= slen;

    const actorForward = Math.max(0, actor.vx * shotX + actor.vy * shotY);
    const basePower = who === 'player' ? 276 : 232;
    const shotSpeed = basePower + Math.min(36, actorForward * 0.32);

    ball.vx = shotX * shotSpeed;
    ball.vy = shotY * shotSpeed;
    ball.vz = who === 'player' ? 92 + nextRand(world) * 26 : 74 + nextRand(world) * 20;
    ball.z = Math.max(ball.z, 2);
    ball.lastTouch = who;

    // 25ms crisp impact hitstop + sparks
    world.hitstopTimer = KICK_HITSTOP_SECONDS;
    spawnKickSparks(
      world,
      ball.x,
      ball.y,
      ball.z,
      shotX,
      shotY,
      who === 'player' ? '#34d399' : '#fb7185',
    );
    return { kicked: true, hitBall: true };
  }

  return { kicked: true, hitBall: false };
}

function resolveActorSeparation(a: MinigameActor, b: MinigameActor): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = ACTOR_RADIUS * 1.82;
  if (dist < minDist && dist > 0.001) {
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = (minDist - dist) * 0.5;
    a.x -= nx * overlap;
    a.y -= ny * overlap;
    b.x += nx * overlap;
    b.y += ny * overlap;

    // Gentle shoulder bump
    const relVx = b.vx - a.vx;
    const relVy = b.vy - a.vy;
    const sepVel = relVx * nx + relVy * ny;
    if (sepVel < 0) {
      const imp = -sepVel * 0.45;
      a.vx -= nx * imp;
      a.vy -= ny * imp;
      b.vx += nx * imp;
      b.vy += ny * imp;
    }
  }
}

function resolveActorBallDribble(
  world: MinigameWorld,
  actor: MinigameActor,
  who: 'player' | 'rival',
): void {
  const ball = world.ball;
  if (ball.z > 13) return;

  const dx = ball.x - actor.x;
  const dy = ball.y - actor.y;
  const dist = Math.hypot(dx, dy);
  const minDist = ACTOR_RADIUS + BALL_RADIUS + 0.8;

  if (dist < minDist) {
    const nx = dist > 0.001 ? dx / dist : actor.facingX;
    const ny = dist > 0.001 ? dy / dist : actor.facingY;

    // Push ball smoothly outside hitbox
    ball.x = actor.x + nx * (minDist + 0.35);
    ball.y = actor.y + ny * (minDist + 0.35);
    ball.lastTouch = who;

    const actorSpeed = Math.hypot(actor.vx, actor.vy);
    const ballSpeed = Math.hypot(ball.vx, ball.vy);

    if (ballSpeed > 170) {
      // Cushion / deflect a fast oncoming shot
      const vn = ball.vx * nx + ball.vy * ny;
      if (vn < 0) {
        ball.vx -= 1.45 * vn * nx;
        ball.vy -= 1.45 * vn * ny;
        ball.vx *= 0.68;
        ball.vy *= 0.68;
        ball.vz = Math.max(ball.vz, 38);
      }
      ball.vx += actor.vx * 0.35;
      ball.vy += actor.vy * 0.35;
    } else if (actorSpeed > 12) {
      // Smooth HaxBall-style controlled dribble carry slightly ahead of feet
      const carrySpeed = Math.max(actorSpeed * 1.16, 42);
      const ax = actor.vx / actorSpeed;
      const ay = actor.vy / actorSpeed;
      const dirX = ax * 0.68 + nx * 0.32;
      const dirY = ay * 0.68 + ny * 0.32;
      const dLen = Math.hypot(dirX, dirY) || 1;
      ball.vx = (dirX / dLen) * carrySpeed;
      ball.vy = (dirY / dLen) * carrySpeed;
      if (ball.z <= 0.5 && actorSpeed > 75) {
        ball.vz = Math.max(ball.vz, 16);
      }
    } else {
      // Soft bounce off stationary body
      const vn = ball.vx * nx + ball.vy * ny;
      if (vn < 0) {
        ball.vx -= 1.5 * vn * nx;
        ball.vy -= 1.5 * vn * ny;
        ball.vx *= 0.72;
        ball.vy *= 0.72;
      } else {
        ball.vx += nx * 18;
        ball.vy += ny * 18;
      }
    }

    // Subtle dust tap on fast dribble touch
    if (actorSpeed > 85 && nextRand(world) < 0.16) {
      spawnDustBurst(world, ball.x, ball.y + 2, nx, ny, 1);
    }
  }
}

function computeRivalControl(world: MinigameWorld, dt: number): MinigameInput {
  const rival = world.rival;
  const ball = world.ball;
  const player = world.player;

  if (world.rivalKickPauseTimer > 0) {
    world.rivalKickPauseTimer = Math.max(0, world.rivalKickPauseTimer - dt);
  }

  // Detect ball stuck near walls/corners
  const nearWallX = ball.x < PITCH_LEFT + 18 || ball.x > PITCH_RIGHT - 18;
  const nearWallY = ball.y < PITCH_TOP + 16 || ball.y > PITCH_BOTTOM - 16;
  const ballSlow = Math.hypot(ball.vx, ball.vy) < 20;
  if (nearWallX && nearWallY && ballSlow) {
    world.cornerStuckTimer += dt;
  } else {
    world.cornerStuckTimer = Math.max(0, world.cornerStuckTimer - dt * 1.5);
  }

  // Predict ball slightly ahead for smooth interception
  const predX = clamp(ball.x + ball.vx * 0.14, PITCH_LEFT + 6, PITCH_RIGHT - 6);
  const predY = clamp(ball.y + ball.vy * 0.14, PITCH_TOP + 6, PITCH_BOTTOM - 6);

  let targetX = predX;
  let targetY = predY;
  let shouldKick = false;

  const isRivalWrongSide = rival.x < ball.x - 2;
  const ballInRivalHalf = ball.x > PITCH_CENTER_X - 18;
  const distToBall = Math.hypot(ball.x - rival.x, ball.y - rival.y);

  if (world.cornerStuckTimer > 0.45 && distToBall < 32) {
    // Anti-stuck: arc away from the corner slightly and chip toward center
    const centerDirX = PITCH_CENTER_X - ball.x;
    const centerDirY = PITCH_CENTER_Y - ball.y;
    targetX = ball.x - Math.sign(centerDirX || 1) * 14;
    targetY = ball.y - Math.sign(centerDirY || 1) * 12;
    if (rival.x >= ball.x - 4 && distToBall < 23) {
      shouldKick = true;
    }
  } else if (isRivalWrongSide) {
    // Own-goal prevention! Circle cleanly around ball (above or below) to get to its right side
    const spaceAbove = ball.y - PITCH_TOP;
    const spaceBelow = PITCH_BOTTOM - ball.y;
    const goAbove =
      ball.y > PITCH_CENTER_Y ? spaceAbove > 24 : spaceBelow < 24;
    const verticalOffset = goAbove ? -24 : 24;
    targetX = Math.min(PITCH_RIGHT - 16, ball.x + 22);
    targetY = clamp(ball.y + verticalOffset, PITCH_TOP + 12, PITCH_BOTTOM - 12);
  } else {
    // Rival is on the right side of the ball -> line up shot/dribble toward left goal
    const goalAimY =
      player.y < PITCH_CENTER_Y ? GOAL_BOTTOM - 8 : GOAL_TOP + 8;
    const toGoalX = PITCH_LEFT - predX;
    const toGoalY = goalAimY - predY;
    const toGoalLen = Math.hypot(toGoalX, toGoalY) || 1;

    if (!ballInRivalHalf && ball.vx < -45 && distToBall > 95) {
      // Track back into balanced midfield-defense stance
      targetX = Math.max(PITCH_CENTER_X + 36, predX + 68);
      targetY = clamp(
        PITCH_CENTER_Y + (predY - PITCH_CENTER_Y) * 0.65,
        PITCH_TOP + 18,
        PITCH_BOTTOM - 18,
      );
    } else {
      // Approach slightly behind the ball along the shot line
      const approachOffset = distToBall > 30 ? 11 : 4;
      targetX = clamp(
        predX - (toGoalX / toGoalLen) * approachOffset,
        PITCH_LEFT + 12,
        PITCH_RIGHT - 12,
      );
      targetY = clamp(
        predY - (toGoalY / toGoalLen) * approachOffset,
        PITCH_TOP + 10,
        PITCH_BOTTOM - 10,
      );
    }

    // Shoot or clear only when clearly behind ball facing leftward
    const dxBall = ball.x - rival.x;
    const dyBall = ball.y - rival.y;
    const alignedLeft = dxBall < -1 && Math.abs(dyBall) < 16;
    if (
      distToBall <= ACTOR_RADIUS + BALL_RADIUS + 10 &&
      alignedLeft &&
      world.rivalKickPauseTimer <= 0
    ) {
      // Higher chance to shoot in attacking half or clear danger near own box
      const inDanger = ball.x > PITCH_RIGHT - 72;
      const inShotRange = ball.x < PITCH_CENTER_X + 55;
      if (inDanger || inShotRange) {
        shouldKick = true;
        world.rivalKickPauseTimer = 0.45 + nextRand(world) * 0.35;
      }
    }
  }

  const dx = targetX - rival.x;
  const dy = targetY - rival.y;
  const dist = Math.hypot(dx, dy);

  let moveX = 0;
  let moveY = 0;
  if (dist > 3) {
    moveX = dx / dist;
    moveY = dy / dist;
  }

  // Ensure rival faces left when about to shoot
  if (shouldKick) {
    const aimY = clamp(
      (player.y < PITCH_CENTER_Y ? GOAL_BOTTOM - 7 : GOAL_TOP + 7) - rival.y,
      -50,
      50,
    );
    const aimX = PITCH_LEFT - rival.x;
    const aimLen = Math.hypot(aimX, aimY) || 1;
    rival.facingX = aimX / aimLen;
    rival.facingY = aimY / aimLen;
  }

  return { moveX, moveY, kickPressed: shouldKick };
}

function bounceOffPost(
  world: MinigameWorld,
  postX: number,
  postY: number,
): void {
  const ball = world.ball;
  const dx = ball.x - postX;
  const dy = ball.y - postY;
  const dist = Math.hypot(dx, dy);
  const minDist = BALL_RADIUS + 2.5;
  if (dist < minDist && dist > 0.0001) {
    const nx = dx / dist;
    const ny = dy / dist;
    ball.x = postX + nx * (minDist + 0.3);
    ball.y = postY + ny * (minDist + 0.3);
    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      ball.vx -= 1.82 * vn * nx;
      ball.vy -= 1.82 * vn * ny;
      ball.vz = Math.max(ball.vz, 45);
      world.impactRings.push({
        x: postX,
        y: postY,
        radius: 2,
        maxRadius: 12,
        color: '#e2e8f0',
        life: 0.16,
        maxLife: 0.16,
      });
    }
  }
}

function updateParticlesAndFx(world: MinigameWorld, dt: number): void {
  // Particles
  for (let i = world.particles.length - 1; i >= 0; i -= 1) {
    const p = world.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      world.particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vz -= p.gravity * dt;
    p.z += p.vz * dt;
    if (p.z < 0) {
      p.z = 0;
      p.vz *= -0.35;
      p.vx *= 0.72;
      p.vy *= 0.72;
    }
  }

  // Impact rings
  for (let i = world.impactRings.length - 1; i >= 0; i -= 1) {
    const r = world.impactRings[i];
    r.life -= dt;
    if (r.life <= 0) {
      world.impactRings.splice(i, 1);
      continue;
    }
    const t = 1 - r.life / r.maxLife;
    r.radius = 3 + (r.maxRadius - 3) * t;
  }

  // Kick swing arcs
  for (let i = world.swingArcs.length - 1; i >= 0; i -= 1) {
    world.swingArcs[i].life -= dt;
    if (world.swingArcs[i].life <= 0) {
      world.swingArcs.splice(i, 1);
    }
  }

  // Camera flashes
  for (let i = world.cameraFlashes.length - 1; i >= 0; i -= 1) {
    world.cameraFlashes[i].life -= dt;
    if (world.cameraFlashes[i].life <= 0) {
      world.cameraFlashes.splice(i, 1);
    }
  }

  // Ambient occasional stadium camera flashes
  world.ambientFlashTimer -= dt;
  if (world.ambientFlashTimer <= 0) {
    const isGoal = world.goalCelebration !== null;
    world.ambientFlashTimer = isGoal
      ? 0.06 + nextRand(world) * 0.09
      : 0.65 + nextRand(world) * 1.4;
    world.cameraFlashes.push({
      x: 54 + nextRand(world) * (MINIGAME_WIDTH - 108),
      y: 22 + nextRand(world) * 13,
      life: 0.14 + nextRand(world) * 0.1,
      maxLife: 0.24,
    });
  }

  // Net mesh ripples decay
  if (world.netRippleLeft.intensity > 0) {
    world.netRippleLeft.phase += dt * 26;
    world.netRippleLeft.intensity = Math.max(
      0,
      world.netRippleLeft.intensity - dt * 1.15,
    );
  }
  if (world.netRippleRight.intensity > 0) {
    world.netRippleRight.phase += dt * 26;
    world.netRippleRight.intensity = Math.max(
      0,
      world.netRippleRight.intensity - dt * 1.15,
    );
  }

  // Ball trail decay
  for (let i = world.ball.trail.length - 1; i >= 0; i -= 1) {
    world.ball.trail[i].life -= dt;
    if (world.ball.trail[i].life <= 0) {
      world.ball.trail.splice(i, 1);
    }
  }
}

export function stepMinigameWorld(
  world: MinigameWorld,
  playerInput: MinigameInput,
  rawDt: number,
): StepMinigameResult {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  world.time += dt;
  world.ledScrollPx += dt * (world.goalCelebration ? 68 : 26);

  // Hitstop micro-freeze (preserves tactile kick punch while keeping particles alive)
  if (world.hitstopTimer > 0) {
    world.hitstopTimer = Math.max(0, world.hitstopTimer - dt);
    updateParticlesAndFx(world, dt * 0.35);
    return { scoredBy: null, kickedByPlayer: false, hitstopTriggered: false };
  }

  // Goal celebration phase (~1.15s) -> ball settles inside net, players celebrate, then kickoff reset
  if (world.goalCelebration) {
    world.goalCelebration.timer -= dt;
    const scorerActor =
      world.goalCelebration.scorer === 'player' ? world.player : world.rival;
    scorerActor.celebrateJumpPhase += dt * 15;

    // Gentle deceleration of ball inside net pocket
    const ball = world.ball;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.vx *= Math.max(0, 1 - 6.5 * dt);
    ball.vy *= Math.max(0, 1 - 6.5 * dt);
    ball.vz -= 360 * dt;
    ball.z += ball.vz * dt;
    if (ball.z < 0) {
      ball.z = 0;
      ball.vz *= -0.45;
    }

    // Clamp ball inside the scored net pocket
    if (world.goalCelebration.scorer === 'player') {
      const backX = PITCH_RIGHT + GOAL_DEPTH - BALL_RADIUS - 1;
      if (ball.x > backX) {
        ball.x = backX;
        ball.vx *= -0.35;
        world.netRippleRight.intensity = Math.max(world.netRippleRight.intensity, 0.85);
        world.netRippleRight.impactY = clamp(ball.y, GOAL_TOP + 4, GOAL_BOTTOM - 4);
      }
      ball.y = clamp(ball.y, GOAL_TOP + BALL_RADIUS, GOAL_BOTTOM - BALL_RADIUS);
    } else {
      const backX = PITCH_LEFT - GOAL_DEPTH + BALL_RADIUS + 1;
      if (ball.x < backX) {
        ball.x = backX;
        ball.vx *= -0.35;
        world.netRippleLeft.intensity = Math.max(world.netRippleLeft.intensity, 0.85);
        world.netRippleLeft.impactY = clamp(ball.y, GOAL_TOP + 4, GOAL_BOTTOM - 4);
      }
      ball.y = clamp(ball.y, GOAL_TOP + BALL_RADIUS, GOAL_BOTTOM - BALL_RADIUS);
    }

    // Actors gently coast to stop
    world.player.vx *= Math.max(0, 1 - 6 * dt);
    world.player.vy *= Math.max(0, 1 - 6 * dt);
    world.rival.vx *= Math.max(0, 1 - 6 * dt);
    world.rival.vy *= Math.max(0, 1 - 6 * dt);
    world.player.x = clamp(world.player.x + world.player.vx * dt, PITCH_LEFT + 10, PITCH_RIGHT - 10);
    world.player.y = clamp(world.player.y + world.player.vy * dt, PITCH_TOP + 10, PITCH_BOTTOM - 10);
    world.rival.x = clamp(world.rival.x + world.rival.vx * dt, PITCH_LEFT + 10, PITCH_RIGHT - 10);
    world.rival.y = clamp(world.rival.y + world.rival.vy * dt, PITCH_TOP + 10, PITCH_BOTTOM - 10);

    updateParticlesAndFx(world, dt);

    if (world.goalCelebration.timer <= 0) {
      resetKickoff(world);
    }
    return { scoredBy: null, kickedByPlayer: false, hitstopTriggered: false };
  }

  // 1) Update Player & Rival smooth inertial movement
  updateActorMovement(
    world,
    world.player,
    playerInput.moveX,
    playerInput.moveY,
    dt,
    126,
    740,
    8.2,
  );

  const rivalInput = computeRivalControl(world, dt);
  updateActorMovement(
    world,
    world.rival,
    rivalInput.moveX,
    rivalInput.moveY,
    dt,
    98,
    560,
    7.4,
  );

  // 2) Resolve player <-> rival body separation
  resolveActorSeparation(world.player, world.rival);

  // 3) Handle kicks (with wind-up -> lunge -> strike + 25ms hitstop)
  let kickedByPlayer = false;
  let hitstopTriggered = false;
  if (playerInput.kickPressed) {
    const res = tryActorKick(world, world.player, 'player');
    kickedByPlayer = res.kicked;
    if (res.hitBall) hitstopTriggered = true;
  }
  if (rivalInput.kickPressed && !hitstopTriggered) {
    const res = tryActorKick(world, world.rival, 'rival');
    if (res.hitBall) hitstopTriggered = true;
  }

  // 4) Update Ball 2.5D kinematics
  const ball = world.ball;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // 2.5D vertical bounce & gravity
  ball.vz -= 360 * dt;
  ball.z += ball.vz * dt;
  if (ball.z < 0) {
    ball.z = 0;
    if (Math.abs(ball.vz) > 26) {
      ball.vz *= -0.56;
    } else {
      ball.vz = 0;
    }
  }

  // Turf friction vs air drag
  const drag = ball.z > 0.8 ? 0.55 : 1.95;
  const ballDamp = Math.max(0, 1 - drag * dt);
  ball.vx *= ballDamp;
  ball.vy *= ballDamp;

  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  if (ballSpeed < 3 && ball.z <= 0.1) {
    ball.vx = 0;
    ball.vy = 0;
  }
  ball.spinAngle += ballSpeed * dt * 0.24;

  // Speed afterimage trail when flying fast
  ball.trailTimer -= dt;
  if (ballSpeed > 135 && ball.trailTimer <= 0) {
    ball.trail.push({
      x: ball.x,
      y: ball.y,
      z: ball.z,
      life: 0.14,
      maxLife: 0.14,
    });
    if (ball.trail.length > 6) ball.trail.shift();
    ball.trailTimer = 0.022;
  }

  // 5) Soft arcade dribble / collision with actors
  resolveActorBallDribble(world, world.player, 'player');
  resolveActorBallDribble(world, world.rival, 'rival');

  // 6) Pitch boundaries, goalposts & goal detection
  if (ball.y - BALL_RADIUS < PITCH_TOP) {
    ball.y = PITCH_TOP + BALL_RADIUS;
    ball.vy = Math.abs(ball.vy) * 0.78;
  } else if (ball.y + BALL_RADIUS > PITCH_BOTTOM) {
    ball.y = PITCH_BOTTOM - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * 0.78;
  }

  // Metallic goalposts
  bounceOffPost(world, PITCH_LEFT, GOAL_TOP);
  bounceOffPost(world, PITCH_LEFT, GOAL_BOTTOM);
  bounceOffPost(world, PITCH_RIGHT, GOAL_TOP);
  bounceOffPost(world, PITCH_RIGHT, GOAL_BOTTOM);

  const inGoalMouthY = ball.y > GOAL_TOP + 2 && ball.y < GOAL_BOTTOM - 2;

  let scoredBy: 'player' | 'rival' | null = null;

  if (!inGoalMouthY) {
    if (ball.x - BALL_RADIUS < PITCH_LEFT) {
      ball.x = PITCH_LEFT + BALL_RADIUS;
      ball.vx = Math.abs(ball.vx) * 0.78;
    } else if (ball.x + BALL_RADIUS > PITCH_RIGHT) {
      ball.x = PITCH_RIGHT - BALL_RADIUS;
      ball.vx = -Math.abs(ball.vx) * 0.78;
    }
  } else {
    // Check goal line crossing
    if (ball.x > PITCH_RIGHT + 2) {
      // Player scored in rival's right goal!
      scoredBy = 'player';
      world.playerScore += 1;
      world.goalCelebration = {
        scorer: 'player',
        timer: GOAL_CELEBRATION_DURATION,
        duration: GOAL_CELEBRATION_DURATION,
      };
      world.netRippleRight = {
        intensity: 1,
        impactY: clamp(ball.y, GOAL_TOP + 4, GOAL_BOTTOM - 4),
        phase: 0,
      };
      spawnGoalFireworks(world, 'player');
    } else if (ball.x < PITCH_LEFT - 2) {
      // Rival scored in player's left goal
      scoredBy = 'rival';
      world.rivalScore += 1;
      world.goalCelebration = {
        scorer: 'rival',
        timer: GOAL_CELEBRATION_DURATION,
        duration: GOAL_CELEBRATION_DURATION,
      };
      world.netRippleLeft = {
        intensity: 1,
        impactY: clamp(ball.y, GOAL_TOP + 4, GOAL_BOTTOM - 4),
        phase: 0,
      };
      spawnGoalFireworks(world, 'rival');
    }
  }

  updateParticlesAndFx(world, dt);

  return { scoredBy, kickedByPlayer, hitstopTriggered };
}
