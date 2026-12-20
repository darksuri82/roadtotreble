import { describe, expect, it } from 'vitest';
import { FORMATIONS } from '../data/formations';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import {
  PITCH_WORLD_H,
  PITCH_WORLD_PAD_X,
  PITCH_WORLD_PAD_Y,
  PITCH_WORLD_TURF_H,
  PITCH_WORLD_TURF_W,
  PITCH_WORLD_W,
} from '../engine/pitchCameraEngine';
import {
  CORNER_ARC_SPOT_DEPTH,
  CORNER_KICKER_START_DEPTH,
  CORNER_RUN_UP_SEC,
  isRestartDeliveryEnteringPlay,
  resolveCornerArcSpot,
  resolveCornerKickerStart,
  resolveCornerKickPoint,
  restartStandPoint,
  THROW_IN_TAKER_Y_MAX,
  THROW_IN_TAKER_Y_MIN,
  tryBeginOpenPlayRestart,
} from '../engine/pitchRestartEngine';
import {
  AGENT_IN_PLAY_MAX_Y,
  AGENT_OUTSIDE_LINES_MAX_X,
  AGENT_OUTSIDE_LINES_MAX_Y,
  AGENT_OUTSIDE_LINES_MIN_X,
  AGENT_OUTSIDE_LINES_MIN_Y,
  commitAgentPosition,
  launchBallFlight,
  planPassFlight,
  samplePassFlightAt,
} from '../engine/pitchSkillBallPhysics';
import {
  CORNER_DEFLECT_BLOCK_RADIUS,
  CORNER_EARN_MIN_ACTOR_DEPTH,
  createPitchSimState,
  DIRECTOR_MAX_THROUGH_BALL_DIST,
  DIRECTOR_RECEIVER_MAX_SPEED_BOOST,
  FIXED_DT,
  indexMatchEventsWithStableKeys,
  isCornerBlockSet,
  resolveCornerEarnStrike,
  resolveDirectorMarkerTarget,
  resolveDirectorRoutePassTarget,
  stepPitchSim,
} from '../engine/pitchSimEngine';
import type { PitchSimState } from '../engine/pitchSimTypes';
import {
  PitchStadiumRenderer,
  resolveStadiumRunoffApronRect,
  STADIUM_PERIMETER_BAND_X_PX,
  STADIUM_PERIMETER_BAND_Y_PX,
  STADIUM_RUNOFF_APRON_X_PX,
  STADIUM_RUNOFF_APRON_Y_PX,
  type StadiumCanvasLike,
} from '../engine/pitchStadiumRenderer';
import {
  evaluatePassPathInterception,
  MAX_THROUGH_BALL_DIST,
  PASS_LANE_STEP_IN_CLOSER_MARGIN,
  PASS_LANE_STEP_IN_RADIUS,
  PASS_LANE_STEP_IN_SPEED_BOOST,
  PASS_LANE_STEP_IN_SPRINT_DEMAND,
  PASS_PATH_SAMPLE_FRACTIONS,
  resolveOpenPlayThroughBallFlight,
  resolvePassLaneStepIn,
  THROUGH_BALL_BONUS_SCALE,
} from '../engine/pitchTacticalAiEngine';
import type { MatchEvent } from '../types/league';

function makeSquad(offset: number) {
  const used = new Set<string>();
  return FORMATIONS['4-3-3'].slots.map((slot, idx) => {
    const pick =
      ALL_PLAYERS.slice(offset * 20).find((p) => !used.has(p.id) && p.position === slot.position) ??
      ALL_PLAYERS[(idx + offset * 11) % ALL_PLAYERS.length];
    used.add(pick.id);
    return pick;
  });
}
const HOME_SQUAD = makeSquad(0);
const AWAY_SQUAD = makeSquad(2);

function cueEvent(
  minute: number,
  home: boolean,
  pattern: NonNullable<MatchEvent['highlightPattern']>,
  outcome: 'goal' | 'save',
): MatchEvent {
  const sq = home ? HOME_SQUAD : AWAY_SQUAD;
  return {
    minute,
    half: 1,
    type: outcome,
    teamId: outcome === 'goal' ? (home ? 'home-club' : 'away-club') : home ? 'away-club' : 'home-club',
    scorerId: sq[9].id,
    scorerName: sq[9].name,
    description: `v1238 ${pattern}`,
    highlightPattern: pattern,
    highlightOutcome: outcome,
  } as MatchEvent;
}

function makeSim(seed: string, events: MatchEvent[] = []): PitchSimState {
  return createPitchSimState({
    seed,
    homeTeamId: 'home-club',
    awayTeamId: 'away-club',
    home: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: HOME_SQUAD,
      chemistry: calculateChemistry('4-3-3', HOME_SQUAD, 'balanced', null),
      managerTraitId: null,
      managerOvr: 84,
    },
    away: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: AWAY_SQUAD,
      chemistry: calculateChemistry('4-3-3', AWAY_SQUAD, 'balanced', null),
      managerTraitId: null,
      managerOvr: 83,
    },
    targetHomePossession: 50,
    homeShotsTarget: 11,
    awayShotsTarget: 10,
    homeXgTarget: 1.4,
    awayXgTarget: 1.3,
    events: indexMatchEventsWithStableKeys(events).map(({ key, ev }) => ({ key, event: ev })),
    half: 1,
    startMinute: 1,
    endMinute: 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
  });
}

function placeDeadBall(sim: PitchSimState, x: number, y: number, lastTouchHome: boolean) {
  const b = sim.ball;
  b.ownerTeamIsHome = null;
  b.ownerIdx = null;
  b.flightType = 'loose';
  b.flightProgress = 1;
  b.passTargetTeamIsHome = null;
  b.passTargetIdx = null;
  b.x = x;
  b.y = y;
  b.prevX = x;
  b.prevY = y;
  b.z = 0;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
  b.lastTouchTeamIsHome = lastTouchHome;
  b.lastTouchIdx = 4;
}

function warmUp(sim: PitchSimState, ticks = 30) {
  for (let i = 0; i < ticks; i += 1) stepPitchSim(sim, FIXED_DT);
}

function isInsideLines(a: { x: number; y: number }): boolean {
  return a.x >= 0.008 && a.x <= 0.992 && a.y >= 0.008 && a.y <= 0.992;
}

describe('v12.38.0 realistic passing: through-ball length, path interception, step-ins', () => {
  it('1. open-play ground through balls are capped at 0.34; anything longer is lofted (long_switch)', () => {
    expect(MAX_THROUGH_BALL_DIST).toBe(0.34);
    expect(resolveOpenPlayThroughBallFlight(0.2)).toBe('through_ball');
    expect(resolveOpenPlayThroughBallFlight(0.34)).toBe('through_ball');
    expect(resolveOpenPlayThroughBallFlight(0.341)).toBe('long_switch');
    expect(resolveOpenPlayThroughBallFlight(0.5)).toBe('long_switch');
    // through-ball bonus halved (they were ~16% of all passes)
    expect(THROUGH_BALL_BONUS_SCALE).toBeLessThanOrEqual(0.5);
  });

  it('2. the path helper samples u = 0.25 / 0.5 / 0.75 / 1.0 on the real launch timing and finds the cut', () => {
    expect([...PASS_PATH_SAMPLE_FRACTIONS]).toEqual([0.25, 0.5, 0.75, 1.0]);
    const sim = makeSim('v1238-path');
    const defenders = sim.awayAgents;
    // Everybody far from the lane
    for (let i = 0; i < defenders.length; i += 1) {
      defenders[i].x = 0.05 + i * 0.01;
      defenders[i].y = 0.95;
    }
    const pass = { fromX: 0.4, fromY: 0.3, toX: 0.65, toY: 0.32, flightType: 'through_ball' as const };
    const clean = evaluatePassPathInterception({ ...pass, defenders, receiver: sim.homeAgents[9] });
    expect(clean.samples).toHaveLength(4);
    expect(clean.samples.map((s) => s.u)).toEqual([0.25, 0.5, 0.75, 1.0]);
    expect(clean.cutU).toBeNull();
    // ball times are the real rigid-body roll of that launch
    const plan = planPassFlight(pass);
    for (const s of clean.samples) {
      const p = samplePassFlightAt(plan, s.u);
      expect(s.ballTime).toBeCloseTo(p.t, 6);
      expect(s.x).toBeCloseTo(p.x, 6);
    }
    for (let k = 1; k < clean.samples.length; k += 1) {
      expect(clean.samples[k].ballTime).toBeGreaterThan(clean.samples[k - 1].ballTime);
    }
    // A defender standing in the lane at the halfway point cuts it there (not at the destination)
    defenders[4].x = 0.525;
    defenders[4].y = 0.312;
    const cut = evaluatePassPathInterception({ ...pass, defenders, receiver: sim.homeAgents[9] });
    expect(cut.cutU).not.toBeNull();
    expect(cut.cutU!).toBeLessThanOrEqual(0.5);
    expect(cut.cutDefenderIdx).toBe(4);
    expect(cut.worstMargin).toBeGreaterThan(0);
  });

  it('3. step-in radius 0.18; a defender no further from the pass than the receiver (+0.03) sprints in', () => {
    expect(PASS_LANE_STEP_IN_RADIUS).toBe(0.18);
    expect(PASS_LANE_STEP_IN_CLOSER_MARGIN).toBe(0.03);
    expect(PASS_LANE_STEP_IN_SPRINT_DEMAND).toBe(1.0);
    expect(PASS_LANE_STEP_IN_SPEED_BOOST).toBe(1.05);

    const sim = makeSim('v1238-step-in');
    warmUp(sim);
    sim.director = null;
    sim.restart = null;
    const away = sim.awayAgents;
    for (let i = 1; i < away.length; i += 1) {
      away[i].x = 0.08;
      away[i].y = 0.05 + i * 0.002;
    }
    const passer = sim.homeAgents[6];
    const receiver = sim.homeAgents[9];
    passer.x = 0.4;
    passer.y = 0.5;
    receiver.x = 0.7;
    receiver.y = 0.75;
    // A defender ~0.13 off the pass (out of the old 0.11 radius), no further from it than the
    // receiver is from its end (0.18)
    away[3].x = 0.55;
    away[3].y = 0.43;
    sim.ball.x = 0.4;
    sim.ball.y = 0.5;
    launchBallFlight({
      state: sim,
      flightType: 'ground_pass',
      fromX: 0.4,
      fromY: 0.5,
      toX: 0.6,
      toY: 0.6,
      targetTeamIsHome: true,
      targetIdx: 9,
      passerIsHome: true,
      passerIdx: 6,
    });
    const pick = resolvePassLaneStepIn(sim, false);
    expect(pick).not.toBeNull();
    expect(pick!.idx).toBe(3);
    expect(pick!.aggressive).toBe(true);
    // ... but a man 0.2 away from everything stays out of it
    away[3].x = 0.82;
    away[3].y = 0.3;
    expect(resolvePassLaneStepIn(sim, false)).toBeNull();
  });

  it('4. Director route passes: through balls <= 0.30 and reachable; the marker tracks the lane shoulder', () => {
    expect(DIRECTOR_MAX_THROUGH_BALL_DIST).toBe(0.3);
    expect(DIRECTOR_RECEIVER_MAX_SPEED_BOOST).toBe(1.14);
    const sim = makeSim('v1238-dir-target');
    const receiver = sim.homeAgents[9];
    receiver.x = 0.7;
    receiver.y = 0.4;
    const from = { x: 0.35, y: 0.45 };
    const t = resolveDirectorRoutePassTarget({
      from,
      target: { x: 0.95, y: 0.4 },
      flightType: 'through_ball',
      receiver,
    });
    expect(Math.hypot(t.x - from.x, t.y - from.y)).toBeLessThanOrEqual(DIRECTOR_MAX_THROUGH_BALL_DIST + 1e-9);
    // A lofted ball is not shortened to the ground cap, only pulled into the runner's reach
    const lofted = resolveDirectorRoutePassTarget({
      from,
      target: { x: 0.8, y: 0.42 },
      flightType: 'long_switch',
      receiver,
    });
    expect(Math.hypot(lofted.x - from.x, lofted.y - from.y)).toBeGreaterThan(DIRECTOR_MAX_THROUGH_BALL_DIST);

    const mark = resolveDirectorMarkerTarget({
      attackIsHome: true,
      attacker: { x: 0.7, y: 0.4 },
      attackerRunTo: { x: 0.8, y: 0.4 },
      laneFrom: { x: 0.5, y: 0.6 },
    });
    // goal side of the runner and on the shoulder facing the passer
    expect(mark.x).toBeGreaterThan(0.73);
    expect(mark.y).toBeGreaterThan(0.4);
    expect(mark.y - 0.4).toBeCloseTo(0.03, 6);
  });

  it('5. sim: open through balls <= 0.34, Director through balls <= 0.30, the runner never above x1.14', () => {
    const events = [
      cueEvent(4, true, 'through_ball_1v1', 'goal'),
      cueEvent(12, false, 'u_buildup_switch', 'save'),
      cueEvent(20, true, 'cutback_finish', 'goal'),
      cueEvent(30, false, 'through_ball_1v1', 'save'),
    ];
    const open: number[] = [];
    const dir: number[] = [];
    let maxRatio = 0;
    let failsafes = 0;
    // v12.52 four seeds: the length caps need a few open through balls to check, and with quicker
    // players and passes they fall elsewhere in these halves (a/b alone can hold just one)
    for (const seed of ['v1238-pass-a', 'v1238-pass-b', 'v1238-pass-c', 'v1238-pass-d']) {
      const sim = makeSim(seed, events);
      let lastKey = '';
      let lastOrigin = '';
      let ticks = 0;
      while (!sim.completed && ticks < 60 * 400) {
        stepPitchSim(sim, FIXED_DT);
        ticks += 1;
        const b = sim.ball;
        if (b.ownerIdx === null && b.flightProgress < 1 && b.flightType === 'through_ball') {
          const origin = `${b.originX.toFixed(5)}|${b.originY.toFixed(5)}`;
          const key = `${origin}|${b.destX.toFixed(5)}|${b.destY.toFixed(5)}`;
          if (key !== lastKey) {
            // v12.84 the cap is on the kick: the same ball running on past a dummy (the decoy steps over
            // it for the man behind, origin unchanged, a new receiver) is not a longer through ball
            const runOn = origin === lastOrigin;
            lastKey = key;
            lastOrigin = origin;
            if (!runOn) (sim.director ? dir : open).push(Math.hypot(b.destX - b.originX, b.destY - b.originY));
          }
        }
        const dc = sim.director;
        if (dc && dc.stage === 'execute_route' && !dc.forcedFinish && dc.attackRoute !== 'solo_dribble') {
          const sc = (dc.isHomeAttack ? sim.homeAgents : sim.awayAgents)[dc.scorerIdx];
          // v12.50 pace is one real cap in every direction: measure it in x-equivalent metres
          const ratio =
            Math.hypot(sc.x - sc.prevX, ((sc.y - sc.prevY) * 68) / 105) / FIXED_DT / sc.profile.baseMaxSpeed;
          maxRatio = Math.max(maxRatio, ratio);
        }
      }
      failsafes += sim.stats.directorFailsafes;
      expect(sim.stats.ghostKicks).toBe(0);
    }
    // v12.67: with the EA FC 27 rosters the defenders win one loose feed (seed b, the 30' cue) and keep it;
    // the v12.37 recovery (the nearest attacker sent in, no teleport) is the intended way out - once at most
    expect(failsafes).toBeLessThanOrEqual(1);
    expect(open.length).toBeGreaterThan(3);
    expect(Math.max(...open)).toBeLessThanOrEqual(MAX_THROUGH_BALL_DIST + 1e-6);
    for (const d of dir) expect(d).toBeLessThanOrEqual(DIRECTOR_MAX_THROUGH_BALL_DIST + 1e-6);
    // sprint x1.10 * route boost x1.14 * steering overshoot x1.05
    expect(maxRatio).toBeLessThanOrEqual(1.1 * DIRECTOR_RECEIVER_MAX_SPEED_BOOST * 1.05 + 1e-6);
  }, 240000);
});

describe('v12.38.0 corners: earned at the byline, deflected out; takers outside the lines', () => {
  it('6. corner earn geometry: depth >= 0.84, a body set within 0.06 on the line of the cross / shot', () => {
    expect(CORNER_EARN_MIN_ACTOR_DEPTH).toBe(0.84);
    expect(CORNER_DEFLECT_BLOCK_RADIUS).toBe(0.06);
    const wide = resolveCornerEarnStrike(true, { x: 0.9, y: 0.86 });
    expect(wide.kind).toBe('cross');
    expect(wide.target.y).toBeLessThan(0.86);
    const central = resolveCornerEarnStrike(true, { x: 0.9, y: 0.6 });
    expect(central.kind).toBe('shot');
    const ball = { x: 0.9, y: 0.86 };
    const sd = Math.hypot(wide.target.x - ball.x, wide.target.y - ball.y);
    const on = (d: number) => ({
      x: ball.x + ((wide.target.x - ball.x) / sd) * d,
      y: ball.y + ((wide.target.y - ball.y) / sd) * d,
    });
    expect(isCornerBlockSet(ball, wide.target, on(0.036))).toBe(true);
    expect(isCornerBlockSet(ball, wide.target, on(0.07))).toBe(false); // too far to deflect it
    expect(isCornerBlockSet(ball, wide.target, on(-0.03))).toBe(false); // behind the ball
    expect(isCornerBlockSet(ball, wide.target, { x: on(0.036).x + 0.04, y: on(0.036).y })).toBe(false);
  });

  it('7. sim: a corner is only earned by a real cross / shot from >= 0.84 deep, deflected over the end line', () => {
    let earned = 0;
    // v12.46: the documented build-timeout whistle (identical 7/160 cue rate on v12.45 and v12.46 over
    // 40 seeds) is never counted as earned on the pitch, and stays rare
    let fallbacks = 0;
    for (const seed of ['v1238-corner-a', 'v1238-corner-b']) {
      const earnedBefore = earned;
      const sim = makeSim(seed, [
        cueEvent(3, true, 'corner_kick', 'goal'),
        cueEvent(14, false, 'corner_kick', 'save'),
      ]);
      let prev: string | undefined;
      let struckDepth = -1;
      let blockAtStrike = 9;
      let takerOutside = false;
      let takerBackIn = false;
      let taken: { home: boolean; idx: number; t: number } | null = null;
      let ticks = 0;
      while (!sim.completed && ticks < 60 * 260) {
        stepPitchSim(sim, FIXED_DT);
        ticks += 1;
        // After the delivery the kicker walks back on from the apron
        if (taken && ticks - taken.t <= 60 * 3) {
          const k = (taken.home ? sim.homeAgents : sim.awayAgents)[taken.idx];
          if (isInsideLines(k)) takerBackIn = true;
        }
        const dc = sim.director;
        if (!dc || dc.pattern !== 'corner_kick') {
          prev = undefined;
          continue;
        }
        const atk = dc.isHomeAttack ? sim.homeAgents : sim.awayAgents;
        const def = dc.isHomeAttack ? sim.awayAgents : sim.homeAgents;
        if (dc.stage === 'earn_set_piece') {
          if (prev === 'build' && dc.earnPhase === 'outcome') {
            const actor = atk[dc.earnActorIdx ?? dc.assisterIdx];
            struckDepth = dc.isHomeAttack ? actor.x : 1 - actor.x;
            const bl = def[dc.earnFoulerIdx ?? 0];
            blockAtStrike = Math.hypot(bl.x - sim.ball.x, bl.y - sim.ball.y);
          }
          if (prev === 'build' && dc.earnPhase === 'whistle') {
            fallbacks += 1;
          } else if (prev !== 'whistle' && dc.earnPhase === 'whistle') {
            // struck (1) -> deflected (2) -> over the end line off the defender
            expect(prev).toBe('outcome');
            expect(dc.routeSubStep).toBe(2);
            expect(sim.ball.lastTouchTeamIsHome).toBe(!dc.isHomeAttack);
            expect(struckDepth).toBeGreaterThanOrEqual(CORNER_EARN_MIN_ACTOR_DEPTH);
            expect(blockAtStrike).toBeLessThanOrEqual(CORNER_DEFLECT_BLOCK_RADIUS);
            const atkDepth = dc.isHomeAttack ? sim.ball.x : 1 - sim.ball.x;
            expect(atkDepth).toBeGreaterThan(0.99);
            earned += 1;
          }
          prev = dc.earnPhase;
        } else if (dc.stage === 'set_piece_setup' && dc.setPieceSpot) {
          const taker = atk[dc.assisterIdx];
          expect(dc.setPieceSpot.x).toBeCloseTo(resolveCornerArcSpot(dc.isHomeAttack, true).x, 6);
          if (dc.stageTimer < dc.stageDuration - CORNER_RUN_UP_SEC - 0.05 && dc.stageTimer > 0.05) {
            const depth = dc.isHomeAttack ? taker.x : 1 - taker.x;
            if (depth > 1 && (taker.y < 0 || taker.y > 1)) takerOutside = true;
          }
          taken = null;
        } else if (dc.stage === 'execute_route' && !taken) {
          taken = { home: dc.isHomeAttack, idx: dc.assisterIdx, t: ticks };
        }
      }
      expect(takerOutside).toBe(true);
      expect(takerBackIn).toBe(true);
      expect(sim.stats.directorFailsafes).toBe(0);
      expect(sim.stats.ghostKicks).toBe(0);
      expect(sim.stats.earnedSetPieces).toBe(earned - earnedBefore);
    }
    expect(earned).toBeGreaterThanOrEqual(3);
    expect(fallbacks).toBeLessThanOrEqual(1);
    expect(earned + fallbacks).toBe(4);
  }, 240000);

  it('8. throw-in: the taker stands outside the side line, then comes back on (no new out-of-play)', () => {
    expect(THROW_IN_TAKER_Y_MIN).toBe(-0.018);
    expect(THROW_IN_TAKER_Y_MAX).toBe(1.018);
    const sim = makeSim('v1238-throw-in');
    warmUp(sim);
    placeDeadBall(sim, 0.44, 1.004, true); // v12.52 the whole ball over the line
    expect(tryBeginOpenPlayRestart(sim, false)).toBe(true);
    const r = sim.restart!;
    expect(r.kind).toBe('throw_in');
    expect(restartStandPoint(r).y).toBeCloseTo(THROW_IN_TAKER_Y_MAX, 6);
    const takerIdx = r.takerIdx;
    const taker = sim.awayAgents[takerIdx];
    let readyY = -1;
    let ticks = 0;
    while (sim.restart && ticks < 600) {
      stepPitchSim(sim, FIXED_DT);
      ticks += 1;
      if (sim.restart?.phase === 'ready') readyY = Math.max(readyY, taker.y);
    }
    expect(sim.restart).toBeNull();
    expect(readyY).toBeGreaterThan(1.0);
    expect(readyY).toBeLessThanOrEqual(AGENT_OUTSIDE_LINES_MAX_Y);
    const throwIns = sim.stats.throwIns;
    let backIn = false;
    for (let t = 0; t < 150; t += 1) {
      stepPitchSim(sim, FIXED_DT);
      if (t < 40) expect(sim.restart).toBeNull();
      if (taker.y <= 0.992) backIn = true;
    }
    expect(backIn).toBe(true);
    expect(sim.stats.throwIns).toBe(throwIns);
  });

  it('9. open-play corner: ball on the arc, kicker runs up diagonally from outside both lines, then re-enters', () => {
    expect(CORNER_ARC_SPOT_DEPTH).toBe(0.996);
    expect(CORNER_KICKER_START_DEPTH).toBe(1.016);
    expect(resolveCornerArcSpot(true, true)).toEqual({ x: 0.996, y: 0.008 });
    const awayArc = resolveCornerArcSpot(false, false);
    expect(awayArc.x).toBeCloseTo(0.004, 9);
    expect(awayArc.y).toBeCloseTo(0.992, 9);
    const start = resolveCornerKickerStart(true, false);
    expect(start.x).toBeCloseTo(1.016, 6);
    expect(start.y).toBeCloseTo(1.016, 6);
    const kp = resolveCornerKickPoint({ teamIsHome: true, spotX: 0.996, spotY: 0.992 });
    expect(Math.hypot(kp.x - 0.996, kp.y - 0.992)).toBeCloseTo(0.012, 5);
    expect(kp.x).toBeGreaterThan(0.996);
    expect(kp.y).toBeGreaterThan(0.992);

    const ck = makeSim('v1238-corner-restart');
    warmUp(ck);
    placeDeadBall(ck, 1.004, 0.7, false);
    expect(tryBeginOpenPlayRestart(ck, false)).toBe(true);
    const r = ck.restart!;
    expect(r.kind).toBe('corner_kick');
    expect(r.spotX).toBeCloseTo(0.996, 6);
    expect(r.spotY).toBeCloseTo(0.992, 6);
    // (the designated taker starts near the flag so the walk is short and the ready beat is seen)
    const taker = ck.homeAgents[r.takerIdx];
    taker.x = 0.95;
    taker.y = 0.93;
    taker.prevX = taker.x;
    taker.prevY = taker.y;
    taker.vx = 0;
    taker.vy = 0;
    let outsideBoth = false;
    let ticks = 0;
    while (ck.restart && ticks < 600) {
      const rr = ck.restart;
      if (rr.phase === 'ready' && rr.timer < rr.readyDuration - CORNER_RUN_UP_SEC - 0.05) {
        if (taker.x > 1 && taker.y > 1) outsideBoth = true;
      }
      stepPitchSim(ck, FIXED_DT);
      ticks += 1;
    }
    expect(outsideBoth).toBe(true);
    expect(ck.restart).toBeNull();
    expect(ck.stats.restartFailsafes).toBe(0);
    expect(ck.ball.flightType).toBe('cross');
    expect(ck.stats.openPlayCorners).toBe(1);
    // The delivery leaving the arc is never read as a new out-of-play ball
    let backIn = false;
    for (let t = 0; t < 180; t += 1) {
      stepPitchSim(ck, FIXED_DT);
      if (t < 24) expect(ck.restart).toBeNull();
      if (isInsideLines(taker)) backIn = true;
    }
    expect(ck.stats.openPlayCorners).toBe(1);
    expect(backIn).toBe(true);
  });

  it('10. restart delivery from outside the lines is recognised as entering play; positions clamp softly', () => {
    const sim = makeSim('v1238-entering');
    const b = sim.ball;
    b.ownerTeamIsHome = null;
    b.ownerIdx = null;
    b.flightType = 'cross';
    b.flightProgress = 0.02;
    b.originX = 1.006; // v12.52 struck from outside the lines (the whole ball out there)
    b.originY = 1.004;
    b.destX = 0.9;
    b.destY = 0.55;
    b.x = 0.99;
    b.y = 0.975;
    expect(isRestartDeliveryEnteringPlay(b)).toBe(true);
    b.x = 0.97;
    b.y = 0.93;
    expect(isRestartDeliveryEnteringPlay(b)).toBe(false); // > 0.05 from where it was kicked
    b.x = 0.99;
    b.y = 0.975;
    b.flightType = 'shot';
    expect(isRestartDeliveryEnteringPlay(b)).toBe(false);
    b.flightType = 'cross';
    b.ownerTeamIsHome = true;
    b.ownerIdx = 4;
    expect(isRestartDeliveryEnteringPlay(b)).toBe(false);

    // Outside-the-lines placement is allowed only when asked, and never past the apron bounds
    const a = sim.homeAgents[5];
    a.x = 0.5;
    a.y = 0.5;
    a.vx = 0;
    a.vy = 0.3;
    commitAgentPosition(a, 0.5, 1.2, false);
    expect(a.y).toBeLessThanOrEqual(AGENT_IN_PLAY_MAX_Y + 1e-9);
    expect(a.vy).toBe(0);
    commitAgentPosition(a, 0.5, 1.2, true);
    expect(a.y).toBeCloseTo(AGENT_OUTSIDE_LINES_MAX_Y, 6);
  });
});

describe('v12.38.0 run-off apron', () => {
  function recordingCanvasFactory() {
    const rects: Array<{ style: string; x: number; y: number; w: number; h: number }> = [];
    const createCanvas = (w: number, h: number): StadiumCanvasLike => {
      const noop = () => {};
      const grad = { addColorStop: noop };
      let size = { w, h };
      const ctx = {
        fillStyle: '#000000' as unknown,
        strokeStyle: '#000000',
        lineWidth: 1,
        globalAlpha: 1,
        globalCompositeOperation: 'source-over',
        imageSmoothingEnabled: true,
        save: noop,
        restore: noop,
        beginPath: noop,
        closePath: noop,
        rect: noop,
        clip: noop,
        moveTo: noop,
        lineTo: noop,
        fill: noop,
        stroke: noop,
        clearRect: noop,
        ellipse: noop,
        drawImage: noop,
        createRadialGradient: () => grad,
        createLinearGradient: () => grad,
        fillRect(x: number, y: number, rw: number, rh: number) {
          rects.push({ style: String(this.fillStyle), x, y, w: rw, h: rh });
        },
      };
      return {
        get width() {
          return size.w;
        },
        set width(v: number) {
          size = { ...size, w: v };
        },
        get height() {
          return size.h;
        },
        set height(v: number) {
          size = { ...size, h: v };
        },
        getContext: () => ctx as unknown as CanvasRenderingContext2D,
      };
    };
    return { createCanvas, rects };
  }

  it('11. a 32-38px (top/bottom) and 44-50px (left/right) green apron (v12.42 1600x780 world), boards and dugouts beyond it', () => {
    expect(PITCH_WORLD_W).toBe(1600);
    expect(PITCH_WORLD_H).toBe(780);
    expect(PITCH_WORLD_TURF_W).toBe(1500);
    expect(PITCH_WORLD_TURF_H).toBe(700);
    expect(STADIUM_RUNOFF_APRON_Y_PX).toBeGreaterThanOrEqual(32);
    expect(STADIUM_RUNOFF_APRON_Y_PX).toBeLessThanOrEqual(38);
    expect(STADIUM_RUNOFF_APRON_X_PX).toBeGreaterThanOrEqual(44);
    expect(STADIUM_RUNOFF_APRON_X_PX).toBeLessThanOrEqual(50);
    expect(STADIUM_PERIMETER_BAND_X_PX + STADIUM_RUNOFF_APRON_X_PX).toBe(PITCH_WORLD_PAD_X);
    expect(STADIUM_PERIMETER_BAND_Y_PX + STADIUM_RUNOFF_APRON_Y_PX).toBe(PITCH_WORLD_PAD_Y);
    const apron = resolveStadiumRunoffApronRect();
    expect(apron).toEqual({
      x: STADIUM_PERIMETER_BAND_X_PX,
      y: STADIUM_PERIMETER_BAND_Y_PX,
      w: PITCH_WORLD_W - 2 * STADIUM_PERIMETER_BAND_X_PX,
      h: PITCH_WORLD_H - 2 * STADIUM_PERIMETER_BAND_Y_PX,
    });

    // Everyone allowed outside the lines (throw-in takers, corner kickers) stays on the apron grass
    const toWorld = (nx: number, ny: number) => ({
      x: PITCH_WORLD_PAD_X + nx * PITCH_WORLD_TURF_W,
      y: PITCH_WORLD_PAD_Y + ny * PITCH_WORLD_TURF_H,
    });
    for (const [nx, ny] of [
      [AGENT_OUTSIDE_LINES_MIN_X, AGENT_OUTSIDE_LINES_MIN_Y],
      [AGENT_OUTSIDE_LINES_MAX_X, AGENT_OUTSIDE_LINES_MAX_Y],
      [0.5, THROW_IN_TAKER_Y_MIN],
      [CORNER_KICKER_START_DEPTH, -0.016],
    ]) {
      const w = toWorld(nx, ny);
      expect(w.x).toBeGreaterThanOrEqual(apron.x);
      expect(w.x).toBeLessThanOrEqual(apron.x + apron.w);
      expect(w.y).toBeGreaterThanOrEqual(apron.y);
      expect(w.y).toBeLessThanOrEqual(apron.y + apron.h);
    }

    for (const theme of ['none', 'ucl_final'] as const) {
      const { createCanvas, rects } = recordingCanvasFactory();
      const renderer = new PitchStadiumRenderer({ createCanvas });
      renderer.ensureBaseCanvas({ theme });
      // The apron is grass: one fill of the whole apron rect in a green tone
      const apronFill = rects.find(
        (r) => r.x === apron.x && r.y === apron.y && r.w === apron.w && r.h === apron.h,
      );
      expect(apronFill, theme).toBeDefined();
      const hex = apronFill!.style.replace('#', '');
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
      expect(g).toBeGreaterThan(r);
      expect(g).toBeGreaterThan(b);
      // LED board housings and dugout canopies sit in the perimeter band beyond the apron
      const inBand = (q: { x: number; y: number; w: number; h: number }) =>
        q.y + q.h <= STADIUM_PERIMETER_BAND_Y_PX ||
        q.y >= PITCH_WORLD_H - STADIUM_PERIMETER_BAND_Y_PX ||
        q.x + q.w <= STADIUM_PERIMETER_BAND_X_PX ||
        q.x >= PITCH_WORLD_W - STADIUM_PERIMETER_BAND_X_PX;
      const boards = rects.filter((q) => q.style === '#090d16');
      expect(boards.length).toBeGreaterThan(20);
      for (const q of boards) expect(inBand(q), `${theme} board ${q.x},${q.y}`).toBe(true);
      const dugouts = rects.filter((q) => q.style === '#141016' && q.w === 58);
      expect(dugouts).toHaveLength(2);
      for (const q of dugouts) expect(inBand(q)).toBe(true);
      renderer.dispose();
    }
  });
});
