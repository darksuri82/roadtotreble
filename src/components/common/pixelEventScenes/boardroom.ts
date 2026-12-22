import { crest, glass, paper, stadiumView } from './contractTable';
import { HEAD_FRONT, seatedDirector } from './figures';
import { box, PixelCanvas, poly } from './pixelCanvas';
import type { SceneArt, SceneLayer } from './sceneTypes';

/** Board meeting: four directors around the table, old team photos on the wall, the ground at dusk. */
const W = 360;
const H = 144;

const HEAD_WOMAN = [
  '...HHHHHHH...',
  '..HhhhHHHHH..',
  '.HhhhHHHHHHH.',
  '.HhhHHoHHHHH.',
  'HHhHoooooHHHH',
  'HHHoooooonHHH',
  'HHOo00o00oHHH',
  'HHOoooooooHHH',
  'HHOoooonooHHH',
  'HHOoooooooHHH',
  'HHOoopppooHHH',
  '.HHOoooonHHH.',
  '.HHHnnnnHHHH.',
  '..HHnnnnHHH..',
  '....nnnn.....',
  '....nnnn.....',
];

const HEAD_BALD = HEAD_FRONT.map((r, i) => (i < 4 ? ['....ooooo....', '..OOOoooonn..', '.OOOOoooooon.', '.OOOoooooonn.'][i] : i === 4 ? '.HOooooooonH.' : r));

function chair(c: PixelCanvas, x: number) {
  c.fill(poly([[x + 4, 52], [x + 40, 52], [x + 43, 98], [x + 1, 98]]), '0');
  c.fill(poly([[x + 5, 53], [x + 39, 53], [x + 42, 98], [x + 2, 98]]), '3');
  c.rect(x + 6, 54, 31, 1, '4').rect(x + 6, 55, 1, 42, '4');
}

/** how many frames hang on the wall; the last one is empty */
const PHOTO_FRAMES = 5;

/** 24x21 frame on a cord: two rows of players in club colours, or bare backing board */
function photoFrame(c: PixelCanvas, x: number, y: number, k: number, empty: boolean) {
  c.line(x + 11, y - 3, x + 5, y, '4').line(x + 12, y - 3, x + 18, y, '4').rect(x + 11, y - 4, 2, 1, '6');
  c.rect(x, y, 24, 21, '0').rect(x, y, 24, 20, empty ? '6' : '5').rect(x, y, 24, 1, empty ? '7' : '6').rect(x + 2, y + 2, 20, 16, empty ? '3' : '7');
  if (empty) {
    c.rect(x + 3, y + 3, 18, 14, '1').line(x + 6, y + 12, x + 12, y + 6, '4').line(x + 11, y + 13, x + 17, y + 7, '4');
    return;
  }
  c.rect(x + 3, y + 3, 18, 14, k % 2 ? 'a' : '9').rect(x + 3, y + 13, 18, 4, 'c');
  for (let i = 0; i < 5; i++) c.rect(x + 5 + i * 3, y + 5, 2, 2, i % 2 ? 'n' : 'o').rect(x + 5 + i * 3, y + 7, 2, 3, 'P');
  for (let i = 0; i < 4; i++) c.rect(x + 6 + i * 3 + (k % 2), y + 9, 2, 2, i % 2 ? 'o' : 'n').rect(x + 6 + i * 3 + (k % 2), y + 11, 2, 3, i === 1 ? 'S' : 'P');
}

function paint(): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  c.rect(0, 0, W, H, '1').rect(0, 0, W, 9, '0').rect(0, 9, W, 2, '3');
  for (let x = 0; x < W; x += 20) c.rect(x, 11, 1, 85, '0').rect(x + 1, 11, 1, 85, '2');
  // long pendant lamp over the table
  c.rect(96, 0, 1, 16, '3').rect(264, 0, 1, 16, '3').rect(70, 16, 220, 4, '3').rect(70, 16, 220, 1, '4').rect(72, 19, 216, 2, '6').rect(110, 19, 140, 2, '7');
  // window
  c.rect(6, 26, 130, 62, '0').rect(8, 28, 126, 58, '3').rect(8, 28, 126, 1, '4').rect(11, 31, 120, 52, '0');
  stadiumView(c, 11, 31, 120, 52, ['9', 'e', 'E']);
  c.rect(50, 31, 2, 52, '3').rect(91, 31, 2, 52, '3').rect(4, 86, 134, 3, '3').rect(4, 86, 134, 1, 'E');
  // crest and lamp strip behind the manager
  c.rect(146, 28, 68, 62, '0').rect(147, 29, 66, 60, '2').rect(147, 29, 66, 1, '4');
  crest(c, 180, 32);
  // team photos of other years, and one frame still waiting for a picture
  for (let k = 0; k < PHOTO_FRAMES; k++) photoFrame(c, 223 + k * 27, 26, k, k === PHOTO_FRAMES - 1);
  c.rect(218, 52, W - 218, 2, '3').rect(218, 52, W - 218, 1, '4');

  // directors, two each side
  const white = ['8', '7', '7'] as const;
  const suits = [
    { x: 14, look: { coat: ['0', '9', 'a'], tie: 'P' }, pose: 'chin', head: HEAD_BALD, inks: { H: '8', h: '7' }, flip: false },
    { x: 72, look: { coat: ['2', '4', '5'], tie: '7' }, pose: 'pen', head: HEAD_WOMAN, inks: { H: '0', h: '3' }, flip: false },
    { x: 238, look: { coat: ['9', 'a', 'b'], tie: '6' }, pose: 'hands', head: HEAD_FRONT, inks: { H: '8', h: '7' }, flip: true },
    { x: 298, look: { coat: ['0', '2', '3'], tie: 'P' }, pose: 'pen', head: HEAD_FRONT, inks: { o: 'n', O: 'o', n: '3' }, flip: true },
  ] as const;
  for (const d of suits) {
    chair(c, d.x);
    c.blit(seatedDirector({ coat: d.look.coat, trousers: ['0', '0', '0'], shirt: white, tie: d.look.tie, shoe: '0' }, d.pose, d.head), d.x, 53, { flip: d.flip, inks: d.inks });
  }

  const f = new PixelCanvas(W, H);
  f.fill(poly([[0, 95], [W, 95], [W, 107], [0, 107]]), '4').rect(0, 95, W, 1, '6').rect(0, 96, W, 1, '5').rect(0, 107, W, 2, '0').rect(0, 109, W, H - 109, '2').rect(0, 109, W, 1, '3');
  for (const x of [28, 88, 252, 312]) f.tint(box(x - 12, 98, 30, 1), { 4: '3' }).tint(box(x - 8, 99, 22, 1), { 4: '3' });
  for (let x = 14; x < W - 20; x += 56) f.rect(x, 114, 50, 25, '1').frame(x, 114, 50, 25, '0').rect(x + 1, 115, 48, 1, '3');
  paper(f, 22, 98, 24, 2, 'P');
  paper(f, 78, 98, 26, 1, 'P');
  paper(f, 256, 98, 24, -2, 'P');
  paper(f, 314, 98, 24, -3, 'P');
  for (const x of [7, 62, 117, 236, 297]) glass(f, x, 90);
  f.rect(126, 98, 14, 5, 'P').rect(126, 98, 14, 1, 'S').rect(126, 103, 14, 1, '0');
  f.rect(218, 99, 14, 4, 'a').rect(218, 99, 14, 1, 'b').rect(218, 103, 14, 1, '0');
  return [
    { plane: 'back', canvas: c },
    { plane: 'front', canvas: f },
  ];
}

export const BOARDROOM: SceneArt = {
  palette: {
    0: '#0a0c14', 1: '#141824', 2: '#1f2532', 3: '#333845', 4: '#5c4236', 5: '#8d6248', 6: '#d9aa66', 7: '#f7f0de', 8: '#a9b0bf',
    9: '#121c36', a: '#22375a', b: '#4a6d98', c: '#1a5239', d: '#22653f', e: '#22375a', E: '#8a5468',
    n: '#87553f', o: '#c98f6e', O: '#eabb95',
    H: '#0a0c14', h: '#333845', p: '#8a5468',
  },
  moods: { night: { e: '#121c36', E: '#22375a' } },
  paint,
};
