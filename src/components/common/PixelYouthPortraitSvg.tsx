import { useMemo } from 'react';
import type { Position } from '../../types/player';
import { bakeClubhousePlayerFrameGrid } from '../../engine/pitchPixelSprites';
import { HERO_CELL } from '../../engine/pitchHeroSpriteRig';
import { resolvePlayerAppearance, type AppearanceInputPlayer } from '../../engine/playerAppearanceEngine';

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
 * Deterministic trait set from `playerId` and `nationalityCode`. No picture is drawn from it any more: the
 * portrait and the academy banner both use the prospect's own match look (resolvePlayerAppearance).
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

/** v15.2 the portrait's grid: the match art's own pixels, one of the 56 dots each; the backdrop is drawn in 2x2 dots */
const PORTRAIT_CELL = 56;
const BACKDROP_DOT = 2;

const YOUTH_BUST_CACHE = new Map<string, readonly (string | null)[]>();
const YOUTH_BUST_CACHE_MAX = 64;
/** A summary card may know only id, nation and position. Prospects are 15~18: no beard and no grey. */
const YOUTH_APPEARANCE_AGE = 17;

/**
 * A 56x56 bust cropped from the front walk frame - the exact head and kit the prospect has in matches and in
 * the clubhouse. The club's colours go in as they are: the sprite works out the keeper's shirt from them once.
 */
function resolveYouthRigBust(
  player: AppearanceInputPlayer,
  clubPrimaryColor: string,
  clubSecondaryColor: string,
): readonly (string | null)[] {
  const appearance = resolvePlayerAppearance(player);
  const look = `${appearance.height}${appearance.skin},${appearance.hairStyle},${appearance.hairColor},${appearance.eyeStyle},${appearance.beardStyle ?? 'none'}`;
  const key = `${player.id}|${look}|${player.position}|${clubPrimaryColor}|${clubSecondaryColor}`;
  const cached = YOUTH_BUST_CACHE.get(key);
  if (cached) return cached;
  const W = PORTRAIT_CELL;
  const H = PORTRAIT_CELL;
  const grid = bakeClubhousePlayerFrameGrid(
    {
      appearance,
      kitPrimary: clubPrimaryColor || '#10b981',
      kitSecondary: clubSecondaryColor || '#f8fafc',
      isGk: player.position === 'GK',
      playerId: player.id,
    },
    'front',
    0,
  );
  let top = -1;
  let minX = HERO_CELL;
  let maxX = -1;
  for (let y = 0; y < HERO_CELL; y += 1) {
    for (let x = 0; x < HERO_CELL; x += 1) {
      if (!grid.get(x, y)) continue;
      if (top < 0) top = y;
      if (y <= top + 27) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }
  }
  const out: (string | null)[] = Array.from({ length: W * H }, () => null);
  if (top >= 0) {
    const x0 = Math.round((minX + maxX + 1) / 2) - W / 2;
    const y0 = top - 5;
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const sx = x0 + x;
        const sy = y0 + y;
        if (sx < 0 || sy < 0 || sx >= HERO_CELL || sy >= HERO_CELL) continue;
        out[y * W + x] = grid.get(sx, sy);
      }
    }
  }
  if (YOUTH_BUST_CACHE.size >= YOUTH_BUST_CACHE_MAX) {
    const oldest = YOUTH_BUST_CACHE.keys().next().value;
    if (oldest !== undefined) YOUTH_BUST_CACHE.delete(oldest);
  }
  YOUTH_BUST_CACHE.set(key, out);
  return out;
}

/** Builds a crisp 56x56 pixel portrait packed into horizontal runs. */
function buildYouthPortraitRects({
  player,
  clubPrimaryColor,
  clubSecondaryColor,
  isBreakthrough,
}: {
  player: AppearanceInputPlayer;
  clubPrimaryColor: string;
  clubSecondaryColor: string;
  isBreakthrough: boolean;
}): PixelRect[] {
  // the backdrop's own 28x28 dots
  const W = PORTRAIT_CELL / BACKDROP_DOT;
  const pixels: (string | null)[][] = Array.from({ length: PORTRAIT_CELL }, () =>
    Array<string | null>(PORTRAIT_CELL).fill(null),
  );

  const px = (x: number, y: number, color: string) => {
    for (let dy = 0; dy < BACKDROP_DOT; dy += 1) {
      const row = pixels[y * BACKDROP_DOT + dy];
      if (!row) continue;
      for (let dx = 0; dx < BACKDROP_DOT; dx += 1) {
        const at = x * BACKDROP_DOT + dx;
        if (at >= 0 && at < PORTRAIT_CELL) row[at] = color;
      }
    }
  };

  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    for (let dy = 0; dy < h; dy += 1) {
      for (let dx = 0; dx < w; dx += 1) {
        px(x + dx, y + dy, color);
      }
    }
  };

  // =========================================================================
  // 1) NAVY SCOUTING STUDIO BACKDROP + BAYER DITHERING (light enough for dark hair and dark skin)
  // =========================================================================
  const bgTop = isBreakthrough ? '#2b2c3e' : '#1f3049';
  const bgMid = isBreakthrough ? '#333950' : '#273c59';
  const bgBot = isBreakthrough ? '#30505a' : '#2f4868';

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
  const glowColor = isBreakthrough ? '#5a5a3c' : '#3a5a80';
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
  // 2) THE PROSPECT: his real match / clubhouse head (same hair, skin, eyes and academy kit as on
  //    the pitch), cropped 1:1 from the front walk frame
  // =========================================================================
  const bust = resolveYouthRigBust(player, clubPrimaryColor, clubSecondaryColor);
  for (let y = 0; y < PORTRAIT_CELL; y += 1) {
    for (let x = 0; x < PORTRAIT_CELL; x += 1) {
      const c = bust[y * PORTRAIT_CELL + x];
      if (c) pixels[y][x] = c;
    }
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
    const corner = '#4a6a90';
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
  for (let y = 0; y < PORTRAIT_CELL; y += 1) {
    let x = 0;
    while (x < PORTRAIT_CELL) {
      const col = pixels[y][x];
      if (!col) {
        x += 1;
        continue;
      }
      let w = 1;
      while (x + w < PORTRAIT_CELL && pixels[y][x + w] === col) {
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
  /** the prospect himself: his age and main position shape a generated look as well */
  player?: AppearanceInputPlayer;
  nationalityCode?: string;
  position: Position;
  clubPrimaryColor?: string;
  clubSecondaryColor?: string;
  isBreakthrough?: boolean;
  /** CSS px: 56 shows one dot of the 56x56 picture per CSS pixel */
  size?: 56 | 84;
  className?: string;
}

/**
 * Deterministic pixel bust portrait (56x56 dots, crispEdges) for each Youth Academy prospect: the
 * head is the prospect's own match head (the same face, hair and academy kit as in matches and the
 * clubhouse) on the scouting backdrop with the breakthrough frame.
 */
export function PixelYouthPortraitSvg({
  playerId,
  player,
  nationalityCode,
  position,
  clubPrimaryColor = '#10b981',
  clubSecondaryColor = '#f8fafc',
  isBreakthrough = false,
  size = 56,
  className = '',
}: PixelYouthPortraitSvgProps) {
  const rects = useMemo(() => {
    return buildYouthPortraitRects({
      player: player ?? {
        id: playerId,
        nationalityCode: nationalityCode ?? '',
        position,
        age: YOUTH_APPEARANCE_AGE,
      },
      clubPrimaryColor,
      clubSecondaryColor,
      isBreakthrough,
    });
  }, [
    player,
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
      viewBox={`0 0 ${PORTRAIT_CELL} ${PORTRAIT_CELL}`}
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
