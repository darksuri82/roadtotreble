import { describe, expect, it } from 'vitest';
import {
  PITCH_ACTION_STRIKE_FRAME,
  PITCH_SPRITE_ACTION_SPECS,
  poseForFrameView,
  resolveAgentSpriteFrame,
  resolveMotionKeyStartTimer,
  resolveStruckTimer,
} from '../engine/pitchPixelSprites';
import type { PitchSpriteAction } from '../engine/pitchSimTypes';
import { computePoseAnchors, SD_TIER_METRICS } from '../engine/pitchSdSpriteRig';

const joints = (action: PitchSpriteAction, frame: number) =>
  computePoseAnchors(poseForFrameView(PITCH_SPRITE_ACTION_SPECS[action].startFrame + frame, 0), SD_TIER_METRICS.M);

const KICKS: readonly PitchSpriteAction[] = [
  'pass_kick', 'power_kick', 'shot_power_laces', 'shot_low_drive_laces', 'shot_finesse_curl', 'shot_side_foot_place',
  'pass_driven_diagonal', 'pass_lofted_long', 'pass_early_cross', 'clearance_hoof_volley', 'gk_goal_kick_drive', 'fk_curl_strike_runup',
];
const SLIDES: readonly PitchSpriteAction[] = [
  'slide_tackle', 'def_recovery_slide_long', 'def_slide_hook_sweep', 'foul_late_challenge', 'block_lunge', 'pass_sliding_save',
  'pass_slide_cross_byline', 'trap_sliding_toe_rescue', 'shot_stretch_slide_finish',
];

describe('v15.0 the kicks and the slides are staged clear of the body', () => {
  it('1. a kick is wound up behind him and struck well out in front', () => {
    for (const action of KICKS) {
      const c = PITCH_ACTION_STRIKE_FRAME[action]!;
      const strike = joints(action, c);
      expect(strike.toeR.x - strike.pelvis.x, `${action} strike`).toBeGreaterThan(11);
      const over = joints(action, c + 1);
      expect(over.toeR.x - over.pelvis.x, `${action} through`).toBeGreaterThan(13.5);
      const back = Math.min(...[c - 2, c - 1].filter((i) => i >= 0).map((i) => joints(action, i).toeR.x - joints(action, i).pelvis.x));
      expect(back, `${action} back`).toBeLessThan(-12);
    }
  });

  it('2. a volley swings level through the ball, the trunk laid back and the arms apart', () => {
    for (const action of ['volley_kick', 'shot_side_volley', 'shot_diving_volley'] as const) {
      const a = joints(action, PITCH_ACTION_STRIKE_FRAME[action]!);
      expect(a.toeR.x - a.pelvis.x, action).toBeGreaterThan(17);
      expect(Math.abs(a.ankleR.y - a.hipR.y), action).toBeLessThan(6);
      expect(a.neck.x, action).toBeLessThan(a.pelvis.x - 5);
      expect(a.handL.x - a.handR.x, action).toBeGreaterThan(14);
    }
  });

  it('3. a slide is sat on the grass: one leg long, a hand down, the head over the shoulders', () => {
    for (const action of SLIDES) {
      const n = PITCH_SPRITE_ACTION_SPECS[action].frameCount;
      const laid = Array.from({ length: n }, (_, i) => joints(action, i)).filter((a) => a.toeR.x - a.pelvis.x > 17.5);
      expect(laid.length, action).toBeGreaterThanOrEqual(2);
      const deepest = laid.reduce((a, b) => (b.neck.x - b.pelvis.x < a.neck.x - a.pelvis.x ? b : a));
      const ground = Math.max(deepest.heelR.y, deepest.toeR.y, deepest.heelL.y, deepest.toeL.y);
      expect(ground - deepest.pelvis.y, `${action} seat`).toBeLessThan(8);
      expect(ground - deepest.handR.y, `${action} hand`).toBeLessThan(6);
      expect(Math.abs(deepest.headCenter.x - deepest.neck.x), `${action} head`).toBeLessThan(3);
    }
  });
});

describe('v15.0 the boot is on the ball as the ball leaves', () => {
  const frameAt = (action: PitchSpriteAction, timer: number) =>
    resolveAgentSpriteFrame({ spriteAction: action, spriteAnimTimer: timer, facingRight: true }, 1).localFrame;
  const strikes = (Object.keys(PITCH_ACTION_STRIKE_FRAME) as PitchSpriteAction[]).filter((a) => resolveMotionKeyStartTimer(a) > 0);

  it('4. a strip that had just begun is drawn from its contact, never runs back, and ends when it would have', () => {
    expect(strikes.length).toBeGreaterThan(60);
    for (const action of strikes) {
      const contact = frameAt(action, resolveMotionKeyStartTimer(action) + 1e-4);
      expect(frameAt(action, resolveStruckTimer(action, 0, 0)), action).toBe(contact);
      const end = PITCH_SPRITE_ACTION_SPECS[action].durationSec * 1.4;
      let last = 0;
      for (let t = 0; t <= end; t += end / 40) {
        const now = resolveStruckTimer(action, t, 0);
        expect(now, action).toBeGreaterThanOrEqual(last);
        expect(now, action).toBeGreaterThanOrEqual(Math.min(t, end) - 1e-6);
        last = now;
      }
      expect(resolveStruckTimer(action, end + 0.1, 0)).toBe(end + 0.1);
    }
  });

  it('5. a run-up timed to the kick keeps its clock', () => {
    const at = resolveMotionKeyStartTimer('power_kick');
    expect(resolveStruckTimer('power_kick', at + 0.05, at + 0.01)).toBe(at + 0.05);
    expect(resolveStruckTimer('idle', 0.3, 0.1)).toBe(0.3);
  });
});
