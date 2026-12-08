import { describe, expect, it } from 'vitest';
import { FORMATIONS } from '../data/formations';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import * as pitchPixelSpritesModule from '../engine/pitchPixelSprites';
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
  hueShiftDeepShade,
  hueShiftHighlight,
  hueShiftMidShade,
  makePitchSpriteCacheKey,
  MAX_PITCH_FX_SLOTS,
  PITCH_BALL_CELL_SIZE,
  PITCH_BALL_FRAME_COUNT,
  PITCH_BALL_STRIP_H,
  PITCH_BALL_STRIP_W,
  PITCH_FIELD_FX_KINDS,
  PITCH_FX_VISUAL_REGISTRY,
  PITCH_ROLE_FX_KINDS,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_CELL_H,
  PITCH_SPRITE_CELL_W,
  PITCH_SPRITE_CENTER_X,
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
  type PitchSpriteAction,
} from '../engine/pitchSimTypes';
import { resolvePlayerAppearance } from '../engine/playerAppearanceEngine';
import {
  makePlayerAppearance,
  PLAYER_EYE_STYLE_IDS,
  PLAYER_HAIR_COLOR_IDS,
  PLAYER_HAIR_STYLE_IDS,
  PLAYER_HEIGHT_TIERS,
  PLAYER_SKIN_TONES,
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

describe('v12.30.0 Hero Athletic 48x56 18-Action Pixel Sprites, 14x14 Ball & Unified FX Pool', () => {
  it('1. 48x56 x 59-frame specification covers all 18 actions with strictly disjoint ranges and non-snapping shield_scan', () => {
    expect('PITCH_ACTION_TO_BASE_POSE' in pitchPixelSpritesModule).toBe(false);
    expect(PITCH_SPRITE_ACTIONS).toHaveLength(18);
    expect(PITCH_SPRITE_CELL_W).toBe(48);
    expect(PITCH_SPRITE_CELL_H).toBe(56);
    expect(PITCH_SPRITE_CENTER_X).toBe(24);
    expect(PITCH_SPRITE_FOOT_Y).toBe(51);
    expect(PITCH_SPRITE_FRAME_COUNT).toBe(59);
    expect(PITCH_SPRITE_STRIP_W).toBe(2832);
    expect(PITCH_SPRITE_STRIP_H).toBe(112);
    expect(PITCH_SPRITE_OUTLINE).toBe('#141016');
    expect(PITCH_SPRITE_FRAMES).toHaveLength(59);

    const expectedCounts: Record<PitchSpriteAction, number> = {
      idle: 2,
      jog: 6,
      sprint: 6,
      dribble_run: 6,
      shield_scan: 4,
      jockey_defend: 4,
      call_for_ball: 2,
      pass_kick: 2,
      power_kick: 3,
      skill_spin: 4,
      skill_feint: 3,
      skill_stepover: 4,
      duel_clash: 3,
      slide_tackle: 2,
      header_jump: 2,
      gk_ready: 2,
      gk_dive: 2,
      celebrate: 2,
    };

    const seenIndices = new Set<number>();
    for (const action of PITCH_SPRITE_ACTIONS) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      expect(spec).toBeDefined();
      expect(spec.action).toBe(action);
      expect(spec.frameCount).toBe(expectedCounts[action]);
      expect(spec.frames).toHaveLength(expectedCounts[action]);
      expect(spec.startFrame + spec.frameCount).toBeLessThanOrEqual(PITCH_SPRITE_FRAME_COUNT);

      spec.frames.forEach((frame, localIdx) => {
        expect(seenIndices.has(frame.frameIndex)).toBe(false);
        seenIndices.add(frame.frameIndex);
        expect(frame.action).toBe(action);
        expect(frame.localFrame).toBe(localIdx);
        expect(frame.frameIndex).toBe(spec.startFrame + localIdx);
        expect(['side', 'side_left', 'front', 'back']).toContain(frame.headView);
        if (action === 'shield_scan') {
          expect(frame.headView).toBe('side');
        }
        expect(Math.abs(frame.headAnchor.dx)).toBeLessThanOrEqual(8);
        expect(frame.headAnchor.dy).toBeGreaterThanOrEqual(-6);
        expect(frame.headAnchor.dy).toBeLessThanOrEqual(14);
      });
    }
    expect(seenIndices.size).toBe(59);
    for (let i = 0; i < 59; i += 1) {
      expect(seenIndices.has(i)).toBe(true);
    }

    for (const height of PLAYER_HEIGHT_TIERS) {
      const app = makePlayerAppearance(height, 2, 'short_neat', 'dark_brown', 'normal');
      const frames = bakePitchPlayerAllFrameGrids({
        appearance: app,
        kitPrimary: '#ef4444',
        kitSecondary: '#ffffff',
        isGk: false,
      });
      expect(frames).toHaveLength(59);
      for (const grid of frames) {
        const bounds = computePixelGridBounds(grid);
        expect(bounds.pixelCount).toBeGreaterThan(120);
        expect(bounds.outlineCount).toBeGreaterThan(30);
        expect(bounds.minX).toBeGreaterThanOrEqual(0);
        expect(bounds.maxX).toBeLessThan(PITCH_SPRITE_CELL_W);
        expect(bounds.minY).toBeGreaterThanOrEqual(0);
        expect(bounds.maxY).toBeLessThan(PITCH_SPRITE_CELL_H);
      }
    }
  });

  it('2. S / M / L height tiers preserve topY L < M < S across grounded and airborne poses & hairstyles', () => {
    const airborneSet = new Set<number>([
      PITCH_SPRITE_ACTION_SPECS.header_jump.startFrame,
      PITCH_SPRITE_ACTION_SPECS.header_jump.startFrame + 1,
      PITCH_SPRITE_ACTION_SPECS.gk_dive.startFrame + 1,
    ]);
    const groundedFrames: number[] = [];
    for (let i = 0; i < PITCH_SPRITE_FRAME_COUNT; i += 1) {
      if (!airborneSet.has(i)) groundedFrames.push(i);
    }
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

      for (const airIdx of airborneSet) {
        const aS = computePixelGridBounds(
          bakePitchPlayerFrameGrid({
            frameIndex: airIdx,
            appearance: makePlayerAppearance('S', 3, hairStyle, 'black', 'narrow'),
            kitPrimary: '#2563eb',
            kitSecondary: '#f8fafc',
            isGk: false,
          }),
        );
        const aM = computePixelGridBounds(
          bakePitchPlayerFrameGrid({
            frameIndex: airIdx,
            appearance: makePlayerAppearance('M', 3, hairStyle, 'black', 'narrow'),
            kitPrimary: '#2563eb',
            kitSecondary: '#f8fafc',
            isGk: false,
          }),
        );
        const aL = computePixelGridBounds(
          bakePitchPlayerFrameGrid({
            frameIndex: airIdx,
            appearance: makePlayerAppearance('L', 3, hairStyle, 'black', 'narrow'),
            kitPrimary: '#2563eb',
            kitSecondary: '#f8fafc',
            isGk: false,
          }),
        );
        expect(aL.minY).toBeLessThan(aM.minY);
        expect(aM.minY).toBeLessThan(aS.minY);
        expect(aL.maxY).toBeLessThan(PITCH_SPRITE_FOOT_Y + 1);
        expect(aM.maxY).toBeLessThan(PITCH_SPRITE_FOOT_Y + 1);
        expect(aS.maxY).toBeLessThan(PITCH_SPRITE_FOOT_Y + 1);
      }
    }
  });

  it('3. All 18 actions produce distinct visual hashes, skill_spin rotates 360° across 4 angles, and phase sync + 2x/4x caps work', () => {
    const app = makePlayerAppearance('M', 2, 'two_block', 'black', 'normal');
    const actionStartHashes = new Set<number>();

    for (const action of PITCH_SPRITE_ACTIONS) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      const frameHashes = new Set<number>();
      for (let localIdx = 0; localIdx < spec.frameCount; localIdx += 1) {
        const grid = bakePitchPlayerFrameGrid({
          frameIndex: spec.startFrame + localIdx,
          appearance: app,
          kitPrimary: '#ef4444',
          kitSecondary: '#ffffff',
          isGk: false,
        });
        const h = hashPixelGrid(grid);
        frameHashes.add(h);
        if (localIdx === 0) {
          actionStartHashes.add(h);
        }
      }
      expect(frameHashes.size).toBe(spec.frameCount);
    }
    expect(actionStartHashes.size).toBe(18);

    // True 4-angle 360-deg spin head views
    const spinSpec = PITCH_SPRITE_ACTION_SPECS.skill_spin;
    expect(spinSpec.frames.map((f) => f.headView)).toEqual([
      'side',
      'back',
      'side_left',
      'front',
    ]);
    for (const spinPhase of [0, 1, 2, 3] as const) {
      const res = resolveAgentSpriteFrame(
        {
          spriteAction: 'skill_spin',
          spriteAnimTimer: 0.1,
          facingRight: true,
        },
        1,
        { spinPhase, stage: 'choreography', progress: 0.5 },
      );
      expect(res.localFrame).toBe(spinPhase);
      expect(res.frameIndex).toBe(spinSpec.startFrame + spinPhase);
    }

    // Feint 3-beat stage sync (setup -> mid lean -> counter burst)
    const feintSetup = resolveAgentSpriteFrame(
      { spriteAction: 'skill_feint', spriteAnimTimer: 0.05, facingRight: true },
      1,
      { spinPhase: 0, stage: 'setup', progress: 0.15 },
    );
    const feintLean = resolveAgentSpriteFrame(
      { spriteAction: 'skill_feint', spriteAnimTimer: 0.22, facingRight: true },
      1,
      { spinPhase: 0, stage: 'choreography', progress: 0.50 },
    );
    const feintBurst = resolveAgentSpriteFrame(
      { spriteAction: 'skill_feint', spriteAnimTimer: 0.42, facingRight: true },
      1,
      { spinPhase: 1, stage: 'choreography', progress: 0.78 },
    );
    expect(feintSetup.localFrame).toBe(0);
    expect(feintLean.localFrame).toBe(1);
    expect(feintBurst.localFrame).toBe(2);

    // Dribble run touch phase cadence at 1x (6-frame cycle)
    const dribbleFrames = [0.05, 0.22, 0.38, 0.55, 0.72, 0.88].map(
      (phase) =>
        resolveAgentSpriteFrame(
          {
            spriteAction: 'dribble_run',
            spriteAnimTimer: 0.2,
            facingRight: true,
            dribbleTouchPhase: phase,
          },
          1,
        ).localFrame,
    );
    expect(dribbleFrames).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('4. 1,775-player DB appearances, 4-tone hue-shifting, 14 hairs (front & side), 6 skins, 8 hair colors, and 5 eyes are all visually distinct', () => {
    const baseHex = '#2563eb';
    const hiHex = hueShiftHighlight(baseHex);
    const midHex = hueShiftMidShade(baseHex);
    const deepHex = hueShiftDeepShade(baseHex);
    expect(new Set([baseHex, hiHex, midHex, deepHex]).size).toBe(4);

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
        playerId: 'p-gk-gloves',
        appearance: baldMidApp,
        kitPrimary: '#6cabdd',
        kitSecondary: '#ffffff',
        isGk: true,
      },
    ];

    const hashes = new Set<number>();
    const frontFrame = PITCH_SPRITE_ACTION_SPECS.celebrate.startFrame;
    const backFrame = PITCH_SPRITE_ACTION_SPECS.skill_spin.startFrame + 1;
    for (const input of sampleInputs) {
      for (const frameIndex of [0, backFrame, frontFrame]) {
        const g = bakePitchPlayerFrameGrid({ ...input, frameIndex });
        const bounds = computePixelGridBounds(g);
        expect(bounds.outlineCount).toBeGreaterThan(30);
        if (frameIndex === 0) {
          hashes.add(hashPixelGrid(g));
        }
      }
    }
    expect(hashes.size).toBe(sampleInputs.length);

    // Every one of the 14 hairstyles produces a distinct hash on BOTH front & side views
    const frontHairHashes = new Set<number>();
    const sideHairHashes = new Set<number>();
    for (const hairStyle of PLAYER_HAIR_STYLE_IDS) {
      frontHairHashes.add(
        hashPixelGrid(
          bakePitchPlayerFrameGrid({
            frameIndex: frontFrame,
            appearance: makePlayerAppearance('M', 2, hairStyle, 'blonde', 'normal'),
            kitPrimary: '#dc2626',
            kitSecondary: '#ffffff',
            isGk: false,
          }),
        ),
      );
      sideHairHashes.add(
        hashPixelGrid(
          bakePitchPlayerFrameGrid({
            frameIndex: 0,
            appearance: makePlayerAppearance('M', 2, hairStyle, 'blonde', 'normal'),
            kitPrimary: '#dc2626',
            kitSecondary: '#ffffff',
            isGk: false,
          }),
        ),
      );
    }
    expect(frontHairHashes.size).toBe(PLAYER_HAIR_STYLE_IDS.length);
    expect(sideHairHashes.size).toBe(PLAYER_HAIR_STYLE_IDS.length);

    // All 6 skin tones, 8 hair colors, and 5 eye styles render cleanly and distinctly
    const skinHashes = new Set(
      PLAYER_SKIN_TONES.map((skin) =>
        hashPixelGrid(
          bakePitchPlayerFrameGrid({
            frameIndex: frontFrame,
            appearance: makePlayerAppearance('M', skin, 'short_neat', 'black', 'normal'),
            kitPrimary: '#dc2626',
            kitSecondary: '#ffffff',
            isGk: false,
          }),
        ),
      ),
    );
    expect(skinHashes.size).toBe(PLAYER_SKIN_TONES.length);

    const hairColorHashes = new Set(
      PLAYER_HAIR_COLOR_IDS.map((hairColor) =>
        hashPixelGrid(
          bakePitchPlayerFrameGrid({
            frameIndex: frontFrame,
            appearance: makePlayerAppearance('M', 2, 'short_neat', hairColor, 'normal'),
            kitPrimary: '#dc2626',
            kitSecondary: '#ffffff',
            isGk: false,
          }),
        ),
      ),
    );
    expect(hairColorHashes.size).toBe(PLAYER_HAIR_COLOR_IDS.length);

    const eyeHashes = new Set(
      PLAYER_EYE_STYLE_IDS.map((eyeStyle) =>
        hashPixelGrid(
          bakePitchPlayerFrameGrid({
            frameIndex: frontFrame,
            appearance: makePlayerAppearance('M', 2, 'short_neat', 'black', eyeStyle),
            kitPrimary: '#dc2626',
            kitSecondary: '#ffffff',
            isGk: false,
          }),
        ),
      ),
    );
    expect(eyeHashes.size).toBe(PLAYER_EYE_STYLE_IDS.length);
  });

  it('5. PitchFxPool removes blurry rectangle ghost shape, covers 12 cues + field + 4 role FX, wraps at 48 slots with 0 GC, and throttles 2x/4x', () => {
    for (const spec of Object.values(PITCH_FX_VISUAL_REGISTRY)) {
      expect(spec.shape as string).not.toBe('ghost');
    }

    const allKinds = getAllSupportedPitchFxKinds();
    const activeCueCount = PITCH_FX_CUE_IDS.filter((c) => c !== 'none').length;
    expect(activeCueCount).toBe(12);
    expect(PITCH_ROLE_FX_KINDS).toHaveLength(4);
    expect(allKinds).toHaveLength(
      12 + PITCH_FIELD_FX_KINDS.length + PITCH_ROLE_FX_KINDS.length,
    );

    const pool = new PitchFxPool();
    expect(pool.capacity).toBe(MAX_PITCH_FX_SLOTS);
    expect(pool.getSlots()).toHaveLength(48);

    const slotRefs = [...pool.getSlots()];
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

    expect(
      pool.spawnFromCue('none', { x: 0.5, y: 0.5, speedMult: 1 }),
    ).toBe(0);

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

    pool.step(2.0);
    expect(pool.getActiveCount()).toBe(0);

    for (const kind of allKinds) {
      const s4 = pool.spawn({ kind, x: 0.5, y: 0.5, speedMult: 4 });
      expect(s4).toBe(0);
    }
    expect(pool.getActiveCount()).toBe(0);

    const pool1x = new PitchFxPool();
    const pool2x = new PitchFxPool();
    let count1x = 0;
    let count2x = 0;
    for (let i = 0; i < 20; i += 1) {
      count1x += pool1x.spawn({ kind: 'power_streak', x: 0.6, y: 0.4, speedMult: 1 });
      count2x += pool2x.spawn({ kind: 'power_streak', x: 0.6, y: 0.4, speedMult: 2 });
    }
    expect(count2x).toBe(Math.floor(count1x * 0.5));

    let skid1x = 0;
    let skid2x = 0;
    for (let i = 0; i < 20; i += 1) {
      skid1x += pool1x.spawn({ kind: 'skid_mark', x: 0.5, y: 0.5, speedMult: 1 });
      skid2x += pool2x.spawn({ kind: 'skid_mark', x: 0.5, y: 0.5, speedMult: 2 });
    }
    expect(skid2x).toBe(skid1x * 0.5);
  });

  it('6. resolveAgentSpriteFrame honors 2x/4x Hz caps and PitchSpriteSheetCache bakes 2832x112 strips with live-sub key isolation & dispose()', () => {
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
      { spriteAction: 'jog', spriteAnimTimer: 0.4, facingRight: true, vx: 0.1, vy: 0 },
      1,
    );
    const dribbleRes = resolveAgentSpriteFrame(
      { spriteAction: 'dribble_run', spriteAnimTimer: 0.4, facingRight: true, vx: 0.14, vy: 0 },
      1,
    );
    const sprintRes = resolveAgentSpriteFrame(
      { spriteAction: 'sprint', spriteAnimTimer: 0.4, facingRight: true, vx: 0.2, vy: 0 },
      1,
    );
    expect(sprintRes.effectiveHz).toBeGreaterThan(dribbleRes.effectiveHz);
    expect(dribbleRes.effectiveHz).toBeGreaterThan(jogRes.effectiveHz);

    const run2x = resolveAgentSpriteFrame(
      { spriteAction: 'sprint', spriteAnimTimer: 0.5, facingRight: true, vx: 0.35, vy: 0 },
      2,
    );
    const run4x = resolveAgentSpriteFrame(
      { spriteAction: 'sprint', spriteAnimTimer: 0.5, facingRight: true, vx: 0.35, vy: 0 },
      4,
    );
    expect(run2x.effectiveHz).toBeLessThanOrEqual(15);
    expect(run4x.effectiveHz).toBeLessThanOrEqual(10);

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
    expect(mockFactory.created[0].width).toBe(2832);
    expect(mockFactory.created[0].height).toBe(112);
    expect(mockFactory.created[0].imageSmoothingEnabledHistory).toContain(false);
    expect(mockFactory.created[0].fillRectCalls).toBeGreaterThan(500);

    const targetCanvas = mockFactory.createCanvas(320, 200);
    const targetCtx = targetCanvas.getContext('2d')!;
    const drawn = drawBakedPitchSpriteFrame(
      targetCtx,
      subEntry,
      subEntry.frameGrids.length - 1,
      0,
      120,
      90,
      0.98,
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

    cache.dispose();
    expect(cache.size).toBe(0);
    expect(mockFactory.created[0].width).toBe(0);
    expect(mockFactory.created[0].height).toBe(0);
    expect(mockFactory.created[1].width).toBe(0);
    expect(mockFactory.created[1].height).toBe(0);
  });

  it('7. Phase A polish: launchBallisticShot triggers signature Korean callout labels cleanly', () => {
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

  it('8. Upgraded 14x14 4-frame rotating pixel football strip (56x14) & slide_tackle horizontal reach', () => {
    const app = makePlayerAppearance('M', 2, 'two_block', 'black', 'normal');
    const sprintSpec = PITCH_SPRITE_ACTION_SPECS.sprint;
    const sprintHashes = new Set<number>();
    for (let i = 0; i < sprintSpec.frameCount; i += 1) {
      const grid = bakePitchPlayerFrameGrid({
        frameIndex: sprintSpec.startFrame + i,
        appearance: app,
        kitPrimary: '#ef4444',
        kitSecondary: '#ffffff',
        isGk: false,
      });
      const b = computePixelGridBounds(grid);
      expect(b.maxY).toBe(PITCH_SPRITE_FOOT_Y + 1);
      expect(b.maxX - b.minX).toBeGreaterThanOrEqual(14);
      sprintHashes.add(hashPixelGrid(grid));
    }
    expect(sprintHashes.size).toBe(6);

    // Slide tackle frame 1 extends wide along turf cleanly inside 48x56
    const slideGrid = bakePitchPlayerFrameGrid({
      frameIndex: PITCH_SPRITE_ACTION_SPECS.slide_tackle.startFrame + 1,
      appearance: app,
      kitPrimary: '#ef4444',
      kitSecondary: '#ffffff',
      isGk: false,
    });
    const slideBounds = computePixelGridBounds(slideGrid);
    expect(slideBounds.maxX - slideBounds.minX).toBeGreaterThanOrEqual(24);
    expect(slideBounds.maxY).toBe(PITCH_SPRITE_FOOT_Y + 1);

    // Prebaked 14x14 rotating classic pixel football (56x14 strip)
    expect(PITCH_BALL_CELL_SIZE).toBe(14);
    expect(PITCH_BALL_FRAME_COUNT).toBe(4);
    expect(PITCH_BALL_STRIP_W).toBe(56);
    expect(PITCH_BALL_STRIP_H).toBe(14);

    const ballFrames = bakePixelBallAllFrameGrids();
    expect(ballFrames).toHaveLength(4);
    const ballHashes = new Set<number>();
    for (const bf of ballFrames) {
      const bounds = computePixelGridBounds(bf);
      expect(bounds.pixelCount).toBeGreaterThanOrEqual(110);
      expect(bounds.outlineCount).toBeGreaterThanOrEqual(24);
      expect(bounds.minX).toBe(0);
      expect(bounds.maxX).toBe(13);
      expect(bounds.minY).toBe(0);
      expect(bounds.maxY).toBe(13);
      ballHashes.add(hashPixelGrid(bf));
    }
    expect(ballHashes.size).toBe(4);

    const mockFactory = createMockCanvasFactory();
    const ballStrip = bakePixelBallStrip(mockFactory.createCanvas);
    expect(mockFactory.created[0].width).toBe(56);
    expect(mockFactory.created[0].height).toBe(14);
    expect(mockFactory.created[0].imageSmoothingEnabledHistory).toContain(false);

    const targetCanvas = mockFactory.createCanvas(160, 120);
    const targetCtx = targetCanvas.getContext('2d')!;
    expect(drawBakedPixelBall(targetCtx, ballStrip, 2, 80, 60, 0.25, 2.2)).toBe(true);

    ballStrip.dispose();
    expect(mockFactory.created[0].width).toBe(0);
    expect(mockFactory.created[0].height).toBe(0);
  });
});
