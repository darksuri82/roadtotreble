import { photographer } from './figures';
import { box, oval, PixelCanvas, poly } from './pixelCanvas';
import type { SceneArt, SceneLayer } from './sceneTypes';

/** Press room seen from the back row: photographers in the way, flashes going off, a desk full of microphones. */
const W = 360;
const H = 144;

/** x, y, reach of the flashes caught mid-pop */
const FLASHES: ReadonlyArray<readonly [number, number, number]> = [[56, 66, 16], [14, 72, 10], [266, 74, 11], [306, 65, 16]];

function burst(c: PixelCanvas, x: number, y: number, r: number) {
  const s = Math.round(r * 0.55);
  c.fill(poly([[x - r, y + 0.5], [x + 0.5, y - 1.5], [x + r + 1, y + 0.5], [x + 0.5, y + 2.5]]), '5');
  c.fill(poly([[x + 0.5, y - r], [x + 2.5, y + 0.5], [x + 0.5, y + r + 1], [x - 1.5, y + 0.5]]), '5');
  for (let k = 0; k <= s; k++) c.px(x + k, y + k, '5').px(x - k, y + k, '5').px(x + k, y - k, '5').px(x - k, y - k, '5');
  c.fill(oval(x + 0.5, y + 0.5, r * 0.38, r * 0.38), '7').fill(oval(x + 0.5, y + 0.5, r * 0.26, r * 0.26), '6');
}

function logo(c: PixelCanvas, x: number, y: number, kind: number) {
  if (kind === 0) c.art(x + 7, y, ['PPPPPPPP', 'PSSPPSSP', 'PPSSSSPP', 'PPPSSPPP', '.PPPPPP.', '..PPPP..', '...PP...']);
  else if (kind === 1) c.rect(x + 2, y + 1, 5, 5, '4').rect(x + 9, y + 1, 12, 2, '4').rect(x + 9, y + 4, 8, 2, '4');
  else if (kind === 2) c.art(x + 3, y, ['..444...........', '.4...4.444444444', '4..4..4.........', '4..4..4.4444444.', '.4...4..........', '..444...44444...']);
  else c.rect(x + 1, y + 2, 20, 3, 'p').rect(x + 3, y + 3, 16, 1, 'S');
}

function mic(c: PixelCanvas, x: number, y: number, foot: number, lean: number, flag: string, mark: string) {
  c.line(x + 2, y + 10, x + 2 + lean, foot, '4').line(x + 3, y + 10, x + 3 + lean, foot, '0');
  c.art(x, y, ['.454.', '45544', '44544', '45444', '00000']);
  c.rect(x - 1, y + 5, 7, 6, flag).rect(x - 1, y + 5, 7, 1, '6').rect(x + 5, y + 6, 1, 5, '0').rect(x + 1, y + 7, 3, 2, mark);
}

function paint(): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  c.rect(0, 0, W, H, '1').rect(0, 0, W, 12, '0');
  // lighting bar over the board
  c.rect(0, 5, W, 1, '3').rect(0, 10, W, 1, '3');
  for (let x = 0; x < W; x += 10) c.line(x, 9, x + 4, 6, '2').line(x + 5, 6, x + 9, 9, '2');
  for (const x of [40, 108, 240, 306]) c.rect(x, 9, 16, 10, '0').rect(x + 1, 10, 14, 7, '3').rect(x + 1, 10, 14, 1, '4').rect(x + 3, 15, 10, 3, '7').rect(x + 6, 6, 4, 4, '4');
  // sponsor board
  c.rect(26, 20, 308, 78, '0').rect(28, 22, 304, 74, '2').rect(28, 22, 304, 1, '3');
  for (let r = 0; r < 5; r++) for (let i = 0; i < 12; i++) logo(c, 32 + i * 26 - (r % 2) * 13, 30 + r * 13, (i + r * 2) % 4);
  c.rect(0, 20, 28, 78, '1').rect(332, 20, 28, 78, '1').rect(26, 20, 2, 78, '3').rect(332, 20, 2, 78, '0');
  for (const x of [4, 11, 18, 339, 346, 353]) c.rect(x, 20, 2, 78, '0').rect(x + 2, 20, 1, 78, '2');
  // flash light washes up the board from the cameras: one flat step
  for (const [x, y, r] of FLASHES) c.tint(oval(x, y + 14, r * 3.1, r * 2.5), { 2: '^', 1: '~' });
  c.tint(box(0, 0, W, 98), { '^': '3', '~': '2' });
  c.rect(0, 98, W, H - 98, '0').rect(0, 98, W, 1, '3').rect(0, 100, W, 3, '1');

  const f = new PixelCanvas(W, H);
  // desk
  f.rect(100, 95, 160, 5, '4').rect(100, 95, 160, 1, '5').rect(100, 99, 160, 1, '0');
  f.rect(104, 100, 152, H - 100, '2').rect(104, 100, 152, 4, 'P').rect(104, 104, 152, 1, 'S').rect(104, 105, 152, 1, '0');
  f.rect(158, 110, 44, 18, '0').rect(159, 111, 42, 16, '3');
  logo(f, 169, 115, 0);
  // the microphone thicket
  for (const [x, y, lean, flag, mark] of [
    [128, 76, 8, 'R', '6'], [225, 75, -8, 'G', '6'], [139, 72, 6, 'P', 'S'], [214, 71, -6, 'Y', '0'], [134, 84, 5, 'Y', '0'], [220, 84, -5, 'R', '6'],
    [148, 80, 4, 'G', '6'], [205, 79, -4, 'P', 'S'], [157, 85, 3, 'R', '6'], [196, 85, -3, 'G', '6'], [168, 88, 2, 'Y', '0'], [185, 88, -2, 'P', 'S'], [177, 85, 0, '0', '6'],
  ] as const) mic(f, x, y, 98, lean, flag, mark);
  f.art(238, 83, ['.66.', '.44.', '5665', '5PP5', '5PP5', '5665', '5555', '5445', '5445', '5445', '5445', '0000']);
  f.art(110, 90, ['.66666666.', '666666666.', '6PP655556', '666666666.', '5555555555']);

  // photographers
  const dark = ['0', '1', '3'] as const;
  const mid = ['1', '2', '4'] as const;
  const cap = ['p', 'P', '+'] as const;
  const row: Array<[number, number, 'short' | 'cap' | 'tail', readonly [string, string, string], boolean]> = [
    [72, 74, 'tail', mid, false],
    [242, 72, 'short', mid, true],
    [-10, 70, 'cap', dark, false],
    [32, 64, 'short', dark, false],
    [282, 63, 'cap', dark, true],
    [322, 71, 'short', dark, true],
  ];
  for (const [x, y, hair, coat, flip] of row) {
    f.blit(photographer(coat, hair, cap), x, y, { flip });
  }
  for (const [x, y, r] of FLASHES) burst(f, x, y, r);
  const pop = new PixelCanvas(W, H);
  burst(pop, 96, 77, 13);
  const pop2 = new PixelCanvas(W, H);
  burst(pop2, 346, 74, 12);
  return [
    { plane: 'back', canvas: c },
    { plane: 'front', canvas: f },
    { plane: 'front', canvas: pop, motion: 'hero-pixel-twinkle' },
    { plane: 'front', canvas: pop2, motion: 'hero-pixel-twinkle-delayed' },
  ];
}

export const PRESS_FLASH: SceneArt = {
  palette: {
    0: '#070a13', 1: '#0f1628', 2: '#1a2540', 3: '#29385a', 4: '#4b618c', 5: '#a3b8d6', 6: '#fbfcfa', 7: '#f6e5b0',
    R: '#c9423f', Y: '#e2b23e', G: '#3d9684',
    n: '#7d5044', o: '#bf8a6c', O: '#e0b190', H: '#1a161f', h: '#443744',
  },
  paint,
};
