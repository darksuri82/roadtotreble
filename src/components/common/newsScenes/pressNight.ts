import { capsule, join, oval, PixelCanvas, poly } from '../pixelEventScenes/pixelCanvas';
import type { Material } from '../pixelEventScenes/pixelCanvas';
import { scatter } from '../pixelEventScenes/sceneTypes';
import type { SceneArt, SceneLayer } from '../pixelEventScenes/sceneTypes';
import { H, only, W } from './stage';

/** Late at his desk: one lamp, cold coffee, and a reporter with the recorder running, or only his phone. */
const LAMP = { x: 190, y: 63 };
const HAND: Material = ['n', 'o', 'O'];

function outside(c: PixelCanvas): void {
  // window: the ground with its lamps off, rain on the pane
  c.rect(238, 9, 112, 66, '0').rect(240, 11, 108, 62, '1').rect(240, 33, 108, 40, '2');
  for (let i = 0; i < 11; i++) c.rect(238 + i * 11 - scatter(i, 3, 5), 30 - scatter(i, 4, 7), 9 + scatter(i, 5, 9), 5, i % 2 ? '2' : '1');
  c.fill(oval(327, 22, 6, 6), '3').fill(oval(327, 22, 4, 4), '5').fill(oval(329, 21, 3.4, 3.4), '3');
  c.fill(poly([[240, 57], [262, 49], [324, 49], [348, 56], [348, 73], [240, 73]]), '1').line(240, 56, 262, 48, '3').rect(262, 48, 62, 1, '3').line(324, 48, 347, 55, '3');
  for (const x of [256, 330]) c.rect(x, 28, 2, 24, '0').rect(x - 6, 24, 14, 7, '0').rect(x - 5, 25, 12, 1, '3');
  for (let i = 0; i < 30; i++) c.px(262 + scatter(i, 7, 62), 52 + scatter(i, 8, 10), i % 5 ? '2' : '3');
  c.rect(240, 65, 108, 8, '0');
  for (const [x, y] of [[268, 67], [301, 69], [338, 67]]) c.rect(x, y, 2, 1, 'd');
  for (let i = 0; i < 26; i++) {
    const x = 241 + scatter(i, 11, 106);
    const y = 12 + scatter(i, 12, 52);
    for (let k = 0; k < 3 + scatter(i, 13, 6); k++) if (y + k < 73) c.px(x, y + k, i % 4 ? '3' : '4');
  }
  // frame, a blind that got stuck half way
  c.rect(292, 11, 3, 62, '0').rect(293, 11, 1, 62, '3').rect(240, 46, 108, 2, '0');
  for (let k = 0; k < 5; k++) c.rect(240, 11 + k * 3, 52, 2, '3').rect(240, 13 + k * 3, 52, 1, '1');
  c.rect(289, 24, 1, 22, '4').rect(288, 46, 3, 3, '4');
  c.rect(234, 74, 120, 3, '3').rect(234, 74, 120, 1, '4').rect(234, 77, 120, 1, '0');
}

function room(): PixelCanvas {
  const c = new PixelCanvas(W, H);
  c.rect(0, 0, W, H, '1').rect(0, 0, W, 5, '0').rect(0, 5, W, 1, '2');
  for (let x = 10; x < W; x += 28) c.rect(x, 6, 1, 84, '0').rect(x + 1, 6, 1, 84, '2');
  c.rect(0, 78, W, 2, '2').rect(0, 80, W, 1, '0');
  for (let i = 0; i < 80; i++) c.rect(scatter(i, 21, W), 8 + scatter(i, 22, 68), 2, 1, i % 2 ? '0' : '2');
  // dead strip light
  c.rect(46, 0, 84, 4, '0').rect(48, 1, 80, 2, '3');
  // door to the corridor, one lamp still on out there
  c.rect(8, 16, 42, 80, '0').rect(10, 18, 38, 78, '2').rect(10, 18, 38, 1, '3').rect(10, 18, 1, 78, '3').rect(15, 24, 28, 34, '0').rect(16, 25, 26, 32, '3').rect(16, 25, 26, 14, '4').rect(29, 25, 1, 32, '0').rect(16, 40, 26, 1, '0');
  c.fill(poly([[16, 25], [28, 25], [16, 40]]), '5').rect(14, 63, 30, 26, '1').rect(14, 63, 30, 1, '0').rect(43, 60, 3, 6, '4').rect(43, 60, 2, 1, '5');
  // coat stand: his coat, the club scarf
  c.rect(66, 26, 2, 70, '0').line(60, 28, 67, 32, '3').line(73, 28, 67, 32, '3');
  c.form(poly([[58, 34], [63, 30], [70, 30], [76, 35], [79, 62], [75, 80], [59, 81], [55, 62]]), ['0', '1', '2'], { cut: '0', core: 3 });
  c.rect(66, 34, 1, 46, '0').rect(60, 56, 5, 1, '0').rect(70, 56, 5, 1, '0');
  c.form(capsule(62, 32, 2.4, 60, 58, 2.6), ['p', 'P', 'P'], { cut: '0' });
  for (const y of [38, 46, 54]) c.rect(58, y, 6, 3, 'S');
  // clock: twelve minutes to midnight
  c.fill(oval(166, 20, 10, 10), '0').fill(oval(166, 20, 9, 9), '4').fill(oval(166, 20, 7.6, 7.6), '6');
  for (const [x, y] of [[165, 13], [165, 25], [159, 19], [171, 19]]) c.rect(x, y, 1, 1, '3');
  c.line(165, 20, 164, 15, '0').line(165, 20, 161, 17, '0', 2).px(165, 20, 'd');
  outside(c);
  // chairs already stacked for the night
  for (let k = 0; k < 4; k++) c.rect(332 - k, 70 - k * 6, 22, 3, '0').rect(333 - k, 70 - k * 6, 20, 2, '4').rect(350 - k, 58 - k * 6, 3, 13, '0').rect(351 - k, 58 - k * 6, 1, 12, '4');
  c.rect(334, 73, 2, 20, '3').rect(350, 73, 2, 20, '3');

  // lamplight on the wall, step by step, then the shadow it throws of him
  const pool = (rx: number, ry: number) => only(oval(LAMP.x - 10, LAMP.y + 6, rx, ry), (x, y) => y < 92 && (x < 238 || y > 74));
  c.tint(pool(136, 68), { 0: '1', 1: '2', 2: '3', 3: '4' });
  c.tint(pool(100, 50), { 2: 'a', 3: 'b', 1: '2' });
  c.tint(pool(58, 30), { a: 'b', 2: 'a', b: 'c' });
  const man = join(oval(108, 47, 15, 15), poly([[84, 92], [86, 70], [96, 61], [120, 61], [130, 70], [132, 92]]));
  c.tint(man, { a: '1', b: '1', c: '1', 2: '1', 3: '0', 0: '0' });
  // his chair
  c.form(poly([[112, 60], [116, 55], [148, 55], [152, 60], [153, 94], [111, 94]]), ['0', '1', '3'], { light: 1, rim: 1, core: 3, cut: '0' });
  c.rect(118, 60, 28, 1, '0');
  c.rect(0, 92, W, H - 92, '0');
  return c;
}

/** paper cup from the canteen */
function cup(c: PixelCanvas, x: number, y: number, lit: boolean): void {
  const [side, face, edge] = lit ? ['5', '6', 'd'] : ['3', '4', '5'];
  c.fill(oval(x + 4, y + 11, 6, 1.6), 'a');
  c.rect(x - 1, y, 10, 2, '0').rect(x, y, 8, 1, edge).rect(x, y + 1, 8, 1, 'a');
  c.fill(poly([[x, y + 2], [x + 8, y + 2], [x + 7, y + 11], [x + 1, y + 11]]), face).rect(x, y + 2, 2, 8, side).rect(x, y + 5, 8, 3, 'P').rect(x, y + 5, 2, 3, 'p');
  c.rect(x + 1, y + 11, 6, 1, '0');
}

function table(interview: boolean): PixelCanvas {
  const f = new PixelCanvas(W, H);
  // the top runs away from us, the lamp lights the middle of it
  const top = poly([[34, 90], [306, 90], [344, 121], [0, 121]]);
  f.fill(poly([[33, 89], [307, 89], [345, 121], [0, 121]]), '0').fill(top, 'a');
  for (let k = 0; k < 7; k++) {
    const y = 92 + k * 3 + (k > 3 ? k - 3 : 0);
    f.tint(only(top, (_, py) => py === y), { a: '0' });
    for (let i = 0; i < 9; i++) f.tint(poly([[scatter(i, k + 31, W), y + 1], [scatter(i, k + 31, W) + 26, y + 1], [scatter(i, k + 31, W) + 26, y + 2], [scatter(i, k + 31, W), y + 2]]), { a: '1' });
  }
  f.tint(only(oval(180, 104, 128, 19), (x, y) => top.has(x, y)), { a: 'b', 0: 'a', 1: 'a' });
  f.tint(only(oval(182, 104, 84, 13), (x, y) => top.has(x, y)), { b: 'c', a: 'b' });
  f.tint(only(oval(184, 103, 42, 8), (x, y) => top.has(x, y)), { c: 'd', b: 'c' });
  f.rect(0, 121, 345, 5, '0').rect(0, 121, 345, 1, 'c').rect(0, 122, 345, 3, 'a').rect(120, 121, 110, 1, 'd');
  f.rect(0, 126, W, H - 126, '0');
  for (let x = 12; x < 340; x += 36) f.rect(x, 127, 30, 17, '1').rect(x, 127, 30, 1, '2');

  // lamp: heavy foot, two arms, shade towards him
  f.fill(oval(212, 105, 15, 3), 'a').form(oval(212, 102, 11, 3.4), ['0', '1', '4'], { light: -1, cut: '0' });
  f.line(213, 100, 220, 72, '0', 3).line(214, 100, 221, 72, '4').line(219, 72, 198, 54, '0', 4).line(219, 72, 198, 55, '4', 2).fill(oval(220, 72, 2.6, 2.6), '0').px(219, 71, '5');
  f.form(poly([[190, 47], [199, 50], [203, 62], [174, 66], [180, 53]]), ['p', 'P', '+'], { light: -1, rim: 1, core: 3, cut: '0' });
  f.rect(173, 65, 32, 2, '0').rect(175, 65, 28, 2, '6').rect(181, 67, 16, 1, '6').rect(184, 68, 10, 1, 'd');

  // what a long evening leaves on a table
  cup(f, 68, 93, false);
  cup(f, 84, 98, true);
  cup(f, 100, 91, true);
  f.fill(oval(53, 112, 11, 2), '0').art(43, 105, ['....0000000.....', '..00444555500...', '.0444PP5555560..', '0a444PP55555660.', '0a444PP5555566d.', '.0344PP555556d0.', '..003444555500..', '....0000000.....']);
  f.rect(34, 113, 9, 1, '0').rect(30, 114, 8, 1, '0');
  // folded paper: their colours on the front page
  f.fill(poly([[104, 108], [134, 107], [138, 118], [102, 119]]), '0').fill(poly([[105, 108], [133, 108], [136, 117], [104, 118]]), '6').fill(poly([[108, 110], [119, 110], [119, 115], [107, 115]]), 'Q').rect(111, 111, 4, 4, 'T').rect(122, 110, 9, 1, '3').rect(122, 112, 10, 1, '4').rect(122, 114, 8, 1, '4').rect(108, 116, 22, 1, '4');
  // the recorder, red light on
  if (interview) f.fill(poly([[158, 107], [177, 106], [180, 116], [157, 117]]), 'b').fill(poly([[158, 106], [176, 105], [179, 114], [158, 115]]), '0').fill(poly([[159, 107], [175, 106], [177, 113], [159, 114]]), '2').rect(161, 108, 9, 4, '5').rect(162, 109, 5, 1, '1').rect(172, 107, 2, 2, 'r').rect(172, 111, 3, 1, '4').line(158, 105, 152, 101, '4');
  // sugar, a crushed note
  f.rect(146, 96, 6, 3, '6').rect(146, 98, 6, 1, '5').rect(155, 98, 5, 3, '6').rect(155, 100, 5, 1, '5').art(94, 114, ['.565.', '66566', '56655', '.555.']);
  return f;
}

/** curls all round, a two-day beard */
function curlyHead(f: PixelCanvas): void {
  for (let k = 0; k < 26; k++) {
    const [x, y] = [270 + scatter(k, 91, 13), 72 + scatter(k, 92, 7)];
    if (f.at(x, y) === 'o' || f.at(x, y) === 'O') f.px(x, y, 'n');
  }
  const curls: ReadonlyArray<readonly [number, number, number]> = [[297, 72, 5], [301, 64, 5], [292, 75, 4], [299, 56, 5], [293, 50, 5], [285, 47, 5], [276, 49, 5], [271, 54, 4]];
  f.form(join(oval(288, 60, 12, 12), oval(279, 53, 8, 5), ...curls.map(([x, y, r]) => oval(x, y, r, r))), ['0', 'a', 'a'], { rim: 0, core: 2, cut: '0' });
  // every curl: a hook of light towards the lamp, the dark it throws behind it
  for (const [x, y] of [[270, 51], [275, 46], [282, 43], [289, 46], [295, 50], [277, 53], [284, 51], [290, 55], [297, 57], [285, 59], [291, 64], [298, 65], [288, 70], [294, 71]]) f.art(x, y, ['.xx.', 'x..x', 'x..0', '..00'], { inks: { x: x < 285 ? 'c' : 'b' } });
}

/** cropped hair combed over to the side, a stud in the ear */
function pixieHead(f: PixelCanvas): void {
  const hair = join(oval(287, 58, 14, 13), oval(279, 52, 11, 7), oval(293, 66, 8, 9), poly([[290, 72], [301, 68], [299, 78], [292, 81]]), poly([[270, 50], [282, 48], [277, 60], [268, 62]]));
  f.form(only(hair, (x, y) => x > 279 || y < 61), ['0', 'b', 'c'], { rim: 1, core: 4, cut: '0' });
  for (const [ax, ay, bx, by, ink] of [[284, 47, 270, 57, 'c'], [288, 47, 273, 60, 'c'], [292, 48, 279, 59, 'c'], [296, 51, 286, 62, 'a'], [299, 56, 291, 70, 'a'], [300, 62, 294, 76, '0']] as const) f.line(ax, ay, bx, by, ink);
  f.line(282, 47, 271, 54, 'd');
}

/** bald on top, short grey hair from ear to ear round the back */
function baldHead(f: PixelCanvas): void {
  f.form(join(oval(287, 60, 14, 14), oval(281, 57, 11, 10)), HAND, { rim: 1, core: 5, cut: '0' });
  f.fill(poly([[270, 60], [284, 60], [286, 74], [272, 72]]), 'o').line(269, 55, 270, 60, 'O').fill(oval(281, 50.5, 5, 1.6), 'O').rect(279, 50, 4, 1, '6').rect(270, 63, 2, 2, '0').rect(269, 60, 4, 1, 'n');
  const fringe = only(join(oval(290, 64, 12, 13), oval(295, 72, 6, 7)), (x, y) => x > 285 && y > 62 - (x - 285) * 0.25);
  f.form(fringe, ['2', '3', '4'], { light: -1, rim: 2, core: 4 });
  for (const [x, y] of [[287, 65], [290, 63], [293, 66], [289, 70], [292, 73], [296, 70], [298, 65]]) f.rect(x, y, 1, 3, x < 293 ? '5' : '4');
}

const HEADS = [curlyHead, pixieHead, baldHead] as const;
/** shirt collar, trench collar, roll-neck: shade, base, the edge in the light */
const COLLARS: ReadonlyArray<Material> = [['3', '5', '6'], ['a', 'c', 'd'], ['1', '3', '4']];

/** the reporter from behind, pad on the edge of the table: the same three who write on the phone */
function reporter(f: PixelCanvas, who: number): void {
  const coat: Material = ['0', '2', 'b'];
  // pad and the hand that keeps it still
  f.fill(poly([[204, 106], [231, 103], [240, 116], [209, 120]]), '0').fill(poly([[206, 107], [230, 104], [238, 115], [210, 118]]), '6').line(206, 107, 229, 104, '3').line(206, 106, 229, 103, 'd');
  for (let k = 0; k < 4; k++) f.line(209 + k, 109 + k * 2, 222 + k * 2 + scatter(k, 5, 5), 107 + k * 2, k === 3 ? '4' : '3');
  f.form(join(capsule(262, 140, 8, 236, 128, 6), capsule(236, 128, 6, 222, 121, 4.4)), coat, { rim: 1, core: 3, cut: '0' });
  f.form(join(oval(217, 118, 4.6, 3.4), capsule(214, 116, 1.4, 211, 113, 1.2)), HAND, { cut: '0' });
  // body, cropped by the frame
  f.form(poly([[252, 104], [264, 92], [282, 87], [300, 88], [318, 95], [332, 110], [338, H], [246, H]]), coat, { rim: 2, core: 9, cut: '0' });
  f.line(289, 96, 291, H - 1, '0').line(322, 118, 326, H - 1, '0').line(262, 120, 259, H - 1, '0');
  f.tint(poly([[252, 104], [264, 92], [268, 92], [258, 108], [254, H], [246, H]]), { b: 'c' });
  // neck and collar
  f.form(poly([[277, 76], [293, 76], [296, 92], [274, 92]]), HAND, { rim: 2, core: 5 });
  f.form(poly([[268, 90], [276, 85], [285, 92], [297, 85], [304, 91], [298, 97], [274, 97]]), COLLARS[who], { rim: 1, core: 3, cut: '0' });
  // face in lost profile, then the hair over it
  f.form(join(oval(281, 65, 12, 13), poly([[269, 60], [272, 77], [282, 80], [290, 74]]), poly([[270, 65], [267, 69], [271, 71]])), HAND, { rim: 2, core: 4, cut: '0' });
  f.fill(oval(271.5, 74, 2.4, 1.2), 'n').rect(270, 63, 2, 2, '0').rect(269, 60, 4, 1, 'n');
  HEADS[who](f);
  f.form(oval(283, 68, 2.6, 3.6), HAND, { rim: 1, core: 1 }).rect(283, 67, 1, 3, 'n').px(282, 72, who === 1 ? '6' : 'n');
  // writing arm
  f.form(join(capsule(322, 118, 8, 296, 134, 7), capsule(296, 134, 7, 252, 116, 4.6)), coat, { rim: 1, core: 3, cut: '0' });
  f.rect(247, 111, 4, 9, '6').rect(247, 118, 4, 2, '4');
  f.tint(poly([[262, 99], [345, 99], [345, H], [262, H]]), { b: '3', c: '3' });
  f.form(join(oval(242, 113, 4.8, 3.8), capsule(239, 110, 1.6, 236, 113, 1.4)), HAND, { cut: '0' });
  f.line(244, 101, 234, 114, '0', 2).line(244, 101, 235, 113, 'r');
}

/** nobody else here: his phone lights up on the table, an old team photo stands by the lamp, the other chair is empty */
function alone(f: PixelCanvas): void {
  // the phone lies in front of him, its screen is the one cold light in the room
  f.tint(only(oval(153, 107, 17, 6), (_, y) => y > 92 && y < 120), { d: '5', c: '4', b: '3' });
  f.fill(poly([[146, 97], [159, 96], [166, 116], [148, 117]]), '0').rect(149, 117, 17, 1, 'a');
  f.fill(poly([[148, 99], [157, 98], [163, 114], [150, 115]]), '4').fill(poly([[148, 99], [157, 98], [158, 100], [148, 101]]), '5');
  // two bubbles from him, one of ours in the club colour
  f.rect(150, 102, 6, 2, '6').rect(150, 105, 8, 2, '6').rect(150, 109, 3, 1, '6').rect(155, 111, 6, 2, 'P');
  // the photo: two rows of players in our shirt
  f.fill(oval(264, 105, 20, 2.6), 'a').fill(poly([[243, 78], [283, 78], [285, 105], [241, 105]]), '0').fill(poly([[245, 80], [281, 80], [283, 103], [243, 103]]), 'b').rect(245, 80, 36, 1, 'd').line(244, 81, 243, 102, 'c');
  f.rect(247, 83, 32, 17, '2').rect(247, 83, 32, 4, '3').rect(247, 96, 32, 4, 'G');
  for (const [y, n, x0] of [[85, 6, 249], [90, 5, 251]] as const)
    for (let k = 0; k < n; k++) {
      const x = x0 + k * 5;
      f.rect(x, y, 2, 2, k % 3 ? 'o' : 'n').rect(x, y - 1, 2, 1, k % 2 ? '0' : 'a').rect(x - 1, y + 2, 4, 4, 'P').px(x, y + 3, 'S').px(x + 1, y + 3, 'S').rect(x + 2, y + 2, 1, 4, 'p');
      if (y > 88) f.rect(x - 1, y + 6, 4, 2, '1').px(x - 1, y + 8, 'o').px(x + 2, y + 8, 'o');
    }
  f.line(276, 84, 266, 99, '4');
  // the chair the reporters sat on tonight, pushed back at an angle: slats, one edge in the light
  f.fill(poly([[305, 106], [311, 84], [345, 78], [352, 82], [348, H], [340, H], [340, 124], [311, 128], [310, H], [302, H]]), '0');
  f.fill(poly([[307, 107], [312, 86], [315, 86], [310, H], [304, H]]), 'b').fill(poly([[343, 81], [349, 83], [346, H], [342, H]]), '2').line(307, 107, 312, 86, 'c').line(306, 108, 304, H - 1, 'c');
  for (const y of [90, 100, 110]) f.fill(poly([[314, y], [343, y - 5], [343, y], [313, y + 5]]), '2').line(314, y, 342, y - 5, 'b');
  f.fill(poly([[306, 128], [342, 122], [346, 127], [304, 134]]), '3').line(306, 128, 342, 122, 'c').fill(poly([[304, 134], [346, 127], [346, 130], [304, 137]]), '1');
}

function paint(who?: number): SceneLayer[] {
  const front = table(who !== undefined);
  if (who === undefined) alone(front);
  else reporter(front, who);
  // steam that is no longer there: only dust in the light
  const dust = new PixelCanvas(W, H);
  for (let i = 0; i < 16; i++) dust.px(158 + scatter(i, 61, 48), 70 + scatter(i, 62, 18), i % 3 ? 'd' : '6');
  const led = new PixelCanvas(W, H);
  // the light of the recorder, or the message that just went out
  if (who === undefined) led.rect(155, 111, 6, 2, '+');
  else led.rect(171, 106, 4, 4, 'r');
  return [
    { plane: 'back', canvas: room() },
    { plane: 'front', canvas: front },
    { plane: 'front', canvas: dust, motion: 'hero-pixel-twinkle-slow' },
    { plane: 'front', canvas: led, motion: 'hero-pixel-twinkle' },
  ];
}

const PALETTE = {
  0: '#080a13', 1: '#121829', 2: '#1e283e', 3: '#33435f', 4: '#5f7391', 5: '#b3b9b4', 6: '#f8efd2',
  a: '#33242a', b: '#5f4034', c: '#99683e', d: '#eebf6a', r: '#e0483c', G: '#2f6b50',
  n: '#7a4a3c', o: '#c08a66', O: '#eebf6a',
} as const;

/** One interview per reporter, in the order of the phone's press portraits */
export const PRESS_NIGHT: readonly SceneArt[] = HEADS.map((_, who) => ({ palette: PALETTE, paint: () => paint(who) }));
/** the same desk, later: he writes to somebody he used to train */
export const PRESS_NIGHT_ALONE: SceneArt = { palette: PALETTE, paint: () => paint() };
