export type RpgCameraMode = 'follow_zoom' | 'full_map';

export const RPG_FOLLOW_VIEW_W = 320;
export const RPG_FOLLOW_VIEW_H = 240;

export interface RpgCameraViewport {
  camX: number;
  camY: number;
  viewW: number;
  viewH: number;
  worldW: number;
  worldH: number;
  mode: RpgCameraMode;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Pure camera viewport helper shared by Clubhouse Campus and Phase 3 Matchday Locker/Tunnel.
 * - `full_map`: fits the entire logical map (640x320) cleanly on desktop.
 * - `follow_zoom`: clamps a 320x240 (4:3, ~2x~2.2x enlarged) viewport around the manager with integer pixel snap.
 */
export function computeRpgCameraViewport(
  worldW: number,
  worldH: number,
  viewW: number,
  viewH: number,
  targetX: number,
  targetY: number,
  mode: RpgCameraMode,
): RpgCameraViewport {
  const safeWorldW = Math.max(1, Math.round(worldW));
  const safeWorldH = Math.max(1, Math.round(worldH));

  if (mode === 'full_map') {
    return {
      camX: 0,
      camY: 0,
      viewW: safeWorldW,
      viewH: safeWorldH,
      worldW: safeWorldW,
      worldH: safeWorldH,
      mode: 'full_map',
    };
  }

  const effViewW = Math.min(safeWorldW, Math.max(1, Math.round(viewW)));
  const effViewH = Math.min(safeWorldH, Math.max(1, Math.round(viewH)));
  const maxCamX = Math.max(0, safeWorldW - effViewW);
  const maxCamY = Math.max(0, safeWorldH - effViewH);

  const camX = Math.round(clamp(targetX - effViewW / 2, 0, maxCamX));
  const camY = Math.round(clamp(targetY - effViewH / 2, 0, maxCamY));

  return {
    camX,
    camY,
    viewW: effViewW,
    viewH: effViewH,
    worldW: safeWorldW,
    worldH: safeWorldH,
    mode: 'follow_zoom',
  };
}

/**
 * Inverse-projects a pointer screen coordinate inside the rendered canvas box
 * back into world pixel coordinates, accounting for active camera offset & viewport zoom.
 */
export function screenToWorld(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  viewport: RpgCameraViewport,
): { x: number; y: number } | null {
  if (rect.width <= 0 || rect.height <= 0) return null;
  const nx = clamp((clientX - rect.left) / rect.width, 0, 1);
  const ny = clamp((clientY - rect.top) / rect.height, 0, 1);
  return {
    x: clamp(viewport.camX + nx * viewport.viewW, 0, viewport.worldW - 1),
    y: clamp(viewport.camY + ny * viewport.viewH, 0, viewport.worldH - 1),
  };
}

/**
 * Projects a world coordinate into percentage coordinates relative to the active camera viewport
 * so native-DPI HTML nameplates, badges, and prompts align 1:1 in both zoom and full-map modes.
 */
export function worldToViewportPct(
  worldX: number,
  worldY: number,
  viewport: RpgCameraViewport,
): { leftPct: number; topPct: number; visible: boolean } {
  const leftPct = ((worldX - viewport.camX) / viewport.viewW) * 100;
  const topPct = ((worldY - viewport.camY) / viewport.viewH) * 100;
  const visible =
    leftPct >= -12 && leftPct <= 112 && topPct >= -15 && topPct <= 115;
  return { leftPct, topPct, visible };
}
