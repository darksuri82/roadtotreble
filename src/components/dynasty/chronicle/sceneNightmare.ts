import { box, oval, PixelCanvas, poly } from '../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../common/pixelEventScenes/sceneTypes';
import type { SceneArt, SceneLayer } from '../../common/pixelEventScenes/sceneTypes';
import { dither, groundOf, H, scarf, speckle, W, within } from './chronicleKit';
import type { Ground, HostInks } from './chronicleKit';

/**
 * An hour after the worst defeat: the board is off, the last light comes out of the exit, one seat is still taken.
 * On their ground the seats are theirs, and only the block round him has our scarves in it; after a final they are grey.
 */
const GREY: HostInks = { shade: '3', base: '4', light: '5', trim: '6', dim: '5', deep: '2' };
/** where he sits: the seats right in front of him are whole, so they cover him from the lap down */
const HIS_SEAT = 150;
/** top edge of every row, back to front, and the width of its seats */
const ROWS = [[31, 9], [38, 10], [46, 11], [55, 12], [65, 14], [77, 16], [91, 18], [107, 20], [125, 23]] as const;
const AISLE = 232;
const DOOR = { x: 214, y: 27, w: 40, h: 34 };

/** seat back with its lit top edge; `tone` says how much of the exit light reaches it */
function seat(c: PixelCanvas, x: number, y: number, w: number, tone: number, up: boolean, host: HostInks) {
  const [shade, base, rim] = [['1', host.deep, host.shade], [host.deep, host.shade, host.base], [host.shade, host.base, host.light]][tone];
  const h = Math.round(w * 0.86);
  c.rect(x + 1, y, w - 2, 1, rim).rect(x, y + 1, w, h - 1, base).rect(x + w - 1, y + 1, 1, h - 1, shade).rect(x, y + h, w, 1, '0').rect(x + 2, y + 2, w - 4, 1, shade);
  if (w > 11) c.rect(x + (w >> 1) - 2, y + 3, 4, 2, '0').rect(x + (w >> 1) - 1, y + 4, 2, 1, '3');
  // tipped up, or left down by whoever went last
  if (up) c.rect(x + 1, y + h + 1, w - 2, Math.max(2, h >> 2), shade).rect(x + 1, y + h + 1, w - 2, 1, base);
  else c.rect(x, y + h + 1, w, 2, base).rect(x, y + h + 1, w, 1, rim).rect(x, y + h + 3, w, 1, '0');
}

const light = (x: number, y: number) => {
  const d = Math.hypot((x - AISLE) * 0.85, (y - 60) * 1.1);
  return d < 46 ? 2 : d < 104 ? 1 : 0;
};

function row(c: PixelCanvas, r: number, host: HostInks) {
  const [y, w] = ROWS[r];
  const next = r + 1 < ROWS.length ? ROWS[r + 1][0] : H;
  const gap = 24 + r * 5;
  // concrete step the row stands on
  c.rect(0, y - 2, W, next - y + 2, '1').rect(0, y - 2, W, 1, '2');
  for (let i = 0; i < 44; i++) {
    const x = -8 + i * (w + 2) + ((r * 5) % 7);
    if (x > W) break;
    if (Math.abs(x + w / 2 - AISLE) < gap / 2 + w / 2) continue;
    // a few are broken off
    if (scatter(i, r + 11, 23) === 0 && !(r === 7 && Math.abs(x + w / 2 - HIS_SEAT) < 34)) {
      c.rect(x + 2, y + (w >> 1), 2, 4, '3').rect(x + w - 4, y + (w >> 1), 2, 4, '3');
      continue;
    }
    seat(c, x, y, w, light(x + w / 2, y), scatter(i, r + 7, 5) > 0, host);
  }
}

function paint(ground: Ground): SceneLayer[] {
  const away = ground === 'away';
  const host = groundOf(ground, GREY);
  const c = new PixelCanvas(W, H);
  c.rect(0, 0, W, H, '0');
  // underside of the roof, girders running back into the dark
  c.rect(0, 0, W, 27, '1');
  for (let i = -5; i <= 5; i++) c.line(180 + i * 26, 25, 180 + i * 64, 0, '0', 2).line(181 + i * 26, 25, 181 + i * 64, 0, '2');
  for (const y of [5, 12, 18]) c.rect(0, y, W, 1, '0').rect(0, y + 1, W, 1, '2');
  c.rect(0, 24, W, 5, '0').rect(0, 26, W, 1, '2');
  for (let r = 0; r < 7; r++) row(c, r, host);

  // the exit, the only lamp anyone left on
  const { x: dx, y: dy, w: dw, h: dh } = DOOR;
  c.rect(dx - 5, dy - 5, dw + 10, dh + 6, '0').rect(dx - 4, dy - 4, dw + 8, dh + 4, '3').rect(dx - 4, dy - 4, dw + 8, 1, '5').rect(dx, dy, dw, dh, 'b');
  c.fill(poly([[dx, dy], [dx + dw, dy], [dx + dw - 11, dy + 8], [dx + 11, dy + 8]]), 'a').fill(poly([[dx, dy], [dx + 11, dy + 8], [dx + 11, dy + dh - 9], [dx, dy + dh]]), 'c').fill(poly([[dx + dw, dy], [dx + dw - 11, dy + 8], [dx + dw - 11, dy + dh - 9], [dx + dw, dy + dh]]), 'a').rect(dx + 11, dy + 8, dw - 22, dh - 17, 'b');
  c.rect(dx + 14, dy + 10, dw - 28, dh - 19, '0').rect(dx + 15, dy + 11, 5, dh - 20, 'a').rect(dx + 21, dy + 11, 4, dh - 20, 'a').rect(dx + 13, dy + 3, 14, 2, 'd').fill(poly([[dx + 11, dy + dh - 9], [dx + dw - 11, dy + dh - 9], [dx + dw, dy + dh], [dx, dy + dh]]), 'c');
  c.rect(dx - 1, dy, 1, dh, 'd').rect(dx + dw, dy, 1, dh, 'c').rect(dx - 1, dy - 1, dw + 2, 1, 'c');
  // steps down from it, bright edges, the light thinning out row by row
  for (let r = 3; r < ROWS.length; r++) {
    const y0 = r === 3 ? dy + dh : ROWS[r][0] - 2;
    const y1 = r + 1 < ROWS.length ? ROWS[r + 1][0] - 2 : H;
    const half = (24 + r * 5) / 2;
    const n = r < 5 ? 2 : 3;
    c.rect(Math.round(AISLE - half), y0, Math.round(half * 2), y1 - y0, '2');
    for (let k = 0; k < n; k++) {
      const y = y0 + Math.round(((y1 - y0) * k) / n);
      c.rect(Math.round(AISLE - half), y, Math.round(half * 2), 1, r < 5 ? 'c' : r < 7 ? 'b' : 'a').rect(Math.round(AISLE - half), y + 1, Math.round(half * 2), 1, r < 6 ? 'a' : '3').rect(Math.round(AISLE - half), y + 2, Math.round(half * 2), 1, '0');
    }
  }
  c.tint(poly([[dx + 2, dy + dh], [dx + dw - 2, dy + dh], [AISLE + 24, 120], [AISLE - 24, 120]]), { 2: 'a' });
  c.tint(dither(poly([[AISLE - 24, 116], [AISLE + 24, 116], [AISLE + 26, H], [AISLE - 26, H]]), 7), { 2: 'a' });
  // paper and cups on the steps
  for (const [x, y, k] of [[224, 72, '6'], [240, 84, '7'], [220, 98, '6'], [246, 111, 'P'], [229, 128, '7']] as const) c.rect(x, y, 5, 2, k).rect(x + 1, y + 2, 5, 1, '0');
  // hand rail down the left of the steps
  c.line(208, 62, 188, 132, '5').line(209, 62, 189, 132, '3');
  for (const [x, y] of [[207, 65], [202, 82], [197, 100], [191, 121]] as const) c.rect(x, y, 2, 12, '4').rect(x, y, 1, 12, '5');

  // scoreboard, dead: the cells are there, nothing in them
  c.rect(30, 0, 2, 8, '3').rect(88, 0, 2, 8, '3');
  c.rect(12, 6, 96, 42, '0').rect(13, 7, 94, 40, '3').rect(13, 7, 94, 1, '5').rect(16, 10, 88, 34, '0');
  for (let y = 11; y < 43; y += 3) for (let x = 17; x < 103; x += 3) c.px(x, y, '1');
  for (const x of [24, 44, 62, 82]) {
    for (const [bx, by, w, h] of [[2, 0, 8, 2], [2, 9, 8, 2], [2, 18, 8, 2], [0, 2, 2, 7], [10, 2, 2, 7], [0, 11, 2, 7], [10, 11, 2, 7]] as const) c.rect(x + bx, 16 + by, w, h, '2');
  }
  c.rect(58, 22, 2, 2, '2').rect(58, 29, 2, 2, '2').line(84, 11, 72, 43, '3').line(87, 11, 75, 43, '3').line(98, 11, 86, 43, '2');
  c.rect(20, 40, 5, 2, 'r');

  // scarves nobody wanted to carry home, hung over the seats or dropped behind them
  const wool = ['p', 'P', '+'] as const;
  const hung = (x: number, r: number, size: number, salt: number) => {
    const y = ROWS[r][0];
    scarf(c, [[x + size * 2, y], [x + size * 2, y + size * 4]], size, wool, ['s', 'S'], salt, true);
    scarf(c, [[x, y - 1], [x, y + size * 6]], size, wool, ['s', 'S'], salt + 3, true);
    c.rect(x - Math.floor(size), y - 1, Math.round(size * 4), 1, '+');
  };
  if (away) hung(62, 3, 2.6, 2);
  else {
    hung(52, 3, 2.6, 2);
    hung(322, 4, 3, 0);
    hung(288, 2, 2.3, 4);
  }
  hung(176, 4, 3, 6);
  scarf(c, [[74, 88], [92, 90], [104, 87]], 2.4, wool, ['s', 'S'], 4);
  // his shadow on the seats behind him: the light is on his right
  c.tint(within(oval(128, 84, 17, 16), box(0, 60, 150, 44)), { [host.base]: host.shade, [host.shade]: host.deep, [host.light]: host.base, [host.deep]: '1', P: 'p', S: 's' });

  const f = new PixelCanvas(W, H);
  // the backs in front of him hide him from the lap down: only that stretch goes on the near plane
  const lower = new PixelCanvas(W, H);
  for (let r = 7; r < ROWS.length; r++) row(lower, r, host);
  for (let y = ROWS[7][0] - 2; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!lower.at(x, y) || Math.abs(x - AISLE) < 29 + (y > 122 ? 3 : 0)) continue;
      (Math.abs(x - HIS_SEAT) < 34 && y >= ROWS[7][0] ? f : c).px(x, y, lower.at(x, y));
    }
  hung(30, 7, 4, 2);
  if (!away) hung(324, 8, 4.4, 5);
  // a flag on a broken stick over two seats
  const at = (points: ReadonlyArray<readonly [number, number]>) => poly(points.map(([x, y]) => [x - (away ? 224 : 0), y] as const));
  const fx = away ? 44 : 268;
  c.line(fx, 88, fx + 32, 118, '5').line(fx, 89, fx + 32, 119, '0').fill(at([[270, 90], [291, 87], [304, 97], [300, 106], [286, 105]]), '0').fill(at([[271, 91], [290, 88], [302, 97], [299, 105], [286, 104]]), 'S').fill(at([[276, 95], [293, 91], [301, 97], [298, 101], [284, 101]]), 'P').tint(at([[290, 86], [306, 96], [300, 108], [294, 104]]), { S: 's', P: 'p' });
  speckle(c, [0, 60, 200, 84], 60, 71, { [host.deep]: '1' }, 5);
  // wet rail along the front, paper stuck to it
  f.rect(0, 137, W, 7, '0').rect(0, 138, W, 6, '2').rect(0, 138, W, 1, '4');
  f.tint(box(196, 138, 74, 1), { 4: 'c' }).tint(box(170, 138, 26, 1), { 4: 'b' }).tint(box(270, 138, 26, 1), { 4: 'b' });
  for (let x = 24; x < W; x += 58) f.rect(x, 134, 4, 10, '0').rect(x + 1, 134, 2, 10, '3').rect(x + 1, 134, 1, 10, '5');
  scarf(f, [[74, 139], [74, 152]], 5, wool, ['s', 'S'], 0, true);
  scarf(f, [[84, 138], [84, 152]], 5, wool, ['s', 'S'], 4, true);
  f.rect(69, 137, 20, 1, '+').rect(69, 136, 20, 1, '0');

  const dying = new PixelCanvas(W, H);
  dying.rect(dx + 13, dy + 3, 14, 2, '7').rect(dx - 1, dy, 1, dh, '7').rect(20, 40, 5, 2, 'r');
  return [
    { plane: 'back', canvas: c },
    { plane: 'back', canvas: dying, motion: 'hero-pixel-twinkle-slow' },
    { plane: 'front', canvas: f },
  ];
}

const LEFT_ON = {
  0: '#080a0f', 1: '#121820', 2: '#1e2832', 3: '#30404c', 4: '#4a5f6e', 5: '#7b909c', 6: '#b8c6cc', 7: '#fff2cf',
  a: '#4d3a2c', b: '#94683a', c: '#d79f52', d: '#ffd68a', r: '#7c2a2c',
};

export const NIGHTMARE: SceneArt = { palette: LEFT_ON, paint: () => paint('home') };
export const NIGHTMARE_AWAY: SceneArt = { palette: LEFT_ON, paint: () => paint('away') };
export const NIGHTMARE_NEUTRAL: SceneArt = { palette: LEFT_ON, paint: () => paint('neutral') };
