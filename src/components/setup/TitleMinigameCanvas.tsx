import type { RefObject } from 'react';
import { useEffect, useMemo, useRef } from 'react';
import type { ManagerAvatarConfig } from '../../types/game';
import {
  getManagerAvatarRects,
  type PixelManagerAvatarRects,
} from '../common/PixelManagerAvatar';
import {
  createInitialMinigameWorld,
  GOAL_BOTTOM,
  GOAL_DEPTH,
  GOAL_TOP,
  MINIGAME_HEIGHT,
  MINIGAME_WIDTH,
  type MinigameActor,
  type MinigameWorld,
  type NetRippleState,
  pickRivalProfile,
  PITCH_BOTTOM,
  PITCH_CENTER_X,
  PITCH_CENTER_Y,
  PITCH_LEFT,
  PITCH_RIGHT,
  PITCH_TOP,
  resetMinigameScore,
  stepMinigameWorld,
} from '../../engine/titleMinigameEngine';

export interface MinigameTouchInputState {
  moveX: number;
  moveY: number;
  kickQueued: boolean;
}

interface TitleMinigameCanvasProps {
  managerName: string;
  managerAvatar?: Partial<ManagerAvatarConfig> | null;
  clubName: string;
  clubPrimaryColor: string;
  clubSecondaryColor: string;
  paused: boolean;
  resetSignal: number;
  initialPlayerScore?: number;
  initialRivalScore?: number;
  touchInputRef: RefObject<MinigameTouchInputState>;
  onScoreChange?: (playerScore: number, rivalScore: number) => void;
  onPlayerGoal?: () => void;
}

interface SpritePack {
  normal: HTMLCanvasElement;
  kick: HTMLCanvasElement;
  celebrate: HTMLCanvasElement;
  concede: HTMLCanvasElement;
}

interface SpectatorDef {
  x: number;
  y: number;
  shirt: string;
  skin: string;
  hair: string;
  phase: number;
}

const STARS: ReadonlyArray<readonly [number, number, string, number]> = [
  [12, 5, '#e2e8f0', 0.5],
  [36, 8, '#fde68a', 1.4],
  [54, 4, '#94a3b8', 2.2],
  [79, 7, '#e2e8f0', 0.9],
  [104, 5, '#cbd5e1', 3.1],
  [126, 9, '#fde68a', 1.7],
  [294, 6, '#e2e8f0', 2.6],
  [318, 9, '#94a3b8', 0.4],
  [345, 5, '#fde68a', 1.9],
  [370, 7, '#cbd5e1', 3.5],
  [407, 6, '#e2e8f0', 1.1],
];

function rasterizeAvatarRects(
  data: PixelManagerAvatarRects,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const off = document.createElement('canvas');
  off.width = data.width;
  off.height = data.height;
  const ctx = off.getContext('2d');
  if (!ctx) return null;
  for (const r of data.rects) {
    ctx.fillStyle = r.fill;
    ctx.fillRect(r.x, r.y, r.w, 1);
  }
  return off;
}

function buildSpritePack(params: {
  avatar?: Partial<ManagerAvatarConfig> | null;
  clubPrimaryColor: string;
  clubSecondaryColor: string;
}): SpritePack | null {
  const normal = rasterizeAvatarRects(
    getManagerAvatarRects({
      avatar: params.avatar,
      clubPrimaryColor: params.clubPrimaryColor,
      clubSecondaryColor: params.clubSecondaryColor,
      expression: 'default',
      pose: 'default',
    }),
  );
  const kick = rasterizeAvatarRects(
    getManagerAvatarRects({
      avatar: params.avatar,
      clubPrimaryColor: params.clubPrimaryColor,
      clubSecondaryColor: params.clubSecondaryColor,
      expression: 'fierce_glare',
      pose: 'fist_pump',
    }),
  );
  const celebrate = rasterizeAvatarRects(
    getManagerAvatarRects({
      avatar: params.avatar,
      clubPrimaryColor: params.clubPrimaryColor,
      clubSecondaryColor: params.clubSecondaryColor,
      expression: 'cheer_grin',
      pose: 'arms_up_cheer',
    }),
  );
  const concede = rasterizeAvatarRects(
    getManagerAvatarRects({
      avatar: params.avatar,
      clubPrimaryColor: params.clubPrimaryColor,
      clubSecondaryColor: params.clubSecondaryColor,
      expression: 'dizzy_shock',
      pose: 'hands_on_head_despair',
    }),
  );
  if (!normal || !kick || !celebrate || !concede) return null;
  return { normal, kick, celebrate, concede };
}

function buildSpectators(
  clubPrimary: string,
  clubSecondary: string,
  rivalPrimary: string,
): SpectatorDef[] {
  const shirts = [
    clubPrimary,
    clubSecondary,
    '#38bdf8',
    '#fbbf24',
    '#e2e8f0',
    '#34d399',
    rivalPrimary,
    '#818cf8',
  ];
  const skins = ['#fde4d2', '#f8d0b0', '#eab48a', '#c98a5e'];
  const hairs = ['#1e222d', '#3d2b22', '#d9a441', '#8b3a2b'];
  const out: SpectatorDef[] = [];

  // Two tiers inside upper stands (y=24 and y=31), leaving floodlight pylon margins
  const rows = [25, 31];
  for (let rowIdx = 0; rowIdx < rows.length; rowIdx += 1) {
    const y = rows[rowIdx];
    const startX = 44 + rowIdx * 3;
    for (let x = startX; x <= MINIGAME_WIDTH - 46; x += 11) {
      const seed = (x * 37 + rowIdx * 97) % 997;
      // Right half leans slightly toward rival shirt colors, left half toward user club colors
      const shirtPoolIdx =
        x < PITCH_CENTER_X && seed % 3 === 0
          ? 0
          : x >= PITCH_CENTER_X && seed % 3 === 0
            ? 6
            : seed % shirts.length;
      out.push({
        x,
        y,
        shirt: shirts[shirtPoolIdx],
        skin: skins[seed % skins.length],
        hair: hairs[(seed >> 2) % hairs.length],
        phase: (seed % 62) * 0.1,
      });
    }
  }
  return out;
}

function buildStaticStadiumLayer(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const off = document.createElement('canvas');
  off.width = MINIGAME_WIDTH;
  off.height = MINIGAME_HEIGHT;
  const ctx = off.getContext('2d');
  if (!ctx) return null;

  // 1) Night Stadium Sky with ordered pixel dithering (matches RoadToTrebleHeroSvg palette)
  ctx.fillStyle = '#060b14';
  ctx.fillRect(0, 0, MINIGAME_WIDTH, 11);
  ctx.fillStyle = '#091222';
  ctx.fillRect(0, 11, MINIGAME_WIDTH, 10);
  ctx.fillStyle = '#0d1b31';
  ctx.fillRect(0, 21, MINIGAME_WIDTH, 10);
  ctx.fillStyle = '#122440';
  ctx.fillRect(0, 31, MINIGAME_WIDTH, 17);

  for (let x = 0; x < MINIGAME_WIDTH; x += 4) {
    ctx.fillStyle = '#091222';
    ctx.fillRect(x, 10, 2, 1);
    ctx.fillStyle = '#060b14';
    ctx.fillRect(x + 2, 11, 2, 1);
    ctx.fillStyle = '#0d1b31';
    ctx.fillRect(x, 20, 2, 1);
    ctx.fillStyle = '#091222';
    ctx.fillRect(x + 2, 21, 2, 1);
    ctx.fillStyle = '#122440';
    ctx.fillRect(x, 30, 2, 1);
    ctx.fillStyle = '#0d1b31';
    ctx.fillRect(x + 2, 31, 2, 1);
  }

  // Pixel Crescent Moon (upper left)
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(10, 3, 3, 1);
  ctx.fillRect(9, 4, 2, 3);
  ctx.fillStyle = '#fde68a';
  ctx.fillRect(10, 7, 3, 1);
  ctx.fillRect(13, 6, 1, 1);

  // 2) Stadium Bowl & Arched Roof Canopy
  ctx.fillStyle = '#0b1526';
  ctx.fillRect(34, 18, MINIGAME_WIDTH - 68, 22);
  ctx.fillStyle = '#172740';
  ctx.fillRect(36, 17, MINIGAME_WIDTH - 72, 3);
  ctx.fillStyle = '#263e61';
  ctx.fillRect(42, 16, MINIGAME_WIDTH - 84, 1);
  ctx.fillStyle = '#335078';
  ctx.fillRect(50, 15, MINIGAME_WIDTH - 100, 1);

  // Roof support trusses
  ctx.fillStyle = '#13233b';
  for (let tx = 48; tx <= MINIGAME_WIDTH - 48; tx += 28) {
    ctx.fillRect(tx, 20, 1, 18);
  }

  // Spectator tier benches
  ctx.fillStyle = '#101f36';
  ctx.fillRect(38, 22, MINIGAME_WIDTH - 76, 6);
  ctx.fillStyle = '#142642';
  ctx.fillRect(38, 29, MINIGAME_WIDTH - 76, 8);
  ctx.fillStyle = '#1f3659';
  ctx.fillRect(38, 28, MINIGAME_WIDTH - 76, 1);
  ctx.fillRect(38, 37, MINIGAME_WIDTH - 76, 1);

  // Outer pitch dark emerald apron
  ctx.fillStyle = '#0a2b1f';
  ctx.fillRect(0, 47, MINIGAME_WIDTH, MINIGAME_HEIGHT - 47);
  ctx.fillStyle = '#0c3526';
  ctx.fillRect(10, 48, MINIGAME_WIDTH - 20, MINIGAME_HEIGHT - 52);

  // 3) 2-Tone Mowed Emerald Striped Pitch + Ordered Dither Seams
  const pitchW = PITCH_RIGHT - PITCH_LEFT;
  const pitchH = PITCH_BOTTOM - PITCH_TOP;
  const stripeCount = 12;
  const stripeW = pitchW / stripeCount;

  for (let i = 0; i < stripeCount; i += 1) {
    const sx = Math.round(PITCH_LEFT + i * stripeW);
    const nextSx = Math.round(PITCH_LEFT + (i + 1) * stripeW);
    const light = i % 2 === 0;
    ctx.fillStyle = light ? '#15573f' : '#104431';
    ctx.fillRect(sx, PITCH_TOP, nextSx - sx, pitchH);

    // Subtle 1px pixel dither along stripe seam
    if (i > 0) {
      for (let dy = 0; dy < pitchH; dy += 4) {
        ctx.fillStyle = light ? '#104431' : '#15573f';
        ctx.fillRect(sx, PITCH_TOP + dy, 1, 2);
        ctx.fillStyle = light ? '#15573f' : '#104431';
        ctx.fillRect(sx - 1, PITCH_TOP + dy + 2, 1, 2);
      }
    }
  }

  // Subtle horizontal grass mowing sheen + pixel tufts
  ctx.fillStyle = 'rgba(167, 243, 208, 0.04)';
  ctx.fillRect(PITCH_LEFT, PITCH_TOP + 18, pitchW, 20);
  ctx.fillRect(PITCH_LEFT, PITCH_TOP + 62, pitchW, 20);

  const tufts = [
    [68, 62],
    [122, 138],
    [176, 74],
    [244, 132],
    [306, 66],
    [348, 128],
    [94, 108],
    [278, 86],
  ];
  for (const [gx, gy] of tufts) {
    ctx.fillStyle = '#227c5b';
    ctx.fillRect(gx, gy, 1, 2);
    ctx.fillStyle = '#1b6b4e';
    ctx.fillRect(gx + 2, gy + 1, 1, 1);
  }

  // 4) Crisp Chalk Pitch Markings
  ctx.fillStyle = 'rgba(236, 253, 245, 0.82)';
  // Touchlines (top & bottom)
  ctx.fillRect(PITCH_LEFT, PITCH_TOP, pitchW + 1, 1);
  ctx.fillRect(PITCH_LEFT, PITCH_BOTTOM, pitchW + 1, 1);
  // Goal lines (left & right)
  ctx.fillRect(PITCH_LEFT, PITCH_TOP, 1, pitchH + 1);
  ctx.fillRect(PITCH_RIGHT, PITCH_TOP, 1, pitchH + 1);
  // Halfway line
  ctx.fillRect(PITCH_CENTER_X, PITCH_TOP, 1, pitchH + 1);

  // Center circle (pixel-crisp Bresenham/stepped ellipse)
  ctx.strokeStyle = 'rgba(236, 253, 245, 0.78)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(PITCH_CENTER_X + 0.5, PITCH_CENTER_Y + 0.5, 22, 0, Math.PI * 2);
  ctx.stroke();

  // Center kickoff spot
  ctx.fillStyle = '#ecfdf5';
  ctx.fillRect(PITCH_CENTER_X - 1, PITCH_CENTER_Y - 1, 3, 3);

  // Left & Right Penalty Boxes (44x68)
  const penW = 44;
  const penTop = PITCH_CENTER_Y - 34;
  const penH = 68;
  ctx.fillStyle = 'rgba(236, 253, 245, 0.78)';
  // Left penalty box
  ctx.fillRect(PITCH_LEFT, penTop, penW, 1);
  ctx.fillRect(PITCH_LEFT, penTop + penH, penW, 1);
  ctx.fillRect(PITCH_LEFT + penW, penTop, 1, penH + 1);
  // Right penalty box
  ctx.fillRect(PITCH_RIGHT - penW, penTop, penW, 1);
  ctx.fillRect(PITCH_RIGHT - penW, penTop + penH, penW, 1);
  ctx.fillRect(PITCH_RIGHT - penW, penTop, 1, penH + 1);

  // Left & Right Goal Areas (18x42)
  const boxW = 18;
  const boxTop = PITCH_CENTER_Y - 21;
  const boxH = 42;
  ctx.fillRect(PITCH_LEFT, boxTop, boxW, 1);
  ctx.fillRect(PITCH_LEFT, boxTop + boxH, boxW, 1);
  ctx.fillRect(PITCH_LEFT + boxW, boxTop, 1, boxH + 1);

  ctx.fillRect(PITCH_RIGHT - boxW, boxTop, boxW, 1);
  ctx.fillRect(PITCH_RIGHT - boxW, boxTop + boxH, boxW, 1);
  ctx.fillRect(PITCH_RIGHT - boxW, boxTop, 1, boxH + 1);

  // Penalty spots
  ctx.fillStyle = '#ecfdf5';
  ctx.fillRect(PITCH_LEFT + 31, PITCH_CENTER_Y - 1, 2, 2);
  ctx.fillRect(PITCH_RIGHT - 32, PITCH_CENTER_Y - 1, 2, 2);

  // Penalty D-arcs
  ctx.strokeStyle = 'rgba(236, 253, 245, 0.74)';
  ctx.beginPath();
  ctx.arc(PITCH_LEFT + 31.5, PITCH_CENTER_Y + 0.5, 16, -0.72, 0.72);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_RIGHT - 31.5, PITCH_CENTER_Y + 0.5, 16, Math.PI - 0.72, Math.PI + 0.72);
  ctx.stroke();

  // 4 Corner arcs
  ctx.beginPath();
  ctx.arc(PITCH_LEFT + 0.5, PITCH_TOP + 0.5, 5, 0, Math.PI * 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_RIGHT + 0.5, PITCH_TOP + 0.5, 5, Math.PI * 0.5, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_LEFT + 0.5, PITCH_BOTTOM + 0.5, 5, -Math.PI * 0.5, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_RIGHT + 0.5, PITCH_BOTTOM + 0.5, 5, Math.PI, Math.PI * 1.5);
  ctx.stroke();

  // 5) Twin Corner Floodlight Towers (matching RoadToTrebleHeroSvg pixel pylons)
  const drawFloodlightTower = (cx: number) => {
    // Lattice mast
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(cx - 1, 12, 3, 35);
    ctx.fillStyle = '#334155';
    ctx.fillRect(cx, 12, 1, 35);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(cx - 3, 34, 7, 1);
    ctx.fillRect(cx - 4, 41, 9, 1);
    // Lamp housing
    ctx.fillStyle = '#26354d';
    ctx.fillRect(cx - 7, 5, 15, 7);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(cx - 6, 6, 13, 5);
    // Glowing 4x2 lamp bulb grid
    const bulbX = [cx - 5, cx - 2, cx + 1, cx + 4];
    for (let i = 0; i < bulbX.length; i += 1) {
      ctx.fillStyle = i === 1 || i === 2 ? '#ffffff' : '#fef9c3';
      ctx.fillRect(bulbX[i], 6, 2, 2);
      ctx.fillStyle = i === 1 || i === 2 ? '#fef9c3' : '#fde68a';
      ctx.fillRect(bulbX[i], 9, 2, 1);
    }
  };
  drawFloodlightTower(23);
  drawFloodlightTower(MINIGAME_WIDTH - 24);

  return off;
}

function drawFloodlightBeams(
  ctx: CanvasRenderingContext2D,
  time: number,
  isGoal: boolean,
): void {
  const pulse = isGoal
    ? 0.14 + Math.sin(time * 18) * 0.04
    : 0.085 + Math.sin(time * 1.6) * 0.015;

  ctx.save();
  // Left corner diagonal beam onto pitch
  const leftGrad = ctx.createLinearGradient(23, 10, 175, 130);
  leftGrad.addColorStop(0, `rgba(254, 249, 195, ${pulse * 1.5})`);
  leftGrad.addColorStop(0.55, `rgba(253, 230, 138, ${pulse * 0.65})`);
  leftGrad.addColorStop(1, 'rgba(253, 230, 138, 0)');
  ctx.fillStyle = leftGrad;
  ctx.beginPath();
  ctx.moveTo(18, 12);
  ctx.lineTo(29, 12);
  ctx.lineTo(195, 138);
  ctx.lineTo(74, 142);
  ctx.closePath();
  ctx.fill();

  // Right corner diagonal beam onto pitch
  const rightGrad = ctx.createLinearGradient(MINIGAME_WIDTH - 24, 10, 245, 130);
  rightGrad.addColorStop(0, `rgba(224, 242, 254, ${pulse * 1.45})`);
  rightGrad.addColorStop(0.55, `rgba(186, 230, 253, ${pulse * 0.6})`);
  rightGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = rightGrad;
  ctx.beginPath();
  ctx.moveTo(MINIGAME_WIDTH - 30, 12);
  ctx.lineTo(MINIGAME_WIDTH - 19, 12);
  ctx.lineTo(MINIGAME_WIDTH - 74, 142);
  ctx.lineTo(MINIGAME_WIDTH - 195, 138);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCrowdAndFlashes(
  ctx: CanvasRenderingContext2D,
  world: MinigameWorld,
  spectators: readonly SpectatorDef[],
): void {
  const isGoal = world.goalCelebration !== null;
  const t = world.time;

  for (const s of spectators) {
    const jumpOffset = isGoal
      ? Math.round(Math.abs(Math.sin(t * 14 + s.phase)) * 3)
      : Math.sin(t * 3.1 + s.phase) > 0.72
        ? 1
        : 0;
    const baseY = s.y - jumpOffset;

    // Torso / shirt
    ctx.fillStyle = s.shirt;
    ctx.fillRect(s.x - 1, baseY, 4, 3);
    // Head
    ctx.fillStyle = s.skin;
    ctx.fillRect(s.x, baseY - 2, 2, 2);
    // Hair pixel
    ctx.fillStyle = s.hair;
    ctx.fillRect(s.x, baseY - 3, 2, 1);

    // Raised cheering arms during GOAL celebration!
    if (isGoal) {
      ctx.fillStyle = s.skin;
      ctx.fillRect(s.x - 2, baseY - 2, 1, 2);
      ctx.fillRect(s.x + 3, baseY - 2, 1, 2);
    }
  }

  // Sparkling stadium camera flashes
  for (const f of world.cameraFlashes) {
    const alpha = Math.max(0, Math.min(1, f.life / f.maxLife));
    const fx = Math.round(f.x);
    const fy = Math.round(f.y);
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.fillRect(fx, fy - 2, 1, 5);
    ctx.fillRect(fx - 2, fy, 5, 1);
    ctx.fillStyle = `rgba(254, 240, 138, ${alpha * 0.85})`;
    ctx.fillRect(fx, fy, 1, 1);
  }
}

function drawLedAdBoard(
  ctx: CanvasRenderingContext2D,
  world: MinigameWorld,
  clubName: string,
): void {
  const boardX = PITCH_LEFT;
  const boardY = 39;
  const boardW = PITCH_RIGHT - PITCH_LEFT;
  const boardH = 8;
  const isGoal = world.goalCelebration !== null;

  // Dark bezel
  ctx.fillStyle = '#070e1a';
  ctx.fillRect(boardX - 1, boardY, boardW + 2, boardH);
  ctx.fillStyle = isGoal ? '#f59e0b' : '#1e3a5f';
  ctx.fillRect(boardX, boardY, boardW, 1);
  ctx.fillStyle = isGoal ? '#fbbf24' : '#132744';
  ctx.fillRect(boardX, boardY + boardH - 1, boardW, 1);

  ctx.save();
  ctx.beginPath();
  ctx.rect(boardX + 1, boardY + 1, boardW - 2, boardH - 2);
  ctx.clip();

  const cleanClub = (clubName || 'ROAD TO TREBLE').trim().toUpperCase().slice(0, 18);
  const tickerText = isGoal
    ? '★★★   GOAL!   GOAL!   GOAL!   ★★★   '
    : `★ ROAD TO TREBLE ★   ${cleanClub}   ★ MATCHDAY NIGHT ★   1V1 STADIUM   `;

  ctx.font = 'bold 6px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textBaseline = 'middle';
  const unitW = Math.max(120, Math.ceil(ctx.measureText(tickerText).width));
  const offset = Math.floor(world.ledScrollPx) % unitW;

  ctx.fillStyle = isGoal
    ? Math.floor(world.time * 12) % 2 === 0
      ? '#fef08a'
      : '#34d399'
    : '#38bdf8';

  for (let drawX = boardX - offset; drawX < boardX + boardW + unitW; drawX += unitW) {
    ctx.fillText(tickerText, drawX, boardY + 4.5);
  }
  ctx.restore();
}

function drawStadiumScoreboard(
  ctx: CanvasRenderingContext2D,
  world: MinigameWorld,
  managerName: string,
): void {
  const w = 152;
  const h = 15;
  const x = Math.round(PITCH_CENTER_X - w / 2);
  const y = 2;
  const isGoal = world.goalCelebration !== null;

  // Frame
  ctx.fillStyle = '#050a14';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = isGoal ? '#fbbf24' : '#2c466b';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  // Top highlight & corner LEDs
  ctx.fillStyle = '#0b1629';
  ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
  ctx.fillStyle = '#34d399';
  ctx.fillRect(x + 2, y + 2, 2, 2);
  ctx.fillStyle = '#fb7185';
  ctx.fillRect(x + w - 4, y + 2, 2, 2);

  // Center score pill well
  ctx.fillStyle = '#040811';
  ctx.fillRect(PITCH_CENTER_X - 20, y + 2, 40, h - 4);

  const shortMgr =
    managerName.trim().length > 6
      ? `${managerName.trim().slice(0, 6)}..`
      : managerName.trim() || '감독';

  ctx.textBaseline = 'middle';
  const textY = y + h / 2 + 0.5;

  // Left: Manager Name
  ctx.font = 'bold 7px Inter, Pretendard, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(shortMgr, PITCH_CENTER_X - 24, textY);

  // Right: 라이벌
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fda4af';
  ctx.fillText('라이벌', PITCH_CENTER_X + 24, textY);

  // Center Score
  ctx.font = 'bold 9px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'right';
  ctx.fillStyle =
    world.goalCelebration?.scorer === 'player' ? '#fde047' : '#34d399';
  ctx.fillText(String(world.playerScore), PITCH_CENTER_X - 4, textY);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748b';
  ctx.fillText(':', PITCH_CENTER_X, textY - 0.5);

  ctx.textAlign = 'left';
  ctx.fillStyle =
    world.goalCelebration?.scorer === 'rival' ? '#fde047' : '#f8fafc';
  ctx.fillText(String(world.rivalScore), PITCH_CENTER_X + 4, textY);

  ctx.textAlign = 'left';
}

function drawCornerFlags(
  ctx: CanvasRenderingContext2D,
  time: number,
  clubPrimary: string,
): void {
  const corners: ReadonlyArray<readonly [number, number, number]> = [
    [PITCH_LEFT, PITCH_TOP, 1],
    [PITCH_RIGHT, PITCH_TOP, -1],
    [PITCH_LEFT, PITCH_BOTTOM, 1],
    [PITCH_RIGHT, PITCH_BOTTOM, -1],
  ];
  const wave = Math.sin(time * 6.5) > 0 ? 1 : 0;

  for (const [cx, cy, dir] of corners) {
    // Pole
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(cx, cy - 8, 1, 8);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(cx, cy - 7, 1, 7);
    // Fluttering pixel pennant
    ctx.fillStyle = dir > 0 ? clubPrimary : '#fbbf24';
    ctx.fillRect(cx + (dir > 0 ? 1 : -3), cy - 7, 3, 2);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(cx + (dir > 0 ? 4 : -4), cy - 7 + wave, 1, 2);
  }
}

function drawGoalNetAndPosts(
  ctx: CanvasRenderingContext2D,
  side: 'left' | 'right',
  ripple: NetRippleState,
  pass: 'back' | 'front',
): void {
  const isLeft = side === 'left';
  const lineX = isLeft ? PITCH_LEFT : PITCH_RIGHT;
  const backX = isLeft ? PITCH_LEFT - GOAL_DEPTH : PITCH_RIGHT + GOAL_DEPTH;
  const dir = isLeft ? -1 : 1;

  if (pass === 'back') {
    // Dark recessed interior shadow inside goal mouth
    ctx.fillStyle = 'rgba(4, 14, 12, 0.42)';
    const rx = isLeft ? backX : lineX;
    ctx.fillRect(rx, GOAL_TOP, GOAL_DEPTH, GOAL_BOTTOM - GOAL_TOP);

    // Woven pixel grid net mesh with live traveling wave ripple!
    const cols = 4;
    const rows = 9;
    const meshStepY = (GOAL_BOTTOM - GOAL_TOP) / rows;

    const getDisplacedX = (colT: number, y: number): number => {
      if (ripple.intensity <= 0.01) return lineX + dir * GOAL_DEPTH * colT;
      const distY = Math.abs(y - ripple.impactY);
      const wave =
        Math.sin(ripple.phase - distY * 0.24 - colT * 2.2) *
        Math.exp(-distY * 0.045) *
        ripple.intensity *
        colT *
        4.6;
      return lineX + dir * (GOAL_DEPTH * colT + Math.max(-1.8, wave));
    };

    ctx.strokeStyle = 'rgba(203, 213, 225, 0.56)';
    ctx.lineWidth = 1;

    // Horizontal net strands
    for (let r = 0; r <= rows; r += 1) {
      const y = GOAL_TOP + r * meshStepY;
      ctx.beginPath();
      for (let c = 0; c <= cols; c += 1) {
        const colT = c / cols;
        const px = getDisplacedX(colT, y);
        const py = y - colT * 2.2; // subtle top-down 3D depth slant
        if (c === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Vertical net strands
    for (let c = 1; c <= cols; c += 1) {
      const colT = c / cols;
      ctx.beginPath();
      for (let r = 0; r <= rows; r += 1) {
        const y = GOAL_TOP + r * meshStepY;
        const px = getDisplacedX(colT, y);
        const py = y - colT * 2.2;
        if (r === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Back metallic support stanchions
    ctx.fillStyle = '#475569';
    ctx.fillRect(Math.round(backX), GOAL_TOP - 2, 2, GOAL_BOTTOM - GOAL_TOP + 2);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(
      Math.round(isLeft ? backX : lineX),
      GOAL_TOP - 2,
      GOAL_DEPTH,
      1,
    );
    ctx.fillRect(
      Math.round(isLeft ? backX : lineX),
      GOAL_BOTTOM,
      GOAL_DEPTH,
      1,
    );
    return;
  }

  // Front pass: crisp metallic pixel goalposts & crossbar rim
  // Top post
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(lineX - 2, GOAL_TOP - 3, 5, 5);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(lineX - 1, GOAL_TOP - 2, 3, 3);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(lineX - 1, GOAL_TOP, 3, 1);

  // Bottom post
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(lineX - 2, GOAL_BOTTOM - 2, 5, 5);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(lineX - 1, GOAL_BOTTOM - 1, 3, 3);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(lineX - 1, GOAL_BOTTOM + 1, 3, 1);

  // Thin crisp goal mouth crossbar highlight
  ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.fillRect(lineX + (isLeft ? -1 : 1), GOAL_TOP, 1, GOAL_BOTTOM - GOAL_TOP);
}

function drawCharacter(
  ctx: CanvasRenderingContext2D,
  actor: MinigameActor,
  sprites: SpritePack | null,
  ringColor: string,
  world: MinigameWorld,
  who: 'player' | 'rival',
): void {
  const speed = Math.hypot(actor.vx, actor.vy);
  const isMoving = speed > 9;

  // Determine bounce & kick animation offsets
  const isCelebrating = world.goalCelebration?.scorer === who;
  const isConceding =
    world.goalCelebration !== null && world.goalCelebration.scorer !== who;

  let bounceY = 0;
  if (isCelebrating) {
    bounceY = Math.abs(Math.sin(actor.celebrateJumpPhase)) * 7.5;
  } else if (isMoving) {
    bounceY = Math.abs(Math.sin(actor.stepPhase)) * 2.6;
  } else {
    bounceY = (Math.sin(actor.idlePhase) * 0.5 + 0.5) * 0.9;
  }

  // Kick wind-up -> lunge -> follow-through curve
  let kickTilt = 0;
  let kickLungeX = 0;
  let kickLungeY = 0;
  if (actor.kickAnimTimer > 0) {
    const progress = 1 - actor.kickAnimTimer / actor.kickAnimDuration; // 0..1
    if (progress < 0.28) {
      // Wind-up: pull slightly back
      const p = progress / 0.28;
      kickTilt = -Math.sign(actor.kickDirX || 1) * 0.14 * p;
      kickLungeX = -actor.kickDirX * 1.8 * p;
      kickLungeY = -actor.kickDirY * 1.2 * p;
    } else if (progress < 0.65) {
      // Strike: snappy forward lunge
      const p = (progress - 0.28) / 0.37;
      const punch = Math.sin(p * Math.PI);
      kickTilt = Math.sign(actor.kickDirX || 1) * 0.2 * punch;
      kickLungeX = actor.kickDirX * 3.6 * punch;
      kickLungeY = actor.kickDirY * 2.2 * punch;
      bounceY += punch * 1.4;
    } else {
      // Follow-through settle
      const p = 1 - (progress - 0.65) / 0.35;
      kickTilt = Math.sign(actor.kickDirX || 1) * 0.06 * p;
    }
  }

  const gx = Math.round(actor.x);
  const gy = Math.round(actor.y);

  // Subtle team ground indicator ring
  ctx.save();
  ctx.strokeStyle = ringColor;
  ctx.lineWidth = 1;
  ctx.globalAlpha = who === 'player' ? 0.68 : 0.48;
  ctx.beginPath();
  ctx.ellipse(gx, gy + 1.5, 9.5, 4.2, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Dynamic oval ground shadow (shrinks slightly as character hops)
  const shadowScale = Math.max(0.68, 1 - bounceY * 0.04);
  ctx.save();
  ctx.fillStyle = 'rgba(4, 14, 12, 0.56)';
  ctx.beginPath();
  ctx.ellipse(
    gx,
    gy + 1.5,
    8 * shadowScale,
    3.4 * shadowScale,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.restore();

  // Pick expressive pixel sprite frame
  const sprite = sprites
    ? isCelebrating
      ? sprites.celebrate
      : isConceding
        ? sprites.concede
        : actor.kickAnimTimer > 0.04
          ? sprites.kick
          : sprites.normal
    : null;

  if (!sprite) return;

  const flipX = actor.facingX < -0.05 ? -1 : 1;
  const runLean = actor.lean * 0.095;
  const totalTilt = runLean + kickTilt;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(
    Math.round(actor.x + kickLungeX),
    Math.round(actor.y - bounceY + kickLungeY + 2),
  );
  if (Math.abs(totalTilt) > 0.01) {
    ctx.rotate(totalTilt);
  }
  ctx.scale(flipX, 1);
  // Anchor feet right at (0, 0): sprite is 28x34, feet sit at y=33
  ctx.drawImage(sprite, -14, -33);
  ctx.restore();
}

function drawBall(ctx: CanvasRenderingContext2D, world: MinigameWorld): void {
  const ball = world.ball;

  // 1) Speed afterimage trail
  for (const tp of ball.trail) {
    const alpha = Math.max(0, (tp.life / tp.maxLife) * 0.42);
    const tx = Math.round(tp.x);
    const ty = Math.round(tp.y - tp.z * 0.85);
    ctx.fillStyle = `rgba(224, 242, 254, ${alpha})`;
    ctx.fillRect(tx - 3, ty - 3, 6, 6);
  }

  // 2) Separated ground shadow (gives strong 2.5D height cue)
  const shadowScale = Math.max(0.45, 1 - ball.z * 0.022);
  ctx.save();
  ctx.fillStyle = `rgba(4, 14, 12, ${Math.max(0.2, 0.54 - ball.z * 0.012)})`;
  ctx.beginPath();
  ctx.ellipse(
    Math.round(ball.x),
    Math.round(ball.y + 3.2),
    4.6 * shadowScale,
    2.2 * shadowScale,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.restore();

  // 3) Crisp pixel soccer ball with altitude scale pop & rotating pentagon frame
  const bx = Math.round(ball.x);
  const by = Math.round(ball.y - ball.z * 0.85);
  const scale = 1 + Math.min(0.22, ball.z * 0.008);
  const frame = ((Math.floor(ball.spinAngle) % 4) + 4) % 4;

  ctx.save();
  ctx.translate(bx, by);
  if (scale > 1.02) ctx.scale(scale, scale);

  // 9x9 crisp pixel outline + white leather core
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

  // Rotating dark pentagon panel pattern (4 clean frames)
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

function drawFxOverlay(
  ctx: CanvasRenderingContext2D,
  world: MinigameWorld,
): void {
  // Kick swing crescent arcs
  for (const arc of world.swingArcs) {
    const alpha = Math.max(0, arc.life / arc.maxLife);
    ctx.save();
    ctx.translate(Math.round(arc.x), Math.round(arc.y));
    ctx.rotate(arc.angle);
    ctx.strokeStyle = arc.color;
    ctx.globalAlpha = alpha * 0.92;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 9, -0.95, 0.95);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(1, 0, 11, -0.65, 0.65);
    ctx.stroke();
    ctx.restore();
  }

  // Impact spark rings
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

  // Pixel particles (turf dust, sparks, goal fireworks)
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

function drawGoalBanner(
  ctx: CanvasRenderingContext2D,
  world: MinigameWorld,
  managerName: string,
): void {
  const celeb = world.goalCelebration;
  if (!celeb) return;

  const elapsed = celeb.duration - celeb.timer;
  const pop = elapsed < 0.14 ? 0.72 + (elapsed / 0.14) * 0.34 : 1.0;
  const isPlayerGoal = celeb.scorer === 'player';

  ctx.save();
  ctx.translate(PITCH_CENTER_X, PITCH_CENTER_Y - 6);
  ctx.scale(pop, pop);

  const bw = 136;
  const bh = 38;
  // Crisp pixel plaque
  ctx.fillStyle = '#060c18';
  ctx.fillRect(-bw / 2 - 2, -bh / 2 - 2, bw + 4, bh + 4);
  ctx.fillStyle = isPlayerGoal ? '#f59e0b' : '#e11d48';
  ctx.fillRect(-bw / 2 - 1, -bh / 2 - 1, bw + 2, bh + 2);
  ctx.fillStyle = '#0b1426';
  ctx.fillRect(-bw / 2 + 1, -bh / 2 + 1, bw - 2, bh - 2);

  // Corner gold studs
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(-bw / 2 + 3, -bh / 2 + 3, 2, 2);
  ctx.fillRect(bw / 2 - 5, -bh / 2 + 3, 2, 2);
  ctx.fillRect(-bw / 2 + 3, bh / 2 - 5, 2, 2);
  ctx.fillRect(bw / 2 - 5, bh / 2 - 5, 2, 2);

  // Bold GOAL! headline
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = '#0f172a';
  ctx.fillText('GOAL!', 1, -4);
  ctx.fillStyle = isPlayerGoal ? '#fde047' : '#fda4af';
  ctx.fillText('GOAL!', 0, -5);

  // Scorer caption
  const caption = isPlayerGoal
    ? `${managerName.trim().slice(0, 8) || '감독'} 득점!`
    : '라이벌 득점!';
  ctx.font = 'bold 8px Inter, Pretendard, sans-serif';
  ctx.fillStyle = isPlayerGoal ? '#6ee7b7' : '#fecdd3';
  ctx.fillText(caption, 0, 11);

  ctx.restore();
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

export function TitleMinigameCanvas({
  managerName,
  managerAvatar,
  clubName,
  clubPrimaryColor,
  clubSecondaryColor,
  paused,
  resetSignal,
  initialPlayerScore = 0,
  initialRivalScore = 0,
  touchInputRef,
  onScoreChange,
  onPlayerGoal,
}: TitleMinigameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<MinigameWorld>(
    createInitialMinigameWorld(initialPlayerScore, initialRivalScore),
  );
  const keysRef = useRef<Set<string>>(new Set());
  const kickQueuedRef = useRef<boolean>(false);
  const lastResetSignalRef = useRef<number>(resetSignal);

  // Keep latest callbacks/labels in refs so the RAF loop never restarts unnecessarily
  const metaRef = useRef({
    managerName,
    clubName,
    clubPrimaryColor,
    onScoreChange,
    onPlayerGoal,
  });
  metaRef.current = {
    managerName,
    clubName,
    clubPrimaryColor,
    onScoreChange,
    onPlayerGoal,
  };

  const rivalProfile = useMemo(
    () => pickRivalProfile(clubPrimaryColor),
    [clubPrimaryColor],
  );

  // Live reactive pixel manager sprite cache (updates immediately on customizer changes!)
  const playerSprites = useMemo(
    () =>
      buildSpritePack({
        avatar: managerAvatar,
        clubPrimaryColor,
        clubSecondaryColor,
      }),
    [managerAvatar, clubPrimaryColor, clubSecondaryColor],
  );

  const rivalSprites = useMemo(
    () =>
      buildSpritePack({
        avatar: rivalProfile.avatar,
        clubPrimaryColor: rivalProfile.primaryColor,
        clubSecondaryColor: rivalProfile.secondaryColor,
      }),
    [rivalProfile],
  );

  const staticLayer = useMemo(() => buildStaticStadiumLayer(), []);
  const spectators = useMemo(
    () =>
      buildSpectators(
        clubPrimaryColor,
        clubSecondaryColor,
        rivalProfile.primaryColor,
      ),
    [clubPrimaryColor, clubSecondaryColor, rivalProfile.primaryColor],
  );

  const spritesRef = useRef({
    playerSprites,
    rivalSprites,
    staticLayer,
    spectators,
    rivalPrimary: rivalProfile.primaryColor,
  });
  spritesRef.current = {
    playerSprites,
    rivalSprites,
    staticLayer,
    spectators,
    rivalPrimary: rivalProfile.primaryColor,
  };

  const renderFrame = useRef<() => void>(() => {});
  renderFrame.current = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const world = worldRef.current;
    const {
      playerSprites: pSpr,
      rivalSprites: rSpr,
      staticLayer: bg,
      spectators: crowd,
      rivalPrimary,
    } = spritesRef.current;
    const {
      managerName: mgrName,
      clubName: cName,
      clubPrimaryColor: cPrimary,
    } = metaRef.current;

    ctx.imageSmoothingEnabled = false;

    // 1) Static stadium sky + roof + mowed striped pitch + chalk lines + floodlight towers
    if (bg) {
      ctx.drawImage(bg, 0, 0);
    } else {
      ctx.fillStyle = '#060b14';
      ctx.fillRect(0, 0, MINIGAME_WIDTH, MINIGAME_HEIGHT);
    }

    // 2) Twinkling night stars
    for (const [sx, sy, col, phase] of STARS) {
      const a = 0.45 + Math.sin(world.time * 2.4 + phase) * 0.45;
      ctx.fillStyle = col;
      ctx.globalAlpha = Math.max(0.15, Math.min(1, a));
      ctx.fillRect(sx, sy, 1, 1);
    }
    ctx.globalAlpha = 1;

    // 3) Animated Crowd + Camera Flashes + LED Ad-board + Stadium Scoreboard
    drawCrowdAndFlashes(ctx, world, crowd);
    drawLedAdBoard(ctx, world, cName);
    drawStadiumScoreboard(ctx, world, mgrName);

    // 4) Diagonal Floodlight Cones over upper stadium & pitch
    drawFloodlightBeams(ctx, world.time, world.goalCelebration !== null);

    // 5) Corner flags + Goal net back pass (with live wave ripple!)
    drawCornerFlags(ctx, world.time, cPrimary);
    drawGoalNetAndPosts(ctx, 'left', world.netRippleLeft, 'back');
    drawGoalNetAndPosts(ctx, 'right', world.netRippleRight, 'back');

    // 6) Y-sorted 2.5D entities (Player, Rival, Ball)
    const drawOrder: Array<{ y: number; draw: () => void }> = [
      {
        y: world.player.y,
        draw: () =>
          drawCharacter(ctx, world.player, pSpr, '#34d399', world, 'player'),
      },
      {
        y: world.rival.y,
        draw: () =>
          drawCharacter(ctx, world.rival, rSpr, rivalPrimary, world, 'rival'),
      },
      {
        y: world.ball.y + 1,
        draw: () => drawBall(ctx, world),
      },
    ];
    drawOrder.sort((a, b) => a.y - b.y);
    for (const item of drawOrder) {
      item.draw();
    }

    // 7) Goal posts front metallic pass + FX + Goal Celebration Banner
    drawGoalNetAndPosts(ctx, 'left', world.netRippleLeft, 'front');
    drawGoalNetAndPosts(ctx, 'right', world.netRippleRight, 'front');
    drawFxOverlay(ctx, world);
    drawGoalBanner(ctx, world, mgrName);
  };

  // Handle scoreboard reset signal from parent strip
  useEffect(() => {
    if (lastResetSignalRef.current === resetSignal) return;
    lastResetSignalRef.current = resetSignal;
    resetMinigameScore(worldRef.current);
    metaRef.current.onScoreChange?.(0, 0);
    renderFrame.current();
  }, [resetSignal]);

  // Immediately re-render a frame whenever avatar/club visuals change (even while paused behind customizer!)
  useEffect(() => {
    renderFrame.current();
  }, [playerSprites, rivalSprites, spectators, managerName, clubName]);

  // Keyboard listener lifecycle: ONLY attached while active (!paused)
  useEffect(() => {
    if (paused) {
      keysRef.current.clear();
      kickQueuedRef.current = false;
      return;
    }

    const CONTROL_CODES = new Set([
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'Space',
      'KeyZ',
      'Enter',
    ]);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditableElement(e.target)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (!CONTROL_CODES.has(e.code)) return;

      e.preventDefault();
      keysRef.current.add(e.code);
      if (e.code === 'Space' || e.code === 'KeyZ' || e.code === 'Enter') {
        kickQueuedRef.current = true;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const handleBlur = () => {
      keysRef.current.clear();
      kickQueuedRef.current = false;
    };

    window.addEventListener('keydown', handleKeyDown, { passive: false });
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      keysRef.current.clear();
      kickQueuedRef.current = false;
    };
  }, [paused]);

  // requestAnimationFrame game loop: ONLY runs while active (!paused), 100% cleaned up on unmount/pause
  useEffect(() => {
    renderFrame.current();
    if (paused) return;

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const keys = keysRef.current;
      let moveX = 0;
      let moveY = 0;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) moveX -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) moveX += 1;
      if (keys.has('ArrowUp') || keys.has('KeyW')) moveY -= 1;
      if (keys.has('ArrowDown') || keys.has('KeyS')) moveY += 1;

      const touch = touchInputRef.current;
      if (touch) {
        if (Math.abs(touch.moveX) > 0.05 || Math.abs(touch.moveY) > 0.05) {
          moveX = touch.moveX;
          moveY = touch.moveY;
        }
        if (touch.kickQueued) {
          kickQueuedRef.current = true;
          touch.kickQueued = false;
        }
      }

      const kickPressed =
        kickQueuedRef.current ||
        keys.has('Space') ||
        keys.has('KeyZ');
      kickQueuedRef.current = false;

      const stepRes = stepMinigameWorld(
        worldRef.current,
        { moveX, moveY, kickPressed },
        dt,
      );

      if (stepRes.scoredBy) {
        metaRef.current.onScoreChange?.(
          worldRef.current.playerScore,
          worldRef.current.rivalScore,
        );
        if (stepRes.scoredBy === 'player') {
          metaRef.current.onPlayerGoal?.();
        }
      }

      renderFrame.current();
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [paused, touchInputRef]);

  return (
    <canvas
      ref={canvasRef}
      width={MINIGAME_WIDTH}
      height={MINIGAME_HEIGHT}
      aria-label="야간 도트 스타디움 1v1 미니 축구장"
      className="pixel-crisp block w-full aspect-[280/108] select-none bg-[#060b14]"
      style={{ imageRendering: 'pixelated' }}
    />
  );
}
