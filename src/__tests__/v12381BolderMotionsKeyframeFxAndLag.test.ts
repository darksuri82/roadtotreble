import clubhouseSpritesSrc from '../engine/clubhouseCharacterSprites.ts?raw';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import pitchSimEngineSrc from '../engine/pitchSimEngine.ts?raw';
import youthPortraitSrc from '../components/common/PixelYouthPortraitSvg.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  PixelYouthPortraitSvg,
  resolveYouthPortraitTraits,
} from '../components/common/PixelYouthPortraitSvg';
import { guardClubKitContrast } from '../components/common/PixelManagerAvatar';
import { shadeHex } from '../engine/clubhousePixelAtlas';
import {
  PITCH_ACTION_KEYFRAME_FX,
  PITCH_ACTION_SCREEN_LIFT,
  PITCH_FX_VISUAL_REGISTRY,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_FOOT_Y,
  PitchFxPool,
  PitchSpriteSheetCache,
  bakeClubhousePlayerFrameGrid,
  bakePitchPlayerFrameGrid,
  collectEnteredActionFrames,
  computePixelGridBounds,
  resolvePitchSpriteFrameSource,
  resolvePitchSpriteHeadLiftPx,
  resolvePitchSpriteScreenLift,
} from '../engine/pitchPixelSprites';
import type { PitchSpriteBakeRequest, PitchSpriteStripCanvas } from '../engine/pitchPixelSprites';
import type { PitchSpriteAction } from '../engine/pitchSimTypes';
import { SD_ACTION_POSES } from '../engine/pitchSdSpriteRig';
import { resolvePlayerAppearance } from '../engine/playerAppearanceEngine';
import { makePlayerAppearance } from '../types/appearance';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import { NOTES_SINCE_V1260, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS } from './releaseWindow';

/**
 * v12.37 silhouette baselines (same M-tier short_neat reference look): widest frame of each action
 * divided by the idle width, and the highest jump lift divided by the idle height.
 */
const V1237_WIDTH_OVER_IDLE: Readonly<Partial<Record<PitchSpriteAction, number>>> = {
  call_for_ball: 1.15,
  gk_ready: 1.28,
  shield_scan: 1.22,
  jog: 1.15,
  sprint: 1.22,
  dribble_run: 1.15,
  jockey_defend: 1.22,
  pass_kick: 1.15,
  power_kick: 1.18,
  volley_kick: 1.18,
  header_jump: 1.09,
  duel_clash: 1.15,
  slide_tackle: 1.78,
  gk_dive: 1.81,
  throw_in: 1.05,
  celebrate: 1.45,
  skill_spin: 1.28,
  skill_feint: 1.18,
  skill_stepover: 1.15,
};
const V1237_LIFT_OVER_HEIGHT: Readonly<Partial<Record<PitchSpriteAction, number>>> = {
  header_jump: 0.119,
  volley_kick: 0.095,
  celebrate: 0.119,
  gk_dive: 0.143,
};

const REF_LOOK = makePlayerAppearance('M', 2, 'short_neat', 'black', 'normal', 'none');

function bakeRef(action: PitchSpriteAction, local: number) {
  const spec = PITCH_SPRITE_ACTION_SPECS[action];
  const isGk = action === 'gk_ready' || action === 'gk_dive';
  return bakePitchPlayerFrameGrid({
    frameIndex: spec.startFrame + local,
    appearance: REF_LOOK,
    kitPrimary: isGk ? '#16a34a' : '#c8102e',
    kitSecondary: '#ffffff',
    isGk,
    playerId: 'v12381-ref',
  });
}

function nullCanvasFactory() {
  let created = 0;
  const createCanvas = (w: number, h: number): PitchSpriteStripCanvas => {
    created += 1;
    let width = w;
    let height = h;
    const ctx = {
      imageSmoothingEnabled: true,
      fillStyle: '#000',
      clearRect: () => undefined,
      fillRect: () => undefined,
      drawImage: () => undefined,
      createImageData: (iw: number, ih: number) => ({ width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) }),
      putImageData: () => undefined,
    };
    return {
      get width() {
        return width;
      },
      set width(v: number) {
        width = v;
      },
      get height() {
        return height;
      },
      set height(v: number) {
        height = v;
      },
      getContext: () => ctx as unknown as CanvasRenderingContext2D,
    };
  };
  return { createCanvas, count: () => created };
}

function runnerRequest(): PitchSpriteBakeRequest {
  return {
    playerId: 'v12381-runner',
    kitPrimary: '#c8102e',
    kitSecondary: '#ffffff',
    isGk: false,
    appearance: REF_LOOK,
  };
}

describe('v12.38.1 — bolder motions, frame-synced action FX, lag fixes and unified portraits', () => {
  it('1. every action silhouette is wider than v12.37 relative to the idle body', () => {
    const idle = computePixelGridBounds(bakeRef('idle', 0));
    const idleW = idle.maxX - idle.minX + 1;
    for (const [action, baseline] of Object.entries(V1237_WIDTH_OVER_IDLE) as [PitchSpriteAction, number][]) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      let maxW = 0;
      for (let f = 0; f < spec.frameCount; f += 1) {
        const b = computePixelGridBounds(bakeRef(action, f));
        maxW = Math.max(maxW, b.maxX - b.minX + 1);
      }
      expect(maxW / idleW, action).toBeGreaterThanOrEqual(baseline);
    }
  });

  it('2. power kick, header, volley and celebration swing further than v12.37', () => {
    const hips = (a: PitchSpriteAction) => SD_ACTION_POSES[a].flatMap((p) => [p.legR.hip, p.legL.hip]);
    const knees = (a: PitchSpriteAction) => SD_ACTION_POSES[a].flatMap((p) => [p.legR.knee, p.legL.knee]);
    // v12.37 power kick: hip -58..86, knee 120
    expect(Math.min(...hips('power_kick'))).toBeLessThanOrEqual(-72);
    expect(Math.max(...hips('power_kick'))).toBeGreaterThanOrEqual(92);
    // v15.0: the shin trails out behind him on the backswing (folded to 120 it was hidden under the seat)
    const wound = SD_ACTION_POSES.power_kick.reduce((a, b) => (b.legR.hip < a.legR.hip ? b : a)).legR;
    expect(wound.hip - wound.knee).toBeLessThanOrEqual(-115);
    // v12.37 header: hip max 48, knee 88 / volley hip max 96 / celebration knee 90
    expect(Math.max(...hips('header_jump'))).toBeGreaterThanOrEqual(48);
    expect(Math.max(...knees('header_jump'))).toBeGreaterThanOrEqual(110);
    expect(Math.max(...hips('volley_kick'))).toBeGreaterThanOrEqual(110);
    expect(Math.min(...SD_ACTION_POSES.volley_kick.map((p) => p.pitch))).toBeLessThanOrEqual(-36);
    expect(Math.max(...knees('celebrate'))).toBeGreaterThanOrEqual(110);
    // v13.0 the jockey no longer hops: he stays low and one boot is always on the turf (foot-locked strip)
    expect(PITCH_SPRITE_ACTION_SPECS.jockey_defend.frames.every((f) => !f.airborne && f.bobLift === 0)).toBe(true);
  });

  it('3. jumps rise at least 1.5x higher than v12.37 (baked lift + render-only screen lift)', () => {
    const idle = computePixelGridBounds(bakeRef('idle', 0));
    const idleH = idle.maxY - idle.minY + 1;
    for (const [action, baseline] of Object.entries(V1237_LIFT_OVER_HEIGHT) as [PitchSpriteAction, number][]) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      let best = 0;
      for (let f = 0; f < spec.frameCount; f += 1) {
        const b = computePixelGridBounds(bakeRef(action, f));
        const lift = PITCH_SPRITE_FOOT_Y + 1 - b.maxY + resolvePitchSpriteScreenLift(spec.startFrame + f);
        best = Math.max(best, lift);
      }
      expect(best / idleH, action).toBeGreaterThanOrEqual(baseline * 1.5);
    }
  });

  it('4. the screen lift is render-only, grounded at take-off / landing and drawn under the foot ring', () => {
    // v12.44: + the knock-down header leap and the diving tap-in micro lift
    // v12.45: + the keeper's high claim / punch, the scissors volley, the diving header, the header cushion
    // v12.47: + the trip-and-fall skim, the near-post flick and the wall's jump
    // v12.54: + the keeper's split-step hop and the fingertip tip over the bar
    // v12.58: + the diving catch
    // v12.59: + the little hop over a sliding leg
    expect(Object.keys(PITCH_ACTION_SCREEN_LIFT).sort()).toEqual([
      'celebrate',
      'def_high_jump_cross_cut', // v13.0
      'diving_tap_in',
      'foul_trip_fall',
      'gk_claim_two_hand_land', // v13.0
      'gk_dive',
      'gk_dive_catch',
      'gk_high_claim',
      'gk_punch_clear',
      'gk_split_step_set',
      'gk_tip_over_bar',
      'header_jump',
      'knockdown_header',
      'mastery_tackle_hurdle',
      'near_post_flick_header',
      'shot_bicycle_kick',
      'shot_diving_header',
      'shot_header_power_neck', // v13.0
      'shot_overhead_fall_back', // v13.0
      'shot_scissors_volley',
      'trap_header_cushion',
      'trap_jump_instep_pluck', // v13.0
      'volley_kick',
      'wall_jump_block',
    ]);
    for (const [action, lifts] of Object.entries(PITCH_ACTION_SCREEN_LIFT) as [PitchSpriteAction, readonly number[]][]) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      expect(lifts).toHaveLength(spec.frameCount);
      expect(lifts[0]).toBe(0);
      expect(Math.max(...lifts)).toBeGreaterThanOrEqual(
        action === 'diving_tap_in' ||
          action === 'trap_header_cushion' ||
          action === 'foul_trip_fall' ||
          action === 'gk_split_step_set' ||
          action === 'trap_jump_instep_pluck'
          ? 2
          : 4,
      );
      lifts.forEach((v, i) => expect(resolvePitchSpriteScreenLift(spec.startFrame + i)).toBe(v));
    }
    expect(resolvePitchSpriteScreenLift(PITCH_SPRITE_ACTION_SPECS.sprint.startFrame + 2)).toBe(0);
    expect(resolvePitchSpriteScreenLift(-3)).toBe(0);
    expect(pitchMatch2dSrc).toContain('resolvePitchSpriteScreenLift(resolvedFrame.frameIndex)');
    // v12.84 the power-kick hop is gone (it read as a jolt): the lift is the pose's own
    expect(pitchMatch2dSrc).toContain('footY - airLiftPx');
    expect(pitchSimEngineSrc).not.toContain('PITCH_ACTION_SCREEN_LIFT');
    expect(pitchSimEngineSrc).not.toContain('PITCH_ACTION_KEYFRAME_FX');
  });

  it('5. action FX cues sit on the plant / strike / take-off / landing frames of the poses', () => {
    for (const [action, cues] of Object.entries(PITCH_ACTION_KEYFRAME_FX) as [PitchSpriteAction, readonly { frame: number; kind: string }[]][]) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      for (const cue of cues) {
        expect(cue.frame, action).toBeGreaterThanOrEqual(0);
        expect(cue.frame, action).toBeLessThan(spec.frameCount);
        expect(PITCH_FX_VISUAL_REGISTRY[cue.kind as keyof typeof PITCH_FX_VISUAL_REGISTRY], cue.kind).toBeDefined();
      }
    }
    const cuesOf = (a: PitchSpriteAction) => PITCH_ACTION_KEYFRAME_FX[a] ?? [];
    // sprint / dribble dust lands on the contact squash frames (bob <= 0)
    for (const a of ['sprint', 'dribble_run'] as const) {
      const dust = cuesOf(a).filter((c) => c.kind === 'dust_burst');
      expect(dust.length).toBe(2);
      for (const c of dust) expect(SD_ACTION_POSES[a][c.frame].bob ?? 0).toBeLessThanOrEqual(0);
    }
    // kick arcs fire on the smear (strike) frame
    for (const a of ['pass_kick', 'power_kick', 'volley_kick'] as const) {
      const arc = cuesOf(a).find((c) => c.kind === 'kick_arc');
      expect(arc, a).toBeDefined();
      expect(SD_ACTION_POSES[a][arc!.frame].smear, a).toBeDefined();
    }
    // header: take-off ring while airborne starts, forehead shock at the head on the snap frame, landing puff
    const header = cuesOf('header_jump');
    const shock = header.find((c) => c.kind === 'header_shock')!;
    expect(shock.atHead).toBe(true);
    expect(SD_ACTION_POSES.header_jump[shock.frame].air ?? 0).toBeGreaterThan(0);
    expect(resolvePitchSpriteHeadLiftPx(PITCH_SPRITE_ACTION_SPECS.header_jump.startFrame + shock.frame)).toBeGreaterThan(40);
    const landing = header.find((c) => c.kind === 'puff_cloud')!;
    expect(SD_ACTION_POSES.header_jump[landing.frame].air ?? 0).toBe(0);
    // slide tackle sprays turf on every slide frame, the GK lands on a puff
    const spray = cuesOf('slide_tackle').filter((c) => c.kind === 'turf_spray').map((c) => c.frame);
    expect(spray).toEqual([2, 3, 4, 5]);
    const diveLanding = cuesOf('gk_dive').find((c) => c.kind === 'puff_cloud')!;
    expect(SD_ACTION_POSES.gk_dive[diveLanding.frame].air ?? 0).toBe(0);
    // the duel spark fires once per duel, not on every loop
    expect(cuesOf('duel_clash').every((c) => c.once === true)).toBe(true);
    // shot strikes already draw their own arc / shock: the shooter's key frames skip those
    expect(cuesOf('power_kick').find((c) => c.kind === 'kick_arc')?.skipOnShot).toBe(true);
    expect(shock.skipOnShot).toBe(true);
  });

  it('6. entered-frame tracking fires skipped frames once, wraps loops and restarts one-shots', () => {
    const out: number[] = [];
    expect(collectEnteredActionFrames(-1, 0, 8, false, out)).toEqual([0]);
    expect(collectEnteredActionFrames(-1, 2, 8, false, out)).toEqual([0, 1, 2]);
    expect(collectEnteredActionFrames(1, 3, 8, false, out)).toEqual([2, 3]);
    expect(collectEnteredActionFrames(6, 1, 8, true, out)).toEqual([7, 0, 1]);
    expect(collectEnteredActionFrames(5, 2, 8, false, out)).toEqual([0, 1, 2]);
    expect(collectEnteredActionFrames(3, 3, 8, true, out)).toEqual([]);
    // 2x gait snap (every 2nd pose) still crosses the contact frames 1 and 5
    expect(collectEnteredActionFrames(0, 2, 8, true, out)).toContain(1);
    expect(collectEnteredActionFrames(4, 6, 8, true, out)).toContain(5);
    // v12.85 the cues of the body drawn (a motion-library dressing, or the engine pose itself)
    expect(pitchMatch2dSrc).toContain('PITCH_ACTION_KEYFRAME_FX[drawnAction]');
    expect(pitchMatch2dSrc).toMatch(/const drawnAction = motionView \? motionView\.spriteAction : ag\.spriteAction/);
    expect(pitchMatch2dSrc).toContain('collectEnteredActionFrames(');
    expect(pitchMatch2dSrc).toContain('agentShotStruck');
    // 4x still spawns nothing
    expect(new PitchFxPool().spawn({ kind: 'turf_spray', x: 0.5, y: 0.5, speedMult: 4 })).toBe(0);
  });

  it('7. an over-budget render frame shows a baked stand-in instead of baking on the spot', () => {
    const factory = nullCanvasFactory();
    const cache = new PitchSpriteSheetCache({ lazy: true, createCanvas: factory.createCanvas });
    const req = runnerRequest();
    cache.prewarmEssentialSync([req], 0);
    const entry = cache.getOrBake(req);
    const header = PITCH_SPRITE_ACTION_SPECS.header_jump;
    const idleSrc = resolvePitchSpriteFrameSource(entry, PITCH_SPRITE_ACTION_SPECS.idle.startFrame, 0)!;

    cache.beginRenderFrame(0);
    const standIn = resolvePitchSpriteFrameSource(entry, header.startFrame + 3, 0)!;
    expect(entry.isFrameBaked?.(header.startFrame + 3)).toBe(false);
    expect(standIn.canvas).toBe(idleSrc.canvas);

    // with budget the frame bakes; a later over-budget frame of the same action borrows its neighbour
    cache.beginRenderFrame(Number.POSITIVE_INFINITY);
    const first = resolvePitchSpriteFrameSource(entry, header.startFrame, 0)!;
    expect(entry.isFrameBaked?.(header.startFrame)).toBe(true);
    cache.beginRenderFrame(0);
    const borrowed = resolvePitchSpriteFrameSource(entry, header.startFrame + 2, 0)!;
    expect(borrowed.canvas).toBe(first.canvas);
    expect(borrowed.sx).toBe(first.sx);
    expect(entry.isFrameBaked?.(header.startFrame + 2)).toBe(false);
    cache.dispose();
    expect(pitchMatch2dSrc).toContain('spriteCache.beginRenderFrame(4)');
    expect(pitchMatch2dSrc).toContain('useLayoutEffect(');
  });

  it('8. clubhouse: lazy hi-res player frames, a pitch-rig injured player and a clean manager step', () => {
    expect(clubhouseSpritesSrc).toContain('getFrame');
    expect(clubhouseSpritesSrc).toContain('const HI_RES_WALK_FRAMES = 4;');
    expect(clubhouseSpritesSrc).toContain('function bakeRestingPlayerCanvas(');
    expect(clubhouseSpritesSrc).toContain("bakeClubhousePlayerFrameGrid(clubhousePlayerBakeInput(app, appearance), 'front', 0)");
    expect(clubhouseSpritesSrc).toContain('RESTING_PLAYER_CACHE_MAX');
    // v12.39: the chibi manager step (liftManagerFrontStep) is retired; manager walk cells come from
    // the 64x64 manager rig, whose planted foot stays on row 58 in every frame
    expect(clubhouseSpritesSrc).not.toContain('function liftManagerFrontStep(');
    expect(clubhouseSpritesSrc).toContain('bakeManagerFrameGrid(app, view, f)');
    expect(clubhouseSpritesSrc).not.toContain('ctx.clearRect(8, 29 + bob, 6, 5);');
  });

  it('9. youth portraits crop the prospect\'s own pitch-rig head (same look as the clubhouse NPC)', () => {
    const id = 'v12381-youth-7';
    const appearance = resolvePlayerAppearance({ id, nationalityCode: 'BR', position: 'FW', age: 17 });
    expect(appearance.beardStyle ?? 'none').toBe('none');
    const kit = guardClubKitContrast('#c8102e', '#ffffff');
    const grid = bakeClubhousePlayerFrameGrid(
      {
        appearance,
        kitPrimary: shadeHex(kit.primary, 0.88),
        kitSecondary: '#38bdf8',
        kitShorts: '#172030',
        isGk: false,
        playerId: id,
      },
      'front',
      0,
    );
    const rigColours = new Set<string>();
    for (let y = 0; y < grid.h; y += 1) {
      for (let x = 0; x < grid.w; x += 1) {
        const c = grid.get(x, y);
        if (c) rigColours.add(c.toLowerCase());
      }
    }
    const html = renderToStaticMarkup(
      createElement(PixelYouthPortraitSvg, {
        playerId: id,
        nationalityCode: 'BR',
        position: 'FW',
        clubPrimaryColor: '#c8102e',
        clubSecondaryColor: '#ffffff',
        size: 56,
      }),
    );
    expect(html).toContain('shape-rendering="crispEdges"');
    const fills = new Set([...html.matchAll(/fill="(#[0-9a-fA-F]{6})"/g)].map((m) => m[1].toLowerCase()));
    const shared = [...fills].filter((c) => rigColours.has(c));
    expect(shared.length).toBeGreaterThanOrEqual(8);
    // the academy banner keeps its deterministic trait palette
    expect(resolveYouthPortraitTraits(id, 'BR')).toEqual(resolveYouthPortraitTraits(id, 'BR'));
    expect(youthPortraitSrc).toContain('resolveYouthRigBust(');
  });

  it('10. release v12.38.1 stays in the notes eighteen under v12.57.0 (its tab rolled off); the popup opens on the newest and keeps the latest five tabs', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].version).toBe('v12.53.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 9].version).toBe('v12.51.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 9].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 10].version).toBe('v12.50.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 10].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 11].version).toBe('v12.49.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 11].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 12].version).toBe('v12.48.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 13].version).toBe('v12.47.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 14].version).toBe('v12.46.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 15].version).toBe('v12.45.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 16].version).toBe('v12.44.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 17].version).toBe('v12.43.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 18].version).toBe('v12.42.1');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 19].version).toBe('v12.42.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 20].version).toBe('v12.41.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 21].version).toBe('v12.40.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 22].version).toBe('v12.39.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 23].version).toBe('v12.38.1');
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    expect(whatsNewSrc).toContain(`activeTab === '${RELEASE_TAB_IDS[RELEASE_TAB_IDS.length - 1]}'`);
    expect(whatsNewSrc).not.toContain("activeTab === 'v12560'"); // v12.61.0: the v12.56.0 tab rolled off
    expect(whatsNewSrc).not.toContain("activeTab === 'v12550'"); // v12.60.0: the v12.55.0 tab rolled off
    expect(whatsNewSrc).not.toContain("activeTab === 'v12540'"); // v12.59.0: the v12.54.0 tab rolled off
    expect(whatsNewSrc).not.toContain("activeTab === 'v12530'");
    expect(whatsNewSrc).not.toContain("activeTab === 'v12520'");
    expect(whatsNewSrc).not.toContain("activeTab === 'v12510'");
    expect(whatsNewSrc).not.toContain("activeTab === 'v12500'");
    expect(whatsNewSrc).not.toContain("activeTab === 'v12490'");
    expect(whatsNewSrc).not.toContain("activeTab === 'v12480'");
    expect(whatsNewSrc).not.toContain("activeTab === 'v12470'");
    expect(whatsNewSrc).not.toContain("activeTab === 'v12460'");
    expect(whatsNewSrc).not.toContain("activeTab === 'v12440'");
    expect(whatsNewSrc).not.toContain("activeTab === 'v12430'");
    expect(whatsNewSrc).not.toContain("activeTab === 'v12421'");
    expect(whatsNewSrc).not.toContain("activeTab === 'v12420'");
    expect(whatsNewSrc).not.toContain("activeTab === 'v12410'");
    expect(whatsNewSrc).not.toContain("activeTab === 'v12400'");
    expect(whatsNewSrc).not.toContain("activeTab === 'v12390'");
    expect(whatsNewSrc).not.toContain("activeTab === 'v12381'");
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
    const text = JSON.stringify(PATCH_NOTES[NOTES_SINCE_V1260 + 11]);
    for (const meta of ['AI', '봇', '컴퓨터']) expect(text).not.toContain(meta);
  });
});
