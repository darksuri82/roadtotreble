import { describe, expect, it } from 'vitest';
import { FORMATIONS } from '../data/formations';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import { clearBallCarry, createBallCarry, resolveBootPoints, resolveStrikeContact, stepBallCarry } from '../engine/pitchBallCarry';
import type { BallCarryBody } from '../engine/pitchBallCarry';
import { PITCH_WORLD_TURF_H, PITCH_WORLD_TURF_W } from '../engine/pitchCameraEngine';
import { resolveAgentFootLock } from '../engine/pitchGaitFootLock';
import { createMotionDrawView, PITCH_SPRITE_ACTION_SPECS, resolveAgentSpriteFrame, resolveMotionDrawView } from '../engine/pitchPixelSprites';
import { createPitchSimState, stepPitchSim } from '../engine/pitchSimEngine';
import type { PitchSpriteAction } from '../engine/pitchSimTypes';
import type { Player } from '../types/player';

const squad = (offset: number): Player[] => {
  const used = new Set<string>();
  return FORMATIONS['4-3-3'].slots.map((s, i) => {
    const p = ALL_PLAYERS.slice(offset * 20).find((q) => !used.has(q.id) && q.position === s.position) ?? ALL_PLAYERS[i];
    used.add(p.id);
    return p;
  });
};
const side = (starters: Player[], managerOvr: number) => ({
  formation: '4-3-3' as const,
  tactic: 'balanced' as const,
  starters,
  chemistry: calculateChemistry('4-3-3', starters, 'balanced', null),
  managerTraitId: null,
  managerOvr,
});
const newMatch = (seed: string) =>
  createPitchSimState({
    seed,
    homeTeamId: 'h',
    awayTeamId: 'a',
    home: side(squad(0), 84),
    away: side(squad(2), 83),
    targetHomePossession: 52,
    homeShotsTarget: 11,
    awayShotsTarget: 10,
    homeXgTarget: 1.5,
    awayXgTarget: 1.2,
    events: [],
    half: 1,
    startMinute: 1,
  } as unknown as Parameters<typeof createPitchSimState>[0]);

const bodyOf = (action: PitchSpriteAction, frame: number, over: Partial<BallCarryBody> = {}): BallCarryBody => ({
  id: 3,
  frameIndex: PITCH_SPRITE_ACTION_SPECS[action].startFrame + frame,
  row: 0,
  lockX: 0,
  lockY: 0,
  ballX: 20,
  ballY: 0,
  ballZ: 0.015,
  runX: 100,
  runY: 0,
  running: true,
  ...over,
});
const gapOf = (b: BallCarryBody, x: number, y: number): number => {
  const p = resolveBootPoints(b.frameIndex, b.row >> 1);
  const m = (b.row & 1) === 1 ? -1 : 1;
  return Math.min(...[0, 1, 2, 3].map((i) => Math.hypot(b.ballX + x - p.x[i] * m - b.lockX, b.ballY + y - p.y[i] - b.lockY)));
};
const pct = (v: number[], q: number) => [...v].sort((a, b) => a - b)[Math.floor(q * (v.length - 1))];

describe('v15.1.0 the ball is drawn at the feet of the man who has it', () => {
  it('1. over forty seconds of play it is drawn a good deal nearer to the boots than the match has it, and the match is not touched', { timeout: 40_000 }, () => {
    const sim = newMatch('ball-at-feet');
    const plain = newMatch('ball-at-feet');
    const carry = createBallCarry();
    const view = createMotionDrawView();
    const lock = { x: 0, y: 0 };
    const was: number[] = [];
    const now: number[] = [];
    const runWas: number[] = [];
    const runNow: number[] = [];
    for (let i = 0; i < 40 * 60; i += 1) {
      stepPitchSim(sim);
      stepPitchSim(plain);
      const { ball } = sim;
      const man = ball.ownerIdx === null ? null : (ball.ownerTeamIsHome ? sim.homeAgents : sim.awayAgents)[ball.ownerIdx];
      let body: BallCarryBody | null = null;
      if (man && !man.gkBallInHands) {
        const drawn = resolveMotionDrawView(man, view);
        const frame = resolveAgentSpriteFrame(drawn ?? man, 1, null);
        resolveAgentFootLock(frame, frame.row, drawn, man.gaitDress, 1, 1, lock);
        body = {
          id: (ball.ownerIdx ?? 0) + (ball.ownerTeamIsHome ? 0 : 11),
          frameIndex: frame.frameIndex,
          row: frame.row,
          lockX: lock.x,
          lockY: lock.y,
          ballX: (ball.x - man.x) * PITCH_WORLD_TURF_W,
          ballY: (ball.y - man.y) * PITCH_WORLD_TURF_H,
          ballZ: ball.z,
          runX: man.vx * PITCH_WORLD_TURF_W,
          runY: man.vy * PITCH_WORLD_TURF_H,
          running: Math.hypot(man.vx * 105, man.vy * 68) > 0.8,
        };
      }
      stepBallCarry(carry, body, 1 / 60);
      expect(Number.isFinite(carry.x) && Number.isFinite(carry.y)).toBe(true);
      if (!body || ball.z >= 0.02 || ball.ownerIdx === 0) continue;
      was.push(gapOf(body, 0, 0));
      now.push(gapOf(body, carry.x, carry.y));
      if (/^(dribble_run|sprint|knock_on_sprint|gait_curve)/.test(actionOf(body.frameIndex))) {
        runWas.push(gapOf(body, 0, 0));
        runNow.push(gapOf(body, carry.x, carry.y));
      }
    }
    expect(was.length).toBeGreaterThan(400);
    expect(pct(now, 0.5)).toBeLessThan(9);
    expect(pct(now, 0.9)).toBeLessThan(pct(was, 0.9) * 0.65);
    if (runWas.length > 60) expect(pct(runNow, 0.5)).toBeLessThan(pct(runWas, 0.5) * 0.7);
    expect([sim.ball.x, sim.ball.y, sim.simTime, sim.homeAgents[4].x]).toEqual([plain.ball.x, plain.ball.y, plain.simTime, plain.homeAgents[4].x]);
  });

  it('2. on a run it stays in front of the leading boot in every frame and every view', () => {
    const { frameCount } = PITCH_SPRITE_ACTION_SPECS.dribble_run;
    for (let row = 0; row < 10; row += 1) {
      const way = [0, 45, -45, 90, -90][row >> 1] * (Math.PI / 180);
      const m = row & 1 ? -1 : 1;
      for (let f = 0; f < frameCount; f += 1) {
        const run = { runX: Math.cos(way) * m * 90, runY: Math.sin(way) * 60 };
        const len = Math.hypot(run.runX, run.runY);
        const b = bodyOf('dribble_run', f, { row, ...run, ballX: (run.runX / len) * 24, ballY: (run.runY / len) * 24 });
        const c = stepBallCarry(createBallCarry(), b, 10);
        expect(gapOf(b, c.x, c.y), `row ${row} frame ${f}`).toBeLessThan(17);
        const ahead = ((b.ballX + c.x) * run.runX + (b.ballY + c.y) * run.runY) / len;
        expect(ahead, `row ${row} frame ${f}`).toBeGreaterThan(0);
      }
    }
  });

  it('3. a knock past him still runs away from him, and a ball in the air is left alone', () => {
    const near = bodyOf('sprint', 0, { ballX: 24 });
    const far = bodyOf('sprint', 0, { ballX: 80 });
    const a = stepBallCarry(createBallCarry(), near, 10);
    const b = stepBallCarry(createBallCarry(), far, 10);
    expect(80 + b.x).toBeGreaterThan(24 + a.x + 20);
    const up = stepBallCarry(createBallCarry(), bodyOf('sprint', 0, { ballZ: 0.4 }), 10);
    expect([up.x, up.y]).toEqual([0, 0]);
  });

  it('4. a kick sets it off from the toe that strikes it, and within a fifth of a second it is where the match has it', () => {
    const at = resolveStrikeContact(PITCH_SPRITE_ACTION_SPECS.pass_kick.startFrame);
    expect(at).not.toBeNull();
    const contact = at!.frame - PITCH_SPRITE_ACTION_SPECS.pass_kick.startFrame;
    const c = createBallCarry();
    stepBallCarry(c, bodyOf('dribble_run', 0, { ballX: 12 }), 10);
    const kicked = bodyOf('pass_kick', contact, { ballX: 14, ballY: 1 });
    stepBallCarry(c, null, 0, kicked);
    const toe = resolveBootPoints(at!.frame, 0);
    const i = at!.right ? 0 : 2;
    expect(Math.hypot(kicked.ballX + c.x - toe.x[i], kicked.ballY + c.y - toe.y[i])).toBeLessThan(7);
    stepBallCarry(c, null, 0.2);
    expect(Math.hypot(c.x, c.y)).toBeLessThan(0.5);
  });

  it('5. a change of hands is eased, a new scene is not dragged across the pitch, and fast-forward clears it', () => {
    const c = createBallCarry();
    stepBallCarry(c, bodyOf('sprint', 0, { ballX: 26 }), 10);
    const held = c.x;
    stepBallCarry(c, null, 1 / 60);
    expect(Math.abs(c.x)).toBeGreaterThan(Math.abs(held) * 0.5);
    expect(Math.abs(c.x)).toBeLessThan(Math.abs(held));
    c.x = 400;
    stepBallCarry(c, bodyOf('idle', 0, { running: false, ballX: 6 }), 1 / 60);
    expect(Math.abs(c.x)).toBeLessThan(20);
    clearBallCarry(c);
    expect([c.x, c.y, c.key]).toEqual([0, 0, -1]);
  });
});

function actionOf(frameIndex: number): string {
  for (const [name, s] of Object.entries(PITCH_SPRITE_ACTION_SPECS)) if (frameIndex >= s.startFrame && frameIndex < s.startFrame + s.frameCount) return name;
  return '';
}
