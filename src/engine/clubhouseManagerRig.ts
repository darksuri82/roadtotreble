import type {
  ManagerAvatarConfig,
  ManagerGenderId,
  ManagerHairStyleId,
  ManagerOutfitId,
} from '../types/game';
import { PixelGrid } from './pixelGrid';

// ============================================================================
// v12.39.0 — 64x64 luxury SD head coaches (male / female)
// ----------------------------------------------------------------------------
// Managers share the pitch-rig scale (64px cell, 20x19 skull, feet on row 58,
// one 1px #141016 outline) but are painted by their own pure pixel painter:
// a broad-shouldered suited coach and a slim, cinched, elegant coach with
// separate skulls, faces, 17 hairstyles and 17 outfits in front / back /
// side (facing right) views, 4 walk frames each, plus 4 expressions and arm
// poses for the avatar portraits. No DOM: everything lands in a PixelGrid.
// ============================================================================

export const MANAGER_RIG_CELL = 64;
export const MANAGER_RIG_CENTER_X = 32;
export const MANAGER_RIG_FOOT_Y = 58;
export const MANAGER_RIG_OUTLINE = '#141016';
export const MANAGER_RIG_WALK_FRAMES = 4;

export type ManagerRigView = 'front' | 'back' | 'side';
export type ManagerRigExpression = 'default' | 'celebrate' | 'shocked' | 'dejected';
export const MANAGER_RIG_EXPRESSIONS: readonly ManagerRigExpression[] = [
  'default',
  'celebrate',
  'shocked',
  'dejected',
];
/** Arm poses (front view): `walk` is the hanging / swinging walk arm. */
export type ManagerRigArmPose =
  | 'walk'
  | 'arms_up'
  | 'fist_pump'
  | 'arms_crossed'
  | 'hands_on_head'
  | 'hands_up';
/** Small face overlays used by the avatar portraits on top of an expression. */
export type ManagerRigFaceAccent = 'none' | 'shades' | 'glare' | 'wink' | 'tears';

export interface ManagerRigOptions {
  readonly armPose?: ManagerRigArmPose;
  readonly accent?: ManagerRigFaceAccent;
}

export const MALE_MANAGER_HAIRS: readonly ManagerHairStyleId[] = [
  'fluffy',
  'parted',
  'slick',
  'buzz',
  'bald',
  'shaved',
  'curly',
  'mohawk',
  'long_tied',
  'cap',
];
export const FEMALE_MANAGER_HAIRS: readonly ManagerHairStyleId[] = [
  'bob',
  'ponytail',
  'long_wave',
  'updo_bun',
  'pixie',
  'twintail',
  'half_up',
  'braid',
];
export const MALE_MANAGER_OUTFITS: readonly ManagerOutfitId[] = [
  'classic_suit',
  'navy_coat',
  'team_tracksuit',
  'casual_shirt',
  'puffer_jacket',
  'tuxedo',
  'sweater_vest',
  'leather_jacket',
  'team_polo',
  'champ_trench',
  'gold_lapel_suit',
  'vintage_cardigan',
  'heritage_scarf_coat',
];
export const FEMALE_MANAGER_OUTFITS: readonly ManagerOutfitId[] = [
  'female_blazer',
  'female_trench',
  'female_tracksuit',
  'female_knit_skirt',
  'female_coat_scarf',
  'female_puffer',
  'female_cardigan',
  'female_team_polo',
  'female_champ_trench',
  'female_gold_lapel_suit',
  'female_vintage_cardigan',
  'female_heritage_scarf_coat',
];

/**
 * Front-view body metrics in whole pixels. The male coach is an inverted triangle (16px shoulders
 * over a 14px waist, 4px sleeves); the female coach has narrow soft shoulders, a cinched 10px waist
 * and slim 3px wrists / ankles.
 */
export interface ManagerBodyMetrics {
  /** Skull top row (the 20x19 skull spans headY..headY+18). */
  readonly headY: number;
  readonly neckW: number;
  readonly shoulderY: number;
  readonly shoulderW: number;
  readonly chestW: number;
  readonly waistY: number;
  readonly waistW: number;
  readonly hipW: number;
  readonly armW: number;
  readonly handW: number;
  readonly wristY: number;
  readonly legW: number;
  /** First row of the separate legs (the crotch / skirt hem sits above it). */
  readonly legY: number;
  readonly shoeTop: number;
}

export const MANAGER_BODY_METRICS: Readonly<Record<ManagerGenderId, ManagerBodyMetrics>> = {
  male: {
    headY: 7,
    neckW: 6,
    shoulderY: 27,
    shoulderW: 16,
    chestW: 16,
    waistY: 38,
    waistW: 14,
    hipW: 14,
    armW: 4,
    handW: 3,
    wristY: 39,
    legW: 5,
    legY: 45,
    shoeTop: 55,
  },
  female: {
    headY: 8,
    neckW: 4,
    shoulderY: 28,
    shoulderW: 12,
    chestW: 12,
    waistY: 35,
    waistW: 10,
    hipW: 14,
    armW: 3,
    handW: 2,
    wristY: 38,
    legW: 3,
    legY: 42,
    shoeTop: 55,
  },
};

/** Structural subset of the clubhouse LayeredCharAppearance the rig paints from. */
export interface ManagerRigSource {
  readonly avatarConfig: ManagerAvatarConfig;
  readonly clubPrimary: string;
  readonly clubSecondary: string;
  readonly skinBase: string;
  readonly skinShadow: string;
  readonly skinHighlight: string;
  readonly skinBlush: string;
  readonly hairBase: string;
  readonly hairShadow: string;
  readonly hairHighlight: string;
  readonly topMain: string;
  readonly topShade: string;
  readonly topHighlight: string;
  readonly topAccent: string;
  readonly innerMain: string;
  readonly bottomMain: string;
  readonly shoeMain: string;
}

// ----------------------------------------------------------------------------
// Colour helpers
// ----------------------------------------------------------------------------

function parseHex(hex: string): [number, number, number] {
  const clean = hex.trim().replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(full)) return [128, 128, 128];
  return [
    Number.parseInt(full.slice(0, 2), 16),
    Number.parseInt(full.slice(2, 4), 16),
    Number.parseInt(full.slice(4, 6), 16),
  ];
}

function toHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Linear blend (`t = 0` -> a, `t = 1` -> b). */
export function mixManagerHex(a: string, b: string, t: number): string {
  const A = parseHex(a);
  const B = parseHex(b);
  return toHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}

/** Same rounding as clubhousePixelAtlas.shadeHex: every channel times `factor`. */
export function scaleManagerHex(hex: string, factor: number): string {
  const [r, g, b] = parseHex(hex);
  return toHex(r * factor, g * factor, b * factor);
}

function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

// ----------------------------------------------------------------------------
// Outfit trims (shared by the clubhouse sheets and the avatar portraits)
// ----------------------------------------------------------------------------

export const MANAGER_TEAM_WEAR = new Set<ManagerOutfitId>([
  'team_tracksuit',
  'female_tracksuit',
  'team_polo',
  'female_team_polo',
]);

/** Inner (shirt / dress / scarf) colour and accent (tie / brooch / buttons) per outfit. */
export function resolveManagerOutfitTrims(
  outfit: ManagerOutfitId,
  kitPrimary: string,
  kitTrim: string,
): { readonly innerMain: string; readonly topAccent: string } {
  switch (outfit) {
    case 'female_coat_scarf':
      return { innerMain: '#be123c', topAccent: '#fb7185' };
    case 'female_knit_skirt':
      return { innerMain: '#ffffff', topAccent: '#b91c1c' };
    case 'female_trench':
      return { innerMain: '#27232c', topAccent: '#78522d' };
    case 'female_cardigan':
      return { innerMain: '#f8fafc', topAccent: '#fde68a' };
    case 'female_blazer':
      return { innerMain: '#f8fafc', topAccent: '#f43f5e' };
    case 'navy_coat':
      return { innerMain: '#1e293b', topAccent: '#94a3b8' };
    case 'classic_suit':
    case 'tuxedo':
      return { innerMain: '#f8fafc', topAccent: kitPrimary };
    case 'champ_trench':
    case 'female_champ_trench':
      return { innerMain: '#2a2f3d', topAccent: '#d8ae4c' };
    case 'gold_lapel_suit':
    case 'female_gold_lapel_suit':
      return { innerMain: '#f8fafc', topAccent: '#d8ae4c' };
    case 'vintage_cardigan':
    case 'female_vintage_cardigan':
      return { innerMain: '#f3ead8', topAccent: '#c9964a' };
    // the scarf is knitted in the club's two colours
    case 'heritage_scarf_coat':
    case 'female_heritage_scarf_coat':
      return { innerMain: kitPrimary, topAccent: kitTrim };
    default:
      return { innerMain: '#f8fafc', topAccent: kitTrim };
  }
}

// ----------------------------------------------------------------------------
// Resolved look (4-tone hue-shifted ramps)
// ----------------------------------------------------------------------------

interface Ramp {
  readonly hi: string;
  readonly base: string;
  readonly sh: string;
  readonly deep: string;
}

interface Look {
  readonly gender: ManagerGenderId;
  readonly hairStyle: ManagerHairStyleId;
  readonly outfit: ManagerOutfitId;
  readonly skin: Ramp;
  readonly blush: string;
  readonly hair: Ramp;
  readonly shine: string;
  readonly crop: Ramp;
  readonly brow: string;
  readonly lash: string;
  readonly iris: string;
  readonly irisHi: string;
  readonly lip: string;
  readonly lipHi: string;
  readonly mouth: string;
  readonly top: Ramp;
  readonly inner: Ramp;
  readonly accent: Ramp;
  readonly bottom: Ramp;
  readonly shoe: Ramp;
  readonly kit: Ramp;
  readonly trim: Ramp;
}

const WARM_LIGHT = '#fff4dc';
const COOL_DARK = '#140c24';

function rampFrom(hi: string, base: string, sh: string, deepMix = 0.42): Ramp {
  return { hi, base, sh, deep: mixManagerHex(sh, COOL_DARK, deepMix) };
}

function rampOf(base: string): Ramp {
  return {
    hi: mixManagerHex(scaleManagerHex(base, 1.2), WARM_LIGHT, 0.12),
    base,
    sh: mixManagerHex(scaleManagerHex(base, 0.74), '#1c1638', 0.12),
    deep: mixManagerHex(scaleManagerHex(base, 0.52), COOL_DARK, 0.25),
  };
}

const LOOK_CACHE = new Map<string, Look>();
const LOOK_CACHE_MAX = 64;

function lookKey(src: ManagerRigSource): string {
  const c = src.avatarConfig;
  return [
    c.gender ?? 'male',
    c.hairStyle,
    c.outfit,
    src.skinBase,
    src.skinShadow,
    src.skinHighlight,
    src.skinBlush,
    src.hairBase,
    src.hairShadow,
    src.hairHighlight,
    src.topMain,
    src.topShade,
    src.topHighlight,
    src.topAccent,
    src.innerMain,
    src.bottomMain,
    src.shoeMain,
    src.clubPrimary,
    src.clubSecondary,
  ].join('|');
}

function resolveLook(src: ManagerRigSource): Look {
  const key = lookKey(src);
  const hit = LOOK_CACHE.get(key);
  if (hit) return hit;
  const cfg = src.avatarConfig;
  const gender: ManagerGenderId = cfg.gender === 'female' ? 'female' : 'male';
  const skin: Ramp = {
    hi: src.skinHighlight,
    base: src.skinBase,
    sh: src.skinShadow,
    deep: mixManagerHex(src.skinShadow, '#4a1a2c', 0.38),
  };
  const hair: Ramp = {
    hi: src.hairHighlight,
    base: src.hairBase,
    sh: mixManagerHex(src.hairShadow, '#241a48', 0.12),
    deep: mixManagerHex(src.hairShadow, COOL_DARK, 0.5),
  };
  const shine = mixManagerHex(src.hairHighlight, '#fffaf0', luminance(src.hairBase) < 70 ? 0.42 : 0.55);
  // cropped / faded hair reads as hair tinted by the scalp under it
  const crop: Ramp = {
    hi: mixManagerHex(src.hairHighlight, src.skinBase, 0.35),
    base: mixManagerHex(src.hairBase, src.skinShadow, 0.28),
    sh: mixManagerHex(src.hairShadow, src.skinShadow, 0.3),
    deep: mixManagerHex(src.hairShadow, COOL_DARK, 0.3),
  };
  const darkHair = luminance(src.hairBase) < 90;
  const brow = darkHair
    ? mixManagerHex(src.hairShadow, COOL_DARK, 0.35)
    : mixManagerHex(src.hairShadow, '#2a1a14', 0.45);
  // v12.73 a clear warm iris for every hair colour: the v12.39 hair-derived iris (and its beige lower
  // gloss) turned olive and muddy under light hair, so the eyes now sit on a deep brown / warm hazel
  const irisBase = darkHair ? '#3a2422' : mixManagerHex(src.hairShadow, '#4e2c22', 0.62);
  const top = rampFrom(src.topHighlight, src.topMain, src.topShade);
  const kitBase = src.clubPrimary;
  const trimBase = src.topAccent;
  const look: Look = {
    gender,
    hairStyle: cfg.hairStyle,
    outfit: cfg.outfit,
    skin,
    blush: mixManagerHex(src.skinBlush, src.skinBase, 0.3),
    hair,
    shine,
    crop,
    brow,
    lash: gender === 'female' ? '#1e1220' : '#221a20',
    iris: irisBase,
    irisHi: mixManagerHex(irisBase, gender === 'female' ? '#e8a274' : '#c89a70', gender === 'female' ? 0.46 : 0.32),
    lip: gender === 'female' ? mixManagerHex('#c8485f', src.skinShadow, 0.22) : mixManagerHex(src.skinShadow, '#7a3a38', 0.45),
    lipHi: mixManagerHex('#f08a9a', src.skinBase, 0.3),
    mouth: '#5a1c2c',
    top,
    inner: rampOf(src.innerMain),
    accent: rampOf(src.topAccent),
    bottom: rampOf(src.bottomMain),
    shoe: rampOf(src.shoeMain),
    kit: rampOf(kitBase),
    trim: rampOf(trimBase),
  };
  if (LOOK_CACHE.size >= LOOK_CACHE_MAX) {
    const oldest = LOOK_CACHE.keys().next().value;
    if (oldest !== undefined) LOOK_CACHE.delete(oldest);
  }
  LOOK_CACHE.set(key, look);
  return look;
}

// ----------------------------------------------------------------------------
// Paint buffer
// ----------------------------------------------------------------------------

const N = MANAGER_RIG_CELL;
const K_NONE = 0;
const K_SKIN = 1;
const K_HAIR = 2;
const K_CLOTH = 3;
const K_FACE = 4;
const K_BODY_SKIN = 5;
const K_ACC = 6;

class Buf {
  public readonly col: (string | null)[] = Array.from({ length: N * N }, () => null);
  public readonly kind = new Uint8Array(N * N);

  public set(x: number, y: number, c: string, k: number): void {
    if (x < 0 || y < 0 || x >= N || y >= N) return;
    const i = y * N + x;
    this.col[i] = c;
    this.kind[i] = k;
  }

  public get(x: number, y: number): string | null {
    if (x < 0 || y < 0 || x >= N || y >= N) return null;
    return this.col[y * N + x];
  }

  public kindAt(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= N || y >= N) return K_NONE;
    return this.kind[y * N + x];
  }

  public span(y: number, x0: number, x1: number, c: string, k: number): void {
    for (let x = x0; x <= x1; x += 1) this.set(x, y, c, k);
  }
}

/** A part silhouette painted as one cel-shaded ramp (light from the upper left). */
class Mask {
  public readonly bits = new Uint8Array(N * N);

  public add(x: number, y: number): void {
    if (x < 0 || y < 0 || x >= N || y >= N) return;
    this.bits[y * N + x] = 1;
  }

  public has(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= N || y >= N) return false;
    return this.bits[y * N + x] === 1;
  }

  public span(y: number, x0: number, x1: number): void {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 1) this.add(x, y);
  }

  public rect(x: number, y: number, w: number, h: number): void {
    for (let dy = 0; dy < h; dy += 1) this.span(y + dy, x, x + w - 1);
  }
}

interface ShadeOpts {
  /** Lit columns on the left edge (default 1). */
  readonly hiCols?: number;
  /** Shaded columns on the right edge (default 1). */
  readonly shCols?: number;
  /** Paint the top edge lit too. */
  readonly hiTop?: boolean;
  /** Bottom row shaded. */
  readonly shBottom?: boolean;
  /** Mirror the light (for back views of asymmetric parts). */
  readonly flip?: boolean;
}

function paintMask(b: Buf, m: Mask, r: Ramp, kind: number, o: ShadeOpts = {}): void {
  const hiCols = o.hiCols ?? 1;
  const shCols = o.shCols ?? 1;
  for (let y = 0; y < N; y += 1) {
    for (let x = 0; x < N; x += 1) {
      if (!m.has(x, y)) continue;
      let dl = 0;
      while (dl < hiCols && m.has(x - 1 - dl, y)) dl += 1;
      let dr = 0;
      while (dr < shCols && m.has(x + 1 + dr, y)) dr += 1;
      const leftEdge = o.flip ? dr < shCols : dl < hiCols;
      const rightEdge = o.flip ? dl < hiCols : dr < shCols;
      let c = r.base;
      if (rightEdge) c = r.sh;
      else if (leftEdge) c = r.hi;
      if (o.hiTop && !m.has(x, y - 1) && !rightEdge) c = r.hi;
      if (o.shBottom && !m.has(x, y + 1)) c = rightEdge ? r.deep : r.sh;
      b.set(x, y, c, kind);
    }
  }
}

// ----------------------------------------------------------------------------
// Line / limb helpers
// ----------------------------------------------------------------------------

interface Pt {
  readonly x: number;
  readonly y: number;
}

/** Stamps a w-px square brush along a polyline (limbs in poses). */
function strokeMask(m: Mask, pts: readonly Pt[], w: number): void {
  const half = (w - 1) / 2;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i];
    const c = pts[i + 1];
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(c.x - a.x), Math.abs(c.y - a.y)) * 3));
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const cx = a.x + (c.x - a.x) * t;
      const cy = a.y + (c.y - a.y) * t;
      const x0 = Math.round(cx - half);
      const y0 = Math.round(cy - half);
      m.rect(x0, y0, w, w);
    }
  }
}

/** Per-row leg column: interpolated center between two points with a width ramp. */
function legRows(m: Mask, top: Pt, bottom: Pt, wTop: number, wBottom: number): void {
  const y0 = Math.round(top.y);
  const y1 = Math.round(bottom.y);
  for (let y = y0; y <= y1; y += 1) {
    const t = y1 === y0 ? 0 : (y - y0) / (y1 - y0);
    const cx = top.x + (bottom.x - top.x) * t;
    const w = Math.round(wTop + (wBottom - wTop) * t);
    const x0 = Math.round(cx - (w - 1) / 2);
    m.span(y, x0, x0 + w - 1);
  }
}

// ----------------------------------------------------------------------------
// Head: skull span tables (head-local, 20 x 19) and ears
// ----------------------------------------------------------------------------

export type RowSpan = readonly [number, number];

const CRANIUM: readonly RowSpan[] = [
  [6, 13], [4, 15], [2, 17], [1, 18], [1, 18], [0, 19], [0, 19], [0, 19], [0, 19], [0, 19], [0, 19],
];

/**
 * Sharp, squared male jaw (8px chin) vs a slim V-line female jaw (6px chin). The side view is a true
 * 16-bit profile (v12.41): a smooth forehead, a single 1px nose tip (x 18), lips tucked back under it
 * and a rounded chin, over a full, round occiput — the back of the skull swells out to x 0 at the
 * crown-to-ear rows and tucks back in to the nape, so the profile never reads as a flat-backed box.
 */
const SKULL: Readonly<Record<ManagerGenderId, Readonly<Record<'front' | 'side', readonly RowSpan[]>>>> = {
  male: {
    // v12.73 the jaw starts tapering a row earlier (cheekbone -> jaw -> squared 8px chin)
    front: [...CRANIUM, [0, 19], [1, 18], [1, 18], [2, 17], [2, 17], [3, 16], [4, 15], [6, 13]],
    side: [
      [5, 12], [3, 14], [1, 15], [0, 16], [0, 16], [0, 17], [0, 17], [0, 17], [1, 17], [1, 17], [2, 17],
      [3, 17], [3, 18], [4, 17], [4, 16], [5, 16], [6, 16], [7, 15], [9, 14],
    ],
  },
  female: {
    // v12.73 a softer V-line: the cheeks ease in a row earlier to a small 4px chin
    front: [...CRANIUM, [0, 19], [1, 18], [1, 18], [2, 17], [3, 16], [4, 15], [6, 13], [8, 11]],
    side: [
      [5, 12], [3, 14], [1, 15], [0, 16], [0, 16], [0, 17], [0, 17], [0, 17], [1, 17], [1, 17], [2, 17],
      [3, 17], [3, 18], [4, 17], [5, 16], [6, 16], [7, 15], [8, 14], [10, 13],
    ],
  },
};

/**
 * Side-view occiput swell (px, by head-local row): the back half of every side hair layer is
 * stretched back by this much, peaking over the crown-to-ear rows and easing to 0 at the nape, so
 * hair and skull share one round back-of-head curve. Layers hanging behind the head (tails, buns)
 * simply move back with it.
 */
/**
 * Side-view back edge of a clean-shaven skull (one x per skull row): the cranium bulges back at
 * eye / ear level and tucks in to the nape, the round head shape the hair layers are swelled to.
 */
const SHAVED_SIDE_BACK: readonly number[] = [5, 3, 1, 0, 0, -1, -1, -1, -1, -1, 0, 0, 1, 2, 3, 4, 5, 7, 9];
const SIDE_OCCIPUT_PIVOT = 9;
const SIDE_OCCIPUT_BEHIND_SHIFT = 2;
function sideOcciputSwell(ly: number, longFall = false): number {
  // long hair falls straight from the widest point instead of tucking in at the nape
  if (longFall && ly >= 1) return 2;
  if (ly <= -4 || ly >= 11) return 0;
  if (ly === -3) return 0.5;
  if (ly <= -1) return 1;
  if (ly === 0) return 1.5;
  if (ly <= 7) return 2;
  if (ly === 8) return 1.5;
  if (ly === 9) return 1;
  return 0.5;
}

/** v12.41 side-profile skull spans (head-local rows 0..18), exported for the audit tests. */
export const MANAGER_SIDE_SKULL_SPANS: Readonly<Record<ManagerGenderId, readonly RowSpan[]>> = {
  male: SKULL.male.side,
  female: SKULL.female.side,
};
/** Head-local column of the single side eye's front-most pixel (the outline sits at x 17..18). */
export const MANAGER_SIDE_EYE_MAX_X = 14;

const HEAD_W = 20;
const HEAD_H = 19;

// ----------------------------------------------------------------------------
// Faces (head-local rows 6..17). Letters: B brow, L lid / lash, l soft lash, w sclera, P pupil,
// I iris, G iris light, C catchlight, N skin shade, n skin deep, h skin light, M lip line,
// m lip, r lip light, T teeth, O mouth, K blush, t tear, x sweat.
// ----------------------------------------------------------------------------

type FaceView = 'front' | 'side';

const FACE_TOP = 6;

const FACES: Readonly<
  Record<ManagerGenderId, Readonly<Record<FaceView, Readonly<Record<ManagerRigExpression, readonly string[]>>>>>
> = {
  male: {
    // v12.41: clear, masculine eyes — a heavy straight brow, a flat 4px upper lid, a white
    // catchlight and a 2-row pupil (no lash flicks, gloss or blush), so the eyes read at any zoom
    front: {
      default: [
        '....................',
        '....................',
        '....BBBB....BBBB....',
        '.......N....N.......',
        '...LLLLL....LLLLL...',
        '....wCPw....wCPw....',
        '.....IP..hN..IP.....',
        '..........N.........',
        '.........nn.........',
        '.......M....M.......',
        '........MMMM........',
        '.........NN.........',
      ],
      celebrate: [
        '....................',
        '....BBBB....BBBB....',
        '....................',
        '....................',
        '.....LL......LL.....',
        '....L..L....L..L....',
        '.........hN.........',
        '..........N.........',
        '.........nn.........',
        '.......MMMMMM.......',
        '.......MTTTTM.......',
        '........MOOM........',
      ],
      shocked: [
        '....BBBB....BBBB..x.',
        '..................x.',
        '....................',
        '....LLLL....LLLL....',
        '....wwPw....wPww....',
        '....wwww....wwww....',
        '.........hN.........',
        '..........N.........',
        '.........nn.........',
        '.........MM.........',
        '........MOOM........',
        '.........MM.........',
      ],
      dejected: [
        '....................',
        '....................',
        '......BB....BB......',
        '....BB........BB....',
        '....................',
        '....LLLL....LLLL....',
        '.....lPI....IPl.....',
        '..........N.........',
        '.........nn.........',
        '....................',
        '.........MM.........',
        '........M..M........',
      ],
    },
    // v12.41 true side profile: one clear eye set 3px inside the outline (flat 4px lid, catchlight,
    // 2-row pupil), a straight brow and a 1px nose tip
    side: {
      default: [
        '...................',
        '...................',
        '...........BBBB....',
        '...................',
        '...........LLLL....',
        '............wCP....',
        '.............IP....',
        '.................N.',
        '...................',
        '.............M.....',
        '..............MMM..',
        '...................',
      ],
      celebrate: [
        '...................',
        '...........BBBB....',
        '...................',
        '...................',
        '............LL.....',
        '...........L..L....',
        '...................',
        '.................N.',
        '...................',
        '............MMMMM..',
        '.............MTTM..',
        '..............MO...',
      ],
      shocked: [
        '...........BBBB....',
        '...................',
        '...................',
        '...........LLLL....',
        '............wPw....',
        '.........x..www....',
        '.........x.........',
        '.................N.',
        '...................',
        '...............M...',
        '..............MO...',
        '...............M...',
      ],
      dejected: [
        '...................',
        '...................',
        '.............BB....',
        '...........BB......',
        '...................',
        '...........LLLL....',
        '............lPI....',
        '.................N.',
        '...................',
        '...................',
        '...............MM..',
        '..............M....',
      ],
    },
  },
  female: {
    front: {
      // v12.73 upturned lash line (outer corner lifted), a bright inner corner and a round iris
      // with one warm gloss pixel instead of the 3px beige band that read as tired under-eyes
      default: [
        '....................',
        '.....BBB....BBB.....',
        '....B..........B....',
        '...LLLL......LLLL...',
        '...LCPIL....LCPIL...',
        '....IPIw....wIPI....',
        '....IGI......IGI....',
        '...KK.....N....KK...',
        '........m..m........',
        '.........mm.........',
        '....................',
        '....................',
      ],
      celebrate: [
        '.....BBB....BBB.....',
        '....B..........B....',
        '....................',
        '....................',
        '.....LL......LL.....',
        '....L..L....L..L....',
        '....................',
        '..KKK.....N....KKK..',
        '....................',
        '........mTTm........',
        '.........OO.........',
        '....................',
      ],
      shocked: [
        '.....BBB....BBB.....',
        '....B..........B....',
        '....................',
        '...LLLLL....LLLLL...',
        '....wwww....wwww....',
        '....wPIw....wIPw....',
        '....wwww....wwww....',
        '..KK......N.....KK..',
        '.........mm.........',
        '.........OO.........',
        '.........mm.........',
        '....................',
      ],
      dejected: [
        '....................',
        '......BB....BB......',
        '....BB........BB....',
        '....................',
        '...LLLLL....LLLLL...',
        '....lPIl....lIPl....',
        '.....GG......GG.....',
        '..KK......N.....KK..',
        '....................',
        '.........mm.........',
        '........m..m........',
        '....................',
      ],
    },
    // v12.41 true side profile: one bright almond eye (lash flick, catchlight, lower gloss) set
    // 3px inside the outline, peach blush on the cheek and a soft 1px-lifted smile under the nose
    side: {
      default: [
        '...................',
        '............BBB....',
        '...........B.......',
        '...........lLLL....',
        '...........LCPI....',
        '...........lIPI....',
        '............IGI....',
        '..........KK.....N.',
        '..............m....',
        '...............mm..',
        '...................',
        '...................',
      ],
      celebrate: [
        '............BBB....',
        '...........B.......',
        '...................',
        '...................',
        '............LL.....',
        '...........L..L....',
        '...................',
        '..........KKK....N.',
        '.............mTTm..',
        '..............OO...',
        '...................',
        '...................',
      ],
      shocked: [
        '............BBB....',
        '...........B.......',
        '...................',
        '...........LLLL....',
        '............www....',
        '............wPI....',
        '............www....',
        '..........KK.....N.',
        '...............m...',
        '...............O...',
        '...............m...',
        '...................',
      ],
      dejected: [
        '...................',
        '.............BB....',
        '...........BB......',
        '...................',
        '...........LLLL....',
        '............lPI....',
        '.............GG....',
        '..........KK.....N.',
        '...................',
        '...............mm..',
        '..............m....',
        '...................',
      ],
    },
  },
};

// ----------------------------------------------------------------------------
// Hair: per-view column spans [x, top, bottom] (head-local) + procedural cel shading
// ----------------------------------------------------------------------------

type ColSpan = readonly [number, number, number];
type HairTexture = 'strands' | 'curls' | 'slick' | 'crop' | 'wave' | 'straight' | 'braid' | 'bun';
type HairMark = readonly [number, number, string];

interface HairLayerDef {
  readonly cols: readonly ColSpan[];
  readonly texture?: HairTexture;
  /** Rows from here down swing with the walk (ponytails, twin tails, long hair). */
  readonly swayFrom?: number;
  /** Explicit accents: r / q ribbon, g / G gold, h b s d w hair tones. */
  readonly marks?: readonly HairMark[];
  /** Female angel-ring shine band (follows the dome). */
  readonly ring?: boolean;
}

interface HairViewDef {
  /** Front: behind the body. Side: behind the head (over the back). */
  readonly behind?: readonly HairLayerDef[];
  /** Painted over the skull / face. */
  readonly over?: readonly HairLayerDef[];
}

interface HairStyleDef {
  readonly front: HairViewDef;
  readonly side: HairViewDef;
  readonly back: HairViewDef;
  /** Ears hidden (no ear stubs painted). */
  readonly coversEars?: boolean;
}

function cols(x0: number, tops: readonly number[], bottoms: readonly number[]): ColSpan[] {
  const out: ColSpan[] = [];
  for (let i = 0; i < tops.length; i += 1) {
    const t = tops[i];
    const b = bottoms[i] ?? Number.NaN;
    if (Number.isNaN(t) || Number.isNaN(b)) continue;
    out.push([x0 + i, t, b]);
  }
  return out;
}

function span(x0: number, x1: number, top: number, bottom: number): ColSpan[] {
  const out: ColSpan[] = [];
  for (let x = x0; x <= x1; x += 1) out.push([x, top, bottom]);
  return out;
}

function fill(n: number, v: number): number[] {
  return Array.from({ length: n }, () => v);
}

const X = Number.NaN;

/** Back of the head for short hair: the same dome closed down to a soft nape. */
function shortBack(tops: readonly number[], x0: number, nape = 15): ColSpan[] {
  const bottoms = tops.map((_, i) => {
    const x = x0 + i;
    if (x <= -2 || x >= 21) return 6;
    if (x === -1 || x === 20) return 8;
    if (x === 0 || x === 19) return 11;
    if (x === 1 || x === 18) return nape - 2;
    if (x === 2 || x === 17) return nape - 1;
    return nape;
  });
  return cols(x0, tops, bottoms);
}

// Male domes (x from -1)
const FLUFFY_TOPS = [4, 1, -1, -2, -2, -3, -3, -3, -4, -3, -3, -4, -4, -3, -3, -3, -3, -2, -2, -1, 1, 4];
const PARTED_TOPS = [4, 1, -1, -2, -2, -2, -2, -1, -3, -3, -4, -4, -4, -4, -3, -3, -3, -2, -1, -1, 1, 4];
const SLICK_TOPS = [5, 2, 0, -1, -2, -2, -2, -2, -2, -3, -3, -3, -3, -2, -2, -2, -2, -2, -1, 0, 2, 5];
const BUZZ_TOPS = [6, 4, 2, 1, 1, 0, 0, -1, -1, -1, -1, -1, -1, -1, -1, 0, 0, 1, 1, 2, 4, 6];
const TIED_TOPS = [4, 1, -1, -2, -2, -2, -3, -3, -3, -3, -3, -3, -3, -3, -3, -2, -2, -2, -1, -1, 1, 4];
// Female dome (x from -3)
const FEM_TOPS = [4, 1, -1, -2, -2, -3, -3, -3, -3, -4, -4, -4, -4, -4, -4, -4, -4, -3, -3, -3, -3, -2, -2, -1, 1, 4];
const FEM_TIGHT = [1, -1, -2, -2, -2, -2, -3, -3, -3, -3, -3, -3, -3, -3, -3, -2, -2, -2, -1, -1, 0, 1];

/**
 * v12.41 side-profile domes over the compact 16px skull: male from x = 1, female from x = 0. The
 * back of the hair stays within 1-2px of the skull so the head reads round, never a bulging bun.
 */
const SIDE_DOME_M = [5, 2, 0, -1, -2, -2, -3, -3, -3, -3, -3, -3, -2, -2, -1, 0, 2, 4];
const SIDE_DOME_F = [7, 3, 1, -1, -2, -3, -3, -4, -4, -4, -4, -4, -4, -3, -3, -2, -1, 1, 3];

/**
 * v12.73 uneven lock tips for a long fall seen from behind (no flat blanket hem): a repeating
 * lock rhythm on a soft V, the centre locks the longest.
 */
const LOCK_TIP_RHYTHM = [0, 2, 1, 3, 0, 1, 2, 0, 3, 1, 0, 2];
function lockTips(bottoms: readonly number[]): number[] {
  const mid = (bottoms.length - 1) / 2;
  return bottoms.map(
    (btm, i) => btm - LOCK_TIP_RHYTHM[i % LOCK_TIP_RHYTHM.length] - Math.round((Math.abs(i - mid) / mid) * 2),
  );
}

const RIGHT_TAIL: readonly ColSpan[] = [[20, 13, 24], [21, 12, 27], [22, 12, 28], [23, 13, 27], [24, 16, 25]];
const LEFT_TAIL: readonly ColSpan[] = [[-5, 16, 25], [-4, 13, 27], [-3, 12, 28], [-2, 12, 27], [-1, 13, 24]];

const HAIR_DEFS: Readonly<Record<ManagerHairStyleId, HairStyleDef>> = {
  fluffy: {
    front: {
      over: [
        {
          cols: cols(-1, FLUFFY_TOPS, [8, 10, 10, 7, 6, 6, 7, 6, 5, 6, 7, 6, 5, 5, 6, 7, 6, 5, 6, 10, 10, 8]),
          texture: 'strands',
        },
      ],
    },
    side: {
      over: [
        {
          cols: cols(1, SIDE_DOME_M.map((t, i) => t - (i === 7 || i === 10 ? 1 : 0)), [11, 13, 13, 13, 12, 8, 8, 9, 10, 6, 5, 6, 5, 5, 6, 5, 6, 6]),
          texture: 'strands',
        },
      ],
    },
    back: { over: [{ cols: shortBack(FLUFFY_TOPS, -1), texture: 'strands' }] },
  },
  parted: {
    front: {
      over: [
        {
          cols: cols(-1, PARTED_TOPS, [8, 10, 10, 5, 4, 4, 3, 3, 4, 5, 5, 6, 6, 7, 7, 7, 7, 8, 7, 10, 10, 8]),
          texture: 'strands',
          marks: [[6, -1, 'd'], [6, 0, 'd'], [6, 1, 'd'], [5, 2, 's']],
        },
      ],
    },
    side: {
      over: [
        {
          cols: cols(1, SIDE_DOME_M.map((t, i) => t - (i >= 10 && i <= 14 ? 1 : 0)), [11, 13, 13, 13, 12, 8, 8, 9, 10, 4, 4, 5, 5, 6, 6, 7, 7, X]),
          texture: 'strands',
          marks: [[9, -2, 'd'], [9, -1, 'd'], [10, 0, 'd']],
        },
      ],
    },
    back: {
      over: [{ cols: shortBack(PARTED_TOPS, -1), texture: 'strands', marks: [[13, -2, 'd'], [13, -1, 'd'], [13, 0, 'd']] }],
    },
  },
  slick: {
    front: {
      over: [
        {
          cols: cols(-1, SLICK_TOPS, [8, 9, 9, 5, 4, 3, 3, 2, 2, 2, 3, 3, 2, 2, 2, 3, 3, 4, 5, 9, 9, 8]),
          texture: 'slick',
        },
      ],
    },
    side: {
      over: [
        {
          cols: cols(1, SIDE_DOME_M.map((t) => t + 1), [11, 12, 12, 12, 11, 8, 8, 8, 9, 4, 3, 3, 3, 3, 3, 3, 4, X]),
          texture: 'slick',
        },
      ],
    },
    back: { over: [{ cols: shortBack(SLICK_TOPS, -1, 14), texture: 'slick' }] },
  },
  buzz: {
    front: {
      over: [{ cols: cols(-1, BUZZ_TOPS, [8, 9, 9, 6, 5, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 5, 6, 9, 9, 8]), texture: 'crop' }],
    },
    side: {
      over: [
        {
          cols: cols(1, SIDE_DOME_M.map((t) => t + 2), [10, 12, 12, 12, 11, 8, 8, 8, 9, 4, 4, 4, 4, 4, 4, 4, 5, X]),
          texture: 'crop',
        },
      ],
    },
    back: { over: [{ cols: shortBack(BUZZ_TOPS, -1, 13), texture: 'crop' }] },
  },
  bald: {
    front: {
      over: [{ cols: [[-1, 6, 9], [0, 5, 10], [1, 7, 9], [18, 7, 9], [19, 5, 10], [20, 6, 9]], texture: 'crop' }],
    },
    side: {
      over: [{ cols: [[1, 6, 11], [2, 5, 12], [3, 6, 12], [4, 7, 12], [5, 7, 11], [6, 7, 8], [7, 7, 8], [8, 8, 9]], texture: 'crop' }],
    },
    back: {
      over: [
        {
          cols: cols(-1, [6, 5, 6, 7, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 7, 6, 5, 6], [9, 11, 12, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 12, 11, 9]),
          texture: 'crop',
        },
      ],
    },
  },
  // a clean full shave: the bare skull alone (the scalp shine comes from paintSkull)
  shaved: { front: {}, side: {}, back: {} },
  curly: {
    front: {
      over: [
        {
          cols: cols(-2, [4, 1, -1, -2, -3, -3, -4, -3, -4, -4, -3, -4, -4, -3, -4, -4, -3, -4, -3, -3, -2, -1, 1, 4], [9, 10, 10, 9, 7, 6, 7, 6, 5, 6, 6, 5, 6, 6, 5, 6, 7, 6, 7, 9, 10, 10, 10, 9]),
          texture: 'curls',
        },
      ],
    },
    side: {
      over: [
        {
          cols: cols(0, [6, 2, 0, -2, -3, -4, -3, -4, -4, -3, -4, -4, -3, -4, -3, -3, -2, 0, 3], [11, 13, 14, 14, 14, 13, 9, 9, 10, 11, 7, 6, 6, 7, 6, 6, 7, 6, 6]),
          texture: 'curls',
        },
      ],
    },
    back: {
      over: [
        {
          cols: cols(-2, [4, 1, -1, -2, -3, -3, -4, -3, -4, -4, -3, -4, -4, -3, -4, -4, -3, -4, -3, -3, -2, -1, 1, 4], [9, 11, 13, 15, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 15, 13, 11, 9, 9]),
          texture: 'curls',
        },
      ],
    },
  },
  mohawk: {
    front: {
      over: [
        {
          cols: cols(-1, [6, 4, 2, 1, 1, 0, 0, X, X, X, X, X, X, X, X, 0, 0, 1, 1, 2, 4, 6], [8, 9, 8, 6, 5, 4, 3, X, X, X, X, X, X, X, X, 3, 4, 5, 6, 8, 9, 8]),
          texture: 'crop',
        },
        { cols: cols(6, [-1, -3, -5, -6, -6, -5, -3, -1], [2, 3, 4, 4, 4, 4, 3, 2]), texture: 'strands' },
      ],
    },
    side: {
      over: [
        {
          cols: cols(1, [7, 4, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 2, 3, 4], [10, 12, 12, 12, 11, 8, 8, 8, 9, 5, 5, 5, 5, 5, 5, 5, 5]),
          texture: 'crop',
        },
        {
          // a tall jagged fin from the brow to the crown (not a helmet): the shaved dome shows below
          cols: cols(4, [-1, -3, -2, -5, -3, -6, -4, -6, -4, -6, -3, -4, -1, 0], [1, 0, -1, -1, -1, -1, -1, -1, -1, -1, -1, 0, 1, 3]),
          texture: 'strands',
        },
      ],
    },
    back: {
      over: [
        { cols: shortBack(BUZZ_TOPS, -1, 13), texture: 'crop' },
        { cols: cols(7, [-2, -4, -5, -5, -4, -2], [12, 13, 13, 13, 13, 12]), texture: 'strands' },
      ],
    },
  },
  long_tied: {
    front: {
      behind: [{ cols: cols(7, [-5, -6, -6, -6, -6, -5], [-2, -1, -1, -1, -1, -2]), texture: 'bun' }],
      over: [
        {
          cols: cols(-1, TIED_TOPS, [9, 10, 13, 5, 4, 3, 3, 2, 2, 2, 1, 1, 2, 2, 2, 3, 3, 4, 5, 13, 10, 9]),
          texture: 'slick',
          marks: [[9, -2, 'd'], [9, -1, 'd'], [9, 0, 'd'], [10, -2, 's']],
        },
      ],
    },
    side: {
      behind: [{ cols: cols(-1, [7, 6, 7], [15, 19, 17]), texture: 'straight', swayFrom: 10 }],
      over: [
        {
          cols: cols(1, SIDE_DOME_M.map((t) => t + 1), [11, 12, 12, 12, 11, 8, 8, 8, 9, 4, 3, 3, 3, 3, 3, 3, 4, X]),
          texture: 'slick',
          marks: [[1, 7, 'r'], [1, 8, 'q'], [0, 8, 'q']],
        },
      ],
    },
    back: {
      over: [
        { cols: shortBack(TIED_TOPS, -1, 14), texture: 'slick' },
        { cols: cols(8, [10, 10, 10, 10], [21, 23, 23, 21]), texture: 'straight', marks: [[8, 10, 'r'], [9, 10, 'r'], [10, 10, 'q'], [11, 10, 'q']] },
      ],
    },
  },
  cap: {
    front: {
      over: [{ cols: [[-1, 5, 9], [0, 4, 10], [1, 5, 9], [18, 5, 9], [19, 4, 10], [20, 5, 9]], texture: 'strands' }],
    },
    side: {
      over: [{ cols: cols(1, [5, 4, 4, 4, 5, 5, 6, 6, 6], [11, 13, 13, 13, 12, 8, 8, 9, 10]), texture: 'strands' }],
    },
    back: {
      over: [{ cols: shortBack(BUZZ_TOPS.map((t) => t + 2), -1, 14), texture: 'strands' }],
    },
  },
  bob: {
    front: {
      behind: [{ cols: cols(-3, [4, 2, 0, ...fill(20, 0), 0, 2, 4], [15, 17, 18, ...fill(20, 18), 18, 17, 15]), texture: 'straight' }],
      over: [
        {
          cols: cols(-3, FEM_TOPS, [14, 16, 17, 17, 16, 6, 6, 7, 6, 6, 5, 6, 6, 6, 6, 5, 6, 6, 7, 6, 6, 16, 17, 17, 16, 14]),
          texture: 'straight',
          ring: true,
        },
      ],
    },
    side: {
      over: [
        {
          cols: cols(0, SIDE_DOME_F, [13, 15, 16, 17, 17, 17, 17, 16, 15, 13, 8, 6, 6, 5, 6, 6, 5, 6, 6]),
          texture: 'straight',
          ring: true,
        },
      ],
    },
    back: {
      over: [{ cols: cols(-3, FEM_TOPS, [14, 16, 17, 17, 18, 18, 18, 18, 18, 18, 18, 18, 18, 18, 18, 18, 18, 18, 18, 18, 18, 17, 17, 17, 16, 14]), texture: 'straight', ring: true }],
    },
    coversEars: true,
  },
  ponytail: {
    front: {
      behind: [
        {
          cols: [[17, -5, -2], [18, -5, -1], [19, -4, 1], [20, -3, 5], [21, -2, 11], [22, -1, 16], [23, 1, 19], [24, 5, 18]],
          texture: 'straight',
          swayFrom: 6,
        },
      ],
      over: [
        {
          cols: cols(-1, FEM_TOPS.slice(2, 24), [10, 10, 9, 8, 8, 7, 7, 6, 6, 5, 5, 4, 4, 3, 3, 3, 4, 5, 6, 9, 10, 10]),
          texture: 'straight',
          ring: true,
          marks: [[16, -4, 'r'], [17, -4, 'q']],
        },
      ],
    },
    side: {
      behind: [
        {
          cols: [[0, -1, 4], [-1, 0, 10], [-2, 2, 15], [-2, 6, 18], [-1, 10, 19]],
          texture: 'straight',
          swayFrom: 4,
          marks: [[0, 0, 'r'], [0, 1, 'q'], [-1, 1, 'r']],
        },
      ],
      over: [
        {
          cols: cols(1, SIDE_DOME_F.slice(1), [11, 12, 12, 12, 11, 8, 8, 8, 9, 6, 5, 5, 5, 5, 5, 5, 6, 6]),
          texture: 'straight',
          ring: true,
        },
      ],
    },
    back: {
      over: [
        { cols: shortBack(FEM_TOPS.slice(2, 24), -1, 14), texture: 'straight', ring: true },
        {
          cols: cols(7, [-2, -3, -3, -3, -3, -2], [16, 22, 24, 24, 22, 16]),
          texture: 'straight',
          swayFrom: 6,
          marks: [[8, -1, 'r'], [9, -1, 'r'], [10, -1, 'q'], [11, -1, 'q']],
        },
      ],
    },
  },
  long_wave: {
    front: {
      behind: [
        {
          cols: cols(-4, [6, 2, 0, -1, ...fill(20, -1), -1, 0, 2, 6], lockTips([27, 30, 31, 30, ...fill(20, 31), 30, 31, 30, 27])),
          texture: 'wave',
          swayFrom: 14,
        },
      ],
      over: [
        {
          cols: cols(-3, FEM_TOPS, [23, 26, 27, 25, 18, 9, 8, 7, 6, 4, 5, 6, 6, 6, 7, 7, 7, 8, 8, 8, 10, 22, 26, 27, 26, 23]),
          texture: 'wave',
          ring: true,
          swayFrom: 14,
          marks: [[6, -3, 'd'], [6, -2, 'd'], [6, -1, 's']],
        },
      ],
    },
    side: {
      over: [
        {
          cols: cols(0, SIDE_DOME_F, [20, 24, 26, 26, 25, 23, 20, 16, 13, 12, 9, 6, 5, 6, 6, 7, 7, 7, 8]),
          texture: 'wave',
          ring: true,
          swayFrom: 12,
        },
      ],
    },
    back: {
      over: [
        {
          cols: cols(-4, [6, 2, 0, -1, -2, -2, -3, -3, -3, -3, -4, -4, -4, -4, -4, -4, -3, -3, -3, -3, -2, -2, -1, 0, 2, 6], lockTips([27, 30, 31, 30, ...fill(18, 31), 30, 31, 30, 27])),
          texture: 'wave',
          ring: true,
          swayFrom: 12,
        },
      ],
    },
    coversEars: true,
  },
  updo_bun: {
    front: {
      behind: [{ cols: cols(6, [-4, -5, -6, -6, -6, -6, -5, -4], fill(8, -2)), texture: 'bun', marks: [[13, -5, 'g'], [14, -6, 'g'], [14, -5, 'G']] }],
      over: [
        {
          cols: [...cols(-1, FEM_TIGHT, [9, 10, 9, 8, 8, 7, 6, 5, 5, 4, 4, 3, 3, 2, 2, 2, 2, 3, 4, 6, 9, 8]), [-2, 9, 14]],
          texture: 'straight',
          ring: true,
        },
      ],
    },
    side: {
      behind: [{ cols: cols(-1, [-1, -3, -4, -4, -3, -1], [2, 2, 3, 3, 2, 1]), texture: 'bun', marks: [[0, -3, 'g'], [1, -4, 'g'], [1, -3, 'G']] }],
      over: [
        {
          cols: cols(1, SIDE_DOME_F.slice(1).map((t) => t + 1), [10, 12, 12, 11, 10, 8, 8, 8, 11, 6, 5, 4, 4, 3, 3, 4, 5, X]),
          texture: 'straight',
          ring: true,
        },
      ],
    },
    back: {
      over: [
        { cols: shortBack(FEM_TIGHT, -1, 13), texture: 'straight', ring: true },
        { cols: cols(5, [-4, -5, -6, -6, -6, -6, -6, -6, -5, -4], fill(10, -1)), texture: 'bun', marks: [[13, -5, 'g'], [14, -6, 'g'], [14, -5, 'G']] },
      ],
    },
  },
  pixie: {
    front: {
      over: [
        {
          cols: cols(-1, [1, -1, -2, -3, -3, -3, -4, -4, -4, -4, -4, -4, -4, -4, -3, -3, -3, -2, -2, -1, 1, 3], [8, 10, 10, 7, 6, 6, 5, 5, 6, 6, 5, 5, 6, 7, 7, 8, 8, 8, 9, 10, 11, 8]),
          texture: 'strands',
          ring: true,
        },
      ],
    },
    side: {
      over: [
        {
          cols: cols(1, SIDE_DOME_F.slice(1), [11, 12, 12, 12, 11, 8, 8, 9, 10, 6, 5, 5, 6, 6, 5, 6, 7, 7]),
          texture: 'strands',
          ring: true,
        },
      ],
    },
    back: {
      over: [{ cols: shortBack([1, -1, -2, -3, -3, -3, -4, -4, -4, -4, -4, -4, -4, -4, -3, -3, -3, -2, -2, -1, 1, 3], -1, 14), texture: 'strands', ring: true }],
    },
  },
  twintail: {
    front: {
      behind: [{ cols: span(0, 19, 0, 14), texture: 'straight' }],
      over: [
        {
          cols: cols(-2, FEM_TOPS.slice(1, 25), [11, 12, 12, 11, 7, 6, 6, 6, 6, 6, 6, 5, 5, 6, 6, 6, 6, 6, 6, 7, 11, 12, 12, 11]),
          texture: 'straight',
          ring: true,
          marks: [[9, -3, 'd'], [10, -2, 'd'], [9, -2, 's']],
        },
        { cols: LEFT_TAIL, texture: 'straight', swayFrom: 15, marks: [[-3, 12, 'r'], [-2, 12, 'r'], [-1, 13, 'q'], [-4, 13, 'q']] },
        { cols: RIGHT_TAIL, texture: 'straight', swayFrom: 15, marks: [[21, 12, 'r'], [22, 12, 'r'], [20, 13, 'q'], [23, 13, 'q']] },
      ],
    },
    side: {
      over: [
        {
          cols: cols(1, SIDE_DOME_F.slice(1), [11, 12, 12, 12, 11, 8, 8, 8, 9, 6, 6, 6, 5, 5, 6, 6, 6, 6]),
          texture: 'straight',
          ring: true,
        },
        {
          cols: [[3, 12, 23], [4, 11, 26], [5, 11, 27], [6, 12, 26], [7, 14, 22]],
          texture: 'straight',
          swayFrom: 15,
          marks: [[4, 11, 'r'], [5, 11, 'r'], [6, 12, 'q'], [3, 12, 'q']],
        },
      ],
    },
    back: {
      over: [
        {
          cols: cols(-2, FEM_TOPS.slice(1, 25), [12, 13, 13, 14, 14, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 14, 14, 13, 13, 12]),
          texture: 'straight',
          ring: true,
        },
        { cols: LEFT_TAIL, texture: 'straight', swayFrom: 15, marks: [[-3, 12, 'r'], [-2, 12, 'r']] },
        { cols: RIGHT_TAIL, texture: 'straight', swayFrom: 15, marks: [[21, 12, 'r'], [22, 12, 'r']] },
      ],
    },
    coversEars: true,
  },
  half_up: {
    front: {
      behind: [
        {
          cols: cols(-3, [4, 0, -1, ...fill(20, -1), -1, 0, 4], lockTips([28, 30, 31, ...fill(20, 31), 31, 30, 28])),
          texture: 'straight',
          swayFrom: 14,
        },
      ],
      over: [
        {
          cols: cols(-2, FEM_TOPS.slice(1, 25), [24, 26, 26, 14, 7, 6, 7, 5, 6, 5, 7, 6, 6, 7, 5, 6, 5, 7, 6, 14, 26, 26, 26, 24]),
          texture: 'straight',
          ring: true,
          swayFrom: 14,
          marks: [[7, -6, 'r'], [8, -6, 'r'], [11, -6, 'r'], [12, -6, 'r'], [7, -5, 'q'], [8, -5, 'r'], [9, -5, 'q'], [10, -5, 'q'], [11, -5, 'r'], [12, -5, 'q']],
        },
      ],
    },
    side: {
      over: [
        {
          cols: cols(0, SIDE_DOME_F, [19, 23, 25, 25, 24, 22, 19, 15, 13, 12, 9, 6, 5, 7, 6, 5, 7, 6, 7]),
          texture: 'straight',
          ring: true,
          swayFrom: 12,
          marks: [[2, -1, 'r'], [3, -2, 'r'], [2, 0, 'q'], [3, -1, 'q']],
        },
      ],
    },
    back: {
      over: [
        {
          cols: cols(-3, [4, 0, -1, -2, -2, -3, -3, -3, -3, -4, -4, -4, -4, -4, -4, -4, -4, -3, -3, -3, -3, -2, -2, -1, 0, 4], lockTips([28, 30, 31, ...fill(20, 31), 31, 30, 28])),
          texture: 'straight',
          ring: true,
          swayFrom: 12,
          marks: [[7, 3, 'r'], [8, 4, 'r'], [9, 3, 'q'], [10, 3, 'q'], [11, 4, 'r'], [12, 3, 'r']],
        },
      ],
    },
    coversEars: true,
  },
  braid: {
    front: {
      behind: [{ cols: span(-2, 2, 2, 15), texture: 'straight' }],
      over: [
        {
          cols: cols(-2, FEM_TOPS.slice(1, 25), [13, 15, 15, 13, 8, 8, 7, 7, 6, 6, 5, 5, 5, 4, 3, 3, 4, 5, 6, 7, 8, 8, 8, 7]),
          texture: 'straight',
          ring: true,
          marks: [[13, -4, 'd'], [13, -3, 'd'], [12, -2, 's']],
        },
        {
          cols: [[-1, 13, 25], [0, 13, 28], [1, 14, 30], [2, 15, 31], [3, 18, 31], [4, 24, 30]],
          texture: 'braid',
          swayFrom: 20,
          marks: [[1, 31, 'r'], [2, 32, 'r'], [3, 32, 'q'], [2, 33, 'b'], [3, 33, 's']],
        },
      ],
    },
    side: {
      over: [
        {
          cols: cols(1, SIDE_DOME_F.slice(1), [11, 13, 14, 14, 13, 11, 9, 9, 9, 6, 5, 5, 4, 4, 4, 5, 6, 6]),
          texture: 'straight',
          ring: true,
        },
        {
          cols: [[4, 13, 22], [5, 13, 26], [6, 14, 28], [7, 15, 28], [8, 19, 27]],
          texture: 'braid',
          swayFrom: 20,
          marks: [[6, 29, 'r'], [7, 29, 'q']],
        },
      ],
    },
    back: {
      over: [
        { cols: shortBack(FEM_TOPS.slice(2, 24), -1, 15), texture: 'straight', ring: true },
        { cols: [[17, 12, 18], [18, 12, 20], [19, 13, 22], [20, 14, 23], [21, 16, 23]], texture: 'braid', swayFrom: 18 },
      ],
    },
  },
};

// ----------------------------------------------------------------------------
// Hair painter
// ----------------------------------------------------------------------------

function hairLetterColor(look: Look, letter: string, crop: boolean): string | null {
  const r = crop ? look.crop : look.hair;
  switch (letter) {
    case 'w':
      return look.shine;
    case 'h':
      return r.hi;
    case 'b':
      return r.base;
    case 's':
      return r.sh;
    case 'd':
      return r.deep;
    case 'o':
      return MANAGER_RIG_OUTLINE;
    case 'r':
      return look.gender === 'male' ? '#3a3340' : '#e8405e';
    case 'q':
      return look.gender === 'male' ? '#1c1822' : '#a3173c';
    case 'g':
      return '#f5c542';
    case 'G':
      return '#b8862a';
    default:
      return null;
  }
}

function textureLetter(tex: HairTexture | undefined, lx: number, ly: number): string | null {
  const ux = lx + 40;
  const uy = ly + 40;
  switch (tex) {
    case 'curls': {
      // round coils on a staggered lattice: lit upper-left, shaded lower-right, no grid lines
      const ox = (Math.floor(uy / 3) % 2) * 2;
      const cx = (ux + ox) % 4;
      const cy = uy % 3;
      return ['hhbb', 'hbbs', 'bbsd'][cy][cx];
    }
    case 'slick': {
      const k = (ux + uy * 2) % 7;
      if (k === 0) return 'h';
      if (k === 4) return 's';
      return 'b';
    }
    case 'crop':
      return (ux + uy) % 2 === 0 ? 'b' : 's';
    case 'wave': {
      // S-curved strand lines; the crests of each wave catch a short sheen band
      if (ly < 7) return null;
      const s = Math.sin(uy / 2.1);
      const phase = Math.round(1.6 * s);
      const k = (((ux + phase) % 4) + 4) % 4;
      if (k === 0) return 's';
      if (k === 2 && s > 0.75) return 'h';
      return 'b';
    }
    case 'straight': {
      if (ly < 7) return null;
      const k = ux % 4;
      if (k === 0) return 's';
      if (k === 2 && uy % 11 === 3) return 'h';
      return 'b';
    }
    case 'braid': {
      const side = ux % 4 < 2 ? 0 : 1;
      const v = (uy + side * 2) % 4;
      if (v === 0) return 'h';
      if (v === 3) return 'd';
      return 'b';
    }
    case 'bun':
      return (ux + uy) % 4 === 0 ? 's' : null;
    default:
      return null;
  }
}

const sideHairLayerCache = new WeakMap<HairLayerDef, HairLayerDef>();

/** Side-view hair layer reshaped over the round occiput (see `sideOcciputSwell`). */
function roundSideHairLayer(layer: HairLayerDef, behind: boolean): HairLayerDef {
  const cached = sideHairLayerCache.get(layer);
  if (cached) return cached;
  let out: HairLayerDef;
  if (behind) {
    const d = SIDE_OCCIPUT_BEHIND_SHIFT;
    out = {
      ...layer,
      cols: layer.cols.map(([x, t, btm]) => [x - d, t, btm] as const),
      ...(layer.marks ? { marks: layer.marks.map(([x, y, l]) => [x - d, y, l] as const) } : {}),
    };
  } else {
    const P = SIDE_OCCIPUT_PIVOT;
    const src = new Set<number>();
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    const key = (x: number, y: number) => (y + 64) * 256 + (x + 64);
    for (const [x, t, btm] of layer.cols) {
      for (let y = t; y <= btm; y += 1) src.add(key(x, y));
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, t);
      maxY = Math.max(maxY, btm);
    }
    // a layer whose back edge runs well below the ear is long hair falling down the back
    let longFall = false;
    for (const [x, , btm] of layer.cols) {
      if (x <= 2 && btm >= 14) longFall = true;
    }
    const reach = P - 1;
    const colRuns = new Map<number, number[]>();
    for (let y = minY; y <= maxY; y += 1) {
      const k = reach / (reach + sideOcciputSwell(y, longFall));
      for (let x = Math.floor(minX) - 3; x <= maxX; x += 1) {
        const sx = x >= P ? x : Math.round(P - (P - x) * k);
        if (!src.has(key(sx, y))) continue;
        const ys = colRuns.get(x) ?? [];
        ys.push(y);
        colRuns.set(x, ys);
      }
    }
    const cols: ColSpan[] = [];
    for (const [x, ys] of [...colRuns.entries()].sort((a, c) => a[0] - c[0])) {
      let start = ys[0];
      for (let i = 1; i <= ys.length; i += 1) {
        if (i === ys.length || ys[i] !== ys[i - 1] + 1) {
          cols.push([x, start, ys[i - 1]]);
          if (i < ys.length) start = ys[i];
        }
      }
    }
    const moveX = (x: number, y: number) =>
      x >= P ? x : Math.round(P - (P - x) * ((reach + sideOcciputSwell(y, longFall)) / reach));
    out = {
      ...layer,
      cols,
      ...(layer.marks ? { marks: layer.marks.map(([x, y, l]) => [moveX(x, y), y, l] as const) } : {}),
    };
  }
  sideHairLayerCache.set(layer, out);
  return out;
}

function paintHairLayer(
  b: Buf,
  look: Look,
  layer: HairLayerDef,
  hx: number,
  hy: number,
  sway: number,
): void {
  const crop = layer.texture === 'crop';
  const shift = (y: number): number =>
    layer.swayFrom === undefined || y < layer.swayFrom
      ? 0
      : Math.round(sway * Math.min(1, (y - layer.swayFrom + 1) / 6));
  const m = new Mask();
  for (const [x, t, btm] of layer.cols) {
    for (let y = t; y <= btm; y += 1) m.add(hx + x + shift(y), hy + y);
  }
  const letters = new Map<number, string>();
  // column contours (first run) for notches and the shine ring
  const top = new Int16Array(N).fill(-1);
  const bot = new Int16Array(N).fill(-1);
  for (let x = 0; x < N; x += 1) {
    for (let y = 0; y < N; y += 1) {
      if (!m.has(x, y)) continue;
      if (top[x] < 0) top[x] = y;
      bot[x] = y;
      if (!m.has(x, y + 1)) break;
    }
  }
  for (let y = 0; y < N; y += 1) {
    for (let x = 0; x < N; x += 1) {
      if (!m.has(x, y)) continue;
      const up = m.has(x, y - 1);
      const dn = m.has(x, y + 1);
      const lf = m.has(x - 1, y);
      const rt = m.has(x + 1, y);
      const lx = x - hx;
      const ly = y - hy;
      let t = 'b';
      if (up && dn && lf && rt) t = textureLetter(layer.texture, lx, ly) ?? 'b';
      if (!up) t = 'h';
      else if (!lf && ly < 7) t = 'h';
      if (!rt) t = 's';
      if (!dn) {
        const k = b.kindAt(x, y + 1);
        t = k === K_SKIN || k === K_FACE || !rt ? 'd' : 's';
      }
      if (crop && t === 'h' && (lx + ly) % 2 !== 0) t = 'b';
      letters.set(y * N + x, t);
    }
  }
  // clump notches on the fringe: a dark strand gap runs up from each notch
  if (layer.texture === 'strands' || layer.texture === 'straight' || layer.texture === 'wave') {
    for (let x = 1; x < N - 1; x += 1) {
      if (bot[x] < 0 || bot[x - 1] < 0 || bot[x + 1] < 0) continue;
      const ly = bot[x] - hy;
      if (ly > 9 || ly < 1) continue;
      if (bot[x] < bot[x - 1] && bot[x] <= bot[x + 1]) {
        letters.set(bot[x] * N + x, 'd');
        if (m.has(x, bot[x] - 1)) letters.set((bot[x] - 1) * N + x, 's');
        // the next clump catches the light on its upper left
        const hxp = x + 1;
        const hyp = bot[hxp] - 2;
        if (hyp > top[hxp] && m.has(hxp, hyp)) letters.set(hyp * N + hxp, 'h');
      }
    }
  }
  // crown specular: males get a short lit arc, females the full angel ring
  for (let x = 0; x < N; x += 1) {
    if (top[x] < 0) continue;
    const lx = x - hx;
    if (lx < 0 || lx > 19) continue;
    const ry = top[x] + 2;
    if (!m.has(x, ry) || !m.has(x, ry + 1) || ry - hy > 4) continue;
    if (layer.ring && look.gender === 'female') {
      if (lx % 5 === 4) continue;
      letters.set(ry * N + x, lx >= 2 && lx <= 15 ? 'w' : 'h');
      if (m.has(x, ry + 2)) letters.set((ry + 1) * N + x, 'h');
    } else if (!crop && layer.texture !== 'curls' && lx >= 2 && lx <= 8) {
      letters.set(ry * N + x, lx === 4 || lx === 5 ? 'w' : 'h');
    }
  }
  for (const [x, y, l] of layer.marks ?? []) {
    letters.set((hy + y) * N + hx + x + shift(y), l);
  }
  for (const [idx, l] of letters) {
    const c = hairLetterColor(look, l, crop);
    if (!c) continue;
    b.set(idx % N, Math.floor(idx / N), c, K_HAIR);
  }
}

// ----------------------------------------------------------------------------
// Head painter
// ----------------------------------------------------------------------------

function faceLetterColor(look: Look, l: string): string | null {
  const female = look.gender === 'female';
  switch (l) {
    case 'B':
      return female ? mixManagerHex(look.brow, look.skin.sh, 0.25) : look.brow;
    case 'L':
      return look.lash;
    case 'l':
      return mixManagerHex(look.lash, look.skin.sh, 0.45);
    case 'w':
      return female ? '#fbf7fb' : '#e6e1ea';
    case 'P':
      return '#160f18';
    case 'I':
      return look.iris;
    case 'G':
      return look.irisHi;
    case 'C':
      // male catchlights stay a crisp cool off-white: clear, without the female gloss sparkle
      return female ? '#ffffff' : '#f1f4f8';
    case 'N':
      return look.skin.sh;
    case 'n':
      return look.skin.deep;
    case 'h':
      return look.skin.hi;
    case 'M':
    case 'm':
      return look.lip;
    case 'r':
      return look.lipHi;
    case 'T':
      return '#fbf6f0';
    case 'O':
      return look.mouth;
    case 'K':
      return look.blush;
    case 't':
      return '#7dd3fc';
    case 'x':
      return '#bae6fd';
    case 'Y':
      return '#0c0f17';
    case 'Z':
      return '#7dd3fc';
    default:
      return null;
  }
}

function paintSkull(b: Buf, look: Look, view: ManagerRigView, hx: number, hy: number): void {
  const spans = SKULL[look.gender][view === 'side' ? 'side' : 'front'];
  const last = spans.length - 1;
  // a bare shaved scalp shows the skull itself, so its back gets a fuller, rounder occiput
  const back = view === 'side' && look.hairStyle === 'shaved' ? SHAVED_SIDE_BACK : null;
  const male = look.gender === 'male';
  for (let r = 0; r < spans.length; r += 1) {
    const [a0, c] = spans[r];
    const a = back ? Math.min(a0, back[r] ?? a0) : a0;
    for (let x = a; x <= c; x += 1) {
      let tone = look.skin.base;
      if (view === 'side') {
        // profile: the lit face edge stays clean (no dark rim on the nose / lips), the jaw line and
        // the underside of the chin carry the shadow that separates the head from the neck
        if (x === a && r >= 3 && r <= 10) tone = look.skin.hi;
        else if (x === a && r >= 13) tone = look.skin.sh;
        else if (back && x <= a + 1 && r >= 11) tone = look.skin.sh;
        else if (x === c && (r <= 4 || r >= 16)) tone = look.skin.sh;
        if (r === last) tone = x === c ? look.skin.deep : look.skin.sh;
      } else {
        if (x === c) tone = look.skin.sh;
        else if (r >= 12 && x === c - 1) tone = look.skin.sh;
        else if (x === a && r >= 3 && r <= 12) tone = look.skin.hi;
        // v12.73 sculpted male head: the jaw line shades on the lit side too, a cheekbone catches light
        else if (male && x === a && r >= 14) tone = look.skin.sh;
        else if (male && view === 'front' && r === 12 && x === a + 2) tone = look.skin.hi;
        if (r === last) tone = x === c ? look.skin.deep : look.skin.sh;
      }
      b.set(hx + x, hy + r, tone, K_SKIN);
    }
  }
  if (look.hairStyle === 'bald' || look.hairStyle === 'shaved') {
    const glow = mixManagerHex(look.skin.hi, '#ffffff', 0.55);
    const ox = view === 'side' ? 4 : 0;
    b.span(hy + 1, hx + 4 + ox, hx + 6 + ox, look.skin.hi, K_SKIN);
    b.span(hy + 2, hx + 3 + ox, hx + 4 + ox, look.skin.hi, K_SKIN);
    b.set(hx + 5 + ox, hy + 1, glow, K_SKIN);
  }
}

function paintEars(b: Buf, look: Look, view: ManagerRigView, hx: number, hy: number): void {
  const s = look.skin;
  if (view === 'side') {
    // a small C-shaped ear just behind the skull's centre line (head-local x 6..7, rows 9..12)
    b.set(hx + 6, hy + 9, s.sh, K_SKIN);
    b.set(hx + 7, hy + 9, s.sh, K_SKIN);
    b.set(hx + 6, hy + 10, s.sh, K_SKIN);
    b.set(hx + 7, hy + 10, s.deep, K_SKIN);
    b.set(hx + 6, hy + 11, s.sh, K_SKIN);
    b.set(hx + 7, hy + 11, s.hi, K_SKIN);
    b.set(hx + 7, hy + 12, s.sh, K_SKIN);
    return;
  }
  const left = [s.base, s.sh, s.sh, s.base];
  const right = [s.sh, s.deep, s.sh, s.sh];
  for (let i = 0; i < 4; i += 1) {
    b.set(hx - 1, hy + 9 + i, left[i], K_SKIN);
    b.set(hx + HEAD_W, hy + 9 + i, right[i], K_SKIN);
  }
}

function applyFaceAccent(rows: string[], accent: ManagerRigFaceAccent, look: Look, view: FaceView): void {
  const put = (x: number, y: number, l: string) => {
    const r = y - FACE_TOP;
    if (r < 0 || r >= rows.length || x < 0 || x >= rows[r].length) return;
    rows[r] = rows[r].slice(0, x) + l + rows[r].slice(x + 1);
  };
  const clearRow = (y: number, x0: number, x1: number) => {
    for (let x = x0; x <= x1; x += 1) put(x, y, '.');
  };
  if (accent === 'shades') {
    if (view === 'front') {
      for (let y = 9; y <= 12; y += 1) clearRow(y, 2, 17);
      for (let x = 2; x <= 17; x += 1) put(x, 10, 'Y');
      for (const x0 of [3, 11]) {
        for (let x = x0; x <= x0 + 5; x += 1) put(x, 11, 'Y');
        for (let x = x0 + 1; x <= x0 + 4; x += 1) put(x, 12, 'Y');
        put(x0 + 1, 11, 'Z');
      }
    } else {
      // one lens over the single profile eye, the temple arm running back to the ear
      for (let y = 9; y <= 12; y += 1) clearRow(y, 10, 15);
      for (let x = 8; x <= 15; x += 1) put(x, 10, 'Y');
      for (let x = 11; x <= 15; x += 1) put(x, 11, 'Y');
      for (let x = 12; x <= 14; x += 1) put(x, 12, 'Y');
      put(12, 11, 'Z');
    }
  } else if (accent === 'glare') {
    // a fierce glare keeps a set, level mouth instead of the default warm smile
    const female = look.gender === 'female';
    const mouthY = female ? 15 : 16;
    for (let y = mouthY - 1; y <= mouthY; y += 1) {
      const r = y - FACE_TOP;
      rows[r] = rows[r].replace(/[mM]/g, '.');
    }
    const [m0, m1] = view === 'front' ? (female ? [9, 10] : [8, 11]) : [14, 16];
    for (let x = m0; x <= m1; x += 1) put(x, mouthY, female ? 'm' : 'M');
    if (!female) {
      // level, wide-open lids under the angled brows (an arched lid would read as squinting)
      const eyes: readonly (readonly [number, number, string])[] =
        view === 'front'
          ? [
              [4, 10, 'L'], [5, 10, 'L'], [6, 10, 'L'], [7, 10, 'L'],
              [12, 10, 'L'], [13, 10, 'L'], [14, 10, 'L'], [15, 10, 'L'],
              [4, 11, 'w'], [5, 11, 'C'], [6, 11, 'P'], [7, 11, 'w'],
              [12, 11, 'w'], [13, 11, 'C'], [14, 11, 'P'], [15, 11, 'w'],
              [5, 12, 'I'], [6, 12, 'P'], [13, 12, 'I'], [14, 12, 'P'],
            ]
          : [
              [11, 10, 'L'], [12, 10, 'L'], [13, 10, 'L'], [14, 10, 'L'],
              [12, 11, 'w'], [13, 11, 'C'], [14, 11, 'P'],
              [13, 12, 'I'], [14, 12, 'P'],
            ];
      for (let y = 10; y <= 12; y += 1) {
        if (view === 'front') {
          clearRow(y, 3, 8);
          clearRow(y, 11, 16);
        } else {
          clearRow(y, 10, 15);
        }
      }
      for (const [x, y, l] of eyes) put(x, y, l);
    }
    if (view === 'front') {
      for (let y = 7; y <= 9; y += 1) clearRow(y, 2, 17);
      put(4, 8, 'B');
      put(5, 8, 'B');
      put(6, 9, 'B');
      put(7, 9, 'B');
      put(12, 9, 'B');
      put(13, 9, 'B');
      put(14, 8, 'B');
      put(15, 8, 'B');
    } else {
      // one brow angled down toward the nose
      for (let y = 7; y <= 9; y += 1) clearRow(y, 10, 16);
      put(11, 8, 'B');
      put(12, 8, 'B');
      put(13, 9, 'B');
      put(14, 9, 'B');
    }
  } else if (accent === 'wink' && view === 'front') {
    const female = look.gender === 'female';
    for (let y = 9; y <= 12; y += 1) clearRow(y, 2, 8);
    if (female) {
      put(3, 10, 'L');
      for (let x = 4; x <= 7; x += 1) put(x, 11, 'L');
    } else {
      // a firm closed lid with a little lift at the outer corner
      put(4, 11, 'L');
      put(5, 11, 'L');
      put(6, 11, 'L');
      put(7, 11, 'L');
      put(4, 10, 'L');
    }
  } else if (accent === 'tears') {
    const female = look.gender === 'female';
    const xs = view === 'front' ? (female ? [5, 14] : [6, 13]) : [13];
    const y0 = 13;
    for (const x of xs) {
      put(x, y0, 't');
      put(x, y0 + 1, 't');
      put(x, y0 + 2, 'x');
    }
  }
}

function paintFace(
  b: Buf,
  look: Look,
  view: FaceView,
  hx: number,
  hy: number,
  expr: ManagerRigExpression,
  accent: ManagerRigFaceAccent,
): void {
  const rows = [...FACES[look.gender][view][expr]];
  if (accent !== 'none') applyFaceAccent(rows, accent, look, view);
  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r];
    for (let x = 0; x < row.length; x += 1) {
      const c = faceLetterColor(look, row[x]);
      if (!c) continue;
      const px = hx + x;
      const py = hy + FACE_TOP + r;
      if (row[x] === 'x' || row[x] === 't') {
        b.set(px, py, c, K_FACE);
        continue;
      }
      if (b.kindAt(px, py) !== K_SKIN) continue;
      b.set(px, py, c, K_FACE);
    }
  }
}

/** Skin directly under the fringe takes the hair's cast shadow (one row). */
function castFringeShadow(b: Buf, look: Look, hx: number, hy: number): void {
  for (let y = hy; y < hy + HEAD_H; y += 1) {
    for (let x = hx - 1; x <= hx + HEAD_W; x += 1) {
      if (b.kindAt(x, y) !== K_SKIN || b.kindAt(x, y - 1) !== K_HAIR) continue;
      b.set(x, y, look.skin.sh, K_SKIN);
    }
  }
}

function paintCap(b: Buf, look: Look, view: ManagerRigView, hx: number, hy: number): void {
  const k = look.kit;
  const trim = look.trim.base;
  const visor = mixManagerHex(k.sh, '#0b0d14', 0.35);
  const m = new Mask();
  // crown dome rows -4..3 (the side dome follows the round occiput)
  const dome: readonly RowSpan[] =
    view === 'side'
      ? [[5, 13], [2, 15], [0, 16], [-1, 17], [-1, 18], [-2, 18], [-2, 18], [-2, 18]]
      : [[5, 14], [3, 16], [1, 18], [0, 19], [-1, 20], [-1, 20], [-1, 20], [-1, 20]];
  for (let i = 0; i < dome.length; i += 1) m.span(hy - 4 + i, hx + dome[i][0], hx + dome[i][1]);
  paintMask(b, m, k, K_ACC, { hiCols: 2, shCols: 2, hiTop: true });
  const seam = mixManagerHex(k.sh, k.base, 0.4);
  if (view === 'front') {
    for (let y = -3; y <= 3; y += 1) {
      b.set(hx + 5 - (y < -1 ? 0 : 1), hy + y, seam, K_ACC);
      b.set(hx + 14 + (y < -1 ? 0 : 1), hy + y, seam, K_ACC);
    }
    b.span(hy - 5, hx + 9, hx + 10, trim, K_ACC);
    // club badge on the front panel
    b.span(hy - 1, hx + 8, hx + 11, trim, K_ACC);
    b.span(hy, hx + 8, hx + 11, trim, K_ACC);
    b.set(hx + 9, hy, k.base, K_ACC);
    b.set(hx + 10, hy - 1, mixManagerHex(trim, '#ffffff', 0.4), K_ACC);
    // brim seen from the front: a curved band over the brow
    b.span(hy + 4, hx - 1, hx + 20, k.hi, K_ACC);
    b.span(hy + 5, hx - 1, hx + 20, visor, K_ACC);
    b.span(hy + 6, hx + 1, hx + 18, mixManagerHex(visor, '#000000', 0.35), K_ACC);
    b.set(hx - 1, hy + 4, k.base, K_ACC);
    b.set(hx + 20, hy + 5, mixManagerHex(visor, '#000000', 0.35), K_ACC);
  } else if (view === 'side') {
    for (let y = -3; y <= 3; y += 1) b.set(hx + 8 + (y < -1 ? 0 : 1), hy + y, seam, K_ACC);
    b.span(hy - 5, hx + 8, hx + 9, trim, K_ACC);
    b.span(hy - 1, hx + 12, hx + 15, trim, K_ACC);
    b.span(hy, hx + 12, hx + 15, trim, K_ACC);
    // brim juts forward to the right
    b.span(hy + 4, hx + 8, hx + 22, k.hi, K_ACC);
    b.span(hy + 5, hx + 10, hx + 23, visor, K_ACC);
    b.span(hy + 6, hx + 15, hx + 22, mixManagerHex(visor, '#000000', 0.35), K_ACC);
  } else {
    for (let y = -3; y <= 3; y += 1) b.set(hx + 9 + (y < 0 ? 0 : 1), hy + y, seam, K_ACC);
    b.span(hy - 5, hx + 9, hx + 10, trim, K_ACC);
    // strap opening above the nape
    b.span(hy + 2, hx + 7, hx + 12, look.hair.sh, K_HAIR);
    b.span(hy + 3, hx + 6, hx + 13, trim, K_ACC);
    b.span(hy + 4, hx - 1, hx + 20, k.sh, K_ACC);
  }
}

function paintEarrings(b: Buf, view: ManagerRigView, hx: number, hy: number): void {
  const gold = '#f5c542';
  const goldSh = '#b8862a';
  const xs = view === 'side' ? [hx + 7] : [hx - 1, hx + HEAD_W];
  for (const x of xs) {
    b.set(x, hy + 13, gold, K_ACC);
    b.set(x, hy + 14, goldSh, K_ACC);
  }
}

function paintHead(
  b: Buf,
  look: Look,
  view: ManagerRigView,
  hx: number,
  hy: number,
  expr: ManagerRigExpression,
  accent: ManagerRigFaceAccent,
  sway: number,
): void {
  const def = HAIR_DEFS[look.hairStyle];
  paintSkull(b, look, view, hx, hy);
  if (!def.coversEars) paintEars(b, look, view, hx, hy);
  if (view !== 'back') paintFace(b, look, view, hx, hy, expr, accent);
  const vdef = def[view];
  for (const layer of vdef.over ?? []) {
    paintHairLayer(b, look, view === 'side' ? roundSideHairLayer(layer, false) : layer, hx, hy, sway);
  }
  if (look.hairStyle === 'cap') paintCap(b, look, view, hx, hy);
  if (view !== 'back') castFringeShadow(b, look, hx, hy);
  if (look.gender === 'female') paintEarrings(b, view, hx, hy);
}

// ----------------------------------------------------------------------------
// Walk frames
// ----------------------------------------------------------------------------

interface FrontWalk {
  readonly bob: number;
  readonly liftL: number;
  readonly liftR: number;
  /** +1 = arm swings forward (hand rises), -1 = back (hand swings out). */
  readonly swingL: number;
  readonly swingR: number;
}

/** Standing, left foot up, double-support dip, right foot up. */
const FRONT_WALK: readonly FrontWalk[] = [
  { bob: 0, liftL: 0, liftR: 0, swingL: 0, swingR: 0 },
  { bob: 0, liftL: 2, liftR: 0, swingL: -1, swingR: 1 },
  { bob: 1, liftL: 0, liftR: 0, swingL: 0, swingR: 0 },
  { bob: 0, liftL: 0, liftR: 2, swingL: 1, swingR: -1 },
];

interface SideLeg {
  readonly dx: number;
  readonly lift: number;
  readonly knee: number;
}

interface SideWalk {
  readonly bob: number;
  readonly near: SideLeg;
  readonly far: SideLeg;
  readonly handNear: number;
  readonly handFar: number;
}

/** Standing, near-leg stride, passing (far knee up), far-leg stride. The planted foot never slides. */
const SIDE_WALK: readonly SideWalk[] = [
  { bob: 0, near: { dx: 0, lift: 0, knee: 0 }, far: { dx: 2, lift: 0, knee: 0 }, handNear: 1, handFar: 1 },
  { bob: 1, near: { dx: 4, lift: 0, knee: 0 }, far: { dx: -3, lift: 2, knee: -1 }, handNear: -3, handFar: 4 },
  { bob: 0, near: { dx: 0, lift: 0, knee: 0 }, far: { dx: 2, lift: 3, knee: 2 }, handNear: 1, handFar: 0 },
  { bob: 1, near: { dx: -3, lift: 2, knee: -1 }, far: { dx: 5, lift: 0, knee: 0 }, handNear: 5, handFar: -2 },
];

const FRONT_SWAY = [0, 1, 0, -1];
const SIDE_SWAY = [0, -2, -1, -2];

// ----------------------------------------------------------------------------
// Outfit classification
// ----------------------------------------------------------------------------

/** Coats that fall past the hips (their skirts flare, front, back and side). */
const LONG_COATS: ReadonlySet<ManagerOutfitId> = new Set<ManagerOutfitId>([
  'navy_coat',
  'champ_trench',
  'heritage_scarf_coat',
  'female_trench',
  'female_coat_scarf',
  'female_champ_trench',
  'female_heritage_scarf_coat',
]);

/** v14.0 the trophy wear of the mastery codex, one male and one female id per outfit. */
const TROPHY_WEAR: ReadonlySet<ManagerOutfitId> = new Set<ManagerOutfitId>([
  'champ_trench',
  'gold_lapel_suit',
  'vintage_cardigan',
  'heritage_scarf_coat',
  'female_champ_trench',
  'female_gold_lapel_suit',
  'female_vintage_cardigan',
  'female_heritage_scarf_coat',
]);

type ShoeKind = 'dress' | 'trainer' | 'heel' | 'boot' | 'loafer';

function shoeKind(o: ManagerOutfitId): ShoeKind {
  switch (o) {
    case 'team_tracksuit':
    case 'team_polo':
    case 'female_tracksuit':
    case 'female_puffer':
    case 'female_team_polo':
      return 'trainer';
    case 'female_blazer':
      return 'heel';
    case 'female_trench':
    case 'female_knit_skirt':
    case 'female_coat_scarf':
    case 'female_heritage_scarf_coat':
      return 'boot';
    case 'female_vintage_cardigan':
    case 'female_cardigan':
      return 'loafer';
    default:
      return 'dress';
  }
}

/** Female top hem row and skirt hem row (null = slim slacks). */
function femaleCut(o: ManagerOutfitId): { readonly topHem: number; readonly skirtHem: number | null } {
  switch (o) {
    case 'female_blazer':
      return { topHem: 39, skirtHem: 47 };
    case 'female_trench':
      return { topHem: 47, skirtHem: 47 };
    case 'female_champ_trench':
      return { topHem: 45, skirtHem: null };
    case 'female_knit_skirt':
      return { topHem: 36, skirtHem: 47 };
    case 'female_coat_scarf':
    case 'female_heritage_scarf_coat':
      return { topHem: 46, skirtHem: 47 };
    case 'female_team_polo':
      return { topHem: 36, skirtHem: 46 };
    case 'female_puffer':
      return { topHem: 41, skirtHem: null };
    case 'female_cardigan':
    case 'female_vintage_cardigan':
      return { topHem: 40, skirtHem: null };
    default:
      return { topHem: 39, skirtHem: null };
  }
}

function maleHem(o: ManagerOutfitId): number {
  if (LONG_COATS.has(o)) return 49;
  if (o === 'puffer_jacket') return 43;
  if (o === 'casual_shirt' || o === 'sweater_vest') return 40;
  if (o === 'team_polo' || o === 'vintage_cardigan') return 41;
  return 42;
}

/** Sleeve ramp: shirts under a vest, otherwise the outfit's top. */
function sleeveRamp(look: Look): Ramp {
  return look.outfit === 'sweater_vest' ? look.inner : look.top;
}

/** Rows (relative to the sleeve top) where a short / rolled sleeve ends; null = full sleeve. */
function sleeveEnd(o: ManagerOutfitId): number | null {
  if (o === 'team_polo' || o === 'female_team_polo') return 4;
  if (o === 'casual_shirt') return 5;
  return null;
}

function darker(r: Ramp): Ramp {
  return { hi: r.base, base: r.sh, sh: r.deep, deep: mixManagerHex(r.deep, '#05060a', 0.3) };
}

function tightsRamp(look: Look): Ramp | null {
  const o = look.outfit;
  if (LONG_COATS.has(o) || o === 'female_knit_skirt') {
    return { hi: '#4a3f52', base: '#2f2838', sh: '#221c2a', deep: '#17121d' };
  }
  return null;
}

// ----------------------------------------------------------------------------
// Shoes
// ----------------------------------------------------------------------------

function shoeRamp(look: Look, kind: ShoeKind): Ramp {
  if (kind === 'trainer') return { hi: '#ffffff', base: '#e8edf4', sh: '#b4bfcd', deep: '#7c879a' };
  return look.shoe;
}

/** Front / back shoe: `cx` = leg centre column, `y` = sole row. */
function paintShoeFront(b: Buf, look: Look, kind: ShoeKind, cx: number, y: number, side: -1 | 1, back: boolean): void {
  const r = shoeRamp(look, kind);
  const m = new Mask();
  if (kind === 'heel') {
    m.span(y - 2, cx - 1, cx + 1);
    m.span(y - 1, cx - 2, cx + 1);
    m.span(y, cx - 1, cx);
  } else if (kind === 'boot') {
    for (let yy = y - 8; yy <= y; yy += 1) m.span(yy, cx - 2, cx + 1);
    m.span(y, cx - 2, cx + 1);
  } else if (kind === 'loafer') {
    m.span(y - 2, cx - 2, cx + 1);
    m.span(y - 1, cx - 2, cx + 2);
    m.span(y, cx - 2, cx + 1);
  } else {
    const w = look.gender === 'male' ? 3 : 2;
    m.span(y - 3, cx - w + 1, cx + w - (side < 0 ? 1 : 0));
    m.span(y - 2, cx - w, cx + w);
    m.span(y - 1, cx - w, cx + w);
    m.span(y, cx - w + 1, cx + w - 1);
  }
  paintMask(b, m, r, K_CLOTH, { hiCols: 1, shCols: 1, shBottom: true });
  if (back) return;
  if (kind === 'dress' || kind === 'loafer') {
    // polished toe cap catch-light
    b.set(cx - 1, y - 2, r.hi, K_CLOTH);
    b.set(cx - 2 + (look.gender === 'male' ? 0 : 1), y - 2, mixManagerHex(r.hi, '#ffffff', 0.55), K_CLOTH);
  } else if (kind === 'trainer') {
    b.set(cx - 1, y - 1, look.trim.base, K_CLOTH);
    b.set(cx, y - 1, look.trim.base, K_CLOTH);
  } else if (kind === 'heel') {
    b.set(cx - 1, y - 1, mixManagerHex(r.hi, '#ffffff', 0.45), K_CLOTH);
  } else if (kind === 'boot') {
    b.set(cx - 1, y - 6, r.hi, K_CLOTH);
    b.set(cx - 1, y - 5, r.hi, K_CLOTH);
  }
}

/** Side shoe pointing right; `ax` = ankle column, `y` = sole row, `tilt` = heel lifted (toe-off). */
function paintShoeSide(b: Buf, look: Look, kind: ShoeKind, ax: number, y: number, far: boolean, tilt: boolean): void {
  const r0 = shoeRamp(look, kind);
  const r = far ? darker(r0) : r0;
  const m = new Mask();
  if (kind === 'heel') {
    m.span(y - 2, ax - 1, ax + 1);
    m.span(y - 3, ax - 1, ax);
    m.span(y - 1, ax - 1, ax + 3);
    m.span(y, ax + 1, ax + 4);
    m.add(ax - 1, y);
  } else if (kind === 'boot') {
    for (let yy = y - 8; yy <= y - 2; yy += 1) m.span(yy, ax - 1, ax + 2);
    m.span(y - 1, ax - 1, ax + 4);
    m.span(y, ax - 1, ax + 4);
  } else {
    const male = look.gender === 'male';
    m.span(y - 3, ax - 1, ax + 1);
    m.span(y - 2, ax - 2, ax + (male ? 4 : 3));
    m.span(y - 1, ax - 2, ax + (male ? 5 : 4));
    m.span(y, ax - 2, ax + (male ? 5 : 4));
  }
  if (tilt) {
    // toe-off: the heel lifts one row, the toe stays on the ground
    const lifted = new Mask();
    for (let yy = y - 9; yy <= y; yy += 1) {
      for (let x = ax - 3; x <= ax + 6; x += 1) {
        if (!m.has(x, yy)) continue;
        lifted.add(x, x <= ax ? yy - 1 : yy);
      }
    }
    paintMask(b, lifted, r, K_CLOTH, { hiCols: 1, shCols: 1, shBottom: true });
  } else {
    paintMask(b, m, r, K_CLOTH, { hiCols: 1, shCols: 1, shBottom: true });
  }
  if (!far && kind !== 'boot') b.set(ax + 2, y - 2, mixManagerHex(r.hi, '#ffffff', 0.5), K_CLOTH);
  if (!far && kind === 'trainer') b.span(y - 1, ax, ax + 1, look.trim.base, K_CLOTH);
}

// ----------------------------------------------------------------------------
// Front / back body
// ----------------------------------------------------------------------------

interface ArmGeom {
  readonly shoulderL: Pt;
  readonly shoulderR: Pt;
}

function armGeom(look: Look, bob: number): ArmGeom {
  return look.gender === 'male'
    ? { shoulderL: { x: 22, y: 29 + bob }, shoulderR: { x: 41, y: 29 + bob } }
    : { shoulderL: { x: 24, y: 30 + bob }, shoulderR: { x: 39, y: 30 + bob } };
}

/** Hanging walk arm (front / back). side -1 = screen left. */
function paintWalkArmFront(b: Buf, look: Look, side: -1 | 1, swing: number, bob: number): void {
  const male = look.gender === 'male';
  const o = look.outfit;
  const puff = o === 'puffer_jacket' || o === 'female_puffer' ? 1 : 0;
  const w = (male ? 4 : 3) + puff;
  const top = male ? 29 : 30;
  const wrist = male ? 38 : 37;
  const x0 = side < 0 ? (male ? 20 : 23) - puff : male ? 40 : 38;
  const end = wrist - (swing > 0 ? 1 : 0);
  // v12.73 the female coach's forearms relax a pixel away from the body, so the cinched waist shows
  const out = (y: number) => (swing < 0 && y >= top + 6 ? side : 0) + (!male && y >= top + 4 ? side : 0);
  const shortEnd = sleeveEnd(o);
  const sleeve = new Mask();
  const fore = new Mask();
  for (let y = top; y <= end; y += 1) {
    const rel = y - top;
    const target = shortEnd !== null && rel > shortEnd ? fore : sleeve;
    const ww = target === fore ? w - 1 : w;
    const xs = x0 + out(y) + (target === fore && side < 0 ? 1 : 0);
    target.span(y + bob, xs, xs + ww - 1);
  }
  const ramp = sleeveRamp(look);
  paintMask(b, sleeve, ramp, K_CLOTH, side < 0 ? { hiCols: 1, shCols: 1 } : { hiCols: 0, shCols: 1 });
  paintMask(b, fore, look.skin, K_BODY_SKIN, side < 0 ? { hiCols: 1, shCols: 1 } : { hiCols: 0, shCols: 1 });
  if (shortEnd !== null) {
    const band = o === 'casual_shirt' ? look.top.hi : look.trim.base;
    const by = top + shortEnd + bob;
    for (let x = x0; x < x0 + w; x += 1) if (sleeve.has(x + out(by - bob), by)) b.set(x + out(by - bob), by, band, K_CLOTH);
  }
  // sporty sleeve stripe on the outer edge
  if (MANAGER_TEAM_WEAR.has(o) && shortEnd === null) {
    const sx = side < 0 ? x0 : x0 + w - 1;
    for (let y = top + 1; y <= end - 1; y += 1) b.set(sx + out(y), y + bob, look.trim.base, K_CLOTH);
  }
  // shirt cuff for tailoring
  const cuffY = end + 1;
  const hx0 = (side < 0 ? x0 + (male ? 1 : 0) : x0) + out(cuffY);
  const hw = 3;
  const tailored = o === 'classic_suit' || o === 'tuxedo' || o === 'sweater_vest' || o === 'female_blazer' || o === 'gold_lapel_suit' || o === 'female_gold_lapel_suit';
  let handTop = cuffY;
  if (tailored) {
    b.span(cuffY + bob, hx0, hx0 + hw - 1, look.inner.base, K_CLOTH);
    handTop += 1;
  } else if (MANAGER_TEAM_WEAR.has(o) && shortEnd === null) {
    b.span(cuffY + bob, hx0, hx0 + hw - 1, look.trim.sh, K_CLOTH);
    handTop += 1;
  }
  const hand = new Mask();
  const hh = 3;
  for (let i = 0; i < hh; i += 1) {
    const narrow = i === hh - 1 ? 1 : 0;
    const hx1 = hx0 + (side < 0 ? narrow : 0);
    hand.span(handTop + i + bob, hx1, hx1 + hw - 1 - narrow - (male ? 0 : 1));
  }
  paintMask(b, hand, look.skin, K_BODY_SKIN, side < 0 ? { hiCols: 1, shCols: 1 } : { hiCols: 0, shCols: 1 });
}

/** Pose arm (front view): sleeve polyline from the shoulder, then a fist / hand. */
function paintPoseArm(b: Buf, look: Look, pts: readonly Pt[], side: -1 | 1): void {
  const male = look.gender === 'male';
  const w = male ? 4 : 3;
  const shortEnd = sleeveEnd(look.outfit);
  const sleeve = new Mask();
  const n = pts.length;
  const handPt = pts[n - 1];
  const wristPt = {
    x: pts[n - 2].x + (handPt.x - pts[n - 2].x) * 0.8,
    y: pts[n - 2].y + (handPt.y - pts[n - 2].y) * 0.8,
  };
  if (shortEnd !== null) {
    strokeMask(sleeve, [pts[0], { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }], w);
    const fore = new Mask();
    strokeMask(fore, [{ x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }, ...pts.slice(1, n - 1), wristPt], w - 1);
    paintMask(b, fore, look.skin, K_BODY_SKIN, { hiCols: 1, shCols: 1 });
  } else {
    strokeMask(sleeve, [...pts.slice(0, n - 1), wristPt], w);
  }
  paintMask(b, sleeve, sleeveRamp(look), K_CLOTH, { hiCols: side < 0 ? 1 : 0, shCols: 1, hiTop: true });
  const hand = new Mask();
  const hs = 3;
  hand.rect(Math.round(handPt.x - 1), Math.round(handPt.y - 1), hs, 3);
  paintMask(b, hand, look.skin, K_BODY_SKIN, { hiCols: 1, shCols: 1, hiTop: true });
}

function paintPoseArms(b: Buf, look: Look, pose: ManagerRigArmPose, bob: number, hy: number): void {
  const g = armGeom(look, bob);
  const L = g.shoulderL;
  const R = g.shoulderR;
  const p = (x: number, y: number): Pt => ({ x, y: y + bob });
  const male = look.gender === 'male';
  const s = male ? 0 : 1;
  switch (pose) {
    case 'arms_up':
      paintPoseArm(b, look, [L, p(17 + s, 23), p(15 + s, 15)], -1);
      paintPoseArm(b, look, [R, p(46 - s, 23), p(48 - s, 15)], 1);
      break;
    case 'fist_pump':
      paintPoseArm(b, look, [L, p(18 + s, 34), p(24 + s, 38)], -1);
      paintPoseArm(b, look, [R, p(46 - s, 28), p(46 - s, 19)], 1);
      break;
    case 'hands_up':
      paintPoseArm(b, look, [L, p(18 + s, 35), p(19 + s, 27)], -1);
      paintPoseArm(b, look, [R, p(45 - s, 35), p(44 - s, 27)], 1);
      break;
    case 'hands_on_head':
      paintPoseArm(b, look, [L, p(15 + s, 21), p(21, hy + 3 - bob)], -1);
      paintPoseArm(b, look, [R, p(48 - s, 21), p(42, hy + 3 - bob)], 1);
      break;
    case 'arms_crossed': {
      const m = new Mask();
      const x0 = male ? 21 : 24;
      const x1 = male ? 42 : 39;
      for (let y = 29; y <= 34; y += 1) {
        m.span(y + bob, x0, x0 + (male ? 3 : 2));
        m.span(y + bob, x1 - (male ? 3 : 2), x1);
      }
      for (let y = 33; y <= 36; y += 1) m.span(y + bob, x0 + 1, x1 - 1);
      const ramp = sleeveRamp(look);
      const shortSleeve = sleeveEnd(look.outfit) !== null;
      paintMask(b, m, ramp, K_CLOTH, { hiCols: 1, shCols: 1, hiTop: true });
      if (shortSleeve) {
        const f = new Mask();
        for (let y = 34; y <= 35; y += 1) f.span(y + bob, x0 + 3, x1 - 3);
        paintMask(b, f, look.skin, K_BODY_SKIN, { hiCols: 1, shCols: 1, hiTop: true });
      }
      // folded forearms: the crease and two hands tucked at the elbows
      b.span(34 + bob, x0 + 2, x1 - 2, ramp.sh, K_CLOTH);
      if (shortSleeve) b.span(34 + bob, x0 + 3, x1 - 3, look.skin.sh, K_BODY_SKIN);
      const hand = new Mask();
      hand.rect(x1 - (male ? 5 : 4), 32 + bob, male ? 3 : 2, 2);
      hand.rect(x0 + (male ? 3 : 2), 35 + bob, male ? 3 : 2, 2);
      paintMask(b, hand, look.skin, K_BODY_SKIN, { hiCols: 1, shCols: 1 });
      break;
    }
    default:
      break;
  }
}

function paintLegsFront(b: Buf, look: Look, f: FrontWalk, back: boolean): void {
  const male = look.gender === 'male';
  const kind = shoeKind(look.outfit);
  const sole = MANAGER_RIG_FOOT_Y;
  const o = look.outfit;
  if (male) {
    const hipTop = maleHem(o) - (LONG_COATS.has(o) ? 6 : 1);
    const legs = new Mask();
    for (let y = hipTop; y <= 44; y += 1) legs.span(y + f.bob, 26, 37);
    const legRows = (x0: number, lift: number, inward: number) => {
      const bottom = sole - 4 - lift;
      for (let y = 45 + f.bob; y <= bottom; y += 1) {
        const bend = lift >= 2 && y > (45 + bottom) / 2 ? inward : 0;
        legs.span(y, x0 + bend, x0 + 4 + bend);
      }
    };
    legRows(26, f.liftL, 1);
    legRows(33, f.liftR, -1);
    paintMask(b, legs, look.bottom, K_CLOTH, { hiCols: 1, shCols: 1 });
    // trouser creases, hems and team stripes
    for (const [cx, lift, inward] of [[28, f.liftL, 1], [35, f.liftR, -1]] as const) {
      const bottom = sole - 4 - lift;
      for (let y = 47 + f.bob; y < bottom; y += 1) {
        const bend = lift >= 2 && y > (45 + bottom) / 2 ? inward : 0;
        if (MANAGER_TEAM_WEAR.has(o)) {
          const sx = (cx < 32 ? 26 : 37) + bend;
          b.set(sx, y, look.trim.base, K_CLOTH);
        } else if (!back) {
          b.set(cx + bend, y, mixManagerHex(look.bottom.base, look.bottom.hi, 0.6), K_CLOTH);
        }
      }
      if (o === 'tuxedo') {
        const sx = cx < 32 ? 26 : 37;
        for (let y = 45 + f.bob; y < bottom - 2; y += 1) b.set(sx, y, mixManagerHex(look.bottom.base, '#5a6478', 0.5), K_CLOTH);
      }
    }
    paintShoeFront(b, look, kind, 28, sole - f.liftL, -1, back);
    paintShoeFront(b, look, kind, 35, sole - f.liftR, 1, back);
    return;
  }
  const cut = femaleCut(o);
  const tights = tightsRamp(look);
  if (cut.skirtHem === null) {
    // slim slacks
    const legs = new Mask();
    for (let y = cut.topHem - 1; y <= 41; y += 1) legs.span(y + f.bob, 26, 37);
    for (const [x0, lift, inward] of [[27, f.liftL, 1], [33, f.liftR, -1]] as const) {
      const bottom = sole - (kind === 'loafer' ? 3 : 4) - lift;
      for (let y = 42 + f.bob; y <= bottom; y += 1) {
        const bend = lift >= 2 && y > (42 + bottom) / 2 ? inward : 0;
        const taper = y > 49 ? (x0 < 32 ? 1 : 0) : 0;
        legs.span(y, x0 + bend + taper, x0 + 3 + bend - (y > 49 && x0 > 32 ? 1 : 0));
      }
    }
    paintMask(b, legs, look.bottom, K_CLOTH, { hiCols: 1, shCols: 1 });
    if (MANAGER_TEAM_WEAR.has(o)) {
      for (let y = 43 + f.bob; y <= 52; y += 1) {
        b.set(27, y, look.trim.base, K_CLOTH);
        b.set(36, y, look.trim.base, K_CLOTH);
      }
    }
    // ankles peek above flats
    paintShoeFront(b, look, kind, 29, sole - f.liftL, -1, back);
    paintShoeFront(b, look, kind, 34, sole - f.liftR, 1, back);
    return;
  }
  // bare / stockinged legs under a skirt
  const legs = new Mask();
  for (const [x0, lift, inward] of [[28, f.liftL, 1], [33, f.liftR, -1]] as const) {
    const bottom = sole - 3 - lift;
    for (let y = cut.skirtHem - 1 + f.bob; y <= bottom; y += 1) {
      const bend = lift >= 2 && y > bottom - 3 ? inward : 0;
      // v12.73 the calf tapers to a slim ankle on the outer side
      const ankle = y >= bottom - 1 ? 1 : 0;
      legs.span(y, x0 + bend + (x0 < 32 ? ankle : 0), x0 + 2 + bend - (x0 > 32 ? ankle : 0));
    }
  }
  paintMask(b, legs, tights ?? look.skin, tights ? K_CLOTH : K_BODY_SKIN, { hiCols: 1, shCols: 1 });
  paintShoeFront(b, look, kind, 30, sole - f.liftL, -1, back);
  paintShoeFront(b, look, kind, 34, sole - f.liftR, 1, back);
}

function femaleTorsoMask(look: Look, bob: number): Mask {
  const o = look.outfit;
  const cut = femaleCut(o);
  const puff = o === 'female_puffer' ? 1 : 0;
  const m = new Mask();
  const champ = o === 'female_champ_trench';
  // v12.73 an hourglass: soft sloped shoulders, the bust, a cinched 8px waist and 14px hips
  m.span(28 + bob, 27 - puff, 36 + puff);
  m.span(29 + bob, 25 - puff, 38 + puff);
  // shoulder straps square the shoulders of the trophy trench
  if (champ) {
    m.span(28 + bob, 25, 38);
    m.span(29 + bob, 24, 39);
  }
  for (let y = 30; y <= 32; y += 1) m.span(y + bob, 26 - puff, 37 + puff);
  m.span(33 + bob, 27 - puff, 36 + puff);
  for (let y = 34; y <= 35; y += 1) m.span(y + bob, 28 - puff, 35 + puff);
  m.span(36 + bob, 27 - puff, 36 + puff);
  for (let y = 37; y <= cut.topHem; y += 1) {
    let x0 = 25 - puff;
    let x1 = 38 + puff;
    if (o === 'female_blazer' && y >= 38) {
      x0 = 25;
      x1 = 38;
    } else if (champ && y >= 40) {
      x0 = y >= 43 ? 23 : 24;
      x1 = 63 - x0;
    } else if (LONG_COATS.has(o) && y >= 41) {
      x0 = y >= 44 ? 24 : 25;
      x1 = y >= 44 ? 39 : 38;
    }
    m.span(y + bob, x0, x1);
  }
  return m;
}

function paintSkirtFront(b: Buf, look: Look, bob: number, back: boolean): void {
  const o = look.outfit;
  const cut = femaleCut(o);
  if (cut.skirtHem === null || cut.skirtHem <= cut.topHem) return;
  const m = new Mask();
  for (let y = cut.topHem + 1; y <= cut.skirtHem; y += 1) {
    let x0 = 26;
    let x1 = 37;
    if (o === 'female_blazer') {
      if (y >= 45) {
        x0 = 27;
        x1 = 36;
      }
    } else if (o === 'female_knit_skirt' || o === 'female_team_polo') {
      const t = y - cut.topHem;
      const flare = t >= 7 ? 2 : t >= 4 ? 1 : 0;
      x0 = 26 - flare;
      x1 = 37 + flare;
    } else if (LONG_COATS.has(o)) {
      x0 = 25;
      x1 = 38;
    }
    m.span(y + bob, x0, x1);
  }
  paintMask(b, m, look.bottom, K_CLOTH, { hiCols: 1, shCols: 1, shBottom: true });
  if (o === 'female_knit_skirt' || o === 'female_team_polo') {
    // pleats fanning out
    for (let y = cut.topHem + 3; y < cut.skirtHem; y += 1) {
      for (const x of o === 'female_team_polo' ? [27, 29, 31, 33, 35, 37] : [29, 34]) {
        const fx = x + (x < 32 ? -Math.floor((y - cut.topHem) / 5) : Math.floor((y - cut.topHem) / 5));
        if (m.has(fx, y + bob)) b.set(fx, y + bob, look.bottom.sh, K_CLOTH);
      }
    }
    b.span(cut.topHem + 1 + bob, 26, 37, look.bottom.sh, K_CLOTH);
  } else if (o === 'female_blazer' && !back) {
    b.set(33, cut.skirtHem + bob, look.bottom.deep, K_CLOTH);
    b.set(33, cut.skirtHem - 1 + bob, look.bottom.deep, K_CLOTH);
  } else if (o === 'female_blazer' && back) {
    b.set(31, cut.skirtHem + bob, look.bottom.deep, K_CLOTH);
    b.set(31, cut.skirtHem - 1 + bob, look.bottom.deep, K_CLOTH);
  }
}

function paintNeckFront(b: Buf, look: Look, bob: number, hy: number): void {
  const male = look.gender === 'male';
  const x0 = male ? 29 : 30;
  const x1 = male ? 34 : 33;
  const chin = hy + HEAD_H - 1;
  const base = (male ? 27 : 28) + bob;
  for (let y = chin + 1; y <= base; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const c = y === chin + 1 ? look.skin.sh : x === x1 ? look.skin.sh : look.skin.base;
      b.set(x, y, c, K_BODY_SKIN);
    }
  }
}

function setC(b: Buf, x: number, y: number, c: string): void {
  b.set(x, y, c, K_CLOTH);
}

/** Shirt + tie V and lapels used by suits / tuxedo / blazer. */
function paintLapelV(
  b: Buf,
  look: Look,
  rows: readonly (readonly [number, number, number])[],
  bob: number,
  lapel: string,
  lapelW: number,
): void {
  for (const [r, x0, x1] of rows) {
    for (let x = x0; x <= x1; x += 1) setC(b, x, r + bob, x === x1 ? look.inner.sh : look.inner.base);
    for (let i = 1; i <= lapelW; i += 1) {
      setC(b, x0 - i, r + bob, lapel);
      setC(b, x1 + i, r + bob, lapel);
    }
  }
}

/** The belt of a trench coat with its gold buckle and the loose end. */
function paintTrenchBelt(b: Buf, look: Look, x0: number, x1: number, y: number): void {
  for (let x = x0; x <= x1; x += 1) {
    setC(b, x, y, look.top.deep);
    setC(b, x, y + 1, look.top.sh);
  }
  for (const x of [30, 31]) {
    setC(b, x, y, look.accent.hi);
    setC(b, x, y + 1, look.accent.sh);
  }
  for (const d of [2, 3]) setC(b, 29, y + d, look.top.deep);
}

/** A scarf in the club's colours: wound round the neck, one end down the coat. `y0` = row 0. */
function paintClubScarf(b: Buf, look: Look, y0: number): void {
  const { inner, accent } = look;
  for (let r = 26; r <= 29; r += 1) {
    for (let x = 28; x <= 35; x += 1) setC(b, x, y0 + r, r === 28 ? accent.base : r === 26 ? inner.hi : x === 35 ? inner.sh : inner.base);
  }
  for (let r = 30; r <= 40; r += 1) {
    const band = r % 4 < 2 ? accent : inner;
    for (let x = 29; x <= 31; x += 1) setC(b, x, y0 + r, r === 40 || x === 31 ? band.sh : band.base);
  }
}

function paintMaleFrontDetails(b: Buf, look: Look, bob: number): void {
  const o = look.outfit;
  const top = look.top;
  const inner = look.inner;
  const acc = look.accent;
  const Y = (r: number) => r + bob;
  const V: readonly (readonly [number, number, number])[] = [
    [27, 29, 34], [28, 29, 34], [29, 30, 33], [30, 30, 33], [31, 30, 33], [32, 31, 32], [33, 31, 32],
  ];
  switch (o) {
    case 'classic_suit':
    case 'gold_lapel_suit':
    case 'tuxedo': {
      const tux = o === 'tuxedo';
      const gold = o === 'gold_lapel_suit';
      const tie = gold ? top : acc;
      const satin = mixManagerHex(top.base, '#7a8499', 0.42);
      paintLapelV(b, look, V, bob, tux ? satin : gold ? acc.base : top.hi, tux || gold ? 2 : 1);
      setC(b, 27, Y(29), top.deep);
      setC(b, 36, Y(29), top.deep);
      if (tux) {
        const bow = '#0b0d13';
        const bowHi = '#2b3142';
        for (const x of [29, 30, 33, 34]) setC(b, x, Y(27), bow);
        setC(b, 31, Y(27), bowHi);
        setC(b, 32, Y(27), bowHi);
        setC(b, 29, Y(28), bow);
        setC(b, 34, Y(28), bow);
        setC(b, 31, Y(30), '#1c2230');
        setC(b, 31, Y(32), '#1c2230');
        setC(b, 32, Y(33), inner.sh);
      } else {
        setC(b, 31, Y(27), tie.sh);
        setC(b, 32, Y(27), tie.deep);
        for (let r = 28; r <= 33; r += 1) {
          setC(b, 31, Y(r), tie.hi);
          setC(b, 32, Y(r), tie.base);
        }
        setC(b, 31, Y(34), tie.base);
        setC(b, 32, Y(34), tie.sh);
      }
      // single-breasted closure and buttons
      for (let r = 35; r <= 41; r += 1) setC(b, 32, Y(r), top.deep);
      setC(b, 31, Y(36), mixManagerHex(top.hi, top.deep, 0.35));
      setC(b, 31, Y(39), mixManagerHex(top.hi, top.deep, 0.35));
      setC(b, 31, Y(42), look.bottom.sh);
      setC(b, 32, Y(42), look.bottom.sh);
      // pocket square and pocket welts
      if (gold) {
        setC(b, 36, Y(30), inner.base);
        setC(b, 37, Y(30), inner.sh);
      } else {
        setC(b, 35, Y(30), tux ? inner.base : look.trim.base);
        setC(b, 36, Y(30), tux ? inner.hi : look.trim.hi);
        setC(b, 36, Y(29), tux ? inner.base : look.trim.base);
      }
      for (let x = 35; x <= 37; x += 1) setC(b, x, Y(31), top.deep);
      for (const x of [26, 27, 28, 35, 36, 37]) setC(b, x, Y(39), top.deep);
      break;
    }
    case 'champ_trench':
    case 'heritage_scarf_coat':
    case 'navy_coat': {
      // under the club scarf the coat is buttoned to the neck
      const scarf = o === 'heritage_scarf_coat';
      for (let r = 26; r <= 28 && !scarf; r += 1) {
        for (let x = 29; x <= 34; x += 1) setC(b, x, Y(r), r === 26 ? inner.hi : x === 34 ? inner.sh : inner.base);
      }
      for (const [r, x0, x1] of scarf ? [] : ([[29, 30, 33], [30, 30, 33], [31, 31, 32], [32, 31, 32]] as const)) {
        for (let x: number = x0; x <= x1; x += 1) setC(b, x, Y(r), x === x1 ? inner.sh : inner.base);
      }
      // wide notched lapels
      const lap: readonly (readonly [number, number, number])[] = [
        [27, 26, 28], [28, 27, 28], [29, 27, 29], [30, 28, 29], [31, 28, 30], [32, 29, 30], [33, 30, 31],
      ];
      for (const [r, x0, x1] of lap) {
        for (let x = x0; x <= x1; x += 1) {
          setC(b, x, Y(r), x === x1 ? top.deep : top.hi);
          setC(b, 63 - x, Y(r), x === x0 ? top.sh : top.base);
        }
      }
      setC(b, 63 - 30, Y(33), top.deep);
      for (let r = 34; r <= 48; r += 1) setC(b, 34, Y(r), top.deep);
      const btn = look.accent;
      for (const r of [35, 39, 43]) {
        setC(b, 36, Y(r), scarf ? top.deep : btn.base);
        if (scarf) continue;
        setC(b, 28, Y(r), btn.base);
        setC(b, 28, Y(r + 1), btn.deep);
        setC(b, 36, Y(r + 1), btn.deep);
      }
      for (const x of [25, 26, 27, 37, 38]) setC(b, x, Y(41), top.deep);
      if (scarf) paintClubScarf(b, look, Y(0));
      if (o === 'champ_trench') {
        paintTrenchBelt(b, look, 25, 38, Y(37));
        // gold studs on the shoulder straps
        setC(b, 24, Y(28), btn.base);
        setC(b, 39, Y(28), btn.base);
      }
      break;
    }
    case 'vintage_cardigan': {
      paintLapelV(b, look, V, bob, top.hi, 2);
      for (const [x, r] of [[27, 27], [27, 28], [26, 29], [36, 27], [36, 28], [37, 29]] as const) setC(b, x, Y(r), top.sh);
      for (let r = 34; r <= 40; r += 1) setC(b, 32, Y(r), top.deep);
      for (const r of [35, 38]) {
        setC(b, 31, Y(r), acc.hi);
        setC(b, 31, Y(r + 1), acc.sh);
      }
      // knitted rib and two patch pockets
      for (let x = 25; x <= 38; x += 1) setC(b, x, Y(41), x % 2 === 0 ? top.deep : top.sh);
      for (const x of [26, 27, 28, 35, 36, 37]) setC(b, x, Y(37), top.sh);
      break;
    }
    case 'team_tracksuit': {
      const t = look.trim;
      for (let x = 28; x <= 35; x += 1) {
        setC(b, x, Y(26), t.base);
        setC(b, x, Y(27), x === 35 ? t.deep : t.sh);
      }
      for (let r = 26; r <= 41; r += 1) setC(b, 31, Y(r), r <= 27 ? t.hi : mixManagerHex(t.hi, top.base, 0.25));
      setC(b, 35, Y(30), t.base);
      setC(b, 36, Y(30), t.hi);
      setC(b, 35, Y(31), t.sh);
      setC(b, 36, Y(31), t.base);
      for (let x = 25; x <= 38; x += 1) setC(b, x, Y(42), top.deep);
      for (let x = 21; x <= 24; x += 1) setC(b, x, Y(28), t.base);
      for (let x = 39; x <= 42; x += 1) setC(b, x, Y(28), t.sh);
      break;
    }
    case 'casual_shirt': {
      for (let x = 29; x <= 34; x += 1) setC(b, x, Y(27), look.skin.base);
      for (let x = 30; x <= 33; x += 1) setC(b, x, Y(28), look.skin.base);
      setC(b, 31, Y(29), look.skin.sh);
      setC(b, 32, Y(29), look.skin.sh);
      setC(b, 28, Y(27), top.hi);
      setC(b, 29, Y(28), top.hi);
      setC(b, 28, Y(28), top.base);
      setC(b, 35, Y(27), top.base);
      setC(b, 34, Y(28), top.base);
      setC(b, 35, Y(28), top.sh);
      for (let r = 30; r <= 39; r += 1) setC(b, 31, Y(r), top.sh);
      for (const r of [31, 34, 37]) setC(b, 32, Y(r), '#8b95a8');
      for (let x = 34; x <= 36; x += 1) setC(b, x, Y(30), top.sh);
      setC(b, 34, Y(31), top.sh);
      setC(b, 36, Y(31), top.sh);
      for (let x = 25; x <= 38; x += 1) setC(b, x, Y(41), x === 38 ? '#24180f' : '#3b2a20');
      setC(b, 31, Y(41), '#e0b54a');
      setC(b, 32, Y(41), '#a87d22');
      break;
    }
    case 'puffer_jacket': {
      for (let r = 25; r <= 27; r += 1) {
        for (let x = 28; x <= 35; x += 1) setC(b, x, Y(r), r === 25 ? top.hi : x === 35 ? top.sh : top.base);
      }
      for (const r of [31, 35, 39]) {
        for (let x = 24; x <= 39; x += 1) setC(b, x, Y(r), top.sh);
        for (let x = 25; x <= 30; x += 1) setC(b, x, Y(r + 1), top.hi);
      }
      for (let r = 25; r <= 42; r += 1) setC(b, 32, Y(r), top.deep);
      setC(b, 32, Y(28), '#cbd5e1');
      setC(b, 32, Y(29), '#94a3b8');
      for (let x = 24; x <= 39; x += 1) setC(b, x, Y(43), top.deep);
      for (const side of [-1, 1] as const) {
        for (const r of [33, 37]) {
          for (let i = 0; i < 5; i += 1) {
            const x = side < 0 ? 19 + i : 40 + i;
            if (b.kindAt(x, Y(r)) === K_CLOTH) setC(b, x, Y(r), top.sh);
          }
        }
      }
      break;
    }
    case 'sweater_vest': {
      const vest = new Mask();
      vest.span(Y(28), 26, 37);
      for (let r = 29; r <= 40; r += 1) vest.span(Y(r), 25, 38);
      const cut: readonly (readonly [number, number, number])[] = [
        [28, 29, 34], [29, 29, 34], [30, 30, 33], [31, 30, 33], [32, 31, 32], [33, 31, 32],
      ];
      const vm = new Mask();
      for (let y = 0; y < N; y += 1) {
        for (let x = 0; x < N; x += 1) {
          if (!vest.has(x, y)) continue;
          const r = y - bob;
          if (cut.some(([cr, x0, x1]) => cr === r && x >= x0 && x <= x1)) continue;
          vm.add(x, y);
        }
      }
      paintMask(b, vm, top, K_CLOTH, { hiCols: 1, shCols: 2 });
      for (let x = 25; x <= 38; x += 2) {
        setC(b, x, Y(39), top.sh);
        setC(b, x, Y(40), top.sh);
      }
      // diamond knit motif
      for (const [x, r] of [[28, 34], [27, 35], [29, 35], [28, 36], [35, 34], [34, 35], [36, 35], [35, 36]] as const) {
        setC(b, x, Y(r), top.hi);
      }
      setC(b, 29, Y(27), inner.hi);
      setC(b, 30, Y(27), inner.base);
      setC(b, 33, Y(27), inner.base);
      setC(b, 34, Y(27), inner.sh);
      for (let r = 27; r <= 33; r += 1) {
        setC(b, 31, Y(r), r === 27 ? acc.sh : acc.hi);
        setC(b, 32, Y(r), r === 27 ? acc.deep : acc.base);
      }
      for (let x = 25; x <= 38; x += 1) setC(b, x, Y(41), x === 31 || x === 32 ? '#e0b54a' : '#2b2420');
      break;
    }
    case 'leather_jacket': {
      const tee = { base: '#2b3140', sh: '#1c212c' };
      for (const [r, x0, x1] of [[27, 29, 34], [28, 30, 33], [29, 30, 33], [30, 31, 32]] as const) {
        for (let x: number = x0; x <= x1; x += 1) setC(b, x, Y(r), x === x1 ? tee.sh : tee.base);
      }
      const lap: readonly (readonly [number, number, number])[] = [[27, 26, 28], [28, 27, 29], [29, 28, 29], [30, 29, 30], [31, 30, 30]];
      for (const [r, x0, x1] of lap) {
        for (let x = x0; x <= x1; x += 1) {
          setC(b, x, Y(r), x === x1 ? top.deep : top.hi);
          setC(b, 63 - x, Y(r), x === x0 ? top.deep : top.base);
        }
      }
      for (let r = 31; r <= 42; r += 1) setC(b, 34, Y(r), r % 2 === 0 ? '#9aa3b5' : '#5b6477');
      setC(b, 34, Y(31), '#e2e8f0');
      setC(b, 35, Y(32), '#cbd5e1');
      const sheen = mixManagerHex(top.hi, '#c7d0e0', 0.35);
      for (const [x, r] of [[26, 31], [26, 32], [27, 33], [27, 34], [37, 33], [21, 31], [21, 32], [21, 33], [22, 28], [41, 28]] as const) {
        setC(b, x, Y(r), sheen);
      }
      for (let x = 25; x <= 38; x += 1) setC(b, x, Y(42), top.deep);
      break;
    }
    case 'team_polo': {
      const t = look.trim;
      for (let x = 28; x <= 30; x += 1) setC(b, x, Y(26), t.base);
      for (let x = 33; x <= 35; x += 1) setC(b, x, Y(26), t.sh);
      setC(b, 29, Y(27), t.hi);
      setC(b, 30, Y(27), t.base);
      setC(b, 33, Y(27), t.base);
      setC(b, 34, Y(27), t.sh);
      setC(b, 31, Y(26), look.skin.sh);
      setC(b, 32, Y(26), look.skin.sh);
      for (let r = 27; r <= 30; r += 1) {
        setC(b, 31, Y(r), top.hi);
        setC(b, 32, Y(r), top.sh);
      }
      setC(b, 31, Y(28), '#f8fafc');
      setC(b, 31, Y(30), '#f8fafc');
      setC(b, 35, Y(30), t.base);
      setC(b, 36, Y(30), t.hi);
      setC(b, 35, Y(31), t.sh);
      for (let x = 25; x <= 38; x += 1) setC(b, x, Y(41), top.sh);
      break;
    }
    default:
      break;
  }
}

/**
 * v12.73 soft figure shading over the female torso: a lit curve on the bust with the fold under it in
 * front, the cinched waist shaded at its sides front and back (outfit details paint over it).
 */
function paintFemaleFigureShade(b: Buf, look: Look, bob: number, back: boolean): void {
  if (look.outfit === 'female_puffer') return;
  const top = look.top;
  const shadeCloth = (x: number, y: number, c: string) => {
    if (b.kindAt(x, y + bob) === K_CLOTH) setC(b, x, y + bob, c);
  };
  if (!back) {
    for (const x of [28, 29, 34, 35]) shadeCloth(x, 33, top.sh);
    shadeCloth(28, 31, top.hi);
    shadeCloth(34, 31, top.hi);
  }
  for (const y of [34, 35]) {
    shadeCloth(28, y, top.sh);
    shadeCloth(35, y, top.sh);
  }
}

function paintFemaleFrontDetails(b: Buf, look: Look, bob: number): void {
  const o = look.outfit;
  const top = look.top;
  const inner = look.inner;
  const Y = (r: number) => r + bob;
  const cut = femaleCut(o);
  switch (o) {
    case 'female_gold_lapel_suit':
    case 'female_blazer': {
      const gold = o === 'female_gold_lapel_suit';
      const V: readonly (readonly [number, number, number])[] = [
        [28, 30, 33], [29, 30, 33], [30, 30, 33], [31, 31, 32], [32, 31, 32], [33, 31, 32],
      ];
      paintLapelV(b, look, V, bob, gold ? look.accent.base : top.hi, gold ? 2 : 1);
      setC(b, 28, Y(30), top.deep);
      setC(b, 35, Y(30), top.deep);
      for (let r = 34; r <= 39; r += 1) setC(b, 32, Y(r), top.deep);
      setC(b, 31, Y(35), '#f0c75e');
      setC(b, 31, Y(36), '#b8862a');
      if (!gold) {
        // rose brooch
        setC(b, 35, Y(31), look.accent.base);
        setC(b, 35, Y(32), look.accent.deep);
        setC(b, 36, Y(31), look.accent.hi);
      }
      // cinched waist darts
      setC(b, 28, Y(35), top.sh);
      setC(b, 35, Y(35), top.sh);
      break;
    }
    case 'female_champ_trench': {
      for (const [r, x0, x1] of [[28, 30, 33], [29, 30, 33], [30, 31, 32], [31, 31, 32]] as const) {
        for (let x: number = x0; x <= x1; x += 1) setC(b, x, Y(r), x === x1 ? inner.sh : inner.base);
      }
      // a wide collar over the lapels
      const lap: readonly (readonly [number, number, number])[] = [[28, 27, 29], [29, 26, 29], [30, 26, 30], [31, 28, 30]];
      for (const [r, x0, x1] of lap) {
        for (let x = x0; x <= x1; x += 1) {
          setC(b, x, Y(r), x === x1 ? top.sh : top.hi);
          setC(b, 63 - x, Y(r), x === x0 ? top.sh : top.base);
        }
      }
      // storm flap over the closure
      for (let x = 34; x <= 37; x += 1) setC(b, x, Y(32), top.deep);
      for (const [x, r] of [[32, 32], [33, 33], [33, 34]] as const) setC(b, x, Y(r), top.deep);
      paintTrenchBelt(b, look, 27, 36, Y(35));
      for (let r = 37; r <= cut.topHem; r += 1) setC(b, 33, Y(r), top.deep);
      for (const r of [39, 42]) {
        for (const x of [27, 35]) {
          setC(b, x, Y(r), look.accent.base);
          setC(b, x, Y(r + 1), look.accent.deep);
        }
      }
      // shoulder straps with gold studs
      for (const x of [25, 38]) setC(b, x, Y(28), top.deep);
      setC(b, 24, Y(29), look.accent.base);
      setC(b, 39, Y(29), look.accent.base);
      break;
    }
    case 'female_trench': {
      for (const [r, x0, x1] of [[28, 30, 33], [29, 30, 33], [30, 31, 32], [31, 31, 32]] as const) {
        for (let x: number = x0; x <= x1; x += 1) setC(b, x, Y(r), x === x1 ? inner.sh : inner.base);
      }
      const lap: readonly (readonly [number, number, number])[] = [[28, 27, 29], [29, 26, 29], [30, 27, 30], [31, 28, 30], [32, 29, 30]];
      for (const [r, x0, x1] of lap) {
        for (let x = x0; x <= x1; x += 1) {
          setC(b, x, Y(r), x === x1 ? top.sh : top.hi);
          setC(b, 63 - x, Y(r), x === x0 ? top.sh : top.base);
        }
      }
      // belt + buckle + tail
      for (let x = 26; x <= 37; x += 1) setC(b, x, Y(35), top.deep);
      for (let x = 27; x <= 36; x += 1) setC(b, x, Y(36), top.sh);
      setC(b, 30, Y(35), '#d8b46a');
      setC(b, 31, Y(35), '#d8b46a');
      setC(b, 30, Y(36), '#8a6a2c');
      setC(b, 29, Y(37), top.deep);
      setC(b, 29, Y(38), top.deep);
      setC(b, 28, Y(39), top.deep);
      const btn = look.accent;
      for (const r of [32, 39, 43]) {
        setC(b, 29, Y(r), btn.base);
        setC(b, 34, Y(r), btn.base);
      }
      for (let r = 37; r <= 46; r += 1) setC(b, 33, Y(r), top.sh);
      setC(b, 25, Y(29), top.sh);
      setC(b, 38, Y(29), top.sh);
      break;
    }
    case 'female_tracksuit': {
      const t = look.trim;
      for (let x = 29; x <= 34; x += 1) {
        setC(b, x, Y(27), t.base);
        setC(b, x, Y(28), x === 34 ? t.deep : t.sh);
      }
      for (let r = 27; r <= cut.topHem; r += 1) setC(b, 31, Y(r), r <= 28 ? t.hi : mixManagerHex(t.hi, top.base, 0.25));
      setC(b, 34, Y(31), t.base);
      setC(b, 35, Y(31), t.hi);
      setC(b, 34, Y(32), t.sh);
      setC(b, 28, Y(35), top.sh);
      setC(b, 35, Y(35), top.sh);
      for (let x = 26; x <= 37; x += 1) setC(b, x, Y(cut.topHem), top.deep);
      break;
    }
    case 'female_knit_skirt': {
      for (let r = 30; r <= 36; r += 1) {
        for (let x = 28; x <= 35; x += 3) if (b.kindAt(x, Y(r)) === K_CLOTH) setC(b, x, Y(r), top.sh);
      }
      for (let x = 29; x <= 34; x += 1) setC(b, x, Y(28), inner.base);
      setC(b, 28, Y(29), inner.base);
      setC(b, 29, Y(29), inner.sh);
      setC(b, 34, Y(29), inner.sh);
      setC(b, 35, Y(29), inner.base);
      const red = look.accent;
      setC(b, 30, Y(29), red.base);
      setC(b, 31, Y(29), red.hi);
      setC(b, 32, Y(29), red.base);
      setC(b, 33, Y(29), red.sh);
      setC(b, 31, Y(30), red.sh);
      setC(b, 32, Y(30), red.deep);
      break;
    }
    case 'female_heritage_scarf_coat': {
      // the right lapel, the closure and dark buttons beside the club scarf
      for (const [r, x0, x1] of [[30, 33, 36], [31, 33, 35], [32, 33, 34]] as const) {
        for (let x: number = x0; x <= x1; x += 1) setC(b, x, Y(r), x === x1 ? top.deep : top.hi);
      }
      for (let r = 33; r <= 45; r += 1) setC(b, 33, Y(r), top.deep);
      for (const r of [34, 38, 43]) setC(b, 35, Y(r), top.deep);
      for (const x of [26, 27, 36, 37]) setC(b, x, Y(41), top.deep);
      paintClubScarf(b, look, Y(0));
      break;
    }
    case 'female_coat_scarf': {
      const sc = inner;
      for (let r = 26; r <= 29; r += 1) {
        for (let x = 28; x <= 35; x += 1) setC(b, x, Y(r), r === 26 ? sc.hi : (x + r) % 3 === 0 ? sc.sh : sc.base);
      }
      for (let r = 30; r <= 39; r += 1) {
        for (let x = 33; x <= 35; x += 1) setC(b, x, Y(r), x === 35 ? sc.sh : (r % 3 === 0 ? look.accent.base : sc.base));
      }
      for (const x of [33, 35]) setC(b, x, Y(40), sc.sh);
      for (const r of [33, 37, 41]) {
        setC(b, 29, Y(r), '#cbd5e1');
        setC(b, 29, Y(r + 1), '#64748b');
      }
      for (let r = 31; r <= 45; r += 1) if (b.kindAt(31, Y(r)) === K_CLOTH && r > 40) setC(b, 31, Y(r), top.deep);
      for (const x of [26, 27, 36, 37]) setC(b, x, Y(41), top.deep);
      break;
    }
    case 'female_puffer': {
      for (let r = 26; r <= 28; r += 1) {
        for (let x = 29; x <= 34; x += 1) setC(b, x, Y(r), r === 26 ? top.hi : x === 34 ? top.sh : top.base);
      }
      for (const r of [31, 34, 37]) {
        for (let x = 25; x <= 38; x += 1) if (b.kindAt(x, Y(r)) === K_CLOTH) setC(b, x, Y(r), top.sh);
        for (let x = 26; x <= 30; x += 1) setC(b, x, Y(r + 1), top.hi);
      }
      for (let r = 26; r <= 40; r += 1) setC(b, 32, Y(r), top.deep);
      setC(b, 32, Y(29), '#cbd5e1');
      for (let x = 25; x <= 38; x += 1) setC(b, x, Y(41), top.deep);
      break;
    }
    case 'female_vintage_cardigan': {
      const V: readonly (readonly [number, number, number])[] = [
        [28, 30, 33], [29, 30, 33], [30, 30, 33], [31, 31, 32], [32, 31, 32], [33, 31, 32],
      ];
      paintLapelV(b, look, V, bob, top.hi, 2);
      for (let x = 30; x <= 33; x += 1) setC(b, x, Y(28), x === 33 ? look.skin.sh : look.skin.base);
      for (const [x, r] of [[27, 29], [27, 30], [28, 31]] as const) {
        setC(b, x, Y(r), top.sh);
        setC(b, 63 - x, Y(r), top.sh);
      }
      for (let r = 34; r <= 39; r += 1) setC(b, 32, Y(r), top.deep);
      for (const r of [35, 38]) {
        setC(b, 31, Y(r), look.accent.hi);
        setC(b, 31, Y(r + 1), look.accent.sh);
      }
      // knitted rib and two patch pockets
      for (let x = 25; x <= 38; x += 1) setC(b, x, Y(40), x % 2 === 0 ? top.deep : top.sh);
      for (const x of [26, 27, 28, 35, 36, 37]) setC(b, x, Y(37), top.sh);
      break;
    }
    case 'female_cardigan': {
      for (let r = 28; r <= 40; r += 1) {
        const x0 = 30;
        for (let x = x0; x <= 33; x += 1) setC(b, x, Y(r), x === 33 ? inner.sh : inner.base);
        setC(b, 29, Y(r), top.hi);
        setC(b, 34, Y(r), top.sh);
      }
      setC(b, 30, Y(28), look.skin.base);
      setC(b, 31, Y(28), look.skin.base);
      setC(b, 32, Y(28), look.skin.base);
      setC(b, 33, Y(28), look.skin.sh);
      for (const r of [31, 34, 37]) setC(b, 29, Y(r), look.accent.base);
      for (let x = 26; x <= 37; x += 1) {
        if (x >= 30 && x <= 33) continue;
        setC(b, x, Y(39), x % 2 === 0 ? top.sh : top.base);
        setC(b, x, Y(40), x % 2 === 0 ? top.sh : top.base);
      }
      break;
    }
    case 'female_team_polo': {
      const t = look.trim;
      for (let x = 29; x <= 30; x += 1) setC(b, x, Y(28), t.base);
      for (let x = 33; x <= 34; x += 1) setC(b, x, Y(28), t.sh);
      setC(b, 30, Y(29), t.hi);
      setC(b, 33, Y(29), t.sh);
      for (let r = 28; r <= 31; r += 1) {
        setC(b, 31, Y(r), top.hi);
        setC(b, 32, Y(r), top.sh);
      }
      setC(b, 31, Y(29), '#f8fafc');
      setC(b, 31, Y(31), '#f8fafc');
      setC(b, 34, Y(31), t.base);
      setC(b, 35, Y(31), t.hi);
      setC(b, 28, Y(34), top.sh);
      setC(b, 35, Y(34), top.sh);
      break;
    }
    default:
      break;
  }
}

function paintBackDetails(b: Buf, look: Look, bob: number): void {
  const o = look.outfit;
  const top = look.top;
  const Y = (r: number) => r + bob;
  const male = look.gender === 'male';
  const collarY = male ? 26 : 27;
  const x0 = male ? 28 : 29;
  const x1 = male ? 35 : 34;
  const team = MANAGER_TEAM_WEAR.has(o);
  const collar = team ? look.trim.base : o === 'navy_coat' || o === 'female_puffer' || o === 'puffer_jacket' ? top.hi : top.sh;
  for (let x = x0; x <= x1; x += 1) {
    setC(b, x, Y(collarY), collar);
    if (TROPHY_WEAR.has(o)) setC(b, x, Y(collarY + 1), top.base);
  }
  if (o === 'classic_suit' || o === 'tuxedo' || o === 'female_blazer' || o === 'gold_lapel_suit' || o === 'female_gold_lapel_suit') {
    for (let x = x0 + 1; x <= x1 - 1; x += 1) setC(b, x, Y(collarY - 1), look.inner.base);
  }
  if (o === 'female_coat_scarf') {
    for (let r = 26; r <= 29; r += 1) for (let x = 28; x <= 35; x += 1) setC(b, x, Y(r), r === 26 ? look.inner.hi : look.inner.base);
  }
  const hem = male ? maleHem(o) : femaleCut(o).topHem;
  const seamFrom = male ? 30 : 31;
  if (!team) for (let r = seamFrom; r <= hem; r += 1) setC(b, 32, Y(r), top.sh);
  if (team) {
    for (let x = male ? 24 : 26; x <= (male ? 39 : 37); x += 1) setC(b, x, Y(male ? 30 : 31), look.trim.base);
  }
  if (o === 'female_trench') {
    for (let x = 26; x <= 37; x += 1) setC(b, x, Y(35), top.deep);
  }
  if (o === 'female_champ_trench') {
    // storm cape, belt and the vent
    setC(b, 32, Y(31), top.base);
    for (let x = 26; x <= 37; x += 1) setC(b, x, Y(32), top.sh);
    for (let x = 27; x <= 36; x += 1) {
      setC(b, x, Y(35), top.deep);
      setC(b, x, Y(36), top.sh);
    }
    for (let r = 41; r <= hem; r += 1) setC(b, 32, Y(r), top.deep);
    setC(b, 24, Y(29), look.accent.base);
    setC(b, 39, Y(29), look.accent.base);
  }
  if (o === 'champ_trench') for (let x = 25; x <= 38; x += 1) setC(b, x, Y(37), top.deep);
  if (o === 'gold_lapel_suit' || o === 'female_gold_lapel_suit') for (let x = x0; x <= x1; x += 1) setC(b, x, Y(collarY), look.accent.base);
  if (o === 'heritage_scarf_coat' || o === 'female_heritage_scarf_coat') {
    for (let r = 26; r <= 29; r += 1) for (let x = 28; x <= 35; x += 1) setC(b, x, Y(r), r === 28 ? look.accent.base : r === 26 ? look.inner.hi : look.inner.base);
    // the other end of the scarf over the shoulder; hers stops where long hair still covers it
    const end = male ? 38 : 36;
    for (let r = 30; r <= end; r += 1) {
      const band = r % 4 < 2 ? look.accent : look.inner;
      for (let x = 34; x <= 36; x += 1) setC(b, x, Y(r), r === end || x === 36 ? band.sh : band.base);
    }
  }
  if (o === 'vintage_cardigan' || o === 'female_vintage_cardigan') {
    // leather patches on the elbows
    for (const x of male ? [21, 22] : [22, 23]) {
      for (let r = 34; r <= 36; r += 1) {
        setC(b, x, Y(r), look.accent.sh);
        setC(b, 63 - x, Y(r), look.accent.sh);
      }
    }
  }
  if (o === 'puffer_jacket' || o === 'female_puffer') {
    for (const r of male ? [31, 35, 39] : [31, 34, 37]) {
      for (let x = 24; x <= 39; x += 1) if (b.kindAt(x, Y(r)) === K_CLOTH && x !== 32) setC(b, x, Y(r), top.sh);
    }
  }
  if (o === 'sweater_vest') {
    for (let r = 28; r <= 40; r += 1) for (let x = 25; x <= 38; x += 1) setC(b, x, Y(r), x === 25 ? top.hi : x >= 37 ? top.sh : top.base);
  }
  if (male && (o === 'classic_suit' || o === 'tuxedo' || o === 'gold_lapel_suit' || LONG_COATS.has(o))) {
    setC(b, 32, Y(hem), top.deep);
    setC(b, 32, Y(hem - 1), top.deep);
  }
}

function paintFrontOrBack(
  b: Buf,
  look: Look,
  view: 'front' | 'back',
  frame: number,
  expr: ManagerRigExpression,
  accent: ManagerRigFaceAccent,
  armPose: ManagerRigArmPose,
): void {
  const f = FRONT_WALK[frame];
  const male = look.gender === 'male';
  const metrics = MANAGER_BODY_METRICS[look.gender];
  const back = view === 'back';
  const hx = 22;
  const slump = expr === 'dejected' ? 1 : 0;
  const hy = metrics.headY + f.bob + slump;
  const sway = back ? -FRONT_SWAY[frame] : FRONT_SWAY[frame];

  // long hair hangs behind the shoulders
  if (!back) {
    for (const layer of HAIR_DEFS[look.hairStyle].front.behind ?? []) paintHairLayer(b, look, layer, hx, hy, sway);
  }
  paintLegsFront(b, look, f, back);
  if (!male) paintSkirtFront(b, look, f.bob, back);

  // torso
  if (male) {
    const o = look.outfit;
    const puff = o === 'puffer_jacket' ? 1 : 0;
    const t = new Mask();
    t.span(26 + f.bob, 27, 36);
    t.span(27 + f.bob, 23 - puff, 40 + puff);
    t.span(28 + f.bob, 21 - puff, 42 + puff);
    for (let r = 29; r <= 36; r += 1) t.span(r + f.bob, 24 - puff, 39 + puff);
    const hem = maleHem(o);
    for (let r = 37; r <= hem; r += 1) {
      let x0 = 25 - puff;
      let x1 = 38 + puff;
      if (LONG_COATS.has(o) && r >= 44) {
        x0 = r >= 47 ? 23 : 24;
        x1 = r >= 47 ? 40 : 39;
      }
      t.span(r + f.bob, x0, x1);
    }
    paintMask(b, t, o === 'sweater_vest' ? look.inner : look.top, K_CLOTH, { hiCols: 1, shCols: 2, shBottom: true });
  } else {
    paintMask(b, femaleTorsoMask(look, f.bob), look.top, K_CLOTH, { hiCols: 1, shCols: 2, shBottom: true });
  }

  const posed = !back && armPose !== 'walk';
  if (!posed) {
    paintWalkArmFront(b, look, -1, back ? f.swingR : f.swingL, f.bob);
    paintWalkArmFront(b, look, 1, back ? f.swingL : f.swingR, f.bob);
  } else if (armPose === 'fist_pump' || armPose === 'arms_crossed' || armPose === 'hands_up') {
    paintPoseArms(b, look, armPose, f.bob, hy);
  }
  paintNeckFront(b, look, f.bob, hy);
  if (!male) paintFemaleFigureShade(b, look, f.bob, back);
  if (back) paintBackDetails(b, look, f.bob);
  else if (male) paintMaleFrontDetails(b, look, f.bob);
  else paintFemaleFrontDetails(b, look, f.bob);
  // v14.0 trophy wear folds the arms over the scarf end and the lapels
  if (posed && armPose === 'arms_crossed' && TROPHY_WEAR.has(look.outfit)) paintPoseArms(b, look, armPose, f.bob, hy);

  paintHead(b, look, view, hx, hy, expr, accent, sway);
  if (posed && (armPose === 'arms_up' || armPose === 'hands_on_head')) paintPoseArms(b, look, armPose, f.bob, hy);
}

// ----------------------------------------------------------------------------
// Side body (3/4, facing right)
// ----------------------------------------------------------------------------

function paintSideLeg(
  b: Buf,
  hip: Pt,
  leg: SideLeg,
  w: number,
  ramp: Ramp,
  kind: number,
  topY: number,
): Pt {
  const sole = MANAGER_RIG_FOOT_Y;
  const ankle: Pt = { x: hip.x + leg.dx, y: sole - 4 - leg.lift };
  const knee: Pt = { x: (hip.x + ankle.x) / 2 + leg.knee, y: (hip.y + ankle.y) / 2 };
  const m = new Mask();
  legRows(m, { x: hip.x, y: topY }, { x: hip.x, y: hip.y }, w, w);
  legRows(m, hip, knee, w, w);
  legRows(m, knee, ankle, w, w - 1);
  paintMask(b, m, ramp, kind, { hiCols: 1, shCols: 1 });
  return ankle;
}

function paintSide(
  b: Buf,
  look: Look,
  frame: number,
  expr: ManagerRigExpression,
  accent: ManagerRigFaceAccent,
): void {
  const f = SIDE_WALK[frame];
  const male = look.gender === 'male';
  const o = look.outfit;
  const metrics = MANAGER_BODY_METRICS[look.gender];
  const kind = shoeKind(o);
  const hx = 22;
  const slump = expr === 'dejected' ? 1 : 0;
  const hy = metrics.headY + f.bob + slump;
  const sway = SIDE_SWAY[frame];
  const Y = (r: number) => r + f.bob;
  const sleeve = sleeveRamp(look);

  // far arm swings behind the torso
  {
    const sh: Pt = { x: male ? 35 : 34, y: Y(male ? 29 : 30) };
    const hand: Pt = { x: sh.x + f.handFar, y: Y(male ? 40 : 38) };
    const m = new Mask();
    strokeMask(m, [sh, { x: sh.x + f.handFar * 0.4, y: Y(male ? 35 : 34) }, hand], male ? 4 : 3);
    paintMask(b, m, darker(sleeve), K_CLOTH, { hiCols: 0, shCols: 1 });
    const hm = new Mask();
    hm.rect(Math.round(hand.x) - 1, Math.round(hand.y) + 1, male ? 3 : 2, 2);
    paintMask(b, hm, darker(look.skin), K_BODY_SKIN, { hiCols: 0, shCols: 1 });
  }

  // legs
  const cut = male ? null : femaleCut(o);
  const skirt = cut !== null && cut.skirtHem !== null;
  const legW = male ? 5 : skirt ? 3 : 4;
  const hipY = Y(male ? 45 : skirt ? 44 : 42);
  const legTop = Y(male ? 42 : skirt ? (cut?.skirtHem ?? 44) - 2 : 39);
  const tights = tightsRamp(look);
  const legRamp = male || !skirt ? look.bottom : (tights ?? look.skin);
  const legKind = male || !skirt || tights ? K_CLOTH : K_BODY_SKIN;
  const farAnkle = paintSideLeg(b, { x: male ? 34 : 33, y: hipY }, f.far, legW, darker(legRamp), legKind, legTop);
  paintShoeSide(b, look, kind, Math.round(farAnkle.x), MANAGER_RIG_FOOT_Y - f.far.lift, true, f.far.lift === 2 && f.far.knee < 0);
  const nearAnkle = paintSideLeg(b, { x: 31, y: hipY }, f.near, legW, legRamp, legKind, legTop);
  paintShoeSide(b, look, kind, Math.round(nearAnkle.x), MANAGER_RIG_FOOT_Y - f.near.lift, false, f.near.lift === 2 && f.near.knee < 0);
  if (male && MANAGER_TEAM_WEAR.has(o)) {
    for (let y = hipY; y <= Math.round(nearAnkle.y) - 1; y += 1) {
      const t = (y - hipY) / Math.max(1, nearAnkle.y - hipY);
      const cx = Math.round(31 + f.near.dx * t + f.near.knee * (t < 0.5 ? t * 2 : 2 - t * 2));
      b.set(cx - 2, y, look.trim.base, K_CLOTH);
    }
  }

  // skirt / coat tail
  if (skirt && cut && cut.skirtHem !== null && cut.skirtHem > cut.topHem) {
    const m = new Mask();
    for (let r = cut.topHem + 1; r <= cut.skirtHem; r += 1) {
      const t = r - cut.topHem;
      const flare = o === 'female_blazer' ? 0 : t >= 7 ? 2 : t >= 4 ? 1 : 0;
      m.span(Y(r), 27 - flare, 37 + flare);
    }
    paintMask(b, m, look.bottom, K_CLOTH, { hiCols: 1, shCols: 1, shBottom: true });
  }

  // torso
  const t = new Mask();
  if (male) {
    const puff = o === 'puffer_jacket' ? 1 : 0;
    t.span(Y(26), 28, 36);
    t.span(Y(27), 26 - puff, 38 + puff);
    for (let r = 28; r <= 36; r += 1) t.span(Y(r), 25 - puff, 38 + puff);
    const hem = maleHem(o);
    for (let r = 37; r <= hem; r += 1) t.span(Y(r), LONG_COATS.has(o) && r >= 44 ? 24 : 26 - puff, LONG_COATS.has(o) && r >= 44 ? 39 : 38 + puff);
    // hips under a short jacket
    for (let r = hem + 1; r <= 44; r += 1) t.span(Y(r), 27, 37);
  } else if (cut) {
    const puff = o === 'female_puffer' ? 1 : 0;
    // v12.73 an S-curve profile: the bust forward, the small of the back in, the hips back out
    t.span(Y(28), 28, 35);
    t.span(Y(29), 27 - puff, 36 + puff);
    for (let r = 30; r <= 31; r += 1) t.span(Y(r), 27 - puff, 38 + puff);
    t.span(Y(32), 27 - puff, 37 + puff);
    t.span(Y(33), 28 - puff, 36 + puff);
    for (let r = 34; r <= 35; r += 1) t.span(Y(r), 28 - puff, 35 + puff);
    t.span(Y(36), 27 - puff, 35 + puff);
    for (let r = 37; r <= cut.topHem; r += 1) {
      const coat = LONG_COATS.has(o) && r >= 41;
      const pep = o === 'female_blazer' && r >= 38;
      const flare = o === 'female_champ_trench' && r >= 40 ? (r >= 43 ? 2 : 1) : 0;
      if (flare > 0) t.span(Y(r), 26 - flare, 37 + flare);
      else t.span(Y(r), coat ? 25 : pep ? 26 : 26 - puff, coat ? 38 : pep ? 37 : 36 + puff);
    }
  }
  paintMask(b, t, o === 'sweater_vest' ? look.inner : look.top, K_CLOTH, { hiCols: 1, shCols: 2, shBottom: true });
  if (male) {
    const hem = maleHem(o);
    const pants = new Mask();
    for (let r = hem + 1; r <= 44; r += 1) pants.span(Y(r), 27, 37);
    paintMask(b, pants, look.bottom, K_CLOTH, { hiCols: 1, shCols: 1 });
  } else if (cut && cut.skirtHem === null) {
    const pants = new Mask();
    for (let r = cut.topHem + 1; r <= 41; r += 1) pants.span(Y(r), 28, 36);
    paintMask(b, pants, look.bottom, K_CLOTH, { hiCols: 1, shCols: 1 });
  }
  paintSideDetails(b, look, f.bob);

  // neck + head
  const nx0 = male ? 29 : 30;
  const nx1 = male ? 34 : 33;
  const chin = hy + HEAD_H - 1;
  for (let y = chin - 2; y <= Y(male ? 27 : 28); y += 1) {
    for (let x = nx0; x <= nx1; x += 1) {
      if (b.kindAt(x, y) === K_CLOTH && y >= Y(male ? 26 : 27)) continue;
      b.set(x, y, y <= chin + 1 ? look.skin.sh : x === nx0 ? look.skin.sh : look.skin.base, K_BODY_SKIN);
    }
  }
  for (const layer of HAIR_DEFS[look.hairStyle].side.behind ?? []) {
    paintHairLayer(b, look, roundSideHairLayer(layer, true), hx, hy, sway);
  }
  paintHead(b, look, 'side', hx, hy, expr, accent, sway);

  // near arm in front of the body
  {
    const sh: Pt = { x: 30, y: Y(male ? 29 : 30) };
    const hand: Pt = { x: sh.x + f.handNear, y: Y(male ? 40 : 38) };
    const elbow: Pt = { x: sh.x + f.handNear * 0.45 - 0.5, y: Y(male ? 35 : 34) };
    const shortEnd = sleeveEnd(o);
    const m = new Mask();
    const fore = new Mask();
    if (shortEnd !== null) {
      strokeMask(m, [sh, { x: (sh.x + elbow.x) / 2, y: sh.y + shortEnd - 1 }], male ? 4 : 3);
      strokeMask(fore, [{ x: (sh.x + elbow.x) / 2, y: sh.y + shortEnd }, elbow, hand], male ? 3 : 2);
    } else {
      strokeMask(m, [sh, elbow, hand], male ? 4 : 3);
    }
    paintMask(b, fore, look.skin, K_BODY_SKIN, { hiCols: 1, shCols: 1 });
    paintMask(b, m, sleeve, K_CLOTH, { hiCols: 1, shCols: 1, hiTop: true });
    if (o === 'vintage_cardigan' || o === 'female_vintage_cardigan') {
      const px = Math.round(elbow.x) - 1;
      for (let r = 34; r <= 36; r += 1) for (const x of [px, px + 1]) if (m.has(x, Y(r))) setC(b, x, Y(r), look.accent.sh);
    }
    if (MANAGER_TEAM_WEAR.has(o) && shortEnd === null) {
      for (let y = Math.round(sh.y) + 1; y < Math.round(hand.y) - 1; y += 1) {
        for (let x = 0; x < N; x += 1) {
          if (m.has(x, y) && !m.has(x - 1, y)) {
            b.set(x, y, look.trim.base, K_CLOTH);
            break;
          }
        }
      }
    }
    const hm = new Mask();
    hm.rect(Math.round(hand.x) - 1, Math.round(hand.y) + 1, male ? 3 : 2, 3);
    paintMask(b, hm, look.skin, K_BODY_SKIN, { hiCols: 1, shCols: 1 });
  }
}

function paintClubScarfSide(b: Buf, look: Look, y0: number): void {
  const { inner, accent } = look;
  for (let r = 26; r <= 29; r += 1) for (let x = 29; x <= 36; x += 1) setC(b, x, y0 + r, r === 28 ? accent.base : r === 26 ? inner.hi : inner.base);
  for (let r = 30; r <= 38; r += 1) {
    const band = r % 4 < 2 ? accent : inner;
    setC(b, 35, y0 + r, band.base);
    setC(b, 36, y0 + r, band.sh);
  }
}

function paintSideDetails(b: Buf, look: Look, bob: number): void {
  const o = look.outfit;
  const top = look.top;
  const inner = look.inner;
  const Y = (r: number) => r + bob;
  const male = look.gender === 'male';
  if (male) {
    if (o === 'sweater_vest') {
      // knit vest over the shirt: everything behind the V opening
      const vee = [35, 35, 36, 36, 36, 37, 37];
      for (let r = 28; r <= 40; r += 1) {
        const xEnd = r <= 33 ? vee[r - 27] - 1 : 38;
        for (let x = 25; x <= xEnd; x += 1) {
          if (b.kindAt(x, Y(r)) !== K_CLOTH) continue;
          setC(b, x, Y(r), x <= 26 ? top.hi : x >= xEnd - 1 ? top.sh : top.base);
        }
      }
      for (const [x, r] of [[30, 34], [29, 35], [31, 35], [30, 36]] as const) setC(b, x, Y(r), top.hi);
    }
    if (o === 'classic_suit' || o === 'tuxedo' || o === 'sweater_vest' || o === 'gold_lapel_suit') {
      const tie = o === 'gold_lapel_suit' ? top : look.accent;
      for (const [r, x0] of [[27, 35], [28, 35], [29, 36], [30, 36], [31, 36], [32, 37], [33, 37]] as const) {
        for (let x: number = x0; x <= 38; x += 1) setC(b, x, Y(r), x === 38 ? inner.sh : inner.base);
        if (o !== 'sweater_vest') setC(b, x0 - 1, Y(r), o === 'tuxedo' ? mixManagerHex(top.base, '#7a8499', 0.42) : o === 'gold_lapel_suit' ? look.accent.base : top.hi);
      }
      if (o === 'tuxedo') {
        setC(b, 37, Y(27), '#0b0d13');
        setC(b, 38, Y(27), '#0b0d13');
        setC(b, 38, Y(28), '#0b0d13');
      } else {
        for (let r = 27; r <= 34; r += 1) setC(b, 38, Y(r), r === 27 ? tie.deep : tie.base);
        setC(b, 37, Y(28), tie.hi);
      }
      if (o !== 'sweater_vest') {
        setC(b, 37, Y(36), top.deep);
        setC(b, 37, Y(39), top.deep);
        setC(b, 34, Y(30), look.trim.base);
      } else {
        for (let x = 26; x <= 38; x += 2) setC(b, x, Y(40), top.sh);
      }
    } else if (o === 'vintage_cardigan') {
      for (const [r, x0] of [[27, 35], [28, 35], [29, 36], [30, 36], [31, 36], [32, 37], [33, 37]] as const) {
        for (let x: number = x0; x <= 38; x += 1) setC(b, x, Y(r), x === 38 ? inner.sh : inner.base);
        setC(b, x0 - 1, Y(r), top.hi);
        setC(b, x0 - 2, Y(r), top.hi);
      }
      for (const r of [35, 38]) setC(b, 37, Y(r), look.accent.base);
      for (let x = 26; x <= 38; x += 2) setC(b, x, Y(41), top.deep);
    } else if (LONG_COATS.has(o)) {
      for (let r = 26; r <= 28; r += 1) for (let x = 31; x <= 36; x += 1) setC(b, x, Y(r), r === 26 ? inner.hi : inner.base);
      for (let r = 29; r <= 33; r += 1) setC(b, 35 + (r > 31 ? 1 : 0), Y(r), top.hi);
      for (const r of [35, 39, 43]) {
        setC(b, 37, Y(r), o === 'heritage_scarf_coat' ? top.deep : look.accent.base);
        if (o !== 'heritage_scarf_coat') setC(b, 33, Y(r), look.accent.base);
      }
      if (o === 'champ_trench') {
        for (let x = 26; x <= 38; x += 1) setC(b, x, Y(37), top.deep);
        setC(b, 37, Y(37), look.accent.hi);
      }
      if (o === 'heritage_scarf_coat') paintClubScarfSide(b, look, Y(0));
    } else if (o === 'team_tracksuit' || o === 'team_polo') {
      for (let x = 30; x <= 37; x += 1) setC(b, x, Y(26), look.trim.base);
      if (o === 'team_tracksuit') for (let r = 27; r <= 41; r += 1) setC(b, 37, Y(r), look.trim.hi);
      setC(b, 34, Y(30), look.trim.base);
      setC(b, 35, Y(30), look.trim.hi);
    } else if (o === 'casual_shirt') {
      setC(b, 36, Y(27), look.skin.base);
      setC(b, 37, Y(27), look.skin.base);
      setC(b, 37, Y(28), look.skin.sh);
      for (let r = 29; r <= 39; r += 1) setC(b, 37, Y(r), top.sh);
      for (let x = 26; x <= 38; x += 1) setC(b, x, Y(41), '#3b2a20');
      setC(b, 37, Y(41), '#e0b54a');
    } else if (o === 'puffer_jacket') {
      for (const r of [31, 35, 39]) for (let x = 25; x <= 38; x += 1) setC(b, x, Y(r), top.sh);
      for (let r = 25; r <= 27; r += 1) for (let x = 30; x <= 37; x += 1) setC(b, x, Y(r), r === 25 ? top.hi : top.base);
    } else if (o === 'leather_jacket') {
      for (let r = 27; r <= 30; r += 1) setC(b, 36, Y(r), top.hi);
      for (let r = 31; r <= 42; r += 1) setC(b, 37, Y(r), r % 2 === 0 ? '#9aa3b5' : '#5b6477');
      setC(b, 27, Y(31), top.hi);
      setC(b, 27, Y(32), top.hi);
      setC(b, 28, Y(33), top.hi);
    }
    return;
  }
  const cut = femaleCut(o);
  if (o === 'female_blazer' || o === 'female_gold_lapel_suit') {
    for (const [r, x0] of [[28, 33], [29, 34], [30, 35], [31, 35], [32, 36]] as const) {
      for (let x = x0; x <= 36; x += 1) setC(b, x, Y(r), inner.base);
      setC(b, x0 - 1, Y(r), o === 'female_blazer' ? top.hi : look.accent.base);
    }
    setC(b, 35, Y(35), '#f0c75e');
    setC(b, 33, Y(31), look.accent.base);
  } else if (o === 'female_champ_trench') {
    for (let r = 28; r <= 31; r += 1) setC(b, 34 + (r > 29 ? 1 : 0), Y(r), top.hi);
    for (let x = 33; x <= 37; x += 1) setC(b, x, Y(32), top.deep);
    for (let x = 27; x <= 36; x += 1) {
      setC(b, x, Y(35), top.deep);
      setC(b, x, Y(36), top.sh);
    }
    setC(b, 35, Y(35), look.accent.hi);
    setC(b, 35, Y(36), look.accent.sh);
    for (const r of [39, 42]) {
      setC(b, 36, Y(r), look.accent.base);
      setC(b, 36, Y(r + 1), look.accent.deep);
    }
  } else if (o === 'female_trench') {
    for (let x = 27; x <= 36; x += 1) setC(b, x, Y(35), top.deep);
    setC(b, 35, Y(35), '#d8b46a');
    for (let r = 28; r <= 31; r += 1) setC(b, 34 + (r > 29 ? 1 : 0), Y(r), top.hi);
    for (const r of [32, 39, 43]) setC(b, 35, Y(r), look.accent.base);
  } else if (o === 'female_tracksuit' || o === 'female_team_polo') {
    for (let x = 30; x <= 36; x += 1) setC(b, x, Y(27), look.trim.base);
    if (o === 'female_tracksuit') for (let r = 28; r <= cut.topHem; r += 1) setC(b, 36, Y(r), look.trim.hi);
    setC(b, 33, Y(31), look.trim.base);
  } else if (o === 'female_knit_skirt') {
    for (let r = 30; r <= 36; r += 1) for (let x = 29; x <= 35; x += 3) setC(b, x, Y(r), top.sh);
    for (let x = 31; x <= 35; x += 1) setC(b, x, Y(28), inner.base);
    setC(b, 35, Y(29), look.accent.base);
  } else if (o === 'female_heritage_scarf_coat') {
    for (const r of [38, 43]) setC(b, 35, Y(r), top.deep);
    paintClubScarfSide(b, look, Y(0));
  } else if (o === 'female_coat_scarf') {
    for (let r = 26; r <= 29; r += 1) for (let x = 29; x <= 36; x += 1) setC(b, x, Y(r), r === 26 ? inner.hi : inner.base);
    for (let r = 30; r <= 38; r += 1) {
      setC(b, 35, Y(r), inner.base);
      setC(b, 36, Y(r), inner.sh);
    }
  } else if (o === 'female_puffer') {
    for (const r of [31, 34, 37]) for (let x = 26; x <= 37; x += 1) if (b.kindAt(x, Y(r)) === K_CLOTH) setC(b, x, Y(r), top.sh);
    for (let r = 26; r <= 28; r += 1) for (let x = 30; x <= 36; x += 1) setC(b, x, Y(r), r === 26 ? top.hi : top.base);
  } else if (o === 'female_vintage_cardigan') {
    for (const [r, x0] of [[28, 33], [29, 34], [30, 35], [31, 35], [32, 36]] as const) {
      for (let x = x0; x <= 36; x += 1) setC(b, x, Y(r), inner.base);
      setC(b, x0 - 1, Y(r), top.hi);
      setC(b, x0 - 2, Y(r), top.hi);
    }
    for (const r of [35, 38]) setC(b, 34, Y(r), look.accent.base);
    for (let x = 26; x <= 36; x += 2) setC(b, x, Y(40), top.deep);
  } else if (o === 'female_cardigan') {
    for (let r = 28; r <= 39; r += 1) {
      setC(b, 35, Y(r), inner.base);
      setC(b, 36, Y(r), inner.sh);
      setC(b, 34, Y(r), top.hi);
    }
    for (const r of [31, 34, 37]) setC(b, 34, Y(r), look.accent.base);
  }
}

// ----------------------------------------------------------------------------
// Bake
// ----------------------------------------------------------------------------

const DEFAULT_ARMS: Readonly<Record<ManagerRigExpression, ManagerRigArmPose>> = {
  default: 'walk',
  celebrate: 'arms_up',
  shocked: 'hands_up',
  dejected: 'hands_on_head',
};

function keepLargestComponent(b: Buf): void {
  const label = new Int32Array(N * N).fill(-1);
  let best = -1;
  let bestSize = 0;
  let next = 0;
  const stack: number[] = [];
  for (let i = 0; i < N * N; i += 1) {
    if (!b.col[i] || label[i] >= 0) continue;
    let size = 0;
    stack.push(i);
    label[i] = next;
    while (stack.length > 0) {
      const p = stack.pop() as number;
      size += 1;
      const x = p % N;
      const y = (p - x) / N;
      const nb = [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, y > 0 ? p - N : -1, y < N - 1 ? p + N : -1];
      for (const q of nb) {
        if (q < 0 || !b.col[q] || label[q] >= 0) continue;
        label[q] = next;
        stack.push(q);
      }
    }
    if (size > bestSize) {
      bestSize = size;
      best = next;
    }
    next += 1;
  }
  if (next <= 1) return;
  for (let i = 0; i < N * N; i += 1) {
    if (b.col[i] && label[i] !== best) {
      b.col[i] = null;
      b.kind[i] = K_NONE;
    }
  }
}

/**
 * One 64x64 manager cell: front / back / side (facing right; the left walk mirrors it), walk frame
 * 0..3 (0 doubles as the standing pose), an expression and, in front view, an arm pose. Feet stand
 * on row 58 like the pitch-rig players and the figure closes with one 1px outline.
 */
export function bakeManagerFrameGrid(
  app: ManagerRigSource,
  view: ManagerRigView,
  frameIdx: number,
  expression: ManagerRigExpression = 'default',
  options: ManagerRigOptions = {},
): PixelGrid {
  const look = resolveLook(app);
  const frame = ((Math.floor(frameIdx) % MANAGER_RIG_WALK_FRAMES) + MANAGER_RIG_WALK_FRAMES) % MANAGER_RIG_WALK_FRAMES;
  const accent = options.accent ?? 'none';
  const b = new Buf();
  if (view === 'side') {
    paintSide(b, look, frame, expression, accent);
  } else {
    const armPose = view === 'front' ? (options.armPose ?? DEFAULT_ARMS[expression]) : 'walk';
    paintFrontOrBack(b, look, view, frame, expression, accent, armPose);
  }
  // keep the outline off the cell edge
  for (let i = 0; i < N; i += 1) {
    for (const idx of [i, (N - 1) * N + i, i * N, i * N + N - 1]) {
      b.col[idx] = null;
      b.kind[idx] = K_NONE;
    }
  }
  keepLargestComponent(b);
  const g = new PixelGrid(N, N);
  for (let i = 0; i < N * N; i += 1) {
    const c = b.col[i];
    if (c) g.set(i % N, Math.floor(i / N), c);
  }
  g.applyOuterOutline(MANAGER_RIG_OUTLINE);
  return g;
}

/** Hi-res avatar portrait input: the same rig, front view, with a pose for the arms. */
export interface ManagerRigPortraitInput {
  readonly source: ManagerRigSource;
  readonly expression: ManagerRigExpression;
  readonly armPose?: ManagerRigArmPose;
  readonly accent?: ManagerRigFaceAccent;
}

export function bakeManagerPortraitGrid(input: ManagerRigPortraitInput): PixelGrid {
  return bakeManagerFrameGrid(input.source, 'front', 0, input.expression, {
    armPose: input.armPose,
    accent: input.accent,
  });
}
