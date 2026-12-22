export type RpgCameraMode = 'follow_zoom' | 'full_map';

/** Mobile / narrow follow-zoom viewport (4:3, 2x of the 640x320 map width). */
export const RPG_FOLLOW_VIEW_W = 320;
export const RPG_FOLLOW_VIEW_H = 240;

/**
 * v12.40: desktop follow-zoom viewport (15:8). 640x320 / 360x192 = 1.78x wider pixels, so the 64x64
 * managers and players read as characters instead of specks on a wide PC frame.
 */
export const RPG_DESKTOP_FOLLOW_VIEW_W = 360;
export const RPG_DESKTOP_FOLLOW_VIEW_H = 192;

/** Viewport widths from this many CSS pixels up use the desktop follow view. */
export const RPG_DESKTOP_MIN_WIDTH_PX = 768;

/** v12.40: every RPG room (campus, matchday locker/tunnel) opens on the follow-zoom camera. */
export const RPG_DEFAULT_CAMERA_MODE: RpgCameraMode = 'follow_zoom';

/** Follow-zoom viewport size for the current window width (desktop 360x192, mobile 320x240). */
export function resolveRpgFollowViewSize(windowWidthPx: number | undefined): {
  viewW: number;
  viewH: number;
  isDesktop: boolean;
} {
  const isDesktop =
    typeof windowWidthPx === 'number' && windowWidthPx >= RPG_DESKTOP_MIN_WIDTH_PX;
  return isDesktop
    ? { viewW: RPG_DESKTOP_FOLLOW_VIEW_W, viewH: RPG_DESKTOP_FOLLOW_VIEW_H, isDesktop }
    : { viewW: RPG_FOLLOW_VIEW_W, viewH: RPG_FOLLOW_VIEW_H, isDesktop };
}

/** Above the room on a phone: the matchday bar with its two rows of buttons. */
const MATCHDAY_BAR_HEIGHT_PX = 176;
/** Narrowest tall view: 13 tiles, so both benches of the locker room stay in the picture. */
const MATCHDAY_TALL_MIN_VIEW_W = 208;
const MATCHDAY_TALL_VIEW_H = 320;

/**
 * v12.91 matchday locker room and tunnel. A phone held upright shows the whole room height instead of a
 * 4:3 strip between two black bands; every other window keeps the shared follow view.
 */
export function resolveMatchdayFollowViewSize(
  windowWidthPx: number | undefined,
  windowHeightPx: number | undefined,
): { viewW: number; viewH: number; isDesktop: boolean } {
  const base = resolveRpgFollowViewSize(windowWidthPx);
  if (base.isDesktop || !windowWidthPx || !windowHeightPx) return base;
  const stageH = windowHeightPx - MATCHDAY_BAR_HEIGHT_PX;
  if (windowWidthPx >= stageH) return base;
  const wanted = Math.ceil((MATCHDAY_TALL_VIEW_H * windowWidthPx) / stageH / 8) * 8;
  return {
    viewW: clamp(wanted, MATCHDAY_TALL_MIN_VIEW_W, RPG_FOLLOW_VIEW_W),
    viewH: MATCHDAY_TALL_VIEW_H,
    isDesktop: false,
  };
}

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
 * - `follow_zoom`: clamps a 320x240 (mobile 4:3) or 360x192 (desktop 15:8) viewport around the
 *   manager with integer pixel snap.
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
