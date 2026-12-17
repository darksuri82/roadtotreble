import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import seasonDashboardSrc from '../components/league/SeasonDashboard.tsx?raw';
import seasonSummarySrc from '../components/league/SeasonSummary.tsx?raw';
import transferMarketSrc from '../components/transfer/TransferMarketModal.tsx?raw';
import storyHubSrc from '../components/story/StoryModeHub.tsx?raw';
import storySetupSrc from '../components/story/StorySetupScreen.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { getStoryScenarioMeta, loadStoryScenarioBundle, STORY_SCENARIOS } from '../data/story/storyRegistry';
import { formatKnownPlayerAge } from '../engine/dynastyAgingEngine';
import { optimizeBestLineup } from '../engine/lineupOptimizer';
import { simulateExtraTimeAndPenalties, simulateMatch, USER_CLUB_ID } from '../engine/matchEngine';
import {
  evaluateStoryChecklist,
  getStoryCollectedStarIndexes,
  getTotalStoryStars,
  hydrateStoryScenarioBundle,
  STORY_STAR_RULES,
} from '../engine/storyModeEngine';
import {
  isAwayGoalsEraSeasonLabel,
  isDecidedByAwayGoals,
  isTwoLegTieLevel,
  resolveTwoLegLeader,
} from '../engine/twoLegTieRules';
import { createStoryUclR16State } from '../engine/uclEngine';
import { gameReducer } from '../store/GameContext';
import type { GameState, SeasonState } from '../types/game';
import type { Fixture, PlayerSeasonStats, StandingRow } from '../types/league';
import type { StoryCodexStorage, StoryScenarioId } from '../types/storyMode';
import { RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED, isInReleaseWindow } from './releaseWindow';

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function standing(teamId: string, points: number, lost: number, isUser = false): StandingRow {
  const won = Math.floor(points / 3);
  return {
    teamId,
    teamName: teamId,
    shortName: teamId.slice(0, 3).toUpperCase(),
    primaryColor: '#111111',
    secondaryColor: '#ffffff',
    isUser,
    played: 38,
    won,
    drawn: points - won * 3,
    lost,
    goalsFor: 70,
    goalsAgainst: 25,
    goalDifference: 45,
    points,
    form: ['W', 'W', 'W', 'W', 'W'],
  };
}

function stats(playerId: string, goals: number, assists: number): PlayerSeasonStats {
  return {
    playerId,
    playerName: playerId,
    teamId: USER_CLUB_ID,
    teamName: 'User',
    position: 'FW',
    appearances: 30,
    goals,
    assists,
    yellowCards: 0,
    redCards: 0,
    cleanSheets: 0,
    avgRating: 7.2,
    ratingSum: 216,
    motm: 0,
  } as unknown as PlayerSeasonStats;
}

function awakened(ids: string[]): SeasonState['awakenedPlayers'] {
  return Object.fromEntries(
    ids.map((id) => [id, { originalOvr: 82, ovrGain: 4, round: 20, competition: 'league' as const, statDeltas: [] }]),
  );
}

async function evalStory(id: StoryScenarioId, season: Partial<SeasonState>) {
  const bundle = await loadStoryScenarioBundle(id);
  const hydrated = hydrateStoryScenarioBundle(bundle);
  const base = {
    currentRound: 38,
    totalRounds: 38,
    standings: [standing(USER_CLUB_ID, 90, 2, true), standing('rival', 80, 5)],
    allPlayerStats: {},
    cupPlayerStats: {},
    uclPlayerStats: {},
    cup: null,
    ucl: null,
    awakenedPlayers: {},
  };
  return {
    bundle,
    result: evaluateStoryChecklist({
      storyMode: hydrated.runtimeState,
      season: { ...base, ...season } as unknown as SeasonState,
      starters: hydrated.userStarters,
      bench: hydrated.userBench,
    }),
  };
}

describe('v12.72.0 away goals in the story-era Champions League', () => {
  it('1. 18-19 Tottenham: City 4-3 (agg 4-4) and Ajax 2-3 (agg 3-3) go through on away goals; with the rule off both go to extra time', () => {
    // Leg 2 at the Etihad: City were beaten 1-0 in London, City 4-3 Spurs.
    const city = { aggHomeBefore: 0, aggAwayBefore: 1, homeGoals: 4, awayGoals: 3 };
    expect(resolveTwoLegLeader({ ...city, awayGoalsRule: true })).toBe('away');
    expect(isDecidedByAwayGoals({ ...city, awayGoalsRule: true })).toBe(true);
    expect(resolveTwoLegLeader(city)).toBeNull();
    expect(isTwoLegTieLevel(city)).toBe(true);
    // Leg 2 in Amsterdam: Ajax won 1-0 in London, Ajax 2-3 Spurs.
    const ajax = { aggHomeBefore: 1, aggAwayBefore: 0, homeGoals: 2, awayGoals: 3 };
    expect(resolveTwoLegLeader({ ...ajax, awayGoalsRule: true })).toBe('away');
    expect(isTwoLegTieLevel({ ...ajax, awayGoalsRule: true })).toBe(false);
    // 1-1, 1-1: level on aggregate and on away goals -> extra time even under the rule.
    const level = { aggHomeBefore: 1, aggAwayBefore: 1, homeGoals: 1, awayGoals: 1, awayGoalsRule: true };
    expect(resolveTwoLegLeader(level)).toBeNull();
    expect(isTwoLegTieLevel(level)).toBe(true);
    expect(isDecidedByAwayGoals(level)).toBe(false);
    // An aggregate win is an aggregate win, rule or not.
    expect(resolveTwoLegLeader({ aggHomeBefore: 2, aggAwayBefore: 0, homeGoals: 0, awayGoals: 1, awayGoalsRule: true })).toBe('home');
    expect(isDecidedByAwayGoals({ aggHomeBefore: 2, aggAwayBefore: 0, homeGoals: 0, awayGoals: 1, awayGoalsRule: true })).toBe(false);
  });

  it('2. the rule belongs to seasons before 2021-22 only', () => {
    expect(isAwayGoalsEraSeasonLabel('03-04 UCL')).toBe(true);
    expect(isAwayGoalsEraSeasonLabel('18-19')).toBe(true);
    expect(isAwayGoalsEraSeasonLabel('20-21 UCL')).toBe(true);
    expect(isAwayGoalsEraSeasonLabel('21-22')).toBe(false);
    expect(isAwayGoalsEraSeasonLabel('23-24 UCL')).toBe(false);
    expect(isAwayGoalsEraSeasonLabel(null)).toBe(false);
    expect(isAwayGoalsEraSeasonLabel('UCL')).toBe(false);
  });

  it('3. the story R16 bracket of 07-08 carries the rule; the knockout and the screens read it', async () => {
    const bundle = await loadStoryScenarioBundle('0708_manutd');
    const hydrated = hydrateStoryScenarioBundle(bundle);
    const prepared = hydrated.uclR16Prepared!;
    const { ucl } = createStoryUclR16State({
      seasonLabel: prepared.seasonLabel,
      userClub: hydrated.userClub,
      userSquad: [...hydrated.userStarters, ...hydrated.userBench],
      clubs: prepared.clubs,
      aiRosters: prepared.aiRosters,
      pairings: prepared.pairings,
      originLabels: prepared.originLabels,
    });
    expect(ucl.awayGoalsRule).toBe(true);
  });

  it('4. extra time is skipped when away goals already decide the tie, and played when they do not', async () => {
    const bundle = await loadStoryScenarioBundle('0708_manutd');
    const hydrated = hydrateStoryScenarioBundle(bundle);
    const prepared = hydrated.uclR16Prepared!;
    const opp = prepared.clubs.find((c) => c.id !== hydrated.userClub.id && prepared.aiRosters[c.id]?.length)!;
    const oppRoster = prepared.aiRosters[opp.id];
    const fixture = { id: 'v1272-et', round: 1, homeTeamId: USER_CLUB_ID, awayTeamId: opp.id, played: false } as Fixture;
    const raw = simulateMatch(fixture, hydrated.userClub, opp, hydrated.userStarters, oppRoster, undefined, seeded(7));
    const base = { ...raw, homeGoals: 1, awayGoals: 1, homeGoals90: 1, awayGoals90: 1 };
    const common = {
      baseResult: base,
      homeClub: hydrated.userClub,
      awayClub: opp,
      homeRoster: hydrated.userStarters,
      awayRoster: oppRoster,
    };
    // First leg 0-0 away, 1-1 at home: the visitors' away goal wins the tie.
    const decided = simulateExtraTimeAndPenalties({ ...common, aggHomeBeforeMatch: 0, aggAwayBeforeMatch: 0, awayGoalsRule: true, rng: seeded(11) });
    expect(decided).toBe(base);
    expect(decided.extraTime).toBeUndefined();
    const noRule = simulateExtraTimeAndPenalties({ ...common, aggHomeBeforeMatch: 0, aggAwayBeforeMatch: 0, rng: seeded(11) });
    expect(noRule.extraTime).toBeDefined();
    // 1-1 then 1-1: nothing to split them -> extra time even under the rule.
    const level = simulateExtraTimeAndPenalties({ ...common, aggHomeBeforeMatch: 1, aggAwayBeforeMatch: 1, awayGoalsRule: true, rng: seeded(11) });
    expect(level.extraTime).toBeDefined();
    const winner = level.extraTime!.winnerTeamId;
    expect([USER_CLUB_ID, opp.id]).toContain(winner);
  });
});

describe('v12.72.0 star conditions that ask for a decision', () => {
  it('5. Leicester ★2 needs two of the trio awakened as well as Vardy\'s 20 league goals', async () => {
    const bundle = await loadStoryScenarioBundle('1516_leicester');
    const trio = bundle.missionTargets.leicesterTrioIds!;
    const vardy = bundle.missionTargets.vardyId!;
    expect(STORY_STAR_RULES.leicesterTrioAwakenMin).toBe(2);
    const one = await evalStory('1516_leicester', {
      allPlayerStats: { [vardy]: stats(vardy, 24, 6) },
      awakenedPlayers: awakened([trio[0]]),
    });
    expect(one.result.items[1].status).toBe('failed');
    expect(one.result.items[1].progressText).toContain('1/2');
    const two = await evalStory('1516_leicester', {
      allPlayerStats: { [vardy]: stats(vardy, 20, 6) },
      awakenedPlayers: awakened(trio.slice(0, 2)),
    });
    expect(two.result.items[1].status).toBe('achieved');
  });

  it('6. Tottenham ★2: DESK 100 league goals + assists (99 is not enough)', async () => {
    const bundle = await loadStoryScenarioBundle('1819_tottenham');
    const desk = bundle.missionTargets.deskIds!;
    const split = (total: number) => Object.fromEntries(desk.map((id, i) => [id, stats(id, i === 0 ? total - 3 * 10 : 10, 0)]));
    const short = await evalStory('1819_tottenham', { allPlayerStats: split(99) });
    expect(short.result.items[1].status).toBe('failed');
    expect(short.result.items[1].progressText).toBe('DESK 리그 공격P 99/100');
    const enough = await evalStory('1819_tottenham', { allPlayerStats: split(100) });
    expect(enough.result.items[1].status).toBe('achieved');
  });

  it('7. Arsenal ★2 is a title with three defeats at most; ★3 is the Invincibles or a league and Champions League double', async () => {
    const champ = (lost: number) => [standing(USER_CLUB_ID, 90, lost, true), standing('rival', 80, 6)];
    const uclWon = { stage: 'completed', completed: true, championTeamId: USER_CLUB_ID, userEliminatedAt: null, ties: { playoff: [], r16: [], qf: [], sf: [], final: [] } };
    const uclOut = { ...uclWon, championTeamId: 'che_0304', userEliminatedAt: 'qf' };
    const three = await evalStory('0304_arsenal', { standings: champ(3), ucl: uclOut as never });
    expect(three.result.items[1].status).toBe('achieved');
    expect(three.result.items[2].status).toBe('failed');
    const four = await evalStory('0304_arsenal', { standings: champ(4), ucl: uclOut as never });
    expect(four.result.items[1].status).toBe('failed');
    const unbeaten = await evalStory('0304_arsenal', { standings: champ(0), ucl: uclOut as never });
    expect(unbeaten.result.items[2].status).toBe('achieved');
    expect(unbeaten.result.items[2].progressText).toBe('38경기 무패 우승 달성!');
    const double = await evalStory('0304_arsenal', { standings: champ(4), ucl: uclWon as never });
    expect(double.result.items[1].status).toBe('failed');
    expect(double.result.items[2].status).toBe('achieved');
    expect(double.result.starsEarned).toBe(2);
    // Mid-season: a defeat does not end ★3 while the Champions League is still alive.
    const mid = await evalStory('0304_arsenal', {
      currentRound: 20,
      standings: [{ ...standing(USER_CLUB_ID, 45, 2, true), played: 20 }, { ...standing('rival', 40, 3), played: 20 }],
      ucl: { ...uclWon, completed: false, championTeamId: null, stage: 'qf' } as never,
    });
    expect(mid.result.items[2].status).toBe('in_progress');
  });

  it('8. Leverkusen ★2: two of the trio awakened; Inter ★2: the trio 90 and Milito 28', async () => {
    const lev = await loadStoryScenarioBundle('2324_leverkusen');
    const levTrio = lev.missionTargets.leverkusenTrioIds!;
    const wirtz = lev.missionTargets.wirtzId!;
    const levOne = await evalStory('2324_leverkusen', {
      totalRounds: 34,
      currentRound: 34,
      allPlayerStats: { [wirtz]: stats(wirtz, 11, 11) },
      awakenedPlayers: awakened([levTrio[0]]),
    });
    expect(levOne.result.items[1].status).toBe('failed');
    expect(levOne.result.items[1].progressText).toContain('1/2');
    const levTwo = await evalStory('2324_leverkusen', {
      totalRounds: 34,
      currentRound: 34,
      allPlayerStats: { [wirtz]: stats(wirtz, 11, 11) },
      awakenedPlayers: awakened(levTrio.slice(0, 2)),
    });
    expect(levTwo.result.items[1].status).toBe('achieved');

    const inter = await loadStoryScenarioBundle('0910_inter');
    const trio = inter.missionTargets.interTrioIds!;
    const milito = inter.missionTargets.militoId!;
    const others = trio.filter((id) => id !== milito);
    const line = (militoGoals: number, rest: number) => ({
      [milito]: stats(milito, militoGoals, 4),
      [others[0]]: stats(others[0], rest, 10),
      [others[1]]: stats(others[1], 10, rest),
    });
    const low = await evalStory('0910_inter', { allPlayerStats: line(27, 25) });
    expect(low.result.items[1].status).toBe('failed');
    const high = await evalStory('0910_inter', { allPlayerStats: line(28, 19) });
    expect(high.result.items[1].progressText).toBe('트리오 리그 공격P 90/90 · 밀리토 28/28골');
    expect(high.result.items[1].status).toBe('achieved');
  });

  it('9. the labels say what the checks count, and the difficulty follows the measured clears', () => {
    const label = (id: StoryScenarioId, star: 1 | 2 | 3) => getStoryScenarioMeta(id).checklist.find((c) => c.starIndex === star)!;
    expect(label('1516_leicester', 2).shortLabel).toBe('3인방 중 2명 각성 & 바디 20골+');
    expect(label('1819_tottenham', 2).shortLabel).toBe('DESK 합산 리그 공격P 100+');
    expect(label('0708_manutd', 2).shortLabel).toBe('박지성 각성 & 공격P 20+');
    expect(label('0304_arsenal', 2).shortLabel).toBe('3패 이하 리그 우승');
    expect(label('0304_arsenal', 3).shortLabel).toBe('무패 우승 또는 리그·UCL 더블');
    expect(label('2324_leverkusen', 2).shortLabel).toContain('2명 각성');
    expect(label('0910_inter', 2).shortLabel).toBe('트리오 공격P 90+ & 밀리토 28골+');
    expect(label('0708_manutd', 3).shortLabel).toBe('박지성 시즌 베스트 XI 선정');
    // the ids stay the same, so the collection keeps old records
    expect(label('1819_tottenham', 2).id).toBe('tot_desk_60');
    expect(label('0304_arsenal', 2).id).toBe('ars_invincible');
    expect(label('0304_arsenal', 3).id).toBe('ars_invincible_ucl');
    const difficulty = Object.fromEntries(STORY_SCENARIOS.map((s) => [s.id, s.difficulty]));
    expect(difficulty).toEqual({
      '1516_leicester': '극한',
      '0708_manutd': '어려움',
      '1819_tottenham': '극한',
      '0304_arsenal': '어려움',
      '1314_atletico': '어려움',
      '2324_leverkusen': '어려움',
      '0910_inter': '도전',
    });
    expect(getStoryScenarioMeta('1819_tottenham').introSlides.map((s) => s.narrative).join('\n')).not.toMatch(/공격포인트 (60|90)\+/);
  });
});

describe('v12.72.0 the story collection and the hub', () => {
  it('10. the hub lights the stars that were won, not the first N; old records still count', () => {
    const checklist = getStoryScenarioMeta('1516_leicester').checklist;
    const star2Id = checklist.find((c) => c.starIndex === 2)!.id;
    expect([...getStoryCollectedStarIndexes({ bestStars: 1, achievedChecklistIds: [star2Id] }, checklist)]).toEqual([2]);
    expect([...getStoryCollectedStarIndexes({ bestStars: 2, achievedChecklistIds: [] }, checklist)].sort()).toEqual([1, 2]);
    expect(getStoryCollectedStarIndexes(undefined, checklist).size).toBe(0);
    const all = checklist.map((c) => c.id);
    const codex = {
      version: 1,
      records: {
        '1516_leicester': { scenarioId: '1516_leicester', bestStars: 2, achievedChecklistIds: all, clearCount: 2, attempts: 3, lastPlayedAt: '' },
        '0708_manutd': { scenarioId: '0708_manutd', bestStars: 1, achievedChecklistIds: [], clearCount: 1, attempts: 1, lastPlayedAt: '' },
      },
    } as unknown as StoryCodexStorage;
    expect(getTotalStoryStars(codex)).toBe(4);
    expect(storyHubSrc).toContain('collectedStars.has(idx)');
  });

  it('11. the hub lists the seasons in order, and shows no ages', () => {
    expect(storyHubSrc).toContain('STORY_SCENARIOS_CHRONOLOGICAL.map(');
    const ordered = [...STORY_SCENARIOS].sort((a, b) => Number.parseInt(a.seasonLabel, 10) - Number.parseInt(b.seasonLabel, 10)).map((s) => s.id);
    expect(ordered).toEqual(['0304_arsenal', '0708_manutd', '0910_inter', '1314_atletico', '1516_leicester', '1819_tottenham', '2324_leverkusen']);
  });

  it('12. the checklist says "개막 전" before a ball is kicked, and "최종" once the league is over', async () => {
    const pre = await evalStory('1516_leicester', {
      currentRound: 0,
      standings: [{ ...standing('ars_1516', 0, 0), played: 0 }, { ...standing(USER_CLUB_ID, 0, 0, true), played: 0 }],
    });
    const preText = pre.result.items.map((i) => i.progressText).join(' | ');
    expect(preText).toContain('개막 전');
    expect(preText).not.toMatch(/현재 \d+위/);
    const end = await evalStory('1516_leicester', { standings: [standing('ars_1516', 88, 4), standing(USER_CLUB_ID, 84, 4, true)] });
    expect(end.result.items.map((i) => i.progressText).join(' | ')).toContain('최종 2위');
  });

  it('13. each scenario knows the real league finish it is measured against', () => {
    const record = Object.fromEntries(STORY_SCENARIOS.map((s) => [s.id, s.historicalLeagueRecord]));
    expect(record).toEqual({
      '1516_leicester': { rank: 1, points: 81 },
      '0708_manutd': { rank: 1, points: 87 },
      '1819_tottenham': { rank: 4, points: 71 },
      '0304_arsenal': { rank: 1, points: 90 },
      '1314_atletico': { rank: 1, points: 90 },
      '2324_leverkusen': { rank: 1, points: 90 },
      '0910_inter': { rank: 1, points: 82 },
    });
    expect(seasonSummarySrc).toContain('실제 역사 비교');
  });
});

describe('v12.72.0 the story squad and screens', () => {
  it('14. quick select keeps Park Ji-sung, the awakening focus, in the XI', async () => {
    const bundle = await loadStoryScenarioBundle('0708_manutd');
    const parkId = bundle.missionTargets.parkId!;
    const setup = gameReducer({} as GameState, { type: 'ENTER_STORY_SETUP', payload: { bundle } });
    expect(setup.storyMode?.awakeningFocusPlayerIds ?? []).toContain(parkId);
    const optimized = gameReducer(setup, { type: 'AUTO_OPTIMIZE_LINEUP' });
    expect(optimized.starters.filter(Boolean).map((p) => p!.id)).toContain(parkId);
    expect(optimized.starters.filter(Boolean)).toHaveLength(11);
    // the preference is a weight, not a lock: a reserve keeper far below the No.1 stays on the bench
    const benchGk = setup.bench.find((p) => p?.position === 'GK')!;
    const firstGk = optimized.starters.find((p) => p?.position === 'GK')!;
    expect(firstGk.ovr - benchGk.ovr).toBeGreaterThan(8);
    const weighted = optimizeBestLineup(setup.starters, setup.bench, setup.formation, setup.defaultTactic, null, setup.userClub.name, {
      preferStartIds: new Set([benchGk.id]),
    });
    expect(weighted.starters.find((p) => p?.position === 'GK')?.id).toBe(firstGk.id);
  });

  it('15. ages are shown only when the data has them; story text before kickoff and in a closed window', () => {
    expect(formatKnownPlayerAge({ age: undefined })).toBeNull();
    expect(formatKnownPlayerAge({ age: 33.4 })).toBe('33세');
    expect(formatKnownPlayerAge({ age: 61 })).toBe('45세');
    expect(transferMarketSrc).toContain('formatKnownPlayerAge(');
    expect(transferMarketSrc).not.toMatch(/getPlayerAge\([^)]*\)\}세/);
    expect(seasonDashboardSrc).not.toMatch(/!state\.storyMode && [^\n]*monthlyAward/);
  });

  it('16. the setup screen shows what each manager trait does and keeps the start button within thumb reach', () => {
    expect(storySetupSrc).toContain('id="story-start-season-btn-mobile"');
    expect(storySetupSrc).toMatch(/lg:hidden/);
    expect(storySetupSrc).not.toMatch(/backdrop-blur|zoom:/);
  });

  it('17. kits and names match the real season', async () => {
    const tot = await loadStoryScenarioBundle('1819_tottenham');
    const spurs = tot.domesticClubs.find((c) => c.id === 'tot_1819')!;
    expect([spurs.primaryColor.toUpperCase(), spurs.secondaryColor.toUpperCase()]).toEqual(['#FFFFFF', '#132257']);
    expect(JSON.stringify(tot)).not.toContain('더마레이');
    const lei = await loadStoryScenarioBundle('1516_leicester');
    const spurs1516 = lei.domesticClubs.find((c) => c.id === 'tot_1516')!;
    expect(spurs1516.primaryColor.toUpperCase()).toBe('#FFFFFF');
    const inter = await loadStoryScenarioBundle('0910_inter');
    const extra = Object.fromEntries((inter.uclR16ExtraClubs ?? []).map((c) => [c.id, c.leagueId]));
    expect(extra.bdx_0910).toBe('ligue1');
    expect(extra.vfb_0910).toBe('bundesliga');
    expect(getStoryScenarioMeta('1819_tottenham').clubProfile.primaryColor.toUpperCase()).toBe('#FFFFFF');
  });
});

describe('v12.72.0 release', () => {
  it('18. patch notes, What\'s New window, guide and tutorial card', () => {
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.72.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.71.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    expect(whatsNewSrc.includes('version="v12.72.0"')).toBe(isInReleaseWindow('v12.72.0'));
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.67.0"'); // rolled off with v12.72.0
    const note = [PATCH_NOTES[idx].codename, PATCH_NOTES[idx].summary, ...PATCH_NOTES[idx].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b/);
    for (const label of ['원정 다득점', '별', '난이도', '스토리']) expect(note).toContain(label);
    expect(systemGuideSrc).toContain('원정 다득점 · 별 조건 재조정 (v12.72)');
    const card = tutorialSrc.slice(
      tutorialSrc.indexOf('v12.72.0: 원정 다득점'),
      tutorialSrc.indexOf('v12.71.0: 편을 아는 관중'),
    );
    expect(card.length).toBeGreaterThan(300);
    expect(card).toMatch(/sm:col-span-6/);
    expect(card).not.toMatch(/\bAI\b|봇|컴퓨터/);
  });
});
