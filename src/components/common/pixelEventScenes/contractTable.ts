import { HEAD_SIDE, seatedDirector, suitHandshake } from './figures';
import { box, PixelCanvas, poly } from './pixelCanvas';
import { scatter } from './sceneTypes';
import type { SceneArt, SceneLayer } from './sceneTypes';

/** Signing day: two executives shake hands, the contract is on the table, the ground is lit outside. */
const W = 360;
const H = 144;

/** the club ground through a window: near stand, pitch, far stand, floodlights */
export function stadiumView(c: PixelCanvas, x: number, y: number, w: number, h: number, sky: readonly [string, string, string]) {
  const clip = new PixelCanvas(w, h);
  clip.rect(0, 0, w, h, sky[0]).rect(0, Math.round(h * 0.2), w, h, sky[1]).rect(0, Math.round(h * 0.34), w, h, sky[2]);
  const top = Math.round(h * 0.42);
  clip.fill(poly([[-8, top + 4], [w * 0.2, top - 2], [w * 0.8, top - 2], [w + 8, top + 4], [w + 8, h], [-8, h]]), 'a');
  clip.fill(poly([[-8, top + 1], [w * 0.2, top - 5], [w * 0.8, top - 5], [w + 8, top + 1], [w + 8, top + 5], [w * 0.8, top - 1], [w * 0.2, top - 1], [-8, top + 5]]), 'b');
  for (let i = 0; i < w * 1.5; i++) {
    const px = scatter(i, 3, w);
    const py = top + 3 + scatter(i, 4, Math.round(h * 0.24));
    clip.px(px, py, ['P', '8', 'b', 'b', '7'][i % 5]);
  }
  const g = Math.round(h * 0.7);
  clip.rect(0, g - 2, w, 2, 'P').rect(0, g, w, h - g, 'c');
  for (let i = 0; i < w; i += 16) clip.rect(i, g, 8, h - g, 'd');
  clip.rect(0, g + 2, w, 1, '7').rect(Math.round(w / 2), g + 2, 1, h - g, '7');
  for (const fx of [Math.round(w * 0.1), Math.round(w * 0.86)]) {
    clip.rect(fx, 7, 1, top - 9, 'b').rect(fx - 6, 3, 13, 5, 'b').rect(fx - 5, 4, 11, 3, '7');
  }
  c.blit(clip, x, y);
}

/** sheet of paper lying on the table, drawn in perspective */
export function paper(c: PixelCanvas, x: number, y: number, w: number, tilt: number, lines: string) {
  c.fill(poly([[x + tilt, y], [x + w + tilt, y], [x + w + 4, y + 8], [x - 2, y + 8]]), '0');
  c.fill(poly([[x + tilt, y], [x + w + tilt - 1, y], [x + w + 2, y + 7], [x - 1, y + 7]]), '7');
  c.rect(x + 4 + tilt, y + 1, Math.round(w * 0.5), 1, lines).rect(x + 3 + tilt, y + 3, Math.round(w * 0.7), 1, '8').rect(x + 3, y + 5, Math.round(w * 0.4), 1, '8');
}

export function glass(c: PixelCanvas, x: number, y: number) {
  c.art(x, y, ['788888', '7....8', '7....8', '7bbbb8', '77bbb8', '7bbbb8', '7bbbb8', '.8888.']);
}

/** club crest: striped shield with a ball on it */
export function crest(c: PixelCanvas, cx: number, y: number) {
  c.fill(poly([[cx - 20, y], [cx + 20, y], [cx + 20, y + 25], [cx, y + 43], [cx - 20, y + 25]]), '0');
  c.fill(poly([[cx - 19, y + 1], [cx + 19, y + 1], [cx + 19, y + 24], [cx, y + 41], [cx - 19, y + 24]]), '6');
  const face = poly([[cx - 17, y + 3], [cx + 17, y + 3], [cx + 17, y + 23], [cx, y + 38], [cx - 17, y + 23]]);
  c.fill(face, 'P');
  for (const x of [cx - 11, cx - 1, cx + 9]) c.tint({ ...face, has: (px, py) => face.has(px, py) && px >= x && px < x + 4 }, { P: 'S' });
  c.art(cx - 6, y + 6, ['...00000....', '..0777770...', '.077700770..', '07777007770.', '07007777000.', '07007777000.', '07777007770.', '.077700770..', '..0777770...', '...00000....']);
}

function paint(): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  c.rect(0, 0, W, H, '1').rect(0, 0, W, 8, '0').rect(0, 8, W, 2, '3').rect(0, 10, W, 1, '0');
  // panelling
  for (let x = 6; x < W; x += 30) for (const [y, h] of [[13, 13], [30, 44]]) c.rect(x, y, 26, h, '2').rect(x, y, 26, 1, '3').rect(x, y, 1, h, '3').rect(x + 1, y + h - 1, 25, 1, '0').rect(x + 25, y + 1, 1, h - 1, '0');
  // recessed ceiling lights
  for (const x of [28, 110, 196, 276, 330]) c.rect(x, 4, 18, 3, '5').rect(x + 2, 5, 14, 2, '7');
  c.rect(0, 26, W, 2, '3').rect(0, 78, W, 2, '3').rect(0, 80, W, 1, '0');
  // wall light over the handshake
  c.rect(64, 31, 16, 3, '6').rect(66, 34, 12, 2, '7');
  c.tint(poly([[62, 36], [82, 36], [126, 92], [18, 92]]), { 2: '3', 1: '2' });
  // window over the ground
  c.rect(222, 12, 130, 76, '0').rect(224, 14, 126, 72, '5').rect(224, 14, 126, 1, '6').rect(227, 17, 120, 66, '9');
  stadiumView(c, 227, 31, 120, 52, ['9', '9', 'a']);
  for (const [x, y] of [[240, 21], [259, 26], [285, 20], [322, 23], [338, 28]]) c.px(x, y, '8');
  c.rect(266, 17, 2, 66, '4').rect(307, 17, 2, 66, '4').rect(227, 29, 120, 2, '4').rect(220, 86, 134, 3, '4').rect(220, 86, 134, 1, '6');
  // crest panel behind the manager
  c.rect(146, 24, 68, 64, '0').rect(148, 26, 64, 60, '4').rect(150, 28, 60, 56, '2').rect(148, 26, 64, 1, '5');
  crest(c, 180, 32);

  // two suits, one handshake
  const navy = { coat: ['9', 'a', 'b'], trousers: ['0', '9', 'a'], shirt: ['8', '7', '7'], tie: 'P', shoe: '0' } as const;
  const brown = { coat: ['2', '3', 'f'], trousers: ['0', '1', '2'], shirt: ['8', '7', '7'], tie: 'b', shoe: '0' } as const;
  c.blit(suitHandshake(brown, HEAD_SIDE), 68, 36, { flip: true, inks: { H: '8', h: '7' } });
  c.blit(suitHandshake(navy, HEAD_SIDE), 35, 36);

  // lawyer with the second copy
  c.blit(seatedDirector({ coat: ['0', '2', 'f'], trousers: ['0', '1', '2'], shirt: ['8', '7', '7'], tie: '5', shoe: '0' }, 'pen'), 256, 53);

  const f = new PixelCanvas(W, H);
  f.rect(8, 95, 344, 11, '4').rect(8, 95, 344, 1, '6').rect(8, 96, 344, 1, '5').rect(8, 105, 344, 2, '0').rect(12, 107, 336, H - 107, '2').rect(12, 107, 336, 1, '3');
  for (let x = 20; x < 336; x += 54) f.rect(x, 112, 48, 27, '3').frame(x, 112, 48, 27, '0').rect(x + 1, 113, 46, 1, '4').rect(x + 5, 117, 38, 17, '2').rect(x + 5, 117, 38, 1, '0');
  f.rect(12, 109, 336, 1, '6');
  f.tint(box(30, 97, 110, 2), { 4: '5' }).tint(box(48, 99, 70, 2), { 4: '5' });
  paper(f, 70, 97, 26, 3, 'P');
  paper(f, 102, 97, 24, -1, 'P');
  f.line(129, 103, 136, 97, '0', 2).line(129, 102, 136, 96, '6').px(128, 103, '7').rect(75, 102, 9, 1, 'a').rect(107, 102, 9, 1, 'a');
  f.rect(140, 97, 12, 6, 'P').rect(140, 97, 12, 1, 'S').rect(140, 103, 12, 1, '0').rect(144, 99, 4, 2, '6');
  glass(f, 42, 90);
  glass(f, 236, 90);
  paper(f, 262, 97, 30, -3, 'P');
  f.rect(306, 96, 26, 7, 'a').rect(306, 96, 26, 1, 'b').rect(306, 103, 26, 1, '0').rect(312, 99, 12, 1, '6');
  return [
    { plane: 'back', canvas: c },
    { plane: 'front', canvas: f },
  ];
}

export const CONTRACT_TABLE: SceneArt = {
  palette: {
    0: '#0b0b13', 1: '#17141b', 2: '#282023', 3: '#40302e', 4: '#643b28', 5: '#9b6140', 6: '#deac66', 7: '#fbf2dc', 8: '#aeb0bb',
    9: '#0f1931', a: '#1f3154', b: '#40608c', c: '#1a5239', d: '#22653f', f: '#645250',
    n: '#8a5846', o: '#c98f6e', O: '#eabb95',
    H: '#0b0b13', h: '#40302e',
  },
  paint,
};
