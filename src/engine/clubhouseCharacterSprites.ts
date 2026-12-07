import {
  getManagerAvatarRects,
  guardClubKitContrast,
  normalizeAvatarForGender,
  resolveManagerPalette,
  type PixelManagerAvatarRects,
} from '../components/common/PixelManagerAvatar';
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
import {
  getPlayerAppearanceVisualTokens,
  resolvePlayerAppearance,
} from './playerAppearanceEngine';

export const CHAR_SPRITE_W = 28;
export const CHAR_SPRITE_H = 40;
const MANAGER_Y_OFFSET = 4;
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

function drawAvatarRects(
  ctx: CanvasRenderingContext2D,
  rects: PixelManagerAvatarRects,
  offsetX = 0,
  offsetY = 0,
): void {
  for (const r of rects.rects) {
    ctx.fillStyle = r.fill;
    ctx.fillRect(Math.round(r.x + offsetX), Math.round(r.y + offsetY), r.w, 1);
  }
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

  let innerMain = '#f8fafc';
  let topAccent = kit.trim;
  if (outfit === 'female_coat_scarf') {
    innerMain = '#be123c';
    topAccent = '#fb7185';
  } else if (outfit === 'female_knit_skirt') {
    innerMain = '#ffffff';
    topAccent = '#b91c1c';
  } else if (outfit === 'female_trench') {
    innerMain = '#27232c';
    topAccent = '#78522d';
  } else if (outfit === 'female_cardigan') {
    innerMain = '#f8fafc';
    topAccent = '#fde68a';
  } else if (outfit === 'female_blazer') {
    innerMain = '#f8fafc';
    topAccent = '#f43f5e';
  } else if (outfit === 'navy_coat') {
    innerMain = '#1e293b';
    topAccent = '#94a3b8';
  } else if (outfit === 'classic_suit' || outfit === 'tuxedo') {
    innerMain = '#f8fafc';
    topAccent = kit.primary;
  }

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
// PLAYER UNIQUE CHIBI RENDERER (HEIGHT S/M/L, 5 EYES, 14 HAIRSTYLES, 3-TONE)
// ===========================================================================

function getPlayerVerticalLayout(heightTier: PlayerHeightTier, bob: number) {
  const m = PLAYER_HEIGHT_PIXEL_METRICS[heightTier];
  const footY = PLAYER_FOOT_Y;
  const shortsTopY = footY - m.legH + 1 + bob;
  const torsoTopY = shortsTopY - m.torsoH;
  const neckY = torsoTopY - 1;
  const headTopY = m.headTopY + bob;
  return {
    metrics: m,
    footY,
    shortsTopY,
    torsoTopY,
    neckY,
    headTopY,
  };
}

function paintPlayerFrontEyes(
  g: PixelGrid,
  headTopY: number,
  eyeStyle: PlayerEyeStyleId,
  skin: LayeredCharAppearance,
): void {
  const eyeY = headTopY + 7; // matches headTopY=7 -> y=14 (center of 15px chibi face!)
  const browY = eyeY - 1;
  const mouthY = headTopY + 12;

  if (eyeStyle === 'narrow') {
    // Sleek almond eyes + clean level brow
    g.span(browY, 9, 11, '#261e24');
    g.span(browY, 16, 18, '#261e24');
    // Left eye
    g.span(eyeY, 9, 11, OUTLINE);
    g.span(eyeY + 1, 9, 11, '#161822');
    g.set(9, eyeY + 1, '#ffffff');
    g.set(10, eyeY + 1, '#e2e8f0');
    // Right eye
    g.span(eyeY, 16, 18, OUTLINE);
    g.span(eyeY + 1, 16, 18, '#161822');
    g.set(18, eyeY + 1, '#ffffff');
    g.set(17, eyeY + 1, '#e2e8f0');
    g.span(mouthY, 13, 14, '#a97464');
    return;
  }

  if (eyeStyle === 'sharp') {
    // Focused angled brow (inner edge drops 1px) + intense sharp iris
    g.span(browY - 1, 9, 10, OUTLINE);
    g.set(11, browY, OUTLINE);
    g.span(browY - 1, 17, 18, OUTLINE);
    g.set(16, browY, OUTLINE);
    // Left eye
    g.set(9, eyeY, '#ffffff');
    g.set(9, eyeY + 1, '#dbe4ee');
    g.fillRect(10, eyeY, 2, 2, '#141724');
    g.set(10, eyeY, '#ffffff');
    // Right eye
    g.set(18, eyeY, '#ffffff');
    g.set(18, eyeY + 1, '#dbe4ee');
    g.fillRect(16, eyeY, 2, 2, '#141724');
    g.set(17, eyeY, '#ffffff');
    g.span(mouthY, 13, 14, '#9a6859');
    return;
  }

  if (eyeStyle === 'gentle') {
    // Soft raised arch brow + warm rounded iris + gentle blush/smile
    g.span(browY - 1, 9, 11, '#36292e');
    g.span(browY - 1, 16, 18, '#36292e');
    // Left eye
    g.fillRect(9, eyeY, 1, 3, '#ffffff');
    g.fillRect(10, eyeY, 2, 3, '#1a1726');
    g.set(10, eyeY, '#ffffff');
    g.set(11, eyeY + 2, '#475569');
    // Right eye
    g.fillRect(18, eyeY, 1, 3, '#ffffff');
    g.fillRect(16, eyeY, 2, 3, '#1a1726');
    g.set(17, eyeY, '#ffffff');
    g.set(16, eyeY + 2, '#475569');
    g.set(8, mouthY - 1, skin.skinBlush);
    g.set(19, mouthY - 1, skin.skinBlush);
    g.span(mouthY, 13, 14, '#b87670');
    return;
  }

  if (eyeStyle === 'wide') {
    // Expressive tall bright eyes with dual catchlight
    g.span(browY - 1, 9, 11, OUTLINE);
    g.span(browY - 1, 16, 18, OUTLINE);
    // Left eye
    g.fillRect(9, eyeY - 1, 1, 4, '#ffffff');
    g.fillRect(10, eyeY - 1, 2, 4, '#161822');
    g.set(10, eyeY - 1, '#ffffff');
    g.set(11, eyeY + 2, '#3b82f6');
    // Right eye
    g.fillRect(18, eyeY - 1, 1, 4, '#ffffff');
    g.fillRect(16, eyeY - 1, 2, 4, '#161822');
    g.set(17, eyeY - 1, '#ffffff');
    g.set(16, eyeY + 2, '#3b82f6');
    g.span(mouthY, 13, 14, '#c07a72');
    return;
  }

  // 'normal': balanced crisp PixelManagerAvatar-DNA eyes
  g.span(browY, 9, 11, OUTLINE);
  g.span(browY, 16, 18, OUTLINE);
  g.fillRect(9, eyeY, 1, 3, '#ffffff');
  g.set(9, eyeY + 2, '#dbe4ee');
  g.fillRect(10, eyeY, 2, 3, '#161822');
  g.set(10, eyeY, '#e2e8f0');
  g.set(11, eyeY + 2, '#334155');

  g.fillRect(18, eyeY, 1, 3, '#ffffff');
  g.set(18, eyeY + 2, '#dbe4ee');
  g.fillRect(16, eyeY, 2, 3, '#161822');
  g.set(17, eyeY, '#e2e8f0');
  g.set(16, eyeY + 2, '#334155');
  g.span(mouthY, 13, 14, '#a97464');
}

function paintPlayerSideEye(
  g: PixelGrid,
  headTopY: number,
  eyeStyle: PlayerEyeStyleId,
): void {
  const eyeY = headTopY + 7;
  const browY = eyeY - 1;
  const mouthY = headTopY + 12;

  if (eyeStyle === 'narrow') {
    g.span(browY, 16, 18, '#261e24');
    g.span(eyeY, 16, 19, OUTLINE);
    g.span(eyeY + 1, 17, 19, '#161822');
    g.set(17, eyeY + 1, '#ffffff');
    g.set(19, eyeY + 1, '#ffffff');
    g.set(19, mouthY, '#a97464');
    return;
  }

  if (eyeStyle === 'sharp') {
    g.span(browY - 1, 16, 17, OUTLINE);
    g.set(18, browY, OUTLINE);
    g.fillRect(17, eyeY, 2, 2, '#141724');
    g.set(17, eyeY, '#ffffff');
    g.fillRect(19, eyeY, 1, 2, '#ffffff');
    g.set(19, mouthY, '#9a6859');
    return;
  }

  if (eyeStyle === 'wide') {
    g.span(browY - 1, 16, 18, OUTLINE);
    g.fillRect(17, eyeY - 1, 2, 4, '#161822');
    g.set(17, eyeY - 1, '#ffffff');
    g.fillRect(19, eyeY - 1, 1, 4, '#ffffff');
    g.set(19, mouthY, '#c07a72');
    return;
  }

  g.span(eyeStyle === 'gentle' ? browY - 1 : browY, 16, 18, OUTLINE);
  g.fillRect(17, eyeY, 2, 3, '#161822');
  g.set(17, eyeY, '#e2e8f0');
  g.set(18, eyeY + 2, '#334155');
  g.fillRect(19, eyeY, 1, 3, '#ffffff');
  g.set(19, mouthY, eyeStyle === 'gentle' ? '#b87670' : '#a97464');
}

function paintPlayerFrontHair(
  g: PixelGrid,
  headTopY: number,
  style: PlayerHairStyleId,
  app: LayeredCharAppearance,
): void {
  const hy = headTopY;
  const { hairBase, hairHighlight, hairShadow, skinBase, skinHighlight, skinShadow } =
    app;

  if (style === 'bald') {
    g.span(hy - 1, 9, 18, skinBase);
    g.span(hy, 7, 20, skinBase);
    g.span(hy + 1, 6, 21, skinBase);
    g.fillRect(10, hy, 3, 2, skinHighlight);
    g.span(hy, 10, 11, '#ffffff');
    g.fillRect(7, hy + 2, 1, 3, skinShadow);
    g.fillRect(20, hy + 2, 1, 3, skinShadow);
    return;
  }

  if (style === 'buzz') {
    g.span(hy - 1, 8, 19, hairBase);
    g.span(hy, 7, 20, hairBase);
    g.span(hy + 1, 6, 21, hairBase);
    g.span(hy + 2, 6, 21, hairBase);
    g.span(hy + 3, 7, 20, hairShadow);
    g.span(hy, 9, 18, hairHighlight);
    return;
  }

  if (style === 'fade_top') {
    // High tapered skin-fade sides + sculpted dense flat/curly crown
    g.span(hy + 1, 6, 7, skinShadow);
    g.span(hy + 2, 6, 7, skinShadow);
    g.span(hy + 1, 20, 21, skinShadow);
    g.span(hy + 2, 20, 21, skinShadow);
    g.span(hy - 3, 9, 18, hairHighlight);
    g.span(hy - 2, 8, 19, hairBase);
    g.span(hy - 1, 8, 19, hairBase);
    g.span(hy, 8, 19, hairBase);
    g.span(hy + 1, 8, 19, hairBase);
    g.span(hy + 2, 8, 19, hairShadow);
    g.set(10, hy - 2, hairHighlight);
    g.set(14, hy - 2, hairHighlight);
    g.set(17, hy - 2, hairHighlight);
    return;
  }

  if (style === 'afro') {
    // Big signature spherical afro halo framing crown & cheeks
    g.span(hy - 3, 7, 20, hairBase);
    g.span(hy - 2, 5, 22, hairBase);
    g.span(hy - 1, 4, 23, hairBase);
    for (let y = hy; y <= hy + 5; y += 1) {
      g.span(y, 4, 23, hairBase);
    }
    g.span(hy + 6, 5, 7, hairShadow);
    g.span(hy + 6, 20, 22, hairShadow);
    g.span(hy + 7, 5, 6, hairShadow);
    g.span(hy + 7, 21, 22, hairShadow);
    // Textured afro curl speculars
    g.set(8, hy - 2, hairHighlight);
    g.set(14, hy - 2, hairHighlight);
    g.set(19, hy - 1, hairHighlight);
    g.set(6, hy, hairHighlight);
    g.set(21, hy, hairHighlight);
    g.span(hy + 2, 8, 19, hairShadow);
    return;
  }

  if (style === 'spiky') {
    g.span(hy - 3, 10, 11, hairHighlight);
    g.span(hy - 3, 15, 16, hairHighlight);
    g.span(hy - 2, 9, 12, hairBase);
    g.span(hy - 2, 13, 18, hairBase);
    g.span(hy - 1, 7, 20, hairBase);
    g.span(hy, 6, 21, hairBase);
    g.span(hy + 1, 6, 21, hairBase);
    g.span(hy + 2, 7, 20, hairShadow);
    g.set(8, hy - 1, hairHighlight);
    g.set(13, hy - 2, hairHighlight);
    g.set(18, hy - 1, hairHighlight);
    // Spiky jagged fringe
    g.fillRect(8, hy + 3, 2, 2, hairBase);
    g.fillRect(12, hy + 3, 3, 2, hairBase);
    g.fillRect(17, hy + 3, 2, 2, hairBase);
    return;
  }

  if (style === 'curly') {
    g.span(hy - 3, 8, 19, hairBase);
    g.span(hy - 2, 6, 21, hairBase);
    g.span(hy - 1, 5, 22, hairBase);
    g.span(hy, 5, 22, hairBase);
    g.span(hy + 1, 5, 22, hairBase);
    g.span(hy + 2, 6, 21, hairBase);
    // Curly puffs & frosted tip highlights
    g.set(8, hy - 2, hairHighlight);
    g.set(12, hy - 2, hairHighlight);
    g.set(17, hy - 2, hairHighlight);
    g.set(6, hy, hairHighlight);
    g.set(14, hy, hairHighlight);
    g.set(20, hy, hairHighlight);
    // Scalloped curly bangs
    g.fillRect(7, hy + 3, 3, 2, hairBase);
    g.fillRect(11, hy + 3, 4, 2, hairBase);
    g.fillRect(16, hy + 3, 3, 2, hairBase);
    g.set(9, hy + 4, hairHighlight);
    g.set(14, hy + 4, hairHighlight);
    g.set(18, hy + 4, hairHighlight);
    return;
  }

  if (style === 'two_block') {
    // Sleek fuller rounded top + straight soft Korean/Japanese fringe + clean temple taper
    g.span(hy - 2, 7, 20, hairBase);
    g.span(hy - 1, 6, 21, hairBase);
    g.span(hy, 5, 22, hairBase);
    g.span(hy + 1, 5, 22, hairBase);
    g.span(hy + 2, 5, 22, hairBase);
    g.span(hy + 3, 6, 21, hairBase);
    // Clean straight micro-layered bangs just above eyebrows
    g.span(hy + 4, 7, 20, hairBase);
    g.set(11, hy + 4, hairShadow);
    g.set(16, hy + 4, hairShadow);
    g.span(hy, 8, 12, hairHighlight);
    g.span(hy, 15, 19, hairHighlight);
    // Tapered clean ear-framing sideburns
    g.fillRect(5, hy + 3, 2, 3, hairShadow);
    g.fillRect(21, hy + 3, 2, 3, hairShadow);
    return;
  }

  if (style === 'parted') {
    g.span(hy - 2, 7, 20, hairBase);
    g.span(hy - 1, 6, 21, hairBase);
    g.span(hy, 6, 21, hairBase);
    g.span(hy + 1, 6, 21, hairBase);
    g.span(hy + 2, 6, 21, hairBase);
    // Crisp 6:4 parting gap
    g.fillRect(15, hy + 2, 2, 3, skinBase);
    g.span(hy + 3, 7, 14, hairBase);
    g.span(hy + 4, 8, 13, hairBase);
    g.span(hy + 3, 17, 20, hairBase);
    g.span(hy + 4, 18, 20, hairBase);
    g.span(hy, 8, 13, hairHighlight);
    g.span(hy, 16, 19, hairHighlight);
    return;
  }

  if (style === 'swept_back') {
    g.span(hy - 3, 9, 18, hairBase);
    g.span(hy - 2, 7, 20, hairBase);
    g.span(hy - 1, 6, 21, hairBase);
    g.span(hy, 6, 21, hairBase);
    g.span(hy + 1, 6, 21, hairShadow);
    g.span(hy - 2, 10, 17, hairHighlight);
    g.span(hy - 1, 9, 18, hairHighlight);
    g.fillRect(6, hy + 2, 2, 3, hairShadow);
    g.fillRect(20, hy + 2, 2, 3, hairShadow);
    return;
  }

  if (style === 'braids') {
    // Cornrows across crown + sculpted side braids hanging past cheeks
    g.span(hy - 2, 8, 19, hairBase);
    g.span(hy - 1, 6, 21, hairBase);
    g.span(hy, 6, 21, hairBase);
    g.span(hy + 1, 6, 21, hairBase);
    g.span(hy + 2, 6, 21, hairShadow);
    // Distinct cornrow ridges
    g.fillRect(9, hy - 2, 1, 5, hairShadow);
    g.fillRect(13, hy - 2, 2, 5, hairShadow);
    g.fillRect(18, hy - 2, 1, 5, hairShadow);
    // Hanging side braids on both temples
    g.fillRect(5, hy + 2, 2, 11, hairBase);
    g.set(5, hy + 6, hairHighlight);
    g.set(6, hy + 9, hairShadow);
    g.set(5, hy + 11, hairHighlight);
    g.fillRect(21, hy + 2, 2, 11, hairBase);
    g.set(22, hy + 6, hairHighlight);
    g.set(21, hy + 9, hairShadow);
    g.set(22, hy + 11, hairHighlight);
    return;
  }

  if (style === 'dreads') {
    // Voluminous bundled dreadlocks draping past jaw & shoulders
    g.span(hy - 2, 7, 20, hairBase);
    g.span(hy - 1, 5, 22, hairBase);
    g.span(hy, 5, 22, hairBase);
    g.span(hy + 1, 5, 22, hairBase);
    g.span(hy + 2, 6, 21, hairShadow);
    g.set(9, hy - 1, hairHighlight);
    g.set(14, hy - 1, hairHighlight);
    g.set(18, hy - 1, hairHighlight);
    // Thick side dread bundles framing head
    g.fillRect(3, hy + 2, 3, 12, hairBase);
    g.fillRect(4, hy + 5, 1, 8, hairShadow);
    g.set(4, hy + 12, hairHighlight);
    g.fillRect(22, hy + 2, 3, 12, hairBase);
    g.fillRect(23, hy + 5, 1, 8, hairShadow);
    g.set(23, hy + 12, hairHighlight);
    return;
  }

  if (style === 'long_flow') {
    // Sleek parted crown + lush shoulder-length locks framing both sides
    g.span(hy - 2, 7, 20, hairBase);
    g.span(hy - 1, 6, 21, hairBase);
    g.span(hy, 5, 22, hairBase);
    g.span(hy + 1, 5, 22, hairBase);
    g.span(hy + 2, 5, 22, hairBase);
    g.fillRect(14, hy + 2, 1, 2, skinBase);
    g.span(hy, 8, 12, hairHighlight);
    g.span(hy, 16, 19, hairHighlight);
    // Flowing cheek/shoulder locks
    g.fillRect(4, hy + 3, 3, 12, hairBase);
    g.fillRect(5, hy + 6, 1, 6, hairHighlight);
    g.fillRect(4, hy + 13, 2, 3, hairShadow);
    g.fillRect(21, hy + 3, 3, 12, hairBase);
    g.fillRect(22, hy + 6, 1, 6, hairHighlight);
    g.fillRect(22, hy + 13, 2, 3, hairShadow);
    return;
  }

  if (style === 'ponytail') {
    // Swept-back crown + visible elastic & tail draping behind right side
    g.span(hy - 2, 8, 19, hairBase);
    g.span(hy - 1, 6, 21, hairBase);
    g.span(hy, 6, 21, hairBase);
    g.span(hy + 1, 6, 21, hairShadow);
    g.span(hy - 1, 9, 18, hairHighlight);
    // Side ponytail tail peeking cleanly behind ear
    g.set(20, hy + 5, '#e2e8f0');
    g.fillRect(21, hy + 5, 3, 9, hairBase);
    g.fillRect(22, hy + 6, 1, 5, hairHighlight);
    g.fillRect(22, hy + 12, 2, 3, hairShadow);
    return;
  }

  // 'short_neat' (default clean athletic football cut)
  g.span(hy - 2, 8, 19, hairBase);
  g.span(hy - 1, 6, 21, hairBase);
  g.span(hy, 5, 22, hairBase);
  g.span(hy + 1, 5, 22, hairBase);
  g.span(hy + 2, 6, 21, hairBase);
  g.span(hy + 3, 7, 9, hairBase);
  g.span(hy + 3, 11, 16, hairBase);
  g.span(hy + 3, 18, 20, hairBase);
  g.span(hy, 9, 12, hairHighlight);
  g.span(hy, 15, 18, hairHighlight);
  g.fillRect(5, hy + 3, 2, 2, hairShadow);
  g.fillRect(21, hy + 3, 2, 2, hairShadow);
}

function paintPlayerSideHair(
  g: PixelGrid,
  headTopY: number,
  style: PlayerHairStyleId,
  app: LayeredCharAppearance,
  trail: number,
): void {
  const hy = headTopY;
  const { hairBase, hairHighlight, hairShadow, skinBase, skinHighlight, skinShadow } =
    app;

  if (style === 'bald') {
    g.span(hy - 1, 9, 16, skinBase);
    g.span(hy, 8, 17, skinBase);
    g.span(hy + 1, 11, 14, skinHighlight);
    g.span(hy + 1, 12, 13, '#ffffff');
    g.span(hy + 8, 7, 8, skinShadow);
    return;
  }

  if (style === 'buzz') {
    g.span(hy - 1, 9, 17, hairBase);
    g.span(hy, 7, 18, hairBase);
    g.span(hy + 1, 6, 19, hairBase);
    g.span(hy + 2, 6, 19, hairBase);
    g.span(hy, 10, 16, hairHighlight);
    g.fillRect(6, hy + 3, 4, 6, hairShadow);
    return;
  }

  if (style === 'fade_top') {
    g.span(hy - 3, 8, 18, hairHighlight);
    g.span(hy - 2, 7, 19, hairBase);
    g.span(hy - 1, 7, 19, hairBase);
    g.span(hy, 7, 19, hairBase);
    g.span(hy + 1, 7, 18, hairShadow);
    // Tapered skin-fade nape & temple
    g.fillRect(6, hy + 2, 3, 5, skinShadow);
    g.span(hy + 2, 9, 13, hairShadow);
    return;
  }

  if (style === 'afro') {
    g.span(hy - 3, 6, 19, hairBase);
    g.span(hy - 2, 4, 21, hairBase);
    for (let y = hy - 1; y <= hy + 5; y += 1) {
      g.span(y, 4, 20, hairBase);
    }
    g.fillRect(4, hy + 6, 5, 5, hairShadow);
    g.set(8, hy - 2, hairHighlight);
    g.set(14, hy - 1, hairHighlight);
    g.set(6, hy + 1, hairHighlight);
    return;
  }

  if (style === 'spiky') {
    g.span(hy - 3, 10, 12, hairHighlight);
    g.span(hy - 3, 15, 17, hairHighlight);
    g.span(hy - 2, 8, 18, hairBase);
    g.span(hy - 1, 6, 19, hairBase);
    g.span(hy, 6, 19, hairBase);
    g.span(hy + 1, 6, 19, hairBase);
    g.fillRect(6, hy + 2, 4, 7, hairShadow);
    g.span(hy + 2, 14, 19, hairBase);
    return;
  }

  if (style === 'swept_back') {
    g.span(hy - 3, 9, 17, hairBase);
    g.span(hy - 2, 7, 19, hairBase);
    g.span(hy - 1, 6, 19, hairBase);
    g.span(hy, 6, 19, hairBase);
    g.span(hy - 1, 9, 17, hairHighlight);
    g.fillRect(6, hy + 1, 4, 8, hairBase);
    g.fillRect(6, hy + 7, 4, 3, hairShadow);
    return;
  }

  if (style === 'ponytail') {
    // Sleek crown + elastic + flowing high/mid ponytail swishing back
    g.span(hy - 2, 9, 17, hairBase);
    g.span(hy - 1, 7, 19, hairBase);
    g.span(hy, 6, 19, hairBase);
    g.span(hy + 1, 6, 19, hairShadow);
    g.span(hy, 9, 17, hairHighlight);
    g.fillRect(6, hy + 2, 4, 6, hairBase);
    // Elastic + swishing ponytail behind head
    g.set(5, hy + 3, '#e2e8f0');
    const pDrop = trail;
    g.span(hy + 3 + pDrop, 2, 5, hairBase);
    g.span(hy + 4 + pDrop, 1, 5, hairBase);
    g.span(hy + 5 + pDrop, 1, 4, hairHighlight);
    g.span(hy + 6 + pDrop, 2, 4, hairBase);
    g.span(hy + 7 + pDrop, 2, 4, hairBase);
    g.span(hy + 8 + pDrop, 3, 5, hairShadow);
    g.span(hy + 9 + pDrop, 3, 5, hairShadow);
    return;
  }

  if (style === 'long_flow' || style === 'dreads' || style === 'braids') {
    g.span(hy - 2, 9, 17, hairBase);
    g.span(hy - 1, 7, 19, hairBase);
    g.span(hy, 5, 20, hairBase);
    g.span(hy + 1, 5, 20, hairBase);
    g.span(hy + 2, 5, 19, hairBase);
    g.span(hy, 9, 16, hairHighlight);
    // Cascading drape down back of neck & shoulder
    const len = style === 'long_flow' ? 14 : 12;
    for (let dy = 3; dy <= len; dy += 1) {
      g.span(hy + dy, 4 - trail, 9, dy > len - 3 ? hairShadow : hairBase);
      if (style === 'dreads' && dy % 3 === 0) {
        g.set(5 - trail, hy + dy, hairHighlight);
      } else if (style === 'braids' && dy % 2 === 0) {
        g.set(6 - trail, hy + dy, hairHighlight);
      }
    }
    if (style === 'long_flow') {
      g.span(hy + 7, 5 - trail, 7 - trail, hairHighlight);
      g.fillRect(10, hy + 5, 2, 6, hairBase);
    }
    return;
  }

  // 'short_neat', 'two_block', 'parted', 'curly'
  g.span(hy - 2, 9, 17, hairBase);
  g.span(hy - 1, 7, 19, hairBase);
  g.span(hy, 6, 20, hairBase);
  g.span(hy + 1, 5, 20, hairBase);
  g.span(hy + 2, 5, 20, hairBase);
  g.span(hy + 3, 5, 20, hairBase);
  g.span(hy, 9, 16, hairHighlight);
  g.fillRect(5, hy + 4, 5, 5, hairBase);
  g.fillRect(6, hy + 8, 4, 2, hairShadow);
  if (style === 'two_block') {
    g.span(hy + 4, 15, 20, hairBase);
    g.fillRect(10, hy + 4, 2, 3, hairShadow);
  } else if (style === 'curly') {
    g.span(hy - 3, 8, 17, hairBase);
    g.set(9, hy - 2, hairHighlight);
    g.set(16, hy - 2, hairHighlight);
    g.span(hy + 4, 16, 19, hairBase);
  } else {
    g.span(hy + 4, 16, 19, hairBase);
    g.fillRect(11, hy + 4, 2, 4, hairBase);
  }
}

function paintPlayerBackHair(
  g: PixelGrid,
  headTopY: number,
  style: PlayerHairStyleId,
  app: LayeredCharAppearance,
  hairSway: number,
): void {
  const hy = headTopY;
  const { hairBase, hairHighlight, hairShadow, skinBase, skinHighlight, skinShadow } =
    app;

  if (style === 'bald') {
    g.span(hy - 1, 9, 18, skinBase);
    g.span(hy, 8, 19, skinBase);
    g.span(hy + 1, 7, 20, skinBase);
    for (let y = hy + 2; y <= hy + 9; y += 1) {
      g.span(y, 6, 21, skinBase);
    }
    g.span(hy + 10, 7, 20, skinBase);
    g.span(hy + 11, 8, 19, skinShadow);
    g.span(hy + 12, 10, 17, skinShadow);
    g.span(hy + 1, 10, 14, skinHighlight);
    g.span(hy + 1, 11, 12, '#ffffff');
    return;
  }

  // Base full rounded anime back dome
  g.span(hy - 1, 9, 18, hairBase);
  g.span(hy, 7, 20, hairBase);
  g.span(hy + 1, 6, 21, hairBase);
  for (let y = hy + 2; y <= hy + 9; y += 1) {
    g.span(y, 5, 22, hairBase);
  }
  g.span(hy + 10, 6, 21, hairBase);
  g.span(hy + 11, 7, 20, hairShadow);
  g.span(hy + 12, 9, 18, hairShadow);
  g.span(hy + 1, 9, 12, hairHighlight);
  g.span(hy + 1, 15, 18, hairHighlight);
  g.span(hy + 2, 11, 16, hairHighlight);

  if (style === 'fade_top') {
    g.span(hy - 3, 9, 18, hairHighlight);
    g.span(hy - 2, 8, 19, hairBase);
    for (let y = hy + 7; y <= hy + 11; y += 1) {
      g.span(y, 6, 21, skinShadow);
    }
    g.span(hy + 7, 10, 17, hairShadow);
    return;
  }

  if (style === 'afro') {
    g.span(hy - 3, 7, 20, hairBase);
    g.span(hy - 2, 5, 22, hairBase);
    for (let y = hy - 1; y <= hy + 8; y += 1) {
      g.span(y, 4, 23, hairBase);
    }
    g.set(9, hy - 2, hairHighlight);
    g.set(16, hy - 1, hairHighlight);
    g.set(6, hy + 2, hairHighlight);
    g.set(21, hy + 2, hairHighlight);
    return;
  }

  if (style === 'spiky') {
    g.span(hy - 3, 10, 11, hairHighlight);
    g.span(hy - 3, 15, 16, hairHighlight);
    g.span(hy - 2, 8, 19, hairBase);
    return;
  }

  if (style === 'curly') {
    g.span(hy - 2, 8, 19, hairBase);
    g.set(6, hy, hairBase);
    g.set(21, hy, hairBase);
    g.span(hy - 1, 10, 17, hairHighlight);
    return;
  }

  if (style === 'ponytail') {
    g.span(hy + 7, 12, 15, '#e2e8f0');
    for (let y = hy + 8; y <= hy + 15; y += 1) {
      g.span(y, 11 + hairSway, 16 + hairSway, y >= hy + 13 ? hairShadow : hairBase);
    }
    g.span(hy + 10, 12 + hairSway, 15 + hairSway, hairHighlight);
    return;
  }

  if (style === 'long_flow' || style === 'dreads' || style === 'braids') {
    const endDy = style === 'long_flow' ? 18 : 16;
    for (let dy = 11; dy <= endDy; dy += 1) {
      g.span(hy + dy, 6 + hairSway, 21 + hairSway, dy >= endDy - 2 ? hairShadow : hairBase);
    }
    if (style === 'dreads' || style === 'braids') {
      g.fillRect(10 + hairSway, hy + 11, 1, 6, hairShadow);
      g.fillRect(14 + hairSway, hy + 11, 1, 6, hairShadow);
      g.fillRect(18 + hairSway, hy + 11, 1, 6, hairShadow);
      g.set(8 + hairSway, hy + 13, hairHighlight);
      g.set(16 + hairSway, hy + 13, hairHighlight);
    } else {
      g.fillRect(10 + hairSway, hy + 11, 1, 6, hairShadow);
      g.fillRect(17 + hairSway, hy + 11, 1, 6, hairShadow);
      g.span(hy + 13, 7 + hairSway, 9 + hairSway, hairHighlight);
      g.span(hy + 13, 18 + hairSway, 20 + hairSway, hairHighlight);
    }
    return;
  }

  if (style === 'two_block') {
    // Crisp undercut taper at lower nape
    g.span(hy + 10, 7, 20, hairShadow);
    g.span(hy + 11, 9, 18, hairShadow);
  }
}

function drawChibiPlayerFrontView(
  ctx: CanvasRenderingContext2D,
  app: LayeredCharAppearance,
  frameIdx: number,
): void {
  const stepLeft = frameIdx === 1;
  const stepRight = frameIdx === 3;
  const bob = stepLeft || stepRight ? -1 : 0;
  const L = getPlayerVerticalLayout(app.heightTier, bob);
  const { footY, shortsTopY, torsoTopY, neckY, headTopY } = L;

  // 1) Ground shadow at fixed footY = 36 (rows 37..38)
  px(ctx, 7, 37, 14, 2, 'rgba(9, 13, 22, 0.36)');
  px(ctx, 9, 36, 10, 1, 'rgba(9, 13, 22, 0.2)');

  const g = new PixelGrid(CHAR_SPRITE_W, CHAR_SPRITE_H);

  // 2) Back hair layer (for long_flow / dreads / ponytail)
  if (app.playerHairStyle === 'long_flow' || app.playerHairStyle === 'dreads') {
    g.fillRect(5, headTopY + 5, 18, 12, app.hairShadow);
    g.fillRect(6, headTopY + 5, 16, 11, app.hairBase);
  }

  // 3) Grounded football boots + socks + calves + shorts (scaled by height tier)
  const paintFrontLeg = (lx: number, lift: number, isLifted: boolean) => {
    const legSpan = footY - shortsTopY; // 4 ('S'), 5 ('M'), 7 ('L')
    const cleatTop = footY - 1 + lift;
    const sockTop = cleatTop - 1;
    const calfTop = Math.min(sockTop, shortsTopY + (legSpan >= 6 ? 3 : 2));
    // Shorts
    g.fillRect(lx, shortsTopY + lift, 4, Math.max(1, calfTop - shortsTopY), app.bottomMain);
    // Calf skin
    if (sockTop > calfTop) {
      g.fillRect(lx, calfTop + lift, 3, sockTop - calfTop, app.skinBase);
    }
    // Club sock
    g.fillRect(lx, sockTop + lift, 3, 1, app.topMain);
    // Cleats
    g.fillRect(
      lx,
      cleatTop,
      4,
      2,
      isLifted ? shadeHex(app.shoeMain, 0.78) : app.shoeMain,
    );
    g.set(lx + 1, cleatTop, app.shoeHighlight);
  };

  paintFrontLeg(9, stepLeft ? -1 : 0, stepLeft);
  paintFrontLeg(15, stepRight ? -1 : 0, stepRight);

  // 4) Torso / Kit Jersey & Sleeves (scaled height, anchored cleanly)
  const shortsBridgeH = Math.max(2, L.metrics.legH >= 7 ? 3 : 2);
  g.fillRect(9, shortsTopY - 1, 10, shortsBridgeH, app.bottomMain);
  g.fillRect(13, shortsTopY, 2, 2, OUTLINE);

  const armSwingL = stepLeft ? 1 : stepRight ? -1 : 0;
  const armSwingR = -armSwingL;
  const sleeveH = Math.max(4, L.metrics.torsoH - 2);
  g.fillRect(6, torsoTopY + 1 + armSwingL, 3, sleeveH, app.topMain);
  g.fillRect(6, torsoTopY + 1 + sleeveH + armSwingL, 2, 1, app.skinBase);
  g.fillRect(19, torsoTopY + 1 + armSwingR, 3, sleeveH, app.topMain);
  g.fillRect(20, torsoTopY + 1 + sleeveH + armSwingR, 2, 1, app.skinBase);

  g.span(torsoTopY, 9, 18, app.topMain);
  for (let ty = torsoTopY + 1; ty < shortsTopY; ty += 1) {
    g.span(ty, 9, 18, ty >= shortsTopY - 1 ? app.topShade : app.topMain);
  }
  g.span(torsoTopY + 1, 10, 17, app.topHighlight);
  // Collar & jersey trim / training bib
  g.span(torsoTopY, 12, 15, app.topAccent);
  if (app.bibAccent) {
    const bibH = Math.max(4, L.metrics.torsoH - 3);
    g.fillRect(10, torsoTopY + 1, 8, bibH, app.bibAccent);
    g.fillRect(11, torsoTopY + 2, 6, bibH - 2, shadeHex(app.bibAccent, 1.18));
    g.span(torsoTopY + 1, 11, 16, shadeHex(app.bibAccent, 0.75));
  } else {
    g.span(torsoTopY + 2, 10, 17, app.topAccent);
    g.span(torsoTopY + 2, 11, 16, '#ffffff');
    g.fillRect(15, torsoTopY + 1, 2, 2, '#facc15');
  }

  // 5) Neck
  g.span(neckY, 12, 15, app.skinShadow);
  g.span(neckY + 1, 13, 14, app.skinBase);

  // 6) Rounded Chibi Head (15px tall: headTopY .. headTopY + 14)
  g.span(headTopY + 2, 8, 19, app.skinBase);
  g.span(headTopY + 3, 7, 20, app.skinBase);
  for (let y = headTopY + 4; y <= headTopY + 11; y += 1) {
    g.span(y, 7, 20, app.skinBase);
  }
  g.span(headTopY + 12, 8, 19, app.skinBase);
  g.span(headTopY + 13, 9, 18, app.skinBase);
  g.span(headTopY + 14, 10, 17, app.skinShadow);
  g.span(headTopY + 5, 10, 17, app.skinHighlight);
  g.set(13, headTopY + 10, app.skinHighlight);

  // Ears
  const hairCoversEar =
    app.playerHairStyle === 'long_flow' ||
    app.playerHairStyle === 'dreads' ||
    app.playerHairStyle === 'afro';
  if (!hairCoversEar) {
    g.fillRect(5, headTopY + 8, 2, 3, app.skinBase);
    g.set(6, headTopY + 10, app.skinShadow);
    g.fillRect(21, headTopY + 8, 2, 3, app.skinBase);
    g.set(21, headTopY + 10, app.skinShadow);
  }

  // 7) 5 Expressive Eye Styles
  paintPlayerFrontEyes(
    g,
    headTopY,
    app.eyeStyle ?? 'normal',
    app,
  );

  // 8) 14 Curated / Fallback Hairstyles
  paintPlayerFrontHair(
    g,
    headTopY,
    app.playerHairStyle ?? 'short_neat',
    app,
  );

  g.applyOuterOutline(OUTLINE);
  g.flush(ctx);
}

function drawChibiPlayerSideView(
  ctx: CanvasRenderingContext2D,
  app: LayeredCharAppearance,
  frameIdx: number,
): void {
  const stepA = frameIdx === 1;
  const stepB = frameIdx === 3;
  const bob = stepA || stepB ? -1 : 0;
  const trail = stepA || stepB ? 1 : 0;
  const L = getPlayerVerticalLayout(app.heightTier, bob);
  const { footY, shortsTopY, torsoTopY, neckY, headTopY } = L;

  // Ground shadow at fixed footY = 36
  px(ctx, 7, 37, 14, 2, 'rgba(9, 13, 22, 0.36)');
  px(ctx, 9, 36, 10, 1, 'rgba(9, 13, 22, 0.2)');

  const g = new PixelGrid(CHAR_SPRITE_W, CHAR_SPRITE_H);

  // 1) Striding Legs (grounded at footY = 36)
  const frontLegDx = stepA ? 3 : stepB ? -3 : 0;
  const backLegDx = -frontLegDx;
  const frontLift = stepA ? -1 : 0;
  const backLift = stepB ? -1 : 0;

  const paintSideLeg = (cx: number, liftY: number, isBack: boolean) => {
    const legSpan = footY - shortsTopY;
    const cleatTop = footY - 1 + liftY;
    const sockTop = cleatTop - 1;
    const calfTop = Math.min(sockTop, shortsTopY + (legSpan >= 6 ? 3 : 2));
    g.fillRect(
      cx,
      shortsTopY + liftY,
      3,
      Math.max(1, calfTop - shortsTopY),
      isBack ? app.bottomShade : app.bottomMain,
    );
    if (sockTop > calfTop) {
      g.fillRect(
        cx,
        calfTop + liftY,
        3,
        sockTop - calfTop,
        isBack ? app.skinShadow : app.skinBase,
      );
    }
    g.fillRect(cx, sockTop + liftY, 3, 1, isBack ? app.topShade : app.topMain);
    const shoe = isBack ? shadeHex(app.shoeMain, 0.78) : app.shoeMain;
    g.span(cleatTop, cx, cx + 3, shoe);
    g.span(cleatTop + 1, cx, cx + 3, shadeHex(shoe, 0.72));
    if (!isBack) g.set(cx + 2, cleatTop, app.shoeHighlight);
  };

  paintSideLeg(12 + backLegDx, backLift, true);
  paintSideLeg(13 + frontLegDx, frontLift, false);

  // 2) Background swinging arm
  const armSwing = stepA ? -2 : stepB ? 2 : 0;
  const backArmX = 14 - armSwing;
  const sleeveH = Math.max(4, L.metrics.torsoH - 3);
  g.fillRect(backArmX, torsoTopY + 1, 3, sleeveH, app.topShade);
  g.fillRect(backArmX, torsoTopY + 1 + sleeveH, 2, 1, app.skinShadow);

  // 3) Side torso
  for (let ty = torsoTopY; ty < shortsTopY; ty += 1) {
    const shade = ty >= shortsTopY - 2;
    g.span(ty, 10, ty === torsoTopY + 1 || ty === torsoTopY + 2 ? 18 : 17, shade ? app.topShade : app.topMain);
  }
  g.span(torsoTopY + 1, 13, 16, app.topHighlight);
  if (app.bibAccent) {
    g.fillRect(11, torsoTopY + 1, 6, Math.max(4, L.metrics.torsoH - 3), app.bibAccent);
    g.span(torsoTopY + 2, 12, 16, shadeHex(app.bibAccent, 1.18));
  } else {
    g.span(torsoTopY + 2, 13, 17, app.topAccent);
    g.set(16, torsoTopY + 1, '#facc15');
  }
  g.span(shortsTopY - 1, 10, 17, app.bottomMain);
  g.span(shortsTopY, 10, 17, app.bottomShade);

  // 4) Neck & Side Head (15px tall)
  g.span(neckY - 1, 12, 14, app.skinShadow);
  g.span(neckY, 12, 14, app.skinShadow);
  g.set(14, neckY, app.skinBase);

  g.span(headTopY, 8, 17, app.skinBase);
  g.span(headTopY + 1, 7, 18, app.skinBase);
  g.span(headTopY + 2, 7, 19, app.skinBase);
  for (let y = headTopY + 3; y <= headTopY + 10; y += 1) {
    g.span(y, 7, 20, app.skinBase);
  }
  g.span(headTopY + 11, 8, 19, app.skinBase);
  g.span(headTopY + 12, 9, 18, app.skinBase);
  g.span(headTopY + 13, 11, 16, app.skinShadow);
  g.span(headTopY + 5, 16, 18, app.skinHighlight);
  g.span(headTopY + 13, 15, 17, OUTLINE);

  const hairCoversEar =
    app.playerHairStyle === 'long_flow' ||
    app.playerHairStyle === 'dreads' ||
    app.playerHairStyle === 'afro';
  if (!hairCoversEar) {
    g.fillRect(10, headTopY + 8, 2, 3, app.skinBase);
    g.set(10, headTopY + 9, app.skinShadow);
  }

  paintPlayerSideEye(g, headTopY, app.eyeStyle ?? 'normal');
  paintPlayerSideHair(
    g,
    headTopY,
    app.playerHairStyle ?? 'short_neat',
    app,
    trail,
  );

  // Foreground swinging arm
  const fgArmX = 12 + armSwing;
  g.fillRect(fgArmX, torsoTopY + 1, 3, sleeveH, app.topMain);
  g.fillRect(fgArmX + 1, torsoTopY + 1, 1, Math.max(2, sleeveH - 1), app.topHighlight);
  g.fillRect(fgArmX, torsoTopY + 2, 1, sleeveH - 1, app.topShade);
  g.fillRect(fgArmX + 3, torsoTopY + 2, 1, sleeveH - 1, OUTLINE);
  g.fillRect(fgArmX + 1, torsoTopY + 1 + sleeveH, 2, 1, app.skinBase);

  g.applyOuterOutline(OUTLINE);
  g.flush(ctx);
}

function drawChibiPlayerBackView(
  ctx: CanvasRenderingContext2D,
  app: LayeredCharAppearance,
  frameIdx: number,
): void {
  const stepLeft = frameIdx === 1;
  const stepRight = frameIdx === 3;
  const bob = stepLeft || stepRight ? -1 : 0;
  const hairSway = stepLeft ? 1 : stepRight ? -1 : 0;
  const L = getPlayerVerticalLayout(app.heightTier, bob);
  const { footY, shortsTopY, torsoTopY, neckY, headTopY } = L;

  // Ground shadow at fixed footY = 36
  px(ctx, 7, 37, 14, 2, 'rgba(9, 13, 22, 0.36)');
  px(ctx, 9, 36, 10, 1, 'rgba(9, 13, 22, 0.2)');

  const g = new PixelGrid(CHAR_SPRITE_W, CHAR_SPRITE_H);

  // 1) Alternating legs anchored at footY = 36
  const paintBackLeg = (lx: number, lift: number, isLifted: boolean) => {
    const legSpan = footY - shortsTopY;
    const cleatTop = footY - 1 + lift;
    const sockTop = cleatTop - 1;
    const calfTop = Math.min(sockTop, shortsTopY + (legSpan >= 6 ? 3 : 2));
    g.fillRect(lx, shortsTopY + lift, 3, Math.max(1, calfTop - shortsTopY), app.bottomMain);
    if (sockTop > calfTop) {
      g.fillRect(lx, calfTop + lift, 3, sockTop - calfTop, app.skinBase);
    }
    g.fillRect(lx, sockTop + lift, 3, 1, app.topMain);
    g.fillRect(
      lx,
      cleatTop,
      3,
      2,
      isLifted ? shadeHex(app.shoeMain, 0.65) : app.shoeMain,
    );
  };

  paintBackLeg(10, stepLeft ? -2 : 0, stepLeft);
  paintBackLeg(15, stepRight ? -2 : 0, stepRight);

  // 2) Swinging arms
  const sleeveH = Math.max(4, L.metrics.torsoH - 3);
  const lArmY = torsoTopY + 1 + (stepRight ? -1 : stepLeft ? 1 : 0);
  const rArmY = torsoTopY + 1 + (stepLeft ? -1 : stepRight ? 1 : 0);
  g.fillRect(6, lArmY, 2, sleeveH, app.topMain);
  g.set(6, lArmY + 1, app.topShade);
  g.set(6, lArmY + sleeveH, app.skinBase);
  g.fillRect(20, rArmY, 2, sleeveH, app.topMain);
  g.set(21, rArmY + 1, app.topShade);
  g.set(21, rArmY + sleeveH, app.skinBase);

  // 3) Back torso & stylized jersey number
  g.span(torsoTopY, 9, 18, app.topMain);
  for (let ty = torsoTopY + 1; ty < shortsTopY; ty += 1) {
    const w = ty <= torsoTopY + 2;
    g.span(ty, w ? 8 : 9, w ? 19 : 18, ty >= shortsTopY - 1 ? app.topShade : app.topMain);
  }
  g.span(torsoTopY + 1, 10, 17, app.topHighlight);
  g.span(torsoTopY, 11, 16, app.topAccent);
  if (app.bibAccent) {
    g.fillRect(10, torsoTopY + 1, 8, Math.max(4, L.metrics.torsoH - 3), app.bibAccent);
  }
  const numCol = '#f8fafc';
  const n = (app.jerseyNumberSeed ?? 10) % 4;
  if (n === 0) {
    g.span(torsoTopY + 2, 12, 15, numCol);
    g.fillRect(14, torsoTopY + 3, 2, 2, numCol);
  } else if (n === 1) {
    g.fillRect(13, torsoTopY + 2, 2, 3, numCol);
  } else if (n === 2) {
    g.span(torsoTopY + 2, 11, 16, numCol);
    g.set(12, torsoTopY + 3, numCol);
    g.set(15, torsoTopY + 3, numCol);
    g.span(torsoTopY + 4, 11, 16, numCol);
  } else {
    g.span(torsoTopY + 2, 12, 15, numCol);
    g.set(15, torsoTopY + 3, numCol);
    g.span(torsoTopY + 4, 12, 15, numCol);
  }
  g.span(shortsTopY - 1, 9, 18, app.bottomMain);
  g.span(shortsTopY, 9, 18, app.bottomShade);

  // 4) Neck & Ears & 14 Back Hairstyles
  const hidesNape =
    app.playerHairStyle === 'long_flow' ||
    app.playerHairStyle === 'dreads' ||
    app.playerHairStyle === 'braids';
  if (!hidesNape) {
    g.span(neckY - 1, 12, 15, app.skinShadow);
    g.span(neckY, 12, 15, app.skinBase);
    g.fillRect(5, headTopY + 9, 1, 3, app.skinBase);
    g.fillRect(22, headTopY + 9, 1, 3, app.skinBase);
  }

  paintPlayerBackHair(
    g,
    headTopY,
    app.playerHairStyle ?? 'short_neat',
    app,
    hairSway,
  );

  g.applyOuterOutline(OUTLINE);
  g.flush(ctx);
}

// ===========================================================================
// MANAGER & COACH RENDERER (EXISTING 28x34 SHIFTED +4px INTO 28x40 BUFFER)
// ===========================================================================

function drawChibiSideView(
  ctx: CanvasRenderingContext2D,
  app: LayeredCharAppearance,
  frameIdx: number,
): void {
  if (app.isPlayerKit) {
    drawChibiPlayerSideView(ctx, app, frameIdx);
    return;
  }

  const stepA = frameIdx === 1;
  const stepB = frameIdx === 3;
  const bob = (stepA || stepB ? -1 : 0) + MANAGER_Y_OFFSET;
  const trail = stepA || stepB ? 1 : 0;

  px(ctx, 7, 33 + MANAGER_Y_OFFSET, 14, 2, 'rgba(9, 13, 22, 0.36)');
  px(ctx, 9, 32 + MANAGER_Y_OFFSET, 10, 1, 'rgba(9, 13, 22, 0.2)');

  const g = new PixelGrid(CHAR_SPRITE_W, CHAR_SPRITE_H);

  const frontLegDx = stepA ? 3 : stepB ? -3 : 0;
  const backLegDx = -frontLegDx;
  const frontLift = (stepA ? -1 : 0) + MANAGER_Y_OFFSET;
  const backLift = (stepB ? -1 : 0) + MANAGER_Y_OFFSET;

  const paintSideLeg = (cx: number, liftY: number, isBack: boolean) => {
    const ly = 26 + liftY;
    const pants = isBack ? app.bottomShade : app.bottomMain;
    const shoe = isBack ? shadeHex(app.shoeMain, 0.78) : app.shoeMain;
    const legW = app.isFemale && app.isSkirtOrDress ? 2 : 3;

    if (app.isFemale && app.isSkirtOrDress) {
      g.fillRect(cx, ly + 1, legW, 3, isBack ? app.skinShadow : app.skinBase);
      g.span(ly + 4, cx, cx + 2, shoe);
      g.span(ly + 5, cx, cx + 2, shadeHex(shoe, 0.74));
      if (!isBack) g.set(cx + 1, ly + 4, app.shoeHighlight);
    } else {
      g.fillRect(cx, ly, 3, 4, pants);
      if (!isBack) g.fillRect(cx + 1, ly + 1, 1, 3, app.bottomHighlight);
      g.span(ly + 4, cx, cx + 3, shoe);
      g.span(ly + 5, cx, cx + 3, shadeHex(shoe, 0.74));
      if (!isBack) g.set(cx + 2, ly + 4, app.shoeHighlight);
    }
  };

  paintSideLeg(12 + backLegDx, backLift, true);
  paintSideLeg(13 + frontLegDx, frontLift, false);

  const armSwing = stepA ? -2 : stepB ? 2 : 0;
  const by = 19 + bob;
  const backArmX = 14 - armSwing;
  g.fillRect(backArmX, by + 1, 3, 4, app.topShade);
  g.fillRect(backArmX, by + 5, 2, 1, app.skinShadow);

  const hy = bob;
  if (app.hairStyle === 'long_wave' || app.hairStyle === 'half_up') {
    g.span(hy + 10, 5 - trail, 10, app.hairBase);
    g.span(hy + 11, 4 - trail, 10, app.hairBase);
    g.span(hy + 12, 4 - trail, 10, app.hairBase);
    g.span(hy + 13, 4 - trail, 10, app.hairBase);
    g.span(hy + 14, 5 - trail, 10, app.hairBase);
    g.span(hy + 15, 5 - trail, 10, app.hairBase);
    g.span(hy + 16, 4 - trail, 10, app.hairBase);
    g.span(hy + 17, 4 - trail, 9, app.hairBase);
    g.span(hy + 18, 4 - trail, 9, app.hairBase);
    g.span(hy + 19, 5 - trail, 9, app.hairBase);
    g.span(hy + 20, 5 - trail, 9, app.hairShadow);
    g.span(hy + 21, 5 - trail, 8, app.hairShadow);
    g.span(hy + 22, 6 - trail, 8, app.hairShadow);
    g.fillRect(8 - trail, hy + 12, 1, 9, app.hairShadow);
    g.span(hy + 13, 5 - trail, 7 - trail, app.hairHighlight);
    g.span(hy + 17, 5 - trail, 6 - trail, app.hairHighlight);
    g.set(6 - trail, hy + 20, app.hairBase);
  } else if (app.hairStyle === 'ponytail') {
    const pDrop = trail;
    g.span(hy + 5 + pDrop, 3, 6, app.hairBase);
    g.span(hy + 6 + pDrop, 2, 6, app.hairBase);
    g.span(hy + 7 + pDrop, 2, 5, app.hairHighlight);
    g.span(hy + 8 + pDrop, 2, 5, app.hairBase);
    g.span(hy + 9 + pDrop, 2, 5, app.hairBase);
    g.span(hy + 10 + pDrop, 2, 4, app.hairBase);
    g.span(hy + 11 + pDrop, 2, 4, app.hairHighlight);
    g.span(hy + 12 + pDrop, 2, 5, app.hairBase);
    g.span(hy + 13 + pDrop, 3, 5, app.hairShadow);
    g.span(hy + 14 + pDrop, 3, 5, app.hairShadow);
    g.span(hy + 15 + pDrop, 4, 5, app.hairShadow);
  } else if (app.hairStyle === 'twintail') {
    const pDrop = trail;
    g.span(hy + 12 + pDrop, 4, 7, app.hairBase);
    g.span(hy + 13 + pDrop, 4, 7, app.hairBase);
    g.span(hy + 14 + pDrop, 4, 6, app.hairHighlight);
    g.span(hy + 15 + pDrop, 4, 7, app.hairBase);
    g.span(hy + 16 + pDrop, 4, 7, app.hairBase);
    g.span(hy + 17 + pDrop, 5, 7, app.hairShadow);
    g.span(hy + 18 + pDrop, 5, 7, app.hairShadow);
    g.span(hy + 19 + pDrop, 5, 6, app.hairShadow);
  } else if (app.hairStyle === 'long_tied') {
    const pDrop = trail;
    g.span(hy + 12 + pDrop, 4, 7, app.hairBase);
    g.span(hy + 13 + pDrop, 4, 7, app.hairBase);
    g.span(hy + 14 + pDrop, 4, 6, app.hairHighlight);
    g.span(hy + 15 + pDrop, 5, 7, app.hairShadow);
    g.span(hy + 16 + pDrop, 5, 7, app.hairShadow);
  }

  if (app.isFemale) {
    g.span(by, 11, 16, app.topMain);
    g.span(by + 1, 10, 17, app.topMain);
    g.span(by + 2, 10, 18, app.topMain);
    g.span(by + 3, 11, 17, app.topMain);
    g.span(by + 4, 11, 16, app.topShade);
    g.span(by + 1, 14, 16, app.topHighlight);
    g.span(by, 15, 16, app.innerMain);
    g.set(17, by + 1, app.topAccent);
    g.set(17, by + 2, app.topAccent);
    if (app.hasScarf) {
      g.span(by, 10, 17, '#be123c');
      g.span(by + 1, 11, 17, '#fb7185');
      g.fillRect(9, by + 2, 2, 3, '#be123c');
    }
    if (app.isSkirtOrDress) {
      g.span(by + 5, 10, 18, app.bottomMain);
      g.span(by + 6, 9, 19, app.bottomMain);
      g.span(by + 7, 9, 19, app.bottomShade);
      g.span(by + 4, 11, 16, app.topAccent);
      g.set(12, by + 6, app.bottomHighlight);
      g.set(16, by + 6, app.bottomHighlight);
      g.set(14, by + 6, app.bottomShade);
    } else {
      g.span(by + 5, 10, 17, app.bottomMain);
      g.span(by + 6, 10, 17, app.bottomMain);
      g.span(by + 7, 11, 16, app.bottomShade);
    }
  } else {
    g.span(by, 10, 17, app.topMain);
    g.span(by + 1, 10, 18, app.topMain);
    g.span(by + 2, 10, 18, app.topMain);
    g.span(by + 3, 10, 17, app.topMain);
    g.span(by + 4, 10, 17, app.topShade);
    g.span(by + 5, 10, 17, app.topShade);
    g.span(by + 1, 13, 16, app.topHighlight);
    g.span(by, 15, 17, app.innerMain);
    g.set(17, by + 1, app.topAccent);
    g.set(17, by + 2, app.topAccent);
    g.set(17, by + 3, app.topAccent);
    g.span(by + 6, 10, 17, app.bottomMain);
    g.span(by + 7, 10, 17, app.bottomShade);
  }

  g.span(hy + 18, 12, 14, app.skinShadow);
  g.set(14, hy + 18, app.skinBase);

  g.span(hy + 4, 8, 17, app.skinBase);
  g.span(hy + 5, 7, 18, app.skinBase);
  g.span(hy + 6, 7, 19, app.skinBase);
  for (let y = 7; y <= 13; y += 1) {
    g.span(hy + y, 7, 20, app.skinBase);
  }
  g.span(hy + 14, 7, 20, app.skinBase);
  g.span(hy + 15, 8, 19, app.skinBase);
  g.span(hy + 16, 9, 18, app.skinBase);
  g.span(hy + 17, 11, 16, app.skinShadow);
  g.span(hy + 9, 16, 18, app.skinHighlight);
  g.span(hy + 16, 10, 14, app.skinShadow);
  g.span(hy + 17, 15, 17, OUTLINE);

  const hairCoversEar =
    app.hairStyle === 'long_wave' ||
    app.hairStyle === 'half_up' ||
    app.hairStyle === 'bob' ||
    app.hairStyle === 'braid';
  if (!hairCoversEar) {
    g.fillRect(10, hy + 12, 2, 3, app.skinBase);
    g.set(10, hy + 13, app.skinShadow);
    if (app.isFemale) {
      g.set(11, hy + 14, '#fde68a');
    }
  }

  if (app.isFemale) {
    g.span(hy + 10, 16, 18, '#36262c');
    g.span(hy + 11, 15, 19, OUTLINE);
    g.fillRect(17, hy + 11, 2, 3, '#1a1726');
    g.set(17, hy + 11, '#ffffff');
    g.set(18, hy + 13, '#4c4668');
    g.fillRect(19, hy + 12, 1, 2, '#ffffff');
    g.span(hy + 14, 14, 16, app.skinBlush);
    g.set(19, hy + 15, '#d87a80');
  } else {
    g.span(hy + 10, 16, 18, OUTLINE);
    g.fillRect(17, hy + 11, 2, 3, '#161822');
    g.set(17, hy + 11, '#e2e8f0');
    g.set(18, hy + 13, '#334155');
    g.fillRect(19, hy + 11, 1, 3, '#ffffff');
    g.set(19, hy + 15, '#a97464');
  }

  if (app.hairStyle === 'bald') {
    g.span(hy + 3, 9, 16, app.skinBase);
    g.span(hy + 4, 8, 17, app.skinBase);
    g.span(hy + 5, 11, 14, app.skinHighlight);
    g.span(hy + 5, 12, 13, '#ffffff');
    g.span(hy + 12, 7, 8, app.skinShadow);
  } else if (app.hairStyle === 'cap') {
    g.span(hy + 2, 9, 17, app.topMain);
    g.span(hy + 3, 7, 19, app.topMain);
    g.span(hy + 4, 6, 19, app.topMain);
    g.span(hy + 5, 6, 20, app.topMain);
    g.span(hy + 6, 6, 23, app.topShade);
    g.span(hy + 7, 19, 23, app.topShade);
    g.span(hy + 3, 10, 16, app.topHighlight);
    g.span(hy + 4, 12, 17, app.topHighlight);
    g.set(18, hy + 5, app.topAccent);
    g.fillRect(6, hy + 7, 4, 6, app.hairBase);
    g.fillRect(6, hy + 11, 3, 3, app.hairShadow);
  } else if (app.hairStyle === 'mohawk') {
    g.span(hy + 0, 11, 17, app.hairBase);
    g.span(hy + 1, 9, 19, app.hairBase);
    g.span(hy + 2, 8, 20, app.hairBase);
    g.span(hy + 3, 7, 19, app.hairBase);
    g.span(hy + 4, 7, 18, app.hairShadow);
    g.span(hy + 1, 11, 17, app.hairHighlight);
    g.span(hy + 2, 13, 18, app.hairHighlight);
    g.span(hy + 5, 6, 13, app.hairShadow);
    g.span(hy + 6, 6, 11, app.hairShadow);
    g.span(hy + 7, 6, 9, app.hairShadow);
    g.fillRect(6, hy + 8, 3, 5, app.hairShadow);
    g.span(hy + 5, 14, 17, app.skinShadow);
  } else if (app.hairStyle === 'buzz') {
    g.span(hy + 3, 9, 17, app.hairBase);
    g.span(hy + 4, 7, 18, app.hairBase);
    g.span(hy + 5, 6, 19, app.hairBase);
    g.span(hy + 6, 6, 19, app.hairBase);
    g.span(hy + 4, 10, 16, app.hairHighlight);
    g.fillRect(6, hy + 7, 4, 6, app.hairShadow);
    g.span(hy + 7, 10, 14, app.hairBase);
  } else {
    g.span(hy + 2, 9, 17, app.hairBase);
    g.span(hy + 3, 7, 19, app.hairBase);
    g.span(hy + 4, 6, 20, app.hairBase);
    g.span(hy + 5, 5, 20, app.hairBase);
    g.span(hy + 6, 5, 20, app.hairBase);
    g.span(hy + 7, 5, 20, app.hairBase);
    g.span(hy + 8, 5, 19, app.hairBase);
    g.span(hy + 4, 9, 16, app.hairHighlight);
    g.span(hy + 5, 11, 17, app.hairHighlight);
    g.span(hy + 8, 15, 20, app.hairBase);
    g.span(hy + 9, 16, 19, app.hairBase);
    g.set(20, hy + 9, app.hairShadow);
    g.set(17, hy + 10, app.hairShadow);
    g.fillRect(5, hy + 9, 5, 5, app.hairBase);
    g.fillRect(6, hy + 13, 4, 3, app.hairShadow);
    g.fillRect(11, hy + 9, 3, 4, app.hairBase);
    g.set(12, hy + 13, app.hairShadow);

    if (app.hairStyle === 'curly') {
      g.span(hy + 1, 8, 17, app.hairBase);
      g.span(hy + 2, 7, 19, app.hairBase);
      g.span(hy + 2, 9, 15, app.hairHighlight);
      g.set(6, hy + 3, app.hairBase);
      g.set(20, hy + 5, app.hairBase);
    } else if (app.hairStyle === 'updo_bun') {
      g.span(hy + 0, 6, 10, app.hairBase);
      g.span(hy + 1, 5, 11, app.hairBase);
      g.span(hy + 2, 5, 11, app.hairShadow);
      g.span(hy + 1, 6, 9, app.hairHighlight);
      g.set(10, hy + 1, '#fbbf24');
      g.set(11, hy + 0, '#fde68a');
    } else if (app.hairStyle === 'ponytail') {
      g.span(hy + 6, 5, 7, '#f43f5e');
      g.set(6, hy + 5, '#fda4af');
      g.set(5, hy + 7, '#be123c');
    } else if (app.hairStyle === 'twintail') {
      g.span(hy + 12, 7, 8, '#f43f5e');
      g.set(7, hy + 11, '#fda4af');
    } else if (app.hairStyle === 'long_tied') {
      g.span(hy + 12, 7, 8, '#cbd5e1');
    } else if (app.hairStyle === 'half_up') {
      g.span(hy + 7, 6, 8, '#f43f5e');
      g.set(7, hy + 7, '#fda4af');
    } else if (app.hairStyle === 'bob') {
      g.span(hy + 10, 5, 13, app.hairBase);
      g.span(hy + 11, 5, 13, app.hairBase);
      g.span(hy + 12, 5, 13, app.hairBase);
      g.span(hy + 13, 5, 13, app.hairBase);
      g.span(hy + 14, 5, 13, app.hairBase);
      g.span(hy + 15, 6, 14, app.hairBase);
      g.span(hy + 16, 7, 14, app.hairShadow);
      g.span(hy + 17, 8, 13, app.hairShadow);
      g.span(hy + 12, 7, 10, app.hairHighlight);
    } else if (app.hairStyle === 'long_wave') {
      g.fillRect(10, hy + 10, 1, 9, app.hairShadow);
      g.fillRect(11, hy + 10, 2, 7, app.hairBase);
      g.fillRect(11, hy + 17, 2, 3, app.hairShadow);
      g.set(12, hy + 13, app.hairHighlight);
      g.set(12, hy + 16, app.hairBase);
    } else if (app.hairStyle === 'braid') {
      g.fillRect(8, hy + 10, 4, 12, app.hairBase);
      g.set(9, hy + 12, app.hairHighlight);
      g.set(10, hy + 13, app.hairShadow);
      g.set(9, hy + 14, app.hairHighlight);
      g.set(10, hy + 15, app.hairShadow);
      g.set(9, hy + 16, app.hairHighlight);
      g.set(10, hy + 17, app.hairShadow);
      g.set(9, hy + 18, app.hairHighlight);
      g.span(hy + 20, 8, 11, '#fbbf24');
      g.span(hy + 21, 9, 10, app.hairShadow);
    }
  }

  const fgArmX = 12 + armSwing;
  g.fillRect(fgArmX, by + 1, 3, 5, app.topMain);
  g.fillRect(fgArmX + 1, by + 1, 1, 4, app.topHighlight);
  g.fillRect(fgArmX, by + 2, 1, 4, app.topShade);
  g.fillRect(fgArmX + 3, by + 2, 1, 4, OUTLINE);
  g.fillRect(fgArmX + 1, by + 6, 2, 1, app.skinBase);

  g.applyOuterOutline(OUTLINE);
  g.flush(ctx);
}

function drawChibiBackView(
  ctx: CanvasRenderingContext2D,
  app: LayeredCharAppearance,
  frameIdx: number,
): void {
  if (app.isPlayerKit) {
    drawChibiPlayerBackView(ctx, app, frameIdx);
    return;
  }

  const stepLeft = frameIdx === 1;
  const stepRight = frameIdx === 3;
  const bob = (stepLeft || stepRight ? -1 : 0) + MANAGER_Y_OFFSET;
  const hairSway = stepLeft ? 1 : stepRight ? -1 : 0;

  px(ctx, 7, 33 + MANAGER_Y_OFFSET, 14, 2, 'rgba(9, 13, 22, 0.36)');
  px(ctx, 9, 32 + MANAGER_Y_OFFSET, 10, 1, 'rgba(9, 13, 22, 0.2)');

  const g = new PixelGrid(CHAR_SPRITE_W, CHAR_SPRITE_H);

  const lLift = (stepLeft ? -2 : 0) + MANAGER_Y_OFFSET;
  const rLift = (stepRight ? -2 : 0) + MANAGER_Y_OFFSET;

  const paintBackLeg = (lx: number, lift: number, isLifted: boolean) => {
    const ly = 26 + lift;
    const legW = app.isFemale && app.isSkirtOrDress ? 2 : 3;
    if (app.isFemale && app.isSkirtOrDress) {
      g.fillRect(lx, ly + 1, legW, 3, app.skinBase);
      g.fillRect(
        lx,
        ly + 4,
        legW,
        2,
        isLifted ? shadeHex(app.shoeMain, 0.68) : app.shoeMain,
      );
    } else {
      g.fillRect(lx, ly, 3, 4, app.bottomMain);
      g.fillRect(
        lx,
        ly + 4,
        3,
        2,
        isLifted ? shadeHex(app.shoeMain, 0.65) : app.shoeMain,
      );
    }
  };

  paintBackLeg(app.isFemale && app.isSkirtOrDress ? 11 : 10, lLift, stepLeft);
  paintBackLeg(app.isFemale && app.isSkirtOrDress ? 15 : 15, rLift, stepRight);

  const by = 19 + bob;
  const lArmY = by + 1 + (stepRight ? -1 : stepLeft ? 1 : 0);
  const rArmY = by + 1 + (stepLeft ? -1 : stepRight ? 1 : 0);
  if (app.isFemale) {
    g.fillRect(7, lArmY, 2, 4, app.topMain);
    g.set(7, lArmY + 1, app.topShade);
    g.set(7, lArmY + 4, app.skinBase);

    g.fillRect(19, rArmY, 2, 4, app.topMain);
    g.set(20, rArmY + 1, app.topShade);
    g.set(20, rArmY + 4, app.skinBase);
  } else {
    g.fillRect(6, lArmY, 2, 5, app.topMain);
    g.set(6, lArmY + 1, app.topShade);
    g.set(6, lArmY + 5, app.skinBase);

    g.fillRect(20, rArmY, 2, 5, app.topMain);
    g.set(21, rArmY + 1, app.topShade);
    g.set(21, rArmY + 5, app.skinBase);
  }

  if (app.isFemale) {
    g.span(by, 10, 17, app.topMain);
    g.span(by + 1, 9, 18, app.topMain);
    g.span(by + 2, 9, 18, app.topMain);
    g.span(by + 3, 10, 17, app.topMain);
    g.span(by + 4, 10, 17, app.topShade);
    g.span(by + 1, 10, 17, app.topHighlight);
    g.fillRect(13, by + 2, 2, 2, app.topShade);
    g.span(by, 12, 15, app.innerMain);
    if (app.hasScarf) {
      g.span(by, 9, 18, '#be123c');
      g.span(by + 1, 10, 17, '#fb7185');
      g.fillRect(15, by + 2, 3, 3, '#be123c');
    }
    if (app.isSkirtOrDress) {
      g.span(by + 4, 10, 17, app.topAccent);
      g.span(by + 5, 9, 18, app.bottomMain);
      g.span(by + 6, 8, 19, app.bottomMain);
      g.span(by + 7, 8, 19, app.bottomShade);
      g.fillRect(10, by + 5, 1, 2, app.bottomHighlight);
      g.fillRect(13, by + 5, 2, 2, app.bottomShade);
      g.fillRect(17, by + 5, 1, 2, app.bottomHighlight);
    } else {
      g.span(by + 5, 9, 18, app.bottomMain);
      g.span(by + 6, 9, 18, app.bottomMain);
      g.span(by + 7, 10, 17, app.bottomShade);
    }
  } else {
    g.span(by, 9, 18, app.topMain);
    g.span(by + 1, 8, 19, app.topMain);
    g.span(by + 2, 8, 19, app.topMain);
    g.span(by + 3, 9, 18, app.topMain);
    g.span(by + 4, 9, 18, app.topMain);
    g.span(by + 5, 9, 18, app.topShade);
    g.span(by + 1, 10, 17, app.topHighlight);
    g.span(by, 11, 16, app.topAccent);
    g.fillRect(13, by + 2, 2, 4, app.topShade);
    g.span(by + 6, 9, 18, app.bottomMain);
    g.span(by + 7, 9, 18, app.bottomShade);
  }

  const hy = bob;
  const hidesNape =
    app.hairStyle === 'long_wave' ||
    app.hairStyle === 'half_up' ||
    app.hairStyle === 'bob' ||
    app.hairStyle === 'braid';
  if (!hidesNape) {
    g.span(hy + 17, app.isFemale ? 13 : 12, app.isFemale ? 14 : 15, app.skinShadow);
    g.span(hy + 18, app.isFemale ? 13 : 12, app.isFemale ? 14 : 15, app.skinBase);
  }

  if (!hidesNape) {
    g.fillRect(5, hy + 13, 1, 3, app.skinBase);
    g.fillRect(22, hy + 13, 1, 3, app.skinBase);
    if (app.isFemale) {
      g.set(5, hy + 15, '#fde68a');
      g.set(22, hy + 15, '#fde68a');
    }
  }

  if (app.hairStyle === 'bald') {
    g.span(hy + 3, 9, 18, app.skinBase);
    g.span(hy + 4, 8, 19, app.skinBase);
    g.span(hy + 5, 7, 20, app.skinBase);
    for (let y = 6; y <= 13; y += 1) {
      g.span(hy + y, 6, 21, app.skinBase);
    }
    g.span(hy + 14, 7, 20, app.skinBase);
    g.span(hy + 15, 8, 19, app.skinShadow);
    g.span(hy + 16, 10, 17, app.skinShadow);
    g.span(hy + 5, 10, 14, app.skinHighlight);
    g.span(hy + 5, 11, 12, '#ffffff');
  } else {
    g.span(hy + 3, 9, 18, app.hairBase);
    g.span(hy + 4, 7, 20, app.hairBase);
    g.span(hy + 5, 6, 21, app.hairBase);
    for (let y = 6; y <= 13; y += 1) {
      g.span(hy + y, 5, 22, app.hairBase);
    }
    g.span(hy + 14, 6, 21, app.hairBase);
    g.span(hy + 15, 7, 20, app.hairShadow);
    g.span(hy + 16, 9, 18, app.hairShadow);

    g.span(hy + 5, 9, 12, app.hairHighlight);
    g.span(hy + 5, 15, 18, app.hairHighlight);
    g.span(hy + 6, 11, 16, app.hairHighlight);

    if (!hidesNape) {
      g.set(9, hy + 15, app.hairBase);
      g.set(13, hy + 16, app.hairBase);
      g.set(17, hy + 15, app.hairBase);
    }

    if (app.hairStyle === 'cap') {
      g.span(hy + 3, 9, 18, app.topMain);
      g.span(hy + 4, 7, 20, app.topMain);
      g.span(hy + 5, 6, 21, app.topMain);
      for (let y = 6; y <= 9; y += 1) {
        g.span(hy + y, 5, 22, app.topMain);
      }
      g.span(hy + 4, 10, 17, app.topHighlight);
      g.span(hy + 5, 9, 18, app.topHighlight);
      g.span(hy + 8, 11, 16, app.hairBase);
      g.span(hy + 9, 11, 16, app.topShade);
    } else if (app.hairStyle === 'mohawk') {
      for (let y = 7; y <= 14; y += 1) {
        g.span(hy + y, 6, 9, app.hairShadow);
        g.span(hy + y, 18, 21, app.hairShadow);
      }
      g.span(hy + 12, 6, 8, app.skinShadow);
      g.span(hy + 13, 6, 8, app.skinShadow);
      g.span(hy + 12, 19, 21, app.skinShadow);
      g.span(hy + 13, 19, 21, app.skinShadow);
      g.span(hy + 0, 12, 15, app.hairBase);
      g.span(hy + 1, 11, 16, app.hairBase);
      g.span(hy + 1, 12, 15, app.hairHighlight);
      g.fillRect(11, hy + 2, 6, 14, app.hairBase);
      g.fillRect(12, hy + 3, 4, 3, app.hairHighlight);
      g.fillRect(10, hy + 4, 1, 11, app.hairShadow);
      g.fillRect(17, hy + 4, 1, 11, app.hairShadow);
    } else if (app.hairStyle === 'curly') {
      g.span(hy + 2, 8, 19, app.hairBase);
      g.set(6, hy + 4, app.hairBase);
      g.set(21, hy + 4, app.hairBase);
      g.span(hy + 3, 10, 17, app.hairHighlight);
    } else if (app.hairStyle === 'long_wave' || app.hairStyle === 'half_up') {
      g.span(hy + 13, 6, 21, app.hairBase);
      g.span(hy + 14, 6 + hairSway, 21 + hairSway, app.hairShadow);
      for (let y = 15; y <= 20; y += 1) {
        const w = y === 17 || y === 18 ? 1 : 0;
        g.span(hy + y, 5 - w + hairSway, 22 + w + hairSway, app.hairBase);
      }
      g.span(hy + 21, 5 + hairSway, 22 + hairSway, app.hairShadow);
      g.span(hy + 22, 6 + hairSway, 10 + hairSway, app.hairShadow);
      g.span(hy + 22, 12 + hairSway, 15 + hairSway, app.hairShadow);
      g.span(hy + 22, 17 + hairSway, 21 + hairSway, app.hairShadow);
      g.span(hy + 23, 7 + hairSway, 9 + hairSway, app.hairShadow);
      g.span(hy + 23, 18 + hairSway, 20 + hairSway, app.hairShadow);
      g.fillRect(10 + hairSway, hy + 15, 1, 7, app.hairShadow);
      g.fillRect(17 + hairSway, hy + 15, 1, 7, app.hairShadow);
      g.fillRect(13 + hairSway, hy + 16, 2, 5, app.hairShadow);
      g.span(hy + 16, 7 + hairSway, 9 + hairSway, app.hairHighlight);
      g.span(hy + 16, 12 + hairSway, 15 + hairSway, app.hairHighlight);
      g.span(hy + 16, 18 + hairSway, 20 + hairSway, app.hairHighlight);
      g.span(hy + 19, 6 + hairSway, 8 + hairSway, app.hairHighlight);
      g.span(hy + 19, 19 + hairSway, 21 + hairSway, app.hairHighlight);
      if (app.hairStyle === 'half_up') {
        g.span(hy + 9, 11, 16, '#f43f5e');
        g.span(hy + 10, 12, 15, '#f43f5e');
        g.span(hy + 9, 13, 14, '#fda4af');
        g.set(11, hy + 11, '#be123c');
        g.set(16, hy + 11, '#be123c');
      }
    } else if (app.hairStyle === 'bob') {
      for (let y = 12; y <= 17; y += 1) {
        g.span(hy + y, 5, 22, app.hairBase);
      }
      g.span(hy + 18, 6, 21, app.hairShadow);
      g.span(hy + 19, 8, 19, app.hairShadow);
      g.span(hy + 14, 8, 19, app.hairHighlight);
      g.set(13, hy + 14, app.hairBase);
    } else if (app.hairStyle === 'ponytail') {
      g.span(hy + 8, 12, 15, '#f43f5e');
      g.span(hy + 8, 13, 14, '#fda4af');
      g.span(hy + 9, 12 + hairSway, 15 + hairSway, app.hairBase);
      for (let y = 10; y <= 17; y += 1) {
        g.span(hy + y, 11 + hairSway, 16 + hairSway, app.hairBase);
      }
      g.span(hy + 12, 12 + hairSway, 15 + hairSway, app.hairHighlight);
      g.span(hy + 16, 12 + hairSway, 15 + hairSway, app.hairHighlight);
      g.span(hy + 18, 11 + hairSway, 16 + hairSway, app.hairShadow);
      g.span(hy + 19, 12 + hairSway, 15 + hairSway, app.hairShadow);
      g.span(hy + 20, 13 + hairSway, 14 + hairSway, app.hairShadow);
    } else if (app.hairStyle === 'long_tied') {
      g.span(hy + 13, 12, 15, '#cbd5e1');
      for (let y = 14; y <= 19; y += 1) {
        g.span(hy + y, 12 + hairSway, 15 + hairSway, app.hairBase);
      }
      g.span(hy + 15, 13 + hairSway, 14 + hairSway, app.hairHighlight);
      g.span(hy + 20, 13 + hairSway, 14 + hairSway, app.hairShadow);
    } else if (app.hairStyle === 'updo_bun') {
      g.span(hy + 0, 12, 15, app.hairBase);
      g.span(hy + 1, 11, 16, app.hairBase);
      g.span(hy + 2, 11, 16, app.hairShadow);
      g.span(hy + 1, 12, 15, app.hairHighlight);
      g.set(16, hy + 1, '#fbbf24');
      g.set(17, hy + 0, '#fde68a');
    } else if (app.hairStyle === 'twintail') {
      g.span(hy + 12, 5, 6, '#f43f5e');
      g.span(hy + 12, 21, 22, '#f43f5e');
      for (let y = 13; y <= 20; y += 1) {
        g.span(hy + y, 3, 6, app.hairBase);
        g.span(hy + y, 21, 24, app.hairBase);
      }
      g.span(hy + 15, 4, 5, app.hairHighlight);
      g.span(hy + 15, 22, 23, app.hairHighlight);
      g.span(hy + 21, 4, 5, app.hairShadow);
      g.span(hy + 21, 22, 23, app.hairShadow);
    } else if (app.hairStyle === 'braid') {
      for (let y = 13; y <= 16; y += 1) {
        g.span(hy + y, 6, 21, app.hairBase);
      }
      for (let y = 15; y <= 22; y += 1) {
        g.span(hy + y, 16 + hairSway, 19 + hairSway, app.hairBase);
        if (y % 2 === 0) {
          g.set(17 + hairSway, hy + y, app.hairHighlight);
        } else {
          g.set(18 + hairSway, hy + y, app.hairShadow);
        }
      }
      g.span(hy + 23, 16 + hairSway, 19 + hairSway, '#fbbf24');
      g.span(hy + 24, 17 + hairSway, 18 + hairSway, app.hairShadow);
    }
  }

  g.applyOuterOutline(OUTLINE);
  g.flush(ctx);
}

/**
 * Bakes one crisp 28x40 frame matching PixelManagerAvatar's exact chibi art style
 * across ALL 4 true directions (`down`, `up`, `left`, `right`) x 4 lively walking frames.
 */
function bakeChibiFrame(
  app: LayeredCharAppearance,
  baseRects: PixelManagerAvatarRects,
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

  if (dir === 'up') {
    drawChibiBackView(ctx, app, frameIdx);
    return canvas;
  }

  if (dir === 'right' || dir === 'left') {
    ctx.save();
    if (dir === 'left') {
      ctx.translate(CHAR_SPRITE_W, 0);
      ctx.scale(-1, 1);
    }
    drawChibiSideView(ctx, app, frameIdx);
    ctx.restore();
    return canvas;
  }

  if (app.isPlayerKit) {
    drawChibiPlayerFrontView(ctx, app, frameIdx);
    return canvas;
  }

  // Manager / Coach Front (`down`) view: exact PixelManagerAvatar chibi shifted +4px into 28x40
  const stepLeft = frameIdx === 1;
  const stepRight = frameIdx === 3;
  const bob = (stepLeft || stepRight ? -1 : 0) + MANAGER_Y_OFFSET;

  px(ctx, 7, 33 + MANAGER_Y_OFFSET, 14, 2, 'rgba(9, 13, 22, 0.36)');
  px(ctx, 9, 32 + MANAGER_Y_OFFSET, 10, 1, 'rgba(9, 13, 22, 0.2)');

  drawAvatarRects(ctx, baseRects, 0, bob);

  if (stepLeft) {
    ctx.clearRect(8, 29 + bob, 6, 5);
    px(ctx, 9, 28 + bob, 4, 2, app.shoeMain);
    px(ctx, 9, 30 + bob, 4, 1, OUTLINE);
    px(ctx, 8, 28 + bob, 1, 2, OUTLINE);
    px(ctx, 13, 28 + bob, 1, 2, OUTLINE);
  } else if (stepRight) {
    ctx.clearRect(14, 29 + bob, 6, 5);
    px(ctx, 15, 28 + bob, 4, 2, app.shoeMain);
    px(ctx, 15, 30 + bob, 4, 1, OUTLINE);
    px(ctx, 14, 28 + bob, 1, 2, OUTLINE);
    px(ctx, 19, 28 + bob, 1, 2, OUTLINE);
  }

  return canvas;
}

export function buildCharacterSpriteSheet(
  app: LayeredCharAppearance,
): CharacterSpriteSheet | null {
  if (typeof document === 'undefined') return null;

  const baseRects = getManagerAvatarRects({
    avatar: app.avatarConfig,
    clubPrimaryColor: app.clubPrimary,
    clubSecondaryColor: app.clubSecondary,
    expression: 'default',
    pose: 'default',
  });

  const frames: Record<ClubhouseDirection, HTMLCanvasElement[]> = {
    down: [],
    up: [],
    left: [],
    right: [],
  };
  for (const dir of DIRECTIONS) {
    for (let f = 0; f < 4; f += 1) {
      const c = bakeChibiFrame(app, baseRects, dir, f);
      if (!c) return null;
      frames[dir].push(c);
    }
  }
  return { heightTier: app.heightTier, frames };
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

export function drawNpcPortraitCanvas(
  canvas: HTMLCanvasElement,
  app: LayeredCharAppearance,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const baseRects = getManagerAvatarRects({
    avatar: app.avatarConfig,
    clubPrimaryColor: app.clubPrimary,
    clubSecondaryColor: app.clubSecondary,
    expression: 'default',
    pose: 'default',
  });
  const frame = bakeChibiFrame(app, baseRects, 'down', 0);
  if (!frame) return;

  const headTop = PLAYER_HEIGHT_PIXEL_METRICS[app.heightTier].headTopY;
  const sy = app.isPlayerKit ? Math.max(0, headTop - 4) : 4;
  const sh = Math.min(
    CHAR_SPRITE_H - sy,
    Math.round(CHAR_SPRITE_W * (canvas.height / canvas.width)),
  );
  ctx.drawImage(
    frame,
    0,
    sy,
    CHAR_SPRITE_W,
    sh,
    0,
    0,
    canvas.width,
    canvas.height,
  );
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
