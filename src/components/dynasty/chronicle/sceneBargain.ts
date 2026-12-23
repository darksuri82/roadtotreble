import { paper } from '../../common/pixelEventScenes/contractTable';
import { HEAD_FRONT, seatedDirector } from '../../common/pixelEventScenes/figures';
import { box, join, oval, PixelCanvas, poly } from '../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../common/pixelEventScenes/sceneTypes';
import type { SceneArt, SceneLayer } from '../../common/pixelEventScenes/sceneTypes';
import { dither, H, speckle, W, within } from './chronicleKit';

/** A cheap deal: late sun through the blind on the right, the tag still on the empty hanger, the paper signed. */
const WALL = poly([[0, 0], [306, 0], [306, 92], [0, 92]]);
const LIT = { 0: '1', 1: '2', 2: '3', 3: '4', 4: '5', 9: 'a', a: 'b', 8: '7', b: '8' } as const;

/** shirts pushed together on the rail, seen from the side */
function sideShirt(c: PixelCanvas, x: number, y: number, w: number, h: number, cloth: readonly [string, string, string]) {
  c.line(x + (w >> 1), y - 6, x + (w >> 1), y - 2, 'b').px(x + (w >> 1) - 1, y - 7, 'b');
  c.form(poly([[x + 1, y], [x + w - 1, y - 2], [x + w, y + h], [x, y + h + 1]]), cloth, { cut: '0', rim: 1, core: 2 });
  c.form(poly([[x + 1, y + 3], [x + w - 2, y + 2], [x + w - 1, y + 22], [x + 2, y + 23]]), cloth, { cut: cloth[0], rim: 1, core: 1 });
  c.rect(x + 2, y + 21, w - 3, 1, cloth[2]);
}

function cabinet(c: PixelCanvas, x: number, y: number) {
  c.rect(x, y, 30, 94 - y, '0').rect(x + 1, y + 1, 28, 92 - y, '9').rect(x + 1, y + 1, 28, 1, 'b').rect(x + 28, y + 1, 1, 92 - y, 'a');
  for (let k = 0; k < 3; k++) {
    const d = y + 4 + k * 15;
    c.frame(x + 3, d, 24, 13, '0').rect(x + 4, d + 1, 22, 1, 'a').rect(x + 10, d + 4, 10, 4, 'b').rect(x + 11, d + 5, 7, 1, '0').rect(x + 11, d + 9, 8, 1, 'b').rect(x + 11, d + 10, 8, 1, '0');
  }
}

function paint(): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  c.fill(WALL, '1').rect(0, 0, W, 5, '0').rect(0, 5, 306, 2, '3').rect(0, 7, 306, 1, '0');
  for (let x = 5; x < 306; x += 11) c.rect(x, 8, 1, 54, '2');
  // panelling
  c.rect(0, 62, 306, 2, '3').rect(0, 64, 306, 1, '0').rect(0, 87, 306, 5, '2').rect(0, 87, 306, 1, '3');
  for (let x = 4; x < 306; x += 34) c.frame(x, 67, 28, 17, '0').rect(x + 1, 83, 27, 1, '2').rect(x + 27, 68, 1, 15, '2');

  // pin board: the men we looked at, one of them ringed
  c.rect(122, 15, 88, 41, '0').rect(123, 16, 86, 38, '3').rect(125, 18, 82, 34, '4');
  speckle(c, [125, 18, 82, 34], 60, 3, { 4: '3' });
  for (const [x, y, k] of [[130, 21, 0], [148, 20, 1], [167, 22, 2], [131, 37, 3], [150, 36, 4], [186, 21, 5], [187, 37, 6], [168, 37, 7]] as const) {
    c.rect(x + 1, y + 1, 12, 13, '0').rect(x, y, 12, 13, '8').rect(x + 1, y + 1, 10, 9, k % 3 ? 'a' : '9');
    c.rect(x + 4, y + 3, 4, 4, k % 2 ? 'n' : 'o').rect(x + 4, y + 2, 4, 2, '0').rect(x + 3, y + 7, 6, 3, k === 4 ? 'P' : k % 2 ? 'b' : '2').rect(x + 2, y + 11, 6, 1, 'b').px(x + 5, y - 1, 'P');
  }
  c.line(160, 41, 173, 28, 'P').line(173, 28, 192, 27, 'P');
  c.frame(148, 34, 16, 17, 'P').frame(149, 33, 14, 19, 'P');

  // shelf of ring binders
  c.rect(222, 28, 72, 3, '4').rect(222, 28, 72, 1, '5').rect(222, 31, 72, 1, '0').rect(228, 32, 3, 4, '3').rect(284, 32, 3, 4, '3');
  for (let i = 0, x = 224; x < 276; i++) {
    const w = 5 + scatter(i, 5, 3);
    const h = 14 + scatter(i, 6, 4);
    const k = ['a', '9', 'p', '3', '9', 'P', 'b', 'a'][i % 8];
    c.rect(x, 28 - h, w, h, k).rect(x + w - 1, 28 - h, 1, h, '0').rect(x + 1, 30 - h, w - 3, 4, '8').rect(x + 1, 25, w - 3, 1, '0');
    x += w;
  }
  c.fill(poly([[278, 28], [285, 12], [289, 14], [282, 28]]), '9').line(285, 12, 278, 27, 'b');

  cabinet(c, 268, 45);
  c.rect(270, 40, 22, 5, '8').rect(270, 40, 22, 1, '7').rect(270, 42, 22, 1, 'b').rect(272, 36, 19, 4, 'P').rect(272, 36, 19, 1, 'S').rect(272, 39, 19, 1, '0');

  // side wall with the window the sun comes through
  c.fill(poly([[306, 4], [W, -20], [W, 138], [306, 92]]), '2').rect(305, 5, 1, 87, '0');
  c.fill(poly([[306, 64], [W, 73], [W, 76], [306, 66]]), '3').fill(poly([[306, 87], [W, 121], [W, 138], [306, 92]]), '3').line(306, 92, 359, 137, '0');
  c.fill(poly([[313, 13], [352, 1], [352, 72], [313, 66]]), '0').fill(poly([[314, 14], [351, 3], [351, 70], [314, 65]]), '4');
  const glass = poly([[317, 17], [348, 9], [348, 66], [317, 62]]);
  c.fill(glass, '7');
  c.fill(within(oval(334, 30, 13, 13), glass), '7');
  for (let k = 0; k < 13; k++) {
    const l = 18 + Math.round(k * 3.6);
    const r = 11 + Math.round(k * 4.4);
    c.tint(within(poly([[316, l], [349, r], [349, r + 2], [316, l + 1.4]]), glass), { 7: k % 4 === 1 ? '5' : '4' });
  }
  c.line(322, 16, 322, 62, '3').line(342, 11, 342, 65, '3').line(351, 3, 351, 70, '6').line(314, 65, 351, 70, '6').line(313, 66, 352, 72, '0');
  c.fill(poly([[308, 64], [356, 71], [356, 75], [308, 67]]), '4').line(308, 64, 356, 71, '6');

  // floorboards, then the sun: bands across the wall and over whatever stands in front of it
  const floor = poly([[0, 92], [306, 92], [W, 138], [W, H], [0, H]]);
  c.fill(floor, '2').rect(0, 92, 306, 1, '0');
  const rows = [96, 101, 108, 117, 128, 141];
  for (const y of rows) c.tint(within(box(0, y, W, 1), floor), { 2: '1' });
  for (let r = 0; r < 5; r++) for (let i = 0; i < 9; i++) c.tint(within(box((r % 2) * 22 + i * 44 + scatter(i, r, 9), rows[r] + 1, 1, rows[r + 1] - rows[r] - 1), floor), { 2: '1' });
  speckle(c, [0, 93, 316, 51], 170, 11, { 2: '3' }, 7);
  for (let k = 0; k < 7; k++) {
    const y = 12 + k * 7;
    // every band runs out in a point, the way light slips along a wall
    const band = within(poly([[300, y], [300, y + 5], [118 - (k % 3) * 11, y + 45]]), box(90, 8, 212, 84));
    c.tint(band, LIT).tint(within(band, box(178, 8, 124, 84)), LIT);
  }
  c.tint(poly([[206, 93], [324, 108], [276, H], [78, H]]), { 1: '2', 2: '3', 3: '4' });
  for (let k = 0; k < 5; k++) c.tint(poly([[226 + k * 20, 93 + k * 3], [235 + k * 20, 94 + k * 3], [116 + k * 33, H], [98 + k * 33, H]]), { 2: '3', 3: '4', 4: '5' });

  // the man who found him, behind the desk
  // his chair: leather, round at the shoulders, a padded rest on either side
  const back = (k: number) => poly([[179 + k, 56], [180 + k, 53 + k / 2], [183 + k / 2, 50 + k], [207 - k / 2, 50 + k], [210 - k, 53 + k / 2], [211 - k, 56], [214 - k, 100], [176 + k, 100]]);
  c.fill(back(0), '0').fill(back(1), '3').fill(back(3), '2').line(184, 52, 206, 52, '4').line(210, 58, 212, 92, '5');
  for (const [x, y] of [[186, 58], [195, 56], [204, 58]] as const) c.px(x, y, '0').px(x, y + 1, '4');
  for (const [x, lit] of [[166, '4'], [212, '6']] as const) c.rect(x + 3, 88, 5, 9, '0').rect(x + 4, 89, 3, 8, '3').rect(x + 1, 83, 10, 1, '0').rect(x, 84, 12, 4, '0').rect(x + 1, 84, 10, 3, '3').rect(x + 1, 84, 10, 1, lit);
  c.blit(seatedDirector({ coat: ['9', 'a', 'b'], trousers: ['0', '0', '0'], shirt: ['8', '7', '7'], tie: 'P', shoe: '0' }, 'hands', HEAD_FRONT), 173, 55, { flip: true });
  // desk
  c.fill(oval(206, 127, 82, 4), '0');
  c.fill(poly([[148, 96], [280, 96], [287, 103], [141, 103]]), '5').rect(148, 96, 132, 1, '6').rect(141, 103, 146, 2, '4').rect(141, 105, 146, 1, '0');
  c.rect(145, 106, 138, 19, '3').rect(145, 106, 138, 1, '4').rect(145, 125, 138, 2, '0');
  for (const x of [149, 194, 239]) c.frame(x, 109, 40, 13, '0').rect(x + 1, 110, 38, 1, '4').rect(x + 38, 110, 1, 11, '5').rect(x + 1, 121, 39, 1, '4');
  speckle(c, [145, 107, 138, 17], 40, 21, { 3: '2' }, 6);
  c.tint(poly([[240, 96], [287, 96], [287, 126], [262, 126]]), { 3: '4', 4: '5', 5: '6' });
  c.tint(box(148, 97, 58, 6), { 5: '4' });
  c.tint(dither(box(206, 97, 12, 6), 8), { 5: '4' });
  // the contract, its pen, a very small pile of coins
  paper(c, 200, 96, 28, 3, 'P');
  c.line(208, 101, 215, 100, '9').px(216, 99, '9').line(229, 102, 238, 97, '0', 2).line(229, 101, 238, 96, '6');
  c.fill(oval(172, 101, 10, 2), '0');
  for (const [x, y] of [[166, 98], [166, 96], [174, 98]]) c.rect(x, y, 8, 3, '0').rect(x, y, 7, 2, '5').rect(x + 1, y, 5, 1, '7');
  c.fill(oval(258, 101, 9, 1.6), '4').rect(254, 90, 10, 11, '0').rect(255, 90, 8, 10, 'P').rect(255, 90, 2, 10, '+').rect(255, 93, 8, 2, 'S').rect(264, 93, 2, 5, '0').rect(256, 89, 6, 1, '2');
  c.rect(150, 92, 11, 8, '0').rect(151, 92, 9, 7, 'a').rect(151, 92, 9, 1, 'b').rect(152, 94, 5, 3, '8').rect(158, 94, 1, 1, 'P');
  // he stands in the sun: his shadow runs away from the window
  c.fill(poly([[104, 125], [124, 125], [118, 129], [70, 133], [66, 130]]), '1').fill(oval(114, 126.5, 12, 2.2), '0');

  // clothes rail in front, cut by the frame
  c.fill(oval(44, 134, 54, 3.4), '0');
  c.rect(0, 28, 90, 3, 'a').rect(0, 28, 90, 1, '8').rect(0, 31, 90, 1, '0').rect(83, 28, 4, 103, '0').rect(84, 28, 2, 103, 'a').rect(85, 30, 1, 101, '8').rect(88, 27, 3, 5, '8');
  c.rect(0, 122, 86, 3, 'a').rect(0, 122, 86, 1, 'b').rect(0, 125, 86, 1, '0').fill(oval(85, 133, 3.4, 3.2), '0').fill(oval(85, 132.5, 1.8, 1.8), 'b');
  const old = [['9', 'a', 'b'], ['1', '3', '4'], ['9', '9', 'a'], ['2', '4', '5']] as const;
  [[-6, 12, 78], [5, 11, 74], [15, 12, 80], [26, 11, 75]].forEach(([x, w, h], i) => sideShirt(c, x, 40, w, h, old[i]));
  sideShirt(c, 70, 40, 12, 77, old[0]);

  // his hanger: empty, and what we paid still tied to it
  c.line(56, 27, 56, 34, 'b').rect(54, 26, 4, 1, '8').rect(57, 27, 1, 3, '8');
  c.form(join(poly([[56, 34], [58, 34], [73, 43], [72, 45], [57, 38], [42, 45], [41, 43]])), ['4', '5', '6'], { cut: '0', rim: 1, core: 1, light: 1 });
  c.rect(43, 45, 28, 1, '4');
  c.line(57, 38, 55, 52, '8').line(58, 38, 60, 52, '8');
  const tag = poly([[43, 58], [51, 50], [64, 49], [72, 56], [74, 91], [45, 94]]);
  c.form(tag, ['8', '7', '7'], { cut: '0', rim: 1, core: 2 });
  c.fill(oval(57.5, 55.5, 2.6, 2.6), '4').fill(oval(57.5, 55.5, 1.4, 1.4), '0').line(56, 52, 57, 55, '8');
  // four coins struck out, one left
  for (let i = 0; i < 4; i++) c.fill(oval(50.5 + i * 5.6, 65.5, 2.5, 2.8), '4').fill(oval(50.2 + i * 5.6, 65.2, 1.6, 1.8), '5');
  c.line(46, 69, 71, 62, 'P', 2);
  c.fill(oval(59.5, 80, 7.4, 7.6), '4').fill(oval(59, 79.5, 6.2, 6.4), '6').fill(oval(59, 79.5, 4.4, 4.6), '5').rect(57, 76, 3, 7, '7').rect(55, 77, 2, 1, '7');
  speckle(c, [46, 58, 26, 34], 14, 33, { 7: '8' });
  c.px(73, 90, '0').px(72, 91, '0').line(68, 57, 72, 61, '8');

  // parcel of new shirts at the edge
  const f = new PixelCanvas(W, H);
  f.fill(poly([[296, 122], [W, 116], [W, H], [298, H]]), '0').fill(poly([[297, 124], [W, 118], [W, H], [299, H]]), '4').fill(poly([[297, 124], [W, 118], [W, 120], [297, 126]]), '6');
  f.fill(poly([[290, 114], [318, 121], [296, 124]]), '0').fill(poly([[293, 116], [314, 121], [297, 123]]), '5');
  f.fill(poly([[310, 111], [346, 107], [352, 118], [316, 122]]), '0').fill(poly([[312, 112], [345, 108], [350, 117], [317, 121]]), 'P').fill(poly([[325, 111], [332, 110], [334, 114], [328, 115]]), 'S').line(312, 112, 345, 108, '+');
  f.rect(322, 131, 18, 8, '3').rect(323, 132, 12, 1, '6').rect(323, 134, 9, 1, '6').rect(344, 127, 2, 17, '3');

  const dust = new PixelCanvas(W, H);
  for (let i = 0; i < 24; i++) dust.px(112 + scatter(i, 61, 180), 18 + scatter(i, 62, 70), i % 3 ? '6' : '7');
  return [
    { plane: 'back', canvas: c },
    { plane: 'back', canvas: dust, motion: 'hero-pixel-twinkle-slow' },
    { plane: 'front', canvas: f },
  ];
}

export const BARGAIN: SceneArt = {
  palette: {
    0: '#0e0b0f', 1: '#1d191a', 2: '#2d2724', 3: '#45392d', 4: '#6d5636', 5: '#a77d40', 6: '#e6b75f', 7: '#fbf0cf', 8: '#b9ac92',
    9: '#22333b', a: '#3a5259', b: '#6f8c8b',
    n: '#8a5238', o: '#c98c62', O: '#f0c290', H: '#0e0b0f', h: '#45392d',
  },
  paint,
};
