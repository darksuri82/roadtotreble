import { describe, expect, it } from 'vitest';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { FORMATIONS } from '../data/formations';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import { PITCH_WORLD_H, PITCH_WORLD_W, resolveTargetCamScale } from '../engine/pitchCameraEngine';
import {
  capPressedKeeperDecision,
  GK_PRESSED_DECISION_SEC,
  GK_RUSH_MAX_DEPTH,
} from '../engine/pitchGoalkeeperEngine';
import {
  buildOffsideSnapshot,
  computeOffsideLineX,
  DIRECTOR_VAR_OFFSIDE_MAX_EXCESS,
  DIRECTOR_VAR_OFFSIDE_MIN_EXCESS,
  isInOffsidePosition,
  OFFSIDE_EXEMPT_RESTARTS,
  OFFSIDE_HOLD_MARGIN,
  OFFSIDE_HOLD_MARGIN_ELITE,
  OFFSIDE_POSITION_TOLERANCE,
  recordPassOffsideSnapshot,
  resolveDirectorVarOffsideExcess,
  resolveOffsideExcess,
  resolveVarReviewTitle,
  shouldReviewOffsideWithVar,
  stepOffsideWatch,
  VAR_CHECK_TITLE,
  VAR_REVIEW_COOLDOWN_SEC,
  VAR_REVIEW_MAX_SEC,
  VAR_REVIEW_MIN_SEC,
  VAR_VERDICT_AT_SEC,
  VAR_VERDICT_TITLE_IFK,
  VAR_VERDICT_TITLE_NO_GOAL,
} from '../engine/pitchOffsideEngine';
import {
  hashPixelGrid,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_FRAME_COUNT,
  bakePitchPlayerFrameInfo,
} from '../engine/pitchPixelSprites';
import {
  CORNER_WALK_MAX_SEC,
  CORNER_WALK_MIN_SEC,
  FREE_KICK_WALK_MAX_SEC,
  FREE_KICK_WALK_MIN_SEC,
  RESTART_READY_SEC,
  SET_PIECE_2X_FELT_PACE,
  SET_PIECE_SPRAY_RADIUS_M,
  SET_PIECE_WIPE_SEC,
  THROW_IN_OVERHEAD_HOLD_SEC,
} from '../engine/pitchRestartEngine';
import { SD_SPRITE_CELL, SD_SPRITE_FOOT_Y } from '../engine/pitchSdSpriteRig';
import {
  createPitchSimState,
  indexMatchEventsWithStableKeys,
  SET_PIECE_SETUP_MAX_SEC,
  SET_PIECE_SETUP_MIN_SEC,
  SET_PIECE_SETUP_SEC,
  SET_PIECE_WHISTLE_MAX_SEC,
  SET_PIECE_WHISTLE_MIN_SEC,
  SET_PIECE_WHISTLE_SEC,
  stepPitchSim,
} from '../engine/pitchSimEngine';
import { launchBallFlight, recordBallTouch } from '../engine/pitchSkillBallPhysics';
import {
  PITCH_SPRITE_ACTIONS,
  PITCH_STRIDE_LENGTHS,
  PITCH_STRIDE_MAX_CYCLES_PER_SEC,
} from '../engine/pitchSimTypes';
import type { PitchSimState, PlayerAgentState } from '../engine/pitchSimTypes';
import {
  isOverTopRaceWon,
  isPingPongReturn,
  OVER_TOP_EXTRA_ARRIVAL_MARGIN,
  THROUGH_BALL_MIN_ARRIVAL_MARGIN,
} from '../engine/pitchTacticalAiEngine';
import { resolveCounterPressWindowSec } from '../engine/pitchTacticalParams';
import { makePlayerAppearance } from '../types/appearance';
import type { FormationId } from '../types/game';
import type { MatchEvent, TacticId } from '../types/league';
import type { Player } from '../types/player';
import { NOTES_SINCE_V1260, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST } from './releaseWindow';

// ----------------------------------------------------------------------------
// helpers
// ----------------------------------------------------------------------------

function makeSquad(formation: FormationId, offset: number): Player[] {
  const used = new Set<string>();
  return FORMATIONS[formation].slots.map((slot, idx) => {
    const pick =
      ALL_PLAYERS.slice(offset * 20).find((p) => !used.has(p.id) && p.position === slot.position) ??
      ALL_PLAYERS[(idx + offset * 11) % ALL_PLAYERS.length];
    used.add(pick.id);
    return pick;
  });
}

const HOME_433 = makeSquad('4-3-3', 0);
const AWAY_433 = makeSquad('4-3-3', 2);

function makeSim(
  seed: string,
  opts: { homeTactic?: TacticId; awayTactic?: TacticId; events?: MatchEvent[]; startMinute?: number } = {},
): PitchSimState {
  const homeTactic = opts.homeTactic ?? 'balanced';
  const awayTactic = opts.awayTactic ?? 'balanced';
  return createPitchSimState({
    seed,
    homeTeamId: 'home-club',
    awayTeamId: 'away-club',
    home: {
      formation: '4-3-3',
      tactic: homeTactic,
      starters: HOME_433,
      chemistry: calculateChemistry('4-3-3', HOME_433, homeTactic, null),
      managerTraitId: null,
      managerOvr: 84,
    },
    away: {
      formation: '4-3-3',
      tactic: awayTactic,
      starters: AWAY_433,
      chemistry: calculateChemistry('4-3-3', AWAY_433, awayTactic, null),
      managerTraitId: null,
      managerOvr: 83,
    },
    targetHomePossession: 52,
    homeShotsTarget: 11,
    awayShotsTarget: 10,
    homeXgTarget: 1.5,
    awayXgTarget: 1.2,
    events: indexMatchEventsWithStableKeys(opts.events ?? []).map(({ key, ev }) => ({ key, event: ev })),
    half: 1,
    startMinute: opts.startMinute ?? 1,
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
    scorerId: (teamId === 'home-club' ? HOME_433 : AWAY_433)[9].id,
    scorerName: (teamId === 'home-club' ? HOME_433 : AWAY_433)[9].name,
    description: `v1242 ${pattern}`,
    highlightPattern: pattern,
    highlightOutcome: outcome,
  } as MatchEvent;
}

function runHalf(sim: PitchSimState, onTick?: (sim: PitchSimState) => void): void {
  let ticks = 0;
  while (!sim.completed && ticks < 60 * 400) {
    stepPitchSim(sim, 1 / 60);
    ticks += 1;
    if (onTick) onTick(sim);
  }
}

function place(a: PlayerAgentState, x: number, y: number) {
  a.x = x;
  a.y = y;
  a.prevX = x;
  a.prevY = y;
  a.vx = 0;
  a.vy = 0;
  a.targetX = x;
  a.targetY = y;
}

/** An open-play picture: home in possession with `passerIdx` on the ball at (bx, 0.5), nothing else running. */
function openPlay(seed: string, passerIdx: number, bx: number): PitchSimState {
  const sim = makeSim(seed, { startMinute: 20 });
  sim.restart = null;
  sim.director = null;
  sim.kickoffPending = null;
  sim.activeSkillMove = null;
  sim.activeDuel = null;
  sim.thirdMan = null;
  sim.possessionIsHome = true;
  const b = sim.ball;
  b.ownerTeamIsHome = true;
  b.ownerIdx = passerIdx;
  b.x = bx;
  b.y = 0.5;
  b.z = 0;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
  place(sim.homeAgents[passerIdx], bx, 0.5);
  return sim;
}

/** A loose ball resting at (x, y) with nobody's last touch on it. */
function looseBallAt(sim: PitchSimState, x: number, y: number, vx = 0, vy = 0) {
  const b = sim.ball;
  b.ownerTeamIsHome = null;
  b.ownerIdx = null;
  b.passTargetIdx = null;
  b.passTargetTeamIsHome = null;
  b.flightType = 'loose';
  b.flightProgress = 1;
  b.x = x;
  b.y = y;
  b.z = 0;
  b.prevX = x;
  b.prevY = y;
  b.prevZ = 0;
  b.vx = vx;
  b.vy = vy;
  b.vz = 0;
}

interface SpriteGrid {
  readonly w: number;
  readonly h: number;
  get: (x: number, y: number) => string | null;
}

function countSpriteComponents(grid: SpriteGrid): number {
  const seen = new Uint8Array(grid.w * grid.h);
  let count = 0;
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      const idx = y * grid.w + x;
      if (seen[idx] || !grid.get(x, y)) continue;
      count += 1;
      const stack = [[x, y]];
      seen[idx] = 1;
      while (stack.length > 0) {
        const [cx, cy] = stack.pop()!;
        for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]]) {
          if (nx < 0 || ny < 0 || nx >= grid.w || ny >= grid.h) continue;
          const nIdx = ny * grid.w + nx;
          if (seen[nIdx] || !grid.get(nx, ny)) continue;
          seen[nIdx] = 1;
          stack.push([nx, ny]);
        }
      }
    }
  }
  return count;
}

// Real halves shared by the flow checks (swarm / offside waiting / satellite ball / completion)
interface FlowAgg {
  liveFrames: number;
  swarmFrames: number;
  offWaitFrames: number;
  maxBehindStreak: number;
  passesAttempted: number;
  passesCompleted: number;
  offsideCalls: number;
}

let flowCache: FlowAgg | null = null;

/** v12.42.1 an attacker beyond the line for longer than this (1 s) is waiting there. */
const OFFSIDE_WAIT_FRAMES = 60;

function runFlowHalves(): FlowAgg {
  if (flowCache) return flowCache;
  const agg: FlowAgg = {
    liveFrames: 0,
    swarmFrames: 0,
    offWaitFrames: 0,
    maxBehindStreak: 0,
    passesAttempted: 0,
    passesCompleted: 0,
    offsideCalls: 0,
  };
  const pairs: [TacticId, TacticId][] = [
    ['possession', 'gegenpressing'],
    ['gegenpressing', 'counter'],
    ['counter', 'wingplay'],
    ['wingplay', 'balanced'],
    ['balanced', 'possession'],
    ['gegenpressing', 'possession'],
    ['wingplay', 'counter'],
    ['possession', 'balanced'],
    ['counter', 'gegenpressing'],
    ['balanced', 'wingplay'],
  ];
  pairs.forEach(([homeTactic, awayTactic], k) => {
    const sim = makeSim(`v1242-flow-${k}`, { homeTactic, awayTactic });
    let behindStreak = 0;
    let prevCarrierKey = -1;
    let prevCarrierSp = 0;
    // v12.42.1 frames each attacker has stood beyond the line in a row (a mistimed run is flagged or
    // checks back within a second; waiting there is what this guards against)
    const offStreak = new Array<number>(22).fill(0);
    runHalf(sim, (st) => {
      // v12.48 the post-goal scene cut (fade to the kickoff) is not live play
      const live =
        !st.director && !st.restart && !st.kickoffPending && !st.sceneCut && !st.varReview && st.whistlePauseTimer <= 0;
      if (!live) {
        behindStreak = 0;
        return;
      }
      agg.liveFrames += 1;
      const b = st.ball;
      let near = 0;
      for (const a of st.homeAgents) if (Math.hypot(a.x - b.x, a.y - b.y) < 0.11) near += 1;
      for (const a of st.awayAgents) if (Math.hypot(a.x - b.x, a.y - b.y) < 0.11) near += 1;
      if (near >= 5) agg.swarmFrames += 1;
      if (b.ownerTeamIsHome === null || b.ownerIdx === null) {
        behindStreak = 0;
        return;
      }
      const isH = b.ownerTeamIsHome;
      const atk = isH ? st.homeAgents : st.awayAgents;
      const defs = isH ? st.awayAgents : st.homeAgents;
      const lineX = computeOffsideLineX(defs, b.x, isH);
      let waiting = false;
      for (const a of atk) {
        if (a.slotIndex === 0 || a.slotIndex === b.ownerIdx) continue;
        const k2 = (isH ? 0 : 11) + a.slotIndex;
        offStreak[k2] = isInOffsidePosition(a.x, lineX, isH) ? offStreak[k2] + 1 : 0;
        if (offStreak[k2] > OFFSIDE_WAIT_FRAMES) waiting = true;
      }
      if (waiting) agg.offWaitFrames += 1;
      // the ball never orbits behind a running carrier (a skill move or a duel owns the ball itself)
      // v12.53 nor a man still sliding on the ground from the tackle that won it (he is not running)
      const c = atk[b.ownerIdx];
      const sp = Math.hypot(c.vx, c.vy);
      const sliding = c.spriteAction === 'slide_tackle' && c.spriteActionLockTimer > 0;
      // v12.53 nor a man braking hard to turn back with it (overtaking a loose ball he ran down toward
      // the line, ~18 m/s2): a satellite ball trails a man running on at his pace
      const carrierKey = (isH ? 0 : 11) + b.ownerIdx;
      const braking = carrierKey === prevCarrierKey && (prevCarrierSp - sp) * 105 * 60 > 8;
      prevCarrierKey = carrierKey;
      prevCarrierSp = sp;
      if (sp > 0.05 && !st.activeSkillMove && !st.activeDuel && !sliding && !braking) {
        const along = ((b.x - c.x) * c.vx + (b.y - c.y) * c.vy) / sp;
        behindStreak = along < -0.006 ? behindStreak + 1 : 0;
        agg.maxBehindStreak = Math.max(agg.maxBehindStreak, behindStreak);
      } else {
        behindStreak = 0;
      }
    });
    agg.passesAttempted += sim.stats.passesAttempted;
    agg.passesCompleted += sim.stats.passesCompleted;
    agg.offsideCalls += sim.stats.offsideCalls ?? 0;
  });
  flowCache = agg;
  return agg;
}

// ============================================================================
// 1. Law 11 offside
// ============================================================================

describe('v12.42.0 Law 11 offside, VAR and the indirect free kick', () => {
  it('1. the line is the second-last defender (keeper counted), the ball or halfway - nearest the goal', () => {
    // home attacks +x: keeper on his line, last outfielder at 0.78, the rest deeper
    const defs = [{ x: 0.99, y: 0.5 }, { x: 0.78, y: 0.4 }, { x: 0.72, y: 0.6 }, { x: 0.6, y: 0.5 }];
    expect(computeOffsideLineX(defs, 0.55, true)).toBeCloseTo(0.78, 9);
    // the ball beyond the second-last defender is the line
    expect(computeOffsideLineX(defs, 0.83, true)).toBeCloseTo(0.83, 9);
    // a deep block in its own half: never behind halfway
    const deep = [{ x: 0.99, y: 0.5 }, { x: 0.45, y: 0.5 }];
    expect(computeOffsideLineX(deep, 0.3, true)).toBeCloseTo(0.5, 9);
    // mirrored for the away side (attacks -x): keeper out of his goal, two defenders on the line
    const awayAttack = [{ x: 0.2, y: 0.5 }, { x: 0.03, y: 0.48 }, { x: 0.03, y: 0.52 }];
    expect(computeOffsideLineX(awayAttack, 0.5, false)).toBeCloseTo(0.03, 9);

    // own half is always onside; level (v12.58: within one turf pixel) is onside
    expect(OFFSIDE_POSITION_TOLERANCE).toBeCloseTo(1 / 1500, 12);
    expect(isInOffsidePosition(0.49, 0.4, true)).toBe(false);
    expect(isInOffsidePosition(0.7805, 0.78, true)).toBe(false);
    expect(isInOffsidePosition(0.783, 0.78, true)).toBe(true);
    expect(isInOffsidePosition(0.786, 0.78, true)).toBe(true);
    expect(isInOffsidePosition(0.214, 0.22, false)).toBe(true);
    expect(resolveOffsideExcess(0.8, 0.78, true)).toBeCloseTo(0.02, 9);
    expect(OFFSIDE_HOLD_MARGIN).toBe(0.008);
    expect(OFFSIDE_HOLD_MARGIN_ELITE).toBe(0.006);
  });

  it('2. throw-ins, goal kicks, corners, penalties and an opponent touch are no offside', () => {
    expect([...OFFSIDE_EXEMPT_RESTARTS]).toEqual(['throw_in', 'goal_kick', 'corner_kick', 'penalty_kick']);
    const sim = openPlay('v1242-exempt', 6, 0.6);
    // a man beyond the line when a throw-in is released: no picture is taken at all
    place(sim.homeAgents[9], 0.9, 0.5);
    for (const kind of ['throw_in', 'goal_kick', 'corner_kick'] as const) {
      sim.restartReleasedAt = {
        simTime: sim.simTime,
        restart: { ...(sim.restartReleasedAt?.restart ?? {}), kind, teamIsHome: true } as NonNullable<
          PitchSimState['restartReleasedAt']
        >['restart'],
      };
      sim.passOffsideSnapshot = null;
      recordPassOffsideSnapshot(sim, { passerIsHome: true, passerIdx: 6, flightType: 'ground_pass' });
      expect(sim.passOffsideSnapshot, kind).toBeNull();
    }
    sim.restartReleasedAt = null;
    // shots are never offside pictures
    recordPassOffsideSnapshot(sim, { passerIsHome: true, passerIdx: 6, flightType: 'shot' });
    expect(sim.passOffsideSnapshot).toBeNull();

    // an open-play pass: the picture is taken; the opponent touches it first -> it is cleared
    recordPassOffsideSnapshot(sim, { passerIsHome: true, passerIdx: 6, flightType: 'ground_pass' });
    const snap = sim.passOffsideSnapshot;
    expect(snap).not.toBeNull();
    expect(snap!.offsideIdxs).toContain(9);
    sim.ball.touchSeq = (sim.ball.touchSeq ?? 0) + 1;
    sim.ball.lastTouchTeamIsHome = false;
    sim.ball.lastTouchIdx = 4;
    expect(stepOffsideWatch(sim)).toBeNull();
    expect(sim.passOffsideSnapshot).toBeNull();

    // the same picture, the offside man touches it -> a call against him at his spot
    sim.passOffsideSnapshot = buildOffsideSnapshot(sim, true, 6);
    sim.ball.touchSeq = (sim.ball.touchSeq ?? 0) + 1;
    sim.ball.lastTouchTeamIsHome = true;
    sim.ball.lastTouchIdx = 9;
    const call = stepOffsideWatch(sim);
    expect(call).not.toBeNull();
    expect(call!.offenderIdx).toBe(9);
    expect(call!.margin).toBeGreaterThan(OFFSIDE_POSITION_TOLERANCE);
  });

  it('3. a clear offside in midfield is flagged at once: indirect (build-up) free kick to the defence', () => {
    const sim = openPlay('v1242-ifk', 6, 0.5);
    const away = sim.awayAgents;
    // away block: keeper at home, back line at 0.62, the rest deeper toward halfway and out of the lane
    place(away[0], 0.98, 0.5);
    [0.62, 0.62, 0.62, 0.62].forEach((x, k) => place(away[1 + k], x, k < 2 ? 0.12 + k * 0.05 : 0.83 + (k - 2) * 0.05));
    for (let k = 5; k < 11; k += 1) place(away[k], 0.55, k % 2 ? 0.1 : 0.9);
    const home = sim.homeAgents;
    for (let k = 1; k < 11; k += 1) if (k !== 6) place(home[k], 0.3, 0.1 + k * 0.07);
    place(home[9], 0.68, 0.5); // 6 m beyond the line
    const lineX = computeOffsideLineX(away, sim.ball.x, true);
    expect(lineX).toBeCloseTo(0.62, 6);
    launchBallFlight({
      state: sim,
      flightType: 'ground_pass',
      fromX: sim.ball.x,
      fromY: sim.ball.y,
      toX: 0.67,
      toY: 0.5,
      targetTeamIsHome: true,
      targetIdx: 9,
      passerIsHome: true,
      passerIdx: 6,
    });
    expect(sim.passOffsideSnapshot?.offsideIdxs).toContain(9);
    for (let t = 0; t < 60 * 3 && !sim.restart; t += 1) stepPitchSim(sim, 1 / 60);
    expect(sim.stats.offsideCalls).toBe(1);
    expect(sim.varReview ?? null).toBeNull();
    expect(sim.restart).not.toBeNull();
    expect(sim.restart!.kind).toBe('free_kick');
    expect(sim.restart!.teamIsHome).toBe(false);
    expect(sim.restart!.readyDuration).toBe(RESTART_READY_SEC.free_kick_buildup);
  });

  it('4. a tight call in the final third goes to VAR (1.8 - 2.2 s), then the indirect free kick', () => {
    expect(VAR_REVIEW_MIN_SEC).toBe(1.8);
    expect(VAR_REVIEW_MAX_SEC).toBe(2.2);
    expect(VAR_REVIEW_COOLDOWN_SEC).toBe(35);
    expect(shouldReviewOffsideWithVar({ attackIsHome: true, margin: 0.01, spotX: 0.8 }, 0)).toBe(true);
    expect(shouldReviewOffsideWithVar({ attackIsHome: true, margin: 0.01, spotX: 0.8 }, 5)).toBe(false);
    expect(shouldReviewOffsideWithVar({ attackIsHome: true, margin: 0.05, spotX: 0.8 }, 0)).toBe(false);
    expect(shouldReviewOffsideWithVar({ attackIsHome: true, margin: 0.01, spotX: 0.6 }, 0)).toBe(false);
    expect(shouldReviewOffsideWithVar({ attackIsHome: false, margin: 0.01, spotX: 0.2 }, 0)).toBe(true);
    expect(VAR_CHECK_TITLE).toBe('VAR 판독 중 · 오프사이드');
    expect(resolveVarReviewTitle(0.2, false)).toBe(VAR_CHECK_TITLE);
    expect(resolveVarReviewTitle(VAR_VERDICT_AT_SEC + 0.1, false)).toBe(VAR_VERDICT_TITLE_IFK);
    expect(resolveVarReviewTitle(VAR_VERDICT_AT_SEC + 0.1, true)).toBe(VAR_VERDICT_TITLE_NO_GOAL);
    expect(VAR_VERDICT_TITLE_IFK).toContain('간접 프리킥');
    expect(VAR_VERDICT_TITLE_NO_GOAL).toContain('득점 취소');

    const sim = openPlay('v1242-var', 6, 0.66);
    const away = sim.awayAgents;
    place(away[0], 0.98, 0.5);
    [0.8, 0.8, 0.8, 0.8].forEach((x, k) => place(away[1 + k], x, k < 2 ? 0.1 + k * 0.05 : 0.85 + (k - 2) * 0.05));
    for (let k = 5; k < 11; k += 1) place(away[k], 0.7, k % 2 ? 0.08 : 0.92);
    const home = sim.homeAgents;
    for (let k = 1; k < 11; k += 1) if (k !== 6) place(home[k], 0.4, 0.1 + k * 0.07);
    place(home[9], 0.81, 0.5); // 1 m beyond, at depth 0.81
    launchBallFlight({
      state: sim,
      flightType: 'ground_pass',
      fromX: sim.ball.x,
      fromY: sim.ball.y,
      toX: 0.805,
      toY: 0.5,
      targetTeamIsHome: true,
      targetIdx: 9,
      passerIsHome: true,
      passerIdx: 6,
    });
    let reviewSeenAt = -1;
    let reviewDuration = 0;
    let sawCheckBanner = false;
    let sawVerdictBanner = false;
    for (let t = 0; t < 60 * 6 && !sim.restart; t += 1) {
      stepPitchSim(sim, 1 / 60);
      if (sim.varReview && reviewSeenAt < 0) {
        reviewSeenAt = sim.simTime;
        reviewDuration = sim.varReview.duration;
        expect(sim.varReview.fromDirector).toBe(false);
        expect(sim.varReview.margin).toBeLessThan(0.018);
      }
      if (sim.broadcastBanner?.title === VAR_CHECK_TITLE) sawCheckBanner = true;
      if (sim.broadcastBanner?.title === VAR_VERDICT_TITLE_IFK) sawVerdictBanner = true;
    }
    expect(reviewSeenAt).toBeGreaterThan(0);
    expect(reviewDuration).toBeGreaterThanOrEqual(VAR_REVIEW_MIN_SEC);
    expect(reviewDuration).toBeLessThanOrEqual(VAR_REVIEW_MAX_SEC);
    expect(sawCheckBanner).toBe(true);
    expect(sawVerdictBanner).toBe(true);
    expect(sim.stats.offsideVarReviews).toBe(1);
    expect(sim.restart?.kind).toBe('free_kick');
    expect(sim.restart?.teamIsHome).toBe(false);
    expect(sim.varReviewCooldown).toBeGreaterThan(VAR_REVIEW_COOLDOWN_SEC - reviewDuration - 1);
  });

  it('5. Director var_offside: the scorer really stood 0.48 - 1.4 m off, VAR says NO GOAL, the record stands', () => {
    for (let k = 0; k < 40; k += 1) {
      const excess = resolveDirectorVarOffsideExcess(`v1242-key-${k}`);
      expect(excess).toBeGreaterThanOrEqual(DIRECTOR_VAR_OFFSIDE_MIN_EXCESS);
      expect(excess).toBeLessThanOrEqual(DIRECTOR_VAR_OFFSIDE_MAX_EXCESS);
    }
    const sim = makeSim('v1242-dir-var', {
      events: [cueEvent(14, 'var_offside', 'home-club', 'through_ball_1v1', 'var_offside')],
    });
    let directorReview: NonNullable<PitchSimState['varReview']> | null = null;
    let sawNoGoal = false;
    runHalf(sim, (st) => {
      const r = st.varReview;
      if (!r?.fromDirector) return;
      if (!directorReview) directorReview = { ...r };
      // the broadcast overlay reads this title off the review clock
      if (resolveVarReviewTitle(r.timer, true) === VAR_VERDICT_TITLE_NO_GOAL && r.stage === 'verdict') sawNoGoal = true;
    });
    expect(directorReview).not.toBeNull();
    const review = directorReview as unknown as NonNullable<PitchSimState['varReview']>;
    expect(review.margin).toBeGreaterThanOrEqual(DIRECTOR_VAR_OFFSIDE_MIN_EXCESS - 1e-9);
    expect(review.margin).toBeLessThanOrEqual(DIRECTOR_VAR_OFFSIDE_MAX_EXCESS + 1e-9);
    expect(sawNoGoal).toBe(true);
    expect(sim.homeGoalsLive + sim.awayGoalsLive).toBe(0);
  });

  it('6. 22 players read the line: in real halves almost nobody waits offside (> 1 s beyond it in < 3% of live frames)', () => {
    const agg = runFlowHalves();
    expect(agg.liveFrames).toBeGreaterThan(10000);
    expect(agg.offWaitFrames / agg.liveFrames).toBeLessThan(0.03);
  }, 180_000);
});

// ============================================================================
// 2. Unhurried set pieces
// ============================================================================

describe('v12.42.0 set pieces breathe', () => {
  it('7. ready / walk / whistle / setup timings are a real stoppage, quick variants stay quick', () => {
    expect(RESTART_READY_SEC.corner_kick).toBeGreaterThanOrEqual(1.45);
    expect(RESTART_READY_SEC.corner_kick).toBe(1.55);
    expect(RESTART_READY_SEC.corner_kick_quick).toBe(1.05);
    expect(RESTART_READY_SEC.free_kick).toBeGreaterThanOrEqual(1.4);
    expect(RESTART_READY_SEC.free_kick).toBe(1.5);
    expect(RESTART_READY_SEC.free_kick_buildup).toBe(1.05);
    expect(RESTART_READY_SEC.goal_kick_long).toBe(1.35);
    expect(RESTART_READY_SEC.goal_kick_short).toBe(1.05);
    expect(RESTART_READY_SEC.throw_in).toBeGreaterThanOrEqual(0.9);
    expect(RESTART_READY_SEC.throw_in).toBe(0.95);
    expect(RESTART_READY_SEC.throw_in_quick).toBe(0.7);
    expect([CORNER_WALK_MIN_SEC, CORNER_WALK_MAX_SEC]).toEqual([1.15, 1.55]);
    expect([FREE_KICK_WALK_MIN_SEC, FREE_KICK_WALK_MAX_SEC]).toEqual([1.05, 1.45]);
    expect(THROW_IN_OVERHEAD_HOLD_SEC).toBe(0.4);

    expect(SET_PIECE_WHISTLE_MIN_SEC).toBeGreaterThanOrEqual(0.8);
    expect(SET_PIECE_WHISTLE_MAX_SEC).toBeLessThanOrEqual(1.05);
    for (const v of Object.values(SET_PIECE_WHISTLE_SEC)) {
      expect(v).toBeGreaterThanOrEqual(SET_PIECE_WHISTLE_MIN_SEC);
      expect(v).toBeLessThanOrEqual(SET_PIECE_WHISTLE_MAX_SEC);
    }
    expect(SET_PIECE_SETUP_MIN_SEC).toBeGreaterThanOrEqual(2.0);
    expect(SET_PIECE_SETUP_MAX_SEC).toBeLessThanOrEqual(2.35);
    for (const v of Object.values(SET_PIECE_SETUP_SEC)) {
      expect(v).toBeGreaterThanOrEqual(2.0);
      expect(v).toBeLessThanOrEqual(2.35);
    }
    for (const v of Object.values(SET_PIECE_WIPE_SEC)) expect(v).toBe(0.3);
    expect(SET_PIECE_2X_FELT_PACE).toBe(1.35);
    expect(SET_PIECE_SPRAY_RADIUS_M).toBe(9.15);
  });
});

// ============================================================================
// 3. Dribble: the ball at the front foot, four new ball-handling actions
// ============================================================================

describe('v12.42.0 ball handling', () => {
  it('8. no satellite ball: it never sits behind a running carrier for 0.25 s', () => {
    const agg = runFlowHalves();
    expect(agg.maxBehindStreak).toBeLessThan(15);
  }, 180_000);

  it('9. 30 actions / 216 frames: dribble_cut, sole_roll_turn, chest_trap, gk_sweep_clear are 6 real frames', () => {
    expect(PITCH_SPRITE_ACTIONS.length).toBe(337); // v13.0 +115 motions, +12 gaits; v12.85 +18 small gestures; v12.85 +52 motion-library bodies; v12.76 +12 duel / escape actions; v12.59 +12 ball-mastery actions; v12.58 +diving catch, block lunge; v12.57 +bicycle kick, knee slide; v12.47 +12 foul / keeper / set-piece actions, v12.48 +2 foul kinds; v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions
    expect(PITCH_SPRITE_FRAME_COUNT).toBe(3126); // v13.0: 16-frame gaits and the new bodies; v12.85 +18 small gestures (130f); v12.85 +52 motion-library bodies (406f); v12.76 +12 duel / escape bodies (92f); v12.59 +12 ball-mastery actions (90f); v12.58 +diving catch (10f) / block lunge (8f); v12.57 +bicycle kick (10f) / knee slide (8f); v12.47: 590 -> 676 (12 foul / keeper distribution / set-piece actions); v12.48: -> 692 (shirt pull / shove); v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions (34f)
    expect(SD_SPRITE_CELL).toBe(64);
    expect(SD_SPRITE_FOOT_Y).toBe(62); // v12.73: 58 -> 62
    for (const action of ['dribble_cut', 'sole_roll_turn', 'chest_trap', 'gk_sweep_clear'] as const) {
      expect(PITCH_SPRITE_ACTIONS).toContain(action);
      const frames = PITCH_SPRITE_ACTION_SPECS[action].frames;
      expect(frames.length, action).toBe(8); // v12.45: 6 keys + 2 spline in-betweens
      const hashes: string[] = [];
      for (const fr of frames) {
        const info = bakePitchPlayerFrameInfo({
          frameIndex: fr.frameIndex,
          appearance: makePlayerAppearance('M', 3, 'short_neat', 'dark_brown', 'normal'),
          kitPrimary: '#b91c1c',
          kitSecondary: '#ffffff',
          isGk: action === 'gk_sweep_clear',
          playerId: `v1242-${action}`,
        });
        expect(countSpriteComponents(info.grid), `${action} frame ${fr.frameIndex}`).toBe(1);
        hashes.push(String(hashPixelGrid(info.grid)));
      }
      for (let f = 1; f < hashes.length; f += 1) {
        expect(hashes[f], `${action} ${f - 1} -> ${f}`).not.toBe(hashes[f - 1]);
      }
    }
  });
});

// ============================================================================
// 4. The keeper plays
// ============================================================================

describe('v12.42.0 active goalkeeper', () => {
  it('10. a loose ball at own depth <= 0.16 that he reaches first: off his line, flat out', () => {
    expect(GK_RUSH_MAX_DEPTH).toBe(0.19);
    const sim = makeSim('v1242-gk-sweep', { startMinute: 20 });
    sim.restart = null;
    sim.director = null;
    sim.kickoffPending = null;
    sim.activeSkillMove = null;
    sim.activeDuel = null;
    sim.possessionIsHome = false;
    // home defends x = 0: everybody else well away from the ball
    place(sim.homeAgents[0], 0.02, 0.5);
    for (let k = 1; k < 11; k += 1) place(sim.homeAgents[k], 0.32, 0.06 + k * 0.08);
    for (let k = 1; k < 11; k += 1) place(sim.awayAgents[k], 0.42, 0.06 + k * 0.08);
    place(sim.awayAgents[0], 0.98, 0.5);
    looseBallAt(sim, 0.13, 0.5, -0.02, 0);
    sim.ball.lastTouchTeamIsHome = false;
    const startX = sim.homeAgents[0].x;
    let swept = false;
    // v12.50 a keeper's real first steps (~8 m/s^2): 3 m off his line takes a little under a second
    for (let t = 0; t < 56; t += 1) {
      stepPitchSim(sim, 1 / 60);
      if (sim.homeAgents[0].gkMode === 'sweep') swept = true;
    }
    expect(swept).toBe(true);
    expect(sim.stats.gkSweeps).toBeGreaterThanOrEqual(1);
    expect(sim.homeAgents[0].x - startX).toBeGreaterThan(0.03);
  });

  it('11. during a Director route he keeps tracking the angle, and only the record scores', () => {
    const sim = makeSim('v1242-dir-gk', {
      events: [cueEvent(12, 'goal', 'away-club', 'through_ball_1v1', 'goal')],
    });
    let routeFrames = 0;
    let travel = 0;
    let last: { x: number; y: number } | null = null;
    runHalf(sim, (st) => {
      const d = st.director;
      if (!d || d.isHomeAttack || d.stage === 'shot_flight' || d.stage === 'set_piece_setup') {
        last = null;
        return;
      }
      const gk = st.homeAgents[0];
      if (last) travel += Math.hypot(gk.x - last.x, gk.y - last.y);
      last = { x: gk.x, y: gk.y };
      routeFrames += 1;
    });
    expect(routeFrames).toBeGreaterThan(60);
    expect(travel).toBeGreaterThan(0.02);
    expect(sim.awayGoalsLive).toBe(1);
    expect(sim.homeGoalsLive).toBe(0);
  });

  it('12. a pressed keeper on the ball decides inside 0.25 s', () => {
    const sim = makeSim('v1242-gk-pressed', { startMinute: 20 });
    sim.ball.ownerTeamIsHome = true;
    sim.ball.ownerIdx = 0;
    place(sim.homeAgents[0], 0.05, 0.5);
    place(sim.awayAgents[9], 0.12, 0.5);
    sim.carrierDecisionDelay = 1.2;
    capPressedKeeperDecision(sim, true);
    expect(sim.carrierDecisionDelay).toBeLessThanOrEqual(GK_PRESSED_DECISION_SEC);
    // nobody near him: he takes his time
    place(sim.awayAgents[9], 0.5, 0.5);
    for (const a of sim.awayAgents) if (a.slotIndex !== 0) place(a, Math.max(a.x, 0.4), a.y);
    sim.carrierDecisionDelay = 1.2;
    capPressedKeeperDecision(sim, true);
    expect(sim.carrierDecisionDelay).toBe(1.2);
  });
});

// ============================================================================
// 5. A bigger world, the same on-screen player size
// ============================================================================

describe('v12.42.0 larger pitch and spacing', () => {
  it('13. world 1856 x 904 (v15.1); a world pixel stays within 8% of its v12.41 screen size; strides x0.8', () => {
    expect(PITCH_WORLD_W).toBe(1856);
    expect(PITCH_WORLD_H).toBe(904);
    const v1241 = { w: 1280, h: 624, scales: [1.16, 1.1, 1.06, 1.28, 1.02, 1.64, 1.56, 1.42, 1.72, 1.48] };
    const v1242 = [
      resolveTargetCamScale(1),
      resolveTargetCamScale(2),
      resolveTargetCamScale(4),
      resolveTargetCamScale(1, 'carry', undefined, undefined, 'wide_tv', true),
      resolveTargetCamScale(1, 'long_switch'),
      resolveTargetCamScale(1, 'carry', undefined, undefined, 'action_zoom'),
      resolveTargetCamScale(2, 'carry', undefined, undefined, 'action_zoom'),
      resolveTargetCamScale(4, 'carry', undefined, undefined, 'action_zoom'),
      resolveTargetCamScale(1, 'carry', undefined, undefined, 'action_zoom', true),
      resolveTargetCamScale(1, 'long_switch', undefined, undefined, 'action_zoom'),
    ];
    expect(v1242).toEqual([1.6472, 1.5776, 1.4848, 1.7864, 1.4616, 2.2736, 2.1808, 1.9488, 2.378, 2.0648]);
    for (const [viewW, viewH] of [
      [390, 720],
      [1280, 720],
      [1920, 1080],
    ]) {
      v1242.forEach((s, k) => {
        const before = Math.max(viewW / v1241.w, viewH / v1241.h) * v1241.scales[k];
        const after = Math.max(viewW / PITCH_WORLD_W, viewH / PITCH_WORLD_H) * s;
        expect(after / before, `${viewW}x${viewH} #${k}`).toBeGreaterThan(0.92);
        expect(after / before, `${viewW}x${viewH} #${k}`).toBeLessThan(1.08);
      });
    }
    // v12.54 the redrawn sprint (+76 / -68) pushes 50.1 / 48.3 px further per cycle on the same turf
    // v12.75 the open-field runs swing wider again: jog / sprint re-measured (render only)
    expect(PITCH_STRIDE_LENGTHS.sprint).toBeCloseTo(0.0387, 6);
    expect(PITCH_STRIDE_LENGTHS.dribble_run).toBeCloseTo(0.0335 * 0.8, 6);
    expect(PITCH_STRIDE_LENGTHS.jog).toBeCloseTo(0.0311, 6);
    expect(PITCH_STRIDE_MAX_CYCLES_PER_SEC).toBeCloseTo(5.2 * 1.25, 6);
  });

  it('14. no swarm: 5+ players within 11.6 m of the ball in at most 13% of live frames', () => {
    const agg = runFlowHalves();
    // v12.48 one half reads 0.05 - 0.33 (short wide scrambles), so ten halves swing about +-0.01: over 40 halves v12.47 reads
    // 0.125 (0.114 on these ten) and v12.48 0.127 (0.127 on these ten)
    expect(agg.swarmFrames / agg.liveFrames).toBeLessThanOrEqual(0.13);
    // and passing still works between the spaced-out lines: never below the v12.41 level (0.70 over
    // 105 halves). One half swings 0.51 - 0.90, so the guard reads all ten (v12.41 0.684 / v12.42 0.715
    // on these ten; 0.700 -> 0.777 over the 105-half measurement).
    expect(agg.passesCompleted / agg.passesAttempted).toBeGreaterThan(0.7);
  }, 180_000);

  it('15. tactics: counter-press window by doctrine, no A-B-A-B ping-pong, onside balls over the top', () => {
    expect(resolveCounterPressWindowSec({ tactic: 'gegenpressing', managerTraitId: null })).toBe(3.0);
    expect(resolveCounterPressWindowSec({ tactic: 'possession', managerTraitId: null })).toBe(2.2);
    expect(resolveCounterPressWindowSec({ tactic: 'counter', managerTraitId: null })).toBe(0.9);

    const sim = makeSim('v1242-pingpong', { startMinute: 20 });
    sim.recentPassPairs = [
      { isHome: true, from: 4, to: 6, simTime: sim.simTime - 2 },
      { isHome: true, from: 6, to: 4, simTime: sim.simTime - 1 },
    ];
    // 4 has it again: back to 6 would be the fourth leg of A-B-A-B
    expect(isPingPongReturn(sim, true, 4, 6)).toBe(true);
    expect(isPingPongReturn(sim, true, 4, 8)).toBe(false);
    expect(isPingPongReturn(sim, false, 4, 6)).toBe(false);

    // an onside runner level with the centre-back does not win the race to a ball over the top
    expect(OVER_TOP_EXTRA_ARRIVAL_MARGIN).toBeGreaterThan(0);
    const runner = sim.homeAgents[9];
    const cb = sim.awayAgents[2];
    place(runner, 0.7, 0.5);
    for (const a of sim.awayAgents) if (a !== cb && a.slotIndex !== 0) place(a, 0.3, a.y);
    const runTime = 0.1 / runner.profile.baseMaxSpeed;
    // the centre-back gets there as soon as he does (no head start)
    place(cb, 0.8 - runTime * cb.profile.baseMaxSpeed, 0.5);
    expect(isOverTopRaceWon(runner, 0.8, 0.5, sim.awayAgents)).toBe(false);
    // 0.06 s on him would do for a rolled through ball, not for one that hangs in the air
    expect(THROUGH_BALL_MIN_ARRIVAL_MARGIN + OVER_TOP_EXTRA_ARRIVAL_MARGIN).toBeCloseTo(0.08, 9);
    place(cb, 0.8 - (runTime + 0.06) * cb.profile.baseMaxSpeed, 0.5);
    expect(isOverTopRaceWon(runner, 0.8, 0.5, sim.awayAgents)).toBe(false);
    // ... a real head start is
    place(cb, 0.8 - (runTime + 0.3) * cb.profile.baseMaxSpeed, 0.5);
    expect(isOverTopRaceWon(runner, 0.8, 0.5, sim.awayAgents)).toBe(true);
  });

  it('16. recordBallTouch keeps the touch sequence the offside watch reads', () => {
    const sim = openPlay('v1242-touchseq', 6, 0.5);
    const before = sim.ball.touchSeq ?? 0;
    recordBallTouch(sim.ball, true, 6);
    expect(sim.ball.touchSeq).toBe(before + 1);
  });

  it('17. UI guardrails: no backdrop-blur / zoom in the match views, no meta words on the VAR banner or the release notes', () => {
    for (const src of [pitchMatch2dSrc, liveMatchBroadcastSrc]) {
      expect(src).not.toMatch(/backdrop-blur/);
      expect(src).not.toMatch(/zoom\s*:/);
    }
    for (const title of [VAR_CHECK_TITLE, VAR_VERDICT_TITLE_IFK, VAR_VERDICT_TITLE_NO_GOAL]) {
      expect(title).not.toMatch(/AI|봇|컴퓨터/);
    }
    // v12.54.0 is current; v12.42.0 / v12.42.1 stay in the patch notes (the v12.42.0 tab rolled off
    // the five-tab popup with v12.46.0, the v12.42.1 tab with v12.47.0)
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].version).toBe('v12.53.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 9].version).toBe('v12.51.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 9].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 10].version).toBe('v12.50.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 10].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 11].version).toBe('v12.49.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 11].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 18].version).toBe('v12.42.1');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 19].version).toBe('v12.42.0');
    expect(/\bAI\b|봇|컴퓨터/.test(JSON.stringify(PATCH_NOTES[NOTES_SINCE_V1260 + 18]))).toBe(false);
    expect(/\bAI\b|봇|컴퓨터/.test(JSON.stringify(PATCH_NOTES[NOTES_SINCE_V1260 + 19]))).toBe(false);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    expect(whatsNewSrc).not.toContain('version="v12.42.0"');
    expect(whatsNewSrc).not.toContain('version="v12.42.1"');
  });
});
