import { describe, expect, it } from 'vitest';
import { createGaitDress, isGaitSetShown, pickGaitStrip, stepGaitDress } from '../engine/pitchGaitDress';
import type { GaitBody, GaitPick } from '../engine/pitchGaitDress';
import { FOOT_LOCK_MAX_PX, resolveAgentFootLock } from '../engine/pitchGaitFootLock';
import { V13_GAIT_FRAMES, V13_SOLVED_GAITS } from '../engine/pitchGaitStrips';
import { playStripOver } from '../engine/pitchMotionDress';
import {
  createMotionDrawView,
  hashPixelGrid,
  PITCH_SPRITE_ACTION_SPECS,
  poseForFrameView,
  resolveAgentSpriteFrame,
  resolveGaitDrawView,
  resolveMotionDrawView,
} from '../engine/pitchPixelSprites';
import type { MotionDrawView, ResolvedAgentSpriteFrame } from '../engine/pitchPixelSprites';
import { computePoseAnchors, resolveSdPoseLift, SD_SPRITE_CENTER_X, SD_SPRITE_FOOT_Y, SD_TIER_METRICS } from '../engine/pitchSdSpriteRig';
import { FIXED_DT, stepPitchSim } from '../engine/pitchSimEngine';
import type { PitchSpriteAction, PlayerAgentState } from '../engine/pitchSimTypes';
import { bakeFrame, makeHalf, maskOf, MAX_TICKS } from './v1300TestKit';

const TURF_W = 1500;
const TURF_H = 700;

interface Boots {
  readonly right: { x: number; y: number; down: boolean };
  readonly left: { x: number; y: number; down: boolean };
}
const BOOTS = new Map<string, Boots>();

/** Where the drawn boots are (px off the man's middle and the foot line) and which of them are on the ground. */
function bootsOf(frameIndex: number, view: number): Boots {
  const key = `${frameIndex}:${view}`;
  const hit = BOOTS.get(key);
  if (hit) return hit;
  const pose = poseForFrameView(frameIndex, view);
  const seen = computePoseAnchors(pose, SD_TIER_METRICS.M);
  const flat = computePoseAnchors({ ...pose, elev: 0, legElev: 0 }, SD_TIER_METRICS.M);
  const lift = Math.max(0, Math.round(pose.air ?? 0)) + resolveSdPoseLift(pose);
  const low = Math.max(seen.heelR.y, seen.toeR.y, seen.heelL.y, seen.toeL.y);
  const ground = Math.max(flat.heelR.y, flat.toeR.y, flat.heelL.y, flat.toeL.y);
  const boot = (r: boolean) => {
    const heel = r ? seen.heelR : seen.heelL;
    const toe = r ? seen.toeR : seen.toeL;
    const sole = Math.max(r ? flat.heelR.y : flat.heelL.y, r ? flat.toeR.y : flat.toeL.y);
    return { x: (heel.x + toe.x) / 2 - SD_SPRITE_CENTER_X, y: Math.max(heel.y, toe.y) - low, down: lift === 0 && ground - sole <= 0.8 };
  };
  const boots = { right: boot(true), left: boot(false) };
  BOOTS.set(key, boots);
  return boots;
}

interface Plant {
  action: PitchSpriteAction;
  row: number;
  x0: number;
  y0: number;
  x: number;
  y: number;
  ran: number;
}
interface Slide {
  slid: number;
  ran: number;
}

/** Follows one body's boots: how far a planted boot is dragged for every metre he covers. */
class SlideMeter {
  readonly by = new Map<string, Slide>();
  private readonly plants: [Plant | null, Plant | null] = [null, null];
  private readonly lock = { x: 0, y: 0 };
  private at: { x: number; y: number } | null = null;

  step(body: Pick<PlayerAgentState, 'x' | 'y' | 'prevX' | 'prevY' | 'gaitDress'>, view: MotionDrawView | null, frame: ResolvedAgentSpriteFrame): void {
    const boots = bootsOf(frame.frameIndex, frame.row >> 1);
    const mirror = (frame.row & 1) === 1 ? -1 : 1;
    resolveAgentFootLock(frame, frame.row, view, body.gaitDress, 1, 1, this.lock);
    const step = Math.hypot((body.x - body.prevX) * TURF_W, (body.y - body.prevY) * TURF_H);
    // put on his kick-off spot after a goal (a cut, not a slide): the boots start afresh
    if (this.at && Math.hypot((body.x - this.at.x) * TURF_W, (body.y - this.at.y) * TURF_H) > 5) this.plants[0] = this.plants[1] = null;
    this.at = { x: body.x, y: body.y };
    [boots.right, boots.left].forEach((b, k) => {
      const x = body.x * TURF_W + this.lock.x + mirror * b.x;
      const y = body.y * TURF_H + this.lock.y + b.y;
      const p = this.plants[k];
      if (p && b.down && p.action === frame.action && p.row === frame.row && step < 5) {
        p.x = x;
        p.y = y;
        p.ran += step;
        return;
      }
      if (p && p.ran > 1) {
        for (const key of ['all', p.action, p.row >> 1 === 0 ? `${p.action}:side` : '']) {
          if (!key) continue;
          const e = this.by.get(key) ?? { slid: 0, ran: 0 };
          e.slid += Math.hypot(p.x - p.x0, p.y - p.y0);
          e.ran += p.ran;
          this.by.set(key, e);
        }
      }
      this.plants[k] = b.down ? { action: frame.action, row: frame.row, x0: x, y0: y, x, y, ran: 0 } : null;
    });
  }
}

function sumSlides(meters: readonly SlideMeter[], key: string): number {
  let slid = 0;
  let ran = 0;
  for (const m of meters) {
    const e = m.by.get(key);
    slid += e?.slid ?? 0;
    ran += e?.ran ?? 0;
  }
  return ran > 0 ? slid / ran : 0;
}

const pick = (over: Partial<GaitPick>): GaitPick => ({
  host: 'jog',
  way: 'forward',
  speed: 3.6,
  along: 0,
  across: 0,
  tired: false,
  keeper: false,
  was: null,
  ...over,
});

describe('v13.0 the planted boot holds the grass', () => {
  it('1. in real matches a planted boot is dragged under a quarter of the way he runs, a sprint seen side on under 15%, and the referee as well', () => {
    const men: SlideMeter[] = Array.from({ length: 22 }, () => new SlideMeter());
    const ref = new SlideMeter();
    for (const idx of [0, 1, 2, 3]) {
      const s = makeHalf(idx, 'v1300-slide');
      const views = Array.from({ length: 22 }, () => createMotionDrawView());
      const refView = createMotionDrawView();
      let ticks = 0;
      while (!s.completed && ticks < MAX_TICKS) {
        stepPitchSim(s, FIXED_DT);
        ticks += 1;
        [...s.homeAgents, ...s.awayAgents].forEach((a, i) => {
          if (a.sentOff) return;
          const v = resolveMotionDrawView(a, views[i]);
          men[i].step(a, v, resolveAgentSpriteFrame(v ?? a, 1, null));
        });
        if (s.referee) {
          const v = resolveGaitDrawView(s.referee, refView, 1);
          ref.step(s.referee, v, resolveAgentSpriteFrame(v ?? s.referee, 1, null));
        }
      }
    }
    // v12.91 on the same meter: 58% over everything, 35% side-on sprint, 58% the referee
    expect(sumSlides(men, 'all')).toBeLessThanOrEqual(0.25);
    expect(sumSlides(men, 'sprint:side')).toBeLessThanOrEqual(0.15);
    expect(sumSlides(men, 'chase_sprint')).toBeLessThanOrEqual(0.2);
    expect(sumSlides(men, 'tempo_stride')).toBeLessThanOrEqual(0.22);
    expect(sumSlides(men, 'jog')).toBeLessThanOrEqual(0.32);
    expect(sumSlides(men, 'decel_plant_cut')).toBeLessThanOrEqual(0.3);
    expect(sumSlides([ref], 'all')).toBeLessThanOrEqual(0.22);
  }, 240_000);

  it('2. a solved step is 16 different poses, the lowest boot of every contact frame on the foot line', () => {
    for (const action of V13_SOLVED_GAITS) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      expect(spec.frameCount, action).toBe(V13_GAIT_FRAMES);
      const hashes: number[] = [];
      for (let f = 0; f < spec.frameCount; f += 1) {
        const grid = bakeFrame(spec.startFrame + f);
        hashes.push(hashPixelGrid(grid));
        const pose = poseForFrameView(spec.startFrame + f, 0);
        if (Math.round(pose.air ?? 0) > 0 || resolveSdPoseLift(pose) > 0) continue;
        const mask = maskOf(grid);
        let bottom = 0;
        for (let i = 0; i < mask.length; i += 1) if (mask[i]) bottom = Math.floor(i / grid.w);
        // the sole on the line, its outline one below it
        expect(bottom, `${action}#${f}`).toBe(SD_SPRITE_FOOT_Y + 1);
      }
      for (let f = 0; f < hashes.length; f += 1) expect(hashes[f], `${action}#${f}`).not.toBe(hashes[(f + 1) % hashes.length]);
    }
  });

  it('3. the strip follows how he moves: off the mark, flat out, round a bend, tired, sideways, backwards, braking', () => {
    expect(pickGaitStrip(pick({ speed: 1.5 }))).toBe('walk_scan');
    expect(pickGaitStrip(pick({ speed: 3.6 }))).toBe('jog');
    expect(pickGaitStrip(pick({ speed: 5.6 }))).toBe('tempo_stride');
    expect(pickGaitStrip(pick({ host: 'sprint', speed: 8 }))).toBe('sprint');
    expect(pickGaitStrip(pick({ speed: 3, along: 6 }))).toBe('gait_accel_drive');
    expect(pickGaitStrip(pick({ speed: 6, across: 12 }))).toBe('gait_curve_lean_in');
    expect(pickGaitStrip(pick({ speed: 6, across: -12 }))).toBe('gait_curve_lean_out');
    expect(pickGaitStrip(pick({ speed: 1.4, tired: true }))).toBe('gait_tired_walk');
    expect(pickGaitStrip(pick({ speed: 3.6, tired: true }))).toBe('gait_tired_jog');
    expect(pickGaitStrip(pick({ way: 'side', speed: 3 }))).toBe('gait_side_shuffle');
    expect(pickGaitStrip(pick({ way: 'back', speed: 1 }))).toBe('gait_walk_back');
    expect(pickGaitStrip(pick({ way: 'back', host: 'jockey_defend' }))).toBe('gait_jockey_retreat');
    expect(pickGaitStrip(pick({ way: 'side', keeper: true }))).toBe('gk_sidestep_shuffle');
    expect(pickGaitStrip(pick({ host: 'decel_plant_cut', speed: 3 }))).toBe('decel_plant_cut');
  });

  it('4. he goes off on a planted boot, and stands his man up breathing instead of frozen on one leg', () => {
    const g = createGaitDress();
    let x = 0.5;
    const at = (action: PitchSpriteAction, stepM: number): GaitBody => {
      const prevX = x;
      x += stepM / 105;
      return { x, y: 0.5, prevX, prevY: 0.5, facingAngle: 0, facingRight: true, spriteAction: action, animPhase: 0 };
    };
    for (let i = 0; i < 20; i += 1) stepGaitDress(g, at('jockey_defend', 0), FIXED_DT, false);
    expect(g.action).toBeNull();
    expect(isGaitSetShown(g)).toBe(true);
    // the keeper has his own ready stance, a man standing about has his own idle
    stepGaitDress(g, at('jockey_defend', 0), FIXED_DT, true);
    expect(isGaitSetShown(g)).toBe(false);
    stepGaitDress(g, at('idle', 0), FIXED_DT, false);
    expect(isGaitSetShown(g)).toBe(false);
    let guard = 0;
    while (g.action === null && guard < 60) {
      stepGaitDress(g, at('jog', 0.05), FIXED_DT, false);
      guard += 1;
    }
    expect(g.action).not.toBeNull();
    const first = bootsOf(
      PITCH_SPRITE_ACTION_SPECS[g.action ?? 'jog'].startFrame + Math.floor((g.phase % 1) * PITCH_SPRITE_ACTION_SPECS[g.action ?? 'jog'].frameCount),
      0,
    );
    expect(first.right.down || first.left.down).toBe(true);
  });

  it('5. the figure is never moved more than a few px off its place to hold a boot, and not at all at 4x', () => {
    const s = makeHalf(4, 'v1300-lockcap');
    const view = createMotionDrawView();
    const out = { x: 0, y: 0 };
    let worst = 0;
    for (let t = 0; t < 60 * 60 && !s.completed; t += 1) {
      stepPitchSim(s, FIXED_DT);
      for (const a of s.homeAgents) {
        const v = resolveMotionDrawView(a, view);
        const f = resolveAgentSpriteFrame(v ?? a, 1, null);
        resolveAgentFootLock(f, f.row, v, a.gaitDress, 1, 1, out);
        worst = Math.max(worst, Math.abs(out.x));
        resolveAgentFootLock(f, f.row, v, a.gaitDress, 1, 4, out);
        expect(out.x).toBe(0);
      }
    }
    expect(worst).toBeGreaterThan(0);
    expect(worst).toBeLessThanOrEqual(FOOT_LOCK_MAX_PX);
  });

  it('6. a slide that was cut short is played out, and a finished body holds its last frame until the engine moves on', () => {
    const s = makeHalf(0, 'v1300-over');
    const a = s.homeAgents[5];
    a.spriteAction = 'jog';
    a.vx = 0;
    a.vy = 0;
    playStripOver(a, 'slide_tackle', 0.3);
    const v = resolveMotionDrawView(a, createMotionDrawView());
    expect(v?.spriteAction).toBe('slide_tackle');
    const spec = PITCH_SPRITE_ACTION_SPECS.def_high_jump_cross_cut;
    a.spriteAction = 'header_jump';
    a.motionVariant = 'def_high_jump_cross_cut';
    a.motionVariantBase = 'header_jump';
    a.motionVariantTimer = spec.durationSec * 1.4 + 0.3;
    const held = resolveMotionDrawView(a, createMotionDrawView());
    expect(held?.spriteAction).toBe('def_high_jump_cross_cut');
    expect(resolveAgentSpriteFrame(held ?? a, 1, null).localFrame).toBe(spec.frameCount - 1);
  });
});
