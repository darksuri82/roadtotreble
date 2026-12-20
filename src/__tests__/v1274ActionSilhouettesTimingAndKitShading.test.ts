import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED, isInReleaseWindow } from './releaseWindow';
import rigSrc from '../engine/pitchSdSpriteRig.ts?raw';
import spritesSrc from '../engine/pitchPixelSprites.ts?raw';
import simEngineSrc from '../engine/pitchSimEngine.ts?raw';
import skillPhysicsSrc from '../engine/pitchSkillBallPhysics.ts?raw';
import liveResolveSrc from '../engine/pitchLiveResolve.ts?raw';
import {
  GAIT_FOOT_LOCK_ACTIONS,
  PITCH_ACTION_KEYFRAME_FX,
  PITCH_ACTION_KEY_FRAMES,
  PITCH_ACTION_STRIKE_FRAME,
  PITCH_SKILL_BODY_TOUCH_FRAMES,
  PITCH_SKILL_SPIN_FACING_HOLD,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_STRIKE_HOLD_FRAMES,
  hashPixelGrid,
  isSkillBodyAction,
  poseForFrameView,
  resolveSdCharacterSpec,
  resolveSkillBodyFrame,
  resolveSkillBodyTimedFrame,
  resolveSkillSpinFrame,
  resolveStrikeFrameShares,
  resolveStrikeTimedFrame,
} from '../engine/pitchPixelSprites';
import { SD_ACTION_AMPLIFY, SD_ACTION_POSES, amplifySdPose, renderSdCharacterFrame } from '../engine/pitchSdSpriteRig';
import type { SdPose } from '../engine/pitchSdSpriteRig';
import { SKILL_MOVE_CATALOG, SKILL_TOUCH_BEATS } from '../engine/pitchSkillBallPhysics';
import { makePlayerAppearance } from '../types/appearance';
import type { PitchSpriteAction } from '../engine/pitchSimTypes';

/** The actions the v12.74 brief names, family by family (running and duels to keepers and celebrations). */
const BRIEF_ACTIONS: readonly PitchSpriteAction[] = [
  'jog', 'knock_on_sprint', 'jostle_sprint',
  'skill_feint', 'skill_elastico', 'skill_croqueta', 'skill_spin', 'skill_cruyff', 'skill_stepover',
  'escape_spin_turn', 'escape_sole_pivot_turn', 'escape_outside_hook', 'escape_la_pausa',
  'mastery_shoulder_drop', 'mastery_magnet_touch', 'mastery_slalom_shift', 'mastery_rhythm_stepover',
  'first_time_flick', 'backheel_pass', 'dummy_leave', 'pass_rabona', 'outside_boot_through', 'pass_trivela',
  'power_kick', 'volley_kick', 'shot_scissors_volley', 'shot_bicycle_kick', 'header_jump',
  'slide_tackle', 'block_lunge', 'gk_dive_catch', 'celebrate', 'celebrate_knee_slide',
  'receive_trap', 'chest_trap', 'trap_thigh',
];

/** Contact one-shots whose key frame is the contact pose itself rather than an FX cue frame. */
const CONTACT_WITHOUT_FX_CUE: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>(['block_lunge', 'wall_jump_block']);

function components(g: { w: number; h: number; get(x: number, y: number): string | null }): number {
  const seen = new Uint8Array(g.w * g.h);
  let n = 0;
  for (let y = 0; y < g.h; y += 1) {
    for (let x = 0; x < g.w; x += 1) {
      if (!g.get(x, y) || seen[y * g.w + x]) continue;
      n += 1;
      const stack = [[x, y]];
      seen[y * g.w + x] = 1;
      while (stack.length) {
        const [cx, cy] = stack.pop() as number[];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= g.w || ny >= g.h) continue;
          if (!g.get(nx, ny) || seen[ny * g.w + nx]) continue;
          seen[ny * g.w + nx] = 1;
          stack.push([nx, ny]);
        }
      }
    }
  }
  return n;
}

function sweepFrames(read: (p: number) => number, steps = 1000): number[] {
  const out: number[] = [];
  for (let i = 0; i <= steps; i += 1) out.push(read(i / steps));
  return out;
}

const BASE_POSE: SdPose = {
  yaw: 20,
  headYaw: 50,
  pitch: 10,
  torsoYaw: 8,
  legR: { hip: 40, knee: 30, ab: 6 },
  legL: { hip: -20, knee: 20, ab: 6 },
  armR: { sh: 50, el: 40, ab: 40 },
  armL: { sh: -30, el: 30, ab: 40 },
};

describe('v12.74 action silhouettes (render only)', () => {
  it('1. every family of the brief is amplified, the gaits keep their foot-locked legs, joints stay in range', () => {
    for (const action of BRIEF_ACTIONS) expect(SD_ACTION_AMPLIFY[action], action).toBeDefined();
    for (const [action, gains] of Object.entries(SD_ACTION_AMPLIFY) as [PitchSpriteAction, NonNullable<(typeof SD_ACTION_AMPLIFY)[PitchSpriteAction]>][]) {
      expect(Math.max(gains.leg, gains.knee, gains.arm, gains.lean, gains.twist, gains.split ?? 1), action).toBeGreaterThan(1);
      if (GAIT_FOOT_LOCK_ACTIONS.includes(action)) {
        expect(gains.leg, action).toBe(1);
        expect(gains.knee, action).toBe(1);
      }
      for (const p of SD_ACTION_POSES[action]) {
        for (const leg of [p.legR, p.legL]) {
          expect(leg.hip).toBeGreaterThanOrEqual(-120);
          expect(leg.hip).toBeLessThanOrEqual(130);
          expect(leg.knee).toBeGreaterThanOrEqual(0);
          expect(leg.knee).toBeLessThanOrEqual(150);
        }
        for (const arm of [p.armR, p.armL]) expect(Math.abs(arm.sh)).toBeLessThanOrEqual(190);
      }
    }
  });

  it('2. the amplifier: bolder lean and scissor, side-on arms fold out of the camera, raised arms never fold back', () => {
    const g = { leg: 1.3, knee: 1.2, arm: 1.3, spread: 1, lean: 1.3, twist: 1.3, split: 1.6, elbow: 0.6, sideArmAb: 0.5 };
    const side = amplifySdPose(BASE_POSE, g, true);
    expect(side.pitch).toBeCloseTo(13, 6);
    expect(side.torsoYaw).toBeCloseTo(10.4, 6);
    expect(side.legR.hip).toBeCloseTo(52, 6);
    // the front / back split widens (80 -> 128 deg apart), each arm capped at 110
    expect(side.armR.sh - side.armL.sh).toBeGreaterThan(BASE_POSE.armR.sh - BASE_POSE.armL.sh + 30);
    expect(Math.abs(side.armR.sh)).toBeLessThanOrEqual(110);
    expect(Math.abs(side.armL.sh)).toBeLessThanOrEqual(110);
    expect(side.armR.el).toBeLessThan(BASE_POSE.armR.el);
    expect(side.armR.ab).toBeCloseTo(20, 6);
    // not side-on: the spread stays
    expect(amplifySdPose(BASE_POSE, g, false).armR.ab).toBeCloseTo(40, 6);
    // an arm authored overhead is not folded behind the head
    const up = amplifySdPose({ ...BASE_POSE, armR: { sh: 160, el: 20 }, armL: { sh: 150, el: 20 } }, g, true);
    expect(up.armR.sh).toBeGreaterThanOrEqual(155);
    expect(up.armR.sh).toBeLessThanOrEqual(176);
    // identity gains change nothing
    const same = amplifySdPose(BASE_POSE, { leg: 1, knee: 1, arm: 1, spread: 1, lean: 1, twist: 1 });
    expect(same.pitch).toBe(BASE_POSE.pitch);
    expect(same.legR).toBe(BASE_POSE.legR);
    expect(same.armR.sh).toBeCloseTo(BASE_POSE.armR.sh, 9);
    expect(same.armL.ab).toBeCloseTo(BASE_POSE.armL.ab ?? 0, 9);
  });

  it('3. every amplified frame stays one piece, inside the cell and distinct from its neighbour', { timeout: 120_000 }, () => {
    for (const look of [makePlayerAppearance('M', 3, 'short_neat', 'dark_brown', 'normal'), makePlayerAppearance('L', 5, 'afro', 'black', 'normal')]) {
      const spec = resolveSdCharacterSpec({ appearance: look, kitPrimary: '#c8102e', kitSecondary: '#f8fafc', isGk: false, playerId: 'v1274-ref' });
      for (const action of Object.keys(SD_ACTION_AMPLIFY) as PitchSpriteAction[]) {
        const s = PITCH_SPRITE_ACTION_SPECS[action];
        const hashes: number[] = [];
        for (let f = 0; f < s.frameCount; f += 1) {
          const info = renderSdCharacterFrame(spec, poseForFrameView(s.startFrame + f, 0));
          expect(info.clippedPixels, `${look.height} ${action}#${f}`).toBe(0);
          expect(components(info.grid), `${look.height} ${action}#${f}`).toBe(1);
          hashes.push(hashPixelGrid(info.grid));
        }
        for (let f = 1; f < hashes.length; f += 1) expect(hashes[f], `${action} ${f - 1} -> ${f}`).not.toBe(hashes[f - 1]);
      }
    }
  });

  it('4. skill bodies: every touch beat lands on the same frame as before, the touch pose holds, the in-betweens snap', () => {
    for (const [id, move] of Object.entries(SKILL_MOVE_CATALOG)) {
      const action = move.spritePose;
      if (action === 'skill_spin') continue;
      const n = PITCH_SPRITE_ACTION_SPECS[action].frameCount;
      const keys = PITCH_SKILL_BODY_TOUCH_FRAMES[action];
      expect(keys, action).toBeDefined();
      for (const beat of SKILL_TOUCH_BEATS[id as keyof typeof SKILL_TOUCH_BEATS]) {
        const before = resolveSkillBodyFrame(beat, n);
        expect(resolveSkillBodyTimedFrame(action, beat), `${id} @${beat}`).toBe(before);
        expect(resolveSkillBodyTimedFrame(action, beat + 0.004), `${id} @${beat}+`).toBe(resolveSkillBodyFrame(beat + 0.004, n));
        expect(keys).toContain(before);
      }
      const shares = resolveStrikeFrameShares(action);
      expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
      for (let ki = 0; ki < (keys ?? []).length; ki += 1) {
        const k = (keys ?? [])[ki];
        const next = ki + 1 < (keys ?? []).length ? (keys ?? [])[ki + 1] : n;
        if (next - k >= 2) expect(shares[k] * n, `${action} key ${k}`).toBeGreaterThanOrEqual(1.45 - 1e-9);
      }
      const frames = sweepFrames((p) => resolveSkillBodyTimedFrame(action, p * 0.831));
      for (let i = 1; i < frames.length; i += 1) expect(frames[i]).toBeGreaterThanOrEqual(frames[i - 1]);
      expect(new Set(frames).size, action).toBe(n);
    }
    expect(Object.keys(PITCH_SKILL_BODY_TOUCH_FRAMES)).toHaveLength(13);
    for (const action of Object.keys(PITCH_SKILL_BODY_TOUCH_FRAMES) as PitchSpriteAction[]) expect(isSkillBodyAction(action)).toBe(true);
  });

  it('5. the Marseille spin holds its square-on facings, every yaw still plays', () => {
    expect(PITCH_SKILL_SPIN_FACING_HOLD).toBeGreaterThan(0.5);
    const at = (s2: number) => resolveSkillSpinFrame({ stage: 'choreography', progress: 0.22 + s2 * 0.52 });
    const counts: number[] = Array.from({ length: 8 }, () => 0);
    for (let i = 0; i < 4000; i += 1) counts[at(i / 4000)] += 1;
    for (let f = 0; f < 8; f += 1) expect(counts[f], `frame ${f}`).toBeGreaterThan(0);
    for (let f = 0; f < 8; f += 2) expect(counts[f]).toBeGreaterThan(counts[f + 1]);
    // the square-on frames start where the even split put them
    for (const pair of [1, 2, 3]) {
      expect(at(pair * 0.25 + 1e-6)).toBe(pair * 2);
      expect(at(pair * 0.25 - 1e-6)).toBe(pair * 2 - 1);
    }
    expect(resolveSkillSpinFrame({ stage: 'setup', progress: 0.1 })).toBe(0);
    expect(resolveSkillSpinFrame({ stage: 'exit', progress: 0.9 })).toBe(0);
  });

  it('6. 37 contact one-shots (traps, mastery, escapes, slide, block, knee slide) take the hold, contact on its old moment', () => {
    const contact = (Object.keys(PITCH_ACTION_KEY_FRAMES) as PitchSpriteAction[]).filter(
      (a) => PITCH_ACTION_STRIKE_FRAME[a] === undefined && !isSkillBodyAction(a),
    );
    expect(contact).toHaveLength(65); // v12.76 +7 (shoulder bump and six escape reads; the chip over a tackle is a strike); v12.85 +21 (the library's traps, carries, shields and standing tackles)
    for (const a of ['receive_trap', 'chest_trap', 'trap_thigh', 'dummy_leave', 'slide_tackle', 'block_lunge', 'mastery_shoulder_drop', 'escape_spin_turn', 'celebrate_knee_slide'] as const) {
      expect(contact).toContain(a);
    }
    for (const a of ['throw_in', 'long_throw_in', 'foul_get_up', 'gk_getup_with_ball'] as const) expect(PITCH_ACTION_KEY_FRAMES[a]).toBeUndefined();
    for (const action of contact) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      expect(spec.loop, action).toBe(false);
      const n = spec.frameCount;
      const keys = PITCH_ACTION_KEY_FRAMES[action] ?? [];
      for (const k of keys) {
        expect(resolveStrikeTimedFrame(action, k / n + 1e-6), `${action} key ${k}`).toBe(k);
        if (k > 0) expect(resolveStrikeTimedFrame(action, k / n - 1e-6), `${action} key ${k}`).toBe(k - 1);
      }
      const first = keys[0];
      const next = keys.length > 1 ? keys[1] : n;
      if (next - first >= 2) expect(resolveStrikeFrameShares(action)[first] * n).toBeGreaterThanOrEqual(1.45 - 1e-9);
      const frames = sweepFrames((p) => resolveStrikeTimedFrame(action, p));
      for (let i = 1; i < frames.length; i += 1) expect(frames[i]).toBeGreaterThanOrEqual(frames[i - 1]);
      expect(new Set(frames).size, action).toBe(n);
      if (!CONTACT_WITHOUT_FX_CUE.has(action)) {
        const cueFrames = (PITCH_ACTION_KEYFRAME_FX[action] ?? []).map((c) => c.frame);
        expect(keys.some((k) => cueFrames.includes(k)), action).toBe(true);
      }
    }
    // the v12.73 strike shares are unchanged by the shared helper
    const pk = resolveStrikeFrameShares('power_kick');
    expect(pk[PITCH_ACTION_STRIKE_FRAME.power_kick as number] * 8).toBeCloseTo(PITCH_STRIKE_HOLD_FRAMES, 9);
  });

  it('7. three-step cel shading: the near shorts, socks and sleeves carry a lit edge', () => {
    const spec = resolveSdCharacterSpec({
      appearance: makePlayerAppearance('M', 3, 'short_neat', 'dark_brown', 'normal'),
      kitPrimary: '#166534',
      kitSecondary: '#f8fafc',
      isGk: false,
      playerId: 'v1274-shade',
    });
    const pal = spec.palette;
    for (const action of ['idle', 'jog', 'power_kick'] as const) {
      const s = PITCH_SPRITE_ACTION_SPECS[action];
      const counts = new Map<string, number>();
      for (let f = 0; f < s.frameCount; f += 1) {
        const g = renderSdCharacterFrame(spec, poseForFrameView(s.startFrame + f, 0)).grid;
        for (let y = 0; y < g.h; y += 1) {
          for (let x = 0; x < g.w; x += 1) {
            const c = g.get(x, y);
            if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
          }
        }
      }
      for (const ramp of [pal.shorts, pal.sock, pal.shirt]) {
        expect(counts.get(ramp.hi) ?? 0, `${action} hi ${ramp.hi}`).toBeGreaterThan(0);
        expect(counts.get(ramp.base) ?? 0, `${action} base ${ramp.base}`).toBeGreaterThan(0);
        expect(counts.get(ramp.sh) ?? 0, `${action} sh ${ramp.sh}`).toBeGreaterThan(0);
      }
    }
    expect(rigSrc).toContain('}, undefined, !far);');
  });

  it('8. render only: no randomness, and the sim never reads the amplifier or the frame timing', () => {
    for (const src of [rigSrc, spritesSrc]) expect(src).not.toMatch(/Math\.random\(/);
    for (const src of [simEngineSrc, skillPhysicsSrc, liveResolveSrc]) {
      expect(src).not.toMatch(/SD_ACTION_AMPLIFY|amplifySdPose|resolveSkillBodyTimedFrame|resolveStrikeTimedFrame|PITCH_ACTION_KEY_FRAMES/);
    }
  });

  it('9. patch notes, What\'s New window, guide and tutorial card', () => {
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.74.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.73.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    expect(whatsNewSrc.includes('version="v12.74.0"')).toBe(isInReleaseWindow('v12.74.0'));
    expect(whatsNewSrc).not.toContain('version="v12.69.0"'); // rolled off with v12.74.0
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    const note = [PATCH_NOTES[idx].codename, PATCH_NOTES[idx].summary, ...PATCH_NOTES[idx].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b/);
    for (const label of ['엘라스티코', '라 크로케타', '마르세유', '트래핑', '볼 마스터리', '슬라이딩', '블록', '어깨', '3단계', '발 미끄러짐']) {
      expect(note).toContain(label);
    }
    expect(systemGuideSrc).toContain('전 동작 실루엣 · 터치 멈춤 · 유니폼 명암 (v12.74)');
    const card = tutorialSrc.slice(tutorialSrc.indexOf('v12.74.0: 전 동작 실루엣'), tutorialSrc.indexOf('v12.73.0: 선수 · 감독 도트'));
    expect(card.length).toBeGreaterThan(300);
    expect(card).toMatch(/sm:col-span-6/);
    expect(card).toContain('V1274_ACTIONS');
    expect(card).not.toMatch(/\bAI\b|봇|컴퓨터/);
    for (const src of [whatsNewSrc, card]) expect(src).not.toMatch(/backdrop-blur|zoom:/);
  });
});
