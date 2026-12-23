import { join, oval, PixelCanvas, poly } from '../../common/pixelEventScenes/pixelCanvas';
import type { Point, Shape } from '../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../common/pixelEventScenes/sceneTypes';
import type { SceneArt, SceneLayer } from '../../common/pixelEventScenes/sceneTypes';
import { dither, H, scarf, speckle, W, within } from './chronicleKit';
import type { Ground } from './chronicleKit';

/**
 * A great night seen from the upper tier: four pylons, two sets of fans, and on the ledge the ticket and the scarf.
 * The hosts fill every stand but the near part of one end; a final is one end each, and its boards are grey.
 */
/** pitch coordinates (u along the touchline, v away from us) to the picture */
function at(u: number, v: number): Point {
  const s = 1 / (1 + 1.083 * v);
  return [180 + (u - 0.5) * 392 * s, 10 + 98 * s];
}
const quad = (u0: number, v0: number, u1: number, v1: number): Shape => poly([at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]);

function mark(c: PixelCanvas, u0: number, v0: number, u1: number, v1: number) {
  const [ax, ay] = at(u0, v0).map(Math.round);
  const [bx, by] = at(u1, v1).map(Math.round);
  c.line(ax, ay, bx, by, '5');
}

/** the stand behind one goal, wrapped round the corner: rows run along the goal line and climb outwards */
function end(c: PixelCanvas, s: -1 | 1, inks: readonly string[], far?: readonly string[]) {
  const x = (v: number) => (s < 0 ? v : W - 1 - v);
  c.fill(poly([[x(74), 57], [x(56), 20], [x(-4), 16], [x(-4), 118], [x(-14), 112]]), '1');
  for (let r = 0; r < 15; r++) {
    // near end of the row, far end of the row
    const [nx, ny] = [-24 - r * 13, 108 - r * 5];
    const [fx, fy] = [74 - r * 1.6, 57 - r * 2.5];
    const n = 46;
    for (let i = 0; i < n; i++) {
      const t = 1 - (1 - i / n) ** 1.5;
      const px = Math.round(x(nx + (fx - nx) * t));
      const py = Math.round(ny + (fy - ny) * t);
      const near = t < 0.55;
      // a way up between the hosts and the visitors
      if (far && t > 0.72 && t < 0.78) continue;
      const k = (far && t > 0.72 ? far : inks)[scatter(i, r * 3 + (s < 0 ? 5 : 77), inks.length)];
      c.rect(px, py - 1, near ? 3 : 2, near ? 3 : 2, k);
      if (near && scatter(i, r + 9, 3) === 0) c.px(px + 1, py - 2, 'n');
    }
  }
  // flags and scarves held up, a line of smoke
  const flags = far ? [[6, 57], [19, 64], [7, 70], [31, 72], [19, 77]] : Array.from({ length: 7 }, (_, i) => [6 + scatter(i, s + 21, 48), 40 + scatter(i, s + 22, 34)]);
  for (const [v, py] of flags) {
    const px = Math.round(x(v));
    c.rect(px - 4, py - 3, 9, 4, inks[1]).rect(px - 4, py - 2, 9, 1, inks[2]).rect(px - s * 5, py - 4, 1, 9, '4');
  }
}

/** seen from this far a player is five dots, with a faint shadow for each pylon */
function player(c: PixelCanvas, u: number, v: number, shirt: string, shorts: string, run: number) {
  const [x, y] = at(u, v).map(Math.round);
  const big = v < 0.55;
  c.rect(x - 4, y, 4, 1, 'g').rect(x + 2, y, 4, 1, 'g');
  if (big) c.rect(x, y - 9, 2, 2, 'n').px(x, y - 9, '0').px(x + 1, y - 9, '0').rect(x - 1, y - 7, 4, 3, shirt).rect(x - 1, y - 4, 4, 1, shorts).rect(x - 1 - (run > 0 ? 1 : 0), y - 3, 1, 3, 'n').rect(x + 2 + (run < 0 ? 1 : 0), y - 3, 1, 3, 'n');
  else c.px(x, y - 6, '0').rect(x - 1, y - 5, 3, 3, shirt).rect(x - 1, y - 2, 3, 1, shorts).px(x - 1, y - 1, 'n').px(x + 1, y - 1, 'n');
}

function pylon(c: PixelCanvas, x: number, y: number, foot: number) {
  c.rect(x - 1, y + 10, 3, foot - y - 10, '2').rect(x - 1, y + 10, 1, foot - y - 10, '4');
  for (let k = y + 14; k < foot - 3; k += 6) c.line(x - 1, k + 3, x + 1, k, '4');
  c.rect(x - 14, y, 29, 11, '0').rect(x - 14, y, 29, 1, '3');
  for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) c.rect(x - 13 + i * 6, y + 1 + j * 5, 4, 4, '5').rect(x - 12 + i * 6, y + 1 + j * 5, 2, 3, '6');
}

function paint(ground: Ground): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  c.rect(0, 0, W, H, '0').rect(0, 16, W, 20, '1');
  for (let i = 0; i < 26; i++) c.rect(scatter(i, 3, W) - 14, 14 - scatter(i, 4, 6), 16 + scatter(i, 5, 30), 4, '1');
  for (const [x, y, w] of [[108, 8, 58], [140, 11, 80], [196, 5, 44], [86, 14, 40]] as const) c.rect(x, y, w, 2, '1').rect(x + 6, y + 2, w - 16, 1, '2');
  // light hanging in the damp air round every pylon
  for (const x of [46, 313]) c.tint(oval(x, 8, 62, 30), { 0: '1', 1: '2' }).tint(oval(x, 8, 40, 20), { 1: '2', 2: '3' }).tint(dither(oval(x, 8, 26, 14), 9), { 3: '4' });

  // far stand: two tiers and a roof
  c.fill(poly([[50, 22], [310, 22], [292, 57], [68, 57]]), '1');
  for (let r = 0; r < 10; r++) {
    const y = 27 + r * 3 + (r > 4 ? 2 : 0);
    const half = 128 - r * 1.6;
    for (let x = Math.round(180 - half); x < 180 + half; x += 3) {
      const k = scatter(x, r + 31, 12);
      // a final leaves a way up between the two halves
      if (ground === 'neutral' && Math.abs(x - 180) < 4) continue;
      const mine = ground === 'neutral' ? x < 180 : ground === 'home';
      c.rect(x + (r % 2), y, 2, 2, k < 4 ? (mine ? 'p' : 'q') : k < 6 ? (mine ? 'P' : 'Q') : k < 8 ? '3' : k === 8 ? 'n' : '2');
    }
  }
  c.rect(56, 41, 248, 3, '0').rect(58, 42, 244, 1, '4');
  for (let x = 70; x < 296; x += 22) c.rect(x, 42, 12, 1, '6');
  c.fill(poly([[46, 15], [314, 15], [310, 25], [50, 25]]), '0').line(46, 14, 314, 14, '3').line(50, 25, 310, 25, '4');
  for (let x = 58; x < 306; x += 13) c.line(x, 24, x + 6, 16, '2').line(x + 6, 16, x + 12, 24, '2').rect(x + 4, 24, 5, 1, '6');
  for (const x of [96, 152, 208, 264]) c.rect(x, 26, 1, 16, '0');

  const ours = ['p', 'P', 'S', 'p', '2', 'P', 'p', '3'];
  const theirs = ['q', 'Q', 'T', 'q', '2', 'Q', 'q', '3'];
  end(c, -1, ours, ground === 'away' ? theirs : undefined);
  end(c, 1, theirs, ground === 'home' ? ours : undefined);

  // pitch
  const grass = quad(0, 0, 1, 1);
  c.fill(quad(-0.05, -0.1, 1.05, 1.06), 'g');
  c.fill(grass, 'G');
  for (let k = 0; k < 12; k += 2) c.fill(quad(k / 12, 0, (k + 1) / 12, 1), 'i');
  // each pylon burns its corner a little brighter
  c.tint(within(oval(110, 76, 92, 26), grass), { G: 'i', i: 'I' }).tint(within(oval(250, 76, 92, 26), grass), { G: 'i', i: 'I' });
  c.tint(within(oval(180, 74, 60, 20), grass), { I: 'i', i: 'G' });
  speckle(c, [0, 58, W, 52], 190, 41, { G: 'i', i: 'G', I: 'i' }, 4);
  // boards round it
  for (let k = 0; k < 24; k++) {
    const [ax, ay] = at(k / 24, 1.05).map(Math.round);
    c.rect(ax, ay - 3, 9, 3, k % 3 ? { home: 'p', away: 'q', neutral: '3' }[ground] : '6');
  }
  // markings
  mark(c, 0, 0, 1, 0);
  mark(c, 0, 1, 1, 1);
  mark(c, 0, 0, 0, 1);
  mark(c, 1, 0, 1, 1);
  mark(c, 0.5, 0, 0.5, 1);
  for (const [a, b] of [[0, 0.16], [1, 0.84]] as const) {
    mark(c, b, 0.2, b, 0.8);
    mark(c, a, 0.2, b, 0.2);
    mark(c, a, 0.8, b, 0.8);
    const m = a + (b - a) * 0.36;
    mark(c, m, 0.36, m, 0.64);
    mark(c, a, 0.36, m, 0.36);
    mark(c, a, 0.64, m, 0.64);
  }
  for (let k = 0; k < 90; k++) {
    const t = (k / 90) * 6.2832;
    const [x, y] = at(0.5 + Math.cos(t) * 0.09, 0.45 + Math.sin(t) * 0.135).map(Math.round);
    c.px(x, y, '5');
  }
  // goals with their nets
  for (const [u, s] of [[0, -1], [1, 1]] as const) {
    const [ax, ay] = at(u, 0.42).map(Math.round);
    const [bx, by] = at(u, 0.58).map(Math.round);
    c.fill(poly([[ax, ay - 9], [bx, by - 8], [bx + s * 7, by - 2], [ax + s * 8, ay - 2]]), '3').line(ax, ay - 9, bx, by - 8, '6').rect(ax, ay - 9, 1, 10, '6').rect(bx, by - 8, 1, 9, '6').line(ax + s * 8, ay - 1, bx + s * 7, by - 1, '4').line(ax, ay - 9, ax + s * 8, ay - 1, '4').line(bx, by - 8, bx + s * 7, by - 1, '4');
  }
  // the attack goes to the right, everyone else is coming with it
  for (const [u, v, run] of [[0.06, 0.5, 0], [0.38, 0.22, 1], [0.35, 0.44, 0], [0.37, 0.62, 0], [0.42, 0.86, 1], [0.55, 0.36, 1], [0.58, 0.6, 1], [0.7, 0.2, 1], [0.74, 0.88, 1], [0.8, 0.52, 1], [0.86, 0.3, 1]] as const) player(c, u, v, 'u', 'U', run);
  for (const [u, v, run] of [[0.965, 0.47, 0], [0.85, 0.42, -1], [0.84, 0.58, -1], [0.82, 0.78, 0], [0.78, 0.22, -1], [0.72, 0.44, -1], [0.7, 0.64, 0], [0.63, 0.82, 0], [0.62, 0.3, -1], [0.5, 0.52, 1], [0.44, 0.4, 0]] as const) player(c, u, v, 'v', 'V', run);
  const [bx, by] = at(0.885, 0.26).map(Math.round);
  c.rect(bx, by - 14, 2, 2, '6').rect(bx, by, 2, 1, 'g');

  pylon(c, 40, 2, 34);
  pylon(c, 319, 2, 34);

  const f = new PixelCanvas(W, H);
  // the row in front: heads and shoulders cut by the frame
  const coats = [['1', '2', '4'], ['p', 'P', 'P'], ['0', '1', '3'], ['2', '3', '4']] as const;
  for (const [x, y, k, hat] of [[-2, 100, 0, 1], [26, 106, 1, 0], [54, 103, 2, 2], [82, 109, 3, 0], [286, 108, 0, 0], [312, 102, 2, 1], [342, 106, 1, 2]] as const) {
    f.form(poly([[x - 17, 144], [x - 14, y + 23], [x - 6, y + 18], [x + 7, y + 18], [x + 15, y + 23], [x + 18, 144]]), coats[k], { cut: '0', rim: 1, core: 4, light: x < 180 ? 1 : -1 });
    f.form(join(oval(x + 0.5, y + 9, 7.6, 9), oval(x - 7, y + 10, 1.6, 2.6), oval(x + 8, y + 10, 1.6, 2.6)), ['0', '0', '3'], { cut: '0', rim: 1, core: 0, light: x < 180 ? 1 : -1 }).rect(x - 4, y + 16, 9, 3, 'n');
    if (hat === 1) f.form(join(poly([[x - 8, y + 8], [x - 7, y + 1], [x - 2, y - 2], [x + 3, y - 2], [x + 8, y + 1], [x + 9, y + 8]]), oval(x + 0.5, y - 3, 3, 3)), ['p', 'P', 'P'], { cut: '0', rim: 1, core: 3 }).rect(x - 8, y + 6, 17, 3, 'S').rect(x - 8, y + 9, 17, 1, '0');
    if (hat === 2) f.form(poly([[x - 8, y + 7], [x - 6, y + 1], [x + 7, y + 1], [x + 9, y + 7]]), ['1', '3', '4'], { cut: '0', rim: 1, core: 2 }).rect(x - 9, y + 7, 19, 2, '0');
    if (k !== 1) f.rect(x - 7, y + 18, 15, 4, 'P').rect(x - 3, y + 18, 3, 4, 'S').rect(x + 4, y + 18, 3, 4, 'S').rect(x - 7, y + 22, 15, 1, '0');
  }
  // our ledge: wet concrete under the lamps
  f.fill(poly([[96, 118], [274, 118], [290, 137], [80, 137]]), '3').rect(96, 118, 178, 1, '5').rect(80, 137, 210, 7, '2').rect(80, 137, 210, 1, '4').line(95, 118, 79, 137, '0').line(275, 118, 291, 137, '0').rect(96, 117, 178, 1, '0');
  speckle(f, [84, 119, 200, 18], 90, 61, { 3: '2' }, 6);
  speckle(f, [84, 119, 200, 18], 50, 64, { 3: '4' }, 5);
  // scarf folded once, one end over the edge
  f.fill(poly([[100, 131], [190, 133], [190, 137], [96, 137]]), '1');
  scarf(f, [[106, 121], [150, 126], [178, 124]], 5.4, ['p', 'P', 'P'], ['S', 'S'], 2);
  scarf(f, [[180, 126], [150, 131], [116, 129], [104, 136], [98, 152]], 5.6, ['p', 'P', 'P'], ['S', 'S'], 5);
  // the ticket, its stub torn off, both colours printed on it
  const t = (dx: number, dy: number): Point => [196 + dx + dy * 0.18, 119 + dy - dx * 0.055];
  f.fill(poly([t(-1, 3), t(66, 3), t(67, 21), t(0, 21)]), '1');
  f.fill(poly([t(-1, -1), t(64, -1), t(64, 19), t(-1, 19)]), '0');
  const card = poly([t(0, 0), t(63, 0), t(63, 18), t(0, 18)]);
  f.fill(card, 'y').tint(within(poly([t(0, 15), t(63, 15), t(63, 18), t(0, 18)]), card), { y: 'Y' });
  f.fill(poly([t(3, 3), t(20, 3), t(20, 13), t(3, 13)]), 'P').fill(poly([t(20, 3), t(37, 3), t(37, 13), t(20, 13)]), 'Q');
  const spot = t(20, 8);
  f.fill(oval(Math.round(spot[0]) + 0.5, Math.round(spot[1]) + 0.5, 3.6, 3.6), '6').rect(Math.round(spot[0]), Math.round(spot[1]) - 1, 2, 2, '0');
  for (const [dy, len] of [[4, 14], [7, 10], [10, 14]] as const) f.fill(poly([t(40, dy), t(40 + len - 2, dy), t(40 + len - 2, dy + 1.1), t(40, dy + 1.1)]), 'Y');
  for (let k = 1; k < 18; k += 3) f.fill(poly([t(53.5, k), t(54.6, k), t(54.6, k + 1.6), t(53.5, k + 1.6)]), '0');
  for (let k = 0; k < 6; k++) f.fill(poly([t(56.5, 2.5 + k * 2.2), t(61.5, 2.5 + k * 2.2), t(61.5, 3.6 + k * 2.2), t(56.5, 3.6 + k * 2.2)]), k % 2 ? 'Y' : '0');
  for (let k = 0; k < 5; k++) f.fill(oval(Math.round(t(64, 1 + k * 4)[0]) + 0.5, Math.round(t(64, 1 + k * 4)[1]) + 0.5, 1.3, 1.3), '3');
  // hot drink on the corner of the ledge
  f.fill(oval(270, 134, 9, 2), '1').form(poly([[262, 119], [274, 119], [272, 134], [264, 134]]), ['5', '6', '6'], { cut: '0', rim: 1, core: 3 }).fill(oval(268, 119, 6.4, 2), '0').fill(oval(268, 119, 5, 1.2), 'n').rect(263, 124, 11, 4, 'P').rect(271, 124, 2, 4, 'p');

  const steam = new PixelCanvas(W, H);
  for (const [x, y] of [[267, 115], [266, 113], [267, 111], [269, 109], [269, 107], [268, 105], [271, 114], [272, 112], [271, 110]] as const) steam.rect(x, y, 1, 2, '4');
  const flash = new PixelCanvas(W, H);
  for (let i = 0; i < 16; i++) {
    const x = 62 + scatter(i, 81, 236);
    const y = 27 + scatter(i, 82, 27);
    flash.rect(x - 1, y, 3, 1, '5').rect(x, y - 1, 1, 3, '5').px(x, y, '6');
  }
  // drizzle caught in the beams
  const rain = new PixelCanvas(W, H);
  for (let i = 0; i < 70; i++) {
    const x = scatter(i, 91, 130) + (i % 2 ? 230 : 0);
    const y = scatter(i, 92, 60);
    rain.px(x, y, '5').px(x, y + 1, '5').px(x - 1, y + 2, '4');
  }
  return [
    { plane: 'back', canvas: c },
    { plane: 'back', canvas: flash, motion: 'hero-pixel-twinkle' },
    { plane: 'back', canvas: rain, motion: 'hero-pixel-twinkle-delayed' },
    { plane: 'front', canvas: f },
    { plane: 'front', canvas: steam, motion: 'hero-pixel-twinkle-slow' },
  ];
}

const DAMP_NIGHT = {
  0: '#070b17', 1: '#101a33', 2: '#1e2c50', 3: '#384a78', 4: '#6680b3', 5: '#bcd3f0', 6: '#fbfdff',
  g: '#0e3d33', G: '#17634a', i: '#23805a', I: '#3b9d69', y: '#f4dfae', Y: '#b48f5c', n: '#b57d5c',
};

export const CLASSIC: SceneArt = { palette: DAMP_NIGHT, paint: () => paint('home') };
export const CLASSIC_AWAY: SceneArt = { palette: DAMP_NIGHT, paint: () => paint('away') };
export const CLASSIC_NEUTRAL: SceneArt = { palette: DAMP_NIGHT, paint: () => paint('neutral') };
