import { PixelCanvas, poly } from '../pixelEventScenes/pixelCanvas';
import { scatter } from '../pixelEventScenes/sceneTypes';
import type { SceneArt, SceneLayer, ScenePalette } from '../pixelEventScenes/sceneTypes';
import type { HostedArt } from './photoTypes';

/**
 * The one set of paints for every news picture, so that none of them sticks out next to the others.
 * Club inks come on top at render time: p P + S s ours, q Q R T t theirs.
 */
export const HOUSE: ScenePalette = {
  // night to chalk
  0: '#070b14', 1: '#0c1424', 2: '#13203a', 3: '#1d2f4f', 4: '#2e4468', 5: '#4a6288', 6: '#7d93b2', 7: '#b9c6d8', 8: '#e8eef6',
  // grass: under lamps g h, by day G H
  g: '#0c2a1e', h: '#113625', G: '#1b4c33', H: '#225a3d',
  // wood, brass, lamp light
  d: '#1d1512', e: '#3b281c', f: '#66452a', b: '#a8742a', y: '#f0bd45', a: '#fbe7a1',
  // dusk, brick, danger
  u: '#33284f', v: '#6d3f5a', x: '#b96a4b', r: '#a32636', c: '#5a2a2c',
};

export const PHOTO_W = 360;
export const PHOTO_H = 144;

export type Paint = (back: PixelCanvas, front: PixelCanvas) => void;
/** small lights that come and go: flash guns, flares, a clock. The picture must be complete without them */
export type Motion = readonly (readonly [NonNullable<SceneLayer['motion']>, (c: PixelCanvas) => void])[];

/** Most pictures: one plane behind the people, one in front of them. */
export function photoArt(paint: Paint, motion?: Motion): SceneArt {
  return {
    palette: HOUSE,
    paint: () => {
      const back = new PixelCanvas(PHOTO_W, PHOTO_H);
      const front = new PixelCanvas(PHOTO_W, PHOTO_H);
      paint(back, front);
      return [
        { plane: 'back', canvas: back },
        { plane: 'front', canvas: front },
        ...(motion ?? []).map(([cls, draw]): SceneLayer => {
          const canvas = new PixelCanvas(PHOTO_W, PHOTO_H);
          draw(canvas);
          return { plane: 'front', motion: cls, canvas };
        }),
      ];
    },
  };
}

/** the colours of the club whose place it is */
export interface HostInks {
  readonly main: string;
  readonly dark: string;
  readonly light: string;
  readonly trim: string;
  readonly trimDark: string;
  /** dots of a full stand */
  readonly crowd: string;
}

const HOSTS: Readonly<Record<keyof HostedArt, HostInks>> = {
  ours: { main: 'P', dark: 'p', light: '+', trim: 'S', trimDark: 's', crowd: 'PPS654' },
  theirs: { main: 'Q', dark: 'q', light: 'R', trim: 'T', trimDark: 't', crowd: 'QQT654' },
  neutral: { main: '4', dark: '3', light: '5', trim: '7', trimDark: '6', crowd: 'PQ7654' },
};

/** A picture of a place that belongs to a club: painted for our ground, for theirs and for a neutral one. */
export function hostedArt(paint: (back: PixelCanvas, front: PixelCanvas, host: HostInks) => void, motion?: Motion): HostedArt {
  const at = (where: keyof HostedArt) => photoArt((back, front) => paint(back, front, HOSTS[where]), motion);
  return { ours: at('ours'), theirs: at('theirs'), neutral: at('neutral') };
}

/** flat bands of sky from the top down, each `[ink, height]` */
export function bands(c: PixelCanvas, y: number, list: readonly (readonly [string, number])[]): number {
  let at = y;
  for (const [ink, h] of list) {
    c.rect(0, at, PHOTO_W, h, ink);
    // one broken row, the old way of joining two flat colours
    if (at > y) for (let x = 0; x < PHOTO_W; x += 4) c.rect(x, at - 1, 2, 1, ink);
    at += h;
  }
  return at;
}

/** a stand seen from the pitch: rows of single dots, as in every ground of the game */
export function crowd(c: PixelCanvas, x: number, y: number, w: number, h: number, inks: string, salt = 1, fill = 62): void {
  let n = salt * 977;
  for (let yy = y; yy < y + h; yy += 2)
    for (let xx = x + ((yy - y) / 2) % 2; xx < x + w; xx += 3) {
      n++;
      if (scatter(n, salt, 100) < fill) c.px(xx, yy, inks[scatter(n, salt + 3, inks.length)]);
    }
}

/** mown stripes seen from the side, with a touchline */
export function pitch(c: PixelCanvas, y: number, h: number, [dark, light]: string = 'gh', width = 36): void {
  c.rect(0, y, PHOTO_W, h, dark);
  for (let x = 0; x < PHOTO_W; x += width) c.rect(x, y, width / 2, h, light);
}

/** boards along the pitch */
export function boards(c: PixelCanvas, x: number, y: number, w: number, ink = 'P', h = 6): void {
  c.rect(x, y, w, h, '0').rect(x, y + 1, w, h - 3, ink);
  for (let i = x + 8; i < x + w - 20; i += 44) c.rect(i, y + 2, 20, 1, '8');
}

/** a lit head on a mast */
export function lamps(c: PixelCanvas, x: number, y: number, mast: number, on = true): void {
  c.rect(x + 6, y + 6, 2, mast, '3').rect(x, y, 14, 6, '3').rect(x + 1, y + 1, 12, 4, '0');
  for (let i = 0; i < 4; i++) c.rect(x + 1 + i * 3, y + 1, 2, 3, on ? 'a' : '4');
}

export const BALL = ['..0000..', '.087780.', '08800880', '08000080', '07800870', '07777770', '.077770.', '..0000..'];
export const BALL_SMALL = ['.00.', '0880', '0870', '.00.'];

/** the back of a head and shoulders in one dark ink, arms up or not: a fan between us and the pitch */
export function heads(c: PixelCanvas, list: readonly (readonly [x: number, y: number, arms?: 'up' | 'one' | 'scarf'])[], ink = '0', edge = '2', scarf = 'PS'): void {
  for (const [x, y, arms] of list) {
    if (arms === 'up' || arms === 'one') {
      // upper arm, forearm, fist
      c.rect(x - 13, y + 3, 5, 15, ink).rect(x - 14, y - 7, 5, 11, ink).rect(x - 14, y - 12, 6, 6, ink);
      if (arms === 'up') c.rect(x + 8, y + 3, 5, 15, ink).rect(x + 10, y - 5, 5, 9, ink).rect(x + 9, y - 10, 6, 6, ink);
    }
    if (arms === 'scarf') {
      c.rect(x - 14, y - 9, 5, 26, ink).rect(x + 9, y - 9, 5, 26, ink);
      c.rect(x - 16, y - 13, 33, 5, scarf[0]);
      for (let i = x - 13; i < x + 15; i += 8) c.rect(i, y - 13, 3, 5, scarf[1]);
    }
    c.rect(x - 5, y, 10, 11, ink).rect(x - 6, y + 2, 12, 7, ink).rect(x - 3, y - 1, 6, 1, ink);
    c.rect(x - 2, y + 11, 4, 2, ink).rect(x - 9, y + 13, 18, 3, ink).rect(x - 11, y + 15, 22, PHOTO_H - y - 15, ink);
    // light from the pitch on the crown
    c.rect(x - 3, y - 1, 6, 1, edge).px(x - 5, y, edge).px(x + 4, y, edge);
  }
}

export type MiniPose = 'stand' | 'run' | 'cheer' | 'lunge';
/** a player far away on the pitch: shirt, shorts, two legs, no face */
export function mini(c: PixelCanvas, x: number, y: number, side: 'ours' | 'theirs' | 'official' | 'keeper', pose: MiniPose = 'stand', flip = false): void {
  const shirt = side === 'ours' ? 'B' : side === 'theirs' ? 'V' : side === 'keeper' ? 'y' : '0';
  const shorts = side === 'ours' ? 'l' : side === 'theirs' ? 'j' : '0';
  const f = flip ? -1 : 1;
  c.rect(x - 2, y, 6, 1, '0');
  c.rect(x, y - 10, 2, 2, 'x').px(x, y - 11, 'd').px(x + 1, y - 11, 'd');
  c.rect(x - 1, y - 8, 4, 4, shirt).rect(x - 1, y - 4, 4, 1, shorts);
  if (pose === 'cheer') c.rect(x - 2, y - 11, 1, 4, 'x').rect(x + 3, y - 11, 1, 4, 'x');
  else c.rect(x - 2, y - 8, 1, 3, 'x').rect(x + 3, y - 8, 1, 3, 'x');
  if (pose === 'run' || pose === 'lunge') c.px(x + f, y - 3, 'x').px(x + 2 * f, y - 2, 'x').px(x + 3 * f, y - 1, '8').px(x + 1 - f, y - 3, 'x').px(x - f, y - 2, 'x').px(x - 2 * f, y - 1, '8');
  else c.rect(x - 1, y - 3, 1, 2, 'x').rect(x + 2, y - 3, 1, 2, 'x').px(x - 1, y - 1, '8').px(x + 2, y - 1, '8');
}

/** the mesh of a goal over an area; the lines lean by `lean` pixels per cell */
export function mesh(c: PixelCanvas, points: readonly (readonly [number, number])[], cell = 8, ink = '6', lean = 0): void {
  const s = poly(points);
  for (let y = s.y0; y <= s.y1; y++)
    for (let x = s.x0; x <= s.x1; x++) {
      if (!s.has(x, y)) continue;
      const u = x + Math.floor((y * lean) / cell);
      if (((u % cell) + cell) % cell === 0 || y % cell === 0) c.px(x, y, ink);
    }
}

/** a window front, a facade: rows of panes */
export function panes(c: PixelCanvas, x: number, y: number, cols: number, rows: number, w: number, h: number, gap: number, ink: string, lit = '', salt = 5, share = 30): void {
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++)
      c.rect(x + i * (w + gap), y + j * (h + gap), w, h, lit && scatter(j * cols + i, salt, 100) < share ? lit : ink);
}

const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];

/** the cells of a minute on a stadium clock, with its mark, from its own middle; none when nobody knows it */
export function minuteCells(minute: number | undefined): readonly (readonly [x: number, y: number])[] {
  if (minute === undefined || !Number.isInteger(minute) || minute < 0 || minute > 999) return [];
  const text = String(minute);
  const left = -Math.floor((text.length * 4 + 1) / 2);
  const cells: [number, number][] = [[left + text.length * 4, -2], [left + text.length * 4, -1]];
  [...text].forEach((ch, i) => [...DIGITS[Number(ch)]].forEach((on, k) => {
    if (on === '1') cells.push([left + i * 4 + (k % 3), Math.floor(k / 3) - 2]);
  }));
  return cells;
}

/** the cells of a score like "3 - 1" on a 3x5 dot font, from its own middle; null for anything that is no score */
export function scoreCells(text: string | undefined): readonly (readonly [x: number, y: number, side: 'ours' | 'theirs' | 'dash'])[] | null {
  const m = /^(\d{1,2})\s*[-:]\s*(\d{1,2})$/.exec(text ?? '');
  if (!m) return null;
  const cells: [number, number, 'ours' | 'theirs' | 'dash'][] = [[-1, 0, 'dash'], [0, 0, 'dash'], [1, 0, 'dash']];
  const put = (value: string, left: number, side: 'ours' | 'theirs') =>
    [...value].forEach((ch, i) => [...DIGITS[Number(ch)]].forEach((on, k) => {
      if (on === '1') cells.push([left + i * 4 + (k % 3), Math.floor(k / 3) - 2, side]);
    }));
  put(m[1], -3 - m[1].length * 4 + 1, 'ours');
  put(m[2], 3, 'theirs');
  return cells;
}
