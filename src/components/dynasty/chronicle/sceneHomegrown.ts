import { box, capsule, join, oval, PixelCanvas, poly } from '../../common/pixelEventScenes/pixelCanvas';
import type { Shape } from '../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../common/pixelEventScenes/sceneTypes';
import type { SceneArt, SceneLayer } from '../../common/pixelEventScenes/sceneTypes';
import { dither, H, speckle, W, within } from './chronicleKit';

/** Training ground before breakfast: the first sun comes in low from the left, and his shadow on the wall is still a boy's. */
const WALL = { x: 196, y: 17, floor: 104 };
/** what a shadow does to the wall, the chalk and the band of paint */
const SHADE = { 7: '3', 6: '3', 5: '3', 4: '3', P: 'p', S: 's', '+': 'p' } as const;

/** a boy of ten with a ball on his hip, 40 wide, 62 tall; (x, y) is the ground between his feet */
function boy(x: number, y: number): Shape {
  return join(
    oval(x + 0.5, y - 50, 9.4, 9.6),
    oval(x + 0.5, y - 45, 7.6, 7),
    // one ear in profile against the light, and a tuft that will not lie down
    oval(x - 9, y - 48, 2, 2.8),
    oval(x + 10, y - 48, 2, 2.8),
    capsule(x - 1, y - 57, 3, x + 4, y - 63, 1.2),
    capsule(x + 4, y - 57, 3, x + 9, y - 60, 1),
    box(x - 2, y - 41, 6, 7),
    // his brother's shirt, far too long
    poly([[x - 7, y - 36], [x + 8, y - 36], [x + 9, y - 16], [x - 8, y - 16]]),
    poly([[x - 6, y - 36], [x - 14, y - 29], [x - 11, y - 25], [x - 5, y - 30]]),
    poly([[x + 7, y - 36], [x + 15, y - 32], [x + 13, y - 27], [x + 6, y - 30]]),
    capsule(x - 12, y - 27, 1.7, x - 13, y - 17, 1.5),
    capsule(x + 13, y - 30, 1.7, x + 25, y - 24, 1.7),
    capsule(x + 25, y - 24, 1.7, x + 22, y - 15, 1.7),
    oval(x + 15, y - 17.5, 6.4, 6.4),
    poly([[x - 8, y - 17], [x + 9, y - 17], [x + 9, y - 10], [x + 2, y - 10], [x + 0.5, y - 13], [x - 1, y - 10], [x - 8, y - 10]]),
    capsule(x - 4.5, y - 10, 1.7, x - 4.5, y - 3, 2),
    capsule(x + 5.5, y - 10, 1.7, x + 5.5, y - 3, 2),
    poly([[x - 10, y - 3], [x - 2, y - 4], [x - 2, y], [x - 11, y]]),
    poly([[x + 3, y - 4], [x + 11, y - 3], [x + 12, y], [x + 3, y]]),
  );
}

/** leaves in clumps: a dark mass, then smaller and smaller ones on the side of the sun */
function tree(c: PixelCanvas, x: number, y: number, r: number, salt: number, inks: readonly [string, string, string]) {
  c.rect(x - 1, y - 5, 3, 12, inks[0]).line(x, y - 6, x - 5, y - 13, inks[0]).line(x + 1, y - 6, x + 6, y - 12, inks[0]);
  inks.forEach((ink, k) => {
    for (let i = 0; i < 26 - k * 5; i++) {
      const a = (i * 2.4 + salt) % 6.283;
      const d = r * Math.sqrt(scatter(i, salt + k, 100) / 100) * (1 - k * 0.2);
      c.fill(oval(Math.round(x - k * 2.4 + Math.cos(a) * d), Math.round(y - r * 0.95 - k * 2 + Math.sin(a) * d * 0.72), 3.6 - k * 0.9, 2.6 - k * 0.6), ink);
    }
  });
}

function paint(): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  // sky just before the colour goes out of it
  c.rect(0, 0, W, 16, '2').rect(0, 16, W, 15, '3').rect(0, 31, W, 14, '4').rect(0, 45, W, 32, '5');
  for (let i = 0; i < 22; i++) {
    const [y, up] = [[15, '3'], [30, '4'], [44, '5']][i % 3] as [number, string];
    c.rect(scatter(i, 3, 200) - 16, y - scatter(i, 4, 4), 12 + scatter(i, 5, 30), 3, up);
  }
  for (const [x, y, w, k] of [[18, 9, 64, '3'], [36, 12, 40, '4'], [104, 6, 58, '3'], [92, 24, 70, '5'], [112, 27, 44, '6'], [4, 37, 54, '6'], [140, 39, 52, '6']] as const) c.rect(x, y, w, 2, k).rect(x + 7, y + 2, w - 20, 1, k).rect(x + 12, y - 1, w - 30, 1, k);
  c.fill(within(oval(166, 13, 6, 6), { ...oval(166, 13, 6, 6), has: (x, y) => !oval(163, 11.5, 5.4, 5.4).has(x, y) }), '6');
  // town, far trees, mist lying between them
  for (const [x, y, w] of [[2, 58, 12], [16, 54, 7], [25, 60, 16], [44, 57, 9], [150, 58, 11], [163, 52, 5], [170, 60, 18]] as const) c.rect(x, y, w, 20, '4').rect(x + 2, y + 3, 2, 1, '6');
  for (let i = 0; i < 24; i++) c.fill(oval(i * 9, 70, 8, 8 + scatter(i, 7, 5)), '3');
  c.rect(0, 67, 200, 5, '5');
  for (let i = 0; i < 16; i++) c.rect(scatter(i, 8, 190), 64 + scatter(i, 9, 9), 16 + scatter(i, 10, 22), 1, i % 3 ? '5' : '6');
  tree(c, 22, 70, 15, 21, ['1', '2', '3']);
  tree(c, 174, 68, 13, 29, ['1', '2', '3']);
  tree(c, 190, 72, 10, 33, ['1', '2', '3']);
  // pitch, silver with dew where the sun has not dried it
  c.rect(0, 74, W, H - 74, 'g').rect(0, 74, 200, 1, '1');
  for (let i = 0; i < 6; i++) c.fill(poly([[-40 + i * 56, 75], [-10 + i * 56, 75], [-70 + i * 86, H], [-118 + i * 86, H]]), 'G');
  c.rect(0, 73, 200, 1, '5');
  c.tint(poly([[0, 84], [W, 106], [W, H], [0, H]]), { g: 'G', G: 'i' });
  c.tint(dither(poly([[0, 78], [W, 102], [W, 106], [0, 84]]), 8), { g: 'G', G: 'i' });
  speckle(c, [0, 77, W, 67], 260, 41, { g: 'G', G: 'i', i: 'G' }, 5);
  for (let i = 0; i < 54; i++) c.px(scatter(i, 44, W), 80 + scatter(i, 45, 62), i % 3 ? '6' : '7');
  c.line(0, 88, 196, 79, '6').line(0, 118, 74, 82, '6');
  // small goal and three cones left out overnight
  c.fill(poly([[70, 81], [112, 79], [126, 82], [86, 85]]), 'g');
  for (let x = 62; x < 108; x += 4) c.line(x + 4, 55, x, 78, '4');
  for (let y = 57; y < 78; y += 4) c.line(58, y + 2, 108, y, '4');
  c.rect(60, 53, 52, 1, '1').rect(59, 54, 53, 2, '7').rect(59, 54, 2, 29, '7').rect(61, 56, 1, 27, '3').rect(110, 54, 2, 26, '6').rect(112, 55, 1, 25, '2');
  for (const [x, y] of [[30, 98], [46, 92], [60, 88]] as const) c.fill(poly([[x + 2, y + 5], [x + 6, y + 5], [x + 18, y + 7], [x + 10, y + 7]]), 'g').art(x, y, ['..P..', '..P..', '.PSp.', '.PPp.', 'PPPpp', '11111']);

  // academy building: brick under old white paint, a band in the club's colour
  const { x: wx, y: wy, floor } = WALL;
  c.rect(wx, wy, W - wx, floor - wy, '6');
  for (let r = 0; r < 17; r++) {
    c.rect(wx, wy + 4 + r * 5, W - wx, 1, '5');
    for (let x = wx + (r % 2) * 6; x < W; x += 12) c.rect(x, wy + r * 5, 1, 4, '5');
  }
  speckle(c, [wx, wy, W - wx, floor - wy], 120, 51, { 6: '5' }, 6);
  speckle(c, [wx, wy, W - wx, 60], 46, 54, { 6: '7' }, 7);
  // paint gone in places, the brick shows
  for (const [x, y, w] of [[204, 84, 14], [302, 26, 18], [342, 66, 16], [228, 30, 10]] as const) {
    c.rect(x, y, w, 4, '4').rect(x + 3, y + 5, w - 5, 4, '4').rect(x + 1, y - 3, w - 7, 2, '4').rect(x + 6, y, 1, 4, '3').rect(x + 9, y + 5, 1, 4, '3');
  }
  c.rect(wx, 92, W - wx, 10, 'P').rect(wx, 92, W - wx, 1, '+').rect(wx, 97, W - wx, 2, 'S').rect(wx, floor - 2, W - wx, 2, '2');
  for (let x = wx + 5; x < W; x += 12) c.rect(x, 93, 1, 8, 'p');
  // eaves, gutter, downpipe, the shadow they throw
  c.rect(wx - 8, 0, W, 9, '1').rect(wx - 8, 0, W, 1, '2').rect(wx - 8, 9, W, 4, '3').rect(wx - 8, 9, W, 1, '5').rect(wx - 8, 13, W, 1, '0').rect(wx, 14, W - wx, 4, '4').rect(wx, 18, W - wx, 2, '5');
  for (let x = wx - 2; x < W; x += 13) c.rect(x, 1, 1, 8, '0').rect(x + 1, 1, 5, 1, '3');
  // corner of the wall with the marks of six birthdays on its post
  c.rect(wx - 7, 13, 8, floor - 12, '0').rect(wx - 6, 13, 6, floor - 13, '4').rect(wx - 6, 13, 2, floor - 13, '6').rect(wx - 1, 13, 1, floor - 13, '2');
  [82, 76, 70, 63, 55, 46].forEach((y, i) => c.rect(wx - 6, y, 5, 1, '1').rect(wx - 3, y - 2, 2, 1, i === 5 ? 'P' : '1'));
  // chalk goal, rubbed out and drawn again, and where the ball has hit
  c.rect(236, 38, 2, 66, '7').rect(236, 38, 104, 2, '7').rect(338, 38, 2, 66, '7').rect(233, 36, 3, 1, '7').rect(341, 41, 2, 1, '7');
  for (const [x, y] of [[238, 47], [239, 62], [262, 40], [300, 40], [336, 55], [337, 80]] as const) c.rect(x, y, 2, 3, '6');
  for (const [x, y, r] of [[319, 50, 5], [330, 74, 4], [246, 80, 5], [310, 84, 4], [252, 50, 4]] as const) c.tint(dither(oval(x, y, r, r), 10), { 6: '4', 5: '4' }).tint(oval(x + 1, y, r - 3, r - 3), { 6: '4' });

  // the shadow: along the grass from his boots, then up the wall
  c.tint(poly([[122, 129], [146, 129], [292, floor], [265, floor]]), { i: 'g', G: 'd', g: 'd', 5: 'g', 6: 'g', 7: 'g' });
  c.tint(poly([[144, 124], [150, 123], [278, floor], [276, floor]]), { d: 'g' });
  c.fill(oval(132, 128, 13, 2.4), '1');
  const lad = boy(277, floor);
  c.tint(lad, SHADE);
  // the joints of the brickwork stay just visible in it
  for (let y = wy + 9; y < 92; y += 10) for (let i = 0; i < 3; i++) c.tint(within(box(258 + scatter(i, y, 34), y - 1, 5 + scatter(i, y + 1, 6), 1), lad), { 3: '2' });
  // the ball at his feet
  c.fill(poly([[160, 129], [166, 129], [194, 123], [186, 122]]), 'd').fill(oval(158, 128.5, 6, 1.4), '1');
  c.art(151, 116, ['....0000....', '..00777700..', '.0007777000.', '.0777777760.', '077770077660', '077700007660', '077700006660', '007770066600', '.0077766650.', '.0777666500.', '..00066500..', '....0000....']);

  const f = new PixelCanvas(W, H);
  // his bag by the touchline and the first pair of boots he ever had
  f.fill(oval(24, 138, 38, 4), '1');
  f.form(poly([[-8, 114], [4, 108], [36, 109], [46, 116], [48, 138], [-8, 139]]), ['p', 'P', '+'], { cut: '0', rim: 2, core: 5 });
  f.rect(-2, 121, 49, 3, 'S').rect(38, 121, 9, 3, 's').line(2, 112, 40, 112, 'p').line(6, 111, 20, 100, '0', 3).line(20, 100, 34, 110, '0', 3).line(6, 110, 20, 99, '2').line(20, 99, 33, 109, '2');
  const old = ['...00............', '..0330...........', '..034300.........', '..03433700.......', '..0344373700.....', '..034444373000...', '..03344444443300.', '..07777777777770.', '...00.00..0.00.0.'];
  f.fill(oval(66, 137, 16, 2), '1').art(50, 126, old).art(58, 130, old, { inks: { 3: '4', 4: '5' } });
  for (let i = 0; i < 74; i++) {
    const x = scatter(i, 61, W);
    const h = 3 + scatter(i, 62, 8);
    f.line(x, H - 1, x + scatter(i, 63, 5) - 1, H - h, i % 4 === 0 ? 'i' : i % 2 ? 'g' : '1');
    if (i % 5 === 0) f.px(x + scatter(i, 63, 5) - 1, H - h - 1, '7');
  }
  const dew = new PixelCanvas(W, H);
  for (let i = 0; i < 30; i++) dew.px(scatter(i, 71, W), 84 + scatter(i, 72, 56), '7');
  return [
    { plane: 'back', canvas: c },
    { plane: 'back', canvas: dew, motion: 'hero-pixel-twinkle-slow' },
    { plane: 'front', canvas: f },
  ];
}

export const HOMEGROWN: SceneArt = {
  palette: {
    0: '#17142b', 1: '#2a2748', 2: '#463f68', 3: '#735f8a', 4: '#ad83a0', 5: '#e7ab9f', 6: '#fbd3ae', 7: '#fff5de',
    d: '#183c40', g: '#24544a', G: '#377054', i: '#6a9a60',
  },
  paint,
};
