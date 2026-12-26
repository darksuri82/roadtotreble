import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { CHAR_RENDER_RES } from '../../engine/clubhouseCharacterSprites';

/** The widest canvas a 4x scale is given to: beyond it the scale is 3x, so a desktop screen is never drawn at 2560 px. */
const MAX_CANVAS_PX = 2048;

export interface CanvasRenderScale {
  /** canvas pixels per world pixel */
  readonly res: number;
  /** the canvas holds more pixels than are shown: it has to be scaled down smoothly (a pixelated downscale drops rows) */
  readonly smooth: boolean;
}

/** Canvas pixels per world pixel for a canvas shown `shownPx` device pixels wide. */
export function resolveCanvasRenderScale(worldWidth: number, shownPx: number): CanvasRenderScale {
  const res =
    shownPx <= worldWidth * CHAR_RENDER_RES * 1.15
      ? CHAR_RENDER_RES
      : worldWidth * CHAR_RENDER_RES * 2 <= MAX_CANVAS_PX
        ? CHAR_RENDER_RES * 2
        : CHAR_RENDER_RES + 1;
  return { res, smooth: worldWidth * res > shownPx + 0.5 };
}

/** Follows the size the canvas is shown at. `resRef` is for the draw loop, `scale` for the canvas element. */
export function useCanvasRenderScale(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  worldWidth: number,
): { scale: CanvasRenderScale; resRef: RefObject<number> } {
  const [scale, setScale] = useState<CanvasRenderScale>({ res: CHAR_RENDER_RES, smooth: false });
  const resRef = useRef<number>(CHAR_RENDER_RES);
  useEffect(() => {
    resRef.current = scale.res;
  }, [scale.res]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => {
      const shownPx = canvas.clientWidth * (window.devicePixelRatio || 1);
      if (shownPx <= 0) return;
      const next = resolveCanvasRenderScale(worldWidth, shownPx);
      setScale((prev) => (prev.res === next.res && prev.smooth === next.smooth ? prev : next));
    });
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [canvasRef, worldWidth]);
  return { scale, resRef };
}
