import { oval, PixelCanvas, poly } from '../../pixelEventScenes/pixelCanvas';
import type { Shape } from '../../pixelEventScenes/pixelCanvas';
import { scatter } from '../../pixelEventScenes/sceneTypes';
import { BALL, bands, boards, crowd, heads, HOUSE, hostedArt, lamps, mesh, mini, panes, PHOTO_H, PHOTO_W, photoArt, pitch } from '../photoKit';
import type { Motion } from '../photoKit';
import type { NewsPhoto } from '../photoTypes';

type Metal = readonly [shade: string, base: string, light: string];
const GOLD: Metal = ['b', 'y', 'a'];
const SILVER: Metal = ['5', '7', '8'];

/** paints something with a dark edge of one dot around it, like the men have */
function edged(c: PixelCanvas, draw: (t: PixelCanvas) => void, ink = '0'): void {
  const t = new PixelCanvas(PHOTO_W, PHOTO_H);
  draw(t);
  for (let y = 0; y < PHOTO_H; y++)
    for (let x = 0; x < PHOTO_W; x++)
      if (!t.at(x, y) && (t.at(x - 1, y) || t.at(x + 1, y) || t.at(x, y - 1) || t.at(x, y + 1))) c.px(x, y, ink);
  c.blit(t, 0, 0);
}

/** a cup: x its middle, y its rim, w the bowl (odd), h down to the foot */
function cup(c: PixelCanvas, x: number, y: number, w: number, h: number, [shade, base, light]: Metal = GOLD, ears = 0): void {
  const r = (w - 1) / 2;
  const bowl = Math.round(h * 0.58);
  const foot = Math.max(2, Math.round(h * 0.14));
  edged(c, (t) => {
    if (ears) for (const s of [-1, 1]) {
      const thick = w > 15 ? 2 : 1;
      const ry = bowl * 0.34;
      t.fill(oval(x + 0.5 + s * r, y + 1 + ry, ears + 0.5, ry), s < 0 ? light : shade).fill(oval(x + 0.5 + s * r, y + 1 + ry, ears + 0.5 - thick, ry - thick), '');
    }
    for (let j = 0; j < bowl; j++) {
      const half = Math.max(1, Math.round(r * Math.sqrt(1 - (j / bowl) ** 2.4)));
      t.rect(x - half, y + j, half * 2 + 1, 1, base).rect(x + Math.ceil(half / 2), y + j, half - Math.ceil(half / 2) + 1, 1, shade);
      if (half > 2) t.rect(x - half + 1, y + j, Math.max(1, Math.round(half / 4)), 1, light);
    }
    t.rect(x - r - 1, y, w + 2, w > 15 ? 2 : 1, light);
    const stem = w > 31 ? 4 : w > 15 ? 2 : 1;
    t.rect(x - stem, y + bowl, stem * 2 + 1, h - bowl - foot, base).rect(x + 1, y + bowl, stem, h - bowl - foot, shade);
    t.rect(x - Math.round(r * 0.7), y + h - foot, Math.round(r * 0.7) * 2 + 1, foot, shade).rect(x - Math.round(r * 0.7), y + h - foot, Math.round(r * 0.7) * 2 + 1, 1, light);
    if (w > 31) t.rect(x - 8, y + bowl + 5, 17, 4, base).rect(x + 2, y + bowl + 5, 7, 4, shade).rect(x - 7, y + bowl + 5, 3, 4, light);
  });
}

const star = (cx: number, cy: number, r: number): Shape =>
  poly(Array.from({ length: 10 }, (_, i) => {
    const a = (i / 5 - 0.5) * Math.PI;
    const q = i % 2 ? r * 0.46 : r;
    return [cx + Math.cos(a) * q, cy + Math.sin(a) * q] as const;
  }));

type Spots = readonly (readonly [x: number, y: number])[];

/** paper bits in the air, none of them on a face (the top middle of each head) */
function confetti(c: PixelCanvas, n: number, salt: number, inks: string, faces: Spots, [x, y, w, h]: readonly [number, number, number, number] = [0, 0, PHOTO_W, 110]): void {
  for (let i = 0; i < n; i++) {
    const px = x + scatter(i, salt, w);
    const py = y + scatter(i, salt + 1, h);
    if (faces.some(([fx, fy]) => Math.abs(px - fx) < 16 && py > fy - 3 && py < fy + 30)) continue;
    const tall = scatter(i, salt + 2, 2);
    c.rect(px, py, tall ? 1 : 2, tall ? 2 : 1, inks[scatter(i, salt + 3, inks.length)]);
  }
}
const paper = (faces: Spots): Motion => [
  ['hero-pixel-twinkle', (c) => confetti(c, 30, 61, 'PSy8', faces)],
  ['hero-pixel-twinkle-delayed', (c) => confetti(c, 30, 71, 'PSy8', faces)],
];

/** a short-sleeved shirt laid flat or hung up, 22 wide */
function shirt(c: PixelCanvas, x: number, y: number, main = 'P', trim = 'S', h = 24): void {
  edged(c, (t) => {
    t.rect(x + 5, y, 12, h, main).rect(x + 1, y + 1, 20, 6, main).rect(x, y + 4, 5, 5, main).rect(x + 17, y + 4, 5, 5, main);
    t.rect(x, y + 8, 5, 1, trim).rect(x + 17, y + 8, 5, 1, trim).rect(x + 8, y, 6, 2, trim);
  });
}

const ON_THE_BUS: Spots = [[150, 33], [200, 34], [246, 33], [286, 35], [326, 33]];

/** the open bus in the high street, and one who found the best seat on a lamp post */
const BUS_PARADE: NewsPhoto = {
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, '5');
    for (const [x, w, top, ink] of [[0, 78, 10, '3'], [78, 82, -4, 'c'], [160, 74, 12, '3'], [234, 62, 2, '2'], [296, 64, 16, 'c']] as const) {
      c.rect(x, top, w, 130, ink).rect(x, top, w, 3, '1').rect(x + w - 1, top, 1, 130, '1');
      if (x) for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) {
        const wx = x + 8 + i * Math.floor((w - 12) / 3);
        const wy = top + 10 + j * 28;
        c.rect(wx, wy, 14, 18, '1').rect(wx - 1, wy + 18, 16, 2, '6');
        if (scatter(x + i * 3 + j, 6, 3)) c.rect(wx + 4, wy + 9, 4, 4, 'x').rect(wx + 3, wy + 13, 6, 5, i % 2 ? 'S' : 'P');
      }
    }
    c.rect(4, 74, 66, 30, '2').rect(4, 70, 66, 4, 'y');
    c.rect(0, 120, 360, 24, '1').rect(0, 120, 360, 1, '4');
    // the coach, open on top
    f.rect(92, 60, 268, 2, '7').rect(90, 50, 2, 20, '7').rect(90, 50, 9, 2, '7');
    for (let x = 114; x < 360; x += 22) f.rect(x, 60, 2, 10, '7');
    edged(f, (t) => {
      t.rect(90, 69, 270, 7, 'P').rect(90, 69, 270, 2, '+').rect(90, 76, 270, 3, 'S').rect(90, 79, 270, 40, 'p').rect(90, 119, 270, 7, '3');
      t.rect(94, 85, 20, 26, '1').rect(94, 85, 6, 26, '3');
      for (let i = 0; i < 7; i++) t.rect(120 + i * 36, 85, 31, 19, '1').rect(124 + i * 36, 85, 6, 19, '3');
      t.rect(90, 113, 5, 5, 'a');
    });
    f.rect(82, 84, 7, 12, '0');
    for (const x of [142, 300]) f.fill(oval(x, 123, 11, 11), '0').fill(oval(x, 123, 5, 5), '6');
    // up the lamp post
    f.rect(26, 0, 4, 144, '0').rect(8, 6, 20, 3, '0').rect(2, 5, 13, 5, '0').rect(4, 10, 9, 2, 'a');
    f.rect(36, 30, 11, 12, '0').rect(35, 32, 13, 8, '0').rect(38, 29, 7, 1, '2').rect(39, 42, 8, 3, '0');
    f.rect(34, 45, 15, 21, '0').rect(24, 47, 12, 4, '0').rect(47, 36, 5, 13, '0').rect(50, 24, 5, 14, '0');
    f.rect(33, 64, 14, 6, '0').rect(22, 68, 14, 6, '0').rect(20, 72, 5, 8, '0').rect(42, 68, 5, 12, '0').rect(42, 78, 9, 4, '0');
    f.rect(50, 20, 22, 6, 'P').rect(54, 20, 4, 6, 'S').rect(62, 20, 4, 6, 'S').rect(70, 22, 4, 12, 'P').rect(70, 26, 4, 4, 'S');
    heads(f, [[8, 116, 'one'], [58, 120], [98, 122, 'up'], [174, 124], [208, 118, 'one'], [242, 124], [330, 118, 'up'], [356, 124]]);
    cup(f, 129, 12, 15, 26, SILVER, 4);
    confetti(f, 40, 11, 'PSy8', ON_THE_BUS);
  }, paper(ON_THE_BUS)),
  people: [
    { who: 4, shirt: 'ours', x: 246, footY: 90, action: 'celebrate_teammate_clap', frame: 2, view: 3, shadow: false },
    { who: 7, shirt: 'ours', x: 326, footY: 90, action: 'celebrate_point_sky', frame: 4, view: 3, shadow: false },
    { who: 2, shirt: 'ours', x: 286, footY: 92, action: 'call_for_ball', frame: 1, view: 3, shadow: false },
    { who: 'manager', x: 200, footY: 92, pose: 'arms_up_cheer', expression: 'cheer_grin', shadow: false },
    { who: 'star', shirt: 'own', x: 150, footY: 90, action: 'corner_arm_raise_signal', frame: 4, view: 3, faceMood: 'joy', shadow: false },
  ],
};

const ON_THE_STAGE: Spots = [[92, 63], [130, 65], [180, 67], [236, 65], [268, 63]];

/** the cup goes up under the arch; its lid has found a head of its own */
const TROPHY_LIFT: NewsPhoto = {
  art: photoArt((c, f) => {
    bands(c, 0, [['0', 20], ['1', 20]]);
    c.rect(0, 36, 360, 40, '1');
    crowd(c, 0, 38, 360, 34, 'PPS654', 12);
    c.rect(0, 74, 360, 3, '4');
    pitch(c, 77, 67, 'gh', 60);
    // the arch and its back wall
    c.rect(66, 8, 228, 116, '2');
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i * Math.PI) / 8;
      const b = a + 0.17;
      const ray = poly([[180, 74], [180 + Math.cos(a) * 170, 74 + Math.sin(a) * 100], [180 + Math.cos(b) * 170, 74 + Math.sin(b) * 100]]);
      c.fill({ ...ray, has: (x, y) => x >= 66 && x < 294 && y >= 16 && ray.has(x, y) }, '3');
    }
    lamps(c, 14, 12, 20);
    lamps(c, 330, 26, 10);
    edged(c, (t) => {
      t.rect(56, 6, 248, 12, 'P').rect(56, 6, 12, 118, 'P').rect(292, 6, 12, 118, 'P').rect(56, 6, 248, 2, '+');
      for (let x = 78; x < 286; x += 22) t.rect(x, 11, 12, 3, 'S');
      for (let y = 26; y < 120; y += 16) t.rect(60, y, 4, 8, 'S').rect(296, y, 4, 8, 'S');
    });
    // the stage
    c.rect(30, 116, 300, 14, '3').rect(30, 116, 300, 1, '7').rect(30, 128, 300, 2, '0').rect(14, 130, 332, 14, '2').rect(14, 130, 332, 1, '5');
    for (let x = 36; x < 326; x += 12) c.rect(x, 124, 4, 2, 'a');
    // the cup: he has it by both handles, its foot is behind his head
    const held = new PixelCanvas(PHOTO_W, PHOTO_H);
    edged(held, (t) => {
      for (const d of [-1, 1]) t.fill(oval(180.5 + d * 13, 62, 11.5, 23), d < 0 ? '8' : '6').fill(oval(180.5 + d * 13, 62, 7.5, 19), '');
    });
    cup(held, 180, 25, 33, 52, SILVER);
    for (const x of [168, 187]) held.rect(x, 67, 6, 13, '');
    c.blit(held, 0, 0);
    // the lid
    edged(f, (t) => t.rect(228, 64, 17, 3, '7').rect(230, 62, 13, 2, '8').rect(233, 60, 7, 2, '7').rect(235, 56, 3, 4, 'y'));
    confetti(f, 70, 31, 'PSy8', ON_THE_STAGE);
  }, paper(ON_THE_STAGE)),
  people: [
    { who: 9, shirt: 'ours', x: 92, footY: 120, action: 'story_applause_overhead', frame: 4, view: 3 },
    { who: 4, shirt: 'ours', x: 268, footY: 120, action: 'celebrate_point_sky', frame: 4, view: 3 },
    { who: 7, shirt: 'ours', x: 130, footY: 122, action: 'celebrate_fist_pump', frame: 1, view: 3 },
    { who: 2, shirt: 'ours', x: 236, footY: 122, action: 'mate_thumbs_up', frame: 1, view: 3, faceMood: 'joy' },
    { who: 'star', shirt: 'own', x: 180, footY: 124, action: 'celebrate_point_sky', frame: 1, view: 3, faceMood: 'shout' },
  ],
};

/** the trophy room is full: the new one has to wait on a stool */
const CABINET: NewsPhoto = {
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, '2').rect(0, 0, 360, 6, '1').rect(0, 112, 360, 4, '1').rect(0, 116, 360, 28, 'd');
    for (let x = 0; x < 360; x += 40) c.rect(x, 116, 20, 28, 'e');
    c.rect(0, 116, 360, 1, 'f');
    // the shirt in its frame
    c.rect(18, 18, 48, 50, 'b').rect(21, 21, 42, 44, '3').rect(18, 18, 48, 1, 'y');
    shirt(c, 31, 31, 'P', 'S', 26);
    c.rect(32, 10, 20, 3, 'b').rect(34, 13, 16, 1, 'a');
    // the cabinet
    c.rect(142, 8, 206, 109, 'd').rect(145, 11, 200, 104, 'e').rect(138, 117, 214, 4, '0');
    for (const x of [171, 217, 272, 319]) {
      c.fill(poly([[x - 6, 11], [x + 6, 11], [x + 20, 60], [x - 20, 60]]), 'f').fill(poly([[x - 6, 65], [x + 6, 65], [x + 18, 112], [x - 18, 112]]), 'f');
      c.rect(x - 5, 11, 10, 3, 'a').rect(x - 5, 65, 10, 2, 'a');
    }
    for (const y of [60, 112]) c.rect(145, y, 200, 5, 'b').rect(145, y, 200, 1, 'y').rect(145, y + 4, 200, 1, 'd');
    cup(c, 164, 32, 13, 27, GOLD, 4);
    cup(c, 194, 40, 11, 19, SILVER, 3);
    cup(c, 224, 24, 17, 35, SILVER, 5);
    cup(c, 260, 42, 9, 17, GOLD, 3);
    cup(c, 296, 34, 13, 25, GOLD, 4);
    cup(c, 328, 30, 15, 29, SILVER);
    cup(c, 166, 88, 13, 23, SILVER, 4);
    cup(c, 198, 80, 15, 31, GOLD, 5);
    cup(c, 232, 92, 9, 19, GOLD);
    c.art(252, 103, BALL);
    cup(c, 288, 84, 13, 27, SILVER, 4);
    cup(c, 324, 78, 15, 33, GOLD, 5);
    c.rect(142, 8, 206, 3, 'b').rect(142, 8, 3, 109, 'b').rect(345, 8, 3, 109, 'b').rect(243, 11, 3, 104, 'b');
    c.rect(238, 60, 2, 10, '7').rect(249, 60, 2, 10, '7');
    // the new one
    f.rect(66, 136, 46, 2, '0');
    edged(f, (t) => t.rect(70, 112, 36, 5, 'b').rect(70, 112, 36, 1, 'y').rect(73, 117, 4, 20, 'f').rect(99, 117, 4, 20, 'f').rect(77, 126, 22, 3, 'f'));
    cup(f, 88, 66, 25, 46, SILVER, 7);
    f.rect(70, 76, 3, 26, 'P').rect(74, 76, 2, 20, 'S').rect(104, 76, 3, 26, 'P').rect(101, 76, 2, 20, 'S');
  }),
  people: [{ who: 'manager', x: 136, footY: 136, facing: 'back' }],
};

const ON_THE_BALCONY: Spots = [[110, 26], [138, 36], [166, 25]];

/** the town hall; even the old general in the square has the shirt on */
const TOWN_BALCONY: NewsPhoto = {
  art: {
    ...photoArt((c, f) => {
      bands(c, 0, [['4', 46], ['5', 70]]);
      c.rect(250, 22, 46, 4, '6').rect(262, 18, 22, 4, '6').rect(322, 40, 38, 4, '6');
      // houses across the square
      for (const [x, w, y, ink] of [[236, 34, 66, '3'], [270, 40, 58, 'c'], [310, 50, 70, '3']] as const) {
        c.fill(poly([[x, y], [x + w / 2, y - 14], [x + w, y]]), '2').rect(x, y, w, 60, ink);
        panes(c, x + 6, y + 6, Math.floor((w - 6) / 12), 3, 6, 8, 6, '1');
      }
      // the town hall
      c.rect(0, 14, 236, 110, 'w').rect(0, 8, 240, 6, '3').rect(0, 0, 232, 8, '2').rect(0, 14, 236, 2, 'o').rect(0, 82, 236, 3, 'o');
      for (const x of [14, 52, 176, 208]) c.rect(x - 2, 26, 20, 40, 'o').rect(x, 28, 16, 36, '1').rect(x + 7, 28, 2, 36, 'o').rect(x, 42, 16, 2, 'o');
      c.rect(94, 20, 60, 62, 'o').rect(98, 24, 52, 58, '1').rect(98, 24, 6, 58, 'c').rect(144, 24, 6, 58, 'c');
      for (let i = 0; i < 6; i++) c.rect(12 + i * 38, 94, 22, 40, '1').rect(14 + i * 38, 91, 18, 3, '1');
      // the square
      c.rect(0, 112, 360, 32, '2');
      crowd(c, 0, 110, 360, 34, 'PPS5x4', 9, 35);
      // the old general on his stone
      c.rect(284, 84, 34, 34, '4').rect(280, 80, 42, 5, '5').rect(280, 114, 42, 5, '5').rect(290, 92, 22, 12, '3');
      edged(c, (t) => {
        t.rect(294, 56, 6, 24, '6').rect(303, 56, 6, 24, '6').rect(292, 78, 9, 3, '6').rect(303, 78, 9, 3, '6').rect(304, 58, 5, 18, '5').rect(296, 20, 11, 12, '6').rect(303, 20, 4, 12, '5').rect(299, 32, 6, 2, '5').rect(290, 18, 23, 3, '5').rect(292, 16, 19, 2, '6').rect(296, 13, 11, 3, '6').rect(303, 13, 4, 5, '5');
        t.rect(287, 36, 5, 18, '6').rect(310, 36, 14, 5, '6');
        // the shirt, a size too small
        t.rect(292, 34, 18, 20, 'P').rect(306, 36, 4, 18, 'p').rect(287, 36, 5, 7, 'P').rect(310, 36, 5, 5, 'P').rect(287, 42, 5, 1, 'S').rect(314, 36, 1, 5, 'S').rect(297, 34, 9, 2, 'S').rect(292, 39, 1, 15, '0').rect(292, 54, 18, 1, '0').rect(293, 55, 16, 2, '6');
      });
      // and somebody gave him a flag to hold
      edged(c, (t) => t.rect(321, 18, 2, 30, '7').rect(323, 20, 18, 11, 'P').rect(323, 24, 18, 3, 'S').rect(319, 36, 6, 5, '6'));
      // the balustrade with flags
      edged(f, (t) => {
        t.rect(66, 64, 116, 4, 'w').rect(66, 80, 116, 5, 'w');
        for (let x = 70; x < 180; x += 8) t.rect(x, 68, 4, 12, 'w');
      }, 'o');
      for (const x of [76, 152]) edged(f, (t) => t.rect(x, 66, 20, 36, 'P').rect(x + 7, 66, 6, 36, 'S').rect(x + 2, 102, 4, 3, 'P').rect(x + 14, 102, 4, 3, 'P'));
      heads(f, [[20, 124, 'one'], [58, 130], [96, 126], [196, 128, 'up'], [240, 124, 'one'], [338, 128]]);
      cup(f, 138, 38, 15, 26, SILVER, 4);
      confetti(f, 24, 41, 'PSy8', ON_THE_BALCONY, [0, 20, 260, 90]);
    }, paper(ON_THE_BALCONY)),
    palette: { ...HOUSE, w: '#5a5349', o: '#3a3532' },
  },
  people: [
    { who: 'manager', x: 168, footY: 83, pose: 'arms_up_cheer', expression: 'cheer_grin', shadow: false, within: [60, 0, 130, 66] },
    { who: 'star', shirt: 'own', x: 108, footY: 83, action: 'celebrate_point_sky', frame: 4, view: 3, faceMood: 'joy', shadow: false, within: [60, 0, 130, 66] },
  ],
};

/** somebody in a coat far away on the grass; big ones are nearer */
function runner(c: PixelCanvas, x: number, y: number, coat: string, big: boolean, flip: boolean, arms: boolean): void {
  const f = flip ? -1 : 1;
  if (!big) {
    c.rect(x, y - 9, 2, 2, 'x').rect(x - 1, y - 7, 4, 4, coat).px(x + f, y - 3, '0').px(x + 2 * f, y - 2, '0').px(x - f, y - 2, '0').px(x, y - 3, '0');
    if (arms) c.rect(x - 2, y - 10, 1, 4, coat).rect(x + 3, y - 10, 1, 4, coat);
    return;
  }
  c.rect(x - 1, y - 15, 4, 4, 'x').rect(x - 1, y - 16, 4, 2, '0').rect(x - 2, y - 11, 6, 6, coat);
  c.rect(x + (f > 0 ? 2 : -2), y - 5, 2, 3, '0').rect(x + 1 + 3 * f, y - 2, 2, 2, '0').rect(x + (f > 0 ? -2 : 2), y - 5, 2, 2, '0').rect(x + 1 - 4 * f, y - 4, 2, 2, '0');
  if (arms) c.rect(x - 4, y - 16, 2, 7, coat).rect(x + 4, y - 16, 2, 7, coat);
  else c.rect(x - 4, y - 10, 2, 3, coat).rect(x + 4, y - 10, 2, 3, coat);
}

/** the final whistle: nobody is left in the seats */
const PITCH_INVASION: NewsPhoto = {
  art: photoArt((c, f) => {
    bands(c, 0, [['0', 14], ['1', 10]]);
    lamps(c, 20, 3, 24);
    lamps(c, 214, 3, 24);
    c.rect(0, 22, 360, 16, '1');
    for (let j = 0; j < 4; j++) for (let i = 0; i < 60; i++) c.rect(i * 6 + (j % 2) * 2, 23 + j * 4, 4, 2, scatter(j * 60 + i, 8, 7) ? '3' : 'P');
    boards(c, 0, 38, 360, 'P', 6);
    c.rect(0, 44, 360, 100, 'g');
    for (const [y, h] of [[44, 8], [62, 14], [96, 24]] as const) c.rect(0, y, 360, h, 'h');
    c.line(0, 62, 359, 62, '6');
    // the far goal, and one who sits on it
    c.rect(254, 40, 52, 2, '8').rect(254, 40, 2, 24, '8').rect(304, 40, 2, 24, '8');
    mesh(c, [[256, 42], [304, 42], [304, 62], [256, 62]], 5, '5');
    c.rect(276, 27, 4, 4, 'x').rect(276, 26, 4, 2, '0').rect(275, 31, 6, 8, 'P').rect(275, 39, 2, 6, '0').rect(279, 39, 2, 6, '0').rect(272, 26, 2, 8, 'P').rect(282, 26, 2, 8, 'P');
    for (let i = 0; i < 47; i++) {
      const y = 56 + scatter(i, 17, 24);
      const x = 6 + ((i * 37) % 348);
      runner(c, x, y, 'P06S4'[scatter(i, 19, 5)], false, x > 180, scatter(i, 23, 3) === 0);
    }
    for (const [x, y, coat, arms] of [[24, 98, '3', 1], [60, 92, 'P', 0], [92, 104, '6', 1], [118, 90, 'S', 1], [44, 116, 'P', 1], [238, 92, 'P', 1], [262, 106, '3', 0], [292, 94, 'S', 1], [326, 102, 'P', 0], [346, 88, '6', 1], [222, 106, '6', 1]] as const) runner(c, x, y, coat, true, x > 180, arms === 1);
    // the steward does what he can
    runner(c, 296, 120, 'y', true, true, false);
    heads(f, [[20, 116, 'up'], [82, 120, 'one'], [128, 126], [246, 124, 'one'], [336, 116, 'up']]);
    // he takes the corner home
    f.rect(70, 92, 2, 26, 'y').rect(67, 108, 8, 6, '0');
    edged(f, (t) => t.rect(72, 92, 10, 8, 'P').rect(72, 95, 10, 2, 'S'));
  }),
  people: [{ who: 'star', shirt: 'own', x: 178, footY: 122, action: 'celebrate_point_sky', frame: 1, view: 3, faceMood: 'shout' }],
};

/** a cup tie behind the church, between the washing and the sheep */
const SMALL_GROUND: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    bands(c, 0, [['4', 54], ['5', 28]]);
    c.rect(262, 12, 40, 4, '6').rect(272, 8, 20, 4, '6');
    // the hill with its sheep, the church
    c.fill(oval(300, 74, 130, 40), 'G').rect(0, 62, 360, 20, 'G');
    for (const [x, y] of [[318, 44], [340, 52], [292, 50]] as const) c.rect(x, y, 9, 5, '8').rect(x + 1, y + 5, 1, 2, '0').rect(x + 7, y + 5, 1, 2, '0').rect(x - 2, y + 1, 3, 3, '0');
    c.rect(214, 20, 22, 60, '5').rect(214, 20, 6, 60, '6').fill(poly([[212, 20], [225, -10], [238, 20]]), '3').rect(222, 28, 6, 10, '1');
    c.rect(236, 46, 44, 34, '5').fill(poly([[232, 46], [242, 32], [276, 32], [284, 46]]), '3');
    for (const x of [244, 258, 270]) c.rect(x, 52, 5, 12, '1');
    // two brick houses
    for (const [x, y, w, rows] of [[-22, 26, 84, [8, 34, 60]], [96, 22, 84, [8, 28, 48, 66]]] as const) {
      c.rect(x, y, w, 80 - y, 'c').fill(poly([[x - 4, y], [x + 8, y - 20], [x + w - 8, y - 20], [x + w + 4, y]]), '2').rect(x + (rows.length > 3 ? 14 : 58), y - 26, 8, 12, 'c');
      const wide = rows.length > 3 ? 12 : 16;
      for (const wx of rows) c.rect(x + wx, y + 10, wide, 13, '7').rect(x + wx + 1, y + 11, wide - 2, 11, '3').rect(x + wx + wide / 2 - 1, y + 11, 2, 11, '7');
    }
    // somebody has not got up for it
    c.rect(145, 33, 10, 11, 'b').rect(149, 33, 2, 11, '7');
    // the washing between them
    c.line(62, 40, 80, 43, '8').line(80, 43, 96, 40, '8');
    c.rect(65, 41, 8, 9, host.main).rect(63, 41, 2, 4, host.main).rect(73, 41, 2, 4, host.main).rect(78, 43, 14, 12, '8');
    c.rect(0, 62, 360, 10, 'g');
    for (let x = 0; x < 360; x += 12) c.rect(x, 61, 8, 1, 'g');
    // a tin roof, three steps, everybody of the village
    c.rect(0, 72, 360, 12, '3');
    crowd(c, 2, 72, 356, 8, host.crowd, 5, 70);
    c.rect(0, 80, 360, 6, '6').rect(0, 85, 360, 1, '3');
    for (let x = 10; x < 350; x += 52) c.rect(x, 81, 30, 3, x % 104 === 10 ? host.main : '4');
    pitch(c, 86, 58, 'GH', 120);
    c.rect(0, 94, 360, 1, '8');
    f.rect(0, 130, 360, 3, '0').rect(0, 130, 360, 1, '3');
    for (const x of [40, 160, 280]) f.rect(x, 130, 4, 14, '0');
    f.rect(84, 121, 8, 9, '8').rect(84, 121, 8, 2, '6').rect(92, 123, 2, 4, '8').rect(86, 115, 1, 4, '7').rect(89, 113, 1, 4, '7');
    // an old regular in his cap
    heads(f, [[58, 104]]);
    f.rect(51, 101, 14, 5, '3').rect(51, 105, 17, 2, '2').rect(66, 122, 18, 5, '0');
    c.art(206, 116, BALL);
  }),
  people: (meta) => [
    meta.isWin
      ? { who: 'star', shirt: 'own', x: 180, footY: 124, action: 'celebrate_airplane', frame: 4, view: 1, faceMood: 'joy' }
      : { who: 'star', shirt: 'own', x: 180, footY: 124, action: 'dribble_run', frame: 1, view: 0, faceMood: 'determined' },
  ],
};

/** the golden ball, r is half its width */
function goldenBall(c: PixelCanvas, x: number, y: number, r: number): void {
  const ball = oval(x, y, r, r);
  const on = (s: Shape): Shape => ({ ...s, has: (px, py) => s.has(px, py) && ball.has(px, py) });
  edged(c, (t) => {
    t.fill(ball, 'b').fill(on(oval(x - 2, y - 2, r, r)), 'y').fill(on(oval(x - 5, y - 6, 5, 4)), 'a');
    // the dark panels: one in front, five at the rim
    t.fill(poly([[x, y - 4], [x + 5, y], [x + 3, y + 5], [x - 3, y + 5], [x - 5, y]]), 'b');
    for (let i = 0; i < 5; i++) { const a = (i / 5 + 0.75) * Math.PI * 2; t.fill(on(oval(x + Math.cos(a) * (r + 1), y + Math.sin(a) * (r + 1), 4, 4)), 'b'); }
  });
}

/** the award evening, seen from the second row */
const GALA_STAGE: NewsPhoto = {
  art: {
    ...photoArt((c, f) => {
      c.rect(0, 0, 360, 144, 'w');
      for (let x = 0; x < 360; x += 26) c.rect(x, 0, 13, 102, 'c').rect(x + 13, 0, 1, 102, 'd');
      c.rect(0, 0, 360, 10, 'c');
      for (let x = -10; x < 360; x += 40) c.fill(oval(x + 20, 8, 22, 11), 'c').fill(oval(x + 20, 6, 18, 8), 'r');
      c.rect(0, 0, 360, 4, 'b').rect(0, 102, 360, 42, 'e').rect(0, 102, 360, 1, 'f').rect(0, 118, 360, 26, 'd');
      // one lamp
      c.tint(poly([[171, 0], [189, 0], [252, 110], [108, 110]]), { w: 'c', c: 'o', d: 'w', e: 'f' });
      c.fill(oval(180, 110, 72, 7), 'f');
      // the lectern, the speech is over
      edged(c, (t) => t.rect(-12, 72, 34, 40, 'e').rect(-16, 68, 42, 5, 'f').rect(-6, 80, 22, 18, 'b').rect(-3, 83, 16, 12, 'e'));
      c.rect(4, 58, 1, 10, '7').rect(2, 55, 5, 4, '6');
      // the golden ball
      edged(c, (t) => t.rect(186, 92, 20, 22, '3').rect(186, 92, 20, 2, '5').rect(182, 88, 28, 4, '4'));
      goldenBall(c, 196, 76, 12);
      for (const [x, y] of [[214, 62], [180, 57]] as const) c.rect(x - 3, y, 7, 1, 'a').rect(x, y - 3, 1, 7, 'a');
      heads(f, [[16, 110], [52, 118], [84, 114], [142, 122], [172, 124], [244, 118], [290, 114], [338, 118]]);
      // whoever sits behind this hat sees nothing
      f.rect(279, 114, 22, 2, '0').rect(283, 97, 14, 18, '0').rect(283, 96, 14, 1, '4').rect(283, 109, 14, 2, 'r').rect(279, 113, 4, 1, '4').rect(297, 113, 4, 1, '4');
    }),
    palette: { ...HOUSE, w: '#3b1c28', o: '#7c3a3c' },
  },
  people: [{ who: 'star', shirt: 'own', x: 166, footY: 114, action: 'story_badge_kiss', frame: 6, view: 3, faceMood: 'joy' }],
};

/** a flash gun goes off */
const flash = (c: PixelCanvas, x: number, y: number) => c.rect(x - 10, y - 1, 20, 2, 'a').rect(x - 1, y - 9, 2, 18, 'a').rect(x - 5, y - 4, 10, 8, 'a').rect(x - 3, y - 2, 6, 4, '8');

/** the red carpet, a little early */
const RED_CARPET: NewsPhoto = {
  art: photoArt((c, f) => {
    bands(c, 0, [['u', 22], ['v', 40], ['x', 26]]);
    // the house
    c.rect(24, 12, 312, 74, '1').rect(18, 8, 324, 5, '3').rect(18, 8, 324, 1, '5');
    for (const x of [44, 84, 124, 220, 260, 300]) c.rect(x, 24, 14, 54, '2').rect(x + 2, 28, 10, 22, 'b').rect(x + 6, 28, 2, 22, '1');
    c.rect(148, 22, 64, 64, 'b').rect(152, 26, 56, 60, 'a').rect(178, 26, 4, 60, 'b').rect(140, 18, 80, 5, '5');
    c.rect(0, 86, 360, 58, '2').rect(0, 86, 360, 2, '3');
    c.fill(poly([[148, 88], [212, 88], [272, 131], [88, 131]]), 'c').fill(poly([[154, 88], [206, 88], [259, 131], [101, 131]]), 'r');
    // ropes
    for (const [ax, ay, bx, by] of [[134, 80, 108, 88], [108, 88, 72, 100], [226, 80, 252, 88], [252, 88, 288, 100]] as const) {
      const mx = Math.round((ax + bx) / 2);
      const my = Math.round((ay + by) / 2) + 5;
      c.line(ax, ay, mx, my, 'r', 2).line(mx, my, bx, by, 'r', 2);
    }
    for (const [x, y, h] of [[134, 92, 14], [108, 104, 18], [72, 122, 24], [226, 92, 14], [252, 104, 18], [288, 122, 24]] as const) c.rect(x - 1, y - h, 3, h, 'b').rect(x - 1, y - h - 2, 3, 3, 'y').rect(x - 4, y, 9, 2, 'b');
    // the photographers
    for (const [x, y] of [[14, 88], [46, 104], [318, 104], [350, 90]] as const) {
      heads(f, [[x, y, 'up']]);
      f.rect(x - 9, y - 16, 18, 11, '0').rect(x - 9, y - 16, 18, 1, '4').rect(x - 5, y - 13, 10, 5, '8');
    }
    // the last yards still have to be rolled out
    f.rect(86, 126, 184, 14, '0').rect(87, 127, 183, 6, 'r').rect(87, 133, 183, 6, 'c').fill(oval(270, 133, 7, 7), '0').fill(oval(270, 133, 6, 6), 'r');
    f.rect(267, 130, 6, 1, 'c').rect(272, 130, 1, 6, 'c').rect(267, 135, 6, 1, 'c').rect(267, 132, 1, 4, 'c').rect(267, 132, 4, 1, 'c');
    // the man who does it kneels with his back to us, both hands on the roll
    f.rect(130, 125, 16, 2, '0').rect(127, 127, 22, 17, '0').rect(134, 121, 8, 4, '0').fill(oval(138, 115, 7, 7), '0');
    f.fill(poly([[131, 127], [131, 135], [118, 131], [118, 125]]), '0').fill(poly([[145, 127], [145, 135], [158, 131], [158, 125]]), '0').rect(113, 123, 7, 7, '0').rect(156, 123, 7, 7, '0');
    f.fill({ ...oval(138, 113, 8, 7), y1: 112 }, '5').rect(129, 113, 18, 2, '6');
  }, [
    ['hero-pixel-twinkle', (c) => flash(c, 46, 94)],
    ['hero-pixel-twinkle-delayed', (c) => flash(c, 350, 80)],
    ['hero-pixel-twinkle-slow', (c) => flash(c, 318, 94)],
  ]),
  people: [{ who: 'star', shirt: 'own', x: 190, footY: 121, action: 'call_for_ball', frame: 1, view: 3, faceMood: 'confident' }],
};

/** one jet of water, a whole arc from the ground to the ground */
function jet(c: PixelCanvas, x: number, y: number, reach: number, high: number): void {
  const n = Math.abs(reach);
  const at = (i: number) => Math.round(y - high * Math.sin((i / n) * Math.PI));
  for (let i = 0; i < n; i++) {
    const [p, q] = [at(i), at(i + 1)];
    c.rect(x + (reach < 0 ? -i : i), Math.min(p, q), 2, Math.max(2, Math.abs(p - q)), '7');
  }
}

/** the prize of the month on the pitch: a small glass, and the sprinklers start */
const MONTHLY_AWARD: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    c.rect(0, 0, 360, 6, '3').rect(0, 6, 360, 3, '5').rect(0, 9, 360, 30, '1');
    for (let j = 0; j < 4; j++) for (let i = 0; i < 46; i++) c.rect(i * 8 + (j % 2) * 3, 12 + j * 7, 5, 4, Math.floor(i / 9) % 2 ? '3' : host.dark);
    c.rect(0, 39, 360, 11, '0').rect(0, 41, 360, 6, host.main);
    for (let x = 6; x < 360; x += 60) c.rect(x, 43, 34, 2, host.trim);
    pitch(c, 50, 94, 'hG', 80);
    c.rect(0, 66, 360, 1, '6');
    // the sprinkler
    c.fill(oval(150, 118, 68, 9), 'g').rect(144, 112, 4, 8, '0').rect(141, 119, 10, 2, '0').rect(143, 110, 6, 2, '5');
    jet(c, 146, 110, 66, 64);
    jet(c, 146, 110, -66, 64);
    jet(c, 146, 110, -36, 36);
    jet(f, 146, 110, 36, 36);
    // the glass
    edged(f, (t) => {
      t.fill(star(210.5, 72, 10), '7').fill(star(209, 71, 7), '8').rect(207, 80, 7, 3, '5').rect(205, 83, 11, 3, '3');
    });
  }),
  people: ({ badgeText }) => {
    // the manager of the month is alone with it, and so is the best man of another club
    if (badgeText?.includes('감독')) return [{ who: 'manager', x: 193, footY: 121, pose: 'fist_pump', expression: 'cheer_grin' }];
    const winner = { who: 'star', shirt: 'own', x: 196, footY: 119, action: 'mate_thumbs_up', frame: 1, view: 3, flip: true, faceMood: 'joy' } as const;
    return badgeText?.includes('OVR') ? [winner, { who: 'manager', x: 238, footY: 120, pose: 'default', expression: 'cheer_grin' }] : [winner];
  },
  when: (meta) => meta.badgeText?.includes('이달') === true,
};

/** the league trophy waits in its case with ribbons for both; the guard has started on his sandwich */
const TROPHY_CASE: NewsPhoto = {
  art: photoArt((c) => {
    // the corridor down to the pitch
    c.rect(0, 0, 360, 144, '2').fill(poly([[0, 0], [360, 0], [312, 32], [272, 32]]), '1').fill(poly([[360, 0], [360, 144], [312, 92], [312, 32]]), '3').fill(poly([[0, 144], [360, 144], [312, 92], [272, 92]]), '1');
    for (const [y, x, w, h] of [[4, 256, 72, 7], [17, 272, 40, 4], [26, 282, 20, 2]] as const) c.rect(x, y, w, h, 'a').rect(x - 2, y, 2, h, '4').rect(x + w, y, 2, h, '4');
    c.rect(272, 32, 40, 60, '0').rect(275, 35, 34, 57, '5').rect(275, 62, 34, 30, 'H').rect(275, 62, 34, 2, '8').rect(275, 56, 34, 6, '3');
    c.fill(poly([[275, 92], [309, 92], [340, 130], [230, 130]]), '4');
    // the guard, and what is missing on the plate
    c.rect(285, 40, 12, 13, '0').rect(284, 42, 14, 9, '0').rect(288, 53, 6, 3, '0').rect(280, 56, 22, 26, '0').rect(278, 59, 26, 18, '0').rect(282, 82, 8, 26, '0').rect(293, 82, 8, 26, '0').rect(280, 106, 10, 4, '0').rect(293, 106, 10, 4, '0');
    c.rect(300, 62, 12, 5, '0').rect(309, 58, 6, 8, '0').rect(307, 48, 13, 11, '0').rect(308, 49, 11, 3, 'a').rect(308, 52, 11, 2, 'H').rect(308, 54, 11, 1, 'r').rect(308, 55, 11, 3, 'a').rect(308, 49, 3, 3, '0').rect(308, 49, 1, 5, '0').rect(284, 46, 1, 6, '7').rect(285, 52, 1, 4, '7');
    // the case
    edged(c, (t) => {
      t.rect(40, 10, 164, 76, '5').rect(44, 14, 156, 72, '0').rect(48, 18, 148, 68, '3');
      for (let i = 0; i < 9; i++) t.rect(56 + i * 16, 18, 2, 68, '2');
      for (const x of [40, 194]) t.rect(x, 10, 10, 8, '7').rect(x + 4, 13, 2, 2, '4');
      t.rect(32, 88, 180, 38, '4').rect(32, 88, 180, 3, '7').rect(32, 123, 180, 3, '6');
      for (const x of [32, 202]) t.rect(x, 88, 10, 8, '7').rect(x, 118, 10, 8, '7');
      for (const x of [100, 136]) t.rect(x, 100, 10, 12, '6').rect(x + 3, 103, 4, 6, '1');
    });
    c.rect(0, 126, 360, 18, 'e').rect(0, 126, 360, 2, 'f');
    cup(c, 122, 20, 41, 68, SILVER, 9);
    // a ribbon for each of them
    for (const [x, main, trim] of [[52, 'P', 'S'], [166, 'Q', 'T']] as const) edged(c, (t) => {
      t.rect(x, 84, 11, 34, main).rect(x + 4, 84, 3, 34, trim).rect(x + 15, 84, 11, 26, main).rect(x + 19, 84, 3, 26, trim);
    });
    // his sandwich
    c.rect(226, 137, 32, 2, '7').rect(228, 139, 28, 1, '5');
    edged(c, (t) => t.rect(231, 126, 22, 3, 'x').rect(232, 127, 20, 2, 'a').rect(230, 129, 24, 2, 'H').rect(231, 131, 22, 2, 'r').rect(231, 133, 22, 3, 'a').rect(231, 135, 22, 1, 'x').rect(249, 126, 5, 3, '').rect(251, 129, 4, 3, ''));
  }),
};

/** his statue stands before the ground already, and somebody has moved in */
const STATUE: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    bands(c, 0, [['u', 56], ['v', 34], ['x', 18]]);
    // the glass front runs out of the picture
    c.fill(poly([[176, 46], [360, 8], [360, 108], [176, 108]]), '1').fill(poly([[168, 44], [360, 2], [360, 12], [168, 50]]), '5');
    for (let i = 0; i < 8; i++) {
      const x = 182 + i * 23;
      const top = 50 - i * 4;
      for (let j = 0; j < 4; j++) c.rect(x, top + 4 + j * (13 + i), 19, 9 + i, scatter(i * 4 + j, 3, 5) < 2 ? 'b' : '3');
    }
    c.rect(262, 38, 46, 70, '0').rect(264, 40, 42, 66, host.main).rect(279, 40, 12, 66, host.trim);
    c.rect(0, 104, 176, 4, '1');
    for (const [x, h] of [[8, 14], [24, 20], [44, 11], [140, 16], [156, 12]] as const) c.rect(x, 104 - h, 14, h, '1');
    c.rect(0, 108, 360, 36, '3').rect(0, 108, 360, 1, '5');
    for (const y of [118, 132]) c.rect(0, y, 360, 1, '2');
    // the stone
    edged(c, (t) => {
      t.rect(66, 76, 64, 6, '6').rect(66, 76, 64, 1, '7').rect(72, 82, 52, 38, '5').rect(112, 82, 12, 38, '4').rect(62, 120, 72, 9, '5').rect(62, 120, 72, 1, '6');
      t.rect(84, 98, 22, 12, 'b').rect(87, 101, 16, 1, 'd').rect(87, 104, 12, 1, 'd');
      t.rect(72, 86, 52, 6, 'P').rect(118, 86, 6, 26, 'P');
      for (let x = 76; x < 118; x += 10) t.rect(x, 86, 4, 6, 'S');
      t.rect(118, 98, 6, 4, 'S').rect(118, 107, 6, 3, 'S');
    });
    // flowers and one more scarf
    for (const [x, ink] of [[50, 'y'], [68, '8'], [142, 'x'], [126, 'y']] as const) f.fill(poly([[x - 6, 128], [x + 6, 128], [x + 2, 138], [x - 2, 138]]), '7').rect(x - 6, 124, 12, 5, 'h').rect(x - 5, 123, 3, 3, ink).rect(x, 122, 3, 3, ink).rect(x + 3, 125, 3, 3, ink);
    // the pigeon
    edged(f, (t) => t.rect(113, 37, 8, 5, '6').rect(119, 33, 4, 5, '5').rect(110, 39, 4, 2, '6').rect(114, 39, 5, 2, '4').px(123, 35, 'y').rect(115, 42, 1, 2, 'x').rect(118, 42, 1, 2, 'x'));
    // father and son
    heads(f, [[214, 94]]);
    f.rect(188, 112, 9, 9, '0').rect(187, 114, 11, 6, '0').rect(190, 111, 5, 1, '3').rect(185, 122, 15, 22, '0').rect(199, 122, 5, 4, '0').rect(180, 114, 4, 12, '0').rect(177, 106, 4, 10, '0').rect(180, 122, 6, 4, '0');
  }),
  people: [{ who: 'star', shirt: 'own', x: 98, footY: 75, action: 'react_arms_appeal', frame: 1, view: 3, tone: 'bronze', shadow: false }],
};

/** one last walk towards the stand, the boots already over his shoulder */
const LAST_WALK: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    bands(c, 0, [['v', 16], ['x', 40]]);
    c.fill(oval(280, 32, 15, 15), 'a');
    // the stand ends where the sun goes down
    c.fill(poly([[0, 6], [214, 18], [214, 78], [0, 78]]), '1').fill(poly([[0, 0], [222, 14], [222, 20], [0, 10]]), '3');
    crowd(c, 0, 24, 212, 32, host.crowd, 3, 66);
    c.rect(214, 40, 146, 38, '1').rect(214, 38, 146, 2, '3');
    crowd(c, 216, 42, 144, 22, host.crowd, 6, 58);
    // the banner
    edged(c, (t) => [host.main, host.trim, 'y', host.trim, host.main].forEach((ink, i) => t.rect(20 + i * 24, 52, 24, 14, ink)));
    for (let x = 22; x < 140; x += 14) c.rect(x, 49, 3, 4, 'x');
    boards(c, 0, 72, 360, host.main);
    pitch(c, 78, 66, 'hG', 90);
    c.rect(0, 86, 360, 1, '7');
    // his friends stand in line
    for (let i = 0; i < 7; i++) mini(c, 232 + i * 17, 100 - (i % 2), 'ours', i % 3 === 1 ? 'cheer' : 'stand');
    for (const part of [poly([[148, 116], [157, 116], [128, 125], [120, 122]]), poly([[162, 117], [172, 117], [132, 130], [122, 126]]), poly([[130, 118], [134, 130], [92, 139], [84, 126]]), oval(74, 134, 18, 8), poly([[92, 126], [98, 121], [76, 117], [70, 120]])]) c.tint(part, { G: 'g', h: 'g' });
    // the boots
    f.line(152, 83, 149, 92, '8').line(153, 83, 155, 99, '8');
    for (const [x, y] of [[141, 91], [149, 98]] as const) edged(f, (t) => t.rect(x + 6, y, 4, 4, '7').rect(x, y + 3, 10, 3, '7').rect(x, y + 6, 10, 1, 'y').rect(x + 6, y, 4, 1, '8').px(x + 1, y + 7, '6').px(x + 4, y + 7, '6').px(x + 8, y + 7, '6'));
  }),
  people: [{ who: 'star', shirt: 'own', x: 160, footY: 118, action: 'corner_arm_raise_signal', frame: 4, view: 4, shadow: false }],
};

/** the boots stay on the peg */
const BOOTS_PEG: NewsPhoto = {
  art: photoArt((c) => {
    c.rect(0, 0, 360, 144, '3').rect(0, 0, 360, 8, '2');
    // the small window
    c.rect(14, 16, 34, 28, '1').rect(16, 18, 30, 24, '7').rect(30, 18, 2, 24, '1').rect(16, 29, 30, 2, '1');
    // the places
    c.rect(62, 16, 200, 102, 'd').rect(64, 18, 196, 80, 'e').rect(62, 14, 200, 5, 'f').rect(62, 14, 200, 1, 'b');
    for (const x of [62, 128, 194, 258]) c.rect(x, 18, 4, 80, 'f').rect(x, 18, 1, 80, 'b');
    c.rect(66, 30, 192, 3, 'f');
    // a brass plate for each man, his is off the wall already
    for (const x of [152, 218]) c.rect(x, 22, 20, 5, 'b').rect(x + 3, 24, 14, 1, 'd');
    c.rect(86, 22, 20, 5, 'f').px(88, 24, 'd').px(103, 24, 'd');
    // the light finds only his
    c.tint(poly([[62, 20], [128, 50], [128, 98], [62, 92]]), { e: 'f', f: 'b' });
    c.rect(60, 92, 204, 7, 'f').rect(60, 92, 204, 2, 'b').rect(64, 99, 196, 19, 'd');
    // the others are still in the team
    for (const x of [150, 216]) c.rect(x + 9, 33, 4, 5, '7').rect(x + 10, 30, 2, 4, '7');
    shirt(c, 150, 38, 'P', 'S', 32);
    shirt(c, 216, 38, 'P', 'S', 32);
    c.rect(136, 84, 14, 8, '7').rect(136, 87, 14, 1, '5').rect(236, 76, 6, 16, '6').rect(237, 73, 4, 3, '8');
    // the boots
    c.rect(94, 28, 4, 8, 'y').line(95, 36, 88, 50, '8').line(96, 36, 104, 52, '8');
    for (const [x, y] of [[78, 50], [97, 54]] as const) edged(c, (t) => t.rect(x + 8, y, 8, 9, '1').rect(x, y + 6, 16, 6, '1').rect(x + 1, y + 5, 8, 2, '1').rect(x + 8, y, 8, 2, '6').rect(x, y + 12, 16, 2, '8').rect(x + 5, y + 6, 2, 3, '7').rect(x + 8, y + 5, 2, 3, '7').rect(x + 1, y + 14, 2, 2, '6').rect(x + 6, y + 14, 2, 2, '6').rect(x + 13, y + 14, 2, 2, '6'));
    // his shirt, folded
    edged(c, (t) => t.rect(82, 82, 30, 10, 'P').rect(82, 87, 30, 1, 'p').rect(82, 91, 30, 1, 'p').rect(92, 82, 10, 1, 'S').rect(93, 83, 8, 1, 'S').rect(95, 84, 4, 1, 'S').rect(94, 82, 6, 1, 'p'));
    // floor and door
    c.rect(0, 118, 360, 26, '2').rect(0, 118, 360, 1, '4');
    for (let x = 0; x < 360; x += 30) c.rect(x, 119, 1, 25, '1');
    c.rect(276, 38, 62, 82, '1').rect(280, 42, 54, 78, '5').rect(280, 104, 54, 16, '4').rect(294, 46, 26, 3, 'a');
    for (const [x, y] of [[80, 114], [97, 116], [106, 113]] as const) c.rect(x, y + 6, 4, 2, 'e').px(x + 1, y + 5, 'e');
    c.fill(poly([[280, 120], [334, 120], [310, 144], [230, 144]]), '4');
  }),
  people: [{ who: 'star', shirt: 'own', x: 306, footY: 122, action: 'idle', frame: 2, view: 1, flip: true }],
};

export const HONOUR_PHOTOS = {
  bus_parade: BUS_PARADE,
  trophy_lift: TROPHY_LIFT,
  cabinet: CABINET,
  town_balcony: TOWN_BALCONY,
  pitch_invasion: PITCH_INVASION,
  small_ground: SMALL_GROUND,
  gala_stage: GALA_STAGE,
  red_carpet: RED_CARPET,
  monthly_award: MONTHLY_AWARD,
  trophy_case: TROPHY_CASE,
  statue: STATUE,
  last_walk: LAST_WALK,
  boots_peg: BOOTS_PEG,
} as const satisfies Record<string, NewsPhoto>;
