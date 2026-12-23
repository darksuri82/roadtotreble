import { box, capsule, join, oval, poly } from '../../pixelEventScenes/pixelCanvas';
import type { PixelCanvas, Point, Shape } from '../../pixelEventScenes/pixelCanvas';
import { scatter } from '../../pixelEventScenes/sceneTypes';
import { BALL, BALL_SMALL, HOUSE, crowd, mesh, mini, photoArt, pitch } from '../../newsPhotos/photoKit';
import type { TunnelPicture } from '../pictureTypes';

/** a flat shape with a one dot edge around it, so that every club stands out against every wall */
function cut(c: PixelCanvas, shape: Shape, ink: string, edge = '0'): void {
  for (let y = shape.y0 - 1; y <= shape.y1 + 1; y++)
    for (let x = shape.x0 - 1; x <= shape.x1 + 1; x++)
      if (shape.has(x - 1, y) || shape.has(x + 1, y) || shape.has(x, y - 1) || shape.has(x, y + 1)) c.px(x, y, edge);
  c.fill(shape, ink);
}

const ring = (cx: number, cy: number, rx: number, ry: number, thick: number): Shape => {
  const [out, hole] = [oval(cx, cy, rx, ry), oval(cx, cy, rx - thick, ry - thick)];
  return { ...out, has: (x, y) => out.has(x, y) && !hole.has(x, y) };
};
const both = (a: Shape, b: Shape): Shape => ({ ...a, has: (x, y) => a.has(x, y) && b.has(x, y) });
const at = (x: number, y: number, points: readonly Point[]) => poly(points.map(([a, b]): Point => [x + a, y + b]));

/** a box with round corners */
const rounded = (x: number, y: number, w: number, h: number, r: number): Shape =>
  join(box(x + r, y, w - 2 * r, h), box(x, y + r, w, h - 2 * r), oval(x + r, y + r, r, r), oval(x + w - r, y + r, r, r), oval(x + r, y + h - r, r, r), oval(x + w - r, y + h - r, r, r));

/** what comes out of the headphones */
const NOTES = ['..00000.', '..0aaa0.', '..0a0a0.', '..0a0a0.', '000a0a0.', '0aaaaa0.', '0aa0aa0.', '.00.00..'];
const NOTE = ['..000.', '..0a0.', '..0aa0', '..0a00', '000a0.', '0aaa0.', '0aa0..', '.00...'];

/** a boot on its toes with the shin above it, `x` the back of the heel and `y` the floor; `skin` is a bare calf over a sock that came down */
function boot(c: PixelCanvas, x: number, y: number, [upper, dark, sole]: string, [sock, side, hoop]: string, skin = ''): void {
  const shin = at(x, y, [[7, -48], [4, -64], [-2, -90], [0, -150], [35, -150], [35, -90], [33, -66], [34, -46]]);
  if (skin) {
    const calf = at(x, y, [[7, -66], [6, -76], [1, -88], [-3, -100], [-3, -112], [0, -126], [4, -150], [33, -150], [35, -124], [36, -106], [33, -88], [31, -76], [31, -66]]);
    cut(c, calf, skin[0]);
    c.fill(both(calf, at(x, y, [[-9, -150], [10, -150], [7, -124], [5, -106], [8, -90], [13, -70], [-9, -70]])), skin[1]);
    const low = both(shin, box(x - 8, y - 70, 60, 40));
    cut(c, low, sock);
    c.fill(both(low, box(x + 28, y - 70, 20, 40)), side);
    cut(c, rounded(x - 1, y - 77, 40, 10, 4), sock);
    c.rect(x + 29, y - 77, 8, 10, side).rect(x, y - 73, 38, 2, hoop);
  } else {
    cut(c, shin, sock);
    c.fill(both(shin, box(x + 28, y - 150, 20, 110)), side);
    for (const h of [-84, -76]) c.fill(both(shin, box(x - 8, y + h, 60, 4)), hoop);
  }
  const shoe = at(x, y, [[42, -2], [61, -2], [66, -6], [65, -13], [55, -20], [43, -34], [35, -52], [6, -52], [1, -46], [0, -34], [5, -29]]);
  // studs, two of them on the floor
  for (const [sx, sy] of [[7, -26], [17, -19], [28, -11]] as const) c.fill(at(x, y, [[sx, sy], [sx + 5, sy + 3], [sx + 2, sy + 8], [sx - 3, sy + 4]]), '0');
  c.rect(x + 42, y - 3, 6, 5, '0').rect(x + 54, y - 3, 6, 5, '0');
  cut(c, shoe, upper);
  c.fill(both(shoe, at(x, y, [[0, -52], [12, -52], [14, -34], [46, -8], [66, -8], [66, 0], [40, 0], [0, -28]])), dark);
  c.fill(at(x, y, [[2, -33], [43, -6], [64, -6], [62, -1], [41, -1], [3, -27]]), sole);
  c.rect(x + 6, y - 53, 29, 3, '0');
  for (let i = 0; i < 4; i++) c.rect(x + 28 + i * 4, y - 44 + i * 6, 9, 2, sole);
}

/** a mouse on its hind toes, `x` its middle */
function mouse(c: PixelCanvas, x: number, y: number): void {
  c.line(x - 6, y - 5, x - 13, y - 2, '0', 3).line(x - 13, y - 2, x - 22, y - 5, '0', 3).line(x - 6, y - 4, x - 13, y - 1, 'v').line(x - 13, y - 1, x - 22, y - 4, 'v');
  cut(c, join(oval(x - 1, y - 12, 7, 8), capsule(x, y - 15, 5, x + 2, y - 23, 4), at(x, y, [[-3, -31], [5, -31], [14, -24], [14, -22], [4, -19], [-3, -21]]), box(x + 4, y - 17, 6, 3), capsule(x - 2, y - 6, 2, x + 5, y - 2, 1.6), box(x + 4, y - 3, 5, 3)), '7');
  c.fill(join(oval(x - 4, y - 11, 4, 7), box(x - 3, y - 21, 3, 8)), '6');
  cut(c, oval(x - 3, y - 32, 5, 5), '6');
  c.fill(oval(x - 3, y - 32, 3, 3), 'v').rect(x + 5, y - 27, 2, 2, '0').rect(x + 13, y - 24, 2, 2, '0');
}

/** a racehorse that paws the ground, looking right; `x` its hind hoof, `s` its size */
function horse(x: number, y: number, s: number, nod = 0): Shape {
  const p = (a: number, b: number): Point => [x + a * s, y + b * s];
  const q = (a: number, b: number): Point => p(a + nod * 0.4, b + nod);
  const limb = (list: readonly (readonly [number, number, number])[]) =>
    list.slice(1).map(([bx, by, br], i) => capsule(...p(list[i][0], list[i][1]), list[i][2] * s, ...p(bx, by), br * s));
  return join(
    ...limb([[13, -39, 12], [30, -38, 10], [46, -39, 11]]),
    ...limb([[8, -34, 8], [4, -19, 4], [8, -3, 2.4]]), ...limb([[20, -32, 7], [18, -18, 3.6], [21, -3, 2.4]]),
    ...limb([[46, -32, 6], [46, -16, 3.2], [46, -3, 2.4]]), ...limb([[52, -34, 5.5], [64, -27, 3.6], [60, -13, 2.4]]),
    ...limb([[1, -45, 3], [-7, -38, 4.4], [-9, -18, 2.6]]),
    poly([p(6, 0), p(13, 0), p(12, -5), p(7, -5)]), poly([p(19, 0), p(26, 0), p(25, -5), p(20, -5)]), poly([p(44, 0), p(51, 0), p(50, -5), p(45, -5)]), poly([p(56, -8), p(62, -7), p(63, -13), p(57, -13)]),
    poly([p(34, -46), p(56, -30), q(68, -60), q(62, -76), q(54, -74), p(42, -54)]),
    poly([q(57, -75), q(66, -75), q(85, -58), q(84, -51), q(77, -49), q(66, -57), q(58, -62)]),
    poly([q(56, -72), q(58, -83), q(62, -74)]), poly([q(61, -74), q(65, -83), q(67, -73)]),
  );
}

/** an old dog that sits up straight, seen from the front, eyes shut */
function listener(c: PixelCanvas, x: number, y: number): void {
  cut(c, at(x, y, [[-6, -20], [6, -20], [11, -6], [10, 0], [-10, 0], [-11, -6]]), 'f');
  c.fill(at(x, y, [[-4, -20], [4, -20], [4, -11], [0, -7], [-4, -11]]), '6');
  for (const s of [-6, 1]) c.rect(x + s, y - 10, 5, 10, 'b').rect(x + s - 1, y - 2, 7, 2, '7');
  c.rect(x, y - 10, 1, 10, '0').rect(x - 7, y - 10, 1, 8, '0').rect(x + 6, y - 10, 1, 8, '0');
  for (const s of [-1, 1]) cut(c, capsule(x + s * 10, y - 30, 3, x + s * 11, y - 20, 2.6), 'e');
  cut(c, join(oval(x, y - 28, 10, 8.5), oval(x, y - 24, 7, 5.5)), 'b');
  c.fill(oval(x, y - 23, 6, 4.6), '7').rect(x - 1, y - 36, 2, 8, '7').rect(x - 2, y - 27, 4, 2, '0').rect(x, y - 25, 1, 2, '0').rect(x - 3, y - 22, 7, 1, '0').px(x - 4, y - 23, '0').px(x + 4, y - 23, '0');
  for (const s of [-7, 3]) c.rect(x + s, y - 29, 4, 1, '0').rect(x + s, y - 32, 4, 1, '7');
}

/** taken off and held up by one cup: the left one is at (x, y), the other in his hand 18 dots on */
function phonesShared(c: PixelCanvas, x: number, y: number): void {
  const [out, hole] = [rounded(x + 1, y - 11, 21, 30, 9), rounded(x + 4, y - 8, 15, 30, 7)];
  cut(c, { ...out, has: (a, b) => out.has(a, b) && !hole.has(a, b) && b < y + 2 }, '7');
  for (const s of [0, 18]) c.rect(x + s - 1, y, 7, 11, '0').rect(x + s, y - 1, 5, 13, '0').rect(x + s, y, 5, 11, '7').rect(x + s + 1, y + 2, 3, 7, 'P');
}

/** headphones around the neck of a player seen from the front; (x, foot) as for the sprite */
function phonesOnNeck(c: PixelCanvas, x: number, foot: number): void {
  for (const s of [-1, 1]) {
    const cup = s < 0 ? x - 10 : x + 5;
    c.rect(s < 0 ? x - 11 : x + 9, foot - 36, 2, 5, '0').rect(s < 0 ? x - 10 : x + 9, foot - 35, 1, 4, '7');
    c.rect(cup - 1, foot - 32, 6, 7, '0').rect(cup, foot - 33, 4, 9, '0').rect(cup, foot - 32, 4, 7, '7').rect(cup + 1, foot - 30, 2, 3, '3');
  }
}
/** and from behind: the band lies on his neck */
function phonesFromBehind(c: PixelCanvas, x: number, foot: number): void {
  c.rect(x - 8, foot - 32, 16, 4, '0').rect(x - 7, foot - 31, 14, 2, '7');
  for (const s of [-12, 7]) c.rect(x + s, foot - 32, 5, 8, '0').rect(x + s + 1, foot - 31, 3, 6, '7').rect(x + s + 1, foot - 29, 3, 3, '4');
}

/** an ordinary football, close to us */
function hangingBall(c: PixelCanvas, x: number, y: number, r: number): void {
  const ball = oval(x, y, r, r);
  const star = (n: number, far: number, turn = 0) => Array.from({ length: n }, (_, i): Point => [x + far * Math.sin((i * 2 * Math.PI) / n + turn), y - far * Math.cos((i * 2 * Math.PI) / n + turn)]);
  c.fill(oval(x, y, r + 1, r + 1), '0').fill(ball, '7').fill(both(ball, oval(x - 4, y - 3, r, r)), '8');
  const [near, rim] = [star(5, r * 0.36), star(5, r * 0.98)];
  near.forEach(([a, b], i) => c.line(Math.round(a), Math.round(b), Math.round(rim[i][0]), Math.round(rim[i][1]), '5'));
  c.fill(poly(near), '0');
  for (const [a, b] of rim) c.fill(both(ball, oval(a, b, r * 0.34, r * 0.34)), '0');
}

/** a steward who believes that nobody sees him: on one leg, arms in a ring over his head */
function dancer(c: PixelCanvas, x: number, y: number): void {
  cut(c, join(
    capsule(x - 5, y - 30, 2.6, x - 13, y - 41, 2.2), capsule(x - 13, y - 41, 2.2, x - 4, y - 52, 1.8), capsule(x + 5, y - 30, 2.6, x + 13, y - 41, 2.2), capsule(x + 13, y - 41, 2.2, x + 4, y - 52, 1.8),
    oval(x, y - 40, 5.6, 6), box(x - 5, y - 47, 11, 4), box(x - 9, y - 44, 6, 2), box(x - 2, y - 35, 4, 4),
    capsule(x - 4, y - 29, 3.4, x + 4, y - 29, 3.4), at(x, y, [[-6, -30], [6, -30], [5, -15], [-5, -15]]),
    capsule(x - 2, y - 15, 3, x - 1, y - 2, 2), box(x - 5, y - 3, 6, 3), capsule(x + 2, y - 16, 3, x + 13, y - 13, 2.6), capsule(x + 13, y - 13, 2.4, x + 3, y - 7, 2), box(x + 1, y - 7, 4, 4),
  ), '0', '4');
  c.rect(x - 5, y - 25, 11, 2, 'y').rect(x - 5, y - 20, 10, 2, 'y');
}

/** where the squares of light land: rings around the ball, bigger the further they flew */
const SPOTS = [[30, 9, 3], [48, 12, 4], [70, 14, 5], [96, 16, 6], [126, 18, 6], [160, 20, 7]].flatMap(([far, n, size], ring) =>
  Array.from({ length: n }, (_, i) => {
    const turn = ((i + (ring % 2) / 2) * 2 * Math.PI) / n;
    return [Math.round(190 + far * 1.15 * Math.cos(turn)), Math.round(50 + far * 0.8 * Math.sin(turn)), size, (i * 5 + ring * 3) % 7] as const;
  }));
function spotsOf(c: PixelCanvas, wanted: (kind: number) => string): void {
  for (const [x, y, size, kind] of SPOTS) {
    const ink = wanted(kind);
    if (!ink || x < 72 || y < 18 || y > 138 || (y > 96 && y < 106) || (x < 180 && y > 28 && y < 64) || (x > 260 && y > 56 && y < 120)) continue;
    // on the floor they lie flat
    if (y > 104) c.rect(x - size, y, size * 2, 2, ink);
    else c.rect(x - (size >> 1), y - (size >> 1), size, size, ink);
  }
}

/** the bright end of a long tunnel: left, right, top, floor */
const LIGHT_END = [204, 262, 36, 82] as const;
/** height on the side walls of that tunnel, `t` from the floor (0) to the ceiling (1) */
function wallAt(x: number, t: number): number {
  const [l, r, top, floor] = LIGHT_END;
  const near = Math.max(0, l - x, x - r) / l;
  return Math.round(floor + near * 56 + t * (top - floor - near * 116));
}
/** columns of lamps on both walls, and how many of them are lit */
const BARS: readonly (readonly [x: number, w: number, lit: number])[] = [[10, 24, 7], [46, 19, 11], [76, 15, 9], [100, 12, 5], [160, 8, 10], [174, 7, 6], [187, 5, 9], [272, 5, 7], [282, 7, 11], [295, 9, 8], [311, 12, 4], [331, 15, 10]];
const inkOf = (lamp: number) => (lamp > 10 ? 'r' : lamp > 7 ? 'y' : 'H');
function lampOf(c: PixelCanvas, bar: number, i: number, ink: string): void {
  const [x0, w] = BARS[bar];
  for (let x = x0; x < x0 + w; x++) {
    const [lo, hi] = [wallAt(x, 0.09 + i * 0.066), wallAt(x, 0.09 + (i + 0.66) * 0.066)];
    c.rect(x, hi, 1, Math.max(1, lo - hi), ink);
  }
}

/** paints a part of the back plane once more in front of the people */
function lift(from: PixelCanvas, to: PixelCanvas, part: Shape): void {
  for (let y = part.y0; y <= part.y1; y++) for (let x = part.x0; x <= part.x1; x++) if (part.has(x, y) && from.at(x, y)) to.px(x, y, from.at(x, y));
}

/** the evening match as a small boy used to see it */
function broadcast(c: PixelCanvas, glass: Shape): void {
  const show = (x: number, y: number, w: number, h: number, ink: string) => void c.fill(both(box(x, y, w, h), glass), ink);
  show(60, 40, 184, 30, '1');
  for (let i = 0; i < 260; i++) {
    const [x, y] = [66 + scatter(i, 3, 172), 52 + scatter(i, 6, 8) * 2];
    if (glass.has(x, y)) c.px(x, y, '654'[scatter(i, 9, 3)]);
  }
  show(60, 68, 184, 4, '5');
  show(60, 72, 184, 34, 'H');
  for (let x = 60; x < 244; x += 46) show(x, 72, 23, 34, 'G');
  show(60, 78, 184, 1, '7');
}

/** a small boy on the floor in a shirt too big for him, seen from behind, chin in his hands */
function boy(c: PixelCanvas, x: number, y: number): void {
  for (const s of [-1, 1]) {
    cut(c, capsule(x + s * 6, y - 4, 4, x + s * 17, y - 4, 4), '2');
    cut(c, capsule(x + s * 16, y - 9, 1.8, x + s * 9, y - 21, 1.8), 'x');
    cut(c, capsule(x + s * 7, y - 15, 3.4, x + s * 15, y - 9, 3), 'p');
  }
  cut(c, poly([[x - 8, y - 19], [x + 8, y - 19], [x + 10, y - 1], [x - 10, y - 1]]), 'p');
  c.rect(x - 10, y - 8, 20, 3, 'S').rect(x - 4, y - 18, 8, 1, 'S');
  cut(c, join(oval(x, y - 26, 8, 7), box(x - 9, y - 27, 18, 4)), 'x');
  cut(c, join(oval(x, y - 28, 8, 7), box(x - 7, y - 27, 14, 5), box(x + 2, y - 36, 4, 2), box(x + 5, y - 37, 2, 2)), 'e');
  c.rect(x - 5, y - 34, 7, 1, 'b');
}

/** a daisy and its stem */
const DAISY = ['...88.88...', '..8888888..', '8888yyy8888', '888yyyyy888', '.88yyyyy88.', '888yyyyy888', '8888yyy8888', '..8888888..', '...88.88...'];

/** the way of a boot over the floor of the corridor, from the door to where he stands */
const TRAIL = [[228, 50], [262, 98], [226, 128], [98, 121]] as const;
const onTrail = (t: number): Point => {
  const [a, b, d, e] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
  return [0, 1].map((k) => a * TRAIL[0][k] + b * TRAIL[1][k] + d * TRAIL[2][k] + e * TRAIL[3][k]) as unknown as Point;
};
/** how big things are at a height of the floor: 1 where he stands */
const nearness = (y: number) => 0.32 + ((y - 50) / 71) * 0.68;

/** a boot in green, heel first, from far to near and from straight at us to sideways */
const PRINTS = [
  ['ww', '..', 'ww', 'ww'],
  ['ww.', '...', 'www', 'www', '.ww'],
  ['.ww.', '.ww.', '....', 'wwww', 'wwww', 'wwww', '.ww.'],
  ['..www.', '..www.', '......', '.wwww.', 'wwwww.', 'wwwww.', '.www..'],
  ['......www', '.....wwww', '.www..ww.', 'wwwww....', 'wwwww....', 'wwwww....', '.www.....'],
  ['.........www.', '..www....wwww', '.wwwwww..wwww', 'wwwwwwww..ww.', 'wwwwwww......', '.wwwww.......'],
  ['..wwwwww......', '.wwwwwwww.www.', 'wwwwwwwww.wwww', 'wwwwwwwww.wwww', '.wwwwwww..www.'],
];
/** left, right, left: from the door to under his feet */
const STEPS = [[229, 50, 0], [230, 56, 0], [237, 59, 0], [234, 66, 1], [241, 72, 1], [236, 80, 2], [242, 89, 3], [231, 96, 4], [228, 107, 4], [209, 109, 5], [196, 120, 5], [176, 116, 5], [158, 125, 6], [138, 118, 6], [118, 125, 6], [100, 118, 6]] as const;

/** the wet end of a mop */
const MOP = ['.....00000000.....', '....0bbbbbbbb0....', '...088788878880...', '..08878887888780..', '.0887888788878880.', '.0878887088788870.', '08870887088708870', '0870087008700870.', '.00..00..00..00..'];

/** the cleaner, bun and apron, who holds the mop up in the air; (x, y) is where she stands, (mx, my) the head of the mop */
function cleaner(c: PixelCanvas, x: number, y: number, mx: number, my: number): void {
  c.line(x - 2, y - 36, mx, my, '0', 4).line(x - 2, y - 35, mx, my + 1, 'b', 2);
  c.art(mx - 9, my, MOP);
  cut(c, join(
    oval(x - 1, y - 42, 6, 6.4), oval(x + 6, y - 46, 3.6, 3.4), box(x - 2, y - 37, 5, 4), capsule(x - 3, y - 31, 3.4, x + 4, y - 31, 3.4),
    at(x, y, [[-6, -32], [7, -32], [6, -23], [11, -8], [-9, -8], [-5, -23]]), box(x - 5, y - 9, 4, 8), box(x + 3, y - 9, 4, 8), box(x - 8, y - 3, 7, 3), box(x, y - 3, 7, 3),
  ), '0', '6');
  c.fill(at(x, y, [[-6, -30], [0, -30], [0, -23], [2, -10], [-9, -10], [-5, -23]]), '7').rect(x - 5, y - 23, 12, 2, '7').rect(x + 7, y - 24, 3, 4, '7');
  cut(c, join(capsule(x - 3, y - 31, 2.6, x - 13, y - 29, 2.2), capsule(x + 4, y - 31, 2.6, x - 4, y - 35, 2.2)), '0', '6');
}

/** cut grass that a boot carried inside: a little brighter than the lawn */
const CUT_GRASS = { ...HOUSE, w: '#3f8a57' };

export const TUNNEL_WAIT_PICTURES = {
  // boot height: six heels off the floor, and a mouse that queues with them
  heels_up: {
    story: 'midfield',
    label: '발뒤꿈치를 든 미드필더들의 축구화 사이로 보이는 경기장',
    art: photoArt((c, f) => {
      c.rect(0, 0, 360, 44, '1');
      crowd(c, 0, 2, 360, 36, '654S4P', 3, 46);
      c.rect(0, 40, 360, 6, '3').rect(0, 40, 360, 1, '6');
      pitch(c, 46, 48, 'hG', 120);
      c.fill(ring(98, 68, 46, 10, 1), '7').rect(0, 88, 360, 2, '8');
      mini(c, 97, 71, 'official');
      c.art(105, 67, BALL_SMALL);
      // the last metre of the tunnel, light on its edge
      c.rect(0, 94, 360, 50, '3').rect(0, 94, 360, 2, '6').rect(0, 96, 360, 8, '4');
      for (const x of [4, 128, 250]) c.fill(poly([[x + 38, 116], [x + 88, 112], [x + 96, 144], [x + 24, 144]]), '1');
      const shoes = ['547', '32b', 'yb0'];
      [-4, 120, 242].forEach((x, i) => {
        boot(f, x + 27, 112, i === 1 ? '21b' : i ? 'bf0' : '435', 'pps', i === 1 ? 'fe' : '');
        boot(f, x, 116, shoes[i], 'pPS', i === 1 ? 'xf' : '');
        for (const [dx, dy] of [[-4, -17], [-2, -11]] as const) f.rect(x + dx, 116 + dy, 9, 2, '7');
      });
      mouse(f, 226, 118);
    }),
    people: [],
  },
  // four of them bounce like the keys of a piano, the bucket keeps time
  bucket_rings: {
    story: 'midfield',
    label: '통로에서 제자리 뛰기를 하는 미드필더들과 흔들리는 물통',
    art: photoArt((c, f) => {
      c.rect(0, 0, 360, 92, 'c');
      for (let i = 0; i < 60; i++) c.rect(scatter(i, 5, 30) * 12 + (scatter(i, 9, 12) % 2) * 6, scatter(i, 9, 12) * 5 + 4, 10, 3, scatter(i, 2, 3) ? 'e' : 'd');
      c.rect(0, 64, 360, 28, '2').rect(0, 62, 360, 2, '4').rect(0, 90, 360, 2, '1');
      c.rect(0, 14, 300, 4, '3').rect(0, 14, 300, 1, '5');
      c.rect(0, 92, 360, 52, '3');
      // the way out
      c.rect(300, 20, 60, 72, '6').rect(304, 24, 56, 68, '5').rect(304, 58, 56, 34, 'H').rect(304, 56, 56, 4, '3').rect(304, 80, 56, 2, '8');
      c.rect(318, 32, 30, 3, '6').rect(324, 29, 16, 3, '6');
      c.fill(poly([[304, 92], [360, 92], [360, 144], [196, 144]]), '4');
      for (const [x, w] of [[62, 10], [112, 6], [164, 9], [216, 5]] as const) c.fill(oval(x - 2, 106, w, 2.4), '1');
      // the kit trolley, cut by the frame
      cut(f, box(-4, 90, 34, 30), '4');
      f.rect(-4, 96, 34, 2, '5').rect(-4, 106, 34, 2, '5');
      for (const [y, ink] of [[84, '7'], [78, '6'], [72, '7']] as const) cut(f, rounded(-4, y, 30, 6, 2), ink);
      f.fill(oval(22, 121, 4, 4), '0').fill(oval(22, 121, 2, 2), '5');
      // the bucket
      f.fill(oval(266, 118, 18, 3), '1');
      cut(f, poly([[251, 98], [283, 98], [279, 118], [255, 118]]), '6');
      f.fill(poly([[255, 98], [261, 98], [263, 118], [258, 118]]), '7').fill(poly([[273, 98], [283, 98], [279, 118], [272, 118]]), '5').rect(253, 110, 28, 2, '5');
      cut(f, oval(267, 97, 17, 5.6), '7');
      f.fill(oval(267, 97, 14.5, 4), '4').fill(ring(267, 97, 11.5, 3, 1), '7').fill(oval(267, 97, 5, 1.2), '8');
      f.rect(266, 87, 2, 3, '8').rect(259, 90, 2, 2, '7').rect(274, 89, 2, 2, '7');
      // the sponge
      f.fill(oval(309, 118, 7, 1.8), '3');
      cut(f, box(302, 100, 15, 9), 'y');
      f.rect(302, 106, 15, 3, 'b').rect(304, 102, 2, 2, 'b').rect(309, 101, 2, 1, 'b').rect(311, 104, 2, 1, 'b').rect(314, 102, 2, 2, 'b').rect(304, 112, 1, 3, '7').rect(309, 112, 1, 4, '7').rect(314, 112, 1, 3, '7');
    }),
    people: [
      { who: 4, shirt: 'ours', x: 64, footY: 104, action: 'story_sub_on_ready_hop', frame: 4, view: 0, faceMood: 'determined', shadow: false },
      { who: 11, shirt: 'ours', x: 114, footY: 93, action: 'header_jump', frame: 1, view: 0, faceMood: 'determined', shadow: false },
      { who: 6, shirt: 'ours', x: 166, footY: 101, action: 'story_sub_on_ready_hop', frame: 6, view: 0, faceMood: 'determined', shadow: false },
      { who: 8, shirt: 'ours', x: 218, footY: 88, action: 'header_jump', frame: 4, view: 0, faceMood: 'determined', shadow: false },
    ],
  },
  // three men bounce in front of the gate, their shadows have four legs
  horse_shadows: {
    story: 'midfield',
    label: '경주마 그림자를 드리우고 문이 열리기를 기다리는 미드필더들',
    art: photoArt((c, f) => {
      c.rect(0, 0, 360, 98, 'f').rect(0, 0, 360, 18, 'e').rect(0, 18, 360, 1, 'd');
      c.rect(0, 98, 360, 46, '3').rect(0, 96, 360, 3, 'd');
      for (const [x, nod] of [[48, 0], [127, 5], [206, 1]] as const) {
        c.fill(poly([[x - 9, 112], [x + 10, 112], [x + 44, 99], [x - 2, 99]]), '1');
        c.fill(both(horse(x - 12, 97, 0.86, nod), box(0, 0, 360, 97)), 'e');
      }
      // the gate and what is behind it
      c.rect(276, 20, 60, 78, '0').rect(280, 24, 52, 74, '1');
      crowd(c, 280, 26, 52, 20, '654', 7);
      c.rect(280, 48, 52, 3, '5').rect(280, 51, 52, 47, 'H').rect(280, 74, 52, 2, '8');
      for (let y = 24; y < 98; y++) for (let x = 280; x < 332; x++) if ((x + y) % 13 < 2 || (((x - y) % 13) + 13) % 13 < 2) c.px(x, y, '6');
      for (const x of [280, 306, 330]) c.rect(x, 24, 2, 74, '7');
      c.fill(poly([[280, 99], [332, 99], [318, 122], [246, 122]]), '4');
      // the steward has his hand on the bolt
      f.rect(326, 72, 8, 4, 'y').rect(324, 73, 4, 2, '8');
      cut(f, join(oval(343, 53, 6.5, 7), box(337, 45, 13, 5), box(332, 48, 8, 2), box(341, 58, 5, 6), capsule(339, 66, 4, 348, 66, 4), box(335, 66, 17, 24), box(336, 88, 6, 25), box(345, 88, 6, 25), box(332, 111, 10, 4), box(341, 111, 10, 4), box(331, 71, 8, 5)), '0', '5');
      f.rect(338, 74, 14, 3, 'b').rect(335, 82, 17, 3, 'b');
      // the lamp
      cut(f, at(10, 60, [[0, 2], [14, -2], [14, 20], [0, 16]]), '3');
      f.rect(24, 56, 4, 26, 'a').rect(16, 80, 3, 18, '0').line(17, 96, 8, 118, '0', 2).line(17, 96, 27, 118, '0', 2).rect(16, 98, 2, 20, '0');
    }),
    people: [
      { who: 8, shirt: 'ours', x: 48, footY: 113, action: 'jog', frame: 4, view: 0, faceMood: 'determined', shadow: false },
      { who: 4, shirt: 'ours', x: 127, footY: 113, action: 'story_sub_on_ready_hop', frame: 3, view: 0, faceMood: 'determined', shadow: false },
      { who: 9, shirt: 'ours', x: 206, footY: 113, action: 'story_sub_on_ready_hop', frame: 4, view: 0, faceMood: 'determined', shadow: false },
    ],
  },
  // the doorman's old dog hears the song for the eleventh time
  listening_dog: {
    story: 'song',
    label: '벗은 헤드폰을 개와 나눠 듣는 선수',
    art: photoArt(
      (c, f) => {
        c.rect(0, 0, 360, 144, '2');
        // the corridor to the light
        c.fill(poly([[0, 0], [360, 0], [330, 26], [236, 26]]), '1');
        c.fill(poly([[330, 26], [360, 0], [360, 116], [330, 88]]), '3');
        c.fill(poly([[0, 104], [232, 88], [330, 88], [360, 116], [360, 144], [0, 144]]), '3');
        c.rect(232, 24, 102, 64, '6').rect(236, 28, 94, 60, '1');
        crowd(c, 236, 30, 94, 22, '654', 4);
        c.rect(236, 52, 94, 4, '5').rect(236, 56, 94, 32, 'H').rect(236, 78, 94, 2, '8');
        c.fill(poly([[236, 88], [330, 88], [350, 144], [170, 144]]), '4');
        // the booth: a lamp, the doorman with his tea
        c.rect(0, 26, 112, 86, 'e').rect(0, 18, 122, 9, 'd').rect(0, 26, 122, 2, 'f').rect(108, 28, 4, 84, 'd');
        c.rect(16, 36, 80, 42, 'd').rect(19, 39, 74, 39, 'b');
        c.fill(both(oval(72, 44, 30, 26), box(19, 39, 74, 39)), 'y');
        c.rect(71, 39, 2, 6, '0').fill(poly([[66, 45], [78, 45], [83, 52], [61, 52]]), '0').rect(64, 52, 16, 2, 'a');
        cut(c, join(oval(38, 60, 7, 8), box(30, 51, 16, 5), box(44, 54, 8, 2), poly([[30, 70], [46, 70], [54, 80], [22, 80]])), '0', 'b');
        c.rect(11, 77, 92, 5, 'f').rect(11, 77, 92, 1, 'b').rect(10, 88, 42, 24, 'd').rect(58, 88, 42, 24, 'd').rect(11, 89, 40, 22, 'e').rect(59, 89, 40, 22, 'e');
        c.rect(62, 70, 8, 7, '7').rect(70, 71, 3, 4, '7').rect(64, 65, 1, 3, 'a').rect(67, 63, 1, 4, 'a');
        c.fill(poly([[0, 112], [112, 112], [84, 126], [0, 126]]), '1');
        // the cushion
        f.fill(oval(152, 119, 27, 3.6), '1');
        cut(f, join(box(132, 111, 40, 7), oval(132, 114.5, 3.5, 3.5), oval(172, 114.5, 3.5, 3.5)), 'v');
        f.rect(132, 116, 40, 2, 'u');
        listener(f, 152, 113);
        phonesShared(f, 163, 82);
      },
      [['hero-pixel-twinkle-slow', (l) => void l.art(169, 54, NOTES)], ['hero-pixel-twinkle-delayed', (l) => void l.art(157, 45, NOTE)]],
    ),
    people: [{ who: 'star', shirt: 'own', x: 200, footY: 119, action: 'mate_thumbs_up', frame: 1, view: 3, faceMood: 'joy' }],
  },
  // a football on a string is as good as a mirror ball
  football_disco: {
    story: 'song',
    label: '줄에 매단 축구공이 미러볼처럼 빛나는 통로에서 춤추는 선수와 안전요원',
    art: photoArt(
      (c, f) => {
        c.rect(0, 0, 360, 104, 'u').rect(0, 0, 360, 12, '1').rect(0, 12, 360, 2, '0').rect(0, 102, 360, 2, '0').rect(0, 104, 360, 40, '2');
        // the way out, and the lamp that looks in
        c.rect(0, 20, 66, 84, '0').rect(0, 24, 62, 80, '1').rect(0, 74, 62, 30, 'H').rect(0, 72, 62, 3, '4').rect(0, 90, 62, 2, '8');
        crowd(c, 0, 52, 62, 20, '654', 5);
        c.fill(poly([[0, 104], [62, 104], [96, 144], [0, 144]]), '3');
        c.fill(poly([[40, 34], [190, 34], [190, 68], [40, 42]]), 'v').fill(poly([[36, 34], [62, 34], [62, 46], [36, 42]]), '3');
        c.rect(20, 28, 22, 20, '0').rect(29, 48, 4, 26, '3');
        for (let i = 0; i < 6; i++) c.rect(22 + (i % 3) * 6, i < 3 ? 30 : 39, 5, 7, 'a');
        spotsOf(c, (kind) => (kind < 3 ? 'v' : kind === 4 ? 'a' : kind === 5 ? 'x' : ''));
        c.rect(189, 0, 2, 34, '7');
        hangingBall(c, 190, 50, 17);
        // his sign has the evening off
        c.fill(oval(334, 118, 12, 2), '1').line(329, 80, 338, 117, '0', 4).line(330, 80, 339, 117, '6', 2);
        cut(c, oval(327, 71, 11, 11), 'r');
        c.rect(320, 69, 14, 4, '8');
        c.fill(oval(282, 118, 12, 2), '1');
        dancer(c, 282, 118);
        c.rect(264, 112, 4, 1, '7').rect(267, 114, 4, 1, '7').rect(298, 112, 4, 1, '7').rect(295, 114, 4, 1, '7');
        phonesOnNeck(f, 126, 119);
      },
      [['hero-pixel-twinkle', (l) => spotsOf(l, (kind) => (kind === 3 ? 'a' : ''))], ['hero-pixel-twinkle-delayed', (l) => spotsOf(l, (kind) => (kind === 6 ? 'y' : ''))]],
    ),
    people: [{ who: 'star', shirt: 'own', x: 126, footY: 119, action: 'corner_arm_raise_signal', frame: 5, view: 3, flip: true, faceMood: 'joy' }],
  },
  // the pitch as a record, the floodlight as the arm
  record_pitch: {
    story: 'song',
    label: '레코드판처럼 깎인 경기장을 내려다보는 선수',
    art: photoArt((c, f) => {
      c.rect(0, 0, 360, 144, 'G').rect(0, 0, 360, 36, '1');
      crowd(c, 0, 2, 360, 28, '65443', 8, 56);
      c.rect(0, 32, 360, 5, '3').rect(0, 32, 360, 1, '5').rect(0, 41, 360, 1, '6');
      const [cx, cy] = [208, 86];
      const disc = oval(cx, cy, 138, 44);
      c.fill(disc, 'g').fill(ring(cx, cy, 138, 44, 2), 'h');
      for (let i = 0; i < 7; i++) c.fill(ring(cx, cy, 128 - i * 13, 40.6 - i * 4.1, 2), 'h');
      // the shine of the grooves
      for (const side of [1, -1]) c.tint(both(disc, poly([[cx, cy], [cx + side * 150, cy - side * 40], [cx + side * 150, cy - side * 4]])), { g: 'h', h: 'H' });
      c.fill(oval(cx, cy, 36, 12), 'b').fill(ring(cx, cy, 36, 12, 2), 'y').fill(ring(cx, cy, 20, 6.5, 1), 'e');
      c.art(cx - 4, cy - 5, BALL);
      // the man who mows the grooves
      c.rect(119, 50, 9, 4, 'r').rect(119, 54, 3, 2, '0').rect(125, 54, 3, 2, '0').line(128, 51, 133, 46, '0');
      c.rect(133, 40, 4, 4, '0').rect(132, 40, 6, 1, 'b').rect(132, 44, 6, 6, '3').rect(132, 50, 2, 5, '0').rect(136, 50, 2, 5, '0');
      // the arm of light, from the floodlight to the first groove
      c.rect(326, 40, 6, 9, '0').fill(oval(329, 49, 9, 3), '0').rect(311, 25, 36, 16, '0');
      for (let i = 0; i < 4; i++) c.rect(313 + i * 8, 27, 7, 5, 'a').rect(313 + i * 8, 34, 7, 5, 'a');
      c.fill(join(poly([[326, 46], [332, 46], [333, 96], [328, 102], [326, 96]]), poly([[326, 96], [333, 97], [312, 112], [307, 108]])), 'y').rect(328, 46, 2, 51, 'a');
      c.fill(at(301, 113, [[10, -8], [17, -3], [4, 6], [-3, 1]]), '0').fill(oval(298, 116, 7, 3), 'a');
      // our side: the dark mouth of the tunnel
      c.fill(poly([[0, 0], [20, 0], [20, 112], [92, 112], [104, 144], [0, 144]]), '0').fill(poly([[20, 112], [92, 112], [104, 144], [20, 144]]), '1').rect(20, 112, 73, 1, '4').rect(20, 0, 1, 112, '3');
      phonesFromBehind(f, 58, 117);
    }),
    people: [{ who: 'star', shirt: 'own', x: 58, footY: 117, action: 'idle', frame: 2, view: 4 }],
  },
  // lamps like the bars of a music player; three children in the club shirt hear it as well
  equaliser_lamps: {
    story: 'song',
    label: '음악처럼 오르내리는 벽 조명 사이로 걸어오는 선수',
    art: photoArt(
      (c, f) => {
        const [l, r, top, floor] = LIGHT_END;
        c.rect(0, 0, 360, 144, '0');
        for (let x = 0; x < 360; x++) c.rect(x, wallAt(x, 1), 1, wallAt(x, 0) - wallAt(x, 1), '1').rect(x, wallAt(x, 0), 1, 144, '2').rect(x, wallAt(x, 0), 1, 2, '3');
        c.rect(l, top, r - l, floor - top, '5').rect(l + 3, top + 3, r - l - 6, floor - top - 3, '6').rect(l + 3, floor - 14, r - l - 6, 14, 'H').rect(l + 3, floor - 16, r - l - 6, 2, '5');
        c.fill(poly([[l + 2, floor], [r - 2, floor], [r + 36, 144], [l - 70, 144]]), '3');
        BARS.forEach(([, , lit], bar) => {
          for (let i = 0; i < 13; i++) lampOf(c, bar, i, i >= lit ? '2' : inkOf(i));
        });
        for (const [x, y, pose] of [[211, 89, 'stand'], [229, 88, 'cheer'], [247, 89, 'stand']] as const) { c.fill(at(x, 90, [[-1, 0], [3, 0], [0, 12], [-7, 12]]), '2'); mini(c, x, y, 'ours', pose); }
        phonesOnNeck(f, 134, 118);
      },
      // every other bar jumps by one lamp
      [0, 1].map((odd) => [odd ? 'hero-pixel-twinkle-delayed' : 'hero-pixel-twinkle', (c: PixelCanvas) => BARS.forEach(([, , lit], bar) => void (bar % 2 === odd && lit < 13 && lampOf(c, bar, lit, inkOf(lit))))] as const),
    ),
    people: [{ who: 'star', shirt: 'own', x: 134, footY: 118, action: 'walk_scan', frame: 1, view: 3, faceMood: 'confident' }],
  },
  // out of the television and into the tunnel; the boy on the floor used to be him
  television_mouth: {
    story: 'grass',
    label: '텔레비전 화면 같은 터널 입구로 걸어 나오는 선수와 그 앞에 앉은 꼬마',
    art: photoArt((c, f) => {
      c.rect(0, 0, 360, 144, '2').rect(0, 0, 360, 16, '1').rect(0, 106, 360, 38, '1').rect(0, 104, 360, 2, '3');
      // light of the screen on the floor
      c.fill(poly([[66, 112], [238, 112], [276, 144], [28, 144]]), '3');
      // the plug
      c.rect(334, 82, 12, 12, '0').rect(335, 83, 10, 10, '6').rect(337, 86, 6, 5, '0').line(340, 90, 340, 112, '0', 2).line(340, 112, 312, 116, '0', 2).line(312, 116, 296, 108, '0', 2);
      // aerial
      c.line(173, 44, 151, 28, '6', 2).line(180, 44, 206, 28, '6', 2).rect(148, 25, 4, 4, '8').rect(206, 25, 4, 4, '8').fill(oval(177, 45, 13, 8), 'd');
      cut(c, rounded(50, 42, 260, 68, 9), 'f');
      c.rect(57, 43, 246, 2, 'b').rect(52, 105, 256, 3, 'e').rect(70, 111, 14, 5, 'd').rect(276, 111, 14, 5, 'd');
      cut(c, rounded(60, 48, 184, 56, 10), 'e');
      broadcast(c, rounded(64, 51, 176, 50, 9));
      // two knobs and the grille
      for (const [y, tx, ty] of [[60, 3, -3], [79, -3, -2]] as const) {
        cut(c, oval(276, y, 8, 8), 'b');
        c.fill(oval(275, y - 1, 5, 5), 'y').line(276, y, 276 + tx, y + ty, '0', 2);
      }
      for (let i = 0; i < 3; i++) c.rect(258, 91 + i * 4, 38, 2, 'd');
      // one leg is still in there
      lift(c, f, box(141, 101, 18, 10));
      boy(f, 210, 119);
      f.art(238, 111, BALL);
    }),
    people: [{ who: 'star', shirt: 'own', x: 140, footY: 118, action: 'walk_scan', frame: 1, view: 3, faceMood: 'joy' }],
  },
  // a flower between his studs, and it may stay there
  daisy_boot: {
    story: 'grass',
    label: '축구화 바닥에 낀 꽃을 들여다보는 선수',
    art: {
      ...photoArt((c, f) => {
        c.rect(0, 0, 360, 100, '2').rect(0, 0, 360, 16, '1').rect(0, 98, 360, 2, '1').rect(0, 100, 360, 44, '3');
        for (let x = 11; x < 196; x += 22) c.rect(x, 16, 1, 82, '1');
        // the wall knows the way out
        for (const x of [18, 58, 98, 138]) c.fill(poly([[x, 24], [x + 12, 24], [x + 26, 38], [x + 12, 52], [x, 52], [x + 14, 38]]), '3');
        // evening over an empty pitch
        c.rect(196, 16, 164, 84, '4').rect(202, 22, 158, 26, 'u').rect(202, 48, 158, 14, 'v').rect(202, 60, 158, 10, 'x').fill(oval(318, 66, 15, 15), 'a').rect(202, 36, 60, 3, 'v').rect(216, 33, 34, 3, 'v');
        c.rect(202, 68, 158, 32, 'h').rect(202, 64, 158, 6, '1').rect(202, 78, 158, 1, '6');
        c.rect(226, 54, 2, 25, '7').rect(269, 54, 2, 25, '7').rect(226, 53, 45, 2, '7');
        mesh(c, [[228, 55], [269, 55], [269, 78], [228, 78]], 5, '5');
        for (let i = 0; i < 9; i++) c.rect(202, 82 + i * 2, 158, i > 4 ? 0 : 1, 'g');
        // the last sun on the floor
        c.fill(poly([[202, 100], [360, 100], [360, 144], [70, 144], [138, 116]]), 'v').fill(poly([[262, 100], [324, 100], [262, 144], [124, 144], [176, 120]]), 'x');
        // the bench, a bottle under it
        c.rect(20, 92, 84, 6, 'f').rect(20, 92, 84, 1, 'b').rect(20, 97, 84, 1, 'd').rect(28, 98, 6, 20, 'e').rect(88, 98, 6, 20, 'e');
        c.rect(52, 106, 6, 12, '7').rect(53, 103, 4, 3, '5').rect(52, 110, 6, 3, '4');
        // three blades came along
        c.rect(70, 117, 5, 1, 'w').rect(77, 119, 4, 1, 'w').rect(66, 120, 3, 1, 'w');
        f.line(89, 84, 95, 74, 'w', 2).art(91, 65, DAISY);
      }),
      palette: CUT_GRASS,
    },
    people: [{ who: 'star', shirt: 'own', x: 74, footY: 93, action: 'slip_sit_fall', frame: 3, view: 0, shadow: false }],
  },
  // green prints on a clean floor; she mopped round every one, and round the daisy in the last
  green_footprints: {
    story: 'grass',
    label: '잔디 발자국에 핀 꽃을 피해 대걸레를 들어 올린 청소부와 선수',
    art: {
      ...photoArt((c, f) => {
        c.rect(0, 0, 360, 144, '4');
        c.fill(poly([[0, 0], [176, 0], [176, 46], [0, 116]]), '2').fill(poly([[276, 0], [360, 0], [360, 84], [276, 46]]), '2');
        c.fill(poly([[0, 107], [176, 41], [176, 46], [0, 116]]), '1').fill(poly([[276, 41], [360, 76], [360, 84], [276, 46]]), '1');
        c.rect(172, 0, 108, 46, '7').rect(178, 0, 96, 32, '5').rect(178, 32, 96, 14, 'H').rect(178, 39, 96, 2, '8');
        // the wet floor shines, only the strip with the prints on it is dry
        c.fill(poly([[186, 46], [266, 46], [316, 144], [90, 144]]), '5');
        const strip = join(...Array.from({ length: 26 }, (_, i) => { const [x, y] = onTrail(i / 25); return oval(x, y, 15 * nearness(y), 10.5 * nearness(y)); }));
        c.tint(strip, { 5: '4', 4: '3' });
        for (const [x, y, size] of STEPS) c.art(x - (PRINTS[size][0].length >> 1), y - (PRINTS[size].length >> 1), PRINTS[size]);
        c.fill(oval(290, 104, 12, 2), '2');
        cut(c, poly([[281, 88], [299, 88], [296, 104], [284, 104]]), '6');
        c.rect(285, 90, 3, 13, '7').fill(oval(290, 88, 9, 3), '0').fill(oval(290, 88, 8, 2), '8');
        c.fill(oval(174, 105, 14, 2.4), '3');
        cleaner(f, 174, 105, 121, 83);
        f.rect(117, 95, 1, 2, '8').rect(125, 98, 1, 2, '8').line(118, 125, 119, 117, 'w', 2).art(114, 109, DAISY);
      }),
      palette: CUT_GRASS,
    },
    people: [{ who: 'star', shirt: 'own', x: 92, footY: 118, action: 'walk_scan', frame: 4, view: 3, flip: true, faceMood: 'joy' }],
  },
} as const satisfies Record<string, TunnelPicture>;

