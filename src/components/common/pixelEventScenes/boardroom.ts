import { crest, glass, paper, stadiumView } from './contractTable';
import { HEAD_FRONT, seatedDirector } from './figures';
import { box, PixelCanvas, poly } from './pixelCanvas';
import type { SceneArt, SceneLayer } from './sceneTypes';

/** Board meeting: four directors around the table, last year's numbers on the wall, the ground at dusk. */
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
  // wall screen with the accounts
  c.rect(226, 28, 88, 42, '0').rect(228, 30, 84, 38, '9').rect(228, 30, 84, 1, 'b');
  for (let y = 38; y < 66; y += 7) c.rect(232, y, 76, 1, 'a');
  [9, 13, 11, 17, 21, 18, 25].forEach((h, i) => c.rect(235 + i * 10, 65 - h, 6, h, i === 6 ? 'P' : 'b').rect(235 + i * 10, 65 - h, 6, 1, i === 6 ? 'S' : '8'));
  c.line(236, 52, 262, 47, '6').line(262, 47, 282, 41, '6').line(282, 41, 302, 34, '6').rect(232, 65, 76, 1, '8');
  // trophy niche
  c.rect(322, 30, 32, 54, '0').rect(324, 32, 28, 50, '2').rect(324, 32, 28, 2, '6').rect(324, 60, 28, 2, '4');
  c.art(331, 40, ['.6666666666666.'.slice(0, 14), '6.6777666666.6', '6.6776666665.6', '.66776666655.6', '..677666655.6.', '...6766655....', '....66665.....', '.....665......', '......65......', '......65......', '....666655....', '...44444444...'].map((r) => r.replace(/^(.{14}).*$/, '$1')));
  c.rect(329, 52, 18, 8, '3').rect(329, 52, 18, 1, '4').rect(334, 55, 8, 2, '6');
  c.rect(327, 68, 5, 13, 'P').rect(333, 70, 5, 11, 'b').rect(339, 67, 4, 14, '8').rect(344, 71, 6, 10, '4');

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
