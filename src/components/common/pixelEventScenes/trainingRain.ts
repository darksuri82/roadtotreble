import { passingSide, SHORTS, standingBackHandsOnHips, SUBJECT_INKS } from './figures';
import type { KitInks } from './figures';
import { oval, PixelCanvas, poly } from './pixelCanvas';
import { scatter } from './sceneTypes';
import type { SceneArt, SceneLayer } from './sceneTypes';

/** Night training pitch in the rain: one player left with the cones, the balls and a floodlit goal. */
const W = 360;
const H = 144;

const LEFT_BEAM = poly([[10, 45], [40, 45], [156, 96], [156, 120], [18, 120]]);
const RIGHT_BEAM = poly([[312, 46], [336, 46], [350, 112], [232, 112]]);

function floodlight(c: PixelCanvas, x: number, y: number, cols: number, foot: number) {
  const w = cols * 6 + 2;
  const mid = x + Math.floor(w / 2);
  c.rect(mid - 1, y + 13, 3, foot - y - 13, '3').rect(mid - 1, y + 13, 1, foot - y - 13, '4');
  for (let k = y + 18; k < foot - 4; k += 7) c.line(mid - 3, k + 4, mid + 3, k, '3');
  c.rect(x, y, w, 13, '0').rect(x, y, w, 1, '4');
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < 2; j++) {
      c.rect(x + 1 + i * 6, y + 1 + j * 6, 5, 5, '5');
      c.rect(x + 2 + i * 6, y + 1 + j * 6, 3, 4, '6');
    }
}

function cone(c: PixelCanvas, x: number, y: number, big: boolean) {
  c.art(x, y, big
    ? ['....Q....', '....Q....', '...yQq...', '...6Sq...', '..yQQqq..', '..6SSqq..', '.yQQQQqq.', 'yQQQQQQqq', '000000000']
    : ['..Q..', '..Q..', '.6Sq.', '.yQq.', 'yQQqq', '00000']);
}

function ball(c: PixelCanvas, x: number, y: number) {
  c.art(x, y, ['.665.', '66065', '60665', '56504', '.440.']);
}

function dummy(c: PixelCanvas, x: number, y: number) {
  c.art(x, y, [
    '...455....',
    '..34455...',
    '..34455...',
    '...344....',
    '.3344455..',
    '334444455.',
    '334444455.',
    '333444455.',
    '.33444455.',
    '.33444455.',
    '.33PPPP5..',
    '.33PPPP5..',
    '.33444455.',
    '.33444455.',
    '..3344455.',
    '..334445..',
    '..334445..',
    '..33.445..',
    '..33.445..',
    '..33.445..',
    '..33.445..',
    '..33.445..',
    '.00000000.',
  ]);
}

function streaks(c: PixelCanvas, count: number, salt: number, only: 'lit' | 'all') {
  for (let i = 0; i < count; i++) {
    const x = scatter(i, salt, W + 24);
    const y = scatter(i, salt + 1, H + 6) - 8;
    const lit = LEFT_BEAM.has(x, y + 4) || RIGHT_BEAM.has(x, y + 4);
    if (only === 'lit' && !lit) continue;
    const len = lit ? 7 + scatter(i, salt + 2, 4) : 5 + scatter(i, salt + 2, 4);
    const bright = lit && i % 4 === 0;
    for (let k = 0; k < len; k++) c.px(x - Math.floor(k / 4), y + k, bright && k > 2 ? '6' : lit ? '5' : '4');
  }
}

/** lamp light lying on wet grass: short dashes scattered down a narrow strip */
function glint(c: PixelCanvas, x: number, y: number, h: number, salt: number) {
  for (let i = 0; i < h; i++) c.rect(x - 7 + scatter(i, salt, 13), y + scatter(i, salt + 1, h), 1 + scatter(i, salt + 2, 4), 1, i % 4 === 0 ? '5' : 'a');
}

function paint(drill: boolean): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  // sky: flat bands, each with a torn cloud edge
  c.rect(0, 0, W, 34, '0').rect(0, 34, W, 18, '1').rect(0, 52, W, 24, '2');
  for (let i = 0; i < 30; i++) {
    c.rect(i * 13 - 4, 33 - scatter(i, 3, 5), 9 + scatter(i, 4, 9), 6, '1');
    c.rect(i * 13 - 6, 50 - scatter(i, 5, 5), 8 + scatter(i, 6, 10), 6, '2');
  }
  for (const [x, y, w] of [[62, 10, 54], [84, 7, 40], [170, 17, 66], [196, 14, 34], [262, 8, 48], [276, 5, 22], [128, 24, 44], [236, 25, 52]]) c.rect(x, y, w, 3, '1').rect(x + 6, y + 3, w - 16, 1, '1');
  // tree line and training building
  for (let i = 0; i < 62; i++) {
    const h = 5 + scatter(i, 11, 8);
    c.fill(oval(i * 6, 72 - h / 2, 6, h), '7');
  }
  c.rect(226, 51, 78, 23, '1').rect(222, 49, 86, 3, '3').rect(222, 49, 86, 1, '4');
  for (let i = 0; i < 6; i++) c.rect(232 + i * 12, 57, 8, 6, '2').rect(232 + i * 12, 57, 8, 1, '0');
  c.rect(280, 57, 8, 6, 'y').rect(284, 57, 1, 6, 'q').rect(278, 65, 12, 1, 'q');
  c.rect(238, 67, 7, 7, '0');
  // the two beams through the wet air
  c.tint(LEFT_BEAM, { 0: '1', 1: '2', 2: '3', 7: '8' }).tint(RIGHT_BEAM, { 0: '1', 1: '2', 2: '3', 7: '8' });
  c.tint(oval(25, 38, 42, 17), { 0: '1', 1: '2' }).tint(oval(25, 38, 28, 11), { 1: '2', 2: '3' });
  c.tint(oval(324, 39, 34, 14), { 0: '1', 1: '2' }).tint(oval(324, 39, 22, 9), { 1: '2', 2: '3' });
  // ground
  c.rect(0, 74, W, H - 74, '8');
  for (let i = -5; i < 9; i += 2) c.fill(poly([[172 + i * 30, 74], [172 + (i + 1) * 30, 74], [160 + (i + 1) * 74, H], [160 + i * 74, H]]), '7');
  c.tint(oval(92, 106, 96, 27), { 7: '8', 8: '9' }).tint(oval(100, 107, 62, 16), { 8: '9', 9: 'a' });
  c.tint(oval(290, 102, 66, 19), { 7: '8', 8: '9' }).tint(oval(290, 104, 40, 10), { 8: '9' });
  // tufts, so the big stripes are not flat
  for (let i = 0; i < 90; i++) {
    const x = scatter(i, 81, W);
    const y = 80 + scatter(i, 82, 62);
    const up = { 7: '8', 8: '9', 9: '8', a: '9' }[c.at(x, y)];
    if (up) c.rect(x, y, 2, 1, up).px(x + 3, y - 1, up);
  }
  // fence
  for (let x = 6; x < W; x += 22) c.rect(x, 64, 1, 11, '3');
  c.rect(0, 64, W, 1, '3').rect(0, 74, W, 1, '0');
  floodlight(c, 10, 32, 5, 74);
  floodlight(c, 314, 33, 4, 74);
  // painted lines
  c.line(0, 86, 40, 78, '5').rect(40, 78, 76, 1, '5').line(116, 78, 152, 92, '5');
  c.rect(152, 92, 60, 1, '4').line(212, 92, 260, 80, '4').rect(260, 80, 100, 1, '4');
  // goal with the last few shots still in the net
  for (let x = 50; x < 104; x += 4) c.line(x, 54, x, 76, '4');
  for (let y = 56; y < 77; y += 4) c.rect(48, y, 58, 1, '4');
  c.line(44, 52, 50, 56, '5').line(109, 52, 104, 56, '5');
  c.rect(44, 51, 66, 2, '6').rect(44, 53, 66, 1, '3').rect(44, 53, 2, 26, '6').rect(46, 53, 1, 25, '4').rect(108, 53, 2, 26, '5');
  ball(c, 56, 73);
  ball(c, 66, 75);
  ball(c, 88, 74);
  // wet patches: broken reflections, never a flat translucent slab
  for (const [px, py, pw] of [[20, 116, 58], [66, 89, 30], [142, 120, 44], [236, 108, 70], [312, 98, 38], [214, 128, 60], [74, 132, 48]] as const) {
    c.fill(oval(px + pw / 2, py + 2, pw / 2, 3), '3');
    c.fill(oval(px + pw / 2 + 1, py + 2, pw / 2 - 3, 1.6), '4');
    for (let i = 0; i < pw / 7; i++) c.rect(px + 5 + scatter(i, px, pw - 10), py + 1 + scatter(i, py, 3), 2 + scatter(i, 9, 4), 1, i % 3 ? '5' : '6');
  }
  glint(c, 25, 82, 24, 21);
  glint(c, 325, 82, 16, 27);
  // free-kick wall
  for (const x of [238, 253, 268, 283]) {
    c.fill(poly([[x + 1, 96], [x + 9, 96], [x - 6, 101], [x - 14, 101]]), '7');
    dummy(c, x, 74);
  }
  // cones leading in to the player
  cone(c, 78, 84, false);
  cone(c, 62, 90, false);
  if (!drill) {
    cone(c, 42, 97, true);
    cone(c, 14, 105, true);
  }
  // the one who stayed: shadow falls away from the left tower
  const kit: KitInks = { shirt: ['p', 'P', '+'], shorts: SHORTS, socks: ['p', 'P', '+'], boot: '5', sole: '6' };
  const player = standingBackHandsOnHips(kit);
  c.fill(poly([[112, 109], [134, 109], [170, 117], [150, 119], [128, 113]]), '7').fill(oval(122, 110.5, 13, 2), '0');
  c.blit(player, 101, 47, { inks: SUBJECT_INKS });
  c.rect(112, 64, 18, 1, 'S').rect(116, 68, 10, 2, 'S');
  if (drill) {
    // the back line keeps passing it short; the ball stops in the wet between them
    for (const [x, y, flip] of [[24, 53, false], [206, 50, true]] as const) {
      c.fill(oval(x + (flip ? 26 : 18), y + 63.5, 15, 2.2), '0');
      c.blit(passingSide(kit), x, y, { flip, inks: flip ? { o: 'n', O: 'o' } : undefined });
    }
    ball(c, 72, 111);
    c.rect(69, 116, 11, 1, '5').rect(66, 114, 4, 1, '5');
    ball(c, 199, 107);
  } else ball(c, 137, 107);
  for (let i = 0; i < 26; i++) {
    const x = scatter(i, 31, W);
    const y = 82 + scatter(i, 32, 56);
    c.rect(x, y, 3, 1, '4').px(x - 1, y - 1, '4').px(x + 3, y - 1, '4');
  }
  streaks(c, 170, 41, 'all');

  const shimmerA = new PixelCanvas(W, H);
  streaks(shimmerA, 170, 51, 'lit');
  const shimmerB = new PixelCanvas(W, H);
  streaks(shimmerB, 170, 61, 'lit');
  const near = new PixelCanvas(W, H);
  for (let i = 0; i < 26; i++) {
    const x = scatter(i, 71, W);
    const y = scatter(i, 72, H - 10);
    for (let k = 0; k < 9; k++) near.px(x - Math.floor(k / 4), y + k, '4');
  }
  return [
    { plane: 'back', canvas: c },
    { plane: 'back', canvas: shimmerA, motion: 'hero-pixel-twinkle' },
    { plane: 'back', canvas: shimmerB, motion: 'hero-pixel-twinkle-delayed' },
    { plane: 'front', canvas: near },
  ];
}

const COLOURS: Pick<SceneArt, 'palette' | 'moods'> = {
  palette: {
    0: '#060a14', 1: '#0b1526', 2: '#14243d', 3: '#263f5e', 4: '#42658a', 5: '#90b2c8', 6: '#f1f4e4',
    7: '#0a231f', 8: '#113730', 9: '#1b5641', a: '#2f7552',
    n: '#8a5440', o: '#cf9770', q: '#8f3d1c', Q: '#e0742e', y: '#f5cd78',
    // aliases: no extra colours
    O: '#cf9770', H: '#060a14', h: '#14243d',
    u: '#8a5440', v: '#cf9770', W: '#cf9770', x: '#060a14', z: '#14243d',
  },
  moods: { dawn: { 0: '#101428', 1: '#1d2140', 2: '#3a3357', 3: '#5a4a72', H: '#101428', h: '#3a3357', x: '#101428', z: '#3a3357' } },
};

export const TRAINING_RAIN: SceneArt = { ...COLOURS, paint: () => paint(false) };
/** three of the back line at it instead of one man alone */
export const TRAINING_RAIN_DRILL: SceneArt = { ...COLOURS, paint: () => paint(true) };

