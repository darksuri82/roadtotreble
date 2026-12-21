import {
  Award,
  Flame,
  RotateCcw,
  Target,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CHAR_RENDER_RES,
  buildCharacterSpriteSheet,
  drawCharacterSpriteFrame,
  getCharacterHeadTopOffset,
  resolveManagerAppearance,
  resolvePlayerNpcAppearance,
  type CharacterSpriteSheet,
} from '../../engine/clubhouseCharacterSprites';
import { resolvePlayerAppearance } from '../../engine/playerAppearanceEngine';
import {
  DRILL_DURATION_SECONDS,
  DRILL_GRADE_THRESHOLDS,
  DRILL_HEIGHT,
  DRILL_KICK_REACH,
  DRILL_PITCH_BOTTOM,
  DRILL_PITCH_LEFT,
  DRILL_PITCH_RIGHT,
  DRILL_PITCH_TOP,
  DRILL_WIDTH,
  RONDO_CENTER_X,
  RONDO_CENTER_Y,
  RONDO_RX,
  RONDO_RY,
  TARGET_GOAL_BOTTOM,
  TARGET_GOAL_DEPTH,
  TARGET_GOAL_TOP,
  TARGET_GOAL_X,
  createClubhouseDrillWorld,
  getDrillComboMultiplier,
  stepClubhouseDrillWorld,
  type ClubhouseDrillWorld,
  type DrillMannequin,
  type DrillNetRipple,
  type DrillNpcActor,
} from '../../engine/clubhouseDrillEngine';
import {
  applyClubhouseDrillResult,
  canClaimDrillReward,
  getClubhouseEffectiveRound,
  getDrillCooldownRemaining,
} from '../../engine/clubhouseMapEngine';
import { clubhouseSfx } from '../../engine/clubhouseSfx';
import { ModalBodyLock } from '../../hooks/useBodyScrollLock';
import { useGame } from '../../store/GameContext';
import type {
  ClubhouseDrillGrade,
  ClubhouseDrillKind,
  ClubhouseDrillRewardSummary,
  ClubhouseTimeOfDay,
  ClubhouseWeather,
} from '../../types/clubhouse';
import type { Player } from '../../types/player';

export interface ClubhouseDrillModalProps {
  drillKind: ClubhouseDrillKind;
  weather: ClubhouseWeather;
  timeOfDay: ClubhouseTimeOfDay;
  onClose: () => void;
}

// v12.88 4:3 phone view (was 384×208): the pitch uses the height that sat empty under it
const DRILL_MOBILE_VIEW_W = 336;
const DRILL_MOBILE_VIEW_H = 252;
// v12.88 3·2·1 before the 20 s clock starts (the timer no longer runs while the player reads the brief)
const DRILL_COUNTDOWN_SEC = 2.4;
const DRILL_COUNTDOWN_STEP_SEC = 0.8;

function computeDrillViewport(
  world: ClubhouseDrillWorld,
  mobile: boolean,
): { sx: number; sy: number; sw: number; sh: number } {
  if (!mobile) {
    return { sx: 0, sy: 0, sw: DRILL_WIDTH, sh: DRILL_HEIGHT };
  }
  const sw = DRILL_MOBILE_VIEW_W;
  const sh = DRILL_MOBILE_VIEW_H;
  const focusX = world.kind === 'rondo' ? RONDO_CENTER_X : 282;
  const focusY = world.kind === 'rondo' ? RONDO_CENTER_Y : 144;
  const targetX = focusX + (world.manager.x - focusX) * 0.28;
  const targetY = focusY + (world.manager.y - focusY) * 0.28;
  const sx = Math.round(
    Math.max(0, Math.min(DRILL_WIDTH - sw, targetX - sw / 2)),
  );
  const sy = Math.round(
    Math.max(0, Math.min(DRILL_HEIGHT - sh, targetY - sh / 2)),
  );
  return { sx, sy, sw, sh };
}

interface HudSnapshot {
  timeRemaining: number;
  score: number;
  combo: number;
  grade: ClubhouseDrillGrade;
  finished: boolean;
  startBannerActive: boolean;
  ballInKickRange: boolean;
  /** 3, 2, 1 before play; 0 once the clock runs */
  countdown: number;
}

interface OverlayNpcTag {
  id: string;
  name: string;
  leftPct: number;
  topPct: number;
  isTarget: boolean;
  isDefender: boolean;
}

interface OverlayFloatingTag {
  id: number;
  text: string;
  leftPct: number;
  topPct: number;
  color: 'emerald' | 'amber' | 'sky' | 'rose';
  opacity: number;
}

// v12.76: the HUD and overlay tags re-render only when something they show changes
function sameHudSnapshot(a: HudSnapshot, b: HudSnapshot): boolean {
  return (
    // the timer shows one decimal and turns amber / rose at 6s / 3s
    a.timeRemaining.toFixed(1) === b.timeRemaining.toFixed(1) &&
    (a.timeRemaining <= 3) === (b.timeRemaining <= 3) &&
    (a.timeRemaining <= 6) === (b.timeRemaining <= 6) &&
    a.score === b.score &&
    a.combo === b.combo &&
    a.grade === b.grade &&
    a.finished === b.finished &&
    a.startBannerActive === b.startBannerActive &&
    a.ballInKickRange === b.ballInKickRange &&
    a.countdown === b.countdown
  );
}

function quantizeOverlayPct(v: number): number {
  return Math.round(v * 100) / 100;
}

function sameDrillNpcTags(
  a: readonly OverlayNpcTag[],
  b: readonly OverlayNpcTag[],
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i];
    const y = b[i];
    if (
      x.id !== y.id ||
      x.name !== y.name ||
      x.leftPct !== y.leftPct ||
      x.topPct !== y.topPct ||
      x.isTarget !== y.isTarget ||
      x.isDefender !== y.isDefender
    ) {
      return false;
    }
  }
  return true;
}

function sameFloatingTags(
  a: readonly OverlayFloatingTag[],
  b: readonly OverlayFloatingTag[],
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i];
    const y = b[i];
    if (
      x.id !== y.id ||
      x.text !== y.text ||
      x.leftPct !== y.leftPct ||
      x.topPct !== y.topPct ||
      x.color !== y.color ||
      x.opacity !== y.opacity
    ) {
      return false;
    }
  }
  return true;
}

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
}

function buildDrillRainDrops(): RainDrop[] {
  const out: RainDrop[] = [];
  for (let i = 0; i < 64; i += 1) {
    out.push({
      x: (i * 47) % DRILL_WIDTH,
      y: (i * 31) % DRILL_HEIGHT,
      len: 4 + (i % 3),
      speed: 148 + (i % 4) * 16,
    });
  }
  return out;
}

function createPlaceholderDrillPlayer(id: string, name: string): Player {
  return {
    id,
    name,
    position: 'MF',
    mainPositions: ['CM'],
    secondaryPositions: [],
    ovr: 76,
    att: 74,
    mid: 76,
    def: 72,
    stamina: 82,
    nationality: '잉글랜드',
    nationalityCode: 'GB',
    leagueId: 'epl',
    club: '훈련 파트너',
    playstyles: [],
    scoutNote: '야외 훈련 파트너',
    isLegend: false,
    age: 22,
  };
}

function buildStaticPitchCanvas(kind: ClubhouseDrillKind): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const off = document.createElement('canvas');
  off.width = DRILL_WIDTH;
  off.height = DRILL_HEIGHT;
  const ctx = off.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;

  // Outer perimeter apron & training ground hedge border
  ctx.fillStyle = '#183c26';
  ctx.fillRect(0, 0, DRILL_WIDTH, DRILL_HEIGHT);
  ctx.fillStyle = '#1f4d30';
  ctx.fillRect(10, 12, DRILL_WIDTH - 20, DRILL_HEIGHT - 20);

  // Top subtle fence & training wall
  ctx.fillStyle = '#2c3d52';
  ctx.fillRect(0, 0, DRILL_WIDTH, 18);
  ctx.fillStyle = '#3b516b';
  ctx.fillRect(0, 18, DRILL_WIDTH, 3);
  ctx.fillStyle = '#152030';
  ctx.fillRect(0, 21, DRILL_WIDTH, 2);
  for (let fx = 14; fx < DRILL_WIDTH; fx += 28) {
    ctx.fillStyle = '#475569';
    ctx.fillRect(fx, 4, 2, 16);
  }
  // Subtle perimeter hedges along top wall
  for (let hx = 4; hx < DRILL_WIDTH - 12; hx += 18) {
    ctx.fillStyle = '#14532d';
    ctx.fillRect(hx, 22, 14, 7);
    ctx.fillStyle = '#166534';
    ctx.fillRect(hx + 2, 22, 10, 4);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(hx + 4, 23, 3, 1);
  }

  // Silky 2-tone mowed training pitch stripes (synced with Clubhouse outdoor palette)
  const pitchW = DRILL_PITCH_RIGHT - DRILL_PITCH_LEFT;
  const pitchH = DRILL_PITCH_BOTTOM - DRILL_PITCH_TOP;
  const stripeCount = 12;
  const stripeW = pitchW / stripeCount;

  for (let i = 0; i < stripeCount; i += 1) {
    const sx = Math.round(DRILL_PITCH_LEFT + i * stripeW);
    const nextSx = Math.round(DRILL_PITCH_LEFT + (i + 1) * stripeW);
    const light = i % 2 === 0;
    ctx.fillStyle = light ? '#2c6b43' : '#245b38';
    ctx.fillRect(sx, DRILL_PITCH_TOP, nextSx - sx, pitchH);

    // Subtle pixel dither seam between mowed stripes
    if (i > 0) {
      for (let dy = 0; dy < pitchH; dy += 4) {
        ctx.fillStyle = light ? '#245b38' : '#2c6b43';
        ctx.fillRect(sx, DRILL_PITCH_TOP + dy, 1, 2);
        ctx.fillStyle = light ? '#2c6b43' : '#245b38';
        ctx.fillRect(sx - 1, DRILL_PITCH_TOP + dy + 2, 1, 2);
      }
    }
  }

  // Subtle turf blade details
  const tufts: ReadonlyArray<readonly [number, number]> = [
    [66, 72],
    [130, 198],
    [192, 86],
    [298, 212],
    [354, 74],
    [402, 192],
    [104, 144],
    [258, 124],
    [320, 168],
  ];
  for (const [gx, gy] of tufts) {
    ctx.fillStyle = '#388554';
    ctx.fillRect(gx, gy, 1, 2);
    ctx.fillStyle = '#2f7549';
    ctx.fillRect(gx + 2, gy + 1, 1, 1);
  }

  // Crisp chalk outer pitch markings
  ctx.fillStyle = 'rgba(241, 245, 249, 0.78)';
  ctx.fillRect(DRILL_PITCH_LEFT, DRILL_PITCH_TOP, pitchW + 1, 1);
  ctx.fillRect(DRILL_PITCH_LEFT, DRILL_PITCH_BOTTOM, pitchW + 1, 1);
  ctx.fillRect(DRILL_PITCH_LEFT, DRILL_PITCH_TOP, 1, pitchH + 1);
  const rightLineX = kind === 'target' ? TARGET_GOAL_X : DRILL_PITCH_RIGHT;
  ctx.fillRect(rightLineX, DRILL_PITCH_TOP, 1, pitchH + 1);

  if (kind === 'rondo') {
    // Rondo elliptical training zone chalk & orange marker cones
    ctx.save();
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.72)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.ellipse(RONDO_CENTER_X + 0.5, RONDO_CENTER_Y + 0.5, RONDO_RX, RONDO_RY, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Inner center spot
    ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
    ctx.fillRect(RONDO_CENTER_X - 2, RONDO_CENTER_Y - 1, 5, 3);

    // 8 crisp pixel orange training cones along rondo perimeter
    for (let i = 0; i < 8; i += 1) {
      const ang = (i * Math.PI) / 4 + Math.PI / 8;
      const cx = Math.round(RONDO_CENTER_X + Math.cos(ang) * (RONDO_RX + 4));
      const cy = Math.round(RONDO_CENTER_Y + Math.sin(ang) * (RONDO_RY + 4));
      ctx.fillStyle = 'rgba(9, 13, 22, 0.35)';
      ctx.fillRect(cx - 3, cy + 2, 7, 2);
      ctx.fillStyle = '#c2410c';
      ctx.fillRect(cx - 2, cy, 5, 2);
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(cx - 1, cy - 2, 3, 2);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(cx, cy - 3, 1, 2);
    }
  } else {
    // Target Cross & Finish: penalty box + 6-yard box + shooting arc
    const penW = 128;
    const penTop = 64;
    const penH = 160;
    ctx.fillStyle = 'rgba(241, 245, 249, 0.74)';
    ctx.fillRect(TARGET_GOAL_X - penW, penTop, penW, 1);
    ctx.fillRect(TARGET_GOAL_X - penW, penTop + penH, penW, 1);
    ctx.fillRect(TARGET_GOAL_X - penW, penTop, 1, penH + 1);

    const boxW = 46;
    const boxTop = 96;
    const boxH = 96;
    ctx.fillRect(TARGET_GOAL_X - boxW, boxTop, boxW, 1);
    ctx.fillRect(TARGET_GOAL_X - boxW, boxTop + boxH, boxW, 1);
    ctx.fillRect(TARGET_GOAL_X - boxW, boxTop, 1, boxH + 1);

    // Penalty spot & D-arc
    ctx.fillRect(TARGET_GOAL_X - 84, 143, 3, 3);
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.72)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(TARGET_GOAL_X - 84, 144.5, 34, Math.PI - 0.85, Math.PI + 0.85);
    ctx.stroke();

    // Flank crossing cones
    for (const [cx, cy] of [
      [152, 62],
      [152, 226],
      [212, 64],
      [212, 224],
    ] as const) {
      ctx.fillStyle = 'rgba(9, 13, 22, 0.32)';
      ctx.fillRect(cx - 2, cy + 2, 5, 2);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(cx - 2, cy, 4, 2);
      ctx.fillStyle = '#fdba74';
      ctx.fillRect(cx - 1, cy - 2, 2, 2);
    }
  }

  return off;
}

function drawTargetGoalNet(
  ctx: CanvasRenderingContext2D,
  ripple: DrillNetRipple,
  pass: 'back' | 'front',
): void {
  const lineX = TARGET_GOAL_X;
  const backX = TARGET_GOAL_X + TARGET_GOAL_DEPTH;

  if (pass === 'back') {
    ctx.fillStyle = 'rgba(6, 18, 14, 0.46)';
    ctx.fillRect(lineX, TARGET_GOAL_TOP, TARGET_GOAL_DEPTH, TARGET_GOAL_BOTTOM - TARGET_GOAL_TOP);

    const cols = 4;
    const rows = 12;
    const stepY = (TARGET_GOAL_BOTTOM - TARGET_GOAL_TOP) / rows;

    const getDisplacedX = (colT: number, y: number): number => {
      if (ripple.intensity <= 0.01) return lineX + TARGET_GOAL_DEPTH * colT;
      const distY = Math.abs(y - ripple.impactY);
      const wave =
        Math.sin(ripple.phase - distY * 0.2 - colT * 2.2) *
        Math.exp(-distY * 0.03) *
        ripple.intensity *
        colT *
        5.5;
      return lineX + TARGET_GOAL_DEPTH * colT + Math.max(-2, wave);
    };

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.56)';
    ctx.lineWidth = 1;
    for (let r = 0; r <= rows; r += 1) {
      const y = TARGET_GOAL_TOP + r * stepY;
      ctx.beginPath();
      for (let c = 0; c <= cols; c += 1) {
        const colT = c / cols;
        const px = getDisplacedX(colT, y);
        const py = y - colT * 2.4;
        if (c === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    for (let c = 1; c <= cols; c += 1) {
      const colT = c / cols;
      ctx.beginPath();
      for (let r = 0; r <= rows; r += 1) {
        const y = TARGET_GOAL_TOP + r * stepY;
        const px = getDisplacedX(colT, y);
        const py = y - colT * 2.4;
        if (r === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    ctx.fillStyle = '#475569';
    ctx.fillRect(backX, TARGET_GOAL_TOP - 2, 2, TARGET_GOAL_BOTTOM - TARGET_GOAL_TOP + 3);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(lineX, TARGET_GOAL_TOP - 2, TARGET_GOAL_DEPTH, 1);
    ctx.fillRect(lineX, TARGET_GOAL_BOTTOM, TARGET_GOAL_DEPTH, 1);
    return;
  }

  // Front metallic goalposts
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(lineX - 2, TARGET_GOAL_TOP - 3, 5, 5);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(lineX - 1, TARGET_GOAL_TOP - 2, 3, 3);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(lineX - 2, TARGET_GOAL_BOTTOM - 2, 5, 5);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(lineX - 1, TARGET_GOAL_BOTTOM - 1, 3, 3);
  ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.fillRect(lineX + 1, TARGET_GOAL_TOP, 1, TARGET_GOAL_BOTTOM - TARGET_GOAL_TOP);
}

function drawTargetZones(
  ctx: CanvasRenderingContext2D,
  world: ClubhouseDrillWorld,
): void {
  const z = world.targetZones;
  const pulse = 0.65 + Math.sin(world.elapsed * 8) * 0.25;

  // Standard Target Zone (emerald)
  ctx.save();
  ctx.fillStyle = `rgba(52, 211, 153, ${(0.22 * pulse).toFixed(2)})`;
  ctx.fillRect(TARGET_GOAL_X + 1, z.normalTop, 11, z.normalBottom - z.normalTop);
  ctx.fillStyle = '#34d399';
  ctx.fillRect(TARGET_GOAL_X, z.normalTop, 2, z.normalBottom - z.normalTop);

  // Gold Corner Target Zone (200pt bullseye)
  ctx.fillStyle = `rgba(251, 191, 36, ${(0.42 * pulse).toFixed(2)})`;
  ctx.fillRect(TARGET_GOAL_X + 1, z.goldTop, 14, z.goldBottom - z.goldTop);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(TARGET_GOAL_X - 1, z.goldTop, 3, z.goldBottom - z.goldTop);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 1;
  ctx.strokeRect(
    TARGET_GOAL_X + 0.5,
    z.goldTop + 0.5,
    13,
    z.goldBottom - z.goldTop - 1,
  );

  // Crisp pixel crosshair inside gold corner
  const gy = Math.round((z.goldTop + z.goldBottom) / 2);
  const gx = TARGET_GOAL_X + 7;
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(gx - 3, gy, 7, 1);
  ctx.fillRect(gx, gy - 3, 1, 7);
  ctx.restore();
}

function drawMannequin(
  ctx: CanvasRenderingContext2D,
  mq: DrillMannequin,
  time: number,
): void {
  const x = Math.round(mq.x);
  const y = Math.round(mq.y);
  const shake = mq.hitFlashTimer > 0 ? Math.round(Math.sin(time * 55) * 2) : 0;
  const flash = mq.hitFlashTimer > 0;

  // Shadow
  ctx.fillStyle = 'rgba(6, 16, 12, 0.45)';
  ctx.fillRect(x - 6, y, 13, 3);

  // Steel base spike
  ctx.fillStyle = '#334155';
  ctx.fillRect(x - 4, y - 2, 9, 2);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(x - 1, y - 8, 3, 6);

  // Sculpted pixel training dummy torso + head (bright neon orange/yellow)
  const main = flash ? '#ffffff' : '#f97316';
  const hi = flash ? '#fef08a' : '#fdba74';
  const shade = flash ? '#fb923c' : '#c2410c';

  ctx.fillStyle = '#141016';
  ctx.fillRect(x - 6 + shake, y - 21, 13, 14);
  ctx.fillRect(x - 4 + shake, y - 28, 9, 8);

  ctx.fillStyle = main;
  ctx.fillRect(x - 5 + shake, y - 20, 11, 12);
  ctx.fillRect(x - 3 + shake, y - 27, 7, 6);

  ctx.fillStyle = hi;
  ctx.fillRect(x - 4 + shake, y - 19, 4, 8);
  ctx.fillRect(x - 2 + shake, y - 26, 3, 3);

  ctx.fillStyle = shade;
  ctx.fillRect(x + 2 + shake, y - 18, 3, 9);
  // Chest stripe
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(x - 4 + shake, y - 15, 9, 2);
}

function drawDrillBall(
  ctx: CanvasRenderingContext2D,
  world: ClubhouseDrillWorld,
): void {
  const ball = world.ball;
  for (const tp of ball.trail) {
    const alpha = Math.max(0, (tp.life / tp.maxLife) * 0.42);
    const tx = Math.round(tp.x);
    const ty = Math.round(tp.y - tp.z * 0.85);
    ctx.fillStyle = `rgba(224, 242, 254, ${alpha.toFixed(2)})`;
    ctx.fillRect(tx - 3, ty - 3, 6, 6);
  }

  const shadowScale = Math.max(0.45, 1 - ball.z * 0.022);
  ctx.save();
  ctx.fillStyle = `rgba(4, 14, 12, ${Math.max(0.2, 0.52 - ball.z * 0.012).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(
    Math.round(ball.x),
    Math.round(ball.y + 3),
    4.6 * shadowScale,
    2.2 * shadowScale,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.restore();

  const bx = Math.round(ball.x);
  const by = Math.round(ball.y - ball.z * 0.85);
  const scale = 1 + Math.min(0.22, ball.z * 0.008);
  const frame = ((Math.floor(ball.spinAngle) % 4) + 4) % 4;

  ctx.save();
  ctx.translate(bx, by);
  if (scale > 1.02) ctx.scale(scale, scale);

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-3, -4, 6, 1);
  ctx.fillRect(-4, -3, 8, 6);
  ctx.fillRect(-3, 3, 6, 1);

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(-3, -3, 6, 6);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-2, -3, 3, 2);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(-2, 2, 5, 1);

  ctx.fillStyle = '#1e293b';
  if (frame === 0) {
    ctx.fillRect(-1, -1, 2, 2);
    ctx.fillRect(-3, -2, 1, 1);
    ctx.fillRect(2, 1, 1, 1);
  } else if (frame === 1) {
    ctx.fillRect(0, -1, 2, 2);
    ctx.fillRect(-2, 1, 1, 1);
    ctx.fillRect(1, -3, 1, 1);
  } else if (frame === 2) {
    ctx.fillRect(-1, 0, 2, 2);
    ctx.fillRect(2, -2, 1, 1);
    ctx.fillRect(-3, 1, 1, 1);
  } else {
    ctx.fillRect(-2, -1, 2, 2);
    ctx.fillRect(1, 1, 1, 1);
    ctx.fillRect(0, -3, 1, 1);
  }
  ctx.restore();
}

function drawDrillFx(
  ctx: CanvasRenderingContext2D,
  world: ClubhouseDrillWorld,
): void {
  for (const arc of world.swingArcs) {
    const alpha = Math.max(0, arc.life / arc.maxLife);
    ctx.save();
    ctx.translate(Math.round(arc.x), Math.round(arc.y));
    ctx.rotate(arc.angle);
    ctx.strokeStyle = arc.color;
    ctx.globalAlpha = alpha * 0.92;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 10, -0.95, 0.95);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(1, 0, 12, -0.65, 0.65);
    ctx.stroke();
    ctx.restore();
  }

  for (const r of world.impactRings) {
    const alpha = Math.max(0, r.life / r.maxLife);
    ctx.save();
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = alpha * 0.9;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(Math.round(r.x), Math.round(r.y), r.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (const p of world.particles) {
    const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.fillStyle = p.color;
    ctx.globalAlpha = alpha;
    const px = Math.round(p.x);
    const py = Math.round(p.y - p.z * 0.75);
    ctx.fillRect(px, py, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

const GRADE_BADGE_STYLES: Record<ClubhouseDrillGrade, string> = {
  S: 'border-amber-400/75 bg-amber-500/20 text-amber-200',
  A: 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200',
  B: 'border-sky-400/65 bg-sky-500/20 text-sky-200',
  C: 'border-line-strong bg-raised text-slate-300',
};

export function ClubhouseDrillModal({
  drillKind,
  weather,
  timeOfDay,
  onClose,
}: ClubhouseDrillModalProps) {
  const { state, completeClubhouseDrill } = useGame();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<ClubhouseDrillWorld | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const kickQueuedRef = useRef<boolean>(false);
  const touchMoveRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const padPointerIdRef = useRef<number | null>(null);
  const padOriginRef = useRef<{ x: number; y: number } | null>(null);
  const kickPointerIdRef = useRef<number | null>(null);
  const canvasDragRef = useRef<{
    pointerId: number;
    originX: number;
    originY: number;
  } | null>(null);
  const rainRef = useRef<RainDrop[]>(buildDrillRainDrops());
  const completedCommittedRef = useRef<boolean>(false);
  const sessionSeedRef = useRef<number>(
    (Date.now() ^ (drillKind === 'rondo' ? 0x1357 : 0x2468)) >>> 0,
  );

  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const isMobileRef = useRef<boolean>(isMobile);
  isMobileRef.current = isMobile;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      const mobile = window.innerWidth < 768;
      isMobileRef.current = mobile;
      setIsMobile(mobile);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const [sessionIndex, setSessionIndex] = useState<number>(0);
  const [sfxMuted, setSfxMuted] = useState<boolean>(() => clubhouseSfx.isMuted());
  const [padBaseOffset, setPadBaseOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  // v12.76: the knob moves through its ref (no re-render per pointermove); only the lit arrow
  // set (bits: 1 up, 2 down, 4 left, 8 right) is React state
  const padKnobRef = useRef<HTMLDivElement | null>(null);
  const padThumbPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const padDirRef = useRef<number>(0);
  const [padDir, setPadDir] = useState<number>(0);
  const [resultSummary, setResultSummary] =
    useState<ClubhouseDrillRewardSummary | null>(null);
  const [hud, setHud] = useState<HudSnapshot>({
    timeRemaining: DRILL_DURATION_SECONDS,
    score: 0,
    combo: 0,
    grade: 'C',
    finished: false,
    startBannerActive: true,
    ballInKickRange: false,
    countdown: 3,
  });
  const countdownRef = useRef<number>(DRILL_COUNTDOWN_SEC);
  const [npcTags, setNpcTags] = useState<OverlayNpcTag[]>([]);
  const [floatingTags, setFloatingTags] = useState<OverlayFloatingTag[]>([]);
  // v12.76: last HUD handed to setHud (null = not known yet)
  const hudShownRef = useRef<HudSnapshot | null>(null);

  const applyPadThumb = useCallback((x: number, y: number) => {
    padThumbPosRef.current = { x, y };
    const knob = padKnobRef.current;
    if (knob) knob.style.transform = `translate(${x}px, ${y}px)`;
    const dir = (y < -6 ? 1 : 0) | (y > 6 ? 2 : 0) | (x < -6 ? 4 : 0) | (x > 6 ? 8 : 0);
    if (dir !== padDirRef.current) {
      padDirRef.current = dir;
      setPadDir(dir);
    }
  }, []);
  // v12.76: a re-mounted knob picks up the current thumb position
  const attachPadKnob = useCallback((el: HTMLDivElement | null) => {
    padKnobRef.current = el;
    if (el) {
      const pos = padThumbPosRef.current;
      el.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
    }
  }, []);

  const stateRef = useRef(state);
  stateRef.current = state;
  const completeDrillRef = useRef(completeClubhouseDrill);
  completeDrillRef.current = completeClubhouseDrill;

  const currentRound = getClubhouseEffectiveRound(state);
  const rewardReadyNow = canClaimDrillReward(
    state.season?.clubhouseState,
    currentRound,
  );
  const cooldownRemNow = getDrillCooldownRemaining(
    state.season?.clubhouseState,
    currentRound,
  );
  const thresholds = DRILL_GRADE_THRESHOLDS[drillKind];

  // Build static pitch background canvas once per drillKind
  const staticPitchCanvas = useMemo(
    () => buildStaticPitchCanvas(drillKind),
    [drillKind],
  );

  // Build 28x36 chibi sprite sheet for manager (always outdoor club tracksuit)
  const managerSheet = useMemo(() => {
    const app = resolveManagerAppearance({
      avatar: state.manager.avatar,
      clubPrimary: state.userClub.primaryColor,
      clubSecondary: state.userClub.secondaryColor,
      isOutdoorTracksuit: true,
    });
    return buildCharacterSpriteSheet(app);
  }, [
    state.manager.avatar,
    state.userClub.primaryColor,
    state.userClub.secondaryColor,
  ]);

  const npcSheetsRef = useRef<Map<string, CharacterSpriteSheet | null>>(new Map());

  const ensureNpcSheet = useCallback(
    (npc: DrillNpcActor): CharacterSpriteSheet | null => {
      const existing = npcSheetsRef.current.get(npc.id);
      if (existing !== undefined) return existing;
      const basePlayer =
        npc.player ?? createPlaceholderDrillPlayer(npc.id, npc.displayName);
      const app = resolvePlayerNpcAppearance({
        player: basePlayer,
        clubPrimary: stateRef.current.userClub.primaryColor,
        clubSecondary: stateRef.current.userClub.secondaryColor,
        roleTag: npc.role === 'defender' ? 'starter' : 'role_assigned',
        isAcademyYouth: false,
      });
      const finalApp = npc.bibColor
        ? {
            ...app,
            bibAccent: npc.bibColor,
            topAccent: npc.bibColor,
          }
        : app;
      const sheet = buildCharacterSpriteSheet(finalApp);
      npcSheetsRef.current.set(npc.id, sheet);
      return sheet;
    },
    [],
  );

  const initFreshWorld = useCallback(() => {
    sessionSeedRef.current = ((sessionSeedRef.current + 0x9e3779b9) >>> 0) || 1;
    npcSheetsRef.current.clear();
    const w = createClubhouseDrillWorld(
      drillKind,
      stateRef.current,
      sessionSeedRef.current,
    );
    worldRef.current = w;
    completedCommittedRef.current = false;
    kickQueuedRef.current = false;
    keysRef.current.clear();
    setResultSummary(null);
    const freshHud: HudSnapshot = {
      timeRemaining: DRILL_DURATION_SECONDS,
      score: 0,
      combo: 0,
      grade: 'C',
      finished: false,
      startBannerActive: true,
      ballInKickRange: false,
      countdown: 3,
    };
    countdownRef.current = DRILL_COUNTDOWN_SEC;
    hudShownRef.current = freshHud;
    setHud(freshHud);
  }, [drillKind]);

  useEffect(() => {
    initFreshWorld();
  }, [initFreshWorld, sessionIndex]);

  // Keyboard listener (WASD / Arrows / Space / E / Enter / Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === 'escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (
        key === 'arrowup' ||
        key === 'arrowdown' ||
        key === 'arrowleft' ||
        key === 'arrowright' ||
        key === 'w' ||
        key === 'a' ||
        key === 's' ||
        key === 'd'
      ) {
        e.preventDefault();
        keysRef.current.add(key);
        return;
      }
      if (key === ' ' || key === 'e' || key === 'enter') {
        e.preventDefault();
        if (!e.repeat) {
          kickQueuedRef.current = true;
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    const onBlur = () => {
      keysRef.current.clear();
      padPointerIdRef.current = null;
      padOriginRef.current = null;
      kickPointerIdRef.current = null;
      touchMoveRef.current = { x: 0, y: 0 };
      setPadBaseOffset({ x: 0, y: 0 });
      applyPadThumb(0, 0);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [applyPadThumb, onClose]);

  // Main 60fps simulation + crisp pixel rendering loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let uiSyncAccum = 0;
    // v12.76: last overlay arrays handed to setState (null = not known yet)
    let lastNpcTags: OverlayNpcTag[] | null = null;
    let lastFloatingTags: OverlayFloatingTag[] | null = null;

    const frame = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;

      const world = worldRef.current;
      const canvas = canvasRef.current;
      if (!world || !canvas) {
        rafId = window.requestAnimationFrame(frame);
        return;
      }

      if (countdownRef.current > 0) {
        countdownRef.current = Math.max(0, countdownRef.current - dt);
        kickQueuedRef.current = false;
        if (countdownRef.current === 0) clubhouseSfx.playWhistle();
      } else if (!world.finished) {
        let moveX = touchMoveRef.current.x;
        let moveY = touchMoveRef.current.y;
        if (keysRef.current.has('arrowleft') || keysRef.current.has('a')) moveX -= 1;
        if (keysRef.current.has('arrowright') || keysRef.current.has('d')) moveX += 1;
        if (keysRef.current.has('arrowup') || keysRef.current.has('w')) moveY -= 1;
        if (keysRef.current.has('arrowdown') || keysRef.current.has('s')) moveY += 1;

        const kickPressed = kickQueuedRef.current;
        kickQueuedRef.current = false;

        const stepRes = stepClubhouseDrillWorld(
          world,
          { moveX, moveY, kickPressed },
          dt,
        );

        if (stepRes.hitBall) {
          clubhouseSfx.playBallKick();
        }
        if (stepRes.targetHit === 'gold_goal') {
          clubhouseSfx.playTargetHit(true);
        } else if (stepRes.targetHit === 'goal' || stepRes.targetHit === 'rondo') {
          clubhouseSfx.playTargetHit(stepRes.oneTouchPerfect);
        }
        if (stepRes.comboUp !== null && stepRes.comboUp >= 2) {
          clubhouseSfx.playComboUp(stepRes.comboUp);
        }
        if (stepRes.justFinished && !completedCommittedRef.current) {
          completedCommittedRef.current = true;
          clubhouseSfx.playWhistle();
          window.setTimeout(() => {
            clubhouseSfx.playDrillGrade(world.grade);
          }, 220);

          const payload = {
            drillKind: world.kind,
            score: world.score,
            grade: world.grade,
            participantIds: world.participantIds,
          };
          const preview = applyClubhouseDrillResult(stateRef.current, payload).result;
          setResultSummary(preview);
          completeDrillRef.current(payload);
        }
      }

      const vp = computeDrillViewport(world, isMobileRef.current);

      // Sync lightweight HUD & native-DPI overlays (~16Hz or on finish)
      uiSyncAccum += dt;
      if (uiSyncAccum >= 0.06 || world.finished) {
        uiSyncAccum = 0;
        const ballDist = Math.hypot(
          world.ball.x - world.manager.x,
          world.ball.y - world.manager.y,
        );
        const ballInKickRange =
          !world.finished &&
          world.respawnTimer <= 0 &&
          (world.ball.attachedToManager ||
            (ballDist <= DRILL_KICK_REACH && world.ball.z < 26));
        const nextHud: HudSnapshot = {
          timeRemaining: world.timeRemaining,
          score: world.score,
          combo: world.combo,
          grade: world.grade,
          finished: world.finished,
          startBannerActive: world.elapsed < 0.72 && !world.finished,
          ballInKickRange,
          countdown: Math.ceil(countdownRef.current / DRILL_COUNTDOWN_STEP_SEC - 1e-6),
        };
        if (!hudShownRef.current || !sameHudSnapshot(hudShownRef.current, nextHud)) {
          hudShownRef.current = nextHud;
          setHud(nextHud);
        }
        const nextNpcTags: OverlayNpcTag[] = world.npcs
          .filter((n) => n.active)
          .map((n) => ({
            id: n.id,
            name: n.displayName,
            leftPct: quantizeOverlayPct(((n.x - vp.sx) / vp.sw) * 100),
            topPct: quantizeOverlayPct(((n.y + 6 - vp.sy) / vp.sh) * 100),
            isTarget: n.id === world.activeTargetNpcId,
            isDefender: n.role === 'defender',
          }));
        if (!lastNpcTags || !sameDrillNpcTags(lastNpcTags, nextNpcTags)) {
          lastNpcTags = nextNpcTags;
          setNpcTags(nextNpcTags);
        }
        const nextFloatingTags: OverlayFloatingTag[] = world.floatingTexts.map((ft) => ({
          id: ft.id,
          text: ft.text,
          leftPct: quantizeOverlayPct(((ft.x - vp.sx) / vp.sw) * 100),
          topPct: quantizeOverlayPct(((ft.y - vp.sy) / vp.sh) * 100),
          color: ft.color,
          opacity: Math.max(0, Math.min(1, ft.life / Math.min(0.35, ft.maxLife))),
        }));
        if (!lastFloatingTags || !sameFloatingTags(lastFloatingTags, nextFloatingTags)) {
          lastFloatingTags = nextFloatingTags;
          setFloatingTags(nextFloatingTags);
        }
      }

      // ── Render Crisp Pixel Canvas (480x260 desktop / 384x208 mobile zoom) ──
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = window.requestAnimationFrame(frame);
        return;
      }
      // v12.38: 2x backing store (pitch-rig players stay pixel-exact)
      ctx.setTransform(CHAR_RENDER_RES, 0, 0, CHAR_RENDER_RES, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.translate(-vp.sx, -vp.sy);

      // 1) Static silky training pitch
      if (staticPitchCanvas) {
        ctx.drawImage(staticPitchCanvas, 0, 0);
      }

      // 2) Target drill back goal net & pulsing target zones
      if (world.kind === 'target') {
        drawTargetGoalNet(ctx, world.netRipple, 'back');
        drawTargetZones(ctx, world);
      }

      // 3) Ground rings (Rondo active target ring + Manager subtle aim arrow)
      if (world.kind === 'rondo' && world.activeTargetNpcId) {
        const tgt = world.npcs.find((n) => n.id === world.activeTargetNpcId);
        if (tgt) {
          const pulse = 0.65 + Math.sin(world.elapsed * 10) * 0.35;
          ctx.save();
          ctx.strokeStyle = `rgba(52, 211, 153, ${pulse.toFixed(2)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(
            Math.round(tgt.x),
            Math.round(tgt.y + 1),
            15 + (1 - pulse) * 3,
            7 + (1 - pulse) * 1.5,
            0,
            0,
            Math.PI * 2,
          );
          ctx.stroke();

          // Bouncing emerald chevron above target teammate head
          const bob = Math.round(Math.sin(world.elapsed * 11) * 2);
          const tgtHeadOffset = getCharacterHeadTopOffset(
            tgt.player ? resolvePlayerAppearance(tgt.player).height : 'M',
          );
          const ay = Math.round(tgt.y - tgtHeadOffset - 6 + bob);
          const ax = Math.round(tgt.x);
          ctx.fillStyle = '#052e16';
          ctx.fillRect(ax - 4, ay - 1, 9, 4);
          ctx.fillStyle = '#4ade80';
          ctx.fillRect(ax - 3, ay, 7, 1);
          ctx.fillRect(ax - 2, ay + 1, 5, 1);
          ctx.fillRect(ax - 1, ay + 2, 3, 1);
          ctx.fillRect(ax, ay + 3, 1, 1);
          ctx.restore();
        }
      }

      // Subtle directional aim chevron around manager's feet
      {
        const m = world.manager;
        const fl = Math.hypot(m.facingX, m.facingY) || 1;
        const fx = m.facingX / fl;
        const fy = m.facingY / fl;
        ctx.save();
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.72)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(Math.round(m.x), Math.round(m.y + 1), 11, 4.5, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Crisp 3-pixel directional pointer
        const px = Math.round(m.x + fx * 15);
        const py = Math.round(m.y + fy * 10);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(px - 1, py - 1, 3, 3);
        ctx.restore();
      }

      // 4) Y-Sorted 28x36 Chibi Actors, Mannequins & 2.5D Ball
      type Drawable = { footY: number; draw: () => void };
      const drawables: Drawable[] = [];

      // Manager actor
      drawables.push({
        footY: world.manager.y,
        draw: () => {
          if (!managerSheet) return;
          const m = world.manager;
          const speed = Math.hypot(m.vx, m.vy);
          const frameIdx = speed > 10 ? Math.floor(m.stepPhase) % 4 : 0;
          const bounceY =
            speed > 10
              ? Math.round(Math.abs(Math.sin(m.stepPhase)) * 2)
              : Math.sin(m.idlePhase) > 0.65
                ? 1
                : 0;
          let lungeX = 0;
          let lungeY = 0;
          if (m.kickAnimTimer > 0) {
            const prog = 1 - m.kickAnimTimer / m.kickAnimDuration;
            const punch = Math.sin(prog * Math.PI);
            lungeX = Math.round(m.kickDirX * 3 * punch);
            lungeY = Math.round(m.kickDirY * 2 * punch);
          }
          drawCharacterSpriteFrame(
            ctx,
            managerSheet,
            m.dir,
            frameIdx,
            m.x + lungeX,
            m.y - bounceY + lungeY,
          );
          // Emerald diamond above manager
          const iy = Math.round(
            m.y - getCharacterHeadTopOffset('M') - 3 - bounceY,
          );
          ctx.fillStyle = '#052e16';
          ctx.fillRect(Math.round(m.x - 3), iy - 1, 7, 3);
          ctx.fillStyle = '#34d399';
          ctx.fillRect(Math.round(m.x - 2), iy, 5, 1);
          ctx.fillRect(Math.round(m.x - 1), iy + 1, 3, 1);
          ctx.fillRect(Math.round(m.x), iy + 2, 1, 1);
        },
      });

      // Squad NPCs (Teammates, Pressing Defenders, Flank Crossers)
      for (const npc of world.npcs) {
        if (!npc.active) continue;
        const sheet = ensureNpcSheet(npc);
        drawables.push({
          footY: npc.y,
          draw: () => {
            if (!sheet) return;
            const moving = Math.hypot(npc.vx, npc.vy) > 8;
            const frameIdx = moving
              ? Math.floor(npc.animPhase) % 4
              : npc.kickAnimTimer > 0
                ? 1
                : 0;
            const kickHop = npc.kickAnimTimer > 0 ? 2 : 0;
            if (npc.role === 'defender') {
              ctx.save();
              ctx.strokeStyle =
                npc.bibColor === '#fb923c'
                  ? 'rgba(251, 146, 60, 0.72)'
                  : 'rgba(250, 204, 21, 0.72)';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.ellipse(Math.round(npc.x), Math.round(npc.y + 1), 10, 4, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
            drawCharacterSpriteFrame(
              ctx,
              sheet,
              npc.dir,
              frameIdx,
              npc.x,
              npc.y - kickHop,
            );
          },
        });
      }

      // Training Mannequins (Target Drill)
      for (const mq of world.mannequins) {
        if (!mq.active) continue;
        drawables.push({
          footY: mq.y,
          draw: () => drawMannequin(ctx, mq, world.elapsed),
        });
      }

      // 2.5D Ball
      drawables.push({
        footY: world.ball.y + 1,
        draw: () => drawDrillBall(ctx, world),
      });

      drawables.sort((a, b) => a.footY - b.footY);
      for (const d of drawables) {
        d.draw();
      }

      // 5) Target drill front goalposts
      if (world.kind === 'target') {
        drawTargetGoalNet(ctx, world.netRipple, 'front');
      }

      // 6) Kick swing arcs, impact rings & spark/firework particles
      drawDrillFx(ctx, world);

      // 7) Campus Atmosphere Sync (Night Searchlights / Morning Glow / Rain)
      if (timeOfDay === 'night') {
        ctx.fillStyle = 'rgba(7, 15, 34, 0.30)';
        ctx.fillRect(0, 0, DRILL_WIDTH, DRILL_HEIGHT);
        for (const bx of [54, DRILL_WIDTH - 54]) {
          const grad = ctx.createRadialGradient(bx, 34, 8, bx, 136, 150);
          grad.addColorStop(0, 'rgba(254, 240, 138, 0.20)');
          grad.addColorStop(0.55, 'rgba(186, 230, 253, 0.07)');
          grad.addColorStop(1, 'rgba(186, 230, 253, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(Math.max(0, bx - 150), 0, 300, DRILL_HEIGHT);
        }
      } else {
        ctx.fillStyle = 'rgba(254, 249, 195, 0.04)';
        ctx.fillRect(0, 24, DRILL_WIDTH, DRILL_HEIGHT - 24);
      }

      if (weather === 'rain') {
        ctx.fillStyle = 'rgba(186, 230, 253, 0.44)';
        for (const drop of rainRef.current) {
          drop.y += drop.speed * dt;
          drop.x -= drop.speed * 0.22 * dt;
          if (drop.y >= DRILL_HEIGHT - 2) {
            drop.y = 22 + (drop.y % 12);
          }
          if (drop.x < 0) drop.x += DRILL_WIDTH;
          ctx.fillRect(Math.round(drop.x), Math.round(drop.y), 1, drop.len);
        }
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [staticPitchCanvas, managerSheet, ensureNpcSheet, timeOfDay, weather]);

  const updateThumbstick = (clientX: number, clientY: number) => {
    const origin = padOriginRef.current;
    if (!origin) return;
    const maxR = 44;
    const deadzone = maxR * 0.1;
    const dx = clientX - origin.x;
    const dy = clientY - origin.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const ang = Math.atan2(dy, dx);
    const tx = dist > 1 ? Math.cos(ang) * clamped : 0;
    const ty = dist > 1 ? Math.sin(ang) * clamped : 0;
    applyPadThumb(Math.round(tx), Math.round(ty));
    if (dist > deadzone) {
      const mag = Math.min(1, (dist - deadzone) / (maxR - deadzone));
      touchMoveRef.current = {
        x: Math.cos(ang) * mag,
        y: Math.sin(ang) * mag,
      };
    } else {
      touchMoveRef.current = { x: 0, y: 0 };
    }
  };

  const clearThumbstick = () => {
    padPointerIdRef.current = null;
    padOriginRef.current = null;
    touchMoveRef.current = { x: 0, y: 0 };
    setPadBaseOffset({ x: 0, y: 0 });
    applyPadThumb(0, 0);
  };

  const handleToggleMute = () => {
    setSfxMuted((prev) => {
      const next = !prev;
      clubhouseSfx.setMuted(next);
      return next;
    });
  };

  const handleRetry = () => {
    setSessionIndex((n) => n + 1);
  };

  const gradeProgressPct = Math.min(
    100,
    Math.round((hud.score / thresholds.S) * 100),
  );
  const comboMult = getDrillComboMultiplier(drillKind, hud.combo);
  const finalStats = worldRef.current?.stats;
  const canvasW = isMobile ? DRILL_MOBILE_VIEW_W : DRILL_WIDTH;
  const canvasH = isMobile ? DRILL_MOBILE_VIEW_H : DRILL_HEIGHT;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[65] flex items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={
        drillKind === 'rondo' ? '원터치 론도 패스 드릴' : '타깃 크로스 & 피니시 드릴'
      }
      onClick={(e) => {
        if (e.target === e.currentTarget && hud.finished) onClose();
      }}
    >
      <ModalBodyLock active />
      <div
        className="modal-panel w-full max-w-2xl h-[100dvh] sm:h-auto sm:max-h-[96dvh] rounded-none sm:rounded-xl flex flex-col overflow-hidden"
        style={{ wordBreak: 'keep-all' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Compact Drill HUD */}
        <div className="modal-header px-3 py-1.5 sm:py-2 sm:px-4 gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1 rounded border border-emerald-400/45 bg-emerald-500/14 px-2 py-0.5 text-[11px] font-extrabold text-emerald-200 whitespace-nowrap">
              {drillKind === 'rondo' ? (
                <Zap className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              ) : (
                <Target className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              )}
              {drillKind === 'rondo' ? '원터치 론도 패스' : '타깃 크로스 & 피니시'}
            </span>
            <span
              className={`rounded border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                rewardReadyNow
                  ? 'border-emerald-400/40 bg-emerald-500/12 text-emerald-200'
                  : 'border-line bg-canvas text-slate-400'
              }`}
            >
              {rewardReadyNow ? '보상 가능 (B↑)' : `연습 · 다음 보상 ${cooldownRemNow}R`}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={sfxMuted ? '효과음 켜기' : '효과음 끄기'}
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-line bg-canvas text-slate-300 hover:text-white cursor-pointer touch-manipulation"
            >
              {sfxMuted ? (
                <VolumeX className="h-3.5 w-3.5 text-slate-500" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="modal-close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Live Score / Timer / Combo / Grade Gauge Strip */}
        <div className="border-b border-line bg-canvas px-3 py-1 sm:py-1.5 sm:px-4 flex flex-col gap-1 shrink-0">
          <div className="flex items-center justify-between gap-2 tabular-nums">
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="flex items-baseline gap-1">
                <span className="text-[10px] font-bold text-slate-400">시간</span>
                <span
                  className={`font-mono text-sm sm:text-base font-black ${
                    hud.timeRemaining <= 3
                      ? 'text-rose-400'
                      : hud.timeRemaining <= 6
                        ? 'text-amber-300'
                        : 'text-white'
                  }`}
                >
                  {hud.timeRemaining.toFixed(1)}s
                </span>
              </div>

              <div className="h-3.5 w-px bg-line" />

              <div className="flex items-baseline gap-1">
                <span className="text-[10px] font-bold text-slate-400">점수</span>
                <span className="font-mono text-sm sm:text-base font-black text-emerald-300">
                  {hud.score}
                </span>
              </div>

              {hud.combo >= 2 && (
                <span className="inline-flex items-center gap-0.5 rounded border border-amber-400/45 bg-amber-500/15 px-1.5 py-px font-mono text-[10.5px] font-black text-amber-200 whitespace-nowrap">
                  <Flame className="h-3 w-3 shrink-0 text-amber-300" />
                  {hud.combo}연속 · x{comboMult.toFixed(2).replace(/\.00$/, '')}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[10px] font-bold text-slate-400 hidden sm:inline">
                예상 등급
              </span>
              <span
                className={`inline-flex h-6 min-w-6 items-center justify-center rounded border px-1.5 font-display text-xs font-black ${GRADE_BADGE_STYLES[hud.grade]}`}
              >
                {hud.grade}
              </span>
            </div>
          </div>

          {/* Real-time Grade Gauge (C -> B -> A -> S) */}
          <div className="relative h-2 w-full overflow-hidden rounded-full border border-line bg-panel">
            <div
              className={`h-full rounded-full transition-[width] duration-150 ${
                hud.grade === 'S'
                  ? 'bg-amber-400'
                  : hud.grade === 'A'
                    ? 'bg-emerald-400'
                    : hud.grade === 'B'
                      ? 'bg-sky-400'
                      : 'bg-slate-500'
              }`}
              style={{ width: `${gradeProgressPct}%` }}
            />
            <span
              className="pointer-events-none absolute top-0 bottom-0 w-px bg-slate-200/40"
              style={{ left: `${Math.round((thresholds.B / thresholds.S) * 100)}%` }}
              title={`B등급 ${thresholds.B}점`}
            />
            <span
              className="pointer-events-none absolute top-0 bottom-0 w-px bg-slate-200/55"
              style={{ left: `${Math.round((thresholds.A / thresholds.S) * 100)}%` }}
              title={`A등급 ${thresholds.A}점`}
            />
          </div>
          <div className="flex items-center justify-between text-[9.5px] font-mono text-slate-500 tabular-nums">
            <span>C</span>
            <span>B {thresholds.B}</span>
            <span>A {thresholds.A}</span>
            <span className="text-amber-300 font-bold">S {thresholds.S}</span>
          </div>
        </div>

        {/* Main 100dvh Flex Body: Full-bleed Pixel Canvas on Mobile + Gamepad Deck */}
        <div className="flex-1 min-h-0 flex flex-col justify-between sm:block overflow-y-auto p-0 sm:p-3 space-y-1 sm:space-y-2.5 bg-[#070b12]">
          <div className="relative mx-auto w-full overflow-hidden rounded-none sm:rounded-lg border-y sm:border border-line-strong bg-[#0a130e]">
            <div
              className="relative w-full"
              style={{ aspectRatio: `${canvasW} / ${canvasH}` }}
            >
              <canvas
                ref={canvasRef}
                width={canvasW * CHAR_RENDER_RES}
                height={canvasH * CHAR_RENDER_RES}
                onPointerDown={(e) => {
                  if (hud.finished) return;
                  canvasDragRef.current = {
                    pointerId: e.pointerId,
                    originX: e.clientX,
                    originY: e.clientY,
                  };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  const drag = canvasDragRef.current;
                  if (!drag || drag.pointerId !== e.pointerId) return;
                  const dx = e.clientX - drag.originX;
                  const dy = e.clientY - drag.originY;
                  const dist = Math.hypot(dx, dy);
                  if (dist > 6) {
                    const norm = Math.min(1, dist / 34);
                    touchMoveRef.current = {
                      x: (dx / dist) * norm,
                      y: (dy / dist) * norm,
                    };
                  } else {
                    touchMoveRef.current = { x: 0, y: 0 };
                  }
                }}
                onPointerUp={(e) => {
                  if (canvasDragRef.current?.pointerId === e.pointerId) {
                    canvasDragRef.current = null;
                    touchMoveRef.current = { x: 0, y: 0 };
                  }
                }}
                onPointerCancel={(e) => {
                  if (canvasDragRef.current?.pointerId === e.pointerId) {
                    canvasDragRef.current = null;
                    touchMoveRef.current = { x: 0, y: 0 };
                  }
                }}
                className="block h-full w-full select-none touch-none"
                style={{ imageRendering: 'pixelated' }}
              />

              {/* Crisp Native-DPI HTML Mini Nameplates & Floating Score Popups */}
              {!hud.finished && (
                <div className="pointer-events-none absolute inset-0 overflow-hidden">
                  {npcTags.map((tag) => (
                    <div
                      key={tag.id}
                      style={{
                        left: `${tag.leftPct}%`,
                        top: `${tag.topPct}%`,
                      }}
                      className={`absolute -translate-x-1/2 rounded px-1 py-px text-[8.5px] sm:text-[9.5px] font-bold leading-none whitespace-nowrap border ${
                        tag.isTarget
                          ? 'border-emerald-300/80 bg-[#052e16]/90 text-emerald-200'
                          : tag.isDefender
                            ? 'border-amber-400/70 bg-[#2a1a05]/88 text-amber-200'
                            : 'border-slate-500/35 bg-[#080d16]/80 text-slate-200'
                      }`}
                    >
                      {tag.name}
                    </div>
                  ))}

                  {floatingTags.map((ft) => (
                    <div
                      key={ft.id}
                      style={{
                        left: `${ft.leftPct}%`,
                        top: `${ft.topPct}%`,
                        opacity: ft.opacity,
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-full rounded border px-1.5 py-0.5 text-[10px] sm:text-[11px] font-black leading-none whitespace-nowrap shadow-sm ${
                        ft.color === 'amber'
                          ? 'border-amber-300/80 bg-[#1f1606]/95 text-amber-200'
                          : ft.color === 'rose'
                            ? 'border-rose-400/80 bg-[#240a12]/95 text-rose-200'
                            : ft.color === 'sky'
                              ? 'border-sky-400/80 bg-[#071828]/95 text-sky-200'
                              : 'border-emerald-400/80 bg-[#062216]/95 text-emerald-200'
                      }`}
                    >
                      {ft.text}
                    </div>
                  ))}

                  {hud.startBannerActive && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="rounded-md border border-emerald-400/80 bg-[#07131e]/92 px-4 py-1.5 text-center">
                        <div
                          key={hud.countdown}
                          className={`font-display font-black tracking-wider text-emerald-300 tabular-nums ${
                            hud.countdown > 0 ? 'pop-in text-2xl sm:text-3xl' : 'text-base sm:text-lg'
                          }`}
                        >
                          {hud.countdown > 0 ? hud.countdown : 'START!'}
                        </div>
                        <div className="text-[10px] sm:text-[11px] font-bold text-slate-200">
                          {drillKind === 'rondo'
                            ? '초록 링 동료에게 원터치 패스!'
                            : '크로스를 받아 구석 골드 타깃 슈팅!'}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* End-of-Drill Result Overlay */}
              {hud.finished && resultSummary && (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#060a12]/90 p-3">
                  <div className="w-full max-w-md rounded-lg border border-line-strong bg-panel p-3.5 sm:p-4 space-y-2.5 overflow-y-auto max-h-full">
                    <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border font-display text-2xl font-black ${GRADE_BADGE_STYLES[resultSummary.grade]}`}
                        >
                          {resultSummary.grade}
                        </span>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-lg font-black text-white tabular-nums">
                              {resultSummary.score}점
                            </span>
                            {resultSummary.isNewBest && (
                              <span className="inline-flex items-center gap-0.5 rounded border border-amber-400/60 bg-amber-500/20 px-1.5 py-px text-[10px] font-extrabold text-amber-200 whitespace-nowrap">
                                <Award className="h-3 w-3 shrink-0" />
                                신기록!
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            최고 기록{' '}
                            {Math.max(resultSummary.previousBest, resultSummary.score)}점
                          </div>
                        </div>
                      </div>
                      <span className="text-[10.5px] font-bold text-slate-400 whitespace-nowrap">
                        20초 드릴 완료
                      </span>
                    </div>

                    {/* Compact Drill Stats */}
                    {finalStats && (
                      <div className="grid grid-cols-3 gap-1.5 text-center tabular-nums">
                        {drillKind === 'rondo' ? (
                          <>
                            <div className="rounded border border-line bg-canvas py-1.5">
                              <div className="text-[9.5px] text-slate-400">패스 성공</div>
                              <div className="font-mono text-xs font-black text-emerald-300">
                                {finalStats.passesCompleted}회
                              </div>
                            </div>
                            <div className="rounded border border-line bg-canvas py-1.5">
                              <div className="text-[9.5px] text-slate-400">원터치</div>
                              <div className="font-mono text-xs font-black text-amber-300">
                                {finalStats.oneTouchPerfects}회
                              </div>
                            </div>
                            <div className="rounded border border-line bg-canvas py-1.5">
                              <div className="text-[9.5px] text-slate-400">최대 콤보</div>
                              <div className="font-mono text-xs font-black text-sky-300">
                                {finalStats.maxCombo}연속
                              </div>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="rounded border border-line bg-canvas py-1.5">
                              <div className="text-[9.5px] text-slate-400">총 득점</div>
                              <div className="font-mono text-xs font-black text-emerald-300">
                                {finalStats.goalsScored}골
                              </div>
                            </div>
                            <div className="rounded border border-line bg-canvas py-1.5">
                              <div className="text-[9.5px] text-slate-400">골드 명중</div>
                              <div className="font-mono text-xs font-black text-amber-300">
                                {finalStats.goldHits}회
                              </div>
                            </div>
                            <div className="rounded border border-line bg-canvas py-1.5">
                              <div className="text-[9.5px] text-slate-400">최대 콤보</div>
                              <div className="font-mono text-xs font-black text-sky-300">
                                {finalStats.maxCombo}연속
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    {/* Rewards / Practice Status */}
                    <div
                      className={`rounded-md border px-2.5 py-2 space-y-1 text-[11px] ${
                        resultSummary.applied
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                          : 'border-line bg-canvas text-slate-300'
                      }`}
                    >
                      <div className="font-extrabold text-[10.5px] flex items-center justify-between gap-2">
                        <span>
                          {resultSummary.applied
                            ? '훈련 보상 적용 완료 (3라운드 쿨다운)'
                            : resultSummary.reason === 'grade_too_low'
                              ? '연습 세션 · 보상 쿨다운 미소모'
                              : `연습 세션 완료 · 다음 보상까지 ${resultSummary.cooldownRemainingAfter}R`}
                        </span>
                      </div>
                      {resultSummary.rewardLines.map((line, i) => (
                        <div key={i} className="leading-snug">
                          • {line}
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={handleRetry}
                        className="btn-ghost inline-flex min-h-8 items-center gap-1 px-3 py-1 text-xs font-bold whitespace-nowrap"
                      >
                        <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                        다시 도전
                      </button>
                      <button
                        type="button"
                        onClick={onClose}
                        className="btn-primary min-h-8 px-3.5 py-1 text-xs font-extrabold whitespace-nowrap"
                      >
                        훈련장으로 돌아가기
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Dedicated Large Gamepad Deck: Floating Analog Thumbstick + Oversized Pulsing PASS/SHOOT */}
          {!hud.finished && (
            <div className="shrink-0 border-t sm:border sm:rounded-lg border-line bg-panel px-2.5 py-2 sm:px-4 min-h-[156px] flex items-center justify-between gap-2 touch-none select-none">
              {/* Left: 152x152 Floating Analog Joystick Capture Area (116px Base Ring + 48px Knob) */}
              <div
                role="application"
                aria-label="이동 조이스틱"
                onPointerDown={(e) => {
                  e.preventDefault();
                  const rect = e.currentTarget.getBoundingClientRect();
                  const cx = rect.left + rect.width / 2;
                  const cy = rect.top + rect.height / 2;
                  const baseDx = Math.max(-16, Math.min(16, e.clientX - cx));
                  const baseDy = Math.max(-16, Math.min(16, e.clientY - cy));
                  padPointerIdRef.current = e.pointerId;
                  padOriginRef.current = { x: cx + baseDx, y: cy + baseDy };
                  setPadBaseOffset({
                    x: Math.round(baseDx),
                    y: Math.round(baseDy),
                  });
                  e.currentTarget.setPointerCapture(e.pointerId);
                  updateThumbstick(e.clientX, e.clientY);
                }}
                onPointerMove={(e) => {
                  if (padPointerIdRef.current !== e.pointerId) return;
                  e.preventDefault();
                  updateThumbstick(e.clientX, e.clientY);
                }}
                onPointerUp={(e) => {
                  if (padPointerIdRef.current !== e.pointerId) return;
                  clearThumbstick();
                }}
                onPointerCancel={(e) => {
                  if (padPointerIdRef.current !== e.pointerId) return;
                  clearThumbstick();
                }}
                className="relative flex h-[152px] w-[152px] shrink-0 items-center justify-center touch-none select-none"
              >
                <div
                  className="relative flex h-[116px] w-[116px] items-center justify-center rounded-full border border-line-strong bg-[#060a12] shadow-[inset_0_2px_8px_rgba(0,0,0,0.88)]"
                  style={{
                    transform: `translate(${padBaseOffset.x}px, ${padBaseOffset.y}px)`,
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-4 top-1/2 h-px -translate-y-1/2 bg-white/[0.06]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-4 left-1/2 w-px -translate-x-1/2 bg-white/[0.06]"
                  />
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute top-1.5 text-[8px] leading-none ${
                      padDir & 1 ? 'text-emerald-300' : 'text-slate-600'
                    }`}
                  >
                    ▲
                  </span>
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute bottom-1.5 text-[8px] leading-none ${
                      padDir & 2 ? 'text-emerald-300' : 'text-slate-600'
                    }`}
                  >
                    ▼
                  </span>
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute left-1.5 text-[8px] leading-none ${
                      padDir & 4 ? 'text-emerald-300' : 'text-slate-600'
                    }`}
                  >
                    ◀
                  </span>
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute right-1.5 text-[8px] leading-none ${
                      padDir & 8 ? 'text-emerald-300' : 'text-slate-600'
                    }`}
                  >
                    ▶
                  </span>
                  <div
                    ref={attachPadKnob}
                    aria-hidden="true"
                    className="pointer-events-none flex h-12 w-12 items-center justify-center rounded-full border-2 border-emerald-400/70 bg-gradient-to-b from-[#1e314a] to-[#0e1726] shadow-md"
                    style={{ transform: 'translate(0px, 0px)' }}
                  >
                    <span className="h-3 w-3 rounded-full bg-emerald-400/90" />
                  </div>
                </div>
              </div>

              {/* Center: Concise Control Guide (desktop/tablet) */}
              <div className="hidden sm:flex min-w-0 flex-1 flex-col items-center justify-center text-center gap-1 px-1">
                <div className="text-xs font-bold text-slate-200 leading-tight">
                  {drillKind === 'rondo'
                    ? '초록 타깃 동료에게 원터치 패스'
                    : '크로스를 받아 구석 골드 타깃 슈팅'}
                </div>
                <div className="text-[10.5px] text-slate-400 font-mono">
                  WASD / 방향키 이동 · Space / E 킥
                </div>
              </div>

              {/* Mobile Compact Action Hint between Stick & Kick */}
              <div className="flex sm:hidden min-w-0 flex-1 flex-col items-center justify-center text-center gap-1 px-0.5">
                <span
                  className={`rounded-full border px-1.5 py-0.5 text-[9.5px] font-extrabold whitespace-nowrap ${
                    hud.ballInKickRange
                      ? 'border-emerald-300/80 bg-emerald-500/20 text-emerald-200'
                      : 'border-line bg-canvas text-slate-400'
                  }`}
                >
                  {hud.ballInKickRange
                    ? drillKind === 'rondo'
                      ? '⚡ 패스 찬스!'
                      : '🎯 슈팅 찬스!'
                    : '드리블 추격'}
                </span>
                <span className="text-[9px] text-slate-400 leading-tight break-keep">
                  {drillKind === 'rondo' ? '방향 맞추고 킥' : '상하 조준 킥'}
                </span>
              </div>

              {/* Right: Oversized 96x96 Circular PASS / SHOOT Button with Independent Multi-Touch pointerId */}
              <div
                className={`flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-2 bg-[#060a12] p-1.5 transition-colors touch-none select-none ${
                  hud.ballInKickRange
                    ? 'border-emerald-300 shadow-[0_0_16px_rgba(52,211,153,0.55)]'
                    : 'border-line-strong shadow-[inset_0_2px_8px_rgba(0,0,0,0.88)]'
                }`}
              >
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    kickPointerIdRef.current = e.pointerId;
                    kickQueuedRef.current = true;
                  }}
                  onPointerUp={(e) => {
                    if (kickPointerIdRef.current === e.pointerId) {
                      kickPointerIdRef.current = null;
                    }
                  }}
                  onPointerCancel={(e) => {
                    if (kickPointerIdRef.current === e.pointerId) {
                      kickPointerIdRef.current = null;
                    }
                  }}
                  onClick={(e) => {
                    e.currentTarget.blur();
                  }}
                  className={`flex h-full w-full flex-col items-center justify-center rounded-full border bg-gradient-to-b active:translate-y-px cursor-pointer touch-none select-none whitespace-nowrap ${
                    hud.ballInKickRange
                      ? 'border-amber-300/90 from-emerald-500/45 to-emerald-700/35 animate-pulse'
                      : 'border-emerald-400/65 from-emerald-500/28 to-emerald-700/18 active:from-emerald-500/50 active:to-emerald-600/35'
                  }`}
                >
                  <span className="font-display text-[15px] font-black leading-none tracking-[0.1em] text-emerald-100">
                    {drillKind === 'rondo' ? 'PASS' : 'SHOOT'}
                  </span>
                  <span className="mt-1 font-mono text-[8.5px] font-bold leading-none tracking-[0.14em] text-emerald-200/85">
                    KICK
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
