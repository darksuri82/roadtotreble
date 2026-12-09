import type { PlayerHairColorId, PlayerSkinTone } from '../types/appearance';

// ============================================================================
// v12.38.0 — Shared 16-bit SD art DNA
// ----------------------------------------------------------------------------
// One set of colour ramps and facial-feature colours used by every character
// renderer in the game: the 64x64 pitch rig (pitchSdSpriteRig / pitchPixelSprites),
// clubhouse NPCs / drills / tunnel / dialogue portraits (clubhouseCharacterSprites),
// the manager avatar (PixelManagerAvatar) and the academy portrait
// (PixelYouthPortraitSvg). Keep this module free of runtime imports so every
// renderer can depend on it without import cycles.
// ============================================================================

/** 4-tone hue-shifted ramp: lit highlight, base, warm/cool shade, deep edge. */
export interface SdArtRamp {
  readonly hi: string;
  readonly base: string;
  readonly sh: string;
  readonly deep: string;
}

/** The single dark 1px silhouette outline shared by every character sprite. */
export const SD_ART_OUTLINE = '#141016';

/**
 * Warm 4-tone skin ramps (peach / amber / brown, every step R > G > B, zero chalky white).
 * `hi` = lit cheek / forehead, `base` = face, `sh` = jaw / right cheek / under the fringe,
 * `deep` = 1px edge accents (ear inner, chin under-row).
 */
export const SD_SKIN_RAMPS: Readonly<Record<PlayerSkinTone, SdArtRamp>> = {
  1: { hi: '#ffeeda', base: '#f9d0aa', sh: '#de9c78', deep: '#ae664e' },
  2: { hi: '#ffe0bd', base: '#f0b98b', sh: '#cd855e', deep: '#98543d' },
  3: { hi: '#f4c798', base: '#dc9e6a', sh: '#b47044', deep: '#82462b' },
  4: { hi: '#dc9c68', base: '#bd7848', sh: '#93522d', deep: '#64321b' },
  5: { hi: '#ae6e46', base: '#88502f', sh: '#62341c', deep: '#3f1f0f' },
  6: { hi: '#82502f', base: '#603822', sh: '#422314', deep: '#29140a' },
};

/**
 * 4-tone hair ramps with a wide value spread so every DB hair colour reads apart on grass and on
 * clubhouse floors: `hi` = cluster specular band, `base`, `sh` = strand shade, `deep` = strand gaps.
 * `dyed_highlight` is a dark base with bright tips (`tip`).
 */
export const SD_HAIR_RAMPS: Readonly<Record<PlayerHairColorId, SdArtRamp & { readonly tip?: string }>> = {
  black: { hi: '#4b5672', base: '#232837', sh: '#151925', deep: '#0b0d14' },
  dark_brown: { hi: '#80583b', base: '#4d3121', sh: '#2f1d14', deep: '#1a0f09' },
  light_brown: { hi: '#c08d58', base: '#93653b', sh: '#664328', deep: '#3f2715' },
  blonde: { hi: '#fde68a', base: '#e6b64a', sh: '#b5802a', deep: '#7c5214' },
  platinum: { hi: '#ffffff', base: '#eef1f6', sh: '#b4bdcc', deep: '#7d879a' },
  ginger: { hi: '#f2864a', base: '#c9531d', sh: '#8c3413', deep: '#5a1d08' },
  gray: { hi: '#e2e8f0', base: '#94a3b8', sh: '#5b6880', deep: '#364053' },
  dyed_highlight: { hi: '#3a3746', base: '#201e28', sh: '#14131b', deep: '#0b0a10', tip: '#fde047' },
};

/** Natural footballer iris tones (espresso / navy / hazel / charcoal) keyed by hair colour. */
export const SD_IRIS_TONES: Readonly<Record<PlayerHairColorId, { readonly iris: string; readonly gleam: string }>> = {
  black: { iris: '#5b3f31', gleam: '#a27a5a' },
  dark_brown: { iris: '#6a442c', gleam: '#b4875a' },
  light_brown: { iris: '#7a5232', gleam: '#c49a66' },
  blonde: { iris: '#2f5b94', gleam: '#79a8dc' },
  platinum: { iris: '#3a6290', gleam: '#8cb4dc' },
  ginger: { iris: '#4a6a44', gleam: '#94b884' },
  gray: { iris: '#4a5870', gleam: '#93a3bc' },
  dyed_highlight: { iris: '#5b3f31', gleam: '#a27a5a' },
};

/**
 * 16-bit jewel-eye colours shared by every renderer: a dark curved lash arch on top, pure white
 * sclera on the outer side, a deep pupil over a natural iris, a pure-white top-left catchlight and
 * a soft lower gleam.
 */
export const SD_EYE_COLORS = {
  white: '#ffffff',
  softWhite: '#e3e9f2',
  pupil: '#1c1624',
  lash: '#1a1420',
  catchlight: '#ffffff',
} as const;

/** Warm mouth tones (never a black line on the face). */
export const SD_MOUTH_COLORS = {
  inside: '#7a2a30',
  teeth: '#f6e2cc',
} as const;

function parseHex(hex: string): [number, number, number] {
  const v = Number.parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function toHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${((c(r) << 16) | (c(g) << 8) | c(b)).toString(16).padStart(6, '0')}`;
}

/** Linear mix of two #rrggbb colours (t = share of `b`). */
export function mixSdArtHex(a: string, b: string, t: number): string {
  const pa = parseHex(a);
  const pb = parseHex(b);
  return toHex(pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t, pa[2] + (pb[2] - pa[2]) * t);
}

function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/** Warm rose-terracotta lip tone that sits on the skin ramp (2~3px mouths, no dark dot). */
export function resolveSdLipTone(skin: SdArtRamp): string {
  return mixSdArtHex(skin.sh, luminance(skin.base) < 0.22 ? '#b0504a' : '#c2574f', 0.6);
}

/** Soft peach cheek blush used by the `gentle` eye style (and joyful faces). */
export function resolveSdBlushTone(skin: SdArtRamp): string {
  return mixSdArtHex(skin.base, '#e47a78', 0.25);
}

/** Brow / lash-adjacent tone derived from the hair ramp (light hair gets a darker brow). */
export function resolveSdBrowTone(hair: SdArtRamp): string {
  return luminance(hair.base) > 0.55 ? mixSdArtHex(hair.sh, '#000000', 0.28) : mixSdArtHex(hair.sh, SD_ART_OUTLINE, 0.35);
}
