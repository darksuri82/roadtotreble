import { box, oval, PixelCanvas, poly } from './pixelCanvas';
import { scatter } from './sceneTypes';
import type { SceneArt, SceneLayer } from './sceneTypes';

/** Manager's office before sunrise: one desk lamp, the tactics board, cold coffee, the city waking up. */
const W = 360;
const H = 144;
const LAMP = { x: 104, y: 76 };

function skyline(c: PixelCanvas) {
  const far = [[231, 67, 9], [243, 63, 7], [252, 68, 10], [262, 61, 7], [276, 66, 9], [293, 60, 6], [301, 68, 9], [313, 64, 8], [327, 69, 9], [339, 65, 8]];
  for (const [x, y, w] of far) c.rect(x, y, w, 82 - y, '3');
  // the ground on the horizon: low bowl, four masts
  c.fill(poly([[262, 74], [266, 69], [306, 69], [310, 74]]), '2');
  for (const x of [264, 274, 298, 308]) c.rect(x, 57, 1, 16, '2').rect(x - 2, 55, 5, 3, '2');
  const near = [[231, 72, 12], [243, 76, 10], [253, 71, 9], [262, 77, 16], [278, 74, 9], [287, 78, 15], [302, 73, 9], [311, 77, 14], [325, 72, 10], [335, 76, 12]];
  near.forEach(([x, y, w], i) => {
    c.rect(x, y, w, 82 - y, '1');
    for (let k = 0; k < 4; k++) if (scatter(k, i, 3) === 0) c.rect(x + 2 + scatter(k, i + 9, w - 4), y + 2 + k * 2, 2, 1, '7');
  });
}

function paint(): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  c.rect(0, 0, W, H, '1').rect(0, 0, W, 7, '0').rect(0, 7, W, 2, '2');
  for (let x = 12; x < W; x += 24) c.rect(x, 9, 1, 87, '0');
  // switched-off ceiling light, framed team photos
  c.rect(60, 3, 70, 3, '3').rect(62, 5, 66, 1, 'a');
  for (const [x, w] of [[20, 22], [50, 22], [80, 16]]) c.rect(x, 13, w, 13, '0').rect(x + 1, 14, w - 2, 11, '3').rect(x + 3, 16, w - 6, 4, '2').rect(x + 3, 20, w - 6, 2, 'P').rect(x + 3, 22, w - 6, 2, 'g');
  c.rect(0, 9, W, 1, '1').rect(0, 84, W, 2, '2').rect(0, 86, W, 10, '0');
  // lamp light on the wall, in steps
  c.tint(oval(LAMP.x, LAMP.y, 92, 46), { 1: '2', 0: '1', 2: '3' });
  c.tint(oval(LAMP.x, LAMP.y, 56, 30), { 2: '3', 1: '2' });

  c.tint(poly([[92, 74], [122, 74], [140, 96], [74, 96]]), { 3: 'a', 2: '3', 0: '2' });

  // tactics board
  c.rect(12, 31, 92, 49, '0').rect(13, 32, 90, 47, '5').rect(13, 32, 90, 1, '6').rect(15, 34, 86, 43, 'g');
  c.tint(poly([[62, 34], [101, 34], [101, 77], [40, 77]]), { g: 'G' });
  const L = '9';
  c.frame(18, 37, 80, 37, L).rect(58, 37, 1, 37, L);
  c.frame(18, 46, 12, 19, L).frame(86, 46, 12, 19, L);
  c.art(52, 49, ['....99999....', '..99.....99..', '.9.........9.', '9...........9', '9...........9', '9...........9', '9...........9', '9...........9', '9...........9', '.9.........9.', '..99.....99..', '....99999....'].map((r) => r.replace(/9/g, L)));
  for (const [x, y] of [[22, 54], [34, 41], [34, 50], [34, 59], [34, 68], [47, 46], [46, 62], [65, 54], [74, 42], [74, 67], [83, 55]]) c.rect(x, y, 4, 4, 'P').rect(x, y, 3, 1, 'S').rect(x + 1, y + 4, 4, 1, '0');
  for (const [x, y] of [[92, 53], [80, 48], [79, 61], [69, 48], [68, 62], [54, 41]]) c.rect(x, y, 4, 4, '1').rect(x, y, 3, 1, 'a').rect(x + 1, y + 4, 3, 1, '0');
  // two runs drawn by hand
  for (const [x, y] of [[50, 45], [53, 43], [56, 41], [59, 40], [62, 40], [65, 40], [68, 41]]) c.rect(x, y, 2, 1, '7');
  c.art(70, 39, ['7...', '.77.', '.777', '.77.', '7...']);
  for (const [x, y] of [[51, 64], [54, 66], [57, 68], [60, 69], [63, 70], [66, 70]]) c.rect(x, y, 2, 1, '7');
  c.rect(14, 79, 88, 2, '4').rect(24, 78, 9, 1, 'P').rect(36, 78, 9, 1, '9').rect(76, 77, 12, 2, 'a');

  // wall clock: ten past five
  c.fill(oval(124, 42, 9, 9), '0').fill(oval(124, 42, 8, 8), 'a').fill(oval(124, 42, 7, 7), '9').fill(oval(123.5, 41.5, 5.4, 5.4), '8');
  c.line(124, 42, 128, 40, '0').line(124, 42, 125, 46, '0').rect(123, 36, 1, 1, '4').rect(118, 41, 1, 1, '4').rect(123, 47, 1, 1, '4').rect(129, 41, 1, 1, '4');

  // bookcase behind the chair
  c.rect(142, 11, 78, 85, '0').rect(144, 13, 74, 81, '2').rect(146, 15, 70, 77, '0').rect(146, 28, 70, 2, '3').rect(146, 30, 70, 1, '0');
  c.rect(150, 19, 22, 9, '5').rect(150, 19, 22, 1, '6').rect(158, 22, 6, 2, '7').rect(178, 17, 14, 11, 'a').rect(180, 19, 10, 7, 'g').rect(198, 21, 12, 7, '3').rect(198, 21, 12, 1, 'a');
  for (const y of [47, 66, 85]) c.rect(146, y, 70, 2, '3').rect(146, y + 2, 70, 1, '0');
  const spines = ['P', '3', 'a', '5', '3', 'p', 'a', '3', '4', 'P', '3', 'a', '5'];
  for (const [row, y] of [[0, 47], [1, 66], [2, 85]] as const) {
    let x = 148;
    for (let i = 0; x < 206 - row * 9; i++) {
      const w = 3 + scatter(i, row, 3);
      const h = 11 + scatter(i, row + 5, 4);
      const ink = spines[(i * 5 + row * 3) % spines.length];
      c.rect(x, y - h, w, h, ink).rect(x, y - h + 3, w, 1, '0').rect(x + w, y - h, 1, h, '0');
      x += w + 1;
    }
  }
  c.art(201, 53, ['.77777777.', '7.777778.7', '7.777788.7', '.7777788..', '...7788...', '....78....', '....78....', '...4444...', '..444444..'].map((r) => r.replace(/8/g, '6'))).rect(200, 62, 12, 4, '1');
  c.rect(196, 78, 16, 7, '9').rect(196, 80, 16, 1, 'a').rect(196, 83, 16, 1, 'a');

  // window over the city
  c.rect(226, 11, 126, 76, '0').rect(228, 13, 122, 72, '3').rect(231, 16, 116, 66, 'b');
  c.rect(231, 42, 116, 10, 'c').rect(231, 52, 116, 9, 'd').rect(231, 61, 116, 21, 'e');
  for (const [x, y, w, k] of [[236, 41, 30, 'c'], [300, 40, 38, 'c'], [252, 44, 22, 'b'], [318, 45, 20, 'b'], [240, 51, 26, 'd'], [282, 50, 40, 'd'], [262, 54, 26, 'c'], [322, 55, 18, 'c'], [236, 59, 34, 'e'], [292, 58, 44, 'e'], [270, 63, 24, 'd'], [240, 65, 16, 'd']] as const) c.rect(x, y, w, 2, k).rect(x + 5, y - 1, w - 12, 1, k);
  for (const [x, y] of [[300, 22], [318, 34], [338, 28], [326, 19], [308, 31]]) c.px(x, y, '9');
  skyline(c);
  c.rect(288, 16, 3, 66, '3').rect(288, 16, 1, 66, 'a');
  c.rect(228, 13, 122, 1, 'a').rect(224, 85, 130, 3, '3').rect(224, 85, 130, 1, 'd').rect(224, 88, 130, 1, '0');
  // blind half down
  for (let y = 16; y < 37; y += 3) c.rect(231, y, 57, 2, '3').rect(231, y, 57, 1, 'a').rect(231, y + 2, 57, 1, '1');
  c.rect(231, 37, 57, 1, '0').rect(283, 37, 1, 16, 'a').rect(282, 53, 3, 2, 'a');
  // plant on the sill
  c.art(333, 73, ['.....G....', '..G..G..G.', '..GGgG.GG.', '.GG.gGgG..', '..GGgGgGG.', '...GgGgG..', '...5555...', '..556554..', '..555544..', '...5544...', '...5544...', '..........']);
  // floor
  c.rect(0, 96, W, H - 96, '0').rect(0, 118, W, 1, '2');

  const f = new PixelCanvas(W, H);
  // desk
  c.rect(20, 96, 320, 1, '0');
  f.rect(18, 95, 324, 8, '5').rect(18, 95, 324, 1, '6').rect(18, 102, 324, 1, '4').rect(18, 103, 324, 2, '0');
  f.rect(24, 105, 312, H - 105, '4');
  for (const x of [32, 252]) {
    f.rect(x, 108, 76, 14, '5').frame(x, 108, 76, 14, '0').rect(x + 1, 109, 74, 1, '6').rect(x + 32, 114, 12, 2, '7');
    f.rect(x, 125, 76, 19, '5').frame(x, 125, 76, 20, '0').rect(x + 1, 126, 74, 1, '6').rect(x + 32, 132, 12, 2, '7');
  }
  f.rect(116, 108, 128, 36, '0').rect(118, 110, 124, 34, '4').rect(118, 110, 124, 1, '5');
  f.tint(box(170, 95, 172, 50), { 6: '5', 5: '4' });
  f.tint(oval(LAMP.x, 98, 62, 9), { 5: '6' }).tint(oval(LAMP.x - 2, 98, 36, 5), { 6: '7' });
  f.tint(box(290, 95, 52, 1), { 5: 'd' });
  // wood grain
  for (let i = 0; i < 26; i++) f.tint(box(30 + scatter(i, 13, 280), 97 + scatter(i, 14, 5), 8 + scatter(i, 15, 12), 1), { 5: '4', 6: '5' });
  // lamp
  f.fill(oval(122, 95.5, 9, 3), '0').fill(oval(122, 94.5, 8, 2.4), '3').rect(117, 93, 6, 1, 'a');
  f.line(122, 92, 129, 78, 'a', 2).line(129, 78, 113, 62, 'a', 2).rect(128, 77, 3, 3, '9');
  f.fill(poly([[104, 60], [114, 60], [123, 73], [92, 73]]), '0').fill(poly([[105, 61], [113, 61], [121, 72], [94, 72]]), 'p');
  f.fill(poly([[105, 61], [110, 61], [104, 72], [94, 72]]), 'P').rect(106, 58, 6, 3, '3').rect(95, 72, 26, 2, '8').rect(93, 72, 2, 1, '7').rect(121, 72, 2, 1, '7');
  // papers under the light
  f.fill(poly([[62, 92], [92, 90], [97, 98], [64, 100]]), '0').fill(poly([[63, 92], [91, 91], [96, 97], [65, 99]]), '8');
  f.line(68, 94, 86, 93, 'a').line(69, 96, 80, 95, 'a').rect(84, 95, 6, 1, 'P');
  f.fill(poly([[88, 95], [112, 94], [115, 101], [90, 102]]), '9').line(93, 97, 108, 96, 'a').line(94, 99, 104, 98, 'a').line(88, 102, 115, 101, '0');
  f.line(98, 101, 109, 95, '0').line(98, 100, 109, 94, 'P');
  // coffee that went cold
  f.art(133, 85, ['.999999...', '9440049...', '9999998aa.', '99PP998.a.', '99PP998.a.', '99PP998aa.', '9999998...', '9999998...', '.99998....', '..0000....'].map((r) => r.replace(/8/g, 'a').replace(/4/g, '4')));
  // laptop, phone, scouting files on the dark side
  f.fill(poly([[214, 79], [246, 79], [249, 95], [217, 95]]), '0').rect(216, 80, 30, 14, '3').rect(217, 81, 28, 12, 'b').rect(219, 83, 12, 1, 'a').rect(219, 85, 18, 1, 'a').rect(219, 88, 8, 4, 'g').rect(229, 88, 12, 1, 'a').rect(229, 90, 9, 1, 'a').rect(212, 95, 40, 2, 'a').rect(212, 97, 40, 1, '0');
  f.rect(264, 92, 34, 4, 'a').rect(266, 88, 32, 4, 'P').rect(262, 84, 33, 4, '9').rect(265, 80, 30, 4, '3').rect(264, 95, 34, 1, '3').rect(266, 91, 32, 1, 'p').rect(262, 87, 33, 1, 'a').rect(270, 85, 14, 1, '0').rect(282, 89, 9, 1, 'S');
  // drafts that did not work out, crumpled on the desk top with their shadow under them
  f.rect(311, 98, 9, 1, '0').rect(325, 100, 7, 1, '0');
  f.art(312, 94, ['.99a...', '999aa..', '9a99aa.', '.9aa9a.', '..aaa..']).art(325, 97, ['.9a..', '99aa.', '9aaa.', '.aa..']);
  return [
    { plane: 'back', canvas: c },
    { plane: 'front', canvas: f },
  ];
}

export const MANAGER_OFFICE: SceneArt = {
  palette: {
    0: '#0a0d18', 1: '#121829', 2: '#1b2338', 3: '#2d3852', a: '#7584a0', 9: '#cbd3de',
    4: '#40262a', 5: '#6b4030', 6: '#a86a3c', 7: '#f4c76a', 8: '#fff0c6',
    b: '#262a52', c: '#55406f', d: '#a85a72', e: '#ec9d76', g: '#1d4338', G: '#2f6650',
  },
  moods: { night: { b: '#0e1630', c: '#121d3a', d: '#182644', e: '#20304f' } },
  paint,
};
