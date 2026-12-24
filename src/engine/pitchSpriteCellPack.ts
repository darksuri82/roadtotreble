/**
 * v14.0.1 one painted figure (a `PixelGrid`) → the RGBA words of its strip cell. Its own module, so the
 * bake worker packs a cell exactly the way the main thread does.
 */
import type { PixelGrid } from './pixelGrid';

// --- v12.38 instant start: one 32-bit word per pixel, flushed to the strip with putImageData ---
const STRIP_LITTLE_ENDIAN = new Uint8Array(new Uint32Array([0x01020304]).buffer)[0] === 0x04;
const packedStripColors = new Map<string, number>();

function packRgbaWord(r: number, g: number, b: number, a: number): number {
  return STRIP_LITTLE_ENDIAN
    ? ((a << 24) | (b << 16) | (g << 8) | r) >>> 0
    : ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
}

/** CSS colour (#rgb, #rgba, #rrggbb, #rrggbbaa, rgb(), rgba()) → one RGBA word for ImageData (0 = unknown). */
export function packPitchStripColor(col: string): number {
  const hit = packedStripColors.get(col);
  if (hit !== undefined) return hit;
  let packed = 0;
  const s = col.trim();
  if (s.startsWith('#')) {
    const h = s.slice(1);
    const short = h.length === 3 || h.length === 4;
    const long = h.length === 6 || h.length === 8;
    if ((short || long) && /^[0-9a-f]+$/i.test(h)) {
      const ch = (i: number): number =>
        short ? parseInt(h[i] + h[i], 16) : parseInt(h.slice(i * 2, i * 2 + 2), 16);
      const hasAlpha = h.length === 4 || h.length === 8;
      packed = packRgbaWord(ch(0), ch(1), ch(2), hasAlpha ? ch(3) : 255);
    }
  } else {
    const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+)(%?))?\s*\)$/i.exec(s);
    if (m) {
      const alpha = m[4] === undefined ? 1 : m[5] === '%' ? Number(m[4]) / 100 : Number(m[4]);
      const c = (v: string): number => Math.max(0, Math.min(255, Math.round(Number(v))));
      packed = packRgbaWord(c(m[1]), c(m[2]), c(m[3]), Math.max(0, Math.min(255, Math.round(alpha * 255))));
    }
  }
  if (!Number.isFinite(packed)) packed = 0;
  packedStripColors.set(col, packed);
  return packed;
}

export interface UnpackedStripPixel {
  readonly x: number;
  readonly y: number;
  readonly col: string;
}

/**
 * Fills `words` (cellW x cellH * 2, already zero) with the figure: the top half faces right, the bottom
 * half is the mirrored copy. Returns the pixels whose colour could not be packed (null = none).
 */
export function packGridCell(
  grid: PixelGrid,
  words: Uint32Array,
  cellW: number,
  cellH: number,
): UnpackedStripPixel[] | null {
  const w = Math.min(grid.w, cellW);
  const h = Math.min(grid.h, cellH);
  let unknown: UnpackedStripPixel[] | null = null;
  for (let y = 0; y < h; y += 1) {
    const rowRight = y * cellW;
    const rowLeft = (cellH + y) * cellW;
    for (let x = 0; x < w; x += 1) {
      const col = grid.get(x, y);
      if (!col) continue;
      const word = packPitchStripColor(col);
      if (word === 0) {
        (unknown ??= []).push({ x, y, col });
        continue;
      }
      words[rowRight + x] = word;
      words[rowLeft + (grid.w - 1 - x)] = word;
    }
  }
  return unknown;
}
