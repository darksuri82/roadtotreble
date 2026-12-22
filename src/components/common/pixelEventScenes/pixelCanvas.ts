/**
 * Integer pixel grid for the event scenes. A scene is painted once with one-letter inks, then baked
 * to one SVG path per ink, so a 360x144 picture costs about twenty DOM nodes and never overdraws.
 */
export type Point = readonly [number, number];
/** shade, base, light */
export type Material = readonly [string, string, string];

export interface Shape {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  has: (x: number, y: number) => boolean;
}

export function capsule(ax: number, ay: number, ar: number, bx: number, by: number, br: number): Shape {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const r = Math.max(ar, br);
  return {
    x0: Math.floor(Math.min(ax, bx) - r),
    y0: Math.floor(Math.min(ay, by) - r),
    x1: Math.ceil(Math.max(ax, bx) + r),
    y1: Math.ceil(Math.max(ay, by) + r),
    has: (x, y) => {
      const px = x + 0.5 - ax;
      const py = y + 0.5 - ay;
      const t = Math.max(0, Math.min(1, (px * dx + py * dy) / len2));
      const ex = px - dx * t;
      const ey = py - dy * t;
      const rad = ar + (br - ar) * t;
      return ex * ex + ey * ey <= rad * rad;
    },
  };
}

export function oval(cx: number, cy: number, rx: number, ry: number): Shape {
  return {
    x0: Math.floor(cx - rx),
    y0: Math.floor(cy - ry),
    x1: Math.ceil(cx + rx),
    y1: Math.ceil(cy + ry),
    has: (x, y) => {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      return nx * nx + ny * ny <= 1;
    },
  };
}

export function poly(points: readonly Point[]): Shape {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return {
    x0: Math.floor(Math.min(...xs)),
    y0: Math.floor(Math.min(...ys)),
    x1: Math.ceil(Math.max(...xs)),
    y1: Math.ceil(Math.max(...ys)),
    has: (x, y) => {
      const px = x + 0.5;
      const py = y + 0.5;
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        if (ys[i] > py !== ys[j] > py && px < ((xs[j] - xs[i]) * (py - ys[i])) / (ys[j] - ys[i]) + xs[i]) inside = !inside;
      }
      return inside;
    },
  };
}

export function box(x: number, y: number, w: number, h: number): Shape {
  return { x0: x, y0: y, x1: x + w, y1: y + h, has: (px, py) => px >= x && py >= y && px < x + w && py < y + h };
}

export function join(...shapes: readonly Shape[]): Shape {
  return {
    x0: Math.min(...shapes.map((s) => s.x0)),
    y0: Math.min(...shapes.map((s) => s.y0)),
    x1: Math.max(...shapes.map((s) => s.x1)),
    y1: Math.max(...shapes.map((s) => s.y1)),
    has: (x, y) => shapes.some((s) => s.has(x, y)),
  };
}

export interface FormOptions {
  /** where the light comes from: -1 left, 1 right */
  light?: -1 | 1;
  /** how many pixels the lit rim and the shaded side take */
  rim?: number;
  core?: number;
  /** ink that separates this form from whatever it overlaps */
  cut?: string;
}

export interface PlaceOptions {
  flip?: boolean;
  /** swaps inks while copying */
  inks?: Readonly<Record<string, string>>;
}

const EMPTY = 0;

/** ink code -> ink code; unlisted inks map to themselves */
function swapTable(inks: Readonly<Record<string, string>> | undefined): Uint8Array {
  const table = Uint8Array.from({ length: 128 }, (_, i) => i);
  for (const [from, to] of Object.entries(inks ?? {})) table[from.charCodeAt(0)] = to.charCodeAt(0);
  return table;
}

export class PixelCanvas {
  readonly width: number;
  readonly height: number;
  private readonly cells: Uint8Array;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.cells = new Uint8Array(width * height);
  }

  px(x: number, y: number, ink: string): this {
    if (x >= 0 && y >= 0 && x < this.width && y < this.height) this.cells[y * this.width + x] = ink.charCodeAt(0);
    return this;
  }

  at(x: number, y: number): string {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return '';
    const v = this.cells[y * this.width + x];
    return v === EMPTY ? '' : String.fromCharCode(v);
  }

  rect(x: number, y: number, w: number, h: number, ink: string): this {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.px(i, j, ink);
    return this;
  }

  /** hollow box, one pixel thick */
  frame(x: number, y: number, w: number, h: number, ink: string): this {
    return this.rect(x, y, w, 1, ink)
      .rect(x, y + h - 1, w, 1, ink)
      .rect(x, y, 1, h, ink)
      .rect(x + w - 1, y, 1, h, ink);
  }

  line(ax: number, ay: number, bx: number, by: number, ink: string, thick = 1): this {
    let x = ax;
    let y = ay;
    const dx = Math.abs(bx - ax);
    const dy = -Math.abs(by - ay);
    const sx = ax < bx ? 1 : -1;
    const sy = ay < by ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.rect(x, y, dx > -dy ? 1 : thick, dx > -dy ? thick : 1, ink);
      if (x === bx && y === by) return this;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
      }
    }
  }

  fill(shape: Shape, ink: string): this {
    for (let y = shape.y0; y <= shape.y1; y++)
      for (let x = shape.x0; x <= shape.x1; x++) if (shape.has(x, y)) this.px(x, y, ink);
    return this;
  }

  /** repaints only the inks named in `inks`: this is how light pools and shadows are laid over a finished area */
  tint(shape: Shape, inks: Readonly<Record<string, string>>): this {
    const swap = swapTable(inks);
    const { width: w, cells } = this;
    for (let y = Math.max(0, shape.y0); y <= Math.min(this.height - 1, shape.y1); y++)
      for (let x = Math.max(0, shape.x0); x <= Math.min(w - 1, shape.x1); x++) {
        const v = cells[y * w + x];
        if (swap[v] !== v && shape.has(x, y)) cells[y * w + x] = swap[v];
      }
    return this;
  }

  /** three-tone volume: lit rim on the light side, core shadow on the far side */
  form(shape: Shape, [shade, base, light]: Material, options: FormOptions = {}): this {
    const { light: side = -1, rim = 1, core = 2, cut } = options;
    if (cut) {
      for (let y = shape.y0 - 1; y <= shape.y1 + 1; y++)
        for (let x = shape.x0 - 1; x <= shape.x1 + 1; x++) {
          if (this.at(x, y) === '' || shape.has(x, y)) continue;
          if (shape.has(x - 1, y) || shape.has(x + 1, y) || shape.has(x, y - 1) || shape.has(x, y + 1)) this.px(x, y, cut);
        }
    }
    for (let y = shape.y0; y <= shape.y1; y++)
      for (let x = shape.x0; x <= shape.x1; x++) {
        if (!shape.has(x, y)) continue;
        const lit = rim > 0 && (!shape.has(x + side * rim, y) || !shape.has(x, y - rim));
        const dark = core > 0 && (!shape.has(x - side * core, y) || !shape.has(x, y + 1));
        this.px(x, y, lit && !(dark && !shape.has(x - side, y)) ? light : dark ? shade : base);
      }
    return this;
  }

  /** hand-placed pixels; '.' leaves the cell alone */
  art(x: number, y: number, rows: readonly string[], options: PlaceOptions = {}): this {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const ink = row[options.flip ? row.length - 1 - i : i];
        if (ink !== '.') this.px(x + i, y + j, options.inks?.[ink] ?? ink);
      }
    });
    return this;
  }

  blit(from: PixelCanvas, x: number, y: number, options: PlaceOptions = {}): this {
    const swap = swapTable(options.inks);
    for (let j = Math.max(0, -y); j < Math.min(from.height, this.height - y); j++)
      for (let i = Math.max(0, -x); i < Math.min(from.width, this.width - x); i++) {
        const v = from.cells[j * from.width + (options.flip ? from.width - 1 - i : i)];
        if (v !== EMPTY) this.cells[(y + j) * this.width + x + i] = swap[v];
      }
    return this;
  }

  /** greedy rectangles per ink: runs are merged across a row, then down */
  bake(): Map<string, string> {
    const { width: w, height: h, cells } = this;
    const done = new Uint8Array(w * h);
    const out = new Map<string, string>();
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const at = y * w + x;
        const v = cells[at];
        if (v === EMPTY || done[at]) continue;
        let run = 1;
        while (x + run < w && cells[at + run] === v && !done[at + run]) run++;
        let rows = 1;
        grow: while (y + rows < h) {
          for (let i = 0; i < run; i++) {
            const k = (y + rows) * w + x + i;
            if (cells[k] !== v || done[k]) break grow;
          }
          rows++;
        }
        for (let j = 0; j < rows; j++) done.fill(1, (y + j) * w + x, (y + j) * w + x + run);
        const ink = String.fromCharCode(v);
        out.set(ink, `${out.get(ink) ?? ''}M${x} ${y}h${run}v${rows}h-${run}z`);
      }
    return out;
  }
}
