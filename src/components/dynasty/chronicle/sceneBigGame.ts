import { playerBack } from '../../common/pixelEventScenes/figures';
import type { KitInks } from '../../common/pixelEventScenes/figures';
import { box, capsule, join, oval, PixelCanvas, poly } from '../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../common/pixelEventScenes/sceneTypes';
import type { Shape } from '../../common/pixelEventScenes/pixelCanvas';
import type { SceneArt, SceneLayer } from '../../common/pixelEventScenes/sceneTypes';
import { dither, H, speckle, W, within } from './chronicleKit';

/**
 * The big night in a full bowl. When the cup was won: one spot straight down on it, gold paper in the air, the man
 * who scored in front of it. Otherwise only the goal he put the ball in, and the lamps on him.
 */
const CUP_X = 236;
/** where the side beams cross when there is no cup */
const SCORER_X = 134;
const PAPER = ['c', 'P', 'd', 'S', 'c', 'P'] as const;
const LIFT = { 0: '1', 1: '2', 2: '3', 3: '4' } as const;

const roofY = (x: number) => 23 - 19 * ((x - 180) / 180) ** 2;
const footY = (x: number) => 82 + 9 * ((x - 180) / 180) ** 2;

/** two-handled cup, 44 wide and 58 tall, standing on (cx, y) */
function cup(c: PixelCanvas, cx: number, y: number) {
  const gold = ['b', 'c', 'd'] as const;
  for (const s of [-1, 1]) {
    const o = oval(cx + s * 19, y - 39, 9, 12);
    const i = oval(cx + s * 18.5, y - 40, 5.4, 8);
    c.form({ ...o, has: (px, py) => o.has(px, py) && !i.has(px, py) }, gold, { cut: '0', rim: 1, core: 1 });
    c.form(oval(cx + s * 25.5, y - 48, 2, 2), gold, { cut: '0', rim: 1, core: 1 });
  }
  c.form(poly([[cx - 13, y - 6], [cx + 13, y - 6], [cx + 15, y], [cx - 15, y]]), ['0', '1', '3'], { cut: '0', rim: 1, core: 3 });
  c.rect(cx - 9, y - 4, 18, 3, 'b').rect(cx - 9, y - 4, 13, 1, 'd');
  c.form(poly([[cx - 10, y - 9], [cx + 10, y - 9], [cx + 12, y - 6], [cx - 12, y - 6]]), gold, { cut: '0', rim: 1, core: 3 });
  c.form(join(capsule(cx, y - 24, 3, cx, y - 10, 4.4), oval(cx, y - 17, 5.4, 2.6)), gold, { cut: '0', rim: 1, core: 2 });
  c.form(poly([[cx - 18, y - 56], [cx + 18, y - 56], [cx + 17, y - 42], [cx + 12, y - 30], [cx + 4, y - 23], [cx - 4, y - 23], [cx - 12, y - 30], [cx - 17, y - 42]]), gold, { cut: '0', rim: 2, core: 6 });
  // polished metal: a hard highlight, the dark pitch mirrored low, an engraved band
  c.rect(cx - 12, y - 52, 3, 14, 'd').rect(cx - 11, y - 38, 3, 4, 'd').rect(cx - 8, y - 52, 1, 18, 'd').rect(cx + 9, y - 50, 2, 13, 'a').rect(cx + 5, y - 33, 4, 2, 'a');
  c.fill(poly([[cx - 10, y - 31], [cx + 9, y - 33], [cx + 3, y - 25], [cx - 4, y - 25]]), 'b');
  c.rect(cx - 16, y - 46, 33, 1, 'b').rect(cx - 16, y - 41, 32, 1, 'b');
  for (let k = -14; k < 14; k += 4) c.rect(cx + k, y - 44, 2, 2, k < -4 ? 'a' : 'b');
  c.fill(oval(cx, y - 56, 19, 3.6), '0').fill(oval(cx, y - 56.5, 18.4, 3), 'd').fill(oval(cx + 0.5, y - 56, 15.5, 1.9), 'a').rect(cx - 6, y - 56, 16, 1, 'b');
  // ribbons of the winners on both handles
  for (const s of [-1, 1]) {
    c.form(join(capsule(cx + s * 24, y - 30, 1.5, cx + s * 27, y - 16, 1.7), capsule(cx + s * 27, y - 16, 1.7, cx + s * 23, y - 5, 1.5)), ['p', 'P', '+'], { cut: '0', rim: 1, core: 0 });
    c.form(join(capsule(cx + s * 21, y - 29, 1.4, cx + s * 21, y - 12, 1.5)), ['s', 'S', 'S'], { cut: '0', rim: 1, core: 0 });
  }
}

/** the winners' stage with the cup on its plinth, and the paper that has already come down round it */
function ceremony(c: PixelCanvas) {
  // round stage, two steps, a plinth with the club's cloth
  c.fill(oval(CUP_X + 2, 128, 66, 10), '0');
  const step = (cy: number, rx: number, ry: number, h: number) => {
    c.fill(join(oval(CUP_X, cy + h, rx, ry), box(CUP_X - rx, cy, rx * 2, h)), '0');
    c.form(join(oval(CUP_X, cy + h - 1, rx - 1, ry - 0.6), box(CUP_X - rx + 1, cy, rx * 2 - 2, h - 1)), ['1', '2', '3'], { rim: 1, core: 10 });
    c.fill(oval(CUP_X, cy, rx, ry), 'c').fill(oval(CUP_X, cy + 0.7, rx - 1, ry - 0.6), '3').tint(oval(CUP_X, cy, rx * 0.86, ry * 0.8), { 3: '4' }).tint(oval(CUP_X - 2, cy, rx * 0.68, ry * 0.62), { 4: '5' });
    for (let k = 0; k < 14; k++) c.rect(CUP_X - rx + 5 + Math.round((k * (rx * 2 - 10)) / 13), cy + h - 2 + Math.round(ry * Math.sqrt(1 - ((k - 6.5) / 8.4) ** 2)) - 1, 2, 1, 'c');
  };
  step(118, 58, 8, 6);
  step(110, 40, 6, 5);
  c.fill(oval(CUP_X + 6, 111, 24, 3.4), '1');
  c.form(poly([[CUP_X - 17, 84], [CUP_X + 17, 84], [CUP_X + 19, 111], [CUP_X - 19, 111]]), ['p', 'P', '+'], { cut: '0', rim: 1, core: 8 });
  for (const x of [-12, -4, 5, 13]) c.line(CUP_X + x, 90, CUP_X + x + (x < 0 ? -1 : 1), 109, 'p');
  c.rect(CUP_X - 18, 106, 37, 2, 'c').rect(CUP_X + 8, 106, 10, 2, 'b');
  for (let k = -17; k < 19; k += 3) c.rect(CUP_X + k, 109, 1, 3, k < 6 ? 'c' : 'b');
  c.fill(poly([[CUP_X - 6, 91], [CUP_X + 6, 91], [CUP_X + 6, 98], [CUP_X, 103], [CUP_X - 6, 98]]), 'S').fill(poly([[CUP_X - 4, 93], [CUP_X + 4, 93], [CUP_X + 4, 97], [CUP_X, 101], [CUP_X - 4, 97]]), 'p');
  c.rect(CUP_X - 20, 81, 40, 4, '0').rect(CUP_X - 19, 81, 38, 3, '5').rect(CUP_X - 19, 81, 38, 1, '6').rect(CUP_X + 8, 82, 11, 2, '4');
  cup(c, CUP_X, 81);

  // paper that has already come down
  for (let i = 0; i < 90; i++) {
    const x = scatter(i, 61, W);
    const y = 98 + scatter(i, 62, 45);
    c.rect(x, y, 3, 1, PAPER[i % 6]).px(x + 1, y + 1, 'g');
  }
}

const BALL = ['..6666...', '.660066..', '66600665.', '666666005', '600666005', '600666655', '.6660655.', '..60055..', '...555...'];

/** the goal behind him, square to us: 144 wide, the ball still pushing the net out */
function goal(c: PixelCanvas) {
  const [x0, x1, top, foot] = [204, 348, 60, 109] as const;
  const [bx0, bx1, btop, bfoot] = [214, 338, 68, 102] as const;
  // shadow of frame and net on the grass
  c.tint(poly([[bx0, bfoot], [bx1, bfoot], [x1 + 8, foot + 3], [x0 + 8, foot + 3]]), { i: 'G', G: 'g' });
  const mesh = (to: string, area: Shape, step: number, lean: number) => {
    for (let y = area.y0; y <= area.y1; y++)
      for (let x = area.x0; x <= area.x1; x++) if (area.has(x, y) && ((x + y * lean) % step === 0 || (((x - y * lean) % step) + step) % step === 0)) c.px(x, y, to);
  };
  const back = box(bx0, btop, bx1 - bx0, bfoot - btop);
  mesh('4', back, 6, 1);
  for (const [a, b] of [[x0, bx0], [x1, bx1]] as const) {
    mesh('3', poly([[a, top], [b, btop], [b, bfoot], [a, foot]]), 5, 1);
    c.line(a, top, b, btop, '5').line(b, btop, b, bfoot, '4').line(a, foot, b, bfoot, '4');
  }
  mesh('3', poly([[x0, top], [x1, top], [bx1, btop], [bx0, btop]]), 5, 2);
  c.rect(bx0, btop, bx1 - bx0, 1, '4').rect(bx0, bfoot, bx1 - bx0, 1, '5');
  // the bulge, its threads pulled tight round the ball
  c.tint(oval(304, 92, 19, 14), { 4: '5' }).tint(oval(304, 92, 11, 9), { 5: '6' });
  c.fill(oval(304.5, 92.5, 5.4, 5.4), '0').art(300, 88, BALL);
  // posts and bar, lit from the left
  for (const x of [x0, x1]) c.rect(x - 3, top - 1, 6, foot - top + 3, '0').rect(x - 2, top, 4, foot - top + 1, '5').rect(x - 2, top, 2, foot - top + 1, '6');
  c.rect(x0 - 3, top - 4, x1 - x0 + 6, 6, '0').rect(x0 - 2, top - 3, x1 - x0 + 4, 4, '5').rect(x0 - 2, top - 3, x1 - x0 + 4, 2, '6');
}

/** the camera on the touchline that has him in its lens; near us, only its edges lit */
function televisionCamera(f: PixelCanvas) {
  f.form(poly([[14, 126], [30, 126], [40, 150], [2, 150]]), ['0', '1', '3'], { cut: '0', rim: 1, core: 4, light: 1 });
  f.rect(12, 122, 21, 5, '0').rect(13, 123, 19, 3, '3').rect(13, 123, 19, 1, '5');
  f.form(poly([[-6, 92], [36, 92], [36, 122], [-6, 122]]), ['1', '2', '4'], { cut: '0', rim: 1, core: 6, light: 1 });
  f.rect(0, 97, 28, 1, '4').rect(0, 113, 28, 6, '1').rect(2, 115, 9, 2, '5').rect(14, 115, 4, 2, 'P').rect(20, 115, 4, 2, 'S');
  // matte box and the glass
  f.form(poly([[36, 97], [48, 97], [56, 91], [56, 122], [48, 116], [36, 116]]), ['0', '1', '3'], { cut: '0', rim: 1, core: 3, light: 1 }).rect(56, 90, 2, 33, '0').rect(56, 91, 1, 31, '5');
  // viewfinder on its arm, rain hood, the lamp that says it is live
  f.rect(4, 84, 4, 9, '0').rect(5, 84, 2, 9, '3').form(poly([[-6, 74], [20, 74], [20, 86], [-6, 86]]), ['1', '2', '4'], { cut: '0', rim: 1, core: 3, light: 1 }).rect(24, 87, 6, 6, '0').rect(25, 88, 4, 4, 'r').rect(25, 88, 2, 1, 'd');
}

function paint(won: boolean): SceneLayer[] {
  const c = new PixelCanvas(W, H);
  c.rect(0, 0, W, H, '0');
  // the bowl: rows spread towards the ends, a phone light here and there
  for (let r = 0; r < 13; r++)
    for (let i = 0; i < 92; i++) {
      const x = -2 + i * 4 + (r % 2) * 2;
      const t = r / 13;
      const y = Math.round(roofY(x) + 5 + (footY(x) - roofY(x) - 7) * t);
      const k = scatter(i, r + 5, 16);
      // nobody shines right behind the cup, so its edge stays clean
      const quiet = won && Math.hypot(x - CUP_X, (y - 46) * 1.1) < 48;
      c.rect(x, y + 1, 3, 4, k < 4 ? 'p' : k < 6 && r > 5 && !quiet ? 'P' : k < 7 && !quiet ? 's' : k < 11 ? '2' : '1').rect(x + 1, y, 2, 1, r > 7 ? 'n' : '3');
      if (!quiet && scatter(i, r + 25, 11) === 0) c.px(x + 1, y + 1, '6').px(x + 2, y + 1, '4');
    }
  // tier edge with its light strip
  for (let x = 0; x < W; x++) {
    const y = Math.round(roofY(x) + (footY(x) - roofY(x)) * 0.44);
    c.rect(x, y - 1, 1, 4, '0').px(x, y, x % 24 < 15 ? 'P' : 'S');
    const top = Math.round(roofY(x));
    c.rect(x, 0, 1, Math.max(0, top + 3), '0');
    if (top + 3 >= 0) c.px(x, top + 3, '4').px(x, top + 1, '2').px(x, top - 4, '2');
    if (x % 9 === 0) c.rect(x, Math.max(0, top - 4), 1, 6, '2');
  }
  // lamps under the roof edge
  for (let x = 14; x < W; x += 30) c.rect(x - 4, Math.round(roofY(x)) - 1, 9, 4, '0').rect(x - 3, Math.round(roofY(x)), 7, 2, '5').rect(x - 2, Math.round(roofY(x)), 5, 1, '6');
  // two long banners from the upper tier
  for (const [x, m, a] of [[56, 'P', 'S'], [318, 'S', 'P']] as const) {
    c.rect(x - 11, 26, 22, 39, '0').rect(x - 10, 26, 20, 38, m).rect(x - 10, 26, 20, 2, '5');
    c.fill(poly([[x - 6, 32], [x + 6, 32], [x + 6, 42], [x, 48], [x - 6, 42]]), a).rect(x - 10, 54, 20, 3, a).fill(poly([[x - 4, 34], [x + 4, 34], [x + 4, 41], [x, 45], [x - 4, 41]]), m).rect(x - 1, 35, 2, 7, a);
    c.tint(box(x + 5, 26, 5, 38), { P: 'p', S: 's' });
  }

  // boards, then the grass
  for (let x = 0; x < W; x++) {
    const y = Math.round(footY(x));
    c.rect(x, y - 1, 1, 9, '0').rect(x, y, 1, 6, (x + 6) % 40 < 26 ? 'p' : '2');
    if ((x + 6) % 40 > 3 && (x + 6) % 40 < 22) c.px(x, y + 2, 'c').px(x, y + 3, 'c');
    c.rect(x, y + 7, 1, H - y - 7, 'g');
  }
  for (let i = 0; i < 9; i += 2) c.tint(poly([[-10 + i * 42, 86], [32 + i * 42, 86], [42 + (i - 3.6) * 74, H], [-32 + (i - 3.6) * 74, H]]), { g: 'G' });
  speckle(c, [0, 92, W, 52], 150, 9, { g: 'G', G: 'g' }, 4);

  if (!won) {
    // goal line, the small box in front of it
    c.rect(150, 109, W - 150, 1, '5').line(186, 109, 172, 120, '5').line(172, 120, W, 120, '5').rect(172, 121, W - 172, 1, 'g');
  }

  // the team behind him, arms round each other
  const kit: KitInks = { shirt: ['p', 'P', 'P'], shorts: ['1', '2', '3'], socks: ['p', 'P', 'P'], boot: '5', sole: '6' };
  for (const [x, u, n] of won ? ([[22, 7, '3'], [39, 7, '6'], [56, 7, '4'], [73, 7, '9']] as const) : []) {
    c.fill(oval(x, 113.5, 10, 1.6), '0');
    c.blit(playerBack(u, kit, 1, n, 'N'), x - 12, 76, { inks: { H: x === 39 ? 'a' : '0', h: x === 39 ? 'b' : '2', O: 'o' } });
  }
  for (const x of won ? [30, 47, 64] : []) c.form(capsule(x - 5, 85.5, 1.5, x + 5, 85.5, 1.5), ['p', 'P', '+'], { cut: 'p', rim: 1, core: 0 }).rect(x + 4, 85, 2, 2, 'o');

  // light: two side beams cross behind the cup, one falls straight on it
  const CORE = { 0: '2', 1: '3', 2: '4', 3: '4', p: 'P', n: 'o' } as const;
  const focus = won ? CUP_X : SCORER_X;
  for (const [x, far] of [[47, 1], [328, -1]] as const) {
    c.tint(poly([[x - 8, 8], [x + 8, 8], [focus + 38, 108], [focus - 34, 108]]), LIFT);
    c.tint(dither(poly([[x - 4, 8], [x + 4, 8], [focus + 14 * far + 12, 104], [focus + 14 * far - 12, 104]]), 9), LIFT);
  }
  if (won) c.tint(poly([[CUP_X - 7, 18], [CUP_X + 7, 18], [CUP_X + 42, 116], [CUP_X - 42, 116]]), CORE);
  c.tint(oval(focus - 24, 122, 132, 20), { g: 'G' }).tint(oval(focus - 22, 124, 100, 15), { G: 'i', g: 'G' });
  if (won) ceremony(c);
  else goal(c);
  c.fill(poly([[122, 129], [146, 129], [108, 139], [76, 141]]), 'g').fill(oval(134, 131, 14, 2.4), '0');
  if (!won) for (const [x, y] of [[84, 121], [190, 124]] as const) c.fill(poly([[x - 8, y - 2], [x + 10, y - 2], [x - 18, y + 5], [x - 36, y + 6]]), 'g').fill(oval(x, y, 12, 2), '0');

  // still falling: small far away, bigger near the lens
  const fall = (to: PixelCanvas, n: number, salt: number, size: number, keep: (x: number, y: number) => boolean) => {
    for (let i = 0; i < n; i++) {
      const x = scatter(i, salt, W);
      const y = scatter(i, salt + 1, 112);
      if (!keep(x, y)) continue;
      const ink = PAPER[scatter(i, salt + 2, 6)];
      const turn = scatter(i, salt + 3, 3);
      if (turn === 0) to.rect(x, y, size + 1, 1, ink).rect(x + 1, y + 1, size, 1, ink);
      else if (turn === 1) to.rect(x, y, 1, size + 1, ink).rect(x + 1, y + 1, 1, size, ink);
      else to.rect(x, y, size, size, ink);
    }
  };
  const clearOfFace = (x: number, y: number) => Math.abs(x - 134) > 17 || y < 62;
  if (won) {
    fall(c, 130, 81, 1, (x, y) => !within(box(CUP_X - 24, 20, 48, 62), box(0, 0, W, H)).has(x, y));
    fall(c, 46, 101, 2, clearOfFace);
  }

  const f = new PixelCanvas(W, H);
  if (!won) televisionCamera(f);
  // paper cannons at the edge, still smoking
  for (const s of won ? [0, 1] : []) {
    const x = (v: number) => (s ? W - 1 - v : v);
    const tube = capsule(x(-4), 146, 9, x(17), 122, 7);
    f.form(tube, ['1', '2', '4'], { cut: '0', rim: 1, core: 4, light: s ? -1 : 1 });
    f.fill(within(tube, poly([[x(2), 128], [x(16), 140], [x(13), 144], [x(-2), 132]])), 'P').fill(within(tube, poly([[x(8), 121], [x(22), 133], [x(20), 136], [x(6), 124]])), 'c');
    f.form(oval(x(19), 119.5, 7, 5), ['1', '3', '4'], { cut: '0', rim: 1, core: 1, light: s ? -1 : 1 }).fill(oval(x(19) + 0.5, 119.5, 4.6, 3), '0');
    for (let i = 0; i < 30; i++) {
      const d = 6 + scatter(i, 121, 54);
      const px = 19 + Math.round(d * 0.62) + scatter(i, 122, 5 + (d >> 1)) - (d >> 2);
      f.rect(x(px), 116 - d, i % 2 ? 2 : 3, i % 2 ? 3 : 2, PAPER[i % 6]);
    }
  }
  if (won) fall(f, 26, 131, 3, (x, y) => clearOfFace(x, y) && Math.abs(x - CUP_X) > 26);

  const shine = new PixelCanvas(W, H);
  // on the metal of the cup, or on the lamps under the roof
  for (const [x, y, r] of won ? ([[CUP_X - 12, 28, 6], [CUP_X + 24, 34, 4], [CUP_X - 5, 52, 3]] as const) : ([[44, 14, 6], [134, 23, 4], [314, 13, 6]] as const)) shine.rect(x - r, y, r * 2 + 1, 1, 'd').rect(x, y - r, 1, r * 2 + 1, 'd').rect(x - 1, y - 1, 3, 3, '6');
  const phones = new PixelCanvas(W, H);
  for (let i = 0; i < 46; i++) {
    const x = scatter(i, 141, W);
    const y = Math.round(roofY(x) + 8 + scatter(i, 142, 58));
    if (y < 80 && (won ? Math.abs(x - CUP_X) > 28 : x < 200 || y < 54)) phones.px(x, y, '6').px(x + 1, y, '5');
  }
  return [
    { plane: 'back', canvas: c },
    { plane: 'back', canvas: phones, motion: 'hero-pixel-twinkle-delayed' },
    { plane: 'back', canvas: shine, motion: 'hero-pixel-twinkle' },
    { plane: 'front', canvas: f },
  ];
}

const FULL_BOWL = {
  0: '#060913', 1: '#0f172c', 2: '#1b284a', 3: '#304273', 4: '#5a74ad', 5: '#aebfe2', 6: '#f8fafc',
  a: '#6b4026', b: '#a3701f', c: '#e2ae41', d: '#ffeaa6', g: '#0f382f', G: '#175141', i: '#237056',
  n: '#6b4026', o: '#c48a66', O: '#c48a66', r: '#d8433f', H: '#060913', h: '#1b284a',
};

export const BIG_GAME: SceneArt = { palette: FULL_BOWL, paint: () => paint(false) };
export const BIG_GAME_WON: SceneArt = { palette: FULL_BOWL, paint: () => paint(true) };
