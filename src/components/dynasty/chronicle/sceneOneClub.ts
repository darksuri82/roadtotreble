import { box, join, oval, PixelCanvas, poly } from '../../common/pixelEventScenes/pixelCanvas';
import type { Shape } from '../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../common/pixelEventScenes/sceneTypes';
import type { SceneArt, SceneLayer } from '../../common/pixelEventScenes/sceneTypes';
import { dither, H, shirtFlat, speckle, W, within } from './chronicleKit';

/**
 * One oak locker, three seasons side by side under their lamps, and his old wristband on the bench in front of us.
 * A cup in a photograph and a medal on a ribbon only when the three seasons brought one.
 */
const BAYS = [112, 190, 268] as const;
const BAY_W = 72;
const FLOOR = 100;
const LIFT = { 0: '1', 1: '2', 2: '3', 3: '4' } as const;

function grain(c: PixelCanvas, x: number, y: number, w: number, h: number, salt: number, swap: Readonly<Record<string, string>>) {
  for (let i = 0; i < (w * h) / 42; i++) {
    const px = x + scatter(i, salt, w);
    const py = y + scatter(i, salt + 1, h);
    c.tint(within(box(px, py, 1, 4 + scatter(i, salt + 2, 10)), box(x, y, w, h)), swap);
  }
}

/** washed-out plain one, stripes, and a sash for the last season; 44x46 with the sleeves */
function seasonShirt(c: PixelCanvas, x: number, y: number, season: number) {
  c.rect(x + 22, y - 9, 1, 5, 'a').rect(x + 20, y - 10, 3, 1, 'a').line(x + 11, y + 2, x + 22, y - 4, '6').line(x + 23, y - 4, x + 34, y + 2, '5').line(x + 11, y + 3, x + 22, y - 3, '3').line(x + 23, y - 3, x + 34, y + 3, '3');
  const shape = shirtFlat(c, x, y, 45, 45, season === 0 ? ['p', 'p', 'P'] : ['p', 'P', '+']);
  const body = within(shape, box(x + 10, y - 3, 26, 50));
  if (season === 0) {
    c.tint(within(shape, dither(box(x, y - 2, 46, 50), 7)), { p: 'P' });
    c.fill(within(shape, box(x, y + 14, 46, 4)), 's');
  } else if (season === 1) {
    for (let k = 0; k < 3; k++) c.fill(within(body, box(x + 12 + k * 8, y + 2, 4, 44)), k === 2 ? 's' : 'S');
  } else c.fill(within(body, poly([[x + 9, y + 3], [x + 16, y - 1], [x + 37, y + 33], [x + 37, y + 44]])), 'S').tint(within(body, box(x + 29, y, 9, 46)), { S: 's' });
  c.fill(poly([[x + 17, y - 2], [x + 28, y - 2], [x + 25, y + 4], [x + 22.5, y + 6], [x + 20, y + 4]]), '0').line(x + 17, y - 2, x + 22, y + 6, 'S').line(x + 28, y - 2, x + 23, y + 6, 's');
  c.fill(within(shape, poly([[x - 1, y + 11], [x + 4, y + 18], [x + 7, y + 15], [x + 1, y + 7]])), 'S').fill(within(shape, poly([[x + 46, y + 11], [x + 41, y + 18], [x + 38, y + 15], [x + 44, y + 7]])), 's');
  c.art(x + 26, y + 8, ['77777', '7ppp7', '7pSp7', '7ppp7', '.7p7.', '..7..']);
  c.fill(within(body, box(x + 9, y + 43, 28, 1)), 'p');
  // darned elbow of the first year
  if (season === 0) c.rect(x + 13, y + 33, 5, 5, 'S').frame(x + 13, y + 33, 5, 5, '0');
}

/** what he kept from each year, on the shelf over the shirt */
function keepsake(c: PixelCanvas, x: number, y: number, season: number) {
  if (season === 0) {
    c.art(x + 6, y - 12, ['....66666....', '..667006666..', '.66700066666.', '.66770066006.', '6677776600065', '6677777660065', '6007776666655', '5000766666655', '.500666600655', '.566666000655', '..5566660055.', '....55555....']);
    c.rect(x + 30, y - 8, 20, 8, '0').rect(x + 31, y - 8, 18, 7, 'p').rect(x + 31, y - 8, 18, 1, 'P').rect(x + 31, y - 4, 18, 2, 's').rect(x + 48, y - 8, 1, 7, '0');
  } else if (season === 1) {
    c.rect(x + 7, y - 16, 21, 16, '0').rect(x + 8, y - 15, 19, 14, '6').rect(x + 10, y - 13, 15, 10, '9').rect(x + 10, y - 6, 15, 3, '8');
    for (let i = 0; i < 3; i++) c.rect(x + 12 + i * 4, y - 11, 3, 3, 'n').rect(x + 11 + i * 4, y - 8, 4, 5, i === 1 ? 'S' : 'P');
    c.art(x + 36, y - 9, ['..00..........', '.0990.........', '.099800.......', '.09949800.....', '.0994998000...', '.09999999980..', '.0555555555550', '..0.00..0.00..']);
  } else {
    // the club's pennant on a little stand, and the brush for his boots
    c.rect(x + 10, y - 17, 1, 17, '6').rect(x + 6, y - 2, 9, 2, '6').rect(x + 6, y - 2, 9, 1, '7').rect(x + 10, y - 17, 14, 1, '6').fill(poly([[x + 11, y - 16], [x + 24, y - 16], [x + 17.5, y - 3]]), 'P').fill(poly([[x + 14, y - 16], [x + 21, y - 16], [x + 17.5, y - 8]]), 'S').line(x + 11, y - 16, x + 17, y - 4, '0');
    c.art(x + 32, y - 8, ['...0000000000...', '.00666666666500.', '0566555555555540', '0544444444444430', '08a8a8a8a8a8a880', '0898989898989880', '.09.89.98.89.80.', '.0.00.00.00.00..']);
  }
}

function photo(c: PixelCanvas, x: number, y: number, k: number) {
  c.rect(x + 1, y + 1, 18, 17, '0').rect(x, y, 18, 17, '7').rect(x + 2, y + 2, 14, 10, k === 1 ? '9' : '8').rect(x + 2, y + 9, 14, 3, k === 2 ? '5' : '9');
  if (k === 2) c.rect(x + 7, y + 3, 4, 3, '6').rect(x + 8, y + 6, 2, 3, '6').rect(x + 5, y + 4, 1, 2, '6').rect(x + 12, y + 4, 1, 2, '6').rect(x + 4, y + 9, 10, 3, 'P');
  else for (let i = 0; i < 3; i++) c.rect(x + 4 + i * 4, y + 4 + ((i + k) % 2), 3, 3, 'n').rect(x + 3 + i * 4, y + 7 + ((i + k) % 2), 4, 4, i === 1 ? 'S' : 'P');
  c.rect(x + 6, y - 2, 6, 3, 'a').rect(x + 4, y + 14, 8, 1, '5');
}

/** on the hook of the door: a medal on its ribbon, or a plain whistle */
function keepsakeOnTheHook(c: PixelCanvas, won: boolean) {
  c.rect(75, 42, 9, 2, 'a').rect(79, 44, 2, 4, 'a');
  if (won) c.line(79, 48, 75, 63, 'S').line(80, 48, 84, 63, 'P').fill(oval(80, 68, 5, 5), '0').fill(oval(80, 68, 4.2, 4.2), '6').fill(oval(80, 68, 2.4, 2.4), '5').px(78, 66, '7');
  else c.line(79, 48, 76, 62, '9').line(80, 48, 82, 62, 'a').line(76, 62, 79, 64, '9').line(82, 62, 80, 64, 'a').art(73, 64, ['......000...', '.0000aaaa0..', '0aaaaa7aaa0.', '09999800990.', '.00009a8990.', '....0999980.', '.....00000..']);
}

function paint(won: boolean): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  c.rect(0, 0, W, H, '1').rect(100, 0, W - 100, FLOOR + 2, '3');
  grain(c, 100, 0, W - 100, FLOOR, 3, { 3: '2' });
  BAYS.forEach((x, i) => {
    // cupboard on top, open shirt bay, drawer below
    c.rect(x, 10, BAY_W, 80, '0').rect(x + 1, 11, BAY_W - 2, 78, '1');
    for (let k = 8; k < BAY_W; k += 9) c.rect(x + k, 11, 1, 78, '0');
    grain(c, x + 1, 12, BAY_W - 2, 76, 11 + i * 5, { 1: '0' });
    c.rect(x, 28, BAY_W, 5, '0').rect(x, 28, BAY_W, 3, '4').rect(x, 28, BAY_W, 1, '6');
    c.rect(x, 10, BAY_W, 2, '0');
    // lamp under the shelf and its cone, in steps
    c.rect(x + 28, 31, 16, 3, '5').rect(x + 29, 33, 14, 2, '7');
    c.tint(poly([[x + 29, 35], [x + 43, 35], [x + 68, 89], [x + 4, 89]]), LIFT);
    c.tint(poly([[x + 32, 35], [x + 40, 35], [x + 56, 78], [x + 16, 78]]), LIFT);
    c.rect(x + 1, 38, BAY_W - 2, 2, '5').rect(x + 1, 38, BAY_W - 2, 1, '7').rect(x + 1, 40, BAY_W - 2, 1, '0');
    c.fill(oval(x + 36, 88, 26, 2), '0');
    seasonShirt(c, x + 14, 47, i);
    c.tint(within(poly([[x + 32, 35], [x + 40, 35], [x + 54, 72], [x + 18, 72]]), dither(box(x, 46, BAY_W, 26), 5)), { P: '+' });
    c.tint(box(x + 2, 14, BAY_W - 4, 14), { 1: '2', 0: '1' });
    keepsake(c, x + 4, 28, i);
    // brass plate with one, two, three studs
    c.rect(x, 90, BAY_W, 11, '0').rect(x + 1, 90, BAY_W - 2, 9, '4').rect(x + 1, 90, BAY_W - 2, 1, '6').rect(x + 1, 98, BAY_W - 2, 1, '2');
    grain(c, x + 1, 91, BAY_W - 2, 7, 27 + i, { 4: '3' });
    c.rect(x + 24, 92, 24, 5, '5').rect(x + 24, 92, 24, 1, '7').rect(x + 24, 97, 24, 1, '0');
    for (let k = 0; k <= i; k++) c.rect(x + 35 - i * 3 + k * 6, 93, 2, 3, '0');
  });
  for (const x of [104, 184, 262, 340]) {
    const w = x === 104 ? 8 : x === 340 ? 20 : 6;
    c.rect(x, 5, w, FLOOR - 3, '3').rect(x, 5, 1, FLOOR - 3, '5').rect(x + w - 1, 5, 1, FLOOR - 3, '0');
    grain(c, x + 1, 5, w - 2, FLOOR - 4, 33 + x, { 3: '2' });
  }
  c.rect(100, 0, W - 100, 7, '4').rect(100, 7, W - 100, 1, '6').rect(100, 8, W - 100, 2, '0');
  grain(c, 101, 0, W - 102, 6, 41, { 4: '3' });
  c.rect(207, 1, 38, 5, '5').rect(207, 1, 38, 1, '7').rect(213, 3, 26, 1, '2');

  // his own door, folded back, with what he has taped to it
  c.fill(poly([[0, 0], [92, 0], [100, 5], [100, 96], [92, 102], [0, 102]]), '0').rect(0, 0, 92, 101, '3').rect(90, 0, 2, 101, '5');
  grain(c, 0, 0, 90, 101, 47, { 3: '2' });
  c.frame(6, 6, 79, 88, '2').frame(7, 7, 78, 87, '4');
  c.tint(poly([[92, 0], [92, 101], [58, 101], [80, 0]]), { 2: '3', 3: '4' });
  photo(c, 11, 12, 0);
  photo(c, 58, 11, 1);
  photo(c, 34, 16, won ? 2 : 3);
  c.fill(poly([[12, 40], [26, 39], [27, 62], [13, 63]]), '7').rect(14, 43, 10, 1, '5').rect(14, 46, 8, 1, '5').rect(14, 49, 10, 1, '5').rect(14, 52, 6, 1, 'P').rect(14, 55, 9, 1, '5').rect(17, 38, 5, 2, 'a');
  keepsakeOnTheHook(c, won);

  // floor: dark boards, the glow of the lamps on them
  c.rect(0, FLOOR + 1, W, H - FLOOR - 1, '2').rect(0, FLOOR + 1, W, 1, '0');
  const rows = [105, 111, 119, 130];
  for (const y of rows) c.rect(0, y, W, 1, '1');
  for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) c.rect(i * 52 + (r % 2) * 26 + scatter(i, r + 60, 9), rows[r] + 1, 1, [5, 7, 10, 14][r], '1');
  speckle(c, [0, 102, W, 42], 90, 63, { 2: '1' }, 9);
  c.tint(oval(222, 104, 170, 26), { 1: '2', 2: '3' }).tint(oval(222, 102, 128, 15), { 2: '3', 3: '4' });
  c.fill(poly([[46, 121], [70, 121], [44, 131], [4, 131]]), '1').fill(oval(62, 122.5, 13, 2.4), '0');

  const f = new PixelCanvas(W, H);
  // the bench is close to us: it runs out of the picture on the right
  const top = poly([[112, 119], [W, 119], [W, 134], [90, 134]]);
  f.fill(oval(230, 143, 150, 5), '0');
  f.fill(top, '5').rect(112, 119, W, 1, '7').rect(90, 134, W, 8, '3').rect(90, 134, W, 1, '6').rect(90, 142, W, 2, '0');
  grain(f, 92, 135, W - 92, 7, 71, { 3: '2' });
  for (let i = 0; i < 90; i++) f.tint(within(box(92 + scatter(i, 73, 262), 120 + scatter(i, 74, 14), 8 + scatter(i, 75, 22), 1), top), { 5: i % 3 ? '4' : '6' });
  f.tint(within(box(90, 118, 30, 18), top), { 5: '4', 6: '5' });
  // the wristband lies on its side: towelling gone soft in the middle, faded, one seam sewn again by hand
  const [wx, wy] = [228, 123.5];
  f.fill(oval(wx + 3, 132, 24, 2.8), '3');
  const sleeve = join(poly([[wx - 16, wy - 9], [wx - 5, wy - 7.6], [wx + 6, wy - 7.4], [wx + 15, wy - 9], [wx + 15, wy + 8.6], [wx - 16, wy + 8.6]]), oval(wx + 15, wy, 4, 8.8), oval(wx - 16, wy, 4, 8.8));
  f.form(sleeve, ['p', 'P', '+'], { cut: '0', rim: 1, core: 5 });
  // bands run round the arm, so they bow with the open end
  const bow = (y: number) => 4 * Math.sqrt(Math.max(0, 1 - ((y + 0.5 - wy) / 9) ** 2));
  const ring = (from: number, to: number): Shape => ({ ...sleeve, has: (x, y) => sleeve.has(x, y) && x + bow(y) >= from && x + bow(y) < to });
  const lower = box(wx - 22, wy + 3, 46, 10);
  for (const [from, to] of [[wx - 4, wx + 2], [wx + 7, wx + 13]] as const) f.fill(ring(from, to), 'S').tint(within(ring(from, to), lower), { S: 's' });
  // loops of the towelling, worn through in two places
  f.tint({ ...sleeve, has: (x, y) => sleeve.has(x, y) && y % 2 === 0 && (x + (y >> 1)) % 3 === 0 }, { '+': 'P', P: 'p', S: 's' });
  f.fill(oval(wx - 8, wy + 1, 2.6, 1.8), 'p').fill(oval(wx + 5, wy - 3, 1.6, 1.4), 's');
  // the open end, dark inside
  f.fill(oval(wx - 16, wy, 4, 8.8), '0').fill(oval(wx - 16, wy, 3.4, 7.8), 'P').fill(oval(wx - 15.6, wy + 0.4, 2.2, 6.2), '1');
  for (const x of [15, 17, 15, 17].map((v, i) => [wx + v, wy - 5 + i * 3] as const)) f.line(x[0], Math.round(x[1]), x[0] + 2, Math.round(x[1]) + 1, '0');
  f.line(wx - 18, 131, wx - 23, 133, 'P').line(wx - 23, 133, wx - 28, 131, 'P').line(wx - 2, 132, wx - 5, 137, 'S').line(wx + 18, 129, wx + 23, 132, 'P');
  // a roll of tape, and the boots he will not throw away
  f.fill(oval(160, 129.5, 15, 3), '3').form(oval(160, 124, 12, 7), ['5', '7', '7'], { cut: '0', rim: 1, core: 3 }).fill(oval(159.5, 122.4, 5.4, 3), '0').fill(oval(159.5, 123, 3.8, 1.9), '5').line(171, 127, 184, 130, '7').line(171, 128, 184, 131, '6');
  f.fill(oval(314, 131, 38, 3), '3');
  const worn = ['...0000...........................', '..088880..........................', '..08998000........................', '..0899898800......................', '..08998878780.....................', '..089998878788000.................', '..0899998878887880000.............', '..089999988888788888800000........', '..0a8999999888888888888888000.....', '..08a89999999999888888888888800...', '..088a899999999999999999888888800.', '..0888a89999999999999999999998880.', '..0555555555555555555555555555550.', '..0000000000000000000000000000000.', '...0330330.......0330.0330.0330...'];
  f.art(284, 114, worn);
  f.art(310, 118, worn, { inks: { 8: '9', 9: 'a', a: '7' } });
  f.line(316, 121, 306, 128, '6').line(306, 128, 300, 127, '6');
  return [
    { plane: 'back', canvas: c },
    { plane: 'front', canvas: f },
  ];
}

const OAK = {
  0: '#100b0b', 1: '#201513', 2: '#35231c', 3: '#523729', 4: '#7b5338', 5: '#ab7b4d', 6: '#dcae74', 7: '#fff0cd',
  8: '#25303a', 9: '#4b5d69', a: '#93a4ad', n: '#a56a4b',
};

export const ONE_CLUB: SceneArt = { palette: OAK, paint: () => paint(false) };
export const ONE_CLUB_WON: SceneArt = { palette: OAK, paint: () => paint(true) };
