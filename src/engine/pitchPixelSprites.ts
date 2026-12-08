import { guardClubKitContrast } from '../components/common/PixelManagerAvatar';
import type {
  PlayerAppearance,
  PlayerEyeStyleId,
  PlayerHairStyleId,
  PlayerHeightTier,
} from '../types/appearance';
import type { PlayerRoleId } from '../types/tactics';
import { OUTLINE, PixelGrid } from './clubhouseCharacterSprites';
import { hexToRgba, mixHex, shadeHex } from './clubhousePixelAtlas';
import {
  computeAgentAnimTimerRate,
  PITCH_FX_CUE_IDS,
  PITCH_SPRITE_ACTIONS,
  type ActiveSkillMoveState,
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
// 1. Hero Athletic 48x56 18-Action Dedicated 59-Frame Strip Specification
// ============================================================================

export const PITCH_SPRITE_CELL_W = 48;
export const PITCH_SPRITE_CELL_H = 56;
export const PITCH_SPRITE_CENTER_X = 24;
export const PITCH_SPRITE_FOOT_Y = 51;
export const PITCH_SPRITE_FRAME_COUNT = 59;
export const PITCH_SPRITE_STRIP_W = PITCH_SPRITE_CELL_W * PITCH_SPRITE_FRAME_COUNT; // 2832
export const PITCH_SPRITE_STRIP_H = PITCH_SPRITE_CELL_H * 2; // 112 (Row 0: right, Row 1: left)
export const PITCH_SPRITE_OUTLINE = OUTLINE; // '#141016'
export const MAX_PITCH_FX_SLOTS = 48;

export type PitchHeadView = 'side' | 'side_left' | 'front' | 'back';

export interface PitchHeadAnchor {
  readonly dx: number;
  readonly dy: number;
}

export interface PitchSpriteFrameSpec {
  readonly frameIndex: number;
  readonly action: PitchSpriteAction;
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

function buildActionFrames(
  action: PitchSpriteAction,
  startFrame: number,
  defs: readonly { readonly headView: PitchHeadView; readonly dx: number; readonly dy: number }[],
): readonly PitchSpriteFrameSpec[] {
  return defs.map((d, localFrame) => ({
    frameIndex: startFrame + localFrame,
    action,
    localFrame,
    headAnchor: { dx: d.dx, dy: d.dy },
    headView: d.headView,
  }));
}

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
    frames: buildActionFrames('idle', 0, [
      { headView: 'side', dx: 0, dy: 0 },
      { headView: 'side', dx: 0, dy: 1 },
    ]),
  },
  jog: {
    action: 'jog',
    startFrame: 2,
    frameCount: 6,
    loop: true,
    baseHz: 9.2,
    durationSec: 0.65,
    frames: buildActionFrames('jog', 2, [
      { headView: 'side', dx: 1, dy: 0 },
      { headView: 'side', dx: 1, dy: 1 },
      { headView: 'side', dx: 1, dy: 0 },
      { headView: 'side', dx: 1, dy: -1 },
      { headView: 'side', dx: 2, dy: -1 },
      { headView: 'side', dx: 1, dy: 1 },
    ]),
  },
  sprint: {
    action: 'sprint',
    startFrame: 8,
    frameCount: 6,
    loop: true,
    baseHz: 13.8,
    durationSec: 0.43,
    frames: buildActionFrames('sprint', 8, [
      { headView: 'side', dx: 3, dy: 1 },
      { headView: 'side', dx: 4, dy: 2 },
      { headView: 'side', dx: 4, dy: 1 },
      { headView: 'side', dx: 3, dy: 0 },
      { headView: 'side', dx: 4, dy: 0 },
      { headView: 'side', dx: 3, dy: 1 },
    ]),
  },
  dribble_run: {
    action: 'dribble_run',
    startFrame: 14,
    frameCount: 6,
    loop: true,
    baseHz: 11.4,
    durationSec: 0.52,
    frames: buildActionFrames('dribble_run', 14, [
      { headView: 'side', dx: 2, dy: 2 },
      { headView: 'side', dx: 2, dy: 3 },
      { headView: 'side', dx: 3, dy: 2 },
      { headView: 'side', dx: 3, dy: 2 },
      { headView: 'side', dx: 2, dy: 3 },
      { headView: 'side', dx: 2, dy: 1 },
    ]),
  },
  shield_scan: {
    action: 'shield_scan',
    startFrame: 20,
    frameCount: 4,
    loop: true,
    baseHz: 4.2,
    durationSec: 0.72,
    // Strictly 3/4 side view (NO 90-deg back-snap!) with calm knee bend, arm-bar guard & subtle glance
    frames: buildActionFrames('shield_scan', 20, [
      { headView: 'side', dx: 0, dy: 1 },
      { headView: 'side', dx: 1, dy: 2 },
      { headView: 'side', dx: 0, dy: 1 },
      { headView: 'side', dx: -1, dy: 1 },
    ]),
  },
  jockey_defend: {
    action: 'jockey_defend',
    startFrame: 24,
    frameCount: 4,
    loop: true,
    baseHz: 7.4,
    durationSec: 0.54,
    frames: buildActionFrames('jockey_defend', 24, [
      { headView: 'side', dx: 1, dy: 3 },
      { headView: 'side', dx: 1, dy: 4 },
      { headView: 'side', dx: 2, dy: 3 },
      { headView: 'side', dx: 2, dy: 4 },
    ]),
  },
  call_for_ball: {
    action: 'call_for_ball',
    startFrame: 28,
    frameCount: 2,
    loop: true,
    baseHz: 4.8,
    durationSec: 0.58,
    frames: buildActionFrames('call_for_ball', 28, [
      { headView: 'side', dx: 1, dy: 0 },
      { headView: 'side', dx: 2, dy: -1 },
    ]),
  },
  pass_kick: {
    action: 'pass_kick',
    startFrame: 30,
    frameCount: 2,
    loop: false,
    baseHz: 8.4,
    durationSec: 0.24,
    frames: buildActionFrames('pass_kick', 30, [
      { headView: 'side', dx: 0, dy: 0 },
      { headView: 'side', dx: 2, dy: 1 },
    ]),
  },
  power_kick: {
    action: 'power_kick',
    startFrame: 32,
    frameCount: 3,
    loop: false,
    baseHz: 10.8,
    durationSec: 0.28,
    frames: buildActionFrames('power_kick', 32, [
      { headView: 'side', dx: -1, dy: 1 },
      { headView: 'side', dx: 2, dy: 2 },
      { headView: 'side', dx: -1, dy: 0 },
    ]),
  },
  skill_spin: {
    action: 'skill_spin',
    startFrame: 35,
    frameCount: 4,
    loop: true,
    baseHz: 6.4,
    durationSec: 0.62,
    frames: buildActionFrames('skill_spin', 35, [
      { headView: 'side', dx: 1, dy: 1 },
      { headView: 'back', dx: 0, dy: 0 },
      { headView: 'side_left', dx: -1, dy: 1 },
      { headView: 'front', dx: 0, dy: 0 },
    ]),
  },
  skill_feint: {
    action: 'skill_feint',
    startFrame: 39,
    frameCount: 3,
    loop: false,
    baseHz: 7.2,
    durationSec: 0.56,
    frames: buildActionFrames('skill_feint', 39, [
      { headView: 'side', dx: -2, dy: 3 },
      { headView: 'side', dx: 1, dy: 3 },
      { headView: 'side', dx: 4, dy: 2 },
    ]),
  },
  skill_stepover: {
    action: 'skill_stepover',
    startFrame: 42,
    frameCount: 4,
    loop: true,
    baseHz: 11.2,
    durationSec: 0.60,
    frames: buildActionFrames('skill_stepover', 42, [
      { headView: 'side', dx: 1, dy: 2 },
      { headView: 'side', dx: 2, dy: 3 },
      { headView: 'side', dx: 1, dy: 2 },
      { headView: 'side', dx: 2, dy: 3 },
    ]),
  },
  duel_clash: {
    action: 'duel_clash',
    startFrame: 46,
    frameCount: 3,
    loop: true,
    baseHz: 8.8,
    durationSec: 0.34,
    frames: buildActionFrames('duel_clash', 46, [
      { headView: 'side', dx: 2, dy: 2 },
      { headView: 'side', dx: 2, dy: 3 },
      { headView: 'side', dx: 3, dy: 1 },
    ]),
  },
  slide_tackle: {
    action: 'slide_tackle',
    startFrame: 49,
    frameCount: 2,
    loop: false,
    baseHz: 6.5,
    durationSec: 0.34,
    frames: buildActionFrames('slide_tackle', 49, [
      { headView: 'side', dx: -1, dy: 6 },
      { headView: 'side', dx: -6, dy: 11 },
    ]),
  },
  header_jump: {
    action: 'header_jump',
    startFrame: 51,
    frameCount: 2,
    loop: false,
    baseHz: 6.0,
    durationSec: 0.38,
    frames: buildActionFrames('header_jump', 51, [
      { headView: 'side', dx: -1, dy: -3 },
      { headView: 'side', dx: 3, dy: -2 },
    ]),
  },
  gk_ready: {
    action: 'gk_ready',
    startFrame: 53,
    frameCount: 2,
    loop: true,
    baseHz: 3.4,
    durationSec: 0.62,
    frames: buildActionFrames('gk_ready', 53, [
      { headView: 'front', dx: 0, dy: 2 },
      { headView: 'front', dx: 0, dy: 3 },
    ]),
  },
  gk_dive: {
    action: 'gk_dive',
    startFrame: 55,
    frameCount: 2,
    loop: false,
    baseHz: 6.2,
    durationSec: 0.46,
    frames: buildActionFrames('gk_dive', 55, [
      { headView: 'side', dx: 2, dy: 4 },
      { headView: 'side', dx: 5, dy: 10 },
    ]),
  },
  celebrate: {
    action: 'celebrate',
    startFrame: 57,
    frameCount: 2,
    loop: true,
    baseHz: 4.8,
    durationSec: 1.5,
    frames: buildActionFrames('celebrate', 57, [
      { headView: 'front', dx: 0, dy: 0 },
      { headView: 'front', dx: 0, dy: -1 },
    ]),
  },
};

export const PITCH_SPRITE_FRAMES: readonly PitchSpriteFrameSpec[] =
  PITCH_SPRITE_ACTIONS.flatMap((action) => PITCH_SPRITE_ACTION_SPECS[action].frames);

// ============================================================================
// 2. 4-Tone Hue-Shifted Palette System, Cool Slate White Ramp & Kit Guard
// ============================================================================

export function hueShiftHighlight(hex: string, strength = 0.28): string {
  const lifted = shadeHex(hex, 1.24);
  return mixHex(lifted, '#fff7d6', strength);
}

export function hueShiftMidShade(hex: string, strength = 0.28): string {
  const darkened = shadeHex(hex, 0.76);
  return mixHex(darkened, '#201c4a', strength);
}

export function hueShiftDeepShade(hex: string, strength = 0.42): string {
  const darkened = shadeHex(hex, 0.56);
  return mixHex(darkened, '#151332', strength);
}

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

export function computeHexLuminance(hex: string): number {
  const [r, g, b] = parseRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export function colorDistanceHex(hexA: string, hexB: string): number {
  const [r1, g1, b1] = parseRgb(hexA);
  const [r2, g2, b2] = parseRgb(hexB);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

export interface PitchKitPalette {
  readonly primary: string;
  readonly secondary: string;
  readonly isBrightKit: boolean;
  readonly topRim: string;
  readonly topMain: string;
  readonly topShade: string;
  readonly topDeep: string;
  readonly topHighlight: string;
  readonly topAccent: string;
  readonly bottomRim: string;
  readonly bottomMain: string;
  readonly bottomShade: string;
  readonly bottomDeep: string;
  readonly sockRim: string;
  readonly sockMain: string;
  readonly sockShade: string;
  readonly sockDeep: string;
  readonly sockBand: string;
  readonly shoeRim: string;
  readonly shoeMain: string;
  readonly shoeShade: string;
  readonly shoeHighlight: string;
  readonly isGk: boolean;
  readonly gloveRim: string;
  readonly gloveMain: string;
  readonly gloveShade: string;
  readonly gloveTrim: string;
  readonly jerseyNumberSeed: number;
  readonly jerseyNumberColor: string;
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
  const isBrightKit = computeHexLuminance(topMain) >= 0.72;
  const topRim = isBrightKit
    ? '#ffffff'
    : mixHex(hueShiftHighlight(topMain, 0.32), guarded.highlight, 0.22);
  const topShade = isBrightKit
    ? mixHex(shadeHex(topMain, 0.78), '#64748b', 0.44)
    : hueShiftMidShade(topMain, 0.30);
  const topDeep = isBrightKit
    ? mixHex(shadeHex(topMain, 0.56), '#334155', 0.56)
    : hueShiftDeepShade(topMain, 0.44);
  const topAccent =
    isBrightKit && colorDistanceHex(guarded.trim, topMain) < 42
      ? '#334155'
      : guarded.trim;

  const bottomMain = isGk
    ? '#1e293b'
    : colorDistanceHex(topMain, '#172030') < 42
      ? '#e2e8f0'
      : '#172030';
  const isBrightBottom = computeHexLuminance(bottomMain) >= 0.72;
  const bottomRim = isBrightBottom ? '#ffffff' : hueShiftHighlight(bottomMain, 0.24);
  const bottomShade = isBrightBottom
    ? mixHex(shadeHex(bottomMain, 0.78), '#64748b', 0.44)
    : hueShiftMidShade(bottomMain, 0.32);
  const bottomDeep = isBrightBottom
    ? mixHex(shadeHex(bottomMain, 0.56), '#334155', 0.56)
    : hueShiftDeepShade(bottomMain, 0.45);

  const sockMain = topMain;
  const sockRim = topRim;
  const sockShade = topShade;
  const sockDeep = topDeep;
  const sockBand = colorDistanceHex(topAccent, sockMain) >= 45 ? topAccent : isBrightKit ? '#1e293b' : '#f8fafc';

  const bootPalette = ['#f8fafc', '#38bdf8', '#f43f5e', '#1e293b'] as const;
  const shoeMain = bootPalette[h % bootPalette.length];
  const shoeRim = hueShiftHighlight(shoeMain, 0.30);
  const shoeShade = hueShiftMidShade(shoeMain, 0.34);

  return {
    primary: topMain,
    secondary: topAccent,
    isBrightKit,
    topRim,
    topMain,
    topShade,
    topDeep,
    topHighlight: topRim,
    topAccent,
    bottomRim,
    bottomMain,
    bottomShade,
    bottomDeep,
    sockRim,
    sockMain,
    sockShade,
    sockDeep,
    sockBand,
    shoeRim,
    shoeMain,
    shoeShade,
    shoeHighlight: shoeRim,
    isGk,
    gloveRim: '#ffffff',
    gloveMain: '#f1f5f9',
    gloveShade: '#94a3b8',
    gloveTrim: '#0ea5e9',
    jerseyNumberSeed: (h % 4) + 1,
    jerseyNumberColor: isBrightKit ? '#1e293b' : '#f8fafc',
  };
}

interface ShadedToneRamp {
  readonly rim: string;
  readonly base: string;
  readonly mid: string;
  readonly deep: string;
  readonly blush: string;
  readonly isDyedTips?: boolean;
}

function buildSkinRamp(tokens: PlayerAppearanceVisualTokens): ShadedToneRamp {
  return {
    rim: hueShiftHighlight(tokens.skin.highlight, 0.26),
    base: tokens.skin.base,
    mid: mixHex(tokens.skin.shadow, '#3b2442', 0.18),
    deep: hueShiftDeepShade(tokens.skin.shadow, 0.36),
    blush: tokens.skin.blush,
  };
}

function buildHairRamp(tokens: PlayerAppearanceVisualTokens): ShadedToneRamp {
  return {
    rim: tokens.hair.isDyedTips
      ? tokens.hair.highlight
      : hueShiftHighlight(tokens.hair.highlight, 0.22),
    base: tokens.hair.base,
    mid: mixHex(tokens.hair.shadow, '#1b1838', 0.24),
    deep: hueShiftDeepShade(tokens.hair.shadow, 0.38),
    blush: tokens.hair.highlight,
    isDyedTips: tokens.hair.isDyedTips,
  };
}

// ============================================================================
// 3. Hero Athletic 48x56 (2.65-Head) Proportions, 13x12 Head, 14 Hairs & 5 Eyes
// ============================================================================

interface AthleticHeightMetrics {
  readonly tier: PlayerHeightTier;
  readonly headTopY: number;
  readonly headH: number;
  readonly torsoH: number;
  readonly hipY: number;
  readonly legLen: number;
  readonly shoulderHalfW: number;
  readonly waistHalfW: number;
  readonly horizontalTierShiftY: number;
}

const ATHLETIC_HEIGHT_METRICS: Readonly<Record<PlayerHeightTier, AthleticHeightMetrics>> = {
  S: {
    tier: 'S',
    headTopY: 13,
    headH: 11,
    torsoH: 11,
    hipY: 36,
    legLen: 15,
    shoulderHalfW: 5,
    waistHalfW: 4,
    horizontalTierShiftY: 2,
  },
  M: {
    tier: 'M',
    headTopY: 10,
    headH: 12,
    torsoH: 12,
    hipY: 35,
    legLen: 16,
    shoulderHalfW: 6,
    waistHalfW: 4,
    horizontalTierShiftY: 0,
  },
  L: {
    tier: 'L',
    headTopY: 7,
    headH: 12,
    torsoH: 13,
    hipY: 33,
    legLen: 18,
    shoulderHalfW: 7,
    waistHalfW: 5,
    horizontalTierShiftY: -2,
  },
};

function safeY(y: number): number {
  return Math.max(1, Math.min(PITCH_SPRITE_CELL_H - 2, Math.round(y)));
}

function safeX(x: number): number {
  return Math.max(1, Math.min(PITCH_SPRITE_CELL_W - 2, Math.round(x)));
}

function setHeadPx(
  g: PixelGrid,
  headCx: number,
  dx: number,
  y: number,
  color: string,
  flipLocal = false,
): void {
  const rx = flipLocal ? headCx - dx : headCx + dx;
  g.set(safeX(rx), safeY(y), color);
}

function spanHead(
  g: PixelGrid,
  headCx: number,
  y: number,
  dx0: number,
  dx1: number,
  color: string,
  flipLocal = false,
): void {
  const a = flipLocal ? headCx - dx1 : headCx + dx0;
  const b = flipLocal ? headCx - dx0 : headCx + dx1;
  g.span(safeY(y), safeX(Math.min(a, b)), safeX(Math.max(a, b)), color);
}

function fillRectHead(
  g: PixelGrid,
  headCx: number,
  dx: number,
  y: number,
  w: number,
  h: number,
  color: string,
  flipLocal = false,
): void {
  const sy = safeY(y);
  const ey = Math.min(PITCH_SPRITE_CELL_H - 2, sy + Math.max(0, h) - 1);
  for (let row = sy; row <= ey; row += 1) {
    spanHead(g, headCx, row, dx, dx + w - 1, color, flipLocal);
  }
}

function paintAthleticFrontEyes(
  g: PixelGrid,
  headCx: number,
  headTopY: number,
  eyeStyle: PlayerEyeStyleId,
  skin: ShadedToneRamp,
): void {
  const eyeY = headTopY + 6;
  const browY = eyeY - 1;
  const mouthY = headTopY + 9;

  if (eyeStyle === 'narrow') {
    spanHead(g, headCx, browY, -4, -2, '#241c24');
    spanHead(g, headCx, browY, 2, 4, '#241c24');
    spanHead(g, headCx, eyeY, -4, -2, '#141016');
    spanHead(g, headCx, eyeY, 2, 4, '#141016');
    setHeadPx(g, headCx, -4, eyeY, '#ffffff');
    setHeadPx(g, headCx, 4, eyeY, '#ffffff');
    spanHead(g, headCx, mouthY, -1, 1, skin.mid);
    return;
  }

  if (eyeStyle === 'sharp') {
    setHeadPx(g, headCx, -4, browY, '#141016');
    spanHead(g, headCx, browY + 1, -3, -2, '#141016');
    setHeadPx(g, headCx, 4, browY, '#141016');
    spanHead(g, headCx, browY + 1, 2, 3, '#141016');
    setHeadPx(g, headCx, -4, eyeY, '#ffffff');
    setHeadPx(g, headCx, -3, eyeY, '#141724');
    setHeadPx(g, headCx, 4, eyeY, '#ffffff');
    setHeadPx(g, headCx, 3, eyeY, '#141724');
    spanHead(g, headCx, mouthY, -1, 1, '#9a6859');
    return;
  }

  if (eyeStyle === 'gentle') {
    spanHead(g, headCx, browY, -4, -2, '#3a2b30');
    spanHead(g, headCx, browY, 2, 4, '#3a2b30');
    setHeadPx(g, headCx, -4, eyeY, '#ffffff');
    setHeadPx(g, headCx, -3, eyeY, '#1a1726');
    setHeadPx(g, headCx, -3, eyeY + 1, '#475569');
    setHeadPx(g, headCx, 4, eyeY, '#ffffff');
    setHeadPx(g, headCx, 3, eyeY, '#1a1726');
    setHeadPx(g, headCx, 3, eyeY + 1, '#475569');
    setHeadPx(g, headCx, -4, mouthY - 1, skin.blush);
    setHeadPx(g, headCx, 4, mouthY - 1, skin.blush);
    spanHead(g, headCx, mouthY, -1, 1, '#b87670');
    return;
  }

  if (eyeStyle === 'wide') {
    spanHead(g, headCx, browY - 1, -4, -2, '#141016');
    spanHead(g, headCx, browY - 1, 2, 4, '#141016');
    fillRectHead(g, headCx, -4, eyeY, 1, 2, '#ffffff');
    fillRectHead(g, headCx, -3, eyeY, 1, 2, '#161822');
    fillRectHead(g, headCx, 4, eyeY, 1, 2, '#ffffff');
    fillRectHead(g, headCx, 3, eyeY, 1, 2, '#161822');
    spanHead(g, headCx, mouthY, -1, 1, '#c07a72');
    return;
  }

  // normal
  spanHead(g, headCx, browY, -4, -2, '#241c24');
  spanHead(g, headCx, browY, 2, 4, '#241c24');
  setHeadPx(g, headCx, -4, eyeY, '#ffffff');
  setHeadPx(g, headCx, -3, eyeY, '#161822');
  setHeadPx(g, headCx, 4, eyeY, '#ffffff');
  setHeadPx(g, headCx, 3, eyeY, '#161822');
  spanHead(g, headCx, mouthY, -1, 1, '#a97464');
}

function paintAthleticSideEye(
  g: PixelGrid,
  headCx: number,
  headTopY: number,
  eyeStyle: PlayerEyeStyleId,
  flipLocal: boolean,
  skin: ShadedToneRamp,
): void {
  const eyeY = headTopY + 6;
  const browY = eyeY - 1;
  const mouthY = headTopY + 9;

  if (eyeStyle === 'narrow') {
    spanHead(g, headCx, browY, 2, 4, '#241c24', flipLocal);
    spanHead(g, headCx, eyeY, 2, 4, '#141016', flipLocal);
    setHeadPx(g, headCx, 4, eyeY, '#ffffff', flipLocal);
    spanHead(g, headCx, mouthY, 3, 4, skin.mid, flipLocal);
    return;
  }

  if (eyeStyle === 'sharp') {
    setHeadPx(g, headCx, 1, browY, '#141016', flipLocal);
    spanHead(g, headCx, browY + 1, 2, 4, '#141016', flipLocal);
    setHeadPx(g, headCx, 3, eyeY, '#141724', flipLocal);
    setHeadPx(g, headCx, 4, eyeY, '#ffffff', flipLocal);
    spanHead(g, headCx, mouthY, 3, 4, '#9a6859', flipLocal);
    return;
  }

  if (eyeStyle === 'wide') {
    spanHead(g, headCx, browY - 1, 2, 4, '#141016', flipLocal);
    fillRectHead(g, headCx, 2, eyeY, 2, 2, '#161822', flipLocal);
    fillRectHead(g, headCx, 4, eyeY, 1, 2, '#ffffff', flipLocal);
    spanHead(g, headCx, mouthY, 3, 4, '#c07a72', flipLocal);
    return;
  }

  if (eyeStyle === 'gentle') {
    spanHead(g, headCx, browY, 2, 4, '#3a2b30', flipLocal);
    setHeadPx(g, headCx, 3, eyeY, '#1a1726', flipLocal);
    setHeadPx(g, headCx, 4, eyeY, '#ffffff', flipLocal);
    setHeadPx(g, headCx, 1, mouthY - 1, skin.blush, flipLocal);
    spanHead(g, headCx, mouthY, 3, 4, '#b87670', flipLocal);
    return;
  }

  spanHead(g, headCx, browY, 2, 4, '#241c24', flipLocal);
  setHeadPx(g, headCx, 3, eyeY, '#161822', flipLocal);
  setHeadPx(g, headCx, 4, eyeY, '#ffffff', flipLocal);
  spanHead(g, headCx, mouthY, 3, 4, '#a97464', flipLocal);
}

function paintAthleticFrontHair(
  g: PixelGrid,
  headCx: number,
  headTopY: number,
  style: PlayerHairStyleId,
  hair: ShadedToneRamp,
  skin: ShadedToneRamp,
): void {
  const hy = headTopY;

  if (style === 'bald') {
    spanHead(g, headCx, hy, -4, 4, skin.base);
    spanHead(g, headCx, hy + 1, -3, 0, skin.rim);
    setHeadPx(g, headCx, -2, hy + 1, '#ffffff');
    setHeadPx(g, headCx, -1, hy + 2, '#ffffff');
    return;
  }
  if (style === 'buzz') {
    spanHead(g, headCx, hy, -4, 4, hair.base);
    spanHead(g, headCx, hy + 1, -5, 5, hair.base);
    spanHead(g, headCx, hy + 2, -5, 5, hair.mid);
    spanHead(g, headCx, hy, -3, 1, hair.rim);
    return;
  }
  if (style === 'fade_top') {
    spanHead(g, headCx, hy - 2, -4, 4, hair.rim);
    spanHead(g, headCx, hy - 1, -4, 4, hair.base);
    spanHead(g, headCx, hy, -4, 4, hair.base);
    spanHead(g, headCx, hy + 1, -4, 4, hair.mid);
    fillRectHead(g, headCx, -5, hy + 2, 1, 4, skin.mid);
    fillRectHead(g, headCx, 5, hy + 2, 1, 4, skin.mid);
    return;
  }
  if (style === 'afro') {
    spanHead(g, headCx, hy - 2, -5, 5, hair.base);
    spanHead(g, headCx, hy - 1, -6, 6, hair.base);
    for (let y = hy; y <= hy + 3; y += 1) {
      spanHead(g, headCx, y, -6, 6, hair.base);
    }
    spanHead(g, headCx, hy - 1, -4, -1, hair.rim);
    setHeadPx(g, headCx, 3, hy, hair.rim);
    fillRectHead(g, headCx, -6, hy + 4, 2, 3, hair.mid);
    fillRectHead(g, headCx, 5, hy + 4, 2, 3, hair.mid);
    return;
  }
  if (style === 'spiky') {
    setHeadPx(g, headCx, -3, hy - 2, hair.rim);
    setHeadPx(g, headCx, 0, hy - 2, hair.rim);
    setHeadPx(g, headCx, 3, hy - 2, hair.rim);
    spanHead(g, headCx, hy - 1, -4, 4, hair.base);
    spanHead(g, headCx, hy, -5, 5, hair.base);
    spanHead(g, headCx, hy + 1, -5, 5, hair.base);
    spanHead(g, headCx, hy + 2, -4, 4, hair.mid);
    setHeadPx(g, headCx, -3, hy + 3, hair.base);
    setHeadPx(g, headCx, 0, hy + 3, hair.base);
    setHeadPx(g, headCx, 3, hy + 3, hair.base);
    return;
  }
  if (style === 'curly') {
    spanHead(g, headCx, hy - 2, -4, 4, hair.base);
    spanHead(g, headCx, hy - 1, -5, 5, hair.base);
    spanHead(g, headCx, hy, -5, 5, hair.base);
    spanHead(g, headCx, hy + 1, -5, 5, hair.base);
    setHeadPx(g, headCx, -3, hy - 1, hair.rim);
    setHeadPx(g, headCx, 0, hy - 1, hair.rim);
    setHeadPx(g, headCx, 3, hy, hair.rim);
    fillRectHead(g, headCx, -4, hy + 2, 2, 2, hair.base);
    fillRectHead(g, headCx, -1, hy + 2, 3, 2, hair.mid);
    fillRectHead(g, headCx, 3, hy + 2, 2, 2, hair.base);
    return;
  }
  if (style === 'two_block') {
    spanHead(g, headCx, hy - 1, -4, 4, hair.base);
    spanHead(g, headCx, hy, -5, 5, hair.base);
    spanHead(g, headCx, hy + 1, -5, 5, hair.base);
    spanHead(g, headCx, hy + 2, -5, 5, hair.base);
    spanHead(g, headCx, hy + 3, -4, 4, hair.mid);
    spanHead(g, headCx, hy, -4, -1, hair.rim);
    fillRectHead(g, headCx, -5, hy + 3, 1, 3, skin.mid);
    fillRectHead(g, headCx, 5, hy + 3, 1, 3, skin.mid);
    return;
  }
  if (style === 'parted') {
    spanHead(g, headCx, hy - 1, -4, 4, hair.base);
    spanHead(g, headCx, hy, -5, 5, hair.base);
    spanHead(g, headCx, hy + 1, -5, 5, hair.base);
    spanHead(g, headCx, hy + 2, -5, 0, hair.base);
    spanHead(g, headCx, hy + 2, 2, 5, hair.base);
    setHeadPx(g, headCx, 1, hy + 2, skin.base);
    spanHead(g, headCx, hy + 3, -4, -1, hair.mid);
    spanHead(g, headCx, hy, -4, -1, hair.rim);
    return;
  }
  if (style === 'swept_back') {
    spanHead(g, headCx, hy - 2, -3, 3, hair.rim);
    spanHead(g, headCx, hy - 1, -4, 4, hair.base);
    spanHead(g, headCx, hy, -5, 5, hair.base);
    spanHead(g, headCx, hy + 1, -5, 5, hair.mid);
    setHeadPx(g, headCx, -5, hy + 2, hair.mid);
    setHeadPx(g, headCx, 5, hy + 2, hair.mid);
    return;
  }
  if (style === 'braids') {
    spanHead(g, headCx, hy - 1, -4, 4, hair.base);
    spanHead(g, headCx, hy, -5, 5, hair.base);
    spanHead(g, headCx, hy + 1, -5, 5, hair.mid);
    setHeadPx(g, headCx, -2, hy, hair.deep);
    setHeadPx(g, headCx, 2, hy, hair.deep);
    fillRectHead(g, headCx, -6, hy + 2, 1, 9, hair.base);
    setHeadPx(g, headCx, -6, hy + 5, hair.rim);
    fillRectHead(g, headCx, 6, hy + 2, 1, 9, hair.base);
    setHeadPx(g, headCx, 6, hy + 5, hair.rim);
    return;
  }
  if (style === 'dreads') {
    spanHead(g, headCx, hy - 1, -4, 4, hair.base);
    spanHead(g, headCx, hy, -6, 6, hair.base);
    spanHead(g, headCx, hy + 1, -6, 6, hair.mid);
    fillRectHead(g, headCx, -6, hy + 2, 2, 9, hair.base);
    fillRectHead(g, headCx, -6, hy + 8, 1, 3, hair.deep);
    fillRectHead(g, headCx, 5, hy + 2, 2, 9, hair.base);
    fillRectHead(g, headCx, 6, hy + 8, 1, 3, hair.deep);
    spanHead(g, headCx, hy, -3, 1, hair.rim);
    return;
  }
  if (style === 'long_flow') {
    spanHead(g, headCx, hy - 1, -4, 4, hair.base);
    spanHead(g, headCx, hy, -5, 5, hair.base);
    spanHead(g, headCx, hy + 1, -5, 5, hair.base);
    fillRectHead(g, headCx, -6, hy + 2, 2, 10, hair.base);
    fillRectHead(g, headCx, -5, hy + 4, 1, 5, hair.rim);
    fillRectHead(g, headCx, 5, hy + 2, 2, 10, hair.base);
    fillRectHead(g, headCx, 5, hy + 8, 2, 4, hair.mid);
    return;
  }
  if (style === 'ponytail') {
    spanHead(g, headCx, hy - 1, -4, 4, hair.base);
    spanHead(g, headCx, hy, -5, 5, hair.base);
    spanHead(g, headCx, hy + 1, -5, 5, hair.mid);
    spanHead(g, headCx, hy, -4, 1, hair.rim);
    setHeadPx(g, headCx, 5, hy + 3, '#e2e8f0');
    fillRectHead(g, headCx, 6, hy + 3, 2, 7, hair.base);
    return;
  }

  // short_neat
  spanHead(g, headCx, hy - 1, -4, 4, hair.base);
  spanHead(g, headCx, hy, -5, 5, hair.base);
  spanHead(g, headCx, hy + 1, -5, 5, hair.base);
  spanHead(g, headCx, hy + 2, -5, -3, hair.mid);
  spanHead(g, headCx, hy + 2, -1, 1, hair.base);
  spanHead(g, headCx, hy + 2, 3, 5, hair.mid);
  spanHead(g, headCx, hy, -4, 0, hair.rim);
}

function paintAthleticSideHair(
  g: PixelGrid,
  headCx: number,
  headTopY: number,
  style: PlayerHairStyleId,
  hair: ShadedToneRamp,
  skin: ShadedToneRamp,
  trail: number,
  flipLocal: boolean,
): void {
  const hy = headTopY;

  if (style === 'bald') {
    spanHead(g, headCx, hy, -4, 3, skin.base, flipLocal);
    spanHead(g, headCx, hy + 1, -2, 1, skin.rim, flipLocal);
    setHeadPx(g, headCx, 0, hy + 1, '#ffffff', flipLocal);
    setHeadPx(g, headCx, 1, hy + 2, '#ffffff', flipLocal);
    return;
  }
  if (style === 'buzz') {
    spanHead(g, headCx, hy, -4, 4, hair.base, flipLocal);
    spanHead(g, headCx, hy + 1, -5, 4, hair.base, flipLocal);
    spanHead(g, headCx, hy + 2, -5, 4, hair.mid, flipLocal);
    fillRectHead(g, headCx, -5, hy + 3, 2, 4, hair.mid, flipLocal);
    spanHead(g, headCx, hy, -3, 1, hair.rim, flipLocal);
    return;
  }
  if (style === 'fade_top') {
    spanHead(g, headCx, hy - 2, -4, 4, hair.rim, flipLocal);
    spanHead(g, headCx, hy - 1, -4, 4, hair.base, flipLocal);
    spanHead(g, headCx, hy, -4, 4, hair.base, flipLocal);
    spanHead(g, headCx, hy + 1, -4, 4, hair.mid, flipLocal);
    fillRectHead(g, headCx, -5, hy + 2, 3, 5, skin.mid, flipLocal);
    return;
  }
  if (style === 'afro') {
    spanHead(g, headCx, hy - 2, -5, 4, hair.base, flipLocal);
    spanHead(g, headCx, hy - 1, -6, 5, hair.base, flipLocal);
    for (let y = hy; y <= hy + 3; y += 1) {
      spanHead(g, headCx, y, -6, 5, hair.base, flipLocal);
    }
    fillRectHead(g, headCx, -6, hy + 4, 3, 4, hair.mid, flipLocal);
    spanHead(g, headCx, hy - 1, -4, 2, hair.rim, flipLocal);
    return;
  }
  if (style === 'spiky') {
    spanHead(g, headCx, hy - 2, -3, -1, hair.rim, flipLocal);
    spanHead(g, headCx, hy - 2, 1, 3, hair.rim, flipLocal);
    spanHead(g, headCx, hy - 1, -4, 4, hair.base, flipLocal);
    spanHead(g, headCx, hy, -5, 4, hair.base, flipLocal);
    spanHead(g, headCx, hy + 1, -5, 4, hair.base, flipLocal);
    fillRectHead(g, headCx, -5, hy + 2, 2, 5, hair.mid, flipLocal);
    spanHead(g, headCx, hy + 2, 2, 4, hair.base, flipLocal);
    return;
  }
  if (style === 'curly') {
    spanHead(g, headCx, hy - 2, -4, 4, hair.base, flipLocal);
    spanHead(g, headCx, hy - 1, -5, 4, hair.base, flipLocal);
    spanHead(g, headCx, hy, -5, 5, hair.base, flipLocal);
    spanHead(g, headCx, hy + 1, -5, 4, hair.base, flipLocal);
    setHeadPx(g, headCx, -3, hy - 1, hair.rim, flipLocal);
    setHeadPx(g, headCx, 2, hy - 1, hair.rim, flipLocal);
    fillRectHead(g, headCx, -5, hy + 2, 3, 5, hair.mid, flipLocal);
    return;
  }
  if (style === 'two_block') {
    spanHead(g, headCx, hy - 1, -4, 4, hair.base, flipLocal);
    spanHead(g, headCx, hy, -5, 5, hair.base, flipLocal);
    spanHead(g, headCx, hy + 1, -5, 5, hair.base, flipLocal);
    spanHead(g, headCx, hy + 2, -5, 5, hair.mid, flipLocal);
    spanHead(g, headCx, hy + 3, 1, 5, hair.base, flipLocal);
    fillRectHead(g, headCx, -5, hy + 3, 3, 4, skin.mid, flipLocal);
    spanHead(g, headCx, hy, -3, 2, hair.rim, flipLocal);
    return;
  }
  if (style === 'parted') {
    spanHead(g, headCx, hy - 1, -4, 4, hair.base, flipLocal);
    spanHead(g, headCx, hy, -5, 5, hair.base, flipLocal);
    spanHead(g, headCx, hy + 1, -5, 5, hair.base, flipLocal);
    spanHead(g, headCx, hy + 2, -5, 1, hair.base, flipLocal);
    spanHead(g, headCx, hy + 3, 2, 5, hair.base, flipLocal);
    fillRectHead(g, headCx, -5, hy + 3, 2, 4, hair.mid, flipLocal);
    spanHead(g, headCx, hy, -3, 2, hair.rim, flipLocal);
    return;
  }
  if (style === 'swept_back') {
    spanHead(g, headCx, hy - 2, -3, 3, hair.rim, flipLocal);
    spanHead(g, headCx, hy - 1, -4, 4, hair.base, flipLocal);
    spanHead(g, headCx, hy, -5, 4, hair.base, flipLocal);
    spanHead(g, headCx, hy + 1, -5, 4, hair.mid, flipLocal);
    fillRectHead(g, headCx, -5, hy + 2, 2, 5, hair.base, flipLocal);
    return;
  }
  if (style === 'ponytail') {
    spanHead(g, headCx, hy - 1, -4, 4, hair.base, flipLocal);
    spanHead(g, headCx, hy, -5, 4, hair.base, flipLocal);
    spanHead(g, headCx, hy + 1, -5, 4, hair.mid, flipLocal);
    fillRectHead(g, headCx, -5, hy + 2, 2, 5, hair.base, flipLocal);
    setHeadPx(g, headCx, -6, hy + 2, '#e2e8f0', flipLocal);
    const pDrop = trail;
    spanHead(g, headCx, hy + 2 + pDrop, -8, -6, hair.base, flipLocal);
    spanHead(g, headCx, hy + 3 + pDrop, -9, -6, hair.rim, flipLocal);
    spanHead(g, headCx, hy + 4 + pDrop, -9, -7, hair.base, flipLocal);
    spanHead(g, headCx, hy + 5 + pDrop, -8, -6, hair.mid, flipLocal);
    spanHead(g, headCx, hy + 6 + pDrop, -8, -6, hair.deep, flipLocal);
    return;
  }
  if (style === 'long_flow' || style === 'dreads' || style === 'braids') {
    spanHead(g, headCx, hy - 1, -4, 4, hair.base, flipLocal);
    spanHead(g, headCx, hy, -5, 5, hair.base, flipLocal);
    spanHead(g, headCx, hy + 1, -5, 5, hair.base, flipLocal);
    spanHead(g, headCx, hy, -3, 2, hair.rim, flipLocal);
    const tailLen = style === 'long_flow' ? 10 : 9;
    for (let dy = 2; dy <= tailLen; dy += 1) {
      spanHead(
        g,
        headCx,
        hy + dy,
        -6 - trail,
        -3,
        dy > tailLen - 2 ? hair.mid : hair.base,
        flipLocal,
      );
      if (style === 'dreads' && dy % 3 === 0) {
        setHeadPx(g, headCx, -5 - trail, hy + dy, hair.deep, flipLocal);
      } else if (style === 'braids' && dy % 2 === 0) {
        setHeadPx(g, headCx, -4 - trail, hy + dy, hair.rim, flipLocal);
      }
    }
    return;
  }

  // short_neat
  spanHead(g, headCx, hy - 1, -4, 4, hair.base, flipLocal);
  spanHead(g, headCx, hy, -5, 4, hair.base, flipLocal);
  spanHead(g, headCx, hy + 1, -5, 5, hair.base, flipLocal);
  spanHead(g, headCx, hy + 2, -5, 5, hair.base, flipLocal);
  fillRectHead(g, headCx, -5, hy + 3, 2, 5, hair.mid, flipLocal);
  spanHead(g, headCx, hy, -3, 1, hair.rim, flipLocal);
  setHeadPx(g, headCx, 4, hy + 3, hair.base, flipLocal);
}

function paintAthleticBackHair(
  g: PixelGrid,
  headCx: number,
  headTopY: number,
  style: PlayerHairStyleId,
  hair: ShadedToneRamp,
  skin: ShadedToneRamp,
): void {
  const hy = headTopY;
  if (style === 'bald') {
    for (let y = hy; y <= hy + 8; y += 1) {
      spanHead(g, headCx, y, -4, 4, y >= hy + 7 ? skin.mid : skin.base);
    }
    spanHead(g, headCx, hy + 1, -2, 0, skin.rim);
    setHeadPx(g, headCx, -1, hy + 1, '#ffffff');
    return;
  }

  for (let y = hy; y <= hy + 7; y += 1) {
    spanHead(g, headCx, y, -5, 5, y >= hy + 6 ? hair.mid : hair.base);
  }
  spanHead(g, headCx, hy - 1, -4, 4, hair.base);
  spanHead(g, headCx, hy + 8, -4, 4, hair.deep);
  spanHead(g, headCx, hy + 1, -3, 1, hair.rim);

  if (style === 'fade_top') {
    spanHead(g, headCx, hy - 2, -4, 4, hair.rim);
    spanHead(g, headCx, hy + 6, -4, 4, skin.mid);
    spanHead(g, headCx, hy + 7, -4, 4, skin.mid);
  } else if (style === 'afro') {
    spanHead(g, headCx, hy - 2, -5, 5, hair.base);
    for (let y = hy - 1; y <= hy + 6; y += 1) {
      spanHead(g, headCx, y, -6, 6, hair.base);
    }
    spanHead(g, headCx, hy - 1, -4, 1, hair.rim);
  } else if (style === 'spiky') {
    setHeadPx(g, headCx, -3, hy - 2, hair.rim);
    setHeadPx(g, headCx, 0, hy - 2, hair.rim);
    setHeadPx(g, headCx, 3, hy - 2, hair.rim);
  } else if (style === 'ponytail') {
    spanHead(g, headCx, hy + 6, -1, 1, '#e2e8f0');
    for (let y = hy + 7; y <= hy + 12; y += 1) {
      spanHead(g, headCx, y, -2, 2, y >= hy + 10 ? hair.mid : hair.base);
    }
  } else if (style === 'long_flow' || style === 'dreads' || style === 'braids') {
    const endDy = style === 'long_flow' ? 12 : 11;
    for (let dy = 8; dy <= endDy; dy += 1) {
      spanHead(g, headCx, hy + dy, -5, 5, dy >= endDy - 1 ? hair.mid : hair.base);
    }
  }
}

function paintAthleticHead(
  g: PixelGrid,
  headCx: number,
  headTopY: number,
  headH: number,
  headView: PitchHeadView,
  tokens: PlayerAppearanceVisualTokens,
  trail: number,
): void {
  const skin = buildSkinRamp(tokens);
  const hair = buildHairRamp(tokens);
  const { appearance } = tokens;
  const chinY = headTopY + headH - 1;

  if (headView === 'front') {
    if (appearance.hairStyle === 'long_flow' || appearance.hairStyle === 'dreads') {
      fillRectHead(g, headCx, -6, headTopY + 3, 13, 8, hair.mid);
    }
    spanHead(g, headCx, headTopY + 1, -4, 4, skin.base);
    for (let y = headTopY + 2; y <= chinY - 2; y += 1) {
      spanHead(g, headCx, y, -5, 5, skin.base);
    }
    spanHead(g, headCx, chinY - 1, -4, 4, skin.base);
    spanHead(g, headCx, chinY, -2, 2, skin.mid);
    spanHead(g, headCx, headTopY + 3, -4, -1, skin.rim);
    setHeadPx(g, headCx, -5, headTopY + 6, skin.base);
    setHeadPx(g, headCx, 5, headTopY + 6, skin.mid);

    paintAthleticFrontEyes(g, headCx, headTopY, appearance.eyeStyle, skin);
    paintAthleticFrontHair(g, headCx, headTopY, appearance.hairStyle, hair, skin);
    return;
  }

  if (headView === 'back') {
    if (
      appearance.hairStyle !== 'long_flow' &&
      appearance.hairStyle !== 'dreads' &&
      appearance.hairStyle !== 'braids'
    ) {
      setHeadPx(g, headCx, -5, headTopY + 6, skin.base);
      setHeadPx(g, headCx, 5, headTopY + 6, skin.mid);
    }
    paintAthleticBackHair(g, headCx, headTopY, appearance.hairStyle, hair, skin);
    return;
  }

  // 'side' (facing right) or 'side_left' (facing left)
  const flipLocal = headView === 'side_left';
  spanHead(g, headCx, headTopY + 1, -4, 4, skin.base, flipLocal);
  for (let y = headTopY + 2; y <= chinY - 2; y += 1) {
    spanHead(g, headCx, y, -4, 5, skin.base, flipLocal);
  }
  spanHead(g, headCx, chinY - 1, -4, 4, skin.base, flipLocal);
  spanHead(g, headCx, chinY, -3, 2, skin.mid, flipLocal);
  spanHead(g, headCx, headTopY + 3, 1, 4, skin.rim, flipLocal);
  if (
    appearance.hairStyle !== 'long_flow' &&
    appearance.hairStyle !== 'dreads' &&
    appearance.hairStyle !== 'afro'
  ) {
    setHeadPx(g, headCx, -3, headTopY + 6, skin.mid, flipLocal);
  }
  paintAthleticSideEye(g, headCx, headTopY, appearance.eyeStyle, flipLocal, skin);
  paintAthleticSideHair(g, headCx, headTopY, appearance.hairStyle, hair, skin, trail, flipLocal);
}

// ============================================================================
// 4. Articulated 48x56 Hero Athletic 3/4 Body, Limbs & 18 Poses (59 Frames)
// ============================================================================

function paintLimbSegment(
  g: PixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickW: number,
  color: string,
  highlightColor?: string,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(1, Math.abs(dy), Math.abs(dx));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const px = Math.round(x0 + dx * t);
    const py = Math.round(y0 + dy * t);
    g.fillRect(px, py, thickW, 1, color);
    if (highlightColor && thickW >= 2 && i < steps * 0.7) {
      g.set(px, py, highlightColor);
    }
  }
}

function paintHandOrGlove(
  g: PixelGrid,
  x: number,
  y: number,
  isBack: boolean,
  kit: PitchKitPalette,
  skin: ShadedToneRamp,
): void {
  if (kit.isGk) {
    g.fillRect(x - 1, y - 1, 4, 3, isBack ? kit.gloveShade : kit.gloveMain);
    if (!isBack) {
      g.set(x - 1, y - 1, kit.gloveRim);
      g.span(y + 1, x - 1, x + 2, kit.gloveTrim);
    } else {
      g.span(y + 1, x - 1, x + 1, kit.gloveTrim);
    }
  } else {
    g.fillRect(x, y, 2, 2, isBack ? skin.mid : skin.base);
    if (!isBack) g.set(x, y, skin.rim);
  }
}

function paintArticulatedLeg(
  g: PixelGrid,
  hipX: number,
  hipY: number,
  kneeX: number,
  kneeY: number,
  footX: number,
  footY: number,
  isBack: boolean,
  kit: PitchKitPalette,
  skin: ShadedToneRamp,
  bootDir: 1 | -1 = 1,
): void {
  const shortsCol = isBack ? kit.bottomShade : kit.bottomMain;
  const shortsRim = isBack ? kit.bottomMain : kit.bottomRim;
  const skinCol = isBack ? skin.mid : skin.base;
  const sockCol = isBack ? kit.sockShade : kit.sockMain;
  const sockRim = isBack ? kit.sockMain : kit.sockRim;
  const shoeCol = isBack ? kit.shoeShade : kit.shoeMain;
  const shoeDark = hueShiftDeepShade(kit.shoeMain, 0.42);

  // Upper muscular thigh (shorts with outer stripe hint) -> knee
  const thighMidX = Math.round(hipX + (kneeX - hipX) * 0.64);
  const thighMidY = Math.round(hipY + (kneeY - hipY) * 0.64);
  paintLimbSegment(g, hipX - 2, hipY, thighMidX - 2, thighMidY, 5, shortsCol, shortsRim);
  if (!isBack) {
    g.set(thighMidX + 1, thighMidY - 1, kit.topAccent);
  }
  paintLimbSegment(
    g,
    thighMidX - 1,
    thighMidY,
    kneeX - 1,
    kneeY,
    3,
    skinCol,
    isBack ? undefined : skin.rim,
  );

  // Knee -> sock band -> sculpted calf sock -> studded cleat
  const ankleY = footY - 2;
  const sockStartX = Math.round(kneeX + (footX - kneeX) * 0.24);
  const sockStartY = Math.round(kneeY + (ankleY - kneeY) * 0.24);
  const calfMidX = Math.round(sockStartX + (footX - sockStartX) * 0.5);
  const calfMidY = Math.round(sockStartY + (ankleY - sockStartY) * 0.5);
  paintLimbSegment(g, kneeX - 1, kneeY, sockStartX - 1, sockStartY, 3, skinCol);
  paintLimbSegment(g, sockStartX - 1, sockStartY, calfMidX - 1, calfMidY, 4, sockCol, sockRim);
  paintLimbSegment(g, calfMidX - 1, calfMidY, footX - 1, ankleY, 3, sockCol, sockRim);

  // Sock top contrast band + sculpted studded cleat
  g.span(sockStartY, sockStartX - 1, sockStartX + 2, isBack ? kit.sockShade : kit.sockBand);
  const bootLeft = bootDir > 0 ? footX - 1 : footX - 4;
  const bootRight = bootDir > 0 ? footX + 4 : footX + 1;
  g.span(footY - 1, bootLeft, bootRight, shoeCol);
  g.span(footY, bootLeft, bootRight, shoeDark);
  if (!isBack) {
    g.set(bootDir > 0 ? footX : footX - 1, footY - 1, kit.shoeRim);
    g.set(bootDir > 0 ? bootRight - 1 : bootLeft + 1, footY, kit.topAccent);
  }
}

function paintArticulatedArm(
  g: PixelGrid,
  shX: number,
  shY: number,
  elX: number,
  elY: number,
  handX: number,
  handY: number,
  isBack: boolean,
  kit: PitchKitPalette,
  skin: ShadedToneRamp,
): void {
  const sleeveCol = isBack ? kit.topShade : kit.topMain;
  const sleeveRim = isBack ? kit.topMain : kit.topRim;
  const foreCol = kit.isGk
    ? sleeveCol
    : isBack
      ? skin.mid
      : skin.base;

  // Jersey sleeve (shoulder -> elbow) with cuff trim
  paintLimbSegment(g, shX - 1, shY, elX - 1, elY, 3, sleeveCol, sleeveRim);
  g.span(elY, elX - 1, elX + 1, isBack ? kit.topDeep : kit.topAccent);

  // Forearm (elbow -> hand/glove)
  paintLimbSegment(
    g,
    elX - 1,
    elY,
    handX - 1,
    handY,
    2,
    foreCol,
    kit.isGk || isBack ? undefined : skin.rim,
  );
  paintHandOrGlove(g, handX - 1, handY, isBack, kit, skin);
}

function paintJerseyNumber(
  g: PixelGrid,
  centerX: number,
  topY: number,
  seed: number,
  col: string,
): void {
  const n = seed % 4;
  if (n === 0) {
    g.span(topY, centerX - 2, centerX + 1, col);
    g.fillRect(centerX, topY + 1, 2, 3, col);
    g.span(topY + 4, centerX - 2, centerX + 1, col);
  } else if (n === 1) {
    g.fillRect(centerX - 1, topY, 2, 5, col);
  } else if (n === 2) {
    g.span(topY, centerX - 2, centerX + 2, col);
    g.set(centerX + 1, topY + 1, col);
    g.span(topY + 2, centerX - 2, centerX + 2, col);
    g.set(centerX - 1, topY + 3, col);
    g.span(topY + 4, centerX - 2, centerX + 2, col);
  } else {
    g.span(topY, centerX - 2, centerX + 1, col);
    g.set(centerX + 1, topY + 1, col);
    g.span(topY + 2, centerX - 2, centerX + 1, col);
    g.set(centerX + 1, topY + 3, col);
    g.span(topY + 4, centerX - 2, centerX + 1, col);
  }
}

function paintAthleticTorso(
  g: PixelGrid,
  cx: number,
  torsoTopY: number,
  hipY: number,
  m: AthleticHeightMetrics,
  kit: PitchKitPalette,
  skin: ShadedToneRamp,
  leanPx: number,
  view: PitchHeadView,
  headCx: number,
  chinY: number,
): void {
  const spanH = Math.max(1, hipY - torsoTopY);
  const isFrontOrBack = view === 'front' || view === 'back';
  const baseHalfTop = isFrontOrBack ? m.shoulderHalfW : m.shoulderHalfW - 1;
  const baseHalfBot = isFrontOrBack ? m.waistHalfW : m.waistHalfW;

  for (let ty = torsoTopY; ty < hipY; ty += 1) {
    const tDown = (ty - torsoTopY) / spanH;
    const shift = Math.round(leanPx * (1 - tDown));
    const halfW = Math.round(baseHalfTop * (1 - tDown) + baseHalfBot * tDown);
    const leftX = cx - halfW + shift;
    const rightX = cx + halfW + shift;
    const isLowerShade = ty >= hipY - 4;
    g.span(ty, leftX, rightX, isLowerShade ? kit.topShade : kit.topMain);
    // 42-deg top-left warm/white rim highlight
    if (ty <= torsoTopY + 4) {
      g.set(leftX, ty, kit.topRim);
    }
    // Cool sculpted right contour + crease fold so white/bright kits never look flat
    if (ty >= hipY - 3) {
      g.set(rightX, ty, kit.topDeep);
    } else if (!isFrontOrBack && ty >= torsoTopY + 4 && ty <= hipY - 5) {
      g.set(rightX, ty, kit.topShade);
    }
  }

  // Collar / V-neck / crest / 1px cloth crease fold
  const topLeft = cx - baseHalfTop + leanPx;
  const topRight = cx + baseHalfTop + leanPx;
  g.span(torsoTopY, cx - 2 + leanPx, cx + 2 + leanPx, kit.topAccent);
  g.span(torsoTopY + 1, topLeft + 1, topRight - 1, kit.topRim);
  g.set(cx + leanPx, torsoTopY + 1, kit.topAccent);

  if (view === 'back') {
    paintJerseyNumber(
      g,
      cx + Math.round(leanPx * 0.5),
      torsoTopY + 3,
      kit.jerseyNumberSeed,
      kit.jerseyNumberColor,
    );
  } else if (view === 'front') {
    g.span(torsoTopY + 3, cx - 4, cx + 4, kit.topAccent);
    g.span(torsoTopY + 3, cx - 2, cx + 2, kit.isBrightKit ? '#334155' : '#f8fafc');
    g.fillRect(cx + 2, torsoTopY + 1, 2, 2, '#facc15');
    g.span(hipY - 3, cx - baseHalfBot + 1, cx + baseHalfBot - 1, kit.topDeep);
  } else {
    const dir = view === 'side_left' ? -1 : 1;
    const chestShift = Math.round(leanPx * 0.72);
    g.span(torsoTopY + 3, cx + chestShift - 1, cx + chestShift + 3 * dir, kit.topAccent);
    g.set(cx + chestShift + 2 * dir, torsoTopY + 1, '#facc15');
    // Subtle 3/4 diagonal chest-to-rib fold crease
    g.set(cx + Math.round(leanPx * 0.45) - dir, torsoTopY + 5, kit.topShade);
    g.set(cx + Math.round(leanPx * 0.30), torsoTopY + 6, kit.topDeep);
    if (kit.isBrightKit) {
      g.set(cx + chestShift + dir, torsoTopY + 4, kit.jerseyNumberColor);
    }
  }

  // Shorts waistband & pelvis bridge with side stripe accent
  g.span(hipY - 1, cx - baseHalfBot - 1, cx + baseHalfBot + 1, kit.bottomMain);
  g.span(hipY, cx - baseHalfBot - 1, cx + baseHalfBot + 1, kit.bottomShade);
  g.span(hipY + 1, cx - baseHalfBot, cx + baseHalfBot, kit.bottomDeep);
  g.set(cx - baseHalfBot, hipY - 1, kit.bottomRim);

  // Continuous sculpted neck connecting torso to chin
  const neckStart = Math.min(torsoTopY - 1, chinY);
  const neckEnd = Math.max(torsoTopY, chinY);
  const neckCx = Math.round((cx + leanPx + headCx) * 0.5);
  for (let ny = neckStart; ny <= neckEnd; ny += 1) {
    g.span(ny, neckCx - 1, neckCx + 2, skin.mid);
    g.span(ny, neckCx - 1, neckCx + 1, skin.base);
  }
}

function paintSideAthleticFrame(
  g: PixelGrid,
  frameSpec: PitchSpriteFrameSpec,
  m: AthleticHeightMetrics,
  kit: PitchKitPalette,
  skin: ShadedToneRamp,
  tokens: PlayerAppearanceVisualTokens,
  trail: number,
  params: {
    readonly bob?: number;
    readonly leanPx?: number;
    readonly hipShiftX?: number;
    readonly backKneeDx: number;
    readonly backKneeDy?: number;
    readonly backFootDx: number;
    readonly backFootY?: number;
    readonly frontKneeDx: number;
    readonly frontKneeDy?: number;
    readonly frontFootDx: number;
    readonly frontFootY?: number;
    readonly bElDx: number;
    readonly bElDy: number;
    readonly bHandDx: number;
    readonly bHandDy: number;
    readonly fElDx: number;
    readonly fElDy: number;
    readonly fHandDx: number;
    readonly fHandDy: number;
    readonly bootDir?: 1 | -1;
  },
): void {
  const cx = PITCH_SPRITE_CENTER_X + (params.hipShiftX ?? 0);
  const bob = params.bob ?? 0;
  const leanPx = params.leanPx ?? 0;
  const hipY = m.hipY + bob;
  const torsoTopY = hipY - m.torsoH;
  const shY = torsoTopY + 1;
  const headTopY = m.headTopY + frameSpec.headAnchor.dy;
  const headCx = PITCH_SPRITE_CENTER_X + frameSpec.headAnchor.dx;
  const kneeBaseY = Math.min(PITCH_SPRITE_FOOT_Y - 4, Math.round(hipY + m.legLen * 0.48));
  const bootDir = params.bootDir ?? (frameSpec.headView === 'side_left' ? -1 : 1);

  // 1. Far leg
  paintArticulatedLeg(
    g,
    cx - 1,
    hipY,
    cx + params.backKneeDx,
    kneeBaseY + (params.backKneeDy ?? 0),
    cx + params.backFootDx,
    params.backFootY ?? PITCH_SPRITE_FOOT_Y,
    true,
    kit,
    skin,
    bootDir,
  );

  // 2. Near leg
  paintArticulatedLeg(
    g,
    cx + 1,
    hipY,
    cx + params.frontKneeDx,
    kneeBaseY + (params.frontKneeDy ?? 0),
    cx + params.frontFootDx,
    params.frontFootY ?? PITCH_SPRITE_FOOT_Y,
    false,
    kit,
    skin,
    bootDir,
  );

  // 3. Far arm
  paintArticulatedArm(
    g,
    cx + leanPx + 2,
    shY,
    cx + leanPx + params.bElDx,
    shY + params.bElDy,
    cx + leanPx + params.bHandDx,
    shY + params.bHandDy,
    true,
    kit,
    skin,
  );

  // 4. Torso + neck + head
  paintAthleticTorso(
    g,
    cx,
    torsoTopY,
    hipY,
    m,
    kit,
    skin,
    leanPx,
    frameSpec.headView,
    headCx,
    headTopY + m.headH - 1,
  );
  paintAthleticHead(g, headCx, headTopY, m.headH, frameSpec.headView, tokens, trail);

  // 5. Selective internal shoulder seam where near arm meets chest
  g.set(cx + leanPx - 2, shY + 1, kit.topDeep);
  g.set(cx + leanPx - 2, shY + 2, kit.topDeep);

  // 6. Near arm
  paintArticulatedArm(
    g,
    cx + leanPx - 2,
    shY,
    cx + leanPx + params.fElDx,
    shY + params.fElDy,
    cx + leanPx + params.fHandDx,
    shY + params.fHandDy,
    false,
    kit,
    skin,
  );
}

function paintFrontOrBackAthleticPose(
  g: PixelGrid,
  frameSpec: PitchSpriteFrameSpec,
  m: AthleticHeightMetrics,
  kit: PitchKitPalette,
  skin: ShadedToneRamp,
  tokens: PlayerAppearanceVisualTokens,
  opts: {
    readonly bob: number;
    readonly stanceW: number;
    readonly leftLift?: number;
    readonly rightLift?: number;
    readonly armMode: 'celebrate_fist' | 'celebrate_spread' | 'gk_ready' | 'spin_back' | 'spin_front';
  },
): void {
  const cx = PITCH_SPRITE_CENTER_X;
  const hipY = m.hipY + opts.bob;
  const torsoTopY = hipY - m.torsoH;
  const shY = torsoTopY + 1;
  const headTopY = m.headTopY + frameSpec.headAnchor.dy;
  const headCx = cx + frameSpec.headAnchor.dx;
  const kneeY = Math.min(PITCH_SPRITE_FOOT_Y - 4, Math.round(hipY + m.legLen * 0.48));
  const lLift = opts.leftLift ?? 0;
  const rLift = opts.rightLift ?? 0;
  const isBack = frameSpec.headView === 'back';

  // Left & Right Legs
  paintArticulatedLeg(
    g,
    cx - 2,
    hipY,
    cx - opts.stanceW,
    kneeY + lLift,
    cx - opts.stanceW,
    PITCH_SPRITE_FOOT_Y + lLift,
    isBack,
    kit,
    skin,
    -1,
  );
  paintArticulatedLeg(
    g,
    cx + 2,
    hipY,
    cx + opts.stanceW,
    kneeY + rLift,
    cx + opts.stanceW,
    PITCH_SPRITE_FOOT_Y + rLift,
    false,
    kit,
    skin,
    1,
  );

  // Arms by front/back pose mode (keep raised hands strictly >= headTopY + 3 so L<M<S holds!)
  if (opts.armMode === 'celebrate_fist' || opts.armMode === 'celebrate_spread') {
    const handY = Math.max(headTopY + 3, shY - (opts.armMode === 'celebrate_spread' ? 4 : 3));
    const spreadX = opts.armMode === 'celebrate_spread' ? 11 : 8;
    paintArticulatedArm(
      g,
      cx - m.shoulderHalfW,
      shY,
      cx - m.shoulderHalfW - 3,
      Math.max(headTopY + 4, shY - 1),
      cx - spreadX,
      opts.armMode === 'celebrate_fist' ? shY + 2 : handY,
      false,
      kit,
      skin,
    );
    paintArticulatedArm(
      g,
      cx + m.shoulderHalfW,
      shY,
      cx + m.shoulderHalfW + 3,
      Math.max(headTopY + 4, shY - 1),
      cx + spreadX,
      handY,
      false,
      kit,
      skin,
    );
  } else if (opts.armMode === 'gk_ready') {
    const spread = frameSpec.localFrame === 0 ? 7 : 8;
    paintArticulatedArm(
      g,
      cx - m.shoulderHalfW,
      shY,
      cx - spread - 2,
      shY + 4,
      cx - spread,
      shY + 2,
      false,
      kit,
      skin,
    );
    paintArticulatedArm(
      g,
      cx + m.shoulderHalfW,
      shY,
      cx + spread + 2,
      shY + 4,
      cx + spread,
      shY + 2,
      false,
      kit,
      skin,
    );
  } else {
    // spin_back / spin_front dynamic swirling arms
    const dyL = opts.armMode === 'spin_back' ? 3 : -1;
    const dyR = opts.armMode === 'spin_back' ? -1 : 3;
    paintArticulatedArm(
      g,
      cx - m.shoulderHalfW,
      shY,
      cx - m.shoulderHalfW - 3,
      shY + 3,
      cx - m.shoulderHalfW - 5,
      shY + 3 + dyL,
      isBack,
      kit,
      skin,
    );
    paintArticulatedArm(
      g,
      cx + m.shoulderHalfW,
      shY,
      cx + m.shoulderHalfW + 3,
      shY + 3,
      cx + m.shoulderHalfW + 5,
      shY + 3 + dyR,
      false,
      kit,
      skin,
    );
  }

  paintAthleticTorso(
    g,
    cx,
    torsoTopY,
    hipY,
    m,
    kit,
    skin,
    0,
    frameSpec.headView,
    headCx,
    headTopY + m.headH - 1,
  );
  paintAthleticHead(g, headCx, headTopY, m.headH, frameSpec.headView, tokens, 0);
}

function paintSlideTackleAthleticPose(
  g: PixelGrid,
  frameSpec: PitchSpriteFrameSpec,
  m: AthleticHeightMetrics,
  kit: PitchKitPalette,
  skin: ShadedToneRamp,
  tokens: PlayerAppearanceVisualTokens,
): void {
  const tierOff = m.horizontalTierShiftY; // L=-2, M=0, S=+2
  if (frameSpec.localFrame === 0) {
    // Frame 0: low diving crouch lunge entry (grounded at footY = 51)
    paintSideAthleticFrame(g, frameSpec, m, kit, skin, tokens, 1, {
      bob: 4,
      leanPx: 3,
      hipShiftX: -2,
      backKneeDx: -4,
      backKneeDy: 2,
      backFootDx: -9,
      backFootY: PITCH_SPRITE_FOOT_Y,
      frontKneeDx: 5,
      frontKneeDy: 2,
      frontFootDx: 8,
      frontFootY: PITCH_SPRITE_FOOT_Y - 1,
      bElDx: -4,
      bElDy: 2,
      bHandDx: -8,
      bHandDy: 3,
      fElDx: 3,
      fElDy: 4,
      fHandDx: 7,
      fHandDy: 5,
    });
    return;
  }

  // Frame 1: full horizontal turf slide (L<M<S preserved via tierOff, cleat grounded at footY = 51)
  const hipY = 46;
  const chestY = Math.min(hipY - 5, 37 + tierOff);
  const headTopY = Math.min(chestY - 6, 25 + tierOff);
  const headCx = 14;

  // Rear supporting arm bracing on grass
  paintArticulatedArm(g, 16, chestY + 2, 11, chestY + 5, 9, PITCH_SPRITE_FOOT_Y - 1, true, kit, skin);

  // Reclined athletic torso sloping down toward hips
  for (let row = chestY; row <= hipY; row += 1) {
    const t = (row - chestY) / Math.max(1, hipY - chestY);
    const x0 = Math.round(14 + t * 5);
    const x1 = Math.round(21 + t * 6);
    g.span(row, x0, x1, row >= hipY - 1 ? kit.topShade : kit.topMain);
    g.set(x0, row, kit.topRim);
  }
  g.span(chestY + 1, 16, 20, kit.topAccent);

  // Neck bridge
  for (let ny = headTopY + m.headH - 2; ny <= chestY + 1; ny += 1) {
    g.span(ny, 14, 17, skin.base);
  }

  // Trailing tucked leg grounded at y = 51
  paintArticulatedLeg(g, 20, hipY, 18, 49, 15, PITCH_SPRITE_FOOT_Y, true, kit, skin, 1);

  // Extended tackling leg lunging along turf (x = 23..42, grounded at y = 51)
  g.fillRect(23, hipY, 6, 3, kit.bottomMain);
  g.span(hipY, 23, 28, kit.bottomRim);
  g.fillRect(29, hipY + 1, 4, 3, skin.base);
  g.fillRect(33, hipY + 1, 5, 3, kit.sockMain);
  g.set(33, hipY + 1, kit.sockBand);
  g.span(PITCH_SPRITE_FOOT_Y - 2, 37, 41, kit.shoeMain);
  g.span(PITCH_SPRITE_FOOT_Y - 1, 37, 42, kit.shoeMain);
  g.span(PITCH_SPRITE_FOOT_Y, 37, 42, hueShiftDeepShade(kit.shoeMain, 0.42));
  g.set(39, PITCH_SPRITE_FOOT_Y - 1, kit.shoeRim);

  paintAthleticHead(g, headCx, headTopY, m.headH, 'side', tokens, 1);
  paintArticulatedArm(g, 19, chestY + 1, 24, chestY + 1, 28, chestY + 2, false, kit, skin);
}

function paintGkDiveAthleticPose(
  g: PixelGrid,
  frameSpec: PitchSpriteFrameSpec,
  m: AthleticHeightMetrics,
  kit: PitchKitPalette,
  skin: ShadedToneRamp,
  tokens: PlayerAppearanceVisualTokens,
): void {
  if (frameSpec.localFrame === 0) {
    // Frame 0: explosive diagonal push-off launch (rear foot grounded on turf at y = 51)
    paintSideAthleticFrame(g, frameSpec, m, kit, skin, tokens, 1, {
      bob: 2,
      leanPx: 4,
      hipShiftX: 0,
      backKneeDx: -5,
      backKneeDy: 2,
      backFootDx: -8,
      backFootY: PITCH_SPRITE_FOOT_Y,
      frontKneeDx: 5,
      frontKneeDy: -1,
      frontFootDx: 3,
      frontFootY: PITCH_SPRITE_FOOT_Y - 4,
      bElDx: 6,
      bElDy: -2,
      bHandDx: 11,
      bHandDy: -3,
      fElDx: 6,
      fElDy: 1,
      fHandDx: 12,
      fHandDy: 0,
    });
    return;
  }

  // Frame 1: full horizontal airborne dive (maxY < 52, L<M<S preserved via tierOff)
  const tierOff = m.horizontalTierShiftY;
  const bodyY = 36 + tierOff;
  const headTopY = Math.min(bodyY - 5, 26 + tierOff);
  const headCx = 29;

  // Outstretched trailing legs to the left (strictly airborne above y = 46)
  g.fillRect(5, bodyY + 1, 5, 3, kit.shoeMain);
  g.set(6, bodyY + 1, kit.shoeRim);
  g.fillRect(10, bodyY + 1, 4, 3, kit.sockMain);
  g.set(13, bodyY + 1, kit.sockBand);
  g.fillRect(14, bodyY, 4, 3, skin.base);
  g.fillRect(17, bodyY - 1, 5, 4, kit.bottomMain);
  g.span(bodyY + 2, 17, 21, kit.bottomShade);

  // Horizontal torso
  g.fillRect(21, bodyY - 2, 8, 6, kit.topMain);
  g.span(bodyY - 2, 21, 28, kit.topRim);
  g.span(bodyY + 3, 21, 28, kit.topShade);
  g.span(bodyY, 23, 27, kit.topAccent);

  // Neck bridge
  g.fillRect(27, bodyY - 1, 3, 4, skin.base);

  // Far outstretched arm + glove
  paintArticulatedArm(g, 28, bodyY - 2, 34, bodyY - 4, 39, bodyY - 5, true, kit, skin);

  paintAthleticHead(g, headCx, headTopY, m.headH, 'side', tokens, 1);

  // Near outstretched arm + padded glove reaching fully forward
  paintArticulatedArm(g, 28, bodyY + 1, 35, bodyY, 41, bodyY - 1, false, kit, skin);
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
  const m = ATHLETIC_HEIGHT_METRICS[input.appearance.height];
  const skin = buildSkinRamp(tokens);
  const kit = resolvePitchKitPalette(
    input.kitPrimary,
    input.kitSecondary,
    input.isGk,
    input.playerId ?? `${input.appearance.height}:${input.appearance.hairStyle}`,
  );

  const g = new PixelGrid(PITCH_SPRITE_CELL_W, PITCH_SPRITE_CELL_H);
  const f = frameSpec.localFrame;

  switch (frameSpec.action) {
    case 'idle': {
      paintSideAthleticFrame(g, frameSpec, m, kit, skin, tokens, 0, {
        bob: f === 1 ? 1 : 0,
        leanPx: 0,
        backKneeDx: -2,
        backFootDx: -3,
        frontKneeDx: 2,
        frontFootDx: 3,
        bElDx: 1,
        bElDy: 4,
        bHandDx: 3,
        bHandDy: 7,
        fElDx: -2,
        fElDy: 4,
        fHandDx: 0,
        fHandDy: 7,
      });
      break;
    }
    case 'jog': {
      // 6-frame smooth off-ball jog cycle (Contact -> Down -> Mid-Pass -> Push-off -> Float -> Recovery)
      const stride =
        f === 0
          ? { bob: 0, bk: -4, bf: -6, bfy: PITCH_SPRITE_FOOT_Y - 2, fk: 3, ff: 5, ffy: PITCH_SPRITE_FOOT_Y, bex: 2, bey: 3, bhx: 5, bhy: 5, fex: -3, fey: 3, fhx: -1, fhy: 6 }
          : f === 1
            ? { bob: 1, bk: -1, bf: -3, bfy: PITCH_SPRITE_FOOT_Y - 1, fk: 2, ff: 2, ffy: PITCH_SPRITE_FOOT_Y, bex: 0, bey: 4, bhx: 2, bhy: 6, fex: -1, fey: 3, fhx: 2, fhy: 5 }
            : f === 2
              ? { bob: 0, bk: 2, bf: 0, bfy: PITCH_SPRITE_FOOT_Y - 2, fk: 0, ff: -2, ffy: PITCH_SPRITE_FOOT_Y, bex: -2, bey: 4, bhx: 0, bhy: 6, fex: 2, fey: 3, fhx: 5, fhy: 5 }
              : f === 3
                ? { bob: -1, bk: 4, bf: 3, bfy: PITCH_SPRITE_FOOT_Y - 2, fk: -3, ff: -5, ffy: PITCH_SPRITE_FOOT_Y, bex: -3, bey: 3, bhx: -5, bhy: 5, fex: 3, fey: 3, fhx: 6, fhy: 4 }
                : f === 4
                  ? { bob: -1, bk: 5, bf: 4, bfy: PITCH_SPRITE_FOOT_Y, fk: -4, ff: -6, ffy: PITCH_SPRITE_FOOT_Y - 3, bex: -2, bey: 3, bhx: -4, bhy: 6, fex: 2, fey: 3, fhx: 5, fhy: 4 }
                  : { bob: 1, bk: 2, bf: 1, bfy: PITCH_SPRITE_FOOT_Y, fk: -1, ff: -3, ffy: PITCH_SPRITE_FOOT_Y - 2, bex: 1, bey: 4, bhx: 3, bhy: 6, fex: -1, fey: 3, fhx: 2, fhy: 5 };
      paintSideAthleticFrame(g, frameSpec, m, kit, skin, tokens, 0, {
        bob: stride.bob,
        leanPx: 1,
        backKneeDx: stride.bk,
        backFootDx: stride.bf,
        backFootY: stride.bfy,
        frontKneeDx: stride.fk,
        frontFootDx: stride.ff,
        frontFootY: stride.ffy,
        bElDx: stride.bex,
        bElDy: stride.bey,
        bHandDx: stride.bhx,
        bHandDy: stride.bhy,
        fElDx: stride.fex,
        fElDy: stride.fey,
        fHandDx: stride.fhx,
        fHandDy: stride.fhy,
      });
      break;
    }
    case 'sprint': {
      // 6-frame explosive sprint (Drive -> Plant -> Mid-Stride -> Push-off -> Flight -> Recovery)
      const stride =
        f === 0
          ? { bob: 0, bk: -5, bkd: 0, bf: -11, bfy: PITCH_SPRITE_FOOT_Y - 5, fk: 5, fkd: -1, ff: 8, ffy: PITCH_SPRITE_FOOT_Y, bex: 5, bey: 3, bhx: 8, bhy: 0, fex: -6, fey: 3, fhx: -3, fhy: 6 }
          : f === 1
            ? { bob: 1, bk: -1, bkd: -2, bf: -6, bfy: PITCH_SPRITE_FOOT_Y - 4, fk: 3, fkd: 0, ff: 3, ffy: PITCH_SPRITE_FOOT_Y, bex: 2, bey: 3, bhx: 4, bhy: 2, fex: -3, fey: 3, fhx: 2, fhy: 5 }
            : f === 2
              ? { bob: 0, bk: 3, bkd: -2, bf: -1, bfy: PITCH_SPRITE_FOOT_Y - 3, fk: 0, fkd: 0, ff: -3, ffy: PITCH_SPRITE_FOOT_Y, bex: -3, bey: 3, bhx: -6, bhy: 2, fex: 4, fey: 3, fhx: 7, fhy: 0 }
              : f === 3
                ? { bob: -1, bk: 7, bkd: -2, bf: 5, bfy: PITCH_SPRITE_FOOT_Y - 5, fk: -5, fkd: 1, ff: -9, ffy: PITCH_SPRITE_FOOT_Y, bex: -6, bey: 2, bhx: -9, bhy: 3, fex: 5, fey: 2, fhx: 9, fhy: -1 }
                : f === 4
                  ? { bob: -1, bk: 6, bkd: -1, bf: 7, bfy: PITCH_SPRITE_FOOT_Y, fk: -6, fkd: -1, ff: -11, ffy: PITCH_SPRITE_FOOT_Y - 6, bex: -4, bey: 3, bhx: -7, bhy: 4, fex: 5, fey: 3, fhx: 8, fhy: 0 }
                  : { bob: 1, bk: 2, bkd: 0, bf: 1, bfy: PITCH_SPRITE_FOOT_Y, fk: -2, fkd: -2, ff: -7, ffy: PITCH_SPRITE_FOOT_Y - 4, bex: 1, bey: 3, bhx: 4, bhy: 3, fex: -2, fey: 3, fhx: -5, fhy: 4 };
      paintSideAthleticFrame(g, frameSpec, m, kit, skin, tokens, 1, {
        bob: stride.bob,
        leanPx: 4,
        backKneeDx: stride.bk,
        backKneeDy: stride.bkd,
        backFootDx: stride.bf,
        backFootY: stride.bfy,
        frontKneeDx: stride.fk,
        frontKneeDy: stride.fkd,
        frontFootDx: stride.ff,
        frontFootY: stride.ffy,
        bElDx: stride.bex,
        bElDy: stride.bey,
        bHandDx: stride.bhx,
        bHandDy: stride.bhy,
        fElDx: stride.fex,
        fElDy: stride.fey,
        fHandDx: stride.fhx,
        fHandDy: stride.fhy,
      });
      break;
    }
    case 'dribble_run': {
      // 6-frame rhythmic dribble cadence (inside tap / push / gather / outside nudge)
      const step =
        f === 0
          ? { bob: 1, bk: -4, bf: -6, bfy: PITCH_SPRITE_FOOT_Y, fk: 3, ff: 5, ffy: PITCH_SPRITE_FOOT_Y - 2, bex: 5, bey: 2, bhx: 8, bhy: 3, fex: -5, fey: 2, fhx: -8, fhy: 3 }
          : f === 1
            ? { bob: 2, bk: -1, bf: -2, bfy: PITCH_SPRITE_FOOT_Y - 1, fk: 2, ff: 3, ffy: PITCH_SPRITE_FOOT_Y, bex: 4, bey: 3, bhx: 7, bhy: 4, fex: -5, fey: 3, fhx: -7, fhy: 4 }
            : f === 2
              ? { bob: 1, bk: 2, bf: 1, bfy: PITCH_SPRITE_FOOT_Y - 2, fk: 1, ff: 1, ffy: PITCH_SPRITE_FOOT_Y, bex: 6, bey: 2, bhx: 9, bhy: 2, fex: -4, fey: 3, fhx: -7, fhy: 4 }
              : f === 3
                ? { bob: 1, bk: -2, bf: -4, bfy: PITCH_SPRITE_FOOT_Y - 2, fk: 4, ff: 7, ffy: PITCH_SPRITE_FOOT_Y, bex: 5, bey: 2, bhx: 9, bhy: 3, fex: -6, fey: 2, fhx: -8, fhy: 3 }
                : f === 4
                  ? { bob: 2, bk: -4, bf: -5, bfy: PITCH_SPRITE_FOOT_Y, fk: 2, ff: 2, ffy: PITCH_SPRITE_FOOT_Y - 2, bex: 4, bey: 2, bhx: 7, bhy: 3, fex: -6, fey: 2, fhx: -8, fhy: 2 }
                  : { bob: 0, bk: -1, bf: -2, bfy: PITCH_SPRITE_FOOT_Y, fk: 1, ff: -1, ffy: PITCH_SPRITE_FOOT_Y - 1, bex: 3, bey: 3, bhx: 6, bhy: 4, fex: -4, fey: 3, fhx: -7, fhy: 3 };
      paintSideAthleticFrame(g, frameSpec, m, kit, skin, tokens, 1, {
        bob: step.bob,
        leanPx: 2,
        backKneeDx: step.bk,
        backKneeDy: 1,
        backFootDx: step.bf,
        backFootY: step.bfy,
        frontKneeDx: step.fk,
        frontKneeDy: 1,
        frontFootDx: step.ff,
        frontFootY: step.ffy,
        bElDx: step.bex,
        bElDy: step.bey,
        bHandDx: step.bhx,
        bHandDy: step.bhy,
        fElDx: step.fex,
        fElDy: step.fey,
        fHandDx: step.fhx,
        fHandDy: step.fhy,
      });
      break;
    }
    case 'shield_scan': {
      // Smooth 4-frame 3/4 side shield-and-scan (NO 90-deg back-snap!)
      const sc =
        f === 0
          ? { bob: 1, lean: -1, fhdX: 5, fhdY: 4, bhdY: 2 }
          : f === 1
            ? { bob: 2, lean: -1, fhdX: 7, fhdY: 3, bhdY: 1 }
            : f === 2
              ? { bob: 1, lean: 0, fhdX: 6, fhdY: 4, bhdY: 2 }
              : { bob: 1, lean: -2, fhdX: 4, fhdY: 5, bhdY: 2 };
      paintSideAthleticFrame(g, frameSpec, m, kit, skin, tokens, 0, {
        bob: sc.bob,
        leanPx: sc.lean,
        backKneeDx: -5,
        backKneeDy: 1,
        backFootDx: -7,
        frontKneeDx: 5,
        frontKneeDy: 1,
        frontFootDx: 7,
        bElDx: -6,
        bElDy: 2,
        bHandDx: -10,
        bHandDy: sc.bhdY,
        fElDx: 3,
        fElDy: 3,
        fHandDx: sc.fhdX,
        fHandDy: sc.fhdY,
      });
      break;
    }
    case 'jockey_defend': {
      // Smooth 4-frame low crab jockey defensive sidestep
      const jk =
        f === 0
          ? { bob: 3, shift: -2, bk: -7, fk: 5 }
          : f === 1
            ? { bob: 4, shift: -1, bk: -5, fk: 7 }
            : f === 2
              ? { bob: 3, shift: 1, bk: -6, fk: 6 }
              : { bob: 4, shift: 2, bk: -7, fk: 5 };
      paintSideAthleticFrame(g, frameSpec, m, kit, skin, tokens, 0, {
        bob: jk.bob,
        leanPx: 1,
        hipShiftX: jk.shift,
        backKneeDx: jk.bk,
        backKneeDy: 2,
        backFootDx: jk.bk - 2,
        frontKneeDx: jk.fk,
        frontKneeDy: 2,
        frontFootDx: jk.fk + 2,
        bElDx: 5,
        bElDy: 3,
        bHandDx: 9,
        bHandDy: f % 2 === 0 ? 4 : 3,
        fElDx: -5,
        fElDy: 3,
        fHandDx: -9,
        fHandDy: f % 2 === 0 ? 3 : 4,
      });
      break;
    }
    case 'call_for_ball': {
      // Off-ball run with front arm raised pointing forward (hand stays >= headTopY + 3 so L<M<S holds)
      const shBaseY = m.hipY - m.torsoH + 1;
      const raisedHandY = Math.max(m.headTopY + 3 - shBaseY, -4);
      paintSideAthleticFrame(g, frameSpec, m, kit, skin, tokens, 0, {
        bob: f === 0 ? 0 : -1,
        leanPx: 2,
        backKneeDx: -3,
        backFootDx: -5,
        backFootY: f === 0 ? PITCH_SPRITE_FOOT_Y : PITCH_SPRITE_FOOT_Y - 2,
        frontKneeDx: 4,
        frontFootDx: 5,
        frontFootY: f === 0 ? PITCH_SPRITE_FOOT_Y - 2 : PITCH_SPRITE_FOOT_Y,
        bElDx: -4,
        bElDy: 3,
        bHandDx: -6,
        bHandDy: 5,
        fElDx: 4,
        fElDy: -1,
        fHandDx: f === 0 ? 8 : 9,
        fHandDy: raisedHandY,
      });
      break;
    }
    case 'pass_kick': {
      // Controlled compact side-foot inside pass (2f)
      paintSideAthleticFrame(g, frameSpec, m, kit, skin, tokens, 0, {
        bob: f === 0 ? 0 : 1,
        leanPx: f === 0 ? 0 : 1,
        backKneeDx: -1,
        backFootDx: -2,
        frontKneeDx: f === 0 ? -4 : 6,
        frontFootDx: f === 0 ? -7 : 8,
        frontFootY: PITCH_SPRITE_FOOT_Y - 2,
        bElDx: f === 0 ? 4 : -4,
        bElDy: 3,
        bHandDx: f === 0 ? 7 : -7,
        bHandDy: 4,
        fElDx: f === 0 ? -4 : 4,
        fElDy: 3,
        fHandDx: f === 0 ? -7 : 7,
        fHandDy: 4,
      });
      break;
    }
    case 'power_kick': {
      // 3-frame power drive: f0 deep wind-up -> f1 twisted instep impact -> f2 high follow-through
      if (f === 0) {
        paintSideAthleticFrame(g, frameSpec, m, kit, skin, tokens, 1, {
          bob: 1,
          leanPx: 0,
          backKneeDx: 1,
          backFootDx: 2,
          frontKneeDx: -6,
          frontKneeDy: -1,
          frontFootDx: -11,
          frontFootY: PITCH_SPRITE_FOOT_Y - 7,
          bElDx: 5,
          bElDy: 1,
          bHandDx: 9,
          bHandDy: -1,
          fElDx: -4,
          fElDy: 3,
          fHandDx: -8,
          fHandDy: 4,
        });
      } else if (f === 1) {
        paintSideAthleticFrame(g, frameSpec, m, kit, skin, tokens, 1, {
          bob: 2,
          leanPx: 2,
          backKneeDx: -2,
          backFootDx: -3,
          frontKneeDx: 5,
          frontKneeDy: 0,
          frontFootDx: 7,
          frontFootY: PITCH_SPRITE_FOOT_Y - 2,
          bElDx: -5,
          bElDy: 2,
          bHandDx: -8,
          bHandDy: 1,
          fElDx: 4,
          fElDy: 3,
          fHandDx: 8,
          fHandDy: 2,
        });
      } else {
        paintSideAthleticFrame(g, frameSpec, m, kit, skin, tokens, 1, {
          bob: 0,
          leanPx: -1,
          backKneeDx: -2,
          backFootDx: -3,
          frontKneeDx: 6,
          frontKneeDy: -3,
          frontFootDx: 11,
          frontFootY: PITCH_SPRITE_FOOT_Y - 9,
          bElDx: -6,
          bElDy: 1,
          bHandDx: -9,
          bHandDy: 0,
          fElDx: 4,
          fElDy: 3,
          fHandDx: 8,
          fHandDy: 1,
        });
      }
      break;
    }
    case 'skill_spin': {
      // True 4-angle 360-deg turn: side -> back -> side_left -> front
      if (f === 0) {
        paintSideAthleticFrame(g, frameSpec, m, kit, skin, tokens, 1, {
          bob: 1,
          leanPx: 2,
          backKneeDx: -4,
          backFootDx: -6,
          frontKneeDx: 4,
          frontFootDx: 6,
          frontFootY: PITCH_SPRITE_FOOT_Y - 2,
          bElDx: 4,
          bElDy: 2,
          bHandDx: 8,
          bHandDy: 3,
          fElDx: -4,
          fElDy: 2,
          fHandDx: -8,
          fHandDy: 3,
        });
      } else if (f === 1) {
        paintFrontOrBackAthleticPose(g, frameSpec, m, kit, skin, tokens, {
          bob: 0,
          stanceW: 4,
          leftLift: -1,
          armMode: 'spin_back',
        });
      } else if (f === 2) {
        paintSideAthleticFrame(g, frameSpec, m, kit, skin, tokens, 1, {
          bob: 1,
          leanPx: -2,
          backKneeDx: 4,
          backFootDx: 6,
          frontKneeDx: -4,
          frontFootDx: -6,
          frontFootY: PITCH_SPRITE_FOOT_Y - 2,
          bElDx: -4,
          bElDy: 2,
          bHandDx: -8,
          bHandDy: 3,
          fElDx: 4,
          fElDy: 2,
          fHandDx: 8,
          fHandDy: 3,
          bootDir: -1,
        });
      } else {
        paintFrontOrBackAthleticPose(g, frameSpec, m, kit, skin, tokens, {
          bob: 0,
          stanceW: 4,
          rightLift: -1,
          armMode: 'spin_front',
        });
      }
      break;
    }
    case 'skill_feint': {
      // 3-frame feint: f0 deep fake drop -> f1 coiled plant-shift -> f2 explosive counter-cut burst
      if (f === 0) {
        paintSideAthleticFrame(g, frameSpec, m, kit, skin, tokens, 1, {
          bob: 3,
          leanPx: -2,
          hipShiftX: -2,
          backKneeDx: -5,
          backKneeDy: 2,
          backFootDx: -8,
          frontKneeDx: 4,
          frontKneeDy: 2,
          frontFootDx: 6,
          bElDx: -4,
          bElDy: 3,
          bHandDx: -8,
          bHandDy: 4,
          fElDx: 3,
          fElDy: 4,
          fHandDx: 6,
          fHandDy: 5,
        });
      } else if (f === 1) {
        paintSideAthleticFrame(g, frameSpec, m, kit, skin, tokens, 1, {
          bob: 3,
          leanPx: 1,
          hipShiftX: 0,
          backKneeDx: -3,
          backKneeDy: 2,
          backFootDx: -5,
          frontKneeDx: 5,
          frontKneeDy: 2,
          frontFootDx: 7,
          bElDx: 2,
          bElDy: 3,
          bHandDx: 5,
          bHandDy: 4,
          fElDx: -3,
          fElDy: 3,
          fHandDx: -6,
          fHandDy: 4,
        });
      } else {
        paintSideAthleticFrame(g, frameSpec, m, kit, skin, tokens, 1, {
          bob: 2,
          leanPx: 4,
          hipShiftX: 2,
          backKneeDx: -5,
          backFootDx: -10,
          backFootY: PITCH_SPRITE_FOOT_Y - 3,
          frontKneeDx: 6,
          frontFootDx: 9,
          bElDx: -5,
          bElDy: 2,
          bHandDx: -9,
          bHandDy: 1,
          fElDx: 5,
          fElDy: 2,
          fHandDx: 9,
          fHandDy: 0,
        });
      }
      break;
    }
    case 'skill_stepover': {
      // 4-frame scissor sweep cadence over the ball
      const sw =
        f === 0
          ? { bob: 2, bk: -3, bkd: 0, bf: -5, bfy: PITCH_SPRITE_FOOT_Y, fk: 7, fkd: -2, ff: 5, ffy: PITCH_SPRITE_FOOT_Y - 5, dir: 1 }
          : f === 1
            ? { bob: 3, bk: 1, bkd: 1, bf: 0, bfy: PITCH_SPRITE_FOOT_Y, fk: 3, fkd: 0, ff: 4, ffy: PITCH_SPRITE_FOOT_Y - 2, dir: -1 }
            : f === 2
              ? { bob: 2, bk: 6, bkd: -2, bf: 4, bfy: PITCH_SPRITE_FOOT_Y - 5, fk: -2, fkd: 0, ff: -4, ffy: PITCH_SPRITE_FOOT_Y, dir: -1 }
              : { bob: 3, bk: -4, bkd: 1, bf: -6, bfy: PITCH_SPRITE_FOOT_Y - 1, fk: 5, fkd: 0, ff: 7, ffy: PITCH_SPRITE_FOOT_Y, dir: 1 };
      paintSideAthleticFrame(g, frameSpec, m, kit, skin, tokens, 1, {
        bob: sw.bob,
        leanPx: 2,
        backKneeDx: sw.bk,
        backKneeDy: sw.bkd,
        backFootDx: sw.bf,
        backFootY: sw.bfy,
        frontKneeDx: sw.fk,
        frontKneeDy: sw.fkd,
        frontFootDx: sw.ff,
        frontFootY: sw.ffy,
        bElDx: 5 * sw.dir,
        bElDy: 2,
        bHandDx: 8 * sw.dir,
        bHandDy: 3,
        fElDx: -5 * sw.dir,
        fElDy: 2,
        fHandDx: -8 * sw.dir,
        fHandDy: 3,
      });
      break;
    }
    case 'duel_clash': {
      // 3-frame physical duel: f0 collide -> f1 low brace -> f2 explosive push-off
      const dl =
        f === 0
          ? { bob: 2, bk: -5, bf: -7, fk: 4, ff: 6, fh: 7 }
          : f === 1
            ? { bob: 3, bk: -6, bf: -9, fk: 5, ff: 7, fh: 6 }
            : { bob: 1, bk: -4, bf: -8, fk: 6, ff: 8, fh: 9 };
      paintSideAthleticFrame(g, frameSpec, m, kit, skin, tokens, 1, {
        bob: dl.bob,
        leanPx: 3,
        backKneeDx: dl.bk,
        backFootDx: dl.bf,
        frontKneeDx: dl.fk,
        frontFootDx: dl.ff,
        bElDx: -4,
        bElDy: 3,
        bHandDx: -8,
        bHandDy: 2,
        fElDx: 5,
        fElDy: 2,
        fHandDx: dl.fh,
        fHandDy: 1,
      });
      break;
    }
    case 'slide_tackle': {
      paintSlideTackleAthleticPose(g, frameSpec, m, kit, skin, tokens);
      break;
    }
    case 'header_jump': {
      // Airborne (both feet lifted strictly above y = 51)
      const airLift = -4;
      paintSideAthleticFrame(g, frameSpec, m, kit, skin, tokens, 1, {
        bob: airLift,
        leanPx: f === 0 ? -1 : 3,
        backKneeDx: f === 0 ? -3 : -5,
        backFootDx: f === 0 ? -5 : -9,
        backFootY: PITCH_SPRITE_FOOT_Y - 5,
        frontKneeDx: f === 0 ? 4 : 2,
        frontFootDx: f === 0 ? 2 : -1,
        frontFootY: PITCH_SPRITE_FOOT_Y - 4,
        bElDx: f === 0 ? -5 : -6,
        bElDy: 1,
        bHandDx: f === 0 ? -8 : -9,
        bHandDy: 2,
        fElDx: f === 0 ? 4 : -4,
        fElDy: f === 0 ? -1 : 2,
        fHandDx: f === 0 ? 7 : -7,
        fHandDy: f === 0 ? -2 : 4,
      });
      break;
    }
    case 'gk_ready': {
      paintFrontOrBackAthleticPose(g, frameSpec, m, kit, skin, tokens, {
        bob: f === 0 ? 2 : 3,
        stanceW: f === 0 ? 4 : 5,
        armMode: 'gk_ready',
      });
      break;
    }
    case 'gk_dive': {
      paintGkDiveAthleticPose(g, frameSpec, m, kit, skin, tokens);
      break;
    }
    case 'celebrate':
    default: {
      paintFrontOrBackAthleticPose(g, frameSpec, m, kit, skin, tokens, {
        bob: f === 0 ? 0 : -1,
        stanceW: f === 0 ? 3 : 5,
        leftLift: f === 1 ? -1 : 0,
        armMode: f === 0 ? 'celebrate_fist' : 'celebrate_spread',
      });
      break;
    }
  }

  // Single 4-connected #141016 outer outline AFTER painting full body + head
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
// 6. 2832x112 Offscreen Strip Prebaking & Live-Sub-Safe playerId Cache Manager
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
): void {
  // Zero baked flat foot shadows inside sprite strip (unified 42° world shadow pass handles shadows)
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
          const destX = f * PITCH_SPRITE_CELL_W;
          // Row 0: facing right; Row 1: pre-mirrored facing left
          flushGridCellToStrip(ctx, frameGrids[f], destX, 0, false);
          flushGridCellToStrip(
            ctx,
            frameGrids[f],
            destX,
            PITCH_SPRITE_CELL_H,
            true,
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
// 7. Speed-Aware Sprite Frame Resolver (spinPhase / dribbleTouchPhase Sync)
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
    readonly dribbleTouchPhase?: number;
  },
  speedMult: 1 | 2 | 4 = 1,
  activeSkillMove?: Pick<ActiveSkillMoveState, 'spinPhase' | 'stage' | 'progress'> | null,
): ResolvedAgentSpriteFrame {
  const action: PitchSpriteAction = Object.prototype.hasOwnProperty.call(
    PITCH_SPRITE_ACTION_SPECS,
    agent.spriteAction,
  )
    ? agent.spriteAction
    : 'idle';
  const spec = PITCH_SPRITE_ACTION_SPECS[action];
  const row: 0 | 1 = agent.facingRight ? 0 : 1;
  const maxVisualHz = speedMult === 4 ? 10 : 15;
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

  // Skill spin synced 1:1 to activeSkillMove.spinPhase (0..3) when active
  if (action === 'skill_spin' && activeSkillMove) {
    const localFrame = Math.max(
      0,
      Math.min(spec.frameCount - 1, Math.floor(activeSkillMove.spinPhase)),
    );
    const f = spec.frames[localFrame];
    return {
      action,
      frameIndex: f.frameIndex,
      localFrame,
      row,
      headAnchor: f.headAnchor,
      headView: f.headView,
      effectiveHz: Math.min(spec.baseHz * speedMult, maxVisualHz),
    };
  }

  // Skill feint synced to 3-beat stage (0: plant & shoulder drop -> 1: hip lean -> 2: explosive counter burst)
  if (action === 'skill_feint') {
    const localFrame = activeSkillMove
      ? activeSkillMove.stage === 'setup' || activeSkillMove.progress < 0.34
        ? 0
        : activeSkillMove.progress < 0.66
          ? 1
          : 2
      : timer < 0.18
        ? 0
        : timer < 0.36
          ? 1
          : 2;
    const f = spec.frames[localFrame];
    return {
      action,
      frameIndex: f.frameIndex,
      localFrame,
      row,
      headAnchor: f.headAnchor,
      headView: f.headView,
      effectiveHz: Math.min(spec.baseHz * speedMult, maxVisualHz),
    };
  }

  // 3-frame power kick vs 2-frame pass/tackle/header/dive
  if (action === 'power_kick') {
    const effectiveHz = Math.min(spec.baseHz * speedMult, maxVisualHz);
    const localFrame = timer < 0.09 ? 0 : timer < 0.19 ? 1 : 2;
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

  if (
    action === 'pass_kick' ||
    action === 'slide_tackle' ||
    action === 'header_jump' ||
    action === 'gk_dive'
  ) {
    const effectiveHz = Math.min(spec.baseHz * speedMult, maxVisualHz);
    const split =
      action === 'pass_kick'
        ? 0.11
        : action === 'slide_tackle'
          ? 0.09
          : action === 'gk_dive'
            ? 0.11
            : 0.12;
    const localFrame = timer < split ? 0 : 1;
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
  const simTimerRate = computeAgentAnimTimerRate(action, moveSpeed);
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

  // Sync dribble_run touch rhythm at 1x when dribbleTouchPhase is supplied
  let localFrame: number;
  if (
    action === 'dribble_run' &&
    speedMult === 1 &&
    agent.dribbleTouchPhase !== undefined
  ) {
    const wrapped = ((agent.dribbleTouchPhase % 1) + 1) % 1;
    localFrame = Math.floor(wrapped * spec.frameCount) % spec.frameCount;
  } else {
    const framesPerTimerUnit =
      effectiveHz / Math.max(0.001, simTimerRate * speedMult);
    localFrame = Math.floor(timer * framesPerTimerUnit) % spec.frameCount;
  }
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
// 8. Real-Name Role Pill Styles & Ground Foot Tactical Indicator
// ============================================================================

export const PITCH_ROLE_FX_KINDS = [
  'role_radar_ring',
  'role_shield_pulse',
  'role_speed_chevron',
  'role_star_flare',
] as const;
export type PitchRoleFxKind = (typeof PITCH_ROLE_FX_KINDS)[number];

export type PitchRoleVisualCategory =
  | 'focal'
  | 'playmaker'
  | 'anchor'
  | 'runner'
  | 'finisher'
  | 'default';

export interface PitchRoleBadgeStyle {
  readonly category: PitchRoleVisualCategory;
  readonly accentColor: string;
  readonly borderColor: string;
  readonly dotColor: string;
  readonly fxKind: PitchRoleFxKind;
}

export function resolvePitchRoleBadgeStyle(
  role?: PlayerRoleId | null,
  isFocalPoint = false,
): PitchRoleBadgeStyle {
  if (isFocalPoint) {
    return {
      category: 'focal',
      accentColor: '#fbbf24',
      borderColor: 'rgba(251, 191, 36, 0.76)',
      dotColor: '#fde047',
      fxKind: 'role_star_flare',
    };
  }
  switch (role) {
    case 'regista':
    case 'free_roam_10':
    case 'ball_playing_cb':
      return {
        category: 'playmaker',
        accentColor: '#38bdf8',
        borderColor: 'rgba(56, 189, 248, 0.68)',
        dotColor: '#7dd3fc',
        fxKind: 'role_radar_ring',
      };
    case 'ball_winner_anchor':
    case 'covering_stopper':
    case 'inverted_fb':
      return {
        category: 'anchor',
        accentColor: '#34d399',
        borderColor: 'rgba(52, 211, 153, 0.68)',
        dotColor: '#6ee7b7',
        fxKind: 'role_shield_pulse',
      };
    case 'mezzala':
    case 'overlapping_wb':
    case 'touchline_winger':
    case 'line_breaker_st':
      return {
        category: 'runner',
        accentColor: '#fb923c',
        borderColor: 'rgba(251, 146, 60, 0.68)',
        dotColor: '#fdba74',
        fxKind: 'role_speed_chevron',
      };
    case 'inside_forward':
    case 'target_man':
      return {
        category: 'finisher',
        accentColor: '#f472b6',
        borderColor: 'rgba(244, 114, 182, 0.68)',
        dotColor: '#f9a8d4',
        fxKind: 'role_star_flare',
      };
    default:
      return {
        category: 'default',
        accentColor: '#94a3b8',
        borderColor: 'rgba(148, 163, 184, 0.50)',
        dotColor: '#cbd5e1',
        fxKind: 'role_radar_ring',
      };
  }
}

export function formatPitchPlayerShortName(
  fullName: string,
  maxChars = 8,
): string {
  const safeMax = Math.max(2, Math.floor(maxChars));
  const trimmed = fullName.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  if (trimmed.length <= safeMax) return trimmed;
  const parts = trimmed.split(' ');
  const candidate = parts.length > 1 ? parts[parts.length - 1] : trimmed;
  if (candidate.length <= safeMax) return candidate;
  if (candidate.includes('-')) {
    const segs = candidate.split('-');
    const tail = segs[segs.length - 1];
    if (tail && tail.length >= 2 && tail.length <= safeMax) {
      return tail;
    }
  }
  return candidate.slice(0, safeMax);
}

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
  readonly roleRingColor?: string | null;
  readonly roleActivePulse?: number;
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
    roleRingColor = null,
    roleActivePulse = 0,
  } = params;
  const rx = Math.max(6, radiusPx);
  const ry = Math.max(3, rx * 0.46);
  const cx = Math.round(x);
  const cy = Math.round(y);

  ctx.save();

  ctx.strokeStyle = hexToRgba(
    isGk ? '#facc15' : teamColor,
    isCarrier ? 0.85 : 0.48,
  );
  ctx.lineWidth = isCarrier ? 1.8 : 1.25;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();

  if (!isGk && !isFocalPoint && roleRingColor) {
    const roleAlpha = Math.min(0.88, 0.44 + Math.max(0, Math.min(1, roleActivePulse)) * 0.36);
    ctx.strokeStyle = hexToRgba(roleRingColor, roleAlpha);
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.ellipse(
      cx,
      cy,
      rx * 1.18,
      ry * 1.18,
      0,
      Math.PI * 0.12,
      Math.PI * 0.88,
    );
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(
      cx,
      cy,
      rx * 1.18,
      ry * 1.18,
      0,
      Math.PI * 1.12,
      Math.PI * 1.88,
    );
    ctx.stroke();
  }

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
// 9. Fixed-Size 48-Slot FX Ring Buffer (12 Action Cues + 2 Field + 4 Role FX)
// ============================================================================

export type ActivePitchFxCueId = Exclude<PitchFxCueId, 'none'>;

export const PITCH_FIELD_FX_KINDS = ['skid_mark', 'dust_burst'] as const;
export type PitchFieldFxKind = (typeof PITCH_FIELD_FX_KINDS)[number];
export type PitchFxKind = ActivePitchFxCueId | PitchFieldFxKind | PitchRoleFxKind;

export type PitchFxDrawShape =
  | 'dust'
  | 'arc'
  | 'flash'
  | 'ribbon'
  | 'wake'
  | 'streak'
  | 'spark'
  | 'shock'
  | 'pulse'
  | 'halo'
  | 'skid'
  | 'chevron'
  | 'star';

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
    defaultTtl: 0.42,
    baseSize: 2.6,
    burstCount: 4,
    baseSpeed: 0.058,
    drag: 3.2,
    gravityZ: 0.4,
  },
  feint_ghost: {
    kind: 'feint_ghost',
    shape: 'streak',
    defaultColor: '#7dd3fc',
    defaultTtl: 0.28,
    baseSize: 2.2,
    burstCount: 2,
    baseSpeed: 0.025,
    drag: 2.4,
    gravityZ: 0,
  },
  flick_arc: {
    kind: 'flick_arc',
    shape: 'arc',
    defaultColor: '#fde047',
    defaultTtl: 0.40,
    baseSize: 3.0,
    burstCount: 4,
    baseSpeed: 0.062,
    drag: 1.8,
    gravityZ: 1.2,
  },
  nutmeg_flash: {
    kind: 'nutmeg_flash',
    shape: 'flash',
    defaultColor: '#f472b6',
    defaultTtl: 0.26,
    baseSize: 3.6,
    burstCount: 3,
    baseSpeed: 0.072,
    drag: 2.8,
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
  role_radar_ring: {
    kind: 'role_radar_ring',
    shape: 'pulse',
    defaultColor: '#38bdf8',
    defaultTtl: 0.48,
    baseSize: 6.2,
    burstCount: 1,
    baseSpeed: 0.01,
    drag: 1.2,
    gravityZ: 0,
  },
  role_shield_pulse: {
    kind: 'role_shield_pulse',
    shape: 'halo',
    defaultColor: '#34d399',
    defaultTtl: 0.46,
    baseSize: 6.0,
    burstCount: 1,
    baseSpeed: 0.01,
    drag: 1.2,
    gravityZ: 0,
  },
  role_speed_chevron: {
    kind: 'role_speed_chevron',
    shape: 'chevron',
    defaultColor: '#fb923c',
    defaultTtl: 0.44,
    baseSize: 4.2,
    burstCount: 2,
    baseSpeed: 0.072,
    drag: 2.4,
    gravityZ: 0,
  },
  role_star_flare: {
    kind: 'role_star_flare',
    shape: 'star',
    defaultColor: '#fbbf24',
    defaultTtl: 0.50,
    baseSize: 4.4,
    burstCount: 2,
    baseSpeed: 0.045,
    drag: 2.0,
    gravityZ: 0.25,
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
    const isRoleFx = params.kind.startsWith('role_');

    let spawnCount = requestedCount;
    if (speedMult === 2 && !isRoleFx) {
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
        spec.shape === 'skid' || spec.shape === 'streak' || spec.shape === 'chevron'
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

      ctx.globalAlpha = Math.min(1, life * 0.90);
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
        case 'chevron': {
          const arm = Math.max(2, Math.round(sz * (0.7 + life * 0.45)));
          const cosA = Math.cos(p.angle);
          const sinA = Math.sin(p.angle);
          const tipX = Math.round(px + cosA * arm * 0.7);
          const tipY = Math.round(py + sinA * arm * 0.7);
          const wingAX = Math.round(px - cosA * arm * 0.6 - sinA * arm * 0.65);
          const wingAY = Math.round(py - sinA * arm * 0.6 + cosA * arm * 0.65);
          const wingBX = Math.round(px - cosA * arm * 0.6 + sinA * arm * 0.65);
          const wingBY = Math.round(py - sinA * arm * 0.6 - cosA * arm * 0.65);
          ctx.lineWidth = Math.max(1.2, scale * 1.15);
          ctx.beginPath();
          ctx.moveTo(wingAX, wingAY);
          ctx.lineTo(tipX, tipY);
          ctx.lineTo(wingBX, wingBY);
          ctx.stroke();
          break;
        }
        case 'star': {
          const arm = Math.max(2, Math.round(sz * (0.65 + life * 0.5)));
          const dot = Math.max(1, Math.round(scale * 0.9));
          ctx.fillRect(px - arm, py, arm * 2 + dot, dot);
          ctx.fillRect(px, py - arm, dot, arm * 2 + dot);
          ctx.fillStyle = '#fef9c3';
          ctx.fillRect(px - dot, py - dot, dot * 2, dot * 2);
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
  return [...activeCues, ...PITCH_FIELD_FX_KINDS, ...PITCH_ROLE_FX_KINDS];
}

// ============================================================================
// 10. Prebaked 14x14 Rotating 4-Tone Hue-Shifted Football (56x14 4-Frame Strip)
// ============================================================================

export const PITCH_BALL_CELL_SIZE = 14;
export const PITCH_BALL_FRAME_COUNT = 4;
export const PITCH_BALL_STRIP_W = PITCH_BALL_CELL_SIZE * PITCH_BALL_FRAME_COUNT; // 56
export const PITCH_BALL_STRIP_H = PITCH_BALL_CELL_SIZE; // 14

export interface BakedPixelBallStrip {
  readonly canvas: PitchSpriteStripCanvas | null;
  readonly frameGrids: readonly PixelGrid[];
  readonly dispose: () => void;
}

export function bakePixelBallFrameGrid(frameIndex: number): PixelGrid {
  const f =
    ((Math.floor(frameIndex) % PITCH_BALL_FRAME_COUNT) + PITCH_BALL_FRAME_COUNT) %
    PITCH_BALL_FRAME_COUNT;
  const g = new PixelGrid(PITCH_BALL_CELL_SIZE, PITCH_BALL_CELL_SIZE);

  // 12x12 sphere core on [1..12] leaving 1px #141016 outline on [0..13]
  const rimHighlight = '#fffdf2';
  const base = '#f8fafc';
  const coolMid = '#c7d2e4';
  const coolDeep = '#8b9bb8';
  const panel = '#1c2033';
  const seam = '#4e5d78';

  g.span(1, 5, 8, base);
  g.span(2, 3, 10, base);
  g.span(3, 2, 11, base);
  g.span(4, 2, 11, base);
  for (let y = 5; y <= 8; y += 1) {
    g.span(y, 1, 12, base);
  }
  g.span(9, 2, 11, base);
  g.span(10, 2, 11, coolMid);
  g.span(11, 3, 10, coolMid);
  g.span(12, 5, 8, coolDeep);

  // 42° top-left warm rim highlight & lower-right cool crescent shading
  g.span(2, 4, 6, rimHighlight);
  g.span(3, 3, 5, rimHighlight);
  g.span(8, 10, 12, coolMid);
  g.span(9, 9, 11, coolMid);
  g.span(10, 9, 11, coolDeep);
  g.span(11, 7, 10, coolDeep);

  // Rotating pentagon panels across 4 crisp phases
  if (f === 0) {
    g.fillRect(5, 5, 3, 2, panel);
    g.set(6, 7, panel);
    g.set(4, 6, seam);
    g.set(8, 6, seam);
    g.set(9, 3, panel);
    g.set(10, 4, panel);
    g.set(2, 8, panel);
    g.set(3, 9, seam);
    g.span(10, 6, 8, panel);
  } else if (f === 1) {
    g.fillRect(7, 5, 3, 2, panel);
    g.set(8, 7, panel);
    g.set(6, 6, seam);
    g.set(10, 6, seam);
    g.set(3, 3, panel);
    g.set(2, 4, panel);
    g.set(9, 9, panel);
    g.set(10, 8, seam);
    g.span(10, 4, 6, panel);
  } else if (f === 2) {
    g.span(2, 5, 7, panel);
    g.span(3, 5, 8, panel);
    g.span(4, 6, 7, seam);
    g.fillRect(2, 6, 2, 2, panel);
    g.fillRect(10, 6, 2, 2, panel);
    g.set(9, 7, seam);
    g.span(10, 5, 7, panel);
    g.span(11, 6, 7, panel);
  } else {
    g.fillRect(5, 7, 3, 2, panel);
    g.span(9, 5, 7, panel);
    g.set(4, 8, seam);
    g.set(8, 8, seam);
    g.span(1, 5, 7, panel);
    g.set(6, 2, seam);
    g.fillRect(2, 4, 2, 2, panel);
    g.fillRect(10, 4, 2, 2, panel);
  }

  // Crisp top-left specular highlight preserved cleanly on top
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
  // Scaled for 1280x624 11v11 world pitch while keeping 1:1 isotropic aspect
  const drawSize = Math.max(
    7,
    Math.round(PITCH_BALL_CELL_SIZE * 0.84 * pixelScale * (1 + bz * 0.34)),
  );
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
