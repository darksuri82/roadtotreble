import { box, oval, PixelCanvas, poly } from '../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../common/pixelEventScenes/sceneTypes';
import type { SceneArt, SceneLayer } from '../../common/pixelEventScenes/sceneTypes';
import { dither, H, speckle, W, within } from './chronicleKit';

/**
 * Boot room on a grey morning, daylight through the open door. Everybody's boots are muddy; his are still in their box,
 * or, if he did play, kicked off next to it.
 */
const DOOR = { x: 252, y: 12, w: 70, floor: 92 };
const UP = { 0: '1', 1: '2', 2: '3', 3: '4', 4: '5', 5: '6', 8: '9', 9: 'a' } as const;

const BOOT = [
  '...cc.............',
  '..cccc............',
  '..cCccccc.........',
  '..cCcclclcc.......',
  '..cCccclclccc.....',
  '..cccccccccccccc..',
  '..CCCCcccccccccCc.',
  '..mmmmmmmmmmmmmmm.',
  '...m.mm...m.mm.m..',
];

/** 36x21: brand new, laces still tied in the shop's bow */
const NEW_BOOT = [
  '....0000............................',
  '...077770...........................',
  '..07766670000.......................',
  '..0766667777700.....................',
  '..07666677070700....................',
  '..076666777707770...................',
  '..0766666777070777000...............',
  '..0766666677770707777000............',
  '..07666PP6667777077777770000........',
  '..07666PPP666677777777777777000.....',
  '..076666PPP6666677777777777777700...',
  '..0766666PPP66666666777777777777700.',
  '..07666666PPP666666666666777777777770',
  '..07666666SPPP6666666666666666777770',
  '..0566666666666666666666666666667770',
  '..0555555555555555555555555555555550',
  '..0000000000000000000000000000000000',
  '...04400440.......0440.0440.0440....',
  '...0440.040........00...040..00.....',
];

function stillNew(f: PixelCanvas) {
  f.art(96, 91, NEW_BOOT);
  f.art(138, 108, NEW_BOOT, { inks: { 6: '7' } });
  // shop label on a string
  f.line(145, 112, 136, 114, '5').fill(poly([[125, 113], [135, 112], [136, 121], [126, 122]]), '0').fill(poly([[126, 114], [134, 113], [135, 120], [127, 121]]), '7').rect(128, 116, 5, 1, 'P').rect(128, 118, 4, 1, '5');
}

/** the same pair after a season or more: scuffed grey, caked to the ankle, laces undone */
function kickedOff(f: PixelCanvas) {
  const boot = new PixelCanvas(38, 20);
  boot.art(0, 0, NEW_BOOT, { inks: { 7: '6', 6: '5', 5: '9', 4: '9', P: 'P', S: 'S' } });
  for (let i = 0; i < 46; i++) boot.tint(box(1 + scatter(i, 81, 34), 8 + scatter(i, 82, 8) + (i % 3), 2 + scatter(i, 83, 4), 1), { 5: i % 3 ? 'a' : '9', 6: 'a', P: 'p', S: 's' });
  boot.tint(box(0, 14, 38, 2), { 5: 'a', 6: 'a', P: 'a', 9: '8' });
  f.blit(boot, 156, 104, { flip: true });
  f.blit(boot, 137, 110);
  // laces trailing, mud that fell off
  f.line(146, 116, 140, 122, '6').line(140, 122, 133, 130, '6').line(133, 130, 134, 138, '6').line(184, 109, 190, 118, '5').line(190, 118, 187, 127, '5');
  for (let i = 0; i < 16; i++) f.rect(128 + scatter(i, 86, 62), 126 + scatter(i, 87, 5), 1 + scatter(i, 88, 3), 1, i % 3 ? '8' : 'a');
}

function paint(worn: boolean): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  c.rect(0, 0, W, DOOR.floor, '2');
  // painted brick
  for (let r = 0; r < 16; r++) {
    c.rect(0, 5 + r * 6, W, 1, '1');
    for (let x = (r % 2) * 7 - 3; x < W; x += 14) c.rect(x, r * 6, 1, 5, '1');
  }
  speckle(c, [0, 0, W, 92], 150, 3, { 2: '3' }, 5);
  c.rect(0, 0, W, 6, '0').rect(0, 6, W, 1, '1');
  // heating pipe along the ceiling
  c.rect(0, 8, 250, 3, '4').rect(0, 8, 250, 1, '5').rect(0, 11, 250, 1, '0');
  for (const x of [34, 118, 202]) c.rect(x, 6, 3, 7, '3').rect(x, 6, 1, 7, '5');

  // what is outside: wet pitch, trees, the dugout with nobody in it
  const { x: dx, y: dy, w: dw, floor } = DOOR;
  const o = new PixelCanvas(dw, floor - dy);
  o.rect(0, 0, dw, 50, '6').rect(0, 0, dw, 12, '5');
  for (let i = 0; i < 9; i++) o.rect(scatter(i, 4, 60) - 8, 10 + scatter(i, 5, 14), 14 + scatter(i, 6, 16), 2, i % 2 ? '7' : '5');
  for (let i = 0; i < 16; i++) o.fill(oval(i * 5, 34 - scatter(i, 7, 5), 5, 9), '4');
  for (let i = 0; i < 16; i++) o.fill(oval(i * 5 + 2, 38, 4, 7), '3');
  o.rect(0, 40, dw, 40, 'g').fill(poly([[0, 46], [70, 41], [70, 50], [0, 62]]), 'G').fill(poly([[0, 72], [70, 58], [70, 70], [20, 80], [0, 80]]), 'G');
  o.line(0, 44, 69, 41, '7').rect(3, 30, 18, 1, '7').rect(3, 30, 1, 14, '7').rect(20, 30, 1, 13, '7');
  for (let x = 6; x < 20; x += 3) o.rect(x, 31, 1, 11, '6');
  // dugout: curved roof, five empty seats
  o.fill(poly([[25, 32], [30, 25], [66, 23], [72, 25], [72, 32]]), '0').fill(poly([[27, 31], [31, 26], [66, 24], [72, 26], [72, 31]]), '5').line(31, 26, 66, 24, '7');
  o.rect(26, 32, 46, 24, '1').rect(25, 32, 2, 25, '4').rect(25, 32, 1, 25, '7').rect(27, 32, 45, 3, '0');
  for (let i = 0; i < 5; i++) o.rect(30 + i * 9, 38, 7, 9, 'p').rect(30 + i * 9, 38, 7, 1, 'P').rect(30 + i * 9, 38, 1, 9, 'P').rect(29 + i * 9, 47, 8, 3, 'P').rect(29 + i * 9, 50, 8, 1, '0').rect(32 + i * 9, 51, 2, 4, '3');
  o.rect(25, 56, 47, 1, '0').rect(25, 57, 47, 2, 'g');
  o.art(12, 62, ['.77.', '7067', '7707', '.67.']).rect(12, 66, 5, 1, 'g');
  for (let i = 0; i < 26; i++) o.rect(scatter(i, 8, 66), 48 + scatter(i, 9, 30), 2, 1, i % 2 ? 'G' : 'g');
  c.blit(o, dx, dy);
  // frame, sill, the door folded back against the wall
  c.rect(dx - 5, dy - 5, dw + 10, 5, '0').rect(dx - 4, dy - 4, dw + 8, 3, '9').rect(dx - 4, dy - 4, dw + 8, 1, 'a');
  for (const [x, lit] of [[dx - 5, dx - 1], [dx + dw, dx + dw]] as const) c.rect(x, dy - 4, 5, floor - dy + 4, '0').rect(x + 1, dy - 3, 3, floor - dy + 3, '9').rect(lit, dy, 1, floor - dy, '7');
  c.fill(poly([[327, 9], [346, 4], [346, 104], [327, 93]]), '0').fill(poly([[328, 11], [345, 6], [345, 102], [328, 92]]), '9');
  c.fill(poly([[331, 16], [342, 13], [342, 44], [331, 44]]), '0').fill(poly([[332, 18], [341, 15], [341, 43], [332, 43]]), '5').line(332, 34, 341, 24, '6').line(332, 40, 341, 30, '6').fill(poly([[331, 52], [342, 53], [342, 92], [331, 86]]), '8').line(328, 11, 328, 92, 'a').rect(329, 50, 2, 5, '6');

  // rack of pigeonholes, a pair in every one but his
  const HIS = { col: 7, row: 1 };
  c.rect(4, 15, 232, 74, '0').rect(5, 16, 230, 72, '8').rect(5, 16, 230, 1, 'a');
  for (let r = 0; r < 3; r++)
    for (let i = 0; i < 9; i++) {
      const x = 8 + i * 25;
      const y = 19 + r * 24;
      const his = i === HIS.col && r === HIS.row;
      c.rect(x, y, 23, 18, '0').rect(x + 2, y + 3, 21, 15, '1').rect(x, y + 18, 23, 2, '9').rect(x, y + 18, 23, 1, 'a').rect(x + 23, y - 2, 2, 22, '9').rect(x + 24, y - 2, 1, 22, 'a');
      c.rect(x + 8, y + 20, 8, 3, his ? '7' : '5').rect(x + 10, y + 21, 4, 1, his ? 'P' : '0');
      if (his && worn) {
        // cleared out: a few clods where they stood
        for (const [k, w] of [[3, 3], [8, 2], [11, 4], [17, 2]] as const) c.rect(x + k, y + 17, w, 1, 'a');
        continue;
      }
      if (his) {
        // a web across the corner
        c.line(x + 1, y + 8, x + 9, y + 1, '5').line(x + 1, y + 12, x + 14, y + 1, '4').line(x + 1, y + 1, x + 8, y + 8, '5').line(x + 4, y + 1, x + 9, y + 7, '4').line(x + 1, y + 4, x + 7, y + 8, '4');
        c.rect(x + 3, y + 17, 17, 1, '4');
        continue;
      }
      const cloth = [['2', '3', '4'], ['p', 'P', '3'], ['3', '5', '4'], ['1', '2', '4']][scatter(i, r + 30, 4)];
      const inks = { c: cloth[1], C: cloth[0], l: '6', m: scatter(i, r + 40, 3) ? 'a' : '9' };
      const flip = scatter(i, r + 50, 2) === 1;
      c.art(x + 3, y + 6, BOOT, { inks: { ...inks, c: cloth[0], C: '1' }, flip });
      c.art(x + 1, y + 9, BOOT, { inks, flip });
      // clods on the shelf and a lace hanging over the edge
      for (let k = 0; k < 4; k++) c.rect(x + 2 + scatter(k, i + r * 9, 18), y + 17, 2, 1, 'a');
      if (scatter(i, r + 60, 3) === 0) c.rect(x + 5 + scatter(i, r, 10), y + 17, 1, 5, '5');
    }
  c.rect(4, 88, 232, 4, '0').rect(5, 88, 230, 2, '9');

  // floor tiles running to one point behind the door
  c.rect(0, floor, W, H - floor, '2').rect(0, floor, W, 1, '0');
  for (let i = -14; i <= 8; i++) c.line(286 + i * 22, floor + 1, 286 + i * 54, H - 1, '1');
  for (const y of [96, 102, 110, 121, 135]) c.rect(0, y, W, 1, '1');
  speckle(c, [0, 93, W, 51], 120, 17, { 2: '3' }, 6);
  // daylight on the floor, brightest at the sill
  c.tint(poly([[dx, floor], [dx + dw, floor], [306, H], [92, H]]), UP);
  c.tint(poly([[dx + 4, floor], [dx + dw - 4, floor], [284, H], [130, H]]), UP);
  c.tint(poly([[dx + 6, floor], [dx + dw - 6, floor], [dx + dw - 2, floor + 5], [dx - 6, floor + 5]]), UP).tint(dither(poly([[dx - 6, floor + 5], [dx + dw - 2, floor + 5], [dx + dw, floor + 9], [dx - 12, floor + 9]]), 8), UP).tint(dither(poly([[dx - 12, floor + 9], [dx + dw, floor + 9], [dx + dw + 1, floor + 14], [dx - 20, floor + 14]]), 3), UP);
  c.rect(dx - 2, floor - 1, dw + 4, 2, '6').rect(dx - 2, floor + 1, dw + 4, 1, '4');
  // muddy prints: in at the door, straight to the rack, nobody stops at the bench
  for (let i = 0; i < 17; i++) {
    const t = i / 16;
    const x = Math.round(268 - t * 236) + (i % 2) * 5;
    const y = Math.round(96 + Math.sin(t * 3.1) * 8) + (i % 2) * 3;
    c.rect(x, y, 4, 2, '9').rect(x + 5, y, 2, 1, '9').px(x + 1, y + 1, '8');
  }

  // he stands in the door light, long shadow into the room
  c.fill(poly([[218, 122], [240, 122], [214, 131], [150, 141], [122, 141]]), '2').fill(oval(230, 123.5, 13, 2.4), '0');

  const f = new PixelCanvas(W, H);
  // bench close to us, in the light, with his box on it
  f.fill(poly([[74, 121], [200, 121], [192, 131], [60, 131]]), '9').rect(74, 121, 126, 1, 'a').rect(60, 131, 133, 6, '8').rect(60, 131, 133, 1, 'a').rect(60, 137, 133, 1, '0').line(60, 121, 60, 121, '9');
  f.tint(poly([[146, 121], [200, 121], [192, 131], [132, 131]]), { 9: 'a' });
  for (let i = 0; i < 24; i++) f.tint(within(box(64 + scatter(i, 91, 116), 122 + scatter(i, 92, 8), 6 + scatter(i, 93, 14), 1), poly([[74, 121], [200, 121], [192, 131], [60, 131]])), { 9: '8', a: '9' });
  for (const x of [72, 176]) f.rect(x, 138, 8, 6, '0').rect(x + 1, 138, 6, 6, '8').rect(x + 6, 138, 1, 6, 'a');
  // lid leaning on the box, tissue paper
  f.fill(poly([[70, 98], [106, 94], [108, 122], [72, 125]]), '0').fill(poly([[71, 99], [105, 95], [107, 121], [73, 124]]), 'p').line(71, 99, 105, 95, 'P').fill(poly([[79, 105], [97, 103], [98, 112], [80, 114]]), 'S').fill(poly([[81, 107], [95, 105], [96, 110], [82, 112]]), 'P');
  f.rect(86, 111, 54, 16, '0').rect(87, 112, 52, 14, 'P').rect(87, 112, 52, 1, '+').rect(87, 123, 52, 3, 'p').rect(92, 116, 15, 3, 'S').rect(112, 116, 3, 3, 'S').rect(117, 116, 3, 3, 'S');
  f.fill(poly([[88, 111], [92, 104], [99, 109], [106, 103], [113, 109], [121, 104], [128, 109], [136, 105], [139, 112], [88, 112]]), '6').line(92, 104, 99, 109, '7').line(106, 103, 113, 109, '7').line(121, 104, 128, 109, '7').rect(95, 109, 1, 3, '5').rect(116, 109, 1, 3, '5');
  f.fill(oval(160, 128.5, 24, 2), '8');
  if (worn) kickedOff(f);
  else stillNew(f);
  // near the frame: bucket, brush, somebody's match boots
  f.fill(poly([[0, 112], [32, 112], [28, H], [0, H]]), '0').fill(poly([[0, 113], [31, 113], [27, H], [0, H]]), '3').fill(poly([[22, 113], [31, 113], [27, H], [20, H]]), '4').rect(0, 111, 33, 3, '5').rect(0, 111, 33, 1, '6').rect(0, 114, 31, 1, '0').rect(0, 122, 29, 1, '1');
  f.line(8, 111, 24, 88, '0', 4).line(9, 111, 25, 88, '9', 2).fill(poly([[20, 80], [32, 86], [27, 93], [16, 87]]), '0').fill(poly([[21, 82], [30, 87], [26, 91], [18, 87]]), 'a');
  for (let i = 0; i < 6; i++) f.line(19 + i * 2, 81 + i, 23 + i * 2, 76 + i, i % 2 ? '5' : '6');
  const big = new PixelCanvas(40, 22);
  big.art(0, 0, NEW_BOOT, { inks: { 7: '3', 6: '2', 5: '9', 4: '9', P: '4', S: '4' } });
  for (let i = 0; i < 20; i++) big.tint(box(4 + scatter(i, 71, 30), 8 + scatter(i, 72, 8), 3, 1), { 2: '9', 3: 'a' });
  f.blit(big, 300, 124, { flip: true });
  f.blit(big, 322, 128);
  return [
    { plane: 'back', canvas: c },
    { plane: 'front', canvas: f },
  ];
}

const GREY_MORNING = {
  0: '#090d0e', 1: '#141d1e', 2: '#1f2b2b', 3: '#30413e', 4: '#4b6157', 5: '#7b9285', 6: '#bccbbb', 7: '#f1f5e6',
  8: '#2a1f19', 9: '#4c3628', a: '#7d5b41', g: '#3a6340', G: '#517d4a',
};

export const FLOP: SceneArt = { palette: GREY_MORNING, paint: () => paint(false) };
export const FLOP_WORN: SceneArt = { palette: GREY_MORNING, paint: () => paint(true) };
