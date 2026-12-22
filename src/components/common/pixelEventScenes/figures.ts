import { box, capsule, join, oval, PixelCanvas, poly } from './pixelCanvas';
import type { FormOptions, Material } from './pixelCanvas';

/**
 * Body parts shared by every scene. Reserved inks: 0 outline, n/o/O skin (shade, base, light),
 * H/h hair. All art is lit from the left; blit with `flip` for the other side.
 */
export const SKIN: Material = ['n', 'o', 'O'];
/**
 * The one player a scene is about keeps inks of his own (u v W skin, x z hair), so when the event names
 * him the scene takes his match look and nobody else in the room changes. See sceneInks.
 */
export const SUBJECT_SKIN: Material = ['u', 'v', 'W'];
/** the club's shorts, in the tones the room has: worked out in sceneInks */
export const SHORTS: Material = ['k', 'l', 'm'];
/** A goalkeeper has a shirt, shorts and gloves of his own; on anyone else these are the club kit and bare hands. */
export const SUBJECT_SHIRT: Material = ['A', 'B', 'C'];
export const SUBJECT_SHORTS: Material = ['D', 'E', 'F'];
export const SUBJECT_HANDS: Material = ['I', 'J', 'K'];
export const SUBJECT_INKS = {
  n: 'u', o: 'v', O: 'W', H: 'x', h: 'z',
  p: 'A', P: 'B', '+': 'C', S: 'L',
  k: 'D', l: 'E', m: 'F',
} as const;
const CUT: FormOptions = { cut: '0' };

export const HEAD_FRONT = [
  '....HHHHH....',
  '..HHhhhHHHH..',
  '.HHhhHHHHHHH.',
  '.HhhHHHHHHHH.',
  '.HhHHoHHHoHH.',
  '.HHOoooooonH.',
  '.HOOooooonnH.',
  '.oO00ooo00nn.',
  '.oOooooooonn.',
  '..Ooooonoonn.',
  '..Ooooonoon..',
  '..Ooonnnonn..',
  '...ooooonn...',
  '....onnnn....',
  '....nnnn.....',
  '....nnnn.....',
];

export const HEAD_SIDE = [
  '...HHHHHH....',
  '..HhhhHHHHH..',
  '.HhhhHHHHHHH.',
  '.HhhHHHHHHHH.',
  '.HhHHHHHHoo..',
  '.HHHHHHoooo..',
  '.HHHnHoooo0..',
  '.HHHonooooo..',
  '..HHnnoooooO.',
  '...Hnnooooo..',
  '....nnooooo..',
  '....nnooo0...',
  '....nnnooo...',
  '....nnnnn....',
  '....nnnn.....',
  '....nnnn.....',
];

export const HEAD_BACK = [
  '....HHHHH....',
  '..HHhhhHHHH..',
  '.HHhhhhHHHHH.',
  '.HhhhhHHHHHH.',
  '.HhhhHHHHHHH.',
  '.HhhHHHHHHHH.',
  'oHhHHHHHHHHHn',
  'oHHHHHHHHHHHn',
  '.HHHHHHHHHHH.',
  '.HHHHHHHHHHH.',
  '..HHHHHHHHH..',
  '..oHHHHHHHn..',
  '...ooHHHnn...',
  '....oonnn....',
  '....oonnn....',
];

export const HEAD_BOWED = [
  '....HHHHH....',
  '..HHhhhhHHH..',
  '.HHhhhhhhHHH.',
  '.HhhhhhhHHHH.',
  'HHhhhhhHHHHHH',
  'HhhhhhHHHHHHH',
  'HHhhhHHHHHHHH',
  'HHHhHHHHHHHHH',
  'oHHHHHHHHHHHn',
  'oHHHHHHHHHHHn',
  '.HHHHHHHHHHH.',
  '..HoHHoHHnH..',
  '..ooooooonn..',
  '...oonnonn...',
  '....nnnnn....',
];

export interface KitInks {
  shirt: Material;
  shorts: Material;
  socks: Material;
  /** upper of the boot: lighter than the floor shadow it stands in */
  boot: string;
  /** bright line under the boot, so the foot ends on the floor and not in the dark */
  sole: string;
}

/** boot seen head-on or from behind: laces edge, upper, one-pixel sole. 3 pixels tall */
function boot(c: PixelCanvas, x: number, y: number, w: number, kit: KitInks): void {
  c.rect(x + 1, y, w - 2, 1, kit.boot).rect(x, y + 1, w, 1, kit.boot).rect(x, y + 2, w, 1, kit.sole);
}

/** shirt numbers, two sizes so near and far players keep one pixel size */
const DIGITS_SMALL: Readonly<Record<string, readonly string[]>> = {
  '3': ['xx.', '..x', '.x.', '..x', 'xx.'],
  '4': ['x.x', 'x.x', 'xxx', '..x', '..x'],
  '5': ['xxx', 'x..', 'xx.', '..x', 'xx.'],
  '6': ['.xx', 'x..', 'xxx', 'x.x', 'xxx'],
  '8': ['xxx', 'x.x', 'xxx', 'x.x', 'xxx'],
  '9': ['xxx', 'x.x', 'xxx', '..x', 'xx.'],
};
const DIGITS_TALL: Readonly<Record<string, readonly string[]>> = {
  '4': ['x...x.', 'x...x.', 'x...x.', 'xxxxxx', '....x.', '....x.', '....x.', '....x.'],
  '5': ['xxxxxx', 'x.....', 'xxxxx.', '.....x', '.....x', '.....x', 'x....x', '.xxxx.'],
};

export function shirtNumber(c: PixelCanvas, cx: number, y: number, digit: string, ink: string, tall = false): void {
  const rows = (tall ? DIGITS_TALL : DIGITS_SMALL)[digit];
  if (rows) c.art(Math.round(cx - rows[0].length / 2), y, rows, { inks: { x: ink } });
}

/** back view, hands on hips, weight on one leg. 40x66, feet at y 63, centre x 20 */
export function standingBackHandsOnHips(kit: KitInks): PixelCanvas {
  const f = new PixelCanvas(40, 66);
  const leg = (hx: number, kx: number, ax: number) => {
    f.form(capsule(hx, 40, 3.8, kx, 48, 3), SKIN);
    f.form(join(capsule(kx, 50, 2.9, ax, 54, 3), capsule(ax, 54, 3, ax, 60, 2)), kit.socks);
    boot(f, Math.round(ax) - 3, 61, 6, kit);
  };
  leg(16, 15.5, 15);
  leg(24, 25.5, 26.5);
  f.form(poly([[13, 33], [27, 33], [29, 45], [21, 45], [20, 42], [19, 45], [11, 45]]), kit.shorts, CUT);
  for (const s of [-1, 1]) {
    const x = (v: number) => 20 + s * v;
    f.form(join(capsule(x(8.5), 20, 3, x(14.5), 27, 2.4), capsule(x(14.5), 27, 2.4, x(8), 34, 1.8)), SKIN, CUT);
    f.form(capsule(x(8.5), 19.5, 3.6, x(12.5), 24.5, 3.2), kit.shirt, CUT);
  }
  f.form(poly([[11, 17], [15, 15], [25, 15], [29, 17], [28.4, 26], [27, 35], [13, 35], [11.6, 26]]), kit.shirt, { rim: 2, core: 3 });
  f.art(13, 0, HEAD_BACK);
  return f;
}

/** seated on a bench, elbows on knees, hands hanging. 40x60, feet at y 57, centre x 20 */
export function seatedElbowsOnKnees(
  kit: KitInks,
  head: 'bowed' | 'towel' | 'hands',
  towel: Material,
  palms: Material = SKIN,
): PixelCanvas {
  const f = new PixelCanvas(40, 60);
  for (const s of [-1, 1]) {
    const x = (v: number) => 20 + s * v;
    f.form(join(capsule(x(8), 42, 3, x(8.5), 47, 3), capsule(x(8.5), 47, 3, x(8), 54, 2)), kit.socks);
    boot(f, s < 0 ? 8 : 26, 55, 7, kit);
    f.form(capsule(x(8), 40, 3.4, x(8.5), 43, 2.8), SKIN);
  }
  f.form(poly([[9, 32], [31, 32], [33, 41], [24, 43], [20, 40], [16, 43], [7, 41]]), kit.shorts, CUT);
  f.form(poly([[9, 19], [14, 15], [26, 15], [31, 19], [31, 33], [27, 37], [13, 37], [9, 33]]), kit.shirt, { rim: 2, core: 4 });
  const hands = head === 'hands';
  for (const s of [-1, 1]) {
    const x = (v: number) => 20 + s * v;
    const fore = hands ? capsule(x(9.5), 36, 2.4, x(5), 21, 2) : capsule(x(10), 36, 2.4, x(2), 44, 1.8);
    f.form(join(capsule(x(11), 24, 2.8, x(10), 36, 2.4), fore), SKIN, CUT);
    f.form(capsule(x(10.5), 20.5, 3.6, x(11), 27, 3.1), kit.shirt, { cut: kit.shirt[0] });
  }
  if (!hands) f.form(oval(20, 45, 3.2, 2.4), palms, CUT);
  if (head === 'towel') {
    f.form(join(oval(20, 14, 8, 8.5), poly([[12, 14], [28, 14], [30.5, 27], [25.5, 28], [24, 20], [16, 20], [14.5, 28], [9.5, 27]])), towel, { rim: 2, core: 3, cut: '0' });
    f.fill(oval(20.5, 19.5, 4, 4), '0');
    f.rect(18, 20, 5, 2, 'n');
  } else {
    f.art(13, hands ? 6 : 7, HEAD_BOWED);
    if (hands) {
      f.form(oval(15, 18.5, 2.6, 3.6), SKIN, CUT);
      f.form(oval(25, 18.5, 2.6, 3.6), SKIN, CUT);
    }
  }
  return f;
}

/** back view, forearm and forehead against the wall. 34x66, feet at y 63 */
export function leaningOnWall(kit: KitInks): PixelCanvas {
  const f = new PixelCanvas(34, 66);
  const leg = (hx: number, kx: number, ax: number) => {
    f.form(capsule(hx, 40, 3.8, kx, 48, 3), SKIN);
    f.form(join(capsule(kx, 50, 2.9, ax, 54, 3), capsule(ax, 54, 3, ax, 60, 2)), kit.socks);
    boot(f, Math.round(ax) - 3, 61, 6, kit);
  };
  leg(14, 13.5, 13);
  leg(21.5, 23, 24);
  f.form(poly([[11, 33], [24, 33], [26.5, 45], [18.5, 45], [17.5, 42], [16.5, 45], [9, 45]]), kit.shorts, CUT);
  // hanging arm
  f.form(join(capsule(26, 20, 2.8, 28, 29, 2.3), capsule(28, 29, 2.3, 27, 37, 1.8)), SKIN, CUT);
  f.form(capsule(25.5, 19.5, 3.5, 27.6, 26, 3.1), kit.shirt, CUT);
  f.form(poly([[8, 17.5], [12, 15], [23, 15], [27.5, 17.5], [26, 26], [24.5, 35], [10.5, 35], [9.5, 26]]), kit.shirt, { rim: 2, core: 3 });
  f.art(10, 3, HEAD_BACK);
  // raised arm: the forehead rests on the forearm, fist on the locker
  f.form(join(capsule(9, 19, 2.8, 4.5, 9, 2.5), capsule(4.5, 9, 2.4, 21, 3, 1.9)), SKIN, CUT);
  f.form(oval(22.5, 2.8, 2.6, 2.4), SKIN, CUT);
  f.form(capsule(10, 20, 3.6, 6.4, 13, 3.1), kit.shirt);
  return f;
}

/** side view facing right, playing a short pass: far leg planted, near foot through the ball. 46x66, feet at y 63 */
export function passingSide(kit: KitInks): PixelCanvas {
  const f = new PixelCanvas(46, 66);
  // arm behind for balance, then the planted leg
  f.form(join(capsule(12, 20, 2.8, 5, 27, 2.3), capsule(5, 27, 2.3, 2.5, 34, 1.8)), SKIN);
  f.form(capsule(16, 40, 3.8, 15.5, 48, 3), SKIN);
  f.form(join(capsule(15.5, 49, 2.9, 15, 54, 3), capsule(15, 54, 3, 14.5, 60, 2)), kit.socks);
  f.rect(12, 61, 7, 1, kit.boot).rect(12, 62, 8, 1, kit.boot).rect(12, 63, 8, 1, kit.sole);
  // the striking leg, inside of the foot open to the ball
  f.form(capsule(20, 40, 3.9, 25, 47.5, 3.1), SKIN, CUT);
  f.form(join(capsule(25.5, 48, 2.9, 28, 52, 2.9), capsule(28, 52, 2.9, 31.5, 57, 2)), kit.socks, CUT);
  f.rect(31, 57, 5, 1, kit.boot).rect(31, 58, 7, 2, kit.boot).rect(32, 60, 6, 1, kit.sole);
  f.form(poly([[10, 33], [23, 33], [27, 43], [19, 46], [17, 43], [15, 46], [9, 45]]), kit.shorts, CUT);
  f.form(poly([[9, 19], [12, 15.5], [20, 15], [23.5, 18], [24, 26], [23, 35], [10, 35], [9.5, 27]]), kit.shirt, { rim: 2, core: 3 });
  f.art(9, 1, HEAD_SIDE);
  f.form(join(capsule(17, 20.5, 2.8, 23, 28, 2.3), capsule(23, 28, 2.3, 29, 26, 1.8)), SKIN, CUT);
  f.form(capsule(16.5, 20, 3.6, 20, 25, 3.1), kit.shirt, CUT);
  return f;
}

export interface SuitInks {
  coat: Material;
  trousers: Material;
  shirt: Material;
  tie: string;
  shoe: string;
}

/** side view facing right, right arm out for a handshake. 44x64, feet at y 61, hand near (40, 31) */
export function suitHandshake(suit: SuitInks, head: readonly string[] = HEAD_SIDE): PixelCanvas {
  const f = new PixelCanvas(44, 66);
  f.form(join(capsule(14, 38, 4.4, 11.5, 48, 3.4), capsule(11.5, 48, 3.4, 10, 60, 2.4)), suit.trousers);
  f.form(join(capsule(18, 38, 4.4, 20, 48, 3.4), capsule(20, 48, 3.4, 20, 60, 2.4)), suit.trousers, CUT);
  f.rect(8, 61, 7, 3, suit.shoe).rect(18, 61, 7, 3, suit.shoe);
  f.form(poly([[9, 19], [12, 16], [20, 15.5], [24, 19], [24.5, 28], [23.5, 42], [9, 43], [8.5, 30]]), suit.coat, { rim: 2, core: 3 });
  // shirt wedge and tie on the open side of the coat
  f.fill(poly([[18, 15], [22.5, 17], [24, 24], [22.6, 27]]), suit.shirt[1]);
  f.line(20, 16, 22, 26, suit.tie).line(21, 16, 23, 25, suit.tie);
  f.art(9, 1, head);
  // near arm, elbow bent, reaching forward
  f.form(join(capsule(13.5, 20.5, 3.5, 17, 31, 2.9), capsule(17, 31, 2.9, 31, 31.5, 2.3)), suit.coat, { cut: '0', rim: 1, core: 2 });
  f.fill(box(32, 29, 2, 5), suit.shirt[2]);
  f.form(oval(36.5, 31.5, 3.2, 2.4), SKIN, CUT);
  return f;
}

/** front view at a table, cut at the belt. 40x46, centre x 20 */
export function seatedDirector(suit: SuitInks, pose: 'hands' | 'pen' | 'chin', head: readonly string[] = HEAD_FRONT): PixelCanvas {
  const f = new PixelCanvas(44, 46);
  f.form(poly([[9, 24], [13, 19], [19, 16.5], [25, 16.5], [31, 19], [35, 24], [35, 46], [9, 46]]), suit.coat, { rim: 2, core: 4 });
  f.fill(poly([[18, 16], [26, 16], [22.5, 32]]), suit.shirt[1]);
  f.line(22, 18, 22, 29, suit.tie).line(21, 20, 21, 27, suit.tie);
  // lapels
  f.line(17, 17, 21, 32, '0').line(27, 17, 23, 32, '0');
  f.art(16, 1, head);
  const sleeve = { cut: '0', rim: 1, core: 2 } as const;
  if (pose === 'chin') {
    f.form(join(capsule(34, 27, 3.6, 36, 40, 3), capsule(36, 40, 3, 28, 23, 2.4)), suit.coat, sleeve);
    f.form(oval(26.5, 17.5, 2.6, 2.6), SKIN, CUT);
    f.form(join(capsule(10.5, 27, 3.6, 8, 40, 3), capsule(8, 40, 3, 22, 43, 2.4)), suit.coat, sleeve);
    f.form(oval(24, 43, 3, 2), SKIN, CUT);
  } else {
    f.form(join(capsule(10.5, 27, 3.6, 7.5, 39, 3), capsule(7.5, 39, 3, 17, 42.5, 2.4)), suit.coat, sleeve);
    f.form(join(capsule(33.5, 27, 3.6, 36.5, 39, 3), capsule(36.5, 39, 3, 27, 42.5, 2.4)), suit.coat, sleeve);
    f.form(oval(20, 42.5, 3, 2.2), SKIN, CUT);
    f.form(oval(25, 42.5, 3, 2.2), SKIN, CUT);
    if (pose === 'pen') f.line(17, 43, 13, 37, suit.shirt[2]);
  }
  return f;
}

/** player seen from behind, walking out. `u` is the height of the head in pixels */
export function playerBack(
  u: number,
  kit: KitInks,
  light: -1 | 1,
  number: string,
  ink: string,
  { palms = SKIN, heelsUp = 0 }: { palms?: Material; heelsUp?: number } = {},
): PixelCanvas {
  const w = Math.ceil(u * 3.2);
  const h = Math.ceil(u * 5.4) + heelsUp;
  const f = new PixelCanvas(w, h);
  const c = w / 2;
  const at = (v: number) => v * u;
  const lit = { light, rim: Math.max(1, Math.round(u / 9)), core: Math.max(1, Math.round(u / 4.5)) } as const;
  for (const s of [-1, 1]) {
    const x = (v: number) => c + s * v * u;
    f.form(capsule(x(0.36), at(3.0), u * 0.3, x(0.42), at(3.8), u * 0.24), SKIN, lit);
    f.form(join(capsule(x(0.42), at(3.9), u * 0.23, x(0.42), at(4.3), u * 0.25), capsule(x(0.42), at(4.3), u * 0.25, x(0.4), at(4.95), u * 0.16)), kit.socks, lit);
    // heel, then the wider sole, on whole pixels at every player size
    const half = Math.max(2, Math.round(u * 0.26));
    const mid = Math.round(x(0.42));
    const top = Math.round(at(4.95));
    const tall = Math.max(2, Math.round(u * 0.2));
    f.rect(mid - half + 1, top, half * 2 - 2, tall, kit.boot).rect(mid - half, top + 1, half * 2, tall - 1, kit.boot).rect(mid - half, top + tall, half * 2, 1, kit.sole);
    // up on the toes: the whole sole faces us, down to the tip of the boot
    if (heelsUp) f.rect(mid - half + 1, top + tall + 1, half * 2 - 2, heelsUp, kit.sole).rect(mid - half + 1, top + tall + heelsUp, half * 2 - 2, 1, kit.boot);
  }
  f.form(poly([[c - at(0.6), at(2.6)], [c + at(0.6), at(2.6)], [c + at(0.74), at(3.5)], [c + at(0.06), at(3.5)], [c, at(3.3)], [c - at(0.06), at(3.5)], [c - at(0.74), at(3.5)]]), kit.shorts, { ...lit, cut: '0' });
  f.form(poly([[c - at(0.86), at(1.3)], [c - at(0.4), at(1.08)], [c + at(0.4), at(1.08)], [c + at(0.86), at(1.3)], [c + at(0.7), at(2.0)], [c + at(0.62), at(2.75)], [c - at(0.62), at(2.75)], [c - at(0.7), at(2.0)]]), kit.shirt, lit);
  for (const s of [-1, 1]) {
    const x = (v: number) => c + s * v * u;
    f.form(join(capsule(x(0.78), at(1.45), u * 0.22, x(0.93), at(2.15), u * 0.18), capsule(x(0.93), at(2.15), u * 0.18, x(0.86), at(2.85), u * 0.15)), SKIN, { ...lit, core: 1, cut: '0' });
    f.form(oval(x(0.86), at(2.9), u * 0.17, u * 0.2), palms, { ...lit, core: 1 });
    f.form(capsule(x(0.72), at(1.4), u * 0.27, x(0.88), at(1.92), u * 0.24), kit.shirt, { light, rim: s === light ? lit.rim : 0, core: s === light ? 0 : lit.core });
    // crease from the armpit down
    f.rect(Math.round(x(0.62)) - (s > 0 ? 0 : 1), Math.round(at(1.72)), 1, Math.round(at(0.85)), kit.shirt[0]);
  }
  shirtNumber(f, c, Math.round(at(1.55)), number, ink, u >= 15);
  f.form(box(Math.round(c - at(0.2)), Math.round(at(0.85)), Math.round(at(0.4)), Math.round(at(0.3))), SKIN, { ...lit, core: 1 });
  for (const s of [-1, 1]) f.form(oval(c + s * at(0.45), at(0.58), u * 0.1, u * 0.15), SKIN, { light, core: 0 });
  f.form(oval(c, at(0.52), u * 0.46, u * 0.52), ['H', 'H', 'h'], { light, rim: Math.max(1, Math.round(u / 7)), core: 0 });
  return f;
}

/** photographer from behind, camera held over the head, screen towards us. 48x72, flash head at (24, 3) */
export function photographer(coat: Material, hair: 'short' | 'cap' | 'tail', cap: Material): PixelCanvas {
  const f = new PixelCanvas(48, 80);
  f.form(poly([[7, 41], [12, 36], [19, 33], [29, 33], [36, 36], [41, 41], [42, 80], [6, 80]]), coat, { rim: 2, core: 5 });
  // hood or collar, strap across the back, shoulder seam
  f.form(oval(24, 36, 8, 4.5), coat, { cut: '0', rim: 1, core: 2 });
  f.line(13, 37, 33, 60, '0', 2).line(14, 36, 34, 59, coat[2]);
  f.line(34, 62, 34, 79, '0').line(13, 50, 13, 79, coat[0]);
  // upper arms out, forearms up to the camera
  for (const s of [-1, 1]) {
    const x = (v: number) => 24 + s * v;
    f.form(join(capsule(x(15), 42, 4, x(18), 33, 3.6), capsule(x(18), 33, 3.6, x(12.5), 18, 2.7)), coat, { cut: '0', rim: 1, core: 2 });
    f.form(oval(x(12), 14, 2.8, 3.2), SKIN, CUT);
  }
  f.art(17, 20, HEAD_BACK);
  if (hair === 'cap') {
    f.form(poly([[17, 28], [18, 22], [21, 19.5], [27, 19.5], [30, 22], [31, 28]]), cap, { rim: 2, core: 3 });
    f.rect(21, 27, 6, 2, '0');
  } else if (hair === 'tail') f.form(capsule(24, 28, 2.4, 25, 41, 1.7), ['H', 'H', 'h'], CUT);
  // camera back: screen lit, one red lamp
  f.rect(13, 7, 22, 13, '0').rect(14, 8, 20, 11, coat[2]).rect(14, 8, 20, 1, '4').rect(16, 10, 13, 8, '0').rect(17, 11, 11, 6, '5').rect(17, 15, 11, 2, 'P').rect(21, 12, 3, 5, '1').rect(31, 11, 2, 2, 'R').rect(31, 15, 2, 2, '4');
  f.rect(19, 1, 10, 7, '0').rect(20, 2, 8, 4, '4');
  return f;
}
