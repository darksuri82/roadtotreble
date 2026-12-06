import {
  guardClubKitContrast,
  HAIR_COLOR_OPTIONS,
  normalizeAvatarForGender,
  resolveManagerPalette,
  SKIN_TONE_OPTIONS,
} from '../components/common/PixelManagerAvatar';
import type {
  ClubhouseDirection,
  ClubhouseNpcBadgeIcon,
  ClubhouseNpcRoleTag,
} from '../types/clubhouse';
import type { ManagerAvatarConfig, ManagerHairStyleId } from '../types/game';
import type { Player } from '../types/player';
import { shadeHex } from './clubhousePixelAtlas';

export const CHAR_SPRITE_W = 16;
export const CHAR_SPRITE_H = 24;

export interface LayeredCharAppearance {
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
  hasTieOrWhistle?: 'tie' | 'whistle' | 'none';
  hasGlasses?: boolean;
  hasCap?: boolean;
  bibAccent?: string | null;
}

export interface CharacterSpriteSheet {
  frames: Record<ClubhouseDirection, HTMLCanvasElement[]>;
}

const DIRECTIONS: readonly ClubhouseDirection[] = ['down', 'up', 'left', 'right'];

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

export function resolveManagerAppearance(params: {
  avatar?: Partial<ManagerAvatarConfig> | null;
  clubPrimary: string;
  clubSecondary: string;
  isOutdoorTracksuit: boolean;
}): LayeredCharAppearance {
  const cfg = normalizeAvatarForGender(params.avatar);
  const pal = resolveManagerPalette(cfg, params.clubPrimary, params.clubSecondary);
  const kit = guardClubKitContrast(params.clubPrimary, params.clubSecondary);

  if (params.isOutdoorTracksuit) {
    return {
      skinBase: pal.skin.base,
      skinShadow: pal.skin.shadow,
      skinHighlight: pal.skin.highlight,
      hairBase: pal.hair.base,
      hairShadow: pal.hair.shadow,
      hairHighlight: pal.hair.highlight,
      hairStyle: cfg.hairStyle,
      isFemale: cfg.gender === 'female',
      topMain: kit.primary,
      topShade: shadeHex(kit.primary, 0.72),
      topHighlight: shadeHex(kit.primary, 1.2),
      topAccent: kit.trim,
      bottomMain: '#18202c',
      bottomShade: '#0e131b',
      shoeMain: '#e2e8f0',
      hasTieOrWhistle: 'whistle',
      hasCap: cfg.hairStyle === 'cap',
    };
  }

  return {
    skinBase: pal.skin.base,
    skinShadow: pal.skin.shadow,
    skinHighlight: pal.skin.highlight,
    hairBase: pal.hair.base,
    hairShadow: pal.hair.shadow,
    hairHighlight: pal.hair.highlight,
    hairStyle: cfg.hairStyle,
    isFemale: cfg.gender === 'female',
    topMain: pal.topMain,
    topShade: pal.topShade,
    topHighlight: pal.topHighlight,
    topAccent: kit.primary,
    bottomMain: pal.bottomMain,
    bottomShade: shadeHex(pal.bottomMain, 0.7),
    shoeMain: pal.shoeMain,
    hasTieOrWhistle:
      cfg.outfit === 'classic_suit' ||
      cfg.outfit === 'tuxedo' ||
      cfg.outfit === 'female_blazer'
        ? 'tie'
        : 'none',
    hasCap: cfg.hairStyle === 'cap',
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
  let skinIdx: number;
  if (DARK_SKIN_NATIONS.has(code)) {
    skinIdx = h % 3 === 0 ? 3 : 4;
  } else if (WARM_TAN_NATIONS.has(code)) {
    skinIdx = (h % 4) + 1; // peach..deep
  } else {
    skinIdx = h % 3; // light..warm
  }
  const skin = SKIN_TONE_OPTIONS[skinIdx] ?? SKIN_TONE_OPTIONS[1];

  const hairPool =
    skinIdx >= 4
      ? [1, 1, 0] // black / dark brown
      : skinIdx >= 2
        ? [0, 1, 1, 4]
        : [0, 1, 3, 4, 2];
  const hairIdx = hairPool[h % hairPool.length];
  const hair = HAIR_COLOR_OPTIONS[hairIdx] ?? HAIR_COLOR_OPTIONS[0];
  const hairStyle = PLAYER_HAIR_STYLES[(h >> 3) % PLAYER_HAIR_STYLES.length];

  // Training kit palette with subtle visual distinction for academy & focused/role bibs
  const isGk = player.position === 'GK';
  const baseTop = isGk
    ? '#eab308'
    : isAcademyYouth
      ? shadeHex(kit.primary, 0.85)
      : kit.primary;
  const baseAccent = isGk
    ? '#1e293b'
    : isAcademyYouth
      ? '#38bdf8'
      : kit.trim;

  const bibAccent =
    roleTag === 'focused'
      ? '#a855f7'
      : roleTag === 'role_assigned'
        ? '#38bdf8'
        : roleTag === 'potm'
          ? '#f59e0b'
          : null;

  return {
    skinBase: skin.base,
    skinShadow: skin.shadow,
    skinHighlight: skin.highlight,
    hairBase: hair.base,
    hairShadow: hair.shadow,
    hairHighlight: hair.highlight,
    hairStyle,
    isFemale: false,
    topMain: baseTop,
    topShade: shadeHex(baseTop, 0.72),
    topHighlight: shadeHex(baseTop, 1.2),
    topAccent: baseAccent,
    bottomMain: isAcademyYouth ? '#1e293b' : '#172030',
    bottomShade: '#0d131d',
    shoeMain: h % 2 === 0 ? '#f8fafc' : '#38bdf8',
    hasTieOrWhistle: 'none',
    bibAccent,
  };
}

function drawHairFront(
  ctx: CanvasRenderingContext2D,
  app: LayeredCharAppearance,
  headY: number,
): void {
  const { hairStyle, hairBase, hairShadow, hairHighlight } = app;
  if (hairStyle === 'bald') {
    px(ctx, 6, headY + 1, 2, 1, app.skinHighlight);
    return;
  }
  if (hairStyle === 'cap') {
    px(ctx, 4, headY - 1, 8, 3, app.topMain);
    px(ctx, 5, headY - 1, 6, 1, app.topHighlight);
    px(ctx, 3, headY + 1, 10, 1, app.topShade);
    return;
  }
  if (hairStyle === 'buzz') {
    px(ctx, 4, headY, 8, 2, hairBase);
    px(ctx, 5, headY, 5, 1, hairHighlight);
    return;
  }
  if (hairStyle === 'mohawk') {
    px(ctx, 6, headY - 2, 4, 4, hairBase);
    px(ctx, 7, headY - 2, 2, 2, hairHighlight);
    return;
  }
  // Standard / fluffy / parted / curly / long
  px(ctx, 4, headY - 1, 8, 3, hairBase);
  px(ctx, 5, headY - 1, 5, 1, hairHighlight);
  px(ctx, 3, headY + 1, 2, 3, hairShadow);
  px(ctx, 11, headY + 1, 2, 3, hairShadow);
  if (hairStyle === 'curly') {
    px(ctx, 3, headY - 1, 10, 2, hairBase);
    px(ctx, 4, headY - 2, 8, 1, hairHighlight);
  } else if (hairStyle === 'parted') {
    px(ctx, 6, headY + 1, 1, 1, app.skinBase);
  }
  // Long female / tied hair drapes down shoulders
  if (
    hairStyle === 'bob' ||
    hairStyle === 'long_wave' ||
    hairStyle === 'half_up' ||
    hairStyle === 'braid' ||
    hairStyle === 'twintail'
  ) {
    px(ctx, 3, headY + 3, 2, 5, hairShadow);
    px(ctx, 11, headY + 3, 2, 5, hairShadow);
  } else if (hairStyle === 'ponytail' || hairStyle === 'updo_bun') {
    px(ctx, 6, headY - 3, 4, 2, hairBase);
    px(ctx, 7, headY - 3, 2, 1, hairHighlight);
  }
}

function drawHairBack(
  ctx: CanvasRenderingContext2D,
  app: LayeredCharAppearance,
  headY: number,
): void {
  const { hairStyle, hairBase, hairShadow, hairHighlight } = app;
  if (hairStyle === 'bald') return;
  if (hairStyle === 'cap') {
    px(ctx, 4, headY - 1, 8, 4, app.topMain);
    px(ctx, 5, headY - 1, 6, 1, app.topHighlight);
    px(ctx, 5, headY + 3, 6, 2, hairBase);
    return;
  }
  if (hairStyle === 'mohawk') {
    px(ctx, 6, headY - 2, 4, 7, hairBase);
    px(ctx, 7, headY - 1, 2, 5, hairHighlight);
    return;
  }
  px(ctx, 4, headY - 1, 8, 7, hairBase);
  px(ctx, 5, headY, 6, 2, hairHighlight);
  px(ctx, 4, headY + 4, 8, 2, hairShadow);
  if (
    hairStyle === 'long_wave' ||
    hairStyle === 'half_up' ||
    hairStyle === 'braid' ||
    hairStyle === 'long_tied' ||
    hairStyle === 'ponytail'
  ) {
    px(ctx, 5, headY + 5, 6, 5, hairBase);
    px(ctx, 6, headY + 6, 4, 4, hairShadow);
  } else if (hairStyle === 'twintail') {
    px(ctx, 3, headY + 4, 2, 6, hairShadow);
    px(ctx, 11, headY + 4, 2, 6, hairShadow);
  }
}

function drawHairSide(
  ctx: CanvasRenderingContext2D,
  app: LayeredCharAppearance,
  headY: number,
  facingRight: boolean,
): void {
  const { hairStyle, hairBase, hairShadow, hairHighlight } = app;
  if (hairStyle === 'bald') return;
  const backX = facingRight ? 4 : 9;
  if (hairStyle === 'cap') {
    px(ctx, 4, headY - 1, 8, 3, app.topMain);
    px(ctx, facingRight ? 9 : 2, headY + 1, 5, 1, app.topShade);
    return;
  }
  px(ctx, 4, headY - 1, 8, 3, hairBase);
  px(ctx, 5, headY - 1, 5, 1, hairHighlight);
  px(ctx, backX, headY + 1, 3, 5, hairShadow);
  if (
    hairStyle === 'ponytail' ||
    hairStyle === 'long_tied' ||
    hairStyle === 'braid'
  ) {
    px(ctx, facingRight ? 2 : 11, headY + 2, 3, 6, hairBase);
  } else if (hairStyle === 'long_wave' || hairStyle === 'bob' || hairStyle === 'half_up') {
    px(ctx, backX, headY + 4, 3, 5, hairBase);
  }
}

function bakeCharacterFrame(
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

  const outline = '#131019';
  const stepLeft = frameIdx === 1;
  const stepRight = frameIdx === 3;
  const bob = stepLeft || stepRight ? -1 : 0;

  const headY = 4 + bob;
  const bodyY = 12 + bob;

  // 1) Elliptical ground shadow at feet
  px(ctx, 4, 21, 8, 2, 'rgba(9, 13, 22, 0.38)');
  px(ctx, 5, 20, 6, 1, 'rgba(9, 13, 22, 0.22)');

  // 2) Legs & Shoes (18..22)
  const leftLegY = 18 + (stepLeft ? -1 : 0);
  const rightLegY = 18 + (stepRight ? -1 : 0);

  if (dir === 'down' || dir === 'up') {
    // Left leg
    px(ctx, 4, leftLegY, 3, 3, app.bottomMain);
    px(ctx, 4, leftLegY, 1, 3, app.bottomShade);
    px(ctx, 4, leftLegY + 2, 3, 2, app.shoeMain);
    // Right leg
    px(ctx, 9, rightLegY, 3, 3, app.bottomMain);
    px(ctx, 11, rightLegY, 1, 3, app.bottomShade);
    px(ctx, 9, rightLegY + 2, 3, 2, app.shoeMain);
  } else {
    // Side stride legs
    const stride = stepLeft ? -2 : stepRight ? 2 : 0;
    px(ctx, 6 + stride, 18, 3, 3, app.bottomShade);
    px(ctx, 6 + stride, 20, 3, 2, app.shoeMain);
    px(ctx, 7 - stride, 18, 3, 3, app.bottomMain);
    px(ctx, 7 - stride, 20, 3, 2, app.shoeMain);
  }

  // 3) Torso & Arms (12..18)
  if (dir === 'down' || dir === 'up') {
    // Dark 1px outer silhouette
    px(ctx, 3, bodyY, 10, 7, outline);
    // Main torso
    px(ctx, 4, bodyY, 8, 6, app.topMain);
    px(ctx, 5, bodyY, 6, 2, app.topHighlight);
    px(ctx, 4, bodyY + 5, 8, 1, app.topShade);
    // Arms swing
    const lArmOff = stepLeft ? 1 : stepRight ? -1 : 0;
    const rArmOff = -lArmOff;
    px(ctx, 3, bodyY + 1 + lArmOff, 1, 4, app.topShade);
    px(ctx, 3, bodyY + 5 + lArmOff, 1, 1, app.skinBase);
    px(ctx, 12, bodyY + 1 + rArmOff, 1, 4, app.topShade);
    px(ctx, 12, bodyY + 5 + rArmOff, 1, 1, app.skinBase);

    if (dir === 'down') {
      // Front accents: tie, whistle, or training bib stripe
      if (app.hasTieOrWhistle === 'tie') {
        px(ctx, 7, bodyY, 2, 1, '#f8fafc');
        px(ctx, 7, bodyY + 1, 2, 4, app.topAccent);
      } else if (app.hasTieOrWhistle === 'whistle') {
        px(ctx, 7, bodyY, 2, 1, '#f8fafc');
        px(ctx, 7, bodyY + 1, 1, 3, '#cbd5e1');
        px(ctx, 8, bodyY + 3, 1, 1, '#eab308');
        px(ctx, 4, bodyY + 1, 1, 2, app.topAccent);
        px(ctx, 11, bodyY + 1, 1, 2, app.topAccent);
      } else {
        // Jersey collar & chest stripe
        px(ctx, 6, bodyY, 4, 1, app.topAccent);
        px(ctx, 5, bodyY + 2, 6, 1, app.topAccent);
      }
      if (app.bibAccent) {
        px(ctx, 5, bodyY + 1, 6, 4, app.bibAccent);
        px(ctx, 6, bodyY + 2, 4, 2, shadeHex(app.bibAccent, 1.15));
      }
    } else {
      // Back shoulder trim / jersey number hint
      px(ctx, 5, bodyY + 1, 6, 1, app.topAccent);
      if (app.bibAccent) {
        px(ctx, 5, bodyY + 1, 6, 4, app.bibAccent);
      }
      px(ctx, 7, bodyY + 2, 2, 3, '#f8fafc');
    }
  } else {
    const facingRight = dir === 'right';
    px(ctx, 4, bodyY, 8, 7, outline);
    px(ctx, 5, bodyY, 6, 6, app.topMain);
    px(ctx, 6, bodyY, 4, 2, app.topHighlight);
    px(ctx, 5, bodyY + 5, 6, 1, app.topShade);
    if (app.bibAccent) {
      px(ctx, 5, bodyY + 1, 6, 4, app.bibAccent);
    } else {
      px(ctx, facingRight ? 9 : 6, bodyY + 1, 1, 3, app.topAccent);
    }
    // Side arm
    const armSwing = stepLeft ? -1 : stepRight ? 1 : 0;
    px(ctx, 7 + armSwing, bodyY + 1, 2, 4, app.topShade);
    px(ctx, 7 + armSwing, bodyY + 5, 2, 1, app.skinBase);
  }

  // 4) Head (4..12)
  px(ctx, 4, headY, 8, 8, outline);
  px(ctx, 4, headY + 1, 8, 7, app.skinBase);
  px(ctx, 5, headY + 1, 6, 1, app.skinHighlight);
  px(ctx, 4, headY + 7, 8, 1, app.skinShadow);

  if (dir === 'down') {
    // Expressive RPG pixel eyes (1x2)
    px(ctx, 5, headY + 4, 1, 2, '#111827');
    px(ctx, 10, headY + 4, 1, 2, '#111827');
    px(ctx, 5, headY + 4, 1, 1, '#334155');
    px(ctx, 10, headY + 4, 1, 1, '#334155');
    drawHairFront(ctx, app, headY);
  } else if (dir === 'up') {
    drawHairBack(ctx, app, headY);
  } else {
    const facingRight = dir === 'right';
    const eyeX = facingRight ? 10 : 5;
    px(ctx, eyeX, headY + 4, 1, 2, '#111827');
    drawHairSide(ctx, app, headY, facingRight);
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
      const c = bakeCharacterFrame(app, dir, f);
      if (!c) return null;
      frames[dir].push(c);
    }
  }
  return { frames };
}

/**
 * Draws an injured player resting horizontally on a medical bed with a crisp blue ice pack!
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

  // Head resting on left pillow
  px(ctx, x + 3, y + 3, 6, 6, app.skinBase);
  px(ctx, x + 3, y + 3, 3, 6, app.hairBase);
  px(ctx, x + 6, y + 5, 2, 1, '#1e293b'); // closed eyes resting
  // Torso under clinical blanket
  px(ctx, x + 9, y + 3 + breath, 12, 6, app.topMain);
  px(ctx, x + 11, y + 4 + breath, 12, 5, '#0ea5e9');
  px(ctx, x + 11, y + 4 + breath, 12, 1, '#7dd3fc');
  // Blue ice pack resting over knee/shin
  px(ctx, x + 20, y + 2 + breath, 5, 3, '#e0f2fe');
  px(ctx, x + 21, y + 3 + breath, 3, 2, '#38bdf8');
}

/**
 * Draws a crisp zoomed-in 16x16 pixel bust portrait onto a target canvas for the RPG dialogue box.
 */
export function drawNpcPortraitCanvas(
  canvas: HTMLCanvasElement,
  app: LayeredCharAppearance,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const frame = bakeCharacterFrame(app, 'down', 0);
  if (!frame) return;
  // Crop upper 16x16 bust (head + shoulders) and scale cleanly with integer nearest-neighbor
  ctx.drawImage(frame, 0, 1, 16, 16, 0, 0, canvas.width, canvas.height);
}

/**
 * Draws floating overhead status icon (`!`, `⚡`, `🏥`, `★`) with gentle vertical bob.
 */
export function drawNpcStatusBadge(
  ctx: CanvasRenderingContext2D,
  badge: ClubhouseNpcBadgeIcon,
  centerX: number,
  topY: number,
  timeSec: number,
): void {
  if (!badge) return;
  const bob = Math.round(Math.sin(timeSec * 4.2 + centerX * 0.1) * 1.2);
  const bx = Math.round(centerX - 5);
  const by = Math.round(topY - 12 + bob);

  if (badge === 'talk') {
    // Classic golden RPG speech bubble with '!'
    px(ctx, bx, by, 10, 9, '#1e1b18');
    px(ctx, bx + 1, by + 1, 8, 7, '#fef3c7');
    px(ctx, bx + 1, by + 1, 8, 1, '#ffffff');
    px(ctx, bx + 4, by + 9, 2, 2, '#1e1b18');
    px(ctx, bx + 4, by + 8, 2, 2, '#fef3c7');
    // Crisp amber/red exclamation mark
    px(ctx, bx + 4, by + 2, 2, 3, '#d97706');
    px(ctx, bx + 4, by + 6, 2, 1, '#d97706');
  } else if (badge === 'focus') {
    // Electric violet/cyan lightning focus bolt
    px(ctx, bx, by, 10, 9, '#1e1b4b');
    px(ctx, bx + 1, by + 1, 8, 7, '#312e81');
    px(ctx, bx + 5, by + 1, 2, 3, '#38bdf8');
    px(ctx, bx + 3, by + 4, 4, 2, '#a78bfa');
    px(ctx, bx + 4, by + 6, 2, 2, '#38bdf8');
  } else if (badge === 'injured') {
    // Clinical white/rose medical cross badge
    px(ctx, bx, by, 10, 9, '#3b0712');
    px(ctx, bx + 1, by + 1, 8, 7, '#fff1f2');
    px(ctx, bx + 4, by + 2, 2, 5, '#e11d48');
    px(ctx, bx + 2, by + 4, 6, 2, '#e11d48');
  } else if (badge === 'star') {
    // Golden POTM / star badge
    px(ctx, bx, by, 10, 9, '#291d05');
    px(ctx, bx + 1, by + 1, 8, 7, '#451a03');
    px(ctx, bx + 4, by + 2, 2, 5, '#facc15');
    px(ctx, bx + 2, by + 4, 6, 1, '#facc15');
    px(ctx, bx + 3, by + 3, 4, 3, '#fde047');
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
  const x = Math.round(centerX - 3);
  const y = Math.round(centerY - 3);
  px(ctx, x + 1, y, 2, 1, '#fb7185');
  px(ctx, x + 4, y, 2, 1, '#fb7185');
  px(ctx, x, y + 1, 7, 2, '#f43f5e');
  px(ctx, x + 1, y + 1, 1, 1, '#ffe4e6');
  px(ctx, x + 1, y + 3, 5, 1, '#e11d48');
  px(ctx, x + 2, y + 4, 3, 1, '#e11d48');
  px(ctx, x + 3, y + 5, 1, 1, '#be123c');
  ctx.restore();
}
