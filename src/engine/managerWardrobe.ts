/**
 * v15.3 what the coaches wear: 35 outfits as cuts, all close to the body. A cut is the hull of the garment, how
 * wide the sleeves and legs run, and an ink for every piece that says what lies where (a lapel, a button, a
 * stripe). An open coat has a real gap down its front with the clothes under it a hull of their own.
 * Heights are art pixels over the ground, see `managerFigurePainter`: his shoulders are at 52, his waist at 41;
 * hers at 52 and 42.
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

export interface Garment {
  readonly rows: readonly HullRow[];
  readonly ink: Paint;
  readonly fold?: (p: Spot) => number;
}

export interface Cut {
  readonly torso: readonly HullRow[];
  readonly torsoInk: Paint;
  readonly torsoFold?: (p: Spot) => number;
  readonly square: number;
  /** worn open: half the width of the gap down the front at a height */
  readonly gap?: (u: number) => number;
  /** what shows in the gap: a shirt or a dress */
  readonly inner?: Garment;
  /** sleeve radii at the shoulder, the elbow and the cuff, and where along the arm it ends (0 for none) */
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
  readonly skirt?: Garment;
  readonly shoe: ShoeKind;
}

type Rows = readonly HullRow[];

/** An athlete who stopped playing: wide shoulders, a deep chest, a narrow waist. */
const HIM: Rows = [
  [58.4, 3.8, 3.4, -0.5],
  [57, 6.4, 4.3, -0.4],
  [55.4, 9.2, 5, -0.1],
  [52.8, 10.8, 5.8, 0.2],
  [49, 11, 6.3, 0.6],
  [45, 9.9, 5.7, 0.4],
  [41, 8.2, 4.8, 0],
  [38, 7.9, 4.7, 0],
  [34.5, 8.3, 5.1, -0.2],
  [30, 8.6, 5.2, -0.2],
];

/** Slim, upright, long in the leg, the waist high and drawn in. */
const HER: Rows = [
  [56.6, 2.4, 2.2, -0.9],
  [55.2, 4.4, 2.9, -0.9],
  [53.8, 6.2, 3.4, -0.7],
  [51.4, 7, 3.9, -0.1],
  [48.4, 6.8, 4.4, 0.8],
  [45.6, 5.3, 3.5, 0.8],
  [42.4, 4.1, 2.8, 0.6],
  [39.4, 5.6, 3.7, -0.2],
  [36, 7.5, 4.4, -0.7],
  [32.5, 8, 4.5, -0.7],
];

/** The body's rows down to `hem`, padded, with any rows below the hip added. */
function over(body: Rows, hem: number, pad: number, below: Rows = []): Rows {
  const top = body[0][0];
  const by = (u: number): number => pad * Math.min(1, (top - u) / 5);
  const rows = body.filter((r) => r[0] > hem).map(([u, w, d, f]): HullRow => [u, w + by(u), d + by(u) * 0.8, f]);
  if (below.length > 0) return [...rows.filter((r) => r[0] > below[0][0] + 1.5), ...below];
  const last = body.findIndex((r) => r[0] <= hem);
  const [a, b] = last > 0 ? [body[last - 1], body[last]] : [body[body.length - 2], body[body.length - 1]];
  const t = Math.min(1, (a[0] - hem) / (a[0] - b[0]));
  return [...rows, [hem, a[1] + (b[1] - a[1]) * t + pad, a[2] + (b[2] - a[2]) * t + pad * 0.8, a[3] + (b[3] - a[3]) * t]];
}

/** A skirt from her waist: close over the hip, then as wide as it flares. */
const skirtRows = (hem: number, flare: number, waist = 40.6): Rows => [
  [waist, 4.7, 3.3, 0.2],
  [38.6, 6.2, 3.9, -0.4],
  [36, 7.5 + flare * 0.25, 4.6 + flare * 0.2, -0.8],
  [32.5, 8 + flare * 0.45, 4.7 + flare * 0.45, -0.8],
  [hem, 7 + flare * 0.95, 4.1 + flare * 0.8, -0.5],
];

const near = (x: number, at: number, r: number): boolean => Math.abs(x - at) < r;
const dot = (p: Spot, s: number, u: number, r = 0.95): boolean => near(p.s, s, r) && near(p.u, u, r);
const ahead = (p: Spot): boolean => Math.abs(p.a) < 88;
const flat = (ramp: HeroRamp, shift = 0): Paint => {
  const ink: Ink = [ramp, shift];
  return () => ink;
};

/** The front of a buttoned jacket: the opening, the lapels folded back over it, the edge below the button. */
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

function lapelled(p: Spot, cloth: HeroRamp, lapelRamp: HeroRamp, v: number, close: number, notch: number, lapel: number): Ink | null {
  const w = Math.abs(p.s);
  const rise = (p.u - close) / (notch - close);
  const band = p.u < notch ? lapel * Math.min(1, 0.35 + rise * 0.75) : lapel * 0.62;
  if (near(p.u, notch, 0.55) && w > v + lapel * 0.45 && w < v + lapel + 0.4) return [cloth, 0, 0];
  if (w < v + band) return [lapelRamp, 1];
  return w < v + band + 1 ? [cloth, 0, 1] : null;
}

function front(p: Spot, cloth: HeroRamp, o: Front): Ink | null {
  if (!ahead(p)) return null;
  const w = Math.abs(p.s);
  const v = (p.u - o.close) * o.open;
  if (v > 0) return w < v ? o.under(p) : lapelled(p, cloth, o.lapelRamp, v, o.close, o.notch, o.lapel);
  const part = (o.close - 1.5 - p.u) * (o.cutaway ?? 0);
  if (part > 0 && w < part && o.below) return o.below(p);
  if (near(p.s, o.edge + (part > 0 ? part : 0), 0.55)) return [cloth, 0, 1];
  return null;
}

/** A shirt with its collar and a slim tie. */
function shirtAndTie(shirt: HeroRamp, tie: HeroRamp, collarAt: number): Paint {
  return (p) => {
    if (!ahead(p)) return [shirt, 0];
    const w = Math.abs(p.s);
    if (p.u > collarAt + 0.4 && w > 1.1 + (p.u - collarAt) * 0.35) return [shirt, 1];
    const knot = near(p.u, collarAt - 0.6, 1.1);
    if (w < (knot ? 1.5 : p.u > collarAt - 2.6 ? 0.95 : 0.95 + (collarAt - p.u) * 0.045)) return knot ? [tie, 1] : [tie, p.s < 0 ? 1 : 0];
    if (near(p.u, collarAt - 0.1 - w * 0.32, 0.6)) return [shirt, 0, 2];
    return [shirt, 0];
  };
}

/** how thick a leg or a trouser is along its length: hip, knee, calf, hem */
export const legRadius = ([hip, knee, calf, hem]: Cut['leg'], t: number): number =>
  t < 0.5 ? hip + (knee - hip) * t * 2 : t < 0.68 ? knee + ((calf - knee) * (t - 0.5)) / 0.18 : calf + ((hem - calf) * (t - 0.68)) / 0.32;

/** a stripe down the outer seam */
const seam = (p: Spot, leg: Cut['leg']): boolean => (p.beside ? p.out > 0 && near(p.fwd, 0, 0.75) : p.out > legRadius(leg, p.t) - 1.25);

/** ribbing: alternate lines */
const rib = (ramp: HeroRamp, x: number): Ink => [ramp, Math.floor(x + 100) % 2 === 0 ? 0 : -1];

/** Pressed trousers: a light crease down the front of the leg, a fold behind the knee and over the shoe. */
const pressed = (p: Spot): number => {
  const crease = p.fwd > 0 && near(p.out, 0.2, 0.6) ? 0.2 : 0;
  const hem = near(p.t, 0.9, 0.02) && p.out < 0.6 ? -0.26 : 0;
  return crease + hem - (p.out < -1.4 ? 0.2 : 0);
};

const sleeveFolds = (p: Spot): number => (near(p.t, 0.5, 0.035) && p.out < 0.8 ? -0.32 : 0) - (near(p.t, 0.12, 0.03) && p.out < -1.2 ? 0.25 : 0);

/** the chest and the belly show through a fitted shirt */
const athletic = (p: Spot): number => {
  const w = Math.abs(p.s);
  if (Math.abs(p.a) > 90) return near(p.s, 0, 0.7) && p.u < 52 ? -0.32 : near(w, 5.2 - (51 - p.u) * 0.16, 0.7) && p.u > 45 && p.u < 51 ? -0.24 : 0;
  const chest = near(p.u, 46.6 + Math.max(0, w - 5.4) * 0.5, 0.75) && w > 1.4 && w < 8.8 ? -0.42 : 0;
  const middle = near(p.s, 0, 0.6) && p.u < 51 && p.u > 38 ? -0.14 : 0;
  const waist = near(w, 5.6 + (p.u - 40) * 0.1, 0.6) && p.u < 45 && p.u > 38 ? -0.24 : 0;
  return chest + middle + waist;
};

/** a jacket cut to the waist: a seam from under the arm, a pull at the button */
const tailored = (her: boolean, close: number) => (p: Spot): number => {
  if (Math.abs(p.a) > 90) return near(p.s, 0, 0.6) && p.u < 52 ? -0.3 : 0;
  const w = Math.abs(p.s);
  const at = her ? 3.2 : 5.8;
  const seam = near(w, at + Math.abs(p.u - close) * 0.2, 0.55) && p.u < close + 5 && p.u > close - 7 ? -0.24 : 0;
  return seam + (p.u < close + 2.6 && p.u > close - 2 && near(w * 0.42, Math.abs(p.u - close), 0.35) && w > 0.8 && w < at ? -0.2 : 0);
};

/** her waist: soft folds running in to it */
const waisted = (p: Spot): number =>
  Math.abs(p.a) > 90
    ? near(p.s, 0, 0.6) && p.u < 52 && p.u > 39 ? -0.24 : 0
    : near(Math.abs(p.s), 2.8 + Math.abs(p.u - 42.4) * 0.34, 0.5) && p.u < 46 && p.u > 37.6 ? -0.22 : 0;

const softWaist = (p: Spot): number =>
  Math.abs(p.a) > 90
    ? near(p.s, 0, 0.6) && p.u < 52 && p.u > 37 ? -0.26 : 0
    : near(Math.abs(p.s), 4.8 + Math.abs(p.u - 41) * 0.24, 0.6) && p.u < 46 && p.u > 36 ? -0.22 : 0;

/** the skirts of a coat hang in a few long folds */
const hanging = (from: number, k: number) => (p: Spot): number => {
  const drop = from - p.u;
  return drop > 2 && Math.abs((((Math.abs(p.a) + k / 2) % k) + k) % k - k / 2) < 3.2 + drop * 0.05 ? -0.3 : 0;
};
const pleats = (from: number, k: number, deep: number) => (p: Spot): number => (p.u < from ? ((((p.a + 360) % k) + k) % k < k * 0.32 ? -deep : -0.04) : -0.12);

/** quilted: rows of thin down between the seams */
const QUILT = 3.4;
const quilt = (u: number, from: number): number => (((u - from) % QUILT) + QUILT) % QUILT;

const stand = (u: number, w: number, d: number, drop: number, f = 0): Rows => [
  [u, w, d, f],
  [u - drop * 0.5, w + 0.4, d + 0.3, f],
  [u - drop, w + 1, d + 0.7, f],
];

/** The club scarf: bands of the two colours round the neck and down the end. */
const knit = (a: HeroRamp, b: HeroRamp): Paint => (p) => {
  const band = Math.floor(p.t * 11) % 2 === 0 ? a : b;
  return p.t > 0.985 ? [b, -1] : [band, near((p.t * 11) % 1, 0.5, 0.18) ? 0 : Math.floor(p.out) % 2 === 0 ? 0 : -1];
};

const HIS_SLEEVE: Cut['sleeve'] = [3.7, 2.9, 2.4];
const HER_SLEEVE: Cut['sleeve'] = [2.4, 1.9, 1.6];
const HIS_LEG: Cut['leg'] = [4.1, 3.1, 2.7, 2.2];
const JOGGERS: Cut['leg'] = [4.1, 3.1, 2.7, 2];
/** cigarette trousers */
const HER_LEG: Cut['leg'] = [4.1, 2.5, 2.4, 2];
const LEGGINGS: Cut['leg'] = [4, 2.3, 2.3, 1.5];
/** slacks cut close to the knee and kicking out over the heel */
const FLARED: Cut['leg'] = [4.1, 2.5, 2.5, 3];
/** her own leg */
const BARE: Cut['leg'] = [3.4, 2.2, 2.3, 1.3];

export function cutOf(outfit: ManagerOutfitId, gender: ManagerGenderId, c: WardrobeRamps): Cut {
  return gender === 'female' ? herCut(outfit, c) : hisCut(outfit, c);
}

const cuffed = (cloth: HeroRamp, shirt: HeroRamp, button: HeroRamp): Paint => (p) =>
  p.t > 0.955 ? [shirt, 0] : p.t > 0.89 && near(p.fwd, -1.2, 0.8) && p.out > 0.4 ? [button, 0] : [cloth, 0];

// ----------------------------------------------------------------------------
// His
// ----------------------------------------------------------------------------

function hisCut(outfit: ManagerOutfitId, c: WardrobeRamps): Cut {
  const collarAt = 54.4;
  const trousers = { leg: HIS_LEG, legInk: flat(c.bottom), legFold: pressed, shoe: 'dress' as const };
  const roll = (ramp: HeroRamp): Garment => ({ rows: over(HIM, 37.4, 0), ink: (p) => (p.u > 54 ? rib(ramp, p.s) : [ramp, near((p.u * 0.9) % 2, 1, 0.45) ? 1 : 0]), fold: athletic });

  const suit = (o: { lapel?: HeroRamp; under: Paint; buttons: HeroRamp; square?: HeroRamp; pocket?: HeroRamp; lapelWidth?: number; close?: number }) => {
    const close = o.close ?? 42;
    const hem = 32;
    const f: Front = { close, open: 0.36, lapel: o.lapelWidth ?? 2.6, notch: 51, lapelRamp: o.lapel ?? c.top, under: o.under, edge: 0.5, cutaway: 0.34, below: flat(c.bottom, -1) };
    return {
      torso: over(HIM, hem, 0.3),
      square: 2.4,
      torsoInk: ((p) => {
        const w = Math.abs(p.s);
        if (ahead(p)) {
          if (dot(p, 0, close - 0.6, 0.9)) return [o.buttons, 1];
          if (o.square && p.s > 5 && p.s < 7.6 && p.u > 48.2 && p.u < 49.8) return p.u > 49 ? [o.square, 1] : [c.top, 0, 1];
          const got = front(p, c.top, f);
          if (got) return got;
        } else if (near(p.s, 0, 0.6) && p.u < hem + 5) return [c.top, 0, 0];
        if (Math.abs(p.a) > 30 && Math.abs(p.a) < 84 && w > 3 && near(p.u, hem + 4.4, 0.6)) return o.pocket ? [o.pocket, 1] : [c.top, 0, 1];
        return [c.top, 0];
      }) as Paint,
      torsoFold: tailored(false, close),
      sleeve: HIS_SLEEVE,
      sleeveEnd: 1,
      sleeveInk: cuffed(c.top, c.inner, o.buttons),
      sleeveFold: sleeveFolds,
      ...trousers,
    };
  };

  /** a long coat worn open: one unbroken line from the shoulder to the knee */
  const longCoat = (o: { hem: number; inner: Garment; lapel?: number; buttons: HeroRamp; storm?: HeroRamp; belt?: HeroRamp }) => {
    const gap = (u: number): number => (u > 50 ? 2.4 + (u - 50) * 0.2 : 2.4 + (50 - u) * 0.05);
    return {
      torso: over(HIM, 30, 0.7, [
        [36, 9, 5.7, -0.1],
        [28, 9.7, 6.1, -0.2],
        [o.hem, 10.5, 6.7, -0.2],
      ]),
      square: 2.4,
      gap,
      inner: o.inner,
      torsoInk: ((p) => {
        const w = Math.abs(p.s);
        const v = gap(p.u);
        if (ahead(p)) {
          if (p.u > 42) {
            const got = lapelled(p, c.top, c.top, v, 42, 51, o.lapel ?? 3.2);
            if (got) return got;
          } else if (w < v + 1) return [c.top, 1];
          if (p.s < 0) for (const u of [41, 36.4, 31.8]) if (dot(p, -(v + 2.2), u, 0.85)) return [o.buttons, 1];
          if (o.storm && p.s < 0 && near(p.u, 48 + (w - 5) * 0.12, 0.5) && w > 6) return [c.top, 0, 1];
        } else {
          if (o.storm && near(p.u, 47.4 - Math.max(0, 5 - w) * 0.2, 0.5)) return [c.top, 0, 1];
          if (near(p.s, 0, 0.6) && p.u < 32) return [c.top, 0, 0];
        }
        if (o.belt && near(p.u, 40.4, 1.1) && w > v + 1) return [o.belt, 0];
        if (Math.abs(p.a) > 40 && Math.abs(p.a) < 80 && near(p.u, 34.6 + (w - 7) * 0.5, 0.6)) return [c.top, 0, 1];
        return p.u < o.hem + 1.1 ? [c.top, -1] : [c.top, 0];
      }) as Paint,
      torsoFold: hanging(38, 32),
      sleeve: [4.1, 3.4, 2.9] as Cut['sleeve'],
      sleeveEnd: 1,
      sleeveInk: ((p) => {
        if (o.storm && p.t < 0.12 && near(p.fwd, 0.5, 1.5)) return p.t > 0.09 ? [o.storm, 0] : [c.top, 1];
        return o.storm && near(p.t, 0.87, 0.02) ? [c.top, 0, 1] : [c.top, 0];
      }) as Paint,
      sleeveFold: sleeveFolds,
      ...trousers,
    };
  };

  switch (outfit) {
    case 'navy_coat':
      return { ...longCoat({ hem: 15, inner: roll(c.inner), buttons: c.accent }), collar: { rows: stand(60, 4.2, 3.9, 4.4, -0.2), ink: (p) => rib(c.inner, p.s) } };
    case 'heritage_scarf_coat':
      return { ...longCoat({ hem: 15, inner: roll(c.ink), buttons: c.shoe }), scarf: knit(c.inner, c.accent), scarfEnd: true };
    case 'champ_trench':
      return longCoat({ hem: 16, inner: { rows: over(HIM, 37.4, 0), ink: shirtAndTie(c.white, c.inner, collarAt), fold: athletic }, buttons: c.gold, storm: c.gold, belt: c.shoe, lapel: 3.6 });
    case 'team_tracksuit':
      return {
        torso: over(HIM, 33.5, 0.2),
        square: 2.4,
        torsoInk: (p) => {
          if (p.u < 35.6) return rib(c.top, p.s);
          const w = Math.abs(p.s);
          if (ahead(p)) {
            if (near(p.s, 0, 0.6)) return near(p.u, 52.4, 0.6) ? [c.silver, 1] : [c.trim, 0];
            if (near(p.s, 5.2, 1.2) && near(p.u, 49.8, 1.3)) return [c.gold, near(p.u, 50.4, 0.7) ? 1 : 0];
          } else if (w < 5 && near(p.u, 50, 1) && Math.floor(w + 0.5) % 3 !== 2) return [c.trim, 0];
          // the second colour runs in from the arm to the waist
          if (w > 8.2 - (48 - p.u) * 0.12 && p.u < 47) return [c.bottom, 0];
          return near(w, 7.6 - (48 - p.u) * 0.12, 0.55) && p.u < 48 ? [c.trim, 0] : [c.top, 0];
        },
        torsoFold: athletic,
        sleeve: [3.8, 3, 2.5],
        sleeveEnd: 1,
        sleeveInk: (p) => (p.t > 0.93 ? rib(c.top, p.t * 40) : p.out > 0 && near(p.fwd, 0.2, 0.7) ? [c.trim, 0] : [c.top, 0]),
        sleeveFold: sleeveFolds,
        collar: { rows: stand(60, 4.6, 4.3, 3.6, -0.3), ink: (p) => (near(p.s, 0, 0.7) && ahead(p) ? [c.ink, 0] : p.t < 0.3 ? [c.trim, 0] : [c.top, 0]) },
        leg: JOGGERS,
        legInk: (p) => (seam(p, JOGGERS) ? [c.trim, 0] : p.t > 0.94 ? rib(c.bottom, p.out) : [c.bottom, 0]),
        legFold: (p) => (near(p.t, 0.52, 0.025) ? -0.24 : 0),
        shoe: 'trainer',
      };
    case 'team_polo':
      return {
        torso: over(HIM, 35, 0),
        square: 2.4,
        torsoInk: (p) => {
          if (ahead(p)) {
            if (p.u > 50.4 && near(p.s, 0, 0.6)) return p.u > 53.4 ? [c.skin, -1] : [c.trim, 0];
            if (p.u > 53.4 && Math.abs(p.s) < (p.u - 53) * 0.5) return [c.skin, 0];
            if (near(p.s, 5.2, 1.1) && near(p.u, 49.8, 1.3)) return [c.gold, p.u > 49.8 ? 1 : 0];
          }
          return p.u < 36 ? [c.top, -1] : [c.top, 0];
        },
        torsoFold: athletic,
        sleeve: [4, 3.7, 3.6],
        sleeveEnd: 0.36,
        sleeveInk: (p) => (p.t > 0.31 ? [c.trim, 0] : [c.top, 0]),
        collar: { rows: stand(59.6, 4.5, 4.2, 3.4, -0.3), ink: (p) => (ahead(p) && Math.abs(p.s) < 1.8 + (1 - p.t) * 1.2 ? [c.skin, -1] : near(p.t, 0.86, 0.16) ? [c.top, 0] : [c.trim, 0]) },
        ...trousers,
        shoe: 'trainer',
      };
    case 'casual_shirt':
      return {
        torso: over(HIM, 36, 0),
        square: 2.4,
        torsoInk: (p) => {
          if (p.u < 38) return ahead(p) && near(p.s, 0, 1.3) ? [c.silver, near(p.s, 0, 0.6) ? -1 : 1] : [c.shoe, 0];
          if (ahead(p)) {
            const w = Math.abs(p.s);
            // two buttons undone
            const v = (p.u - 49.4) * 0.42;
            if (v > 0 && w < v) return [c.skin, near(p.s, 0, 0.6) && p.u < 53 ? -1 : 0];
            if (v > 0 && w < v + 1.5) return [c.top, 1];
            if (v > 0 && w < v + 2.4) return [c.top, 0, 2];
            for (const u of [48, 44.8, 41.6]) if (dot(p, 0, u, 0.6)) return [c.silver, -1];
            if (near(p.s, 1.6, 0.5)) return [c.top, 0, 2];
          } else if (near(p.u, 53, 0.5)) return [c.top, 0, 2];
          return [c.top, 0];
        },
        torsoFold: athletic,
        sleeve: [3.8, 3.3, 3.3],
        sleeveEnd: 0.58,
        sleeveInk: (p) => (p.t > 0.5 ? (near(p.t, 0.51, 0.014) ? [c.top, 0, 2] : [c.top, 1]) : [c.top, 0]),
        collar: { rows: stand(59.6, 4.4, 4.1, 3.2, -0.3), ink: (p) => (ahead(p) && Math.abs(p.s) < 3 ? [c.skin, -1] : [c.top, 1]) },
        ...trousers,
      };
    case 'puffer_jacket': {
      const hem = 35;
      return {
        torso: over(HIM, hem, 0.6),
        square: 2.4,
        torsoInk: (p) => {
          const q = quilt(p.u, hem);
          if (ahead(p) && near(p.s, 0, 1)) return near(p.s, 0, 0.6) ? [c.silver, 0] : [c.top, 0, 1];
          if (ahead(p) && near(p.s, 5.6, 1.1) && near(p.u, 50, 0.9)) return [c.trim, 0];
          if (p.u < hem + 1.4) return [c.top, 0, 1];
          return q < 0.75 ? [c.top, 0, 1] : q > 2 && q < 3 ? [c.top, 1] : [c.top, 0];
        },
        torsoFold: softWaist,
        sleeve: [4.2, 3.5, 2.9],
        sleeveEnd: 1,
        sleeveInk: (p) => {
          const q = (p.t * 7) % 1;
          return p.t > 0.94 ? [c.top, 0, 1] : q < 0.2 ? [c.top, 0, 1] : q > 0.45 && q < 0.75 && p.out > 0 ? [c.top, 1] : [c.top, 0];
        },
        collar: { rows: stand(60.4, 5, 4.6, 4, -0.3), ink: (p) => (ahead(p) && near(p.s, 0, 1) ? [c.silver, 0] : near(p.t, 0.55, 0.13) ? [c.top, 0, 1] : [c.top, 0]) },
        ...trousers,
      };
    }
    case 'tuxedo': {
      const shirt = shirtAndTie(c.white, c.white, collarAt);
      const under: Paint = (p) => {
        const w = Math.abs(p.s);
        if (near(p.u, collarAt - 0.6, 0.5 + w * 0.34) && w < 3.4) return w < 0.8 ? [c.ink, 1] : [c.ink, 0];
        if (p.u < collarAt - 2.4 && near(p.s, 0, 0.6) && near((p.u * 0.36) % 1, 0.5, 0.16)) return [c.ink, 0];
        return p.u < collarAt - 1.4 && w < 1.2 ? [c.white, 0] : shirt(p);
      };
      return {
        ...suit({ lapel: c.silver, under, buttons: c.ink, square: c.accent, lapelWidth: 2.4 }),
        legInk: (p) => (seam(p, HIS_LEG) ? [c.silver, -1] : [c.bottom, 0]),
      };
    }
    case 'sweater_vest': {
      const under = shirtAndTie(c.white, c.kit, collarAt);
      return {
        torso: over(HIM, 35, 0.1),
        square: 2.4,
        torsoInk: (p) => {
          const w = Math.abs(p.s);
          if (p.u < 37) return rib(c.top, p.s);
          if (ahead(p)) {
            const v = (p.u - 47) * 0.44;
            if (v > 0 && w < v) return under(p);
            if (v > 0 && w < v + 1.3) return [c.accent, 0];
          }
          if (w > 9 && p.u > 46) return [c.accent, -1];
          // cables down the front
          return [c.top, near(w, 4.6, 0.9) && Math.floor(p.u * 0.6) % 2 === 0 ? 1 : near(w, 3.2, 0.5) || near(w, 6, 0.5) ? -1 : 0];
        },
        torsoFold: athletic,
        sleeve: [3.7, 3, 2.4],
        sleeveEnd: 1,
        sleeveInk: (p) => (p.t > 0.93 ? [c.white, near(p.t, 0.94, 0.012) ? -1 : 1] : [c.white, 0]),
        sleeveFold: sleeveFolds,
        ...trousers,
      };
    }
    case 'leather_jacket': {
      const gap = (u: number): number => Math.max(1.6, 1.6 + (u - 46) * 0.2);
      return {
        torso: over(HIM, 36, 0.3),
        square: 2.4,
        gap,
        inner: { rows: over(HIM, 34, 0), ink: (p) => (ahead(p) && p.u > 55 - Math.max(0, 2.6 - Math.abs(p.s)) * 0.5 ? [c.skin, 0] : [c.white, 0]), fold: athletic },
        torsoInk: (p) => {
          const w = Math.abs(p.s);
          if (p.u < 38) return near(p.s, 4.6, 0.9) && ahead(p) ? [c.silver, 1] : [c.top, 0, 1];
          if (ahead(p)) {
            const v = gap(p.u);
            if (p.u > 44) {
              if (dot(p, p.s < 0 ? -(v + 1.6) : v + 1.6, 51.6, 0.6)) return [c.silver, 1];
              const got = lapelled(p, c.top, c.top, v, 44, 51, 3.4);
              if (got) return got;
            } else if (w < v + 0.9) return [c.silver, p.s < 0 ? 1 : 0];
            if (near(p.u, 42 + p.s * 0.4, 0.55) && p.s < -4 && p.s > -8) return [c.silver, 0];
          } else if (near(p.u, 52, 0.5) || (near(w, 5.8, 0.5) && p.u < 51)) return [c.top, 0, 1];
          return [c.top, 0];
        },
        // leather takes the light in hard bright patches
        torsoFold: (p) => softWaist(p) + (near(p.s, -7.4 + (p.u - 44) * 0.1, 0.9) && p.u > 39 ? 0.5 : 0),
        sleeve: HIS_SLEEVE,
        sleeveEnd: 1,
        sleeveInk: (p) => (p.t < 0.09 ? [c.top, 1] : near(p.t, 0.9, 0.03) && p.out > 0 ? [c.silver, 0] : near(p.t, 0.42, 0.015) || near(p.t, 0.5, 0.015) ? [c.top, 0, 1] : [c.top, 0]),
        sleeveFold: (p) => sleeveFolds(p) + (near(p.out, 1, 0.7) && p.fwd > 0 && Math.sin(p.t * 34) > -0.2 ? 0.45 : 0),
        ...trousers,
        shoe: 'boot',
      };
    }
    case 'gold_lapel_suit':
      return {
        ...suit({ lapel: c.gold, under: shirtAndTie(c.white, c.ink, collarAt), buttons: c.gold, square: c.gold, pocket: c.gold, lapelWidth: 2.2 }),
        legInk: (p) => (seam(p, HIS_LEG) ? [c.gold, -1] : [c.bottom, 0]),
      };
    case 'vintage_cardigan': {
      const under = shirtAndTie(c.inner, c.accent, collarAt);
      const hem = 34;
      return {
        torso: over(HIM, hem, 0.2),
        square: 2.4,
        torsoInk: (p) => {
          const w = Math.abs(p.s);
          if (p.u < hem + 2.2) return rib(c.top, p.s);
          if (ahead(p)) {
            const v = Math.max(0, (p.u - 43) * 0.34);
            if (w < v) return under(p);
            // a shawl collar
            const shawl = p.u > 43 ? 2.2 : 1;
            if (w < v + shawl) {
              const at = (((p.u - 36.6) % 3.4) + 3.4) % 3.4;
              return p.u < 43.4 && at < 1.2 && near(p.s, 0, 0.9) ? [c.accent, 1] : [c.top, 1];
            }
            if (w < v + shawl + 0.9) return [c.top, 0, 1];
          }
          return [c.top, p.u < 51 && near(w, 6, 0.8) && Math.floor(p.u * 0.6) % 2 === 0 ? 1 : p.u < 51 && (near(w, 4.8, 0.5) || near(w, 7.2, 0.5)) ? -1 : 0];
        },
        torsoFold: softWaist,
        sleeve: [3.8, 3.1, 2.7],
        sleeveEnd: 1,
        sleeveInk: (p) => (p.t > 0.92 ? rib(c.top, p.t * 40) : near(p.t, 0.36, 0.025) ? [c.accent, 0] : [c.top, 0]),
        sleeveFold: sleeveFolds,
        ...trousers,
      };
    }
    default:
      return suit({ under: shirtAndTie(c.white, c.accent, collarAt), buttons: c.ink, square: c.accent });
  }
}

// ----------------------------------------------------------------------------
// Hers
// ----------------------------------------------------------------------------

function herCut(outfit: ManagerOutfitId, c: WardrobeRamps): Cut {
  const slacks = { leg: HER_LEG, legInk: flat(c.bottom), legFold: pressed };
  const bare = { leg: BARE, legInk: flat(c.skin) };
  const tights = { leg: BARE, legInk: flat(c.tights) };
  /** the skin a neckline leaves free: a V down to `to` */
  const vee = (p: Spot, to: number, open: number): boolean => ahead(p) && p.u > to && Math.abs(p.s) < (p.u - to) * open;

  /** the skin of an open neckline, with the collarbones */
  const collarbones = (p: Spot): Ink => [c.skin, near(p.u, 53.2 + Math.abs(p.s) * 0.12, 0.5) && Math.abs(p.s) > 1 && Math.abs(p.s) < 3.6 ? -1 : 0];

  /** a dress that follows the body to above the knee */
  const dress = (ramp: HeroRamp, hem: number, neck: number, ribbed = false): Garment => ({
    rows: over(HER, 32, 0, [
      [36, 7.5, 4.6, -0.4],
      [32.5, 8, 4.7, -0.4],
      [hem, 7, 4.4, -0.2],
    ]),
    ink: (p) => (p.u > neck - (ahead(p) ? Math.max(0, 2.6 - Math.abs(p.s)) * 0.5 : 0) ? [c.skin, 0] : p.u < hem + 1 ? [ramp, -1] : ribbed ? rib(ramp, p.s) : [ramp, 0]),
    fold: waisted,
  });

  /** a long coat left open over a dress */
  const openCoat = (o: { hem: number; inner: Garment; buttons: HeroRamp; storm?: HeroRamp; belt?: HeroRamp }) => {
    const gap = (u: number): number => (u > 50 ? 2.8 + (u - 50) * 0.16 : 2.8 + (50 - u) * 0.055);
    return {
      torso: over(HER, 30, 0.7, [
        [40, 6.6, 4.7, -0.2],
        [35, 7.9, 5.3, -0.3],
        [27, 8.6, 5.8, -0.3],
        [o.hem, 9.4, 6.4, -0.3],
      ]),
      square: 2.2,
      gap,
      inner: o.inner,
      torsoInk: ((p) => {
        const w = Math.abs(p.s);
        const v = gap(p.u);
        if (ahead(p)) {
          if (p.u > 43) {
            const got = lapelled(p, c.top, c.top, v, 43, 50.8, 2.7);
            if (got) return got;
          } else if (w < v + 0.9) return [c.top, 1];
          if (p.s < 0) for (const u of [40, 35.6, 31.2]) if (dot(p, -(v + 2), u, 0.75)) return [o.buttons, 1];
        } else {
          if (o.storm && near(p.u, 48.4 - Math.max(0, 4 - w) * 0.2, 0.5)) return [c.top, 0, 1];
          if (near(p.s, 0, 0.6) && p.u < 32) return [c.top, 0, 0];
        }
        if (o.belt && near(p.u, 42.4, 1) && w > v + 0.9) return [o.belt, 0];
        return p.u < o.hem + 1.1 ? [c.top, -1] : [c.top, 0];
      }) as Paint,
      torsoFold: hanging(40, 32),
      sleeve: [2.9, 2.4, 2.1] as Cut['sleeve'],
      sleeveEnd: 1,
      sleeveInk: ((p) => (o.storm && near(p.t, 0.87, 0.02) ? [o.storm, 0] : [c.top, 0])) as Paint,
      sleeveFold: sleeveFolds,
    };
  };

  /** a coat drawn in with a belt, flaring to above the knee like a dress */
  const beltedCoat = (o: { hem: number; flare: number; belt: HeroRamp; buckle: HeroRamp; buttons: HeroRamp; storm?: HeroRamp; under?: HeroRamp }) => {
    const f: Front = { close: 46, open: 0.44, lapel: 2.2, notch: 51.2, lapelRamp: c.top, under: flat(o.under ?? c.skin), edge: 2.2 };
    return {
      torso: over(HER, 30, 0.35, [
        [42.4, 4.6, 3.6, 0],
        [39, 6.4, 4.5, -0.2],
        [35, 7.6 + o.flare * 0.3, 5.2 + o.flare * 0.3, -0.3],
        [o.hem, 7.8 + o.flare, 5.4 + o.flare * 0.8, -0.3],
      ]),
      square: 2.2,
      torsoInk: ((p) => {
        const w = Math.abs(p.s);
        if (near(p.u, 42.4, 1.1)) return ahead(p) && near(p.s, 0, 1.4) ? [o.buckle, near(p.s, 0, 0.6) ? -1 : 1] : [o.belt, 0];
        if (near(p.u, 40.8, 0.55)) return [c.top, 0, 1];
        if (ahead(p)) {
          for (const u of [45, 38.2, 34]) if (dot(p, 2.4, u, 0.7) || dot(p, -2.4, u, 0.7)) return [o.buttons, 1];
          if (p.u > 42) {
            const got = front(p, c.top, f);
            if (got) return got;
          } else if (near(p.s, 0.4, 0.5)) return [c.top, 0, 1];
          if (o.storm && p.s < 0 && near(p.u, 48.4, 0.5) && w > 4.4) return [c.top, 0, 1];
        } else if (o.storm && near(p.u, 48.4 - Math.max(0, 4 - w) * 0.2, 0.5)) return [c.top, 0, 1];
        return p.u < o.hem + 1 ? [c.top, -1] : [c.top, 0];
      }) as Paint,
      torsoFold: hanging(40, 27),
      sleeve: [2.7, 2.2, 1.9] as Cut['sleeve'],
      sleeveEnd: 1,
      sleeveInk: ((p) => (o.storm && p.t < 0.1 && near(p.fwd, 0.4, 1.2) ? [o.storm, 0] : near(p.t, 0.87, 0.02) ? [c.top, 0, 1] : [c.top, 0])) as Paint,
      sleeveFold: sleeveFolds,
    };
  };

  switch (outfit) {
    case 'female_trench':
      return { ...openCoat({ hem: 15, inner: dress(c.ink, 26, 51.6), buttons: c.accent, storm: c.accent, belt: c.accent }), ...bare, shoe: 'heel' };
    case 'female_heritage_scarf_coat':
      return { ...openCoat({ hem: 15, inner: dress(c.ink, 26, 60, true), buttons: c.shoe }), ...bare, scarf: knit(c.inner, c.accent), scarfEnd: true, shoe: 'boot' };
    case 'female_champ_trench':
      return { ...beltedCoat({ hem: 24.5, flare: 2.6, belt: c.shoe, buckle: c.gold, buttons: c.gold, storm: c.gold }), ...bare, shoe: 'heel' };
    case 'female_coat_scarf':
      return {
        ...beltedCoat({ hem: 26, flare: 2.4, belt: c.top, buckle: c.top, buttons: c.shoe, under: c.ink }),
        ...tights,
        scarf: (p) => (p.t > 0.96 ? [c.accent, Math.floor(p.out + 9) % 2 === 0 ? 0 : -1] : [c.inner, Math.floor(p.t * 26) % 3 === 0 ? -1 : 0]),
        shoe: 'boot',
      };
    case 'female_tracksuit':
      return {
        // cropped over high leggings
        torso: over(HER, 42.6, 0.15),
        square: 2.2,
        torsoInk: (p) => {
          if (p.u < 44.2) return rib(c.top, p.s);
          const w = Math.abs(p.s);
          if (ahead(p)) {
            if (near(p.s, 0, 0.6)) return near(p.u, 52, 0.6) ? [c.silver, 1] : [c.trim, 0];
            if (near(p.s, 3.6, 1) && near(p.u, 49.4, 1.1)) return [c.gold, p.u > 49.6 ? 1 : 0];
          } else if (w < 3.6 && near(p.u, 49.6, 0.9) && Math.floor(w + 0.5) % 3 !== 2) return [c.trim, 0];
          return near(w, 5.4 - (48 - p.u) * 0.2, 0.5) && p.u < 48.4 ? [c.trim, 0] : [c.top, 0];
        },
        inner: { rows: over(HER, 38.6, -0.1), ink: (p) => (p.u > 41 ? [c.skin, 0] : p.u > 39.6 ? [c.trim, 0] : [c.bottom, 0]) },
        sleeve: HER_SLEEVE,
        sleeveEnd: 1,
        sleeveInk: (p) => (p.t > 0.93 ? rib(c.top, p.t * 40) : p.out > 0 && near(p.fwd, 0.2, 0.6) ? [c.trim, 0] : [c.top, 0]),
        sleeveFold: sleeveFolds,
        collar: { rows: stand(58, 3, 2.8, 3, -0.4), ink: (p) => (ahead(p) && near(p.s, 0, 0.7) ? [c.skin, -1] : p.t < 0.34 ? [c.trim, 0] : [c.top, 0]) },
        leg: LEGGINGS,
        legInk: (p) => (seam(p, LEGGINGS) ? [c.trim, 0] : [c.bottom, 0]),
        shoe: 'trainer',
      };
    case 'female_team_polo':
      return {
        torso: over(HER, 39.6, 0),
        square: 2.2,
        torsoInk: (p) => {
          if (vee(p, 50.4, 0.3)) return [c.skin, 0];
          if (ahead(p)) {
            if (near(p.s, 0, 0.55) && p.u > 48.4) return [c.trim, 0];
            if (near(p.s, 3.6, 1) && near(p.u, 49, 1.1)) return [c.gold, p.u > 49.2 ? 1 : 0];
          }
          return near(Math.abs(p.s), 5.2 - (48 - p.u) * 0.2, 0.5) && p.u < 47.6 ? [c.trim, 0] : [c.top, 0];
        },
        torsoFold: waisted,
        sleeve: [2.6, 2.4, 2.4],
        sleeveEnd: 0.24,
        sleeveInk: (p) => (p.t > 0.18 ? [c.trim, 0] : [c.top, 0]),
        collar: { rows: stand(57.2, 2.9, 2.7, 2.6, -0.4), ink: (p) => (ahead(p) && Math.abs(p.s) < 1.6 ? [c.skin, -1] : [c.trim, 0]) },
        leg: BARE,
        legInk: (p) => (p.t > 0.86 ? [c.white, 0] : [c.skin, 0]),
        skirt: { rows: skirtRows(28, 3), ink: (p) => (p.u < 29.2 ? [c.kit, 0] : p.u > 39.2 ? [c.kit, 0] : [c.bottom, 0]), fold: pleats(37.6, 18, 0.42) },
        shoe: 'trainer',
      };
    case 'female_knit_skirt':
      return {
        // the knit sits off the shoulders
        torso: over(HER, 39.6, 0.15),
        square: 2.2,
        torsoInk: (p) => {
          const edge = 51.4 + Math.abs(p.s) * 0.1;
          if (p.u > edge + 1.2) return [c.skin, 0];
          if (p.u > edge - 1) return [c.top, 1];
          if (near(p.u, edge - 1.5, 0.5)) return [c.top, 0, 2];
          return rib(c.top, p.s);
        },
        torsoFold: waisted,
        sleeve: [2.6, 2.2, 2.1],
        sleeveEnd: 1,
        sleeveInk: (p) => (p.t < 0.07 ? [c.skin, 0] : p.t < 0.14 ? [c.top, 1] : p.t > 0.88 ? rib(c.top, p.t * 40) : [c.top, 0]),
        sleeveFold: sleeveFolds,
        skirt: { rows: skirtRows(27.5, 2.2), ink: (p) => (p.u > 39.2 ? [c.shoe, 0] : near(p.u, 29.4, 0.5) ? [c.trim, 0] : [c.bottom, 0]), fold: pleats(37.6, 24, 0.36) },
        ...bare,
        shoe: 'boot',
      };
    case 'female_puffer': {
      const hem = 41.4;
      return {
        // cropped at the waist over leggings
        torso: over(HER, hem, 0.9),
        square: 2.2,
        torsoInk: (p) => {
          const q = quilt(p.u, hem);
          if (ahead(p) && near(p.s, 0, 0.95)) return near(p.s, 0, 0.6) ? [c.silver, 0] : [c.top, 0, 1];
          if (ahead(p) && near(p.s, 4, 1) && near(p.u, 50, 0.8)) return [c.trim, 0];
          return p.u < hem + 1.3 || q < 0.75 ? [c.top, 0, 1] : q > 2 && q < 3 ? [c.top, 1] : [c.top, 0];
        },
        inner: { rows: over(HER, 38.6, 0), ink: flat(c.bottom) },
        sleeve: [3.1, 2.6, 2.1],
        sleeveEnd: 1,
        sleeveInk: (p) => {
          const q = (p.t * 7) % 1;
          return p.t > 0.94 || q < 0.2 ? [c.top, 0, 1] : q > 0.45 && q < 0.75 && p.out > 0 ? [c.top, 1] : [c.top, 0];
        },
        collar: { rows: stand(58.6, 3.9, 3.6, 3.6, -0.3), ink: (p) => (ahead(p) && near(p.s, 0, 1) ? [c.silver, 0] : near(p.t, 0.55, 0.14) ? [c.top, 0, 1] : [c.top, 0]) },
        leg: LEGGINGS,
        legInk: flat(c.bottom),
        legFold: (p) => (p.fwd > 0 && near(p.out, 0.4, 0.6) ? 0.3 : 0),
        shoe: 'trainer',
      };
    }
    case 'female_cardigan': {
      const gap = (u: number): number => 2 + Math.max(0, u - 47) * 0.16;
      return {
        torso: over(HER, 40.6, 0.3),
        square: 2.2,
        gap,
        // a camisole tucked into high slacks
        inner: {
          rows: over(HER, 38.6, 0),
          ink: (p) => {
            if (p.u < 40.6) return p.u > 39 ? (ahead(p) && near(p.s, 0, 0.9) ? [c.gold, 0] : [c.shoe, 0]) : [c.bottom, 0];
            return p.u > 51 - Math.max(0, 1.6 - Math.abs(p.s)) * 0.5 ? (near(Math.abs(p.s), 3.4, 0.5) ? [c.inner, 0] : [c.skin, 0]) : [c.inner, 0];
          },
          fold: waisted,
        },
        torsoInk: (p) => {
          const w = Math.abs(p.s);
          if (p.u < 42.4) return rib(c.top, p.s);
          if (ahead(p) && w < gap(p.u) + 1.1) return p.s > 0 && (((p.u - 43) % 2.8) + 2.8) % 2.8 < 1 ? [c.accent, 1] : [c.top, 1];
          return [c.top, 0];
        },
        torsoFold: waisted,
        sleeve: [2.7, 2.2, 2],
        sleeveEnd: 1,
        sleeveInk: (p) => (p.t > 0.92 ? rib(c.top, p.t * 40) : [c.top, 0]),
        sleeveFold: sleeveFolds,
        ...slacks,
        leg: FLARED,
        shoe: 'heel',
      };
    }
    case 'female_vintage_cardigan':
      return {
        torso: over(HER, 39.6, 0.1),
        square: 2.2,
        torsoInk: (p) => {
          const w = Math.abs(p.s);
          if (p.u < 41) return rib(c.top, p.s);
          if (vee(p, 48.6, 0.5)) return [c.skin, 0];
          if (ahead(p)) {
            if (p.u > 48 && w < (p.u - 48) * 0.5 + 1.2) return [c.inner, 0];
            if (p.u < 48.4 && near(p.s, 0, 1)) return (((p.u - 42) % 2.6) + 2.6) % 2.6 < 1.1 && near(p.s, 0, 0.6) ? [c.accent, 1] : [c.top, 1];
          }
          return [c.top, near(w, 3.6, 0.8) && Math.floor(p.u * 0.6) % 2 === 0 && p.u < 51 ? 1 : 0];
        },
        torsoFold: waisted,
        sleeve: [2.6, 2.1, 1.9],
        sleeveEnd: 1,
        sleeveInk: (p) => (p.t > 0.92 ? [c.inner, 0] : [c.top, 0]),
        sleeveFold: sleeveFolds,
        skirt: {
          rows: skirtRows(27.5, 1.6),
          ink: (p) => (ahead(p) && near(p.s, 0, 0.6) && (((p.u - 28.6) % 2.8) + 2.8) % 2.8 < 1.1 ? [c.accent, 0] : near(p.u, 39.6, 0.6) ? [c.bottom, 1] : [c.bottom, 0]),
          fold: (p) => (near(Math.abs(p.a), 40, 4) && p.u < 36 ? -0.26 : 0),
        },
        leg: BARE,
        legInk: (p) => (p.t > 0.84 ? [c.inner, 0] : [c.skin, 0]),
        shoe: 'loafer',
      };
    case 'female_knit_dress':
      return {
        // one ribbed knit to above the knee, square at the neck
        torso: dress(c.top, 27, 52).rows,
        square: 2.2,
        torsoInk: (p) => {
          const w = Math.abs(p.s);
          if (ahead(p) ? p.u > 51 && w < 3.9 : p.u > 54.4) return [c.skin, 0];
          if (ahead(p) && p.u > 50 && w < 4.9) return [c.top, 1];
          if (p.u < 28.4) return [c.top, -1];
          return rib(c.top, p.s);
        },
        torsoFold: waisted,
        sleeve: [2.4, 2, 1.8],
        sleeveEnd: 1,
        sleeveInk: (p) => (p.t > 0.92 ? [c.top, -1] : p.out > 0.2 && near(p.fwd, 0.4, 0.5) ? [c.top, 1] : [c.top, 0]),
        sleeveFold: sleeveFolds,
        ...bare,
        shoe: 'boot',
      };
    case 'female_crop_denim':
      return {
        // a cropped tee over high jeans
        torso: over(HER, 42.8, 0.2),
        square: 2.2,
        torsoInk: (p) => {
          const neck = 53.8 - (ahead(p) ? Math.max(0, 3 - Math.abs(p.s)) * 0.5 : 0);
          if (p.u > neck) return [c.skin, 0];
          if (p.u > neck - 1) return [c.top, 0, 2];
          if (p.u < 43.8) return [c.top, 0, 2];
          return ahead(p) && near(p.u, 48.6, 0.55) && Math.abs(p.s) < 2.4 ? [c.bottom, 0] : [c.top, 0];
        },
        torsoFold: (p) => (p.u < 47 && near(Math.abs(p.s), 2.6 + (47 - p.u) * 0.4, 0.5) ? -0.2 : 0),
        inner: {
          rows: over(HER, 38, 0),
          ink: (p) => (p.u > 41.4 ? [c.skin, 0] : p.u > 40 ? [c.bottom, 1] : near(p.s, 0, 0.6) && ahead(p) ? [c.bottom, 0, 1] : [c.bottom, 0]),
        },
        sleeve: [2.7, 2.7, 2.5],
        sleeveEnd: 0.32,
        sleeveInk: (p) => (p.t > 0.26 ? [c.top, 0, 2] : [c.top, 0]),
        leg: HER_LEG,
        // washed lighter down the thigh, turned up at the hem
        legInk: (p) => (p.t > 0.93 ? [c.bottom, 1] : seam(p, HER_LEG) ? [c.bottom, 0, 1] : p.fwd > 0 && p.t > 0.1 && p.t < 0.42 && near(p.out, 0, 0.9) ? [c.bottom, 1] : [c.bottom, 0]),
        legFold: (p) => (near(p.t, 0.5, 0.02) && p.out < 0.8 ? -0.24 : 0),
        shoe: 'trainer',
      };
    case 'female_halter_slacks':
      return {
        // the halter leaves the shoulders free, the slacks sit high and fall wide
        torso: over(HER, 38.4, 0),
        square: 2.2,
        torsoInk: (p) => {
          const w = Math.abs(p.s);
          if (p.u < 40.8) return p.u > 39.4 ? (ahead(p) && near(p.s, 0, 1) ? [c.gold, 1] : [c.shoe, 0]) : [c.bottom, 0];
          if (!ahead(p)) return p.u > 49.6 ? (p.u > 55 ? [c.top, 0] : [c.skin, 0]) : [c.top, 0];
          const edge = 2.6 + (55.4 - p.u) * 0.62;
          if (p.u > 48.6 && w > edge) return [c.skin, 0];
          return p.u > 48.6 && w > edge - 0.9 ? [c.top, 1] : [c.top, 0];
        },
        torsoFold: waisted,
        sleeve: HER_SLEEVE,
        sleeveEnd: 0,
        sleeveInk: flat(c.skin),
        collar: { rows: stand(57.6, 2.8, 2.6, 2.6, -0.4), ink: (p) => (p.t < 0.3 ? [c.top, 1] : [c.top, 0]) },
        leg: FLARED,
        legInk: flat(c.bottom),
        legFold: pressed,
        shoe: 'heel',
      };
    case 'female_tweed_set': {
      // a collarless cropped jacket and its skirt, both edged in the dark braid
      const tweed = (p: Spot): Ink => {
        const n = (Math.floor(p.s + 40) * 7 + Math.floor(p.u) * 5) % 11;
        return [c.top, n === 0 || n === 6 ? 1 : n === 3 ? -1 : 0];
      };
      return {
        torso: over(HER, 40.4, 0.35),
        square: 2.2,
        torsoInk: (p) => {
          const w = Math.abs(p.s);
          const neck = 53.2 - (ahead(p) ? Math.max(0, 3.4 - w) * 0.7 : 0);
          if (p.u > neck) return [c.skin, 0];
          if (p.u > neck - 1 || p.u < 41.5) return [c.accent, 0];
          if (ahead(p)) {
            if (near(p.s, 0, 0.6)) return [c.accent, 0];
            for (const u of [49.4, 46.6, 43.8]) if (dot(p, 1.6, u, 0.6)) return [c.gold, 1];
            if (near(p.u, 45.4, 0.5) && near(w, 3.9, 1.1)) return [c.accent, 0];
          }
          return tweed(p);
        },
        sleeve: [2.8, 2.4, 2.2],
        sleeveEnd: 0.92,
        sleeveInk: (p) => (p.t > 0.86 ? [c.accent, 0] : tweed({ ...p, s: p.fwd * 2, u: p.t * 24 })),
        sleeveFold: sleeveFolds,
        skirt: { rows: skirtRows(27.4, 1), ink: (p) => (p.u < 28.5 ? [c.accent, 0] : tweed(p)), fold: (p) => (near(Math.abs(p.a), 38, 4) && p.u < 36 ? -0.24 : 0) },
        ...bare,
        shoe: 'heel',
      };
    }
    case 'female_leather_skirt':
      return {
        // a sleeveless roll neck tucked into leather
        torso: over(HER, 39.6, 0),
        square: 2.2,
        torsoInk: (p) => {
          const w = Math.abs(p.s);
          if (p.u > 50.6 && w > 4.8 - Math.max(0, p.u - 53) * 0.3) return [c.skin, 0];
          return p.u > 50.2 && w > 4 ? [c.top, 1] : rib(c.top, p.s);
        },
        torsoFold: waisted,
        sleeve: HER_SLEEVE,
        sleeveEnd: 0,
        sleeveInk: flat(c.skin),
        collar: { rows: stand(58.6, 3, 2.8, 3.4, -0.4), ink: (p) => (near(p.t, 0.42, 0.12) ? [c.top, 0, 2] : [c.top, p.t < 0.4 ? 1 : 0]) },
        skirt: {
          rows: skirtRows(27.6, 0.5),
          ink: (p) => (p.u > 39.2 ? (ahead(p) && near(p.s, 0, 1) ? [c.gold, 1] : [c.bottom, -1]) : ahead(p) && near(p.s, -3.2, 0.7) && p.u < 37 && p.u > 29.4 ? [c.bottom, 2] : near(p.s, 0.2, 0.5) && ahead(p) ? [c.bottom, 0, 0] : [c.bottom, 0]),
        },
        ...bare,
        shoe: 'boot',
      };
    case 'female_evening_dress':
      return {
        // off the shoulder and to the ankle, open at one side from above the knee
        torso: over(HER, 39.6, 0),
        square: 2.2,
        torsoInk: (p) => {
          const edge = 51 + Math.abs(p.s) * 0.14;
          if (p.u > edge + 0.8) return [c.skin, 0];
          return p.u > edge - 1.4 ? [c.top, 1] : near(p.u, edge - 1.9, 0.5) ? [c.top, 0, 1] : [c.top, 0];
        },
        torsoFold: waisted,
        sleeve: [2.5, 2.2, 2],
        sleeveEnd: 0.18,
        sleeveInk: (p) => (p.t < 0.07 ? [c.skin, 0] : [c.top, 1]),
        skirt: {
          rows: [...skirtRows(24, 0).slice(0, 4), [24, 6.2, 4.2, -0.4], [15, 6.6, 4.6, -0.5], [7.4, 7.8, 5.6, -0.8]],
          ink: (p) => {
            if (p.u > 39.4) return [c.gold, 0];
            const slit = (25 - p.u) * 0.2;
            if (ahead(p) && slit > 0 && p.s > 1.4 && p.s < 1.4 + slit) return [c.skin, 0];
            if (ahead(p) && slit > 0 && p.s > 0.4 && p.s <= 1.4) return [c.top, 0, 1];
            return [c.top, 0];
          },
          fold: (p) => (p.u < 33 && Math.abs((((p.a + 360) % 34) + 34) % 34 - 17) < 3 ? -0.3 : 0),
        },
        ...bare,
        shoe: 'heel',
      };
    case 'female_sundress': {
      const flowers = (p: Spot): Ink => {
        const [i, j] = [Math.floor(p.s + 40), Math.floor(p.u)];
        const at = (((i + (Math.floor(j / 5) % 2) * 3) % 6) + 6) % 6;
        const row = ((j % 5) + 5) % 5;
        return (at === 1 && row < 3) || (row === 1 && at < 3) ? [at === 1 && row === 1 ? c.accent : c.inner, 0] : [c.top, 0];
      };
      return {
        // thin straps, a fitted waist and a skirt that swings
        torso: over(HER, 39.6, 0),
        square: 2.2,
        torsoInk: (p) => {
          const w = Math.abs(p.s);
          const edge = 51.2 + (ahead(p) ? Math.max(0, w - 1) * 0.16 : -1.6);
          if (p.u > edge) return near(w, 4, 0.55) ? [c.top, 1] : [c.skin, 0];
          return p.u > edge - 1 || p.u < 41.6 ? [c.top, 1] : flowers(p);
        },
        torsoFold: waisted,
        sleeve: HER_SLEEVE,
        sleeveEnd: 0,
        sleeveInk: flat(c.skin),
        skirt: { rows: skirtRows(26.6, 3.4), ink: (p) => (p.u < 27.8 ? [c.top, 1] : flowers(p)), fold: pleats(37.6, 30, 0.3) },
        ...bare,
        shoe: 'heel',
      };
    }
    case 'female_tank_shorts':
      return {
        // a striped vest top tucked into denim shorts
        torso: over(HER, 37.6, 0),
        square: 2.2,
        torsoInk: (p) => {
          const w = Math.abs(p.s);
          if (p.u < 40.8) return p.u > 39.4 ? (ahead(p) && near(p.s, 0, 0.6) ? [c.gold, 1] : [c.bottom, 1]) : ahead(p) && near(p.s, 0, 0.6) ? [c.bottom, 0, 1] : [c.bottom, 0];
          const scoop = ahead(p) ? 51.4 + Math.max(0, w - 1.4) * 0.8 : 53;
          if (p.u > scoop || (p.u > 50.4 && w > 5)) return [c.skin, 0];
          if (p.u > 50.6) return [c.top, 0];
          return p.u > scoop - 0.9 ? [c.top, 1] : ((Math.floor(p.u) % 3) + 3) % 3 === 0 ? [c.accent, 0] : [c.top, 0];
        },
        torsoFold: waisted,
        sleeve: HER_SLEEVE,
        sleeveEnd: 0,
        sleeveInk: flat(c.skin),
        leg: [4.1, 2.3, 2.3, 1.3],
        legInk: (p) => (p.t > 0.92 ? [c.white, 0] : p.t > 0.25 ? [c.skin, 0] : p.t > 0.21 ? [c.bottom, 1] : [c.bottom, 0]),
        shoe: 'trainer',
      };
    case 'female_vneck_knit':
      return {
        // a fine knit with a deep collarbone V over cigarette trousers
        torso: over(HER, 37.6, 0),
        square: 2.2,
        torsoInk: (p) => {
          const w = Math.abs(p.s);
          if (p.u < 40.8) return p.u > 39.4 ? (ahead(p) && near(p.s, 0, 1) ? [c.gold, 1] : [c.shoe, 0]) : [c.bottom, 0];
          if (ahead(p) ? p.u > 48.6 && w < (p.u - 48.6) * 0.78 : p.u > 54.2) return ahead(p) ? collarbones(p) : [c.skin, 0];
          if (ahead(p) && p.u > 47.4 && w < (p.u - 47.4) * 0.78 + 0.4) return [c.top, 1];
          return near(w, 3.4, 0.45) && p.u < 47 ? [c.top, 1] : [c.top, 0];
        },
        torsoFold: waisted,
        sleeve: [2.5, 2.1, 1.9],
        sleeveEnd: 1,
        sleeveInk: (p) => (p.t > 0.9 ? rib(c.top, p.t * 40) : [c.top, 0]),
        sleeveFold: sleeveFolds,
        ...slacks,
        shoe: 'heel',
      };
    case 'female_wrap_dress': {
      // one side crosses over the other and ties at the waist
      const lap = (p: Spot): number => 1.4 - (41 - p.u) * 0.2;
      return {
        torso: over(HER, 39.6, 0),
        square: 2.2,
        torsoInk: (p) => {
          const w = Math.abs(p.s);
          if (p.u < 43 && p.u > 41) return [c.top, 1];
          if (ahead(p) ? p.u > 48.4 && w < (p.u - 48.4) * 0.72 : p.u > 54.4) return ahead(p) ? collarbones(p) : [c.skin, 0];
          if (ahead(p) && p.u > 47.2 && w < (p.u - 47.2) * 0.72 + 0.4) return [c.top, 1];
          if (ahead(p) && p.u <= 48 && near(p.s, (48 - p.u) * 0.7, 0.55)) return [c.top, 0, 1];
          return [c.top, 0];
        },
        torsoFold: waisted,
        sleeve: [2.6, 2.4, 2.3],
        sleeveEnd: 0.56,
        sleeveInk: (p) => (p.t > 0.5 ? [c.top, 1] : [c.top, 0]),
        sleeveFold: sleeveFolds,
        skirt: {
          rows: skirtRows(24.4, 1.8),
          ink: (p) => {
            if (p.u > 40) return [c.top, 1];
            // the tie hangs at her side
            if (ahead(p) && p.u > 33 && near(p.s, 3.6 + (40 - p.u) * 0.1, 0.8)) return [c.top, 1];
            if (ahead(p) && near(p.s, lap(p), 0.55)) return [c.top, 0, 1];
            return p.u < 25.6 ? [c.top, -1] : [c.top, 0];
          },
          fold: pleats(37, 36, 0.24),
        },
        ...bare,
        shoe: 'heel',
      };
    }
    case 'female_gold_lapel_suit':
      return {
        // a sleeveless waistcoat over cigarette trousers
        torso: over(HER, 37, 0.1),
        square: 2.2,
        torsoInk: (p) => {
          const w = Math.abs(p.s);
          if (p.u > 53.2 && w > 4.6) return [c.skin, 0];
          if (ahead(p)) {
            const v = (p.u - 46.4) * 0.4;
            if (v > 0 && w < v) return [c.skin, 0];
            if (v > 0 && w < v + 1.7) return [c.gold, near(p.u, 51.2, 0.5) ? -1 : 0];
            if (v > 0 && w < v + 2.5) return [c.top, 0, 1];
            for (const u of [45, 42.4, 39.8]) if (dot(p, 0, u, 0.7)) return [c.gold, 1];
            // the points at the hem
            if (p.u < 38.6 - w * 0.4 + (w > 3 ? 2.4 : 0)) return [c.bottom, 0];
            if (near(p.u, 40.6, 0.5) && near(w, 3.8, 1)) return [c.gold, 0];
          }
          return [c.top, 0];
        },
        torsoFold: waisted,
        sleeve: HER_SLEEVE,
        sleeveEnd: 0,
        sleeveInk: flat(c.skin),
        ...slacks,
        legInk: (p) => (seam(p, HER_LEG) ? [c.gold, -1] : [c.bottom, 0]),
        shoe: 'heel',
      };
    default: {
      const close = 43.4;
      const f: Front = {
        close,
        open: 0.32,
        lapel: 1.9,
        notch: 50.6,
        lapelRamp: c.top,
        under: (p) => (p.u > 50.6 ? [c.skin, 0] : [c.inner, 0]),
        edge: 0.4,
        cutaway: 0.42,
        below: flat(c.bottom, -1),
      };
      return {
        torso: over(HER, 36, 0.25),
        square: 2.2,
        torsoInk: (p) => {
          if (ahead(p)) {
            if (dot(p, 0, close - 0.4, 0.8)) return [c.gold, 1];
            if (p.s > 3.2 && p.s < 5 && near(p.u, 48.4, 0.6)) return [c.accent, 1];
            const got = front(p, c.top, f);
            if (got) return got;
          }
          if (Math.abs(p.a) > 34 && Math.abs(p.a) < 84 && near(p.u, 39, 0.55)) return [c.top, 0, 1];
          return [c.top, 0];
        },
        torsoFold: tailored(true, close),
        sleeve: HER_SLEEVE,
        sleeveEnd: 1,
        sleeveInk: cuffed(c.top, c.inner, c.gold),
        sleeveFold: sleeveFolds,
        skirt: {
          rows: skirtRows(26, 0),
          ink: (p) => (!ahead(p) && near(p.s, 0, 0.6) && p.u < 29 ? [c.bottom, 0, 0] : p.u < 27 ? [c.bottom, -1] : [c.bottom, 0]),
          fold: (p) => (near(p.u, 34.4 - Math.abs(p.s) * 0.18, 0.5) && ahead(p) ? -0.22 : 0),
        },
        ...bare,
        shoe: 'heel',
      };
    }
  }
}
