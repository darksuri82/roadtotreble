import { describe, expect, it } from 'vitest';
import whatsNewModalSrc from '../components/common/WhatsNewModal.tsx?raw';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  computeCameraProjection,
  createPitchCameraState,
  PITCH_WORLD_H,
  PITCH_WORLD_PAD_X,
  PITCH_WORLD_PAD_Y,
  PITCH_WORLD_TURF_H,
  PITCH_WORLD_TURF_W,
  PITCH_WORLD_W,
} from '../engine/pitchCameraEngine';
import {
  applyStadiumLightingPass,
  BAYER_4X4,
  computeTurfWearIntensity,
  drawPixelGoalsBackLayer,
  drawPixelGoalsFrontLayer,
  drawStadiumLiveDetails,
  drawStadiumWorldShadows,
  PitchStadiumRenderer,
  resolveStadiumThemeProfile,
  sampleBayer4x4,
  STADIUM_TURF_STRIPE_COUNT,
  type StadiumCanvasLike,
} from '../engine/pitchStadiumRenderer';

function createMockStadiumContextFactory() {
  const canvases: Array<{
    width: number;
    height: number;
    fillRectCalls: number;
    ellipseCalls: number;
    drawImageCalls: number;
    compositeHistory: string[];
    alphaHistory: number[];
    imageSmoothingHistory: boolean[];
  }> = [];

  const createCanvas = (w: number, h: number): StadiumCanvasLike => {
    const rec = {
      width: w,
      height: h,
      fillRectCalls: 0,
      ellipseCalls: 0,
      drawImageCalls: 0,
      compositeHistory: [] as string[],
      alphaHistory: [] as number[],
      imageSmoothingHistory: [] as boolean[],
    };
    canvases.push(rec);

    const noop = () => {};
    let comp = 'source-over';
    let alpha = 1;
    let smoothing = true;
    const mockGrad = { addColorStop: noop };

    const ctx = {
      fillStyle: '#000000',
      strokeStyle: '#000000',
      lineWidth: 1,
      get globalCompositeOperation() {
        return comp;
      },
      set globalCompositeOperation(v: string) {
        comp = v;
        rec.compositeHistory.push(v);
      },
      get globalAlpha() {
        return alpha;
      },
      set globalAlpha(v: number) {
        alpha = v;
        rec.alphaHistory.push(v);
      },
      get imageSmoothingEnabled() {
        return smoothing;
      },
      set imageSmoothingEnabled(v: boolean) {
        smoothing = v;
        rec.imageSmoothingHistory.push(v);
      },
      save: noop,
      restore: noop,
      beginPath: noop,
      closePath: noop,
      rect: noop,
      clip: noop,
      moveTo: noop,
      lineTo: noop,
      fill: noop,
      stroke: noop,
      clearRect: noop,
      ellipse: () => {
        rec.ellipseCalls += 1;
      },
      fillRect: () => {
        rec.fillRectCalls += 1;
      },
      drawImage: () => {
        rec.drawImageCalls += 1;
      },
      createRadialGradient: () => mockGrad,
      createLinearGradient: () => mockGrad,
    } as unknown as CanvasRenderingContext2D;

    return {
      get width() {
        return rec.width;
      },
      set width(v: number) {
        rec.width = v;
      },
      get height() {
        return rec.height;
      },
      set height(v: number) {
        rec.height = v;
      },
      getContext: () => ctx,
    };
  };

  return { createCanvas, canvases };
}

describe('v12.30.0 1280x624 Luxury Stadium Renderer, Live Details & Guardrails', () => {
  it('1. keeps the v15.1 1856x904 world (1740x812 turf, 16 stripes) & Bayer 4x4 3-tone dither wear profile', () => {
    expect(PITCH_WORLD_W).toBe(1856);
    expect(PITCH_WORLD_H).toBe(904);
    expect(PITCH_WORLD_TURF_W).toBe(1740);
    expect(PITCH_WORLD_TURF_H).toBe(812);
    expect(STADIUM_TURF_STRIPE_COUNT).toBe(16);

    const flatBayer = BAYER_4X4.flat();
    expect(flatBayer).toHaveLength(16);
    expect(new Set(flatBayer).size).toBe(16);
    expect(sampleBayer4x4(-4, -8)).toBe(sampleBayer4x4(0, 0));
    expect(sampleBayer4x4(5, 7)).toBeGreaterThanOrEqual(0);
    expect(sampleBayer4x4(5, 7)).toBeLessThan(1);

    // Goalmouth wears heavily while deep midfield off-spot turf stays fresh
    const leftGoalWear = computeTurfWearIntensity(PITCH_WORLD_PAD_X + 22, PITCH_WORLD_H / 2);
    const rightGoalWear = computeTurfWearIntensity(PITCH_WORLD_W - PITCH_WORLD_PAD_X - 22, PITCH_WORLD_H / 2);
    const midfieldSpotless = computeTurfWearIntensity(PITCH_WORLD_W * 0.35, PITCH_WORLD_H * 0.35);
    const touchlineWear = computeTurfWearIntensity(PITCH_WORLD_W / 2, PITCH_WORLD_PAD_Y + 2);
    const outsideTurfWear = computeTurfWearIntensity(10, 10);

    expect(leftGoalWear).toBeGreaterThan(0.5);
    expect(rightGoalWear).toBeGreaterThan(0.5);
    expect(leftGoalWear).toBeGreaterThan(midfieldSpotless);
    expect(touchlineWear).toBeGreaterThan(0);
    expect(outsideTurfWear).toBe(0);
  });

  it('2. resolves daylight vs night lighting profiles with wearMidColor & caches/disposes 1280x624 buffers', () => {
    const regularDay = resolveStadiumThemeProfile('none', false);
    const bigNight = resolveStadiumThemeProfile('none', true);
    const cupNight = resolveStadiumThemeProfile('cup_final', false);
    const uclNight = resolveStadiumThemeProfile('ucl_final', false);

    expect(regularDay.isNightMatch).toBe(false);
    expect(bigNight.isNightMatch).toBe(true);
    expect(cupNight.isNightMatch).toBe(true);
    expect(uclNight.isNightMatch).toBe(true);
    expect(uclNight.floodlightAlpha).toBeGreaterThan(regularDay.floodlightAlpha);
    for (const p of [regularDay, bigNight, cupNight, uclNight]) {
      expect(p.wearMidColor).toMatch(/^#[0-9a-f]{6}$/i);
      expect(p.wearMidColor).not.toBe(p.wearDirtColor);
      expect(p.wearMidColor).not.toBe(p.wearScuffColor);
    }

    const factory = createMockStadiumContextFactory();
    const renderer = new PitchStadiumRenderer({ createCanvas: factory.createCanvas });

    const base1 = renderer.ensureBaseCanvas({
      theme: 'none',
      homeColor: '#ef4444',
      awayColor: '#3b82f6',
      isBigMatch: false,
    });
    const base1Repeat = renderer.ensureBaseCanvas({
      theme: 'none',
      homeColor: '#ef4444',
      awayColor: '#3b82f6',
      isBigMatch: false,
    });
    expect(base1).toBe(base1Repeat);
    expect(factory.canvases[0].width).toBe(1856);
    expect(factory.canvases[0].height).toBe(904);
    expect(factory.canvases[0].imageSmoothingHistory).toContain(false);
    expect(factory.canvases[0].fillRectCalls).toBeGreaterThan(300);

    const light1 = renderer.ensureLightmapCanvases({
      theme: 'ucl_final',
      isBigMatch: true,
    });
    expect(light1.multiplyCanvas?.width).toBe(1856);
    expect(light1.multiplyCanvas?.height).toBe(904);
    expect(light1.screenCanvas?.width).toBe(1856);
    expect(light1.screenCanvas?.height).toBe(904);
    expect(light1.profile.isNightMatch).toBe(true);

    renderer.dispose();
    for (const c of factory.canvases) {
      expect(c.width).toBe(0);
      expect(c.height).toBe(0);
    }
  });

  it('3. executes live corner flags & camera flashes (1x/2x active, 4x skipped), 42-deg shadows, diamond-mesh goals, and lightmaps', () => {
    const factory = createMockStadiumContextFactory();
    const renderer = new PitchStadiumRenderer({ createCanvas: factory.createCanvas });
    const lightmaps = renderer.ensureLightmapCanvases({
      theme: 'cup_final',
      isBigMatch: true,
    });

    const cam = createPitchCameraState(0.5, 0.5, 1, 'wide_tv');
    const proj = computeCameraProjection(cam, 960, 520);

    const c1x = factory.createCanvas(960, 520);
    const ctx1x = c1x.getContext('2d')!;
    const players = [
      { nx: 0.1, ny: 0.5, heightTier: 'L' as const, spriteAction: 'gk_ready' as const, facingRight: true },
      { nx: 0.5, ny: 0.5, heightTier: 'M' as const, spriteAction: 'dribble_run' as const, facingRight: true },
      { nx: 0.72, ny: 0.48, heightTier: 'S' as const, spriteAction: 'header_jump' as const, facingRight: false },
    ];

    drawStadiumLiveDetails(ctx1x, proj, { simTime: 0.05, theme: 'cup_final', speedMult: 1 });
    const live1xFills = factory.canvases[factory.canvases.length - 1].fillRectCalls;
    expect(live1xFills).toBeGreaterThanOrEqual(16);

    drawStadiumWorldShadows(ctx1x, proj, {
      players,
      ball: { nx: 0.52, ny: 0.51, bz: 0.45 },
      spriteScale: proj.pixelScale * 0.96,
      speedMult: 1,
    });
    drawPixelGoalsBackLayer(ctx1x, proj, { side: 'right', intensity: 0.85 });
    drawPixelGoalsFrontLayer(ctx1x, proj, { side: 'right', intensity: 0.85 });
    applyStadiumLightingPass(ctx1x, proj, lightmaps, 1);

    const rec1x = factory.canvases[factory.canvases.length - 1];
    expect(rec1x.ellipseCalls).toBe(7); // 3 AO + 3 directional cast + 1 ball shadow
    expect(rec1x.compositeHistory).toContain('multiply');
    expect(rec1x.compositeHistory).toContain('screen');
    expect(rec1x.drawImageCalls).toBe(2);

    const c2x = factory.createCanvas(960, 520);
    const ctx2x = c2x.getContext('2d')!;
    drawStadiumLiveDetails(ctx2x, proj, { simTime: 0.42, theme: 'ucl_final', speedMult: 2 });
    const rec2x = factory.canvases[factory.canvases.length - 1];
    expect(rec2x.fillRectCalls).toBeGreaterThanOrEqual(16);

    const c4x = factory.createCanvas(960, 520);
    const ctx4x = c4x.getContext('2d')!;
    drawStadiumLiveDetails(ctx4x, proj, { simTime: 0.05, theme: 'cup_final', speedMult: 4 });
    drawStadiumWorldShadows(ctx4x, proj, {
      players,
      ball: { nx: 0.52, ny: 0.51, bz: 0.45 },
      spriteScale: proj.pixelScale * 0.96,
      speedMult: 4,
    });
    applyStadiumLightingPass(ctx4x, proj, lightmaps, 4);

    const rec4x = factory.canvases[factory.canvases.length - 1];
    expect(rec4x.fillRectCalls).toBe(0); // live details skipped cleanly at 4x
    expect(rec4x.ellipseCalls).toBe(4); // 3 AO + 1 ball shadow (directional casts skipped at 4x)
    expect(rec4x.drawImageCalls).toBe(0); // multiply & screen compositor skipped at 4x

    renderer.dispose();
  });

  it('4. verifies PitchMatch2D integration, CSS guardrails (zero backdrop-blur/zoom:), and synchronized v12.30.0 release notes', () => {
    expect(pitchMatch2dSrc).toContain('PitchStadiumRenderer');
    expect(pitchMatch2dSrc).toContain('drawStadiumLiveDetails');
    expect(pitchMatch2dSrc).toContain('drawStadiumWorldShadows');
    expect(pitchMatch2dSrc).toContain('drawPixelGoalsBackLayer');
    expect(pitchMatch2dSrc).toContain('drawPixelGoalsFrontLayer');
    expect(pitchMatch2dSrc).toContain('applyStadiumLightingPass');
    expect(pitchMatch2dSrc).toContain('formatPitchPlayerShortName');
    expect(pitchMatch2dSrc).toContain('resolvePitchRoleBadgeStyle');
    expect(pitchMatch2dSrc).not.toContain('PITCH_ROLE_MICRO_LABELS');
    expect(pitchMatch2dSrc).toContain('stadiumRenderer.dispose()');
    expect(pitchMatch2dSrc).toContain('agent.profile.isFocalPoint');
    expect(pitchMatch2dSrc).toContain('resolveDisplayPhaseLabel');

    for (const [name, src] of [
      ['PitchMatch2D.tsx', pitchMatch2dSrc],
      ['LiveMatchBroadcast.tsx', liveMatchBroadcastSrc],
    ] as const) {
      expect(src.includes('backdrop-blur'), `${name} must not use backdrop-blur`).toBe(false);
      expect(src.includes('zoom:'), `${name} must not use zoom:`).toBe(false);
    }

    expect(PATCH_NOTES.some((e) => e.version === 'v12.30.0')).toBe(true);
    expect(PATCH_NOTES[0].version).toBe(CURRENT_APP_VERSION);
    expect(PATCH_NOTES[0].tag).toBe('LATEST');
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toContain(CURRENT_APP_VERSION);

    const latestNoteText = JSON.stringify(PATCH_NOTES[0]);
    expect(/\bAI\b|봇|컴퓨터/.test(latestNoteText)).toBe(false);
    expect(/\bAI\b|봇|컴퓨터/.test(whatsNewModalSrc)).toBe(false);
  });
});
