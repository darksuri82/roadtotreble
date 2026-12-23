import { capsule, join, oval, poly } from '../../pixelEventScenes/pixelCanvas';
import type { PixelCanvas, Point, Shape } from '../../pixelEventScenes/pixelCanvas';
import { scatter } from '../../pixelEventScenes/sceneTypes';
import { BALL, HOUSE, bands, boards, crowd, hostedArt, mesh, mini, photoArt, pitch } from '../photoKit';
import type { NewsPhoto } from '../photoTypes';

const between = (a: Point, b: Point, t: number): [number, number] => [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t)];

/** a net between four corners; `deep` is how many times farther the right side is than the left */
function netting(c: PixelCanvas, [a, b, d, e]: readonly [Point, Point, Point, Point], across: number, down: number, ink: string, deep = 1): void {
  for (let i = 0; i <= across; i++) {
    const t = i / across;
    const f = (t * deep) / (1 - t + t * deep);
    c.line(...between(a, b, f), ...between(e, d, f), ink);
  }
  for (let j = 0; j <= down; j++) c.line(...between(a, e, j / down), ...between(b, d, j / down), ink);
}

/** the outline of a shape, some dots thick */
function ringOf(c: PixelCanvas, outer: Shape, inner: Shape, ink: string): void {
  c.fill({ ...outer, has: (x, y) => outer.has(x, y) && !inner.has(x, y) }, ink);
}

/** a long shadow on the grass from the feet of a man */
const shade = (x: number, y: number, dx: number, dy: number): Shape => join(capsule(x, y, 5, x + dx * 0.7, y + dy * 0.7, 6), oval(x + dx, y + dy, 9, 6));

/** a photographer on one knee, only his outline against the grass */
function photographer(c: PixelCanvas, x: number, y: number): void {
  // head and back, the light of the mast on them
  c.rect(x, y - 3, 8, 9, '0').rect(x - 1, y - 1, 10, 5, '0').rect(x + 1, y - 4, 6, 1, '6').rect(x + 2, y + 6, 4, 2, '0');
  c.fill(poly([[x - 1, y + 8], [x + 9, y + 8], [x + 14, y + 13], [x + 13, y + 22], [x + 1, y + 22]]), '0').line(x + 9, y + 8, x + 13, y + 12, '5').rect(x + 13, y + 13, 1, 7, '3');
  // the knee he leans on, the one on the ground
  c.rect(x - 6, y + 15, 9, 4, '0').rect(x - 6, y + 15, 4, 9, '0').rect(x - 8, y + 22, 6, 2, '0').rect(x + 1, y + 20, 18, 4, '0');
  // elbow, camera, lens
  c.fill(capsule(x + 2, y + 10, 2.5, x - 5, y + 8, 2), '0').rect(x - 8, y, 7, 7, '0').rect(x - 7, y - 2, 4, 2, '0').rect(x - 16, y + 1, 8, 5, '0').rect(x - 17, y, 2, 7, '5');
}

/** from beside the goal: he flies to the far post, the man who shot is celebrating already */
const KEEPER_DIVE: NewsPhoto = {
  art: photoArt(
    (c, f) => {
      bands(c, 0, [['1', 22], ['2', 20], ['3', 16]]);
      // the old mast in the open corner
      c.fill(oval(294, 18, 34, 24), '2').fill(oval(294, 18, 26, 17), '3');
      c.line(288, 28, 284, 56, '0', 2).line(300, 28, 304, 56, '0', 2).line(288, 32, 303, 44, '0').line(300, 32, 285, 44, '0').line(286, 44, 304, 55, '0');
      c.rect(277, 8, 34, 21, '0');
      for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) c.rect(279 + i * 6, 10 + j * 6, 5, 5, 'a');
      // the end behind the goal and the side stand
      c.fill(poly([[0, 0], [262, 14], [262, 58], [0, 58]]), '3').fill(poly([[0, 0], [270, 12], [270, 17], [0, 8]]), '0');
      crowd(c, 0, 22, 258, 28, 'PPS654', 3, 22);
      c.fill(poly([[326, 34], [360, 26], [360, 58], [326, 58]]), '1').fill(poly([[322, 32], [360, 22], [360, 27], [322, 36]]), '0');
      c.rect(0, 52, 360, 10, '4');
      for (let i = 0; i < 9; i++) c.rect(8 + i * 42, 56, 18, 2, '5');
      c.rect(0, 62, 360, 82, 'h');
      for (const [a, b] of [[-420, -250], [-90, 40], [150, 246], [318, 380]] as const) c.fill(poly([[441, 54], [a, 144], [b, 144]]), 'g');
      c.rect(0, 52, 360, 1, '5').rect(0, 61, 360, 1, '0');
      // lines on the grass
      c.line(40, 133, 330, 76, '7', 2).line(160, 143, 342, 86, '7', 2).line(314, 79, 342, 86, '7');
      // the goal
      netting(c, [[-60, 16], [214, 38], [206, 82], [-60, 110]], 13, 6, '5', 1.8);
      netting(c, [[214, 38], [250, 30], [250, 92], [206, 82]], 3, 6, '5');
      c.line(206, 82, 250, 91, '6').line(-60, 110, 206, 82, '6');
      c.fill(poly([[40, 4], [252, 29], [252, 32], [40, 9]]), '8').line(40, 9, 251, 32, '6');
      c.rect(250, 29, 3, 64, '8').rect(252, 30, 1, 63, '6');
      f.rect(37, 0, 6, 136, '8').rect(42, 5, 1, 131, '6').rect(36, 0, 1, 136, '0').rect(43, 9, 1, 127, '0');
      photographer(c, 332, 56);
      // where the ball came from
      c.art(231, 46, BALL);
      for (const [x, y, s] of [[242, 58, 3], [252, 71, 3], [262, 84, 2], [272, 97, 2], [282, 110, 2]] as const) f.rect(x, y, s, s, '7');
    },
    [['hero-pixel-twinkle', (m) => m.rect(325, 47, 5, 5, '8').rect(327, 43, 1, 13, '8').rect(321, 49, 13, 1, '8')]],
  ),
  people: [
    { who: 'star', shirt: 'own', x: 204, footY: 74, action: 'gk_dive', frame: 4, view: 0, faceMood: 'determined', shadow: false },
    { who: 5, shirt: 'theirs', x: 306, footY: 138, action: 'celebrate_point_sky', frame: 4, view: 0, flip: true, faceMood: 'joy' },
  ],
};

const SQUIRREL = [
  '..........0000..',
  '.0.0.....0xxxx0.',
  '0x0x0...0xxffxx0',
  '0xxxx0..0xf00fx0',
  '0x0xxx0.0xf0.0f0',
  '0xxxxx0.0xf0..0.',
  '.00888000xf0....',
  '..0y8xxx0xxf0...',
  '..0yxxxxx0xf0...',
  '...08xxxx0xf0...',
  '..0x8xxxxxf0....',
  '..0xxxffxx0.....',
  '..00000000......',
];

/** from the roof behind the goal: he is on his knees, and somebody small has come to look */
const KEEPER_KNEES: NewsPhoto = {
  art: photoArt((c, f) => {
    // mown in rings round the goal
    c.rect(0, 0, 360, 144, 'h');
    for (let r = 270; r > 0; r -= 52) c.fill(oval(180, 176, r, r * 0.72), 'G').fill(oval(180, 176, r - 26, (r - 26) * 0.72), 'h');
    c.rect(38, 30, 284, 3, '7').fill(poly([[38, 30], [42, 30], [19, 126], [14, 126]]), '7').fill(poly([[318, 30], [322, 30], [346, 126], [341, 126]]), '7');
    c.rect(0, 124, 360, 3, '7');
    // four masts, four shadows
    for (const [dx, dy] of [[-38, -13], [38, -13], [-36, 15], [36, 15]] as const) c.fill(shade(160, 96, dx, dy), 'g');
    c.fill(oval(270, 77, 12, 3), 'g').art(262, 64, SQUIRREL);
    // the goal from above and behind
    f.rect(90, 104, 4, 24, '6').rect(266, 104, 4, 24, '6');
    netting(f, [[92, 106], [268, 106], [276, 124], [84, 124]], 22, 3, '6');
    netting(f, [[84, 124], [276, 124], [284, 152], [76, 152]], 22, 4, '5');
    f.rect(88, 102, 184, 4, '8').rect(88, 106, 184, 1, '0').rect(84, 124, 192, 2, '7');
    f.art(173, 58, BALL);
  }),
  people: [{ who: 'star', shirt: 'own', x: 160, footY: 98, action: 'gk_concede_turf_slap', frame: 2, view: 1, faceMood: 'joy', shadow: false }],
  when: (meta) => meta.isLoss !== true,
};

/** a man who has no ticket: cap and shoulders over the wall */
function overTheWall(c: PixelCanvas, x: number, y: number, cap: string): void {
  c.fill(oval(x, y - 12, 6, 6), '0').rect(x - 4, y - 19, 8, 1, cap).rect(x - 5, y - 18, 10, 1, cap).rect(x - 6, y - 17, 12, 3, cap).rect(x - 10, y - 15, 5, 2, cap);
  c.rect(x - 2, y - 7, 5, 3, '0').fill(join(capsule(x - 5, y - 2, 3, x + 5, y - 2, 3), capsule(x - 6, y - 2, 3, x - 10, y + 1, 2.5), capsule(x + 6, y - 2, 3, x + 10, y + 1, 2.5)), '0');
}

/** an old ground in the last sun: he takes the cross off their heads, over the wall they see it for nothing */
const KEEPER_CLAIM: NewsPhoto = {
  art: photoArt((c, f) => {
    bands(c, 0, [['3', 10], ['u', 13], ['v', 14], ['x', 19]]);
    c.rect(222, 6, 56, 4, '4').rect(234, 3, 30, 3, '4').rect(262, 27, 60, 3, 'x');
    for (let i = 0; i < 10; i++) c.fill(oval(i * 23, 54 - scatter(i, 5, 9), 16, 14), '1');
    c.fill(oval(362, 48, 12, 16), '1');
    // the wall
    c.rect(0, 55, 360, 38, 'c').rect(0, 58, 360, 1, 'd');
    for (let j = 0; j < 5; j++) for (let i = 0; i < 16; i++) if (scatter(i + j * 16, 21, 100) < 30) c.rect(i * 24 + (j % 2) * 12, 62 + j * 6, 14, 3, 'v');
    overTheWall(c, 246, 55, 'b');
    overTheWall(c, 290, 55, '7');
    c.rect(0, 55, 360, 3, '5').rect(0, 91, 360, 5, 'd');
    // elbows on the wall, and his dog wants to see it too
    for (const x of [246, 290]) c.rect(x - 12, 54, 24, 3, '0').rect(x - 12, 53, 24, 1, '2');
    c.rect(328, 37, 15, 19, '0').rect(329, 38, 13, 17, 'f').rect(323, 45, 8, 8, '0').rect(324, 46, 8, 6, 'b').rect(322, 45, 3, 3, '0').rect(339, 37, 6, 12, '0').rect(340, 38, 4, 10, 'e').rect(331, 42, 3, 3, '0').rect(325, 53, 7, 6, '0').rect(326, 54, 5, 4, 'b').rect(336, 53, 7, 6, '0').rect(337, 54, 5, 4, 'b');
    // the shade of the main stand has come as far as the box
    pitch(c, 96, 48, 'Gh', 60);
    c.fill(poly([[0, 140], [360, 128], [360, 144], [0, 144]]), 'g');
    c.rect(0, 103, 360, 2, '7');
    // the goal runs out of the picture
    mesh(c, [[0, 34], [206, 34], [206, 102], [0, 102]], 9, '5');
    c.rect(0, 30, 210, 4, '8').rect(206, 30, 4, 75, '8').rect(0, 34, 206, 1, '0').rect(209, 31, 1, 74, '6').rect(205, 35, 1, 68, '0');
    // long shadows to the right
    for (const [x, y] of [[134, 111], [104, 127], [162, 121], [212, 130]] as const) c.fill(oval(x + 14, y, 20, 3), 'g');
    f.art(139, 36, BALL);
  }),
  people: [
    { who: 'star', shirt: 'own', x: 128, footY: 97, action: 'story_applause_overhead', frame: 5, view: 1, faceMood: 'determined', shadow: false },
    { who: 3, shirt: 'ours', x: 100, footY: 130, action: 'header_jump', frame: 2, view: 1, shadow: false },
    { who: 8, shirt: 'theirs', x: 156, footY: 124, action: 'header_jump', frame: 4, view: 0, flip: true, faceMood: 'shout', shadow: false },
    { who: 5, shirt: 'theirs', x: 208, footY: 134, action: 'sprint', frame: 1, view: 0, flip: true, shadow: false },
  ],
};

/** a bottle out of the crate, tipped */
const BOTTLE = [
  '........00...',
  '.......0770..',
  '......077770.',
  '.....07777770',
  '....07777770.',
  '...07777770..',
  '..07777770...',
  '.00777770....',
  '.0y07770.....',
  '0yyy070......',
  '0yyy00.......',
  '.0y0.........',
  '..0..........',
];

/** he sits on the grass with the physio beside him, and somebody drinks his water */
const PHYSIO_PITCH: NewsPhoto = {
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, 'G');
    for (let j = -1; j < 4; j++) c.fill(poly([[0, j * 52 + 14], [360, j * 52 - 14], [360, j * 52 + 12], [0, j * 52 + 40]]), 'h');
    ringOf(c, oval(330, 180, 250, 136), oval(330, 180, 246, 132.5), '6');
    c.fill(shade(46, 102, 34, 9), 'g').fill(shade(214, 107, 40, 9), 'g').fill(shade(170, 116, 36, 11), 'g').fill(oval(112, 119, 30, 5), 'g').fill(oval(262, 119, 24, 4), 'g');
    // a roll has jumped out of the bag
    const way: Point[] = [[94, 96], [80, 98], [71, 105], [73, 115], [66, 124], [52, 128]];
    for (let i = 1; i < way.length; i++) c.line(way[i - 1][0], way[i - 1][1] + 2, way[i][0], way[i][1] + 2, 'g', 5);
    for (let i = 1; i < way.length; i++) c.line(...way[i - 1], ...way[i], '8', 4);
    c.fill(oval(44, 134, 12, 2), 'g').fill(oval(45, 125, 9, 9), '0').fill(oval(45, 125, 8, 8), '8').fill(oval(45, 126, 5, 5), '7').fill(oval(45, 126, 2, 2), '1');
    // the bag
    c.rect(82, 98, 42, 22, '0').rect(83, 99, 40, 6, '1').rect(83, 105, 40, 14, 'r').rect(83, 116, 40, 3, 'c').rect(101, 106, 4, 9, '8').rect(99, 108, 8, 5, '8').rect(110, 91, 5, 11, '0').rect(111, 92, 3, 9, 'y').rect(94, 94, 9, 6, '7').rect(94, 94, 9, 1, '8');
    // the bottles
    c.rect(246, 104, 36, 15, '0').rect(247, 109, 34, 9, '4').rect(247, 109, 34, 2, '6');
    for (let i = 0; i < 4; i++) if (i !== 2) c.rect(249 + i * 8, 96, 7, 13, '0').rect(250 + i * 8, 99, 5, 10, '7').rect(251 + i * 8, 95, 3, 4, 'y');
    // the bottle that is missing over there
    f.art(51, 61, BOTTLE);
    // the physio from behind, on his knees
    f.rect(147, 107, 28, 9, '0').rect(148, 108, 12, 7, '1').rect(162, 108, 12, 7, '1').rect(148, 112, 9, 5, '0').rect(149, 113, 7, 3, '6').rect(165, 112, 9, 5, '0').rect(166, 113, 7, 3, '6');
    f.fill(poly([[152, 84], [170, 84], [174, 89], [173, 109], [149, 109], [148, 89]]), '0').fill(poly([[153, 85], [169, 85], [173, 90], [172, 108], [150, 108], [149, 90]]), '3').rect(150, 105, 22, 3, '2');
    f.fill(capsule(149, 91, 3.5, 146, 103, 3), '0').fill(capsule(149, 91, 2.5, 146, 103, 2), '3').rect(144, 103, 4, 4, '8');
    f.fill(capsule(173, 91, 3.5, 191, 99, 3), '0').fill(capsule(173, 91, 2.5, 190, 99, 2), '3').rect(190, 96, 6, 6, '0').rect(191, 97, 4, 4, '8');
    f.fill(oval(161, 72, 12, 12), '0').fill(oval(161, 71, 11, 10), 'e').rect(154, 62, 12, 2, 'f').rect(156, 80, 10, 4, 'x').rect(148, 71, 2, 5, 'x').rect(172, 71, 2, 5, 'x');
  }),
  people: [
    { who: 7, shirt: 'own', x: 44, footY: 104, action: 'celebrate_teammate_clap', frame: 1, view: 0, shadow: false },
    { who: 'star', shirt: 'own', x: 212, footY: 110, action: 'slip_sit_fall', frame: 4, view: 3, faceMood: 'pain', shadow: false },
  ],
};

/** the skeleton in the corner of every treatment room, in the scarf of the club */
function skeleton(c: PixelCanvas, x: number, y: number): void {
  c.rect(x - 1, y - 5, 2, 92, '1').rect(x - 12, y + 86, 24, 3, '1');
  c.rect(x - 7, y, 14, 9, '8').rect(x - 5, y + 9, 10, 4, '8').rect(x - 5, y + 3, 4, 4, '1').rect(x + 1, y + 3, 4, 4, '1').rect(x - 1, y + 7, 2, 2, '1');
  for (let i = -4; i < 5; i += 2) c.px(x + i, y + 11, '1');
  c.rect(x - 1, y + 13, 2, 32, '7');
  for (let j = 0; j < 4; j++) c.rect(x - 8 + (j > 2 ? 2 : 0), y + 21 + j * 5, 16 - (j > 2 ? 4 : 0), 2, '7');
  c.rect(x - 11, y + 18, 22, 2, '7').rect(x - 12, y + 19, 2, 16, '7').rect(x + 10, y + 19, 2, 16, '7').rect(x - 12, y + 37, 2, 13, '7').rect(x + 10, y + 37, 2, 13, '7').rect(x - 13, y + 50, 4, 4, '7').rect(x + 9, y + 50, 4, 4, '7');
  c.rect(x - 7, y + 43, 14, 5, '7').rect(x - 2, y + 46, 4, 3, '4');
  for (const s of [-6, 4]) c.rect(x + s, y + 48, 2, 14, '7').rect(x + s - 1, y + 62, 4, 3, '8').rect(x + s, y + 65, 2, 13, '7').rect(x + s - 2, y + 78, 6, 2, '7');
  // the scarf
  c.rect(x - 9, y + 13, 18, 7, '0').rect(x - 8, y + 14, 16, 5, 'P').rect(x - 4, y + 14, 3, 5, 'S').rect(x + 3, y + 14, 3, 5, 'S');
  c.rect(x + 2, y + 18, 8, 25, '0');
  for (let j = 0; j < 6; j++) c.rect(x + 3, y + 19 + j * 4, 6, 4, j % 2 ? 'S' : 'P');
}

/** the leg on the light box, the man on the bed, and a patient who has been here longer */
const MEDICAL_ROOM: NewsPhoto = {
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 104, '3').fill(oval(90, 46, 104, 58), '4');
    // tiles
    for (let y = 9; y < 104; y += 16) c.rect(0, y, 360, 1, '2');
    for (let x = 10; x < 360; x += 16) c.rect(x, 0, 1, 104, '2');
    c.rect(0, 101, 360, 3, '1').rect(0, 104, 360, 40, '2').fill(poly([[20, 104], [150, 104], [176, 144], [-20, 144]]), '3');
    // light box
    c.rect(24, 10, 132, 72, '0').rect(26, 12, 128, 68, '8');
    c.rect(32, 17, 56, 58, '1').rect(93, 17, 56, 58, '1').rect(32, 17, 56, 1, '3').rect(93, 17, 56, 1, '3');
    // the knee and the shin
    c.rect(54, 17, 10, 15, '7').fill(oval(59, 34, 10, 6), '7').fill(oval(72, 34, 4, 5), '6').fill(oval(59, 44, 10, 4), '7').rect(54, 45, 9, 30, '7').rect(67, 47, 4, 28, '6').rect(55, 17, 2, 13, '8').rect(55, 48, 2, 27, '8');
    c.rect(54, 58, 3, 2, '1').rect(57, 59, 3, 2, '1').rect(60, 57, 3, 2, '1');
    ringOf(c, oval(59, 59, 14, 9), oval(59, 59, 12, 7), 'r');
    // the foot from the side
    c.rect(103, 17, 9, 26, '7').rect(104, 17, 2, 25, '8').rect(115, 17, 3, 24, '6').fill(oval(108, 46, 8, 5), '7').fill(oval(103, 58, 7, 7), '7').fill(poly([[108, 50], [122, 54], [122, 62], [108, 64]]), '7');
    for (let i = 0; i < 3; i++) c.rect(123, 55 + i * 4, 12, 3, i ? '7' : '8').rect(136, 57 + i * 3, 6, 2, '7');
    // the trolley
    c.rect(58, 99, 62, 4, '0').rect(59, 100, 60, 2, '6').rect(58, 119, 62, 3, '0').rect(59, 120, 60, 1, '5');
    for (const x of [61, 114]) c.rect(x, 103, 3, 27, '0').rect(x + 1, 103, 1, 26, '5').fill(oval(x + 1.5, 132, 3, 3), '0');
    c.rect(66, 88, 8, 11, '0').rect(67, 90, 6, 9, 'r').rect(67, 93, 6, 3, '8').rect(78, 91, 7, 8, '0').rect(79, 92, 5, 7, '6').rect(80, 89, 3, 3, 'y').fill(oval(98, 94, 7, 6), '0').fill(oval(98, 94, 6, 5), '7').fill(oval(98, 94, 2, 2), '2').rect(68, 112, 22, 7, '0').rect(69, 113, 20, 5, '7').rect(94, 114, 18, 5, '0').rect(95, 115, 16, 3, '5');
    // a lamp on an arm over the bed
    c.rect(214, 0, 3, 14, '1').rect(202, 14, 27, 5, '1').rect(204, 19, 23, 2, 'a');
    skeleton(c, 330, 30);
    // the bed
    c.rect(176, 97, 122, 3, '7').rect(176, 100, 122, 8, '6').rect(176, 107, 122, 3, '0').rect(184, 110, 5, 24, '1').rect(285, 110, 5, 24, '1').rect(189, 120, 96, 3, '1');
    c.fill(poly([[176, 98], [168, 70], [178, 67], [190, 98]]), '6').fill(poly([[176, 98], [168, 70], [170, 69], [179, 98]]), '5').rect(177, 72, 12, 15, '8').rect(177, 86, 12, 1, '6');
    // crutches against the bed
    for (const x of [300, 308]) c.line(x - 5, 62, x + 2, 134, '0', 4).line(x - 4, 62, x + 3, 134, '7', 2).rect(x - 9, 58, 10, 4, '0').rect(x - 5, 86, 8, 3, '0').rect(x + 1, 133, 6, 3, '0');
    // a pack of ice on the shin
    f.fill(oval(235, 88, 8, 6), '0').fill(oval(235, 88, 7, 5), '6').rect(230, 85, 5, 2, '8').rect(233, 80, 5, 3, '0').rect(234, 81, 3, 2, '7');
  }),
  people: [{ who: 'star', shirt: 'own', x: 218, footY: 98, action: 'slip_sit_fall', frame: 4, view: 0, faceMood: 'dejected', shadow: false }],
};

const DUCK = [
  '.....0000....',
  '....0yyyy0...',
  '...0yyy0yy0..',
  '...0yyyyy0000',
  '00.0yyyyy0xx0',
  '0y00yyyyy000.',
  '0yy0yyyy0....',
  '0yyyyyyyyy0..',
  '0ybbbyyyyyy0.',
  '0yybbbbyyyy0.',
  '.0yyyyyyyyy0.',
  '..000000000..',
];

/** the pool of the injured is empty but for one, and he does not need it */
const REHAB_POOL: NewsPhoto = {
  art: {
    ...photoArt((c, f) => {
      // the water plays on the ceiling
      c.rect(0, 0, 360, 30, '2');
      for (let j = 0; j < 4; j++)
        for (let x = 0; x < 360; x += 4) {
          const lift = Math.round(Math.sin(x / 13 + j * 2.1) * 2 + Math.sin(x / 31 + j) * 1.5);
          if ((x / 4 + j * 5) % 13 > 2) c.rect(x, 4 + j * 7 + lift, 4, 2, j % 2 ? 'w' : 'z');
        }
      c.rect(0, 28, 360, 3, '1').rect(0, 31, 360, 52, '3');
      // tall windows, night outside
      for (const x of [76, 136, 260, 320]) {
        c.rect(x, 36, 54, 40, '1').rect(x + 2, 38, 50, 36, '0').rect(x + 26, 38, 2, 36, '1').fill(poly([[x + 12, 38], [x + 20, 38], [x + 8, 74], [x + 2, 74], [x + 2, 68]]), '1');
      }
      // the ring on the wall
      c.fill(oval(46, 56, 17, 17), '0').fill(oval(46, 56, 16, 16), '8').fill(poly([[42, 40], [50, 40], [50, 72], [42, 72]]), 'r').rect(30, 52, 32, 8, 'r').fill(oval(46, 56, 8, 8), '0').fill(oval(46, 56, 7, 7), '3');
      // the edge
      c.rect(0, 83, 360, 9, '6').rect(0, 83, 360, 1, '7').rect(0, 91, 360, 2, '1');
      for (let x = 14; x < 360; x += 30) c.rect(x, 84, 1, 7, '5');
      // water
      c.rect(0, 93, 360, 51, 'w').rect(0, 93, 360, 3, '1');
      for (let i = 0; i < 46; i++) c.rect(scatter(i, 31, 356), 98 + scatter(i, 33, 23) * 2, 6 + scatter(i, 35, 12), 1, 'z');
      for (const [y, h] of [[104, 3], [128, 5]] as const) for (let x = y === 104 ? 0 : -8; x < 360; x += h * 4) c.rect(x, y, h * 2, h, '7').rect(x + h * 2, y, h * 2, h, 'r').rect(x, y + h, h * 4, 1, '1');
      // his picture in the water
      for (const [x, y, w, ink] of [[221, 97, 6, '7'], [235, 97, 6, '7'], [222, 100, 18, '1'], [220, 108, 21, 'B'], [223, 111, 19, 'B'], [219, 114, 21, 'B'], [222, 118, 17, 'x'], [220, 121, 20, 'x'], [221, 124, 22, '0']] as const) c.rect(x, y, w, 2, ink);
      // rail and steps
      for (const x of [298, 326]) c.rect(x, 62, 4, 36, '0').rect(x + 1, 62, 2, 50, '7').rect(x + 1, 60, 12, 4, '0').rect(x + 2, 61, 11, 2, '7').rect(x + 11, 62, 4, 22, '0').rect(x + 12, 62, 2, 22, '7');
      c.rect(301, 97, 26, 3, '6').rect(301, 109, 26, 2, 'z');
      // the duck
      c.rect(144, 122, 26, 1, 'z').rect(150, 124, 14, 1, 'z').art(150, 110, DUCK);
      f.rect(0, 141, 360, 3, '1');
    }, [
      ['hero-pixel-twinkle-slow', (m) => m.rect(60, 113, 12, 1, '7').rect(194, 118, 9, 1, '7').rect(276, 121, 12, 1, '7')],
      ['hero-pixel-twinkle-delayed', (m) => m.rect(104, 119, 9, 1, '7').rect(20, 122, 9, 1, '7').rect(338, 114, 12, 1, '7')],
    ]),
    palette: { ...HOUSE, w: '#1d5266', z: '#3a7d90' },
  },
  people: [{ who: 'star', shirt: 'own', x: 230, footY: 90, action: 'idle', frame: 4, view: 0, flip: true, faceMood: 'dejected' }],
};

/** he has scored against his old friends and wants no noise; one of them holds up the scarf all the same */
const EX_RESPECT: NewsPhoto = {
  art: hostedArt((c, _front, host) => {
    c.rect(0, 0, 360, 74, '2');
    // a stand that sits still
    for (let j = 0; j < 3; j++) {
      const y = 3 + j * 23;
      c.rect(0, y + 15, 360, 8, host.dark).rect(0, y + 22, 360, 1, '0');
      for (let i = 0; i < 18; i++) {
        const x = i * 21 - (j % 2) * 10 + scatter(i + j * 31, 45, 4);
        if ((j === 1 && (i === 12 || i === 13)) || scatter(i + j * 31, 41, 100) < 10) continue;
        c.rect(x + 4, y, 9, 10, '0').rect(x + 3, y + 2, 11, 6, '0').rect(x, y + 12, 17, 10, '0').rect(x + 2, y + 11, 13, 1, '0').rect(x + 5, y, 7, 1, '4');
      }
    }
    c.rect(243, 15, 28, 35, '2').rect(252, 16, 10, 10, '0').rect(251, 18, 12, 6, '0').rect(253, 16, 8, 1, '4').rect(254, 26, 6, 2, '0').rect(245, 28, 24, 22, '0').rect(241, 12, 5, 20, '0').rect(268, 12, 5, 20, '0').rect(244, 28, 26, 5, '0').rect(234, 5, 46, 9, '0');
    for (let i = 0; i < 6; i++) c.rect(235 + i * 7 + (i > 0 ? 1 : 0), 6, i ? 7 : 8, 7, i % 2 ? 'S' : 'P');
    c.rect(0, 71, 360, 10, '0').rect(0, 72, 360, 7, '3');
    pitch(c, 81, 63, 'GH', 80);
    c.line(0, 100, 359, 134, '7', 2);
    // the goal, and the ball where he put it
    netting(c, [[28, 46], [156, 52], [163, 101], [34, 86]], 8, 5, '5');
    netting(c, [[140, 40], [156, 52], [163, 101], [140, 114]], 2, 5, '6');
    c.line(6, 34, 28, 46, '6').line(34, 86, 163, 101, '6').line(163, 101, 141, 114, '6');
    c.fill(poly([[-10, 32], [143, 38], [143, 43], [-10, 36]]), '8').rect(139, 39, 5, 76, '8').rect(143, 40, 1, 75, '6').rect(5, 34, 3, 67, '8');
    c.art(118, 92, BALL).rect(117, 100, 11, 1, 'g');
  }),
  people: [
    { who: 4, shirt: 'own', x: 306, footY: 122, action: 'story_run_to_fans', frame: 4, view: 1, flip: true, faceMood: 'joy' },
    { who: 'star', shirt: 'own', x: 214, footY: 134, action: 'react_innocent_palms', frame: 4, view: 1, faceMood: 'dejected' },
  ],
};

const SHOE = [
  '..........0000.',
  '.........0xxxx0',
  '........08x8xx0',
  '....0000x8xxxx0',
  '..00xxxx8xxxx80',
  '.0xxxxxxxxxx880',
  '0xxxxxxxxx8880.',
  '08xxxxx88880...',
  '.0888888000....',
  '..000000.......',
];

/** the same man on his knees before the people who used to sing for him: louder, please */
const EX_PROVOKE: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    // light in the haze over the stand
    bands(c, 0, [['1', 12], ['2', 18], ['3', 62]]);
    for (const [x, y] of [[62, 6], [226, 14]] as const) {
      c.fill(oval(x + 22, y + 9, 44, 26), '4').fill(oval(x + 22, y + 9, 32, 18), '5').rect(x, y, 44, 18, '0');
      for (let j = 0; j < 2; j++) for (let i = 0; i < 5; i++) c.rect(x + 3 + i * 8, y + 2 + j * 8, 6, 6, 'a');
    }
    // they come over the boards
    for (const [i, x] of [6, 40, 74, 110, 142, 176, 208, 242, 272, 304, 336, 360].entries()) {
      const y = 38 + Math.round(x * 0.07) + scatter(i, 51, 8);
      const arm = scatter(i, 53, 3);
      c.rect(x - 6, y, 12, 12, '0').rect(x - 7, y + 3, 14, 6, '0').rect(x - 3, y + 11, 6, 3, '0').rect(x - 13, y + 14, 26, 40, '0').rect(x - 4, y - 1, 8, 1, '2');
      if (arm !== 1) c.rect(x - 16, y - 6, 6, 26, '0').rect(x - 17, y - 14, 8, 8, '0');
      if (arm !== 0) c.rect(x + 9, y - 2, 6, 22, '0').rect(x + 8, y - 10, 8, 8, '0');
      // the three right before him are ours, at home or on the road
      if (i === 4 || i === 6) c.rect(x - 7, y, 14, 4, 'P').rect(x - 6, y - 1, 12, 1, 'P').rect(x - 7, y + 4, 14, 2, 'S').rect(x - 2, y - 4, 4, 3, 'S');
      if (i === 5) c.rect(x - 7, y + 11, 14, 5, 'P').rect(x - 3, y + 11, 3, 5, 'S').rect(x + 1, y + 16, 5, 16, 'P').rect(x + 1, y + 20, 5, 3, 'S').rect(x + 1, y + 27, 5, 3, 'S');
    }
    // the boards
    c.fill(poly([[0, 74], [360, 90], [360, 116], [0, 124]]), '0').fill(poly([[0, 77], [360, 92], [360, 113], [0, 120]]), host.dark).fill(poly([[0, 77], [360, 92], [360, 95], [0, 82]]), host.main);
    for (const [a, b] of [[18, 70], [108, 154], [190, 230], [262, 298], [326, 356]] as const) c.fill(poly([[a, 93 + a * 0.028], [b, 93 + b * 0.028], [b, 104 - b * 0.004], [a, 105 - a * 0.004]]), host.trimDark);
    c.fill(poly([[0, 122], [360, 114], [360, 144], [0, 144]]), 'G');
    c.fill(poly([[0, 134], [360, 124], [360, 144], [0, 144]]), 'h');
    // his slide
    c.fill(poly([[196, 131], [330, 122], [336, 124], [200, 136]]), 'g');
    // what the stand thinks of it
    f.rect(98, 52, 10, 11, '0').rect(99, 53, 8, 9, '8').rect(99, 56, 8, 3, 'P').rect(96, 50, 4, 3, 'y').rect(91, 54, 3, 3, 'y').rect(88, 60, 2, 2, 'y').rect(94, 62, 2, 3, 'y');
    f.art(246, 48, SHOE);
    // grass right before the lens
    for (let i = 0; i < 40; i++) {
      const x = i * 9 + scatter(i, 57, 6);
      const h = 5 + scatter(i, 59, 10);
      f.fill(poly([[x - 3, 144], [x + scatter(i, 61, 5) - 2, 144 - h], [x + 3, 144]]), i % 3 ? 'g' : '0');
    }
  }),
  people: [
    { who: 'star', shirt: 'own', x: 168, footY: 135, action: 'celebrate_knee_slide', frame: 4, view: 0, within: [144, 122, 48, 16] },
    { who: 'star', shirt: 'own', x: 168, footY: 146, action: 'mate_hand_raise_sorry', frame: 2, view: 1, faceMood: 'confident', shadow: false, within: [144, 80, 48, 42] },
  ],
};

/** what the keeper knows of his old friend stands on the bottle: always low, always that corner */
const WALL_SAVE: NewsPhoto = {
  art: photoArt((c, f) => {
    bands(c, 0, [['2', 18], ['3', 18], ['4', 14]]);
    for (const [x, y, w] of [[96, 14, 72], [114, 10, 38], [206, 27, 96], [232, 23, 44]] as const) c.rect(x, y, w, 4, y > 20 ? 'x' : 'v');
    c.rect(0, 50, 360, 20, '1').rect(0, 48, 360, 3, '0');
    crowd(c, 2, 54, 356, 14, 'PQ7654', 9, 36);
    for (let i = 0; i < 9; i++) c.rect(24 + i * 40, 36, 1, 12, '0').rect(25 + i * 40, 36, 11, 6, i % 2 ? 'Q' : 'P');
    c.rect(0, 69, 360, 7, '3').rect(0, 69, 360, 1, '4');
    pitch(c, 76, 68, 'hG', 90);
    c.rect(0, 84, 360, 1, '7').line(30, 143, 150, 84, '7', 2);
    mini(c, 118, 94, 'ours', 'run', true);
    mini(c, 206, 90, 'theirs', 'cheer');
    mini(c, 318, 96, 'ours');
    c.fill(shade(262, 120, -46, 9), 'g').fill(shade(150, 124, -44, 9), 'g');
    c.art(180, 105, BALL).rect(193, 104, 9, 2, '7').rect(195, 109, 14, 2, '7').rect(193, 114, 9, 2, '7');
    // the post before us, and the bottle
    netting(f, [[-10, -4], [16, -4], [16, 140], [-10, 140]], 3, 16, '6');
    f.rect(15, 0, 14, 144, '0').rect(16, 0, 12, 144, '8').rect(24, 0, 4, 144, '7');
    f.rect(55, 58, 8, 9, '0').rect(56, 59, 6, 8, '7').rect(49, 65, 20, 8, '0').rect(50, 66, 18, 6, 'y').rect(50, 70, 18, 2, 'b');
    // its shoulders come out from under the cap in steps
    for (const [x, y] of [[50, 72], [46, 75], [43, 78], [41, 82]] as const) f.rect(x, y, 118 - x * 2, 144 - y, '0');
    for (const [x, y] of [[51, 73], [47, 76], [44, 79], [42, 83]] as const) f.rect(x, y, 118 - x * 2, 144 - y, '5').rect(x, y, 4, 144 - y, '6').rect(114 - x, y, 4, 144 - y, '4');
    f.rect(42, 87, 34, 52, '8').rect(42, 87, 34, 1, '7').rect(72, 88, 4, 51, '7');
    for (let j = 0; j < 3; j++) f.rect(47, 91 + j * 16, 23, 2, '1').rect(47, 91 + j * 16, 2, 11, '1').rect(68, 91 + j * 16, 2, 11, '1').rect(63, 97 + j * 16, 5, 5, 'r');
  }),
  people: [
    { who: 'foe', shirt: 'theirs', x: 268, footY: 124, action: 'power_kick', frame: 4, view: 0, flip: true, faceMood: 'shout', shadow: false },
    { who: 'star', shirt: 'ours', x: 152, footY: 126, action: 'gk_low_collapse_save', frame: 4, view: 0, faceMood: 'determined', shadow: false },
  ],
};

/** over the shoulder of the shooter: our man is in the way again, three older shots lie on the net */
const WALL_BLOCK: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    bands(c, 0, [['4', 12], ['5', 16]]);
    // the old shed with its gable
    c.fill(poly([[0, 22], [140, 22], [196, 0], [252, 22], [360, 22], [360, 34], [0, 34]]), '2').fill(poly([[154, 22], [196, 5], [238, 22]]), host.main).fill(poly([[176, 22], [196, 13], [216, 22]]), host.trim).rect(0, 32, 360, 2, '0');
    c.rect(0, 34, 360, 32, '1');
    crowd(c, 0, 38, 360, 26, host.crowd, 12, 34);
    for (let x = 28; x < 360; x += 76) c.rect(x, 34, 3, 32, '3');
    c.rect(0, 64, 360, 8, '0').rect(0, 65, 360, 6, host.dark);
    pitch(c, 72, 72, 'hG', 60);
    c.rect(0, 97, 360, 2, '7').line(62, 143, 96, 98, '7', 2).line(356, 143, 322, 98, '7', 2);
    c.fill(poly([[128, 36], [282, 36], [282, 98], [128, 98]]), '1');
    mesh(c, [[128, 38], [282, 38], [282, 96], [128, 96]], 8, '5');
    netting(c, [[136, 26], [274, 26], [284, 36], [126, 36]], 14, 2, '6');
    // each of them lies in the net and pulls the cord down
    for (const x of [151, 197, 244]) c.rect(x - 6, 26, 20, 1, '2').art(x, 23, BALL).rect(x - 6, 27, 4, 1, '6').rect(x - 2, 28, 12, 1, '6').rect(x + 10, 27, 4, 1, '6');
    c.rect(124, 35, 162, 4, '8').rect(124, 35, 4, 64, '8').rect(282, 35, 4, 64, '8').rect(128, 39, 154, 1, '0').rect(127, 40, 1, 58, '6').rect(285, 36, 1, 62, '6');
    // the ball hits him so hard that it is flat
    f.art(153, 105, ['..0000..', '.087780.', '.0880780', '.0800080', '.0800070', '.0880770', '.0777770', '.077770.', '..0000..']);
    for (const [x, y, w, h] of [[142, 101, 6, 2], [138, 108, 8, 2], [143, 115, 6, 2], [153, 95, 2, 6]] as const) f.rect(x, y, w, h, 'y');
  }),
  people: [
    { who: 'keeper', shirt: 'ours', x: 232, footY: 104, action: 'gk_ready', frame: 4, view: 0, flip: true },
    { who: 'star', shirt: 'ours', x: 177, footY: 121, action: 'block_lunge', frame: 4, view: 0, flip: true, faceMood: 'determined' },
    { who: 'foe', shirt: 'theirs', x: 98, footY: 140, action: 'power_kick', frame: 2, view: 4 },
  ],
};

/** a dome with a scalloped edge and somebody below it */
function umbrella(c: PixelCanvas, x: number, y: number, [dark, light]: string): void {
  c.rect(x - 5, y + 1, 10, 8, '0').rect(x - 11, y + 9, 22, 12, '0');
  const dome = oval(x, y, 18, 15);
  c.fill({ ...dome, has: (px, py) => py < y && dome.has(px, py) }, dark);
  c.fill({ ...dome, has: (px, py) => py < y && dome.has(px, py) && Math.abs(px - x + 0.5) < 7 }, light);
  c.rect(x - 14, y, 6, 1, dark).rect(x - 3, y, 6, 1, light).rect(x + 8, y, 6, 1, dark).rect(x - 1, y - 17, 2, 3, '6');
}

const BOOT = [
  '..000000...........',
  '.0PPPPPP0..........',
  '.0PPPPPP00.........',
  '.08888888800.......',
  '.088888686800......',
  '.0888888686880000..',
  '.08888888688888880.',
  '.088rrr888888888880',
  '.08888rrrr888888880',
  '.077777777777777770',
  '.077777777777777700',
  '..0000000000000000.',
  '..00..00..00..00...',
];

/** slanting rain; `dry` keeps the drops out of the faces */
const drops = (c: PixelCanvas, count: number, salt: number, ink: string, size: number, dry?: Shape): void => {
  for (let i = 0; i < count; i++) {
    const x = scatter(i, salt, 372);
    const y = scatter(i, salt + 1, 150) - 8;
    if (dry?.has(x, y + size)) continue;
    c.rect(x, y, 1, size, ink).rect(x - 1, y + size, 1, size, ink).rect(x - 2, y + size * 2, 1, size, ink);
  }
};

/** the last minute in the wet: a heap of men, a stand of umbrellas and one boot that stayed behind */
const RAIN_LATE: NewsPhoto = {
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 78, '1');
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 10; i++) umbrella(c, i * 40 - (j % 2) * 20 + scatter(i + j * 14, 71, 5), 16 + j * 24 + scatter(i + j * 14, 73, 3), ['pP', '34', '23', '34', 'pP', '23', 'sS'][scatter(i + j * 14, 75, 7)]);
    boards(c, 0, 74, 360, '3', 9);
    pitch(c, 83, 61, 'gh', 72);
    // puddles with the lamps in them
    for (const [x, y, w, h] of [[70, 104, 44, 7], [300, 100, 40, 6], [274, 132, 60, 8], [96, 136, 50, 6]] as const) {
      c.fill(oval(x, y, w, h), '2').fill(oval(x + 3, y + 1, w - 8, h - 3), '3');
      for (const [i, [left, wide]] of [[-9, 18], [-6, 14], [-9, 12], [-3, 8]].entries()) c.rect(x + left, y - 5 + i * 3, wide, 1, i < 2 ? 'a' : 'y');
    }
    c.rect(0, 118, 360, 3, '7');
    drops(c, 46, 81, '5', 3);
    // the boot in the puddle
    f.art(278, 116, BOOT).rect(270, 130, 40, 1, '7').rect(264, 133, 14, 1, '6').rect(298, 133, 18, 1, '6');
    drops(f, 48, 91, '6', 3, oval(184, 86, 46, 50));
  }),
  people: [
    { who: 6, shirt: 'own', x: 184, footY: 104, action: 'celebrate', frame: 4, view: 3, faceMood: 'joy', shadow: false, within: [160, 40, 48, 44] },
    { who: 3, shirt: 'own', x: 156, footY: 120, action: 'story_team_hug', frame: 4, view: 0, faceMood: 'joy' },
    { who: 8, shirt: 'own', x: 210, footY: 120, action: 'story_team_hug', frame: 4, view: 0, flip: true, faceMood: 'joy' },
    { who: 'star', shirt: 'own', x: 183, footY: 128, action: 'celebrate_knee_slide', frame: 6, view: 3, faceMood: 'joy' },
  ],
};

/** a minute before the end under the big clock; those who had left come back down the steps */
const CLOCK_LATE: NewsPhoto = {
  art: hostedArt((c, _front, host) => {
    c.rect(0, 0, 360, 100, '1');
    for (let j = 0; j < 9; j++) c.rect(0, 16 + j * 9, 360, 2, '2');
    crowd(c, 0, 12, 360, 78, host.crowd, 17, 46);
    // roof
    c.rect(0, 0, 360, 10, '0').rect(0, 10, 360, 1, '4');
    for (let x = 10; x < 360; x += 30) if (x !== 190 && x !== 220 && x !== 250) c.rect(x, 4, 16, 3, 'a');
    // the way out
    c.fill(poly([[52, 60], [84, 60], [96, 92], [44, 92]]), '3');
    for (let j = 0; j < 6; j++) c.rect(50 - j, 63 + j * 5, 36 + j * 2, 2, '4');
    c.rect(48, 24, 40, 38, '0').rect(51, 27, 34, 35, 'y').rect(51, 27, 34, 3, 'a');
    for (const [x, y] of [[60, 46], [74, 52]] as const) c.rect(x - 2, y - 9, 5, 7, '0').rect(x - 3, y - 8, 7, 5, '0').rect(x - 1, y - 2, 3, 2, '0').rect(x - 4, y, 9, 9, '0').rect(x + 5, y, 3, 3, '0').rect(x + 6, y - 7, 3, 9, '0').rect(x - 3, y + 9, 3, 7, '0').rect(x + 1, y + 9, 3, 7, '0');
    // one has both arms up, the other only one
    c.rect(53, 46, 3, 3, '0').rect(52, 39, 3, 9, '0').rect(68, 53, 2, 8, '0');
    c.rect(66, 32, 9, 2, '0').rect(68, 29, 5, 3, '0');
    // the clock
    c.rect(212, 0, 4, 20, '0').rect(256, 0, 4, 20, '0');
    c.fill(oval(236, 48, 40, 40), '0').fill(oval(236, 48, 38, 38), '6').fill(oval(236, 48, 34, 34), '7');
    // the last five minutes
    ringOf(c, { ...oval(236, 48, 34, 34), has: (x, y) => oval(236, 48, 34, 34).has(x, y) && x < 236 && y < 48 && (236 - x) * 1.75 < 48 - y }, oval(236, 48, 27, 27), 'r');
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const r = i % 3 ? 29 : 28;
      const s = i % 3 ? 3 : 5;
      c.rect(Math.round(236 + Math.sin(a) * r - s / 2), Math.round(48 - Math.cos(a) * r - s / 2), s, s, '1');
    }
    c.line(236, 48, 230, 20, '0', 3).line(236, 48, 220, 40, '0', 4).fill(oval(237, 49, 4, 4), '0');
    boards(c, 0, 92, 360, host.dark, 9);
    pitch(c, 101, 43, 'gh', 60);
    c.rect(0, 110, 360, 2, '7');
  }, [
    ['hero-pixel-twinkle', (m) => m.rect(128, 34, 3, 3, '8').rect(302, 62, 3, 3, '8').rect(20, 78, 3, 3, '8')],
    ['hero-pixel-twinkle-delayed', (m) => m.rect(168, 58, 3, 3, '8').rect(338, 36, 3, 3, '8').rect(112, 72, 3, 3, '8')],
  ]),
  people: [
    { who: 7, shirt: 'own', x: 284, footY: 130, action: 'sprint', frame: 1, view: 0, flip: true, faceMood: 'joy' },
    { who: 'star', shirt: 'own', x: 180, footY: 138, action: 'celebrate_airplane', frame: 4, view: 3, faceMood: 'shout' },
  ],
};

export const MATCH_STORY_PHOTOS = {
  keeper_dive: KEEPER_DIVE,
  keeper_knees: KEEPER_KNEES,
  keeper_claim: KEEPER_CLAIM,
  physio_pitch: PHYSIO_PITCH,
  medical_room: MEDICAL_ROOM,
  rehab_pool: REHAB_POOL,
  ex_respect: EX_RESPECT,
  ex_provoke: EX_PROVOKE,
  wall_save: WALL_SAVE,
  wall_block: WALL_BLOCK,
  rain_late: RAIN_LATE,
  clock_late: CLOCK_LATE,
} as const satisfies Record<string, NewsPhoto>;
