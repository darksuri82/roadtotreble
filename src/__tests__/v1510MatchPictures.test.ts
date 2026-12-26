import { describe, expect, it } from 'vitest';
import { drawPitchSpriteSource, PITCH_SPRITE_ART_CELL } from '../engine/pitchPixelSprites';
import type { PitchSpriteFrameSource } from '../engine/pitchPixelSprites';
import { measureHeroCellBox } from '../engine/pitchSpriteBakeJobs';
import { resizeHeroCell } from '../engine/pitchSpriteCellPack';

/** A context that only remembers where on the screen each picture ended up. */
function trackingContext() {
  let tx = 0;
  let ty = 0;
  let sx = 1;
  const drawn: { left: number; right: number; top: number; bottom: number }[] = [];
  const ctx = {
    translate(x: number, y: number) {
      tx += x * sx;
      ty += y;
    },
    scale(x: number) {
      sx *= x;
    },
    drawImage(_img: unknown, ...a: number[]) {
      const [x, y, w, h] = a.length >= 8 ? a.slice(4) : a;
      const x0 = tx + x * sx;
      const x1 = tx + (x + w) * sx;
      drawn.push({ left: Math.min(x0, x1), right: Math.max(x0, x1), top: ty + y, bottom: ty + y + h });
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, drawn, at: () => ({ tx, ty, sx }) };
}

const CELL = PITCH_SPRITE_ART_CELL;

describe('v15.1.0 the finished pictures of the men', () => {
  it('1. a left-facing man is the mirror of the right-facing one about the middle of his cell, at every size', () => {
    for (const scale of [1, 1.25, 1.5, 1.75, 2]) {
      const size = Math.round(CELL * scale);
      const box = { x: Math.round(30 * scale), y: Math.round(12 * scale), w: Math.round(28 * scale), h: Math.round(70 * scale) };
      const { ctx, drawn, at } = trackingContext();
      const src = { canvas: {}, sx: 0, sy: 0, box, scale } as unknown as PitchSpriteFrameSource;
      const dx = 200;
      const dw = size / 2;
      drawPitchSpriteSource(ctx, src, dx, 100, dw, dw);
      drawPitchSpriteSource(ctx, { ...src, mirrored: true }, dx, 100, dw, dw);
      const [r, l] = drawn;
      const middle = dx + dw / 2;
      expect(l.left - middle, `${scale}`).toBeCloseTo(middle - r.right, 6);
      expect(l.right - middle, `${scale}`).toBeCloseTo(middle - r.left, 6);
      expect(l.top).toBeCloseTo(r.top, 6);
      expect(l.bottom).toBeCloseTo(r.bottom, 6);
      expect(at()).toEqual({ tx: 0, ty: 0, sx: 1 });
    }
  });

  it('2. the painted part is measured whole, and resized it keeps its colours and leaves the rest clear', () => {
    const words = new Uint32Array(CELL * CELL * 2);
    const red = 0xff0000ff;
    for (let y = 20; y < 60; y += 1) for (let x = 30; x < 50; x += 1) words[y * CELL + x] = red;
    const box = measureHeroCellBox(words, CELL);
    expect(box).toEqual({ x: 30, y: 20, w: 20, h: 40 });
    for (const scale of [1.25, 1.5, 1.75, 2]) {
      const cut = { x: Math.floor(28 * scale), y: Math.floor(18 * scale), w: Math.ceil(24 * scale), h: Math.ceil(44 * scale) };
      const out = resizeHeroCell(words, CELL, scale, cut);
      expect(out.length).toBe(cut.w * cut.h * 4);
      const px = (x: number, y: number) => [...out.slice((y * cut.w + x) * 4, (y * cut.w + x) * 4 + 4)];
      expect(px(cut.w >> 1, cut.h >> 1), `${scale}`).toEqual([255, 0, 0, 255]);
      expect(px(0, 0)[3], `${scale}`).toBe(0);
    }
  });
});
