import { describe, expect, it } from 'vitest';
import {
  evaluateFocusedDevConditionStatus,
  evaluatePostMatchAwakening,
  PREMONITION_PROGRESS_THRESHOLD,
} from '../engine/awakeningEngine';
import { USER_CLUB_ID } from '../engine/matchEngine';
import type { AwakeningPremonitionRecord, ManagerTraitId, PlayerSlotSynergy } from '../types/game';
import type { PlayerSeasonStats } from '../types/league';
import type { Player } from '../types/player';

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: overrides.id ?? 'p-tune',
    name: overrides.name ?? 'Balanced Gem',
    nationality: '잉글랜드',
    nationalityCode: 'GB',
    club: 'Test FC',
    leagueId: 'epl',
    position: 'MF',
    mainPositions: ['CM'],
    secondaryPositions: ['CDM'],
    ovr: 82,
    att: 80,
    mid: 83,
    def: 78,
    stamina: 86,
    playstyles: ['box_to_box'],
    scoutNote: '테스트 유망주',
    isLegend: false,
    ...overrides,
  };
}

function makeSynergy(playerId: string, lineCount: number, slotIndex = 6): PlayerSlotSynergy {
  const neighborBonus = lineCount >= 8 ? 3 : lineCount >= 4 ? 2 : lineCount >= 2 ? 1 : 0;
  return {
    slotIndex,
    playerId,
    neighborBonus,
    managerBonus: 1,
    totalBonus: neighborBonus + 1,
    lineCount,
    baseEffectiveOvr: 82,
    effectiveOvrWithSynergy: 82 + neighborBonus + 1,
    reasons: [],
  };
}

function makeStats(player: Player, appearances: number, avgRating = 7.4): PlayerSeasonStats {
  return {
    playerId: player.id,
    playerName: player.name,
    teamId: USER_CLUB_ID,
    teamName: 'Test FC',
    teamShortName: 'TFC',
    teamPrimaryColor: '#10b981',
    teamSecondaryColor: '#0f172a',
    isUserTeam: true,
    isLegend: false,
    position: player.position,
    mainPositions: player.mainPositions,
    ovr: player.ovr,
    appearances,
    starts: appearances,
    subAppearances: 0,
    minutesPlayed: appearances * 90,
    goals: Math.round(appearances * 0.2),
    assists: Math.round(appearances * 0.2),
    xgSum: appearances * 0.22,
    cleanSheets: Math.round(appearances * 0.3),
    momCount: Math.round(appearances * 0.12),
    ratingSum: appearances * avgRating,
    avgRating,
    positionCounts: { CM: appearances },
  };
}

/**
 * Simulates a focused regular starter across up to `maxMatches` matches with realistic
 * consistent starter ratings/events and returns the match number when premonition & awakening occur.
 */
function simulateFocusedSeason(params: {
  player: Player;
  synLines: number;
  managerTraitId: ManagerTraitId;
  seed: number;
  maxMatches?: number;
}): { premonitionMatch: number | null; awakeningMatch: number | null } {
  const { player, synLines, managerTraitId, seed, maxMatches = 38 } = params;
  const rng = makeSeededRng(seed);
  const starters: (Player | null)[] = Array(11).fill(null);
  starters[6] = player; // 4-3-3 CM slot
  const slotSynergies = { 6: makeSynergy(player.id, synLines, 6) };

  let progress: Record<string, number> = {};
  let premonitions: Record<string, AwakeningPremonitionRecord> = {};
  let premonitionMatch: number | null = null;
  let awakeningMatch: number | null = null;
  let hadPrevGa = false;

  // Deterministic realistic starter rating & G/A profile (avg ~7.38, ~40% G/A)
  for (let m = 1; m <= maxMatches; m += 1) {
    const rRoll = rng();
    const rating =
      rRoll < 0.18
        ? 6.9
        : rRoll < 0.45
          ? 7.2
          : rRoll < 0.72
            ? 7.45
            : rRoll < 0.91
              ? 7.75
              : 8.1;
    const hasGa = rating >= 7.75 ? rng() < 0.65 : rating >= 7.4 ? rng() < 0.35 : rng() < 0.15;
    const goals = hasGa && rng() < 0.5 ? 1 : 0;
    const assists = hasGa && goals === 0 ? 1 : 0;
    const isMom = rating >= 8.0 && rng() < 0.5;
    const isStrongOpponent = rng() < 0.3;

    const res = evaluatePostMatchAwakening({
      starters,
      bench: [],
      formation: '4-3-3',
      matchPlayedNumber: m,
      round: m,
      competition: 'league',
      ratingsByPlayerId: { [player.id]: rating },
      goalsByPlayerId: goals ? { [player.id]: goals } : {},
      assistsByPlayerId: assists ? { [player.id]: assists } : {},
      minutesByPlayerId: { [player.id]: 90 },
      cleanSheet: rng() < 0.3,
      momPlayerId: isMom ? player.id : null,
      isStrongOpponent,
      hadPreviousMatchGaByPlayerId: hadPrevGa ? { [player.id]: true } : {},
      allPlayerStats: { [player.id]: makeStats(player, m, 7.4) },
      slotSynergies,
      managerTraitId,
      focusedPlayerIds: [player.id],
      existingPremonitions: premonitions,
      awakeningProgressByPlayerId: progress,
      rng,
    });

    hadPrevGa = goals + assists >= 1;
    progress = res.nextProgressByPlayerId ?? progress;
    if (res.premonitionTriggered && res.newPremonition && premonitionMatch === null) {
      premonitionMatch = m;
      premonitions = { [player.id]: res.newPremonition };
    }
    if (res.triggered && res.awakenedPlayer?.id === player.id) {
      awakeningMatch = m;
      break;
    }
  }

  return { premonitionMatch, awakeningMatch };
}

describe('Awakening 3-Condition Balance & Tempo Tuning', () => {
  it('1) balances per-match progress across all 3 two-condition pairs without a Synergy < 4 cliff', () => {
    // Manager fit reference: CM with playstyle 'box_to_box'
    // - 'midfield_maestro' => MATCH
    // - 'catenaccio' => MISMATCH
    const measureDelta = (ovr: number, synLines: number, managerTraitId: ManagerTraitId, rating: number, goals: number) => {
      const player = makePlayer({ id: `p-${ovr}-${synLines}-${managerTraitId}`, ovr });
      const starters: (Player | null)[] = Array(11).fill(null);
      starters[6] = player;
      const res = evaluatePostMatchAwakening({
        starters,
        bench: [],
        formation: '4-3-3',
        matchPlayedNumber: 12,
        round: 12,
        competition: 'league',
        ratingsByPlayerId: { [player.id]: rating },
        goalsByPlayerId: goals > 0 ? { [player.id]: goals } : {},
        assistsByPlayerId: {},
        minutesByPlayerId: { [player.id]: 90 },
        cleanSheet: false,
        allPlayerStats: { [player.id]: makeStats(player, 12, 7.4) },
        slotSynergies: { 6: makeSynergy(player.id, synLines, 6) },
        managerTraitId,
        focusedPlayerIds: [player.id],
        awakeningProgressByPlayerId: { [player.id]: 20 },
        rng: () => 0.99,
      });
      return (res.nextProgressByPlayerId?.[player.id] ?? 20) - 20;
    };

    // 3-of-3 (Synergy 4 + OVR 82 + Manager Match)
    const full3 = measureDelta(82, 4, 'midfield_maestro', 7.6, 1);

    // 2-of-3 pairs:
    // Pair A: Synergy 4 + OVR 82 (Manager Mismatch)
    const pairSynOvr = measureDelta(82, 4, 'catenaccio', 7.6, 1);
    // Pair B: Synergy 4 + Manager Match (OVR 86 > 84)
    const pairSynMgr = measureDelta(86, 4, 'midfield_maestro', 7.6, 1);
    // Pair C: OVR 82 + Manager Match (Synergy 3 lines & 2 lines)
    const pairOvrMgr3 = measureDelta(82, 3, 'midfield_maestro', 7.6, 1);
    const pairOvrMgr2 = measureDelta(82, 2, 'midfield_maestro', 7.6, 1);

    // 1-of-3 (OVR 82 only: Synergy 2 lines + Manager Mismatch)
    const single1 = measureDelta(82, 2, 'catenaccio', 7.6, 1);

    // 3-of-3 must clearly outpace every 2-of-3 pair
    expect(full3).toBeGreaterThan(pairSynOvr);
    expect(full3).toBeGreaterThan(pairSynMgr);
    expect(full3).toBeGreaterThan(pairOvrMgr3);

    // All 3 two-condition pairs must stay tightly balanced (within ±35% of each other, no Synergy < 4 cliff)
    const twoPairs = [pairSynOvr, pairSynMgr, pairOvrMgr3, pairOvrMgr2];
    const minPair = Math.min(...twoPairs);
    const maxPair = Math.max(...twoPairs);
    expect(minPair).toBeGreaterThanOrEqual(1.8);
    expect(maxPair / minPair).toBeLessThanOrEqual(1.35);
    // 3-of-3 must be at least 2x faster than 2-of-3 pairs
    expect(full3 / maxPair).toBeGreaterThanOrEqual(2.0);

    // 1-of-3 must be significantly slower than every 2-of-3 pair
    expect(single1).toBeLessThan(minPair * 0.4);

    // All 3 two-condition pairs must be able to unlock Premonition (never artificially capped at 95%)
    const condSynOvr = evaluateFocusedDevConditionStatus({
      player: makePlayer({ ovr: 82 }),
      slotIndex: 6,
      formation: '4-3-3',
      slotSynergy: makeSynergy('a', 4, 6),
      managerTraitId: 'catenaccio',
      seasonAvgRating: 7.4,
    });
    const condSynMgr = evaluateFocusedDevConditionStatus({
      player: makePlayer({ ovr: 86 }),
      slotIndex: 6,
      formation: '4-3-3',
      slotSynergy: makeSynergy('b', 4, 6),
      managerTraitId: 'midfield_maestro',
      seasonAvgRating: 7.4,
    });
    const condOvrMgr = evaluateFocusedDevConditionStatus({
      player: makePlayer({ ovr: 82 }),
      slotIndex: 6,
      formation: '4-3-3',
      slotSynergy: makeSynergy('c', 3, 6),
      managerTraitId: 'midfield_maestro',
      seasonAvgRating: 7.4,
    });
    expect(condSynOvr.canReachPremonition).toBe(true);
    expect(condSynMgr.canReachPremonition).toBe(true);
    expect(condOvrMgr.canReachPremonition).toBe(true);
  });

  it('2) prevents <10-match early awakening for 3-of-3 normal players and hits ~26-33G (3/3), ~20-26G (Youth 3/3) & ~56-76G (2/3) tempo (v12.43.0)', () => {
    const normal3Player = makePlayer({ id: 'norm-3', ovr: 82 });

    // Deterministic 9-match strong run check: must NOT reach 100% premonition or awaken within 9 matches
    const starters: (Player | null)[] = Array(11).fill(null);
    starters[6] = normal3Player;
    let prog: Record<string, number> = {};
    let awakenedIn9 = false;
    let premonitionIn9 = false;
    for (let m = 1; m <= 9; m += 1) {
      const res = evaluatePostMatchAwakening({
        starters,
        bench: [],
        formation: '4-3-3',
        matchPlayedNumber: m,
        round: m,
        competition: 'league',
        ratingsByPlayerId: { [normal3Player.id]: 7.6 },
        goalsByPlayerId: m % 2 === 0 ? { [normal3Player.id]: 1 } : {},
        assistsByPlayerId: {},
        minutesByPlayerId: { [normal3Player.id]: 90 },
        cleanSheet: false,
        allPlayerStats: { [normal3Player.id]: makeStats(normal3Player, m, 7.6) },
        slotSynergies: { 6: makeSynergy(normal3Player.id, 4, 6) },
        managerTraitId: 'midfield_maestro',
        focusedPlayerIds: [normal3Player.id],
        awakeningProgressByPlayerId: prog,
        rng: () => 0.5,
      });
      prog = res.nextProgressByPlayerId ?? prog;
      if (res.premonitionTriggered) premonitionIn9 = true;
      if (res.triggered) awakenedIn9 = true;
    }
    expect(premonitionIn9).toBe(false);
    expect(awakenedIn9).toBe(false);
    expect(prog[normal3Player.id]).toBeLessThan(PREMONITION_PROGRESS_THRESHOLD);

    // 120-season Monte Carlo check for average awakening match across 3/3, all three 2/3 pairs, and Homegrown Youth
    const TRIALS = 120;
    const avgAwakeningMatch = (
      ovr: number,
      synLines: number,
      trait: ManagerTraitId,
      isHomegrown = false,
      maxMatches = 42,
    ) => {
      const premMatches: number[] = [];
      const awkMatches: number[] = [];
      for (let t = 0; t < TRIALS; t += 1) {
        const p = makePlayer({
          id: `mc-${ovr}-${synLines}-${trait}-${t}`,
          ovr,
          isHomegrownYouth: isHomegrown,
          isYouthAcademy: isHomegrown,
        });
        const out = simulateFocusedSeason({
          player: p,
          synLines,
          managerTraitId: trait,
          seed: 70000 + t * 97,
          maxMatches,
        });
        if (out.premonitionMatch !== null) premMatches.push(out.premonitionMatch);
        if (out.awakeningMatch !== null) awkMatches.push(out.awakeningMatch);
      }
      return {
        premRate: premMatches.length / TRIALS,
        premAvg: premMatches.reduce((a, b) => a + b, 0) / Math.max(1, premMatches.length),
        rate: awkMatches.length / TRIALS,
        avg: awkMatches.reduce((a, b) => a + b, 0) / Math.max(1, awkMatches.length),
      };
    };

    const res3of3_82 = avgAwakeningMatch(82, 4, 'midfield_maestro', false, 45);
    const res3of3_80 = avgAwakeningMatch(80, 4, 'midfield_maestro', false, 45);
    const resYouth3of3 = avgAwakeningMatch(78, 4, 'midfield_maestro', true, 45);
    const res2SynOvr = avgAwakeningMatch(82, 4, 'catenaccio', false, 90);
    const res2SynMgr = avgAwakeningMatch(86, 4, 'midfield_maestro', false, 90);
    const res2OvrMgr3 = avgAwakeningMatch(82, 3, 'midfield_maestro', false, 90);
    const res2OvrMgr2 = avgAwakeningMatch(82, 2, 'midfield_maestro', false, 90);
    const res1Only = avgAwakeningMatch(82, 2, 'catenaccio', false, 38);

    console.log(
      '[Awakening Tuning 120-Season Sim]',
      JSON.stringify({
        '3/3_OVR82': { prem: +res3of3_82.premAvg.toFixed(1), awk: +res3of3_82.avg.toFixed(1), rate: +(res3of3_82.rate * 100).toFixed(0) },
        '3/3_OVR80': { prem: +res3of3_80.premAvg.toFixed(1), awk: +res3of3_80.avg.toFixed(1), rate: +(res3of3_80.rate * 100).toFixed(0) },
        '3/3_Youth78': { prem: +resYouth3of3.premAvg.toFixed(1), awk: +resYouth3of3.avg.toFixed(1), rate: +(resYouth3of3.rate * 100).toFixed(0) },
        '2/3_Syn+OVR': { prem: +res2SynOvr.premAvg.toFixed(1), awk: +res2SynOvr.avg.toFixed(1), rate: +(res2SynOvr.rate * 100).toFixed(0) },
        '2/3_Syn+Mgr(86)': { prem: +res2SynMgr.premAvg.toFixed(1), awk: +res2SynMgr.avg.toFixed(1), rate: +(res2SynMgr.rate * 100).toFixed(0) },
        '2/3_OVR+Mgr(3L)': { prem: +res2OvrMgr3.premAvg.toFixed(1), awk: +res2OvrMgr3.avg.toFixed(1), rate: +(res2OvrMgr3.rate * 100).toFixed(0) },
        '2/3_OVR+Mgr(2L)': { prem: +res2OvrMgr2.premAvg.toFixed(1), awk: +res2OvrMgr2.avg.toFixed(1), rate: +(res2OvrMgr2.rate * 100).toFixed(0) },
        '1/3_OVR_only': { prem: +res1Only.premAvg.toFixed(1), awk: +res1Only.avg.toFixed(1), rate: +(res1Only.rate * 100).toFixed(0) },
      }),
    );

    const res3of3 = res3of3_82;

    // v12.43.0 (~15~22% slower): 3-of-3 normal reliably awakens inside ~26..33 matches
    // v12.64.0: focused pace ×0.85 → ~29..37 matches, still inside one 38-match league season
    expect(res3of3.rate).toBeGreaterThanOrEqual(0.95);
    expect(res3of3.avg).toBeGreaterThanOrEqual(25.5);
    expect(res3of3.avg).toBeLessThanOrEqual(38);

    // Homegrown youth keeps clear speed advantage over normal 3-of-3 (~20..26 matches, +30% kept)
    expect(resYouth3of3.avg).toBeLessThan(res3of3.avg);
    expect(resYouth3of3.avg).toBeGreaterThanOrEqual(18.5);
    expect(resYouth3of3.avg).toBeLessThanOrEqual(32); // v12.64.0: pace ×0.85 (was 27)

    // All three 2-of-3 pairs land in ~56..76 match window (>1.85x slower than 3-of-3)
    for (const r of [res2SynOvr, res2SynMgr, res2OvrMgr3, res2OvrMgr2]) {
      expect(r.avg).toBeGreaterThanOrEqual(52);
      expect(r.avg).toBeLessThanOrEqual(94); // v12.64.0: pace ×0.85 (was 80)
      expect(r.avg / res3of3.avg).toBeGreaterThanOrEqual(1.85);
    }
    // 1-of-3 rarely ever pops inside a 38-match season
    expect(res1Only.rate).toBeLessThanOrEqual(0.05);
  });

  it('3) continues safely from existing in-progress save gauges without NaN or negative values', () => {
    const p = makePlayer({ id: 'save-safe', ovr: 81 });
    const starters: (Player | null)[] = Array(11).fill(null);
    starters[6] = p;

    for (const prev of [0, 48, 94, Number.NaN, -15]) {
      const res = evaluatePostMatchAwakening({
        starters,
        bench: [],
        formation: '4-3-3',
        matchPlayedNumber: 12,
        round: 12,
        competition: 'league',
        ratingsByPlayerId: { [p.id]: 7.4 },
        goalsByPlayerId: {},
        assistsByPlayerId: {},
        minutesByPlayerId: { [p.id]: 90 },
        cleanSheet: false,
        allPlayerStats: { [p.id]: makeStats(p, 12, 7.4) },
        slotSynergies: { 6: makeSynergy(p.id, 4, 6) },
        managerTraitId: 'midfield_maestro',
        focusedPlayerIds: [p.id],
        awakeningProgressByPlayerId: { [p.id]: prev },
        rng: () => 0.99,
      });
      const nextVal = res.nextProgressByPlayerId?.[p.id];
      expect(typeof nextVal).toBe('number');
      expect(Number.isFinite(nextVal)).toBe(true);
      expect(nextVal!).toBeGreaterThanOrEqual(0);
      expect(nextVal!).toBeLessThanOrEqual(PREMONITION_PROGRESS_THRESHOLD);
    }
  });
});
