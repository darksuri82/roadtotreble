import type { PixelCanvas } from '../../pixelEventScenes/pixelCanvas';
import { capsule, oval, poly } from '../../pixelEventScenes/pixelCanvas';
import { scatter } from '../../pixelEventScenes/sceneTypes';
import { BALL, HOUSE, bands, crowd, heads, mini, panes, photoArt } from '../photoKit';
import type { NewsPhoto } from '../photoTypes';

const HEART = ['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'];

/** small art with every dot blown up to `s` dots */
function blow(c: PixelCanvas, x: number, y: number, rows: readonly string[], s: number): void {
  rows.forEach((row, j) => [...row].forEach((ink, i) => { if (ink !== '.') c.rect(x + i * s, y + j * s, s, s, ink); }));
}

/** lines of print that nobody can read */
function typeLines(c: PixelCanvas, x: number, y: number, w: number, lines: number, ink: string, step = 4): void {
  for (let i = 0; i < lines; i++) c.rect(x, y + i * step, i === lines - 1 ? Math.round(w * 0.6) : w - scatter(i, x + y, 4), 2, ink);
}

/** a flash gun */
function flash(c: PixelCanvas, x: number, y: number, r: number): void {
  c.rect(x - r, y - 1, r * 2, 2, 'a').rect(x - 1, y - r, 2, r * 2, 'a').rect(x - 3, y - 3, 6, 6, '8');
}

/** he leaves by car, the lenses are already there */
const GATE_CAR: NewsPhoto = {
  art: photoArt((c, f) => {
    bands(c, 0, [['4', 18], ['5', 40]]);
    for (const [x, y, w] of [[34, 12, 44], [214, 8, 50]] as const) c.rect(x, y, w, 4, '6').rect(x + 10, y - 3, w - 24, 3, '6');
    // the club house behind the gate
    c.rect(100, 24, 170, 60, '3').rect(96, 20, 178, 5, '2');
    panes(c, 110, 30, 10, 1, 12, 10, 4, '6');
    for (const x of [-4, 30]) c.fill(oval(x + 6, 42, 24, 24), 'g');
    c.rect(0, 58, 360, 32, '3');
    // hedge, brick posts, the open barrier
    for (const [x, w] of [[0, 62], [296, 64]] as const) {
      c.rect(x, 52, w, 38, 'G');
      for (let i = 0; i < w; i += 8) c.rect(x + i, 49 + scatter(i, x, 3), 7, 5, 'H').rect(x + i + scatter(i, 3, 5), 60 + scatter(i, 9, 24), 4, 2, 'H');
    }
    for (const x of [58, 284]) {
      c.rect(x, 36, 18, 54, 'c').rect(x - 2, 32, 22, 5, '6');
      for (let j = 0; j < 7; j++) c.rect(x, 42 + j * 7, 18, 1, 'd').rect(x + (j % 2 ? 5 : 12), 36 + j * 7, 1, 6, 'd');
    }
    for (let i = 0; i < 8; i++) c.fill(poly([[86 + i * 6, 70 - i * 9], [92 + i * 6, 61 - i * 9], [97 + i * 6, 61 - i * 9], [91 + i * 6, 70 - i * 9]]), i % 2 ? '8' : 'r');
    c.rect(82, 66, 12, 24, 'y').rect(82, 66, 12, 2, 'a').rect(84, 74, 8, 3, '0');
    // road
    c.rect(0, 88, 360, 4, '6').rect(0, 92, 360, 2, '2').rect(0, 94, 360, 50, '4');
    for (let x = 6; x < 360; x += 58) c.rect(x, 134, 34, 3, '7');
    // the car
    c.rect(80, 120, 220, 6, '2');
    c.fill(poly([[114, 80], [132, 46], [222, 46], [250, 80]]), '0').rect(134, 45, 86, 1, '5');
    c.fill(poly([[86, 86], [94, 77], [272, 78], [290, 88], [292, 114], [84, 114]]), '1');
    c.rect(94, 77, 178, 2, '4').rect(86, 96, 204, 1, '3').rect(84, 110, 208, 5, '0');
    c.fill(poly([[121, 76], [135, 50], [179, 50], [179, 76]]), '4');
    c.fill(poly([[185, 50], [219, 50], [240, 76], [185, 76]]), '4').fill(poly([[208, 50], [215, 50], [230, 76], [220, 76]]), '5');
    // the man at the wheel
    c.rect(193, 55, 12, 13, '0').rect(192, 57, 14, 9, '0').rect(196, 67, 6, 3, '0').rect(188, 69, 20, 7, '0').fill(poly([[212, 66], [214, 66], [220, 76], [217, 76]]), '0').rect(186, 58, 4, 18, '2');
    c.rect(182, 78, 1, 32, '0').rect(116, 90, 1, 20, '0').rect(168, 86, 9, 2, '5').rect(230, 86, 9, 2, '5').rect(236, 70, 8, 7, '0');
    c.rect(284, 90, 7, 7, 'a').rect(85, 88, 5, 8, 'r');
    for (const x of [122, 256]) c.fill(oval(x, 113, 15, 15), '1').fill(oval(x, 113, 13, 13), '0').fill(oval(x, 113, 6, 6), '6').fill(oval(x, 113, 2, 2), '0');
    // somebody stands behind the hedge, the camera before his face
    c.rect(335, 24, 12, 13, '0').rect(334, 27, 14, 8, '0').rect(334, 22, 13, 4, '0').rect(330, 25, 5, 2, '0').rect(336, 22, 9, 1, '3').rect(338, 37, 6, 4, '0').rect(330, 40, 23, 3, '0').rect(327, 42, 29, 12, '0');
    c.rect(318, 29, 13, 10, '0').rect(320, 31, 7, 1, '3').rect(313, 31, 5, 7, '0').rect(312, 31, 1, 7, '5').rect(322, 26, 5, 3, '0');
    c.fill(poly([[320, 39], [326, 39], [330, 45], [330, 54], [326, 52]]), '0');
    for (let i = 0; i < 40; i += 8) c.rect(318 + i, 50 + (i % 16) / 8, 7, 5, 'H');
    // the one in the road
    f.rect(22, 90, 18, 18, '0').rect(20, 93, 22, 12, '0').rect(20, 88, 22, 6, '0').rect(12, 92, 9, 3, '0').rect(24, 87, 14, 1, '2');
    f.rect(24, 107, 14, 5, '0').rect(14, 111, 32, 33, '0').rect(10, 114, 40, 30, '0');
    f.rect(42, 95, 16, 13, '0').rect(45, 91, 8, 4, '0').rect(58, 97, 12, 9, '0').rect(70, 94, 8, 15, '0').rect(78, 95, 2, 13, '7').rect(60, 98, 8, 1, '5').rect(44, 96, 12, 1, '3');
    f.fill(poly([[44, 118], [52, 106], [64, 106], [58, 116], [48, 128]]), '0');
  }, [
    ['hero-pixel-twinkle', (c) => flash(c, 324, 24, 7)],
    ['hero-pixel-twinkle-delayed', (c) => flash(c, 49, 88, 8)],
  ]),
  people: [{ who: 'star', shirt: 'own', x: 157, footY: 104, action: 'idle', frame: 2, view: 1, faceMood: 'determined', shadow: false, within: [135, 50, 44, 26] }],
};

/** the morning paper, and somebody has drawn a ring around him */
const FRONT_PAGE: NewsPhoto = {
  art: { ...photoArt((c, f) => {
    c.rect(0, 0, 360, 144, 'e');
    for (const y of [28, 66, 104, 140]) c.rect(0, y, 360, 1, 'd');
    for (let i = 0; i < 26; i++) c.rect(scatter(i, 3, 340), scatter(i, 8, 144), 14 + scatter(i, 5, 20), 1, 'f');
    // yesterday's paper below it
    c.fill(poly([[70, 0], [120, 0], [120, 144], [84, 144]]), '3').fill(poly([[70, 0], [73, 0], [87, 144], [84, 144]]), '5');
    c.rect(96, 4, 190, 140, 'd');
    c.rect(92, 0, 190, 144, 'w').rect(92, 0, 1, 144, '7').rect(281, 0, 1, 144, '5');
    // name of the paper, headline
    c.rect(98, 4, 178, 10, '3').rect(104, 7, 74, 4, '7').rect(254, 7, 16, 4, 'y');
    c.rect(98, 16, 178, 24, '0');
    for (const [x, y, w] of [[104, 20, 48], [156, 20, 24], [184, 20, 62], [104, 30, 30], [138, 30, 56], [198, 30, 40]] as const) c.rect(x, y, w, 7, y === 20 ? '7' : '6');
    // his photo
    c.rect(98, 42, 116, 78, '0').rect(100, 44, 112, 74, '2').rect(100, 88, 112, 28, 'G').rect(100, 87, 112, 1, '7');
    crowd(c, 101, 60, 110, 26, 'PPS654', 12);
    c.rect(100, 56, 112, 2, '3');
    typeLines(c, 98, 124, 54, 6, '3');
    typeLines(c, 158, 124, 56, 6, '3');
    typeLines(c, 220, 44, 56, 7, '3');
    c.rect(220, 78, 56, 42, '0').rect(222, 80, 52, 38, '3').rect(226, 104, 8, 14, '5').rect(238, 96, 8, 22, '5').rect(250, 86, 8, 32, 'y').rect(262, 108, 8, 10, '5');
    typeLines(c, 220, 124, 56, 6, '3');
    // the fold
    c.rect(92, 72, 6, 1, '5').rect(214, 72, 67, 1, '5');
    // coffee
    c.fill(oval(39, 40, 33, 31), 'd').fill(oval(37, 37, 33, 31), '5').fill(oval(37, 37, 31, 29), 'w').fill(oval(39, 40, 20, 19), '4');
    c.rect(52, 30, 16, 14, '7').rect(55, 34, 9, 6, '6').fill(oval(37, 37, 19, 18), '7').fill(oval(37, 37, 15, 14), 'd').fill(oval(33, 33, 6, 3), 'f');
    // reading glasses
    for (const gx of [312, 340]) c.fill(oval(gx, 92, 13, 11), '0').fill(oval(gx, 92, 10, 8), 'f').rect(gx - 5, 87, 4, 2, 'a').rect(gx - 7, 89, 2, 3, 'a');
    c.rect(323, 89, 6, 3, '0').line(300, 88, 294, 60, '0', 3).line(352, 88, 358, 60, '0', 3);
    // the ring and the pen it came from
    for (let a = 0; a < 200; a++) {
      const r = 1 + a / 1600;
      f.rect(Math.round(156 + Math.cos(a / 30 - 1.2) * 32 * r), Math.round(82 + Math.sin(a / 30 - 1.2) * 32 * r), 2, 2, 'r');
    }
    f.fill(poly([[238, 129], [242, 121], [300, 139], [296, 147]]), '0').fill(poly([[241, 128], [243, 123], [274, 134], [272, 138]]), 'r').fill(poly([[232, 124], [235, 121], [242, 123], [240, 127]]), 'x');
  }), palette: { ...HOUSE, w: '#607390' } },
  people: [{ who: 'star', shirt: 'own', x: 157, footY: 107, action: 'celebrate_point_sky', frame: 4, view: 3 }],
};

const COVERS = ['5', 'b', 'v', '7', 'G', 'x', '6', 'u'];

/** the newsstand on the corner, early */
const KIOSK: NewsPhoto = {
  art: photoArt((c, f) => {
    bands(c, 0, [['4', 44], ['5', 60]]);
    // the houses of the street
    c.rect(0, 0, 108, 104, '2');
    panes(c, 8, 8, 5, 4, 12, 16, 7, '3', 'b', 7, 16);
    c.rect(268, 34, 34, 70, '3').rect(302, 48, 24, 56, '4').rect(344, 20, 16, 84, '3');
    panes(c, 274, 40, 3, 5, 5, 7, 4, '4');
    c.rect(352, 34, 2, 70, '0').rect(346, 30, 14, 5, '0').rect(348, 35, 10, 4, '6');
    c.rect(0, 104, 360, 40, '3').rect(0, 104, 360, 2, '5').rect(0, 126, 360, 1, '2');
    for (let i = 0; i < 9; i++) c.rect(i * 42 + 10, 106, 1, 20, '2').rect(i * 42 - 8, 127, 1, 17, '2');
    c.fill(poly([[84, 128], [276, 128], [240, 144], [40, 144]]), '1');
    // the stand
    c.rect(84, 14, 192, 114, '0').rect(86, 38, 188, 60, '1').rect(80, 10, 200, 6, '0').rect(82, 8, 196, 3, '3');
    c.rect(130, 44, 100, 3, 'a');
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 7; i++) {
        const ink = COVERS[scatter(j * 7 + i, 6, COVERS.length)];
        c.rect(132 + i * 14, 51 + j * 22, 11, 16, ink).rect(133 + i * 14, 52 + j * 22, 9, 3, i % 3 ? '0' : '8').rect(135 + i * 14, 58 + j * 22, 5, 7, i % 2 ? '1' : '4');
      }
      c.rect(130, 67 + j * 22, 100, 2, 'f');
    }
    // the two front pages
    for (const [x, ink] of [[90, 'b'], [234, '5']] as const) {
      c.rect(x, 46, 37, 50, '7').rect(x + 2, 48, 33, 5, '0').rect(x + 2, 55, 33, 29, ink);
      c.rect(x + 2, 86, 26, 3, '0').rect(x + 2, 91, 33, 1, '5').rect(x + 2, 93, 20, 1, '5');
    }
    // counter with the bundles of the day
    c.rect(84, 98, 192, 5, 'f').rect(84, 103, 192, 25, 'e').rect(84, 103, 192, 1, 'd');
    for (const x of [92, 122, 212, 242]) {
      for (let k = 0; k < 6; k++) c.rect(x, 110 + k * 3, 26, 2, k % 2 ? '6' : '7');
      c.rect(x + 12, 110, 2, 17, 'c');
    }
    // awning
    for (let i = 0; i < 18; i++) c.rect(74 + i * 12, 16, 12, 18, i % 2 ? '7' : 'H').rect(75 + i * 12, 34, 10, 4, i % 2 ? '7' : 'H').rect(77 + i * 12, 38, 6, 2, i % 2 ? '6' : 'G');
    c.rect(74, 16, 216, 2, '8').rect(74, 32, 216, 1, '1');
    // the cat sleeps on the news
    blow(c, 210, 99, ['..x...x...........', '..xxxxx...........', '.xxxxxxx.xxxxxx...', '.xddxddxxxxbxxbx..', '.xxxcxxxxxbxxbxxx.', '..xxxxxxxxxxxxxxx.', '...xxxxxxxxxxxxxxx', '................xx', '...............xx.'], 2);
    // a man who reads before he goes to work
    f.rect(294, 76, 27, 26, '7').rect(323, 76, 27, 26, '7').rect(294, 76, 56, 1, '8').rect(297, 80, 10, 8, '4').rect(337, 80, 10, 3, '0');
    typeLines(f, 297, 91, 10, 3, '5');
    typeLines(f, 338, 86, 10, 4, '5');
    f.rect(316, 58, 12, 12, '0').rect(315, 60, 14, 8, '0').rect(314, 56, 16, 4, 'b').rect(316, 54, 12, 2, 'b').rect(320, 69, 4, 3, '0');
    f.rect(312, 72, 20, 3, '0').rect(309, 74, 26, 34, '0').rect(303, 80, 7, 15, '0').rect(334, 80, 7, 15, '0').rect(300, 92, 9, 5, '0').rect(335, 92, 9, 5, '0');
    f.rect(311, 106, 9, 27, '0').rect(324, 106, 9, 27, '0').rect(309, 132, 11, 4, '0').rect(324, 132, 11, 4, '0');
  }),
  people: [
    { who: 'star', shirt: 'own', x: 108, footY: 108, action: 'mate_thumbs_up', frame: 2, view: 1, shadow: false, within: [92, 55, 33, 29] },
    { who: 'star', shirt: 'own', x: 253, footY: 108, action: 'call_for_ball', frame: 1, view: 3, faceMood: 'confident', shadow: false, within: [236, 55, 33, 29] },
  ],
};

/** one telephone, `w` 46: the body in a club colour */
function telephone(c: PixelCanvas, x: number, y: number, [main, dark, trim]: readonly [string, string, string], lifted: boolean): void {
  c.fill(poly([[x + 6, y + 8], [x + 40, y + 8], [x + 48, y + 28], [x - 2, y + 28]]), '0');
  c.fill(poly([[x + 8, y + 10], [x + 38, y + 10], [x + 45, y + 26], [x + 1, y + 26]]), main).rect(x + 1, y + 24, 44, 2, dark);
  c.fill(oval(x + 23, y + 17, 9, 6), '0').fill(oval(x + 23, y + 17, 7, 4), trim).rect(x + 21, y + 15, 4, 4, '0');
  c.rect(x + 9, y + 5, 5, 5, '0').rect(x + 32, y + 5, 5, 5, '0');
  if (lifted) return;
  c.rect(x - 3, y - 1, 52, 7, '0').rect(x - 4, y, 14, 9, '0').rect(x + 36, y, 14, 9, '0');
  c.rect(x - 2, y, 50, 4, main).rect(x - 3, y + 1, 12, 7, main).rect(x + 37, y + 1, 12, 7, main).rect(x - 2, y, 50, 1, dark);
}

/** the sporting office does not go home tonight */
const SCREEN_OFFICE: NewsPhoto = {
  art: photoArt((c) => {
    c.rect(0, 0, 360, 144, '1').rect(0, 0, 360, 8, '0');
    // window with blinds
    c.rect(10, 16, 76, 66, '3').rect(13, 19, 70, 60, '0');
    panes(c, 16, 30, 9, 5, 4, 5, 4, '2', 'b', 11, 34);
    for (let y = 20; y < 44; y += 4) c.rect(13, y, 70, 2, '4');
    c.rect(47, 19, 2, 60, '3');
    // the wall screen
    c.rect(112, 12, 180, 80, '0').rect(115, 15, 174, 74, '3').rect(115, 15, 174, 9, '4').rect(120, 18, 50, 3, '7').rect(270, 18, 14, 3, 'y');
    c.rect(122, 26, 64, 58, '5').rect(122, 76, 64, 8, '4').rect(122, 75, 64, 1, '6');
    for (let i = 0; i < 5; i++) c.rect(196, 30 + i * 8, 14, 4, '6').rect(214, 30 + i * 8, 66, 4, '2').rect(214, 30 + i * 8, [52, 38, 60, 30, 46][i], 4, i === 2 ? 'y' : '5');
    c.rect(196, 72, 84, 12, '2').rect(198, 74, 36, 8, 'P').rect(242, 74, 36, 8, 'Q');
    // desk
    c.rect(0, 102, 360, 42, 'e').rect(0, 100, 360, 3, 'f').rect(0, 103, 360, 1, 'd');
    // lamp and its light
    c.fill(oval(326, 126, 50, 14), 'f').fill(oval(328, 126, 30, 8), 'b');
    c.rect(338, 62, 3, 60, '0').fill(oval(339, 122, 14, 4), '0').rect(318, 60, 23, 3, '0');
    c.fill(poly([[312, 58], [328, 58], [336, 76], [304, 76]]), '0').rect(306, 75, 28, 2, 'a').rect(312, 60, 14, 1, '4');
    // files of both clubs
    for (let i = 0; i < 5; i++) c.rect(16 + (i % 2) * 4, 116 - i * 6, 58, 6, '0').rect(17 + (i % 2) * 4, 117 - i * 6, 56, 4, i % 2 ? 'Q' : 'P').rect(24 + (i % 2) * 4, 117 - i * 6, 12, 4, '7');
    // dinner: one slice is left
    c.fill(poly([[88, 119], [122, 119], [126, 135], [84, 135]]), '0').fill(poly([[89, 120], [121, 120], [124, 131], [86, 131]]), 'f').rect(86, 131, 39, 3, 'b').rect(88, 105, 34, 15, '0').rect(89, 106, 32, 13, 'b').rect(91, 108, 28, 9, 'f');
    c.fill(poly([[97, 122], [115, 124], [100, 131]]), 'y').line(97, 121, 100, 131, 'x', 2).rect(103, 125, 2, 2, 'r').rect(107, 124, 2, 1, 'r');
    telephone(c, 134, 102, ['P', 'p', 'S'], false);
    telephone(c, 214, 102, ['Q', 'q', 'T'], true);
    // off the hook
    c.rect(280, 128, 38, 7, '0').rect(277, 129, 12, 9, '0').rect(309, 129, 12, 9, '0').rect(281, 129, 36, 4, 'Q').rect(278, 130, 10, 7, 'Q').rect(310, 130, 10, 7, 'Q');
    for (let i = 0; i < 4; i++) c.rect(259 + i * 5, 127 + i, 2, 6, '0').rect(259 + i * 5, i % 2 ? 127 + i : 132 + i, 6, 2, '0');
  }, [['hero-pixel-twinkle', (c) => { for (const [x, out] of [[127, -1], [187, 1]] as const) c.line(x, 98, x + out * 2, 94, 'y', 2).line(x + out * 3, 102, x + out * 7, 100, 'y', 2); }]]),
  people: [{ who: 'star', shirt: 'own', x: 154, footY: 82, action: 'idle', frame: 1, view: 3, tone: 'screen', shadow: false, within: [122, 26, 64, 58] }],
};

/** the others train over there */
const TRAINS_ALONE: NewsPhoto = {
  art: photoArt((c, f) => {
    bands(c, 0, [['u', 16], ['v', 14], ['x', 14]]);
    c.fill(oval(264, 40, 15, 15), 'y').fill(oval(264, 40, 11, 11), 'a');
    for (let i = 0; i < 17; i++) c.fill(oval(i * 23 - 4, 46, 16, 8 + scatter(i, 6, 9)), '1');
    c.rect(0, 44, 360, 100, 'g');
    // the mown stripes run to the sun
    for (let i = -4; i < 7; i++) c.fill(poly([[264 + i * 26, 44], [277 + i * 26, 44], [264 + (i + 0.5) * 150, 144], [264 + i * 150, 144]]), 'h');
    c.rect(0, 44, 360, 1, '0');
    // a goal on the far side
    c.rect(196, 34, 30, 1, '7').rect(196, 34, 1, 14, '7').rect(225, 34, 1, 14, '7');
    // every shadow runs away from the sun
    const awayFromSun = (x: number, y: number) => { const far = Math.round((x - 264) * 0.35); c.fill(poly([[x - 1, y], [x + 3, y], [x + 3 + far, y + 12], [x - 1 + far, y + 12]]), '0'); };
    // the group and the coach
    for (const [x, y, p] of [[250, 66, 'run'], [262, 62, 'stand'], [276, 61, 'stand'], [290, 63, 'run'], [300, 68, 'stand'], [292, 74, 'stand'], [274, 76, 'run'], [258, 73, 'stand']] as const) {
      awayFromSun(x, y);
      mini(c, x, y, 'keeper', p, x > 276);
    }
    awayFromSun(318, 70);
    mini(c, 318, 70, 'official');
    c.rect(274, 68, 2, 2, '8');
    // his corner of the field
    c.line(22, 128, 359, 128, '7', 2).line(22, 128, 78, 45, '7', 2);
    c.rect(20, 82, 2, 47, '8').rect(22, 82, 15, 5, 'y').rect(22, 87, 10, 4, 'y');
    c.fill(poly([[98, 124], [116, 124], [76, 144], [36, 144]]), '0');
    // the bib he has taken off
    c.art(150, 102, ['..000.....000..', '..0yy0...0yy0..', '..0yy0...0yy0..', '..0yyy000yyy0..', '.0yyyyyyyyyyy0.', '.0yyyyyyyyyyy0.', '.0yy3333333yy0.', '.0yy3333333yy0.', '.0yyyyyyyyyyy0.', '.0yyyyyyyyyyy0.', '.0bbbbbbbbbbb0.', '..00000000000..']);
    f.art(101, 59, BALL);
  }),
  people: [{ who: 'star', shirt: 'own', x: 107, footY: 130, action: 'header_jump', frame: 2, view: 1, faceMood: 'confident', shadow: false }],
};

/** a quiet afternoon for everybody but two */
const SCOUTS_STAND: NewsPhoto = {
  art: photoArt((c, f) => {
    bands(c, 0, [['4', 10], ['5', 16]]);
    for (let i = 0; i < 14; i++) c.fill(oval(i * 28 + 4, 30 - scatter(i, 4, 4), 19, 10), i % 2 ? 'g' : 'h');
    // the far side: a wall and one bench
    c.rect(0, 28, 360, 8, '3').rect(0, 28, 360, 1, '5').rect(0, 36, 360, 62, 'G');
    for (let i = 0; i < 4; i++) c.fill(poly([[i * 100 + 20, 36], [i * 100 + 66, 36], [i * 118 + 34, 98], [i * 118 - 26, 98]]), 'H');
    c.rect(0, 42, 360, 1, '7').line(204, 42, 212, 98, '7');
    for (const [x, y, s] of [[96, 56, 'theirs'], [252, 52, 'theirs'], [292, 60, 'ours'], [140, 50, 'ours']] as const) mini(c, x, y, s, 'run', x > 200);
    // rail and rows
    c.rect(0, 94, 360, 3, '6').rect(0, 97, 360, 47, '1');
    for (let x = 10; x < 360; x += 48) c.rect(x, 97, 2, 6, '4');
    for (let j = 0; j < 2; j++) for (let i = 0; i < 16; i++) {
      const w = j ? 21 : 18; const x = i * (w + 5) - 6 - j * 4; const y = 103 + j * 20;
      c.rect(x, y, w, 15 + j * 7, '0').rect(x + 1, y + 1, w - 2, 10 + j * 5, 'p').rect(x + 1, y + 1, w - 2, 3, 'P').rect(x + 5, y + 6, w - 10, 1, '0');
    }
    // the one with the glasses
    f.rect(58, 60, 26, 26, '0').rect(55, 64, 32, 18, '0').rect(54, 56, 33, 9, '0').rect(58, 52, 26, 5, '0').rect(86, 61, 8, 3, '0').rect(60, 51, 20, 1, '3').rect(56, 55, 3, 1, '3');
    f.rect(62, 85, 18, 7, '0').rect(46, 91, 52, 53, '0').rect(38, 97, 68, 47, '0').rect(33, 106, 76, 38, '0').rect(48, 90, 14, 1, '3');
    f.rect(86, 67, 12, 12, '0').rect(98, 65, 12, 8, '0').rect(98, 75, 12, 7, '0').rect(110, 64, 3, 9, '5').rect(110, 74, 3, 9, '5').rect(99, 66, 9, 1, '4');
    f.fill(poly([[96, 112], [90, 82], [102, 80], [110, 108], [108, 128]]), '0').rect(88, 77, 12, 8, '0');
    // the one with the book
    f.rect(284, 64, 24, 26, '0').rect(281, 68, 30, 17, '0').rect(288, 62, 16, 2, '3').rect(288, 89, 16, 7, '0').rect(270, 95, 52, 49, '0').rect(262, 101, 68, 43, '0').rect(257, 110, 78, 34, '0').rect(272, 94, 14, 1, '3');
    f.rect(228, 92, 34, 26, '0').rect(229, 93, 32, 24, '7').rect(229, 93, 32, 3, 'b').rect(233, 100, 15, 12, 'G').rect(240, 100, 1, 12, '7').rect(236, 105, 2, 2, 'y').rect(243, 103, 2, 2, 'y');
    typeLines(f, 251, 100, 8, 4, '4');
    f.rect(250, 112, 16, 10, '0').rect(222, 108, 10, 8, '0').rect(222, 114, 44, 9, '0');
    f.fill(poly([[255, 112], [265, 94], [268, 96], [259, 114]]), 'y');
    f.art(194, 80, BALL);
  }),
  people: [{ who: 'star', shirt: 'own', x: 172, footY: 86, action: 'dribble_run', frame: 1, view: 0 }],
};

/** everybody on the last bus home has the same thing on his phone */
const PHONE_FEED: NewsPhoto = {
  art: photoArt((c, f) => {
    // out of focus: a window, the lights of the town, the backs of the seats
    c.rect(0, 0, 360, 144, '2').rect(0, 0, 360, 14, '1').rect(20, 5, 320, 4, '6');
    for (const x of [8, 128, 248]) c.rect(x, 20, 108, 66, '0').rect(x + 4, 24, 100, 58, '1');
    for (const [x, y, r, ink] of [[29, 66, 11, 'x'], [103, 37, 7, 'v']] as const) c.fill(oval(x, y, r, r), ink);
    for (const x of [-20, 62, 236, 312]) c.fill(oval(x + 32, 106, 32, 12), 'u').rect(x, 106, 64, 38, 'u').rect(x + 6, 112, 52, 32, '3');
    c.rect(116, 0, 6, 144, 'b').rect(116, 0, 2, 144, 'y');
    // the hand behind the phone
    for (let i = 0; i < 4; i++) c.rect(130, 82 + i * 13, 16, 11, 'x').rect(130, 91 + i * 13, 16, 2, 'v');
    c.fill(poly([[220, 88], [236, 98], [244, 144], [150, 144], [150, 130], [220, 130]]), 'x').fill(poly([[232, 116], [240, 116], [246, 144], [236, 144]]), 'v');
    // the phone
    c.rect(139, 4, 82, 140, '0').rect(137, 7, 86, 137, '0').rect(138, 10, 1, 134, '5').rect(143, 9, 74, 135, '1').rect(168, 5, 24, 2, '3');
    c.fill(oval(152, 18, 6, 6), 'P').rect(150, 16, 4, 4, 'S').rect(162, 14, 32, 3, '8').rect(162, 20, 20, 2, '5').rect(206, 17, 7, 2, '5');
    c.rect(143, 28, 74, 58, '4').rect(143, 74, 74, 12, 'G').rect(143, 73, 74, 1, '7');
    crowd(c, 144, 48, 72, 24, 'PQ7653', 3, 50);
    c.rect(143, 28, 74, 14, '3');
    c.rect(149, 94, 22, 3, '7').art(178, 92, ['777777.', '7....7.', '7....7.', '777777.', '.77....', '.7.....']).art(205, 91, HEART);
    typeLines(c, 148, 104, 60, 3, '6', 5);
    c.rect(148, 122, 64, 1, '3').fill(oval(152, 130, 4, 4), 'b');
    typeLines(c, 160, 127, 40, 3, '5', 5);
    // the thumb is already on its way
    f.fill(poly([[232, 104], [240, 116], [226, 124], [206, 112], [200, 104], [204, 99], [212, 100]]), 'x').rect(201, 101, 6, 4, 'a').fill(poly([[232, 118], [240, 116], [226, 124], [212, 116], [214, 113]]), 'v');
    // what the others say
    const say = (x: number, y: number, w: number, h: number, tail: number) => f.rect(x + 2, y, w - 4, h, '7').rect(x, y + 2, w, h - 4, '7').rect(x + 2, y + h - 1, w - 4, 1, '5').rect(tail, y + h, 6, 3, '7').rect(tail + 2, y + h + 3, 3, 3, '7');
    say(40, 22, 54, 30, 78);
    for (const x of [48, 69]) f.fill(oval(x + 8, 37, 8, 10), '0').fill(oval(x + 8, 37, 7, 9), '8').rect(x + 9, 36, 6, 8, '0').rect(x + 10, 37, 2, 2, '8');
    say(70, 66, 40, 18, 96);
    for (const x of [79, 88, 97]) f.rect(x, 73, 4, 4, '3');
    say(20, 88, 36, 24, 44);
    blow(f, 31, 94, HEART, 2);
    // one heart after the other rises from the button
    blow(f, 226, 68, HEART, 4);
    blow(f, 258, 52, HEART, 3);
    blow(f, 284, 40, HEART, 2);
  }, [
    ['hero-pixel-twinkle', (c) => { blow(c, 303, 32, HEART, 1); }],
    ['hero-pixel-twinkle-slow', (c) => { blow(c, 316, 26, HEART, 1); }],
  ]),
  people: [{ who: 'star', shirt: 'own', x: 180, footY: 84, action: 'story_badge_kiss', frame: 1, view: 3, within: [143, 28, 74, 58] }],
};

const AMERICAS = ['......##.####....', '..#######.###....', '.##########..#...', '.###########.....', '...#########.....', '...########......', '....######.......', '.....###.#.......', '......##.........', '........#####....', '........######...', '.........#####...', '.........####....', '.........##......'];
const FAR_EAST = ['...####.####.....', '.##############..', '################.', '###############..', '#############.#..', '############.##..', '###########.#....', '.##..#####.......', '.##..###..#......', '......#.##.##....', '..........##.#...', '........#####....', '.......#######...', '........###..#...'];

/** a studio camera from behind, its lens to the desk */
function studioCamera(c: PixelCanvas, x: number, y: number, dir: 1 | -1): void {
  const r = (dx: number, dy: number, w: number, h: number, ink: string) => c.rect(dir > 0 ? x + dx : x - dx - w, y + dy, w, h, ink);
  r(0, 4, 44, 26, '0'); r(44, 8, 10, 18, '0'); r(54, 5, 10, 24, '0'); r(64, 6, 2, 22, '5'); r(2, 5, 40, 1, '3');
  r(-8, -8, 28, 18, '0'); r(-6, -6, 18, 12, '4'); r(20, 0, 14, 4, '0'); r(26, -5, 4, 5, '0');
  r(-22, 22, 24, 4, '0'); r(-26, 20, 8, 8, '0');
  r(12, 30, 18, 8, '0'); r(17, 38, 8, 60, '0'); r(4, 50, 34, 5, '0');
}

/** three, two, one, and nobody in the chair */
const NEWS_STUDIO: NewsPhoto = {
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, '2');
    // the world in lamps
    AMERICAS.forEach((row, j) => [...row].forEach((v, i) => { if (v === '#') c.rect(i * 6 - 4, 15 + j * 6, 5, 5, '4'); }));
    FAR_EAST.forEach((row, j) => [...row].forEach((v, i) => { if (v === '#') c.rect(264 + i * 6, 15 + j * 6, 5, 5, '4'); }));
    c.rect(0, 0, 360, 10, '0');
    for (const x of [22, 78, 134, 214, 270, 326]) c.rect(x, 6, 14, 7, '0').rect(x + 2, 12, 10, 2, 'a');
    // the wall screen
    c.rect(98, 14, 164, 80, '0').rect(100, 16, 160, 76, '6').rect(102, 18, 156, 72, '3');
    c.fill(poly([[102, 18], [152, 18], [136, 90], [102, 90]]), 'p').fill(poly([[224, 18], [258, 18], [258, 90], [208, 90]]), 'q');
    c.fill(poly([[112, 34], [134, 34], [134, 52], [123, 64], [112, 52]]), '0').fill(poly([[114, 36], [132, 36], [132, 51], [123, 61], [114, 51]]), 'P').rect(121, 36, 4, 20, 'S');
    // his numbers as bars
    c.rect(224, 34, 30, 30, '0').rect(226, 36, 26, 26, '2').rect(228, 50, 4, 12, '6').rect(234, 45, 4, 17, '6').rect(240, 39, 4, 23, 'y').rect(246, 53, 4, 9, '6');
    c.rect(102, 80, 156, 10, '0').rect(108, 83, 60, 4, '8').rect(174, 83, 36, 4, '8').rect(240, 83, 12, 4, 'y');
    // the floor and the desk
    c.rect(0, 100, 360, 44, '3').rect(0, 100, 360, 1, '5').fill(oval(180, 142, 160, 24), '4');
    for (const x of [138, 222]) {
      c.fill(oval(x, 87, 13, 11), '0').rect(x - 13, 87, 26, 20, '0').fill(oval(x, 87, 11, 9), '4').rect(x - 11, 87, 22, 20, '4').rect(x - 6, 79, 12, 1, '5');
      c.rect(x - 4, 82, 1, 20, '3').rect(x + 3, 82, 1, 20, '3').rect(x - 17, 95, 4, 10, '0').rect(x + 13, 95, 4, 10, '0');
    }
    c.fill(oval(180, 134, 90, 9), '1').fill(oval(180, 109, 104, 11), '0').fill(poly([[77, 109], [283, 109], [264, 134], [96, 134]]), '0');
    c.fill(poly([[82, 114], [278, 114], [262, 131], [98, 131]]), '2').fill(oval(180, 130, 82, 8), '2').rect(91, 121, 178, 2, 'a').rect(94, 123, 172, 1, 'b');
    c.fill(oval(180, 108, 102, 9), '5').fill(oval(180, 106, 100, 7), '6');
    c.rect(168, 102, 24, 6, '7').rect(171, 104, 16, 1, '4').rect(204, 100, 7, 8, 'r').rect(211, 102, 3, 1, 'r').rect(213, 103, 1, 3, 'r').rect(211, 106, 3, 1, 'r').rect(118, 100, 7, 8, '7').rect(115, 102, 3, 1, '7').rect(115, 103, 1, 3, '7').rect(115, 106, 3, 1, '7');
    studioCamera(f, 20, 82, 1);
    studioCamera(f, 340, 92, -1);
    // the microphone that should not be in the picture
    f.line(108, 0, 164, 13, '0', 3).line(108, 0, 164, 13, '6');
    f.fill(capsule(170, 14, 8, 192, 20, 8), '0').fill(capsule(170, 14, 7, 192, 20, 7), '5').fill(capsule(170, 12, 4, 191, 17, 4), '6');
    for (let i = 0; i < 5; i++) f.rect(168 + i * 6, 11 + i * 2 + (i % 2) * 3, 1, 3, '5');
  }, [['hero-pixel-twinkle', (c) => { c.rect(49, 79, 4, 3, 'r').rect(307, 89, 4, 3, 'r'); }]]),
  people: [{ who: 'star', shirt: 'own', x: 180, footY: 96, action: 'idle', frame: 1, view: 3, faceMood: 'confident', shadow: false, within: [140, 18, 80, 62] }],
};

/** the edge of a sheet between the hands that hold it; the last one is held by a boy */
const sheetTop = (x: number) => Math.round(30 + 2 * Math.sin(x / 13) + Math.max(0, x - 250) * 0.45);
const sheetEnd = (x: number) => Math.round(84 + 2 * Math.sin(x / 13) + Math.max(0, x - 250) * 0.29);

/** a bed sheet, two tins of paint, the whole street */
const FAN_BANNER: NewsPhoto = {
  art: photoArt((c, f) => {
    bands(c, 0, [['2', 18], ['u', 26], ['v', 20]]);
    // the street
    c.rect(0, 60, 360, 46, '1');
    for (const [x, w, h] of [[0, 44, 74], [44, 40, 66], [84, 44, 72], [128, 46, 78], [174, 40, 68], [214, 40, 74], [254, 46, 78], [300, 60, 72]] as const) {
      c.rect(x, 104 - h, w, h, '1').fill(poly([[x - 2, 104 - h], [x + w / 2, 92 - h], [x + w + 2, 104 - h]]), '0').rect(x + w - 1, 104 - h, 1, h, '0');
      c.rect(x + w - 14, 86 - h, 7, 12, '0');
    }
    panes(c, 6, 40, 15, 3, 9, 12, 15, '0', 'b', 4, 46);
    c.rect(0, 94, 360, 50, '3').rect(0, 94, 360, 2, '5').fill(oval(22, 122, 50, 12), '4').fill(oval(344, 114, 34, 8), '4');
    c.rect(20, 18, 3, 104, '0').rect(15, 8, 13, 12, '0').rect(17, 10, 9, 8, 'a').rect(14, 6, 15, 3, '0');
    c.rect(343, 34, 2, 80, '0').rect(339, 24, 10, 10, '0').rect(341, 26, 6, 6, 'a').rect(338, 23, 12, 2, '0');
    // the sheet
    for (let x = 42; x < 324; x++) {
      const y = sheetTop(x); const h = sheetEnd(x) - y;
      c.rect(x, y - 1, 1, h + 2, '0').rect(x, y, 1, h, '6').rect(x, y, 1, 2, '7').rect(x, y + h - 3, 1, 3, '5');
      if (x < 58) c.rect(x, y + 2, 1, h - 5, x < 50 ? 'P' : 'S');
      if (x === 41 + 17) c.rect(x, y + 2, 1, h - 5, '0');
    }
    // somebody has slept in it
    for (let j = 0; j < 4; j++) for (let i = 0; i < 17; i++) { const x = 66 + i * 14 + (j % 2) * 7; const y = sheetTop(x) + 8 + j * 12; if (x < 304) c.rect(x, y, 3, 1, '5').rect(x + 1, y - 1, 1, 3, '5'); }
    // paint: a heart, him, a heart
    c.fill(oval(172, 58, 34, 25), '7');
    blow(c, 82, 44, HEART, 5);
    blow(c, 220, 44, HEART, 5);
    for (const [x, y, h] of [[96, 69, 6], [107, 62, 9], [236, 72, 7], [245, 62, 5]] as const) c.rect(x, y, 2, h, 'r');
    const crew = [[64, 101], [106, 106], [148, 100], [192, 105], [234, 101], [272, 108]] as const;
    for (const [x, y] of crew) for (const at of [x - 14, x + 9]) f.rect(at, sheetEnd(at) - 4, 6, y - sheetEnd(at) + 4, '0');
    heads(f, crew.map(([x, y]) => [x, y, 'up'] as const), '0', '4');
    // the boy with the bobble hat has the last corner
    f.rect(297, 95, 6, 6, '0').rect(297, 100, 4, 26, '0').rect(317, 101, 6, 6, '0').rect(319, 106, 4, 20, '0').rect(299, 123, 22, 3, '0').rect(301, 125, 18, 19, '0');
    f.rect(305, 110, 10, 11, '0').rect(304, 112, 12, 7, '0').rect(308, 121, 4, 2, '0').rect(305, 111, 10, 3, 'P').rect(304, 114, 12, 2, 'S').rect(308, 107, 4, 4, 'S');
    // what is left of the paint
    f.rect(32, 126, 16, 15, '0').rect(33, 127, 14, 13, '6').rect(33, 127, 14, 2, 'r').rect(36, 129, 2, 6, 'r').rect(42, 129, 2, 3, 'r').rect(38, 118, 2, 9, 'f').rect(37, 115, 4, 3, 'f');
  }),
  people: [{ who: 'star', shirt: 'own', x: 172, footY: 94, action: 'celebrate_point_sky', frame: 4, view: 3, tone: 'print', shadow: false, within: [136, 34, 72, 47] }],
};

export const RUMOUR_PHOTOS = {
  gate_car: GATE_CAR,
  front_page: FRONT_PAGE,
  kiosk: KIOSK,
  screen_office: SCREEN_OFFICE,
  trains_alone: TRAINS_ALONE,
  scouts_stand: SCOUTS_STAND,
  phone_feed: PHONE_FEED,
  news_studio: NEWS_STUDIO,
  fan_banner: FAN_BANNER,
} as const satisfies Record<string, NewsPhoto>;
