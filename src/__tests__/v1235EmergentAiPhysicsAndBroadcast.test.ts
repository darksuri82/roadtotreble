import { describe, expect, it } from 'vitest';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { FORMATIONS } from '../data/formations';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import pitchRestartEngineSrc from '../engine/pitchRestartEngine.ts?raw';
import {
  classifyBallOutOfPlay,
  GOAL_MOUTH_MAX_Z,
  isBallLeavingPlay,
  resolveOutOfPlayRestartDecision,
  tryBeginOpenPlayRestart,
} from '../engine/pitchRestartEngine';
import pitchSimEngineSrc from '../engine/pitchSimEngine.ts?raw';
import {
  CARD_FOUL_CUT_SEC,
  CARD_FOUL_CUT_MAX_SEC,
  CARD_FOUL_LOOK_AHEAD_MINUTES,
  CARD_FOUL_MAX_WAIT_MINUTES,
  createPitchSimState,
  GOAL_REVEAL_SEC,
  indexMatchEventsWithStableKeys,
  stepPitchSim,
} from '../engine/pitchSimEngine';
import { OFF_BALL_INTENT_IDS } from '../engine/pitchSimTypes';
import type { PitchSimState, PlayerAgentState } from '../engine/pitchSimTypes';
import pitchSkillBallPhysicsSrc from '../engine/pitchSkillBallPhysics.ts?raw';
import {
  AIR_DRAG,
  BALL_GRAVITY,
  BALL_RESTITUTION,
  BODY_BLOCK_RADIUS,
  BROADCAST_BANNER_SECONDS,
  CONTESTED_TOUCH_IMPULSE_MAX,
  CONTESTED_TOUCH_IMPULSE_MIN,
  DRIBBLE_CONTACT_REACH,
  DRIBBLE_LOOSE_RADIUS,
  GOAL_FRAME_RESTITUTION,
  GOAL_LINE_MAX_X,
  GOAL_POST_Y_MAX,
  GOAL_POST_Y_MIN,
  GRASS_DRAG,
  launchBallFlight,
  PASS_END_SPEED_MAX,
  PASS_END_SPEED_MIN,
  PASS_SELF_CONTACT_GRACE_SEC,
  predictFlightPoint,
  recordBallTouch,
  resetBallToSpot,
  resolveGoalFrameCollision,
  resolveGroundPassLaunchSpeed,
  resolveKeeperDiveProfile,
  showBroadcastBanner,
  solvePassLaunch,
  stepBallPhysics,
  stepCarrierBallControl,
  WHISTLE_BEAT_LIGHT_SEC,
  WHISTLE_BEAT_MAX_SEC,
  WHISTLE_BEAT_MIN_SEC,
  WHISTLE_BEAT_SECONDS,
} from '../engine/pitchSkillBallPhysics';
import { meterDist, meterSpeed, rollAdvance } from '../engine/pitchBallRoll';
import pitchTacticalAiEngineSrc from '../engine/pitchTacticalAiEngine.ts?raw';
import {
  evaluateShotSight,
  launchOpenPlayShotOnGoal,
  OPEN_PLAY_SHOT_AIM_DEPTH,
  OPEN_PLAY_SHOT_CORNER_MAX_Y,
  OPEN_PLAY_SHOT_CORNER_MIN_Y,
  PASS_RECEIVER_MAX_PURSUIT_BOOST,
  PROGRESSIVE_CARRY_MAX_DELAY,
  PROGRESSIVE_CARRY_MAX_DIST,
  PROGRESSIVE_CARRY_MIN_DELAY,
  PROGRESSIVE_CARRY_MIN_DIST,
  PROGRESSIVE_CARRY_MIN_SPACE,
  resolveCarrierCarryTendency,
  resolveCarrierPassTendency,
  resolveCarrierShootTendency,
  resolveCarrierTakeOnTendency,
  THROUGH_BALL_MIN_LANE_SAFETY,
  THROUGH_BALL_MIN_RUN_SPEED,
} from '../engine/pitchTacticalAiEngine';
import type { MatchEvent } from '../types/league';
import { NOTES_SINCE_V1260, RELEASE_LATEST, RELEASE_WINDOW } from './releaseWindow';

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------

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
    targetHomePossession: 52,
    homeShotsTarget: 11,
    awayShotsTarget: 10,
    homeXgTarget: 1.5,
    awayXgTarget: 1.2,
    events: indexMatchEventsWithStableKeys(events).map(({ key, ev }) => ({ key, event: ev })),
    half: 1,
    startMinute: 1,
    endMinute: 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
  });
}

function cueEvent(
  minute: number,
  type: MatchEvent['type'],
  teamId: string,
  pattern: NonNullable<MatchEvent['highlightPattern']>,
  outcome: NonNullable<MatchEvent['highlightOutcome']>,
): MatchEvent {
  return {
    minute,
    half: 1,
    type,
    teamId,
    scorerId: (teamId === 'home-club' ? HOME_SQUAD : AWAY_SQUAD)[9].id,
    scorerName: (teamId === 'home-club' ? HOME_SQUAD : AWAY_SQUAD)[9].name,
    description: `v1235 ${pattern}`,
    highlightPattern: pattern,
    highlightOutcome: outcome,
  } as MatchEvent;
}

/** Everybody off to the corners so nothing touches a ball under test. */
function clearPitch(sim: PitchSimState) {
  sim.director = null;
  sim.activeSkillMove = null;
  sim.activeDuel = null;
  sim.restart = null;
  [...sim.homeAgents, ...sim.awayAgents].forEach((a, k) => {
    a.x = 0.03 + (k % 11) * 0.004;
    a.y = k < 11 ? 0.03 : 0.97;
    a.vx = 0;
    a.vy = 0;
  });
}

function freeBallAt(sim: PitchSimState, x: number, y: number, z = 0) {
  const b = sim.ball;
  b.ownerTeamIsHome = null;
  b.ownerIdx = null;
  b.x = x;
  b.y = y;
  b.z = z;
  b.prevX = x;
  b.prevY = y;
  b.prevZ = z;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
}

function runHalf(sim: PitchSimState, onTick?: (sim: PitchSimState) => void): number {
  let ticks = 0;
  while (!sim.completed && ticks < 60 * 400) {
    stepPitchSim(sim, 1 / 60);
    ticks += 1;
    if (onTick) onTick(sim);
  }
  return ticks;
}

const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0);
/** Read through a call so earlier assignments do not narrow the type. */
const restartOf = (st: PitchSimState) => st.restart;

// ============================================================================
// 1. The ball is a rigid body
// ============================================================================

describe('v12.35.0 the ball is a pure physical body', () => {
  it('1. a ground pass is one kick: v0 solved in metres, then only rolling resistance + air drag act on it', () => {
    // v12.50: real units - a pass arrives at 6.5..19 m/s, the roll is a = 2.2 m/s^2 + 0.014 v^2
    const v0Solved = resolveGroundPassLaunchSpeed(23, 12);
    expect(v0Solved).toBeGreaterThan(12);
    expect(v0Solved).toBeLessThan(26);
    expect(PASS_END_SPEED_MIN).toBeGreaterThanOrEqual(5);
    // v12.54 broadcast tempo: the firmest arrival rose 19 -> 23.5 m/s
    expect(PASS_END_SPEED_MAX).toBeLessThanOrEqual(24);

    const sim = makeSim('v1235-ground-pass');
    clearPitch(sim);
    freeBallAt(sim, 0.3, 0.4);
    launchBallFlight({
      state: sim,
      flightType: 'ground_pass',
      fromX: 0.3,
      fromY: 0.4,
      toX: 0.52,
      toY: 0.46,
      targetTeamIsHome: null,
      targetIdx: null,
      passerIsHome: true,
      passerIdx: 6,
    });
    const b = sim.ball;
    const distM = meterDist(0.22, 0.06);
    const v0 = meterSpeed(b.vx, b.vy);
    const T = b.flightDuration;
    const vEnd = rollAdvance(v0, T).s;
    expect(vEnd).toBeGreaterThanOrEqual(PASS_END_SPEED_MIN - 1e-3);
    expect(vEnd).toBeLessThanOrEqual(PASS_END_SPEED_MAX + 1e-3);
    expect(v0).toBeCloseTo(resolveGroundPassLaunchSpeed(distM, vEnd), 3);
    // straight at the target, on the ground, no spin
    expect(b.vy / b.vx).toBeCloseTo(0.06 / 0.22, 6);
    expect(b.vz).toBe(0);

    // every frame: the speed drops by the roll law (never faster than a ball on grass, never a push)
    // and the heading never changes
    const dt = 1 / 60;
    let prevSpeed = v0;
    let frames = 0;
    while (b.flightType === 'ground_pass' && b.flightProgress < 1 && frames < 300) {
      const hx = b.vx / Math.hypot(b.vx, b.vy);
      const hy = b.vy / Math.hypot(b.vx, b.vy);
      stepBallPhysics(sim, dt);
      frames += 1;
      if (b.flightProgress >= 1) break;
      const speed = meterSpeed(b.vx, b.vy);
      expect(speed).toBeCloseTo(rollAdvance(prevSpeed, dt).s, 4);
      expect((b.vx * hx + b.vy * hy) / Math.hypot(b.vx, b.vy)).toBeCloseTo(1, 9);
      prevSpeed = speed;
    }
    // it arrives where it was aimed, at the predicted time
    expect(Math.abs(frames * dt - T)).toBeLessThan(0.04);
    expect(Math.hypot(b.x - 0.52, b.y - 0.46)).toBeLessThan(0.012);
  });

  it('2. an aerial ball is a parabola under gravity + air drag: vz0 = 0.5 g T - z0 / T, and it lands on target', () => {
    const T = 0.9;
    const flat = solvePassLaunch({ fromX: 0.2, fromY: 0.3, fromZ: 0, toX: 0.6, toY: 0.6, duration: T, aerial: true });
    expect(flat.vz0).toBeCloseTo(0.5 * BALL_GRAVITY * T, 6);
    expect(flat.apexZ).toBeCloseTo((flat.vz0 * flat.vz0) / (2 * BALL_GRAVITY), 2);
    const raised = solvePassLaunch({ fromX: 0.2, fromY: 0.3, fromZ: 0.2, toX: 0.6, toY: 0.6, duration: T, aerial: true });
    expect(raised.vz0).toBeCloseTo(0.5 * BALL_GRAVITY * T - 0.2 / T, 6);
    // air drag: it has to be kicked faster than distance / time
    expect(Math.hypot(flat.vx0, flat.vy0)).toBeGreaterThan(0.5 / T);
    expect(AIR_DRAG).toBeGreaterThan(0);

    const sim = makeSim('v1235-cross');
    clearPitch(sim);
    freeBallAt(sim, 0.2, 0.3);
    launchBallFlight({
      state: sim,
      flightType: 'cross',
      fromX: 0.2,
      fromY: 0.3,
      toX: 0.6,
      toY: 0.6,
      targetTeamIsHome: null,
      targetIdx: null,
      passerIsHome: true,
      passerIdx: 6,
    });
    const b = sim.ball;
    const dur = b.flightDuration;
    // predictFlightPoint is the same physics the ball then follows
    const predicted = [0.25, 0.5, 0.75].map((u) => ({ u, p: predictFlightPoint(b, u) }));
    let maxZ = 0;
    let vzPrev = b.vz;
    let frames = 0;
    while (b.flightProgress < 1 && frames < 300) {
      stepBallPhysics(sim, 1 / 60);
      frames += 1;
      maxZ = Math.max(maxZ, b.z);
      if (b.flightProgress < 1 && b.z > 0.01) {
        // only gravity acts vertically
        expect(vzPrev - b.vz).toBeCloseTo(BALL_GRAVITY / 60, 4);
      }
      vzPrev = b.vz;
      for (const { u, p } of predicted) {
        if (Math.abs(b.flightProgress - u) < 0.5 / (dur * 60)) {
          expect(Math.hypot(b.x - p.x, b.y - p.y)).toBeLessThan(0.02);
          expect(Math.abs(b.z - p.z)).toBeLessThan(0.03);
        }
      }
    }
    expect(maxZ).toBeGreaterThan(0.1);
    expect(Math.hypot(b.x - 0.6, b.y - 0.6)).toBeLessThan(0.03);
    expect(BALL_RESTITUTION).toBe(0.5);
  });

  it('3. no rail, no magnet: the old easing / clamp / slide code is gone from the physics source', () => {
    for (const gone of [
      'easeFlightProgress',
      'DRIBBLE_SOFT_CLAMP',
      'DRIBBLE_HARD_GUARD',
      'DRIBBLE_REACH_LUNGE_SPEED',
      'CONTESTED_BALL_MAX_SPEED',
      'GROUND_PASS_EASE_K',
    ]) {
      expect(pitchSkillBallPhysicsSrc, gone).not.toContain(gone);
    }
    const carry = pitchSkillBallPhysicsSrc.slice(
      pitchSkillBallPhysicsSrc.indexOf('export function stepCarrierBallControl'),
      pitchSkillBallPhysicsSrc.indexOf('export function predictFlightPoint'),
    );
    expect(carry.length).toBeGreaterThan(500);
    expect(carry).not.toMatch(/owner\.(x|y)\s*[+-]?=/);
    expect(carry).toContain('DRIBBLE_CONTACT_REACH');
    expect(carry).toContain('DRIBBLE_LOOSE_RADIUS');
    // v12.39.0: a real foot's reach (0.018 -> 0.026) and a little more room before it is lost
    expect(DRIBBLE_CONTACT_REACH).toBe(0.026);
    expect(DRIBBLE_LOOSE_RADIUS).toBe(0.044);
    const duelAt = pitchSkillBallPhysicsSrc.indexOf('function stepContestedBallDuel(');
    expect(duelAt).toBeGreaterThan(0);
    const duel = pitchSkillBallPhysicsSrc.slice(duelAt, duelAt + 7000);
    expect(duel).not.toContain('Math.sin');
    expect(duel).toContain('stepFreeBallSubstep');
    expect(duel).toContain('CONTESTED_TOUCH_REACH');
    expect(CONTESTED_TOUCH_IMPULSE_MIN).toBe(0.05);
    expect(CONTESTED_TOUCH_IMPULSE_MAX).toBe(0.1);
  });

  // v12.44: real halves with the tactical grammar run ~4-5s alone, so a 5s default trips under a full parallel run
  it('4. dribbling: out of reach the ball is never pulled, and a ball that gets away is a loose ball', { timeout: 60000 }, () => {
    // a) unit: beyond the foot's reach nothing changes the ball but the grass
    const sim = makeSim('v1235-no-pull');
    clearPitch(sim);
    const owner = sim.homeAgents[9];
    owner.x = 0.5;
    owner.y = 0.5;
    owner.vx = 0.1;
    owner.vy = 0;
    owner.carrierPhase = 'carry_space';
    const b = sim.ball;
    b.ownerTeamIsHome = true;
    b.ownerIdx = 9;
    b.flightType = 'carry';
    b.flightProgress = 1;
    b.x = 0.5 + 0.03;
    b.y = 0.5;
    b.z = 0;
    b.vx = 0.2;
    b.vy = 0;
    b.vz = 0;
    b.touchTimer = 1;
    b.ownedTime = 1;
    const dt = 1 / 60;
    stepCarrierBallControl(sim, b, owner, dt);
    expect(b.vx).toBeCloseTo(0.2 * Math.exp(-GRASS_DRAG * dt), 9);
    expect(b.vy).toBe(0);
    expect(owner.x).toBe(0.5);
    // ...and once it is farther than the loose radius he has lost it
    for (let i = 0; i < 40 && b.ownerIdx !== null; i += 1) stepCarrierBallControl(sim, b, owner, dt);
    expect(b.ownerIdx).toBeNull();
    expect(b.flightType).toBe('loose');
    expect(sim.stats.looseFromCarry).toBe(1);
    expect(Math.hypot(b.x - owner.x, b.y - owner.y)).toBeGreaterThan(DRIBBLE_LOOSE_RADIUS);
    expect(b.lastTouchTeamIsHome).toBe(true);
    expect(b.lastTouchIdx).toBe(9);

    // b) full halves: zero pulls on a ball out of reach, zero 1-frame jumps over 0.025
    let pulls = 0;
    let jumps = 0;
    let carryFrames = 0;
    let looseFromCarry = 0;
    for (const seed of ['v1235-carry-a', 'v1235-carry-b', 'v1235-carry-c']) {
      const s = makeSim(seed);
      let px = s.ball.x;
      let py = s.ball.y;
      let pvx = s.ball.vx;
      let pvy = s.ball.vy;
      let pOwner: number | null = s.ball.ownerIdx;
      let pOwnerHome: boolean | null = s.ball.ownerTeamIsHome;
      let pGap = 0;
      let pTouch = s.ball.touchTimer;
      runHalf(s, (st) => {
        const ball = st.ball;
        const live = !st.director && !st.restart && !st.activeSkillMove && !st.activeDuel && st.whistlePauseTimer <= 0;
        if (live && Math.hypot(ball.x - px, ball.y - py) > 0.025) jumps += 1;
        const sameOwner =
          ball.ownerIdx !== null && ball.ownerIdx === pOwner && ball.ownerTeamIsHome === pOwnerHome;
        if (live && sameOwner) {
          const o = (ball.ownerTeamIsHome ? st.homeAgents : st.awayAgents)[ball.ownerIdx as number];
          const gap = Math.hypot(ball.x - o.x, ball.y - o.y);
          carryFrames += 1;
          const untouched = ball.touchTimer > pTouch;
          if (untouched && pGap > DRIBBLE_CONTACT_REACH + 0.004 && gap > DRIBBLE_CONTACT_REACH + 0.004) {
            const before = Math.hypot(pvx, pvy);
            const after = Math.hypot(ball.vx, ball.vy);
            const sameWay = before < 1e-6 || after < 1e-6 || (ball.vx * pvx + ball.vy * pvy) / (before * after) > 0.9999;
            if (after > before + 1e-9 || !sameWay) pulls += 1;
          }
          pGap = gap;
        } else {
          pGap = 0;
        }
        px = ball.x;
        py = ball.y;
        pvx = ball.vx;
        pvy = ball.vy;
        pOwner = ball.ownerIdx;
        pOwnerHome = ball.ownerTeamIsHome;
        pTouch = ball.touchTimer;
      });
      looseFromCarry += s.stats.looseFromCarry;
      expect(s.stats.ghostKicks).toBe(0);
    }
    expect(carryFrames).toBeGreaterThan(3000);
    expect(pulls).toBe(0);
    expect(jumps).toBe(0);
    // carriers keep the ball in their stride nearly all the time
    expect(looseFromCarry).toBeLessThanOrEqual(15);
  });

  it('5. woodwork: the ball rebounds off a post with vx = -vx * 0.65, an impact ring, and the last touch untouched', () => {
    expect(GOAL_FRAME_RESTITUTION).toBe(0.65);
    expect(GOAL_POST_Y_MIN).toBeCloseTo(0.405, 9);
    expect(GOAL_POST_Y_MAX).toBeCloseTo(0.595, 9);
    for (const postY of [GOAL_POST_Y_MIN, GOAL_POST_Y_MAX]) {
      const sim = makeSim(`v1235-post-${postY}`);
      clearPitch(sim);
      const b = sim.ball;
      freeBallAt(sim, 0.9995, postY, 0.1); // v12.52 the frame stands on the drawn goal line
      b.prevX = 0.985;
      b.prevY = postY;
      b.vx = 0.6;
      b.vy = 0.01;
      b.flightType = 'shot';
      b.flightProgress = 0.9;
      recordBallTouch(b, true, 9);
      sim.impactRing = null;
      expect(resolveGoalFrameCollision(sim)).toBe(true);
      expect(b.vx).toBeCloseTo(-0.6 * GOAL_FRAME_RESTITUTION, 6);
      expect(b.x).toBeLessThanOrEqual(GOAL_LINE_MAX_X);
      expect(sim.impactRing).not.toBeNull();
      expect(sim.stats.woodworkRebounds).toBe(1);
      expect(b.lastTouchTeamIsHome).toBe(true);
      expect(b.lastTouchIdx).toBe(9);
    }
    // wide of the post: no collision, the ball simply goes out
    const wide = makeSim('v1235-wide');
    clearPitch(wide);
    freeBallAt(wide, 0.9995, 0.3, 0.05);
    wide.ball.prevX = 0.985;
    wide.ball.prevY = 0.3;
    wide.ball.vx = 0.6;
    expect(resolveGoalFrameCollision(wide)).toBe(false);
    expect(wide.ball.vx).toBe(0.6);
    // open play can never score: a ball inside the frame comes back off the goal line
    const inside = makeSim('v1235-inside');
    clearPitch(inside);
    freeBallAt(inside, 0.9995, 0.5, 0.1);
    inside.ball.prevX = 0.985;
    inside.ball.prevY = 0.5;
    inside.ball.vx = 0.6;
    inside.ball.flightType = 'shot';
    inside.ball.flightProgress = 0.9;
    expect(resolveGoalFrameCollision(inside)).toBe(true);
    expect(inside.ball.vx).toBeLessThan(0);
    expect(inside.homeGoalsLive + inside.awayGoalsLive).toBe(0);
  });

  it('6. a pass cannot fly through an opponent standing on its line; the passer himself is not hit by his own kick', () => {
    expect(PASS_SELF_CONTACT_GRACE_SEC).toBe(0.14);
    expect(BODY_BLOCK_RADIUS).toBeGreaterThan(0);
    const sim = makeSim('v1235-body-contact');
    clearPitch(sim);
    const passer = sim.homeAgents[6];
    passer.x = 0.3;
    passer.y = 0.5;
    const blocker = sim.awayAgents[5];
    blocker.x = 0.42;
    blocker.y = 0.5;
    freeBallAt(sim, 0.3, 0.5);
    launchBallFlight({
      state: sim,
      flightType: 'ground_pass',
      fromX: 0.3,
      fromY: 0.5,
      toX: 0.6,
      toY: 0.5,
      targetTeamIsHome: null,
      targetIdx: null,
      passerIsHome: true,
      passerIdx: 6,
    });
    const b = sim.ball;
    let frames = 0;
    let maxX = 0;
    while (b.flightType === 'ground_pass' && b.flightProgress < 1 && frames < 200) {
      stepBallPhysics(sim, 1 / 60);
      frames += 1;
      if (b.flightType === 'ground_pass' && b.flightProgress < 1) maxX = Math.max(maxX, b.x);
    }
    // the flight ended on his body, well before the target
    expect(maxX).toBeLessThan(blocker.x + 0.02);
    expect(b.lastTouchTeamIsHome).toBe(false);
    expect(b.lastTouchIdx).toBe(5);
  });
});

// ============================================================================
// 2. Emergent 22-player behaviour
// ============================================================================

describe('v12.35.0 shoot / carry / take-on / pass compete fairly', () => {
  it('7. tendencies follow role, playstyle and focal point (not one fixed order)', () => {
    const base = makeSim('v1235-tendency').homeAgents[9].profile;
    const mk = (over: Partial<PlayerAgentState['profile']>) => ({
      ...base,
      attrs: { ...base.attrs, sho: 82, dri: 82, pas: 80 },
      playstyles: [],
      assignedRole: null,
      isFocalPoint: false,
      shootBias: 0.2,
      dribbleBias: 0.2,
      carrierHoldMult: 1,
      subPosition: 'CM' as const,
      ...over,
    });
    const striker = mk({ assignedRole: 'line_breaker_st', playstyles: ['poacher'], subPosition: 'ST', shootBias: 0.5 });
    const regista = mk({ assignedRole: 'regista', subPosition: 'CDM' });
    const wingBack = mk({ assignedRole: 'overlapping_wb', playstyles: ['attacking_wingback'], subPosition: 'RB' });
    const insideFwd = mk({ assignedRole: 'inside_forward', playstyles: ['inverted_winger'], subPosition: 'LW', dribbleBias: 0.6 });
    const targetMan = mk({ assignedRole: 'target_man', subPosition: 'ST' });
    const neutral = mk({});

    // shooting: finisher >> neutral >> deep playmaker
    expect(resolveCarrierShootTendency(striker)).toBeGreaterThan(resolveCarrierShootTendency(neutral) + 0.5);
    expect(resolveCarrierShootTendency(neutral)).toBeGreaterThan(resolveCarrierShootTendency(regista) + 0.3);
    // shootBias itself moves the number
    expect(resolveCarrierShootTendency(mk({ shootBias: 0.8 }))).toBeGreaterThan(
      resolveCarrierShootTendency(mk({ shootBias: 0.1 })) + 0.4,
    );
    // focal point told to finish
    expect(resolveCarrierShootTendency(mk({ isFocalPoint: true, focalMode: 'finish' }))).toBeGreaterThan(
      resolveCarrierShootTendency(neutral),
    );
    // carrying: wing-back / winger drive forward, the holder and the target man do not
    expect(resolveCarrierCarryTendency(wingBack)).toBeGreaterThan(resolveCarrierCarryTendency(neutral) + 0.5);
    expect(resolveCarrierCarryTendency(regista)).toBeLessThan(resolveCarrierCarryTendency(neutral));
    expect(resolveCarrierCarryTendency(targetMan)).toBeLessThan(resolveCarrierCarryTendency(neutral));
    // 1v1: the inside forward goes at his man, the target man and the regista do not
    expect(resolveCarrierTakeOnTendency(insideFwd)).toBeGreaterThan(resolveCarrierTakeOnTendency(neutral) + 0.5);
    expect(resolveCarrierTakeOnTendency(targetMan)).toBeLessThan(resolveCarrierTakeOnTendency(neutral));
    expect(resolveCarrierTakeOnTendency(mk({ isFocalPoint: true, focalMode: 'iso_crack' }))).toBeGreaterThan(
      resolveCarrierTakeOnTendency(neutral) + 0.3,
    );
    // passing: the regista under a patient, possession doctrine passes most
    const patient = { buildUpPatience: 0.8, attackUrgency: 0.1, tactic: 'possession' as const };
    const direct = { buildUpPatience: 0.3, attackUrgency: 0.6, tactic: 'counter' as const };
    expect(resolveCarrierPassTendency(regista, patient)).toBeGreaterThan(resolveCarrierPassTendency(insideFwd, patient) + 0.2);
    expect(resolveCarrierPassTendency(neutral, patient)).toBeGreaterThan(resolveCarrierPassTendency(neutral, direct) + 0.1);

    // a body on the line of the shot closes the sight of goal
    const shooter = { x: 0.75, y: 0.5 };
    const open = makeSim('v1235-sight').awayAgents;
    open.forEach((d) => {
      d.x = 0.2;
      d.y = 0.1;
    });
    expect(evaluateShotSight(shooter, 0.985, open)).toBe(1);
    open[4].x = 0.8;
    open[4].y = 0.5;
    expect(evaluateShotSight(shooter, 0.985, open)).toBe(0);
  });

  it('8. the arbiter runs before every pass pattern, and the rules of runs / through balls / receivers hold', () => {
    const src = pitchTacticalAiEngineSrc;
    const arbiterAt = src.indexOf("{ id: 'uni_shoot', rawScore: shootScore }");
    expect(arbiterAt).toBeGreaterThan(0);
    // return pass (1c), la pausa (1d) and the one-two / third-man starters all come AFTER it
    expect(src.indexOf('// 1c) Authentic A -> B -> A return-pass')).toBeGreaterThan(arbiterAt);
    expect(src.indexOf('state.laPausaActive = true')).toBeGreaterThan(arbiterAt);
    expect(src.indexOf('// 2) Try 2-on-1 One-Two Wall Pass')).toBeGreaterThan(arbiterAt);
    for (const id of ['uni_shoot', 'uni_carry', 'uni_take_on', 'uni_pass']) expect(src).toContain(`'${id}'`);
    // the old pass-first shortcuts are gone
    expect(src).not.toContain('Open-play speculative shot from edge / box');
    expect(src).not.toContain("'라 파우사', carrier.x");
    expect(src).not.toContain("'2대1 연계'");

    expect(PROGRESSIVE_CARRY_MIN_DIST).toBe(0.18);
    expect(PROGRESSIVE_CARRY_MAX_DIST).toBe(0.28);
    expect(PROGRESSIVE_CARRY_MIN_SPACE).toBe(0.55);
    expect(PROGRESSIVE_CARRY_MIN_DELAY).toBe(0.95);
    expect(PROGRESSIVE_CARRY_MAX_DELAY).toBe(1.45);
    expect(THROUGH_BALL_MIN_RUN_SPEED).toBe(0.05);
    expect(THROUGH_BALL_MIN_LANE_SAFETY).toBe(0.48);
    expect(PASS_RECEIVER_MAX_PURSUIT_BOOST).toBeLessThanOrEqual(1.06);
    expect(src).toContain('clamp(neededRatio, 1.02, PASS_RECEIVER_MAX_PURSUIT_BOOST)');
    expect(src).toContain('mate.vx * dir > THROUGH_BALL_MIN_RUN_SPEED');
    expect(src).toContain('lane >= THROUGH_BALL_MIN_LANE_SAFETY');
    expect(OFF_BALL_INTENT_IDS).toContain('run_in_behind');
    expect(OFF_BALL_INTENT_IDS).toContain('overlap_run');
    expect(OFF_BALL_INTENT_IDS).toContain('underlap_run');
  });

  it('9. real halves: carries, take-ons and shots all happen, runs come first, and nobody but the match record scores', { timeout: 180_000 }, () => {
    let passes = 0;
    let completed = 0;
    let dribbles = 0;
    let progressive = 0;
    let takeOns = 0;
    let openShots = 0;
    let throughAttempted = 0;
    let throughLive = 0;
    let runTicks = 0;
    const carriersBySlot = Array.from({ length: 11 }, () => 0);
    // v12.42.1 ten halves: open-play box shots are rare (about one a half), six was too few to count them
    // v12.59 thirty halves: a through ball is under one a half, so ten halves read anything from 3 to 7 on
    // the same rate (v12.58 and v12.59 both read 27 over these thirty)
    const seeds = 'abcdefghijklmnopqrstuvwxyz0123'.split('').map((c) => `v1235-half-${c}`);
    for (const seed of seeds) {
      const sim = makeSim(seed);
      let maxBoost = 0;
      runHalf(sim, (st) => {
        const b = st.ball;
        if (b.ownerIdx === null && b.passTargetIdx !== null && b.passTargetTeamIsHome !== null && !st.director && !st.restart) {
          const r = (b.passTargetTeamIsHome ? st.homeAgents : st.awayAgents)[b.passTargetIdx];
          // v12.50 speeds are real metres in every direction (x-equivalent: m/s / 105)
          const rr = Math.hypot(r.vx, (r.vy * 68) / 105) / Math.max(0.01, r.profile.baseMaxSpeed);
          maxBoost = Math.max(maxBoost, rr);
        }
      });
      const s = sim.stats;
      passes += s.passesAttempted;
      completed += s.passesCompleted;
      dribbles += s.dribbles;
      progressive += s.progressiveCarries;
      takeOns += sum(s.takeOnsBySlotHome) + sum(s.takeOnsBySlotAway);
      openShots += s.openPlayBoxShots;
      throughAttempted += s.throughBallsAttempted;
      throughLive += s.throughBallsToLiveRuns;
      runTicks += s.offBallIntentTicksById.run_in_behind;
      for (let i = 0; i < 11; i += 1) {
        carriersBySlot[i] += s.progressiveCarriesBySlotHome[i] + s.progressiveCarriesBySlotAway[i];
      }
      // a receiver chases a pass at his own pace: full sprint (x1.10) * pursuit boost (<= 1.06) * fresh legs.
      // The old x1.22 burst would read ~1.40 here.
      expect(maxBoost, seed).toBeLessThanOrEqual(1.25);
      // open play never changes the score
      expect(sim.homeGoalsLive + sim.awayGoalsLive, seed).toBe(0);
      expect(s.ghostKicks, seed).toBe(0);
      // the shot counters still end exactly on the match-engine totals
      expect(sim.liveMetrics.homeShots).toBe(11);
      expect(sim.liveMetrics.awayShots).toBe(10);
    }
    // passing is no longer the only idea: roughly one action in three is a carry or a take-on
    expect(dribbles).toBeGreaterThanOrEqual(passes * 0.25);
    expect(progressive).toBeGreaterThanOrEqual(18);
    // v12.51 take-ons are rare (thirty halves: v12.50 27, v12.51 18 - within noise - while carries rose 10.0 -> 12.0
    // a half); the first ten halves read 3
    // v12.59 thirty halves read 20 (v12.58: 23)
    expect(takeOns).toBeGreaterThanOrEqual(9);
    expect(openShots).toBeGreaterThanOrEqual(6);
    // passing still works
    expect(completed / passes).toBeGreaterThan(0.7);
    // forwards make runs in behind, and through balls go to men who are already running
    expect(runTicks).toBeGreaterThan(180);
    // v12.50 real ball pace leaves fewer passes per half (~36), so fewer through balls (10 here; v12.49 11+)
    // v12.53 thirty halves read 24 (v12.52: 22), about 8 in ten - these ten read 7
    // v12.56 thirty halves read 26 (v12.55: 20), but these ten seeds now read 4
    expect(throughAttempted).toBeGreaterThanOrEqual(12);
    expect(throughLive / throughAttempted).toBeGreaterThanOrEqual(0.85);
    // long carries come from the players who should make them (not from the keeper)
    expect(carriersBySlot[0]).toBe(0);
    expect(carriersBySlot.filter((n) => n > 0).length).toBeGreaterThanOrEqual(3);
  });

  it('10. an open-play shot is aimed at a real corner of the goal, never at a defender or the keeper', () => {
    expect(OPEN_PLAY_SHOT_AIM_DEPTH).toBe(0.995);
    expect(OPEN_PLAY_SHOT_CORNER_MIN_Y).toBe(0.415);
    expect(OPEN_PLAY_SHOT_CORNER_MAX_Y).toBe(0.585);
    let onTarget = 0;
    let offTarget = 0;
    for (let n = 0; n < 40; n += 1) {
      const sim = makeSim(`v1235-shot-${n}`);
      clearPitch(sim);
      const shooter = sim.homeAgents[9];
      shooter.x = 0.8;
      shooter.y = 0.38 + (n % 5) * 0.06;
      const gk = sim.awayAgents[0];
      gk.x = 0.975;
      gk.y = 0.5;
      const b = sim.ball;
      b.ownerTeamIsHome = true;
      b.ownerIdx = 9;
      b.x = shooter.x + 0.01;
      b.y = shooter.y;
      b.z = 0;
      let recorded = 0;
      launchOpenPlayShotOnGoal(
        sim,
        shooter,
        true,
        'power_drive',
        (_s, _h, opts) => {
          recorded += 1;
          // the result is not known at the kick: no save and no goal is pre-written
          expect(opts.isGoal).toBe(false);
          expect(opts.isSave).toBe(false);
        },
        0.05,
      );
      expect(recorded).toBe(1);
      expect(b.flightType).toBe('shot');
      expect(b.destX).toBeCloseTo(0.995, 6);
      expect(b.passTargetIdx).toBeNull();
      expect(b.passTargetTeamIsHome).toBeNull();
      expect(sim.openPlayShot).not.toBeNull();
      expect(sim.openPlayShot?.resolved).toBe(false);
      // never aimed at the keeper's body
      expect(Math.abs(b.destY - gk.y)).toBeGreaterThan(0.04);
      if (sim.openPlayShot?.onTargetAim) {
        onTarget += 1;
        expect(b.destY).toBeGreaterThanOrEqual(OPEN_PLAY_SHOT_CORNER_MIN_Y - 1e-9);
        expect(b.destY).toBeLessThanOrEqual(OPEN_PLAY_SHOT_CORNER_MAX_Y + 1e-9);
      } else {
        offTarget += 1;
        expect(b.destY < GOAL_POST_Y_MIN + 0.01 || b.destY > GOAL_POST_Y_MAX - 0.01).toBe(true);
      }
    }
    expect(onTarget).toBeGreaterThan(5);
    expect(offTarget).toBeGreaterThan(5);

    // the keeper reacts with REF and dives with DIV
    const sim = makeSim('v1235-keeper');
    const gk = sim.awayAgents[0];
    const sharp = { ...gk, profile: { ...gk.profile, attrs: { ...gk.profile.attrs, gk: { ...gk.profile.attrs.gk!, ref: 92, div: 92 } } } };
    const slow = { ...gk, profile: { ...gk.profile, attrs: { ...gk.profile.attrs, gk: { ...gk.profile.attrs.gk!, ref: 62, div: 62 } } } };
    expect(resolveKeeperDiveProfile(sharp).reactionSec).toBeLessThan(resolveKeeperDiveProfile(slow).reactionSec);
    expect(resolveKeeperDiveProfile(sharp).diveSpeed).toBeGreaterThan(resolveKeeperDiveProfile(slow).diveSpeed);
  });
});

// ============================================================================
// 3. Set-piece ownership
// ============================================================================

describe('v12.35.0 whose ball is it', () => {
  it('11. goal line: attacker last touch -> goal kick for the defenders, defender / keeper last touch -> corner for the attackers', () => {
    // home defends x = 0, away defends x = 1
    for (const y of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      for (const z of [0, 0.2, 0.6]) {
        // right end (away goal)
        const homeTouch = resolveOutOfPlayRestartDecision({ x: 1.004, y, z, lastTouchTeamIsHome: true, possessionIsHome: true })!;
        expect(homeTouch.kind).toBe('goal_kick');
        expect(homeTouch.teamIsHome).toBe(false);
        expect(homeTouch.spotX).toBeGreaterThan(0.9);
        const awayTouch = resolveOutOfPlayRestartDecision({ x: 1.004, y, z, lastTouchTeamIsHome: false, possessionIsHome: true })!;
        expect(awayTouch.kind).toBe('corner_kick');
        expect(awayTouch.teamIsHome).toBe(true);
        expect(awayTouch.spotX).toBeGreaterThan(0.95);
        // v12.38.0: corner ball on the arc (y 0.008 / 0.992)
        expect(awayTouch.spotY).toBeCloseTo(y < 0.5 ? 0.008 : 0.992, 9);
        // left end (home goal)
        const awayShot = resolveOutOfPlayRestartDecision({ x: -0.004, y, z, lastTouchTeamIsHome: false, possessionIsHome: false })!;
        expect(awayShot.kind).toBe('goal_kick');
        expect(awayShot.teamIsHome).toBe(true);
        expect(awayShot.spotX).toBeLessThan(0.1);
        const homeBlock = resolveOutOfPlayRestartDecision({ x: -0.004, y, z, lastTouchTeamIsHome: true, possessionIsHome: false })!;
        expect(homeBlock.kind).toBe('corner_kick');
        expect(homeBlock.teamIsHome).toBe(false);
        expect(homeBlock.spotX).toBeLessThan(0.05);
      }
    }
    // the possession flag never overrides a recorded touch
    expect(
      resolveOutOfPlayRestartDecision({ x: 1.004, y: 0.3, lastTouchTeamIsHome: true, possessionIsHome: false })!.kind,
    ).toBe('goal_kick');
    // with no touch on record the side in possession is taken as the last to play it
    const unknown = resolveOutOfPlayRestartDecision({ x: 1.004, y: 0.3, lastTouchTeamIsHome: null, possessionIsHome: true })!;
    expect(unknown.kind).toBe('goal_kick');
    expect(unknown.teamIsHome).toBe(false);
    // in play -> no decision
    expect(resolveOutOfPlayRestartDecision({ x: 0.5, y: 0.5, lastTouchTeamIsHome: true, possessionIsHome: true })).toBeNull();
    expect(resolveOutOfPlayRestartDecision({ x: 0.99, y: 0.99, lastTouchTeamIsHome: true, possessionIsHome: true })).toBeNull();
  });

  it('12. touch line: always a throw-in for the side that did NOT touch it last, at the exit point', () => {
    for (const x of [0.1, 0.35, 0.5, 0.8]) {
      for (const top of [true, false]) {
        const y = top ? -0.004 : 1.004; // v12.52 Law 9: the whole ball over the line
        for (const lastHome of [true, false]) {
          const d = resolveOutOfPlayRestartDecision({ x, y, lastTouchTeamIsHome: lastHome, possessionIsHome: lastHome })!;
          expect(d.kind).toBe('throw_in');
          expect(d.teamIsHome).toBe(!lastHome);
          expect(d.spotX).toBeCloseTo(x, 9);
          expect(d.spotY).toBeCloseTo(top ? 0.012 : 0.988, 9);
        }
      }
    }
    // a corner-flag exit is a goal-line decision (never a throw-in)
    expect(resolveOutOfPlayRestartDecision({ x: 1.003, y: 1.003, lastTouchTeamIsHome: true, possessionIsHome: true })!.kind).toBe('goal_kick');
  });

  it('13. the goal mouth is only "under the bar": over the bar is a plain goal-line exit, and (v12.52) a ball wholly over is out even if it comes back', () => {
    expect(GOAL_MOUTH_MAX_Z).toBe(0.38);
    expect(classifyBallOutOfPlay(1.004, 0.5, 0.1)).toBe('goal_mouth');
    expect(classifyBallOutOfPlay(1.004, 0.5, 0.39)).toBe('goal_line');
    expect(classifyBallOutOfPlay(1.004, 0.5)).toBe('goal_mouth');
    expect(classifyBallOutOfPlay(1.004, 0.3, 0.1)).toBe('goal_line');
    // over the bar off the striker -> goal kick, tipped over by the keeper -> corner
    expect(resolveOutOfPlayRestartDecision({ x: 1.004, y: 0.5, z: 0.5, lastTouchTeamIsHome: true, possessionIsHome: true })!.kind).toBe('goal_kick');
    expect(resolveOutOfPlayRestartDecision({ x: 1.004, y: 0.5, z: 0.5, lastTouchTeamIsHome: false, possessionIsHome: true })!.kind).toBe('corner_kick');

    expect(isBallLeavingPlay({ x: 0.5, y: 1.004, vx: 0, vy: 0.2 })).toBe(true);
    expect(isBallLeavingPlay({ x: 0.5, y: 1.004, vx: 0, vy: 0 })).toBe(true);
    // v12.52 Law 9: once wholly over it is out, even curling / bouncing back in
    expect(isBallLeavingPlay({ x: 0.5, y: 1.004, vx: 0, vy: -0.3 })).toBe(true);
    expect(isBallLeavingPlay({ x: 0.5, y: -0.004, vx: 0, vy: 0.3 })).toBe(true);
    expect(isBallLeavingPlay({ x: 1.004, y: 0.3, vx: -0.3, vy: 0 })).toBe(true);
    // on the line (any part of the ball on it) is still in play
    expect(isBallLeavingPlay({ x: 0.5, y: 0.996, vx: 0, vy: 0.2 })).toBe(false);
    expect(isBallLeavingPlay({ x: 1.0, y: 0.3, vx: 0.2, vy: 0 })).toBe(false);
    expect(isBallLeavingPlay({ x: 0.5, y: 0.5, vx: 0, vy: 0 })).toBe(false);
    // the engine routes every exit through the one decision function
    expect(pitchRestartEngineSrc).toContain('resolveOutOfPlayRestartDecision({');
    expect(pitchRestartEngineSrc).not.toContain("midFlight && zone === 'sideline'");
  });

  it('14. the touch ledger: one helper, updated on reception, on a restart, and never by the woodwork', () => {
    const sim = makeSim('v1235-ledger');
    recordBallTouch(sim.ball, false, 7);
    expect(sim.ball.lastTouchTeamIsHome).toBe(false);
    expect(sim.ball.lastTouchIdx).toBe(7);
    // nobody writes the two ledger fields by hand any more
    for (const src of [pitchSimEngineSrc, pitchTacticalAiEngineSrc, pitchRestartEngineSrc]) {
      expect(src).not.toMatch(/lastTouchTeamIsHome\s*=[^=]/);
      expect(src).not.toMatch(/lastTouchIdx\s*=[^=]/);
    }
    expect(pitchSkillBallPhysicsSrc.match(/lastTouchTeamIsHome\s*=[^=]/g)?.length).toBe(1);

    // a reset to an owner / to a restart taker moves the ledger with it
    resetBallToSpot(sim, 0.5, 0.5, true, 6);
    expect(sim.ball.lastTouchTeamIsHome).toBe(true);
    expect(sim.ball.lastTouchIdx).toBe(6);
    resetBallToSpot(sim, 0.5, 0.012, null, null, { isHome: false, idx: 3 });
    expect(sim.ball.lastTouchTeamIsHome).toBe(false);
    expect(sim.ball.lastTouchIdx).toBe(3);

    // a completed pass: the receiver is the last touch (the passer no longer is)
    const pass = makeSim('v1235-reception');
    clearPitch(pass);
    const receiver = pass.homeAgents[9];
    receiver.x = 0.6;
    receiver.y = 0.5;
    pass.homeAgents[6].x = 0.4;
    pass.homeAgents[6].y = 0.5;
    freeBallAt(pass, 0.4, 0.5);
    launchBallFlight({
      state: pass,
      flightType: 'ground_pass',
      fromX: 0.4,
      fromY: 0.5,
      toX: 0.6,
      toY: 0.5,
      targetTeamIsHome: true,
      targetIdx: 9,
      passerIsHome: true,
      passerIdx: 6,
    });
    expect(pass.ball.lastTouchIdx).toBe(6);
    for (let i = 0; i < 240 && pass.ball.ownerIdx === null; i += 1) stepBallPhysics(pass, 1 / 60);
    expect(pass.ball.ownerIdx).toBe(9);
    expect(pass.ball.lastTouchTeamIsHome).toBe(true);
    expect(pass.ball.lastTouchIdx).toBe(9);

    // so: he then lets it run over his own byline -> corner to the other side, not a goal kick
    freeBallAt(pass, -0.004, 0.3); // v12.52 the whole ball over the byline
    pass.restart = null;
    expect(tryBeginOpenPlayRestart(pass, false)).toBe(true);
    expect(pass.restart!.kind).toBe('corner_kick');
    expect(pass.restart!.teamIsHome).toBe(false);
    expect(pass.broadcastBanner?.kind).toBe('corner_kick');
    expect(pass.broadcastBanner?.teamIsHome).toBe(false);
  });

  it('15. a highlight dragged wide ends in a goal kick for the defending side; real halves restart for the right side', () => {
    const sim = makeSim('v1235-near-miss', [cueEvent(14, 'chance', 'home-club', 'through_ball_1v1', 'near_miss')]);
    let sawReveal = false;
    let goalKick: { teamIsHome: boolean } | null = null;
    let wrongRestart = 0;
    runHalf(sim, (st) => {
      if (st.director?.stage === 'reveal' && st.director.outcome === 'near_miss') sawReveal = true;
      if (sawReveal && !goalKick && st.restart) {
        if (st.restart.kind === 'goal_kick') goalKick = { teamIsHome: st.restart.teamIsHome };
        else if (!st.director) wrongRestart += 1;
      }
    });
    expect(sawReveal).toBe(true);
    expect(goalKick).not.toBeNull();
    expect(goalKick!.teamIsHome).toBe(false);
    expect(wrongRestart).toBe(0);

    // real exits through the full engine: the ball is knocked over a line with a known last touch
    const exits = [
      { name: 'touch line, home last', x: 0.5, y: 0.97, vx: 0, vy: 0.5, touchHome: true, kind: 'throw_in', team: false },
      { name: 'touch line, away last', x: 0.4, y: 0.03, vx: 0, vy: -0.5, touchHome: false, kind: 'throw_in', team: true },
      { name: 'away byline, attacker last', x: 0.97, y: 0.2, vx: 0.5, vy: 0, touchHome: true, kind: 'goal_kick', team: false },
      { name: 'away byline, defender last', x: 0.97, y: 0.8, vx: 0.5, vy: 0, touchHome: false, kind: 'corner_kick', team: true },
      { name: 'home byline, attacker last', x: 0.03, y: 0.25, vx: -0.5, vy: 0, touchHome: false, kind: 'goal_kick', team: true },
      { name: 'home byline, defender last', x: 0.03, y: 0.75, vx: -0.5, vy: 0, touchHome: true, kind: 'corner_kick', team: false },
    ] as const;
    for (const exit of exits) {
      const s = makeSim(`v1235-exit-${exit.name}`);
      for (let i = 0; i < 120; i += 1) stepPitchSim(s, 1 / 60);
      expect(s.director, exit.name).toBeNull();
      s.restart = null;
      s.activeDuel = null;
      s.activeSkillMove = null;
      // nobody is standing on the last metre of its path
      for (const a of [...s.homeAgents, ...s.awayAgents]) {
        if (Math.hypot(a.x - exit.x, a.y - exit.y) < 0.1) {
          a.x = 0.5;
          a.y = 0.5;
        }
      }
      freeBallAt(s, exit.x, exit.y);
      s.ball.flightType = 'loose';
      s.ball.flightProgress = 1;
      s.ball.passTargetIdx = null;
      s.ball.passTargetTeamIsHome = null;
      s.ball.receptionWindow = 0;
      s.ball.vx = exit.vx;
      s.ball.vy = exit.vy;
      recordBallTouch(s.ball, exit.touchHome, 5);
      let ticks = 0;
      while (!restartOf(s) && ticks < 40) {
        stepPitchSim(s, 1 / 60);
        ticks += 1;
      }
      expect(restartOf(s)?.kind, exit.name).toBe(exit.kind);
      expect(restartOf(s)?.teamIsHome, exit.name).toBe(exit.team);
      expect(s.broadcastBanner?.kind, exit.name).toBe(exit.kind);
      expect(s.broadcastBanner?.teamIsHome, exit.name).toBe(exit.team);
      // the restart is taken by that side, and its own release is not whistled as "out" again
      let released = false;
      let secondRestart = false;
      for (let i = 0; i < 900 && !released; i += 1) {
        stepPitchSim(s, 1 / 60);
        if (!restartOf(s)) released = true;
      }
      expect(released, exit.name).toBe(true);
      expect(s.ball.lastTouchTeamIsHome, exit.name).toBe(exit.team);
      for (let i = 0; i < 12; i += 1) {
        stepPitchSim(s, 1 / 60);
        if (restartOf(s)) secondRestart = true;
      }
      expect(secondRestart, exit.name).toBe(false);
    }
  });
});

// ============================================================================
// 4. Broadcast ribbon, whistle, cards, celebration, copy
// ============================================================================

describe('v12.35.0 broadcast rhythm', () => {
  it('16. one ribbon per event (1.1-1.6s), a whistle beat of 0.35-0.55s for fouls / cards / set pieces and 0.20s for light restarts', () => {
    for (const [kind, sec] of Object.entries(BROADCAST_BANNER_SECONDS)) {
      expect(sec, kind).toBeGreaterThanOrEqual(1.1);
      expect(sec, kind).toBeLessThanOrEqual(1.6);
    }
    expect(WHISTLE_BEAT_LIGHT_SEC).toBe(0.2);
    expect(WHISTLE_BEAT_MIN_SEC).toBe(0.35);
    expect(WHISTLE_BEAT_MAX_SEC).toBe(0.55);
    expect(WHISTLE_BEAT_SECONDS.throw_in).toBe(0.2);
    expect(WHISTLE_BEAT_SECONDS.goal_kick).toBe(0.2);
    for (const kind of ['corner_kick', 'free_kick', 'penalty_kick', 'foul', 'yellow_card', 'red_card'] as const) {
      expect(WHISTLE_BEAT_SECONDS[kind], kind).toBeGreaterThanOrEqual(0.35);
      expect(WHISTLE_BEAT_SECONDS[kind], kind).toBeLessThanOrEqual(0.55);
    }

    const sim = makeSim('v1235-ribbon');
    for (let i = 0; i < 90; i += 1) stepPitchSim(sim, 1 / 60);
    showBroadcastBanner(sim, 'corner_kick', true);
    expect(sim.broadcastBanner).toMatchObject({ kind: 'corner_kick', title: '코너킥', teamIsHome: true });
    expect(sim.broadcastBanner!.ttl).toBe(sim.broadcastBanner!.maxTtl);
    expect(sim.whistlePauseTimer).toBeCloseTo(0.4, 9);
    expect(sim.stats.broadcastBanners).toBe(1);
    expect(sim.stats.whistleBeats).toBe(1);
    // during the beat the clock and the ball stand still, players ease to a stop
    const minute = sim.matchMinuteFloat;
    const bx = sim.ball.x;
    const by = sim.ball.y;
    let beatFrames = 0;
    while (sim.whistlePauseTimer > 0 && beatFrames < 120) {
      stepPitchSim(sim, 1 / 60);
      beatFrames += 1;
      expect(sim.matchMinuteFloat).toBe(minute);
      expect(sim.ball.x).toBe(bx);
      expect(sim.ball.y).toBe(by);
    }
    expect(beatFrames).toBeGreaterThanOrEqual(23);
    expect(beatFrames).toBeLessThanOrEqual(25);
    const fastest = Math.max(...[...sim.homeAgents, ...sim.awayAgents].map((a) => Math.hypot(a.vx, a.vy)));
    expect(fastest).toBeLessThan(0.03);
    // then play goes on and the ribbon runs out by itself
    stepPitchSim(sim, 1 / 60);
    expect(sim.matchMinuteFloat).toBeGreaterThan(minute);
    for (let i = 0; i < 90; i += 1) stepPitchSim(sim, 1 / 60);
    expect(sim.broadcastBanner?.kind === 'corner_kick').toBe(false);
    // a newer ribbon replaces the older one (never two at once)
    showBroadcastBanner(sim, 'throw_in', false);
    showBroadcastBanner(sim, 'goal_kick', true, { whistle: false });
    expect(sim.broadcastBanner?.kind).toBe('goal_kick');
  });

  it('17. a booking of the match record is played on its minute: tackle cut -> whistle -> card over the player + ribbon -> free kick', () => {
    expect(CARD_FOUL_CUT_SEC).toBe(0.85);
    const booked = AWAY_SQUAD[4];
    const yellow: MatchEvent = {
      minute: 20,
      half: 1,
      type: 'yellow',
      teamId: 'away-club',
      scorerId: booked.id,
      scorerName: booked.name,
      description: `${booked.name}, 거친 태클로 옐로카드를 받습니다.`,
    } as MatchEvent;
    let cuts = 0;
    // v12.49 eight seeds (was three): only some of these bookings meet their man on the ball inside the
    // window, so three seeds could all fall to the ribbon (v12.49 6/12 extra seeds played, v12.48 1/12)
    // v12.51 sixteen seeds: a full-back booked in a 10 s window meets their man on the ball in about one
    // half in seven (40 seeds: v12.50 7/40, v12.51 5/40), and the first eight all fell to the ribbon
    // v12.85 forty seeds: with full-backs overlapping and supporting more, the booked full-back meets
    // their man on the ball in the window less often (120 seeds: v12.84 33, v12.85 20) and the first
    // sixteen all fell to the ribbon
    const seeds = Array.from({ length: 40 }, (_, k) =>
      k < 16 ? `v1235-card-${'abcdefghijklmnop'[k]}` : `v1235-card-x${k}`,
    );
    for (const seed of seeds) {
      const sim = makeSim(seed, [yellow]);
      const kinds: string[] = [];
      let lastKind: string | null = null;
      let cutStartMinute = -1;
      let cutFrames = 0;
      let hadCut = false;
      let flashIdx = -1;
      let flashHome: boolean | null = null;
      let flashBannerKind: string | null = null;
      let freeKickSide: boolean | null = null;
      let bookedSlot = -1;
      runHalf(sim, (st) => {
        if (bookedSlot < 0) bookedSlot = st.awayAgents.findIndex((a) => a.profile.playerId === booked.id);
        const k = st.broadcastBanner?.kind ?? null;
        if (k && k !== lastKind) kinds.push(k);
        lastKind = k;
        if (st.cardFoul && cutStartMinute < 0) cutStartMinute = st.matchMinuteFloat;
        // v12.48 a run-in that never reaches the man is called off; only the last (real) cut is timed
        if (st.cardFoul && !hadCut) cutFrames = 0;
        hadCut = !!st.cardFoul;
        if (st.cardFoul && !st.cardFoul.whistled) cutFrames += 1;
        if (st.cardFlash && flashIdx < 0) {
          flashIdx = st.cardFlash.idx;
          flashHome = st.cardFlash.isHome;
          flashBannerKind = st.broadcastBanner?.kind ?? null;
          expect(st.cardFlash.color).toBe('yellow');
          expect(st.broadcastBanner?.subtitle).toBe(booked.name);
        }
        if (flashIdx >= 0 && freeKickSide === null && st.restart?.kind === 'free_kick') {
          freeKickSide = st.restart.teamIsHome;
        }
      });
      // the event was consumed exactly once, whichever way it was shown
      const key = sim.scheduledEvents.find((e) => e.event.type === 'yellow')!.key;
      expect(sim.handledEventKeys.has(key), seed).toBe(true);
      expect(kinds, seed).toContain('yellow_card');
      expect(kinds.filter((x) => x === 'yellow_card').length, seed).toBe(1);
      if (sim.stats.cardCuts === 1) {
        cuts += 1;
        // v12.48 around its minute, once the booked man is really near the man on the ball, and the
        // run-in to contact lasts at most CARD_FOUL_CUT_MAX_SEC
        expect(cutStartMinute, seed).toBeGreaterThanOrEqual(20 - CARD_FOUL_LOOK_AHEAD_MINUTES - 0.01);
        expect(cutStartMinute, seed).toBeLessThanOrEqual(20 + CARD_FOUL_MAX_WAIT_MINUTES);
        expect(cutFrames, seed).toBeLessThanOrEqual(Math.ceil(CARD_FOUL_CUT_MAX_SEC * 60) + 2);
        // foul ribbon first, then the card ribbon
        expect(kinds.indexOf('foul'), seed).toBeGreaterThanOrEqual(0);
        expect(kinds.indexOf('foul'), seed).toBeLessThan(kinds.indexOf('yellow_card'));
        // the card is over the booked player of the booked side
        expect(flashHome, seed).toBe(false);
        expect(flashIdx, seed).toBe(bookedSlot);
        expect(flashBannerKind, seed).toBe('yellow_card');
        // the fouled side takes the free kick
        if (freeKickSide !== null) expect(freeKickSide, seed).toBe(true);
      }
      // the booking never changes the score or the shot totals
      expect(sim.homeGoalsLive + sim.awayGoalsLive, seed).toBe(0);
    }
    // v12.48 the cut is a real challenge on their man on the ball: a full-back whose flank the ball never
    // reaches inside the window is booked by the ribbon alone (about half of all bookings are played)
    expect(cuts).toBeGreaterThanOrEqual(1);
  }, 120000);

  it('18. a goal is celebrated: reveal >= 2.2s, the scorer wheels away and two team-mates run to him; the score is the record', () => {
    expect(GOAL_REVEAL_SEC).toBeGreaterThanOrEqual(2.2);
    expect(GOAL_REVEAL_SEC).toBe(2.35);
    const sim = makeSim('v1235-celebration', [cueEvent(16, 'goal', 'home-club', 'through_ball_1v1', 'goal')]);
    let revealDuration = 0;
    let revealFrames = 0;
    let scorerIdx = -1;
    let mates: number[] = [];
    let scorerCelebrateFrames = 0;
    let scorerRun = 0;
    let startGap = 0;
    let endGap = 0;
    let matesCelebrated = 0;
    let scoreAtReveal = -1;
    let sx = 0;
    let sy = 0;
    runHalf(sim, (st) => {
      const d = st.director;
      if (d && d.stage === 'reveal' && d.outcome === 'goal') {
        const scorer = st.homeAgents[d.scorerIdx];
        if (revealFrames === 0) {
          revealDuration = d.stageDuration;
          scorerIdx = d.scorerIdx;
          mates = [...(d.celebrateMateIdxs ?? [])];
          scoreAtReveal = st.homeGoalsLive;
          sx = scorer.x;
          sy = scorer.y;
          startGap = Math.max(...mates.map((m) => Math.hypot(st.homeAgents[m].x - scorer.x, st.homeAgents[m].y - scorer.y)));
        }
        revealFrames += 1;
        if (scorer.spriteAction === 'celebrate') scorerCelebrateFrames += 1;
        scorerRun = Math.max(scorerRun, Math.hypot(scorer.x - sx, scorer.y - sy));
        endGap = Math.max(...mates.map((m) => Math.hypot(st.homeAgents[m].x - scorer.x, st.homeAgents[m].y - scorer.y)));
        matesCelebrated = Math.max(matesCelebrated, mates.filter((m) => st.homeAgents[m].spriteAction === 'celebrate').length);
      }
    });
    expect(revealDuration).toBe(GOAL_REVEAL_SEC);
    expect(revealFrames).toBeGreaterThanOrEqual(Math.floor(2.2 * 60));
    expect(scorerIdx).toBeGreaterThan(0);
    expect(mates).toHaveLength(2);
    expect(mates).not.toContain(scorerIdx);
    expect(mates).not.toContain(0);
    expect(scorerCelebrateFrames).toBeGreaterThan(revealFrames * 0.8);
    expect(scorerRun).toBeGreaterThan(0.03);
    // the team-mates really closed in on him (running, not placed)
    expect(endGap).toBeLessThan(startGap);
    expect(matesCelebrated).toBeGreaterThanOrEqual(1);
    // scoreboard = match record, counted once at the reveal
    expect(scoreAtReveal).toBe(1);
    expect(sim.homeGoalsLive).toBe(1);
    expect(sim.awayGoalsLive).toBe(0);
  });

  it('19. copy and guardrails: no awkward or meta strings, callouts are for skills and signature shots only', () => {
    const half = (a: string, b: string) => a + b;
    const banned = [
      half('반사신경 ', '릴리스'),
      half('선제적 ', '빗나감'),
      half('필드쪽 ', '클리어'),
      half('연결되는 ', '턴오버'),
    ];
    for (const src of [
      pitchMatch2dSrc,
      liveMatchBroadcastSrc,
      pitchSimEngineSrc,
      pitchTacticalAiEngineSrc,
      pitchRestartEngineSrc,
      pitchSkillBallPhysicsSrc,
    ]) {
      for (const text of banned) expect(src).not.toContain(text);
    }
    // restarts, fouls and duels no longer shout floating labels
    expect(pitchRestartEngineSrc).not.toContain('triggerPitchCallout');
    for (const label of ["'몸싸움 돌파!'", "'강한 태클!'", "'코너킥!'", "'프리킥!'", "'페널티킥 선언!'"]) {
      expect(pitchSimEngineSrc).not.toContain(label);
    }
    expect(pitchTacticalAiEngineSrc).not.toContain('triggerPitchCallout');
    // layout guardrails of the two match screens
    for (const src of [pitchMatch2dSrc, liveMatchBroadcastSrc]) {
      expect(src).not.toContain('backdrop-blur');
      expect(src).not.toContain('zoom:');
    }
    expect(pitchMatch2dSrc).toContain('agent.profile.isFocalPoint');
    expect(pitchMatch2dSrc).toContain('resolveDisplayPhaseLabel');
  });

  it('20. the release is v12.50.0 and the update popup keeps the latest five versions', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].version).toBe('v12.53.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 9].version).toBe('v12.51.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 9].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 10].version).toBe('v12.50.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 10].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 11].version).toBe('v12.49.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 11].tag).toBe('FEATURE');
    const text = JSON.stringify(PATCH_NOTES[NOTES_SINCE_V1260 + 11]);
    for (const meta of ['AI', '봇', '컴퓨터']) expect(text).not.toContain(meta);
    for (const v of RELEASE_WINDOW) {
      expect(whatsNewSrc).toContain(v);
    }
    // v12.60.0: the v12.55.0 tab rolled off (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('v12.55.0');
    // v12.57.0: the v12.52.0 tab rolled off (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('v12.52.0');
    // v12.56.0: the v12.51.0 tab rolled off (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('v12.51.0');
    // v12.54.0: the v12.49.0 tab rolled off (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('v12.49.0');
    // v12.52.0: the v12.47.0 tab rolled off (it lives on in the full patch notes)
    expect(PATCH_NOTES.some((n) => n.version === 'v12.47.0')).toBe(true);
    expect(whatsNewSrc).not.toContain('v12.47.0');
    // v12.50.0: the v12.45.0 tab rolled off (it lives on in the full patch notes)
    expect(PATCH_NOTES.some((n) => n.version === 'v12.45.0')).toBe(true);
    expect(whatsNewSrc).not.toContain('v12.45.0');
    // v12.49.0: the v12.44.0 tab rolled off (it lives on in the full patch notes)
    expect(PATCH_NOTES.some((n) => n.version === 'v12.44.0')).toBe(true);
    expect(whatsNewSrc).not.toContain('v12.44.0');
    // v12.48.0: the v12.43.0 tab rolled off (it lives on in the full patch notes)
    expect(PATCH_NOTES.some((n) => n.version === 'v12.43.0')).toBe(true);
    expect(whatsNewSrc).not.toContain('v12.43.0');
    // v12.47.0: the v12.42.1 tab rolled off (it lives on in the full patch notes)
    expect(PATCH_NOTES.some((n) => n.version === 'v12.42.1')).toBe(true);
    expect(whatsNewSrc).not.toContain('v12.42.1');
    // v12.46.0: the v12.42.0 tab rolled off (it lives on in the full patch notes)
    expect(PATCH_NOTES.some((n) => n.version === 'v12.42.0')).toBe(true);
    expect(whatsNewSrc).not.toContain('v12.42.0');
    // v12.45.0: the v12.41.0 tab rolled off (it lives on in the full patch notes)
    expect(PATCH_NOTES.some((n) => n.version === 'v12.41.0')).toBe(true);
    expect(whatsNewSrc).not.toContain('v12.41.0');
    // v12.44.0: the v12.40.0 tab rolled off (it lives on in the full patch notes)
    expect(PATCH_NOTES.some((n) => n.version === 'v12.40.0')).toBe(true);
    expect(whatsNewSrc).not.toContain('v12.40.0');
    // v12.43.0: the v12.39.0 tab rolled off (it lives on in the full patch notes)
    expect(PATCH_NOTES.some((n) => n.version === 'v12.39.0')).toBe(true);
    expect(whatsNewSrc).not.toContain('v12.39.0');
    // v12.42.1: the v12.38.1 tab rolled off (it lives on in the full patch notes)
    expect(PATCH_NOTES.some((n) => n.version === 'v12.38.1')).toBe(true);
    expect(whatsNewSrc).not.toContain('v12.38.1');
    expect(PATCH_NOTES.some((n) => n.version === 'v12.38.0')).toBe(true);
    expect(whatsNewSrc).not.toContain('v12.38.0');
    expect(PATCH_NOTES.some((n) => n.version === 'v12.37.0')).toBe(true);
    expect(whatsNewSrc).not.toContain('v12.37.0');
    expect(whatsNewSrc).not.toContain('v12.36.0');
    expect(whatsNewSrc).not.toContain('v12.35.0');
    expect(whatsNewSrc).not.toContain('v12.34.0');
    expect(whatsNewSrc).not.toContain('v12.33.0');
    expect(whatsNewSrc).toContain('WHATS_NEW_MAX_UPDATES = 5');
  });
});
