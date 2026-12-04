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
  backfillDynastyPlayerLedger,
  computeDynastyPerformanceScore,
  createInitialDynastyPlayerLedger,
  evaluateDynastyHallOfFame,
  isStrictFranchiseStar,
  markRetiredPlayersInDynastyLedger,
  mergeSeasonStatsIntoDynastyLedger,
  recomputeCareerRecordTotals,
  selectDynastyAwards,
  selectDynastyBestXI,
  selectDynastyFranchiseStars,
  selectDynastyTop3,
} from '../engine/dynastyHallOfFameEngine';
import { USER_CLUB_ID } from '../engine/matchEngine';
import type {
  DynastyPlayerCareerRecord,
  DynastySeasonSnapshot,
} from '../types/dynasty';
import type { PlayerSeasonStats } from '../types/league';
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

    expect(CURRENT_APP_VERSION).toBe('v12.11.1');
    expect(PATCH_NOTES[0].version).toBe('v12.11.1');
    expect(PATCH_NOTES[0].tag).toBe('LATEST');
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe('v12.10.1 ~ v12.11.1');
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
});
