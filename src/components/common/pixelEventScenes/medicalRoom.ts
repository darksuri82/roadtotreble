import {
  HEAD_BOWED,
  HEAD_FRONT,
  HEAD_SIDE,
  SKIN,
  SUBJECT_HANDS,
  SUBJECT_INKS,
  SUBJECT_SHIRT,
  SUBJECT_SHORTS,
  SUBJECT_SKIN,
} from './figures';
import { box, capsule, join, oval, PixelCanvas, poly } from './pixelCanvas';
import { scatter } from './sceneTypes';
import type { SceneArt, SceneLayer } from './sceneTypes';

/** Treatment room: ice on the knee, the physio's hands, a scan on the light box, the doctor reading the chart. */
const W = 360;
const H = 144;
const CUT = { cut: '0' } as const;

/** 48x52: leaning over the bed, both hands down at (13, 46) and (27, 46) */
function physio(): PixelCanvas {
  const f = new PixelCanvas(48, 52);
  f.form(poly([[10, 22], [15, 17.5], [21, 16], [27, 16], [33, 17.5], [38, 22], [37, 34], [35, 52], [13, 52], [11, 34]]), ['3', '4', '5'], { rim: 2, core: 4 });
  f.line(20, 16, 23, 21, '0').line(28, 16, 25, 21, '0').rect(23, 21, 2, 6, '3').rect(30, 25, 4, 3, '6').rect(31, 26, 2, 1, 'P');
  f.art(17, 3, HEAD_BOWED);
  const fore = { cut: '0', rim: 1, core: 1 } as const;
  f.form(join(capsule(11, 27, 2.8, 9, 36, 2.5), capsule(9, 36, 2.5, 15, 46, 1.9)), SKIN, fore);
  f.form(join(capsule(37, 27, 2.8, 38, 36, 2.5), capsule(38, 36, 2.5, 29, 46, 1.9)), SKIN, fore);
  f.form(capsule(11.5, 22.5, 3.8, 9.6, 30, 3.3), ['3', '4', '5'], CUT);
  f.form(capsule(36.5, 22.5, 3.8, 38, 30, 3.3), ['3', '4', '5'], CUT);
  return f;
}

/** 40x68: white coat, chart held in both hands, side view facing right */
function doctor(): PixelCanvas {
  const f = new PixelCanvas(42, 70);
  f.form(capsule(15, 48, 4, 14.5, 62, 2.8), ['0', '2', '3']).form(capsule(20, 48, 4, 21, 62, 2.8), ['0', '2', '3'], CUT);
  f.rect(11, 64, 8, 3, '0').rect(18, 64, 8, 3, '0');
  f.form(poly([[10, 20], [13, 17], [21, 16.5], [25, 20], [25.5, 30], [26, 54], [9, 54], [8.5, 32]]), ['7', '6', '6'], { rim: 2, core: 5 });
  f.fill(poly([[19, 17], [23.5, 18.5], [25, 25], [23.5, 30]]), '4').rect(22, 31, 1, 22, '7').rect(13, 42, 7, 1, '7').rect(13, 43, 1, 5, '7');
  f.art(10, 2, HEAD_SIDE);
  f.rect(27, 20, 14, 18, '0').rect(28, 21, 12, 16, 'Y').rect(29, 23, 10, 13, '6').rect(32, 19, 4, 3, '8').rect(33, 19, 2, 1, '7');
  f.rect(31, 25, 6, 1, '8').rect(31, 27, 7, 1, '8').rect(31, 29, 5, 1, 'R').rect(31, 31, 7, 1, '8');
  f.form(join(capsule(14, 22, 3.5, 17, 33, 3), capsule(17, 33, 3, 28, 34, 2.4)), ['7', '6', '6'], { cut: '0', rim: 1, core: 2 });
  f.form(oval(31, 34, 2.8, 2.4), SKIN, CUT);
  return f;
}

/** a man on the couch with ice strapped to his knee, the physio over him */
function treatmentBed(c: PixelCanvas) {
  // bed
  c.fill(oval(74, 114, 66, 3.4), '0');
  for (const x of [20, 124]) c.rect(x, 94, 4, 17, '8').rect(x, 94, 1, 17, '7').fill(oval(x + 2, 112, 3, 3), '0').rect(x + 1, 111, 2, 2, '8');
  c.rect(20, 104, 108, 2, '8').rect(20, 104, 108, 1, '7');
  c.rect(34, 98, 20, 6, '6').rect(34, 100, 20, 1, '7').rect(34, 102, 20, 1, '7').rect(60, 97, 26, 7, '4').rect(60, 97, 26, 1, '5');
  // physio stands behind it
  const p = physio();
  c.blit(p, 80, 34, { inks: { H: 'n', h: 'Y' } });
  // mattress
  c.rect(10, 87, 126, 8, '0').rect(11, 87, 124, 6, '5').rect(11, 87, 124, 1, '6').rect(11, 92, 124, 2, '4');
  c.fill(poly([[40, 87], [136, 87], [136, 98], [120, 97], [104, 99], [84, 97], [66, 99], [44, 96]]), '7').rect(40, 87, 96, 1, '6');
  for (const [x, h] of [[52, 8], [64, 10], [78, 8], [94, 10], [108, 9], [126, 9]]) c.rect(x, 89, 2, h - 2, '8').rect(x + 2, 88, 4, h - 2, '6');
  // pillow and player
  c.form(join(oval(20, 82, 9, 5), oval(27, 83, 9, 4.6)), ['7', '6', '6'], { cut: '0', rim: 1, core: 2 });
  c.form(join(capsule(66, 82, 4.4, 88, 76, 3.8), capsule(88, 76, 3.8, 108, 83, 2.8)), SUBJECT_SKIN, CUT);
  c.form(capsule(106, 82.4, 3.4, 120, 84.5, 2.4), SUBJECT_SHIRT, CUT).form(poly([[119, 78], [123, 78], [124, 87], [119, 87]]), ['8', '7', '6'], CUT);
  c.form(join(capsule(64, 83.5, 4.2, 92, 84.6, 3.2), capsule(92, 84.6, 3.2, 112, 85, 2.4)), SUBJECT_SKIN, CUT);
  c.form(capsule(110, 85, 3, 124, 85.4, 2.4), SUBJECT_SHIRT, CUT).form(poly([[123, 80], [127, 80], [128, 88], [123, 88]]), ['8', '7', '6'], CUT);
  c.form(poly([[56, 78], [66, 77], [76, 77], [77, 87], [56, 88]]), SUBJECT_SHORTS, CUT);
  c.form(poly([[34, 77], [40, 75], [58, 77], [59, 88], [36, 88]]), SUBJECT_SHIRT, { cut: '0', rim: 1, core: 3 });
  c.form(join(capsule(40, 80, 3, 50, 86, 2.6), capsule(50, 86, 2.6, 60, 82, 2)), SUBJECT_SKIN, CUT).form(oval(60.5, 81.8, 2.8, 2.4), SUBJECT_HANDS, CUT);
  c.form(capsule(39.5, 79.5, 3.4, 45, 83.5, 3), SUBJECT_SHIRT, CUT);
  // head lying back: face to the ceiling
  c.art(18, 70, [
    '.....oOO.....'.replace(/O/g, 'O'),
    '..HHoooooO...',
    '.HHHoo0ooOo..',
    'HHHHooooooo..',
    'HhHHnooooo0..',
    'HhHHnnooooo..',
    'HHHHHnooooon.',
    '.HHHHnnoonnnn',
    '..HHHHnnnnnnn',
    '...HHH.nnnnn.',
  ], { inks: SUBJECT_INKS });
  // ice pack, strapped on
  c.form(oval(91, 75, 8.5, 5), ['a', '9', '6'], { cut: '0', rim: 2, core: 2 }).rect(86, 74, 3, 2, '6').rect(92, 76, 3, 1, 'a').rect(89, 70, 3, 10, '7');
  // the physio's hands go over the ice
  c.form(oval(83, 77, 2.8, 2.6), SKIN, CUT).form(oval(101, 78, 2.8, 2.6), SKIN, CUT);
}

/** steel tub of ice water, three men in up to the chest */
function iceBath(c: PixelCanvas) {
  c.fill(oval(74, 114, 70, 3.4), '0');
  const heads = [
    [24, 54, { H: '0', h: '2' }],
    [66, 51, { H: 'n', h: 'Y' }],
    [107, 54, { H: '2', h: '8', o: 'n', O: 'o' }],
  ] as const;
  for (const [x, y, inks] of heads) {
    const f = new PixelCanvas(34, 34);
    f.form(poly([[3, 20], [9, 16], [15, 14.5], [19, 14.5], [25, 16], [31, 20], [33, 34], [1, 34]]), SKIN, { rim: 2, core: 4 });
    f.line(9, 24, 15, 25, 'n').line(19, 25, 25, 24, 'n');
    f.art(10, 0, HEAD_FRONT);
    c.blit(f, x - 3, y, { inks });
  }
  // water with ice in it, then the near wall of the tub
  c.rect(10, 78, 128, 8, 'a').rect(10, 78, 128, 1, '9');
  for (let i = 0; i < 17; i++) {
    const x = 13 + scatter(i, 51, 116);
    const y = 77 + scatter(i, 52, 5);
    c.rect(x, y, 6, 4, '9').rect(x, y, 5, 3, '6').rect(x + 5, y + 1, 1, 3, 'a');
  }
  c.rect(6, 84, 136, 5, '0').rect(7, 85, 134, 3, '7').rect(7, 85, 134, 1, '6');
  c.fill(poly([[9, 89], [139, 89], [134, 112], [14, 112]]), '8').rect(14, 111, 120, 2, '0');
  for (const x of [38, 72, 106]) c.rect(x, 89, 2, 22, '3').rect(x + 2, 89, 1, 22, '7');
  c.rect(16, 92, 12, 1, '7').rect(116, 104, 14, 1, '3');
  // towels over the rim, the wet footprints of the one who got out
  c.rect(122, 84, 15, 17, '0').rect(123, 84, 13, 16, '6').rect(123, 95, 13, 2, 'P').rect(123, 84, 2, 16, '7');
  for (const [x, y] of [[146, 112], [154, 116], [150, 122]]) c.rect(x, y, 5, 2, '4').rect(x + 6, y, 1, 1, '4');
}

function paint(bath: boolean): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  c.rect(0, 0, W, H, '2').rect(0, 0, W, 9, '0').rect(0, 9, W, 1, '3');
  // ceiling panels
  for (let x = 14; x < W; x += 60) c.rect(x, 2, 44, 5, '1').rect(x, 6, 44, 1, '2');
  // plain wall with panel seams, tiles only below the rail
  for (let x = 38; x < W; x += 40) c.rect(x, 10, 1, 64, '1');
  c.rect(0, 74, W, 22, '1').rect(0, 73, W, 2, '3').rect(0, 94, W, 2, '0');
  for (let x = 6; x < W; x += 12) c.rect(x, 76, 1, 18, '0');
  c.rect(0, 85, W, 1, '0');
  // lamp above the bed, hung on two rods
  c.rect(58, 9, 1, 22, '3').rect(110, 9, 1, 22, '3');
  c.rect(48, 31, 74, 5, '8').rect(50, 34, 70, 3, '6').rect(48, 31, 74, 1, '7');
  c.tint(poly([[46, 37], [124, 37], [148, 96], [8, 96]]), { 1: '2', 2: '3' });
  c.tint(poly([[62, 37], [108, 37], [122, 68], [44, 68]]), { 3: '4', 2: '3' });
  // clinic sign: white cross on teal
  c.rect(10, 34, 24, 24, '0').rect(11, 35, 22, 22, '4').rect(11, 35, 22, 1, '5').rect(19, 38, 6, 16, '6').rect(14, 43, 16, 6, '6');
  // shelf with bottles and bandage rolls
  c.rect(113, 54, 28, 2, '7').rect(113, 56, 28, 1, '0');
  c.rect(115, 47, 5, 7, 'Y').rect(116, 45, 3, 2, '6').rect(115, 49, 5, 2, '6').rect(122, 44, 5, 10, '9').rect(123, 42, 3, 2, '6').rect(123, 48, 3, 2, '6');
  c.fill(oval(133, 51, 3.4, 3.4), '6').rect(132, 50, 2, 2, '8').fill(oval(138, 51, 2.6, 3.4), '7').rect(137, 50, 1, 2, '8').fill(oval(135, 45.5, 3.2, 3), '6').rect(134, 45, 2, 1, '8');

  // curtain behind the manager
  c.rect(142, 16, 76, 2, '8').rect(142, 16, 76, 1, '7');
  c.rect(144, 18, 72, 76, '3');
  for (let i = 0; i < 9; i++) {
    const x = 144 + i * 8;
    c.rect(x, 18, 2, 76, '4').rect(x + 5, 18, 3, 76, '2').rect(x + 1, 90 - scatter(i, 4, 14), 1, 5, '5');
  }
  c.rect(144, 92, 72, 2, '1');

  // floor
  c.rect(0, 96, W, H - 96, '1').rect(0, 96, W, 1, '3');
  for (let i = -7; i <= 7; i++) c.line(180 + i * 28, 97, 180 + i * 50, H - 1, '2');
  for (const y of [103, 113, 128]) c.rect(0, y, W, 1, '2');
  c.tint(oval(76, 113, 82, 11), { 1: '2', 2: '3' });
  c.tint(oval(268, 113, 60, 9), { 1: '2', 2: '3' });

  // light box with the knee
  c.rect(228, 30, 44, 42, '0').rect(229, 31, 42, 40, '8').rect(231, 33, 38, 36, 'a').rect(229, 31, 42, 1, '7');
  c.fill(poly([[236, 33], [264, 33], [261, 50], [263, 69], [238, 69], [240, 50]]), '4');
  c.art(243, 33, [
    '...96669......',
    '...96669......',
    '...96669......',
    '...96669......',
    '...96669......',
    '...96669......',
    '...966669.....',
    '..9666669.....',
    '..96666669....',
    '.966666669....',
    '.9666666669...',
    '.9666966669...',
    '.966696669.9..',
    '..999.9999669.',
    '.........9669.',
    '..99999999999.',
    '.9666666669...',
    '.9666666669...',
    '..966666969...',
    '..9666669969..',
    '...966669969..',
    '...96669.969..',
    '...96669.969..',
    '...96669.969..',
    '...96669.969..',
    '...96669.969..',
    '...96669.969..',
    '...96669.969..',
    '...96669.969..',
    '...96669.969..',
    '...96669.99...',
    '...96669.99...',
    '...96669.99...',
    '...96669.99...',
    '...96669.99...',
    '...96669.99...',
  ]);
  c.rect(255, 45, 7, 1, 'R').rect(255, 45, 1, 5, 'R').rect(261, 45, 1, 5, 'R').rect(255, 50, 7, 1, 'R');
  c.tint(box(222, 72, 56, 4), { 3: '4' });

  // exercise bike
  c.fill(oval(324, 110, 22, 3), '0');
  c.fill(oval(335, 98, 11.5, 11.5), '0').fill(oval(335, 98, 10.4, 10.4), '8').fill(oval(335, 98, 8, 8), '2').fill(oval(335, 98, 2.4, 2.4), '7');
  c.line(335, 98, 317, 98, '7', 2).line(317, 98, 313, 76, '7', 2).line(335, 97, 340, 70, '8', 3).line(317, 88, 337, 82, 'P', 3);
  c.rect(305, 73, 16, 4, '0').rect(306, 73, 14, 1, '8').rect(332, 66, 12, 2, '0').rect(330, 66, 3, 5, '0').rect(337, 61, 9, 6, '0').rect(338, 62, 7, 4, '9');
  c.rect(309, 108, 14, 2, '8').rect(328, 109, 18, 2, '8').line(324, 98, 327, 104, '0', 2).rect(325, 104, 6, 2, '0');
  // rehab plan on the wall
  c.rect(304, 32, 44, 26, '0').rect(305, 33, 42, 24, '6').rect(305, 33, 42, 4, 'P').rect(309, 34, 14, 1, 'S');
  for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) c.rect(308 + i * 6, 40 + r * 5, 4, 3, (r + i) % 4 === 2 ? '8' : '4');

  // doctor
  c.fill(oval(290, 112, 13, 2.6), '0');
  c.blit(doctor(), 272, 45, { flip: true, inks: { H: '8', h: '7' } });

  if (bath) iceBath(c);
  else treatmentBed(c);

  // trolley with the ice bucket
  c.fill(oval(238, 113, 17, 2.4), '0');
  c.rect(224, 88, 28, 2, '7').rect(224, 90, 28, 1, '0').rect(226, 90, 2, 21, '8').rect(248, 90, 2, 21, '8').rect(226, 103, 24, 2, '8').rect(226, 110, 3, 3, '0').rect(247, 110, 3, 3, '0');
  c.fill(poly([[227, 78], [241, 78], [239, 88], [229, 88]]), '8').fill(poly([[227, 78], [232, 78], [231, 88], [229, 88]]), '7').rect(228, 76, 4, 3, '6').rect(233, 75, 4, 4, '9').rect(237, 76, 3, 3, '6');
  c.rect(243, 80, 5, 8, 'Y').rect(244, 78, 3, 2, '6').rect(243, 83, 5, 2, '6').rect(230, 97, 14, 6, '6').rect(230, 99, 14, 1, '7');
  for (let i = 0; i < 8; i++) c.rect(150 + scatter(i, 2, 60), 100 + scatter(i, 3, 34), 3, 1, '2');
  return [{ plane: 'back', canvas: c }];
}

const PALETTE = {
  0: '#081017', 1: '#0f1e28', 2: '#17303b', 3: '#23474f', 4: '#3a6c70', 5: '#72aaa6', 6: '#dfeee8', 7: '#a5bfc2', 8: '#5a737e',
  9: '#6cc3dd', a: '#1c4a66', R: '#d0545a', Y: '#dca955',
  n: '#8a5745', o: '#c98f6e', O: '#ecbd97', H: '#081017', h: '#23474f',
  // the patient when no player is named
  u: '#8a5745', v: '#c98f6e', W: '#ecbd97', x: '#081017', z: '#23474f',
} as const;

export const MEDICAL_ROOM: SceneArt = { palette: PALETTE, paint: () => paint(false) };
export const MEDICAL_ICE_BATH: SceneArt = { palette: PALETTE, paint: () => paint(true) };
