import { PLAYER_APPEARANCE_MAP, PLAYER_BEARD_STYLE_MAP } from '../data/appearances';
import { HISTORICAL_PLAYER_LOOK_MAP } from '../data/appearances/historicalPlayers';
import { STORY_PLAYER_LOOK_MAP } from '../data/appearances/storyPlayers';
import {
  PLAYER_HAIR_COLOR_PALETTES,
  PLAYER_HEIGHT_PIXEL_METRICS,
  PLAYER_HEIGHT_SCALE,
  PLAYER_SKIN_PALETTES,
  type HairColorPalette,
  type HeightPixelMetrics,
  type PlayerAppearance,
  type PlayerBeardStyleId,
  type PlayerEyeStyleId,
  type PlayerHairColorId,
  type PlayerHairStyleId,
  type PlayerHeightTier,
  type PlayerSkinTone,
  type SkinPalette,
} from '../types/appearance';
import type { Player } from '../types/player';

export type AppearanceInputPlayer = Pick<
  Player,
  'id' | 'nationalityCode' | 'position'
> &
  Partial<Pick<Player, 'nationality' | 'mainPositions' | 'age'>>;

export interface PlayerAppearanceVisualTokens {
  readonly appearance: PlayerAppearance;
  readonly heightScale: number;
  readonly heightMetrics: HeightPixelMetrics;
  readonly skin: SkinPalette;
  readonly hair: HairColorPalette;
  /** v12.34 facial hair, always resolved ('none' when the appearance carries no beard). */
  readonly beardStyle: PlayerBeardStyleId;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickFrom<T>(pool: readonly T[], hash: number): T {
  return pool[hash % pool.length];
}

function normalizeNationalityCode(code: string | undefined): string {
  const clean = (code ?? '').trim().toUpperCase();
  if (clean.startsWith('GB')) return 'GB';
  return clean.slice(0, 2);
}

const EAST_ASIA = new Set(['KR', 'JP']);
const SOUTHEAST_ASIA = new Set(['TH', 'ID', 'MY', 'PH']);
const NORDIC = new Set(['NO', 'SE', 'DK', 'IS', 'FI']);
const SUB_SAHARAN_CARIBBEAN = new Set([
  'NG', 'GH', 'SN', 'CI', 'CM', 'ML', 'GN', 'BF', 'CD', 'CG', 'GA', 'ZM',
  'GM', 'AO', 'BI', 'BJ', 'CF', 'CV', 'GQ', 'GW', 'KM', 'MG', 'MR', 'MZ',
  'NE', 'SL', 'TG', 'TZ', 'JM', 'HT', 'SR',
]);
const NORTH_AFRICA_MIDDLE_EAST = new Set([
  'MA', 'DZ', 'TN', 'EG', 'SA', 'JO', 'UZ',
]);
const SOUTHERN_EUROPE = new Set(['ES', 'PT', 'IT', 'GR', 'TR', 'IL']);
const MULTICULTURAL_WEST = new Set([
  'FR', 'GB', 'NL', 'BE', 'US', 'CA', 'GP', 'MQ',
]);
const SOUTHERN_CONE = new Set(['AR', 'UY', 'CL']);
const TROPICAL_LATAM = new Set([
  'BR', 'CO', 'EC', 'VE', 'CR', 'MX', 'PE', 'PY',
]);

function resolvePositionHeight(player: AppearanceInputPlayer, h: number): PlayerHeightTier {
  const mainPos = (player.mainPositions?.[0] ?? player.position).toUpperCase();
  const roll = h % 100;

  if (mainPos === 'GK') {
    if (roll < 72) return 'L';
    if (roll < 98) return 'M';
    return 'S';
  }
  if (mainPos === 'CB') {
    if (roll < 65) return 'L';
    if (roll < 98) return 'M';
    return 'S';
  }
  if (mainPos === 'ST') {
    if (roll < 42) return 'L';
    if (roll < 88) return 'M';
    return 'S';
  }
  if (mainPos === 'CDM') {
    if (roll < 32) return 'L';
    if (roll < 86) return 'M';
    return 'S';
  }
  if (mainPos === 'CM' || mainPos === 'MF') {
    if (roll < 18) return 'L';
    if (roll < 78) return 'M';
    return 'S';
  }
  if (
    mainPos === 'LB' ||
    mainPos === 'RB' ||
    mainPos === 'LWB' ||
    mainPos === 'RWB' ||
    mainPos === 'DF'
  ) {
    if (roll < 15) return 'L';
    if (roll < 73) return 'M';
    return 'S';
  }
  // LW, RW, LM, RM, CAM, FW
  if (roll < 8) return 'L';
  if (roll < 60) return 'M';
  return 'S';
}

function resolveSkinToneByRegion(code: string, h: number): PlayerSkinTone {
  const roll = h % 100;
  if (EAST_ASIA.has(code)) {
    if (roll < 22) return 1;
    if (roll < 90) return 2;
    return 3;
  }
  if (SOUTHEAST_ASIA.has(code)) {
    if (roll < 15) return 2;
    if (roll < 80) return 3;
    return 4;
  }
  if (NORDIC.has(code)) {
    return roll < 86 ? 1 : 2;
  }
  if (SUB_SAHARAN_CARIBBEAN.has(code)) {
    if (roll < 14) return 4;
    if (roll < 66) return 5;
    return 6;
  }
  if (NORTH_AFRICA_MIDDLE_EAST.has(code)) {
    if (roll < 22) return 2;
    if (roll < 82) return 3;
    return 4;
  }
  if (SOUTHERN_EUROPE.has(code)) {
    if (roll < 15) return 1;
    if (roll < 84) return 2;
    return 3;
  }
  if (MULTICULTURAL_WEST.has(code)) {
    if (roll < 42) return 1;
    if (roll < 64) return 2;
    if (roll < 74) return 3;
    if (roll < 85) return 4;
    if (roll < 95) return 5;
    return 6;
  }
  if (SOUTHERN_CONE.has(code)) {
    if (roll < 24) return 1;
    if (roll < 80) return 2;
    return 3;
  }
  if (TROPICAL_LATAM.has(code)) {
    if (roll < 28) return 2;
    if (roll < 72) return 3;
    if (roll < 90) return 4;
    return 5;
  }
  // Central / Eastern Europe, Balkans, Oceania, fallback
  if (roll < 62) return 1;
  if (roll < 94) return 2;
  return 3;
}

function resolveHairColorByProfile(
  code: string,
  skin: PlayerSkinTone,
  age: number,
  h: number,
): PlayerHairColorId {
  if (age >= 35 && h % 7 === 0) {
    return 'gray';
  }
  if (skin >= 5) {
    return pickFrom<PlayerHairColorId>(
      ['black', 'black', 'black', 'black', 'dark_brown', 'dyed_highlight'],
      h,
    );
  }
  if (skin === 4) {
    return pickFrom<PlayerHairColorId>(
      ['black', 'black', 'dark_brown', 'dark_brown', 'dyed_highlight'],
      h,
    );
  }
  if (EAST_ASIA.has(code) || SOUTHEAST_ASIA.has(code)) {
    return pickFrom<PlayerHairColorId>(
      ['black', 'black', 'black', 'dark_brown'],
      h,
    );
  }
  if (NORTH_AFRICA_MIDDLE_EAST.has(code)) {
    return pickFrom<PlayerHairColorId>(
      ['black', 'black', 'dark_brown', 'dark_brown'],
      h,
    );
  }
  if (NORDIC.has(code)) {
    return pickFrom<PlayerHairColorId>(
      [
        'blonde',
        'blonde',
        'light_brown',
        'light_brown',
        'dark_brown',
        'platinum',
        'ginger',
      ],
      h,
    );
  }
  if (SOUTHERN_EUROPE.has(code) || SOUTHERN_CONE.has(code) || TROPICAL_LATAM.has(code)) {
    return pickFrom<PlayerHairColorId>(
      ['dark_brown', 'dark_brown', 'black', 'light_brown', 'blonde'],
      h,
    );
  }
  if (code === 'GB' || code === 'IE') {
    return pickFrom<PlayerHairColorId>(
      ['dark_brown', 'light_brown', 'light_brown', 'blonde', 'ginger', 'black'],
      h,
    );
  }
  return pickFrom<PlayerHairColorId>(
    ['dark_brown', 'light_brown', 'blonde', 'black', 'ginger'],
    h,
  );
}

function resolveHairStyleByProfile(
  code: string,
  skin: PlayerSkinTone,
  age: number,
  h: number,
): PlayerHairStyleId {
  if (age >= 35 && h % 7 === 1) {
    return 'bald';
  }
  // v12.73 the newer cuts go to a small share of generated players on their own hash bits,
  // so every other player keeps the hairstyle the earlier pools gave them
  if ((h >>> 11) % 10 === 0 && age < 35) {
    return skin >= 4
      ? pickFrom<PlayerHairStyleId>(['curly_top', 'curly_top', 'man_bun', 'headband'], h >>> 15)
      : pickFrom<PlayerHairStyleId>(['man_bun', 'headband', 'man_bun'], h >>> 15);
  }
  if (skin >= 5) {
    return pickFrom<PlayerHairStyleId>(
      ['fade_top', 'buzz', 'braids', 'dreads', 'curly', 'afro', 'bald'],
      h,
    );
  }
  if (skin === 4) {
    return pickFrom<PlayerHairStyleId>(
      ['fade_top', 'buzz', 'curly', 'braids', 'short_neat', 'spiky'],
      h,
    );
  }
  if (EAST_ASIA.has(code)) {
    return pickFrom<PlayerHairStyleId>(
      ['two_block', 'two_block', 'parted', 'short_neat', 'spiky', 'swept_back', 'buzz'],
      h,
    );
  }
  if (SOUTHEAST_ASIA.has(code)) {
    return pickFrom<PlayerHairStyleId>(
      ['two_block', 'short_neat', 'spiky', 'fade_top', 'parted'],
      h,
    );
  }
  if (NORTH_AFRICA_MIDDLE_EAST.has(code)) {
    return pickFrom<PlayerHairStyleId>(
      ['fade_top', 'short_neat', 'curly', 'buzz', 'swept_back'],
      h,
    );
  }
  if (NORDIC.has(code)) {
    return pickFrom<PlayerHairStyleId>(
      ['parted', 'short_neat', 'swept_back', 'ponytail', 'spiky', 'curly'],
      h,
    );
  }
  if (SOUTHERN_EUROPE.has(code) || SOUTHERN_CONE.has(code) || TROPICAL_LATAM.has(code)) {
    return pickFrom<PlayerHairStyleId>(
      ['short_neat', 'parted', 'swept_back', 'curly', 'fade_top', 'buzz', 'spiky'],
      h,
    );
  }
  return pickFrom<PlayerHairStyleId>(
    ['short_neat', 'parted', 'swept_back', 'fade_top', 'curly', 'buzz', 'spiky', 'long_flow'],
    h,
  );
}

function resolveEyeStyleByProfile(code: string, h: number): PlayerEyeStyleId {
  if (EAST_ASIA.has(code) || SOUTHEAST_ASIA.has(code)) {
    return pickFrom<PlayerEyeStyleId>(
      ['narrow', 'narrow', 'normal', 'gentle', 'sharp'],
      h,
    );
  }
  return pickFrom<PlayerEyeStyleId>(
    ['normal', 'sharp', 'gentle', 'wide', 'normal', 'sharp'],
    h,
  );
}

/**
 * v12.34 deterministic facial hair for players without a curated look.
 * Teenagers are always clean-shaven, 20-22 mostly so, and from 23 the odds follow region and age.
 */
function resolveFallbackBeardStyle(code: string, age: number, h: number): PlayerBeardStyleId {
  if (age < 20) return 'none';
  const roll = h % 100;
  if (age <= 22) return roll < 14 ? 'stubble' : 'none';
  // [stubble, goatee, full_beard] cumulative thresholds out of 100
  let stubble = 30;
  let goatee = 8;
  let full = 10;
  if (EAST_ASIA.has(code)) {
    stubble = 6;
    goatee = 1;
    full = 0;
  } else if (SOUTHEAST_ASIA.has(code)) {
    stubble = 10;
    goatee = 3;
    full = 0;
  } else if (NORTH_AFRICA_MIDDLE_EAST.has(code)) {
    stubble = 30;
    goatee = 12;
    full = 24;
  } else if (SOUTHERN_EUROPE.has(code) || SOUTHERN_CONE.has(code)) {
    stubble = 34;
    goatee = 8;
    full = 16;
  } else if (SUB_SAHARAN_CARIBBEAN.has(code)) {
    stubble = 24;
    goatee = 16;
    full = 10;
  } else if (NORDIC.has(code)) {
    stubble = 28;
    goatee = 4;
    full = 8;
  }
  if (age >= 29 && full > 0) full += 6;
  if (roll < full) return 'full_beard';
  if (roll < full + goatee) return 'goatee';
  if (roll < full + goatee + stubble) return 'stubble';
  return 'none';
}

/**
 * Deterministic fallback appearance generator for non-curated players
 * (homegrown youth academy players, Phase 2 pending leagues, generated rotation players).
 * Same `player.id` always yields the exact same PlayerAppearance.
 */
export function generateFallbackPlayerAppearance(
  player: AppearanceInputPlayer,
): PlayerAppearance {
  const code = normalizeNationalityCode(player.nationalityCode);
  const age = player.age ?? 25;

  const hHeight = hashSeed(`${player.id}:height:${player.position}`);
  const hSkin = hashSeed(`${player.id}:skin:${code}`);
  const hHairColor = hashSeed(`${player.id}:hairColor:${code}`);
  const hHairStyle = hashSeed(`${player.id}:hairStyle:${code}`);
  const hEye = hashSeed(`${player.id}:eye:${code}`);
  const hBeard = hashSeed(`${player.id}:beard:${code}`);

  const height = resolvePositionHeight(player, hHeight);
  const skin = resolveSkinToneByRegion(code, hSkin);
  const hairColor = resolveHairColorByProfile(code, skin, age, hHairColor);
  const hairStyle = resolveHairStyleByProfile(code, skin, age, hHairStyle);
  const eyeStyle = resolveEyeStyleByProfile(code, hEye);
  // a documented real-player look always wins over the generated odds
  const beardStyle = hasOwn(PLAYER_BEARD_STYLE_MAP, player.id)
    ? PLAYER_BEARD_STYLE_MAP[player.id]
    : resolveFallbackBeardStyle(code, age, hBeard);

  return {
    height,
    skin,
    hairStyle,
    hairColor,
    eyeStyle,
    beardStyle,
  };
}

function hasOwn(map: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(map, key);
}

/** Returns true if `playerId` has a hand-curated entry in `PLAYER_APPEARANCE_MAP`. */
export function hasCuratedPlayerAppearance(playerId: string): boolean {
  return hasOwn(PLAYER_APPEARANCE_MAP, playerId);
}

const CURATED_APPEARANCE_CACHE = new Map<string, PlayerAppearance>();

/**
 * Resolves a player's unique appearance:
 * 1) Curated `PLAYER_APPEARANCE_MAP[player.id]`, with facial hair from `PLAYER_BEARD_STYLE_MAP`
 *    (then the curated entry's own `beardStyle`, then 'none' - never a hash roll)
 * 2) A player named in a story chapter or in a historical team: his look on the generated height
 *    (`STORY_PLAYER_LOOK_MAP`, then `HISTORICAL_PLAYER_LOOK_MAP`)
 * 3) Deterministic nationality + position + age + id-hash fallback generator
 */
export function resolvePlayerAppearance(
  player: AppearanceInputPlayer,
): PlayerAppearance {
  // v14.0 a man who plays for both sides of a tournament tie: the copy has a marked id and the same face
  const mark = player.id.indexOf('~');
  if (mark > 0) return resolvePlayerAppearance({ ...player, id: player.id.slice(0, mark) });
  if (hasCuratedPlayerAppearance(player.id)) {
    const cached = CURATED_APPEARANCE_CACHE.get(player.id);
    if (cached) return cached;
    const base = PLAYER_APPEARANCE_MAP[player.id];
    const beardStyle: PlayerBeardStyleId = hasOwn(PLAYER_BEARD_STYLE_MAP, player.id)
      ? PLAYER_BEARD_STYLE_MAP[player.id]
      : (base.beardStyle ?? 'none');
    const resolved: PlayerAppearance = { ...base, beardStyle };
    CURATED_APPEARANCE_CACHE.set(player.id, resolved);
    return resolved;
  }
  const generated = generateFallbackPlayerAppearance(player);
  const known = hasOwn(STORY_PLAYER_LOOK_MAP, player.id)
    ? STORY_PLAYER_LOOK_MAP[player.id]
    : hasOwn(HISTORICAL_PLAYER_LOOK_MAP, player.id)
      ? HISTORICAL_PLAYER_LOOK_MAP[player.id]
      : null;
  if (!known) return generated;
  const samePerson = typeof known === 'string' ? resolvePlayerAppearance({ ...player, id: known }) : known;
  return { ...generated, ...samePerson, height: generated.height };
}

/**
 * Pure helper converting `PlayerAppearance` into ready-to-draw palettes & pixel proportions.
 * Shared across Chibi sprites and future 2D pitch dot sprites (Route B).
 */
export function getPlayerAppearanceVisualTokens(
  appearance: PlayerAppearance,
): PlayerAppearanceVisualTokens {
  return {
    appearance,
    heightScale: PLAYER_HEIGHT_SCALE[appearance.height],
    heightMetrics: PLAYER_HEIGHT_PIXEL_METRICS[appearance.height],
    skin: PLAYER_SKIN_PALETTES[appearance.skin],
    hair: PLAYER_HAIR_COLOR_PALETTES[appearance.hairColor],
    beardStyle: appearance.beardStyle ?? 'none',
  };
}
