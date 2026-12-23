import type { PixelCanvas } from './pixelCanvas';

export type SceneMood = 'dawn' | 'night';
export type ScenePlane = 'back' | 'front';

/** one-letter ink -> hex. P p + S s and N, the number on the shirt, are filled in with the club colours at render time */
export type ScenePalette = Readonly<Record<string, string>>;

export interface SceneLayer {
  /** `back` sits behind the manager sprite, `front` in front of it */
  plane: ScenePlane;
  canvas: PixelCanvas;
  /** opacity-only class from index.css; those layers vanish under prefers-reduced-motion */
  motion?: 'hero-pixel-twinkle' | 'hero-pixel-twinkle-delayed' | 'hero-pixel-twinkle-slow';
}

export interface SceneArt {
  palette: ScenePalette;
  /** repaints only the listed inks, so a mood never changes the drawing itself */
  moods?: Partial<Record<SceneMood, ScenePalette>>;
  paint: () => readonly SceneLayer[];
}

/** fixed scatter for rain, crowds and confetti-like detail: same picture on every render */
export function scatter(index: number, salt: number, range: number): number {
  let v = Math.imul(index + 1, 374761393) ^ Math.imul(salt + 7, 668265263);
  v = Math.imul(v ^ (v >>> 13), 1274126177);
  return ((v ^ (v >>> 16)) >>> 0) % range;
}
