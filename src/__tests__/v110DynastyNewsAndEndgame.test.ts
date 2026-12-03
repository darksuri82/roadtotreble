import { describe, expect, it } from 'vitest';
import activePlayersRaw from '../data/activePlayers.json';
import uclTeamsRaw from '../data/uclTeams.json';
import {
  evaluatePlayerOffseasonEvolution,
  getPlayerAge,
  isPlayerRetiringLocked,
  runOffseasonWorldEvolution,
} from '../engine/dynastyAgingEngine';
import {
  accumulateDynastyUserClubStats,
  buildClassicContractsList,
  buildDynastyBestXi,
  computeDynastyScore,
  computeOffseasonFinanceSummary,
  generateEmergencyBackupPlayer,
  generateYouthAcademyCandidates,
  validateSquad16Integrity,
} from '../engine/offseasonEngine';
import {
  computePlayerMarketValueM,
  evaluateOffseasonCashSigning,
  rollTransferHijackingEvent,
} from '../engine/transferEngine';
import { generateRoundNewsFeed } from '../engine/newsEngine';
import {
  applyWeeklyDynastyTop30Logic,
  GLOBAL_DYNASTY_WEEKLY_TOP_LIMIT,
} from '../services/globalRankingService';
import { ACTIVE_PLAYERS, buildAiClubRoster, getLeagueById, LEGEND_PLAYERS } from '../engine/dataLoader';
import { createOtherLeaguesState } from '../engine/otherLeaguesEngine';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { createUclTournamentState, UCL_EXTERNAL_TEAMS } from '../engine/uclEngine';
import {
  compactGameStateForStorage,
  createInitialState,
  gameReducer,
  loadSavedGameState,
} from '../store/GameContext';
import type { GlobalDynastyRankingEntry } from '../types/dynasty';
import type { GameState } from '../types/game';
import type { PlayerSeasonStats } from '../types/league';
import type { Player } from '../types/player';

function makeStats(
  player: Player,
  overrides: Partial<PlayerSeasonStats> = {},
): PlayerSeasonStats {
  const app = overrides.appearances ?? 30;
  const avg = overrides.avgRating ?? 7.2;
  return {
    playerId: player.id,
    playerName: player.name,
    teamId: USER_CLUB_ID,
    teamName: '테스트 FC',
    teamShortName: 'TST',
    teamPrimaryColor: '#10b981',
    teamSecondaryColor: '#ffffff',
    isUserTeam: true,
    position: player.position,
    mainPositions: [...player.mainPositions],
    ovr: player.ovr,
    appearances: app,
    starts: app,
    subAppearances: 0,
    minutesPlayed: app * 85,
    goals: overrides.goals ?? 5,
    assists: overrides.assists ?? 4,
    xgSum: 4.5,
    cleanSheets: overrides.cleanSheets ?? 10,
    momCount: overrides.momCount ?? 3,
    ratingSum: app * avg,
    avgRating: avg,
    positionCounts: {},
    isLegend: player.isLegend,
    ...overrides,
  };
}

describe('v11.0.0 Data Audit — Age & Potential Coverage', () => {
  it('populates age and potentialCap on 100% of activePlayers.json and uclTeams.json including Max Dowman', () => {
    const active = activePlayersRaw as Player[];
    expect(active.length).toBeGreaterThan(2000);
    expect(active.every((p) => typeof p.age === 'number' && p.age >= 16 && p.age <= 42)).toBe(true);
    expect(active.every((p) => typeof p.potentialCap === 'number' && p.potentialCap >= p.ovr)).toBe(true);

    const dowman = active.find((p) => p.name === '맥스 다우먼');
    expect(dowman).toBeDefined();
    expect(dowman?.age).toBe(16);
    expect((dowman?.potentialCap ?? 0)).toBeGreaterThanOrEqual(90);

    const rodri = active.find((p) => p.name === '로드리');
    expect(rodri?.age).toBe(30);

    const uclTeams = uclTeamsRaw as Array<{ roster: Player[] }>;
    const uclPlayers = uclTeams.flatMap((t) => t.roster);
    expect(uclPlayers.length).toBe(176);
    expect(uclPlayers.every((p) => typeof p.age === 'number')).toBe(true);
  });
});

describe('v11.0.0 Performance-Sensitive Aging, Premonition Step-Up & AI Rebuilding', () => {
  it('guarantees +2..+3 OVR step-up for unawakened ⚡꿈틀 premonition players', () => {
    const target = ACTIVE_PLAYERS.find((p) => p.ovr >= 78 && p.ovr <= 82)!;
    const res = evaluatePlayerOffseasonEvolution({
      player: target,
      clubId: USER_CLUB_ID,
      clubName: '테스트 FC',
      hadPremonitionUnawakened: true,
      rng: () => 0.1,
    });
    expect(res.updatedPlayer).not.toBeNull();
    expect(res.change.fromPremonition).toBe(true);
    expect(res.change.ovrDelta).toBeGreaterThanOrEqual(2);
    expect(res.change.ovrDelta).toBeLessThanOrEqual(3);
  });

  it('defends 30-31yo Worldclass/CDM decline on strong form while declining poor-form older veterans', () => {
    const rodri = ACTIVE_PLAYERS.find((p) => p.name === '로드리')!;
    const strongRodri = evaluatePlayerOffseasonEvolution({
      player: rodri,
      clubId: USER_CLUB_ID,
      clubName: '테스트 FC',
      seasonStats: makeStats(rodri, { appearances: 34, avgRating: 7.55 }),
      rng: () => 0.5,
    });
    expect(strongRodri.updatedPlayer).not.toBeNull();
    expect(strongRodri.change.ovrDelta).toBeGreaterThanOrEqual(0);

    const oldVet: Player = {
      ...rodri,
      id: 'vet-test-35',
      age: 35,
      ovr: 84,
      stamina: 82,
    };
    const eliteVet = evaluatePlayerOffseasonEvolution({
      player: oldVet,
      clubId: USER_CLUB_ID,
      clubName: '테스트 FC',
      seasonStats: makeStats(oldVet, { appearances: 32, avgRating: 7.65 }),
      rng: () => 0.99, // no retirement
    });
    const poorVet = evaluatePlayerOffseasonEvolution({
      player: oldVet,
      clubId: USER_CLUB_ID,
      clubName: '테스트 FC',
      seasonStats: makeStats(oldVet, { appearances: 20, avgRating: 6.2 }),
      rng: () => 0.99,
    });
    expect(eliteVet.updatedPlayer!.ovr).toBeGreaterThan(poorVet.updatedPlayer!.ovr);
  });

  it('grows high-performing young wonderkids sharply while stalling benched youngsters, and never ages Classics', () => {
    const dowman = ACTIVE_PLAYERS.find((p) => p.name === '맥스 다우먼')!;
    const eliteGrowth = evaluatePlayerOffseasonEvolution({
      player: dowman,
      clubId: USER_CLUB_ID,
      clubName: '테스트 FC',
      seasonStats: makeStats(dowman, { appearances: 28, avgRating: 7.6, goals: 14, assists: 10 }),
      rng: () => 0.8,
    });
    const benchedGrowth = evaluatePlayerOffseasonEvolution({
      player: dowman,
      clubId: USER_CLUB_ID,
      clubName: '테스트 FC',
      seasonStats: makeStats(dowman, { appearances: 2, avgRating: 6.4 }),
      rng: () => 0.8,
    });
    expect(eliteGrowth.change.ovrDelta).toBeGreaterThanOrEqual(4);
    expect(benchedGrowth.change.ovrDelta).toBeLessThanOrEqual(1);

    const classic = LEGEND_PLAYERS[0];
    const classicRes = evaluatePlayerOffseasonEvolution({
      player: classic,
      clubId: USER_CLUB_ID,
      clubName: '테스트 FC',
      rng: () => 0.01,
    });
    expect(classicRes.change.retired).toBe(false);
    expect(classicRes.change.ovrDelta).toBe(0);
  });

  it('evolves AI 96 clubs with youth breakouts and real AI-to-AI transfers', () => {
    const epl = getLeagueById('epl');
    const starters = ACTIVE_PLAYERS.slice(0, 11).map((p) => ({ ...p }));
    const bench = ACTIVE_PLAYERS.slice(11, 16).map((p) => ({ ...p }));
    const ownedIds = new Set([...starters, ...bench].map((p) => p.id));

    const aiRosters: Record<string, Player[]> = {};
    for (const c of epl.clubs) {
      aiRosters[c.id] = buildAiClubRoster(c, 'epl', ownedIds);
    }
    const otherLeagues = createOtherLeaguesState('epl', ownedIds);

    let seed = 42;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const evo = runOffseasonWorldEvolution({
      userClubName: '테스트 FC',
      userLeagueId: 'epl',
      userStarters: starters,
      userBench: bench,
      userLeagueClubs: epl.clubs,
      userAiRosters: aiRosters,
      otherLeagues,
      combinedUserStats: {},
      userAllPlayerStats: {},
      seasonNumberCompleted: 1,
      rng,
    });

    // v11.5.0: breakouts need a real season behind them (no stats here) and never create awakening records
    expect(evo.report.worldYouthBreakouts.some((b) => b.isAiBreakout)).toBe(false);
    expect(Object.values(evo.nextUserAiRosters).flat().some((p) => p.awakening)).toBe(false);
    expect(evo.report.aiTransfers.length).toBeGreaterThan(0);
    // All AI clubs maintain >= 11 playable players
    for (const c of epl.clubs) {
      expect((evo.nextUserAiRosters[c.id] ?? []).length).toBeGreaterThanOrEqual(11);
    }
  });
});

describe('v11.0.0 Offseason Economy, Wide-OVR Youth, Softlock Guard & Hijacking', () => {
  it('applies 50% upkeep discount on awakened OVR gains and clamps deficit to €0M net inflow', () => {
    const baseSquad = ACTIVE_PLAYERS.filter((p) => p.ovr === 86).slice(0, 16);
    const awakenedSquad = baseSquad.map((p, i) =>
      i < 2
        ? {
            ...p,
            ovr: 88,
            awakening: {
              originalOvr: 78,
              ovrGain: 10,
              round: 25,
              competition: 'league' as const,
              statDeltas: [],
            },
          }
        : p,
    );

    const finAwakened = computeOffseasonFinanceSummary({
      leagueRank: 1,
      leagueSize: 20,
      cup: null,
      ucl: null,
      squad: awakenedSquad,
      carryOverCashM: 40,
    });
    expect(finAwakened.awakeningUpkeepDiscountM).toBeGreaterThan(0);

    // Super expensive squad finishing 12th should clamp net inflow to 0 (no negative debt)
    const superSquad = ACTIVE_PLAYERS.slice(0, 16).map((p) => ({ ...p, ovr: 92 }));
    const finDeficit = computeOffseasonFinanceSummary({
      leagueRank: 12,
      leagueSize: 20,
      cup: null,
      ucl: null,
      squad: superSquad,
      carryOverCashM: 10,
    });
    expect(finDeficit.wasDeficit).toBe(true);
    expect(finDeficit.netOffseasonCashM).toBe(0);
    expect(finDeficit.totalCashAfterM).toBe(10);
  });

  it('generates wide-OVR youth candidates (66..82 spectrum) and enforces 16-player + 1 GK integrity with emergency fill', () => {
    const squad = ACTIVE_PLAYERS.slice(0, 14);
    const seenOvrs: number[] = [];
    for (let i = 0; i < 60; i += 1) {
      let s = i * 97 + 13;
      const rng = () => {
        s = (s * 1664525 + 1013904223) % 4294967296;
        return s / 4294967296;
      };
      const cands = generateYouthAcademyCandidates({
        leagueId: 'epl',
        userClubName: '테스트 FC',
        squad,
        managerTraitId: 'tiki_taka',
        seasonNumber: 2,
        rng,
      });
      expect(cands.length).toBe(3);
      for (const c of cands) seenOvrs.push(c.player.ovr);
    }
    expect(Math.min(...seenOvrs)).toBeLessThanOrEqual(69);
    expect(Math.max(...seenOvrs)).toBeGreaterThanOrEqual(80);

    // Emergency fill guarantees GK when GK === 0
    const noGkSquad = ACTIVE_PLAYERS.filter((p) => p.position !== 'GK').slice(0, 15);
    const checkBefore = validateSquad16Integrity(noGkSquad.slice(0, 11), noGkSquad.slice(11));
    expect(checkBefore.valid).toBe(false);

    const emergencyGk = generateEmergencyBackupPlayer({
      leagueId: 'epl',
      userClubName: '테스트 FC',
      squad: noGkSquad,
      index: 1,
    });
    expect(emergencyGk.position).toBe('GK');
    expect(emergencyGk.ovr).toBeGreaterThanOrEqual(73);
    expect(emergencyGk.ovr).toBeLessThanOrEqual(75);
  });

  it('keeps market value free of age discount, locks retiring veterans, and rolls AI hijacking on OVR 84+ stars', () => {
    const young = { ...ACTIVE_PLAYERS[5], age: 19, ovr: 86, isLegend: false };
    const old = { ...young, id: 'old-same', age: 34 };
    expect(computePlayerMarketValueM(young)).toBe(computePlayerMarketValueM(old));

    const retiring: Player = { ...young, id: 'ret-38', age: 38, isRetiringThisSeason: true };
    expect(isPlayerRetiringLocked(retiring)).toBe(true);
    const cashEval = evaluateOffseasonCashSigning({
      target: {
        player: retiring,
        clubName: '테스트',
        clubShortName: 'TST',
        clubPrimaryColor: '#000',
        clubSecondaryColor: '#fff',
        leagueId: 'epl',
        clubRank: 5,
        leagueSize: 20,
        marketValueM: 60,
        successChance: 50,
        formTrend: 'flat',
        formRating: 7.0,
        formGoals: 0,
        formAssists: 0,
        formCleanSheets: 0,
        formSummary: '',
        breakdown: {
          baseValueM: 60,
          formDeltaPct: 0,
          clubRankDeltaPct: 0,
          userPrestigeDeltaPct: 0,
          baseChance: 50,
          finalChance: 50,
        },
        isLegendFa: false,
        isRetiringLocked: true,
      },
      availableCashM: 200,
      userRankAtPrevSeason: 1,
    });
    expect(cashEval.canAttempt).toBe(false);

    const hijack = rollTransferHijackingEvent({
      targetPlayer: young,
      sellingClubName: '아스널',
      sellingLeagueId: 'epl',
      isShockBargain: false,
      rng: () => 0.05,
    });
    expect(hijack).not.toBeNull();
    expect(hijack!.matchCashRequiredM).toBeGreaterThanOrEqual(15);

    // Classics & Story Mode are never hijacked
    expect(
      rollTransferHijackingEvent({
        targetPlayer: LEGEND_PLAYERS[0],
        sellingClubName: 'FA',
        sellingLeagueId: 'LEGEND',
        rng: () => 0.01,
      }),
    ).toBeNull();
    expect(
      rollTransferHijackingEvent({
        targetPlayer: young,
        sellingClubName: '아스널',
        sellingLeagueId: 'epl',
        isStoryMode: true,
        rng: () => 0.01,
      }),
    ).toBeNull();

    // Classic renewal contract list
    const contracts = buildClassicContractsList([LEGEND_PLAYERS[0], young]);
    expect(contracts.length).toBe(1);
    expect(contracts[0].renewalCostM).toBeGreaterThanOrEqual(65);
  });
});

describe('v11.0.0 Dynasty Score, Weekly Top 30 Isolation & News Feed', () => {
  it('computes 3-season Dynasty score with three-peat bonuses and enforces Weekly TOP 30 isolation', () => {
    const makeSnap = (n: 1 | 2 | 3) => ({
      seasonNumber: n,
      leagueId: 'epl' as const,
      leagueKoreanName: '프리미어리그',
      finalLeagueRank: 1,
      leaguePoints: 92,
      leagueTotalRounds: 38,
      leagueRecord: '29승 5무 4패',
      cupName: 'FA컵',
      cupResultLabel: '우승',
      cupWon: true,
      uclResultLabel: '우승',
      uclWon: true,
      isLeagueChampion: true,
      isTreble: true,
      trophies: ['프리미어리그 우승', 'FA컵 우승', 'UEFA 챔피언스리그 우승'],
      teamAvgOvr: 86.5,
      chemistry: 88,
      seasonScore: {
        leagueConvertedScore: 2600,
        leagueRankBonus: 1490,
        cupBonus: 500,
        uclBonus: 1800,
        honorsBonus: 1600,
        underdogBonus: 0,
        totalScore: 8200,
        grade: 'S+' as const,
      },
      awakenedCountThisSeason: 2,
      topScorerSummary: '홀란 (30골 5도움)',
      completedAt: new Date().toISOString(),
    });

    const snaps = [makeSnap(1), makeSnap(2), makeSnap(3)];
    const dynScore = computeDynastyScore({
      snapshots: snaps,
      awakenedCount: 4,
      youthAwakenedCount: 1,
    });
    expect(dynScore.seasonsTotal).toBe(24600);
    expect(dynScore.leagueStreakBonus).toBe(2000);
    expect(dynScore.uclStreakBonus).toBe(2800);
    expect(dynScore.trebleStreakBonus).toBe(2500);
    expect(dynScore.grade).toBe('S++');

    // Weekly Dynasty Top 30 mirror: rejects non-3-season & non-5-league entries, resets previous week
    const week = '2026-11-23';
    const baseEntry: GlobalDynastyRankingEntry = {
      id: 'd1',
      dynastyRunId: 'run-d1',
      ruleEra: 'v11.0',
      rankingWeekStart: week,
      rank: 1,
      dynastyScore: dynScore.totalScore,
      grade: dynScore.grade,
      clubName: '왕조 FC',
      managerName: '명장',
      leagueId: 'epl',
      leagueKoreanName: '프리미어리그',
      totalTrophies: 9,
      leagueTitles: 3,
      cupTitles: 3,
      uclTitles: 3,
      trebleCount: 3,
      hasLeagueThreepeat: true,
      hasUclThreepeat: true,
      awakenedCount: 4,
      youthAwakenedCount: 1,
      formation: '4-3-3',
      defaultTactic: 'possession',
      managerTraitId: 'tiki_taka',
      managerRating: 95,
      teamAvgOvr: 87.0,
      chemistry: 90,
      clubProfile: {
        name: '왕조 FC',
        shortName: 'DYN',
        primaryColor: '#10b981',
        secondaryColor: '#ffffff',
        pattern: 'solid',
      },
      managerAvatar: {
        gender: 'male',
        skinTone: 'peach',
        hairStyle: 'fluffy',
        hairColor: 'black',
        outfit: 'classic_suit',
      },
      seasonSummaries: snaps,
      dynastyBestXi: [],
      scoreBreakdown: dynScore,
      finalSquadSnapshot: {
        ruleEra: 'v11.0',
        fullFiveLeaguePool: true,
        starters: [],
        bench: [],
      },
      achievedAt: new Date().toISOString(),
    };

    const prevWeekOld = { ...baseEntry, id: 'old', dynastyRunId: 'old-run', rankingWeekStart: '2026-11-16' };
    const res = applyWeeklyDynastyTop30Logic([prevWeekOld], baseEntry, week);
    expect(res.result.ok).toBe(true);
    expect(res.result.entered).toBe(true);
    expect(res.nextEntries.length).toBe(1); // Previous week purged!
    expect(GLOBAL_DYNASTY_WEEKLY_TOP_LIMIT).toBe(30);

    const unfairRes = applyWeeklyDynastyTop30Logic(
      [],
      { ...baseEntry, dynastyRunId: 'unfair', finalSquadSnapshot: { ...baseEntry.finalSquadSnapshot, fullFiveLeaguePool: false } },
      week,
    );
    expect(unfairRes.result.ok).toBe(false);

    // Dynasty Best XI accumulates strictly user-club stint records
    const squad = ACTIVE_PLAYERS.slice(0, 11);
    const statsMap: Record<string, PlayerSeasonStats> = {};
    for (const p of squad) {
      statsMap[p.id] = makeStats(p, { appearances: 30, avgRating: 7.4 });
    }
    const cum = accumulateDynastyUserClubStats({
      existing: {},
      combinedSeasonStats: statsMap,
      currentSquad: squad,
    });
    const bestXi = buildDynastyBestXi(cum);
    expect(bestXi.length).toBe(11);
  });

  it('generates compact round news with actionable NFS, training, tactical spoilers and community reactions', () => {
    const epl = getLeagueById('epl');
    const starters = ACTIVE_PLAYERS.slice(0, 11);
    const bench = ACTIVE_PLAYERS.slice(11, 16);
    const aiRosters: Record<string, Player[]> = {};
    for (const c of epl.clubs) {
      aiRosters[c.id] = buildAiClubRoster(c, 'epl', new Set(starters.map((p) => p.id)));
    }
    const standings = [
      {
        teamId: USER_CLUB_ID,
        teamName: '테스트 FC',
        shortName: 'TST',
        primaryColor: '#10b981',
        secondaryColor: '#fff',
        isUser: true,
        played: 8,
        won: 6,
        drawn: 1,
        lost: 1,
        goalsFor: 18,
        goalsAgainst: 6,
        goalDifference: 12,
        points: 19,
        form: ['W', 'W', 'W'] as ('W' | 'D' | 'L')[],
      },
      ...epl.clubs.slice(0, 19).map((c, idx) => ({
        teamId: c.id,
        teamName: c.name,
        shortName: c.shortName,
        primaryColor: c.primaryColor,
        secondaryColor: c.secondaryColor,
        isUser: false,
        played: 8,
        won: Math.max(0, 5 - Math.floor(idx / 3)),
        drawn: 2,
        lost: 2,
        goalsFor: 10,
        goalsAgainst: 10,
        goalDifference: 0,
        points: Math.max(4, 17 - idx),
        form: ['D'] as ('W' | 'D' | 'L')[],
      })),
    ];

    const feed = generateRoundNewsFeed({
      seasonNumber: 1,
      round: 8, // 2 rounds before 10R transfer window!
      totalRounds: 38,
      competition: 'league',
      leagueId: 'epl',
      userClubName: '테스트 FC',
      formation: '4-3-3',
      activeTactic: 'possession',
      starters,
      bench,
      clubs: epl.clubs,
      aiRosters,
      standings,
      transferWindows: [10, 19, 28],
      completedWindows: [],
      lastUserMatch: null,
      allPlayerStats: {},
      focusedDevelopmentPlayerIds: [starters[1].id],
      awakeningProgressByPlayerId: { [starters[1].id]: 82 },
      tacticalAdaptation: {
        history: Array.from({ length: 6 }, (_, i) => ({
          formation: '4-3-3' as const,
          tactic: 'possession' as const,
          round: i + 1,
          competition: 'league' as const,
        })),
        highestAlertedTier: 'warning',
        pendingAlert: null,
      },
    });

    expect(feed.items.length).toBeGreaterThanOrEqual(2);
    expect(feed.items.length).toBeLessThanOrEqual(4);
    expect(feed.items.some((i) => i.category === 'training')).toBe(true);
    expect(feed.items.some((i) => i.category === 'tactics')).toBe(true);
    expect(getPlayerAge(starters[0])).toBeGreaterThanOrEqual(16);
  });

  it('auto-upgrades v1 feeds, populates rich player visualMeta, and avoids repeating community phrasing across 5 consecutive rounds', () => {
    const epl = getLeagueById('epl');
    const starters = ACTIVE_PLAYERS.slice(0, 11).map((p, idx) =>
      idx === 0 ? { ...p, position: 'GK' as const } : { ...p },
    );
    const bench = ACTIVE_PLAYERS.slice(11, 16);
    const aiRosters: Record<string, Player[]> = {};
    for (const c of epl.clubs) {
      aiRosters[c.id] = buildAiClubRoster(c, 'epl', new Set(starters.map((p) => p.id)));
    }
    const standings = [
      {
        teamId: USER_CLUB_ID,
        teamName: '테스트 FC',
        shortName: 'TST',
        primaryColor: '#10b981',
        secondaryColor: '#fff',
        isUser: true,
        played: 20,
        won: 14,
        drawn: 3,
        lost: 3,
        goalsFor: 42,
        goalsAgainst: 18,
        goalDifference: 24,
        points: 45,
        form: ['W', 'W', 'D', 'W', 'W'] as ('W' | 'D' | 'L')[],
      },
      ...epl.clubs.slice(0, 19).map((c, idx) => ({
        teamId: c.id,
        teamName: c.name,
        shortName: c.shortName,
        primaryColor: c.primaryColor,
        secondaryColor: c.secondaryColor,
        isUser: false,
        played: 20,
        won: Math.max(2, 13 - Math.floor(idx / 2)),
        drawn: 4,
        lost: 3 + Math.floor(idx / 2),
        goalsFor: Math.max(12, 38 - idx),
        goalsAgainst: 18 + idx,
        goalDifference: 20 - idx * 2,
        points: Math.max(10, 43 - idx * 2),
        form: ['W', 'L', 'D'] as ('W' | 'D' | 'L')[],
      })),
    ];

    const allPlayerStats: Record<string, PlayerSeasonStats> = {};
    starters.forEach((p, idx) => {
      allPlayerStats[p.id] = makeStats(p, {
        appearances: 20,
        goals: idx >= 8 ? 14 - (idx - 8) * 3 : idx >= 5 ? 4 : 0,
        assists: idx === 5 ? 11 : idx === 6 ? 7 : 2,
        avgRating: idx === 5 ? 7.65 : idx === 0 ? 7.32 : 7.05,
        cleanSheets: idx === 0 ? 11 : 0,
      });
    });

    // Simulate legacy v1 feed from an old save at round 21
    let currentFeed: ReturnType<typeof generateRoundNewsFeed> = {
      items: [
        {
          id: 'legacy-1',
          round: 21,
          competition: 'league',
          category: 'media',
          sourceLabel: 'Legacy Paper',
          headline: '구버전 뉴스',
          body: 'visualMeta 없음',
        },
      ],
      communityPosts: [
        {
          id: 'legacy-comm-1',
          round: 21,
          competition: 'league',
          boardTag: '개념글',
          title: '구버전 중복 글',
          author: 'ㅇㅇ',
          body: '반복 멘트',
          views: 1000,
          upvotes: 10,
          downvotes: 1,
          comments: [],
        },
      ],
      unreadCount: 1,
      lastGeneratedKey: 's1-league-r21',
    };

    const roundTopTitles: string[] = [];
    const seenTemplateIds = new Set<string>();
    let totalGeneratedPosts = 0;

    for (let r = 21; r <= 25; r += 1) {
      const oppClub = epl.clubs[(r - 21) % epl.clubs.length];
      currentFeed = generateRoundNewsFeed({
        prevFeed: currentFeed,
        seasonNumber: 1,
        round: r,
        totalRounds: 38,
        competition: 'league',
        leagueId: 'epl',
        userClubName: '테스트 FC',
        formation: '4-3-3',
        activeTactic: 'possession',
        starters,
        bench,
        clubs: epl.clubs,
        aiRosters,
        standings,
        transferWindows: [10, 19, 28],
        completedWindows: [10, 19],
        lastUserMatch: {
          fixtureId: `f-${r}`,
          round: r,
          homeTeamId: r % 2 === 0 ? USER_CLUB_ID : oppClub.id,
          awayTeamId: r % 2 === 0 ? oppClub.id : USER_CLUB_ID,
          homeGoals: r % 2 === 0 ? (r === 22 ? 3 : 1) : r === 23 ? 2 : 0,
          awayGoals: r % 2 === 0 ? (r === 22 ? 0 : 1) : r === 23 ? 0 : 2,
          homeXg: 1.8,
          awayXg: 0.9,
          homePossession: 56,
          homeShots: 14,
          awayShots: 8,
          homeShotsOnTarget: 6,
          awayShotsOnTarget: 3,
          homeTactic: 'possession',
          awayTactic: 'counter',
          homeFormation: '4-3-3',
          awayFormation: '4-4-2',
          homeTacticBonus: 0,
          awayTacticBonus: 0,
          events: [],
          playerRatings: [],
          momPlayerId: starters[8].id,
          momPlayerName: starters[8].name,
          momRating: 8.1,
        },
        allPlayerStats,
        focusedDevelopmentPlayerIds: [starters[2].id],
        awakeningProgressByPlayerId: { [starters[2].id]: 78 },
        tacticalAdaptation: undefined,
      });

      // Legacy feed must be purged on round 21 upgrade
      if (r === 21) {
        expect(currentFeed.items.some((it) => it.id === 'legacy-1')).toBe(false);
        expect((currentFeed.communityPosts ?? []).some((p) => p.id === 'legacy-comm-1')).toBe(false);
      }

      const thisRoundNews = currentFeed.items.filter((it) => it.round === r);
      expect(thisRoundNews.length).toBeGreaterThanOrEqual(2);
      for (const n of thisRoundNews) {
        expect(n.visualMeta).toBeDefined();
        expect(n.visualMeta?.kind).toBeTruthy();
      }

      const thisRoundPosts = (currentFeed.communityPosts ?? []).filter((p) => p.round === r);
      expect(thisRoundPosts.length).toBeGreaterThanOrEqual(2);
      roundTopTitles.push(thisRoundPosts[0].title);
      for (const p of thisRoundPosts) {
        totalGeneratedPosts += 1;
        if (p.templateId) seenTemplateIds.add(p.templateId);
      }
    }

    // Across 5 rounds, top community post titles must be highly diverse (no consecutive repeats)
    for (let i = 1; i < roundTopTitles.length; i += 1) {
      expect(roundTopTitles[i]).not.toBe(roundTopTitles[i - 1]);
    }
    // At least 80% unique templateIds across 5 consecutive rounds
    expect(seenTemplateIds.size).toBeGreaterThanOrEqual(Math.floor(totalGeneratedPosts * 0.8));
  });

  it('v11.0.5: hydrates compacted dynasty.uclExternalRosters on reload and prevents League->UCL black-screen crash', () => {
    const sorted = [...ACTIVE_PLAYERS].sort((a, b) => b.ovr - a.ovr);
    const gks = sorted.filter((p) => p.position === 'GK').slice(0, 2);
    const dfs = sorted.filter((p) => p.position === 'DF').slice(0, 6);
    const mfs = sorted.filter((p) => p.position === 'MF').slice(0, 5);
    const fws = sorted.filter((p) => p.position === 'FW').slice(0, 3);
    const starters: Player[] = [
      gks[0], dfs[0], dfs[1], dfs[2], dfs[3],
      mfs[0], mfs[1], mfs[2],
      fws[0], fws[1], fws[2],
    ];
    const bench: Player[] = [gks[1], dfs[4], dfs[5], mfs[3], mfs[4]];

    let st: GameState = {
      ...createInitialState(),
      phase: 'league_select',
      formation: '4-3-3',
      starters,
      bench,
    };
    st = gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
    expect(st.season).not.toBeNull();
    expect(st.dynasty?.uclExternalRosters).toBeDefined();

    // Mutate one external UCL player to simulate Dynasty Season 2 aging/growth delta
    const firstExt = UCL_EXTERNAL_TEAMS[0];
    const firstExtId = firstExt.club.id;
    const origPlayer = firstExt.roster[0];
    const mutatedDynasty: GameState = {
      ...st,
      phase: 'season_end',
      season: {
        ...st.season!,
        currentRound: st.season!.totalRounds,
        standings: [
          ...st.season!.standings.filter((r) => r.teamId === USER_CLUB_ID),
          ...st.season!.standings.filter((r) => r.teamId !== USER_CLUB_ID),
        ],
      },
      dynasty: {
        ...st.dynasty!,
        currentSeasonNumber: 2,
        isDynastyContinuation: true,
        uclExternalRosters: {
          ...st.dynasty!.uclExternalRosters,
          [firstExtId]: st.dynasty!.uclExternalRosters![firstExtId].map((p, idx) =>
            idx === 0 ? { ...p, ovr: Math.min(94, p.ovr + 2), age: (p.age ?? 25) + 1 } : p,
          ),
        },
      },
    };

    // Compact for storage (turns canonical players into {_ref: 1} stubs!)
    const compacted = compactGameStateForStorage(mutatedDynasty);
    const compactedRaw = JSON.stringify(compacted);
    const reparsedCompacted = JSON.parse(compactedRaw) as GameState;

    // Verify compaction actually produced _ref stubs on uclExternalRosters
    const stubEntry = reparsedCompacted.dynasty!.uclExternalRosters![firstExtId][1] as unknown as {
      id: string;
      _ref?: number;
      mainPositions?: unknown;
    };
    expect(stubEntry._ref).toBe(1);
    expect(stubEntry.mainPositions).toBeUndefined();

    // 1) Simulate browser refresh via loadSavedGameState()
    const store = new Map<string, string>();
    store.set('football_draft_game_state_v5', compactedRaw);
    const prevWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => store.set(k, String(v)),
          removeItem: (k: string) => store.delete(k),
          clear: () => store.clear(),
          key: (i: number) => Array.from(store.keys())[i] ?? null,
          get length() { return store.size; },
        },
      },
      configurable: true,
      writable: true,
    });

    try {
      const reloaded = loadSavedGameState();
      const reloadedExt = reloaded.dynasty?.uclExternalRosters?.[firstExtId];
      expect(reloadedExt).toBeDefined();
      expect(reloadedExt!.length).toBeGreaterThanOrEqual(11);
      // Every hydrated external player must have valid mainPositions and preserve Dynasty delta
      for (const p of reloadedExt!) {
        expect(Array.isArray(p.mainPositions)).toBe(true);
        expect(p.mainPositions.length).toBeGreaterThan(0);
      }
      expect(reloadedExt![0].ovr).toBe(Math.min(94, origPlayer.ovr + 2));
      expect(reloadedExt![0].age).toBe((origPlayer.age ?? 25) + 1);

      // Entering UCL after reload must succeed cleanly with 36 teams directly in league_phase
      const uclState = gameReducer(reloaded, { type: 'ENTER_UCL_MODE' });
      expect(uclState.phase).toBe('ucl');
      expect(uclState.season?.ucl?.teams).toHaveLength(36);
      expect(uclState.season?.ucl?.stage).toBe('league_phase');
      expect(uclState.season?.transferMarket.isOpen).toBe(false);

      // Skipping UCL after reload must also succeed cleanly
      const skipped = gameReducer(reloaded, { type: 'SKIP_UCL_TO_FINAL_SUMMARY' });
      expect(skipped.phase).toBe('season_end');
      expect(skipped.season?.ucl?.completed).toBe(true);

      // Entering Dynasty offseason after reload must also succeed cleanly
      const offseasonState = gameReducer(skipped, { type: 'ENTER_DYNASTY_OFFSEASON' });
      expect(offseasonState.phase).toBe('offseason');
      expect(offseasonState.dynasty?.offseason).toBeTruthy();

      // 2) Even if ENTER_UCL_MODE or createUclTournamentState receives raw unhydrated _ref stubs in dynasty.uclExternalRosters directly, it must self-heal
      const taintedExternalState: GameState = {
        ...reloaded,
        dynasty: {
          ...reloaded.dynasty!,
          uclExternalRosters: reparsedCompacted.dynasty!.uclExternalRosters,
        },
      };
      const directHealedUcl = gameReducer(taintedExternalState, { type: 'ENTER_UCL_MODE' });
      expect(directHealedUcl.phase).toBe('ucl');
      expect(directHealedUcl.season?.ucl?.teams).toHaveLength(36);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        value: prevWindow,
        configurable: true,
        writable: true,
      });
    }

    const directEngineResult = createUclTournamentState({
      userLeagueId: 'epl',
      userClub: st.season!.clubs.find((c) => c.id === USER_CLUB_ID)!,
      userSquad: [...starters, ...bench],
      userLeagueClubs: st.season!.clubs,
      userLeagueStandings: mutatedDynasty.season!.standings,
      userAiRosters: st.season!.aiRosters,
      otherLeagues: st.season!.otherLeagues,
      externalRostersOverride: reparsedCompacted.dynasty!.uclExternalRosters,
    });
    expect(directEngineResult.ucl.teams).toHaveLength(36);
    expect(Object.keys(directEngineResult.uclPlayerStats).length).toBeGreaterThan(300);
  });
});
