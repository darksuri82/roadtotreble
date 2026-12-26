/** v15.0 the hits: bursts, shivers, the ball gone flat. Picture only, light at 2x, none at 4x. */
import { describe, expect, it } from 'vitest';
import pitchSrc from '../components/league/PitchMatch2D.tsx?raw';
import artSrc from '../engine/pitchImpactArt.ts?raw';
import { drawGroundRing, drawHitStar, drawPuff, IMPACT_TONES, resolveImpactTone } from '../engine/pitchImpactArt';
import type { ImpactToneId } from '../engine/pitchImpactArt';
import {
  BALL_PUNCH_SEC,
  BODY_FLASH_SEC,
  BODY_JOLT_SEC,
  HEADED_BALL_MIN_Z,
  HEADED_BALL_REACH_M,
  IMPACT_HITSTOP_GAP_SEC,
  IMPACT_HITSTOP_MAX_FRAMES,
  resolveBallPunchScale,
  resolveBodyFlashAlpha,
  resolveBodyJoltPx,
  resolveHeadedBallPull,
  resolveImpactHitstopSec,
  resolveImpactHoldGapSec,
  resolveStrikePower,
} from '../engine/pitchImpactFx';
import type { ImpactHitstopKind } from '../engine/pitchImpactFx';
import { CRISP_QUARTER_STEP_MIN_DPR, resolveCrispSpriteScale, resolveFigureSizeMult } from '../engine/pitchCrispScale';
import { MAX_PITCH_FX_SLOTS, PitchFxPool } from '../engine/pitchPixelSprites';

const KINDS: readonly ImpactHitstopKind[] = ['strike', 'acrobatic', 'header', 'save', 'woodwork', 'tackle', 'goal'];

/** Counts the squares a shape paints and where they lie. */
function recorder() {
  const cells: { x: number; y: number; w: number; h: number; c: string }[] = [];
  const ctx = {
    fillStyle: '',
    globalAlpha: 1,
    fillRect(x: number, y: number, w: number, h: number) {
      cells.push({ x, y, w, h, c: String(ctx.fillStyle) });
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, cells };
}

describe('v15.0 the hold', () => {
  it('is a few frames at 1x, half of that at 2x, none at 4x or for less motion', () => {
    for (const kind of KINDS) {
      const one = resolveImpactHitstopSec(kind, 1, false);
      expect(one * 60, kind).toBeGreaterThanOrEqual(3 - 1e-9);
      expect(one * 60, kind).toBeLessThanOrEqual(IMPACT_HITSTOP_MAX_FRAMES + 1e-9);
      expect(resolveImpactHitstopSec(kind, 2, false), kind).toBeLessThan(one);
      expect(resolveImpactHitstopSec(kind, 4, false), kind).toBe(0);
      expect(resolveImpactHitstopSec(kind, 1, true), kind).toBe(0);
    }
    expect(resolveImpactHitstopSec('strike', 1, false, 30)).toBeGreaterThan(resolveImpactHitstopSec('strike', 1, false, 20));
  });

  it('how a shot ended is felt even right after the strike', () => {
    for (const kind of ['save', 'goal', 'woodwork'] as const) expect(resolveImpactHoldGapSec(kind)).toBeLessThan(0.2);
    for (const kind of ['strike', 'header', 'tackle', 'acrobatic'] as const) expect(resolveImpactHoldGapSec(kind)).toBe(IMPACT_HITSTOP_GAP_SEC);
  });
});

describe('v15.0 the body and the ball', () => {
  it('the struck man shivers by whole pixels both ways and is still again in a fifth of a second', () => {
    const seen = new Set<number>();
    for (let t = 0; t < BODY_JOLT_SEC + 0.1; t += 1 / 120) seen.add(resolveBodyJoltPx(t, 3));
    expect(Math.max(...seen)).toBe(3);
    expect(Math.min(...seen)).toBeLessThan(0);
    for (const px of seen) expect(Number.isInteger(px)).toBe(true);
    expect(resolveBodyJoltPx(BODY_JOLT_SEC, 3)).toBe(0);
    expect(resolveBodyJoltPx(0, 0)).toBe(0);
    expect(resolveBodyFlashAlpha(0)).toBeGreaterThan(resolveBodyFlashAlpha(BODY_FLASH_SEC * 0.8));
    expect(resolveBodyFlashAlpha(BODY_FLASH_SEC)).toBe(0);
  });

  it('the ball is flat while the picture holds, long as it leaves and round again', () => {
    const held = resolveBallPunchScale(0.02, 0.05, 1);
    expect(held.along).toBeLessThan(1);
    expect(held.across).toBeGreaterThan(1);
    const off = resolveBallPunchScale(0.051, 0.05, 1);
    expect(off.along).toBeGreaterThan(1);
    expect(off.across).toBeLessThan(1);
    expect(resolveBallPunchScale(0.05 + BALL_PUNCH_SEC, 0.05, 1)).toEqual({ along: 1, across: 1 });
    expect(resolveBallPunchScale(0.02, 0.05, 0)).toEqual({ along: 1, across: 1 });
    expect([resolveStrikePower(5), resolveStrikePower(60)]).toEqual([0, 1]);
    expect(resolveStrikePower(28)).toBeGreaterThan(resolveStrikePower(18));
  });

  it('a ball at head height goes up to the head of the man beside it, a ball on the turf never', () => {
    expect(resolveHeadedBallPull(0.5, 0.12)).toBe(1);
    expect(resolveHeadedBallPull(0.5, 0)).toBe(0);
    expect(resolveHeadedBallPull(0.5, HEADED_BALL_MIN_Z)).toBe(0);
    expect(resolveHeadedBallPull(HEADED_BALL_REACH_M, 0.12)).toBe(0);
    // no jump on the way in or up
    for (let i = 0; i < 40; i += 1) {
      expect(Math.abs(resolveHeadedBallPull(i * 0.06, 0.12) - resolveHeadedBallPull((i + 1) * 0.06, 0.12))).toBeLessThan(0.06);
      expect(Math.abs(resolveHeadedBallPull(0.5, i * 0.002) - resolveHeadedBallPull(0.5, (i + 1) * 0.002))).toBeLessThan(0.1);
    }
  });
});

describe('v15.0 the shapes', () => {
  it('each contact has its own colour, and the colour finds its tone again', () => {
    const ids = Object.keys(IMPACT_TONES) as ImpactToneId[];
    expect(new Set(ids.map((id) => IMPACT_TONES[id].mid)).size).toBe(ids.length);
    for (const id of ids) expect(resolveImpactTone(IMPACT_TONES[id].mid)).toEqual(IMPACT_TONES[id]);
  });

  it('the star is whole pixels with a white heart, empties from the middle and is gone at the end', () => {
    const at = (t: number) => {
      const { ctx, cells } = recorder();
      drawHitStar(ctx, 100, 100, 26, 2, t, 0.4, 7, IMPACT_TONES.strike);
      return cells;
    };
    const open = at(0.15);
    expect(open.length).toBeGreaterThan(20);
    for (const c of open) expect([Number.isInteger(c.x), Number.isInteger(c.y)]).toEqual([true, true]);
    const heart = (cells: typeof open) => cells.filter((c) => c.x <= 100 && c.x + c.w > 100 && c.y <= 100 && c.y + c.h > 100).length;
    expect(heart(open)).toBeGreaterThan(0);
    expect(heart(at(0.85))).toBe(0);
    expect(at(1)).toEqual([]);
    expect(at(0.15)).toEqual(open);
  });

  it('the ring and the puff paint and end', () => {
    for (const paint of [
      (t: number, ctx: CanvasRenderingContext2D) => drawGroundRing(ctx, 50, 50, 20, 2, t, '#ffffff'),
      (t: number, ctx: CanvasRenderingContext2D) => drawPuff(ctx, 50, 50, 8, 2, t, '#e8dcc0', '#d8c7a0', '#a08c60'),
    ]) {
      const a = recorder();
      paint(0.2, a.ctx);
      expect(a.cells.length).toBeGreaterThan(4);
      const b = recorder();
      paint(1, b.ctx);
      expect(b.cells).toEqual([]);
    }
    expect(artSrc).not.toContain('Math.random');
  });
});

describe('v15.0 the pool and the pitch', () => {
  it('nothing new is spawned at 4x', () => {
    const pool = new PitchFxPool();
    expect(MAX_PITCH_FX_SLOTS).toBe(128);
    for (const kind of ['hit_star', 'ground_ring', 'strike_grain', 'turf_shard', 'puff_cloud'] as const) {
      expect(pool.spawn({ kind, x: 0.5, y: 0.5, speedMult: 4 }), kind).toBe(0);
      expect(pool.spawn({ kind, x: 0.5, y: 0.5, speedMult: 1 }), kind).toBeGreaterThan(0);
    }
  });

  it('the figures: finer steps on dense phones, larger on a small pitch, and a chosen size is kept', () => {
    expect(resolveCrispSpriteScale(1.5, 1)).toBe(1.5);
    expect(resolveCrispSpriteScale(2.24, CRISP_QUARTER_STEP_MIN_DPR)).toBe(2.25);
    expect(resolveCrispSpriteScale(2.24, 2)).toBe(2.5);
    expect(resolveCrispSpriteScale(1.8, 1, 1.5)).toBe(1.5);
    expect(resolveFigureSizeMult(390)).toBeGreaterThan(resolveFigureSizeMult(1280));
    expect(resolveFigureSizeMult(1280)).toBeCloseTo(1.15);
  });

  it('is picture only: the pitch never hands a hold, a shiver or a pull to the engine', () => {
    for (const name of ['renderHitstopTimer', 'joltAge', 'headPull', 'ballPunchAge']) {
      expect(pitchSrc).not.toMatch(new RegExp(`stepPitchSim\\([^)]*${name}`));
      expect(pitchSrc).not.toMatch(new RegExp(`sim\\.[\\w.]+ = [^;\\n]*${name}`));
    }
    // the bursts wait until the ball is drawn and go off where it is
    expect(pitchSrc).toContain('ballBursts.push(');
    // a header needs the ball at the head
    expect(pitchSrc).toContain("cue.kind === 'header_shock' && resolveHeadedBallPull(");
  });
});
