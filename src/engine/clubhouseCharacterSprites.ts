import {
  getManagerAvatarRects,
  guardClubKitContrast,
  HAIR_COLOR_OPTIONS,
  normalizeAvatarForGender,
  resolveManagerPalette,
  SKIN_TONE_OPTIONS,
  type PixelManagerAvatarRects,
} from '../components/common/PixelManagerAvatar';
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

export const CHAR_SPRITE_W = 28;
export const CHAR_SPRITE_H = 36;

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
  frames: Record<ClubhouseDirection, HTMLCanvasElement[]>;
}

const DIRECTIONS: readonly ClubhouseDirection[] = ['down', 'up', 'left', 'right'];
const OUTLINE = '#141016';

const SKIRT_OUTFITS = new Set<ManagerOutfitId>([
  'female_blazer',
  'female_trench',
  'female_knit_skirt',
  'female_coat_scarf',
  'female_team_polo',
]);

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
 * Crisp 28x36 pixel-art buffer with span-sculpting and automatic 4-connected
 * 1px silhouette outlining — guarantees smooth rounded chibi contours identical
 * to PixelManagerAvatar with ZERO boxy corners or muddy double borders!
 */
class PixelGrid {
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

const DARK_SKIN_NATIONS = new Set([
  'NG', 'GH', 'SN', 'CI', 'CM', 'ML', 'GN', 'BF', 'CD', 'CG', 'GA', 'ZM', 'KE', 'JM', 'HT',
]);
const WARM_TAN_NATIONS = new Set([
  'BR', 'CO', 'EC', 'PE', 'MX', 'MA', 'DZ', 'TN', 'EG', 'TR', 'PT', 'ES', 'AR', 'UY', 'CL', 'PY', 'VE', 'FR', 'GB', 'NL', 'BE', 'US',
]);
const PLAYER_HAIR_STYLES: readonly ManagerHairStyleId[] = [
  'fluffy',
  'parted',
  'buzz',
  'curly',
  'slick',
  'mohawk',
  'long_tied',
];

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

  const code = (player.nationalityCode || '').toUpperCase().slice(0, 2);
  let skinIdx: number;
  if (DARK_SKIN_NATIONS.has(code)) {
    skinIdx = h % 3 === 0 ? 3 : 4;
  } else if (WARM_TAN_NATIONS.has(code)) {
    skinIdx = (h % 4) + 1;
  } else {
    skinIdx = h % 3;
  }
  const skin = SKIN_TONE_OPTIONS[skinIdx] ?? SKIN_TONE_OPTIONS[1];
  const skinToneId: ManagerSkinToneId = skin.id;

  const hairPool: ManagerHairColorId[] =
    skinIdx >= 4
      ? ['black', 'black', 'brown']
      : skinIdx >= 2
        ? ['brown', 'black', 'black', 'auburn']
        : ['brown', 'black', 'blonde', 'auburn', 'brown'];
  const hairColorId = hairPool[h % hairPool.length];
  const hair =
    HAIR_COLOR_OPTIONS.find((x) => x.id === hairColorId) ?? HAIR_COLOR_OPTIONS[0];

  const isVeteranBald = (player.age ?? 25) >= 34 && h % 9 === 0;
  const hairStyle: ManagerHairStyleId = isVeteranBald
    ? 'bald'
    : PLAYER_HAIR_STYLES[(h >> 3) % PLAYER_HAIR_STYLES.length];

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
    skinTone: skinToneId,
    hairStyle,
    hairColor: hairColorId,
    outfit: 'team_tracksuit',
  };

  return {
    avatarConfig,
    clubPrimary: kitPrimary,
    clubSecondary: kitSecondary,
    skinBase: skin.base,
    skinShadow: skin.shadow,
    skinHighlight: skin.highlight,
    skinBlush: skin.blush,
    hairBase: hair.base,
    hairShadow: hair.shadow,
    hairHighlight: hair.highlight,
    hairStyle,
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
 * Deterministic 28x36 chibi formal coach appearance for opponent managers in the stadium tunnel.
 */
export function resolveAiManagerAppearance(params: {
  name: string;
  clubPrimary: string;
  clubSecondary: string;
}): LayeredCharAppearance {
  const h = hashString(`coach:${params.name}`);
  const skinOptions = SKIN_TONE_OPTIONS;
  const skin = skinOptions[(h >> 2) % Math.min(3, skinOptions.length)] ?? skinOptions[1];
  const hairStyle = OPPONENT_COACH_HAIRS[(h >> 4) % OPPONENT_COACH_HAIRS.length];
  const hairColor =
    OPPONENT_COACH_HAIR_COLORS[(h >> 7) % OPPONENT_COACH_HAIR_COLORS.length];
  const outfit: ManagerOutfitId = h % 2 === 0 ? 'classic_suit' : 'navy_coat';
  return resolveManagerAppearance({
    avatar: {
      gender: 'male',
      skinTone: skin.id,
      hairStyle,
      hairColor,
      outfit,
    },
    clubPrimary: params.clubPrimary,
    clubSecondary: params.clubSecondary,
    isOutdoorTracksuit: false,
  });
}

function paintFootballerKitOverlay(
  ctx: CanvasRenderingContext2D,
  app: LayeredCharAppearance,
  yOff: number,
): void {
  if (app.bibAccent) {
    px(ctx, 10, 21 + yOff, 8, 5, app.bibAccent);
    px(ctx, 11, 22 + yOff, 6, 3, shadeHex(app.bibAccent, 1.18));
    px(ctx, 11, 21 + yOff, 6, 1, shadeHex(app.bibAccent, 0.75));
  } else {
    px(ctx, 10, 22 + yOff, 8, 2, app.topAccent);
    px(ctx, 11, 22 + yOff, 6, 1, '#ffffff');
    px(ctx, 15, 21 + yOff, 2, 2, '#facc15');
  }
  px(ctx, 9, 27 + yOff, 10, 3, app.bottomMain);
  px(ctx, 13, 28 + yOff, 2, 2, OUTLINE);
  px(ctx, 10, 30 + yOff, 3, 1, app.skinBase);
  px(ctx, 15, 30 + yOff, 3, 1, app.skinBase);
  px(ctx, 10, 31 + yOff, 3, 1, app.topMain);
  px(ctx, 15, 31 + yOff, 3, 1, app.topMain);
}

/**
 * Draws a high-craft, rounded 28x36 chibi SIDE-PROFILE character facing RIGHT
 * (mirrored cleanly for LEFT) matching PixelManagerAvatar's exact head scale,
 * glossy hair ribbons, expressive eye, feminine skirt/silhouette, and smooth 4-frame stride!
 */
function drawChibiSideView(
  ctx: CanvasRenderingContext2D,
  app: LayeredCharAppearance,
  frameIdx: number,
): void {
  const stepA = frameIdx === 1;
  const stepB = frameIdx === 3;
  const bob = stepA || stepB ? -1 : 0;
  const trail = stepA || stepB ? 1 : 0;

  // 1) Soft elliptical ground shadow
  px(ctx, 7, 33, 14, 2, 'rgba(9, 13, 22, 0.36)');
  px(ctx, 9, 32, 10, 1, 'rgba(9, 13, 22, 0.2)');

  const g = new PixelGrid(CHAR_SPRITE_W, CHAR_SPRITE_H);

  // 2) Striding Legs (natural chibi length y=26..32, clear ±3px stride!)
  const frontLegDx = stepA ? 3 : stepB ? -3 : 0;
  const backLegDx = -frontLegDx;
  const frontLift = stepA ? -1 : 0;
  const backLift = stepB ? -1 : 0;

  const paintSideLeg = (cx: number, liftY: number, isBack: boolean) => {
    const ly = 26 + liftY;
    const pants = isBack ? app.bottomShade : app.bottomMain;
    const shoe = isBack ? shadeHex(app.shoeMain, 0.78) : app.shoeMain;
    const legW = app.isFemale && app.isSkirtOrDress ? 2 : 3;

    if (app.isPlayerKit) {
      g.fillRect(cx, ly, 3, 2, pants); // shorts
      g.fillRect(cx, ly + 2, 3, 2, isBack ? app.skinShadow : app.skinBase); // calf
      g.fillRect(cx, ly + 4, 3, 1, isBack ? app.topShade : app.topMain); // club sock
      g.span(ly + 5, cx, cx + 3, shoe); // sleek cleat
      g.span(ly + 6, cx, cx + 3, shadeHex(shoe, 0.72));
      if (!isBack) g.set(cx + 2, ly + 5, app.shoeHighlight);
    } else if (app.isFemale && app.isSkirtOrDress) {
      // Sleek feminine calf + dainty heel/boot below pleated skirt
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

  // Back leg first, front leg over
  paintSideLeg(12 + backLegDx, backLift, true);
  paintSideLeg(13 + frontLegDx, frontLift, false);

  // 3) Background Swinging Arm (swings opposite front leg)
  const armSwing = stepA ? -2 : stepB ? 2 : 0;
  const by = 19 + bob;
  const backArmX = 14 - armSwing;
  g.fillRect(backArmX, by + 1, 3, 4, app.topShade);
  g.fillRect(backArmX, by + 5, 2, 1, app.skinShadow);

  // 4) Back Hair Drape behind shoulders (flowing styles)
  const hy = bob;
  if (app.hairStyle === 'long_wave' || app.hairStyle === 'half_up') {
    // Graceful S-curve cascading hair flowing down the back (slender & layered, never a flat slab!)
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
    // Layered 3D depth curve & subtle glossy wave accents
    g.fillRect(8 - trail, hy + 12, 1, 9, app.hairShadow);
    g.span(hy + 13, 5 - trail, 7 - trail, app.hairHighlight);
    g.span(hy + 17, 5 - trail, 6 - trail, app.hairHighlight);
    g.set(6 - trail, hy + 20, app.hairBase);
  } else if (app.hairStyle === 'ponytail') {
    // Graceful high arched ponytail swishing behind crown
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

  // 5) Slender Side-Profile Torso & Outfit (y=19..26, matches Front proportions!)
  if (app.isFemale) {
    // Graceful sloped shoulder, gentle bust contour, cinched waist
    g.span(by, 11, 16, app.topMain);
    g.span(by + 1, 10, 17, app.topMain);
    g.span(by + 2, 10, 18, app.topMain); // subtle feminine chest contour
    g.span(by + 3, 11, 17, app.topMain);
    g.span(by + 4, 11, 16, app.topShade); // cinched waist!
    // Soft highlight on upper chest
    g.span(by + 1, 14, 16, app.topHighlight);
    // Collar / ribbon / scarf peek at neck-front
    g.span(by, 15, 16, app.innerMain);
    g.set(17, by + 1, app.topAccent);
    g.set(17, by + 2, app.topAccent);
    if (app.hasScarf) {
      g.span(by, 10, 17, '#be123c');
      g.span(by + 1, 11, 17, '#fb7185');
      g.fillRect(9, by + 2, 2, 3, '#be123c'); // scarf tail trailing behind
    }
    if (app.isSkirtOrDress) {
      // Flared pleated skirt (y=24..26) with crisp pleat shading!
      g.span(by + 5, 10, 18, app.bottomMain);
      g.span(by + 6, 9, 19, app.bottomMain);
      g.span(by + 7, 9, 19, app.bottomShade);
      // Pleat folds & waist trim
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
    // Athletic male / player side torso
    g.span(by, 10, 17, app.topMain);
    g.span(by + 1, 10, 18, app.topMain);
    g.span(by + 2, 10, 18, app.topMain);
    g.span(by + 3, 10, 17, app.topMain);
    g.span(by + 4, 10, 17, app.topShade);
    g.span(by + 5, 10, 17, app.topShade);
    g.span(by + 1, 13, 16, app.topHighlight);
    if (app.isPlayerKit) {
      if (app.bibAccent) {
        g.fillRect(11, by + 1, 6, 4, app.bibAccent);
        g.span(by + 2, 12, 16, shadeHex(app.bibAccent, 1.18));
      } else {
        g.span(by + 2, 13, 17, app.topAccent);
        g.set(16, by + 1, '#facc15'); // crest peek
      }
      g.span(by + 6, 10, 17, app.bottomMain);
      g.span(by + 7, 10, 17, app.bottomShade);
    } else {
      // Crisp shirt collar & club tie peek
      g.span(by, 15, 17, app.innerMain);
      g.set(17, by + 1, app.topAccent);
      g.set(17, by + 2, app.topAccent);
      g.set(17, by + 3, app.topAccent);
      g.span(by + 6, 10, 17, app.bottomMain);
      g.span(by + 7, 10, 17, app.bottomShade);
    }
  }

  // Slender neck connecting torso to chibi head
  g.span(hy + 18, 12, 14, app.skinShadow);
  g.set(14, hy + 18, app.skinBase);

  // 6) Smooth Rounded Chibi Side Head (y=4..17, EXACT same height as Front!)
  g.span(hy + 4, 8, 17, app.skinBase);
  g.span(hy + 5, 7, 18, app.skinBase);
  g.span(hy + 6, 7, 19, app.skinBase);
  for (let y = 7; y <= 13; y += 1) {
    g.span(hy + y, 7, 20, app.skinBase);
  }
  g.span(hy + 14, 7, 20, app.skinBase); // cute smooth cheek curve
  g.span(hy + 15, 8, 19, app.skinBase);
  g.span(hy + 16, 9, 18, app.skinBase);
  g.span(hy + 17, 11, 16, app.skinShadow);
  // Subtle forehead highlight & soft lower-jaw contour
  g.span(hy + 9, 16, 18, app.skinHighlight);
  g.span(hy + 16, 10, 14, app.skinShadow);
  // Crisp delicate chin underside line so head separates cleanly over collar
  g.span(hy + 17, 15, 17, OUTLINE);

  // Side Ear (visible on short/tied styles)
  const hairCoversEar =
    app.hairStyle === 'long_wave' ||
    app.hairStyle === 'half_up' ||
    app.hairStyle === 'bob' ||
    app.hairStyle === 'braid';
  if (!hairCoversEar) {
    g.fillRect(10, hy + 12, 2, 3, app.skinBase);
    g.set(10, hy + 13, app.skinShadow);
    if (app.isFemale) {
      g.set(11, hy + 14, '#fde68a'); // dainty pearl/gold stud
    }
  }

  // 7) Expressive PixelManagerAvatar-DNA Side Eye, Blush & Smile
  if (app.isFemale) {
    g.span(hy + 10, 16, 18, '#36262c'); // arched slender brow
    g.span(hy + 11, 15, 19, OUTLINE); // crisp upper lash with subtle flick
    g.fillRect(17, hy + 11, 2, 3, '#1a1726'); // glossy deep iris
    g.set(17, hy + 11, '#ffffff'); // bright main catchlight
    g.set(18, hy + 13, '#4c4668'); // lower iris gleam
    g.fillRect(19, hy + 12, 1, 2, '#ffffff'); // sclera
    g.span(hy + 14, 14, 16, app.skinBlush); // soft rosy cheek blush
    g.set(19, hy + 15, '#d87a80'); // dainty rose smile
  } else {
    g.span(hy + 10, 16, 18, OUTLINE); // confident male brow
    g.fillRect(17, hy + 11, 2, 3, '#161822'); // deep iris
    g.set(17, hy + 11, '#e2e8f0'); // specular glint
    g.set(18, hy + 13, '#334155');
    g.fillRect(19, hy + 11, 1, 3, '#ffffff'); // sclera
    g.set(19, hy + 15, '#a97464'); // subtle confident mouth
  }

  // 8) Sculpted Rounded Side Crown Hair, Glossy Halo & Style Details (17 styles!)
  if (app.hairStyle === 'bald') {
    g.span(hy + 3, 9, 16, app.skinBase);
    g.span(hy + 4, 8, 17, app.skinBase);
    g.span(hy + 5, 11, 14, app.skinHighlight);
    g.span(hy + 5, 12, 13, '#ffffff');
    g.span(hy + 12, 7, 8, app.skinShadow);
  } else if (app.hairStyle === 'cap') {
    // Sleek athletic cap dome + curved forward visor
    g.span(hy + 2, 9, 17, app.topMain);
    g.span(hy + 3, 7, 19, app.topMain);
    g.span(hy + 4, 6, 19, app.topMain);
    g.span(hy + 5, 6, 20, app.topMain);
    g.span(hy + 6, 6, 23, app.topShade); // curved forward brim!
    g.span(hy + 7, 19, 23, app.topShade);
    g.span(hy + 3, 10, 16, app.topHighlight);
    g.span(hy + 4, 12, 17, app.topHighlight);
    g.set(18, hy + 5, app.topAccent); // cap front trim
    // Hair nape under cap
    g.fillRect(6, hy + 7, 4, 6, app.hairBase);
    g.fillRect(6, hy + 11, 3, 3, app.hairShadow);
  } else if (app.hairStyle === 'mohawk') {
    // Stylish arched mohawk crest + clean tapered undercut fade (never a blocky rectangle!)
    g.span(hy + 0, 11, 17, app.hairBase);
    g.span(hy + 1, 9, 19, app.hairBase);
    g.span(hy + 2, 8, 20, app.hairBase);
    g.span(hy + 3, 7, 19, app.hairBase);
    g.span(hy + 4, 7, 18, app.hairShadow);
    // Bold highlight sweep along top crest
    g.span(hy + 1, 11, 17, app.hairHighlight);
    g.span(hy + 2, 13, 18, app.hairHighlight);
    // Smooth tapered back & undercut fade
    g.span(hy + 5, 6, 13, app.hairShadow);
    g.span(hy + 6, 6, 11, app.hairShadow);
    g.span(hy + 7, 6, 9, app.hairShadow);
    g.fillRect(6, hy + 8, 3, 5, app.hairShadow);
    g.span(hy + 5, 14, 17, app.skinShadow); // soft undercut fade line
  } else if (app.hairStyle === 'buzz') {
    g.span(hy + 3, 9, 17, app.hairBase);
    g.span(hy + 4, 7, 18, app.hairBase);
    g.span(hy + 5, 6, 19, app.hairBase);
    g.span(hy + 6, 6, 19, app.hairBase);
    g.span(hy + 4, 10, 16, app.hairHighlight);
    g.fillRect(6, hy + 7, 4, 6, app.hairShadow);
    g.span(hy + 7, 10, 14, app.hairBase);
  } else {
    // Rich rounded chibi anime crown (y=2..9) matching PixelManagerAvatar volume!
    g.span(hy + 2, 9, 17, app.hairBase);
    g.span(hy + 3, 7, 19, app.hairBase);
    g.span(hy + 4, 6, 20, app.hairBase);
    g.span(hy + 5, 5, 20, app.hairBase);
    g.span(hy + 6, 5, 20, app.hairBase);
    g.span(hy + 7, 5, 20, app.hairBase);
    g.span(hy + 8, 5, 19, app.hairBase);
    // Curved silky anime highlight band across crown!
    g.span(hy + 4, 9, 16, app.hairHighlight);
    g.span(hy + 5, 11, 17, app.hairHighlight);
    // Soft feathered bangs framing forehead (never a flat brick!)
    g.span(hy + 8, 15, 20, app.hairBase);
    g.span(hy + 9, 16, 19, app.hairBase);
    g.set(20, hy + 9, app.hairShadow);
    g.set(17, hy + 10, app.hairShadow);
    // Back-of-head rounded hair mass
    g.fillRect(5, hy + 9, 5, 5, app.hairBase);
    g.fillRect(6, hy + 13, 4, 3, app.hairShadow);
    // Soft cheek-framing sideburn / temple lock
    g.fillRect(11, hy + 9, 3, 4, app.hairBase);
    g.set(12, hy + 13, app.hairShadow);

    if (app.hairStyle === 'curly') {
      g.span(hy + 1, 8, 17, app.hairBase);
      g.span(hy + 2, 7, 19, app.hairBase);
      g.span(hy + 2, 9, 15, app.hairHighlight);
      g.set(6, hy + 3, app.hairBase);
      g.set(20, hy + 5, app.hairBase);
    } else if (app.hairStyle === 'updo_bun') {
      // High chignon bun perched cleanly at upper-back crown
      g.span(hy + 0, 6, 10, app.hairBase);
      g.span(hy + 1, 5, 11, app.hairBase);
      g.span(hy + 2, 5, 11, app.hairShadow);
      g.span(hy + 1, 6, 9, app.hairHighlight);
      g.set(10, hy + 1, '#fbbf24'); // gold hairpin
      g.set(11, hy + 0, '#fde68a');
    } else if (app.hairStyle === 'ponytail') {
      // Satin hair ribbon cleanly layered OVER crown-tail junction!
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
      // Rounded inward-curving C-curl bob framing jawline!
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
      // Slender front-cheek framing wave lock cleanly separated from back hair by shadow crease!
      g.fillRect(10, hy + 10, 1, 9, app.hairShadow);
      g.fillRect(11, hy + 10, 2, 7, app.hairBase);
      g.fillRect(11, hy + 17, 2, 3, app.hairShadow);
      g.set(12, hy + 13, app.hairHighlight);
      g.set(12, hy + 16, app.hairBase);
    } else if (app.hairStyle === 'braid') {
      // Woven side braid draping neatly over shoulder
      g.fillRect(8, hy + 10, 4, 12, app.hairBase);
      g.set(9, hy + 12, app.hairHighlight);
      g.set(10, hy + 13, app.hairShadow);
      g.set(9, hy + 14, app.hairHighlight);
      g.set(10, hy + 15, app.hairShadow);
      g.set(9, hy + 16, app.hairHighlight);
      g.set(10, hy + 17, app.hairShadow);
      g.set(9, hy + 18, app.hairHighlight);
      g.span(hy + 20, 8, 11, '#fbbf24'); // gold braid tie
      g.span(hy + 21, 9, 10, app.hairShadow);
    }
  }

  // 9) Foreground Swinging Arm (crisp contour so sleeve pops cleanly against torso!)
  const fgArmX = 12 + armSwing;
  g.fillRect(fgArmX, by + 1, 3, 5, app.topMain);
  g.fillRect(fgArmX + 1, by + 1, 1, 4, app.topHighlight);
  g.fillRect(fgArmX, by + 2, 1, 4, app.topShade);
  g.fillRect(fgArmX + 3, by + 2, 1, 4, OUTLINE); // crisp front sleeve separation
  g.fillRect(fgArmX + 1, by + 6, 2, 1, app.skinBase); // cute chibi hand

  // 10) Apply crisp 1px outer contour & flush!
  g.applyOuterOutline(OUTLINE);
  g.flush(ctx);
}

/**
 * Draws a high-craft, rounded 28x36 chibi BACK view (`up` direction) matching
 * PixelManagerAvatar's exact silhouette, feminine skirt/waist, glossy hair waves,
 * and lively 4-frame walking animation!
 */
function drawChibiBackView(
  ctx: CanvasRenderingContext2D,
  app: LayeredCharAppearance,
  frameIdx: number,
): void {
  const stepLeft = frameIdx === 1;
  const stepRight = frameIdx === 3;
  const bob = stepLeft || stepRight ? -1 : 0;
  const hairSway = stepLeft ? 1 : stepRight ? -1 : 0;

  // 1) Soft elliptical ground shadow
  px(ctx, 7, 33, 14, 2, 'rgba(9, 13, 22, 0.36)');
  px(ctx, 9, 32, 10, 1, 'rgba(9, 13, 22, 0.2)');

  const g = new PixelGrid(CHAR_SPRITE_W, CHAR_SPRITE_H);

  // 2) Alternating Walking Legs & Cute Shoe Heels (y=26..32)
  const lLift = stepLeft ? -2 : 0;
  const rLift = stepRight ? -2 : 0;

  const paintBackLeg = (lx: number, lift: number, isLifted: boolean) => {
    const ly = 26 + lift;
    const legW = app.isFemale && app.isSkirtOrDress ? 2 : 3;
    if (app.isPlayerKit) {
      g.fillRect(lx, ly, 3, 2, app.bottomMain);
      g.fillRect(lx, ly + 2, 3, 1, app.skinBase);
      g.fillRect(lx, ly + 3, 3, 1, app.topMain);
      g.fillRect(lx, ly + 4, 3, 2, isLifted ? shadeHex(app.shoeMain, 0.65) : app.shoeMain);
    } else if (app.isFemale && app.isSkirtOrDress) {
      g.fillRect(lx, ly + 1, legW, 3, app.skinBase);
      g.fillRect(lx, ly + 4, legW, 2, isLifted ? shadeHex(app.shoeMain, 0.68) : app.shoeMain);
    } else {
      g.fillRect(lx, ly, 3, 4, app.bottomMain);
      g.fillRect(lx, ly + 4, 3, 2, isLifted ? shadeHex(app.shoeMain, 0.65) : app.shoeMain);
    }
  };

  paintBackLeg(app.isFemale && app.isSkirtOrDress ? 11 : 10, lLift, stepLeft);
  paintBackLeg(app.isFemale && app.isSkirtOrDress ? 15 : 15, rLift, stepRight);

  // 3) Swinging Sleeves / Arms (opposite to leg stride!)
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

  // 4) Gender-Distinct Back Torso & Skirt / Jersey (y=19..26, matches Front PixelManagerAvatar!)
  if (app.isFemale) {
    // Sloped shoulders + hourglass cinched waist
    g.span(by, 10, 17, app.topMain);
    g.span(by + 1, 9, 18, app.topMain);
    g.span(by + 2, 9, 18, app.topMain);
    g.span(by + 3, 10, 17, app.topMain); // cinched waist
    g.span(by + 4, 10, 17, app.topShade);
    // Soft shoulder highlight & tailored center seam
    g.span(by + 1, 10, 17, app.topHighlight);
    g.fillRect(13, by + 2, 2, 2, app.topShade);
    // Back collar accent / scarf
    g.span(by, 12, 15, app.innerMain);
    if (app.hasScarf) {
      g.span(by, 9, 18, '#be123c');
      g.span(by + 1, 10, 17, '#fb7185');
      g.fillRect(15, by + 2, 3, 3, '#be123c');
    }
    if (app.isSkirtOrDress) {
      // Flared pleated skirt (exact Front x=8..19 silhouette!)
      g.span(by + 4, 10, 17, app.topAccent); // waist ribbon / belt
      g.span(by + 5, 9, 18, app.bottomMain);
      g.span(by + 6, 8, 19, app.bottomMain);
      g.span(by + 7, 8, 19, app.bottomShade);
      // Delicate vertical skirt pleats
      g.fillRect(10, by + 5, 1, 2, app.bottomHighlight);
      g.fillRect(13, by + 5, 2, 2, app.bottomShade);
      g.fillRect(17, by + 5, 1, 2, app.bottomHighlight);
    } else {
      g.span(by + 5, 9, 18, app.bottomMain);
      g.span(by + 6, 9, 18, app.bottomMain);
      g.span(by + 7, 10, 17, app.bottomShade);
    }
  } else {
    // Athletic male / player back torso
    g.span(by, 9, 18, app.topMain);
    g.span(by + 1, 8, 19, app.topMain);
    g.span(by + 2, 8, 19, app.topMain);
    g.span(by + 3, 9, 18, app.topMain);
    g.span(by + 4, 9, 18, app.topMain);
    g.span(by + 5, 9, 18, app.topShade);
    g.span(by + 1, 10, 17, app.topHighlight);
    if (app.isPlayerKit) {
      // Back collar trim
      g.span(by, 11, 16, app.topAccent);
      if (app.bibAccent) {
        g.fillRect(10, by + 1, 8, 4, app.bibAccent);
      }
      // Crisp stylized back jersey number
      const numCol = '#f8fafc';
      const n = (app.jerseyNumberSeed ?? 10) % 4;
      if (n === 0) {
        g.span(by + 2, 12, 15, numCol);
        g.fillRect(14, by + 3, 2, 2, numCol);
      } else if (n === 1) {
        g.fillRect(13, by + 2, 2, 3, numCol);
      } else if (n === 2) {
        g.span(by + 2, 11, 16, numCol);
        g.set(12, by + 3, numCol);
        g.set(15, by + 3, numCol);
        g.span(by + 4, 11, 16, numCol);
      } else {
        g.span(by + 2, 12, 15, numCol);
        g.set(15, by + 3, numCol);
        g.span(by + 4, 12, 15, numCol);
      }
      g.span(by + 6, 9, 18, app.bottomMain);
      g.span(by + 7, 9, 18, app.bottomShade);
    } else {
      // Manager tailored suit / coat / tracksuit back
      g.span(by, 11, 16, app.topAccent);
      g.fillRect(13, by + 2, 2, 4, app.topShade);
      g.span(by + 6, 9, 18, app.bottomMain);
      g.span(by + 7, 9, 18, app.bottomShade);
    }
  }

  // 5) Slender Nape of Neck (visible on short / tied styles)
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

  // Symmetrical ears peeking out on short/tied styles
  if (!hidesNape) {
    g.fillRect(5, hy + 13, 1, 3, app.skinBase);
    g.fillRect(22, hy + 13, 1, 3, app.skinBase);
    if (app.isFemale) {
      g.set(5, hy + 15, '#fde68a');
      g.set(22, hy + 15, '#fde68a');
    }
  }

  // 6) Rounded Chibi Back Head & 17 Sculpted Hairstyles (y=3..17, matches Front!)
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
    // Specular gleam
    g.span(hy + 5, 10, 14, app.skinHighlight);
    g.span(hy + 5, 11, 12, '#ffffff');
  } else {
    // Full rounded anime-chibi back crown dome
    g.span(hy + 3, 9, 18, app.hairBase);
    g.span(hy + 4, 7, 20, app.hairBase);
    g.span(hy + 5, 6, 21, app.hairBase);
    for (let y = 6; y <= 13; y += 1) {
      g.span(hy + y, 5, 22, app.hairBase);
    }
    g.span(hy + 14, 6, 21, app.hairBase);
    g.span(hy + 15, 7, 20, app.hairShadow);
    g.span(hy + 16, 9, 18, app.hairShadow);

    // Glossy curved anime halo highlight (silky broken arc, never a flat bar!)
    g.span(hy + 5, 9, 12, app.hairHighlight);
    g.span(hy + 5, 15, 18, app.hairHighlight);
    g.span(hy + 6, 11, 16, app.hairHighlight);

    // Subtle nape hair-strand texture on short cuts
    if (!hidesNape) {
      g.set(9, hy + 15, app.hairBase);
      g.set(13, hy + 16, app.hairBase);
      g.set(17, hy + 15, app.hairBase);
    }

    // Bespoke back sculpting for all distinctive hairstyles
    if (app.hairStyle === 'cap') {
      g.span(hy + 3, 9, 18, app.topMain);
      g.span(hy + 4, 7, 20, app.topMain);
      g.span(hy + 5, 6, 21, app.topMain);
      for (let y = 6; y <= 9; y += 1) {
        g.span(hy + y, 5, 22, app.topMain);
      }
      g.span(hy + 4, 10, 17, app.topHighlight);
      g.span(hy + 5, 9, 18, app.topHighlight);
      // Cap back adjustment strap & hair peek
      g.span(hy + 8, 11, 16, app.hairBase);
      g.span(hy + 9, 11, 16, app.topShade);
    } else if (app.hairStyle === 'mohawk') {
      // Smooth undercut side fade (soft shadow, never raw tan stripes!) + bold central crest
      for (let y = 7; y <= 14; y += 1) {
        g.span(hy + y, 6, 9, app.hairShadow);
        g.span(hy + y, 18, 21, app.hairShadow);
      }
      g.span(hy + 12, 6, 8, app.skinShadow);
      g.span(hy + 13, 6, 8, app.skinShadow);
      g.span(hy + 12, 19, 21, app.skinShadow);
      g.span(hy + 13, 19, 21, app.skinShadow);
      // Tall central mohawk crest with crisp highlight ridge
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
      // Elegant sculpted hourglass long waves (slight neck taper -> flowing shoulder waves -> feathered tips)
      g.span(hy + 13, 6, 21, app.hairBase);
      g.span(hy + 14, 6 + hairSway, 21 + hairSway, app.hairShadow); // soft crown-to-drape depth crease!
      for (let y = 15; y <= 20; y += 1) {
        const w = y === 17 || y === 18 ? 1 : 0;
        g.span(hy + y, 5 - w + hairSway, 22 + w + hairSway, app.hairBase);
      }
      // Sculpted scalloped 3-strand wavy hem (shows skirt cleanly beneath!)
      g.span(hy + 21, 5 + hairSway, 22 + hairSway, app.hairShadow);
      g.span(hy + 22, 6 + hairSway, 10 + hairSway, app.hairShadow);
      g.span(hy + 22, 12 + hairSway, 15 + hairSway, app.hairShadow);
      g.span(hy + 22, 17 + hairSway, 21 + hairSway, app.hairShadow);
      g.span(hy + 23, 7 + hairSway, 9 + hairSway, app.hairShadow);
      g.span(hy + 23, 18 + hairSway, 20 + hairSway, app.hairShadow);
      // Natural vertical hair-strand parting shadows (gives lush 3D anime texture!)
      g.fillRect(10 + hairSway, hy + 15, 1, 7, app.hairShadow);
      g.fillRect(17 + hairSway, hy + 15, 1, 7, app.hairShadow);
      g.fillRect(13 + hairSway, hy + 16, 2, 5, app.hairShadow);
      // Silky wave highlight accents along each strand
      g.span(hy + 16, 7 + hairSway, 9 + hairSway, app.hairHighlight);
      g.span(hy + 16, 12 + hairSway, 15 + hairSway, app.hairHighlight);
      g.span(hy + 16, 18 + hairSway, 20 + hairSway, app.hairHighlight);
      g.span(hy + 19, 6 + hairSway, 8 + hairSway, app.hairHighlight);
      g.span(hy + 19, 19 + hairSway, 21 + hairSway, app.hairHighlight);
      if (app.hairStyle === 'half_up') {
        // Dainty centered satin bow tying the half-up strands
        g.span(hy + 9, 11, 16, '#f43f5e');
        g.span(hy + 10, 12, 15, '#f43f5e');
        g.span(hy + 9, 13, 14, '#fda4af');
        g.set(11, hy + 11, '#be123c');
        g.set(16, hy + 11, '#be123c');
      }
    } else if (app.hairStyle === 'bob') {
      // Smooth rounded C-curl bob curving neatly at shoulders
      for (let y = 12; y <= 17; y += 1) {
        g.span(hy + y, 5, 22, app.hairBase);
      }
      g.span(hy + 18, 6, 21, app.hairShadow);
      g.span(hy + 19, 8, 19, app.hairShadow);
      g.span(hy + 14, 8, 19, app.hairHighlight);
      g.set(13, hy + 14, app.hairBase);
    } else if (app.hairStyle === 'ponytail') {
      // Satin bow + swaying voluminous high ponytail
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
      // Twin ribbons + bouncing twin tails on left & right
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
      // Rounded bob back + sculpted woven plait descending smoothly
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

  // 7) Single clean 1px outer silhouette contour & flush!
  g.applyOuterOutline(OUTLINE);
  g.flush(ctx);
}

/**
 * Bakes one crisp 28x36 frame matching PixelManagerAvatar's exact chibi art style
 * across ALL 4 true directions (`down`, `up`, `left`, `right`) × 4 lively walking frames.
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

  // Front (`down`) view: exact PixelManagerAvatar chibi + crisp alternating step stride!
  const stepLeft = frameIdx === 1;
  const stepRight = frameIdx === 3;
  const bob = stepLeft || stepRight ? -1 : 0;

  px(ctx, 7, 33, 14, 2, 'rgba(9, 13, 22, 0.36)');
  px(ctx, 9, 32, 10, 1, 'rgba(9, 13, 22, 0.2)');

  drawAvatarRects(ctx, baseRects, 0, bob);

  if (app.isPlayerKit) {
    paintFootballerKitOverlay(ctx, app, bob);
  }

  // Clean 2px alternating front step lift (keeps planted foot anchored cleanly on ground!)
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
  return { frames };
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
  px(ctx, x + 3, y + 2, 3, 7, app.hairBase);
  px(ctx, x + 4, y + 2, 1, 5, app.hairHighlight);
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
  ctx.drawImage(frame, 0, 1, 28, 32, 0, 0, canvas.width, canvas.height);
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
