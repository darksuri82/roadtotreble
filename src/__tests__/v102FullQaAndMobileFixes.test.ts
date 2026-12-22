import { describe, expect, it } from 'vitest';
import { getManagerAvatarRects } from '../components/common/PixelManagerAvatar';
import { loadStoryScenarioBundle } from '../data/story/storyRegistry';
import { applyAwakeningToPlayer } from '../engine/awakeningEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import { hydrateStoryScenarioBundle } from '../engine/storyModeEngine';
import {
  createStoryUclR16State,
  simulateUclToCompletion,
} from '../engine/uclEngine';
import {
  compareGlobalRankingEntries,
  GLOBAL_RANKING_RULE_ERA,
  groupWeeklyDailyRankings,
  isAchievedDateMatchingRankingDate,
  validateDailyRankingEligibility,
} from '../services/globalRankingService';
import {
  createInitialState,
  gameReducer,
  persistGameStateToStorage,
} from '../store/GameContext';
import { DEFAULT_MANAGER_AVATAR } from '../types/game';
import type { GameState } from '../types/game';
import type { GlobalHofRankingEntry, HallOfFameEntry } from '../types/legacy';
import { normalizeClubProfile, normalizeHexColor } from '../utils/clubPresets';

function makeRankingEntry(
  runId: string,
  score: number,
  rankingDate: string,
  rankingWeekStart: string,
  achievedAt: string,
): GlobalHofRankingEntry {
  return {
    id: `row-${runId}`,
    runId,
    rank: 1,
    ruleEra: GLOBAL_RANKING_RULE_ERA,
    rankingDate,
    rankingWeekStart,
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
    uclWon: true,
    isLeagueChampion: true,
    isTreble: true,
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
      ruleEra: GLOBAL_RANKING_RULE_ERA,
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
      ruleEra: GLOBAL_RANKING_RULE_ERA,
      fullFiveLeaguePool: true,
      starters: [],
      bench: [],
    },
    achievedAt,
  };
}

describe('v10.2.0 Full QA Bugfixes & Mobile Regression Suite', () => {
  it('completes Story Mode direct-R16 UCL cleanly from special_transfer without soft-locking', async () => {
    const bundle = await loadStoryScenarioBundle('0708_manutd');
    const hydrated = hydrateStoryScenarioBundle(bundle);
    const prep = hydrated.uclR16Prepared!;
    expect(prep).toBeTruthy();

    const init = createStoryUclR16State({
      seasonLabel: prep.seasonLabel,
      userClub: hydrated.userClub,
      userSquad: [...hydrated.userStarters, ...hydrated.userBench],
      clubs: prep.clubs,
      aiRosters: prep.aiRosters,
      pairings: prep.pairings,
      originLabels: prep.originLabels,
      startWithSpecialTransfer: true,
    });
    expect(init.ucl.isDirectR16).toBe(true);
    expect(init.ucl.stage).toBe('special_transfer');

    const res = simulateUclToCompletion({
      ucl: init.ucl,
      uclPlayerStats: init.uclPlayerStats,
    });

    expect(res.ucl.stage).toBe('completed');
    expect(res.ucl.championTeamId).toBeTruthy();
    expect(res.ucl.ties.r16.length).toBe(8);
    expect(res.ucl.ties.final[0]?.leg1).toBeTruthy();
  });

  it('SKIP_UCL_TO_FINAL_SUMMARY never spawns a modern 36-team Swiss UCL inside Story Mode', async () => {
    const bundleNoUcl = await loadStoryScenarioBundle('1516_leicester');
    let state = gameReducer(createInitialState(), {
      type: 'ENTER_STORY_SETUP',
      payload: { bundle: bundleNoUcl },
    });
    state = gameReducer(state, {
      type: 'START_STORY_SEASON',
      payload: { bundle: bundleNoUcl },
    });
    state = gameReducer(state, {
      type: 'SKIP_UCL_TO_FINAL_SUMMARY',
    });

    expect(state.phase).toBe('season_end');
    expect(state.season?.ucl).toBeNull();

    // Story scenario WITH UCL R16 should run Story R16 (16 teams, isDirectR16: true), never 36-team Swiss
    const bundleUcl = await loadStoryScenarioBundle('0708_manutd');
    let uclState = gameReducer(createInitialState(), {
      type: 'ENTER_STORY_SETUP',
      payload: { bundle: bundleUcl },
    });
    uclState = gameReducer(uclState, {
      type: 'START_STORY_SEASON',
      payload: { bundle: bundleUcl },
    });
    uclState = gameReducer(uclState, { type: 'SKIP_UCL_TO_FINAL_SUMMARY' });

    expect(uclState.phase).toBe('season_end');
    expect(uclState.season?.ucl?.isDirectR16).toBe(true);
    expect(uclState.season?.ucl?.stage).toBe('completed');
    expect(uclState.season?.ucl?.clubs.length).toBe(16);
    expect(uclState.season?.ucl?.leaguePhaseFixtures.length).toBe(0);
  });

  it('persistGameStateToStorage never wipes an existing normal career save when phase is title', () => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => store.clear(),
      key: () => null,
      length: 0,
    };
    const prevWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: mockStorage },
      configurable: true,
    });
    try {
      const activeCareer: GameState = {
        ...createInitialState(),
        phase: 'draft',
      };
      expect(persistGameStateToStorage(activeCareer)).toBe(true);
      const savedBefore = store.get('football_draft_game_state_v5');
      expect(savedBefore).toContain('"phase":"draft"');

      // Exiting Story Mode returns to phase: 'title' with storyMode: null — must NOT overwrite normal save
      const blankTitle: GameState = {
        ...createInitialState(),
        phase: 'title',
        storyMode: null,
      };
      expect(persistGameStateToStorage(blankTitle)).toBe(true);
      expect(store.get('football_draft_game_state_v5')).toBe(savedBefore);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        value: prevWindow,
        configurable: true,
      });
    }
  });

  it('applyAwakeningToPlayer is idempotent and never stacks attributes on repeated application', () => {
    const base = ACTIVE_PLAYERS.find((p) => p.ovr >= 78 && p.ovr <= 82)!;
    const record = {
      originalOvr: base.ovr,
      ovrGain: 4,
      newOvr: base.ovr + 4,
      round: 18,
      competition: 'league' as const,
      reason: '핵심 활약',
      statDeltas: [
        { key: 'sho', label: '슈팅', before: 78, after: 82 },
        { key: 'pas', label: '패스', before: 79, after: 82 },
        { key: 'dri', label: '드리블', before: 80, after: 83 },
      ],
    };
    const once = applyAwakeningToPlayer(base, record);
    const twice = applyAwakeningToPlayer(once, record);

    expect(twice.ovr).toBe(once.ovr);
    expect(twice.att).toBe(once.att);
    expect(twice.mid).toBe(once.mid);
    expect(twice.def).toBe(once.def);
    expect(twice.attrs).toEqual(once.attrs);
  });

  it('PixelManagerAvatar preserves cap brim under expressions and sweater_vest sleeves under dynamic poses', () => {
    const capSprite = getManagerAvatarRects({
      avatar: {
        gender: 'male',
        skinTone: 'peach',
        hairStyle: 'cap',
        hairColor: 'brown',
        outfit: 'team_polo',
      },
      clubPrimaryColor: '#003090',
      clubSecondaryColor: '#FDBE11',
      expression: 'dizzy_shock',
      pose: 'arms_up_cheer',
    });
    // Visor brim at y=9 should still contain cap color pixels (not overwritten with forehead skin)
    const brimAtY9 = capSprite.rects.filter(
      (r) => r.y === 9 && r.fill !== '#f5c29b',
    );
    expect(brimAtY9.length).toBeGreaterThan(0);

    // Sweater vest sleeves under cheer pose should render white shirt sleeves (#f1f5f9)
    const vestSprite = getManagerAvatarRects({
      avatar: {
        gender: 'male',
        skinTone: 'peach',
        hairStyle: 'fluffy',
        hairColor: 'black',
        outfit: 'sweater_vest',
      },
      clubPrimaryColor: '#dc2626',
      clubSecondaryColor: '#ffffff',
      pose: 'arms_up_cheer',
    });
    expect(vestSprite.rects.some((r) => r.fill === '#f1f5f9' && r.y <= 18)).toBe(
      true,
    );
  });

  it('globalRankingService handles KST midnight rollover grace, epoch timestamp tie-breaks, boardSource tagging, and HEX club color sanitization', () => {
    // 1. HEX validation in normalizeClubProfile
    expect(normalizeHexColor('#10b981', '#000000')).toBe('#10b981');
    expect(normalizeHexColor('javascript:alert(1)', '#10b981')).toBe('#10b981');
    const sanitizedProfile = normalizeClubProfile({
      name: 'Test FC',
      shortName: 'TFC',
      primaryColor: 'not-a-hex',
      secondaryColor: '#fff',
      pattern: 'chevron',
    });
    expect(sanitizedProfile.primaryColor).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(sanitizedProfile.secondaryColor).toBe('#fff');
    expect(sanitizedProfile.pattern).toBe('chevron');

    // 2. Epoch timestamp tie-breaker regardless of timezone offset string format
    const earlierUtc = makeRankingEntry(
      'a',
      9000,
      '2026-11-28',
      '2026-11-23',
      '2026-11-28T01:00:00Z',
    );
    const laterOffset = makeRankingEntry(
      'b',
      9000,
      '2026-11-28',
      '2026-11-23',
      '2026-11-28T10:05:00+09:00', // 01:05Z (5 min later)
    );
    expect(compareGlobalRankingEntries(earlierUtc, laterOffset)).toBeLessThan(0);

    // 3. KST midnight rollover grace (23:55 KST submitted at 00:03 KST next day vs 23:40 KST rejected)
    expect(
      isAchievedDateMatchingRankingDate('2026-11-28T14:55:00Z', '2026-11-29'),
    ).toBe(true);
    expect(
      isAchievedDateMatchingRankingDate('2026-11-28T14:40:00Z', '2026-11-29'),
    ).toBe(false);

    const submittedAt0003KstNextDay = new Date('2026-11-28T15:03:00Z'); // 00:03 KST on 2026-11-29
    const staleEntry: Partial<HallOfFameEntry> = {
      id: 'run-stale',
      completedAt: '2026-11-28T14:40:00Z', // 23:40 KST (outside 10-min grace)
      ruleEra: GLOBAL_RANKING_RULE_ERA,
      clubTier: 'small',
      draftLeaguePool: ['epl', 'laliga', 'seriea', 'bundesliga', 'ligue1'],
      starters: [],
      bench: [],
    };
    const staleCheck = validateDailyRankingEligibility(
      staleEntry as HallOfFameEntry,
      submittedAt0003KstNextDay,
    );
    expect(staleCheck.eligible).toBe(false);
    expect(staleCheck.reason ?? '').toContain('과거에 완료한 기록');

    const graceEntry: Partial<HallOfFameEntry> = {
      id: 'run-midnight-grace',
      completedAt: '2026-11-28T14:55:00Z', // 23:55 KST (inside 10-min grace)
      ruleEra: GLOBAL_RANKING_RULE_ERA,
      clubTier: 'small',
      draftLeaguePool: ['epl', 'laliga', 'seriea', 'bundesliga', 'ligue1'],
      leagueId: 'epl',
      leagueKoreanName: '프리미어리그',
      formation: '4-3-3',
      defaultTactic: 'possession',
      managerName: '김명장',
      finalLeagueRank: 1,
      userClub: {
        name: 'FC Grace',
        shortName: 'GRC',
        primaryColor: '#10b981',
        secondaryColor: '#ffffff',
        pattern: 'solid',
      },
      managerAvatar: DEFAULT_MANAGER_AVATAR,
      seasonScore: {
        ruleEra: GLOBAL_RANKING_RULE_ERA,
        leagueConvertedScore: 3000,
        leagueRankBonus: 1492,
        cupBonus: 850,
        uclBonus: 2500,
        honorsBonus: 1600,
        underdogBonus: 0,
        squadCraftBonus: 500,
        awardsBonus: 300,
        totalScore: 10242,
        grade: 'S+',
        leagueDifficultyFactor: 1.243,
      },
      starters: [],
      bench: [],
    };
    const graceCheck = validateDailyRankingEligibility(
      graceEntry as HallOfFameEntry,
      submittedAt0003KstNextDay,
    );
    // Must pass the KST date check (never rejected as a past-day record)
    expect(graceCheck.reason ?? '').not.toContain('과거에 완료한 기록');

    // 4. boardSource tagging on weekly / daily / archive buckets
    const today = makeRankingEntry(
      'today-1',
      8500,
      '2026-11-28',
      '2026-11-23',
      '2026-11-28T03:00:00Z',
    );
    const yesterday = makeRankingEntry(
      'prev-1',
      9200,
      '2026-11-27',
      '2026-11-23',
      '2026-11-27T03:00:00Z',
    );
    const board = groupWeeklyDailyRankings(
      [today, yesterday],
      new Date('2026-11-28T06:00:00Z'),
    );
    expect(board.weeklyEntries[0]?.boardSource).toBe('weekly');
    expect(board.byDate['2026-11-28']?.entries[0]?.boardSource).toBe('daily');
    expect(board.byDate['2026-11-27']?.entries[0]?.boardSource).toBe('archive');
  });
});
