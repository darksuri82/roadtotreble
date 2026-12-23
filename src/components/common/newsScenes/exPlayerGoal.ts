import { playerBack } from '../pixelEventScenes/figures';
import type { KitInks } from '../pixelEventScenes/figures';
import { capsule, oval, PixelCanvas, poly } from '../pixelEventScenes/pixelCanvas';
import { scatter } from '../pixelEventScenes/sceneTypes';
import type { SceneLayer } from '../pixelEventScenes/sceneTypes';
import { atVenues, BALL, below, DARK, fanRow, grass, H, HALF, HOST_INKS, lamps, LOW, net, stairs, standOf, tufts, W } from './stage';
import type { Light, Venue } from './stage';

/** The fuss was short and is over: dusk, one lamp on him, both hands up to the people he came from. */
function respect(venue: Venue): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  const host = HOST_INKS[venue];
  const stand = standOf(venue, [122, 290], 98);
  const lamp = { x: 258, y: 14 };
  c.rect(0, 0, W, 40, '1').rect(0, 20, W, 14, '2').rect(0, 32, W, 26, 'c');
  for (let i = 0; i < 26; i++) {
    c.rect(i * 15 - 6, 19 - scatter(i, 3, 5), 10 + scatter(i, 4, 11), 4, '2');
    c.rect(i * 15 - 9, 31 - scatter(i, 5, 4), 8 + scatter(i, 6, 12), 4, i % 3 ? 'c' : '2');
  }
  for (const [x, y, w] of [[18, 26, 58], [96, 23, 40], [150, 28, 66], [292, 27, 54], [212, 36, 40], [40, 38, 62]]) c.rect(x, y, w, 1, 'd').rect(x + 8, y + 1, w - 20, 1, '3');
  // roofs behind the ground
  for (const [x, w, h] of [[0, 30, 9], [30, 16, 13], [46, 26, 7], [72, 12, 11], [84, 34, 8], [118, 18, 12], [136, 30, 6], [166, 22, 10], [188, 40, 7], [228, 20, 11], [248, 34, 8], [282, 24, 12], [306, 30, 7], [336, 24, 10]]) c.rect(x, 48 - h, w, h + 4, '1').rect(x + 3, 51 - h, 1, 1, h > 9 ? 'e' : '2');
  // the lamp and its light in the damp air
  c.tint(oval(lamp.x + 11, lamp.y + 5, 46, 22), { 1: '2', 2: '3' }).tint(oval(lamp.x + 11, lamp.y + 5, 26, 13), { 3: '4', 2: '3', c: '3' });
  c.rect(lamp.x + 9, lamp.y + 11, 3, 40, '1').rect(lamp.x + 9, lamp.y + 11, 1, 40, '3');
  for (let k = 28; k < 50; k += 6) c.line(lamp.x + 7, k + 4, lamp.x + 13, k, '1');
  lamps(c, lamp.x, lamp.y, 4, 2, '0', '5', '6');
  // the open end: his old people hardly move, his new ones clap
  c.rect(0, 50, W, 52, '1').rect(0, 49, W, 1, '3');
  stairs(c, stand, 50, 98, ['d', 'e', '6']);
  const theirs = ['clap', 'fist', 'still', 'clap'] as const;
  const soft = (dim: number) => (x: number) => {
    const d = Math.abs(x - 206) + dim;
    return d < 48 ? { O: 'o' } : d < 112 ? HALF : LOW;
  };
  fanRow(c, { u: 4, y: 48, step: 8, salt: 11, poses: ['still'], lit: soft(80), stand, theirs }, 1);
  fanRow(c, { u: 5, y: 55, step: 10, salt: 22, poses: ['still'], lit: soft(56), stand, theirs }, 1);
  fanRow(c, { u: 6, y: 64, step: 13, salt: 33, poses: ['still', 'still', 'still', 'clap'], lit: soft(34), stand, theirs }, 1);
  fanRow(c, { u: 8, y: 75, step: 17, salt: 44, poses: ['still', 'still', 'clap', 'still', 'still'], lit: soft(12), stand, theirs }, 1);
  // wall, rail, a banner of the club that plays at home here, and what the visitors brought along
  c.rect(0, 98, W, 12, '1').rect(0, 98, W, 1, '4').rect(0, 99, W, 1, '0').rect(0, 109, W, 2, '0');
  for (let x = 6; x < W; x += 30) c.rect(x, 101, 24, 7, '2').rect(x, 101, 24, 1, '3');
  const [banner, cloth] = venue === 'neutral' ? [HOST_INKS.home, HOST_INKS.away] : [host, HOST_INKS.home];
  c.rect(98, 100, 78, 10, '0').rect(99, 100, 76, 9, banner.base).rect(99, 104, 76, 2, banner.trim).rect(99, 108, 76, 1, banner.shade);
  for (let k = 0; k < 9; k++) c.rect(104 + k * 8 + scatter(k, 9, 3), 100, 1, 8, banner.shade);
  c.fill(oval(137, 104.5, 5, 5), banner.trim).fill(oval(137, 104.5, 3, 3), banner.base);
  if (venue !== 'home') {
    c.rect(233, 98, 44, 11, '0').rect(234, 98, 42, 10, cloth.base).rect(234, 102, 42, 3, cloth.trim).rect(234, 107, 42, 1, cloth.shade);
    for (let k = 0; k < 5; k++) c.rect(238 + k * 8 + scatter(k, 19, 3), 98, 1, 9, cloth.shade);
    c.rect(235, 97, 2, 2, '5').rect(273, 97, 2, 2, '5');
  }

  grass(c, 111, 190, 60, 38, 'g', 'G');
  c.tint(below(111), { G: 'g', g: 'f' });
  c.tint(oval(206, 129, 132, 21), { f: 'g', g: 'G' }).tint(oval(206, 131, 74, 12), { g: 'G', G: 'y' });
  tufts(c, 170, 51, 111, { f: 'g', g: 'G', G: 'g', y: 'G' });
  c.line(0, 121, 96, 114, '5').rect(96, 114, W - 96, 1, '5');
  // goal on the left, his ball lies in it
  net(c, poly([[-10, 66], [104, 66], [92, 108], [-10, 108]]), 8, '3');
  c.line(104, 66, 92, 108, '4').rect(-2, 108, 94, 1, '4');
  c.rect(0, 61, 112, 4, '0').rect(0, 61, 111, 2, '6').rect(0, 63, 111, 1, '4');
  c.rect(107, 61, 5, 58, '0').rect(108, 61, 3, 57, '6').rect(108, 63, 1, 55, '4');
  c.fill(oval(109, 119, 6, 1.6), '0');
  c.fill(oval(73, 112.5, 5, 1.4), '0').art(70, 107, BALL);
  // his shadow falls towards us, away from the lamp
  c.tint(poly([[196, 131], [216, 131], [186, H], [146, H]]), { y: 'g', G: 'f', g: 'f' }).fill(oval(206, 132, 14, 2.2), '0');
  c.fill(oval(300, 126, 13, 2), '0').fill(oval(342, 133, 13, 2), '0');
  return [{ plane: 'back', canvas: c }];
}

/** a paper cup in the air, what was in it a little ahead of it */
function cup(c: PixelCanvas, x: number, y: number, flip: boolean): void {
  c.art(x, y, ['..00.....', '.0660....', '066660...', '06PP5600.', '.06PP5560', '..0655560', '...06550.', '....000..'], { flip });
  for (const [dx, dy, w] of [[-2, 0, 2], [-4, 2, 2], [-3, 4, 1], [-6, 3, 1], [-1, -3, 1], [-7, 6, 2]]) c.rect(flip ? x + 8 - dx : x + dx, y + dy, w, 1, 'e');
}

/** He scored and goes for the end he came from: hard light, everybody up at the boards. */
function provoke(venue: Venue): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  const host = HOST_INKS[venue];
  const stand = standOf(venue, [-W, 250], 100);
  c.rect(0, 0, W, H, '0').rect(0, 0, W, 6, '1').rect(0, 6, W, 1, '3');
  for (let x = -10; x < W; x += 20) c.line(x, 0, x + 10, 5, '2').line(x + 10, 5, x + 20, 0, '2');
  c.rect(0, 14, W, 90, '1');
  const hard = (reach: number, dim: number) => (x: number): Light => {
    const d = Math.abs(x - 170) + dim;
    return d < reach ? {} : d < reach + 70 ? { '+': 'P', R: 'Q', O: 'o' } : HALF;
  };
  stairs(c, stand, 14, 100, ['M', 'd', 'e']);
  const theirs = ['fist', 'clap', 'spread', 'clap'] as const;
  fanRow(c, { u: 5, y: 10, step: 10, salt: 12, poses: ['fist', 'spread', 'still', 'call'], lit: () => LOW, stand, theirs }, -1);
  fanRow(c, { u: 6, y: 19, step: 12, salt: 23, poses: ['fist', 'spread', 'call', 'head'], lit: () => LOW, stand, theirs }, -1);
  fanRow(c, { u: 8, y: 30, step: 16, salt: 34, poses: ['spread', 'fist', 'point', 'call', 'head'], shout: true, lit: () => HALF, stand, theirs }, -1);
  fanRow(c, { u: 10, y: 44, step: 21, salt: 45, poses: ['point', 'spread', 'fist', 'call'], shout: true, lit: hard(40, 40), stand, theirs }, -1);
  fanRow(c, { u: 13, y: 61, step: 29, salt: 57, poses: ['point', 'fist', 'spread', 'point', 'fist'], shout: true, lit: hard(90, 0), stand, theirs }, -1);
  // boards they lean over
  c.rect(0, 100, W, 17, '0').rect(0, 101, W, 14, '2').rect(0, 101, W, 1, '6').rect(0, 102, W, 1, '3').rect(0, 113, W, 2, '1');
  for (let k = 0; k * 60 < W; k++) {
    const x = k * 60 + 6;
    c.rect(x - 7, 101, 1, 14, '0');
    if (k % 2) c.rect(x, 104, 46, 8, host.base).rect(x, 107, 46, 2, host.trim).rect(x, 111, 46, 1, host.shade);
    else c.fill(oval(x + 7, 108, 4, 4), '4').fill(oval(x + 7, 108, 2, 2), '2').rect(x + 15, 105, 28, 2, '4').rect(x + 15, 109, 19, 2, '3');
  }

  grass(c, 117, 250, 74, 46, 'g', 'G');
  c.tint(below(117), { G: 'g', g: 'f' });
  c.tint(poly([[40, 117], [270, 117], [300, H], [0, H]]), { f: 'g', g: 'G' }).tint(oval(150, 132, 84, 12), { g: 'G', G: 'y' });
  tufts(c, 170, 52, 117, { f: 'g', g: 'G', G: 'g', y: 'G' });
  c.line(0, 122, W, 119, '6').line(0, 123, W, 120, '4');
  // two scars in the turf where he came sliding in
  for (const [a, b] of [[0, 0], [10, 4]]) {
    c.line(292 + a, 121 + (b >> 1), 158 + a, 132 + b, 'f', 4).line(292 + a, 122 + (b >> 1), 158 + a, 133 + b, 'M', 2);
    for (let k = 0; k < 15; k++) c.rect(170 + a + k * 8 + scatter(k, a, 4), 130 + b - Math.round(k * 0.66) + scatter(k, a + 1, 2), 3, 1, 'y');
  }
  for (let k = 0; k < 22; k++) c.rect(176 + scatter(k, 81, 44), 112 + scatter(k, 82, 20), 1 + (k % 2), 1, k % 3 === 0 ? 'M' : k % 3 === 1 ? 'y' : 'G');
  c.tint(poly([[140, 134], [166, 134], [214, 141], [180, 142]]), { y: 'g', G: 'f', g: 'f' }).fill(oval(152, 134, 17, 2.4), '0');
  // corner flag
  c.fill(oval(62, 131, 7, 1.6), '0').rect(60, 82, 3, 49, '0').rect(61, 82, 1, 49, '6').rect(62, 82, 1, 49, '4');
  c.form(poly([[63, 82], [84, 86], [80, 91], [84, 97], [63, 95]]), [host.shade, host.base, host.light], { cut: '0' });
  c.line(63, 88, 80, 91, host.trim, 2);
  // stewards hold the line
  const vest: KitInks = { shirt: ['M', 'd', 'e'], shorts: DARK, socks: DARK, boot: '2', sole: '4' };
  for (const [x, u, y] of [[279, 11, 84], [328, 13, 82]] as const) {
    c.fill(oval(x, y + u * 5.2, u * 1.1, 2.2), '0');
    const f = playerBack(u, vest, -1, '', '6');
    f.rect(Math.round(f.width / 2 - u * 0.66), Math.round(u * 2.05), Math.round(u * 1.32), 2, '6');
    c.blit(f, Math.round(x - f.width / 2), y);
  }
  // what came flying
  cup(c, 108, 103, false);
  cup(c, 214, 98, true);
  c.fill(oval(98, 137, 6, 1.4), 'f').art(94, 131, ['.0000000.', '066665660', '06PP55650', '.0000000.']).rect(86, 134, 6, 1, 'e').rect(83, 135, 4, 1, 'e');
  // a scarf, still turning; thrown out of our half when the stand is shared
  const sx = venue === 'neutral' ? 96 : 182;
  const wave: ReadonlyArray<readonly [number, number]> = [[sx, 86], [sx + 5, 83], [sx + 10, 84], [sx + 14, 88], [sx + 18, 92], [sx + 23, 93], [sx + 28, 90], [sx + 32, 86]];
  wave.slice(1).forEach(([x, y], i) => c.fill(capsule(wave[i][0], wave[i][1], 3.4, x, y, 3.4), '0'));
  wave.slice(1).forEach(([x, y], i) => c.fill(capsule(wave[i][0], wave[i][1], 2.4, x, y, 2.4), i % 2 ? 'S' : 'P'));
  return [{ plane: 'back', canvas: c }];
}

const DUSK = {
  0: '#080c16', 1: '#141d31', 2: '#26344f', 3: '#405675', 4: '#7189a3', 5: '#b9cad3', 6: '#f3f5ea',
  c: '#5b4a63', d: '#a87a78', e: '#f1cf96',
  f: '#17392f', g: '#20513f', G: '#2f6b50', y: '#43825f',
  n: '#6b4841', o: '#b98568', O: '#b98568', H: '#080c16', h: '#141d31',
} as const;

const FLOODLIT = {
  0: '#0a0810', 1: '#1a1423', 2: '#30263b', 3: '#514360', 4: '#8d8098', 5: '#d6cdd2', 6: '#fdf8ea',
  d: '#e8923f', e: '#f3c78e', M: '#4a2f26',
  f: '#1c3a26', g: '#285231', G: '#3b7040', y: '#569250',
  n: '#7a4638', o: '#c98a64', O: '#f3c78e', H: '#0a0810', h: '#30263b',
} as const;

export const EX_PLAYER_RESPECT = atVenues(DUSK, respect);
export const EX_PLAYER_PROVOKE = atVenues(FLOODLIT, provoke);
