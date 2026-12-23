import { describe, expect, it } from 'vitest';
import { FORMATIONS } from '../data/formations';
import { GK_PUNCH_OUT_MS, GK_PUNCH_WIDE_MS } from '../engine/pitchGoalkeeperEngine';
import { THROW_IN_PICKUP_SPEED, tryBeginOpenPlayRestart } from '../engine/pitchRestartEngine';
import { FIXED_DT, resolveNetBallAt, stageKickoffFormation, stepPitchSim } from '../engine/pitchSimEngine';
import type { PitchNetBallState, PitchRestartState, PitchSimState } from '../engine/pitchSimTypes';
import {
  applyBlockLunge,
  BLOCK_LUNGE_MAX_MS,
  GOAL_CROSSBAR_Z,
  GOAL_POST_Y_MAX,
  GOAL_POST_Y_MIN,
  SHOT_MAX_MEAN_MS,
  triggerPitchCallout,
} from '../engine/pitchSkillBallPhysics';
import { buildBaseFormationCoords } from '../engine/pitchTacticalParams';
import type { FormationId } from '../types/game';
import { makeHalf, MAX_TICKS } from './v1300TestKit';

const LENGTH = 105;
const WIDTH = 68;

interface Audit {
  nan: number;
  fastestBallMs: number;
  /** a ball that jumped without a restart, a cut or a boot (m in one step) */
  jumps: string[];
  fastestManMs: number;
  outOfPitch: number;
  stalePrev: number;
  restartMaxSec: number;
  goalsBooked: number;
  goalsShown: number;
  stopped: number;
  /** a dead ball played by a man put there in one step, or from more than a stride away */
  badKicks: string[];
  deadBalls: number;
}

function audit(s: PitchSimState): Audit {
  const a: Audit = {
    nan: 0,
    fastestBallMs: 0,
    jumps: [],
    fastestManMs: 0,
    outOfPitch: 0,
    stalePrev: 0,
    restartMaxSec: 0,
    goalsBooked: 0,
    goalsShown: 0,
    stopped: 0,
    badKicks: [],
    deadBalls: 0,
  };
  const men = [...s.homeAgents, ...s.awayAgents];
  const px = men.map((m) => m.x);
  const py = men.map((m) => m.y);
  let bx = s.ball.x;
  let by = s.ball.y;
  let restart = 0;
  let still = 0;
  let ticks = 0;
  const g0 = s.homeGoalsLive + s.awayGoalsLive;
  while (!s.completed && ticks < MAX_TICKS) {
    const wasDead = s.restart !== null || s.whistlePauseTimer > 0 || s.kickoffPending || s.director !== null;
    const set = s.restart;
    stepPitchSim(s, FIXED_DT);
    ticks += 1;
    if (set && !s.restart && set.phase !== 'walk') {
      const k = set.takerIdx + (set.teamIsHome ? 0 : 11);
      const off = Math.hypot((men[k].x - set.spotX) * LENGTH, (men[k].y - set.spotY) * WIDTH);
      const step = Math.hypot((men[k].x - px[k]) * LENGTH, (men[k].y - py[k]) * WIDTH);
      a.deadBalls += 1;
      if (step > 0.25 || (set.kind !== 'throw_in' && off > 2)) a.badKicks.push(`${set.kind}:${off.toFixed(2)}:${step.toFixed(2)}`);
    }
    const b = s.ball;
    if (![b.x, b.y, b.z, b.vx, b.vy, s.matchMinuteFloat].every(Number.isFinite)) a.nan += 1;
    const dead = wasDead || s.restart !== null || s.whistlePauseTimer > 0 || s.kickoffPending || s.director !== null;
    const gap = Math.hypot((b.x - bx) * LENGTH, (b.y - by) * WIDTH);
    if (!dead) {
      a.fastestBallMs = Math.max(a.fastestBallMs, gap / FIXED_DT);
      if (gap > 1.6) a.jumps.push(`${ticks}:${gap.toFixed(1)}:${b.flightType}`);
      still = gap < 1e-6 && b.ownerIdx === null ? still + FIXED_DT : 0;
      if (still > 5) a.stopped += 1;
    } else still = 0;
    bx = b.x;
    by = b.y;
    restart = s.restart ? restart + FIXED_DT : 0;
    a.restartMaxSec = Math.max(a.restartMaxSec, restart);
    men.forEach((m, i) => {
      if (m.sentOff) return;
      if (![m.x, m.y, m.vx, m.vy, m.facingAngle, m.animPhase].every(Number.isFinite)) a.nan += 1;
      const step = Math.hypot((m.x - px[i]) * LENGTH, (m.y - py[i]) * WIDTH);
      if (!dead) {
        a.fastestManMs = Math.max(a.fastestManMs, step / FIXED_DT);
        // where he is drawn coming from is where he was
        if (Math.hypot((m.prevX - px[i]) * LENGTH, (m.prevY - py[i]) * WIDTH) > 0.02) a.stalePrev += 1;
      }
      if (m.x < -0.06 || m.x > 1.06 || m.y < -0.08 || m.y > 1.08) a.outOfPitch += 1;
      px[i] = m.x;
      py[i] = m.y;
    });
  }
  a.goalsShown = s.homeGoalsLive + s.awayGoalsLive - g0;
  a.goalsBooked = s.liveEvents.filter((e) => /goal/.test(e.event.type) && !/miss|saved|disallow/.test(e.event.type)).length;
  return a;
}

describe('v13.0 the engine audit', () => {
  it('0. a corner that has waited too long is still run up to and struck at the ball, not from behind the flag', () => {
    const s = makeHalf(3, 'v1300-corner-cap');
    for (let t = 0; t < 240; t += 1) stepPitchSim(s, FIXED_DT);
    for (const m of [...s.homeAgents, ...s.awayAgents]) Object.assign(m, { vx: 0, vy: 0 });
    Object.assign(s.ball, { x: 1.004, y: 0.7, z: 0, prevX: 1.004, prevY: 0.7, prevZ: 0, vx: 0, vy: 0, vz: 0, flightType: 'loose' });
    Object.assign(s.ball, { ownerIdx: null, ownerTeamIsHome: null, lastTouchTeamIsHome: false, lastTouchIdx: 4 });
    s.director = null;
    s.restart = null;
    expect(tryBeginOpenPlayRestart(s, false)).toBe(true);
    const r = s.restart as PitchRestartState | null;
    expect(r?.kind).toBe('corner_kick');
    if (!r) return;
    let capped = false;
    let last = { x: 0, y: 0 };
    const taker = () => (r.teamIsHome ? s.homeAgents : s.awayAgents)[r.takerIdx];
    for (let t = 0; t < 1200 && s.restart; t += 1) {
      if (!capped && r.phase === 'ready') {
        capped = true;
        r.elapsed = 60;
      }
      last = { x: taker().x, y: taker().y };
      stepPitchSim(s, FIXED_DT);
    }
    expect(capped).toBe(true);
    expect(s.restart).toBeNull();
    expect(Math.hypot((taker().x - last.x) * LENGTH, (taker().y - last.y) * WIDTH)).toBeLessThan(0.2);
    expect(Math.hypot((taker().x - r.spotX) * LENGTH, (taker().y - r.spotY) * WIDTH)).toBeLessThan(1.6);
  });

  it('0b. no two men of a side line up on one spot at a kick-off, whatever the formation', () => {
    for (const formation of Object.keys(FORMATIONS) as FormationId[]) {
      for (const half of [1, 2] as const) {
        const s = makeHalf(0, 'v1300-kickoff', { half });
        for (const isHome of [true, false]) {
          const cache = isHome ? s.homeFormationCache : s.awayFormationCache;
          cache.formationId = formation;
          cache.coords = buildBaseFormationCoords(formation, isHome);
        }
        for (const kickoffIsHome of [true, false]) {
          stageKickoffFormation(s, kickoffIsHome);
          for (const side of [s.homeAgents, s.awayAgents]) {
            side.forEach((a, i) => {
              for (const b of side.slice(i + 1)) {
                const gap = Math.hypot((a.x - b.x) * LENGTH, (a.y - b.y) * WIDTH);
                expect(gap, `${formation} ${a.slotIndex}-${b.slotIndex}`).toBeGreaterThan(2);
              }
            });
          }
          // the referee waits clear of them all, off the ball
          const ref = s.referee!;
          for (const a of [...s.homeAgents, ...s.awayAgents]) {
            expect(Math.hypot((a.x - ref.x) * LENGTH, (a.y - ref.y) * WIDTH), `${formation} referee`).toBeGreaterThan(2);
          }
        }
      }
    }
  });

  it('0c. the label of a skill belongs to the man who did it, and to nobody when no one is there', () => {
    const s = makeHalf(0, 'v1300-callout');
    const man = s.awayAgents[7];
    triggerPitchCallout(s, '떨궈주기', man.x, man.y, false, 'flick_arc');
    expect(s.activeCallout?.idx).toBe(man.slotIndex);
    triggerPitchCallout(s, '떨궈주기', 0.99, 0.01, false, 'flick_arc');
    expect(s.activeCallout?.idx).toBeUndefined();
  });

  it('1. ten halves over five leagues and tactics: no NaN, no jumping ball, no racing man, no stuck restart, the score is the events', () => {
    for (let i = 0; i < 10; i += 1) {
      const s = makeHalf(i, 'v1300-audit', { half: i % 2 === 0 ? 1 : 2 });
      if (i % 3 === 1) for (const m of [...s.homeAgents, ...s.awayAgents]) m.staminaPct = 14;
      const a = audit(s);
      const at = `half ${i}`;
      expect(s.completed, at).toBe(true);
      expect(a.nan, at).toBe(0);
      expect(a.jumps, at).toEqual([]);
      expect(a.outOfPitch, at).toBe(0);
      expect(a.stalePrev, at).toBe(0);
      expect(a.stopped, at).toBe(0);
      expect(a.badKicks, at).toEqual([]);
      expect(a.restartMaxSec, at).toBeLessThan(12);
      // the hardest shot in football is under 60 m/s; it used to be possible to see one at 78
      expect(a.fastestBallMs, at).toBeLessThan(75);
      expect(a.fastestManMs, at).toBeLessThan(21);
      expect(a.goalsBooked, at).toBe(a.goalsShown);
    }
  }, 240_000);

  it('2. a punch goes twenty metres out and wide, not the length of the pitch', () => {
    expect(GK_PUNCH_OUT_MS).toBeGreaterThan(12);
    expect(Math.hypot(GK_PUNCH_OUT_MS, GK_PUNCH_WIDE_MS)).toBeLessThan(26);
    // hands gather a dead ball at a hand's pace
    expect(THROW_IN_PICKUP_SPEED * LENGTH).toBeLessThan(16);
    expect(SHOT_MAX_MEAN_MS).toBeLessThanOrEqual(45);
  });

  it('3. a block is a body thrown at the ball, never a slide across the grass standing up', () => {
    const s = makeHalf(1, 'v1300-lunge');
    const man = s.awayAgents[3];
    const x0 = man.x;
    const y0 = man.y;
    applyBlockLunge(man, x0 + 3 / LENGTH, y0, 0.02, FIXED_DT);
    const step = Math.hypot((man.x - x0) * LENGTH, (man.y - y0) * WIDTH);
    expect(step).toBeGreaterThan(0);
    expect(step / FIXED_DT).toBeLessThanOrEqual(BLOCK_LUNGE_MAX_MS + 1e-6);
  });

  it('4. a scored ball crosses the line, runs into the mesh, drops, hops once and lies still inside the goal', () => {
    const n: PitchNetBallState = {
      side: 'right',
      fromX: 0.99,
      fromY: 0.5,
      fromZ: 0.24,
      meshX: 1.02,
      meshY: 0.51,
      restX: 1.012,
      restY: 0.508,
      hitSec: 0.12,
      t: 0,
    };
    let last = resolveNetBallAt(n, 0);
    let deepest = 0;
    for (let t = 0; t < 4; t += FIXED_DT) {
      const at = resolveNetBallAt(n, t);
      expect(at.z).toBeGreaterThanOrEqual(0);
      expect(at.z).toBeLessThan(GOAL_CROSSBAR_Z);
      expect(at.y).toBeGreaterThan(GOAL_POST_Y_MIN);
      expect(at.y).toBeLessThan(GOAL_POST_Y_MAX);
      expect(Math.hypot((at.x - last.x) * LENGTH, (at.y - last.y) * WIDTH)).toBeLessThan(0.7);
      deepest = Math.max(deepest, at.x);
      last = at;
    }
    expect(deepest).toBeCloseTo(n.meshX, 2);
    expect(last).toEqual({ x: expect.closeTo(n.restX, 4), y: expect.closeTo(n.restY, 4), z: 0 });
  });

  it('5. the same seed played twice, or stepped in batches of 1 / 2 / 4 like the playback speeds, is the same match', () => {
    const play = (batch: number) => {
      const s = makeHalf(3, 'v1300-speed', { half: 2 });
      let ticks = 0;
      const trace: number[] = [];
      while (!s.completed && ticks < MAX_TICKS) {
        for (let k = 0; k < batch && !s.completed; k += 1) {
          stepPitchSim(s, FIXED_DT);
          ticks += 1;
          if (ticks % 40 === 0) trace.push(s.ball.x, s.ball.y);
        }
      }
      return JSON.stringify([ticks, s.homeGoalsLive, s.awayGoalsLive, s.rngState, s.stats, s.liveEvents, trace]);
    };
    const one = play(1);
    expect(play(2)).toBe(one);
    expect(play(4)).toBe(one);
  }, 120_000);
});
