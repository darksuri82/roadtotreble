import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import pitchMatchSrc from '../components/league/PitchMatch2D.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED, isInReleaseWindow } from './releaseWindow';
import rigSrc from '../engine/pitchSdSpriteRig.ts?raw';
import spritesSrc from '../engine/pitchPixelSprites.ts?raw';
import simEngineSrc from '../engine/pitchSimEngine.ts?raw';
import skillPhysicsSrc from '../engine/pitchSkillBallPhysics.ts?raw';
import liveResolveSrc from '../engine/pitchLiveResolve.ts?raw';
import {
  PITCH_ACTION_KEYFRAME_FX,
  PITCH_ACTION_KEY_FRAMES,
  PITCH_ACTION_STRIKE_FRAME,
  PITCH_FAST_MIN_INBETWEEN_FRAMES,
  PITCH_KICK_SMEAR_RADIUS_MULT,
  PITCH_SKILL_BODY_TOUCH_FRAMES,
  PITCH_SKILL_SPIN_FACING_HOLD,
  PITCH_SKILL_SPIN_FACING_HOLD_FAST,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_STRIKE_HOLD_FRAMES,
  PITCH_STRIKE_HOLD_FRAMES_FAST,
  PitchFxPool,
  hashPixelGrid,
  measureGaitFootTravel,
  poseForFrameView,
  resolveAgentSpriteFrame,
  resolveSdCharacterSpec,
  resolveSkillSpinFrame,
  resolveStrikeFrameShares,
  resolveStrikeTimedFrame,
} from '../engine/pitchPixelSprites';
import {
  SD_ACTION_POSES,
  SD_GAIT_HIP_SCALE,
  SD_GAIT_OPEN_HIP_SCALE,
  SD_TIER_METRICS,
  amplifySdPose,
  computePoseAnchors,
  renderSdCharacterFrame,
} from '../engine/pitchSdSpriteRig';
import type { SdPose } from '../engine/pitchSdSpriteRig';
import { PITCH_STRIDE_LENGTHS } from '../engine/pitchSimTypes';
import type { PitchSpriteAction } from '../engine/pitchSimTypes';
import { makePlayerAppearance } from '../types/appearance';
import { resolveImpactHitstopSec } from '../engine/pitchImpactFx';

/** The open-field runs whose legs swing wider in v12.75 and the planted-foot share each kept (v12.74). */
const OPEN_GAITS = {
  jog: { stride: 0.0311, contact: 0.788 },
  sprint: { stride: 0.0387, contact: 0.878 },
  knock_on_sprint: { stride: 0.0398, contact: 0.864 },
  chase_sprint: { stride: 0.0349, contact: 0.844 },
  jostle_sprint: { stride: 0.0328, contact: 0.805 },
} as const;

/** The dedicated skill bodies that had no touch FX before v12.75 (the Marseille spin keeps its own). */
const BODY_SKILLS_WITH_NEW_FX: readonly PitchSpriteAction[] = [
  'skill_croqueta', 'skill_elastico', 'skill_stepover', 'skill_feint', 'skill_cruyff', 'skill_nutmeg', 'skill_sombrero',
];

/** Every strip whose authored keys or gait swing changed in v12.75. */
const CHANGED_ACTIONS: readonly PitchSpriteAction[] = [
  'jog', 'sprint', 'knock_on_sprint', 'chase_sprint', 'jostle_sprint',
  'power_kick', 'gk_dive', 'gk_dive_catch', 'celebrate_knee_slide', 'header_jump', 'skill_croqueta', 'escape_spin_turn',
];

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

function sweepFrames(read: (p: number) => number, steps = 2000): number[] {
  const out: number[] = [];
  for (let i = 0; i <= steps; i += 1) out.push(read(i / steps));
  return out;
}

const M = SD_TIER_METRICS.M;

describe('v12.75 wider strides, re-measured (render only)', () => {
  it('1. the open-field runs swing wider and their strides were re-measured: the planted foot keeps its share', () => {
    for (const [action, ref] of Object.entries(OPEN_GAITS) as [keyof typeof OPEN_GAITS, (typeof OPEN_GAITS)[keyof typeof OPEN_GAITS]][]) {
      expect(PITCH_STRIDE_LENGTHS[action], action).toBeCloseTo(ref.stride, 6);
      const { travel, strideWorldPx } = measureGaitFootTravel(action);
      const contact = travel.reduce<number>((s, t) => s + (t ?? 0), 0) / strideWorldPx;
      expect(contact, action).toBeGreaterThan(ref.contact - 0.012);
      expect(contact, action).toBeLessThan(ref.contact + 0.012);
      expect(contact, action).toBeLessThanOrEqual(0.93);
    }
    // jog +21%, sprint +19% on v12.74 (0.0256 / 0.0324)
    expect(PITCH_STRIDE_LENGTHS.jog / 0.0256).toBeGreaterThan(1.2);
    expect(PITCH_STRIDE_LENGTHS.sprint / 0.0324).toBeGreaterThan(1.18);
    // the dribble keeps its stride: the ball's touch interval is read off it
    expect(PITCH_STRIDE_LENGTHS.dribble_run).toBeCloseTo(0.0268, 6);
    expect(PITCH_STRIDE_LENGTHS.knock_on_sprint).toBeGreaterThan(PITCH_STRIDE_LENGTHS.sprint);
    expect(PITCH_STRIDE_LENGTHS.sprint).toBeGreaterThan(PITCH_STRIDE_LENGTHS.dribble_sprint);
  });

  it('2. the wider swing is one table: open runs above the base scale (v13.0: the legs are then solved from the planted boot)', () => {
    for (const [action, scale] of Object.entries(SD_GAIT_OPEN_HIP_SCALE) as [PitchSpriteAction, number][]) {
      expect(scale, action).toBeGreaterThan(SD_GAIT_HIP_SCALE);
    }
    expect(SD_GAIT_OPEN_HIP_SCALE.jog).toBe(1.16);
  });
});

describe('v12.75 arms and reach (render only)', () => {
  it('3. the power shot flings both arms clear of the torso through the strike and the follow-through', () => {
    for (const k of [3, 4, 5]) {
      const a = computePoseAnchors(SD_ACTION_POSES.power_kick[k], M);
      for (const hand of [a.handR, a.handL]) {
        expect(Math.abs(hand.x - a.torsoCenter.x), `f${k}`).toBeGreaterThanOrEqual(8);
      }
      // one arm on each side of the body
      expect(Math.sign(a.handR.x - a.torsoCenter.x)).not.toBe(Math.sign(a.handL.x - a.torsoCenter.x));
    }
  });

  it('4. the dive reaches: longer arms (armReach) and the gloves out at the front of the head', () => {
    const base: SdPose = { yaw: 20, headYaw: 20, pitch: 60, armR: { sh: 80, el: 0, ab: -20 }, armL: { sh: 80, el: 0, ab: -20 }, legR: { hip: 0, knee: 0 }, legL: { hip: 0, knee: 0 } };
    const short = computePoseAnchors(base, M);
    const long = computePoseAnchors({ ...base, armReach: 1.45 }, M);
    const len = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);
    expect(len(long.handR, long.shoulderR) / len(short.handR, short.shoulderR)).toBeCloseTo(1.45, 1);
    for (const action of ['gk_dive', 'gk_dive_catch'] as const) {
      const stretch = SD_ACTION_POSES[action].filter((p) => (p.armReach ?? 1) >= 1.4);
      expect(stretch.length, action).toBeGreaterThanOrEqual(1);
      for (const p of stretch) {
        const a = computePoseAnchors(p, M);
        expect(Math.max(a.handR.x, a.handL.x), action).toBeGreaterThanOrEqual(a.headCenter.x + a.headRx * 0.7);
      }
    }
  });

  it('5. the knee slide raises a V: both hands above the shoulders and wide of the body', () => {
    for (const k of [3, 4, 5]) {
      const a = computePoseAnchors(SD_ACTION_POSES.celebrate_knee_slide[k], M);
      for (const [hand, shoulder] of [[a.handR, a.shoulderR], [a.handL, a.shoulderL]] as const) {
        expect(shoulder.y - hand.y, `f${k}`).toBeGreaterThanOrEqual(4);
        expect(Math.abs(hand.x - a.torsoCenter.x), `f${k}`).toBeGreaterThanOrEqual(14);
      }
    }
  });

  it('6. a spread arm stops at the horizontal; an arm already authored past it keeps its own angle', () => {
    const pose: SdPose = { yaw: 70, headYaw: 70, pitch: 0, armR: { sh: 40, el: 10, ab: 80 }, armL: { sh: 40, el: 10, ab: 96 }, legR: { hip: 0, knee: 0 }, legL: { hip: 0, knee: 0 } };
    const out = amplifySdPose(pose, { leg: 1, knee: 1, arm: 1, spread: 1.4, lean: 1, twist: 1 });
    expect(out.armR.ab).toBeLessThanOrEqual(88);
    expect(out.armL.ab).toBe(96);
  });

  it('7. every changed strip stays one piece, inside the cell and distinct frame to frame (S / M / L)', { timeout: 120_000 }, () => {
    for (const look of [
      makePlayerAppearance('S', 2, 'buzz', 'black', 'normal'),
      makePlayerAppearance('M', 3, 'short_neat', 'dark_brown', 'normal'),
      makePlayerAppearance('L', 5, 'afro', 'black', 'normal'),
    ]) {
      for (const isGk of [false, true]) {
        const spec = resolveSdCharacterSpec({ appearance: look, kitPrimary: '#1d4ed8', kitSecondary: '#f8fafc', isGk, playerId: 'v1275-ref' });
        for (const action of CHANGED_ACTIONS) {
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
    }
  });
});

describe('v12.75 2x / 4x key-pose holds (render only)', () => {
  it('8. at 2x / 4x every key pose holds at least as long, the in-betweens keep a floor, the keys start where they did', () => {
    for (const [action, keys] of Object.entries(PITCH_ACTION_KEY_FRAMES) as [PitchSpriteAction, readonly number[]][]) {
      const n = PITCH_SPRITE_ACTION_SPECS[action].frameCount;
      const slow = resolveStrikeFrameShares(action);
      const fast = resolveStrikeFrameShares(action, 2);
      expect(fast.reduce((s, v) => s + v, 0), action).toBeCloseTo(1, 9);
      for (const k of keys) {
        expect(fast[k] + 1e-12, `${action} key ${k}`).toBeGreaterThanOrEqual(slow[k]);
        expect(fast[k] * n, `${action} key ${k}`).toBeLessThanOrEqual(PITCH_STRIKE_HOLD_FRAMES_FAST + 1e-9);
        for (const speed of [2, 4] as const) {
          expect(resolveStrikeTimedFrame(action, k / n + 1e-6, speed), `${action} ${speed}x key ${k}`).toBe(k);
          if (k > 0) expect(resolveStrikeTimedFrame(action, k / n - 1e-6, speed), `${action} ${speed}x key ${k}`).toBe(k - 1);
        }
      }
      for (let i = 0; i < n; i += 1) {
        if (keys.includes(i)) continue;
        // the wind-up before the first key is untouched; the in-betweens after a key keep their floor
        if (i < keys[0]) expect(fast[i], `${action} f${i}`).toBeCloseTo(slow[i], 12);
        else expect(fast[i] * n, `${action} f${i}`).toBeGreaterThanOrEqual(PITCH_FAST_MIN_INBETWEEN_FRAMES * 0.8 - 1e-9);
      }
      const frames = sweepFrames((p) => resolveStrikeTimedFrame(action, p, 2));
      for (let i = 1; i < frames.length; i += 1) expect(frames[i]).toBeGreaterThanOrEqual(frames[i - 1]);
      expect(new Set(frames).size, action).toBe(n);
    }
    // 1x is unchanged
    expect(resolveStrikeFrameShares('power_kick')[3] * 8).toBeCloseTo(PITCH_STRIKE_HOLD_FRAMES, 9);
  });

  it('9. measured in wall time: the 2x strike holds grow by about half', () => {
    const keyOf = (action: PitchSpriteAction) => (PITCH_ACTION_KEY_FRAMES[action] as readonly number[])[0];
    const wallMs = (action: PitchSpriteAction, speed: 1 | 2) =>
      (resolveStrikeFrameShares(action, speed)[keyOf(action)] * PITCH_SPRITE_ACTION_SPECS[action].durationSec * 1000) / speed;
    for (const action of ['power_kick', 'volley_kick', 'header_jump', 'slide_tackle', 'gk_dive_catch', 'shot_bicycle_kick'] as const) {
      // the old 2x hold: the 1x share played in half the wall time
      const before = (resolveStrikeFrameShares(action)[keyOf(action)] * PITCH_SPRITE_ACTION_SPECS[action].durationSec * 1000) / 2;
      expect(wallMs(action, 2) / before, action).toBeGreaterThan(1.4);
      expect(wallMs(action, 2), action).toBeGreaterThanOrEqual(70);
      expect(wallMs(action, 1), action).toBeCloseTo(before * 2, 9);
    }
  });

  it('10. the resolver hands the playback speed down: the same moment shows the held key at 2x', () => {
    const spec = PITCH_SPRITE_ACTION_SPECS.power_kick;
    const shares1 = resolveStrikeFrameShares('power_kick');
    // just past the 1x hold, still inside the 2x hold
    const p = (3 + shares1[3] * 8 + 0.2) / 8 - (3 - shares1.slice(0, 3).reduce((s, v) => s + v * 8, 0)) / 8;
    const timer = p * spec.durationSec * 1.4;
    const agent = { spriteAction: 'power_kick' as const, spriteAnimTimer: timer, facingRight: true };
    expect(resolveAgentSpriteFrame(agent, 1).localFrame).toBe(4);
    expect(resolveAgentSpriteFrame(agent, 2).localFrame).toBe(3);
    // the Marseille spin holds its facings longer at 2x / 4x
    expect(PITCH_SKILL_SPIN_FACING_HOLD_FAST).toBeGreaterThan(PITCH_SKILL_SPIN_FACING_HOLD);
    const at = (s2: number) => 0.22 + s2 * 0.52;
    const inPair = 0.66;
    expect(resolveSkillSpinFrame({ stage: 'execute', progress: at(inPair / 4) } as never, 1)).toBe(1);
    expect(resolveSkillSpinFrame({ stage: 'execute', progress: at(inPair / 4) } as never, 2)).toBe(0);
  });
});

describe('v12.75 FX (render only)', () => {
  it('11. the seven skill bodies fire their own cues on their touch frames; the block thuds on contact', () => {
    for (const action of BODY_SKILLS_WITH_NEW_FX) {
      const cues = PITCH_ACTION_KEYFRAME_FX[action] ?? [];
      expect(cues.length, action).toBeGreaterThanOrEqual(2);
      const touches = PITCH_SKILL_BODY_TOUCH_FRAMES[action] ?? [];
      for (const cue of cues) expect(touches, `${action} cue f${cue.frame}`).toContain(cue.frame);
      expect(PITCH_ACTION_STRIKE_FRAME[action], action).toBeUndefined();
    }
    for (const action of ['block_lunge', 'wall_jump_block'] as const) {
      const contact = PITCH_ACTION_KEY_FRAMES[action]?.[0];
      expect(contact).toBe(3);
      expect((PITCH_ACTION_KEYFRAME_FX[action] ?? []).some((c) => c.frame === contact && c.kind === 'air_ring'), action).toBe(true);
      // still a contact one-shot, not a strike
      expect(PITCH_ACTION_STRIKE_FRAME[action], action).toBeUndefined();
    }
    // the skill mover's cues read the same move progress his body is drawn on
    // v12.85 (the drawn body may be a motion-library dressing of the engine pose; v15.0 at its contact as the ball leaves)
    expect(pitchMatchSrc).toContain('resolveAgentSpriteFrame(struckBody(sim, flatIdx, motionView ?? ag), curSpeed, fxSkillMove)');
    // v13.0 every hold goes through one rule: 2-4 frames by the hit, none at 4x or for reduced motion
    expect(pitchMatchSrc).toMatch(/const hold = resolveImpactHitstopSec\(kind, curSpeed, isCalm\(\), paceMs\)/);
    expect(resolveImpactHitstopSec('strike', 1, false, 30)).toBeGreaterThan(0);
    expect(resolveImpactHitstopSec('strike', 4, false, 30)).toBe(0);
  });

  it('12. the kick smear is a bold tapered crescent: wider and taller, thicker in the middle', () => {
    const rects: { x: number; y: number; a: string }[] = [];
    const ctx = {
      globalAlpha: 1,
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      save() {},
      restore() {},
      // v15.0 the crescent is laid down in runs: counted dot by dot, each with its colour and strength
      fillRect(x: number, y: number, w: number, h: number) {
        for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) rects.push({ x: x + i, y: y + j, a: `${this.fillStyle} ${this.globalAlpha.toFixed(3)}` });
      },
    };
    const draw = (kind: 'kick_arc' | 'spin_arc') => {
      rects.length = 0;
      const pool = new PitchFxPool(4);
      pool.spawn({ kind, x: 0.5, y: 0.5, angle: 0, speedMult: 1 });
      pool.draw(ctx as unknown as CanvasRenderingContext2D, () => ({ x: 100, y: 100 }), 1);
      const xs = rects.map((r) => r.x - 100);
      const ys = rects.map((r) => r.y - 100);
      return { n: new Set(rects.map((r) => `${r.x},${r.y}`)).size, w: Math.max(...xs), h: Math.max(...ys) - Math.min(...ys), alphas: new Set(rects.map((r) => r.a)).size };
    };
    const kick = draw('kick_arc');
    expect(PITCH_KICK_SMEAR_RADIUS_MULT).toBeGreaterThan(1.5);
    // v12.74: radius 6.3, flattened to 0.55 - about 6 px wide and 7 px tall at 1:1
    expect(kick.w).toBeGreaterThanOrEqual(11);
    // v15.0 its upper tip is cut off at the knee, so it is a row shorter than the dotted one was
    expect(kick.h).toBeGreaterThanOrEqual(11);
    expect(kick.n).toBeGreaterThanOrEqual(36);
    // v15.0 a white edge over a tinted inside, in place of three strengths of one colour
    expect(kick.alphas).toBeGreaterThanOrEqual(2);
    // the other crescents keep their v12.74 shape
    const spin = draw('spin_arc');
    expect(spin.alphas).toBe(1);
  });

  it('13. render only: no randomness, the sim never reads the new timing / reach / smear, the gait phase is never read back', () => {
    for (const src of [rigSrc, spritesSrc]) expect(src).not.toMatch(/Math\.random\(/);
    for (const src of [simEngineSrc, skillPhysicsSrc, liveResolveSrc]) {
      expect(src).not.toMatch(/armReach|SD_GAIT_OPEN_HIP_SCALE|PITCH_STRIKE_HOLD_FRAMES_FAST|PITCH_KICK_SMEAR|PITCH_POWER_SHOT_HITSTOP|resolveStrikeTimedFrame/);
    }
    // the sim only writes the gait phase (render-only); ball physics reads the unchanged dribble stride
    expect(simEngineSrc.match(/\.animPhase\b/g)?.length).toBe(2);
    expect(skillPhysicsSrc).toContain('PITCH_STRIDE_LENGTHS.dribble_run');
    expect(skillPhysicsSrc).not.toMatch(/PITCH_STRIDE_LENGTHS\.(jog|sprint|chase_sprint|jostle_sprint|knock_on_sprint)\b/);
  });
});

describe('v12.75.0 release', () => {
  it('14. patch notes, What\'s New window, guide and tutorial card', () => {
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.75.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.74.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    expect(whatsNewSrc.includes('version="v12.75.0"')).toBe(isInReleaseWindow('v12.75.0'));
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.70.0"'); // rolled off with v12.75.0
    const note = [PATCH_NOTES[idx].codename, PATCH_NOTES[idx].summary, ...PATCH_NOTES[idx].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b/);
    for (const label of ['조깅', '전력 질주', '보폭', '발 미끄러짐', '강슛', '다이빙 캐치', '무릎 슬라이딩', '2배속', '스미어', '블록']) {
      expect(note).toContain(label);
    }
    expect(systemGuideSrc).toContain('4배속에는 없습니다');
    for (const src of [whatsNewSrc]) expect(src).not.toMatch(/backdrop-blur|zoom:|neon/);
  });
});
