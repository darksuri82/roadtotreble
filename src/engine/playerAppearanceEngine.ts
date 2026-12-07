import { PLAYER_APPEARANCE_MAP } from '../data/appearances';
import {
  PLAYER_HAIR_COLOR_PALETTES,
  PLAYER_HEIGHT_PIXEL_METRICS,
  PLAYER_HEIGHT_SCALE,
  PLAYER_SKIN_PALETTES,
  type HairColorPalette,
  type HeightPixelMetrics,
  type PlayerAppearance,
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

  const height = resolvePositionHeight(player, hHeight);
  const skin = resolveSkinToneByRegion(code, hSkin);
  const hairColor = resolveHairColorByProfile(code, skin, age, hHairColor);
  const hairStyle = resolveHairStyleByProfile(code, skin, age, hHairStyle);
  const eyeStyle = resolveEyeStyleByProfile(code, hEye);

  return {
    height,
    skin,
    hairStyle,
    hairColor,
    eyeStyle,
  };
}

/** Returns true if `playerId` has a hand-curated entry in `PLAYER_APPEARANCE_MAP`. */
export function hasCuratedPlayerAppearance(playerId: string): boolean {
  return Object.prototype.hasOwnProperty.call(PLAYER_APPEARANCE_MAP, playerId);
}

/**
 * Resolves a player's unique appearance:
 * 1) Curated `PLAYER_APPEARANCE_MAP[player.id]`
 * 2) Deterministic nationality + position + id-hash fallback generator
 */
export function resolvePlayerAppearance(
  player: AppearanceInputPlayer,
): PlayerAppearance {
  if (hasCuratedPlayerAppearance(player.id)) {
    return PLAYER_APPEARANCE_MAP[player.id];
  }
  return generateFallbackPlayerAppearance(player);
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
  };
}
