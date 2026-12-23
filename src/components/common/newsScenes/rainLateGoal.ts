import { photographer } from '../pixelEventScenes/figures';
import { capsule, oval, PixelCanvas, poly } from '../pixelEventScenes/pixelCanvas';
import { scatter } from '../pixelEventScenes/sceneTypes';
import type { SceneLayer } from '../pixelEventScenes/sceneTypes';
import { atVenues, below, fanRow, grass, H, HALF, HOST_INKS, lamps, LOW, stairs, standOf, tufts, W } from './stage';
import type { Venue } from './stage';

/** Late winner in the rain: the whole team buries the scorer at the corner flag under the roof lights. */
const LEFT_BEAM = poly([[50, 20], [92, 20], [262, 118], [262, H], [96, H], [96, 118]]);
const RIGHT_BEAM = poly([[276, 20], [312, 20], [268, 118], [280, H], [120, H], [132, 118]]);

/** drops: brighter and longer inside the light of the lamps */
function streaks(c: PixelCanvas, count: number, salt: number, only: 'lit' | 'all'): void {
  for (let i = 0; i < count; i++) {
    const x = scatter(i, salt, W + 30);
    const y = scatter(i, salt + 1, H + 6) - 8;
    const lit = LEFT_BEAM.has(x, y + 4) || RIGHT_BEAM.has(x, y + 4);
    if (only === 'lit' && !lit) continue;
    const len = (lit ? 7 : 4) + scatter(i, salt + 2, 4);
    for (let k = 0; k < len; k++) c.px(x - Math.floor(k / 3), y + k, lit && i % 5 === 0 && k > 2 ? '6' : lit ? '5' : '4');
  }
}

function puddle(c: PixelCanvas, x: number, y: number, w: number): void {
  c.fill(oval(x + w / 2, y, w / 2, w > 50 ? 4 : 3), '2').fill(oval(x + w / 2 + 1, y, w / 2 - 3, w > 50 ? 2.6 : 1.8), '3');
  for (let i = 0; i < w / 6; i++) c.rect(x + 5 + scatter(i, x, w - 12), y - 2 + scatter(i, y, 4), 2 + scatter(i, 9, 5), 1, i % 3 ? '4' : '5');
}

function splash(c: PixelCanvas, x: number, y: number, ink = '5'): void {
  c.rect(x - 1, y, 3, 1, ink).px(x - 3, y - 1, ink).px(x + 3, y - 1, ink).px(x, y - 2, ink);
}

function paint(venue: Venue): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  const host = HOST_INKS[venue];
  // away from home the pile ends up in front of the corner our people got
  const stand = standOf(venue, [106, 270], 88);
  // roof of the end, the lamps along its edge, the stadium clock
  c.rect(0, 0, W, H, '0').rect(0, 0, W, 8, '1');
  for (let i = 0; i < 24; i++) c.rect(i * 17 - 8, 7 - scatter(i, 3, 4), 12 + scatter(i, 4, 12), 4, '1');
  c.fill(poly([[0, 15], [W, 9], [W, 18], [0, 24]]), '0').line(0, 14, W - 1, 8, '4').line(0, 15, W - 1, 9, '3').line(0, 23, W - 1, 17, '2');
  for (let x = 8; x < W; x += 18) c.line(x, 22 - Math.round(x / 60), x + 9, 16 - Math.round(x / 60), '2');
  c.rect(0, 25, W, 66, '1');
  const under = (dim: number) => (x: number) => {
    const d = Math.abs(x - 186) + dim;
    return d < 90 ? { O: 'o', '+': 'P', R: 'Q' } : d < 150 ? HALF : LOW;
  };
  stairs(c, stand, 25, 88, ['o', 'e', '6']);
  const theirs = ['still', 'head', 'still', 'call'] as const;
  fanRow(c, { u: 4, y: 23, step: 8, salt: 13, poses: ['fist', 'still', 'spread', 'fist'], lit: () => LOW, stand, theirs }, 1);
  fanRow(c, { u: 5, y: 31, step: 10, salt: 24, poses: ['fist', 'scarf', 'spread', 'fist', 'clap'], lit: under(100), stand, theirs }, 1);
  fanRow(c, { u: 7, y: 41, step: 15, salt: 35, poses: ['fist', 'spread', 'scarf', 'head', 'hold'], shout: true, lit: under(70), stand, theirs }, 1);
  fanRow(c, { u: 9, y: 55, step: 20, salt: 46, poses: ['spread', 'fist', 'hold', 'fist', 'scarf'], shout: true, lit: under(34), stand, theirs }, 1);
  // the lamps shine down through the rain
  c.tint(oval(71, 20, 44, 18), { 0: '1', 1: '2', 2: '3' }).tint(oval(71, 20, 26, 10), { 1: '2', 2: '3', 3: '4' });
  c.tint(oval(294, 16, 40, 17), { 0: '1', 1: '2', 2: '3' }).tint(oval(294, 16, 24, 10), { 1: '2', 2: '3', 3: '4' });
  const cone = (x: number, w: number, foot: number, r: number) => poly([[x, 24], [x + w, 24], [foot + r, 92], [foot - r, 92]]);
  for (const beam of [cone(56, 30, 158, 52), cone(280, 28, 214, 48)]) c.tint(beam, { 0: '1', 1: '2', 2: '3' });
  lamps(c, 53, 14, 7, 2, '0', '5', '6');
  lamps(c, 278, 11, 6, 2, '0', '5', '6');
  c.fill(oval(181, 14, 12, 12), '0').fill(oval(181, 14, 11, 11), '4').fill(oval(181, 14, 9.5, 9.5), '6').fill(oval(181.5, 14.5, 8.4, 8.4), 'e');
  for (const [x, y] of [[181, 6], [181, 21], [173, 14], [188, 14]]) c.rect(x, y, 1, 2, '0');
  c.line(181, 14, 178, 7, '0', 1).line(180, 14, 177, 7, '0').line(181, 14, 184, 17, '0').rect(180, 13, 2, 2, '0');

  // boards
  c.rect(0, 88, W, 15, '0').rect(0, 89, W, 12, '2').rect(0, 89, W, 1, '5').rect(0, 90, W, 1, '3').rect(0, 100, W, 1, '1');
  for (let k = 0; k * 52 < W; k++) {
    const x = k * 52 + 5;
    c.rect(x - 5, 89, 1, 12, '0');
    if (k % 2 === 0) c.rect(x, 92, 41, 7, host.base).rect(x, 95, 41, 1, host.trim).rect(x, 98, 41, 1, host.shade);
    else c.rect(x + 2, 92, 7, 7, '3').rect(x + 4, 94, 3, 3, '5').rect(x + 13, 93, 24, 2, '3').rect(x + 13, 96, 15, 2, '3');
  }

  // sodden ground
  grass(c, 103, 214, 70, 44, 'g', 'G');
  c.tint(below(103), { G: 'g', g: 'f' });
  c.tint(LEFT_BEAM, { f: 'g', g: 'G' }).tint(oval(188, 128, 96, 13), { f: 'g', g: 'G', G: 'y' });
  tufts(c, 210, 53, 103, { f: 'g', g: 'G', G: 'g', y: 'G' });
  // touchline and goal line meet at the flag
  c.rect(0, 110, 262, 2, '5').line(262, 111, 352, H - 1, '5', 2).rect(0, 112, 262, 1, 'f');
  c.line(232, 112, 240, 117, '5').line(240, 117, 254, 121, '5').line(254, 121, 272, 122, '5');
  for (const [x, y, w] of [[8, 133, 62], [84, 139, 70], [28, 118, 36], [146, 139, 86], [286, 113, 52], [120, 116, 30]]) puddle(c, x, y, w);
  // the lamps lie broken up in the water at their feet
  for (let i = 0; i < 34; i++) {
    const x = 150 + scatter(i, 15, 76);
    const y = 135 + scatter(i, 14, 9);
    if (c.at(x, y) === '2' || c.at(x, y) === '3') c.rect(x, y, 3 + scatter(i, 16, 6), 1, i % 5 === 0 ? '6' : i % 3 ? '4' : '5');
  }
  for (let i = 0; i < 18; i++) c.rect(64 + scatter(i, 17, 12), 105 + i, 2 + scatter(i, 18, 6), 1, i % 3 ? '4' : '5');
  // where the pile stands and where the others came from
  c.fill(oval(186, 131, 44, 4), '0').fill(oval(112, 135, 18, 2.4), '0').fill(oval(48, 126, 13, 2), '0');
  // spray off the knees
  for (let i = 0; i < 40; i++) {
    const d = scatter(i, 21, 44);
    c.rect(100 - d, 133 - scatter(i, 22, 4 + Math.round(Math.sin((d / 44) * Math.PI) * 12)), 1 + (i % 3), 1, i % 3 ? '5' : '6');
  }
  for (let i = 0; i < 30; i++) splash(c, scatter(i, 31, W), 106 + scatter(i, 32, 36), i % 3 ? '4' : '5');
  // corner flag, bent by the wind
  c.fill(oval(263, 119, 7, 1.6), '0');
  c.line(262, 119, 265, 74, '0', 3).line(262, 118, 265, 74, '6').line(263, 118, 266, 74, '4');
  c.form(poly([[266, 73], [276, 75], [286, 72], [283, 78], [287, 85], [276, 86], [266, 83]]), [host.shade, host.base, host.light], { cut: '0' });
  c.fill(poly([[271, 77], [277, 78], [276, 82], [271, 81]]), host.trim);
  streaks(c, 210, 41, 'all');

  const near = new PixelCanvas(W, H);
  // photographer under his cape, on one knee by the line
  const cape = photographer(['0', '1', '3'], 'cap', ['0', '2', '4']);
  near.blit(cape, 304, 74, { flip: true });
  near.form(poly([[302, 134], [310, 110], [322, 103], [338, 103], [350, 110], [360, 132], [360, H], [298, H]]), ['0', '1', '3'], { rim: 1, core: 3, cut: '0' });
  near.line(330, 106, 327, H - 1, '0').line(314, 114, 309, H - 1, '0').line(345, 112, 350, H - 1, '0');
  for (let i = 0; i < 14; i++) near.rect(304 + scatter(i, 91, 50), 106 + scatter(i, 92, 34), 1, 2, i % 3 ? '3' : '5');
  near.form(capsule(300, 143, 5, 312, 137, 5), ['0', '1', '3'], { cut: '0' });
  for (let i = 0; i < 34; i++) {
    const x = scatter(i, 71, W + 20);
    const y = scatter(i, 72, H - 8);
    // nobody's face behind a drop
    if (x > 150 && x < 226 && y > 60 && y < 108) continue;
    for (let k = 0; k < 10; k++) near.px(x - Math.floor(k / 3), y + k, i % 4 ? '4' : '5');
  }
  const shimmer = (salt: number) => {
    const s = new PixelCanvas(W, H);
    streaks(s, 120, salt, 'lit');
    return s;
  };
  return [
    { plane: 'back', canvas: c },
    { plane: 'back', canvas: shimmer(51), motion: 'hero-pixel-twinkle' },
    { plane: 'back', canvas: shimmer(61), motion: 'hero-pixel-twinkle-delayed' },
    { plane: 'front', canvas: near },
  ];
}

const PALETTE = {
  0: '#070b14', 1: '#101a2b', 2: '#1b2b44', 3: '#304a68', 4: '#557896', 5: '#a5c3d2', 6: '#f4f6ea',
  e: '#f3dda4',
  f: '#0f302b', g: '#174539', G: '#23614a', y: '#38805d',
  n: '#6e4a42', o: '#bd8a6b', O: '#bd8a6b', H: '#070b14', h: '#1b2b44',
} as const;

export const RAIN_LATE_GOAL = atVenues(PALETTE, paint);
