import { box, oval, PixelCanvas, poly } from '../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../common/pixelEventScenes/sceneTypes';
import type { SceneArt, SceneLayer } from '../../common/pixelEventScenes/sceneTypes';
import { dither, H, shirtFlat, speckle, W, within } from './chronicleKit';

/** The corridor between two dressing rooms: each open door throws its own colour, and the two men stand where they meet. */
const DOOR_W = 72;
const FLOOR = 98;

/** the numbers on the two shirts nearest the door */
const NUMBERS = [
  ['.xx.xxxxx', 'xxx.xxxxx', '.xx.xx.xx', '.xx.xx.xx', '.xx.xx.xx', '.xx.xx.xx', '.xx.xxxxx', '.xx.xxxxx'],
  ['xxxxx', 'xxxxx', '...xx', '..xxx', '..xx.', '..xx.', '..xx.', '..xx.'],
] as const;

type Side = { flip: boolean; shade: string; base: string; light: string; trim: string; print: string; deep: string };

/** everything on one side is painted for the left and mirrored for the right */
function side(c: PixelCanvas, { flip, shade, base, light, trim, print, deep }: Side) {
  const h = new PixelCanvas(180, H);
  const x0 = 26;
  // room behind the door: lit wall, shirts on hooks, bench, a lamp out of sight
  h.rect(x0, 16, DOOR_W, FLOOR - 16, '4').rect(x0, 16, DOOR_W, 9, '3').rect(x0, 25, DOOR_W, 1, '5');
  h.fill(poly([[x0, 16], [x0 + 14, 25], [x0 + 14, 84], [x0, FLOOR]]), '3').line(x0 + 14, 25, x0 + 14, 84, '2');
  h.rect(x0 + 24, 19, 34, 3, '6').rect(x0 + 22, 18, 38, 1, '1');
  h.rect(x0 + 14, 34, DOOR_W, 2, '2').rect(x0 + 14, 34, DOOR_W, 1, '5').rect(x0 + 14, 74, DOOR_W, 10, base).rect(x0 + 14, 74, DOOR_W, 1, light);
  for (const [k, x] of [[0, x0 + 17], [1, x0 + 44]] as const) {
    h.rect(x + 12, 32, 1, 6, '6').line(x + 7, 41, x + 12, 38, '1').line(x + 13, 38, x + 18, 41, '1');
    shirtFlat(h, x, 41, 25, 30, [shade, base, light], '1');
    h.rect(x + 9, 41, 7, 2, trim);
    // the canvas is mirrored on the right, a number must not be
    const rows = NUMBERS[k].map((row) => (flip ? [...row].reverse().join('') : row));
    h.art(x + 12 - (rows[0].length >> 1), 49, rows, { inks: { x: print } });
    h.rect(x + 2, 50, 3, 1, trim).rect(x + 20, 50, 3, 1, trim);
  }
  h.fill(poly([[x0 + 14, 84], [x0 + DOOR_W, 84], [x0 + DOOR_W, FLOOR], [x0, FLOOR]]), '3').rect(x0 + 14, 84, DOOR_W, 1, '1');
  h.rect(x0 + 16, 80, DOOR_W - 16, 4, '5').rect(x0 + 16, 80, DOOR_W - 16, 1, '6').rect(x0 + 16, 84, DOOR_W - 16, 1, '1');
  for (const x of [x0 + 20, x0 + 50]) h.rect(x, 84, 3, 9, '2');
  h.art(x0 + 32, 88, ['.666..', '66166.', '61666.', '66616.', '.555..']).rect(x0 + 32, 93, 6, 1, '1');
  // corridor wall: painted blocks below, a club-coloured band at head height
  h.rect(0, 0, x0, FLOOR, '2').rect(x0 + DOOR_W, 0, 180, FLOOR, '2').rect(0, 0, 180, 16, '2');
  for (let r = 0; r < 13; r++) for (let i = 0; i < 12; i++) {
    const y = r * 8 + 2;
    const x = i * 18 + (r % 2) * 9 - 6;
    h.tint(box(x, y, 17, 1), { 2: '1' }).tint(box(x, y, 1, 8), { 2: '1' });
  }
  const wall = (s: ReturnType<typeof box>) => ({ ...s, has: (x: number, y: number) => s.has(x, y) && (x < x0 || x >= x0 + DOOR_W || y < 16) });
  h.fill(wall(box(0, 62, 180, 15)), shade).fill(wall(box(0, 62, 180, 1)), '0').fill(wall(box(0, 77, 180, 1)), '0').fill(wall(box(0, 66, 180, 3)), trim);
  h.fill(wall(box(0, 90, 180, 8)), '1').fill(wall(box(0, 90, 180, 1)), '3');
  speckle(h, [0, 16, x0, 46], 14, 3, { 2: '3' }, 4);
  speckle(h, [x0 + DOOR_W, 4, 80, 58], 34, 5, { 2: '3' }, 4);
  // the colour that leaks round the frame, strongest beside the door
  h.tint(wall(oval(x0 + DOOR_W / 2, 58, 92, 66)), { 2: deep }).tint(wall(oval(x0 + DOOR_W / 2, 58, 68, 58)), { 1: deep, 3: shade });
  h.tint(dither(wall(oval(x0 + DOOR_W / 2, 58, 104, 74)), 8), { 2: deep });
  h.tint(wall(oval(x0 + DOOR_W / 2, 58, 56, 60)), { [shade]: base });
  // frame, sign over the door, the leaf folded into the corridor
  h.rect(x0 - 5, 11, DOOR_W + 10, 5, '0').rect(x0 - 5, 11, 5, FLOOR - 11, '0').rect(x0 + DOOR_W, 11, 5, FLOOR - 11, '0');
  h.rect(x0 - 4, 12, DOOR_W + 8, 2, '5').rect(x0 - 4, 12, 2, FLOOR - 12, '4').rect(x0 + DOOR_W + 1, 12, 2, FLOOR - 12, '4').rect(x0 + DOOR_W, 16, 1, FLOOR - 16, light).rect(x0 - 1, 16, 1, FLOOR - 16, light);
  h.rect(x0 + 22, 2, 28, 8, '0').rect(x0 + 23, 3, 26, 6, base).rect(x0 + 25, 5, 9, 2, trim).rect(x0 + 37, 5, 9, 2, trim);
  h.fill(poly([[0, -6], [15, 9], [15, 100], [0, 116]]), '0').fill(poly([[0, -3], [13, 11], [13, 98], [0, 112]]), '3').line(13, 11, 13, 98, light).fill(poly([[2, 14], [9, 20], [9, 52], [2, 50]]), '1').fill(poly([[2, 60], [9, 60], [9, 90], [2, 94]]), '2').rect(10, 56, 2, 8, '6');
  // flight case against the wall
  h.fill(oval(126, 104, 23, 3), '0').rect(107, 78, 38, 25, '0').rect(108, 79, 36, 23, '2').rect(108, 79, 36, 1, light).rect(108, 88, 36, 4, base).rect(108, 90, 36, 1, trim).rect(108, 84, 36, 1, '0');
  for (const x of [108, 141]) h.rect(x, 79, 3, 3, '5').rect(x, 99, 3, 3, '5');
  h.rect(118, 82, 5, 4, '5').rect(131, 82, 5, 4, '5').rect(119, 83, 3, 2, '0').rect(132, 83, 3, 2, '0').rect(111, 102, 5, 3, '0').rect(136, 102, 5, 3, '0');
  h.rect(112, 74, 16, 4, '0').rect(113, 74, 14, 3, trim).rect(113, 76, 14, 1, base).rect(131, 71, 5, 7, '0').rect(132, 72, 3, 6, '5').rect(132, 72, 1, 6, '6').rect(137, 71, 5, 7, '0').rect(138, 72, 3, 6, '5').rect(138, 72, 1, 6, '6');
  c.blit(h, flip ? 180 : 0, 0, { flip });

  // floor on this side: polished, the door's light lying on it
  const x = (v: number) => (flip ? W - v : v);
  const half = box(flip ? 180 : 0, FLOOR, 180, H - FLOOR);
  c.fill(half, '2');
  for (let i = 0; i <= 8; i++) c.line(180 - (flip ? -1 : 1) * i * 24, FLOOR, 180 - (flip ? -1 : 1) * i * 47, H - 1, '1');
  for (const y of [101, 107, 116, 129]) c.fill(within(box(0, y, W, 1), half), '1');
  speckle(c, [flip ? 180 : 0, FLOOR + 1, 180, H - FLOOR - 1], 70, flip ? 11 : 17, { 2: '3' }, 6);
  c.tint(within(poly([[x(-30), FLOOR], [x(136), FLOOR], [x(206), H], [x(-30), H]]), half), { 2: deep, 3: shade });
  c.tint(within(poly([[x(24), FLOOR], [x(100), FLOOR], [x(166), H], [x(6), H]]), half), { [deep]: shade, 1: deep, [shade]: base });
  c.tint(within(poly([[x(34), FLOOR], [x(92), FLOOR], [x(134), 130], [x(34), 130]]), half), { [shade]: base, [deep]: shade });
  c.tint(within(dither(poly([[x(40), FLOOR], [x(86), FLOOR], [x(108), 114], [x(46), 114]]), 8), half), { [base]: light });
  c.rect(flip ? W - x0 - DOOR_W : x0, FLOOR, DOOR_W, 2, light);
}

function paint(): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  side(c, { flip: false, shade: 'p', base: 'P', light: '+', trim: 'S', print: 'N', deep: 'j' });
  side(c, { flip: true, shade: 'q', base: 'Q', light: 'R', trim: 'T', print: '#', deep: 'M' });

  // ceiling: cable tray, one dead strip light right over the line
  c.rect(0, 0, W, 2, '0').rect(150, 0, 60, 5, '0').rect(152, 1, 56, 3, '3').rect(154, 3, 52, 1, '4');
  // television on the wall where both colours end: the pitch, still empty
  c.rect(152, 14, 56, 36, '0').rect(153, 15, 54, 33, '3').rect(153, 15, 54, 1, '5').rect(155, 17, 50, 28, '0');
  c.rect(156, 18, 48, 9, '1').rect(156, 18, 24, 6, 'p').rect(180, 18, 24, 6, 'q');
  for (let i = 0; i < 26; i++) c.px(156 + scatter(i, 21, 48), 19 + scatter(i, 22, 5), i % 2 ? '5' : '1');
  c.rect(156, 26, 48, 18, 'g').rect(156, 27, 48, 1, '6').rect(180, 28, 1, 16, '6');
  const ring = oval(180.5, 36, 8, 4.4);
  c.fill({ ...ring, has: (x, y) => ring.has(x, y) && !oval(180.5, 36, 7, 3.4).has(x, y) }, '6').frame(156, 31, 7, 10, '6').frame(197, 31, 7, 10, '6');
  c.line(158, 42, 166, 18, '5').line(160, 42, 168, 18, '5').rect(200, 46, 2, 1, 'y').rect(176, 50, 9, 3, '0');
  // the join in the wall, and the tape down the middle of the floor
  c.rect(179, 53, 2, 45, '0').rect(178, 53, 1, 45, 'p').rect(181, 53, 1, 45, 'q');
  for (const [y, h, w] of [[98, 3, 3], [103, 4, 3], [110, 6, 4], [119, 8, 5], [131, 13, 6]] as const) c.rect(180 - (w >> 1), y, w, h, 'y').rect(180 - (w >> 1), y + h, w, 1, '0');
  // each man's shadow falls into the other man's light
  c.fill(poly([[150, 129], [170, 129], [232, 139], [216, 142]]), '0').fill(poly([[190, 129], [210, 129], [144, 142], [128, 139]]), '0');
  c.fill(oval(160, 131, 14, 2.4), '0').fill(oval(200, 131, 14, 2.4), '0');

  // the kit trunks nearest to us, only their edges lit
  const f = new PixelCanvas(W, H);
  for (const [flip, base, light, trim] of [[false, 'P', '+', 'S'], [true, 'Q', 'R', 'T']] as const) {
    const t = new PixelCanvas(74, 42);
    t.fill(poly([[0, 11], [50, 11], [66, 17], [66, 40], [0, 40]]), '0').fill(poly([[0, 12], [49, 12], [64, 17], [0, 17]]), '3').line(0, 12, 49, 12, light).rect(0, 18, 65, 22, '1').rect(0, 18, 65, 1, '4');
    t.rect(0, 25, 65, 6, base).rect(0, 27, 65, 2, trim).rect(60, 17, 5, 23, '5').rect(64, 17, 1, 23, light).rect(26, 20, 12, 5, '5').rect(28, 21, 8, 3, '0');
    // match balls thrown on top
    for (const [bx, by] of [[3, 0], [17, 1], [31, 0]] as const) {
      t.fill(oval(bx + 7, by + 7, 7.4, 7.4), '0');
      t.art(bx, by, ['....66666.....', '..666600665...', '.66666000665..', '.066660006650.', '66066660660665', '66666666666655', '56600666600655', '56000066000055', '.6600666600655', '.5666666666550', '..56660666555.', '...566006555..', '.....55555....']);
    }
    t.rect(0, 13, 48, 2, '0');
    f.blit(t, flip ? W - 66 : -8, H - 37, { flip });
  }
  return [
    { plane: 'back', canvas: c },
    { plane: 'front', canvas: f },
  ];
}

export const RIVAL: SceneArt = {
  palette: {
    0: '#0a0b10', 1: '#16181f', 2: '#242831', 3: '#3a404b', 4: '#5d6670', 5: '#98a2ab', 6: '#eef2ee',
    g: '#1d5a40', y: '#e0b34a',
  },
  paint,
};
