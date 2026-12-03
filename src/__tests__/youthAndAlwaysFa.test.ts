import { describe, expect, it } from 'vitest';
import {
  ALWAYS_FA_GENERAL_MAX_OVR,
  ALWAYS_FA_GENERAL_MIN_OVR,
  ALWAYS_FA_MAX_LISTINGS,
  ALWAYS_FA_MIN_LISTINGS,
  ALWAYS_FA_RARE_VET_MIN_AGE,
  ALWAYS_FA_RARE_VET_OVR,
  executeAlwaysFaSigning,
  getAlwaysFaMarketListings,
  MAX_ALWAYS_FA_SIGNINGS_PER_SEASON,
  syncOrRotateAlwaysFaMarket,
} from '../engine/alwaysFaMarketEngine';
import { evaluatePostMatchAwakening } from '../engine/awakeningEngine';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import {
  evaluatePlayerOffseasonEvolution,
  getPlayerAge,
} from '../engine/dynastyAgingEngine';
import {
  buildExpiringContractsList,
  computeOffseasonFinanceSummary,
  countSquadPlayers,
} from '../engine/offseasonEngine';
import { assertGlobalRosterIntegrity } from '../engine/rosterIntegrity';
import {
  ACADEMY_MAX_OPENING_AGE,
  ACADEMY_MAX_OPENING_OVR,
  ACADEMY_MAX_SLOTS,
  ACADEMY_MIN_OPENING_AGE,
  ACADEMY_MIN_OPENING_OVR,
  evaluateMidseasonAcademyGrowth,
  evaluateOffseasonAcademyGrowthAndRefill,
  executeAcademyYouthCallUp,
} from '../engine/youthAcademyEngine';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import {
  createInitialState,
  gameReducer,
  loadSavedGameState,
} from '../store/GameContext';
import type { GameState } from '../types/game';
import type { LeagueId, PlayerSeasonStats } from '../types/league';
import type { Player } from '../types/player';

function makeSeededRng(seedStart: number): () => number {
  let s = seedStart >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildDraftedCareerState(leagueId: LeagueId = 'epl'): GameState {
  let st = createInitialState();
  st = gameReducer(st, { type: 'START_NEW_CAREER' });
  st = gameReducer(st, { type: 'PROCEED_TO_MANAGER_ROULETTE' });
  st = gameReducer(st, {
    type: 'SELECT_MANAGER_TRAIT',
    payload: { traitId: MANAGER_TRAIT_LIST[0].id },
  });
  st = gameReducer(st, { type: 'CONFIRM_MANAGER_TRAIT' });
  st = gameReducer(st, { type: 'AUTO_COMPLETE_DRAFT' });
  st = gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId } });
  expect(st.phase).toBe('season');
  expect(st.season).not.toBeNull();
  return st;
}

describe('Phase 2: Homegrown Youth Academy & Always-On FA Market', () => {
  it('1) Season 1 opens with 3 balanced homegrown youth (17~19yo, OVR 70~75) and anytime €0 call-up moves released player to freeAgentPool with 0 duplicates', () => {
    const st = buildDraftedCareerState('epl');
    const academy = st.season!.academyYouth ?? [];

    expect(academy.length).toBe(ACADEMY_MAX_SLOTS);
    const posSet = new Set(academy.map((p) => p.position));
    expect(posSet.size).toBe(3);
    expect(posSet.has('FW')).toBe(true);
    expect(posSet.has('MF')).toBe(true);
    expect(posSet.has('DF')).toBe(true);

    for (const y of academy) {
      expect(y.isHomegrownYouth).toBe(true);
      expect(y.isYouthAcademy).toBe(true);
      expect(y.academyInitialOvr).toBe(y.ovr);
      expect(y.ovr).toBeGreaterThanOrEqual(ACADEMY_MIN_OPENING_OVR);
      expect(y.ovr).toBeLessThanOrEqual(ACADEMY_MAX_OPENING_OVR);
      const age = getPlayerAge(y);
      expect(age).toBeGreaterThanOrEqual(ACADEMY_MIN_OPENING_AGE);
      expect(age).toBeLessThanOrEqual(ACADEMY_MAX_OPENING_AGE);
    }

    expect(assertGlobalRosterIntegrity(st).ok).toBe(true);

    // Pick a non-sole-GK outfield player from bench/starters to swap out
    const youthToCallUp = academy[0];
    const allSquad = [...st.starters, ...st.bench].filter(
      (p): p is Player => p !== null,
    );
    const soleGk = allSquad.find(
      (p) =>
        p.position === 'GK' &&
        allSquad.filter((x) => x.position === 'GK').length === 1,
    );
    if (soleGk) {
      const blockedGkRes = executeAcademyYouthCallUp(st, {
        youthPlayerId: youthToCallUp.id,
        releasePlayerId: soleGk.id,
      });
      expect(blockedGkRes.promotedPlayer).toBeNull();
      expect(blockedGkRes.error).toContain('골키퍼');
    }

    const releaseCandidate = allSquad.find((p) => p.position !== 'GK')!;
    const cashBefore = st.season!.budgetState!.transferCashM;

    const afterCallUp = gameReducer(st, {
      type: 'CALL_UP_ACADEMY_YOUTH',
      payload: {
        youthPlayerId: youthToCallUp.id,
        releasePlayerId: releaseCandidate.id,
      },
    });

    // Free €0 call-up, exact 16 players maintained
    expect(afterCallUp.season!.budgetState!.transferCashM).toBe(cashBefore);
    expect(countSquadPlayers(afterCallUp.starters, afterCallUp.bench)).toBe(16);
    expect(
      [...afterCallUp.starters, ...afterCallUp.bench].some(
        (p) => p?.id === youthToCallUp.id,
      ),
    ).toBe(true);
    expect(
      (afterCallUp.season!.academyYouth ?? []).some(
        (p) => p.id === youthToCallUp.id,
      ),
    ).toBe(false);
    expect(afterCallUp.season!.academyYouth!.length).toBe(2);

    // Released player MUST immediately appear in freeAgentPool & top of Always-On FA Market as [최근 방출]
    expect(
      afterCallUp.season!.freeAgentPool!.some((p) => p.id === releaseCandidate.id),
    ).toBe(true);
    const listings = getAlwaysFaMarketListings(afterCallUp.season!);
    expect(listings[0].player.id).toBe(releaseCandidate.id);
    expect(listings[0].isRecentlyReleased).toBe(true);

    // Global roster integrity: 0 duplicate IDs
    const integrity = assertGlobalRosterIntegrity(afterCallUp);
    expect(integrity.ok).toBe(true);
    expect(integrity.duplicates).toEqual([]);

    // Empty-slot call-up (15 players): promotes directly at €0 without needing releasePlayerId
    const with15: GameState = {
      ...afterCallUp,
      bench: afterCallUp.bench.map((p, idx) => (idx === 4 ? null : p)),
    };
    expect(countSquadPlayers(with15.starters, with15.bench)).toBe(15);
    const secondYouth = with15.season!.academyYouth![0];
    const afterEmptyCallUp = gameReducer(with15, {
      type: 'CALL_UP_ACADEMY_YOUTH',
      payload: { youthPlayerId: secondYouth.id },
    });
    expect(
      countSquadPlayers(afterEmptyCallUp.starters, afterEmptyCallUp.bench),
    ).toBe(16);
    expect(assertGlobalRosterIntegrity(afterEmptyCallUp).ok).toBe(true);

    // Offseason entry refills academy back to 3 players
    const refillRes = evaluateOffseasonAcademyGrowthAndRefill({
      academyYouth: afterEmptyCallUp.season!.academyYouth!,
      leagueId: 'epl',
      userClubName: st.userClub.name,
      targetSeasonNumber: 2,
      rng: makeSeededRng(42),
    });
    expect(refillRes.nextAcademyYouth.length).toBe(ACADEMY_MAX_SLOTS);
    expect(refillRes.newRecruits.length).toBe(2);
  });

  it('2) Homegrown Youth 3 Perks (0 adaptation, +30% training speed, upkeep & renewal exemption) and 1st-team rapid growth (+2~+8) work in core engines', () => {
    const baseTemplate = ACTIVE_PLAYERS.find(
      (p) => p.position === 'MF' && p.ovr >= 74 && p.ovr <= 77,
    )!;
    const regularPlayer: Player = {
      ...baseTemplate,
      id: 'test-regular-mf',
      ovr: 75,
      age: 19,
      potentialCap: 90,
      isHomegrownYouth: false,
      isYouthAcademy: false,
    };
    const homegrownPlayer: Player = {
      ...baseTemplate,
      id: 'test-homegrown-mf',
      ovr: 75,
      age: 19,
      potentialCap: 90,
      isHomegrownYouth: true,
      isYouthAcademy: true,
      academyInitialOvr: 73,
    };

    // Perk #1: Immediate adaptation — 0 penalty even if an adaptation entry existed
    const startersWithBoth: (Player | null)[] = Array.from({ length: 11 }, (_, i) => {
      if (i === 5) return homegrownPlayer;
      if (i === 6) return regularPlayer;
      return ACTIVE_PLAYERS[i];
    });
    const chem = calculateChemistry('4-3-3', startersWithBoth, 'balanced', null, 84, {
      adaptationMatches: {
        [homegrownPlayer.id]: 3,
        [regularPlayer.id]: 3,
      },
    });
    expect(chem.slotSynergies[5]?.adaptationRemaining ?? 0).toBe(0);
    expect(chem.slotSynergies[5]?.adaptationPenalty ?? 0).toBe(0);
    expect(chem.slotSynergies[6]?.adaptationRemaining).toBe(3);
    expect(chem.slotSynergies[6]?.adaptationPenalty).toBe(-1);

    // Perk #2: Training Ground +30% cultivation acceleration
    const baseAwakeningParams = {
      formation: '4-3-3' as const,
      matchPlayedNumber: 5,
      round: 5,
      competition: 'league' as const,
      seasonNumber: 1 as const,
      goalsByPlayerId: { [homegrownPlayer.id]: 1, [regularPlayer.id]: 1 },
      assistsByPlayerId: {},
      minutesByPlayerId: { [homegrownPlayer.id]: 90, [regularPlayer.id]: 90 },
      ratingsByPlayerId: { [homegrownPlayer.id]: 7.8, [regularPlayer.id]: 7.8 },
      cleanSheet: false,
      allPlayerStats: {},
      slotSynergies: {
        5: { ...chem.slotSynergies[5], lineCount: 4, neighborBonus: 2 },
        6: { ...chem.slotSynergies[6], lineCount: 4, neighborBonus: 2 },
      },
      managerTraitId: null,
      focusedPlayerIds: [homegrownPlayer.id, regularPlayer.id],
      awakeningProgressByPlayerId: {},
      rng: () => 0.99,
    };
    const resAwakening = evaluatePostMatchAwakening({
      ...baseAwakeningParams,
      starters: startersWithBoth,
      bench: [],
    });
    const hgProg = resAwakening.nextProgressByPlayerId?.[homegrownPlayer.id] ?? 0;
    const regProg = resAwakening.nextProgressByPlayerId?.[regularPlayer.id] ?? 0;
    expect(hgProg).toBeGreaterThan(regProg);
    expect(hgProg / regProg).toBeGreaterThanOrEqual(1.2);

    // Perk #3a: Offseason squad upkeep 100% exempt
    const finWithRegular = computeOffseasonFinanceSummary({
      leagueRank: 4,
      leagueSize: 20,
      cup: null,
      ucl: null,
      squad: [regularPlayer],
      carryOverCashM: 20,
    });
    const finWithHomegrown = computeOffseasonFinanceSummary({
      leagueRank: 4,
      leagueSize: 20,
      cup: null,
      ucl: null,
      squad: [homegrownPlayer],
      carryOverCashM: 20,
    });
    expect(finWithHomegrown.finalSquadUpkeepM).toBe(0);
    expect(finWithHomegrown.homegrownUpkeepSavedM).toBeGreaterThan(0);
    expect(finWithRegular.finalSquadUpkeepM).toBeGreaterThan(0);

    // Perk #3b: Offseason contract renewal 100% exempt even at OVR 88 & age 22
    const superstarHomegrown: Player = {
      ...homegrownPlayer,
      ovr: 88,
      age: 22,
    };
    const expiring = buildExpiringContractsList({
      squad: [superstarHomegrown, ...ACTIVE_PLAYERS.slice(0, 15)],
      combinedStats: {},
    });
    expect(expiring.some((c) => c.player.id === superstarHomegrown.id)).toBe(false);

    // 1st-team rapid growth curve: Starter+Training (+5..+8), Rotation (+3..+5), Bench (+2..+3)
    const starterStats: PlayerSeasonStats = {
      playerId: homegrownPlayer.id,
      playerName: homegrownPlayer.name,
      teamId: 'user-club',
      teamName: 'FC Test',
      teamShortName: 'FCT',
      teamPrimaryColor: '#10b981',
      teamSecondaryColor: '#0f172a',
      position: 'MF',
      mainPositions: homegrownPlayer.mainPositions,
      ovr: homegrownPlayer.ovr,
      isUserTeam: true,
      appearances: 28,
      starts: 26,
      subAppearances: 2,
      minutesPlayed: 2300,
      goals: 7,
      assists: 9,
      xgSum: 5.5,
      cleanSheets: 0,
      momCount: 4,
      ratingSum: 207.2,
      avgRating: 7.4,
      positionCounts: { CM: 28 },
      isLegend: false,
    };
    const rotationStats: PlayerSeasonStats = {
      ...starterStats,
      appearances: 12,
      starts: 4,
      subAppearances: 8,
      avgRating: 6.9,
    };
    const benchStats: PlayerSeasonStats = {
      ...starterStats,
      appearances: 2,
      starts: 0,
      subAppearances: 2,
      avgRating: 6.6,
    };

    const rng = makeSeededRng(101);
    for (let trial = 0; trial < 20; trial += 1) {
      const evoStarter = evaluatePlayerOffseasonEvolution({
        player: homegrownPlayer,
        clubId: 'user-club',
        clubName: 'FC Test',
        seasonStats: starterStats,
        wasFocusedInTraining: true,
        rng,
      });
      expect(evoStarter.change.ovrDelta).toBeGreaterThanOrEqual(5);
      expect(evoStarter.change.ovrDelta).toBeLessThanOrEqual(8);

      const evoRot = evaluatePlayerOffseasonEvolution({
        player: homegrownPlayer,
        clubId: 'user-club',
        clubName: 'FC Test',
        seasonStats: rotationStats,
        wasFocusedInTraining: false,
        rng,
      });
      expect(evoRot.change.ovrDelta).toBeGreaterThanOrEqual(3);
      expect(evoRot.change.ovrDelta).toBeLessThanOrEqual(5);

      const evoBench = evaluatePlayerOffseasonEvolution({
        player: homegrownPlayer,
        clubId: 'user-club',
        clubName: 'FC Test',
        seasonStats: benchStats,
        wasFocusedInTraining: false,
        rng,
      });
      expect(evoBench.change.ovrDelta).toBeGreaterThanOrEqual(2);
      expect(evoBench.change.ovrDelta).toBeLessThanOrEqual(3);
    }
  });

  it('3) Academy residual youth grow modestly at 19R/offseason, hit rare supernova breakthroughs (+3~+6) under seeded RNG, and average strictly below 1st-team starters', () => {
    const st = buildDraftedCareerState('epl');
    const academy = st.season!.academyYouth!;

    // A) Midseason normal branch (rng >= 0.09 -> +0..+1)
    const normalMid = evaluateMidseasonAcademyGrowth({
      academyYouth: academy,
      seasonNumber: 1,
      round: 19,
      rng: () => 0.4,
    });
    for (let i = 0; i < academy.length; i += 1) {
      const delta = normalMid.nextAcademyYouth[i].ovr - academy[i].ovr;
      expect(delta).toBeGreaterThanOrEqual(0);
      expect(delta).toBeLessThanOrEqual(1);
      expect(normalMid.nextAcademyYouth[i].academyBreakthroughTag).toBeUndefined();
    }

    // B) Midseason rare breakthrough branch (rng < 0.09 -> +3..+4 & '유스 리그 폭주')
    const breakthroughMid = evaluateMidseasonAcademyGrowth({
      academyYouth: [academy[0]],
      seasonNumber: 1,
      round: 19,
      rng: () => 0.02,
    });
    const midDelta = breakthroughMid.nextAcademyYouth[0].ovr - academy[0].ovr;
    expect(midDelta).toBeGreaterThanOrEqual(3);
    expect(midDelta).toBeLessThanOrEqual(4);
    expect(breakthroughMid.nextAcademyYouth[0].academyBreakthroughTag).toBe(
      '유스 리그 폭주',
    );
    expect(breakthroughMid.events[0].isBreakthrough).toBe(true);

    // C) Offseason normal branch (rng >= 0.11 -> +1..+2)
    const normalOff = evaluateOffseasonAcademyGrowthAndRefill({
      academyYouth: academy,
      leagueId: 'epl',
      userClubName: st.userClub.name,
      targetSeasonNumber: 2,
      rng: () => 0.4,
    });
    for (let i = 0; i < academy.length; i += 1) {
      const delta = normalOff.nextAcademyYouth[i].ovr - academy[i].ovr;
      expect(delta).toBeGreaterThanOrEqual(1);
      expect(delta).toBeLessThanOrEqual(2);
    }

    // D) Offseason rare breakthrough branch (rng < 0.11 -> +4..+6 & '아카데미 역대급 폭발')
    const breakthroughOff = evaluateOffseasonAcademyGrowthAndRefill({
      academyYouth: [academy[0]],
      leagueId: 'epl',
      userClubName: st.userClub.name,
      targetSeasonNumber: 2,
      rng: () => 0.05,
    });
    const offDelta = breakthroughOff.nextAcademyYouth[0].ovr - academy[0].ovr;
    expect(offDelta).toBeGreaterThanOrEqual(4);
    expect(offDelta).toBeLessThanOrEqual(6);
    expect(breakthroughOff.nextAcademyYouth[0].academyBreakthroughTag).toBe(
      '아카데미 역대급 폭발',
    );
    expect(breakthroughOff.events[0].isBreakthrough).toBe(true);

    // E) Balance verification: residual annual average strictly lower than 1st-team starter+training average
    const rng = makeSeededRng(2026);
    const TRIALS = 200;
    let residualSum = 0;
    let starterSum = 0;
    let breakthroughHits = 0;
    const sampleYouth = academy[0];
    const starterStats: PlayerSeasonStats = {
      playerId: sampleYouth.id,
      playerName: sampleYouth.name,
      teamId: 'user-club',
      teamName: st.userClub.name,
      teamShortName: st.userClub.shortName,
      teamPrimaryColor: st.userClub.primaryColor,
      teamSecondaryColor: st.userClub.secondaryColor,
      position: sampleYouth.position,
      mainPositions: sampleYouth.mainPositions,
      ovr: sampleYouth.ovr,
      isUserTeam: true,
      appearances: 28,
      starts: 25,
      subAppearances: 3,
      minutesPlayed: 2250,
      goals: 8,
      assists: 6,
      xgSum: 6.4,
      cleanSheets: 0,
      momCount: 3,
      ratingSum: 204.4,
      avgRating: 7.3,
      positionCounts: {},
      isLegend: false,
    };

    for (let t = 0; t < TRIALS; t += 1) {
      const mid = evaluateMidseasonAcademyGrowth({
        academyYouth: [sampleYouth],
        seasonNumber: 1,
        round: 19,
        rng,
      });
      const off = evaluateOffseasonAcademyGrowthAndRefill({
        academyYouth: mid.nextAcademyYouth,
        leagueId: 'epl',
        userClubName: st.userClub.name,
        targetSeasonNumber: 2,
        rng,
      });
      residualSum += off.nextAcademyYouth[0].ovr - sampleYouth.ovr;
      if (
        mid.events.some((e) => e.isBreakthrough) ||
        off.events.some((e) => e.isBreakthrough)
      ) {
        breakthroughHits += 1;
      }

      const firstTeamEvo = evaluatePlayerOffseasonEvolution({
        player: sampleYouth,
        clubId: 'user-club',
        clubName: st.userClub.name,
        seasonStats: starterStats,
        wasFocusedInTraining: true,
        rng,
      });
      starterSum += firstTeamEvo.change.ovrDelta;
    }

    const avgResidual = residualSum / TRIALS;
    const avgStarter = starterSum / TRIALS;
    expect(breakthroughHits).toBeGreaterThan(5);
    expect(avgResidual).toBeGreaterThan(1.5);
    expect(avgResidual).toBeLessThan(avgStarter - 2.0);
  });

  it('4) Always-On FA Market maintains 6~8 real unallocated listings (GK>=1, €0 emergency), 0 duplicates, 2/season limit (even under FFP T2), rotation, [최근 방출], and legacy migration', () => {
    const base = buildDraftedCareerState('epl');
    // Force FFP Tier 2 embargo + sufficient cash to verify FA signing is STILL allowed under FFP T2!
    let st: GameState = {
      ...base,
      season: {
        ...base.season!,
        budgetState: {
          ...base.season!.budgetState!,
          ffpTier: 2,
          transferCashM: 30,
        },
      },
    };

    const initialListings = getAlwaysFaMarketListings(st.season!);
    expect(initialListings.length).toBeGreaterThanOrEqual(ALWAYS_FA_MIN_LISTINGS);
    expect(initialListings.length).toBeLessThanOrEqual(ALWAYS_FA_MAX_LISTINGS);
    expect(initialListings.some((l) => l.player.position === 'GK')).toBe(true);
    expect(initialListings.some((l) => l.isEmergencyFree && l.signingBonusM === 0)).toBe(true);

    // Every initial general FA is a real player in the balanced OVR 73..80 band (or rare 32+ veteran 81)
    const activeIds = new Set(ACTIVE_PLAYERS.map((p) => p.id));
    for (const item of initialListings) {
      expect(activeIds.has(item.player.id)).toBe(true);
      if (item.player.ovr === ALWAYS_FA_RARE_VET_OVR) {
        expect(getPlayerAge(item.player)).toBeGreaterThanOrEqual(ALWAYS_FA_RARE_VET_MIN_AGE);
      } else {
        expect(item.player.ovr).toBeGreaterThanOrEqual(ALWAYS_FA_GENERAL_MIN_OVR);
        expect(item.player.ovr).toBeLessThanOrEqual(ALWAYS_FA_GENERAL_MAX_OVR);
      }
      if (!item.isEmergencyFree) {
        expect(item.signingBonusM).toBeGreaterThanOrEqual(3);
        expect(item.signingBonusM).toBeLessThanOrEqual(9);
      }
    }

    expect(assertGlobalRosterIntegrity(st).ok).toBe(true);

    // Signing #1 (under FFP Tier 2 embargo) — swaps out 1 outfield player -> immediately shown as [최근 방출]
    const firstFa = initialListings.find((l) => !l.isEmergencyFree)!;
    const outfield1 = [...st.starters, ...st.bench]
      .filter((p): p is Player => p !== null)
      .find((p) => p.position !== 'GK')!;
    const sign1 = executeAlwaysFaSigning(st, {
      faPlayerId: firstFa.player.id,
      releasePlayerId: outfield1.id,
      rng: makeSeededRng(7),
    });
    expect(sign1.error).toBeUndefined();
    expect(sign1.signedPlayer?.id).toBe(firstFa.player.id);
    expect(sign1.releasedPlayer?.id).toBe(outfield1.id);
    st = sign1.state;
    expect(st.season!.faSigningsUsed).toBe(1);
    expect(assertGlobalRosterIntegrity(st).ok).toBe(true);

    const listingsAfter1 = getAlwaysFaMarketListings(st.season!);
    expect(listingsAfter1[0].player.id).toBe(outfield1.id);
    expect(listingsAfter1[0].isRecentlyReleased).toBe(true);

    // Signing #2 (€0 emergency resource)
    const emergencyFa = listingsAfter1.find((l) => l.isEmergencyFree)!;
    const outfield2 = [...st.starters, ...st.bench]
      .filter((p): p is Player => p !== null)
      .find((p) => p.position !== 'GK' && p.id !== firstFa.player.id)!;
    const cashBeforeFree = st.season!.budgetState!.transferCashM;
    const sign2 = executeAlwaysFaSigning(st, {
      faPlayerId: emergencyFa.player.id,
      releasePlayerId: outfield2.id,
      rng: makeSeededRng(8),
    });
    expect(sign2.error).toBeUndefined();
    expect(sign2.signingBonusM).toBe(0);
    st = sign2.state;
    expect(st.season!.budgetState!.transferCashM).toBe(cashBeforeFree);
    expect(st.season!.faSigningsUsed).toBe(MAX_ALWAYS_FA_SIGNINGS_PER_SEASON);
    expect(assertGlobalRosterIntegrity(st).ok).toBe(true);

    // Signing #3 MUST be blocked by 2/season limit
    const listingsAfter2 = getAlwaysFaMarketListings(st.season!);
    const thirdFa = listingsAfter2.find((l) => !l.isRecentlyReleased)!;
    const sign3 = executeAlwaysFaSigning(st, {
      faPlayerId: thirdFa.player.id,
      releasePlayerId: outfield2.id,
    });
    expect(sign3.signedPlayer).toBeNull();
    expect(sign3.error).toContain('2명');

    // Rotation preserves recently-released players while keeping GK>=1, €0 emergency, and 0 duplicates
    const rotated = syncOrRotateAlwaysFaMarket(st, {
      forceRotate: true,
      rng: makeSeededRng(99),
    });
    const rotListings = getAlwaysFaMarketListings(rotated.season!);
    expect(rotListings.some((l) => l.player.id === outfield1.id && l.isRecentlyReleased)).toBe(true);
    expect(rotListings.some((l) => l.player.position === 'GK')).toBe(true);
    expect(rotListings.some((l) => l.isEmergencyFree && l.signingBonusM === 0)).toBe(true);
    expect(assertGlobalRosterIntegrity(rotated).ok).toBe(true);

    // Legacy save backward compatibility: missing academyYouth, faSigningsUsed, academyGrowthEvents, alwaysFaMarket
    const legacySave = JSON.parse(JSON.stringify(base)) as GameState;
    delete legacySave.season!.academyYouth;
    delete legacySave.season!.academyGrowthEvents;
    delete legacySave.season!.faSigningsUsed;
    delete legacySave.season!.alwaysFaMarket;
    delete legacySave.season!.userReleasedFaIds;

    const storageMap = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: {
          getItem: (k: string) => storageMap.get(k) ?? null,
          setItem: (k: string, v: string) => storageMap.set(k, v),
          removeItem: (k: string) => storageMap.delete(k),
          clear: () => storageMap.clear(),
        },
      },
    });
    try {
      storageMap.set('football_draft_game_state_v5', JSON.stringify(legacySave));
      const loaded = loadSavedGameState();
      expect(loaded.season!.academyYouth!.length).toBe(ACADEMY_MAX_SLOTS);
      expect(Array.isArray(loaded.season!.academyGrowthEvents)).toBe(true);
      expect(loaded.season!.faSigningsUsed).toBe(0);
      expect(loaded.season!.alwaysFaMarket).toBeDefined();
      expect(assertGlobalRosterIntegrity(loaded).ok).toBe(true);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: prevWindow,
      });
    }
  });
});
