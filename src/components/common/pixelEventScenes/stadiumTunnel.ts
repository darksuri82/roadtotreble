import { playerBack, SHORTS, SUBJECT_HANDS, SUBJECT_INKS } from './figures';
import type { KitInks } from './figures';
import { oval, PixelCanvas, poly } from './pixelCanvas';
import { scatter } from './sceneTypes';
import type { SceneArt, SceneLayer } from './sceneTypes';

/** Two teams lined up in the tunnel; at the far end the stand is burning flares. The walls and the stand are the hosts'. */
const W = 360;
const H = 144;
const IN = { x0: 98, x1: 262, y0: 26, y1: 98 };

type Flares = ReadonlyArray<readonly [number, number]>;
/** where the flares burn in the stand */
const FLARES: Flares = [[128, 53], [146, 58], [214, 57], [233, 52]];
/** two managers stand where the inner two would burn: between them, so that no flare sits on a head */
const FLARES_APART: Flares = [[122, 53], [172, 58], [190, 54], [238, 52]];

type Puff = readonly [x: number, y: number, r: number];

/** a bank of smoke: every tone is laid over the whole bank, so single puffs never read as balls */
function smoke(c: PixelCanvas, puffs: readonly Puff[], inks: readonly string[], lift = 0.3) {
  inks.forEach((ink, k) => {
    const shrink = 1 - k * 0.27;
    for (const [x, y, r] of puffs) c.fill(oval(x + ((k % 2) * 2 - 1) * r * 0.12, y + k * r * lift, r * 1.35 * shrink, r * 0.8 * shrink), ink);
  });
}

/** clips a painter to the tunnel mouth */
function outside(paint: (o: PixelCanvas) => void): PixelCanvas {
  const o = new PixelCanvas(W, H);
  paint(o);
  const clip = new PixelCanvas(W, H);
  for (let y = IN.y0; y < IN.y1; y++) for (let x = IN.x0; x < IN.x1; x++) if (o.at(x, y)) clip.px(x, y, o.at(x, y));
  return clip;
}

function flare(c: PixelCanvas, x: number, y: number) {
  c.fill(oval(x + 0.5, y + 0.5, 6.5, 6), 'c').fill(oval(x + 0.5, y + 0.5, 4.4, 4), 'd').fill(oval(x + 0.5, y + 0.5, 2.2, 2.2), 'e');
  c.rect(x, y - 5, 1, 11, 'e').rect(x - 5, y, 11, 1, 'e').rect(x, y + 6, 1, 5, '4');
}

/** `meeting`: two managers wait in front, on our ground or on theirs. The hosts never change, so their shirt is also the colour of the walls. */
function paint(detail?: 'headphones' | 'heels', meeting?: 'ours' | 'theirs'): SceneLayer[] {
  const host = meeting === 'theirs' ? { shade: 'q', base: 'Q', trim: 'T' } : { shade: 'p', base: 'P', trim: 'S' };
  const flares = meeting ? FLARES_APART : FLARES;
  const c = new PixelCanvas(W, H);
  c.rect(0, 0, W, H, '1');
  // outside: night, smoke, stand, pitch
  c.blit(outside((o) => {
    o.rect(IN.x0, IN.y0, 164, 72, '0');
    smoke(o, [[104, 34, 12], [122, 30, 14], [142, 35, 11], [160, 29, 12], [196, 31, 12], [214, 35, 11], [234, 29, 15], [256, 34, 13], [130, 42, 9], [228, 42, 9]], ['1', 'a']);
    // stand: heads over shoulders, row behind row, darker away from the flares
    o.rect(IN.x0, 46, 164, 31, '1');
    for (let r = 0; r < 7; r++)
      for (let i = 0; i < 44; i++) {
        const x = IN.x0 - 2 + i * 4 + (r % 2) * 2;
        const y = 45 + r * 5;
        const near = Math.min(...flares.map(([fx, fy]) => Math.abs(fx - x) + Math.abs(fy - y) * 1.6));
        const body = near < 16 ? ['c', host.base, 'b', 'c'] : near < 30 ? ['b', host.base, 'a', 'b', host.shade] : ['a', host.shade, '2', 'a', host.base, '3'];
        o.rect(x, y + 2, 3, 3, body[scatter(i, r + 20, body.length)]).rect(x, y, 2, 2, near < 18 ? 'o' : near < 34 ? 'n' : '3');
        if (scatter(i, r + 60, 7) === 0) o.px(x - 1, y - 1, near < 30 ? 'o' : 'n').px(x + 3, y - 1, near < 30 ? 'o' : 'n').px(x - 1, y, 'n').px(x + 3, y, 'n');
      }
    // scarves held up along two rows
    for (const [x, y, n] of [[106, 65, 6], [226, 66, 6], [152, 70, 5]]) for (let i = 0; i < n; i++) o.rect(x + i * 5, y - (i % 2), 5, 2, i % 2 ? host.trim : host.base);
    const [fromLeft, fromRight]: Puff[][] = meeting
      ? [[[169, 49, 7], [162, 42, 8], [153, 35, 9]], [[193, 46, 7], [200, 40, 8], [208, 33, 9]]]
      : [[[141, 48, 8], [150, 41, 8], [159, 34, 9]], [[219, 47, 8], [210, 41, 8], [201, 34, 9]]];
    smoke(o, [[120, 45, 8], [111, 39, 9], [103, 33, 9], ...fromLeft], ['a', 'b', 'c'], 0.34);
    smoke(o, [[240, 44, 8], [249, 38, 9], [257, 32, 9], ...fromRight], ['a', 'b', 'c'], 0.34);
    for (const [x, y] of flares) flare(o, x, y);
  }), 0, 0);
  c.rect(IN.x0, 76, 164, 5, '0').rect(IN.x0, 77, 164, 3, host.base);
  for (let x = 102; x < 260; x += 22) c.rect(x, 78, 12, 1, host.trim);
  c.rect(IN.x0, 81, 164, 17, 'g');
  for (let i = 0; i < 6; i++) c.fill(poly([[100 + i * 30, 81], [114 + i * 30, 81], [112 + i * 34, 98], [94 + i * 34, 98]]), 'G');
  c.rect(IN.x0, 84, 164, 1, 'w').line(180, 85, 180, 97, 'w');
  c.fill(oval(180.5, 92, 26, 4.6), 'w');
  c.fill(oval(180.5, 92, 24, 3.6), 'g');

  // tunnel shell: walls, ceiling and floor all run to the same vanishing point
  c.fill(poly([[0, -26], [IN.x0, IN.y0], [IN.x0, IN.y1], [0, 146]]), '2').fill(poly([[W, -26], [IN.x1, IN.y0], [IN.x1, IN.y1], [W, 146]]), '2');
  c.fill(poly([[0, -26], [W, -26], [IN.x1, IN.y0], [IN.x0, IN.y0]]), '1');
  c.fill(poly([[0, 146], [IN.x0, IN.y1], [IN.x1, IN.y1], [W, 146]]), '2');
  for (const s of [0, 1]) {
    const x = (v: number) => (s ? W - v : v);
    c.fill(poly([[x(0), 40], [x(98), 55], [x(98), 62], [x(0), 57]]), host.base).fill(poly([[x(0), 57], [x(98), 62], [x(98), 64], [x(0), 61]]), host.trim);
    c.fill(poly([[x(0), 104], [x(98), 86], [x(98), 98], [x(0), 146]]), '1');
    // ribs, closer together towards the exit
    for (const [v, t] of [[2, 6], [38, 5], [64, 4], [82, 3], [94, 4]]) {
      const top = Math.round(-26 + (52 * v) / 98);
      const bottom = Math.round(146 - (48 * v) / 98);
      const left = s ? W - v - t : v;
      c.rect(left, top, t, bottom - top, '0').rect(left + (s ? 0 : t - 1), top, 1, bottom - top, v > 60 ? 'c' : 'b');
      if (t > 3) c.rect(left + (s ? 1 : t - 2), top, 1, bottom - top, '3');
    }
  }
  c.rect(IN.x0 - 2, IN.y0 - 2, 168, 3, '0').rect(IN.x0, IN.y0, 164, 1, 'd');
  // strip lights and exit sign
  c.fill(poly([[60, 4], [108, 21], [112, 21], [70, 4]]), '5').fill(poly([[300, 4], [252, 21], [248, 21], [290, 4]]), '5');
  // light from the pitch running down the wet floor, one broken column per flare
  c.fill(poly([[IN.x0, 98], [IN.x1, 98], [300, H], [60, H]]), '3');
  c.fill(poly([[116, 98], [244, 98], [276, H], [84, H]]), 'a');
  for (const [fx] of flares) {
    const lean = (fx - 180) * 0.011;
    for (let y = 99; y < H; y += 1) {
      const w = 13 - scatter(y, fx, 7) - Math.floor((y - 98) / 9);
      const x = Math.round(fx + lean * (y - 98) + scatter(y, fx + 1, 5) - 2);
      if (w < 2 || scatter(y, fx + 2, 4) === 0) continue;
      c.rect(x - w, y, w * 2, 1, 'b');
      if (y % 2) c.rect(x - (w >> 1), y, w, 1, scatter(y, fx + 3, 5) ? 'c' : 'd');
    }
  }
  c.rect(170, 98, 21, 3, 'b').rect(172, 102, 16, 1, 'b').rect(168, 105, 22, 1, 'b').rect(174, 109, 13, 1, 'b').rect(170, 114, 20, 1, 'b');
  c.rect(IN.x0, 98, 164, 1, 'd');

  // the two lines, heads on one eye level
  const home: KitInks = { shirt: ['p', 'P', '+'], shorts: SHORTS, socks: ['p', 'P', '+'], boot: '5', sole: 'w' };
  const away: KitInks = { shirt: ['q', 'Q', 'R'], shorts: ['i', 'j', 'Y'], socks: ['q', 'Q', 'R'], boot: 'd', sole: 'w' };
  const line: Array<[number, number, number, string, string]> = [[10, 113, 57, '9', '8'], [13, 82, 55, '6', '3'], [17, 40, 52, '4', '5']];
  for (const [u, x, y, l1, r1] of line) {
    // the nearest of ours is the player the talk is about, when there is one
    const front = u === 17;
    const heelsUp = detail === 'heels' ? Math.round(u * 0.24) : 0;
    const l = playerBack(u, home, 1, l1, 'N', { palms: front ? SUBJECT_HANDS : undefined, heelsUp });
    const r = playerBack(u, away, -1, r1, '#');
    c.fill(oval(x, y + u * 5.2, u * 1.2, u * 0.25), '0').fill(oval(W - x, y + u * 5.2, u * 1.2, u * 0.25), '0');
    c.blit(l, Math.round(x - l.width / 2), y - heelsUp, front ? { inks: SUBJECT_INKS } : undefined);
    c.blit(r, Math.round(W - x - r.width / 2), y);
  }

  // just taken off: the band lies round his neck, a cup on each collarbone
  if (detail === 'headphones') {
    c.rect(33, 68, 14, 3, '0').rect(34, 68, 12, 1, '5');
    for (const x of [29, 46]) c.rect(x, 66, 6, 8, '0').rect(x + 1, 67, 4, 6, '4').rect(x + 1, 67, 1, 6, '5');
  }

  const glows = [[flares[0], flares[3]], [flares[1], flares[2]]].map((pair) => {
    const g = new PixelCanvas(W, H);
    for (const [x, y] of pair) g.fill(oval(x + 0.5, y + 0.5, 6.4, 6), 'd').fill(oval(x + 0.5, y + 0.5, 4, 3.8), 'e');
    return g;
  });
  return [
    { plane: 'back', canvas: c },
    { plane: 'back', canvas: glows[0], motion: 'hero-pixel-twinkle' },
    { plane: 'back', canvas: glows[1], motion: 'hero-pixel-twinkle-delayed' },
  ];
}

const PALETTE = {
  0: '#080911', 1: '#121522', 2: '#1c2133', 3: '#2f364d', 4: '#5b647e', 5: '#aab2c4',
  a: '#3a1422', b: '#6b1f2a', c: '#b23a34', d: '#ee7a4e', e: '#ffe9b4',
  g: '#1a5138', G: '#25694a', w: '#eef2ec',
  n: '#6d4038', o: '#b67c60', O: '#ee7a4e', H: '#080911', h: '#b23a34',
  u: '#6d4038', v: '#b67c60', W: '#ee7a4e', x: '#080911', z: '#b23a34',
  // the other team in plain grey, until the event says who it is
  q: '#2f364d', Q: '#5b647e', R: '#aab2c4', '#': '#080911', i: '#121522', j: '#1c2133', Y: '#5b647e',
} as const;

export const STADIUM_TUNNEL: SceneArt = { palette: PALETTE, paint: () => paint() };
export const STADIUM_TUNNEL_MEETING: Readonly<Record<'ours' | 'theirs', SceneArt>> = {
  ours: { palette: PALETTE, paint: () => paint(undefined, 'ours') },
  theirs: { palette: PALETTE, paint: () => paint(undefined, 'theirs') },
};
export const STADIUM_TUNNEL_HEADPHONES: SceneArt = { palette: PALETTE, paint: () => paint('headphones') };
export const STADIUM_TUNNEL_HEELS_UP: SceneArt = { palette: PALETTE, paint: () => paint('heels') };
