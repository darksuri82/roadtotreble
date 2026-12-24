import { capsule, oval, poly } from '../../pixelEventScenes/pixelCanvas';
import { scatter } from '../../pixelEventScenes/sceneTypes';
import type { NewsHeroVisualMeta } from '../../../../types/dynasty';
import type { ManagerPoseId } from '../../PixelManagerAvatar';
import { bands, photoArt } from '../photoKit';
import type { NewsPhoto } from '../photoTypes';

/** a man with a sharp answer folds his arms */
const bearing = ({ stance }: NewsHeroVisualMeta): ManagerPoseId => (stance === 'bold' || stance === 'edgy' ? 'arms_crossed_smug' : 'default');

/** the smallest cup of the club, with earth in it */
const FLOWER_CUP = [
  '.......HH.......', '..HHH..HH..HHH..', '.HHHHH.HH.HHHHH.', '.HHGHHHHGHHHGHH.', '.HG.GHHHGHHG.GH.', '.....GHHHHG.....', '......GHHG......', '......GHHG......',
  '...00000000000..', '...0aayyyyybb0..', '.0000yyyyyyb0000', '.0y00yyyyyyb00b0', '.0y00yyyyyyb00b0', '.00yyyyyyyybbb00', '..00.0yyyb0.00..', '......0yb0......', '......0yb0......', '....00yyybb00...', '....000000000...',
];

/** late in his office: a lamp, rain on the window, one last question; the first little cup he won has become a flower pot */
const PRESS_DESK_NIGHT: NewsPhoto = {
  art: photoArt(
    (c, f) => {
      c.rect(0, 0, 360, 144, 'e');
      for (let x = 10; x < 360; x += 26) c.rect(x, 0, 2, 144, 'd');
      c.rect(0, 6, 360, 2, 'd');
      // lamp light on the panels
      c.tint(oval(84, 66, 64, 62), { e: 'f', d: 'e' });
      // a team photograph
      c.rect(24, 18, 40, 26, '0').rect(26, 20, 36, 22, 'b').rect(29, 23, 30, 16, '3').rect(29, 33, 30, 6, 'h');
      for (let i = 0; i < 6; i++) c.rect(31 + i * 5, 29, 3, 5, 'P').rect(31 + i * 5, 27, 3, 2, 'x');
      // the window
      c.rect(196, 6, 140, 80, '0').rect(198, 8, 136, 76, '1');
      for (const [x, y, w] of [[198, 50, 26], [224, 38, 20], [250, 56, 30], [282, 44, 18], [302, 60, 32]] as const) {
        c.rect(x, y, w, 84 - y, '2');
        for (let i = 0; i < 12; i++) if (scatter(i + x, 4, 100) < 34) c.rect(x + 3 + (i % 4) * 6, y + 4 + (i >> 2) * 9, 3, 4, 'b');
      }
      for (let i = 0; i < 34; i++) c.rect(200 + scatter(i, 5, 130), 9 + scatter(i, 9, 62), 1, 7 + scatter(i, 3, 6), i % 3 ? '4' : '5');
      c.rect(264, 8, 4, 76, '0').rect(198, 34, 136, 3, '0').rect(190, 84, 152, 5, '0').rect(190, 84, 152, 1, 'f');
      // no lit window right behind it
      c.rect(207, 63, 16, 13, '2').art(208, 65, FLOWER_CUP);
      // his chair
      c.rect(130, 52, 42, 60, '0').rect(133, 50, 36, 4, '0').rect(132, 54, 38, 58, 'c').rect(134, 52, 34, 3, 'c').rect(138, 60, 2, 2, 'd').rect(150, 60, 2, 2, 'd').rect(162, 60, 2, 2, 'd');

      // the desk
      f.rect(36, 98, 246, 12, 'f').rect(36, 98, 246, 1, 'b').rect(36, 110, 246, 34, 'd').rect(36, 110, 246, 2, '0');
      f.rect(46, 118, 66, 26, 'e').rect(122, 118, 66, 26, 'e').rect(198, 118, 66, 26, 'e');
      f.fill(oval(84, 104, 40, 5), 'b');
      // the lamp
      f.rect(74, 100, 20, 4, '0').rect(82, 74, 4, 26, 'b').fill(poly([[70, 56], [98, 56], [106, 76], [62, 76]]), '0').fill(poly([[72, 58], [96, 58], [103, 74], [65, 74]]), 'y').rect(66, 74, 36, 2, 'a');
      // cup, recorder, notepad
      f.rect(114, 94, 9, 10, '0').rect(115, 95, 7, 8, '7').rect(122, 97, 3, 4, '0').rect(117, 86, 1, 5, '6').rect(119, 83, 1, 5, '6');
      f.rect(182, 97, 18, 8, '0').rect(183, 98, 16, 5, '5').rect(185, 99, 6, 3, '1').rect(195, 99, 2, 2, 'r');
      f.fill(poly([[212, 100], [240, 100], [246, 107], [214, 107]]), '8').rect(217, 102, 18, 1, '6').rect(218, 104, 20, 1, '6');
      // the reporter, a pencil behind her ear
      f.fill(poly([[250, 144], [254, 116], [270, 106], [306, 106], [322, 116], [326, 144]]), '2').fill(poly([[252, 144], [256, 118], [271, 108], [305, 108], [320, 118], [324, 144]]), '0');
      f.rect(280, 98, 16, 12, '0').fill(oval(288, 86, 16, 17), '2').fill(oval(288, 87, 15, 16), '0').line(268, 80, 284, 90, 'y', 2);
    },
    [['hero-pixel-twinkle', (m) => m.rect(195, 99, 2, 2, 'a')]],
  ),
  people: (meta) => [{ who: 'manager', x: 151, footY: 121, pose: bearing(meta), shadow: false }],
};

/** on his way out they catch him in the corridor; one step to the side and he stands in the cable of the camera */
const PRESS_CORRIDOR: NewsPhoto = {
  art: photoArt((c, f) => {
    // plain walls run to a door
    c.rect(0, 0, 360, 144, '3');
    c.fill(poly([[0, 0], [360, 0], [232, 24], [152, 24]]), '1').fill(poly([[0, 144], [152, 92], [232, 92], [360, 144]]), '4');
    c.fill(poly([[232, 24], [361, 0], [361, 145], [232, 92]]), '2');
    c.rect(152, 24, 80, 68, '3').rect(152, 24, 80, 1, '5').rect(152, 24, 1, 68, '2');
    c.rect(170, 36, 44, 56, '0').rect(172, 38, 19, 54, '4').rect(193, 38, 19, 54, '4').rect(177, 44, 9, 14, 'a').rect(198, 44, 9, 14, 'a');
    for (const [y, w, h] of [[2, 44, 5], [12, 28, 3], [19, 18, 2]] as const) c.rect(192 - w / 2, y, w, h, 'a');
    // crests along the left wall
    const at = (t: number, v: number): [number, number] => [152 * (1 - t), 24 * (1 - t) + v * (68 + 76 * t)];
    const tile = (t0: number, t1: number, v0: number, v1: number, ink: string) => c.fill(poly([at(t0, v0), at(t1, v0), at(t1, v1), at(t0, v1)]), ink);
    tile(0.04, 1.02, 0.11, 0.72, '1');
    tile(0.06, 1.02, 0.13, 0.7, '2');
    for (const [i, t0, t1] of [[0, 0.09, 0.16], [1, 0.22, 0.32], [2, 0.4, 0.54], [3, 0.65, 0.84]] as const)
      for (const row of [0, 1]) {
        const v = 0.19 + row * 0.26;
        const m = t1 - t0;
        if ((i + row) % 2) tile(t0, t1, v + 0.06, v + 0.13, '5');
        else {
          tile(t0, t1, v, v + 0.17, 'P');
          tile(t0 + m * 0.4, t0 + m * 0.6, v, v + 0.17, 'S');
        }
      }
    // the lamp has found him
    c.fill(oval(188, 130, 58, 10), '5');
    // the camera cable: two loops on the floor
    const loop = (cx: number, cy: number, rx: number, ry: number) => {
      for (const [dy, ink] of [[-1, '3'], [0, '0']] as const)
        for (let a = 0; a < 240; a++) c.rect(Math.round(cx + Math.cos((a / 120) * Math.PI) * rx), Math.round(cy + dy + Math.sin((a / 120) * Math.PI) * ry), 2, 2, ink);
    };
    loop(256, 124, 24, 5);
    loop(266, 128, 24, 5);
    c.line(288, 130, 320, 137, '0', 2);

    // an arm: sleeve, fist, microphone
    const reach = (ax: number, ay: number, bx: number, by: number, foam: string, cube: string) => {
      const way = bx > ax ? 1 : -1;
      const from = (x: number, w: number) => (way > 0 ? bx + x : bx - x - w);
      f.fill(capsule(ax, ay, 10, bx, by, 5), '0');
      f.rect(from(-6, 11), by - 6, 11, 12, '0');
      for (const y of [-3, 0, 3]) f.rect(from(-1, 5), by + y, 5, 1, '3');
      f.rect(from(5, 11), by - 6, 11, 11, '0').rect(from(5, 9), by - 5, 9, 9, cube);
      f.fill(oval(bx + way * 21, by - 1, 8, 8), '0').fill(oval(bx + way * 21, by - 1, 7, 7), foam).rect(bx + way * 21 - 4, by - 5, 3, 3, '7');
    };
    reach(36, 104, 108, 86, '5', 'r');
    reach(70, 156, 126, 114, 'x', '8');
    reach(356, 104, 258, 86, '1', 'y');
    // two of them stand in the picture
    f.fill(oval(17, 66, 16, 18), '0').rect(8, 80, 18, 12, '0').fill(poly([[0, 88], [30, 88], [46, 100], [52, 144], [0, 144]]), '0').rect(10, 48, 12, 1, '3');
    f.fill(poly([[322, 100], [336, 90], [360, 88], [360, 144], [316, 144]]), '0').fill(oval(352, 72, 13, 17), '0');
    // the camera on his shoulder, with a lamp
    f.rect(306, 50, 54, 26, '0').rect(307, 51, 52, 1, '4').rect(290, 54, 18, 18, '0').rect(286, 51, 6, 24, '0').rect(286, 52, 1, 22, '5').rect(316, 57, 20, 10, '2');
    f.rect(312, 28, 26, 18, '0').rect(314, 30, 22, 14, 'a').rect(314, 36, 22, 1, 'y').rect(323, 46, 4, 5, '0');
  }),
  people: (meta) => [{ who: 'manager', x: 188, footY: 132, pose: bearing(meta) }],
};

const FOX = [
  '....................0..0......', '...................0x00x0.....', '...................0xxxx0.....', '..00000...........0xxxxxx0....', '.0xxxxx00.........0xxx0xxx00..', '0xxxxxxxx0.......0xxxxxxxxxx0.',
  '088xxxxxxx0000000xxxx88888880.', '0888xxxxxxxxxxxxxxxx888880....', '.0888xx0xxxxxxxxxxxx8880......', '..0000.0xxxxxxxxxxxx880.......', '.......0xxxxxxxxxxxx880.......', '.......0xxx000000xxx0.........',
  '.......0xx0.....0xx0..........', '.......0dd0.....0dd0..........', '.......0d0......0d0...........', '.......0d0......0d0...........', '.......000......000...........',
];

/** nobody asked him: the empty car park, a message he writes himself, and a fox */
const PHONE_NIGHT: NewsPhoto = {
  art: photoArt(
    (c, f) => {
      bands(c, 0, [['1', 34], ['2', 32], ['3', 28]]);
      for (let i = 0; i < 16; i++) c.px(scatter(i, 3, 360), scatter(i, 7, 46), i % 3 ? '5' : '7');
      c.fill(oval(62, 24, 9, 9), 'a').fill(oval(66, 21, 8, 8), '1');
      // the ground has put its lights out
      c.fill(poly([[96, 92], [96, 62], [112, 54], [330, 54], [346, 62], [346, 92]]), '1').rect(112, 54, 218, 2, '4');
      for (const x of [120, 314]) c.rect(x, 26, 2, 28, '4').rect(x - 7, 20, 16, 7, '4').rect(x - 6, 21, 14, 5, '0');
      c.rect(146, 76, 14, 16, '0').rect(147, 77, 12, 15, 'b').rect(152, 77, 2, 15, '0');
      for (let i = 0; i < 12; i++) c.rect(128 + i * 16, 64, 9, 4, '3');
      c.rect(0, 92, 360, 52, '2').rect(0, 92, 360, 1, '4');
      // empty bays
      for (let i = -3; i < 9; i++) c.fill(poly([[60 + i * 34, 96], [62 + i * 34, 96], [i * 62 - 18, 144], [i * 62 - 23, 144]]), '4');
      // the light of the telephone
      c.fill(oval(206, 130, 34, 7), '3').fill(oval(208, 130, 20, 4), '5');
      c.tint(oval(212, 92, 20, 20), { 1: '2', 2: '3', b: 'y' });
      // his car, the last one
      c.rect(284, 130, 76, 3, '0').fill(poly([[284, 114], [298, 110], [310, 94], [346, 94], [360, 108], [360, 130], [284, 130]]), '0');
      c.fill(poly([[286, 115], [299, 112], [360, 112], [360, 128], [286, 128]]), '4').fill(poly([[303, 110], [312, 97], [326, 97], [326, 110]]), '3').fill(poly([[330, 97], [345, 97], [357, 110], [330, 110]]), '3').rect(286, 115, 74, 1, '5').rect(286, 118, 5, 4, 'a').rect(330, 116, 6, 1, '6');
      for (const x of [306, 352]) c.fill(oval(x, 128, 8, 8), '0').fill(oval(x, 128, 4, 4), '5');
      c.rect(78, 126, 24, 1, '0').art(74, 110, FOX);
      f.rect(210, 90, 5, 11, '0').rect(213, 91, 1, 9, '8');
    },
    [['hero-pixel-twinkle-slow', (m) => m.rect(96, 114, 1, 1, 'a')]],
  ),
  people: [{ who: 'manager', side: true, x: 234, footY: 130, flip: true, arm: 'plead' }],
  when: (meta) => !meta.pressName,
};

export const PRESS_NIGHT_PHOTOS = {
  press_desk_night: PRESS_DESK_NIGHT,
  press_corridor: PRESS_CORRIDOR,
  phone_night: PHONE_NIGHT,
} as const satisfies Record<string, NewsPhoto>;
