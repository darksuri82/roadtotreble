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
import { bakeClubhousePlayerFrameGrid } from './pitchPixelSprites';
import {
  SD_SPRITE_CELL,
  SD_SPRITE_CENTER_X,
  SD_SPRITE_FOOT_Y,
  type SdClubhouseView,
} from './pitchSdSpriteRig';
import { PixelGrid } from './pixelGrid';
import {
  getPlayerAppearanceVisualTokens,
  resolvePlayerAppearance,
} from './playerAppearanceEngine';

export const CHAR_SPRITE_W = 28;
export const CHAR_SPRITE_H = 40;
const MANAGER_Y_OFFSET = 4;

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
   * v12.38: players carry 64x64 pitch-rig cells drawn at half size, one sprite pixel per device
   * pixel on the clubhouse canvases (which render at CHAR_RENDER_RES x the world grid).
   */
  hiRes?: boolean;
  /**
   * v12.38.1 lazy hi-res sheets: a frame is baked the first time it is drawn (a tunnel or campus with
   * 20+ players no longer bakes 16 rig frames each before its first paint). `frames` stays empty.
   */
  getFrame?: (dir: ClubhouseDirection, frameIdx: number) => HTMLCanvasElement | null;
  frameCount?: number;
}

/** v12.38 clubhouse canvases render at 2x the world grid so pitch-rig players stay pixel-exact. */
export const CHAR_RENDER_RES = 2;
const HI_RES_DRAW = SD_SPRITE_CELL / CHAR_RENDER_RES;
const HI_RES_WALK_FRAMES = 4;
/** World rows from the cell top to the sole outline (row 59 of 64 at half size). */
const HI_RES_FOOT_OFFSET = (SD_SPRITE_FOOT_Y + 2) / CHAR_RENDER_RES;

const DIRECTIONS: readonly ClubhouseDirection[] = ['down', 'up', 'left', 'right'];
export const OUTLINE = '#141016';
export { PixelGrid };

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

function drawChibiSideView(
  ctx: CanvasRenderingContext2D,
  app: LayeredCharAppearance,
  frameIdx: number,
): void {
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

  // Manager / Coach Front (`down`) view: exact PixelManagerAvatar chibi shifted +4px into 28x40
  const stepLeft = frameIdx === 1;
  const stepRight = frameIdx === 3;

  drawAvatarRects(ctx, baseRects, 0, MANAGER_Y_OFFSET);
  if (stepLeft || stepRight) liftManagerFrontStep(ctx, stepLeft);

  // ground shadow under the boots (behind the figure)
  ctx.save();
  ctx.globalCompositeOperation = 'destination-over';
  px(ctx, 7, 33 + MANAGER_Y_OFFSET, 14, 2, 'rgba(9, 13, 22, 0.36)');
  px(ctx, 9, 32 + MANAGER_Y_OFFSET, 10, 1, 'rgba(9, 13, 22, 0.2)');
  ctx.restore();

  return canvas;
}

/**
 * v12.38.1 front walk step: the body rises 1px over the planted leg (which stretches, so its boot
 * stays on the ground) while the swing boot lifts 2px - the same art, without the old floating hop
 * or the stray outline pixel the redrawn shoe used to leave behind.
 */
function liftManagerFrontStep(ctx: CanvasRenderingContext2D, swingLeft: boolean): void {
  const W = CHAR_SPRITE_W;
  const H = CHAR_SPRITE_H;
  const img = ctx.getImageData(0, 0, W, H);
  const src = new Uint32Array(img.data.buffer.slice(0));
  const dst = new Uint32Array(img.data.buffer);
  const hip = 26 + MANAGER_Y_OFFSET;
  const sole = 32 + MANAGER_Y_OFFSET;
  for (let y = 0; y <= hip; y += 1) {
    for (let x = 0; x < W; x += 1) dst[y * W + x] = src[(y + 1) * W + x];
  }
  const x0 = swingLeft ? 6 : 15;
  const x1 = swingLeft ? 13 : 22;
  for (let y = hip + 1; y <= sole; y += 1) {
    for (let x = x0; x < x1; x += 1) dst[y * W + x] = y + 2 <= sole ? src[(y + 2) * W + x] : 0;
  }
  ctx.putImageData(img, 0, 0);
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

/** One 64x64 walk cell from the pitch rig with a soft ground shadow under the boots. */
function bakeHiResPlayerFrame(
  app: LayeredCharAppearance,
  appearance: PlayerAppearance,
  dir: ClubhouseDirection,
  frameIdx: number,
  mirrorOf: HTMLCanvasElement | null = null,
): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = SD_SPRITE_CELL;
  canvas.height = SD_SPRITE_CELL;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  if (mirrorOf) {
    // the left-facing frame is the right-facing one flipped (shadow included): no second rig render
    ctx.save();
    ctx.translate(SD_SPRITE_CELL, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(mirrorOf, 0, 0);
    ctx.restore();
    return canvas;
  }
  const cx = SD_SPRITE_CENTER_X;
  px(ctx, cx - 13, SD_SPRITE_FOOT_Y + 1, 26, 3, 'rgba(9, 13, 22, 0.36)');
  px(ctx, cx - 9, SD_SPRITE_FOOT_Y, 18, 1, 'rgba(9, 13, 22, 0.2)');
  const grid = bakeClubhousePlayerFrameGrid(
    clubhousePlayerBakeInput(app, appearance),
    HI_RES_VIEW[dir],
    frameIdx,
  );
  if (dir === 'left') {
    ctx.save();
    ctx.translate(SD_SPRITE_CELL, 0);
    ctx.scale(-1, 1);
    grid.flush(ctx);
    ctx.restore();
  } else {
    grid.flush(ctx);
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

  // v12.38: players are painted by the pitch rig (same face, hair, beard and kit as in matches)
  const appearance = app.isPlayerKit ? app.appearance : undefined;
  if (appearance) {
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
          ? bakeHiResPlayerFrame(app, appearance, dir, f, getFrame('right', f))
          : bakeHiResPlayerFrame(app, appearance, dir, f);
      baked[dir][f] = made;
      return made;
    };
    return { heightTier: app.heightTier, frames, hiRes: true, getFrame, frameCount: HI_RES_WALK_FRAMES };
  }

  const baseRects = getManagerAvatarRects({
    avatar: app.avatarConfig,
    clubPrimaryColor: app.clubPrimary,
    clubSecondaryColor: app.clubSecondary,
    expression: 'default',
    pose: 'default',
  });
  for (const dir of DIRECTIONS) {
    for (let f = 0; f < 4; f += 1) {
      const c = bakeChibiFrame(app, baseRects, dir, f);
      if (!c) return null;
      frames[dir].push(c);
    }
  }
  return { heightTier: app.heightTier, frames };
}

/**
 * Draws one walk frame with its feet on (footX, footY) in world pixels. Hi-res player cells land on
 * half-pixel steps, legacy 28x40 chibi frames on whole pixels (both feet on the same row).
 */
export function drawCharacterSpriteFrame(
  ctx: CanvasRenderingContext2D,
  sheet: CharacterSpriteSheet,
  dir: ClubhouseDirection,
  frameIdx: number,
  footX: number,
  footY: number,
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
    const x = Math.round(footX * CHAR_RENDER_RES) / CHAR_RENDER_RES - HI_RES_DRAW / 2;
    const y = Math.round((footY + 1 - HI_RES_FOOT_OFFSET) * CHAR_RENDER_RES) / CHAR_RENDER_RES;
    ctx.drawImage(sprite, x, y, HI_RES_DRAW, HI_RES_DRAW);
    return;
  }
  ctx.drawImage(
    sprite,
    Math.round(footX - CHAR_SPRITE_W / 2),
    Math.round(footY - CHAR_SPRITE_H + 3),
  );
}

/**
 * v12.38.1: a resting injured player is the pitch-rig figure (same face, hair, beard and kit as in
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
    let minX = SD_SPRITE_CELL;
    let maxX = -1;
    let minY = SD_SPRITE_CELL;
    let maxY = -1;
    for (let y = 0; y < SD_SPRITE_CELL; y += 1) {
      for (let x = 0; x < SD_SPRITE_CELL; x += 1) {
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
    const w = resting.canvas.width / r;
    const h = resting.canvas.height / r;
    // centred on the legacy 28x10 bed footprint, lying on its surface
    const ox = x + 1;
    const oy = y + 10 - h;
    ctx.drawImage(resting.canvas, ox, oy, w, h);
    const bx = ox + resting.blanketFrom / r;
    const bw = w - resting.blanketFrom / r + 0.5;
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

export function drawNpcPortraitCanvas(
  canvas: HTMLCanvasElement,
  app: LayeredCharAppearance,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // v12.38: player portraits crop the pitch-rig head at a whole-pixel 2x
  const appearance = app.isPlayerKit ? app.appearance : undefined;
  if (appearance) {
    const grid = bakeClubhousePlayerFrameGrid(
      clubhousePlayerBakeInput(app, appearance),
      'front',
      0,
    );
    let top = -1;
    for (let y = 0; y < SD_SPRITE_CELL && top < 0; y += 1) {
      for (let x = 0; x < SD_SPRITE_CELL; x += 1) {
        if (grid.get(x, y)) {
          top = y;
          break;
        }
      }
    }
    const scale = Math.max(1, Math.floor(Math.min(canvas.width, canvas.height) / 24));
    const cw = Math.ceil(canvas.width / scale);
    const ch = Math.ceil(canvas.height / scale);
    const x0 = SD_SPRITE_CENTER_X - Math.floor(cw / 2);
    const y0 = Math.max(0, top - 1);
    for (let y = 0; y < ch; y += 1) {
      for (let x = 0; x < cw; x += 1) {
        const c = grid.get(x0 + x, y0 + y);
        if (!c) continue;
        ctx.fillStyle = c;
        ctx.fillRect(x * scale, y * scale, scale, scale);
      }
    }
    return;
  }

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
