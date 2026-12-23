import { photographer } from '../../common/pixelEventScenes/figures';
import { box, oval, PixelCanvas, poly } from '../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../common/pixelEventScenes/sceneTypes';
import type { SceneArt, SceneLayer } from '../../common/pixelEventScenes/sceneTypes';
import { crowdRow, dither, groundOf, H, OUR_GROUND, speckle, THEIR_GROUND, W, within } from './chronicleKit';
import type { Ground, HostInks } from './chronicleKit';

/**
 * He slides to the corner under the clock, with our people up: the whole stand at home, the corner block away, our
 * half of it in a final. Floodlight from the left, amber from the board.
 */
const GREY: HostInks = { shade: '3', base: '4', light: '5', trim: '6', dim: '5', deep: '2' };
const SEGMENTS: Readonly<Record<string, string>> = {
  0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g',
};
const BOARD = { x: 118, y: 5, w: 104, h: 40 };
/** first column of our people: right of one of the gangways when the stand is not all ours */
const FROM: Readonly<Record<Ground, number>> = { home: -3, away: 272, neutral: 84 };

/** seven-segment figure 15x25: lit bars amber, dead bars still faintly there */
function digit(c: PixelCanvas, x: number, y: number, value: string) {
  const bars = { a: [2, 0, 11, 3], b: [12, 2, 3, 10], c: [12, 13, 3, 10], d: [2, 22, 11, 3], e: [0, 13, 3, 10], f: [0, 2, 3, 10], g: [2, 11, 11, 3] } as const;
  for (const [bx, by, w, h] of Object.values(bars)) c.rect(x + bx, y + by, w, h, '9');
  for (const name of SEGMENTS[value]) {
    const [bx, by, w, h] = bars[name as keyof typeof bars];
    c.rect(x + bx, y + by, w, h, 'y').rect(x + bx, y + by, w > h ? w : 1, w > h ? 1 : h, 'Y');
  }
}

/** the clock itself, a small picture of its own: minutes as they were, two or three figures; dashes when nobody noted them */
function clock(minute?: number): PixelCanvas {
  const c = new PixelCanvas(W, H);
  const mm = minute === undefined ? '--' : String(minute).padStart(2, '0');
  const [first, pitch, colon, ss] = mm.length > 2 ? [6, 17, 58, 64] : [9, 20, 50, 59];
  const { x, y } = BOARD;
  [...mm].forEach((v, i) => digit(c, x + first + i * pitch, y + 5, v));
  c.rect(x + colon, y + 11, 3, 3, 'y').rect(x + colon, y + 21, 3, 3, 'y');
  for (const k of [0, 1]) digit(c, x + ss + k * pitch, y + 5, minute === undefined ? '-' : '0');
  return c;
}

function paint(ground: Ground): SceneLayer[] {
  const away = ground === 'away';
  const home = ground === 'home';
  const host = groundOf(ground, GREY);
  const c = new PixelCanvas(W, H);
  c.rect(0, 0, W, H, '0').rect(0, 0, W, 24, '1');
  // roof: truss, underside, the lamps on its edge
  c.fill(poly([[0, 0], [W, 0], [W, 13], [0, 21]]), '0');
  for (let x = -6; x < W; x += 16) c.line(x, 19 - Math.round(x / 45), x + 8, 6, '2').line(x + 8, 6, x + 16, 18 - Math.round(x / 45), '2');
  c.line(0, 21, 359, 13, '3').line(0, 22, 359, 14, '2');
  // the stand, every row a little bigger than the one behind it
  c.rect(0, 23, W, 60, '1');
  [24, 30, 36, 43, 50, 57, 64, 71].forEach((y, r) => {
    const people = (x0: number, x1: number, { shade, base, trim }: HostInks, up: number) =>
      crowdRow(c, x0, x1, y, 20 + r, r < 3 ? [shade, '2', shade, '1', '3'] : [base, shade, base, trim, '2', shade, '3'], r < 3 ? ['3', 'n'] : ['n', 'o', 'n'], up, 5);
    // only our people have their arms up
    if (!home) people(-3, away ? 258 : 70, THEIR_GROUND, 0);
    people(FROM[ground], W, OUR_GROUND, r < 3 ? 3 : 6);
  });
  // gangway and its rail break the wall of people
  for (const [x, w] of [[74, 9], [262, 9]] as const) {
    c.fill(poly([[x, 23], [x + w, 23], [x + w + 5, 80], [x - 5, 80]]), '2');
    for (let y = 26; y < 80; y += 4) c.rect(x - 4, y, w + 8, 1, '1');
    c.line(x - 1, 23, x - 6, 80, '4').line(x + w, 23, x + w + 5, 80, '4');
  }
  // flags over the crowd
  for (const [x, y, s] of [...(away ? [[350, 40, -1]] : home ? [[28, 40, 1], [238, 48, 1]] : [[238, 48, 1]]), [306, 34, -1]]) {
    c.line(x, y + 20, x + s * 3, y - 8, '5');
    c.fill(poly([[x + s * 3, y - 8], [x + s * 14, y - 10], [x + s * 25, y - 5], [x + s * 24, y + 6], [x + s * 13, y + 2], [x + s * 2, y + 5]].map(([a, b]) => [a, b] as const)), 'P');
    c.fill(poly([[x + s * 3, y - 4], [x + s * 14, y - 6], [x + s * 25, y - 1], [x + s * 24, y + 2], [x + s * 13, y - 2], [x + s * 2, y + 1]].map(([a, b]) => [a, b] as const)), 'S');
    c.tint(poly([[x + s * 14, y - 12], [x + s * 18, y - 12], [x + s * 17, y + 8], [x + s * 13, y + 8]]), { P: 'p', S: 's' });
  }
  // scoreboard hung from the roof
  const { x: bx, y: by, w: bw, h: bh } = BOARD;
  c.rect(bx + 16, 0, 3, by, '3').rect(bx + bw - 19, 0, 3, by, '3');
  c.rect(bx - 2, by - 2, bw + 4, bh + 4, '0').rect(bx - 1, by - 1, bw + 2, bh + 2, '3').rect(bx - 1, by - 1, bw + 2, 1, '5').rect(bx, by, bw, bh, '0');
  for (let x = bx + 2; x < bx + bw - 1; x += 4) c.rect(x, by + bh - 4, 2, 2, (x >> 2) % 3 ? '9' : 'y');
  // its light on the heads underneath
  const glow = poly([[bx - 4, by + bh + 2], [bx + bw + 4, by + bh + 2], [bx + bw + 26, 82], [bx - 26, 82]]);
  c.tint(dither(glow, 6), { 1: '9', 2: '9', n: 'o', 3: '4' });
  // floodlight bank and its beam
  c.tint(poly([[20, 18], [52, 18], [214, 83], [0, 83], [0, 40]]), { 0: '1', 1: '2', 2: '3', n: 'o' });
  c.rect(14, 4, 44, 14, '0').rect(14, 4, 44, 1, '4');
  for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) c.rect(16 + i * 6, 6 + j * 6, 5, 5, '5').rect(17 + i * 6, 6 + j * 6, 3, 4, '6');

  // boards with people hanging over them
  c.rect(0, 79, W, 13, '0').rect(0, 80, W, 10, host.shade).rect(0, 80, W, 1, host.base);
  for (let i = 0; i < 8; i++) {
    const x = -18 + i * 50;
    if (i % 2) c.fill(poly([[x + 4, 83], [x + 30, 83], [x + 26, 87], [x, 87]]), host.trim).rect(x + 34, 83, 6, 5, host.base);
    else c.rect(x + 2, 82, 12, 6, host.trim).rect(x + 4, 83, 8, 4, host.shade).rect(x + 18, 84, 22, 2, host.base);
    c.rect(x + 45, 80, 1, 10, '0');
  }
  for (const x of away ? [276, 300, 318, 342] : home ? [12, 58, 134, 158, 224, 300, 330] : [134, 158, 224, 300, 330]) {
    c.rect(x, 74, 6, 6, x % 3 ? 'P' : 'S').rect(x + 1, 70, 4, 5, 'o').rect(x + 1, 69, 4, 2, '0').rect(x - 2, 77, 2, 7, 'o').rect(x + 6, 76, 2, 9, 'o').rect(x - 2, 83, 2, 1, 'n').rect(x + 6, 84, 2, 1, 'n');
  }

  // grass, mown in bands that meet the touchline
  c.rect(0, 92, W, H - 92, 'g').rect(0, 91, W, 1, '0');
  for (let i = 0; i < 6; i++) c.fill(poly([[-20 + i * 72, 92], [16 + i * 72, 92], [-26 + i * 94, H], [-74 + i * 94, H]]), 'G');
  c.tint(oval(150, 116, 168, 26), { g: 'G', G: 'i' });
  c.tint(poly([[290, 92], [W, 92], [W, H], [330, H]]), { G: 'g', i: 'G' });
  speckle(c, [0, 94, W, 50], 230, 31, { g: 'G', G: 'i', i: 'G' }, 4);
  // touchline, goal line and the quarter circle
  c.rect(0, 97, 286, 2, '6').rect(0, 99, 286, 1, 'g');
  c.line(286, 97, 359, 126, '6', 2).line(286, 99, 359, 128, 'g');
  const arc = oval(286, 98, 40, 13);
  const inner = oval(286, 98, 37.5, 11.6);
  c.fill({ ...arc, has: (x, y) => arc.has(x, y) && !inner.has(x, y) && y > 98 && (y - 98) * 73 > (x - 286) * 29 }, '6');
  // corner flag
  c.fill(oval(294, 100, 12, 1.6), '0').rect(285, 48, 3, 51, '0').rect(285, 48, 2, 51, '6').rect(286, 48, 1, 51, '5');
  c.form(poly([[288, 49], [303, 53], [312, 51], [310, 62], [301, 66], [288, 64]]), [host.shade, host.base, host.light], { cut: '0', rim: 1, core: 2 });
  c.tint(poly([[288, 55], [303, 59], [312, 56], [312, 60], [303, 63], [288, 59]]), { [host.base]: host.trim, [host.shade]: host.dim, [host.light]: host.trim }).rect(302, 54, 1, 10, host.shade);

  // two furrows behind his knees, turf still in the air
  for (const [y, x0] of [[121, 70], [127, 44]] as const) {
    c.fill(poly([[x0, y], [212, y - 2], [212, y + 3], [x0 + 20, y + 2]]), '9').line(x0 + 4, y, 210, y - 2, '0');
    for (let i = 0; i < 34; i++) {
      const x = x0 + scatter(i, y, 206 - x0);
      c.rect(x, y - 3 + scatter(i, y + 1, 7), 2 + scatter(i, y + 2, 3), 1, i % 3 ? 'i' : 'G').px(x + 1, y - 3 + scatter(i, y + 3, 7), 'i');
    }
  }
  for (let i = 0; i < 44; i++) {
    const t = scatter(i, 41, 100) / 100;
    const x = 200 - Math.round(t * 78);
    c.rect(x, 122 - Math.round(Math.sin(t * 2.4) * (8 + scatter(i, 42, 24))), 1 + scatter(i, 43, 3), 1 + scatter(i, 44, 2), i % 4 === 0 ? '9' : i % 3 ? 'i' : 'G');
  }
  // shadows: away from the bank on the left
  c.fill(poly([[208, 127], [238, 127], [274, 132], [246, 134]]), '0').fill(oval(224, 129, 20, 2.6), '0');
  for (const [x, y] of [[158, 112], [104, 116]] as const) c.fill(poly([[x - 8, y - 1], [x + 10, y - 1], [x + 42, y + 3], [x + 22, y + 4]]), 'g').fill(oval(x, y - 0.5, 11, 1.8), '0');
  c.fill(poly([[20, 107], [44, 107], [72, 111], [50, 112]]), 'g').fill(oval(29, 107.5, 17, 1.8), '0');

  // paper rolls thrown from the stand, still unrolling
  for (const [x0, y0, x1, y1, sag] of [[322, 40, 246, 94, 26], ...(away ? [[348, 54, 262, 108, 22]] : home ? [[52, 30, 129, 106, 26], [16, 52, 70, 104, 18]] : [[100, 34, 136, 106, 26]])]) {
    let [px, py] = [x0, y0];
    for (let k = 1; k <= 26; k++) {
      const t = k / 26;
      const x = Math.round(x0 + (x1 - x0) * t + Math.sin(k * 1.3) * 3 * t);
      const y = Math.round(y0 + (y1 - y0) * t * t - Math.sin(t * 3.14) * sag * 0.7);
      c.line(px, py, x, y, k % 3 ? '6' : '5');
      [px, py] = [x, y];
    }
    c.fill(oval(px, py, 2.6, 2.6), '6').px(px, py, '4');
  }

  const f = new PixelCanvas(W, H);
  f.blit(photographer(['0', '1', '3'], 'cap', ['p', 'P', '+']), 318, 82, { flip: true, inks: { R: 'y', H: '0', h: '2', O: 'o' } });
  // grass blades in front of the lens
  for (let i = 0; i < 40; i++) {
    const x = scatter(i, 51, 300);
    const h = 3 + scatter(i, 52, 6);
    f.line(x, H - 1, x + scatter(i, 53, 5) - 2, H - h, i % 3 ? '0' : 'g');
  }
  const flashes = (salt: number) => {
    const p = new PixelCanvas(W, H);
    for (let i = 0; i < 9; i++) {
      const x = scatter(i, salt, W);
      const y = 28 + scatter(i, salt + 1, 44);
      if (within(box(BOARD.x - 6, 0, BOARD.w + 12, 52), box(0, 0, W, H)).has(x, y)) continue;
      p.rect(x - 2, y, 5, 1, '5').rect(x, y - 2, 1, 5, '5').px(x, y, '6');
    }
    return p;
  };
  return [
    { plane: 'back', canvas: c },
    { plane: 'back', canvas: flashes(71), motion: 'hero-pixel-twinkle' },
    { plane: 'back', canvas: flashes(81), motion: 'hero-pixel-twinkle-delayed' },
    { plane: 'front', canvas: f },
  ];
}

const NIGHT = {
  0: '#0a0814', 1: '#16132b', 2: '#262148', 3: '#40386c', 4: '#66609c', 5: '#aaa6da', 6: '#f5f2ff',
  9: '#4a2a1c', y: '#ff9f2e', Y: '#ffdc8a', g: '#123f30', G: '#1b5b3f', i: '#2f7f50',
  n: '#6d413c', o: '#c1875f', O: '#c1875f', H: '#0a0814', h: '#262148',
};

export const LATE_HERO: SceneArt = { palette: NIGHT, paint: () => paint('home') };
export const LATE_HERO_AWAY: SceneArt = { palette: NIGHT, paint: () => paint('away') };
export const LATE_HERO_NEUTRAL: SceneArt = { palette: NIGHT, paint: () => paint('neutral') };

const CLOCKS = new Map<number | undefined, SceneArt>();

/** the figures of one minute, painted once */
export function stadiumClock(minute?: number): SceneArt {
  const shown = minute !== undefined && Number.isInteger(minute) && minute >= 0 && minute < 1000 ? minute : undefined;
  let art = CLOCKS.get(shown);
  if (!art) CLOCKS.set(shown, (art = { palette: NIGHT, paint: () => [{ plane: 'back', canvas: clock(shown) }] }));
  return art;
}
