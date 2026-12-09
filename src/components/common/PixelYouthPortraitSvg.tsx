import { useMemo } from 'react';
import type { Position } from '../../types/player';
import { guardClubKitContrast } from './PixelManagerAvatar';

export type YouthHairStyleId =
  | 'textured_crop'
  | 'curtain_part'
  | 'curly_top'
  | 'buzz_fade'
  | 'spiky_quiff'
  | 'side_sweep'
  | 'dreads_short'
  | 'headband_flow';

export type YouthExpressionId =
  | 'focused'
  | 'bright_smile'
  | 'fierce_intense'
  | 'calm_composed';

export interface YouthSkinPalette {
  base: string;
  shadow: string;
  highlight: string;
  mouth: string;
}

export interface YouthHairPalette {
  base: string;
  shadow: string;
  highlight: string;
}

export interface YouthPortraitTraits {
  skin: YouthSkinPalette;
  hair: YouthHairPalette;
  hairStyle: YouthHairStyleId;
  expression: YouthExpressionId;
  irisColor: string;
  gkKitVariant: 'gold' | 'cyan';
  jerseyAccent: 'v_collar' | 'shoulder_stripe' | 'chest_band';
}

const YOUTH_SKIN_PALETTES: readonly YouthSkinPalette[] = [
  { base: '#fce0cc', shadow: '#dda98b', highlight: '#fff2e8', mouth: '#b57468' }, // 0: fair
  { base: '#f4c8a6', shadow: '#cf9770', highlight: '#ffe2c9', mouth: '#a86b5e' }, // 1: natural
  { base: '#e2ab80', shadow: '#b87d52', highlight: '#f2c39e', mouth: '#965c4f' }, // 2: warm olive
  { base: '#be8055', shadow: '#8f5630', highlight: '#d49a70', mouth: '#7d483c' }, // 3: tan bronze
  { base: '#875234', shadow: '#5e341d', highlight: '#a36b4b', mouth: '#5e3428' }, // 4: deep
];

const YOUTH_HAIR_PALETTES: readonly YouthHairPalette[] = [
  { base: '#1b202b', shadow: '#0e1118', highlight: '#3a4357' }, // 0: jet black
  { base: '#3b281f', shadow: '#221610', highlight: '#5e4234' }, // 1: espresso brown
  { base: '#69442b', shadow: '#442a19', highlight: '#8e6243' }, // 2: warm chestnut
  { base: '#c9973b', shadow: '#966b20', highlight: '#ebd07c' }, // 3: golden blonde
  { base: '#8a3d2a', shadow: '#5c2417', highlight: '#b85c44' }, // 4: copper auburn
  { base: '#554d48', shadow: '#36302d', highlight: '#7d736c' }, // 5: ash brown
  { base: '#d9c598', shadow: '#a69163', highlight: '#f5ebd1' }, // 6: sandy platinum
];

const YOUTH_HAIR_STYLES: readonly YouthHairStyleId[] = [
  'textured_crop',
  'curtain_part',
  'curly_top',
  'buzz_fade',
  'spiky_quiff',
  'side_sweep',
  'dreads_short',
  'headband_flow',
];

const YOUTH_EXPRESSIONS: readonly YouthExpressionId[] = [
  'focused',
  'bright_smile',
  'fierce_intense',
  'calm_composed',
];

const IRIS_COLORS = ['#181c28', '#30231c', '#233b56', '#33422b'] as const;

const EAST_ASIAN_CODES = new Set(['KR', 'JP', 'CN']);
const AFRICAN_CODES = new Set([
  'NG', 'GH', 'SN', 'CI', 'CM', 'ML', 'GN', 'BF', 'CD', 'KE', 'ZA', 'TG', 'BJ', 'GA',
]);
const NORDIC_NORTH_EURO_CODES = new Set([
  'NO', 'SE', 'DK', 'FI', 'IS', 'DE', 'NL', 'GB', 'EN', 'SC', 'IE', 'PL', 'AT', 'CZ', 'BE', 'CH',
]);
const SOUTH_EURO_LATAM_CODES = new Set([
  'ES', 'IT', 'PT', 'FR', 'AR', 'BR', 'UY', 'CO', 'CL', 'MX', 'EC', 'PE', 'PY', 'HR', 'RS', 'GR', 'TR', 'MA', 'DZ', 'EG', 'TN',
]);

/** Deterministic 32-bit FNV-1a hash */
function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic mix helper so different traits never correlate awkwardly (strictly unsigned 32-bit) */
function pickFromSeed(seed: number, salt: number, mod: number): number {
  let x = (seed ^ Math.imul(salt + 1, 2654435761)) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  x = Math.imul(x, 2246822507) >>> 0;
  x = (x ^ (x >>> 13)) >>> 0;
  return (x >>> 0) % mod;
}

/**
 * Resolves 100% deterministic visual traits for a homegrown youth prospect from
 * `playerId` and `nationalityCode` so card portraits and pitch sprites match seamlessly.
 */
export function resolveYouthPortraitTraits(
  playerId: string,
  nationalityCode?: string,
): YouthPortraitTraits {
  const rawCode = (nationalityCode ?? 'GB').toUpperCase();
  const baseCode = rawCode.split('-')[0] || 'GB';
  const seed = hashString(`${playerId}::${rawCode}`);

  // Region-weighted natural skin & hair selection with healthy variety
  let skinPool: readonly number[] = [0, 1, 2, 3, 4];
  let hairPool: readonly number[] = [0, 1, 2, 3, 4, 5, 6];

  if (EAST_ASIAN_CODES.has(baseCode)) {
    skinPool = [0, 1, 1, 2];
    hairPool = [0, 0, 1, 1, 5];
  } else if (AFRICAN_CODES.has(baseCode)) {
    skinPool = [3, 4, 4, 4];
    hairPool = [0, 0, 0, 1];
  } else if (NORDIC_NORTH_EURO_CODES.has(baseCode)) {
    skinPool = [0, 0, 1, 1, 2, 3];
    hairPool = [1, 2, 3, 3, 4, 5, 6];
  } else if (SOUTH_EURO_LATAM_CODES.has(baseCode)) {
    skinPool = [1, 1, 2, 2, 3, 4];
    hairPool = [0, 1, 1, 2, 2, 5, 6];
  }

  const skinIdx = skinPool[pickFromSeed(seed, 1, skinPool.length)] ?? 1;
  const hairIdx = hairPool[pickFromSeed(seed, 2, hairPool.length)] ?? 0;
  const hairStyle =
    YOUTH_HAIR_STYLES[pickFromSeed(seed, 3, YOUTH_HAIR_STYLES.length)] ??
    'textured_crop';
  const expression =
    YOUTH_EXPRESSIONS[pickFromSeed(seed, 4, YOUTH_EXPRESSIONS.length)] ??
    'focused';
  const irisColor =
    IRIS_COLORS[pickFromSeed(seed, 5, IRIS_COLORS.length)] ?? '#181c28';
  const gkKitVariant = pickFromSeed(seed, 6, 2) === 0 ? 'gold' : 'cyan';
  const accentRoll = pickFromSeed(seed, 7, 3);
  const jerseyAccent =
    accentRoll === 0
      ? 'v_collar'
      : accentRoll === 1
        ? 'shoulder_stripe'
        : 'chest_band';

  return {
    skin: YOUTH_SKIN_PALETTES[skinIdx] ?? YOUTH_SKIN_PALETTES[1],
    hair: YOUTH_HAIR_PALETTES[hairIdx] ?? YOUTH_HAIR_PALETTES[0],
    hairStyle,
    expression,
    irisColor,
    gkKitVariant,
    jerseyAccent,
  };
}

interface PixelRect {
  x: number;
  y: number;
  w: number;
  fill: string;
}

/** Builds a crisp 28x28 native-grid pixel portrait packed into horizontal runs. */
function buildYouthPortraitRects({
  traits,
  position,
  clubPrimaryColor,
  clubSecondaryColor,
  isBreakthrough,
}: {
  traits: YouthPortraitTraits;
  position: Position;
  clubPrimaryColor: string;
  clubSecondaryColor: string;
  isBreakthrough: boolean;
}): PixelRect[] {
  const W = 28;
  const H = 28;
  const O = '#11131d'; // Crisp 1px dark outline
  const pixels: (string | null)[][] = Array.from({ length: H }, () =>
    Array<string | null>(W).fill(null),
  );

  const px = (x: number, y: number, color: string) => {
    if (x >= 0 && x < W && y >= 0 && y < H) {
      pixels[y][x] = color;
    }
  };

  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    for (let dy = 0; dy < h; dy += 1) {
      for (let dx = 0; dx < w; dx += 1) {
        px(x + dx, y + dy, color);
      }
    }
  };

  const { skin, hair, hairStyle, expression, irisColor, gkKitVariant, jerseyAccent } =
    traits;

  // Resolve contrast-guarded club kit (or dedicated GK kit)
  const safePrimary = clubPrimaryColor || '#10b981';
  const safeSecondary = clubSecondaryColor || '#f8fafc';
  const guarded = guardClubKitContrast(safePrimary, safeSecondary);
  const kitPrimary =
    position === 'GK'
      ? gkKitVariant === 'gold'
        ? '#eab308'
        : '#06b6d4'
      : guarded.primary;
  const kitTrim =
    position === 'GK'
      ? '#0f172a'
      : guarded.trim;
  const kitShade =
    position === 'GK'
      ? gkKitVariant === 'gold'
        ? '#a16207'
        : '#0e7490'
      : guarded.shade;
  const kitHighlight =
    position === 'GK'
      ? gkKitVariant === 'gold'
        ? '#fef08a'
        : '#a5f3fc'
      : guarded.highlight;

  // =========================================================================
  // 1) DARK NAVY SCOUTING STUDIO BACKDROP + BAYER DITHERING
  // =========================================================================
  const bgTop = isBreakthrough ? '#12131d' : '#080e1a';
  const bgMid = isBreakthrough ? '#161b26' : '#0b1424';
  const bgBot = isBreakthrough ? '#142229' : '#0f1c30';

  rect(0, 0, W, 10, bgTop);
  rect(0, 10, W, 9, bgMid);
  rect(0, 19, W, 9, bgBot);

  // Subtle 1px ordered dither seams
  for (let x = 0; x < W; x += 2) {
    px(x, 9, bgMid);
    px(x + 1, 10, bgTop);
    px(x, 18, bgBot);
    px(x + 1, 19, bgMid);
  }

  // Soft ambient studio back-glow behind upper shoulders
  const glowColor = isBreakthrough ? '#273124' : '#13253e';
  rect(7, 13, 14, 9, glowColor);
  rect(9, 11, 10, 2, glowColor);

  // Breakthrough subtle rising pixel aura particles behind portrait
  if (isBreakthrough) {
    px(4, 15, '#fbbf24');
    px(23, 14, '#34d399');
    px(5, 19, '#34d399');
    px(22, 18, '#fde68a');
  }

  // =========================================================================
  // 2) SHOULDERS & CONTRAST-GUARDED CLUB JERSEY (y = 19..27)
  // =========================================================================
  // Outer 1px dark silhouette outline
  rect(7, 19, 14, 2, O);
  rect(5, 20, 18, 2, O);
  rect(4, 21, 20, 2, O);
  rect(3, 23, 22, 5, O);

  // Main jersey fill
  rect(6, 21, 16, 7, kitPrimary);
  rect(4, 23, 20, 5, kitPrimary);

  // Side shoulder volume shading & subtle top-shoulder highlight
  rect(4, 24, 2, 4, kitShade);
  rect(22, 24, 2, 4, kitShade);
  rect(6, 21, 3, 1, kitHighlight);
  rect(19, 21, 3, 1, kitHighlight);

  // Jersey pattern detail
  if (jerseyAccent === 'shoulder_stripe') {
    rect(5, 22, 2, 1, kitTrim);
    rect(21, 22, 2, 1, kitTrim);
    rect(4, 23, 2, 1, kitTrim);
    rect(22, 23, 2, 1, kitTrim);
  } else if (jerseyAccent === 'chest_band') {
    rect(6, 25, 16, 2, kitTrim);
    rect(6, 25, 16, 1, kitHighlight);
  } else {
    // Sleek vertical piping beside collar
    rect(9, 22, 1, 6, kitShade);
    rect(18, 22, 1, 6, kitShade);
  }

  // Crisp V-neck collar trim
  rect(10, 20, 8, 2, kitTrim);
  rect(11, 22, 6, 1, kitTrim);
  rect(12, 23, 4, 1, kitTrim);
  px(13, 24, kitTrim);
  px(14, 24, kitTrim);

  // Mini 2x2 pixel club crest on left chest
  rect(17, 23, 2, 2, O);
  px(17, 23, kitTrim);
  px(18, 24, '#fbbf24');

  // Neck
  rect(11, 18, 6, 4, skin.base);
  rect(11, 18, 6, 2, skin.shadow); // subtle chin cast shadow
  px(10, 19, O);
  px(17, 19, O);
  px(10, 20, O);
  px(17, 20, O);

  // =========================================================================
  // 3) HEAD, EARS & CLEAN YOUTHFUL FACE (x = 8..19, y = 7..18)
  // =========================================================================
  // Ears
  rect(7, 12, 1, 3, skin.base);
  px(7, 14, skin.shadow);
  px(6, 12, O);
  px(6, 13, O);
  px(6, 14, O);
  px(7, 15, O);

  rect(20, 12, 1, 3, skin.base);
  px(20, 14, skin.shadow);
  px(21, 12, O);
  px(21, 13, O);
  px(21, 14, O);
  px(20, 15, O);

  // Face contour
  rect(9, 7, 10, 10, skin.base);
  rect(8, 9, 12, 7, skin.base);
  rect(10, 17, 8, 1, skin.base);

  // Subtle lighting planes (forehead, nose bridge, outer jaw shade)
  rect(11, 9, 6, 1, skin.highlight);
  px(13, 14, skin.highlight);
  px(9, 16, skin.shadow);
  px(18, 16, skin.shadow);
  px(10, 17, skin.shadow);
  px(17, 17, skin.shadow);

  // Clean 1px jawline outline
  rect(10, 18, 8, 1, O);
  px(9, 17, O);
  px(18, 17, O);
  px(8, 16, O);
  px(19, 16, O);
  px(7, 15, O);
  px(20, 15, O);

  // =========================================================================
  // 4) EYES, BROWS & EXPRESSIVE YOUTH COUNTENANCE
  // =========================================================================
  // Eyes (2x2 crisp pixel eyes with white catchlight)
  px(10, 13, '#ffffff');
  px(10, 14, '#dbe4ee');
  px(11, 13, O);
  px(11, 14, irisColor);

  px(17, 13, '#ffffff');
  px(17, 14, '#dbe4ee');
  px(16, 13, O);
  px(16, 14, irisColor);

  if (expression === 'focused') {
    rect(9, 11, 3, 1, O);
    rect(16, 11, 3, 1, O);
    rect(13, 16, 2, 1, skin.mouth);
  } else if (expression === 'bright_smile') {
    rect(10, 11, 2, 1, O);
    px(9, 12, O);
    rect(16, 11, 2, 1, O);
    px(18, 12, O);
    rect(12, 16, 4, 1, skin.mouth);
    px(13, 16, '#f8fafc');
    px(14, 16, '#f8fafc');
  } else if (expression === 'fierce_intense') {
    px(9, 11, O);
    px(10, 11, O);
    px(11, 12, O);
    px(16, 12, O);
    px(17, 11, O);
    px(18, 11, O);
    rect(12, 16, 4, 1, skin.mouth);
  } else {
    // calm_composed
    rect(9, 11, 3, 1, hair.shadow);
    rect(16, 11, 3, 1, hair.shadow);
    px(13, 16, skin.mouth);
    px(14, 16, skin.mouth);
    px(15, 15, skin.shadow);
  }

  // =========================================================================
  // 5) 8 DISTINCT YOUTH FOOTBALLER HAIRSTYLES (CRISP 1PX OUTLINE)
  // =========================================================================
  if (hairStyle === 'textured_crop') {
    rect(8, 4, 12, 5, hair.base);
    rect(7, 6, 14, 4, hair.base);
    rect(9, 5, 4, 2, hair.highlight);
    rect(15, 5, 3, 1, hair.highlight);
    rect(8, 8, 12, 1, hair.shadow);
    // Textured choppy fringe teeth
    px(9, 9, hair.base);
    px(11, 9, hair.base);
    px(12, 9, hair.shadow);
    px(14, 9, hair.base);
    px(16, 9, hair.base);
    px(18, 9, hair.shadow);
    // Tapered sides
    rect(7, 9, 1, 3, hair.shadow);
    rect(20, 9, 1, 3, hair.shadow);
    // Outline
    rect(9, 3, 10, 1, O);
    px(8, 4, O);
    px(19, 4, O);
    px(7, 5, O);
    px(20, 5, O);
    rect(6, 6, 1, 5, O);
    rect(21, 6, 1, 5, O);
  } else if (hairStyle === 'curtain_part') {
    rect(8, 4, 12, 5, hair.base);
    rect(7, 6, 14, 5, hair.base);
    rect(9, 5, 4, 2, hair.highlight);
    rect(15, 5, 4, 2, hair.highlight);
    // 6:4 middle curtain parting gap showing forehead
    rect(13, 7, 2, 3, skin.base);
    px(14, 6, hair.shadow);
    // Sweeping curtain bangs framing temples
    rect(8, 9, 5, 2, hair.base);
    rect(15, 9, 5, 2, hair.base);
    rect(7, 10, 2, 3, hair.shadow);
    rect(19, 10, 2, 3, hair.shadow);
    // Outline
    rect(9, 3, 10, 1, O);
    px(8, 4, O);
    px(19, 4, O);
    px(7, 5, O);
    px(20, 5, O);
    rect(6, 6, 1, 6, O);
    rect(21, 6, 1, 6, O);
  } else if (hairStyle === 'curly_top') {
    // Voluminous curly cloud crown with clean faded temples
    rect(8, 3, 12, 6, hair.base);
    rect(7, 5, 14, 4, hair.base);
    // Curly texture clusters
    px(9, 4, hair.highlight);
    px(10, 4, hair.highlight);
    px(13, 3, hair.highlight);
    px(16, 4, hair.highlight);
    px(17, 5, hair.highlight);
    px(11, 6, hair.shadow);
    px(14, 5, hair.shadow);
    px(16, 7, hair.shadow);
    px(9, 7, hair.shadow);
    // Rounded bumpy fringe
    rect(8, 8, 3, 2, hair.base);
    rect(12, 8, 4, 2, hair.base);
    rect(17, 8, 3, 2, hair.base);
    // Fade temples
    rect(7, 9, 1, 2, hair.shadow);
    rect(20, 9, 1, 2, hair.shadow);
    // Bumpy silhouette outline
    rect(9, 2, 4, 1, O);
    rect(14, 2, 5, 1, O);
    px(8, 3, O);
    px(19, 3, O);
    px(7, 4, O);
    px(20, 4, O);
    rect(6, 5, 1, 5, O);
    rect(21, 5, 1, 5, O);
  } else if (hairStyle === 'buzz_fade') {
    // Clean athletic buzz cut with sharp hairline
    rect(9, 5, 10, 4, hair.base);
    rect(8, 7, 12, 2, hair.base);
    rect(10, 6, 5, 1, hair.highlight);
    rect(8, 8, 12, 1, hair.shadow);
    // Crisp faded sideburns
    rect(8, 9, 1, 3, hair.shadow);
    rect(19, 9, 1, 3, hair.shadow);
    // Outline
    rect(9, 4, 10, 1, O);
    px(8, 5, O);
    px(19, 5, O);
    px(7, 6, O);
    px(20, 6, O);
    rect(7, 7, 1, 4, O);
    rect(20, 7, 1, 4, O);
  } else if (hairStyle === 'spiky_quiff') {
    // Energetic swept-up front quiff spikes
    rect(8, 4, 12, 5, hair.base);
    rect(7, 6, 14, 3, hair.base);
    // Upward spike peaks
    rect(10, 2, 2, 2, hair.base);
    rect(13, 2, 3, 2, hair.base);
    rect(17, 3, 2, 2, hair.base);
    px(11, 3, hair.highlight);
    px(14, 3, hair.highlight);
    px(15, 4, hair.highlight);
    rect(8, 8, 12, 1, hair.shadow);
    rect(7, 9, 1, 3, hair.shadow);
    rect(20, 9, 1, 3, hair.shadow);
    // Outline
    rect(10, 1, 2, 1, O);
    rect(13, 1, 3, 1, O);
    px(9, 2, O);
    px(12, 2, O);
    px(16, 2, O);
    rect(17, 2, 2, 1, O);
    px(8, 3, O);
    px(19, 3, O);
    px(7, 4, O);
    px(20, 4, O);
    rect(6, 5, 1, 5, O);
    rect(21, 5, 1, 5, O);
  } else if (hairStyle === 'side_sweep') {
    // Sleek angled side-swept wonderkid hair
    rect(8, 4, 12, 5, hair.base);
    rect(7, 6, 14, 4, hair.base);
    rect(9, 5, 8, 2, hair.highlight);
    // Diagonal sweep toward left side
    rect(8, 8, 9, 2, hair.base);
    rect(8, 10, 4, 1, hair.shadow);
    rect(17, 8, 3, 1, hair.shadow);
    rect(7, 9, 1, 3, hair.shadow);
    rect(20, 9, 1, 3, hair.shadow);
    // Outline
    rect(9, 3, 10, 1, O);
    px(8, 4, O);
    px(19, 4, O);
    px(7, 5, O);
    px(20, 5, O);
    rect(6, 6, 1, 5, O);
    rect(21, 6, 1, 5, O);
  } else if (hairStyle === 'dreads_short') {
    // Short athletic youth locs/dreads crown with tapered sides
    rect(8, 4, 12, 5, hair.shadow);
    // Distinct vertical dreadlock strands
    for (const dx of [8, 10, 12, 14, 16, 18]) {
      rect(dx, 3, 2, 6, hair.base);
      px(dx, 4, hair.highlight);
      px(dx + 1, 7, hair.shadow);
      px(dx, 9, hair.base);
    }
    rect(7, 6, 1, 5, hair.base);
    rect(20, 6, 1, 5, hair.base);
    // Outline
    rect(8, 2, 12, 1, O);
    px(7, 3, O);
    px(20, 3, O);
    rect(6, 4, 1, 7, O);
    rect(21, 4, 1, 7, O);
  } else {
    // 'headband_flow': Medium flowing locks pushed back by a sleek club-color athletic headband!
    rect(7, 3, 14, 6, hair.base);
    rect(6, 6, 16, 6, hair.base);
    rect(9, 4, 4, 2, hair.highlight);
    rect(15, 4, 4, 2, hair.highlight);
    // Flowing locks framing ears slightly
    rect(6, 10, 2, 4, hair.shadow);
    rect(20, 10, 2, 4, hair.shadow);
    // Athletic headband across forehead (club primary/trim!)
    rect(8, 8, 12, 1, O);
    rect(8, 7, 12, 1, kitTrim);
    px(13, 7, kitHighlight);
    px(14, 7, kitHighlight);
    // Outline
    rect(8, 2, 12, 1, O);
    px(7, 3, O);
    px(20, 3, O);
    px(6, 4, O);
    px(21, 4, O);
    rect(5, 5, 1, 8, O);
    rect(22, 5, 1, 8, O);
  }

  // =========================================================================
  // 6) CRISP PIXEL FRAME BORDER & SUPERNOVA BREAKTHROUGH CORNERS
  // =========================================================================
  if (isBreakthrough) {
    // Warm gold outer hairline corners + emerald inner spark accents
    const gold = '#fbbf24';
    const goldHi = '#fef08a';
    const em = '#34d399';
    // Top-left bracket
    rect(0, 0, 6, 1, gold);
    rect(0, 0, 1, 6, gold);
    px(0, 0, goldHi);
    px(1, 1, em);
    // Top-right bracket
    rect(22, 0, 6, 1, gold);
    rect(27, 0, 1, 6, gold);
    px(27, 0, goldHi);
    px(26, 1, em);
    // Bottom-left bracket
    rect(0, 27, 6, 1, gold);
    rect(0, 22, 1, 6, gold);
    px(0, 27, goldHi);
    px(1, 26, em);
    // Bottom-right bracket
    rect(22, 27, 6, 1, gold);
    rect(27, 22, 1, 6, gold);
    px(27, 27, goldHi);
    px(26, 26, em);

    // Subtle twinkling 1px pixel cross spark in upper-right sky
    px(23, 4, goldHi);
    px(23, 3, gold);
    px(23, 5, gold);
    px(22, 4, gold);
    px(24, 4, gold);
    // Secondary emerald micro-spark upper-left
    px(3, 5, em);
    px(4, 4, gold);
  } else {
    // Clean dark-navy scouting card corners with subtle emerald corner pixels
    const corner = '#1e324a';
    const accent = '#10b981';
    rect(0, 0, 4, 1, corner);
    rect(0, 0, 1, 4, corner);
    px(0, 0, accent);
    rect(24, 0, 4, 1, corner);
    rect(27, 0, 1, 4, corner);
    rect(0, 27, 4, 1, corner);
    rect(0, 24, 1, 4, corner);
    rect(24, 27, 4, 1, corner);
    rect(27, 24, 1, 4, corner);
    px(27, 27, accent);
  }

  // Run-length pack into crisp horizontal rects
  const rects: PixelRect[] = [];
  for (let y = 0; y < H; y += 1) {
    let x = 0;
    while (x < W) {
      const col = pixels[y][x];
      if (!col) {
        x += 1;
        continue;
      }
      let w = 1;
      while (x + w < W && pixels[y][x + w] === col) {
        w += 1;
      }
      rects.push({ x, y, w, fill: col });
      x += w;
    }
  }
  return rects;
}

export interface PixelYouthPortraitSvgProps {
  playerId: string;
  nationalityCode?: string;
  position: Position;
  clubPrimaryColor?: string;
  clubSecondaryColor?: string;
  isBreakthrough?: boolean;
  /** Integer display size in CSS px (default 56 = exact 2x of 28x28 native grid) */
  size?: 48 | 56;
  className?: string;
}

/**
 * Deterministic 1px native-grid (28x28, crispEdges) pixel bust portrait for
 * each Youth Academy prospect with 8 hairstyles, 7 hair shades, 5 skin tones,
 * 4 expressions, contrast-guarded club/GK kit, and optional breakthrough frame.
 */
export function PixelYouthPortraitSvg({
  playerId,
  nationalityCode,
  position,
  clubPrimaryColor = '#10b981',
  clubSecondaryColor = '#f8fafc',
  isBreakthrough = false,
  size = 56,
  className = '',
}: PixelYouthPortraitSvgProps) {
  const rects = useMemo(() => {
    const traits = resolveYouthPortraitTraits(playerId, nationalityCode);
    return buildYouthPortraitRects({
      traits,
      position,
      clubPrimaryColor,
      clubSecondaryColor,
      isBreakthrough,
    });
  }, [
    playerId,
    nationalityCode,
    position,
    clubPrimaryColor,
    clubSecondaryColor,
    isBreakthrough,
  ]);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      shapeRendering="crispEdges"
      className={`pixel-crisp block shrink-0 select-none ${className}`}
      aria-hidden="true"
    >
      {rects.map((r, idx) => (
        <rect
          key={idx}
          x={r.x}
          y={r.y}
          width={r.w}
          height={1}
          fill={r.fill}
        />
      ))}
    </svg>
  );
}
