import { describe, expect, it } from 'vitest';
import { FORMATIONS } from '../data/formations';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import {
  bakePitchPlayerAllFrameGrids,
  bakePitchPlayerFrameGrid,
  bakePixelBallAllFrameGrids,
  bakePixelBallStrip,
  computePixelGridBounds,
  drawBakedPitchSpriteFrame,
  drawBakedPixelBall,
  drawPitchFootIndicator,
  getAllSupportedPitchFxKinds,
  hashPixelGrid,
  makePitchSpriteCacheKey,
  MAX_PITCH_FX_SLOTS,
  PITCH_BALL_CELL_SIZE,
  PITCH_BALL_FRAME_COUNT,
  PITCH_BALL_STRIP_H,
  PITCH_BALL_STRIP_W,
  PITCH_FIELD_FX_KINDS,
  PITCH_FX_VISUAL_REGISTRY,
  PITCH_ACTION_TO_BASE_POSE,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_CELL_H,
  PITCH_SPRITE_CELL_W,
  PITCH_SPRITE_FOOT_Y,
  PITCH_SPRITE_FRAME_COUNT,
  PITCH_SPRITE_FRAMES,
  PITCH_SPRITE_OUTLINE,
  PITCH_SPRITE_STRIP_H,
  PITCH_SPRITE_STRIP_W,
  PitchFxPool,
  PitchSpriteSheetCache,
  resolveAgentSpriteFrame,
  type PitchSpriteStripCanvas,
} from '../engine/pitchPixelSprites';
import {
  createPitchSimState,
  indexMatchEventsWithStableKeys,
} from '../engine/pitchSimEngine';
import {
  launchBallisticShot,
  SIGNATURE_SHOT_CALLOUT_LABELS,
} from '../engine/pitchSkillBallPhysics';
import {
  PITCH_FX_CUE_IDS,
  PITCH_SPRITE_ACTIONS,
  type PitchShotStyleId,
} from '../engine/pitchSimTypes';
import { resolvePlayerAppearance } from '../engine/playerAppearanceEngine';
import {
  makePlayerAppearance,
  PLAYER_HAIR_STYLE_IDS,
  PLAYER_HEIGHT_TIERS,
  type PlayerAppearance,
} from '../types/appearance';
import type { Player } from '../types/player';

function createMockCanvasFactory() {
  const created: Array<{
    width: number;
    height: number;
    fillRectCalls: number;
    imageSmoothingEnabledHistory: boolean[];
  }> = [];

  const createCanvas = (w: number, h: number): PitchSpriteStripCanvas => {
    const record = {
      width: w,
      height: h,
      fillRectCalls: 0,
      imageSmoothingEnabledHistory: [] as boolean[],
    };
    created.push(record);

    const noop = () => {};
    let smoothing = true;
    const mockCtx = {
      fillStyle: '#000000',
      strokeStyle: '#000000',
      lineWidth: 1,
      globalAlpha: 1,
      get imageSmoothingEnabled() {
        return smoothing;
      },
      set imageSmoothingEnabled(val: boolean) {
        smoothing = val;
        record.imageSmoothingEnabledHistory.push(val);
      },
      clearRect: noop,
      fillRect: () => {
        record.fillRectCalls += 1;
      },
      save: noop,
      restore: noop,
      beginPath: noop,
      closePath: noop,
      moveTo: noop,
      lineTo: noop,
      ellipse: noop,
      stroke: noop,
      fill: noop,
      drawImage: noop,
    } as unknown as CanvasRenderingContext2D;

    return {
      get width() {
        return record.width;
      },
      set width(v: number) {
        record.width = v;
      },
      get height() {
        return record.height;
      },
      set height(v: number) {
        record.height = v;
      },
      getContext: () => mockCtx,
    };
  };

  return { createCanvas, created };
}

function makeTestPlayersForPitch(offset = 0): Player[] {
  const slots = FORMATIONS['4-3-3'].slots;
  const used = new Set<string>();
  return slots.map((slot, idx) => {
    const pick =
      ALL_PLAYERS.find(
        (p) => !used.has(p.id) && p.mainPositions.includes(slot.subPosition),
      ) ??
      ALL_PLAYERS.find(
        (p) => !used.has(p.id) && p.position === slot.position,
      ) ??
      ALL_PLAYERS[(idx + offset * 11) % ALL_PLAYERS.length];
    used.add(pick.id);
    return pick;
  });
}

describe('Phase B 2.5D Modular 10-Pose Pixel Sprites & FX Pool Engine', () => {
  it('1. 10-pose x 17-frame specification table & 18-action mapping bounds are complete and contiguous', () => {
    expect(PITCH_SPRITE_ACTIONS).toHaveLength(18);
    expect(PITCH_SPRITE_CELL_W).toBe(36);
    expect(PITCH_SPRITE_CELL_H).toBe(40);
    expect(PITCH_SPRITE_FRAME_COUNT).toBe(17);
    expect(PITCH_SPRITE_STRIP_W).toBe(612);
    expect(PITCH_SPRITE_STRIP_H).toBe(80);
    expect(PITCH_SPRITE_OUTLINE).toBe('#141016');
    expect(PITCH_SPRITE_FRAMES).toHaveLength(17);

    const seenIndices = new Set<number>();
    expect(PITCH_SPRITE_FRAMES.length).toBe(17);
    for (const frame of PITCH_SPRITE_FRAMES) {
      expect(seenIndices.has(frame.frameIndex)).toBe(false);
      seenIndices.add(frame.frameIndex);
      expect(['side', 'front', 'back']).toContain(frame.headView);
      expect(Math.abs(frame.headAnchor.dx)).toBeLessThanOrEqual(6);
      expect(frame.headAnchor.dy).toBeGreaterThanOrEqual(-5);
      expect(frame.headAnchor.dy).toBeLessThanOrEqual(10);
    }
    expect(seenIndices.size).toBe(17);
    for (let i = 0; i < 17; i += 1) {
      expect(seenIndices.has(i)).toBe(true);
    }

    expect(PITCH_SPRITE_ACTIONS.length).toBe(18);
    for (const action of PITCH_SPRITE_ACTIONS) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      expect(spec).toBeDefined();
      expect(spec.action).toBe(action);
      expect(spec.frameCount).toBe(spec.frames.length);
      expect(spec.frameCount).toBeGreaterThanOrEqual(1);
      expect(spec.startFrame + spec.frameCount).toBeLessThanOrEqual(17);

      spec.frames.forEach((frame, localIdx) => {
        expect(frame.action).toBe(PITCH_ACTION_TO_BASE_POSE[action]);
        expect(frame.localFrame).toBe(localIdx);
        expect(frame.frameIndex).toBe(spec.startFrame + localIdx);
        expect(['side', 'front', 'back']).toContain(frame.headView);
        expect(Math.abs(frame.headAnchor.dx)).toBeLessThanOrEqual(6);
        expect(frame.headAnchor.dy).toBeGreaterThanOrEqual(-5);
        expect(frame.headAnchor.dy).toBeLessThanOrEqual(10);
      });
    }

    // Bake all 17 frames across S/M/L and verify every cell stays strictly inside 36x40 with #141016 contour
    for (const height of PLAYER_HEIGHT_TIERS) {
      const app = makePlayerAppearance(height, 2, 'short_neat', 'dark_brown', 'normal');
      const frames = bakePitchPlayerAllFrameGrids({
        appearance: app,
        kitPrimary: '#ef4444',
        kitSecondary: '#ffffff',
        isGk: false,
      });
      expect(frames).toHaveLength(17);
      for (const grid of frames) {
        const bounds = computePixelGridBounds(grid);
        expect(bounds.pixelCount).toBeGreaterThan(80);
        expect(bounds.outlineCount).toBeGreaterThan(20);
        expect(bounds.minX).toBeGreaterThanOrEqual(0);
        expect(bounds.maxX).toBeLessThan(PITCH_SPRITE_CELL_W);
        expect(bounds.minY).toBeGreaterThanOrEqual(0);
        expect(bounds.maxY).toBeLessThan(PITCH_SPRITE_CELL_H);
      }
    }
  });

  it('2. S / M / L height tiers produce topY L < M < S while keeping footY fixed on grounded poses', () => {
    const groundedFrames = [0, 1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 13, 14, 15, 16] as const;
    const testedHairs: readonly PlayerAppearance['hairStyle'][] = [
      'short_neat',
      'bald',
      'afro',
      'spiky',
      'ponytail',
    ];

    for (const hairStyle of testedHairs) {
      for (const frameIndex of groundedFrames) {
        const bS = computePixelGridBounds(
          bakePitchPlayerFrameGrid({
            frameIndex,
            appearance: makePlayerAppearance('S', 2, hairStyle, 'blonde', 'normal'),
            kitPrimary: '#2563eb',
            kitSecondary: '#f8fafc',
            isGk: false,
          }),
        );
        const bM = computePixelGridBounds(
          bakePitchPlayerFrameGrid({
            frameIndex,
            appearance: makePlayerAppearance('M', 2, hairStyle, 'blonde', 'normal'),
            kitPrimary: '#2563eb',
            kitSecondary: '#f8fafc',
            isGk: false,
          }),
        );
        const bL = computePixelGridBounds(
          bakePitchPlayerFrameGrid({
            frameIndex,
            appearance: makePlayerAppearance('L', 2, hairStyle, 'blonde', 'normal'),
            kitPrimary: '#2563eb',
            kitSecondary: '#f8fafc',
            isGk: false,
          }),
        );

        expect(bL.minY).toBeLessThan(bM.minY);
        expect(bM.minY).toBeLessThan(bS.minY);
        expect(bL.maxY).toBe(PITCH_SPRITE_FOOT_Y + 1);
        expect(bM.maxY).toBe(PITCH_SPRITE_FOOT_Y + 1);
        expect(bS.maxY).toBe(PITCH_SPRITE_FOOT_Y + 1);
      }
    }

    // Header jump is airborne (feet above ground) while still preserving L < M < S top height
    const jumpS = computePixelGridBounds(
      bakePitchPlayerFrameGrid({
        frameIndex: 9,
        appearance: makePlayerAppearance('S', 3, 'two_block', 'black', 'narrow'),
        kitPrimary: '#2563eb',
        kitSecondary: '#f8fafc',
        isGk: false,
      }),
    );
    const jumpM = computePixelGridBounds(
      bakePitchPlayerFrameGrid({
        frameIndex: 9,
        appearance: makePlayerAppearance('M', 3, 'two_block', 'black', 'narrow'),
        kitPrimary: '#2563eb',
        kitSecondary: '#f8fafc',
        isGk: false,
      }),
    );
    const jumpL = computePixelGridBounds(
      bakePitchPlayerFrameGrid({
        frameIndex: 9,
        appearance: makePlayerAppearance('L', 3, 'two_block', 'black', 'narrow'),
        kitPrimary: '#2563eb',
        kitSecondary: '#f8fafc',
        isGk: false,
      }),
    );
    expect(jumpL.minY).toBeLessThan(jumpM.minY);
    expect(jumpM.minY).toBeLessThan(jumpS.minY);
    expect(jumpM.maxY).toBeLessThan(PITCH_SPRITE_FOOT_Y + 1);
  });

  it('3. Distinct appearances (curated DB, all 14 hairstyles, GK kit) produce unique pixel hashes & #141016 outline', () => {
    const haaland = ALL_PLAYERS.find((p) => p.id === 'act-006')!;
    const haalandApp = resolvePlayerAppearance(haaland);

    const curlyShortApp = makePlayerAppearance('S', 4, 'curly', 'dark_brown', 'sharp');
    const baldMidApp = makePlayerAppearance('M', 5, 'bald', 'black', 'gentle');
    const dyedBraidsApp = makePlayerAppearance(
      'M',
      6,
      'braids',
      'dyed_highlight',
      'wide',
    );

    const hashes = new Set<number>();
    const sampleInputs = [
      {
        playerId: haaland.id,
        appearance: haalandApp,
        kitPrimary: '#6cabdd',
        kitSecondary: '#ffffff',
        isGk: false,
      },
      {
        playerId: 'p-curly-s',
        appearance: curlyShortApp,
        kitPrimary: '#6cabdd',
        kitSecondary: '#ffffff',
        isGk: false,
      },
      {
        playerId: 'p-bald-m',
        appearance: baldMidApp,
        kitPrimary: '#6cabdd',
        kitSecondary: '#ffffff',
        isGk: false,
      },
      {
        playerId: 'p-dyed-braids',
        appearance: dyedBraidsApp,
        kitPrimary: '#6cabdd',
        kitSecondary: '#ffffff',
        isGk: false,
      },
      {
        playerId: 'p-gk-dive',
        appearance: baldMidApp,
        kitPrimary: '#6cabdd',
        kitSecondary: '#ffffff',
        isGk: true,
      },
    ];

    for (const input of sampleInputs) {
      // Check across side (f0), back (f11), and front (f14)
      for (const frameIndex of [0, 10, 11, 14]) {
        const g = bakePitchPlayerFrameGrid({ ...input, frameIndex });
        const bounds = computePixelGridBounds(g);
        expect(bounds.outlineCount).toBeGreaterThan(25);
        if (frameIndex === 0) {
          hashes.add(hashPixelGrid(g));
        }
      }
    }
    expect(hashes.size).toBe(sampleInputs.length);

    // Every one of the 14 hairstyles produces a distinct side & front silhouette hash
    const hairHashes = new Set<number>();
    for (const hairStyle of PLAYER_HAIR_STYLE_IDS) {
      const g = bakePitchPlayerFrameGrid({
        frameIndex: 14,
        appearance: makePlayerAppearance('M', 2, hairStyle, 'blonde', 'normal'),
        kitPrimary: '#dc2626',
        kitSecondary: '#ffffff',
        isGk: false,
      });
      hairHashes.add(hashPixelGrid(g));
    }
    expect(hairHashes.size).toBe(PLAYER_HAIR_STYLE_IDS.length);
  });

  it('4. PitchFxPool covers all 12 active cues + skid_mark/dust_burst, wraps at 48 slots with 0 allocations, and throttles 2x (50%) / suppresses 4x', () => {
    const allKinds = getAllSupportedPitchFxKinds();
    const activeCueCount = PITCH_FX_CUE_IDS.filter((c) => c !== 'none').length;
    expect(activeCueCount).toBe(12);
    expect(allKinds).toHaveLength(12 + PITCH_FIELD_FX_KINDS.length);

    const pool = new PitchFxPool();
    expect(pool.capacity).toBe(MAX_PITCH_FX_SLOTS);
    expect(pool.getSlots()).toHaveLength(48);

    const slotRefs = [...pool.getSlots()];

    // Every cue & field FX kind spawns cleanly
    for (const kind of allKinds) {
      expect(PITCH_FX_VISUAL_REGISTRY[kind]).toBeDefined();
      const spawned = pool.spawn({
        kind,
        x: 0.5,
        y: 0.5,
        speedMult: 1,
      });
      expect(spawned).toBeGreaterThan(0);
    }

    // 'none' cue is a guaranteed no-op
    expect(
      pool.spawnFromCue('none', { x: 0.5, y: 0.5, speedMult: 1 }),
    ).toBe(0);

    // Flood well past 48 slots and verify bounded active count & identical object references (0 GC)
    for (let i = 0; i < 40; i += 1) {
      pool.spawnFromCue('volley_spark', {
        x: 0.7,
        y: 0.5,
        speedMult: 1,
      });
    }
    expect(pool.getSlots()).toHaveLength(48);
    expect(pool.getActiveCount()).toBe(48);
    pool.getSlots().forEach((slot, idx) => {
      expect(slot).toBe(slotRefs[idx]);
    });

    // Step expires particles cleanly
    pool.step(2.0);
    expect(pool.getActiveCount()).toBe(0);

    // 4x speed suppresses FX completely
    for (const kind of allKinds) {
      const s4 = pool.spawn({ kind, x: 0.5, y: 0.5, speedMult: 4 });
      expect(s4).toBe(0);
    }
    expect(pool.getActiveCount()).toBe(0);

    // 2x speed throttles spawn rate to 50%
    const pool1x = new PitchFxPool();
    const pool2x = new PitchFxPool();
    let count1x = 0;
    let count2x = 0;
    for (let i = 0; i < 20; i += 1) {
      count1x += pool1x.spawn({ kind: 'power_streak', x: 0.6, y: 0.4, speedMult: 1 });
      count2x += pool2x.spawn({ kind: 'power_streak', x: 0.6, y: 0.4, speedMult: 2 });
    }
    expect(count2x).toBe(Math.floor(count1x * 0.5));

    // Also verify count===1 FX (skid_mark) halves across 2x calls
    let skid1x = 0;
    let skid2x = 0;
    for (let i = 0; i < 20; i += 1) {
      skid1x += pool1x.spawn({ kind: 'skid_mark', x: 0.5, y: 0.5, speedMult: 1 });
      skid2x += pool2x.spawn({ kind: 'skid_mark', x: 0.5, y: 0.5, speedMult: 2 });
    }
    expect(skid2x).toBe(skid1x * 0.5);
  });

  it('5. resolveAgentSpriteFrame returns valid 0..16 frames across 18 actions + 2x/4x Hz caps, and PitchSpriteSheetCache isolates live-sub keys & disposes cleanly', () => {
    expect(PITCH_SPRITE_ACTIONS).toHaveLength(18);
    for (const action of PITCH_SPRITE_ACTIONS) {
      for (const facingRight of [true, false]) {
        for (let t = 0; t < 2.0; t += 0.13) {
          const resolved = resolveAgentSpriteFrame(
            {
              spriteAction: action,
              spriteAnimTimer: t,
              facingRight,
              vx:
                action === 'sprint' ||
                action === 'dribble_run' ||
                action === 'jog'
                  ? 0.25
                  : 0,
              vy: 0,
            },
            1,
          );
          expect(resolved.action).toBe(action);
          expect(resolved.frameIndex).toBeGreaterThanOrEqual(0);
          expect(resolved.frameIndex).toBeLessThan(PITCH_SPRITE_FRAME_COUNT);
          expect(resolved.row).toBe(facingRight ? 0 : 1);
          const spec = PITCH_SPRITE_ACTION_SPECS[action];
          expect(resolved.frameIndex).toBeGreaterThanOrEqual(spec.startFrame);
          expect(resolved.frameIndex).toBeLessThan(
            spec.startFrame + spec.frameCount,
          );
        }
      }
    }

    const jogRes = resolveAgentSpriteFrame(
      { spriteAction: 'jog', spriteAnimTimer: 0.4, facingRight: true, vx: 0.10, vy: 0 },
      1,
    );
    const dribbleRes = resolveAgentSpriteFrame(
      { spriteAction: 'dribble_run', spriteAnimTimer: 0.4, facingRight: true, vx: 0.14, vy: 0 },
      1,
    );
    const sprintRes = resolveAgentSpriteFrame(
      { spriteAction: 'sprint', spriteAnimTimer: 0.4, facingRight: true, vx: 0.20, vy: 0 },
      1,
    );
    expect(sprintRes.effectiveHz).toBeGreaterThan(dribbleRes.effectiveHz);
    expect(dribbleRes.effectiveHz).toBeGreaterThan(jogRes.effectiveHz);

    // 2x <= 12 Hz & 4x <= 10 Hz visual frequency caps during fast sprint
    const run2x = resolveAgentSpriteFrame(
      { spriteAction: 'sprint', spriteAnimTimer: 0.5, facingRight: true, vx: 0.35, vy: 0 },
      2,
    );
    const run4x = resolveAgentSpriteFrame(
      { spriteAction: 'sprint', spriteAnimTimer: 0.5, facingRight: true, vx: 0.35, vy: 0 },
      4,
    );
    expect(run2x.effectiveHz).toBeLessThanOrEqual(12);
    expect(run4x.effectiveHz).toBeLessThanOrEqual(10);

    // Live-substitution cache key invariant (playerId-based, never slotIndex)
    const mockFactory = createMockCanvasFactory();
    const cache = new PitchSpriteSheetCache({
      createCanvas: mockFactory.createCanvas,
    });

    const starterKey = makePitchSpriteCacheKey('starter-8', '#ef4444', '#ffffff', false);
    const subKey = makePitchSpriteCacheKey('sub-19', '#ef4444', '#ffffff', false);
    expect(starterKey).not.toBe(subKey);

    const starterEntry = cache.getOrBake({
      playerId: 'starter-8',
      kitPrimary: '#ef4444',
      kitSecondary: '#ffffff',
      isGk: false,
      appearance: makePlayerAppearance('S', 1, 'parted', 'blonde', 'normal'),
    });
    const starterRepeat = cache.getOrBake({
      playerId: 'starter-8',
      kitPrimary: '#ef4444',
      kitSecondary: '#ffffff',
      isGk: false,
    });
    expect(starterRepeat).toBe(starterEntry);

    // Simulate live substitution at same tactical slot with different playerId
    const subEntry = cache.getOrBake({
      playerId: 'sub-19',
      kitPrimary: '#ef4444',
      kitSecondary: '#ffffff',
      isGk: false,
      appearance: makePlayerAppearance('L', 5, 'afro', 'black', 'sharp'),
    });
    expect(subEntry).not.toBe(starterEntry);
    expect(subEntry.heightTier).toBe('L');
    expect(starterEntry.heightTier).toBe('S');
    expect(cache.size).toBe(2);
    expect(mockFactory.created[0].width).toBe(612);
    expect(mockFactory.created[0].height).toBe(80);
    expect(mockFactory.created[0].imageSmoothingEnabledHistory).toContain(false);
    expect(mockFactory.created[0].fillRectCalls).toBeGreaterThan(200);

    // Verify drawBakedPitchSpriteFrame, drawPitchFootIndicator, and PitchFxPool.draw work smoothly on 2D context
    const targetCanvas = mockFactory.createCanvas(320, 200);
    const targetCtx = targetCanvas.getContext('2d')!;
    const drawn = drawBakedPitchSpriteFrame(
      targetCtx,
      subEntry,
      subEntry.frameGrids.length - 1,
      0,
      120,
      90,
      1.8,
    );
    expect(drawn).toBe(true);
    drawPitchFootIndicator(targetCtx, {
      x: 120,
      y: 90,
      radiusPx: 11,
      teamColor: '#ef4444',
      isGk: false,
      isFocalPoint: true,
      isCarrier: true,
      facingAngle: 0.4,
      staminaPct: 48,
    });
    const fxPool = new PitchFxPool();
    for (const kind of getAllSupportedPitchFxKinds()) {
      fxPool.spawn({ kind, x: 0.5, y: 0.5, speedMult: 1 });
    }
    fxPool.step(0.05);
    fxPool.draw(targetCtx, (nx, ny, nz) => ({ x: nx * 320, y: ny * 200 - nz * 10 }), 1.5);

    // Dispose releases canvas backing memory (`width = 0; height = 0`) and clears Map
    cache.dispose();
    expect(cache.size).toBe(0);
    expect(mockFactory.created[0].width).toBe(0);
    expect(mockFactory.created[0].height).toBe(0);
    expect(mockFactory.created[1].width).toBe(0);
    expect(mockFactory.created[1].height).toBe(0);
  });

  it('6. Phase A polish: launchBallisticShot triggers signature Korean callout labels cleanly', () => {
    const homePlayers = makeTestPlayersForPitch(0);
    const awayPlayers = makeTestPlayersForPitch(1);
    const sim = createPitchSimState({
      seed: 'phase-b-callout-polish',
      homeTeamId: 'home-club',
      awayTeamId: 'away-club',
      home: {
        formation: '4-3-3',
        tactic: 'possession',
        starters: homePlayers,
        chemistry: calculateChemistry('4-3-3', homePlayers, 'possession', 'tiki_taka'),
        managerTraitId: 'tiki_taka',
        managerOvr: 88,
      },
      away: {
        formation: '4-3-3',
        tactic: 'balanced',
        starters: awayPlayers,
        chemistry: calculateChemistry('4-3-3', awayPlayers, 'balanced', null),
        managerTraitId: null,
        managerOvr: 82,
      },
      targetHomePossession: 52,
      homeShotsTarget: 12,
      awayShotsTarget: 10,
      homeXgTarget: 1.5,
      awayXgTarget: 1.2,
      events: indexMatchEventsWithStableKeys([]).map(({ key, ev }) => ({
        key,
        event: ev,
      })),
      half: 1,
      startMinute: 1,
      endMinute: 45,
      homeGoalsSoFar: 0,
      awayGoalsSoFar: 0,
    });

    const expectedCallouts: Record<
      'trivela_curler' | 'knuckleball' | 'chip_lob' | 'first_time_volley' | 'finesse_curler',
      string
    > = {
      trivela_curler: '트리벨라!',
      knuckleball: '무회전 너클!',
      chip_lob: '칩슛!',
      first_time_volley: '논스톱 발리!',
      finesse_curler: '감아차기!',
    };

    const readCalloutLabel = (s: { activeCallout: { label: string } | null }) =>
      s.activeCallout?.label;
    const shooter = sim.homeAgents[9];
    const styles = Object.keys(expectedCallouts) as (keyof typeof expectedCallouts)[];
    for (const style of styles) {
      sim.activeCallout = null;
      const rngBefore = sim.rngState;
      launchBallisticShot({
        state: sim,
        shotStyle: style as PitchShotStyleId,
        shooter,
        fromX: 0.78,
        fromY: 0.42,
        toX: 0.99,
        toY: 0.5,
        targetTeamIsHome: false,
        targetIdx: 0,
      });
      expect(sim.rngState).toBe(rngBefore);
      const actualLabel = readCalloutLabel(sim);
      expect(actualLabel).toBe(
        SIGNATURE_SHOT_CALLOUT_LABELS[style],
      );
      expect(actualLabel).toBe(expectedCallouts[style]);
    }
  });

  it('7. Redesigned diagonal sprint run (frames 2..5), duel_clash (15..16), and 12x12 4-frame rotating pixel ball strip', () => {
    const app = makePlayerAppearance('M', 2, 'two_block', 'black', 'normal');
    const runHashes = new Set<number>();
    for (let f = 2; f <= 5; f += 1) {
      const grid = bakePitchPlayerFrameGrid({
        frameIndex: f,
        appearance: app,
        kitPrimary: '#ef4444',
        kitSecondary: '#ffffff',
        isGk: false,
      });
      const b = computePixelGridBounds(grid);
      expect(b.maxY).toBe(PITCH_SPRITE_FOOT_Y + 1);
      // Forward lean + kick-back sprint stride produces wider horizontal span than static standing
      expect(b.maxX - b.minX).toBeGreaterThanOrEqual(10);
      runHashes.add(hashPixelGrid(grid));
    }
    expect(runHashes.size).toBe(4);

    // duel_clash frames 15..16 must be distinct, grounded, outlined, and within 36x40
    const duelHashes = new Set<number>();
    for (let f = 15; f <= 16; f += 1) {
      const grid = bakePitchPlayerFrameGrid({
        frameIndex: f,
        appearance: app,
        kitPrimary: '#ef4444',
        kitSecondary: '#ffffff',
        isGk: false,
      });
      const b = computePixelGridBounds(grid);
      expect(b.outlineCount).toBeGreaterThan(20);
      expect(b.maxY).toBe(PITCH_SPRITE_FOOT_Y + 1);
      expect(b.minX).toBeGreaterThanOrEqual(0);
      expect(b.maxX).toBeLessThan(PITCH_SPRITE_CELL_W);
      duelHashes.add(hashPixelGrid(grid));
    }
    expect(duelHashes.size).toBe(2);

    // Prebaked 12x12 rotating classic pixel football (48x12 strip)
    expect(PITCH_BALL_CELL_SIZE).toBe(12);
    expect(PITCH_BALL_FRAME_COUNT).toBe(4);
    expect(PITCH_BALL_STRIP_W).toBe(48);
    expect(PITCH_BALL_STRIP_H).toBe(12);

    const ballFrames = bakePixelBallAllFrameGrids();
    expect(ballFrames).toHaveLength(4);
    const ballHashes = new Set<number>();
    for (const bf of ballFrames) {
      const bounds = computePixelGridBounds(bf);
      expect(bounds.pixelCount).toBeGreaterThanOrEqual(80);
      expect(bounds.outlineCount).toBeGreaterThanOrEqual(20);
      expect(bounds.minX).toBe(0);
      expect(bounds.maxX).toBe(11);
      expect(bounds.minY).toBe(0);
      expect(bounds.maxY).toBe(11);
      ballHashes.add(hashPixelGrid(bf));
    }
    expect(ballHashes.size).toBe(4);

    const mockFactory = createMockCanvasFactory();
    const ballStrip = bakePixelBallStrip(mockFactory.createCanvas);
    expect(mockFactory.created[0].width).toBe(48);
    expect(mockFactory.created[0].height).toBe(12);
    expect(mockFactory.created[0].imageSmoothingEnabledHistory).toContain(false);

    const targetCanvas = mockFactory.createCanvas(160, 120);
    const targetCtx = targetCanvas.getContext('2d')!;
    expect(drawBakedPixelBall(targetCtx, ballStrip, 2, 80, 60, 0.25, 2.2)).toBe(true);

    ballStrip.dispose();
    expect(mockFactory.created[0].width).toBe(0);
    expect(mockFactory.created[0].height).toBe(0);
  });
});
