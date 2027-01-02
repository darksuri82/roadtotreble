import { describe, expect, it } from 'vitest';
import { FORMATIONS } from '../data/formations';
import { ACTIVE_PLAYERS as PLAYERS } from '../engine/dataLoader';
import {
  createPitchSimState,
  FIXED_DT,
  stepPitchSim,
} from '../engine/pitchSimEngine';
import {
  computeGameStateUrgency,
  sampleExpectedThreat,
} from '../engine/pitchTacticalParams';
import { type FormationId, type ManagerTraitId } from '../types/game';
import type { TacticId } from '../types/league';
import type { Player } from '../types/player';

function makeSquad(formation: FormationId, offset: number): Player[] {
  const slots = FORMATIONS[formation].slots;
  const used = new Set<string>();
  return slots.map((slot, idx) => {
    const match =
      PLAYERS.find(
        (p) =>
          !used.has(p.id) &&
          p.position === slot.position &&
          p.ovr >= 78 &&
          PLAYERS.indexOf(p) >= offset * 12,
      ) ??
      PLAYERS.find((p) => !used.has(p.id) && p.position === slot.position) ??
      PLAYERS[idx + offset * 12];
    used.add(match.id);
    return match;
  });
}

describe('v8.13 — 2D xT/Stall/Pressing/ET Urgency', () => {
  it('1. Karun Singh 12x8 Expected Threat (xT) increases monotonically toward opponent goal & box', () => {
    const ownBox = sampleExpectedThreat(true, 0.08, 0.5);
    const midfield = sampleExpectedThreat(true, 0.50, 0.5);
    const halfSpaceFinalThird = sampleExpectedThreat(true, 0.78, 0.32);
    const oppBoxCenter = sampleExpectedThreat(true, 0.94, 0.5);

    expect(midfield).toBeGreaterThan(ownBox);
    expect(halfSpaceFinalThird).toBeGreaterThan(midfield);
    expect(oppBoxCenter).toBeGreaterThan(halfSpaceFinalThird);
    expect(oppBoxCenter).toBeGreaterThan(0.18);

    // Away team mirrors symmetrically
    const awayOppBox = sampleExpectedThreat(false, 0.06, 0.5);
    expect(awayOppBox).toBeCloseTo(oppBoxCenter, 3);
  });

  it('2. Urgency AI activates at end of 1st half (40-45+), 2nd half (75-90+), ET1 (100-105+) & ET2 (112-120+)', () => {
    const mid1H = computeGameStateUrgency({ minute: 25, scoreDiff: -1, ballDepth: 0.55 });
    const end1H = computeGameStateUrgency({ minute: 44, scoreDiff: -1, ballDepth: 0.58 });
    const end1HTiedOppHalf = computeGameStateUrgency({ minute: 44, scoreDiff: 0, ballDepth: 0.62 });
    const late2H = computeGameStateUrgency({ minute: 85, scoreDiff: -1 });
    const endEt1Trailing = computeGameStateUrgency({ minute: 104, scoreDiff: -1, isKnockoutDecider: true });
    const endEt1Tied = computeGameStateUrgency({ minute: 104, scoreDiff: 0, isKnockoutDecider: true, ballDepth: 0.56 });
    const endEt2Trailing = computeGameStateUrgency({ minute: 118, scoreDiff: -1, isKnockoutDecider: true });
    const endEt2Tied = computeGameStateUrgency({ minute: 118, scoreDiff: 0, isKnockoutDecider: true });

    expect(mid1H.attackUrgency).toBe(0);
    expect(end1H.attackUrgency).toBeGreaterThan(0.45);
    expect(end1HTiedOppHalf.attackUrgency).toBeGreaterThan(0.30);
    expect(late2H.attackUrgency).toBeGreaterThan(0.80);
    expect(late2H.cbBoxJoin).toBe(true);
    expect(endEt1Trailing.attackUrgency).toBeGreaterThan(0.60);
    expect(endEt1Tied.attackUrgency).toBeGreaterThan(0.30);
    expect(endEt2Trailing.attackUrgency).toBeGreaterThan(0.90);
    expect(endEt2Trailing.cbBoxJoin).toBe(true);
    expect(endEt2Tied.attackUrgency).toBeGreaterThan(0.55);
  });

  it('3. Stall Decay & Active Pressing Triggers prevent infinite recycling while preserving progressive xT play', () => {
    const homeStarters = makeSquad('4-3-3', 0);
    const awayStarters = makeSquad('4-2-3-1', 1);

    let totalPositiveXt = 0;
    let totalThirdMan = 0;
    let totalPressTriggers = 0;
    let worstStallStreak = 0;

    for (const seed of ['xt-stall-1', 'xt-stall-2', 'xt-stall-3']) {
      const sim = createPitchSimState({
        seed,
        homeTeamId: 'h',
        awayTeamId: 'a',
        home: {
          formation: '4-3-3',
          tactic: 'possession' as TacticId,
          starters: homeStarters,
          managerTraitId: 'tiki_taka' as ManagerTraitId,
          managerOvr: 88,
        },
        away: {
          formation: '4-2-3-1',
          tactic: 'balanced' as TacticId,
          starters: awayStarters,
          managerTraitId: 'defensive_architect' as ManagerTraitId,
          managerOvr: 85,
        },
        startMinute: 0,
        endMinute: 45,
        half: 1,
        targetHomePossession: 56,
        homeShotsTarget: 7,
        awayShotsTarget: 5,
        homeXgTarget: 1.1,
        awayXgTarget: 0.7,
        homeGoalsSoFar: 0,
        awayGoalsSoFar: 0,
        events: [],
      });

      for (let t = 0; t < 3600 && !sim.completed; t += 1) {
        stepPitchSim(sim, FIXED_DT);
      }

      totalPositiveXt += sim.stats.positiveXtPasses;
      totalThirdMan += sim.stats.thirdManRuns;
      totalPressTriggers += sim.stats.pressingTriggersFired;
      if (sim.stats.maxConsecutiveStallPasses > worstStallStreak) {
        worstStallStreak = sim.stats.maxConsecutiveStallPasses;
      }
    }

    expect(totalPositiveXt).toBeGreaterThan(5);
    expect(totalPositiveXt + totalThirdMan).toBeGreaterThan(20);
    // v12.53 fifteen halves read 75 triggers (v12.52: 67), five a half - these three read 10
    expect(totalPressTriggers).toBeGreaterThanOrEqual(8);
    // Stall Decay + Pressing Triggers cap consecutive non-progressive passes cleanly
    expect(worstStallStreak).toBeLessThanOrEqual(12);
    // ~2.4s alone; the suite's 100-half run (v1245 #2) shares the workers, so allow headroom
  }, 20_000);
});
