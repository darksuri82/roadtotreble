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
 * v15.1 a cut of a packed cell at a half or quarter step of its size (1.25, 1.5, 1.75 ... screen pixels per art
 * pixel): blown up a whole number of times, then eased down, so only the seams between art pixels are blended.
 * `box` is in pixels of the whole resized cell; the answer is its RGBA bytes.
 */
export function resizeHeroCell(words: Uint32Array, cell: number, scale: number, box: { x: number; y: number; w: number; h: number }): Uint8ClampedArray<ArrayBuffer> {
  const quarter = Math.round(scale * 4) % 2 === 1;
  const up = quarter ? Math.ceil(scale) : Math.round(scale * 2);
  const taps = (from: number, n: number) => {
    const at = new Int32Array(n * 2);
    const share = new Float32Array(n);
    for (let i = 0; i < n; i += 1) {
      const u = ((from + i + 0.5) / scale) * up - 0.5;
      const k = Math.floor(u);
      share[i] = u - k;
      at[i * 2] = Math.max(0, Math.min(cell - 1, Math.floor(k / up)));
      at[i * 2 + 1] = Math.max(0, Math.min(cell - 1, Math.floor((k + 1) / up)));
    }
    return { at, share };
  };
  const tx = taps(box.x, box.w);
  const ty = taps(box.y, box.h);
  const bytes = new Uint8Array(words.buffer, words.byteOffset, words.byteLength);
  const out = new Uint8ClampedArray(box.w * box.h * 4);
  for (let y = 0; y < box.h; y += 1) {
    const r0 = ty.at[y * 2] * cell;
    const r1 = ty.at[y * 2 + 1] * cell;
    const fy = ty.share[y];
    for (let x = 0; x < box.w; x += 1) {
      const c0 = tx.at[x * 2];
      const c1 = tx.at[x * 2 + 1];
      const o = (y * box.w + x) * 4;
      const a = r0 + c0;
      const w = words[a];
      if (w === words[r0 + c1] && w === words[r1 + c0] && w === words[r1 + c1]) {
        if (w !== 0) for (let k = 0; k < 4; k += 1) out[o + k] = bytes[a * 4 + k];
        continue;
      }
      const fx = tx.share[x];
      let red = 0;
      let green = 0;
      let blue = 0;
      let all = 0;
      for (let k = 0; k < 4; k += 1) {
        const i = ((k & 2 ? r1 : r0) + (k & 1 ? c1 : c0)) * 4;
        const part = (k & 2 ? fy : 1 - fy) * (k & 1 ? fx : 1 - fx) * bytes[i + 3];
        red += bytes[i] * part;
        green += bytes[i + 1] * part;
        blue += bytes[i + 2] * part;
        all += part;
      }
      if (all <= 0) continue;
      out[o] = red / all;
      out[o + 1] = green / all;
      out[o + 2] = blue / all;
      out[o + 3] = all;
    }
  }
  return out;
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
