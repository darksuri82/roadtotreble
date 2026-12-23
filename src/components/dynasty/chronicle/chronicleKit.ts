import { capsule, join, PixelCanvas, poly } from '../../common/pixelEventScenes/pixelCanvas';
import type { Material, Shape } from '../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../common/pixelEventScenes/sceneTypes';

/** What the twelve chronicle pictures share: light laid in steps, texture for large areas, cloth and crowds. */
export const W = 360;
export const H = 144;

export type Swap = Readonly<Record<string, string>>;

/** whose ground it is: the inks of the seats, the boards and the people in them */
export interface HostInks { shade: string; base: string; light: string; trim: string; dim: string; deep: string }
export const OUR_GROUND: HostInks = { shade: 'p', base: 'P', light: '+', trim: 'S', dim: 's', deep: 'j' };
export const THEIR_GROUND: HostInks = { shade: 'q', base: 'Q', light: 'R', trim: 'T', dim: 't', deep: 'M' };

/** whose match it was to host; a final is nobody's, and its seats and boards are plain grey */
export type Ground = 'home' | 'away' | 'neutral';
/** the grey of one picture: every palette has its own steps between concrete and white */
export const groundOf = (ground: Ground, grey: HostInks): HostInks => (ground === 'away' ? THEIR_GROUND : ground === 'neutral' ? grey : OUR_GROUND);

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** ordered dither over a shape: `level` of 16 cells are hit */
export function dither(s: Shape, level: number): Shape {
  return { ...s, has: (x, y) => BAYER[((y & 3) << 2) | (x & 3)] < level && s.has(x, y) };
}

/** the part of `s` that lies inside `area` */
export function within(s: Shape, area: Shape): Shape {
  return { ...s, has: (x, y) => s.has(x, y) && area.has(x, y) };
}

/** short dashes that shift whatever ink they fall on, so a big plain area gets a grain */
export function speckle(c: PixelCanvas, area: readonly [number, number, number, number], count: number, salt: number, swap: Swap, len = 3): void {
  const [x, y, w, h] = area;
  for (let i = 0; i < count; i++) {
    const px = x + scatter(i, salt, w);
    const py = y + scatter(i, salt + 1, h);
    const run = 1 + scatter(i, salt + 2, len);
    for (let k = 0; k < run; k++) {
      const to = swap[c.at(px + k, py)];
      if (to) c.px(px + k, py, to);
    }
  }
}

/** a row of heads over shoulders; `up` of 10 have their arms in the air */
export function crowdRow(c: PixelCanvas, x0: number, x1: number, y: number, salt: number, coats: readonly string[], skins: readonly string[], up = 0, step = 5): void {
  for (let i = 0, x = x0 + scatter(salt, 91, step); x < x1; i++, x += step + scatter(i, salt, 2)) {
    const coat = coats[scatter(i, salt + 1, coats.length)];
    const skin = skins[scatter(i, salt + 2, skins.length)];
    c.rect(x, y + 3, 4, 5, coat).rect(x + 1, y, 2, 3, skin).px(x + 1, y, scatter(i, salt + 3, 3) ? '0' : skin).px(x + 2, y, '0');
    if (scatter(i, salt + 4, 10) < up) c.rect(x - 1, y - 1, 1, 4, skin).rect(x + 4, y - 2, 1, 5, skin);
  }
}

/** club shirt seen flat, `w` wide at the sleeves; hangs or lies depending on where it is put */
export function shirtFlat(c: PixelCanvas, x: number, y: number, w: number, h: number, cloth: Material, cut = '0'): Shape {
  const s = Math.round(w * 0.22);
  const sleeve = Math.round(h * 0.34);
  const left = poly([[x + s + 2, y], [x + s + 2, y + sleeve - 1], [x + 4, y + sleeve + 2], [x, y + Math.round(h * 0.2)]]);
  const right = poly([[x + w - s - 2, y], [x + w, y + Math.round(h * 0.2)], [x + w - 4, y + sleeve + 2], [x + w - s - 2, y + sleeve - 1]]);
  const body = poly([[x + s, y], [x + Math.round(w * 0.38), y - 2], [x + Math.round(w * 0.62), y - 2], [x + w - s, y], [x + w - s + 1, y + h], [x + s - 1, y + h]]);
  c.form(left, cloth, { cut, rim: 1, core: 1 }).form(right, cloth, { cut, rim: 1, core: 2 }).form(body, cloth, { cut, rim: 1, core: 3 });
  // folds from the shoulders down
  for (const [fx, from] of [[0.36, 0.35], [0.5, 0.6], [0.64, 0.42]] as const) c.rect(x + Math.round(w * fx), y + Math.round(h * from), 1, Math.round(h * (0.94 - from)), cloth[0]);
  return join(left, right, body);
}

/** knitted scarf along a bent line: bars across it, cut straight at both ends with a fringe; `over` = its first end lies folded over something */
export function scarf(c: PixelCanvas, points: ReadonlyArray<readonly [number, number]>, width: number, main: Material, bar: readonly [string, string], salt = 0, over = false): void {
  const legs = points.slice(1).map((b, i) => {
    const a = points[i];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len] as const;
    const along = (x: number, y: number) => (x + 0.5 - a[0]) * u[0] + (y + 0.5 - a[1]) * u[1];
    const limb = capsule(a[0], a[1], width, b[0], b[1], width);
    const last = i === points.length - 2;
    const has = (x: number, y: number) => limb.has(x, y) && (i > 0 || along(x, y) >= 0) && (!last || along(x, y) <= len);
    return { a, b, u, len, along, shape: { ...limb, has } };
  });
  c.form(join(...legs.map((l) => l.shape)), main, { cut: '0', rim: 1, core: 1 });
  let walked = salt;
  for (const { shape, along, len } of legs) {
    const from = walked;
    c.tint({ ...shape, has: (x, y) => shape.has(x, y) && (((from + along(x, y)) % 10) + 10) % 10 < 4 }, { [main[0]]: bar[0], [main[1]]: bar[1], [main[2]]: bar[1] });
    walked += len;
  }
  const tail = (at: readonly [number, number], u: readonly [number, number], out: number) => {
    const reach = 2 + Math.round(width / 3);
    for (let k = 1 - Math.floor(width); k < width; k += 2) {
      const x = at[0] - u[1] * k;
      const y = at[1] + u[0] * k;
      c.line(Math.round(x), Math.round(y), Math.round(x + u[0] * reach * out), Math.round(y + u[1] * reach * out), k % 4 === 0 ? main[1] : bar[1]);
    }
  };
  if (!over) tail(legs[0].a, legs[0].u, -1);
  tail(legs[legs.length - 1].b, legs[legs.length - 1].u, 1);
}
