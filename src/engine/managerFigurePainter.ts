/**
 * v15.3 the coaches' painter, the sibling of the players' one (`pitchHeroSpriteRig`): the same 96px cell, the
 * same light, the same five tones and the same drawn heads. A coach stands or walks, so the body is simpler
 * and the clothes richer: the torso and skirts are hulls (a width and a depth per height), the limbs rows of
 * balls, and each garment inks itself by where on the body a pixel lies, so one lapel shows right from the
 * front, the side and behind.
 *
 * Body coordinates: `s` towards his left hand, `u` up from the ground, `f` forward. No DOM (worker, tests).
 */
import { HERO_CELL, HERO_LINE, mix } from './pitchHeroSpriteRig';
import type { HeroRamp } from './pitchHeroSpriteRig';
import { HERO_HEAD_CX, HERO_HEAD_CY, HERO_HEAD_H, HERO_HEAD_W } from './pitchHeroHeadArt';

export type FigureView = 'front' | 'side' | 'back';
export type Point = readonly [s: number, u: number, f: number];

/** Where a painted pixel lies on the body. */
export interface Spot {
  s: number;
  u: number;
  f: number;
  /** degrees round the hull from the front, his left positive */
  a: number;
  /** how far along the limb (0 its root) */
  t: number;
  /** off the limb's axis: away from the body, and forward */
  out: number;
  fwd: number;
  /** the figure is seen from the side */
  beside: boolean;
}

/** A ramp, a tone up or down, and optionally one fixed tone (0 is the line). */
export type Ink = readonly [ramp: HeroRamp, shift: number, fixed?: number];
export type Paint = (p: Spot) => Ink;
/** height, half width, half depth, how far it sits forward */
export type HullRow = readonly [u: number, w: number, d: number, f: number];

export interface FigurePart {
  readonly group: number;
  /** how softly it melts into the rest of its group */
  readonly k: number;
  /** rows from the top down; the ends are cut flat */
  readonly hull?: readonly HullRow[];
  /** 2 is an ellipse, more is boxier */
  readonly square?: number;
  /** a coat worn open: half the width of the gap down its front at a height */
  readonly gap?: (u: number) => number;
  /** the inside of its far half, seen through the gap */
  readonly lining?: boolean;
  readonly balls?: readonly (readonly [c: Point, r: number, t: number])[];
  /** which side of the body a limb is on (his left is 1) */
  readonly side?: 1 | -1;
  readonly paint: Paint;
  /** creases: added to the light at a spot */
  readonly fold?: (p: Spot) => number;
  /** nothing past this plane */
  readonly cut?: { readonly at: Point; readonly n: Point };
  /** drawn over the head where it lies in front of it */
  readonly overHead?: boolean;
  /** legs: whatever hull covers them stays in front, however far the knee comes up */
  readonly under?: boolean;
  /** a sleeve: below the armpit a line parts it from the body */
  readonly armpit?: number;
}

export interface FigureHead {
  /** colour per head-cell pixel (-1 none) and the line round it */
  readonly col: Int32Array;
  readonly edge: Int32Array;
  readonly at: Point;
}

const N = HERO_CELL;
const NN = N * N;
export const FIGURE_CENTER = N / 2;
/** The sole row. */
export const FIGURE_FOOT = 93;
const EMPTY = -1e9;
const MAX_GROUPS = 14;
const LIGHT = [-0.482, -0.636, 0.602] as const;
const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);

const partZ = new Float32Array(NN);
const partB = new Int16Array(NN);
const groupZ = Array.from({ length: MAX_GROUPS }, () => new Float32Array(NN));
const groupBest = Array.from({ length: MAX_GROUPS }, () => new Float32Array(NN));
const groupId = Array.from({ length: MAX_GROUPS }, () => new Uint8Array(NN));
const groupB = Array.from({ length: MAX_GROUPS }, () => new Int16Array(NN));
const Z = new Float32Array(NN);
const ID = new Uint8Array(NN);
const GR = new Uint8Array(NN);
const BALL = new Int16Array(NN);
const TONE = new Uint8Array(NN);
const TONE_WAS = new Uint8Array(NN);
const OUT = new Int32Array(NN);
const EDGE = new Int32Array(NN);
const COVER = new Uint8Array(NN);

/** A row of a hull between its given ones: a smooth curve through them. */
function rowAt(rows: readonly HullRow[], u: number, out: [number, number, number]): void {
  let i = 0;
  while (i < rows.length - 2 && u < rows[i + 1][0]) i += 1;
  const p1 = rows[i];
  const p2 = rows[i + 1];
  const p0 = rows[i - 1] ?? p1;
  const p3 = rows[i + 2] ?? p2;
  const t = clamp01((p1[0] - u) / (p1[0] - p2[0] || 1));
  for (let c = 0; c < 3; c += 1) {
    const [a, b, q, d] = [p0[c + 1], p1[c + 1], p2[c + 1], p3[c + 1]];
    out[c] = 0.5 * (2 * b + (q - a) * t + (2 * a - 5 * b + 4 * q - d) * t * t + (3 * b - a - 3 * q + d) * t * t * t);
  }
}

/** Paints one figure; -1 where nothing is. */
export function paintFigure(parts: readonly FigurePart[], view: FigureView, head: FigureHead): Int32Array {
  const side = view === 'side';
  const mirror = view === 'back' ? -1 : 1;
  const X = (p: Point): number => N / 2 + (side ? p[2] : p[0] * mirror);
  const Y = (p: Point): number => FIGURE_FOOT + 1 - p[1];
  const D = (p: Point): number => (side ? -p[0] : p[2] * mirror);
  const spot: Spot = { s: 0, u: 0, f: 0, a: 0, t: 0, out: 0, fwd: 0, beside: side };
  const row: [number, number, number] = [0, 0, 0];
  const place = (x: number, y: number, z: number): void => {
    const h = x + 0.5 - N / 2;
    spot.u = FIGURE_FOOT + 0.5 - y;
    spot.s = side ? -z : h * mirror;
    spot.f = side ? h : z * mirror;
  };
  const locate = (part: FigurePart, b: number): void => {
    if (part.hull) {
      rowAt(part.hull, spot.u, row);
      spot.a = (Math.atan2(spot.s / row[0], (spot.f - row[2]) / row[1]) * 180) / Math.PI;
      spot.t = (part.hull[0][0] - spot.u) / (part.hull[0][0] - part.hull[part.hull.length - 1][0]);
      spot.out = Math.abs(spot.s);
      spot.fwd = spot.f - row[2];
    } else if (part.balls) {
      const [c, , t] = part.balls[b];
      spot.t = t;
      spot.out = (spot.s - c[0]) * (part.side ?? 1);
      spot.fwd = spot.f - c[2];
      spot.a = 0;
    }
  };

  for (const g of groupZ) g.fill(EMPTY);
  parts.forEach((part, at) => {
    partZ.fill(EMPTY);
    if (part.hull) {
      const rows = part.hull;
      const e = part.square ?? 2.3;
      const y0 = Math.max(1, Math.round(Y([0, rows[0][0], 0])));
      const y1 = Math.min(N - 2, Math.round(Y([0, rows[rows.length - 1][0], 0])) - 1);
      for (let y = y0; y <= y1; y += 1) {
        rowAt(rows, FIGURE_FOOT + 0.5 - y, row);
        const [w, d, f] = row;
        const wide = side ? d : w;
        const deep = side ? w : d;
        const cx = N / 2 + (side ? f : 0);
        const cz = side ? 0 : f * mirror;
        for (let x = Math.max(1, Math.ceil(cx - wide - 0.5)); x <= Math.min(N - 2, Math.floor(cx + wide - 0.5)); x += 1) {
          const q = 1 - Math.abs((x + 0.5 - cx) / wide) ** e;
          if (q <= 0) continue;
          const z = cz + (part.lining ? -0.86 : 1) * deep * q ** (1 / e);
          if (part.gap) {
            place(x, y, z);
            if (spot.f > f && Math.abs(spot.s) < part.gap(spot.u)) continue;
          }
          partZ[y * N + x] = z;
        }
      }
    }
    part.balls?.forEach(([c, r], b) => {
      const [cx, cy, cz] = [X(c), Y(c), D(c)];
      for (let y = Math.max(1, Math.ceil(cy - r - 0.5)); y <= Math.min(N - 2, Math.floor(cy + r - 0.5)); y += 1) {
        const left = r * r - (y + 0.5 - cy) ** 2;
        for (let x = Math.max(1, Math.ceil(cx - r - 0.5)); x <= Math.min(N - 2, Math.floor(cx + r - 0.5)); x += 1) {
          const q = left - (x + 0.5 - cx) ** 2;
          if (q <= 0) continue;
          const z = cz + Math.sqrt(q);
          const i = y * N + x;
          if (z <= partZ[i]) continue;
          if (part.cut) {
            place(x, y, z);
            const { at: p, n } = part.cut;
            if ((spot.s - p[0]) * n[0] + (spot.u - p[1]) * n[1] + (spot.f - p[2]) * n[2] > 0) continue;
          }
          partZ[i] = z;
          partB[i] = b;
        }
      }
    });
    const F = groupZ[part.group];
    const best = groupBest[part.group];
    const gid = groupId[part.group];
    const gb = groupB[part.group];
    for (let i = 0; i < NN; i += 1) {
      const z = partZ[i];
      if (z === EMPTY) continue;
      const was = F[i];
      const first = was === EMPTY;
      if (first) F[i] = z;
      else {
        const h = clamp01(0.5 + (0.5 * (z - was)) / part.k);
        F[i] = was + (z - was) * h + part.k * h * (1 - h);
      }
      if (first || z > best[i]) {
        best[i] = z;
        gid[i] = at + 1;
        gb[i] = partB[i];
      }
    }
  });
  const covered = COVER.fill(0);
  parts.forEach((part) => {
    if (!part.hull || part.under) return;
    const F = groupZ[part.group];
    for (let i = 0; i < NN; i += 1) if (F[i] !== EMPTY && parts[groupId[part.group][i] - 1].hull) covered[i] = 1;
  });
  Z.fill(EMPTY);
  ID.fill(0);
  GR.fill(255);
  for (let g = 0; g < MAX_GROUPS; g += 1) {
    const F = groupZ[g];
    for (let i = 0; i < NN; i += 1) {
      if (F[i] <= Z[i] || (covered[i] === 1 && parts[groupId[g][i] - 1].under)) continue;
      Z[i] = F[i];
      ID[i] = groupId[g][i];
      GR[i] = g;
      BALL[i] = groupB[g][i];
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
  for (let i = N; i < NN - N; i += 1) {
    if (ID[i] === 0) continue;
    const nx = -slope(i, i - 1, i + 1);
    const ny = -slope(i, i - N, i + N);
    const part = parts[ID[i] - 1];
    let d = (nx * LIGHT[0] + ny * LIGHT[1] + LIGHT[2]) / Math.sqrt(nx * nx + ny * ny + 1);
    if (part.fold) {
      place(i % N, Math.floor(i / N), Z[i]);
      locate(part, BALL[i]);
      d += part.fold(spot);
    }
    TONE[i] = d > 0.93 ? 4 : d > 0.5 ? 3 : d > 0.12 ? 2 : 1;
  }
  const count = [0, 0, 0, 0, 0];
  for (let pass = 0; pass < 2; pass += 1) {
    TONE_WAS.set(TONE);
    for (let i = N; i < NN - N; i += 1) {
      if (ID[i] === 0) continue;
      count.fill(0);
      let n = 0;
      for (let dy = -N; dy <= N; dy += N) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const j = i + dy + dx;
          if (j === i || ID[j] !== ID[i]) continue;
          count[TONE_WAS[j]] += 1;
          n += 1;
        }
      }
      // a thread of light one dot wide on a broad garment reads as a scratch
      if (TONE_WAS[i] === 4 && count[4] < 3 && parts[ID[i] - 1].hull) {
        TONE[i] = 3;
        continue;
      }
      if (n < 4 || count[TONE_WAS[i]] > 1) continue;
      TONE[i] = count.indexOf(Math.max(...count));
    }
  }

  // --- ink: each garment says what lies at the spot; a line where one thing is well in front of another
  OUT.fill(-1);
  for (let i = N; i < NN - N; i += 1) {
    const id = ID[i];
    if (id === 0) continue;
    const part = parts[id - 1];
    place(i % N, Math.floor(i / N), Z[i]);
    locate(part, BALL[i]);
    const u = spot.u;
    const [ramp, shift, fixed] = part.paint(spot);
    let line = false;
    let soft = false;
    for (let k = 0; k < 4; k += 1) {
      const j = k === 0 ? i - 1 : k === 1 ? i - N : k === 2 ? i + 1 : i + N;
      if (ID[j] === 0 || ID[j] === id) continue;
      const other = parts[ID[j] - 1];
      if (GR[j] === GR[i] && other.armpit !== undefined && part.armpit === undefined && u < other.armpit && k !== 1) {
        line = true;
        continue;
      }
      if (Z[j] <= Z[i]) continue;
      const gap = Z[j] - Z[i];
      if (GR[j] !== GR[i] ? gap > 1 : gap > 2.6) line = true;
      else if (k < 2) soft = true;
    }
    for (let k = 0; k < 3 && !soft; k += 1) {
      const j = k === 0 ? i - N - 1 : k === 1 ? i - 2 * N : i - 2;
      if (j > 0 && ID[j] !== 0 && GR[j] !== GR[i] && Z[j] > Z[i] + 2) soft = true;
    }
    const tone = fixed ?? Math.max(1, Math.min(4, TONE[i] + shift));
    OUT[i] = ramp[line ? 0 : soft ? Math.max(Math.min(1, tone), tone - 1) : tone];
    EDGE[i] = mix(ramp[0], HERO_LINE, 0.62);
  }

  // --- the head, seated on the neck
  const hx = Math.round(X(head.at));
  const hy = Math.round(Y(head.at));
  const hz = D(head.at);
  const HEAD = 254;
  for (let y = 0; y < HERO_HEAD_H; y += 1) {
    const sy = hy + y - HERO_HEAD_CY;
    if (sy < 1 || sy >= N - 1) continue;
    for (let x = 0; x < HERO_HEAD_W; x += 1) {
      const c = head.col[y * HERO_HEAD_W + x];
      const sx = hx + x - HERO_HEAD_CX;
      if (c < 0 || sx < 1 || sx >= N - 1) continue;
      const i = sy * N + sx;
      const z = hz + 0.8 * Math.sqrt(Math.max(0, 169 - (sx - hx) ** 2 - (sy - hy) ** 2));
      if (ID[i] !== 0 && ID[i] !== HEAD && parts[ID[i] - 1].overHead && Z[i] > z + 1) continue;
      OUT[i] = c;
      EDGE[i] = head.edge[y * HERO_HEAD_W + x];
      GR[i] = HEAD;
      ID[i] = HEAD;
    }
  }
  for (let i = 2 * N; i < NN - N; i += 1) {
    if (ID[i] === 0 || GR[i] === HEAD) continue;
    const part = parts[ID[i] - 1];
    if (part.overHead) continue;
    const under = GR[i - N] === HEAD ? 1 : GR[i - 2 * N] === HEAD ? 2 : 0;
    if (under === 0) continue;
    place(i % N, Math.floor(i / N), Z[i]);
    locate(part, BALL[i]);
    const [ramp] = part.paint(spot);
    OUT[i] = under === 1 ? ramp[1] : ramp[Math.max(1, Math.min(2, TONE[i]))];
  }

  // --- into the cell: the lowest pixel stands on the foot line, one line round it all
  let low = 0;
  for (let i = NN - 1; i >= 0 && low === 0; i -= 1) if (OUT[i] >= 0) low = Math.floor(i / N);
  const drop = (FIGURE_FOOT - low) * N;
  const pixels = new Int32Array(NN).fill(-1);
  for (let y = 0; y < N; y += 1) {
    for (let x = 0; x < N; x += 1) {
      const i = y * N + x;
      const to = i + drop;
      if (to < 0 || to >= NN) continue;
      if (OUT[i] >= 0) {
        pixels[to] = OUT[i];
        continue;
      }
      const j = y > 0 && OUT[i - N] >= 0 ? i - N : x > 0 && OUT[i - 1] >= 0 ? i - 1 : x < N - 1 && OUT[i + 1] >= 0 ? i + 1 : y < N - 1 && OUT[i + N] >= 0 ? i + N : -1;
      if (j >= 0) pixels[to] = EDGE[j];
    }
  }
  return pixels;
}

/** Balls from one joint to the next, `n` steps. */
export function limb(points: readonly Point[], radius: (t: number) => number, n = 16): (readonly [Point, number, number])[] {
  const out: (readonly [Point, number, number])[] = [];
  const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1], p[2] - points[i][2]));
  const total = lengths.reduce((a, b) => a + b, 0) || 1;
  let walked = 0;
  lengths.forEach((l, i) => {
    const steps = Math.max(1, Math.round((n * l) / total));
    for (let k = i === 0 ? 0 : 1; k <= steps; k += 1) {
      const q = k / steps;
      const t = (walked + l * q) / total;
      const [a, b] = [points[i], points[i + 1]];
      out.push([[a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q], radius(t), t]);
    }
    walked += l;
  });
  return out;
}
