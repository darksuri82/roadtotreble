/**
 * v15.0 the match figures' painter. The skeleton (`computePoseAnchors`), the poses and every number the game
 * reads stay the ones of the 64px rig; only the picture is new. Each part of the body is a row of balls placed
 * on the 3D joints, the parts of one garment melt into each other (a shirt and its sleeves, the seat and both
 * legs of the shorts), whatever lies deeper is hidden pixel by pixel, and the lot is lit in four flat tones.
 * The head is a drawn one (`pitchHeroHeadArt`) with the face laid over it.
 *
 * The cell is 96 art pixels for the 64 of the rig, so one rig unit is 1.5 art pixels. No DOM (bake worker, tests).
 */
import { PixelGrid } from './pixelGrid';
import { HERO_HEAD_CX, HERO_HEAD_CY, HERO_HEAD_H, HERO_HEAD_W, readHeroHead } from './pitchHeroHeadArt';
import type { HeroHeadView } from './pitchHeroHeadArt';
import { computePoseAnchors, resolveSdArmbandColors, resolveSdCrestColor, resolveSdPoseLift, SD_SPRITE_CELL, SD_SPRITE_FOOT_Y } from './pitchSdSpriteRig';
import type { SdBeardStyle, SdCharacterSpec, SdEyeMood, SdFaceMood, SdLegPose, SdPose, SdPoseAnchors, SdRamp, SdScreenPoint } from './pitchSdSpriteRig';

/** Art pixels per rig unit, and the cell they make. */
export const HERO_ART_SCALE = 1.5;
export const HERO_CELL = SD_SPRITE_CELL * HERO_ART_SCALE;
const FOOT = SD_SPRITE_FOOT_Y * HERO_ART_SCALE;
const PAD = 26;
const BW = HERO_CELL + PAD * 2;
const BN = BW * BW;
const K = HERO_ART_SCALE;
const EMPTY = -1e9;

type V = readonly [number, number, number];
const v = (x: number, y: number, z: number): V => [x, y, z];
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);
const add = (a: V, b: V, s = 1): V => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const sub = (a: V, b: V): V => add(a, b, -1);
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mid = (a: V, b: V, t: number): V => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const size = (a: V): number => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V): V => {
  const l = size(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ----------------------------------------------------------------------------
// Colour: 0xRRGGBB, five tones a ramp (0 line, 1 deep, 2 shade, 3 base, 4 light)
// ----------------------------------------------------------------------------

export type HeroRamp = readonly number[];
type Ramp = HeroRamp;
export const HERO_LINE = 0x150f1a;
const LINE = HERO_LINE;

export function rgb(hex: string): number {
  const h = hex.replace('#', '');
  return Number.parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h.slice(0, 6), 16);
}

export function mix(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round(lerp((a >> s) & 255, (b >> s) & 255, t)) << s;
  return ch(16) | ch(8) | ch(0);
}

export const luminance = (c: number): number => (0.3 * (c >> 16) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255)) / 255;

export function clothRamp(base: number): Ramp {
  const l = luminance(base);
  const channels = [base >> 16, (base >> 8) & 255, base & 255];
  if (l > 0.6 && Math.max(...channels) - Math.min(...channels) > 110) {
    // bright yellow, lime, sky: the shade keeps the colour (a grey one turned yellow into khaki)
    const [deep, shade] =
      channels[1] > channels[0] + 24 && channels[1] > channels[2] ? [0x1e4414, 0x3f8f1c] : channels[0] > channels[2] ? [0x6a2f14, 0xc4660c] : [0x14305a, 0x2a6fb0];
    return [mix(base, LINE, 0.72), mix(base, deep, 0.56), mix(base, shade, 0.36), base, mix(base, 0xffffff, 0.42)];
  }
  if (l > 0.78) {
    return [mix(base, 0x2c3350, 0.78), mix(base, 0x5a6b98, 0.56), mix(base, 0x8fa2c6, 0.4), mix(base, 0xdfe6f2, 0.35), base];
  }
  const dark = l < 0.12;
  return [mix(base, LINE, 0.74), mix(base, 0x190f2c, 0.5), mix(base, 0x1f1238, 0.21), base, mix(base, dark ? 0x8090b8 : 0xffffff, dark ? 0.24 : 0.2)];
}

export function skinRamp(r: SdRamp): Ramp {
  const [hi, base, sh, deep] = [rgb(r.hi), rgb(r.base), rgb(r.sh), rgb(r.deep)];
  return [mix(deep, LINE, 0.5), mix(deep, sh, 0.3), mix(sh, base, 0.22), base, mix(base, hi, 0.6)];
}

/** six tones of hair, deepest to lightest; `tip` bleaches the ends */
export function hairRamp(h: SdRamp, tip?: SdRamp | null): Ramp {
  const [hi, base, sh, deep] = [rgb(h.hi), rgb(h.base), rgb(h.sh), rgb(h.deep)];
  // fair hair keeps its colour in the shade, dark hair goes down to the line
  const fair = clamp01((luminance(base) - 0.24) / 0.24);
  return [
    mix(mix(deep, LINE, 0.4), mix(deep, sh, 0.35), fair),
    mix(deep, mix(deep, sh, 0.8), fair),
    mix(mix(deep, sh, 0.7), mix(sh, base, 0.3), fair),
    mix(sh, base, lerp(0.6, 0.72, fair)),
    tip ? mix(base, rgb(tip.base), 0.7) : base,
    tip ? rgb(tip.hi) : mix(base, hi, 0.62),
  ];
}

// materials
const M_SHIRT = 0;
const M_ACCENT = 1;
const M_SKIN = 2;
const M_SHORTS = 3;
const M_TRIM = 4;
const M_BAND = 5;
const M_SOCK = 6;
const M_BOOT = 7;
const M_SOLE = 8;
const M_GLOVE = 9;
const M_GLOVE_TRIM = 10;
const M_ARMBAND = 11;
const M_COUNT = 12;

interface HeroPalette {
  /** `M_COUNT` ramps, then the same a step darker for the limbs on the far side of the body */
  readonly ramps: readonly Ramp[];
  /** the outline each of those ramps asks for */
  readonly edges: readonly number[];
  readonly hair: Ramp;
  readonly crest: Ramp;
  readonly name: number;
  readonly smear: readonly [number, number];
  readonly heads: Map<string, HeroHead>;
}

const palettes = new WeakMap<SdCharacterSpec, HeroPalette>();

function paletteOf(spec: SdCharacterSpec): HeroPalette {
  const kept = palettes.get(spec);
  if (kept) return kept;
  const p = spec.palette;
  const shirt = rgb(p.shirt.base);
  const shorts = rgb(p.shorts.base);
  const accent = rgb(p.accent);
  const far = (a: number, b: number) => Math.abs(luminance(a) - luminance(b)) > 0.12 || Math.abs((a & 255) - (b & 255)) + Math.abs((a >> 16) - (b >> 16)) > 90;
  const near = [
    clothRamp(shirt),
    clothRamp(accent),
    skinRamp(p.skin),
    clothRamp(shorts),
    clothRamp(far(shirt, shorts) ? shirt : accent),
    clothRamp(rgb(p.sockBand)),
    clothRamp(rgb(p.sock.base)),
    clothRamp(rgb(p.boot.base)),
    clothRamp(0x4b5063),
    clothRamp(rgb(p.glove.base)),
    clothRamp(rgb(p.gloveTrim)),
    clothRamp(rgb(resolveSdArmbandColors(p.shirt.base).hi)),
  ];
  const hair = hairRamp(p.hair, p.hairTip);
  // the captain's armband stays bright on the far sleeve too
  const ramps = [...near, ...near.map((r, i) => (i === M_ARMBAND ? r : r.map((c) => mix(c, 0x1a1030, 0.16))))];
  const made: HeroPalette = {
    ramps,
    edges: ramps.map((r) => mix(r[0], LINE, 0.62)),
    hair,
    crest: clothRamp(rgb(resolveSdCrestColor(p.shirt.base))),
    name: rgb(p.numberColor),
    smear: [0xffffff, mix(rgb(p.boot.base), 0xffffff, 0.45)],
    heads: new Map(),
  };
  palettes.set(spec, made);
  return made;
}

// ----------------------------------------------------------------------------
// The head: a drawn cell with the face laid over it
// ----------------------------------------------------------------------------

interface HeroHead {
  /** colour per head-cell pixel (-1 none) and the outline it asks for */
  readonly col: Int32Array;
  readonly edge: Int32Array;
  /** hair that hangs free of the skull and trails the body by a pixel */
  readonly loose: Uint8Array;
  readonly top: number;
  readonly bottom: number;
}

const LOOSE_STYLES: ReadonlySet<string> = new Set(['long_flow', 'ponytail', 'dreads', 'braids', 'headband']);
const LOOSE_FROM_ROW = HERO_HEAD_CY + 1;

/** 8 head directions folded onto 5 drawn sides (+ mirror). */
const HEAD_VIEWS: readonly (readonly [HeroHeadView, boolean])[] = [
  ['side', false],
  ['q', false],
  ['front', false],
  ['q', true],
  ['side', true],
  ['bq', true],
  ['back', false],
  ['bq', false],
];

/** Eyes by style: the near eye (5 wide) and the far one (3 wide), three rows from the lid down. */
const EYES: Readonly<Record<SdCharacterSpec['eyeStyle'], { readonly near: readonly string[]; readonly far: readonly string[]; readonly up?: number }>> = {
  normal: { near: ['LLLLL', 'LwKIw', '.gIKg'], far: ['LLL', 'wKI', 'gIK'] },
  wide: { near: ['LLLLL', 'LwKIw', 'LwIKw', '.gig.'], far: ['LLL', 'wKI', 'wIK', 'gi.'], up: 1 },
  gentle: { near: ['.LLLL', 'LwKIw', '.gIKg'], far: ['LL.', 'wKI', 'gIK'] },
  sharp: { near: ['LLL..', '.LKLL', '.gKIg'], far: ['.LL', 'LKL', 'gKg'] },
  narrow: { near: ['.....', 'LLLLL', '.gKIg'], far: ['...', 'LLL', 'gKg'] },
};

/** Face rows and columns are the drawn mannequin's own: its head joint is column 17, row 20. */
class FaceSheet {
  public readonly at = new Map<number, number>();
  private readonly ink: Readonly<Record<string, number>>;

  constructor(ink: Readonly<Record<string, number>>) {
    this.ink = ink;
  }

  public put(row: number, col: number, c: number): void {
    this.at.set((row - 20 + HERO_HEAD_CY) * HERO_HEAD_W + (col - 17 + HERO_HEAD_CX), c);
  }

  public row(row: number, col: number, letters: string): void {
    for (let i = 0; i < letters.length; i += 1) {
      const c = this.ink[letters[i]];
      if (c !== undefined) this.put(row, col + i, c);
    }
  }
}

const reversed = (s: string): string => [...s].reverse().join('');

function drawFace(spec: SdCharacterSpec, pal: HeroPalette, view: 'q' | 'front' | 'side', mood: SdFaceMood, eyeMood: SdEyeMood, nod: number): Map<number, number> {
  const S = pal.ramps[M_SKIN];
  const H = pal.hair;
  const iris = rgb(spec.palette.iris ?? '#5b3f31');
  const white = luminance(S[3]) < 0.4 ? 0xe6e2dc : 0xf7f8fa;
  const f = new FaceSheet({
    B: mix(H[2], S[1], 0.18),
    L: mix(LINE, S[0], 0.2),
    w: white,
    g: mix(white, S[2], 0.35),
    K: mix(iris, 0x0e0a10, 0.72),
    I: mix(iris, 0x0e0a10, 0.25),
    i: mix(iris, white, 0.45),
    s: mix(S[3], S[2], 0.6),
    S: S[2],
    D: S[1],
    a: S[3],
    h: S[4],
    M: mix(S[1], 0x6e2630, 0.45),
    p: mix(S[2], 0xc25a58, 0.45),
    T: 0xf6efe6,
    R: 0x6b1f28,
    t: 0xb9535a,
  });
  const eyes = EYES[spec.eyeStyle];
  const angry = eyeMood === 'focus' || eyeMood === 'squint' || (spec.eyeStyle === 'sharp' && eyeMood === 'normal');
  const sad = eyeMood === 'low';
  /** one eye with its lid: `near` five wide, else three; `flip` mirrors it */
  const eye = (col: number, near: boolean, flip: boolean) => {
    const put = (row: number, s: string) => f.row(row + nod, col, flip ? reversed(s) : s);
    if (eyeMood === 'joy') {
      if (near) {
        put(19, '.LLL.');
        put(20, 'LsssL');
      } else {
        put(19, 'LL.');
        put(20, '.sL');
      }
      return;
    }
    if (eyeMood === 'squint') {
      put(19, near ? '.sss.' : 'ss.');
      put(20, near ? 'LLLLL' : 'LLL');
      put(21, near ? '.DDD.' : 'DD.');
      return;
    }
    if (sad) {
      put(19, near ? 'sSSSs' : 'SSs');
      put(20, near ? 'LLLLL' : 'LLL');
      put(21, near ? '.gKIg' : 'gKg');
      return;
    }
    const rows = near ? eyes.near : eyes.far;
    rows.forEach((s, i) => put(19 - (eyes.up ?? 0) + i, s));
    put(22, near ? '.sss.' : 'ss.');
  };
  /** the brow over it: level, pressed down to the nose, or up in the middle */
  const brow = (col: number, near: boolean, flip: boolean) => {
    const put = (row: number, s: string) => f.row(row + nod, col, flip ? reversed(s) : s);
    const up = eyes.up ?? 0;
    if (eyeMood === 'joy') put(15, near ? '.BBBB' : 'BBB.');
    else if (sad) {
      put(16, near ? '..BBB' : 'BB..');
      put(17, near ? 'BB...' : '..B.');
    } else if (angry) {
      put(16, near ? 'BBB..' : '.BBB');
      put(17, near ? '..BBB' : 'BB..');
    } else {
      put(16 - up, near ? '.BBBB' : 'BBB.');
      put(17 - up, near ? 'B....' : '....');
    }
  };
  const open = mood === 'shout';
  if (view === 'q') {
    f.row(13, 17, 'hhhhh');
    f.row(14, 17, 'hhhh');
    f.row(23, 16, 'hhh');
    f.row(24, 16, 'hhh');
    for (let y = 21; y <= 26; y += 1) f.row(y, 28, 's');
    for (const [y, x] of [[27, 27], [28, 27], [29, 26], [30, 26], [31, 25], [32, 25], [33, 24], [33, 23]]) f.row(y, x, 's');
    f.row(33, 19, 'ssss');
    brow(16, true, false);
    brow(25, false, false);
    eye(16, true, false);
    eye(25, false, false);
    const n = nod;
    f.row(21 + n, 23, 's');
    f.row(22 + n, 23, 'hs');
    f.row(23 + n, 23, 'hs');
    f.row(24 + n, 23, 'hhs');
    f.row(25 + n, 22, 'sahS');
    f.row(26 + n, 22, 'SDS');
    if (open) {
      f.row(28 + n, 20, 'MMMMMM');
      f.row(29 + n, 20, 'MTTTTM');
      f.row(30 + n, 20, 'MRttRM');
      f.row(31 + n, 21, 'MMMM');
    } else if (mood === 'joy') {
      f.row(28 + n, 19, 'MTTTTTTM');
      f.row(29 + n, 20, 'MTTTTM');
      f.row(30 + n, 21, 'MMMM');
    } else if (mood === 'pain') {
      f.row(28 + n, 20, 'MMMMMM');
      f.row(29 + n, 20, 'MTMTTM');
      f.row(30 + n, 20, 'MMMMMM');
    } else if (mood === 'dejected') {
      f.row(29 + n, 21, 'MMMM');
      f.row(30 + n, 20, 'M.pp.M');
    } else {
      f.row(28 + n, 25, 's');
      f.row(29 + n, 20, 'MMMMM');
      f.row(30 + n, 21, 'ppp');
      f.row(32 + n, 21, 'ss');
    }
  } else if (view === 'front') {
    f.row(13, 13, 'hhhhh');
    f.row(14, 13, 'hhhh');
    f.row(23, 9, 'hhh');
    f.row(24, 9, 'hhh');
    // the eyes stand one eye's width apart
    brow(10, true, false);
    brow(20, true, true);
    if (eyeMood !== 'joy') {
      const y = nod + (sad ? 16 : angry ? 17 : 16 - (eyes.up ?? 0));
      f.row(y, 15, 'B');
      f.row(y, 19, 'B');
    }
    eye(10, true, false);
    eye(20, true, true);
    const n = nod;
    f.row(20 + n, 15, 's');
    f.row(20 + n, 19, 's');
    f.row(21 + n, 18, 's');
    f.row(22 + n, 17, 'hs');
    f.row(23 + n, 17, 'hs');
    f.row(24 + n, 16, 'hhs');
    f.row(25 + n, 15, 's.hhS');
    f.row(26 + n, 15, 'sSDSs');
    if (open) {
      f.row(28 + n, 14, 'MMMMMMM');
      f.row(29 + n, 14, 'MTTTTTM');
      f.row(30 + n, 14, 'MRtttRM');
      f.row(31 + n, 15, 'MMMMM');
    } else if (mood === 'joy') {
      f.row(28 + n, 13, 'MTTTTTTTM');
      f.row(29 + n, 14, 'MTTTTTM');
      f.row(30 + n, 15, 'MMMMM');
    } else if (mood === 'pain') {
      f.row(28 + n, 14, 'MMMMMMM');
      f.row(29 + n, 14, 'MTMTMTM');
      f.row(30 + n, 14, 'MMMMMMM');
    } else if (mood === 'dejected') {
      f.row(29 + n, 15, 'MMMMM');
      f.row(30 + n, 14, 'M.ppp.M');
    } else {
      f.row(29 + n, 14, 'MMMMMMM');
      f.row(30 + n, 15, 'ppppp');
      f.row(32 + n, 16, 'sss');
    }
  } else {
    f.row(23, 21, 'hh');
    f.row(24, 21, 'hh');
    brow(24, false, false);
    eye(24, false, false);
    const n = nod;
    f.row(24 + n, 28, 'hhh');
    f.row(25 + n, 27, 'S');
    f.row(26 + n, 27, 'SS');
    if (open) {
      f.row(28 + n, 25, 'MMMM');
      f.row(29 + n, 25, 'MTTT');
      f.row(30 + n, 25, 'MRtt');
      f.row(31 + n, 26, 'MMM');
    } else if (mood === 'joy') {
      f.row(27 + n, 24, 'M');
      f.row(28 + n, 25, 'MTTT');
      f.row(29 + n, 26, 'MMM');
    } else if (mood === 'pain') {
      f.row(28 + n, 25, 'MMMM');
      f.row(29 + n, 25, 'MTMT');
      f.row(30 + n, 25, 'MMMM');
    } else {
      f.row(29 + n, 26, 'MMM');
      f.row(30 + n, 27, 'pp');
      if (mood === 'dejected') f.row(30 + n, 25, 'M');
    }
  }
  if (spec.beardStyle && spec.beardStyle !== 'none') drawBeard(f, pal, view, spec.beardStyle, mood, nod);
  return f.at;
}

/** Where the cheek side of a full beard ends, row by row from 21 to 33 (columns from the beard's own edge). */
function drawBeard(f: FaceSheet, pal: HeroPalette, view: 'q' | 'front' | 'side', beard: SdBeardStyle, mood: SdFaceMood, nod: number): void {
  const S = pal.ramps[M_SKIN];
  const H = pal.hair;
  const light = beard === 'stubble';
  const lit = light ? mix(S[3], H[2], 0.24) : mix(S[2], H[3], 0.74);
  const deep = light ? mix(S[2], H[2], 0.34) : mix(S[1], H[2], 0.85);
  const rim = mix(S[3], H[3], light ? 0.1 : 0.36);
  const full = beard !== 'goatee';
  const open = mood === 'shout' || mood === 'joy' || mood === 'pain';
  const [m0, m1] = view === 'q' ? [20, 25] : view === 'front' ? [14, 20] : [25, 30];
  for (let y = 21; y <= 33; y += 1) {
    // how far the beard comes in from the ear on this row
    const e = y < 22 ? 0 : y < 24 ? 12 : y < 26 ? 13 : y < 27 ? 14 : y < 28 ? 16 : y < 30 ? 18 : 28;
    for (let x = 3; x <= 30; x += 1) {
      if (x >= m0 && x <= m1 && y >= (open ? 28 : 29) + nod && y <= (open && mood !== 'joy' ? 31 : 30) + nod) continue;
      const lip = y === 27 + nod && x >= m0 && x <= m1 + (view === 'q' ? 1 : 0);
      const side = (x === m0 - 1 || (x === m1 + 1 && view !== 'side')) && y >= 28 && y <= 31;
      const chin = y >= 31 && x >= m0 - 1 && x <= m1;
      let jaw: boolean;
      let edge: boolean;
      if (view === 'q') {
        jaw = x >= 10 && x <= e;
        edge = x === e + 1;
      } else if (view === 'front') {
        const inFrom = y < 22 ? 0 : y < 25 ? 1 : y < 27 ? 2 : y < 28 ? 3 : y < 30 ? 6 : 14;
        const off = Math.min(x - 5, 29 - x);
        jaw = off >= 0 && off < inFrom;
        edge = off === inFrom && y < 30;
      } else {
        const to = y < 22 ? 0 : y < 24 ? 18 : y < 26 ? 19 : y < 27 ? 20 : y < 28 ? 22 : y < 30 ? 23 : 30;
        jaw = x >= 16 && x <= to;
        edge = x === to + 1 && y < 30;
      }
      const dark = y >= 32 || (view === 'q' && x <= 11) || (view === 'front' && x > 26);
      if (lip || side || chin || (full && jaw)) f.put(y, x, dark ? deep : lit);
      else if (full && edge && y >= 22) f.put(y, x, rim);
    }
  }
}

/** the cuts that are long on top and cropped behind */
const SHAVED_NAPE: ReadonlySet<string> = new Set(['two_block', 'fade_top', 'curly_top', 'man_bun']);
/** how much hair shows on the skin of the nape, two rows a step from the long hair down */
const NAPE_SHARE = [0.94, 0.88, 0.8, 0.7, 0.58, 0.44, 0.3] as const;
const NAPE_FROM_ROW = 24;

function headOf(spec: SdCharacterSpec, pal: HeroPalette, view: HeroHeadView, mood: SdFaceMood, eyeMood: SdEyeMood, nod: number): HeroHead {
  const seen = view === 'bq' || view === 'back' ? view : `${view}|${mood}|${eyeMood}|${nod}`;
  const kept = pal.heads.get(seen);
  if (kept) return kept;
  const cells = readHeroHead(spec.hairStyle, view);
  const n = HERO_HEAD_W * HERO_HEAD_H;
  const S = pal.ramps[M_SKIN];
  const H = pal.hair;
  const band = clothRamp(0xf1f2f6);
  const ink: Readonly<Record<string, number>> = {
    a: S[3],
    b: mix(S[3], S[2], 0.6),
    c: S[2],
    d: S[1],
    e: S[0],
    h: S[4],
    f: mix(S[2], H[3], 0.42),
    g: mix(S[2], H[3], 0.66),
    k: mix(S[2], H[3], 0.22),
    x: band[4],
    y: band[2],
    z: band[1],
  };
  const face = view === 'bq' || view === 'back' ? null : drawFace(spec, pal, view, mood, eyeMood, nod);
  // from behind, a cropped nape starts as dark as the hair above it and thins out downwards
  const nape = face === null && SHAVED_NAPE.has(spec.hairStyle) ? NAPE_SHARE.map((s) => mix(S[2], H[1], s)) : null;
  const hairEnds = new Int8Array(HERO_HEAD_W).fill(-1);
  const col = new Int32Array(n).fill(-1);
  const edge = new Int32Array(n);
  const loose = new Uint8Array(n);
  const hangs = LOOSE_STYLES.has(spec.hairStyle);
  let top = HERO_HEAD_H;
  let bottom = 0;
  for (let i = 0; i < n; i += 1) {
    const c = cells[i];
    if (c === '.') continue;
    const y = Math.floor(i / HERO_HEAD_W);
    if (y < top) top = y;
    if (y > bottom) bottom = y;
    const isHair = c >= '0' && c <= '5';
    const skin = c >= 'a' && c <= 'e';
    col[i] = isHair ? H[c.charCodeAt(0) - 48] : ((skin || c === 'h') && face?.get(i)) || ink[c];
    if (nape) {
      const x = i % HERO_HEAD_W;
      if (isHair) hairEnds[x] = y;
      else if (hairEnds[x] >= 0 && (c === 'f' || c === 'g' || c === 'k')) {
        const down = Math.max(0, y - Math.max(hairEnds[x], NAPE_FROM_ROW)) + ((x + y) & 1);
        col[i] = nape[Math.min(nape.length - 1, down >> 1)];
      }
    }
    edge[i] = mix(isHair ? H[0] : S[0], LINE, 0.62);
    if (hangs && isHair && y >= LOOSE_FROM_ROW) loose[i] = 1;
  }
  const made: HeroHead = { col, edge, loose, top, bottom };
  pal.heads.set(seen, made);
  return made;
}

// ----------------------------------------------------------------------------
// The body: balls on the joints
// ----------------------------------------------------------------------------

// garments and limbs that are drawn as one shape
const G_SHIRT = 1;
const G_SHORTS = 2;
const G_LEG_R = 3;
const G_LEG_L = 4;
const G_ARM_R = 5;
const G_ARM_L = 6;
const G_NECK = 7;
const G_BOOT_R = 8;
const G_BOOT_L = 9;
const G_HEAD = 10;
const G_COUNT = 10;

const P_TORSO = 1;
const P_SEAT = 2;

interface Part {
  readonly id: number;
  readonly group: number;
  /** how softly it melts into the rest of its garment */
  readonly k: number;
  readonly bias: number;
  readonly from: number;
  readonly to: number;
  /** cloth ends here: nothing of the part on the far side of this plane */
  readonly cutAt?: V;
  readonly cutN?: V;
}

const MAX_BALLS = 1400;
const ballX = new Float32Array(MAX_BALLS);
const ballY = new Float32Array(MAX_BALLS);
const ballZ = new Float32Array(MAX_BALLS);
const ballR = new Float32Array(MAX_BALLS);
const ballM = new Uint8Array(MAX_BALLS);
let balls = 0;

function ball(c: V, r: number, m: number): void {
  if (balls >= MAX_BALLS) return;
  ballX[balls] = c[0];
  ballY[balls] = c[1];
  ballZ[balls] = c[2];
  ballR[balls] = r;
  ballM[balls] = m;
  balls += 1;
}

function sweep(a: V, b: V, n: number, r: (t: number) => number, m: (t: number) => number, off?: (t: number) => V): void {
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    const c = mid(a, b, t);
    ball(off ? add(c, off(t)) : c, r(t), m(t));
  }
}

// one figure's picture, reused from frame to frame
const partZ = new Float32Array(BN);
const partM = new Uint8Array(BN);
const groupZ = Array.from({ length: G_COUNT }, () => new Float32Array(BN));
const groupBest = Array.from({ length: G_COUNT }, () => new Float32Array(BN));
const groupId = Array.from({ length: G_COUNT }, () => new Uint8Array(BN));
const groupM = Array.from({ length: G_COUNT }, () => new Uint8Array(BN));
// the box each garment was painted in
const groupX0 = new Int16Array(G_COUNT);
const groupX1 = new Int16Array(G_COUNT);
const groupY0 = new Int16Array(G_COUNT);
const groupY1 = new Int16Array(G_COUNT);
const Z = new Float32Array(BN);
const ID = new Uint8Array(BN);
const GR = new Uint8Array(BN);
const MT = new Uint8Array(BN);
const TONE = new Uint8Array(BN);
const TONE_WAS = new Uint8Array(BN);
const OUT = new Int32Array(BN);
const EDGE = new Int32Array(BN);
const partBias = new Float32Array(64);
const toneCount = new Uint8Array(5);

/** Shirt outline from the hem up: how far along the spine, half width, thickness. */
const TORSO: readonly (readonly [number, number, number])[] = [
  [0.1, 8.6, 6.3],
  [0.22, 8.4, 6.2],
  [0.4, 8.5, 6.1],
  [0.58, 9.6, 6.5],
  [0.74, 10.4, 6.4],
  [0.86, 9.6, 5.4],
  [0.95, 6.2, 4.2],
];

const LIGHT: V = norm([-0.5, -0.66, 0.62]);

export interface HeroFrame {
  /** 0xRRGGBB per cell pixel, -1 where nothing is drawn (`HERO_CELL` wide) */
  readonly pixels: Int32Array;
  /** the joints where the figure stands in the cell, in the rig's 64 units */
  readonly anchors: SdPoseAnchors;
  /** painted pixels that fell outside the cell */
  readonly clipped: number;
}

function moveAnchors(an: SdPoseAnchors, dx: number, dy: number): SdPoseAnchors {
  const s = (p: SdScreenPoint): SdScreenPoint => ({ x: p.x + dx, y: p.y + dy, z: p.z });
  return {
    ...an,
    pelvis: s(an.pelvis),
    crotch: s(an.crotch),
    torsoCenter: s(an.torsoCenter),
    neck: s(an.neck),
    headCenter: s(an.headCenter),
    shoulderR: s(an.shoulderR),
    shoulderL: s(an.shoulderL),
    elbowR: s(an.elbowR),
    elbowL: s(an.elbowL),
    handR: s(an.handR),
    handL: s(an.handL),
    hipR: s(an.hipR),
    hipL: s(an.hipL),
    kneeR: s(an.kneeR),
    kneeL: s(an.kneeL),
    ankleR: s(an.ankleR),
    ankleL: s(an.ankleL),
    heelR: s(an.heelR),
    heelL: s(an.heelL),
    toeR: s(an.toeR),
    toeL: s(an.toeL),
  };
}

const EYE_MOOD: Readonly<Record<SdFaceMood, SdEyeMood>> = {
  confident: 'normal',
  determined: 'focus',
  shout: 'focus',
  joy: 'joy',
  pain: 'squint',
  dejected: 'low',
};

/** The most spine (rig px) a frame gives up to keep the crown inside the cell. */
const CROWN_TUCK_MAX = 7;

/** Paints one frame of one player. */
export function renderHeroFrame(spec: SdCharacterSpec, pose: SdPose): HeroFrame {
  const pal = paletteOf(spec);
  const met = spec.metrics;
  const sc = met.shoulderHalf / 8.9;

  // the head he shows
  const [view, flip] = HEAD_VIEWS[((Math.round(pose.headYaw / 45) % 8) + 8) % 8];
  const tilt = pose.headTilt ?? 0;
  const mood: SdFaceMood = pose.faceMood ?? (pose.mood === 'joy' ? 'joy' : pose.mood === 'focus' ? 'determined' : 'confident');
  const head = headOf(spec, pal, view, mood, pose.mood ?? EYE_MOOD[mood], tilt >= 9 ? 1 : tilt <= -9 ? -1 : 0);

  // the joints: a tall man at the top of his stride keeps his whole crown, the spine gives up what he is short of
  const lift = Math.max(0, pose.air ?? 0) + resolveSdPoseLift(pose);
  let an = computePoseAnchors(pose, met);
  let sole = Math.max(an.heelR.y, an.heelL.y, an.toeR.y, an.toeL.y);
  const crownShort = (): number => {
    const lowest = Math.max(sole, an.handR.y, an.handL.y, an.kneeR.y, an.kneeL.y, an.pelvis.y + 3);
    const room = FOOT - (lowest + 2.4 - an.headCenter.y) * K - (HERO_HEAD_CY - head.top) - 3;
    return room < 0 ? -room / K : 0;
  };
  const short = crownShort();
  if (short > 0) {
    an = computePoseAnchors({ ...pose, stretch: Math.max(-CROWN_TUCK_MAX, (pose.stretch ?? 0) - short) }, met);
    sole = Math.max(an.heelR.y, an.heelL.y, an.toeR.y, an.toeL.y);
  }
  const S = (p: SdScreenPoint): V => [
    (p.x - SD_SPRITE_CELL / 2) * K + HERO_CELL / 2 + PAD,
    (p.y - sole) * K + FOOT - 4 + PAD,
    ((p as SdScreenPoint & { readonly z: number }).z ?? 0) * K,
  ];
  const pel = S(an.pelvis);
  const nk = S(an.neck);
  const spine = sub(nk, pel);
  const len = size(spine);
  const up = norm(spine);
  const shR = S(an.shoulderR);
  const shL = S(an.shoulderL);
  const lat = norm(sub(shR, shL));
  const hipLat = norm(sub(S(an.hipR), S(an.hipL)));
  let fwd = cross(up, lat);
  const facing = Math.sin(an.yawRad);
  if (fwd[2] * facing < 0 || (Math.abs(facing) < 0.1 && fwd[0] * Math.cos(an.yawRad) < 0)) fwd = [-fwd[0], -fwd[1], -fwd[2]];
  const hc = S(an.headCenter);
  const isGk = spec.palette.isGk;

  balls = 0;
  const parts: Part[] = [];
  const part = (id: number, group: number, k: number, from: number, bias = 0, cutAt?: V, cutN?: V) => {
    parts.push({ id, group, k, bias, from, to: balls, cutAt, cutN });
  };

  // the shirt: one hull from the hem to the shoulders, the sleeves grow out of it
  let from = balls;
  for (let i = 0; i < TORSO.length - 1; i += 1) {
    for (let j = 0; j < 2; j += 1) {
      const q = j / 2;
      const t = lerp(TORSO[i][0], TORSO[i + 1][0], q);
      const r = lerp(TORSO[i][2], TORSO[i + 1][2], q) * sc;
      const w = lerp(TORSO[i][1], TORSO[i + 1][1], q) * sc - r;
      const across = norm(mid(hipLat, lat, Math.min(1, t / 0.7)));
      const c = add(pel, up, len * t);
      for (let u = -2; u <= 2; u += 1) ball(add(c, across, (u / 2) * w), r, M_SHIRT);
    }
  }
  part(P_TORSO, G_SHIRT, 0.9, from, 0.1, add(pel, up, len * 0.12), [-up[0], -up[1], -up[2]]);

  const turned = Math.abs(Math.cos(an.yawRad)) > 0.52;
  const rightNear = shR[2] >= shL[2];
  const handsHigh = pose.armR.sh > 120 || pose.armL.sh > 120;
  const armFront = (pose.armFront ?? 0) > 0 ? 9 : 0;
  const lean = Math.abs(an.torsoTilt);
  for (const s of [1, -1] as const) {
    const right = s === 1;
    const near = right === rightNear;
    const far = turned && !near ? M_COUNT : 0;
    const joint = right ? shR : shL;
    const sh = add(add(joint, lat, -s * 3.1 * sc), v(0, 0, armFront));
    let el = add(S(right ? an.elbowR : an.elbowL), v(0, 0, armFront));
    let ha = add(S(right ? an.handR : an.handL), v(0, 0, armFront));
    if (near && !armFront && !handsHigh && !isGk && lean < 0.65 && ha[1] > hc[1] - 8) {
      // a swinging near fist passes under the chin, never over the mouth
      const fx = Math.sign(Math.cos(an.yawRad)) || 1;
      const ahead = (ha[0] - hc[0]) * fx;
      const w = clamp01((ahead + 8) / 6) * clamp01((18 - ahead) / 5) * clamp01((hc[1] + 18 - ha[1]) / 2);
      if (w > 0) {
        const dy = (hc[1] + 18 - ha[1]) * w;
        ha = add(ha, v(fx * dy * 0.35, dy, 0));
        el = add(el, v(0, dy * 0.35, 0));
      }
    }
    if (lean > 0.95 || (!armFront && !handsHigh && lean > (isGk ? 0.5 : 0.65))) {
      // a man lying or flying keeps his hands clear of his face
      const [dx, dy] = [ha[0] - hc[0], ha[1] - hc[1]];
      const d = Math.hypot(dx, dy);
      if (d < 16 && ha[2] > hc[2] - 4) {
        // out past the chin: ahead of the face and down
        const out = norm(v(dx + Math.cos(an.yawRad) * 6, Math.abs(dy) + 9, 0));
        ha = v(hc[0] + out[0] * 17, hc[1] + out[1] * 17, ha[2]);
        el = add(el, v(0, 2, 0));
      }
    }
    const id = right ? 20 : 30;
    const group = right ? G_ARM_R : G_ARM_L;
    const cuff = mid(sh, el, 0.78);
    const captain = spec.captain === true && !right;
    from = balls;
    sweep(sh, cuff, 14, (t) => lerp(4.5, 4.35, t) * sc, (t) => (captain && t > 0.42 && t < 0.72 ? M_ARMBAND : !isGk && t > 0.84 ? M_ACCENT : M_SHIRT) + far);
    part(id, G_SHIRT, 1.2, from, 0, cuff, norm(sub(el, sh)));
    from = balls;
    const sleeve = (isGk ? M_SHIRT : M_SKIN) + far;
    sweep(sh, el, 12, () => (isGk ? 3.2 : 2.7), () => sleeve);
    sweep(el, ha, 12, (t) => (isGk ? lerp(3.1, 2.7, t) : lerp(2.75, 2.1, t)), () => sleeve);
    const hd = norm(sub(ha, el));
    if (isGk) {
      sweep(add(ha, hd, -0.6), add(ha, hd, 3), 6, (t) => lerp(3.3, 4.1, Math.min(1, t * 1.6)), (t) => (t < 0.2 ? M_GLOVE_TRIM : M_GLOVE) + far);
    } else {
      sweep(add(ha, hd, 0.4), add(ha, hd, 2), 4, (t) => lerp(2.9, 2.5, t), () => sleeve);
    }
    part(id + 1, group, 0.4, from);
  }

  // the shorts: seat and both legs are one garment
  from = balls;
  for (let i = 0; i <= 4; i += 1) {
    const t = i / 4;
    const c = add(pel, up, lerp(-1.2, len * 0.2, t));
    for (let u = -1; u <= 1; u += 1) ball(add(c, hipLat, u * lerp(3.2, 2.4, t)), lerp(5.9, 6, t) * sc, M_SHORTS);
  }
  part(P_SEAT, G_SHORTS, 1.3, from);
  const soles: { readonly id: number; readonly p: V; readonly n: V }[] = [];
  for (const s of [1, -1] as const) {
    const right = s === 1;
    const far = turned && right !== rightNear ? M_COUNT : 0;
    const hip = add(S(right ? an.hipR : an.hipL), hipLat, -s * 1.7);
    const kn = S(right ? an.kneeR : an.kneeL);
    const ank = S(right ? an.ankleR : an.ankleL);
    const toe = S(right ? an.toeR : an.toeL);
    const heel = S(right ? an.heelR : an.heelL);
    const id = right ? 40 : 50;
    const group = right ? G_LEG_R : G_LEG_L;
    const hem = mid(hip, kn, 0.72);
    const fv = norm(sub(toe, heel));
    const sv = norm(sub(ank, kn));
    from = balls;
    sweep(hip, hem, 14, (t) => lerp(5.3, 5.5, t) * sc, (t) => (t > 0.86 ? M_TRIM : M_SHORTS));
    part(id, G_SHORTS, 1.3, from, 0, hem, norm(sub(kn, hip)));
    from = balls;
    sweep(hip, kn, 14, (t) => lerp(4.2, 3.5, t) * sc, () => M_SKIN + far);
    part(id + 1, group, 0.5, from);
    // the calf sits behind the shin
    const back = norm(add(fv, sv, -dot(fv, sv)));
    from = balls;
    sweep(
      kn,
      ank,
      16,
      (t) => (t < 0.35 ? lerp(3.3, 3.55, t / 0.35) : lerp(3.55, 2.7, (t - 0.35) / 0.65)) * sc,
      (t) => (t < 0.16 ? M_SKIN : t < 0.28 ? M_BAND : M_SOCK) + far,
      (t) => {
        const q = -1.1 * Math.sin(Math.PI * Math.min(1, t * 1.25));
        return [back[0] * q, back[1] * q, back[2] * q];
      },
    );
    part(id + 1, group, 0.4, from);
    // the boot hangs under the ankle on the sole side of the foot
    let dn = add(sv, fv, -dot(sv, fv));
    dn = size(dn) < 0.2 ? v(0, 1, 0) : norm(dn);
    const h0 = add(add(ank, fv, -1.5), dn, 1.1);
    from = balls;
    sweep(h0, add(add(ank, fv, 5.4), dn, 1.9), 10, (t) => (t < 0.5 ? lerp(2.7, 2.6, t * 2) : lerp(2.6, 1.9, (t - 0.5) * 2)), () => M_BOOT + far);
    sweep(add(ank, sv, -0.6), h0, 4, () => 2.7, () => M_BOOT + far);
    part(id + 2, right ? G_BOOT_R : G_BOOT_L, 0.4, from);
    soles.push({ id: id + 2, p: add(h0, dn, 1.25), n: dn });
  }
  from = balls;
  sweep(add(nk, up, -1.5), hc, 10, () => 3.5, () => M_SKIN);
  part(60, G_NECK, 0.3, from, -0.35);

  // --- depth: soft inside a garment, hard between them
  let bx0 = BW;
  let bx1 = 0;
  let by0 = BW;
  let by1 = 0;
  for (let g = 1; g < G_COUNT; g += 1) {
    groupZ[g].fill(EMPTY);
    groupX0[g] = BW;
    groupX1[g] = 0;
    groupY0[g] = BW;
    groupY1[g] = 0;
  }
  for (const p of parts) {
    let x0 = BW;
    let x1 = 0;
    let y0 = BW;
    let y1 = 0;
    for (let b = p.from; b < p.to; b += 1) {
      const r = ballR[b];
      x0 = Math.min(x0, Math.ceil(ballX[b] - r));
      x1 = Math.max(x1, Math.floor(ballX[b] + r));
      y0 = Math.min(y0, Math.ceil(ballY[b] - r));
      y1 = Math.max(y1, Math.floor(ballY[b] + r));
    }
    x0 = Math.max(3, x0);
    y0 = Math.max(3, y0);
    x1 = Math.min(BW - 4, x1);
    y1 = Math.min(BW - 4, y1);
    if (x1 < x0 || y1 < y0) continue;
    for (let y = y0; y <= y1; y += 1) partZ.fill(EMPTY, y * BW + x0, y * BW + x1 + 1);
    const at = p.cutAt;
    const cn = p.cutN;
    for (let b = p.from; b < p.to; b += 1) {
      const cx = ballX[b];
      const cy = ballY[b];
      const cz = ballZ[b];
      const r = ballR[b];
      const m = ballM[b];
      const ya = Math.max(y0, Math.ceil(cy - r));
      const yb = Math.min(y1, Math.floor(cy + r));
      for (let y = ya; y <= yb; y += 1) {
        const left = r * r - (y - cy) * (y - cy);
        if (left <= 0) continue;
        const half = Math.sqrt(left);
        const xb = Math.min(x1, Math.floor(cx + half));
        for (let x = Math.max(x0, Math.ceil(cx - half)); x <= xb; x += 1) {
          const q = left - (x - cx) * (x - cx);
          if (q <= 0) continue;
          const i = y * BW + x;
          // most balls lie under the ones before them: told without a root
          const over = partZ[i] - cz;
          if (over > 0 && q <= over * over) continue;
          const z = cz + Math.sqrt(q);
          if (at && cn && (x - at[0]) * cn[0] + (y - at[1]) * cn[1] + (z - at[2]) * cn[2] > 0) continue;
          partZ[i] = z;
          partM[i] = m;
        }
      }
    }
    partBias[p.id] = p.bias;
    const F = groupZ[p.group];
    const best = groupBest[p.group];
    const gid = groupId[p.group];
    const gm = groupM[p.group];
    for (let y = y0; y <= y1; y += 1) {
      for (let i = y * BW + x0, end = y * BW + x1; i <= end; i += 1) {
        const z = partZ[i];
        if (z === EMPTY) continue;
        const was = F[i];
        if (was === EMPTY) {
          F[i] = z;
          best[i] = z;
          gid[i] = p.id;
          gm[i] = partM[i];
          continue;
        }
        const h = clamp01(0.5 + (0.5 * (z - was)) / p.k);
        F[i] = was + (z - was) * h + p.k * h * (1 - h);
        if (z > best[i]) {
          best[i] = z;
          gid[i] = p.id;
          gm[i] = partM[i];
        }
      }
    }
    groupX0[p.group] = Math.min(groupX0[p.group], x0);
    groupX1[p.group] = Math.max(groupX1[p.group], x1);
    groupY0[p.group] = Math.min(groupY0[p.group], y0);
    groupY1[p.group] = Math.max(groupY1[p.group], y1);
  }
  Z.fill(EMPTY);
  ID.fill(0);
  GR.fill(0);
  OUT.fill(-1);
  for (let g = 1; g < G_COUNT; g += 1) {
    const F = groupZ[g];
    const gid = groupId[g];
    const gm = groupM[g];
    const x0 = groupX0[g];
    const x1 = groupX1[g];
    if (x1 < x0) continue;
    bx0 = Math.min(bx0, x0);
    bx1 = Math.max(bx1, x1);
    by0 = Math.min(by0, groupY0[g]);
    by1 = Math.max(by1, groupY1[g]);
    for (let y = groupY0[g]; y <= groupY1[g]; y += 1) {
      for (let i = y * BW + x0, end = y * BW + x1; i <= end; i += 1) {
        if (F[i] <= Z[i]) continue;
        Z[i] = F[i];
        ID[i] = gid[i];
        GR[i] = g;
        MT[i] = gm[i];
      }
    }
  }

  // --- light: flat tones, then a lone tone joins its neighbours
  const slope = (i: number, a: number, b: number): number => {
    const z = Z[i];
    const okA = GR[a] === GR[i] && Math.abs(Z[a] - z) < 4;
    const okB = GR[b] === GR[i] && Math.abs(Z[b] - z) < 4;
    if (okA && okB) return (Z[b] - Z[a]) / 2;
    return okB ? (Z[b] - z) * 1.4 : okA ? (z - Z[a]) * 1.4 : 0;
  };
  for (let y = by0; y <= by1; y += 1) {
    for (let i = y * BW + bx0, end = y * BW + bx1; i <= end; i += 1) {
      if (ID[i] === 0) continue;
      const nx = -slope(i, i - 1, i + 1);
      const ny = -slope(i, i - BW, i + BW);
      const d = (nx * LIGHT[0] + ny * LIGHT[1] + LIGHT[2]) / Math.sqrt(nx * nx + ny * ny + 1) + partBias[ID[i]];
      TONE[i] = d > 0.93 ? 4 : d > 0.5 ? 3 : d > 0.12 ? 2 : 1;
    }
  }
  for (let pass = 0; pass < 2; pass += 1) {
    TONE_WAS.set(TONE);
    for (let y = by0; y <= by1; y += 1) {
      for (let i = y * BW + bx0, end = y * BW + bx1; i <= end; i += 1) {
        const id = ID[i];
        if (id === 0) continue;
        // a pixel with a like neighbour above or beside it needs no count at all when it has two
        const own = TONE_WAS[i];
        let same = 0;
        if (ID[i - 1] === id && TONE_WAS[i - 1] === own) same += 1;
        if (ID[i + 1] === id && TONE_WAS[i + 1] === own) same += 1;
        if (ID[i - BW] === id && TONE_WAS[i - BW] === own) same += 1;
        if (same > 1) continue;
        toneCount.fill(0);
        let n = 0;
        for (let dy = -BW; dy <= BW; dy += BW) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const j = i + dy + dx;
            if (j === i || ID[j] !== id) continue;
            toneCount[TONE_WAS[j]] += 1;
            n += 1;
          }
        }
        if (n < 4 || toneCount[own] > 1) continue;
        let top = 1;
        for (let t = 2; t < 5; t += 1) if (toneCount[t] > toneCount[top]) top = t;
        TONE[i] = top;
      }
    }
  }

  // --- colour: a line only where one thing lies well in front of another, a soft shade where it nearly touches
  const ramps = pal.ramps;
  for (let y = by0; y <= by1; y += 1) {
    for (let x = bx0; x <= bx1; x += 1) {
      const i = y * BW + x;
      const id = ID[i];
      if (id === 0) continue;
      let m = MT[i];
      let t = TONE[i];
      if (GR[i] === G_BOOT_R || GR[i] === G_BOOT_L) {
        const s = soles[GR[i] === G_BOOT_R ? 0 : 1];
        if (Math.hypot(s.n[0], s.n[1]) > 0.4 && (x - s.p[0]) * s.n[0] + (y - s.p[1]) * s.n[1] > 0) {
          m = M_SOLE;
          t = 2;
        }
      }
      let line = false;
      let soft = false;
      for (let k = 0; k < 4; k += 1) {
        const j = k === 0 ? i - 1 : k === 1 ? i - BW : k === 2 ? i + 1 : i + BW;
        if (ID[j] === 0 || ID[j] === id || Z[j] <= Z[i]) continue;
        const gap = Z[j] - Z[i];
        if (GR[j] !== GR[i] ? gap > 1 : gap > 2.6) line = true;
        else if (k < 2) soft = true;
      }
      for (let k = 0; k < 3 && !soft; k += 1) {
        const j = k === 0 ? i - BW - 1 : k === 1 ? i - 2 * BW : i - 2;
        if (ID[j] !== 0 && GR[j] !== GR[i] && Z[j] > Z[i] + 2) soft = true;
      }
      if (GR[i] === G_SHORTS && GR[i - BW] === G_SHIRT && ID[i - BW] === P_TORSO) {
        line = false;
        soft = false;
        t = 1;
      }
      const r = ramps[m];
      OUT[i] = r[line ? 0 : soft ? Math.max(1, t - 1) : t];
      EDGE[i] = pal.edges[m];
    }
  }

  // --- the kit's marks sit on the cloth: crest and maker in front, the name across the shoulders behind
  const shirtLine = ramps[M_SHIRT][0];
  const onShirt = (p: V, c: number, tol: number) => {
    const i = Math.round(p[1]) * BW + Math.round(p[0]);
    if (ID[i] === P_TORSO && p[2] > Z[i] - tol && OUT[i] !== shirtLine) OUT[i] = c;
  };
  if (fwd[2] > 0.15) {
    const c = add(add(add(pel, up, len * 0.68), lat, -4.2), fwd, 5.6);
    const at = Math.round(c[1]) * BW + Math.round(c[0]);
    for (const [o, t] of [[0, 4], [1, 3], [BW, 3], [BW + 1, 2], [2 * BW, 2]]) if (ID[at + o] === P_TORSO) OUT[at + o] = pal.crest[t];
    const mk = add(add(add(pel, up, len * 0.7), lat, 4.4), fwd, 5.4);
    const mi = Math.round(mk[1]) * BW + Math.round(mk[0]);
    for (const o of [0, 1]) if (ID[mi + o] === P_TORSO) OUT[mi + o] = ramps[M_ACCENT][3];
  } else if (fwd[2] < -0.3) {
    for (const row of [0, 1]) {
      for (let u = -11; u <= 11; u += 1) {
        const w = u / 2;
        // two short words of ink (the player DB has no squad numbers)
        if (Math.abs(w) > 5 || (w > -0.8 && w < 0.8) || (row === 1 && Math.round(w * 2) % 3 === 0)) continue;
        onShirt(add(add(add(pel, up, len * 0.72 - row), lat, w), fwd, -6.4), pal.name, 3.4);
      }
    }
  }

  // --- the head, seated on the neck: an arm only covers it when it really is in front
  const hx = Math.round(hc[0]);
  const hy = Math.round(hc[1]) - 1;
  const bob = pose.bob ?? 0;
  const lagX = Math.round(Math.max(-1, Math.min(1, pose.hairLag?.x ?? (bob >= 1 ? -1 : 0))));
  const lagY = Math.round(Math.max(-1, Math.min(1, pose.hairLag?.y ?? (bob < 0 ? 1 : bob >= 1 || (pose.air ?? 0) > 0 ? -1 : 0))));
  for (let y = 0; y < HERO_HEAD_H; y += 1) {
    const sy = hy + y - HERO_HEAD_CY;
    if (sy < 1 || sy >= BW - 1) continue;
    for (let x = 0; x < HERO_HEAD_W; x += 1) {
      const h = y * HERO_HEAD_W + x;
      let at = h;
      if ((lagX !== 0 || lagY !== 0) && y >= LOOSE_FROM_ROW) {
        // hair that hangs trails by a pixel; what it leaves is empty
        const fromX = x - lagX;
        const trail = (y - lagY) * HERO_HEAD_W + fromX;
        if (fromX >= 0 && fromX < HERO_HEAD_W && head.loose[trail] === 1 && (head.col[h] < 0 || head.loose[h] === 1)) at = trail;
        else if (head.loose[h] === 1 && y > LOOSE_FROM_ROW) continue;
      }
      const c = head.col[at];
      if (c < 0) continue;
      const sx = flip ? hx - (x - HERO_HEAD_CX) : hx + (x - HERO_HEAD_CX);
      if (sx < 1 || sx >= BW - 1) continue;
      const i = sy * BW + sx;
      const z = hc[2] + 0.8 * Math.sqrt(Math.max(0, 169 - (sx - hx) * (sx - hx) - (sy - hy) * (sy - hy)));
      if ((GR[i] === G_ARM_R || GR[i] === G_ARM_L) && Z[i] > z + 1) continue;
      OUT[i] = c;
      EDGE[i] = head.edge[at];
      GR[i] = G_HEAD;
      ID[i] = 63;
      Z[i] = z;
      if (sx < bx0) bx0 = sx;
      if (sx > bx1) bx1 = sx;
      if (sy < by0) by0 = sy;
      if (sy > by1) by1 = sy;
    }
  }
  for (let y = by0; y <= by1; y += 1) {
    for (let i = y * BW + bx0, end = y * BW + bx1; i <= end; i += 1) {
      const g = GR[i];
      if (g === 0 || g === G_HEAD) continue;
      if (GR[i - BW] === G_HEAD) OUT[i] = g === G_NECK ? ramps[M_SKIN][1] : ramps[MT[i]][0];
      else if (g === G_SHIRT && GR[i - 2 * BW] === G_HEAD) OUT[i] = ramps[MT[i]][Math.max(1, Math.min(2, TONE[i]))];
    }
  }
  // the collar: a ring round the neck, where it shows
  for (let a = 0; a < 40; a += 1) {
    const th = (a / 40) * Math.PI * 2;
    const ring = add(add(add(nk, up, -1.3 - Math.max(0, Math.sin(th)) * 1.6), lat, Math.cos(th) * 4.6), fwd, Math.sin(th) * 4.2 - 0.1);
    onShirt(add(ring, v(0, 0, 1.5)), ramps[M_ACCENT][3], 3);
  }

  // --- into the cell: the lowest pixel stands on the foot line, a jump leaves it, nothing hangs over the sides
  let minX = BW;
  let maxX = 0;
  let minY = BW;
  let maxY = 0;
  for (let y = by0; y <= by1; y += 1) {
    for (let x = bx0; x <= bx1; x += 1) {
      if (ID[y * BW + x] === 0) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const ground = FOOT - maxY;
  let shiftY = ground - Math.round(lift * K);
  if (minY + shiftY < 1) shiftY = 1 - minY;
  if (shiftY > ground) shiftY = ground;
  if ((pose.air ?? 0) > 0 && shiftY > ground - 1) shiftY = ground - 1;
  let shiftX = -PAD;
  if (minX + shiftX < 1) shiftX = 1 - minX;
  else if (maxX + shiftX > HERO_CELL - 2) shiftX = HERO_CELL - 2 - maxX;
  const pixels = new Int32Array(HERO_CELL * HERO_CELL).fill(-1);
  if (pose.smear) paintSmear(pixels, pose, spec, pal, an, S, shiftX, shiftY);
  let clipped = 0;
  for (let y = minY - 1; y <= maxY + 1; y += 1) {
    const ty = y + shiftY;
    for (let x = minX - 1; x <= maxX + 1; x += 1) {
      const tx = x + shiftX;
      const i = y * BW + x;
      const inside = tx >= 0 && ty >= 0 && tx < HERO_CELL && ty < HERO_CELL;
      if (ID[i] !== 0) {
        if (inside) pixels[ty * HERO_CELL + tx] = OUT[i];
        else clipped += 1;
        continue;
      }
      if (!inside) continue;
      const j = ID[i - BW] !== 0 ? i - BW : ID[i - 1] !== 0 ? i - 1 : ID[i + 1] !== 0 ? i + 1 : ID[i + BW] !== 0 ? i + BW : -1;
      if (j >= 0) pixels[ty * HERO_CELL + tx] = EDGE[j];
    }
  }
  const pelvis = S(an.pelvis);
  return {
    pixels,
    anchors: moveAnchors(an, (pelvis[0] + shiftX) / K - an.pelvis.x, (pelvis[1] + shiftY) / K - an.pelvis.y),
    clipped,
  };
}

/** The sweep of the striking leg: a crescent from where the boot came from, widest and whitest at the boot. */
function paintSmear(
  pixels: Int32Array,
  pose: SdPose,
  spec: SdCharacterSpec,
  pal: HeroPalette,
  an: SdPoseAnchors,
  S: (p: SdScreenPoint) => V,
  shiftX: number,
  shiftY: number,
): void {
  const smear = pose.smear;
  if (!smear) return;
  const right = smear.leg === 'R';
  const cur = right ? pose.legR : pose.legL;
  const hip = S(right ? an.hipR : an.hipL);
  const steps = 90;
  for (let k = 0; k <= steps; k += 1) {
    const t = k / steps;
    const leg: SdLegPose = { hip: lerp(smear.hip, cur.hip, t), knee: lerp(smear.knee, cur.knee, t), ab: cur.ab, toe: cur.toe };
    const a = computePoseAnchors(right ? { ...pose, legR: leg } : { ...pose, legL: leg }, spec.metrics);
    const toe = S(right ? a.toeR : a.toeL);
    const inward = norm(v(hip[0] - toe[0], hip[1] - toe[1], 0));
    const wide = 0.4 + 9 * t ** 1.5;
    for (let d = 0; d <= wide; d += 0.5) {
      const x = Math.round(toe[0] + inward[0] * d + shiftX);
      const y = Math.round(toe[1] + inward[1] * d + shiftY);
      if (x < 0 || y < 0 || x >= HERO_CELL || y > FOOT) continue;
      // the inside of the sweep frays into streaks along the path
      if (d > wide * 0.72 && Math.floor(t * 14) % 2 === 1) continue;
      pixels[y * HERO_CELL + x] = d < wide * 0.5 ? pal.smear[0] : pal.smear[1];
    }
  }
}

/** The frame as a colour grid (tests and tools; the match packs the pixels straight into its strips). */
export function heroFrameGrid(frame: HeroFrame): PixelGrid {
  const g = new PixelGrid(HERO_CELL, HERO_CELL);
  frame.pixels.forEach((c, i) => {
    if (c >= 0) g.set(i % HERO_CELL, Math.floor(i / HERO_CELL), `#${c.toString(16).padStart(6, '0')}`);
  });
  return g;
}
