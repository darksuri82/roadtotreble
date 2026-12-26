import { describe, expect, it } from 'vitest';
import { PITCH_ACTION_KEY_FRAMES, PITCH_SPRITE_ACTION_SPECS, poseForFrameView } from '../engine/pitchPixelSprites';
import type { PitchSpriteAction } from '../engine/pitchSimTypes';
import { computePoseAnchors, SD_ACTION_POSES, SD_TIER_METRICS } from '../engine/pitchSdSpriteRig';

const joints = (action: PitchSpriteAction, frame: number) =>
  computePoseAnchors(poseForFrameView(PITCH_SPRITE_ACTION_SPECS[action].startFrame + frame, 0), SD_TIER_METRICS.M);
const key = (action: PitchSpriteAction): number => PITCH_ACTION_KEY_FRAMES[action]![0];
const headAhead = (action: PitchSpriteAction, frame: number): number => {
  const a = joints(action, frame);
  return a.headCenter.x - a.pelvis.x;
};

describe('v15.1.0 headers, saves and tricks are staged so that they read', () => {
  it('1. a header is arched back and snapped forward through the ball, the arms torn back with it', () => {
    for (const action of ['header_jump', 'shot_header_downward', 'clearance_header_power', 'shot_glancing_header', 'shot_header_power_neck', 'knockdown_header', 'def_high_jump_cross_cut'] as const) {
      const c = key(action);
      // a glancing one is a turn of the head more than a throw of it
      expect(headAhead(action, c) - headAhead(action, c - 1), action).toBeGreaterThan(action === 'shot_glancing_header' ? 5 : 9);
      expect(headAhead(action, c - 1), `${action} arch`).toBeLessThan(0);
      const strike = joints(action, c);
      expect(Math.min(strike.handR.x, strike.handL.x) - strike.neck.x, `${action} arms`).toBeLessThan(-8);
    }
  });

  it('2. the gloves go a long way past the shoulders in a save, and the hands are low when he is set', () => {
    for (const action of ['gk_strong_parry', 'gk_fingertip_post', 'gk_tip_over_bar', 'gk_double_punch', 'gk_punch_clear', 'gk_high_claim', 'gk_reflex_block', 'gk_starfish_jump'] as const) {
      const a = joints(action, key(action));
      const reach = Math.max(Math.hypot(a.handR.x - a.shoulderR.x, a.handR.y - a.shoulderR.y), Math.hypot(a.handL.x - a.shoulderL.x, a.handL.y - a.shoulderL.y));
      expect(reach, action).toBeGreaterThan(12);
    }
    for (let i = 0; i < PITCH_SPRITE_ACTION_SPECS.gk_ready.frameCount; i += 1) {
      const a = joints('gk_ready', i);
      expect(a.handR.y).toBeGreaterThan(a.shoulderR.y + 3);
      expect(a.handL.y).toBeGreaterThan(a.shoulderL.y + 3);
    }
  });

  it('3. a man in the wall keeps his hands in front of him until he comes down', () => {
    // from the crouch to the top of the jump; on the way down his arms go out for balance
    for (let i = 0; i <= key('wall_jump_block'); i += 1) {
      const a = joints('wall_jump_block', i);
      expect(Math.abs(a.handR.x - a.pelvis.x)).toBeLessThan(9);
      expect(Math.abs(a.handL.x - a.pelvis.x)).toBeLessThan(9);
      expect(Math.min(a.handR.y, a.handL.y)).toBeGreaterThan(a.neck.y);
    }
  });

  it('4. with the ball at his feet the forearms are off the chest and no stride is a sit-down split', () => {
    const seen: string[] = [];
    for (const action of Object.keys(SD_ACTION_POSES) as PitchSpriteAction[]) {
      if (!/^(trap_(directional|outside|thigh$|sole)|drib_|skill_|escape_|mastery_)/.test(action)) continue;
      if (action === 'escape_deep_shield' || action === 'drib_corner_shield_turn') continue;
      seen.push(action);
      for (const p of SD_ACTION_POSES[action]) {
        if (Math.abs(p.pitch) > 44) continue;
        expect(Math.abs(p.legR.hip - p.legL.hip), action).toBeLessThanOrEqual(98.01);
        expect(Math.max(p.armR.el, p.armL.el), action).toBeLessThanOrEqual(46);
        expect(Math.min(p.armR.ab ?? 0, p.armL.ab ?? 0), action).toBeGreaterThanOrEqual(34);
      }
    }
    expect(seen.length).toBeGreaterThan(50);
  });
});
