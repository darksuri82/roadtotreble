/**
 * v14.0.1 the match without hitches: the painting and the sounds go to workers, the goals are drawn only
 * where the camera sees them and in fewer strokes - and every pixel and every sample stays what it was.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeCameraProjection, createPitchCameraState } from '../engine/pitchCameraEngine';
import type { PitchCameraProjection } from '../engine/pitchCameraEngine';
import {
  drawBakedPitchSpriteFrame,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_BACKGROUND_FRAME_COUNT,
  PITCH_SPRITE_ART_CELL,
  PITCH_SPRITE_ART_SCALE,
  PITCH_SPRITE_FRAME_COUNT,
  PITCH_SPRITE_VIEW_COUNT,
  PitchSpriteSheetCache,
  releaseHalfStepSpritePool,
  resolveHalfStepPoolCapacity,
} from '../engine/pitchPixelSprites';
import type { PitchSpriteBakeRequest, PitchSpriteStripCanvas } from '../engine/pitchPixelSprites';
import { createPitchSpriteBakeDesk } from '../engine/pitchSpriteBakeJobs';
import type { PitchSpriteBakeRequestMessage } from '../engine/pitchSpriteBakeJobs';
import type { OpenPitchSpriteBakePort, PitchSpriteBakePortHandlers } from '../engine/pitchSpriteBakePort';
import { PITCH_SFX_TAKES, PitchMatchSfxPlayer } from '../engine/pitchMatchSfx';
import { CROWD_BED_B_SECONDS, CROWD_BED_RATE, PITCH_SFX_IDS, PITCH_SFX_RECIPES, renderCrowdBed, renderSfxTake } from '../engine/pitchMatchSfxSynth';
import type { OpenPitchSfxRenderPort, PitchSfxRenderReply, PitchSfxRenderRequest } from '../engine/pitchSfxRenderPort';
import { drawPixelGoalsBackLayer, drawPixelGoalsFrontLayer, pixelLine } from '../engine/pitchStadiumRenderer';

// ---------------------------------------------------------------------------------------------------------
// A canvas that really keeps its pixels (putImageData only: all a strip ever gets)
// ---------------------------------------------------------------------------------------------------------

interface PixelCanvas extends PitchSpriteStripCanvas {
  pixels: Uint32Array;
}

function makePixelCanvas(w: number, h: number): PixelCanvas {
  const pixels = new Uint32Array(w * h);
  const ctx = {
    imageSmoothingEnabled: false,
    createImageData: (iw: number, ih: number) => ({ width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) }),
    putImageData: (img: { width: number; height: number; data: Uint8ClampedArray }, x: number, y: number) => {
      const words = new Uint32Array(img.data.buffer);
      for (let r = 0; r < img.height; r += 1) pixels.set(words.subarray(r * img.width, (r + 1) * img.width), (y + r) * w + x);
    },
  };
  return { width: w, height: h, pixels, getContext: () => ctx as unknown as CanvasRenderingContext2D } as unknown as PixelCanvas;
}

/** The bake worker without the thread: messages are cloned like the real ones and answered when `run` is called. */
function makeFakeBakeWorker() {
  const state = { opened: 0, closed: 0, inbox: [] as PitchSpriteBakeRequestMessage[], handlers: null as PitchSpriteBakePortHandlers | null, maxOut: 0 };
  let desk = createPitchSpriteBakeDesk();
  const open: OpenPitchSpriteBakePort = (handlers) => {
    state.opened += 1;
    state.handlers = handlers;
    desk = createPitchSpriteBakeDesk();
    return {
      painters: 1,
      post: (msg, transfer = []) => {
        state.inbox.push(structuredClone(msg, { transfer }));
        state.maxOut = Math.max(state.maxOut, state.inbox.filter((m) => m.t === 'bake').length);
      },
      close: () => {
        state.closed += 1;
        state.inbox = [];
      },
    };
  };
  const run = (messages = Number.POSITIVE_INFINITY) => {
    let n = 0;
    while (state.inbox.length > 0 && n < messages) {
      const cells = desk(state.inbox.shift()!);
      n += 1;
      if (cells) state.handlers!.onBaked(cells, 2);
    }
  };
  return { state, open, run };
}

const PLAYER: PitchSpriteBakeRequest = { playerId: 'p7', kitPrimary: '#c8102e', kitSecondary: '#f8fafc', isGk: false };
const KEEPER: PitchSpriteBakeRequest = { playerId: 'p1', kitPrimary: '#16a34a', kitSecondary: '#0f172a', isGk: true };

/** The two facing rows of one drawn cell. */
function cellPixels(cache: PitchSpriteSheetCache, req: PitchSpriteBakeRequest, f: number, view: number): number[] {
  const src = cache.getOrBake(req).frameSource!(f, view * 2)!;
  const canvas = src.canvas as PixelCanvas;
  const out: number[] = [];
  for (let y = 0; y < PITCH_SPRITE_ART_CELL * 2; y += 1) for (let x = 0; x < PITCH_SPRITE_ART_CELL; x += 1) out.push(canvas.pixels[y * canvas.width + src.sx + x]);
  return out;
}

describe('v14.0.1 the figures are painted off the main thread', () => {
  it('1. the worker paints the whole background order, and every cell is the one the main thread paints', () => {
    const fake = makeFakeBakeWorker();
    const off = new PitchSpriteSheetCache({ lazy: true, createCanvas: makePixelCanvas, openBakePort: fake.open });
    const here = new PitchSpriteSheetCache({ lazy: true, createCanvas: makePixelCanvas, openBakePort: () => null });
    for (const req of [PLAYER, KEEPER]) {
      off.getOrBake(req);
      here.getOrBake(req);
    }
    off.stepBackgroundBake(0);
    fake.state.handlers!.onReady();
    expect(off.isBakingOffThread).toBe(true);
    expect(here.isBakingOffThread).toBe(false);
    let pictures = 0;
    while (off.stepBackgroundBake() > 0 && pictures < 500) {
      const before = off.pendingFrameCount;
      fake.run();
      // a little per drawn picture, never a flood of finished cells in one
      expect(before - off.pendingFrameCount).toBeLessThanOrEqual(12);
      pictures += 1;
    }
    expect(off.pendingFrameCount).toBe(0);
    while (here.stepBackgroundBake(1000) > 0);
    // a few cells out at a time: one that is needed now is never far down the queue
    expect(fake.state.maxOut).toBeLessThanOrEqual(4);
    for (const req of [PLAYER, KEEPER]) {
      const a = off.getOrBake(req);
      const b = here.getOrBake(req);
      let compared = 0;
      for (let f = 0; f < PITCH_SPRITE_FRAME_COUNT; f += 1) {
        expect(a.isFrameBaked!(f)).toBe(b.isFrameBaked!(f));
        if (!a.isFrameBaked!(f)) continue;
        compared += 1;
        const want = cellPixels(here, req, f, 0);
        expect(want.some((v) => v !== 0)).toBe(true);
        expect(cellPixels(off, req, f, 0).every((v, i) => v === want[i])).toBe(true);
      }
      expect(compared).toBeGreaterThan(300);
    }
  });

  it('2. with the worker up the main thread paints nothing in the background; before that (or without one) it does as ever', () => {
    const fake = makeFakeBakeWorker();
    const cache = new PitchSpriteSheetCache({ lazy: true, createCanvas: makePixelCanvas, openBakePort: fake.open });
    cache.getOrBake(PLAYER);
    expect(cache.pendingFrameCount).toBe(PITCH_SPRITE_BACKGROUND_FRAME_COUNT);
    cache.stepBackgroundBake(0);
    expect(cache.pendingFrameCount).toBe(PITCH_SPRITE_BACKGROUND_FRAME_COUNT - 1);
    fake.state.handlers!.onReady();
    for (let i = 0; i < 20; i += 1) cache.stepBackgroundBake(1000);
    expect(cache.pendingFrameCount).toBe(PITCH_SPRITE_BACKGROUND_FRAME_COUNT - 1);
    fake.run();
    expect(cache.pendingFrameCount).toBeLessThan(PITCH_SPRITE_BACKGROUND_FRAME_COUNT - 1);
  });

  it('3. the first frame of an action orders the rest of it, ahead of the background and in every view', () => {
    const fake = makeFakeBakeWorker();
    const cache = new PitchSpriteSheetCache({ lazy: true, createCanvas: makePixelCanvas, openBakePort: fake.open });
    const plain = new PitchSpriteSheetCache({ lazy: true, createCanvas: makePixelCanvas, openBakePort: () => null });
    const entry = cache.getOrBake(PLAYER);
    cache.stepBackgroundBake(0);
    fake.state.handlers!.onReady();
    const run = PITCH_SPRITE_ACTION_SPECS.sprint;
    cache.stepBackgroundBake();
    for (let view = 1; view < PITCH_SPRITE_VIEW_COUNT; view += 1) entry.frameSource!(run.startFrame + 2, view * 2);
    fake.run();
    expect(cache.pendingFrameCount).toBeGreaterThan(300);
    // no budget left: whatever is drawn now had to be ready
    cache.beginRenderFrame(0);
    plain.beginRenderFrame(Number.POSITIVE_INFINITY);
    for (let view = 1; view < PITCH_SPRITE_VIEW_COUNT; view += 1) {
      for (let i = 0; i < run.frameCount; i += 1) {
        expect(cellPixels(cache, PLAYER, run.startFrame + i, view)).toEqual(cellPixels(plain, PLAYER, run.startFrame + i, view));
      }
    }
  });

  it('3-1. a player whose frame is not in yet keeps the one he was drawn with - never a standing pose - and not for long', () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    try {
      const fake = makeFakeBakeWorker();
      const cache = new PitchSpriteSheetCache({ lazy: true, createCanvas: makePixelCanvas, openBakePort: fake.open });
      const entry = cache.getOrBake(PLAYER);
      cache.stepBackgroundBake(0);
      fake.state.handlers!.onReady();
      const run = PITCH_SPRITE_ACTION_SPECS.sprint;
      const kick = PITCH_SPRITE_ACTION_SPECS.pass_kick;
      cache.beginRenderFrame(4);
      const last = entry.frameSource!(run.startFrame, 2);
      // the picture has no time left for painting (a budget of nothing): he stays as he was ...
      cache.beginRenderFrame(0);
      expect(entry.frameSource!(kick.startFrame, 0)).toBe(last);
      expect(entry.isFrameBaked!(kick.startFrame)).toBe(false);
      vi.advanceTimersByTime(17);
      // ... and the next one has it, from the worker
      fake.run();
      cache.beginRenderFrame(0);
      expect(entry.isFrameBaked!(kick.startFrame)).toBe(true);
      expect(entry.frameSource!(kick.startFrame, 0)).not.toBe(last);
      // the worker is silent: after a twentieth of a second the main thread paints it within its own 4ms
      const shot = PITCH_SPRITE_ACTION_SPECS.header_jump;
      cache.beginRenderFrame(0);
      const held = entry.frameSource!(shot.startFrame, 0);
      vi.advanceTimersByTime(60);
      cache.beginRenderFrame(4);
      expect(entry.frameSource!(shot.startFrame, 0)).not.toBe(held);
      expect(entry.isFrameBaked!(shot.startFrame)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('4. a worker that breaks hands the work back; a strip let go is never written to; closing ends the worker', () => {
    const fake = makeFakeBakeWorker();
    const cache = new PitchSpriteSheetCache({ lazy: true, createCanvas: makePixelCanvas, openBakePort: fake.open });
    cache.getOrBake(PLAYER);
    const keeper = cache.getOrBake(KEEPER);
    cache.stepBackgroundBake(0);
    fake.state.handlers!.onReady();
    expect(cache.delete(keeper.cacheKey)).toBe(true);
    expect(() => fake.run(4)).not.toThrow();
    fake.state.handlers!.onFail();
    expect(cache.isBakingOffThread).toBe(false);
    let guard = 0;
    while (cache.stepBackgroundBake(1000) > 0 && guard < 2000) guard += 1;
    expect(cache.pendingFrameCount).toBe(0);
    expect(fake.state.opened).toBe(1);

    const second = makeFakeBakeWorker();
    const other = new PitchSpriteSheetCache({ lazy: true, createCanvas: makePixelCanvas, openBakePort: second.open });
    other.getOrBake(PLAYER);
    other.stepBackgroundBake(0);
    second.state.handlers!.onReady();
    other.dispose();
    expect(second.state.closed).toBe(1);
    expect(other.isBakingOffThread).toBe(false);
  });
});

describe('v14.0.1 the half-step pool', () => {
  const made: { width: number; height: number; draws: number }[] = [];
  beforeEach(() => {
    made.length = 0;
    vi.stubGlobal('document', {
      createElement: () => {
        const c = { width: 0, height: 0, draws: 0, getContext: () => ctx };
        const ctx = { imageSmoothingEnabled: false, clearRect: () => undefined, drawImage: () => (c.draws += 1) };
        made.push(c);
        return c;
      },
    });
  });
  afterEach(() => {
    releaseHalfStepSpritePool();
    vi.unstubAllGlobals();
  });

  it('5. twenty-five figures on the pitch are resampled once each, not again every frame', () => {
    const cache = new PitchSpriteSheetCache({ lazy: true, createCanvas: makePixelCanvas, openBakePort: () => null });
    const entries = Array.from({ length: 25 }, (_, i) => cache.getOrBake({ ...PLAYER, playerId: `p${i}` }));
    const ctx = { imageSmoothingEnabled: false, drawImage: () => undefined } as unknown as CanvasRenderingContext2D;
    const frame = PITCH_SPRITE_ACTION_SPECS.idle.startFrame;
    for (let n = 0; n < 40; n += 1) entries.forEach((e, i) => drawBakedPitchSpriteFrame(ctx, e, frame + (i % 3), i % 2, 100, 100, 1, 2.5 * PITCH_SPRITE_ART_SCALE));
    const resamples = made.reduce((sum, c) => sum + c.draws, 0) / 2;
    expect(resamples).toBe(25);
    expect(resolveHalfStepPoolCapacity(96)).toBe(256);
    expect(resolveHalfStepPoolCapacity(160)).toBe(163);
    expect(resolveHalfStepPoolCapacity(400)).toBe(64);
  });
});

// ---------------------------------------------------------------------------------------------------------
// The goals: the same pixels as v14.0.0
// ---------------------------------------------------------------------------------------------------------

type P = { x: number; y: number };
/** v14.0.0's line, pixel by pixel - what the net has to go on looking like. */
function oldPixelLine(paint: (x: number, y: number) => void, a: P, b: P): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
  for (let i = 0; i <= n; i += 1) paint(Math.round(a.x + dx * (i / n)), Math.round(a.y + dy * (i / n)));
}

/** Counts how often each screen pixel is painted by rectangles, colour by colour, plus every other call. */
function paintLog(w: number, h: number) {
  const hits = new Map<string, number>();
  const log = { rects: 0, quads: 0, hits };
  let style = '';
  const ctx = {
    set fillStyle(v: string) {
      style = v;
    },
    imageSmoothingEnabled: false,
    save: () => undefined,
    restore: () => undefined,
    beginPath: () => undefined,
    moveTo: () => undefined,
    lineTo: () => undefined,
    closePath: () => undefined,
    fill: () => (log.quads += 1),
    fillRect: (x: number, y: number, rw: number, rh: number) => {
      log.rects += 1;
      for (let py = y; py < y + rh; py += 1) {
        for (let px = x; px < x + rw; px += 1) {
          if (px < 0 || py < 0 || px >= w || py >= h) continue;
          const key = `${px},${py},${style}`;
          hits.set(key, (hits.get(key) ?? 0) + 1);
        }
      }
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, log };
}

describe('v14.0.1 the goals', () => {
  const W = 960;
  const H = 520;
  const projAt = (x: number, y = 0.5): PitchCameraProjection => computeCameraProjection(createPitchCameraState(x, y, 1, 'wide_tv'), W, H);

  it('6. a goal the camera cannot see costs nothing; one it can see is all there', () => {
    const both = (proj: PitchCameraProjection, ripple: Parameters<typeof drawPixelGoalsBackLayer>[2] = null) => {
      const { ctx, log } = paintLog(W, H);
      drawPixelGoalsBackLayer(ctx, proj, ripple);
      drawPixelGoalsFrontLayer(ctx, proj, ripple);
      return log;
    };
    const mid = both(projAt(0.5));
    expect(mid.rects + mid.quads).toBe(0);
    // walk the camera from end to end: whatever is skipped had nothing on the screen
    for (let x = 0; x <= 1.0001; x += 0.02) {
      const proj = projAt(x);
      // the same view on a screen three pitches wide draws both goals: only what falls in the real one counts
      const wide = { ...proj, halfViewX: proj.halfViewX * 40, halfViewY: proj.halfViewY * 40 };
      for (const ripple of [null, { side: 'left' as const, intensity: 0.93, impactY: 0.46, impactZ: 0.3, power: 1 }, { side: 'right' as const, intensity: 0.7, impactY: 0.54, impactZ: 0.1, power: 1 }]) {
        expect([...both(proj, ripple).hits].sort()).toEqual([...both(wide, ripple).hits].sort());
      }
    }
  });

  it('7. a strand laid down in runs covers exactly the pixels it did one by one, as often as it did', () => {
    let painted = 0;
    let strokes = 0;
    for (let i = 0; i < 1200; i += 1) {
      const a = { x: 100 + ((i * 7.31) % 40), y: 100 + ((i * 3.77) % 40) };
      const len = 0.4 + (i % 37);
      const b = { x: a.x + Math.cos(i * 0.37) * len, y: a.y + Math.sin(i * 0.37) * len };
      if (i % 5 === 0) b.x = a.x + (i % 3) * 0.6;
      const want = new Map<string, number>();
      oldPixelLine((x, y) => want.set(`${x},${y},net`, (want.get(`${x},${y},net`) ?? 0) + 1), a, b);
      const { ctx, log } = paintLog(W, H);
      pixelLine(ctx, a, b, 'net');
      expect([...log.hits].sort()).toEqual([...want].sort());
      painted += [...want.values()].reduce((sum, n) => sum + n, 0);
      strokes += log.rects;
    }
    expect(strokes).toBeLessThan(painted * 0.6);
  });
});

// ---------------------------------------------------------------------------------------------------------
// The sounds
// ---------------------------------------------------------------------------------------------------------

class FakeParam {
  value = 0;
  setTargetAtTime(): void {
    /* not needed */
  }
  cancelScheduledValues(): void {
    /* not needed */
  }
}
interface Played {
  buffer: { duration: number; data: Float32Array } | null;
  loop: boolean;
}
function fakeAudio() {
  const played: Played[] = [];
  const node = () => ({ gain: new FakeParam(), pan: new FakeParam(), connect: () => undefined, disconnect: () => undefined });
  class FakeAudioContext {
    state = 'running';
    currentTime = 0;
    sampleRate = 48000;
    destination = {};
    createGain() {
      return node();
    }
    createStereoPanner() {
      return node();
    }
    createDynamicsCompressor() {
      return { ...node(), threshold: new FakeParam(), knee: new FakeParam(), ratio: new FakeParam(), attack: new FakeParam(), release: new FakeParam() };
    }
    createBuffer(_c: number, length: number, rate: number) {
      const data = new Float32Array(length);
      return { duration: length / rate, data, getChannelData: () => data };
    }
    createBufferSource() {
      const src = { buffer: null as Played['buffer'], loop: false, playbackRate: new FakeParam(), onended: null, connect: () => undefined, disconnect: () => undefined, stop: () => undefined, start: () => played.push(src) };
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
  return { played, FakeAudioContext };
}

function makeFakeSfxWorker() {
  const state = { asked: [] as PitchSfxRenderRequest[], inbox: [] as PitchSfxRenderRequest[], closed: 0, reply: null as ((r: PitchSfxRenderReply) => void) | null, fail: null as (() => void) | null, maxOut: 0 };
  const open: OpenPitchSfxRenderPort = (onReply, onFail) => {
    state.reply = onReply;
    state.fail = onFail;
    return {
      post: (req) => {
        state.asked.push(req);
        state.inbox.push(req);
        state.maxOut = Math.max(state.maxOut, state.inbox.length);
      },
      close: () => {
        state.closed += 1;
      },
    };
  };
  const answer = () => {
    const req = state.inbox.shift();
    if (!req) return false;
    const data =
      req.id === 'bed_a' ? renderCrowdBed(CROWD_BED_RATE) : req.id === 'bed_b' ? renderCrowdBed(CROWD_BED_RATE, CROWD_BED_B_SECONDS, 'b') : renderSfxTake(PITCH_SFX_RECIPES[req.id], req.id, req.take, req.rate);
    state.reply!({ id: req.id, take: req.take, data });
    return true;
  };
  return { state, open, answer };
}

describe('v14.0.1 the sounds are made off the main thread', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const start = (worker: ReturnType<typeof makeFakeSfxWorker>) => {
    const audio = fakeAudio();
    vi.stubGlobal('window', { AudioContext: audio.FakeAudioContext, addEventListener: () => undefined, removeEventListener: () => undefined });
    const player = new PitchMatchSfxPlayer(worker.open);
    player.setActive(true);
    vi.advanceTimersByTime(5);
    return { audio, player };
  };

  it('8. every take and both beds come from the worker, then it is let go', () => {
    const worker = makeFakeSfxWorker();
    const { audio } = start(worker);
    while (worker.answer());
    vi.advanceTimersByTime(1000);
    while (worker.answer());
    const takes = worker.state.asked.filter((r) => r.id !== 'bed_a' && r.id !== 'bed_b');
    expect(new Set(takes.map((r) => `${r.id}#${r.take}`)).size).toBe(PITCH_SFX_IDS.length * PITCH_SFX_TAKES);
    expect(takes).toHaveLength(PITCH_SFX_IDS.length * PITCH_SFX_TAKES);
    expect(worker.state.maxOut).toBeLessThanOrEqual(2);
    expect(audio.played.filter((p) => p.loop)).toHaveLength(2);
    expect(worker.state.closed).toBe(1);
  });

  it('9. a long sound that is not ready jumps the queue and is heard a moment late - never rendered mid-play, never long after', () => {
    const worker = makeFakeSfxWorker();
    const { audio, player } = start(worker);
    player.play('goal_roar');
    expect(audio.played).toHaveLength(0);
    // the two already out, then the roar
    worker.answer();
    worker.answer();
    worker.answer();
    const heard = audio.played.filter((p) => !p.loop);
    expect(heard).toHaveLength(1);
    const roars = Array.from({ length: PITCH_SFX_TAKES }, (_, k) => renderSfxTake(PITCH_SFX_RECIPES.goal_roar, 'goal_roar', k, PITCH_SFX_RECIPES.goal_roar.rate ?? 32000));
    expect(roars.some((r) => r.length === heard[0].buffer!.data.length && r.every((v, i) => v === heard[0].buffer!.data[i]))).toBe(true);
    player.play('awakening');
    vi.advanceTimersByTime(600);
    while (worker.answer());
    expect(audio.played.filter((p) => !p.loop)).toHaveLength(1);
  });

  it('10. a worker that breaks leaves nothing out: the rest is rendered here, in idle moments', () => {
    const worker = makeFakeSfxWorker();
    const { audio, player } = start(worker);
    worker.state.fail!();
    expect(audio.played.filter((p) => p.loop)).toHaveLength(1);
    player.play('goal_roar');
    expect(audio.played.filter((p) => !p.loop)).toHaveLength(1);
    vi.advanceTimersByTime(60_000);
    expect(audio.played.filter((p) => p.loop)).toHaveLength(2);
  });
});
