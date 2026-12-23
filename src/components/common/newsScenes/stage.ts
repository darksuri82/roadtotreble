import { HEAD_FRONT, SKIN } from '../pixelEventScenes/figures';
import { box, capsule, join, oval, PixelCanvas, poly } from '../pixelEventScenes/pixelCanvas';
import type { Material, Shape } from '../pixelEventScenes/pixelCanvas';
import { scatter } from '../pixelEventScenes/sceneTypes';
import type { SceneArt, SceneLayer, ScenePalette } from '../pixelEventScenes/sceneTypes';

/**
 * Props the news scenes share. Inks as in the event scenes, plus the other club: q Q R its colour (shade, base,
 * light), t T its trim, i j Y the shorts of its players. The shirts of a painted team are inks apart, because the
 * visitors may have changed theirs. See newsInks.
 */
export const W = 360;
export const H = 144;
export const OURS: Material = ['p', 'P', '+'];
export const THEIRS: Material = ['q', 'Q', 'R'];
export const OUR_SHIRT: Material = ['A', 'B', 'C'];
export const THEIR_SHIRT: Material = ['U', 'V', 'X'];
export const THEIR_SHORTS: Material = ['i', 'j', 'Y'];

/** everything below the row `y` */
export const below = (y: number): Shape => box(0, y, W, H - y);

/** the part of a shape for which `keep` holds */
export const only = (shape: Shape, keep: (x: number, y: number) => boolean): Shape => ({
  ...shape,
  has: (x, y) => keep(x, y) && shape.has(x, y),
});

const FACE = [
  '..HHHHH..',
  '.HhhHHHH.',
  '.HhHHHHH.',
  '.HHoHHoH.',
  'oOooooonn',
  'oO0oo0onn',
  '.Ooooonn.',
  '.Ooonoon.',
  '..onnnn..',
  '..ooonn..',
  '...nnn...',
];
const FACE_SHOUT = [
  '..HHHHH..',
  '.HhhHHHH.',
  '.HhHHHHH.',
  '.HHoHHoH.',
  'o0OooO0nn',
  'oO0oo0onn',
  '.Ooonoon.',
  '.Oo00onn.',
  '..o00on..',
  '..ooonn..',
  '...nnn...',
];

export type FanPose = 'still' | 'scarf' | 'fist' | 'hold' | 'spread' | 'point' | 'clap' | 'call' | 'head';

/** shoulder is at (0.78, 2.95); elbow and hand per pose, in head heights, for the right and the left arm */
const ARMS: Readonly<Record<FanPose, readonly [right: readonly number[], left: readonly number[]]>> = {
  still: [[0.98, 3.95, 0.72, 4.8], [-0.98, 3.95, -0.72, 4.8]],
  scarf: [[1.28, 2.35, 1.2, 1.2], [-1.28, 2.35, -1.2, 1.2]],
  fist: [[1.3, 2.4, 1.02, 1.15], [-0.98, 3.95, -0.72, 4.8]],
  hold: [[1.32, 2.2, 1.3, 0.75], [-0.98, 3.95, -0.6, 4.7]],
  spread: [[1.42, 3.2, 1.82, 2.2], [-1.42, 3.2, -1.82, 2.2]],
  point: [[1.38, 2.85, 2.02, 2.45], [-1.0, 3.9, -0.5, 4.3]],
  clap: [[1.02, 3.75, 0.16, 3.35], [-1.02, 3.75, -0.16, 3.35]],
  call: [[1.12, 3.35, 0.5, 2.55], [-1.12, 3.35, -0.5, 2.55]],
  head: [[1.28, 2.3, 0.52, 1.75], [-1.28, 2.3, -0.52, 1.75]],
};

export interface FanOptions {
  light?: -1 | 1;
  /** dark and light hair ink */
  hair?: readonly [string, string];
  skin?: Material;
  shout?: boolean;
  /** scarf round the neck */
  scarf?: readonly [string, string];
}

/** where `fan` puts the crown of the head and the middle of the body */
const FAN_CROWN = 1.5;

/** A supporter from the front, cut at the hips. `u` is the height of the head in pixels, 4 to 13. */
export function fan(u: number, coat: Material, pose: FanPose, options: FanOptions = {}): PixelCanvas {
  const { light = -1, hair = ['H', 'h'], skin = SKIN, shout = false, scarf } = options;
  const w = Math.ceil(u * 4.6);
  const f = new PixelCanvas(w, Math.ceil(u * 6));
  const c = w / 2;
  const X = (v: number) => c + v * u;
  const Y = (v: number) => v * u;
  const big = u >= 7;
  const body = { light, rim: u >= 5 ? 1 : 0, core: Math.max(1, Math.round(u / 4)) } as const;
  const limb = { light, rim: big ? 1 : 0, core: 1, ...(big ? { cut: '0' } : undefined) } as const;
  f.form(poly([[X(-0.86), Y(3.05)], [X(-0.42), Y(2.7)], [X(0.42), Y(2.7)], [X(0.86), Y(3.05)], [X(0.8), Y(6)], [X(-0.8), Y(6)]]), coat, body);
  if (big) f.rect(Math.round(X(0)), Math.round(Y(3.3)), 1, Math.round(Y(2.7)), coat[0]);
  const arms = () => {
    for (const [ex, ey, hx, hy] of ARMS[pose]) {
      const s = Math.sign(ex);
      f.form(join(capsule(X(s * 0.74), Y(3.05), u * 0.25, X(ex), Y(ey), u * 0.22), capsule(X(ex), Y(ey), u * 0.22, X(hx), Y(hy), u * 0.17)), coat, limb);
      f.form(oval(X(hx), Y(hy), Math.max(1, u * 0.2), Math.max(1, u * 0.21)), skin, { light, rim: 0, core: big ? 1 : 0 });
    }
  };
  if (pose !== 'head' && pose !== 'call') arms();
  if (u >= 12) {
    const x = Math.round(c - 6.5);
    const y = Math.round(Y(FAN_CROWN));
    f.art(x, y, HEAD_FRONT, { flip: light > 0, inks: { H: hair[0], h: hair[1], n: skin[0], o: skin[1], O: skin[2] } });
    if (shout) f.rect(x + 2, y + 5, 2, 1, '0').px(x + 4, y + 6, '0').rect(x + 9, y + 5, 2, 1, '0').px(x + 8, y + 6, '0').rect(x + 5, y + 10, 4, 3, '0').rect(x + 6, y + 10, 2, 1, '5').rect(x + 4, y + 13, 5, 1, skin[0]);
  }
  else if (u >= 8) f.art(Math.round(c - 4.5), Math.round(Y(FAN_CROWN)), shout ? FACE_SHOUT : FACE, { flip: light > 0, inks: { H: hair[0], h: hair[1], n: skin[0], o: skin[1], O: skin[2] } });
  else {
    const head = oval(c, Y(2.05), u * 0.46, u * 0.54);
    f.form(head, skin, { light, rim: 0, core: 1 });
    f.fill(only(head, (_, y) => y < Math.round(Y(1.98))), hair[0]);
    if (u >= 5) {
      f.tint(only(head, (x, y) => y < Y(1.82) && (x - c) * light > 0), { [hair[0]]: hair[1] });
      const eye = Math.round(Y(2.08));
      f.px(Math.floor(c - u * 0.2), eye, '0').px(Math.floor(c + u * 0.2), eye, '0');
      if (shout) f.rect(Math.floor(c - u * 0.1), Math.round(Y(2.32)), Math.max(1, Math.round(u * 0.22)), 1, '0');
    }
  }
  if (scarf) {
    const n = Math.round(Y(2.66));
    f.rect(Math.round(X(-0.48)), n, Math.round(u * 0.96), Math.max(1, Math.round(u * 0.24)), scarf[0]);
    f.rect(Math.round(X(-0.36)), n + 1, Math.max(1, Math.round(u * 0.26)), Math.round(u * 0.95), scarf[0]);
    for (let k = 0; k < 3; k++) f.rect(Math.round(X(-0.36)), n + 1 + Math.round(u * (0.12 + k * 0.32)), Math.max(1, Math.round(u * 0.26)), 1, scarf[1]);
  }
  if (pose === 'head' || pose === 'call') arms();
  return f;
}

/** blits a fan so that the crown of his head lands on (x, y) */
export function seat(c: PixelCanvas, f: PixelCanvas, u: number, x: number, y: number, inks?: Light, flip = false): void {
  c.blit(f, Math.round(x - f.width / 2), Math.round(y - u * FAN_CROWN), { inks, flip });
}

/** a scarf stretched between two raised hands */
export function heldScarf(c: PixelCanvas, x: number, y: number, w: number, h: number, a: string, b: string, edge: string): void {
  c.rect(x - 1, y - 1, w + 2, h + 2, edge);
  for (let i = 0; i < w; i += 1) c.rect(x + i, y + (Math.abs(i - w / 2) < w * 0.28 ? 1 : 0), 1, h, Math.floor(i / 4) % 2 ? b : a);
  for (let k = 0; k < h; k += 2) c.px(x - 2, y + k, a).px(x + w + 1, y + k, a);
}

export const DARK: Material = ['0', '1', '2'];
export const GREY: Material = ['1', '2', '3'];

/** ink swaps that say how much light somebody gets */
export type Light = Readonly<Record<string, string>>;

/** whose ground a picture shows; a neutral one is shared out between the two ends */
export type Venue = 'home' | 'away' | 'neutral';

/** One picture per ground, each painted when it is first shown. */
export const atVenues = (palette: ScenePalette, paint: (venue: Venue) => SceneLayer[]): Readonly<Record<Venue, SceneArt>> => ({
  home: { palette, paint: () => paint('home') },
  away: { palette, paint: () => paint('away') },
  neutral: { palette, paint: () => paint('neutral') },
});

/** Who sits where. A stair with empty seats lies between two blocks. */
export interface Stand {
  who: (x: number, y: number, u: number) => 'us' | 'them' | null;
  /** foot of each stair, and where it runs at the height `y` */
  stairs: readonly ((y: number) => number)[];
}

const STAIR = 22;

/** `corner` is the block our fans get at their ground; at ours nobody else is in the picture */
export function standOf(venue: Venue, corner: readonly [from: number, to: number], foot: number): Stand {
  const block = venue === 'home' ? [-W, 2 * W] : venue === 'neutral' ? [-W, W / 2 - STAIR / 2] : corner;
  const stairs = [block[0] - STAIR, block[1]].filter((x) => x > 0 && x < W);
  // every flight runs towards the middle as it climbs
  const at = (x: number, y: number) => Math.round(x + (W / 2 - x) * 0.0028 * (foot - y));
  return {
    who: (x, y, u) => {
      const [from, to] = [at(block[0], y), at(block[1], y)];
      if (x > from && x < to) return x > from + u * 0.4 && x < to - u * 0.4 ? 'us' : null;
      return x < from - STAIR - u * 0.4 || x > to + STAIR + u * 0.4 ? 'them' : null;
    },
    stairs: stairs.map((x) => (y: number) => at(x, y)),
  };
}

/** The way up between two blocks: steps, an empty seat on either side, a steward. Goes in before the rows. */
export function stairs(c: PixelCanvas, stand: Stand, top: number, foot: number, [shade, base, light]: Material): void {
  stand.stairs.forEach((x, k) => {
    for (let y = top; y < foot; y++) c.rect(x(y) - 2, y, STAIR + 4, 1, '0');
    for (let y = top; y < foot; y += 4) {
      const left = x(y) + 5;
      c.rect(left, y, 12, 4, '1').rect(left, y, 12, 1, '3').rect(left, y + 1, 12, 1, '2').px(left, y, '4').px(left + 11, y, '4');
    }
    for (let y = top; y < foot - 4; y += 7) for (const dx of [-1, 18]) c.rect(x(y) + dx + 1, y, 3, 1, '2').rect(x(y) + dx, y + 1, 5, 3, '2').rect(x(y) + dx, y + 1, 1, 3, '3').rect(x(y) + dx, y + 4, 5, 1, '1');
    if (k > 0) return;
    const u = 7;
    const y = Math.round(top + (foot - top) * 0.42);
    const f = fan(u, DARK, 'still', { hair: ['0', '1'] });
    const mid = Math.floor(f.width / 2);
    // the vest: open at the neck, one bright band, arms left dark
    const at = Math.round(u * 2.9);
    f.fill(poly([[mid - 4, at], [mid - 1.5, at], [mid + 0.5, at + 4], [mid + 2.5, at], [mid + 5, at], [mid + 5, at + 17], [mid - 4, at + 17]]), base);
    f.rect(mid - 4, at + 1, 1, 16, light).rect(mid + 3, at + 1, 1, 16, shade).rect(mid - 4, at + 8, 8, 1, '5').rect(mid, at + 5, 1, 12, shade);
    seat(c, f, u, x(y) + STAIR / 2, y, { O: 'o' });
  });
}

/** boards, seats and flags belong to whoever plays at home there; a neutral ground has colours of its own */
export const HOST_INKS: Readonly<Record<Venue, { readonly shade: string; readonly base: string; readonly light: string; readonly trim: string }>> = {
  home: { shade: 'p', base: 'P', light: '+', trim: 'S' },
  away: { shade: 'q', base: 'Q', light: 'R', trim: 'T' },
  neutral: { shade: '2', base: '3', light: '4', trim: '5' },
};

export interface FanRow {
  u: number;
  /** crown of the heads */
  y: number;
  step: number;
  salt: number;
  poses: readonly FanPose[];
  shout?: boolean;
  /** how the light falls on a man of this row */
  lit: (x: number) => Light;
  /** missing: only our people */
  stand?: Stand;
  /** what the other club's people do, when it is not the same */
  theirs?: readonly FanPose[];
}

/** supporters, one row of the stand */
export function fanRow(c: PixelCanvas, { u, y, step, salt, poses: ourPoses, shout: loud = false, lit, stand, theirs }: FanRow, light: -1 | 1): void {
  for (let i = -1; i * step < W + step; i++) {
    const x = Math.round(i * step + (salt % 2) * step * 0.5 + scatter(i + 2, salt, 3) - 1);
    const who = stand ? stand.who(x, y, u) : 'us';
    if (!who) continue;
    const us = who === 'us';
    const [club, trim] = us ? ['P', 'S'] : ['Q', 'T'];
    const shirt = us ? OURS : THEIRS;
    const poses = us ? ourPoses : (theirs ?? ourPoses);
    const shout = loud && (us || !theirs);
    const coat = [shirt, DARK, shirt, GREY][scatter(i + 2, salt + 1, 4)];
    const pose = poses[scatter(i + 2, salt + 2, poses.length)];
    const f = fan(u, coat, pose, {
      light,
      hair: ([['0', '1'], ['1', '2'], ['n', 'o'], ['0', '1']] as const)[scatter(i + 2, salt + 3, 4)],
      shout: shout && scatter(i + 2, salt + 4, 4) > 0,
      scarf: coat === shirt ? undefined : [club, trim],
    });
    seat(c, f, u, x, y + scatter(i + 2, salt + 5, 3), lit(x), pose !== 'scarf' && scatter(i + 2, salt + 6, 2) === 0);
    if (pose === 'scarf') heldScarf(c, Math.round(x - u * 1.25), Math.round(y - u * 0.62), Math.round(u * 2.5), Math.max(2, Math.round(u * 0.4)), club, trim, '0');
  }
}

/** light falling off through a stand: `HALF` one step down, `LOW` the rows nobody lights */
export const HALF: Light = { '+': 'P', P: 'p', p: '1', R: 'Q', Q: 'q', q: '1', O: 'o', o: 'n', '3': '2' };
export const LOW: Light = { '+': 'p', P: 'p', p: '1', R: 'q', Q: 'q', q: '1', O: 'n', o: 'n', n: '2', S: '4', T: '4', '3': '1', '2': '1' };

/** smoke off one flare: it widens and leans as it climbs, and only its underside is lit */
export function plume(c: PixelCanvas, x: number, y: number, lean: number, inks: readonly string[], salt: number): void {
  const puffs = Array.from({ length: 11 }, (_, k) => {
    const r = 3 + k * 0.95;
    return [x + lean * k * 1.9 + (scatter(k, salt, 9) - 4) * (0.4 + k * 0.12), y - 4 - k * 3.6, r] as const;
  }).reverse();
  inks.forEach((ink, t) => {
    const reach = [11, 9, 5, 2][t];
    puffs.forEach(([px, py, r], i) => {
      const k = 10 - i;
      if (k >= reach) return;
      const s = [1.2, 0.82, 0.5, 0.42][t];
      c.fill(oval(px - lean * r * 0.16 * t, py + r * 0.2 * t, r * s, r * s * 0.86), ink);
      // a second, smaller lobe breaks the outline
      c.fill(oval(px + (scatter(k, salt + 3, 3) - 1) * r * 0.75, py - r * 0.3 + r * 0.25 * t, r * s * 0.6, r * s * 0.52), ink);
    });
  });
}

/** burning flare: `halo`, `heat`, `core` from outside in */
export function flare(c: PixelCanvas, x: number, y: number, r: number, [halo, heat, core]: Material): void {
  c.fill(oval(x + 0.5, y + 0.5, r, r * 0.94), halo).fill(oval(x + 0.5, y + 0.5, r * 0.68, r * 0.64), heat).fill(oval(x + 0.5, y + 0.5, r * 0.36, r * 0.36), core);
  c.rect(x, y - r + 1, 1, r * 2 - 1, core).rect(x - r + 1, y, r * 2 - 1, 1, core);
}

/** mown grass running to a vanishing point: base ink over the whole field, `band` every other stripe */
export function grass(c: PixelCanvas, y: number, vx: number, near: number, far: number, base: string, band: string, bottom = H): void {
  c.rect(0, y, W, bottom - y, base);
  const n = Math.ceil(W / far) + 2;
  for (let i = -n; i < n; i += 2)
    c.tint(poly([[vx + i * far, y], [vx + (i + 1) * far, y], [vx + (i + 1) * near, bottom], [vx + i * near, bottom]]), { [base]: band });
}

/** tufts that keep a big green area from lying flat; `up` says which ink a tuft gets on which ground */
export function tufts(c: PixelCanvas, count: number, salt: number, top: number, up: Readonly<Record<string, string>>): void {
  for (let i = 0; i < count; i++) {
    const y = top + 2 + scatter(i, salt + 1, H - top - 3);
    const x = scatter(i, salt, W);
    const ink = up[c.at(x, y)];
    if (!ink) continue;
    const w = 1 + Math.round((y - top) / 26);
    c.rect(x, y, w, 1, ink).px(x + w, y - 1, ink);
  }
}

export const BALL = ['.665.', '66065', '60665', '56504', '.440.'];
export const BALL_BIG = ['..6666..', '.6600655', '66600665', '60666605', '60665005', '56665504', '.5500544', '..4444..'];

/** goal net: threads crossing at a slant, sagging a little towards the middle */
export function net(c: PixelCanvas, area: Shape, step: number, ink: string, slant = 1): void {
  for (let y = area.y0; y <= area.y1; y++)
    for (let x = area.x0; x <= area.x1; x++) {
      if (!area.has(x, y)) continue;
      const a = (((x + y * slant) % step) + step) % step;
      const b = (((x - y * slant) % step) + step) % step;
      if (a === 0 || b === 0) c.px(x, y, ink);
    }
}

/** lamp bank on a mast or a roof edge */
export function lamps(c: PixelCanvas, x: number, y: number, cols: number, rows: number, frame: string, glass: string, core: string): void {
  c.rect(x, y, cols * 5 + 1, rows * 5 + 1, frame);
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) c.rect(x + 1 + i * 5, y + 1 + j * 5, 4, 4, glass).rect(x + 2 + i * 5, y + 1 + j * 5, 2, 3, core);
}
