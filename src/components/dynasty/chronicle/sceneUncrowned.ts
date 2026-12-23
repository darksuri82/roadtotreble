import { box, capsule, join, oval, PixelCanvas, poly } from '../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../common/pixelEventScenes/sceneTypes';
import type { SceneArt, SceneLayer } from '../../common/pixelEventScenes/sceneTypes';
import { dither, H, speckle, W, within } from './chronicleKit';

/** The club museum after closing: every stand in the case has its own lamp and nothing on it. Sunset through one window. */
const CASE = { x: 30, y: 9, w: 214, h: 86 };
const SKY = { x: 290, y: 14, w: 52, h: 68 };

/** a stand waiting for a cup: velvet drum, a brass plate with the cup engraved, the clean ring where its foot would go */
function stand(c: PixelCanvas, cx: number, y: number, half: number, h: number) {
  // the lamp falls on nothing
  c.rect(cx - 5, y - 25, 11, 2, '0').rect(cx - 3, y - 24, 7, 1, 'd');
  c.tint(poly([[cx - 4, y - 23], [cx + 5, y - 23], [cx + half + 7, y + 2], [cx - half - 6, y + 2]]), { 1: '2', 2: '3' });
  c.tint(poly([[cx - 2, y - 23], [cx + 3, y - 23], [cx + half - 1, y + 1], [cx - half + 2, y + 1]]), { 2: '3', 3: '4' });
  c.fill(oval(cx + 2, y + h, half + 6, 2.4), '0');
  c.form(join(box(cx - half, y + 1, half * 2, h - 2), oval(cx, y + h - 1, half, 2)), ['1', '3', '4'], { cut: '0', rim: 1, core: 5 });
  c.fill(oval(cx, y + 1, half, 3), '5').fill(oval(cx, y + 1, half * 0.62, 1.9), '3').fill(oval(cx, y + 1, half * 0.45, 1.2), '5');
  c.rect(cx - 6, y + h - 9, 12, 8, '0').rect(cx - 5, y + h - 8, 10, 6, 'c').rect(cx - 5, y + h - 8, 10, 1, 'd').art(cx - 2, y + h - 7, ['aaaa', '.aa.', '.aa.', 'aaaa']);
}

function paint(): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  // wall: paper with a small repeat, picture rail, dado
  c.rect(0, 0, W, 98, '2').rect(0, 0, W, 5, '0').rect(0, 5, W, 2, '3');
  for (let r = 0; r < 9; r++) for (let x = (r % 2) * 7; x < W; x += 14) c.px(x + 3, 13 + r * 8, '3').px(x + 2, 14 + r * 8, '3').px(x + 4, 14 + r * 8, '3').px(x + 3, 15 + r * 8, '1');
  c.rect(0, 78, W, 20, '1').rect(0, 77, W, 2, '3').rect(0, 79, W, 1, '0').rect(0, 95, W, 3, '3').rect(0, 95, W, 1, '4');
  for (let x = 250; x < W; x += 28) c.frame(x, 82, 23, 11, '0').rect(x + 1, 92, 22, 1, '2');

  // window: sky, roofs, one floodlight mast of the ground
  const { x: sx, y: sy, w: sw, h: sh } = SKY;
  const arch = join(box(sx, sy + 20, sw, sh - 20), oval(sx + sw / 2, sy + 21, sw / 2, 21));
  const wide = join(box(sx - 5, sy + 20, sw + 10, sh - 14), oval(sx + sw / 2, sy + 21, sw / 2 + 5, 26));
  c.fill(wide, '0').fill(join(box(sx - 4, sy + 20, sw + 8, sh - 16), oval(sx + sw / 2, sy + 21, sw / 2 + 4, 25)), 'w').fill(join(box(sx - 2, sy + 20, sw + 4, sh - 19), oval(sx + sw / 2, sy + 21, sw / 2 + 2, 23)), 'W');
  c.fill(arch, 'b').fill(within(box(sx, sy + 24, sw, 60), arch), 'c').fill(within(box(sx, sy + 46, sw, 40), arch), 'd');
  for (let i = 0; i < 15; i++) c.fill(within(box(sx - 8 + scatter(i, 3, sw), sy + 5 + scatter(i, 4, 44), 14 + scatter(i, 5, 22), 2), arch), ['a', 'b', 'c', 'd'][scatter(i, 6, 4)]);
  c.fill(within(oval(sx + 18, sy + 54, 8, 8), arch), 'd');
  for (const [x, y, w] of [[0, 59, 9], [9, 55, 6], [15, 61, 12], [27, 57, 7], [34, 60, 18]] as const) c.fill(within(box(sx + x, sy + y, w, 30), arch), 'a');
  c.rect(sx + 41, sy + 34, 1, 28, '1').rect(sx + 36, sy + 30, 11, 5, '1').rect(sx + 37, sy + 31, 9, 1, 'b');
  for (const x of [sx + 16, sx + 34]) c.fill(within(box(x, sy, 2, sh), arch), 'w');
  c.fill(within(box(sx, sy + 22, sw, 2), arch), 'w').fill(within(box(sx, sy + 46, sw, 2), arch), 'w');
  c.rect(sx - 8, sy + sh, sw + 16, 5, '0').rect(sx - 7, sy + sh, sw + 14, 3, 'W').rect(sx - 7, sy + sh, sw + 14, 1, 'd');
  // its glow on the paper round the frame
  const round = (rx: number, ry: number) => {
    const o = oval(sx + sw / 2, 48, rx, ry);
    return { ...o, has: (x: number, y: number) => o.has(x, y) && !wide.has(x, y) && y < 77 };
  };
  c.tint(round(46, 50), { 2: '3', 3: '4' }).tint(dither(round(52, 56), 8), { 2: '3' });

  // the case: oak frame, three bays, glass
  const { x: kx, y: ky, w: kw, h: kh } = CASE;
  c.rect(kx - 2, ky - 2, kw + 4, kh + 8, '0').rect(kx, ky, kw, kh + 4, 'w').rect(kx, ky, kw, 1, 'W').rect(kx - 5, ky - 5, kw + 10, 4, '0').rect(kx - 4, ky - 4, kw + 8, 2, 'W');
  for (let i = 0; i < 40; i++) c.rect(kx + scatter(i, 11, kw - 14), ky + 1 + scatter(i, 12, 2), 6 + scatter(i, 13, 8), 1, '0');
  for (let b = 0; b < 3; b++) {
    const x = kx + 5 + b * 70;
    c.rect(x, ky + 5, 64, 77, '0').rect(x + 1, ky + 6, 62, 75, '1');
    // two glass shelves, a stand on each
    for (const y of [ky + 41, ky + 80]) c.rect(x + 1, y, 62, 2, '8').rect(x + 1, y, 62, 1, '9');
    stand(c, x + 32, ky + 30, 14, 10);
    stand(c, x + 32, ky + 68, 14, 11);
    // dust along the shelf
    for (let i = 0; i < 9; i++) c.rect(x + 2 + scatter(i, b + 21, 56), ky + 40, 2, 1, '4');
    // reflections in the pane: two slanted bars, warm on the side of the window
    const pane = box(x + 1, ky + 6, 62, 75);
    for (const [o, w] of [[4, 4], [11, 1]] as const) c.tint(within(poly([[x + o + 22, ky + 6], [x + o + 22 + w, ky + 6], [x + o + w - 8, ky + 81], [x + o - 8, ky + 81]]), pane), b === 2 ? { 0: 'a', 1: 'a', 2: 'a', 3: '4', 4: '5' } : { 0: '8', 1: '8', 2: '8', 3: '4', 4: '5' });
    c.rect(x - 1, ky + 5, 1, 77, 'W').rect(x + 64, ky + 5, 2, 77, 'w').rect(x + 61, ky + 44, 2, 6, 'c').rect(x + 61, ky + 44, 1, 2, 'd');
  }
  c.line(kx + 6, ky + 14, kx + 14, ky + 6, '9').line(kx + 6, ky + 19, kx + 19, ky + 6, '8').line(kx + 6, ky + 6, kx + 14, ky + 14, '9').line(kx + 9, ky + 7, kx + 13, ky + 10, '8');
  c.rect(kx, ky + kh, kw, 6, 'w').rect(kx, ky + kh, kw, 1, 'W');
  // parquet, then the window lying across it
  c.rect(0, 101, W, H - 101, '1').rect(0, 98, W, 3, '0');
  for (let r = 0; r < 8; r++) {
    const y = [101, 104, 108, 113, 119, 126, 134, 143][r];
    c.rect(0, y, W, 1, '0');
    for (let i = 0; i < 26; i++) c.line(i * 18 + (r % 2) * 9 - 20 - r * 2, y, i * 18 + (r % 2) * 9 - 24 - r * 2, y + [2, 3, 4, 5, 6, 7, 1, 0][r], '0');
  }
  speckle(c, [0, 101, W, 43], 140, 31, { 1: '2' }, 7);
  for (const [a, b] of [[258, 272], [277, 296], [301, 316]] as const) {
    const beam = poly([[a, 101], [b, 101], [b - 84 - (316 - b) * 0.5, H], [a - 88 - (316 - a) * 0.5, H]]);
    c.tint(beam, { 0: 'a', 1: 'b', 2: 'c' });
  }

  // bench under the window, his boots on it, laces knotted together
  c.fill(oval(286, 131, 46, 3.4), '0');
  c.fill(poly([[250, 110], [330, 110], [336, 117], [244, 117]]), 'W').rect(250, 110, 80, 1, 'd').rect(244, 117, 92, 3, 'w').rect(244, 117, 92, 1, 'c').rect(244, 120, 92, 1, '0');
  speckle(c, [246, 111, 86, 6], 30, 41, { W: 'w' }, 8);
  for (const x of [251, 324]) c.rect(x, 121, 6, 11, '0').rect(x + 1, 121, 4, 10, 'w').rect(x + 1, 121, 1, 10, 'W');
  c.fill(oval(288, 116, 26, 2), 'a');
  const boot = ['...00.................', '..0PP0................', '..0pPP00..............', '..0PpPdP00............', '..0PppPPdPd00.........', '..0PpppPPPdPP0000.....', '..0PSpppPPPPPPPPP000..', '..0pPSSppppPPPPPPPPP0.', '..0ppPPSpppppppppPPP0.', '..0555555555555555555.', '...0550.0550.0550.055.'];
  c.art(266, 105, boot);
  c.art(287, 107, boot);
  c.line(272, 107, 277, 102, 'd').line(277, 102, 288, 102, 'd').line(288, 102, 293, 109, 'd').rect(281, 100, 4, 3, 'd').px(282, 103, 'd');

  // he stands in the last of the sun: shadow away from the window
  c.fill(poly([[198, 129], [220, 129], [180, 140], [112, 144], [96, 142]]), '0').fill(oval(210, 131.5, 13, 2.4), '0');

  const f = new PixelCanvas(W, H);
  // rope in front of the case, cut by the frame
  const post = (x: number, top: number) => {
    f.fill(oval(x, 142, 12, 3), '0').form(poly([[x - 10, 141], [x - 5, 137], [x + 5, 137], [x + 10, 141], [x + 10, 146], [x - 10, 146]]), ['a', 'c', 'd'], { cut: '0', rim: 1, core: 4, light: 1 });
    f.form(box(x - 2, top + 6, 5, 132 - top), ['a', 'c', 'd'], { cut: '0', rim: 1, core: 2, light: 1 }).form(oval(x + 0.5, top + 3, 5, 5), ['a', 'c', 'd'], { cut: '0', rim: 1, core: 2, light: 1 }).rect(x - 4, top + 12, 9, 4, '0').rect(x - 3, top + 12, 7, 3, 'c');
  };
  const rope = (x0: number, y0: number, x1: number, y1: number, sag: number) => {
    const n = 14;
    const at = (k: number): [number, number] => [x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n + sag * (1 - ((2 * k) / n - 1) ** 2)];
    f.form(join(...Array.from({ length: n }, (_, k) => capsule(...at(k), 3.2, ...at(k + 1), 3.2))), ['p', 'P', '+'], { cut: '0', rim: 1, core: 2, light: 1 });
    for (let k = 0; k < n * 3; k++) {
      const [x, y] = at(k / 3).map(Math.round);
      f.line(x - 1, y - 2, x + 1, y + 2, 'p');
    }
  };
  rope(-30, 112, 40, 105, 20);
  rope(40, 105, 122, 110, 21);
  post(40, 92);
  post(122, 97);

  const dust = new PixelCanvas(W, H);
  for (let i = 0; i < 26; i++) {
    const t = scatter(i, 51, 100) / 100;
    dust.px(Math.round(300 - t * 110 + scatter(i, 52, 34)), Math.round(40 + t * 78 + scatter(i, 53, 20)), i % 3 ? 'c' : 'd');
  }
  return [
    { plane: 'back', canvas: c },
    { plane: 'back', canvas: dust, motion: 'hero-pixel-twinkle-slow' },
    { plane: 'front', canvas: f },
  ];
}

export const UNCROWNED: SceneArt = {
  palette: {
    0: '#0d0a15', 1: '#1b1728', 2: '#2b233b', 3: '#443754', 4: '#6a5376', 5: '#a08aa0',
    a: '#66303a', b: '#b45a43', c: '#ea9a54', d: '#ffdf9c', 8: '#2c3a56', 9: '#7d93b8', w: '#33201f', W: '#6b4232',
  },
  paint,
};
