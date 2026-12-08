import { guardClubKitContrast } from '../components/common/PixelManagerAvatar';
import {
  type PlayerAppearance,
  type PlayerEyeStyleId,
  type PlayerHairStyleId,
  type PlayerHeightTier,
} from '../types/appearance';
import { OUTLINE, PixelGrid } from './clubhouseCharacterSprites';
import { hexToRgba, mixHex, shadeHex } from './clubhousePixelAtlas';
import {
  PITCH_FX_CUE_IDS,
  type PitchFxCueId,
  type PitchSpriteAction,
  type PlayerAgentState,
} from './pitchSimTypes';
import {
  getPlayerAppearanceVisualTokens,
  resolvePlayerAppearance,
  type AppearanceInputPlayer,
  type PlayerAppearanceVisualTokens,
} from './playerAppearanceEngine';

// ============================================================================
// 1. Modular 36x40 10-Pose / 17-Frame Strip & 18-State Action Mapping
// ============================================================================

export const PITCH_SPRITE_CELL_W = 36;
export const PITCH_SPRITE_CELL_H = 40;
export const PITCH_SPRITE_CENTER_X = 18;
export const PITCH_SPRITE_FOOT_Y = 36;
export const PITCH_SPRITE_FRAME_COUNT = 17;
export const PITCH_SPRITE_STRIP_W = PITCH_SPRITE_CELL_W * PITCH_SPRITE_FRAME_COUNT; // 612
export const PITCH_SPRITE_STRIP_H = PITCH_SPRITE_CELL_H * 2; // 80 (Row 0: right, Row 1: left)
export const PITCH_SPRITE_OUTLINE = OUTLINE; // '#141016'
export const MAX_PITCH_FX_SLOTS = 48;

export type PitchHeadView = 'side' | 'front' | 'back';

export type BaseStripPose =
  | 'idle'
  | 'run'
  | 'kick'
  | 'slide_tackle'
  | 'header_jump'
  | 'gk_dive'
  | 'skill_spin'
  | 'skill_feint'
  | 'celebrate'
  | 'duel_clash';

export const BASE_STRIP_POSES: readonly BaseStripPose[] = [
  'idle',
  'run',
  'kick',
  'slide_tackle',
  'header_jump',
  'gk_dive',
  'skill_spin',
  'skill_feint',
  'celebrate',
  'duel_clash',
];

export const PITCH_ACTION_TO_BASE_POSE: Readonly<Record<PitchSpriteAction, BaseStripPose>> = {
  idle: 'idle',
  jog: 'run',
  sprint: 'run',
  dribble_run: 'run',
  shield_scan: 'idle',
  jockey_defend: 'run',
  call_for_ball: 'celebrate',
  pass_kick: 'kick',
  power_kick: 'kick',
  skill_spin: 'skill_spin',
  skill_feint: 'skill_feint',
  skill_stepover: 'run',
  duel_clash: 'duel_clash',
  slide_tackle: 'slide_tackle',
  header_jump: 'header_jump',
  gk_ready: 'idle',
  gk_dive: 'gk_dive',
  celebrate: 'celebrate',
};

export interface PitchHeadAnchor {
  readonly dx: number;
  readonly dy: number;
}

export interface PitchSpriteFrameSpec {
  readonly frameIndex: number;
  readonly action: BaseStripPose;
  readonly localFrame: number;
  readonly headAnchor: PitchHeadAnchor;
  readonly headView: PitchHeadView;
}

export interface PitchSpriteActionSpec {
  readonly action: PitchSpriteAction;
  readonly startFrame: number;
  readonly frameCount: number;
  readonly loop: boolean;
  readonly baseHz: number;
  readonly durationSec: number;
  readonly frames: readonly PitchSpriteFrameSpec[];
}

const BASE_POSE_FRAMES: Readonly<Record<BaseStripPose, readonly PitchSpriteFrameSpec[]>> = {
  idle: [
    {
      frameIndex: 0,
      action: 'idle',
      localFrame: 0,
      headAnchor: { dx: 0, dy: 0 },
      headView: 'side',
    },
    {
      frameIndex: 1,
      action: 'idle',
      localFrame: 1,
      headAnchor: { dx: 0, dy: 1 },
      headView: 'side',
    },
  ],
  run: [
    {
      frameIndex: 2,
      action: 'run',
      localFrame: 0,
      headAnchor: { dx: 2, dy: 0 },
      headView: 'side',
    },
    {
      frameIndex: 3,
      action: 'run',
      localFrame: 1,
      headAnchor: { dx: 3, dy: 1 },
      headView: 'side',
    },
    {
      frameIndex: 4,
      action: 'run',
      localFrame: 2,
      headAnchor: { dx: 2, dy: -1 },
      headView: 'side',
    },
    {
      frameIndex: 5,
      action: 'run',
      localFrame: 3,
      headAnchor: { dx: 3, dy: 0 },
      headView: 'side',
    },
  ],
  kick: [
    {
      frameIndex: 6,
      action: 'kick',
      localFrame: 0,
      headAnchor: { dx: -1, dy: 0 },
      headView: 'side',
    },
    {
      frameIndex: 7,
      action: 'kick',
      localFrame: 1,
      headAnchor: { dx: 2, dy: 1 },
      headView: 'side',
    },
  ],
  slide_tackle: [
    {
      frameIndex: 8,
      action: 'slide_tackle',
      localFrame: 0,
      headAnchor: { dx: -4, dy: 8 },
      headView: 'side',
    },
  ],
  header_jump: [
    {
      frameIndex: 9,
      action: 'header_jump',
      localFrame: 0,
      headAnchor: { dx: 2, dy: -2 },
      headView: 'side',
    },
  ],
  gk_dive: [
    {
      frameIndex: 10,
      action: 'gk_dive',
      localFrame: 0,
      headAnchor: { dx: 4, dy: 8 },
      headView: 'side',
    },
  ],
  skill_spin: [
    {
      frameIndex: 11,
      action: 'skill_spin',
      localFrame: 0,
      headAnchor: { dx: 0, dy: 0 },
      headView: 'back',
    },
    {
      frameIndex: 12,
      action: 'skill_spin',
      localFrame: 1,
      headAnchor: { dx: 0, dy: -1 },
      headView: 'front',
    },
  ],
  skill_feint: [
    {
      frameIndex: 13,
      action: 'skill_feint',
      localFrame: 0,
      headAnchor: { dx: 2, dy: 2 },
      headView: 'side',
    },
  ],
  celebrate: [
    {
      frameIndex: 14,
      action: 'celebrate',
      localFrame: 0,
      headAnchor: { dx: 0, dy: -2 },
      headView: 'front',
    },
  ],
  duel_clash: [
    {
      frameIndex: 15,
      action: 'duel_clash',
      localFrame: 0,
      headAnchor: { dx: 2, dy: 2 },
      headView: 'side',
    },
    {
      frameIndex: 16,
      action: 'duel_clash',
      localFrame: 1,
      headAnchor: { dx: 3, dy: 1 },
      headView: 'side',
    },
  ],
};

export const PITCH_SPRITE_ACTION_SPECS: Readonly<
  Record<PitchSpriteAction, PitchSpriteActionSpec>
> = {
  idle: {
    action: 'idle',
    startFrame: 0,
    frameCount: 2,
    loop: true,
    baseHz: 2.2,
    durationSec: 0.9,
    frames: BASE_POSE_FRAMES.idle,
  },
  jog: {
    action: 'jog',
    startFrame: 2,
    frameCount: 4,
    loop: true,
    baseHz: 6.2,
    durationSec: 0.64,
    frames: BASE_POSE_FRAMES.run,
  },
  sprint: {
    action: 'sprint',
    startFrame: 2,
    frameCount: 4,
    loop: true,
    baseHz: 11.4,
    durationSec: 0.35,
    frames: BASE_POSE_FRAMES.run,
  },
  dribble_run: {
    action: 'dribble_run',
    startFrame: 2,
    frameCount: 4,
    loop: true,
    baseHz: 8.8,
    durationSec: 0.45,
    frames: BASE_POSE_FRAMES.run,
  },
  shield_scan: {
    action: 'shield_scan',
    startFrame: 0,
    frameCount: 2,
    loop: true,
    baseHz: 3.8,
    durationSec: 0.52,
    frames: BASE_POSE_FRAMES.idle,
  },
  jockey_defend: {
    action: 'jockey_defend',
    startFrame: 2,
    frameCount: 2,
    loop: true,
    baseHz: 5.4,
    durationSec: 0.37,
    frames: BASE_POSE_FRAMES.run.slice(0, 2),
  },
  call_for_ball: {
    action: 'call_for_ball',
    startFrame: 14,
    frameCount: 1,
    loop: false,
    baseHz: 0,
    durationSec: 0.60,
    frames: BASE_POSE_FRAMES.celebrate,
  },
  pass_kick: {
    action: 'pass_kick',
    startFrame: 6,
    frameCount: 2,
    loop: false,
    baseHz: 8.2,
    durationSec: 0.24,
    frames: BASE_POSE_FRAMES.kick,
  },
  power_kick: {
    action: 'power_kick',
    startFrame: 6,
    frameCount: 2,
    loop: false,
    baseHz: 10.5,
    durationSec: 0.30,
    frames: BASE_POSE_FRAMES.kick,
  },
  skill_spin: {
    action: 'skill_spin',
    startFrame: 11,
    frameCount: 2,
    loop: true,
    baseHz: 5.2,
    durationSec: 0.62,
    frames: BASE_POSE_FRAMES.skill_spin,
  },
  skill_feint: {
    action: 'skill_feint',
    startFrame: 13,
    frameCount: 1,
    loop: false,
    baseHz: 0,
    durationSec: 0.56,
    frames: BASE_POSE_FRAMES.skill_feint,
  },
  skill_stepover: {
    action: 'skill_stepover',
    startFrame: 2,
    frameCount: 2,
    loop: true,
    baseHz: 10.8,
    durationSec: 0.60,
    frames: BASE_POSE_FRAMES.run.slice(0, 2),
  },
  duel_clash: {
    action: 'duel_clash',
    startFrame: 15,
    frameCount: 2,
    loop: true,
    baseHz: 7.5,
    durationSec: 0.28,
    frames: BASE_POSE_FRAMES.duel_clash,
  },
  slide_tackle: {
    action: 'slide_tackle',
    startFrame: 8,
    frameCount: 1,
    loop: false,
    baseHz: 0,
    durationSec: 0.34,
    frames: BASE_POSE_FRAMES.slide_tackle,
  },
  header_jump: {
    action: 'header_jump',
    startFrame: 9,
    frameCount: 1,
    loop: false,
    baseHz: 0,
    durationSec: 0.38,
    frames: BASE_POSE_FRAMES.header_jump,
  },
  gk_ready: {
    action: 'gk_ready',
    startFrame: 0,
    frameCount: 2,
    loop: true,
    baseHz: 3.2,
    durationSec: 0.62,
    frames: BASE_POSE_FRAMES.idle,
  },
  gk_dive: {
    action: 'gk_dive',
    startFrame: 10,
    frameCount: 1,
    loop: false,
    baseHz: 0,
    durationSec: 0.46,
    frames: BASE_POSE_FRAMES.gk_dive,
  },
  celebrate: {
    action: 'celebrate',
    startFrame: 14,
    frameCount: 1,
    loop: false,
    baseHz: 0,
    durationSec: 1.5,
    frames: BASE_POSE_FRAMES.celebrate,
  },
};

export const PITCH_SPRITE_FRAMES: readonly PitchSpriteFrameSpec[] =
  BASE_STRIP_POSES.flatMap((pose) => BASE_POSE_FRAMES[pose]);

// ============================================================================
// 2. Kit Palette, Clash Guard & Deterministic Appearance Helpers
// ============================================================================

function hashString32(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function parseRgb(hex: string): readonly [number, number, number] {
  const clean = hex.trim().replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return [148, 163, 184];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function colorDistanceHex(hexA: string, hexB: string): number {
  const [r1, g1, b1] = parseRgb(hexA);
  const [r2, g2, b2] = parseRgb(hexB);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

export interface PitchKitPalette {
  readonly primary: string;
  readonly secondary: string;
  readonly topMain: string;
  readonly topShade: string;
  readonly topHighlight: string;
  readonly topAccent: string;
  readonly bottomMain: string;
  readonly bottomShade: string;
  readonly sockMain: string;
  readonly sockShade: string;
  readonly shoeMain: string;
  readonly shoeHighlight: string;
  readonly isGk: boolean;
  readonly gloveMain: string;
  readonly gloveShade: string;
  readonly gloveTrim: string;
  readonly jerseyNumberSeed: number;
}

function resolveGkPrimaryColor(outfieldPrimary: string): string {
  const candidates = ['#eab308', '#22c55e', '#38bdf8', '#f97316'] as const;
  for (const c of candidates) {
    if (colorDistanceHex(outfieldPrimary, c) >= 85) {
      return c;
    }
  }
  return '#eab308';
}

export function resolvePitchKitPalette(
  kitPrimary: string,
  kitSecondary: string,
  isGk: boolean,
  playerId: string,
): PitchKitPalette {
  const h = hashString32(playerId);
  const effectivePrimary = isGk ? resolveGkPrimaryColor(kitPrimary) : kitPrimary;
  const effectiveSecondary = isGk ? '#1e293b' : kitSecondary;
  const guarded = guardClubKitContrast(effectivePrimary, effectiveSecondary);

  const topMain = guarded.primary;
  const topShade = mixHex(shadeHex(topMain, 0.74), guarded.shade, 0.24);
  const topHighlight = mixHex(shadeHex(topMain, 1.2), guarded.highlight, 0.28);
  const topAccent = guarded.trim;

  const bottomMain = isGk
    ? '#1e293b'
    : colorDistanceHex(topMain, '#172030') < 42
      ? '#e2e8f0'
      : '#172030';
  const bottomShade = shadeHex(bottomMain, 0.72);
  const sockMain = topMain;
  const sockShade = topShade;

  const bootPalette = ['#f8fafc', '#38bdf8', '#f43f5e', '#1e293b'] as const;
  const shoeMain = bootPalette[h % bootPalette.length];
  const shoeHighlight = shadeHex(shoeMain, 1.28);

  return {
    primary: topMain,
    secondary: topAccent,
    topMain,
    topShade,
    topHighlight,
    topAccent,
    bottomMain,
    bottomShade,
    sockMain,
    sockShade,
    shoeMain,
    shoeHighlight,
    isGk,
    gloveMain: '#f8fafc',
    gloveShade: '#cbd5e1',
    gloveTrim: '#0ea5e9',
    jerseyNumberSeed: (h % 4) + 1,
  };
}

// ============================================================================
// 3. Modular 36x40 Head & Hair Painter (S/M/L, 6 Skins, 14 Hairs, 5 Eyes)
// ============================================================================

function safeY(y: number): number {
  return Math.max(1, Math.min(PITCH_SPRITE_CELL_H - 2, Math.round(y)));
}

function setHeadPx(
  g: PixelGrid,
  ox: number,
  x: number,
  y: number,
  color: string,
): void {
  g.set(x + ox, safeY(y), color);
}

function spanHead(
  g: PixelGrid,
  ox: number,
  y: number,
  x0: number,
  x1: number,
  color: string,
): void {
  g.span(safeY(y), x0 + ox, x1 + ox, color);
}

function fillRectHead(
  g: PixelGrid,
  ox: number,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  const startY = safeY(y);
  const endY = Math.min(PITCH_SPRITE_CELL_H - 2, startY + Math.max(0, h) - 1);
  for (let row = startY; row <= endY; row += 1) {
    g.span(row, x + ox, x + ox + w - 1, color);
  }
}

function paintPitchFrontEyes(
  g: PixelGrid,
  ox: number,
  headTopY: number,
  eyeStyle: PlayerEyeStyleId,
  tokens: PlayerAppearanceVisualTokens,
): void {
  const eyeY = headTopY + 7;
  const browY = eyeY - 1;
  const mouthY = headTopY + 12;

  if (eyeStyle === 'narrow') {
    spanHead(g, ox, browY, 9, 11, '#261e24');
    spanHead(g, ox, browY, 16, 18, '#261e24');
    spanHead(g, ox, eyeY, 9, 11, OUTLINE);
    spanHead(g, ox, eyeY + 1, 9, 11, '#161822');
    setHeadPx(g, ox, 9, eyeY + 1, '#ffffff');
    setHeadPx(g, ox, 10, eyeY + 1, '#e2e8f0');
    spanHead(g, ox, eyeY, 16, 18, OUTLINE);
    spanHead(g, ox, eyeY + 1, 16, 18, '#161822');
    setHeadPx(g, ox, 18, eyeY + 1, '#ffffff');
    setHeadPx(g, ox, 17, eyeY + 1, '#e2e8f0');
    spanHead(g, ox, mouthY, 13, 14, '#a97464');
    return;
  }

  if (eyeStyle === 'sharp') {
    spanHead(g, ox, browY - 1, 9, 10, OUTLINE);
    setHeadPx(g, ox, 11, browY, OUTLINE);
    spanHead(g, ox, browY - 1, 17, 18, OUTLINE);
    setHeadPx(g, ox, 16, browY, OUTLINE);
    setHeadPx(g, ox, 9, eyeY, '#ffffff');
    setHeadPx(g, ox, 9, eyeY + 1, '#dbe4ee');
    fillRectHead(g, ox, 10, eyeY, 2, 2, '#141724');
    setHeadPx(g, ox, 10, eyeY, '#ffffff');
    setHeadPx(g, ox, 18, eyeY, '#ffffff');
    setHeadPx(g, ox, 18, eyeY + 1, '#dbe4ee');
    fillRectHead(g, ox, 16, eyeY, 2, 2, '#141724');
    setHeadPx(g, ox, 17, eyeY, '#ffffff');
    spanHead(g, ox, mouthY, 13, 14, '#9a6859');
    return;
  }

  if (eyeStyle === 'gentle') {
    spanHead(g, ox, browY - 1, 9, 11, '#36292e');
    spanHead(g, ox, browY - 1, 16, 18, '#36292e');
    fillRectHead(g, ox, 9, eyeY, 1, 3, '#ffffff');
    fillRectHead(g, ox, 10, eyeY, 2, 3, '#1a1726');
    setHeadPx(g, ox, 10, eyeY, '#ffffff');
    setHeadPx(g, ox, 11, eyeY + 2, '#475569');
    fillRectHead(g, ox, 18, eyeY, 1, 3, '#ffffff');
    fillRectHead(g, ox, 16, eyeY, 2, 3, '#1a1726');
    setHeadPx(g, ox, 17, eyeY, '#ffffff');
    setHeadPx(g, ox, 16, eyeY + 2, '#475569');
    setHeadPx(g, ox, 8, mouthY - 1, tokens.skin.blush);
    setHeadPx(g, ox, 19, mouthY - 1, tokens.skin.blush);
    spanHead(g, ox, mouthY, 13, 14, '#b87670');
    return;
  }

  if (eyeStyle === 'wide') {
    spanHead(g, ox, browY - 1, 9, 11, OUTLINE);
    spanHead(g, ox, browY - 1, 16, 18, OUTLINE);
    fillRectHead(g, ox, 9, eyeY - 1, 1, 4, '#ffffff');
    fillRectHead(g, ox, 10, eyeY - 1, 2, 4, '#161822');
    setHeadPx(g, ox, 10, eyeY - 1, '#ffffff');
    setHeadPx(g, ox, 11, eyeY + 2, '#3b82f6');
    fillRectHead(g, ox, 18, eyeY - 1, 1, 4, '#ffffff');
    fillRectHead(g, ox, 16, eyeY - 1, 2, 4, '#161822');
    setHeadPx(g, ox, 17, eyeY - 1, '#ffffff');
    setHeadPx(g, ox, 16, eyeY + 2, '#3b82f6');
    spanHead(g, ox, mouthY, 13, 14, '#c07a72');
    return;
  }

  spanHead(g, ox, browY, 9, 11, OUTLINE);
  spanHead(g, ox, browY, 16, 18, OUTLINE);
  fillRectHead(g, ox, 9, eyeY, 1, 3, '#ffffff');
  setHeadPx(g, ox, 9, eyeY + 2, '#dbe4ee');
  fillRectHead(g, ox, 10, eyeY, 2, 3, '#161822');
  setHeadPx(g, ox, 10, eyeY, '#e2e8f0');
  setHeadPx(g, ox, 11, eyeY + 2, '#334155');
  fillRectHead(g, ox, 18, eyeY, 1, 3, '#ffffff');
  setHeadPx(g, ox, 18, eyeY + 2, '#dbe4ee');
  fillRectHead(g, ox, 16, eyeY, 2, 3, '#161822');
  setHeadPx(g, ox, 17, eyeY, '#e2e8f0');
  setHeadPx(g, ox, 16, eyeY + 2, '#334155');
  spanHead(g, ox, mouthY, 13, 14, '#a97464');
}

function paintPitchSideEye(
  g: PixelGrid,
  ox: number,
  headTopY: number,
  eyeStyle: PlayerEyeStyleId,
): void {
  const eyeY = headTopY + 7;
  const browY = eyeY - 1;
  const mouthY = headTopY + 12;

  if (eyeStyle === 'narrow') {
    spanHead(g, ox, browY, 16, 18, '#261e24');
    spanHead(g, ox, eyeY, 16, 19, OUTLINE);
    spanHead(g, ox, eyeY + 1, 17, 19, '#161822');
    setHeadPx(g, ox, 17, eyeY + 1, '#ffffff');
    setHeadPx(g, ox, 19, eyeY + 1, '#ffffff');
    setHeadPx(g, ox, 19, mouthY, '#a97464');
    return;
  }

  if (eyeStyle === 'sharp') {
    spanHead(g, ox, browY - 1, 16, 17, OUTLINE);
    setHeadPx(g, ox, 18, browY, OUTLINE);
    fillRectHead(g, ox, 17, eyeY, 2, 2, '#141724');
    setHeadPx(g, ox, 17, eyeY, '#ffffff');
    fillRectHead(g, ox, 19, eyeY, 1, 2, '#ffffff');
    setHeadPx(g, ox, 19, mouthY, '#9a6859');
    return;
  }

  if (eyeStyle === 'wide') {
    spanHead(g, ox, browY - 1, 16, 18, OUTLINE);
    fillRectHead(g, ox, 17, eyeY - 1, 2, 4, '#161822');
    setHeadPx(g, ox, 17, eyeY - 1, '#ffffff');
    fillRectHead(g, ox, 19, eyeY - 1, 1, 4, '#ffffff');
    setHeadPx(g, ox, 19, mouthY, '#c07a72');
    return;
  }

  spanHead(g, ox, eyeStyle === 'gentle' ? browY - 1 : browY, 16, 18, OUTLINE);
  fillRectHead(g, ox, 17, eyeY, 2, 3, '#161822');
  setHeadPx(g, ox, 17, eyeY, '#e2e8f0');
  setHeadPx(g, ox, 18, eyeY + 2, '#334155');
  fillRectHead(g, ox, 19, eyeY, 1, 3, '#ffffff');
  setHeadPx(g, ox, 19, mouthY, eyeStyle === 'gentle' ? '#b87670' : '#a97464');
}

function paintPitchFrontHair(
  g: PixelGrid,
  ox: number,
  headTopY: number,
  style: PlayerHairStyleId,
  tokens: PlayerAppearanceVisualTokens,
): void {
  const hy = headTopY;
  const { base: hairBase, highlight: hairHighlight, shadow: hairShadow } =
    tokens.hair;
  const { base: skinBase, highlight: skinHighlight, shadow: skinShadow } =
    tokens.skin;

  if (style === 'bald') {
    spanHead(g, ox, hy - 1, 9, 18, skinBase);
    spanHead(g, ox, hy, 7, 20, skinBase);
    spanHead(g, ox, hy + 1, 6, 21, skinBase);
    fillRectHead(g, ox, 10, hy, 3, 2, skinHighlight);
    spanHead(g, ox, hy, 10, 11, '#ffffff');
    fillRectHead(g, ox, 7, hy + 2, 1, 3, skinShadow);
    fillRectHead(g, ox, 20, hy + 2, 1, 3, skinShadow);
    return;
  }

  if (style === 'buzz') {
    spanHead(g, ox, hy - 1, 8, 19, hairBase);
    spanHead(g, ox, hy, 7, 20, hairBase);
    spanHead(g, ox, hy + 1, 6, 21, hairBase);
    spanHead(g, ox, hy + 2, 6, 21, hairBase);
    spanHead(g, ox, hy + 3, 7, 20, hairShadow);
    spanHead(g, ox, hy, 9, 18, hairHighlight);
    return;
  }

  if (style === 'fade_top') {
    spanHead(g, ox, hy + 1, 6, 7, skinShadow);
    spanHead(g, ox, hy + 2, 6, 7, skinShadow);
    spanHead(g, ox, hy + 1, 20, 21, skinShadow);
    spanHead(g, ox, hy + 2, 20, 21, skinShadow);
    spanHead(g, ox, hy - 3, 9, 18, hairHighlight);
    spanHead(g, ox, hy - 2, 8, 19, hairBase);
    spanHead(g, ox, hy - 1, 8, 19, hairBase);
    spanHead(g, ox, hy, 8, 19, hairBase);
    spanHead(g, ox, hy + 1, 8, 19, hairBase);
    spanHead(g, ox, hy + 2, 8, 19, hairShadow);
    setHeadPx(g, ox, 10, hy - 2, hairHighlight);
    setHeadPx(g, ox, 14, hy - 2, hairHighlight);
    setHeadPx(g, ox, 17, hy - 2, hairHighlight);
    return;
  }

  if (style === 'afro') {
    spanHead(g, ox, hy - 3, 7, 20, hairBase);
    spanHead(g, ox, hy - 2, 5, 22, hairBase);
    spanHead(g, ox, hy - 1, 4, 23, hairBase);
    for (let y = hy; y <= hy + 5; y += 1) {
      spanHead(g, ox, y, 4, 23, hairBase);
    }
    spanHead(g, ox, hy + 6, 5, 7, hairShadow);
    spanHead(g, ox, hy + 6, 20, 22, hairShadow);
    spanHead(g, ox, hy + 7, 5, 6, hairShadow);
    spanHead(g, ox, hy + 7, 21, 22, hairShadow);
    setHeadPx(g, ox, 8, hy - 2, hairHighlight);
    setHeadPx(g, ox, 14, hy - 2, hairHighlight);
    setHeadPx(g, ox, 19, hy - 1, hairHighlight);
    setHeadPx(g, ox, 6, hy, hairHighlight);
    setHeadPx(g, ox, 21, hy, hairHighlight);
    spanHead(g, ox, hy + 2, 8, 19, hairShadow);
    return;
  }

  if (style === 'spiky') {
    spanHead(g, ox, hy - 3, 10, 11, hairHighlight);
    spanHead(g, ox, hy - 3, 15, 16, hairHighlight);
    spanHead(g, ox, hy - 2, 9, 12, hairBase);
    spanHead(g, ox, hy - 2, 13, 18, hairBase);
    spanHead(g, ox, hy - 1, 7, 20, hairBase);
    spanHead(g, ox, hy, 6, 21, hairBase);
    spanHead(g, ox, hy + 1, 6, 21, hairBase);
    spanHead(g, ox, hy + 2, 7, 20, hairShadow);
    setHeadPx(g, ox, 8, hy - 1, hairHighlight);
    setHeadPx(g, ox, 13, hy - 2, hairHighlight);
    setHeadPx(g, ox, 18, hy - 1, hairHighlight);
    fillRectHead(g, ox, 8, hy + 3, 2, 2, hairBase);
    fillRectHead(g, ox, 12, hy + 3, 3, 2, hairBase);
    fillRectHead(g, ox, 17, hy + 3, 2, 2, hairBase);
    return;
  }

  if (style === 'curly') {
    spanHead(g, ox, hy - 3, 8, 19, hairBase);
    spanHead(g, ox, hy - 2, 6, 21, hairBase);
    spanHead(g, ox, hy - 1, 5, 22, hairBase);
    spanHead(g, ox, hy, 5, 22, hairBase);
    spanHead(g, ox, hy + 1, 5, 22, hairBase);
    spanHead(g, ox, hy + 2, 6, 21, hairBase);
    setHeadPx(g, ox, 8, hy - 2, hairHighlight);
    setHeadPx(g, ox, 12, hy - 2, hairHighlight);
    setHeadPx(g, ox, 17, hy - 2, hairHighlight);
    setHeadPx(g, ox, 6, hy, hairHighlight);
    setHeadPx(g, ox, 14, hy, hairHighlight);
    setHeadPx(g, ox, 20, hy, hairHighlight);
    fillRectHead(g, ox, 7, hy + 3, 3, 2, hairBase);
    fillRectHead(g, ox, 11, hy + 3, 4, 2, hairBase);
    fillRectHead(g, ox, 16, hy + 3, 3, 2, hairBase);
    setHeadPx(g, ox, 9, hy + 4, hairHighlight);
    setHeadPx(g, ox, 14, hy + 4, hairHighlight);
    setHeadPx(g, ox, 18, hy + 4, hairHighlight);
    return;
  }

  if (style === 'two_block') {
    spanHead(g, ox, hy - 2, 7, 20, hairBase);
    spanHead(g, ox, hy - 1, 6, 21, hairBase);
    spanHead(g, ox, hy, 5, 22, hairBase);
    spanHead(g, ox, hy + 1, 5, 22, hairBase);
    spanHead(g, ox, hy + 2, 5, 22, hairBase);
    spanHead(g, ox, hy + 3, 6, 21, hairBase);
    spanHead(g, ox, hy + 4, 7, 20, hairBase);
    setHeadPx(g, ox, 11, hy + 4, hairShadow);
    setHeadPx(g, ox, 16, hy + 4, hairShadow);
    spanHead(g, ox, hy, 8, 12, hairHighlight);
    spanHead(g, ox, hy, 15, 19, hairHighlight);
    fillRectHead(g, ox, 5, hy + 3, 2, 3, hairShadow);
    fillRectHead(g, ox, 21, hy + 3, 2, 3, hairShadow);
    return;
  }

  if (style === 'parted') {
    spanHead(g, ox, hy - 2, 7, 20, hairBase);
    spanHead(g, ox, hy - 1, 6, 21, hairBase);
    spanHead(g, ox, hy, 6, 21, hairBase);
    spanHead(g, ox, hy + 1, 6, 21, hairBase);
    spanHead(g, ox, hy + 2, 6, 21, hairBase);
    fillRectHead(g, ox, 15, hy + 2, 2, 3, skinBase);
    spanHead(g, ox, hy + 3, 7, 14, hairBase);
    spanHead(g, ox, hy + 4, 8, 13, hairBase);
    spanHead(g, ox, hy + 3, 17, 20, hairBase);
    spanHead(g, ox, hy + 4, 18, 20, hairBase);
    spanHead(g, ox, hy, 8, 13, hairHighlight);
    spanHead(g, ox, hy, 16, 19, hairHighlight);
    return;
  }

  if (style === 'swept_back') {
    spanHead(g, ox, hy - 3, 9, 18, hairBase);
    spanHead(g, ox, hy - 2, 7, 20, hairBase);
    spanHead(g, ox, hy - 1, 6, 21, hairBase);
    spanHead(g, ox, hy, 6, 21, hairBase);
    spanHead(g, ox, hy + 1, 6, 21, hairShadow);
    spanHead(g, ox, hy - 2, 10, 17, hairHighlight);
    spanHead(g, ox, hy - 1, 9, 18, hairHighlight);
    fillRectHead(g, ox, 6, hy + 2, 2, 3, hairShadow);
    fillRectHead(g, ox, 20, hy + 2, 2, 3, hairShadow);
    return;
  }

  if (style === 'braids') {
    spanHead(g, ox, hy - 2, 8, 19, hairBase);
    spanHead(g, ox, hy - 1, 6, 21, hairBase);
    spanHead(g, ox, hy, 6, 21, hairBase);
    spanHead(g, ox, hy + 1, 6, 21, hairBase);
    spanHead(g, ox, hy + 2, 6, 21, hairShadow);
    fillRectHead(g, ox, 9, hy - 2, 1, 5, hairShadow);
    fillRectHead(g, ox, 13, hy - 2, 2, 5, hairShadow);
    fillRectHead(g, ox, 18, hy - 2, 1, 5, hairShadow);
    fillRectHead(g, ox, 5, hy + 2, 2, 11, hairBase);
    setHeadPx(g, ox, 5, hy + 6, hairHighlight);
    setHeadPx(g, ox, 6, hy + 9, hairShadow);
    setHeadPx(g, ox, 5, hy + 11, hairHighlight);
    fillRectHead(g, ox, 21, hy + 2, 2, 11, hairBase);
    setHeadPx(g, ox, 22, hy + 6, hairHighlight);
    setHeadPx(g, ox, 21, hy + 9, hairShadow);
    setHeadPx(g, ox, 22, hy + 11, hairHighlight);
    return;
  }

  if (style === 'dreads') {
    spanHead(g, ox, hy - 2, 7, 20, hairBase);
    spanHead(g, ox, hy - 1, 5, 22, hairBase);
    spanHead(g, ox, hy, 5, 22, hairBase);
    spanHead(g, ox, hy + 1, 5, 22, hairBase);
    spanHead(g, ox, hy + 2, 6, 21, hairShadow);
    setHeadPx(g, ox, 9, hy - 1, hairHighlight);
    setHeadPx(g, ox, 14, hy - 1, hairHighlight);
    setHeadPx(g, ox, 18, hy - 1, hairHighlight);
    fillRectHead(g, ox, 3, hy + 2, 3, 12, hairBase);
    fillRectHead(g, ox, 4, hy + 5, 1, 8, hairShadow);
    setHeadPx(g, ox, 4, hy + 12, hairHighlight);
    fillRectHead(g, ox, 22, hy + 2, 3, 12, hairBase);
    fillRectHead(g, ox, 23, hy + 5, 1, 8, hairShadow);
    setHeadPx(g, ox, 23, hy + 12, hairHighlight);
    return;
  }

  if (style === 'long_flow') {
    spanHead(g, ox, hy - 2, 7, 20, hairBase);
    spanHead(g, ox, hy - 1, 6, 21, hairBase);
    spanHead(g, ox, hy, 5, 22, hairBase);
    spanHead(g, ox, hy + 1, 5, 22, hairBase);
    spanHead(g, ox, hy + 2, 5, 22, hairBase);
    fillRectHead(g, ox, 14, hy + 2, 1, 2, skinBase);
    spanHead(g, ox, hy, 8, 12, hairHighlight);
    spanHead(g, ox, hy, 16, 19, hairHighlight);
    fillRectHead(g, ox, 4, hy + 3, 3, 12, hairBase);
    fillRectHead(g, ox, 5, hy + 6, 1, 6, hairHighlight);
    fillRectHead(g, ox, 4, hy + 13, 2, 3, hairShadow);
    fillRectHead(g, ox, 21, hy + 3, 3, 12, hairBase);
    fillRectHead(g, ox, 22, hy + 6, 1, 6, hairHighlight);
    fillRectHead(g, ox, 22, hy + 13, 2, 3, hairShadow);
    return;
  }

  if (style === 'ponytail') {
    spanHead(g, ox, hy - 2, 8, 19, hairBase);
    spanHead(g, ox, hy - 1, 6, 21, hairBase);
    spanHead(g, ox, hy, 6, 21, hairBase);
    spanHead(g, ox, hy + 1, 6, 21, hairShadow);
    spanHead(g, ox, hy - 1, 9, 18, hairHighlight);
    setHeadPx(g, ox, 20, hy + 5, '#e2e8f0');
    fillRectHead(g, ox, 21, hy + 5, 3, 9, hairBase);
    fillRectHead(g, ox, 22, hy + 6, 1, 5, hairHighlight);
    fillRectHead(g, ox, 22, hy + 12, 2, 3, hairShadow);
    return;
  }

  // 'short_neat'
  spanHead(g, ox, hy - 2, 8, 19, hairBase);
  spanHead(g, ox, hy - 1, 6, 21, hairBase);
  spanHead(g, ox, hy, 5, 22, hairBase);
  spanHead(g, ox, hy + 1, 5, 22, hairBase);
  spanHead(g, ox, hy + 2, 6, 21, hairBase);
  spanHead(g, ox, hy + 3, 7, 9, hairBase);
  spanHead(g, ox, hy + 3, 11, 16, hairBase);
  spanHead(g, ox, hy + 3, 18, 20, hairBase);
  spanHead(g, ox, hy, 9, 12, hairHighlight);
  spanHead(g, ox, hy, 15, 18, hairHighlight);
  fillRectHead(g, ox, 5, hy + 3, 2, 2, hairShadow);
  fillRectHead(g, ox, 21, hy + 3, 2, 2, hairShadow);
}

function paintPitchSideHair(
  g: PixelGrid,
  ox: number,
  headTopY: number,
  style: PlayerHairStyleId,
  tokens: PlayerAppearanceVisualTokens,
  trail: number,
): void {
  const hy = headTopY;
  const { base: hairBase, highlight: hairHighlight, shadow: hairShadow } =
    tokens.hair;
  const { base: skinBase, highlight: skinHighlight, shadow: skinShadow } =
    tokens.skin;

  if (style === 'bald') {
    spanHead(g, ox, hy - 1, 9, 16, skinBase);
    spanHead(g, ox, hy, 8, 17, skinBase);
    spanHead(g, ox, hy + 1, 11, 14, skinHighlight);
    spanHead(g, ox, hy + 1, 12, 13, '#ffffff');
    spanHead(g, ox, hy + 8, 7, 8, skinShadow);
    return;
  }

  if (style === 'buzz') {
    spanHead(g, ox, hy - 1, 9, 17, hairBase);
    spanHead(g, ox, hy, 7, 18, hairBase);
    spanHead(g, ox, hy + 1, 6, 19, hairBase);
    spanHead(g, ox, hy + 2, 6, 19, hairBase);
    spanHead(g, ox, hy, 10, 16, hairHighlight);
    fillRectHead(g, ox, 6, hy + 3, 4, 6, hairShadow);
    return;
  }

  if (style === 'fade_top') {
    spanHead(g, ox, hy - 3, 8, 18, hairHighlight);
    spanHead(g, ox, hy - 2, 7, 19, hairBase);
    spanHead(g, ox, hy - 1, 7, 19, hairBase);
    spanHead(g, ox, hy, 7, 19, hairBase);
    spanHead(g, ox, hy + 1, 7, 18, hairShadow);
    fillRectHead(g, ox, 6, hy + 2, 3, 5, skinShadow);
    spanHead(g, ox, hy + 2, 9, 13, hairShadow);
    return;
  }

  if (style === 'afro') {
    spanHead(g, ox, hy - 3, 6, 19, hairBase);
    spanHead(g, ox, hy - 2, 4, 21, hairBase);
    for (let y = hy - 1; y <= hy + 5; y += 1) {
      spanHead(g, ox, y, 4, 20, hairBase);
    }
    fillRectHead(g, ox, 4, hy + 6, 5, 5, hairShadow);
    setHeadPx(g, ox, 8, hy - 2, hairHighlight);
    setHeadPx(g, ox, 14, hy - 1, hairHighlight);
    setHeadPx(g, ox, 6, hy + 1, hairHighlight);
    return;
  }

  if (style === 'spiky') {
    spanHead(g, ox, hy - 3, 10, 12, hairHighlight);
    spanHead(g, ox, hy - 3, 15, 17, hairHighlight);
    spanHead(g, ox, hy - 2, 8, 18, hairBase);
    spanHead(g, ox, hy - 1, 6, 19, hairBase);
    spanHead(g, ox, hy, 6, 19, hairBase);
    spanHead(g, ox, hy + 1, 6, 19, hairBase);
    fillRectHead(g, ox, 6, hy + 2, 4, 7, hairShadow);
    spanHead(g, ox, hy + 2, 14, 19, hairBase);
    return;
  }

  if (style === 'swept_back') {
    spanHead(g, ox, hy - 3, 9, 17, hairBase);
    spanHead(g, ox, hy - 2, 7, 19, hairBase);
    spanHead(g, ox, hy - 1, 6, 19, hairBase);
    spanHead(g, ox, hy, 6, 19, hairBase);
    spanHead(g, ox, hy - 1, 9, 17, hairHighlight);
    fillRectHead(g, ox, 6, hy + 1, 4, 8, hairBase);
    fillRectHead(g, ox, 6, hy + 7, 4, 3, hairShadow);
    return;
  }

  if (style === 'ponytail') {
    spanHead(g, ox, hy - 2, 9, 17, hairBase);
    spanHead(g, ox, hy - 1, 7, 19, hairBase);
    spanHead(g, ox, hy, 6, 19, hairBase);
    spanHead(g, ox, hy + 1, 6, 19, hairShadow);
    spanHead(g, ox, hy, 9, 17, hairHighlight);
    fillRectHead(g, ox, 6, hy + 2, 4, 6, hairBase);
    setHeadPx(g, ox, 5, hy + 3, '#e2e8f0');
    const pDrop = trail;
    spanHead(g, ox, hy + 3 + pDrop, 2, 5, hairBase);
    spanHead(g, ox, hy + 4 + pDrop, 1, 5, hairBase);
    spanHead(g, ox, hy + 5 + pDrop, 1, 4, hairHighlight);
    spanHead(g, ox, hy + 6 + pDrop, 2, 4, hairBase);
    spanHead(g, ox, hy + 7 + pDrop, 2, 4, hairBase);
    spanHead(g, ox, hy + 8 + pDrop, 3, 5, hairShadow);
    spanHead(g, ox, hy + 9 + pDrop, 3, 5, hairShadow);
    return;
  }

  if (style === 'long_flow' || style === 'dreads' || style === 'braids') {
    spanHead(g, ox, hy - 2, 9, 17, hairBase);
    spanHead(g, ox, hy - 1, 7, 19, hairBase);
    spanHead(g, ox, hy, 5, 20, hairBase);
    spanHead(g, ox, hy + 1, 5, 20, hairBase);
    spanHead(g, ox, hy + 2, 5, 19, hairBase);
    spanHead(g, ox, hy, 9, 16, hairHighlight);
    const len = style === 'long_flow' ? 14 : 12;
    for (let dy = 3; dy <= len; dy += 1) {
      spanHead(g, ox, hy + dy, 4 - trail, 9, dy > len - 3 ? hairShadow : hairBase);
      if (style === 'dreads' && dy % 3 === 0) {
        setHeadPx(g, ox, 5 - trail, hy + dy, hairHighlight);
      } else if (style === 'braids' && dy % 2 === 0) {
        setHeadPx(g, ox, 6 - trail, hy + dy, hairHighlight);
      }
    }
    if (style === 'long_flow') {
      spanHead(g, ox, hy + 7, 5 - trail, 7 - trail, hairHighlight);
      fillRectHead(g, ox, 10, hy + 5, 2, 6, hairBase);
    }
    return;
  }

  spanHead(g, ox, hy - 2, 9, 17, hairBase);
  spanHead(g, ox, hy - 1, 7, 19, hairBase);
  spanHead(g, ox, hy, 6, 20, hairBase);
  spanHead(g, ox, hy + 1, 5, 20, hairBase);
  spanHead(g, ox, hy + 2, 5, 20, hairBase);
  spanHead(g, ox, hy + 3, 5, 20, hairBase);
  spanHead(g, ox, hy, 9, 16, hairHighlight);
  fillRectHead(g, ox, 5, hy + 4, 5, 5, hairBase);
  fillRectHead(g, ox, 6, hy + 8, 4, 2, hairShadow);
  if (style === 'two_block') {
    spanHead(g, ox, hy + 4, 15, 20, hairBase);
    fillRectHead(g, ox, 10, hy + 4, 2, 3, hairShadow);
  } else if (style === 'curly') {
    spanHead(g, ox, hy - 3, 8, 17, hairBase);
    setHeadPx(g, ox, 9, hy - 2, hairHighlight);
    setHeadPx(g, ox, 16, hy - 2, hairHighlight);
    spanHead(g, ox, hy + 4, 16, 19, hairBase);
  } else {
    spanHead(g, ox, hy + 4, 16, 19, hairBase);
    fillRectHead(g, ox, 11, hy + 4, 2, 4, hairBase);
  }
}

function paintPitchBackHair(
  g: PixelGrid,
  ox: number,
  headTopY: number,
  style: PlayerHairStyleId,
  tokens: PlayerAppearanceVisualTokens,
): void {
  const hy = headTopY;
  const { base: hairBase, highlight: hairHighlight, shadow: hairShadow } =
    tokens.hair;
  const { base: skinBase, highlight: skinHighlight, shadow: skinShadow } =
    tokens.skin;

  if (style === 'bald') {
    spanHead(g, ox, hy - 1, 9, 18, skinBase);
    spanHead(g, ox, hy, 8, 19, skinBase);
    spanHead(g, ox, hy + 1, 7, 20, skinBase);
    for (let y = hy + 2; y <= hy + 9; y += 1) {
      spanHead(g, ox, y, 6, 21, skinBase);
    }
    spanHead(g, ox, hy + 10, 7, 20, skinBase);
    spanHead(g, ox, hy + 11, 8, 19, skinShadow);
    spanHead(g, ox, hy + 12, 10, 17, skinShadow);
    spanHead(g, ox, hy + 1, 10, 14, skinHighlight);
    spanHead(g, ox, hy + 1, 11, 12, '#ffffff');
    return;
  }

  spanHead(g, ox, hy - 1, 9, 18, hairBase);
  spanHead(g, ox, hy, 7, 20, hairBase);
  spanHead(g, ox, hy + 1, 6, 21, hairBase);
  for (let y = hy + 2; y <= hy + 9; y += 1) {
    spanHead(g, ox, y, 5, 22, hairBase);
  }
  spanHead(g, ox, hy + 10, 6, 21, hairBase);
  spanHead(g, ox, hy + 11, 7, 20, hairShadow);
  spanHead(g, ox, hy + 12, 9, 18, hairShadow);
  spanHead(g, ox, hy + 1, 9, 12, hairHighlight);
  spanHead(g, ox, hy + 1, 15, 18, hairHighlight);
  spanHead(g, ox, hy + 2, 11, 16, hairHighlight);

  if (style === 'fade_top') {
    spanHead(g, ox, hy - 3, 9, 18, hairHighlight);
    spanHead(g, ox, hy - 2, 8, 19, hairBase);
    for (let y = hy + 7; y <= hy + 11; y += 1) {
      spanHead(g, ox, y, 6, 21, skinShadow);
    }
    spanHead(g, ox, hy + 7, 10, 17, hairShadow);
    return;
  }

  if (style === 'afro') {
    spanHead(g, ox, hy - 3, 7, 20, hairBase);
    spanHead(g, ox, hy - 2, 5, 22, hairBase);
    for (let y = hy - 1; y <= hy + 8; y += 1) {
      spanHead(g, ox, y, 4, 23, hairBase);
    }
    setHeadPx(g, ox, 9, hy - 2, hairHighlight);
    setHeadPx(g, ox, 16, hy - 1, hairHighlight);
    setHeadPx(g, ox, 6, hy + 2, hairHighlight);
    setHeadPx(g, ox, 21, hy + 2, hairHighlight);
    return;
  }

  if (style === 'spiky') {
    spanHead(g, ox, hy - 3, 10, 11, hairHighlight);
    spanHead(g, ox, hy - 3, 15, 16, hairHighlight);
    spanHead(g, ox, hy - 2, 8, 19, hairBase);
    return;
  }

  if (style === 'curly') {
    spanHead(g, ox, hy - 2, 8, 19, hairBase);
    setHeadPx(g, ox, 6, hy, hairBase);
    setHeadPx(g, ox, 21, hy, hairBase);
    spanHead(g, ox, hy - 1, 10, 17, hairHighlight);
    return;
  }

  if (style === 'ponytail') {
    spanHead(g, ox, hy + 7, 12, 15, '#e2e8f0');
    for (let y = hy + 8; y <= hy + 15; y += 1) {
      spanHead(g, ox, y, 11, 16, y >= hy + 13 ? hairShadow : hairBase);
    }
    spanHead(g, ox, hy + 10, 12, 15, hairHighlight);
    return;
  }

  if (style === 'long_flow' || style === 'dreads' || style === 'braids') {
    const endDy = style === 'long_flow' ? 17 : 15;
    for (let dy = 11; dy <= endDy; dy += 1) {
      spanHead(g, ox, hy + dy, 6, 21, dy >= endDy - 2 ? hairShadow : hairBase);
    }
    if (style === 'dreads' || style === 'braids') {
      fillRectHead(g, ox, 10, hy + 11, 1, 5, hairShadow);
      fillRectHead(g, ox, 14, hy + 11, 1, 5, hairShadow);
      fillRectHead(g, ox, 18, hy + 11, 1, 5, hairShadow);
      setHeadPx(g, ox, 8, hy + 13, hairHighlight);
      setHeadPx(g, ox, 16, hy + 13, hairHighlight);
    } else {
      fillRectHead(g, ox, 10, hy + 11, 1, 5, hairShadow);
      fillRectHead(g, ox, 17, hy + 11, 1, 5, hairShadow);
      spanHead(g, ox, hy + 13, 7, 9, hairHighlight);
      spanHead(g, ox, hy + 13, 18, 20, hairHighlight);
    }
    return;
  }

  if (style === 'two_block') {
    spanHead(g, ox, hy + 10, 7, 20, hairShadow);
    spanHead(g, ox, hy + 11, 9, 18, hairShadow);
  }
}

function paintModularHead(
  g: PixelGrid,
  frameSpec: PitchSpriteFrameSpec,
  tokens: PlayerAppearanceVisualTokens,
  trail: number,
): void {
  const ox = PITCH_SPRITE_CENTER_X - 14 + frameSpec.headAnchor.dx; // 4 + dx
  const headTopY = tokens.heightMetrics.headTopY + frameSpec.headAnchor.dy;
  const { appearance, skin, hair } = tokens;
  const hairCoversEar =
    appearance.hairStyle === 'long_flow' ||
    appearance.hairStyle === 'dreads' ||
    appearance.hairStyle === 'afro';

  if (frameSpec.headView === 'front') {
    if (
      appearance.hairStyle === 'long_flow' ||
      appearance.hairStyle === 'dreads'
    ) {
      fillRectHead(g, ox, 5, headTopY + 5, 18, 12, hair.shadow);
      fillRectHead(g, ox, 6, headTopY + 5, 16, 11, hair.base);
    }
    spanHead(g, ox, headTopY + 2, 8, 19, skin.base);
    spanHead(g, ox, headTopY + 3, 7, 20, skin.base);
    for (let y = headTopY + 4; y <= headTopY + 11; y += 1) {
      spanHead(g, ox, y, 7, 20, skin.base);
    }
    spanHead(g, ox, headTopY + 12, 8, 19, skin.base);
    spanHead(g, ox, headTopY + 13, 9, 18, skin.base);
    spanHead(g, ox, headTopY + 14, 10, 17, skin.shadow);
    spanHead(g, ox, headTopY + 5, 10, 17, skin.highlight);
    setHeadPx(g, ox, 13, headTopY + 10, skin.highlight);

    if (!hairCoversEar) {
      fillRectHead(g, ox, 5, headTopY + 8, 2, 3, skin.base);
      setHeadPx(g, ox, 6, headTopY + 10, skin.shadow);
      fillRectHead(g, ox, 21, headTopY + 8, 2, 3, skin.base);
      setHeadPx(g, ox, 21, headTopY + 10, skin.shadow);
    }

    paintPitchFrontEyes(g, ox, headTopY, appearance.eyeStyle, tokens);
    paintPitchFrontHair(g, ox, headTopY, appearance.hairStyle, tokens);
    return;
  }

  if (frameSpec.headView === 'back') {
    const hidesNape =
      appearance.hairStyle === 'long_flow' ||
      appearance.hairStyle === 'dreads' ||
      appearance.hairStyle === 'braids';
    if (!hidesNape) {
      fillRectHead(g, ox, 5, headTopY + 9, 1, 3, skin.base);
      fillRectHead(g, ox, 22, headTopY + 9, 1, 3, skin.base);
    }
    paintPitchBackHair(g, ox, headTopY, appearance.hairStyle, tokens);
    return;
  }

  // 'side' view
  spanHead(g, ox, headTopY, 8, 17, skin.base);
  spanHead(g, ox, headTopY + 1, 7, 18, skin.base);
  spanHead(g, ox, headTopY + 2, 7, 19, skin.base);
  for (let y = headTopY + 3; y <= headTopY + 10; y += 1) {
    spanHead(g, ox, y, 7, 20, skin.base);
  }
  spanHead(g, ox, headTopY + 11, 8, 19, skin.base);
  spanHead(g, ox, headTopY + 12, 9, 18, skin.base);
  spanHead(g, ox, headTopY + 13, 11, 16, skin.shadow);
  spanHead(g, ox, headTopY + 5, 16, 18, skin.highlight);
  spanHead(g, ox, headTopY + 13, 15, 17, OUTLINE);

  if (!hairCoversEar) {
    fillRectHead(g, ox, 10, headTopY + 8, 2, 3, skin.base);
    setHeadPx(g, ox, 10, headTopY + 9, skin.shadow);
  }

  paintPitchSideEye(g, ox, headTopY, appearance.eyeStyle);
  paintPitchSideHair(g, ox, headTopY, appearance.hairStyle, tokens, trail);
}

// ============================================================================
// 4. Modular 36x40 Body Pose Painters (9 Poses x 15 Frames, Single Outline)
// ============================================================================

function paintSideLeg(
  g: PixelGrid,
  cx: number,
  shortsTopY: number,
  legH: number,
  liftY: number,
  isBack: boolean,
  kit: PitchKitPalette,
  tokens: PlayerAppearanceVisualTokens,
): void {
  const footY = PITCH_SPRITE_FOOT_Y;
  const cleatTop = footY - 1 + liftY;
  const sockTop = cleatTop - 1;
  const calfTop = Math.min(sockTop, shortsTopY + (legH >= 7 ? 3 : 2));
  const shortsH = Math.max(1, calfTop - shortsTopY);

  g.fillRect(
    cx,
    shortsTopY + liftY,
    3,
    shortsH,
    isBack ? kit.bottomShade : kit.bottomMain,
  );
  if (sockTop > calfTop) {
    g.fillRect(
      cx,
      calfTop + liftY,
      3,
      sockTop - calfTop,
      isBack ? tokens.skin.shadow : tokens.skin.base,
    );
  }
  g.fillRect(cx, sockTop + liftY, 3, 1, isBack ? kit.sockShade : kit.sockMain);
  const shoe = isBack ? shadeHex(kit.shoeMain, 0.78) : kit.shoeMain;
  g.span(cleatTop, cx, cx + 3, shoe);
  g.span(cleatTop + 1, cx, cx + 3, shadeHex(shoe, 0.72));
  if (!isBack) g.set(cx + 2, cleatTop, kit.shoeHighlight);
}

function paintHandOrGlove(
  g: PixelGrid,
  x: number,
  y: number,
  w: number,
  h: number,
  isBack: boolean,
  kit: PitchKitPalette,
  tokens: PlayerAppearanceVisualTokens,
): void {
  if (kit.isGk) {
    g.fillRect(x, y, Math.max(2, w), Math.max(2, h), isBack ? kit.gloveShade : kit.gloveMain);
    g.set(x, y, kit.gloveTrim);
  } else {
    g.fillRect(x, y, w, h, isBack ? tokens.skin.shadow : tokens.skin.base);
  }
}

function paintFrontOrBackLeg(
  g: PixelGrid,
  lx: number,
  shortsTopY: number,
  legH: number,
  liftY: number,
  isBackLit: boolean,
  kit: PitchKitPalette,
  tokens: PlayerAppearanceVisualTokens,
): void {
  const footY = PITCH_SPRITE_FOOT_Y;
  const cleatTop = footY - 1 + liftY;
  const sockTop = cleatTop - 1;
  const calfTop = Math.min(sockTop, shortsTopY + (legH >= 7 ? 3 : 2));
  const shortsH = Math.max(1, calfTop - shortsTopY);

  g.fillRect(lx, shortsTopY + liftY, 4, shortsH, kit.bottomMain);
  if (sockTop > calfTop) {
    g.fillRect(lx, calfTop + liftY, 3, sockTop - calfTop, tokens.skin.base);
  }
  g.fillRect(lx, sockTop + liftY, 3, 1, kit.sockMain);
  const shoe = isBackLit ? shadeHex(kit.shoeMain, 0.74) : kit.shoeMain;
  g.fillRect(lx, cleatTop, 4, 2, shoe);
  g.set(lx + 1, cleatTop, kit.shoeHighlight);
}

function paintJerseyNumber(
  g: PixelGrid,
  centerX: number,
  topY: number,
  seed: number,
): void {
  const col = '#f8fafc';
  const n = seed % 4;
  if (n === 0) {
    g.span(topY, centerX - 2, centerX + 1, col);
    g.fillRect(centerX, topY + 1, 2, 2, col);
  } else if (n === 1) {
    g.fillRect(centerX - 1, topY, 2, 3, col);
  } else if (n === 2) {
    g.span(topY, centerX - 2, centerX + 2, col);
    g.set(centerX - 1, topY + 1, col);
    g.set(centerX + 1, topY + 1, col);
    g.span(topY + 2, centerX - 2, centerX + 2, col);
  } else {
    g.span(topY, centerX - 2, centerX + 1, col);
    g.set(centerX + 1, topY + 1, col);
    g.span(topY + 2, centerX - 2, centerX + 1, col);
  }
}

function paintPixelLimbSegment(
  g: PixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickW: number,
  color: string,
): void {
  const dy = y1 - y0;
  const steps = Math.max(1, Math.abs(dy), Math.abs(x1 - x0));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const px = Math.round(x0 + (x1 - x0) * t);
    const py = Math.round(y0 + dy * t);
    g.fillRect(px, py, thickW, 1, color);
  }
}

function paintDiagonalRunLeg(
  g: PixelGrid,
  hipX: number,
  shortsTopY: number,
  kneeX: number,
  kneeY: number,
  footX: number,
  footY: number,
  isBack: boolean,
  kit: PitchKitPalette,
  tokens: PlayerAppearanceVisualTokens,
): void {
  const shortsCol = isBack ? kit.bottomShade : kit.bottomMain;
  const skinCol = isBack ? tokens.skin.shadow : tokens.skin.base;
  const sockCol = isBack ? kit.sockShade : kit.sockMain;
  const shoeCol = isBack ? shadeHex(kit.shoeMain, 0.76) : kit.shoeMain;
  const shoeDark = shadeHex(shoeCol, 0.72);

  // Thigh (hip -> bent knee)
  paintPixelLimbSegment(g, hipX, shortsTopY, kneeX, kneeY, 3, shortsCol);

  // Shin / Calf (knee -> sock above cleat)
  const ankleY = footY - 2;
  const shinMidY = Math.round((kneeY + ankleY) * 0.5);
  const shinMidX = Math.round((kneeX + footX) * 0.5);
  paintPixelLimbSegment(g, kneeX, kneeY, shinMidX, shinMidY, 2, skinCol);
  paintPixelLimbSegment(g, shinMidX, shinMidY, footX, ankleY, 2, sockCol);

  // Angled / Grounded cleat
  const cleatTop = footY - 1;
  g.span(cleatTop, footX - 1, footX + 2, shoeCol);
  g.span(footY, footX - 1, footX + 2, shoeDark);
  if (!isBack) {
    g.set(footX + 1, cleatTop, kit.shoeHighlight);
  }
}

function paintBentArm(
  g: PixelGrid,
  shoulderX: number,
  shoulderY: number,
  elbowX: number,
  elbowY: number,
  handX: number,
  handY: number,
  isBack: boolean,
  kit: PitchKitPalette,
  tokens: PlayerAppearanceVisualTokens,
): void {
  const upperCol = isBack ? kit.topShade : kit.topMain;
  const foreCol = kit.isGk ? upperCol : isBack ? tokens.skin.shadow : tokens.skin.base;
  paintPixelLimbSegment(g, shoulderX, shoulderY, elbowX, elbowY, 2, upperCol);
  if (!isBack) {
    g.set(shoulderX + 1, shoulderY, kit.topHighlight);
  }
  paintPixelLimbSegment(g, elbowX, elbowY, handX, handY, 2, foreCol);
  paintHandOrGlove(
    g,
    handX,
    handY,
    2,
    kit.isGk ? 2 : 1,
    isBack,
    kit,
    tokens,
  );
}

function paintSideTorsoAndNeck(
  g: PixelGrid,
  cx: number,
  headOx: number,
  torsoTopY: number,
  shortsTopY: number,
  headTopY: number,
  kit: PitchKitPalette,
  tokens: PlayerAppearanceVisualTokens,
  leanPx = 0,
): void {
  const spanH = Math.max(1, shortsTopY - torsoTopY);
  for (let ty = torsoTopY; ty < shortsTopY; ty += 1) {
    const shade = ty >= shortsTopY - 2;
    const upperProgress = 1 - (ty - torsoTopY) / spanH;
    const rowShift = Math.round(leanPx * upperProgress);
    const widthEnd =
      ty === torsoTopY + 1 || ty === torsoTopY + 2 ? cx + 4 + rowShift : cx + 3 + rowShift;
    g.span(ty, cx - 4 + rowShift, widthEnd, shade ? kit.topShade : kit.topMain);
  }
  const topShift = leanPx;
  const midShift = Math.round(leanPx * 0.72);
  g.span(torsoTopY + 1, cx - 1 + topShift, cx + 2 + topShift, kit.topHighlight);
  g.span(torsoTopY + 2, cx - 1 + midShift, cx + 3 + midShift, kit.topAccent);
  g.set(cx + 2 + topShift, torsoTopY + 1, '#facc15');
  g.span(shortsTopY - 1, cx - 4, cx + 3, kit.bottomMain);
  g.span(shortsTopY, cx - 4, cx + 3, kit.bottomShade);

  // Continuous neck bridging leaned upper torso up to jaw (headTopY + 13)
  const jawY = headTopY + 13;
  const neckStart = Math.min(torsoTopY - 1, jawY);
  const neckEnd = Math.max(torsoTopY, jawY);
  const neckX = Math.round((cx - 1 + topShift + headOx + 13) * 0.5);
  for (let ny = neckStart; ny <= neckEnd; ny += 1) {
    g.span(ny, neckX - 1, neckX + 1, tokens.skin.shadow);
    g.set(neckX + 1, ny, tokens.skin.base);
  }
}

function paintStandardSidePose(
  g: PixelGrid,
  frameSpec: PitchSpriteFrameSpec,
  tokens: PlayerAppearanceVisualTokens,
  kit: PitchKitPalette,
): void {
  const m = tokens.heightMetrics;
  const cx = PITCH_SPRITE_CENTER_X; // 18
  const headOx = 4 + frameSpec.headAnchor.dx;
  const headTopY = m.headTopY + frameSpec.headAnchor.dy;

  const isIdle = frameSpec.action === 'idle';
  const isRun = frameSpec.action === 'run';
  const isKick = frameSpec.action === 'kick';
  const isFeint = frameSpec.action === 'skill_feint';

  let bob = 0;
  let frontLegDx = 0;
  let backLegDx = 0;
  let frontLift = 0;
  let backLift = 0;
  let backArmDx = 0;
  let fgArmDx = 0;
  let trail = 0;

  if (isRun) {
    // True 4-frame soccer sprint: 15deg forward lean, diagonal thighs/knees, kick-back heels, bent pumping arms
    trail = 1;
    const f = frameSpec.localFrame;
    bob = f === 1 ? 1 : f === 2 ? -1 : 0;
    const leanPx = f === 1 || f === 3 ? 3 : 2;
    const shortsTopY = PITCH_SPRITE_FOOT_Y - m.legH + 1 + bob;
    const torsoTopY = shortsTopY - m.torsoH;
    const shY = torsoTopY + 1;
    const kneeY = Math.min(PITCH_SPRITE_FOOT_Y - 3, shortsTopY + Math.max(2, Math.round(m.legH * 0.48)));

    let backKneeX = cx - 4;
    let backKneeY = kneeY;
    let backFootX = cx - 7;
    let backFootY = PITCH_SPRITE_FOOT_Y - 4;
    let frontKneeX = cx + 4;
    let frontKneeY = kneeY;
    let frontFootX = cx + 5;
    let frontFootY = PITCH_SPRITE_FOOT_Y;

    let bElbowX = cx + 2;
    let bElbowY = shY + 3;
    let bHandX = cx + 6;
    let bHandY = shY + 1;
    let fElbowX = cx - 4;
    let fElbowY = shY + 3;
    let fHandX = cx - 2;
    let fHandY = shY + 5;

    if (f === 0) {
      // Frame 0 (Contact): Front heel strikes ground far forward; trailing leg kicks heel high behind!
      backKneeX = cx - 4;
      backKneeY = kneeY;
      backFootX = cx - 8;
      backFootY = PITCH_SPRITE_FOOT_Y - 4;
      frontKneeX = cx + 4;
      frontKneeY = kneeY;
      frontFootX = cx + 5;
      frontFootY = PITCH_SPRITE_FOOT_Y;
      bElbowX = cx + 4;
      bElbowY = shY + 3;
      bHandX = cx + 7;
      bHandY = shY + 1;
      fElbowX = cx - 5;
      fElbowY = shY + 3;
      fHandX = cx - 2;
      fHandY = shY + 5;
    } else if (f === 1) {
      // Frame 1 (Drive): Deepest forward lean; planted leg pushes while rear knee whips forward
      backKneeX = cx + 2;
      backKneeY = kneeY - 1;
      backFootX = cx - 2;
      backFootY = PITCH_SPRITE_FOOT_Y - 3;
      frontKneeX = cx + 1;
      frontKneeY = kneeY;
      frontFootX = cx - 1;
      frontFootY = PITCH_SPRITE_FOOT_Y;
      bElbowX = cx - 3;
      bElbowY = shY + 3;
      bHandX = cx - 6;
      bHandY = shY + 2;
      fElbowX = cx + 4;
      fElbowY = shY + 3;
      fHandX = cx + 6;
      fHandY = shY;
    } else if (f === 2) {
      // Frame 2 (Flight / Push-Off): High knee drive ahead + full rear diagonal push-off toe on turf
      backKneeX = cx - 4;
      backKneeY = kneeY + 1;
      backFootX = cx - 7;
      backFootY = PITCH_SPRITE_FOOT_Y;
      frontKneeX = cx + 6;
      frontKneeY = kneeY - 1;
      frontFootX = cx + 4;
      frontFootY = PITCH_SPRITE_FOOT_Y - 4;
      bElbowX = cx + 4;
      bElbowY = shY + 2;
      bHandX = cx + 7;
      bHandY = shY;
      fElbowX = cx - 5;
      fElbowY = shY + 2;
      fHandX = cx - 7;
      fHandY = shY + 4;
    } else {
      // Frame 3 (Recovery): Front shin extends forward onto turf while rear heel whips back high
      backKneeX = cx - 5;
      backKneeY = kneeY - 1;
      backFootX = cx - 9;
      backFootY = PITCH_SPRITE_FOOT_Y - 5;
      frontKneeX = cx + 4;
      frontKneeY = kneeY;
      frontFootX = cx + 3;
      frontFootY = PITCH_SPRITE_FOOT_Y;
      bElbowX = cx - 2;
      bElbowY = shY + 3;
      bHandX = cx - 5;
      bHandY = shY + 4;
      fElbowX = cx + 3;
      fElbowY = shY + 4;
      fHandX = cx + 6;
      fHandY = shY + 1;
    }

    paintDiagonalRunLeg(
      g,
      cx - 1,
      shortsTopY,
      backKneeX,
      backKneeY,
      backFootX,
      backFootY,
      true,
      kit,
      tokens,
    );
    paintDiagonalRunLeg(
      g,
      cx,
      shortsTopY,
      frontKneeX,
      frontKneeY,
      frontFootX,
      frontFootY,
      false,
      kit,
      tokens,
    );
    paintBentArm(
      g,
      cx + leanPx,
      shY,
      bElbowX,
      bElbowY,
      bHandX,
      bHandY,
      true,
      kit,
      tokens,
    );
    paintSideTorsoAndNeck(
      g,
      cx,
      headOx,
      torsoTopY,
      shortsTopY,
      headTopY,
      kit,
      tokens,
      leanPx,
    );
    paintModularHead(g, frameSpec, tokens, trail);
    paintBentArm(
      g,
      cx - 1 + leanPx,
      shY,
      fElbowX,
      fElbowY,
      fHandX,
      fHandY,
      false,
      kit,
      tokens,
    );
    return;
  }

  if (isIdle) {
    bob = frameSpec.localFrame === 1 ? 1 : 0;
    frontLegDx = 1;
    backLegDx = -1;
  } else if (isKick) {
    trail = 1;
    if (frameSpec.localFrame === 0) {
      // Planted support foot + kicking foot drawn far back
      bob = 0;
      frontLegDx = -5;
      frontLift = -2;
      backLegDx = 1;
      backLift = 0;
      backArmDx = 3;
      fgArmDx = -3;
    } else {
      // Impact & follow-through swing forward
      bob = 1;
      frontLegDx = 6;
      frontLift = -2;
      backLegDx = -1;
      backLift = 0;
      backArmDx = -3;
      fgArmDx = 4;
    }
  } else if (isFeint) {
    // Low crouched shoulder drop + wide base
    bob = 2;
    frontLegDx = 4;
    backLegDx = -4;
    trail = 1;
    backArmDx = -3;
    fgArmDx = 3;
  }

  const shortsTopY = PITCH_SPRITE_FOOT_Y - m.legH + 1 + bob;
  const torsoTopY = shortsTopY - m.torsoH;
  const sleeveH = Math.max(4, m.torsoH - 2);

  // 1) Legs
  paintSideLeg(
    g,
    cx - 2 + backLegDx,
    shortsTopY,
    m.legH,
    backLift,
    true,
    kit,
    tokens,
  );
  paintSideLeg(
    g,
    cx - 1 + frontLegDx,
    shortsTopY,
    m.legH,
    frontLift,
    false,
    kit,
    tokens,
  );

  // 2) Back arm
  const bArmX = cx + backArmDx;
  g.fillRect(bArmX, torsoTopY + 1, 3, sleeveH, kit.topShade);
  paintHandOrGlove(
    g,
    bArmX,
    torsoTopY + 1 + sleeveH,
    2,
    kit.isGk ? 2 : 1,
    true,
    kit,
    tokens,
  );

  // 3) Torso + Neck bridging smoothly
  paintSideTorsoAndNeck(
    g,
    cx + (isFeint ? 1 : 0),
    headOx,
    torsoTopY,
    shortsTopY,
    headTopY,
    kit,
    tokens,
    isFeint ? 1 : 0,
  );

  // 4) Modular Head
  paintModularHead(g, frameSpec, tokens, trail);

  // 5) Foreground swinging arm
  const fArmX = cx - 2 + fgArmDx;
  g.fillRect(fArmX, torsoTopY + 1, 3, sleeveH, kit.topMain);
  g.fillRect(fArmX + 1, torsoTopY + 1, 1, Math.max(2, sleeveH - 1), kit.topHighlight);
  g.fillRect(fArmX, torsoTopY + 2, 1, sleeveH - 1, kit.topShade);
  g.fillRect(fArmX + 3, torsoTopY + 2, 1, sleeveH - 1, OUTLINE);
  paintHandOrGlove(
    g,
    fArmX + 1,
    torsoTopY + 1 + sleeveH,
    2,
    kit.isGk ? 2 : 1,
    false,
    kit,
    tokens,
  );
}

function paintDuelClashPose(
  g: PixelGrid,
  frameSpec: PitchSpriteFrameSpec,
  tokens: PlayerAppearanceVisualTokens,
  kit: PitchKitPalette,
): void {
  const m = tokens.heightMetrics;
  const cx = PITCH_SPRITE_CENTER_X;
  const headOx = 4 + frameSpec.headAnchor.dx;
  const headTopY = m.headTopY + frameSpec.headAnchor.dy;
  const f = frameSpec.localFrame;
  const bob = f === 0 ? 2 : 1;
  const leanPx = 3;
  const shortsTopY = PITCH_SPRITE_FOOT_Y - m.legH + 1 + bob;
  const torsoTopY = shortsTopY - m.torsoH;
  const shY = torsoTopY + 1;
  const kneeY = Math.min(PITCH_SPRITE_FOOT_Y - 3, shortsTopY + Math.max(2, Math.round(m.legH * 0.46)));

  // Wide low braced stance pushing against opponent shoulder
  paintDiagonalRunLeg(
    g,
    cx - 2,
    shortsTopY,
    cx - 5,
    kneeY,
    f === 0 ? cx - 6 : cx - 7,
    PITCH_SPRITE_FOOT_Y,
    true,
    kit,
    tokens,
  );
  paintDiagonalRunLeg(
    g,
    cx + 1,
    shortsTopY,
    cx + 4,
    kneeY,
    f === 0 ? cx + 4 : cx + 5,
    PITCH_SPRITE_FOOT_Y,
    false,
    kit,
    tokens,
  );

  // Rear balance arm braced outward
  paintBentArm(
    g,
    cx + 1,
    shY,
    cx - 4,
    shY + 3,
    cx - 6,
    shY + 2,
    true,
    kit,
    tokens,
  );

  paintSideTorsoAndNeck(
    g,
    cx + 1,
    headOx,
    torsoTopY,
    shortsTopY,
    headTopY,
    kit,
    tokens,
    leanPx,
  );
  paintModularHead(g, frameSpec, tokens, 1);

  // Foreground shielding shoulder + bent forearm thrust forward into duel
  paintBentArm(
    g,
    cx + 3,
    shY,
    cx + 6,
    shY + 2,
    f === 0 ? cx + 7 : cx + 8,
    shY + 1,
    false,
    kit,
    tokens,
  );
}

function paintSlideTacklePose(
  g: PixelGrid,
  frameSpec: PitchSpriteFrameSpec,
  tokens: PlayerAppearanceVisualTokens,
  kit: PitchKitPalette,
): void {
  const m = tokens.heightMetrics;
  const headOx = 4 + frameSpec.headAnchor.dx; // dx = -4 -> ox = 0
  const headTopY = m.headTopY + frameSpec.headAnchor.dy;
  const hipY = PITCH_SPRITE_FOOT_Y - 3; // 33

  // Support/bracing rear arm planted behind hip
  g.fillRect(8, hipY - 2, 3, 4, kit.topShade);
  paintHandOrGlove(g, 7, hipY + 2, 2, 1, true, kit, tokens);

  // Reclined torso sloping down from neck (x=12..15) toward hips (x=19..23)
  const chestY = Math.max(headTopY + 11, hipY - m.torsoH + 2);
  for (let row = chestY; row <= hipY; row += 1) {
    const prog = (row - chestY) / Math.max(1, hipY - chestY);
    const x0 = Math.round(11 + prog * 6);
    const x1 = Math.round(18 + prog * 5);
    g.span(row, x0, x1, row >= hipY - 1 ? kit.topShade : kit.topMain);
  }
  g.span(chestY + 1, 14, 18, kit.topHighlight);
  g.span(chestY + 2, 15, 19, kit.topAccent);

  // Continuous neck bridging reclined chest & jaw
  const neckTop = Math.min(chestY, headTopY + 12);
  for (let ny = neckTop; ny <= chestY + 1; ny += 1) {
    g.span(ny, headOx + 11, headOx + 14, tokens.skin.base);
  }

  // Trailing tucked knee + cleat grounded at footY = 36
  g.fillRect(15, hipY + 1, 5, 2, kit.bottomShade);
  g.fillRect(14, PITCH_SPRITE_FOOT_Y - 1, 4, 2, shadeHex(kit.shoeMain, 0.78));

  // Extended tackling leg lunging along grass (x=21..33, footY=36)
  g.fillRect(18, hipY, 6, 3, kit.bottomMain);
  g.fillRect(24, hipY + 1, 4, 2, tokens.skin.base);
  g.fillRect(28, hipY + 1, 3, 2, kit.sockMain);
  g.fillRect(30, PITCH_SPRITE_FOOT_Y - 1, 4, 2, kit.shoeMain);
  g.set(32, PITCH_SPRITE_FOOT_Y - 1, kit.shoeHighlight);

  paintModularHead(g, frameSpec, tokens, 1);

  // Forward balance arm
  g.fillRect(15, chestY, 5, 2, kit.topMain);
  paintHandOrGlove(g, 20, chestY, 2, 2, false, kit, tokens);
}

function paintHeaderJumpPose(
  g: PixelGrid,
  frameSpec: PitchSpriteFrameSpec,
  tokens: PlayerAppearanceVisualTokens,
  kit: PitchKitPalette,
): void {
  const m = tokens.heightMetrics;
  const cx = PITCH_SPRITE_CENTER_X;
  const headOx = 4 + frameSpec.headAnchor.dx;
  const headTopY = m.headTopY + frameSpec.headAnchor.dy;
  const airLift = -4;
  const shortsTopY = PITCH_SPRITE_FOOT_Y - m.legH + 1 + airLift;
  const torsoTopY = shortsTopY - m.torsoH;
  const sleeveH = Math.max(4, m.torsoH - 2);

  // Airborne tucked legs (feet lifted cleanly above footY = 36!)
  const paintAirLeg = (lx: number, lift: number, isBack: boolean) => {
    const cleatTop = PITCH_SPRITE_FOOT_Y - 1 + lift;
    const sockTop = cleatTop - 1;
    const calfTop = Math.min(sockTop, shortsTopY + 2);
    g.fillRect(lx, shortsTopY + lift, 3, Math.max(1, calfTop - shortsTopY), isBack ? kit.bottomShade : kit.bottomMain);
    if (sockTop > calfTop) {
      g.fillRect(lx, calfTop + lift, 3, sockTop - calfTop, isBack ? tokens.skin.shadow : tokens.skin.base);
    }
    g.fillRect(lx, sockTop + lift, 3, 1, isBack ? kit.sockShade : kit.sockMain);
    g.span(cleatTop, lx, lx + 3, isBack ? shadeHex(kit.shoeMain, 0.78) : kit.shoeMain);
    g.span(cleatTop + 1, lx, lx + 3, shadeHex(kit.shoeMain, 0.65));
  };
  paintAirLeg(cx - 4, airLift - 1, true);
  paintAirLeg(cx + 1, airLift, false);

  // Back arm thrown backward for aerial leap momentum
  g.fillRect(cx - 6, torsoTopY + 1, 4, sleeveH - 1, kit.topShade);
  paintHandOrGlove(g, cx - 7, torsoTopY + sleeveH - 1, 2, 2, true, kit, tokens);

  paintSideTorsoAndNeck(
    g,
    cx + 1,
    headOx,
    torsoTopY,
    shortsTopY,
    headTopY,
    kit,
    tokens,
  );
  paintModularHead(g, frameSpec, tokens, 1);

  // Leading arm pumping upward/forward
  g.fillRect(cx + 3, torsoTopY, 4, 3, kit.topMain);
  g.span(torsoTopY + 1, cx + 4, cx + 6, kit.topHighlight);
  paintHandOrGlove(g, cx + 6, torsoTopY - 1, 2, 2, false, kit, tokens);
}

function paintGkDivePose(
  g: PixelGrid,
  frameSpec: PitchSpriteFrameSpec,
  tokens: PlayerAppearanceVisualTokens,
  kit: PitchKitPalette,
): void {
  const m = tokens.heightMetrics;
  const headOx = 4 + frameSpec.headAnchor.dx; // dx = 4 -> ox = 8
  const headTopY = m.headTopY + frameSpec.headAnchor.dy;
  const bodyY = headTopY + 10;

  // Outstretched trailing goalkeeper legs + boots to the left (airborne horizontal)
  g.fillRect(2, bodyY + 1, 4, 2, kit.shoeMain);
  g.set(3, bodyY + 1, kit.shoeHighlight);
  g.fillRect(5, bodyY + 1, 3, 2, kit.sockMain);
  g.fillRect(7, bodyY, 4, 3, tokens.skin.base);
  g.fillRect(10, bodyY - 1, 5, 4, kit.bottomMain);
  g.fillRect(10, bodyY + 2, 5, 2, kit.bottomShade);

  // Horizontal diving torso
  g.fillRect(14, bodyY - 2, 9, 6, kit.topMain);
  g.span(bodyY - 1, 15, 22, kit.topHighlight);
  g.span(bodyY + 3, 14, 22, kit.topShade);
  g.span(bodyY, 17, 21, kit.topAccent);

  // Neck bridge to horizontal head
  g.fillRect(headOx + 7, bodyY - 1, 4, 4, tokens.skin.base);

  // Far outstretched arm + prominent padded GK glove
  g.fillRect(22, bodyY - 4, 7, 2, kit.topShade);
  paintHandOrGlove(g, 29, bodyY - 5, 4, 3, true, kit, tokens);

  paintModularHead(g, frameSpec, tokens, 1);

  // Near outstretched arm + prominent padded GK glove reaching toward top corner
  g.fillRect(22, bodyY, 8, 3, kit.topMain);
  g.span(bodyY, 23, 29, kit.topHighlight);
  paintHandOrGlove(g, 30, bodyY - 1, 4, 4, false, kit, tokens);
}

function paintFrontOrBackPose(
  g: PixelGrid,
  frameSpec: PitchSpriteFrameSpec,
  tokens: PlayerAppearanceVisualTokens,
  kit: PitchKitPalette,
): void {
  const m = tokens.heightMetrics;
  const cx = PITCH_SPRITE_CENTER_X;
  const ox = cx - 14 + frameSpec.headAnchor.dx; // 4 + dx
  const bob = frameSpec.headAnchor.dy;
  const headTopY = m.headTopY + bob;
  const shortsTopY = PITCH_SPRITE_FOOT_Y - m.legH + 1 + bob;
  const torsoTopY = shortsTopY - m.torsoH;
  const neckY = torsoTopY - 1;
  const isBack = frameSpec.headView === 'back';
  const isCelebrate = frameSpec.action === 'celebrate';
  const sleeveH = Math.max(4, m.torsoH - 2);

  // 1) Grounded legs anchored at footY = 36
  paintFrontOrBackLeg(
    g,
    ox + 9,
    shortsTopY,
    m.legH,
    isBack ? -1 : 0,
    isBack,
    kit,
    tokens,
  );
  paintFrontOrBackLeg(
    g,
    ox + 15,
    shortsTopY,
    m.legH,
    0,
    false,
    kit,
    tokens,
  );

  // 2) Shorts bridge
  const shortsBridgeH = Math.max(2, m.legH >= 7 ? 3 : 2);
  g.fillRect(ox + 9, shortsTopY - 1, 10, shortsBridgeH, kit.bottomMain);
  g.fillRect(ox + 13, shortsTopY, 2, 2, OUTLINE);

  // 3) Arms (either raised celebratory V-arms below crown, or dynamic spin arms)
  if (isCelebrate) {
    // Left raised arm reaching chest/cheek height (strictly below crown so L < M < S holds!)
    const handTopY = headTopY + 3;
    const armBottomY = torsoTopY + 2;
    for (let y = handTopY + 2; y <= armBottomY; y += 1) {
      const prog = (y - (handTopY + 2)) / Math.max(1, armBottomY - (handTopY + 2));
      const lx = Math.round(ox + 4 + prog * 3);
      const rx = Math.round(ox + 21 - prog * 3);
      g.fillRect(lx, y, 3, 1, kit.topMain);
      g.fillRect(rx, y, 3, 1, kit.topMain);
    }
    paintHandOrGlove(g, ox + 3, handTopY, 3, 2, false, kit, tokens);
    paintHandOrGlove(g, ox + 22, handTopY, 3, 2, false, kit, tokens);
  } else {
    g.fillRect(ox + 6, torsoTopY + 1, 3, sleeveH, kit.topMain);
    paintHandOrGlove(g, ox + 6, torsoTopY + 1 + sleeveH, 2, kit.isGk ? 2 : 1, false, kit, tokens);
    g.fillRect(ox + 19, torsoTopY + 1, 3, sleeveH, kit.topMain);
    paintHandOrGlove(g, ox + 20, torsoTopY + 1 + sleeveH, 2, kit.isGk ? 2 : 1, false, kit, tokens);
  }

  // 4) Torso
  g.span(torsoTopY, ox + 9, ox + 18, kit.topMain);
  for (let ty = torsoTopY + 1; ty < shortsTopY; ty += 1) {
    g.span(ty, ox + 9, ox + 18, ty >= shortsTopY - 1 ? kit.topShade : kit.topMain);
  }
  g.span(torsoTopY + 1, ox + 10, ox + 17, kit.topHighlight);
  g.span(torsoTopY, ox + 12, ox + 15, kit.topAccent);
  if (isBack) {
    paintJerseyNumber(g, ox + 14, torsoTopY + 2, kit.jerseyNumberSeed);
  } else {
    g.span(torsoTopY + 2, ox + 10, ox + 17, kit.topAccent);
    g.span(torsoTopY + 2, ox + 11, ox + 16, '#ffffff');
    g.fillRect(ox + 15, torsoTopY + 1, 2, 2, '#facc15');
  }

  // 5) Continuous Neck
  g.span(neckY - 1, ox + 12, ox + 15, tokens.skin.shadow);
  g.span(neckY, ox + 12, ox + 15, tokens.skin.shadow);
  g.span(neckY + 1, ox + 13, ox + 14, tokens.skin.base);

  // 6) Head + Hair
  paintModularHead(g, frameSpec, tokens, 0);
}

// ============================================================================
// 5. Public Pure Pixel Grid Bakers, Bounds & Deterministic Hashers
// ============================================================================

export interface PitchSpriteFrameBakeInput {
  readonly frameIndex: number;
  readonly appearance: PlayerAppearance;
  readonly kitPrimary: string;
  readonly kitSecondary: string;
  readonly isGk: boolean;
  readonly playerId?: string;
}

export function bakePitchPlayerFrameGrid(
  input: PitchSpriteFrameBakeInput,
): PixelGrid {
  const clampedIdx = Math.max(
    0,
    Math.min(PITCH_SPRITE_FRAME_COUNT - 1, Math.floor(input.frameIndex)),
  );
  const frameSpec = PITCH_SPRITE_FRAMES[clampedIdx];
  const tokens = getPlayerAppearanceVisualTokens(input.appearance);
  const kit = resolvePitchKitPalette(
    input.kitPrimary,
    input.kitSecondary,
    input.isGk,
    input.playerId ?? `${input.appearance.height}:${input.appearance.hairStyle}`,
  );

  const g = new PixelGrid(PITCH_SPRITE_CELL_W, PITCH_SPRITE_CELL_H);

  if (frameSpec.action === 'slide_tackle') {
    paintSlideTacklePose(g, frameSpec, tokens, kit);
  } else if (frameSpec.action === 'header_jump') {
    paintHeaderJumpPose(g, frameSpec, tokens, kit);
  } else if (frameSpec.action === 'gk_dive') {
    paintGkDivePose(g, frameSpec, tokens, kit);
  } else if (frameSpec.action === 'duel_clash') {
    paintDuelClashPose(g, frameSpec, tokens, kit);
  } else if (frameSpec.headView === 'front' || frameSpec.headView === 'back') {
    paintFrontOrBackPose(g, frameSpec, tokens, kit);
  } else {
    paintStandardSidePose(g, frameSpec, tokens, kit);
  }

  // Single 4-connected outline pass AFTER compositing body + head!
  g.applyOuterOutline(OUTLINE);
  return g;
}

export function bakePitchPlayerAllFrameGrids(
  input: Omit<PitchSpriteFrameBakeInput, 'frameIndex'>,
): PixelGrid[] {
  const frames: PixelGrid[] = [];
  for (let i = 0; i < PITCH_SPRITE_FRAME_COUNT; i += 1) {
    frames.push(bakePitchPlayerFrameGrid({ ...input, frameIndex: i }));
  }
  return frames;
}

export interface PixelGridBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly pixelCount: number;
  readonly outlineCount: number;
}

export function computePixelGridBounds(grid: PixelGrid): PixelGridBounds {
  let minX = grid.w;
  let maxX = -1;
  let minY = grid.h;
  let maxY = -1;
  let pixelCount = 0;
  let outlineCount = 0;

  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      const col = grid.get(x, y);
      if (!col) continue;
      pixelCount += 1;
      if (col === OUTLINE) outlineCount += 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  return { minX, maxX, minY, maxY, pixelCount, outlineCount };
}

export function hashPixelGrid(grid: PixelGrid): number {
  let h = 2166136261;
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      const col = grid.get(x, y) ?? '';
      for (let i = 0; i < col.length; i += 1) {
        h ^= col.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      h ^= (x * 31 + y * 17) & 0xff;
      h = Math.imul(h, 16777619);
    }
  }
  return h >>> 0;
}

// ============================================================================
// 6. 612x80 Offscreen Strip Prebaking & Live-Sub-Safe playerId Cache Manager
// ============================================================================

export interface PitchSpriteStripCanvas {
  width: number;
  height: number;
  getContext(contextId: '2d'): CanvasRenderingContext2D | null;
}

export interface PitchSpriteBakeRequest {
  readonly playerId: string;
  readonly kitPrimary: string;
  readonly kitSecondary: string;
  readonly isGk: boolean;
  readonly appearance?: PlayerAppearance;
  readonly player?: AppearanceInputPlayer;
}

export interface BakedPitchSpriteEntry {
  readonly cacheKey: string;
  readonly playerId: string;
  readonly appearance: PlayerAppearance;
  readonly heightTier: PlayerHeightTier;
  readonly kit: PitchKitPalette;
  readonly canvas: PitchSpriteStripCanvas | null;
  readonly frameGrids: readonly PixelGrid[];
}

export function makePitchSpriteCacheKey(
  playerId: string,
  kitPrimary: string,
  kitSecondary: string,
  isGk: boolean,
): string {
  return `${playerId}|${kitPrimary}|${kitSecondary}|${isGk}`;
}

function flushGridCellToStrip(
  ctx: CanvasRenderingContext2D,
  grid: PixelGrid,
  destX: number,
  destY: number,
  flipX: boolean,
  action: BaseStripPose,
): void {
  // Subtle crisp pixel ground shadow in rows 36..38
  const isAirborne = action === 'header_jump' || action === 'gk_dive';
  const shadowAlpha = isAirborne ? 'rgba(9, 13, 22, 0.22)' : 'rgba(9, 13, 22, 0.36)';
  const shadowSoftAlpha = isAirborne ? 'rgba(9, 13, 22, 0.12)' : 'rgba(9, 13, 22, 0.2)';
  const shadowW = action === 'slide_tackle' ? 22 : action === 'gk_dive' ? 18 : 14;
  const shadowCenter =
    action === 'slide_tackle' ? 20 : action === 'gk_dive' ? 18 : PITCH_SPRITE_CENTER_X;
  const rawLeft = shadowCenter - Math.floor(shadowW / 2);
  const drawLeft = flipX ? grid.w - (rawLeft + shadowW) : rawLeft;

  ctx.fillStyle = shadowAlpha;
  ctx.fillRect(destX + drawLeft, destY + 37, shadowW, 2);
  ctx.fillStyle = shadowSoftAlpha;
  ctx.fillRect(destX + drawLeft + 2, destY + 36, Math.max(4, shadowW - 4), 1);

  for (let y = 0; y < grid.h; y += 1) {
    let x = 0;
    while (x < grid.w) {
      const col = grid.get(x, y);
      if (!col) {
        x += 1;
        continue;
      }
      let run = 1;
      while (x + run < grid.w && grid.get(x + run, y) === col) {
        run += 1;
      }
      ctx.fillStyle = col;
      const rx = flipX ? destX + (grid.w - x - run) : destX + x;
      ctx.fillRect(rx, destY + y, run, 1);
      x += run;
    }
  }
}

function defaultCreateStripCanvas(
  w: number,
  h: number,
): PitchSpriteStripCanvas | null {
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(w, h) as unknown as PitchSpriteStripCanvas;
  }
  return null;
}

export class PitchSpriteSheetCache {
  private readonly cache: Map<string, BakedPitchSpriteEntry>;
  private readonly createCanvas: (
    w: number,
    h: number,
  ) => PitchSpriteStripCanvas | null;

  constructor(options?: {
    createCanvas?: (w: number, h: number) => PitchSpriteStripCanvas | null;
  }) {
    this.cache = new Map();
    this.createCanvas = options?.createCanvas ?? defaultCreateStripCanvas;
  }

  public get size(): number {
    return this.cache.size;
  }

  public has(cacheKey: string): boolean {
    return this.cache.has(cacheKey);
  }

  public get(cacheKey: string): BakedPitchSpriteEntry | undefined {
    return this.cache.get(cacheKey);
  }

  public getOrBake(request: PitchSpriteBakeRequest): BakedPitchSpriteEntry {
    const cacheKey = makePitchSpriteCacheKey(
      request.playerId,
      request.kitPrimary,
      request.kitSecondary,
      request.isGk,
    );
    const existing = this.cache.get(cacheKey);
    if (existing) return existing;

    const appearance =
      request.appearance ??
      resolvePlayerAppearance(
        request.player ?? {
          id: request.playerId,
          nationalityCode: 'GB',
          position: request.isGk ? 'GK' : 'MF',
        },
      );
    const kit = resolvePitchKitPalette(
      request.kitPrimary,
      request.kitSecondary,
      request.isGk,
      request.playerId,
    );

    const frameGrids = bakePitchPlayerAllFrameGrids({
      appearance,
      kitPrimary: request.kitPrimary,
      kitSecondary: request.kitSecondary,
      isGk: request.isGk,
      playerId: request.playerId,
    });

    const canvas = this.createCanvas(
      PITCH_SPRITE_STRIP_W,
      PITCH_SPRITE_STRIP_H,
    );
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, PITCH_SPRITE_STRIP_W, PITCH_SPRITE_STRIP_H);
        for (let f = 0; f < frameGrids.length; f += 1) {
          const action = PITCH_SPRITE_FRAMES[f].action;
          const destX = f * PITCH_SPRITE_CELL_W;
          // Row 0: facing right; Row 1: pre-mirrored facing left
          flushGridCellToStrip(ctx, frameGrids[f], destX, 0, false, action);
          flushGridCellToStrip(
            ctx,
            frameGrids[f],
            destX,
            PITCH_SPRITE_CELL_H,
            true,
            action,
          );
        }
      }
    }

    const entry: BakedPitchSpriteEntry = {
      cacheKey,
      playerId: request.playerId,
      appearance,
      heightTier: appearance.height,
      kit,
      canvas,
      frameGrids,
    };
    this.cache.set(cacheKey, entry);
    return entry;
  }

  public prewarmSquad(requests: readonly PitchSpriteBakeRequest[]): void {
    for (let i = 0; i < requests.length; i += 1) {
      this.getOrBake(requests[i]);
    }
  }

  public delete(cacheKey: string): boolean {
    const entry = this.cache.get(cacheKey);
    if (!entry) return false;
    if (entry.canvas) {
      entry.canvas.width = 0;
      entry.canvas.height = 0;
    }
    return this.cache.delete(cacheKey);
  }

  public dispose(): void {
    for (const entry of this.cache.values()) {
      if (entry.canvas) {
        entry.canvas.width = 0;
        entry.canvas.height = 0;
      }
    }
    this.cache.clear();
  }
}

export function drawBakedPitchSpriteFrame(
  ctx: CanvasRenderingContext2D,
  entry: BakedPitchSpriteEntry,
  frameIndex: number,
  row: 0 | 1,
  footX: number,
  footY: number,
  scale = 1,
): boolean {
  if (!entry.canvas) return false;
  const clampedFrame = Math.max(
    0,
    Math.min(PITCH_SPRITE_FRAME_COUNT - 1, Math.floor(frameIndex)),
  );
  const sx = clampedFrame * PITCH_SPRITE_CELL_W;
  const sy = row * PITCH_SPRITE_CELL_H;
  const dw = Math.round(PITCH_SPRITE_CELL_W * scale);
  const dh = Math.round(PITCH_SPRITE_CELL_H * scale);
  const dx = Math.round(footX - PITCH_SPRITE_CENTER_X * scale);
  const dy = Math.round(footY - PITCH_SPRITE_FOOT_Y * scale);

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    entry.canvas as unknown as CanvasImageSource,
    sx,
    sy,
    PITCH_SPRITE_CELL_W,
    PITCH_SPRITE_CELL_H,
    dx,
    dy,
    dw,
    dh,
  );
  return true;
}

// ============================================================================
// 7. Speed-Aware Sprite Frame Resolver (2x <= 12Hz, 4x <= 10Hz)
// ============================================================================

export interface ResolvedAgentSpriteFrame {
  readonly action: PitchSpriteAction;
  readonly frameIndex: number;
  readonly localFrame: number;
  readonly row: 0 | 1;
  readonly headAnchor: PitchHeadAnchor;
  readonly headView: PitchHeadView;
  readonly effectiveHz: number;
}

export function resolveAgentSpriteFrame(
  agent: Pick<
    PlayerAgentState,
    'spriteAction' | 'spriteAnimTimer' | 'facingRight'
  > & {
    readonly vx?: number;
    readonly vy?: number;
  },
  speedMult: 1 | 2 | 4 = 1,
): ResolvedAgentSpriteFrame {
  const action: PitchSpriteAction = Object.prototype.hasOwnProperty.call(
    PITCH_SPRITE_ACTION_SPECS,
    agent.spriteAction,
  )
    ? agent.spriteAction
    : 'idle';
  const spec = PITCH_SPRITE_ACTION_SPECS[action];
  const row: 0 | 1 = agent.facingRight ? 0 : 1;
  const maxVisualHz = speedMult === 4 ? 10 : speedMult === 2 ? 12 : 14;
  const timer = Math.max(0, agent.spriteAnimTimer);

  if (spec.frameCount <= 1) {
    const f = spec.frames[0];
    return {
      action,
      frameIndex: f.frameIndex,
      localFrame: 0,
      row,
      headAnchor: f.headAnchor,
      headView: f.headView,
      effectiveHz: 0,
    };
  }

  if (action === 'pass_kick' || action === 'power_kick') {
    // One-shot backswing (f6) -> impact follow-through (f7)
    const effectiveHz = Math.min(spec.baseHz * speedMult, maxVisualHz);
    const kickSplit = action === 'pass_kick' ? 0.12 : 0.16;
    const localFrame = timer < kickSplit ? 0 : 1;
    const f = spec.frames[localFrame];
    return {
      action,
      frameIndex: f.frameIndex,
      localFrame,
      row,
      headAnchor: f.headAnchor,
      headView: f.headView,
      effectiveHz,
    };
  }

  const defaultSpeed =
    action === 'sprint'
      ? 0.18
      : action === 'dribble_run'
        ? 0.14
        : action === 'jog'
          ? 0.09
          : action === 'jockey_defend'
            ? 0.06
            : 0;
  const moveSpeed =
    agent.vx !== undefined && agent.vy !== undefined
      ? Math.hypot(agent.vx, agent.vy)
      : defaultSpeed;
  const simTimerRate = moveSpeed > 0.025 ? 2.4 + moveSpeed * 11 : 1.0;
  const speedScale =
    action === 'sprint'
      ? 0.78 + Math.min(0.62, moveSpeed * 3.0)
      : action === 'dribble_run'
        ? 0.70 + Math.min(0.55, moveSpeed * 2.8)
        : action === 'jog'
          ? 0.62 + Math.min(0.45, moveSpeed * 2.4)
          : action === 'jockey_defend'
            ? 0.75 + Math.min(0.35, moveSpeed * 2.0)
            : 1.0;
  const effectiveHz = Math.min(spec.baseHz * speedScale * speedMult, maxVisualHz);
  const framesPerTimerUnit = effectiveHz / Math.max(0.001, simTimerRate * speedMult);
  const localFrame = Math.floor(timer * framesPerTimerUnit) % spec.frameCount;
  const f = spec.frames[localFrame];

  return {
    action,
    frameIndex: f.frameIndex,
    localFrame,
    row,
    headAnchor: f.headAnchor,
    headView: f.headView,
    effectiveHz,
  };
}

// ============================================================================
// 8. Ground Foot Tactical Indicator (Team / Focal Gold / Carrier / Stamina)
// ============================================================================

export interface PitchFootIndicatorParams {
  readonly x: number;
  readonly y: number;
  readonly radiusPx: number;
  readonly teamColor: string;
  readonly isGk: boolean;
  readonly isFocalPoint: boolean;
  readonly isCarrier: boolean;
  readonly facingAngle: number;
  readonly staminaPct: number;
  readonly pulsePhase?: number;
}

export function drawPitchFootIndicator(
  ctx: CanvasRenderingContext2D,
  params: PitchFootIndicatorParams,
): void {
  const {
    x,
    y,
    radiusPx,
    teamColor,
    isGk,
    isFocalPoint,
    isCarrier,
    facingAngle,
    staminaPct,
    pulsePhase = 0,
  } = params;
  const rx = Math.max(6, radiusPx);
  const ry = Math.max(3, rx * 0.46);
  const cx = Math.round(x);
  const cy = Math.round(y);

  ctx.save();

  // 1) Semi-transparent team color base ellipse
  ctx.strokeStyle = hexToRgba(
    isGk ? '#facc15' : teamColor,
    isCarrier ? 0.85 : 0.48,
  );
  ctx.lineWidth = isCarrier ? 1.8 : 1.25;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 2) Offensive focal point breathing double gold halo ring
  if (!isGk && isFocalPoint) {
    const pulse = 0.5 + 0.5 * Math.sin(pulsePhase * 4.2);
    const outerRx = rx * (1.28 + pulse * 0.11);
    const outerRy = ry * (1.28 + pulse * 0.11);
    ctx.strokeStyle = `rgba(251, 191, 36, ${(isCarrier ? 0.68 + pulse * 0.28 : 0.48 + pulse * 0.36).toFixed(2)})`;
    ctx.lineWidth = isCarrier ? 2.2 : 1.7;
    ctx.beginPath();
    ctx.ellipse(cx, cy, outerRx, outerRy, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(254, 240, 138, ${(0.72 + pulse * 0.24).toFixed(2)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 1.16, ry * 1.16, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 3) Ball carrier double ring + directional chevron
  if (isCarrier) {
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.90)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 1.42, ry * 1.42, 0, 0, Math.PI * 2);
    ctx.stroke();

    const dirX = Math.cos(facingAngle);
    const dirY = Math.sin(facingAngle);
    const tipX = cx + dirX * (rx * 1.55);
    const tipY = cy + dirY * (ry * 1.55);
    const perpX = -dirY;
    const perpY = dirX;
    const chevLen = Math.max(3.5, rx * 0.36);

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(
      tipX - dirX * chevLen + perpX * (chevLen * 0.55),
      tipY - dirY * chevLen + perpY * (chevLen * 0.55),
    );
    ctx.lineTo(
      tipX - dirX * chevLen - perpX * (chevLen * 0.55),
      tipY - dirY * chevLen - perpY * (chevLen * 0.55),
    );
    ctx.closePath();
    ctx.fill();
  }

  // 4) Low stamina mini gauge arc (< 65%)
  if (!isGk && staminaPct < 65) {
    const frac = Math.max(0.15, Math.min(1, staminaPct / 100));
    ctx.strokeStyle =
      staminaPct < 40
        ? 'rgba(244, 63, 94, 0.92)'
        : staminaPct < 55
          ? 'rgba(251, 146, 60, 0.88)'
          : 'rgba(250, 204, 21, 0.82)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(
      cx,
      cy,
      rx * 1.12,
      ry * 1.12,
      0,
      Math.PI * 0.5 - Math.PI * frac * 0.55,
      Math.PI * 0.5 + Math.PI * frac * 0.55,
    );
    ctx.stroke();
  }

  ctx.restore();
}

// ============================================================================
// 9. Fixed-Size 48-Slot FX Ring Buffer (All 12 Active Cues + Field FX)
// ============================================================================

export type ActivePitchFxCueId = Exclude<PitchFxCueId, 'none'>;

export const PITCH_FIELD_FX_KINDS = ['skid_mark', 'dust_burst'] as const;
export type PitchFieldFxKind = (typeof PITCH_FIELD_FX_KINDS)[number];
export type PitchFxKind = ActivePitchFxCueId | PitchFieldFxKind;

export type PitchFxDrawShape =
  | 'dust'
  | 'ghost'
  | 'arc'
  | 'flash'
  | 'ribbon'
  | 'wake'
  | 'streak'
  | 'spark'
  | 'shock'
  | 'pulse'
  | 'halo'
  | 'skid';

export interface PitchFxVisualSpec {
  readonly kind: PitchFxKind;
  readonly shape: PitchFxDrawShape;
  readonly defaultColor: string;
  readonly defaultTtl: number;
  readonly baseSize: number;
  readonly burstCount: number;
  readonly baseSpeed: number;
  readonly drag: number;
  readonly gravityZ: number;
}

export const PITCH_FX_VISUAL_REGISTRY: Readonly<
  Record<PitchFxKind, PitchFxVisualSpec>
> = {
  spin_dust: {
    kind: 'spin_dust',
    shape: 'dust',
    defaultColor: '#e2e8f0',
    defaultTtl: 0.44,
    baseSize: 2.9,
    burstCount: 5,
    baseSpeed: 0.062,
    drag: 3.2,
    gravityZ: 0.4,
  },
  feint_ghost: {
    kind: 'feint_ghost',
    shape: 'ghost',
    defaultColor: '#93c5fd',
    defaultTtl: 0.34,
    baseSize: 5.5,
    burstCount: 2,
    baseSpeed: 0.02,
    drag: 1.8,
    gravityZ: 0,
  },
  flick_arc: {
    kind: 'flick_arc',
    shape: 'arc',
    defaultColor: '#fde047',
    defaultTtl: 0.46,
    baseSize: 4.2,
    burstCount: 5,
    baseSpeed: 0.07,
    drag: 1.6,
    gravityZ: 1.2,
  },
  nutmeg_flash: {
    kind: 'nutmeg_flash',
    shape: 'flash',
    defaultColor: '#f472b6',
    defaultTtl: 0.32,
    baseSize: 5.2,
    burstCount: 5,
    baseSpeed: 0.082,
    drag: 2.5,
    gravityZ: 0,
  },
  curve_ribbon: {
    kind: 'curve_ribbon',
    shape: 'ribbon',
    defaultColor: '#38bdf8',
    defaultTtl: 0.38,
    baseSize: 3.2,
    burstCount: 3,
    baseSpeed: 0.032,
    drag: 2.2,
    gravityZ: 0,
  },
  knuckle_wake: {
    kind: 'knuckle_wake',
    shape: 'wake',
    defaultColor: '#c084fc',
    defaultTtl: 0.36,
    baseSize: 3.2,
    burstCount: 3,
    baseSpeed: 0.048,
    drag: 2.6,
    gravityZ: 0,
  },
  power_streak: {
    kind: 'power_streak',
    shape: 'streak',
    defaultColor: '#fb923c',
    defaultTtl: 0.34,
    baseSize: 4.0,
    burstCount: 6,
    baseSpeed: 0.10,
    drag: 2.0,
    gravityZ: 0,
  },
  volley_spark: {
    kind: 'volley_spark',
    shape: 'spark',
    defaultColor: '#facc15',
    defaultTtl: 0.36,
    baseSize: 4.2,
    burstCount: 7,
    baseSpeed: 0.12,
    drag: 3.0,
    gravityZ: 0.85,
  },
  header_shock: {
    kind: 'header_shock',
    shape: 'shock',
    defaultColor: '#f8fafc',
    defaultTtl: 0.40,
    baseSize: 7.2,
    burstCount: 2,
    baseSpeed: 0.03,
    drag: 1.4,
    gravityZ: 0,
  },
  wall_pass_pulse: {
    kind: 'wall_pass_pulse',
    shape: 'pulse',
    defaultColor: '#34d399',
    defaultTtl: 0.40,
    baseSize: 6.4,
    burstCount: 2,
    baseSpeed: 0.025,
    drag: 1.4,
    gravityZ: 0,
  },
  pausa_halo: {
    kind: 'pausa_halo',
    shape: 'halo',
    defaultColor: '#fbbf24',
    defaultTtl: 0.52,
    baseSize: 7.8,
    burstCount: 2,
    baseSpeed: 0.015,
    drag: 1.2,
    gravityZ: 0,
  },
  duel_spark: {
    kind: 'duel_spark',
    shape: 'spark',
    defaultColor: '#fde047',
    defaultTtl: 0.28,
    baseSize: 3.6,
    burstCount: 5,
    baseSpeed: 0.09,
    drag: 3.2,
    gravityZ: 0.7,
  },
  skid_mark: {
    kind: 'skid_mark',
    shape: 'skid',
    defaultColor: '#365314',
    defaultTtl: 1.35,
    baseSize: 4.8,
    burstCount: 1,
    baseSpeed: 0.01,
    drag: 4.0,
    gravityZ: 0,
  },
  dust_burst: {
    kind: 'dust_burst',
    shape: 'dust',
    defaultColor: '#e7e5e4',
    defaultTtl: 0.36,
    baseSize: 2.3,
    burstCount: 4,
    baseSpeed: 0.06,
    drag: 3.6,
    gravityZ: 0.5,
  },
};

export interface PitchFxParticle {
  active: boolean;
  kind: PitchFxKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  angle: number;
  age: number;
  ttl: number;
  size: number;
  color: string;
}

export interface PitchFxSpawnParams {
  readonly kind: PitchFxKind;
  readonly x: number;
  readonly y: number;
  readonly z?: number;
  readonly angle?: number;
  readonly color?: string;
  readonly count?: number;
  readonly speedMult?: 1 | 2 | 4;
}

function createEmptyFxParticle(): PitchFxParticle {
  return {
    active: false,
    kind: 'dust_burst',
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    angle: 0,
    age: 0,
    ttl: 0,
    size: 2,
    color: '#ffffff',
  };
}

export class PitchFxPool {
  public readonly capacity: number;
  private readonly slots: PitchFxParticle[];
  private writeCursor: number;
  private halfRateGate: boolean;
  private rngState: number;

  constructor(capacity = MAX_PITCH_FX_SLOTS) {
    this.capacity = Math.max(1, Math.floor(capacity));
    this.slots = Array.from({ length: this.capacity }, createEmptyFxParticle);
    this.writeCursor = 0;
    this.halfRateGate = false;
    this.rngState = 0x9e3779b9;
  }

  private nextUnitRng(): number {
    let t = (this.rngState + 0x6d2b79f5) >>> 0;
    this.rngState = t;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  public getSlots(): readonly PitchFxParticle[] {
    return this.slots;
  }

  public getActiveCount(): number {
    let count = 0;
    for (let i = 0; i < this.capacity; i += 1) {
      if (this.slots[i].active) count += 1;
    }
    return count;
  }

  public clear(): void {
    for (let i = 0; i < this.capacity; i += 1) {
      this.slots[i].active = false;
    }
    this.writeCursor = 0;
  }

  public spawn(params: PitchFxSpawnParams): number {
    const speedMult = params.speedMult ?? 1;
    if (speedMult === 4) {
      return 0;
    }

    const spec = PITCH_FX_VISUAL_REGISTRY[params.kind];
    const requestedCount = Math.max(1, Math.round(params.count ?? spec.burstCount));

    let spawnCount = requestedCount;
    if (speedMult === 2) {
      if (requestedCount === 1) {
        this.halfRateGate = !this.halfRateGate;
        if (!this.halfRateGate) return 0;
      } else {
        spawnCount = Math.max(1, Math.floor(requestedCount * 0.5));
      }
    }

    const baseAngle = params.angle ?? 0;
    const z0 = params.z ?? 0;
    const color = params.color ?? spec.defaultColor;

    for (let i = 0; i < spawnCount; i += 1) {
      const slot = this.slots[this.writeCursor];
      this.writeCursor = (this.writeCursor + 1) % this.capacity;

      const spread = (i / Math.max(1, spawnCount)) * Math.PI * 2;
      const jitter = (this.nextUnitRng() - 0.5) * 0.55;
      const dirAngle =
        spec.shape === 'skid' || spec.shape === 'streak' || spec.shape === 'ghost'
          ? baseAngle + jitter * 0.35
          : baseAngle + spread + jitter;
      const spd = spec.baseSpeed * (0.75 + this.nextUnitRng() * 0.5);

      slot.active = true;
      slot.kind = params.kind;
      slot.x = params.x;
      slot.y = params.y;
      slot.z = z0;
      slot.vx = Math.cos(dirAngle) * spd;
      slot.vy = Math.sin(dirAngle) * spd;
      slot.vz = spec.gravityZ > 0 ? 0.16 + this.nextUnitRng() * 0.18 : 0;
      slot.angle = dirAngle;
      slot.age = 0;
      slot.ttl = spec.defaultTtl * (0.85 + this.nextUnitRng() * 0.3);
      slot.size = spec.baseSize;
      slot.color = color;
    }

    return spawnCount;
  }

  public spawnFromCue(
    cue: PitchFxCueId,
    params: Omit<PitchFxSpawnParams, 'kind'>,
  ): number {
    if (cue === 'none') return 0;
    return this.spawn({
      ...params,
      kind: cue,
    });
  }

  public step(dt: number): void {
    if (dt <= 0) return;
    for (let i = 0; i < this.capacity; i += 1) {
      const p = this.slots[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.ttl) {
        p.active = false;
        continue;
      }
      const spec = PITCH_FX_VISUAL_REGISTRY[p.kind];
      const damp = Math.exp(-spec.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (spec.gravityZ > 0 || p.z > 0) {
        p.vz -= spec.gravityZ * dt;
        p.z = Math.max(0, p.z + p.vz * dt);
      }
    }
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    project: (nx: number, ny: number, nz: number) => { readonly x: number; readonly y: number },
    scale = 1,
  ): void {
    ctx.save();
    for (let i = 0; i < this.capacity; i += 1) {
      const p = this.slots[i];
      if (!p.active) continue;
      const spec = PITCH_FX_VISUAL_REGISTRY[p.kind];
      const life = Math.max(0, 1 - p.age / Math.max(0.01, p.ttl));
      const pos = project(p.x, p.y, p.z);
      const px = Math.round(pos.x);
      const py = Math.round(pos.y);
      const sz = Math.max(1, Math.round(p.size * scale));

      ctx.globalAlpha = Math.min(1, life * 0.94);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = p.color;

      switch (spec.shape) {
        case 'skid': {
          const len = Math.max(3, Math.round(sz * 1.9));
          ctx.lineWidth = Math.max(1.6, scale * 1.5);
          ctx.beginPath();
          ctx.moveTo(px - Math.cos(p.angle) * len, py - Math.sin(p.angle) * len);
          ctx.lineTo(px + Math.cos(p.angle) * len, py + Math.sin(p.angle) * len);
          ctx.stroke();
          break;
        }
        case 'ghost': {
          const w = Math.max(3, Math.round(sz * 0.8));
          const h = Math.max(5, Math.round(sz * 1.5));
          ctx.globalAlpha = life * 0.45;
          ctx.fillRect(px - Math.floor(w / 2), py - h, w, h);
          break;
        }
        case 'shock':
        case 'pulse':
        case 'halo': {
          const ringR = Math.max(2, sz * (0.6 + (1 - life) * 1.45));
          ctx.lineWidth = Math.max(1.2, scale * 1.3);
          ctx.beginPath();
          ctx.ellipse(px, py, ringR, ringR * 0.52, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = Math.min(1, life * 0.55);
          ctx.lineWidth = Math.max(1, scale * 0.85);
          ctx.beginPath();
          ctx.ellipse(px, py, ringR * 0.65, ringR * 0.34, 0, 0, Math.PI * 2);
          ctx.stroke();
          break;
        }
        case 'streak':
        case 'ribbon':
        case 'wake': {
          const len = Math.max(2, Math.round(sz * (0.85 + life * 0.9)));
          const thick = Math.max(1, Math.round(scale * 1.15));
          ctx.fillRect(px - Math.floor(len / 2), py - Math.floor(thick / 2), len, thick);
          break;
        }
        case 'flash':
        case 'spark': {
          const arm = Math.max(2, Math.round(sz * life));
          const bar = Math.max(1, Math.round(scale * 0.85));
          ctx.fillRect(px - arm, py, arm * 2 + bar, bar);
          ctx.fillRect(px, py - arm, bar, arm * 2 + bar);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px, py, bar, bar);
          break;
        }
        case 'arc':
        case 'dust':
        default: {
          const r = Math.max(1, Math.round(sz * (0.5 + 0.5 * life)));
          ctx.fillRect(px - Math.floor(r / 2), py - Math.floor(r / 2), r, r);
          break;
        }
      }
    }
    ctx.restore();
  }
}

export function getAllSupportedPitchFxKinds(): readonly PitchFxKind[] {
  const activeCues = PITCH_FX_CUE_IDS.filter(
    (id): id is ActivePitchFxCueId => id !== 'none',
  );
  return [...activeCues, ...PITCH_FIELD_FX_KINDS];
}

// ============================================================================
// 10. Prebaked 12x12 Rotating Classic Pixel Football (48x12 4-Frame Strip)
// ============================================================================

export const PITCH_BALL_CELL_SIZE = 12;
export const PITCH_BALL_FRAME_COUNT = 4;
export const PITCH_BALL_STRIP_W = PITCH_BALL_CELL_SIZE * PITCH_BALL_FRAME_COUNT; // 48
export const PITCH_BALL_STRIP_H = PITCH_BALL_CELL_SIZE; // 12

export interface BakedPixelBallStrip {
  readonly canvas: PitchSpriteStripCanvas | null;
  readonly frameGrids: readonly PixelGrid[];
  readonly dispose: () => void;
}

export function bakePixelBallFrameGrid(frameIndex: number): PixelGrid {
  const f = ((Math.floor(frameIndex) % PITCH_BALL_FRAME_COUNT) + PITCH_BALL_FRAME_COUNT) % PITCH_BALL_FRAME_COUNT;
  const g = new PixelGrid(PITCH_BALL_CELL_SIZE, PITCH_BALL_CELL_SIZE);

  // Crisp 10x10 spherical base inside 12x12 leaving room for 1px #141016 outline on 0..11
  const base = '#f8fafc';
  const shadeLight = '#cbd5e1';
  const shadeDeep = '#94a3b8';
  const panel = '#1e293b';
  const seam = '#475569';

  g.span(1, 4, 7, base);
  g.span(2, 3, 8, base);
  g.span(3, 2, 9, base);
  for (let y = 4; y <= 7; y += 1) {
    g.span(y, 1, 10, base);
  }
  g.span(8, 2, 9, base);
  g.span(9, 3, 8, base);
  g.span(10, 4, 7, shadeDeep);

  // Lower-right cel shading
  g.span(7, 9, 10, shadeLight);
  g.span(8, 7, 9, shadeLight);
  g.span(9, 4, 8, shadeLight);
  g.set(8, 9, shadeDeep);
  g.set(9, 8, shadeDeep);

  // Rotating dark pentagon patches (4 distinct spin phases)
  if (f === 0) {
    g.fillRect(4, 4, 2, 2, panel);
    g.set(5, 6, panel);
    g.set(3, 5, seam);
    g.set(6, 5, seam);
    g.set(8, 3, panel);
    g.set(9, 4, panel);
    g.set(2, 8, seam);
    g.span(9, 6, 7, panel);
  } else if (f === 1) {
    g.fillRect(6, 4, 2, 2, panel);
    g.set(6, 6, panel);
    g.set(5, 5, seam);
    g.set(8, 5, seam);
    g.set(3, 3, panel);
    g.set(2, 4, panel);
    g.set(8, 8, panel);
    g.set(9, 7, seam);
    g.span(9, 4, 5, panel);
  } else if (f === 2) {
    g.span(2, 5, 6, panel);
    g.span(3, 4, 6, panel);
    g.span(4, 5, 6, seam);
    g.fillRect(2, 6, 1, 2, panel);
    g.fillRect(9, 6, 2, 1, panel);
    g.set(9, 7, seam);
    g.span(9, 5, 6, panel);
    g.set(5, 10, panel);
  } else {
    g.fillRect(5, 6, 2, 2, panel);
    g.span(8, 5, 6, panel);
    g.set(4, 7, seam);
    g.set(7, 7, seam);
    g.span(1, 5, 6, panel);
    g.set(5, 2, seam);
    g.fillRect(2, 4, 1, 2, panel);
    g.fillRect(9, 4, 1, 2, panel);
  }

  // Crisp upper-left specular highlight preserved cleanly on top
  g.set(4, 2, '#ffffff');
  g.set(3, 3, '#ffffff');
  g.set(4, 3, '#ffffff');

  g.applyOuterOutline(OUTLINE);
  return g;
}

export function bakePixelBallAllFrameGrids(): PixelGrid[] {
  const frames: PixelGrid[] = [];
  for (let i = 0; i < PITCH_BALL_FRAME_COUNT; i += 1) {
    frames.push(bakePixelBallFrameGrid(i));
  }
  return frames;
}

export function bakePixelBallStrip(
  createCanvas: (w: number, h: number) => PitchSpriteStripCanvas | null = defaultCreateStripCanvas,
): BakedPixelBallStrip {
  const frameGrids = bakePixelBallAllFrameGrids();
  const canvas = createCanvas(PITCH_BALL_STRIP_W, PITCH_BALL_STRIP_H);
  if (canvas) {
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, PITCH_BALL_STRIP_W, PITCH_BALL_STRIP_H);
      for (let f = 0; f < frameGrids.length; f += 1) {
        const g = frameGrids[f];
        const destX = f * PITCH_BALL_CELL_SIZE;
        for (let y = 0; y < g.h; y += 1) {
          for (let x = 0; x < g.w; x += 1) {
            const col = g.get(x, y);
            if (!col) continue;
            ctx.fillStyle = col;
            ctx.fillRect(destX + x, y, 1, 1);
          }
        }
      }
    }
  }
  return {
    canvas,
    frameGrids,
    dispose: () => {
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    },
  };
}

export function drawBakedPixelBall(
  ctx: CanvasRenderingContext2D,
  strip: BakedPixelBallStrip,
  frameIndex: number,
  cx: number,
  cy: number,
  bz: number,
  pixelScale: number,
): boolean {
  if (!strip.canvas) return false;
  const f =
    ((Math.floor(frameIndex) % PITCH_BALL_FRAME_COUNT) + PITCH_BALL_FRAME_COUNT) %
    PITCH_BALL_FRAME_COUNT;
  // Scaled for 960x624 11v11 world pitch while keeping 1:1 isotropic aspect
  const drawSize = Math.max(6, Math.round(PITCH_BALL_CELL_SIZE * 0.92 * pixelScale * (1 + bz * 0.34)));
  const dx = Math.round(cx - drawSize * 0.5);
  const dy = Math.round(cy - drawSize * 0.5);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    strip.canvas as unknown as CanvasImageSource,
    f * PITCH_BALL_CELL_SIZE,
    0,
    PITCH_BALL_CELL_SIZE,
    PITCH_BALL_CELL_SIZE,
    dx,
    dy,
    drawSize,
    drawSize,
  );
  return true;
}
