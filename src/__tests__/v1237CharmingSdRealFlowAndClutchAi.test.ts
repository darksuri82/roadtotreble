import { describe, expect, it } from 'vitest';
import {
  bakePitchPlayerFrameInfo,
  buildSdPaintPalette,
  hashPixelGrid,
  PITCH_SKIN_RAMPS,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_FRAME_COUNT,
  resolvePitchKitPalette,
} from '../engine/pitchPixelSprites';
import {
  renderSdCharacterFrame,
  SD_ACTION_POSES,
  SD_EYE_BITMAPS,
  SD_HEAD_H,
  SD_HEAD_W,
  SD_SPRITE_CELL,
  SD_SPRITE_CENTER_X,
  SD_SPRITE_FOOT_Y,
  SD_SPRITE_OUTLINE,
  SD_TIER_METRICS,
  type SdBeardStyle,
  type SdCharacterSpec,
  type SdFaceMood,
  type SdPose,
} from '../engine/pitchSdSpriteRig';
import { PITCH_SPRITE_ACTIONS } from '../engine/pitchSimTypes';
import { getPlayerAppearanceVisualTokens } from '../engine/playerAppearanceEngine';
import {
  makePlayerAppearance,
  PLAYER_EYE_STYLE_IDS,
  PLAYER_HAIR_STYLE_IDS,
  type PlayerAppearance,
  type PlayerHeightTier,
  type PlayerSkinTone,
} from '../types/appearance';

interface SpriteGrid {
  readonly w: number;
  readonly h: number;
  get: (x: number, y: number) => string | null;
}

function countSpriteComponents(grid: SpriteGrid): number {
  const seen = new Uint8Array(grid.w * grid.h);
  let count = 0;
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      const idx = y * grid.w + x;
      if (seen[idx] || !grid.get(x, y)) continue;
      count += 1;
      const stack = [[x, y]];
      seen[idx] = 1;
      while (stack.length > 0) {
        const [cx, cy] = stack.pop()!;
        for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]]) {
          if (nx < 0 || ny < 0 || nx >= grid.w || ny >= grid.h) continue;
          const nIdx = ny * grid.w + nx;
          if (seen[nIdx] || !grid.get(nx, ny)) continue;
          seen[nIdx] = 1;
          stack.push([nx, ny]);
        }
      }
    }
  }
  return count;
}

function spriteBounds(grid: SpriteGrid): { minY: number; maxY: number } {
  let minY = grid.h;
  let maxY = -1;
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      if (!grid.get(x, y)) continue;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return { minY, maxY };
}

function countColor(grid: SpriteGrid, hex: string): number {
  let n = 0;
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) if (grid.get(x, y) === hex) n += 1;
  }
  return n;
}

/** Opaque runs on one sprite row: two boots standing apart give at least two runs. */
function opaqueRunsOnRow(grid: SpriteGrid, y: number): number {
  let runs = 0;
  let inside = false;
  for (let x = 0; x < grid.w; x += 1) {
    const filled = grid.get(x, y) !== null;
    if (filled && !inside) runs += 1;
    inside = filled;
  }
  return runs;
}

const BROW_PROBE = '#ff00fe';

function specFor(app: PlayerAppearance, beard: SdBeardStyle = 'none', isGk = false): SdCharacterSpec {
  const tokens = getPlayerAppearanceVisualTokens(app);
  const kit = resolvePitchKitPalette('#1d4ed8', '#ffffff', isGk, 'v1237-art', '#ffffff');
  return {
    metrics: SD_TIER_METRICS[app.height],
    hairStyle: app.hairStyle,
    eyeStyle: app.eyeStyle,
    palette: { ...buildSdPaintPalette(tokens, kit), brow: BROW_PROBE },
    faceShape: 'athletic',
    beardStyle: beard,
  };
}

const withMood = (pose: SdPose, faceMood: SdFaceMood): SdPose => ({ ...pose, faceMood, mood: undefined });

const FRONT_POSE: SdPose = {
  yaw: 90,
  headYaw: 90,
  headTilt: 0,
  pitch: 2,
  faceMood: 'confident',
  legR: { hip: 2, knee: 8, ab: 14 },
  legL: { hip: -2, knee: 8, ab: 14 },
  armR: { sh: 4, el: 14, ab: 22 },
  armL: { sh: 4, el: 14, ab: 22 },
};

describe('v12.37.0 Part A — sturdy A-frame SD body, low 16-bit eyes, clustered hair, warm skin, structure lines', () => {
  it('A1. 18x15 head on a broad A-frame rig: shoulders >= 7.0, hips >= 3.5, legs and boots stand apart', () => {
    expect(SD_HEAD_W).toBe(18);
    expect(SD_HEAD_H).toBe(15);
    expect(SD_SPRITE_CELL).toBe(52);
    expect(SD_SPRITE_CENTER_X).toBe(26);
    expect(SD_SPRITE_FOOT_Y).toBe(47);
    for (const tier of ['S', 'M', 'L'] as const) {
      const m = SD_TIER_METRICS[tier];
      expect(m.shoulderHalf).toBeGreaterThanOrEqual(7.0);
      expect(m.shoulderHalf).toBeLessThanOrEqual(7.6);
      expect(m.hipHalf).toBeGreaterThanOrEqual(3.5);
      expect(m.hipHalf).toBeLessThanOrEqual(4.0);
      expect(m.waistW).toBeGreaterThanOrEqual(11);
      expect(m.waistW).toBeLessThanOrEqual(12.5);
      expect(m.hipW).toBeGreaterThanOrEqual(12);
      expect(m.hipW).toBeLessThanOrEqual(13.5);
      expect(m.hipW).toBeGreaterThan(m.waistW);
    }
    // standing poses: a see-through gap between the two boots (no fused toothpick legs)
    for (const action of ['idle', 'gk_ready', 'call_for_ball', 'jockey_defend', 'shield_scan'] as const) {
      for (const tier of ['S', 'M', 'L'] as const) {
        const spec = specFor(makePlayerAppearance(tier, 2, 'short_neat', 'dark_brown', 'normal'), 'none', action === 'gk_ready');
        const grid = renderSdCharacterFrame(spec, SD_ACTION_POSES[action][0]).grid;
        const gapRows = [SD_SPRITE_FOOT_Y - 3, SD_SPRITE_FOOT_Y - 2, SD_SPRITE_FOOT_Y - 1, SD_SPRITE_FOOT_Y].filter(
          (y) => opaqueRunsOnRow(grid, y) >= 2,
        );
        expect(gapRows.length, `${action}/${tier} boots stand apart`).toBeGreaterThanOrEqual(2);
      }
    }
    // chunky boots: every idle frame carries the dark sole tone and the lit toe tone of the boot ramp
    const bootSpec = specFor(makePlayerAppearance('M', 2, 'short_neat', 'dark_brown', 'normal'));
    const idleGrid = renderSdCharacterFrame(bootSpec, SD_ACTION_POSES.idle[0]).grid;
    expect(countColor(idleGrid, bootSpec.palette.boot.deep)).toBeGreaterThanOrEqual(4);
    expect(countColor(idleGrid, bootSpec.palette.boot.hi)).toBeGreaterThanOrEqual(1);
  });

  it('A2. low-set eyes end on skull row 9, no floating brow on a relaxed face, five distinct styles', () => {
    for (const eye of PLAYER_EYE_STYLE_IDS) {
      const bm = SD_EYE_BITMAPS[eye];
      expect(bm.top).toBeGreaterThanOrEqual(6);
      expect(bm.top + bm.rows.length - 1).toBe(9);
      expect(SD_HEAD_H - 1 - 9).toBeGreaterThanOrEqual(4);
      expect(bm.rows.join('')).toMatch(/C/);
      expect(bm.rows.join('')).toMatch(/P/);
      expect(bm.rows.join('')).toMatch(/[Ww]/);
      // the catchlight sits on the top-left of the pupil, never in the lid row
      expect(bm.rows[0]).not.toMatch(/C/);
      expect(bm.rows[1].indexOf('C')).toBeLessThan(bm.rows[1].lastIndexOf('P'));
      // a brow is authored on the single row right above the lid
      expect(bm.brow.every(([dy]) => dy === -1)).toBe(true);
      expect(bm.browAlways === true).toBe(eye === 'sharp');
    }
    for (const eye of PLAYER_EYE_STYLE_IDS) {
      const spec = specFor(makePlayerAppearance('M', 2, 'bald', 'dark_brown', eye));
      for (const pose of [FRONT_POSE, SD_ACTION_POSES.idle[0]]) {
        const relaxed = countColor(renderSdCharacterFrame(spec, withMood(pose, 'confident')).grid, BROW_PROBE);
        const focused = countColor(renderSdCharacterFrame(spec, withMood(pose, 'determined')).grid, BROW_PROBE);
        const shouting = countColor(renderSdCharacterFrame(spec, withMood(pose, 'shout')).grid, BROW_PROBE);
        if (eye === 'sharp') expect(relaxed).toBeGreaterThan(0);
        else expect(relaxed, `${eye} relaxed face has no brow`).toBe(0);
        expect(focused).toBeGreaterThan(0);
        expect(shouting).toBeGreaterThan(0);
      }
    }
    for (const mood of ['confident', 'determined', 'shout', 'joy'] as const) {
      for (const pose of [FRONT_POSE, SD_ACTION_POSES.idle[0]]) {
        const hashes = new Set(
          PLAYER_EYE_STYLE_IDS.map((eye) =>
            hashPixelGrid(
              renderSdCharacterFrame(
                specFor(makePlayerAppearance('M', 2, 'short_neat', 'dark_brown', eye)),
                withMood(pose, mood),
              ).grid,
            ),
          ),
        );
        expect(hashes.size, `5 eye styles stay distinct on ${mood}`).toBe(5);
      }
    }
  });

  it('A3. 14 hairstyles, 6 skins, 4 beards and 4 moods are all unique in front and three-quarter view', () => {
    expect(PLAYER_HAIR_STYLE_IDS.length).toBe(14);
    for (const pose of [FRONT_POSE, SD_ACTION_POSES.idle[0]]) {
      const hairHashes = new Set(
        PLAYER_HAIR_STYLE_IDS.map((hair) =>
          hashPixelGrid(renderSdCharacterFrame(specFor(makePlayerAppearance('M', 3, hair, 'dark_brown', 'normal')), pose).grid),
        ),
      );
      expect(hairHashes.size).toBe(14);
      const skinHashes = new Set(
        ([1, 2, 3, 4, 5, 6] as PlayerSkinTone[]).map((skin) =>
          hashPixelGrid(renderSdCharacterFrame(specFor(makePlayerAppearance('M', skin, 'short_neat', 'black', 'normal')), pose).grid),
        ),
      );
      expect(skinHashes.size).toBe(6);
      const beardHashes = new Set(
        (['none', 'stubble', 'goatee', 'full_beard'] as SdBeardStyle[]).map((beard) =>
          hashPixelGrid(
            renderSdCharacterFrame(specFor(makePlayerAppearance('M', 3, 'short_neat', 'black', 'normal'), beard), pose).grid,
          ),
        ),
      );
      expect(beardHashes.size).toBe(4);
      const moodHashes = new Set(
        (['confident', 'determined', 'shout', 'joy'] as SdFaceMood[]).map((mood) =>
          hashPixelGrid(
            renderSdCharacterFrame(
              specFor(makePlayerAppearance('M', 3, 'short_neat', 'black', 'normal')),
              withMood(pose, mood),
            ).grid,
          ),
        ),
      );
      expect(moodHashes.size).toBe(4);
    }
    // clustered hair: every haired style uses at least three tones of its ramp (gloss / base / shade or gap)
    for (const hair of PLAYER_HAIR_STYLE_IDS) {
      if (hair === 'bald') continue;
      const spec = specFor(makePlayerAppearance('M', 1, hair, 'ginger', 'normal'));
      const grid = renderSdCharacterFrame(spec, SD_ACTION_POSES.idle[0]).grid;
      // a buzz cut is shaved stubble on the scalp, so it is painted with the stubble ramp
      const ramp = hair === 'buzz' ? spec.palette.stubble : spec.palette.hair;
      const tones = [ramp.hi, ramp.base, ramp.sh, ramp.deep].filter((hex) => countColor(grid, hex) > 0);
      expect(tones.length, `${hair} hair tones`).toBeGreaterThanOrEqual(3);
    }
  });

  it('A4. warm 4-step skin ramps (no chalky white) and compact mouths without a teeth bar', () => {
    for (const skin of [1, 2, 3, 4, 5, 6] as PlayerSkinTone[]) {
      const ramp = PITCH_SKIN_RAMPS[skin];
      for (const hex of [ramp.hi, ramp.base, ramp.sh, ramp.deep]) {
        const v = Number.parseInt(hex.slice(1), 16);
        const r = (v >> 16) & 255;
        const g = (v >> 8) & 255;
        const b = v & 255;
        // warm: red > green > blue on every step
        expect(r).toBeGreaterThan(g);
        expect(g).toBeGreaterThan(b);
      }
      expect(new Set([ramp.hi, ramp.base, ramp.sh, ramp.deep]).size).toBe(4);
    }
    const spec = specFor(makePlayerAppearance('L', 3, 'short_neat', 'dark_brown', 'normal'), 'full_beard', true);
    const teeth = spec.palette.teeth ?? '#f6e2cc';
    for (const pose of [FRONT_POSE, SD_ACTION_POSES.gk_ready[0]]) {
      const shout = renderSdCharacterFrame(spec, withMood(pose, 'shout')).grid;
      expect(countColor(shout, teeth)).toBe(1);
      expect(countColor(shout, spec.palette.mouthInside ?? '')).toBeGreaterThanOrEqual(2);
      expect(countColor(shout, spec.palette.mouthInside ?? '')).toBeLessThanOrEqual(3);
      const joy = renderSdCharacterFrame(spec, withMood(pose, 'joy')).grid;
      expect(countColor(joy, teeth)).toBe(2);
      const calm = renderSdCharacterFrame(spec, withMood(pose, 'confident')).grid;
      expect(countColor(calm, teeth)).toBe(0);
      expect(countColor(calm, spec.palette.mouthInside ?? '')).toBe(0);
    }
  });

  it('A5. structure lines: a deep shirt hem over the shorts and a deep shorts hem on the thigh', () => {
    const spec = specFor(makePlayerAppearance('M', 2, 'short_neat', 'dark_brown', 'normal'));
    for (const pose of [FRONT_POSE, SD_ACTION_POSES.idle[0]]) {
      const grid = renderSdCharacterFrame(spec, pose).grid;
      let hemOverShorts = 0;
      let shortsHemOverLeg = 0;
      for (let y = 0; y < grid.h - 1; y += 1) {
        for (let x = 0; x < grid.w; x += 1) {
          const here = grid.get(x, y);
          const below = grid.get(x, y + 1);
          if (here === spec.palette.shirt.deep && below !== null && Object.values(spec.palette.shorts).includes(below)) {
            hemOverShorts += 1;
          }
          if (here === spec.palette.shorts.deep && below !== null && Object.values(spec.palette.skin).includes(below)) {
            shortsHemOverLeg += 1;
          }
        }
      }
      expect(hemOverShorts).toBeGreaterThanOrEqual(4);
      expect(shortsHemOverLeg).toBeGreaterThanOrEqual(2);
    }
  });

  it('A6. 20 actions x 146 frames stay 1-connected, grounded on footY 47 and ordered L < M < S', () => {
    expect(PITCH_SPRITE_ACTIONS.length).toBe(20);
    expect(PITCH_SPRITE_FRAME_COUNT).toBe(146);
    const hairByTier: Record<PlayerHeightTier, (typeof PLAYER_HAIR_STYLE_IDS)[number]> = {
      S: 'spiky',
      M: 'long_flow',
      L: 'afro',
    };
    for (const tier of ['S', 'M', 'L'] as const) {
      for (let f = 0; f < PITCH_SPRITE_FRAME_COUNT; f += 1) {
        const info = bakePitchPlayerFrameInfo({
          frameIndex: f,
          appearance: makePlayerAppearance(tier, 4, hairByTier[tier], 'black', 'wide'),
          kitPrimary: '#1d4ed8',
          kitSecondary: '#ffffff',
          isGk: false,
          playerId: `v1237-${tier}`,
        });
        expect(countSpriteComponents(info.grid), `frame ${f} / ${tier}`).toBe(1);
        const b = spriteBounds(info.grid);
        expect(b.minY).toBeGreaterThanOrEqual(0);
        expect(b.maxY).toBeLessThan(SD_SPRITE_CELL);
      }
    }
    const tops: Record<PlayerHeightTier, number> = { S: 0, M: 0, L: 0 };
    for (const action of ['idle', 'gk_ready', 'jockey_defend', 'call_for_ball'] as const) {
      const frameIndex = PITCH_SPRITE_ACTION_SPECS[action].frames[0].frameIndex;
      for (const tier of ['S', 'M', 'L'] as const) {
        const info = bakePitchPlayerFrameInfo({
          frameIndex,
          appearance: makePlayerAppearance(tier, 2, 'short_neat', 'dark_brown', 'normal'),
          kitPrimary: '#1d4ed8',
          kitSecondary: '#ffffff',
          isGk: false,
          playerId: 'v1237-ruler',
        });
        const b = spriteBounds(info.grid);
        expect(b.maxY, `${action}/${tier} stands on footY`).toBe(SD_SPRITE_FOOT_Y + 1);
        tops[tier] = b.minY;
        // the outline is the single shared outline tone
        expect(countColor(info.grid, SD_SPRITE_OUTLINE)).toBeGreaterThan(60);
      }
      expect(tops.L).toBeLessThan(tops.M);
      expect(tops.M).toBeLessThan(tops.S);
    }
  });
});
