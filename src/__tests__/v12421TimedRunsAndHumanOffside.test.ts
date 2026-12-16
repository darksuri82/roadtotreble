import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { FORMATIONS } from '../data/formations';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import { evaluatePassEpv, OFFSIDE_PASS_COMPLETION } from '../engine/pitchEpvDecision';
import {
  buildOffsideSnapshot,
  computeOffsideLineX,
  isInOffsidePosition,
  OFFSIDE_CHALLENGE_RADIUS,
  PASSER_SCAN_LAG_MAX_SEC,
  PASSER_SCAN_LAG_MIN_SEC,
  resolvePasserScanLagSec,
  resolveRunUpSec,
  resolveTimedRunBiasSec,
  resolveTimedRunLeadSec,
  resolveTimedRunSpreadSec,
  stepOffsideWatch,
  TIMED_RUN_GIVE_UP_SEC,
} from '../engine/pitchOffsideEngine';
import type { TimedRunStyle } from '../engine/pitchOffsideEngine';
import { createPitchSimState, indexMatchEventsWithStableKeys, stepPitchSim } from '../engine/pitchSimEngine';
import type { PitchSimState, PlayerAgentState } from '../engine/pitchSimTypes';
import { resolveLinePinWeight, resolveLineReadErrorX } from '../engine/pitchTacticalAiEngine';
import type { FormationId } from '../types/game';
import type { TacticId } from '../types/league';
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

function makeSim(seed: string, homeTactic: TacticId = 'balanced', awayTactic: TacticId = 'balanced'): PitchSimState {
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
    events: indexMatchEventsWithStableKeys([]).map(({ key, ev }) => ({ key, event: ev })),
    half: 1,
    startMinute: 1,
    endMinute: 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
  });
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

const STYLE_BASE: TimedRunStyle = {
  iq: 75,
  shoulderRunner: false,
  targetMan: false,
  passLengthBias: 0,
  counterSprintUrgency: 0.5,
  buildUpPatience: 0.5,
  rushedCounter: false,
};

function leadSamples(style: TimedRunStyle, n = 3000): number[] {
  const out: number[] = [];
  for (let k = 0; k < n; k += 1) out.push(resolveTimedRunLeadSec(`t|${k}|${k * 13}`, style));
  return out.sort((a, b) => a - b);
}

function mean(v: number[]): number {
  return v.reduce((s, x) => s + x, 0) / Math.max(1, v.length);
}

// ----------------------------------------------------------------------------
// 1. the runner times his run - by IQ, role and team style
// ----------------------------------------------------------------------------

describe('v12.42.1 timed runs: the runner goes a beat before the ball is played', () => {
  it('1. the timing draw is deterministic (no match RNG) and bell-shaped around his style', () => {
    expect(resolveTimedRunLeadSec('k|1', STYLE_BASE)).toBe(resolveTimedRunLeadSec('k|1', STYLE_BASE));
    const v = leadSamples(STYLE_BASE);
    const median = v[Math.floor(v.length / 2)];
    // the median sits near his style's bias, the tails are thinner than the middle
    expect(Math.abs(median - Math.max(0, resolveTimedRunBiasSec(STYLE_BASE)))).toBeLessThan(0.05);
    const spread = resolveTimedRunSpreadSec(STYLE_BASE);
    const inside = v.filter((x) => Math.abs(x - median) < spread).length / v.length;
    expect(inside).toBeGreaterThan(0.55);
    expect(inside).toBeLessThan(0.85);
  });

  it('2. a low-IQ runner is all over the place, a sharp one is consistent and a touch later', () => {
    const low = { ...STYLE_BASE, iq: 55 };
    const high = { ...STYLE_BASE, iq: 92 };
    expect(resolveTimedRunSpreadSec(low)).toBeGreaterThan(resolveTimedRunSpreadSec(high) * 1.6);
    expect(resolveTimedRunBiasSec(low)).toBeGreaterThan(resolveTimedRunBiasSec(high));
    expect(mean(leadSamples(low))).toBeGreaterThan(mean(leadSamples(high)));
  });

  it('3. the style decides how early he gambles: a direct counter line-breaker vs a patient side target man', () => {
    const gambler: TimedRunStyle = {
      ...STYLE_BASE,
      shoulderRunner: true,
      passLengthBias: 0.76,
      counterSprintUrgency: 0.94,
      buildUpPatience: 0.22,
      rushedCounter: true,
    };
    const patient: TimedRunStyle = {
      ...STYLE_BASE,
      targetMan: true,
      passLengthBias: -0.62,
      counterSprintUrgency: 0.28,
      buildUpPatience: 0.86,
    };
    expect(resolveTimedRunBiasSec(gambler) - resolveTimedRunBiasSec(patient)).toBeGreaterThan(0.3);
    expect(mean(leadSamples(gambler))).toBeGreaterThan(mean(leadSamples(patient)) + 0.25);
  });

  it('4. he reads his own run-up: from deeper or from a standing start he has to go sooner', () => {
    const standing = resolveRunUpSec(0.05, 0, 0.35, 0.15);
    const flying = resolveRunUpSec(0.05, 0.15, 0.35, 0.15);
    const deeper = resolveRunUpSec(0.1, 0, 0.35, 0.15);
    expect(resolveRunUpSec(0, 0, 0.35, 0.15)).toBe(0);
    expect(flying).toBeCloseTo(0.05 / 0.15, 6);
    expect(standing).toBeGreaterThan(flying);
    expect(deeper).toBeGreaterThan(standing);
    // physically: 0.5 a t^2 + vMax (t - tAcc) covers the distance
    const tAcc = 0.15 / 0.35;
    expect(deeper).toBeCloseTo(tAcc + (0.1 - 0.5 * 0.35 * tAcc * tAcc) / 0.15, 6);
    expect(TIMED_RUN_GIVE_UP_SEC).toBeLessThanOrEqual(0.3);
  });
});

// ----------------------------------------------------------------------------
// 2. the passer plays on his last look up
// ----------------------------------------------------------------------------

describe('v12.42.1 the passer: a human picture of the line', () => {
  it('5. the picture is 0.25 - 0.55 s old, younger for a sharp passer', () => {
    expect(resolvePasserScanLagSec(0)).toBeCloseTo(PASSER_SCAN_LAG_MAX_SEC, 6);
    expect(resolvePasserScanLagSec(1)).toBeCloseTo(PASSER_SCAN_LAG_MIN_SEC, 6);
    expect(resolvePasserScanLagSec(0.3)).toBeGreaterThan(resolvePasserScanLagSec(0.8));
    expect(PASSER_SCAN_LAG_MIN_SEC).toBeGreaterThanOrEqual(0.2);
    expect(PASSER_SCAN_LAG_MAX_SEC).toBeLessThanOrEqual(0.6);
  });

  it('6. a runner who looked onside on his last look plays as onside to him; a clear one he saw is read', () => {
    const sim = makeSim('v12421-epv');
    const carrier = sim.homeAgents[6];
    carrier.profile.footballIq = 80;
    place(carrier, 0.55, 0.5);
    const runner = sim.homeAgents[9];
    place(runner, 0.79, 0.5);
    sim.awayAgents.forEach((d, i) => place(d, i === 0 ? 0.97 : 0.77 + (i % 3) * 0.01, 0.2 + (i % 6) * 0.11));
    const base = {
      carrier,
      receiver: runner,
      isHome: true,
      destX: 0.84,
      destY: 0.5,
      flightType: 'through_ball' as const,
      laneSafety: 0.85,
      cutU: null,
      arrivalClearance: 0.7,
      defenders: sim.awayAgents,
      teammates: sim.homeAgents,
      atkDoctrine: sim.homeDoctrine,
      pressure01: 0.1,
      iqNorm: 0.7,
      composureNorm: 0.7,
    };
    const onside = evaluatePassEpv(base);
    // 2.6 m beyond now, but onside on his last look up (the runner went early since)
    const unseen = evaluatePassEpv({
      ...base,
      receiverOffside: true,
      receiverOffsideExcess: 0.025,
      receiverSeenOffsideExcess: -0.01,
    });
    // 2.6 m beyond and he saw it
    const seen = evaluatePassEpv({
      ...base,
      receiverOffside: true,
      receiverOffsideExcess: 0.025,
      receiverSeenOffsideExcess: 0.025,
    });
    // the flag is real either way
    expect(unseen.pComp).toBe(OFFSIDE_PASS_COMPLETION);
    expect(seen.pComp).toBe(OFFSIDE_PASS_COMPLETION);
    // ... but only the one he saw is read as offside
    expect(onside.pPerceived - unseen.pPerceived).toBeLessThan(0.05);
    expect(seen.pPerceived).toBeLessThan(unseen.pPerceived - 0.2);
  });
});

// ----------------------------------------------------------------------------
// 3. the line: pinned by strikers, misjudged a little, stepped up by a disciplined back line
// ----------------------------------------------------------------------------

describe('v12.42.1 riding the line', () => {
  it('7. a line-breaker lives on the shoulder, a target man comes short; a direct side pins it more', () => {
    const sim = makeSim('v12421-pin', 'counter', 'possession');
    const st = sim.homeAgents.find((a) => a.profile.subPosition === 'ST')!;
    const role = st.profile.assignedRole;
    st.profile.assignedRole = 'line_breaker_st';
    const breaker = resolveLinePinWeight(st, sim.homeDoctrine);
    st.profile.assignedRole = 'target_man';
    const target = resolveLinePinWeight(st, sim.homeDoctrine);
    st.profile.assignedRole = role;
    expect(breaker).toBeGreaterThan(target + 0.4);
    // the same striker in a counter side vs a possession side
    expect(resolveLinePinWeight(st, sim.homeDoctrine)).toBeGreaterThan(resolveLinePinWeight(st, sim.awayDoctrine));
    // a centre-back never pins it
    expect(resolveLinePinWeight(sim.homeAgents[2], sim.homeDoctrine)).toBe(0);
  });

  it('8. nobody reads the line to the centimetre: a low-IQ forward misjudges it by more, deterministically', () => {
    const sim = makeSim('v12421-read');
    const amp = (iq: number) => {
      let m = 0;
      for (let t = 0; t < 200; t += 1) {
        sim.simTime = t * 2.5;
        m = Math.max(m, Math.abs(resolveLineReadErrorX(sim, true, 9, iq)));
      }
      return m;
    };
    expect(amp(55)).toBeGreaterThan(amp(90) * 2);
    expect(amp(55)).toBeLessThan(0.02);
    sim.simTime = 12.3;
    expect(resolveLineReadErrorX(sim, true, 9, 60)).toBe(resolveLineReadErrorX(sim, true, 9, 60));
  });

  it('9. a runner riding the line sets off before the release he reads and is beyond it when it comes early', () => {
    const sim = makeSim('v12421-ride');
    sim.restart = null;
    sim.director = null;
    sim.kickoffPending = null;
    sim.activeSkillMove = null;
    sim.activeDuel = null;
    sim.possessionIsHome = true;
    sim.simTime = 20;
    const carrier = sim.homeAgents[6];
    place(carrier, 0.6, 0.5);
    sim.ball.ownerTeamIsHome = true;
    sim.ball.ownerIdx = 6;
    sim.ball.x = 0.6;
    sim.ball.y = 0.5;
    sim.awayAgents.forEach((d, i) => place(d, i === 0 ? 0.97 : 0.8, 0.15 + (i % 10) * 0.075));
    const st = sim.homeAgents.find((a) => a.profile.subPosition === 'ST')!;
    st.profile.assignedRole = 'line_breaker_st';
    st.profile.footballIq = 55;
    place(st, 0.79, 0.5);
    // the carrier is about to play it
    sim.carrierHoldTimer = 0;
    sim.carrierDecisionDelay = 9;
    let wentAt = -1;
    for (let k = 0; k < 40 && wentAt < 0; k += 1) {
      sim.carrierDecisionDelay = 1.0 - k / 60;
      sim.carrierHoldTimer = 0;
      stepPitchSim(sim, 1 / 60);
      if (st.timedRunGoAt !== null && st.timedRunGoAt !== undefined) wentAt = k;
      sim.ball.ownerTeamIsHome = true;
      sim.ball.ownerIdx = 6;
    }
    expect(wentAt).toBeGreaterThanOrEqual(0);
    expect(st.timedRunReleaseAt ?? 0).toBeGreaterThan(sim.simTime - 1 / 60);
    // he is on his way beyond the line (v12.50 real legs: ~10 m/s^2 from a standstill, so about 0.75 s
    // to clear a line that also drops back)
    for (let k = 0; k < 45; k += 1) {
      sim.carrierHoldTimer = 0;
      sim.carrierDecisionDelay = 0.5;
      stepPitchSim(sim, 1 / 60);
      sim.ball.ownerTeamIsHome = true;
      sim.ball.ownerIdx = 6;
    }
    expect(st.vx).toBeGreaterThan(0.05);
    expect(isInOffsidePosition(st.x, computeOffsideLineX(sim.awayAgents, sim.ball.x, true), true)).toBe(true);
  });
});

// ----------------------------------------------------------------------------
// 4. Law 11 interference: challenging the defender who gets there first
// ----------------------------------------------------------------------------

describe('v12.42.1 Law 11: the offside target challenging for the ball', () => {
  function defenderReachesItFirst(gap: number, offenderVx: number, target = true) {
    const sim = makeSim('v12421-challenge');
    sim.restart = null;
    sim.director = null;
    sim.kickoffPending = null;
    sim.awayAgents.forEach((d, i) => place(d, i === 0 ? 0.97 : 0.8, 0.15 + (i % 10) * 0.075));
    sim.homeAgents.forEach((a, i) => place(a, 0.45, 0.1 + i * 0.07));
    const runner = sim.homeAgents[9];
    place(runner, 0.86, 0.5);
    sim.ball.x = 0.6;
    sim.ball.y = 0.5;
    const snap = buildOffsideSnapshot(sim, true, 6);
    snap.targetIdx = target ? 9 : 8;
    sim.passOffsideSnapshot = snap;
    // the pass is played toward him and a centre-back gets to it first
    sim.ball.x = 0.86 + gap;
    sim.ball.y = 0.5;
    runner.vx = offenderVx;
    sim.ball.touchSeq = snap.seq + 1;
    sim.ball.lastTouchTeamIsHome = false;
    sim.ball.lastTouchIdx = 3;
    return { call: stepOffsideWatch(sim), sim, snap };
  }

  it('10. flagged when he is right there going for it; not when far off, turning away, or not the one it was played to', () => {
    const { call, sim, snap } = defenderReachesItFirst(0.02, 0.08);
    expect(snap.offsideIdxs).toContain(9);
    expect(call?.offenderIdx).toBe(9);
    expect(call?.margin ?? 0).toBeGreaterThan(0.05);
    expect(sim.stats.offsideChallengeCalls).toBe(1);
    expect(sim.passOffsideSnapshot).toBeNull();
    // right on top of it he is in it even standing
    expect(defenderReachesItFirst(0.008, -0.05).call?.offenderIdx).toBe(9);
    // a few metres off but jogging away: not involved
    expect(defenderReachesItFirst(0.02, -0.05).call).toBeNull();
    // too far to be challenging
    expect(defenderReachesItFirst(OFFSIDE_CHALLENGE_RADIUS + 0.02, 0.12).call).toBeNull();
    // the ball was played to someone else: a defender's play clears the picture
    expect(defenderReachesItFirst(0.02, 0.08, false).call).toBeNull();
  });
});

// ----------------------------------------------------------------------------
// 5. release
// ----------------------------------------------------------------------------

describe('v12.42.1 release', () => {
  it('11. v12.42.1 stays in the patch notes after v12.53.0 (its popup tab rolled off), no meta words', () => {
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
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 18].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 19].version).toBe('v12.42.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 19].tag).toBe('MAJOR');
    expect(/\bAI\b|봇|컴퓨터/.test(JSON.stringify(PATCH_NOTES[NOTES_SINCE_V1260 + 18]))).toBe(false);
    expect(/\bAI\b|봇|컴퓨터/.test(whatsNewSrc)).toBe(false);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    // v12.47.0: the v12.42.1 tab rolled off the five-tab popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.42.1"');
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
  });
});
