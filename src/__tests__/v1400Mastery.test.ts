import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MASTERY_CATEGORIES,
  MASTERY_DEFINITIONS,
  masteryForOutfit,
  masteryForReward,
} from '../data/masteryCodex';
import { HISTORICAL_BENCHMARK_TEAMS } from '../data/historicalTeams';
import { createEmptyLegacyState, loadLegacyState, saveLegacyState, saveMasteryState, LEGACY_STORAGE_KEY } from '../engine/legacyEngine';
import {
  advanceMastery,
  applyCupRunToFacts,
  deriveFactsFromCareer,
  deriveFactsFromLegacy,
  equipMasteryLook,
  getMasteryProgress,
  getMasteryTotals,
  listMasteryProgress,
  lockedOutfitMastery,
  reconcileMasteryFromLegacy,
  resolveEquippedCabinet,
  resolveEquippedMow,
  resolveShownRelics,
  type MasteryCupRun,
} from '../engine/masteryEngine';
import {
  createEmptyMasteryFacts,
  createEmptyMasteryState,
  MASTERY_BACKUP_KEY,
  mergeMasteryFacts,
  mergeMasteryStates,
  readMasteryBackup,
  sanitizeMasteryState,
} from '../engine/masteryState';
import type { GameState } from '../types/game';
import type { LegacyStorageState } from '../types/legacy';
import type { MasteryStorageState } from '../types/mastery';

const NOW = '2026-12-24T00:00:00.000Z';
const LATER = '2027-01-01T00:00:00.000Z';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  const localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  vi.stubGlobal('window', { localStorage });
  vi.stubGlobal('localStorage', localStorage);
});

const unlocked = (ids: string[], leagueName = '프리미어리그') =>
  Object.fromEntries(ids.map((id) => [id, { id, unlockedAt: NOW, clubName: 'A', leagueName, summaryNote: '' }]));

const hof = (over: Record<string, unknown>) =>
  ({ id: 'h', leagueId: 'epl', isLeagueChampion: false, cupWon: false, uclWon: false, leagueRecord: '20승 8무 10패', defaultTactic: 'possession', ...over }) as unknown as LegacyStorageState['hallOfFame'][number];

const legacy = (over: Partial<LegacyStorageState>): LegacyStorageState => ({ ...createEmptyLegacyState(), ...over });

const all = (s: MasteryStorageState): MasteryStorageState => ({
  ...s,
  unlockedAt: Object.fromEntries(MASTERY_DEFINITIONS.map((m) => [m.id, NOW])),
});

describe('v14.0 mastery codex data', () => {
  it('lists 24 entries, six on each of four shelves, with 16 different looks', () => {
    expect(MASTERY_DEFINITIONS).toHaveLength(24);
    expect(new Set(MASTERY_DEFINITIONS.map((m) => m.id)).size).toBe(24);
    expect(new Set(MASTERY_DEFINITIONS.map((m) => m.title)).size).toBe(24);
    for (const c of MASTERY_CATEGORIES) {
      expect(MASTERY_DEFINITIONS.filter((m) => m.category === c.id), c.id).toHaveLength(6);
    }
    const rewards = MASTERY_DEFINITIONS.flatMap((m) => (m.reward ? [m.reward] : []));
    const count = (kind: string) => rewards.filter((r) => r.kind === kind).length;
    expect([count('outfit'), count('mow'), count('cabinet'), count('relic')]).toEqual([4, 3, 3, 6]);
    expect(new Set(rewards.map((r) => `${r.kind}:${r.id}`)).size).toBe(16);
    for (const r of rewards) expect(masteryForReward(r.kind, r.id)?.reward).toBe(r);
    expect(masteryForOutfit('female_champ_trench')).toBe(masteryForOutfit('champ_trench'));
    expect(masteryForOutfit('classic_suit')).toBeNull();
  });
});

describe('v14.0 mastery facts from older records', () => {
  it('counts leagues from titles, the hall of fame, the dynasty archive and league-bound achievements', () => {
    const f = deriveFactsFromLegacy(
      legacy({
        careerProfile: { leagueTitlesByLeague: { laliga: 2, epl: 0 }, totalDynastiesCompleted: 1, totalAwakenedPlayers: 7 } as unknown as LegacyStorageState['careerProfile'],
        unlockedAchievements: unlocked(['bundesliga_neverkusen', 'laliga_100_goals']),
        hallOfFame: [hof({ leagueId: 'seriea', isLeagueChampion: true, defaultTactic: 'counter', clubTier: 'small', cupWon: true })],
      }),
      5,
    );
    expect([...f.leagues].sort()).toEqual(['bundesliga', 'laliga', 'seriea']);
    expect(f.unbeatenTitle).toBe(true);
    expect(f.smallClubTitle).toBe(true);
    expect(f.smallClubBestTrophies).toBe(2);
    expect(f.titleTactics).toEqual(['counter']);
    expect([f.dynasties, f.awakenedTotal, f.storyStars, f.achievements]).toEqual([1, 7, 5, 2]);
  });

  it('never takes a scoring achievement, a story entry or a lost league as a title', () => {
    const f = deriveFactsFromLegacy(
      legacy({
        unlockedAchievements: unlocked(['laliga_100_goals', 'ucl_big_ears']),
        hallOfFame: [
          hof({ isLeagueChampion: true, storyScenarioId: 'x', clubTier: 'small' }),
          hof({ leagueRecord: '30승 8무 0패' }),
          hof({ isLeagueChampion: true, leagueRecord: '' , defaultTactic: 'wingplay' }),
        ],
      }),
      0,
    );
    expect(f.leagues).toEqual(['epl']);
    expect(f.unbeatenTitle).toBe(false);
    expect(f.smallClubTitle).toBe(false);
  });

  it('reads a streak from the archive and only historical teams from the dream match', () => {
    const snap = (n: number, lg: boolean, u: boolean) => ({ seasonNumber: n, leagueId: 'epl', isLeagueChampion: lg, cupWon: false, uclWon: u, leagueRecord: '20승 8무 10패', defaultTactic: 'possession' });
    const f = deriveFactsFromLegacy(
      legacy({
        dynastyArchive: [{ seasonSnapshots: [snap(1, true, false), snap(2, true, true), snap(3, false, true)], youthAwakenedCount: 2 }] as unknown as LegacyStorageState['dynastyArchive'],
        dreamMatchRecords: {
          'hist-1415-barca': { wins: 1, draws: 0, losses: 3 },
          'hist-1920-bayern': { wins: 0, draws: 1, losses: 0 },
          'era-70s-xi': { wins: 4, draws: 0, losses: 0 },
          'global:x': { wins: 2, draws: 0, losses: 0 },
        } as unknown as LegacyStorageState['dreamMatchRecords'],
      }),
      0,
    );
    expect(f.bestTitleStreak).toBe(2);
    expect(f.academyAwakened).toHaveLength(1);
    expect(f.legendsBeaten).toEqual(['hist-1415-barca']);
  });
});

describe('v14.0 mastery facts from the career on screen', () => {
  const match = (homeTactic: string) => ({ homeTeamId: 'user-club', awayTeamId: 'x', homeTactic, awayTactic: 'balanced' });
  const career = (over: Record<string, unknown> = {}, season: Record<string, unknown> = {}) =>
    ({
      phase: 'season',
      storyMode: null,
      clubTier: 'small',
      defaultTactic: 'balanced',
      dynasty: { dynastyRunId: 'run-1', seasonSnapshots: [], youthGraduateIds: ['y1'] },
      season: {
        seasonNumber: 1,
        leagueId: 'ligue1',
        standings: [{ teamId: 'user-club', played: 34, won: 25, drawn: 9, lost: 0, points: 84, goalsFor: 70, goalsAgainst: 20, goalDifference: 50 }],
        defaultTactic: 'counter',
        userMatchHistory: Array.from({ length: 34 }, () => match('possession')),
        userUclMatchHistory: [],
        awakenedPlayers: {},
        clubBusiness: { pastDeals: [{ id: 'd1', status: 'met' }, { id: 'd2', status: 'missed' }], events: [{ kind: 'sponsor_goal_met', refs: { dealId: 'd0' } }] },
        ...season,
      },
      ...over,
    }) as unknown as GameState;

  it('leaves story runs out and counts nothing before the season is over', () => {
    expect(deriveFactsFromCareer(career({ storyMode: { scenarioId: 'x' } }))).toBeNull();
    expect(deriveFactsFromCareer(career({ season: null }))).toBeNull();
    const f = deriveFactsFromCareer(career())!;
    expect(f.leagues).toEqual([]);
    expect(f.titleTactics).toEqual([]);
    expect([...f.sponsorMetIds].sort()).toEqual(['d0', 'd1']);
    expect(f.sponsorRunId).toBe('run-1');
  });

  it('takes the finished season', () => {
    const f = deriveFactsFromCareer(career({ phase: 'season_end' }, { ucl: { completed: true, userParticipated: false, rounds: {} } }))!;
    expect(f.leagues).toEqual(['ligue1']);
    expect(f.titleTactics).toEqual(['counter']);
    expect(f.unbeatenTitle).toBe(true);
    expect(f.smallClubTitle).toBe(true);
    expect(f.bestTitleStreak).toBe(1);
  });

  it('one title is one tactic: at the season end, in the next season and in the hall of fame', () => {
    const ended = deriveFactsFromCareer(career({ phase: 'season_end' }, { ucl: { completed: true, userParticipated: false, rounds: {} } }))!;
    const snapshot = { seasonNumber: 1, leagueId: 'ligue1', isLeagueChampion: true, cupWon: false, uclWon: false, leagueRecord: '25승 9무 0패', defaultTactic: 'counter' };
    const next = deriveFactsFromCareer(
      career({ dynasty: { dynastyRunId: 'run-1', seasonSnapshots: [snapshot], youthGraduateIds: [] } }, { seasonNumber: 2, defaultTactic: 'wingplay' }),
    )!;
    const old = deriveFactsFromLegacy(
      legacy({
        hallOfFame: [hof({ ...snapshot })],
        dynastyArchive: [{ seasonSnapshots: [snapshot] }] as unknown as LegacyStorageState['dynastyArchive'],
      }),
      0,
    );
    expect([ended, next, old].reduce(mergeMasteryFacts).titleTactics).toEqual(['counter']);
  });
});

describe('v14.0 mastery progress', () => {
  it('opens an entry exactly at its target and never closes it again', () => {
    const s = createEmptyMasteryState();
    const two = { ...createEmptyMasteryFacts(), leagues: ['epl', 'laliga'] as MasteryStorageState['facts']['leagues'] };
    const a = advanceMastery(s, two, NOW);
    expect(a.newlyUnlocked).toEqual([]);
    expect(getMasteryProgress(a.next, 'three_nations')).toMatchObject({ current: 2, target: 3, unlocked: false });
    const b = advanceMastery(a.next, { ...two, leagues: ['seriea'] }, NOW);
    expect(b.newlyUnlocked).toEqual(['three_nations']);
    expect(getMasteryProgress(b.next, 'three_nations')).toMatchObject({ current: 3, unlocked: true, unlockedAt: NOW });
    expect(getMasteryProgress(b.next, 'five_nations')).toMatchObject({ current: 3, target: 5, unlocked: false });
    const c = advanceMastery(b.next, createEmptyMasteryFacts(), LATER);
    expect(c.next).toBe(b.next);
    expect(getMasteryTotals(b.next)).toEqual({ unlocked: 1, total: 24, percent: 4 });
    expect(listMasteryProgress(all(s)).every((p) => p.unlocked && p.current === p.target)).toBe(true);
  });

  it('fills the codex from old records once, and a second look changes nothing', () => {
    const l = legacy({ dreamMatchRecords: Object.fromEntries(HISTORICAL_BENCHMARK_TEAMS.map((t) => [t.id, { wins: 1, draws: 0, losses: 0 }])) as unknown as LegacyStorageState['dreamMatchRecords'] });
    const first = reconcileMasteryFromLegacy(l, createEmptyMasteryState(), 21, null, NOW);
    expect(first.newlyUnlocked).toEqual(['story_twelve_stars', 'story_all_stars', 'legends_ten', 'legends_all']);
    expect(first.next.backfilled).toBe(true);
    const again = reconcileMasteryFromLegacy(l, first.next, 21, null, LATER);
    expect(again.next).toBe(first.next);
    expect(again.newlyUnlocked).toEqual([]);
  });

  it('counts a finished tournament run once', () => {
    const run: MasteryCupRun = { runId: 'r1', themeId: 'iron_wall', weekKey: '2026-12-21', shared: true, champion: true, finalDrama: true, legendsBeaten: ['hist-0405-chelsea', 'era-70s-xi'] };
    const once = applyCupRunToFacts(createEmptyMasteryFacts(), run);
    expect(once.cup).toMatchObject({ titles: 1, weeklyTitleWeeks: ['2026-12-21'], titleThemes: ['iron_wall'], finalDrama: true, sharedFinished: 1 });
    expect(once.cup.legendsBeaten).toHaveLength(2);
    expect(once.legendsBeaten).toEqual(['hist-0405-chelsea']);
    expect(applyCupRunToFacts(once, run)).toBe(once);
    const lost = applyCupRunToFacts(once, { ...run, runId: 'r2', champion: false, finalDrama: false, legendsBeaten: [] });
    expect(lost.cup).toMatchObject({ titles: 1, sharedFinished: 2 });
    expect(advanceMastery(createEmptyMasteryState(), once, NOW).newlyUnlocked).toEqual([
      'cup_first_title',
      'cup_weekly_title',
      'cup_final_drama',
      'cup_shared_draw',
    ]);
  });

  it('starts a new sponsor list with a new career and keeps the best count', () => {
    const f = (runId: string, ids: string[]) => ({ ...createEmptyMasteryFacts(), sponsorRunId: runId, sponsorMetIds: ids, bestSponsorGoals: ids.length });
    const a = mergeMasteryFacts(f('a', ['1', '2', '3']), f('a', ['3', '4']));
    expect(a.bestSponsorGoals).toBe(4);
    const b = mergeMasteryFacts(a, f('b', ['9']));
    expect(b.sponsorMetIds).toEqual(['9']);
    expect(b.bestSponsorGoals).toBe(4);
    expect(mergeMasteryFacts(b, createEmptyMasteryFacts())).toEqual(b);
  });
});

describe('v14.0 mastery storage', () => {
  it('survives an older tab rewriting the legacy record without it', () => {
    const { next } = advanceMastery(createEmptyMasteryState(), { ...createEmptyMasteryFacts(), storyStars: 12 }, NOW);
    saveMasteryState(next);
    expect(loadLegacyState().mastery).toEqual(next);
    const cut = JSON.parse(store.get(LEGACY_STORAGE_KEY)!) as Record<string, unknown>;
    delete cut.mastery;
    store.set(LEGACY_STORAGE_KEY, JSON.stringify(cut));
    expect(loadLegacyState().mastery).toEqual(next);
    store.delete(LEGACY_STORAGE_KEY);
    expect(loadLegacyState().mastery).toEqual(next);
  });

  it('keeps what another tab unlocked meanwhile, and the looks of the tab that saves', () => {
    const start = createEmptyMasteryState();
    const other = advanceMastery(start, { ...createEmptyMasteryFacts(), storyStars: 12 }, NOW).next;
    saveMasteryState(other);
    const mine = advanceMastery(start, { ...createEmptyMasteryFacts(), dynasties: 1 }, NOW).next;
    const worn = equipMasteryLook(mine, { kind: 'cabinet', id: 'royal_navy_brass' });
    const saved = saveMasteryState(worn).legacy.mastery!;
    expect(Object.keys(saved.unlockedAt).sort()).toEqual(['dynasty_complete', 'story_twelve_stars']);
    expect(saved.equipped.cabinet).toBe('royal_navy_brass');
    expect(loadLegacyState().mastery).toEqual(saved);
    expect(readMasteryBackup()).toEqual(saved);
  });

  it('keeps every other legacy field when it saves, and never overwrites an unreadable record', () => {
    saveLegacyState(legacy({ dreamMatchRecords: { 'hist-1415-barca': { wins: 1 } } as unknown as LegacyStorageState['dreamMatchRecords'] }));
    const before = loadLegacyState();
    saveMasteryState(createEmptyMasteryState());
    expect({ ...loadLegacyState(), mastery: undefined }).toEqual({ ...before, mastery: undefined });
    store.set(LEGACY_STORAGE_KEY, '{broken');
    expect(saveMasteryState({ ...createEmptyMasteryState(), backfilled: true }).saved).toBe(true);
    expect(store.get(LEGACY_STORAGE_KEY)).toBe('{broken');
    expect(loadLegacyState().mastery?.backfilled).toBe(true);
  });

  it('reads damaged data as an empty codex, field by field', () => {
    for (const bad of [null, 3, 'x', [], {}, { version: 2 }]) expect(sanitizeMasteryState(bad)).toEqual(createEmptyMasteryState());
    const s = sanitizeMasteryState({
      version: 1,
      facts: { leagues: ['epl', 'mars', 'epl'], dynasties: -4, bestTitleStreak: 99, cup: { titles: '3', recordedRunIds: Array.from({ length: 200 }, (_, i) => `r${i}`) } },
      unlockedAt: { three_nations: NOW, nope: NOW, five_nations: 'yesterday' },
      equipped: { mow: 'lava', cabinet: 'gold', hiddenRelics: ['first_boots', 'x'] },
    });
    expect(s.facts.leagues).toEqual(['epl']);
    expect([s.facts.dynasties, s.facts.bestTitleStreak, s.facts.cup.titles]).toEqual([0, 3, 0]);
    expect(s.facts.cup.recordedRunIds.length).toBeLessThanOrEqual(60);
    expect(s.unlockedAt).toEqual({ three_nations: NOW });
    expect(s.equipped).toEqual({ mow: null, cabinet: 'mahogany', hiddenRelics: ['first_boots'] });
    store.set(MASTERY_BACKUP_KEY, 'not json');
    expect(loadLegacyState().mastery).toEqual(createEmptyMasteryState());
  });

  it('says when the device refused the record that the looks are read from', () => {
    const setItem = window.localStorage.setItem.bind(window.localStorage);
    expect(saveMasteryState(createEmptyMasteryState()).saved).toBe(true);
    window.localStorage.setItem = (k: string, v: string) => {
      if (k === LEGACY_STORAGE_KEY) throw new Error('QuotaExceededError');
      setItem(k, v);
    };
    expect(saveMasteryState(createEmptyMasteryState()).saved).toBe(false);
  });

  it('joins two copies upwards and keeps the earlier date', () => {
    const a = { ...createEmptyMasteryState(), unlockedAt: { three_nations: LATER } };
    const b = { ...createEmptyMasteryState(), unlockedAt: { three_nations: NOW, threepeat: LATER } };
    expect(mergeMasteryStates(a, b).unlockedAt).toEqual({ three_nations: NOW, threepeat: LATER });
    expect(mergeMasteryStates(null, null)).toEqual(createEmptyMasteryState());
  });
});

describe('v14.0 mastery looks', () => {
  it('shows nothing special until something is earned and chosen', () => {
    const s = createEmptyMasteryState();
    expect([resolveEquippedMow(s), resolveEquippedCabinet(s), resolveShownRelics(s)]).toEqual([null, 'mahogany', []]);
    expect([resolveEquippedMow(undefined), resolveEquippedCabinet(null)]).toEqual([null, 'mahogany']);
    expect(equipMasteryLook(s, { kind: 'mow', id: 'checker_fine' })).toBe(s);
    expect(equipMasteryLook(s, { kind: 'cabinet', id: 'obsidian_marble' })).toBe(s);
    expect(equipMasteryLook(s, { kind: 'relic', id: 'first_boots', shown: false })).toBe(s);
    const forged = { ...s, equipped: { ...s.equipped, mow: 'checker_fine' as const, cabinet: 'obsidian_marble' as const } };
    expect([resolveEquippedMow(forged), resolveEquippedCabinet(forged)]).toEqual([null, 'mahogany']);
    expect(lockedOutfitMastery(s, 'champ_trench')?.id).toBe('three_nations');
    expect(lockedOutfitMastery(s, 'classic_suit')).toBeNull();
  });

  it('puts earned looks on and takes them off again', () => {
    let s = all(createEmptyMasteryState());
    expect(resolveShownRelics(s)).toHaveLength(6);
    s = equipMasteryLook(s, { kind: 'relic', id: 'golden_whistle', shown: false });
    expect(resolveShownRelics(s)).not.toContain('golden_whistle');
    s = equipMasteryLook(s, { kind: 'relic', id: 'golden_whistle', shown: true });
    expect(resolveShownRelics(s)).toHaveLength(6);
    s = equipMasteryLook(equipMasteryLook(s, { kind: 'mow', id: 'rings_arena' }), { kind: 'cabinet', id: 'royal_navy_brass' });
    expect([resolveEquippedMow(s), resolveEquippedCabinet(s)]).toEqual(['rings_arena', 'royal_navy_brass']);
    s = equipMasteryLook(s, { kind: 'mow', id: null });
    expect(resolveEquippedMow(s)).toBeNull();
    expect(lockedOutfitMastery(s, 'female_champ_trench')).toBeNull();
  });
});
