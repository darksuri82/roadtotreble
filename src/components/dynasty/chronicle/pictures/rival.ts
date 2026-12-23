import { HOUSE, bands, mesh, photoArt } from '../../../common/newsPhotos/photoKit';
import type { Motion, Paint } from '../../../common/newsPhotos/photoKit';
import type { PersonInPhoto } from '../../../common/newsPhotos/photoTypes';
import { box, join, oval, poly } from '../../../common/pixelEventScenes/pixelCanvas';
import type { PixelCanvas, Shape } from '../../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../../common/pixelEventScenes/sceneTypes';
import type { SceneArt } from '../../../common/pixelEventScenes/sceneTypes';
import type { ChroniclePicture } from '../pictureTypes';

type Coach = 'manager' | 'rival';
type Looks = 'left' | 'right';

/** a picture with one or two paints of its own next to the shared ones */
const paintedWith = (paints: Readonly<Record<string, string>>, paint: Paint, motion?: Motion): SceneArt => ({ ...photoArt(paint, motion), palette: { ...HOUSE, ...paints } });

/** the cloth of a coach's trousers, for the knees of one who sits */
const TROUSERS = '#1e2530';

/** a coach on a seat with his arms crossed, seen from the front, his head turned to one side */
function seated(who: Coach, x: number, seat: number, floor: number, looks: Looks): readonly PersonInPhoto[] {
  return [
    { who, x, footY: floor, shadow: false, within: [x - 12, seat + 4, 24, floor - seat - 3] },
    { who, x, footY: seat + 17, pose: 'arms_crossed_smug', shadow: false, within: [x - 18, seat - 15, 36, 15] },
    { who, x, footY: seat + 16, side: true, flip: looks === 'left', within: [x - 18, seat - 44, 36, 29] },
  ];
}

/** the thighs of a seated coach, coming towards us */
function knees(c: PixelCanvas, x: number, seat: number, ink: string): void {
  c.rect(x - 9, seat - 2, 18, 8, '0').rect(x - 8, seat - 2, 7, 7, ink).rect(x + 1, seat - 2, 7, 7, ink).rect(x - 7, seat - 1, 5, 1, '4').rect(x + 2, seat - 1, 5, 1, '4');
}

/** a coach at his window, arms crossed, who stares at somebody to one side */
function atWindow(who: Coach, x: number, sill: number, looks: Looks): readonly PersonInPhoto[] {
  return [
    { who, x, footY: sill + 17, pose: 'arms_crossed_smug', shadow: false, within: [x - 18, sill - 15, 36, 15] },
    { who, x, footY: sill + 16, side: true, glare: true, flip: looks === 'left', within: [x - 18, sill - 44, 36, 29] },
  ];
}

/** a flat shape with a one-dot edge around it */
function cut(c: PixelCanvas, shape: Shape, ink: string, edge = '0'): void {
  for (let y = shape.y0 - 1; y <= shape.y1 + 1; y++)
    for (let x = shape.x0 - 1; x <= shape.x1 + 1; x++)
      if (!shape.has(x, y) && (shape.has(x - 1, y) || shape.has(x + 1, y) || shape.has(x, y - 1) || shape.has(x, y + 1))) c.px(x, y, edge);
  c.fill(shape, ink);
}

const SPARROW = [
  '.....000...................',
  '....0eff00.................',
  '....0eefff0................',
  '....0eeeffff0..............',
  '.....0eeeffff0....0000.....',
  '.....0eeeeffff0.00eeee00...',
  '......0eeeeffff0eeeeeeee0..',
  '000....0eeeefff0eeee00ee000',
  '0eee000.0eeeefff0ee7007ybb0',
  '.0eeeef000eeefff07770000000',
  '..00eeefffeeefff777770.....',
  '....000fffffff777777770....',
  '.......000777777777770.....',
  '..........0077777770.......',
  '............0000000........',
  '.............b0..b0........',
];

/** a plump croissant with its horns down, `x` its middle */
function croissant(c: PixelCanvas, x: number, y: number): void {
  const [outer, inner] = [oval(x, y, 15, 9), oval(x, y + 8, 9, 8)];
  const crescent: Shape = { x0: x - 15, y0: y - 9, x1: x + 15, y1: y + 6, has: (px, py) => outer.has(px, py) && !inner.has(px, py) && py < y + 6 };
  cut(c, crescent, 'b');
  for (let yy = y - 9; yy < y + 6; yy++)
    for (let xx = x - 15; xx < x + 15; xx++) {
      if (!crescent.has(xx, yy)) continue;
      if (!crescent.has(xx, yy - 3) && crescent.has(xx, yy - 1)) c.px(xx, yy, 'y');
      if ([-10, -4, 4, 10].some((at) => Math.round(xx + 0.5 - x - at - ((yy - y + 4) * at) / 14) === 0)) c.px(xx, yy, 'e');
    }
}

/** a silver dome on its dish, `y` the cloth */
function cloche(c: PixelCanvas, x: number, y: number, r: number): void {
  const dome: Shape = { ...oval(x, y - 3, r, r), has: (px, py) => oval(x, y - 3, r, r).has(px, py) && py < y - 3 };
  cut(c, box(x - 1, y - r - 6, 3, 3), '7');
  cut(c, dome, '5');
  c.tint({ ...dome, has: (px, py) => dome.has(px, py) && oval(x - 3, y - 4, r - 4, r - 3).has(px, py) }, { 5: '6' }).rect(x - r + 6, y - r + 3, 3, 4, '8');
  c.rect(x - r - 4, y - 3, r * 2 + 8, 3, '0').rect(x - r - 3, y - 3, r * 2 + 6, 1, '7');
}

/** the last one at the breakfast buffet: both want it, the sparrow has it */
const LAST_CROISSANT: ChroniclePicture = {
  label: '하나 남은 빵을 참새가 물고 간 뷔페에서 마주 선 두 감독',
  art: paintedWith({ w: '#373130', z: '#3e3635' }, (c) => {
    c.rect(0, 0, 360, 108, 'w');
    for (let x = 0; x < 360; x += 24) c.rect(x, 0, 12, 108, 'z');
    c.rect(0, 80, 360, 30, 'e').rect(0, 78, 360, 3, 'f');
    for (let x = 6; x < 360; x += 44) c.frame(x, 86, 34, 17, 'd');
    c.rect(0, 108, 360, 36, 'c').rect(0, 108, 360, 2, 'd');
    c.fill(oval(180, 133, 92, 5), 'd').fill(oval(73, 132, 13, 2), 'd').fill(oval(287, 132, 13, 2), 'd');
    // the wide open window and nothing in it but sky
    c.rect(118, 4, 124, 70, '0').rect(120, 6, 120, 42, '4').rect(120, 48, 120, 24, '5');
    for (let x = 120; x < 240; x += 4) c.rect(x, 47, 2, 1, '5');
    c.rect(116, 72, 128, 5, '0').rect(117, 72, 126, 3, '6');
    // its two wings stand open into the room
    for (const x of [94, 242]) c.rect(x, 2, 24, 74, '0').rect(x + 2, 4, 20, 70, '5').rect(x + 5, 7, 14, 30, '3').rect(x + 5, 41, 14, 30, '3').fill(poly([[x + 5, 24], [x + 19, 12], [x + 19, 20], [x + 5, 32]]), '4');
    // an egg and a coffee on the wall
    c.rect(26, 20, 36, 28, '0').rect(28, 22, 32, 24, 'b').rect(31, 25, 26, 18, '4').fill(oval(44, 34, 9, 6), '8').fill(oval(45, 33, 4, 3), 'y');
    c.rect(298, 20, 36, 28, '0').rect(300, 22, 32, 24, 'b').rect(303, 25, 26, 18, '4').rect(309, 29, 10, 9, '7').rect(319, 31, 3, 1, '7').rect(321, 31, 1, 5, '7').rect(319, 35, 3, 1, '7').rect(307, 39, 16, 1, '7');
    // the bird is off with it
    croissant(c, 206, 34);
    c.art(188, 9, SPARROW);
    for (const [x, y] of [[194, 48], [198, 56], [186, 64], [190, 82], [181, 88]] as const) c.rect(x, y, 2, 2, 'y');
    // the table
    c.rect(98, 100, 164, 30, '0').rect(99, 101, 162, 28, '5').rect(99, 118, 162, 11, '4').rect(98, 99, 164, 3, '7');
    for (let x = 106; x < 258; x += 14) c.rect(x, 104, 2, 14, '4').rect(x, 118, 2, 11, '3');
    for (let x = 98; x < 262; x += 6) c.rect(x, 129, 3, 1, '4');
    // two domes, and between them the dish with nothing but crumbs
    cloche(c, 132, 99, 14);
    cloche(c, 228, 99, 14);
    c.rect(158, 95, 44, 4, '0').rect(159, 95, 42, 1, '8').rect(162, 97, 36, 1, '6').rect(174, 93, 2, 2, 'b').rect(183, 94, 2, 1, 'y').rect(168, 94, 2, 1, 'y');
  }),
  people: [
    { who: 'manager', x: 70, footY: 131, side: true, arm: 'point', glare: true },
    { who: 'rival', x: 290, footY: 131, side: true, arm: 'point', glare: true, flip: true },
  ],
};

const LIFT_DOG = [
  '............0000......',
  '...........0ffff00....',
  '..........0ffff7770...',
  '.00......0ddff777070..',
  '0770.....0ddf77777700.',
  '0770.....0ddf7777777d0',
  '.0770....0dd077777770.',
  '..0770....00rrr00000..',
  '...07700007777770.....',
  '...077777777777770....',
  '...0fff7777777770.....',
  '...0ffff777777770.....',
  '...0fff7777777770.....',
  '...0770770000770......',
  '...0770770..0770......',
  '...000.000..0000......',
];

/** the stand cut open like a doll's house: the lift hangs between two floors, and the repair man has his tea first */
const STUCK_LIFT: ChroniclePicture = {
  label: '층 사이에 멈춘 승강기에 강아지와 함께 갇힌 두 감독',
  art: photoArt((c, f) => {
    bands(c, 0, [['1', 60], ['2', 84]]);
    // two storeys on the left
    c.rect(0, 4, 190, 140, '0').rect(0, 10, 186, 58, '3').rect(0, 78, 186, 58, '2');
    c.rect(0, 4, 190, 6, '5').rect(0, 68, 190, 10, '5').rect(0, 71, 190, 7, '4').rect(0, 136, 360, 8, '4').rect(0, 134, 190, 3, '5');
    c.rect(0, 60, 186, 8, '2').rect(0, 126, 186, 8, '1');
    // his lamp
    c.fill(poly([[108, 28], [124, 28], [158, 68], [74, 68]]), '4').rect(115, 10, 2, 11, '0').rect(107, 20, 18, 6, '0').rect(109, 26, 14, 2, 'a');
    // the repair man on his box, a mug in his hand
    c.rect(82, 56, 26, 12, '0').rect(83, 57, 24, 10, 'r').rect(83, 57, 24, 2, 'c').rect(93, 59, 4, 3, 'y');
    c.rect(90, 24, 12, 12, '0').rect(89, 26, 14, 8, '0').rect(89, 23, 14, 4, 'b').rect(101, 26, 6, 2, 'b').rect(94, 36, 5, 2, '0').rect(87, 38, 16, 19, '0').rect(86, 40, 18, 16, '0');
    c.rect(88, 38, 14, 1, '6').rect(90, 50, 24, 7, '0').rect(90, 50, 24, 1, '6').rect(108, 56, 6, 12, '0').rect(108, 65, 10, 3, '0');
    c.rect(98, 42, 14, 5, '0').rect(98, 42, 12, 1, '6').rect(111, 39, 7, 8, '8').rect(118, 41, 2, 4, '8').rect(113, 33, 1, 4, '7').rect(115, 31, 1, 4, '7');
    // his ladder leans on the wall of the shaft, his spanner lies where he left it
    c.line(150, 67, 178, 14, 'b', 2).line(160, 67, 186, 18, 'b', 2);
    for (let i = 0; i < 5; i++) c.rect(154 + i * 5, 58 - i * 9, 8, 2, 'b');
    c.rect(132, 65, 12, 2, '7').rect(130, 63, 4, 2, '7').rect(130, 66, 4, 2, '7');
    // the shirts in the room below
    c.rect(0, 84, 186, 2, '5');
    for (let i = 0; i < 5; i++) {
      const x = 24 + i * 34;
      c.rect(x - 1, 85, 2, 5, '6');
      cut(c, join(box(x - 6, 90, 12, 27), poly([[x - 6, 90], [x - 12, 96], [x - 9, 102], [x - 4, 97]]), poly([[x + 6, 90], [x + 12, 96], [x + 9, 102], [x + 4, 97]])), 'P');
      c.rect(x - 2, 90, 4, 3, '0').rect(x - 6, 111, 12, 3, 'S');
    }
    // the shaft
    c.rect(190, 0, 92, 144, '0').rect(190, 0, 5, 144, '5').rect(277, 0, 5, 144, '5').rect(198, 0, 2, 144, '2').rect(272, 0, 2, 144, '2');
    c.rect(232, 0, 2, 42, '5').rect(238, 0, 2, 42, '5');
    // the cabin
    c.rect(202, 40, 68, 74, '0').rect(202, 40, 68, 3, '7').rect(204, 44, 64, 66, 'b').rect(204, 44, 64, 4, 'a').rect(204, 84, 64, 2, 'y').rect(204, 106, 64, 4, 'f').rect(202, 110, 68, 4, '7');
    // outside: a mast with its lamps on, the seats across the pitch, a goal
    c.rect(282, 0, 78, 136, '1').fill(oval(321, 26, 32, 20), '2').rect(319, 30, 4, 62, '0').rect(304, 16, 34, 19, '0');
    for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) c.rect(306 + i * 8, 18 + j * 8, 6, 6, 'a');
    c.rect(282, 84, 78, 26, '0').rect(282, 84, 78, 2, '5');
    for (let j = 0; j < 3; j++) for (let i = 0; i < 9; i++) c.rect(284 + i * 9 + j * 2, 89 + j * 7, 6, 4, 'P').rect(284 + i * 9 + j * 2, 92 + j * 7, 6, 1, 'p');
    c.rect(282, 110, 78, 34, 'g').rect(282, 118, 78, 9, 'h').rect(282, 136, 78, 8, 'h').rect(282, 110, 78, 1, '4');
    c.rect(300, 102, 42, 26, 'g');
    mesh(c, [[300, 104], [342, 104], [342, 128], [300, 128]], 6, '5');
    c.rect(298, 102, 46, 2, '8').rect(298, 102, 2, 27, '8').rect(342, 102, 2, 27, '8').rect(282, 128, 78, 1, '7');
    f.rect(228, 107, 20, 1, 'e').art(227, 92, LIFT_DOG);
  }),
  people: [
    { who: 'manager', x: 219, footY: 108, pose: 'arms_crossed_smug', expression: 'grim', shadow: false },
    { who: 'rival', x: 253, footY: 108, pose: 'arms_crossed_smug', expression: 'grim', shadow: false },
  ],
};

/** one chair of the lift: the hanger from the rope, the back rest, the seat. `x` its middle */
function chair(c: PixelCanvas, x: number, rope: number, seat: number): void {
  c.rect(x - 1, rope, 3, seat - rope - 34, '0').rect(x - 5, rope - 2, 11, 5, '0').rect(x - 4, rope - 1, 9, 2, '6');
  c.rect(x - 48, seat - 36, 96, 3, '0').rect(x - 48, seat - 36, 3, 42, '0').rect(x + 45, seat - 36, 3, 42, '0');
  c.rect(x - 45, seat - 25, 90, 7, 'f').rect(x - 45, seat - 14, 90, 7, 'f').rect(x - 45, seat - 25, 90, 1, 'b').rect(x - 45, seat - 14, 90, 1, 'b');
  c.rect(x - 49, seat, 98, 6, '0').rect(x - 48, seat + 1, 96, 3, 'f').rect(x - 48, seat, 96, 1, 'b');
}

/** high up on a ski lift that has stopped: one flask, two cups, and nobody asks */
const CHAIR_LIFT: ChroniclePicture = {
  label: '멈춘 스키 리프트에 나란히 앉아 딴 곳을 보는 두 감독',
  art: paintedWith({ w: TROUSERS }, (c, f) => {
    bands(c, 0, [['3', 32], ['4', 112]]);
    for (const [x, y, w] of [[96, 34, 34], [262, 14, 44]] as const) c.rect(x, y, w, 4, '5').rect(x + 8, y - 3, w - 18, 3, '5');
    // far peaks, the light on their left side
    for (const [x, y, w] of [[118, 62, 66], [28, 44, 82], [306, 34, 86]] as const) {
      c.fill(poly([[x - w, 124], [x, y], [x + w, 124]]), '5');
      c.fill(poly([[x, y], [x + w, 124], [x + w * 0.24, 124], [x + 5, y + 34], [x + 9, y + 20]]), '2');
      c.fill(poly([[x - 14, y + 13], [x, y], [x + 11, y + 10], [x + 4, y + 17], [x - 2, y + 12], [x - 7, y + 20]]), '7');
    }
    // the piste a long way below, with the shade of the lift on it
    c.fill(poly([[0, 112], [90, 118], [220, 128], [360, 110], [360, 144], [0, 144]]), '4').fill(poly([[0, 120], [90, 124], [220, 133], [360, 118], [360, 144], [0, 144]]), '3').fill(poly([[0, 112], [90, 118], [220, 128], [360, 110], [360, 113], [220, 131], [90, 121], [0, 115]]), '7');
    for (const [x, y] of [[68, 112], [76, 114], [128, 118], [136, 119], [262, 118], [270, 117], [288, 115]] as const) c.fill(poly([[x, y + 9], [x + 3, y], [x + 7, y + 9]]), '1').rect(x + 3, y + 9, 1, 2, '1');
    c.fill(oval(204, 138, 20, 2), '2');
    // the tops of the firs, and still below their shoes
    for (const [x, y] of [[-4, 102], [92, 130], [52, 122], [22, 112], [364, 98], [282, 130], [314, 120], [340, 108]] as const) for (const [dy, r] of [[0, 6], [9, 11], [20, 17], [32, 23]] as const) c.fill(poly([[x - r, y + dy + 12], [x, y + dy - 4], [x + r, y + dy + 12]]), '1').fill(poly([[x - r, y + dy + 12], [x - (r >> 1), y + dy + 3], [x - (r >> 2), y + dy + 6], [x - r + 3, y + dy + 12]]), '6');
    const rope = (x: number) => 20 - Math.round(x / 24);
    for (let x = 0; x < 360; x++) c.rect(x, rope(x), 1, 2, '0');
    chair(c, 24, rope(24), 92);
    chair(c, 192, rope(192), 85);
    chair(c, 360, rope(360), 78);
    // snow on the seats where nobody sits
    for (const [x, y] of [[-21, 92], [315, 78]] as const) c.rect(x, y - 3, 90, 3, '7').rect(x + 12, y - 4, 60, 1, '7').rect(x, y - 38, 90, 2, '7');
    knees(f, 162, 85, 'w');
    knees(f, 222, 85, 'w');
    // the flask and its two cups
    f.rect(187, 64, 10, 21, '0').rect(188, 69, 8, 15, 'r').rect(188, 65, 8, 3, '7').rect(189, 70, 2, 13, 'x').rect(178, 78, 7, 7, '0').rect(179, 78, 5, 6, '8').rect(199, 78, 7, 7, '0').rect(200, 78, 5, 6, '8');
  }),
  people: [...seated('manager', 162, 85, 102, 'left'), ...seated('rival', 222, 85, 102, 'right')],
};

/** a shirt lying in the drum, sleeves out */
function washShirt(c: PixelCanvas, x: number, y: number, main: string, trim: string): void {
  cut(c, join(poly([[x - 7, y - 6], [x + 6, y - 9], [x + 9, y + 5], [x - 3, y + 8]]), poly([[x - 7, y - 6], [x - 13, y + 2], [x - 9, y + 5], [x - 4, y]]), poly([[x + 6, y - 9], [x + 14, y - 5], [x + 12, y], [x + 7, y - 2]])), main);
  c.fill(poly([[x - 3, y + 5], [x + 8, y + 2], [x + 9, y + 5], [x - 2, y + 8]]), trim).rect(x - 1, y - 8, 4, 3, '0');
}
const SOCK = [
  '..0000000...',
  '..0QQQQQ0...',
  '..0TTTTT0...',
  '..0QQQQQ0...',
  '..0TTTTT0...',
  '..0QQQQQ0...',
  '..0QQQQQ0...',
  '.0QQQQQQQ00.',
  '.0QQQQQQQQQ0',
  '..0QQQQQQQQ0',
  '...00qqqqq0.',
  '.....00000..',
];

/** at the launderette at night: there is a sock of theirs in our wash */
const FOREIGN_SOCK: ChroniclePicture = {
  label: '우리 빨래에 섞인 양말 한 짝을 가리키는 상대 감독과 등을 돌린 감독',
  art: paintedWith({ w: '#23464c', z: '#1c393f' }, (c, f) => {
    c.rect(0, 0, 360, 104, 'w');
    for (let y = 12; y < 104; y += 12) c.rect(84, y, 276, 1, 'z');
    c.rect(84, 0, 276, 6, '0').rect(96, 3, 70, 3, 'a').rect(196, 3, 70, 3, 'a').rect(296, 3, 64, 3, 'a');
    c.rect(0, 104, 360, 40, '2');
    for (let i = 0; i < 12; i++) c.fill(poly([[i * 34 - 10, 104], [i * 34 + 7, 104], [i * 38 - 28, 144], [i * 38 - 48, 144]]), '3');
    // rain on the shop window, a lamp in the street
    c.rect(0, 0, 84, 104, '0').rect(0, 6, 78, 84, '1').rect(0, 60, 78, 30, '2');
    c.rect(38, 24, 3, 50, '0').fill(oval(39, 24, 15, 12), '2').rect(33, 20, 13, 6, '0').rect(34, 22, 11, 4, 'y').rect(34, 78, 11, 1, 'b').rect(36, 82, 7, 1, 'b');
    for (let i = 0; i < 34; i++) c.rect(scatter(i, 5, 76), 6 + scatter(i, 9, 74), 1, 6 + scatter(i, 2, 5), i % 3 ? '4' : '5');
    c.rect(0, 90, 84, 14, '4').rect(0, 90, 84, 2, '6');
    // the machines
    for (let i = 0; i < 5; i++) {
      const x = 94 + i * 54;
      c.rect(x, 14, 52, 92, '0').rect(x + 1, 15, 50, 88, '5').rect(x + 1, 15, 50, 2, '7').rect(x + 1, 30, 50, 1, '4').rect(x + 1, 94, 50, 9, '4');
      c.rect(x + 5, 20, 16, 6, '0').rect(x + 6, 21, i === 1 || i === 2 ? 11 : 3, 4, i === 1 || i === 2 ? 'y' : '4').fill(oval(x + 32, 23, 3.4, 3.4), '7').rect(x + 40, 19, 5, 8, '0').rect(x + 42, 20, 1, 5, '6');
      c.fill(oval(x + 26, 57, 24, 24), '0').fill(oval(x + 26, 57, 22, 22), '7').fill(oval(x + 26, 57, 18, 18), '0').fill(oval(x + 26, 57, 17, 17), i === 1 || i === 2 ? '4' : '1');
      if (i !== 1 && i !== 2) c.fill(poly([[x + 16, 66], [x + 32, 44], [x + 36, 46], [x + 20, 70]]), '2');
      else {
        c.tint({ ...oval(x + 26, 57, 17, 17), has: (px, py) => oval(x + 26, 57, 17, 17).has(px, py) && py > 62 + Math.round(Math.sin(px / 3)) }, { 4: '5' });
        for (const [dx, dy] of [[14, 62], [37, 63], [24, 70], [33, 69]] as const) c.rect(x + dx, dy, 2, 2, '8');
      }
    }
    washShirt(c, 171, 66, 'P', 'S');
    c.art(170, 42, SOCK);
    washShirt(c, 228, 56, 'Q', 'T');
    // the bench: they sit on it with their backs to us, the basket has the best place
    f.rect(100, 114, 212, 6, '0').rect(101, 114, 210, 3, 'b').rect(101, 117, 210, 2, 'f');
    for (const x of [108, 202, 298]) f.rect(x, 120, 5, 18, '0').rect(x + 1, 120, 2, 17, 'e');
    cut(f, oval(208, 97, 9, 7), '6');
    cut(f, oval(190, 97, 11, 6), '7');
    f.rect(174, 95, 52, 20, '0').rect(175, 96, 50, 3, 'y').rect(176, 99, 48, 15, 'b');
    for (let y = 101; y < 114; y += 4) for (let x = 177 + (y % 8 ? 0 : 5); x < 222; x += 10) f.rect(x, y, 5, 2, 'f');
    // a towel hangs over its rim
    f.rect(183, 94, 14, 13, '0').rect(184, 92, 12, 14, '7').rect(184, 102, 12, 2, '5');
  }),
  people: [
    { who: 'manager', x: 136, footY: 133, facing: 'back', shadow: false },
    { who: 'rival', x: 266, footY: 133, side: true, flip: true, arm: 'point' },
  ],
};

/** a round door in the rain: neither lets the other go out first, and one shopper has sat down */
const REVOLVING_DOOR: ChroniclePicture = {
  label: '회전문 안에서 끝없이 돌고 있는 두 감독과 상자 위에 앉은 손님',
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 108, '2');
    for (let y = 0; y < 108; y += 12) { c.rect(0, y, 360, 1, '1'); for (let x = (y / 12) % 2 ? 0 : 20; x < 360; x += 40) c.rect(x, y, 1, 12, '1'); }
    // the shop windows on both sides
    for (const [x, w] of [[8, 76], [260, 94]] as const) c.rect(x, 24, w, 82, '0').rect(x + 2, 26, w - 4, 78, 'f').rect(x + 2, 26, w - 4, 3, 'a').rect(x + 2, 90, w - 4, 14, 'e');
    for (const [x, y, ink] of [[24, 56, 'r'], [47, 46, '4'], [70, 56, 'v']] as const) c.rect(x - 1, y + 4, 3, 90 - y, '0').rect(x - 6, 93, 13, 3, '0').rect(x - 9, y, 19, 5, '0').rect(x - 8, y + 1, 17, 2, ink).rect(x - 5, y - 7, 11, 8, '0').rect(x - 4, y - 6, 9, 6, ink).rect(x - 4, y - 2, 9, 2, '7');
    // the pavement holds the light of the shop
    c.rect(0, 108, 360, 36, '1').rect(0, 106, 360, 3, '3').rect(0, 134, 360, 10, '0').rect(0, 133, 360, 2, '4');
    c.fill(poly([[98, 108], [238, 108], [262, 133], [74, 133]]), 'f').fill(oval(168, 112, 66, 7), 'b');
    for (const [x, y, w] of [[92, 121, 44], [150, 124, 56], [214, 120, 30], [104, 128, 30], [180, 129, 44]] as const) c.rect(x, y, w, 2, 'b');
    c.fill(poly([[262, 109], [352, 109], [360, 124], [256, 124]]), 'e').fill(poly([[10, 109], [82, 109], [88, 124], [2, 124]]), 'e');
    for (const [x, y, w] of [[24, 114, 30], [40, 119, 22], [268, 113, 16], [330, 115, 22]] as const) c.rect(x, y, w, 2, 'b');
    // the drum of the door
    c.fill(oval(168, 111, 75, 9), '0').fill(oval(168, 110, 73, 8), '5').fill(oval(168, 109, 70, 7), 'e');
    c.rect(98, 24, 140, 86, '0').rect(101, 24, 134, 85, 'b').rect(101, 92, 134, 17, 'f');
    for (const x of [134, 202]) c.fill(oval(x, 44, 26, 22), 'y').rect(x - 1, 24, 2, 14, 'f').fill(poly([[x - 9, 46], [x - 5, 37], [x + 5, 37], [x + 9, 46]]), 'c').rect(x - 6, 46, 12, 3, 'a');
    c.rect(101, 62, 14, 47, 'e').rect(221, 62, 14, 47, 'e').rect(101, 62, 14, 2, 'f').rect(221, 62, 14, 2, 'f');
    c.rect(94, 10, 148, 16, '0').rect(96, 12, 144, 12, 'c').rect(96, 12, 144, 2, 'r');
    for (let x = 102; x < 238; x += 11) c.rect(x, 17, 4, 4, 'a');
    // how fast they go
    for (const x of [120, 173]) c.rect(x + 2, 95, 7, 1, 'y').rect(x, 100, 8, 1, 'y').rect(x + 2, 105, 6, 1, 'y');
    // the leaves of the door with their brass bars
    c.rect(116, 26, 3, 84, '0').rect(217, 26, 3, 84, '0');
    f.rect(165, 26, 7, 91, '0').rect(167, 26, 2, 90, 'b');
    f.rect(98, 26, 3, 84, '0').rect(235, 26, 3, 84, '0');
    f.rect(154, 86, 12, 4, '0').rect(154, 87, 12, 2, 'y').rect(205, 86, 12, 4, '0').rect(205, 87, 12, 2, 'y');
    // boxes, and one who waits on them
    f.rect(276, 116, 54, 20, '0').rect(277, 117, 52, 18, 'r').rect(300, 117, 6, 18, '7').rect(292, 98, 34, 18, '0').rect(293, 99, 32, 16, '4').rect(293, 105, 32, 4, 'y');
    f.rect(332, 122, 20, 14, '0').rect(333, 123, 18, 12, 'v').rect(340, 123, 4, 12, 'a').rect(337, 118, 5, 4, 'a').rect(343, 118, 5, 4, 'a');
    const waits = join(box(303, 62, 13, 11), box(302, 64, 15, 7), box(307, 72, 6, 4), poly([[303, 75], [317, 75], [321, 99], [301, 99]]), box(287, 91, 28, 8), box(287, 91, 7, 26), box(281, 113, 13, 4), poly([[304, 76], [310, 80], [297, 92], [290, 92]]), poly([[290, 92], [296, 92], [304, 74], [300, 70]]));
    f.fill(waits, '0').rect(299, 60, 21, 3, '0').rect(303, 54, 13, 7, '0').rect(303, 58, 13, 2, 'r');
    // the light of the door on his front
    for (let y = 62; y < 113; y++) for (let x = 281; x < 312; x++) if (waits.has(x, y) && !waits.has(x - 1, y) && (y < 72 || y > 90)) f.px(x, y, 'x');
    // rain along the dark wall
    for (let i = 0; i < 90; i++) c.tint(box(scatter(i, 21, 360), scatter(i, 23, 100), 1, 7), { 1: '4', 2: '4' });
  }),
  people: [
    { who: 'manager', x: 143, footY: 110, side: true, step: 1, glare: true },
    { who: 'rival', x: 191, footY: 110, side: true, step: 3, glare: true },
  ],
};

/** a fish that swims to the left */
const FISH = [
  '......0000....',
  '....00JJJJ0...',
  '..00IIIIIII0.0',
  '.0II0IIJJIII0J',
  '0III0IIJJIIIJJ',
  '0IIIIIIJJIIIJJ',
  '.00IIIIJJIII0J',
  '...00IIIIII0.0',
  '.....000000...',
];

/** ten chairs at the dentist's, and as far apart as it goes; the fish do the same */
const DENTIST_FISH: ChroniclePicture = {
  label: '대기실 양 끝에 떨어져 앉은 두 감독과 어항 속에서 등을 돌린 물고기 두 마리',
  art: paintedWith({ w: '#304b46', z: '#263c39', k: TROUSERS }, (c, f) => {
    c.rect(0, 0, 360, 108, 'w').rect(0, 74, 360, 34, 'z').rect(0, 73, 360, 2, '5').rect(0, 0, 360, 5, '4');
    c.rect(0, 108, 360, 36, '2').rect(0, 106, 360, 3, '1').rect(0, 126, 360, 1, '3');
    for (let x = 18; x < 360; x += 54) c.rect(x, 109, 1, 17, '3').rect(x + 27, 127, 1, 17, '3');
    c.fill(oval(24, 117, 16, 2), '1').fill(oval(336, 117, 16, 2), '1');
    // the sign on the wall
    c.rect(156, 8, 48, 38, '0').rect(158, 10, 44, 34, '4');
    cut(c, join(oval(173, 22, 8, 7), oval(187, 22, 8, 7), box(168, 20, 24, 10), poly([[166, 26], [177, 28], [173, 41], [169, 38]]), poly([[183, 28], [194, 26], [191, 38], [187, 41]])), '8');
    c.rect(171, 18, 3, 5, '7').rect(178, 17, 4, 2, '7');
    // what is good for them, and what they had instead of breakfast
    c.rect(66, 18, 50, 24, '0').rect(68, 20, 46, 20, '4').rect(73, 29, 36, 4, 'r').rect(74, 24, 14, 5, '8').rect(77, 24, 1, 5, '6').rect(80, 24, 1, 5, '6').rect(83, 24, 1, 5, '6');
    c.rect(244, 18, 50, 24, '0').rect(246, 20, 46, 20, '4').fill(join(oval(266, 31, 5, 6), oval(271, 31, 5, 6)), 'r').rect(268, 22, 2, 5, 'e').rect(270, 22, 5, 2, 'H').rect(264, 28, 2, 3, 'x');
    // the chairs
    for (let i = 0; i < 10; i++) {
      const x = i < 5 ? 12 + i * 28 : 212 + (i - 5) * 28;
      c.rect(x + 1, 78, 22, 18, '0').rect(x + 2, 79, 20, 15, 'x').rect(x + 2, 79, 20, 2, 'b').rect(x, 96, 24, 5, '0').rect(x + 1, 97, 22, 2, 'x').rect(x + 3, 101, 2, 15, '0').rect(x + 19, 101, 2, 15, '0');
    }
    // the tank on its cupboard, each fish in the corner that is further away
    c.rect(153, 98, 54, 20, '0').rect(154, 99, 52, 17, 'f').rect(154, 99, 52, 2, 'b').rect(179, 101, 2, 15, 'e').rect(174, 107, 3, 3, 'y').rect(183, 107, 3, 3, 'y');
    c.rect(148, 56, 64, 42, '0').rect(150, 58, 60, 38, '6').rect(152, 62, 56, 34, '5').rect(152, 62, 56, 2, '7').rect(148, 54, 64, 5, '0').rect(149, 55, 62, 2, 'a').rect(152, 91, 56, 5, 'y').rect(152, 94, 56, 2, 'b');
    for (const [x, h] of [[174, 18], [178, 24], [183, 14], [186, 20]] as const) for (let y = 0; y < h; y += 3) c.rect(x + ((y / 3) % 2), 88 - y, 2, 3, 'H');
    c.rect(163, 88, 3, 3, '7').rect(192, 89, 4, 2, 'x');
    c.art(154, 78, FISH, { inks: { I: 'P', J: 'S' } }).art(194, 78, FISH, { flip: true, inks: { I: 'Q', J: 'T' } });
    knees(f, 24, 97, 'k');
    knees(f, 336, 97, 'k');
  }, [['hero-pixel-twinkle-slow', (c) => c.rect(157, 72, 2, 2, '8').rect(159, 67, 2, 2, '8').rect(202, 73, 2, 2, '8').rect(200, 68, 2, 2, '8')]]),
  people: [...seated('manager', 24, 97, 115, 'left'), ...seated('rival', 336, 97, 115, 'right')],
};
const REINDEER = [
  '..........1..1..1..',
  '..........1..1..1..',
  '...........11111...',
  '.............1.....',
  '...........1111....',
  '..........11.111...',
  '..........1111111..',
  '.1........11...11..',
  '..111111111........',
  '..111111111........',
  '..111111111........',
  '..11.....11........',
  '..1.1....1.1.......',
  '..1.1....1.1.......',
  '..1.1....1.1.......',
];

/** every bulb on the double house: strings of them along the roof, the windows and the doors, the right half a mirror of the left */
const BULBS: readonly (readonly [x: number, y: number, ink: string])[] = ([[(x: number) => x, 'P+Sa'], [(x: number) => 358 - x, 'QRTa']] as const).flatMap(([at, inks]) => {
  const strings: [number, number, number, number, number][] = [
    [44, 52, 176, 52, 6], [46, 43, 78, 13, 6], [86, 15, 162, 15, 6], [58, 42, 104, 42, 6], [66, 33, 104, 33, 6], [76, 24, 104, 24, 6], [152, 42, 172, 42, 6], [158, 33, 172, 33, 6],
    [70, 58, 70, 97, 6], [124, 58, 124, 97, 6],
    [140, 70, 162, 70, 5], [140, 75, 140, 100, 5], [162, 75, 162, 100, 5],
  ];
  return strings.flatMap(([ax, ay, bx, by, gap]) => {
    const n = Math.round(Math.hypot(bx - ax, by - ay) / gap);
    return Array.from({ length: n + 1 }, (_, i) => [at(Math.round(ax + ((bx - ax) * i) / n)), Math.round(ay + ((by - ay) * i) / n), inks[i % 4]] as const);
  });
});

/** two halves of one house, far too many bulbs, and one socket for them all */
const LIGHT_CONTEST: ChroniclePicture = {
  label: '장식 불빛으로 겨루며 각자 창문에서 서로를 노려보는 두 감독과 마당에 하나뿐인 콘센트',
  art: paintedWith({ w: '#7d6c56', z: '#5f5852' }, (c, f) => {
    bands(c, 0, [['0', 36], ['1', 32], ['u', 38]]);
    for (const [x, h] of [[14, 62], [38, 40], [334, 46], [356, 70]] as const) for (let i = 0; i < 3; i++) { const [y, r] = [104 - h + (i * h) / 4, 9 + i * 5]; c.fill(poly([[x - r, y + h / 2.4], [x, y], [x + r, y + h / 2.4]]), '1').fill(poly([[x - 4 - i, y + 9 + i], [x, y], [x + 4 + i, y + 9 + i]]), '4'); }
    for (let i = 0; i < 40; i++) c.rect(scatter(i, 7, 360), scatter(i, 12, 100), i % 4 ? 1 : 2, i % 4 ? 1 : 2, i % 3 ? '5' : '7');
    c.rect(0, 102, 360, 42, '4').rect(0, 102, 360, 2, '5').fill(poly([[0, 133], [90, 129], [180, 135], [270, 130], [360, 133], [360, 144], [0, 144]]), '5');
    // the house: one roof, one wall, one chimney
    c.fill(poly([[38, 50], [78, 9], [282, 9], [322, 50]]), '0').fill(poly([[43, 48], [80, 11], [280, 11], [317, 48]]), '2').rect(78, 7, 204, 5, '7').rect(80, 11, 200, 1, '5');
    c.rect(52, 49, 256, 57, '0').rect(54, 49, 125, 55, 'c').rect(181, 49, 125, 55, '3').rect(38, 47, 284, 4, '7').rect(38, 50, 284, 1, '5');
    c.rect(168, 1, 24, 14, '0').rect(170, 3, 20, 11, '3').rect(166, 0, 28, 3, '7');
    // the light of the two rooms on the snow
    for (const x of [98, 262]) c.fill(oval(x, 111, 38, 6), 'z').fill(oval(x, 110, 28, 4), 'w');
    c.rect(52, 104, 256, 2, '0');
    for (const [x, cloth, fold] of [[98, 'x', 'c'], [262, '5', '3']] as const) {
      c.rect(x - 25, 57, 50, 46, '0').rect(x - 23, 59, 46, 42, 'y');
      for (const at of [x - 23, x + 17]) c.rect(at, 59, 6, 42, cloth).rect(at + 1, 61, 1, 40, fold).rect(at + 4, 61, 1, 40, fold);
      c.rect(x - 23, 59, 46, 3, cloth).rect(x - 23, 61, 46, 1, fold);
    }
    for (const x of [142, 200]) c.rect(x, 72, 18, 34, '0').rect(x + 2, 74, 14, 32, 'f').rect(x + 5, 78, 8, 8, 'a').rect(x + 12, 91, 2, 2, 'y');
    // the sills are in front of them, with snow on
    for (const x of [98, 262]) f.rect(x - 27, 101, 54, 4, '0').rect(x - 27, 100, 54, 3, '7');
    // the bulbs
    BULBS.forEach(([x, y, ink]) => c.rect(x, y, 2, 2, ink));
    // two reindeer, nose to nose
    REINDEER.forEach((row, j) => [...row].forEach((on, i) => { if (on === '1') { for (const x of [108 + i * 2, 250 - i * 2]) c.rect(x, 16 + j * 2, 2, 2, j < 3 || j === 8 ? 'a' : 'y'); } }));
    c.rect(141, 27, 4, 4, 'r').art(213, 24, ['..0000..', '.087780.', '08800880', '08000080', '07800870', '07777770', '.077770.', '..0000..']);
    // down the wall, through the snow and into the same box
    for (const [side, ink] of [[1, 'P'], [-1, 'Q']] as const) {
      const at = (x: number) => (side > 0 ? x : 358 - x);
      c.rect(at(58) - 1, 54, 4, 52, '0').rect(at(58), 54, 2, 53, ink);
      for (let i = 0; i <= 104; i++) {
        const y = Math.round(123 - 17 * Math.max(0, 1 - i / 32) ** 2 + Math.sin(i / 11) * 4 * Math.min(1, (104 - i) / 30));
        c.rect(at(58 + i), y - 1, 2, 4, '0').rect(at(58 + i), y, 2, 2, ink);
      }
      cut(c, box(at(159) - 3, 120, 8, 8), ink);
    }
    c.fill(oval(180, 139, 26, 3), '3');
    cut(c, box(177, 134, 6, 5), 'e');
    cut(c, box(167, 111, 26, 24), '5');
    c.rect(170, 116, 20, 16, '1').fill(poly([[182, 117], [174, 125], [179, 125], [177, 131], [186, 122], [181, 122], [185, 117]]), 'y');
    c.rect(165, 108, 30, 5, '0').rect(166, 107, 28, 5, '8').rect(166, 111, 28, 1, '7');
  }, [
    ['hero-pixel-twinkle', (c) => BULBS.forEach(([x, y], i) => { if (i % 9 === 0) c.rect(x, y, 2, 2, '8'); })],
    ['hero-pixel-twinkle-delayed', (c) => BULBS.forEach(([x, y], i) => { if (i % 9 === 4) c.rect(x, y, 2, 2, 'a'); })],
    // it hums under the load
    ['hero-pixel-twinkle-delayed', (c) => { for (const [x, y] of [[159, 112], [199, 114], [196, 103], [161, 104]] as const) c.rect(x, y, 2, 2, 'y'); }],
  ]),
  people: [...atWindow('manager', 98, 100, 'right'), ...atWindow('rival', 262, 100, 'left')],
};

/** a picket fence that runs towards us between two gardens */
function pickets(c: PixelCanvas): void {
  const list = [[162, 107, 12, 3], [168, 110, 15, 3], [175, 114, 19, 4], [184, 120, 24, 4], [194, 128, 32, 5], [206, 140, 43, 7]] as const;
  for (const [ay, by, ink] of [[97, 103, '5'], [102, 122, '5']] as const) c.fill(poly([[162, ay - 1], [212, by - 1], [212, by + 5], [162, ay + 3]]), '0').fill(poly([[162, ay], [212, by], [212, by + 4], [162, ay + 2]]), ink);
  for (const [x, foot, h, w] of list) { cut(c, join(box(x, foot - h, w, h), box(x + (w >> 1) - 1, foot - h - 2, Math.max(1, w - 2), 2)), '6'); c.rect(x, foot - h, 1, h, '8'); }
}

/** steps for a small man and a big tree, `x` the middle of the top board */
function steps(c: PixelCanvas, x: number, top: number, foot: number): void {
  c.line(x - 9, top, x - 17, foot, '0', 4).line(x + 8, top, x + 14, foot, '0', 4).line(x - 8, top, x - 16, foot - 1, 'b', 2).line(x + 9, top, x + 15, foot - 1, 'f', 2);
  for (const y of [top + 9, top + 18]) c.rect(x - 14 - (y - top) / 9, y, 24 + (y - top) / 3, 3, '0').rect(x - 13 - (y - top) / 9, y, 22 + (y - top) / 3, 1, 'b');
  c.rect(x - 13, top - 1, 27, 5, '0').rect(x - 12, top, 25, 2, 'b');
}

/** garden shears, wide open, from the hand at `x`, `y` */
function shears(c: PixelCanvas, x: number, y: number, dir: 1 | -1): void {
  const p = (dx: number, dy: number) => [x + dx * dir, y + dy] as const;
  cut(c, poly([p(7, -1), p(22, -9), p(24, -7), p(10, 3)]), '7');
  cut(c, poly([p(7, 1), p(24, 5), p(24, 8), p(9, 4)]), '6');
  cut(c, poly([p(-2, 2), p(9, -1), p(10, 2), p(-1, 6)]), 'r');
  cut(c, poly([p(-1, -4), p(1, -5), p(11, 0), p(9, 3)]), 'r');
  c.rect(x + 8 * dir, y, 2, 2, '0');
}

/** two footballs cut from box trees; the spirit level says neither is ahead */
const HEDGE_CONTEST: ChroniclePicture = {
  label: '울타리를 사이에 두고 축구공 모양 나무를 다듬는 두 감독과 수평을 가리키는 수평자',
  when: (s) => !s.edge,
  art: paintedWith({ w: '#2d673e', z: '#215031' }, (c, f) => {
    bands(c, 0, [['4', 86], ['5', 18]]);
    for (const [x, y, w] of [[18, 26, 40], [306, 18, 40], [148, 44, 30]] as const) c.rect(x, y, w, 4, '5').rect(x + 8, y - 3, w - 20, 3, '5');
    // roofs behind the back hedge
    for (const [x, w, ink] of [[4, 56, 'c'], [152, 54, '3'], [300, 60, 'c']] as const) c.rect(x + 4, 74, w - 8, 30, '2').fill(poly([[x - 2, 76], [x + 12, 58], [x + w - 12, 58], [x + w + 2, 76]]), ink).rect(x + w - 20, 50, 7, 12, ink).rect(x + 14, 81, 8, 8, '0').rect(x + w - 22, 81, 8, 8, '0');
    c.rect(0, 92, 360, 14, 'g').rect(0, 91, 360, 2, 'h');
    c.rect(0, 105, 360, 39, 'G');
    for (let x = 0; x < 360; x += 48) c.fill(poly([[x + (180 - x) * 0.12, 105], [x + 24 + (156 - x) * 0.12, 105], [x + 24, 144], [x, 144]]), 'H');
    // the two balls on their plinths
    for (const x of [112, 248]) {
      c.fill(oval(x + 12, 128, 38, 4), 'h');
      c.rect(x - 23, 94, 46, 34, '0').rect(x - 22, 95, 44, 32, 'z').rect(x - 22, 95, 44, 3, 'w').rect(x + 12, 98, 10, 29, 'h');
      cut(c, oval(x, 62, 33, 33), 'w');
      c.tint({ ...oval(x, 62, 33, 33), has: (px, py) => oval(x, 62, 33, 33).has(px, py) && !oval(x - 7, 55, 34, 34).has(px, py) }, { w: 'z' });
      const patch = (cx: number, cy: number, r: number, squeeze: number, turn: number) => c.tint({ ...oval(x, 62, 33, 33), has: (px, py) => oval(x, 62, 32, 32).has(px, py) && poly([0, 1, 2, 3, 4].map((i) => [cx + Math.sin(turn + (i * Math.PI * 2) / 5) * r * squeeze, cy - Math.cos(turn + (i * Math.PI * 2) / 5) * r] as const)).has(px, py) }, { w: 'g', z: 'g' });
      patch(x, 62, 11, 1, 0);
      for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5; const [ex, ey] = [Math.sin(a), -Math.cos(a)]; c.line(Math.round(x + ex * 11), Math.round(62 + ey * 11), Math.round(x + ex * 22), Math.round(62 + ey * 22), 'g', 2); patch(x + ex * 30, 62 + ey * 30, 10, 1, a + Math.PI); }
    }
    // one level for both
    c.rect(84, 20, 192, 9, '0').rect(85, 21, 190, 7, 'y').rect(85, 26, 190, 2, 'b').rect(166, 20, 28, 9, '0').rect(168, 22, 24, 5, 'H').rect(176, 22, 8, 4, '8').rect(173, 22, 1, 5, '0').rect(186, 22, 1, 5, '0');
    pickets(f);
    steps(c, 40, 108, 135);
    steps(c, 320, 108, 135);
    shears(f, 68, 71, 1);
    shears(f, 292, 71, -1);
    for (const [x, y] of [[84, 88], [78, 100], [70, 118], [86, 130], [94, 133], [270, 92], [284, 108], [276, 130], [290, 133], [262, 134]] as const) f.rect(x, y, 3, 2, 'w');
  }),
  people: [
    { who: 'manager', x: 40, footY: 108, side: true, arm: 'point', glare: true },
    { who: 'rival', x: 320, footY: 108, side: true, arm: 'point', glare: true, flip: true },
  ],
};

const CRAB = [
  '.00.00.........00.00.',
  '0rr0rr0.......0rr0rr0',
  '0rrrrr0.00.00.0rrrrr0',
  '.0rrr0.0880880.0rrr0.',
  '..0r0..0800800..0r0..',
  '..0rr000r000r000rr0..',
  '...0rrrxxrrrrrrrr0...',
  '....0rxxrrrrrrrr0....',
  '...00rrrrrrrrrrr00...',
  '..0r00ccccccccc00r0..',
  '..0.0r000000000r0.0..',
  '.....0.........0.....',
];

/** our castle has four towers, the tide has come for it, and a crab has moved in */
const RISING_TIDE: ChroniclePicture = {
  label: '큰 모래성 뒤에서 뿌듯해하는 감독과 다가오는 파도, 깃발을 차지한 게',
  when: (s) => s.edge === 'ours',
  art: paintedWith({ w: '#574029', z: '#3f2f22' }, (c, f) => {
    bands(c, 0, [['u', 33], ['v', 11], ['x', 10]]);
    c.fill(oval(330, 43, 11, 11), 'a');
    // dunes and a row of bathing huts, dark against the evening
    for (let i = 0; i < 9; i++) c.fill(oval(i * 46, 58, 36, 7 + scatter(i, 5, 8)), 'e');
    for (const [x, ink] of [[182, 'c'], [200, '3'], [218, 'c']] as const) c.rect(x, 36, 14, 18, '0').rect(x + 1, 37, 12, 16, ink).fill(poly([[x - 2, 37], [x + 7, 28], [x + 16, 37]]), '0').rect(x + 5, 43, 5, 11, '0');
    c.rect(0, 53, 360, 66, 'w').rect(0, 53, 360, 2, 'f').rect(0, 100, 360, 44, 'z');
    // long shadows, away from the sun
    c.fill(poly([[276, 97], [290, 97], [262, 103], [214, 106], [216, 101]]), 'e').fill(poly([[60, 90], [60, 108], [0, 106], [0, 90], [18, 90], [18, 84], [36, 84], [36, 90]]), 'e').fill(poly([[240, 104], [240, 112], [206, 112], [206, 106]]), 'e');
    // the sea is back, one tongue of it is in our moat already
    c.fill(poly([[0, 118], [44, 110], [120, 106], [186, 112], [214, 121], [286, 118], [360, 123], [360, 144], [0, 144]]), '8').fill(poly([[0, 121], [46, 113], [120, 109], [182, 115], [212, 124], [286, 121], [360, 126], [360, 144], [0, 144]]), '4').fill(poly([[0, 129], [46, 124], [120, 126], [182, 128], [212, 132], [286, 129], [360, 134], [360, 144], [0, 144]]), '3').rect(0, 140, 360, 4, '2');
    for (const [x, y, w] of [[14, 132, 30], [84, 130, 26], [150, 134, 34], [236, 133, 30]] as const) c.rect(x, y, w, 1, '6');
    for (const [x, y, w] of [[304, 130, 50], [314, 134, 34], [322, 138, 22]] as const) c.rect(x, y, w, 2, 'x');
    // our castle, and the moat he has dug
    f.fill(oval(114, 105, 66, 9), 'e').fill(oval(114, 105, 63, 7), '5').rect(56, 109, 116, 1, '7');
    const tower = (x: number, y: number, w: number, foot: number) => {
      f.rect(x, y, w, foot - y, '0').rect(x + 1, y, w - 2, foot - y - 1, 'f').rect(x + 1, y, 4, foot - y - 1, 'e').rect(x + w - 4, y, 3, foot - y - 1, 'b');
      f.rect(x - 2, y - 5, w + 4, 6, '0').rect(x - 1, y - 4, w + 2, 4, 'f').rect(x + w - 2, y - 4, 3, 4, 'b').rect(x + (w >> 1) - 1, y + 9, 3, 7, '0');
      for (let i = x - 2; i <= x + w - 3; i += (w - 1) / 2) f.rect(Math.round(i), y - 8, 5, 4, '0').rect(Math.round(i) + 1, y - 7, 3, 4, i > x + w - 5 ? 'b' : 'f');
    };
    tower(83, 76, 13, 104);
    tower(132, 76, 13, 104);
    f.rect(78, 86, 72, 21, '0').rect(79, 87, 70, 19, 'f').rect(79, 87, 70, 1, 'b').rect(79, 101, 70, 5, 'e');
    for (let x = 97; x < 128; x += 9) f.rect(x, 82, 6, 5, '0').rect(x + 1, 83, 4, 5, 'f');
    f.fill(join(oval(114, 98, 7, 8), box(107, 98, 14, 9)), '0');
    tower(60, 66, 20, 109);
    tower(148, 66, 20, 109);
    // the new lord of the castle has the flag
    f.art(59, 46, CRAB).rect(61, 24, 2, 23, '0').rect(63, 24, 17, 11, '0').rect(63, 25, 16, 9, 'P').rect(63, 28, 16, 3, 'S');
    // theirs: one bucketful and the bucket
    f.fill(poly([[234, 112], [239, 93], [259, 93], [264, 112]]), '0').fill(poly([[236, 111], [240, 94], [258, 94], [262, 111]]), 'f').fill(poly([[236, 111], [240, 94], [244, 94], [241, 111]]), 'e').fill(poly([[258, 111], [255, 94], [258, 94], [262, 111]]), 'b');
    f.fill(poly([[302, 96], [322, 96], [319, 112], [305, 112]]), '0').fill(poly([[303, 97], [321, 97], [318, 111], [306, 111]]), 'Q').fill(poly([[303, 97], [307, 97], [309, 111], [306, 111]]), 'q').rect(302, 95, 20, 3, '0').rect(303, 96, 18, 1, 'T').line(303, 95, 308, 90, '6').line(320, 95, 315, 90, '6').rect(308, 89, 8, 1, '6');
  }),
  people: [
    { who: 'manager', x: 114, footY: 96, pose: 'arms_crossed_smug', expression: 'cool_shades', shadow: false },
    { who: 'rival', x: 282, footY: 100, side: true, flip: true },
  ],
};

const SPROUT = ['HH....HH.', '.HHH.HHH.', '..HHHHH..', '...hHh...', '....H....', '....H....', '....h....'];

/** a neighbour with a pumpkin like a sun; ours is small, but it has a scarf */
const PUMPKIN_FENCE: ChroniclePicture = {
  label: '커다란 호박을 자랑하는 옆 밭의 상대 감독과 목도리를 두른 우리 작은 호박',
  when: (s) => s.edge === 'theirs',
  art: paintedWith({ w: '#8f4a2c', z: '#6e3524' }, (c, f) => {
    bands(c, 0, [['3', 34], ['4', 26], ['x', 20]]);
    c.fill(oval(226, 62, 55, 55), 'y').fill(oval(226, 62, 51, 51), 'a');
    for (let i = 0; i < 12; i++) c.fill(oval(i * 34, 80, 24, 9 + scatter(i, 6, 8)), 'g');
    c.rect(0, 78, 360, 28, 'g').rect(0, 90, 360, 16, 'h');
    // the pumpkin, dark against the sun
    for (const [dx, rx, ry, ink] of [[-29, 19, 29, 'z'], [29, 19, 29, 'z'], [-15, 19, 33, 'w'], [15, 19, 33, 'w'], [0, 13, 35, 'x']] as const) cut(c, oval(226 + dx, 102 - ry, rx, ry), ink);
    cut(c, poly([[220, 34], [231, 34], [237, 18], [228, 15], [226, 24]]), 'G');
    cut(c, poly([[233, 30], [240, 24], [256, 26], [260, 33], [248, 38], [238, 36]]), 'G');
    // our bed, all in its shadow
    c.rect(0, 104, 360, 40, 'f');
    for (let y = 109; y < 144; y += 9) c.rect(0, y, 360, 3, 'e');
    c.tint(join(poly([[182, 104], [272, 104], [284, 144], [60, 144], [70, 122]]), oval(150, 126, 112, 20)), { f: 'e', e: 'd' });
    for (const [x, y] of [[18, 116], [36, 126], [14, 136], [306, 118], [330, 128], [312, 138], [348, 114], [200, 134], [226, 122], [60, 139], [252, 137], [178, 118]] as const) c.art(x - 4, y - 6, SPROUT);
    // the fence between the two plots; the neighbour stands behind it, our man in front
    for (const [on, from] of [[c, 4], [f, 284]] as const) {
      for (const y of [87, 98]) on.rect(from, y, 360 - from, 3, '0').rect(from, y, 360 - from, 1, 'f');
      for (let x = from; x < 360; x += 14) on.rect(x, 82, 6, 25, '0').rect(x + 1, 80, 4, 3, '0').rect(x + 1, 83, 4, 23, 'c').rect(x + 1, 81, 4, 2, 'x');
    }
    c.rect(0, 87, 4, 3, '0').rect(0, 98, 4, 3, '0');
    // ours has a scarf on
    f.fill(oval(134, 134, 17, 2), 'd');
    for (const [dx, rx] of [[-7, 8], [7, 8], [0, 6]] as const) cut(f, oval(134 + dx, 126, rx, 8), dx ? 'w' : 'x');
    f.rect(133, 113, 3, 5, '0').rect(134, 113, 1, 5, 'H').rect(136, 114, 4, 2, 'H');
    f.rect(118, 122, 32, 6, '0').rect(119, 123, 30, 4, 'P').rect(141, 126, 7, 12, '0').rect(142, 127, 5, 10, 'P');
    for (let x = 122; x < 148; x += 8) f.rect(x, 123, 3, 4, 'S');
    f.rect(142, 131, 5, 2, 'S').rect(142, 135, 5, 2, 'S');
  }),
  people: [
    { who: 'rival', x: 306, footY: 108, pose: 'arms_crossed_smug', shadow: false },
    { who: 'manager', x: 92, footY: 131, side: true, shadow: false },
  ],
};

export const RIVAL_PICTURES = {
  last_croissant: LAST_CROISSANT,
  stuck_lift: STUCK_LIFT,
  chair_lift: CHAIR_LIFT,
  foreign_sock: FOREIGN_SOCK,
  revolving_door: REVOLVING_DOOR,
  dentist_fish: DENTIST_FISH,
  light_contest: LIGHT_CONTEST,
  hedge_contest: HEDGE_CONTEST,
  rising_tide: RISING_TIDE,
  pumpkin_fence: PUMPKIN_FENCE,
} as const satisfies Record<string, ChroniclePicture>;
