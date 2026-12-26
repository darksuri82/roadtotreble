import type { PlayerBeardStyleId } from '../types/appearance';
import type {
  ManagerAvatarConfig,
  ManagerGenderId,
  ManagerHairStyleId,
  ManagerOutfitId,
} from '../types/game';
import { FIGURE_CENTER, FIGURE_FOOT, limb, paintFigure } from './managerFigurePainter';
import type { FigureHead, FigurePart, Paint, Point } from './managerFigurePainter';
import { drawManagerFace } from './managerFace';
import { readManagerHead } from './managerHeroHeadArt';
import { cutOf, legRadius } from './managerWardrobe';
import type { ShoeKind, WardrobeRamps } from './managerWardrobe';
import { clothRamp, hairRamp, HERO_ART_SCALE, HERO_CELL, HERO_LINE, luminance, mix, rgb, skinRamp } from './pitchHeroSpriteRig';
import type { HeroRamp } from './pitchHeroSpriteRig';
import { HERO_HEAD_H, HERO_HEAD_W } from './pitchHeroHeadArt';
import { PixelGrid } from './pixelGrid';

// ============================================================================
// v15.3 the head coaches in the players' hand: the same 96px cell, light, tones and heads
// ----------------------------------------------------------------------------
// He is a retired athlete (wide shoulders, a deep chest, a narrow waist), she is slim and upright; both come
// in front, back and side (facing right) views with 4 walk frames, 4 expressions, arm poses and face overlays
// for the portraits. The painting is `managerFigurePainter`, the clothes `managerWardrobe`, the faces
// `managerFace`. No DOM: everything lands in a PixelGrid.
// ============================================================================

export const MANAGER_RIG_CELL = HERO_CELL;
export const MANAGER_RIG_CENTER_X = FIGURE_CENTER;
/** The sole row; its outline is the row below. */
export const MANAGER_RIG_FOOT_Y = FIGURE_FOOT;
/** Screen dots per art pixel: a coach is drawn half as fine again as the 64px scenes round him. */
export const MANAGER_RIG_DOT = 1 / HERO_ART_SCALE;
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
/** The far arm of a manager seen from the side: pointing at someone, held out with the palm up, or given to be shaken. */
export type ManagerRigReach = 'point' | 'plead' | 'shake';
/** Small face overlays used by the avatar portraits on top of an expression. */
export type ManagerRigFaceAccent = 'none' | 'shades' | 'glare' | 'wink' | 'tears' | 'hope' | 'fury';

export interface ManagerRigOptions {
  readonly armPose?: ManagerRigArmPose;
  /** side view: what the far arm does while the near one hangs */
  readonly reach?: ManagerRigReach;
  readonly accent?: ManagerRigFaceAccent;
  readonly beard?: PlayerBeardStyleId;
  /** the colour of a pair of glasses */
  readonly glasses?: string;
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
  'female_knit_dress',
  'female_crop_denim',
  'female_halter_slacks',
  'female_tweed_set',
  'female_leather_skirt',
  'female_evening_dress',
  'female_sundress',
  'female_tank_shorts',
  'female_vneck_knit',
  'female_wrap_dress',
  'female_champ_trench',
  'female_gold_lapel_suit',
  'female_vintage_cardigan',
  'female_heritage_scarf_coat',
];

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
      return { innerMain: '#a3183a', topAccent: '#e0637e' };
    case 'female_knit_skirt':
      return { innerMain: '#ffffff', topAccent: '#b91c1c' };
    case 'female_trench':
      return { innerMain: '#27232c', topAccent: '#78522d' };
    case 'female_cardigan':
      return { innerMain: '#f8fafc', topAccent: '#fde68a' };
    case 'female_blazer':
      return { innerMain: '#23232d', topAccent: '#d8ae4c' };
    case 'female_sundress':
      return { innerMain: '#fdf8ee', topAccent: '#f0b64a' };
    case 'female_tank_shorts':
      return { innerMain: '#f8fafc', topAccent: '#2c3f66' };
    case 'female_tweed_set':
      return { innerMain: '#fbf4ee', topAccent: '#2b2531' };
    case 'female_vneck_knit':
    case 'female_wrap_dress':
    case 'female_halter_slacks':
    case 'female_leather_skirt':
    case 'female_evening_dress':
      return { innerMain: '#f8fafc', topAccent: '#d8ae4c' };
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
// Colours
// ----------------------------------------------------------------------------

interface Look {
  readonly ramps: WardrobeRamps;
  readonly hair: HeroRamp;
  readonly heads: Map<string, Omit<FigureHead, 'at'>>;
}

/** Black and navy cloth: its own highlight carries the light, so the cut stays readable. */
function darkCloth(base: string, light: string): HeroRamp {
  const [b, h] = [rgb(base), rgb(light)];
  return [mix(b, HERO_LINE, 0.8), mix(b, HERO_LINE, 0.38), mix(b, h, 0.14), mix(b, h, 0.46), mix(h, 0xffffff, 0.14)];
}

const cloth = (hex: string, light?: string): HeroRamp => {
  const c = rgb(hex);
  if (luminance(c) < 0.2) return darkCloth(hex, light ?? mixManagerHex(hex, '#8fa0c4', 0.34));
  // sand and cream shade warm (the white of a shirt shades blue)
  if (luminance(c) > 0.7 && (c >> 16) - (c & 255) > 20) return [mix(c, HERO_LINE, 0.76), mix(c, 0x4a2f1c, 0.52), mix(c, 0x8a6238, 0.34), c, mix(c, 0xffffff, 0.42)];
  return clothRamp(c);
};

const LOOKS = new Map<string, Look>();
const LOOKS_MAX = 64;

function lookOf(src: ManagerRigSource): Look {
  const a = src.avatarConfig;
  const key = [
    a.gender, a.hairStyle, a.outfit, src.clubPrimary, src.clubSecondary, src.skinBase, src.skinShadow, src.hairBase, src.hairShadow,
    src.topMain, src.topHighlight, src.topAccent, src.innerMain, src.bottomMain, src.shoeMain,
  ].join('|');
  const kept = LOOKS.get(key);
  if (kept) return kept;
  const ramps: WardrobeRamps = {
    skin: skinRamp({ hi: src.skinHighlight, base: src.skinBase, sh: src.skinShadow, deep: mixManagerHex(src.skinShadow, '#4a1a2c', 0.42) }),
    top: cloth(src.topMain, src.topHighlight),
    inner: cloth(src.innerMain),
    accent: cloth(src.topAccent),
    bottom: cloth(src.bottomMain),
    shoe: cloth(src.shoeMain, mixManagerHex(src.shoeMain, '#c9b09c', 0.4)),
    kit: cloth(src.clubPrimary),
    trim: cloth(src.clubSecondary),
    white: clothRamp(0xf6f8fb),
    ink: darkCloth('#14161f', '#4a5268'),
    gold: clothRamp(0xe0b040),
    silver: clothRamp(0xaab4c6),
    tights: darkCloth('#221c2a', '#5a4d66'),
  };
  const made: Look = {
    ramps,
    hair: hairRamp({ hi: src.avatarConfig.gender === 'female' ? mixManagerHex(src.hairHighlight, '#ffe2c4', 0.16) : src.hairHighlight, base: src.hairBase, sh: src.hairShadow, deep: mixManagerHex(src.hairShadow, '#140c24', 0.45) }),
    heads: new Map(),
  };
  if (LOOKS.size >= LOOKS_MAX) LOOKS.clear();
  LOOKS.set(key, made);
  return made;
}

// ----------------------------------------------------------------------------
// The head
// ----------------------------------------------------------------------------

function headOf(src: ManagerRigSource, look: Look, view: ManagerRigView, expression: ManagerRigExpression, { accent = 'none', beard = 'none', glasses }: ManagerRigOptions): Omit<FigureHead, 'at'> {
  const key = view === 'back' ? view : `${view}|${expression}|${accent}|${beard}|${glasses ?? ''}`;
  const kept = look.heads.get(key);
  if (kept) return kept;
  const S = look.ramps.skin;
  const H = look.hair;
  const [K, T] = [look.ramps.kit, look.ramps.trim];
  const ink: Readonly<Record<string, number>> = {
    a: S[3], b: mix(S[3], S[2], 0.6), c: S[2], d: S[1], e: S[0], h: S[4],
    f: mix(S[2], H[3], 0.42), g: mix(S[2], H[3], 0.66), k: mix(S[2], H[3], 0.22),
    x: K[4], y: K[3], z: K[2], w: K[1], p: T[4], q: T[3], r: T[2], s: mix(K[2], K[1], 0.7), t: mix(K[1], K[0], 0.45), v: K[0],
  };
  const cells = readManagerHead(src.avatarConfig.hairStyle, view);
  const face = view === 'back' ? null : drawManagerFace({
    female: src.avatarConfig.gender === 'female', view, expression, accent, skin: S, hair: H, blush: rgb(src.skinBlush), hairStyle: src.avatarConfig.hairStyle,
    beard, glasses: glasses ? rgb(glasses) : undefined,
  });
  const soft = view === 'side' ? (src.avatarConfig.gender === 'female' ? 0.22 : 0.38) : 0.62;
  const n = HERO_HEAD_W * HERO_HEAD_H;
  const col = new Int32Array(n).fill(-1);
  const edge = new Int32Array(n);
  for (let i = 0; i < n; i += 1) {
    const c = cells[i];
    const over = face?.over.get(i);
    if (over !== undefined) {
      col[i] = over;
      edge[i] = mix(S[0], HERO_LINE, 0.62);
    }
    if (c === '.') continue;
    const isHair = c >= '0' && c <= '5';
    if (over === undefined) col[i] = isHair ? H[c.charCodeAt(0) - 48] : ((c >= 'a' && c <= 'e') || c === 'h' ? face?.on.get(i) : undefined) ?? ink[c];
    // a soft line round a profile keeps the nose small
    edge[i] = mix(isHair ? H[0] : 'xyzwstv'.includes(c) ? K[0] : 'pqr'.includes(c) ? T[0] : S[0], HERO_LINE, (c >= 'a' && c <= 'e') || c === 'h' ? soft : 0.62);
  }
  const made = { col, edge };
  look.heads.set(key, made);
  return made;
}

// ----------------------------------------------------------------------------
// The body
// ----------------------------------------------------------------------------

interface Build {
  readonly head: number;
  readonly shoulder: Point;
  readonly elbow: Point;
  readonly hand: Point;
  readonly hip: Point;
  readonly knee: Point;
  readonly ankle: Point;
  /** bare arm radii (shoulder, elbow, wrist) and the fist */
  readonly arm: readonly [number, number, number];
  readonly fist: number;
  readonly neck: number;
}

const BUILD: Readonly<Record<ManagerGenderId, Build>> = {
  male: {
    head: 71,
    shoulder: [10.8, 52, -0.2], elbow: [12.8, 42.8, -1.2], hand: [12.8, 33.6, 1.6],
    hip: [4.1, 33.5, 0], knee: [4.4, 19.6, 0.7], ankle: [4.6, 5.4, -0.5],
    arm: [3.7, 3.1, 2.1], fist: 2.4, neck: 3.5,
  },
  female: {
    head: 69,
    shoulder: [7.2, 51.8, -0.2], elbow: [9.7, 43.8, -1.2], hand: [10.6, 35.8, 1.4],
    hip: [4, 34, -0.7], knee: [3.2, 20, 0.5], ankle: [2.9, 5.8, -0.6],
    arm: [1.9, 1.6, 1.2], fist: 1.45, neck: 2.2,
  },
};

interface Stride {
  readonly bob: number;
  /** his right and left leg: knee forward and up, ankle forward and up, how the foot tips */
  readonly right: readonly [number, number, number, number, number];
  readonly left: readonly [number, number, number, number, number];
  /** his right and left hand, forward */
  readonly hands: readonly [number, number];
}

const STILL = [0, 0, 0, 0, 0] as const;
/** Standing, right foot out, the legs passing, left foot out. */
const WALK: readonly Stride[] = [
  { bob: 0, right: STILL, left: STILL, hands: [0, 0] },
  { bob: -1, right: [5, 0.8, 7.4, 0.3, 0.1], left: [0.6, -0.6, -7, 4, -0.62], hands: [-4.4, 5] },
  { bob: 0, right: STILL, left: [5, 1.6, -1.4, 5.4, -0.4], hands: [0.5, 0.5] },
  { bob: -1, right: [0.6, -0.6, -7, 4, -0.62], left: [5, 0.8, 7.4, 0.3, 0.1], hands: [5, -4.4] },
];

/** Standing seen from the side: the far foot half a step ahead, so there are two legs to see. */
const ASIDE: Stride = { bob: 0, right: [0, 0, -1.2, 0, 0], left: [1, 0, 2, 0, 0], hands: [0, 0] };

type ArmWay = readonly [upper: Point, fore: Point];

/**
 * Which way the upper arm and the forearm run in a raised or folded arm (out from the body, up, forward).
 * Only the way: the bones keep the length they hang with, so no pose can draw a long arm.
 */
const POSED: Readonly<Record<Exclude<ManagerRigArmPose, 'walk'>, readonly [right: ArmWay, left: ArmWay]>> = {
  arms_up: [[[6.6, 7, 1.5], [1.4, 10, 0.5]], [[6.6, 7, 1.5], [1.4, 10, 0.5]]],
  fist_pump: [[[5, -6, 3.5], [0.4, 9, 3]], [[4.4, -8, -2], [-4, -7, 5]]],
  arms_crossed: [[[-1.6, -7, 6], [-10, 1.4, 1.2]], [[-1.6, -8.4, 4.6], [-10, 0.6, 1.4]]],
  hands_on_head: [[[8, 5.4, 2.4], [-4.6, 8.8, 4]], [[8, 5.4, 2.4], [-4.6, 8.8, 4]]],
  hands_up: [[[4.6, -7, 3], [1.2, 9, 3.5]], [[4.6, -7, 3], [1.2, 9, 3.5]]],
};

/** The same for an arm held out in profile. */
const REACHING: Readonly<Record<ManagerRigReach, ArmWay>> = {
  point: [[0.2, -5, 7], [-0.8, 3.4, 9]],
  plead: [[0.4, -8, 4.6], [-0.8, 3.6, 9]],
  shake: [[0.4, -8, 4.6], [-0.8, 0.8, 9]],
};

const span = (a: Point, b: Point): number => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
/** the end of a bone `len` long that runs from `at` the given way on one side of the body */
const boneEnd = (at: Point, way: Point, len: number, side: 1 | -1): Point => {
  const k = len / Math.hypot(way[0], way[1], way[2]);
  return [at[0] + side * way[0] * k, at[1] + way[1] * k, at[2] + way[2] * k];
};

const [G_LEG_FAR, G_LEG_NEAR, G_SHOE_FAR, G_SHOE_NEAR, G_NECK, G_TOP, G_SKIRT, G_COLLAR, G_SCARF, G_FORE_FAR, G_FORE_NEAR, G_INNER, G_LINING] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** A shoe under the ankle, tipped by the stride. */
function shoe(kind: ShoeKind, ankle: Point, tip: number, side: 1 | -1, slim: boolean, c: WardrobeRamps, group: number): FigurePart[] {
  // her boots stand on a block heel
  const heel = kind === 'heel' || (kind === 'boot' && slim);
  const [cos, sin] = [Math.cos(tip), Math.sin(tip)];
  const lift = heel ? 2.7 : 0;
  const at = (fwd: number, down: number, out = 0): Point => [
    ankle[0] + side * (fwd * 0.12 + out),
    ankle[1] + fwd * sin - down * cos,
    ankle[2] + fwd * cos + down * sin,
  ];
  const k = heel ? 0.66 : slim ? 0.76 : 0.94;
  const drop = tip === 0 ? Math.min(5.2, ankle[1] - 0.2) : 5.2;
  const sole = kind === 'trainer' ? c.white : c.ink;
  const upper = kind === 'trainer' ? c.white : c.shoe;
  const r0 = (kind === 'trainer' ? 2.9 : 2.6) * k;
  const r1 = (kind === 'trainer' ? 2.3 : 1.9) * k;
  const long = slim ? 4.7 : 5.5;
  const flat = drop - 0.1;
  const paint: Paint = (p) => {
    const down = flat - (p.u - ankle[1]) * -cos;
    const under = heel ? false : down < 0.5 || p.fwd < -9;
    if (under) return [sole, 0, kind === 'trainer' ? 2 : 1];
    if (kind === 'trainer' && p.t > 0.3 && p.t < 0.62 && Math.floor(p.t * 14) % 2 === 0) return [c.kit, 0];
    // the pump leaves the instep free
    if (kind === 'heel' && p.t > 0.2 && p.t < 0.6) return [c.skin, 0];
    if (kind === 'loafer' && p.t > 0.4 && p.t < 0.52) return [upper, 1];
    return [upper, 0];
  };
  const parts: FigurePart[] = [
    {
      group, k: 0.5, side, paint,
      balls: limb([at(-1.6, flat - r0 * 0.74 - lift), at(1.4, flat - r0 * 0.74 - lift * 0.7), at(long, flat - r1 * 0.74)], (t) => r0 + (r1 - r0) * t, 14),
      cut: { at: at(0, flat), n: [0, -cos, sin] },
    },
  ];
  if (heel) parts.push({ group, k: 0.2, side, paint: () => [upper, 0, 1], balls: limb([at(-2, flat - 3.4), at(-2.2, flat)], () => (kind === 'boot' ? 1.15 : 0.8), 5) });
  return parts;
}

function bodyParts(src: ManagerRigSource, look: Look, view: ManagerRigView, frame: number, arms: ManagerRigArmPose, reach?: ManagerRigReach): { readonly parts: readonly FigurePart[]; readonly head: Point } {
  const { gender = 'male', outfit } = src.avatarConfig;
  const her = gender === 'female';
  const b = BUILD[gender];
  const c = look.ramps;
  const cut = cutOf(outfit, gender, c);
  const step = view === 'side' && frame === 0 ? ASIDE : WALK[frame];
  const parts: FigurePart[] = [];
  const rise = (rows: NonNullable<FigurePart['hull']>): NonNullable<FigurePart['hull']> => (step.bob === 0 ? rows : rows.map((r) => [r[0] + step.bob, r[1], r[2], r[3]] as const));
  /** the inks are written for a body standing still */
  const still = (paint: Paint): Paint => (step.bob === 0 ? paint : (p) => paint({ ...p, u: p.u - step.bob }));
  const crease = (fold: FigurePart['fold']): FigurePart['fold'] => (fold && step.bob !== 0 ? (p) => fold({ ...p, u: p.u - step.bob }) : fold);

  // the legs: a skirt or a long coat swings with them and hides them down to its hem
  const dressed = cut.gap && cut.inner ? cut.inner.rows : cut.torso;
  const covering = cut.skirt?.rows ?? (dressed[dressed.length - 1][0] < 28 ? dressed : null);
  const hem = covering ? covering[covering.length - 1][0] + step.bob : null;
  const open = Math.abs(step.right[2] - step.left[2]) * 0.3;
  const sway = (rows: NonNullable<FigurePart['hull']>): NonNullable<FigurePart['hull']> => (open === 0 || hem === null ? rows : rows.map(([u, w, d, f]) => [u, w, d + open * Math.max(0, Math.min(1, (36 - u) / 12)), f] as const));
  for (const side of [-1, 1] as const) {
    const m = side === -1 ? step.right : step.left;
    const near = view === 'side' ? side === -1 : m[2] >= 0;
    const hip: Point = [side * b.hip[0], b.hip[1] + step.bob, b.hip[2]];
    const knee: Point = [side * b.knee[0], b.knee[1] + m[1] + step.bob * 0.5, b.knee[2] + m[0]];
    const heelUp = her && (cut.shoe === 'heel' || cut.shoe === 'boot') ? 2 : 0;
    const ankle: Point = [side * b.ankle[0], b.ankle[1] + m[3] + heelUp, b.ankle[2] + m[2]];
    // the calf swells behind the line from the knee to the heel
    const calf: Point = [knee[0] + (ankle[0] - knee[0]) * 0.36, knee[1] + (ankle[1] - knee[1]) * 0.36, knee[2] + (ankle[2] - knee[2]) * 0.36 - (her ? 0.9 : 0.6)];
    const radius = (t: number): number => legRadius(cut.leg, t);
    const bootTop = her ? 0.72 : 0.86;
    const ink: Paint = cut.shoe === 'boot' && (her || outfit === 'leather_jacket') ? (p) => (p.t > bootTop ? [c.shoe, p.t < bootTop + 0.04 ? 1 : 0] : cut.legInk(p)) : cut.legInk;
    const booted = cut.shoe === 'boot' && her;
    const group = near ? G_LEG_NEAR : G_LEG_FAR;
    parts.push({ group, k: 1, side, paint: ink, fold: cut.legFold, balls: limb([hip, knee, calf, ankle], (t) => (booted && t > bootTop ? Math.max(radius(t), 2.1) : radius(t)), 26), cut: hem === null ? undefined : { at: [0, hem + 1.4, 0], n: [0, 1, 0] }, under: true });
    parts.push(...shoe(cut.shoe, ankle, m[4], side, her, c, near ? G_SHOE_NEAR : G_SHOE_FAR));
  }
  // the seat
  if (hem === null) {
    parts.push({
      // the plain cloth of the trousers: no seam runs over it
      under: true, group: G_LEG_NEAR, k: 1.6, square: 2.3, paint: (p) => cut.legInk({ ...p, t: 0, out: 0, fwd: 9 }),
      hull: rise(her ? [[40, 5.4, 3.7, -0.3], [36, 7.3, 4.2, -0.6], [33, 7.3, 3.6, -0.6], [30, 6.2, 1.5, -0.5]] : [[38.6, 7.7, 4.6, 0], [34.5, 8, 4.9, -0.2], [31, 7.6, 4, -0.2], [28, 7, 1.8, -0.2]]),
    });
  }

  // the neck, the garment, what goes round the neck
  parts.push({ group: G_NECK, k: 0.5, paint: () => [c.skin, -1], balls: limb([[0, b.head - 17 + step.bob, view === 'side' ? -0.6 : -1], [0, b.head - 9 + step.bob, view === 'side' ? (her ? -0.7 : -0.2) : 0]], (t) => b.neck + (view === 'side' ? 0.5 * (1 - t) : 0), 8) });
  if (cut.inner) parts.push({ group: G_INNER, k: 0.6, square: cut.square, hull: rise(sway(cut.inner.rows)), paint: still(cut.inner.ink), fold: crease(cut.inner.fold) });
  const { gap } = cut;
  if (gap && view !== 'back') parts.push({ under: true, group: G_LINING, k: 0.6, square: cut.square, lining: true, hull: rise(sway(cut.torso)), paint: () => [c.top, 0, 1] });
  parts.push({ group: G_TOP, k: 1, square: cut.square, hull: rise(sway(cut.torso)), paint: still(cut.torsoInk), fold: crease(cut.torsoFold), gap: gap && ((u) => gap(u - step.bob)) });
  if (cut.skirt) parts.push({ group: G_SKIRT, k: 1, square: 2.2, hull: rise(sway(cut.skirt.rows)), paint: still(cut.skirt.ink), fold: crease(cut.skirt.fold) });
  if (cut.collar) parts.push({ group: G_COLLAR, k: 0.5, square: 2, hull: rise(cut.collar.rows), paint: still(cut.collar.ink) });
  if (cut.scarf) {
    const u = (her ? 55 : 56.4) + step.bob;
    const [w, d] = her ? [4.6, 4] : [6, 5];
    const ring: Point[] = [];
    for (let i = 0; i <= 24; i += 1) {
      const a = (i / 24) * Math.PI * 2;
      ring.push([Math.sin(a) * w, u - Math.max(0, Math.cos(a)) * 1.6, Math.cos(a) * d - 0.2]);
    }
    const s = her ? 2.6 : 3.4;
    parts.push({ group: G_SCARF, k: 0.6, side: 1, paint: cut.scarf, balls: limb(ring, () => (her ? 1.8 : 2.2), 60) });
    parts.push({ group: G_SCARF, k: 0.4, side: 1, paint: cut.scarf, balls: limb([[s * 0.7, u - 1.6, d + 0.6], [s, u - 7, her ? 5.6 : 7.4], [s + 0.3, u - 18, her ? 5.4 : 7]], (t) => (her ? 1.6 : 2) + t * 0.4, 26) });
    if (cut.scarfEnd) parts.push({ group: G_SCARF, k: 0.4, side: 1, paint: cut.scarf, balls: limb([[-s * 0.7, u - 0.6, -d - 0.8], [-s, u - 6, her ? -5.4 : -7], [-s - 0.2, u - 14, her ? -5.4 : -6.6]], (t) => (her ? 1.6 : 2) + t * 0.4, 22) });
  }

  // the arms
  const upperArm = span(b.shoulder, b.elbow);
  const foreArm = span(b.elbow, b.hand);
  for (const side of [-1, 1] as const) {
    const near = view === 'side' ? side === -1 : true;
    const swing = step.hands[side === -1 ? 0 : 1];
    const held = view === 'side' && side === 1 ? reach : undefined;
    const posed = held ? REACHING[held] : arms === 'walk' ? null : POSED[arms][side === -1 ? 0 : 1];
    const raised = posed !== null && !held && arms !== 'arms_crossed';
    // the shoulder lifts with an arm over the head
    const lift = arms === 'arms_up' || arms === 'hands_on_head' ? 1.6 : 0;
    const shoulder: Point = [side * b.shoulder[0], b.shoulder[1] + step.bob + lift, b.shoulder[2]];
    const elbow: Point = posed ? boneEnd(shoulder, posed[0], upperArm, side) : [side * (b.elbow[0] - (swing > 0 ? 0.6 : 0)), b.elbow[1] + step.bob + Math.abs(swing) * 0.08, b.elbow[2] + swing * 0.46];
    const hand: Point = posed ? boneEnd(elbow, posed[1], foreArm, side) : [side * (b.hand[0] - (swing > 0 ? 1.2 : 0)), b.hand[1] + step.bob + Math.abs(swing) * 0.22, b.hand[2] + swing * 1.06];
    const joints = [shoulder, elbow, hand];
    const curve = (r: readonly [number, number, number]) => (t: number): number => (t < 0.5 ? r[0] + (r[1] - r[0]) * t * 2 : r[1] + (r[2] - r[1]) * (t - 0.5) * 2);
    const balls = limb(joints, curve(cut.sleeve), 26);
    // the upper arm hangs from the garment, the forearm of a bent arm lies in front of it
    const split = posed ? 0.5 : 1.01;
    const upper = balls.filter(([, , t]) => t <= Math.min(cut.sleeveEnd, split));
    parts.push({ group: view === 'side' && near ? G_FORE_NEAR : G_TOP, k: 1.3, side, paint: cut.sleeveInk, fold: cut.sleeveFold, balls: upper, armpit: posed ? 0 : b.shoulder[1] - 4.5 + step.bob, overHead: raised });
    const fore = near && (view !== 'side' || side === -1) && (side === 1 || view === 'side') ? G_FORE_NEAR : G_FORE_FAR;
    const lower = balls.filter(([, , t]) => t >= split - 0.02 && t <= cut.sleeveEnd);
    if (posed && lower.length > 0) parts.push({ group: fore, k: 0.6, side, paint: cut.sleeveInk, fold: cut.sleeveFold, balls: lower, overHead: raised });
    if (cut.sleeveEnd < 1) parts.push({ group: fore, k: 0.6, side, paint: () => [c.skin, 0], balls: limb(joints, curve(b.arm), 24).filter(([, , t]) => t >= cut.sleeveEnd - 0.14), overHead: raised });
    const way = [hand[0] - elbow[0], hand[1] - elbow[1], hand[2] - elbow[2]];
    const len = Math.hypot(way[0], way[1], way[2]) || 1;
    const past = (d: number): Point => [hand[0] + (way[0] / len) * d, hand[1] + (way[1] / len) * d, hand[2] + (way[2] / len) * d];
    const open = arms === 'hands_up';
    parts.push({
      group: fore, k: 0.6, side, paint: () => [c.skin, 0], overHead: raised,
      balls: limb([past(0.8), past(open ? 4.8 : her ? 2.8 : 3.4)], (t) => b.fist * (t < 0.5 ? 0.92 + t * 0.2 : 1.02 - (t - 0.5) * (open ? 0.7 : 0.3)), 6),
    });
    if (held && held !== 'shake') {
      // the finger that points, or the open palm
      const tip = past(her ? 5 : 6);
      parts.push({ group: fore, k: 0.3, side, paint: () => [c.skin, 0], balls: limb([past(1.6), held === 'point' ? tip : [tip[0], tip[1] + 0.6, tip[2] - 1.2]], () => (held === 'point' ? (her ? 0.8 : 1) : her ? 1.05 : 1.4), 8) });
    }
  }
  return { parts, head: view === 'side' ? [0, b.head - (her ? 1 : 0) + step.bob, her ? -1.4 : -0.6] : [0, b.head + step.bob, 0.4] };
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

const hexes = new Map<number, string>();
function hexOf(c: number): string {
  let h = hexes.get(c);
  if (!h) {
    h = `#${c.toString(16).padStart(6, '0')}`;
    if (hexes.size > 4096) hexes.clear();
    hexes.set(c, h);
  }
  return h;
}

/**
 * One manager cell: front / back / side (facing right; the left walk mirrors it), walk frame 0..3 (0 doubles
 * as the standing pose), an expression and, in front view, an arm pose. The soles stand on `MANAGER_RIG_FOOT_Y`
 * like the players' and the figure closes with one line.
 */
export function bakeManagerFrameGrid(
  app: ManagerRigSource,
  view: ManagerRigView,
  frameIdx: number,
  expression: ManagerRigExpression = 'default',
  options: ManagerRigOptions = {},
): PixelGrid {
  const look = lookOf(app);
  const frame = ((Math.floor(frameIdx) % MANAGER_RIG_WALK_FRAMES) + MANAGER_RIG_WALK_FRAMES) % MANAGER_RIG_WALK_FRAMES;
  const arms = view === 'front' ? (options.armPose ?? DEFAULT_ARMS[expression]) : 'walk';
  const body = bodyParts(app, look, view, frame, arms, options.reach);
  const pixels = paintFigure(body.parts, view, { ...headOf(app, look, view, expression, options), at: body.head });
  const g = new PixelGrid(MANAGER_RIG_CELL, MANAGER_RIG_CELL);
  for (let i = 0; i < pixels.length; i += 1) {
    if (pixels[i] >= 0) g.set(i % MANAGER_RIG_CELL, Math.floor(i / MANAGER_RIG_CELL), hexOf(pixels[i]));
  }
  return g;
}

/** Where the head sits in a front cell at rest: column 17, row 20 of the face art. */
export function managerHeadJoint(gender: ManagerGenderId): { readonly x: number; readonly y: number } {
  return { x: MANAGER_RIG_CENTER_X, y: Math.round(MANAGER_RIG_FOOT_Y - BUILD[gender].head) };
}

/** Avatar portrait input: the same rig, front view, with a pose for the arms. */
export interface ManagerRigPortraitInput extends ManagerRigOptions {
  readonly source: ManagerRigSource;
  readonly expression: ManagerRigExpression;
}

export function bakeManagerPortraitGrid({ source, expression, ...options }: ManagerRigPortraitInput): PixelGrid {
  return bakeManagerFrameGrid(source, 'front', 0, expression, options);
}
