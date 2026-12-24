import { BALL, bands, crowd, mesh, PHOTO_H, PHOTO_W, photoArt, pitch } from '../../../common/newsPhotos/photoKit';
import { box, capsule, join, oval, PixelCanvas, poly } from '../../../common/pixelEventScenes/pixelCanvas';
import type { Material, Shape } from '../../../common/pixelEventScenes/pixelCanvas';
import type { ChroniclePicture } from '../pictureTypes';

const SILVER: Material = ['5', '7', '8'];

/** paints something with a dark edge of one dot around it, like the men have */
function edged(c: PixelCanvas, draw: (t: PixelCanvas) => void, ink = '0'): void {
  const t = new PixelCanvas(PHOTO_W, PHOTO_H);
  draw(t);
  for (let y = 0; y < PHOTO_H; y++)
    for (let x = 0; x < PHOTO_W; x++)
      if (!t.at(x, y) && (t.at(x - 1, y) || t.at(x + 1, y) || t.at(x, y - 1) || t.at(x, y + 1))) c.px(x, y, ink);
  c.blit(t, 0, 0);
}

/** the same, turned around a point, clockwise */
function turned(c: PixelCanvas, draw: (t: PixelCanvas) => void, [px, py]: readonly [number, number], degrees: number, ink = '0'): void {
  const flat = new PixelCanvas(PHOTO_W, PHOTO_H);
  draw(flat);
  const cos = Math.cos((degrees * Math.PI) / 180);
  const sin = Math.sin((degrees * Math.PI) / 180);
  edged(c, (t) => {
    for (let y = 0; y < PHOTO_H; y++)
      for (let x = 0; x < PHOTO_W; x++) {
        const dx = x + 0.5 - px;
        const dy = y + 0.5 - py;
        const from = flat.at(Math.floor(px + dx * cos + dy * sin), Math.floor(py - dx * sin + dy * cos));
        if (from) t.px(x, y, from);
      }
  }, ink);
}

/** a dark man, with the light on his left side only */
function shade(c: PixelCanvas, draw: (t: PixelCanvas) => void, light = '5'): void {
  const t = new PixelCanvas(PHOTO_W, PHOTO_H);
  draw(t);
  for (let y = 0; y < PHOTO_H; y++) for (let x = 0; x < PHOTO_W; x++) if (t.at(x, y)) c.px(x, y, t.at(x - 1, y) && t.at(x, y - 1) ? '0' : light);
}

/** only the part of a shape that lies in a box */
const cut = (shape: Shape, x: number, y: number, w: number, h: number): Shape => ({ ...shape, has: (px, py) => px >= x && py >= y && px < x + w && py < y + h && shape.has(px, py) });

/** a cup without its edge: x its middle, y its rim, w the bowl (odd), h down to the foot */
function cup(t: PixelCanvas, x: number, y: number, w: number, h: number, [shade, base, light]: Material = SILVER, ears = 0): void {
  const r = (w - 1) / 2;
  const bowl = Math.round(h * 0.62);
  const foot = Math.max(2, Math.round(h * 0.14));
  if (ears) for (const s of [-1, 1]) {
    const ry = bowl * 0.36;
    t.fill(oval(x + 0.5 + s * r, y + 2 + ry, ears + 0.5, ry), s < 0 ? light : shade).fill(oval(x + 0.5 + s * r, y + 2 + ry, ears - 2.5, ry - 3), '');
  }
  for (let j = 0; j < bowl; j++) {
    const half = Math.max(2, Math.round(r * Math.sqrt(1 - (j / bowl) ** 2.6)));
    t.rect(x - half, y + j, half * 2 + 1, 1, base).rect(x + Math.ceil(half / 2), y + j, half - Math.ceil(half / 2) + 1, 1, shade);
    if (half > 3) t.rect(x - half + 2, y + j, Math.max(1, Math.round(half / 5)), 1, light);
  }
  t.rect(x - r - 1, y, w + 2, 3, light);
  t.rect(x - 2, y + bowl, 5, h - bowl - foot, base).rect(x + 1, y + bowl, 2, h - bowl - foot, shade);
  const wide = Math.round(r * 0.62);
  t.rect(x - wide, y + h - foot, wide * 2 + 1, foot, shade).rect(x - wide, y + h - foot, wide * 2 + 1, 2, base);
}

/** a crown without its edge, `x` its left side and `y` its highest tip */
function crown(t: PixelCanvas, x: number, y: number, w = 24, h = 17): void {
  t.fill(poly([[x, y + 4], [x + w * 0.27, y + h * 0.55], [x + w / 2, y + 1], [x + w * 0.73, y + h * 0.55], [x + w, y + 4], [x + w - 1, y + h], [x + 1, y + h]]), 'y');
  t.rect(x + 1, y + h - 5, w - 2, 5, 'b').rect(x + 1, y + h - 5, w - 2, 1, 'a');
  t.rect(x - 1, y + 2, 3, 3, 'a').rect(x + w / 2 - 1, y - 1, 3, 3, 'a').rect(x + w - 2, y + 2, 3, 3, 'a');
  t.rect(x + w / 2 - 1, y + h - 4, 3, 3, 'r').rect(x + 4, y + h - 3, 2, 2, '8').rect(x + w - 6, y + h - 3, 2, 2, '8');
}

/** a big ball without its edge: one patch in the middle, five around it */
function ball(t: PixelCanvas, x: number, y: number, r: number): void {
  const q = r * 0.34;
  t.fill(oval(x, y, r, r), '7').fill(cut(oval(x, y, r, r), Math.floor(x - r), Math.round(y + r * 0.45), r * 2 + 1, r), '6').fill(oval(x, y, q, q), '0');
  for (let i = 0; i < 5; i++) {
    const a = ((i * 72 - 90) * Math.PI) / 180;
    const patch = oval(x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86, q, q);
    t.fill({ ...patch, has: (px, py) => patch.has(px, py) && oval(x, y, r - 1, r - 1).has(px, py) }, '0');
  }
}

/** a flash gun in the stand */
const flash = (c: PixelCanvas, x: number, y: number): PixelCanvas => c.rect(x - 1, y, 3, 1, '8').rect(x, y - 1, 1, 3, '8');

const STONE: Material = ['4', '5', '6'];

/** a sitting lion of stone, seen from the front; the shy one hides its eyes */
function lion(c: PixelCanvas, x: number, foot: number, light: -1 | 1, shy: boolean): void {
  edged(c, (t) => {
    for (const s of [-1, 1]) t.form(oval(x + s * 18, foot - 12, 10, 12), STONE, { light });
    t.form(cut(oval(x, foot - 22, 18, 28), 0, 0, PHOTO_W, foot), STONE, { light });
    if (!shy) for (const s of [-1, 1]) {
      t.form(box(x + s * 8 - 5, foot - 30, 10, 28), STONE, { light, cut: '3' }).form(cut(oval(x + s * 9, foot - 2, 8, 5), 0, 0, PHOTO_W, foot), ['4', '6', '7'], { light, cut: '3' });
      for (const d of [-3, 1]) t.rect(x + s * 9 + d, foot - 4, 1, 4, '3');
    }
    // the mane, in locks
    const locks = Array.from({ length: 14 }, (_, i) => oval(x + Math.cos((i / 7) * Math.PI) * 19, foot - 50 + Math.sin((i / 7) * Math.PI) * 18, 6, 6));
    for (const s of [-1, 1]) t.form(oval(x + s * 14, foot - 70, 5, 5), STONE, { light });
    t.form(join(oval(x, foot - 50, 20, 19), ...locks), ['3', '4', '5'], { light, rim: 1, core: 2 });
    t.form(oval(x, foot - 50, 13, 15), ['5', '6', '7'], { light, cut: '3' });
    t.fill(oval(x, foot - 42, 8, 5), '7').rect(x - 3, foot - 49, 6, 3, '2').rect(x - 2, foot - 46, 4, 1, '2').rect(x - 1, foot - 45, 2, 3, '3').rect(x - 5, foot - 41, 10, 1, '3');
    if (!shy) for (const s of [0, 1]) t.rect(x - 9 + s * 12, foot - 57, 6, 2, '3').rect(x - 7 + s * 11, foot - 55, 3, 3, '0');
    else for (const s of [-1, 1]) {
      t.form(cut(oval(x + s * 12, foot - 2, 9, 6), 0, 0, PHOTO_W, foot), ['4', '6', '7'], { light, cut: '3' }).rect(x + s * 12 - 3, foot - 4, 1, 4, '3').rect(x + s * 12 + 1, foot - 4, 1, 4, '3');
      t.form(capsule(x + s * 17, foot - 25, 6, x + s * 9, foot - 48, 5.5), STONE, { light, cut: '2' }).form(oval(x + s * 7, foot - 55, 8, 6), ['4', '6', '7'], { light, cut: '2' });
      for (const d of [-3, 1]) t.rect(x + s * 7 + d, foot - 60, 1, 4, '3');
    }
  });
}

/** up the wide steps on the evening of the match; one of the lions cannot look */
const STONE_LIONS: ChroniclePicture = {
  label: '큰 경기장 계단을 오르는 선수와 눈을 가린 돌사자',
  art: photoArt((c) => {
    bands(c, 0, [['u', 24], ['v', 12], ['x', 40]]);
    // the front of the ground with its gate
    c.rect(0, 40, 360, 48, '1').rect(0, 38, 360, 3, '3');
    for (let x = 4; x < 360; x += 26) if (x < 106 || x > 240) c.rect(x, 50, 12, 38, '2').fill(oval(x + 6, 50, 6, 5), '2');
    c.rect(112, 14, 136, 74, '2').rect(106, 10, 148, 5, '4').rect(106, 10, 148, 1, '6').rect(112, 15, 136, 2, '0');
    for (const x of [118, 132, 218, 232]) c.rect(x, 22, 9, 66, '3').rect(x, 22, 2, 66, '4').rect(x - 1, 19, 11, 3, '4');
    const gate = join(oval(180, 50, 31, 26), box(149, 50, 62, 38));
    c.fill(join(oval(180, 50, 34, 29), box(146, 50, 68, 38)), '5');
    c.fill(gate, '4').fill(cut(gate, 149, 40, 62, 24), '1').fill(cut(gate, 149, 66, 62, 22), 'H').rect(149, 64, 62, 2, 'S');
    crowd(c, 153, 44, 56, 19, 'PPS654', 9, 70);
    c.rect(149, 76, 62, 1, '7').rect(166, 66, 28, 1, '8').rect(166, 66, 1, 11, '8').rect(193, 66, 1, 11, '8');
    // the steps
    let y = 86;
    for (const h of [6, 7, 7, 8, 9, 10, 11, 12]) {
      c.rect(0, y, 360, h, '2').rect(0, y, 360, 4, '3').rect(0, y, 360, 1, '5').rect(0, y + h - 1, 360, 1, '1');
      y += h;
    }
    // light of the lamps on them, his shadow in it
    c.tint(poly([[120, 86], [240, 86], [276, 144], [84, 144]]), { 2: '3', 3: '4', 5: 'y', 1: '2' });
    // the lamps
    for (const x of [112, 248]) {
      c.fill(oval(x, 42, 17, 17), 'v').fill(oval(x, 42, 11, 11), 'x').rect(x - 2, 50, 4, 48, '0').rect(x - 6, 96, 12, 4, '0').rect(x - 4, 50, 8, 2, '0');
      c.fill(oval(x, 42, 7, 7), '0').fill(oval(x, 42, 6, 6), 'a');
    }
    for (const [x, light] of [[56, 1], [304, -1]] as const) {
      c.rect(x - 38, 102, 76, 42, '0').rect(x - 37, 103, 74, 41, '4').rect(x - 37, 103, 74, 4, '6').rect(x - 37, 107, 74, 1, '3').rect(x - 28, 114, 56, 30, '3').rect(x - 27, 115, 54, 29, '4');
      lion(c, x, 102, light, light < 0);
    }
    c.art(161, 95, BALL);
  }, [['hero-pixel-twinkle', (c) => flash(c, 172, 48)], ['hero-pixel-twinkle-delayed', (c) => flash(c, 199, 56)]]),
  people: [{ who: 'star', shirt: 'own', x: 148, footY: 122, action: 'walk_scan', frame: 2, view: 4 }],
};

/** a big can with a moustache, without edge: x its left, foot its lower end */
function king(t: PixelCanvas, x: number, foot: number, label: string): void {
  t.rect(x, foot - 34, 24, 34, '6').rect(x + 3, foot - 34, 4, 34, '8').rect(x + 18, foot - 34, 6, 34, '5');
  for (const y of [foot - 33, foot - 3]) t.rect(x, y, 24, 1, '4');
  t.rect(x, foot - 26, 24, 18, label).rect(x + 3, foot - 26, 4, 18, '7');
  t.rect(x + 6, foot - 18, 5, 3, '0').rect(x + 13, foot - 18, 5, 3, '0').rect(x + 4, foot - 20, 3, 3, '0').rect(x + 17, foot - 20, 3, 3, '0').rect(x + 11, foot - 17, 2, 1, '0');
}

const TEDDY = [
  '.000.....000.',
  '0bbb00000bbb0',
  '0bbbbbbbbbbb0',
  '.0bbbbbbbbb0.',
  '.0bb0bbb0bb0.',
  '.0bbbyyybbb0.',
  '.0bbby0ybbb0.',
  '..00bbbbb00..',
  '.0bbbbbbbbb0.',
  '0bbb0yyy0bbb0',
  '0bb0yyyyy0bb0',
  '.000yyyyy000.',
  '..0bbyyybb0..',
  '.0bbbb0bbbb0.',
  '.0bbb000bbb0.',
  '..000...000..',
];

/** the shooting gallery at the fair: he only takes down the kings */
const SHOOTING_GALLERY: ChroniclePicture = {
  label: '사격장에서 왕관 쓴 깡통만 공으로 쓰러뜨리는 선수',
  art: photoArt((c, f) => {
    // the fair outside
    bands(c, 0, [['u', 46], ['v', 34], ['x', 40]]);
    c.fill(oval(14, 64, 36, 36), '0').fill(oval(14, 64, 33, 33), 'u').rect(-22, 63, 72, 2, '0').rect(13, 28, 2, 90, '0').line(-10, 40, 38, 88, '0', 2).line(-10, 88, 38, 40, '0', 2);
    for (let i = 0; i < 12; i++) c.rect(Math.round(13 + Math.cos((i / 6) * Math.PI) * 35), Math.round(63 + Math.sin((i / 6) * Math.PI) * 35), 3, 3, 'y');
    c.rect(0, 112, 360, 32, '1').rect(0, 112, 360, 1, '3');
    // the stall
    c.rect(52, 20, 308, 100, 'c');
    for (let x = 72; x < 360; x += 24) c.rect(x, 20, 1, 100, 'd');
    c.rect(52, 20, 308, 14, 'd');
    c.rect(46, 20, 7, 116, 'f').rect(46, 20, 2, 116, 'b').rect(53, 20, 1, 116, '0');
    for (let i = 0; i < 18; i++) c.rect(38 + i * 18, 0, 18, 16, i % 2 ? '6' : 'r').fill(oval(47 + i * 18, 16, 9, 7), i % 2 ? '6' : 'r');
    for (let x = 62; x < 360; x += 18) c.rect(x, 28, 4, 4, 'a');
    // shelves
    c.rect(58, 82, 222, 4, 'b').rect(58, 82, 222, 1, 'y').rect(58, 86, 222, 2, '0').rect(58, 106, 204, 3, 'f').rect(58, 106, 204, 1, 'b').rect(58, 109, 204, 2, '0');
    // three kings are down, the fourth is on his way
    turned(c, (t) => { king(t, 66, 97, '3'); crown(t, 66, 47); }, [78, 70], -90);
    turned(c, (t) => king(t, 130, 87, 'r'), [142, 70], 90);
    turned(c, (t) => { king(t, 178, 97, 'G'); crown(t, 178, 47); }, [190, 70], -90);
    turned(c, (t) => { king(t, 234, 82, 'u'); crown(t, 234, 32); }, [258, 82], 20);
    // small fry: nobody is after them, one has found a crown
    for (const x of [64, 82, 138, 156, 174, 192, 210, 228, 246]) c.rect(x - 1, 93, 12, 13, '0').rect(x, 94, 10, 12, '5').rect(x + 1, 94, 2, 12, '7').rect(x, 97, 10, 5, '3');
    edged(c, (t) => crown(t, 153, 80, 16, 12));
    // the counter
    c.rect(46, 116, 314, 20, '2').rect(46, 114, 314, 4, 'b').rect(46, 114, 314, 1, 'y').rect(46, 118, 314, 1, '0').rect(46, 135, 314, 1, '0');
    for (let x = 62; x < 360; x += 36) c.rect(x, 122, 24, 13, '3');
    // the man of the stall has understood
    c.rect(288, 38, 72, 3, 'b');
    for (const x of [297, 309, 321, 348]) c.rect(x, 41, 2, 5, '7').rect(x + 2, 45, 2, 1, '7');
    c.art(342, 46, TEDDY);
    edged(c, (t) => {
      t.fill(join(capsule(309, 92, 4, 303, 76, 3), capsule(303, 76, 3, 313, 60, 3), capsule(335, 92, 4, 341, 76, 3), capsule(341, 76, 3, 331, 60, 3)), '0');
      t.rect(315, 71, 14, 13, '0').rect(314, 73, 16, 9, '0').rect(310, 71, 24, 2, '0').rect(315, 65, 14, 6, '0').rect(319, 84, 6, 4, '0').rect(307, 88, 30, 26, '0').rect(310, 86, 24, 3, '0');
    }, 'x');
    c.rect(315, 69, 14, 1, 'r').art(316, 46, TEDDY);
    c.art(269, 98, TEDDY).art(284, 98, TEDDY);
    // the shot
    for (const [x, y, w, h] of [[231, 56, 5, 2], [234, 63, 4, 2], [231, 70, 5, 2]] as const) c.rect(x, y, w, h, 'a');
    f.art(221, 60, BALL);
  }, [
    ['hero-pixel-twinkle', (c) => { for (let x = 62; x < 360; x += 36) c.rect(x + 1, 29, 2, 2, '8'); }],
    ['hero-pixel-twinkle-delayed', (c) => { for (let x = 80; x < 360; x += 36) c.rect(x + 1, 29, 2, 2, '8'); }],
  ]),
  people: [{ who: 'star', shirt: 'own', x: 112, footY: 141, action: 'shot_side_volley', frame: 4, view: 4 }],
};

/** in an emergency break the glass: he waits in there with all he needs */
const BREAK_GLASS: ChroniclePicture = {
  label: '비상용 유리함 안에서 느긋하게 기다리는 선수와 망치를 잡으려는 감독',
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, '3').rect(0, 0, 360, 8, '1').rect(0, 96, 360, 28, '2').rect(0, 96, 360, 1, '4').rect(0, 122, 360, 3, '0').rect(0, 125, 360, 19, '3');
    // the cold lamp over it
    c.fill(poly([[112, 8], [218, 8], [262, 96], [68, 96]]), '4').rect(118, 8, 94, 4, '8').fill(oval(165, 134, 88, 7), '4');
    // the hose on its reel
    edged(c, (t) => t.fill(oval(44, 58, 31, 31), 'r').fill(oval(44, 58, 27, 27), 'c'));
    for (const r of [25, 20, 15]) c.fill(oval(44, 58, r, r), '0').fill(oval(44, 58, r - 1, r - 1), '6').fill(oval(44, 58, r - 2, r - 2), '5');
    edged(c, (t) => t.fill(oval(44, 58, 10, 10), 'r').fill(oval(44, 58, 3, 3), '7'));
    edged(c, (t) => t.rect(65, 58, 4, 34, '5').rect(65, 58, 1, 34, '6').rect(64, 92, 6, 10, 'y').rect(63, 102, 8, 3, 'b'));
    // the box with its red lamp
    c.fill(cut(oval(165, 26, 26, 15), 100, 12, 130, 14), 'v');
    edged(c, (t) => t.rect(112, 26, 106, 94, 'r').rect(112, 26, 106, 2, 'x').rect(157, 17, 16, 9, 'r').rect(159, 19, 5, 4, 'x'));
    c.rect(118, 32, 94, 82, '0').rect(119, 33, 92, 80, '5').rect(119, 105, 92, 8, '3').rect(119, 105, 92, 1, '6').rect(119, 33, 92, 2, '7');
    // a stool and a fern
    edged(f, (t) => t.rect(178, 88, 26, 3, 'b').line(182, 91, 199, 108, 'f', 3).line(199, 91, 182, 108, 'f', 3));
    edged(f, (t) => {
      for (const [x, y, ex, ey] of [[184, 62, 176, 72], [188, 56, 182, 50], [197, 62, 206, 72], [194, 56, 200, 50], [191, 60, 191, 46]] as const) t.line(191, 76, x, y, 'H', 3).line(x, y, ex, ey, 'G', 3);
    }, 'g');
    edged(f, (t) => t.fill(poly([[184, 78], [198, 78], [196, 88], [186, 88]]), 'x').rect(183, 76, 16, 3, 'c'));
    // glass
    for (const [x, y, n] of [[123, 38, 10], [123, 46, 18], [196, 36, 8]] as const) f.line(x + n, y, x, y + n, '7', 2);
    f.art(144, 101, BALL);
    // hammer and chain
    for (const [x, y] of [[221, 70], [224, 73], [227, 77], [229, 81]] as const) c.rect(x, y, 2, 3, '7');
    c.rect(219, 66, 4, 4, 'y').rect(219, 88, 6, 3, '7');
    edged(f, (t) => t.rect(222, 85, 18, 8, '6').rect(222, 85, 18, 2, '8').rect(236, 85, 4, 8, '5').rect(229, 93, 4, 19, 'r'));
    // the extinguisher
    edged(c, (t) => t.rect(316, 62, 24, 46, 'r').rect(319, 58, 18, 4, 'r').rect(319, 63, 3, 44, 'x').rect(323, 50, 10, 8, '1').rect(318, 46, 21, 4, '5').rect(316, 76, 24, 17, '7'));
    c.fill(poly([[322, 91], [323, 84], [327, 78], [330, 83], [333, 82], [334, 91]]), 'x').rect(326, 87, 4, 4, 'y');
    c.line(320, 53, 310, 62, '0', 3).rect(309, 62, 4, 30, '0').rect(307, 90, 8, 12, '0');
  }),
  people: [
    { who: 'star', shirt: 'own', x: 148, footY: 108, action: 'idle', frame: 1, view: 3, faceMood: 'confident', shadow: false },
    { who: 'manager', x: 264, footY: 138, side: true, arm: 'point', flip: true, step: 1 },
  ],
};

/** a man on the roof far away: shirt, shorts, legs, no face */
function roofMan(c: PixelCanvas, x: number, foot: number, shirt: string, hair: string): void {
  c.rect(x + 2, foot - 17, 5, 6, 'x').rect(x + 1, foot - 18, 7, 3, hair).rect(x, foot - 11, 9, 5, shirt).rect(x, foot - 7, 1, 2, 'x').rect(x + 8, foot - 7, 1, 2, 'x').rect(x + 1, foot - 6, 7, 2, 'j').rect(x + 2, foot - 4, 2, 4, 'x').rect(x + 5, foot - 4, 2, 4, 'x');
}

/** they have parked the coach in front of the goal, but a coach stands on wheels */
const PARKED_BUS: ChroniclePicture = {
  label: '골문을 막아 세운 버스 앞에서 바퀴 사이의 틈을 살피는 선수',
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 70, '1');
    crowd(c, 0, 2, 360, 50, 'QQT654', 21, 46);
    c.rect(0, 54, 360, 2, '4').rect(0, 56, 360, 12, '2');
    pitch(c, 68, 76, 'gh', 72);
    // the goal, as much of it as looks out
    c.rect(40, 8, 280, 100, '1');
    mesh(c, [[42, 10], [318, 10], [318, 106], [42, 106]], 8, '3');
    c.rect(42, 84, 276, 24, 'G');
    for (let x = 42; x < 318; x += 48) c.rect(x, 84, 24, 24, 'H');
    c.rect(38, 6, 284, 4, '8').rect(38, 6, 4, 102, '8').rect(318, 6, 4, 102, '8');
    c.rect(0, 106, 360, 2, '8').rect(56, 108, 250, 5, '0');
    edged(c, (t) => { for (let i = 0; i < 11; i++) roofMan(t, 92 + i * 11, 34, i === 5 ? 'y' : 'V', 'febfefbeffe'[i]); });
    // the coach
    edged(c, (t) => {
      t.rect(56, 34, 212, 56, 'Q').rect(56, 34, 212, 3, 'R').rect(268, 34, 36, 56, 'q').rect(56, 72, 212, 18, 'q').rect(56, 70, 212, 2, 'T');
      t.rect(62, 42, 200, 22, '1').rect(272, 40, 28, 32, '1').rect(272, 77, 8, 6, 'a').rect(292, 77, 8, 6, 'a').rect(268, 86, 36, 4, '3');
      for (let x = 94; x < 262; x += 34) t.rect(x, 42, 3, 22, 'q');
    });
    for (let x = 70; x < 262; x += 34) c.rect(x, 44, 6, 18, '3');
    for (const x of [82, 236]) c.fill(oval(x, 93, 16, 15), '0').fill(oval(x, 94, 12, 12), '2').fill(oval(x, 94, 5, 5), '6');
    c.rect(286, 91, 12, 16, '0');
    // the wiper, the ticket and the man who writes them
    c.line(274, 70, 288, 58, '6', 2).rect(284, 52, 11, 14, '0').rect(285, 53, 9, 12, 'a').rect(287, 55, 5, 1, 'b').rect(287, 58, 5, 1, 'b').rect(287, 61, 3, 1, 'r');
    c.rect(304, 121, 30, 2, '0');
    shade(c, (t) => {
      t.rect(305, 118, 12, 4, '0').rect(318, 118, 12, 4, '0').fill(join(capsule(325, 80, 3.5, 332, 90, 3), capsule(332, 90, 3, 328, 99, 3)), '0');
      t.rect(311, 62, 12, 12, '0').rect(307, 64, 20, 2, '0').rect(315, 74, 4, 2, '0').rect(308, 76, 19, 26, '0').fill(join(capsule(311, 80, 3.5, 301, 73, 3), capsule(301, 73, 3, 295, 65, 3)), '0').rect(309, 100, 8, 21, '0').rect(318, 100, 8, 21, '0');
    });
    c.rect(0, 130, 360, 2, '6');
    f.art(150, 130, BALL);
  }, [['hero-pixel-twinkle', (c) => flash(flash(c, 18, 22), 342, 34)], ['hero-pixel-twinkle-delayed', (c) => flash(flash(c, 28, 42), 332, 14)]]),
  people: [{ who: 'star', shirt: 'own', x: 132, footY: 139, action: 'idle', frame: 2, view: 4 }],
};

/** one boot of a giant from the front, cut off by the picture */
function giantBoot(c: PixelCanvas, x: number, light: -1 | 1): void {
  edged(c, (t) => {
    t.form(poly([[x - 30, 0], [x + 30, 0], [x + 34, 100], [x - 34, 100]]), ['d', 'e', 'f'], { light, rim: 3, core: 6 });
    t.form(cut(oval(x, 110, 46, 30), 0, 0, PHOTO_W, 126), ['d', 'e', 'f'], { light, rim: 3, core: 6 });
    t.fill(cut(oval(x, 122, 34, 26), 0, 0, PHOTO_W, 126), 'f').fill(cut(oval(x, 125, 34, 26), 0, 0, PHOTO_W, 126), 'e');
    t.rect(x - 47, 125, 94, 11, 'd').rect(x - 47, 125, 94, 2, 'b');
    for (let i = x - 42; i < x + 44; i += 12) t.rect(i, 131, 6, 5, '0');
    // tongue and laces
    t.fill(poly([[x - 13, 42], [x + 13, 42], [x + 16, 94], [x - 16, 94]]), 'd');
    for (let i = 0; i < 4; i++) t.line(x - 16, 52 + i * 11, x + 15, 60 + i * 11, '6', 3).line(x + 15, 52 + i * 11, x - 16, 60 + i * 11, '7', 3);
    for (let i = 0; i < 5; i++) t.rect(x - 19, 51 + i * 11 - (i ? 1 : 0), 4, 4, 'b').rect(x + 15, 51 + i * 11 - (i ? 1 : 0), 4, 4, 'b');
    // gaiter
    t.form(poly([[x - 34, 0], [x + 34, 0], [x + 36, 40], [x - 36, 40]]), ['2', '3', '4'], { light, rim: 3, core: 6 });
    t.rect(x - 36, 37, 72, 3, '2').rect(x - 35, 20, 70, 6, 'e').rect(x - 7, 17, 14, 12, 'y').rect(x - 4, 20, 8, 6, 'e');
  });
}

/** the giant has not noticed anything yet, and somebody has seen to his laces */
const GIANT_BOOTS: ChroniclePicture = {
  label: '거인의 두 장화 사이로 공을 몰고 가는 선수',
  art: photoArt((c, f) => {
    bands(c, 0, [['3', 40], ['4', 38], ['x', 40]]);
    c.fill(oval(186, 84, 28, 28), 'x').fill(oval(186, 84, 23, 23), 'a');
    c.fill(oval(10, 118, 90, 32), '3').fill(oval(350, 116, 90, 34), '3').fill(oval(150, 118, 60, 22), '3');
    c.rect(0, 101, 360, 6, '5').rect(0, 106, 360, 38, 'G');
    for (let x = 0; x < 360; x += 60) c.rect(x, 106, 30, 38, 'H');
    // a church, to show how big he is
    c.rect(144, 91, 13, 11, '1').fill(poly([[143, 92], [150, 85], [158, 92]]), '0').rect(138, 84, 6, 18, '1').fill(poly([[137, 85], [141, 75], [145, 85]]), '0').rect(147, 95, 2, 3, 'y').rect(152, 95, 2, 3, 'y');
    // the sun is behind them
    c.tint(join(poly([[40, 122], [128, 122], [108, 144], [0, 144]]), poly([[244, 122], [332, 122], [372, 144], [264, 144]]), poly([[178, 134], [192, 134], [198, 144], [172, 144]])), { G: 'g', H: 'h' });
    giantBoot(c, 84, 1);
    giantBoot(c, 288, -1);
    // the laces
    edged(f, (t) => {
      for (const [from, to] of [[100, 178], [272, 194]] as const) for (let i = 0; i <= 40; i++) {
        const u = i / 40;
        t.rect(Math.round(from + (to - from) * u), Math.round(52 + Math.sin(u * 2.2) * 9 - u * 8), 3, 3, '7');
      }
      for (const s of [-1, 1]) t.fill(oval(186 + s * 12, 48, 11, 7), '7').fill(oval(186 + s * 13, 48, 7, 3), '').line(186 + s * 2, 54, 186 + s * 9, 68, '7', 3);
      t.rect(182, 46, 8, 8, '8');
    });
    f.art(196, 128, BALL);
  }),
  people: [{ who: 'star', shirt: 'own', x: 184, footY: 136, action: 'dribble_run', frame: 1, view: 3, faceMood: 'confident' }],
};

/** both eyes shut */
const OWL = [
  '.00......00.',
  '0ff000000ff0',
  '0ffffffffff0',
  '0ffffffffff0',
  '0ffbbffbbff0',
  '0fbbbbbbbbf0',
  '0f000bb000f0',
  '0fbbbyybbbf0',
  '0ffbbyybbff0',
  '0effbbbbffe0',
  '0eb7bb7bb7e0',
  '0ebbbbbbbbe0',
  '0eb7bb7bb7e0',
  '.0ebbbbbbe0.',
  '..0yy00yy0..',
];

const HOTEL_COLS = [50, 128, 206, 284] as const;
const HOTEL_ROWS = [14, 80] as const;

/** the night before: everybody is awake but one */
const HOTEL_WINDOWS: ChroniclePicture = {
  label: '모두 잠 못 드는 전날 밤, 축구공을 베고 혼자 푹 자는 선수',
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, '1').rect(40, 0, 320, 144, '2').rect(40, 0, 2, 144, '3');
    for (const [x, y] of [[8, 50], [28, 14], [12, 82], [32, 66], [22, 104]] as const) c.rect(x, y, 1, 1, '7');
    c.fill(oval(20, 30, 11, 11), 'a').fill(oval(25, 27, 10, 10), '1');
    c.fill(oval(4, 144, 18, 20), '0').fill(oval(26, 148, 14, 16), '0');
    c.rect(40, 71, 320, 3, '3').rect(40, 0, 320, 4, '3').rect(40, 139, 320, 5, '1');
    HOTEL_ROWS.forEach((y, j) => HOTEL_COLS.forEach((x, i) => {
      const his = j === 1 && i === 2;
      c.rect(x - 2, y - 2, 66, 56, '0').rect(x, y, 62, 52, his ? '3' : 'f');
      // a lamp for them, the moon for him
      c.fill(cut(his ? poly([[x + 10, y], [x + 36, y], [x + 62, y + 40], [x + 62, y + 52], [x + 42, y + 52]]) : oval(x + 31, y, 23, 24), x, y, 62, 52), his ? '4' : 'b');
      f.rect((i + j) % 2 ? x + 55 : x, y, 7, 52, his ? '2' : 'c');
      f.rect(x - 4, y + 52, 70, 3, '6').rect(x - 4, y + 55, 70, 1, '1');
    }));
    // the bed one sits on
    c.rect(212, 50, 50, 16, '6').rect(212, 48, 50, 3, '7');
    f.art(170, 34, BALL).art(312, 84, BALL);
    // the bed one sleeps in, a ball for a pillow
    c.rect(206, 121, 62, 11, '3').rect(206, 119, 62, 3, '5');
    edged(c, (t) => ball(t, 221, 114, 10), '3');
    f.fill(poly([[236, 120], [236, 111], [240, 105], [246, 104], [254, 107], [262, 105], [262, 132], [236, 132]]), '5').fill(poly([[236, 120], [236, 111], [240, 105], [243, 105], [241, 112], [241, 132], [236, 132]]), '7');
    f.rect(261, 80, 7, 52, '2').art(248, 117, OWL);
  }),
  people: [
    { who: 3, shirt: 'ours', x: 80, footY: 74, action: 'walk_scan', frame: 1, view: 0, within: [50, 14, 62, 52] },
    { who: 6, shirt: 'ours', x: 152, footY: 74, action: 'dribble_run', frame: 2, view: 1, within: [128, 14, 62, 52] },
    { who: 4, shirt: 'ours', x: 237, footY: 68, action: 'story_woodwork_head_hold', frame: 4, view: 3, within: [206, 14, 62, 52] },
    { who: 8, shirt: 'ours', x: 314, footY: 76, action: 'throw_in', frame: 2, view: 1, within: [284, 14, 62, 52] },
    { who: 7, shirt: 'ours', x: 78, footY: 138, action: 'story_hands_on_knees', frame: 4, view: 0, within: [50, 80, 62, 52] },
    { who: 9, shirt: 'ours', x: 158, footY: 140, action: 'react_fist_clench', frame: 1, view: 3, faceMood: 'determined', within: [128, 80, 62, 52] },
    { who: 'star', shirt: 'own', x: 246, footY: 120, action: 'foul_get_up', frame: 1, view: 0, faceMood: 'joy', flip: true, shadow: false, within: [206, 80, 62, 52] },
    { who: 2, shirt: 'ours', x: 316, footY: 148, action: 'react_arms_appeal', frame: 1, view: 3, within: [284, 80, 62, 52] },
  ],
};

/** an iron weight with its ring, without edge: x its middle, foot what it stands on */
function weight(t: PixelCanvas, x: number, foot: number): void {
  t.fill(oval(x, foot - 25, 6, 5.5), '1').fill(oval(x, foot - 25, 3, 2.6), '');
  t.fill(poly([[x - 10, foot - 22], [x + 10, foot - 22], [x + 14, foot], [x - 14, foot]]), '1');
  t.fill(poly([[x + 6, foot - 22], [x + 10, foot - 22], [x + 14, foot], [x + 9, foot]]), '2').rect(x - 10, foot - 22, 20, 2, '3').fill(oval(x - 1, foot - 10, 3.5, 3.5), 'b');
}

/** the pan of a balance on its chains: x and y the hook, rim its height */
function pan(c: PixelCanvas, x: number, y: number, rim: number): void {
  c.line(x, y, x, rim, '6');
  edged(c, (t) => t.fill(cut(oval(x, rim, 43, 12), 0, rim, PHOTO_W, 20), 'b').fill(cut(oval(x + 14, rim, 27, 10), 0, rim, PHOTO_W, 20), 'f').rect(x - 43, rim, 86, 3, 'y').rect(x - 43, rim, 86, 1, 'a'));
}

/** four giants in one pan, him in the other, and the grocer feels for the trick */
const MARKET_SCALES: ChroniclePicture = {
  label: '무쇠 추 네 개보다 무거워 저울을 기울인 선수와 머리를 긁적이는 가게 주인',
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, '4').rect(0, 0, 360, 6, '1').rect(0, 6, 360, 1, '0').rect(0, 84, 360, 34, '3').rect(0, 84, 360, 1, '2').rect(0, 118, 360, 26, '1').rect(0, 118, 360, 1, '0');
    // the lamp over the counter
    c.tint(poly([[272, 17], [292, 17], [334, 144], [208, 144]]), { 4: '5', 1: '2', 3: '4' });
    c.rect(281, 6, 2, 4, '0').fill(poly([[277, 8], [287, 8], [300, 18], [264, 18]]), '0').rect(269, 18, 26, 2, 'a');
    // the counter
    c.rect(0, 104, 200, 40, '0').rect(0, 105, 198, 39, 'G').rect(0, 103, 204, 5, 'b').rect(0, 103, 204, 1, 'y').rect(0, 108, 200, 1, '0');
    for (let x = 6; x < 190; x += 48) c.rect(x, 114, 40, 24, 'h').rect(x, 114, 40, 1, 'g').rect(x, 137, 40, 1, 'H');
    // the balance
    edged(c, (t) => t.rect(134, 98, 48, 5, 'b').rect(142, 94, 32, 4, 'b').rect(134, 98, 48, 1, 'y').rect(155, 22, 7, 72, 'b').rect(155, 22, 2, 72, 'y').rect(160, 22, 2, 72, 'f').rect(152, 82, 13, 4, 'b'));
    pan(c, 72, 12, 78);
    pan(c, 248, 46, 112);
    c.line(248, 46, 206, 112, '7', 2).line(248, 46, 289, 112, '7', 2);
    edged(c, (t) => t.fill(poly([[66, 8], [158, 21], [254, 42], [254, 47], [158, 35], [66, 13]]), 'b').fill(poly([[66, 8], [158, 21], [254, 42], [254, 44], [158, 24], [66, 10]]), 'y').fill(oval(158.5, 27, 7, 7), 'y').fill(oval(158.5, 27, 3, 3), 'e').rect(156, 14, 5, 6, 'y'));
    for (const x of [42, 72, 102]) edged(c, (t) => weight(t, x, 78));
    turned(c, (t) => weight(t, 73, 49), [73, 38], 10);
    c.line(72, 12, 30, 78, '7', 2).line(72, 12, 113, 78, '7', 2);
    // the grocer cannot believe it and scratches his head
    c.rect(308, 135, 34, 2, '0');
    edged(c, (t) => t.fill(join(capsule(334, 104, 4, 344, 95, 3.6), capsule(344, 95, 3.6, 335, 86, 3)), '6'));
    edged(c, (t) => t.rect(316, 118, 7, 14, '3').rect(326, 118, 7, 14, '3').rect(312, 131, 10, 4, 'e').rect(324, 131, 10, 4, 'e'));
    edged(c, (t) => {
      t.fill(poly([[316, 99], [332, 99], [337, 104], [335, 122], [314, 122], [312, 104]]), '6').rect(319, 95, 8, 5, 'x');
      t.rect(313, 105, 15, 10, 'H').rect(312, 113, 21, 13, 'H').rect(326, 99, 2, 6, 'H').rect(315, 99, 2, 6, 'H').rect(315, 117, 9, 1, 'G');
    });
    edged(c, (t) => {
      t.fill(oval(322, 88, 8, 8), 'x').rect(312, 87, 4, 3, 'x').rect(327, 84, 3, 8, '6').rect(315, 90, 7, 2, '7').rect(312, 91, 6, 2, '7').rect(320, 92, 3, 1, '7');
      t.fill(poly([[313, 84], [316, 78], [327, 77], [332, 81], [332, 84]]), 'b').rect(308, 82, 9, 2, 'b').rect(316, 78, 11, 1, 'y');
    });
    edged(c, (t) => t.rect(331, 79, 6, 7, 'x'));
    edged(c, (t) => t.fill(join(capsule(315, 104, 4, 308, 114, 3.6), capsule(308, 114, 3.6, 302, 111, 3)), '7').rect(295, 107, 6, 6, 'x').rect(291, 108, 4, 2, 'x'));
    f.art(244, 107, BALL);
  }),
  people: [{ who: 'star', shirt: 'own', x: 248, footY: 126, action: 'slip_sit_fall', frame: 4, view: 3, faceMood: 'joy', shadow: false }],
};

/** home again: the crowns go on the hooks like hats, and his shadow tries one on */
const CROWN_RACK: ChroniclePicture = {
  label: '현관 옷걸이에 왕관을 차례로 거는 선수와 왕관 쓴 그림자',
  art: photoArt((c) => {
    c.rect(0, 0, 360, 144, 'h');
    for (let x = 6; x < 360; x += 18) c.rect(x, 0, 6, 104, 'g');
    c.rect(0, 102, 360, 22, 'd').rect(0, 100, 360, 3, 'e').rect(0, 124, 360, 20, 'd').rect(0, 123, 360, 1, '0');
    // the light of the street comes in at the door
    c.tint(poly([[286, 30], [286, 124], [66, 124], [66, 66]]), { h: 'H', g: 'G', d: 'e', e: 'f' });
    c.fill(poly([[286, 124], [342, 124], [300, 144], [70, 144], [66, 124]]), 'f').fill(poly([[290, 124], [342, 124], [308, 144], [230, 144]]), 'b');
    // his shadow: the legs on the floor, the rest on the wall just under the second crown
    c.tint(join(box(97, 76, 23, 12), box(98, 88, 21, 6), box(100, 94, 17, 4), box(105, 98, 7, 3), box(99, 100, 19, 13), box(98, 112, 21, 12), capsule(99, 103, 3, 94, 114, 2.5), capsule(118, 103, 3, 131, 87, 2.5)), { H: 'g', G: 'g', e: 'd', f: 'd', h: 'g' });
    c.fill(poly([[98, 124], [107, 124], [184, 131], [178, 135]]), 'd').fill(poly([[111, 124], [119, 124], [200, 131], [193, 135]]), 'd');
    // shelf and rail
    c.rect(24, 30, 246, 5, 'f').rect(24, 30, 246, 1, 'b').rect(24, 35, 246, 1, '0').rect(24, 48, 246, 8, 'f').rect(24, 48, 246, 1, 'b').rect(24, 56, 246, 1, '0');
    for (const x of [30, 262]) c.rect(x, 35, 4, 13, 'f').rect(x + 4, 36, 1, 12, '0');
    edged(c, (t) => t.rect(60, 14, 34, 16, '4').rect(60, 14, 34, 5, '5').rect(74, 14, 5, 16, 'P').rect(228, 25, 26, 5, 'P').rect(234, 25, 4, 5, 'S').rect(244, 25, 4, 5, 'S'));
    edged(c, (t) => ball(t, 116, 21, 9));
    for (const x of [58, 108, 158, 208, 248]) c.rect(x - 2, 50, 5, 4, 'y').rect(x, 54, 2, 7, 'y');
    c.rect(248, 59, 5, 2, 'y').rect(251, 57, 2, 2, 'y');
    for (const [x, d] of [[58, -8], [108, 0], [158, 7]] as const) turned(c, (t) => crown(t, x - 12, 60), [x, 62], d);
    turned(c, (t) => crown(t, 196, 60), [208, 60], 20);
    c.line(226, 66, 225, 74, '7', 2).line(232, 64, 230, 76, '7', 2);
    // the door and the street
    c.rect(286, 14, 60, 112, '0').rect(290, 18, 52, 30, 'u').rect(290, 48, 52, 24, 'v').rect(290, 72, 52, 30, 'x').rect(290, 102, 52, 22, 'c');
    c.rect(290, 78, 11, 24, '1').rect(330, 70, 12, 32, '1').rect(293, 84, 3, 4, 'y').rect(334, 78, 3, 4, 'y');
    c.fill(oval(316.5, 47, 15, 15), 'v').rect(315, 58, 3, 54, '0').rect(312, 110, 9, 4, '0').rect(311, 55, 11, 3, '0');
    c.fill(poly([[308, 38], [325, 38], [322, 55], [311, 55]]), '0').fill(poly([[310, 40], [323, 40], [320, 55], [313, 55]]), 'a').fill(poly([[305, 39], [316, 31], [317, 31], [328, 39]]), '0');
    c.fill(poly([[346, 14], [360, 6], [360, 136], [346, 126]]), 'f').rect(349, 74, 3, 4, 'y');
    // umbrellas, and what else one needs
    c.fill(oval(30, 136, 20, 3), '3');
    edged(c, (t) => {
      t.rect(16, 88, 3, 22, 'P').rect(16, 80, 2, 8, '7').rect(12, 78, 6, 2, '7').rect(38, 86, 3, 22, '4').rect(39, 80, 2, 8, 'b').rect(39, 78, 6, 2, 'b');
      t.rect(27, 74, 4, 32, 'y').rect(27, 74, 1, 32, 'a').rect(25, 78, 8, 3, 'b').fill(oval(29, 68, 6, 6), 'y').rect(25, 65, 3, 3, 'a').rect(28, 55, 2, 7, 'a').rect(26, 57, 6, 2, 'a');
      t.rect(12, 104, 34, 30, '5').rect(12, 104, 34, 3, '7').rect(12, 116, 34, 2, '3').rect(40, 107, 6, 27, '4');
    });
  }),
  people: [{ who: 'star', shirt: 'own', x: 190, footY: 132, action: 'corner_arm_raise_signal', frame: 4, view: 4 }],
};

/** the morning after, and there is only one bowl big enough */
const CUP_CEREAL: ChroniclePicture = {
  label: '우승컵에 시리얼을 담아 먹는 선수와 같이 마시는 고양이',
  when: (s) => !!s.won,
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, '3').rect(0, 0, 360, 5, '2');
    // the window with the first light, a chimney that smokes already, and the patch on the wall
    c.fill(poly([[134, 14], [212, 14], [290, 104], [186, 104]]), '4');
    c.rect(22, 10, 92, 64, '6').rect(26, 14, 84, 56, '5').rect(26, 40, 84, 30, '6').fill(cut(poly([[70, 58], [96, 44], [122, 58], [122, 80], [70, 80]]), 26, 14, 84, 56), 'c').rect(82, 40, 8, 14, 'c').rect(81, 39, 10, 2, '0').fill(oval(88, 34, 4, 3), '7').fill(oval(94, 28, 5, 4), '7').fill(oval(102, 21, 6, 4), '7').fill(cut(oval(40, 66, 34, 11), 26, 14, 84, 56), 'G').rect(66, 14, 3, 56, '6').rect(18, 74, 100, 4, '7');
    c.fill(poly([[22, 8], [38, 8], [30, 60], [22, 60]]), 'p').fill(poly([[114, 8], [98, 8], [106, 60], [114, 60]]), 'p').rect(22, 58, 9, 2, 'S').rect(106, 58, 8, 2, 'S').rect(16, 7, 104, 2, 'b');
    // his chair
    edged(c, (t) => { for (const x of [114, 148]) t.rect(x, 74, 4, 32, 'f'); t.rect(114, 78, 38, 5, 'f').rect(114, 90, 38, 4, 'f'); });
    // shelf with plates and mugs
    c.rect(248, 40, 72, 4, 'f').rect(248, 40, 72, 1, 'b').rect(248, 44, 72, 1, '0');
    for (const [x, ink] of [[258, '5'], [276, 'x'], [294, '5']] as const) c.fill(oval(x, 32, 8, 8), '0').fill(oval(x, 32, 7, 7), '7').fill(oval(x, 32, 4, 4), ink);
    for (const x of [256, 274, 292]) c.rect(x + 3, 44, 1, 4, '7').rect(x, 48, 8, 8, x === 274 ? 'P' : '6').rect(x + 8, 50, 2, 4, x === 274 ? 'P' : '6');
    // the fridge
    c.rect(330, 20, 30, 84, '0').rect(332, 22, 28, 82, '4').rect(332, 22, 3, 82, '5').rect(332, 52, 28, 1, '0').rect(338, 40, 2, 9, '6').rect(338, 58, 2, 14, '6').rect(346, 60, 9, 8, 'S').rect(346, 60, 9, 3, 'P');
    // the table with its cloth
    f.rect(0, 104, 360, 40, '1').rect(0, 104, 360, 3, '6').rect(0, 107, 360, 1, '4');
    for (let x = 6; x < 360; x += 24) f.rect(x, 108, 12, 36, '2');
    for (const y of [114, 132]) for (let x = 0; x < 360; x++) for (let j = 0; j < 9; j++) if (f.at(x, y + j)) f.px(x, y + j, f.at(x, y + j) === '2' ? '3' : '2');
    // the cat, on the tips of its toes
    edged(f, (t) => {
      t.fill(join(capsule(251, 96, 1.7, 263, 94, 1.7), capsule(263, 94, 1.7, 267, 82, 1.7)), 'x').rect(261, 92, 2, 4, 'c').rect(265, 82, 4, 2, 'c');
      t.fill(join(capsule(245, 92, 7, 231, 74, 4.5), capsule(246, 95, 5, 248, 101, 2.5), capsule(241, 93, 4, 240, 101, 2)), 'x').rect(237, 101, 5, 3, '7').rect(245, 101, 6, 3, '7');
      for (const [x, y] of [[235, 74], [239, 80], [243, 86]] as const) t.rect(x, y, 5, 2, 'c');
    });
    edged(f, (t) => cup(t, 190, 68, 47, 37, SILVER, 9));
    // full to the rim
    edged(f, (t) => {
      t.fill(cut(oval(190.5, 69, 21, 7), 160, 58, 62, 10), 'y');
      for (const [x, y] of [[172, 65], [178, 63], [185, 62], [193, 63], [200, 62], [206, 65], [181, 66], [197, 66], [189, 65]] as const) t.rect(x, y, 4, 3, 'b').rect(x + 1, y + 1, 2, 1, 'a');
      t.rect(166, 67, 50, 3, '8').rect(174, 70, 4, 6, '8').rect(202, 70, 3, 4, '8');
    });
    edged(f, (t) => {
      t.fill(oval(226, 65, 8, 7), 'x').fill(poly([[220, 60], [220, 52], [226, 58]]), 'x').fill(poly([[227, 58], [232, 53], [233, 61]]), 'x').rect(227, 58, 4, 2, 'c');
      t.fill(oval(220, 67, 4, 3), '7').rect(215, 66, 3, 2, 'c').rect(222, 62, 4, 1, '0').rect(214, 68, 3, 4, 'r');
      t.fill(capsule(230, 75, 2.2, 217, 73, 2.2), 'x').rect(212, 71, 5, 4, '7');
    });
    // his spoon
    edged(f, (t) => t.line(150, 95, 163, 70, '7', 2).fill(oval(165, 64, 4, 5), '7').rect(163, 60, 5, 3, 'y').rect(164, 59, 3, 1, 'a'));
    // the bowl nobody needs, the box and the milk
    edged(f, (t) => t.fill(poly([[74, 90], [108, 90], [100, 104], [82, 104]]), '7').rect(72, 88, 38, 3, '8').rect(75, 94, 32, 2, '5'));
    edged(f, (t) => t.rect(22, 62, 28, 42, 'x').rect(44, 62, 6, 42, 'c').rect(22, 62, 28, 3, 'y')); edged(f, (t) => ball(t, 33, 83, 9), 'c');
    edged(f, (t) => t.rect(56, 76, 12, 28, '7').rect(59, 66, 6, 11, '7').rect(58, 64, 8, 3, '5').rect(65, 78, 3, 26, '6'));
  }),
  people: [{ who: 'star', shirt: 'own', x: 134, footY: 125, action: 'mate_point_thanks', frame: 4, view: 0, faceMood: 'joy', shadow: false }],
};

const BOOT = [
  '.00000.......',
  '0870770......',
  '08777700.....',
  '087777770000.',
  '0877777777770',
  '0777777777770',
  '0666666666660',
  '.0.00.0.00.0.',
];

/** the night train home: the guest of honour has the lower berth */
const SLEEPER_CUP: ChroniclePicture = {
  label: '야간열차 아래 칸에 우승컵을 재우고 위 칸에서 자는 선수',
  when: (s) => !!s.won,
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, '3').rect(0, 0, 360, 5, '1').rect(0, 134, 360, 10, '1').rect(0, 133, 360, 1, '0');
    // the window: hills, a moon, a village asleep
    c.rect(260, 14, 90, 78, '0').rect(262, 16, 86, 74, 'e').rect(266, 20, 78, 66, '2');
    const pane = (shape: Shape) => cut(shape, 266, 20, 78, 66);
    c.fill(pane(oval(322, 40, 15, 15)), '3').fill(oval(322, 40, 11, 11), 'a').rect(272, 28, 1, 1, '7').rect(286, 36, 1, 1, '7').rect(298, 26, 1, 1, '7');
    c.fill(pane(oval(286, 84, 44, 24)), '1').fill(pane(oval(338, 88, 36, 20)), '0').rect(282, 74, 3, 3, 'y').rect(290, 77, 3, 3, 'y').rect(266, 82, 78, 4, '0');
    c.rect(303, 20, 3, 66, 'e');
    // the folding table, the lid of the cup for the night
    c.rect(272, 104, 62, 4, 'f').rect(272, 104, 62, 1, 'b').rect(272, 108, 62, 1, '0').rect(301, 109, 4, 24, 'e').rect(305, 109, 1, 24, 'd');
    edged(c, (t) => t.rect(290, 101, 25, 3, '7').rect(293, 98, 19, 3, '7').rect(297, 95, 11, 3, '7').rect(293, 98, 4, 3, '8').rect(304, 95, 4, 9, '5').rect(301, 90, 3, 5, '7'));
    // moonlight on the floor
    c.fill(poly([[254, 134], [316, 134], [286, 144], [212, 144]]), '3');
    // the two berths
    for (const y of [54, 118]) c.rect(12, y, 224, 9, 'f').rect(12, y, 224, 1, 'b').rect(12, y + 9, 224, 1, '0').rect(16, y - 6, 216, 6, '6').rect(16, y - 1, 216, 1, '5');
    c.rect(6, 5, 8, 129, 'e').rect(12, 5, 2, 129, 'd');
    // pillows
    edged(c, (t) => t.fill(join(oval(34, 43, 14, 6), box(24, 38, 20, 10)), '7'));
    edged(c, (t) => t.fill(join(oval(36, 104, 18, 8), box(24, 97, 40, 15)), '7').rect(24, 110, 40, 2, '5'));
    // his blanket
    edged(f, (t) => t.fill(poly([[62, 48], [62, 38], [68, 32], [82, 33], [106, 38], [120, 36], [128, 32], [134, 33], [139, 42], [150, 47], [166, 48], [166, 52], [62, 52]]), 'G').fill(poly([[62, 52], [62, 38], [68, 32], [72, 32], [68, 40], [68, 52]]), '7'));
    // the cup, tucked in
    turned(f, (t) => cup(t, 90, 60, 43, 62, ['8', '7', '5'], 8), [90, 90], -90);
    edged(f, (t) => {
      t.fill(poly([[106, 116], [106, 82], [112, 75], [123, 74], [128, 82], [136, 96], [150, 107], [172, 111], [196, 112], [196, 116]]), 'G');
      t.fill(poly([[106, 116], [106, 82], [111, 76], [111, 116]]), '7');
    });
    edged(f, (t) => {
      t.fill(poly([[64, 68], [58, 72], [38, 82], [26, 94], [24, 104], [32, 104], [36, 98], [58, 112], [64, 112]]), 'r').fill(poly([[46, 78], [51, 75], [51, 106], [46, 103]]), 'c').fill(poly([[34, 84], [39, 81], [39, 100], [35, 97]]), 'c').rect(59, 67, 6, 46, '7').rect(59, 109, 6, 4, '6').fill(oval(27, 107, 5, 5), '7');
    });
    // his boots, hung up to dry, and the ladder
    c.rect(212, 64, 2, 5, '7').line(212, 68, 205, 76, '7').line(213, 68, 220, 74, '7').art(198, 76, BOOT).art(215, 74, BOOT);
    for (const x of [232, 250]) c.rect(x, 26, 4, 108, 'b').rect(x + 3, 26, 1, 108, 'f');
    for (let y = 40; y < 130; y += 18) c.rect(236, y, 14, 3, 'b').rect(236, y + 3, 14, 1, 'd');
    // his bag at the foot of the bed
    edged(f, (t) => t.fill(join(oval(188, 40, 8, 8), oval(214, 40, 8, 8), box(188, 32, 26, 16)), 'P').rect(192, 32, 4, 16, 'S').rect(206, 32, 4, 16, 'S').rect(194, 28, 14, 2, 'S').rect(194, 28, 2, 5, 'S').rect(206, 28, 2, 5, 'S'));
  }),
  people: [{ who: 'star', shirt: 'own', x: 66, footY: 50, action: 'foul_get_up', frame: 1, view: 0, faceMood: 'joy', flip: true, shadow: false }],
};

export const BIG_GAME_PICTURES = {
  stone_lions: STONE_LIONS,
  shooting_gallery: SHOOTING_GALLERY,
  break_glass: BREAK_GLASS,
  parked_bus: PARKED_BUS,
  giant_boots: GIANT_BOOTS,
  hotel_windows: HOTEL_WINDOWS,
  market_scales: MARKET_SCALES,
  crown_rack: CROWN_RACK,
  cup_cereal: CUP_CEREAL,
  sleeper_cup: SLEEPER_CUP,
} as const satisfies Record<string, ChroniclePicture>;

