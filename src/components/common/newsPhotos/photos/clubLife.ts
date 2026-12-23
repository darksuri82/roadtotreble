import { box, join, oval, poly } from '../../pixelEventScenes/pixelCanvas';
import type { PixelCanvas } from '../../pixelEventScenes/pixelCanvas';
import { scatter } from '../../pixelEventScenes/sceneTypes';
import { BALL, HOUSE, bands, crowd, heads, hostedArt, mesh, photoArt, pitch } from '../photoKit';
import type { HostInks } from '../photoKit';
import type { NewsPhoto } from '../photoTypes';

/** a tree without leaves: a trunk and stubby branches going up on both sides */
function bareTree(c: PixelCanvas, x: number, foot: number, h: number, ink: string, w = 3): void {
  c.rect(x, foot - h, w, h, ink);
  for (let i = 0; i < 5; i++) {
    const y = foot - Math.round(h * (0.38 + i * 0.13));
    const len = Math.round(h * (0.26 - i * 0.035));
    const side = i % 2 ? 1 : -1;
    const from = side > 0 ? x + w - 1 : x;
    c.line(from, y, from + side * len, y - len, ink, 2);
    if (len > 8) c.rect(from + side * (len >> 1), y - len, 2, len >> 1, ink);
  }
}

/** a whole person from behind, `s` is half the width of the head */
function queuer(c: PixelCanvas, x: number, foot: number, s: number, knit = ''): void {
  const top = foot - s * 8;
  const half = s * 2 - 1;
  c.rect(x - s, top + 1, s * 2, s * 2 - 2, '0').rect(x - s + 1, top, s * 2 - 2, s * 2, '0').rect(x - s + 1, top, s * 2 - 2, 1, '4');
  c.rect(x - 1, top + s * 2, 2, 2, '0').rect(x - half + 2, top + s * 2 + 1, half * 2 - 4, 1, '0').rect(x - half + 1, top + s * 2 + 2, half * 2 - 2, 1, '0');
  c.rect(x - half, top + s * 2 + 3, half * 2, s * 2, '0').rect(x - half + 1, top + s * 4 + 3, half * 2 - 2, s * 2 - 3, '0');
  c.rect(x - half + 2, foot - s * 2, s - 1, s * 2, '0').rect(x + half - s - 1, foot - s * 2, s - 1, s * 2, '0');
  if (knit === 'scarf') c.rect(x - s, top + s * 2, s * 2, s - 1, 'P').rect(x + 1, top + s * 3 - 1, s - 1, s * 2, 'P').rect(x + 1, top + s * 5 - 2, s - 1, 2, 'S');
  if (knit === 'hat') c.rect(x - s, top, s * 2, s - 1, 'P').rect(x - s, top + s - 1, s * 2, 1, 'S').rect(x - 1, top - 2, 2, 2, 'S');
}

const CREST = ['0000000000', '0PPPPSSSS0', '0PPPPSSSS0', '0PPPPSSSS0', '0PPPPSSSS0', '0PPPPSSSS0', '.0PPPSSS0.', '.0PPPSSS0.', '..0PPSS0..', '...0000...'];

/** an ordinary morning at the training ground; one of the dummies did not survive it */
const TRAINING_DAY: NewsPhoto = {
  art: photoArt((c) => {
    bands(c, 0, [['4', 30], ['5', 16]]);
    for (const [x, y, w] of [[40, 14, 40], [250, 9, 54]] as const) c.rect(x, y, w, 4, '6').rect(x + 8, y - 3, w - 22, 3, '6');
    for (let i = 0; i < 15; i++) c.fill(oval(i * 27 - 4, 47 - scatter(i, 4, 6), 18, 15), i % 2 ? 'g' : 'h');
    c.rect(0, 50, 360, 8, '3').rect(0, 50, 360, 1, '6');
    for (let x = 4; x < 360; x += 18) c.rect(x, 50, 1, 8, '5');
    pitch(c, 58, 86, 'GH', 90);
    // the trees throw their shade over the far side
    c.tint(join(box(0, 58, 360, 26), ...Array.from({ length: 9 }, (_, i) => oval(i * 46 + 4, 84, 27, 6 + scatter(i, 8, 5)))), { G: 'h', H: 'G' });
    // a small goal
    c.rect(222, 40, 62, 2, '8').rect(222, 40, 2, 30, '8').rect(282, 40, 2, 30, '8');
    mesh(c, [[224, 42], [282, 42], [282, 68], [224, 68]], 6, '6');
    c.rect(0, 74, 360, 1, '7');
    for (const x of [202, 224]) c.rect(x, 80, 10, 24, 'y').rect(x + 2, 74, 6, 7, 'y').rect(x + 4, 104, 2, 4, '0');
    // the third one is flat on its back, with the ball that did it
    c.rect(248, 106, 36, 2, 'h').rect(252, 96, 24, 10, 'y').rect(275, 98, 7, 6, 'y').rect(248, 100, 4, 2, '0').art(262, 89, BALL);
    for (const x of [34, 62, 90, 118]) c.fill(poly([[x, 132], [x + 4, 122], [x + 8, 132]]), 'x').rect(x - 1, 132, 10, 1, '0');
    c.art(168, 116, BALL);
  }),
  people: [
    { who: 'star', shirt: 'own', x: 152, footY: 124, action: 'power_kick', frame: 4, view: 0 },
    { who: 'manager', x: 324, footY: 124, pose: 'arms_crossed_smug' },
  ],
};

/** an exercise bike that looks to the left, `x` its front end and `y` the floor */
function bike(c: PixelCanvas, x: number, y: number): void {
  c.fill(oval(x + 11, y - 13, 11, 11), '0').fill(oval(x + 11, y - 13, 8, 8), '4').fill(oval(x + 11, y - 13, 3, 3), '7');
  c.rect(x, y - 3, 44, 3, '0').rect(x + 11, y - 38, 3, 26, '7').rect(x + 5, y - 40, 13, 3, '0');
  c.rect(x + 12, y - 15, 22, 3, '7').rect(x + 32, y - 30, 3, 28, '7').rect(x + 25, y - 34, 16, 5, '0');
}

const COAT = [
  '..........0000000000..........',
  '.......000SSSSSSSS000.........',
  '....000PPPPSSSSSSPPPP000......',
  '..00PPPPPPPPPSSPPPPPPPPP00....',
  '.0PPPPPPPPPPPSSPPPPPPPPPPP0...',
  '.0PPPPPPPPPPPSSPPPPPPPPPPP0...',
  '0PPPPP0PPPPPPSSPPPPPP0PPPPP0..',
  '0PPPPP0PPPPPPSSPPPPPP0PPPPP0..',
  '0PPPp00PPPPPPSSPPPPPP00pPPP0..',
  '0PPPp00PPPPPPSSPPPPPP00pPPP0..',
  '0PPPp00PPPPPPSSPPPPPP00pPPP0..',
  '0PPPp00PPPPPPSSPPPPPP00pPPP0..',
  '0PPPp00PPPPPPSSPPPPPP00pPPP0..',
  '0PPPp00PPPPPPSSPPPPPP00pPPP0..',
  '0PPPp00PPPPPPSSPPPPPP00pPPP0..',
  '0SSSS00PPPPPPSSPPPPPP00SSSS0..',
  '0SSSS00PPPPPPSSPPPPPP00SSSS0..',
  '.0000.0PPPPPPSSPPPPPP0.0000...',
  '......0PPPPPPSSPPPPPP0........',
  '......0pppppppppppppp0........',
  '......0pppppppppppppp0........',
  '.......00000000000000.........',
];

/** the gym at sunrise: one runs, one bike has become a coat stand */
const GYM: NewsPhoto = {
  art: photoArt((c) => {
    c.rect(0, 0, 360, 144, '2').rect(0, 0, 360, 8, '1');
    // the wide window with the first sun
    c.rect(150, 16, 210, 30, '4').rect(150, 46, 210, 16, '5').rect(150, 62, 210, 20, 'x');
    c.fill(oval(252, 62, 12, 12), 'a');
    for (let i = 0; i < 10; i++) c.tint(oval(160 + i * 24, 82, 17, 10 + scatter(i, 3, 5)), { x: 'h', a: 'h', 5: 'h' });
    c.rect(150, 82, 210, 4, '6').rect(150, 14, 210, 2, '6').rect(146, 14, 4, 72, '6');
    for (const x of [208, 268, 328]) c.rect(x, 16, 3, 66, '2');
    // mirror wall
    c.rect(10, 18, 122, 74, '6').rect(12, 20, 118, 70, '3');
    c.fill(poly([[34, 20], [58, 20], [30, 90], [12, 90], [12, 74]]), '4').fill(poly([[74, 20], [82, 20], [54, 90], [46, 90]]), '4');
    c.rect(90, 40, 40, 28, '5').rect(92, 42, 38, 14, '4').rect(92, 56, 38, 4, '5').rect(92, 60, 38, 6, 'v').rect(108, 42, 2, 24, '3');
    c.rect(0, 100, 360, 44, 'e').rect(0, 98, 360, 2, '1');
    for (const x of [152, 212, 272, 332]) c.fill(poly([[x, 100], [x + 52, 100], [x + 14, 144], [x - 38, 144]]), 'f');
    // the rack
    c.rect(18, 90, 104, 34, '0').rect(20, 92, 100, 13, '1').rect(20, 108, 100, 13, '1');
    for (let j = 0; j < 2; j++) for (let i = 0; i < 5; i++) {
      const x = 23 + i * 19 + j * 2;
      const y = 94 + j * 16;
      c.rect(x, y, 5, 11, j ? '5' : '6').rect(x + 10, y, 5, 11, j ? '5' : '6').rect(x + 5, y + 4, 5, 3, '7');
    }
    // the treadmill
    c.rect(170, 122, 88, 8, '0').rect(172, 122, 76, 2, '3').rect(248, 82, 4, 42, '7').rect(222, 96, 28, 3, '7').rect(238, 76, 16, 9, '0').rect(240, 78, 10, 4, 'y');
    bike(c, 268, 120);
    bike(c, 310, 138);
    // a jacket over the handlebar, the grips stick out of it
    c.art(304, 97, COAT).rect(299, 98, 38, 3, '7').rect(298, 97, 5, 5, '0').rect(333, 97, 5, 5, '0').rect(311, 95, 14, 5, '0').rect(312, 96, 12, 4, 'S');
  }),
  people: [{ who: 'star', shirt: 'own', x: 206, footY: 122, action: 'jog', frame: 1, view: 0, faceMood: 'determined' }],
};

const FAR_BALL = ['.88.', '8868', '8888', '.77.'];

/** the extra shift: the goal is full of balls and the groundsman waits in his door */
const NIGHT_EXTRA: NewsPhoto = {
  art: photoArt((c, f) => {
    bands(c, 0, [['1', 16], ['u', 44], ['v', 26]]);
    const lampsAt = [[84, 32], [160, 26], [252, 32], [330, 26]] as const;
    for (const [x, y] of lampsAt) c.fill(oval(x, y, 19, 13), 'v');
    for (const [x, y] of lampsAt) c.fill(oval(x, y, 12, 8), 'x').rect(x - 1, y, 2, 72 - y, '0').rect(x - 8, y - 4, 16, 7, '0').rect(x - 7, y - 3, 14, 5, 'a');
    for (let i = 0; i < 24; i++) c.fill(oval(i * 16, 72, 11, 5 + scatter(i, 6, 4)), '0');
    c.rect(0, 70, 360, 16, '0');
    c.rect(0, 86, 360, 58, 'g');
    for (let x = 0; x < 360; x += 72) c.rect(x, 86, 36, 58, 'h');
    // the hut, its light on the grass
    c.rect(8, 50, 40, 36, 'e').fill(poly([[2, 52], [10, 42], [46, 42], [54, 52]]), 'd').rect(21, 59, 16, 27, 'y');
    c.rect(27, 62, 4, 7, '0').rect(26, 63, 6, 5, '0').rect(24, 64, 3, 1, '0').rect(28, 69, 2, 1, '0').rect(25, 70, 8, 8, '0').rect(24, 71, 10, 6, '0').rect(25, 78, 3, 8, '0').rect(30, 78, 3, 8, '0');
    c.fill(poly([[21, 86], [37, 86], [48, 97], [24, 97]]), 'f');
    // lamps in the wet grass
    for (const [x] of lampsAt) for (const [y, w, ink] of [[101, 14, 'b'], [106, 11, 'f'], [112, 13, 'f'], [119, 9, 'f'], [127, 6, 'f']] as const) c.rect(x - (w >> 1), y, w, 2, ink);
    c.rect(0, 98, 360, 1, '6');
    // the goal
    c.rect(206, 60, 92, 3, '8').rect(206, 60, 3, 38, '8').rect(295, 60, 3, 38, '8');
    mesh(c, [[209, 63], [295, 63], [295, 97], [209, 97]], 8, '4');
    for (const [x, y] of [[212, 94], [217, 94], [222, 94], [227, 94], [232, 94], [238, 94], [244, 94], [251, 94], [264, 94], [283, 94], [215, 90], [220, 90], [226, 90], [235, 90], [218, 86]] as const) c.art(x, y, FAR_BALL);
    c.art(182, 76, FAR_BALL);
    // the net with the rest of them, tied up and put down in the grass
    const net = (r: number) => join(oval(45, 126, 22 + r, 14 + r), poly([[41 - r, 105], [49 + r, 105], [52 + r, 111], [61 + r, 118], [29 - r, 118], [38 - r, 111]]));
    f.rect(27, 140, 42, 1, '0').fill(net(0), '6').fill(net(-1), 'g');
    for (let y = 105; y < 140; y++) for (let x = 23; x < 68; x++) if (net(-1).has(x, y) && ((x + y) % 9 === 0 || (x - y + 900) % 9 === 0)) f.px(x, y, '5');
    for (const [x, y] of [[41, 109], [32, 116], [42, 117], [51, 116], [26, 124], [36, 124], [46, 125], [56, 123], [31, 131], [41, 132], [51, 131]] as const) f.art(x, y, BALL);
    f.rect(42, 102, 6, 3, '6').line(48, 103, 56, 107, '6').line(41, 103, 35, 108, '6');
  }),
  people: [{ who: 'star', shirt: 'own', x: 124, footY: 134, action: 'power_kick', frame: 2, view: 4 }],
};

const DOG = [
  '................00000.........',
  '.00............0dd7770........',
  '0770..........0ddd777700......',
  '0770..........0ddd777077700...',
  '.0770.........0dd77777777000..',
  '..07700000000007777777777770..',
  '...0777777777777777PP7yyyyy0..',
  '...07ddddd777777777PP0yyyyyy0.',
  '...07ddddd7777777777770yyyyyy0',
  '...0777777777777777770yyyyyyy0',
  '..077776666666667777770yyyyyy0',
  '..07777000000000677700yyyyyyy0',
  '.0777077000....00677000yyyyy0.',
  '077700.0770.....0777000yyyy0..',
  '0770....0770.....0770...0000..',
  '.00......00.......00..........',
];

const BREATH = ['...77..', '.777777', '7777777', '.777777', '...77..'];

/** a run in the morning mist, behind a dog that has stolen a bib */
const JOG_MIST: NewsPhoto = {
  art: photoArt((c) => {
    bands(c, 0, [['3', 22], ['4', 24], ['5', 40]]);
    for (const [x, h] of [[44, 46], [88, 54], [176, 56], [214, 44], [262, 52], [346, 48]] as const) bareTree(c, x, 86, h, '4', 2);
    for (const [x, h] of [[12, 84], [130, 78], [300, 90]] as const) bareTree(c, x, 92, h, '2', 5);
    // the mist hides the feet of the trees and lies on the wet grass
    c.rect(0, 86, 360, 58, 'g').rect(0, 98, 360, 14, 'h').rect(0, 126, 360, 18, 'h');
    c.rect(0, 82, 360, 4, '6');
    for (const [x, y, w] of [[24, 78, 62], [140, 77, 50], [306, 78, 70]] as const) c.fill(oval(x, y + 2, w, 3), '6');
    for (const [x, w] of [[70, 84], [212, 60], [330, 74]] as const) c.fill(oval(x, 87, w, 4), '5');
    for (let i = 0; i < 26; i++) c.rect(scatter(i, 5, 356), 94 + scatter(i, 9, 48), 4, 1, i % 3 ? '4' : '5');
    c.rect(0, 137, 360, 2, '6');
    c.rect(300, 126, 26, 1, 'g').art(298, 110, DOG);
  }, [
    ['hero-pixel-twinkle', (c) => { c.art(64, 83, BREATH).art(193, 82, BREATH); }],
    ['hero-pixel-twinkle-delayed', (c) => { c.art(127, 92, BREATH).art(258, 91, BREATH); }],
  ]),
  people: [
    { who: 3, shirt: 'ours', x: 46, footY: 118, action: 'jog', frame: 4, view: 0 },
    { who: 6, shirt: 'ours', x: 108, footY: 126, action: 'jog', frame: 1, view: 0 },
    { who: 8, shirt: 'ours', x: 174, footY: 118, action: 'jog', frame: 4, view: 0 },
    { who: 'star', shirt: 'own', x: 238, footY: 126, action: 'sprint', frame: 1, view: 0, faceMood: 'shout' },
  ],
};

/** snow: he has shovelled himself a strip, the snowman keeps goal */
const SNOW_TRAINING: NewsPhoto = {
  art: {
    ...photoArt((c) => {
      bands(c, 0, [['2', 24], ['3', 22]]);
      for (const [x, h] of [[24, 46], [92, 40], [150, 48], [186, 36], [336, 50]] as const) bareTree(c, x, 50, h, '1', 4);
      c.rect(0, 38, 360, 24, '1').rect(0, 36, 360, 3, '7').rect(0, 62, 360, 82, '5').rect(0, 62, 360, 11, '4');
      // evening shade in the corners
      c.fill(poly([[0, 112], [62, 120], [100, 144], [0, 144]]), '4').fill(poly([[360, 84], [318, 102], [296, 144], [360, 144]]), '4');
      for (const [x, y, w] of [[14, 80, 34], [120, 78, 28], [326, 80, 18]] as const) c.rect(x, y, w, 1, '6');
      // the cleared strip with its banks
      c.fill(poly([[56, 144], [208, 62], [320, 62], [266, 144]]), '7');
      c.fill(poly([[68, 144], [218, 62], [308, 62], [252, 144]]), 'h');
      c.fill(poly([[130, 144], [248, 62], [278, 62], [190, 144]]), 'G');
      // the goal and its keeper, a cone for a hat
      c.rect(214, 20, 96, 3, '8').rect(214, 20, 3, 43, '8').rect(307, 20, 3, 43, '8');
      mesh(c, [[217, 23], [307, 23], [307, 62], [217, 62]], 8, '4');
      c.line(254, 47, 240, 39, 'f', 2).line(270, 47, 284, 39, 'f', 2).rect(235, 34, 7, 7, 'y').rect(282, 34, 7, 7, 'y');
      c.fill(oval(262, 58, 12, 9), '8').fill(oval(262, 47, 9, 7), '8').fill(oval(262, 37, 6, 6), '8').rect(252, 66, 20, 1, '6');
      c.fill(poly([[258, 32], [261, 24], [263, 24], [266, 32]]), 'x').rect(256, 32, 12, 1, 'x');
      c.rect(259, 36, 2, 2, '0').rect(264, 36, 2, 2, '0').rect(261, 39, 5, 1, 'x');
      for (const y of [45, 51, 57]) c.rect(261, y, 2, 2, '0');
      // the shovel in its heap
      c.rect(102, 80, 3, 28, 'f').rect(97, 78, 13, 3, 'f').rect(98, 104, 11, 8, '2').fill(oval(103, 114, 15, 5), '7');
      for (let i = 0; i < 11; i++) c.rect(4 + i * 8, 104 - i + (i % 2) * 5, 4, 2, '4');
      c.art(172, 114, BALL, { inks: { 8: 'o', 7: 'o' } });
    }),
    palette: { ...HOUSE, o: '#d9803a' },
  },
  people: [{ who: 'star', shirt: 'own', x: 148, footY: 124, action: 'power_kick', frame: 1, view: 0 }],
  when: (_, at) => at.competition === 'league' && at.round >= 15 && at.round <= 25,
};

const SCHOOL_BAG = [
  '............yy...',
  '............yy...',
  '.....0000...yb...',
  '....0....0..yy...',
  '..0000000000000..',
  '.0ccccccccccccc0.',
  '.0ccccccccccccc0.',
  '.0ccccccccccccc0.',
  '.0ccccccccccccc0.',
  '.0cccc0aaa0cccc0.',
  '.0xxxx0aaa0xxxx0.',
  '.0xxxxxxxxxxxxx0.',
  '.0xx000000000xx0.',
  '.0xx0ccccccc0xx0.',
  '.0xx0ccccccc0xx0.',
  '.0xx000000000xx0.',
  '.0xxxxxxxxxxxxx0.',
  '..0000000000000..',
];

/** out of the dark at the bright pitch: his first day, his school bag waits at the wall */
const YOUTH_TUNNEL: NewsPhoto = {
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, '1');
    c.fill(poly([[0, 0], [360, 0], [272, 20], [120, 20]]), '0');
    c.fill(poly([[0, 0], [120, 20], [120, 98], [0, 136]]), '2');
    c.fill(poly([[0, 136], [120, 98], [272, 98], [360, 130], [360, 144], [0, 144]]), '3');
    c.fill(poly([[130, 98], [262, 98], [320, 144], [72, 144]]), '5');
    // one stripe along the walls, one lamp
    c.fill(poly([[0, 62], [120, 58], [120, 64], [0, 78]]), 'p').fill(poly([[272, 58], [360, 61], [360, 75], [272, 64]]), 'p');
    c.fill(poly([[172, 4], [220, 4], [212, 11], [180, 11]]), 'a');
    // outside
    c.rect(120, 20, 152, 18, '5').rect(120, 38, 152, 6, '6').rect(120, 44, 152, 24, '2');
    crowd(c, 122, 46, 148, 20, 'PPS654', 12);
    c.rect(120, 68, 152, 5, '0').rect(120, 69, 152, 3, 'P').rect(120, 73, 152, 25, 'H');
    c.rect(156, 73, 36, 25, 'G').rect(228, 73, 36, 25, 'G').rect(120, 88, 152, 2, '8');
    c.rect(116, 18, 4, 82, '4').rect(272, 18, 4, 82, '3').rect(116, 16, 160, 4, '4').rect(116, 98, 160, 3, '7');
    f.art(84, 103, SCHOOL_BAG);
  }),
  // our manager walks out only with a boy of ours
  people: ({ playerAge }) => playerAge === undefined
    ? [{ who: 'star', shirt: 'own', x: 172, footY: 130, action: 'idle', frame: 2, view: 4 }, { who: 'manager', x: 220, footY: 130, facing: 'back' }]
    : [{ who: 'star', shirt: 'own', x: 192, footY: 130, action: 'idle', frame: 2, view: 4 }],
};

const JACKET = [
  '......00SSSS00......',
  '...000PPPSSPPP000...',
  '.00PPPPPPSSPPPPPP00.',
  '0PPPPPPPPSSPPPPPPPP0',
  '0PPPp0PPPSSPPP0pPPP0',
  '0PPp00PPPSSPPP00pPP0',
  '0PP0.0PPPSSPPP0.0PP0',
  '0SS0.0PPPSSPPP0.0SS0',
  '.00..0PPPSSPPP0..00.',
  '.....0pppSSppp0.....',
  '......00000000......',
];

/** flat on the grass, the legs to the right */
const TROUSERS = [
  '............0000000.',
  '.000000000000777777.',
  '05333777777773333330',
  '05333333333333333330',
  '05333333333330000000',
  '0533333000000.......',
  '05333333000000000...',
  '05333333333333333000',
  '05333333333333333330',
  '05333777777777777770',
  '.000000000000000000.',
];

const ARROW = [
  '......1......',
  '.....111.....',
  '....11111....',
  '...1111111...',
  '..111111111..',
  '.11111111111.',
  '....11111....',
  '....11111....',
  '....11111....',
  '....11111....',
  '....11111....',
  '....11111....',
];

/** he may come on: the board says so, his tracksuit lies on the way from the bench */
const SUB_BOARD: NewsPhoto = {
  art: {
    ...photoArt((c, f) => {
      c.rect(0, 0, 360, 52, '1');
      crowd(c, 0, 2, 360, 46, 'PPS654', 9, 56);
      c.rect(0, 50, 360, 2, '5').rect(0, 52, 360, 14, '3').rect(0, 66, 360, 2, '0');
      pitch(c, 68, 76, 'GH', 80);
      // the bench
      c.rect(14, 34, 132, 50, '0').rect(10, 30, 140, 5, '6').rect(16, 35, 128, 47, '2');
      for (let i = 0; i < 6; i++) c.rect(21 + i * 21, 52, 16, 14, '4').rect(21 + i * 21, 67, 16, 5, '5').rect(27 + i * 21, 72, 4, 11, '0');
      c.fill(poly([[14, 84], [146, 84], [176, 92], [40, 92]]), 'h');
      // jacket, then trousers, on the way from the bench to the line
      c.rect(118, 104, 11, 1, 'g').art(112, 93, JACKET).rect(143, 115, 18, 1, 'g').art(142, 104, TROUSERS);
      c.rect(0, 127, 360, 3, '8');
      // the board in his hands: one off, one on
      f.rect(228, 89, 36, 20, '0').rect(228, 89, 36, 1, '5').rect(245, 91, 2, 16, '3');
      f.art(230, 93, [...ARROW].reverse(), { inks: { 1: 'r' } }).art(249, 93, ARROW, { inks: { 1: 'z' } });
    }),
    palette: { ...HOUSE, z: '#5fc27e' },
  },
  people: [
    { who: 'star', shirt: 'own', x: 190, footY: 124, action: 'story_sub_on_ready_hop', frame: 2, view: 1, faceMood: 'determined' },
    { who: 12, shirt: 'official', x: 246, footY: 124, action: 'react_arms_appeal', frame: 1, view: 3 },
  ],
};

/** the smallest supporter from behind, as far as the father's head does not hide him */
const CHILD = [
  '..........0000..........',
  '.........0SSSS0.........',
  '.........0SSSS0.........',
  '........00000000........',
  '.......0PPPPPPPP0.......',
  '......0PPPPPPPPPP0..000.',
  '......0PPPPPPPPPP0.0xxx0',
  '......0SSSSSSSSSS0.0xxx0',
  '......0SSSSSSSSSS0.0xxx0',
  '......0dddddddddd0.05550',
  '......0dddddddddd005550.',
  '.......0dddddddd0.05550.',
  '........00xxxx00005550..',
  '.......05555555505550...',
  '......055555555555550...',
  '.....0555555555555500...',
  '....0555055555555550....',
  '...0555055555555550.....',
  '...0555055555555550.....',
  '...0555055555555550.....',
  '...0555055555555550.....',
  '...0555055555555550.....',
  '...0555055555555550.....',
  '...0555055555555550.....',
  '...0xxx055555555550.....',
  '...0xxx055555555550.....',
  '......055555555550......',
  '......055555555550......',
  '......055555555550......',
  '......055555555550......',
];

const CHILD_LEG = [
  '....000.',
  '...04440',
  '..044444',
  '.0444444',
  '.044444.',
  '.04444..',
  '.04444..',
  '.04444..',
  '.04444..',
  '.04444..',
  '.04444..',
  '.04444..',
  '.04444..',
  '.04444..',
  '.07777..',
  '.077777.',
  '..00000.',
];

/** over the parents' fence at the academy */
const ACADEMY: NewsPhoto = {
  art: photoArt((c, f) => {
    bands(c, 0, [['4', 34], ['5', 10]]);
    for (let i = 0; i < 9; i++) c.fill(oval(i * 26, 40 - scatter(i, 2, 5), 18, 12), i % 2 ? 'g' : 'h');
    // the wall they have painted themselves
    c.rect(0, 40, 232, 36, '2').rect(0, 40, 232, 2, '6');
    for (let i = 0; i < 6; i++) {
      const x = 12 + i * 37;
      c.fill(poly([[x, 47], [x + 18, 47], [x + 18, 58], [x + 9, 67], [x, 58]]), i % 2 ? 'S' : 'P').fill(poly([[x + 9, 47], [x + 18, 47], [x + 18, 58], [x + 9, 67]]), i % 2 ? 'P' : 'S');
    }
    // the brick house
    c.rect(232, 10, 128, 66, 'c').rect(228, 6, 132, 5, 'd').rect(232, 41, 128, 2, 'x');
    for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) c.rect(242 + i * 31, 20 + j * 30, 18, 15, '0').rect(243 + i * 31, 21 + j * 30, 16, 13, (i + j) % 3 ? '3' : 'y');
    pitch(c, 76, 68, 'GH', 64);
    c.tint(join(poly([[200, 76], [360, 76], [360, 112], [140, 112]]), box(0, 76, 360, 7), box(0, 122, 360, 22)), { G: 'h', H: 'G' });
    c.rect(0, 88, 360, 1, '7');
    for (const x of [70, 312]) { c.rect(x, 70, 36, 2, '8').rect(x, 70, 2, 19, '8').rect(x + 34, 70, 2, 19, '8'); mesh(c, [[x + 2, 72], [x + 34, 72], [x + 34, 88], [x + 2, 88]], 5, '6'); }
    c.art(216, 109, BALL);
    // a little one with a balloon, on the shoulders of the second father
    f.rect(48, 28, 1, 52, '7').fill(oval(48, 19, 9, 10), '0').fill(oval(48, 19, 8, 9), 'P').rect(44, 13, 2, 4, '+');
    f.art(26, 74, CHILD);
    heads(f, [[8, 114], [38, 103], [318, 112], [346, 105]]);
    f.art(26, 99, CHILD_LEG).art(42, 99, CHILD_LEG, { flip: true });
    f.rect(0, 128, 360, 3, '6').rect(0, 131, 360, 1, '0');
    for (let x = 12; x < 360; x += 48) f.rect(x, 128, 3, 16, '6');
  }),
  people: [
    { who: 5, shirt: 'bib', x: 140, footY: 117, action: 'slip_sit_fall', frame: 4, view: 0 },
    { who: 'star', shirt: 'own', x: 198, footY: 117, action: 'dribble_run', frame: 1, view: 0, faceMood: 'joy' },
    { who: 14, shirt: 'bib', x: 262, footY: 117, action: 'react_hands_on_head', frame: 4, view: 3 },
  ],
};

/** the deal is on the table; the mascot has a seat on the board */
const BOARDROOM_DEAL: NewsPhoto = {
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, '2').rect(0, 0, 360, 8, '1');
    // the city by day
    c.rect(30, 12, 300, 26, '4').rect(30, 38, 300, 50, '5');
    for (const [x, y, w, ink] of [[36, 52, 24, '4'], [60, 34, 22, '3'], [96, 56, 22, '4'], [118, 42, 20, '3'], [136, 62, 14, '4'], [204, 54, 16, '4'], [222, 30, 24, '3'], [252, 50, 22, '4'], [284, 40, 20, '3'], [306, 58, 22, '4']] as const) {
      c.rect(x, y, w, 88 - y, ink);
      for (let j = y + 4; j < 84; j += 8) for (let i = x + 4; i < x + w - 4; i += 6) c.rect(i, j, 3, 4, ink === '3' ? '4' : '5');
    }
    for (const x of [30, 90, 150, 210, 270, 329]) c.rect(x, 12, 3, 76, '6');
    c.rect(30, 10, 302, 2, '6').rect(30, 88, 302, 3, '6');
    c.rect(0, 100, 360, 44, '3').rect(0, 98, 360, 2, '1');
    // the long table, the window shines in it
    f.fill(poly([[134, 100], [226, 100], [326, 144], [34, 144]]), 'e').rect(134, 98, 92, 2, 'b');
    f.fill(poly([[154, 100], [206, 100], [244, 144], [116, 144]]), 'f');
    // chairs
    for (const [x, y, w, h] of [[104, 96, 20, 24], [62, 106, 30, 38], [236, 96, 20, 24], [268, 106, 30, 38]] as const) f.rect(x, y, w, h, '0').rect(x + 2, y + 2, w - 4, h - 4, '1').rect(x + 1, y - 1, w - 2, 1, '5');
    // the bear on the board
    f.fill(oval(268, 79, 6, 6), 'f').fill(oval(298, 79, 6, 6), 'f').rect(266, 77, 3, 3, 'e').rect(297, 77, 3, 3, 'e').fill(oval(283, 92, 17, 16), 'f').rect(278, 76, 10, 1, 'b');
    f.rect(270, 103, 26, 5, 'P');
    for (const x of [273, 281, 289]) f.rect(x, 103, 4, 5, 'S');
    // two folders, tied and sealed
    f.fill(poly([[107, 121], [138, 121], [130, 139], [95, 139]]), '0').fill(poly([[109, 122], [136, 122], [128, 138], [97, 138]]), 'P').fill(poly([[104, 129], [133, 129], [131, 132], [102, 132]]), 'S').fill(oval(118, 131, 5, 4), 'S').rect(116, 130, 4, 2, '6');
    f.fill(poly([[222, 121], [253, 121], [265, 139], [230, 139]]), '0').fill(poly([[224, 122], [251, 122], [263, 138], [232, 138]]), '7').fill(poly([[227, 129], [256, 129], [258, 132], [229, 132]]), 'y').fill(oval(243, 131, 5, 4), 'y').rect(241, 130, 4, 2, 'b');
    // the model of the ground under glass
    f.rect(150, 134, 60, 5, 'd').rect(150, 134, 60, 1, 'b').fill(oval(180, 129, 25, 7), '4').fill(oval(180, 126, 25, 7), '7').fill(oval(180, 126, 19, 4), '2').fill(oval(180, 127, 15, 3), 'H');
    f.frame(152, 112, 56, 22, '6').rect(156, 115, 2, 10, '8').rect(159, 115, 1, 6, '8');
  }),
  people: [{ who: 'manager', x: 180, footY: 116, expression: 'cheer_grin', shadow: false }],
};

const WORKER = [
  '....yyyyy....',
  '...yyyyyyy...',
  '...yyyyyyyy..',
  '....xxxxx....',
  '....0xxx0....',
  '..00000000...',
  'xx0yy0yy00...',
  '..00yy0yy0...',
  '...0yyyyy0...',
  '...0aaaaa0...',
  '...0yyyyy0...',
  '...0000000...',
];

/** the last piece of the new sign hangs on the hook */
const SIGN_LIFT: NewsPhoto = {
  art: photoArt((c) => {
    bands(c, 0, [['3', 20], ['4', 36], ['5', 28], ['x', 40]]);
    // houses down the road
    for (const [x, y, w] of [[0, 84, 26], [26, 92, 22], [48, 78, 24]] as const) c.rect(x, y, w, 40, '1').rect(x + 4, y + 8, 5, 6, 'b').rect(x + 14, y + 8, 5, 6, '3');
    c.rect(0, 120, 360, 24, '2').rect(0, 118, 360, 2, '5');
    // the front of the ground
    c.rect(72, 34, 288, 84, '2').rect(66, 28, 294, 6, '5').rect(66, 28, 294, 1, '7').rect(72, 92, 288, 26, 'c').rect(72, 90, 288, 2, '5');
    for (let x = 76; x < 360; x += 24) c.rect(x, 34, 2, 56, '3');
    for (let x = 88; x < 360; x += 34) c.rect(x, 97, 22, 21, '0').rect(x + 1, 98, 20, 20, '1').rect(x + 11, 98, 1, 20, '4');
    // the sign, still one piece short
    c.rect(90, 44, 176, 36, '0').rect(92, 46, 172, 32, 'P').rect(94, 48, 168, 28, 'p');
    for (const [x, w] of [[102, 20], [128, 9], [143, 24], [173, 16], [195, 20]] as const) c.rect(x, 53, w, 19, 'S');
    c.rect(228, 53, 26, 19, '0').rect(229, 54, 24, 17, '1');
    // crane arm, rope, last piece
    c.rect(0, 3, 252, 2, 'y').rect(0, 11, 252, 2, 'b');
    for (let x = 0; x < 236; x += 16) c.line(x, 11, x + 8, 5, 'b', 2).line(x + 8, 5, x + 16, 11, 'b', 2);
    c.rect(238, 13, 6, 4, '0').rect(240, 17, 2, 6, '0').line(240, 22, 230, 28, '0').line(241, 22, 251, 28, '0');
    c.rect(227, 28, 28, 21, '0').rect(228, 29, 26, 19, 'S');
    // scissor lift
    c.rect(276, 134, 64, 6, 'b').rect(282, 138, 10, 5, '0').rect(324, 138, 10, 5, '0');
    for (const y of [88, 103, 118]) c.line(284, y, 330, y + 15, '7', 3).line(284, y + 15, 330, y, '7', 3);
    for (const x of [286, 322]) c.rect(x, 70, 7, 9, '4').rect(x + 3, 74, 1, 5, '2').rect(x, 79, 3, 5, '0').rect(x + 4, 79, 3, 5, '0');
    c.rect(272, 84, 72, 4, 'b').rect(272, 70, 72, 2, 'y');
    for (const x of [272, 307, 342]) c.rect(x, 70, 2, 14, 'y');
    c.art(282, 58, WORKER).art(318, 58, WORKER, { flip: true });
    // his mate holds the line, he holds his tea
    c.line(281, 64, 255, 44, '7').rect(331, 62, 5, 6, '8').rect(336, 63, 2, 3, '8').rect(332, 58, 1, 3, '6').rect(334, 56, 1, 3, '6');
    // somebody has stopped to look
    c.rect(26, 141, 22, 2, '0');
    queuer(c, 36, 142, 4, 'hat');
  }),
};

/** the last tickets: one shutter is coming down already */
const TICKET_WINDOW: NewsPhoto = {
  art: photoArt((c) => {
    bands(c, 0, [['u', 30], ['v', 22], ['x', 40]]);
    // the ground behind, a mast without light
    c.fill(poly([[150, 62], [214, 40], [340, 40], [360, 46], [360, 92], [150, 92]]), '1').rect(214, 38, 128, 3, '4');
    for (let x = 222; x < 350; x += 14) c.rect(x, 50, 7, 26, '2');
    c.rect(200, 14, 4, 40, '0').rect(192, 8, 20, 9, '0');
    c.rect(0, 92, 360, 52, '3').rect(0, 90, 360, 2, '4');
    // the ticket office
    c.rect(0, 28, 182, 64, 'c').rect(0, 20, 188, 6, 'd');
    for (let i = 0; i < 12; i++) c.rect(i * 17 - 14, 26, 17, 9, i % 2 ? 'S' : 'P').rect(i * 17 - 14, 35, 17, 1, '0');
    for (const x of [44, 104]) c.rect(x, 42, 40, 36, '0').rect(x + 2, 44, 36, 32, 'a').rect(x - 2, 76, 44, 4, 'f');
    // she still sells, he already pulls the shutter down
    c.rect(60, 52, 8, 10, '0').rect(59, 53, 10, 8, '0').rect(58, 55, 12, 4, '0').rect(62, 62, 4, 2, '0').rect(56, 65, 16, 11, '0').rect(58, 64, 12, 1, '0');
    for (let y = 44; y < 64; y += 5) c.rect(106, y, 36, 4, '6').rect(106, y + 4, 36, 1, '0');
    c.rect(123, 64, 1, 7, '0').rect(122, 71, 3, 3, '0');
    for (const x of [16, 154]) c.rect(x, 46, 22, 30, '0').rect(x + 1, 47, 20, 28, '7').art(x + 6, 55, CREST);
    c.fill(poly([[44, 92], [84, 92], [96, 104], [32, 104]]), 'f').fill(poly([[104, 92], [144, 92], [156, 104], [92, 104]]), 'e');
    // the queue goes out to the right and comes back
    c.rect(96, 96, 236, 2, '5');
    for (const [x, knit, s] of [[70, '', 3], [90, 'scarf', 3], [107, '', 3], [122, 'hat', 2], [137, '', 3], [157, 'scarf', 3], [174, '', 3], [194, 'hat', 3], [211, '', 2], [226, 'scarf', 3], [246, '', 3], [264, 'hat', 3], [283, '', 3], [299, 'scarf', 2], [315, '', 3], [334, 'hat', 3]] as const) queuer(c, x, 109, s, knit);
    // and those right before us
    heads(c, [[24, 108], [70, 113], [226, 111], [276, 106], [330, 112]]);
    c.rect(64, 112, 12, 5, 'P').rect(65, 111, 10, 1, 'P').rect(64, 117, 12, 2, 'S').rect(68, 107, 4, 4, 'S');
    c.rect(270, 116, 12, 5, 'P').rect(277, 121, 5, 16, 'P').rect(277, 126, 5, 3, 'S').rect(277, 133, 5, 3, 'S').rect(273, 116, 3, 5, 'S');
    // one has sat here since the morning, his bed is rolled up already
    c.rect(141, 104, 10, 11, '0').rect(140, 106, 12, 7, '0').rect(143, 103, 6, 1, '2').rect(144, 115, 4, 2, '0').rect(136, 117, 20, 3, '0').rect(133, 119, 26, 4, '0');
    c.rect(128, 120, 5, 14, '0').rect(159, 120, 5, 14, '0').rect(124, 131, 9, 3, 'b').rect(159, 131, 9, 3, 'b');
    c.rect(135, 138, 2, 6, '6').rect(155, 138, 2, 6, '6');
    c.rect(131, 121, 30, 17, '0').rect(133, 122, 26, 15, 'P').rect(138, 122, 5, 15, 'S').rect(149, 122, 5, 15, 'S');
    c.rect(178, 128, 25, 14, '0').rect(180, 129, 22, 12, 'v').rect(191, 129, 3, 12, '0').fill(oval(180, 135, 7, 7), '0').fill(oval(180, 135, 6, 6), 'x').fill(oval(180, 135, 4, 4), 'v').fill(oval(180, 135, 2, 2), 'x');
  }),
};

const PIGEON = [
  '...6666...........',
  '..666666..........',
  '.y660666..........',
  '..666666..........',
  '..vvv666666.......',
  '..vvv6777777766...',
  '..66677777777766..',
  '..6667744774476666',
  '...666777777766666',
  '....66666666..666.',
  '......66666.......',
  '......x...x.......',
];

function scarf(c: PixelCanvas, host: HostInks, x: number, y: number, w: number, h: number): void {
  const m = x + (w >> 1);
  c.rect(x + 2, y + h, 3, 11, '0').rect(x + w - 5, y + h, 3, 11, '0').rect(m - 4, y + h + 2, 8, 7, '0').rect(m - 3, y + h + 2, 6, 1, '3').rect(x + 2, y + h + 9, w - 4, 3, '0').rect(x, y, w, h, host.main);
  for (let i = 6; i < w - 5; i += 12) c.rect(x + i, y, 6, h, host.trim);
  c.rect(x + 2, y + h - 1, 3, 2, 'x').rect(x + w - 5, y + h - 1, 3, 2, 'x');
}

/** the wall of scarves behind the goal; the pigeon has seen it all before */
const FULL_HOUSE: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    c.rect(0, 0, 360, 144, '1');
    crowd(c, 0, 0, 360, 102, host.crowd, 6, 9);
    let n = 0;
    for (const [y, h, w, gap] of [[4, 5, 24, 12], [22, 6, 28, 14], [42, 7, 32, 16], [64, 8, 36, 18]] as const)
      for (let x = -scatter(y, 3, 24); x < 360; x += w + gap) scarf(c, host, x, y + scatter(n++, 7, 2) * 2, w, h);
    // three men, one scarf
    scarf(c, host, -20, 88, 40, 9);
    scarf(c, host, 38, 87, 128, 9);
    for (const x of [90, 114]) c.rect(x, 96, 3, 10, '0');
    for (const x of [68, 136]) c.rect(x - 4, 99, 9, 8, '0');
    for (const x of [190, 250, 310]) scarf(c, host, x, 88, 42, 9);
    c.rect(0, 106, 360, 8, '0').rect(0, 107, 360, 5, host.dark);
    pitch(c, 114, 30, 'gh', 48);
    f.rect(24, 118, 312, 4, '8').rect(24, 118, 4, 26, '8').rect(332, 118, 4, 26, '8');
    mesh(f, [[28, 122], [332, 122], [332, 144], [28, 144]], 10, '5');
    f.art(230, 106, PIGEON);
  }, [['hero-pixel-twinkle', (c) => { for (const [x, y] of [[62, 15], [214, 35], [330, 57]] as const) c.rect(x - 1, y, 3, 1, '8').rect(x, y - 1, 1, 3, '8'); }]]),
};

export const CLUB_LIFE_PHOTOS = {
  training_day: TRAINING_DAY,
  gym: GYM,
  night_extra: NIGHT_EXTRA,
  jog_mist: JOG_MIST,
  snow_training: SNOW_TRAINING,
  youth_tunnel: YOUTH_TUNNEL,
  sub_board: SUB_BOARD,
  academy: ACADEMY,
  boardroom_deal: BOARDROOM_DEAL,
  sign_lift: SIGN_LIFT,
  ticket_window: TICKET_WINDOW,
  full_house: FULL_HOUSE,
} as const satisfies Record<string, NewsPhoto>;
