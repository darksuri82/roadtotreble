import { HEAD_SIDE, playerBack, SHORTS } from '../pixelEventScenes/figures';
import type { KitInks } from '../pixelEventScenes/figures';
import { capsule, oval, PixelCanvas, poly } from '../pixelEventScenes/pixelCanvas';
import { scatter } from '../pixelEventScenes/sceneTypes';
import type { SceneLayer } from '../pixelEventScenes/sceneTypes';
import { atVenues, BALL_BIG, grass, H, HOST_INKS, lamps, only, OUR_SHIRT, THEIR_SHIRT, THEIR_SHORTS, W } from './stage';
import type { Venue } from './stage';

/** Before a decider: both teams wait in the tunnel, the two managers meet in the light of the pitch. */
const IN = { x0: 108, x1: 252, y0: 27, y1: 110 };
const VX = 180;
const VY = 80;

/** a point on the ray from the vanishing point through (x, y), `k` times as far out */
const out = (x: number, y: number, k: number): readonly [number, number] => [VX + (x - VX) * k, VY + (y - VY) * k];

/** where our people end and theirs begin in the stand across the pitch */
const BORDER: Readonly<Record<Venue, number>> = { home: 228, away: 132, neutral: VX };

function pitchside(venue: Venue): PixelCanvas {
  const o = new PixelCanvas(W, H);
  const host = HOST_INKS[venue];
  const border = BORDER[venue];
  o.rect(0, 0, W, 60, '1');
  // haze of the floodlights over the far stand, in steps
  o.fill(oval(VX, 44, 92, 34), '2').fill(oval(VX, 48, 66, 25), '3').fill(oval(VX, 52, 44, 17), '4');
  for (let i = 0; i < 26; i++) o.rect(104 + scatter(i, 3, 150), 30 + scatter(i, 4, 20), 4 + scatter(i, 5, 9), 1, i % 2 ? '2' : '3');
  for (const x of [120, 214]) {
    o.fill(oval(x + 13, 40, 24, 12), '4').fill(oval(x + 13, 40, 18, 8), '5');
    o.rect(x + 11, 45, 4, 20, '1');
    lamps(o, x, 35, 5, 2, '1', '5', '6');
  }
  // far stand: roof edge, its lights, then heads over shoulders, darker under the roof
  o.fill(poly([[100, 57], [150, 51], [210, 51], [260, 57], [260, 90], [100, 90]]), '0');
  o.fill(poly([[100, 56], [150, 50], [210, 50], [260, 56], [260, 59], [210, 53], [150, 53], [100, 59]]), '5');
  for (let r = 0; r < 8; r++)
    for (let i = 0; i < 56; i++) {
      const x = 100 + i * 3 + (r % 2);
      const y = 57 + r * 3;
      if (y < 56 + Math.max(0, Math.abs(x - VX) - 30) * 0.12) continue;
      const ours = x < border;
      if (Math.abs(x - border) < 4) {
        o.rect(x, y, 3, 3, r % 2 ? '1' : '2');
        continue;
      }
      const tone = scatter(i, r + 11, 8);
      o.rect(x, y + 1, 3, 2, tone < 4 ? (r < 2 ? (ours ? 'p' : 'q') : tone < 2 ? (ours ? 'P' : 'Q') : ours ? 'p' : 'q') : tone < 6 ? '1' : '3');
      o.rect(x, y, 2, 1, r < 2 ? '2' : tone % 3 === 0 ? 'o' : 'n');
    }
  // flags over the rows
  for (const [x, y, trim] of [[118, 62, 0], [139, 66, 1], [158, 60, 0], [206, 61, 0], [221, 66, 1], [239, 62, 0]] as const) {
    const k = x < border ? (trim ? 'S' : 'P') : trim ? 'T' : 'Q';
    o.rect(x, y, 1, 9, '1').rect(x + 1, y, 8, 4, k).rect(x + 6, y + 1, 3, 4, k).rect(x + 1, y + 3, 5, 1, '1');
  }
  o.rect(100, 84, 160, 5, '0').rect(100, 85, 160, 3, '3');
  for (let x = 104; x < 258; x += 17) o.rect(x, 86, 10, 1, venue === 'neutral' ? (x < VX ? 'P' : 'Q') : host.base);
  grass(o, 89, VX, 40, 24, 'g', 'G', IN.y1);
  o.rect(100, 92, 160, 1, '6').fill(oval(VX, 99, 34, 5), '6').fill(oval(VX, 99, 32, 4), 'G').rect(VX, 93, 1, 17, '6');
  o.tint(oval(VX, 100, 58, 9), { g: 'G' });
  const clip = new PixelCanvas(W, H);
  for (let y = IN.y0; y < IN.y1; y++) for (let x = IN.x0; x < IN.x1; x++) clip.px(x, y, o.at(x, y));
  return clip;
}

const kitOf = (shirt: KitInks['shirt'], shorts: KitInks['shorts']): KitInks => ({ shirt, shorts, socks: shirt, boot: '3', sole: '5' });

/** the back of a head: only the side towards the pitch catches light */
function crown(f: PixelCanvas, u: number, side: -1 | 1): void {
  const c = f.width / 2;
  const head = oval(c, u * 0.52, u * 0.46, u * 0.52);
  f.fill(head, 'H');
  f.fill(only(head, (x, y) => !head.has(x + side, y) && y > u * 0.18), '5');
  f.fill(only(head, (x, y) => head.has(x + side, y) && !head.has(x + side * 3, y) && y > u * 0.12), 'h');
  for (let k = 0; k < u / 3; k++) f.rect(Math.round(c - u * 0.26 + scatter(k, 71, Math.round(u * 0.5))), Math.round(u * (0.2 + k * 0.08)), 1, 2, '2');
}

/** head turned to the man in the other line */
function glance(f: PixelCanvas, u: number, side: -1 | 1): void {
  const x = Math.round(f.width / 2 - 6.5);
  f.fill(oval(f.width / 2, u * 0.52, u * 0.5, u * 0.56), '0');
  f.art(x, Math.round(u * 0.52 - 8), HEAD_SIDE.slice(0, 13), { flip: side < 0, inks: { H: '0', h: '2', O: 'o' } });
}

function paint(venue: Venue): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  c.rect(0, 0, W, H, '1');
  c.blit(pitchside(venue), 0, 0);
  const wall = { l: IN.x0, r: IN.x1 };
  const ceiling = poly([[...out(wall.l, IN.y0, 4)], [...out(wall.r, IN.y0, 4)], [wall.r, IN.y0], [wall.l, IN.y0]]);
  const floor = poly([[...out(wall.l, IN.y1, 4)], [...out(wall.r, IN.y1, 4)], [wall.r, IN.y1], [wall.l, IN.y1]]);
  c.fill(ceiling, '0');
  for (const s of [-1, 1]) {
    const x = s < 0 ? wall.l : wall.r;
    c.fill(poly([[x, IN.y0], [...out(x, IN.y0, 4)], [...out(x, IN.y1, 4)], [x, IN.y1]]), '1');
  }
  // painted brick: courses run to the vanishing point, joints get closer together towards the pitch
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? wall.l : wall.r;
    for (let r = 0; r <= 12; r++) {
      const y = IN.y0 + (r * (IN.y1 - IN.y0)) / 12;
      const [ex, ey] = out(x0, y, 3);
      c.line(x0, Math.round(y), Math.round(ex), Math.round(ey), '0');
    }
    for (let k = 0; k < 15; k++) {
      const z = 1.05 + k * k * 0.0105 + k * 0.05;
      for (let r = 0; r < 12; r++) {
        if ((r + k) % 2) continue;
        const [jx, a] = out(x0, IN.y0 + (r * (IN.y1 - IN.y0)) / 12, z);
        const [, b] = out(x0, IN.y0 + ((r + 1) * (IN.y1 - IN.y0)) / 12, z);
        c.rect(Math.round(jx), Math.round(a), 1, Math.round(b) - Math.round(a), '0');
      }
    }
    // a handful of bricks came out paler
    for (let i = 0; i < 34; i++) {
      const z = 1.05 + scatter(i, 40 + s, 130) / 100;
      const r = scatter(i, 44 + s, 12);
      const [ax, ay] = out(x0, IN.y0 + ((r + 0.2) * (IN.y1 - IN.y0)) / 12, z);
      const [bx, by] = out(x0, IN.y0 + ((r + 0.8) * (IN.y1 - IN.y0)) / 12, z + 0.09);
      c.fill(poly([[ax, ay], [bx, ay], [bx, by], [ax, by]]), '2');
    }
    // the light of the pitch climbs the last metres of the wall
    const lit = (z: number) => poly([[x0, IN.y0], [...out(x0, IN.y0, z)], [...out(x0, IN.y1, z)], [x0, IN.y1]]);
    c.tint(lit(1.75), { 1: '2', 2: '3', 0: '1' }).tint(lit(1.35), { 2: '3', 3: '4', 1: '2' }).tint(lit(1.12), { 3: '4', 4: '5', 2: '3' });
    // handrail
    const [hx, hy] = out(x0, 88, 3);
    c.line(x0, 88, Math.round(hx), Math.round(hy), '0', 4).line(x0, 87, Math.round(hx), Math.round(hy) - 1, '4', 2).line(x0, 87, Math.round(hx), Math.round(hy) - 1, '5');
  }
  // ceiling: beams and two pipes
  for (const z of [1.08, 1.26, 1.52, 1.9, 2.5]) {
    const [ax, ay] = out(wall.l, IN.y0, z);
    const [bx] = out(wall.r, IN.y0, z);
    c.rect(Math.round(ax), Math.round(ay) - 2, Math.round(bx - ax), 3, '1').rect(Math.round(ax), Math.round(ay) + 1, Math.round(bx - ax), 1, z < 1.4 ? '4' : '3');
  }
  for (const x of [150, 206]) {
    const [ax, ay] = out(x, IN.y0, 2.2);
    c.line(x, IN.y0, Math.round(ax), Math.round(ay), '3', 3).line(x, IN.y0, Math.round(ax), Math.round(ay), '4');
  }
  // floor: rubber mat, wet from the pitch, light in steps
  c.fill(floor, '1');
  const mat = (k: number) => poly([[IN.x0 + 14 - k, IN.y1], [IN.x1 - 14 + k, IN.y1], [IN.x1 + 32 + k * 2, H], [IN.x0 - 32 - k * 2, H]]);
  c.fill(mat(6), '2').fill(mat(0), '3').fill(poly([[144, IN.y1], [216, IN.y1], [234, H], [126, H]]), '4');
  for (let i = 0; i < 150; i++) {
    const y = IN.y1 + 1 + scatter(i, 61, H - IN.y1 - 1);
    const x = 78 + scatter(i, 62, 204);
    const up: Record<string, string> = { 2: '3', 3: i % 3 ? '4' : '2', 4: i % 4 ? '5' : '3' };
    const ink = up[c.at(x, y)];
    if (ink) c.rect(x, y, 2 + scatter(i, 63, 6), 1, ink);
  }
  // frame of the way out
  c.rect(IN.x0 - 3, IN.y0 - 3, IN.x1 - IN.x0 + 6, 3, '0').rect(IN.x0, IN.y0, IN.x1 - IN.x0, 1, '5');
  c.rect(IN.x0 - 3, IN.y0 - 3, 3, IN.y1 - IN.y0 + 4, '0').rect(IN.x1, IN.y0 - 3, 3, IN.y1 - IN.y0 + 4, '0').rect(IN.x0, IN.y0, 1, IN.y1 - IN.y0, '5').rect(IN.x1 - 1, IN.y0, 1, IN.y1 - IN.y0, '5');
  c.rect(IN.x0, IN.y1, IN.x1 - IN.x0, 1, '6');

  // match ball on its stand, right between them
  c.fill(oval(VX, 121, 10, 2), '1');
  c.form(poly([[177, 109], [183, 109], [184, 121], [176, 121]]), ['2', '4', '5'], { cut: '0' });
  c.rect(174, 107, 12, 2, '6').rect(174, 109, 12, 1, '0').rect(174, 121, 12, 1, '0').rect(175, 120, 10, 1, '4');
  c.art(176, 99, BALL_BIG);

  // the two lines, heads on one eye level; long shadows come towards us
  const line: ReadonlyArray<readonly [number, number, string, string, boolean]> = [[9, 121, '9', '8', false], [11, 101, '4', '6', false], [14, 72, '6', '3', true], [18, 27, '5', '4', false]];
  for (const [u, x, l, r, turned] of line) {
    const y = Math.round(VY - u * 0.62);
    const foot = y + u * 5.25;
    for (const s of [-1, 1] as const) {
      const at = s < 0 ? x : W - x;
      const f = playerBack(u, s < 0 ? kitOf(OUR_SHIRT, SHORTS) : kitOf(THEIR_SHIRT, THEIR_SHORTS), s < 0 ? 1 : -1, s < 0 ? l : r, s < 0 ? 'L' : 'Z');
      if (turned) glance(f, u, s < 0 ? 1 : -1);
      else crown(f, u, s < 0 ? 1 : -1);
      c.tint(poly([[at - u * 0.7, foot - 2], [at + u * 0.7, foot - 2], [at + u * 0.7 + s * 26, foot + 26], [at - u * 0.9 + s * 26, foot + 26]]), { 2: '1', 3: '1', 4: '2', 5: '3', 1: '0' });
      c.fill(oval(at, foot, u * 1.05, u * 0.2), '0');
      c.blit(f, Math.round(at - f.width / 2), y);
    }
  }
  // shadows of the managers
  for (const s of [-1, 1]) c.tint(only(capsule(VX + s * 15, 134, 8, VX + s * 24, 152, 13), (_, y) => y > 131), { 4: '2', 5: '3', 3: '1', 2: '1' }).fill(oval(VX + s * 15, 134, 11, 2), '0');

  const glow = new PixelCanvas(W, H);
  for (const x of [120, 214]) lamps(glow, x, 35, 5, 2, '5', '6', '6');
  return [
    { plane: 'back', canvas: c },
    { plane: 'back', canvas: glow, motion: 'hero-pixel-twinkle-slow' },
  ];
}

const PALETTE = {
  0: '#070a12', 1: '#0f1728', 2: '#1b2842', 3: '#2f4364', 4: '#56749a', 5: '#a9c4da', 6: '#f6f8ee',
  g: '#1d5c42', G: '#2f7d58',
  n: '#74483d', o: '#bf8767', O: '#bf8767', H: '#070a12', h: '#2f4364',
} as const;

export const RIVALRY_TUNNEL = atVenues(PALETTE, paint);
