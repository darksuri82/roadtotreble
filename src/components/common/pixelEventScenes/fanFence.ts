import { HEAD_FRONT } from './figures';
import { PixelCanvas, poly } from './pixelCanvas';
import { scatter } from './sceneTypes';

/** Open training: supporters behind the fence, and right at the front the child who came three hours early. */
const W = 360;
const H = 144;
const CHILD_X = 222;

const CHILD_HEAD = [
  '...HHHH...',
  '.HHhhHHHH.',
  '.HhhHHHHH.',
  'HHHHHHHHHH',
  'HHoHHoHHnH',
  '.oOooooon.',
  '.oO0oo0on.',
  '.oOoooonn.',
  '..oo00on..',
  '...ooon...',
];

const HAIR = [
  { H: '1', h: '2' },
  { H: 'q', h: 'y' },
  { H: 'g', h: '5' },
  { H: 'r', h: 'q' },
] as const;
const COATS = [
  ['p', 'P', '+'],
  ['1', '2', '3'],
  ['s', 'S', 'S'],
  ['3', '4', '5'],
] as const;

export const FENCE_PALETTE: Readonly<Record<string, string>> = {
  0: '#0b1020', 1: '#1c2436', 2: '#33415a', 3: '#475a78', 4: '#64789a', 5: '#94a3b8', 6: '#e2e8f0',
  n: '#8a5745', o: '#d29a77', O: '#f0c6a2', g: '#64748b', r: '#5b2f1c', q: '#8f5a2f', y: '#d9a65a',
};

function adult(c: PixelCanvas, x: number, y: number, i: number) {
  const f = new PixelCanvas(26, 50);
  const coat = COATS[scatter(i, 3, COATS.length)];
  f.form(poly([[3, 20], [8, 16], [18, 16], [23, 20], [24, 50], [2, 50]]), coat, { rim: 1, core: 3 });
  f.art(6, 1, HEAD_FRONT);
  // every other one has a scarf in the club colours
  if (i % 2) f.rect(8, 16, 10, 3, 'P').rect(11, 16, 2, 3, 'S').rect(15, 16, 2, 3, 'S').rect(9, 19, 3, 9, 'P').rect(9, 22, 3, 2, 'S');
  const skin: Record<string, string> = scatter(i, 9, 3) === 0 ? { o: 'n', O: 'o' } : {};
  c.blit(f, x - 13, y, { inks: { ...HAIR[scatter(i, 5, HAIR.length)], ...skin } });
}

export function paintFanFence(): PixelCanvas {
  const c = new PixelCanvas(W, H);
  for (let i = 0; i < 18; i++) {
    const x = 6 + i * 21 + scatter(i, 1, 5);
    // nobody stands in front of the child, and the manager has the middle to himself
    if (Math.abs(x - CHILD_X) < 19) continue;
    adult(c, x, 58 + scatter(i, 2, 5), i);
  }
  // the child: club shirt, both hands on the rail, a drawn sign tied to it
  c.form(poly([[CHILD_X - 8, 87], [CHILD_X - 4, 84], [CHILD_X + 4, 84], [CHILD_X + 8, 87], [CHILD_X + 8, 112], [CHILD_X - 8, 112]]), ['p', 'P', '+'], { rim: 1, core: 2 });
  c.rect(CHILD_X - 1, 86, 2, 20, 'S');
  c.art(CHILD_X - 5, 74, CHILD_HEAD, { inks: { H: 'r', h: 'q' } });

  // fence: posts, bars you can see through, one rail to lean on
  for (let x = 2; x < W; x += 7) c.rect(x, 92, 1, 18, '5');
  for (let x = 16; x < W; x += 56) c.rect(x, 88, 3, 25, '4').rect(x, 88, 1, 25, '6');
  c.rect(0, 89, W, 3, '0').rect(0, 89, W, 2, '5').rect(0, 89, W, 1, '6').rect(0, 109, W, 2, '4').rect(0, 111, W, 1, '0');
  c.rect(CHILD_X - 11, 87, 5, 4, 'o').rect(CHILD_X - 11, 87, 5, 1, 'O').rect(CHILD_X + 6, 87, 5, 4, 'o').rect(CHILD_X + 6, 87, 5, 1, 'O');
  c.rect(CHILD_X - 13, 94, 26, 14, '0').rect(CHILD_X - 12, 95, 24, 12, '6').rect(CHILD_X - 9, 98, 8, 6, 'P').rect(CHILD_X - 7, 99, 4, 3, 'S');
  c.rect(CHILD_X + 2, 98, 7, 1, '2').rect(CHILD_X + 2, 101, 5, 1, '2').rect(CHILD_X + 2, 104, 6, 1, '2');
  return c;
}
