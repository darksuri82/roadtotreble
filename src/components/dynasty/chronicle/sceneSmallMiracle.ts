import { HEAD_FRONT } from '../../common/pixelEventScenes/figures';
import { box, capsule, join, oval, PixelCanvas, poly } from '../../common/pixelEventScenes/pixelCanvas';
import type { Material, Shape } from '../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../common/pixelEventScenes/sceneTypes';
import type { SceneArt, SceneLayer } from '../../common/pixelEventScenes/sceneTypes';
import { dither, H, scarf, speckle, W, within } from './chronicleKit';

/**
 * A wooden stand for four hundred, the giants' ground blazing next door, one coach. The people who came hold up a
 * bed sheet painted by hand, or, when that season really brought a trophy, their own cup of cardboard and foil.
 */
interface Fan { coat: Material; legs: Material; left: 'up' | 'down' | 'cup'; right: 'up' | 'down' | 'cup'; scarf?: boolean; hat?: 'wool' | 'flat' }

/** a supporter facing us, 44x84, feet at y 80, lit from the right */
function fan({ coat, legs, left, right, scarf: worn, hat }: Fan): PixelCanvas {
  const f = new PixelCanvas(48, 84);
  const lit = { cut: '0', light: 1 } as const;
  for (const s of [-1, 1]) {
    f.form(join(capsule(24 + s * 4, 52, 4.2, 24 + s * 5, 64, 3.4), capsule(24 + s * 5, 64, 3.4, 24 + s * 5.5, 76, 2.7)), legs, { ...lit, rim: 1, core: 2 });
    f.rect(24 + s * 6 - 4, 76, 9, 5, '0').rect(24 + s * 6 - 3, 77, 7, 2, 'a').rect(24 + s * 6 - 1, 77, 4, 1, 'b').rect(24 + s * 6 - 3, 79, 7, 1, '4');
  }
  f.form(poly([[13, 33], [18, 29], [30, 29], [35, 33], [35, 56], [13, 56]]), coat, { ...lit, rim: 2, core: 4 });
  f.rect(24, 34, 1, 22, coat[0]).rect(16, 46, 5, 1, coat[0]).rect(27, 46, 5, 1, coat[0]);
  f.art(17, 13, HEAD_FRONT, { flip: true });
  if (hat === 'wool') f.form(join(poly([[17, 19], [18, 14], [22, 11], [27, 11], [30, 14], [31, 19]]), oval(24.5, 10, 2.6, 2.6)), ['p', 'P', '+'], { ...lit, rim: 1, core: 2 }).rect(17, 17, 14, 2, 'S');
  if (hat === 'flat') f.form(poly([[16, 18], [18, 13], [28, 12], [33, 16], [33, 18]]), ['1', '3', '4'], { ...lit, rim: 1, core: 2 });
  if (worn) {
    f.form(oval(24.5, 30, 8, 3.2), ['p', 'P', '+'], { ...lit, rim: 1, core: 1 }).rect(20, 28, 3, 5, 'S').rect(27, 28, 3, 5, 'S');
    f.form(capsule(20, 32, 2.2, 19, 45, 2.2), ['p', 'P', '+'], { ...lit, rim: 1, core: 1 }).rect(17, 37, 5, 2, 'S').rect(17, 42, 5, 2, 'S');
  }
  for (const [s, arm] of [[-1, left], [1, right]] as const) {
    const x = (v: number) => 24.5 + s * v;
    if (arm === 'down') {
      f.form(join(capsule(x(10), 34, 3.2, x(12), 44, 2.8), capsule(x(12), 44, 2.8, x(10), 53, 2.4)), coat, { ...lit, rim: 1, core: 1 }).form(oval(x(9.6), 55.5, 2.2, 2.4), ['n', 'o', 'O'], lit);
    } else {
      const [hx, hy] = arm === 'cup' ? [7.5, 9] : [16, 11];
      f.form(join(capsule(x(9.5), 34, 3.4, x(14), 25, 3), capsule(x(14), 25, 3, x(hx + (arm === 'cup' ? 2 : 0)), hy + 3, 2.4)), coat, { ...lit, rim: 1, core: 1 }).form(oval(x(hx), hy, 2.4, 2.6), ['n', 'o', 'O'], lit);
    }
  }
  return f;
}

/** cardboard, tape and kitchen foil; 30 wide */
function foilCup(c: PixelCanvas, cx: number, y: number) {
  for (const s of [-1, 1]) {
    const o = oval(cx + 0.5 + s * 11, y + 9, 5, 6);
    const i = oval(cx + 0.5 + s * 11, y + 9, 2.6, 3.6);
    c.form({ ...o, has: (px, py) => o.has(px, py) && !i.has(px, py) }, ['b', 'c', 'd'], { cut: '0', rim: 1, core: 1, light: 1 });
  }
  c.form(poly([[cx - 10, y], [cx + 11, y], [cx + 9, y + 12], [cx + 4, y + 19], [cx - 3, y + 19], [cx - 8, y + 12]]), ['4', '5', '6'], { cut: '0', rim: 1, core: 3, light: 1 });
  // creases in the foil, a strip of tape, a crest cut out of card
  for (const [x, dy, w] of [[-7, 3, 3], [-2, 5, 2], [4, 2, 4], [-5, 9, 3], [3, 9, 4], [-1, 14, 3]] as const) c.rect(cx + x, y + dy, w, 1, '6').rect(cx + x + 1, y + dy + 1, w, 1, '4');
  c.fill(poly([[cx - 4, y + 4], [cx + 5, y + 4], [cx + 5, y + 9], [cx + 0.5, y + 13], [cx - 4, y + 9]]), 'P').rect(cx - 1, y + 5, 3, 5, 'S');
  c.line(cx - 9, y + 2, cx - 3, y + 1, 'c');
  c.form(poly([[cx - 3, y + 19], [cx + 4, y + 19], [cx + 5, y + 25], [cx - 4, y + 25]]), ['b', 'c', 'c'], { cut: '0', rim: 1, core: 2, light: 1 }).form(box(cx - 7, y + 25, 15, 4), ['b', 'c', 'd'], { cut: '0', rim: 1, core: 3, light: 1 });
}

/** a sheet between two broom handles, 52 wide: the paint has run, the corner is patched */
function bedSheet(c: PixelCanvas) {
  for (const [x0, y0, x1] of [[221, 76, 215], [252, 76, 263]] as const) c.line(x0 - 1, y0, x1 - 1, 7, '0', 4).line(x0, y0, x1, 8, 'f', 2).line(x0 + 1, y0, x1 + 1, 8, 'c');
  const sheet = poly([[213, 11], [226, 13], [240, 12], [265, 9], [264, 38], [250, 41], [236, 39], [217, 42]]);
  c.form(sheet, ['4', '5', '6'], { cut: '0', rim: 1, core: 4, light: 1 });
  // slack between the poles
  for (const [x, y0, y1] of [[224, 14, 25], [231, 29, 38], [246, 13, 20], [257, 26, 37]] as const) c.line(x, y0, x + 1, y1, '4');
  const paint = (s: Shape, ink: string) => c.fill(within(s, sheet), ink);
  // two broad strokes, a badge in the middle, drips under all of it
  paint(poly([[215, 17], [231, 18], [231, 22], [216, 22]]), 'P');
  paint(poly([[216, 30], [231, 29], [231, 33], [217, 34]]), 'P');
  paint(poly([[248, 17], [263, 15], [263, 19], [248, 21]]), 'P');
  paint(poly([[248, 29], [262, 28], [262, 32], [248, 33]]), 'P');
  c.fill(poly([[232, 15], [247, 14], [247, 27], [240, 37], [232, 28]]), 'P').fill(poly([[235, 18], [244, 17], [244, 26], [240, 32], [235, 27]]), 'S').rect(239, 19, 2, 10, 'P').rect(236, 22, 8, 2, 'P');
  for (const [x, y, h] of [[219, 22, 3], [227, 22, 5], [222, 34, 4], [235, 32, 5], [244, 31, 6], [252, 21, 4], [259, 32, 3]] as const) c.rect(x, y, 1, h, 'P').px(x, y + h, 'p');
  c.rect(256, 11, 6, 4, 'c').frame(256, 11, 6, 4, 'b');
}

function paint(won: boolean): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  // sky, bleached by the big ground
  c.rect(0, 0, W, H, '0').rect(0, 30, W, 74, '1');
  for (let i = 0; i < 24; i++) c.rect(scatter(i, 3, 230) - 14, 29 - scatter(i, 4, 6), 14 + scatter(i, 5, 28), 5, '1');
  for (let i = 0; i < 26; i++) c.px(scatter(i, 6, 190), 3 + scatter(i, 7, 34), i % 3 ? '3' : '5');
  const haze = oval(306, 44, 158, 62);
  c.tint(haze, { 0: '1', 1: '2' }).tint(oval(312, 40, 116, 46), { 1: '2', 2: '3' });
  // the edge of the glow is torn cloud, not a circle
  for (let i = 0; i < 30; i++) {
    const a = 2.1 + (i / 30) * 2.5;
    const x = Math.round(306 + Math.cos(a) * 158);
    const y = Math.round(44 - Math.sin(a) * -62);
    if (y > 0 && y < 100) c.tint(box(x - 6 - scatter(i, 9, 22), y, 12 + scatter(i, 10, 26), 2 + scatter(i, 11, 2)), { 1: '2', 0: '1' });
  }
  c.tint(oval(316, 32, 82, 34), { 2: '3', 3: '4' });
  // low roofs and chimneys of the street
  for (const [x, y, w] of [[-4, 80, 22], [18, 84, 14], [30, 78, 18], [146, 82, 20], [166, 78, 16], [180, 84, 20]] as const) {
    c.fill(poly([[x - 1, y], [x + w / 2, y - 7], [x + w + 1, y]]), '0').rect(x, y, w, 26, '0').rect(x + 3, y - 9, 3, 7, '0');
    c.rect(x + 4, y + 5, 3, 3, 'c').rect(x + w - 6, y + 5, 3, 3, scatter(x + 9, 8, 2) ? 'b' : '2');
  }

  // the giants next door: ribs, glass, a crown of lamps, cut by the frame
  const bowl = poly([[196, 98], [190, 60], [200, 40], [236, 27], [300, 20], [372, 18], [372, 106], [196, 106]]);
  c.fill(poly([[194, 100], [187, 60], [198, 38], [235, 25], [300, 18], [372, 16], [372, 106]]), '0').fill(bowl, '2');
  c.tint(within(poly([[190, 60], [372, 44], [372, 80], [193, 84]]), bowl), { 2: '4' });
  c.tint(within(poly([[190, 66], [372, 52], [372, 74], [192, 79]]), bowl), { 4: '5' });
  for (let i = 0; i < 24; i++) {
    const x = 190 + Math.round(i * 6 + (i * i) * 0.13);
    if (x > W) break;
    c.fill(within(poly([[x, 14], [x + 2, 14], [x + 5, 104], [x + 2, 104]]), bowl), i % 2 ? '1' : '3');
  }
  c.fill(within(poly([[190, 86], [372, 82], [372, 86], [190, 89]]), bowl), '0').fill(within(poly([[190, 89], [372, 86], [372, 90], [190, 92]]), bowl), '3');
  for (let i = 0; i < 26; i++) c.fill(within(box(200 + i * 7, 93, 4, 8), bowl), i % 4 ? 'c' : 'd');
  c.line(188, 58, 199, 38, '5').line(199, 38, 236, 25, '6').line(236, 25, 300, 18, '6').line(300, 18, 359, 16, '6').line(236, 27, 300, 20, '4').line(300, 20, 359, 18, '4');
  for (const [x, y] of [[203, 34], [246, 19], [276, 15], [308, 11], [340, 10]] as const) {
    c.rect(x - 1, y + 5, 2, 9, '0').rect(x - 10, y - 2, 20, 8, '0');
    for (let k = 0; k < 4; k++) c.rect(x - 9 + k * 5, y - 1, 4, 5, '6').rect(x - 9 + k * 5, y + 3, 4, 1, '5');
  }

  // our own ground: planks, four benches, a tin roof with one new sheet
  c.fill(poly([[60, 104], [60, 66], [152, 66], [152, 104]]), '0');
  c.rect(62, 68, 88, 36, 'e');
  for (let r = 0; r < 4; r++) {
    const y = 76 + r * 7;
    c.rect(63 + r, y, 86 - r * 2, 2, 'f').rect(63 + r, y, 86 - r * 2, 1, r > 1 ? 'c' : 'b').rect(63 + r, y + 2, 86 - r * 2, 3, 'e').rect(63 + r, y + 5, 86 - r * 2, 1, '0');
    for (let i = 0; i < 9; i++) if (scatter(i, r + 31, 3) === 0) c.rect(68 + i * 9, y - 4, 3, 3, 'o').rect(67 + i * 9, y - 1, 5, 2, i % 2 ? 'P' : '3');
  }
  c.fill(poly([[52, 68], [62, 48], [150, 48], [160, 68]]), '0').fill(poly([[54, 66], [63, 49], [149, 49], [158, 66]]), '3');
  for (let x = 57; x < 158; x += 5) c.line(x, 66, Math.round(106 + (x - 106) * 0.84), 49, '1');
  c.fill(poly([[118, 66], [116, 49], [126, 49], [129, 66]]), 'P').line(122, 49, 123, 66, 'p').line(63, 49, 149, 49, '5').rect(54, 66, 105, 2, '1').rect(54, 66, 105, 1, '5');
  for (const x of [63, 92, 121, 148]) c.rect(x, 68, 2, 36, 'f').rect(x + 1, 68, 1, 36, 'c');
  // gable sign with a hand-painted badge, a flag that is too big for the pole
  c.rect(90, 38, 30, 14, '0').rect(91, 39, 28, 12, 'f').rect(91, 39, 28, 1, 'c').fill(poly([[101, 41], [109, 41], [109, 46], [105, 50], [101, 46]]), 'P').rect(104, 42, 2, 5, 'S').rect(94, 44, 5, 1, 'd').rect(112, 44, 5, 1, 'd');
  c.rect(146, 24, 1, 25, '5').form(poly([[147, 25], [158, 28], [169, 25], [170, 36], [159, 39], [147, 36]]), ['p', 'P', '+'], { cut: '0', rim: 1, core: 2, light: 1 }).fill(poly([[147, 29], [158, 32], [169, 29], [170, 32], [159, 35], [147, 32]]), 'S');
  // bulbs on a wire from the stand to a post
  c.rect(178, 70, 2, 36, '0').rect(179, 70, 1, 36, '4');
  for (let x = 152; x < 179; x++) c.px(x, Math.round(68 + Math.sin(((x - 152) / 27) * 3.14) * 5), '0');
  for (const x of [156, 162, 168, 174]) c.rect(x, Math.round(69 + Math.sin(((x - 152) / 27) * 3.14) * 5), 2, 3, 'd').px(x, Math.round(71 + Math.sin(((x - 152) / 27) * 3.14) * 5), 'c');

  // wet tarmac: the big light from the right lies all over it
  c.rect(0, 104, W, H - 104, '1').rect(0, 104, W, 1, '0');
  c.tint(poly([[180, 105], [W, 105], [W, H], [96, H]]), { 1: '2' }).tint(poly([[232, 105], [W, 105], [W, H], [172, H]]), { 2: '3' });
  c.tint(dither(poly([[158, 105], [180, 105], [96, H], [66, H]]), 8), { 1: '2' }).tint(dither(poly([[210, 105], [232, 105], [172, H], [142, H]]), 8), { 2: '3' });
  for (let i = 0; i < 120; i++) {
    const x = 150 + scatter(i, 41, 206);
    const y = 106 + scatter(i, 42, 36);
    c.rect(x, y, 3 + scatter(i, 43, 9), 1, i % 5 === 0 ? '5' : i % 2 ? '4' : '2');
  }
  speckle(c, [0, 106, 190, 38], 90, 46, { 1: '0', 2: '1' }, 7);
  for (let i = 0; i < 16; i++) c.rect(66 + scatter(i, 47, 84), 106 + scatter(i, 48, 9), 4 + scatter(i, 49, 6), 1, i % 2 ? 'b' : 'e');

  // the coach that brought everybody, cut by the frame
  const bus = new PixelCanvas(96, 62);
  bus.fill(poly([[0, 4], [80, 4], [89, 9], [94, 30], [94, 54], [0, 54]]), '0').fill(poly([[0, 5], [79, 5], [87, 10], [92, 30], [92, 52], [0, 52]]), '5').rect(0, 5, 80, 2, '6').fill(poly([[0, 36], [92, 36], [92, 44], [0, 44]]), 'P').rect(0, 36, 92, 1, '+').rect(0, 40, 92, 2, 'S').rect(0, 47, 92, 5, '4').rect(0, 51, 92, 1, '3');
  for (let k = 0; k < 4; k++) {
    const x = -4 + k * 19;
    bus.rect(x, 11, 17, 18, '0').rect(x + 1, 12, 15, 16, 'c').rect(x + 1, 12, 15, 3, 'd').rect(x + 1, 24, 15, 4, 'b');
    bus.rect(x + 3 + (k % 2) * 4, 17, 5, 5, '0').rect(x + 2 + (k % 2) * 4, 22, 7, 6, k % 2 ? 'p' : '1');
  }
  bus.fill(poly([[74, 11], [84, 11], [90, 30], [74, 30]]), '0').fill(poly([[75, 12], [83, 12], [88, 29], [75, 29]]), '3').line(78, 12, 83, 29, '4').rect(74, 31, 1, 21, '3').rect(60, 30, 13, 22, '4').frame(60, 30, 13, 22, '0').rect(62, 32, 9, 9, 'b');
  bus.rect(88, 40, 6, 5, '0').rect(89, 41, 5, 3, 'd').rect(91, 47, 5, 4, '0');
  for (const x of [18, 78]) bus.fill(oval(x, 53, 9, 9), '0').fill(oval(x, 53, 5, 5), '3').fill(oval(x, 53, 2.4, 2.4), '5');
  c.fill(oval(34, 134, 64, 4), '0');
  // its lamps on the wet road
  c.tint(poly([[78, 116], [196, 124], [196, 136], [78, 122]]), { 1: 'e', 0: '1' });
  c.tint(poly([[78, 117], [156, 122], [156, 131], [78, 121]]), { e: 'a' });
  for (let i = 0; i < 34; i++) {
    const x = 80 + scatter(i, 53, 96);
    const spread = 2 + Math.round((x - 78) * 0.07);
    c.rect(x, 119 + Math.round((x - 78) * 0.09) + scatter(i, 54, spread * 2) - spread, 3 + scatter(i, 55, 7), 1, x < 112 ? 'c' : 'b');
  }
  c.blit(bus, -16, 74);

  // the handful who came
  const night: Material = ['0', '1', '3'];
  const crowd: Array<[number, number, Fan, Record<string, string>]> = [
    [112, 51, { coat: ['1', '3', '4'], legs: night, left: 'up', right: 'down', scarf: true, hat: 'flat' }, { H: '4', h: '5' }],
    [296, 51, { coat: ['e', 'f', 'c'], legs: night, left: 'down', right: 'up', scarf: true, hat: 'wool' }, { H: 'e', h: 'f' }],
    [176, 53, { coat: ['p', 'P', '+'], legs: ['1', '2', '4'], left: 'up', right: 'up', scarf: false }, { H: '0', h: '3', n: 'a', o: 'n', O: 'o' }],
    [212, 55, { coat: ['1', '2', '4'], legs: night, left: won ? 'cup' : 'up', right: won ? 'cup' : 'up', scarf: true }, { H: 'e', h: 'f' }],
  ];
  // the coach's shadow falls between their feet
  c.fill(oval(262, 133, 13, 2.4), '0').fill(poly([[250, 131], [272, 131], [236, 139], [206, 139]]), '1');
  for (const [x, y, who, inks] of crowd) {
    c.fill(oval(x + 17, y + 80, 20, 2.4), '0');
    c.blit(fan(who), x, y, { inks: { ...inks, H: inks.H, h: inks.h } });
  }
  if (won) foilCup(c, 236, 30);
  else bedSheet(c);
  // hands come round the foot of the cup, or round the poles
  for (const [x, y] of won ? ([[229, 61], [244.5, 61]] as const) : ([[220.5, 66], [252.5, 66]] as const)) c.form(oval(x, y, 2.6, 2.8), ['n', 'o', 'O'], { cut: '0', light: 1 });

  const f = new PixelCanvas(W, H);
  // near us: a scarf raised in two fists, cut by the bottom of the picture
  for (const [x, top] of [[306, 119], [349, 113]] as const) {
    f.form(capsule(x + 1, 150, 6, x, top + 8, 4.4), ['0', '1', '3'], { cut: '0', rim: 1, core: 3, light: 1 }).form(oval(x, top + 3, 4.6, 5), ['n', 'o', 'O'], { cut: '0', rim: 1, core: 2, light: 1 });
  }
  scarf(f, [[299, 121], [328, 125], [357, 114]], 4.4, ['p', 'P', '+'], ['s', 'S'], 0);
  for (const [x, top] of [[306, 119], [349, 113]] as const) for (let k = 0; k < 3; k++) f.rect(x - 4, top + 1 + k * 3, 8, 2, 'o').rect(x - 4, top + 3 + k * 3, 8, 1, 'n').px(x + 3, top + 1 + k * 3, 'O');

  const lamps = new PixelCanvas(W, H);
  for (const [x, y] of [[276, 15], [308, 11], [340, 10]] as const) lamps.rect(x - 15, y + 1, 30, 1, '5').rect(x, y - 7, 1, 15, '5');
  const bulbs = new PixelCanvas(W, H);
  for (const x of [156, 168]) bulbs.fill(oval(x + 1, Math.round(70 + Math.sin(((x - 152) / 27) * 3.14) * 5), 2.6, 2.6), 'd');
  return [
    { plane: 'back', canvas: c },
    { plane: 'back', canvas: lamps, motion: 'hero-pixel-twinkle-slow' },
    { plane: 'back', canvas: bulbs, motion: 'hero-pixel-twinkle' },
    { plane: 'front', canvas: f },
  ];
}

const NEXT_DOOR = {
  0: '#070c14', 1: '#0f1b2b', 2: '#1a3044', 3: '#2f5063', 4: '#5b8493', 5: '#a7ccd0', 6: '#f4fbf2',
  a: '#4d3a2c', b: '#8d5a2b', c: '#dc9a43', d: '#ffe0a0', e: '#2a1f22', f: '#5d4132',
  n: '#8d5a2b', o: '#c98f66', O: '#c98f66',
};

export const SMALL_MIRACLE: SceneArt = { palette: NEXT_DOOR, paint: () => paint(false) };
export const SMALL_MIRACLE_WON: SceneArt = { palette: NEXT_DOOR, paint: () => paint(true) };
