import { describe, expect, it } from 'vitest';
import { FORMATIONS } from '../data/formations';
import { calculateTeamRatings } from '../engine/chemistryEngine';
import { buildAiClubRoster, getLeagueById } from '../engine/dataLoader';
import {
  computeExpectedGoals,
  computeRealisticPossession,
  samplePoisson,
  simulateMatch,
  softenExpectedGoals,
  USER_CLUB_ID,
} from '../engine/matchEngine';
import { createPitchSimState, stepPitchSim } from '../engine/pitchSimEngine';
import type { FormationId } from '../types/game';
import type { Club, Fixture, TacticId } from '../types/league';
import type { Player, PlaystyleId, SubPosition } from '../types/player';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function makeSquad(ovr: number, formation: FormationId, prefix: string): Player[] {
  return FORMATIONS[formation].slots.map((slot, idx) => {
    const sub: SubPosition = slot.subPosition;
    const style: PlaystyleId[] =
      sub === 'GK'
        ? ['sweeper_keeper']
        : sub === 'CB'
          ? ['ball_playing_cb']
          : sub === 'CDM'
            ? ['deep_playmaker']
            : sub === 'CM' || sub === 'CAM'
              ? ['playmaker_10']
              : ['complete_forward'];
    return {
      id: `${prefix}-${idx}`,
      name: `${prefix}-P${idx}`,
      position: slot.position,
      mainPositions: [sub],
      secondaryPositions: [],
      ovr,
      nationality: '스페인',
      nationalityCode: 'ES',
      leagueId: 'laliga',
      club: prefix,
      att: ovr,
      mid: ovr,
      def: ovr,
      stamina: 88,
      playstyles: style,
      scoutNote: '',
      isLegend: ovr >= 92,
    };
  });
}

describe('v11.6.1 Uncapped realistic match statistics (possession, xG, shots, Poisson)', () => {
  it('removes the 31..69 possession ceiling while keeping extreme dominance football-realistic', () => {
    // Strictly monotonic without any flat ceiling at 69 or 80
    expect(computeRealisticPossession(0)).toBe(50);
    expect(computeRealisticPossession(25)).toBeGreaterThan(69);
    expect(computeRealisticPossession(45)).toBeGreaterThan(80);
    expect(computeRealisticPossession(-25)).toBeLessThan(31);
    expect(computeRealisticPossession(-45)).toBeLessThan(20);
    expect(computeRealisticPossession(60)).toBeGreaterThan(computeRealisticPossession(45));
    expect(computeRealisticPossession(90)).toBeLessThanOrEqual(99);
    expect(computeRealisticPossession(-90)).toBeGreaterThanOrEqual(1);

    // Real-club dominant matchup (LaLiga top vs bottom, possession vs counter)
    const laliga = getLeagueById('laliga');
    const sorted = [...laliga.clubs].sort((a, b) => b.mid - a.mid);
    const strongClub: Club = { ...sorted[0], defaultTactic: 'possession', formation: '4-3-3' };
    const weakClub: Club = {
      ...sorted[sorted.length - 1],
      defaultTactic: 'counter',
      formation: '4-4-2',
    };
    const strongRoster = buildAiClubRoster(strongClub, 'laliga');
    const weakRoster = buildAiClubRoster(weakClub, 'laliga');

    const rng = createSeededRng(2026);
    const samples: number[] = [];
    for (let i = 0; i < 20; i += 1) {
      const fix: Fixture = {
        id: `real-${i}`,
        round: 1,
        homeTeamId: strongClub.id,
        awayTeamId: weakClub.id,
        played: false,
      };
      const res = simulateMatch(fix, strongClub, weakClub, strongRoster, weakRoster, undefined, rng);
      samples.push(res.homePossession);
    }
    const avgRealDom = samples.reduce((a, b) => a + b, 0) / samples.length;
    expect(avgRealDom).toBeGreaterThan(69);
    expect(avgRealDom).toBeLessThan(86);

    // Super user dream squad (95 OVR, possession + tiki_taka) vs weak counter team (71 OVR)
    const dreamRoster = makeSquad(95, '4-3-3', 'dream');
    const dreamRatings = calculateTeamRatings('4-3-3', dreamRoster, 95, 'tiki_taka');
    const userClub: Club = {
      id: USER_CLUB_ID,
      name: 'Dream FC',
      shortName: 'DRM',
      primaryColor: '#1d4ed8',
      secondaryColor: '#ffffff',
      att: 95,
      mid: 95,
      def: 94,
      formation: '4-3-3',
      defaultTactic: 'possession',
      topScorers: ['dream-P8', 'dream-P9', 'dream-P10'],
      isUser: true,
    };
    const dreamFix: Fixture = {
      id: 'dream-dom',
      round: 5,
      homeTeamId: USER_CLUB_ID,
      awayTeamId: weakClub.id,
      played: false,
    };
    const dreamRes = simulateMatch(
      dreamFix,
      userClub,
      weakClub,
      dreamRoster,
      weakRoster,
      {
        userClubId: USER_CLUB_ID,
        formation: '4-3-3',
        tactic: 'possession',
        chemistry: 95,
        ratings: dreamRatings,
        starters: dreamRoster,
        bench: [],
        managerTraitId: 'tiki_taka',
      },
      createSeededRng(42),
    );
    // Clearly breaks the old 69% cap, yet stays football-realistic (never casually 92:8)
    expect(dreamRes.homePossession).toBeGreaterThanOrEqual(76);
    expect(dreamRes.homePossession).toBeLessThan(90);

    // Away dream squad breaks below the old 31% floor for the home underdog
    const awayFix: Fixture = {
      id: 'dream-away',
      round: 6,
      homeTeamId: weakClub.id,
      awayTeamId: USER_CLUB_ID,
      played: false,
    };
    const awayRes = simulateMatch(
      awayFix,
      weakClub,
      userClub,
      weakRoster,
      dreamRoster,
      {
        userClubId: USER_CLUB_ID,
        formation: '4-3-3',
        tactic: 'possession',
        chemistry: 95,
        ratings: dreamRatings,
        starters: dreamRoster,
        bench: [],
        managerTraitId: 'tiki_taka',
      },
      createSeededRng(43),
    );
    expect(awayRes.homePossession).toBeLessThan(28);
    expect(awayRes.homePossession).toBeGreaterThan(10);
  });

  it('keeps balanced equal-strength matches realistic around 50%', () => {
    const squadA = makeSquad(83, '4-3-3', 'eqA');
    const squadB = makeSquad(83, '4-3-3', 'eqB');
    const clubA: Club = {
      id: 'eq-a',
      name: 'Equal A',
      shortName: 'EQA',
      primaryColor: '#111827',
      secondaryColor: '#ffffff',
      att: 83,
      mid: 83,
      def: 83,
      formation: '4-3-3',
      defaultTactic: 'balanced',
      topScorers: ['eqA-P8', 'eqA-P9', 'eqA-P10'],
    };
    const clubB: Club = { ...clubA, id: 'eq-b', name: 'Equal B', shortName: 'EQB' };
    const rng = createSeededRng(99);
    let sum = 0;
    const n = 30;
    for (let i = 0; i < n; i += 1) {
      const res = simulateMatch(
        { id: `eq-${i}`, round: 1, homeTeamId: clubA.id, awayTeamId: clubB.id, played: false },
        clubA,
        clubB,
        squadA,
        squadB,
        undefined,
        rng,
      );
      sum += res.homePossession;
      expect(res.homeShotsOnTarget).toBeLessThanOrEqual(res.homeShots);
      expect(res.awayShotsOnTarget).toBeLessThanOrEqual(res.awayShots);
    }
    const avg = sum / n;
    expect(avg).toBeGreaterThanOrEqual(48);
    expect(avg).toBeLessThanOrEqual(53);
  });

  it('removes hard 4.10/3.85 xG ceilings and 0.18/0.16 floors with smooth C1 continuation', () => {
    // Normal range is untouched
    expect(softenExpectedGoals(1.5)).toBeCloseTo(1.5, 6);
    expect(softenExpectedGoals(3.2)).toBeCloseTo(3.2, 6);
    // Above 3.60 continues smoothly above 4.10 with no ceiling
    expect(softenExpectedGoals(5.5)).toBeGreaterThan(4.5);
    expect(softenExpectedGoals(9.0)).toBeGreaterThan(softenExpectedGoals(5.5));
    // Below 0.25 drops smoothly below 0.16 without hitting zero
    expect(softenExpectedGoals(0.05)).toBeLessThan(0.16);
    expect(softenExpectedGoals(0.05)).toBeGreaterThan(0.02);

    const dominant = {
      att: 98,
      mid: 96,
      def: 95,
      tacticBonus: 2.5,
      xgBonus: 0.45,
      oppXgPenalty: 0.35,
      possessionBonus: 5,
    };
    const weak = {
      att: 68,
      mid: 68,
      def: 68,
      tacticBonus: -2.5,
      xgBonus: 0,
      oppXgPenalty: 0,
      possessionBonus: 0,
    };
    const { lambdaHome, lambdaAway } = computeExpectedGoals(dominant, weak);
    expect(lambdaHome).toBeGreaterThan(4.5);
    expect(lambdaHome).toBeLessThan(8.5);
    expect(lambdaAway).toBeLessThan(0.16);
    expect(lambdaAway).toBeGreaterThan(0.02);
  });

  it('allows samplePoisson to exceed the old 14-goal ceiling accurately', () => {
    const rng = createSeededRng(12345);
    let maxVal = 0;
    let sum = 0;
    const trials = 400;
    for (let i = 0; i < trials; i += 1) {
      const g = samplePoisson(18, rng);
      if (g > maxVal) maxVal = g;
      sum += g;
    }
    expect(maxVal).toBeGreaterThan(14);
    expect(sum / trials).toBeGreaterThan(16.5);
    expect(sum / trials).toBeLessThan(19.5);
  });

  it('syncs 2D pitch liveMetrics possession past the old 20..80 clamp', () => {
    const homeRoster = makeSquad(95, '4-3-3', 'p2dH');
    const awayRoster = makeSquad(70, '4-4-2', 'p2dA');
    const baseCfg = {
      seed: 'v1161-2d-poss',
      homeTeamId: 'home-club',
      awayTeamId: 'away-club',
      home: {
        formation: '4-3-3' as FormationId,
        tactic: 'possession' as TacticId,
        starters: homeRoster,
        managerTraitId: 'tiki_taka' as const,
        managerOvr: 94,
      },
      away: {
        formation: '4-4-2' as FormationId,
        tactic: 'counter' as TacticId,
        starters: awayRoster,
        managerTraitId: null,
        managerOvr: 76,
      },
      events: [],
      startMinute: 0,
      endMinute: 45,
      half: 1 as const,
      homeShotsTarget: 16,
      awayShotsTarget: 2,
      homeXgTarget: 2.8,
      awayXgTarget: 0.12,
      homeGoalsSoFar: 0,
      awayGoalsSoFar: 0,
    };

    const domState = createPitchSimState({ ...baseCfg, targetHomePossession: 84 });
    for (let i = 0; i < 1200 && !domState.completed; i += 1) {
      stepPitchSim(domState, 0.25);
    }
    expect(domState.completed).toBe(true);
    expect(domState.liveMetrics.homePossession).toBe(84);

    const lowState = createPitchSimState({ ...baseCfg, targetHomePossession: 16 });
    for (let i = 0; i < 1200 && !lowState.completed; i += 1) {
      stepPitchSim(lowState, 0.25);
    }
    expect(lowState.completed).toBe(true);
    expect(lowState.liveMetrics.homePossession).toBe(16);
  });
});
