/**
 * v14.0.1 one painted figure → the RGBA words of its strip cell. Its own module, so the bake worker packs a
 * cell exactly the way the main thread does.
 */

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

/**
 * v15.0 fills `words` (cell x cell * 2, already zero) with a figure of 0xRRGGBB pixels (-1 = nothing): the top
 * half faces right, the bottom half is the mirrored copy.
 */
export function packHeroCell(pixels: Int32Array, words: Uint32Array, cell: number): void {
  for (let y = 0; y < cell; y += 1) {
    const right = y * cell;
    const left = (cell + y) * cell + cell - 1;
    for (let x = 0; x < cell; x += 1) {
      const c = pixels[right + x];
      if (c < 0) continue;
      const word = packRgbaWord(c >> 16, (c >> 8) & 255, c & 255, 255);
      words[right + x] = word;
      words[left - x] = word;
    }
  }
}
