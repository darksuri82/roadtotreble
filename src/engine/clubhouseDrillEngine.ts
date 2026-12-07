import type {
  ClubhouseDirection,
  ClubhouseDrillGrade,
  ClubhouseDrillKind,
} from '../types/clubhouse';
import type { GameState } from '../types/game';
import type { Player, SubPosition } from '../types/player';
import { isPlayerActivelyInjured } from './conditionEngine';

export const DRILL_WIDTH = 480;
export const DRILL_HEIGHT = 260;

export const DRILL_PITCH_LEFT = 32;
export const DRILL_PITCH_RIGHT = 448;
export const DRILL_PITCH_TOP = 38;
export const DRILL_PITCH_BOTTOM = 246;

export const DRILL_DURATION_SECONDS = 20;
export const DRILL_HITSTOP_SECONDS = 0.025;
export const DRILL_ONE_TOUCH_WINDOW_SECONDS = 0.75;
export const RONDO_RESPAWN_DELAY_SECONDS = 0.35;
export const TARGET_RESPAWN_DELAY_SECONDS = 0.4;
export const DRILL_KICK_REACH = 46;
export const DRILL_MAGNET_CAPTURE_RADIUS = 34;
export const DRILL_DRIBBLE_ATTACH_RADIUS = 20;
export const DRILL_POST_KICK_MAGNET_GRACE = 0.18;

export const DRILL_ACTOR_RADIUS = 10;
export const DRILL_BALL_RADIUS = 4.5;

// Rondo zone ellipse
export const RONDO_CENTER_X = 240;
export const RONDO_CENTER_Y = 144;
export const RONDO_RX = 136;
export const RONDO_RY = 86;

// Target Cross & Finish right-side mini goal
export const TARGET_GOAL_X = 434;
export const TARGET_GOAL_DEPTH = 18;
export const TARGET_GOAL_TOP = 84;
export const TARGET_GOAL_BOTTOM = 204;

export const DRILL_GRADE_THRESHOLDS: Record<
  ClubhouseDrillKind,
  { S: number; A: number; B: number }
> = {
  rondo: { S: 1350, A: 900, B: 500 },
  target: { S: 1200, A: 800, B: 450 },
};

export interface DrillInput {
  moveX: number; // -1..1
  moveY: number; // -1..1
  kickPressed: boolean;
}

export interface DrillManagerActor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingX: number;
  facingY: number;
  dir: ClubhouseDirection;
  stepPhase: number;
  idlePhase: number;
  lean: number;
  kickCooldown: number;
  kickAnimTimer: number;
  kickAnimDuration: number;
  kickDirX: number;
  kickDirY: number;
  kickBufferTimer: number;
  dustCooldown: number;
}

export interface DrillNpcActor {
  id: string;
  player: Player | null;
  displayName: string;
  role: 'teammate' | 'defender' | 'crosser';
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  vx: number;
  vy: number;
  dir: ClubhouseDirection;
  animPhase: number;
  kickAnimTimer: number;
  active: boolean;
  bibColor: string | null;
  slotIndex: number;
}

export interface DrillMannequin {
  id: string;
  x: number;
  y: number;
  minY: number;
  maxY: number;
  speed: number;
  direction: 1 | -1;
  active: boolean;
  hitFlashTimer: number;
}

export interface DrillTargetZones {
  goldIsTop: boolean;
  goldTop: number;
  goldBottom: number;
  normalTop: number;
  normalBottom: number;
}

export interface DrillBallTrailPoint {
  x: number;
  y: number;
  z: number;
  life: number;
  maxLife: number;
}

export interface DrillBall {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spinAngle: number;
  owner: 'manager' | 'teammate_return' | 'crosser' | 'loose';
  attachedToManager: boolean;
  receivedByManagerAt: number | null;
  wasOneTouch: boolean;
  lastKickedAt: number;
  shotResolved: boolean;
  crossAge: number;
  trail: DrillBallTrailPoint[];
  trailTimer: number;
}

export interface DrillParticle {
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

export interface DrillImpactRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface DrillSwingArc {
  x: number;
  y: number;
  angle: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface DrillNetRipple {
  intensity: number;
  impactY: number;
  phase: number;
}

export interface DrillFloatingText {
  id: number;
  text: string;
  x: number;
  y: number;
  color: 'emerald' | 'amber' | 'sky' | 'rose';
  life: number;
  maxLife: number;
}

export interface DrillStatsSummary {
  passesCompleted: number;
  oneTouchPerfects: number;
  goalsScored: number;
  goldHits: number;
  mannequinBlocks: number;
  interceptions: number;
  maxCombo: number;
}

export interface ClubhouseDrillWorld {
  kind: ClubhouseDrillKind;
  elapsed: number;
  timeRemaining: number;
  finished: boolean;
  hitstopTimer: number;
  respawnTimer: number;
  score: number;
  combo: number;
  grade: ClubhouseDrillGrade;
  phase2Activated: boolean;
  manager: DrillManagerActor;
  npcs: DrillNpcActor[];
  mannequins: DrillMannequin[];
  activeTargetNpcId: string | null;
  lastCrosserIndex: number;
  targetZones: DrillTargetZones;
  ball: DrillBall;
  particles: DrillParticle[];
  impactRings: DrillImpactRing[];
  swingArcs: DrillSwingArc[];
  netRipple: DrillNetRipple;
  floatingTexts: DrillFloatingText[];
  nextFloatingId: number;
  participantIds: string[];
  stats: DrillStatsSummary;
  rngState: number;
}

export interface DrillStepResult {
  kicked: boolean;
  hitBall: boolean;
  targetHit: 'none' | 'rondo' | 'goal' | 'gold_goal';
  oneTouchPerfect: boolean;
  comboUp: number | null;
  missedOrBlocked: boolean;
  phaseEscalated: boolean;
  justFinished: boolean;
}

const FLANK_POSITIONS = new Set<SubPosition>([
  'LW',
  'RW',
  'LM',
  'RM',
  'LB',
  'RB',
  'LWB',
  'RWB',
]);

function nextRand(world: ClubhouseDrillWorld): number {
  let x = (world.rngState + 0x6d2b79f5) | 0;
  world.rngState = x;
  x = Math.imul(x ^ (x >>> 15), 1 | x);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function facingToClubhouseDir(fx: number, fy: number): ClubhouseDirection {
  if (Math.abs(fx) >= Math.abs(fy)) {
    return fx < 0 ? 'left' : 'right';
  }
  return fy < 0 ? 'up' : 'down';
}

export function evaluateDrillGrade(
  kind: ClubhouseDrillKind,
  score: number,
): ClubhouseDrillGrade {
  const t = DRILL_GRADE_THRESHOLDS[kind];
  if (score >= t.S) return 'S';
  if (score >= t.A) return 'A';
  if (score >= t.B) return 'B';
  return 'C';
}

export function getDrillComboMultiplier(
  kind: ClubhouseDrillKind,
  combo: number,
): number {
  if (combo <= 1) return 1;
  const maxMult = kind === 'rondo' ? 2.5 : 2.0;
  const raw = 1 + (combo - 1) * 0.25;
  return Math.min(maxMult, Math.round(raw * 100) / 100);
}

/**
 * Extracts up to 5 healthy real squad participants for outdoor training drills:
 * Priority: Focused Dev -> Individual Roles / Focal Point -> Healthy Starters (outfield first) -> Healthy Bench.
 * Actively injured players are ALWAYS excluded.
 */
export function pickDrillParticipants(state: GameState): Player[] {
  const condMap = state.season?.playerConditions;
  const isHealthy = (p: Player | null | undefined): p is Player =>
    Boolean(p) && !isPlayerActivelyInjured(condMap?.[p!.id]);

  const healthyStarters = state.starters.filter(isHealthy);
  const healthyBench = state.bench.filter(isHealthy);
  const allHealthy = [...healthyStarters, ...healthyBench];
  const byId = new Map<string, Player>(allHealthy.map((p) => [p.id, p]));

  const picked: Player[] = [];
  const used = new Set<string>();
  const tryAdd = (p: Player | undefined) => {
    if (!p || used.has(p.id) || picked.length >= 5) return;
    used.add(p.id);
    picked.push(p);
  };

  // 1) Focused development players
  for (const id of state.season?.focusedDevelopmentPlayerIds ?? []) {
    tryAdd(byId.get(id));
  }

  // 2) Individual tactical role & offensive focal point players
  for (const r of state.playerTactics?.individualRoles ?? []) {
    tryAdd(byId.get(r.playerId));
  }
  if (state.playerTactics?.focalPoint) {
    tryAdd(byId.get(state.playerTactics.focalPoint.playerId));
  }

  // 3) Healthy starters (outfield players first, GK last)
  for (const p of healthyStarters) {
    if (p.position !== 'GK') tryAdd(p);
  }
  // 4) Healthy bench (outfield players first)
  for (const p of healthyBench) {
    if (p.position !== 'GK') tryAdd(p);
  }
  // 5) GK fallback if squad is heavily injured
  for (const p of allHealthy) {
    tryAdd(p);
  }

  return picked;
}

function isFlankPlayer(p: Player): boolean {
  return (
    p.mainPositions.some((pos) => FLANK_POSITIONS.has(pos)) ||
    p.secondaryPositions.some((pos) => FLANK_POSITIONS.has(pos))
  );
}

function pushFloatingText(
  world: ClubhouseDrillWorld,
  text: string,
  x: number,
  y: number,
  color: DrillFloatingText['color'],
  duration = 0.95,
): void {
  world.floatingTexts.push({
    id: world.nextFloatingId,
    text,
    x: clamp(x, 48, DRILL_WIDTH - 48),
    y: clamp(y, 26, DRILL_HEIGHT - 20),
    color,
    life: duration,
    maxLife: duration,
  });
  world.nextFloatingId += 1;
  if (world.floatingTexts.length > 8) {
    world.floatingTexts.shift();
  }
}

function spawnDust(
  world: ClubhouseDrillWorld,
  x: number,
  y: number,
  dirX: number,
  dirY: number,
  count: number,
): void {
  const colors = ['#4ade80', '#86efac', '#d6d3d1', '#15803d'];
  for (let i = 0; i < count; i += 1) {
    const spread = (nextRand(world) - 0.5) * 1.4;
    const angle = Math.atan2(-dirY, -dirX) + spread;
    const spd = 16 + nextRand(world) * 28;
    world.particles.push({
      x: x + (nextRand(world) - 0.5) * 5,
      y: y + (nextRand(world) - 0.5) * 3,
      z: 1,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd * 0.65,
      vz: 26 + nextRand(world) * 32,
      size: nextRand(world) > 0.55 ? 2 : 1,
      color: colors[Math.floor(nextRand(world) * colors.length)],
      life: 0.22 + nextRand(world) * 0.16,
      maxLife: 0.38,
      gravity: 195,
    });
  }
}

function spawnSparks(
  world: ClubhouseDrillWorld,
  x: number,
  y: number,
  z: number,
  dirX: number,
  dirY: number,
  colorMain: string,
  count = 9,
): void {
  world.impactRings.push({
    x,
    y: y - z * 0.65,
    radius: 3,
    maxRadius: 20,
    color: colorMain,
    life: 0.22,
    maxLife: 0.22,
  });

  const palette = ['#ffffff', '#fef08a', colorMain, '#38bdf8'];
  for (let i = 0; i < count; i += 1) {
    const angle = Math.atan2(dirY, dirX) + (nextRand(world) - 0.5) * 2.2;
    const spd = 48 + nextRand(world) * 85;
    world.particles.push({
      x,
      y,
      z: Math.max(2, z),
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd,
      vz: 38 + nextRand(world) * 65,
      size: i % 3 === 0 ? 2 : 1,
      color: palette[i % palette.length],
      life: 0.24 + nextRand(world) * 0.18,
      maxLife: 0.42,
      gravity: 210,
    });
  }
}

function spawnGoldFireworks(
  world: ClubhouseDrillWorld,
  x: number,
  y: number,
): void {
  const palette = ['#fbbf24', '#fef08a', '#ffffff', '#34d399', '#f59e0b'];
  world.impactRings.push({
    x,
    y,
    radius: 4,
    maxRadius: 30,
    color: '#fbbf24',
    life: 0.32,
    maxLife: 0.32,
  });
  for (let i = 0; i < 22; i += 1) {
    const angle = nextRand(world) * Math.PI * 2;
    const spd = 42 + nextRand(world) * 105;
    world.particles.push({
      x: x + (nextRand(world) - 0.5) * 8,
      y: y + (nextRand(world) - 0.5) * 14,
      z: 4 + nextRand(world) * 8,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd * 0.75,
      vz: 65 + nextRand(world) * 85,
      size: nextRand(world) > 0.35 ? 2 : 1,
      color: palette[Math.floor(nextRand(world) * palette.length)],
      life: 0.45 + nextRand(world) * 0.35,
      maxLife: 0.8,
      gravity: 175,
    });
  }
}

function buildTargetZones(goldIsTop: boolean): DrillTargetZones {
  if (goldIsTop) {
    return {
      goldIsTop: true,
      goldTop: TARGET_GOAL_TOP + 3,
      goldBottom: TARGET_GOAL_TOP + 35,
      normalTop: TARGET_GOAL_TOP + 44,
      normalBottom: TARGET_GOAL_BOTTOM - 22,
    };
  }
  return {
    goldIsTop: false,
    goldTop: TARGET_GOAL_BOTTOM - 35,
    goldBottom: TARGET_GOAL_BOTTOM - 3,
    normalTop: TARGET_GOAL_TOP + 22,
    normalBottom: TARGET_GOAL_BOTTOM - 44,
  };
}

function pickNextRondoTarget(world: ClubhouseDrillWorld, excludeId: string | null): string | null {
  const mates = world.npcs.filter(
    (n) => n.role === 'teammate' && n.active && n.id !== excludeId,
  );
  if (mates.length === 0) return excludeId;
  const idx = Math.floor(nextRand(world) * mates.length);
  return mates[idx]?.id ?? mates[0].id;
}

function launchTargetCross(world: ClubhouseDrillWorld): void {
  const crossers = world.npcs.filter((n) => n.role === 'crosser' && n.active);
  if (crossers.length === 0) return;
  world.lastCrosserIndex = (world.lastCrosserIndex + 1) % crossers.length;
  const crosser = crossers[world.lastCrosserIndex];
  crosser.kickAnimTimer = 0.24;

  // Aim cross into an inviting volley/finish pocket near the manager
  const aimX = clamp(
    world.manager.x + 18 + (nextRand(world) - 0.5) * 34,
    205,
    292,
  );
  const aimY = clamp(
    144 + (nextRand(world) - 0.5) * 48,
    110,
    182,
  );
  const dx = aimX - crosser.x;
  const dy = aimY - crosser.y;
  const dist = Math.hypot(dx, dy) || 1;
  const speed = 116 + nextRand(world) * 20;

  world.ball.x = crosser.x + (dx / dist) * 10;
  world.ball.y = crosser.y + (dy / dist) * 10;
  world.ball.z = 4;
  world.ball.vx = (dx / dist) * speed;
  world.ball.vy = (dy / dist) * speed;
  world.ball.vz = 48 + nextRand(world) * 18;
  world.ball.owner = 'crosser';
  world.ball.attachedToManager = false;
  world.ball.receivedByManagerAt = null;
  world.ball.wasOneTouch = false;
  world.ball.shotResolved = false;
  world.ball.crossAge = 0;
  world.ball.trail = [];

  spawnSparks(world, world.ball.x, world.ball.y, 4, dx / dist, dy / dist, '#38bdf8', 5);
}

function respawnRondoBall(world: ClubhouseDrillWorld): void {
  // Nudge defenders back slightly so they cannot spawn-camp immediately
  for (const def of world.npcs) {
    if (def.role !== 'defender' || !def.active) continue;
    const dx = def.x - world.manager.x;
    const dy = def.y - world.manager.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 54) {
      const ang = dist > 0.1 ? Math.atan2(dy, dx) : def.slotIndex === 0 ? -2.3 : 0.8;
      def.x = clamp(world.manager.x + Math.cos(ang) * 60, RONDO_CENTER_X - 96, RONDO_CENTER_X + 96);
      def.y = clamp(world.manager.y + Math.sin(ang) * 52, RONDO_CENTER_Y - 56, RONDO_CENTER_Y + 56);
    }
  }

  world.ball.x = world.manager.x + world.manager.facingX * 11;
  world.ball.y = world.manager.y + world.manager.facingY * 8;
  world.ball.z = 11;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 18;
  world.ball.owner = 'manager';
  world.ball.attachedToManager = false;
  world.ball.receivedByManagerAt = world.elapsed;
  world.ball.wasOneTouch = false;
  world.ball.shotResolved = false;
  world.ball.trail = [];
  if (!world.activeTargetNpcId) {
    world.activeTargetNpcId = pickNextRondoTarget(world, null);
  }
}

export function createClubhouseDrillWorld(
  kind: ClubhouseDrillKind,
  state: GameState,
  seed = 0x20261206,
): ClubhouseDrillWorld {
  const participants = pickDrillParticipants(state);
  const participantIds = participants.map((p) => p.id);

  const npcs: DrillNpcActor[] = [];
  const mannequins: DrillMannequin[] = [];

  if (kind === 'rondo') {
    const stations: ReadonlyArray<{
      x: number;
      y: number;
      dir: ClubhouseDirection;
      fallback: string;
    }> = [
      { x: RONDO_CENTER_X, y: RONDO_CENTER_Y - RONDO_RY + 2, dir: 'down', fallback: '훈련생 A' },
      { x: RONDO_CENTER_X + RONDO_RX - 6, y: RONDO_CENTER_Y, dir: 'left', fallback: '훈련생 B' },
      { x: RONDO_CENTER_X, y: RONDO_CENTER_Y + RONDO_RY - 2, dir: 'up', fallback: '훈련생 C' },
      { x: RONDO_CENTER_X - RONDO_RX + 6, y: RONDO_CENTER_Y, dir: 'right', fallback: '훈련생 D' },
    ];

    for (let i = 0; i < stations.length; i += 1) {
      const st = stations[i];
      const p = participants[i] ?? null;
      npcs.push({
        id: `rondo_mate_${i}`,
        player: p,
        displayName: p?.name ?? st.fallback,
        role: 'teammate',
        x: st.x,
        y: st.y,
        homeX: st.x,
        homeY: st.y,
        vx: 0,
        vy: 0,
        dir: st.dir,
        animPhase: i * 1.1,
        kickAnimTimer: 0,
        active: true,
        bibColor: null,
        slotIndex: i,
      });
    }

    // Pressing Defender 1 (active immediately, fluorescent yellow bib)
    const def1Player = participants[4] ?? null;
    npcs.push({
      id: 'rondo_def_0',
      player: def1Player,
      displayName: def1Player ? `${def1Player.name} (압박)` : '압박 수비 1',
      role: 'defender',
      x: RONDO_CENTER_X - 58,
      y: RONDO_CENTER_Y - 38,
      homeX: RONDO_CENTER_X - 58,
      homeY: RONDO_CENTER_Y - 38,
      vx: 0,
      vy: 0,
      dir: 'right',
      animPhase: 0,
      kickAnimTimer: 0,
      active: true,
      bibColor: '#facc15',
      slotIndex: 0,
    });

    // Pressing Defender 2 (activates at 10s remaining, fluorescent orange bib)
    npcs.push({
      id: 'rondo_def_1',
      player: null,
      displayName: '압박 수비 2',
      role: 'defender',
      x: RONDO_CENTER_X + 64,
      y: RONDO_CENTER_Y + 42,
      homeX: RONDO_CENTER_X + 64,
      homeY: RONDO_CENTER_Y + 42,
      vx: 0,
      vy: 0,
      dir: 'left',
      animPhase: 1.5,
      kickAnimTimer: 0,
      active: false,
      bibColor: '#fb923c',
      slotIndex: 1,
    });
  } else {
    // Target Cross & Finish: prioritize wingers/fullbacks for top & bottom crossers
    const condMap = state.season?.playerConditions;
    const healthyAll = [...state.starters, ...state.bench].filter(
      (p): p is Player => p !== null && !isPlayerActivelyInjured(condMap?.[p.id]),
    );
    const flankPool = [
      ...participants.filter(isFlankPlayer),
      ...healthyAll.filter(
        (p) => isFlankPlayer(p) && !participants.some((x) => x.id === p.id),
      ),
      ...participants,
    ];
    const uniqueCrossers: Player[] = [];
    for (const p of flankPool) {
      if (!uniqueCrossers.some((x) => x.id === p.id)) {
        uniqueCrossers.push(p);
      }
      if (uniqueCrossers.length >= 2) break;
    }

    const topCrosser = uniqueCrossers[0] ?? null;
    const botCrosser = uniqueCrossers[1] ?? null;
    npcs.push(
      {
        id: 'target_crosser_0',
        player: topCrosser,
        displayName: topCrosser?.name ?? '측면 크로서 A',
        role: 'crosser',
        x: 132,
        y: 54,
        homeX: 132,
        homeY: 54,
        vx: 0,
        vy: 0,
        dir: 'down',
        animPhase: 0,
        kickAnimTimer: 0,
        active: true,
        bibColor: null,
        slotIndex: 0,
      },
      {
        id: 'target_crosser_1',
        player: botCrosser,
        displayName: botCrosser?.name ?? '측면 크로서 B',
        role: 'crosser',
        x: 132,
        y: 232,
        homeX: 132,
        homeY: 232,
        vx: 0,
        vy: 0,
        dir: 'up',
        animPhase: 1.4,
        kickAnimTimer: 0,
        active: true,
        bibColor: null,
        slotIndex: 1,
      },
    );

    // 2 training mannequins (2nd activates at 10s remaining)
    mannequins.push(
      {
        id: 'mannequin_0',
        x: 376,
        y: 124,
        minY: 96,
        maxY: 192,
        speed: 44,
        direction: 1,
        active: true,
        hitFlashTimer: 0,
      },
      {
        id: 'mannequin_1',
        x: 334,
        y: 174,
        minY: 102,
        maxY: 186,
        speed: 36,
        direction: -1,
        active: false,
        hitFlashTimer: 0,
      },
    );
  }

  const startX = kind === 'rondo' ? RONDO_CENTER_X : 230;
  const startY = kind === 'rondo' ? RONDO_CENTER_Y : 144;

  const world: ClubhouseDrillWorld = {
    kind,
    elapsed: 0,
    timeRemaining: DRILL_DURATION_SECONDS,
    finished: false,
    hitstopTimer: 0,
    respawnTimer: 0,
    score: 0,
    combo: 0,
    grade: 'C',
    phase2Activated: false,
    manager: {
      x: startX,
      y: startY,
      vx: 0,
      vy: 0,
      facingX: 1,
      facingY: 0,
      dir: 'right',
      stepPhase: 0,
      idlePhase: 0,
      lean: 0,
      kickCooldown: 0,
      kickAnimTimer: 0,
      kickAnimDuration: 0.2,
      kickDirX: 1,
      kickDirY: 0,
      kickBufferTimer: 0,
      dustCooldown: 0,
    },
    npcs,
    mannequins,
    activeTargetNpcId: kind === 'rondo' ? 'rondo_mate_1' : null,
    lastCrosserIndex: 1,
    targetZones: buildTargetZones((seed & 1) === 0),
    ball: {
      x: startX + 12,
      y: startY,
      z: 8,
      vx: 0,
      vy: 0,
      vz: 12,
      spinAngle: 0,
      owner: kind === 'rondo' ? 'manager' : 'crosser',
      attachedToManager: false,
      receivedByManagerAt: kind === 'rondo' ? 0 : null,
      wasOneTouch: false,
      lastKickedAt: -10,
      shotResolved: false,
      crossAge: 0,
      trail: [],
      trailTimer: 0,
    },
    particles: [],
    impactRings: [],
    swingArcs: [],
    netRipple: { intensity: 0, impactY: 144, phase: 0 },
    floatingTexts: [],
    nextFloatingId: 1,
    participantIds,
    stats: {
      passesCompleted: 0,
      oneTouchPerfects: 0,
      goalsScored: 0,
      goldHits: 0,
      mannequinBlocks: 0,
      interceptions: 0,
      maxCombo: 0,
    },
    rngState: seed | 0,
  };

  if (kind === 'target') {
    launchTargetCross(world);
  }

  return world;
}

function updateManager(
  world: ClubhouseDrillWorld,
  input: DrillInput,
  dt: number,
): void {
  const m = world.manager;
  let ix = input.moveX;
  let iy = input.moveY;
  const len = Math.hypot(ix, iy);
  if (len > 1) {
    ix /= len;
    iy /= len;
  }

  if (m.kickCooldown > 0) m.kickCooldown = Math.max(0, m.kickCooldown - dt);
  if (m.kickAnimTimer > 0) m.kickAnimTimer = Math.max(0, m.kickAnimTimer - dt);
  if (m.dustCooldown > 0) m.dustCooldown = Math.max(0, m.dustCooldown - dt);
  if (m.kickBufferTimer > 0) {
    m.kickBufferTimer = Math.max(0, m.kickBufferTimer - dt);
  }
  if (input.kickPressed) {
    m.kickBufferTimer = 0.13;
  }

  const maxSpeed = 152;
  const accel = 940;
  const friction = 9.0;
  const prevSpeed = Math.hypot(m.vx, m.vy);

  if (len > 0.05) {
    const dot =
      prevSpeed > 15
        ? (m.vx * ix + m.vy * iy) / (prevSpeed * Math.min(1, len))
        : 1;
    const turnBoost = dot < -0.2 ? 1.55 : dot < 0.3 ? 1.2 : 1.0;
    m.vx += ix * accel * turnBoost * dt;
    m.vy += iy * accel * turnBoost * dt;

    if (dot < -0.25 && prevSpeed > 55 && m.dustCooldown <= 0) {
      spawnDust(world, m.x, m.y + 2, ix, iy, 3);
      m.dustCooldown = 0.15;
    }

    m.facingX = ix;
    m.facingY = iy;
    m.dir = facingToClubhouseDir(ix, iy);
  } else {
    const damp = Math.max(0, 1 - friction * dt);
    m.vx *= damp;
    m.vy *= damp;
    if (Math.hypot(m.vx, m.vy) < 2) {
      m.vx = 0;
      m.vy = 0;
    }
  }

  const curSpeed = Math.hypot(m.vx, m.vy);
  const softCap = m.kickAnimTimer > 0.08 ? maxSpeed * 1.15 : maxSpeed;
  if (curSpeed > softCap) {
    const scale = softCap / curSpeed;
    m.vx *= scale;
    m.vy *= scale;
  }

  m.x += m.vx * dt;
  m.y += m.vy * dt;

  // Confine manager to active drill movement bounds
  if (world.kind === 'rondo') {
    const dx = (m.x - RONDO_CENTER_X) / (RONDO_RX - 14);
    const dy = (m.y - RONDO_CENTER_Y) / (RONDO_RY - 12);
    const ell = Math.hypot(dx, dy);
    if (ell > 1) {
      m.x = RONDO_CENTER_X + (dx / ell) * (RONDO_RX - 14);
      m.y = RONDO_CENTER_Y + (dy / ell) * (RONDO_RY - 12);
    }
  } else {
    m.x = clamp(m.x, 126, 326);
    m.y = clamp(m.y, 68, 220);
  }

  const speed = Math.hypot(m.vx, m.vy);
  m.idlePhase += dt * 4.0;
  if (speed > 8) {
    m.stepPhase += speed * dt * 0.18;
  }
  const targetLean = clamp(m.vx / maxSpeed, -1, 1);
  m.lean += (targetLean - m.lean) * Math.min(1, dt * 14);
}

function tryManagerKick(
  world: ClubhouseDrillWorld,
  hasMoveInput: boolean,
): { kicked: boolean; hitBall: boolean } {
  const m = world.manager;
  if (m.kickCooldown > 0 || m.kickBufferTimer <= 0) {
    return { kicked: false, hitBall: false };
  }

  const ball = world.ball;
  const dx = ball.x - m.x;
  const dy = ball.y - m.y;
  const dist = Math.hypot(dx, dy);
  const kickReach = DRILL_KICK_REACH;

  // If ball is not yet in reach and kick was only buffered, allow waiting a moment
  const canHitBall =
    world.respawnTimer <= 0 &&
    (ball.attachedToManager || (dist <= kickReach && ball.z < 26));
  if (!canHitBall && m.kickBufferTimer > 0.04) {
    return { kicked: false, hitBall: false };
  }

  m.kickBufferTimer = 0;
  m.kickCooldown = 0.24;
  m.kickAnimTimer = m.kickAnimDuration;

  const faceLen = Math.hypot(m.facingX, m.facingY) || 1;
  let fx = m.facingX / faceLen;
  let fy = m.facingY / faceLen;
  let smartAimApplied = false;

  if (world.kind === 'target' && fx >= -0.55) {
    const goalMinY = TARGET_GOAL_TOP + 8;
    const goalMaxY = TARGET_GOAL_BOTTOM - 8;
    const goalMidY = (goalMinY + goalMaxY) * 0.5;
    const goalHalf = (goalMaxY - goalMinY) * 0.5;
    const goldCenterY =
      (world.targetZones.goldTop + world.targetZones.goldBottom) * 0.5;

    let mappedY: number;
    if (!hasMoveInput || Math.abs(fy) < 0.15) {
      mappedY = goalMidY + (goldCenterY - goalMidY) * 0.72;
    } else {
      mappedY = clamp(goalMidY + clamp(fy, -1, 1) * goalHalf, goalMinY, goalMaxY);
      const aimedGoldHalf =
        (world.targetZones.goldIsTop && fy < -0.1) ||
        (!world.targetZones.goldIsTop && fy > 0.1);
      if (aimedGoldHalf) {
        mappedY = mappedY * 0.65 + goldCenterY * 0.35;
      }
    }

    const originX = canHitBall ? ball.x : m.x;
    const originY = canHitBall ? ball.y : m.y;
    const gx = TARGET_GOAL_X + 10 - originX;
    const gy = mappedY - originY;
    const gLen = Math.hypot(gx, gy) || 1;
    fx = gx / gLen;
    fy = gy / gLen;
    smartAimApplied = true;
  }

  m.kickDirX = fx;
  m.kickDirY = fy;
  m.dir = facingToClubhouseDir(fx, fy);
  m.vx += fx * 34;
  m.vy += fy * 34;

  world.swingArcs.push({
    x: m.x + fx * 11,
    y: m.y + fy * 7 - 2,
    angle: Math.atan2(fy, fx),
    color: '#fef08a',
    life: 0.14,
    maxLife: 0.14,
  });
  spawnDust(world, m.x - fx * 3, m.y + 2, fx, fy, 2);

  if (!canHitBall) {
    return { kicked: true, hitBall: false };
  }

  let shotX = fx;
  let shotY = fy;

  if (world.kind === 'rondo') {
    // Wide-cone auto-aim toward active target (dot >= 0.25 or stationary kick),
    // plus hemisphere fallback toward the nearest open teammate in the aimed half
    const targetNpc = world.npcs.find(
      (n) =>
        n.id === world.activeTargetNpcId && n.role === 'teammate' && n.active,
    );
    let assisted = false;
    if (targetNpc) {
      const tx = targetNpc.x - ball.x;
      const ty = targetNpc.y - ball.y;
      const tLen = Math.hypot(tx, ty) || 1;
      const ux = tx / tLen;
      const uy = ty / tLen;
      const dot = fx * ux + fy * uy;
      if (!hasMoveInput || dot >= 0.25) {
        shotX = ux * 0.92 + fx * 0.08;
        shotY = uy * 0.92 + fy * 0.08;
        const sl = Math.hypot(shotX, shotY) || 1;
        shotX /= sl;
        shotY /= sl;
        assisted = true;
      }
    }

    if (!assisted && hasMoveInput) {
      let bestMate: DrillNpcActor | null = null;
      let bestDot = 0.05;
      for (const mate of world.npcs) {
        if (mate.role !== 'teammate' || !mate.active) continue;
        const mx = mate.x - ball.x;
        const my = mate.y - ball.y;
        const mLen = Math.hypot(mx, my) || 1;
        const mDot = (fx * mx + fy * my) / mLen;
        if (mDot > bestDot) {
          bestDot = mDot;
          bestMate = mate;
        }
      }
      if (bestMate) {
        const mx = bestMate.x - ball.x;
        const my = bestMate.y - ball.y;
        const mLen = Math.hypot(mx, my) || 1;
        shotX = (mx / mLen) * 0.78 + fx * 0.22;
        shotY = (my / mLen) * 0.78 + fy * 0.22;
        const sl = Math.hypot(shotX, shotY) || 1;
        shotX /= sl;
        shotY /= sl;
      }
    }

    const receivedAt = ball.receivedByManagerAt;
    const isOneTouch =
      receivedAt === null ||
      world.elapsed - receivedAt <= DRILL_ONE_TOUCH_WINDOW_SECONDS;

    const passSpeed = 320;
    ball.vx = shotX * passSpeed;
    ball.vy = shotY * passSpeed;
    ball.vz = 48 + nextRand(world) * 16;
    ball.z = Math.max(ball.z, 2);
    ball.owner = 'manager';
    ball.attachedToManager = false;
    ball.wasOneTouch = isOneTouch;
    ball.lastKickedAt = world.elapsed;
    ball.receivedByManagerAt = null;
  } else {
    // Target Cross & Finish: smart goal-mouth shot (unless aiming cleanly backwards)
    if (!smartAimApplied) {
      const bx = dist > 0.001 ? dx / dist : fx;
      const by = dist > 0.001 ? dy / dist : fy;
      shotX = fx * 0.8 + bx * 0.2;
      shotY = fy * 0.84 + by * 0.16;
      const sl = Math.hypot(shotX, shotY) || 1;
      shotX /= sl;
      shotY /= sl;
    }

    const shotSpeed = 358;
    ball.vx = shotX * shotSpeed;
    ball.vy = shotY * shotSpeed;
    ball.vz = 72 + nextRand(world) * 24;
    ball.z = Math.max(ball.z, 3);
    ball.owner = 'manager';
    ball.attachedToManager = false;
    ball.shotResolved = false;
    ball.lastKickedAt = world.elapsed;
    ball.receivedByManagerAt = null;
  }

  world.hitstopTimer = DRILL_HITSTOP_SECONDS;
  spawnSparks(world, ball.x, ball.y, ball.z, shotX, shotY, '#34d399', 9);
  return { kicked: true, hitBall: true };
}

function resolveManagerBallDribble(world: ClubhouseDrillWorld, dt: number): void {
  if (world.respawnTimer > 0) {
    world.ball.attachedToManager = false;
    return;
  }
  const m = world.manager;
  const ball = world.ball;
  // Don't re-stick right after manager kicks it
  if (
    ball.owner === 'manager' &&
    world.elapsed - ball.lastKickedAt < DRILL_POST_KICK_MAGNET_GRACE
  ) {
    ball.attachedToManager = false;
    return;
  }
  if (ball.z >= 26) {
    ball.attachedToManager = false;
    return;
  }

  const faceLen = Math.hypot(m.facingX, m.facingY) || 1;
  const fx = m.facingX / faceLen;
  const fy = m.facingY / faceLen;
  const anchorX = m.x + fx * 11;
  const anchorY = m.y + fy * 8;

  const dist = Math.hypot(ball.x - m.x, ball.y - m.y);
  if (dist <= DRILL_DRIBBLE_ATTACH_RADIUS) {
    ball.attachedToManager = true;
    if (ball.receivedByManagerAt === null) {
      ball.receivedByManagerAt = world.elapsed;
    }
    if (world.kind === 'rondo') {
      ball.owner = 'manager';
    }

    const stepScale = Math.max(dt, 0.008);
    const attachAlpha = 1 - Math.exp(-26 * stepScale);
    ball.x += (anchorX - ball.x) * attachAlpha;
    ball.y += (anchorY - ball.y) * attachAlpha;
    ball.vx = m.vx * 0.94;
    ball.vy = m.vy * 0.94;
    if (ball.z > 2) {
      ball.z = Math.max(1.5, ball.z * Math.max(0, 1 - 12 * stepScale));
    }
    if (ball.vz > 0) {
      ball.vz *= Math.max(0, 1 - 14 * stepScale);
    }
    return;
  }

  if (dist <= DRILL_MAGNET_CAPTURE_RADIUS) {
    ball.attachedToManager = false;
    const adx = anchorX - ball.x;
    const ady = anchorY - ball.y;
    const aDist = Math.hypot(adx, ady) || 1;
    const ux = adx / aDist;
    const uy = ady / aDist;
    const closeness = clamp(
      1 -
        (dist - DRILL_DRIBBLE_ATTACH_RADIUS) /
          Math.max(1, DRILL_MAGNET_CAPTURE_RADIUS - DRILL_DRIBBLE_ATTACH_RADIUS),
      0,
      1,
    );

    const stepScale = Math.max(dt, 0.008);
    const nudgeDist = Math.min(aDist, (55 + closeness * 85) * stepScale);
    ball.x += ux * nudgeDist;
    ball.y += uy * nudgeDist;

    const pullAccel = 520 + closeness * 460;
    ball.vx += ux * pullAccel * stepScale;
    ball.vy += uy * pullAccel * stepScale;

    const radialVel = ball.vx * ux + ball.vy * uy;
    const tanVx = ball.vx - ux * radialVel;
    const tanVy = ball.vy - uy * radialVel;
    const tanDamp = Math.max(0, 1 - (7 + closeness * 5) * stepScale);
    ball.vx = ux * radialVel + tanVx * tanDamp;
    ball.vy = uy * radialVel + tanVy * tanDamp;
    return;
  }

  ball.attachedToManager = false;
}

function updateFx(world: ClubhouseDrillWorld, dt: number): void {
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

  for (let i = world.swingArcs.length - 1; i >= 0; i -= 1) {
    world.swingArcs[i].life -= dt;
    if (world.swingArcs[i].life <= 0) {
      world.swingArcs.splice(i, 1);
    }
  }

  for (let i = world.floatingTexts.length - 1; i >= 0; i -= 1) {
    const ft = world.floatingTexts[i];
    ft.life -= dt;
    ft.y -= 18 * dt;
    if (ft.life <= 0) {
      world.floatingTexts.splice(i, 1);
    }
  }

  for (let i = world.ball.trail.length - 1; i >= 0; i -= 1) {
    world.ball.trail[i].life -= dt;
    if (world.ball.trail[i].life <= 0) {
      world.ball.trail.splice(i, 1);
    }
  }

  if (world.netRipple.intensity > 0) {
    world.netRipple.phase += dt * 28;
    world.netRipple.intensity = Math.max(
      0,
      world.netRipple.intensity - dt * 1.25,
    );
  }
}

function updateRondoNpcs(
  world: ClubhouseDrillWorld,
  dt: number,
): {
  targetHit: boolean;
  oneTouchPerfect: boolean;
  comboUp: number | null;
  intercepted: boolean;
} {
  let targetHit = false;
  let oneTouchPerfect = false;
  let comboUp: number | null = null;
  let intercepted = false;

  const ball = world.ball;
  const activeTarget = world.npcs.find(
    (n) => n.id === world.activeTargetNpcId,
  );

  for (const npc of world.npcs) {
    if (!npc.active) continue;
    if (npc.kickAnimTimer > 0) {
      npc.kickAnimTimer = Math.max(0, npc.kickAnimTimer - dt);
    }

    if (npc.role === 'teammate') {
      npc.animPhase += dt * 3.4;
      npc.dir = facingToClubhouseDir(ball.x - npc.x, ball.y - npc.y);

      // Check ball reception when manager passes to teammate
      if (
        world.respawnTimer <= 0 &&
        ball.owner === 'manager' &&
        world.elapsed - ball.lastKickedAt > 0.04
      ) {
        const d = Math.hypot(ball.x - npc.x, ball.y - npc.y);
        if (d <= 32) {
          npc.kickAnimTimer = 0.22;
          if (npc.id === world.activeTargetNpcId) {
            // Scored target pass!
            targetHit = true;
            world.combo += 1;
            if (world.combo > world.stats.maxCombo) {
              world.stats.maxCombo = world.combo;
            }
            world.stats.passesCompleted += 1;
            const mult = getDrillComboMultiplier('rondo', world.combo);
            const basePts = Math.round(100 * mult);
            let totalPts = basePts;
            if (ball.wasOneTouch) {
              oneTouchPerfect = true;
              world.stats.oneTouchPerfects += 1;
              totalPts += 50;
              pushFloatingText(
                world,
                `⚡ 원터치 퍼펙트 (+50)`,
                npc.x,
                npc.y - 24,
                'amber',
                1.05,
              );
            } else {
              pushFloatingText(
                world,
                `+${totalPts}${mult > 1 ? ` (x${mult.toFixed(2).replace(/\.00$/, '')})` : ''}`,
                npc.x,
                npc.y - 20,
                'emerald',
                0.85,
              );
            }
            world.score += totalPts;
            world.grade = evaluateDrillGrade('rondo', world.score);
            if (world.combo >= 2) {
              comboUp = world.combo;
            }
            world.hitstopTimer = DRILL_HITSTOP_SECONDS;
            spawnSparks(
              world,
              npc.x,
              npc.y,
              4,
              world.manager.x - npc.x,
              world.manager.y - npc.y,
              ball.wasOneTouch ? '#fbbf24' : '#34d399',
              11,
            );

            // Immediately switch to a different teammate & return pass smoothly to manager
            world.activeTargetNpcId = pickNextRondoTarget(world, npc.id);
          }

          // Clean return pass toward manager
          const rx = world.manager.x + world.manager.vx * 0.14 - npc.x;
          const ry = world.manager.y + world.manager.vy * 0.14 - npc.y;
          const rLen = Math.hypot(rx, ry) || 1;
          const returnSpeed = 205;
          ball.x = npc.x + (rx / rLen) * 14;
          ball.y = npc.y + (ry / rLen) * 14;
          ball.vx = (rx / rLen) * returnSpeed;
          ball.vy = (ry / rLen) * returnSpeed;
          ball.vz = 30;
          ball.z = 2;
          ball.owner = 'teammate_return';
          ball.attachedToManager = false;
          ball.wasOneTouch = false;
          ball.receivedByManagerAt = null;
        }
      }
      continue;
    }

    if (npc.role === 'defender') {
      // Defender 0 pressures pass lane / ball; Defender 1 tracks manager closely
      let goalX = ball.x;
      let goalY = ball.y;
      if (npc.slotIndex === 0 && activeTarget && ball.owner === 'manager') {
        goalX = ball.x * 0.62 + activeTarget.x * 0.38;
        goalY = ball.y * 0.62 + activeTarget.y * 0.38;
      } else if (npc.slotIndex === 1) {
        goalX = world.manager.x * 0.55 + ball.x * 0.45;
        goalY = world.manager.y * 0.55 + ball.y * 0.45;
      }

      const dx = goalX - npc.x;
      const dy = goalY - npc.y;
      const dist = Math.hypot(dx, dy);
      const speed = npc.slotIndex === 0 ? 62 : 54;
      if (dist > 3) {
        npc.vx = (dx / dist) * speed;
        npc.vy = (dy / dist) * speed;
        npc.x += npc.vx * dt;
        npc.y += npc.vy * dt;
        npc.dir = facingToClubhouseDir(npc.vx, npc.vy);
        npc.animPhase += dt * 7.5;
      } else {
        npc.vx = 0;
        npc.vy = 0;
      }

      // Keep defender inside rondo interior
      const ex = (npc.x - RONDO_CENTER_X) / (RONDO_RX - 22);
      const ey = (npc.y - RONDO_CENTER_Y) / (RONDO_RY - 18);
      const ell = Math.hypot(ex, ey);
      if (ell > 1) {
        npc.x = RONDO_CENTER_X + (ex / ell) * (RONDO_RX - 22);
        npc.y = RONDO_CENTER_Y + (ey / ell) * (RONDO_RY - 18);
      }

      // Interception check (small grace right after kick so defender doesn't block from behind)
      if (
        world.respawnTimer <= 0 &&
        ball.z < 18 &&
        world.elapsed - ball.lastKickedAt > 0.06
      ) {
        const dBall = Math.hypot(ball.x - npc.x, ball.y - npc.y);
        if (dBall <= 11.5) {
          intercepted = true;
          npc.kickAnimTimer = 0.2;
          world.combo = 0;
          world.stats.interceptions += 1;
          world.respawnTimer = RONDO_RESPAWN_DELAY_SECONDS;
          ball.vx = -ball.vx * 0.35 + (nextRand(world) - 0.5) * 60;
          ball.vy = -ball.vy * 0.35 + (nextRand(world) - 0.5) * 60;
          ball.vz = 54;
          ball.owner = 'loose';
          ball.attachedToManager = false;
          spawnSparks(world, ball.x, ball.y, ball.z, 0, -1, '#fb7185', 10);
          pushFloatingText(
            world,
            '가로채기! 콤보 초기화',
            npc.x,
            npc.y - 22,
            'rose',
            0.9,
          );
          break;
        }
      }
    }
  }

  return { targetHit, oneTouchPerfect, comboUp, intercepted };
}

function updateTargetDrillEntities(
  world: ClubhouseDrillWorld,
  dt: number,
): {
  targetHit: 'none' | 'goal' | 'gold_goal';
  comboUp: number | null;
  missedOrBlocked: boolean;
} {
  let targetHit: 'none' | 'goal' | 'gold_goal' = 'none';
  let comboUp: number | null = null;
  let missedOrBlocked = false;

  const ball = world.ball;

  // Update flank crossers idle animation
  for (const npc of world.npcs) {
    if (npc.kickAnimTimer > 0) {
      npc.kickAnimTimer = Math.max(0, npc.kickAnimTimer - dt);
    }
    npc.animPhase += dt * 3.0;
    npc.dir = facingToClubhouseDir(ball.x - npc.x, ball.y - npc.y);
  }

  // Update oscillating training mannequins
  for (const mq of world.mannequins) {
    if (!mq.active) continue;
    if (mq.hitFlashTimer > 0) {
      mq.hitFlashTimer = Math.max(0, mq.hitFlashTimer - dt);
    }
    mq.y += mq.direction * mq.speed * dt;
    if (mq.y >= mq.maxY) {
      mq.y = mq.maxY;
      mq.direction = -1;
    } else if (mq.y <= mq.minY) {
      mq.y = mq.minY;
      mq.direction = 1;
    }

    // Ball <-> mannequin bounce collision
    if (
      world.respawnTimer <= 0 &&
      !ball.shotResolved &&
      ball.owner === 'manager' &&
      ball.z < 24
    ) {
      const d = Math.hypot(ball.x - mq.x, ball.y - mq.y);
      if (d < 10.5) {
        mq.hitFlashTimer = 0.28;
        ball.shotResolved = true;
        ball.attachedToManager = false;
        ball.vx = -Math.abs(ball.vx) * 0.45;
        ball.vy += (ball.y - mq.y) * 5;
        ball.vz = Math.max(ball.vz, 58);
        world.combo = 0;
        world.stats.mannequinBlocks += 1;
        world.respawnTimer = TARGET_RESPAWN_DELAY_SECONDS;
        missedOrBlocked = true;
        spawnSparks(world, mq.x, mq.y, 8, -1, 0, '#fb923c', 10);
        pushFloatingText(world, '마네킹 차단!', mq.x - 16, mq.y - 20, 'rose', 0.85);
      }
    }
  }

  if (world.respawnTimer <= 0 && !ball.shotResolved) {
    // Check right goal mouth crossing
    const inGoalMouthY =
      ball.y >= TARGET_GOAL_TOP + 2 && ball.y <= TARGET_GOAL_BOTTOM - 2;
    if (ball.x > TARGET_GOAL_X + 2 && inGoalMouthY) {
      ball.shotResolved = true;
      ball.attachedToManager = false;
      const isGold =
        ball.y >= world.targetZones.goldTop &&
        ball.y <= world.targetZones.goldBottom;

      world.combo += 1;
      if (world.combo > world.stats.maxCombo) {
        world.stats.maxCombo = world.combo;
      }
      world.stats.goalsScored += 1;
      if (isGold) world.stats.goldHits += 1;

      const mult = getDrillComboMultiplier('target', world.combo);
      const basePts = isGold ? 200 : 100;
      const gained = Math.round(basePts * mult);
      world.score += gained;
      world.grade = evaluateDrillGrade('target', world.score);
      if (world.combo >= 2) comboUp = world.combo;

      targetHit = isGold ? 'gold_goal' : 'goal';
      world.netRipple = {
        intensity: isGold ? 1.0 : 0.72,
        impactY: clamp(ball.y, TARGET_GOAL_TOP + 6, TARGET_GOAL_BOTTOM - 6),
        phase: 0,
      };
      world.hitstopTimer = DRILL_HITSTOP_SECONDS;

      if (isGold) {
        spawnGoldFireworks(world, TARGET_GOAL_X + 4, ball.y);
        pushFloatingText(
          world,
          `🎯 구석 완벽 명중! +${gained}`,
          TARGET_GOAL_X - 58,
          ball.y - 16,
          'amber',
          1.05,
        );
      } else {
        spawnSparks(world, TARGET_GOAL_X + 2, ball.y, ball.z, -1, 0, '#34d399', 12);
        pushFloatingText(
          world,
          `⚽ 골! +${gained}`,
          TARGET_GOAL_X - 42,
          ball.y - 14,
          'emerald',
          0.9,
        );
      }

      // Shift target zones for the next cross!
      const nextGoldTop = !world.targetZones.goldIsTop;
      world.targetZones = buildTargetZones(nextGoldTop);
      world.respawnTimer = TARGET_RESPAWN_DELAY_SECONDS;
    } else {
      // Missed shot or untouched cross rolled out of bounds
      const outRight = ball.x > TARGET_GOAL_X + 4 && !inGoalMouthY;
      const outLeft = ball.x < DRILL_PITCH_LEFT + 2;
      const outTopBot =
        ball.y < DRILL_PITCH_TOP + 2 || ball.y > DRILL_PITCH_BOTTOM - 2;

      if (ball.owner === 'crosser') {
        ball.crossAge += dt;
      }

      const staleCross =
        ball.owner === 'crosser' &&
        !ball.attachedToManager &&
        (ball.crossAge > 3.6 ||
          (ball.crossAge > 0.7 && Math.hypot(ball.vx, ball.vy) < 16));
      const staleShot =
        ball.owner === 'manager' &&
        world.elapsed - ball.lastKickedAt > 1.8 &&
        Math.hypot(ball.vx, ball.vy) < 28;

      if (outRight || outLeft || outTopBot || staleCross || staleShot) {
        ball.shotResolved = true;
        ball.attachedToManager = false;
        world.combo = 0;
        world.respawnTimer = TARGET_RESPAWN_DELAY_SECONDS;
        missedOrBlocked = true;
        if (ball.owner === 'manager') {
          pushFloatingText(
            world,
            '빗나감!',
            clamp(ball.x - 16, 120, TARGET_GOAL_X - 24),
            clamp(ball.y - 14, 56, 224),
            'rose',
            0.75,
          );
        }
      }
    }
  }

  return { targetHit, comboUp, missedOrBlocked };
}

export function stepClubhouseDrillWorld(
  world: ClubhouseDrillWorld,
  input: DrillInput,
  rawDt: number,
): DrillStepResult {
  const empty: DrillStepResult = {
    kicked: false,
    hitBall: false,
    targetHit: 'none',
    oneTouchPerfect: false,
    comboUp: null,
    missedOrBlocked: false,
    phaseEscalated: false,
    justFinished: false,
  };
  if (world.finished) return empty;

  const dt = Math.min(Math.max(rawDt, 0), 0.05);

  // Hitstop micro-freeze preserves punchy impact without stopping timer abruptly
  if (world.hitstopTimer > 0) {
    world.hitstopTimer = Math.max(0, world.hitstopTimer - dt);
    updateFx(world, dt * 0.35);
    return empty;
  }

  world.elapsed += dt;
  world.timeRemaining = Math.max(0, DRILL_DURATION_SECONDS - world.elapsed);

  if (world.timeRemaining <= 0) {
    world.finished = true;
    world.grade = evaluateDrillGrade(world.kind, world.score);
    updateFx(world, dt);
    return { ...empty, justFinished: true };
  }

  // Mid-drill tension escalation at 10 seconds remaining
  let phaseEscalated = false;
  if (!world.phase2Activated && world.timeRemaining <= 10) {
    world.phase2Activated = true;
    phaseEscalated = true;
    if (world.kind === 'rondo') {
      const def2 = world.npcs.find((n) => n.id === 'rondo_def_1');
      if (def2) {
        def2.active = true;
        pushFloatingText(
          world,
          '🔥 압박 수비 추가 투입!',
          RONDO_CENTER_X,
          56,
          'amber',
          1.15,
        );
      }
    } else {
      const mq2 = world.mannequins.find((m) => m.id === 'mannequin_1');
      if (mq2) {
        mq2.active = true;
        pushFloatingText(
          world,
          '🔥 수비 마네킹 추가!',
          320,
          64,
          'amber',
          1.15,
        );
      }
    }
  }

  // Handle quick respawn timer (0.35s rondo / 0.40s target)
  if (world.respawnTimer > 0) {
    world.respawnTimer = Math.max(0, world.respawnTimer - dt);
    if (world.respawnTimer <= 0) {
      if (world.kind === 'rondo') {
        respawnRondoBall(world);
      } else {
        launchTargetCross(world);
      }
    }
  }

  // 1) Manager inertial movement & kick
  updateManager(world, input, dt);
  const hasMoveInput = Math.hypot(input.moveX, input.moveY) > 0.12;
  const kickRes = tryManagerKick(world, hasMoveInput);

  // 2) 2.5D Ball kinematics
  const ball = world.ball;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.vz -= 360 * dt;
  ball.z += ball.vz * dt;
  if (ball.z < 0) {
    ball.z = 0;
    if (Math.abs(ball.vz) > 24) {
      ball.vz *= -0.52;
    } else {
      ball.vz = 0;
    }
  }

  const drag = ball.z > 0.8 ? 0.5 : 1.75;
  const damp = Math.max(0, 1 - drag * dt);
  ball.vx *= damp;
  ball.vy *= damp;

  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  if (ballSpeed < 3 && ball.z <= 0.1) {
    ball.vx = 0;
    ball.vy = 0;
  }
  ball.spinAngle += ballSpeed * dt * 0.24;

  // Ball speed afterimage trail
  ball.trailTimer -= dt;
  if (ballSpeed > 145 && ball.trailTimer <= 0) {
    ball.trail.push({
      x: ball.x,
      y: ball.y,
      z: ball.z,
      life: 0.13,
      maxLife: 0.13,
    });
    if (ball.trail.length > 6) ball.trail.shift();
    ball.trailTimer = 0.02;
  }

  // 3) Magnetic first-touch trap & attached front-foot dribble
  resolveManagerBallDribble(world, dt);

  // 4) Drill-specific interactions & scoring
  let targetHit: DrillStepResult['targetHit'] = 'none';
  let oneTouchPerfect = false;
  let comboUp: number | null = null;
  let missedOrBlocked = false;

  if (world.kind === 'rondo') {
    const rRes = updateRondoNpcs(world, dt);
    if (rRes.targetHit) targetHit = 'rondo';
    oneTouchPerfect = rRes.oneTouchPerfect;
    comboUp = rRes.comboUp;
    missedOrBlocked = rRes.intercepted;

    // Rondo out-of-zone check
    if (world.respawnTimer <= 0) {
      const ex = (ball.x - RONDO_CENTER_X) / (RONDO_RX + 24);
      const ey = (ball.y - RONDO_CENTER_Y) / (RONDO_RY + 22);
      if (Math.hypot(ex, ey) > 1.04) {
        world.combo = 0;
        world.respawnTimer = RONDO_RESPAWN_DELAY_SECONDS;
        missedOrBlocked = true;
        pushFloatingText(
          world,
          '라인 아웃! 콤보 초기화',
          clamp(ball.x, 80, DRILL_WIDTH - 80),
          clamp(ball.y, 56, DRILL_HEIGHT - 36),
          'rose',
          0.85,
        );
      }
    }
  } else {
    const tRes = updateTargetDrillEntities(world, dt);
    targetHit = tRes.targetHit;
    comboUp = tRes.comboUp;
    missedOrBlocked = tRes.missedOrBlocked;
  }

  // Clamp ball softly inside goal pocket when scored during brief celebration before next cross
  if (world.kind === 'target' && ball.shotResolved && ball.x > TARGET_GOAL_X) {
    const backX = TARGET_GOAL_X + TARGET_GOAL_DEPTH - DRILL_BALL_RADIUS;
    if (ball.x > backX) {
      ball.x = backX;
      ball.vx *= -0.3;
    }
    ball.y = clamp(
      ball.y,
      TARGET_GOAL_TOP + DRILL_BALL_RADIUS,
      TARGET_GOAL_BOTTOM - DRILL_BALL_RADIUS,
    );
  }

  updateFx(world, dt);

  return {
    kicked: kickRes.kicked,
    hitBall: kickRes.hitBall,
    targetHit,
    oneTouchPerfect,
    comboUp,
    missedOrBlocked,
    phaseEscalated,
    justFinished: false,
  };
}
