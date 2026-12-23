import { oval, PixelCanvas, poly } from '../pixelEventScenes/pixelCanvas';
import type { Material } from '../pixelEventScenes/pixelCanvas';
import { scatter } from '../pixelEventScenes/sceneTypes';
import type { SceneArt, SceneLayer } from '../pixelEventScenes/sceneTypes';
import { below, DARK, fan, flare, grass, GREY, H, heldScarf, net, OURS, plume, seat, THEIRS, tufts, W } from './stage';
import type { FanPose, Light } from './stage';

/** The away end on derby night: flares behind the goal, their block beyond the empty seats. */
const FIRE: Material = ['c', 'd', 'e'];

const DIM: Light = { '+': 'P', P: 'p', p: '1', R: 'Q', Q: 'q', q: '1', O: 'o', o: 'n', '3': '2', c: '1' };
const DARKER: Light = { '+': 'p', P: 'p', p: '1', R: 'q', Q: 'q', q: '1', S: '5', T: 'T', O: 'n', o: 'n', n: 'c', '3': '1', '2': '1', c: '1' };

/** where they burn: x, y, reach */
const FLARES: ReadonlyArray<readonly [number, number, number]> = [[46, 37, 7], [128, 27, 6], [203, 40, 8], [330, 34, 6]];

/** the empty seats between the two blocks lean with the stairs */
const gap = (y: number) => 262 + (100 - y) * 0.16;

function rowOf(c: PixelCanvas, u: number, y: number, step: number, salt: number, poses: readonly FanPose[]): void {
  for (let i = -1; i * step < W + step; i++) {
    const x = Math.round(i * step + (salt % 2) * step * 0.5 + scatter(i + 2, salt, 3) - 1);
    if (x > gap(y) - u && x < gap(y) + 26 + u * 0.4) continue;
    const ours = x < gap(y);
    const reach = ([fx, fy]: readonly number[]) => Math.hypot(fx - x, (fy - y) * 1.1);
    const nearest = FLARES.reduce((best, f) => (reach(f) < reach(best) ? f : best));
    const near = reach(nearest);
    const club = ours ? OURS : THEIRS;
    const coat = [club, DARK, club, GREY, DARK][scatter(i + 2, salt + 1, 5)];
    const pose = poses[scatter(i + 2, salt + 2, poses.length)];
    const f = fan(u, coat, pose, {
      light: x > nearest[0] ? -1 : 1,
      hair: scatter(i + 2, salt + 3, 4) ? ['0', '1'] : ['1', 'c'],
      shout: scatter(i + 2, salt + 4, 3) > 0,
      scarf: coat === DARK || coat === GREY ? (ours ? ['P', 'S'] : ['Q', 'T']) : undefined,
    });
    // whoever stands next to a flare is lit by it, the rest sink into the dark step by step
    const lit: Light = near < 20 ? { O: 'e', '+': 'd', R: 'd', o: 'd', n: 'o', '2': 'c' } : near < 38 ? { O: 'd', '+': 'd', R: 'd' } : near < 62 ? DIM : DARKER;
    seat(c, f, u, x, y + scatter(i + 2, salt + 5, 3), lit, scatter(i + 2, salt + 6, 2) === 0);
    if (pose === 'scarf' && u >= 5) {
      const w = Math.round(u * 2.5);
      heldScarf(c, Math.round(x - w / 2), Math.round(y - u * 0.62), w, Math.max(2, Math.round(u * 0.36)), ours ? 'P' : 'Q', ours ? 'S' : 'T', '0');
    }
  }
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** offset and size of the lobes one puff tears into; the later ones lie further down the wind */
const LOBES: ReadonlyArray<readonly [number, number, number]> = [[-0.95, 0.42, 0.5], [-0.25, 0.05, 0.74], [0.55, -0.3, 0.6], [1.2, -0.55, 0.4]];

/** Smoke that has gathered under the roof: it leans like the columns, frays into the night, thins out at its foot; the nearest flare lights one side. */
function drift(c: PixelCanvas, puffs: ReadonlyArray<readonly [number, number, number]>, shade: string, light: string): void {
  for (const [px, py, r] of puffs) {
    const [fx, fy] = FLARES.reduce((best, f) => (Math.abs(f[0] - px) < Math.abs(best[0] - px) ? f : best));
    const lean = fx === 203 ? -1 : 1;
    const lobes = LOBES.map(([dx, dy, k], i) => [px + lean * r * dx, py + r * dy * 0.8 + scatter(i, px, 3) - 1, r * k * 1.25, r * k * 0.8] as const);
    /** 0 on the outline, 1 in the middle of a lobe */
    const depth = (x: number, y: number) => Math.max(...lobes.map(([lx, ly, rx, ry]) => 1 - Math.hypot((x - lx) / rx, (y - ly) / ry)));
    const foot = py + r * 0.25;
    for (let y = Math.max(0, Math.floor(py - r * 1.4)); y <= py + r * 1.2; y++)
      for (let x = Math.max(0, Math.floor(px - r * 2.2)); x <= Math.min(W - 1, px + r * 2.2); x++) {
        const grain = BAYER[(y & 3) * 4 + (x & 3)];
        const d = depth(x, y);
        if (d <= 0 || d * 56 - Math.max(0, y - foot) * (20 / r) < grain) continue;
        const near = 1 - Math.hypot(x - fx, (y - fy) * 1.3) / 44;
        c.px(x, y, near * 22 > grain + 2 || (near > -0.2 && depth(x + Math.sign(fx - x), y) <= 0) ? light : shade);
      }
  }
}

function paint(): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  // under the roof
  c.rect(0, 0, W, H, '0').rect(0, 0, W, 9, '1').rect(0, 9, W, 1, '3').rect(0, 12, W, 1, '1');
  for (let x = -6; x < W; x += 24) c.line(x, 0, x + 12, 8, '2').line(x + 12, 8, x + 24, 0, '2');
  for (const x of [84, 178, 280]) c.rect(x, 9, 4, 24, '1').rect(x, 9, 1, 24, '2');
  // terrace, row by row; the smoke of each row goes up behind the next
  drift(c, [[8, 14, 16], [68, 8, 15], [104, 16, 15], [152, 12, 17], [184, 6, 13], [236, 12, 17], [262, 17, 10]], '1', '2');
  drift(c, [[16, 16, 14], [82, 13, 14], [106, 18, 9], [158, 15, 13], [176, 8, 13], [234, 15, 14]], 'p', 'P');
  drift(c, [[300, 12, 15], [350, 10, 12]], '1', '2');
  drift(c, [[308, 16, 11], [350, 14, 11]], 'q', 'Q');
  rowOf(c, 4, 21, 8, 21, ['still', 'fist', 'still', 'scarf']);
  rowOf(c, 5, 29, 10, 32, ['still', 'fist', 'scarf', 'spread', 'clap']);
  plume(c, 46, 36, 1, ['p', 'P', '+', 'd'], 5);
  plume(c, 128, 26, 1, ['p', 'P', '+', 'd'], 14);
  plume(c, 203, 39, -1, ['p', 'P', '+', 'd'], 23);
  plume(c, 330, 33, 1, ['q', 'Q', 'R', 'd'], 32);
  rowOf(c, 6, 39, 12, 43, ['fist', 'still', 'scarf', 'spread', 'clap', 'call']);
  for (const [x, y, r] of FLARES) {
    flare(c, x, y, r, FIRE);
    c.rect(x, y + r - 1, 2, 7, '3');
  }
  rowOf(c, 8, 52, 16, 54, ['still', 'fist', 'scarf', 'clap', 'spread', 'call']);
  // empty seats and the stewards on the stairs
  c.fill(poly([[gap(20), 20], [gap(20) + 24, 20], [gap(100) + 28, 100], [gap(100), 100]]), '1');
  for (let y = 22; y < 100; y += 5) {
    const x = Math.round(gap(y));
    for (let k = 0; k < 5; k++) c.rect(x + 2 + k * 5, y, 4, 3, '2').rect(x + 2 + k * 5, y, 4, 1, '3');
    c.rect(x, y + 4, 27, 1, '0');
  }
  for (const [x, y, u] of [[277, 37, 6], [270, 53, 8], [283, 69, 10]] as const) {
    const f = fan(u, DARK, 'still', { hair: ['0', '1'] });
    // the bib over the coat, one bright band across
    const mid = f.width / 2;
    const top = Math.round(u * 2.95);
    f.rect(Math.round(mid - u * 0.55), top, Math.round(u * 1.1), Math.round(u * 2), 'd').rect(Math.round(mid - u * 0.55), top, Math.max(1, Math.round(u * 0.2)), Math.round(u * 2), 'e');
    f.rect(Math.round(mid - u * 0.55), top + Math.round(u * 0.9), Math.round(u * 1.1), 1, '5').rect(Math.round(mid), top, 1, Math.round(u * 2), 'c');
    seat(c, f, u, x, y, { O: 'o' });
  }
  rowOf(c, 10, 69, 20, 65, ['hold', 'clap', 'fist', 'call', 'spread', 'point']);

  // rail, and what they tied to it
  c.rect(0, 104, W, 11, '1').rect(0, 114, W, 2, '0');
  for (let x = 4; x < W; x += 18) c.rect(x, 97, 2, 9, '3').rect(x + 1, 97, 1, 9, '1');
  c.rect(0, 95, W, 3, '0').rect(0, 95, W, 2, '3').rect(0, 95, W, 1, '5');
  const cloth = (x: number, y: number, w: number, h: number, a: string, shade: string, b: string, kind: number) => {
    c.rect(x - 1, y - 1, w + 2, h + 2, '0').rect(x, y, w, h, a).rect(x, y + h - 2, w, 2, shade);
    if (kind === 0) for (let k = 4; k < w - 6; k += 12) c.fill(poly([[x + k, y], [x + k + 5, y], [x + k + 2, y + h], [x + k - 3, y + h]]), b);
    else if (kind === 1) c.rect(x, y + Math.floor(h / 2) - 1, w, 3, b).fill(oval(x + w / 2, y + h / 2, 5, 5), b).fill(oval(x + w / 2, y + h / 2, 3, 3), a);
    else for (let k = 0; k < w; k += 10) c.fill(poly([[x + k, y + h], [x + k + 5, y + 2], [x + k + 10, y + h]]), b);
    for (let k = 6; k < w; k += 9) c.rect(x + k + scatter(k, x, 3), y + 1, 1, h - 2, shade);
    c.px(x + 1, y - 2, '5').px(x + w - 2, y - 2, '5');
  };
  cloth(8, 99, 64, 13, 'P', 'p', 'S', 0);
  cloth(82, 100, 38, 12, 'S', '3', 'P', 1);
  cloth(131, 99, 52, 13, 'P', 'p', 'S', 2);
  cloth(204, 100, 44, 12, 'S', '3', 'P', 0);
  cloth(304, 99, 50, 13, 'Q', 'q', 'T', 1);
  // the drum
  c.fill(oval(178, 90, 9, 9), '0').fill(oval(178, 90, 8, 8), 'P').fill(oval(178, 90, 6, 6), '3').fill(oval(178.5, 89, 4, 4), '5');
  c.line(171, 80, 177, 88, 'o').line(186, 79, 180, 87, 'o');

  // grass, warm where the flares reach it
  grass(c, 116, 150, 58, 40, 'g', 'G');
  c.tint(below(116), { G: 'g' });
  for (const [x, , r] of FLARES) c.tint(oval(x + (x - 150) * 0.12, 126, r * 9, 11), { g: 'G' });
  for (let i = -4; i < 9; i += 2) c.tint(poly([[150 + i * 40, 116], [150 + (i + 1) * 40, 116], [150 + (i + 1) * 58, H], [150 + i * 58, H]]), { G: 'g' });
  tufts(c, 150, 91, 116, { g: 'G', G: 'g' });
  c.rect(0, 121, W, 2, '5').rect(0, 123, W, 1, '1');

  // goal, cut by the frame: the end is seen through the net
  net(c, poly([[-20, 60], [150, 60], [140, 118], [-20, 118]]), 9, '3');
  c.line(150, 60, 140, 118, '3').line(-4, 118, 140, 118, '3');
  c.rect(0, 55, 156, 4, '0').rect(0, 55, 155, 3, '5').rect(0, 58, 155, 1, '3');
  c.rect(151, 55, 5, 68, '0').rect(152, 55, 3, 67, '5').rect(154, 56, 1, 66, '3');
  c.fill(oval(154, 123, 7, 1.6), '0');

  // one flare came down on the grass
  plume(c, 312, 130, 2, ['q', 'Q', 'R', 'd'], 41);
  c.tint(oval(306, 129, 34, 9), { g: 'G' }).fill(oval(306, 131, 12, 3), 'c');
  c.line(300, 131, 308, 129, '3', 2);
  flare(c, 310, 127, 5, FIRE);

  const glow = (which: readonly number[]) => {
    const g = new PixelCanvas(W, H);
    for (const i of which) g.fill(oval(FLARES[i][0] + 0.5, FLARES[i][1] + 0.5, FLARES[i][2] * 0.9, FLARES[i][2] * 0.86), 'd').fill(oval(FLARES[i][0] + 0.5, FLARES[i][1] + 0.5, FLARES[i][2] * 0.55, FLARES[i][2] * 0.5), 'e');
    return g;
  };
  return [
    { plane: 'back', canvas: c },
    { plane: 'back', canvas: glow([0, 2]), motion: 'hero-pixel-twinkle' },
    { plane: 'back', canvas: glow([1, 3]), motion: 'hero-pixel-twinkle-delayed' },
  ];
}

export const DERBY_FLARES: SceneArt = {
  palette: {
    0: '#080a14', 1: '#141a2c', 2: '#212b45', 3: '#465778', 5: '#dfe6ea',
    c: '#7d2b25', d: '#ec7c43', e: '#ffe7ae',
    g: '#1d4f3b', G: '#2c6e4e',
    n: '#6b443d', o: '#b98062', O: '#b98062', H: '#080a14', h: '#141a2c',
  },
  paint,
};
