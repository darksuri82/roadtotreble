import { box, capsule, join, oval, PixelCanvas, poly } from '../../../common/pixelEventScenes/pixelCanvas';
import type { Shape } from '../../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../../common/pixelEventScenes/sceneTypes';
import { bands, HOUSE, photoArt, PHOTO_H, PHOTO_W } from '../../../common/newsPhotos/photoKit';
import type { ChroniclePicture } from '../pictureTypes';

/** paints something with a dark edge of one dot around it, like the men have */
function edged(c: PixelCanvas, draw: (t: PixelCanvas) => void, ink = '0'): void {
  const t = new PixelCanvas(PHOTO_W, PHOTO_H);
  draw(t);
  for (let y = 0; y < PHOTO_H; y++)
    for (let x = 0; x < PHOTO_W; x++)
      if (!t.at(x, y) && (t.at(x - 1, y) || t.at(x + 1, y) || t.at(x, y - 1) || t.at(x, y + 1))) c.px(x, y, ink);
  c.blit(t, 0, 0);
}

/** a big silver cup: `x` its middle, `y` its rim, `w` the bowl, `h` down to the foot */
function cup(c: PixelCanvas, x: number, y: number, w: number, h: number): void {
  const r = (w - 1) / 2;
  const bowl = Math.round(h * 0.62);
  edged(c, (t) => {
    for (const s of [-1, 1]) t.fill(oval(x + 0.5 + s * r, y + 19, 12, 15), s < 0 ? '7' : '5').fill(oval(x + 0.5 + s * r, y + 19, 8, 11), '');
    for (let j = 0; j < bowl; j++) {
      const half = Math.max(5, Math.round(r * Math.sqrt(1 - (j / bowl) ** 2.4)));
      t.rect(x - half, y + j, half * 2 + 1, 1, '6').rect(x + Math.ceil(half * 0.25), y + j, half - Math.ceil(half * 0.25) + 1, 1, '5').rect(x - half + 4, y + j, Math.max(1, Math.round(half / 5)), 1, '8');
    }
    t.rect(x - r - 2, y, w + 4, 4, '7').rect(x + 8, y, r - 6, 4, '6');
    t.rect(x - 4, y + bowl, 9, h - bowl - 9, '6').rect(x + 1, y + bowl, 4, h - bowl - 9, '5').rect(x - 9, y + bowl + 5, 19, 5, '7').rect(x + 3, y + bowl + 5, 7, 5, '5');
    t.rect(x - 17, y + h - 9, 35, 4, '7').rect(x - 21, y + h - 5, 43, 5, '3').rect(x - 21, y + h - 5, 43, 1, '5');
  });
}

/** clouds with a lit upper edge: every puff once in the light ink, then all of them a little lower in the base ink */
function clouds(c: PixelCanvas, puffs: readonly (readonly [x: number, y: number, rx: number, ry: number])[], light: string, base: string, dx = 1, dy = 2): void {
  for (const [x, y, rx, ry] of puffs) c.fill(oval(x, y, rx, ry), light);
  for (const [x, y, rx, ry] of puffs) c.fill(oval(x + dx, y + dy, rx, ry), base);
}

/** only what lies inside the box */
const clip = (s: Shape, x0: number, y0: number, x1: number, y1: number): Shape => ({ x0: Math.max(s.x0, x0), y0: Math.max(s.y0, y0), x1: Math.min(s.x1, x1), y1: Math.min(s.y1, y1), has: (x, y) => x >= x0 && y >= y0 && x < x1 && y < y1 && s.has(x, y) });

/** a man of the board in a dark coat who looks up, head laid back; `dir` is where his nose points, `y` the top of his head */
function gazer(c: PixelCanvas, x: number, y: number, dir: 1 | -1, look: 'grey' | 'hat' | 'bun' | 'plain', foot = PHOTO_H, rim = '5'): void {
  // a profile that looks straight ahead, tipped back by forty degrees
  const at = (u: number, v: number) => [x + dir * (u * 0.77 + v * 0.64), y + 8 - u * 0.64 + v * 0.77] as const;
  const face = (list: readonly (readonly [number, number])[]) => poly(list.map(([u, v]) => at(u, v)));
  edged(c, (t) => {
    t.fill(poly([[x - 5, y + 15], [x + 5, y + 15], [x + 11, y + 18], [x + 13, y + 26], [x + 13, foot], [x - 13, foot], [x - 13, y + 26], [x - 11, y + 18]]), '0');
    t.rect(x - 4, y + 10, 8, 7, '0').fill(oval(x, y + 8, 7.6, 7.6), '0').fill(face([[2, -7.5], [7, -5], [7.5, -1.5], [11.5, 2], [8, 3.4], [8.6, 6.5], [6, 9], [0, 8]]), '0');
    if (look === 'grey') { const skull = oval(x, y + 8, 7.6, 7.6); const hair = face([[-9, -3], [-4, -3], [-4, 3.5], [-9, 3.5]]); t.fill({ ...skull, has: (u, v) => skull.has(u, v) && hair.has(u, v) }, '6'); }
    if (look === 'bun') t.fill(oval(...at(-8, -4), 4, 4), '0');
    if (look === 'bun') for (let i = -4; i < 5; i += 2) t.px(x + i, y + 16 + (Math.abs(i) < 3 ? 1 : 0), '8');
    else t.rect(x - 3, y + 16, 7, 2, '7');
  }, rim);
  // the bowler hat is about to go
  if (look === 'hat') edged(c, (t) => t.fill(face([[-6, -10.5], [6, -10.5], [6, -8.3], [-6, -8.3]]), '0').fill(face([[-4, -10], [4, -10], [4, -14], [2, -16.5], [-2, -16.5], [-4, -14]]), '0').fill(face([[-4, -10.5], [4, -10.5], [4, -12.3], [-4, -12.3]]), 'P'), rim);
}

/** one of two gentlemen in top hats who hold a bar with great care; `dir` is where he looks, the bar is 16 above his soles */
function barHolder(c: PixelCanvas, x: number, foot: number, dir: 1 | -1, band: string, rim = '5'): void {
  const X = (v: number, w = 1) => (dir > 0 ? x + v : x - v - w);
  const P2 = (list: readonly (readonly [number, number])[]) => poly(list.map(([u, v]) => [x + dir * u, foot + v] as const));
  edged(c, (t) => {
    t.rect(X(-5, 4), foot - 19, 4, 19, '0').rect(X(2, 4), foot - 19, 4, 19, '0').rect(X(-5, 7), foot - 2, 7, 2, '0').rect(X(2, 7), foot - 2, 7, 2, '0');
    t.fill(P2([[-7, -18], [-8, -34], [-3, -40], [6, -40], [9, -34], [7, -17]]), '0').fill(P2([[-6, -30], [-13, -8], [-8, -8], [-2, -18]]), '0');
    // the head bowed over his duty
    t.fill(oval(x + dir * 7, foot - 43, 6, 6), '0').rect(X(12, 3), foot - 42, 3, 3, '0').rect(X(10, 5), foot - 38, 5, 2, '7').rect(X(3, 5), foot - 38, 5, 2, '7');
    t.fill(P2([[-1, -47], [16, -44], [16, -46], [-1, -49]]), '0').fill(P2([[0, -48], [12, -46], [14, -58], [2, -60]]), '0').fill(P2([[1, -49], [12, -47], [12, -50], [1, -52]]), band);
    t.fill(capsule(x + dir * 2, foot - 33, 3.5, x + dir * 9, foot - 23, 3), '0').fill(capsule(x + dir * 9, foot - 23, 3, x + dir * 16, foot - 17, 2.5), '0');
  }, rim);
  c.rect(X(15, 5), foot - 18, 5, 5, '8');
}

/** a coach on the road far away, looking to the right */
function farCoach(c: PixelCanvas, x: number, foot: number, w: number, h: number, ink: string, flip = false): void {
  c.rect(x, foot - h, w, h, ink).rect(x, foot - h, w, 1, '8');
  const win = Math.max(1, Math.round(h * 0.34));
  c.rect(x + 1, foot - h + 2, w - 2, win, '1').rect(flip ? x : x + w - 2, foot - h + 2, 2, win + 1, '2');
  if (h > 5) c.rect(x + 3, foot - 1, 3, 2, '0').rect(x + w - 6, foot - 1, 3, 2, '0');
}

/** a fir on the slope with its long blue shadow */
function fir(c: PixelCanvas, x: number, foot: number, h: number): void {
  c.tint(poly([[x, foot - 2], [x, foot + 2], [x - h * 1.5, foot + 7], [x - h * 1.5, foot + 5]]), { G: 'h', H: 'h' });
  c.rect(x - 1, foot - 2, 2, 3, 'd').fill(poly([[x, foot - h], [x + h * 0.32, foot - 1], [x - h * 0.32, foot - 1]]), 'g').fill(poly([[x, foot - h], [x + h * 0.32, foot - 1], [x + 1, foot - 1]]), 'h');
}

const BREATH = ['..77...', '.7777..', '7777777', '.77777.'];

/** the cock on the church tower, his neck turned to whoever flies past */
const COCK = [
  '....rr.rr.....................',
  '....rrrrrr..............yyy...',
  '....yyyyyy...........yyyyyyy..',
  '...yyyyyyyy.........yybbbbyyy.',
  '...y00yyyyy........yybyyyybyyy',
  '.bbyy0yyyyy.......yybyyyyyybyy',
  'bbbyyyyyyyyy......yybyybbbyyby',
  '..byyyyyyyyy.....yybyybyyybyby',
  '..rryyyyyyyyy...yyybyybyyybyyy',
  '..rryyyyyyyyyyyyyyybyyyyyyybb.',
  '...r.yyyyyyyyyyyyyyybyyyyyyy..',
  '.....yyyyybbbbbyyyyyybbbyy....',
  '.....yyyybbyyyybbyyyyyyyy.....',
  '.....yyyyybbyyyybbbyyyyy......',
  '......yyyyybbbbbbbyyyyy.......',
  '.......yyyyyyyyyyyyyyy........',
  '........byyyyyyyyyyyb.........',
  '..........bbyyyyybb...........',
  '.............b..b.............',
  '.............b..b.............',
  '............bbbbbb............',
];

const LETTUCE = [
  '.....ww.www.ww.....',
  '..ww.wwwwwwwww.ww..',
  '.wwwwwwww8wwwwwwww.',
  '..wwHwwww8wwwwHwww.',
  '.wwwwHwww8wwwHwww..',
  'wwwwwwHww8wwHwwwww.',
  '.wwwwwwHw8wHwwwwwww',
  '..wHwwww888wwwwHww.',
  '.wwwHwww888wwwHwww.',
  '.wwwwHHw888wHHwwww.',
  '..wwwwwH888Hwwwww..',
  '..ww.www888www.ww..',
  '.....www888www.....',
  '......ww888ww......',
  '........888........',
  '........888........',
];

export const SMALL_MIRACLE_PICTURES = {
  // a tractor with hay, a goat and the whole team in front, and nobody on this mountain gets past it
  tractor_queue: {
    label: '염소와 선수단을 태운 트랙터 뒤로 산길 끝까지 밀린 고급 버스들',
    art: photoArt((c, f) => {
      bands(c, 0, [['3', 12], ['4', 44]]);
      c.fill(poly([[180, 50], [252, 10], [276, 20], [306, 4], [360, 34], [360, 70], [180, 70]]), '2').fill(poly([[306, 4], [316, 12], [312, 18], [306, 14], [298, 18], [296, 11]]), '7').fill(poly([[252, 10], [260, 16], [254, 20], [246, 18], [244, 15]]), '7');
      // the mountain
      c.fill(poly([[0, 8], [70, 2], [128, 9], [176, 4], [216, 22], [262, 34], [318, 44], [360, 58], [360, 120], [0, 120]]), 'G');
      c.fill(poly([[0, 74], [120, 80], [240, 72], [360, 84], [360, 120], [0, 120]]), 'H');
      c.fill(poly([[216, 22], [262, 34], [318, 44], [360, 58], [360, 70], [300, 56], [240, 42]]), 'h');
      // the road, three bends of it
      const road = (a: readonly [number, number], b: readonly [number, number], w: number) => c.fill(poly([[a[0], a[1]], [b[0], b[1]], [b[0], b[1] + w + 2], [a[0], a[1] + w + 2]]), '2').fill(poly([[a[0], a[1]], [b[0], b[1]], [b[0], b[1] + w], [a[0], a[1] + w]]), '4');
      road([92, 20], [178, 15], 4);
      c.fill(oval(92, 28, 10, 9), '4').fill(oval(94, 28, 6, 4.5), 'G');
      road([92, 32], [254, 40], 5);
      c.fill(oval(256, 50, 15, 11), '4').fill(oval(253, 50, 10, 5), 'G');
      road([0, 64], [256, 54], 7);
      const tones = '76v7x65';
      for (let i = 0; i < 7; i++) farCoach(c, 98 + i * 11, 24 - Math.round(i * 0.65), 9, 5, tones[(i * 3) % 7], true);
      for (let i = 0; i < 9; i++) farCoach(c, 100 + i * 17, 37 + Math.round(i * 0.85), 14, 7, tones[(i * 2 + 1) % 7]);
      for (let i = 0; i < 10; i++) farCoach(c, 8 + i * 25, 70 - Math.round(i * 0.95), 21, 11, tones[(i * 4 + 2) % 7], true);
      for (const [x, y, h] of [[32, 40, 18], [54, 47, 20], [18, 52, 18], [204, 36, 14], [300, 74, 20], [326, 82, 24], [348, 74, 20], [282, 88, 18], [178, 92, 16], [118, 94, 16]] as const) fir(c, x, y, h);
      // our road, with a milestone
      c.rect(0, 110, 360, 34, '3').rect(0, 110, 360, 2, '5').rect(0, 140, 360, 4, 'h').rect(0, 139, 360, 1, '1');
      c.rect(342, 102, 6, 9, '7').rect(342, 102, 2, 9, '8').rect(342, 104, 6, 2, 'r');
      // the shadows lie to the left, away from the morning sun
      c.fill(poly([[0, 132], [104, 132], [98, 138], [0, 138]]), '1').fill(poly([[112, 132], [326, 132], [318, 138], [104, 138]]), '1');
      // the first coach of the queue
      edged(c, (t) => {
        t.fill(poly([[-2, 72], [87, 72], [95, 76], [101, 104], [102, 128], [-2, 128]]), '5').rect(-2, 72, 89, 3, '8').rect(-2, 75, 92, 2, '6').rect(-2, 113, 104, 15, '4').rect(-2, 106, 103, 3, 'v');
        t.rect(0, 79, 26, 21, '1').rect(29, 79, 27, 21, '1').rect(59, 79, 14, 21, '1').fill(poly([[77, 79], [94, 79], [98, 102], [77, 102]]), '5');
        t.fill(poly([[6, 79], [14, 79], [7, 100], [-1, 100]]), '3').fill(poly([[44, 79], [52, 79], [45, 100], [37, 100]]), '3');
        t.rect(95, 114, 7, 5, 'a').rect(88, 113, 1, 15, '3').rect(56, 102, 1, 26, '3');
      });
      // the driver has his chin on the wheel by now
      c.fill(oval(85, 87.5, 4.4, 4.6), '0').rect(80, 82, 10, 3, '0').rect(89, 84, 4, 1, '0').rect(84, 91, 3, 2, '0').fill(poly([[77, 102], [78, 95], [82, 92], [88, 92], [90, 96], [95, 94], [95, 97], [90, 100], [90, 102]]), '0').line(96, 92, 93, 101, '7');
      for (const x of [22, 70]) c.fill(oval(x, 128, 10, 10), '0').fill(oval(x, 128, 5, 5), '6').fill(oval(x, 128, 2, 2), '3');
      // smoke from the tractor
      for (const [x, y, r] of [[305, 78, 4], [297, 71, 5], [286, 65, 6]] as const) c.fill(oval(x, y, r, r - 1), '6');
      // seat and steering wheel
      c.rect(240, 96, 4, 14, '0').line(281, 84, 286, 97, '0', 2).line(284, 91, 292, 101, '0', 2);
      // trailer: hay over the boards
      edged(f, (t) => {
        t.rect(118, 113, 116, 8, 'f').rect(118, 113, 116, 1, 'b').rect(118, 117, 116, 1, 'e').rect(234, 116, 14, 3, '6');
        const heap = join(oval(166, 113, 14, 10), oval(184, 112, 16, 13), oval(206, 112, 17, 12), oval(224, 113, 10, 8), oval(152, 114, 9, 6));
        t.fill(clip(heap, 0, 0, 360, 113), 'b');
        for (let i = 0; i < 36; i++) { const x = 146 + scatter(i, 5, 84); const y = 101 + scatter(i, 9, 11); if (heap.has(x, y) && heap.has(x + 4, y)) t.rect(x, y, 4, 1, i % 3 ? 'y' : 'f'); }
      });
      for (const x of [146, 208]) f.fill(oval(x, 126, 9, 9), '0').fill(oval(x, 126, 5, 5), 'b').fill(oval(x, 126, 2, 2), 'e');
      // the tractor
      edged(f, (t) => {
        t.rect(312, 78, 4, 18, '2').rect(311, 76, 6, 2, '3');
        t.rect(286, 96, 42, 18, 'r').rect(286, 96, 42, 2, 'x').rect(286, 109, 42, 5, 'c').rect(326, 98, 4, 14, '6').rect(328, 98, 2, 14, '5').rect(270, 108, 20, 8, 'c').rect(324, 93, 5, 4, 'a');
        for (let x = 294; x < 322; x += 5) t.rect(x, 101, 2, 6, 'c');
        t.fill(clip(oval(258, 118, 25, 24), 236, 90, 284, 112), 'r').fill(clip(oval(258, 120, 23, 22), 236, 90, 284, 112), 'c');
      });
      f.fill(oval(258, 118, 20, 20), '0').fill(oval(258, 118, 13, 13), 'b').fill(oval(258, 118, 10, 10), 'f').fill(oval(258, 118, 4, 4), 'y');
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; f.rect(Math.round(257 + Math.cos(a) * 18), Math.round(117 + Math.sin(a) * 18), 2, 2, '3'); }
      f.fill(oval(316, 126, 12, 12), '0').fill(oval(316, 126, 7, 7), 'b').fill(oval(316, 126, 3, 3), 'y');
      // the goat looks the coach in the eye and chews
      edged(f, (t) => {
        t.rect(127, 97, 16, 9, '7').rect(128, 104, 14, 2, '6').rect(142, 95, 2, 5, '7').rect(124, 92, 6, 10, '7').rect(118, 88, 9, 7, '7').rect(115, 91, 5, 4, '7').rect(118, 95, 2, 5, '8').rect(126, 89, 4, 2, '6');
        t.rect(122, 83, 2, 5, 'b').rect(123, 82, 4, 2, 'b').rect(126, 83, 2, 2, 'b');
        for (const x of [127, 131, 137, 141]) t.rect(x, 105, 2, 8, x % 2 ? '7' : '6');
      });
      f.px(120, 90, '0').px(121, 90, '0').rect(111, 94, 5, 1, 'y');
    }),
    people: [
      { who: 'manager', x: 254, footY: 123, side: true, arm: 'point' },
      { who: 4, shirt: 'ours', x: 222, footY: 126, action: 'corner_arm_raise_signal', frame: 4, view: 3, faceMood: 'joy', shadow: false, within: [140, 40, 110, 72] },
      { who: 9, shirt: 'ours', x: 160, footY: 128, action: 'celebrate_point_sky', frame: 1, view: 3, faceMood: 'joy', shadow: false, within: [140, 40, 110, 72] },
      { who: 'star', shirt: 'own', x: 191, footY: 124, action: 'corner_arm_raise_signal', frame: 6, view: 3, faceMood: 'joy', shadow: false, within: [140, 40, 110, 72] },
    ],
  },

  // nobody knows how the tortoise got up there, but there it sits
  flagpole_tortoise: {
    label: '깃대 꼭대기에 올라간 거북이와 올려다보는 이사들',
    art: {
      ...photoArt((c, f) => {
        bands(c, 0, [['4', 110], ['5', 34]]);
        c.rect(60, 34, 34, 4, '5').rect(68, 31, 18, 3, '5').rect(300, 62, 40, 4, '5').rect(312, 59, 16, 3, '5');
        for (let i = 0; i < 20; i++) c.fill(oval(i * 20 - 4, 126, 14, 8 + scatter(i, 4, 6)), i % 2 ? 'g' : 'h');
        c.rect(0, 126, 360, 18, 'h');
        // the clubhouse, a small one
        c.rect(26, 98, 84, 32, 'f').rect(26, 128, 84, 2, 'd');
        for (let y = 102; y < 128; y += 5) c.rect(26, y, 84, 1, 'e');
        c.fill(poly([[18, 99], [36, 80], [100, 80], [118, 99]]), 'c').rect(18, 98, 100, 2, '0').rect(84, 74, 7, 10, 'c').rect(83, 73, 9, 2, '0');
        c.rect(60, 105, 15, 25, '1').rect(62, 107, 11, 10, '6').rect(34, 106, 17, 13, '7').rect(36, 108, 13, 9, '2').rect(84, 106, 17, 13, '7').rect(86, 108, 13, 9, '2').rect(42, 106, 1, 13, '7').rect(92, 106, 1, 13, '7');
        // the pole
        c.rect(213, 28, 5, 116, '0').rect(214, 28, 3, 116, '7').rect(216, 28, 1, 116, '6');
        // the flag
        edged(c, (t) => {
          for (let i = 0; i < 46; i++) { const d = Math.round(Math.sin(i / 8) * 2); t.rect(219 + i, 40 + d, 1, 26, 'P').rect(219 + i, 49 + d, 1, 8, 'S').rect(219 + i, 57 + d, 1, 9, 'p'); }
        });
        edged(c, (t) => t.fill(oval(215.5, 31, 5, 5), 'y').rect(212, 28, 3, 3, 'a').rect(214, 34, 5, 1, 'b'));
        // the tortoise enjoys the view
        edged(c, (t) => {
          t.rect(205, 20, 5, 6, 'w').rect(220, 20, 5, 6, 'w').rect(203, 24, 5, 2, 'w').rect(219, 24, 5, 2, 'w').fill(poly([[227, 18], [234, 21], [227, 21]]), 'w');
          t.fill(capsule(204, 17, 2.4, 198, 10, 2.4), 'w').fill(oval(196, 9, 4.6, 3.8), 'w');
          t.fill(clip(oval(215.5, 20, 13, 14), 190, 0, 240, 19), 'f').rect(202, 18, 27, 3, 'b');
        });
        for (const [x, y, w] of [[212, 8, 7], [206, 12, 5], [213, 13, 6], [221, 12, 5]] as const) c.rect(x, y, w, 4, 'b').rect(x, y, w, 1, 'y');
        c.px(194, 8, '0').px(194, 9, '0');
        // three gentlemen of the board, one of them with an offer
        gazer(f, 176, 107, 1, 'plain');
        gazer(f, 262, 111, -1, 'grey');
        gazer(f, 312, 104, -1, 'hat');
        edged(f, (t) => t.fill(capsule(186, 130, 3.5, 193, 112, 3), '0').fill(capsule(193, 112, 3, 193, 100, 2.5), '0'), '5');
        edged(f, (t) => t.art(184, 81, LETTUCE));
      }),
      palette: { ...HOUSE, w: '#7f9d55' },
    },
    people: [{ who: 'manager', x: 138, footY: 164, pose: 'arms_crossed_smug', expression: 'smug_wink' }],
  },

  // the bar was at the height of their knees, he meets the weathercock on the church tower
  low_bar: {
    label: '무릎 높이 막대를 교회 첨탑 높이로 뛰어넘는 감독과 놀란 수탉 풍향계',
    when: (s) => !!s.beaten,
    art: photoArt((c) => {
      bands(c, 0, [['2', 26], ['3', 46], ['4', 72]]);
      for (const [x, y] of [[26, 14], [70, 34], [112, 10], [226, 20], [346, 12], [38, 52], [250, 48]] as const) c.px(x, y, '6');
      // the village, far below
      c.fill(poly([[0, 104], [60, 92], [150, 100], [260, 90], [360, 98], [360, 144], [0, 144]]), 'g');
      for (const [x, y, w, h] of [[4, 100, 30, 14], [112, 101, 28, 12], [150, 97, 22, 15], [198, 100, 30, 13]] as const) {
        c.rect(x, y, w, h, '1').fill(poly([[x - 3, y + 1], [x + 4, y - 8], [x + w - 4, y - 8], [x + w + 3, y + 1]]), 'c').rect(x + 5, y + 4, 4, 5, 'y').rect(x + w - 9, y + 4, 4, 5, x % 4 ? '2' : 'y');
      }
      for (const [x, y, r] of [[38, 108, 8], [80, 104, 11], [98, 108, 8], [144, 108, 7], [186, 106, 10], [262, 104, 11]] as const) c.fill(oval(x, y, r, r - 1), 'h');
      c.rect(0, 112, 360, 32, 'h').rect(0, 112, 360, 1, 'G');
      // the church tower: spire, bell, clock
      c.rect(336, 96, 24, 48, '1').fill(poly([[330, 98], [346, 76], [360, 76], [360, 98]]), '0').rect(346, 76, 14, 1, '3').fill(join(oval(350, 110, 4, 5), box(346, 110, 8, 16)), 'b');
      c.rect(276, 80, 58, 64, '1').rect(276, 80, 4, 64, '5').rect(272, 78, 66, 4, '3').rect(272, 78, 66, 1, '6').rect(274, 108, 62, 3, '3').rect(274, 108, 62, 1, '5');
      c.fill(poly([[272, 78], [305, 37], [338, 78]]), '0').fill(poly([[272, 78], [305, 37], [291, 78]]), '4');
      c.fill(join(oval(306, 91, 7, 6), box(299, 91, 14, 13)), 'y').fill(join(oval(306, 94, 4, 4), box(301, 97, 10, 3)), '0').rect(305, 100, 2, 2, '0');
      c.fill(oval(306, 125, 9, 9), '0').fill(oval(306, 125, 8, 8), '7').rect(305, 119, 2, 7, '0').rect(305, 124, 6, 2, '0');
      // its weathercock, brass, wide awake
      c.rect(304, 29, 2, 12, '7').rect(290, 33, 30, 2, 'b').rect(288, 31, 2, 6, 'b').rect(320, 32, 3, 4, 'y');
      // a mat that was meant for a smaller jump, his shadow on it
      edged(c, (t) => t.fill(poly([[134, 129], [188, 129], [194, 136], [128, 136]]), '5').rect(128, 136, 66, 4, '4'));
      c.fill(oval(161, 132.5, 14, 2.6), '3');
      // and up he went
      for (const [x, y, h] of [[150, 74, 9], [160, 72, 18], [170, 75, 7]] as const) c.rect(x, y, 1, h, '6');
      // the bar and the two who look after it
      edged(c, (t) => { for (let i = 0; i < 17; i++) t.rect(78 + i * 10, 123, 10, 3, i % 2 ? '8' : 'r'); });
      barHolder(c, 64, 141, 1, 'P');
      barHolder(c, 262, 141, -1, 'S');
      edged(c, (t) => t.art(289, 7, COCK));
    }),
    people: [{ who: 'manager', x: 160, footY: 64, pose: 'arms_up_cheer', expression: 'cheer_grin', shadow: false }],
  },

  // they were asked to climb the hill with the little flag
  flag_below: {
    label: '구름 위 산꼭대기에서 목표였던 낮은 언덕을 내려다보는 감독과 선수들',
    when: (s) => !!s.beaten,
    art: photoArt((c, f) => {
      bands(c, 0, [['2', 26], ['3', 30], ['4', 22], ['v', 10], ['x', 30]]);
      for (const [x, y] of [[30, 12], [84, 24], [130, 8], [176, 20], [312, 10], [340, 26], [62, 34]] as const) c.px(x, y, '6');
      c.fill(oval(40, 88, 17, 17), 'y').fill(oval(40, 88, 14, 14), 'a');
      clouds(c, [[-2, 102, 20, 12], [24, 104, 16, 10], [48, 101, 18, 9], [74, 104, 16, 12], [98, 102, 14, 13], [124, 104, 18, 9], [150, 102, 14, 12], [174, 104, 18, 13], [200, 103, 14, 10], [224, 104, 18, 12], [306, 104, 16, 12], [330, 102, 14, 14], [354, 104, 18, 11]], 'x', '3', 1, 2);
      c.rect(0, 102, 360, 42, '3');
      // the hill they were asked to climb
      c.fill(oval(100, 134, 54, 24), 'H').fill(oval(106, 136, 50, 23), 'G');
      edged(c, (t) => t.rect(82, 88, 2, 26, '7').rect(84, 88, 16, 10, 'P').rect(84, 91, 16, 3, 'S'));
      edged(c, (t) => {
        t.rect(110, 105, 24, 2, '7').rect(112, 107, 2, 7, '5').rect(130, 107, 2, 8, '5');
        t.rect(115, 98, 14, 7, '8').rect(115, 100, 14, 2, 'r').rect(118, 94, 8, 4, '8').rect(118, 96, 8, 1, 'r').rect(121, 91, 2, 3, 'y');
      });
      // the peak
      const rock = poly([[208, 144], [214, 126], [222, 116], [221, 98], [230, 88], [228, 80], [298, 80], [302, 94], [314, 104], [318, 122], [330, 132], [336, 144]]);
      c.fill(rock, '2').fill(poly([[208, 144], [214, 126], [222, 116], [221, 98], [230, 88], [228, 80], [250, 80], [244, 96], [250, 108], [238, 126], [242, 144]]), 'v').fill(poly([[268, 80], [284, 96], [278, 112], [296, 128], [300, 144], [282, 144], [270, 126], [262, 104]]), '1');
      c.fill(poly([[228, 80], [298, 80], [300, 86], [288, 84], [280, 90], [268, 85], [256, 91], [246, 85], [238, 90], [230, 87]]), '7');
      clouds(f, [[-2, 138, 22, 18], [24, 136, 17, 14], [48, 142, 20, 14], [76, 138, 18, 13], [102, 142, 20, 13], [130, 137, 20, 16], [156, 141, 16, 13], [180, 136, 19, 17], [208, 141, 20, 13], [234, 138, 16, 14], [260, 142, 20, 13], [288, 139, 18, 14], [314, 135, 20, 19], [340, 140, 18, 15], [362, 134, 20, 18]], '6', '4', 1, 2);
      f.rect(0, 142, 360, 2, '4');
      // his telescope
      const tube = (from: number, to: number, r: number) => poly([[from, -r], [to, -r], [to, r], [from, r]].map(([u, v]) => [229 - u * 0.85 + v * 0.53, 46 + u * 0.53 + v * 0.85] as const));
      edged(f, (t) => t.fill(tube(0, 8, 1.3), 'b').fill(tube(8, 16, 2.4), 'y').fill(tube(16, 26, 3.6), 'b').fill(tube(18, 20, 3.6), 'y').fill(tube(24, 26, 4), '7'));
      f.fill(tube(7, 8, 1.6), '0').fill(tube(15, 16, 2.6), '0');
    }),
    people: [
      { who: 5, shirt: 'ours', x: 284, footY: 84, action: 'react_hands_on_head', frame: 1, view: 1, flip: true, shadow: false },
      { who: 'star', shirt: 'own', x: 262, footY: 85, action: 'idle', frame: 1, view: 1, flip: true, faceMood: 'joy', shadow: false },
      { who: 'manager', x: 238, footY: 84, side: true, arm: 'plead', flip: true },
    ],
  },

  // the plan was the short dotted line
  runaway_chart: {
    label: '종이를 벗어나 창밖까지 뻗은 성적 그래프',
    when: (s) => !!s.beaten,
    art: photoArt((c, f) => {
      c.rect(0, 0, 360, 144, '3').rect(0, 0, 360, 14, '1').rect(0, 13, 360, 1, '1').rect(0, 14, 360, 4, '4').rect(0, 18, 360, 1, '2');
      c.rect(0, 92, 360, 3, '4').rect(0, 95, 360, 21, '2').rect(0, 116, 360, 28, 'e').rect(0, 116, 360, 2, 'd');
      for (let x = 20; x < 360; x += 48) c.rect(x, 99, 38, 13, '3').rect(x, 99, 38, 1, '4');
      for (let x = 0; x < 360; x += 36) c.rect(x, 118, 1, 26, 'd');
      // winter light from the window
      c.tint(poly([[206, 118], [304, 118], [250, 144], [140, 144]]), { e: 'f', d: 'e' });
      // the window
      c.rect(248, 22, 90, 62, '7').rect(251, 25, 84, 56, '6').rect(251, 62, 84, 19, '5').rect(251, 66, 84, 15, '4');
      for (const [x, w, h] of [[251, 18, 12], [272, 24, 18], [300, 16, 10], [318, 17, 16]] as const) c.rect(x, 81 - h, w, h, '3');
      c.rect(244, 84, 98, 3, '7').rect(244, 87, 98, 1, '1');
      c.fill(poly([[248, 22], [234, 16], [234, 92], [248, 84]]), '7').fill(poly([[246, 26], [236, 21], [236, 86], [246, 81]]), '5').rect(236, 52, 11, 2, '7');
      // the plan on its easel
      c.line(48, 82, 36, 130, 'f', 3).line(96, 82, 108, 130, 'f', 3).rect(70, 84, 3, 40, 'f');
      edged(c, (t) => t.rect(34, 36, 76, 52, '6').rect(34, 36, 76, 2, '7').rect(30, 88, 84, 4, 'f').rect(64, 31, 16, 6, 'b'));
      c.rect(41, 43, 2, 39, '2').rect(41, 80, 62, 2, '2');
      for (let i = 0; i < 7; i++) c.rect(50 + i * 8, 76 - (i >> 1), 4, 2, '2');
      // and what became of it
      const way = [[46, 72], [55, 60], [64, 65], [76, 48], [84, 54], [98, 38], [108, 46], [124, 24], [134, 30], [146, 6], [214, 6], [224, 34], [234, 27], [257, 66], [271, 53], [281, 60], [297, 45], [306, 51], [325, 36]] as const;
      edged(c, (t) => way.slice(1).forEach(([x, y], i) => t.fill(capsule(way[i][0], way[i][1], 2.4, x, y, 2.4), 'P')), '0');
      for (const [x, y, h] of [[64, 67, 5], [84, 56, 4], [134, 33, 8], [158, 9, 6], [188, 9, 9], [224, 37, 5]] as const) c.rect(x, y, 2, h, 'P').rect(x - 1, y, 1, h, '0').rect(x + 2, y, 1, h, '0').rect(x, y + h, 2, 1, '0');
      // the first sparrow has moved in
      edged(c, (t) => t.fill(oval(320, 30, 6, 4.5), 'f').fill(oval(325, 27, 3.4, 3.4), 'f').rect(322, 30, 4, 3, '7').rect(311, 29, 5, 2, 'e').rect(315, 29, 6, 2, 'e').rect(328, 27, 2, 1, 'y'));
      c.px(326, 26, '0');
      // the board at its table
      for (const x of [226, 270, 314]) edged(c, (t) => t.rect(x - 11, 98, 26, 30, 'c').rect(x - 11, 98, 26, 2, 'v'));
      gazer(c, 222, 88, -1, 'grey', 130);
      gazer(c, 266, 91, -1, 'bun', 130);
      gazer(c, 310, 89, -1, 'plain', 130);
      edged(c, (t) => t.rect(192, 121, 168, 5, 'f').rect(192, 121, 168, 1, 'b').rect(196, 126, 164, 18, 'd').rect(202, 130, 72, 14, 'e').rect(282, 130, 72, 14, 'e'));
      c.rect(238, 118, 14, 3, '7').rect(288, 119, 10, 2, '7');
      // paint, and a brush that has earned a rest
      edged(f, (t) => t.rect(168, 122, 14, 12, '6').rect(168, 122, 3, 12, '7').rect(168, 122, 14, 3, 'P').rect(172, 125, 2, 5, 'P').line(176, 122, 184, 109, 'b', 2));
    }),
    people: [{ who: 'manager', x: 146, footY: 132, pose: 'arms_crossed_smug' }],
  },

  // a flower has come up through the asphalt, and in the morning sun it is taller than the floodlights
  asphalt_flower: {
    label: '아스팔트를 뚫고 핀 꽃과 조명탑보다 높은 꽃 그림자',
    art: photoArt((c, f) => {
      bands(c, 0, [['3', 22], ['4', 84]]);
      for (let i = 0; i < 12; i++) c.rect(i * 13 - 4, 90 - scatter(i, 4, 14), 13, 26, i % 2 ? 'u' : '2').rect(i * 13 - 4, 90 - scatter(i, 4, 14), i % 2 ? 4 : 0, 26, 'v');
      // the back wall of the stand in the low sun
      c.rect(138, 6, 222, 100, 'v').rect(298, 6, 62, 100, '3').rect(134, 2, 226, 10, '3').rect(134, 2, 226, 1, '6').rect(134, 11, 226, 1, '2');
      for (let x = 158; x < 290; x += 34) c.rect(x, 12, 2, 92, 'c');
      c.rect(138, 40, 160, 2, 'c').rect(138, 74, 160, 2, 'c').rect(298, 40, 62, 2, '2').rect(298, 74, 62, 2, '2').rect(138, 100, 222, 5, '2').rect(330, 12, 2, 92, '2');
      c.rect(138, 12, 3, 93, 'x');
      // the mast in front of it
      c.rect(282, 34, 4, 72, '7').rect(285, 34, 1, 72, '4');
      c.rect(272, 22, 24, 13, '0').rect(273, 23, 22, 11, '6');
      for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) c.rect(274 + i * 5, 24 + j * 5, 4, 4, '8');
      // the dusty forecourt and the clean lane of the sweeper, which bows around the flower
      c.rect(0, 105, 360, 39, '3').rect(0, 105, 360, 1, '1');
      for (let i = 0; i < 90; i++) c.rect(scatter(i, 7, 358), 107 + scatter(i, 11, 36), 2, 1, i % 4 ? '4' : 'f');
      const lane = (d: number, ink: string) => { c.rect(0, 124 + d, 360, 16 - d * 2, ink); c.fill(oval(79, 138, 64 - d, 28 - d), ink); };
      lane(0, '4');
      lane(1, '2');
      for (const [x, w] of [[2, 14], [150, 44], [214, 30], [262, 40]] as const) c.rect(x, 129, w, 1, '3').rect(x + 6, 134, w - 4, 1, '3');
      const island = (d: number) => clip(oval(79, 139, 43 - d, 13 - d), 0, 0, 360, 144);
      c.fill(island(0), '4').fill(island(1), '3');
      for (let i = 0; i < 30; i++) { const x = 38 + scatter(i, 17, 82); const y = 127 + scatter(i, 13, 16); if (island(2).has(x, y)) c.rect(x, y, 2, 1, i % 3 ? '5' : 'b'); }
      // the shadow over the ground and up the wall
      const wall = { v: 'u', c: '2', 2: '1' };
      c.tint(poly([[76, 138], [84, 138], [236, 105], [218, 105]]), { 2: '1', 3: '2', 4: '2', 5: '2', b: '2', f: '2' });
      c.tint(poly([[168, 124], [184, 124], [244, 110], [234, 109]]), { 2: '1', 3: '2', 4: '2', 5: '2', b: '2', f: '2' });
      const bloom = (x: number, y: number, r: number, petal: number) => join(...Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2 + 0.39; return capsule(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7, petal - 1, x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2, petal); }), oval(x, y, r * 0.7, r * 0.7));
      c.tint(join(bloom(228, 46, 21, 7), poly([[224, 56], [231, 56], [234, 105], [221, 105]]), poly([[226, 92], [204, 76], [196, 82], [222, 100]]), poly([[230, 86], [252, 68], [258, 76], [233, 96]])), wall);
      // the sweeper itself, on its way home
      f.rect(276, 135, 78, 2, '1');
      edged(f, (t) => {
        t.fill(join(oval(290, 104, 10, 10), oval(306, 104, 10, 10), box(280, 104, 36, 22), box(290, 94, 16, 12)), 'b').rect(289, 94, 18, 2, 'y').rect(287, 104, 3, 14, 'f').rect(297, 104, 3, 14, 'f');
        t.fill(poly([[316, 95], [329, 95], [338, 107], [342, 112], [342, 128], [316, 128]]), 'b').rect(280, 120, 62, 3, 'f').fill(poly([[319, 98], [328, 98], [335, 108], [335, 111], [319, 111]]), '2').rect(320, 90, 7, 5, 'x').rect(339, 114, 3, 4, 'a');
        t.fill(oval(327, 129, 7, 7), '0').fill(oval(292, 129, 7, 7), '0');
      });
      f.fill(oval(327, 129, 3, 3), '5').fill(oval(292, 129, 3, 3), '5');
      // its round brush, on the ground in front
      f.line(338, 122, 346, 128, '0', 3);
      edged(f, (t) => t.fill(poly([[341, 126], [351, 126], [354, 136], [338, 136]]), 'y').rect(341, 126, 10, 2, '6'));
      for (const x of [341, 344, 347, 350]) f.rect(x, 129, 1, 7, 'b');
      // cracks
      for (const [ax, ay, bx, by] of [[76, 136, 60, 130], [60, 130, 50, 133], [80, 136, 96, 131], [96, 131, 106, 134], [78, 137, 70, 142], [82, 137, 94, 143]] as const) f.line(ax, ay, bx, by, '0', 2);
      edged(f, (t) => {
        t.fill(poly([[76, 137], [82, 137], [80, 80], [76, 80]]), 'H').rect(76, 84, 1, 52, 'G');
        t.fill(poly([[78, 126], [54, 112], [40, 98], [58, 100], [72, 110]]), 'H').line(48, 102, 76, 122, 'G').fill(poly([[80, 118], [104, 104], [118, 88], [100, 90], [84, 104]]), 'H').line(110, 93, 82, 114, 'G');
      });
      // eight flat petals, darker on the side away from the sun
      const petal = (i: number, u0: number, r: number, dark = 0): Shape => {
        const a = (i / 8) * Math.PI * 2 + 0.39;
        const [cos, sin] = [Math.cos(a), Math.sin(a)];
        return { x0: 38, y0: 6, x1: 118, y1: 90, has: (x, y) => { const [dx, dy] = [x + 0.5 - 78, y + 0.5 - 48]; const [u, v] = [(dx * cos + dy * sin - u0) / 11.5, (dy * cos - dx * sin) / r]; return u * u + v * v <= 1 && (!dark || v * (cos > sin * -1 ? -1 : 1) > dark); } };
      };
      for (const i of [1, 3, 5, 7, 0, 2, 4, 6]) edged(f, (t) => t.fill(petal(i, 25, 8.5), 'P').fill(petal(i, 25, 8.5, 0.45), 'p'));
      edged(f, (t) => t.fill(oval(78, 48, 12, 12), 'b').fill(oval(77, 47, 9, 9), 'y'));
    }),
    people: [{ who: 'manager', x: 176, footY: 124, side: true, flip: true }],
  },

  // the board had already booked its holidays
  flamingo_seat: {
    label: '휴가 복장 그대로 경기를 보러 온 이사들과 담요를 덮은 플라밍고 튜브',
    art: {
      ...photoArt((c, f) => {
        c.rect(0, 0, 360, 144, '1').rect(0, 0, 360, 8, '0');
        for (const x of [70, 176, 282]) c.rect(x, 8, 36, 3, 'a');
        c.rect(0, 14, 360, 78, 'e').rect(0, 14, 360, 2, 'f');
        for (let x = 12; x < 360; x += 28) c.rect(x, 16, 1, 76, 'd');
        for (const x of [88, 194, 300]) c.fill(poly([[x - 16, 14], [x + 16, 14], [x + 40, 92], [x - 40, 92]]), 'f');
        // leather seats
        for (let i = 1; i < 6; i++) { const x = 58 + i * 54; edged(c, (t) => t.fill(clip(oval(x, 48, 21, 20), 0, 28, 360, 48), 'c').rect(x - 21, 47, 42, 50, 'c').rect(x - 19, 40, 2, 50, 'v').rect(x - 1, 42, 2, 2, 'd')); }
        const man = (x: number, y: number) => edged(c, (t) => t.fill(oval(x, y + 7, 7, 7.5), '0').rect(x - 3, y + 13, 6, 4, '0').fill(poly([[x - 5, y + 15], [x + 5, y + 15], [x + 15, y + 21], [x + 17, y + 44], [x - 17, y + 44], [x - 15, y + 21]]), '0'), '5');
        const straw = (x: number, y: number) => edged(c, (t) => t.fill(oval(x, y, 15, 3.5), 'y').rect(x - 7, y - 8, 14, 7, 'y').rect(x - 6, y - 9, 12, 1, 'y').rect(x - 7, y - 4, 14, 3, 'P').rect(x - 14, y + 1, 28, 1, 'b'));
        man(112, 46); straw(112, 48);
        // mask and snorkel
        man(166, 42);
        edged(c, (t) => t.rect(158, 46, 16, 8, 'y').rect(160, 47, 12, 6, '6').rect(161, 48, 4, 2, '8').rect(177, 32, 3, 26, 'x').rect(172, 57, 7, 3, 'x'));
        man(220, 46); straw(220, 48);
        // a rubber ring over the coat
        edged(c, (t) => t.fill(oval(220, 80, 24, 9), 'r').rect(196, 77, 8, 7, '8').rect(214, 80, 12, 9, '8').rect(236, 77, 8, 7, '8').fill(oval(220, 77, 15, 4), '0'));
        man(328, 44); straw(328, 46);
        // the flamingo, sitting upright
        edged(c, (t) => {
          t.fill(oval(274, 80, 22, 13), 'w').fill(capsule(288, 74, 6, 290, 52, 5.5), 'w').fill(capsule(290, 52, 5.5, 280, 36, 5.5), 'w').fill(capsule(280, 36, 5.5, 268, 38, 5.5), 'w').fill(capsule(268, 38, 5.5, 266, 44, 5), 'w');
          t.fill(poly([[260, 42], [266, 48], [256, 56], [254, 48]]), '8').fill(poly([[258, 50], [260, 53], [256, 58], [253, 54]]), '0');
        });
        c.rect(268, 37, 3, 3, '0').rect(268, 37, 1, 1, '8');
        // its blanket
        edged(c, (t) => { t.fill(poly([[250, 78], [298, 78], [300, 98], [248, 98]]), '4'); for (let x = 254; x < 298; x += 10) t.rect(x, 78, 3, 20, 'r'); t.rect(250, 84, 49, 2, '7'); });
        // the parapet, snow on it
        c.rect(0, 90, 360, 26, '0').rect(0, 92, 360, 6, 'P').rect(0, 98, 360, 3, 'S').rect(0, 101, 360, 5, 'p').rect(0, 107, 360, 9, '2').rect(0, 89, 360, 3, '7');
        for (let i = 0; i < 12; i++) c.rect(i * 31 + scatter(i, 3, 12), 92, 10 + scatter(i, 5, 8), 1, '7');
        // gloves on the rail
        for (const x of [98, 122, 152, 178, 316, 338]) edged(c, (t) => t.rect(x, 85, 7, 5, '0'), '5');
        c.rect(0, 116, 360, 28, 'g').rect(0, 116, 360, 2, '1');
        for (let x = 0; x < 360; x += 80) c.rect(x, 118, 40, 26, 'h');
        c.rect(0, 139, 360, 2, '7');
        // breath
        for (const [x, y] of [[91, 56], [199, 56], [307, 54]] as const) f.art(x, y, BREATH);
        f.art(182, 24, BREATH).rect(191, 20, 4, 2, '7');
      }, [
        ['hero-pixel-twinkle-slow', (c) => { for (let i = 0; i < 22; i++) c.rect(scatter(i, 21, 356), scatter(i, 23, 130), 1, 1, '7'); }],
      ]),
      palette: { ...HOUSE, w: '#c96f86' },
    },
    people: [{ who: 'manager', x: 40, footY: 134, pose: 'arms_crossed_smug' }],
  },

  // nobody has touched the savings, they are still asleep
  safe_inside: {
    label: '금고 안에서 잠든 돼지 저금통을 깨우지 말라고 손가락을 든 감독',
    when: (s) => !!s.thrift,
    art: {
      ...photoArt((c, f) => {
        // the office outside, warm
        c.rect(0, 0, 360, 144, 'e').fill(poly([[214, 0], [250, 0], [286, 106], [178, 106]]), 'f').fill(oval(232, 22, 22, 13), 'b').rect(0, 106, 360, 38, 'd').fill(oval(232, 114, 52, 7), 'e');
        c.rect(230, 0, 2, 12, '0').fill(poly([[224, 12], [238, 12], [246, 20], [216, 20]]), '0').rect(219, 20, 24, 2, 'a');
        // shelves with the books
        c.rect(172, 40, 26, 64, 'd');
        for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) c.rect(174 + i * 5, 44 + j * 20 + scatter(i + j * 5, 3, 4), 4, 14, '5v4c6'[scatter(i + j * 5, 6, 5)]);
        // the round door, swung open
        c.fill(oval(289, 64, 14, 52), '0').fill(oval(290, 64, 12, 50), '6').fill(oval(293, 64, 9, 42), '5');
        for (const y of [30, 52, 74, 96]) c.rect(272, y, 9, 4, '7').rect(272, y + 3, 9, 1, '4');
        // the accountant drops his pencil
        edged(c, (t) => {
          t.fill(oval(252, 63, 7, 7.5), '0').rect(243, 64, 3, 3, '0').rect(242, 59, 14, 2, '0').rect(249, 69, 6, 4, '0').fill(poly([[245, 72], [258, 72], [264, 78], [262, 98], [244, 98], [241, 78]]), '0').rect(244, 96, 7, 18, '0').rect(254, 96, 7, 18, '0').rect(241, 112, 10, 2, '0').rect(251, 112, 10, 2, '0');
          t.fill(capsule(244, 78, 3, 236, 86, 2.5), '0').fill(capsule(236, 86, 2.5, 233, 80, 2), '0');
        }, 'a');
        edged(c, (t) => t.fill(poly([[248, 82], [264, 80], [265, 93], [249, 95]]), '7').rect(256, 82, 1, 12, '5'));
        edged(c, (t) => t.fill(capsule(229, 94, 1.2, 234, 101, 1.2), 'y').rect(234, 101, 2, 2, '8'));
        // our side: the wall of the safe with its round hole
        const hole = oval(234, 62, 57, 56);
        const wall = (s: Shape, ink: string) => f.fill({ ...s, has: (x, y) => s.has(x, y) && !hole.has(x, y) }, ink);
        wall(poly([[0, 0], [360, 0], [360, 144], [0, 144]]), '2');
        wall(oval(234, 62, 74, 73), '3');
        wall(oval(234, 62, 64, 63), '5');
        wall(oval(234, 62, 59, 58), 'a');
        for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + 0.2; f.rect(Math.round(233 + Math.cos(a) * 69), Math.round(61 + Math.sin(a) * 68), 3, 3, '5'); }
        f.fill(poly([[0, 0], [126, 0], [126, 122], [0, 144]]), '1').rect(126, 0, 2, 122, '0');
        for (const x of [40, 84]) f.rect(x, 0, 1, 130, '0');
        f.rect(0, 44, 126, 1, '0');
        wall(poly([[126, 120], [360, 120], [360, 144], [0, 144], [0, 142]]), '3');
        wall(poly([[126, 120], [360, 120], [360, 122], [126, 122]]), '4');
        wall(poly([[196, 122], [272, 122], [262, 144], [90, 144]]), '5');
        // the pig
        f.fill(oval(72, 136, 60, 6), '0');
        const pig = (t: PixelCanvas) => {
          t.rect(64, 116, 11, 17, 'o').rect(106, 112, 10, 21, 'o');
          t.fill(oval(82, 92, 46, 34), 'o').fill(oval(84, 89, 43, 31), 'w').rect(48, 112, 13, 24, 'w').rect(90, 112, 13, 24, 'w').rect(48, 133, 13, 3, 'o').rect(90, 133, 13, 3, 'o');
          t.fill(oval(44, 88, 23, 22), 'o').fill(oval(46, 86, 20.5, 19.5), 'w');
          t.fill(oval(22, 94, 6, 9), 'o').rect(19, 90, 3, 4, 'd').rect(19, 96, 3, 4, 'd');
          t.fill(poly([[52, 72], [66, 58], [72, 80], [62, 86]]), 'o').fill(poly([[56, 74], [65, 64], [68, 78], [62, 82]]), 'w');
        };
        edged(f, pig);
        f.rect(31, 85, 9, 2, 'd').rect(29, 83, 2, 2, 'd').rect(40, 83, 2, 2, 'd').rect(28, 104, 8, 1, 'd').rect(36, 103, 2, 1, 'd');
        f.rect(84, 60, 18, 2, 'd').rect(84, 62, 18, 1, 'o');
        // light on its back
        for (let y = 62; y < 110; y++) for (let x = 100; x < 132; x++) if (f.at(x, y) === 'o' && oval(82, 92, 46, 34).has(x, y) && !oval(80, 92, 46, 34).has(x, y)) f.px(x, y, 'a');
        edged(f, (t) => t.fill(capsule(125, 88, 1.8, 131, 88, 1.8), 'w').fill(oval(134, 84, 6, 6), 'w').fill(oval(134, 84, 3, 3), '').rect(127, 81, 5, 5, ''));
        // its night cap, long enough to hang over the snout
        edged(f, (t) => {
          const cap = join(poly([[25, 72], [63, 64], [52, 46], [36, 40], [20, 46]]), poly([[36, 40], [20, 46], [8, 62], [10, 74], [16, 74], [18, 64], [30, 54]]));
          t.fill(cap, '4');
          for (let y = 38; y < 76; y++) for (let x = 6; x < 66; x++) if (cap.has(x, y) && (y + (x >> 2)) % 10 < 4) t.px(x, y, '6');
          t.fill(poly([[23, 70], [62, 62], [64, 68], [25, 76]]), '7').fill(oval(13, 77, 4.5, 4.5), '7');
        });
        // nobody has been here for a long time: a web from the ear to the wall, and its owner
        const knot = [68, 58] as const;
        const ends = [[74, 4], [102, 2], [126, 14], [126, 42]] as const;
        for (const [x, y] of ends) f.line(knot[0], knot[1], x, y, '6');
        for (const k of [0.34, 0.56, 0.78]) ends.slice(1).forEach(([x, y], i) => {
          const at = (u: number, v: number) => [Math.round(knot[0] + (u - knot[0]) * k), Math.round(knot[1] + (v - knot[1]) * k)] as const;
          const [a, b] = [at(ends[i][0], ends[i][1]), at(x, y)];
          const mid = [Math.round((a[0] + b[0]) / 2 - 3 * k), Math.round((a[1] + b[1]) / 2 + 4 * k)] as const;
          f.line(a[0], a[1], mid[0], mid[1], '5').line(mid[0], mid[1], b[0], b[1], '5');
        });
      }),
      palette: { ...HOUSE, w: '#b0747c', o: '#7d4c5e' },
    },
    people: [{ who: 'manager', x: 206, footY: 114, side: true, arm: 'plead' }],
  },

  // a bathtub, two seats, some old shirts and a kettle: it flies
  scrap_flyer: {
    label: '욕조와 낡은 유니폼과 주전자로 만든 비행기를 띄운 감독과 선수들',
    when: (s) => !!s.thrift,
    art: photoArt((c, f) => {
      bands(c, 0, [['1', 22], ['2', 26], ['u', 42], ['v', 28], ['x', 26]]);
      c.rect(20, 50, 50, 4, 'v').rect(32, 47, 24, 3, 'v').rect(318, 74, 50, 4, 'x').rect(328, 71, 22, 3, 'x');
      // the town below
      for (const [x, w, h] of [[0, 34, 18], [40, 30, 22], [76, 40, 16], [214, 34, 20], [256, 44, 16], [304, 28, 22], [334, 30, 18]] as const) c.fill(poly([[x - 3, 136 - h + 10], [x + w / 2, 136 - h - 2], [x + w + 3, 136 - h + 10]]), 'c').rect(x, 136 - h + 10, w, 40, 'c');
      for (const [x, w, y] of [[-12, 56, 130], [48, 62, 134], [116, 58, 128], [180, 60, 134], [246, 58, 129], [310, 64, 133]] as const) {
        c.fill(poly([[x - 4, y + 4], [x + 10, y - 9], [x + w - 10, y - 9], [x + w + 4, y + 4]]), '1').rect(x, y + 4, w, 20, '0').rect(x + 10, y - 9, w - 20, 1, '3');
        if (x !== 116) c.rect(x + 14, y - 17, 7, 10, '0').rect(x + 13, y - 18, 9, 2, '1');
        for (let i = 0; i < 3; i++) c.rect(x + 10 + i * 16, y + 7, 6, 6, i % 2 ? 'y' : 'b');
      }
      for (const [x, y] of [[6, 107], [70, 111], [268, 106], [334, 110]] as const) c.rect(x, y, 5, 5, 'v').rect(x + 3, y - 7, 6, 6, 'v').rect(x + 8, y - 14, 8, 6, 'v');
      // people on the roofs
      const fan = (x: number, y: number, d: 1 | -1) => {
        c.rect(x - 1, y - 16, 4, 6, '0').rect(x - 2, y - 15, 6, 4, '0').rect(x, y - 10, 2, 1, '0').rect(x - 2, y - 9, 6, 1, '0').rect(x - 3, y - 8, 8, 2, '0').rect(x - 2, y - 6, 6, 3, '0').rect(x - 2, y - 3, 2, 3, '0').rect(x + 2, y - 3, 2, 3, '0');
        c.rect(d > 0 ? x - 4 : x + 4, y - 8, 2, 5, '0').rect(d > 0 ? x + 3 : x - 4, y - 9, 3, 3, '0');
        for (let i = 0; i < 4; i++) c.rect(x + (d > 0 ? 4 + i : -4 - i), y - 9 - i * 2, 2, 3, '0');
      };
      fan(86, 125, 1); fan(158, 119, 1); fan(284, 120, -1);
      // the wing: old shirts and a goal net, sewn together
      edged(c, (t) => {
        t.rect(90, 12, 190, 15, 'b').rect(92, 14, 186, 11, 'P');
        t.rect(134, 14, 40, 11, 'u').rect(174, 14, 40, 11, 'p').rect(214, 14, 28, 11, 'S');
        for (let x = 217; x < 242; x += 8) t.rect(x, 14, 4, 11, 'P');
        for (let x = 134; x < 174; x += 5) t.rect(x, 14, 1, 11, '7');
        for (const y of [14, 18, 22]) t.rect(134, y, 40, 1, '7');
        t.rect(104, 14, 10, 3, 'S').rect(188, 14, 10, 3, 'S').rect(256, 14, 10, 3, 'S').rect(90, 12, 190, 2, 'y');
      });
      // seats for two
      for (const x of [197, 237]) edged(c, (t) => t.rect(x, 50, 5, 28, 'P').rect(x, 50, 5, 3, 'S'));
      // corner flags hold it up
      const strut = (k: PixelCanvas, x: number) => { edged(k, (t) => t.rect(x, 27, 3, 46, 'y').fill(poly([[x + 3, 30], [x + 18, 34], [x + 3, 40]]), 'P')); k.rect(x + 3, 34, 9, 2, 'S'); };
      strut(c, 116);
      strut(c, 252);
      // it whistles a proud little cloud
      edged(c, (t) => t.fill(oval(261, 53, 3, 2.5), '6').fill(oval(268, 46, 5, 4), '6').fill(oval(279, 38, 9, 6), '6').fill(oval(288, 35, 8, 7), '6').fill(oval(298, 39, 8, 5), '6').rect(272, 33, 8, 1, '7').rect(283, 28, 10, 1, '7'), 'u');
      // the propeller and the kettle that turns it
      c.rect(256, 78, 22, 4, '0').rect(300, 58, 3, 6, '0');
      edged(f, (t) => t.fill(oval(305, 50, 3.4, 17), 'f').fill(oval(305, 84, 3.4, 17), 'f').rect(296, 65, 12, 4, '6').rect(303, 36, 1, 28, 'b').rect(303, 70, 1, 28, 'b'));
      edged(f, (t) => {
        t.fill(clip(oval(282, 74, 14, 15), 260, 60, 300, 84), '6').rect(270, 78, 24, 6, '5').rect(274, 58, 16, 3, '7').rect(280, 55, 4, 3, '0').fill(poly([[270, 72], [262, 64], [260, 58], [264, 57], [268, 63], [274, 66]]), '6');
        t.rect(273, 66, 3, 8, '8');
      });
      f.line(272, 60, 276, 49, '0', 2).line(276, 49, 288, 49, '0', 2).line(288, 49, 291, 60, '0', 2);
      // the tub, plug and all
      f.rect(140, 92, 3, 10, '0').rect(220, 92, 3, 10, '0');
      for (const x of [141, 221]) f.fill(oval(x, 107, 10, 10), '0').fill(oval(x, 107, 7.5, 7.5), 'v').rect(x - 7, 106, 15, 1, '0').rect(x, 99, 1, 15, '0').fill(oval(x, 107, 2, 2), '6');
      for (let y = 96; y < 108; y += 3) f.rect(181, y, 1, 2, '8');
      f.rect(178, 108, 7, 3, '0').rect(178, 108, 7, 1, '3');
      edged(f, (t) => {
        for (const d of [-1, 1]) t.rect(184 + d * 60 - 3, 90, 6, 5, 'b').rect(184 + d * 63 - 3, 94, 6, 3, 'b').rect(184 + d * 60 - 3, 90, 6, 1, 'y');
        for (let j = 0; j < 24; j++) { const half = Math.round(75 * (1 - (j / 24) ** 3.4) ** 0.42); t.rect(184 - half, 71 + j, half * 2, 1, j < 13 ? '6' : '5'); }
        t.rect(104, 68, 160, 4, '8').rect(104, 71, 160, 1, '5').rect(116, 75, 40, 2, '7');
        t.rect(98, 78, 12, 4, 'y').rect(97, 78, 4, 7, 'y').rect(103, 75, 3, 3, 'y');
      });
      // the handle of the old mower
      edged(f, (t) => t.line(130, 72, 119, 54, '6', 3).rect(112, 50, 10, 4, 'r'));
    }, [
      ['hero-pixel-twinkle-slow', (c) => c.fill(oval(314, 28, 6, 4), '7').fill(oval(323, 26, 4, 3), '7')],
    ]),
    people: [
      { who: 6, shirt: 'ours', x: 224, footY: 94, action: 'jog', frame: 4, view: 0, flip: true, faceMood: 'determined', shadow: false, within: [90, 20, 200, 56] },
      { who: 'star', shirt: 'own', x: 184, footY: 94, action: 'jog', frame: 1, view: 0, flip: true, faceMood: 'joy', shadow: false, within: [90, 20, 200, 60] },
      { who: 'manager', x: 144, footY: 91, side: true, arm: 'point', flip: true },
    ],
  },

  // the cup is wider than the door, so the door will have to give in
  small_door: {
    label: '클럽하우스 문보다 훨씬 큰 우승컵과 지붕에 걸터앉아 톱질을 시작한 관리인',
    when: (s) => !!s.won,
    art: photoArt((c, f) => {
      bands(c, 0, [['3', 86], ['4', 14]]);
      for (let i = 0; i < 12; i++) c.fill(oval(i * 17 - 4, 100, 14, 12 + scatter(i, 5, 9)), i % 2 ? 'g' : 'h');
      c.rect(0, 98, 360, 46, 'h').rect(0, 98, 360, 3, 'g').rect(0, 130, 360, 14, 'g');
      for (let i = 0; i < 34; i++) c.rect(scatter(i, 5, 356), 104 + scatter(i, 9, 38), 2, 1, i % 3 ? 'H' : '6');
      // the clubhouse
      c.rect(148, 46, 200, 88, 'f');
      for (let y = 53; y < 134; y += 8) c.rect(148, y, 200, 3, 'e');
      c.rect(148, 46, 200, 6, 'e');
      c.rect(148, 131, 200, 3, 'd').fill(poly([[136, 46], [160, 12], [336, 12], [360, 46]]), '4');
      for (const [y, a] of [[20, 155], [28, 149], [37, 143]] as const) c.rect(a, y, (248 - a) * 2, 2, '3');
      c.rect(160, 12, 176, 2, '5');
      c.rect(134, 44, 226, 4, '0').rect(134, 44, 226, 1, '5');
      c.rect(156, 72, 20, 20, '7').rect(158, 74, 16, 16, '2').rect(165, 74, 2, 16, '7').rect(154, 92, 24, 2, '7');
      c.tint(poly([[300, 134], [322, 84], [312, 56], [348, 48], [348, 134]]), { f: 'e', e: 'd' });
      // a big tree in front of its corner
      f.rect(344, 90, 9, 54, 'd').rect(344, 90, 2, 54, 'e');
      for (const [x, y, r, ink] of [[352, 20, 22, 'g'], [340, 50, 16, 'g'], [356, 78, 22, 'g'], [350, 16, 17, 'h'], [354, 48, 17, 'h'], [346, 74, 13, 'h'], [342, 44, 9, 'h']] as const) f.fill(oval(x, y, r, r - 2), ink);
      // the very small door, and in chalk the one that is needed
      const chalk = (path: readonly (readonly [number, number])[]) => {
        let n = 0;
        path.slice(1).forEach(([x, y], i) => {
          const [ax, ay] = path[i];
          const len = Math.hypot(x - ax, y - ay);
          for (let d = 0; d < len; d++, n++) if (n % 8 < 5) c.rect(Math.round(ax + ((x - ax) * d) / len), Math.round(ay + ((y - ay) * d) / len), 2, 2, '7');
        });
      };
      chalk([[257, 55], [229, 55], [230, 68], [235, 80], [244, 90], [255, 96]]);
      chalk([[257, 55], [286, 55], [285, 68], [280, 80], [271, 90], [260, 96]]);
      chalk([[229, 59], [220, 58], [214, 64], [213, 73], [217, 81], [224, 85], [234, 83]]);
      chalk([[286, 59], [295, 58], [301, 64], [302, 73], [298, 81], [291, 85], [281, 83]]);
      chalk([[242, 122], [232, 122], [232, 134]]);
      chalk([[273, 122], [283, 122], [283, 134]]);
      c.rect(245, 96, 26, 38, '7').rect(248, 99, 20, 35, 'p').rect(251, 102, 14, 12, 'P').rect(251, 118, 14, 13, 'P').rect(262, 115, 3, 3, 'y').rect(241, 133, 34, 3, '6');
      // the caretaker has begun at the top
      c.rect(288, 49, 3, 14, '0').rect(284, 131, 14, 3, 'y').rect(287, 129, 8, 2, 'y');
      for (const [x, y] of [[290, 68], [287, 78], [293, 92], [288, 106], [292, 119]] as const) c.rect(x, y, 2, 2, 'y');
      edged(f, (t) => {
        t.fill(oval(310, 15, 6, 6), '0').rect(303, 16, 2, 3, '0').rect(299, 12, 17, 2, '0').rect(305, 6, 9, 6, '0').rect(309, 20, 5, 4, '0').fill(poly([[307, 23], [314, 23], [319, 28], [320, 44], [307, 44], [304, 30]]), '0');
        // he sits on the gutter and lets his legs hang
        t.fill(capsule(314, 41, 3.6, 303, 41, 3.2), '0').fill(capsule(302, 41, 3, 302, 55, 1.8), '0').rect(307, 44, 4, 12, '0').rect(296, 55, 8, 3, '0').rect(302, 58, 1, 1, '').rect(304, 56, 7, 3, '0');
        t.fill(capsule(309, 28, 2.6, 301, 34, 2.2), '0').fill(capsule(301, 34, 2.2, 293, 35, 2.2), '0');
      }, '5');
      edged(f, (t) => t.fill(poly([[288, 37], [292, 37], [292, 66], [288, 62]]), '7').rect(287, 32, 7, 6, 'b'));
      // the cup, on a plank over four heads
      edged(c, (t) => t.rect(10, 79, 114, 4, 'b').rect(10, 79, 114, 1, 'y'));
      cup(c, 67, 6, 61, 73);
    }),
    people: [
      { who: 7, shirt: 'ours', x: 24, footY: 136, action: 'react_hands_on_head', frame: 1, view: 3, faceMood: 'determined' },
      { who: 'star', shirt: 'own', x: 53, footY: 137, action: 'react_hands_on_head', frame: 1, view: 3, faceMood: 'joy' },
      { who: 2, shirt: 'ours', x: 82, footY: 136, action: 'react_hands_on_head', frame: 1, view: 3, faceMood: 'pain' },
      { who: 9, shirt: 'ours', x: 111, footY: 137, action: 'react_hands_on_head', frame: 1, view: 3, faceMood: 'determined' },
      { who: 'manager', x: 196, footY: 138, pose: 'hands_on_head_despair', expression: 'dizzy_shock' },
    ],
  },
} as const satisfies Record<string, ChroniclePicture>;
