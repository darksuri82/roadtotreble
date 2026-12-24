import { box, capsule, join, oval, poly } from '../../pixelEventScenes/pixelCanvas';
import type { PixelCanvas, Shape } from '../../pixelEventScenes/pixelCanvas';
import { scatter } from '../../pixelEventScenes/sceneTypes';
import { BALL, HOUSE, bands, boards, crowd, hostedArt, lamps, pitch } from '../../newsPhotos/photoKit';
import type { HostedArt } from '../../newsPhotos/photoTypes';
import type { TunnelPicture } from '../pictureTypes';

/** a shape in one ink with a line of another round it, so that it stands clear of whatever is behind */
function cutout(c: PixelCanvas, shape: Shape, ink: string, edge: string): void {
  for (let y = shape.y0 - 1; y <= shape.y1 + 1; y++)
    for (let x = shape.x0 - 1; x <= shape.x1 + 1; x++)
      if (!shape.has(x, y) && (shape.has(x - 1, y) || shape.has(x + 1, y) || shape.has(x, y - 1) || shape.has(x, y + 1))) c.px(x, y, edge);
  c.fill(shape, ink);
}

const both = (a: Shape, b: Shape): Shape => ({ ...a, has: (x, y) => a.has(x, y) && b.has(x, y) });

/** the same places with one or two more paints */
function withInks(art: HostedArt, more: Readonly<Record<string, string>>): HostedArt {
  const palette = { ...HOUSE, ...more };
  return { ours: { ...art.ours, palette }, theirs: { ...art.theirs, palette }, neutral: { ...art.neutral, palette } };
}

/** rows of folded seats */
function seats(c: PixelCanvas, x: number, y: number, w: number, rows: number, [ink, edge]: readonly [string, string]): void {
  for (let j = 0; j < rows; j++) for (let i = -1; i < w / 13 + 1; i++) {
    const at = x + i * 13 + (j % 2) * 6;
    for (let k = Math.max(x, at); k < Math.min(x + w, at + 10); k++) c.rect(k, y + j * 9, 1, 6, ink).px(k, y + j * 9, edge);
  }
}

/** the storm pours over the edge of the stand; the two behind it have one umbrella between them */
const RAIN_CURTAIN: TunnelPicture = {
  story: 'meet',
  label: '비가 커튼처럼 내리는 터널 입구에 나란히 선 두 감독과 우산 하나',
  art: hostedArt((c, f, host) => {
    c.rect(0, 0, 360, 24, '1');
    seats(c, 0, 4, 360, 2, [host.dark, '0']);
    // concrete, dark with water
    c.rect(0, 22, 360, 82, '3').rect(0, 22, 360, 5, '4').rect(0, 27, 360, 2, '2').rect(0, 22, 360, 1, '6');
    for (const x of [24, 290, 340]) c.rect(x, 29, 1, 72, '2');
    c.rect(0, 62, 360, 1, '2');
    for (const [x, h] of [[12, 22], [40, 34], [58, 16], [272, 26], [318, 18], [330, 36]] as const) c.rect(x, 29, 4, h, '2');
    c.rect(262, 78, 98, 14, '0').rect(263, 79, 97, 12, host.dark).rect(263, 83, 97, 4, host.main).rect(0, 78, 72, 14, '0').rect(0, 79, 71, 12, host.dark).rect(0, 83, 71, 4, host.main);
    // the dry, warm tunnel
    c.rect(72, 30, 190, 74, '5').rect(76, 34, 182, 70, 'e');
    c.fill(both(oval(167, 52, 92, 54), poly([[76, 34], [258, 34], [258, 104], [76, 104]])), 'f');
    c.rect(76, 92, 182, 12, 'd').fill(oval(167, 98, 70, 6), 'e');
    c.rect(166, 34, 2, 4, '0').fill(poly([[157, 44], [162, 37], [172, 37], [177, 44]]), '0').rect(159, 44, 16, 2, 'a');
    // the lawn has become a lake, and the lamp lies in it
    c.rect(0, 100, 360, 4, '4').rect(0, 100, 360, 1, '6').rect(0, 104, 360, 40, 'g').rect(0, 104, 360, 2, 'h');
    c.fill(oval(172, 126, 188, 20), '2').fill(oval(172, 127, 180, 17), '3');
    for (const [y, x, w] of [[111, 112, 110], [114, 100, 128], [117, 126, 84], [120, 108, 112], [124, 140, 56], [128, 122, 90], [133, 146, 44]] as const) c.rect(x, y, w, y < 118 ? 2 : 1, y < 118 ? 'f' : 'e');
    for (const [y, w] of [[112, 30], [116, 40], [121, 22], [126, 30]] as const) c.rect(167 - w / 2, y, w, 1, 'b');
    for (const [x, y] of [[40, 116], [78, 127], [262, 117], [306, 128], [330, 116], [226, 133], [98, 136], [280, 137]] as const) c.fill(oval(x, y, 9, 3), '5').fill(oval(x, y, 7, 2), '3').rect(x, y - 2, 1, 3, '7');
    // rain in front of the wall
    for (let i = 0; i < 44; i++) { const x = scatter(i, 3, 360); if (x < 68 || x > 264) c.rect(x, 24 + scatter(i, 5, 72), 1, 5, '6'); }
    for (const x of [112, 214]) c.fill(oval(x, 98, 12, 1.6), '0');
    // one umbrella, handle up, in a stand of brass rods
    c.rect(155, 99, 25, 2, '0');
    cutout(f, join(capsule(167.5, 70, 1.2, 167.5, 57, 1.2), capsule(167.5, 56.5, 1.2, 173, 56.5, 1.2), capsule(173.5, 57, 1.2, 173.5, 61, 1.2)), 'y', 'd');
    cutout(f, poly([[158, 69], [162, 72], [165, 69], [168, 72], [171, 69], [174, 72], [178, 69], [173, 86], [169, 97], [166, 97], [162, 86]]), host.main, '0');
    f.line(162, 73, 166, 92, host.dark, 2).line(173, 73, 170, 90, host.dark, 2).rect(161, 77, 14, 2, host.trim);
    for (const x of [157, 163, 171, 177]) f.rect(x - 1, 83, 3, 17, '0').rect(x, 83, 1, 17, '7');
    for (const y of [81, 97]) f.rect(155, y - 1, 25, 4, '0').rect(156, y, 23, 2, '6').rect(156, y, 23, 1, '8');
    // the curtain: a sheet at the edge, threads, drops
    f.rect(72, 30, 190, 2, '8');
    for (let x = 72; x < 262; x++) { const fall = 2 + scatter(Math.floor(x / 3), 17, 5) + (x % 3 === 1 ? 1 : 0); f.rect(x, 32, 1, fall, x % 3 === 0 ? '6' : '7'); }
    for (let i = 0; i < 47; i++) {
      const x = 74 + i * 4 + scatter(i, 11, 2);
      const from = Math.abs(x - 167);
      // it opens where they stand
      if (from < 16 || Math.abs(x - 112) < 11 || (x > 205 && x < 228)) continue;
      const hand = x > 234 && x < 242;
      const thread = hand ? 26 : 16 + scatter(i, 12, 34);
      f.rect(x, 34, 1, thread, scatter(i, 16, 3) ? '6' : '7');
      if (!hand) for (let y = 34 + thread + 4; y < 97; y += 9 + scatter(i + y, 13, 7)) f.rect(x, y, 1, 4, '7');
      if (!hand) f.rect(x - 1, 101 + (i % 2), 3, 1, '8');
    }
    for (const [x, y] of [[231, 57], [235, 59], [240, 58], [244, 60], [233, 54], [243, 55]] as const) f.rect(x, y, 2, 1, '8');
  }, [
    ['hero-pixel-twinkle', (c) => { for (const x of [84, 99, 134, 146, 190, 236, 252]) c.rect(x, 97, 1, 2, '8').rect(x + 3, 98, 1, 1, '8'); }],
    ['hero-pixel-twinkle-delayed', (c) => { for (const x of [90, 128, 140, 184, 194, 246]) c.rect(x, 97, 1, 2, '8').rect(x - 3, 98, 1, 1, '8'); }],
  ]),
  people: [
    { who: 'manager', x: 112, footY: 98, pose: 'arms_crossed_smug', shadow: false },
    { who: 'rival', side: true, x: 213, footY: 98, arm: 'point' },
  ],
};

/** a man lying on the grass as a shadow: feet at `x`, `y`, thrown down and to the right; `hand` is the hand he gives */
function longShadow(x: number, y: number, hand: readonly [number, number], dir: 1 | -1): Shape {
  const at = (u: number, v: number): [number, number] => [x + u * (1.05 + v * 0.45) + v * 44, y + v * 35];
  const [sx, sy] = at(dir * 8, 0.67);
  const [hx, hy] = at(0, 0.94);
  return join(
    poly([at(-7, 0), at(-0.5, 0), at(-1.5, 0.42), at(-9, 0.42)]), poly([at(0.5, 0), at(7, 0), at(9, 0.42), at(2, 0.42)]),
    poly([at(-9, 0.36), at(9, 0.36), at(9, 0.5), at(11, 0.62), at(8, 0.7), at(-8, 0.7), at(-11, 0.62), at(-9, 0.5)]), poly([at(-4, 0.68), at(4, 0.68), at(4, 0.82), at(-4, 0.82)]),
    capsule(sx, sy, 2.5, hand[0], hand[1], 2), oval(hx, hy, 12.5, 5.6),
  );
}

/** they do not look at each other; what they do not know lies on the grass */
const SHADOW_HANDSHAKE: TunnelPicture = {
  story: 'meet',
  label: '등을 돌린 두 감독과 잔디 위에서 악수하는 그림자',
  art: hostedArt((c, _f, host) => {
    bands(c, 0, [['u', 24], ['v', 18], ['x', 40]]);
    c.fill(oval(32, 50, 15, 15), 'y').fill(oval(32, 50, 11, 11), 'a');
    c.rect(2, 32, 30, 2, 'x').rect(44, 38, 22, 2, 'u').rect(50, 41, 26, 1, 'u');
    for (let i = 0; i < 7; i++) c.fill(oval(i * 13 - 2, 72 - scatter(i, 4, 6), 10, 10), '0');
    // the stand
    c.fill(poly([[78, 8], [360, -14], [360, 84], [78, 84]]), '2').fill(poly([[66, 4], [360, -20], [360, 8], [66, 14]]), '0').line(66, 14, 360, 8, '4');
    crowd(c, 252, 18, 108, 50, host.crowd, 7, 46);
    // wall and mouth
    c.rect(78, 22, 170, 62, '4').rect(78, 22, 170, 2, '6').rect(78, 22, 2, 62, 'x').rect(92, 30, 142, 54, '0').rect(95, 33, 136, 51, '3');
    c.fill(poly([[95, 33], [118, 42], [118, 74], [95, 84]]), '2').fill(poly([[231, 33], [208, 42], [208, 74], [231, 84]]), '2').rect(118, 42, 90, 32, '2').rect(145, 36, 36, 3, 'a');
    c.fill(poly([[95, 84], [118, 74], [208, 74], [231, 84]]), '4');
    c.rect(0, 74, 78, 10, '0').rect(0, 75, 77, 7, host.dark).rect(0, 77, 77, 3, host.main).rect(248, 72, 112, 12, '0').rect(249, 73, 111, 9, host.dark).rect(249, 75, 111, 4, host.main);
    pitch(c, 84, 60, 'GH', 72);
    c.rect(0, 88, 360, 2, '7');
    for (const s of [longShadow(122, 84, [192, 103], 1), longShadow(207, 84, [192, 103], -1)]) c.tint(s, { G: 'g', H: 'g', 7: '5' });
    // the grip
    c.fill(join(oval(192, 103, 5.5, 3.4), capsule(189, 100, 1.2, 193, 99, 1.2)), 'g');
    c.art(322, 104, BALL).fill(poly([[323, 111], [329, 109], [340, 118], [338, 121], [334, 121]]), 'g');
  }),
  people: [
    { who: 'manager', side: true, x: 127, footY: 84, flip: true },
    { who: 'rival', side: true, x: 205, footY: 84 },
  ],
};

/** after you, no, after you: now nobody gets out */
const AFTER_YOU: TunnelPicture = {
  story: 'meet',
  label: '좁은 옛 문에 어깨가 끼어 버린 두 감독',
  art: hostedArt((c, f, host) => {
    // the old stand: brick, a roof of boards
    c.rect(0, 0, 360, 106, 'c');
    for (let j = 0; j < 12; j++) for (let i = 0; i < 24; i++) if (scatter(i + j * 24, 31, 100) < 20) c.rect(i * 16 + (j % 2) * 8, 21 + j * 6, 12, 4, scatter(i + j * 24, 32, 3) ? 'v' : 'd');
    c.rect(0, 0, 360, 19, 'e').rect(0, 3, 360, 2, 'f').rect(0, 18, 360, 3, 'd');
    for (let x = 6; x < 360; x += 20) c.rect(x, 5, 1, 13, 'd');
    c.rect(0, 94, 360, 18, '3').rect(0, 94, 360, 2, '5').rect(0, 112, 360, 1, '0');
    // the doorway
    c.rect(84, 25, 68, 82, 'd').rect(86, 27, 64, 80, 'f').rect(86, 27, 64, 2, 'b').rect(92, 32, 52, 66, '0').rect(92, 44, 52, 54, '2').rect(92, 44, 52, 2, '1');
    // the teams would like to come out as well
    for (const [x, y, h] of [[96, 35, 3], [108, 33, 3], [120, 36, 1], [132, 34, 3]] as const) c.rect(x, y, 2, h, '8').rect(x + 4, y, 2, h, '8');
    // the door
    c.fill(poly([[58, 34], [84, 27], [84, 105], [58, 110]]), 'd').fill(poly([[60, 36], [83, 30], [83, 102], [60, 107]]), 'f');
    for (const x of [67, 75]) c.rect(x, 35, 1, 69, 'e');
    c.fill(poly([[60, 50], [83, 45], [83, 49], [60, 54]]), 'e').fill(poly([[60, 92], [83, 88], [83, 92], [60, 96]]), 'e').rect(62, 70, 3, 6, 'y');
    // the steps
    for (const [i, w] of [68, 88, 108].entries()) c.rect(118 - w / 2 - 1, 98 + i * 5, w + 2, 6, '2').rect(118 - w / 2, 98 + i * 5, w, 5, '4').rect(118 - w / 2, 98 + i * 5, w, 2, '6').rect(118 - w / 2, 102 + i * 5, w, 1, '2');
    pitch(c, 113, 31, 'GH', 80);
    c.rect(0, 118, 360, 2, '7');
    // window with a flower box in the colours of the house
    c.rect(212, 36, 68, 42, 'd').rect(214, 38, 64, 38, '6').rect(216, 40, 60, 34, 'f').rect(216, 40, 60, 9, 'b');
    f.rect(245, 40, 2, 34, '6').rect(216, 40, 60, 1, 'd');
    f.rect(208, 78, 76, 9, 'd').rect(209, 79, 74, 7, 'e').rect(209, 79, 74, 1, 'f');
    for (let i = 0; i < 12; i++) f.rect(210 + i * 6, 74 + (i % 2), 6, 4, 'h').rect(211 + i * 6, 72 + (i % 2) * 2, 3, 3, i % 2 ? host.main : host.trim);
    // the wall gives way before one of them does
    f.line(145, 70, 151, 66, '0', 2).line(151, 66, 157, 71, '0', 2).line(157, 71, 165, 62, '0', 2).line(165, 62, 172, 65, '0').line(157, 71, 160, 80, '0').line(165, 62, 163, 54, '0');
    for (const [x, y] of [[158, 90], [178, 108], [187, 109]] as const) f.rect(x, y, 4, 3, '0').rect(x, y, 3, 2, 'v');
  }),
  people: [
    { who: 'star', shirt: 'ours', x: 231, footY: 94, action: 'idle', frame: 1, view: 0, flip: true, shadow: false, within: [216, 40, 29, 34] },
    { who: 5, shirt: 'theirs', x: 261, footY: 94, action: 'idle', frame: 1, view: 0, flip: true, shadow: false, within: [247, 40, 29, 34] },
    { who: 'manager', x: 106, footY: 99, shadow: false },
    { who: 'rival', x: 130, footY: 99, shadow: false },
  ],
};

/** each tries on his face for the match; the bear on the chair has an opinion */
const MIRROR_CHECK: TunnelPicture = {
  story: 'meet',
  label: '거울 앞에서 경기용 표정을 연습하는 두 감독과 곰 인형탈',
  art: hostedArt((c, _f, host) => {
    c.rect(0, 0, 360, 104, '3').rect(0, 0, 360, 12, '2').rect(0, 82, 360, 24, '2').rect(0, 81, 360, 1, '4');
    for (let x = 20; x < 326; x += 34) c.rect(x, 83, 1, 21, '1');
    c.rect(0, 104, 360, 40, 'e').rect(0, 102, 360, 2, '0').rect(0, 104, 360, 1, 'f');
    for (const [y, step] of [[110, 46], [119, 58], [131, 70]] as const) { c.rect(0, y, 360, 1, 'd'); for (let x = (y * 5) % step; x < 360; x += step) c.rect(x, y, 1, y > 130 ? 13 : y > 118 ? 12 : 9, 'd'); }
    // the way out, and its light on the floor
    c.rect(326, 18, 34, 88, '0').rect(330, 22, 30, 84, 'H').rect(330, 22, 30, 26, '4').rect(330, 48, 30, 4, host.dark).rect(330, 66, 30, 2, '8');
    crowd(c, 330, 26, 30, 20, host.crowd, 5, 60);
    c.fill(poly([[330, 106], [360, 106], [360, 144], [250, 144]]), 'G').fill(poly([[340, 106], [360, 106], [360, 144], [292, 144]]), 'H');
    // the mirror and its lamps
    c.rect(48, 22, 196, 58, '0').rect(50, 24, 192, 54, 'f').rect(50, 24, 192, 1, 'b').rect(56, 32, 180, 41, '5');
    c.rect(56, 62, 180, 11, '4').rect(56, 60, 180, 2, host.dark).fill(poly([[200, 73], [220, 32], [230, 32], [210, 73]]), '6').fill(poly([[215, 73], [235, 32], [236, 32], [236, 38], [219, 73]]), '6');
    for (let x = 62; x < 236; x += 24) c.rect(x, 26, 6, 4, 'y').rect(x + 1, 26, 4, 3, 'a');
    // the chair and the head of the bear
    c.rect(274, 117, 50, 2, '0').rect(275, 87, 48, 6, '0').rect(276, 88, 46, 4, 'b').rect(276, 88, 46, 1, 'y').rect(278, 92, 5, 26, '0').rect(279, 92, 3, 25, 'b').rect(315, 92, 5, 26, '0').rect(316, 92, 3, 25, 'b').rect(283, 101, 32, 4, '0').rect(283, 102, 32, 2, 'b');
    for (const x of [283, 315]) c.fill(oval(x, 54, 9, 9), '0').fill(oval(x, 54, 8, 8), 'f').fill(oval(x, 55, 4.5, 4.5), 'x');
    c.fill(oval(299, 70, 24, 20), '0').rect(281, 82, 36, 6, '0').fill(oval(299, 70, 23, 19), 'f').rect(282, 82, 34, 5, 'f').fill(oval(299, 77, 11, 7.5), 'b');
    cutout(c, join(poly([[290, 83], [299, 87], [290, 92]]), poly([[308, 83], [299, 87], [308, 92]])), host.main, '0');
    c.rect(296, 84, 6, 7, '0').rect(297, 85, 4, 5, host.trim);
    c.rect(295, 71, 8, 4, '0').rect(298, 75, 2, 4, '0').rect(293, 79, 12, 1, '0').rect(292, 80, 1, 1, '0').rect(305, 80, 1, 1, '0');
    // half-shut eyes
    for (const x of [286, 306]) c.rect(x, 63, 6, 5, '0').rect(x - 1, 61, 8, 3, 'e').rect(x + 1, 65, 2, 1, '8');
  }, [['hero-pixel-twinkle', (c) => c.rect(180, 41, 1, 7, '8').rect(177, 44, 7, 1, '8')]]),
  people: [
    { who: 'manager', x: 122, footY: 91, expression: 'fierce_glare', shadow: false, within: [56, 32, 180, 41] },
    { who: 'rival', x: 196, footY: 91, expression: 'smug_wink', shadow: false, within: [56, 32, 180, 41] },
    { who: 'manager', x: 90, footY: 118, facing: 'back' },
    { who: 'rival', x: 164, footY: 118, facing: 'back' },
  ],
};

/** a goose has taken over: everybody follows */
const GOOSE_LEADS: TunnelPicture = {
  story: 'meet',
  label: '눈 내린 통로에서 거위를 따라 나오는 두 감독',
  art: hostedArt((c, f, host) => {
    bands(c, 0, [['2', 30], ['3', 34]]);
    // the far stand under snow
    c.fill(poly([[120, 34], [360, 20], [360, 86], [120, 86]]), '1').fill(poly([[120, 30], [360, 16], [360, 21], [120, 35]]), '6');
    crowd(c, 190, 36, 170, 38, host.crowd, 9, 34);
    lamps(c, 316, 0, 14);
    c.rect(150, 75, 210, 13, '0').rect(150, 77, 210, 9, host.dark).rect(150, 83, 210, 3, '2').rect(150, 74, 210, 3, '7');
    // snow
    c.rect(0, 87, 360, 57, '5').rect(0, 87, 360, 1, '6').rect(0, 119, 360, 25, '4').fill(oval(70, 119, 120, 5), '5').fill(oval(270, 119, 100, 4), '5');
    for (const [x, y, w] of [[214, 95, 30], [318, 92, 34], [334, 99, 26], [230, 121, 54], [20, 117, 90], [140, 120, 34]] as const) c.rect(x, y, w, 1, '6').rect(x + 6, y - 1, w - 14, 1, '6');
    // the folding tunnel, everybody inside already
    for (let i = 0; i < 8; i++) {
      const x = -18 + i * 25;
      c.fill(join(oval(x + 13, 54, 14, 14), poly([[x - 1, 54], [x + 27, 54], [x + 27, 112], [x - 1, 112]])), '0');
      c.fill(join(oval(x + 13, 54, 13, 13), poly([[x, 54], [x + 26, 54], [x + 26, 111], [x, 111]])), host.dark).rect(x, 54, 26, 57, '2').rect(x, 54, 26, 1, '0').rect(x, 54, 2, 57, host.main).rect(x + 2, 96, 24, 1, '1').rect(x + 2, 97, 24, 2, host.dark);
      c.fill(join(oval(x + 13, 43, 11, 3.6)), '7').rect(x + 6, 40, 14, 1, '8');
      c.rect(x + 5, 57, 19, 25, '0').rect(x + 6, 58, 17, 23, 'b').rect(x + 6, 58, 17, 2, 'y');
      c.fill(oval(x + 14.5, 71 + (i % 3), 5.5, 6), '0').rect(x + 7, 78 + (i % 3), 15, 3 - (i % 3), '0').rect(x + 12, 76, 5, 4, '0');
    }
    // its mouth
    c.fill(poly([[181, 112], [181, 54], [186, 42], [196, 38], [206, 45], [209, 60], [209, 112]]), '0').fill(poly([[183, 111], [183, 55], [188, 44], [196, 40], [204, 47], [207, 61], [207, 111]]), host.main);
    c.fill(poly([[188, 111], [188, 57], [192, 48], [196, 46], [201, 51], [203, 62], [203, 111]]), '0').fill(poly([[191, 111], [191, 60], [194, 52], [196, 52], [196, 111]]), '1');
    // shadows, and who went first
    for (const [x, y, w] of [[230, 113, 13], [265, 108, 13], [299, 113, 11]] as const) c.fill(oval(x, y, w, 2), '3');
    for (let x = 246, i = 0; x < 290; x += 10, i++) c.art(x, 113 + (i % 2) * 4, ['3.', '33', '3.']);
    const legs = join(capsule(294.5, 105, 0.9, 294.5, 110, 0.9), box(293, 111, 6, 2), capsule(299, 105, 0.9, 302.5, 107, 0.9), poly([[302, 109], [303, 106], [308, 104], [306, 109]]));
    const goose = join(oval(295, 101.5, 8.5, 5.5), oval(300, 99, 5.5, 6), poly([[282, 94], [292, 97], [289, 104]]), capsule(302.5, 97, 3.4, 303, 88, 2.1), oval(303.5, 86, 3.6, 3.2));
    cutout(f, legs, 'x', '0');
    cutout(f, goose, '8', '0');
    f.fill(both(goose, oval(293, 107, 12, 4)), '7').fill(oval(292.5, 100.5, 5.5, 3), '7').rect(288, 101, 9, 1, '5').rect(306, 84, 6, 4, '0').rect(306, 85, 5, 2, 'x').rect(304, 84, 1, 2, '0');
    for (let i = 0; i < 44; i++) { const x = scatter(i, 21, 360); const y = scatter(i, 22, 84); if (x > 212 || y < 34) c.rect(x, y, 2, 2, scatter(i, 23, 3) ? '6' : '7'); }
  }),
  people: [
    { who: 'rival', side: true, x: 264, footY: 107, step: 3 },
    { who: 'manager', side: true, x: 230, footY: 113, step: 1 },
  ],
};

/** a guest who looks on from the corner, seen from behind, plate in hand */
function guest(c: PixelCanvas, x: number, y: number, dir: 1 | -1, bun: boolean, coat: string): void {
  cutout(c, join(capsule(x - 11, y + 24, 7, x + 11, y + 24, 7), box(x - 18, y + 24, 36, 40), capsule(x + dir * 13, y + 25, 5, x + dir * 21, y + 36, 4), capsule(x + dir * 21, y + 36, 4, x + dir * 29, y + 27, 3)), coat, '0');
  c.line(x + dir * 11, y + 30, x + dir * 13, y + 52, '0').rect(x - 5, y + 8, 10, 9, '0').rect(x - 4, y + 8, 8, 8, 'f');
  cutout(c, join(oval(x, y, 9, 10), ...(bun ? [oval(x, y - 11, 5.5, 4.5)] : [box(x - 9, y - 1, 18, 5)])), 'd', '0');
  c.fill(both(oval(x - dir, y, 7, 8), box(x - 10, y - 8, 20, 4)), 'e');
  if (bun) c.rect(x - 4, y - 8, 8, 2, 'y');
  const px = x + dir * 33;
  c.rect(px - 11, y + 21, 22, 4, '0').rect(px - 10, y + 22, 20, 2, '7');
  c.rect(px - 8, y + 17, 5, 5, 'x').rect(px - 8, y + 17, 5, 1, 'y').rect(px - 1, y + 18, 4, 4, 'b').rect(px + 5, y + 19, 3, 3, 'r');
}

/** the way to the pitch as an aquarium, and its two rare fish */
const GLASS_AQUARIUM: TunnelPicture = {
  story: 'meet',
  label: '유리 통로에 나란히 선 두 감독과 구경하는 손님들',
  art: withInks(hostedArt((c, f, host) => {
    c.rect(0, 0, 360, 144, '1').rect(0, 0, 360, 22, '0');
    for (const x of [40, 120, 200, 280]) c.rect(x, 16, 24, 2, '3');
    // behind the glass
    c.rect(0, 26, 360, 82, 'w').rect(0, 26, 360, 5, 'z').rect(0, 64, 360, 11, '1').rect(0, 65, 360, 9, host.dark).rect(0, 68, 360, 3, host.main).rect(0, 98, 360, 10, 'z').rect(0, 97, 360, 1, '1');
    for (const x of [140, 200, 260]) c.rect(x, 28, 22, 2, '7');
    // the pitch at its end
    c.rect(0, 26, 82, 82, 'H').rect(0, 26, 82, 28, '4').rect(0, 54, 82, 5, host.dark).rect(0, 72, 82, 2, '8').fill(poly([[0, 90], [82, 84], [82, 108], [0, 108]]), 'G');
    crowd(c, 0, 30, 82, 22, host.crowd, 5, 60);
    c.fill(poly([[82, 98], [140, 98], [112, 108], [82, 108]]), 'H');
    for (const x of [144, 232]) c.fill(oval(x, 105, 12, 1.6), '1');
    // panes
    c.tint(poly([[150, 26], [172, 26], [132, 108], [110, 108]]), { w: 'z' }).tint(poly([[180, 26], [186, 26], [146, 108], [140, 108]]), { w: 'z' }).tint(poly([[330, 26], [352, 26], [312, 108], [290, 108]]), { w: 'z' });
    for (const x of [82, 288]) c.rect(x, 24, 5, 84, '1').rect(x + 1, 24, 2, 84, '6');
    c.rect(0, 23, 360, 3, '5').rect(0, 107, 360, 5, '5').rect(0, 107, 360, 1, '7').rect(0, 112, 360, 2, '0');
    c.fill(oval(188, 128, 120, 13), '2');
    // the plate that tells what is in the tank
    c.rect(240, 104, 32, 16, '0').rect(241, 105, 30, 14, 'b').rect(241, 105, 30, 1, 'y').fill(oval(254, 112, 7, 4), '1').fill(poly([[259, 112], [267, 107], [267, 117]]), '1').rect(250, 111, 2, 1, 'y');
    // the child: hat, both hands and the nose on the pane
    c.fill(oval(188, 120, 14, 2), '0');
    const coat = join(poly([[180, 97], [196, 97], [199, 113], [177, 113]]), capsule(181, 99, 2.8, 174, 87, 2.6), capsule(195, 99, 2.8, 202, 87, 2.6));
    cutout(f, join(poly([[181, 112], [187, 112], [187, 120], [180, 120]]), poly([[189, 112], [195, 112], [196, 120], [189, 120]])), '3', '0');
    cutout(f, coat, 'x', '0');
    f.rect(187, 99, 1, 14, 'v').rect(177, 111, 22, 2, 'v');
    for (const x of [173, 203]) { cutout(f, join(oval(x, 82, 3.4, 3.6), capsule(x - 2, 79, 0.9, x - 2, 77, 0.9), capsule(x + 0.5, 78, 0.9, x + 0.5, 76, 0.9), capsule(x + 2.5, 79, 0.9, x + 2.5, 77, 0.9)), 'a', '0'); }
    cutout(f, oval(188, 90, 8, 7.5), 'e', '0');
    cutout(f, both(oval(188, 88, 8.6, 9), poly([[170, 70], [206, 70], [206, 88], [170, 88]])), host.main, '0');
    f.rect(179, 86, 18, 3, host.trim).fill(oval(188, 77, 3, 3), host.trim).rect(181, 96, 14, 3, host.dark);
    guest(f, 26, 92, 1, true, 'v');
    guest(f, 340, 90, -1, false, '4');
  }), { w: '#17414f', z: '#22606b' }),
  people: [
    { who: 'manager', x: 144, footY: 105, shadow: false },
    { who: 'rival', x: 232, footY: 105, expression: 'dizzy_shock', shadow: false },
  ],
};

/** the tunnel loses its air, and only these two can hold it */
const SAGGING_TUNNEL: TunnelPicture = {
  story: 'meet',
  label: '바람 빠진 통로 지붕을 함께 받치고 선 두 감독',
  art: hostedArt((c, f, host) => {
    bands(c, 0, [['3', 34], ['4', 26]]);
    c.rect(256, 26, 50, 4, '5').rect(270, 22, 24, 4, '5').rect(24, 30, 40, 3, '5');
    for (let i = 0; i < 15; i++) c.fill(oval(i * 27, 60 - scatter(i, 6, 7), 18, 14), i % 2 ? 'h' : 'g');
    c.rect(0, 60, 360, 14, '3').rect(0, 60, 360, 1, '6');
    for (let x = 8; x < 360; x += 22) c.rect(x, 61, 2, 13, '5');
    pitch(c, 74, 70, 'GH', 90);
    c.rect(0, 82, 360, 1, '7');
    // the long limp body behind
    c.fill(oval(90, 118, 100, 3), 'g');
    const limp = poly([[0, 104], [18, 96], [36, 92], [54, 95], [66, 100], [82, 90], [98, 78], [118, 70], [150, 64], [250, 62], [250, 114], [0, 118]]);
    cutout(c, limp, host.dark, '0');
    for (const [x, y, lean] of [[36, 92, 5], [98, 78, 7], [122, 69, 5]] as const) c.fill(poly([[x, y], [x + 5, y], [x + 5 + lean, 116], [x + lean, 116]]), host.main).line(x + 5, y, x + 5 + lean, 116, '0');
    c.line(66, 100, 69, 116, '0', 2).line(66, 100, 60, 109, '0').line(18, 97, 21, 117, '0');
    c.fill(poly([[136, 66], [246, 60], [262, 90], [262, 114], [136, 114]]), '1').rect(136, 108, 122, 7, 'h');
    // the mouth hangs on four hands: low on the left, a wrinkled belly between them, and the right post has given up
    const cloth: readonly (readonly [x: number, under: number, over: number])[] = [[128, 74, 58], [140, 70, 50], [147, 68, 47], [154, 60, 44], [165, 58, 43], [174, 60, 46], [181, 68, 52], [187, 74, 60], [193, 73, 63], [199, 75, 62], [204, 71, 56], [207, 63, 48], [213, 55, 41], [224, 53, 38], [235, 55, 41], [241, 63, 47], [246, 72, 56], [252, 82, 66]];
    const edge = (x: number, k: 1 | 2): number => {
      const i = Math.max(1, cloth.findIndex(([at]) => at >= x));
      const [a, b] = [cloth[i - 1], cloth[i]];
      return Math.round(a[k] + ((b[k] - a[k]) * (x - a[0])) / (b[0] - a[0]));
    };
    const post = join(capsule(251, 72, 7, 264, 92, 8), capsule(264, 92, 8, 262, 108, 7), oval(263, 111, 14, 5));
    cutout(f, post, host.dark, '0');
    f.fill(both(post, poly([[258, 70], [266, 80], [252, 88], [246, 80]])), host.main).fill(both(post, poly([[276, 95], [276, 103], [250, 103], [250, 98]])), host.main);
    f.line(256, 93, 264, 90, '0').line(264, 90, 270, 94, '0').rect(254, 109, 18, 1, '0');
    cutout(f, join(capsule(135, 68, 7.6, 134, 106, 8), oval(134, 111, 13, 5)), host.dark, '0');
    f.rect(127, 76, 15, 9, host.main).rect(127, 94, 15, 8, host.main).rect(126, 109, 17, 1, '0');
    for (let x = 129; x < 252; x++) f.rect(x, edge(x, 2) - 1, 1, edge(x, 1) - edge(x, 2) + 2, '0').rect(x, edge(x, 2), 1, edge(x, 1) - edge(x, 2), host.dark);
    for (const [from, to] of [[143, 152], [169, 178], [208, 217], [232, 241]] as const) for (let x = from; x < to; x++) f.rect(x, edge(x, 2), 1, edge(x, 1) - edge(x, 2), host.main).rect(x, edge(x, 2), 1, 1, host.light);
    // folds where it hangs
    for (const [x, up] of [[185, 6], [191, 8], [197, 9], [203, 7]] as const) f.rect(x, edge(x, 1) - up, 1, up, '0');
    // the man with the pump has all day
    c.fill(oval(309, 119, 34, 3), 'g');
    f.line(272, 116, 293, 116, '0', 2);
    f.rect(287, 116, 17, 3, '0').rect(292, 88, 7, 29, '0').rect(293, 89, 5, 27, '6').rect(293, 89, 2, 27, '7').rect(294, 80, 3, 9, '5').rect(288, 78, 15, 4, '0').rect(289, 79, 13, 2, 'b');
    cutout(f, join(
      capsule(321, 114, 4, 337, 115, 3.4), oval(340, 115, 3, 3.6), capsule(321, 107, 5, 310, 101, 4), capsule(310, 101, 3.8, 309, 114, 3.2), capsule(305, 117, 2, 311, 117, 2),
      capsule(323, 90, 7.4, 323, 104, 7.4), capsule(320, 87, 3.6, 308, 86, 2.8), capsule(308, 86, 2.8, 301, 80, 2.4),
      box(321, 78, 5, 6), oval(323, 73, 6.5, 7), poly([[316, 71], [318, 65], [328, 65], [330, 71]]), box(310, 69, 9, 2),
    ), '0', '3');
    f.rect(316, 95, 14, 3, 'y');
  }),
  people: [
    { who: 'manager', x: 164, footY: 115, pose: 'arms_up_cheer', expression: 'grim' },
    { who: 'rival', x: 224, footY: 110, pose: 'arms_up_cheer', expression: 'grim' },
  ],
};

/** the smallest one takes them both by the hand, in a shirt that is half and half */
const SMALL_ESCORT: TunnelPicture = {
  story: 'meet',
  label: '두 감독의 손을 잡고 계단을 오르는 꼬마',
  art: hostedArt((c, f, host) => {
    c.rect(0, 0, 360, 144, '1');
    // the opening
    c.rect(118, 14, 124, 48, '0').rect(122, 18, 116, 44, '1').rect(122, 42, 116, 4, '0').rect(122, 43, 116, 2, host.main).rect(122, 46, 116, 16, 'H').rect(122, 50, 116, 1, '8');
    crowd(c, 122, 31, 116, 11, host.crowd, 3, 60);
    for (const x of [132, 214]) lamps(c, x, 21, 4);
    // the steps, wider and deeper towards us, and one path of light down the middle
    let y = 60;
    for (const [tread, riser] of [[1, 3], [1, 4], [2, 4], [2, 5], [2, 6], [3, 6], [4, 7], [4, 8], [5, 9], [5, 10]] as const) {
      const w = Math.round(60 + (y - 60) * 1.12);
      const lit = Math.round(w * 0.56);
      c.rect(180 - w, y, w * 2, tread, '3').rect(180 - w, y + tread, w * 2, riser, '2').rect(180 - w, y + tread - 1, w * 2, 1, '6');
      c.rect(180 - lit, y, lit * 2, tread, '5').rect(180 - lit, y + tread, lit * 2, riser, '4').rect(180 - lit, y + tread - 1, lit * 2, 1, '7');
      y += tread + riser;
    }
    // walls in the colours of the house, and a rail
    for (const s of [-1, 1]) {
      const at = (x: number) => 180 + s * x;
      c.fill(poly([[at(180), 0], [at(62), 14], [at(62), 60], [at(154), 144], [at(180), 144]]), '1');
      c.fill(poly([[at(180), 34], [at(62), 30], [at(62), 38], [at(180), 58]]), host.dark).fill(poly([[at(180), 43], [at(62), 33], [at(62), 35], [at(180), 50]]), host.main);
      c.line(at(62), 48, at(180), 108, 'b', 2).line(at(62), 14, at(62), 62, '6');
      for (const [x, yy] of [[92, 63], [130, 82]] as const) c.rect(at(x), yy, 2, 6, '0');
    }
    // three shadows come down towards us, hand in hand
    const down = (x: number, a: number, b: number, lean: number) => poly([[x - a, 107], [x + a, 107], [x + b + lean, 146], [x - b + lean, 146]]);
    c.tint(join(down(151, 9, 14, -16), down(209, 9, 14, 16), down(180, 6, 9, 0), box(140, 121, 80, 4)), { 3: '1', 2: '1', 5: '2', 4: '1', 6: '3', 7: '4' });
    // the child
    for (const x of [175, 181]) f.rect(x - 1, 98, 6, 10, '0').rect(x, 98, 4, 4, 'x').rect(x, 101, 4, 4, '8').rect(x, 105, 4, 2, 'd');
    cutout(f, join(capsule(174, 87, 2, 163, 87, 1.8), capsule(186, 87, 2, 197, 87, 1.8)), 'x', '0');
    cutout(f, poly([[174, 84], [186, 84], [187, 96], [173, 96]]), 'P', '0');
    f.rect(180, 84, 7, 12, 'Q').rect(170, 85, 4, 5, 'P').rect(186, 85, 4, 5, 'Q').rect(173, 95, 14, 4, '0').rect(174, 95, 12, 3, '7');
    cutout(f, oval(180, 77, 7, 7), 'f', '0');
    f.rect(176, 71, 6, 1, 'b').rect(174, 73, 2, 2, 'b').rect(177, 82, 6, 2, 'x').rect(172, 77, 1, 3, 'x').rect(187, 77, 1, 3, 'x');
  }),
  people: [
    { who: 'manager', x: 151, footY: 107, facing: 'back', shadow: false },
    { who: 'rival', x: 209, footY: 107, facing: 'back', shadow: false },
  ],
};

/** a football close to us */
const BIG_BALL = ['....0000....', '..00887000..', '.0888880070.', '.0880088870.', '088000088880', '080000088870', '088000088770', '088888880070', '.0888880000.', '.0788877000.', '..00777700..', '....0000....'];

/** the lift is full: two managers and every ball of the club */
const LIFT_DOORS: TunnelPicture = {
  story: 'meet',
  label: '공 그물과 함께 승강기에서 내리는 두 감독',
  art: hostedArt((c, f, host) => {
    c.rect(0, 0, 360, 90, '1').rect(0, 20, 360, 2, '3');
    crowd(c, 0, 26, 360, 50, host.crowd, 13, 44);
    boards(c, 0, 80, 360, host.dark, 12);
    pitch(c, 92, 52, 'gh', 60);
    // the lift house
    c.rect(122, 0, 194, 108, '0').rect(124, 0, 190, 107, '4').rect(124, 0, 4, 107, '5').rect(124, 60, 190, 1, '3').rect(308, 0, 6, 107, '3');
    c.rect(140, 34, 158, 74, '0').rect(142, 36, 154, 72, '6').rect(145, 38, 148, 70, '1');
    // which floor: the hand has reached the lawn
    const dial = (r: number) => both(oval(219, 34, r, r - 1), box(200, 20, 40, 14));
    c.fill(dial(13), '0').fill(dial(12), 'b').fill(dial(10), '7').rect(206, 33, 26, 1, '0');
    for (const [x, y] of [[211, 31], [212, 27], [218, 25], [224, 27], [225, 31]] as const) c.rect(x, y, 2, 1, '3');
    c.line(218, 31, 213, 29, 'r', 2).rect(217, 31, 4, 3, '0');
    // inside: a lamp, a slack net on a hook, and the balls of the whole club
    c.rect(159, 38, 120, 70, '2').rect(159, 38, 120, 2, 'a');
    const net = poly([[214, 41], [225, 41], [240, 46], [256, 56], [268, 68], [277, 84], [277, 107], [161, 107], [161, 78], [170, 62], [184, 50], [199, 45]]);
    c.fill(net, '1');
    for (const [x, y, flip] of [[163, 95, 0], [175, 95, 1], [169, 85, 1], [181, 85, 0], [163, 75, 0], [175, 75, 1], [170, 65, 0], [252, 95, 0], [264, 95, 1], [258, 85, 0], [264, 75, 1], [224, 42, 0]] as const) c.art(x, y, BIG_BALL, { flip: flip === 1 });
    // the mesh stays clear of the two men
    for (let y = net.y0; y < net.y1; y++) for (let x = net.x0; x < net.x1; x++) if (net.has(x, y) && (x < 193 || x > 248) && ((x + y) % 18 === 0 || (x - y + 180) % 18 === 0)) c.px(x, y, 'b');
    for (let y = net.y0; y <= net.y1; y++) for (let x = net.x0; x <= net.x1; x++) if (net.has(x, y) && !(net.has(x - 1, y) && net.has(x + 1, y) && net.has(x, y - 1))) c.px(x, y, 'b');
    c.rect(215, 40, 9, 5, '0').rect(216, 40, 7, 4, 'b');
    // the doors, one for each club
    for (const [x, main, dark, edge] of [[145, 'P', 'p', 158], [281, 'Q', 'q', 279]] as const) c.rect(x, 38, 12, 70, dark).rect(x + 4, 38, 4, 70, main).rect(edge - 1, 38, 3, 70, '0').rect(edge, 38, 1, 70, '7');
    c.rect(142, 106, 154, 2, '7');
    // the button
    c.rect(299, 66, 8, 15, '0').rect(301, 68, 4, 4, 'a').rect(301, 75, 4, 4, '2');
    // its light on the grass
    c.fill(poly([[160, 108], [278, 108], [304, 144], [134, 144]]), 'H');
    for (const [x, y] of [[334, 105], [92, 107]] as const) { c.fill(oval(x + 6, y + 12, 8, 1.8), '0'); f.art(x, y, BIG_BALL); }
    f.rect(320, 109, 9, 1, '5').rect(315, 113, 12, 1, '5');
  }),
  people: [
    { who: 'manager', x: 207, footY: 107, shadow: false },
    { who: 'rival', x: 232, footY: 107, expression: 'grim', shadow: false },
  ],
};

/** cut open like a picture book: they stamp above, it snows dust below */
const UNDER_BOOTS: TunnelPicture = {
  story: 'meet',
  label: '관중석 아래에서 쏟아지는 먼지에 똑같이 머리를 감싼 두 감독',
  art: hostedArt((c, f, host) => {
    bands(c, 0, [['u', 22], ['v', 18], ['x', 20]]);
    c.rect(300, 58, 60, 7, '0').rect(300, 59, 60, 5, host.dark).rect(300, 65, 60, 79, 'H').rect(300, 65, 60, 12, 'G').rect(300, 90, 60, 2, '7').rect(300, 118, 60, 26, 'G');
    // the terrace, cut through
    lamps(c, 334, 30, 24);
    c.fill(poly([[0, 53], [162, 53], [162, 56], [316, 56], [316, 144], [0, 144]]), '4').rect(0, 53, 162, 2, '6').rect(162, 56, 154, 2, '6').rect(161, 53, 1, 3, '5');
    const vault = poly([[14, 118], [14, 82], [22, 70], [38, 64], [60, 61], [262, 61], [286, 66], [316, 68], [316, 118]]);
    cutout(c, vault, 'd', '0');
    c.fill(both(vault, oval(158, 84, 126, 52)), 'e').fill(both(vault, oval(158, 84, 88, 42)), 'c');
    for (let j = 0; j < 8; j++) for (let i = 0; i < 18; i++) if (scatter(i + j * 18, 51, 100) < 24) c.tint(box(24 + i * 16 + (j % 2) * 8, 66 + j * 6, 12, 3), { c: 'v', e: 'c' });
    c.fill(both(vault, poly([[306, 60], [316, 60], [316, 118], [306, 118]])), '4');
    c.rect(0, 117, 316, 27, '3').rect(0, 117, 316, 2, '5').fill(poly([[316, 119], [316, 144], [236, 144], [286, 119]]), '4');
    // those who stamp, all of them small enough to be seen whole
    for (let i = 0; i < 15; i++) {
      const x = 16 + i * 20 + (i > 7 ? 2 : 0);
      const foot = i > 7 ? 56 : 53;
      const up = i % 3;
      c.fill(oval(x, foot - 21, 4, 4), '0').rect(x - 1, foot - 18, 3, 3, '0').fill(capsule(x - 3, foot - 13, 2.4, x + 3.5, foot - 13, 2.4), '0').rect(x - 5, foot - 13, 10, 7, '0');
      for (const s of [-1, 1]) {
        // one boot in the air
        const h = (up === 1 && s > 0) || (up === 2 && s < 0) ? 4 : 0;
        const at = s < 0 ? x - 5 : x + 1;
        c.rect(at, foot - 7, 4, 7 - h, '0').rect(at - (s < 0 ? 1 : 0), foot - 2 - h, 5, 2, '0');
        if (h) c.rect(at, foot - 2, 1, 1, '8').rect(at + 3, foot - 2, 1, 1, '8');
      }
      if (i % 4 === 2) c.fill(capsule(x - 5, foot - 13, 1.4, x - 8, foot - 21, 1.4), '0').fill(capsule(x + 5, foot - 13, 1.4, x + 8, foot - 21, 1.4), '0').rect(x - 10, foot - 27, 21, 5, '0').rect(x - 9, foot - 26, 19, 3, host.main);
      else if (i % 2) c.rect(x - 3, foot - 17, 6, 2, host.main).rect(x + 1, foot - 15, 2, 6, host.main);
    }
    // one bulb, swinging
    c.line(154, 61, 158, 70, '0', 2).line(155, 61, 159, 70, '0').rect(155, 70, 7, 3, '0').fill(oval(159, 78, 5, 5), 'y').fill(oval(159, 78, 3.5, 3.5), 'a');
    // what comes down through the cracks
    for (const x of [116, 202]) {
      c.line(x - 14, 61, x - 11, 65, '0').line(x + 1, 61, x + 4, 64, '0').line(x + 15, 61, x + 13, 66, '0');
      for (const [dx, n, salt] of [[-23, 11, 41], [-12, 2, 42], [13, 2, 44], [23, 11, 45]] as const)
        for (let i = 0; i < n; i++) { const big = scatter(i, salt + 2, 3) ? 1 : 2; c.rect(x + dx - 4 + scatter(i, salt, 9), 66 + i * 4 + scatter(i, salt + 9, 4), big, big, scatter(i, salt + 5, 2) ? '6' : '7'); }
      for (const dx of [-24, 23]) f.fill(poly([[x + dx - 7, 118], [x + dx - 1, 114], [x + dx + 1, 114], [x + dx + 7, 118]]), '6').rect(x + dx - 1, 114, 2, 1, '7');
    }
  }, [['hero-pixel-twinkle-slow', (c) => c.line(166, 72, 169, 69, 'a').line(151, 83, 148, 86, 'a').line(168, 80, 172, 81, 'a').line(151, 75, 147, 73, 'a')]]),
  people: [
    { who: 'manager', x: 116, footY: 117, pose: 'hands_on_head_despair', expression: 'grim' },
    { who: 'rival', x: 202, footY: 117, pose: 'hands_on_head_despair', expression: 'grim' },
  ],
};

export const TUNNEL_MEET_PICTURES = {
  rain_curtain: RAIN_CURTAIN,
  shadow_handshake: SHADOW_HANDSHAKE,
  after_you: AFTER_YOU,
  mirror_ties: MIRROR_CHECK,
  goose_leads: GOOSE_LEADS,
  glass_aquarium: GLASS_AQUARIUM,
  sagging_tunnel: SAGGING_TUNNEL,
  small_escort: SMALL_ESCORT,
  lift_doors: LIFT_DOORS,
  under_boots: UNDER_BOOTS,
} as const satisfies Record<string, TunnelPicture>;
