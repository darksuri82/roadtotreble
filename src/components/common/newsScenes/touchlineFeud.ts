import { capsule, oval, PixelCanvas, poly } from '../pixelEventScenes/pixelCanvas';
import type { Material } from '../pixelEventScenes/pixelCanvas';
import { scatter } from '../pixelEventScenes/sceneTypes';
import type { SceneLayer } from '../pixelEventScenes/sceneTypes';
import { atVenues, below, DARK, fan, fanRow, grass, H, HALF, LOW, seat, stairs, standOf, tufts, W } from './stage';
import type { FanPose, Venue } from './stage';

/** Two managers at each other between the benches, the fourth official in the middle, everyone on his feet. */
const BIB: Material = ['n', 'd', '6'];
const HOME: Material = ['p', 'P', 'P'];
const AWAY: Material = ['q', 'Q', 'Q'];
const SEATED = 62;

interface Man {
  x: number;
  y: number;
  pose: FanPose;
  coat: Material;
  shout?: boolean;
}

/** one dugout: perspex shelter, a strip light under the visor, seats in the club colours */
function dugout(c: PixelCanvas, x: number, club: Material, trim: string, men: readonly Man[], light: -1 | 1): void {
  const w = 128;
  c.fill(poly([[x - 3, 104], [x - 3, 50], [x + 4, 42], [x + w - 4, 42], [x + w + 3, 50], [x + w + 3, 104]]), '0');
  c.fill(poly([[x, 104], [x, 52], [x + 6, 45], [x + w - 6, 45], [x + w, 52], [x + w, 104]]), '1');
  // sky and lamps caught in the back pane
  for (const [a, b] of [[14, 9], [27, 3], [72, 11], [88, 4], [108, 3]]) c.tint(poly([[x + a + 14, 52], [x + a + b + 14, 52], [x + a + b - 6, 96], [x + a - 6, 96]]), { 1: '2' });
  for (let k = 0; k < 6; k++) {
    const sx = x + 6 + k * 20;
    c.form(poly([[sx + 2, 60], [sx + 5, 57], [sx + 13, 57], [sx + 16, 60], [sx + 17, 100], [sx + 1, 100]]), club, { light, rim: 1, core: 3, cut: '0' });
    c.rect(sx + 5, 60, 8, 3, trim).rect(sx + 4, 70, 10, 1, club[0]).rect(sx + 4, 78, 10, 1, club[0]);
  }
  // the strip light, and what it does to the men underneath
  c.rect(x + 8, 48, w - 16, 3, '3').rect(x + 10, 49, w - 20, 2, '6').rect(x + 10, 51, w - 20, 1, '5');
  for (const { x: mx, y, pose, coat, shout } of men) {
    const f = fan(10, coat, pose, { light, shout, hair: scatter(mx, 3, 3) ? ['0', '1'] : ['n', 'd'] });
    seat(c, f, 10, x + mx, y, { O: 'd' });
  }
  // visor, front wall
  c.fill(poly([[x - 6, 47], [x + 3, 38], [x + w - 3, 38], [x + w + 6, 47], [x + w + 6, 49], [x - 6, 49]]), '0');
  c.fill(poly([[x - 4, 46], [x + 4, 39], [x + w - 4, 39], [x + w + 4, 46]]), '3').rect(x + 4, 39, w - 8, 1, '5').rect(x - 4, 46, w + 8, 1, '4');
  c.rect(x - 4, 94, w + 8, 13, '0').rect(x - 3, 95, w + 6, 10, '2').rect(x - 3, 95, w + 6, 1, '4').rect(x - 3, 98, w + 6, 3, club[1]).rect(x - 3, 100, w + 6, 1, trim).rect(x - 3, 104, w + 6, 1, '1');
  for (let k = 22; k < w; k += 28) c.rect(x + k, 95, 1, 10, '0');
  c.tint(poly([[x + 8, 101], [x + w - 8, 101], [x + w - 8, 105], [x + 8, 105]]), { 2: '3' });
}

function bottle(c: PixelCanvas, x: number, y: number): void {
  c.art(x, y, ['.55555.5.', '566665546', '544444445', '.00000.0.']);
}

function paint(venue: Venue): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  const stand = standOf(venue, [-W, 86], 44);
  c.rect(0, 0, W, H, '0').rect(0, 0, W, 44, '1');
  const under = (dim: number) => (x: number) => (Math.abs(x - 180) + dim < 74 ? { O: 'o', '+': 'P', R: 'Q' } : Math.abs(x - 180) + dim < 130 ? HALF : LOW);
  stairs(c, stand, 3, 44, ['n', 'd', '6']);
  fanRow(c, { u: 5, y: 3, step: 10, salt: 15, poses: ['still', 'still', 'fist', 'hold'], lit: () => LOW, stand }, -1);
  fanRow(c, { u: 6, y: 11, step: 13, salt: 26, poses: ['still', 'hold', 'call', 'still', 'point'], lit: under(60), stand }, -1);
  fanRow(c, { u: 8, y: 21, step: 17, salt: 37, poses: ['call', 'hold', 'still', 'point', 'fist'], shout: true, lit: under(30), stand }, -1);
  // phones held up to film it
  for (const [x, y] of [[24, 20], [72, 8], [118, 26], [148, 12], [196, 24], [226, 10], [262, 22], [316, 13], [344, 25]]) c.rect(x - 1, y - 1, 5, 7, '0').rect(x, y, 3, 5, '6').rect(x, y + 3, 3, 1, '4').rect(x - 1, y + 5, 5, 2, 'n').px(x + 1, y + 5, 'o');

  // way in between the benches: lit steps, padded walls
  c.rect(141, 36, 78, 70, '0').rect(143, 38, 74, 66, '2').rect(143, 38, 74, 2, '4');
  c.fill(poly([[156, 46], [204, 46], [204, 90], [156, 90]]), '3').fill(poly([[162, 50], [198, 50], [198, 88], [162, 88]]), '4').fill(poly([[168, 54], [192, 54], [192, 86], [168, 86]]), '5');
  c.rect(163, 47, 34, 2, '6').rect(163, 49, 34, 1, '5');
  c.tint(poly([[172, 60], [188, 60], [190, 86], [170, 86]]), { 5: '6' });
  for (const y of [60, 67, 74, 81]) c.rect(168, y, 24, 1, '4');
  c.rect(179, 54, 2, 34, '3').rect(181, 54, 1, 34, '6').rect(176, 70, 2, 4, '2').rect(183, 70, 2, 4, '2');
  for (const [y, a, t] of [[88, 164, '5'], [92, 159, '4'], [96, 154, '4'], [100, 149, '3']] as const) c.rect(a, y, 360 - a * 2, 4, t).rect(a, y, 360 - a * 2, 1, '6').rect(a, y + 3, 360 - a * 2, 1, '2');
  for (const s of [0, 1]) {
    const x = s ? 206 : 146;
    c.fill(poly(s ? [[204, 46], [217, 40], [217, 104], [204, 92]] : [[156, 46], [143, 40], [143, 104], [156, 92]]), '1').rect(x + 1, 58, 6, 1, '0').rect(x + 1, 72, 6, 1, '0').rect(x + 1, 86, 6, 1, '0');
  }

  dugout(c, 10, HOME, 'S', [
    { x: 14, y: SEATED + 4, pose: 'still', coat: DARK },
    { x: 34, y: SEATED, pose: 'head', coat: BIB },
    { x: 57, y: SEATED - 7, pose: 'point', coat: HOME, shout: true },
    { x: 80, y: SEATED + 2, pose: 'call', coat: BIB, shout: true },
    { x: 106, y: SEATED - 8, pose: 'spread', coat: DARK, shout: true },
  ], 1);
  dugout(c, 222, AWAY, 'T', [
    { x: 24, y: SEATED - 8, pose: 'fist', coat: DARK, shout: true },
    { x: 48, y: SEATED - 5, pose: 'spread', coat: AWAY, shout: true },
    { x: 72, y: SEATED + 3, pose: 'still', coat: BIB },
    { x: 93, y: SEATED, pose: 'head', coat: AWAY },
    { x: 114, y: SEATED + 4, pose: 'clap', coat: BIB },
  ], -1);

  // strip in front of the benches, then the lines each of them has to stay behind
  c.rect(0, 107, W, 2, '0');
  grass(c, 109, 180, 66, 48, 'g', 'G');
  c.tint(below(109), { G: 'g', g: 'f' });
  c.tint(oval(180, 128, 150, 20), { f: 'g', g: 'G' }).tint(oval(180, 131, 88, 11), { g: 'G', G: 'y' });
  tufts(c, 190, 54, 109, { f: 'g', g: 'G', G: 'g', y: 'G' });
  const dashes = (ax: number, ay: number, bx: number, by: number) => {
    const n = Math.round(Math.hypot(bx - ax, by - ay) / 9);
    for (let k = 0; k < n; k++) {
      const at = (t: number) => [Math.round(ax + ((bx - ax) * t) / n), Math.round(ay + ((by - ay) * t) / n)] as const;
      const [x0, y0] = at(k);
      const [x1, y1] = at(k + 0.55);
      c.line(x0, y0, x1, y1, '5', 2);
    }
  };
  dashes(4, 112, 0, 136);
  dashes(146, 112, 158, 136);
  dashes(214, 112, 202, 136);
  dashes(356, 112, 360, 136);
  dashes(0, 136, 158, 136);
  dashes(202, 136, 360, 136);
  c.rect(0, 141, W, 3, '6').rect(0, 140, W, 1, 'f');

  // the board of the fourth official stands where he left it
  c.fill(oval(200, 113, 12, 1.8), 'f');
  c.rect(189, 95, 21, 17, '0').rect(190, 96, 19, 14, '1').rect(190, 96, 19, 1, '3').rect(198, 91, 4, 4, '0').rect(199, 90, 2, 1, '4');
  for (const x of [192, 201]) c.frame(x, 98, 6, 5, '3').frame(x, 102, 6, 6, '3');

  // long shadows away from the lit steps
  for (const [x, lean] of [[130, -14], [180, 0], [230, 14]]) {
    c.tint(poly([[x - 9, 132], [x + 9, 132], [x + 13 + lean, 140], [x - 13 + lean, 140]]), { y: 'G', G: 'g', g: 'f' });
    c.fill(oval(x, 133, 13, 2.2), '0');
  }
  // a kicked bottle, a trail of water, sheets of a notebook
  bottle(c, 93, 127);
  for (let i = 0; i < 16; i++) c.rect(76 + scatter(i, 5, 17), 122 + scatter(i, 6, 10), 1 + (i % 2), 1, i % 3 ? '5' : '6');
  c.fill(poly([[258, 128], [270, 126], [273, 131], [260, 133]]), '6').rect(262, 129, 7, 1, '4').rect(263, 131, 5, 1, '4');
  c.fill(poly([[279, 121], [287, 122], [286, 126], [277, 125]]), '5').rect(280, 123, 4, 1, '3');

  // a television camera in the corner has it all
  const near = new PixelCanvas(W, H);
  near.form(poly([[0, 98], [24, 94], [40, 98], [40, 118], [0, 122]]), ['0', '1', '3'], { rim: 1, core: 4, cut: '0' });
  near.rect(40, 100, 9, 15, '0').rect(41, 101, 7, 13, '2').rect(41, 101, 7, 1, '4').rect(47, 102, 2, 11, '4');
  near.rect(8, 86, 14, 9, '0').rect(9, 87, 12, 7, '2').rect(9, 87, 12, 1, '4').rect(10, 89, 9, 4, '5').rect(12, 90, 2, 3, '0').rect(15, 90, 2, 3, '0');
  near.rect(30, 102, 5, 2, 'd').rect(6, 106, 16, 2, '3').rect(6, 110, 11, 1, '3');
  near.form(capsule(18, 122, 5, 8, 146, 9), ['0', '1', '3'], { cut: '0' }).form(capsule(24, 121, 4, 34, 146, 5), ['0', '1', '3'], { cut: '0' });
  near.rect(14, 119, 16, 5, '0').rect(15, 120, 14, 3, '2').rect(15, 120, 14, 1, '4').line(4, 116, -2, 126, '0', 3).line(4, 116, -2, 126, '3');
  return [
    { plane: 'back', canvas: c },
    { plane: 'front', canvas: near },
  ];
}

const PALETTE = {
  0: '#080c14', 1: '#131c2c', 2: '#223049', 3: '#3b4f6c', 4: '#6b86a3', 5: '#b4c7d4', 6: '#f6f6ec',
  d: '#dd8a3a',
  f: '#17382d', g: '#1f4c3a', G: '#2c6448', y: '#3f8059',
  n: '#6e4840', o: '#be8b6a', O: '#be8b6a', H: '#080c14', h: '#223049',
} as const;

export const TOUCHLINE_FEUD = atVenues(PALETTE, paint);
