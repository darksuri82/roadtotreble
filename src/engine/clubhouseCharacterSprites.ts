import {
  normalizeAvatarForGender,
  resolveManagerRigSourceFromAvatar,
} from '../components/common/PixelManagerAvatar';
import { COACH_LOOKS } from '../data/coachLooks';
import {
  PLAYER_HEIGHT_PIXEL_METRICS,
  type PlayerAppearance,
  type PlayerEyeStyleId,
  type PlayerHairColorId,
  type PlayerHairStyleId,
  type PlayerHeightTier,
} from '../types/appearance';
import type {
  ClubhouseDirection,
  ClubhouseNpcRoleTag,
} from '../types/clubhouse';
import type {
  ManagerAvatarConfig,
  ManagerHairColorId,
  ManagerHairStyleId,
  ManagerOutfitId,
  ManagerSkinToneId,
} from '../types/game';
import type { Player } from '../types/player';
import { shadeHex } from './clubhousePixelAtlas';
import { MANAGER_RIG_FOOT_Y, bakeManagerFrameGrid } from './clubhouseManagerRig';
import { bakeClubhousePlayerFrameGrid, resolveDefaultPitchShorts } from './pitchPixelSprites';
import {
  SD_SPRITE_CELL,
  SD_SPRITE_CENTER_X,
  SD_SPRITE_FOOT_Y,
  type SdClubhouseView,
} from './pitchSdSpriteRig';
import { HERO_ART_SCALE } from './pitchHeroSpriteRig';
import { PixelGrid } from './pixelGrid';
import {
  getPlayerAppearanceVisualTokens,
  resolvePlayerAppearance,
} from './playerAppearanceEngine';

/** Legacy 28x40 chibi cell size (kept as the clubhouse sprite contract; v12.39 draws 64x64 cells). */
export const CHAR_SPRITE_W = 28;
export const CHAR_SPRITE_H = 40;

export interface LayeredCharAppearance {
  avatarConfig: ManagerAvatarConfig;
  clubPrimary: string;
  clubSecondary: string;
  skinBase: string;
  skinShadow: string;
  skinHighlight: string;
  skinBlush: string;
  hairBase: string;
  hairShadow: string;
  hairHighlight: string;
  hairStyle: ManagerHairStyleId;
  heightTier: PlayerHeightTier;
  playerHairStyle?: PlayerHairStyleId;
  playerHairColor?: PlayerHairColorId;
  eyeStyle?: PlayerEyeStyleId;
  appearance?: PlayerAppearance;
  isFemale: boolean;
  isSkirtOrDress: boolean;
  hasScarf: boolean;
  topMain: string;
  topShade: string;
  topHighlight: string;
  topAccent: string;
  innerMain: string;
  bottomMain: string;
  bottomShade: string;
  bottomHighlight: string;
  shoeMain: string;
  shoeHighlight: string;
  isPlayerKit: boolean;
  isGk?: boolean;
  isAcademyYouth?: boolean;
  bibAccent?: string | null;
  jerseyNumberSeed?: number;
  /** v12.38 seeds the pitch-rig face shape so the clubhouse face matches the match sprite. */
  playerId?: string;
}

export interface CharacterSpriteSheet {
  heightTier: PlayerHeightTier;
  frames: Record<ClubhouseDirection, HTMLCanvasElement[]>;
  /**
   * One cell per frame at the size its art is drawn at (players 96, managers 64), fitted to the
   * clubhouse canvas once per size (see fitFrame).
   */
  hiRes?: boolean;
  /**
   * v12.38.1 lazy hi-res sheets: a frame is baked the first time it is drawn (a tunnel or campus with
   * 20+ players no longer bakes 16 rig frames each before its first paint). `frames` stays empty.
   */
  getFrame?: (dir: ClubhouseDirection, frameIdx: number) => HTMLCanvasElement | null;
  frameCount?: number;
  /**
   * v12.73: rig row of the bottom edge of the sole outline. Players stand on row 62 of the rig's 64
   * (longer legs), managers on row 58: each sheet keeps its own so both land on footY.
   */
  soleEdgeRow?: number;
}

/** v12.38 clubhouse canvases render at 2x the world grid so pitch-rig players stay pixel-exact. */
export const CHAR_RENDER_RES = 2;
const HI_RES_DRAW = SD_SPRITE_CELL / CHAR_RENDER_RES;
const HI_RES_WALK_FRAMES = 4;
/** Cell rows from the top to the bottom edge of the manager rig's sole outline (row 59 of 64). */
const HI_RES_SOLE_EDGE_ROW = MANAGER_RIG_FOOT_Y + 2;
/** The player's sole outline is one art pixel under his foot line. In rig rows, like the manager's. */
export const PLAYER_HI_RES_SOLE_EDGE_ROW = SD_SPRITE_FOOT_Y + 2 / HERO_ART_SCALE;

/**
 * v12.40: hi-res managers and players draw 76/64 (1.1875x) over the 2x tile art - the 16-bit RPG
 * ratio where a character stands a little taller than a desk or a locker instead of matching it.
 * The sole edge stays on the same world row and the centre column on footX, so collisions,
 * click targets and Y-sorting never move.
 */
export const CLUBHOUSE_CHARACTER_PRESENCE_SCALE = 76 / 64;

/** World-space rectangle a hi-res cell is drawn into (snapped to back-buffer pixels). */
export function resolveHiResCharacterDrawRect(
  footX: number,
  footY: number,
  presenceScale: number = CLUBHOUSE_CHARACTER_PRESENCE_SCALE,
  soleEdgeRow: number = HI_RES_SOLE_EDGE_ROW,
): { x: number; y: number; size: number } {
  const size = Math.round(HI_RES_DRAW * presenceScale * CHAR_RENDER_RES) / CHAR_RENDER_RES;
  const unit = size / SD_SPRITE_CELL;
  const x = Math.round((footX - SD_SPRITE_CENTER_X * unit) * CHAR_RENDER_RES) / CHAR_RENDER_RES;
  const y =
    Math.round((footY + 1 - soleEdgeRow * unit) * CHAR_RENDER_RES) / CHAR_RENDER_RES;
  return { x, y, size };
}

export const OUTLINE = '#141016';
export { PixelGrid };

const SKIRT_OUTFITS = new Set<ManagerOutfitId>([
  'female_blazer',
  'female_trench',
  'female_knit_skirt',
  'female_coat_scarf',
  'female_team_polo',
  'female_heritage_scarf_coat',
]);

const SCARF_OUTFITS = new Set<ManagerOutfitId>([
  'female_coat_scarf',
  'heritage_scarf_coat',
  'female_heritage_scarf_coat',
]);

export function getCharacterHeadTopOffset(
  heightTier: PlayerHeightTier = 'M',
): number {
  return PLAYER_HEIGHT_PIXEL_METRICS[heightTier].footToCrownPx;
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function mapPlayerHairToManagerStyle(style: PlayerHairStyleId): ManagerHairStyleId {
  switch (style) {
    case 'bald':
      return 'bald';
    case 'buzz':
    case 'fade_top':
      return 'buzz';
    case 'two_block':
    case 'parted':
      return 'parted';
    case 'swept_back':
      return 'slick';
    case 'curly':
    case 'afro':
    case 'curly_top':
      return 'curly';
    case 'spiky':
      return 'mohawk';
    case 'ponytail':
    case 'long_flow':
    case 'man_bun':
    case 'braids':
    case 'dreads':
      return 'long_tied';
    case 'short_neat':
    case 'headband':
    default:
      return 'fluffy';
  }
}

function mapPlayerHairColorToManagerColor(color: PlayerHairColorId): ManagerHairColorId {
  switch (color) {
    case 'black':
      return 'black';
    case 'dark_brown':
    case 'light_brown':
      return 'brown';
    case 'blonde':
    case 'dyed_highlight':
      return 'blonde';
    case 'platinum':
    case 'gray':
      return 'silver';
    case 'ginger':
      return 'auburn';
    default:
      return 'brown';
  }
}

function mapPlayerSkinToManagerTone(skin: number): ManagerSkinToneId {
  if (skin <= 1) return 'light';
  if (skin === 2) return 'peach';
  if (skin === 3) return 'warm';
  if (skin === 4) return 'tan';
  return 'deep';
}

export function resolveManagerAppearance(params: {
  avatar?: Partial<ManagerAvatarConfig> | null;
  clubPrimary: string;
  clubSecondary: string;
  isOutdoorTracksuit: boolean;
}): LayeredCharAppearance {
  const baseCfg = normalizeAvatarForGender(params.avatar);
  const effectiveCfg: ManagerAvatarConfig = params.isOutdoorTracksuit
    ? {
        ...baseCfg,
        outfit: baseCfg.gender === 'female' ? 'female_tracksuit' : 'team_tracksuit',
      }
    : baseCfg;

  // v12.39: one resolver for the avatar and the clubhouse rig (palette, kit guard, outfit trims)
  const rig = resolveManagerRigSourceFromAvatar(
    effectiveCfg,
    params.clubPrimary,
    params.clubSecondary,
  );
  const outfit = rig.avatarConfig.outfit;

  return {
    ...rig,
    avatarConfig: effectiveCfg,
    hairStyle: effectiveCfg.hairStyle,
    heightTier: 'M',
    isFemale: effectiveCfg.gender === 'female',
    isSkirtOrDress: SKIRT_OUTFITS.has(outfit),
    hasScarf: SCARF_OUTFITS.has(outfit),
    bottomShade: shadeHex(rig.bottomMain, 0.72),
    bottomHighlight: shadeHex(rig.bottomMain, 1.24),
    shoeHighlight: shadeHex(rig.shoeMain, 1.35),
    isPlayerKit: false,
  };
}

export function resolvePlayerNpcAppearance(params: {
  player: Player;
  clubPrimary: string;
  clubSecondary: string;
  /** matchday: the shorts that go with a change kit */
  clubShorts?: string;
  roleTag: ClubhouseNpcRoleTag;
  isAcademyYouth: boolean;
  matchdayKit?: boolean;
}): LayeredCharAppearance {
  const {
    player,
    clubPrimary: kitPrimary,
    clubSecondary: kitSecondary,
    clubShorts,
    roleTag,
    isAcademyYouth,
    matchdayKit = false,
  } = params;
  const h = hashString(`${player.id}:${player.nationalityCode}`);

  const appearance = resolvePlayerAppearance(player);
  const tokens = getPlayerAppearanceVisualTokens(appearance);

  // The club's own colours go to the sprite as they are, like on the pitch: it works out the keeper's
  // shirt and the contrast by itself, and doing that here as well gives a different kit.
  const isGk = player.position === 'GK';

  const bibAccent = matchdayKit
    ? null
    : roleTag === 'focused'
      ? '#a855f7'
      : roleTag === 'role_assigned'
        ? '#38bdf8'
        : roleTag === 'potm'
          ? '#f59e0b'
          : null;

  const avatarConfig: ManagerAvatarConfig = {
    gender: 'male',
    skinTone: mapPlayerSkinToManagerTone(appearance.skin),
    hairStyle: mapPlayerHairToManagerStyle(appearance.hairStyle),
    hairColor: mapPlayerHairColorToManagerColor(appearance.hairColor),
    outfit: 'team_tracksuit',
  };

  return {
    avatarConfig,
    clubPrimary: kitPrimary,
    clubSecondary: kitSecondary,
    skinBase: tokens.skin.base,
    skinShadow: tokens.skin.shadow,
    skinHighlight: tokens.skin.highlight,
    skinBlush: tokens.skin.blush,
    hairBase: tokens.hair.base,
    hairShadow: tokens.hair.shadow,
    hairHighlight: tokens.hair.highlight,
    hairStyle: avatarConfig.hairStyle,
    heightTier: appearance.height,
    playerHairStyle: appearance.hairStyle,
    playerHairColor: appearance.hairColor,
    eyeStyle: appearance.eyeStyle,
    appearance,
    isFemale: false,
    isSkirtOrDress: false,
    hasScarf: false,
    topMain: kitPrimary,
    topShade: shadeHex(kitPrimary, 0.74),
    topHighlight: shadeHex(kitPrimary, 1.2),
    topAccent: kitSecondary,
    innerMain: kitSecondary,
    bottomMain: isGk ? '#1e293b' : (clubShorts ?? resolveDefaultPitchShorts(kitPrimary)),
    bottomShade: '#0d131d',
    bottomHighlight: '#2d3b54',
    shoeMain: h % 2 === 0 ? '#f8fafc' : '#38bdf8',
    shoeHighlight: '#ffffff',
    isPlayerKit: true,
    playerId: player.id,
    isGk,
    isAcademyYouth,
    bibAccent,
    jerseyNumberSeed: (h % 29) + 1,
  };
}

const OPPONENT_COACH_HAIRS: readonly ManagerHairStyleId[] = [
  'parted',
  'slick',
  'fluffy',
  'curly',
  'buzz',
  'bald',
];

const OPPONENT_COACH_HAIR_COLORS: readonly ManagerHairColorId[] = [
  'black',
  'brown',
  'silver',
  'auburn',
  'blonde',
];

/** Touchline wear for opponent coaches: tailoring first, club tracksuit / polo on some benches. */
const OPPONENT_COACH_OUTFITS: readonly ManagerOutfitId[] = [
  'classic_suit',
  'navy_coat',
  'classic_suit',
  'team_tracksuit',
  'navy_coat',
  'puffer_jacket',
  'sweater_vest',
  'team_polo',
];

/**
 * Deterministic 64x64 SD coach appearance for opponent managers in the stadium tunnel. The
 * opponents are the real head coaches of `aiManagers.ts` (all men): what is known of a man's skin and
 * hair comes from `COACH_LOOKS`, the rest and the touchline outfit vary by name; the gender is never
 * invented.
 */
export function resolveAiManagerAppearance(params: {
  name: string;
  clubPrimary: string;
  clubSecondary: string;
}): LayeredCharAppearance {
  // texts and saves often carry '… 감독', which would give the same man another face
  const name = params.name.replace(/ 감독$/, '');
  const h = hashString(`coach:${name}`);
  // the hash is unsigned: a signed shift would turn half of the names into a negative index
  const pick = <T,>(from: readonly T[], shift: number): T => from[(h >>> shift) % from.length];
  const known = COACH_LOOKS[name];
  const tones: readonly ManagerSkinToneId[] = ['light', 'peach', 'warm'];
  const hairs = known?.hairColor
    ? OPPONENT_COACH_HAIRS.filter((style) => style !== 'bald')
    : OPPONENT_COACH_HAIRS;
  return resolveManagerAppearance({
    avatar: {
      gender: 'male',
      skinTone: known?.skinTone ?? pick(tones, 2),
      hairStyle: known?.hairStyle ?? pick(hairs, 4),
      hairColor: known?.hairColor ?? pick(OPPONENT_COACH_HAIR_COLORS, 7),
      outfit: pick(OPPONENT_COACH_OUTFITS, 10),
    },
    clubPrimary: params.clubPrimary,
    clubSecondary: params.clubSecondary,
    isOutdoorTracksuit: false,
  });
}

const HI_RES_VIEW: Readonly<Record<ClubhouseDirection, SdClubhouseView>> = {
  down: 'front',
  up: 'back',
  left: 'side',
  right: 'side',
};

function clubhousePlayerBakeInput(app: LayeredCharAppearance, appearance: PlayerAppearance) {
  return {
    appearance,
    kitPrimary: app.topMain,
    kitSecondary: app.topAccent,
    kitShorts: app.bottomMain,
    isGk: app.isGk === true,
    playerId: app.playerId,
    bib: app.bibAccent ?? null,
  };
}

/**
 * One walk cell (the match art for players, the manager rig for coaches) with a soft ground shadow
 * under the feet.
 */
function bakeHiResFrame(
  bakeGrid: (view: SdClubhouseView, frameIdx: number) => PixelGrid,
  dir: ClubhouseDirection,
  frameIdx: number,
  mirrorOf: HTMLCanvasElement | null = null,
  footRow: number = MANAGER_RIG_FOOT_Y,
): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  if (mirrorOf) {
    // the left-facing frame is the right-facing one flipped (shadow included): no second rig render
    canvas.width = mirrorOf.width;
    canvas.height = mirrorOf.height;
    ctx.imageSmoothingEnabled = false;
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(mirrorOf, 0, 0);
    return canvas;
  }
  const grid = bakeGrid(HI_RES_VIEW[dir], frameIdx);
  canvas.width = grid.w;
  canvas.height = grid.h;
  ctx.imageSmoothingEnabled = false;
  if (dir === 'left') {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  const k = grid.w / SD_SPRITE_CELL;
  const at = (v: number) => Math.round(v * k);
  const cx = SD_SPRITE_CENTER_X;
  // the contact shadow hugs the soles and never runs off the bottom of the cell
  const shadowTop = Math.min(footRow + 1, SD_SPRITE_CELL - 3);
  px(ctx, at(cx - 13), at(shadowTop), at(26), at(3), 'rgba(9, 13, 22, 0.36)');
  px(ctx, at(cx - 9), at(shadowTop - 1), at(18), at(1), 'rgba(9, 13, 22, 0.2)');
  grid.flush(ctx);
  return canvas;
}

const FITTED = new WeakMap<HTMLCanvasElement, Map<number, HTMLCanvasElement>>();

/**
 * The frame at `size` canvas pixels a side, made once: enlarged by a whole number, then taken down to size smoothly.
 * No dot row is dropped or doubled (a plain nearest-neighbour draw does both), and drawing it is one 1:1 copy.
 */
function fitFrame(sprite: HTMLCanvasElement, size: number): HTMLCanvasElement {
  if (size === sprite.width) return sprite;
  const kept = FITTED.get(sprite)?.get(size);
  if (kept) return kept;
  const made = document.createElement('canvas');
  made.width = size;
  made.height = size;
  const ctx = made.getContext('2d');
  if (!ctx) return sprite;
  let source = sprite;
  if (size % sprite.width !== 0 && size > sprite.width) {
    const big = document.createElement('canvas');
    big.width = sprite.width * Math.ceil(size / sprite.width);
    big.height = big.width;
    const bigCtx = big.getContext('2d');
    if (bigCtx) {
      bigCtx.imageSmoothingEnabled = false;
      bigCtx.drawImage(sprite, 0, 0, big.width, big.height);
      source = big;
    }
  }
  ctx.imageSmoothingEnabled = size % sprite.width !== 0;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, size, size);
  const sizes = FITTED.get(sprite) ?? new Map<number, HTMLCanvasElement>();
  sizes.set(size, made);
  FITTED.set(sprite, sizes);
  return made;
}

export function buildCharacterSpriteSheet(
  app: LayeredCharAppearance,
): CharacterSpriteSheet | null {
  if (typeof document === 'undefined') return null;

  const frames: Record<ClubhouseDirection, HTMLCanvasElement[]> = {
    down: [],
    up: [],
    left: [],
    right: [],
  };

  // players are painted with the match art (same face, hair, beard and kit as in matches), managers and
  // opponent coaches by the manager rig (male / female SD head coaches)
  const appearance = app.isPlayerKit ? app.appearance : undefined;
  const bakeGrid = appearance
    ? (view: SdClubhouseView, f: number) =>
        bakeClubhousePlayerFrameGrid(clubhousePlayerBakeInput(app, appearance), view, f)
    : (view: SdClubhouseView, f: number) => bakeManagerFrameGrid(app, view, f);
  const footRow = appearance ? SD_SPRITE_FOOT_Y : MANAGER_RIG_FOOT_Y;
  const baked: Record<ClubhouseDirection, (HTMLCanvasElement | null | undefined)[]> = {
    down: [],
    up: [],
    left: [],
    right: [],
  };
  const getFrame = (dir: ClubhouseDirection, frameIdx: number): HTMLCanvasElement | null => {
    const f = ((Math.floor(frameIdx) % HI_RES_WALK_FRAMES) + HI_RES_WALK_FRAMES) % HI_RES_WALK_FRAMES;
    const hit = baked[dir][f];
    if (hit !== undefined) return hit;
    const made =
      dir === 'left'
        ? bakeHiResFrame(bakeGrid, dir, f, getFrame('right', f), footRow)
        : bakeHiResFrame(bakeGrid, dir, f, null, footRow);
    baked[dir][f] = made;
    return made;
  };
  return {
    heightTier: app.heightTier,
    frames,
    hiRes: true,
    getFrame,
    frameCount: HI_RES_WALK_FRAMES,
    soleEdgeRow: appearance ? PLAYER_HI_RES_SOLE_EDGE_ROW : HI_RES_SOLE_EDGE_ROW,
  };
}

/**
 * Draws one walk frame with its feet on (footX, footY) in world pixels, on a canvas that holds `renderRes`
 * pixels per world pixel. Hi-res cells land on half-pixel steps, legacy 28x40 chibi frames on whole pixels
 * (both feet on the same row).
 */
export function drawCharacterSpriteFrame(
  ctx: CanvasRenderingContext2D,
  sheet: CharacterSpriteSheet,
  dir: ClubhouseDirection,
  frameIdx: number,
  footX: number,
  footY: number,
  presenceScale: number = CLUBHOUSE_CHARACTER_PRESENCE_SCALE,
  renderRes: number = CHAR_RENDER_RES,
): void {
  let sprite: HTMLCanvasElement | null;
  if (sheet.getFrame) {
    sprite = sheet.getFrame(dir, frameIdx);
  } else {
    const list = sheet.frames[dir];
    if (list.length === 0) return;
    sprite = list[((Math.floor(frameIdx) % list.length) + list.length) % list.length];
  }
  if (!sprite) return;
  if (sheet.hiRes) {
    const rect = resolveHiResCharacterDrawRect(footX, footY, presenceScale, sheet.soleEdgeRow);
    ctx.drawImage(fitFrame(sprite, Math.round(rect.size * renderRes)), rect.x, rect.y, rect.size, rect.size);
    return;
  }
  ctx.drawImage(
    sprite,
    Math.round(footX - CHAR_SPRITE_W / 2),
    Math.round(footY - CHAR_SPRITE_H + 3),
  );
}

/**
 * v12.38.1: a resting injured player is his match figure (same face, hair, beard and kit as in
 * matches) laid flat on the treatment bed - an exact 90deg pixel rotation, cached per look - under
 * a sky-blue blanket with an ice pack. Legacy chibi art stays for non-player NPCs.
 */
const RESTING_PLAYER_CACHE = new Map<string, HTMLCanvasElement | null>();
const RESTING_PLAYER_CACHE_MAX = 24;

interface RestingPlayerCanvas {
  readonly canvas: HTMLCanvasElement;
  /** Rotated columns where the shoulders start (the blanket is drawn from here to the feet). */
  readonly blanketFrom: number;
}

function restingPlayerKey(app: LayeredCharAppearance): string {
  return `${app.playerId ?? ''}|${app.topMain}|${app.topAccent}|${app.bottomMain}|${app.isGk ? 1 : 0}`;
}

function bakeRestingPlayerCanvas(
  app: LayeredCharAppearance,
  appearance: PlayerAppearance,
): RestingPlayerCanvas | null {
  const key = restingPlayerKey(app);
  let canvas = RESTING_PLAYER_CACHE.get(key);
  if (canvas === undefined) {
    canvas = null;
    const grid = bakeClubhousePlayerFrameGrid(clubhousePlayerBakeInput(app, appearance), 'front', 0);
    let minX = grid.w;
    let maxX = -1;
    let minY = grid.w;
    let maxY = -1;
    for (let y = 0; y < grid.w; y += 1) {
      for (let x = 0; x < grid.w; x += 1) {
        if (!grid.get(x, y)) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    if (maxX >= minX && typeof document !== 'undefined') {
      const w = maxY - minY + 1;
      const h = maxX - minX + 1;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const cctx = c.getContext('2d');
      if (cctx) {
        // head to the left: (x, y) -> (y - minY, maxX - x)
        for (let y = minY; y <= maxY; y += 1) {
          for (let x = minX; x <= maxX; x += 1) {
            const col = grid.get(x, y);
            if (!col) continue;
            cctx.fillStyle = col;
            cctx.fillRect(y - minY, maxX - x, 1, 1);
          }
        }
        canvas = c;
      }
    }
    if (RESTING_PLAYER_CACHE.size >= RESTING_PLAYER_CACHE_MAX) {
      const oldest = RESTING_PLAYER_CACHE.keys().next().value;
      if (oldest !== undefined) {
        const old = RESTING_PLAYER_CACHE.get(oldest);
        if (old) {
          old.width = 0;
          old.height = 0;
        }
        RESTING_PLAYER_CACHE.delete(oldest);
      }
    }
    RESTING_PLAYER_CACHE.set(key, canvas);
  }
  if (!canvas) return null;
  // the SD head takes ~40% of the figure: the blanket starts just under the chin
  return { canvas, blanketFrom: Math.round(canvas.width * 0.42) };
}

/** fillRect snapped to the hi-res clubhouse grid (half world pixels). */
function hpx(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  const r = CHAR_RENDER_RES;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x * r) / r, Math.round(y * r) / r, Math.round(w * r) / r, Math.round(h * r) / r);
}

export function drawRestingInjuredNpc(
  ctx: CanvasRenderingContext2D,
  app: LayeredCharAppearance,
  dx: number,
  dy: number,
  timeSec: number,
): void {
  const x = Math.round(dx);
  const y = Math.round(dy);
  const breath = Math.sin(timeSec * 2.4) > 0.3 ? -1 : 0;

  const appearance = app.isPlayerKit ? app.appearance : undefined;
  const resting = appearance ? bakeRestingPlayerCanvas(app, appearance) : null;
  if (resting) {
    const r = CHAR_RENDER_RES;
    const dots = r * HERO_ART_SCALE;
    const w = resting.canvas.width / dots;
    const h = resting.canvas.height / dots;
    // centred on the legacy 28x10 bed footprint, lying on its surface
    const ox = x + 1;
    const oy = y + 10 - h;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(resting.canvas, ox, oy, w, h);
    ctx.restore();
    const bx = ox + resting.blanketFrom / dots;
    const bw = w - resting.blanketFrom / dots + 0.5;
    const by = oy + 1.5 + breath / r;
    const bh = h - 2;
    hpx(ctx, bx, by - 0.5, bw, bh + 0.5, OUTLINE);
    hpx(ctx, bx + 0.5, by, bw - 1, bh - 0.5, '#0ea5e9');
    hpx(ctx, bx + 0.5, by, bw - 1, 1.5, '#7dd3fc');
    hpx(ctx, bx + 0.5, by + bh - 1.5, bw - 1, 1, '#0369a1');
    // ice pack resting on the knee
    const ix = ox + w * 0.72;
    hpx(ctx, ix, by - 2 + breath / r, 6, 4, OUTLINE);
    hpx(ctx, ix + 1, by - 1 + breath / r, 4, 2, '#e0f2fe');
    hpx(ctx, ix + 2, by - 1 + breath / r, 2, 2, '#38bdf8');
    return;
  }

  px(ctx, x + 2, y + 1, 9, 9, OUTLINE);
  px(ctx, x + 3, y + 2, 7, 7, app.skinBase);
  if (app.playerHairStyle !== 'bald') {
    px(ctx, x + 3, y + 2, 3, 7, app.hairBase);
    px(ctx, x + 4, y + 2, 1, 5, app.hairHighlight);
  } else {
    px(ctx, x + 4, y + 3, 2, 2, app.skinHighlight);
  }
  px(ctx, x + 7, y + 5, 2, 1, '#1e293b');
  px(ctx, x + 11, y + 2 + breath, 16, 8, OUTLINE);
  px(ctx, x + 11, y + 3 + breath, 5, 6, app.topMain);
  px(ctx, x + 14, y + 3 + breath, 12, 6, '#0ea5e9');
  px(ctx, x + 14, y + 3 + breath, 12, 2, '#7dd3fc');
  px(ctx, x + 22, y + 1 + breath, 6, 4, OUTLINE);
  px(ctx, x + 23, y + 2 + breath, 4, 2, '#e0f2fe');
  px(ctx, x + 24, y + 2 + breath, 2, 2, '#38bdf8');
}

/** Canvas pixels per CSS pixel of the portrait canvases: a whole number of them to every dot of both kinds of art. */
export const NPC_PORTRAIT_RES = 3;
/** Rig pixels shown per CSS pixel of the portrait (56 CSS px show 28 of the rig's 64). */
const NPC_PORTRAIT_RIG_PER_CSS = 0.5;

/** Head and shoulders of a clubhouse figure, on a canvas of NPC_PORTRAIT_RES pixels per CSS pixel. */
export function drawNpcPortraitCanvas(
  canvas: HTMLCanvasElement,
  app: LayeredCharAppearance,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const appearance = app.isPlayerKit ? app.appearance : undefined;
  const grid = appearance
    ? bakeClubhousePlayerFrameGrid(clubhousePlayerBakeInput(app, appearance), 'front', 0)
    : bakeManagerFrameGrid(app, 'front', 0);
  let top = -1;
  for (let y = 0; y < grid.h && top < 0; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      if (grid.get(x, y)) {
        top = y;
        break;
      }
    }
  }
  const perRig = grid.w / SD_SPRITE_CELL;
  const dot = Math.max(1, Math.round(NPC_PORTRAIT_RES / NPC_PORTRAIT_RIG_PER_CSS / perRig));
  const cw = Math.ceil(canvas.width / dot);
  const ch = Math.ceil(canvas.height / dot);
  const x0 = Math.round(SD_SPRITE_CENTER_X * perRig) - Math.floor(cw / 2);
  const y0 = Math.max(0, top - Math.round(perRig));
  for (let y = 0; y < ch; y += 1) {
    for (let x = 0; x < cw; x += 1) {
      const c = grid.get(x0 + x, y0 + y);
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x * dot, y * dot, dot, dot);
    }
  }
}

export function drawPixelHeartFx(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  alpha: number,
): void {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const x = Math.round(centerX - 4);
  const y = Math.round(centerY - 4);
  px(ctx, x + 1, y, 2, 1, '#fb7185');
  px(ctx, x + 5, y, 2, 1, '#fb7185');
  px(ctx, x, y + 1, 8, 2, '#f43f5e');
  px(ctx, x + 1, y + 1, 2, 1, '#ffe4e6');
  px(ctx, x + 1, y + 3, 6, 2, '#e11d48');
  px(ctx, x + 2, y + 5, 4, 1, '#e11d48');
  px(ctx, x + 3, y + 6, 2, 1, '#be123c');
  ctx.restore();
}
