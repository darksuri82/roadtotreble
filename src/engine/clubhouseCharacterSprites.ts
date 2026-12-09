import {
  buildManagerBodySpec,
  guardClubKitContrast,
  normalizeAvatarForGender,
  resolveManagerOutfitDetail,
  resolveManagerPalette,
} from '../components/common/PixelManagerAvatar';
import {
  PLAYER_HEIGHT_PIXEL_METRICS,
  type PlayerAppearance,
  type PlayerBeardStyleId,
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
import {
  getPlayerAppearanceVisualTokens,
  resolvePlayerAppearance,
} from './playerAppearanceEngine';
import { SD_EYE_COLORS, mixSdArtHex } from './sdArtDna';
import {
  SD_HEAD_BOX_H,
  paintSdBodyFrontBack,
  paintSdBodySide,
  paintSdBust,
  paintSdHead,
  paintSdHeadBehind,
  sdCapColors,
  sdHairArtKeyForManager,
  sdManagerHeadPalette,
  sdPlayerHeadPalette,
  sdRampFromBase,
  sdRampFromTriad,
  type SdBodySpec,
  type SdFigureLayout,
  type SdHairArtKey,
  type SdHeadPalette,
  type SdHeadSpec,
  type SdView,
} from './sdChibiArt';

export const CHAR_SPRITE_W = 28;
export const CHAR_SPRITE_H = 40;
const PLAYER_FOOT_Y = 36;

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
  /** Facial hair from the real-player appearance DB (players only). */
  beardStyle?: PlayerBeardStyleId;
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
}

export interface CharacterSpriteSheet {
  heightTier: PlayerHeightTier;
  frames: Record<ClubhouseDirection, HTMLCanvasElement[]>;
}

const DIRECTIONS: readonly ClubhouseDirection[] = ['down', 'up', 'left', 'right'];
export const OUTLINE = '#141016';

const SKIRT_OUTFITS = new Set<ManagerOutfitId>([
  'female_blazer',
  'female_trench',
  'female_knit_skirt',
  'female_coat_scarf',
  'female_team_polo',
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

/**
 * Crisp 28x40 pixel-art buffer with span-sculpting and automatic 4-connected
 * 1px silhouette outlining — guarantees smooth rounded chibi contours with
 * ZERO boxy corners or muddy double borders!
 */
export class PixelGrid {
  public readonly w: number;
  public readonly h: number;
  private readonly cells: (string | null)[];

  constructor(w = CHAR_SPRITE_W, h = CHAR_SPRITE_H) {
    this.w = w;
    this.h = h;
    this.cells = Array.from({ length: w * h }, () => null);
  }

  public set(x: number, y: number, color: string): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    this.cells[iy * this.w + ix] = color;
  }

  public get(x: number, y: number): string | null {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.cells[y * this.w + x];
  }

  public fillRect(
    x: number,
    y: number,
    rw: number,
    rh: number,
    color: string,
  ): void {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const w = Math.round(rw);
    const h = Math.round(rh);
    for (let dy = 0; dy < h; dy += 1) {
      for (let dx = 0; dx < w; dx += 1) {
        this.set(x0 + dx, y0 + dy, color);
      }
    }
  }

  /** Inclusive horizontal span [x0..x1] on row y for smooth rounded pixel sculpting */
  public span(y: number, x0: number, x1: number, color: string): void {
    const iy = Math.round(y);
    const start = Math.round(Math.min(x0, x1));
    const end = Math.round(Math.max(x0, x1));
    for (let x = start; x <= end; x += 1) {
      this.set(x, iy, color);
    }
  }

  /** Adds a crisp 1px outer contour around all filled sprite pixels */
  public applyOuterOutline(outlineColor = OUTLINE): void {
    const toOutline: number[] = [];
    for (let y = 0; y < this.h; y += 1) {
      for (let x = 0; x < this.w; x += 1) {
        if (this.cells[y * this.w + x] !== null) continue;
        if (
          this.get(x - 1, y) !== null ||
          this.get(x + 1, y) !== null ||
          this.get(x, y - 1) !== null ||
          this.get(x, y + 1) !== null
        ) {
          toOutline.push(y * this.w + x);
        }
      }
    }
    for (const idx of toOutline) {
      this.cells[idx] = outlineColor;
    }
  }

  public flush(ctx: CanvasRenderingContext2D): void {
    for (let y = 0; y < this.h; y += 1) {
      let x = 0;
      while (x < this.w) {
        const col = this.cells[y * this.w + x];
        if (!col) {
          x += 1;
          continue;
        }
        let run = 1;
        while (x + run < this.w && this.cells[y * this.w + x + run] === col) {
          run += 1;
        }
        ctx.fillStyle = col;
        ctx.fillRect(x, y, run, 1);
        x += run;
      }
    }
  }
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
      return 'curly';
    case 'spiky':
      return 'mohawk';
    case 'ponytail':
    case 'long_flow':
    case 'braids':
    case 'dreads':
      return 'long_tied';
    case 'short_neat':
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

  const pal = resolveManagerPalette(
    effectiveCfg,
    params.clubPrimary,
    params.clubSecondary,
  );
  const kit = guardClubKitContrast(params.clubPrimary, params.clubSecondary);
  const outfit = effectiveCfg.outfit;
  const isTracksuitOrPolo =
    outfit === 'team_tracksuit' ||
    outfit === 'female_tracksuit' ||
    outfit === 'team_polo' ||
    outfit === 'female_team_polo';

  const { innerMain, topAccent } = resolveManagerOutfitDetail(outfit, kit);

  return {
    avatarConfig: effectiveCfg,
    clubPrimary: params.clubPrimary,
    clubSecondary: params.clubSecondary,
    skinBase: pal.skin.base,
    skinShadow: pal.skin.shadow,
    skinHighlight: pal.skin.highlight,
    skinBlush: pal.skin.blush,
    hairBase: pal.hair.base,
    hairShadow: pal.hair.shadow,
    hairHighlight: pal.hair.highlight,
    hairStyle: effectiveCfg.hairStyle,
    heightTier: 'M',
    isFemale: effectiveCfg.gender === 'female',
    isSkirtOrDress: SKIRT_OUTFITS.has(outfit),
    hasScarf: outfit === 'female_coat_scarf',
    topMain: pal.topMain,
    topShade: isTracksuitOrPolo ? shadeHex(pal.topMain, 0.76) : pal.topShade,
    topHighlight: isTracksuitOrPolo
      ? shadeHex(pal.topMain, 1.18)
      : pal.topHighlight,
    topAccent,
    innerMain,
    bottomMain: pal.bottomMain,
    bottomShade: shadeHex(pal.bottomMain, 0.72),
    bottomHighlight: shadeHex(pal.bottomMain, 1.24),
    shoeMain: pal.shoeMain,
    shoeHighlight: shadeHex(pal.shoeMain, 1.35),
    isPlayerKit: false,
  };
}

export function resolvePlayerNpcAppearance(params: {
  player: Player;
  clubPrimary: string;
  clubSecondary: string;
  roleTag: ClubhouseNpcRoleTag;
  isAcademyYouth: boolean;
  matchdayKit?: boolean;
}): LayeredCharAppearance {
  const {
    player,
    clubPrimary,
    clubSecondary,
    roleTag,
    isAcademyYouth,
    matchdayKit = false,
  } = params;
  const h = hashString(`${player.id}:${player.nationalityCode}`);
  const kit = guardClubKitContrast(clubPrimary, clubSecondary);

  const appearance = resolvePlayerAppearance(player);
  const tokens = getPlayerAppearanceVisualTokens(appearance);

  const isGk = player.position === 'GK';
  const kitPrimary = isGk
    ? '#eab308'
    : isAcademyYouth
      ? shadeHex(kit.primary, 0.88)
      : kit.primary;
  const kitSecondary = isGk ? '#1e293b' : isAcademyYouth ? '#38bdf8' : kit.trim;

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
    beardStyle: tokens.beardStyle,
    appearance,
    isFemale: false,
    isSkirtOrDress: false,
    hasScarf: false,
    topMain: kitPrimary,
    topShade: shadeHex(kitPrimary, 0.74),
    topHighlight: shadeHex(kitPrimary, 1.2),
    topAccent: kitSecondary,
    innerMain: kitSecondary,
    bottomMain: isGk ? '#1e293b' : '#172030',
    bottomShade: '#0d131d',
    bottomHighlight: '#2d3b54',
    shoeMain: h % 2 === 0 ? '#f8fafc' : '#38bdf8',
    shoeHighlight: '#ffffff',
    isPlayerKit: true,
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

/**
 * Deterministic 28x40 chibi formal coach appearance for opponent managers in the stadium tunnel.
 */
export function resolveAiManagerAppearance(params: {
  name: string;
  clubPrimary: string;
  clubSecondary: string;
}): LayeredCharAppearance {
  const h = hashString(`coach:${params.name}`);
  const tones: readonly ManagerSkinToneId[] = ['light', 'peach', 'warm'];
  const skinTone = tones[(h >> 2) % tones.length];
  const hairStyle = OPPONENT_COACH_HAIRS[(h >> 4) % OPPONENT_COACH_HAIRS.length];
  const hairColor =
    OPPONENT_COACH_HAIR_COLORS[(h >> 7) % OPPONENT_COACH_HAIR_COLORS.length];
  const outfit: ManagerOutfitId = h % 2 === 0 ? 'classic_suit' : 'navy_coat';
  return resolveManagerAppearance({
    avatar: {
      gender: 'male',
      skinTone,
      hairStyle,
      hairColor,
      outfit,
    },
    clubPrimary: params.clubPrimary,
    clubSecondary: params.clubSecondary,
    isOutdoorTracksuit: false,
  });
}

// ===========================================================================
// v12.38.0 UNIFIED SD CHIBI RENDERER — one head (V-line skull, jewel eyes, 14 player
// + 11 manager hairstyles, 4 beards) and one figure painter shared with the
// manager avatar and the academy portrait (see sdChibiArt.ts).
// ===========================================================================

/** Head-box origin column; torso = 9..18, arms 7..8 / 19..20, crown on the head row. */
const FIGURE_OX = 6;
/** Sole row of every clubhouse character (rows 35-36 are the shoes). */
const FIGURE_FOOT_Y = PLAYER_FOOT_Y;

/** Torso placement per height tier; the head box sits 14 rows above the collar. */
const FIGURE_TORSO: Readonly<Record<PlayerHeightTier, { torsoTop: number; torsoRows: number }>> = {
  S: { torsoTop: 20, torsoRows: 7 },
  M: { torsoTop: 18, torsoRows: 8 },
  L: { torsoTop: 16, torsoRows: 9 },
};

function resolveHeadPalette(app: LayeredCharAppearance): SdHeadPalette {
  if (app.isPlayerKit && app.appearance) {
    return sdPlayerHeadPalette(app.appearance.skin, app.appearance.hairColor);
  }
  return sdManagerHeadPalette(app.avatarConfig.skinTone, app.avatarConfig.hairColor);
}

function resolveHairKey(app: LayeredCharAppearance): SdHairArtKey {
  if (app.isPlayerKit && app.playerHairStyle) return app.playerHairStyle;
  return sdHairArtKeyForManager(app.avatarConfig.hairStyle);
}

function resolveHeadBase(app: LayeredCharAppearance): Omit<SdHeadSpec, 'view' | 'sway'> {
  const hair = resolveHairKey(app);
  const kit = guardClubKitContrast(app.clubPrimary, app.clubSecondary);
  return {
    hair,
    eye: app.eyeStyle ?? (app.isFemale ? 'gentle' : 'normal'),
    beard: app.isPlayerKit ? (app.beardStyle ?? 'none') : 'none',
    pal: resolveHeadPalette(app),
    female: app.isFemale,
    cap: hair === 'mgr_cap' ? sdCapColors(kit.primary, kit.trim) : undefined,
  };
}

function resolveBodySpec(app: LayeredCharAppearance): SdBodySpec {
  const skin = resolveHeadPalette(app).skin;
  if (app.isPlayerKit) {
    return {
      torso: 'jersey',
      legs: 'kit',
      shoes: 'boot',
      female: false,
      skin,
      top: sdRampFromBase(app.topMain),
      inner: app.innerMain,
      accent: app.topAccent,
      bottom: sdRampFromTriad(app.bottomHighlight, app.bottomMain, app.bottomShade),
      shoe: sdRampFromBase(app.shoeMain),
      sock: sdRampFromBase(app.isGk ? '#1e293b' : app.topMain),
      glove: app.isGk ? '#e2e8f0' : undefined,
      bib: app.bibAccent ? sdRampFromBase(app.bibAccent) : null,
      number: app.jerseyNumberSeed,
      numberColor: app.topAccent,
      shortSleeve: !app.isGk,
    };
  }
  return buildManagerBodySpec({
    outfit: app.avatarConfig.outfit,
    female: app.isFemale,
    skin,
    topMain: app.topMain,
    topShade: app.topShade,
    topHighlight: app.topHighlight,
    innerMain: app.innerMain,
    topAccent: app.topAccent,
    bottomMain: app.bottomMain,
    shoeMain: app.shoeMain,
  });
}

function drawGroundShadow(ctx: CanvasRenderingContext2D): void {
  px(ctx, 7, FIGURE_FOOT_Y + 1, 14, 2, 'rgba(9, 13, 22, 0.36)');
  px(ctx, 9, FIGURE_FOOT_Y, 10, 1, 'rgba(9, 13, 22, 0.2)');
}

/** Paints one 28x40 walk frame (front / back / side facing right) into a PixelGrid. */
function paintChibiFrame(
  g: PixelGrid,
  app: LayeredCharAppearance,
  view: SdView,
  frameIdx: number,
): void {
  const tier = FIGURE_TORSO[app.heightTier] ?? FIGURE_TORSO.M;
  const step = frameIdx === 1 || frameIdx === 3;
  const layout: SdFigureLayout = {
    ox: FIGURE_OX,
    torsoTop: tier.torsoTop + (step ? -1 : 0),
    torsoRows: tier.torsoRows,
  };
  const headY = layout.torsoTop - SD_HEAD_BOX_H;
  const sway = view === 'back' ? (frameIdx === 1 ? 1 : frameIdx === 3 ? -1 : 0) : step ? 1 : 0;
  const head: SdHeadSpec = { ...resolveHeadBase(app), view, sway };
  const body = resolveBodySpec(app);
  const frame = { frame: frameIdx, footY: FIGURE_FOOT_Y };

  paintSdHeadBehind(g, FIGURE_OX, headY, head);
  if (view === 'side') paintSdBodySide(g, layout, body, frame);
  else paintSdBodyFrontBack(g, layout, body, view, frame);
  paintSdHead(g, FIGURE_OX, headY, head);
  g.applyOuterOutline(OUTLINE);
}

function bakeChibiFrame(
  app: LayeredCharAppearance,
  dir: ClubhouseDirection,
  frameIdx: number,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = CHAR_SPRITE_W;
  canvas.height = CHAR_SPRITE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;

  drawGroundShadow(ctx);
  const g = new PixelGrid(CHAR_SPRITE_W, CHAR_SPRITE_H);
  const view: SdView = dir === 'up' ? 'back' : dir === 'down' ? 'front' : 'side';
  paintChibiFrame(g, app, view, frameIdx);

  if (dir === 'left') {
    ctx.save();
    ctx.translate(CHAR_SPRITE_W, 0);
    ctx.scale(-1, 1);
    g.flush(ctx);
    ctx.restore();
  } else {
    g.flush(ctx);
  }
  return canvas;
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
  for (const dir of DIRECTIONS) {
    for (let f = 0; f < 4; f += 1) {
      const c = bakeChibiFrame(app, dir, f);
      if (!c) return null;
      frames[dir].push(c);
    }
  }
  return { heightTier: app.heightTier, frames };
}

/**
 * Sleeping face on the medical-bed pillow (10x9, eyes closed) — same skin / hair
 * ramps and beard as the walking sprite. H = hair, b/s/h/d = skin, L = lash,
 * r = blush, m = lip, z = beard.
 */
const LYING_FACE: readonly string[] = [
  '..HHHHHH..',
  '.HHHHHHHH.',
  'HHHHHHHHHH',
  'HshbbbbssH',
  'bbLLbbLLbs',
  'bbbbbbbbbs',
  'brbbbbbrbs',
  '.bbbmmbbs.',
  '..ssbbss..',
];

function paintLyingFace(g: PixelGrid, x: number, y: number, app: LayeredCharAppearance): void {
  const pal = resolveHeadPalette(app);
  const hairKey = resolveHairKey(app);
  const bald = hairKey === 'bald';
  const beard = app.isPlayerKit ? (app.beardStyle ?? 'none') : 'none';
  const beardTone = mixSdArtHex(pal.skin.sh, pal.hair.sh, 0.45);
  for (let r = 0; r < LYING_FACE.length; r += 1) {
    const row = LYING_FACE[r];
    for (let c = 0; c < row.length; c += 1) {
      const ch = row[c];
      let col: string | null = null;
      if (ch === 'H') {
        if (bald) col = r === 0 || (r === 1 && c > 2) ? pal.skin.base : r <= 1 ? pal.skin.hi : pal.skin.base;
        else if (hairKey === 'mgr_cap') col = r === 2 ? sdRampFromBase(app.clubPrimary).sh : app.clubPrimary;
        else col = r === 0 && c < 5 ? pal.hair.hi : r === 2 ? pal.hair.sh : (c + r) % 4 === 0 ? pal.hair.sh : pal.hair.base;
      } else if (ch === 'h') col = pal.skin.hi;
      else if (ch === 'b') col = pal.skin.base;
      else if (ch === 's') col = pal.skin.sh;
      else if (ch === 'd') col = pal.skin.deep;
      else if (ch === 'L') col = SD_EYE_COLORS.lash;
      else if (ch === 'r') col = pal.blush;
      else if (ch === 'm') col = pal.lip;
      if (!col) continue;
      if (beard !== 'none' && r >= 6) {
        const isEdge = c <= 1 || c >= 8 || r === 8;
        if (beard === 'full_beard' && ch !== 'm') col = r === 6 && c >= 3 && c <= 6 ? col : pal.hair.base;
        else if (beard === 'goatee' && r >= 7 && c >= 3 && c <= 6 && ch !== 'm') col = pal.hair.base;
        else if (beard === 'stubble' && isEdge && ch !== 'm') col = beardTone;
      }
      g.set(x + c, y + r, col);
    }
  }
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
  const g = new PixelGrid(32, 14);

  // blanket (4-tone sky ramp) with the kit collar peeking out
  const blanket = { hi: '#bae6fd', base: '#38bdf8', sh: '#0284c7', deep: '#075985' };
  const top = 3 + breath;
  for (let bx = 12; bx <= 27; bx += 1) {
    for (let by = top; by <= 9; by += 1) {
      const fold = bx === 19 || bx === 20;
      g.set(bx, by, by === top ? blanket.hi : by === 9 ? blanket.sh : fold && by > top + 1 ? blanket.sh : blanket.base);
    }
  }
  for (let by = top; by <= 9; by += 1) {
    g.set(11, by, by === top ? sdRampFromBase(app.topMain).hi : app.topMain);
    g.set(12, by, by === top ? app.topAccent : sdRampFromBase(app.topMain).sh);
  }
  // ice pack on the injured knee
  for (let ix = 22; ix <= 25; ix += 1) {
    g.set(ix, top - 2, ix === 22 ? '#ffffff' : '#e0f2fe');
    g.set(ix, top - 1, ix === 25 ? '#0ea5e9' : '#7dd3fc');
  }
  paintLyingFace(g, 1, 1, app);
  g.applyOuterOutline(OUTLINE);

  ctx.save();
  ctx.translate(x + 1, y);
  g.flush(ctx);
  ctx.restore();
}

/**
 * Dialogue / tunnel close-up: a native head-and-shoulders bust painted at half the
 * canvas resolution with the same head art as the walking sprite, then 2x upscaled.
 */
export function drawNpcPortraitCanvas(
  canvas: HTMLCanvasElement,
  app: LayeredCharAppearance,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const scale = canvas.width >= 40 ? 2 : 1;
  const w = Math.max(20, Math.floor(canvas.width / scale));
  const h = Math.max(20, Math.floor(canvas.height / scale));
  const g = new PixelGrid(w, h);
  const ox = Math.round(w / 2) - 8;
  const oy = 4;
  const head: SdHeadSpec = { ...resolveHeadBase(app), view: 'front', sway: 0 };
  paintSdHeadBehind(g, ox, oy, head);
  paintSdBust(g, ox + 7, oy + SD_HEAD_BOX_H - 1, h - 1, resolveBodySpec(app));
  paintSdHead(g, ox, oy, head);
  g.applyOuterOutline(OUTLINE);

  const sx = canvas.width / w;
  const sy = canvas.height / h;
  for (let yy = 0; yy < h; yy += 1) {
    for (let xx = 0; xx < w; xx += 1) {
      const c = g.get(xx, yy);
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(Math.floor(xx * sx), Math.floor(yy * sy), Math.ceil(sx), Math.ceil(sy));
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
