import { describe, expect, it } from 'vitest';
import schemaSql from '../../supabase/schema.sql?raw';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  adaptDynastyRankingToDreamOpponent,
  applyAllTimeDynastyTop30Logic,
  applyAllTimeHofTop30Logic,
  GLOBAL_ALL_TIME_TOP_LIMIT,
  GLOBAL_DYNASTY_ALL_TIME_TOP_LIMIT,
  GLOBAL_DYNASTY_RULE_ERA,
  GLOBAL_RANKING_RULE_ERA,
  rankAllTimeDynastyEntries,
  rankAllTimeHofEntries,
} from '../services/globalRankingService';
import type {
  DynastySeasonSnapshot,
  GlobalDynastyRankingEntry,
} from '../types/dynasty';
import { DEFAULT_MANAGER_AVATAR } from '../types/game';
import type { GlobalHofRankingEntry } from '../types/legacy';

function makeHofEntry(
  runId: string,
  score: number,
  opts?: {
    ruleEra?: string;
    fullFiveLeaguePool?: boolean;
    rankingDate?: string;
    rankingWeekStart?: string;
    achievedAt?: string;
    isTreble?: boolean;
    uclWon?: boolean;
  },
): GlobalHofRankingEntry {
  const rankingDate = opts?.rankingDate ?? '2026-11-10';
  return {
    id: `hof-${runId}`,
    runId,
    rank: 1,
    ruleEra: opts?.ruleEra ?? GLOBAL_RANKING_RULE_ERA,
    rankingDate,
    rankingWeekStart: opts?.rankingWeekStart ?? '2026-11-09',
    seasonScore: score,
    grade: 'S+',
    clubName: `FC ${runId}`,
    managerName: '김명장',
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
    uclWon: opts?.uclWon ?? true,
    isLeagueChampion: true,
    isTreble: opts?.isTreble ?? true,
    trophies: ['프리미어리그 우승', 'FA컵 우승', 'UCL 우승'],
    formation: '4-3-3',
    defaultTactic: 'possession',
    managerTraitId: 'tiki_taka',
    managerRating: 94,
    teamAvgOvr: 87.2,
    chemistry: 96,
    avgSynergyOvrBonus: 2.8,
    managerSynergyCount: 8,
    topScorerSummary: '에이스 28G 9A',
    clubProfile: {
      name: `FC ${runId}`,
      shortName: 'FCR',
      primaryColor: '#10b981',
      secondaryColor: '#0f172a',
      pattern: 'solid',
    },
    managerAvatar: DEFAULT_MANAGER_AVATAR,
    scoreBreakdown: {
      ruleEra: opts?.ruleEra ?? GLOBAL_RANKING_RULE_ERA,
      leagueConvertedScore: 3000,
      leagueRankBonus: 1492,
      cupBonus: 850,
      uclBonus: 2500,
      honorsBonus: 1600,
      underdogBonus: 0,
      squadCraftBonus: 500,
      awardsBonus: 300,
      totalScore: score,
      grade: 'S+',
    },
    squadSnapshot: {
      ruleEra: opts?.ruleEra ?? GLOBAL_RANKING_RULE_ERA,
      fullFiveLeaguePool: opts?.fullFiveLeaguePool ?? true,
      starters: [],
      bench: [],
    },
    achievedAt: opts?.achievedAt ?? `${rankingDate}T05:00:00.000Z`,
  };
}

function makeSeasonSnap(seasonNumber: 1 | 2 | 3): DynastySeasonSnapshot {
  return {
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
    teamAvgOvr: 87,
    chemistry: 95,
    seasonScore: {
      leagueConvertedScore: 2800,
      leagueRankBonus: 1490,
      cupBonus: 850,
      uclBonus: 2500,
      honorsBonus: 1600,
      underdogBonus: 0,
      totalScore: 9500,
      grade: 'S+',
    },
    awakenedCountThisSeason: 2,
    topScorerSummary: '에이스 26G',
    completedAt: '2026-11-10T05:00:00.000Z',
  };
}

function makeDynastyEntry(
  dynastyRunId: string,
  score: number,
  opts?: {
    seasonsCount?: number;
    fullFiveLeaguePool?: boolean;
    rankingWeekStart?: string;
    achievedAt?: string;
    trebleCount?: number;
    uclTitles?: number;
    totalTrophies?: number;
    boardSource?: 'weekly' | 'all_time';
  },
): GlobalDynastyRankingEntry {
  const seasonsCount = opts?.seasonsCount ?? 3;
  const snaps: DynastySeasonSnapshot[] = [1, 2, 3]
    .slice(0, seasonsCount)
    .map((n) => makeSeasonSnap(n as 1 | 2 | 3));
  return {
    id: `dyn-${dynastyRunId}`,
    dynastyRunId,
    ruleEra: GLOBAL_DYNASTY_RULE_ERA,
    rankingWeekStart: opts?.rankingWeekStart ?? '2026-11-09',
    ...(opts?.boardSource ? { boardSource: opts.boardSource } : {}),
    rank: 1,
    dynastyScore: score,
    grade: 'S++',
    clubName: `Dynasty ${dynastyRunId}`,
    managerName: '김왕조',
    leagueId: 'epl',
    leagueKoreanName: '프리미어리그',
    totalTrophies: opts?.totalTrophies ?? 9,
    leagueTitles: 3,
    cupTitles: 3,
    uclTitles: opts?.uclTitles ?? 3,
    trebleCount: opts?.trebleCount ?? 3,
    hasLeagueThreepeat: true,
    hasUclThreepeat: true,
    awakenedCount: 6,
    youthAwakenedCount: 2,
    formation: '4-3-3',
    defaultTactic: 'possession',
    managerTraitId: 'tiki_taka',
    managerRating: 96,
    teamAvgOvr: 88.4,
    chemistry: 97,
    clubProfile: {
      name: `Dynasty ${dynastyRunId}`,
      shortName: 'DYN',
      primaryColor: '#f59e0b',
      secondaryColor: '#0f172a',
      pattern: 'solid',
    },
    managerAvatar: DEFAULT_MANAGER_AVATAR,
    seasonSummaries: snaps,
    dynastyBestXi: [],
    scoreBreakdown: {
      season1Score: 9500,
      season2Score: 9800,
      season3Score: 10100,
      seasonsTotal: 29400,
      leagueStreakBonus: 1500,
      uclStreakBonus: 2000,
      trebleStreakBonus: 2500,
      trophiesBonus: 1200,
      developmentBonus: 800,
      bonusDetails: ['리그 쓰리핏', 'UCL 쓰리핏'],
      totalScore: score,
      grade: 'S++',
    },
    finalSquadSnapshot: {
      ruleEra: GLOBAL_DYNASTY_RULE_ERA,
      fullFiveLeaguePool: opts?.fullFiveLeaguePool ?? true,
      starters: [],
      bench: [],
    },
    achievedAt: opts?.achievedAt ?? '2026-11-10T05:00:00.000Z',
  };
}

describe('v12.9.0 Single-Season & Dynasty All-Time TOP 30 Rankings', () => {
  it('1) Single-Season All-Time TOP 30 preserves records across multiple weeks, deduplicates, filters invalid pools, and prunes rank 31+', () => {
    expect(GLOBAL_ALL_TIME_TOP_LIMIT).toBe(30);

    const existing = [
      // 30 valid records spanning multiple different past weeks
      ...Array.from({ length: 30 }, (_, i) =>
        makeHofEntry(`w-${i + 1}`, 15000 - i * 100, {
          rankingWeekStart: i % 2 === 0 ? '2026-11-02' : '2026-11-23',
          rankingDate: i % 2 === 0 ? '2026-11-04' : '2026-11-25',
          achievedAt: `2026-11-${String((i % 25) + 1).padStart(2, '0')}T05:00:00.000Z`,
        }),
      ),
      // Duplicate runId with lower score -> should be deduped
      makeHofEntry('w-1', 12000),
      // Pre-v9.0 & partial-pool -> must be excluded
      makeHofEntry('old-era', 25000, { ruleEra: 'v8.12' }),
      makeHofEntry('partial', 24000, { fullFiveLeaguePool: false }),
    ];

    const ranked = rankAllTimeHofEntries(existing);
    expect(ranked.entries.length).toBe(30);
    expect(ranked.entries[0].runId).toBe('w-1');
    expect(ranked.entries[0].seasonScore).toBe(15000);
    expect(ranked.entries[0].boardSource).toBe('all_time');
    expect(ranked.entries.some((e) => e.runId === 'old-era')).toBe(false);
    expect(ranked.entries.some((e) => e.runId === 'partial')).toBe(false);
    expect(ranked.cutoffScore).toBe(12100);

    // Higher score enters All-Time TOP 30 and prunes 31st
    const highCandidate = makeHofEntry('new-champ', 15500, {
      rankingWeekStart: '2026-12-01',
      rankingDate: '2026-12-04',
    });
    const highRes = applyAllTimeHofTop30Logic(ranked.entries, highCandidate);
    expect(highRes.result.ok).toBe(true);
    expect(highRes.result.allTimeEntered).toBe(true);
    expect(highRes.result.allTimeRank).toBe(1);
    expect(highRes.result.prunedCount).toBe(1);
    expect(highRes.nextEntries.length).toBe(30);
    expect(highRes.nextEntries[0].runId).toBe('new-champ');
    expect(highRes.nextEntries[0].boardSource).toBe('all_time');

    // Score below 30th cutoff is rejected cleanly without mutating the TOP 30
    const lowCandidate = makeHofEntry('too-low', 9000);
    const lowRes = applyAllTimeHofTop30Logic(highRes.nextEntries, lowCandidate);
    expect(lowRes.result.ok).toBe(true);
    expect(lowRes.result.allTimeEntered).toBe(false);
    expect(lowRes.result.allTimeRank).toBeNull();
    expect(lowRes.nextEntries.length).toBe(30);
  });

  it('2) Dynasty All-Time TOP 30 preserves records across weeks, enforces 3-season & 5-league rules, and prunes rank 31+', () => {
    expect(GLOBAL_DYNASTY_ALL_TIME_TOP_LIMIT).toBe(30);

    const existing = [
      ...Array.from({ length: 30 }, (_, i) =>
        makeDynastyEntry(`d-${i + 1}`, 42000 - i * 200, {
          rankingWeekStart: i % 2 === 0 ? '2026-11-02' : '2026-11-23',
        }),
      ),
      makeDynastyEntry('incomplete', 99000, { seasonsCount: 2 }),
      makeDynastyEntry('partial-dyn', 98000, { fullFiveLeaguePool: false }),
    ];

    const ranked = rankAllTimeDynastyEntries(existing);
    expect(ranked.entries.length).toBe(30);
    expect(ranked.entries[0].dynastyRunId).toBe('d-1');
    expect(ranked.entries[0].boardSource).toBe('all_time');
    expect(ranked.entries.some((e) => e.dynastyRunId === 'incomplete')).toBe(false);
    expect(ranked.entries.some((e) => e.dynastyRunId === 'partial-dyn')).toBe(false);
    expect(ranked.cutoffScore).toBe(42000 - 29 * 200);

    const goatCandidate = makeDynastyEntry('goat-dynasty', 45000, {
      rankingWeekStart: '2026-12-01',
    });
    const inserted = applyAllTimeDynastyTop30Logic(ranked.entries, goatCandidate);
    expect(inserted.result.ok).toBe(true);
    expect(inserted.result.allTimeEntered).toBe(true);
    expect(inserted.result.allTimeRank).toBe(1);
    expect(inserted.result.prunedCount).toBe(1);
    expect(inserted.nextEntries.length).toBe(30);
    expect(inserted.nextEntries[0].dynastyRunId).toBe('goat-dynasty');

    // Duplicate runId guard
    const dupRes = applyAllTimeDynastyTop30Logic(
      inserted.nextEntries,
      goatCandidate,
    );
    expect(dupRes.result.ok).toBe(true);
    expect(dupRes.result.alreadyExists).toBe(true);
    expect(dupRes.result.allTimeRank).toBe(1);
  });

  it('3) adaptDynastyRankingToDreamOpponent preserves all_time vs weekly boardSource', () => {
    const allTimeDyn = makeDynastyEntry('at-1', 41000, { boardSource: 'all_time' });
    const weeklyDyn = makeDynastyEntry('wk-1', 39000, { boardSource: 'weekly' });

    expect(adaptDynastyRankingToDreamOpponent(allTimeDyn).boardSource).toBe(
      'all_time',
    );
    expect(adaptDynastyRankingToDreamOpponent(weeklyDyn).boardSource).toBe(
      'weekly',
    );
  });

  it('4) supabase/schema.sql defines permanent All-Time tables, public SELECT RLS, existing-data migration, backfill safety, and dual-write RPCs while keeping weekly tables intact', () => {
    expect(schemaSql).toContain(
      'create table if not exists public.global_hof_all_time_rankings',
    );
    expect(schemaSql).toContain(
      'create table if not exists public.global_dynasty_all_time_rankings',
    );
    expect(schemaSql).toContain('global_hof_all_time_rankings_public_select');
    expect(schemaSql).toContain(
      'global_dynasty_all_time_rankings_public_select',
    );
    expect(schemaSql).toContain('insert into public.global_hof_all_time_rankings');
    expect(schemaSql).toContain('from public.global_hof_rankings');
    expect(schemaSql).toContain(
      'insert into public.global_dynasty_all_time_rankings',
    );
    expect(schemaSql).toContain('from public.global_dynasty_rankings');
    expect(schemaSql).toContain("'all_time_entered', v_all_time_entered");
    expect(schemaSql).toContain("'all_time_rank', v_all_time_rank");
    // Existing weekly tables & reset RPCs remain intact
    expect(schemaSql).toContain(
      'create table if not exists public.global_hof_rankings',
    );
    expect(schemaSql).toContain(
      'create table if not exists public.global_dynasty_rankings',
    );
    expect(schemaSql).toContain(
      'create or replace function public.prune_global_daily_rankings',
    );
    expect(schemaSql).toContain(
      'create or replace function public.prune_global_dynasty_rankings',
    );
  });

  it('5) keeps v12.9.0 release metadata synchronized across patchNotes and WhatsNewModal (5-tab cap)', () => {
    expect(PATCH_NOTES.some((p) => p.version === 'v12.9.0')).toBe(true);
    expect(PATCH_NOTES[0].version).toBe(CURRENT_APP_VERSION);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toContain(CURRENT_APP_VERSION);
  });
});
