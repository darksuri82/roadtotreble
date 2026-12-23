import { box, capsule, join, oval, poly } from '../../pixelEventScenes/pixelCanvas';
import type { PixelCanvas } from '../../pixelEventScenes/pixelCanvas';
import { scatter } from '../../pixelEventScenes/sceneTypes';
import { BALL, bands, crowd, heads, hostedArt, lamps, mesh, mini, photoArt, pitch, scoreCells } from '../photoKit';
import type { NewsPhoto } from '../photoTypes';

const PIGEON = [
  '..66.......',
  '.6066......',
  'x6665......',
  '..5566677..',
  '..55667777.',
  '...55666777',
  '....5555.66',
  '....x.x....',
];

const PAPER_PLANE = [
  '888...............',
  '.888888...........',
  '..888888888.......',
  '...888888888888...',
  '....66666666666688',
  '...777777777777...',
  '..777777777.......',
  '.777777...........',
  '777...............',
];

const BOOT = [
  '..00.......',
  '.0880......',
  '.08870.....',
  '.088770000.',
  '.0888777780',
  '.0777777770',
  '..0.00.0.0.',
];

/** a walker from behind in a dark coat, about as tall as the manager; a child is `tall` 30 */
function walker(c: PixelCanvas, x: number, footY: number, step: -1 | 1, ink = '0', tall = 50): void {
  const k = tall / 50;
  const part = (dx: number, up: number, w: number, h: number) => c.rect(Math.round(x + dx * k), Math.round(footY - up * k), Math.max(2, Math.round(w * k)), Math.max(1, Math.round(h * k)), ink);
  part(-5, 50, 10, 12);
  part(-6, 48, 12, 7);
  part(-8, 37, 16, 4);
  part(-10, 35, 20, 12);
  part(-11, 25, 22, 13);
  part(-8, 13, 7, step > 0 ? 9 : 13);
  part(1, 13, 7, step < 0 ? 9 : 13);
}

/** an open umbrella; `y` is the lower edge of the cloth */
function umbrella(c: PixelCanvas, x: number, y: number, rx: number, ry: number, [cloth, panel, rim]: string): void {
  c.rect(x - 1, y - ry - 3, 2, 4, rim);
  for (let up = 0; up < ry; up++) {
    const half = Math.round(rx * Math.sqrt(1 - (up / ry) ** 2));
    for (let i = -half; i < half; i++) {
      // four panels that meet at the top, and a scallop under each
      const at = ((i + 0.5 + half) / half) * 2;
      if (up < 3 && up < 3 * (1 - ((at % 1) * 2 - 1) ** 2)) continue;
      c.px(x + i, y - up - 1, i < 2 - half || i > half - 3 || up === ry - 1 ? rim : Math.floor(at) % 2 ? panel : cloth);
    }
  }
}

/** over the backs of the press */
const PRESS_BACKS: NewsPhoto = {
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, '2');
    c.rect(72, 8, 216, 90, 'p');
    for (let j = 0; j < 4; j++) for (let i = 0; i < 9; i++) if ((i + j) % 2 === 0 && !(i === 4 && j === 2)) c.rect(78 + i * 24, 12 + j * 17, 16, 10, 'P').rect(82 + i * 24, 15 + j * 17, 8, 4, 'S');
    c.rect(70, 6, 220, 2, '5').rect(70, 6, 2, 92, '5').rect(288, 6, 2, 92, '5');
    for (const x of [20, 324]) c.rect(x + 7, 24, 2, 80, '0').rect(x, 14, 16, 12, '0').rect(x + 2, 16, 12, 8, 'a');
    f.rect(88, 84, 184, 26, 'e').rect(88, 84, 184, 2, 'f').rect(92, 90, 176, 1, 'd').rect(88, 110, 184, 4, '1');
    for (const x of [140, 154, 166, 196, 210]) f.rect(x, 74, 1, 10, '0').rect(x - 1, 70, 4, 5, x === 210 ? 'y' : '6');
    f.rect(232, 74, 5, 10, '5').rect(233, 72, 3, 2, '8');
    heads(f, [[24, 100], [60, 108], [104, 104], [146, 112], [196, 114], [240, 106, 'one'], [286, 110], [326, 102], [354, 112]]);
    // one of them has a question, pencil in his fist
    f.rect(228, 87, 2, 6, 'y').rect(228, 86, 2, 1, 'd');
  }),
  people: [{ who: 'manager', x: 180, footY: 106, expression: 'grim', shadow: false }],
};

/** the bench after the whistle: only a pigeon has stayed */
const DUGOUT_LOSS: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    bands(c, 0, [['1', 30], ['2', 34]]);
    // a stand that has gone home
    for (let j = 0; j < 7; j++) for (let i = 0; i < 46; i++) c.rect(i * 8 + (j % 2) * 2, 8 + j * 8, 5, 4, scatter(j * 46 + i, 3, 9) ? host.dark : '3');
    c.rect(0, 64, 360, 48, '2').rect(0, 64, 360, 6, '3').rect(0, 64, 360, 1, '5');
    // the wall between the seats and the grass
    for (let x = 22; x < 360; x += 44) c.rect(x, 70, 1, 40, '1');
    c.rect(0, 84, 360, 14, '1').rect(0, 86, 360, 10, '3');
    for (let x = 8; x < 360; x += 44) c.rect(x, 90, 20, 2, '5');
    pitch(c, 112, 32, 'gh', 72);
    c.rect(0, 110, 360, 3, '5').rect(0, 124, 360, 1, '7');
    // the shelter, from the side of the pitch
    c.rect(60, 38, 240, 74, '1').rect(56, 34, 248, 5, '5').rect(56, 34, 248, 1, '7').rect(60, 39, 240, 12, '3').rect(56, 36, 4, 76, '5').rect(300, 36, 4, 76, '5');
    for (let i = 0; i < 9; i++) {
      const x = 70 + i * 25;
      c.rect(x, 66, 19, 24, '0').rect(x + 1, 67, 17, 14, '4').rect(x + 1, 67, 17, 4, host.main).rect(x + 1, 82, 17, 6, '3').rect(x + 6, 90, 6, 20, '0');
    }
    // what was left behind
    c.fill(poly([[121, 64], [138, 64], [138, 82], [133, 84], [129, 81], [125, 86], [121, 84]]), '0').fill(poly([[122, 64], [137, 64], [137, 81], [133, 83], [129, 80], [125, 85], [122, 83]]), '7').rect(122, 64, 15, 2, '8');
    c.rect(246, 104, 4, 7, '6').rect(247, 102, 2, 2, '8');
    c.art(274, 75, PIGEON, { inks: { 6: '7', 5: '6' } });
    // rain
    for (let i = 0; i < 70; i++) f.rect(scatter(i, 5, 360), scatter(i, 9, 136), 1, 5, '5');
    for (let i = 0; i < 16; i++) c.rect(scatter(i, 21, 340), 126 + scatter(i, 23, 16), 9, 1, '4');
  }),
  people: [{ who: 'manager', x: 196, footY: 118, pose: 'hands_on_head_despair', expression: 'grim' }],
};

/** the interview on the little screen of a television camera, the battery nearly flat */
const VIEWFINDER: NewsPhoto = {
  art: photoArt(
    (c, f) => {
      // the room, out of focus: lamps, a lit wall, the first row
      c.rect(0, 0, 360, 144, '3').rect(0, 24, 360, 74, '4');
      c.fill(join(box(-6, 38, 60, 44), box(-6, 34, 54, 52)), '5').fill(join(box(-6, 48, 42, 24), box(-6, 45, 36, 30)), '6');
      c.fill(join(box(200, 32, 180, 50), box(204, 28, 180, 58)), '5');
      for (const [x, y] of [[20, 7], [84, 5], [150, 8], [318, 5]] as const) c.fill(join(box(x, y + 2, 16, 8), box(x + 2, y, 12, 12)), 'b').rect(x + 4, y + 3, 8, 6, 'y');
      c.rect(0, 98, 360, 46, '2');
      for (const x of [14, 50]) c.fill(join(oval(x, 104, 12, 12), oval(x, 134, 22, 20)), '1');
      // the screen, folded out
      c.rect(62, 30, 138, 88, '0').rect(60, 32, 142, 84, '0').rect(62, 30, 138, 1, '5').rect(60, 32, 1, 84, '3');
      c.rect(70, 38, 112, 70, '2').rect(70, 38, 112, 52, '3');
      for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) if ((i + j) % 2 === 0 && (j || i === 2)) c.rect(75 + i * 22, 43 + j * 17, 15, 10, '1').rect(76 + i * 22, 44 + j * 17, 13, 8, 'P').rect(80 + i * 22, 46 + j * 17, 5, 4, 'S');
      for (const y of [44, 56, 68, 80]) c.rect(188, y, 7, 5, '3').rect(188, y, 7, 1, '5');
      c.rect(188, 98, 7, 7, 'r');
      // hinge and body, dark against the light room
      c.rect(200, 58, 18, 40, '0').rect(205, 62, 2, 32, '2').rect(211, 62, 2, 32, '2');
      c.fill(poly([[216, 50], [226, 42], [360, 42], [360, 144], [216, 144]]), '0');
      c.line(216, 50, 226, 42, '4', 2).rect(226, 42, 134, 2, '4').rect(216, 51, 2, 93, '3');
      // handle, and on it the furry microphone
      c.rect(262, 18, 98, 9, '0').rect(262, 18, 98, 2, '4').rect(272, 27, 8, 15, '0').rect(340, 27, 8, 15, '0');
      c.fill(capsule(235, 9, 7, 273, 9, 7), '0').fill(capsule(235, 9, 6, 273, 9, 6), '6').tint(box(228, 11, 52, 5), { 6: '5' }).rect(264, 15, 8, 4, '0').rect(266, 3, 4, 13, '0');
      for (const [x, y] of [[235, 6], [242, 8], [249, 5], [257, 7]] as const) c.rect(x, y, 1, 3, '7');
      // eyepiece, buttons, a strip of tape in the colours of the club
      const cup = (x: number, y: number, w: number, h: number, ink: string) => c.fill(join(box(x + 4, y, w - 8, h), box(x, y + 4, w, h - 8), box(x + 2, y + 2, w - 4, h - 4)), ink);
      cup(268, 56, 78, 64, '4');
      cup(268, 58, 78, 62, '2');
      cup(276, 64, 62, 48, '1');
      cup(284, 70, 46, 36, '0');
      // the same man once more, small and dim behind the rubber
      c.rect(295, 80, 24, 16, '2').rect(304, 83, 6, 6, 'f').rect(304, 82, 6, 2, 'd').rect(302, 89, 10, 3, '0').rect(298, 92, 18, 4, 'e');
      for (const y of [58, 70, 82]) c.rect(232, y, 14, 7, '2').rect(232, y, 14, 1, '5');
      c.rect(228, 127, 60, 9, '3').rect(229, 128, 58, 7, 'P');
      for (let x = 236; x < 284; x += 14) c.rect(x, 128, 5, 7, 'S');
      // in the picture on the screen
      f.rect(94, 95, 64, 13, 'e').rect(94, 95, 64, 2, 'f');
      for (const x of [108, 142]) f.rect(x, 86, 1, 9, '0').rect(x - 1, 82, 3, 5, '6');
      for (const [x, y, a, b] of [[104, 58, 1, 1], [147, 58, -1, 1], [104, 90, 1, -1], [147, 90, -1, -1]] as const) f.rect(Math.min(x, x + a * 6), y, 7, 1, '8').rect(x, Math.min(y, y + b * 6), 1, 7, '8');
      f.rect(73, 41, 19, 8, '0').rect(75, 43, 4, 4, 'c').rect(82, 44, 8, 2, '8');
      // a flat battery
      f.rect(159, 41, 20, 8, '0').frame(161, 42, 15, 6, '8').rect(176, 44, 1, 2, '8').rect(163, 44, 2, 2, 'r');
    },
    [['hero-pixel-twinkle', (c) => c.rect(75, 43, 4, 4, 'r')]],
  ),
  people: [{ who: 'manager', x: 126, footY: 116, expression: 'grim', shadow: false, within: [70, 38, 112, 70] }],
};

/** down the long corridor to the door, and the floor has just been mopped */
const TUNNEL_ALONE: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    // everything runs to one point, 238/56
    c.rect(0, 0, 360, 144, '1');
    c.fill(poly([[0, -13], [182, 40], [182, 92], [101, 144], [0, 144]]), '4');
    c.fill(poly([[182, 92], [275, 92], [329, 144], [101, 144]]), '2');
    c.fill(poly([[360, 3], [275, 40], [275, 92], [329, 144], [360, 144]]), '3');
    c.rect(182, 40, 93, 52, '2');
    // a painted band on both walls
    c.fill(poly([[0, 58], [182, 56], [182, 60], [0, 73]]), host.dark).fill(poly([[0, 58], [182, 56], [182, 57], [0, 62]]), host.main);
    c.fill(poly([[360, 58], [275, 56], [275, 60], [360, 67]]), host.dark);
    // skirting
    c.fill(poly([[101, 144], [182, 92], [182, 89], [92, 144]]), '1').fill(poly([[329, 144], [275, 92], [275, 89], [336, 144]]), '1');
    // a strip lamp
    c.fill(poly([[208, 0], [258, 0], [246, 36], [228, 36]]), '0').fill(poly([[214, 0], [251, 0], [243, 34], [231, 34]]), '8');
    // two shut doors in the long wall
    c.fill(poly([[20, 30], [58, 35], [58, 144], [20, 144]]), '1').fill(poly([[24, 34], [54, 38], [54, 144], [24, 144]]), '2').rect(47, 90, 4, 3, '6').rect(32, 48, 13, 9, '5');
    c.fill(poly([[122, 44], [140, 46], [140, 119], [122, 131]]), '1').fill(poly([[125, 47], [138, 48], [138, 120], [125, 129]]), '2').rect(134, 82, 2, 2, '6').rect(128, 55, 6, 5, '5');
    c.fill(poly([[122, 129], [140, 117], [140, 120], [122, 132]]), '1');
    // daylight at the end
    c.rect(200, 46, 69, 46, '5').rect(204, 50, 61, 42, '7').rect(208, 53, 53, 39, '8');
    c.fill(poly([[204, 92], [265, 92], [306, 144], [156, 144]]), '3').fill(poly([[210, 92], [259, 92], [286, 144], [178, 144]]), '4').fill(poly([[216, 92], [253, 92], [268, 144], [198, 144]]), '5');
    // his shadow comes back to us
    c.fill(poly([[224, 115], [242, 115], [253, 144], [209, 144]]), '2');
    // a bucket against the wall, and the sign that comes with it
    f.line(156, 108, 143, 64, 'f', 2).rect(143, 106, 20, 14, '0').rect(144, 107, 18, 12, '5').rect(144, 107, 18, 3, '7').rect(146, 120, 3, 2, '0').rect(157, 120, 3, 2, '0');
    f.fill(poly([[290, 138], [298, 106], [307, 106], [315, 138]]), 'b').fill(poly([[290, 138], [298, 106], [304, 106], [308, 138]]), 'y').rect(288, 138, 29, 2, '0');
    f.art(296, 114, ['.00.....', '.00.0...', '...0000.', '00000...', '...000..', '..00.00.', '.00...00', '00......']);
  }, [['hero-pixel-twinkle-slow', (c) => c.fill(poly([[214, 0], [251, 0], [243, 34], [231, 34]]), '7')]]),
  people: [{ who: 'manager', x: 233, footY: 116, facing: 'back', shadow: false }],
};

/** evening sun: he in one corner of the grass, they in the other */
const GRASS_ALONE: NewsPhoto = {
  art: photoArt((c) => {
    c.rect(0, 0, 360, 144, 'G');
    const rows = [0, 14, 32, 55, 84, 120, 144];
    rows.slice(1).forEach((end, j) => {
      for (let i = j % 2; i < 8; i += 2) c.rect(i * 52 - 20, rows[j], 52, end - rows[j], 'H');
    });
    // the shadow of the main stand creeps up, flags on its roof
    c.tint(poly([[110, 144], [360, 82], [360, 144]]), { G: 'g', H: 'h' });
    for (const [x, y] of [[166, 131], [214, 120], [346, 87]] as const) c.tint(join(poly([[x, y + 1], [x + 2, y], [x - 5, y - 20], [x - 7, y - 20]]), poly([[x - 7, y - 20], [x - 4, y - 10], [x - 18, y - 8], [x - 16, y - 13], [x - 22, y - 17]])), { G: 'g', H: 'h' });
    // his own shadow points at them: `along` from his feet, `side` across
    const at = (along: number, side: number) => [264 - along * 0.9 + side * 0.4, 100 - along * 0.44 - side * 0.9] as const;
    for (const s of [-1, 1]) {
      c.fill(poly([at(0, s * 7), at(0, s * 3), at(34, s * 1), at(34, s * 7)]), 'g');
      c.fill(poly([at(56, s * 6), at(64, s * 16), at(82, s * 9), at(80, s * 5), at(68, s * 11), at(62, s * 4)]), 'g');
    }
    c.fill(poly([at(30, -8), at(30, 8), at(64, 8), at(64, -8)]), 'g').fill(oval(...at(78, 0), 11, 8), 'g');
    // a paper plane from the seats
    c.art(87, 91, PAPER_PLANE, { inks: { 8: 'g', 7: 'g', 6: 'g' } }).art(92, 94, PAPER_PLANE);
    const others = [[44, 32, 'cheer', false], [50, 34, 'stand', false], [55, 31, 'cheer', true], [60, 34, 'stand', true], [26, 38, 'run', false], [78, 28, 'run', true], [98, 37, 'run', true]] as const;
    for (const [x, y] of others) c.fill(poly([[x - 1, y], [x + 3, y], [x - 11, y - 8], [x - 14, y - 6]]), 'g');
    for (const [x, y, pose, flip] of others) mini(c, x, y, 'theirs', pose, flip);
  }),
  people: [{ who: 'star', shirt: 'own', x: 264, footY: 104, action: 'react_hands_on_head', frame: 4, view: 3, faceMood: 'pain', shadow: false }],
};

/** the dressing room when the others have gone */
const LOCKER_QUIET: NewsPhoto = {
  art: photoArt((c) => {
    c.rect(0, 0, 360, 144, '4').rect(0, 0, 360, 10, '2').rect(0, 10, 360, 1, '3');
    for (let x = 1; x < 360; x += 48) c.rect(x, 31, 1, 66, '3');
    // dark panels up to the elbow
    c.rect(0, 78, 360, 19, '3').rect(0, 77, 360, 1, '2');
    for (let x = 1; x < 360; x += 24) c.rect(x, 78, 1, 19, '2');
    // one lamp is still on
    c.tint(poly([[196, 8], [232, 8], [284, 98], [144, 98]]), { 4: '5', 3: '4', 2: '3' });
    c.rect(192, 0, 44, 8, '0').rect(196, 6, 36, 4, 'a');
    c.rect(0, 100, 360, 44, '2').rect(0, 97, 360, 3, '2').fill(oval(214, 126, 92, 16), '3');
    // the rail with the pegs, his is the empty one
    c.rect(0, 24, 360, 7, 'e').rect(0, 24, 360, 1, 'f').fill(poly([[186, 24], [242, 24], [246, 31], [182, 31]]), 'f').rect(186, 24, 57, 1, 'b');
    for (let i = 0; i < 8; i++) {
      const x = 5 + i * 48;
      const lit = i === 3 || i === 5;
      c.rect(x + 15, 28, 4, 5, '1').rect(x + 16, 28, 2, 1, '7');
      c.line(x + 17, 33, x + 7, 40, i === 4 ? 'e' : 'b').line(x + 17, 33, x + 27, 40, i === 4 ? 'e' : 'b').rect(x + 7, 40, 21, 1, i === 4 ? 'e' : 'b');
      if (i === 4) continue;
      const cloth = lit ? 'P' : 'p';
      c.fill(poly([[x + 7, 39], [x + 13, 37], [x + 22, 37], [x + 28, 39], [x + 36, 50], [x + 30, 55], [x + 27, 52], [x + 27, 74], [x + 8, 74], [x + 8, 52], [x + 5, 55], [x - 1, 50]]), cloth);
      if (!lit) c.rect(x + 8, 39, 6, 1, 'P').rect(x + 21, 39, 6, 1, 'P').rect(x + 8, 73, 19, 1, 'P');
      else c.rect(i === 3 ? x + 8 : x + 23, 52, 4, 22, 'p');
      c.rect(x + 13, 37, 9, 2, 'S').rect(x + 15, 39, 5, 1, 'S');
    }
    // the bench
    c.rect(0, 106, 360, 8, 'e').rect(0, 106, 360, 1, 'f').fill(poly([[150, 106], [278, 106], [274, 114], [154, 114]]), 'f').rect(150, 106, 128, 1, 'b').rect(0, 114, 360, 3, 'd');
    for (const x of [30, 118, 306]) c.rect(x, 117, 7, 13, 'd').rect(x - 1, 130, 9, 1, '1');
    // a boot he threw, a bottle that fell over, a towel
    c.art(152, 129, BOOT).rect(151, 136, 13, 1, '1');
    c.rect(60, 128, 10, 5, '6').rect(70, 129, 3, 3, '8').rect(62, 128, 2, 5, '5').rect(74, 131, 14, 2, '4').rect(80, 133, 13, 1, '4');
    c.fill(poly([[318, 104], [340, 104], [340, 122], [335, 124], [330, 121], [324, 125], [318, 122]]), '7').rect(318, 104, 22, 2, '8').rect(320, 116, 18, 2, 'S').rect(320, 116, 18, 2, '5');
  }),
  people: [{ who: 'star', shirt: 'own', x: 214, footY: 127, action: 'story_woodwork_head_hold', frame: 4, view: 3, faceMood: 'dejected' }],
};

/** row after row of folded seats; the lamps go out, one steward sweeps, and somebody has forgotten his scarf */
const SEATS_AFTER: NewsPhoto = {
  art: hostedArt(
    (c, _front, host) => {
      c.rect(0, 0, 360, 144, '2').rect(0, 0, 360, 10, '0').rect(0, 9, 360, 1, '4');
      // half of the lamps are off already
      for (let x = 8; x < 360; x += 24) c.rect(x, 3, 12, 3, x < 160 ? 'a' : '2');
      const rows = [[11, 9, 7, 4], [18, 11, 9, 5], [26, 15, 12, 7], [36, 20, 16, 9], [49, 26, 21, 13], [67, 34, 28, 17], [90, 45, 37, 22], [120, 60, 50, 30]] as const;
      let floor = 10;
      for (const [y, step, w, h] of rows) {
        // the stairs run down between the lit seats and the dark ones
        const stairs = 150 + step;
        c.rect(stairs + step, floor, 360, y + h + 2 - floor, '1');
        c.rect(0, y + h + 1, stairs + step, 1, '3').rect(stairs + step, y + h + 1, 360, 1, '2').rect(stairs, y + h - 1, step - 1, 2, '4');
        floor = y + h + 2;
        for (let k = -Math.ceil(150 / step); k * step < 210; k++) {
          if (k === 1) continue;
          const x = 150 + k * step;
          const [back, edge, fold] = k < 1 ? [host.dark, host.main, '1'] : ['2', '3', '0'];
          const cut = h > 12 ? 2 : 1;
          c.rect(x + cut, y, w - 2 * cut, h, back).rect(x, y + cut, w, h - cut, back).rect(x + cut, y, w - 2 * cut, 1, edge);
          if (h > 8) c.rect(x + 1, y + 1, w - 2, 1, edge).rect(x, y + Math.round(h * 0.55), w, cut, fold);
          c.rect(x, y + h, w, 1, '0');
        }
      }
      // the steward on the stairs with his broom
      walker(c, 189, 64, 1, '0', 44);
      c.rect(181, 33, 17, 17, 'b').rect(181, 39, 17, 2, 'a').rect(181, 45, 17, 2, 'a').rect(178, 34, 3, 12, '0').rect(198, 34, 3, 9, '0');
      c.rect(199, 41, 4, 3, '0').line(200, 34, 209, 61, 'f', 2).rect(205, 61, 11, 5, '0').rect(206, 61, 9, 3, 'b');
      // somebody's scarf over a seat
      c.rect(70, 87, 24, 28, '0').rect(83, 107, 11, 8, host.dark);
      for (let i = 0; i < 5; i++) c.rect(71, 88 + i * 5, 10, 5, i % 2 ? host.main : host.trim);
      for (let i = 0; i < 4; i++) c.rect(83, 88 + i * 5, 10, i === 3 ? 3 : 5, i % 2 ? host.main : host.trim);
      for (let i = 0; i < 4; i++) c.rect(71 + i * 3, 113, 1, 3, host.trim).rect(83 + i * 3, 106, 1, 3, host.trim);
    },
    // the next lamp to go
    [['hero-pixel-twinkle-slow', (c) => c.rect(152, 3, 12, 3, '2')]],
  ),
};

/** home in the rain, past the gate */
const RAIN_STREET: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    // the dark ground above its brick wall
    c.rect(0, 0, 360, 22, '1').rect(0, 14, 360, 8, '2').rect(0, 20, 360, 72, 'c').rect(0, 18, 360, 4, '3').rect(0, 18, 360, 1, '5');
    for (let i = 0; i < 60; i++) c.rect(scatter(i, 2, 90) * 4, 26 + scatter(i, 6, 15) * 4, 7, 2, 'd');
    for (const x of [2, 274, 346]) c.rect(x, 22, 10, 70, 'd').rect(x, 22, 2, 70, '1');
    c.rect(0, 84, 360, 8, '1');
    // the gate, light behind it
    c.fill(join(box(96, 40, 92, 52), oval(142, 42, 46, 22)), '1').fill(join(box(102, 42, 80, 50), oval(142, 44, 40, 19)), 'b');
    c.rect(125, 26, 35, 66, 'y').rect(136, 25, 12, 4, '0').rect(138, 29, 8, 2, '8');
    for (let x = 104; x < 124; x += 5) c.rect(x, 40, 2, 52, '1');
    for (let x = 162; x < 182; x += 5) c.rect(x, 40, 2, 52, '1');
    c.rect(102, 58, 22, 2, '1').rect(160, 58, 22, 2, '1').rect(123, 30, 2, 62, '1').rect(160, 30, 2, 62, '1');
    // a flag of the club on either side
    for (const x of [68, 246]) c.rect(x - 1, 32, 20, 2, '0').rect(x, 34, 18, 36, host.main).rect(x, 34, 5, 36, host.dark).rect(x + 6, 42, 7, 8, host.trim).rect(x + 8, 50, 3, 2, host.trim).rect(x, 70, 6, 3, host.dark).rect(x + 12, 70, 6, 3, host.main);
    // wet pavement
    c.rect(0, 92, 360, 52, '2').rect(0, 92, 360, 2, '4');
    for (let y = 96; y < 142; y += 4) {
      const w = 74 - Math.abs(118 - y);
      const x = 142 - Math.round(w / 2) + scatter(y, 3, 9) - 4;
      c.rect(x, y, w, 2, 'f').rect(x + Math.round(w * 0.3), y, Math.round(w * 0.42), 2, 'b');
    }
    for (let i = 0; i < 22; i++) c.rect(scatter(i, 21, 340), 97 + scatter(i, 23, 44), 12, 1, i % 3 ? '3' : '4');
    // they go home, one of them with a broken umbrella
    walker(c, 38, 112, 1);
    umbrella(c, 38, 71, 25, 14, '235');
    walker(f, 204, 126, -1);
    walker(f, 229, 128, 1, '0', 30);
    f.line(213, 100, 224, 110, '0', 3);
    umbrella(f, 210, 86, 31, 17, `${host.main}${host.dark}7`);
    walker(f, 312, 118, 1);
    f.rect(319, 64, 2, 20, '6').rect(315, 82, 9, 5, '0');
    f.fill(poly([[298, 42], [303, 56], [315, 65], [325, 65], [337, 56], [342, 42], [333, 48], [327, 41], [320, 48], [313, 41], [307, 48]]), '3').fill(poly([[313, 41], [320, 48], [320, 65], [315, 65], [309, 60]]), '4').fill(poly([[327, 41], [333, 48], [342, 42], [337, 56], [328, 63]]), '4');
    for (const [x, y] of [[298, 42], [313, 41], [327, 41], [342, 42]] as const) f.line(x, y, 320, 64, '6').rect(x - 1, y - 1, 2, 2, '7');
    // one close by, cut off by the picture
    umbrella(f, 112, 172, 62, 50, '125');
    for (let i = 0; i < 90; i++) f.rect(scatter(i, 5, 360), scatter(i, 9, 138), 1, 6, '5');
  }),
};

/** the board tells it all */
const SCOREBOARD_NIGHT: NewsPhoto = {
  art: photoArt((c, f) => {
    bands(c, 0, [['1', 34], ['2', 62]]);
    lamps(c, 326, 30, 60);
    // the far end, half empty by now
    c.rect(0, 84, 360, 22, '1').rect(0, 84, 360, 1, '4');
    crowd(c, 0, 88, 360, 14, '54364', 6, 30);
    c.rect(0, 103, 360, 4, '3').rect(0, 103, 360, 1, '5');
    pitch(c, 107, 37, 'gh', 60);
    // the board on its two legs
    for (const x of [96, 256]) c.rect(x, 80, 8, 24, '0').rect(x, 80, 2, 24, '3');
    c.rect(56, 4, 248, 82, '0').rect(56, 4, 248, 2, '5').rect(56, 4, 2, 82, '3').rect(62, 10, 236, 70, '1');
    for (let x = 62; x < 298; x += 20) c.rect(x, 10, 1, 70, '0');
    for (let y = 26; y < 80; y += 18) c.rect(62, y, 236, 1, '0');
    c.rect(65, 18, 20, 54, '6').rect(67, 20, 16, 50, 'P').rect(72, 38, 6, 12, 'S').rect(275, 18, 20, 54, '6').rect(277, 20, 16, 50, 'Q').rect(282, 38, 6, 12, 'T');
    // a balloon that got away
    c.fill(oval(28, 34, 9, 11), '0').fill(oval(28, 34, 8, 10), 'P').rect(23, 28, 3, 4, '8').rect(27, 45, 3, 2, '0');
    c.line(28, 47, 25, 56, '6').line(25, 56, 29, 66, '6').line(29, 66, 27, 74, '6');
    heads(f, [[20, 108], [58, 116], [100, 106], [136, 118], [172, 112], [212, 108], [252, 118], [292, 112], [330, 108]], '0', 'b');
  }),
  score: { x: 184, y: 45, dot: 8 },
  when: (meta) => scoreCells(meta.scoreText) !== null,
};

/** kick-off again: he with the ball, all of them over there, and their keeper has nothing better to do than pull-ups */
const RESTART: NewsPhoto = {
  art: photoArt((c) => {
    bands(c, 0, [['0', 22], ['1', 40]]);
    lamps(c, 60, 6, 30);
    lamps(c, 286, 6, 30);
    // the far end, dark
    c.rect(0, 40, 360, 18, '1').rect(0, 38, 360, 2, '3');
    crowd(c, 0, 43, 360, 13, '43524', 6, 40);
    c.rect(0, 57, 360, 6, '0').rect(0, 58, 360, 4, '3');
    for (let x = 12; x < 360; x += 48) c.rect(x, 59, 22, 1, '5');
    for (const [y, h, ink] of [[63, 5, 'h'], [68, 6, 'g'], [74, 8, 'h'], [82, 11, 'g'], [93, 15, 'h'], [108, 19, 'g'], [127, 17, 'h']] as const) c.rect(0, y, 360, h, ink);
    // the light is on him alone
    c.tint(oval(176, 122, 104, 24), { g: 'G', h: 'H' });
    // the other goal and the box
    c.rect(0, 66, 360, 1, '5').line(136, 67, 128, 74, '5').line(224, 67, 232, 74, '5').line(128, 74, 232, 74, '5');
    mesh(c, [[160, 50], [200, 50], [200, 66], [160, 66]], 4, '4');
    c.rect(159, 49, 42, 2, '8').rect(159, 49, 2, 18, '8').rect(199, 49, 2, 18, '8');
    c.rect(187, 50, 1, 5, 'x').rect(192, 50, 1, 5, 'x').rect(189, 52, 2, 2, 'x').rect(189, 51, 2, 1, 'd').rect(188, 54, 4, 4, 'y').rect(188, 58, 4, 1, '0').rect(188, 59, 1, 3, 'x').rect(191, 59, 1, 3, 'x');
    // halfway line and circle
    for (let a = 0; a < 900; a++) c.rect(Math.round(176 + Math.cos((a / 900) * Math.PI * 2) * 140), Math.round(118 + Math.sin((a / 900) * Math.PI * 2) * 27), 2, 1, '7');
    c.rect(0, 117, 360, 2, '7');
    for (const [x, y] of [[36, 84], [70, 79], [98, 84], [124, 80], [150, 84], [206, 84], [232, 80], [260, 84], [290, 79], [324, 84]] as const) mini(c, x, y, 'theirs');
    // the referee has his arm up
    mini(c, 76, 106, 'official');
    c.rect(79, 92, 2, 7, '0').rect(79, 90, 2, 2, 'x');
    c.rect(190, 121, 10, 2, 'G').art(191, 113, BALL);
  }),
  people: [{ who: 'star', shirt: 'own', x: 172, footY: 128, action: 'idle', frame: 2, view: 4 }],
};

export const DEFEAT_PHOTOS = {
  press_backs: PRESS_BACKS,
  dugout_loss: DUGOUT_LOSS,
  viewfinder: VIEWFINDER,
  tunnel_alone: TUNNEL_ALONE,
  grass_alone: GRASS_ALONE,
  locker_quiet: LOCKER_QUIET,
  seats_after: SEATS_AFTER,
  rain_street: RAIN_STREET,
  scoreboard_night: SCOREBOARD_NIGHT,
  restart: RESTART,
} as const satisfies Record<string, NewsPhoto>;
