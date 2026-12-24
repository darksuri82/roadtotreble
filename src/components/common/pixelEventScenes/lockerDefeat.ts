import { leaningOnWall, seatedElbowsOnKnees, shirtNumber, SHORTS, SUBJECT_HANDS, SUBJECT_INKS } from './figures';
import type { KitInks } from './figures';
import { oval, PixelCanvas, poly } from './pixelCanvas';
import { scatter } from './sceneTypes';
import type { SceneArt, SceneLayer } from './sceneTypes';

/** After a defeat: nobody has changed, shirts back on the hooks, tape and bottles left on the floor. */
const W = 360;
const H = 144;

function jersey(c: PixelCanvas, x: number, y: number, digit: string) {
  c.art(x, y, [
    '..........44..........',
    '.........4..4.........',
    '......444444444.......',
    '...PPPPP.sss.PPPPp....',
    '..PPPPPPPsssPPPPPpp...',
    '.PPPPPPPPPPPPPPPPppp..',
    'SSPPPPPPPPPPPPPPpppss.',
    '.SSPPPPPPPPPPPPPpppss.',
    '...pPPPPPPPPPPPPppp...',
    '...pPPPPPPPPPPPPppp...',
    '...pPPPPPPPPPPPPppp...',
    '...pPPPPPPPPPPPPppp...',
    '...pPPPPPPPPPPPPppp...',
    '...pPPPPPPPPPPPPppp...',
    '...pPPPPPPPPPPPpppp...',
    '...pPPpPPPPPPPPpppp...',
    '...pPPpPPPPPpPPpppp...',
    '...pPPpPPPPPpPpppp....',
    '....ppPpppPPppppp.....',
  ]);
  shirtNumber(c, x + 10, y + 8, digit, 'N');
}

function stall(c: PixelCanvas, x: number, digit: string, salt: number) {
  c.rect(x, 12, 37, 84, '0').rect(x, 12, 3, 84, '3').rect(x, 12, 1, 84, '4').rect(x + 34, 12, 3, 84, '2').rect(x, 10, 37, 2, '4');
  // closed top cupboard with vents
  c.rect(x + 3, 12, 31, 13, '2').frame(x + 4, 13, 29, 11, '1');
  for (let k = 0; k < 3; k++) c.rect(x + 9, 16 + k * 2, 18, 1, '1');
  c.rect(x + 3, 26, 31, 9, '2').rect(x + 3, 35, 31, 2, '4').rect(x + 3, 37, 31, 1, '1');
  c.rect(x + 11, 29, 15, 4, '5').rect(x + 13, 30, 8, 1, '0');
  c.rect(x + 3, 46, 31, 2, '3').rect(x + 3, 46, 31, 1, '4').rect(x + 3, 48, 31, 48, '1').rect(x + 3, 48, 31, 3, '0').rect(x + 3, 48, 2, 48, '0');
  if (salt % 3 === 0) c.art(x + 7, 41, ['.66667.', '6666677', '5555566', '6666677', '5555555']);
  else if (salt % 3 === 1) c.rect(x + 7, 40, 5, 6, '5').rect(x + 8, 39, 3, 1, '7').rect(x + 16, 42, 13, 4, '8').rect(x + 16, 42, 13, 1, '9');
  else c.rect(x + 8, 43, 9, 3, '9').rect(x + 8, 43, 7, 1, 'a').rect(x + 21, 42, 8, 4, 'p').rect(x + 21, 42, 6, 1, 'P');
  if (digit) jersey(c, x + 7, 48, digit);
  else c.rect(x + 5, 51, 29, 45, '2').rect(x + 5, 51, 2, 45, '1').rect(x + 24, 48, 1, 5, '5').rect(x + 23, 53, 3, 1, '5');
}

function bottle(c: PixelCanvas, x: number, y: number, down: boolean) {
  if (down) c.art(x, y, ['.66666.6.', '677777556', '655555556', '.00000.0.']);
  else c.art(x, y, ['.PP..', '.66..', '6776.', '6756.', '6656.', '6756.', '6656.', '6555.', '0000.']);
}

function paint(): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  c.rect(0, 0, W, H, '1').rect(0, 0, W, 10, '0');
  // pipes under the ceiling
  c.rect(0, 3, W, 2, '2').rect(0, 3, W, 1, '3').rect(0, 7, W, 1, '2');
  for (const x of [32, 121, 238, 330]) c.rect(x, 2, 4, 4, '3');
  const stalls: Array<[number, string]> = [[4, ''], [41, '4'], [78, '8'], [245, '5'], [282, '9'], [319, '3']];
  stalls.forEach(([x, digit], i) => stall(c, x, digit, i));
  // middle wall: the board nobody wants to look at
  c.rect(118, 10, 124, 86, '2').rect(118, 10, 124, 2, '3').rect(150, 15, 60, 11, '1').frame(150, 15, 60, 11, '3').rect(154, 18, 52, 1, '0').rect(154, 21, 52, 1, '0').rect(118, 84, 124, 12, '1').rect(118, 83, 124, 1, '3');
  c.rect(128, 32, 104, 46, '0').rect(129, 33, 102, 44, '5').rect(131, 35, 98, 40, '3').rect(131, 35, 98, 2, '2');
  c.frame(135, 39, 90, 32, '4').rect(180, 39, 1, 32, '4');
  for (const [x, y, k] of [[140, 53, 'P'], [148, 43, 'P'], [148, 62, 'P'], [162, 50, 'P'], [205, 44, '6'], [214, 58, '6'], [198, 64, '6']] as const) c.rect(x, y, 4, 4, k).rect(x + 1, y + 4, 4, 1, '1');
  c.line(203, 48, 176, 58, '6').line(176, 59, 150, 56, '6').line(204, 50, 190, 62, '4', 2);
  c.rect(131, 77, 98, 2, '4').rect(204, 76, 10, 2, '7');
  // tubes: the left one works, the right one is dying
  for (const x of [58, 107, 256, 305]) c.rect(x, 5, 1, 26, '0');
  c.rect(52, 31, 62, 4, '3').rect(54, 33, 58, 3, '7').rect(52, 31, 62, 1, '4');
  c.rect(250, 31, 62, 4, '3').rect(252, 33, 58, 3, '5').rect(250, 31, 62, 1, '4').rect(252, 34, 9, 1, '6').rect(303, 34, 7, 1, '6');
  c.tint(poly([[52, 36], [114, 36], [142, 96], [24, 96]]), { 0: '1', 1: '2', 2: '3', 3: '4' });
  c.tint(poly([[64, 36], [102, 36], [118, 64], [48, 64]]), { 4: '5' });
  // floor
  c.rect(0, 96, W, H - 96, '1');
  for (let i = -7; i <= 7; i++) c.line(180 + i * 28, 96, 180 + i * 52, H - 1, '0');
  for (const y of [100, 107, 117, 131]) c.rect(0, y, W, 1, '0');
  c.tint(oval(84, 112, 88, 18), { 1: '2', 0: '1' }).tint(oval(84, 112, 56, 11), { 2: '3', 1: '2' });
  c.tint(oval(282, 114, 60, 13), { 1: '2', 0: '1' });
  // bench along both sides
  for (const [x, w] of [[0, 118], [242, 118]]) {
    c.rect(x, 88, w, 5, '9').rect(x, 88, w, 1, 'a').rect(x, 92, w, 1, '8').rect(x, 93, w, 3, '0');
    for (let k = x + 8; k < x + w; k += 26) c.rect(k, 93, 4, 13, '3').rect(k, 93, 1, 13, '4').rect(k - 1, 106, 7, 1, '0');
  }
  c.tint(oval(282, 88, 80, 12), { a: '9' });

  const kit: KitInks = { shirt: ['p', 'P', '+'], shorts: SHORTS, socks: ['p', 'P', '+'], boot: '5', sole: '7' };
  const dim: KitInks = { shirt: ['p', 'P', 'P'], shorts: SHORTS, socks: ['p', 'P', 'P'], boot: '5', sole: '6' };
  const towel = ['5', '6', '7'] as const;
  for (const [x, y, rx] of [[24, 111, 15], [77, 115, 21], [265, 115, 21], [323, 115, 21]]) c.fill(oval(x, y, rx, 3), '0');
  c.blit(leaningOnWall(kit), 5, 47);
  shirtNumber(c, 23, 67, '6', 'N');
  // the one under the lamp is the player the talk is about
  c.blit(seatedElbowsOnKnees(kit, 'bowed', towel, SUBJECT_HANDS), 57, 57, { inks: SUBJECT_INKS });
  c.blit(seatedElbowsOnKnees(dim, 'towel', towel), 245, 57);
  c.blit(seatedElbowsOnKnees(dim, 'hands', towel), 303, 57);

  // what is left on the floor
  bottle(c, 110, 97, false);
  bottle(c, 121, 105, true);
  bottle(c, 292, 98, false);
  c.art(36, 103, ['..6666..', '.677776.', '67500576', '67500576', '.677776.', '..5555..']);
  c.art(232, 104, ['..66666..', '.6677766.', '667555766', '665000566', '566000665', '.5566655.', '...555...']);
  c.line(44, 107, 51, 109, '6').line(51, 109, 54, 107, '6').line(233, 109, 224, 111, '6').line(224, 111, 218, 109, '6');
  c.art(99, 107, ['...PPPp....', '.PPPPPPpp..', 'SPPpPPPPppS', 'SSpPPPpPpSS', '..pppppp...']);
  c.art(128, 97, ['...6656...', '.66606666.', '6600006665', '6660066605', '0666666005', '6665566655', '.55005555.', '...5555...']);
  c.art(289, 107, ['.8888...', '888889..', '88888999', '.0.00.00']).art(281, 109, ['.8888...', '888889..', '88888999', '.0.00.00']);
  for (let i = 0; i < 16; i++) c.rect(12 + scatter(i, 5, 330), 100 + scatter(i, 6, 30), 2, 1, i % 2 ? '8' : '0');

  const flicker = new PixelCanvas(W, H);
  flicker.rect(252, 33, 58, 3, '6').rect(262, 34, 36, 1, '7');
  return [
    { plane: 'back', canvas: c },
    { plane: 'back', canvas: flicker, motion: 'hero-pixel-twinkle-slow' },
  ];
}

export const LOCKER_DEFEAT: SceneArt = {
  palette: {
    0: '#070a12', 1: '#0f1522', 2: '#182234', 3: '#24324a', 4: '#374a66', 5: '#5a7090', 6: '#a6b8c9', 7: '#e6eeee',
    8: '#33262a', 9: '#5b4238', a: '#8c6a52',
    n: '#6f4a44', o: '#b18269', O: '#d6ab8c', H: '#1b1822', h: '#33262a',
    u: '#6f4a44', v: '#b18269', W: '#d6ab8c', x: '#1b1822', z: '#33262a',
  },
  paint,
};
