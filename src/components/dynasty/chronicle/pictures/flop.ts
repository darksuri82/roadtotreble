import { BALL, PHOTO_H, PHOTO_W, bands, crowd, mini, photoArt } from '../../../common/newsPhotos/photoKit';
import { box, join, oval, PixelCanvas, poly } from '../../../common/pixelEventScenes/pixelCanvas';
import type { Point, Shape } from '../../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../../common/pixelEventScenes/sceneTypes';
import type { ChroniclePicture } from '../pictureTypes';

/** a shape with a dark line around it */
function edged(c: PixelCanvas, s: Shape, ink: string, edge = '0'): void {
  for (let y = s.y0 - 1; y <= s.y1 + 1; y++)
    for (let x = s.x0 - 1; x <= s.x1 + 1; x++)
      if (s.has(x, y)) c.px(x, y, ink);
      else if (s.has(x - 1, y) || s.has(x + 1, y) || s.has(x, y - 1) || s.has(x, y + 1)) c.px(x, y, edge);
}

/** a thick stroke through points, with a dark line around it */
function stroke(c: PixelCanvas, points: readonly Point[], w: number, ink: string, edge = '0'): void {
  const at: Point[] = [];
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1];
    const [bx, by] = points[i];
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))));
    for (let k = 0; k <= n; k++) at.push([Math.round(ax + ((bx - ax) * k) / n), Math.round(ay + ((by - ay) * k) / n)]);
  }
  if (edge) for (const [x, y] of at) c.rect(x - 1, y, w + 2, w, edge).rect(x, y - 1, w, w + 2, edge);
  for (const [x, y] of at) c.rect(x, y, w, w, ink);
}

/** a dark figure, the light runs along his right side */
function helper(c: PixelCanvas, s: Shape, rim: string): void {
  c.fill(s, '0');
  for (let y = s.y0; y <= s.y1; y++) for (let x = s.x0; x <= s.x1; x++) if (s.has(x, y) && !s.has(x + 1, y)) c.px(x, y, rim);
}

/** paints upright, then lets it lean: one dot to the side for every `every` rows above `foot` */
function leaning(c: PixelCanvas, foot: number, every: number, draw: (upright: PixelCanvas) => void): void {
  const t = new PixelCanvas(PHOTO_W, PHOTO_H);
  draw(t);
  for (let y = 0; y < PHOTO_H; y++)
    for (let x = 0; x < PHOTO_W; x++) {
      const ink = t.at(x, y);
      if (ink) c.px(x + Math.trunc((foot - y) / every), y, ink);
    }
}

/** a wire ring; `half` 1 is only its lower part, -1 only the upper one */
function ring(c: PixelCanvas, cx: number, cy: number, rx: number, ry: number, w: number, ink: string, half: -1 | 0 | 1 = 0): void {
  const out = oval(cx, cy, rx, ry);
  const hole = oval(cx, cy, rx - w, ry - w);
  c.fill({ ...out, has: (x, y) => out.has(x, y) && !hole.has(x, y) && (half === 0 || (half > 0 ? y >= cy : y < cy)) }, ink);
}

const CRATE_DOG = [
  '..............ff.........',
  '.............ffff...ff...',
  '.............ffffffffff..',
  '...........77fffffffffff.',
  '..........777fffffffeeff.',
  '.........7777f0fffffeeef.',
  '...00.7777777f0ffffeeeef.',
  '..000777777777fffffeeeef.',
  '..0077777777777fffffeee..',
  '...777777777777fffff.....',
  '....77777777777ffff......',
  '......rr7777777ffff......',
  '......rr...7777fffff.....',
  '...........77777fffff....',
  '..........7777777fffff...',
  '..........77777777fffff..',
  '..........77777777ffffff.',
  '..........77777777ffffff.',
];

/** the last round of the night: a surfboard, he, and a dog he knows by now */
const BAGGAGE_BELT: ChroniclePicture = {
  label: '아무도 찾아가지 않는 수하물 벨트에 앉아 도는 선수',
  art: photoArt((c, f) => {
    // only the left half of the hall still has light
    c.rect(0, 0, 360, 66, '1').fill(poly([[0, 12], [230, 12], [214, 66], [0, 66]]), '3');
    c.rect(0, 0, 360, 12, '0').rect(0, 11, 360, 1, '2');
    for (let i = 0; i < 7; i++) c.rect(12 + i * 52, 5, 32, 3, i < 4 ? 'a' : '2');
    c.rect(0, 66, 360, 78, '2').fill(poly([[0, 66], [214, 66], [191, 144], [0, 144]]), '4');
    // the sign
    for (const x of [276, 316]) c.rect(x, 12, 2, 8, '0');
    c.rect(266, 18, 62, 32, '0').rect(268, 20, 58, 28, 'y').rect(282, 30, 30, 15, '0').rect(290, 25, 14, 6, '0').rect(292, 27, 10, 3, 'y').rect(287, 30, 1, 15, 'y').rect(306, 30, 1, 15, 'y');
    // the island in the middle, the belt around it
    c.rect(0, 70, 360, 17, '2').rect(0, 68, 360, 2, '6');
    c.rect(0, 86, 360, 14, '1').rect(0, 86, 360, 1, '0');
    for (let x = -4; x < 366; x += 22) c.line(x + 6, 87, x, 98, '0', 2).line(x + 8, 87, x + 2, 98, '3');
    c.rect(0, 99, 360, 2, '7').rect(0, 101, 360, 18, '5').rect(0, 101, 360, 1, '3').rect(0, 119, 360, 3, '0');
    c.tint(poly([[216, 60], [360, 60], [360, 144], [191, 144]]), { 5: '4', 7: '6', 6: '5' });
    for (let x = 30; x < 330; x += 72) c.rect(x, 102, 1, 17, '3');
    // a surfboard leans there
    leaning(c, 95, 7, (t) => {
      edged(t, join(oval(56, 58, 11, 38), box(48, 50, 17, 30)), '7');
      t.rect(55, 24, 3, 70, 'x').rect(46, 62, 21, 5, 'x').rect(46, 70, 21, 2, 'x');
    });
    // the dog
    c.rect(150, 61, 58, 35, '0').rect(148, 65, 62, 31, '0').rect(150, 63, 58, 13, '6').rect(150, 80, 58, 15, '5').rect(148, 77, 62, 3, '7');
    c.rect(168, 54, 22, 3, '0').rect(168, 54, 3, 8, '0').rect(187, 54, 3, 8, '0').rect(156, 67, 46, 27, '0').art(161, 73, CRATE_DOG);
    for (const x of [156, 167, 192, 201]) c.rect(x, 67, 1, 27, '6');
    c.rect(156, 67, 46, 1, '7').rect(156, 93, 46, 1, '7');
    // a cello nobody misses
    const cello = join(oval(240, 80, 15, 16), oval(240, 56, 11, 11), box(231, 54, 18, 28), box(236, 34, 8, 22), oval(240, 32, 7, 6));
    edged(c, cello, 'c');
    c.fill(oval(236, 80, 7, 10), 'v').rect(233, 50, 3, 12, 'v').rect(253, 78, 4, 4, 'b').rect(249, 54, 3, 4, 'b');
    // where the belt goes back behind the wall
    c.rect(336, 44, 24, 78, '2').rect(336, 44, 2, 78, '4').rect(336, 44, 24, 2, '4').rect(343, 58, 17, 44, '0').rect(343, 57, 17, 1, '5');
    for (let i = 0; i < 3; i++) c.rect(344 + i * 6, 58, 5, 34 + (i % 2) * 3, '3');
    // the trolley that waits
    f.fill(oval(276, 138, 48, 4), '1');
    stroke(f, [[303, 131], [312, 84]], 4, '7');
    stroke(f, [[306, 112], [282, 130]], 3, '6');
    stroke(f, [[307, 98], [288, 98], [288, 90], [309, 90]], 2, '6');
    stroke(f, [[306, 130], [240, 130], [240, 119]], 4, '7');
    f.rect(309, 79, 22, 8, '0').rect(310, 80, 20, 6, 'P').rect(310, 80, 20, 1, '+');
    for (const x of [248, 303]) f.fill(oval(x, 138, 5, 5), '0').rect(x - 1, 137, 2, 2, '6');
  }),
  people: [{ who: 'star', shirt: 'own', x: 112, footY: 111, action: 'story_sock_pull_up', frame: 5, view: 3, faceMood: 'dejected', shadow: false }],
};

/** an old window with its cross */
function oldWindow(c: PixelCanvas, x: number, y: number, w: number, h: number, frame = '6', pane = '1'): void {
  c.rect(x, y, w, h, frame).rect(x + 1, y + 1, w - 2, h - 2, pane).rect(x + (w >> 1), y + 1, 1, h - 2, frame).rect(x + 1, y + Math.round(h * 0.4), w - 2, 1, frame);
}

/** too big for the window: a grand piano on the hoist of a narrow house */
const HANGING_PIANO: ChroniclePicture = {
  label: '좁은 창문 앞 밧줄에 매달린 그랜드 피아노와 선수',
  art: photoArt((c, f) => {
    bands(c, 0, [['4', 20], ['5', 100]]);
    for (const [x, y, w] of [[14, 12, 44], [286, 8, 50]] as const) c.rect(x, y, w, 4, '6').rect(x + 8, y - 3, w - 22, 3, '6');
    // the row of houses
    c.rect(0, 44, 50, 74, '3').fill(poly([[-10, 44], [20, 22], [54, 44]]), '2').rect(300, 40, 60, 78, '3').fill(poly([[296, 40], [334, 20], [370, 40]]), '2');
    c.rect(50, 34, 88, 84, 'e').rect(62, 24, 64, 10, 'e').rect(78, 14, 32, 10, 'e').rect(48, 33, 90, 2, '6').rect(60, 23, 68, 2, '6').rect(76, 13, 36, 2, '6');
    c.rect(222, 36, 78, 82, 'v').fill(poly([[218, 36], [260, 10], [304, 36]]), 'u').rect(222, 36, 80, 2, '6');
    for (const [x, y] of [[8, 56], [28, 56], [8, 86], [28, 86], [312, 52], [336, 52], [312, 84], [336, 84]] as const) oldWindow(c, x, y, 12, 18, '5');
    for (const [x, y] of [[62, 44], [86, 44], [110, 44], [62, 78], [86, 78], [238, 46], [258, 46], [278, 46]] as const) oldWindow(c, x, y, 13, 20);
    c.rect(108, 82, 18, 36, '0').rect(110, 84, 14, 34, 'G').rect(121, 100, 2, 2, 'y');
    // the thinnest of them with its beam
    c.rect(138, 34, 84, 84, 'c').rect(148, 24, 64, 10, 'c').rect(158, 14, 44, 10, 'c').rect(168, 4, 24, 10, 'c');
    for (const [x, y, w] of [[136, 33, 14], [210, 33, 14], [146, 23, 14], [200, 23, 14], [156, 13, 14], [190, 13, 14], [166, 3, 28]] as const) c.rect(x, y, w, 2, '7');
    for (let i = 0; i < 16; i++) c.rect(142 + scatter(i, 4, 72), 36 + scatter(i, 9, 74), 7, 2, 'v');
    // the open window, its flower has made room
    c.rect(184, 38, 24, 24, '7').rect(186, 40, 20, 22, '0').rect(186, 40, 4, 20, '6').rect(202, 40, 4, 20, '6').rect(180, 60, 42, 3, '7');
    c.rect(212, 53, 9, 7, '0').rect(213, 54, 7, 6, 'x').rect(216, 46, 1, 8, 'H').rect(213, 50, 3, 1, 'H').rect(217, 48, 3, 1, 'H').rect(214, 42, 5, 5, 'y').rect(215, 43, 3, 3, 'x');
    c.rect(148, 88, 18, 30, '0').rect(150, 90, 14, 28, 'f');
    oldWindow(c, 194, 90, 14, 18, '7');
    // the wet quay and the canal
    c.rect(0, 114, 360, 14, '3').rect(0, 113, 360, 1, '2');
    for (const [x, y, w] of [[36, 119, 22], [116, 122, 14], [316, 118, 26]] as const) c.fill(oval(x, y, w, 3), '5');
    c.fill(oval(180, 120, 52, 4), '1');
    c.rect(0, 126, 360, 3, '6').rect(0, 129, 360, 5, '2').rect(0, 134, 360, 10, '3');
    for (const [x, w, ink] of [[60, 66, 'e'], [142, 76, 'c'], [232, 60, '4']] as const) c.rect(x, 135, w, 2, ink).rect(x + 6, 138, w - 14, 2, ink).rect(x + 2, 141, w - 6, 2, ink);
    // the hook
    c.fill(poly([[172, 2], [188, 2], [186, 15], [174, 15]]), '0').rect(174, 4, 12, 9, 'f').rect(176, 6, 8, 5, 'b').fill(oval(180, 19, 4, 4), '0').rect(179, 18, 2, 2, '7');
    c.rect(178, 22, 5, 12, '0').rect(179, 22, 3, 12, 'b').rect(124, 32, 112, 5, '0').rect(125, 33, 110, 3, '6').rect(125, 33, 110, 1, '7').rect(176, 30, 9, 8, '0').rect(177, 31, 7, 6, 'b');
    // the piano: lid, keys, legs
    c.fill(poly([[126, 73], [142, 55], [176, 55], [190, 60], [204, 62], [222, 63], [234, 68], [234, 73]]), '0');
    c.fill(poly([[130, 72], [144, 57], [175, 57], [188, 62], [204, 64], [220, 65], [230, 69], [231, 72]]), '2').fill(poly([[176, 70], [184, 63], [192, 64], [186, 70]]), '5').fill(poly([[190, 70], [196, 65], [199, 65], [193, 70]]), '5');
    c.rect(126, 72, 108, 12, '0').rect(127, 72, 106, 1, '5').rect(133, 76, 94, 5, '8');
    for (let i = 0; i < 23; i++) if (i % 7 !== 2 && i % 7 !== 6) c.rect(135 + i * 4, 76, 2, 3, '0');
    for (const x of [136, 216]) c.rect(x, 84, 8, 4, '0').rect(x + 1, 88, 6, 12, '0').rect(x + 2, 88, 1, 12, '4').rect(x + 2, 100, 4, 3, 'b');
    c.rect(174, 84, 2, 10, '0').rect(184, 84, 2, 10, '0').rect(172, 93, 16, 3, '0').rect(174, 95, 3, 1, 'y').rect(179, 95, 3, 1, 'y').rect(184, 95, 3, 1, 'y');
    // the slings run around it
    for (const x of [131, 225]) f.rect(x - 1, 36, 5, 50, '0').rect(x, 31, 3, 54, 'b').rect(x - 1, 31, 5, 1, '0').rect(x - 1, 31, 1, 6, '0').rect(x + 3, 31, 1, 6, '0');
  }),
  people: [
    { who: 'star', shirt: 'own', x: 162, footY: 80, action: 'story_woodwork_head_hold', frame: 4, view: 3, faceMood: 'dejected', shadow: false },
    { who: 'manager', x: 272, footY: 124, pose: 'hands_on_head_despair', expression: 'dizzy_shock' },
  ],
};

const SNAIL = [
  '.....00000.......7...7',
  '....0xxxxx0......7...7',
  '...0xxfffxx0.....77.77',
  '...0xfxxxfx0......777.',
  '..0xxfxfxfxx0....7770.',
  '..0xxfxffxxx0...77777.',
  '..0xxxfxxxxx07777777..',
  '...0xxxxxxx07777777...',
  '.7770000000777777.....',
  '7777777777777777......',
];
const BEE = ['...77.77..', '..777777..', '..0077000.', '.0yy0yy0y0', '00yy0yy0y0', '.0yy0yy0y0', '..000000..'];
const POPPY = ['.rr.r', 'rrrrr', 'rr0rr', '.rrr.', '..h..', '..h..', '..h..'];

/** the finest sleigh there is, in July: he holds out a hand for the snow */
const SUMMER_SLEIGH: ChroniclePicture = {
  label: '한여름 풀밭에서 눈을 기다리는 황금 썰매 위의 선수',
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 110, '4').fill(oval(318, 21, 9, 9), 'y').fill(oval(318, 21, 6, 6), 'a');
    for (const [x, y, w, h] of [[317, 7, 2, 3], [317, 33, 2, 3], [303, 20, 3, 2], [330, 20, 3, 2], [307, 10, 2, 2], [327, 10, 2, 2], [307, 30, 2, 2], [327, 30, 2, 2]] as const) c.rect(x, y, w, h, 'y');
    c.fill(oval(70, 22, 15, 5), '7').fill(oval(64, 18, 8, 6), '7').fill(oval(76, 17, 7, 5), '7').rect(60, 13, 8, 2, '8').rect(56, 25, 28, 2, '6');
    // the valley below
    c.fill(oval(300, 96, 130, 32), 'h').fill(oval(190, 100, 100, 26), 'g');
    c.rect(318, 58, 10, 10, '3').fill(poly([[316, 58], [323, 42], [330, 58]]), '2').rect(328, 60, 18, 8, '3').rect(300, 62, 11, 6, '4').fill(poly([[298, 62], [305, 57], [313, 62]]), 'c').rect(346, 63, 10, 6, '4').fill(poly([[344, 63], [351, 58], [358, 63]]), 'c');
    // the meadow, a hillside
    c.fill(poly([[0, 58], [60, 62], [150, 74], [260, 92], [360, 100], [360, 144], [0, 144]]), 'h');
    c.fill(poly([[0, 84], [120, 95], [240, 107], [360, 112], [360, 144], [0, 144]]), 'G').fill(poly([[0, 112], [110, 120], [240, 122], [360, 122], [360, 144], [0, 144]]), 'h');
    for (let i = 0; i < 52; i++) { const x = scatter(i, 5, 356); const y = 70 + Math.round(x * 0.11) + scatter(i, 8, 58); if (y < 140) c.rect(x, y, 1, 4, i % 3 ? 'b' : 'g').rect(x + 2, y + 1, 1, 3, i % 3 ? 'b' : 'g'); }
    c.fill(oval(186, 129, 92, 4), 'g');
    for (const [x, y] of [[20, 84], [48, 100], [84, 92], [292, 112], [334, 118], [12, 116], [350, 106]] as const) c.art(x, y, POPPY);
    // behind him: the seat
    edged(c, poly([[118, 60], [128, 58], [136, 66], [140, 92], [146, 100], [130, 100], [116, 78]]), 'c');
    // runners with their curl
    const curl: Point[] = [[92, 118], [98, 125], [260, 125]];
    for (let a = 90; a >= -210; a -= 12) { const r = 11 + (a + 210) * 0.032; curl.push([Math.round(262 + Math.cos((a * Math.PI) / 180) * r), Math.round(105 + Math.sin((a * Math.PI) / 180) * r)]); }
    stroke(f, [[218, 104], [242, 122]], 3, 'b');
    stroke(f, curl, 3, 'y');
    for (const x of [140, 176, 212]) f.rect(x - 1, 108, 6, 17, '0').rect(x, 108, 4, 17, 'b');
    // the body
    const body = poly([[106, 62], [110, 54], [120, 52], [126, 58], [122, 62], [128, 80], [140, 88], [196, 89], [212, 84], [224, 70], [230, 54], [242, 46], [252, 52], [250, 60], [243, 58], [240, 74], [230, 98], [214, 111], [138, 111], [120, 98], [111, 80]]);
    edged(f, body, 'b');
    f.fill(poly([[122, 80], [138, 94], [204, 94], [222, 84], [232, 72], [226, 94], [212, 106], [140, 106], [124, 94]]), 'r');
    f.fill(poly([[132, 98], [216, 98], [210, 106], [141, 106]]), 'c');
    f.fill(poly([[128, 80], [140, 88], [196, 89], [212, 84], [224, 70], [226, 72], [214, 87], [197, 92], [139, 91], [126, 83]]), 'y');
    f.rect(140, 107, 74, 2, 'y').fill(oval(176, 99, 6, 5), 'y').fill(oval(176, 99, 3, 2), 'a');
    // its lamp, out at noon
    f.rect(249, 60, 1, 4, '0').rect(245, 64, 9, 13, '0').rect(246, 66, 7, 9, '4').rect(247, 67, 2, 7, '6').rect(247, 62, 5, 2, '0');
    f.art(186, 81, BALL);
    // dressed for it
    f.rect(161, 76, 22, 6, '0').rect(162, 77, 20, 4, 'P');
    for (let i = 0; i < 3; i++) f.rect(164 + i * 7, 77, 3, 4, 'S');
    f.rect(163, 81, 7, 9, '0').rect(164, 81, 5, 8, 'P').rect(164, 85, 5, 2, 'S');
    // grass has grown over the runners
    for (let i = 0; i < 26; i++) f.rect(94 + i * 7, 121 + scatter(i, 3, 4), 1, 9, i % 2 ? 'H' : 'h').rect(96 + i * 7, 124, 1, 6, 'H');
    for (const [x, y] of [[104, 112], [152, 114], [198, 115], [236, 110]] as const) f.art(x, y, POPPY);
    f.art(208, 26, BEE).art(292, 86, BEE, { flip: true });
    // the snail overtakes
    for (let x = 0; x < 306; x++) f.rect(x, 140 - Math.round(x / 50 + Math.sin(x / 15) * 1.6), 1, 2, scatter(x >> 2, 6, 7) === 0 ? '8' : '6');
    f.art(302, 125, SNAIL);
  }),
  people: [{ who: 'star', shirt: 'own', x: 172, footY: 109, action: 'react_innocent_palms', frame: 2, view: 1, shadow: false }],
};

const ANCHOR = [
  '.......000000.......',
  '......07777770......',
  '......07700770......',
  '......07700770......',
  '......07777770......',
  '..000000777700000...',
  '.07777777777777770..',
  '.07777777777777770..',
  '..000000777700000...',
  '.......077770.......',
  '.......077770.......',
  '.......077770.......',
  '..0....077770....0..',
  '.070...077770...070.',
  '07770..077770..07770',
  '077770.077770.077770',
  '0777770077770077770.',
  '.07777707777077770..',
  '..077777777777770...',
];

/** ready to sail, a day's drive from any sea */
const FIELD_YACHT: ChroniclePicture = {
  label: '바다에서 먼 밭 한가운데 놓인 요트와 바다를 찾는 선수',
  art: photoArt((c, f) => {
    // one grey lid of cloud, no sun
    c.rect(0, 0, 360, 82, '4').rect(0, 0, 360, 20, '3');
    for (const [x, w, h] of [[30, 60, 14], [120, 50, 8], [210, 70, 13], [320, 64, 17]] as const) c.fill(oval(x, 18, w, h), '3');
    for (let i = 0; i < 26; i++) c.fill(oval(i * 15, 82, 10, 2 + scatter(i, 3, 4)), 'g');
    c.rect(0, 82, 360, 62, 'e');
    // furrows run to the horizon
    for (let i = -14; i <= 14; i++) c.fill(poly([[190 + i * 9, 82], [196 + i * 9, 82], [207 + i * 46, 144], [180 + i * 46, 144]]), 'd');
    c.rect(0, 81, 360, 2, 'g');
    // a tractor at work, the gulls are with him
    c.rect(26, 74, 8, 5, 'r').rect(22, 70, 6, 9, 'r').rect(23, 71, 4, 3, '1').fill(oval(25, 79, 4, 4), '0').fill(oval(33, 80, 3, 3), '0').rect(32, 70, 1, 4, '0');
    for (const [x, y] of [[8, 70], [13, 65], [3, 62], [16, 73]] as const) c.rect(x, y, 2, 1, '8').px(x - 1, y - 1, '8').px(x + 2, y - 1, '8');
    // the trailer
    c.fill(oval(196, 121, 108, 5), 'd');
    c.rect(104, 104, 200, 4, '0').rect(104, 104, 200, 1, '5').rect(300, 104, 4, 15, '0').rect(298, 118, 8, 2, '0');
    for (const x of [120, 236]) c.rect(x, 94, 5, 11, '0');
    // the hull
    const hull = poly([[88, 66], [256, 63], [304, 54], [292, 70], [274, 88], [252, 100], [108, 100], [94, 92]]);
    edged(c, hull, '7');
    c.tint(box(80, 84, 230, 20), { 7: 'c' });
    c.tint(box(80, 79, 230, 4), { 7: 'P' });
    c.fill(poly([[88, 66], [256, 63], [304, 54], [302, 57], [257, 66], [89, 69]]), '8');
    for (let i = 0; i < 5; i++) c.rect(120 + i * 22, 72, 9, 4, '0').rect(121 + i * 22, 73, 7, 2, '3');
    // cabin, bridge, mast
    edged(c, poly([[112, 65], [118, 44], [190, 44], [216, 64]]), '8');
    c.tint(box(100, 60, 130, 6), { 8: '7' });
    c.fill(poly([[120, 58], [123, 48], [146, 48], [146, 58]]), '1').fill(poly([[150, 58], [150, 48], [170, 48], [170, 58]]), '1').fill(poly([[174, 58], [174, 48], [188, 48], [200, 58]]), '1').fill(poly([[178, 58], [182, 48], [186, 48], [184, 58]]), '4');
    edged(c, poly([[124, 43], [128, 34], [160, 34], [172, 43]]), '7');
    c.fill(poly([[160, 33], [166, 26], [168, 26], [172, 40]]), '3');
    c.fill(poly([[132, 33], [128, 18], [150, 18], [154, 22], [134, 22], [138, 33]]), '8').rect(136, 12, 12, 6, '7').rect(141, 4, 1, 8, '7');
    for (const x of [170, 192]) c.fill(oval(x, 110, 10, 10), '0').fill(oval(x, 110, 4, 4), '6');
    // the flag at the stern
    c.rect(92, 40, 2, 26, '6').rect(76, 40, 16, 5, 'P').rect(76, 45, 16, 5, 'S').rect(76, 50, 16, 1, '0').rect(76, 39, 16, 1, '0');
    // the rail in front of him
    for (let i = 0; i < 7; i++) f.rect(218 + i * 13, 50 - Math.round(i * 1.2), 1, 14, '8');
    f.line(212, 50, 300, 42, '8', 2);
    // the anchor holds
    for (let i = 0; i < 13; i++) f.rect(300 + Math.round(i * 1.6), 60 + i * 3, 2, 2, i % 2 ? '6' : '7');
    f.art(314, 100, ANCHOR).fill(oval(324, 122, 18, 6), 'd').fill(oval(317, 120, 9, 3), 'e').fill(oval(333, 121, 8, 3), 'e').rect(312, 118, 6, 1, 'f').rect(330, 119, 6, 1, 'f');
    // the captain stays on land
    f.rect(47, 78, 4, 56, 'f').rect(47, 78, 1, 56, 'b');
    f.rect(22, 89, 54, 3, 'f').rect(18, 87, 6, 2, 'y').rect(17, 90, 7, 2, 'y').rect(75, 87, 6, 2, 'y').rect(75, 90, 7, 2, 'y');
    edged(f, poly([[25, 85], [74, 85], [74, 95], [62, 96], [64, 116], [56, 112], [50, 118], [44, 112], [35, 116], [37, 96], [25, 95]]), '3');
    f.rect(48, 86, 2, 26, '1').rect(40, 100, 5, 5, 'v').rect(52, 90, 2, 2, 'y').rect(52, 97, 2, 2, 'y').rect(52, 104, 2, 2, 'y');
    edged(f, oval(49, 75, 9, 9), 'b');
    f.rect(43, 83, 12, 2, 'y').rect(41, 85, 3, 3, 'y').rect(47, 85, 3, 2, 'y').rect(54, 85, 3, 4, 'y');
    edged(f, poly([[36, 60], [42, 56], [57, 56], [63, 60], [60, 66], [39, 66]]), '8');
    f.rect(39, 66, 21, 3, '1').rect(47, 60, 5, 5, 'y').rect(39, 69, 21, 2, '0').rect(37, 70, 14, 2, '0');
  }),
  people: [{ who: 'star', shirt: 'own', x: 254, footY: 64, action: 'mate_hand_raise_sorry', frame: 4, view: 0, shadow: false }],
};

const APPLE = [
  '....f....',
  '....f....',
  '.rrrfrr..',
  'rrrrrr7..',
  'rxrrr7...',
  'rxrrr7...',
  'rrrrrr7..',
  '.rrrrrr..',
  '..rr.rr..',
];

/** the most expensive thing in the machine does not come down */
const STUCK_SNACK: ChroniclePicture = {
  label: '자판기 맨 윗줄에 걸려 내려오지 않는 선수',
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 126, '1').rect(0, 0, 360, 10, '0').rect(0, 126, 360, 18, '2').rect(0, 124, 360, 2, '0');
    // the doors of the foyer
    c.rect(296, 26, 64, 98, '3').rect(299, 29, 29, 95, '0').rect(331, 29, 29, 95, '0').rect(299, 80, 29, 2, '3').rect(331, 80, 29, 2, '3').rect(325, 70, 2, 16, '6').rect(333, 70, 2, 16, '6');
    // the light it throws
    c.fill(poly([[84, 126], [276, 126], [330, 144], [30, 144]]), '3').fill(poly([[100, 126], [260, 126], [292, 144], [68, 144]]), '4').fill(poly([[116, 126], [222, 126], [248, 144], [90, 144]]), '5');
    c.fill(poly([[96, 20], [60, 60], [60, 124], [96, 124]]), '2').fill(poly([[264, 20], [296, 60], [296, 124], [264, 124]]), '2');
    for (const [x, y] of [[4, 66], [12, 52], [26, 44], [40, 52], [48, 68]] as const) c.fill(poly([[24, 98], [30, 98], [x + 3, y + 1], [x, y]]), x % 8 ? 'H' : 'G');
    c.fill(poly([[14, 100], [40, 100], [36, 124], [18, 124]]), 'c').rect(12, 96, 30, 5, 'x');
    // the machine
    c.rect(100, 2, 160, 126, '0').rect(102, 4, 156, 121, '3').rect(102, 4, 156, 2, '5').rect(104, 125, 8, 3, '0').rect(248, 125, 8, 3, '0');
    c.rect(108, 8, 114, 104, '0').rect(110, 10, 110, 100, '4').rect(110, 10, 110, 3, '8').rect(110, 13, 110, 22, '5');
    // top row
    c.rect(110, 61, 110, 6, '7').rect(110, 66, 110, 1, '1');
    // champagne, a parcel, and he
    c.rect(121, 26, 5, 12, 'y').rect(120, 25, 7, 3, 'b').fill(oval(123, 46, 7, 9), 'G').rect(116, 44, 15, 18, 'G').rect(116, 48, 15, 8, 'a').rect(118, 40, 2, 20, 'H');
    c.rect(198, 42, 18, 20, 'v').rect(205, 42, 4, 20, 'y').rect(198, 50, 18, 3, 'y').rect(202, 38, 4, 4, 'y').rect(208, 38, 4, 4, 'y');
    for (const [r, y, ink] of [[13, 32, '3'], [17, 34, '3'], [21, 36, '7']] as const) ring(c, 165, y, r, Math.round(r * 0.86), 2, ink);
    // price labels: many coins above, one below
    for (const [x, n] of [[116, 3], [152, 6], [199, 3]] as const) for (let i = 0; i < n; i++) c.rect(x + i * 5, 63, 3, 3, 'b');
    // the small rows, sold out
    for (let j = 0; j < 2; j++) {
      const y = 67 + j * 22;
      c.rect(110, y, 110, 14, '1').rect(110, y + 13, 110, 9, '7').rect(110, y + 21, 110, 1, '1');
      for (let i = 0; i < 5; i++) {
        const x = 121 + i * 22;
        ring(c, x, y + 5, 5, 4, 1, '4');
        ring(c, x, y + 8, 8, 6, 1, '6');
        c.rect(x - 1, y + 16, 3, 3, 'b');
        if (i) c.rect(x - 11, y, 1, 13, '3');
      }
    }
    // keys, slot, flap
    c.rect(225, 10, 30, 100, '2').rect(228, 14, 24, 14, '0').rect(230, 16, 20, 10, '5').rect(232, 20, 12, 2, 'a');
    for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) c.rect(230 + i * 7, 84 + j * 6, 5, 4, '6');
    c.rect(230, 36, 20, 8, '0').rect(238, 38, 4, 4, '6').rect(230, 52, 20, 18, '0').rect(232, 54, 16, 2, '5');
    c.rect(118, 113, 94, 11, '0').rect(120, 114, 90, 8, '1').rect(120, 114, 90, 1, '5');
    // everybody else had an apple
    f.fill(poly([[66, 104], [92, 104], [89, 132], [69, 132]]), '0').fill(poly([[68, 106], [90, 106], [87, 131], [71, 131]]), '4').rect(65, 102, 28, 4, '0').rect(66, 103, 26, 2, '6');
    f.art(68, 95, APPLE).art(80, 94, APPLE, { flip: true }).rect(65, 102, 28, 1, '0').rect(66, 103, 26, 2, '6').art(48, 127, APPLE);
    // the wire holds him, the glass is in front of him
    ring(f, 165, 36, 21, 18, 2, '7', 1);
    f.rect(165, 52, 26, 2, '7').rect(189, 49, 2, 4, '7');
    f.fill(poly([[146, 13], [152, 13], [136, 61], [130, 61]]), '6').fill(poly([[155, 13], [157, 13], [141, 61], [139, 61]]), '6');
  }),
  people: [
    { who: 'star', shirt: 'own', x: 165, footY: 62, action: 'foul_trip_fall', frame: 2, view: 1, faceMood: 'pain', shadow: false, within: [110, 10, 110, 56] },
    { who: 'manager', x: 278, footY: 136, side: true, flip: true, arm: 'point' },
  ],
};

/** somebody wrapped in a blanket, from behind: `s` is half the width of the head */
function wrapped(c: PixelCanvas, x: number, y: number, s: number, blanket: string, band: string, rim = '4'): void {
  const w = Math.round(s * 2.3);
  const cloth = join(oval(x, y + s * 2 + w * 0.8, w, w * 0.8), box(x - w, Math.round(y + s * 2 + w * 0.8), w * 2, PHOTO_H));
  edged(c, cloth, blanket);
  c.tint({ ...cloth, has: (px, py) => cloth.has(px, py) && ((py - y + 90) % 12 < 2 || (px - x + 96) % 12 < 2) }, { [blanket]: band });
  c.fill(oval(x, y + s, s, s + 1), '0').rect(x - 3, y + s, 6, s + 2, '0');
  c.rect(x - s + 3, y - 1, s * 2 - 6, 1, rim).rect(x - s + 1, y, 2, 1, rim).rect(x + s - 3, y, 2, 1, rim);
}

/** the big one did not go off; the audience is still there */
const DAMP_ROCKET: ChroniclePicture = {
  label: '불이 붙지 않은 폭죽 로켓 옆에 앉은 선수',
  art: photoArt((c, f) => {
    bands(c, 0, [['1', 34], ['2', 32], ['3', 40]]);
    for (let i = 0; i < 34; i++) { const x = scatter(i, 3, 360); if (x < 146 || x > 206) c.px(x, scatter(i, 7, 70), i % 4 ? '6' : '8'); }
    // the town below
    for (const [x, y, w] of [[342, 88, 18], [328, 84, 14], [306, 90, 22], [294, 86, 12], [268, 90, 26], [252, 87, 16], [230, 91, 22], [24, 90, 20], [0, 86, 24]] as const) {
      c.rect(x, y, w, 30, '1');
      for (let i = 0; i < 3; i++) if (scatter(x + i, 5, 3)) c.rect(x + 3 + i * 6, y + 4 + scatter(i + x, 2, 3) * 3, 2, 2, 'y');
    }
    c.rect(310, 70, 6, 24, '1').fill(poly([[309, 70], [313, 60], [317, 70]]), '1').rect(312, 74, 2, 2, 'y');
    // the hilltop
    c.fill(poly([[0, 108], [70, 98], [150, 95], [220, 98], [290, 106], [360, 116], [360, 144], [0, 144]]), 'h');
    c.fill(poly([[0, 122], [60, 114], [150, 112], [260, 116], [360, 128], [360, 144], [0, 144]]), 'g');
    // the rocket on its stick
    leaning(c, 110, 9, (t) => {
      t.rect(168, 70, 6, 42, '0').rect(169, 70, 4, 41, 'f').rect(169, 70, 1, 41, 'b');
      edged(t, box(156, 34, 30, 54), 'P');
      t.rect(156, 34, 8, 54, 'p').rect(156, 40, 30, 7, 'S').rect(156, 40, 8, 7, 's').rect(156, 76, 30, 7, 'S').rect(156, 76, 8, 7, 's');
      t.fill(poly([[174, 50], [177, 58], [184, 58], [178, 63], [181, 71], [174, 66], [167, 71], [170, 63], [164, 58], [171, 58]]), 'S');
      edged(t, poly([[148, 34], [171, 6], [194, 34]]), '7');
      t.fill(poly([[163, 34], [170, 9], [148, 34]]), '6').rect(148, 34, 46, 1, '0');
    });
    c.fill(oval(170, 111, 14, 3), 'e');
    // the fuse has gone out
    stroke(f, [[160, 89], [156, 96], [149, 100], [144, 99]], 2, '7');
    f.rect(142, 98, 3, 3, '0');
    for (const [x, y] of [[142, 94], [141, 91], [142, 88], [144, 85], [145, 82], [144, 79], [142, 76], [141, 73], [142, 70], [144, 67]] as const) f.rect(x, y, 2, 3, y > 80 ? '7' : '6');
    // the audience
    wrapped(f, 18, 106, 7, '3', '5');
    wrapped(f, 60, 110, 7, 'u', 'v');
    wrapped(f, 214, 110, 7, '3', '2', 'b');
    wrapped(f, 306, 102, 7, 'c', 'x', 'b');
    wrapped(f, 346, 108, 7, '3', '5');
    // one came prepared
    f.rect(53, 111, 14, 6, 'P').rect(55, 110, 10, 1, 'P').rect(53, 117, 14, 3, 'S').rect(58, 106, 4, 4, 'S');
    // the child's sparkler is the only fire tonight
    wrapped(f, 262, 119, 6, 'e', 'b', 'y');
    f.fill(poly([[257, 136], [252, 113], [245, 113], [246, 138]]), '0').fill(poly([[255, 135], [251, 115], [246, 115], [248, 137]]), 'e').rect(245, 109, 7, 5, '0').rect(246, 109, 5, 4, 'P').rect(248, 96, 1, 14, '6');
    f.rect(239, 94, 19, 2, 'y').rect(248, 85, 2, 20, 'y').line(242, 88, 255, 101, 'y').line(255, 88, 242, 101, 'y').rect(245, 91, 8, 8, 'a').rect(247, 93, 4, 4, '8');
  }, [['hero-pixel-twinkle', (c) => { for (const [x, y] of [[238, 84], [259, 86], [236, 101], [260, 100], [248, 79]] as const) c.rect(x, y, 2, 2, 'y'); }]]),
  people: [{ who: 'star', shirt: 'own', x: 110, footY: 112, action: 'story_woodwork_head_hold', frame: 4, view: 0, faceMood: 'dejected' }],
};

const DUCKLING = [
  '........00000...',
  '.......0yyyyy0..',
  '.......0yyy0y0..',
  '.......0yyyyyxxx',
  '.00....0yyyyyxx.',
  '0yy0000yyyyy0...',
  '0yyyyyyyyyyy0...',
  '.0yyyyyyyyyy0...',
  '.0yybbbbyyyy0...',
  '.0yyybbbyyy0....',
  '..0yyyyyyy0.....',
  '...0000000......',
];

/** the match is over there; five believe that he is going somewhere */
const WARMUP_DUCKLINGS: ChroniclePicture = {
  label: '새끼 오리들을 뒤에 달고 터치라인에서 몸만 푸는 선수',
  when: (s) => !!s.bench,
  art: photoArt((c, f) => {
    bands(c, 0, [['u', 22], ['v', 18], ['x', 22]]);
    // the far stand
    c.fill(poly([[0, 32], [240, 32], [262, 44], [262, 70], [0, 70]]), '1').rect(0, 30, 244, 3, '3');
    crowd(c, 0, 38, 258, 24, 'PPS654', 5, 44);
    for (let i = 0; i < 8; i++) c.fill(oval(270 + i * 14, 66, 11, 6 + scatter(i, 4, 5)), '0');
    c.rect(0, 62, 360, 6, '0').rect(0, 63, 360, 3, 'p');
    for (const x of [60, 316]) { c.fill(oval(x, 13, 22, 13), 'v').fill(oval(x, 13, 15, 9), 'x').rect(x - 1, 16, 3, 50, '0').rect(x - 10, 7, 21, 10, '0'); for (let i = 0; i < 4; i++) c.rect(x - 8 + i * 5, 9, 3, 6, 'a'); }
    c.rect(0, 68, 360, 76, 'h');
    for (let x = -20; x < 360; x += 80) c.fill(poly([[x + 20, 68], [x + 54, 68], [x + 40, 106], [x, 106]]), 'G');
    // the match, far away
    for (const [x, y, side, pose, flip] of [[70, 84, 'ours', 'run', true], [92, 80, 'theirs', 'run', true], [112, 90, 'ours', 'run', true], [48, 88, 'theirs', 'lunge', true], [142, 82, 'theirs', 'run', true], [24, 82, 'keeper', 'stand', false], [186, 86, 'ours', 'run', true]] as const) mini(c, x, y, side, pose, flip);
    c.rect(58, 88, 2, 2, '8');
    c.rect(0, 100, 360, 3, '7');
    // his lane
    c.fill(poly([[0, 109], [360, 107], [360, 131], [0, 133]]), 'e').rect(0, 113, 360, 14, 'f');
    for (let i = 0; i < 30; i++) c.rect(scatter(i, 4, 352), 112 + scatter(i, 9, 14), 6, 1, i % 3 ? 'e' : 'b');
    for (let x = 0; x < 360; x += 5) c.rect(x, 108 + scatter(x, 3, 3), 3, 3, 'h').rect(x, 129 + scatter(x, 6, 3), 3, 4, 'h');
    // five behind him
    for (const [i, x] of [208, 175, 143, 110, 70].entries()) {
      const y = 112 - (i % 2);
      f.rect(x + 1, 126, 12, 1, 'e').art(x, y, DUCKLING);
      if (i % 2) f.rect(x + 3, y + 12, 1, 1, 'x').rect(x + 2, y + 12, 1, 1, 'x').rect(x + 8, y + 12, 1, 3, 'x').rect(x + 8, y + 14, 3, 1, 'x');
      else f.rect(x + 5, y + 12, 1, 2, 'x').rect(x + 5, y + 13, 3, 1, 'x').rect(x + 8, y + 12, 1, 1, 'x').rect(x + 9, y + 12, 2, 1, 'x');
    }
    // grass before the lens
    for (let i = 0; i < 46; i++) { const h = 5 + scatter(i, 7, 9); f.fill(poly([[i * 8 - 2, 144], [i * 8 + 1 + scatter(i, 2, 4), 144 - h], [i * 8 + 4, 144]]), i % 3 ? 'g' : '0'); }
  }),
  people: [{ who: 'star', shirt: 'own', x: 262, footY: 126, action: 'jog', frame: 1, view: 0, faceMood: 'determined' }],
};

const MOLE = [
  '.....00000.....',
  '...003333300...',
  '..03333333330..',
  '..03033333030..',
  '..03333333330..',
  '.0333xxxxx3330.',
  '.0333xx0xx3330.',
  '0xx033xxx330xx0',
  'xxxx0333330xxxx',
  'x0x0x00000x0x0x',
];

/** he has stood here for so long that the line goes around him */
const PAINTED_AROUND: ChroniclePicture = {
  label: '몸을 풀던 선수의 발을 돌아서 그어진 터치라인',
  when: (s) => !!s.bench,
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, 'G');
    for (let i = -2; i < 7; i++) c.fill(poly([[i * 80 + 60, 0], [i * 80 + 100, 0], [i * 80 + 40, 110], [i * 80, 110]]), 'H');
    // beyond the line it is only grass, then the backs of the boards
    c.fill(poly([[0, 86], [360, 104], [360, 144], [0, 144]]), 'h');
    c.fill(poly([[0, 120], [360, 138], [360, 144], [0, 144]]), '1').fill(poly([[0, 118], [360, 136], [360, 139], [0, 121]]), '5');
    for (let x = 14; x < 360; x += 36) c.rect(x, 121 + Math.round(x * 0.05), 3, 24, '3');
    for (let i = 0; i < 44; i++) c.rect(scatter(i, 4, 356), scatter(i, 8, 112), 2, 1, i % 3 ? '5' : '7');
    // long shadows of the morning
    c.tint(join(poly([[112, 90], [124, 90], [84, 50], [72, 50]]), oval(72, 44, 14, 9), poly([[248, 95], [262, 95], [222, 57], [208, 57]]), oval(210, 51, 10, 7), poly([[284, 100], [310, 104], [290, 84], [264, 80]])), { G: 'h', H: 'h' });
    // the old line is still there where he has not been yet
    for (let x = 306; x < 360; x += 9) c.rect(x, 102 + Math.round((x - 306) * 0.05), 5, 2, '5');
    // the new one, and how it gets past the two of them
    const path: Point[] = [[-4, 86], [92, 90]];
    for (let a = 180; a >= 0; a -= 10) path.push([Math.round(118 + Math.cos((a * Math.PI) / 180) * 23), Math.round(92 + Math.sin((a * Math.PI) / 180) * 17)]);
    path.push([152, 93]);
    for (let a = 180; a >= 0; a -= 15) path.push([Math.round(172 + Math.cos((a * Math.PI) / 180) * 17), Math.round(94 + Math.sin((a * Math.PI) / 180) * 12)]);
    path.push([194, 95], [292, 100]);
    stroke(c, path, 4, '8', '');
    // the molehill
    f.fill(oval(173, 96, 14, 7), 'd').fill(oval(173, 95, 13, 6), 'e').art(166, 82, MOLE).rect(164, 96, 4, 1, 'f').rect(176, 98, 6, 1, 'f').rect(170, 93, 3, 1, 'f');
    // the groundsman does his work
    const g = 254;
    f.rect(g - 11, 93, 24, 2, 'g');
    helper(f, join(
      oval(g + 1, 55, 6, 6.5), box(g - 1, 59, 4, 5),
      poly([[g - 4, 62], [g + 4, 62], [g + 8, 67], [g + 8, 80], [g - 6, 80], [g - 7, 67]]),
      poly([[g - 6, 78], [g + 1, 78], [g - 6, 93], [g - 11, 93]]), poly([[g, 78], [g + 8, 78], [g + 11, 93], [g + 6, 93]]),
      box(g - 12, 91, 9, 4), box(g + 6, 91, 9, 4),
    ), '4');
    // his arms, a line of light between them and the coat
    stroke(f, [[g + 1, 66], [g + 7, 75], [g + 19, 73]], 4, '0', '4');
    f.rect(g - 6, 47, 13, 5, 'P').rect(g - 5, 46, 11, 1, 'P').rect(g + 7, 50, 4, 2, 'P').rect(g - 6, 52, 13, 1, '0');
    // his cart, with a full tank
    stroke(f, [[g + 21, 75], [g + 34, 88]], 2, '6');
    f.rect(g + 28, 82, 30, 15, '0').rect(g + 29, 83, 28, 13, '6').rect(g + 29, 83, 28, 3, '8').rect(g + 33, 86, 3, 5, '8').rect(g + 44, 86, 3, 7, '8');
    for (const x of [g + 34, g + 53]) f.fill(oval(x, 99, 5, 5), '0').rect(x - 1, 98, 2, 2, '7');
  }),
  people: [{ who: 'star', shirt: 'own', x: 118, footY: 95, action: 'react_arms_appeal', frame: 4, view: 3, faceMood: 'determined' }],
};

const CROW = [
  '....0000..........',
  '...000000.........',
  '.bb008000.........',
  'bbb0000000........',
  '...000000000......',
  '....00000000000...',
  '....000033300000..',
  '....0000033330000.',
  '....00000033000000',
  '.....0000000000.00',
  '......0000000.....',
  '.......0...0......',
];

/** a ball that stays up there */
const FRUIT = [
  '...00000...',
  '.008000800.',
  '.088808880.',
  '08888888880',
  '00880008800',
  '00800000800',
  '07880008870',
  '08888888880',
  '.007888700.',
  '.000777000.',
  '...00000...',
];

/** a poplar in winter: everything goes up. Returns the forks in which a ball stays */
function poplar(c: PixelCanvas, x: number, foot: number, h: number, ink: string, w: number): Point[] {
  const forks: Point[] = [];
  c.fill(poly([[x - 1, foot], [x + 2, foot - h], [x + w - 2, foot - h], [x + w + 1, foot]]), ink).rect(x - 3, foot - 3, w + 6, 3, ink);
  for (let i = 0; i < 6; i++) {
    const y = foot - Math.round(h * (0.38 + i * 0.1));
    const out = [15, 18, 16, 14, 11, 8][i] + scatter(i, x, 3);
    const side = (i + x) % 2 ? 1 : -1;
    const from = side > 0 ? x + w - 3 : x + 1;
    const tip = from + side * out;
    c.line(from, y, tip, y - out + 4, ink, 3).line(tip, y - out + 4, tip + side * 2, y - out - 13, ink, 2);
    forks.push([from + side * Math.round(out * 0.58), y - out]);
  }
  return forks;
}

/** everything that went over the bar this season */
const BALL_ORCHARD: ChroniclePicture = {
  label: '공이 열매처럼 걸린 나무들을 올려다보는 선수',
  when: (s) => !!s.worn && !s.keeper,
  art: photoArt((c) => {
    bands(c, 0, [['4', 48], ['v', 26], ['x', 14]]);
    c.fill(oval(306, 64, 10, 10), 'a');
    // mist over the pitch behind the fence
    c.rect(0, 84, 360, 4, '5').rect(0, 88, 360, 24, 'h').rect(0, 96, 360, 2, '6');
    c.rect(24, 66, 58, 2, '8').rect(24, 66, 2, 30, '8').rect(80, 66, 2, 30, '8');
    // the fence
    c.rect(0, 74, 360, 1, '3').rect(0, 86, 360, 1, '3').rect(0, 98, 360, 1, '3');
    for (let x = 6; x < 360; x += 24) c.rect(x, 72, 2, 40, '3');
    c.rect(0, 110, 360, 34, 'G').rect(0, 126, 360, 18, 'h').rect(0, 110, 360, 1, 'g');
    // the low sun is behind them
    for (const x of [34, 110, 192, 270, 345]) c.tint(poly([[x, 118], [x + 7, 118], [x + 16 + (x - 306) * 0.4, 144], [x - 4 + (x - 306) * 0.4, 144]]), { G: 'h', h: 'g' });
    c.tint(poly([[132, 133], [152, 133], [140, 144], [112, 144]]), { h: 'g' });
    // the trees and their fruit
    const fruit: Point[] = [];
    for (const [x, h] of [[34, 124], [110, 106], [192, 88], [270, 112], [345, 122]] as const) fruit.push(...poplar(c, x, 120, h, '1', 7));
    c.line(195, 34, 183, 20, '1', 3).line(196, 34, 208, 18, '1', 3);
    for (const [x, y] of fruit) if (y < 74) c.art(x - 5, y - 7, FRUIT, { flip: x % 3 === 0 });
    // the highest one is taken
    c.line(180, 23, 190, 27, 'f', 2).line(212, 23, 202, 27, 'f', 2).rect(184, 25, 24, 3, 'f').rect(188, 28, 16, 2, 'e').rect(192, 26, 8, 1, 'b').rect(204, 27, 6, 1, 'e').art(190, 15, FRUIT).art(185, 4, CROW);
    // the ladder does its best
    stroke(c, [[170, 125], [183, 88]], 2, 'b');
    stroke(c, [[181, 127], [194, 90]], 2, 'b');
    for (let i = 0; i < 5; i++) c.rect(173 + Math.round(i * 2.7), 119 - i * 7, 11, 2, 'b');
  }),
  people: [{ who: 'star', shirt: 'own', x: 142, footY: 134, action: 'react_hands_on_head', frame: 2, view: 4 }],
};

/** a big foam hand with one finger up */
const FOAM_HAND = [
  '...6666..........',
  '..6pppp6.........',
  '..6pppp6.........',
  '..6pppp6.........',
  '..6pppp6.........',
  '..6pppp6.........',
  '..6pppp6.........',
  '..6pppp6.........',
  '..6pppp6.........',
  '..6pppp6666666...',
  '..6ppppp6pp6pp6..',
  '666ppppp6pp6pp6..',
  '6pp6pppp6pp6pp6..',
  '6pppppppp66666...',
  '6ppppppppppppp6..',
  '6ppppppppppppp6..',
  '.6pppsssssspppp6.',
  '..66ppppppppp66..',
  '...6ppppppppp6...',
  '...6sssssssss6...',
  '...6ppppppppp6...',
  '...6ppppppppp6...',
  '...6ppppppppp6...',
  '...6ppppppppp6...',
  '...6ppppppppp6...',
  '...6ppppppppp6...',
];

/** he is still up there, and he still smiles */
const LOFT_CUTOUT: ChroniclePicture = {
  label: '다락방에 남은 선수의 등신대 간판과 안 팔린 응원 손가락 상자',
  when: (s) => !!s.gone,
  art: photoArt((c, f) => {
    // boards and rafters of the slope
    c.rect(0, 0, 360, 112, 'd');
    for (let y = 9; y < 112; y += 13) c.rect(0, y, 360, 1, '0');
    for (let x = 20; x < 360; x += 56) c.rect(x, 0, 8, 112, 'e').rect(x + 8, 0, 1, 112, '0');
    c.rect(0, 112, 360, 32, 'e').rect(0, 110, 360, 2, '0');
    for (const y of [118, 126, 136]) c.rect(0, y, 360, 1, 'd');
    for (let i = 0; i < 14; i++) c.rect(scatter(i, 3, 360), [112, 119, 127, 137][i % 4], 1, 7, 'd');
    // moonlight
    c.tint(poly([[244, 14], [292, 14], [246, 144], [96, 144]]), { d: '3', e: '4', 0: '2' });
    // the skylight
    c.fill(poly([[240, 8], [292, 8], [300, 52], [232, 52]]), '0').fill(poly([[243, 11], [289, 11], [296, 49], [236, 49]]), '4').fill(oval(276, 24, 7, 7), 'a').rect(265, 11, 2, 38, '0').fill(poly([[238, 30], [293, 30], [294, 32], [238, 32]]), '0');
    c.fill(poly([[230, 50], [302, 50], [304, 55], [228, 55]]), 'f');
    // a beam, the old net hangs over it
    c.rect(0, 20, 212, 9, '0').rect(0, 21, 212, 7, 'f').rect(0, 21, 212, 1, 'b');
    const net = poly([[88, 20], [168, 20], [164, 44], [170, 62], [154, 74], [144, 60], [128, 68], [112, 54], [96, 58], [92, 40]]);
    c.fill({ ...net, has: (x, y) => net.has(x, y) && (((x + (y >> 2)) % 7) === 0 || y % 7 === 0) }, '6');
    stroke(c, [[88, 20], [92, 40], [96, 58], [112, 54], [128, 68], [144, 60], [154, 74], [170, 62], [164, 44], [168, 20]], 2, '7', '');
    // the chairs of the old stand
    for (const x of [32, 62]) edged(c, box(x, 96, 3, 28), '6');
    for (let k = 0; k < 3; k++) {
      const x = 30 - k * 5;
      const y = 92 - k * 12;
      if (k) for (const lx of [x + 2, x + 33]) edged(c, box(lx, y + 4, 3, 7), '6');
      edged(c, poly([[x + 34, y + 4], [x + 40, y + 4], [x + 50, y - 30], [x + 44, y - 30]]), 'p');
      edged(c, box(x, y, 38, 4), 'P');
    }
    // the plastic tree
    c.rect(318, 108, 5, 14, 'f').rect(308, 120, 25, 4, '0').rect(309, 120, 23, 3, 'r');
    for (const [y, w] of [[88, 24], [72, 19], [57, 13]] as const) edged(c, poly([[320, y - 18], [320 + w, y + 20], [320 - w, y + 20]]), 'h');
    for (const [y, w] of [[88, 24], [72, 19], [57, 13]] as const) c.fill(poly([[320, y - 16], [322, y + 18], [320 - w + 2, y + 18]]), 'G');
    for (const [x, y] of [[308, 100], [330, 88], [314, 72]] as const) c.rect(x, y, 4, 4, 'y').rect(x + 1, y, 1, 1, 'a');
    // the foam hands that nobody bought either
    c.art(238, 79, FOAM_HAND).art(274, 81, FOAM_HAND, { flip: true }).art(256, 75, FOAM_HAND);
    edged(c, poly([[240, 101], [290, 101], [287, 126], [243, 126]]), 'e');
    c.fill(poly([[240, 101], [246, 101], [248, 126], [243, 126]]), 'f').rect(260, 101, 9, 25, 'f');
    edged(c, poly([[240, 100], [232, 108], [237, 110], [246, 102]]), 'f');
    edged(c, poly([[290, 100], [298, 108], [293, 110], [284, 102]]), 'f');
    c.rect(240, 100, 51, 2, 'b');
    // his shadow, his support, his card
    c.fill(poly([[176, 124], [202, 124], [160, 144], [118, 144]]), '2');
    stroke(c, [[200, 84], [222, 124]], 3, 'f');
    const card = join(oval(188, 75, 21, 20), box(173, 88, 31, 35), oval(172, 92, 8, 9));
    edged(c, card, '8');
    c.tint({ ...card, has: (x, y) => card.has(x, y) && !card.has(x - 2, y) }, { 8: '6' });
    c.rect(168, 122, 62, 4, '0').rect(169, 123, 60, 2, 'b');
    // it was somebody's idea
    f.rect(173, 86, 1, 8, 'y').fill(oval(174, 100, 6, 6), '0').fill(oval(174, 100, 5, 5), 'r').rect(175, 97, 2, 2, '8').rect(173, 93, 3, 2, 'y');
    // the hatch we look out of
    f.fill(poly([[76, 134], [150, 134], [162, 144], [64, 144]]), '0');
    for (const x of [88, 132]) f.rect(x - 1, 108, 8, 36, '0').rect(x, 109, 6, 35, 'f').rect(x, 109, 2, 35, 'b');
    for (const y of [118, 133]) f.rect(94, y - 1, 38, 6, '0').rect(94, y, 38, 4, 'f').rect(94, y, 38, 1, 'b');
  }),
  people: [{ who: 'star', shirt: 'own', x: 188, footY: 122, action: 'mate_thumbs_up', frame: 3, view: 3, faceMood: 'joy', shadow: false }],
};

export const FLOP_PICTURES = {
  baggage_belt: BAGGAGE_BELT,
  hanging_piano: HANGING_PIANO,
  summer_sleigh: SUMMER_SLEIGH,
  field_yacht: FIELD_YACHT,
  stuck_snack: STUCK_SNACK,
  damp_rocket: DAMP_ROCKET,
  warmup_ducklings: WARMUP_DUCKLINGS,
  painted_around: PAINTED_AROUND,
  ball_orchard: BALL_ORCHARD,
  loft_cutout: LOFT_CUTOUT,
} as const satisfies Record<string, ChroniclePicture>;
