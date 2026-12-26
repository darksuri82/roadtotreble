import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import { describe, expect, it } from 'vitest';
import { FORMATIONS } from '../data/formations';
import {
  CAMERA_SHAKE_DECAY_RATE,
  CAMERA_SHAKE_MAX_OFFSET_PX,
  createPitchCameraState,
  stepPitchCamera,
  triggerMicroCameraShake,
} from '../engine/pitchCameraEngine';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import {
  bakePitchPlayerFrameInfo,
  buildSdPaintPalette,
  hashPixelGrid,
  PITCH_FX_2X_CRITICAL_KINDS,
  PITCH_FX_VISUAL_REGISTRY,
  PITCH_LOCOMOTION_PHASE_SCALE,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_FRAME_COUNT,
  PITCH_SPRITE_MAX_HZ_2X,
  PITCH_SPRITE_MAX_HZ_FAST,
  PITCH_SPRITE_MAX_HZ_NORMAL,
  PITCH_SPRITE_STRIP_H,
  PITCH_SPRITE_ART_CELL,
  PITCH_SPRITE_STRIP_W,
  PitchFxPool,
  resolvePitchKitPalette,
  resolveShotImpactFxBurst,
} from '../engine/pitchPixelSprites';
import {
  THROW_IN_RELEASE_FRAME,
  THROW_IN_STRIP_FRAMES,
  THROW_IN_STRIP_SEC,
  resolveThrowInHandHold,
} from '../engine/pitchRestartEngine';
import {
  renderSdCharacterFrame,
  resolveActionFaceMood,
  SD_ACTION_POSES,
  SD_HEAD_H,
  SD_HEAD_W,
  SD_SPRITE_CELL,
  SD_SPRITE_FOOT_Y,
  SD_SPRITE_OUTLINE,
  SD_TIER_METRICS,
  type SdBeardStyle,
  type SdFaceMood,
} from '../engine/pitchSdSpriteRig';
import { createPitchSimState, FIXED_DT, stepPitchSim } from '../engine/pitchSimEngine';
import { PITCH_SPRITE_ACTIONS } from '../engine/pitchSimTypes';
import { getPlayerAppearanceVisualTokens } from '../engine/playerAppearanceEngine';
import type {
  PlayerEyeStyleId,
  PlayerHairColorId,
  PlayerHairStyleId,
  PlayerHeightTier,
  PlayerSkinTone,
} from '../types/appearance';

function countConnectedComponents(grid: { w: number; h: number; get: (x: number, y: number) => string | null }): number {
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
        for (const [nx, ny] of [
          [cx - 1, cy],
          [cx + 1, cy],
          [cx, cy - 1],
          [cx, cy + 1],
        ]) {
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

function getBounds(grid: { w: number; h: number; get: (x: number, y: number) => string | null }) {
  let minY = grid.h;
  let maxY = -1;
  let minX = grid.w;
  let maxX = -1;
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      if (!grid.get(x, y)) continue;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
  }
  return { minX, maxX, minY, maxY };
}

describe('v12.36.0 — 16-bit JRPG SD craft, 186-frame (v12.38.0) ultra-smooth motion, and key-moment VFX', () => {
  it('1. locks 25 actions into 186 total frames (11904x128 strip) with 1-connected pixel integrity across S/M/L', { timeout: 30_000 }, () => {
    // v12.38.0: 20x19 head (was 18x15), 186 frames on a 64px cell (was 146 on 52px)
    expect(SD_HEAD_W).toBe(20);
    expect(SD_HEAD_H).toBe(20); // v12.73: one more jaw row (19 -> 20)
    expect(PITCH_SPRITE_FRAME_COUNT).toBe(3126); // v13.0: 16-frame gaits and the new bodies; v12.85 +18 small gestures (130f); v12.85 +52 motion-library bodies (406f); v12.76 +12 duel / escape bodies (92f); v12.59 +12 ball-mastery actions (90f); v12.58 +diving catch (10f) / block lunge (8f); v12.57 +bicycle kick (10f) / knee slide (8f); v12.47: 590 -> 676 (12 foul / keeper distribution / set-piece actions); v12.48: -> 692 (shirt pull / shove); v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions (34f)
    expect(PITCH_SPRITE_STRIP_W).toBe(PITCH_SPRITE_FRAME_COUNT * PITCH_SPRITE_ART_CELL);
    expect(PITCH_SPRITE_STRIP_W).toBe(300096); // v15.0: 3126 frames x 96 (art px); v13.0: 3126 frames x 64; v12.85+: 1612 frames x 64 (the small gestures); v12.85: 1482 frames x 64; v12.76: 1076 frames x 64; v12.59: 984 frames x 64; v12.58: 894 frames x 64; v12.57: 876 frames x 64; v12.48: 692 frames x 64; v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions (858f)
    expect(PITCH_SPRITE_STRIP_H).toBe(192);

    let eightCount = 0;
    let sixCount = 0;
    let tenCount = 0;
    for (const action of PITCH_SPRITE_ACTIONS) {
      const len = SD_ACTION_POSES[action].length;
      expect([6, 8, 10, 12, 16, 20], action).toContain(len); // v13.0 + 12-frame bodies, 16-frame gaits
      if (len === 8) eightCount += 1;
      else if (len === 10) tenCount += 1;
      else if (len === 6) sixCount += 1;
    }
    // v12.38.0: +5 dedicated 8f skill bodies (13 -> 18 eight-frame actions)
    // v12.44: + knock_on_sprint, dribble_sprint, chase_sprint; v12.45: the 6f one-shots gained key
    // in-betweens (8f) and the 35-action motion library is 8f apart from gk_mid_catch (6f)
    // v12.47: + the three fouls, gk_hold_scan, the overarm throw, the side volley, the long throw (8f)
    expect(eightCount).toBe(171); // v13.0 +33 new bodies, -18 gaits (now 16f); v12.85 +11 eight-frame gestures; v12.85 +43 eight-frame motion-library bodies; v12.76 +8 eight-frame duel / escape actions; v12.59 +7 eight-frame ball-mastery actions; v12.58 +block_lunge; v12.57 +celebrate_knee_slide; v12.48 +2 eight-frame foul kinds; v12.54 +jostle_sprint; v12.54 PART 4 +8 eight-frame keeper actions; v12.56 +foul_get_up, side_shuffle_hop
    // v12.45: the 6f left are call_for_ball, pass_kick, duel_clash, throw_in and gk_mid_catch
    // v12.47: + gk_drop_to_feet, the screen block, the flick-on, the wall jump and the double signal
    expect(sixCount).toBe(44); // v12.85 +7 six-frame gestures (the roar, the swipe, the clap run, the four team-mate gestures); v12.85 +7 six-frame motion-library bodies (wedge, swerve, toe poke, first-time side, lay-off, cut-back pull, reflex block); v12.76 +3 six-frame (stumble skid, shoulder bump, burst); v12.59 +4 six-frame ball-mastery actions (magnet touch, tackle hurdle, low burst cut, outside hook); v12.54 +6 team-play actions (chest lay-off, scoop, outside boot, no-look, faked-shot cut-back, give-and-go spin); v12.54 PART 4 +4 six-frame keeper actions (split step, sole bait, holding ground, wave); v12.56 +3 six-frame agile reactions (side stretch, quick hop, side trap)
    // v12.45: gk_dive, stop_and_go_burst, skill_berbatov_turn and shot_scissors_volley run 10 frames
    expect(tenCount).toBe(49); // v13.0 +40 new bodies, -1 (stop_and_go_burst, now 20f); v12.85 + gk_fingertip_post, shot_stretch_slide_finish; v12.76 + escape_chip_over_tackle; v12.59 + escape_spin_turn; v12.57 + shot_bicycle_kick; v12.58 + gk_dive_catch

    for (const tier of ['S', 'M', 'L'] as const) {
      const hair: PlayerHairStyleId = tier === 'L' ? 'afro' : 'short_neat';
      for (let f = 0; f < PITCH_SPRITE_FRAME_COUNT; f += 1) {
        const info = bakePitchPlayerFrameInfo({
          frameIndex: f,
          appearance: {
            height: tier,
            skin: 2,
            hairStyle: hair,
            hairColor: 'dark_brown',
            eyeStyle: 'normal',
          },
          kitPrimary: '#dc2626',
          kitSecondary: '#1e293b',
          isGk: false,
          playerId: `integrity-${tier}`,
        });
        expect(countConnectedComponents(info.grid)).toBe(1);
        const b = getBounds(info.grid);
        expect(b.minY).toBeGreaterThanOrEqual(0);
        expect(b.maxY).toBeLessThan(SD_SPRITE_CELL);
      }
    }
  });

  it('2. enforces 1.95-2.05 SD height progression (L < M < S headroom) and flat grounded soles', () => {
    const heights: Record<PlayerHeightTier, number> = { S: 0, M: 0, L: 0 };
    const idleIdx = PITCH_SPRITE_ACTION_SPECS.idle.frames[0].frameIndex;
    for (const tier of ['S', 'M', 'L'] as const) {
      const info = bakePitchPlayerFrameInfo({
        frameIndex: idleIdx,
        appearance: { height: tier, skin: 2, hairStyle: 'short_neat', hairColor: 'black', eyeStyle: 'normal' },
        kitPrimary: '#2563eb',
        kitSecondary: '#ffffff',
        isGk: false,
        playerId: 'tier-ruler',
      });
      const b = getBounds(info.grid);
      expect(b.maxY).toBe(SD_SPRITE_FOOT_Y + 1);
      heights[tier] = b.minY;
    }
    expect(heights.L).toBeLessThan(heights.M);
    expect(heights.M).toBeLessThan(heights.S);

    const headerPeak = PITCH_SPRITE_ACTION_SPECS.header_jump.frames[3].frameIndex;
    const peakMinY: Record<PlayerHeightTier, number> = { S: 0, M: 0, L: 0 };
    for (const tier of ['S', 'M', 'L'] as const) {
      const info = bakePitchPlayerFrameInfo({
        frameIndex: headerPeak,
        appearance: { height: tier, skin: 4, hairStyle: 'afro', hairColor: 'black', eyeStyle: 'sharp' },
        kitPrimary: '#2563eb',
        kitSecondary: '#ffffff',
        isGk: false,
        playerId: 'jump-ruler',
      });
      const b = getBounds(info.grid);
      expect(b.minY).toBeGreaterThanOrEqual(0);
      peakMinY[tier] = b.minY;
    }
    expect(peakMinY.L).toBeLessThan(peakMinY.M);
    expect(peakMinY.M).toBeLessThan(peakMinY.S);
  });

  it('3. preserves 100% real-player DB variety across 6 skins, 5 eyes, 14 distinct hairstyles (no spiky cloning), 8 hair colors, and 4 beards', () => {
    const frontIdle = PITCH_SPRITE_ACTION_SPECS.celebrate.frames[5].frameIndex;
    const hairs: PlayerHairStyleId[] = [
      'bald', 'buzz', 'fade_top', 'two_block', 'short_neat', 'parted', 'swept_back',
      'spiky', 'curly', 'afro', 'braids', 'dreads', 'long_flow', 'ponytail',
    ];
    const hairHashes = new Set<number>();
    for (const h of hairs) {
      const g = bakePitchPlayerFrameInfo({
        frameIndex: frontIdle,
        appearance: { height: 'M', skin: 2, hairStyle: h, hairColor: 'dark_brown', eyeStyle: 'normal' },
        kitPrimary: '#dc2626',
        kitSecondary: '#111827',
        isGk: false,
        beardStyle: 'none',
        playerId: 'hair-variety',
      }).grid;
      hairHashes.add(hashPixelGrid(g));
    }
    expect(hairHashes.size).toBe(14);

    // Non-spiky short/flat/bald cuts must never clone the spiky crown top height
    const topY = (hairStyle: PlayerHairStyleId) =>
      getBounds(
        bakePitchPlayerFrameInfo({
          frameIndex: frontIdle,
          appearance: { height: 'M', skin: 2, hairStyle, hairColor: 'dark_brown', eyeStyle: 'normal' },
          kitPrimary: '#dc2626',
          kitSecondary: '#111827',
          isGk: false,
          beardStyle: 'none',
          playerId: 'no-spiky-clone',
        }).grid,
      ).minY;
    const spikyTop = topY('spiky');
    for (const flatCut of ['bald', 'buzz', 'short_neat'] as const) {
      expect(topY(flatCut)).toBeGreaterThan(spikyTop);
    }

    const skinHashes = new Set(
      ([1, 2, 3, 4, 5, 6] as PlayerSkinTone[]).map((skin) =>
        hashPixelGrid(
          bakePitchPlayerFrameInfo({
            frameIndex: frontIdle,
            appearance: { height: 'M', skin, hairStyle: 'short_neat', hairColor: 'black', eyeStyle: 'normal' },
            kitPrimary: '#dc2626',
            kitSecondary: '#111827',
            isGk: false,
            playerId: 'skin-variety',
          }).grid,
        ),
      ),
    );
    expect(skinHashes.size).toBe(6);

    const eyeHashes = new Set(
      (['normal', 'wide', 'gentle', 'sharp', 'narrow'] as PlayerEyeStyleId[]).map((eyeStyle) =>
        hashPixelGrid(
          bakePitchPlayerFrameInfo({
            frameIndex: frontIdle,
            appearance: { height: 'M', skin: 2, hairStyle: 'swept_back', hairColor: 'black', eyeStyle },
            kitPrimary: '#dc2626',
            kitSecondary: '#111827',
            isGk: false,
            playerId: 'eye-variety',
          }).grid,
        ),
      ),
    );
    expect(eyeHashes.size).toBe(5);

    const hairColorHashes = new Set(
      ([
        'black', 'dark_brown', 'light_brown', 'blonde', 'platinum', 'ginger', 'gray', 'dyed_highlight',
      ] as PlayerHairColorId[]).map((hairColor) =>
        hashPixelGrid(
          bakePitchPlayerFrameInfo({
            frameIndex: frontIdle,
            appearance: { height: 'M', skin: 2, hairStyle: 'spiky', hairColor, eyeStyle: 'normal' },
            kitPrimary: '#dc2626',
            kitSecondary: '#111827',
            isGk: false,
            playerId: 'hair-color-variety',
          }).grid,
        ),
      ),
    );
    expect(hairColorHashes.size).toBe(8);

    const beardHashes = new Set(
      (['none', 'stubble', 'goatee', 'full_beard'] as SdBeardStyle[]).map((beardStyle) =>
        hashPixelGrid(
          bakePitchPlayerFrameInfo({
            frameIndex: frontIdle,
            appearance: { height: 'M', skin: 3, hairStyle: 'fade_top', hairColor: 'dark_brown', eyeStyle: 'normal' },
            kitPrimary: '#dc2626',
            kitSecondary: '#111827',
            isGk: false,
            beardStyle,
            playerId: 'beard-variety',
          }).grid,
        ),
      ),
    );
    expect(beardHashes.size).toBe(4);
  });

  it('4. renders 4 distinct action-linked expressions across front/q/side with warm sculpted nose/mouth (zero black outlines) and clean beard framing', () => {
    const appearance = {
      height: 'M' as const,
      skin: 2 as const,
      hairStyle: 'parted' as const,
      hairColor: 'dark_brown' as const,
      eyeStyle: 'normal' as const,
    };
    const tokens = getPlayerAppearanceVisualTokens(appearance);
    const pal = buildSdPaintPalette(
      tokens,
      resolvePitchKitPalette('#dc2626', '#1e293b', false, 'expr-check'),
    );
    const specBase = {
      metrics: SD_TIER_METRICS.M,
      hairStyle: appearance.hairStyle,
      eyeStyle: appearance.eyeStyle,
      palette: pal,
      faceShape: 'athletic' as const,
    };
    const moods: SdFaceMood[] = ['confident', 'determined', 'shout', 'joy'];

    for (const yaw of [90, 45, 0]) {
      const hashes = new Set(
        moods.map((faceMood) =>
          hashPixelGrid(
            renderSdCharacterFrame(
              { ...specBase, beardStyle: 'none' },
              {
                yaw,
                headYaw: yaw,
                pitch: 4,
                faceMood,
                legR: { hip: 5, knee: 10, ab: 6 },
                legL: { hip: -5, knee: 12, ab: 6 },
                armR: { sh: 4, el: 16, ab: 12 },
                armL: { sh: -2, el: 14, ab: 12 },
              },
            ).grid,
          ),
        ),
      );
      expect(hashes.size).toBe(4);
    }

    // Center facial interior on clean-shaven front view must contain ZERO outline-black (SD_SPRITE_OUTLINE) mouth/nose lines
    const frontInfo = renderSdCharacterFrame(
      { ...specBase, beardStyle: 'none' },
      {
        yaw: 90,
        headYaw: 90,
        pitch: 0,
        faceMood: 'confident',
        legR: { hip: 5, knee: 10, ab: 6 },
        legL: { hip: -5, knee: 12, ab: 6 },
        armR: { sh: 4, el: 16, ab: 12 },
        armL: { sh: -2, el: 14, ab: 12 },
      },
    );
    const hcX = Math.round(frontInfo.anchors.headCenter.x);
    const hcY = Math.round(frontInfo.anchors.headCenter.y);
    for (let dy = 0; dy <= 5; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const px = frontInfo.grid.get(hcX + dx, hcY + dy);
        expect(px).not.toBe(SD_SPRITE_OUTLINE);
      }
    }

    // Beard must preserve distinct bright open teeth on shout & joy rather than swallowing the mouth
    const shoutBeard = renderSdCharacterFrame(
      { ...specBase, beardStyle: 'full_beard' },
      {
        yaw: 90,
        headYaw: 90,
        pitch: 4,
        faceMood: 'shout',
        legR: { hip: 5, knee: 10, ab: 6 },
        legL: { hip: -5, knee: 12, ab: 6 },
        armR: { sh: 4, el: 16, ab: 12 },
        armL: { sh: -2, el: 14, ab: 12 },
      },
    ).grid;
    const detBeard = renderSdCharacterFrame(
      { ...specBase, beardStyle: 'full_beard' },
      {
        yaw: 90,
        headYaw: 90,
        pitch: 4,
        faceMood: 'determined',
        legR: { hip: 5, knee: 10, ab: 6 },
        legL: { hip: -5, knee: 12, ab: 6 },
        armR: { sh: 4, el: 16, ab: 12 },
        armL: { sh: -2, el: 14, ab: 12 },
      },
    ).grid;
    expect(hashPixelGrid(shoutBeard)).not.toBe(hashPixelGrid(detBeard));
    expect(resolveActionFaceMood('celebrate', 0)).toBe('joy');
    expect(resolveActionFaceMood('power_kick', 3)).toBe('shout');
  });

  it('5. calibrates 2x 32Hz smooth playback, grounded 6f throw-in release at frame 3, and shield_scan steady headView', () => {
    // v12.38.0: 1x 40 / 2x 32 / 4x 16Hz ceilings (were 28 / 28 / 12), 1:1 phase at 1x and 2x
    expect(PITCH_SPRITE_MAX_HZ_NORMAL).toBe(60); // v13.0: 42 -> 60; v12.45: 40 -> 42
    expect(PITCH_SPRITE_MAX_HZ_2X).toBe(60); // v13.0: 36 -> 60; v12.45: 32 -> 36
    expect(PITCH_SPRITE_MAX_HZ_FAST).toBe(16);
    expect(PITCH_LOCOMOTION_PHASE_SCALE[1]).toBe(1);
    expect(PITCH_LOCOMOTION_PHASE_SCALE[2]).toBe(1);
    expect(PITCH_LOCOMOTION_PHASE_SCALE[4]).toBe(0.45);

    expect(THROW_IN_STRIP_FRAMES).toBe(6);
    expect(THROW_IN_RELEASE_FRAME).toBe(3);
    expect(THROW_IN_STRIP_SEC).toBe(0.56);
    expect(resolveThrowInHandHold(2).z).toBeGreaterThanOrEqual(resolveThrowInHandHold(1).z);

    for (const f of PITCH_SPRITE_ACTION_SPECS.throw_in.frames) {
      const info = bakePitchPlayerFrameInfo({
        frameIndex: f.frameIndex,
        appearance: { height: 'M', skin: 2, hairStyle: 'short_neat', hairColor: 'black', eyeStyle: 'normal' },
        kitPrimary: '#dc2626',
        kitSecondary: '#111827',
        isGk: false,
      });
      expect(getBounds(info.grid).maxY).toBe(SD_SPRITE_FOOT_Y + 1);
    }

    const headViews = new Set(PITCH_SPRITE_ACTION_SPECS.shield_scan.frames.map((f) => f.headView));
    expect(headViews.size).toBe(1);
  });

  it('6. registers all 6 key-moment VFX kinds, 2x critical whitelist, and damped 2-4px micro shake', () => {
    const newKinds = [
      'save_starburst',
      'speed_lines',
      'air_ring',
      'goal_confetti',
      'impact_flash',
      'woodwork_spark',
    ] as const;
    for (const kind of newKinds) {
      expect(PITCH_FX_VISUAL_REGISTRY[kind]).toBeDefined();
      expect(PITCH_FX_2X_CRITICAL_KINDS.has(kind)).toBe(true);
    }

    const volleyBurst = resolveShotImpactFxBurst('first_time_volley', true).map((b) => b.kind);
    expect(volleyBurst).toContain('impact_flash');
    expect(volleyBurst).toContain('air_ring');

    const headerBurst = resolveShotImpactFxBurst('power_header', true).map((b) => b.kind);
    expect(headerBurst).toContain('impact_flash');
    expect(headerBurst).toContain('air_ring');

    const pool = new PitchFxPool(32);
    expect(pool.spawn({ kind: 'goal_confetti', x: 0.9, y: 0.5, speedMult: 4 })).toBe(0);
    expect(pool.spawn({ kind: 'goal_confetti', x: 0.9, y: 0.5, speedMult: 1 })).toBe(10);

    expect(CAMERA_SHAKE_DECAY_RATE).toBe(4.2);
    expect(CAMERA_SHAKE_MAX_OFFSET_PX).toBe(7); // v15.0: 4 before

    const cam4x = createPitchCameraState(0.5, 0.5, 4);
    triggerMicroCameraShake(cam4x, 'goal', 4);
    expect(cam4x.trauma).toBe(0);

    const cam1x = createPitchCameraState(0.5, 0.5, 1);
    triggerMicroCameraShake(cam1x, 'goal', 1);
    let peakOffset = 0;
    for (let s = 0; s < 16; s += 1) {
      stepPitchCamera(cam1x, {
        targetX: 0.5,
        targetY: 0.5,
        velX: 0,
        velY: 0,
        frameDelta: 0.016,
        viewW: 1280,
        viewH: 624,
        speedMult: 1,
      });
      peakOffset = Math.max(peakOffset, Math.hypot(cam1x.shakeOffsetX, cam1x.shakeOffsetY));
    }
    expect(peakOffset).toBeGreaterThanOrEqual(2.0);
    expect(peakOffset).toBeLessThanOrEqual(CAMERA_SHAKE_MAX_OFFSET_PX + 0.01);
    expect(cam1x.trauma).toBe(0);
  });

  it('7. keeps stepPitchSim deterministic across fixed timesteps and keeps PitchMatch2D/LiveMatchBroadcast free of backdrop-blur or zoom:', () => {
    const makeSquad = (offset: number) => {
      const used = new Set<string>();
      return FORMATIONS['4-3-3'].slots.map((slot, idx) => {
        const pick =
          ALL_PLAYERS.slice(offset * 20).find((p) => !used.has(p.id) && p.position === slot.position) ??
          ALL_PLAYERS[(idx + offset * 11) % ALL_PLAYERS.length];
        used.add(pick.id);
        return pick;
      });
    };
    const homeSquad = makeSquad(0);
    const awaySquad = makeSquad(2);
    const makeConfig = () => ({
      seed: 'v1236-determinism-seed',
      homeTeamId: 'home-club',
      awayTeamId: 'away-club',
      home: {
        formation: '4-3-3' as const,
        tactic: 'balanced' as const,
        starters: homeSquad,
        chemistry: calculateChemistry('4-3-3', homeSquad, 'balanced', null),
        managerTraitId: null,
        managerOvr: 84,
      },
      away: {
        formation: '4-3-3' as const,
        tactic: 'balanced' as const,
        starters: awaySquad,
        chemistry: calculateChemistry('4-3-3', awaySquad, 'balanced', null),
        managerTraitId: null,
        managerOvr: 82,
      },
      targetHomePossession: 50,
      homeShotsTarget: 10,
      awayShotsTarget: 9,
      homeXgTarget: 1.4,
      awayXgTarget: 1.1,
      events: [],
      half: 1 as const,
      startMinute: 1,
      endMinute: 45,
      homeGoalsSoFar: 0,
      awayGoalsSoFar: 0,
    });
    const a = createPitchSimState(makeConfig());
    const b = createPitchSimState(makeConfig());
    for (let i = 0; i < 180; i += 1) {
      stepPitchSim(a, FIXED_DT);
      stepPitchSim(b, FIXED_DT);
    }
    expect(a.ball.x).toBe(b.ball.x);
    expect(a.ball.y).toBe(b.ball.y);
    expect(a.simTime).toBe(b.simTime);

    expect(pitchMatch2dSrc).not.toContain('backdrop-blur');
    expect(pitchMatch2dSrc).not.toContain('zoom:');
    expect(liveMatchBroadcastSrc).not.toContain('backdrop-blur');
    expect(liveMatchBroadcastSrc).not.toContain('zoom:');
  });
});
