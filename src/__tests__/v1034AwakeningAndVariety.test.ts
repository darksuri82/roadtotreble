import { describe, expect, it } from 'vitest';
import { SCENE_META } from '../components/common/PixelEventSceneBanner';
import { WHATS_NEW_HIGHLIGHT_RANGE } from '../components/common/WhatsNewModal';
import {
  ALL_MANAGER_EVENTS,
  resolveManagerEventSceneId,
} from '../data/managerEvents';
import { LOCKER_ROOM_EVENTS } from '../data/managerEventsLocker';
import { PRESS_CONFERENCE_EVENTS } from '../data/managerEventsPress';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  AWAKENING_FULL_SYNERGY_MIN_LINES,
  AWAKENING_MAX_GAIN,
  computeAwakeningCandidateProbability,
  evaluateFocusedDevConditionStatus,
  evaluatePostMatchAwakening,
  FOCUSED_DEVELOPMENT_MAX_OVR,
  getAwakeningExpectedGainRange,
  isEligibleForFocusedDevelopment,
  isValidAwakeningRecord,
  rollAwakeningOvrGain,
} from '../engine/awakeningEngine';
import { USER_CLUB_ID } from '../engine/matchEngine';
import {
  generateCompactTeamIntro,
  generateSoloSeasonTeamStory,
} from '../engine/teamStoryEngine';
import type { ManagerEventSceneId } from '../types/condition';
import type { PlayerSlotSynergy } from '../types/game';
import type { Club, MatchResult, PlayerSeasonStats, StandingRow } from '../types/league';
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
    id: overrides.id ?? 'p-test',
    name: overrides.name ?? 'Test Gem',
    nationality: 'England',
    nationalityCode: 'ENG',
    club: 'Test FC',
    leagueId: 'epl',
    position: 'MF',
    mainPositions: ['CM'],
    secondaryPositions: ['CDM'],
    ovr: 80,
    att: 78,
    mid: 82,
    def: 76,
    stamina: 85,
    playstyles: ['box_to_box'],
    scoutNote: '테스트 유망주',
    isLegend: false,
    ...overrides,
  };
}

function makeSynergy(
  playerId: string,
  lineCount: number,
  slotIndex = 6,
): PlayerSlotSynergy {
  const neighborBonus = lineCount >= 8 ? 3 : lineCount >= 4 ? 2 : lineCount >= 2 ? 1 : 0;
  return {
    slotIndex,
    playerId,
    neighborBonus,
    managerBonus: 1,
    totalBonus: neighborBonus + 1,
    lineCount,
    baseEffectiveOvr: 80,
    effectiveOvrWithSynergy: 80 + neighborBonus + 1,
    reasons: [],
  };
}

describe('v10.3.4 Awakening Rebalance, +10 Low-OVR Jackpot, Late-80s Hard Dev & Content Variety', () => {
  it('1) sharply suppresses awakening probability, cultivation pace, and premonition ignition under 4 synergy lines', () => {
    expect(AWAKENING_FULL_SYNERGY_MIN_LINES).toBe(4);
    const p = makePlayer({ id: 'gem-80', ovr: 80, position: 'MF', mainPositions: ['CM'] });
    const stats: PlayerSeasonStats = {
      playerId: p.id,
      playerName: p.name,
      teamId: USER_CLUB_ID,
      teamName: 'Test FC',
      teamShortName: 'TFC',
      teamPrimaryColor: '#10b981',
      teamSecondaryColor: '#0f172a',
      isUserTeam: true,
      isLegend: false,
      position: 'MF',
      mainPositions: ['CM'],
      ovr: 80,
      appearances: 14,
      starts: 14,
      subAppearances: 0,
      minutesPlayed: 1260,
      goals: 4,
      assists: 6,
      xgSum: 3.5,
      cleanSheets: 4,
      momCount: 2,
      ratingSum: 14 * 7.5,
      avgRating: 7.5,
      positionCounts: { CM: 14 },
    };

    const evalAt = (lines: number) =>
      computeAwakeningCandidateProbability({
        player: p,
        rating: 7.8,
        goals: 1,
        assists: 0,
        minutes: 90,
        cleanSheet: false,
        seasonStats: stats,
        synergy: makeSynergy(p.id, lines),
        hasSynergyContext: true,
        managerTraitId: 'midfield_maestro',
        positionPenalty: 0,
        teamCountMult: 1.0,
        coachMult: 1.0,
      });

    const p0 = evalAt(0).finalProb;
    const p2 = evalAt(2).finalProb;
    const p3 = evalAt(3).finalProb;
    const p4 = evalAt(4).finalProb;
    const p8 = evalAt(8).finalProb;

    // Under 4 lines must be strictly and substantially lower than 4+ lines
    expect(p0).toBeLessThan(p2);
    expect(p2).toBeLessThan(p3);
    expect(p3).toBeLessThan(p4 * 0.65);
    expect(p4).toBeLessThanOrEqual(p8);

    // Cultivation pace under 4 lines vs 4+ lines
    const starters: (Player | null)[] = Array(11).fill(null);
    starters[6] = p; // 4-3-3 CM slot
    const runStep = (lines: number) =>
      evaluatePostMatchAwakening({
        starters,
        bench: [],
        formation: '4-3-3',
        matchPlayedNumber: 12,
        round: 12,
        competition: 'league',
        ratingsByPlayerId: { [p.id]: 7.6 },
        goalsByPlayerId: { [p.id]: 1 },
        assistsByPlayerId: {},
        minutesByPlayerId: { [p.id]: 90 },
        cleanSheet: false,
        allPlayerStats: { [p.id]: stats },
        slotSynergies: { 6: makeSynergy(p.id, lines, 6) },
        managerTraitId: 'midfield_maestro',
        focusedPlayerIds: [p.id],
        awakeningProgressByPlayerId: { [p.id]: 20 },
        rng: () => 0.99,
      });

    const prog0 = runStep(0).nextProgressByPlayerId?.[p.id] ?? 20;
    const prog2 = runStep(2).nextProgressByPlayerId?.[p.id] ?? 20;
    const prog4 = runStep(4).nextProgressByPlayerId?.[p.id] ?? 20;
    expect(prog0 - 20).toBeLessThan(prog2 - 20);
    expect(prog2 - 20).toBeLessThan(prog4 - 20);
  });

  it('2) allows late-80s (OVR 85..89) in focused development but heavily attenuates their cultivation & ignition', () => {
    expect(FOCUSED_DEVELOPMENT_MAX_OVR).toBe(89);
    const p80 = makePlayer({ id: 'p80', ovr: 80, mainPositions: ['CM'] });
    const p86 = makePlayer({ id: 'p86', ovr: 86, mainPositions: ['CM'] });
    const p89 = makePlayer({ id: 'p89', ovr: 89, mainPositions: ['CM'] });
    const p90 = makePlayer({ id: 'p90', ovr: 90, mainPositions: ['CM'] });

    expect(isEligibleForFocusedDevelopment(p86)).toBe(true);
    expect(isEligibleForFocusedDevelopment(p89)).toBe(true);
    expect(isEligibleForFocusedDevelopment(p90)).toBe(false);

    // Condition status flags hard mode for 85..89
    const status86 = evaluateFocusedDevConditionStatus({
      player: p86,
      slotIndex: 6,
      formation: '4-3-3',
      slotSynergy: makeSynergy(p86.id, 6, 6),
      managerTraitId: 'midfield_maestro',
      seasonAvgRating: 7.4,
    });
    expect(status86.isHighOvrHardMode).toBe(true);
    expect(status86.paceLabel).toBe('OVR이 높아 육성 느림');

    const status89 = evaluateFocusedDevConditionStatus({
      player: p89,
      slotIndex: 6,
      formation: '4-3-3',
      slotSynergy: makeSynergy(p89.id, 6, 6),
      managerTraitId: 'midfield_maestro',
      seasonAvgRating: 7.4,
    });
    expect(status89.isHighOvrHardMode).toBe(true);
    expect(status89.paceLabel).toBe('육성 거의 안 됨');

    // Compare single-match cultivation delta under identical strong 6-line setup
    const testDelta = (player: Player) => {
      const starters: (Player | null)[] = Array(11).fill(null);
      starters[6] = player;
      const res = evaluatePostMatchAwakening({
        starters,
        bench: [],
        formation: '4-3-3',
        matchPlayedNumber: 12,
        round: 12,
        competition: 'league',
        ratingsByPlayerId: { [player.id]: 7.8 },
        goalsByPlayerId: { [player.id]: 1 },
        assistsByPlayerId: {},
        minutesByPlayerId: { [player.id]: 90 },
        cleanSheet: false,
        allPlayerStats: {},
        slotSynergies: { 6: makeSynergy(player.id, 6, 6) },
        managerTraitId: 'midfield_maestro',
        focusedPlayerIds: [player.id],
        awakeningProgressByPlayerId: { [player.id]: 10 },
        rng: () => 0.99,
      });
      return (res.nextProgressByPlayerId?.[player.id] ?? 10) - 10;
    };

    const d80 = testDelta(p80);
    const d86 = testDelta(p86);
    const d89 = testDelta(p89);
    expect(d86).toBeLessThan(d80 * 0.55);
    expect(d89).toBeLessThanOrEqual(3);
    expect(d89).toBeLessThan(d86);

    // Premonition ignition for 89 OVR must fail at rng = 0.15 where an 80 OVR easily ignites
    const testIgnite = (player: Player, roll: number) => {
      const starters: (Player | null)[] = Array(11).fill(null);
      starters[6] = player;
      return evaluatePostMatchAwakening({
        starters,
        bench: [],
        formation: '4-3-3',
        matchPlayedNumber: 20,
        round: 20,
        competition: 'league',
        ratingsByPlayerId: { [player.id]: 8.5 },
        goalsByPlayerId: { [player.id]: 2 },
        assistsByPlayerId: {},
        minutesByPlayerId: { [player.id]: 90 },
        cleanSheet: false,
        momPlayerId: player.id,
        isStrongOpponent: true,
        allPlayerStats: {},
        slotSynergies: { 6: makeSynergy(player.id, 6, 6) },
        managerTraitId: 'midfield_maestro',
        focusedPlayerIds: [player.id],
        existingPremonitions: {
          [player.id]: {
            playerId: player.id,
            playerName: player.name,
            triggeredRound: 18,
            competition: 'league',
            progressScore: 100,
            hintText: 'test',
          },
        },
        rng: () => roll,
      }).triggered;
    };

    expect(testIgnite(p80, 0.2)).toBe(true);
    expect(testIgnite(p89, 0.2)).toBe(false);
  });

  it('3) supports rare +9/+10 awakening jackpots for low-OVR (<=79) and expanded early-80s (80..83) upside while blocking inflated gains', () => {
    expect(AWAKENING_MAX_GAIN).toBe(10);
    expect(getAwakeningExpectedGainRange(74)).toEqual({ min: 6, max: 10 });
    expect(getAwakeningExpectedGainRange(78)).toEqual({ min: 5, max: 10 });
    expect(getAwakeningExpectedGainRange(81)).toEqual({ min: 4, max: 9 });
    expect(getAwakeningExpectedGainRange(82)).toEqual({ min: 3, max: 7 });
    expect(getAwakeningExpectedGainRange(84)).toEqual({ min: 3, max: 6 });

    const rng = makeSeededRng(10342026);
    const TRIALS = 4000;
    let count10_75 = 0;
    let count9_75 = 0;
    let count10_78 = 0;
    let count8Plus_81 = 0;
    let count7_82 = 0;
    for (let i = 0; i < TRIALS; i += 1) {
      const g75 = rollAwakeningOvrGain(75, rng);
      expect(g75).toBeGreaterThanOrEqual(6);
      expect(g75).toBeLessThanOrEqual(10);
      if (g75 === 10) count10_75 += 1;
      if (g75 === 9) count9_75 += 1;

      const g78 = rollAwakeningOvrGain(78, rng);
      expect(g78).toBeGreaterThanOrEqual(5);
      expect(g78).toBeLessThanOrEqual(10);
      if (g78 === 10) count10_78 += 1;

      const g81 = rollAwakeningOvrGain(81, rng);
      expect(g81).toBeGreaterThanOrEqual(4);
      expect(g81).toBeLessThanOrEqual(9);
      if (g81 >= 8) count8Plus_81 += 1;

      const g82 = rollAwakeningOvrGain(82, rng);
      expect(g82).toBeGreaterThanOrEqual(3);
      expect(g82).toBeLessThanOrEqual(7);
      if (g82 === 7) count7_82 += 1;
    }

    // Rare but genuinely possible: ~4% for <=76, ~1.5% for 77..79
    expect(count10_75).toBeGreaterThan(80);
    expect(count10_75).toBeLessThan(260);
    expect(count9_75).toBeGreaterThan(150);
    expect(count10_78).toBeGreaterThan(20);
    expect(count10_78).toBeLessThan(120);
    // Early-80s upside: 80..81 hits +8/+9 (~10%), 82..83 hits +7 (~7%)
    expect(count8Plus_81).toBeGreaterThan(250);
    expect(count7_82).toBeGreaterThan(160);

    // Even low-OVR (75) players require 4+ synergy lines for reliable awakening odds
    const p75 = makePlayer({ id: 'p75-syn', ovr: 75 });
    const eval75_2lines = computeAwakeningCandidateProbability({
      player: p75,
      rating: 7.7,
      goals: 1,
      assists: 0,
      minutes: 90,
      cleanSheet: false,
      synergy: makeSynergy(p75.id, 2),
      hasSynergyContext: true,
      managerTraitId: 'midfield_maestro',
      positionPenalty: 0,
      teamCountMult: 1,
      coachMult: 1,
    });
    const eval75_4lines = computeAwakeningCandidateProbability({
      player: p75,
      rating: 7.7,
      goals: 1,
      assists: 0,
      minutes: 90,
      cleanSheet: false,
      synergy: makeSynergy(p75.id, 4),
      hasSynergyContext: true,
      managerTraitId: 'midfield_maestro',
      positionPenalty: 0,
      teamCountMult: 1,
      coachMult: 1,
    });
    expect(eval75_2lines.finalProb).toBeLessThan(eval75_4lines.finalProb * 0.45);

    // Anti-cheat validation: +10 legal for OVR 75, +9 legal for OVR 81, +10 illegal for OVR 82
    expect(
      isValidAwakeningRecord(
        { ovr: 75, isLegend: false },
        { originalOvr: 75, ovrGain: 10, round: 14, competition: 'league', statDeltas: [] },
      ),
    ).toBe(true);
    expect(
      isValidAwakeningRecord(
        { ovr: 81, isLegend: false },
        { originalOvr: 81, ovrGain: 9, round: 14, competition: 'league', statDeltas: [] },
      ),
    ).toBe(true);
    expect(
      isValidAwakeningRecord(
        { ovr: 82, isLegend: false },
        { originalOvr: 82, ovrGain: 10, round: 14, competition: 'league', statDeltas: [] },
      ),
    ).toBe(false);
    expect(
      isValidAwakeningRecord(
        { ovr: 86, isLegend: false },
        { originalOvr: 86, ovrGain: 6, round: 14, competition: 'league', statDeltas: [] },
      ),
    ).toBe(false);
  });

  it('4) provides 100 unique manager events across 22 press/locker pixel-art scenes (30 total) and diverse team descriptions & story chapters', () => {
    expect(PRESS_CONFERENCE_EVENTS.length).toBe(50);
    expect(LOCKER_ROOM_EVENTS.length).toBe(50);
    expect(ALL_MANAGER_EVENTS.length).toBe(100);
    expect(Object.keys(SCENE_META).length).toBe(30);

    const mappedScenes = new Set<ManagerEventSceneId>();
    for (const ev of ALL_MANAGER_EVENTS) {
      mappedScenes.add(resolveManagerEventSceneId({ template: ev }));
    }
    expect(mappedScenes.size).toBe(22);

    // Team description diversity across new archetypes
    const introRebound = generateCompactTeamIntro({
      clubName: 'FC 오뚝이',
      managerTraitId: 'halftime_wizard',
      formation: '4-2-3-1',
      tactic: 'balanced',
      baseAvgOvr: 82.0,
      chemistry: 80,
      leagueName: '프리미어리그',
      finalRank: 3,
      leaguePoints: 76,
      leaguePlayed: 38,
      hasCrisisRebound: true,
    });
    const introChem = generateCompactTeamIntro({
      clubName: 'FC 하모니',
      managerTraitId: 'tiki_taka',
      formation: '4-3-3',
      tactic: 'possession',
      baseAvgOvr: 83.0,
      effectiveOvr: 86.2,
      chemistry: 96,
      leagueName: '라리가',
      finalRank: 1,
      leaguePoints: 90,
      leaguePlayed: 38,
    });
    const introBench = generateCompactTeamIntro({
      clubName: 'FC 로테이션',
      managerTraitId: 'super_sub',
      formation: '3-5-2',
      tactic: 'gegenpressing',
      baseAvgOvr: 83.5,
      chemistry: 82,
      leagueName: '분데스리가',
      finalRank: 2,
      leaguePoints: 75,
      leaguePlayed: 34,
      rotationBenchContributors: 5,
    });
    expect(new Set([introRebound, introChem, introBench]).size).toBe(3);

    // Team story captures Clean Sheet Run, Late-Goal Thriller, and Mega-Awakening (+10)
    const oppClub: Club = {
      id: 'rival-fc',
      name: '라이벌 FC',
      shortName: 'RIV',
      primaryColor: '#ef4444',
      secondaryColor: '#ffffff',
      pattern: 'solid',
      att: 82,
      mid: 82,
      def: 82,
      formation: '4-3-3',
      defaultTactic: 'balanced',
      topScorers: ['상대 공격수', '상대 윙어', '상대 미드필더'],
    };
    const megaHero = makePlayer({
      id: 'mega-gem',
      name: '기적 원석',
      ovr: 85,
      awakening: {
        originalOvr: 75,
        ovrGain: 10,
        round: 14,
        competition: 'league',
        statDeltas: [],
      },
    });

    const mkMatch = (round: number, ug: number, og: number, lateMin?: number): MatchResult => ({
      fixtureId: `fx-${round}`,
      round,
      competition: 'league',
      homeTeamId: USER_CLUB_ID,
      awayTeamId: oppClub.id,
      homeGoals: ug,
      awayGoals: og,
      halftimeHomeGoals: lateMin ? 0 : ug,
      halftimeAwayGoals: lateMin ? 0 : og,
      homeXg: ug + 0.3,
      awayXg: og + 0.2,
      homePossession: 55,
      homeShots: 14,
      awayShots: 6,
      homeShotsOnTarget: 6,
      awayShotsOnTarget: 2,
      homeTactic: 'balanced',
      awayTactic: 'balanced',
      homeFormation: '4-3-3',
      awayFormation: '4-3-3',
      homeTacticBonus: 0,
      awayTacticBonus: 0,
      events: lateMin
        ? [
            {
              minute: lateMin,
              half: 2,
              type: 'goal',
              teamId: USER_CLUB_ID,
              scorerId: megaHero.id,
              scorerName: megaHero.name,
              description: '극장 결승골!',
            },
          ]
        : [],
      playerRatings: [],
      momPlayerId: megaHero.id,
      momPlayerName: megaHero.name,
      momRating: 8.2,
    });

    const history: MatchResult[] = [
      mkMatch(1, 2, 1),
      mkMatch(2, 2, 0),
      mkMatch(3, 1, 0),
      mkMatch(4, 3, 0),
      mkMatch(5, 2, 0),
      mkMatch(6, 1, 0, 89),
    ];
    const standings: StandingRow[] = [
      {
        teamId: USER_CLUB_ID,
        teamName: 'FC 기적',
        shortName: 'MIR',
        primaryColor: '#10b981',
        secondaryColor: '#ffffff',
        isUser: true,
        played: 6,
        won: 6,
        drawn: 0,
        lost: 0,
        goalsFor: 11,
        goalsAgainst: 1,
        goalDifference: 10,
        points: 18,
        form: ['W', 'W', 'W', 'W', 'W'],
      },
    ];

    const storyOf = (userMatchHistory: MatchResult[]) => generateSoloSeasonTeamStory({
      userClubName: 'FC 기적',
      managerName: '김명장',
      managerRating: 82,
      managerTraitId: 'midfield_maestro',
      formation: '4-3-3',
      tactic: 'balanced',
      baseAvgOvr: 82,
      effectiveOvr: 85,
      chemistry: 90,
      leagueName: '프리미어리그',
      totalRounds: 38,
      standings,
      clubs: [oppClub],
      fixtures: [],
      userMatchHistory,
      userCupMatchHistory: [],
      userUclMatchHistory: [],
      cup: null,
      ucl: null,
      starters: [megaHero],
      bench: [],
      combinedStatsMap: {},
    });
    const story = storyOf(history);

    expect(story.highlights.some((h) => h.tag === '대각성')).toBe(true);
    expect(story.highlights.some((h) => h.tag === '무실점 행진')).toBe(true);
    expect(story.highlights.some((h) => h.tag === '극장골')).toBe(true);

    // v15.7: 2-0 up after 88 minutes and a goal back: the first goal won it, so no late winner is told
    const lateSecond = mkMatch(6, 2, 1, 88);
    lateSecond.events = [
      { ...lateSecond.events[0], minute: 30, half: 1 },
      lateSecond.events[0],
      { ...lateSecond.events[0], minute: 90, teamId: oppClub.id, scorerId: 'opp', scorerName: '상대' },
    ];
    expect(storyOf([...history.slice(0, 5), lateSecond]).highlights.some((h) => h.tag === '극장골')).toBe(false);

    // Release version sync (the version itself moves with every release; only the sync is pinned)
    expect(PATCH_NOTES[0].version).toBe(CURRENT_APP_VERSION);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toContain(CURRENT_APP_VERSION);
  });
});
