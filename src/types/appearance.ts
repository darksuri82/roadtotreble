/**
 * Pure Player Unique Appearance Schema & 3-Tone Pixel Art Palettes.
 * Shared by Clubhouse / Drill / Matchday Chibi Renderers and future 2D pitch sprites (Route B).
 */

export const PLAYER_HEIGHT_TIERS = ['S', 'M', 'L'] as const;
export type PlayerHeightTier = (typeof PLAYER_HEIGHT_TIERS)[number];

export const PLAYER_SKIN_TONES = [1, 2, 3, 4, 5, 6] as const;
export type PlayerSkinTone = (typeof PLAYER_SKIN_TONES)[number];

export const PLAYER_HAIR_STYLE_IDS = [
  'bald',
  'buzz',
  'short_neat',
  'two_block',
  'parted',
  'spiky',
  'curly',
  'afro',
  'braids',
  'dreads',
  'long_flow',
  'ponytail',
  'fade_top',
  'swept_back',
  // v12.73 hairstyle types: curly high-top on a fade, man bun on an undercut, headband
  'curly_top',
  'man_bun',
  'headband',
] as const;
export type PlayerHairStyleId = (typeof PLAYER_HAIR_STYLE_IDS)[number];

export const PLAYER_HAIR_COLOR_IDS = [
  'black',
  'dark_brown',
  'light_brown',
  'blonde',
  'platinum',
  'ginger',
  'gray',
  'dyed_highlight',
] as const;
export type PlayerHairColorId = (typeof PLAYER_HAIR_COLOR_IDS)[number];

export const PLAYER_EYE_STYLE_IDS = [
  'normal',
  'sharp',
  'gentle',
  'narrow',
  'wide',
] as const;
export type PlayerEyeStyleId = (typeof PLAYER_EYE_STYLE_IDS)[number];

/** v12.34: facial hair, drawn on top of the face in every view. */
export const PLAYER_BEARD_STYLE_IDS = ['none', 'stubble', 'goatee', 'full_beard'] as const;
export type PlayerBeardStyleId = (typeof PLAYER_BEARD_STYLE_IDS)[number];

export interface PlayerAppearance {
  readonly height: PlayerHeightTier;
  readonly skin: PlayerSkinTone;
  readonly hairStyle: PlayerHairStyleId;
  readonly hairColor: PlayerHairColorId;
  readonly eyeStyle: PlayerEyeStyleId;
  /** v12.34 optional facial hair; absent means the resolver decides (curated map, then 'none'). */
  readonly beardStyle?: PlayerBeardStyleId;
}

export function makePlayerAppearance(
  height: PlayerHeightTier,
  skin: PlayerSkinTone,
  hairStyle: PlayerHairStyleId,
  hairColor: PlayerHairColorId,
  eyeStyle: PlayerEyeStyleId,
  beardStyle?: PlayerBeardStyleId,
): PlayerAppearance {
  if (beardStyle === undefined) return { height, skin, hairStyle, hairColor, eyeStyle };
  return { height, skin, hairStyle, hairColor, eyeStyle, beardStyle };
}

export const PLAYER_HEIGHT_SCALE: Readonly<Record<PlayerHeightTier, number>> = {
  S: 0.93,
  M: 1.0,
  L: 1.08,
};

export interface HeightPixelMetrics {
  readonly scale: number;
  readonly legH: number;
  readonly torsoH: number;
  readonly headTopY: number;
  readonly footToCrownPx: number;
}

/**
 * Integer-snapped chibi proportions inside the 28x40 sprite buffer
 * with foot contact anchored at y = 36 across all three tiers.
 * S = 28px tall (~0.933x), M = 30px tall (1.00x), L = 32px tall (~1.067x).
 */
export const PLAYER_HEIGHT_PIXEL_METRICS: Readonly<
  Record<PlayerHeightTier, HeightPixelMetrics>
> = {
  S: { scale: 0.93, legH: 5, torsoH: 7, headTopY: 9, footToCrownPx: 31 },
  M: { scale: 1.0, legH: 6, torsoH: 8, headTopY: 7, footToCrownPx: 34 },
  L: { scale: 1.08, legH: 7, torsoH: 9, headTopY: 5, footToCrownPx: 36 },
};

export interface SkinPalette {
  readonly base: string;
  readonly highlight: string;
  readonly shadow: string;
  readonly blush: string;
}

export const PLAYER_SKIN_PALETTES: Readonly<Record<PlayerSkinTone, SkinPalette>> = {
  1: {
    base: '#ffead9',
    highlight: '#fff8f0',
    shadow: '#e4b89f',
    blush: '#f7a4ad',
  },
  2: {
    base: '#f7d3b4',
    highlight: '#ffe9d4',
    shadow: '#d69b75',
    blush: '#ef9592',
  },
  3: {
    base: '#e6b083',
    highlight: '#f7cca4',
    shadow: '#be7d52',
    blush: '#de8078',
  },
  4: {
    base: '#c78658',
    highlight: '#e0a376',
    shadow: '#995a34',
    blush: '#c56a62',
  },
  5: {
    base: '#8f5434',
    highlight: '#af724f',
    shadow: '#63331b',
    blush: '#9e4e47',
  },
  6: {
    base: '#5f3722',
    highlight: '#7d4e35',
    shadow: '#3c1f11',
    blush: '#7d3c36',
  },
};

export interface HairColorPalette {
  readonly base: string;
  readonly highlight: string;
  readonly shadow: string;
  readonly isDyedTips?: boolean;
}

export const PLAYER_HAIR_COLOR_PALETTES: Readonly<
  Record<PlayerHairColorId, HairColorPalette>
> = {
  black: {
    base: '#1d212c',
    highlight: '#3d4559',
    shadow: '#0f1219',
  },
  dark_brown: {
    base: '#3f2b20',
    highlight: '#644737',
    shadow: '#251711',
  },
  light_brown: {
    base: '#7a5438',
    highlight: '#a27652',
    shadow: '#523622',
  },
  blonde: {
    base: '#d8a644',
    highlight: '#f5d27b',
    shadow: '#a47520',
  },
  platinum: {
    base: '#e5e7eb',
    highlight: '#ffffff',
    shadow: '#9ca3af',
  },
  ginger: {
    base: '#b8532a',
    highlight: '#df7b4a',
    shadow: '#803316',
  },
  gray: {
    base: '#94a3b8',
    highlight: '#cbd5e1',
    shadow: '#64748b',
  },
  dyed_highlight: {
    base: '#24222c',
    highlight: '#facc15',
    shadow: '#121118',
    isDyedTips: true,
  },
};
