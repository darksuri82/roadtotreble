import { describe, expect, it } from 'vitest';
import { formatPitchCardName } from '../components/dynasty/DynastyBestXiPitch';
import dynastyBestXiPitchSrc from '../components/dynasty/DynastyBestXiPitch.tsx?raw';
import dynastyHallOfFameViewSrc from '../components/dynasty/DynastyHallOfFameView.tsx?raw';
import pixelDynastyHallOfFameSvgSrc from '../components/dynasty/PixelDynastyHallOfFameSvg.tsx?raw';
import dynastyArchiveDetailViewSrc from '../components/legacy/DynastyArchiveDetailView.tsx?raw';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  applyOffseasonEvolutionOvrToLedger,
  backfillDynastyPlayerLedger,
  computeDynastyPerformanceScore,
  createInitialDynastyPlayerLedger,
  enrichDynastyLedgerForDisplay,
  evaluateDynastyHallOfFame,
  extractSeasonClutchImpactsFromSeason,
  isStrictFranchiseStar,
  markRetiredPlayersInDynastyLedger,
  mergeSeasonStatsIntoDynastyLedger,
  recomputeCareerRecordTotals,
  reconcileDynastyLedgerWithCumulativeStats,
  selectDynastyAwards,
  selectDynastyBestXI,
  selectDynastyFranchiseStars,
  selectDynastyTop3,
} from '../engine/dynastyHallOfFameEngine';
import { calculateChemistry, calculateTeamRatings } from '../engine/chemistryEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import { USER_CLUB_ID } from '../engine/matchEngine';
import {
  GLOBAL_DYNASTY_RULE_ERA,
  GLOBAL_RANKING_RULE_ERA,
  mergeWeeklyIntoAllTimeDynastyEntries,
  mergeWeeklyIntoAllTimeHofEntries,
} from '../services/globalRankingService';
import { buildDynastyHallOfFameEntryFromState } from '../store/dynastyReducerHelpers';
import {
  compactGameStateForStorage,
  createInitialState,
  gameReducer,
  loadSavedGameState,
} from '../store/GameContext';
import type {
  DynastyPlayerCareerRecord,
  DynastySeasonSnapshot,
  GlobalDynastyRankingEntry,
  TrophyCabinetItem,
} from '../types/dynasty';
import { DEFAULT_MANAGER_AVATAR, type GameState } from '../types/game';
import type { PlayerSeasonStats } from '../types/league';
import type { GlobalHofRankingEntry } from '../types/legacy';
import type { Player, Position, SubPosition } from '../types/player';

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: overrides.id ?? 'p-test',
    name: overrides.name ?? 'Test Player',
    nationality: '대한민국',
    nationalityCode: 'KR',
    club: 'Test FC',
    leagueId: 'epl',
    position: 'MF',
    mainPositions: ['CM'],
    secondaryPositions: [],
    ovr: 82,
    att: 80,
    mid: 82,
    def: 76,
    stamina: 85,
    age: 23,
    playstyles: ['box_to_box'],
    scoutNote: '테스트 선수',
    isLegend: false,
    ...overrides,
  };
}

function makeStats(
  player: Player,
  overrides: Partial<PlayerSeasonStats> = {},
): PlayerSeasonStats {
  const apps = overrides.appearances ?? 34;
  const avgRating = overrides.avgRating ?? 7.4;
  const ratingSum = overrides.ratingSum ?? Number((apps * avgRating).toFixed(2));
  return {
    playerId: player.id,
    playerName: player.name,
    teamId: USER_CLUB_ID,
    teamName: 'Test FC',
    teamShortName: 'TFC',
    teamPrimaryColor: '#10b981',
    teamSecondaryColor: '#0f172a',
    isUserTeam: true,
    position: player.position,
    mainPositions: [...player.mainPositions],
    ovr: player.ovr,
    appearances: apps,
    starts: overrides.starts ?? apps,
    subAppearances: overrides.subAppearances ?? 0,
    minutesPlayed: overrides.minutesPlayed ?? apps * 85,
    goals: overrides.goals ?? 0,
    assists: overrides.assists ?? 0,
    xgSum: overrides.xgSum ?? 0,
    cleanSheets: overrides.cleanSheets ?? 0,
    momCount: overrides.momCount ?? 0,
    ratingSum,
    avgRating,
    positionCounts: { [player.mainPositions[0]]: apps },
    isLegend: Boolean(player.isLegend),
    ...overrides,
  };
}

function makeRecord(
  overrides: Partial<DynastyPlayerCareerRecord> & {
    playerId: string;
    name: string;
  },
): DynastyPlayerCareerRecord {
  const position: Position = overrides.position ?? 'FW';
  const primaryPosition: SubPosition =
    overrides.primaryPosition ??
    (position === 'GK'
      ? 'GK'
      : position === 'DF'
        ? 'CB'
        : position === 'MF'
          ? 'CM'
          : 'ST');
  const initialOvr = overrides.initialOvr ?? 82;
  const finalOvr = overrides.finalOvr ?? initialOvr;
  const peakOvr = overrides.peakOvr ?? Math.max(initialOvr, finalOvr);
  const apps = overrides.apps ?? 90;
  const avgRating = overrides.avgRating ?? 7.3;
  const ratedApps = overrides.ratedApps ?? apps;
  const ratingSum = overrides.ratingSum ?? Number((ratedApps * avgRating).toFixed(2));

  const base: DynastyPlayerCareerRecord = {
    playerId: overrides.playerId,
    name: overrides.name,
    position,
    primaryPosition,
    positions: overrides.positions ?? [primaryPosition],
    mainPositions: overrides.mainPositions ?? [primaryPosition],
    secondaryPositions: overrides.secondaryPositions,
    nationality: overrides.nationality ?? '잉글랜드',
    nationalityCode: overrides.nationalityCode ?? 'GB',
    isHomegrownYouth: overrides.isHomegrownYouth ?? false,
    isLegend: overrides.isLegend,
    classicEra: overrides.classicEra,
    ageAtStart: overrides.ageAtStart ?? 22,
    ageAtEnd: overrides.ageAtEnd ?? 25,
    seasonsPresent: overrides.seasonsPresent ?? [1, 2, 3],
    joinedSeason: overrides.joinedSeason ?? overrides.seasonsPresent?.[0] ?? 1,
    leftBeforeEnd: overrides.leftBeforeEnd ?? false,
    statusAtEnd: overrides.statusAtEnd ?? 'active',
    initialOvr,
    peakOvr,
    finalOvr,
    ovrGrowth: Math.max(0, peakOvr - initialOvr),
    wasAwakened: overrides.wasAwakened,
    awakenedOvrGain: overrides.awakenedOvrGain,
    bySeason: overrides.bySeason ?? {
      [overrides.joinedSeason ?? overrides.seasonsPresent?.[0] ?? 1]: {
        season: overrides.joinedSeason ?? overrides.seasonsPresent?.[0] ?? 1,
        apps,
        starts: overrides.starts ?? apps,
        goals: overrides.goals ?? 0,
        assists: overrides.assists ?? 0,
        cleanSheets: overrides.cleanSheets ?? 0,
        ratingSum,
        ratedApps,
        avgRating,
        motm: overrides.motm ?? 0,
        ovrStart: initialOvr,
        ovrEnd: finalOvr,
      },
    },
    apps,
    starts: overrides.starts ?? apps,
    goals: overrides.goals ?? 0,
    assists: overrides.assists ?? 0,
    cleanSheets: overrides.cleanSheets ?? 0,
    ratingSum,
    ratedApps,
    avgRating,
    motm: overrides.motm ?? 0,
    seasonBreakdown: overrides.seasonBreakdown ?? [],
    ...(overrides.positionApps ? { positionApps: overrides.positionApps } : {}),
    ...(overrides.clutchPoints !== undefined
      ? { clutchPoints: overrides.clutchPoints }
      : {}),
    ...(overrides.clutchHighlights
      ? { clutchHighlights: overrides.clutchHighlights }
      : {}),
  };

  return recomputeCareerRecordTotals(base);
}

describe('v12.11.0 3시즌 왕조 명예의 전당 엔진 & UI 검증', () => {
  it('1) 전 선수 누적 장부는 중복 병합 시 0% 더블카운팅이며 매각·임대종료·은퇴 선수를 이탈 상태 그대로 보존한다', () => {
    const coreAce = makePlayer({
      id: 'p-ace',
      name: '에이스 스트라이커',
      position: 'FW',
      mainPositions: ['ST'],
      ovr: 79,
      age: 21,
    });
    const soldWinger = makePlayer({
      id: 'p-sold',
      name: '이적한 윙어',
      position: 'FW',
      mainPositions: ['RW'],
      ovr: 84,
      age: 24,
    });
    const loanMid = makePlayer({
      id: 'p-loan',
      name: '임대 미드필더',
      position: 'MF',
      mainPositions: ['CAM'],
      ovr: 83,
      age: 22,
      isLoanedIn: true,
    });
    const retVeteran = makePlayer({
      id: 'p-ret',
      name: '은퇴 수비수',
      position: 'DF',
      mainPositions: ['CB'],
      ovr: 85,
      age: 34,
    });

    let ledger = createInitialDynastyPlayerLedger(
      [coreAce, soldWinger, loanMid, retVeteran],
      1,
    );

    const s1Stats: Record<string, PlayerSeasonStats> = {
      [coreAce.id]: makeStats(coreAce, {
        appearances: 42,
        starts: 40,
        goals: 22,
        assists: 8,
        avgRating: 7.45,
        momCount: 7,
      }),
      [soldWinger.id]: makeStats(soldWinger, {
        appearances: 36,
        starts: 33,
        goals: 12,
        assists: 14,
        avgRating: 7.38,
      }),
      [loanMid.id]: makeStats(loanMid, {
        appearances: 28,
        starts: 24,
        goals: 5,
        assists: 10,
        avgRating: 7.22,
      }),
      [retVeteran.id]: makeStats(retVeteran, {
        appearances: 38,
        starts: 38,
        cleanSheets: 18,
        avgRating: 7.3,
      }),
    };

    // Merge S1 twice to prove strict idempotency
    ledger = mergeSeasonStatsIntoDynastyLedger({
      existingLedger: ledger,
      seasonNumber: 1,
      combinedSeasonStats: s1Stats,
      currentSquad: [coreAce, soldWinger, loanMid, retVeteran],
    });
    ledger = mergeSeasonStatsIntoDynastyLedger({
      existingLedger: ledger,
      seasonNumber: 1,
      combinedSeasonStats: s1Stats,
      currentSquad: [coreAce, soldWinger, loanMid, retVeteran],
    });

    expect(ledger[coreAce.id].apps).toBe(42);
    expect(ledger[coreAce.id].goals).toBe(22);

    // S2: mid-season sale of soldWinger, end-of-S2 loan expiry of loanMid, retirement of retVeteran
    const coreAceS2 = { ...coreAce, ovr: 86, seasonStartOvr: 80 };
    const s2Stats: Record<string, PlayerSeasonStats> = {
      [coreAce.id]: makeStats(coreAceS2, {
        appearances: 46,
        starts: 45,
        goals: 26,
        assists: 11,
        avgRating: 7.62,
        momCount: 10,
      }),
      [soldWinger.id]: makeStats(soldWinger, {
        appearances: 14,
        starts: 12,
        goals: 4,
        assists: 5,
        avgRating: 7.15,
      }),
      [loanMid.id]: makeStats(loanMid, {
        appearances: 20,
        starts: 16,
        goals: 3,
        assists: 7,
        avgRating: 7.1,
      }),
      [retVeteran.id]: makeStats(retVeteran, {
        appearances: 30,
        starts: 28,
        cleanSheets: 14,
        avgRating: 7.18,
      }),
    };

    // Sold mid-S2
    ledger = mergeSeasonStatsIntoDynastyLedger({
      existingLedger: ledger,
      seasonNumber: 2,
      combinedSeasonStats: s2Stats,
      currentSquad: [coreAceS2, loanMid, retVeteran],
      departedPlayers: [{ player: soldWinger, status: 'sold' }],
      markActiveSeasonPresence: false,
    });
    // End of S2 offseason + loan return + retirement
    ledger = mergeSeasonStatsIntoDynastyLedger({
      existingLedger: ledger,
      seasonNumber: 2,
      combinedSeasonStats: s2Stats,
      currentSquad: [coreAceS2, loanMid, retVeteran],
      markLoanedAtSeasonEnd: true,
    });
    // Re-merge S2 idempotently
    ledger = mergeSeasonStatsIntoDynastyLedger({
      existingLedger: ledger,
      seasonNumber: 2,
      combinedSeasonStats: s2Stats,
      currentSquad: [coreAceS2, retVeteran],
    });
    ledger = markRetiredPlayersInDynastyLedger(ledger, [retVeteran.id]);

    // S3 active ace
    const coreAceS3 = { ...coreAce, ovr: 89, seasonStartOvr: 86 };
    const s3Stats: Record<string, PlayerSeasonStats> = {
      [coreAce.id]: makeStats(coreAceS3, {
        appearances: 44,
        starts: 44,
        goals: 24,
        assists: 12,
        avgRating: 7.7,
        momCount: 9,
      }),
    };
    ledger = mergeSeasonStatsIntoDynastyLedger({
      existingLedger: ledger,
      seasonNumber: 3,
      combinedSeasonStats: s3Stats,
      currentSquad: [coreAceS3],
    });

    // Active ace has exact S1+S2+S3 totals and never left
    expect(ledger[coreAce.id].apps).toBe(42 + 46 + 44);
    expect(ledger[coreAce.id].goals).toBe(22 + 26 + 24);
    expect(ledger[coreAce.id].leftBeforeEnd).toBe(false);
    expect(ledger[coreAce.id].statusAtEnd).toBe('active');
    expect(ledger[coreAce.id].seasonBreakdown.map((b) => b.season)).toEqual([1, 2, 3]);

    // Departed players preserved intact with exact statuses
    expect(ledger[soldWinger.id].statusAtEnd).toBe('sold');
    expect(ledger[soldWinger.id].leftBeforeEnd).toBe(true);
    expect(ledger[soldWinger.id].apps).toBe(36 + 14);
    expect(ledger[soldWinger.id].goals).toBe(12 + 4);

    expect(ledger[loanMid.id].statusAtEnd).toBe('loan_ended');
    expect(ledger[loanMid.id].leftBeforeEnd).toBe(true);
    expect(ledger[loanMid.id].apps).toBe(28 + 20);

    expect(ledger[retVeteran.id].statusAtEnd).toBe('retired');
    expect(ledger[retVeteran.id].leftBeforeEnd).toBe(true);
    expect(ledger[retVeteran.id].apps).toBe(38 + 30);

    // Legacy save backfill when `dynastyPlayerLedger` is absent
    const legacyBackfill = backfillDynastyPlayerLedger({
      seasonSnapshots: [
        {
          seasonNumber: 1,
          leagueId: 'epl',
          leagueKoreanName: '프리미어리그',
          finalLeagueRank: 1,
          leaguePoints: 88,
          leagueTotalRounds: 38,
          leagueRecord: '28승 4무 6패',
          cupName: 'FA컵',
          cupResultLabel: '우승',
          cupWon: true,
          uclResultLabel: '4강',
          uclWon: false,
          isLeagueChampion: true,
          isTreble: false,
          trophies: ['리그', '컵'],
          teamAvgOvr: 83,
          chemistry: 90,
          seasonScore: { totalScore: 3000 } as DynastySeasonSnapshot['seasonScore'],
          awakenedCountThisSeason: 1,
          topScorerSummary: '에이스 22G',
          completedAt: '2026-01-01',
        },
      ],
      cumulativeUserClubStats: {
        [coreAce.id]: {
          playerId: coreAce.id,
          playerName: coreAce.name,
          position: 'FW',
          mainPositions: ['ST'],
          latestOvr: 88,
          isLegend: false,
          seasonsPlayed: 2,
          appearances: 88,
          starts: 85,
          goals: 48,
          assists: 19,
          cleanSheets: 0,
          momCount: 17,
          ratingSum: 660,
          avgRating: 7.5,
        },
      },
      formerUserPlayers: {
        [soldWinger.id]: {
          playerId: soldWinger.id,
          playerName: soldWinger.name,
          position: 'FW',
          ovrAtDeparture: 84,
          departedSeason: 2,
          departureType: 'big_club_sale',
          appearances: 50,
          goals: 16,
          assists: 19,
          cleanSheets: 0,
          wonTrophyWithUser: true,
          wasAwakenedByUser: false,
          wasYouthGraduate: false,
        },
      },
      currentSquad: [coreAceS3],
      currentSeasonNumber: 3,
      completed: true,
    });
    expect(legacyBackfill[coreAce.id].apps).toBe(88);
    expect(legacyBackfill[soldWinger.id].statusAtEnd).toBe('sold');
    expect(legacyBackfill[soldWinger.id].leftBeforeEnd).toBe(true);
  });

  it('2) 소표본("깔짝 출전") 역전을 원천 차단하고 3년 최고 평점상은 50경기 이상(폴백 시 30경기+) 기준으로 엄격 선정한다', () => {
    const subCam = makeRecord({
      playerId: 'p-tiny',
      name: '반짝 로테이션',
      position: 'FW',
      primaryPosition: 'ST',
      initialOvr: 92,
      peakOvr: 92,
      finalOvr: 92,
      seasonsPresent: [3],
      joinedSeason: 3,
      apps: 8,
      starts: 4,
      goals: 6,
      assists: 1,
      avgRating: 8.4,
    });
    const workhorse = makeRecord({
      playerId: 'p-iron',
      name: '왕조의 철인',
      position: 'FW',
      primaryPosition: 'ST',
      initialOvr: 86,
      peakOvr: 86,
      finalOvr: 86,
      seasonsPresent: [1, 2, 3],
      apps: 115,
      starts: 112,
      goals: 52,
      assists: 24,
      avgRating: 7.55,
      motm: 15,
    });

    const tinyScore = computeDynastyPerformanceScore(subCam);
    const workhorseScore = computeDynastyPerformanceScore(workhorse);
    expect(workhorseScore.finalScore).toBeGreaterThan(tinyScore.finalScore * 2);

    const scoredPool = [
      { record: subCam, score: tinyScore },
      { record: workhorse, score: workhorseScore },
      {
        record: makeRecord({
          playerId: 'p-45',
          name: '45경기 고평점',
          position: 'MF',
          primaryPosition: 'CAM',
          seasonsPresent: [2],
          joinedSeason: 2,
          apps: 45,
          starts: 42,
          goals: 12,
          assists: 20,
          avgRating: 7.95,
        }),
        score: computeDynastyPerformanceScore(
          makeRecord({
            playerId: 'p-45',
            name: '45경기 고평점',
            position: 'MF',
            primaryPosition: 'CAM',
            seasonsPresent: [2],
            joinedSeason: 2,
            apps: 45,
            starts: 42,
            goals: 12,
            assists: 20,
            avgRating: 7.95,
          }),
        ),
      },
      {
        record: makeRecord({
          playerId: 'p-60',
          name: '60경기 사령관',
          position: 'MF',
          primaryPosition: 'CM',
          seasonsPresent: [1, 2],
          apps: 60,
          starts: 58,
          goals: 14,
          assists: 32,
          avgRating: 7.72,
        }),
        score: computeDynastyPerformanceScore(
          makeRecord({
            playerId: 'p-60',
            name: '60경기 사령관',
            position: 'MF',
            primaryPosition: 'CM',
            seasonsPresent: [1, 2],
            apps: 60,
            starts: 58,
            goals: 14,
            assists: 32,
            avgRating: 7.72,
          }),
        ),
      },
      {
        record: makeRecord({
          playerId: 'p-gk',
          name: '수문장',
          position: 'GK',
          primaryPosition: 'GK',
          apps: 110,
          starts: 110,
          cleanSheets: 48,
          avgRating: 7.38,
        }),
        score: computeDynastyPerformanceScore(
          makeRecord({
            playerId: 'p-gk',
            name: '수문장',
            position: 'GK',
            primaryPosition: 'GK',
            apps: 110,
            starts: 110,
            cleanSheets: 48,
            avgRating: 7.38,
          }),
        ),
      },
      {
        record: makeRecord({
          playerId: 'p-df-cs',
          name: '수비수 다클린시트',
          position: 'DF',
          primaryPosition: 'CB',
          apps: 118,
          starts: 118,
          cleanSheets: 54,
          avgRating: 7.35,
        }),
        score: computeDynastyPerformanceScore(
          makeRecord({
            playerId: 'p-df-cs',
            name: '수비수 다클린시트',
            position: 'DF',
            primaryPosition: 'CB',
            apps: 118,
            starts: 118,
            cleanSheets: 54,
            avgRating: 7.35,
          }),
        ),
      },
    ];

    const top3 = selectDynastyTop3(scoredPool);
    expect(top3[0].record.playerId).toBe('p-iron');
    expect(top3.map((t) => t.record.playerId)).not.toContain('p-tiny');

    const awards = selectDynastyAwards(scoredPool);
    expect(awards.goldenBoot?.record.playerId).toBe('p-iron');
    // Strictly 50+ apps required: 45-app player @ 7.95 loses to 60-app player @ 7.72
    expect(awards.ratingKing?.record.playerId).toBe('p-60');
    expect(awards.ratingKing?.qualificationLabel).toContain('50경기');
    expect(awards.playmakerKing?.record.playerId).toBe('p-60');
    // GK prioritized for Golden Glove even if DF played more games
    expect(awards.goldenGlove?.record.playerId).toBe('p-gk');

    // Safe fallback when 0 players reach 50 apps
    const smallSeasonAwards = selectDynastyAwards([
      {
        record: makeRecord({
          playerId: 'p-35',
          name: '35경기 주역',
          position: 'MF',
          primaryPosition: 'CM',
          apps: 35,
          starts: 34,
          avgRating: 7.64,
        }),
        score: computeDynastyPerformanceScore(
          makeRecord({
            playerId: 'p-35',
            name: '35경기 주역',
            position: 'MF',
            primaryPosition: 'CM',
            apps: 35,
            starts: 34,
            avgRating: 7.64,
          }),
        ),
      },
    ]);
    expect(smallSeasonAwards.ratingKing?.record.playerId).toBe('p-35');
    expect(smallSeasonAwards.ratingKing?.qualificationLabel).toContain('30경기');
  });

  it('3) OVR 직접 가점은 0%이며 언더독·성골 유스 폭풍 성장 주역에게 +8~15% 서사 가산점과 배지를 부여한다', () => {
    const lowOvrSameStat = makeRecord({
      playerId: 'p-ovr78',
      name: '동일스탯 저OVR',
      position: 'MF',
      primaryPosition: 'CM',
      initialOvr: 78,
      peakOvr: 78,
      finalOvr: 78,
      apps: 100,
      starts: 95,
      goals: 18,
      assists: 25,
      avgRating: 7.35,
      motm: 5,
    });
    const highOvrSameStat = makeRecord({
      playerId: 'p-ovr93',
      name: '동일스탯 고OVR',
      position: 'MF',
      primaryPosition: 'CM',
      initialOvr: 93,
      peakOvr: 93,
      finalOvr: 93,
      apps: 100,
      starts: 95,
      goals: 18,
      assists: 25,
      avgRating: 7.35,
      motm: 5,
    });

    const lowScore = computeDynastyPerformanceScore(lowOvrSameStat);
    const highScore = computeDynastyPerformanceScore(highOvrSameStat);
    expect(lowScore.finalScore).toBeCloseTo(highScore.finalScore, 6);

    const underdogHero = makeRecord({
      playerId: 'p-underdog',
      name: '기적의 언더독',
      position: 'FW',
      primaryPosition: 'ST',
      initialOvr: 77,
      peakOvr: 87,
      finalOvr: 87,
      joinedSeason: 1,
      seasonsPresent: [1, 2, 3],
      apps: 120,
      starts: 115,
      goals: 58,
      assists: 22,
      avgRating: 7.55,
      motm: 14,
    });
    const equalStatStar = makeRecord({
      playerId: 'p-star90',
      name: '원래 슈퍼스타',
      position: 'FW',
      primaryPosition: 'ST',
      initialOvr: 90,
      peakOvr: 90,
      finalOvr: 90,
      joinedSeason: 1,
      seasonsPresent: [1, 2, 3],
      apps: 120,
      starts: 115,
      goals: 58,
      assists: 22,
      avgRating: 7.55,
      motm: 14,
    });
    const homegrownGem = makeRecord({
      playerId: 'p-hg',
      name: '성골 원더키드',
      position: 'MF',
      primaryPosition: 'CAM',
      isHomegrownYouth: true,
      initialOvr: 76,
      peakOvr: 85,
      finalOvr: 85,
      joinedSeason: 2,
      seasonsPresent: [2, 3],
      apps: 72,
      starts: 68,
      goals: 19,
      assists: 30,
      avgRating: 7.52,
    });
    const highOvrRotation = makeRecord({
      playerId: 'p-rot91',
      name: 'OVR91 로테이션',
      position: 'FW',
      primaryPosition: 'ST',
      initialOvr: 91,
      peakOvr: 91,
      finalOvr: 91,
      joinedSeason: 3,
      seasonsPresent: [3],
      apps: 30,
      starts: 26,
      goals: 15,
      assists: 5,
      avgRating: 7.45,
    });

    const underdogScore = computeDynastyPerformanceScore(underdogHero);
    const starScore = computeDynastyPerformanceScore(equalStatStar);
    const hgScore = computeDynastyPerformanceScore(homegrownGem);
    const rotScore = computeDynastyPerformanceScore(highOvrRotation);

    expect(underdogScore.growthBadge).toBe('언더독의 반란');
    expect(underdogScore.growthNarrativeMultiplier).toBeGreaterThanOrEqual(1.08);
    expect(underdogScore.growthNarrativeMultiplier).toBeLessThanOrEqual(1.15);
    expect(underdogScore.finalScore).toBeGreaterThan(starScore.finalScore);
    expect(underdogScore.finalScore).toBeGreaterThan(rotScore.finalScore);
    expect(hgScore.growthBadge).toBe('성골 신화');

    const top3 = selectDynastyTop3([
      { record: underdogHero, score: underdogScore },
      { record: equalStatStar, score: starScore },
      { record: homegrownGem, score: hgScore },
    ]);
    expect(top3[0].record.playerId).toBe('p-underdog');
    for (const entry of top3) {
      expect(entry.headlineReason.length).toBeGreaterThan(5);
      expect(entry.headlineReason).not.toMatch(/\bAI\b|봇|컴퓨터/);
    }
  });

  it('4) 프랜차이즈 스타는 [1,2,3] 개근+무이탈만 허용(재영입 제외)하며 베스트 XI은 11명 전원 무중복·GK 1명을 보장한다', () => {
    const squadRecords: DynastyPlayerCareerRecord[] = [
      makeRecord({
        playerId: 'gk-1',
        name: '원클럽 수문장',
        position: 'GK',
        primaryPosition: 'GK',
        apps: 132,
        starts: 132,
        cleanSheets: 56,
        avgRating: 7.42,
        seasonsPresent: [1, 2, 3],
        leftBeforeEnd: false,
      }),
      makeRecord({
        playerId: 'gk-2',
        name: '세컨드 키퍼',
        position: 'GK',
        primaryPosition: 'GK',
        apps: 28,
        starts: 28,
        cleanSheets: 10,
        avgRating: 7.3,
        seasonsPresent: [2, 3],
      }),
      makeRecord({
        playerId: 'df-lb',
        name: '레프트백 프랜차이즈',
        position: 'DF',
        primaryPosition: 'LB',
        mainPositions: ['LB', 'LWB'],
        apps: 118,
        cleanSheets: 44,
        assists: 19,
        avgRating: 7.36,
        seasonsPresent: [1, 2, 3],
        leftBeforeEnd: false,
      }),
      makeRecord({
        playerId: 'df-cb1',
        name: '센터백 캡틴',
        position: 'DF',
        primaryPosition: 'CB',
        apps: 128,
        cleanSheets: 52,
        goals: 9,
        avgRating: 7.48,
        seasonsPresent: [1, 2, 3],
        leftBeforeEnd: false,
      }),
      makeRecord({
        playerId: 'df-cb2',
        name: '센터백 파트너',
        position: 'DF',
        primaryPosition: 'CB',
        apps: 104,
        cleanSheets: 41,
        goals: 6,
        avgRating: 7.28,
        seasonsPresent: [1, 2, 3],
        leftBeforeEnd: true, // sold S2 then re-signed -> MUST NOT qualify for franchise stars!
        statusAtEnd: 'active',
      }),
      makeRecord({
        playerId: 'df-rb',
        name: '라이트백 돌격대장',
        position: 'DF',
        primaryPosition: 'RB',
        mainPositions: ['RB', 'RWB'],
        apps: 96,
        cleanSheets: 36,
        assists: 18,
        avgRating: 7.31,
        seasonsPresent: [2, 3],
        joinedSeason: 2,
      }),
      makeRecord({
        playerId: 'mf-cdm',
        name: '수비형 미드 진공청소기',
        position: 'MF',
        primaryPosition: 'CDM',
        mainPositions: ['CDM', 'CM'],
        apps: 121,
        goals: 8,
        assists: 18,
        cleanSheets: 40,
        avgRating: 7.41,
        seasonsPresent: [1, 2, 3],
        leftBeforeEnd: false,
      }),
      makeRecord({
        playerId: 'mf-cm',
        name: '마에스트로 CM',
        position: 'MF',
        primaryPosition: 'CM',
        mainPositions: ['CM', 'CAM'],
        apps: 125,
        goals: 21,
        assists: 34,
        avgRating: 7.6,
        seasonsPresent: [1, 2, 3],
        leftBeforeEnd: false,
      }),
      makeRecord({
        playerId: 'mf-cam',
        name: '유스 10번',
        position: 'MF',
        primaryPosition: 'CAM',
        mainPositions: ['CAM', 'CM'],
        isHomegrownYouth: true,
        initialOvr: 76,
        peakOvr: 86,
        finalOvr: 86,
        apps: 98,
        goals: 24,
        assists: 29,
        avgRating: 7.5,
        seasonsPresent: [2, 3],
        joinedSeason: 2,
      }),
      makeRecord({
        playerId: 'fw-lw',
        name: '좌측 크랙',
        position: 'FW',
        primaryPosition: 'LW',
        mainPositions: ['LW', 'LM'],
        apps: 112,
        goals: 39,
        assists: 28,
        avgRating: 7.56,
        seasonsPresent: [1, 2, 3],
        leftBeforeEnd: false,
      }),
      makeRecord({
        playerId: 'fw-st',
        name: '주전 9번',
        position: 'FW',
        primaryPosition: 'ST',
        apps: 124,
        goals: 66,
        assists: 17,
        avgRating: 7.68,
        seasonsPresent: [1, 2, 3],
        leftBeforeEnd: false,
      }),
      makeRecord({
        playerId: 'fw-rw',
        name: '우측 윙어(이적 이탈)',
        position: 'FW',
        primaryPosition: 'RW',
        mainPositions: ['RW', 'RM'],
        apps: 78,
        goals: 26,
        assists: 22,
        avgRating: 7.44,
        seasonsPresent: [1, 2],
        leftBeforeEnd: true,
        statusAtEnd: 'sold',
      }),
      makeRecord({
        playerId: 'fw-sub',
        name: '백업 포워드',
        position: 'FW',
        primaryPosition: 'ST',
        apps: 40,
        goals: 12,
        assists: 4,
        avgRating: 7.1,
        seasonsPresent: [3],
        joinedSeason: 3,
      }),
    ];

    const ledger = Object.fromEntries(squadRecords.map((r) => [r.playerId, r]));
    const report = evaluateDynastyHallOfFame(ledger, { preferredFormation: '4-3-3' });

    // Strict franchise verification
    expect(isStrictFranchiseStar(ledger['df-cb2'])).toBe(false); // leftBeforeEnd: true even with [1,2,3]
    expect(isStrictFranchiseStar(ledger['fw-rw'])).toBe(false); // [1,2] sold
    expect(isStrictFranchiseStar(ledger['df-rb'])).toBe(false); // [2,3] joined S2
    const franchiseIds = report.franchiseStars.map((f) => f.record.playerId);
    expect(selectDynastyFranchiseStars(report.allRecords).map((f) => f.record.playerId)).toEqual(
      franchiseIds,
    );
    expect(franchiseIds).toContain('gk-1');
    expect(franchiseIds).toContain('df-cb1');
    expect(franchiseIds).toContain('fw-st');
    expect(franchiseIds).not.toContain('df-cb2');
    expect(franchiseIds).not.toContain('fw-rw');
    expect(franchiseIds).not.toContain('df-rb');

    // Best XI verification: exact 11 unique players, 1 GK at slot 0, 0 GKs outfield
    const bestXi = selectDynastyBestXI(report.allRecords, {
      preferredFormation: '4-3-3',
    });
    expect(bestXi.slots).toHaveLength(11);
    const uniqueIds = new Set(bestXi.slots.map((s) => s.record.playerId));
    expect(uniqueIds.size).toBe(11);
    expect(bestXi.slots[0].slotPosition).toBe('GK');
    expect(bestXi.slots[0].record.position).toBe('GK');
    for (const outfield of bestXi.slots.slice(1)) {
      expect(outfield.slotPosition).not.toBe('GK');
      expect(outfield.record.position).not.toBe('GK');
    }
  });

  it('5) UI 위생 제약(no backdrop-blur/zoom/text-in-svg/메타금지어) 및 v12.11.0 릴리즈 문서를 동기화한다', () => {
    const uiSources = [
      pixelDynastyHallOfFameSvgSrc,
      dynastyBestXiPitchSrc,
      dynastyHallOfFameViewSrc,
      dynastyArchiveDetailViewSrc,
    ];
    for (const content of uiSources) {
      expect(content).not.toContain('backdrop-blur');
      expect(content).not.toMatch(/\bzoom\s*:/);
      expect(content).not.toMatch(/봇|컴퓨터|\bAI\b/);
    }

    expect(pixelDynastyHallOfFameSvgSrc).toContain('shapeRendering="crispEdges"');
    expect(pixelDynastyHallOfFameSvgSrc).not.toContain('<text');

    expect(PATCH_NOTES[0].version).toBe(CURRENT_APP_VERSION);
    expect(PATCH_NOTES.some((p) => p.version === 'v12.11.0')).toBe(true);
    expect(PATCH_NOTES[0].tag).toBe('LATEST');
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toContain(CURRENT_APP_VERSION);
  });

  it('6) v12.11.1 핫픽스: 0경기 후보 혼입·멀티 포지션 그리디 잠식을 헝가리안 매칭으로 차단하고 클래식 피치 이름을 정상 표시한다', () => {
    // Reproduce the exact 4-4-2-diamond scenario:
    // - 11 played players (including MF/CB hybrid classic (80s) + real 2nd CB)
    // - 1 unplayed 0-appearance natural CAM ('알쿠에', 0G, ★0.00)
    const records: DynastyPlayerCareerRecord[] = [
      makeRecord({
        playerId: 'gk-vicario',
        name: '비카리오',
        position: 'GK',
        primaryPosition: 'GK',
        apps: 74,
        starts: 74,
        cleanSheets: 36,
        avgRating: 7.1,
      }),
      makeRecord({
        playerId: 'df-maldini',
        name: '파올로 말디니 (90s)',
        classicEra: '90s',
        position: 'DF',
        primaryPosition: 'LB',
        mainPositions: ['LB', 'CB'],
        apps: 164,
        cleanSheets: 91,
        avgRating: 7.78,
      }),
      makeRecord({
        playerId: 'df-vdv',
        name: '미키 판 더 펜',
        position: 'DF',
        primaryPosition: 'CB',
        apps: 110,
        cleanSheets: 57,
        avgRating: 7.56,
      }),
      makeRecord({
        playerId: 'df-cb2',
        name: '실전 주전 센터백',
        position: 'DF',
        primaryPosition: 'CB',
        apps: 92,
        cleanSheets: 44,
        avgRating: 7.42,
      }),
      makeRecord({
        playerId: 'df-hakimi',
        name: '하키미',
        position: 'DF',
        primaryPosition: 'RB',
        apps: 162,
        cleanSheets: 91,
        avgRating: 7.79,
      }),
      makeRecord({
        playerId: 'mf-rijkaard',
        name: '프랑크 레이카르트 (80s)',
        classicEra: '80s',
        position: 'MF',
        primaryPosition: 'CDM',
        mainPositions: ['CDM', 'CM'],
        secondaryPositions: ['CB'],
        apps: 164,
        goals: 33,
        assists: 30,
        avgRating: 7.59,
      }),
      makeRecord({
        playerId: 'mf-bruno',
        name: '페르난데스',
        position: 'MF',
        primaryPosition: 'CAM',
        mainPositions: ['CAM', 'CM', 'CDM'],
        apps: 164,
        goals: 38,
        assists: 47,
        avgRating: 7.67,
      }),
      makeRecord({
        playerId: 'mf-gross',
        name: '파스칼 그로스',
        position: 'MF',
        primaryPosition: 'CM',
        apps: 144,
        goals: 42,
        assists: 31,
        avgRating: 7.7,
      }),
      makeRecord({
        playerId: 'mf-moreira',
        name: '모레이라',
        position: 'MF',
        primaryPosition: 'CM',
        apps: 53,
        goals: 16,
        assists: 8,
        avgRating: 7.36,
      }),
      makeRecord({
        playerId: 'fw-bianchi',
        name: '시모네 비안키',
        position: 'FW',
        primaryPosition: 'ST',
        apps: 164,
        goals: 103,
        assists: 43,
        avgRating: 7.98,
      }),
      makeRecord({
        playerId: 'fw-dembele',
        name: '우스만 뎀벨레',
        position: 'FW',
        primaryPosition: 'ST',
        mainPositions: ['ST', 'RW'],
        apps: 111,
        goals: 68,
        assists: 39,
        avgRating: 8.06,
      }),
      // 0-appearance natural CAM who MUST NEVER enter Best XI or Franchise Stars
      makeRecord({
        playerId: 'mf-zero-cam',
        name: '알쿠에',
        position: 'MF',
        primaryPosition: 'CAM',
        mainPositions: ['CAM'],
        apps: 0,
        starts: 0,
        goals: 0,
        assists: 0,
        avgRating: 0,
        seasonsPresent: [1, 2, 3],
        leftBeforeEnd: false,
      }),
    ];

    const ledger = Object.fromEntries(records.map((r) => [r.playerId, r]));
    const report = evaluateDynastyHallOfFame(ledger, {
      preferredFormation: '4-4-2-diamond',
    });

    const xiIds = report.bestXI.slots.map((s) => s.record.playerId);
    expect(report.bestXI.slots).toHaveLength(11);
    expect(xiIds).not.toContain('mf-zero-cam');
    expect(xiIds).toContain('df-cb2');
    expect(xiIds).toContain('mf-rijkaard');
    for (const slot of report.bestXI.slots) {
      expect(slot.record.apps).toBeGreaterThan(0);
    }

    // 0-app player must also never appear in Franchise Stars
    expect(report.franchiseStars.map((f) => f.record.playerId)).not.toContain('mf-zero-cam');

    // Era Classic names must display real player surname/name, NEVER '(90s)' or '(80s)'
    const maldiniFmt = formatPitchCardName('파올로 말디니 (90s)', '90s');
    expect(maldiniFmt.displayName).toBe('파올로 말디니');
    expect(maldiniFmt.eraTag).toBe('90s');

    const rijkaardFmt = formatPitchCardName('프랑크 레이카르트 (80s)', '80s');
    expect(rijkaardFmt.displayName).toBe('레이카르트');
    expect(rijkaardFmt.eraTag).toBe('80s');

    const vdvFmt = formatPitchCardName('미키 판 더 펜');
    expect(vdvFmt.displayName).toBe('더 펜');
    expect(vdvFmt.eraTag).toBeNull();
  });

  it('8) v12.11.2 offseason reload backfill preserves Season 1 stats (never zeros S1) and self-heals affected S3 saves from cumulativeUserClubStats', () => {
    const yamalOffseason = makePlayer({
      id: 'act-004',
      name: '라민 야말',
      position: 'FW',
      mainPositions: ['RW'],
      ovr: 95,
      age: 20,
    });
    const summerSigning = makePlayer({
      id: 'p-summer-s2',
      name: '여름 영입생',
      position: 'MF',
      mainPositions: ['CM'],
      ovr: 85,
      age: 23,
    });
    const s1Snapshot: DynastySeasonSnapshot = {
      seasonNumber: 1,
      leagueId: 'epl',
      leagueKoreanName: '프리미어리그',
      finalLeagueRank: 1,
      leaguePoints: 94,
      leagueTotalRounds: 38,
      leagueRecord: '30승 4무 4패',
      cupName: 'FA컵',
      cupResultLabel: '우승',
      cupWon: true,
      uclResultLabel: '우승',
      uclWon: true,
      isLeagueChampion: true,
      isTreble: true,
      trophies: ['프리미어리그 우승', 'FA컵 우승', 'UCL 우승'],
      teamAvgOvr: 88,
      chemistry: 96,
      seasonScore: {
        leagueConvertedScore: 3000,
        leagueRankBonus: 1490,
        cupBonus: 850,
        uclBonus: 2500,
        honorsBonus: 1600,
        underdogBonus: 0,
        totalScore: 12000,
        grade: 'S+',
      },
      awakenedCountThisSeason: 1,
      topScorerSummary: '라민 야말 28G',
      completedAt: '2026-11-10T05:00:00.000Z',
      startersSnapshot: [
        {
          id: 'act-004',
          name: '라민 야말',
          ovr: 92,
          position: 'FW',
          mainPositions: ['RW'],
          isLegend: false,
          age: 19,
        },
      ],
    };

    // Case A: Offseason reload (between S1 and S2) on a save without `dynastyPlayerLedger`
    const backfilledOffseason = backfillDynastyPlayerLedger({
      seasonSnapshots: [s1Snapshot],
      cumulativeUserClubStats: {
        'act-004': {
          playerId: 'act-004',
          playerName: '라민 야말',
          position: 'FW',
          mainPositions: ['RW'],
          latestOvr: 95,
          isLegend: false,
          seasonsPlayed: 1,
          appearances: 56,
          starts: 56,
          goals: 29,
          assists: 25,
          cleanSheets: 0,
          momCount: 14,
          ratingSum: 451.36,
          avgRating: 8.06,
        },
      },
      originalCoreMetaById: {
        'act-004': { name: '라민 야말', position: 'FW', ovr: 92 },
      },
      currentSquad: [yamalOffseason, summerSigning],
      currentSeasonNumber: 2,
      offseasonTargetSeason: 2,
      completed: false,
    });

    const recYamal = backfilledOffseason['act-004'];
    expect(recYamal).toBeDefined();
    expect(recYamal.bySeason[1]?.apps).toBe(56);
    expect(recYamal.bySeason[1]?.goals).toBe(29);
    expect(recYamal.bySeason[1]?.assists).toBe(25);
    expect(recYamal.bySeason[1]?.avgRating).toBeCloseTo(8.06, 2);
    expect(recYamal.ageAtStart).toBe(19);
    expect(recYamal.ageAtEnd).toBe(20);
    expect(recYamal.initialOvr).toBe(92);
    expect(recYamal.finalOvr).toBe(95);
    // Newly signed summer player belongs strictly to targetSeason 2, NOT Season 1
    expect(backfilledOffseason['p-summer-s2']?.seasonsPresent).toEqual([2]);

    // Case B: Already-affected S3 save (exact screenshot scenario: S1=0, S2=57, S3=58, age 20->21)
    // while `cumulativeUserClubStats` still holds S1(56) + S2(57) = 113 apps
    const brokenYamal = recomputeCareerRecordTotals({
      ...makeRecord({
        playerId: 'act-004',
        name: '라민 야말',
        position: 'FW',
        primaryPosition: 'RW',
        mainPositions: ['RW'],
        initialOvr: 92,
        peakOvr: 95,
        finalOvr: 95,
        seasonsPresent: [1, 2, 3],
        joinedSeason: 1,
        leftBeforeEnd: false,
      }),
      ageAtStart: 20,
      ageAtEnd: 21,
      bySeason: {
        1: {
          season: 1,
          apps: 0,
          starts: 0,
          goals: 0,
          assists: 0,
          cleanSheets: 0,
          ratingSum: 0,
          ratedApps: 0,
          avgRating: 0,
          motm: 0,
          ovrStart: 95,
          ovrEnd: 95,
        },
        2: {
          season: 2,
          apps: 57,
          starts: 57,
          goals: 31,
          assists: 33,
          cleanSheets: 0,
          ratingSum: 460.56,
          ratedApps: 57,
          avgRating: 8.08,
          motm: 16,
          ovrStart: 95,
          ovrEnd: 95,
        },
        3: {
          season: 3,
          apps: 58,
          starts: 58,
          goals: 35,
          assists: 34,
          cleanSheets: 0,
          ratingSum: 470.96,
          ratedApps: 58,
          avgRating: 8.12,
          motm: 18,
          ovrStart: 95,
          ovrEnd: 95,
        },
      },
    });

    const healed = reconcileDynastyLedgerWithCumulativeStats({
      ledger: { 'act-004': brokenYamal },
      seasonSnapshots: [
        s1Snapshot,
        { ...s1Snapshot, seasonNumber: 2 },
      ],
      cumulativeUserClubStats: {
        'act-004': {
          playerId: 'act-004',
          playerName: '라민 야말',
          position: 'FW',
          mainPositions: ['RW'],
          latestOvr: 95,
          isLegend: false,
          seasonsPlayed: 2,
          appearances: 113, // S1 (56) + S2 (57)
          starts: 113,
          goals: 60, // S1 (29) + S2 (31)
          assists: 58, // S1 (25) + S2 (33)
          cleanSheets: 0,
          momCount: 30,
          ratingSum: 911.92, // S1 (451.36) + S2 (460.56)
          avgRating: 8.07,
        },
      },
      originalCoreMetaById: {
        'act-004': { name: '라민 야말', position: 'FW', ovr: 92 },
      },
      currentSeasonNumber: 3,
      isOffseason: false,
      completed: false,
    });

    expect(healed['act-004'].bySeason[1]?.apps).toBe(56);
    expect(healed['act-004'].bySeason[1]?.goals).toBe(29);
    expect(healed['act-004'].bySeason[1]?.assists).toBe(25);
    expect(healed['act-004'].bySeason[1]?.avgRating).toBeCloseTo(8.06, 2);
    expect(healed['act-004'].bySeason[2]?.apps).toBe(57);
    expect(healed['act-004'].bySeason[3]?.apps).toBe(58);
    expect(healed['act-004'].apps).toBe(171);
    expect(healed['act-004'].ageAtStart).toBe(19);
    expect(healed['act-004'].ageAtEnd).toBe(21);

    // Strictly idempotent: running reconciliation again returns the exact same reference
    const secondPass = reconcileDynastyLedgerWithCumulativeStats({
      ledger: healed,
      seasonSnapshots: [
        s1Snapshot,
        { ...s1Snapshot, seasonNumber: 2 },
      ],
      cumulativeUserClubStats: {
        'act-004': {
          playerId: 'act-004',
          playerName: '라민 야말',
          position: 'FW',
          mainPositions: ['RW'],
          latestOvr: 95,
          isLegend: false,
          seasonsPlayed: 2,
          appearances: 113,
          starts: 113,
          goals: 60,
          assists: 58,
          cleanSheets: 0,
          momCount: 30,
          ratingSum: 911.92,
          avgRating: 8.07,
        },
      },
      originalCoreMetaById: {
        'act-004': { name: '라민 야말', position: 'FW', ovr: 92 },
      },
      currentSeasonNumber: 3,
      isOffseason: false,
      completed: false,
    });
    expect(secondPass).toBe(healed);
  });

  it('9) v12.11.2 full real-reducer S1 -> offseason reload -> S2 -> S3 lifecycle preserves Season 1, 2, and 3 stats', () => {
    // Pick young active players (age <= 26) so core starters survive all 3 seasons cleanly
    const youngActive = [...ACTIVE_PLAYERS]
      .filter((p) => (p.age ?? 24) <= 26)
      .sort((a, b) => b.ovr - a.ovr);
    const gks = youngActive.filter((p) => p.position === 'GK').slice(0, 2);
    const dfs = youngActive.filter((p) => p.position === 'DF').slice(0, 6);
    const mfs = youngActive.filter((p) => p.position === 'MF').slice(0, 5);
    const fws = youngActive.filter((p) => p.position === 'FW').slice(0, 3);
    const starters: Player[] = [
      gks[0],
      dfs[0],
      dfs[1],
      dfs[2],
      dfs[3],
      mfs[0],
      mfs[1],
      mfs[2],
      fws[0],
      fws[1],
      fws[2],
    ];
    const bench: Player[] = [gks[1], dfs[4], dfs[5], mfs[3], mfs[4]];
    const anchorStarterId = starters[8].id;

    let st: GameState = {
      ...createInitialState(),
      phase: 'league_select',
      formation: '4-3-3',
      starters,
      bench,
    };
    st = gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
    expect(st.dynasty?.dynastyPlayerLedger?.[anchorStarterId]).toBeDefined();

    // Finish Season 1
    st = gameReducer(st, { type: 'SKIP_TO_SEASON_END' });
    if (st.phase !== 'season_end') {
      st = gameReducer(st, { type: 'SKIP_UCL_TO_FINAL_SUMMARY' });
    }
    const s1AppsBeforeOffseason =
      st.dynasty?.dynastyPlayerLedger?.[anchorStarterId]?.bySeason[1]?.apps ?? 0;
    expect(s1AppsBeforeOffseason).toBeGreaterThan(0);

    // Enter S1 -> S2 Offseason
    st = gameReducer(st, { type: 'ENTER_DYNASTY_OFFSEASON' });
    expect(st.phase).toBe('offseason');
    expect(
      st.dynasty?.dynastyPlayerLedger?.[anchorStarterId]?.bySeason[1]?.apps,
    ).toBe(s1AppsBeforeOffseason);

    // Simulate reloading a pre-v12.11.0 offseason save (dynastyPlayerLedger stripped!)
    const strippedOffseason: GameState = {
      ...st,
      dynasty: {
        ...st.dynasty!,
        dynastyPlayerLedger: undefined,
      },
    };
    const compactedRaw = JSON.stringify(
      compactGameStateForStorage(strippedOffseason),
    );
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
          get length() {
            return store.size;
          },
        },
      },
      configurable: true,
      writable: true,
    });
    try {
      st = loadSavedGameState();
    } finally {
      Object.defineProperty(globalThis, 'window', {
        value: prevWindow,
        configurable: true,
        writable: true,
      });
    }

    // Season 1 stats MUST survive offseason save reload with zero loss!
    expect(
      st.dynasty?.dynastyPlayerLedger?.[anchorStarterId]?.bySeason[1]?.apps,
    ).toBe(s1AppsBeforeOffseason);

    // Start Season 2 & finish Season 2
    if ([...st.starters, ...st.bench].filter(Boolean).length < 16) {
      st = gameReducer(st, { type: 'OFFSEASON_EMERGENCY_FILL' });
    }
    st = gameReducer(st, { type: 'START_NEXT_DYNASTY_SEASON' });
    expect(st.phase).toBe('season');
    expect(st.season?.seasonNumber).toBe(2);
    st = gameReducer(st, { type: 'SKIP_TO_SEASON_END' });
    if (st.phase !== 'season_end') {
      st = gameReducer(st, { type: 'SKIP_UCL_TO_FINAL_SUMMARY' });
    }
    st = gameReducer(st, { type: 'ENTER_DYNASTY_OFFSEASON' });
    if ([...st.starters, ...st.bench].filter(Boolean).length < 16) {
      st = gameReducer(st, { type: 'OFFSEASON_EMERGENCY_FILL' });
    }

    // Start Season 3 & finish Season 3
    st = gameReducer(st, { type: 'START_NEXT_DYNASTY_SEASON' });
    expect(st.phase).toBe('season');
    expect(st.season?.seasonNumber).toBe(3);
    st = gameReducer(st, { type: 'SKIP_TO_SEASON_END' });
    if (st.phase !== 'season_end') {
      st = gameReducer(st, { type: 'SKIP_UCL_TO_FINAL_SUMMARY' });
    }

    const validStarters = st.starters.filter((p): p is Player => p !== null);
    const chem = calculateChemistry(
      st.formation,
      validStarters,
      st.season!.defaultTactic,
      st.manager.traitId,
    );
    const ratings = calculateTeamRatings(
      st.formation,
      validStarters,
      chem.total,
      st.manager.traitId,
      chem.slotSynergies,
      st.season!.defaultTactic,
    );
    const hofEntry = buildDynastyHallOfFameEntryFromState({
      state: st,
      ratings,
      chemistry: chem,
    });
    expect(hofEntry).not.toBeNull();
    const finalAnchor = hofEntry!.dynastyPlayerLedger?.[anchorStarterId];
    expect(finalAnchor).toBeDefined();
    expect(finalAnchor!.bySeason[1]?.apps ?? 0).toBe(s1AppsBeforeOffseason);
    expect(finalAnchor!.bySeason[2]?.apps ?? 0).toBeGreaterThan(0);
    expect(finalAnchor!.bySeason[3]?.apps ?? 0).toBeGreaterThan(0);
    expect(finalAnchor!.apps).toBe(
      (finalAnchor!.bySeason[1]?.apps ?? 0) +
        (finalAnchor!.bySeason[2]?.apps ?? 0) +
        (finalAnchor!.bySeason[3]?.apps ?? 0),
    );
  }, 45_000);

  it('10) v12.11.2 weekly -> All-Time ranking merge helpers immediately surface new weekly Dynasty & Single-Season high scores in All-Time TOP 30', () => {
    const makeDynSnap = (seasonNumber: 1 | 2 | 3): DynastySeasonSnapshot => ({
      seasonNumber,
      leagueId: 'epl',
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
      trophies: ['프리미어리그 우승', 'FA컵 우승', 'UCL 우승'],
      teamAvgOvr: 88,
      chemistry: 96,
      seasonScore: {
        leagueConvertedScore: 2900,
        leagueRankBonus: 1490,
        cupBonus: 850,
        uclBonus: 2500,
        honorsBonus: 1600,
        underdogBonus: 0,
        totalScore: 11000,
        grade: 'S+',
      },
      awakenedCountThisSeason: 2,
      topScorerSummary: '에이스 26G',
      completedAt: '2026-11-10T05:00:00.000Z',
    });
    const makeDynRow = (
      runId: string,
      clubName: string,
      score: number,
      boardSource: 'weekly' | 'all_time',
    ): GlobalDynastyRankingEntry => ({
      id: `id-${runId}`,
      dynastyRunId: runId,
      ruleEra: GLOBAL_DYNASTY_RULE_ERA,
      rankingWeekStart: '2026-11-30',
      boardSource,
      rank: 1,
      dynastyScore: score,
      grade: 'S++',
      clubName,
      managerName: '감독',
      leagueId: 'epl',
      leagueKoreanName: '프리미어리그',
      totalTrophies: 9,
      leagueTitles: 3,
      cupTitles: 3,
      uclTitles: 3,
      trebleCount: 3,
      hasLeagueThreepeat: true,
      hasUclThreepeat: true,
      awakenedCount: 5,
      youthAwakenedCount: 2,
      formation: '4-3-3',
      defaultTactic: 'possession',
      managerTraitId: 'tiki_taka',
      managerRating: 95,
      teamAvgOvr: 88,
      chemistry: 97,
      clubProfile: {
        name: clubName,
        shortName: 'CLB',
        primaryColor: '#10b981',
        secondaryColor: '#0f172a',
        pattern: 'solid',
      },
      managerAvatar: DEFAULT_MANAGER_AVATAR,
      seasonSummaries: [makeDynSnap(1), makeDynSnap(2), makeDynSnap(3)],
      dynastyBestXi: [],
      scoreBreakdown: {
        season1Score: 11000,
        season2Score: 11000,
        season3Score: 11000,
        seasonsTotal: 33000,
        leagueStreakBonus: 1500,
        uclStreakBonus: 2000,
        trebleStreakBonus: 2500,
        trophiesBonus: 1200,
        developmentBonus: 800,
        bonusDetails: [],
        totalScore: score,
        grade: 'S++',
      },
      finalSquadSnapshot: {
        ruleEra: GLOBAL_DYNASTY_RULE_ERA,
        fullFiveLeaguePool: true,
        starters: [],
        bench: [],
      },
      achievedAt: '2026-12-03T05:00:00.000Z',
    });

    const existingAllTime26 = Array.from({ length: 26 }, (_, i) =>
      makeDynRow(`at-${i + 1}`, `FC 기존${i + 1}`, 41098 - i * 300, 'all_time'),
    );
    const weeklyRows = [
      makeDynRow('sonaji-42192', '손아지', 42192, 'weekly'),
      makeDynRow('at-1', 'FC 기존1', 41098, 'weekly'), // duplicate runId
      makeDynRow('daksuri-35939', 'FC 닭수리', 35939, 'weekly'),
    ];

    const mergedDynasty = mergeWeeklyIntoAllTimeDynastyEntries(
      existingAllTime26,
      weeklyRows,
    );
    expect(mergedDynasty.entries).toHaveLength(28);
    expect(mergedDynasty.entries[0].dynastyRunId).toBe('sonaji-42192');
    expect(mergedDynasty.entries[0].dynastyScore).toBe(42192);
    expect(mergedDynasty.entries[0].rank).toBe(1);
    expect(mergedDynasty.entries[0].boardSource).toBe('all_time');
    expect(
      mergedDynasty.entries.filter((e) => e.dynastyRunId === 'at-1'),
    ).toHaveLength(1);
    expect(
      mergedDynasty.entries.some((e) => e.dynastyRunId === 'daksuri-35939'),
    ).toBe(true);

    // Single-Season All-Time merge check
    const makeHofRow = (
      runId: string,
      score: number,
      boardSource: 'weekly' | 'all_time',
    ): GlobalHofRankingEntry => ({
      id: `hof-${runId}`,
      runId,
      ruleEra: GLOBAL_RANKING_RULE_ERA,
      rankingDate: '2026-12-03',
      rankingWeekStart: '2026-11-30',
      boardSource,
      rank: 1,
      seasonScore: score,
      grade: 'S+',
      clubName: `FC ${runId}`,
      managerName: '감독',
      leagueId: 'epl',
      leagueKoreanName: '프리미어리그',
      finalLeagueRank: 1,
      leaguePoints: 95,
      leagueTotalRounds: 38,
      leagueRecord: '30승 5무 3패',
      cupName: 'FA컵',
      cupResultLabel: '우승',
      cupWon: true,
      uclResultLabel: '우승',
      uclWon: true,
      isLeagueChampion: true,
      isTreble: true,
      trophies: ['프리미어리그 우승', 'FA컵 우승', 'UCL 우승'],
      formation: '4-3-3',
      defaultTactic: 'possession',
      managerTraitId: 'tiki_taka',
      managerRating: 94,
      teamAvgOvr: 87.5,
      chemistry: 96,
      avgSynergyOvrBonus: 2.5,
      managerSynergyCount: 8,
      topScorerSummary: '에이스 28G',
      clubProfile: {
        name: `FC ${runId}`,
        shortName: 'FCR',
        primaryColor: '#10b981',
        secondaryColor: '#0f172a',
        pattern: 'solid',
      },
      managerAvatar: DEFAULT_MANAGER_AVATAR,
      scoreBreakdown: {
        ruleEra: GLOBAL_RANKING_RULE_ERA,
        leagueConvertedScore: 3000,
        leagueRankBonus: 1490,
        cupBonus: 850,
        uclBonus: 2500,
        honorsBonus: 1600,
        underdogBonus: 0,
        totalScore: score,
        grade: 'S+',
      },
      squadSnapshot: {
        ruleEra: GLOBAL_RANKING_RULE_ERA,
        fullFiveLeaguePool: true,
        starters: [],
        bench: [],
      },
      achievedAt: '2026-12-03T05:00:00.000Z',
    });

    const mergedHof = mergeWeeklyIntoAllTimeHofEntries(
      [makeHofRow('old-top', 15000, 'all_time')],
      [
        makeHofRow('new-weekly-record', 16200, 'weekly'),
        makeHofRow('old-top', 15000, 'weekly'),
      ],
    );
    expect(mergedHof.entries).toHaveLength(2);
    expect(mergedHof.entries[0].runId).toBe('new-weekly-record');
    expect(mergedHof.entries[0].rank).toBe(1);
    expect(mergedHof.entries[0].boardSource).toBe('all_time');
  });

  it('11) v12.11.3 archived backfill recovers non-Best-XI player stats from seasonSnapshots and restores homegrown youth (74->90), catalog (84->87) initialOvr & between-season growth', () => {
    const makeSnap = (
      seasonNumber: 1 | 2 | 3,
      timberOvr: number,
      timberRating: number,
      bianchiOvr: number,
      fernandesOvr: number,
    ): DynastySeasonSnapshot => ({
      seasonNumber,
      leagueId: 'epl',
      leagueKoreanName: '프리미어리그',
      finalLeagueRank: 1,
      leaguePoints: 95,
      leagueTotalRounds: 38,
      leagueRecord: '30승 5무 3패',
      cupName: 'FA컵',
      cupResultLabel: '우승',
      cupWon: true,
      uclResultLabel: '우승',
      uclWon: true,
      isLeagueChampion: true,
      isTreble: true,
      trophies: ['프리미어리그 우승', 'FA컵 우승', 'UCL 우승'],
      teamAvgOvr: 88,
      chemistry: 96,
      formation: '4-3-3',
      seasonScore: {
        leagueConvertedScore: 3000,
        leagueRankBonus: 1490,
        cupBonus: 850,
        uclBonus: 2500,
        honorsBonus: 1600,
        underdogBonus: 0,
        totalScore: 12000,
        grade: 'S+',
      },
      awakenedCountThisSeason: 1,
      topScorerSummary: '시모네 비안키 34G',
      completedAt: '2026-11-10T05:00:00.000Z',
      allCompRecord: {
        played: 54,
        won: 46,
        drawn: 5,
        lost: 3,
        goalsFor: 130,
        goalsAgainst: 32,
      },
      startersSnapshot: [
        {
          id: 'act-114', // 위리엔 팀버 — NOT in dynastyBestXi!
          name: '위리엔 팀버',
          ovr: timberOvr,
          position: 'DF',
          mainPositions: ['RB', 'LB', 'LWB', 'RWB'],
          isLegend: false,
          goals: 2,
          assists: 5,
          avgRating: timberRating,
        },
        {
          id: 'act-0035', // 마테우스 페르난데스 (catalog OVR = 84)
          name: '마테우스 페르난데스',
          ovr: fernandesOvr,
          position: 'MF',
          mainPositions: ['CM', 'CDM'],
          isLegend: false,
          goals: 12,
          assists: 16,
          avgRating: 7.67,
        },
        {
          id: 'youth-bianchi',
          name: '시모네 비안키',
          ovr: bianchiOvr,
          position: 'FW',
          mainPositions: ['LW', 'ST'],
          isLegend: false,
          isGenerated: true,
          isYouthAcademy: true,
          academyInitialOvr: 74,
          goals: 34,
          assists: 14,
          avgRating: 7.98,
        },
      ],
    });

    const snapshots = [
      makeSnap(1, 86, 7.42, 85, 87),
      makeSnap(2, 88, 7.51, 88, 87),
      makeSnap(3, 89, 7.6, 90, 87),
    ];

    // Archived Dynasty where `dynastyBestXi` only has Bianchi & Fernandes, NOT Timber!
    const archivedLedger = backfillDynastyPlayerLedger({
      seasonSnapshots: snapshots,
      dynastyBestXi: [
        {
          slotIndex: 8,
          slotLabel: 'LW',
          stats: {
            playerId: 'youth-bianchi',
            playerName: '시모네 비안키',
            position: 'FW',
            mainPositions: ['LW', 'ST'],
            latestOvr: 90,
            isLegend: false,
            isYouthAcademy: true,
            seasonsPlayed: 3,
            appearances: 164,
            starts: 164,
            goals: 103,
            assists: 43,
            cleanSheets: 0,
            momCount: 30,
            ratingSum: 1308.72,
            avgRating: 7.98,
          },
        },
        {
          slotIndex: 6,
          slotLabel: 'CM',
          stats: {
            playerId: 'act-0035',
            playerName: '마테우스 페르난데스',
            position: 'MF',
            mainPositions: ['CM', 'CDM'],
            latestOvr: 87,
            isLegend: false,
            seasonsPlayed: 3,
            appearances: 164,
            starts: 164,
            goals: 38,
            assists: 47,
            cleanSheets: 0,
            momCount: 15,
            ratingSum: 1257.88,
            avgRating: 7.67,
          },
        },
      ],
      currentSeasonNumber: 3,
      completed: true,
    });

    // Timber (non-Best-XI!) MUST NEVER show 0 (0) — goals/assists/avgRating/apps recovered from snapshots!
    const timber = archivedLedger['act-114'];
    expect(timber).toBeDefined();
    expect(timber.apps).toBeGreaterThan(100);
    expect(timber.goals).toBe(6);
    expect(timber.assists).toBe(15);
    expect(timber.avgRating).toBeGreaterThan(7.4);

    // Homegrown youth Simone Bianchi preserves true 74 -> 90 (+16), NOT 85 -> 90 (+5)!
    const bianchi = archivedLedger['youth-bianchi'];
    expect(bianchi.initialOvr).toBe(74);
    expect(bianchi.finalOvr).toBe(90);
    expect(bianchi.ovrGrowth).toBe(16);

    // Real catalog player Matheus Fernandes preserves S1 catalog OVR 84 -> 87 (+3), NOT 87 -> 87!
    const fernandes = archivedLedger['act-0035'];
    expect(fernandes.initialOvr).toBe(84);
    expect(fernandes.finalOvr).toBe(87);
    expect(fernandes.ovrGrowth).toBe(3);

    // Between-season offseason OVR growth helper captures evolved OVR immediately
    const preEvo = createInitialDynastyPlayerLedger(
      [makePlayer({ id: 'p-off', name: '성장주', ovr: 82, age: 21 })],
      1,
    );
    const postEvo = applyOffseasonEvolutionOvrToLedger(preEvo, [
      makePlayer({ id: 'p-off', name: '성장주', ovr: 86, age: 22 }),
    ]);
    expect(postEvo['p-off'].initialOvr).toBe(82);
    expect(postEvo['p-off'].finalOvr).toBe(86);
    expect(postEvo['p-off'].peakOvr).toBe(86);
    expect(postEvo['p-off'].ovrGrowth).toBe(4);
    expect(postEvo['p-off'].ageAtEnd).toBe(22);
  });

  it('12) v12.11.3 Best XI favors most-used/peak formation and places Total Football / multi-position stars in their actual played slots (Hakimi at RW)', () => {
    const records: DynastyPlayerCareerRecord[] = [
      makeRecord({
        playerId: 'gk-1',
        name: '다비드 라야',
        position: 'GK',
        primaryPosition: 'GK',
        mainPositions: ['GK'],
        apps: 160,
        starts: 160,
        cleanSheets: 88,
        avgRating: 7.48,
        positionApps: { GK: 160 },
      }),
      makeRecord({
        playerId: 'lb-carlos',
        name: '호베르투 카를루스 (90s)',
        position: 'DF',
        primaryPosition: 'LB',
        mainPositions: ['LB', 'LWB'],
        apps: 164,
        starts: 164,
        goals: 31,
        assists: 24,
        cleanSheets: 91,
        avgRating: 7.78,
        positionApps: { LB: 164 },
      }),
      makeRecord({
        playerId: 'cb-1',
        name: '살리바',
        position: 'DF',
        primaryPosition: 'CB',
        mainPositions: ['CB'],
        apps: 160,
        starts: 160,
        cleanSheets: 90,
        avgRating: 7.55,
        positionApps: { CB: 160 },
      }),
      makeRecord({
        playerId: 'cb-2',
        name: '바스토니',
        position: 'DF',
        primaryPosition: 'CB',
        mainPositions: ['CB'],
        apps: 158,
        starts: 158,
        cleanSheets: 89,
        avgRating: 7.52,
        positionApps: { CB: 158 },
      }),
      makeRecord({
        playerId: 'rb-timber',
        name: '위리엔 팀버',
        position: 'DF',
        primaryPosition: 'RB',
        mainPositions: ['RB', 'LB', 'LWB', 'RWB'],
        secondaryPositions: ['CB'],
        apps: 156,
        starts: 156,
        goals: 8,
        assists: 19,
        cleanSheets: 86,
        avgRating: 7.62,
        positionApps: { RB: 156 },
      }),
      makeRecord({
        playerId: 'mf-matthaus',
        name: '로타어 마테우스 (80s)',
        position: 'MF',
        primaryPosition: 'CDM',
        mainPositions: ['CDM', 'CM'],
        apps: 164,
        starts: 164,
        goals: 33,
        assists: 30,
        avgRating: 7.59,
        positionApps: { CDM: 164 },
      }),
      makeRecord({
        playerId: 'mf-fernandes',
        name: '마테우스 페르난데스',
        position: 'MF',
        primaryPosition: 'CM',
        mainPositions: ['CM', 'CDM'],
        secondaryPositions: ['CAM', 'LW'],
        apps: 164,
        starts: 164,
        goals: 38,
        assists: 47,
        avgRating: 7.67,
        positionApps: { CM: 164 },
      }),
      makeRecord({
        playerId: 'mf-gross',
        name: '파스칼 그로스',
        position: 'MF',
        primaryPosition: 'CM',
        mainPositions: ['CM', 'CDM'],
        secondaryPositions: ['CAM', 'RB'],
        apps: 144,
        starts: 144,
        goals: 42,
        assists: 31,
        avgRating: 7.7,
        positionApps: { CM: 144 },
      }),
      makeRecord({
        playerId: 'fw-bianchi',
        name: '시모네 비안키',
        position: 'FW',
        primaryPosition: 'LW',
        mainPositions: ['LW'],
        secondaryPositions: ['ST'],
        isHomegrownYouth: true,
        initialOvr: 74,
        peakOvr: 90,
        finalOvr: 90,
        apps: 164,
        starts: 164,
        goals: 103,
        assists: 43,
        avgRating: 7.98,
        positionApps: { LW: 164 },
      }),
      makeRecord({
        playerId: 'fw-st',
        name: '에이스 스트라이커',
        position: 'FW',
        primaryPosition: 'ST',
        mainPositions: ['ST'],
        apps: 155,
        starts: 155,
        goals: 95,
        assists: 25,
        avgRating: 7.92,
        positionApps: { ST: 155 },
      }),
      // Hakimi (DF, RWB/RB, secondary RM) deployed at RW under Total Football!
      makeRecord({
        playerId: 'act-012',
        name: '아슈라프 하키미',
        position: 'DF',
        primaryPosition: 'RWB',
        mainPositions: ['RWB', 'RB'],
        secondaryPositions: ['RM'],
        apps: 162,
        starts: 162,
        goals: 27,
        assists: 38,
        cleanSheets: 91,
        avgRating: 7.79,
        positionApps: { RW: 132, RWB: 30 },
      }),
      // Lower-impact natural RW bench player who MUST NOT displace Hakimi!
      makeRecord({
        playerId: 'fw-bench-rw',
        name: '백업 우윙',
        position: 'FW',
        primaryPosition: 'RW',
        mainPositions: ['RW'],
        apps: 28,
        starts: 6,
        goals: 4,
        assists: 3,
        avgRating: 6.95,
      }),
    ];

    const ledger = Object.fromEntries(records.map((r) => [r.playerId, r]));
    const report = evaluateDynastyHallOfFame(ledger, {
      preferredFormation: '4-3-3',
      formationUsage: { '4-3-3': 142, '4-2-3-1': 22 },
      managerTraitId: 'total_football',
    });

    expect(report.bestXI.formationId).toBe('4-3-3');
    expect(report.bestXI.slots).toHaveLength(11);
    const rwSlot = report.bestXI.slots.find((s) => s.slotLabel === 'RW');
    const rbSlot = report.bestXI.slots.find((s) => s.slotLabel === 'RB');
    expect(rwSlot?.record.playerId).toBe('act-012');
    expect(rwSlot?.fitLevel).toBe('main');
    expect(rbSlot?.record.playerId).toBe('rb-timber');

    // Also verify `enrichDynastyLedgerForDisplay` infers Hakimi's RW slot from seasonSnapshots when `positionApps` was absent
    const withoutPosApps: Record<string, DynastyPlayerCareerRecord> = {
      'act-012': { ...ledger['act-012'], positionApps: undefined },
    };
    const enriched = enrichDynastyLedgerForDisplay({
      ledger: withoutPosApps,
      seasonSnapshots: [
        {
          seasonNumber: 1,
          leagueId: 'epl',
          leagueKoreanName: '프리미어리그',
          finalLeagueRank: 1,
          leaguePoints: 95,
          leagueTotalRounds: 38,
          leagueRecord: '30승 5무 3패',
          cupName: 'FA컵',
          cupResultLabel: '우승',
          cupWon: true,
          uclResultLabel: '우승',
          uclWon: true,
          isLeagueChampion: true,
          isTreble: true,
          trophies: [],
          teamAvgOvr: 88,
          chemistry: 96,
          formation: '4-3-3',
          seasonScore: {
            leagueConvertedScore: 3000,
            leagueRankBonus: 1490,
            cupBonus: 850,
            uclBonus: 2500,
            honorsBonus: 1600,
            underdogBonus: 0,
            totalScore: 12000,
            grade: 'S+',
          },
          awakenedCountThisSeason: 0,
          topScorerSummary: '-',
          completedAt: '2026-11-10T05:00:00.000Z',
          // 4-3-3 slot index 10 is RW
          startersSnapshot: Array.from({ length: 11 }, (_, idx) => ({
            id: idx === 10 ? 'act-012' : `dummy-${idx}`,
            name: idx === 10 ? '아슈라프 하키미' : `Dummy ${idx}`,
            ovr: 89,
            position: idx === 0 ? 'GK' : 'DF',
            mainPositions: [idx === 0 ? 'GK' : 'RWB'],
            isLegend: false,
          })),
        },
      ],
    });
    expect(enriched['act-012'].positionApps?.RW).toBeGreaterThan(20);
  });

  it('13) v12.11.3 hotfix: already-completed v12.11.0/1 archives with S1 wiped to 0 in ledger (e.g. Lamine Yamal 0/57/58) heal S1 stats, OVR, ageAtStart, and S1-departed players directly from seasonSnapshots', () => {
    const corruptedYamal: DynastyPlayerCareerRecord = {
      playerId: 'yamal-s1-wiped',
      name: '라민 야말',
      position: 'FW',
      primaryPosition: 'RW',
      positions: ['RW'],
      mainPositions: ['RW'],
      nationality: '스페인',
      nationalityCode: 'ES',
      isHomegrownYouth: false,
      ageAtStart: 20,
      ageAtEnd: 21,
      seasonsPresent: [1, 2, 3],
      joinedSeason: 1,
      leftBeforeEnd: false,
      statusAtEnd: 'active',
      initialOvr: 92,
      peakOvr: 95,
      finalOvr: 95,
      ovrGrowth: 3,
      apps: 115,
      starts: 115,
      goals: 66,
      assists: 67,
      cleanSheets: 0,
      ratingSum: 931.52,
      ratedApps: 115,
      avgRating: 8.1,
      motm: 19,
      bySeason: {
        1: {
          season: 1,
          apps: 0,
          starts: 0,
          goals: 0,
          assists: 0,
          cleanSheets: 0,
          ratingSum: 0,
          ratedApps: 0,
          avgRating: 0,
          motm: 0,
          ovrStart: 95,
          ovrEnd: 95,
        },
        2: {
          season: 2,
          apps: 57,
          starts: 57,
          goals: 31,
          assists: 33,
          cleanSheets: 0,
          ratingSum: 460.56,
          ratedApps: 57,
          avgRating: 8.08,
          motm: 9,
          ovrStart: 95,
          ovrEnd: 95,
        },
        3: {
          season: 3,
          apps: 58,
          starts: 58,
          goals: 35,
          assists: 34,
          cleanSheets: 0,
          ratingSum: 470.96,
          ratedApps: 58,
          avgRating: 8.12,
          motm: 10,
          ovrStart: 95,
          ovrEnd: 95,
        },
      },
      seasonBreakdown: [],
    };

    const backupGk: DynastyPlayerCareerRecord = {
      playerId: 'backup-gk-0min',
      name: '써드 골키퍼',
      position: 'GK',
      primaryPosition: 'GK',
      positions: ['GK'],
      mainPositions: ['GK'],
      nationality: '잉글랜드',
      nationalityCode: 'GB-ENG',
      isHomegrownYouth: false,
      ageAtStart: 24,
      ageAtEnd: 26,
      seasonsPresent: [1, 2, 3],
      joinedSeason: 1,
      leftBeforeEnd: false,
      statusAtEnd: 'active',
      initialOvr: 78,
      peakOvr: 78,
      finalOvr: 78,
      ovrGrowth: 0,
      apps: 0,
      starts: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      ratingSum: 0,
      ratedApps: 0,
      avgRating: 0,
      motm: 0,
      bySeason: {
        1: {
          season: 1,
          apps: 0,
          starts: 0,
          goals: 0,
          assists: 0,
          cleanSheets: 0,
          ratingSum: 0,
          ratedApps: 0,
          avgRating: 0,
          motm: 0,
          ovrStart: 78,
          ovrEnd: 78,
        },
      },
      seasonBreakdown: [],
    };

    const makeSnap = (
      seasonNumber: 1 | 2 | 3,
      yamalStats: { goals: number; assists: number; avgRating: number; ovr: number; age: number },
      includeSoldS1: boolean,
    ): DynastySeasonSnapshot => ({
      seasonNumber,
      leagueId: 'epl',
      leagueKoreanName: '프리미어리그',
      finalLeagueRank: 1,
      leaguePoints: 96,
      leagueTotalRounds: 38,
      leagueRecord: '30승 6무 2패',
      allCompRecord: { played: 58, won: 49, drawn: 6, lost: 3, goalsFor: 138, goalsAgainst: 32 },
      cupName: 'FA컵',
      cupResultLabel: '우승',
      cupWon: true,
      uclResultLabel: '우승',
      uclWon: true,
      isLeagueChampion: true,
      isTreble: true,
      trophies: ['프리미어리그 우승', 'FA컵 우승', 'UEFA 챔피언스리그 우승'],
      teamAvgOvr: 90,
      chemistry: 98,
      formation: '4-3-3',
      seasonScore: {
        leagueConvertedScore: 3100,
        leagueRankBonus: 1490,
        cupBonus: 850,
        uclBonus: 2500,
        honorsBonus: 1600,
        underdogBonus: 0,
        totalScore: 12000,
        grade: 'S+',
      },
      awakenedCountThisSeason: 0,
      topScorerSummary: '라민 야말',
      completedAt: `2026-11-0${seasonNumber}T05:00:00.000Z`,
      startersSnapshot: [
        {
          id: 'yamal-s1-wiped',
          name: '라민 야말',
          ovr: yamalStats.ovr,
          age: yamalStats.age,
          position: 'FW',
          mainPositions: ['RW'],
          isLegend: false,
          goals: yamalStats.goals,
          assists: yamalStats.assists,
          avgRating: yamalStats.avgRating,
        },
        ...(includeSoldS1
          ? [
              {
                id: 'sold-s1-cm',
                name: '시즌1 이탈 미드필더',
                ovr: 86,
                age: 25,
                position: 'MF' as const,
                mainPositions: ['CM' as const],
                isLegend: false,
                goals: 9,
                assists: 14,
                avgRating: 7.55,
              },
            ]
          : []),
      ],
      benchSnapshot: [
        {
          id: 'backup-gk-0min',
          name: '써드 골키퍼',
          ovr: 78,
          age: 23 + seasonNumber,
          position: 'GK',
          mainPositions: ['GK'],
          isLegend: false,
          goals: 0,
          assists: 0,
          avgRating: 0,
        },
      ],
    });

    const healed = enrichDynastyLedgerForDisplay({
      ledger: {
        'yamal-s1-wiped': corruptedYamal,
        'backup-gk-0min': backupGk,
      },
      seasonSnapshots: [
        makeSnap(1, { goals: 29, assists: 24, avgRating: 8.05, ovr: 93, age: 19 }, true),
        makeSnap(2, { goals: 31, assists: 33, avgRating: 8.08, ovr: 95, age: 20 }, false),
        makeSnap(3, { goals: 35, assists: 34, avgRating: 8.12, ovr: 95, age: 21 }, false),
      ],
    });

    // 1) Lamine Yamal's wiped Season 1 stats, OVR, and ageAtStart are restored!
    const yamal = healed['yamal-s1-wiped'];
    expect(yamal.bySeason[1]?.goals).toBe(29);
    expect(yamal.bySeason[1]?.assists).toBe(24);
    expect(yamal.bySeason[1]?.avgRating).toBe(8.05);
    expect(yamal.bySeason[1]?.ovrEnd).toBe(93);
    expect(yamal.bySeason[1]?.apps).toBeGreaterThanOrEqual(55);
    expect(yamal.bySeason[1]?.starts).toBe(yamal.bySeason[1]?.apps);
    expect(yamal.ageAtStart).toBe(19);
    expect(yamal.ageAtEnd).toBe(21);
    expect(yamal.goals).toBe(29 + 31 + 35);
    expect(yamal.assists).toBe(24 + 33 + 34);
    expect(yamal.apps).toBeGreaterThanOrEqual(170);

    // 2) Truly 0-minute backup GK stays at 0 apps (no fabricated stats)
    expect(healed['backup-gk-0min'].apps).toBe(0);
    expect(healed['backup-gk-0min'].bySeason[1]?.apps).toBe(0);

    // 3) Departed S1 player omitted by the old reload bug is recovered from S1 snapshot
    expect(healed['sold-s1-cm']).toBeDefined();
    expect(healed['sold-s1-cm'].goals).toBe(9);
    expect(healed['sold-s1-cm'].assists).toBe(14);
    expect(healed['sold-s1-cm'].apps).toBeGreaterThan(20);
    expect(healed['sold-s1-cm'].leftBeforeEnd).toBe(true);
  });

  it('14) v12.11.4 Best XI: 2-year bench sub DF (Grimaldo 42 starts / 60 team CS) never displaces a 2-year starting MF (De Jong) or shoves primary LW star (Nusa) into CDM under Total Football', () => {
    // Reproduce exact user screenshot (`4-2-3-1` Total Football):
    // - Antonio Nusa: 161G (161 starts), 114G 57A, ★8.01, LW
    // - Alejandro Grimaldo: 145G (42 starts: S1 41/41 0CS, S2 55/0 30CS, S3 49/1 30CS), 8G 21A, 60CS, ★7.07, LWB/LB/LM
    // - Frenkie de Jong: 2 seasons (S2-S3), 110G (108 starts), 12G 24A, 45CS, ★7.55, CDM/CM
    // - Josko Gvardiol: 2 seasons, 115G (115 starts), 66CS, ★7.76, LB/CB
    const grimaldo: DynastyPlayerCareerRecord = recomputeCareerRecordTotals({
      ...makeRecord({
        playerId: 'df-grimaldo',
        name: '알레한드로 그리말도',
        position: 'DF',
        primaryPosition: 'LWB',
        mainPositions: ['LWB', 'LB'],
        secondaryPositions: ['LM'],
        seasonsPresent: [1, 2, 3],
        joinedSeason: 1,
        initialOvr: 85,
        peakOvr: 85,
        finalOvr: 84,
        positionApps: { LB: 41 },
      }),
      bySeason: {
        1: {
          season: 1,
          apps: 41,
          starts: 41,
          goals: 6,
          assists: 12,
          cleanSheets: 0,
          ratingSum: 303.81,
          ratedApps: 41,
          avgRating: 7.41,
          motm: 0,
          ovrStart: 85,
          ovrEnd: 85,
        },
        2: {
          season: 2,
          apps: 55,
          starts: 0,
          goals: 0,
          assists: 8,
          cleanSheets: 30,
          ratingSum: 381.7,
          ratedApps: 55,
          avgRating: 6.94,
          motm: 0,
          ovrStart: 85,
          ovrEnd: 85,
        },
        3: {
          season: 3,
          apps: 49,
          starts: 1,
          goals: 2,
          assists: 1,
          cleanSheets: 30,
          ratingSum: 340.06,
          ratedApps: 49,
          avgRating: 6.94,
          motm: 0,
          ovrStart: 85,
          ovrEnd: 84,
        },
      },
    });

    const deJong = makeRecord({
      playerId: 'mf-dejong',
      name: '프렝키 더용',
      position: 'MF',
      primaryPosition: 'CDM',
      mainPositions: ['CDM', 'CM'],
      seasonsPresent: [2, 3],
      joinedSeason: 2,
      apps: 110,
      starts: 108,
      goals: 12,
      assists: 24,
      cleanSheets: 45,
      avgRating: 7.55,
      motm: 6,
      positionApps: { CDM: 108 },
    });

    const nusa = makeRecord({
      playerId: 'fw-nusa',
      name: '안토니오 누사',
      position: 'FW',
      primaryPosition: 'LW',
      mainPositions: ['LW'],
      secondaryPositions: ['LM', 'RW'],
      seasonsPresent: [1, 2, 3],
      joinedSeason: 1,
      apps: 161,
      starts: 161,
      goals: 114,
      assists: 57,
      avgRating: 8.01,
      motm: 22,
      positionApps: { LW: 161 },
    });

    const records: DynastyPlayerCareerRecord[] = [
      makeRecord({
        playerId: 'gk-alisson',
        name: '알리송 베케르',
        position: 'GK',
        primaryPosition: 'GK',
        mainPositions: ['GK'],
        seasonsPresent: [2, 3],
        joinedSeason: 2,
        apps: 103,
        starts: 103,
        cleanSheets: 32,
        avgRating: 7.33,
        positionApps: { GK: 103 },
      }),
      makeRecord({
        playerId: 'df-gvardiol',
        name: '그바르디올',
        position: 'DF',
        primaryPosition: 'LB',
        mainPositions: ['LB', 'CB'],
        seasonsPresent: [2, 3],
        joinedSeason: 2,
        apps: 115,
        starts: 115,
        cleanSheets: 66,
        avgRating: 7.76,
        positionApps: { LB: 115 },
      }),
      makeRecord({
        playerId: 'df-karlsen',
        name: '헨리크 카를센',
        position: 'DF',
        primaryPosition: 'CB',
        mainPositions: ['CB'],
        apps: 161,
        starts: 161,
        cleanSheets: 66,
        avgRating: 7.54,
        positionApps: { CB: 161 },
      }),
      makeRecord({
        playerId: 'df-cubarsi',
        name: '파우 쿠바르시',
        position: 'DF',
        primaryPosition: 'CB',
        mainPositions: ['CB'],
        apps: 161,
        starts: 161,
        cleanSheets: 66,
        avgRating: 7.68,
        positionApps: { CB: 161 },
      }),
      makeRecord({
        playerId: 'df-timber',
        name: '위리엔 팀버',
        position: 'DF',
        primaryPosition: 'RB',
        mainPositions: ['RB', 'CB'],
        apps: 148,
        starts: 145,
        cleanSheets: 62,
        avgRating: 7.63,
        positionApps: { RB: 145 },
      }),
      makeRecord({
        playerId: 'mf-hendricks',
        name: '루벤 헨드릭스',
        position: 'MF',
        primaryPosition: 'CDM',
        mainPositions: ['CDM', 'CM'],
        apps: 161,
        starts: 158,
        goals: 12,
        assists: 29,
        cleanSheets: 60,
        avgRating: 7.39,
        positionApps: { CDM: 158 },
      }),
      makeRecord({
        playerId: 'mf-sarr',
        name: '사르',
        position: 'MF',
        primaryPosition: 'CAM',
        mainPositions: ['CAM', 'CM'],
        apps: 155,
        starts: 150,
        goals: 39,
        assists: 59,
        avgRating: 7.65,
        positionApps: { CAM: 150 },
      }),
      makeRecord({
        playerId: 'fw-yamal',
        name: '라민 야말',
        position: 'FW',
        primaryPosition: 'RW',
        mainPositions: ['RW'],
        apps: 161,
        starts: 161,
        goals: 96,
        assists: 89,
        avgRating: 8.05,
        positionApps: { RW: 161 },
      }),
      makeRecord({
        playerId: 'fw-haaland',
        name: '엘링 홀란',
        position: 'FW',
        primaryPosition: 'ST',
        mainPositions: ['ST'],
        seasonsPresent: [2, 3],
        joinedSeason: 2,
        apps: 115,
        starts: 115,
        goals: 101,
        assists: 7,
        avgRating: 8.11,
        positionApps: { ST: 115 },
      }),
      grimaldo,
      deJong,
      nusa,
    ];

    // Verify 2-year starting De Jong scores strictly higher than 2-year bench sub Grimaldo!
    const deJongScore = computeDynastyPerformanceScore(deJong);
    const grimaldoScore = computeDynastyPerformanceScore(grimaldo);
    expect(deJongScore.finalScore).toBeGreaterThan(grimaldoScore.finalScore + 40);

    const ledger = Object.fromEntries(records.map((r) => [r.playerId, r]));
    const report = evaluateDynastyHallOfFame(ledger, {
      preferredFormation: '4-2-3-1',
      formationUsage: { '4-2-3-1': 160 },
      managerTraitId: 'total_football',
    });

    expect(report.bestXI.formationId).toBe('4-2-3-1');
    const lwSlot = report.bestXI.slots.find((s) => s.slotLabel === 'LW');
    const cdmIds = report.bestXI.slots
      .filter((s) => s.slotLabel === 'CDM')
      .map((s) => s.record.playerId);
    const xiIds = report.bestXI.slots.map((s) => s.record.playerId);

    // Nusa MUST be at LW (never CDM!), De Jong MUST be at CDM, and bench Grimaldo is OUT!
    expect(lwSlot?.record.playerId).toBe('fw-nusa');
    expect(cdmIds).toContain('mf-dejong');
    expect(cdmIds).not.toContain('fw-nusa');
    expect(xiIds).not.toContain('df-grimaldo');
  });

  it('15) v12.11.4 Big-match clutch impact bonus rewards UCL comeback braces (strictly capped so cameos cannot sweep starters)', () => {
    const fakeSeason = {
      ucl: {
        ties: {
          playoff: [],
          r16: [],
          qf: [],
          sf: [
            {
              id: 'ucl-sf-1',
              stage: 'sf' as const,
              tieIndex: 0,
              teamAId: USER_CLUB_ID,
              teamBId: 'opp-rm',
              aggTeamA: 3,
              aggTeamB: 2,
              winnerId: USER_CLUB_ID,
              leg2: {
                fixtureId: 'ucl-sf-leg2',
                round: 2,
                competition: 'ucl' as const,
                homeTeamId: USER_CLUB_ID,
                awayTeamId: 'opp-rm',
                homeGoals: 3,
                awayGoals: 2,
                halftimeHomeGoals: 0,
                halftimeAwayGoals: 2,
                homeXg: 2.6,
                awayXg: 1.5,
                homePossession: 55,
                homeShots: 16,
                awayShots: 10,
                homeShotsOnTarget: 8,
                awayShotsOnTarget: 4,
                homeTactic: 'possession' as const,
                awayTactic: 'counter' as const,
                homeFormation: '4-3-3' as const,
                awayFormation: '4-3-3' as const,
                homeTacticBonus: 0,
                awayTacticBonus: 0,
                events: [
                  {
                    minute: 84,
                    half: 2 as const,
                    type: 'goal' as const,
                    teamId: USER_CLUB_ID,
                    scorerId: 'clutch-star',
                    description: '84분 역전 결승골',
                  },
                ],
                playerRatings: [
                  {
                    playerId: 'clutch-star',
                    playerName: '빅매치 에이스',
                    teamId: USER_CLUB_ID,
                    position: 'FW' as const,
                    subPosition: 'ST' as const,
                    rating: 9.1,
                    goals: 2,
                    assists: 0,
                    xg: 1.4,
                    minutesPlayed: 90,
                  },
                ],
                momPlayerId: 'clutch-star',
                momPlayerName: '빅매치 에이스',
                momRating: 9.1,
              },
            },
          ],
          final: [],
        },
      },
      cup: null,
    } as unknown as GameState['season'];

    const impacts = extractSeasonClutchImpactsFromSeason(fakeSeason, 2);
    expect(impacts['clutch-star']).toBeDefined();
    expect(impacts['clutch-star'].points).toBeGreaterThan(15);
    expect(impacts['clutch-star'].highlights[0]).toContain('S2 UCL 4강');
    expect(impacts['clutch-star'].highlights[0]).toContain('역전 멀티골');

    // Close race: 2-season starter WITH UCL comeback brace edges out identical-base player without clutch heroics
    const clutchTwoSeasonStar = makeRecord({
      playerId: 'clutch-star',
      name: '빅매치 에이스',
      position: 'FW',
      primaryPosition: 'ST',
      seasonsPresent: [2, 3],
      joinedSeason: 2,
      apps: 96,
      starts: 92,
      goals: 52,
      assists: 18,
      avgRating: 7.62,
      motm: 10,
      clutchPoints: impacts['clutch-star'].points,
      clutchHighlights: impacts['clutch-star'].highlights,
    });
    const steadyWithoutClutch = makeRecord({
      playerId: 'steady-no-clutch',
      name: '꾸준한 스트라이커',
      position: 'FW',
      primaryPosition: 'ST',
      seasonsPresent: [2, 3],
      joinedSeason: 2,
      apps: 96,
      starts: 92,
      goals: 52,
      assists: 18,
      avgRating: 7.62,
      motm: 10,
    });
    const clutchScore = computeDynastyPerformanceScore(clutchTwoSeasonStar);
    const steadyScore = computeDynastyPerformanceScore(steadyWithoutClutch);
    expect(clutchScore.clutchBonus).toBeGreaterThan(0);
    expect(clutchScore.clutchBonus).toBeLessThanOrEqual(18);
    expect(clutchScore.clutchBonus).toBeLessThanOrEqual(
      Number((clutchScore.rawBaseScore * 0.09 + 0.01).toFixed(2)),
    );
    expect(clutchScore.finalScore).toBeGreaterThan(steadyScore.finalScore);

    // Anti-cheese guard: 15-game cameo with huge clutchPoints gets 0 bonus and cannot beat full-time star
    const luckyCameo = makeRecord({
      playerId: 'lucky-cameo',
      name: '반짝 조커',
      position: 'FW',
      primaryPosition: 'ST',
      seasonsPresent: [3],
      joinedSeason: 3,
      apps: 15,
      starts: 4,
      goals: 6,
      assists: 1,
      avgRating: 7.5,
      motm: 2,
      clutchPoints: 40,
      clutchHighlights: ['S3 UCL 결승 역전 멀티골·MOM'],
    });
    const cameoScore = computeDynastyPerformanceScore(luckyCameo);
    expect(cameoScore.clutchBonus).toBe(0);
    expect(cameoScore.finalScore).toBeLessThan(steadyScore.finalScore * 0.5);
  });

  it('16) v12.11.5 TOP 3 podium renders pixel-art individual honor badges (Ballon dOr / Golden Boot 3-peat / UCL Final clutch) and diverse hype epitaphs', () => {
    const hgBallon = makeRecord({
      playerId: 'hg-ballon',
      name: '시모네 비안키',
      position: 'FW',
      primaryPosition: 'LW',
      mainPositions: ['LW'],
      isHomegrownYouth: true,
      initialOvr: 74,
      peakOvr: 92,
      finalOvr: 92,
      apps: 162,
      starts: 160,
      goals: 108,
      assists: 56,
      avgRating: 8.08,
      motm: 24,
    });
    const bootThreepeat = makeRecord({
      playerId: 'st-monster',
      name: '엘링 홀란',
      position: 'FW',
      primaryPosition: 'ST',
      mainPositions: ['ST'],
      apps: 158,
      starts: 156,
      goals: 124,
      assists: 18,
      avgRating: 8.02,
      motm: 22,
    });
    const clutchFinalHero = makeRecord({
      playerId: 'rw-clutch',
      name: '라민 야말',
      position: 'FW',
      primaryPosition: 'RW',
      mainPositions: ['RW'],
      apps: 154,
      starts: 150,
      goals: 62,
      assists: 78,
      avgRating: 7.95,
      motm: 18,
      clutchPoints: 26,
      clutchHighlights: ['S3 UCL 결승 역전 멀티골·MOM'],
    });

    const trophyCabinet: TrophyCabinetItem[] = [
      {
        id: 't-bd-3',
        seasonNumber: 3,
        category: 'individual',
        variant: 'ballon_dor',
        title: '발롱도르 수상',
        recipientName: '시모네 비안키',
        recordSummary: '40골 20도움',
        competitionLabel: '발롱도르',
      },
      {
        id: 't-gb-1',
        seasonNumber: 1,
        category: 'individual',
        variant: 'golden_boot',
        title: '득점왕',
        recipientName: '엘링 홀란',
        recordSummary: '42골',
        competitionLabel: '득점왕',
      },
      {
        id: 't-gb-2',
        seasonNumber: 2,
        category: 'individual',
        variant: 'golden_boot',
        title: '득점왕',
        recipientName: '엘링 홀란',
        recordSummary: '41골',
        competitionLabel: '득점왕',
      },
      {
        id: 't-gb-3',
        seasonNumber: 3,
        category: 'individual',
        variant: 'golden_boot',
        title: '득점왕',
        recipientName: '엘링 홀란',
        recordSummary: '41골',
        competitionLabel: '득점왕',
      },
      {
        id: 't-pm-2',
        seasonNumber: 2,
        category: 'individual',
        variant: 'playmaker',
        title: '도움왕',
        recipientName: '라민 야말',
        recordSummary: '28도움',
        competitionLabel: '도움왕',
      },
    ];

    const report = evaluateDynastyHallOfFame(
      {
        [hgBallon.playerId]: hgBallon,
        [bootThreepeat.playerId]: bootThreepeat,
        [clutchFinalHero.playerId]: clutchFinalHero,
      },
      { trophyCabinet },
    );

    expect(report.top3Players).toHaveLength(3);
    const byId = new Map(report.top3Players.map((p) => [p.record.playerId, p]));

    const bianchi = byId.get('hg-ballon')!;
    const haaland = byId.get('st-monster')!;
    const yamal = byId.get('rw-clutch')!;

    // 1) Pixel honor badges accurately reflect Ballon d'Or, Golden Boot 3-peat, Playmaker & UCL Final clutch
    expect(bianchi.honors.some((h) => h.iconKind === 'ballon_dor' && h.label === '발롱도르')).toBe(true);
    expect(haaland.honors.some((h) => h.iconKind === 'golden_boot' && h.label === '득점왕 3연패')).toBe(true);
    expect(yamal.honors.some((h) => h.iconKind === 'clutch_flame' && h.label === '결승의 사나이')).toBe(true);
    expect(yamal.honors.some((h) => h.iconKind === 'playmaker_king')).toBe(true);

    // 2) Hype epitaphs are tailored, slightly longer (~35+ chars), distinct across all 3, and clean
    expect(bianchi.headlineReason).toContain('발롱도르');
    expect(bianchi.headlineReason).toContain('성골');
    expect(haaland.headlineReason).toContain('득점왕');
    expect(yamal.headlineReason).toContain('S3 UCL 결승 역전 멀티골·MOM');

    const reasons = report.top3Players.map((p) => p.headlineReason);
    expect(new Set(reasons).size).toBe(3);
    for (const r of reasons) {
      expect(r.length).toBeGreaterThanOrEqual(35);
      expect(r).not.toMatch(/\bAI\b|봇|컴퓨터/);
    }
  });
});
