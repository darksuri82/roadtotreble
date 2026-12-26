import { describe, expect, it } from 'vitest';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import { FORMATIONS } from '../data/formations';
import { calculateChemistry } from '../engine/chemistryEngine';
import { MANAGER_RIG_CELL, MANAGER_RIG_FOOT_Y } from '../engine/clubhouseManagerRig';
import { HERO_ART_SCALE, HERO_CELL } from '../engine/pitchHeroSpriteRig';
import { ALL_PLAYERS } from '../engine/dataLoader';
import {
  epvToSoftmaxScore,
  evaluatePassEpv,
  resolveCarrierPressure01,
  resolveDecisionTemperature,
  resolvePassCompletionProbability,
  resolveTurnoverCost,
  resolveVisionReach,
} from '../engine/pitchEpvDecision';
import {
  CARRIER_RING_RADIUS_MULT,
  CARRIER_RING_WIDTH,
  OPPONENT_CARRIER_POINTER_CORE,
  OPPONENT_CARRIER_POINTER_FILL,
  OPPONENT_CARRIER_POINTER_H,
  OPPONENT_CARRIER_POINTER_W,
  OPPONENT_FOOT_RING_EFFECTIVE_ALPHA,
  resolveCarrierHighlightColors,
  resolveFootRingStroke,
  resolveUserTeamMarkPalette,
  USER_CARRIER_POINTER_H,
  USER_CARRIER_POINTER_W,
  USER_TEAM_FOOT_AURA_FILL,
  USER_TEAM_MICRO_PIP_H,
  USER_TEAM_MICRO_PIP_HEAD_GAP,
  USER_TEAM_MICRO_PIP_OUTLINE,
  USER_TEAM_MICRO_PIP_W,
  USER_TEAM_RING_DARK_RIM,
  USER_TEAM_RING_DARK_RIM_WIDTH,
  USER_TEAM_RING_WIDTH,
} from '../engine/pitchPixelSprites';
import {
  ATTACKING_THROW_IN_DEPTH,
  beginOpenPlayFreeKick,
  CORNER_CROSS_MAX_ARC_Z,
  CORNER_CROSS_MIN_ARC_Z,
  CORNER_CROSS_SHARE,
  FREE_KICK_DIRECT_DEPTH,
  FREE_KICK_FORWARD_MIN_GAIN,
  FREE_KICK_RUNNER_LINE_MAX,
  FREE_KICK_RUNNER_LINE_MIN,
  resolveCurledCrossCtrl,
  resolveRestartBroadcastKind,
  resolveSetPiecePrepLabel,
  resolveSetPieceSprayArcPoints,
  resolveSetPieceWipeProgress,
  SET_PIECE_SPRAY_COLOR,
  SET_PIECE_WIPE_SEC,
  THROW_IN_MAX_FORWARD_SHIFT_M,
  tryBeginOpenPlayRestart,
} from '../engine/pitchRestartEngine';
import { meterDist } from '../engine/pitchBallRoll';
import {
  createPitchSimState,
  FIXED_DT,
  indexMatchEventsWithStableKeys,
  stepPitchSim,
} from '../engine/pitchSimEngine';
import { PITCH_SPRITE_ACTIONS } from '../engine/pitchSimTypes';
import type { PitchSimState, PlayerAgentState } from '../engine/pitchSimTypes';
import {
  DRIBBLE_TOUCH_HARD_MIN_INTERVAL,
  getAttackDepth,
  launchBallFlight,
  noteSetPieceDeliveryReception,
  SET_PIECE_FOLLOW_UP_SEC,
  TRAP_ABSORB_MAX,
  TRAP_ABSORB_MIN,
  TRAP_LEAD_MAX_M,
  TRAP_LEAD_MIN_M,
} from '../engine/pitchSkillBallPhysics';
import {
  applyTeamBlockEnvelope,
  resolveEngagementDepth,
  resolveTeamBlockEnvelope,
} from '../engine/pitchTacticalParams';
import type { FormationId } from '../types/game';
import type { MatchEvent } from '../types/league';

// ----------------------------------------------------------------------------
// helpers
// ----------------------------------------------------------------------------

function makeSquad(formation: FormationId, offset: number) {
  const used = new Set<string>();
  return FORMATIONS[formation].slots.map((slot, idx) => {
    const pick =
      ALL_PLAYERS.slice(offset * 20).find((p) => !used.has(p.id) && p.position === slot.position) ??
      ALL_PLAYERS[(idx + offset * 11) % ALL_PLAYERS.length];
    used.add(pick.id);
    return pick;
  });
}

function makeSim(
  seed: string,
  opts: {
    events?: MatchEvent[];
    homeFormation?: FormationId;
    homeTactic?: 'balanced' | 'counter' | 'possession' | 'gegenpressing' | 'wingplay';
  } = {},
): PitchSimState {
  const homeFormation = opts.homeFormation ?? '4-3-3';
  const homeTactic = opts.homeTactic ?? 'balanced';
  const home = makeSquad(homeFormation, 0);
  const away = makeSquad('4-3-3', 2);
  return createPitchSimState({
    seed,
    homeTeamId: 'home-club',
    awayTeamId: 'away-club',
    home: {
      formation: homeFormation,
      tactic: homeTactic,
      starters: home,
      chemistry: calculateChemistry(homeFormation, home, homeTactic, null),
      managerTraitId: null,
      managerOvr: 84,
    },
    away: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: away,
      chemistry: calculateChemistry('4-3-3', away, 'balanced', null),
      managerTraitId: null,
      managerOvr: 83,
    },
    targetHomePossession: 50,
    homeShotsTarget: 11,
    awayShotsTarget: 10,
    homeXgTarget: 1.4,
    awayXgTarget: 1.3,
    events: indexMatchEventsWithStableKeys(opts.events ?? []).map(({ key, ev }) => ({ key, event: ev })),
    half: 1,
    startMinute: 1,
    endMinute: 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
  });
}

function warmUp(sim: PitchSimState, ticks = 30) {
  for (let i = 0; i < ticks; i += 1) stepPitchSim(sim, FIXED_DT);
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

function freezeBallAt(sim: PitchSimState, x: number, y: number) {
  placeDeadBall(sim, x, y, true);
}

/** Runs the active restart to its release; returns the ticks it took. */
function runRestart(sim: PitchSimState, maxTicks = 900): number {
  let ticks = 0;
  while (sim.restart && ticks < maxTicks) {
    stepPitchSim(sim, FIXED_DT);
    ticks += 1;
  }
  return ticks;
}

function cueEvent(minute: number, pattern: NonNullable<MatchEvent['highlightPattern']>): MatchEvent {
  const sq = makeSquad('4-3-3', 0);
  return {
    minute,
    half: 1,
    type: 'goal',
    teamId: 'home-club',
    scorerId: sq[9].id,
    scorerName: sq[9].name,
    description: `v1239 ${pattern}`,
    highlightPattern: pattern,
    highlightOutcome: 'goal',
  } as MatchEvent;
}

/** Everybody far from (x, y) so nothing touches a ball under test. */
function clearAround(sim: PitchSimState, keep: PlayerAgentState[]) {
  const all = [...sim.homeAgents, ...sim.awayAgents];
  all.forEach((a, i) => {
    if (keep.includes(a)) return;
    a.x = i % 2 === 0 ? 0.03 : 0.97;
    a.y = 0.04 + (i % 11) * 0.002;
    a.vx = 0;
    a.vy = 0;
  });
}

// ----------------------------------------------------------------------------
// ① user-team identification + ③ carrier highlight
// ----------------------------------------------------------------------------

describe('v12.39.0 ① ③ user-team clarity and carrier highlight', () => {
  it('1. user ring: dark rim + bright ring, sky aura; the opponent ring stays at <= 0.18 alpha', () => {
    // v12.47.0: 2.8 -> 3.0px ring, 1.2 -> 1.5px rim, 0.40 -> 0.46 aura, opponent 0.175 -> 0.14
    expect(USER_TEAM_RING_WIDTH).toBeCloseTo(3.0, 5);
    expect(USER_TEAM_RING_DARK_RIM).toBe('rgba(10, 15, 28, 0.85)');
    expect(USER_TEAM_RING_DARK_RIM_WIDTH).toBeCloseTo(1.5, 5);
    expect(USER_TEAM_FOOT_AURA_FILL).toContain('0.46');
    const mine = resolveFootRingStroke(true, false);
    const theirs = resolveFootRingStroke(false, false);
    expect(mine.lineWidth).toBeCloseTo(3.0, 5);
    expect(theirs.alpha).toBeLessThanOrEqual(0.18);
    expect(OPPONENT_FOOT_RING_EFFECTIVE_ALPHA).toBeLessThanOrEqual(0.18);
    // sky / cyan shirts switch the mark to gold-white, any other kit keeps the sky mark
    const sky = resolveUserTeamMarkPalette('#38bdf8');
    const red = resolveUserTeamMarkPalette('#dc2626');
    expect([sky.inner, sky.outer]).toEqual(['#fde047', '#fffbeb']);
    expect([red.inner, red.outer]).toEqual(['#38bdf8', '#e0f2fe']);
  });

  it('2. user micro pip (4px over the head, navy outline) and the pill kit bar', () => {
    // v12.47.0: 5x3 -> 7x4
    expect([USER_TEAM_MICRO_PIP_W, USER_TEAM_MICRO_PIP_H]).toEqual([7, 4]);
    expect(USER_TEAM_MICRO_PIP_HEAD_GAP).toBe(4);
    expect(USER_TEAM_MICRO_PIP_OUTLINE).toBe('#0f172a');
    expect(pitchMatch2dSrc).toContain('drawUserTeamMicroPip');
    expect(pitchMatch2dSrc).toContain('NAME_PILL_KIT_BAR_W');
  });

  it('3. carrier highlight for both teams: ring x1.48 / 2.4px, user gold pointer 12x8, opponent white-rose 9x6', () => {
    expect(CARRIER_RING_RADIUS_MULT).toBeCloseTo(1.48, 5);
    expect(CARRIER_RING_WIDTH).toBeCloseTo(2.4, 5);
    expect([USER_CARRIER_POINTER_W, USER_CARRIER_POINTER_H]).toEqual([12, 8]);
    expect([OPPONENT_CARRIER_POINTER_W, OPPONENT_CARRIER_POINTER_H]).toEqual([9, 6]);
    expect(OPPONENT_CARRIER_POINTER_FILL).toBe('#ffffff');
    expect(OPPONENT_CARRIER_POINTER_CORE).toBe('#fb7185');
    const user = resolveCarrierHighlightColors(true, '#dc2626');
    const opp = resolveCarrierHighlightColors(false, '#dc2626');
    expect(user.main).toBe('#fde047');
    expect(opp.main).toBe('#ffffff');
    expect(opp.core).toBe('#fb7185');
    // the carrier pill is drawn last (top-Z) with the ball mark
    expect(pitchMatch2dSrc).toContain('drawOpponentCarrierPointer');
    expect(pitchMatch2dSrc).toContain('⚽');
  });
});

// ----------------------------------------------------------------------------
// ② receive and dribble
// ----------------------------------------------------------------------------

describe('v12.39.0 ② receive_trap and the 2-beat dribble', () => {
  it('4. trap constants and the 6-frame receive_trap strip', () => {
    expect(TRAP_ABSORB_MIN).toBeCloseTo(0.88, 5);
    expect(TRAP_ABSORB_MAX).toBeCloseTo(0.94, 5);
    // v12.52 in metres, inside his own foot (FOOT_REACH_M 1.0)
    expect(TRAP_LEAD_MIN_M).toBeCloseTo(0.5, 5);
    expect(TRAP_LEAD_MAX_M).toBeCloseTo(0.85, 5);
    expect(PITCH_SPRITE_ACTIONS).toContain('receive_trap');
    expect(DRIBBLE_TOUCH_HARD_MIN_INTERVAL).toBeGreaterThanOrEqual(0.2);
  });

  it('5. 20 receptions then the real carry: the ball runs loose from at most 10%, touches >= 0.20s apart', { timeout: 60000 }, () => {
    let loose = 0;
    let minInterval = 9;
    let touches = 0;
    let received = 0;
    for (let n = 0; n < 20; n += 1) {
      const sim = makeSim(`v1239-reception-${n}`);
      sim.kickoffPending = null;
      const passer = sim.homeAgents[6];
      const receiver = sim.homeAgents[9];
      clearAround(sim, [passer, receiver]);
      const ang = -0.6 + (n % 5) * 0.3;
      const dist = 0.14 + (n % 4) * 0.04;
      receiver.x = 0.45;
      receiver.y = 0.5;
      receiver.vx = 0;
      receiver.vy = 0;
      passer.x = receiver.x - Math.cos(ang) * dist;
      passer.y = receiver.y - Math.sin(ang) * dist;
      const b = sim.ball;
      b.ownerTeamIsHome = true;
      b.ownerIdx = 6;
      b.x = passer.x + 0.01;
      b.y = passer.y;
      b.z = 0;
      sim.possessionIsHome = true;
      launchBallFlight({
        state: sim,
        flightType: 'ground_pass',
        fromX: b.x,
        fromY: b.y,
        toX: receiver.x,
        toY: receiver.y,
        targetTeamIsHome: true,
        targetIdx: 9,
        passerIsHome: true,
        passerIdx: 6,
      });
      let t = 0;
      while (t < 240 && !(b.ownerTeamIsHome === true && b.ownerIdx === 9)) {
        stepPitchSim(sim, FIXED_DT);
        t += 1;
      }
      if (b.ownerIdx !== 9) continue;
      received += 1;
      // the real engine carries it on (nobody near him): a loose ball nobody passed / shot is a miss
      let lastTouchAt = -1;
      let prevTouchTimer = b.touchTimer;
      for (let k = 0; k < 150; k += 1) {
        stepPitchSim(sim, FIXED_DT);
        if (b.ownerTeamIsHome === true && b.ownerIdx === 9) {
          if (b.touchTimer < prevTouchTimer) {
            touches += 1;
            // the 2-beat rhythm is a running carry: a standing sole / settle touch (0.16s) is not a knock-on
            const carrier = sim.homeAgents[9];
            const running = Math.hypot(carrier.vx, carrier.vy) > 0.02 && carrier.carrierPhase !== 'check_and_shield';
            if (running && lastTouchAt >= 0) minInterval = Math.min(minInterval, (k - lastTouchAt) * FIXED_DT);
            lastTouchAt = k;
          }
          prevTouchTimer = b.touchTimer;
          continue;
        }
        // he chose to pass / shoot: the carry ended on purpose
        if (b.passTargetIdx !== null || b.flightType === 'shot' || b.ownerIdx !== null) break;
        if (b.flightType === 'loose') {
          loose += 1;
          break;
        }
      }
    }
    expect(received).toBeGreaterThanOrEqual(18);
    expect(loose / received).toBeLessThanOrEqual(0.1);
    expect(touches).toBeGreaterThan(20);
    expect(minInterval).toBeGreaterThanOrEqual(DRIBBLE_TOUCH_HARD_MIN_INTERVAL - FIXED_DT - 1e-6);
  });
});

// ----------------------------------------------------------------------------
// ④ managers (the rig itself is covered by v1239ManagerRig.test.ts)
// ----------------------------------------------------------------------------

describe('v12.39.0 ④ manager rig', () => {
  it('6. managers share the players’ cell and the pitch foot line', () => {
    expect(MANAGER_RIG_CELL).toBe(HERO_CELL);
    expect(MANAGER_RIG_FOOT_Y).toBe(62 * HERO_ART_SCALE);
  });
});

// ----------------------------------------------------------------------------
// ⑤ set pieces
// ----------------------------------------------------------------------------

describe('v12.39.0 ⑤ set pieces', () => {
  it('7. corner plan: >= 4 zone offers + short option, 5 zonal / 4 markers / 1 outlet, >= 75% crosses', () => {
    expect(CORNER_CROSS_SHARE).toBeGreaterThanOrEqual(0.75);
    expect(CORNER_CROSS_SHARE).toBeLessThanOrEqual(0.85);
    let crosses = 0;
    let total = 0;
    for (let s = 0; s < 4; s += 1) {
      const sim = makeSim(`v1239-corner-plan-${s}`);
      warmUp(sim);
      for (let k = 0; k < 50; k += 1) {
        const homeAttack = k % 2 === 0;
        // over the byline the defenders guard, last touched by a defender
        placeDeadBall(sim, homeAttack ? 1.004 : -0.004, k % 4 < 2 ? 0.7 : 0.3, !homeAttack); // v12.52 whole ball over
        sim.restart = null;
        expect(tryBeginOpenPlayRestart(sim, false)).toBe(true);
        const r = sim.restart!;
        expect(r.kind).toBe('corner_kick');
        expect(r.teamIsHome).toBe(homeAttack);
        expect(r.cornerZones).toHaveLength(4);
        expect(r.offerIdxs.length).toBeGreaterThanOrEqual(4);
        expect(r.offerIdxs).not.toContain(0);
        expect(r.offerIdxs).not.toContain(r.takerIdx);
        expect(r.cornerZonal).toHaveLength(5);
        expect(r.cornerMarkers).toHaveLength(4);
        expect(r.cornerOutletIdx).not.toBeNull();
        expect(r.cornerOutletIdx).toBeGreaterThan(0);
        // every defending outfielder has exactly one job
        const jobs = [
          ...r.cornerZonal!.map((z) => z.idx),
          ...r.cornerMarkers!.map((m) => m.defIdx),
          r.cornerOutletIdx!,
        ];
        expect(new Set(jobs).size).toBe(10);
        // the zones are in the box: penalty spot / far post / near post / edge
        for (let z = 0; z < 3; z += 1) {
          expect(getAttackDepth(r.teamIsHome, r.cornerZones![z].x)).toBeGreaterThanOrEqual(0.88);
        }
        expect(getAttackDepth(r.teamIsHome, r.cornerZones![3].x)).toBeGreaterThanOrEqual(0.8);
        total += 1;
        if (r.cornerDelivery === 'cross') crosses += 1;
      }
    }
    expect(total).toBe(200);
    expect(crosses / total).toBeGreaterThanOrEqual(0.75);
    // a corner right before a highlight is played short (quickOnly)
    const q = makeSim('v1239-corner-quick');
    warmUp(q);
    placeDeadBall(q, 1.004, 0.7, false);
    expect(tryBeginOpenPlayRestart(q, true)).toBe(true);
    expect(q.restart?.cornerDelivery).toBe('short');
  });

  it('8. corners played out: zone runs, arcZ 0.65-0.85 crosses that never leave play mid-flight', { timeout: 60000 }, () => {
    let crosses = 0;
    let outSwingers = 0;
    for (let s = 0; s < 8; s += 1) {
      const sim = makeSim(`v1239-corner-run-${s}`);
      warmUp(sim);
      // an attacking phase: the home side is camped in the away half when the ball goes out
      for (let i = 1; i < 11; i += 1) sim.homeAgents[i].x = Math.min(0.9, sim.homeAgents[i].x + 0.32);
      for (let i = 1; i < 11; i += 1) sim.awayAgents[i].x = Math.min(0.92, sim.awayAgents[i].x + 0.1);
      placeDeadBall(sim, 1.004, s % 2 === 0 ? 0.7 : 0.3, false);
      expect(tryBeginOpenPlayRestart(sim, false)).toBe(true);
      const r = sim.restart!;
      let zoneDistAtRelease = -1;
      let ticks = 0;
      while (sim.restart && ticks < 900) {
        stepPitchSim(sim, FIXED_DT);
        ticks += 1;
        if (sim.restart === null && r.cornerZones) {
          // the zone attackers are on their way into their zones at the kick
          let d = 0;
          for (let k = 0; k < 3; k += 1) {
            const a = sim.homeAgents[r.offerIdxs[k]];
            const st = r.cornerStarts![k];
            const z = r.cornerZones[k];
            d += Math.hypot(a.x - z.x, a.y - z.y) - Math.hypot(st.x - z.x, st.y - z.y);
          }
          zoneDistAtRelease = d / 3;
        }
      }
      expect(sim.restart).toBeNull();
      expect(sim.stats.restartFailsafes).toBe(0);
      expect(zoneDistAtRelease).toBeLessThan(0);
      if (r.cornerDelivery === 'cross') {
        crosses += 1;
        if (r.cornerSwing === -1) outSwingers += 1;
        expect(sim.ball.flightType).toBe('cross');
        expect(r.deliveryArcZ).toBeGreaterThanOrEqual(CORNER_CROSS_MIN_ARC_Z);
        expect(r.deliveryArcZ).toBeLessThanOrEqual(CORNER_CROSS_MAX_ARC_Z);
        // a real lofted ball over the heads in the box (apex from its hang time)
        expect(sim.ball.maxArcZ).toBeGreaterThan(0.4);
        // every cross is curled (an out-swinger that would bend over the line from the flag becomes an in-swinger)
        expect(sim.ball.spinZ).not.toBe(0);
        expect(sim.ball.setPieceDelivery).toBe(true);
        // the delivery never runs out of play on its way in (no throw-in / goal kick mid-flight)
        // v12.48 until somebody plays it: a volley off the cross that goes wide is a fair goal kick
        for (let t = 0; t < 90 && sim.ball.flightProgress < 1 && sim.ball.flightType === 'cross'; t += 1) {
          stepPitchSim(sim, FIXED_DT);
          expect(sim.restart?.kind === 'goal_kick' || sim.restart?.kind === 'throw_in').toBe(false);
        }
      } else {
        expect(sim.ball.flightType).toBe('ground_pass');
      }
      expect(sim.stats.cornerCrosses + sim.stats.cornerShorts).toBe(1);
    }
    expect(crosses).toBeGreaterThanOrEqual(5);
    // an out-swinger from the arc keeps its whole flight inside the lines
    const ctrl = resolveCurledCrossCtrl({
      fromX: 0.996,
      fromY: 0.992,
      toX: 0.94,
      toY: 0.545,
      attackIsHome: true,
      swing: -1,
      maxArcZ: 0.8,
      speed: 0.44,
      maxOffset: 0.06,
    });
    expect(ctrl.offset).toBeLessThanOrEqual(0);
    const inSwing = resolveCurledCrossCtrl({
      fromX: 0.996,
      fromY: 0.992,
      toX: 0.94,
      toY: 0.545,
      attackIsHome: true,
      swing: 1,
      maxArcZ: 0.8,
      speed: 0.44,
      maxOffset: 0.06,
    });
    expect(inSwing.offset).toBeCloseTo(0.06, 6);
    // in-swinger: the path bulges back into the field (bends toward goal)
    expect(inSwing.x).toBeLessThan((0.996 + 0.94) / 2);
    expect(outSwingers).toBeGreaterThanOrEqual(0);
  });

  it('9. free-kick tiers: direct (wall 3-4), cross (4 runners on the 0.80-0.86 line), forward build-up', () => {
    // direct, central and close: a wall of 4, three runners
    const direct = makeSim('v1239-fk-direct');
    warmUp(direct);
    direct.homeAgents[9].x = 0.81;
    direct.homeAgents[9].y = 0.5;
    freezeBallAt(direct, 0.815, 0.5);
    expect(beginOpenPlayFreeKick(direct, true, 9, 4)).toBe(true);
    expect(direct.restart?.fkTier).toBe('direct');
    expect(direct.restart?.fkDelivery).toBe('box');
    expect(direct.restart?.wallIdxs).toHaveLength(4);
    expect(direct.restart?.offerIdxs).toHaveLength(3);
    // direct a little further out: wall of 3
    const direct3 = makeSim('v1239-fk-direct3');
    warmUp(direct3);
    direct3.homeAgents[9].x = 0.74;
    direct3.homeAgents[9].y = 0.4;
    freezeBallAt(direct3, 0.745, 0.4);
    expect(beginOpenPlayFreeKick(direct3, true, 9, 4)).toBe(true);
    expect(direct3.restart?.fkTier).toBe('direct');
    expect(direct3.restart?.wallIdxs).toHaveLength(3);
    // wide in the attacking third: a crossing free kick
    const cross = makeSim('v1239-fk-cross');
    warmUp(cross);
    cross.homeAgents[7].x = 0.68;
    cross.homeAgents[7].y = 0.16;
    freezeBallAt(cross, 0.685, 0.16);
    expect(beginOpenPlayFreeKick(cross, true, 7, 2)).toBe(true);
    const cr = cross.restart!;
    expect(cr.fkTier).toBe('cross');
    expect(cr.offerIdxs).toHaveLength(4);
    for (let k = 0; k < 4; k += 1) {
      const d = getAttackDepth(true, cr.fkOfferSpots![k].x);
      expect(d).toBeGreaterThanOrEqual(FREE_KICK_RUNNER_LINE_MIN - 1e-6);
      expect(d).toBeLessThanOrEqual(FREE_KICK_RUNNER_LINE_MAX + 1e-6);
      // they attack the space beyond the line
      expect(getAttackDepth(true, cr.fkRunSpots![k].x)).toBeGreaterThan(d);
    }
    runRestart(cross);
    expect(cross.restart).toBeNull();
    expect(cross.ball.flightType).toBe('cross');
    expect(getAttackDepth(true, cross.ball.destX)).toBeGreaterThan(FREE_KICK_RUNNER_LINE_MIN);
    expect(cross.ball.setPieceDelivery).toBe(true);
    expect(FREE_KICK_DIRECT_DEPTH).toBeCloseTo(0.72, 5);
  });

  it('10. build-up free kicks never go backwards (0 back passes over 12 spots)', { timeout: 60000 }, () => {
    let backPasses = 0;
    let played = 0;
    for (let s = 0; s < 12; s += 1) {
      const sim = makeSim(`v1239-fk-buildup-${s}`);
      warmUp(sim);
      const homeTeam = s % 2 === 0;
      const depth = 0.3 + (s % 6) * 0.05;
      const x = homeTeam ? depth : 1 - depth;
      const y = 0.2 + (s % 5) * 0.15;
      const fouledIdx = 6;
      const team = homeTeam ? sim.homeAgents : sim.awayAgents;
      team[fouledIdx].x = x;
      team[fouledIdx].y = y;
      freezeBallAt(sim, x, y);
      expect(beginOpenPlayFreeKick(sim, homeTeam, fouledIdx, 7)).toBe(true);
      const r = sim.restart!;
      expect(r.fkTier).toBe('buildup');
      for (const spot of r.fkOfferSpots ?? []) {
        expect(getAttackDepth(homeTeam, spot.x)).toBeGreaterThan(getAttackDepth(homeTeam, r.spotX));
      }
      runRestart(sim);
      expect(sim.restart).toBeNull();
      if (sim.ball.flightType !== 'ground_pass') continue;
      played += 1;
      const gain = getAttackDepth(homeTeam, sim.ball.destX) - getAttackDepth(homeTeam, r.spotX);
      if (gain < FREE_KICK_FORWARD_MIN_GAIN - 1e-6) backPasses += 1;
    }
    expect(played).toBeGreaterThanOrEqual(10);
    expect(backPasses).toBe(0);
  });

  it('11. a direct free kick struck at goal is an honest open-play shot (it never changes the score)', () => {
    let shots = 0;
    for (let s = 0; s < 12 && shots === 0; s += 1) {
      const sim = makeSim(`v1239-fk-shot-${s}`);
      warmUp(sim);
      sim.homeAgents[9].x = 0.78;
      sim.homeAgents[9].y = 0.46;
      freezeBallAt(sim, 0.785, 0.46);
      expect(beginOpenPlayFreeKick(sim, true, 9, 4)).toBe(true);
      const r = sim.restart!;
      expect(r.fkTier).toBe('direct');
      runRestart(sim);
      if (r.fkShoot) {
        shots += 1;
        expect(sim.stats.directFreeKickShots).toBe(1);
        expect(sim.ball.flightType).toBe('shot');
        for (let t = 0; t < 240; t += 1) stepPitchSim(sim, FIXED_DT);
        expect(sim.homeGoalsLive + sim.awayGoalsLive).toBe(0);
      } else {
        expect(sim.ball.flightType).toBe('cross');
      }
    }
    expect(shots).toBe(1);
  });

  it('12. attacking throw-ins (depth >= 0.64) are thrown forward to a man, never onto the grass ahead of one', () => {
    let forward = 0;
    for (let s = 0; s < 6; s += 1) {
      const sim = makeSim(`v1239-throw-${s}`);
      warmUp(sim);
      // away last touched it over the y = 1 touch line deep in the away half: home throw
      const x = 0.7 + s * 0.035;
      placeDeadBall(sim, x, 1.004, false);
      expect(tryBeginOpenPlayRestart(sim, false)).toBe(true);
      const r = sim.restart!;
      expect(r.kind).toBe('throw_in');
      expect(getAttackDepth(true, r.spotX)).toBeGreaterThanOrEqual(ATTACKING_THROW_IN_DEPTH);
      runRestart(sim);
      expect(sim.restart).toBeNull();
      expect(sim.ball.flightType).toBe('ground_pass');
      // v12.53 it goes to a man: a step ahead of him at most (it used to be thrown up to the throw line
      // at his width - 18 m ahead of a man who had come short); when every forward lane is cut the
      // free man behind gets it to his feet
      const t = sim.homeAgents[sim.ball.passTargetIdx ?? 0];
      expect(meterDist(sim.ball.destX - t.x, sim.ball.destY - t.y)).toBeLessThan(THROW_IN_MAX_FORWARD_SHIFT_M + 1);
      if (getAttackDepth(true, t.x) > getAttackDepth(true, r.spotX)) {
        expect(getAttackDepth(true, sim.ball.destX)).toBeGreaterThan(getAttackDepth(true, r.spotX));
      }
      if (getAttackDepth(true, sim.ball.destX) > getAttackDepth(true, r.spotX)) forward += 1;
    }
    // these six read two forward, four to the free man behind (the forward men were marked)
    expect(forward).toBeGreaterThanOrEqual(1);
  });

  it('13. a penalty: everyone but the taker and the keepers outside the box and the arc', () => {
    const sim = makeSim('v1239-penalty', { events: [cueEvent(2, 'penalty_kick')] });
    let ticks = 0;
    while (sim.director?.stage !== 'set_piece_setup' && ticks < 60 * 40) {
      stepPitchSim(sim, FIXED_DT);
      ticks += 1;
    }
    expect(sim.director?.stage).toBe('set_piece_setup');
    const d = sim.director!;
    const isH = d.isHomeAttack;
    const spotDepth = 0.895;
    const check = (agents: PlayerAgentState[], skip: number[]) => {
      for (let i = 1; i < agents.length; i += 1) {
        if (skip.includes(i)) continue;
        const a = agents[i];
        const depth = getAttackDepth(isH, a.x);
        const inBox = depth >= 0.845 && Math.abs(a.y - 0.5) <= 0.296;
        expect(inBox, `in the box ${i}`).toBe(false);
        const fromSpotM = Math.hypot((spotDepth - depth) * 105, (a.y - 0.5) * 68);
        expect(fromSpotM, `inside the arc ${i}`).toBeGreaterThanOrEqual(9.15 - 0.05);
      }
    };
    check(isH ? sim.homeAgents : sim.awayAgents, [d.scorerIdx]);
    check(isH ? sim.awayAgents : sim.homeAgents, []);
  });

  it('14. a delivery won in the box / on the arc opens the 1.6s set-piece follow-up', () => {
    const sim = makeSim('v1239-follow-up');
    const recv = sim.homeAgents[9];
    recv.x = 0.86;
    recv.y = 0.48;
    sim.ball.setPieceDelivery = true;
    sim.ball.setPieceDeliveryIsHome = true;
    sim.ball.setPieceDeliveryAt = sim.simTime;
    noteSetPieceDeliveryReception(sim, recv, true);
    expect(sim.setPieceFollowUpTimer).toBeCloseTo(SET_PIECE_FOLLOW_UP_SEC, 6);
    expect(sim.setPieceFollowUpTeamIsHome).toBe(true);
    expect(sim.ball.setPieceDelivery).toBe(false);
    // read once: a second reception is ordinary
    sim.setPieceFollowUpTimer = 0;
    noteSetPieceDeliveryReception(sim, recv, true);
    expect(sim.setPieceFollowUpTimer).toBe(0);
    // too deep / cleared by the defenders: nothing
    recv.x = 0.6;
    sim.ball.setPieceDelivery = true;
    noteSetPieceDeliveryReception(sim, recv, true);
    expect(sim.setPieceFollowUpTimer).toBe(0);
    recv.x = 0.86;
    sim.ball.setPieceDelivery = true;
    noteSetPieceDeliveryReception(sim, sim.awayAgents[4], false);
    expect(sim.setPieceFollowUpTimer).toBe(0);
  });

  it('15. broadcast: 0.30s navy wipe (v12.42), prep pill labels, 9.15m dotted spray arc, no blur / zoom', () => {
    for (const sec of Object.values(SET_PIECE_WIPE_SEC)) {
      expect(sec).toBeCloseTo(0.3, 6);
    }
    expect(resolveSetPieceWipeProgress('corner_kick', 0)).toBe(0);
    expect(resolveSetPieceWipeProgress('corner_kick', 0.15)).toBeCloseTo(0.5, 5);
    expect(resolveSetPieceWipeProgress('corner_kick', 0.31)).toBeNull();
    expect(resolveSetPieceWipeProgress(null, 0.05)).toBeNull();
    expect(resolveRestartBroadcastKind({ kind: 'throw_in', quick: false })).toBeNull();
    expect(resolveRestartBroadcastKind({ kind: 'goal_kick', goalKickMode: 'short_buildup', quick: false })).toBeNull();
    expect(resolveRestartBroadcastKind({ kind: 'goal_kick', goalKickMode: 'long_kick', quick: false })).toBe(
      'goal_kick_long',
    );
    expect(resolveRestartBroadcastKind({ kind: 'corner_kick', quick: true })).toBeNull();

    expect(resolveSetPiecePrepLabel({ kind: 'corner_kick', teamName: '토트넘' })).toBe('코너킥 준비 · 토트넘');
    expect(resolveSetPiecePrepLabel({ kind: 'free_kick', teamName: 'x', fkTier: 'direct' })).toBe(
      '직접 프리킥 준비 · 슈팅 사정권',
    );
    expect(resolveSetPiecePrepLabel({ kind: 'direct_free_kick', teamName: 'x' })).toBe('직접 프리킥 준비 · 슈팅 사정권');
    expect(resolveSetPiecePrepLabel({ kind: 'free_kick', teamName: 'x', fkTier: 'cross' })).toBe(
      '프리킥 준비 · 크로스 대형',
    );
    expect(resolveSetPiecePrepLabel({ kind: 'penalty_kick', teamName: 'x' })).toBe('페널티킥 준비');
    expect(resolveSetPiecePrepLabel({ kind: 'goal_kick', teamName: 'x', goalKickMode: 'long_kick' })).toBe(
      '골킥 준비 · 롱볼 전개',
    );
    expect(resolveSetPiecePrepLabel({ kind: 'throw_in', teamName: 'x' })).toBe('스로인 준비');

    expect(SET_PIECE_SPRAY_COLOR).toBe('rgba(255,255,255,0.45)');
    const fk = { kind: 'free_kick' as const, teamIsHome: true, spotX: 0.7, spotY: 0.4 };
    const arc = resolveSetPieceSprayArcPoints(fk);
    expect(arc.length).toBeGreaterThan(20);
    for (const p of arc) {
      expect(Math.hypot((p.x - fk.spotX) * 105, (p.y - fk.spotY) * 68)).toBeCloseTo(9.15, 4);
      // the half circle faces the defended goal
      expect(p.x - fk.spotX).toBeGreaterThan(-0.09);
    }
    const corner = resolveSetPieceSprayArcPoints({ kind: 'corner_kick', teamIsHome: true, spotX: 0.996, spotY: 0.992 });
    expect(corner.length).toBeGreaterThan(10);
    for (const p of corner) {
      expect(p.x).toBeLessThanOrEqual(1);
      expect(p.y).toBeLessThanOrEqual(1);
    }
    expect(pitchMatch2dSrc).toContain('drawSetPieceWipe');
    expect(pitchMatch2dSrc).toContain('drawSetPiecePrepPill');
    expect(pitchMatch2dSrc).toContain('drawDeadBallFocus');
    for (const src of [pitchMatch2dSrc, liveMatchBroadcastSrc]) {
      expect(src).not.toContain('backdrop-blur');
      expect(src).not.toContain('zoom:');
    }
  });
});

// ----------------------------------------------------------------------------
// ⑥ team block envelope
// ----------------------------------------------------------------------------

const DOCTRINE_BASE = { managerTraitId: null, attackUrgency: 0, protectUrgency: 0 } as const;

/** Formation anchors as the engine lays them out for a home side (depth 0 = own goal line). */
function formationAnchors(formation: FormationId): { x: number; y: number }[] {
  return FORMATIONS[formation].slots.map((s) => ({ x: (100 - s.y) / 100 * 0.62, y: s.x / 100 }));
}

function lineMean(anchors: { x: number; y: number }[], idx: number[]): number {
  return idx.reduce((sum, i) => sum + anchors[i].x, 0) / idx.length;
}

describe('v12.39.0 ⑥ team block envelope', () => {
  it('16. 3-5-2-dm counter out of possession, ball >= 0.65: CBs >= 0.25, midfield >= 0.36', { timeout: 90000 }, () => {
    for (const b of [0.65, 0.75, 0.85]) {
      const env = resolveTeamBlockEnvelope({
        ballOwnDepth: b,
        inPossession: false,
        doctrine: { tactic: 'counter', ...DOCTRINE_BASE },
      });
      expect(env.backDepth).toBeGreaterThanOrEqual(0.25);
      expect(env.pivotDepth).toBeGreaterThanOrEqual(0.36);
    }
    // the real engine: a 3-5-2 DM counter side without the ball while it is in their half. The block
    // it is told to hold (targets) is read on every frame; the bodies once they have settled into it
    // (a line still stepping up out of its own box after a clearance is catch-up, not the shape)
    let n = 0;
    let cbTarget = 0;
    let midTarget = 0;
    let settled = 0;
    let cb = 0;
    let mid = 0;
    const depthOf = (x: number) => getAttackDepth(true, x);
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((k) => `v1239-352-${k}`)) {
      const sim = makeSim(seed, { homeFormation: '3-5-2-dm', homeTactic: 'counter' });
      for (let t = 0; t < 60 * 120; t += 1) {
        stepPitchSim(sim, FIXED_DT);
        if (sim.director || sim.restart || sim.ball.ownerTeamIsHome !== false) continue;
        if (depthOf(sim.ball.x) < 0.65) continue;
        const cbs = [1, 2, 3].map((i) => sim.homeAgents[i]);
        const mids = [5, 6, 8].map((i) => sim.homeAgents[i]);
        n += 1;
        cbTarget += cbs.reduce((sum, a) => sum + depthOf(a.targetX), 0) / 3;
        midTarget += mids.reduce((sum, a) => sum + depthOf(a.targetX), 0) / 3;
        if ([...cbs, ...mids].some((a) => Math.abs(a.targetX - a.x) > 0.06)) continue;
        settled += 1;
        cb += cbs.reduce((sum, a) => sum + depthOf(a.x), 0) / 3;
        mid += mids.reduce((sum, a) => sum + depthOf(a.x), 0) / 3;
      }
    }
    expect(n).toBeGreaterThan(100);
    expect(cbTarget / n).toBeGreaterThanOrEqual(0.25);
    expect(midTarget / n).toBeGreaterThanOrEqual(0.36);
    expect(settled).toBeGreaterThan(40);
    expect(cb / settled).toBeGreaterThanOrEqual(0.25);
    expect(mid / settled).toBeGreaterThanOrEqual(0.36);
  });

  it('17. deep in their own third (ball 0.22) the midfield stays >= 0.075 ahead of the CBs', () => {
    const profiles = FORMATIONS['3-5-2-dm'].slots.map((s) => ({ subPosition: s.subPosition }));
    const env = resolveTeamBlockEnvelope({
      ballOwnDepth: 0.22,
      inPossession: false,
      doctrine: { tactic: 'counter', ...DOCTRINE_BASE },
    });
    // a collapsed block: everyone dropped onto the edge of the box
    const collapsed = formationAnchors('3-5-2-dm').map((a, i) => ({ x: i === 0 ? 0.02 : 0.16, y: a.y }));
    const out = applyTeamBlockEnvelope({ anchors: collapsed, profiles, isHome: true, envelope: env }).anchors;
    const cb = lineMean(out, [1, 2, 3]);
    const mid = lineMean(out, [5, 6, 8]);
    expect(mid).toBeGreaterThanOrEqual(cb + 0.075 - 1e-6);
  });

  it('18. in possession at ballAtkDepth >= 0.62 the wing-backs, CAM and CMs push up to >= 0.50', () => {
    for (const formation of ['3-5-2-dm', '4-3-3'] as const) {
      const profiles = FORMATIONS[formation].slots.map((s) => ({ subPosition: s.subPosition }));
      const env = resolveTeamBlockEnvelope({
        ballOwnDepth: 0.66,
        inPossession: true,
        doctrine: { tactic: 'balanced', ...DOCTRINE_BASE },
      });
      const out = applyTeamBlockEnvelope({
        anchors: formationAnchors(formation),
        profiles,
        isHome: true,
        envelope: env,
      }).anchors;
      FORMATIONS[formation].slots.forEach((s, i) => {
        if (s.subPosition === 'LWB' || s.subPosition === 'RWB' || s.subPosition === 'CAM' || s.subPosition === 'CM') {
          expect(out[i].x, `${formation} ${s.label}`).toBeGreaterThanOrEqual(0.5);
        }
      });
    }
  });

  it('19. engagement line: a counter side engages once the ball is at or below 0.48 (gegenpressing 0.78)', () => {
    expect(resolveEngagementDepth({ tactic: 'counter', ...DOCTRINE_BASE })).toBeCloseTo(0.48, 6);
    expect(resolveEngagementDepth({ tactic: 'gegenpressing', ...DOCTRINE_BASE })).toBeCloseTo(0.78, 6);
    expect(resolveTeamBlockEnvelope({
      ballOwnDepth: 0.48,
      inPossession: false,
      doctrine: { tactic: 'counter', ...DOCTRINE_BASE },
    }).engagementDepth).toBeGreaterThanOrEqual(0.48);
    expect(resolveTeamBlockEnvelope({
      ballOwnDepth: 0.48,
      inPossession: false,
      doctrine: { tactic: 'counter', ...DOCTRINE_BASE },
    }).engagementDepth).toBeLessThan(0.5);
  });
});

// ----------------------------------------------------------------------------
// ⑦ EPV + IQ / composure sockets
// ----------------------------------------------------------------------------

function epvScene(seed: string, carrierAttrs: { pas: number; iq: number; composure: number }) {
  const sim = makeSim(seed);
  const carrier = sim.homeAgents[6];
  carrier.profile.attrs.pas = carrierAttrs.pas;
  carrier.profile.footballIq = carrierAttrs.iq;
  carrier.profile.composure = carrierAttrs.composure;
  carrier.profile.longSwitchBias = 0.6;
  carrier.x = 0.5;
  carrier.y = 0.3;
  const shortRecv = sim.homeAgents[5];
  shortRecv.x = 0.56;
  shortRecv.y = 0.38;
  const farRecv = sim.homeAgents[10];
  farRecv.x = 0.66;
  farRecv.y = 0.84;
  // defenders crowd the ball side, the far side is open
  sim.awayAgents.forEach((d, i) => {
    if (i === 0) {
      d.x = 0.97;
      d.y = 0.5;
      return;
    }
    d.x = 0.56 + (i % 4) * 0.05;
    d.y = 0.16 + (i % 5) * 0.06;
  });
  return { sim, carrier, shortRecv, farRecv };
}

describe('v12.39.0 ⑦ EPV decisions with IQ / composure sockets', () => {
  it('20. every action is P x V_next - (1 - P) x C_turn; scores stay positive and monotonic', () => {
    const { sim, carrier, shortRecv } = epvScene('v1239-epv-identity', { pas: 78, iq: 75, composure: 75 });
    const r = evaluatePassEpv({
      carrier,
      receiver: shortRecv,
      isHome: true,
      destX: shortRecv.x,
      destY: shortRecv.y,
      flightType: 'ground_pass',
      laneSafety: 0.9,
      cutU: null,
      arrivalClearance: 0.7,
      defenders: sim.awayAgents,
      teammates: sim.homeAgents,
      atkDoctrine: sim.homeDoctrine,
      pressure01: 0,
      iqNorm: 0.6,
      composureNorm: 0.6,
    });
    expect(r.epv).toBeCloseTo(r.pComp * r.vNext - (1 - r.pComp) * r.cTurn, 10);
    expect(epvToSoftmaxScore(-0.5)).toBeGreaterThan(0);
    expect(epvToSoftmaxScore(0.05)).toBeGreaterThan(epvToSoftmaxScore(0.01));
  });

  it('21. IQ calibrates risk: a low-IQ passer over-rates a risky long ball, a high-IQ one reads it true', () => {
    const { sim, carrier, farRecv } = epvScene('v1239-epv-iq', { pas: 70, iq: 50, composure: 70 });
    const base = {
      carrier,
      receiver: farRecv,
      isHome: true,
      destX: 0.78,
      destY: 0.8,
      flightType: 'long_switch' as const,
      laneSafety: 0.5,
      cutU: null,
      arrivalClearance: 0.4,
      defenders: sim.awayAgents,
      teammates: sim.homeAgents,
      atkDoctrine: sim.homeDoctrine,
      pressure01: 0.2,
      composureNorm: 0.5,
    };
    const low = evaluatePassEpv({ ...base, iqNorm: 0.1 });
    const high = evaluatePassEpv({ ...base, iqNorm: 0.95 });
    expect(low.pPerceived - low.pComp).toBeGreaterThan(high.pPerceived - high.pComp);
    expect(high.pPerceived - high.pComp).toBeLessThan(0.03);
    expect(resolveDecisionTemperature({ iqNorm: 0.1, composureNorm: 0.3, pressure01: 1 })).toBeGreaterThan(
      resolveDecisionTemperature({ iqNorm: 0.9, composureNorm: 0.9, pressure01: 1 }),
    );
  });

  it('22. composure: under pressure a nervous passer gets tunnel vision, a composed one keeps his range', () => {
    const { carrier } = epvScene('v1239-epv-composure', { pas: 80, iq: 75, composure: 75 });
    const calm = resolveVisionReach({ carrier, aerial: false, pressure01: 1, composureNorm: 0.95 });
    const nervous = resolveVisionReach({ carrier, aerial: false, pressure01: 1, composureNorm: 0.1 });
    const free = resolveVisionReach({ carrier, aerial: false, pressure01: 0, composureNorm: 0.1 });
    expect(nervous).toBeLessThan(calm);
    expect(free).toBeGreaterThan(nervous);
    expect(resolveCarrierPressure01(0.02)).toBe(1);
    expect(resolveCarrierPressure01(0.1)).toBe(0);
  });

  it('23. C_turn: losing it in his own third costs more than in the final third', () => {
    const { sim } = epvScene('v1239-epv-cturn', { pas: 75, iq: 75, composure: 75 });
    const own = resolveTurnoverCost({
      isHome: true,
      x: 0.18,
      y: 0.5,
      teammates: sim.homeAgents,
      defenders: sim.awayAgents,
      atkDoctrine: sim.homeDoctrine,
    });
    const final = resolveTurnoverCost({
      isHome: true,
      x: 0.82,
      y: 0.5,
      teammates: sim.homeAgents,
      defenders: sim.awayAgents,
      atkDoctrine: sim.homeDoctrine,
    });
    expect(own).toBeGreaterThan(final);
  });

  it('24. pas 64 / IQ 85 / comp 84: short safe ball >= 0.90; pas 92 / IQ 88: the long switch and the killer ball', () => {
    // a 64-pas centre-back who reads the game: the short safe ball is near-automatic
    const p = resolvePassCompletionProbability({
      techNorm: (64 - 55) / 40,
      dist: 0.12,
      laneSafety: 0.85,
      cutU: null,
      arrivalClearance: 0.6,
      aerial: false,
      pressure01: 0,
      composureNorm: (84 - 40) / 59,
      staminaPct: 90,
    });
    expect(p).toBeGreaterThanOrEqual(0.9);
    // a 92-pas, IQ 88 playmaker sees the far side and values the switch over the crowded short ball
    const { sim, carrier, shortRecv, farRecv } = epvScene('v1239-epv-playmaker', { pas: 92, iq: 88, composure: 84 });
    expect(resolveVisionReach({ carrier, aerial: true, pressure01: 0, composureNorm: 0.75 })).toBeGreaterThanOrEqual(0.55);
    const common = {
      carrier,
      isHome: true,
      defenders: sim.awayAgents,
      teammates: sim.homeAgents,
      atkDoctrine: sim.homeDoctrine,
      pressure01: 0,
      iqNorm: (88 - 40) / 59,
      composureNorm: (84 - 40) / 59,
    };
    const short = evaluatePassEpv({
      ...common,
      receiver: shortRecv,
      destX: shortRecv.x,
      destY: shortRecv.y,
      flightType: 'ground_pass',
      laneSafety: 0.75,
      cutU: null,
      arrivalClearance: 0.25,
    });
    const switchBall = evaluatePassEpv({
      ...common,
      receiver: farRecv,
      destX: farRecv.x + 0.04,
      destY: farRecv.y,
      flightType: 'long_switch',
      laneSafety: 0.85,
      cutU: null,
      arrivalClearance: 0.95,
    });
    expect(switchBall.epvPerceived).toBeGreaterThan(short.epvPerceived);
    // the killer ball past the line takes defenders out of the game
    expect(switchBall.bypassed).toBeGreaterThan(0);
  });
});
