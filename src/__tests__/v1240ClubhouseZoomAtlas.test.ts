import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CAMPUS_LOGICAL_HEIGHT,
  CAMPUS_LOGICAL_WIDTH,
  CAMPUS_MAP_HEIGHT,
  CAMPUS_MAP_WIDTH,
  buildClubhouseCampusMap,
  findGridPath,
} from '../engine/clubhouseMapEngine';
import {
  ATLAS_PIXEL_SCALE,
  ATLAS_TILE_PX,
  CLUBHOUSE_TILE_SIZE,
  ProceduralClubhouseAtlas,
  upscalePixelArt2x,
} from '../engine/clubhousePixelAtlas';
import {
  CHAR_RENDER_RES,
  CLUBHOUSE_CHARACTER_PRESENCE_SCALE,
  HI_RES_SOLE_EDGE_ROW,
  resolveHiResCharacterDrawRect,
} from '../engine/clubhouseCharacterSprites';
import {
  RPG_DEFAULT_CAMERA_MODE,
  RPG_DESKTOP_FOLLOW_VIEW_H,
  RPG_DESKTOP_FOLLOW_VIEW_W,
  RPG_FOLLOW_VIEW_H,
  RPG_FOLLOW_VIEW_W,
  computeRpgCameraViewport,
  resolveRpgFollowViewSize,
  screenToWorld,
  worldToViewportPct,
} from '../engine/rpgCameraEngine';
import type { PropPlacement, PropRenderOptions } from '../types/clubhouse';

interface DrawImageCall {
  source: unknown;
  args: number[];
}

interface MockCanvas {
  width: number;
  height: number;
  getContext: (kind: string) => unknown;
}

/** Minimal recording 2D context: every unknown method is a no-op, drawImage calls are logged. */
function createRecordingContext(drawCalls: DrawImageCall[]): unknown {
  const state: Record<string | symbol, unknown> = {};
  const gradient = { addColorStop: () => undefined };
  const imageData = (w: number, h: number) => ({
    width: w,
    height: h,
    data: new Uint8ClampedArray(Math.max(1, w) * Math.max(1, h) * 4),
  });
  const methods: Record<string, (...args: unknown[]) => unknown> = {
    drawImage: (source: unknown, ...rest: unknown[]) => {
      drawCalls.push({ source, args: rest.map((v) => Number(v)) });
      return undefined;
    },
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createPattern: () => null,
    getImageData: (...args: unknown[]) => imageData(Number(args[2]), Number(args[3])),
    createImageData: (...args: unknown[]) => imageData(Number(args[0]), Number(args[1])),
    measureText: () => ({ width: 0 }),
  };
  return new Proxy(state, {
    get(target, prop) {
      if (typeof prop === 'string' && prop in methods) return methods[prop];
      if (prop in target) return target[prop];
      return () => undefined;
    },
    set(target, prop, value) {
      target[prop] = value;
      return true;
    },
  });
}

let drawCalls: DrawImageCall[] = [];

function createMockCanvas(): MockCanvas {
  const canvas: MockCanvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
  };
  const ctx = createRecordingContext(drawCalls);
  return canvas;
}

const PROP_OPTS: PropRenderOptions = {
  clubPrimary: '#1f8a5b',
  clubSecondary: '#f4f4f4',
  trophyCount: 0,
  isNight: false,
  timeSec: 0,
};

describe('v12.40 follow-zoom camera default', () => {
  it('opens every RPG room on the follow-zoom camera', () => {
    expect(RPG_DEFAULT_CAMERA_MODE).toBe('follow_zoom');
  });

  it('uses a wide 360x192 follow view on PC and keeps 320x240 on mobile', () => {
    expect(RPG_DESKTOP_FOLLOW_VIEW_W).toBe(360);
    expect(RPG_DESKTOP_FOLLOW_VIEW_H).toBe(192);
    expect(resolveRpgFollowViewSize(1340)).toEqual({ viewW: 360, viewH: 192, isDesktop: true });
    expect(resolveRpgFollowViewSize(390)).toEqual({
      viewW: RPG_FOLLOW_VIEW_W,
      viewH: RPG_FOLLOW_VIEW_H,
      isDesktop: false,
    });
    expect(resolveRpgFollowViewSize(undefined).isDesktop).toBe(false);
  });

  it('keeps the full-map toggle showing the whole 640x320 campus', () => {
    const vp = computeRpgCameraViewport(
      CAMPUS_LOGICAL_WIDTH,
      CAMPUS_LOGICAL_HEIGHT,
      RPG_DESKTOP_FOLLOW_VIEW_W,
      RPG_DESKTOP_FOLLOW_VIEW_H,
      200,
      100,
      'full_map',
    );
    expect(vp).toMatchObject({ camX: 0, camY: 0, viewW: 640, viewH: 320, mode: 'full_map' });
  });

  it('clamps the PC follow view inside the map and round-trips clicks in both modes', () => {
    const follow = computeRpgCameraViewport(
      CAMPUS_LOGICAL_WIDTH,
      CAMPUS_LOGICAL_HEIGHT,
      RPG_DESKTOP_FOLLOW_VIEW_W,
      RPG_DESKTOP_FOLLOW_VIEW_H,
      630,
      310,
      'follow_zoom',
    );
    expect(follow.camX).toBe(CAMPUS_LOGICAL_WIDTH - 360);
    expect(follow.camY).toBe(CAMPUS_LOGICAL_HEIGHT - 192);
    const full = computeRpgCameraViewport(640, 320, 360, 192, 0, 0, 'full_map');
    const rect = { left: 40, top: 80, width: 1080, height: 576 };

    for (const vp of [follow, full]) {
      const world = { x: vp.camX + vp.viewW * 0.37, y: vp.camY + vp.viewH * 0.61 };
      const pct = worldToViewportPct(world.x, world.y, vp);
      expect(pct.visible).toBe(true);
      const clientX = rect.left + (pct.leftPct / 100) * rect.width;
      const clientY = rect.top + (pct.topPct / 100) * rect.height;
      const back = screenToWorld(clientX, clientY, rect, vp);
      expect(back).not.toBeNull();
      expect(back!.x).toBeCloseTo(world.x, 6);
      expect(back!.y).toBeCloseTo(world.y, 6);
    }
  });
});

describe('v12.40 character presence', () => {
  it('draws hi-res characters at 1.15-1.22x presence', () => {
    expect(CLUBHOUSE_CHARACTER_PRESENCE_SCALE).toBeGreaterThanOrEqual(1.15);
    expect(CLUBHOUSE_CHARACTER_PRESENCE_SCALE).toBeLessThanOrEqual(1.22);
    const rect = resolveHiResCharacterDrawRect(100, 120);
    // whole back-buffer pixels per cell: fixed nearest-neighbour pattern while walking
    expect(Number.isInteger(rect.size * CHAR_RENDER_RES)).toBe(true);
    expect(rect.size).toBeCloseTo(32 * CLUBHOUSE_CHARACTER_PRESENCE_SCALE, 6);
  });

  it('keeps the sole edge and centre column on the same world pixels (collision/Y-sort safe)', () => {
    for (const [fx, fy] of [
      [100, 120],
      [57.5, 33.25],
      [318, 290.5],
    ] as const) {
      const rect = resolveHiResCharacterDrawRect(fx, fy);
      const unit = rect.size / 64;
      expect(Math.abs(rect.y + HI_RES_SOLE_EDGE_ROW * unit - (fy + 1))).toBeLessThanOrEqual(0.5 + 1e-9);
      expect(Math.abs(rect.x + 32 * unit - fx)).toBeLessThanOrEqual(0.5 + 1e-9);
      // half-pixel snap on the 2x back buffer
      expect(Number.isInteger(rect.x * CHAR_RENDER_RES)).toBe(true);
      expect(Number.isInteger(rect.y * CHAR_RENDER_RES)).toBe(true);
    }
  });

  it('keeps the 32-unit cell at presence 1, the soles of the v15.2 art on the foot row', () => {
    expect(resolveHiResCharacterDrawRect(100, 120, 1)).toEqual({ x: 84, y: 89.5, size: 32 });
  });
});

describe('v12.40 2x high-density atlas', () => {
  beforeEach(() => {
    drawCalls = [];
    vi.stubGlobal('document', { createElement: () => createMockCanvas() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('bakes 32x32 atlas pixels per 16-unit logical tile', () => {
    expect(ATLAS_PIXEL_SCALE).toBe(2);
    expect(ATLAS_TILE_PX).toBe(32);
    expect(CLUBHOUSE_TILE_SIZE).toBe(16);

    const atlas = new ProceduralClubhouseAtlas();
    expect(atlas.tileSize).toBe(16);
    const calls: DrawImageCall[] = [];
    const target = createRecordingContext(calls) as CanvasRenderingContext2D;
    for (const tile of ['oak_floor', 'locker_rubber', 'medical_tile', 'grass_light'] as const) {
      const before = calls.length;
      atlas.drawGroundTile(target, tile, 48, 32, 3, 2, PROP_OPTS.clubPrimary, PROP_OPTS.clubSecondary);
      expect(calls.length).toBe(before + 1);
      const call = calls[calls.length - 1];
      const baked = call.source as MockCanvas;
      expect(baked.width).toBe(32);
      expect(baked.height).toBe(32);
      expect(call.args).toEqual([48, 32, 16, 16]);
    }
  });

  it('reuses herringbone bakes on a 4-tile period and varies inside it', () => {
    const atlas = new ProceduralClubhouseAtlas();
    const calls: DrawImageCall[] = [];
    const target = createRecordingContext(calls) as CanvasRenderingContext2D;
    const bakeAt = (tx: number, ty: number) => {
      atlas.drawGroundTile(target, 'oak_floor', tx * 16, ty * 16, tx, ty, '#123456', '#fedcba');
      return calls[calls.length - 1].source;
    };
    const origin = bakeAt(0, 0);
    expect(bakeAt(4, 4)).toBe(origin);
    expect(bakeAt(8, 0)).toBe(origin);
    expect(bakeAt(1, 0)).not.toBe(origin);
    expect(bakeAt(0, 1)).not.toBe(origin);
  });

  it('bakes static props at 2x and draws them into the logical footprint', () => {
    const atlas = new ProceduralClubhouseAtlas();
    const calls: DrawImageCall[] = [];
    const target = createRecordingContext(calls) as CanvasRenderingContext2D;
    const plant: PropPlacement = {
      id: 'test_plant',
      kind: 'potted_plant',
      tx: 2,
      ty: 3,
      wTiles: 1,
      hTiles: 2,
      footY: 4,
      solid: true,
      zone: 'office',
    };
    atlas.drawProp(target, plant, 32, 48, PROP_OPTS);
    const call = calls[calls.length - 1];
    const baked = call.source as MockCanvas;
    expect(baked.width).toBe(32);
    expect(baked.height).toBe(64);
    expect(call.args).toEqual([32, 48, 16, 32]);
  });

  it('keeps the logical 40x20 map, collisions and paths unchanged', () => {
    const indoor = buildClubhouseCampusMap('indoor');
    const outdoor = buildClubhouseCampusMap('outdoor');
    for (const map of [indoor, outdoor]) {
      expect(map.tileSize).toBe(16);
      expect(map.width).toBe(CAMPUS_MAP_WIDTH);
      expect(map.height).toBe(CAMPUS_MAP_HEIGHT);
      expect(map.layers.ground).toHaveLength(CAMPUS_MAP_HEIGHT);
      expect(map.layers.collision).toHaveLength(CAMPUS_MAP_HEIGHT);
      expect(map.layers.collision.every((row) => row.length === CAMPUS_MAP_WIDTH)).toBe(true);
      expect(map.portals.length).toBeGreaterThan(0);
    }
    const spawn = indoor.spawn;
    const portal = indoor.portals[0];
    const path = findGridPath(indoor, spawn, { tx: Math.floor(portal.centerTx), ty: Math.floor(portal.centerTy) });
    expect(path.length).toBeGreaterThan(0);
  });
});

describe('upscalePixelArt2x', () => {
  const rgba = (r: number, g: number, b: number): number[] => [r, g, b, 255];

  it('doubles both dimensions', () => {
    const src = new Uint8ClampedArray([...rgba(10, 20, 30), ...rgba(10, 20, 30), ...rgba(10, 20, 30)]);
    const out = upscalePixelArt2x(src, 3, 1);
    expect(out.length).toBe(3 * 2 * 1 * 2 * 4);
  });

  it('rounds a stair-step diagonal instead of doubling it blockily', () => {
    // 2x2: dark top-left and bottom-right, light elsewhere -> Scale2x fills the inner corners
    const D = rgba(20, 20, 20);
    const L = rgba(220, 220, 220);
    const src = new Uint8ClampedArray([...L, ...D, ...D, ...L]);
    const out = upscalePixelArt2x(src, 2, 2);
    const at = (x: number, y: number) => out[(y * 4 + x) * 4];
    // top-left light pixel: its bottom-right sub-pixel takes the dark diagonal
    expect(at(1, 1)).toBeLessThan(100);
    // its top-left sub-pixel stays light
    expect(at(0, 0)).toBeGreaterThan(150);
  });
});
