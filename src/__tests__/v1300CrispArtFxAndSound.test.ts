import { describe, expect, it } from 'vitest';
import pitchMatchSrc from '../components/league/PitchMatch2D.tsx?raw';
import synthSrc from '../engine/pitchMatchSfxSynth.ts?raw';
import {
  CAMERA_SHAKE_KICK_X,
  computeCameraProjection,
  createPitchCameraState,
  PITCH_WORLD_H,
  PITCH_WORLD_PAD_Y,
  PITCH_WORLD_TURF_H,
  stepPitchCamera,
  triggerMicroCameraShake,
} from '../engine/pitchCameraEngine';
import { createContactSoundMemory, pollContactSounds, toneFeedEvents } from '../engine/pitchContactSound';
import type { PitchContactCue } from '../engine/pitchContactSound';
import {
  CRISP_MAX_BACKING_DPR,
  resolveCrispSpriteScale,
  resolvePitchBackingDpr,
  snapToDevicePx,
} from '../engine/pitchCrispScale';
import { createCrowdDirector, resolveCrowdReactions, stepCrowdDirector } from '../engine/pitchCrowdDirector';
import {
  computeNetWaveOffset,
  drawBallTrail,
  IMPACT_HITSTOP_MAX_FRAMES,
  planFinalGoalBursts,
  resolveBallTrailStyle,
  resolveImpactHitstopSec,
  resolveWoodworkShakePx,
  TURF_SCAR_CAPACITY,
  TurfScarLayer,
} from '../engine/pitchImpactFx';
import { createPitchMatchEventFeed, pollPitchMatchEventFeed, primePitchMatchEventFeed } from '../engine/pitchMatchEventFeed';
import type { PitchFeedEvent } from '../engine/pitchMatchEventFeed';
import { mapPitchFeedEventToSfx, PITCH_SFX_COOLDOWN, PITCH_SFX_FAMILY_GAP, PitchMatchSfxPlayer } from '../engine/pitchMatchSfx';
import { PITCH_SFX_IDS, PITCH_SFX_RECIPES, renderSfxTake } from '../engine/pitchMatchSfxSynth';
import { bakePitchPlayerFrameGrid, hashPixelGrid, PITCH_SPRITE_ACTION_SPECS } from '../engine/pitchPixelSprites';
import { FAR_STAND_H_PX } from '../engine/pitchStadiumRenderer';
import { SD_ART_OUTLINE } from '../engine/sdArtDna';
import type { SdFaceMood } from '../engine/pitchSdSpriteRig';
import { FIXED_DT, stepPitchSim } from '../engine/pitchSimEngine';
import { makePlayerAppearance } from '../types/appearance';
import { makeHalf, MAX_TICKS } from './v1300TestKit';

const LOOK = makePlayerAppearance('M', 3, 'short_neat', 'dark_brown', 'normal', 'stubble');
const idle = PITCH_SPRITE_ACTION_SPECS.idle.startFrame;

describe('v13.0 sharper figures', () => {
  it('1. one art pixel is a whole number of screen pixels or a clean half (a quarter only on the densest phones) and does not flicker with the zoom', () => {
    for (let ideal = 0.7; ideal < 3; ideal += 0.07) {
      expect(resolveCrispSpriteScale(ideal, 1) % 0.5).toBe(0); // v15.0: whole steps only before (1 jumped straight to 2)
      expect(resolveCrispSpriteScale(ideal, 2) % 0.5).toBe(0);
      expect(resolveCrispSpriteScale(ideal, 3) % 0.25).toBe(0);
      expect(resolveCrispSpriteScale(ideal, 1)).toBeGreaterThanOrEqual(1);
    }
    // the camera breathing in and out keeps the size it had
    expect(resolveCrispSpriteScale(1.3, 1, 1)).toBe(1);
    expect(resolveCrispSpriteScale(0.8, 1, 1)).toBe(1);
    expect(resolveCrispSpriteScale(2.1, 1, 1)).toBe(2);
    expect(snapToDevicePx(10.26, 2)).toBe(10.5);
    expect(resolvePitchBackingDpr(2, 390, 300, 4_000_000)).toBe(2);
    expect(resolvePitchBackingDpr(4, 390, 300, 40_000_000)).toBe(CRISP_MAX_BACKING_DPR);
    expect(pitchMatchSrc).toMatch(/imageSmoothingEnabled = false/);
  });

  it('2. six faces, a captain with an armband, a keeper with gloves: each can be told from the next on the same man', () => {
    const bake = (over: { faceMood?: SdFaceMood; isCaptain?: boolean; isGk?: boolean }) =>
      bakePitchPlayerFrameGrid({ frameIndex: idle, appearance: LOOK, kitPrimary: '#111827', kitSecondary: '#d4af37', playerId: 'v1300-face', isGk: false, ...over });
    const moods: SdFaceMood[] = ['confident', 'determined', 'shout', 'joy', 'pain', 'dejected'];
    expect(new Set(moods.map((faceMood) => hashPixelGrid(bake({ faceMood })))).size).toBe(6);
    const plain = bake({});
    const captain = bake({ isCaptain: true });
    const differs = (a: typeof plain, b: typeof plain) => {
      let n = 0;
      for (let y = 0; y < a.h; y += 1) for (let x = 0; x < a.w; x += 1) if (a.get(x, y) !== b.get(x, y)) n += 1;
      return n;
    };
    // the band is on one sleeve, and only there
    expect(differs(plain, captain)).toBeGreaterThanOrEqual(3);
    expect(differs(plain, captain)).toBeLessThan(24);
    expect(differs(plain, bake({ isGk: true }))).toBeGreaterThan(24);
    let outline = 0;
    for (let y = 0; y < plain.h; y += 1) for (let x = 0; x < plain.w; x += 1) if (plain.get(x, y) === SD_ART_OUTLINE) outline += 1;
    expect(outline).toBeGreaterThan(80);
  });
});

describe('v13.0 the far touchline', () => {
  /** Where the camera settles with the ball at pitch height `ny`. */
  const settle = (viewW: number, viewH: number, ny: number, farStand?: boolean) => {
    const cam = createPitchCameraState(0.5, 0.5, 1);
    const targetY = (PITCH_WORLD_PAD_Y + ny * PITCH_WORLD_TURF_H) / PITCH_WORLD_H;
    let maxStep = 0;
    let last = NaN;
    for (let i = 0; i < 240; i += 1) {
      stepPitchCamera(cam, { targetX: 0.5, targetY, velX: 0, velY: 0, frameDelta: 1 / 60, viewW, viewH, speedMult: 1, farStand });
      const y = computeCameraProjection(cam, viewW, viewH).originWorldY;
      if (i > 0) maxStep = Math.max(maxStep, Math.abs(y - last));
      last = y;
    }
    return { proj: computeCameraProjection(cam, viewW, viewH), maxStep };
  };

  it('2b. the taker of a throw-in over there is seen from his boots to the ball over his head', () => {
    // [canvas css size, css px of one art pixel, room for the ball held up]
    for (const [w, h, art] of [[944, 496, 1], [342, 235, 0.5]] as const) {
      const feetY = settle(w, h, -0.01, true).proj.pitchToScreen(0.5, -0.01).y;
      expect(feetY - 60 * art).toBeGreaterThan(0);
      // the old frame stopped at the edge of the grass and cut him off at the chest
      expect(settle(w, h, -0.01).proj.pitchToScreen(0.5, -0.01).y - 60 * art).toBeLessThan(0);
    }
  });

  it('2c. it only opens up there, smoothly, and never shows anything past the stand', () => {
    for (const [w, h] of [[944, 496], [342, 235]] as const) {
      expect(settle(w, h, 0.5, true).proj.originWorldY).toBeCloseTo(settle(w, h, 0.5).proj.originWorldY, 6);
      expect(settle(w, h, 1, true).proj.originWorldY).toBeCloseTo(settle(w, h, 1).proj.originWorldY, 6);
      const up = settle(w, h, -0.02, true);
      expect(up.proj.originWorldY / up.proj.pixelScale).toBeLessThanOrEqual(FAR_STAND_H_PX);
      expect(up.maxStep).toBeLessThan(h * 0.06);
    }
  });
});

describe('v13.0 the feel of a hit (render only)', () => {
  it('3. the picture holds two to four frames on a contact, half of it at 2x, never at 4x or for less motion', () => {
    for (const kind of ['strike', 'acrobatic', 'header', 'save', 'woodwork', 'tackle'] as const) {
      const one = resolveImpactHitstopSec(kind, 1, false, 34) * 60;
      expect(one).toBeGreaterThanOrEqual(2 - 1e-9);
      expect(one).toBeLessThanOrEqual(IMPACT_HITSTOP_MAX_FRAMES + 1e-9);
      expect(resolveImpactHitstopSec(kind, 2, false, 34)).toBeLessThan(resolveImpactHitstopSec(kind, 1, false, 34));
      expect(resolveImpactHitstopSec(kind, 4, false, 34)).toBe(0);
      expect(resolveImpactHitstopSec(kind, 1, true, 34)).toBe(0);
    }
    // the hold is taken off the clock of the picture, never handed to the match
    expect(pitchMatchSrc).toMatch(/resolveImpactHitstopSec\(kind, curSpeed, isCalm\(\), paceMs\)/);
  });

  it('4. the struck frame rings and stops, the net gives where the ball hit it, the camera leans the way the ball went', () => {
    const ring = Array.from({ length: 60 }, (_, i) => resolveWoodworkShakePx(i / 60, 1, false));
    expect(Math.max(...ring.map(Math.abs))).toBeGreaterThanOrEqual(2);
    expect(ring.every((p) => Number.isInteger(p))).toBe(true);
    expect(ring.slice(32).every((p) => p === 0)).toBe(true);
    expect(resolveWoodworkShakePx(0.02, 4, false)).toBe(0);
    expect(resolveWoodworkShakePx(0.02, 1, true)).toBe(0);

    const near = computeNetWaveOffset(0.03, 0.3, 0.5, 0.3, 0.5, 1);
    const far = computeNetWaveOffset(0.03, 0.95, 0.5, 0.3, 0.5, 1);
    expect(near).toBeGreaterThan(4);
    expect(near).toBeGreaterThan(Math.abs(far) * 3);
    expect(computeNetWaveOffset(0.03, 0.3, 0.5, 0.3, 0.5, 0.35)).toBeLessThan(near);
    expect(Math.abs(computeNetWaveOffset(4, 0.3, 0.5, 0.3, 0.5, 1))).toBeLessThan(0.2);

    const cam = createPitchCameraState();
    triggerMicroCameraShake(cam, 'goal', 1, Math.PI);
    expect(cam.shakeKickX).toBeLessThan(0);
    expect(Math.hypot(cam.shakeKickX, cam.shakeKickY)).toBeLessThanOrEqual(1 + 1e-9);
    const plain = createPitchCameraState();
    triggerMicroCameraShake(plain, 'goal', 1);
    expect(plain.shakeKickX).toBe(CAMERA_SHAKE_KICK_X);
    const fast = createPitchCameraState();
    triggerMicroCameraShake(fast, 'goal', 4, Math.PI);
    expect(fast.trauma).toBe(0);
  });

  it('5. slide marks live in a fixed ring: a hundred slides never grow it, and they fade', () => {
    const layer = new TurfScarLayer();
    for (let k = 0; k < 100; k += 1) {
      const man = k % 22;
      for (let p = 0; p < 9; p += 1) layer.drag(man, 0.3 + p * 0.01, 0.4, true);
      layer.lift(man);
    }
    expect(layer.activeCount()).toBeLessThanOrEqual(TURF_SCAR_CAPACITY);
    for (let t = 0; t < 8; t += 0.1) layer.step(0.1);
    expect(layer.activeCount()).toBe(0);
  });

  it('6. each kind of strike draws its own line, in whole pixels; a final gets two bursts, not a barrage', () => {
    expect(resolveBallTrailStyle('low_driven', 'shot', 20, 0)).toBe('laser');
    expect(resolveBallTrailStyle('power_drive', 'shot', 20, 0)).toBe('power');
    expect(resolveBallTrailStyle('knuckleball', 'shot', 20, 0)).toBe('knuckle');
    expect(resolveBallTrailStyle('chip_lob', 'shot', 20, 0)).toBe('lob');
    expect(resolveBallTrailStyle('first_time_volley', 'shot', 20, 0)).toBe('dip');
    expect(resolveBallTrailStyle(null, 'long_switch', 40, 0.4)).toBe('switch');
    expect(resolveBallTrailStyle(null, 'ground_pass', 12, 0)).toBeNull();
    const pts = Array.from({ length: 10 }, (_, i) => ({ x: 20.4 + i * 9.7, y: 40.3 - i * 1.3, groundY: 52.2, gap: false }));
    const lines = (['laser', 'power', 'knuckle', 'lob', 'dip'] as const).map((style) => {
      const rects: number[] = [];
      const ctx = { fillStyle: '', fillRect: (x: number, y: number, w: number, h: number) => rects.push(x, y, w, h) };
      drawBallTrail(ctx as unknown as CanvasRenderingContext2D, pts, style, 1, 0.3);
      expect(rects.length).toBeGreaterThan(40);
      expect(rects.every((v) => Number.isInteger(v)), style).toBe(true);
      return rects.join();
    });
    expect(new Set(lines).size).toBe(lines.length);
    expect(planFinalGoalBursts(1, 'cup_final')).toHaveLength(2);
  });
});

describe('v13.0 the sound of the contact', () => {
  it('7. every sound is synthesised here, clean at both ends, four takes that differ, under full scale', () => {
    expect(PITCH_SFX_IDS).toHaveLength(59);
    expect(/\.(mp3|ogg|wav|m4a)['"]/.test(synthSrc)).toBe(false);
    for (const id of PITCH_SFX_IDS) {
      const recipe = PITCH_SFX_RECIPES[id];
      const rate = Math.min(16000, recipe.rate ?? 16000);
      const a = renderSfxTake(recipe, id, 0, rate);
      const b = renderSfxTake(recipe, id, 1, rate);
      let peak = 0;
      let diff = 0;
      for (let i = 0; i < a.length; i += 1) {
        peak = Math.max(peak, Math.abs(a[i]));
        diff += Math.abs(a[i] - (b[i] ?? 0));
        if (!Number.isFinite(a[i])) throw new Error(`${id} is not finite`);
      }
      expect(peak, id).toBeGreaterThan(0.1);
      expect(peak, id).toBeLessThan(0.95);
      expect(Math.abs(a[0]), id).toBeLessThan(0.02);
      expect(Math.abs(a[a.length - 1]), id).toBeLessThan(0.02);
      expect(diff / a.length, id).toBeGreaterThan(0.001);
      expect(PITCH_SFX_COOLDOWN[id], id).toBeGreaterThan(0);
    }
  }, 60_000);

  it('8. what was struck decides the sound: the curl, the volley, the heel, the bar and the post, the gloves, the net', () => {
    const s = makeHalf(0, 'v1300-tone');
    const man = s.homeAgents[9];
    s.ball.lastTouchIdx = 9;
    s.ball.lastTouchTeamIsHome = true;
    const shot = (): PitchFeedEvent => ({ kind: 'shot', x: 0.8, y: 0.5, power: true, header: false, isHome: true });
    const toned = (e: PitchFeedEvent) => {
      toneFeedEvents([e], s);
      return mapPitchFeedEventToSfx(e)[0]?.id;
    };
    s.ball.shotStyle = 'power_drive';
    man.spriteAction = 'power_kick';
    man.motionVariant = null;
    expect(toned(shot())).toBe('shot_power');
    man.motionVariant = 'shot_outfront_power';
    expect(toned(shot())).toBe('kick_curl');
    man.motionVariant = 'shot_overhead_fall_back';
    expect(toned(shot())).toBe('kick_volley');
    man.motionVariant = 'shot_scramble_stab';
    expect(toned(shot())).toBe('kick_toe');
    man.motionVariant = 'pass_heel_flick_onetouch';
    expect(toned({ kind: 'pass', x: 0.5, y: 0.5, flight: 'ground_pass', speed: 10, zip: false })).toBe('kick_heel');
    man.motionVariant = 'trap_chest_drop_forward';
    expect(toned({ kind: 'touch', x: 0.5, y: 0.5, keeper: false, speed: 3 })).toBe('trap_chest');
    man.motionVariant = null;
    man.spriteAction = 'pass_kick';
    expect(toned({ kind: 'pass', x: 0.5, y: 0.5, flight: 'ground_pass', speed: 10, zip: false })).toBe('pass');
    s.ball.z = 0.36;
    expect(toned({ kind: 'woodwork', x: 1, y: 0.5, shooterIsHome: true })).toBe('crossbar_ring');
    s.ball.z = 0.1;
    expect(toned({ kind: 'woodwork', x: 1, y: 0.41, shooterIsHome: true })).toBe('post_thud');
    s.awayAgents[0].spriteAction = 'gk_tip_over_bar';
    const save: PitchFeedEvent = { kind: 'save', x: 0.98, y: 0.5, caught: false, shooterIsHome: true };
    expect(toned(save)).toBe('gk_fingertip');
    expect(save).toMatchObject({ big: true });
    s.goalRipple = { side: 'right', intensity: 1, impactY: 0.5, impactZ: 0.2, power: 1.1 };
    expect(toned({ kind: 'goal', x: 1, y: 0.5, isHome: true })).toBe('net_slap');
    s.goalRipple = { side: 'right', intensity: 1, impactY: 0.5, impactZ: 0.2, power: 0.4 };
    expect(toned({ kind: 'goal', x: 1, y: 0.5, isHome: true })).toBe('net');
    expect(toned({ kind: 'whistle', call: 'offside' })).toBe('whistle_offside');
  });

  it('9. real matches: slides, shoulders and falls are heard near the ball, the same twice over, and never pile up', () => {
    const play = () => {
      const s = makeHalf(2, 'v1300-contact');
      const feed = createPitchMatchEventFeed();
      primePitchMatchEventFeed(feed, s);
      const mem = createContactSoundMemory();
      const events: PitchFeedEvent[] = [];
      const cues: PitchContactCue[] = [];
      const heard: Record<string, number> = {};
      const rng = s.rngState;
      let most = 0;
      let ticks = 0;
      while (!s.completed && ticks < MAX_TICKS) {
        stepPitchSim(s, FIXED_DT);
        ticks += 1;
        pollPitchMatchEventFeed(feed, s, events);
        const before = s.rngState;
        toneFeedEvents(events, s);
        pollContactSounds(mem, s, cues);
        if (s.rngState !== before) throw new Error('a sound touched the match');
        for (const c of cues) heard[c.id] = (heard[c.id] ?? 0) + 1;
        most = Math.max(most, mem.waiting.length);
      }
      expect(rng).not.toBe(s.rngState);
      expect(most).toBeLessThanOrEqual(12);
      return heard;
    };
    const once = play();
    expect(play()).toEqual(once);
    expect((once.slide_skid ?? 0) + (once.shoulder_bump ?? 0) + (once.turf_land ?? 0)).toBeGreaterThan(5);
  }, 60_000);

  it('10. the player: one family sounds once, small sounds duck under a big one, a pass is a small sound whatever its kind, and mute stays its own', () => {
    let clock = 0;
    const gains: number[] = [];
    let compressors = 0;
    const param = (value: number) => ({ value, setTargetAtTime() {}, cancelScheduledValues() {} });
    const node = () => ({ connect() {}, disconnect() {}, gain: param(1), pan: param(0) });
    class FakeCtx {
      state = 'running';
      sampleRate = 32000;
      destination = node();
      get currentTime() {
        return clock;
      }
      createGain() {
        return node();
      }
      createStereoPanner() {
        return node();
      }
      createDynamicsCompressor() {
        compressors += 1;
        return { ...node(), threshold: param(0), knee: param(0), ratio: param(0), attack: param(0), release: param(0) };
      }
      createBuffer(_c: number, length: number, rate: number) {
        const data = new Float32Array(length);
        return { duration: length / rate, getChannelData: () => data };
      }
      createBufferSource() {
        const src = {
          buffer: null as null | { duration: number },
          loop: false,
          playbackRate: param(1),
          to: null as null | { gain: { value: number } },
          connect(n: { gain: { value: number } }) {
            src.to = n;
          },
          disconnect() {},
          start() {
            if (!src.loop && src.buffer && src.to) gains.push(src.to.gain.value);
          },
          stop() {},
        };
        return src;
      }
      resume() {
        return Promise.resolve();
      }
      suspend() {
        return Promise.resolve();
      }
      close() {
        return Promise.resolve();
      }
    }
    const g = globalThis as unknown as { window?: unknown };
    const had = 'window' in g;
    const prev = g.window;
    g.window = { AudioContext: FakeCtx, addEventListener() {} };
    try {
      const p = new PitchMatchSfxPlayer();
      p.setMuted(false);
      p.setActive(true);
      // a soft limiter, then a hard ceiling
      expect(compressors).toBe(2);
      const count = (fn: () => void) => {
        const n = gains.length;
        fn();
        return gains.length - n;
      };
      expect(count(() => p.play('tackle'))).toBe(1);
      expect(count(() => p.play('shoulder_bump'))).toBe(0);
      clock += PITCH_SFX_FAMILY_GAP.body + 0.01;
      expect(count(() => p.play('slide_skid'))).toBe(1);
      clock += 1;
      p.play('trap_chest');
      const alone = gains[gains.length - 1];
      clock += 1;
      p.play('net_slap');
      clock += 0.1;
      p.play('trap_chest');
      expect(gains[gains.length - 1]).toBeLessThan(alone * 0.6);
      clock += 2;
      p.setSpeed(4);
      const pass: PitchFeedEvent = { kind: 'pass', x: 0.5, y: 0.5, flight: 'ground_pass', speed: 12, zip: false, tone: 'kick_curl', toneGain: 0.8 };
      expect(count(() => p.playEvents([pass]))).toBe(0);
      expect(count(() => p.playEvents([{ kind: 'shot', x: 0.9, y: 0.5, power: true, header: false, isHome: true, tone: 'kick_curl' }]))).toBe(1);
      expect(count(() => p.playContacts([{ id: 'slide_skid', pan: 0, gain: 1 }]))).toBe(0);
      p.setMuted(true);
      clock += 2;
      expect(count(() => p.play('goal_roar'))).toBe(0);
      p.dispose();
    } finally {
      if (had) g.window = prev;
      else delete g.window;
    }
    expect(pitchMatchSrc).toMatch(/pollContactSounds\(contactSounds, sim, contactCues\)/);
  });

  it('11. the stands: a groan for the sitter that went begging, a roar for the save, the drum of the last ten minutes at 1x only', () => {
    const ctx = { userSide: 'home', bigMatch: true, derby: false, neutral: false, knockoutDecider: false } as const;
    const run = (speed: 1 | 4, events: PitchFeedEvent[], seconds: number, minute = 60) => {
      const d = createCrowdDirector(ctx);
      const out: string[] = [];
      for (let t = 0; t < seconds * 10; t += 1) {
        const step = stepCrowdDirector(
          d,
          { dt: 0.1, minute, homeGoals: 0, awayGoals: 0, ballX: 0.5, homeInPossession: null, speed },
          t === 0 ? events : [],
        );
        out.push(...step.reactions.map((r) => r.id));
      }
      return out;
    };
    const miss: PitchFeedEvent = { kind: 'chance_end', isHome: true, xg: 0.6, outcome: 'wide' };
    expect(run(1, [miss], 3)).toContain('crowd_groan');
    const big: PitchFeedEvent = { kind: 'save', x: 0.02, y: 0.5, caught: false, shooterIsHome: false, big: true };
    expect(run(1, [big], 1)).toContain('save_roar');
    expect(resolveCrowdReactions).toBeTypeOf('function');
    const late = run(1, [], 70, 86);
    expect(late).toContain('late_drum');
    expect(late).toContain('applause');
    expect(run(4, [], 70, 86)).not.toContain('late_drum');
  });
});
