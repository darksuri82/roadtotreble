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
  hairBase: string;
  hairShadow: string;
  hairHighlight: string;
  hairStyle: ManagerHairStyleId;
  isFemale: boolean;
  topMain: string;
  topShade: string;
  topHighlight: string;
  topAccent: string;
  bottomMain: string;
  bottomShade: string;
  shoeMain: string;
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

  return {
    avatarConfig: effectiveCfg,
    clubPrimary: params.clubPrimary,
    clubSecondary: params.clubSecondary,
    skinBase: pal.skin.base,
    skinShadow: pal.skin.shadow,
    skinHighlight: pal.skin.highlight,
    hairBase: pal.hair.base,
    hairShadow: pal.hair.shadow,
    hairHighlight: pal.hair.highlight,
    hairStyle: effectiveCfg.hairStyle,
    isFemale: effectiveCfg.gender === 'female',
    topMain: pal.topMain,
    topShade: pal.topShade,
    topHighlight: pal.topHighlight,
    topAccent: kit.trim,
    bottomMain: pal.bottomMain,
    bottomShade: shadeHex(pal.bottomMain, 0.72),
    shoeMain: pal.shoeMain,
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
}): LayeredCharAppearance {
  const { player, clubPrimary, clubSecondary, roleTag, isAcademyYouth } = params;
  const h = hashString(`${player.id}:${player.nationalityCode}`);
  const kit = guardClubKitContrast(clubPrimary, clubSecondary);

  const code = (player.nationalityCode || '').toUpperCase().slice(0, 2);
  let skinToneId: ManagerSkinToneId;
  let skinIdx: number;
  if (DARK_SKIN_NATIONS.has(code)) {
    skinIdx = h % 3 === 0 ? 3 : 4;
  } else if (WARM_TAN_NATIONS.has(code)) {
    skinIdx = (h % 4) + 1;
  } else {
    skinIdx = h % 3;
  }
  const skin = SKIN_TONE_OPTIONS[skinIdx] ?? SKIN_TONE_OPTIONS[1];
  skinToneId = skin.id;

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

  const bibAccent =
    roleTag === 'focused'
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
    hairBase: hair.base,
    hairShadow: hair.shadow,
    hairHighlight: hair.highlight,
    hairStyle,
    isFemale: false,
    topMain: kitPrimary,
    topShade: shadeHex(kitPrimary, 0.72),
    topHighlight: shadeHex(kitPrimary, 1.22),
    topAccent: kitSecondary,
    bottomMain: isGk ? '#1e293b' : '#172030',
    bottomShade: '#0d131d',
    shoeMain: h % 2 === 0 ? '#f8fafc' : '#38bdf8',
    isPlayerKit: true,
    isGk,
    isAcademyYouth,
    bibAccent,
    jerseyNumberSeed: (h % 29) + 1,
  };
}

/**
 * Overpaints the jersey shorts/socks detail on top of the PixelManagerAvatar base
 * so squad players look unmistakably like footballers in the exact same 28x34 chibi style.
 */
function paintFootballerKitOverlay(
  ctx: CanvasRenderingContext2D,
  app: LayeredCharAppearance,
  yOff: number,
): void {
  // Subtle training bib or crisp club chest stripe
  if (app.bibAccent) {
    px(ctx, 10, 21 + yOff, 8, 5, app.bibAccent);
    px(ctx, 11, 22 + yOff, 6, 3, shadeHex(app.bibAccent, 1.18));
    px(ctx, 11, 21 + yOff, 6, 1, shadeHex(app.bibAccent, 0.75));
  } else {
    px(ctx, 10, 22 + yOff, 8, 2, app.topAccent);
    px(ctx, 11, 22 + yOff, 6, 1, '#ffffff');
    // Mini club crest pixel on left chest
    px(ctx, 15, 21 + yOff, 2, 2, '#facc15');
  }
  // Shorts + exposed athletic calves + team socks
  px(ctx, 9, 27 + yOff, 10, 3, app.bottomMain);
  px(ctx, 13, 28 + yOff, 2, 2, OUTLINE); // shorts leg divider
  px(ctx, 10, 30 + yOff, 3, 1, app.skinBase); // left knee
  px(ctx, 15, 30 + yOff, 3, 1, app.skinBase); // right knee
  px(ctx, 10, 31 + yOff, 3, 1, app.topMain); // left sock
  px(ctx, 15, 31 + yOff, 3, 1, app.topMain); // right sock
}

/**
 * Draws the matching 28x34 chibi BACK view (`up` direction) preserving the exact
 * head silhouette, hair style (long waves, bob, ponytail, bun, twintail, braid, cap, bald),
 * and outfit colors of PixelManagerAvatar.
 */
function drawChibiBackView(
  ctx: CanvasRenderingContext2D,
  app: LayeredCharAppearance,
  frameIdx: number,
): void {
  const stepLeft = frameIdx === 1;
  const stepRight = frameIdx === 3;
  const bob = stepLeft || stepRight ? -1 : 0;

  // Ground shadow
  px(ctx, 7, 33, 14, 2, 'rgba(9, 13, 22, 0.36)');
  px(ctx, 9, 32, 10, 1, 'rgba(9, 13, 22, 0.2)');

  // Legs & Shoes (with stride animation)
  const lLegY = 27 + (stepLeft ? -1 : 0);
  const rLegY = 27 + (stepRight ? -1 : 0);
  px(ctx, 9, lLegY, 4, 5, OUTLINE);
  px(ctx, 10, lLegY, 2, 4, app.bottomMain);
  px(ctx, 10, lLegY + 3, 2, 2, app.shoeMain);

  px(ctx, 15, rLegY, 4, 5, OUTLINE);
  px(ctx, 16, rLegY, 2, 4, app.bottomMain);
  px(ctx, 16, rLegY + 3, 2, 2, app.shoeMain);

  if (app.isPlayerKit) {
    px(ctx, 10, lLegY + 2, 2, 1, app.topMain);
    px(ctx, 16, rLegY + 2, 2, 1, app.topMain);
  }

  // Torso & Arms back
  const by = 19 + bob;
  px(ctx, 7, by, 14, 9, OUTLINE);
  px(ctx, 8, by + 1, 12, 7, app.topMain);
  px(ctx, 9, by + 1, 10, 2, app.topHighlight);
  px(ctx, 8, by + 6, 12, 2, app.topShade);
  // Arms swing
  const lArm = stepLeft ? 1 : stepRight ? -1 : 0;
  px(ctx, 6, by + 2 + lArm, 2, 5, OUTLINE);
  px(ctx, 7, by + 2 + lArm, 1, 4, app.topShade);
  px(ctx, 20, by + 2 - lArm, 2, 5, OUTLINE);
  px(ctx, 20, by + 2 - lArm, 1, 4, app.topShade);

  // Back shoulder trim or jersey number
  if (app.isPlayerKit) {
    if (app.bibAccent) {
      px(ctx, 10, by + 2, 8, 5, app.bibAccent);
    }
    // Crisp white pixel jersey number silhouette on back
    px(ctx, 12, by + 2, 4, 1, '#f8fafc');
    px(ctx, 14, by + 3, 2, 3, '#f8fafc');
    px(ctx, 12, by + 5, 4, 1, '#f8fafc');
  } else {
    // Manager jacket back seam & collar
    px(ctx, 11, by + 1, 6, 1, app.topAccent);
    px(ctx, 13, by + 2, 2, 5, app.topShade);
  }

  // Head back (28x34 exact head contour!)
  const hy = 3 + bob;
  if (app.hairStyle === 'bald') {
    px(ctx, 7, hy + 2, 14, 13, OUTLINE);
    px(ctx, 8, hy + 3, 12, 11, app.skinBase);
    px(ctx, 10, hy + 4, 6, 2, app.skinHighlight);
    px(ctx, 8, hy + 12, 12, 2, app.skinShadow);
  } else {
    // Full rich shaded back hair matching hairstyle
    px(ctx, 6, hy + 1, 16, 14, OUTLINE);
    px(ctx, 7, hy + 2, 14, 12, app.hairBase);
    px(ctx, 9, hy + 3, 10, 3, app.hairHighlight);
    px(ctx, 7, hy + 11, 14, 3, app.hairShadow);
    // Neck skin peeking cleanly beneath short cuts
    if (
      app.hairStyle !== 'long_wave' &&
      app.hairStyle !== 'half_up' &&
      app.hairStyle !== 'bob' &&
      app.hairStyle !== 'braid'
    ) {
      px(ctx, 11, hy + 14, 6, 2, app.skinShadow);
    }

    if (app.hairStyle === 'cap') {
      px(ctx, 7, hy + 1, 14, 7, app.topMain);
      px(ctx, 9, hy + 2, 10, 2, app.topHighlight);
      px(ctx, 11, hy + 6, 6, 2, app.topShade);
    } else if (app.hairStyle === 'long_wave' || app.hairStyle === 'half_up') {
      px(ctx, 5, hy + 10, 18, 12, OUTLINE);
      px(ctx, 6, hy + 10, 16, 11, app.hairBase);
      px(ctx, 8, hy + 12, 12, 2, app.hairHighlight);
      px(ctx, 6, hy + 18, 16, 3, app.hairShadow);
      if (app.hairStyle === 'half_up') {
        px(ctx, 11, hy + 8, 6, 2, '#f43f5e');
      }
    } else if (app.hairStyle === 'bob') {
      px(ctx, 6, hy + 10, 16, 7, OUTLINE);
      px(ctx, 7, hy + 10, 14, 6, app.hairBase);
      px(ctx, 7, hy + 14, 14, 2, app.hairShadow);
    } else if (app.hairStyle === 'ponytail' || app.hairStyle === 'long_tied') {
      px(ctx, 11, hy + 9, 6, 10, OUTLINE);
      px(ctx, 12, hy + 9, 4, 9, app.hairBase);
      px(ctx, 12, hy + 8, 4, 2, app.isFemale ? '#f43f5e' : '#cbd5e1');
    } else if (app.hairStyle === 'updo_bun') {
      px(ctx, 10, hy - 2, 8, 5, OUTLINE);
      px(ctx, 11, hy - 1, 6, 3, app.hairBase);
      px(ctx, 12, hy - 1, 4, 1, app.hairHighlight);
    } else if (app.hairStyle === 'twintail') {
      px(ctx, 3, hy + 11, 5, 10, OUTLINE);
      px(ctx, 4, hy + 12, 3, 8, app.hairBase);
      px(ctx, 20, hy + 11, 5, 10, OUTLINE);
      px(ctx, 21, hy + 12, 3, 8, app.hairBase);
    } else if (app.hairStyle === 'braid') {
      px(ctx, 11, hy + 12, 6, 11, OUTLINE);
      px(ctx, 12, hy + 12, 4, 10, app.hairBase);
      px(ctx, 13, hy + 14, 2, 1, app.hairHighlight);
      px(ctx, 13, hy + 17, 2, 1, app.hairHighlight);
      px(ctx, 12, hy + 20, 4, 1, '#fbbf24');
    }
  }
}

/**
 * Bakes one crisp 28x36 frame matching PixelManagerAvatar's exact chibi visual style.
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

  const stepLeft = frameIdx === 1;
  const stepRight = frameIdx === 3;
  const bob = stepLeft || stepRight ? -1 : 0;

  // 1) Soft elliptical ground shadow
  px(ctx, 7, 33, 14, 2, 'rgba(9, 13, 22, 0.36)');
  px(ctx, 9, 32, 10, 1, 'rgba(9, 13, 22, 0.2)');

  // 2) Rasterize exact PixelManagerAvatar chibi (flipped for left, subtly shifted for right)
  ctx.save();
  if (dir === 'left') {
    ctx.translate(CHAR_SPRITE_W, 0);
    ctx.scale(-1, 1);
  }
  const xShift = dir === 'left' || dir === 'right' ? 1 : 0;
  drawAvatarRects(ctx, baseRects, xShift, bob);

  if (app.isPlayerKit) {
    paintFootballerKitOverlay(ctx, app, bob);
  }

  // 3) Subtle animated walking stride on shoes/legs (frames 1 & 3)
  if (stepLeft) {
    // Lift left shoe slightly forward
    ctx.clearRect(8 + xShift, 31 + bob, 6, 3);
    px(ctx, 9 + xShift, 30 + bob, 4, 2, app.shoeMain);
    px(ctx, 9 + xShift, 32 + bob, 4, 1, OUTLINE);
  } else if (stepRight) {
    // Lift right shoe slightly forward
    ctx.clearRect(14 + xShift, 31 + bob, 6, 3);
    px(ctx, 15 + xShift, 30 + bob, 4, 2, app.shoeMain);
    px(ctx, 15 + xShift, 32 + bob, 4, 1, OUTLINE);
  }

  // Side gaze glance polish when walking left/right so eyes clearly look in movement direction
  if (dir === 'left' || dir === 'right') {
    px(ctx, 11 + xShift, 13 + bob, 1, 2, '#141016');
    px(ctx, 17 + xShift, 13 + bob, 1, 2, '#141016');
  }
  ctx.restore();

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

/**
 * Draws an injured player resting horizontally on a medical bed in matching chibi style + animated blue ice pack!
 */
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

  // Chibi head resting peacefully on pillow (with crisp 1px dark outline)
  px(ctx, x + 2, y + 1, 9, 9, OUTLINE);
  px(ctx, x + 3, y + 2, 7, 7, app.skinBase);
  px(ctx, x + 3, y + 2, 3, 7, app.hairBase);
  px(ctx, x + 4, y + 2, 1, 5, app.hairHighlight);
  px(ctx, x + 7, y + 5, 2, 1, '#1e293b'); // closed eyes resting
  // Torso tucked under clinical blue blanket
  px(ctx, x + 11, y + 2 + breath, 16, 8, OUTLINE);
  px(ctx, x + 11, y + 3 + breath, 5, 6, app.topMain);
  px(ctx, x + 14, y + 3 + breath, 12, 6, '#0ea5e9');
  px(ctx, x + 14, y + 3 + breath, 12, 2, '#7dd3fc');
  // Blue ice pack over knee/leg
  px(ctx, x + 22, y + 1 + breath, 6, 4, OUTLINE);
  px(ctx, x + 23, y + 2 + breath, 4, 2, '#e0f2fe');
  px(ctx, x + 24, y + 2 + breath, 2, 2, '#38bdf8');
}

/**
 * Draws a razor-sharp 28x34 PixelManagerAvatar-style chibi portrait into a target canvas
 * for the centered RPG dialogue popup!
 */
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
  // Crop cleanly (28x30 bust + jersey) and integer-scale into canvas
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
