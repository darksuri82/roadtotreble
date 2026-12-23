// ============================================================================
// v13.0 - the size one art pixel gets on the glass
// ----------------------------------------------------------------------------
// The broadcast camera zooms continuously, so a 64px figure used to land on 0.84-1.38 device pixels per
// art pixel: nearest-neighbour then dropped whole rows of the face, the number and the outline, and which
// rows went changed as he ran. The figure is now drawn at a snapped size instead (the turf keeps the
// camera's own zoom): whole device pixels, or a clean half step on dense phone screens.
// Pure helpers, render-only. No runtime imports.
// ============================================================================

/** Screens at least this dense may use half steps: a half-blended device pixel is invisible there. */
export const CRISP_HALF_STEP_MIN_DPR = 1.4;
/** An already chosen size is kept until the camera's zoom has left it by this ratio (no size flicker). */
export const CRISP_SCALE_KEEP_RATIO = 1.36;
export const CRISP_MAX_BACKING_DPR = 3;

/** Snapped device pixels per art pixel for the camera's own `ideal` size. */
export function resolveCrispSpriteScale(ideal: number, deviceRatio: number, current = 0): number {
  const want = Math.max(0.05, ideal);
  if (current >= 1 && want <= current * CRISP_SCALE_KEEP_RATIO && want * CRISP_SCALE_KEEP_RATIO >= current) return current;
  const step = deviceRatio >= CRISP_HALF_STEP_MIN_DPR ? 0.5 : 1;
  let best = 1;
  let bestErr = Infinity;
  for (let s = 1; s <= want + 1; s += step) {
    const err = Math.abs(Math.log(want / s));
    if (err < bestErr - 1e-9) {
      best = s;
      bestErr = err;
    }
  }
  return best;
}

/** A CSS-pixel coordinate moved onto the device pixel grid. */
export function snapToDevicePx(v: number, deviceRatio: number): number {
  return Math.round(v * deviceRatio) / deviceRatio;
}

/** Backing-store ratio of the pitch canvas: the screen's own, eased down only for a huge canvas. */
export function resolvePitchBackingDpr(screenDpr: number, cssW: number, cssH: number, maxBackingPx: number): number {
  return Math.min(
    screenDpr || 1,
    CRISP_MAX_BACKING_DPR,
    Math.max(1, Math.sqrt(maxBackingPx / Math.max(1, cssW * cssH))),
  );
}
