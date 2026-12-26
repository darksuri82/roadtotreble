import type { PlayerAppearance } from '../types/appearance';
import { HERO_ART_SCALE, HERO_CELL, heroFrameGrid, renderHeroFrame } from './pitchHeroSpriteRig';
import { PITCH_SPRITE_ACTION_SPECS, PITCH_SPRITE_FOOT_Y, poseForFrameView, resolveSdCharacterSpec } from './pitchPixelSprites';
import type { SdPose } from './pitchSdSpriteRig';
import type { PitchSpriteAction } from './pitchSimTypes';
import type { PixelGrid } from './pixelGrid';
import { resolvePlayerAppearance, type AppearanceInputPlayer } from './playerAppearanceEngine';

/**
 * Players in a picture are frames of the match sprite, never a drawing of their own: a news banner, the
 * academy pitch and the 2D match show one and the same face, hair, beard and kit. Callers hand over the
 * club's own colours; the keeper's shirt is worked out from them once, in resolvePitchKitPalette.
 */
export interface MatchSpritePlayer {
  readonly id: string;
  readonly isGk: boolean;
  readonly appearance: PlayerAppearance;
}

export interface MatchSpriteArtInput {
  readonly player: MatchSpritePlayer;
  readonly kitPrimary: string;
  readonly kitSecondary: string;
  readonly kitShorts?: string;
  readonly action: PitchSpriteAction;
  readonly frame?: number;
  /** camera view of the strip: 0 side, 1 three-quarter, 3 front, 4 from behind */
  readonly view?: number;
  readonly faceMood?: SdPose['faceMood'];
}

export interface MatchSpriteArt {
  /** one path per colour in the 96x96 cell; the feet stand on row MATCH_SPRITE_FOOT_Y, centred on column 48 */
  readonly paths: readonly { readonly fill: string; readonly d: string }[];
}

export const MATCH_SPRITE_CELL = HERO_CELL;
export const MATCH_SPRITE_CENTER_X = HERO_CELL / 2;
export const MATCH_SPRITE_FOOT_Y = PITCH_SPRITE_FOOT_Y * HERO_ART_SCALE;
/** v15.2 how much of a scene's unit one dot takes: the man keeps his size, his dots are 1.5 times finer */
export const MATCH_SPRITE_DOT = 1 / HERO_ART_SCALE;
export const MATCH_SPRITE_ART_CACHE_MAX = 96;

/** Pass the whole player: age and main position also decide a generated player's hair, beard and height. */
export function toMatchSpritePlayer(player: AppearanceInputPlayer): MatchSpritePlayer {
  return {
    id: player.id,
    isGk: player.position === 'GK',
    appearance: resolvePlayerAppearance(player),
  };
}

/** Someone the picture does not name: the seed picks a look, always the same one. */
export function standInSpritePlayer(seed: string, isGk = false): MatchSpritePlayer {
  return toMatchSpritePlayer({ id: seed, nationalityCode: 'GB-ENG', position: isGk ? 'GK' : 'MF', age: 25 });
}

/** The very frame the 2D match paints for this player and kit. */
export function bakeMatchSpriteGrid(input: MatchSpriteArtInput): PixelGrid {
  const spec = resolveSdCharacterSpec({
    appearance: input.player.appearance,
    kitPrimary: input.kitPrimary,
    kitSecondary: input.kitSecondary,
    kitShorts: input.kitShorts,
    isGk: input.player.isGk,
    playerId: input.player.id,
  });
  const strip = PITCH_SPRITE_ACTION_SPECS[input.action];
  const frame = Math.max(0, Math.min(strip.frameCount - 1, input.frame ?? 0));
  const pose = poseForFrameView(strip.startFrame + frame, input.view ?? 0);
  return heroFrameGrid(renderHeroFrame(spec, input.faceMood ? { ...pose, faceMood: input.faceMood } : pose));
}

const CACHE = new Map<string, MatchSpriteArt>();

function cacheKey(input: MatchSpriteArtInput): string {
  const { player } = input;
  const a = player.appearance;
  return [
    player.id,
    player.isGk ? 'gk' : '',
    `${a.height}${a.skin}`,
    a.hairStyle,
    a.hairColor,
    a.eyeStyle,
    a.beardStyle ?? 'none',
    input.kitPrimary,
    input.kitSecondary,
    input.kitShorts ?? '',
    input.action,
    input.frame ?? 0,
    input.view ?? 0,
    input.faceMood ?? '',
  ].join('|');
}

/** The frame as SVG paths, one per colour. Baked once per look, kit and pose. */
export function getMatchSpriteArt(input: MatchSpriteArtInput): MatchSpriteArt {
  const key = cacheKey(input);
  const hit = CACHE.get(key);
  if (hit) {
    CACHE.delete(key);
    CACHE.set(key, hit);
    return hit;
  }
  const grid = bakeMatchSpriteGrid(input);
  const byFill = new Map<string, string[]>();
  for (let y = 0; y < MATCH_SPRITE_CELL; y += 1) {
    let x = 0;
    while (x < MATCH_SPRITE_CELL) {
      const c = grid.get(x, y);
      if (!c) {
        x += 1;
        continue;
      }
      let w = 1;
      while (x + w < MATCH_SPRITE_CELL && grid.get(x + w, y) === c) w += 1;
      const run = `M${x} ${y}h${w}v1h-${w}z`;
      const list = byFill.get(c);
      if (list) list.push(run);
      else byFill.set(c, [run]);
      x += w;
    }
  }
  const art: MatchSpriteArt = { paths: [...byFill].map(([fill, runs]) => ({ fill, d: runs.join('') })) };
  if (CACHE.size >= MATCH_SPRITE_ART_CACHE_MAX) {
    const oldest = CACHE.keys().next().value;
    if (oldest !== undefined) CACHE.delete(oldest);
  }
  CACHE.set(key, art);
  return art;
}
