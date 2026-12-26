import clubhouseCampusSrc from '../components/clubhouse/ClubhouseCampusView.tsx?raw';
import clubhouseDrillSrc from '../components/clubhouse/ClubhouseDrillModal.tsx?raw';
import matchdayLockerSrc from '../components/clubhouse/MatchdayLockerTunnelView.tsx?raw';
import clubhouseSpritesSrc from '../engine/clubhouseCharacterSprites.ts?raw';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import { describe, expect, it } from 'vitest';
import { FORMATIONS } from '../data/formations';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import {
  PITCH_LOCOMOTION_PHASE_SCALE,
  PITCH_SKILL_BODY_ACTIONS,
  PITCH_SKILL_BODY_END_PROGRESS,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_CELL_H,
  PITCH_SPRITE_CELL_W,
  PITCH_SPRITE_CENTER_X,
  PITCH_SPRITE_ESSENTIAL_ACTIONS,
  PITCH_SPRITE_ON_DEMAND_ACTIONS,
  PITCH_SPRITE_FOOT_Y,
  PITCH_SPRITE_FRAME_COUNT,
  PITCH_SPRITE_MAX_HZ_2X,
  PITCH_SPRITE_MAX_HZ_FAST,
  PITCH_SPRITE_MAX_HZ_NORMAL,
  PITCH_SPRITE_STRIP_H,
  PITCH_SPRITE_ART_CELL,
  PITCH_SPRITE_STRIP_W,
  PitchRenderAssetCache,
  PitchSpriteSheetCache,
  bakeClubhousePlayerFrameGrid,
  bakePitchPlayerFrameGrid,
  bakePitchPlayerFrameInfo,
  computePixelGridBounds,
  drawBakedPitchSpriteFrame,
  hashPixelGrid,
  isSkillBodyAction,
  packPitchStripColor,
  resolvePitchSpriteMaxHz,
  resolveSkillBodyFrame,
} from '../engine/pitchPixelSprites';
import type { PitchSpriteBakeRequest, PitchSpriteStripCanvas } from '../engine/pitchPixelSprites';
import {
  SD_CLUBHOUSE_WALK_POSES,
  SD_EYE_BITMAPS,
  SD_HEAD_H,
  SD_HEAD_W,
  SD_SPRITE_CELL,
} from '../engine/pitchSdSpriteRig';
import { HERO_ART_SCALE, HERO_CELL } from '../engine/pitchHeroSpriteRig';
import { createPitchSimState } from '../engine/pitchSimEngine';
import {
  advanceLocomotionAnimPhase,
  PITCH_GAIT_IDLE_SETTLE_SPEED,
  PITCH_GAIT_PHASE_MIN_SPEED,
  PITCH_SPRITE_ACTIONS,
  PITCH_STRIDE_LENGTHS,
  PITCH_STRIDE_MAX_CYCLES_PER_SEC,
  SKILL_MOVE_IDS,
} from '../engine/pitchSimTypes';
import { SKILL_MOVE_CATALOG } from '../engine/pitchSkillBallPhysics';
import { makePlayerAppearance, PLAYER_HAIR_STYLE_IDS } from '../types/appearance';
import type { PlayerAppearance } from '../types/appearance';

/** Recording 2d context: keeps the ImageData words written into the strip so pixels can be checked. */
function recordingCanvasFactory() {
  type CanvasRecord = {
    width: number;
    height: number;
    puts: number;
    fills: number;
    pixels: Map<string, number>;
  };
  const created: CanvasRecord[] = [];
  const byCanvas = new Map<object, CanvasRecord>();
  const createCanvas = (w: number, h: number): PitchSpriteStripCanvas => {
    const rec: CanvasRecord = { width: w, height: h, puts: 0, fills: 0, pixels: new Map<string, number>() };
    created.push(rec);
    const ctx = {
      imageSmoothingEnabled: true,
      fillStyle: '#000',
      clearRect: () => undefined,
      fillRect: () => {
        rec.fills += 1;
      },
      drawImage: () => undefined,
      createImageData: (iw: number, ih: number) => ({
        width: iw,
        height: ih,
        data: new Uint8ClampedArray(iw * ih * 4),
      }),
      putImageData: (img: { width: number; height: number; data: Uint8ClampedArray }, dx: number, dy: number) => {
        rec.puts += 1;
        const words = new Uint32Array(img.data.buffer);
        for (let y = 0; y < img.height; y += 1) {
          for (let x = 0; x < img.width; x += 1) {
            const w32 = words[y * img.width + x];
            if (w32 !== 0) rec.pixels.set(`${dx + x},${dy + y}`, w32);
          }
        }
      },
    };
    const canvas: PitchSpriteStripCanvas = {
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
      getContext: () => ctx as unknown as CanvasRenderingContext2D,
    };
    byCanvas.set(canvas, rec);
    return canvas;
  };
  return { createCanvas, created, byCanvas };
}

function squadRequests(): PitchSpriteBakeRequest[] {
  return Array.from({ length: 22 }, (_, i) => ({
    playerId: `v1238-${i}`,
    kitPrimary: i < 11 ? '#c8102e' : '#1d4ed8',
    kitSecondary: '#ffffff',
    isGk: i % 11 === 0,
    appearance: makePlayerAppearance(
      (['S', 'M', 'L'] as const)[i % 3],
      ((i % 6) + 1) as 1 | 2 | 3 | 4 | 5 | 6,
      PLAYER_HAIR_STYLE_IDS[i % PLAYER_HAIR_STYLE_IDS.length],
      'black',
      'normal',
    ),
  }));
}

describe('v12.38.0 — unified 64px SD sprites, bold motions, no foot sliding, instant start', () => {
  it('1. ships a 64x64 SD cell (centre 32, foot line 58) with 20x19 heads and an 11904x128 strip', () => {
    expect(SD_SPRITE_CELL).toBe(64);
    expect(PITCH_SPRITE_CELL_W).toBe(64);
    expect(PITCH_SPRITE_CELL_H).toBe(64);
    expect(PITCH_SPRITE_CENTER_X).toBe(32);
    expect(PITCH_SPRITE_FOOT_Y).toBe(62); // v12.73: 58 -> 62 (longer legs)
    expect(SD_HEAD_W).toBe(20);
    expect(SD_HEAD_H).toBe(20); // v12.73: one more jaw row (19 -> 20)
    expect(PITCH_SPRITE_STRIP_W).toBe(PITCH_SPRITE_ART_CELL * PITCH_SPRITE_FRAME_COUNT);
    expect(PITCH_SPRITE_STRIP_W).toBe(300096); // v15.0: 3126 frames x 96 (art px); v13.0: 3126 frames x 64; v12.85+: 1612 frames x 64 (the small gestures); v12.85: 1482 frames x 64; v12.76: 1076 frames x 64; v12.59: 984 frames x 64; v12.58: 894 frames x 64; v12.57: 876 frames x 64; v12.48: 692 frames x 64; v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions (858f)
    expect(PITCH_SPRITE_STRIP_H).toBe(192);
  });

  it('2. 25 actions / 186 frames with 8 unique 8-frame skill bodies mapped 1:1 to the 8 skill moves', () => {
    expect(PITCH_SPRITE_ACTIONS).toHaveLength(337); // v13.0 +115 motions, +12 gaits; v12.85 +18 small gestures; v12.85 +52 motion-library bodies; v12.76 +12 duel / escape actions; v12.59 +12 ball-mastery actions; v12.58 +diving catch, block lunge; v12.57 +bicycle kick, knee slide; v12.47: +12 foul / keeper distribution / set-piece actions, v12.48 +2 foul kinds; v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions
    expect(PITCH_SPRITE_FRAME_COUNT).toBe(3126); // v13.0: 16-frame gaits and the new bodies; v12.85 +18 small gestures (130f); v12.85 +52 motion-library bodies (406f); v12.76 +12 duel / escape bodies (92f); v12.59 +12 ball-mastery actions (90f); v12.58 +diving catch (10f) / block lunge (8f); v12.57 +bicycle kick (10f) / knee slide (8f); v12.47: 590 -> 676 (12 foul / keeper distribution / set-piece actions); v12.48: -> 692 (shirt pull / shove); v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions (34f)
    let next = 0;
    for (const action of PITCH_SPRITE_ACTIONS) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      expect(spec.startFrame).toBe(next);
      next += spec.frameCount;
    }
    expect(next).toBe(3126); // v13.0: 16-frame gaits and the new bodies; v12.85 +18 small gestures (130f); v12.85 +52 motion-library bodies (406f); v12.76 +12 duel / escape bodies (92f); v12.59 +12 ball-mastery actions (90f); v12.58 +diving catch / block lunge (18f); v12.57 +bicycle kick / knee slide (18f); v12.47 +12 actions, v12.48 +2, v12.54 +jostle_sprint (8f) +6 team-play actions (6f) +12 keeper actions (88f); v12.56 +5 get-up / agile actions (34f)

    // v12.45: + 6 skill bodies (v-drag, Berbatov, McGeady, chop, scoop, fake shot); the Berbatov turn runs 10 frames
    expect(PITCH_SKILL_BODY_ACTIONS).toHaveLength(14);
    for (const action of PITCH_SKILL_BODY_ACTIONS) {
      expect(PITCH_SPRITE_ACTION_SPECS[action].frameCount).toBe(action === 'skill_berbatov_turn' ? 10 : 8);
      expect(isSkillBodyAction(action)).toBe(true);
    }
    expect(isSkillBodyAction('jog')).toBe(false);

    const poses = SKILL_MOVE_IDS.map((id) => SKILL_MOVE_CATALOG[id].spritePose);
    expect(new Set(poses).size).toBe(SKILL_MOVE_IDS.length);
    expect([...poses].sort()).toEqual([...PITCH_SKILL_BODY_ACTIONS].sort());

    // the 8 skill bodies are 8 different silhouettes, and every frame of a body differs from its neighbour
    const ap = makePlayerAppearance('M', 3, 'short_neat', 'dark_brown', 'normal');
    const bake = (frameIndex: number) =>
      hashPixelGrid(
        bakePitchPlayerFrameGrid({ frameIndex, appearance: ap, kitPrimary: '#c8102e', kitSecondary: '#fff', isGk: false, playerId: 'skill' }),
      );
    const peakHashes = new Set<number>();
    for (const action of PITCH_SKILL_BODY_ACTIONS) {
      const { startFrame: start, frameCount } = PITCH_SPRITE_ACTION_SPECS[action];
      const hashes = Array.from({ length: frameCount }, (_, f) => bake(start + f));
      for (let f = 1; f < frameCount; f += 1) expect(hashes[f]).not.toBe(hashes[f - 1]);
      peakHashes.add(hashes[4]);
    }
    expect(peakHashes.size).toBe(PITCH_SKILL_BODY_ACTIONS.length);
  });

  it('3. skill body frames follow the move progress 0..0.831 over 8 frames', () => {
    expect(PITCH_SKILL_BODY_END_PROGRESS).toBeCloseTo(0.831, 3);
    expect(resolveSkillBodyFrame(0)).toBe(0);
    expect(resolveSkillBodyFrame(PITCH_SKILL_BODY_END_PROGRESS)).toBe(7);
    expect(resolveSkillBodyFrame(1)).toBe(7);
    let prev = 0;
    for (let p = 0; p <= 1; p += 0.01) {
      const f = resolveSkillBodyFrame(p);
      expect(f).toBeGreaterThanOrEqual(prev);
      expect(f).toBeLessThanOrEqual(7);
      prev = f;
    }
  });

  it('4. zero foot sliding: 1x/2x keep a 1:1 gait phase, 4x uses 0.45, caps 40/32/16 Hz, gait hysteresis', () => {
    expect(PITCH_LOCOMOTION_PHASE_SCALE[1]).toBe(1);
    expect(PITCH_LOCOMOTION_PHASE_SCALE[2]).toBe(1);
    expect(PITCH_LOCOMOTION_PHASE_SCALE[4]).toBeCloseTo(0.45, 5);
    expect(PITCH_SPRITE_MAX_HZ_NORMAL).toBe(60); // v13.0: 42 -> 60; v12.45: 40 -> 42
    expect(PITCH_SPRITE_MAX_HZ_2X).toBe(60); // v13.0: 36 -> 60; v12.45: 32 -> 36
    expect(PITCH_SPRITE_MAX_HZ_FAST).toBe(16);
    expect(resolvePitchSpriteMaxHz(1)).toBe(60);
    expect(resolvePitchSpriteMaxHz(2)).toBe(60);
    expect(resolvePitchSpriteMaxHz(4)).toBe(16);

    // strides re-tuned to the measured 64px foot travel per gait cycle (M tier),
    // v12.42: x0.8 for the 1.25x larger 1500px turf, cadence cap 5.2 -> 6.5
    expect(PITCH_STRIDE_LENGTHS.jog).toBeCloseTo(0.0311, 4); // v12.75 re-measured on the wider jog swing
    expect(PITCH_STRIDE_LENGTHS.sprint).toBeCloseTo(0.0387, 4); // v12.75 re-measured on the wider sprint swing
    expect(PITCH_STRIDE_LENGTHS.dribble_run).toBeCloseTo(0.0268, 4);
    expect(PITCH_STRIDE_MAX_CYCLES_PER_SEC).toBeCloseTo(6.5, 4);

    // hysteresis: a drifting player below 0.6 m/s never paddles his feet (v12.50: real metres,
    // x-equivalent - 0.6 / 105 per second; was 0.010 = 1.05 m/s)
    expect(PITCH_GAIT_PHASE_MIN_SPEED).toBeCloseTo(0.6 / 105, 6);
    expect(PITCH_GAIT_IDLE_SETTLE_SPEED).toBeCloseTo(0.45 / 105, 6);
    expect(PITCH_GAIT_IDLE_SETTLE_SPEED).toBeLessThan(PITCH_GAIT_PHASE_MIN_SPEED);
    const dt = 1 / 60;
    expect(advanceLocomotionAnimPhase(0.3, 'jog', 0.005 * dt, dt)).toBe(0.3);
    const moved = advanceLocomotionAnimPhase(0.3, 'jog', 0.2 * dt, dt);
    expect(moved).toBeGreaterThan(0.3);
    // phase advances with distance: one stride of travel = one full cycle
    let phase = 0;
    const step = PITCH_STRIDE_LENGTHS.jog / 20;
    for (let i = 0; i < 20; i += 1) phase = advanceLocomotionAnimPhase(phase, 'jog', step, step / 0.15);
    expect(Math.abs(phase - Math.round(phase))).toBeLessThan(1e-6);
  });

  it('5. footballer faces: compact 3-column eyes with a brow on every style, beards hug the jaw', () => {
    for (const bitmap of Object.values(SD_EYE_BITMAPS)) {
      for (const row of bitmap.rows) expect(row.length).toBeLessThanOrEqual(3);
      expect(bitmap.brow.length).toBeGreaterThan(0);
    }

    const base = (beard: 'none' | 'stubble' | 'goatee' | 'full_beard'): PlayerAppearance =>
      makePlayerAppearance('M', 2, 'short_neat', 'black', 'normal', beard);
    const frame = PITCH_SPRITE_ACTION_SPECS.gk_ready.startFrame;
    const info = (beard: 'none' | 'stubble' | 'goatee' | 'full_beard') =>
      bakePitchPlayerFrameInfo({ frameIndex: frame, appearance: base(beard), kitPrimary: '#c8102e', kitSecondary: '#fff', isGk: false, playerId: 'beard' });
    const plain = info('none');
    const headBottom = plain.anchors.headCenter.y + SD_HEAD_H / 2 + 1;
    for (const beard of ['stubble', 'goatee', 'full_beard'] as const) {
      const g = info(beard).grid;
      let changed = 0;
      for (let y = 0; y < g.h; y += 1) {
        for (let x = 0; x < g.w; x += 1) {
          if (g.get(x, y) !== plain.grid.get(x, y)) {
            changed += 1;
            // nothing hangs under the chin: every beard pixel sits on the head
            expect(y).toBeLessThanOrEqual(headBottom);
          }
        }
      }
      expect(changed).toBeGreaterThan(4);
    }
  });

  it('6. instant start: lazy strips bake nothing up front, prewarm the standing frames, then stream in', { timeout: 60_000 }, () => {
    const factory = recordingCanvasFactory();
    const cache = new PitchSpriteSheetCache({ lazy: true, createCanvas: factory.createCanvas });
    expect(cache.isLazy).toBe(true);
    const reqs = squadRequests();
    const entry = cache.getOrBake(reqs[3]);
    expect(entry.isFrameBaked?.(0)).toBe(false);
    // v12.38.1: a lazy entry allocates no canvas until its first frame (one small canvas per action)
    expect(factory.created).toHaveLength(0);
    expect(entry.canvas).toBeNull();
    // v12.45: the motion-library actions are on-demand only, so the background queue holds the rest
    const onDemandFrames = PITCH_SPRITE_ON_DEMAND_ACTIONS.reduce((n, a) => n + PITCH_SPRITE_ACTION_SPECS[a].frameCount, 0);
    expect(cache.pendingFrameCount).toBe(PITCH_SPRITE_FRAME_COUNT - onDemandFrames);

    // budget 0: only the mandatory standing frame per player (+ the set stance for the two keepers)
    const baked = cache.prewarmEssentialSync(reqs, 0);
    expect(baked).toBe(22 + 2);
    expect(cache.size).toBe(22);
    expect(entry.isFrameBaked?.(PITCH_SPRITE_ACTION_SPECS.idle.startFrame)).toBe(true);
    const gk = cache.getOrBake(reqs[0]);
    expect(gk.isFrameBaked?.(PITCH_SPRITE_ACTION_SPECS.gk_ready.startFrame)).toBe(true);
    // 22 idle canvases + 2 keeper set-stance canvases, each only frameCount cells wide
    expect(factory.created).toHaveLength(24);
    expect(factory.created.every((c) => c.width <= 8 * PITCH_SPRITE_ART_CELL && c.height === 2 * PITCH_SPRITE_ART_CELL)).toBe(true);

    // on-demand: drawing a frame the baker has not reached bakes it first
    const lateFrame = PITCH_SPRITE_ACTION_SPECS.skill_sombrero.startFrame + 5;
    expect(entry.isFrameBaked?.(lateFrame)).toBe(false);
    const target = factory.createCanvas(320, 200).getContext('2d')!;
    expect(drawBakedPitchSpriteFrame(target, entry, lateFrame, 0, 100, 100, 1)).toBe(true);
    expect(entry.isFrameBaked?.(lateFrame)).toBe(true);

    cache.dispose();
    expect(cache.size).toBe(0);
    const targetRec = factory.created[24];
    expect(factory.created.filter((c) => c !== targetRec).every((c) => c.width === 0 && c.height === 0)).toBe(true);

    // background slices (budget 0 = one frame each) finish the essential cycles first, then everything
    const small = recordingCanvasFactory();
    const pair = new PitchSpriteSheetCache({ lazy: true, createCanvas: small.createCanvas });
    const keeper = pair.getOrBake(reqs[0]);
    const runner = pair.getOrBake(reqs[4]);
    const essentialOutfield = (['idle', 'jog', 'sprint'] as const).flatMap((a) =>
      Array.from({ length: PITCH_SPRITE_ACTION_SPECS[a].frameCount }, (_, i) => PITCH_SPRITE_ACTION_SPECS[a].startFrame + i),
    );
    for (let i = 0; i < essentialOutfield.length * 2; i += 1) pair.stepBackgroundBake(0);
    for (const f of essentialOutfield) expect(runner.isFrameBaked?.(f)).toBe(true);
    expect(runner.isFrameBaked?.(PITCH_SPRITE_ACTION_SPECS.header_jump.startFrame)).toBe(false);
    let guard = 0;
    while (pair.stepBackgroundBake(4) > 0 && guard < 5000) guard += 1;
    expect(pair.pendingFrameCount).toBe(0);
    expect(keeper.isFrameBaked?.(PITCH_SPRITE_ACTION_SPECS.gk_ready.startFrame + 1)).toBe(true);
    expect(PITCH_SPRITE_ESSENTIAL_ACTIONS).toEqual(['idle', 'jog', 'sprint', 'gk_ready', 'gk_sidestep_shuffle']);

    // ImageData flush: one putImageData per frame, no per-run fillRect, both facings written
    const runnerRecs = new Set(
      Array.from({ length: PITCH_SPRITE_FRAME_COUNT }, (_, f) => small.byCanvas.get(runner.frameSource!(f, 0)!.canvas)!),
    );
    expect(runnerRecs.size).toBe(337); // v13.0 +115 motions, +12 gaits; v12.85 +18 small gestures; v12.85 +52 motion-library bodies; v12.76 +12 duel / escape actions; v12.59 +12 ball-mastery actions; v12.58 +diving catch, block lunge; v12.57 +bicycle kick, knee slide; v12.47 +12 actions, v12.48 +2; v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions
    expect([...runnerRecs].reduce((n, r) => n + r.puts, 0)).toBe(PITCH_SPRITE_FRAME_COUNT);
    expect([...runnerRecs].reduce((n, r) => n + r.fills, 0)).toBe(0);
    const jogStart = PITCH_SPRITE_ACTION_SPECS.jog.startFrame + 2;
    const src = runner.frameSource!(jogStart, 0)!;
    expect(src.sx).toBe(2 * PITCH_SPRITE_ART_CELL);
    const rec = small.byCanvas.get(src.canvas)!;
    expect(rec.width).toBe(PITCH_SPRITE_ACTION_SPECS.jog.frameCount * PITCH_SPRITE_ART_CELL);
    const grid = runner.frameGrids[jogStart];
    let checked = 0;
    for (let y = 0; y < grid.h && checked < 40; y += 1) {
      for (let x = 0; x < grid.w && checked < 40; x += 1) {
        const col = grid.get(x, y);
        if (!col) continue;
        const word = packPitchStripColor(col);
        const dx = src.sx;
        expect(rec.pixels.get(`${dx + x},${y}`)).toBe(word);
        expect(rec.pixels.get(`${dx + grid.w - 1 - x},${PITCH_SPRITE_ART_CELL + y}`)).toBe(word);
        checked += 1;
      }
    }
    expect(checked).toBe(40);
    pair.dispose();
  });

  it('7. lazy and eager strips hold identical frames; colours pack to RGBA words', { timeout: 90_000 }, () => {
    const req = squadRequests()[5];
    const eager = new PitchSpriteSheetCache({ createCanvas: recordingCanvasFactory().createCanvas });
    const lazy = new PitchSpriteSheetCache({ lazy: true, createCanvas: recordingCanvasFactory().createCanvas });
    const e = eager.getOrBake(req);
    const l = lazy.getOrBake(req);
    const lazyGrids = l.frameGrids;
    for (const f of [0, 20, 77, 120, 185]) {
      expect(hashPixelGrid(lazyGrids[f])).toBe(hashPixelGrid(e.frameGrids[f]));
    }
    expect(lazyGrids).toHaveLength(PITCH_SPRITE_FRAME_COUNT);

    const le = new Uint8Array(new Uint32Array([0x01020304]).buffer)[0] === 0x04;
    const rgba = (r: number, g: number, b: number, a: number) =>
      (le ? ((a << 24) | (b << 16) | (g << 8) | r) : ((r << 24) | (g << 16) | (b << 8) | a)) >>> 0;
    expect(packPitchStripColor('#ff8000')).toBe(rgba(255, 128, 0, 255));
    expect(packPitchStripColor('#abc')).toBe(rgba(0xaa, 0xbb, 0xcc, 255));
    expect(packPitchStripColor('rgba(10, 20, 30, 0.5)')).toBe(rgba(10, 20, 30, 128));
    expect(packPitchStripColor('not-a-colour')).toBe(0);
  });

  it('8. the broadcast owns one sprite + ball bake per match so the second half starts warm', () => {
    const factory = recordingCanvasFactory();
    const assets = new PitchRenderAssetCache({ createCanvas: factory.createCanvas });
    expect(assets.sprites.isLazy).toBe(true);
    const ball = assets.getBallStrip();
    expect(assets.getBallStrip()).toBe(ball);
    const entry = assets.sprites.getOrBake(squadRequests()[1]);
    // "second half": a remounted pitch reads the same entry back, already baked
    expect(assets.sprites.getOrBake(squadRequests()[1])).toBe(entry);
    assets.dispose();
    expect(assets.sprites.size).toBe(0);
    expect(assets.getBallStrip()).not.toBe(ball);

    const pitch = pitchMatch2dSrc;
    const broadcast = liveMatchBroadcastSrc;
    expect(broadcast).toContain('new PitchRenderAssetCache()');
    expect(broadcast).toContain('renderAssets={pitchRenderAssets}');
    expect(pitch).toContain('resolveFigureSizeMult('); // v15.0: larger on a small pitch (a fixed 1.0 before)
    expect(pitch).toContain('ctx.imageSmoothingEnabled = false;');
    expect(pitch).toContain('prewarmEssentialSync(undefined, 0)');
    expect(pitch).toContain('spriteCache.beginRenderFrame(4)');
    expect(pitch).toContain('stepBackgroundBake(4)');
    expect(pitch).toContain('if (!sharedAssets) spriteCache.dispose();');
    expect(pitch).toContain('isSkillBodyAction(ag.spriteAction)');
    for (const src of [pitch, broadcast]) {
      expect(src).not.toContain('backdrop-blur');
      expect(src).not.toContain('zoom:');
    }
    expect(pitch).toContain('agent.profile.isFocalPoint');
    expect(broadcast + pitch).toContain('resolveDisplayPhaseLabel');
  });

  it('9. no side swap at half-time: both halves keep each team attacking the same goal', () => {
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
    const home = makeSquad(0);
    const away = makeSquad(2);
    const sim = (half: 1 | 2) =>
      createPitchSimState({
        seed: 'v1238-sides',
        homeTeamId: 'home-club',
        awayTeamId: 'away-club',
        home: { formation: '4-3-3', tactic: 'balanced', starters: home, chemistry: calculateChemistry('4-3-3', home, 'balanced', null), managerTraitId: null, managerOvr: 80 },
        away: { formation: '4-3-3', tactic: 'balanced', starters: away, chemistry: calculateChemistry('4-3-3', away, 'balanced', null), managerTraitId: null, managerOvr: 80 },
        targetHomePossession: 50,
        homeShotsTarget: 10,
        awayShotsTarget: 10,
        homeXgTarget: 1.2,
        awayXgTarget: 1.2,
        events: [],
        half,
        startMinute: half === 1 ? 1 : 46,
        endMinute: half === 1 ? 45 : 90,
        homeGoalsSoFar: 0,
        awayGoalsSoFar: 0,
      });
    const first = sim(1);
    const second = sim(2);
    expect(Math.sign(first.homeAgents[0].x - 0.5)).toBe(Math.sign(second.homeAgents[0].x - 0.5));
    expect(Math.sign(first.awayAgents[0].x - 0.5)).toBe(Math.sign(second.awayAgents[0].x - 0.5));
    expect(Math.sign(first.homeAgents[0].x - 0.5)).not.toBe(Math.sign(first.awayAgents[0].x - 0.5));
  });

  it('10. clubhouse players walk in the match art (grown-up eyes); managers use the v12.39 manager rig', () => {
    // grown-up eyes: no sparkle catchlight, no glossy gleam, no blush on any style
    for (const bitmap of Object.values(SD_EYE_BITMAPS)) {
      for (const row of [...bitmap.rows, ...(bitmap.rowsRight ?? [])]) expect(row).not.toMatch(/[CG]/);
      expect(bitmap.rows.length).toBeLessThanOrEqual(3);
      expect('blush' in bitmap).toBe(false);
    }

    const appearance = makePlayerAppearance('M', 3, 'short_neat', 'dark_brown', 'normal', 'stubble');
    const input = { appearance, kitPrimary: '#c8102e', kitSecondary: '#ffffff', isGk: false, playerId: 'club-1' };
    for (const view of ['front', 'back', 'side'] as const) {
      expect(SD_CLUBHOUSE_WALK_POSES[view]).toHaveLength(4);
      const hashes = new Set<string | number>();
      for (let f = 0; f < 4; f += 1) {
        const grid = bakeClubhousePlayerFrameGrid(input, view, f);
        expect(grid.w).toBe(HERO_CELL);
        const b = computePixelGridBounds(grid);
        // boots on the pitch foot line, the whole figure inside the cell
        expect(b.maxY).toBe(PITCH_SPRITE_FOOT_Y * HERO_ART_SCALE + 1);
        expect(b.minY).toBeGreaterThanOrEqual(1);
        hashes.add(hashPixelGrid(grid));
      }
      expect(hashes.size).toBeGreaterThanOrEqual(3);
    }
    const front = hashPixelGrid(bakeClubhousePlayerFrameGrid(input, 'front', 0));
    expect(hashPixelGrid(bakeClubhousePlayerFrameGrid(input, 'side', 0))).not.toBe(front);
    expect(hashPixelGrid(bakeClubhousePlayerFrameGrid(input, 'back', 0))).not.toBe(front);

    // the focus / role / POTM bib repaints only the torso shirt tones
    const countColor = (g: ReturnType<typeof bakeClubhousePlayerFrameGrid>, color: string) => {
      let n = 0;
      for (let y = 0; y < g.h; y += 1) for (let x = 0; x < g.w; x += 1) if (g.get(x, y) === color) n += 1;
      return n;
    };
    const plain = bakeClubhousePlayerFrameGrid(input, 'front', 0);
    const bibbed = bakeClubhousePlayerFrameGrid({ ...input, bib: '#a855f7' }, 'front', 0);
    expect(countColor(plain, '#a855f7')).toBe(0);
    expect(countColor(bibbed, '#a855f7')).toBeGreaterThanOrEqual(12);

    // sheets: players carry pitch-rig cells; v12.39 retired the 28x40 manager chibi for the 64x64
    // manager rig (managers / opponent coaches are hi-res cells too)
    expect(clubhouseSpritesSrc).toContain('bakeClubhousePlayerFrameGrid(');
    expect(clubhouseSpritesSrc).toContain('hiRes: true');
    expect(clubhouseSpritesSrc).toContain('export const CHAR_RENDER_RES = 2;');
    expect(clubhouseSpritesSrc).toContain('bakeManagerFrameGrid(app, view, f)');
    expect(clubhouseSpritesSrc).not.toContain('getManagerAvatarRects(');
    expect(clubhouseSpritesSrc).not.toContain('sdChibiArt');
    // every clubhouse canvas renders at 2x or more, by the size it is shown at, and draws characters through the foot-anchored helper
    for (const src of [clubhouseCampusSrc, matchdayLockerSrc, clubhouseDrillSrc]) {
      expect(src).toContain('drawCharacterSpriteFrame(');
      // v12.88, v15.2: the render scale comes from a ref that follows the canvas
      expect(src).toContain('ctx.setTransform(renderRes, 0, 0, renderRes, 0, 0);');
      expect(src).toContain('useCanvasRenderScale(canvasRef, ');
      expect(src).not.toMatch(/\.frames\[[^\]]+\]\[[^\]]+\]/);
      expect(src).not.toContain('CHAR_SPRITE_W / 2');
    }
  });
});
