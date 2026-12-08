import { guardClubKitContrast } from '../components/common/PixelManagerAvatar';
import type { PlayerAppearance, PlayerHairColorId, PlayerHeightTier } from '../types/appearance';
import type { PlayerRoleId } from '../types/tactics';
import { PixelGrid } from './clubhouseCharacterSprites';
import { hexToRgba, mixHex, shadeHex } from './clubhousePixelAtlas';
import {
  computePoseAnchors,
  renderSdCharacterFrame,
  SD_ACTION_POSES,
  SD_SPRITE_CELL,
  SD_SPRITE_CENTER_X,
  SD_SPRITE_FOOT_Y,
  SD_SPRITE_OUTLINE,
  SD_TIER_METRICS,
  resolveSdPoseLift,
  type SdBeardStyle,
  type SdCharacterSpec,
  type SdFaceShape,
  type SdNumberGlyph,
  type SdPaintPalette,
  type SdPose,
  type SdRamp,
} from './pitchSdSpriteRig';
import {
  computeAgentAnimTimerRate,
  PITCH_STRIDE_MAX_CYCLES_PER_SEC,
  resolveLocomotionStrideLength,
  PITCH_FX_CUE_IDS,
  PITCH_SPRITE_ACTIONS,
  type ActiveSkillMoveState,
  type PitchFxCueId,
  type PitchShotStyleId,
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
// 1. v12.31.0 52x52 Golden-Balance 2.2-Head SD Strip — 18 Actions x 102 Frames
// ============================================================================

export const PITCH_SPRITE_CELL_W = SD_SPRITE_CELL; // 52
export const PITCH_SPRITE_CELL_H = SD_SPRITE_CELL; // 52
export const PITCH_SPRITE_CENTER_X = SD_SPRITE_CENTER_X; // 26
export const PITCH_SPRITE_FOOT_Y = SD_SPRITE_FOOT_Y; // 47
export const PITCH_SPRITE_FRAME_COUNT = PITCH_SPRITE_ACTIONS.reduce(
  (sum, action) => sum + SD_ACTION_POSES[action].length,
  0,
); // 102
export const PITCH_SPRITE_STRIP_W = PITCH_SPRITE_CELL_W * PITCH_SPRITE_FRAME_COUNT; // 5564
export const PITCH_SPRITE_STRIP_H = PITCH_SPRITE_CELL_H * 2; // 104 (Row 0: right, Row 1: left)
export const PITCH_SPRITE_OUTLINE = SD_SPRITE_OUTLINE; // '#1e1a26'
export const MAX_PITCH_FX_SLOTS = 48;
/** Sprite timer units advanced per second for non-locomotion actions (see computeAgentAnimTimerRate). */
const PITCH_DEFAULT_TIMER_RATE = 1.4;

/** 8-direction body view (yaw bins of 45 degrees; 0 = facing right, 90 = facing camera). */
export type PitchHeadView =
  | 'side'
  | 'front_34'
  | 'front'
  | 'front_34_left'
  | 'side_left'
  | 'back_34_left'
  | 'back'
  | 'back_34';

const HEAD_VIEW_BY_YAW_BIN: readonly PitchHeadView[] = [
  'side',
  'front_34',
  'front',
  'front_34_left',
  'side_left',
  'back_34_left',
  'back',
  'back_34',
];

export function resolveHeadViewFromYaw(yawDeg: number): PitchHeadView {
  const bin = ((Math.round(yawDeg / 45) % 8) + 8) % 8;
  return HEAD_VIEW_BY_YAW_BIN[bin];
}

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
  readonly yaw: number;
  readonly airborne: boolean;
  /** v12.33 whole-pixel bob lift of a gait flight frame (0 on contact frames). */
  readonly bobLift: number;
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

const ACTION_TIMING: Readonly<
  Record<PitchSpriteAction, { readonly loop: boolean; readonly baseHz: number; readonly durationSec: number }>
> = {
  idle: { loop: true, baseHz: 3.4, durationSec: 1.18 },
  jog: { loop: true, baseHz: 11.6, durationSec: 0.69 },
  sprint: { loop: true, baseHz: 15.2, durationSec: 0.53 },
  dribble_run: { loop: true, baseHz: 13.6, durationSec: 0.59 },
  shield_scan: { loop: true, baseHz: 4.8, durationSec: 0.83 },
  jockey_defend: { loop: true, baseHz: 9.4, durationSec: 0.64 },
  call_for_ball: { loop: true, baseHz: 6.2, durationSec: 0.65 },
  pass_kick: { loop: false, baseHz: 14.0, durationSec: 0.29 },
  power_kick: { loop: false, baseHz: 15.6, durationSec: 0.38 },
  skill_spin: { loop: true, baseHz: 12.8, durationSec: 0.62 },
  skill_feint: { loop: false, baseHz: 10.8, durationSec: 0.56 },
  skill_stepover: { loop: true, baseHz: 12.0, durationSec: 0.5 },
  duel_clash: { loop: true, baseHz: 10.0, durationSec: 0.4 },
  slide_tackle: { loop: false, baseHz: 12.8, durationSec: 0.47 },
  header_jump: { loop: false, baseHz: 12.6, durationSec: 0.48 },
  gk_ready: { loop: true, baseHz: 5.2, durationSec: 0.77 },
  gk_dive: { loop: false, baseHz: 11.0, durationSec: 0.55 },
  celebrate: { loop: true, baseHz: 6.0, durationSec: 1.0 },
  throw_in: { loop: false, baseHz: 9.6, durationSec: 0.52 },
  volley_kick: { loop: false, baseHz: 13.2, durationSec: 0.46 },
};

const REFERENCE_HEAD = (() => {
  const a = computePoseAnchors(SD_ACTION_POSES.idle[0], SD_TIER_METRICS.M);
  const ground = Math.max(a.heelR.y, a.heelL.y, a.toeR.y, a.toeL.y) + 1.4;
  return { x: a.headCenter.x, y: a.headCenter.y + (SD_SPRITE_FOOT_Y - ground) };
})();

/** v12.33: 7x5 pixel ▼ drawn above the user's ball carrier (row widths, top to tip). */
export const USER_CARRIER_POINTER_ROWS: readonly number[] = [7, 7, 5, 3, 1];

/** v12.33: sprite-space Y of the top of the hair on the idle reference frame (pointer anchor). */
export const PITCH_SPRITE_HEAD_TOP_Y = Math.round(REFERENCE_HEAD.y - SD_TIER_METRICS.M.headRy - 2.4);

function estimateHeadAnchor(pose: SdPose): PitchHeadAnchor {
  const a = computePoseAnchors(pose, SD_TIER_METRICS.M);
  const ground = Math.max(a.heelR.y, a.heelL.y, a.toeR.y, a.toeL.y) + 1.4;
  const shift = SD_SPRITE_FOOT_Y - (pose.air ?? 0) - resolveSdPoseLift(pose) - ground;
  return {
    dx: Math.round(a.headCenter.x - REFERENCE_HEAD.x),
    dy: Math.round(a.headCenter.y + shift - REFERENCE_HEAD.y),
  };
}

function buildActionSpecs(): Readonly<Record<PitchSpriteAction, PitchSpriteActionSpec>> {
  const out = {} as Record<PitchSpriteAction, PitchSpriteActionSpec>;
  let cursor = 0;
  for (const action of PITCH_SPRITE_ACTIONS) {
    const poses = SD_ACTION_POSES[action];
    const timing = ACTION_TIMING[action];
    const startFrame = cursor;
    const frames: PitchSpriteFrameSpec[] = poses.map((pose, localFrame) => ({
      frameIndex: startFrame + localFrame,
      action,
      localFrame,
      headAnchor: estimateHeadAnchor(pose),
      headView: resolveHeadViewFromYaw(pose.yaw),
      yaw: pose.yaw,
      airborne: (pose.air ?? 0) > 0,
      bobLift: resolveSdPoseLift(pose),
    }));
    out[action] = {
      action,
      startFrame,
      frameCount: poses.length,
      loop: timing.loop,
      baseHz: timing.baseHz,
      durationSec: timing.durationSec,
      frames,
    };
    cursor += poses.length;
  }
  return out;
}

export const PITCH_SPRITE_ACTION_SPECS: Readonly<
  Record<PitchSpriteAction, PitchSpriteActionSpec>
> = buildActionSpecs();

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

/** v12.33: chroma (saturation) of a hex colour, (max - min) / 255 in 0..1. */
export function computeHexSaturation(hex: string): number {
  const [r, g, b] = parseRgb(hex);
  return (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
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

// ---------------------------------------------------------------------------
// v12.32.0 Match Kit Clash Guard (home vs away shirt + shorts separation)
// ---------------------------------------------------------------------------

/** Mean on-screen grass tone of the sunlit stadium pitch (kit must stand off it). */
export const PITCH_GRASS_REFERENCE_HEX = '#449a46';
/** Primary shirt distance under which home/away are treated as clashing. */
export const KIT_CLASH_MIN_PRIMARY_DISTANCE = 125;
/** Minimum distance a switched away shirt keeps from the home shirt. */
export const KIT_GUARD_MIN_HOME_DISTANCE = 145;
/** Minimum distance a switched away shirt keeps from the grass. */
export const KIT_GUARD_MIN_GRASS_DISTANCE = 115;
const KIT_GUARD_BRIGHT_LUMINANCE = 0.68;
const KIT_GUARD_DARK_LUMINANCE = 0.24;
const KIT_GUARD_MIN_SHORTS_DISTANCE = 110;
/** v12.33: shirts below this chroma read as monochrome (white / grey / navy / black). */
export const KIT_GUARD_MONOCHROME_SATURATION = 0.24;
/** v12.33: high-chroma change kits only (no white / black that could repeat a monochrome clash). */
export const AWAY_CLASH_KIT_CANDIDATES = [
  '#dc2626',
  '#1d4ed8',
  '#f59e0b',
  '#0284c7',
  '#ea580c',
] as const;

export function resolveDefaultPitchShorts(topMain: string): string {
  return colorDistanceHex(topMain, '#172030') < 42 ? '#e2e8f0' : '#172030';
}

export interface MatchSideKitColors {
  readonly primary: string;
  readonly secondary: string;
  readonly shorts: string;
  readonly switched: boolean;
}

export interface MatchKitColors {
  readonly home: MatchSideKitColors;
  readonly away: MatchSideKitColors;
  readonly awaySwitched: boolean;
}

/**
 * True when two shirts read as the same team on the pitch: hue distance, both bright / both dark,
 * or (v12.33) both low-chroma monochrome kits even when their luminance differs (black vs white).
 */
export function isMatchKitClash(homePrimary: string, awayPrimary: string): boolean {
  if (colorDistanceHex(homePrimary, awayPrimary) < KIT_CLASH_MIN_PRIMARY_DISTANCE) return true;
  if (
    computeHexSaturation(homePrimary) < KIT_GUARD_MONOCHROME_SATURATION &&
    computeHexSaturation(awayPrimary) < KIT_GUARD_MONOCHROME_SATURATION
  ) {
    return true;
  }
  const lh = computeHexLuminance(homePrimary);
  const la = computeHexLuminance(awayPrimary);
  if (lh >= KIT_GUARD_BRIGHT_LUMINANCE && la >= KIT_GUARD_BRIGHT_LUMINANCE) return true;
  return lh <= KIT_GUARD_DARK_LUMINANCE && la <= KIT_GUARD_DARK_LUMINANCE;
}

function isClashCandidateValid(homePrimary: string, candidate: string): boolean {
  return (
    computeHexSaturation(candidate) >= KIT_GUARD_MONOCHROME_SATURATION &&
    colorDistanceHex(candidate, homePrimary) >= KIT_GUARD_MIN_HOME_DISTANCE &&
    colorDistanceHex(candidate, PITCH_GRASS_REFERENCE_HEX) >= KIT_GUARD_MIN_GRASS_DISTANCE &&
    !isMatchKitClash(homePrimary, candidate)
  );
}

function pickContrastingTrim(primary: string, preferred: string | undefined): string {
  const options = [preferred, '#f8fafc', '#0f172a', '#facc15'];
  for (const c of options) {
    if (c && colorDistanceHex(c, primary) >= 90) return c;
  }
  return computeHexLuminance(primary) >= 0.5 ? '#0f172a' : '#f8fafc';
}

/**
 * Deterministic match kit resolver. Home always wears its primary kit; the away side switches
 * to its secondary (or a fixed high-contrast change kit) whenever the shirts clash, keeping
 * >= 145 from the home shirt and >= 115 from the grass. Shorts are separated between teams.
 */
export function resolveMatchKitColors(
  homePrimary: string,
  homeSecondary: string | undefined,
  awayPrimary: string,
  awaySecondary: string | undefined,
): MatchKitColors {
  const homeTrim = homeSecondary || '#ffffff';
  let awayShirt = awayPrimary;
  let awayTrim = awaySecondary || '#0f172a';
  const switched = isMatchKitClash(homePrimary, awayPrimary);
  if (switched) {
    const candidates: string[] = [];
    if (awaySecondary) candidates.push(awaySecondary);
    for (const c of AWAY_CLASH_KIT_CANDIDATES) candidates.push(c);
    let chosen: string | null = null;
    for (const c of candidates) {
      if (isClashCandidateValid(homePrimary, c)) {
        chosen = c;
        break;
      }
    }
    if (!chosen) {
      // Deterministic best-effort fallback: maximise the weaker of the two separations
      let bestScore = -1;
      for (const c of AWAY_CLASH_KIT_CANDIDATES) {
        const score = Math.min(
          colorDistanceHex(c, homePrimary) / KIT_GUARD_MIN_HOME_DISTANCE,
          colorDistanceHex(c, PITCH_GRASS_REFERENCE_HEX) / KIT_GUARD_MIN_GRASS_DISTANCE,
        );
        if (score > bestScore) {
          bestScore = score;
          chosen = c;
        }
      }
    }
    awayShirt = chosen ?? '#dc2626';
    awayTrim = pickContrastingTrim(awayShirt, awayPrimary);
  }

  const homeShorts = resolveDefaultPitchShorts(homePrimary);
  let awayShorts = resolveDefaultPitchShorts(awayShirt);
  if (colorDistanceHex(homeShorts, awayShorts) < KIT_GUARD_MIN_SHORTS_DISTANCE) {
    const shortsOptions = [awayTrim, '#f1f5f9', '#172030', '#b91c1c', '#1e3a8a'];
    let picked = '#f1f5f9';
    for (const c of shortsOptions) {
      if (colorDistanceHex(c, homeShorts) >= KIT_GUARD_MIN_SHORTS_DISTANCE) {
        picked = c;
        break;
      }
    }
    awayShorts = picked;
  }

  return {
    home: { primary: homePrimary, secondary: homeTrim, shorts: homeShorts, switched: false },
    away: { primary: awayShirt, secondary: awayTrim, shorts: awayShorts, switched },
    awaySwitched: switched,
  };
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
  kitShorts?: string,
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
  // White / bright kits: pure white body + saturated sky-slate shadow (no muddy grey)
  const topShade = isBrightKit
    ? mixHex(shadeHex(topMain, 0.86), '#7c9cc8', 0.42)
    : hueShiftMidShade(topMain, 0.30);
  const topDeep = isBrightKit
    ? mixHex(shadeHex(topMain, 0.64), '#435d8c', 0.52)
    : hueShiftDeepShade(topMain, 0.44);
  const topAccent =
    isBrightKit && colorDistanceHex(guarded.trim, topMain) < 42
      ? '#334155'
      : guarded.trim;

  const bottomMain = isGk
    ? '#1e293b'
    : kitShorts ?? resolveDefaultPitchShorts(topMain);
  const isBrightBottom = computeHexLuminance(bottomMain) >= 0.72;
  const bottomRim = isBrightBottom ? '#ffffff' : hueShiftHighlight(bottomMain, 0.24);
  const bottomShade = isBrightBottom
    ? mixHex(shadeHex(bottomMain, 0.86), '#7c9cc8', 0.42)
    : hueShiftMidShade(bottomMain, 0.32);
  const bottomDeep = isBrightBottom
    ? mixHex(shadeHex(bottomMain, 0.64), '#435d8c', 0.52)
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

// ============================================================================
// 3. SD Paint Palette Bridge (appearance DB tokens + kit palette -> rig ramps)
// ============================================================================

function makeRamp(hi: string, base: string, sh: string, deep: string): SdRamp {
  return { hi, base, sh, deep };
}

const SD_NUMBER_GLYPHS: readonly SdNumberGlyph[] = ['8', '11', '0', '8'];

/**
 * v12.32 pitch-only hair colour contrast. The shared appearance palette (also used by the
 * clubhouse) stays untouched; on the green pitch at 52px the colours need a wider value spread
 * so black / dark brown / light brown / blonde / platinum / auburn / dyed tips read apart.
 */
const PITCH_HAIR_CONTRAST: Readonly<
  Partial<Record<PlayerHairColorId, { readonly highlight: string; readonly base: string; readonly shadow: string; readonly tip?: string }>>
> = {
  black: { highlight: '#4b5672', base: '#232837', shadow: '#12151d' },
  dark_brown: { highlight: '#80583b', base: '#4d3121', shadow: '#2a1910' },
  light_brown: { highlight: '#c08d58', base: '#93653b', shadow: '#5f3e21' },
  blonde: { highlight: '#fde68a', base: '#e6b64a', shadow: '#b07a1c' },
  platinum: { highlight: '#ffffff', base: '#eef1f6', shadow: '#a7b1c2' },
  ginger: { highlight: '#f2864a', base: '#c9531d', shadow: '#87300e' },
  dyed_highlight: { highlight: '#fde047', base: '#201e28', shadow: '#111017', tip: '#fde047' },
};

function resolvePitchHairTokens(tokens: PlayerAppearanceVisualTokens) {
  const tuned = PITCH_HAIR_CONTRAST[tokens.appearance.hairColor];
  if (!tuned) return tokens.hair;
  return {
    base: tuned.base,
    highlight: tuned.tip ?? tuned.highlight,
    shadow: tuned.shadow,
    isDyedTips: tokens.hair.isDyedTips,
  };
}

export function buildSdPaintPalette(
  tokens: PlayerAppearanceVisualTokens,
  kit: PitchKitPalette,
): SdPaintPalette {
  const hairTok = resolvePitchHairTokens(tokens);
  const skin = makeRamp(
    tokens.skin.highlight,
    tokens.skin.base,
    mixHex(tokens.skin.shadow, '#5b3448', 0.12),
    hueShiftDeepShade(tokens.skin.shadow, 0.3),
  );
  const hairHi = hairTok.isDyedTips
    ? hueShiftHighlight(hairTok.base, 0.24)
    : hairTok.highlight;
  const hair = makeRamp(
    hairHi,
    hairTok.base,
    mixHex(hairTok.shadow, '#1b1838', 0.16),
    hueShiftDeepShade(hairTok.shadow, 0.36),
  );
  const hairTip = hairTok.isDyedTips
    ? makeRamp(
        mixHex(hairTok.highlight, '#ffffff', 0.32),
        hairTok.highlight,
        shadeHex(hairTok.highlight, 0.78),
        shadeHex(hairTok.highlight, 0.52),
      )
    : null;
  const stubble = makeRamp(
    mixHex(hairTok.base, tokens.skin.highlight, 0.6),
    mixHex(hairTok.base, tokens.skin.base, 0.52),
    mixHex(hairTok.shadow, tokens.skin.shadow, 0.46),
    skin.deep,
  );
  const brow =
    computeHexLuminance(hairTok.base) > 0.55
      ? shadeHex(hairTok.shadow, 0.72)
      : mixHex(hairTok.shadow, '#1e1a26', 0.35);
  return {
    skin,
    hair,
    hairTip,
    stubble,
    shirt: makeRamp(kit.topRim, kit.topMain, kit.topShade, kit.topDeep),
    shorts: makeRamp(kit.bottomRim, kit.bottomMain, kit.bottomShade, kit.bottomDeep),
    sock: makeRamp(kit.sockRim, kit.sockMain, kit.sockShade, kit.sockDeep),
    boot: makeRamp(kit.shoeRim, kit.shoeMain, kit.shoeShade, hueShiftDeepShade(kit.shoeMain, 0.4)),
    glove: makeRamp(kit.gloveRim, kit.gloveMain, kit.gloveShade, '#64748b'),
    accent: kit.topAccent,
    sockBand: kit.sockBand,
    numberColor: kit.jerseyNumberColor,
    gloveTrim: kit.gloveTrim,
    pupil: '#262b45',
    catchlight: '#f8fbff',
    iris: '#5a4636',
    lash: '#15121c',
    brow,
    hairTie: '#2d2a3e',
    isGk: kit.isGk,
    numberGlyph: SD_NUMBER_GLYPHS[(kit.jerseyNumberSeed - 1) % SD_NUMBER_GLYPHS.length],
  };
}

// ============================================================================
// 4. Public Pure Pixel Grid Bakers, Bounds & Deterministic Hashers
// ============================================================================

export interface PitchSpriteFrameBakeInput {
  readonly frameIndex: number;
  readonly appearance: PlayerAppearance;
  readonly kitPrimary: string;
  readonly kitSecondary: string;
  readonly isGk: boolean;
  readonly playerId?: string;
  readonly kitShorts?: string;
  /** Overrides for audits / visual sheets (default: face from the player id, beard from the appearance). */
  readonly faceShape?: SdFaceShape;
  readonly beardStyle?: SdBeardStyle;
}

/**
 * v12.33 face silhouette from the height tier + a player-id hash: small players lean to a soft
 * oval, tall players to a strong jaw, with athletic faces common across every tier.
 */
export function resolveSdFaceShape(height: PlayerHeightTier, seed: string): SdFaceShape {
  const r = (hashString32(`face:${seed}`) % 1000) / 1000;
  const w =
    height === 'S' ? [0.5, 0.85] : height === 'M' ? [0.3, 0.75] : [0.15, 0.55];
  return r < w[0] ? 'oval_soft' : r < w[1] ? 'athletic' : 'strong_jaw';
}

function resolveSdCharacterSpec(
  input: Omit<PitchSpriteFrameBakeInput, 'frameIndex'>,
): SdCharacterSpec {
  const tokens = getPlayerAppearanceVisualTokens(input.appearance);
  const seed = input.playerId ?? `${input.appearance.height}:${input.appearance.hairStyle}`;
  const kit = resolvePitchKitPalette(
    input.kitPrimary,
    input.kitSecondary,
    input.isGk,
    seed,
    input.kitShorts,
  );
  return {
    metrics: SD_TIER_METRICS[input.appearance.height],
    hairStyle: input.appearance.hairStyle,
    eyeStyle: input.appearance.eyeStyle,
    palette: buildSdPaintPalette(tokens, kit),
    faceShape: input.faceShape ?? resolveSdFaceShape(input.appearance.height, seed),
    // v12.34: facial hair comes from the player's appearance (real-player DB), never a sprite hash
    beardStyle: input.beardStyle ?? tokens.beardStyle,
  };
}

function clampFrameIndex(frameIndex: number): number {
  return Math.max(0, Math.min(PITCH_SPRITE_FRAME_COUNT - 1, Math.floor(frameIndex)));
}

function poseForFrame(frameIndex: number): SdPose {
  const spec = PITCH_SPRITE_FRAMES[clampFrameIndex(frameIndex)];
  return SD_ACTION_POSES[spec.action][spec.localFrame];
}

/** Full render info (grid + grounded rig anchors) for audits & tests. */
export function bakePitchPlayerFrameInfo(input: PitchSpriteFrameBakeInput) {
  return renderSdCharacterFrame(resolveSdCharacterSpec(input), poseForFrame(input.frameIndex));
}

export function bakePitchPlayerFrameGrid(input: PitchSpriteFrameBakeInput): PixelGrid {
  return bakePitchPlayerFrameInfo(input).grid;
}

export function bakePitchPlayerAllFrameGrids(
  input: Omit<PitchSpriteFrameBakeInput, 'frameIndex'>,
): PixelGrid[] {
  const spec = resolveSdCharacterSpec(input);
  const frames: PixelGrid[] = [];
  for (let i = 0; i < PITCH_SPRITE_FRAME_COUNT; i += 1) {
    frames.push(renderSdCharacterFrame(spec, poseForFrame(i)).grid);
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
      if (col === PITCH_SPRITE_OUTLINE) outlineCount += 1;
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
  readonly kitShorts?: string;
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
  kitShorts?: string,
): string {
  return kitShorts
    ? `${playerId}|${kitPrimary}|${kitSecondary}|${isGk}|${kitShorts}`
    : `${playerId}|${kitPrimary}|${kitSecondary}|${isGk}`;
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
      request.kitShorts,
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
      request.kitShorts,
    );

    const frameGrids = bakePitchPlayerAllFrameGrids({
      appearance,
      kitPrimary: request.kitPrimary,
      kitSecondary: request.kitSecondary,
      isGk: request.isGk,
      playerId: request.playerId,
      kitShorts: request.kitShorts,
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

/** Visual frame-rate ceilings: 1x / 2x 24Hz (silky 8-frame cycles), 4x 12Hz (light). */
export const PITCH_SPRITE_MAX_HZ_NORMAL = 24;
export const PITCH_SPRITE_MAX_HZ_FAST = 12;
/**
 * v12.34 gait cycles shown per distance-driven cycle at each playback speed. The scale is a constant
 * per speed, so a frame only ever advances with the distance covered: 1x plays every stride, 2x and
 * 4x thin the cadence so the top running speed lands exactly on the 24Hz / 12Hz ceiling.
 */
export const PITCH_LOCOMOTION_PHASE_SCALE: Readonly<Record<1 | 2 | 4, number>> = {
  1: 1,
  2: 0.5,
  4: 0.125,
};

export function isDistanceSyncedLocomotion(action: PitchSpriteAction): boolean {
  return action === 'jog' || action === 'sprint' || action === 'dribble_run' || action === 'jockey_defend';
}

function frameResult(
  action: PitchSpriteAction,
  localFrame: number,
  row: 0 | 1,
  effectiveHz: number,
): ResolvedAgentSpriteFrame {
  const spec = PITCH_SPRITE_ACTION_SPECS[action];
  const lf = Math.max(0, Math.min(spec.frameCount - 1, Math.floor(localFrame)));
  const f = spec.frames[lf];
  return {
    action,
    frameIndex: f.frameIndex,
    localFrame: lf,
    row,
    headAnchor: f.headAnchor,
    headView: f.headView,
    effectiveHz,
  };
}

/** Skill-spin frame (0..7, true 360 degrees) synced to the skill move progress. */
export function resolveSkillSpinFrame(
  move: Pick<ActiveSkillMoveState, 'stage' | 'progress'>,
): number {
  if (move.stage === 'setup' || move.stage === 'exit') return 0;
  const s2 = Math.max(0, Math.min(0.9999, (move.progress - 0.22) / 0.52));
  return Math.floor(s2 * 8) % 8;
}

export function resolveAgentSpriteFrame(
  agent: Pick<
    PlayerAgentState,
    'spriteAction' | 'spriteAnimTimer' | 'facingRight'
  > & {
    readonly vx?: number;
    readonly vy?: number;
    readonly dribbleTouchPhase?: number;
    /** v12.34 distance-driven gait phase (cycles); when present it drives every locomotion loop. */
    readonly animPhase?: number;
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
  const maxVisualHz = speedMult === 4 ? PITCH_SPRITE_MAX_HZ_FAST : PITCH_SPRITE_MAX_HZ_NORMAL;
  const timer = Math.max(0, agent.spriteAnimTimer);
  const cappedHz = Math.min(spec.baseHz * speedMult, maxVisualHz);

  // Skill spin: 8 yaw frames (0 right -> back -> left -> front -> right) synced to move progress
  if (action === 'skill_spin' && activeSkillMove) {
    return frameResult(action, resolveSkillSpinFrame(activeSkillMove), row, cappedHz);
  }

  // Skill feint: plant -> drop -> transfer -> counter-lean -> burst -> accelerate (stage synced)
  if (action === 'skill_feint') {
    const t = activeSkillMove
      ? activeSkillMove.stage === 'setup'
        ? (activeSkillMove.progress / 0.22) * 0.25
        : activeSkillMove.stage === 'choreography'
          ? 0.25 + ((activeSkillMove.progress - 0.22) / 0.52) * 0.58
          : 0.83 + ((activeSkillMove.progress - 0.74) / 0.26) * 0.17
      : timer / (spec.durationSec * PITCH_DEFAULT_TIMER_RATE);
    return frameResult(action, Math.min(0.9999, Math.max(0, t)) * spec.frameCount, row, cappedHz);
  }

  // Stepover: two full circles over the ball across setup + choreography
  if (action === 'skill_stepover' && activeSkillMove) {
    const t = Math.min(1, activeSkillMove.progress / 0.74);
    return frameResult(action, Math.floor(t * spec.frameCount * 2) % spec.frameCount, row, cappedHz);
  }

  // One-shot actions: progress through the strip by elapsed timer and hold the last frame
  if (!spec.loop) {
    const progress = timer / Math.max(0.001, spec.durationSec * PITCH_DEFAULT_TIMER_RATE);
    return frameResult(action, Math.min(0.9999, progress) * spec.frameCount, row, cappedHz);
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
        ? 0.7 + Math.min(0.55, moveSpeed * 2.8)
        : action === 'jog'
          ? 0.62 + Math.min(0.45, moveSpeed * 2.4)
          : action === 'jockey_defend'
            ? 0.75 + Math.min(0.35, moveSpeed * 2.0)
            : 1.0;
  const effectiveHz = Math.min(spec.baseHz * speedScale * speedMult, maxVisualHz);

  // v12.34 stride sync: the gait frame is a pure function of the distance travelled
  if (agent.animPhase !== undefined && isDistanceSyncedLocomotion(action)) {
    const scale = PITCH_LOCOMOTION_PHASE_SCALE[speedMult];
    const cycle = (((agent.animPhase * scale) % 1) + 1) % 1;
    const stride = resolveLocomotionStrideLength(action);
    const cyclesPerSec = Math.min(PITCH_STRIDE_MAX_CYCLES_PER_SEC, stride > 0 ? moveSpeed / stride : 0);
    const strideHz = Math.min(cyclesPerSec * spec.frameCount * speedMult * scale, maxVisualHz);
    return frameResult(action, Math.floor(cycle * spec.frameCount) % spec.frameCount, row, strideHz);
  }

  // Dribble run: frame 0 is the touch contact, synced to the physics touch phase at 1x / 2x
  if (action === 'dribble_run' && speedMult !== 4 && agent.dribbleTouchPhase !== undefined) {
    const wrapped = ((agent.dribbleTouchPhase % 1) + 1) % 1;
    return frameResult(action, Math.floor(wrapped * spec.frameCount) % spec.frameCount, row, effectiveHz);
  }

  const framesPerTimerUnit = effectiveHz / Math.max(0.001, simTimerRate * speedMult);
  const localFrame = Math.floor(timer * framesPerTimerUnit) % spec.frameCount;
  return frameResult(action, localFrame, row, effectiveHz);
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
  /** v12.32: true = user's team (bold ring), false = opponent (faint ring), undefined = neutral. */
  readonly isUserTeam?: boolean;
}

/** v12.33: translucent emerald aura painted under every player of the user's team. */
export const USER_TEAM_FOOT_AURA_FILL = 'rgba(52, 211, 153, 0.24)';

/**
 * Foot ring for the user's team vs. the opponent. v12.33: user = bold 2.1px ring at 0.90 alpha
 * over an emerald aura fill; opponent = thin 1.0px ring at 0.34 alpha and no fill.
 */
export function resolveFootRingStroke(
  isUserTeam: boolean | undefined,
  isCarrier: boolean,
): { readonly alpha: number; readonly lineWidth: number; readonly fill: string | null } {
  if (isUserTeam === true) {
    return { alpha: 0.9, lineWidth: isCarrier ? 2.4 : 2.1, fill: USER_TEAM_FOOT_AURA_FILL };
  }
  if (isUserTeam === false) {
    return { alpha: isCarrier ? 0.5 : 0.34, lineWidth: 1.0, fill: null };
  }
  return { alpha: isCarrier ? 0.85 : 0.48, lineWidth: isCarrier ? 1.8 : 1.25, fill: null };
}

/**
 * v12.33: ring colour for the user's team. Bright / low-chroma kits (white, silver) lose their
 * ring against the lit grass, so they get an emerald / cyan contrast ring instead of the kit colour.
 */
export function resolveUserTeamRingColor(teamColor: string): string {
  const lum = computeHexLuminance(teamColor);
  if (lum >= 0.62 || (computeHexSaturation(teamColor) < KIT_GUARD_MONOCHROME_SATURATION && lum >= 0.42)) {
    return colorDistanceHex(teamColor, '#34d399') >= 120 ? '#34d399' : '#22d3ee';
  }
  return teamColor;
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
    isUserTeam,
  } = params;
  const rx = Math.max(6, radiusPx);
  const ry = Math.max(3, rx * 0.46);
  const cx = Math.round(x);
  const cy = Math.round(y);

  ctx.save();

  const ringStroke = resolveFootRingStroke(isUserTeam, isCarrier);
  if (ringStroke.fill) {
    ctx.fillStyle = ringStroke.fill;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const ringColor = isGk
    ? '#facc15'
    : isUserTeam === true
      ? resolveUserTeamRingColor(teamColor)
      : teamColor;
  ctx.strokeStyle = hexToRgba(ringColor, ringStroke.alpha);
  ctx.lineWidth = ringStroke.lineWidth;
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
// 9. Fixed-Size 48-Slot FX Ring Buffer (12 Action Cues + 8 Field + 4 Role FX)
// ============================================================================

export type ActivePitchFxCueId = Exclude<PitchFxCueId, 'none'>;

export const PITCH_FIELD_FX_KINDS = [
  'skid_mark',
  'dust_burst',
  'puff_cloud',
  'turf_spray',
  'kick_arc',
  'spin_arc',
  'foot_ring',
  'comet_tail',
] as const;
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
  | 'star'
  | 'cloud'
  | 'spray'
  | 'crescent'
  | 'ring';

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
    defaultTtl: 0.4,
    baseSize: 5.2,
    burstCount: 8,
    baseSpeed: 0.12,
    drag: 3.0,
    gravityZ: 0.85,
  },
  header_shock: {
    kind: 'header_shock',
    shape: 'shock',
    defaultColor: '#f8fafc',
    defaultTtl: 0.46,
    baseSize: 9.8,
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
  // v12.31.0 field FX: soft pixel puff clouds, turf spray, kick crescents, spin arcs, foot rings, comet tail
  puff_cloud: {
    kind: 'puff_cloud',
    shape: 'cloud',
    defaultColor: '#f1f5e9',
    defaultTtl: 0.46,
    baseSize: 3.4,
    burstCount: 3,
    baseSpeed: 0.03,
    drag: 4.2,
    gravityZ: 0.18,
  },
  turf_spray: {
    kind: 'turf_spray',
    shape: 'spray',
    defaultColor: '#3f8f3a',
    defaultTtl: 0.4,
    baseSize: 1.6,
    burstCount: 5,
    baseSpeed: 0.075,
    drag: 3.0,
    gravityZ: 0.9,
  },
  kick_arc: {
    kind: 'kick_arc',
    shape: 'crescent',
    defaultColor: '#f8fafc',
    defaultTtl: 0.26,
    baseSize: 8.4,
    burstCount: 1,
    baseSpeed: 0,
    drag: 0,
    gravityZ: 0,
  },
  spin_arc: {
    kind: 'spin_arc',
    shape: 'crescent',
    defaultColor: '#fde68a',
    defaultTtl: 0.26,
    baseSize: 7.5,
    burstCount: 1,
    baseSpeed: 0,
    drag: 0,
    gravityZ: 0,
  },
  foot_ring: {
    kind: 'foot_ring',
    shape: 'ring',
    defaultColor: '#e0f2fe',
    defaultTtl: 0.3,
    baseSize: 4.2,
    burstCount: 1,
    baseSpeed: 0,
    drag: 0,
    gravityZ: 0,
  },
  comet_tail: {
    kind: 'comet_tail',
    shape: 'streak',
    defaultColor: '#fef3c7',
    defaultTtl: 0.16,
    baseSize: 3.2,
    burstCount: 1,
    baseSpeed: 0,
    drag: 0,
    gravityZ: 0,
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
  /** Size multiplier (e.g. a comet tail that lengthens with ball speed) */
  readonly sizeMult?: number;
  /** v12.33 lifetime override in seconds (e.g. the longer volley kick arc). */
  readonly ttl?: number;
}

/**
 * v12.33 critical impact FX that stay at full rate at 2x (no half-rate gate, no count halving);
 * 4x still skips every particle.
 */
export const PITCH_FX_2X_CRITICAL_KINDS: ReadonlySet<PitchFxKind> = new Set<PitchFxKind>([
  'kick_arc',
  'header_shock',
  'volley_spark',
  'duel_spark',
  'spin_arc',
]);

/** Shot-strike kick arc (8.4 px / 0.26s) and the larger volley arc (9.2 px / 0.28s). */
export const SHOT_KICK_ARC_SIZE = 8.4;
export const VOLLEY_KICK_ARC_SIZE = 9.2;
export const VOLLEY_KICK_ARC_TTL = 0.28;

export interface ShotImpactFxSpec {
  readonly kind: PitchFxKind;
  readonly sizeMult?: number;
  readonly ttl?: number;
  readonly color?: string;
  readonly count?: number;
  /** true = spawned at the ball height (header / volley contact point). */
  readonly atBallZ?: boolean;
}

/**
 * v12.33 impact burst for a struck shot: every shot gets a kick arc plus its style trail and a
 * comet tail; headers add a header shock + white spark at ball height, volleys a bigger arc and
 * a volley spark burst.
 */
export function resolveShotImpactFxBurst(
  shotStyle: PitchShotStyleId | null,
  airborneStrike: boolean,
): readonly ShotImpactFxSpec[] {
  const out: ShotImpactFxSpec[] = [];
  const isHeader = shotStyle === 'power_header';
  const isVolley = !isHeader && (shotStyle === 'first_time_volley' || airborneStrike);
  if (isHeader) {
    out.push({ kind: 'header_shock', atBallZ: true });
    out.push({ kind: 'duel_spark', color: '#f8fafc', atBallZ: true });
  } else if (isVolley) {
    out.push({ kind: 'kick_arc', sizeMult: VOLLEY_KICK_ARC_SIZE / SHOT_KICK_ARC_SIZE, ttl: VOLLEY_KICK_ARC_TTL });
    out.push({ kind: 'volley_spark', atBallZ: true });
  } else {
    out.push({ kind: 'kick_arc' });
  }
  const trail: PitchFxKind | null =
    shotStyle === 'finesse_curler' || shotStyle === 'trivela_curler'
      ? 'curve_ribbon'
      : shotStyle === 'power_drive' || shotStyle === 'low_driven'
        ? 'power_streak'
        : shotStyle === 'knuckleball'
          ? 'knuckle_wake'
          : shotStyle === 'chip_lob'
            ? 'flick_arc'
            : null;
  if (trail) out.push({ kind: trail, atBallZ: true });
  out.push({ kind: 'comet_tail', atBallZ: true });
  return out;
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
    if (speedMult === 2 && !isRoleFx && !PITCH_FX_2X_CRITICAL_KINDS.has(params.kind)) {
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
      const anchored = spec.shape === 'crescent' || spec.shape === 'ring';
      const dirAngle = anchored
        ? baseAngle
        : spec.shape === 'skid' || spec.shape === 'streak' || spec.shape === 'chevron'
          ? baseAngle + jitter * 0.35
          : spec.shape === 'spray'
            ? baseAngle + Math.PI + jitter * 1.4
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
      slot.ttl = (params.ttl ?? spec.defaultTtl) * (0.85 + this.nextUnitRng() * 0.3);
      slot.size = spec.baseSize * Math.max(0.3, Math.min(3, params.sizeMult ?? 1));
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
          if (p.kind === 'comet_tail') {
            // Speed-linked comet tail: tapering pixel dots trailing opposite to the ball's motion
            const tailLen = Math.max(3, Math.round(sz * (1 + life)));
            const dot = Math.max(1, Math.round(scale));
            for (let k = 0; k < tailLen; k += 1) {
              if (k > tailLen * 0.6 && k % 2 === 1) continue;
              ctx.fillRect(
                Math.round(px - Math.cos(p.angle) * k),
                Math.round(py - Math.sin(p.angle) * k),
                dot,
                dot,
              );
            }
            break;
          }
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
        case 'cloud': {
          // 3-lobe soft pixel puff that swells and thins as it fades
          const r = Math.max(2, Math.round(sz * (0.8 + (1 - life) * 0.9)));
          const half = Math.floor(r / 2);
          ctx.fillRect(px - r, py - half, r * 2, r);
          ctx.fillRect(px - half, py - r, r, r * 2);
          ctx.globalAlpha = Math.min(1, life * 0.55);
          ctx.fillRect(px - r - half, py - Math.floor(half / 2), half, half);
          ctx.fillRect(px + r, py - Math.floor(half / 2), half, half);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px - half, py - half, Math.max(1, half), Math.max(1, half));
          break;
        }
        case 'spray': {
          const d = Math.max(1, Math.round(sz));
          ctx.fillRect(px, py, d, d);
          ctx.fillStyle = '#7cc46a';
          ctx.fillRect(px, py - d, Math.max(1, Math.floor(d / 2)), Math.max(1, Math.floor(d / 2)));
          break;
        }
        case 'crescent': {
          // Arc of pixels (crescent) around the anchor, opening toward p.angle
          const rad = Math.max(3, sz * (0.75 + (1 - life) * 0.6));
          const span = p.kind === 'spin_arc' ? Math.PI * 1.5 : Math.PI * 0.75;
          const dots = Math.max(6, Math.round(rad * 1.6));
          const dot = Math.max(1, Math.round(scale));
          for (let k = 0; k <= dots; k += 1) {
            const a = p.angle - span / 2 + (span * k) / dots;
            const edge = 1 - Math.abs(k / dots - 0.5) * 2;
            if (edge < 0.15 && k % 2 === 1) continue;
            ctx.fillRect(
              Math.round(px + Math.cos(a) * rad),
              Math.round(py + Math.sin(a) * rad * 0.55),
              dot,
              dot,
            );
          }
          break;
        }
        case 'ring': {
          const rad = Math.max(2, sz * (0.5 + (1 - life) * 0.9));
          const dots = Math.max(8, Math.round(rad * 2.4));
          const dot = Math.max(1, Math.round(scale));
          for (let k = 0; k < dots; k += 1) {
            const a = (Math.PI * 2 * k) / dots;
            ctx.fillRect(
              Math.round(px + Math.cos(a) * rad),
              Math.round(py + Math.sin(a) * rad * 0.5),
              dot,
              dot,
            );
          }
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
// 10. Prebaked 16x16 High-Contrast Rolling Football (128x16 8-Frame Strip)
// ============================================================================

export const PITCH_BALL_CELL_SIZE = 16;
export const PITCH_BALL_FRAME_COUNT = 8;
export const PITCH_BALL_STRIP_W = PITCH_BALL_CELL_SIZE * PITCH_BALL_FRAME_COUNT; // 128
export const PITCH_BALL_STRIP_H = PITCH_BALL_CELL_SIZE; // 16
/** v12.34: the ball keeps its own near-black outline so it never melts into kits or turf. */
export const PITCH_BALL_OUTLINE = '#141016';
/** v12.34: height above which the ball reads as airborne (sprite grows, shadow detaches). */
export const PITCH_BALL_AIRBORNE_Z = 0.04;
export const PITCH_BALL_AIR_SCALE_MAX = 1.38;
/** v12.34: ball speed (pitch units / s) above which a short motion streak trails the ball. */
export const PITCH_BALL_STREAK_MIN_SPEED = 0.32;

export interface BakedPixelBallStrip {
  readonly canvas: PitchSpriteStripCanvas | null;
  readonly frameGrids: readonly PixelGrid[];
  readonly dispose: () => void;
}

/** 14-row disc spans of the ball body inside the 16x16 cell (row 1..14). */
const BALL_DISC_SPANS: readonly (readonly [number, number])[] = [
  [5, 10], [3, 12], [2, 13], [2, 13], [1, 14], [1, 14], [1, 14],
  [1, 14], [1, 14], [1, 14], [2, 13], [2, 13], [3, 12], [5, 10],
];

/** Pentagon panel centres of a classic 32-panel ball (unit vectors, x right / y down / z to camera). */
const BALL_PANEL_CENTRES: readonly (readonly [number, number, number])[] = (() => {
  const phi = (1 + Math.sqrt(5)) / 2;
  const raw: [number, number, number][] = [];
  for (const a of [-1, 1]) {
    for (const b of [-phi, phi]) {
      raw.push([0, a, b], [a, b, 0], [b, 0, a]);
    }
  }
  const n = Math.hypot(1, phi);
  // tilt the lattice a little so no panel sits dead centre on frame 0
  const tilt = 0.42;
  const c = Math.cos(tilt);
  const sn = Math.sin(tilt);
  return raw.map(([x, y, z]) => {
    const ux = x / n;
    const uy = y / n;
    const uz = z / n;
    return [ux * c - uy * sn, ux * sn + uy * c, uz] as const;
  });
})();

/**
 * One frame of the rolling ball: white body, dark pentagons that travel across the face, a cool
 * lower-right crescent and a 2px top-left glint. Eight frames make one full forward roll.
 */
export function bakePixelBallFrameGrid(frameIndex: number): PixelGrid {
  const f =
    ((Math.floor(frameIndex) % PITCH_BALL_FRAME_COUNT) + PITCH_BALL_FRAME_COUNT) %
    PITCH_BALL_FRAME_COUNT;
  const g = new PixelGrid(PITCH_BALL_CELL_SIZE, PITCH_BALL_CELL_SIZE);
  const base = '#ffffff';
  const coolMid = '#c9d4e8';
  const coolDeep = '#8f9dbd';
  const panel = '#1b1d2e';
  const panelShade = '#12131d';
  // roll about the screen-up axis: panels slide left -> right across the face
  const angle = (f / PITCH_BALL_FRAME_COUNT) * Math.PI * 2;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const R = 7;
  for (let row = 0; row < BALL_DISC_SPANS.length; row += 1) {
    const y = row + 1;
    const [x0, x1] = BALL_DISC_SPANS[row];
    for (let x = x0; x <= x1; x += 1) {
      const nx = (x - 7.5) / R;
      const ny = (y - 7.5) / R;
      const d2 = nx * nx + ny * ny;
      const nz = Math.sqrt(Math.max(0, 1 - d2));
      // un-rotate the surface point back into ball space
      const bx = nx * ca - nz * sa;
      const bz = nx * sa + nz * ca;
      let best = -1;
      for (let k = 0; k < BALL_PANEL_CENTRES.length; k += 1) {
        const pc = BALL_PANEL_CENTRES[k];
        const dot = bx * pc[0] + ny * pc[1] + bz * pc[2];
        if (dot > best) best = dot;
      }
      const shade = nx * 0.62 + ny * 0.78; // lower-right faces away from the light
      const rim = d2 > 0.66;
      let colour: string;
      if (best > 0.925) colour = shade > 0.42 ? panelShade : panel;
      else if (shade > 0.78 && rim) colour = coolDeep;
      else if (shade > 0.5) colour = coolMid;
      else colour = base;
      g.set(x, y, colour);
    }
  }
  // crisp top-left glint always on top of the pattern
  g.set(4, 3, '#ffffff');
  g.set(5, 3, '#ffffff');
  g.set(4, 4, '#ffffff');

  g.applyOuterOutline(PITCH_BALL_OUTLINE);
  return g;
}

/** v12.34 sprite scale of the ball at height `bz`: exactly 1.0 on the turf, up to 1.38x in the air. */
export function resolvePixelBallAirScale(bz: number): number {
  if (!(bz > PITCH_BALL_AIRBORNE_Z)) return 1;
  const t = Math.min(1, (bz - PITCH_BALL_AIRBORNE_Z) / 1.1);
  return 1 + (PITCH_BALL_AIR_SCALE_MAX - 1) * t;
}

/** v12.34: number of trailing streak steps (0, 2 or 3) for a ball moving at `speed` units / s. */
export function resolvePixelBallStreakSteps(vx: number, vy: number): number {
  const speed = Math.hypot(vx, vy);
  if (!(speed > PITCH_BALL_STREAK_MIN_SPEED)) return 0;
  return speed > 0.62 ? 3 : 2;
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
  // v12.34: 16x16 art at 1.0 scale on the turf, growing to 1.38x at the top of a lofted flight
  const drawSize = Math.max(
    8,
    Math.round(PITCH_BALL_CELL_SIZE * pixelScale * resolvePixelBallAirScale(bz)),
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
