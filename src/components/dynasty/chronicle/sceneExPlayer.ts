import { HEAD_BACK } from '../../common/pixelEventScenes/figures';
import { capsule, join, oval, PixelCanvas, poly } from '../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../common/pixelEventScenes/sceneTypes';
import type { SceneArt, SceneLayer } from '../../common/pixelEventScenes/sceneTypes';
import { dither, H, OUR_GROUND, scarf, speckle, THEIR_GROUND, W, within } from './chronicleKit';

/**
 * From our end, after the whistle: the sun goes down behind the far stand and he turns round, in the other shirt.
 * On his ground the far side is all his new club's; on ours only the visitors' block on the right is.
 */
const SUN = { x: 268, y: 45 };

/** one of ours from behind, forearms on the rail; 58x74, the rail at y 40 */
function supporter(coat: readonly [string, string, string], hood: boolean): PixelCanvas {
  const f = new PixelCanvas(58, 74);
  f.form(poly([[8, 30], [15, 22], [23, 19], [35, 19], [43, 22], [50, 30], [51, 74], [7, 74]]), coat, { rim: 2, core: 6, light: 1 });
  f.rect(29, 34, 1, 40, coat[0]).line(15, 32, 14, 73, coat[0]).line(43, 32, 45, 73, coat[0]);
  for (const s of [-1, 1]) f.form(join(capsule(29 + s * 19, 29, 5, 29 + s * 24, 40, 4)), coat, { cut: '0', rim: 1, core: 2, light: 1 });
  if (hood) {
    f.form(join(oval(29, 12, 10.5, 12), poly([[19, 14], [39, 14], [43, 25], [15, 25]])), coat, { cut: '0', rim: 2, core: 4, light: 1 });
    f.line(29, 2, 29, 18, coat[0]).line(23, 22, 35, 22, coat[0]);
  } else {
    f.form(oval(29, 21, 9, 4), coat, { cut: '0', rim: 1, core: 2, light: 1 });
    f.art(22, 4, HEAD_BACK, { flip: true });
    f.form(poly([[20, 11], [21, 4], [25, 1], [33, 1], [37, 4], [38, 11]]), ['p', 'P', '+'], { cut: '0', rim: 1, core: 3, light: 1 });
    f.rect(20, 11, 18, 2, 'p').rect(27, 8, 4, 2, '0').rect(28, 0, 2, 2, 'S');
  }
  return f;
}

function paint(away: boolean): SceneLayer[] {
  const host = away ? THEIR_GROUND : OUR_GROUND;
  const c = new PixelCanvas(W, H);
  // sky in flat bands with torn cloud edges
  c.rect(0, 0, W, 14, '2').rect(0, 14, W, 13, '3').rect(0, 27, W, 13, '4').rect(0, 40, W, 42, '5');
  for (let i = 0; i < 30; i++) {
    const x = scatter(i, 3, W) - 20;
    const [y, up, w] = [[12, '3', 26], [25, '4', 34], [38, '5', 40]][i % 3] as [number, string, number];
    c.rect(x, y - scatter(i, 4, 4), 10 + scatter(i, 5, w), 3, up);
  }
  for (const [x, y, w, k] of [[34, 7, 70, '3'], [58, 10, 60, '4'], [150, 5, 44, '3'], [176, 19, 74, '5'], [206, 22, 50, '6'], [18, 21, 52, '5'], [300, 9, 60, '4'], [318, 12, 42, '5'], [96, 33, 58, '6'], [312, 31, 48, '6']] as const) c.rect(x, y, w, 2, k).rect(x + 8, y + 2, w - 22, 1, k).rect(x + 12, y - 1, w - 30, 1, k);
  c.tint(oval(SUN.x, SUN.y, 66, 32), { 3: '4', 4: '5' }).tint(oval(SUN.x, SUN.y, 42, 22), { 4: '5', 5: '6' });
  c.fill(oval(SUN.x, SUN.y, 13, 13), '7');
  for (const [x, y] of [[214, 13], [222, 10], [229, 15], [204, 17]] as const) c.art(x, y, ['1...1', '.1.1.', '..1..']);

  // far stand against the light: roof, lattice, everybody still in their places
  c.fill(poly([[0, 32], [224, 41], [224, 82], [0, 82]]), '1').fill(poly([[0, 27], [230, 38], [230, 42], [0, 34]]), '0').line(0, 26, 230, 37, '4');
  c.fill(poly([[296, 45], [W, 38], [W, 82], [296, 82]]), '1').fill(poly([[290, 43], [W, 34], [W, 40], [290, 46]]), '0').line(290, 42, 359, 33, '6');
  c.rect(224, 62, 72, 20, '1').rect(224, 61, 72, 1, '4').rect(230, 38, 2, 24, '0').rect(289, 43, 2, 20, '0');
  for (let x = 14; x < 224; x += 30) c.line(x, 34 + Math.round(x / 24), x + 8, 44 + Math.round(x / 40), '0').rect(x + 8, 42, 1, 14, '0');
  for (let r = 0; r < 7; r++)
    for (let i = 0; i < 92; i++) {
      const x = i * 4 + (r % 2) * 2;
      const y = 46 + r * 5;
      if (x > 218 && x < 298 && r < 4) continue;
      if (x < 14 && r < 0) continue;
      const near = Math.abs(x - SUN.x) < 60;
      const k = scatter(i, r + 11, 10);
      if (k > 7) continue;
      const { shade, base } = x > 298 ? THEIR_GROUND : host;
      c.rect(x, y + 2, 3, 3, k < 3 ? shade : k < 4 ? base : k < 6 ? '2' : '3').rect(x + 1, y, 2, 2, near ? '5' : k % 2 ? '4' : '3');
    }
  c.rect(0, 81, W, 6, '0').rect(0, 82, W, 4, host.shade);
  for (let x = 6; x < W; x += 34) c.rect(x, 83, 18, 2, x % 68 < 34 ? host.base : '4');

  // pitch, low light raking across it
  c.rect(0, 87, W, H - 87, 'g');
  for (let i = 0; i < 6; i++) c.fill(poly([[-30 + i * 74, 87], [8 + i * 74, 87], [-40 + i * 98, 126], [-92 + i * 98, 126]]), 'G');
  c.tint(poly([[222, 87], [314, 87], [300, 126], [30, 126]]), { g: 'G', G: 'i' });
  speckle(c, [0, 88, W, 38], 210, 21, { g: 'G', G: 'i', i: '4' }, 5);
  c.rect(0, 91, W, 1, '6').line(66, 92, 24, 120, '6').line(66, 92, 206, 92, '6');
  // players going off towards the tunnel, each with a long shadow
  for (const [x, y, k] of [[96, 78, 'v'], [108, 80, 'u'], [122, 79, 'v'], [322, 80, 'u']] as const) {
    c.line(x + 1, y + 15, x - 18, y + 18, '1', 2);
    c.rect(x, y, 3, 3, '0').rect(x - 1, y + 3, 5, 6, k).rect(x + 4, y + 3, 1, 5, '6').rect(x - 1, y + 9, 5, 2, '1').rect(x, y + 11, 1, 4, '4').rect(x + 2, y + 11, 1, 4, '5');
  }
  // his shadow comes down towards us
  c.fill(poly([[148, 109], [164, 109], [132, 117], [104, 126], [66, 126], [96, 116]]), '1').fill(oval(156, 110.5, 13, 2.2), '0');
  c.tint(dither(poly([[66, 118], [106, 118], [104, 128], [60, 128]]), 8), { 1: 'g' });

  const f = new PixelCanvas(W, H);
  // the goal at our end: post, bar, net hanging towards us
  const net = poly([[230, 31], [W, 31], [W, 118], [214, 118]]);
  for (let k = -10; k < 34; k++) {
    f.fill(within(poly([[230 + k * 6, 31], [231 + k * 6, 31], [219 + k * 6 - 3, 118], [218 + k * 6 - 3, 118]]), net), '4');
    const y = 34 + k * 5;
    if (y < 118 && k >= 0) for (let x = 212; x < W; x++) if (net.has(x, y + ((x >> 2) % 2))) f.px(x, y + ((x >> 2) % 2), x > 246 && x < 296 && y < 62 ? '6' : '4');
  }
  f.rect(226, 27, W - 226, 1, '0').rect(226, 28, W - 226, 3, '7').rect(226, 30, W - 226, 1, '5').rect(226, 27, 5, 90, '0').rect(227, 28, 3, 89, '6').rect(229, 28, 1, 89, '7').rect(227, 30, 1, 87, '4');
  // back of the boards, then our rail
  f.rect(0, 116, W, 12, '0').rect(0, 117, W, 10, '1').rect(0, 117, W, 1, '4');
  for (let x = 20; x < W; x += 46) f.rect(x, 117, 3, 11, '2').rect(x + 2, 117, 1, 11, '4').line(x + 3, 118, x + 14, 127, '2');
  f.rect(0, 128, W, H - 128, '1');
  speckle(f, [0, 128, W, 16], 60, 41, { 1: '2' }, 8);
  for (let x = 34; x < W; x += 72) f.rect(x, 124, 5, 20, '0').rect(x + 1, 124, 3, 20, '3').rect(x + 3, 124, 1, 20, '5');
  f.rect(0, 121, W, 6, '0').rect(0, 122, W, 4, '3').rect(0, 122, W, 1, '6').rect(0, 125, W, 1, '2');
  // the scarf somebody tied there when he was ours: faded, a corner gone
  const wool = ['p', 'P', '+'] as const;
  scarf(f, [[96, 122], [90, 134], [87, 150]], 6.4, wool, ['s', 'S'], 3);
  scarf(f, [[104, 122], [113, 133], [116, 141]], 6.4, wool, ['s', 'S'], 0);
  for (let i = 0; i < 6; i++) f.line(110 + i * 2, 141 + (i % 2), 109 + i * 2, 143, i % 2 ? 'S' : 'P');
  scarf(f, [[90, 120], [100, 119], [111, 121]], 5.4, wool, ['s', 'S'], 2);
  f.form(oval(100.5, 123, 6.4, 5.6), wool, { cut: '0', rim: 1, core: 2, light: 1 }).rect(97, 121, 6, 2, 'S').line(97, 126, 103, 124, 'p');
  speckle(f, [80, 116, 44, 28], 26, 47, { P: 'p', S: 's', '+': 'P' }, 2);
  // us
  f.blit(supporter(['0', '1', '4'], false), -14, 78, { inks: { n: '1', o: '3', O: '5', H: '0', h: '1' } });
  f.blit(supporter(['1', '2', '5'], true), 316, 82);
  // a hand of each on the rail, knuckles towards us
  for (const [x, w, y, r] of [[35, 9, 121, 3], [313, 7, 122, 2.6]] as const) {
    f.form(capsule(x + 0.5, y + 0.5, r, x + w + 0.5, y + 0.5, r), ['n', 'o', 'o'], { cut: '0', rim: 1, core: 1 });
    for (let k = 0; k < 3; k++) f.rect(x + k * 3, y - 2, 1, 3, 'n');
  }

  const glare = new PixelCanvas(W, H);
  glare.fill(within(oval(SUN.x, SUN.y, 9, 9), poly([[230, 30], [290, 30], [290, 61], [230, 61]])), '7');
  glare.rect(SUN.x - 26, SUN.y, 12, 1, '7').rect(SUN.x + 15, SUN.y, 8, 1, '7').line(SUN.x - 12, SUN.y - 12, SUN.x - 18, SUN.y - 18, '7').line(SUN.x + 11, SUN.y - 12, SUN.x + 17, SUN.y - 18, '7').rect(SUN.x, SUN.y - 24, 1, 9, '7');
  return [
    { plane: 'back', canvas: c },
    { plane: 'back', canvas: glare, motion: 'hero-pixel-twinkle-slow' },
    { plane: 'front', canvas: f },
  ];
}

const SUNDOWN = {
  0: '#120c19', 1: '#271b33', 2: '#432c4a', 3: '#6f3f58', 4: '#a95a55', 5: '#e18b52', 6: '#f8c777', 7: '#fff3d3',
  g: '#24392f', G: '#3c5636', i: '#6c7a3c', n: '#8a4f3c', o: '#cf9066',
};

export const EX_PLAYER: SceneArt = { palette: SUNDOWN, paint: () => paint(false) };
export const EX_PLAYER_AWAY: SceneArt = { palette: SUNDOWN, paint: () => paint(true) };
