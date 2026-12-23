import { oval, PixelCanvas, poly } from '../pixelEventScenes/pixelCanvas';
import { scatter } from '../pixelEventScenes/sceneTypes';
import type { SceneLayer } from '../pixelEventScenes/sceneTypes';
import { atVenues, BALL_BIG, below, fanRow, grass, H, HALF, HOST_INKS, lamps, LOW, net, only, stairs, standOf, tufts, W } from './stage';
import type { Venue } from './stage';

/** The old pupil shoots at our goal and one of the men he used to train with gets in the way. */
const BEAM = poly([[318, 26], [344, 26], [300, 104], [330, H], [40, H], [84, 104]]);

/** post foot near and far, the goal faces right */
const NEAR = { x: 104, foot: 126, top: 44 };
const FAR = { x: 34, foot: 111, top: 51 };

function paint(venue: Venue, ball: readonly [number, number], from: readonly [number, number], low: boolean): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  const host = HOST_INKS[venue];
  const stand = standOf(venue, [-W, 138], 91);
  c.rect(0, 0, W, H, '0').rect(0, 0, W, 10, '1').rect(0, 10, W, 1, '3').rect(0, 11, W, 2, '0');
  for (let x = -4; x < W; x += 22) c.line(x, 1, x + 11, 9, '2').line(x + 11, 9, x + 22, 1, '2');
  c.rect(0, 13, W, 80, '1');
  const under = (dim: number) => (x: number) => {
    const d = Math.abs(x - 210) + dim;
    return d < 80 ? { O: 'o', '+': 'P', R: 'Q' } : d < 150 ? HALF : LOW;
  };
  stairs(c, stand, 13, 91, ['4', '5', '6']);
  const theirs = ['head', 'still', 'call', 'still', 'head'] as const;
  fanRow(c, { u: 4, y: 13, step: 8, salt: 16, poses: ['still', 'fist', 'still'], lit: () => LOW, stand, theirs }, 1);
  fanRow(c, { u: 5, y: 20, step: 10, salt: 27, poses: ['still', 'head', 'fist', 'spread'], lit: under(110), stand, theirs }, 1);
  fanRow(c, { u: 6, y: 29, step: 13, salt: 38, poses: ['head', 'fist', 'still', 'call', 'spread'], lit: under(70), stand, theirs }, 1);
  fanRow(c, { u: 8, y: 41, step: 17, salt: 49, poses: ['fist', 'head', 'spread', 'clap', 'fist'], shout: true, lit: under(40), stand, theirs }, 1);
  fanRow(c, { u: 10, y: 57, step: 22, salt: 60, poses: ['fist', 'spread', 'head', 'fist', 'call'], shout: true, lit: under(10), stand, theirs }, 1);
  // roof lamps on the right, their light comes down across the box
  c.tint(oval(331, 18, 40, 20), { 0: '1', 1: '2', 2: '3' }).tint(oval(331, 18, 24, 11), { 1: '2', 2: '3', 3: '4' });
  c.rect(321, 8, 2, 6, '3').rect(339, 8, 2, 6, '3');
  lamps(c, 315, 13, 6, 2, '0', '5', '6');

  c.rect(0, 91, W, 14, '0').rect(0, 92, W, 11, '2').rect(0, 92, W, 1, '5').rect(0, 93, W, 1, '3');
  for (let k = 0; k * 56 < W; k++) {
    const x = k * 56 + 6;
    c.rect(x - 6, 92, 1, 11, '0');
    if (k % 2) c.rect(x, 95, 44, 6, host.base).rect(x, 97, 44, 2, host.trim).rect(x, 100, 44, 1, host.shade);
    else c.fill(oval(x + 6, 98, 3, 3), '4').rect(x + 13, 95, 26, 2, '4').rect(x + 13, 98, 17, 2, '3');
  }

  grass(c, 105, 20, 82, 54, 'g', 'G');
  c.tint(below(105), { G: 'g', g: 'f' });
  c.tint(only(BEAM, (_, y) => y > 104), { f: 'g', g: 'G' }).tint(oval(182, 131, 92, 13), { g: 'G', G: 'y' });
  // the goalmouth is worn down to the soil
  for (const [x, y, rx, ry] of [[112, 128, 34, 7], [142, 133, 24, 5], [86, 121, 18, 4]]) c.fill(only(oval(x, y, rx, ry), (px, py) => scatter(px >> 1, py, 5) > 0), 'M');
  for (let i = 0; i < 46; i++) {
    const x = 78 + scatter(i, 71, 88);
    const y = 118 + scatter(i, 72, 20);
    c.rect(x, y, 2 + scatter(i, 73, 3), 1, c.at(x, y) === 'M' ? (i % 2 ? 'm' : 'f') : 'M');
  }
  tufts(c, 190, 55, 105, { f: 'g', g: 'G', G: 'g', y: 'G' });
  // goal line through both posts, six yard line
  c.line(0, 104, 204, H - 1, '5', 2).line(150, 135, 296, 121, '5').line(222, 105, 296, 121, '5');

  // goal: back stays, the net between them, then the frame
  const back = { nx: 70, ny: 118, fx: 10, fy: 105 };
  const roof = poly([[FAR.x, FAR.top], [NEAR.x, NEAR.top], [back.nx, NEAR.top + 20], [back.fx, FAR.top + 17]]);
  const rear = poly([[back.fx, FAR.top + 17], [back.nx, NEAR.top + 20], [back.nx, back.ny], [back.fx, back.fy]]);
  const side = poly([[NEAR.x, NEAR.top], [NEAR.x, NEAR.foot], [back.nx, back.ny], [back.nx, NEAR.top + 20]]);
  net(c, rear, 8, '3', 1);
  net(c, roof, 8, '4', 1);
  net(c, side, 7, '4', 1);
  c.line(back.fx, FAR.top + 17, back.nx, NEAR.top + 20, '4').line(back.nx, NEAR.top + 20, back.nx, back.ny, '4').line(back.fx, FAR.top + 17, back.fx, back.fy, '3');
  c.line(NEAR.x, NEAR.top, back.nx, NEAR.top + 20, '5').line(FAR.x, FAR.top, back.fx, FAR.top + 17, '4');
  c.line(back.nx, back.ny, NEAR.x, NEAR.foot, '3').line(back.fx, back.fy, back.nx, back.ny, '3');
  c.rect(FAR.x - 2, FAR.top - 1, 5, FAR.foot - FAR.top + 1, '0').rect(FAR.x - 1, FAR.top, 3, FAR.foot - FAR.top, '5');
  c.line(FAR.x - 1, FAR.top - 2, NEAR.x, NEAR.top - 2, '0', 6).line(FAR.x, FAR.top - 1, NEAR.x, NEAR.top - 1, '6', 3).line(FAR.x, FAR.top + 2, NEAR.x, NEAR.top + 2, '4');
  c.rect(NEAR.x - 2, NEAR.top - 2, 7, NEAR.foot - NEAR.top + 3, '0').rect(NEAR.x - 1, NEAR.top - 1, 5, NEAR.foot - NEAR.top + 1, '6').rect(NEAR.x - 1, NEAR.top, 1, NEAR.foot - NEAR.top, '4');
  c.fill(oval(NEAR.x + 1, NEAR.foot + 1, 7, 1.8), '0');

  // shadows run away from the lamps
  c.tint(poly([[250, 133], [274, 133], [226, H], [186, H]]), { y: 'G', G: 'g', g: 'f' }).fill(oval(262, 134, 15, 2.4), '0').fill(oval(338, 125, 13, 2), '0');
  c.tint(oval(low ? 168 : 152, 135, 30, 4), { y: 'g', G: 'f', g: 'f', M: '1', m: 'M' }).fill(oval(low ? 168 : 152, 135, low ? 18 : 20, 2.2), low ? '0' : 'f');
  // turf out of the ground where he hit it
  for (let i = 0; i < 26; i++) c.rect(230 + scatter(i, 81, 34) - scatter(i, 82, 14), 114 + scatter(i, 83, 19), 1 + (i % 3 ? 1 : 0), 1, i % 3 === 0 ? 'M' : i % 3 === 1 ? 'y' : 'G');
  c.fill(oval(242, 135, 7, 1.6), 'M');

  // the flight of the shot, and where it ends
  const f = new PixelCanvas(W, H);
  const [bx, by] = ball;
  const [sx, sy] = from;
  for (let k = 0; k < 9; k++) {
    const t = k / 9;
    const x = Math.round(sx + (bx + 7 - sx) * t);
    const y = Math.round(sy + (by - sy) * t);
    const w = 4 + Math.round(t * 5);
    f.rect(x - w, y, w, 1, k > 5 ? '6' : k > 2 ? '5' : '4');
    if (k > 3) f.rect(x - w + 2, y - 2, w - 2, 1, '5').rect(x - w + 2, y + 2, w - 2, 1, '4');
  }
  for (const [dx, dy, ex, ey] of [[0, -8, -1, -14], [6, -7, 11, -13], [1, 8, 2, 14], [7, 6, 13, 11]]) f.line(bx + dx, by + dy, bx + ex, by + ey, '6');
  f.fill(oval(bx, by, 5.2, 5.2), '0').art(bx - 4, by - 4, BALL_BIG);
  return [
    { plane: 'back', canvas: c },
    { plane: 'front', canvas: f },
  ];
}

const PALETTE = {
  0: '#060b12', 1: '#0f1c27', 2: '#1b2f3e', 3: '#31505f', 4: '#658894', 5: '#b9d0d0', 6: '#f8f8ec',
  M: '#4f3a2c', m: '#7d6042',
  f: '#143a2b', g: '#1d5239', G: '#2d6f4b', y: '#469062',
  n: '#6e4a40', o: '#bf8c6a', O: '#bf8c6a', H: '#060b12', h: '#1b2f3e',
} as const;

/** a keeper at full stretch */
export const EX_PLAYER_WALL_SAVE = atVenues(PALETTE, (venue) => paint(venue, [188, 100], [244, 119], false));
/** a defender's boot in the way */
export const EX_PLAYER_WALL_BLOCK = atVenues(PALETTE, (venue) => paint(venue, [190, 121], [244, 125], true));
