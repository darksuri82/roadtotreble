import { BALL, bands, hostedArt, HOUSE, PHOTO_H, PHOTO_W, photoArt } from '../../../common/newsPhotos/photoKit';
import { box, capsule, join, oval, PixelCanvas, poly } from '../../../common/pixelEventScenes/pixelCanvas';
import type { Shape } from '../../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../../common/pixelEventScenes/sceneTypes';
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

/** the same shape turned around a point, clockwise */
function turned(shape: Shape, cx: number, cy: number, deg: number): Shape {
  const cos = Math.cos((deg * Math.PI) / 180);
  const sin = Math.sin((deg * Math.PI) / 180);
  const reach = Math.ceil(Math.max(...[shape.x0, shape.x1].flatMap((x) => [shape.y0, shape.y1].map((y) => Math.hypot(x - cx, y - cy))))) + 1;
  return {
    x0: Math.floor(cx - reach),
    y0: Math.floor(cy - reach),
    x1: Math.ceil(cx + reach),
    y1: Math.ceil(cy + reach),
    has: (x, y) => {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      return shape.has(Math.floor(cx + dx * cos + dy * sin), Math.floor(cy - dx * sin + dy * cos));
    },
  };
}

const crescent = (c: PixelCanvas, x: number, y: number, r: number, ink: string) => {
  const disc = oval(x, y, r, r);
  const bite = oval(x + r * 0.55, y - r * 0.35, r * 0.88, r * 0.88);
  c.fill({ ...disc, has: (px, py) => disc.has(px, py) && !bite.has(px, py) }, ink);
};

/** a dark figure with one dot of light along the side the lamp is on */
function lit(c: PixelCanvas, draw: (t: PixelCanvas) => void, side: -1 | 1, rim: string): void {
  const t = new PixelCanvas(PHOTO_W, PHOTO_H);
  draw(t);
  for (let y = 0; y < PHOTO_H; y++) for (let x = 0; x < PHOTO_W; x++) if (t.at(x, y)) c.px(x, y, t.at(x, y) === '0' && !t.at(x + side, y) ? rim : t.at(x, y));
}

const GOOSE = [
  '........00000.............',
  '.......0888880............',
  '......088888880...........',
  '......088008880...........',
  '...00008800888800.........',
  '..0xxxx8888888870.........',
  '..0xxxxx888888870.........',
  '...0000088888870..........',
  '........0888870...........',
  '........0888870...........',
  '........0888870...........',
  '........0888870...........',
  '........0888870...........',
  '........08888700..........',
  '.......08888888700000.....',
  '......088888888777777000..',
  '.....08888888877777777770.',
  '....0888888887766666666770',
  '....0888888887766666666670',
  '...0888888888776666666670.',
  '...088888888887766666670..',
  '...08888888888877777770...',
  '....0888888888888887770...',
  '....0888888888888877700...',
  '.....08888888888877700....',
  '......008888888777000.....',
  '........00077000..........',
  '..........0xx00xx0........',
  '..........0xx00xx0........',
  '..........0xx00xx0........',
  '........00xxx0xxx0........',
  '.......0xxxxx0xxx0........',
  '.......00000000000........',
];

const SHOE = [
  '........00000.',
  '.......0bbbbb0',
  '...0000bb000b0',
  '.00bbbbbbbbbb0',
  '0bbbbbbbbbbbb0',
  '0eeeeeeeeeeee0',
  '0eeeeee00eeee0',
  '.0000000.0000.',
];

/** the whole team in the town fountain at night; the policeman has other things to look at, and somebody's shoes */
const FOUNTAIN_TEAM: ChroniclePicture = {
  label: '밤 분수에 들어앉은 감독과 선수들',
  art: {
    ...photoArt((c, f) => {
      bands(c, 0, [['1', 18], ['2', 26], ['3', 26], ['u', 30]]);
      for (const [x, y] of [[22, 8], [70, 14], [196, 7], [232, 20], [268, 10], [288, 30], [344, 34]] as const) c.rect(x, y, 1, 1, '7');
      crescent(c, 324, 17, 9, 'a');
      // the sleeping houses, all shutters closed but one
      const house = (x: number, w: number, y: number, ink: string) => {
        c.rect(x, y, w, 100 - y, ink).fill(poly([[x - 3, y], [x + 8, y - 13], [x + w - 8, y - 13], [x + w + 3, y]]), '0');
        for (let j = 0; j < 2; j++) for (let i = 0; i < Math.floor(w / 18); i++) c.rect(x + 6 + i * 18, y + 7 + j * 20, 9, 12, '0').rect(x + 10 + i * 18, y + 7 + j * 20, 1, 12, ink);
      };
      house(-14, 62, 44, '1');
      house(48, 44, 34, '2');
      house(92, 58, 48, '1');
      house(150, 46, 38, '2');
      house(196, 58, 46, '1');
      c.rect(226, 53, 9, 12, 'y').rect(230, 53, 1, 12, 'b');
      house(346, 40, 40, '1');
      // the square
      c.rect(0, 98, 360, 46, '2').rect(0, 98, 360, 1, '4');
      c.fill(oval(148, 128, 172, 20), '3');
      // the basin
      c.fill(join(oval(148, 124, 124, 17), box(24, 108, 248, 16)), '4');
      for (let i = -4; i <= 4; i++) c.rect(148 + i * 27 - Math.sign(i) * i * i, 122 - Math.round(i * i * 0.6) + 2, 2, 17, '3');
      c.fill(oval(148, 110, 124, 17), '6').fill(oval(148, 109, 124, 17), '7').fill(oval(148, 110, 115, 13), 'w');
      c.fill(oval(148, 108, 96, 8), 'z');
      // the pillar with the stone fish
      c.rect(141, 60, 16, 44, '5').rect(141, 60, 4, 44, '6').rect(153, 60, 4, 44, '4').rect(133, 55, 32, 5, '6').rect(133, 55, 32, 1, '7').rect(133, 60, 32, 1, '3');
      edged(c, (t) => {
        t.fill(poly([[160, 38], [170, 34], [172, 22], [164, 13], [177, 17], [189, 14], [181, 23], [178, 38], [166, 50]]), '5');
        t.fill(oval(150, 42, 19, 13), '6').fill(oval(148, 39, 15, 8), '7').fill(poly([[142, 31], [150, 21], [162, 26], [162, 33]]), '5');
        t.rect(128, 36, 5, 4, '7').rect(128, 42, 5, 4, '6').rect(153, 42, 7, 2, '5').rect(155, 44, 7, 2, '5').rect(157, 46, 6, 2, '5');
      });
      c.rect(137, 35, 4, 4, '0').rect(138, 35, 1, 1, '8').rect(128, 40, 5, 2, '0');
      // what it spits, and where
      for (let i = 0; i <= 29; i++) {
        const y = Math.round(40 - i * 0.7 + i * i * 0.085);
        c.rect(129 - i, y, 1, i > 18 ? 5 : 3, '7').px(129 - i, y, '8');
      }
      for (const [x, y] of [[94, 86], [110, 84], [115, 87], [89, 84]] as const) c.rect(x, y, 2, 2, '8');
      // loose drops at his ears: they suit every head of hair, and none
      for (const [x, y, ink] of [[91, 90, '8'], [87, 96, '7'], [90, 101, '8'], [84, 89, '7'], [121, 89, '8'], [125, 95, '7'], [121, 100, '8'], [128, 88, '7']] as const) f.rect(x, y, 2, 2, ink);
      // the water around them
      for (const [x, y, w] of [[66, 105, 30], [106, 110, 32], [188, 110, 30], [230, 106, 48], [146, 115, 38]] as const) f.rect(x - (w >> 1), y, w, 1, '7').rect(x - (w >> 1) + 4, y + 2, w - 12, 1, 'z').rect(x - 6, y + 4, 14, 1, '7');
      // the officer studies the moon
      lit(f, (t) => {
        t.rect(301, 132, 13, 4, '0').rect(312, 132, 13, 4, '0').rect(303, 107, 9, 26, '0').rect(313, 107, 8, 26, '0');
        t.fill(poly([[301, 110], [323, 110], [325, 93], [321, 85], [307, 83], [300, 90]]), '0');
        t.fill(capsule(308, 89, 4, 298, 98, 3), '0').fill(capsule(298, 98, 3, 297, 105, 3), '0');
        t.fill(turned(join(box(305, 68, 14, 11), box(319, 71, 3, 3), box(318, 76, 2, 2), box(307, 78, 8, 8)), 312, 78, -24), '0');
      }, -1, 'z');
      const helmet = (shape: Shape, ink: string) => f.fill(turned(shape, 312, 78, -24), ink);
      helmet(join(poly([[302, 68], [303, 59], [308, 53], [316, 53], [321, 59], [322, 68]]), box(310, 50, 4, 4), box(300, 67, 25, 3)), '0');
      helmet(box(303, 65, 19, 1), '5');
      helmet(box(301, 59, 2, 9), 'z');
      helmet(box(315, 58, 4, 5), 'y');
      f.rect(302, 102, 21, 2, '4').rect(320, 102, 4, 2, 'y');
      // a pair of brown shoes that are not his
      f.line(296, 107, 288, 111, '7').line(296, 107, 294, 119, '7').art(276, 110, SHOE).art(283, 119, SHOE);
    }),
    palette: { ...HOUSE, w: '#25566b', z: '#4a8b99' },
  },
  people: [
    { who: 6, shirt: 'ours', x: 66, footY: 133, action: 'idle', frame: 1, view: 3, faceMood: 'joy', within: [0, 0, 360, 105] },
    { who: 'manager', x: 106, footY: 138, expression: 'cheer_grin', within: [0, 0, 360, 110] },
    { who: 'star', shirt: 'own', x: 188, footY: 138, action: 'idle', frame: 1, view: 3, faceMood: 'joy', within: [0, 0, 360, 110] },
    { who: 4, shirt: 'ours', x: 230, footY: 134, action: 'react_arms_appeal', frame: 1, view: 3, faceMood: 'joy', within: [0, 0, 360, 106] },
    { who: 9, shirt: 'ours', x: 146, footY: 143, action: 'story_team_hug', frame: 1, view: 3, faceMood: 'joy', within: [0, 0, 360, 115] },
  ],
};

/** the goal comes over the radio: nobody in the shop finishes what he was doing */
const BARBER_STRIPE: ChroniclePicture = {
  label: '라디오 중계에 가위질을 멈춘 이발소',
  art: {
    ...photoArt((c) => {
      c.rect(0, 0, 360, 104, 'e').rect(0, 0, 360, 7, '0').rect(0, 7, 360, 1, 'f').rect(0, 78, 360, 26, 'w');
      for (let x = 6; x < 360; x += 40) c.rect(x, 85, 30, 13, 'd').rect(x + 1, 86, 28, 11, 'w');
      // the afternoon comes in from the left
      for (const x of [-30, 70, 170]) c.tint(poly([[x, 8], [x + 52, 8], [x + 116, 104], [x + 64, 104]]), { e: 'f', w: 'e' });
      // tiles
      for (const [y, h, w] of [[104, 9, 22], [113, 13, 28], [126, 18, 36]] as const) for (let i = -9; i < 9; i++) c.rect(180 + i * w, y, w, h, (i + y) % 2 ? '2' : '3');
      c.rect(0, 102, 360, 2, 'd');
      for (const x of [62, 160, 262]) {
        c.rect(x - 35, 14, 70, 54, 'd').rect(x - 34, 15, 68, 52, 'b').rect(x - 31, 18, 62, 47, '4');
        const glass = box(x - 31, 18, 62, 47);
        const sheen = poly([[x - 4, 18], [x + 18, 18], [x - 14, 65], [x - 31, 65], [x - 31, 58]]);
        c.fill({ ...glass, has: (px, py) => glass.has(px, py) && sheen.has(px, py) }, '5');
      }
      c.rect(0, 70, 360, 5, 'd').rect(0, 70, 360, 1, 'b');
      for (const [x, h, ink] of [[104, 13, 'r'], [111, 9, '6'], [117, 15, '3'], [186, 10, '7'], [238, 9, '6'], [330, 14, '3'], [338, 10, 'r'], [345, 13, '6']] as const) c.rect(x, 70 - h, 6, h, ink).rect(x + 2, 67 - h, 2, 3, '0');
      // the pole
      edged(c, (t) => {
        t.rect(9, 20, 12, 5, '6').rect(9, 58, 12, 5, '6').rect(10, 25, 10, 33, 'S');
        for (let y = 25; y < 58; y++) for (let x = 10; x < 20; x++) if ((x + y) % 11 < 5) t.px(x, y, 'P');
      });
      // the radio
      c.tint(join(oval(211, 54, 40, 20), box(171, 54, 80, 20)), { e: 'f', 4: '5' }).tint(join(oval(211, 50, 29, 21), box(182, 50, 59, 20)), { f: 'b', e: 'b', 5: '6' });
      edged(c, (t) => {
        t.fill(join(oval(211, 50, 17, 17), box(194, 50, 34, 20)), 'e').fill(join(oval(211, 50, 13, 13), box(198, 50, 26, 8)), 'y').fill(oval(211, 49, 9, 9), 'a');
        for (const x of [202, 206, 210, 214, 218]) t.rect(x, 38, 2, 20, 'f');
        t.rect(198, 60, 26, 3, 'a').rect(200, 65, 4, 4, 'y').rect(218, 65, 4, 4, 'y');
      });
      // the chairs from behind, a cape in each
      for (const x of [62, 160, 262]) {
        c.fill(oval(x, 137, 21, 4), '0').fill(oval(x, 135, 16, 4), '5').rect(x - 4, 118, 8, 16, '5').rect(x - 4, 118, 2, 16, '7');
        if (x < 200) edged(c, (t) => t.fill(poly([[x - 7, 74], [x + 7, 74], [x + 21, 83], [x + 26, 113], [x - 26, 113], [x - 21, 83]]), '6').fill(poly([[x + 7, 74], [x + 21, 83], [x + 26, 113], [x + 18, 113], [x + 14, 86]]), '5'));
        // the third one has thrown up his arms: they lift the cape at the shoulders
        else edged(c, (t) => {
          for (const s of [-1, 1]) t.fill(join(capsule(x + s * 24, 70, 3.4, x + s * 22, 50, 2.8), oval(x + s * 22, 45, 4.8, 5)), 'x');
          t.fill(join(poly([[x - 7, 74], [x + 7, 74], [x + 16, 82], [x + 18, 113], [x - 18, 113], [x - 16, 82]]), capsule(x - 13, 83, 5, x - 24, 71, 4.6)), '6').fill(join(capsule(x + 13, 83, 5, x + 24, 71, 4.6), poly([[x + 8, 76], [x + 16, 82], [x + 18, 113], [x + 11, 113]])), '5');
        });
        edged(c, (t) => t.fill(join(box(x - 16, 91, 32, 27), box(x - 14, 89, 28, 2)), 'c').rect(x - 14, 89, 28, 2, 'r').rect(x - 16, 91, 2, 25, 'r').rect(x - 26, 104, 8, 4, 'c').rect(x + 18, 104, 8, 4, 'c'));
      }
      // half a beard of foam
      c.fill(join(oval(62, 61, 10, 11), box(70, 60, 4, 4), box(57, 70, 9, 6)), '0');
      edged(c, (t) => t.fill(join(oval(65, 70, 5, 4), oval(71, 70, 5, 3.5), oval(69, 75, 7, 6), oval(74, 77, 4, 4), oval(70, 82, 4, 4)), '8'));
      // a towel around the head
      c.fill(join(oval(160, 63, 9, 10), box(168, 62, 4, 4), box(167, 69, 3, 2), box(155, 70, 9, 6)), '0');
      edged(c, (t) => t.fill(join(oval(160, 54, 12, 8), oval(155, 45, 6, 5)), '7').line(149, 57, 166, 48, '5').line(154, 60, 171, 53, '5').line(151, 46, 158, 49, '5'));
      // and one who came for a trim
      edged(c, (t) => t.fill(oval(262, 60, 11.5, 12.5), 'd').rect(257, 71, 10, 5, 'x').rect(249, 60, 2, 5, 'x').rect(273, 60, 2, 5, 'x'));
      c.rect(258, 48, 8, 24, 'x').rect(258, 47, 8, 1, '0');
      // the barber
      c.fill(oval(320, 138, 18, 3), '0').rect(309, 118, 9, 20, '0').rect(321, 118, 9, 20, '0').rect(306, 135, 12, 3, '0').rect(320, 135, 13, 3, '0');
      edged(c, (t) => {
        t.fill(join(capsule(309, 86, 5, 297, 68, 4), capsule(297, 68, 4, 300, 48, 3)), '6').fill(join(capsule(329, 86, 5, 343, 70, 4), capsule(343, 70, 4, 341, 50, 3)), '6');
        t.fill(poly([[307, 82], [313, 78], [326, 78], [332, 82], [334, 122], [304, 122]]), '7').rect(326, 88, 6, 34, '6').rect(318, 88, 1, 34, '5');
      });
      c.fill(join(oval(319, 64, 10, 11), box(306, 63, 4, 4), box(315, 73, 9, 6)), '0').fill(oval(300, 43, 4, 4), '0').fill(oval(341, 45, 4, 4), '0');
      c.line(299, 46, 292, 58, '0').line(292, 58, 296, 76, '0').line(296, 76, 292, 100, '0');
      edged(c, (t) => {
        t.rect(296, 25, 8, 16, 'r').rect(296, 25, 2, 16, 'x').rect(295, 21, 10, 5, '7');
        for (let i = 0; i < 5; i++) t.rect(295 + i * 2, 18, 1, 3, '8');
        t.rect(338, 30, 3, 14, 'y');
        for (let i = 0; i < 7; i++) t.rect(341, 30 + i * 2, 3, 1, 'y');
      });
      for (const [x, y] of [[272, 40], [288, 32], [275, 50], [251, 38], [247, 47]] as const) c.rect(x, y, 3, 2, 'd');
    }, [['hero-pixel-twinkle', (c) => {
      for (const r of [23, 29]) for (let y = -8; y <= 8; y++) c.rect(211 - Math.round(Math.sqrt(r * r - y * y)), 48 + y, 2, 1, 'a');
    }]]),
    palette: { ...HOUSE, w: '#2b1f1a' },
  },
};

/** ten seconds on the timer, and the manager's place is taken */
const SELF_TIMER: ChroniclePicture = {
  label: '단체 사진에 늦지 않으려고 뛰는 감독',
  art: {
    ...photoArt((c, f) => {
      bands(c, 0, [['3', 14], ['4', 22], ['v', 22]]);
      for (const [x, y, w] of [[24, 14, 62], [196, 12, 52], [292, 22, 60]] as const) c.rect(x, y, w, 4, '5').rect(x + 12, y - 4, w - 28, 4, '5').rect(x + w - 14, y, 14, 1, 'a').rect(x + w - 24, y - 4, 8, 1, 'a');
      // the trees catch the last sun
      for (let i = 0; i < 16; i++) {
        const r = 10 + ((i * 5) % 7);
        c.fill(oval(i * 25, 58, 17, r), 'x').fill(oval(i * 25 - 3, 60, 16, r), 'g');
      }
      c.rect(0, 56, 360, 88, 'h');
      for (let i = 0; i < 5; i++) c.fill(poly([[322 - i * 90, 56], [350 - i * 90, 56], [290 - i * 150, 144], [226 - i * 150, 144]]), 'G');
      c.rect(0, 56, 360, 2, 'w').rect(0, 126, 360, 2, '6');
      // the goal behind them
      c.rect(148, 30, 168, 3, '8').rect(148, 30, 3, 42, '8').rect(313, 30, 3, 42, '8');
      for (let x = 158; x < 313; x += 9) c.rect(x, 33, 1, 38, '5');
      for (let y = 41; y < 72; y += 9) c.rect(151, y, 162, 1, '5');
      // everybody's evening shadow
      for (const [x, y] of [[168, 98], [196, 98], [274, 98], [302, 98], [182, 111], [210, 111], [260, 111], [288, 111], [236, 113], [126, 140]] as const) c.tint(poly([[x - 9, y - 1], [x + 9, y - 1], [x - 22, y + 23], [x - 48, y + 23]]), { G: 'g', h: 'g', 6: '4' });
      // the guest
      f.art(222, 82, GOOSE);
      // the camera
      lit(f, (t) => {
        t.fill(poly([[34, 100], [44, 100], [22, 144], [10, 144]]), '0').fill(poly([[42, 100], [52, 100], [82, 144], [70, 144]]), '0').rect(39, 96, 8, 48, '0').rect(26, 92, 34, 9, '0');
        t.fill(join(box(6, 46, 66, 46), box(8, 44, 62, 50), poly([[24, 44], [31, 32], [51, 32], [58, 44]])), '0').rect(72, 52, 12, 34, '0').rect(84, 50, 14, 38, '0').rect(98, 48, 5, 42, '0');
        t.rect(10, 38, 9, 6, '0');
      }, 1, 'x');
      f.rect(8, 62, 64, 2, '3').rect(76, 52, 2, 34, '3').rect(88, 50, 2, 38, '3').rect(93, 50, 2, 38, '3').rect(34, 36, 14, 4, '3').rect(12, 70, 42, 16, '1').rect(12, 70, 42, 1, '3');
      f.fill(oval(64, 52, 4, 4), 'r').rect(62, 50, 2, 2, 'x');
      // he flies
      edged(f, (t) => {
        for (let i = 0; i < 24; i++) t.rect(115 - i, 105 + Math.round(Math.sin(i / 3.6) * 2 - i * 0.12), 1, 4, Math.floor(i / 4) % 2 ? 'S' : 'P');
        t.rect(115, 105, 9, 4, 'P').rect(118, 105, 3, 4, 'S');
      });
      for (const [x, y, w] of [[100, 116, 8], [94, 123, 9], [92, 131, 8]] as const) f.rect(x, y, w, 1, '7');
      f.rect(103, 136, 5, 3, 'w').rect(97, 133, 3, 2, 'w').rect(92, 139, 4, 1, 'w');
    }, [['hero-pixel-twinkle', (c) => { c.fill(oval(64, 52, 6, 6), 'r').fill(oval(64, 52, 3, 3), 'a'); }]]),
    palette: { ...HOUSE, w: '#5f7f3e' },
  },
  people: [
    { who: 6, shirt: 'ours', x: 168, footY: 98, action: 'story_team_hug', frame: 1, view: 3, faceMood: 'joy' },
    { who: 'star', shirt: 'own', x: 196, footY: 98, action: 'react_arms_appeal', frame: 1, view: 3, faceMood: 'joy' },
    { who: 4, shirt: 'ours', x: 302, footY: 98, action: 'story_team_hug', frame: 1, view: 3, faceMood: 'joy' },
    { who: 9, shirt: 'ours', x: 274, footY: 98, action: 'react_arms_appeal', frame: 1, view: 3, faceMood: 'joy' },
    { who: 14, shirt: 'ours', x: 182, footY: 112, action: 'slip_sit_fall', frame: 4, view: 3, faceMood: 'joy' },
    { who: 13, shirt: 'ours', x: 210, footY: 112, action: 'story_sock_pull_up', frame: 4, view: 3, faceMood: 'joy' },
    { who: 12, shirt: 'ours', x: 260, footY: 112, action: 'story_woodwork_head_hold', frame: 4, view: 3, faceMood: 'joy' },
    { who: 5, shirt: 'ours', x: 288, footY: 112, action: 'slip_sit_fall', frame: 4, view: 3, faceMood: 'joy' },
    { who: 'manager', x: 120, footY: 137, side: true, step: 3, arm: 'point' },
  ],
};

/** the seismograph on the hill did not miss the winning goal */
const NEEDLE_JUMP: ChroniclePicture = {
  label: '경기장 함성에 크게 튄 지진계 바늘',
  when: (s) => !s.away && !s.neutral,
  art: photoArt((c) => {
    c.rect(0, 0, 360, 144, '1');
    // the lamp over the drum, its light on the wall
    c.fill(poly([[70, 20], [112, 20], [186, 120], [-6, 120]]), '2');
    // the window: the town in the valley, and what is going on there
    const arch = (grow: number): Shape => {
      const round = join(oval(268, 58, 78 + grow, 50 + grow), box(190 - grow, 58, 156 + grow * 2, 42));
      return { ...round, has: (x, y) => y < 101 && round.has(x, y) };
    };
    const pane = arch(0);
    const inside = (shape: Shape, ink: string) => c.fill({ ...pane, has: (x, y) => pane.has(x, y) && shape.has(x, y) }, ink);
    c.fill(arch(4), '4');
    inside(box(180, 0, 180, 110), '2');
    inside(box(180, 46, 180, 24), '3');
    inside(oval(230, 72, 54, 34), '4');
    for (const [x, y] of [[262, 22], [282, 16], [330, 38], [318, 24], [300, 34], [250, 15]] as const) c.px(x, y, '7');
    for (const [x, d] of [[207, -9], [223, -3], [237, 3], [253, 9]] as const) inside(poly([[x - 1, 72], [x + 2, 72], [x + d + 6, 34], [x + d - 5, 34]]), '5');
    inside(box(180, 80, 180, 20), '0');
    inside(join(oval(346, 90, 66, 30), oval(178, 96, 36, 18)), '1');
    for (let i = 0; i < 30; i++) c.rect(192 + ((i * 37) % 152), 89 + ((i * 7) % 11), 2, 1, i % 4 ? 'b' : 'y');
    // it stands down there like a bowl full of light
    c.fill(join(oval(230, 84, 32, 6), box(198, 74, 64, 10)), 'p');
    for (let x = 200; x < 262; x += 6) c.rect(x, 76, 1, 13, 'P');
    c.fill(oval(230, 74, 34, 8), '7').fill(oval(230, 74, 31, 6), 'a').fill(oval(230, 75, 25, 4), 'H');
    for (const x of [266, 306]) inside(box(x, 6, 3, 94), '4');
    c.rect(182, 100, 172, 5, '5').rect(182, 100, 172, 1, '6');
    c.rect(0, 118, 360, 26, '2').rect(0, 118, 360, 1, '3');
    // the chair he has just left
    c.rect(316, 138, 38, 2, '0');
    edged(c, (t) => t.rect(323, 118, 2, 17, 'e').rect(317, 134, 37, 4, 'f').rect(317, 116, 16, 3, 'f').rect(333, 115, 4, 20, 'f').rect(337, 116, 3, 18, 'r').rect(350, 131, 4, 7, 'f'));
    // the scientist
    lit(c, (t) => {
      t.rect(289, 126, 8, 12, '0').rect(300, 126, 8, 12, '0').rect(285, 136, 12, 3, '0').rect(298, 136, 12, 3, '0');
      t.fill(join(capsule(287, 84, 5, 275, 70, 4), capsule(275, 70, 4, 277, 50, 3), capsule(310, 84, 5, 322, 70, 4), capsule(322, 70, 4, 320, 50, 3)), '6');
      t.fill(poly([[285, 82], [292, 78], [305, 78], [312, 82], [316, 127], [281, 127]]), '6').rect(298, 82, 1, 45, '4');
      t.fill(oval(277, 47, 4, 4), '0').fill(oval(320, 47, 4, 4), '0').fill(join(oval(298, 66, 10, 11), box(294, 74, 9, 6)), '0');
      for (const [x, y] of [[286, 58], [289, 52], [295, 50], [301, 50], [306, 53], [309, 59]] as const) t.rect(x, y, 3, 7, '0');
    }, -1, 'y');
    // the desk
    c.rect(0, 122, 252, 22, 'e').rect(0, 122, 252, 3, 'f').rect(0, 122, 252, 1, 'b').rect(249, 125, 3, 19, 'd');
    // the drum
    c.rect(14, 104, 10, 18, '0').rect(150, 104, 10, 18, '0').rect(6, 119, 164, 4, '0');
    c.rect(0, 50, 164, 62, '6').rect(0, 53, 164, 12, '7').rect(0, 49, 164, 1, '0').rect(0, 112, 164, 1, '0').rect(0, 101, 164, 11, '5');
    c.fill(oval(164, 81, 10, 32), '0').fill(oval(164, 81, 9, 31), '4').fill(oval(164, 81, 7, 25), '3').fill(oval(164, 81, 3, 6), 'y');
    // a quiet evening, up to here
    for (const y of [60, 69]) for (let x = 0; x < 156; x += 6) c.rect(x, y + ((x / 6) % 5 === 2 ? 1 : 0), 6, 1, '4');
    for (let x = 0; x < 84; x += 6) c.rect(x, 90 + ((x / 6) % 4 === 1 ? 1 : 0), 6, 2, 'r');
    const jag = [[84, 90], [90, 72], [96, 101], [103, 53], [111, 107], [118, 51], [126, 96], [131, 79]] as const;
    for (let i = 1; i < jag.length; i++) for (const d of [0, 1]) c.line(jag[i - 1][0] + d, jag[i - 1][1], jag[i][0] + d, jag[i][1], 'r', 2);
    // the needle
    edged(c, (t) => t.rect(184, 84, 5, 38, 'b').rect(180, 119, 13, 4, 'b').line(132, 79, 184, 85, 'y', 2).rect(182, 82, 9, 7, 'y'));
    // the lamp
    c.rect(89, 0, 3, 12, '0');
    edged(c, (t) => t.fill(poly([[82, 8], [99, 8], [116, 21], [65, 21]]), 'b').rect(72, 21, 37, 3, 'a').rect(82, 8, 4, 2, 'y'));
    // his tea
    c.fill(oval(218, 138, 25, 5), 'd');
    edged(c, (t) => {
      t.fill(oval(218, 136, 23, 5), '6').fill(oval(240, 124, 7, 6), '7').fill(oval(240, 124, 3, 3), 'f');
      t.fill(join(poly([[199, 118], [237, 118], [230, 136], [206, 136]]), oval(218, 118, 19, 6)), '7').rect(226, 124, 4, 11, '6').fill(oval(218, 118, 17, 5), 'c').fill(oval(218, 118, 12, 4), 'x').fill(oval(218, 118, 9, 3), 'c').fill(oval(218, 118, 4, 1.6), 'x');
    });
  }),
};

/** the evening as a book; one of theirs has a fold and will not stand up again */
const POPUP_BOOK: ChroniclePicture = {
  label: '종이 경기장이 펼쳐지는 입체 그림책과 감독',
  art: hostedArt((c, f, host) => {
    // a final has a half for each side
    const final = host.main === '4';
    const seats = (i: number) => (!final ? host.dark : i < 3 ? 'p' : 'q');
    const flag = (i: number) => (!final ? (i % 2 ? host.main : host.trim) : i < 3 ? 'P' : 'Q');
    c.rect(0, 0, 360, 36, '1').rect(0, 32, 360, 5, '3').rect(0, 32, 360, 1, '4').rect(0, 37, 360, 107, '1');
    // the lamp on the floor and the round carpet
    c.fill(oval(36, 24, 56, 34), '2').fill(oval(36, 24, 36, 26), '3');
    c.rect(0, 32, 360, 5, '3').rect(0, 32, 360, 1, '4').rect(0, 37, 360, 40, '1');
    c.fill(oval(180, 102, 180, 50), 'c').fill(oval(180, 102, 175, 47), 'u');
    c.tint(oval(44, 90, 112, 52), { u: 'v', c: 'x' });
    edged(c, (t) => t.rect(33, 30, 4, 36, 'b').rect(21, 66, 28, 4, 'b').fill(poly([[24, 6], [46, 6], [58, 30], [12, 30]]), 'y').rect(12, 29, 47, 3, 'a'));
    // the covers and the pages, printed as a pitch
    c.fill(poly([[56, 94], [292, 94], [318, 141], [26, 141]]), '0').fill(poly([[58, 94], [290, 94], [314, 138], [30, 138]]), '3');
    c.fill(poly([[62, 92], [174, 90], [174, 131], [38, 134]]), '6').fill(poly([[174, 90], [286, 92], [306, 134], [174, 131]]), '5');
    c.fill(poly([[70, 95], [170, 93], [170, 127], [50, 130]]), 'G').fill(poly([[178, 93], [278, 95], [294, 130], [178, 127]]), 'h');
    c.rect(173, 90, 2, 42, '4');
    // the paper stand, folded like an accordion
    const top = (k: number) => 28 + Math.abs(k - 3) * 4;
    for (let i = 0; i < 6; i++) {
      const x = 72 + i * 34;
      const slope = (k: number) => Math.round(top(i) + ((top(i + 1) - top(i)) * k) / 34);
      const shade = i % 2 === 1;
      edged(c, (t) => t.fill(poly([[x, top(i)], [x + 34, top(i + 1)], [x + 34, 94], [x, 94]]), shade ? '2' : '3'));
      for (let k = 0; k < 34; k++) c.rect(x + k, slope(k), 1, 10, shade ? '4' : '5').rect(x + k, slope(k) + 8, 1, 2, shade ? host.dark : host.main);
      for (let r = 0; r < 5; r++) for (let k = 0; k < 5; k++) {
        const hx = x + 3 + k * 6 + (r % 2) * 3;
        const hy = slope(hx - x) + 14 + r * 9;
        c.rect(hx, hy, 3, 3, shade ? 'v' : 'x').rect(hx - 1, hy + 3, 5, 3, seats(i));
      }
      if (i) c.rect(x, top(i) - 9, 1, 10, '7').rect(x + 1, top(i) - 9, 7, 5, flag(i));
    }
    // the paper goal
    edged(c, (t) => t.rect(50, 76, 52, 3, '7').rect(50, 76, 3, 40, '7').rect(99, 76, 3, 40, '7'));
    for (let x = 59; x < 99; x += 8) c.rect(x, 79, 1, 32, '6');
    for (let y = 86; y < 112; y += 8) c.rect(53, y, 46, 1, '6');
    // and its keeper
    c.fill(join(oval(77, 103, 15, 12), oval(77, 114, 19, 9), box(62, 112, 30, 9)), '7').rect(60, 106, 4, 1, '5').rect(90, 106, 5, 1, '5');
    f.rect(61, 121, 32, 3, '7').rect(61, 124, 32, 1, '5');
    // the men are cut out of paper
    for (const [x, y] of [[136, 119], [174, 123], [212, 119], [250, 122]] as const) {
      c.fill(join(oval(x, y - 43, 15, 14), box(x - 13, y - 33, 26, 14), capsule(x - 10, y - 30, 4, x - 17, y - 42, 4), capsule(x + 10, y - 30, 4, x + 17, y - 42, 4), box(x - 11, y - 20, 22, 21)), '7');
      f.rect(x - 14, y, 28, 3, '7').rect(x - 14, y + 3, 28, 1, '5');
    }
    // the corner that wants to turn over, and the one who will not let it
    edged(f, (t) => t.fill(poly([[262, 134], [306, 134], [300, 110], [289, 113], [280, 124]]), '7').fill(poly([[276, 131], [301, 131], [296, 115], [289, 117], [283, 126]]), '4'));
    // he kneels behind the other books of the evening
    edged(f, (t) => {
      t.rect(306, 122, 48, 7, 'c').rect(306, 122, 48, 1, 'r').rect(312, 122, 3, 7, 'b').rect(344, 122, 3, 7, 'b');
      t.rect(311, 130, 52, 6, '4').rect(311, 130, 52, 1, '6').rect(318, 130, 3, 6, '7');
      t.rect(303, 137, 56, 7, 'f').rect(303, 137, 56, 1, 'b').rect(310, 137, 3, 7, 'e').rect(346, 137, 3, 7, 'e');
    });
  }),
  people: [
    { who: 'keeper', shirt: 'theirs', x: 77, footY: 121, action: 'gk_concede_turf_slap', frame: 4, view: 3, faceMood: 'dejected', shadow: false },
    { who: 12, shirt: 'ours', x: 136, footY: 119, action: 'celebrate_point_sky', frame: 1, view: 3, faceMood: 'joy', shadow: false },
    { who: 'star', shirt: 'own', x: 174, footY: 123, action: 'celebrate_point_sky', frame: 4, view: 3, faceMood: 'joy', shadow: false },
    { who: 14, shirt: 'ours', x: 212, footY: 119, action: 'celebrate_point_sky', frame: 1, view: 3, faceMood: 'joy', shadow: false },
    { who: 4, shirt: 'ours', x: 250, footY: 122, action: 'celebrate_point_sky', frame: 4, view: 3, faceMood: 'joy', shadow: false },
    { who: 'manager', x: 330, footY: 150, side: true, flip: true, arm: 'point', within: [260, 0, 100, 128] },
  ],
};

const SWALLOW = [
  '.....0000...............',
  '......000000............',
  '.......00000000.........',
  '........000000000.......',
  '00.......00000000000....',
  '.0000.....00000000000...',
  '...0000000000000000rrr..',
  '......00000000000000rrbb',
  '..0000000777777777777r..',
  '000.....00077777777.....',
  '.........00000000.......',
  '........000000..........',
  '.......0000.............',
  '......000...............',
];

/** up he goes, one shoe further than the rest of him */
const MANAGER_TOSS: ChroniclePicture = {
  label: '선수들이 하늘 높이 던져 올린 감독',
  art: hostedArt((c, f, host) => {
    c.rect(0, 0, 360, 144, '1');
    // the far stand, out of focus
    c.rect(0, 0, 360, 10, '0');
    for (let j = 0; j < 15; j++) for (let i = 0; i < 46; i++) {
      const n = j * 46 + i;
      const y = 14 + j * 8 + (j > 6 ? 10 : 0);
      // a final has a half for each side
      const [dark, main] = host.main !== '4' ? [host.dark, host.main] : i < 24 ? ['q', 'Q'] : ['p', 'P'];
      if (scatter(n, 5, 100) < 66) c.rect(i * 8 + (j % 2) * 4, y, 4, 4, [dark, main, dark, '5', '4', '3', '2'][scatter(n, 9, 7)]);
    }
    c.rect(0, 68, 360, 11, '0').rect(0, 69, 360, 8, host.dark).rect(0, 69, 360, 1, host.main);
    for (let x = 10; x < 360; x += 48) c.rect(x, 72, 26, 2, host.trim);
    // the lamps
    for (const [r, ink] of [[106, '2'], [82, '3'], [62, '4'], [40, '5']] as const) c.fill(oval(72, 20, r * 1.25, r * 0.9), ink);
    edged(c, (t) => {
      t.rect(38, 4, 68, 34, '3');
      for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) t.rect(41 + i * 11, 7 + j * 10, 8, 8, 'a').rect(43 + i * 11, 9 + j * 10, 4, 4, '8');
    });
    // his shoe has gone higher than he has, a swallow only just gets round it
    edged(f, (t) => {
      const part = (shape: Shape, ink: string) => t.fill(turned(shape, 154, 20, -28), ink);
      part(poly([[143, 12], [152, 12], [156, 18], [166, 20], [168, 27], [142, 27]]), '1');
      part(box(142, 26, 27, 2), 'b');
      part(box(144, 12, 8, 2), 'x');
      part(box(154, 17, 2, 4), '7');
      part(box(158, 21, 7, 1), '5');
    }, '7');
    for (const [x, y] of [[108, 30], [114, 30], [120, 31], [125, 34], [128, 39]] as const) f.rect(x, y, 3, 1, '8');
    f.art(120, 44, SWALLOW);
    // the other foot is in a sock now
    edged(f, (t) => t.rect(198, 78, 6, 8, '7').rect(198, 84, 9, 3, '7').rect(198, 80, 6, 2, 'P'));
    for (const [x, h] of [[182, 9], [212, 9], [190, 6], [204, 6]] as const) f.rect(x, 92, 1, h, '7');
    for (let i = 0; i < 46; i++) {
      const x = scatter(i, 21, 352);
      const y = scatter(i, 22, 120);
      if (Math.abs(x - 196) > 30 && (y < 92 || x < 90 || x > 300) && (x < 112 || x > 176 || y > 62)) f.rect(x, y, scatter(i, 23, 2) ? 3 : 2, scatter(i, 23, 2) ? 2 : 3, '87Sy'[scatter(i, 24, 4)]);
    }
  }),
  people: [
    { who: 'manager', x: 196, footY: 86, pose: 'arms_up_cheer', expression: 'cheer_grin', shadow: false },
    { who: 2, shirt: 'ours', x: 140, footY: 160, action: 'celebrate_point_sky', frame: 1, view: 3, faceMood: 'joy' },
    { who: 'star', shirt: 'own', x: 200, footY: 157, action: 'celebrate_point_sky', frame: 4, view: 3, faceMood: 'joy' },
    { who: 9, shirt: 'ours', x: 258, footY: 161, action: 'celebrate_point_sky', frame: 1, view: 3, faceMood: 'joy' },
    { who: 14, shirt: 'ours', x: 168, footY: 174, action: 'story_applause_overhead', frame: 5, view: 4 },
    { who: 4, shirt: 'ours', x: 230, footY: 175, action: 'celebrate_point_sky', frame: 2, view: 4 },
    { who: 7, shirt: 'ours', x: 288, footY: 176, action: 'story_applause_overhead', frame: 5, view: 4 },
    { who: 11, shirt: 'ours', x: 108, footY: 176, action: 'celebrate_point_sky', frame: 2, view: 4 },
  ],
};

/** a mown stripe that knows exactly when he looked up */
const MOWER_BREAKFAST: ChroniclePicture = {
  label: '다음 날 아침까지 켜진 점수판을 바라보는 잔디 관리인',
  when: (s) => !s.away && !s.neutral,
  score: { x: 268, y: 33, dot: 5 },
  art: {
    ...photoArt((c, f) => {
      bands(c, 0, [['4', 12], ['z', 22], ['x', 14]]);
      for (const [x, y, w] of [[24, 14, 66], [118, 22, 60], [150, 7, 40]] as const) c.rect(x, y, w, 3, 'x').rect(x + 10, y - 2, w - 24, 2, 'x').rect(x + 6, y + 3, w - 16, 1, 'y');
      // the empty stand and the board above it
      c.fill(poly([[0, 44], [360, 38], [360, 70], [0, 70]]), '1');
      for (let j = 0; j < 3; j++) for (let i = 0; i < 60; i++) c.rect(i * 6 + j * 2, 49 + j * 6, 4, 3, i * 6 < 200 ? 'p' : '3');
      c.rect(0, 67, 360, 1, '0').rect(0, 68, 360, 5, '3').rect(0, 68, 360, 1, 'x');
      c.rect(226, 56, 5, 12, '0').rect(306, 56, 5, 12, '0');
      c.rect(198, 8, 140, 50, '0').rect(200, 10, 136, 46, '4').rect(202, 12, 132, 42, '0').rect(204, 15, 12, 36, '4').rect(320, 15, 12, 36, '4').rect(205, 16, 10, 34, 'P').rect(321, 16, 10, 34, 'Q').rect(205, 30, 10, 6, 'S').rect(321, 30, 10, 6, 'T');
      // the grass, wet and rosy on the side of the sun
      c.rect(0, 73, 360, 71, 'G').rect(0, 73, 360, 5, 'h');
      c.rect(0, 77, 360, 1, '7');
      const ring = oval(214, 116, 126, 25);
      const hole = oval(214, 116, 123.5, 23.5);
      c.fill({ ...ring, has: (x, y) => ring.has(x, y) && !hole.has(x, y) }, '7');
      c.rect(214, 78, 3, 66, '7');
      // the stripe: dead straight until he looked up
      const middle = (x: number) => (x < 84 ? 122 : 122 + Math.round(Math.sin((x - 84) / 9) * Math.min(7, (x - 84) / 7)));
      for (let x = 0; x < 178; x++) c.rect(x, middle(x) - 7, 1, 15, 'H').rect(x, middle(x) - 8, 1, 1, 'w').rect(x, middle(x) + 8, 1, 1, 'g');
      for (let i = 0; i < 60; i++) c.px(scatter(i, 3, 360), 82 + scatter(i, 4, 60), i % 3 ? '6' : '7');
      // the mower, engine off
      c.fill(poly([[172, 136], [236, 136], [300, 143], [214, 144]]), 'g');
      const m = new PixelCanvas(PHOTO_W, PHOTO_H);
      edged(m, (t) => {
        t.rect(174, 106, 14, 15, '3').rect(174, 106, 14, 2, '5').rect(188, 114, 26, 8, 'p').rect(196, 122, 28, 5, '4').rect(196, 122, 28, 1, '6');
        t.fill(poly([[212, 104], [228, 104], [236, 109], [238, 122], [212, 122]]), 'P').rect(212, 113, 26, 9, 'p').rect(235, 111, 3, 4, 'a').rect(214, 116, 14, 1, '0').rect(214, 119, 14, 1, '0');
        t.rect(186, 109, 14, 5, '4').rect(184, 98, 4, 14, '4');
      });
      for (const [x, y, r] of [[190, 122, 10], [230, 126, 6]] as const) m.fill(oval(x, y, r, r), '0').fill(oval(x, y, r * 0.45, r * 0.45), 'y');
      m.line(211, 104, 206, 95, '0', 2).rect(201, 94, 9, 2, '0');
      // the groundsman and his breakfast
      lit(m, (t) => {
        t.fill(join(capsule(194, 105, 5, 208, 107, 4), capsule(208, 107, 4, 211, 118, 3), box(208, 118, 9, 4), poly([[187, 108], [201, 108], [201, 89], [197, 84], [189, 84], [185, 92]])), '0');
        t.fill(turned(join(oval(195, 75, 7, 7), box(201, 75, 3, 3), box(191, 79, 7, 7)), 194, 82, -18), '0');
        t.fill(join(capsule(195, 89, 3, 198, 99, 3), capsule(198, 99, 2.5, 206, 99, 2.5)), '0');
      }, -1, 'x');
      edged(m, (t) => t.fill(poly([[186, 72], [186, 69], [190, 66], [198, 65], [203, 68], [203, 72]]), 'f').rect(186, 71, 23, 2, 'f').rect(190, 66, 9, 1, 'b').rect(186, 72, 23, 1, 'e'));
      edged(m, (t) => t.rect(204, 100, 13, 2, 'a').rect(204, 98, 13, 2, 'r').rect(205, 96, 11, 2, 'a'));
      f.blit(m, 0, 7);
    }),
    palette: { ...HOUSE, w: '#5f7f3e', z: '#7d5262' },
  },
};

/** the first boat home; the last in the row lies softly */
const FERRY_HOME: ChroniclePicture = {
  label: '원정에서 돌아오는 배에서 잠든 선수들과 깨어 있는 감독',
  when: (s) => !!s.away,
  art: photoArt((c, f) => {
    bands(c, 0, [['2', 22], ['3', 24], ['4', 18], ['5', 8]]);
    for (const [x, y, w] of [[222, 22, 70], [270, 30, 60]] as const) c.rect(x, y, w, 3, '4').rect(x + 12, y - 2, w - 26, 2, '4');
    // first light, and the lighthouse has one weak beam left
    c.tint(poly([[20, 43], [20, 45], [170, 32], [170, 17]]), { 2: '3', 3: '4', 4: '5' }).tint(poly([[20, 43], [20, 45], [100, 39], [100, 30]]), { 3: '4', 4: '5' });
    // the sea, and the way back in it
    c.rect(0, 72, 360, 72, '2').rect(0, 72, 360, 1, '4');
    c.fill(poly([[17, 74], [20, 74], [52, 104], [52, 144], [-24, 144]]), '3');
    for (let i = 0; i < 26; i++) {
      const y = 75 + Math.round(i * i * 0.1);
      const half = (y - 72) * 0.62;
      const w = 2 + Math.round(i * 0.35);
      for (const s of [-1, 1]) c.rect(Math.round(18 + s * half) - (w >> 1) + (i % 3), y, w, i > 14 ? 2 : 1, i % 3 ? '5' : '7');
      if (i % 2) c.rect(Math.round(18 + (scatter(i, 5, 100) / 100 - 0.5) * half), y, w, 1, '4');
    }
    // the rock it stands on
    c.fill(poly([[2, 74], [6, 69], [12, 66], [26, 66], [31, 70], [37, 74]]), '1');
    edged(c, (t) => t.fill(poly([[15, 67], [16, 48], [23, 48], [24, 67]]), '7').rect(16, 52, 7, 4, 'r').rect(15, 60, 9, 4, 'r').rect(14, 46, 11, 2, '5').rect(17, 41, 5, 5, 'a').rect(16, 38, 7, 3, 'r').rect(19, 36, 1, 2, 'r'));
    c.rect(4, 74, 14, 1, '7').rect(24, 74, 12, 1, '7');
    for (const [x, y, w] of [[190, 82, 16], [240, 90, 20], [300, 80, 18], [336, 94, 16], [210, 100, 14]] as const) c.rect(x, y, w, 1, '4');
    // the deck
    c.rect(50, 104, 310, 40, 'e').rect(50, 104, 310, 2, 'b').rect(46, 104, 5, 40, '7').rect(50, 104, 2, 40, '4');
    for (let y = 114; y < 144; y += 10) c.rect(54, y, 306, 1, 'd');
    // the rail and the flag at the stern
    for (let x = 52; x < 360; x += 44) c.rect(x, 66, 3, 40, '6').rect(x + 2, 66, 1, 40, '4');
    c.rect(50, 63, 310, 3, '7').rect(50, 66, 310, 1, '4').rect(52, 78, 308, 2, '6').rect(52, 91, 308, 2, '6');
    c.line(52, 66, 41, 6, '7', 2);
    edged(c, (t) => {
      for (let i = 0; i < 26; i++) t.rect(15 + i, 6 + Math.round(Math.sin(i / 4) * 1.6) + Math.round((26 - i) * 0.25), 1, 17, 'P').rect(15 + i, 12 + Math.round(Math.sin(i / 4) * 1.6) + Math.round((26 - i) * 0.25), 1, 5, 'S');
    });
    // the bench and one blanket for all of them
    c.fill(poly([[128, 135], [340, 135], [352, 140], [140, 140]]), 'd');
    edged(c, (t) => t.rect(132, 96, 200, 5, 'f').rect(132, 104, 200, 5, 'f').rect(138, 96, 4, 42, 'e').rect(324, 96, 4, 42, 'e'));
    edged(f, (t) => {
      t.rect(130, 122, 204, 5, 'f').rect(130, 122, 204, 1, 'b');
      const lap = poly([[134, 113], [214, 116], [296, 122], [296, 131], [134, 131]]);
      t.fill(lap, '3');
      for (let x = 134; x < 296; x++) for (let y = 110; y < 131; y++) if (lap.has(x, y) && (y >= 124 || (x - 134) % 27 < 4)) t.px(x, y, y > 125 && y < 129 ? 'S' : 'P');
      for (let x = 135; x < 296; x += 4) t.rect(x, 131, 2, 2, 'S');
    });
    for (const [x, ink] of [[146, 'y'], [176, '3'], [205, '7'], [235, 'x'], [264, '7']] as const) edged(f, (t) => t.fill(join(oval(x + 3, 136, 3.5, 3), box(x, 136, 6, 3)), ink).fill(join(oval(x + 12, 136, 3.5, 3), box(x + 9, 136, 6, 3)), ink));
    // the lifebuoy at the end, in somebody's scarf
    const buoy = join(oval(306, 106, 17, 17));
    const hole = oval(306, 106, 8, 8);
    edged(f, (t) => {
      for (let y = 88; y < 124; y++) for (let x = 288; x < 324; x++) if (buoy.has(x, y) && !hole.has(x, y)) t.px(x, y, Math.abs(x - 305.5) < 4 || Math.abs(y - 105.5) < 4 ? '8' : 'x');
      // the scarf where his cheek goes
      for (let y = 90; y < 122; y++) for (let x = 284; x < 304; x++) {
        const d = Math.hypot(x - 305.5, y - 105.5);
        if (d > 6 && d < 20 && x < 299) t.px(x, y, Math.floor((Math.atan2(y - 105.5, x - 305.5) + 7) * 2.9) % 2 ? 'P' : 'S');
      }
      t.rect(296, 118, 7, 13, 'P').rect(296, 122, 7, 3, 'S').rect(296, 129, 7, 2, 'S').rect(296, 131, 1, 2, 'S').rect(299, 131, 1, 2, 'S').rect(302, 131, 1, 2, 'S');
    });
  }),
  people: [
    { who: 'manager', x: 82, footY: 134, side: true, flip: true },
    { who: 4, shirt: 'ours', x: 150, footY: 133, action: 'idle', frame: 2, view: 1, faceMood: 'joy', shadow: false },
    { who: 12, shirt: 'ours', x: 178, footY: 131, action: 'duel_clash', frame: 1, view: 0, faceMood: 'joy', shadow: false },
    { who: 'star', shirt: 'own', x: 208, footY: 131, action: 'story_hands_on_knees', frame: 2, view: 1, faceMood: 'joy', shadow: false },
    { who: 9, shirt: 'ours', x: 240, footY: 131, action: 'story_sock_pull_up', frame: 2, view: 1, faceMood: 'joy', shadow: false },
    { who: 5, shirt: 'ours', x: 272, footY: 129, action: 'foul_get_up', frame: 2, view: 1, faceMood: 'joy', shadow: false },
  ],
};

/** the ball of the kit in large: a dark patch in the middle and five on the rim; '5' is the edge */
const BIG_BALL = [
  '....55555....',
  '..558222855..',
  '.58888288885.',
  '.58888888885.',
  '5888882888885',
  '5288822288825',
  '5228222228225',
  '5288222228825',
  '5888822288885',
  '.58888888875.',
  '.57228882275.',
  '..557777755..',
  '....55555....',
];

/** a very good catch */
const FULL_NET: ChroniclePicture = {
  label: '축구공이 가득 찬 그물을 배로 끌어 올리는 선수들',
  when: (s) => !!s.rout,
  art: {
    ...photoArt((c, f) => {
      bands(c, 0, [['2', 20], ['3', 16], ['u', 18], ['v', 12], ['x', 8]]);
      for (const [x, y, w] of [[84, 22, 70], [190, 14, 46], [20, 44, 50]] as const) c.rect(x, y, w, 3, 'v').rect(x + 12, y - 2, w - 28, 2, 'v');
      c.fill(oval(310, 74, 21, 21), 'a');
      c.rect(0, 74, 360, 70, 'w').rect(0, 74, 360, 9, 'z');
      for (let x = 0; x < 360; x += 40) c.rect(x + (x % 3) * 5, 83, 26, 1, 'z');
      for (const [y, w, ink] of [[75, 48, 'a'], [79, 36, 'y'], [84, 56, 'y'], [90, 36, 'y'], [97, 62, 'b'], [105, 42, 'b'], [114, 70, 'b'], [124, 50, 'b'], [134, 78, 'b']] as const) c.rect(310 - (w >> 1), y, w, y < 95 ? 2 : 3, ink);
      for (const [x, y, w] of [[12, 92, 22], [6, 104, 18], [214, 90, 18]] as const) c.rect(x, y, w, 1, 'z');
      // the far side of the boat
      const boat = (shape: Shape) => turned(shape, 140, 108, 7);
      c.fill(boat(poly([[42, 84], [60, 92], [228, 92], [228, 104], [50, 104]])), 'd');
      // hull and the wet end of it
      edged(f, (t) => {
        t.fill(boat(poly([[36, 82], [58, 95], [230, 95], [222, 136], [78, 136], [56, 118]])), 'e');
        t.fill(boat(poly([[45, 101], [228, 101], [226, 110], [50, 110]])), 'f').fill(boat(box(56, 117, 169, 2)), 'd');
        t.fill(boat(poly([[34, 80], [58, 94], [232, 94], [232, 99], [56, 99], [34, 86]])), 'b').fill(boat(poly([[34, 80], [58, 94], [232, 94], [232, 95], [56, 95], [34, 81]])), 'y');
      });
      // the catch
      const bag = join(oval(246, 116, 36, 24), poly([[206, 98], [226, 96], [268, 100], [272, 118], [216, 120]]));
      edged(f, (t) => t.fill(bag, '1'), '7');
      for (let y = 90; y < 144; y++) for (let x = 200; x < 290; x++) if (bag.has(x, y) && ((x + y) % 8 === 0 || (x - y + 900) % 8 === 0)) f.px(x, y, '5');
      for (const [x, y] of [[218, 95], [233, 92], [248, 94], [208, 107], [224, 108], [239, 106], [254, 107], [268, 110], [216, 121], [231, 121], [246, 120], [261, 123]] as const) f.art(x, y, BIG_BALL);
      // the ropes in their hands
      f.line(212, 100, 186, 86, '7', 2).line(186, 86, 117, 88, '7', 2);
      // the sea in front
      f.rect(0, 128, 360, 16, 'w');
      for (let x = 0; x < 360; x += 24) f.rect(x, 127, 14, 1, 'w');
      f.rect(74, 127, 140, 1, 'z').rect(206, 126, 84, 2, '7').rect(214, 131, 60, 1, 'z').rect(90, 133, 96, 1, 'z').rect(275, 134, 78, 3, 'b').rect(20, 138, 40, 1, 'z');
      for (const [x, y] of [[300, 109], [328, 95], [338, 121]] as const) f.art(x, y, BALL).rect(x - 3, y + 6, 14, 2, 'w').rect(x - 4, y + 6, 16, 1, 'y');
      // and somebody who has already had his share
      edged(f, (t) => {
        t.rect(58, 70, 2, 8, 'x').rect(66, 71, 2, 9, 'x').rect(55, 77, 5, 2, 'x').rect(63, 80, 5, 2, 'x');
        t.fill(poly([[74, 54], [90, 58], [88, 65], [76, 70]]), '5').fill(oval(67, 63, 13, 9), '7').fill(oval(72, 63, 9, 6), '6').rect(69, 67, 14, 1, '5');
        t.fill(join(capsule(58, 38, 4, 57, 58, 4.5), oval(56, 35, 7, 6)), '7').fill(poly([[61, 32], [67, 33], [62, 37]]), '7');
      });
      edged(f, (t) => t.fill(poly([[52, 47], [50, 55], [43, 60], [34, 58], [28, 50], [28, 47]]), 'x'));
      f.art(31, 34, BIG_BALL);
      edged(f, (t) => t.fill(poly([[52, 45], [52, 49], [18, 48], [18, 46]]), 'b').fill(poly([[52, 30], [54, 38], [20, 31], [18, 27]]), 'y'));
      f.rect(29, 49, 22, 3, 'x').rect(55, 32, 2, 3, '0');
    }),
    palette: { ...HOUSE, w: '#122b3b', z: '#2f5a68' },
  },
  people: [
    { who: 8, shirt: 'ours', x: 114, footY: 109, action: 'slide_tackle', frame: 1, view: 0, shadow: false },
    { who: 'star', shirt: 'own', x: 168, footY: 113, action: 'foul_shove', frame: 4, view: 0, shadow: false },
  ],
};

/** two in the morning, and somebody has thought of safety first */
const SEATBELT_CUP: ChroniclePicture = {
  label: '돌아오는 차 뒷자리에서 안전벨트를 맨 우승컵',
  when: (s) => !!s.neutral,
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, '1').rect(0, 0, 360, 12, '2');
    // the town goes by behind them
    const glass = poly([[84, 16], [276, 16], [292, 62], [68, 62]]);
    c.fill(poly([[80, 12], [280, 12], [298, 66], [62, 66]]), '0').fill(glass, '2');
    const seen = (shape: Shape, ink: string) => c.fill({ ...glass, has: (x, y) => glass.has(x, y) && shape.has(x, y) }, ink);
    for (const [x, w, y] of [[66, 30, 34], [100, 26, 26], [130, 34, 38], [204, 30, 30], [238, 26, 40], [266, 30, 24]] as const) {
      seen(box(x, y, w, 60), '1');
      for (let i = 0; i < 9; i++) if (i % 2) seen(box(x + 4 + (i % 3) * 8, y + 4 + Math.floor(i / 3) * 9, 4, 5), 'b');
    }
    for (const [x, y, r, ink] of [[92, 52, 6, 'y'], [116, 46, 4, 'x'], [142, 54, 5, 'r'], [152, 28, 5, 'y'], [214, 52, 6, 'b'], [226, 26, 4, 'a'], [250, 54, 5, 'r'], [272, 48, 5, 'y']] as const) seen(oval(x, y, r, r), ink);
    // the back seat
    c.fill(join(box(50, 66, 260, 78), oval(92, 68, 38, 11), oval(180, 66, 46, 9), oval(268, 68, 38, 11)), 'c');
    c.rect(136, 62, 2, 82, 'd').rect(222, 62, 2, 82, 'd').rect(50, 92, 260, 1, 'd');
    c.fill(poly([[0, 12], [62, 12], [44, 66], [44, 144], [0, 144]]), '1').fill(poly([[360, 12], [298, 12], [316, 66], [316, 144], [360, 144]]), '1');
    // a street lamp passes
    c.tint(poly([[96, 58], [150, 58], [212, 144], [140, 144]]), { c: 'v' });
    // the best seat
    edged(c, (t) => {
      const bowl = (y: number) => Math.round(26 * Math.sqrt(1 - ((y - 58) / 42) ** 2.6));
      for (const s of [-1, 1]) t.fill(oval(180 + s * 27, 74, 12, 14), s < 0 ? '7' : '6').fill(oval(180 + s * 27, 74, 7, 9), '');
      for (let y = 58; y < 100; y++) t.rect(180 - bowl(y), y, bowl(y) * 2 + 1, 1, '7').rect(180 + Math.round(bowl(y) * 0.45), y, Math.round(bowl(y) * 0.55) + 1, 1, '6').rect(180 - Math.round(bowl(y) * 0.8), y, Math.round(bowl(y) * 0.2), 1, '8');
      t.rect(152, 56, 57, 4, '8').rect(152, 59, 57, 1, '6').rect(176, 99, 9, 12, '7').rect(181, 99, 4, 12, '6').rect(170, 104, 21, 4, '7').rect(164, 111, 33, 10, '6').rect(164, 111, 33, 2, '8');
    });
    // buckled up
    edged(c, (t) => t.fill(poly([[222, 58], [230, 62], [160, 118], [152, 112]]), '3').line(224, 60, 155, 115, '5'));
    c.rect(222, 48, 10, 13, '0').rect(223, 49, 8, 11, '4').rect(225, 52, 4, 5, '0');
    edged(c, (t) => t.rect(146, 108, 14, 10, '7').rect(149, 111, 8, 4, 'r'));
    // the front seats and the driver
    edged(f, (t) => {
      t.fill(join(box(-10, 122, 380, 30), oval(66, 126, 70, 10), oval(294, 126, 70, 10)), '1');
      t.fill(join(box(36, 78, 52, 30), oval(62, 80, 24, 8), oval(62, 106, 24, 6)), '1').rect(50, 108, 4, 14, '5').rect(70, 108, 4, 14, '5');
    });
    f.rect(44, 74, 36, 1, '4').rect(6, 119, 40, 1, '4');
    lit(f, (t) => t.fill(join(oval(304, 98, 15, 17), box(298, 108, 13, 11)), '0'), -1, '5');
    f.fill(poly([[262, 144], [268, 126], [290, 119], [318, 119], [342, 126], [350, 144]]), '0');
    f.fill(oval(304, 86, 19, 9), '0').rect(284, 88, 40, 4, '0').rect(288, 82, 1, 5, '5').rect(287, 90, 34, 1, '3').rect(292, 78, 16, 1, '4');
    // the mirror, and what hangs from it
    f.rect(178, 0, 4, 5, '0').rect(146, 4, 68, 13, '0').rect(148, 6, 64, 9, '3').rect(148, 6, 26, 9, '4');
    f.rect(180, 17, 1, 6, '7');
    edged(f, (t) => t.fill(poly([[173, 23], [188, 23], [181, 38], [180, 38]]), 'P').rect(179, 23, 3, 12, 'S'));
  }, [['hero-pixel-twinkle-slow', (c) => { c.fill(poly([[160, 62], [164, 62], [172, 90], [169, 90]]), '8').rect(153, 56, 18, 2, 'a'); }]]),
  people: [
    { who: 'manager', x: 112, footY: 134, expression: 'smug_wink', shadow: false },
    { who: 'star', shirt: 'own', x: 248, footY: 133, action: 'idle', frame: 1, view: 3, faceMood: 'joy', shadow: false },
  ],
};

export const CLASSIC_PICTURES = {
  fountain_team: FOUNTAIN_TEAM,
  barber_stripe: BARBER_STRIPE,
  self_timer: SELF_TIMER,
  needle_jump: NEEDLE_JUMP,
  popup_book: POPUP_BOOK,
  manager_toss: MANAGER_TOSS,
  mower_breakfast: MOWER_BREAKFAST,
  ferry_home: FERRY_HOME,
  full_net: FULL_NET,
  seatbelt_cup: SEATBELT_CUP,
} as const satisfies Record<string, ChroniclePicture>;
