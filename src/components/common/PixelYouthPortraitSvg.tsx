import { useMemo } from 'react';
import { resolvePlayerAppearance } from '../../engine/playerAppearanceEngine';
import {
  SD_HAIR_RAMPS,
  SD_IRIS_TONES,
  SD_SKIN_RAMPS,
  resolveSdLipTone,
} from '../../engine/sdArtDna';
import {
  SdPixelBuffer,
  paintSdBust,
  paintSdHead,
  paintSdHeadBehind,
  sdPlayerHeadPalette,
  sdRampFromBase,
  type SdHeadSpec,
} from '../../engine/sdChibiArt';
import type { PlayerAppearance, PlayerHairStyleId } from '../../types/appearance';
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
  /** v12.38.0: the same appearance-DB look the clubhouse / pitch sprite of this youth uses. */
  appearance: PlayerAppearance;
}

const YOUTH_EXPRESSIONS: readonly YouthExpressionId[] = [
  'focused',
  'bright_smile',
  'fierce_intense',
  'calm_composed',
];

/** Portrait-family label for each appearance-DB hairstyle (kept for banner / legacy callers). */
const YOUTH_HAIR_FAMILY: Readonly<Record<PlayerHairStyleId, YouthHairStyleId>> = {
  short_neat: 'textured_crop',
  two_block: 'curtain_part',
  parted: 'side_sweep',
  spiky: 'spiky_quiff',
  curly: 'curly_top',
  afro: 'curly_top',
  buzz: 'buzz_fade',
  fade_top: 'buzz_fade',
  bald: 'buzz_fade',
  braids: 'dreads_short',
  dreads: 'dreads_short',
  long_flow: 'headband_flow',
  ponytail: 'headband_flow',
  swept_back: 'side_sweep',
};

/** Academy prospects are 17-19 when they appear; the age only gates facial hair. */
const DEFAULT_YOUTH_AGE = 18;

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
 * Resolves 100% deterministic visual traits for a homegrown youth prospect. Skin,
 * hair, eyes and facial hair come from `resolvePlayerAppearance` (the same source as
 * the clubhouse NPC and pitch sprite), so a youth looks identical academy → pitch.
 */
export function resolveYouthPortraitTraits(
  playerId: string,
  nationalityCode?: string,
  position: Position = 'MF',
  age: number = DEFAULT_YOUTH_AGE,
): YouthPortraitTraits {
  const rawCode = (nationalityCode ?? 'GB').toUpperCase();
  const seed = hashString(`${playerId}::${rawCode}`);
  const appearance = resolvePlayerAppearance({
    id: playerId,
    nationalityCode: nationalityCode ?? 'GB',
    position,
    age,
  });
  const skin = SD_SKIN_RAMPS[appearance.skin] ?? SD_SKIN_RAMPS[2];
  const hair = SD_HAIR_RAMPS[appearance.hairColor] ?? SD_HAIR_RAMPS.black;
  const iris = SD_IRIS_TONES[appearance.hairColor] ?? SD_IRIS_TONES.black;

  const expression =
    YOUTH_EXPRESSIONS[pickFromSeed(seed, 4, YOUTH_EXPRESSIONS.length)] ?? 'focused';
  const gkKitVariant = pickFromSeed(seed, 6, 2) === 0 ? 'gold' : 'cyan';
  const accentRoll = pickFromSeed(seed, 7, 3);
  const jerseyAccent =
    accentRoll === 0
      ? 'v_collar'
      : accentRoll === 1
        ? 'shoulder_stripe'
        : 'chest_band';

  return {
    skin: {
      base: skin.base,
      shadow: skin.sh,
      highlight: skin.hi,
      mouth: resolveSdLipTone(skin),
    },
    hair: { base: hair.base, shadow: hair.sh, highlight: hair.hi },
    hairStyle: YOUTH_HAIR_FAMILY[appearance.hairStyle] ?? 'textured_crop',
    expression,
    irisColor: iris.iris,
    gkKitVariant,
    jerseyAccent,
    appearance,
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

  const { appearance, expression, gkKitVariant, jerseyAccent } = traits;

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
  const kitTrim = position === 'GK' ? '#0f172a' : guarded.trim;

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

  // Soft ambient studio back-glow behind the head and shoulders
  const glowColor = isBreakthrough ? '#273124' : '#13253e';
  rect(5, 8, 18, 14, glowColor);
  rect(7, 6, 14, 2, glowColor);

  // Breakthrough subtle rising pixel aura particles behind portrait
  if (isBreakthrough) {
    px(4, 15, '#fbbf24');
    px(23, 14, '#34d399');
    px(3, 19, '#34d399');
    px(24, 18, '#fde68a');
  }

  // =========================================================================
  // 2) SHARED SD BUST — same head, eyes, hair and skin ramps as the clubhouse sprite
  // =========================================================================
  const pal = sdPlayerHeadPalette(appearance.skin, appearance.hairColor);
  const head: SdHeadSpec = {
    view: 'front',
    hair: appearance.hairStyle,
    eye: appearance.eyeStyle,
    beard: appearance.beardStyle ?? 'none',
    pal,
  };
  const kitRamp = sdRampFromBase(kitPrimary);
  const fig = new SdPixelBuffer(W, H);
  const ox = 6;
  const oy = 4;
  const chinY = oy + 13;
  paintSdHeadBehind(fig, ox, oy, head);
  paintSdBust(fig, ox + 7, chinY, H - 1, {
    torso: 'jersey',
    legs: 'kit',
    shoes: 'boot',
    female: false,
    skin: pal.skin,
    top: kitRamp,
    inner: kitTrim,
    accent: kitTrim,
    bottom: kitRamp,
    shoe: kitRamp,
    shortSleeve: true,
  });
  // Jersey pattern detail
  if (jerseyAccent === 'shoulder_stripe') {
    for (let x = 4; x <= 6; x += 1) fig.set(x, chinY + 5 - (x - 4), kitTrim);
    for (let x = 21; x <= 23; x += 1) fig.set(x, chinY + 3 + (x - 21), kitTrim);
  } else if (jerseyAccent === 'chest_band') {
    for (let x = 5; x <= 22; x += 1) if (fig.get(x, chinY + 7)) fig.set(x, chinY + 7, kitTrim);
  }
  paintSdHead(fig, ox, oy, head);
  // Expression: a brighter smile or a set jaw on top of the shared face
  if (expression === 'bright_smile') {
    fig.set(ox + 6, oy + 10, pal.lip);
    fig.set(ox + 9, oy + 10, pal.lip);
  } else if (expression === 'fierce_intense') {
    fig.set(ox + 3, oy + 5, pal.brow);
    fig.set(ox + 12, oy + 5, pal.brow);
  }
  fig.outline('#11131d');
  for (const r of fig.toRuns()) rect(r.x, r.y, r.w, 1, r.fill);

  // =========================================================================
  // 3) CRISP PIXEL FRAME BORDER & SUPERNOVA BREAKTHROUGH CORNERS
  // =========================================================================
  if (isBreakthrough) {
    // Warm gold outer hairline corners + emerald inner spark accents
    const gold = '#fbbf24';
    const goldHi = '#fef08a';
    const em = '#34d399';
    rect(0, 0, 6, 1, gold);
    rect(0, 0, 1, 6, gold);
    px(0, 0, goldHi);
    px(1, 1, em);
    rect(22, 0, 6, 1, gold);
    rect(27, 0, 1, 6, gold);
    px(27, 0, goldHi);
    px(26, 1, em);
    rect(0, 27, 6, 1, gold);
    rect(0, 22, 1, 6, gold);
    px(0, 27, goldHi);
    px(1, 26, em);
    rect(22, 27, 6, 1, gold);
    rect(27, 22, 1, 6, gold);
    px(27, 27, goldHi);
    px(26, 26, em);

    // Subtle twinkling 1px pixel cross spark in upper-right sky
    px(24, 4, goldHi);
    px(24, 3, gold);
    px(24, 5, gold);
    px(23, 4, gold);
    px(25, 4, gold);
    px(3, 5, em);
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
  /** Player age (only gates facial hair, like the clubhouse sprite). Defaults to 18. */
  age?: number;
  clubPrimaryColor?: string;
  clubSecondaryColor?: string;
  isBreakthrough?: boolean;
  /** Integer display size in CSS px (default 56 = exact 2x of 28x28 native grid) */
  size?: 48 | 56;
  className?: string;
}

/**
 * Deterministic 1px native-grid (28x28, crispEdges) pixel bust portrait for each
 * Youth Academy prospect, painted with the shared SD chibi head (sdChibiArt) from
 * the player's appearance-DB look, with a contrast-guarded club / GK kit and an
 * optional breakthrough frame.
 */
export function PixelYouthPortraitSvg({
  playerId,
  nationalityCode,
  position,
  age = DEFAULT_YOUTH_AGE,
  clubPrimaryColor = '#10b981',
  clubSecondaryColor = '#f8fafc',
  isBreakthrough = false,
  size = 56,
  className = '',
}: PixelYouthPortraitSvgProps) {
  const rects = useMemo(() => {
    const traits = resolveYouthPortraitTraits(playerId, nationalityCode, position, age);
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
    age,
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
