import { BALL, HOUSE, PHOTO_H, PHOTO_W, bands, photoArt } from '../../../common/newsPhotos/photoKit';
import type { PersonInPhoto, PlayerInPhoto } from '../../../common/newsPhotos/photoTypes';
import { box, capsule, join, oval, PixelCanvas, poly } from '../../../common/pixelEventScenes/pixelCanvas';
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

type Upper = Pick<PlayerInPhoto, 'action' | 'frame' | 'view' | 'flip' | 'faceMood'>;

/** a man on a low seat, ours if nobody is named: the arms of any pose above, the legs of one who sits below. `footY` is where his soles are, the seat is 9 higher */
function sitting(x: number, footY: number, upper: Upper, man: Pick<PlayerInPhoto, 'who' | 'shirt'> = { who: 'star', shirt: 'own' }): PersonInPhoto[] {
  return [
    { ...man, x, footY, action: 'story_late_winner_slide', frame: 4, view: 3, shadow: false, within: [x - 26, footY - 14, 52, 16] },
    { ...man, x, footY: footY + 9, ...upper, shadow: false, within: [x - 26, footY - 54, 52, 40] },
  ];
}

const SILVER = ['5', '7', '8'] as const;

/** the silver cup: x its middle, y its rim, w the bowl (odd), h down to the foot */
function cup(c: PixelCanvas, x: number, y: number, w: number, h: number, ears: number): void {
  const [shade, base, light] = SILVER;
  const r = (w - 1) / 2;
  const bowl = Math.round(h * 0.6);
  edged(c, (t) => {
    for (const s of [-1, 1]) {
      const ry = bowl * 0.36;
      t.fill(oval(x + 0.5 + s * r, y + 2 + ry, ears + 0.5, ry), s < 0 ? light : shade).fill(oval(x + 0.5 + s * r, y + 2 + ry, ears - 1.5, ry - 2), '');
    }
    for (let j = 0; j < bowl; j++) {
      const half = Math.max(1, Math.round(r * Math.sqrt(1 - (j / bowl) ** 2.4)));
      t.rect(x - half, y + j, half * 2 + 1, 1, base).rect(x + Math.ceil(half / 2), y + j, half - Math.ceil(half / 2) + 1, 1, shade);
      if (half > 2) t.rect(x - half + 2, y + j, Math.max(1, Math.round(half / 4)), 1, light);
    }
    t.rect(x - r - 1, y, w + 2, 2, light);
    t.rect(x - 2, y + bowl, 5, h - bowl - 4, base).rect(x + 1, y + bowl, 2, h - bowl - 4, shade);
    const f = Math.round(r * 0.7);
    t.rect(x - f, y + h - 4, f * 2 + 1, 4, shade).rect(x - f, y + h - 4, f * 2 + 1, 1, light);
  });
}

// ---------------------------------------------------------------------------------------------

/** three prints: where they hang, who stood on his left, and on his right the one with the raised arm */
const DARKROOM: readonly (readonly [x: number, y: number, left: number, right: number])[] = [[6, 22, 3, 4], [108, 24, 6, 9], [210, 38, 11, 5]];

/** a hand with two fingers up, to be held behind somebody's head */
const TWO_FINGERS = [
  '.000...000.',
  '0www0.0www0',
  '0www0.0www0',
  '.0www0www0.',
  '.0www0www0.',
  '..0wwwww0..',
  '..0wwwww0..',
  '..0wwwww0..',
  '...00000...',
];

/** three seasons on the line in the darkroom: always other men, always him, always the same joke behind his head */
const darkroomLine: ChroniclePicture = {
  label: '해마다 같은 자리에서 같은 장난에 당한 선수의 사진 세 장',
  art: {
    ...photoArt((c, f) => {
      c.rect(0, 0, 360, 144, 'd').fill(oval(150, 0, 250, 118), 'c');
      // the safety lamp
      c.rect(166, 0, 2, 6, '0').rect(153, 5, 28, 11, '0').rect(156, 8, 22, 5, 'r').rect(156, 13, 22, 2, 'x');
      // the string
      c.line(0, 19, 108, 24, '0').line(108, 24, 359, 12, '0');
      for (const [x, y] of DARKROOM) {
        c.rect(x - 1, y - 1, 98, 65, '0').rect(x, y, 96, 63, '7').rect(x, y + 62, 96, 1, '6');
        c.rect(x + 3, y + 3, 90, 53, '3').rect(x + 3, y + 45, 90, 11, 'h');
        f.art(x + 48, y + 13, TWO_FINGERS);
      }
      for (const [x, y] of [[20, 17], [80, 19], [122, 20], [186, 17]] as const) f.rect(x - 1, y - 1, 6, 13, '0').rect(x, y, 4, 11, 'b').rect(x, y + 4, 4, 1, 'f');
      // the bench: bottles, a jug, the tray he came out of
      f.rect(0, 124, 360, 20, '0').rect(0, 124, 360, 2, 'e');
      for (const [x, h] of [[24, 18], [42, 14]] as const) f.rect(x + 3, 124 - h - 5, 6, 5, '0').rect(x - 1, 124 - h, 14, h, '0').rect(x, 125 - h, 12, h - 1, 'e').rect(x + 1, 126 - h, 2, h - 4, 'x').rect(x + 2, 131 - h, 9, 5, '7');
      f.rect(198, 120, 118, 13, '0').rect(200, 121, 114, 2, '7').rect(202, 123, 110, 8, '5').rect(202, 123, 110, 2, '3');
      for (const [x, y] of [[226, 106], [250, 113], [279, 104], [294, 114]] as const) f.rect(x, y, 2, 3, '7');
      // the photographer from behind, the tongs in one hand, the camera at the hip
      const man = join(
        oval(336, 62, 10, 11), box(332, 71, 8, 7), poly([[322, 87], [328, 79], [333, 76], [339, 76], [345, 79], [349, 85], [347, 144], [321, 144]]),
        capsule(326, 84, 4.4, 316, 62, 3.6), capsule(316, 62, 3.6, 303, 37, 2.8), oval(302, 34, 4, 4), capsule(347, 84, 4, 353, 104, 3.2), capsule(353, 104, 3.2, 351, 122, 2.8),
      );
      f.fill({ ...man, x0: man.x0 - 1, y0: man.y0 - 1, has: (x, y) => man.has(x, y) || man.has(x + 1, y) || man.has(x, y + 1) }, 'x').fill(man, '0');
      edged(f, (t) => t.line(299, 31, 291, 42, 'b', 2).line(300, 34, 293, 43, 'y', 2));
      f.line(344, 80, 325, 112, 'P', 3).rect(313, 109, 19, 13, '0').rect(314, 110, 17, 11, '5').rect(314, 110, 17, 3, '6').rect(317, 107, 6, 3, '0').fill(oval(323, 117, 3, 3), '0').px(322, 116, '7');
    }),
    palette: { ...HOUSE, w: '#f0be94' },
  },
  people: DARKROOM.flatMap(([x, y, left, right]): PersonInPhoto[] => {
    const within = [x + 3, y + 3, 90, 53] as const;
    return [
      { who: left, shirt: 'ours', x: x + 21, footY: y + 71, action: 'idle', frame: 1, view: 3, faceMood: 'confident', shadow: false, within },
      { who: right, shirt: 'ours', x: x + 73, footY: y + 69, action: 'corner_arm_raise_signal', frame: 4, view: 3, faceMood: 'joy', shadow: false, within },
      { who: 'star', shirt: 'own', x: x + 47, footY: y + 74, action: 'idle', frame: 1, view: 3, faceMood: 'joy', shadow: false, within },
    ];
  }),
};

// ---------------------------------------------------------------------------------------------

const GULL = [
  '...0000...........',
  '..088880..........',
  '.08808880.........',
  'yy8888880.........',
  '.yy888880000000...',
  '...08888877777700.',
  '...0888887777777700',
  '...088888877777000.',
  '....08888888800....',
  '.....00000000......',
];

/** a letter box for one, today's paper sticks out of it */
const LETTER_BOX = [
  '....0000000000000000........',
  '..00rrrrrrrrrrrrrrrr00.000..',
  '.0xxxxxxxxxxxxxxxxxxxx0880..',
  '0rrrrrrrrrrrrrrrrrrrr088870.',
  '0000000000000000000008888770',
  '.0rrrrrrrrrrrrrr0088888778870',
  '.0rr0000000000008888877888700',
  '.0rr00000000008888877888770..',
  '.0rr0000000088888778887700..',
  '.0rr0000000088877888770c0...',
  '.0rrrrrrrrr00888887700rc0...',
  '.0rrrrrrrrrrr0887700rrrc0...',
  '.0rrrrrrrrrrrr0000rrrrrc0...',
  '.0rrrrrrrrrrrrrrrrrrrrc0....',
  '.0cccccccccccccccccccc0.....',
  '.0000000000000000000000.....',
];

/** a suitcase with its handle on top */
function suitcase(c: PixelCanvas, x: number, y: number, w: number, h: number, ink: string): void {
  c.rect(x + (w >> 1) - 2, y - 2, 4, 2, '0').rect(x - 1, y - 1, w + 2, h + 2, '0').rect(x, y, w, h, ink).rect(x + 2, y, 1, h, '0').rect(x + w - 3, y, 1, h, '0');
}

/** somebody on deck who waves; no face, he is far away */
function waver(c: PixelCanvas, x: number, y: number, left = true): void {
  c.rect(x, y - 10, 3, 3, '0').rect(x - 1, y - 7, 5, 7, '0').rect(left ? x - 3 : x + 5, y - 11, 1, 4, '0').rect(left ? x - 2 : x + 4, y - 7, 1, 1, '0');
}

/** the others sail; his own little boat has been tied up for so long that he gets his post at the knot */
const harbourBollard: ChroniclePicture = {
  label: '우편함까지 단 부두에 앉아 떠나는 배들을 배웅하는 선수',
  art: photoArt((c, f) => {
    bands(c, 0, [['3', 20], ['4', 26], ['x', 12]]);
    for (const [x, y, w] of [[126, 12, 54], [20, 24, 44], [306, 26, 40]] as const) c.rect(x, y, w, 3, '5').rect(x + 10, y - 3, w - 26, 3, '5');
    // the sun on the edge of the sea
    c.fill(oval(196, 58, 16, 16), 'y').fill(oval(196, 58, 12, 12), 'a');
    c.rect(0, 58, 360, 86, '3').rect(0, 58, 360, 5, '4');
    for (const [y, w, ink] of [[59, 36, 'a'], [63, 26, 'y'], [68, 34, 'y'], [74, 20, 'b'], [81, 28, 'b'], [89, 18, 'x'], [98, 24, 'x'], [108, 14, 'v'], [119, 18, 'v']] as const) c.rect(196 - (w >> 1) + (y % 4), y, w, 2, ink);
    for (let i = 0; i < 18; i++) c.rect(166 + scatter(i, 5, 186), 80 + scatter(i, 8, 60), 8 + scatter(i, 2, 8), 1, '4');
    // the second ship, further out
    edged(c, (t) => {
      t.fill(poly([[300, 55], [354, 55], [347, 66], [304, 66]]), 'c').rect(300, 55, 54, 1, '7').rect(306, 48, 14, 7, '7').rect(309, 41, 6, 7, '3').rect(309, 43, 6, 2, 'S').rect(308, 50, 3, 3, '3').rect(314, 50, 3, 3, '3');
    });
    suitcase(c, 324, 48, 11, 7, 'f');
    suitcase(c, 337, 49, 9, 6, 'v');
    suitcase(c, 329, 40, 10, 6, 'b');
    c.rect(300, 67, 50, 1, '2');
    // the first one, the sun behind its funnel
    edged(c, (t) => {
      t.fill(poly([[208, 70], [300, 70], [289, 88], [214, 88]]), '2').rect(208, 70, 92, 2, '7').rect(212, 82, 80, 6, 'c').rect(216, 56, 26, 14, '7').rect(216, 56, 26, 2, '8').rect(222, 40, 11, 16, '3').rect(222, 44, 11, 4, 'S');
      for (const x of [219, 227, 235]) t.rect(x, 61, 4, 4, '3');
    });
    c.rect(220, 32, 5, 4, '6').rect(210, 27, 12, 5, '6').rect(200, 23, 10, 4, '6');
    suitcase(c, 246, 60, 16, 10, 'f');
    suitcase(c, 264, 61, 13, 9, 'x');
    suitcase(c, 251, 48, 14, 9, 'v');
    suitcase(c, 268, 51, 9, 7, 'b');
    for (const x of [281, 289]) waver(c, x, 70);
    waver(c, 244, 56);
    c.rect(206, 88, 90, 2, '2').rect(214, 92, 60, 1, '2');
    // the quay, its edge catches the light
    c.rect(0, 96, 150, 48, '0').rect(0, 96, 148, 5, '6').rect(0, 96, 148, 1, '7').rect(0, 101, 148, 43, '2');
    for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) {
      const x = i * 30 - (j % 2) * 15 + 2;
      c.rect(x, 103 + j * 11, Math.min(28, 147 - x), 9, scatter(j * 6 + i, 4, 4) ? '3' : '4');
    }
    c.rect(148, 96, 2, 48, '0').rect(0, 136, 148, 8, '1');
    // the bollard with its rope
    edged(c, (t) => t.rect(18, 73, 52, 7, '1').rect(20, 72, 48, 1, '4').rect(29, 80, 30, 14, '1').rect(30, 80, 2, 14, '4').rect(22, 93, 44, 5, '1').rect(22, 93, 44, 1, '4'));
    for (const y of [81, 85, 89]) c.rect(28, y, 32, 3, 'b').rect(28, y + 2, 32, 1, 'f').rect(37, y, 1, 3, 'f').rect(48, y, 1, 3, 'f');
    c.rect(57, 86, 7, 7, 'b').rect(57, 91, 7, 2, 'f').line(62, 91, 150, 93, 'b', 2).line(150, 94, 172, 114, 'b', 2);
    // his letter box on top, and who sits on it
    c.art(32, 56, LETTER_BOX);
    c.art(36, 44, GULL, { flip: true }).rect(44, 54, 1, 2, 'y').rect(49, 54, 1, 2, 'y');
    // his boat
    f.rect(170, 128, 76, 2, '2');
    edged(f, (t) => t.fill(poly([[164, 110], [252, 110], [240, 128], [178, 128]]), 'P').rect(164, 110, 88, 3, 'S').rect(184, 120, 54, 1, 'p').rect(181, 124, 57, 4, 'p'));
    f.rect(204, 113, 2, 7, '0').line(200, 108, 258, 124, 'f', 2).rect(256, 123, 10, 4, 'f').rect(166, 111, 4, 4, '0');
  }),
  people: [
    { who: 'star', shirt: 'own', x: 106, footY: 113, action: 'slip_sit_fall', frame: 2, view: 3, shadow: false, within: [96, 97, 21, 18] },
    { who: 'star', shirt: 'own', x: 106, footY: 120, action: 'corner_arm_raise_signal', frame: 4, view: 3, flip: true, shadow: false, within: [76, 60, 60, 37] },
  ],
};

// ---------------------------------------------------------------------------------------------

/** a cactus in its pot, `y` is the sill, `h` how tall it has grown */
function cactus(c: PixelCanvas, x: number, y: number, h: number, flowers: boolean): void {
  edged(c, (t) => {
    t.rect(x - 5, y - 8, 11, 3, 'P').rect(x - 4, y - 5, 9, 5, 'P').rect(x - 4, y - 5, 9, 1, 'p');
    const top = y - 8 - h;
    t.rect(x - 2, top + 1, 5, h - 1, 'w').rect(x - 1, top, 3, 1, 'w');
    if (h > 14) t.rect(x + 3, top + 13, 5, 3, 'w').rect(x + 6, top + 6, 3, 9, 'w');
    if (h > 24) t.rect(x - 7, top + 19, 5, 3, 'w').rect(x - 8, top + 12, 3, 9, 'w');
    for (let j = top + 3; j < y - 9; j += 4) t.rect(x, j, 1, 2, 'H');
    if (flowers) for (const [fx, fy] of [[x, top - 3], [x + 7, top + 3], [x - 7, top + 9]] as const) t.rect(fx - 2, fy, 5, 3, 'x').rect(fx - 1, fy - 1, 3, 5, 'x').rect(fx, fy + 1, 1, 1, 'y');
  });
}

/** a season passes at every window of the corner cafe; only the cactus takes any notice */
const sameTable: ChroniclePicture = {
  label: '비와 눈과 햇빛이 지나도 같은 자리에 앉은 선수',
  art: {
    ...photoArt((c, f) => {
      const parts = [
        { x: 0, sky: '1', wall: '2', trim: '4', street: '1', kerb: '3', panel: '1' },
        { x: 120, sky: '3', wall: '3', trim: '5', street: '4', kerb: '6', panel: '2' },
        { x: 240, sky: '4', wall: '4', trim: '6', street: 'z', kerb: '6', panel: '3' },
      ] as const;
      parts.forEach(({ x, sky, wall, trim, street, kerb, panel }, n) => {
        const sunny = n === 2;
        c.rect(x, 0, 120, 22, sky).rect(x, 20, 120, 100, wall).rect(x, 20, 120, 4, trim).rect(x, 24, 120, 1, '0').rect(x, 119, 120, 25, street).rect(x, 119, 120, 3, kerb);
        c.rect(x + 12, 109, 98, 7, panel);
        // the same room every time
        c.rect(x + 11, 31, 102, 71, '0').rect(x + 13, 33, 98, 67, sunny ? 'f' : 'e').rect(x + 13, 76, 98, 24, sunny ? 'e' : 'd');
        if (!sunny) c.fill(poly([[x + 68, 38], [x + 78, 38], [x + 99, 86], [x + 47, 86]]), 'f');
        c.rect(x + 72, 33, 2, 5, '0').rect(x + 66, 38, 14, 3, '0').rect(x + 65, 41, 16, 2, sunny ? 'd' : 'y');
        // table and cup in front of him
        f.rect(x + 42, 89, 66, 2, '0').rect(x + 43, 86, 64, 3, 'b').rect(x + 43, 86, 64, 1, 'y').rect(x + 72, 91, 6, 9, '0');
        f.rect(x + 89, 77, 13, 7, '0').rect(x + 88, 77, 10, 9, '0').rect(x + 98, 79, 2, 3, '7').rect(x + 98, 80, 1, 1, '0').rect(x + 89, 78, 8, 7, '8').rect(x + 89, 84, 8, 1, '6');
        f.rect(x + 11, 100, 102, 2, '0').rect(x + 7, 102, 110, 4, trim).rect(x + 7, 106, 110, 1, '0');
        cactus(f, x + 27, 100, [6, 18, 32][n], sunny);
      });
      // rain: a cloud over the roof, drops on the glass, light in the puddles
      c.fill(oval(28, 0, 34, 13), '2').fill(oval(76, 2, 30, 13), '2');
      for (let i = 0; i < 30; i++) {
        const x = 4 + scatter(i, 5, 106);
        const y = 4 + scatter(i, 9, 122);
        if (Math.abs(x - 73) > 16 || y < 48 || y > 90) f.rect(x + 2, y, 1, 3, '6').rect(x + 1, y + 3, 1, 3, '6');
      }
      c.fill(oval(62, 134, 40, 6), '2').rect(44, 131, 36, 1, 'b').rect(50, 134, 28, 1, 'f').rect(42, 137, 20, 1, 'f');
      c.rect(90, 130, 8, 1, '5').rect(20, 135, 10, 1, '5');
      // snow: on the ledges, on the pavement with the marks of a bird
      f.rect(120, 17, 120, 4, '8').rect(127, 99, 110, 4, '8').rect(131, 103, 24, 2, '8').rect(176, 103, 34, 2, '8').rect(136, 21, 30, 2, '8').rect(190, 21, 22, 2, '8');
      c.fill(join(oval(156, 122, 34, 6), oval(216, 122, 24, 5), box(122, 119, 116, 4)), '6');
      for (let i = 0; i < 7; i++) c.rect(140 + i * 13, 134 - (i % 2) * 3, 1, 3, '3').rect(139 + i * 13, 135 - (i % 2) * 3, 3, 1, '3');
      for (let i = 0; i < 34; i++) {
        const x = 122 + scatter(i, 15, 114);
        const y = 2 + scatter(i, 19, 124);
        if (Math.abs(x - 193) > 16 || y < 48 || y > 90) f.rect(x, y, 2, 2, i % 3 ? '8' : '7');
      }
      // sun: it comes over the roof and lies on the wall and the pavement
      c.fill(oval(334, 4, 14, 14), 'y').fill(oval(334, 4, 11, 11), 'a').rect(256, 9, 34, 3, '5').rect(264, 6, 18, 3, '5');
            c.fill(poly([[340, 33], [351, 33], [351, 44], [300, 100], [276, 100]]), 'b');
      // drain pipes between the seasons
      for (const x of [118, 238]) c.rect(x, 20, 4, 99, '0').rect(x + 1, 20, 2, 99, '5');
          }),
    palette: { ...HOUSE, w: '#4f8f62', z: '#695e4e' },
  },
  people: [0, 120, 240].map((x): PersonInPhoto => ({ who: 'star', shirt: 'own', x: x + 73, footY: 112, action: 'story_team_hug', frame: 4, view: 3, shadow: false, within: [x + 13, 33, 98, 56] })),
};

// ---------------------------------------------------------------------------------------------

/** a small house seen straight on; `x` is its left wall, 66 wide, the pavement at y 112 */
function smallHouse(c: PixelCanvas, x: number, his: boolean): void {
  const wall = his ? 'w' : 'z';
  const frame = his ? '7' : '6';
  c.rect(x + 46, 12, 8, 18, 'c').rect(x + 44, 10, 12, 3, '2');
  c.fill(poly([[x - 3, 46], [x + 33, 16], [x + 69, 46]]), '2').rect(x - 3, 45, 72, 3, '1');
  c.fill(poly([[x + 5, 46], [x + 33, 22], [x + 61, 46]]), wall).rect(x + 1, 48, 64, 64, wall).rect(x + 63, 48, 2, 64, his ? 'z' : 'e');
  // attic window, window, door
  c.rect(x + 27, 32, 12, 11, frame).rect(x + 28, 33, 10, 9, '1').rect(x + 32, 33, 2, 9, frame);
  c.rect(x + 36, 60, 22, 26, frame).rect(x + 38, 62, 18, 22, '1').rect(x + 46, 62, 2, 22, frame).rect(x + 38, 72, 18, 1, frame).rect(x + 34, 86, 26, 3, '5');
  c.rect(x + 7, 58, 22, 54, frame).rect(x + 9, 60, 18, 52, his ? 'r' : 'c').rect(x + 11, 63, 14, 16, '1').rect(x + 24, 86, 2, 3, 'y');
}

/** a removal van from the side, going right; what does not go in goes on top */
function van(c: PixelCanvas, x: number, y: number, load: 'sofa' | 'lamp' | 'carpet' | 'chairs'): void {
  c.rect(x + 1, y + 1, 62, 2, '1');
  edged(c, (t) => {
    if (load === 'sofa') t.rect(x + 6, y - 50, 32, 9, 'v').rect(x + 3, y - 47, 6, 9, 'v').rect(x + 35, y - 47, 6, 9, 'v').rect(x + 9, y - 42, 26, 4, 'x');
    if (load === 'lamp') t.rect(x + 13, y - 48, 2, 10, 'b').fill(poly([[x + 9, y - 58], [x + 19, y - 58], [x + 23, y - 48], [x + 5, y - 48]]), 'y').rect(x + 26, y - 46, 14, 8, 'f').rect(x + 28, y - 44, 10, 1, 'b').rect(x + 28, y - 41, 10, 1, 'b');
    if (load === 'carpet') t.rect(x + 2, y - 44, 44, 6, 'c').rect(x + 6, y - 50, 38, 6, 'b').rect(x + 1, y - 44, 4, 6, 'x').rect(x + 5, y - 50, 4, 6, 'y');
    if (load === 'chairs') t.rect(x + 6, y - 54, 3, 16, 'f').rect(x + 9, y - 46, 12, 3, 'f').rect(x + 18, y - 43, 3, 5, 'f').rect(x + 39, y - 54, 3, 16, 'f').rect(x + 27, y - 46, 12, 3, 'f').rect(x + 27, y - 43, 3, 5, 'f');
    t.rect(x, y - 38, 44, 32, '5').rect(x, y - 38, 44, 2, '7').rect(x, y - 24, 44, 4, '3');
    t.rect(x + 45, y - 28, 12, 22, '4').rect(x + 57, y - 18, 6, 12, '4').fill(poly([[x + 57, y - 28], [x + 63, y - 18], [x + 57, y - 18]]), '4').rect(x + 45, y - 28, 12, 1, '6');
    t.fill(poly([[x + 48, y - 26], [x + 56, y - 26], [x + 60, y - 18], [x + 48, y - 18]]), '1').rect(x, y - 6, 63, 3, '2').rect(x + 61, y - 14, 2, 4, 'a');
  });
  for (const wx of [x + 12, x + 50]) c.fill(oval(wx, y - 4, 6, 6), '0').fill(oval(wx, y - 4, 2, 2), '6');
}

/** the whole street moves out; his own cart has been standing there so long that he waters it */
const movingDay: ChroniclePicture = {
  label: '이삿짐 차들 사이에 남아 꽃에 물을 주는 선수',
  when: (s) => !!s.changed,
  art: {
    ...photoArt((c, f) => {
      c.rect(0, 0, 360, 114, '4');
      for (const [x, y, w] of [[96, 9, 52], [226, 6, 44]] as const) c.rect(x, y, w, 3, '5').rect(x + 10, y - 3, w - 24, 3, '5');
      for (let i = 0; i < 5; i++) smallHouse(c, 3 + i * 72, i === 3);
      for (let i = 0; i < 4; i++) c.rect(69 + i * 72, 60, 6, 52, 'G').rect(69 + i * 72, 58, 6, 3, 'H');
      c.rect(0, 112, 360, 6, '3').rect(0, 112, 360, 1, '5').rect(0, 118, 360, 26, '2').rect(0, 118, 360, 2, '1');
      van(c, 6, 128, 'sofa');
      van(c, 78, 128, 'lamp');
      van(c, 150, 128, 'carpet');
      van(c, 303, 128, 'chairs');
      // his step, and a cart that never got any further
      c.rect(220, 108, 34, 4, '5').rect(220, 107, 34, 1, '6').rect(217, 112, 40, 6, '4').rect(217, 112, 40, 1, '6');
      edged(c, (t) => {
        t.rect(269, 104, 27, 12, 'f').rect(269, 104, 27, 1, 'b').rect(269, 110, 27, 1, 'e');
        for (const [x, y] of [[271, 96], [277, 93], [283, 95], [289, 94], [294, 98], [269, 100]] as const) t.rect(x - 3, y + 2, 7, 6, 'H');
        for (const [x, y] of [[271, 94], [278, 90], [285, 93], [292, 92], [274, 99], [283, 99], [291, 98]] as const) t.rect(x - 2, y, 4, 3, 'r').px(x - 1, y, 'x');
      });
      for (const x of [275, 290]) c.fill(oval(x, 119, 6, 6), '0').fill(oval(x, 119, 3, 3), 'b');
      // the watering can in his hand
      edged(f, (t) => {
        t.rect(239, 98, 13, 12, 'b').rect(239, 98, 13, 2, 'y').rect(249, 100, 3, 10, 'f').line(252, 104, 260, 92, 'b', 3).fill(poly([[257, 91], [261, 87], [265, 91], [261, 95]]), 'y');
        t.rect(239, 93, 2, 5, 'b').rect(249, 93, 2, 5, 'b').rect(240, 92, 10, 2, 'b');
      });
      for (const [x, y] of [[266, 87], [269, 90], [267, 93], [272, 87]] as const) f.rect(x, y, 1, 3, '8');
    }),
    palette: { ...HOUSE, z: '#504238', w: '#76614e' },
  },
  people: [{ who: 'star', shirt: 'own', x: 226, footY: 122, action: 'mate_point_thanks', frame: 4, view: 0 }],
};

// ---------------------------------------------------------------------------------------------

/** the crown of a palm, `x` and `y` where the leaves grow out */
function palmLeaves(c: PixelCanvas, x: number, y: number): void {
  edged(c, (t) => {
    for (const [dx, up, len, ink] of [[-1, 6, 34, 'G'], [1, 5, 36, 'G'], [-1, 13, 24, 'H'], [1, 13, 26, 'H'], [-1, 1, 24, 'H'], [1, 0, 26, 'H']] as const)
      for (let i = 0; i < len; i++) {
        const k = i / len;
        const top = Math.round(y - up * Math.sin(k * 2.4) * 1.5 + k * k * (26 - up));
        t.rect(x + dx * i, top, 1, Math.max(2, Math.round((i % 5 === 4 ? 4 : 7) * (1 - k * 0.75))), ink);
      }
    t.rect(x - 4, y + 4, 4, 4, 'f').rect(x + 1, y + 5, 4, 4, 'f').rect(x - 4, y + 4, 1, 1, 'b').rect(x + 1, y + 5, 1, 1, 'b');
  });
}

/** no thank you: the raft became a goal, and now he cannot possibly leave */
const islandGoal: ChroniclePicture = {
  label: '섬에 남아 구조선을 돌려보내는 선수',
  art: {
    ...photoArt((c, f) => {
      bands(c, 0, [['4', 28], ['5', 8]]);
      c.rect(116, 12, 50, 3, '5').rect(126, 9, 24, 3, '5');
      c.rect(0, 36, 360, 108, 'w').rect(0, 36, 360, 1, '6');
      for (let i = 0; i < 26; i++) {
        const y = 42 + scatter(i, 4, 96);
        c.rect(scatter(i, 7, 346), y, 5 + (y >> 4) + scatter(i, 2, 6), 1, '5');
      }
      // a sailing ship has stopped for him
      edged(c, (t) => {
        t.fill(poly([[284, 32], [326, 32], [321, 39], [289, 39]]), 'f').rect(284, 32, 42, 1, 'b').rect(296, 6, 1, 26, 'b').rect(312, 8, 1, 24, 'b');
        t.rect(289, 8, 14, 8, '7').rect(287, 18, 18, 11, '7').rect(306, 10, 12, 7, '7').rect(304, 19, 17, 10, '7').rect(299, 18, 6, 11, '6').rect(315, 19, 6, 10, '6').rect(297, 4, 7, 3, 'r');
      });
      // the island, wet at the edge
      c.fill(oval(136, 113, 112, 27), '6').fill(oval(136, 112, 109, 25), 'f').fill(oval(136, 109, 104, 22), 'z');
      c.fill(oval(58, 101, 24, 6), 'G').fill(oval(66, 99, 20, 4), 'H');
      // the palm
      for (let i = 0; i < 78; i++) c.rect(Math.round(52 - 14 * Math.sin((i / 78) * 1.7)) + 6, 102 - i, 5, 1, i % 6 ? 'f' : 'e').rect(Math.round(52 - 14 * Math.sin((i / 78) * 1.7)) + 5, 102 - i, 1, 1, '0').rect(Math.round(52 - 14 * Math.sin((i / 78) * 1.7)) + 11, 102 - i, 1, 1, '0');
      palmLeaves(c, 47, 24);
      // a goal of logs, a net of seaweed
      c.fill(poly([[88, 104], [158, 104], [152, 96], [96, 96]]), 'f');
      for (let i = 0; i < 9; i++) {
        const x = 91 + i * 8;
        const len = 38 + scatter(i, 3, 10);
        for (let j = 0; j < len; j++) c.rect(x + [0, 1, 1, 0, -1, -1][(j >> 1) % 6], 58 + j, 2, 1, 'H');
        for (let j = 4 + (i % 3); j < len - 2; j += 7) c.rect(x + (j % 2 ? 2 : -2), 58 + j, 2, 3, 'H');
      }
      for (const y of [68, 80]) c.rect(88, y, 72, 1, 'H');
      edged(c, (t) => {
        t.rect(80, 51, 88, 6, 'f').rect(80, 51, 88, 2, 'x').rect(84, 57, 6, 49, 'f').rect(84, 57, 2, 49, 'x').rect(158, 57, 6, 49, 'f').rect(158, 57, 2, 49, 'x');
        for (const x of [83, 157]) t.rect(x, 50, 8, 1, 'y').rect(x, 53, 8, 1, 'y').rect(x, 56, 8, 1, 'y');
        t.rect(110, 52, 3, 1, 'e').rect(134, 54, 4, 1, 'e').rect(86, 78, 2, 3, 'e').rect(160, 90, 2, 3, 'e');
      });
      c.art(150, 116, BALL);
      // the rescue
      c.rect(262, 112, 74, 2, '3');
      edged(f, (t) => {
        // a sailor in a life jacket holds out the ring
        t.rect(294, 72, 11, 10, '3').rect(293, 68, 13, 4, '7').rect(295, 66, 9, 2, '7').rect(292, 83, 15, 16, 'y').rect(298, 83, 3, 16, 'b').rect(292, 90, 15, 2, 'b');
        t.fill(poly([[293, 84], [293, 90], [277, 82], [279, 77]]), '3').rect(306, 85, 5, 12, '3');
        t.fill(oval(271, 74, 10, 10), '8').fill(oval(271, 74, 5, 5), '');
        for (const [x, y, w, h] of [[269, 64, 4, 6], [269, 79, 4, 6], [260, 72, 7, 4], [276, 72, 7, 4]] as const) t.rect(x, y, w, h, 'r');
        t.fill(poly([[258, 98], [336, 98], [326, 112], [268, 112]]), '6').rect(258, 98, 78, 2, '8').rect(268, 107, 58, 5, '5');
      });
      f.line(306, 95, 346, 116, '0', 4).line(307, 96, 345, 116, 'b', 2).rect(342, 114, 10, 6, '0').rect(343, 115, 8, 4, 'b');
    }),
    palette: { ...HOUSE, w: '#0e3240', z: '#776542' },
  },
  people: [{ who: 'star', shirt: 'own', x: 200, footY: 124, action: 'react_innocent_palms', frame: 2, view: 3, flip: true }],
};

// ---------------------------------------------------------------------------------------------

/** one of his football boots from the side, toe to the left, 46 wide, standing on `y`. The older, the more mended */
function oldBoot(c: PixelCanvas, x: number, y: number, age: 0 | 1 | 2): void {
  const [ink, dark] = age === 2 ? ['p', 'c'] : ['P', 'p'];
  edged(c, (t) => {
    t.fill(join(poly([[x + 26, y - 31], [x + 42, y - 28], [x + 43, y - 6], [x + 8, y - 6], [x + 8, y - 16], [x + 17, y - 19]]), oval(x + 10, y - 9, 10, 7)), ink);
    t.rect(x, y - 6, 44, 4, '').rect(x + 39, y - 27, 3, 21, dark);
    t.rect(x, y - 5, 44, 2, 'S');
    for (const sx of [4, 12, 30, 38]) t.rect(x + sx, y - 3, 4, 3, '1');
    if (age < 2) for (const [lx, ly] of [[17, 19], [20, 22], [23, 25]] as const) t.rect(x + lx, y - ly, 5, 1, 'S');
    if (age > 0) t.rect(x + 8, y - 14, 9, 7, 'b').rect(x + 8, y - 11, 1, 1, 'e').rect(x + 12, y - 14, 1, 1, 'e').rect(x + 16, y - 11, 1, 1, 'e');
    if (age === 1) t.rect(x + 28, y - 28, 2, 8, 'S');
    // the sole hangs open at the toe, but the window has light and a curtain
    if (age === 2) t.rect(x - 1, y - 6, 12, 2, '').rect(x, y - 4, 8, 2, 'S').rect(x + 24, y - 26, 13, 12, '0').rect(x + 25, y - 25, 11, 10, 'a').rect(x + 25, y - 25, 11, 2, '8').rect(x + 25, y - 23, 3, 6, '8').rect(x + 33, y - 23, 3, 6, '8').rect(x + 27, y - 22, 1, 4, 'x').rect(x + 33, y - 22, 1, 4, 'x');
  });
}

const MOUSE = [
  '..000...000..',
  '.06660.06660.',
  '.06xx000xx60.',
  '.06x66666x60.',
  '..066666660..',
  '..060666060..',
  '..066666660..',
  '...0660660...',
  '..06606066060',
  '..06666666000',
];

/** a striped sock where the sprite has a boot */
const SOCK = ['..000000.', '..0PPPPP0', '..0SSSSS0', '..0PPPPP0', '..0SSSSS0', '.00PPPPP0', '0PPPPPPP0', '0PPPPPPP0', '0SSPPPPP0', '0SSPPPP0.', '.000000..'];

/** he sits in his socks and waits, he does not want new ones */
const cobblerSocks: ChroniclePicture = {
  label: '오래 신은 축구화를 고치러 온 선수',
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, '1');
    // the vault
    c.fill(join(oval(180, 74, 204, 72), box(0, 74, 360, 50)), '3');
    c.rect(0, 118, 360, 26, '2').rect(0, 118, 360, 1, '4');
    for (let x = -10; x < 360; x += 44) c.fill(poly([[x + 12, 119], [x + 13, 119], [x, 144], [x - 1, 144]]), '1');
    // the window up to the street, other people's shoes go by
    const arch = oval(278, 46, 58, 42);
    c.fill({ ...arch, has: (x, y) => y < 48 && arch.has(x, y) }, '6');
    const pane = oval(278, 46, 54, 38);
    c.fill({ ...pane, has: (x, y) => y < 46 && pane.has(x, y) }, 'x').fill({ ...pane, has: (x, y) => y >= 38 && y < 46 && pane.has(x, y) }, 'v');
    for (const [x, w] of [[238, 6], [252, 6], [298, 7], [310, 7]] as const) c.fill({ ...pane, has: (px, py) => pane.has(px, py) && ((px >= x && px < x + w && py < 39) || (px >= x - 5 && px < x + w && py >= 35 && py < 39)) }, '0');
    c.rect(277, 9, 2, 37, '6').rect(218, 46, 120, 4, '6').rect(218, 50, 120, 1, '2');
    // lamp and its light
    c.fill(poly([[62, 32], [90, 32], [140, 118], [12, 118]]), 'f').rect(12, 118, 128, 7, 'e');
    c.rect(75, 0, 2, 24, '0').fill(poly([[68, 21], [84, 21], [94, 31], [58, 31]]), '0').rect(62, 31, 28, 3, 'a');
    // the cobbler bends over a boot on his iron
    c.fill(oval(56, 65, 9, 9), '0').rect(47, 56, 18, 6, '0').rect(62, 60, 10, 2, '0').rect(64, 65, 3, 3, '0');
    c.fill(poly([[34, 126], [36, 88], [46, 76], [62, 74], [72, 84], [70, 126]]), '0');
    c.fill(poly([[62, 78], [80, 88], [98, 86], [98, 92], [78, 95], [60, 88]]), '0');
    c.fill(poly([[52, 76], [70, 80], [84, 68], [88, 72], [72, 88], [54, 88]]), '0').line(85, 71, 90, 58, 'b', 2).rect(83, 53, 14, 6, '0').rect(84, 54, 12, 1, '5');
    c.rect(74, 104, 62, 4, 'b').rect(74, 107, 62, 2, 'e').rect(78, 109, 5, 17, 'd').rect(127, 109, 5, 17, 'd').rect(108, 96, 4, 8, '0').rect(102, 102, 16, 2, '0');
    edged(c, (t) => t.fill(poly([[96, 89], [122, 89], [122, 98], [116, 98], [113, 95], [98, 95]]), 'P').rect(96, 87, 26, 2, 'S'));
    for (const x of [99, 105, 113, 118]) c.rect(x, 84, 3, 2, '0');
    // his stool
    c.rect(152, 118, 38, 4, 'b').rect(152, 121, 38, 1, 'f').rect(156, 122, 4, 12, 'f').rect(182, 122, 4, 12, 'f').rect(150, 133, 42, 2, '1');
    // three seasons on the counter
    f.rect(208, 116, 152, 28, '0').rect(208, 116, 152, 4, 'f').rect(208, 116, 152, 1, 'b').rect(210, 121, 150, 23, 'e').rect(260, 122, 1, 22, 'd').rect(310, 122, 1, 22, 'd');
    oldBoot(f, 214, 116, 0);
    oldBoot(f, 262, 116, 1);
    f.art(338, 78, MOUSE);
    oldBoot(f, 310, 116, 2);
    f.art(155, 125, SOCK).art(177, 125, SOCK, { flip: true });
  }),
  people: sitting(170, 134, { action: 'idle', frame: 1, view: 3 }),
};

// ---------------------------------------------------------------------------------------------

/** the scarf lying flat, from x to x2; stripes every eight dots */
function scarf(c: PixelCanvas, x: number, y: number, x2: number, h: number): void {
  c.rect(x, y - 1, x2 - x, h + 2, '0');
  for (let i = x; i < x2; i++) c.rect(i, y, 1, h, (i - x) % 16 < 8 ? 'P' : 'S');
}

/** a training cone that somebody has knitted a hat for */
function warmCone(c: PixelCanvas, x: number, y: number): void {
  c.rect(x - 8, y, 17, 1, 'g');
  edged(c, (t) => {
    t.fill(poly([[x - 2, y - 14], [x + 3, y - 14], [x + 7, y - 2], [x - 6, y - 2]]), 'x').rect(x - 7, y - 2, 15, 2, 'x');
    t.rect(x - 3, y - 14, 7, 4, 'P').rect(x - 4, y - 11, 9, 2, 'S').rect(x - 1, y - 17, 3, 3, 'S');
  });
}

/** the substitute who is never needed has found something to do */
const knittingSub: ChroniclePicture = {
  label: '한 번도 나갈 일이 없어 뜨개질만 하는 후보와 뛰는 선수',
  when: (s) => !!s.everpresent,
  art: { ...photoArt((c, f) => {
    bands(c, 0, [['3', 24], ['4', 32]]);
    c.rect(214, 11, 50, 3, '4').rect(226, 8, 24, 3, '4');
    for (let i = 0; i < 16; i++) c.fill(oval(i * 25 - 4, 52 - scatter(i, 4, 8), 17, 16), 'fcfvbcf'[scatter(i, 9, 7)]);
    c.rect(0, 56, 360, 10, '2').rect(0, 56, 360, 1, '4');
    c.rect(0, 66, 360, 78, 'h');
    for (let x = 0; x < 360; x += 80) c.fill(poly([[x + 20, 66], [x + 50, 66], [x + 36, 144], [x - 4, 144]]), 'G');
    // the dugout with its five empty seats
    c.rect(16, 104, 130, 3, 'g');
    c.fill(poly([[14, 104], [14, 52], [24, 40], [138, 40], [146, 50], [146, 104]]), '0').fill(poly([[17, 102], [17, 53], [26, 43], [136, 43], [143, 52], [143, 102]]), '4').rect(17, 60, 126, 1, '5');
    for (let i = 0; i < 5; i++) c.rect(22 + i * 24, 66, 20, 20, '0').rect(23 + i * 24, 67, 18, 18, 'p').rect(23 + i * 24, 67, 18, 4, 'P').rect(22 + i * 24, 87, 20, 6, '0').rect(23 + i * 24, 88, 18, 4, 'p').rect(30 + i * 24, 93, 4, 9, '0');
    c.rect(17, 102, 126, 2, '1');
    // the substitute: a hat of his own make, the needles low in his lap, the scarf comes out between his boots
    edged(f, (t) => t.fill({ ...oval(80, 67, 13, 13), y1: 65 }, 'P').rect(67, 63, 26, 4, 'S').rect(77, 50, 6, 5, 'S'));
    for (const x of [72, 79, 86]) f.rect(x, 63, 2, 4, 's');
    for (const x of [66, 86]) edged(f, (t) => t.rect(x + 1, 88, 7, 8, 'l').rect(x + 2, 96, 5, 8, 'P').rect(x + 2, 97, 5, 1, 'S').rect(x, 103, 9, 4, '7').rect(x, 106, 9, 1, '5'));
    f.rect(75, 91, 11, 24, '0');
    for (let y = 92; y < 114; y++) f.rect(76, y, 9, 1, (y - 90) % 14 < 7 ? 'S' : 'P');
    edged(f, (t) => t.line(61, 86, 74, 92, '8', 2).line(99, 86, 86, 92, '8', 2).rect(58, 84, 4, 4, 'y').rect(99, 84, 4, 4, 'y'));
    edged(f, (t) => t.rect(71, 89, 6, 5, 'w').rect(84, 89, 6, 5, 'w'));
    // the wool
    c.fill(oval(112, 98, 6, 6), '0').fill(oval(112, 98, 5, 5), 'P').line(109, 95, 114, 100, 'p').line(108, 98, 111, 101, 'p').line(112, 94, 115, 97, 'p');
    // the touchline, and the scarf all the way along it
    c.rect(0, 114, 322, 2, '6').line(320, 114, 350, 144, '6', 2).line(298, 116, 304, 122, '6').line(304, 122, 316, 125, '6').line(316, 125, 331, 125, '6');
    scarf(c, 76, 111, 308, 8);
    // the corner flag has a warm neck by now
    c.rect(319, 56, 5, 62, '0').rect(320, 57, 3, 61, 'y');
    edged(c, (t) => t.fill(poly([[323, 57], [346, 64], [323, 72]]), 'P'));
    edged(c, (t) => {
      for (let y = 0; y < 22; y++) t.rect(327, 84 + y, 7, 1, y % 12 < 6 ? 'S' : 'P');
      t.rect(327, 106, 1, 3, 'P').rect(330, 106, 1, 3, 'P').rect(333, 106, 1, 3, 'P');
    });
    for (const y of [92, 81]) edged(c, (t) => { for (let i = 0; i < 20; i++) t.rect(312 + i, y + 4 - (i >> 2), 1, 7, i % 12 < 6 ? 'P' : 'S'); });
    edged(c, (t) => { for (let i = 0; i < 12; i++) t.rect(303 + i, 111 - i, 1, 8, i % 12 < 6 ? 'S' : 'P'); });
    for (let i = 0; i < 22; i++) c.rect(scatter(i, 6, 352), 121 + scatter(i, 8, 22), 3, 2, i % 2 ? 'b' : 'x');
    for (const x of [96, 124, 152]) warmCone(f, x, 138);
  }), palette: { ...HOUSE, w: '#f0be94' } },
  people: [
    ...sitting(80, 104, { action: 'idle', frame: 1, view: 3, faceMood: 'determined' }, { who: 11, shirt: 'ours' }).slice(1),
    { who: 'star', shirt: 'own', x: 226, footY: 136, action: 'jog', frame: 1, view: 0, faceMood: 'determined' },
  ],
};

// ---------------------------------------------------------------------------------------------

/** in the fog at dawn: other people set their watches by the church clock, the porter by him */
const porterWatch: ChroniclePicture = {
  label: '안개 낀 아침, 매일 같은 시각에 출근하는 선수',
  when: (s) => !!s.everpresent,
  art: { ...photoArt((c, f) => {
    c.rect(0, 0, 360, 144, 'w');
    // what is left of trees and a lamp
    c.fill(oval(40, 48, 26, 28), '3').rect(37, 70, 6, 42, '3').fill(oval(92, 60, 17, 20), '3').rect(90, 78, 4, 32, '3');
    c.fill(oval(178, 30, 26, 20), '4').fill(oval(178, 30, 16, 12), '5').rect(177, 26, 2, 84, '3').rect(170, 22, 16, 5, '3').rect(172, 27, 12, 3, 'a');
    c.rect(0, 108, 360, 36, '3');
    for (const [x, y, w, h] of [[40, 108, 90, 7], [160, 106, 60, 5], [330, 104, 60, 8]] as const) c.fill(oval(x, y, w, h), 'w');
    // the lodge
    c.fill(oval(282, 74, 92, 54), '4').rect(0, 121, 360, 23, '3');
    c.rect(238, 44, 92, 78, '0').rect(240, 46, 88, 75, 'c');
    for (let y = 53; y < 120; y += 7) for (let x = 242 + (y % 2) * 7; x < 316; x += 14) c.rect(x, y, 11, 1, 'e');
    c.fill(poly([[226, 46], [246, 24], [322, 24], [342, 46]]), '0').fill(poly([[230, 44], [248, 26], [320, 26], [338, 44]]), '2').rect(230, 43, 108, 1, '4').rect(304, 8, 12, 17, '0').rect(306, 10, 8, 15, 'c').rect(302, 7, 16, 3, '0');
    c.rect(248, 56, 44, 38, '0').rect(250, 58, 40, 34, 'y').rect(250, 58, 40, 2, 'a').rect(278, 64, 1, 28, 'b');
    c.rect(300, 60, 21, 61, '0').rect(302, 62, 17, 59, '3').rect(305, 66, 11, 16, '1').rect(315, 92, 2, 3, 'y');
    c.rect(242, 93, 56, 4, '6').rect(242, 97, 56, 1, '0');
    // the barrier, its far end is lost in the fog
    for (let i = 0; i < 13; i++) c.rect(194 - i * 12, 96, 12, 5, i % 2 ? (i < 6 ? '7' : i < 10 ? '6' : '5') : i < 6 ? 'r' : i < 10 ? 'c' : 'v');
    c.rect(50, 96, 150, 1, '4').rect(196, 88, 14, 34, '0').rect(198, 90, 10, 32, 'b').rect(198, 90, 10, 2, 'y').rect(200, 100, 6, 3, 'e');
    // his way, worn smooth in three years
    c.rect(0, 128, 360, 8, 'w').rect(40, 128, 320, 8, '5').rect(76, 128, 200, 7, '6').rect(84, 128, 160, 1, '7').rect(76, 135, 220, 1, '2');
    // the porter leans out, he has eyes only for the watch
    f.fill(poly([[284, 93], [276, 76], [262, 76], [246, 86], [244, 94]]), '0').fill(oval(251, 75, 8, 9), '0').rect(243, 62, 18, 3, '0').rect(244, 65, 16, 4, '0').rect(235, 69, 18, 2, '0').rect(244, 63, 16, 1, '4').rect(244, 67, 16, 1, '4').rect(240, 76, 4, 3, '0');
    f.fill(poly([[258, 84], [262, 92], [240, 101], [236, 94]]), '0');
    f.line(246, 92, 233, 104, 'b', 1);
    edged(f, (t) => t.fill(oval(231, 101, 7, 7), 'y').fill(oval(231, 101, 5, 5), '8').rect(229, 92, 4, 2, 'y'));
    f.rect(231, 97, 1, 5, '0').rect(231, 101, 3, 1, '0').rect(236, 92, 6, 7, '0');
    // fog in front of everything
    f.fill(join(oval(0, 142, 74, 12), oval(60, 146, 60, 9)), 'w').fill(oval(356, 140, 50, 12), 'w');
  }, [
    ['hero-pixel-twinkle-slow', (c) => { c.rect(150, 92, 7, 3, '6').rect(152, 90, 6, 2, '6').rect(159, 91, 4, 3, '6'); }],
  ]), palette: { ...HOUSE, w: '#283d5e' } },
  people: [{ who: 'star', shirt: 'own', x: 134, footY: 133, action: 'walk_scan', frame: 1, view: 0, faceMood: 'confident', shadow: false }],
};

// ---------------------------------------------------------------------------------------------

/** the old team bath: the cup puts to sea under a towel, a bar of soap has the command */
const bathRegatta: ChroniclePicture = {
  label: '선수단 목욕탕에 우승컵을 배처럼 띄운 선수',
  when: (s) => !!s.won,
  art: {
    ...photoArt((c, f) => {
      c.rect(0, 0, 360, 104, '2');
      for (let y = 6; y < 92; y += 14) c.rect(0, y, 360, 1, '1');
      for (let x = 10; x < 360; x += 14) c.rect(x, 0, 1, 92, '1');
      c.rect(0, 77, 360, 6, 'p').rect(0, 76, 360, 1, '0').rect(0, 83, 360, 1, '0');
      for (let x = 10; x < 360; x += 14) c.rect(x, 77, 1, 6, '0');
      // the high window and its light
      c.tint(poly([[26, 8], [94, 8], [250, 92], [104, 92]]), { 2: '3', 1: '2' });
      c.rect(24, 6, 72, 34, '0').rect(26, 8, 68, 30, '6').fill(poly([[34, 8], [54, 8], [32, 38], [26, 38], [26, 20]]), '7').rect(59, 8, 2, 30, '0').rect(26, 22, 68, 2, '0').rect(20, 40, 80, 3, '6').rect(20, 43, 80, 1, '1');
      // steam
      for (const [x, y, w, h] of [[276, 28, 46, 11], [310, 18, 38, 12], [240, 34, 26, 7]] as const) c.fill(oval(x, y, w, h), '3');
      // the edge of the bath, the water up to it
      c.rect(0, 92, 360, 7, '4').rect(0, 92, 360, 2, '6').rect(0, 99, 360, 45, 'w').rect(0, 99, 360, 2, '1');
      for (let x = 24; x < 360; x += 48) c.rect(x, 94, 1, 5, '2');
      c.fill(poly([[116, 101], [236, 101], [254, 144], [150, 144]]), 'z');
      // the mast with its towel
      edged(c, (t) => t.rect(138, 8, 4, 84, 'f').rect(138, 8, 1, 84, 'b').rect(136, 6, 8, 3, 'y'));
      edged(c, (t) => {
        t.fill(poly([[142, 14], [174, 17], [190, 32], [192, 50], [182, 66], [142, 66]]), '7').fill(poly([[142, 52], [192, 50], [182, 66], [142, 66]]), '6').fill(poly([[142, 27], [185, 27], [190, 32], [191, 39], [142, 39]]), '5').fill(poly([[142, 28], [186, 28], [190, 32], [191, 38], [142, 38]]), 'P').fill(poly([[142, 14], [150, 15], [150, 66], [142, 66]]), '6').fill(poly([[142, 28], [150, 28], [150, 38], [142, 38]]), 'p');
      });
      cup(c, 146, 86, 65, 64, 10);
      // the captain: soap, a bottle cap on his head, a match for a telescope
      edged(c, (t) => t.fill(join(box(164, 71, 13, 17), box(163, 73, 15, 14)), 'a').rect(175, 73, 3, 14, 'y').rect(166, 79, 7, 1, 'y').rect(166, 82, 7, 1, 'y').rect(162, 66, 17, 4, 'r').rect(164, 63, 13, 3, 'r').rect(165, 63, 5, 1, 'x'));
      for (const x of [163, 167, 171, 175]) c.rect(x, 69, 2, 2, 'c');
      edged(c, (t) => t.rect(179, 74, 12, 2, 'b').rect(191, 73, 4, 4, 'r'));
      // the water in front of them
      f.rect(104, 114, 86, 30, 'z').rect(104, 114, 12, 30, 'w');
      f.fill(poly([[104, 110], [120, 110], [152, 144], [104, 144]]), 'w');
      f.rect(108, 114, 78, 1, '8').rect(98, 117, 12, 1, '7').rect(182, 117, 20, 1, '7').rect(120, 119, 54, 1, '6').rect(126, 125, 40, 1, '6').rect(136, 131, 22, 1, '6');
      f.rect(270, 106, 36, 30, 'w');
      for (const [x, y, w] of [[20, 112, 24], [52, 124, 30], [14, 134, 18], [214, 128, 26], [226, 138, 34], [330, 122, 22], [282, 136, 28], [78, 137, 20]] as const) f.rect(x, y, w, 1, 'z');
      // foam up to his chin
      edged(f, (t) => {
        for (const [x, y, w, h] of [[290, 111, 28, 5], [283, 107, 5, 5], [303, 106, 8, 5], [292, 107, 9, 5], [313, 110, 7, 4], [270, 111, 8, 4]] as const) t.fill(oval(x, y, w, h), '7');
        for (const [x, y, w, h] of [[283, 105, 4, 3], [303, 104, 6, 3], [292, 105, 6, 3]] as const) t.fill(oval(x, y, w, h), '8');
      }, 'z');
      for (const [x, y, w] of [[236, 112, 14], [340, 112, 10], [34, 106, 12]] as const) f.fill(oval(x, y, w, 2), '7');
      // a towel on his head
      edged(f, (t) => {
        t.fill(poly([[279, 87], [280, 81], [284, 78], [293, 78], [297, 81], [298, 87]]), '7').rect(277, 84, 23, 4, '8').rect(277, 87, 23, 1, '6');
        for (const x of [274, 303]) t.fill(oval(x, 85, 5, 5), '8').rect(x - 2, 83, 4, 1, '5').rect(x + 1, 84, 1, 3, '5').rect(x - 1, 86, 2, 1, '5').rect(x - 2, 85, 1, 1, '5');
      });
    }),
    palette: { ...HOUSE, w: '#1a3c47', z: '#265260' },
  },
  people: [{ who: 'star', shirt: 'own', x: 288, footY: 134, action: 'mate_thumbs_up', frame: 3, view: 3, faceMood: 'joy', shadow: false }],
};

// ---------------------------------------------------------------------------------------------

/** a seedling with two leaves on the soil at `y`, and next to it a small corner flag for a label */
function seedling(c: PixelCanvas, x: number, y: number, h: number): void {
  edged(c, (t) => t.rect(x, y - h, 1, h, 'w').rect(x - 4, y - h - 1, 4, 2, 'w').rect(x + 1, y - h - 2, 4, 2, 'w').rect(x + 8, y - 15, 1, 15, 'y').fill(poly([[x + 9, y - 15], [x + 16, y - 12], [x + 9, y - 8]]), 'P'));
}

/** the groundswoman's shed in the rain: the cup is in daily use, for sugar */
const sugarCup: ChroniclePicture = {
  label: '우승컵을 설탕 그릇으로 쓰는 창고의 두 사람',
  when: (s) => !!s.won,
  art: { ...photoArt((c, f) => {
    c.rect(0, 0, 360, 144, 'e');
    for (let x = 14; x < 360; x += 26) c.rect(x, 0, 1, 114, 'd');
    c.rect(0, 0, 360, 7, 'd').rect(0, 7, 360, 2, '0').rect(0, 112, 360, 32, 'd').rect(0, 112, 360, 1, 'f');
    // the glow of the stove
    c.tint(join(oval(312, 96, 118, 74), oval(312, 124, 150, 18)), { e: 'f', d: 'e' });
    // rain at the window
    c.rect(20, 18, 62, 44, '0').rect(22, 20, 58, 40, '3').rect(50, 20, 2, 40, '0').rect(22, 39, 58, 2, '0').rect(16, 62, 70, 3, 'b');
    for (let i = 0; i < 16; i++) { const x = 24 + scatter(i, 4, 54); if (Math.abs(x - 50) > 2) c.rect(x, 21 + scatter(i, 7, 33), 1, 4, '6'); }
    // the rake
    c.rect(118, 10, 3, 62, 'b').rect(118, 10, 1, 62, 'y').rect(108, 70, 23, 3, '5');
    for (let i = 0; i < 6; i++) c.rect(108 + i * 4, 73, 2, 6, '5');
    // the shelf with the pots
    c.rect(146, 38, 92, 3, 'b').rect(146, 41, 92, 1, '0').rect(229, 42, 3, 5, 'f');
    for (const x of [150, 170, 210]) c.rect(x, 22, 16, 5, 'x').rect(x + 2, 27, 12, 11, 'x').rect(x + 2, 27, 12, 1, 'c').rect(x + 12, 28, 2, 10, 'c').rect(x + 14, 22, 2, 5, 'c');
    // the stove
    c.rect(318, 0, 10, 56, '0').rect(320, 0, 2, 56, '3');
    edged(c, (t) => t.rect(296, 56, 52, 5, '2').rect(300, 61, 44, 56, '1').rect(300, 61, 3, 56, '3').rect(302, 117, 5, 8, '1').rect(337, 117, 5, 8, '1').rect(308, 74, 28, 22, '3').rect(310, 76, 24, 18, 'x').rect(313, 80, 18, 14, 'y').rect(317, 85, 10, 9, 'a'));
    for (const x of [316, 322, 328]) c.rect(x, 75, 2, 20, '3');
    // his crate
    c.rect(82, 118, 42, 17, '0').rect(84, 119, 38, 4, 'b').rect(84, 125, 38, 4, 'b').rect(84, 131, 38, 3, 'b').rect(76, 134, 54, 2, '0');
    c.rect(20, 118, 24, 18, '0').rect(22, 120, 20, 14, '6').rect(22, 120, 3, 14, '7').rect(20, 116, 24, 3, '7').rect(26, 118, 5, 7, '8').rect(34, 118, 4, 5, '8').rect(37, 98, 3, 19, 'b').rect(16, 135, 32, 1, '0');
    // the old woman with her bun and apron, the fire behind her back
    c.rect(220, 118, 42, 17, '0').rect(222, 119, 38, 4, 'b').rect(222, 125, 38, 4, 'b').rect(222, 131, 38, 3, 'b').rect(200, 134, 66, 2, '0');
    const old = join(oval(236, 77, 9.5, 9.5), oval(248, 71, 5, 5), box(225, 78, 3, 3), box(234, 84, 8, 5), poly([[229, 92], [234, 88], [244, 87], [253, 92], [259, 104], [258, 120], [230, 121], [228, 106]]), poly([[232, 108], [214, 109], [209, 114], [208, 130], [223, 130], [225, 121], [256, 121], [256, 108]]), box(211, 129, 6, 4), box(206, 131, 13, 4));
    c.fill({ ...old, x1: old.x1 + 2, has: (x, y) => old.has(x, y) || old.has(x - 1, y) }, 'x').fill(old, '0');
    const hair = join(poly([[229, 69], [233, 67], [240, 67], [245, 71], [246, 80], [243, 84], [240, 80], [238, 73], [230, 73]]), oval(249, 71, 4, 4));
    c.fill(hair, '6').rect(233, 68, 7, 1, '7').rect(247, 68, 4, 1, '7').rect(245, 69, 1, 5, '0');
    c.fill(poly([[230, 100], [235, 100], [236, 107], [245, 109], [243, 119], [225, 120], [223, 127], [208, 127], [209, 114], [214, 109], [228, 107]]), '7').rect(208, 123, 16, 2, 'P').line(219, 112, 217, 122, '6').rect(244, 107, 14, 2, '7').rect(259, 104, 4, 3, '7').rect(259, 109, 4, 3, '7');
    c.fill(poly([[233, 91], [242, 95], [224, 109], [214, 104], [217, 100], [224, 102]]), '0');
    c.rect(205, 95, 10, 10, '0').rect(206, 96, 8, 8, '7').rect(206, 96, 8, 1, 'e');
    // the barrel between them, the cup with the sugar in it
    edged(f, (t) => {
      t.fill(poly([[148, 98], [192, 98], [197, 116], [192, 138], [148, 138], [143, 116]]), 'b');
      for (const x of [156, 165, 175, 184]) t.rect(x, 98, 1, 40, 'f');
      t.rect(146, 103, 48, 3, '5').rect(146, 129, 48, 3, '5').rect(146, 96, 48, 3, 'y');
    });
    f.line(178, 60, 188, 42, '0', 4).line(179, 60, 189, 42, '7', 2).fill(oval(190, 41, 4, 5), '0').fill(oval(190, 41, 3, 4), '7');
    for (const [x, y] of [[158, 53], [165, 54], [172, 53], [161, 47], [168, 47]] as const) f.rect(x - 1, y - 1, 8, 8, '5').rect(x, y, 6, 6, '8');
    cup(f, 170, 57, 35, 39, 7);
    // his mug
    f.rect(81, 105, 10, 10, '0').rect(82, 106, 8, 8, '7').rect(82, 106, 8, 1, 'e').rect(78, 107, 3, 6, '0').rect(79, 108, 2, 4, '7').rect(80, 109, 1, 2, '0');
    // next summer stands by the stove
    f.rect(270, 139, 64, 2, '0');
    for (const [x, h] of [[276, 5], [296, 9], [316, 6]] as const) seedling(f, x, 129, h);
    f.rect(269, 128, 66, 12, '0').rect(270, 129, 64, 2, 'd').rect(270, 131, 64, 8, 'b').rect(270, 135, 64, 1, 'f').rect(270, 131, 2, 8, 'f').rect(332, 131, 2, 8, 'f');
  }, [
    ['hero-pixel-twinkle-slow', (c) => { c.rect(82, 97, 2, 5, '6').rect(85, 93, 2, 6, '6').rect(209, 87, 2, 5, '6').rect(212, 83, 2, 6, '6'); }],
    ['hero-pixel-twinkle', (c) => { c.rect(313, 82, 3, 5, 'a').rect(325, 80, 3, 6, 'a'); }],
  ]), palette: { ...HOUSE, w: '#4f8f62' } },
  people: sitting(103, 134, { action: 'mate_thumbs_up', frame: 4, view: 3, faceMood: 'joy' }),
};

export const ONE_CLUB_PICTURES = {
  darkroom_line: darkroomLine,
  harbour_bollard: harbourBollard,
  same_table: sameTable,
  moving_day: movingDay,
  island_goal: islandGoal,
  cobbler_socks: cobblerSocks,
  knitting_sub: knittingSub,
  porter_watch: porterWatch,
  bath_regatta: bathRegatta,
  sugar_cup: sugarCup,
} as const satisfies Record<string, ChroniclePicture>;
