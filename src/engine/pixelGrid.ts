/**
 * Shared pixel buffer for the clubhouse walk sheets and the pitch SD rig (its own module so the
 * clubhouse can bake players with the pitch rig without an import cycle).
 */
const NULL_CELL_TEMPLATES = new Map<number, readonly (string | null)[]>();

/** A fresh all-null cell array: copied from a cached template (~40x faster than Array.from per grid). */
export function createNullCells<T>(length: number): (T | null)[] {
  let template = NULL_CELL_TEMPLATES.get(length);
  if (!template) {
    template = Array.from({ length }, () => null);
    NULL_CELL_TEMPLATES.set(length, template);
  }
  return template.slice() as (T | null)[];
}

export class PixelGrid {
  public readonly w: number;
  public readonly h: number;
  private readonly cells: (string | null)[];

  constructor(w = 28, h = 40) {
    this.w = w;
    this.h = h;
    this.cells = createNullCells<string>(w * h);
  }

  public set(x: number, y: number, color: string): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    this.cells[iy * this.w + ix] = color;
  }

  public get(x: number, y: number): string | null {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.cells[y * this.w + x];
  }

  public fillRect(
    x: number,
    y: number,
    rw: number,
    rh: number,
    color: string,
  ): void {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const w = Math.round(rw);
    const h = Math.round(rh);
    for (let dy = 0; dy < h; dy += 1) {
      for (let dx = 0; dx < w; dx += 1) {
        this.set(x0 + dx, y0 + dy, color);
      }
    }
  }

  /** Inclusive horizontal span [x0..x1] on row y for smooth rounded pixel sculpting */
  public span(y: number, x0: number, x1: number, color: string): void {
    const iy = Math.round(y);
    const start = Math.round(Math.min(x0, x1));
    const end = Math.round(Math.max(x0, x1));
    for (let x = start; x <= end; x += 1) {
      this.set(x, iy, color);
    }
  }

  /** Adds a crisp 1px outer contour around all filled sprite pixels */
  public applyOuterOutline(outlineColor = '#141016'): void {
    const toOutline: number[] = [];
    for (let y = 0; y < this.h; y += 1) {
      for (let x = 0; x < this.w; x += 1) {
        if (this.cells[y * this.w + x] !== null) continue;
        if (
          this.get(x - 1, y) !== null ||
          this.get(x + 1, y) !== null ||
          this.get(x, y - 1) !== null ||
          this.get(x, y + 1) !== null
        ) {
          toOutline.push(y * this.w + x);
        }
      }
    }
    for (const idx of toOutline) {
      this.cells[idx] = outlineColor;
    }
  }

  public flush(ctx: CanvasRenderingContext2D): void {
    for (let y = 0; y < this.h; y += 1) {
      let x = 0;
      while (x < this.w) {
        const col = this.cells[y * this.w + x];
        if (!col) {
          x += 1;
          continue;
        }
        let run = 1;
        while (x + run < this.w && this.cells[y * this.w + x + run] === col) {
          run += 1;
        }
        ctx.fillStyle = col;
        ctx.fillRect(x, y, run, 1);
        x += run;
      }
    }
  }
}
