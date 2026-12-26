/**
 * v15.3 what the coaches wear: 25 outfits as cuts. A cut is the hull of the garment over the body, how wide the
 * sleeves and legs run, and an ink for every piece that says what lies where (a lapel, a button, a stripe).
 * Heights are art pixels over the ground, see `managerFigurePainter`.
 */
import type { ManagerGenderId, ManagerOutfitId } from '../types/game';
import type { HullRow, Ink, Paint, Spot } from './managerFigurePainter';
import type { HeroRamp } from './pitchHeroSpriteRig';

export type ShoeKind = 'dress' | 'trainer' | 'heel' | 'boot' | 'loafer';

/** Every colour an outfit may ask for, already five tones deep. */
export interface WardrobeRamps {
  readonly skin: HeroRamp;
  readonly top: HeroRamp;
  readonly inner: HeroRamp;
  readonly accent: HeroRamp;
  readonly bottom: HeroRamp;
  readonly shoe: HeroRamp;
  readonly kit: HeroRamp;
  readonly trim: HeroRamp;
  readonly white: HeroRamp;
  readonly ink: HeroRamp;
  readonly gold: HeroRamp;
  readonly silver: HeroRamp;
  readonly tights: HeroRamp;
}

export interface Cut {
  readonly torso: readonly HullRow[];
  readonly torsoInk: Paint;
  readonly torsoFold?: (p: Spot) => number;
  readonly square: number;
  /** sleeve radii at the shoulder, the elbow and the cuff, and where along the arm it ends */
  readonly sleeve: readonly [number, number, number];
  readonly sleeveEnd: number;
  readonly sleeveInk: Paint;
  readonly sleeveFold?: (p: Spot) => number;
  /** a collar standing round the neck */
  readonly collar?: { readonly rows: readonly HullRow[]; readonly ink: Paint };
  readonly scarf?: Paint;
  /** the other end of the scarf, thrown over the shoulder and down the back */
  readonly scarfEnd?: boolean;
  /** trouser or leg radii at the hip, the knee, the calf and the hem */
  readonly leg: readonly [number, number, number, number];
  readonly legInk: Paint;
  readonly legFold?: (p: Spot) => number;
  readonly skirt?: { readonly rows: readonly HullRow[]; readonly ink: Paint; readonly fold?: (p: Spot) => number };
  readonly shoe: ShoeKind;
}

type Rows = readonly HullRow[];

/** An athlete who stopped playing: wide shoulders, a deep chest, a narrow waist. */
const HIM: Rows = [
  [54, 4.2, 3.8, -0.4],
  [52.6, 7.2, 4.8, -0.3],
  [51, 10.2, 5.7, -0.1],
  [48.5, 12, 6.6, 0.2],
  [45, 12.5, 7.1, 0.6],
  [41, 11.6, 6.4, 0.5],
  [37, 10.2, 5.7, 0.1],
  [34, 9.8, 5.6, 0],
  [30, 10.1, 6, -0.1],
  [26, 10.5, 6.2, -0.1],
];

/** Slim, upright, a drawn-in waist over the hips. */
const HER: Rows = [
  [52.2, 2.9, 2.8, -0.5],
  [50.8, 5.2, 3.7, -0.4],
  [49.2, 7.4, 4.5, -0.1],
  [46.8, 8.4, 5.1, 0.3],
  [44, 8.3, 5.6, 0.7],
  [41.5, 7.3, 5, 0.5],
  [38, 5.8, 4.2, 0],
  [35, 6.7, 4.8, -0.2],
  [31, 8.5, 5.7, -0.4],
  [27, 8.9, 5.9, -0.4],
];

/** The body's rows down to `hem`, padded, with any rows below the hip added. */
function over(body: Rows, hem: number, pad: number, below: Rows = []): Rows {
  const rows = body.filter((r) => r[0] > hem).map(([u, w, d, f]): HullRow => [u, w + pad * Math.min(1, (54.5 - u) / 5), d + pad * 0.8 * Math.min(1, (54.5 - u) / 5), f]);
  const kept = below.length > 0 ? rows.filter((r) => r[0] > below[0][0] + 1.5) : rows;
  if (below.length > 0) return [...kept, ...below];
  const last = body.findIndex((r) => r[0] <= hem);
  const [a, b] = last > 0 ? [body[last - 1], body[last]] : [body[body.length - 2], body[body.length - 1]];
  const t = Math.min(1, (a[0] - hem) / (a[0] - b[0]));
  return [...kept, [hem, a[1] + (b[1] - a[1]) * t + pad, a[2] + (b[2] - a[2]) * t + pad * 0.8, a[3] + (b[3] - a[3]) * t]];
}

const near = (x: number, at: number, r: number): boolean => Math.abs(x - at) < r;
const dot = (p: Spot, s: number, u: number, r = 0.95): boolean => near(p.s, s, r) && near(p.u, u, r);
const ahead = (p: Spot): boolean => Math.abs(p.a) < 88;

/** The front of a jacket or a coat: the opening, the lapels folded back over it, the edge below the button. */
interface Front {
  /** the height it closes at, and how fast it opens above */
  readonly close: number;
  readonly open: number;
  /** how far the lapel reaches past the opening at the notch */
  readonly lapel: number;
  readonly notch: number;
  readonly lapelRamp: HeroRamp;
  readonly under: Paint;
  /** the overlap's edge, right of the middle in a double-breasted coat */
  readonly edge: number;
  /** how far the skirts of the jacket part below the button */
  readonly cutaway?: number;
  readonly below?: Paint;
}

function front(p: Spot, cloth: HeroRamp, o: Front): Ink | null {
  if (!ahead(p)) return null;
  const w = Math.abs(p.s);
  const v = (p.u - o.close) * o.open;
  if (v > 0) {
    if (w < v) return o.under(p);
    const rise = (p.u - o.close) / (o.notch - o.close);
    const band = p.u < o.notch ? o.lapel * Math.min(1, 0.35 + rise * 0.75) : o.lapel * 0.62;
    if (near(p.u, o.notch, 0.55) && w > v + o.lapel * 0.45 && w < v + o.lapel + 0.4) return [cloth, 0, 0];
    if (w < v + band) return [o.lapelRamp, 1];
    if (w < v + band + 1) return [cloth, 0, 1];
    return null;
  }
  const part = (o.close - 1.5 - p.u) * (o.cutaway ?? 0);
  if (part > 0 && w < part && o.below) return o.below(p);
  if (near(p.s, o.edge + (part > 0 ? part : 0), 0.55)) return [cloth, 0, 1];
  return null;
}

/** A shirt with its collar and a tie: what shows in the opening of a jacket. */
function shirtAndTie(shirt: HeroRamp, tie: HeroRamp, collarAt: number, wide = 1): Paint {
  return (p) => {
    const w = Math.abs(p.s);
    if (p.u > collarAt + 0.4 && w > 1.2 + (p.u - collarAt) * 0.35) return [shirt, 1];
    const knot = near(p.u, collarAt - 0.6, 1.1);
    if (w < (knot ? 1.7 : p.u > collarAt - 2.6 ? 1.05 : (1.15 + (collarAt - p.u) * 0.07) * wide)) return knot ? [tie, 1] : [tie, p.s < 0 ? 1 : 0];
    if (near(p.u, collarAt - 0.1 - w * 0.32, 0.6)) return [shirt, 0, 2];
    return [shirt, 0];
  };
}

const flat = (ramp: HeroRamp, shift = 0): Paint => {
  const ink: Ink = [ramp, shift];
  return () => ink;
};

/** ribbing: alternate lines */
const rib = (ramp: HeroRamp, x: number): Ink => [ramp, Math.floor(x + 100) % 2 === 0 ? 0 : -1];

/** Pressed trousers: a light crease down the front of the leg, folds behind the knee and over the shoe. */
const pressed = (p: Spot): number => {
  const crease = p.fwd > 0 && near(p.out, 0.2, 0.7) ? 0.16 : 0;
  const knee = near(p.t, 0.5, 0.035) ? -0.22 : 0;
  const hem = near(p.t, 0.88, 0.025) && p.out < 0.6 ? -0.3 : 0;
  return crease + knee + hem - (p.out < -1.6 ? 0.16 : 0);
};

const sleeveFolds = (p: Spot): number => (near(p.t, 0.5, 0.04) && p.out < 1.4 ? -0.34 : near(p.t, 0.585, 0.022) && p.out < 0 ? -0.22 : 0) - (near(p.t, 0.12, 0.03) && p.out < -1.5 ? 0.25 : 0);

/** a tailored jacket: drawn in at the waist, a pull at the button */
const tailored = (close: number) => (p: Spot): number => {
  if (Math.abs(p.a) > 90) return near(p.s, 0, 0.6) && p.u < 48 ? -0.3 : 0;
  const pull = p.u < close + 3.4 && p.u > close - 3 && near(Math.abs(p.s) * 0.42, Math.abs(p.u - close), 0.35) && Math.abs(p.s) < 7 ? -0.26 : 0;
  return pull - (near(Math.abs(p.s), 7.4 + (p.u - 36) * 0.12, 0.6) && p.u < 43 && p.u > 31 ? 0.22 : 0);
};

/** the chest and the belly show through a fitted shirt */
const athletic = (p: Spot): number => {
  if (Math.abs(p.a) > 90) return near(p.s, 0, 0.7) && p.u < 47 ? -0.32 : near(Math.abs(p.s), 5.5 - (47 - p.u) * 0.16, 0.7) && p.u > 41 && p.u < 47 ? -0.24 : 0;
  const w = Math.abs(p.s);
  const chest = near(p.u, 42.6 + Math.max(0, w - 6) * 0.45, 0.75) && w > 1.6 && w < 9.4 ? -0.4 : 0;
  const middle = near(p.s, 0, 0.6) && p.u < 47 && p.u > 33 ? -0.12 : 0;
  const waist = near(p.u, 34.4 + w * 0.12, 0.5) && w > 3.4 ? -0.24 : 0;
  return chest + middle + waist;
};

const softWaist = (p: Spot): number => (Math.abs(p.a) > 90 ? (near(p.s, 0, 0.6) && p.u < 48 && p.u > 33 ? -0.26 : 0) : near(Math.abs(p.s), 4.6 + Math.abs(p.u - 38) * 0.2, 0.6) && p.u < 43 && p.u > 33 ? -0.22 : 0);

const coatFolds = (belt: number) => (p: Spot): number => {
  if (p.u > belt) return near(Math.abs(p.s), 8.4, 0.6) && p.u < 45 && p.u > belt + 1 ? -0.2 : 0;
  const drop = belt - p.u;
  const k = Math.abs(p.a) > 90 ? 34 : 27;
  return Math.abs((((Math.abs(p.a) + k / 2) % k) + k) % k - k / 2) < 3.4 + drop * 0.05 && drop > 2 ? -0.3 : 0;
};

/** quilted: rows of down between the seams */
const QUILT = 4.6;
const quilt = (u: number, from: number): number => (((u - from) % QUILT) + QUILT) % QUILT;

function puffer(rows: Rows, from: number, by: number): Rows {
  const out: HullRow[] = [];
  const top = rows[0][0];
  const end = rows[rows.length - 1][0];
  for (let u = top; u > end + 0.4; u -= 0.75) {
    let i = 0;
    while (i < rows.length - 2 && u < rows[i + 1][0]) i += 1;
    const t = (rows[i][0] - u) / (rows[i][0] - rows[i + 1][0]);
    const at = (c: 1 | 2 | 3): number => rows[i][c] + (rows[i + 1][c] - rows[i][c]) * t;
    const swell = Math.sin((Math.PI * quilt(u, from)) / QUILT) ** 0.6 * by * Math.min(1, (top - u) / 3);
    out.push([u, at(1) + swell, at(2) + swell, at(3)]);
  }
  out.push(rows[rows.length - 1]);
  return out;
}

const stand = (u: number, w: number, d: number, drop: number, f = 0): Rows => [
  [u, w, d, f],
  [u - drop * 0.5, w + 0.5, d + 0.4, f],
  [u - drop, w + 1.3, d + 0.9, f],
];

/** The club scarf: bands of the two colours round the neck and down the end. */
const knit = (a: HeroRamp, b: HeroRamp): Paint => (p) => {
  const band = Math.floor(p.t * 11) % 2 === 0 ? a : b;
  return p.t > 0.985 ? [b, -1] : [band, near((p.t * 11) % 1, 0.5, 0.18) ? 0 : Math.floor(p.out) % 2 === 0 ? 0 : -1];
};

export function cutOf(outfit: ManagerOutfitId, gender: ManagerGenderId, c: WardrobeRamps): Cut {
  const her = gender === 'female';
  const body = her ? HER : HIM;
  const slacks: Cut['leg'] = her ? [4.5, 3.3, 3, 3.3] : [5.1, 4.1, 3.8, 3.8];
  const trousers = { leg: slacks, legInk: flat(c.bottom), legFold: pressed };
  const arm: Cut['sleeve'] = her ? [3.5, 2.8, 2.5] : [4.7, 3.8, 3.2];
  const cuffed = (cloth: HeroRamp, shirt: HeroRamp, button: HeroRamp): Paint => (p) =>
    p.t > 0.965 ? [shirt, 0] : p.t > 0.9 && near(p.fwd, -1.4, 0.8) && p.out > 0.5 ? [button, 0] : [cloth, 0];
  const collarAt = her ? 48.4 : 50.2;
  const closeAt = her ? 38.5 : 37.5;

  const suit = (o: {
    lapel?: HeroRamp;
    under: Paint;
    buttons: HeroRamp;
    square?: HeroRamp;
    close?: number;
    hem?: number;
    pocket?: HeroRamp;
    extra?: (p: Spot) => Ink | null;
    lapelWidth?: number;
  }): Pick<Cut, 'torso' | 'torsoInk' | 'torsoFold' | 'square' | 'sleeve' | 'sleeveEnd' | 'sleeveInk' | 'sleeveFold'> => {
    const close = o.close ?? closeAt;
    const f: Front = {
      close,
      open: her ? 0.34 : 0.4,
      lapel: o.lapelWidth ?? (her ? 2.6 : 3.4),
      notch: her ? 45.5 : 46.5,
      lapelRamp: o.lapel ?? c.top,
      under: o.under,
      edge: 0.5,
      cutaway: her ? 0.34 : 0.3,
      below: flat(c.bottom, -1),
    };
    const hem = o.hem ?? (her ? 29.5 : 26);
    return {
      torso: over(body, hem, 0.35),
      square: her ? 2.2 : 2.5,
      torsoInk: (p) => {
        const extra = o.extra?.(p);
        if (extra) return extra;
        const w = Math.abs(p.s);
        if (ahead(p)) {
          if (dot(p, 0, close - 0.6, 0.9)) return [o.buttons, 1];
          if (o.square && p.s > (her ? 4 : 5.6) && p.s < (her ? 6.4 : 8.6) && p.u > 43.6 && p.u < 45.4) return p.u > 44.4 ? [o.square, 1] : [c.top, 0, 1];
          const got = front(p, c.top, f);
          if (got) return got;
        } else if (near(p.s, 0, 0.6) && p.u < hem + 5) return [c.top, 0, 0];
        const flap = hem + (her ? 4 : 5.4);
        if (Math.abs(p.a) > 28 && Math.abs(p.a) < 84 && w > 3 && p.u < flap && p.u > flap - 1.8) return p.u > flap - 1 ? [o.pocket ?? c.top, o.pocket ? 1 : 0, o.pocket ? undefined : 0] : [o.pocket ?? c.top, 1];
        return [c.top, 0];
      },
      torsoFold: tailored(close),
      sleeve: arm,
      sleeveEnd: 1,
      sleeveInk: cuffed(c.top, c.inner, o.buttons),
      sleeveFold: sleeveFolds,
    };
  };

  /** a coat to the knee: double-breasted, a belt if it has one */
  const coat = (o: { hem: number; belt?: HeroRamp; buckle?: HeroRamp; buttons: HeroRamp; under: Paint; epaulettes?: HeroRamp; flare: number; lapel?: HeroRamp; plain?: boolean }) => {
    const belt = her ? 37.6 : 36;
    const f: Front = {
      close: belt + (o.plain ? 2 : 4.6),
      open: her ? 0.42 : 0.5,
      lapel: her ? 3 : 4,
      notch: her ? 46 : 47,
      lapelRamp: o.lapel ?? c.top,
      under: o.under,
      edge: o.plain ? 0.5 : her ? 2.6 : 3.4,
      cutaway: 0.05,
      below: flat(c.bottom, -1),
    };
    const [w, d] = her ? [8.9, 6.1] : [11, 6.8];
    const torso = over(body, 30, 0.8, [
      [30, w + 0.6, d + 0.6, -0.2],
      [24, w + 0.5 + o.flare * 0.6, d + 0.7 + o.flare * 0.5, -0.2],
      [o.hem, w + 0.8 + o.flare, d + 0.9 + o.flare * 0.8, -0.2],
    ]);
    const paint: Paint = (p) => {
      const w0 = Math.abs(p.s);
      if (o.belt && near(p.u, belt, 1.35)) {
        if (ahead(p) && near(p.s, 0, 1.9)) return near(p.s, 0, 0.9) && near(p.u, belt, 0.6) ? [o.belt, 0, 1] : [o.buckle ?? o.belt, 1];
        return [o.belt, p.u > belt + 0.4 ? 1 : 0];
      }
      if (o.belt && ahead(p) && p.u < belt && p.u > belt - 6 && near(p.s, -2.6 - (belt - p.u) * 0.12, 1)) return [o.belt, 0];
      if (o.belt && near(p.u, belt - 1.8, 0.5)) return [c.top, 0, 1];
      if (ahead(p)) {
        const bs = her ? 3 : 4;
        const rows = o.plain ? [belt - 0.4, belt - 5.4] : [belt + 7.4, belt + 3, belt - 4.4];
        for (const u of rows) {
          if (o.plain ? dot(p, 1.6, u, 0.9) : dot(p, bs, u, 0.9) || dot(p, -bs, u, 0.9)) return [o.buttons, 1];
        }
        const got = front(p, c.top, f);
        if (got) return got;
        // a storm flap over his right shoulder
        if (o.epaulettes && p.s < 0 && near(p.u, 43.4 + (w0 - 5) * 0.12, 0.5) && w0 > 5) return [c.top, 0, 1];
      } else {
        if (o.epaulettes && near(p.u, 43 - Math.max(0, 5 - w0) * 0.2, 0.5)) return [c.top, 0, 1];
        if (near(p.s, 0, 0.6) && p.u < belt - 6) return [c.top, 0, 0];
      }
      if (Math.abs(p.a) > 34 && Math.abs(p.a) < 80 && near(p.u, belt - 7 + (w0 - 7) * 0.5, 0.6)) return [c.top, 0, 1];
      if (p.u < o.hem + 1.1) return [c.top, -1];
      return [c.top, 0];
    };
    return {
      torso,
      square: her ? 2.2 : 2.5,
      torsoInk: paint,
      torsoFold: coatFolds(belt),
      sleeve: (her ? [3.9, 3.2, 3] : [5, 4.2, 3.7]) as Cut['sleeve'],
      sleeveEnd: 1,
      sleeveInk: ((p) => {
        if (o.epaulettes && p.t < 0.13 && near(p.fwd, 0.5, 1.6)) return p.t > 0.1 ? [o.buttons, 0] : [c.top, 1];
        if (o.epaulettes && near(p.t, 0.86, 0.022)) return [c.top, 0, 1];
        return [c.top, 0];
      }) as Paint,
      sleeveFold: sleeveFolds,
    };
  };

  const track = (): Cut => {
    const zipTop = her ? 52 : 54;
    return {
      torso: over(body, her ? 30 : 27.5, her ? 0.5 : 0.7),
      square: 2.3,
      torsoInk: (p) => {
        const hem = her ? 30 : 27.5;
        if (p.u < hem + 2.4) return rib(c.top, p.s);
        if (ahead(p)) {
          if (near(p.s, 0, 0.6)) return p.u > zipTop - 5 && near(p.u, zipTop - 5.6, 0.5) ? [c.silver, 1] : [c.trim, 0];
          if (near(p.s, her ? 4.4 : 5.6, 1.3) && near(p.u, her ? 45 : 45.8, 1.4)) return [c.gold, near(p.u, 46.4, 0.7) ? 1 : 0];
          if (near(p.s, her ? -4.4 : -5.6, 1.5) && near(p.u, her ? 45 : 45.8, 0.6)) return [c.trim, 0];
        } else if (Math.abs(p.s) < 5 && near(p.u, 46, 1) && Math.floor(Math.abs(p.s) + 0.5) % 3 !== 2) return [c.trim, 0];
        // a yoke of the second colour over the shoulders
        const yoke = (her ? 47.6 : 49) + Math.abs(p.s) * 0.12;
        if (near(p.u, yoke, 0.6) && Math.abs(p.s) > 1.4) return [c.trim, 0];
        return [c.top, 0];
      },
      torsoFold: her ? softWaist : athletic,
      sleeve: arm,
      sleeveEnd: 1,
      sleeveInk: (p) => (p.t > 0.92 ? rib(c.top, p.t * 40) : p.out > 0 && near(p.fwd, 0.2, 0.8) ? [c.trim, 0] : [c.top, 0]),
      sleeveFold: sleeveFolds,
      collar: { rows: her ? stand(54, 3.8, 3.5, 3.2, -0.3) : stand(56, 5.4, 5, 3.4, -0.2), ink: (p) => (near(p.s, 0, 0.6) && ahead(p) ? [c.trim, 0] : p.t < 0.3 ? [c.trim, 0] : [c.top, 0]) },
      leg: her ? [4.4, 3.2, 3, 2.6] : [5, 4.1, 3.7, 3.1],
      legInk: (p) => (p.out > 0.6 && near(p.fwd, 0, 1) ? [c.trim, 0] : p.t > 0.95 ? rib(c.bottom, p.out) : [c.bottom, 0]),
      legFold: (p) => (near(p.t, 0.52, 0.03) ? -0.24 : near(p.t, 0.9, 0.02) ? -0.24 : 0),
      shoe: 'trainer',
    };
  };

  const polo = (): Cut => ({
    torso: over(body, her ? 33 : 27, 0.15),
    square: 2.3,
    torsoInk: (p) => {
      if (ahead(p)) {
        const neck = her ? 50.4 : 51.6;
        if (p.u > neck - 6 && near(p.s, 0, 0.6)) return p.u > neck - 1.8 ? [c.skin, -1] : [c.trim, 0];
        if (dot(p, 0, neck - 3.6, 0.5)) return [c.trim, 1];
        if (near(p.s, her ? 4 : 5.6, 1.1) && near(p.u, her ? 45 : 45.6, 1.3)) return [c.gold, p.u > 45.6 ? 1 : 0];
      }
      if (p.u < (her ? 33 : 27) + 1) return [c.top, -1];
      return [c.top, 0];
    },
    torsoFold: her ? softWaist : athletic,
    sleeve: her ? [3.3, 3, 2.8] : [4.9, 4.7, 4.5],
    sleeveEnd: her ? 0.34 : 0.42,
    sleeveInk: (p) => (p.t > (her ? 0.28 : 0.35) ? [c.trim, 0] : [c.top, 0]),
    collar: {
      rows: her ? stand(52.8, 3.9, 3.6, 3, -0.2) : stand(55, 5.4, 5, 3.6, -0.2),
      ink: (p) => (ahead(p) && Math.abs(p.s) < 0.6 + (p.t < 0.5 ? 1.6 - p.t * 2 : 0) ? [c.skin, -1] : near(p.t, 0.86, 0.16) ? [c.top, 0] : [c.trim, 0]),
    },
    ...(her
      ? {
          leg: [3.8, 2.7, 2.9, 1.9] as Cut['leg'],
          legInk: ((p) => (p.t > 0.74 ? (near(p.t, 0.77, 0.02) ? [c.kit, 0] : [c.white, 0]) : [c.skin, 0])) as Paint,
          skirt: {
            rows: [
              [36, 6.7, 4.8, -0.1],
              [33, 7.9, 5.6, -0.2],
              [28, 10, 7, -0.2],
              [22, 11.8, 8.2, -0.2],
            ] as Rows,
            ink: ((p) => (p.u < 23.2 ? [c.kit, 0] : p.u > 34.6 ? [c.bottom, 1] : [c.bottom, 0])) as Paint,
            fold: (p: Spot) => (p.u < 34.6 ? ((((p.a + 360) % 16) + 16) % 16 < 5 ? -0.42 : 0.1) : 0),
          },
        }
      : trousers),
    shoe: 'trainer',
  });

  const cardigan = (vintage: boolean): Cut => {
    const hem = her ? 28 : 27;
    const close = her ? 36 : 38;
    const v = (u: number): number => (her && !vintage ? 2.4 + Math.max(0, u - 40) * 0.12 : Math.max(0, (u - close) * (her ? 0.3 : 0.36)));
    const tee = her && !vintage;
    return {
      torso: over(body, hem, 0.6),
      square: 2.3,
      torsoInk: (p) => {
        const w = Math.abs(p.s);
        if (p.u < hem + 2.2 && !(tee && ahead(p) && w < 2.4)) return rib(c.top, p.s);
        if (ahead(p)) {
          const open = v(p.u);
          if (w < open) {
            if (tee) return p.u > 49.6 ? [c.skin, 0] : near(p.u, 49.4, 0.5) ? [c.inner, 0, 2] : p.u < 35 ? [c.bottom, 0] : [c.inner, 0];
            if (vintage && !her && p.u < collarAt && w < 1.3) return [c.accent, p.s < 0 ? 1 : 0];
            if (p.u > collarAt - 0.6) return w > 1.1 ? [c.inner, 1] : vintage && !her ? [c.accent, 1] : [c.skin, 0];
            return near(p.s, 0, 0.55) ? [c.inner, 0, 2] : [c.inner, 0];
          }
          if (w < open + 1.7) {
            const step = her ? 4.2 : 4;
            const at = (((p.u - 30.5) % step) + step) % step;
            if ((tee ? p.s > 0 : near(p.s, open > 0 ? open + 0.9 : 0, 0.9)) && p.u < (tee ? 47 : close + 1) && at < 1.3 && near(w, open + 0.9, 0.7)) return [c.accent, 1];
            return [c.top, 1];
          }
          if (w < open + 2.6) return [c.top, 0, 1];
          if (Math.abs(p.a) > 24 && Math.abs(p.a) < 70 && near(p.u, hem + 7.4, 0.55)) return [c.top, 0, 1];
        }
        // cables
        if (vintage && p.u < 47) return [c.top, near(w, 7.4, 0.9) && Math.floor(p.u * 0.6) % 2 === 0 ? 1 : near(w, 6, 0.5) || near(w, 8.8, 0.5) ? -1 : 0];
        return [c.top, 0];
      },
      torsoFold: softWaist,
      sleeve: her ? [3.7, 3, 2.8] : [4.8, 4, 3.6],
      sleeveEnd: 1,
      sleeveInk: (p) => (p.t > 0.9 ? rib(c.top, p.t * 40) : vintage && near(p.t, 0.36, 0.03) && !her ? [c.accent, 0] : [c.top, 0]),
      sleeveFold: sleeveFolds,
      ...trousers,
      shoe: her ? 'loafer' : 'dress',
    };
  };

  const down = (): Cut => {
    const hem = her ? 30 : 26.5;
    const padded = puffer(over(body, hem, her ? 1.5 : 1.8), hem, her ? 1 : 1.25);
    const seam = (p: Spot): Ink | null => {
      const q = quilt(p.u, hem);
      return q < 0.75 ? [c.top, 0, 1] : q > 3.1 && q < 4.2 ? [c.top, 1] : null;
    };
    return {
      torso: padded,
      square: 2.3,
      torsoInk: (p) => {
        if (ahead(p) && near(p.s, 0, 1.1)) return near(p.s, 0, 0.6) ? [c.silver, 0] : [c.top, 0, 1];
        if (ahead(p) && near(p.s, her ? 5 : 6.4, 1.2) && near(p.u, hem + 18.4, 1.2)) return [c.trim, 0];
        if (ahead(p) && near(Math.abs(p.s), her ? 5 : 6.6, 0.55) && p.u < hem + 9 && p.u > hem + 4) return [c.top, 0, 1];
        return seam(p) ?? [c.top, 0];
      },
      sleeve: her ? [4.4, 3.8, 3.3] : [5.9, 5.1, 4.4],
      sleeveEnd: 1,
      sleeveInk: (p) => {
        const q = (p.t * 6.2) % 1;
        return p.t > 0.94 ? [c.top, -1] : q < 0.17 ? [c.top, 0, 1] : q > 0.3 && q < 0.55 && p.out > 0 ? [c.top, 1] : [c.top, 0];
      },
      collar: {
        rows: her ? stand(55, 5.4, 5, 4.4, -0.2) : stand(57, 7, 6.4, 4.6, -0.2),
        ink: (p) => (ahead(p) && near(p.s, 0, 1.1) ? (near(p.s, 0, 0.6) ? [c.silver, 0] : [c.top, 0, 1]) : p.t < 0.2 ? [c.top, 1] : near(p.t, 0.6, 0.12) ? [c.top, 0, 1] : [c.top, 0]),
      },
      ...trousers,
      leg: her ? [4.3, 3, 2.8, 2.6] : trousers.leg,
      shoe: her ? 'trainer' : 'dress',
    };
  };

  switch (outfit) {
    case 'navy_coat': {
      const neck: Paint = (p) => (near((p.u * 0.9) % 2, 1, 0.45) ? [c.inner, 1] : [c.inner, 0]);
      return { ...coat({ hem: 16, buttons: c.accent, under: neck, flare: 0.9 }), collar: { rows: stand(56, 5, 4.7, 4.6, -0.1), ink: (p) => rib(c.inner, p.s) }, ...trousers, shoe: 'dress' };
    }
    case 'team_tracksuit':
    case 'female_tracksuit':
      return track();
    case 'casual_shirt':
      return {
        torso: over(body, 30, 0),
        square: 2.4,
        torsoInk: (p) => {
          if (p.u < 32.2) return ahead(p) && near(p.s, 0, 1.4) ? (near(p.s, 0, 0.6) ? [c.shoe, 0, 1] : [c.silver, 1]) : near(Math.abs(p.s), 5.6, 0.7) ? [c.bottom, 0] : [c.shoe, 0];
          if (ahead(p)) {
            const w = Math.abs(p.s);
            const v = (p.u - 46.4) * 0.42;
            if (v > 0 && w < v) return [c.skin, near(p.s, 0, 0.6) ? -1 : 0];
            if (v > 0 && w < v + 1.6) return [c.top, 1];
            if (v > 0 && w < v + 2.6) return [c.top, 0, 2];
            for (const u of [44.6, 41, 37.4, 33.8]) if (dot(p, 0, u, 0.6)) return [c.silver, -1];
            if (near(p.s, 1.6, 0.5)) return [c.top, 0, 2];
            if (near(p.s, 6, 2) && near(p.u, 44.6, 0.5)) return [c.top, 0, 2];
          } else if (near(p.u, 48.6, 0.5)) return [c.top, 0, 2];
          return [c.top, 0];
        },
        torsoFold: athletic,
        sleeve: [4.7, 4.2, 4],
        sleeveEnd: 0.56,
        sleeveInk: (p) => (p.t > 0.47 ? (near(p.t, 0.48, 0.016) ? [c.top, 0, 2] : [c.top, 1]) : [c.top, 0]),
        collar: { rows: stand(55, 5.3, 4.9, 3.4, -0.2), ink: (p) => (ahead(p) && Math.abs(p.s) < 2.8 ? [c.skin, -1] : [c.top, 1]) },
        ...trousers,
        shoe: 'dress',
      };
    case 'puffer_jacket':
    case 'female_puffer':
      return down();
    case 'tuxedo': {
      const shirt = shirtAndTie(c.white, c.white, collarAt);
      const under: Paint = (p) => {
        const w = Math.abs(p.s);
        if (near(p.u, collarAt - 0.6, 0.5 + w * 0.34) && w < 4) return w < 0.9 ? [c.ink, 1] : [c.ink, 0];
        if (p.u < collarAt - 2.4 && near(p.s, 0, 0.6) && near((p.u * 0.36) % 1, 0.5, 0.16)) return [c.ink, 0];
        if (p.u < collarAt - 2 && w > 1.4 && Math.floor(w) % 2 === 0) return [c.white, -1];
        return p.u < collarAt - 1.4 && w < 1.2 ? [c.white, 0] : shirt(p);
      };
      return {
        ...suit({ lapel: c.silver, under, buttons: c.ink, square: c.accent, close: 38.5, lapelWidth: 3.6 }),
        ...trousers,
        legInk: (p) => (p.out > 0.8 && near(p.fwd, 0, 0.7) ? [c.silver, 0] : [c.bottom, 0]),
        shoe: 'dress',
      };
    }
    case 'sweater_vest': {
      const under = shirtAndTie(c.white, c.kit, collarAt);
      return {
        torso: over(body, 28, 0.4),
        square: 2.4,
        torsoInk: (p) => {
          const w = Math.abs(p.s);
          if (p.u < 30.4) return rib(c.top, p.s);
          if (ahead(p)) {
            const v = (p.u - 41.6) * 0.46;
            if (v > 0 && w < v) return under(p);
            if (v > 0 && w < v + 1.5) return [c.top, -1];
            // argyle down the front
            const x = Math.abs((((p.s + 4) % 8) + 8) % 8 - 4);
            const y = Math.abs((((p.u - 34) % 9) + 9) % 9 - 4.5);
            if (p.u < 47 && x / 4 + y / 4.5 < 0.72) return [c.top, 1];
            if (p.u < 47 && near(x / 4 + y / 4.5, 1, 0.13)) return [c.accent, 0, 2];
          }
          if (w > 10.6 && p.u > 41) return [c.top, -1];
          return [c.top, 0];
        },
        torsoFold: softWaist,
        sleeve: [4.4, 3.8, 3.1],
        sleeveEnd: 1,
        sleeveInk: (p) => (p.t > 0.92 ? [c.white, near(p.t, 0.93, 0.012) ? -1 : 1] : [c.white, 0]),
        sleeveFold: sleeveFolds,
        ...trousers,
        shoe: 'dress',
      };
    }
    case 'leather_jacket':
      return {
        torso: over(body, 28.5, 0.5),
        square: 2.4,
        torsoInk: (p) => {
          const w = Math.abs(p.s);
          if (p.u < 30.6) return near(p.s, 3, 0.9) && ahead(p) ? [c.silver, 1] : [c.top, 0, Math.abs(p.s) % 3 < 1 ? 1 : 2];
          if (ahead(p)) {
            const v = (p.u - 38) * 0.36;
            if (v > 0 && w < v) return p.u > 50 ? [c.skin, 0] : near(p.u, 49.6, 0.55) ? [c.white, 0, 2] : [c.white, 0];
            if (v > 0 && w < v + 3.4) return w > v + 2.4 ? [c.top, 0, 0] : dot(p, p.s < 0 ? -(v + 1.4) : v + 1.4, 47.4, 0.6) ? [c.silver, 1] : [c.top, 1];
            if (p.u < 38 && near(p.s, 1 + (38 - p.u) * 0.2, 0.6)) return [c.silver, 1];
            if (near(p.u, 36 + p.s * 0.35, 0.55) && p.s < -3.4 && p.s > -8.4) return [c.silver, 0];
            if (near(p.u, 44.5 - p.s * 0.1, 0.5) && p.s > 6.4 && p.s < 10) return [c.silver, 0];
          } else if (near(p.u, 47.6, 0.5) || (near(Math.abs(p.s), 6.4, 0.5) && p.u < 47)) return [c.top, 0, 1];
          return [c.top, 0];
        },
        // leather takes the light in hard bright patches
        torsoFold: (p) => athletic(p) * 0.6 + (near(p.s, -8 + (p.u - 40) * 0.1, 1) && p.u > 34 ? 0.5 : 0),
        sleeve: [4.9, 4, 3.4],
        sleeveEnd: 1,
        sleeveInk: (p) => (p.t < 0.09 ? [c.top, 1] : near(p.t, 0.9, 0.03) && p.out > 0 ? [c.silver, 0] : near(p.t, 0.42, 0.015) || near(p.t, 0.5, 0.015) ? [c.top, 0, 1] : [c.top, 0]),
        sleeveFold: (p) => sleeveFolds(p) + (near(p.out, 1.2, 0.8) && p.fwd > 0 && Math.sin(p.t * 34) > -0.2 ? 0.45 : 0),
        ...trousers,
        shoe: 'boot',
      };
    case 'team_polo':
    case 'female_team_polo':
      return polo();
    case 'champ_trench':
    case 'female_champ_trench': {
      const under = her ? shirtAndTie(c.inner, c.inner, collarAt) : shirtAndTie(c.white, c.inner, collarAt);
      return { ...coat({ hem: her ? 18 : 16.5, belt: c.shoe, buckle: c.gold, buttons: c.gold, under, epaulettes: c.gold, flare: her ? 2 : 1.4 }), ...trousers, shoe: her ? 'heel' : 'dress' };
    }
    case 'gold_lapel_suit':
    case 'female_gold_lapel_suit':
      return {
        ...suit({ lapel: c.gold, under: her ? (p) => (p.u > 47.5 && Math.abs(p.s) < 2 ? [c.skin, 0] : [c.inner, 0]) : shirtAndTie(c.white, c.ink, collarAt), buttons: c.gold, square: c.gold, pocket: c.gold }),
        ...trousers,
        legInk: (p) => (p.out > 0.8 && near(p.fwd, 0, 0.7) ? [c.gold, -1] : [c.bottom, 0]),
        shoe: her ? 'heel' : 'dress',
      };
    case 'vintage_cardigan':
    case 'female_vintage_cardigan':
      return cardigan(true);
    case 'female_cardigan':
      return cardigan(false);
    case 'heritage_scarf_coat':
    case 'female_heritage_scarf_coat':
    case 'female_coat_scarf': {
      const under = flat(c.ink, 1);
      const bare = her;
      return {
        ...coat({ hem: her ? 18 : 16, buttons: outfit === 'female_coat_scarf' ? c.silver : c.shoe, under, flare: her ? 1.8 : 1, plain: outfit !== 'female_coat_scarf' }),
        scarf: outfit === 'female_coat_scarf' ? (p) => (p.t > 0.96 ? [c.accent, Math.floor(p.out + 9) % 2 === 0 ? 0 : -1] : [c.inner, Math.floor(p.t * 26) % 3 === 0 ? -1 : 0]) : knit(c.inner, c.accent),
        scarfEnd: outfit !== 'female_coat_scarf',
        leg: bare ? [3.8, 2.7, 3, 2] : slacks,
        legInk: flat(bare ? c.tights : c.bottom),
        legFold: bare ? undefined : pressed,
        shoe: bare ? 'boot' : 'dress',
      };
    }
    case 'female_trench':
      return {
        ...coat({ hem: 18.5, belt: c.accent, buckle: c.gold, buttons: c.accent, under: (p) => (p.u > 48 ? [c.skin, 0] : [c.inner, 1]), epaulettes: c.accent, flare: 3 }),
        leg: [3.8, 2.7, 3, 2],
        legInk: flat(c.tights),
        shoe: 'boot',
      };
    case 'female_knit_skirt':
      return {
        torso: over(body, 34, 0.35),
        square: 2.2,
        torsoInk: (p) => {
          if (p.u < 36) return rib(c.top, p.s);
          if (ahead(p)) {
            // a silk ribbon at the neck
            if (near(p.u, 48.6, 1.1) && near(p.s, 0, 0.9)) return [c.accent, 1];
            if (near(p.u, 48.8, 0.5 + Math.abs(p.s) * 0.26) && Math.abs(p.s) < 3.8) return [c.accent, 0];
            if (p.u < 48 && p.u > 43.4 && near(Math.abs(p.s), 0.5 + (48 - p.u) * 0.32, 0.6)) return [c.accent, 0];
          }
          const w = Math.abs(p.s);
          return [c.top, near(w, 3, 0.5) || near(w, 6, 0.5) ? -1 : near(w, 4.5, 0.9) && Math.floor(p.u * 0.6) % 2 === 0 ? 1 : 0];
        },
        torsoFold: softWaist,
        sleeve: [3.8, 3.4, 3.2],
        sleeveEnd: 1,
        sleeveInk: (p) => (p.t > 0.9 ? rib(c.top, p.t * 40) : [c.top, 0]),
        sleeveFold: sleeveFolds,
        collar: { rows: stand(53, 3.9, 3.6, 2.8, -0.2), ink: flat(c.white, 1) },
        skirt: {
          rows: [
            [36.6, 6.4, 4.7, -0.1],
            [33, 8, 5.8, -0.2],
            [27, 10.2, 7.2, -0.2],
            [19, 12, 8.4, -0.2],
          ],
          ink: (p) => (near(p.u, 21.4, 0.55) ? [c.trim, 0] : p.u > 34.8 ? [c.bottom, 1] : [c.bottom, 0]),
          fold: (p) => (p.u < 34.6 ? ((((p.a + 360) % 24) + 24) % 24 < 6 ? -0.36 : 0.06) : 0),
        },
        leg: [3.8, 2.7, 3, 2],
        legInk: flat(c.tights),
        shoe: 'boot',
      };
    case 'female_blazer':
      return {
        ...suit({ under: (p) => (p.u > 47 && Math.abs(p.s) < (p.u - 46) * 0.42 ? [c.skin, 0] : near(p.s, 0, 0.55) ? [c.inner, 0, 2] : [c.inner, 0]), buttons: c.gold, square: c.accent, hem: 30 }),
        leg: [3.8, 2.7, 2.9, 1.9],
        legInk: flat(c.skin),
        skirt: {
          rows: [
            [36, 6.4, 4.6, -0.1],
            [32, 8.2, 5.6, -0.3],
            [27, 8.9, 6, -0.4],
            [19.5, 8, 5.6, -0.2],
          ],
          ink: (p) => (!ahead(p) && near(p.s, 0, 0.6) && p.u < 23.5 ? [c.bottom, 0, 0] : p.u < 20.5 ? [c.bottom, -1] : [c.bottom, 0]),
          fold: (p) => (near(p.u, 28.6 - Math.abs(p.s) * 0.18, 0.5) && ahead(p) ? -0.24 : 0),
        },
        shoe: 'heel',
      };
    default:
      return { ...suit({ under: shirtAndTie(c.white, c.accent, collarAt), buttons: c.ink, square: c.accent }), ...trousers, shoe: her ? 'heel' : 'dress' };
  }
}
