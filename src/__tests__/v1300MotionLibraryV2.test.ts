import { describe, expect, it } from 'vitest';
import motionDressV2Src from '../engine/pitchMotionDressV2.ts?raw';
import motionLibraryV2Src from '../engine/pitchMotionLibraryV2.ts?raw';
import gaitDressSrc from '../engine/pitchGaitDress.ts?raw';
import gaitFootLockSrc from '../engine/pitchGaitFootLock.ts?raw';
import impactFxSrc from '../engine/pitchImpactFx.ts?raw';
import contactSoundSrc from '../engine/pitchContactSound.ts?raw';
import { GAIT_DRESS_CONFIG } from '../engine/pitchGaitDress';
import { V13_GAITS } from '../engine/pitchGaitStrips';
import {
  V13_DEFEND_IDS,
  V13_DRIBBLE_IDS,
  V13_FIRST_TOUCH_IDS,
  V13_GESTURE_IDS,
  V13_KEEPER_IDS,
  V13_MOTION_IDS,
  V13_PASS_IDS,
  V13_SHOT_IDS,
  V13_STORY_IDS,
} from '../engine/pitchMotionActionIdsV2';
import { MOTION_DRESS_CONFIG } from '../engine/pitchMotionDress';
import { MOTION_EMOTE_CONFIG } from '../engine/pitchMotionEmotes';
import { V1285_EMOTES, V1285_MOTIONS } from '../engine/pitchMotionLibrary';
import {
  pickV13Block,
  pickV13Candidate,
  pickV13Celebration,
  pickV13DefendingHeader,
  pickV13FirstTouch,
  pickV13KeeperDelivery,
  pickV13LiftedSkill,
  pickV13Pass,
  pickV13Save,
  pickV13Shot,
  pickV13Tackle,
} from '../engine/pitchMotionLibraryV2';
import type { V13PassContext, V13SaveContext, V13ShotContext, V13TouchContext } from '../engine/pitchMotionLibraryV2';
import { isV13Motion, LOOPED_DRESS_BASES, V13_LOOP_GESTURES, V13_MOTION_FAMILIES } from '../engine/pitchMotionV2Timing';
import {
  hashPixelGrid,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_ESSENTIAL_ACTIONS,
  PITCH_SPRITE_FRAME_COUNT,
  PITCH_SPRITE_ON_DEMAND_ACTIONS,
  PitchSpriteSheetCache,
  resolveMotionDrawView,
} from '../engine/pitchPixelSprites';
import type { MotionDrawView, PitchSpriteBakeRequest } from '../engine/pitchPixelSprites';
import { FIXED_DT, stepPitchSim } from '../engine/pitchSimEngine';
import { PITCH_SPRITE_ACTIONS } from '../engine/pitchSimTypes';
import { setAgentPose } from '../engine/pitchSkillBallPhysics';
import type { PitchSimState, PitchSpriteAction } from '../engine/pitchSimTypes';
import { makePlayerAppearance } from '../types/appearance';
import { bakeFrame, countPieces, makeHalf, maskOf, MAX_TICKS, nullCanvas } from './v1300TestKit';

const isKeeperBody = (a: PitchSpriteAction): boolean => a.startsWith('gk_');

/** Every strip of the library, baked once: eight frames spread over the strip, as silhouettes. */
const SILHOUETTE = new Map<PitchSpriteAction, Uint8Array[]>();
function silhouetteOf(action: PitchSpriteAction): Uint8Array[] {
  const hit = SILHOUETTE.get(action);
  if (hit) return hit;
  const spec = PITCH_SPRITE_ACTION_SPECS[action];
  const out = Array.from({ length: 8 }, (_, i) =>
    maskOf(bakeFrame(spec.startFrame + Math.min(spec.frameCount - 1, Math.round((i * (spec.frameCount - 1)) / 7)))),
  );
  SILHOUETTE.set(action, out);
  return out;
}

/** 1 - overlap of two silhouettes, mean and largest over the strip. */
function silhouetteGap(a: PitchSpriteAction, b: PitchSpriteAction): { mean: number; max: number } {
  const x = silhouetteOf(a);
  const y = silhouetteOf(b);
  let sum = 0;
  let max = 0;
  for (let i = 0; i < 8; i += 1) {
    let inter = 0;
    let union = 0;
    for (let k = 0; k < x[i].length; k += 1) {
      inter += x[i][k] & y[i][k];
      union += x[i][k] | y[i][k];
    }
    const d = 1 - inter / union;
    sum += d;
    max = Math.max(max, d);
  }
  return { mean: sum / 8, max };
}

const touch = (over: Partial<V13TouchContext>): V13TouchContext => ({
  base: 'receive_trap',
  ballMs: 7,
  ballZ: 0,
  alongRun: 0.2,
  ballAheadCos: 0.9,
  reachM: 0.3,
  speedMs: 1,
  oppM: 5,
  oppOnBack: false,
  dri: 74,
  u: 0.05,
  ...over,
});
const pass = (over: Partial<V13PassContext>): V13PassContext => ({
  base: 'pass_kick',
  flight: 'ground_pass',
  distM: 14,
  arcZ: 0,
  fromZ: 0,
  speedMs: 1,
  depth: 0.5,
  wide: 0.1,
  firstTime: false,
  destDepth: 0.6,
  destWide: 0.1,
  pas: 78,
  u: 0.05,
  ...over,
});
const shot = (over: Partial<V13ShotContext>): V13ShotContext => ({
  base: 'power_kick',
  shotStyle: 'power_drive',
  strikeZ: 0,
  endZ: 0.1,
  distM: 18,
  farSideM: 0,
  offGoalDeg: 10,
  speedMs: 2,
  ownedSec: 1,
  defM: 5,
  keeperM: 15,
  firstTime: false,
  headed: false,
  scramble: false,
  tapIn: false,
  penalty: false,
  penaltyCentre: false,
  sho: 74,
  dri: 72,
  u: 0.05,
  ...over,
});
const save = (over: Partial<V13SaveContext>): V13SaveContext => ({
  base: 'gk_dive',
  z: 0.1,
  ballMs: 20,
  postM: 2,
  sideM: 2,
  rangeM: 16,
  second: false,
  u: 0.05,
  ...over,
});

describe('v13.0 the second motion library', () => {
  it('1. 115 new motions in seven families, on top of the 210 before and the 12 redrawn steps', () => {
    expect(V13_MOTION_IDS).toHaveLength(115);
    expect(new Set(V13_MOTION_IDS).size).toBe(115);
    // the floors of the brief, family by family
    expect(V13_FIRST_TOUCH_IDS.length).toBeGreaterThanOrEqual(14);
    expect(V13_DRIBBLE_IDS.length).toBeGreaterThanOrEqual(18);
    expect(V13_PASS_IDS.length).toBeGreaterThanOrEqual(16);
    expect(V13_SHOT_IDS.length).toBeGreaterThanOrEqual(18);
    expect(V13_DEFEND_IDS.length).toBeGreaterThanOrEqual(14);
    expect(V13_KEEPER_IDS.length).toBeGreaterThanOrEqual(12);
    expect(V13_STORY_IDS.length).toBeGreaterThanOrEqual(16);
    expect(Object.values(V13_MOTION_FAMILIES).reduce((n, f) => n + f.length, 0)).toBe(115);
    // none of them is a v12.85 body under another name, and the steps are counted apart
    const old = new Set<string>([...V1285_MOTIONS, ...V1285_EMOTES]);
    for (const id of V13_MOTION_IDS) expect(old.has(id), id).toBe(false);
    expect(V13_GAITS).toHaveLength(12);
    for (const g of V13_GAITS) expect(V13_MOTION_IDS as readonly string[], g).not.toContain(g);
    expect(PITCH_SPRITE_ACTIONS).toHaveLength(210 + 115 + 12);
    expect(new Set(PITCH_SPRITE_ACTIONS).size).toBe(PITCH_SPRITE_ACTIONS.length);
    expect(Object.values(PITCH_SPRITE_ACTION_SPECS).reduce((n, s) => n + s.frameCount, 0)).toBe(PITCH_SPRITE_FRAME_COUNT);
  });

  it('2. every frame is one figure in one piece, really moves on from the last one, and jumps nowhere (S / M / L)', () => {
    const strips = new Map<string, PitchSpriteAction>();
    for (const action of V13_MOTION_IDS) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      for (const tier of ['S', 'M', 'L'] as const) {
        const hashes: number[] = [];
        let px = 0;
        let py = 0;
        for (let f = 0; f < spec.frameCount; f += 1) {
          const grid = bakeFrame(spec.startFrame + f, tier, isKeeperBody(action));
          const mask = maskOf(grid);
          expect(countPieces(mask, grid.w), `${action}#${f} ${tier} pieces`).toBe(1);
          let n = 0;
          let sx = 0;
          let sy = 0;
          let top = grid.h;
          let bottom = -1;
          for (let i = 0; i < mask.length; i += 1) {
            if (!mask[i]) continue;
            const y = Math.floor(i / grid.w);
            n += 1;
            sx += i % grid.w;
            sy += y;
            top = Math.min(top, y);
            bottom = Math.max(bottom, y);
          }
          expect(bottom - top + 1, `${action}#${f} ${tier} height`).toBeGreaterThanOrEqual(22);
          if (f > 0) expect(Math.hypot(sx / n - px, sy / n - py), `${action}#${f} ${tier} jump`).toBeLessThan(11.1);
          px = sx / n;
          py = sy / n;
          hashes.push(hashPixelGrid(grid));
        }
        for (let f = 1; f < hashes.length; f += 1) expect(hashes[f], `${action} ${f - 1}->${f} ${tier}`).not.toBe(hashes[f - 1]);
        if (spec.loop) expect(hashes[0], `${action} seam ${tier}`).not.toBe(hashes[hashes.length - 1]);
        if (tier === 'M') {
          const key = hashes.join();
          expect(strips.get(key), action).toBeUndefined();
          strips.set(key, action);
        }
      }
    }
    expect(strips.size).toBe(115);
  }, 240_000);

  it('3. no motion is a copy: against every other strip of the library its silhouette differs clearly', () => {
    for (const a of V13_MOTION_IDS) {
      let nearest = 9;
      let near = '';
      let max = 0;
      for (const b of PITCH_SPRITE_ACTIONS) {
        if (a === b) continue;
        const g = silhouetteGap(a, b);
        if (g.mean < nearest) {
          nearest = g.mean;
          max = g.max;
          near = b;
        }
      }
      expect(nearest, `${a} ~ ${near}`).toBeGreaterThanOrEqual(0.15);
      expect(max, `${a} ~ ${near}`).toBeGreaterThanOrEqual(0.2);
    }
  }, 240_000);

  it('4. all of it bakes on demand: nothing in the kick-off prewarm (< 40 ms), one strip in a few ms', () => {
    for (const id of V13_MOTION_IDS) {
      expect(PITCH_SPRITE_ON_DEMAND_ACTIONS, id).toContain(id);
      expect(PITCH_SPRITE_ESSENTIAL_ACTIONS, id).not.toContain(id);
    }
    const reqs: PitchSpriteBakeRequest[] = Array.from({ length: 22 }, (_, i) => ({
      playerId: `v1300-p${i}`,
      kitPrimary: i < 11 ? '#c8102e' : '#1d4ed8',
      kitSecondary: '#ffffff',
      isGk: i === 0 || i === 11,
      isCaptain: i === 5 || i === 16,
      appearance: makePlayerAppearance((['S', 'M', 'L'] as const)[i % 3], ([1, 2, 3, 4, 5, 6] as const)[i % 6], 'short_neat', 'dark_brown', 'normal'),
    }));
    let best = Number.POSITIVE_INFINITY;
    for (let run = 0; run < 6; run += 1) {
      const cache = new PitchSpriteSheetCache({ lazy: true, createCanvas: nullCanvas });
      const t0 = performance.now();
      cache.prewarmEssentialSync(reqs, 0);
      best = Math.min(best, performance.now() - t0);
      cache.dispose();
    }
    expect(best).toBeLessThan(40);
    const cache = new PitchSpriteSheetCache({ lazy: true, createCanvas: nullCanvas });
    const runner = cache.getOrBake(reqs[4]);
    let guard = 0;
    while (cache.stepBackgroundBake(8) > 0 && guard < 5000) guard += 1;
    for (const id of V13_MOTION_IDS) expect(runner.isFrameBaked?.(PITCH_SPRITE_ACTION_SPECS[id].startFrame), id).toBe(false);
    const times = (['drib_double_stepover_run', 'shot_overhead_fall_back', 'story_late_winner_slide', 'pass_slide_cross_byline'] as const).map((id) => {
      const spec = PITCH_SPRITE_ACTION_SPECS[id];
      const t0 = performance.now();
      for (let f = 0; f < spec.frameCount; f += 1) runner.ensureFrame?.(spec.startFrame + f);
      return performance.now() - t0;
    });
    expect(times.sort((a, b) => a - b)[1]).toBeLessThan(25);
    cache.dispose();
  });

  it('5. each body only where it belongs: touches, passes, shots, tackles, saves, celebrations', () => {
    expect(pickV13FirstTouch(touch({ base: 'chest_trap' }))).toBe('trap_chest_drop_forward');
    expect(pickV13FirstTouch(touch({ base: 'trap_directional_inside', speedMs: 6 }))).toBe('trap_inside_across_sprint');
    expect(pickV13FirstTouch(touch({ base: 'receive_trap', oppM: 9 }))).toBe('trap_two_touch_settle');
    expect(pickV13FirstTouch(touch({ base: 'turn_sole_drag_spin', oppM: 2, oppOnBack: true }))).toBe('trap_turn_press_roll');
    expect(pickV13FirstTouch(touch({ base: 'jog' }))).toBeNull();

    expect(pickV13Pass(pass({ base: 'backheel_pass', firstTime: true }))).toBe('pass_heel_flick_onetouch');
    expect(pickV13Pass(pass({ base: 'no_look_disguise_pass' }))).toBe('pass_no_look_slip');
    expect(pickV13Pass(pass({ speedMs: 5 }))).toBe('pass_run_stride_side');
    expect(pickV13Pass(pass({ distM: 26 }))).toBe('pass_instep_zip_line');
    expect(pickV13Pass(pass({ distM: 6 }))).toBe('pass_push_short_set');

    expect(pickV13Shot(shot({ penalty: true, penaltyCentre: true, dri: 86 }))).toBe('pk_panenka_dink');
    expect(pickV13Shot(shot({ penalty: true, dri: 60 }))).toBe('pk_power_runup');
    expect(pickV13Shot(shot({ distM: 5, tapIn: true }))).toBe('shot_empty_net_tap');
    expect(pickV13Shot(shot({ headed: true, strikeZ: 0.3, distM: 11 }))).toBe('shot_header_power_neck');
    expect(pickV13Shot(shot({ strikeZ: 0.2, offGoalDeg: 120 }))).toBe('shot_overhead_fall_back');
    // an ordinary strike from range with nothing special about it keeps the engine's own body
    expect(pickV13Shot(shot({ distM: 24 }))).toBeNull();
    // a rabona is a technician's, never a centre half's
    for (let u = 0; u < 1; u += 0.02) expect(pickV13Shot(shot({ dri: 60, u }))).not.toBe('shot_rabona_strike');

    expect(pickV13Tackle({ onMan: false, speedMs: 2, fromBehind: false, reachM: 1, depth: 0.5, u: 0.05 })).toBe('def_lane_stretch_cut');
    expect(pickV13Tackle({ onMan: true, speedMs: 6, fromBehind: true, reachM: 1, depth: 0.5, u: 0.05 })).toBe('def_recovery_slide_long');
    expect(pickV13Tackle({ onMan: true, speedMs: 1, fromBehind: false, reachM: 1, depth: 0.5, u: 0.05 })).toBe('def_poke_lunge_step');
    expect(pickV13Block(2, 6, 0.05)).toBe('def_block_hands_behind');
    expect(pickV13DefendingHeader(0.1, true, 0.1)).toBe('def_high_jump_cross_cut');
    expect(pickV13DefendingHeader(0.7, true, 0.1)).toBeNull();

    expect(pickV13Save(save({ base: 'gk_tip_over_bar' }))).toBe('gk_top_corner_onehand');
    expect(pickV13Save(save({ second: true }))).toBe('gk_double_save_scramble');
    expect(pickV13Save(save({ z: 0.3 }))).toBe('gk_top_corner_onehand');
    expect(pickV13Save(save({ base: 'gk_one_v_one_spread' }))).toBe('gk_spread_kneel_block');
    expect(pickV13KeeperDelivery('gk_throw_roll', 0.1)).toBe('gk_bowl_roll_long');
    expect(pickV13LiftedSkill('skill_sombrero', 90, 0.1)).toBe('drib_rainbow_flick');

    expect(pickV13Celebration({ role: 'scorer', minute: 88, lead: 1, u: 0.1 })).toBe('story_late_winner_slide');
    expect(pickV13Celebration({ role: 'scorer', minute: 20, lead: 3, u: 0.1 })).toBe('story_run_to_fans');
    expect(pickV13Celebration({ role: 'mate', minute: 20, lead: 1, u: 0.1 })).toBe('story_team_hug');
    // the share holds: the rest of the moments keep the body they had
    expect(pickV13Candidate([{ id: 'story_team_hug', w: 1 }], 0.7, 0.66)).toBeNull();
  });

  it('6. nothing here draws a random number: the bodies, the steps, the marks and the sounds are all read from the match', () => {
    for (const src of [motionDressV2Src, motionLibraryV2Src, gaitDressSrc, gaitFootLockSrc, impactFxSrc, contactSoundSrc]) {
      expect(src).not.toMatch(/Math\.random\(/);
      expect(src).not.toMatch(/nextSimRng\(/);
      expect(src).not.toMatch(/rngState/);
    }
  });

  it('7. in real matches every family is seen, no body owns the show, and gestures loop only where they should', () => {
    const counts = new Map<string, number>();
    const add = (s: PitchSimState) => {
      for (const src of [s.stats.motionDressCounts, s.stats.motionEmoteCounts]) {
        for (const [k, n] of Object.entries(src ?? {})) counts.set(k, (counts.get(k) ?? 0) + (n ?? 0));
      }
    };
    // drawn, not only put on: how long each one was on the screen at its longest, and any that vanished at once
    const longest = new Map<string, number>();
    const vanished: string[] = [];
    const view: MotionDrawView = { spriteAction: 'idle', spriteAnimTimer: 0, facingRight: true, vx: 0, vy: 0 };
    for (let i = 0; i < 10; i += 1) {
      const s = makeHalf(i, 'v1300-reach', { half: i % 2 === 0 ? 1 : 2 });
      let ticks = 0;
      const men = [...s.homeAgents, ...s.awayAgents];
      const on = men.map(() => ({ id: '', n: 0, pose: '' as string }));
      while (!s.completed && ticks < MAX_TICKS) {
        stepPitchSim(s, FIXED_DT);
        ticks += 1;
        men.forEach((a, k) => {
          const o = on[k];
          const body = a.motionVariant ? resolveMotionDrawView(a, view) : null;
          const id = body && isV13Motion(body.spriteAction) ? body.spriteAction : '';
          if (id !== o.id) {
            if (o.id && o.n < 3 && a.spriteAction === o.pose) vanished.push(`${o.id} over ${o.pose}`);
            on[k] = { id, n: 0, pose: a.spriteAction };
          }
          if (id) {
            on[k].n += 1;
            on[k].pose = a.spriteAction;
            longest.set(id, Math.max(longest.get(id) ?? 0, on[k].n));
          }
        });
      }
      expect(s.completed).toBe(true);
      add(s);
    }
    let total = 0;
    let seen = 0;
    for (const [name, ids] of Object.entries(V13_MOTION_FAMILIES)) {
      let n = 0;
      let kinds = 0;
      for (const id of ids) {
        const c = counts.get(id) ?? 0;
        n += c;
        if (c > 0 && (longest.get(id) ?? 0) >= 0.2 / FIXED_DT) kinds += 1;
      }
      expect(n, name).toBeGreaterThan(5);
      expect(kinds / ids.length, `${name} variety`).toBeGreaterThanOrEqual(0.4);
      total += n;
      seen += kinds;
    }
    // (one man in some 700 sets off in the very step his gesture began)
    expect(vanished.length, vanished.join()).toBeLessThanOrEqual(1);
    // ten halves already show most of the 115 for a fifth of a second or more (32 whole matches every one)
    expect(seen).toBeGreaterThanOrEqual(80);
    expect(total / 5).toBeGreaterThan(90);
    for (const id of V13_MOTION_IDS) expect((counts.get(id) ?? 0) / total, id).toBeLessThan(0.2);
    for (const id of V13_GESTURE_IDS) expect(PITCH_SPRITE_ACTION_SPECS[id].loop, id).toBe(V13_LOOP_GESTURES.has(id));
    // a body over a looped pose starts from its own beginning; a one-shot pose always restarts when it begins
    for (const id of LOOPED_DRESS_BASES) expect(PITCH_SPRITE_ACTION_SPECS[id].loop, id).toBe(true);
    for (const pose of ['side_trap_cushion', 'lateral_stretch_reach', 'quick_hop_adjust', 'receive_trap', 'dribble_cut'] as const) {
      const a = makeHalf(0, 'v1300-restart').homeAgents[5];
      a.spriteAction = 'jog';
      a.spriteAnimTimer = 7;
      setAgentPose(a, pose, 0.3);
      expect(a.spriteAnimTimer, pose).toBe(0);
    }
  }, 240_000);

  it('8. render-only: with the bodies, gestures and steps on or off the match is the same to the last digit', () => {
    const run = (seedIdx: number, on: boolean) => {
      MOTION_DRESS_CONFIG.enabled = on;
      MOTION_EMOTE_CONFIG.enabled = on;
      GAIT_DRESS_CONFIG.enabled = on;
      try {
        const s = makeHalf(seedIdx, 'v1300-parity');
        const trace: number[] = [];
        let ticks = 0;
        while (!s.completed && ticks < MAX_TICKS) {
          stepPitchSim(s, FIXED_DT);
          ticks += 1;
          if (ticks % 15 === 0) trace.push(s.ball.x, s.ball.y, s.ball.z, ...s.homeAgents.map((a) => a.x), ...s.awayAgents.map((a) => a.y));
        }
        const { motionDressCounts, motionEmoteCounts, ...rest } = s.stats;
        return {
          trace,
          rng: s.rngState,
          score: [s.homeGoalsLive, s.awayGoalsLive, ticks],
          stats: JSON.stringify(rest),
          events: JSON.stringify(s.liveEvents),
          poses: JSON.stringify([...s.homeAgents, ...s.awayAgents].map((a) => [a.x, a.y, a.spriteAction, a.spriteAnimTimer])),
          dressed: Object.keys({ ...motionDressCounts, ...motionEmoteCounts }).length,
        };
      } finally {
        MOTION_DRESS_CONFIG.enabled = true;
        MOTION_EMOTE_CONFIG.enabled = true;
        GAIT_DRESS_CONFIG.enabled = true;
      }
    };
    for (const seedIdx of [2, 5]) {
      const on = run(seedIdx, true);
      const off = run(seedIdx, false);
      expect(on.dressed).toBeGreaterThan(20);
      expect(off.dressed).toBe(0);
      expect({ ...on, dressed: 0 }).toEqual({ ...off, dressed: 0 });
    }
  }, 240_000);

  it('9. a man sent on - at the break or in the middle of a half - bounces on his toes, ready, once', () => {
    for (const mid of [false, true]) {
      const s = makeHalf(4, 'v1300-sub', { half: 2 });
      const seen = new Set<number>();
      const view: MotionDrawView = { spriteAction: 'idle', spriteAnimTimer: 0, facingRight: true, vx: 0, vy: 0 };
      const sub = s.homeAgents[9];
      if (!mid) sub.profile = { ...sub.profile, enteredAtMinute: 45 };
      for (let t = 0; t < 60 * 40 && !s.completed; t += 1) {
        if (mid && t === 300) sub.profile = { ...sub.profile, enteredAtMinute: Math.floor(s.matchMinuteFloat) };
        stepPitchSim(s, FIXED_DT);
        for (const a of s.homeAgents) if (resolveMotionDrawView(a, view)?.spriteAction === 'story_sub_on_ready_hop') seen.add(a.slotIndex);
      }
      expect([...seen], mid ? 'mid-half' : 'at the break').toEqual([9]);
      expect(s.stats.motionEmoteCounts?.story_sub_on_ready_hop).toBe(1);
    }
  });
});
