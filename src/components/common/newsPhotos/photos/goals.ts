import { capsule, join, oval, poly } from '../../pixelEventScenes/pixelCanvas';
import type { PixelCanvas, Shape } from '../../pixelEventScenes/pixelCanvas';
import { scatter } from '../../pixelEventScenes/sceneTypes';
import { BALL, bands, boards, crowd, heads, hostedArt, lamps, mesh, mini, photoArt, pitch } from '../photoKit';
import type { NewsPhoto } from '../photoTypes';

/** paints a shape only where another one is */
function inside(c: PixelCanvas, frame: Shape, s: Shape, ink: string): void {
  for (let y = s.y0; y <= s.y1; y++) for (let x = s.x0; x <= s.x1; x++) if (s.has(x, y) && frame.has(x, y)) c.px(x, y, ink);
}

/** a football close to us: three tones, black patches, seams */
function football(c: PixelCanvas, cx: number, cy: number, r: number, turn = 0): void {
  const rim = oval(cx, cy, r, r);
  const seam = Math.max(1, Math.round(r / 22));
  const at = (angle: number, far: number, x = cx, y = cy): [number, number] => [x + Math.cos(angle) * far, y + Math.sin(angle) * far];
  c.fill(oval(cx, cy, r + 1, r + 1), '0').fill(rim, '6');
  inside(c, rim, oval(cx - r * 0.12, cy - r * 0.14, r * 0.94, r * 0.94), '7');
  inside(c, rim, oval(cx - r * 0.38, cy - r * 0.4, r * 0.62, r * 0.62), '8');
  const side = (2 * Math.PI) / 5;
  for (let i = 0; i < 5; i++) {
    const a = turn + i * side;
    const [px, py] = at(a, r * 0.87);
    const [ax, ay] = at(a, r * 0.32);
    const [bx, by] = at(a, r * 0.6);
    c.line(Math.round(ax), Math.round(ay), Math.round(bx), Math.round(by), '5', seam);
    const [ex, ey] = at(a + side * 0.24, r * 0.8);
    const [fx, fy] = at(a + side * 0.76, r * 0.8);
    c.line(Math.round(ex), Math.round(ey), Math.round(fx), Math.round(fy), '5', seam);
    inside(c, rim, poly([0, 1, 2, 3, 4].map((k) => at(a + Math.PI + k * side, r * 0.31, px, py))), '1');
  }
  c.fill(poly([0, 1, 2, 3, 4].map((k) => at(turn + k * side, r * 0.35))), '1');
}

/** a goal net right before the lens, pushed out towards us where the ball hangs in it */
function netWithBall(c: PixelCanvas, cell: number, bx: number, by: number, reach: number): void {
  const cellOf = (x: number, y: number): [number, number, number] => {
    const q = Math.hypot(x - bx, y - by) / reach;
    const m = q >= 1 ? 1 : 1 - 0.6 * (1 - q) ** 1.3;
    return [Math.floor((bx + (x - bx) * m) / cell), Math.floor((by + (y - by) * m) / cell), q];
  };
  for (let y = 0; y < 144; y++)
    for (let x = 0; x < 360; x++) {
      const [u, v, q] = cellOf(x, y);
      if (u !== cellOf(x - 1, y)[0] || v !== cellOf(x, y - 1)[1]) c.px(x, y, q < 0.5 ? '7' : q < 0.85 ? '6' : '4');
    }
}

/** from inside the goal: the ball in the net, the scorer already on his way */
const NET_GOAL: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    bands(c, 0, [['1', 22], ['2', 12]]);
    lamps(c, 40, 8, 22);
    lamps(c, 290, 8, 22);
    c.rect(0, 34, 360, 26, '1');
    crowd(c, 2, 36, 356, 22, host.crowd, 4, 40);
    boards(c, 0, 60, 360, '3');
    pitch(c, 66, 78, 'gh', 60);
    c.fill(poly([[72, 144], [108, 92], [252, 92], [288, 144]]), 'h');
    c.line(108, 92, 252, 92, '6').line(108, 92, 72, 143, '6').line(252, 92, 288, 143, '6');
    c.rect(178, 78, 4, 2, '8');
    mini(c, 92, 82, 'theirs');
    mini(c, 206, 80, 'theirs', 'stand', true);
    // two cords cross on the ball and hold it
    netWithBall(f, 24, 264, 72, 46);
    f.rect(0, 0, 360, 4, '7').rect(0, 4, 360, 1, '4');
    football(f, 264, 72, 8, 0.3);
    f.rect(255, 72, 18, 1, '5').rect(264, 63, 1, 18, '5');
    // the keeper's bottle and towel, still where he left them
    f.rect(20, 126, 6, 14, '0').rect(21, 127, 4, 12, '5').rect(21, 131, 4, 4, '8').rect(22, 124, 2, 3, 'y');
    f.rect(32, 134, 26, 7, '0').rect(33, 135, 24, 5, '7').rect(37, 135, 3, 5, '5').rect(50, 135, 3, 5, '5');
  }),
  people: [
    { who: 'star', shirt: 'own', x: 153, footY: 126, action: 'celebrate_airplane', frame: 4, view: 1, faceMood: 'shout' },
  ],
};

/** from the top of the stand there is nothing but grass, one white line and the men in a heap */
const GRASS_HUDDLE: NewsPhoto = {
  art: photoArt((c) => {
    c.rect(0, 0, 360, 144, 'g');
    for (let i = -1; i < 7; i++) c.fill(poly([[i * 72, 0], [i * 72 + 36, 0], [i * 72 + 4, 144], [i * 72 - 32, 144]]), 'h');
    c.line(0, 34, 359, 100, '7', 2);
    // the lamps stand far on the left: all shadows fall the same way
    for (const [x, y] of [[160, 98], [206, 100], [128, 112], [236, 114], [182, 112]] as const) c.fill(join(capsule(x + 2, y, 5, x + 30, y + 11, 6), oval(x + 40, y + 14, 8, 6)), '0');
    c.art(300, 60, BALL);
    // a scarf that came down from the seats
    for (let i = 0; i < 6; i++) {
      const y = 92 + [0, 2, 3, 2, 0, -1][i];
      c.rect(46 + i * 6, y - 1, 6, 8, '0').rect(46 + i * 6, y, 6, 6, i % 2 ? 'S' : 'P');
    }
    c.rect(43, 92, 3, 1, 'S').rect(43, 94, 3, 1, 'S').rect(43, 96, 3, 1, 'S').rect(82, 92, 3, 1, 'S').rect(82, 94, 3, 1, 'S');
  }),
  people: [
    { who: 7, shirt: 'own', x: 160, footY: 98, action: 'celebrate_fist_pump', frame: 3, view: 3, shadow: false },
    { who: 4, shirt: 'own', x: 206, footY: 100, action: 'celebrate_teammate_clap', frame: 2, view: 3, shadow: false },
    { who: 2, shirt: 'own', x: 128, footY: 112, action: 'celebrate_teammate_clap', frame: 2, view: 0, shadow: false },
    { who: 9, shirt: 'own', x: 236, footY: 114, action: 'celebrate_teammate_clap', frame: 0, view: 0, flip: true, shadow: false },
    { who: 'star', shirt: 'own', x: 182, footY: 112, action: 'celebrate', frame: 7, view: 3, faceMood: 'shout', shadow: false },
  ],
};

/** a late goal from the seats: the box, the goal and a small knot of men far below */
const FANS_HEADS: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    c.rect(0, 0, 360, 22, '0');
    for (let i = 0; i < 24; i++) c.line(i * 16, 0, i * 16 + 8, 14, '2').line(i * 16 + 16, 0, i * 16 + 8, 14, '2');
    c.rect(0, 14, 360, 2, '4');
    for (let x = 12; x < 360; x += 24) c.rect(x, 17, 12, 3, 'a').rect(x + 3, 18, 6, 1, '8');
    c.rect(0, 22, 360, 24, '1');
    crowd(c, 0, 24, 360, 20, host.crowd, 7);
    boards(c, 0, 46, 360, host.main, 5);
    pitch(c, 51, 93, 'GH', 48);
    // the box as it lies on the grass: seen from 50 metres, a little up the pitch from the goal
    const at = (across: number, up: number, high = 0): [number, number] => [Math.round(245 + (450 * (up - 22)) / (50 - across)), Math.round(5 + (450 * (8.8 - high)) / (50 - across))];
    const lay = (a: [number, number], b: [number, number]) => c.line(...a, ...b, '7');
    lay(at(26, 0), at(-34, 0));
    for (const [w, d] of [[20.2, 16.5], [9.2, 5.5]] as const) {
      lay(at(-w, 0), at(-w, d));
      lay(at(-w, d), at(w, d));
      lay(at(w, d), at(w, 0));
    }
    c.rect(...at(0, 11), 3, 1, '8');
    const posts = [at(3.7, 0), at(3.7, 0, 1.9), at(-3.7, 0, 1.9), at(-3.7, 0)] as const;
    mesh(c, posts, 4, '6');
    c.line(...posts[0], ...posts[1], '8', 2).line(...posts[1], ...posts[2], '8', 2).line(...posts[3], ...posts[2], '8', 2);
    for (const [x, y, p] of [[224, 88, 'cheer'], [232, 90, 'stand'], [239, 87, 'cheer'], [247, 91, 'run'], [216, 92, 'run'], [274, 86, 'run']] as const) mini(c, x, y, 'ours', p, x > 238);
    for (const [x, y] of [[132, 80], [312, 74], [176, 70]] as const) mini(c, x, y, 'theirs');
    mini(c, 74, 90, 'theirs');
    heads(f, [[18, 104, 'up'], [54, 112], [88, 102, 'one'], [124, 114, 'up'], [160, 118], [198, 108, 'scarf'], [240, 116], [274, 104, 'up'], [310, 112, 'one'], [346, 104]], '0', '2', host.main + host.trim);
  }),
};

/** he slides towards the corner flag; the steward by the boards has only eyes for his phone */
const CORNER_SLIDE: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    // everything along the touchline runs to one point far on the left: t is the way there, slope the height
    const at = (t: number, slope: number): [number, number] => [58 + 302 * t, 62 + 302 * t * slope];
    const strip = (t0: number, t1: number, high: number, low: number, ink: string) => c.fill(poly([at(t0, high), at(t1, high), at(t1, low), at(t0, low)]), ink);
    bands(c, 0, [['4', 24], ['5', 40]]);
    c.rect(20, 14, 44, 4, '6').rect(28, 11, 22, 3, '6');
    c.rect(0, 47, 360, 17, '2').rect(0, 46, 360, 1, '5');
    crowd(c, 0, 49, 100, 10, host.crowd, 3, 46);
    c.rect(0, 60, 360, 2, host.dark);
    // the long stand
    strip(0, 1, -0.44, 0.08, '2');
    strip(0, 1, -0.47, -0.44, '6');
    for (let row = 0; row < 11; row++) {
      const slope = 0.045 - row * 0.043;
      for (let x = 78 + (row % 2) * 3; x < 360; ) {
        const t = (x - 58) / 302;
        const size = t > 0.66 ? 3 : t > 0.3 ? 2 : 1;
        if ((t > 0.36 || row % 2 === 0) && scatter(x * 3 + row, 5, 100) < 80) c.rect(x, Math.round(62 + 302 * t * slope) - size, size, size, host.crowd[scatter(x + row * 31, 8, 6)]);
        x += size * 2 + 1;
      }
    }
    c.rect(0, 62, 60, 82, 'H');
    c.fill(poly([[58, 62], [360, 125], [360, 144], [58, 144]]), 'H');
    for (const [a, b] of [[-560, -300], [-150, -40], [40, 118], [186, 250]] as const) c.fill(poly([[58, 62], [a, 144], [b, 144]]), 'G');
    c.fill(poly([[58, 62], [361, 125], [361, 145], [300, 145]]), 'G');
    // the board wall
    strip(0, 1, 0.078, 0.215, '0');
    for (const [i, t0, t1] of [[0, 0.72, 1], [1, 0.52, 0.71], [2, 0.38, 0.512], [3, 0.28, 0.374], [4, 0.2, 0.276]] as const) {
      strip(t0, t1, 0.09, 0.196, i % 2 ? host.dark : '3');
      strip(t0 + (t1 - t0) * 0.22, t0 + (t1 - t0) * 0.78, 0.13, 0.156, i % 2 ? host.trim : '7');
    }
    // the steward
    c.rect(134, 53, 4, 7, '0').rect(133, 54, 6, 5, '0').rect(135, 60, 2, 2, '0').rect(131, 62, 10, 11, 'y').rect(131, 67, 10, 1, '7').rect(132, 73, 3, 11, '0').rect(137, 73, 3, 11, '0').rect(129, 63, 2, 7, '0').rect(141, 63, 2, 5, '0').rect(142, 60, 3, 4, '8');
    // chasing him
    mini(c, 84, 76, 'ours', 'run');
    mini(c, 100, 79, 'ours', 'run');
    // touchline and goal line meet at the flag
    c.fill(poly([[58, 62], [262, 132], [270, 132]]), '8');
    c.fill(poly([[0, 140], [262, 129], [270, 132], [0, 144]]), '8');
    // the quarter circle
    for (let a = 0; a <= 40; a++) {
      const turn = Math.PI * (0.985 + (a / 40) * 0.265);
      c.rect(Math.round(266 + Math.cos(turn) * 36), Math.round(132 + Math.sin(turn) * 11), 2, 1, '8');
    }
    // what his knees did to the grass
    c.fill(poly([[150, 97], [184, 111], [177, 111], [150, 99]]), 'g').fill(poly([[150, 92], [202, 111], [195, 111], [150, 94]]), 'g');
    // the flag, close to us
    f.rect(265, 40, 5, 94, '0').rect(266, 40, 3, 93, 'y').rect(268, 40, 1, 93, 'b').rect(262, 133, 11, 2, 'g');
    [0, 1, 2, 2, 1, 0, 0, 1, 2].forEach((drop, i) => {
      f.rect(270 + i * 4, 41 + drop, 4, 26 - i, '0').rect(270 + i * 4, 42 + drop, 4, 24 - i, host.main).rect(270 + i * 4, 50 + drop - (i >> 2), 4, 7, host.trim);
    });
    f.rect(306, 43, 1, 18, '0');
  }),
  people: [{ who: 'star', shirt: 'own', x: 196, footY: 114, action: 'celebrate_knee_slide', frame: 4, view: 1, faceMood: 'shout' }],
};

/** straight at the television camera, one finger to the evening sky; the operator has him on his little screen */
const CAMERA_RUN: NewsPhoto = {
  art: photoArt(
    (c, f) => {
      bands(c, 0, [['u', 20], ['v', 24], ['x', 24]]);
      // trees, where the ground has no stand
      for (let i = 0; i < 13; i++) c.fill(oval(98 + i * 22, 69 - scatter(i, 3, 5), 15, 9), '1');
      c.fill(poly([[0, 20], [96, 32], [96, 70], [0, 70]]), '1').fill(poly([[0, 14], [104, 28], [104, 33], [0, 20]]), '0');
      crowd(c, 0, 36, 94, 26, 'PPS654', 6, 40);
      c.rect(0, 62, 360, 8, '1');
      boards(c, 0, 64, 360, '3');
      pitch(c, 70, 74, 'gh', 80);
      c.line(0, 112, 359, 92, '7');
      // low sun, long shadow
      c.fill(join(capsule(126, 126, 5, 106, 136, 7), oval(96, 141, 11, 7)), '0');
      // what the little screen shows behind him
      c.rect(262, 26, 40, 28, '4');

      // lens, body, screen on top
      f.rect(214, 62, 12, 32, '0').rect(214, 63, 2, 30, '5').rect(226, 66, 26, 24, '0').rect(227, 67, 24, 2, '3').rect(232, 69, 2, 20, '2').rect(244, 69, 2, 20, '2');
      f.rect(250, 60, 64, 38, '0').rect(251, 61, 62, 2, '3').rect(258, 69, 28, 12, '2').rect(258, 85, 18, 3, '3').rect(292, 68, 14, 14, '2').rect(296, 72, 6, 6, '4');
      f.rect(278, 56, 8, 5, '0').frame(258, 22, 48, 36, '0').frame(259, 23, 46, 34, '0').frame(260, 24, 44, 32, '0').frame(261, 25, 42, 30, '0').rect(259, 22, 46, 1, '4');
      f.rect(244, 60, 7, 7, '0').rect(245, 61, 5, 5, 'c');
      // tripod
      f.rect(272, 98, 22, 6, '0').rect(280, 104, 6, 40, '0');
      f.fill(poly([[274, 104], [282, 104], [256, 144], [247, 144]]), '0').fill(poly([[284, 104], [292, 104], [319, 144], [310, 144]]), '0');
      // the operator, back to us, with headphones
      f.fill(poly([[326, 98], [360, 92], [360, 144], [316, 144]]), '0').fill(poly([[322, 112], [334, 98], [304, 90], [298, 97]]), '0').rect(296, 88, 8, 9, '0');
      f.fill(oval(343, 76, 14, 16), '0').rect(338, 88, 14, 10, '0').rect(333, 60, 20, 2, '3').rect(327, 71, 6, 12, '3').rect(328, 72, 3, 10, '5').line(326, 100, 318, 128, '2').line(334, 98, 350, 95, '2');
    },
    [['hero-pixel-twinkle', (m) => m.rect(245, 61, 5, 5, 'r').px(247, 63, '8')]],
  ),
  people: [
    { who: 'star', shirt: 'own', x: 132, footY: 126, action: 'corner_arm_raise_signal', frame: 4, view: 1, faceMood: 'shout', shadow: false },
    { who: 'star', shirt: 'own', x: 284, footY: 77, action: 'corner_arm_raise_signal', frame: 4, view: 1, faceMood: 'shout', shadow: false, within: [262, 26, 40, 28] },
  ],
};

/** a flag over the heads: a waving cloth of one colour with a stripe */
function waving(c: PixelCanvas, x: number, y: number, w: number, h: number, main: string, stripe: string): void {
  const drop = [0, 1, 2, 2, 1, 0, 0, 1, 2, 3, 3, 2];
  for (let i = 0; i * 4 < w; i++) c.rect(x + i * 4 - 1, y + drop[i % 12] - 1, 6, h + 2, '0');
  for (let i = 0; i * 4 < w; i++) c.rect(x + i * 4, y + drop[i % 12], 4, h, main).rect(x + i * 4, y + drop[i % 12] + Math.round(h * 0.36), 4, Math.round(h * 0.28), stripe);
}

/** alone before the full end that goes up and up; one man comes back to his seat with two cups */
const END_STAND_BACK: NewsPhoto = {
  art: photoArt(
    (c) => {
      c.rect(0, 0, 360, 144, '1');
      // the rows get smaller towards the top
      let step = 8;
      let n = 0;
      for (let y = 94; y > -4; y -= Math.round(step)) {
        const size = step > 6.6 ? 4 : step > 5 ? 3 : 2;
        for (let x = (n % 2) * 4 - 2; x < 360; x += size * 2 + 1) if (scatter(n * 97 + x, 11, 100) < 80) c.rect(x, y - size, size, size, 'PPS654'[scatter(n * 53 + x, 14, 6)]);
        n++;
        step = Math.max(4, step * 0.95);
      }
      for (const [a, b] of [[92, 118], [270, 244]] as const) {
        c.fill(poly([[a - 11, 96], [a + 11, 96], [b + 7, 0], [b - 7, 0]]), '4');
        for (let y = 5; y < 96; y += 5) c.rect(Math.round(b + ((a - b) * y) / 96) - 7 - (y >> 5), y, 15 + (y >> 4), 1, '3');
      }
      // the rail between the two tiers, with two cloths over it
      c.rect(0, 45, 360, 8, '0').rect(0, 44, 360, 1, '6');
      for (const [x, w] of [[14, 52], [156, 62]] as const) c.rect(x - 1, 44, w + 2, 11, '0').rect(x, 44, w, 10, 'P').rect(x, 47, w, 3, 'S');
      waving(c, 298, 60, 40, 20, 'P', 'S');
      c.rect(296, 58, 2, 40, '7');
      // he missed it: a cup in each hand
      c.rect(94, 61, 6, 8, '0').rect(93, 62, 8, 6, '0').rect(95, 69, 4, 2, '0').rect(92, 71, 10, 9, 'y').rect(92, 80, 4, 8, '0').rect(98, 80, 4, 8, '0').rect(89, 72, 3, 2, 'y').rect(102, 72, 3, 2, 'y');
      for (const x of [84, 104]) c.rect(x, 66, 6, 8, '0').rect(x + 1, 67, 4, 6, '8').rect(x + 1, 69, 4, 2, 'x');
      c.rect(0, 96, 360, 16, '0').rect(0, 96, 360, 1, '6').rect(0, 100, 360, 10, '3');
      for (let x = 14; x < 360; x += 52) c.rect(x, 104, 28, 2, '6');
      pitch(c, 112, 32, 'gh', 60);
      c.rect(0, 120, 360, 2, '7');
    },
    [
      ['hero-pixel-twinkle', (m) => m.rect(50, 60, 3, 3, '8').rect(214, 20, 2, 2, '8').rect(330, 36, 2, 2, '8')],
      ['hero-pixel-twinkle-delayed', (m) => m.rect(150, 78, 3, 3, '8').rect(66, 4, 2, 2, '8').rect(252, 68, 3, 3, '8')],
    ],
  ),
  people: [{ who: 'star', shirt: 'own', x: 180, footY: 138, action: 'react_arms_appeal', frame: 2, view: 4 }],
};

/** the crest of a club, 16 by 18 */
const CREST = ['0000000000000000', '0PPPPPPSSPPPPPP0', '0PPPPPPSSPPPPPP0', '0PPPPPPSSPPPPPP0', '0PPPPPPSSPPPPPP0', '0PPPPPPSSPPPPPP0', '0SSSSSSSSSSSSSS0', '0SSSSSSSSSSSSSS0', '0PPPPPPSSPPPPPP0', '0PPPPPPSSPPPPPP0', '0PPPPPPSSPPPPPP0', '.0PPPPPSSPPPPP0.', '.0PPPPPSSPPPPP0.', '..0PPPPSSPPPP0..', '...0PPPSSPPP0...', '....00PSSP00....', '......0000......'];

/** a sleeve that comes up from the lower edge, and its fist */
function sleeve(c: PixelCanvas, x: number, y: number, from: number): void {
  c.fill(capsule(from, 152, 11, x, y + 5, 6), '2').fill(capsule(from + 1, 153, 11, x + 1, y + 6, 6), '0');
  c.rect(x - 6, y - 1, 13, 11, '0').rect(x - 6, y - 1, 13, 1, '3');
  for (const i of [2, 5, 8]) c.rect(x - 3, y - 1 + i, 7, 1, '3');
}

/** after the match: he stands in the light, three want a word, one only an autograph */
const MIXED_ZONE: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    // the wall with the crests goes round a corner
    c.rect(0, 0, 360, 144, '3').rect(0, 0, 84, 144, '2').rect(84, 0, 2, 144, '1');
    c.fill(oval(184, 78, 86, 78), '4');
    // nothing on the wall beside him
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 6; i++) {
        const [x, y] = [98 + i * 48, 4 + j * 28];
        if ((i + j) % 2) c.art(x + 8, y, CREST, { inks: { P: host.main, S: host.trim } });
        else c.rect(x, y + 3, 32, 11, '1').rect(x + 5, y + 7, 22, 3, j % 3 === 1 ? 'b' : '6');
      }
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 3; i++) {
        const [x, y] = [4 + i * 28, 2 + j * 29 + (2 - i) * 2];
        if ((i + j) % 2) c.rect(x + 5, y, 10, 16, '0').rect(x + 6, y + 1, 8, 13, host.dark).rect(x + 9, y + 1, 2, 13, host.trimDark);
        else c.rect(x, y + 3, 18, 11, '1').rect(x + 3, y + 7, 12, 3, j % 3 === 1 ? 'f' : '4');
      }
    // the floor, with the light at his feet
    c.rect(0, 130, 360, 14, '2').rect(0, 129, 360, 1, '0').fill(oval(192, 137, 74, 6), '3');
    // lamp on a stand
    f.rect(32, 26, 38, 28, '0').rect(34, 28, 34, 24, 'a').rect(34, 39, 34, 1, 'y').rect(45, 28, 1, 24, 'y').rect(56, 28, 1, 24, 'y').rect(49, 54, 4, 87, '0').rect(42, 141, 18, 2, '0');
    // three microphones, a book for his name
    for (const [x, y, from, foam, cube] of [[142, 96, 112, '5', '4'], [164, 112, 160, '1', '7'], [228, 100, 252, 'x', '2']] as const) {
      sleeve(f, x, y + 21, from);
      f.rect(x - 6, y + 9, 13, 11, '0').rect(x - 5, y + 10, 11, 9, cube).fill(oval(x + 0.5, y + 2, 9, 9), '0').fill(oval(x + 0.5, y + 2, 8, 8), foam).rect(x - 4, y - 2, 4, 3, foam === '1' ? '3' : '7');
    }
    sleeve(f, 308, 116, 328);
    f.rect(286, 98, 36, 22, '0').rect(287, 99, 17, 20, '8').rect(305, 99, 16, 20, '8').rect(290, 104, 10, 1, '6').rect(290, 108, 11, 1, '6').rect(290, 112, 8, 1, '6');
    f.line(310, 112, 326, 92, '0', 4).line(311, 111, 326, 92, 'y', 2);
  }),
  people: [{ who: 'star', shirt: 'own', x: 192, footY: 136, action: 'idle', frame: 2, view: 3, faceMood: 'confident' }],
};

const kickBlades = (c: PixelCanvas, list: readonly (readonly [x: number, h: number, lean: number])[], ink: string, light: string): void => {
  for (const [x, h, lean] of list) {
    c.fill(poly([[x - 3, 144], [x + lean, 144 - h], [x + 4, 144]]), ink);
    c.fill(poly([[x + 1, 144], [x + lean, 144 - h], [x + 4, 144]]), light);
  }
};

/** the lens lies in the grass and the ball comes straight at it */
const GROUND_KICK: NewsPhoto = {
  art: photoArt((c, f) => {
    bands(c, 0, [['3', 54], ['4', 30], ['5', 16]]);
    for (const [x, y, w] of [[176, 18, 58], [272, 40, 46]] as const) c.rect(x, y, w, 5, '6').rect(x + 10, y - 3, w - 26, 3, '6');
    for (let i = 0; i < 18; i++) c.fill(oval(i * 22 - 4, 100 - scatter(i, 6, 5), 15, 12), i % 2 ? 'g' : 'h');
    c.rect(0, 100, 360, 44, 'G');
    for (const [y, h] of [[106, 3], [113, 6], [126, 9]] as const) c.rect(0, y, 360, h, 'H');
    c.rect(0, 100, 360, 1, '7');
    // a goal at the other end
    c.rect(276, 84, 30, 1, '8').rect(276, 84, 1, 17, '8').rect(305, 84, 1, 17, '8');
    // the shadow of the ball, and the ball
    c.fill(oval(88, 131, 38, 5), 'g');
    football(c, 80, 74, 37, 0.5);
    for (const [x, y, s] of [[196, 112, 3], [184, 104, 2], [204, 100, 2], [176, 113, 2], [190, 94, 2]] as const) c.rect(x, y, s, s, 'd');
    for (const [x, y, w] of [[126, 78, 34], [130, 88, 46], [126, 98, 26]] as const) c.rect(x, y, w, 2, '7');
    kickBlades(f, [[4, 22, 4], [16, 14, -3], [27, 26, 3], [40, 12, -2], [54, 18, 5], [70, 9, 2], [92, 11, -3], [120, 9, 3], [150, 13, -3], [172, 8, 2], [204, 10, 3], [232, 8, -2], [262, 14, 3], [282, 20, -4], [298, 13, 2], [314, 30, 5], [330, 17, -3], [342, 25, 4], [356, 18, -4]], 'g', 'h');
    // a ladybird that does not care
    f.fill(poly([[316, 144], [334, 112], [346, 104], [330, 144]]), 'g').line(318, 143, 336, 111, 'h');
    f.fill(oval(338, 105, 8, 7), '0').fill(oval(338, 104, 7, 6), 'r').rect(337, 98, 1, 12, '0').rect(333, 101, 2, 2, '0').rect(334, 106, 2, 2, '0').rect(341, 101, 2, 2, '0').rect(340, 106, 2, 2, '0').rect(345, 101, 4, 6, '0').rect(349, 99, 1, 2, '0');
  }),
  people: [{ who: 'star', shirt: 'own', x: 238, footY: 122, action: 'power_kick', frame: 4, view: 1, flip: true, faceMood: 'determined' }],
};

/** he has run all the way to the bench and does not stop there */
const BENCH_HUG: NewsPhoto = {
  art: hostedArt((c, _front, host) => {
    // the first rows behind the wall
    c.rect(0, 0, 360, 70, '2');
    for (let row = 0; row < 8; row++) for (let i = 0; i < 46; i++) if (scatter(row * 46 + i, 3, 100) < 78) c.rect(i * 8 + (row % 2) * 4, 4 + row * 8, 4, 4, `${host.main}${host.trimDark}5443`[scatter(row * 46 + i, 12, 6)]);
    c.rect(0, 66, 360, 38, '4').rect(0, 66, 360, 2, '6').rect(0, 98, 360, 6, '3');
    for (let x = 10; x < 200; x += 48) c.rect(x, 74, 34, 16, '2').rect(x + 6, 80, 22, 3, '6');
    // the shelter runs out of the picture on the right
    c.fill(poly([[204, 40], [360, 40], [360, 108], [216, 108]]), '1');
    c.fill(poly([[236, 40], [262, 40], [240, 108], [214, 108]]), '2').fill(poly([[318, 40], [330, 40], [308, 108], [296, 108]]), '2');
    for (let i = 0; i < 6; i++) c.rect(230 + i * 26, 70, 20, 28, '0').rect(231 + i * 26, 71, 18, 14, host.dark).rect(231 + i * 26, 71, 18, 2, host.main).rect(231 + i * 26, 87, 18, 6, host.dark).rect(237 + i * 26, 94, 7, 14, '0');
    c.rect(196, 34, 164, 9, '0').rect(197, 35, 163, 6, host.main).rect(197, 35, 163, 1, host.light);
    c.fill(poly([[196, 40], [206, 40], [222, 110], [212, 110]]), '0').fill(poly([[198, 42], [204, 42], [219, 109], [214, 109]]), host.main);
    pitch(c, 106, 38, 'HG', 72);
    c.rect(0, 104, 360, 3, '3');
    c.rect(0, 140, 360, 2, '8');
    for (let x = 146; x < 360; x += 18) c.rect(x, 114, 10, 1, '7');
    // the bottles went over
    for (const [x, y] of [[250, 118], [282, 124]] as const) c.rect(x, y, 12, 5, '0').rect(x + 1, y + 1, 9, 3, '6').rect(x + 10, y + 1, 3, 3, 'y');
  }),
  people: [
    { who: 6, shirt: 'own', x: 32, footY: 132, action: 'sprint', frame: 1, view: 0, faceMood: 'joy' },
    { who: 3, shirt: 'own', x: 86, footY: 126, action: 'story_run_to_fans', frame: 4, view: 0, faceMood: 'joy' },
    { who: 5, shirt: 'bib', x: 308, footY: 112, action: 'celebrate_point_sky', frame: 4, view: 3, faceMood: 'joy' },
    { who: 'manager', x: 186, footY: 128, pose: 'arms_up_cheer', expression: 'cheer_grin' },
    { who: 'star', shirt: 'own', x: 162, footY: 130, action: 'header_jump', frame: 4, view: 0, faceMood: 'joy' },
  ],
};

export const GOAL_PHOTOS = {
  net_goal: NET_GOAL,
  grass_huddle: GRASS_HUDDLE,
  fans_heads: FANS_HEADS,
  corner_slide: CORNER_SLIDE,
  camera_run: CAMERA_RUN,
  end_stand_back: END_STAND_BACK,
  mixed_zone: MIXED_ZONE,
  ground_kick: GROUND_KICK,
  bench_hug: BENCH_HUG,
} as const satisfies Record<string, NewsPhoto>;
