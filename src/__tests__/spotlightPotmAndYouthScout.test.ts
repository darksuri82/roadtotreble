import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AcademyPanel } from '../components/common/AcademyPanel';
import { applyAwakeningToPlayer } from '../engine/awakeningEngine';
import {
  buildSpotlightPostMatchSummary,
  computeGambitMatchModifiers,
  evaluateBigMatchSpotlight,
  recordCompletedSpotlightMatch,
  shouldBlockSkipForSpotlight,
} from '../engine/bigMatchSpotlightEngine';
import { resolveActiveBlockingModal } from '../engine/blockingModalGate';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import {
  evaluatePlayerOffseasonEvolution,
  getPlayerBasePotentialCap,
  getPlayerPotentialCap,
} from '../engine/dynastyAgingEngine';
import { USER_CLUB_ID } from '../engine/matchEngine';
import {
  applyPotmHotStreakToPlayers,
  decrementPotmHotStreaks,
  evaluateMonthlyAwards,
  getMonthlyAwardRounds,
  POTM_HOT_STREAK_MATCHES,
} from '../engine/monthlyAwardsEngine';
import {
  ACADEMY_CROWN_MAX_POTENTIAL,
  ACADEMY_CROWN_MIN_POTENTIAL,
  ACADEMY_MAX_OPENING_OVR,
  ACADEMY_MIN_OPENING_OVR,
  ACADEMY_STANDARD_MAX_POTENTIAL,
  ACADEMY_STANDARD_MIN_POTENTIAL,
  evaluateHomegrownYouthMatchExp,
  evaluateMidseasonAcademyGrowth,
  evaluateOffseasonAcademyGrowthAndRefill,
  generateOpeningAcademyYouth,
  getYouthScoutReport,
  refillAcademyYouthToThree,
} from '../engine/youthAcademyEngine';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import { createInitialState, GameProvider, gameReducer } from '../store/GameContext';
import type { GameState } from '../types/game';
import type { Club, Fixture, PlayerSeasonStats, StandingRow } from '../types/league';
import type { Player } from '../types/player';

function makeSeededRng(seedStart: number): () => number {
  let s = seedStart >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildDraftedCareerState(): GameState {
  let st = createInitialState();
  st = gameReducer(st, { type: 'START_NEW_CAREER' });
  st = gameReducer(st, { type: 'PROCEED_TO_MANAGER_ROULETTE' });
  st = gameReducer(st, {
    type: 'SELECT_MANAGER_TRAIT',
    payload: { traitId: MANAGER_TRAIT_LIST[0].id },
  });
  st = gameReducer(st, { type: 'CONFIRM_MANAGER_TRAIT' });
  st = gameReducer(st, { type: 'AUTO_COMPLETE_DRAFT' });
  st = gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
  return st;
}

describe('v12.15.0 / v12.15.1: Youth Scout Realism (up to 95 Yamal), Awakening Limit-Break, Big-Match Spotlight & Gambits, Monthly POTM/MOTM', () => {
  it('1) Youth opening 300-class distribution enforces 0 multi-crown classes, 20~42% crown class rate, 88~95 generational pyramid (max 95), and realistic standard/promising spread', () => {
    const rng = makeSeededRng(20261215);
    const totalClasses = 300;
    let classesWithOneCrown = 0;
    let classesWithMultiCrown = 0;
    let countStandard = 0; // <= 84
    let countPromising = 0; // 85..87
    let countCrown = 0; // 88..95
    let countGenerational92Plus = 0; // 92..95 (Yamal tier)
    let countOver95 = 0;

    for (let i = 0; i < totalClasses; i += 1) {
      const batch = generateOpeningAcademyYouth({
        leagueId: 'epl',
        userClubName: 'FC 런던',
        seasonNumber: 1,
        rng,
      });
      expect(batch.length).toBe(3);

      let crownInBatch = 0;
      for (const y of batch) {
        expect(y.ovr).toBeGreaterThanOrEqual(ACADEMY_MIN_OPENING_OVR);
        expect(y.ovr).toBeLessThanOrEqual(ACADEMY_MAX_OPENING_OVR);
        const cap = y.potentialCap ?? 0;
        expect(cap).toBeGreaterThanOrEqual(ACADEMY_STANDARD_MIN_POTENTIAL);
        expect(cap).toBeLessThanOrEqual(ACADEMY_CROWN_MAX_POTENTIAL);
        expect(y.scoutNote).not.toMatch(/잠재력\s*(~|최대)\s*\d+/);
        expect(y.youthScout).toBeDefined();

        if (cap > 95) countOver95 += 1;
        if (cap >= 92) countGenerational92Plus += 1;
        if (cap >= ACADEMY_CROWN_MIN_POTENTIAL) {
          crownInBatch += 1;
          countCrown += 1;
        } else if (cap > ACADEMY_STANDARD_MAX_POTENTIAL) {
          countPromising += 1;
        } else {
          countStandard += 1;
        }
      }

      if (crownInBatch >= 2) classesWithMultiCrown += 1;
      if (crownInBatch === 1) classesWithOneCrown += 1;
    }

    const crownClassRate = classesWithOneCrown / totalClasses;
    const totalProspects = totalClasses * 3;
    const standardRate = countStandard / totalProspects;
    const promisingRate = countPromising / totalProspects;

    expect(ACADEMY_CROWN_MAX_POTENTIAL).toBe(95);
    expect(classesWithMultiCrown).toBe(0);
    expect(countOver95).toBe(0);
    expect(countCrown).toBeGreaterThan(0);
    // Generational 92~95 prodigies exist but stay strictly rare (< 5% of total prospects)
    expect(countGenerational92Plus).toBeGreaterThanOrEqual(1);
    expect(countGenerational92Plus / totalProspects).toBeLessThan(0.05);
    expect(crownClassRate).toBeGreaterThanOrEqual(0.16);
    expect(crownClassRate).toBeLessThanOrEqual(0.34);
    expect(standardRate).toBeGreaterThanOrEqual(0.45);
    expect(standardRate).toBeLessThanOrEqual(0.68);
    expect(promisingRate).toBeGreaterThanOrEqual(0.25);
    expect(promisingRate).toBeLessThanOrEqual(0.46);

    // Offseason refill: 0% crown when kept youth already has potentialCap >= 88
    const keptCrown: Player = {
      ...ACTIVE_PLAYERS[0],
      id: 'kept-crown-1',
      position: 'FW',
      ovr: 79,
      potentialCap: 89,
      isHomegrownYouth: true,
      isYouthAcademy: true,
    };
    for (let trial = 0; trial < 80; trial += 1) {
      const refilled = refillAcademyYouthToThree({
        existingYouth: [keptCrown],
        leagueId: 'epl',
        userClubName: 'FC 런던',
        seasonNumber: 2,
        rng,
      });
      expect(refilled.newRecruits.length).toBe(2);
      for (const r of refilled.newRecruits) {
        expect(r.potentialCap ?? 0).toBeLessThan(88);
      }
    }
  });

  it('2) Youth potentialCap ceiling is strictly honored (no 86 floor bug) and Scout Report converges 0 -> 5 -> 12 senior matches + peak state + zero UI raw leak', () => {
    const baseTemplate = ACTIVE_PLAYERS.find((p) => p.position === 'MF')!;
    let youthCap82: Player = {
      ...baseTemplate,
      id: 'test-cap82-youth',
      name: '테오 클라크',
      position: 'MF',
      ovr: 76,
      age: 18,
      potentialCap: 82,
      isHomegrownYouth: true,
      isYouthAcademy: true,
      academyInitialOvr: 76,
      youthMatchExp: 0,
      youthInSeasonOvrGain: 0,
      scoutNote: 'FC 런던 성골 유스 (18세 · 잠재력 ~82)',
      youthScout: {
        bias: 5, // Overestimation mirage (+5)
        note: '초기 평가',
        seniorMatchesScouted: 0,
      },
    };

    // Stage 1: 0 senior matches -> spread ±4, full bias +5 (center = 87, range 83~91)
    const r0 = getYouthScoutReport(youthCap82);
    expect(r0.confidence).toBe('low');
    expect(r0.spread).toBe(4);
    expect(r0.effectiveBias).toBe(5);
    expect(r0.estimatedMin).toBe(83);
    expect(r0.estimatedMax).toBe(91);
    expect(r0.isPeakReached).toBe(false);

    // Stage 2: 5 senior matches -> spread ±2, 50% bias (+3)
    const r5 = getYouthScoutReport({
      ...youthCap82,
      youthScout: { bias: 5, note: '', seniorMatchesScouted: 5 },
    });
    expect(r5.confidence).toBe('medium');
    expect(r5.spread).toBe(2);
    expect(r5.effectiveBias).toBe(3); // Math.round(5 * 0.5)
    expect(r5.estimatedMin).toBe(83);
    expect(r5.estimatedMax).toBe(87);

    // Stage 3: 12 senior matches -> spread ±1, 0% bias (true center 82, range 81~83)
    const r12 = getYouthScoutReport({
      ...youthCap82,
      youthScout: { bias: 5, note: '', seniorMatchesScouted: 12 },
    });
    expect(r12.confidence).toBe('high');
    expect(r12.spread).toBe(1);
    expect(r12.effectiveBias).toBe(0);
    expect(r12.estimatedMin).toBe(81);
    expect(r12.estimatedMax).toBe(83);

    // Run 60 consecutive 1st-team matches with huge ratings across 2 seasons -> OVR must NEVER exceed potentialCap 82
    for (let m = 1; m <= 60; m += 1) {
      if (m === 31) {
        youthCap82 = { ...youthCap82, youthInSeasonOvrGain: 0 };
      }
      const res = evaluateHomegrownYouthMatchExp({
        starters: [youthCap82],
        bench: [],
        starterIds: new Set([youthCap82.id]),
        minutesByPlayerId: { [youthCap82.id]: 90 },
        ratingsByPlayerId: { [youthCap82.id]: 8.4 },
        goalsByPlayerId: { [youthCap82.id]: 1 },
        assistsByPlayerId: { [youthCap82.id]: 1 },
        round: m,
        competition: 'league',
        seasonNumber: m <= 30 ? 1 : 2,
      });
      youthCap82 = res.starters[0]!;
    }
    expect(youthCap82.ovr).toBe(82);
    expect(youthCap82.youthScout?.seniorMatchesScouted).toBe(60);

    // Peak reached state when ovr >= potentialCap
    const rPeak = getYouthScoutReport(youthCap82);
    expect(rPeak.isPeakReached).toBe(true);
    expect(rPeak.badgeText).toContain('잠재력 정점 도달 추정');
    expect(rPeak.comment).toContain('잠재력의 정점');

    // Midseason & Offseason academy growth also strictly obey potentialCap 82
    const midRes = evaluateMidseasonAcademyGrowth({
      academyYouth: [youthCap82],
      seasonNumber: 1,
      round: 19,
      rng: () => 0.01, // Force breakthrough roll
    });
    expect(midRes.nextAcademyYouth[0].ovr).toBe(82);

    const offRes = evaluateOffseasonAcademyGrowthAndRefill({
      academyYouth: [youthCap82],
      leagueId: 'epl',
      userClubName: 'FC 런던',
      targetSeasonNumber: 2,
      rng: () => 0.01, // Force breakthrough roll
    });
    expect(offRes.nextAcademyYouth[0].ovr).toBe(82);

    // Legacy save fallback (no youthScout field) is 100% deterministic by player.id
    const legacyYouth: Player = {
      ...baseTemplate,
      id: 'legacy-youth-991',
      ovr: 76,
      potentialCap: 86,
      isHomegrownYouth: true,
      isYouthAcademy: true,
      youthScout: undefined,
    };
    expect(getYouthScoutReport(legacyYouth)).toEqual(getYouthScoutReport(legacyYouth));

    // AcademyPanel SSR contains scout report text and ZERO raw "잠재 ~" leakage
    const html = renderToStaticMarkup(
      createElement(
        GameProvider,
        null,
        createElement(AcademyPanel, {
          clubName: 'FC 런던',
          academyYouth: [legacyYouth],
          starters: [],
          bench: [],
          onCallUpYouth: () => {},
        }),
      ),
    );
    expect(html).not.toContain('잠재 ~');
    expect(html).toContain('신뢰도 낮음');
  });

  it('3) Big-Match Spotlight detects elite revenge / title-decider / strong-opp unbeaten / knockout with mandatoryLive2D, returns null for normal midtable games, and auto-resets gambit after 1 match', () => {
    const st = buildDraftedCareerState();
    const season = st.season!;
    const userSquad = [...st.starters, ...st.bench];
    const oppClub = season.clubs.find((c) => c.id !== USER_CLUB_ID)!;
    const baseOppRoster = season.aiRosters[oppClub.id] ?? ACTIVE_PLAYERS.slice(0, 11);

    // Ordinary mid-table fixture -> null
    const normalStandings: StandingRow[] = season.standings.map((r, idx) => ({
      ...r,
      points: 30 - idx,
    }));
    const userIdx = normalStandings.findIndex((r) => r.teamId === USER_CLUB_ID);
    const oppIdx = normalStandings.findIndex((r) => r.teamId === oppClub.id);
    if (userIdx !== -1 && normalStandings[9]) {
      [normalStandings[userIdx], normalStandings[9]] = [
        normalStandings[9],
        normalStandings[userIdx],
      ];
    }
    const oppIdx2 = normalStandings.findIndex((r) => r.teamId === oppClub.id);
    if (oppIdx2 !== -1 && normalStandings[11]) {
      [normalStandings[oppIdx2], normalStandings[11]] = [
        normalStandings[11],
        normalStandings[oppIdx2],
      ];
    }
    expect(oppIdx).toBeGreaterThanOrEqual(0);

    const midTableSpotlight = evaluateBigMatchSpotlight({
      season: { ...season, standings: normalStandings, fixtures: [] },
      userSquad,
      opponentClub: oppClub,
      opponentRoster: baseOppRoster,
      competition: 'league',
      round: 14,
    });
    expect(midTableSpotlight).toBeNull();

    // World-class revenge match (OVR 89) triggers with mandatoryLive2D
    const worldClassTarget: Player = {
      ...baseOppRoster[0],
      id: 'wc-revenge-89',
      ovr: 89,
      isLegend: false,
    };
    const oppRosterWithWc = [worldClassTarget, ...baseOppRoster.slice(1)];
    const revengeSpot = evaluateBigMatchSpotlight({
      season: {
        ...season,
        standings: normalStandings,
        userDepartedSeasonById: { [worldClassTarget.id]: 1 },
      },
      userSquad,
      opponentClub: oppClub,
      opponentRoster: oppRosterWithWc,
      competition: 'league',
      round: 14,
    });
    expect(revengeSpot?.tag).toBe('revenge');
    expect(revengeSpot?.badgeLabel).toBe('월드클래스 복수전');
    expect(revengeSpot?.mandatoryLive2D).toBe(true);
    expect(revengeSpot?.revengePlayers?.[0]?.playerId).toBe(worldClassTarget.id);

    // 1st vs 2nd title clash within 6 pts at 14R+ -> six_pointer
    const top2Standings: StandingRow[] = [...season.standings];
    const uI = top2Standings.findIndex((r) => r.teamId === USER_CLUB_ID);
    [top2Standings[0], top2Standings[uI]] = [top2Standings[uI], top2Standings[0]];
    const oI = top2Standings.findIndex((r) => r.teamId === oppClub.id);
    [top2Standings[1], top2Standings[oI]] = [top2Standings[oI], top2Standings[1]];
    top2Standings[0] = { ...top2Standings[0], points: 36 };
    top2Standings[1] = { ...top2Standings[1], points: 33 };

    const sixPointer = evaluateBigMatchSpotlight({
      season: { ...season, standings: top2Standings, departedPlayerIds: [] },
      userSquad,
      opponentClub: oppClub,
      opponentRoster: baseOppRoster,
      competition: 'league',
      round: 15,
    });
    expect(sixPointer?.tag).toBe('six_pointer');
    expect(sixPointer?.badgeLabel).toBe('선두 경쟁'); // 15R — 우승 결정전은 마지막 6라운드 1·2위 맞대결만
    expect(sixPointer?.mandatoryLive2D).toBe(true);

    // 6-win streak unbeaten clash at 10R+ against a strong opponent (rank <= 5)
    const strongOppStandings: StandingRow[] = [...normalStandings];
    const strongOppIdx = strongOppStandings.findIndex((r) => r.teamId === oppClub.id);
    [strongOppStandings[2], strongOppStandings[strongOppIdx]] = [
      strongOppStandings[strongOppIdx],
      strongOppStandings[2],
    ];
    const sixWinFixtures: Fixture[] = Array.from({ length: 6 }, (_, idx) => ({
      id: `fx-${idx + 1}`,
      round: idx + 1,
      homeTeamId: oppClub.id,
      awayTeamId: 'other-club',
      played: true,
      result: {
        fixtureId: `fx-${idx + 1}`,
        round: idx + 1,
        homeTeamId: oppClub.id,
        awayTeamId: 'other-club',
        homeGoals: 2,
        awayGoals: 0,
        homeXg: 1.8,
        awayXg: 0.5,
        homePossession: 55,
        homeShots: 12,
        awayShots: 5,
        homeShotsOnTarget: 6,
        awayShotsOnTarget: 2,
        homeTactic: 'balanced',
        awayTactic: 'balanced',
        homeFormation: '4-3-3',
        awayFormation: '4-3-3',
        homeTacticBonus: 0,
        awayTacticBonus: 0,
        events: [],
        playerRatings: [],
        momPlayerId: 'x',
        momPlayerName: 'x',
        momRating: 8.0,
      },
    }));
    const unbeatenSpot = evaluateBigMatchSpotlight({
      season: { ...season, standings: strongOppStandings, fixtures: sixWinFixtures },
      userSquad,
      opponentClub: oppClub,
      opponentRoster: baseOppRoster,
      competition: 'league',
      round: 11,
    });
    expect(unbeatenSpot?.tag).toBe('unbeaten_clash');
    expect(unbeatenSpot?.mandatoryLive2D).toBe(true);

    // Knockout spotlight in Cup SF
    const knockoutSpot = evaluateBigMatchSpotlight({
      season,
      userSquad,
      opponentClub: oppClub,
      opponentRoster: baseOppRoster,
      competition: 'cup',
      round: 25,
      cupStage: 'sf',
    });
    expect(knockoutSpot?.tag).toBe('knockout');
    expect(knockoutSpot?.mandatoryLive2D).toBe(true);

    // Legacy gambit modifier API remains exported for backward compatibility and returns zero effects
    const pressH1 = computeGambitMatchModifiers({
      gambit: 'high_press_h1',
      isSecondHalf: false,
      isFullMatchQuickSim: false,
    });
    const pressH2 = computeGambitMatchModifiers({
      gambit: 'high_press_h1',
      isSecondHalf: true,
      isFullMatchQuickSim: false,
    });
    const markAce = computeGambitMatchModifiers({
      gambit: 'mark_ace',
      isSecondHalf: false,
      isFullMatchQuickSim: true,
    });
    const counter = computeGambitMatchModifiers({
      gambit: 'pragmatic_counter',
      isSecondHalf: false,
      isFullMatchQuickSim: true,
    });
    for (const mod of [pressH1, pressH2, markAce, counter]) {
      expect(mod.userXgBonus).toBe(0);
      expect(mod.userOppXgPenalty).toBe(0);
      expect(mod.userExtraStaminaDrainPct).toBe(0);
      expect(mod.markOpponentAceOvrPenalty).toBe(0);
      expect(mod.userShotVolumeMult).toBe(1);
    }

    // Reducer normalizes SET_NEXT_MATCH_GAMBIT to null, and legacy saves containing nextMatchGambit simulate cleanly
    const withGambit = gameReducer(st, {
      type: 'SET_NEXT_MATCH_GAMBIT',
      payload: { gambit: 'high_press_h1' },
    });
    expect(withGambit.season?.nextMatchGambit).toBeNull();

    const legacyStateWithGambit = {
      ...st,
      season: {
        ...st.season!,
        nextMatchGambit: 'high_press_h1' as const,
      },
    };
    const afterOneMatch = gameReducer(legacyStateWithGambit, {
      type: 'SIMULATE_SINGLE_MATCH_INSTANT',
    });
    expect(afterOneMatch.season?.nextMatchGambit).toBeNull();
    const lastRes =
      afterOneMatch.season?.userMatchHistory[
        afterOneMatch.season.userMatchHistory.length - 1
      ];
    expect(lastRes?.appliedGambit).toBeUndefined();
  });

  it('4) Monthly POTM/MOTM strictly uses 6-round interval deltas (early burst fails in 12R if slumping) + +1 effective OVR hot streak expires after 3 matches + single modal gate', () => {
    expect(getMonthlyAwardRounds(38)).toEqual([6, 12, 18, 24, 30, 36]);
    expect(getMonthlyAwardRounds(34)).toEqual([6, 12, 18, 24, 30]);

    const userClub: Club = {
      id: USER_CLUB_ID,
      name: 'FC 아스널 유저',
      shortName: 'USR',
      primaryColor: '#ef4444',
      secondaryColor: '#ffffff',
      pattern: 'solid',
      formation: '4-3-3',
      defaultTactic: 'balanced',
      att: 85,
      mid: 85,
      def: 85,
      topScorers: ['초반폭발맨', '유저A', '유저B'],
      isUser: true,
    };
    const rivalClub: Club = {
      id: 'rival-1',
      name: '맨체스터 라이벌',
      shortName: 'RIV',
      primaryColor: '#38bdf8',
      secondaryColor: '#0f172a',
      pattern: 'solid',
      formation: '4-3-3',
      defaultTactic: 'possession',
      att: 86,
      mid: 86,
      def: 85,
      topScorers: ['후반폭발맨', '라이벌A', '라이벌B'],
    };

    const makeStats = (
      id: string,
      name: string,
      team: Club,
      apps: number,
      goals: number,
      assists: number,
      mom: number,
      avgRating: number,
    ): PlayerSeasonStats => ({
      playerId: id,
      playerName: name,
      teamId: team.id,
      teamName: team.name,
      teamShortName: team.shortName,
      teamPrimaryColor: team.primaryColor,
      teamSecondaryColor: team.secondaryColor,
      position: 'FW',
      mainPositions: ['ST'],
      ovr: 86,
      positionCounts: { ST: apps },
      isUserTeam: Boolean(team.isUser),
      appearances: apps,
      starts: apps,
      subAppearances: 0,
      minutesPlayed: apps * 90,
      goals,
      assists,
      cleanSheets: 0,
      momCount: mom,
      ratingSum: Math.round(avgRating * apps * 100) / 100,
      avgRating,
      xgSum: goals * 0.8,
      isLegend: false,
    });

    // Month 1 (1~6R): earlyStar explodes with 10 goals; lateStar is quiet with 1 goal
    const statsR6: Record<string, PlayerSeasonStats> = {
      earlyStar: makeStats('earlyStar', '초반폭발맨', userClub, 6, 10, 3, 4, 8.5),
      lateStar: makeStats('lateStar', '후반폭발맨', rivalClub, 6, 1, 1, 0, 6.7),
    };
    const standingsR6: StandingRow[] = [
      {
        teamId: USER_CLUB_ID,
        teamName: userClub.name,
        shortName: userClub.shortName,
        primaryColor: userClub.primaryColor,
        secondaryColor: userClub.secondaryColor,
        isUser: true,
        played: 6,
        won: 5,
        drawn: 1,
        lost: 0,
        goalsFor: 16,
        goalsAgainst: 4,
        goalDifference: 12,
        points: 16,
        form: ['W', 'W', 'W', 'W', 'D', 'W'],
      },
      {
        teamId: rivalClub.id,
        teamName: rivalClub.name,
        shortName: rivalClub.shortName,
        primaryColor: rivalClub.primaryColor,
        secondaryColor: rivalClub.secondaryColor,
        isUser: false,
        played: 6,
        won: 3,
        drawn: 1,
        lost: 2,
        goalsFor: 8,
        goalsAgainst: 7,
        goalDifference: 1,
        points: 10,
        form: ['W', 'L', 'D', 'W', 'L', 'W'],
      },
    ];

    const resR6 = evaluateMonthlyAwards({
      round: 6,
      totalRounds: 38,
      allPlayerStats: statsR6,
      standings: standingsR6,
      clubs: [userClub, rivalClub],
      userManagerName: '김감독',
    });

    expect(resR6.award?.potm.playerId).toBe('earlyStar');
    expect(resR6.award?.motm.teamId).toBe(USER_CLUB_ID);
    expect(resR6.grantUserTeamMoraleBoost).toBe(true);
    expect(resR6.nextState.activeHotStreaks).toHaveLength(1);
    expect(resR6.nextState.activeHotStreaks[0].matchesRemaining).toBe(
      POTM_HOT_STREAK_MATCHES,
    );

    // Hot streak boosts effective OVR by exactly +1 and expires cleanly after 3 matches
    const userStarBase: Player = {
      ...ACTIVE_PLAYERS[0],
      id: 'earlyStar',
      ovr: 84,
      att: 85,
      mid: 80,
      def: 60,
    };
    let streakState = resR6.nextState;
    for (let matchStep = 1; matchStep <= 3; matchStep += 1) {
      const boosted = applyPotmHotStreakToPlayers([userStarBase], streakState);
      expect(boosted[0].ovr).toBe(85);
      expect(userStarBase.ovr).toBe(84); // Base never mutated
      streakState = decrementPotmHotStreaks(streakState)!;
    }
    expect(streakState.activeHotStreaks).toHaveLength(0);
    expect(applyPotmHotStreakToPlayers([userStarBase], streakState)[0].ovr).toBe(84);

    // Month 2 (7~12R): earlyStar slumps (0G 0A, 6.2 avg over 6 games), lateStar explodes (8G 4A, 8.4 avg)
    // Even though earlyStar STILL has more cumulative goals (10 vs 9), interval delta MUST award lateStar!
    const statsR12: Record<string, PlayerSeasonStats> = {
      earlyStar: {
        ...statsR6.earlyStar,
        appearances: 12,
        goals: 10, // +0 in 7~12R
        assists: 3, // +0 in 7~12R
        momCount: 4, // +0 in 7~12R
        ratingSum: Math.round((statsR6.earlyStar.ratingSum + 6.2 * 6) * 100) / 100,
        avgRating: 7.35,
      },
      lateStar: {
        ...statsR6.lateStar,
        appearances: 12,
        goals: 9, // +8 in 7~12R
        assists: 5, // +4 in 7~12R
        momCount: 3, // +3 in 7~12R
        ratingSum: Math.round((statsR6.lateStar.ratingSum + 8.4 * 6) * 100) / 100,
        avgRating: 7.55,
      },
    };
    const standingsR12: StandingRow[] = [
      {
        ...standingsR6[0],
        played: 12,
        won: 7,
        drawn: 2,
        lost: 3,
        goalsFor: 21,
        goalsAgainst: 13,
        goalDifference: 8,
        points: 23, // +7 in 7~12R
      },
      {
        ...standingsR6[1],
        played: 12,
        won: 9,
        drawn: 1,
        lost: 2,
        goalsFor: 26,
        goalsAgainst: 10,
        goalDifference: 16,
        points: 28, // +18 in 7~12R
      },
    ];

    const resR12 = evaluateMonthlyAwards({
      prevState: resR6.nextState,
      round: 12,
      totalRounds: 38,
      allPlayerStats: statsR12,
      standings: standingsR12,
      clubs: [userClub, rivalClub],
      userManagerName: '김감독',
    });

    expect(resR12.award?.potm.playerId).toBe('lateStar');
    expect(resR12.award?.potm.intervalGoals).toBe(8);
    expect(resR12.award?.motm.teamId).toBe(rivalClub.id);
    expect(resR12.grantUserTeamMoraleBoost).toBe(false);
    expect(resR12.nextState.history).toHaveLength(2);

    // Blocking modal gate: monthly_award shows cleanly when idle, suppressed during fast-sim
    const st = buildDraftedCareerState();
    const stateWithAward: GameState = {
      ...st,
      season: {
        ...st.season!,
        pendingKickoffBriefing: false,
        pendingFfpOpeningNotice: false,
        monthlyAwards: resR12.nextState,
      },
    };
    expect(resolveActiveBlockingModal(stateWithAward, {})).toBe('monthly_award');
    expect(
      resolveActiveBlockingModal(stateWithAward, { leagueFastSimRunning: true }),
    ).toBeNull();
  });

  it('5) v12.15.1: Permanent Awakening is excluded from potentialCap (true limit-break) across youth match EXP, offseason growth, scout report, and Yamal 95 tier', () => {
    const baseYouth: Player = {
      ...ACTIVE_PLAYERS[0],
      id: 'hg-limit-break-youth',
      name: '한계돌파 유스',
      position: 'FW',
      mainPositions: ['RW'],
      age: 18,
      ovr: 78,
      potentialCap: 82,
      isHomegrownYouth: true,
      isYouthAcademy: true,
      youthMatchExp: 0,
      youthInSeasonOvrGain: 0,
      youthScout: { bias: 0, note: '테스트', seniorMatchesScouted: 14 },
      isLegend: false,
    };

    // Unawakened youth with potentialCap 82 -> natural cap is 82
    expect(getPlayerBasePotentialCap(baseYouth)).toBe(82);
    expect(getPlayerPotentialCap(baseYouth)).toBe(82);

    // Apply permanent Awakening +5 OVR (78 -> 83): exceeds natural 82 AND preserves remaining +4 natural headroom up to 87!
    const awakenedYouth = applyAwakeningToPlayer(baseYouth, {
      originalOvr: 78,
      ovrGain: 5,
      round: 14,
      competition: 'league',
      awakenedSeasonNumber: 1,
      statDeltas: [],
    });
    expect(awakenedYouth.ovr).toBe(83);
    expect(getPlayerBasePotentialCap(awakenedYouth)).toBe(82);
    expect(getPlayerPotentialCap(awakenedYouth)).toBe(87); // 82 + 5 = 87!

    // Scout report MUST NOT falsely report peak reached at OVR 83 (still has 83 -> 87 natural growth left!)
    const awakenedReport = getYouthScoutReport(awakenedYouth);
    expect(awakenedReport.isPeakReached).toBe(false);
    expect(awakenedReport.estimatedMin).toBeGreaterThanOrEqual(86);
    expect(awakenedReport.estimatedMax).toBeLessThanOrEqual(88);

    // Match EXP continues growing awakenedYouth past 83 all the way to 87, then stops cleanly at 87!
    let curAwk = awakenedYouth;
    for (let m = 1; m <= 40; m += 1) {
      if (m % 15 === 0) curAwk = { ...curAwk, youthInSeasonOvrGain: 0 };
      const res = evaluateHomegrownYouthMatchExp({
        starters: [curAwk],
        bench: [],
        starterIds: new Set([curAwk.id]),
        minutesByPlayerId: { [curAwk.id]: 90 },
        ratingsByPlayerId: { [curAwk.id]: 7.6 },
        goalsByPlayerId: { [curAwk.id]: 1 },
        assistsByPlayerId: { [curAwk.id]: 0 },
        round: m,
        competition: 'league',
        seasonNumber: 1,
      });
      curAwk = res.starters[0]!;
    }
    expect(curAwk.ovr).toBe(87);
    expect(getYouthScoutReport(curAwk).isPeakReached).toBe(true);

    // Offseason growth: identical unawakened cap-84 youth stops at 84, while +5 awakened cap-84 youth breaks through up to 89!
    const unawakenedCap84: Player = {
      ...baseYouth,
      id: 'hg-unawk-84',
      ovr: 81,
      potentialCap: 84,
      youthInSeasonOvrGain: 0,
    };
    const awakenedCap84 = applyAwakeningToPlayer(
      { ...unawakenedCap84, id: 'hg-awk-84', ovr: 78 },
      {
        originalOvr: 78,
        ovrGain: 5,
        round: 15,
        competition: 'league',
        awakenedSeasonNumber: 1,
        statDeltas: [],
      },
    ); // ovr 83, effective cap = 84 + 5 = 89

    const strongStats: PlayerSeasonStats = {
      playerId: unawakenedCap84.id,
      playerName: unawakenedCap84.name,
      teamId: USER_CLUB_ID,
      teamName: 'FC 유저',
      teamShortName: 'USR',
      teamPrimaryColor: '#ef4444',
      teamSecondaryColor: '#ffffff',
      isUserTeam: true,
      position: 'FW',
      mainPositions: ['RW'],
      ovr: 81,
      appearances: 30,
      starts: 28,
      subAppearances: 2,
      minutesPlayed: 2500,
      goals: 16,
      assists: 10,
      xgSum: 14.5,
      cleanSheets: 0,
      momCount: 6,
      ratingSum: 228,
      avgRating: 7.6,
      positionCounts: { RW: 30 },
      isLegend: false,
    };

    const unawkOff = evaluatePlayerOffseasonEvolution({
      player: unawakenedCap84,
      clubId: USER_CLUB_ID,
      clubName: 'FC 유저',
      seasonStats: strongStats,
      wasFocusedInTraining: true,
      rng: () => 0.9,
    });
    const awkOff = evaluatePlayerOffseasonEvolution({
      player: awakenedCap84,
      clubId: USER_CLUB_ID,
      clubName: 'FC 유저',
      seasonStats: { ...strongStats, playerId: awakenedCap84.id, ovr: awakenedCap84.ovr },
      wasFocusedInTraining: true,
      rng: () => 0.9,
    });

    expect(unawkOff.updatedPlayer?.ovr).toBe(84); // strictly capped at 84 (no hidden 90 floor!)
    expect(awkOff.updatedPlayer?.ovr).toBeGreaterThan(84);
    expect(awkOff.updatedPlayer?.ovr).toBeLessThanOrEqual(89);

    // Non-youth 20yo star with explicit potentialCap 86 who awakens +4 (83 -> 87) keeps +3 headroom up to 90!
    const star20: Player = {
      ...ACTIVE_PLAYERS[0],
      id: 'star-20-limit-break',
      age: 20,
      ovr: 83,
      potentialCap: 86,
      isHomegrownYouth: false,
      isYouthAcademy: false,
      isLegend: false,
    };
    const awakenedStar20 = applyAwakeningToPlayer(star20, {
      originalOvr: 83,
      ovrGain: 4,
      round: 20,
      competition: 'league',
      awakenedSeasonNumber: 1,
      statDeltas: [],
    });
    expect(awakenedStar20.ovr).toBe(87);
    expect(getPlayerPotentialCap(awakenedStar20)).toBe(90);

    // Yamal-tier youth (potentialCap 95): scout report recognizes 95 without clipping at 93 & assigns 세대급 천재 원석
    const yamalYouth: Player = {
      ...baseYouth,
      id: 'yamal-tier-95',
      ovr: 80,
      potentialCap: 95,
      youthScout: { bias: 0, note: '테스트', seniorMatchesScouted: 14 },
    };
    const yamalReport = getYouthScoutReport(yamalYouth);
    expect(yamalReport.tierLabel).toBe('세대급 천재 원석');
    expect(yamalReport.estimatedMin).toBe(94);
    expect(yamalReport.estimatedMax).toBe(96);
    expect(yamalReport.isPeakReached).toBe(false);
  });

  it('6) v12.20.0 World-Class Revenge Cut: OVR 84 sold player returns null; OVR 88+ or Legend triggers revenge once and blocks repeat in same season', () => {
    const st = buildDraftedCareerState();
    const season = st.season!;
    const userSquad = [...st.starters, ...st.bench];
    const oppClub = season.clubs.find((c) => c.id !== USER_CLUB_ID)!;
    const baseOppRoster = season.aiRosters[oppClub.id] ?? ACTIVE_PLAYERS.slice(0, 11);

    // Mid-table standings so no six_pointer/unbeaten triggers
    const midStandings: StandingRow[] = season.standings.map((r, idx) => ({
      ...r,
      points: 25 - idx,
    }));
    const uIdx = midStandings.findIndex((r) => r.teamId === USER_CLUB_ID);
    [midStandings[uIdx], midStandings[10]] = [midStandings[10], midStandings[uIdx]];
    const oIdx = midStandings.findIndex((r) => r.teamId === oppClub.id);
    [midStandings[oIdx], midStandings[13]] = [midStandings[13], midStandings[oIdx]];

    // Sold OVR 84 non-legend -> strictly null (no spotlight spam!)
    const soldOvr84: Player = {
      ...baseOppRoster[0],
      id: 'sold-normal-84',
      name: '일반 매각 선수',
      ovr: 84,
      isLegend: false,
    };
    const res84 = evaluateBigMatchSpotlight({
      season: {
        ...season,
        standings: midStandings,
        fixtures: [],
        userDepartedSeasonById: { [soldOvr84.id]: 1 },
      },
      userSquad,
      opponentClub: oppClub,
      opponentRoster: [soldOvr84, ...baseOppRoster.slice(1)],
      competition: 'league',
      round: 12,
    });
    expect(res84).toBeNull();

    // Sold OVR 88+ world-class -> triggers revenge with mandatoryLive2D
    const soldOvr88: Player = {
      ...baseOppRoster[0],
      id: 'sold-wc-88',
      name: '월드클래스 88',
      ovr: 88,
      isLegend: false,
    };
    const res88 = evaluateBigMatchSpotlight({
      season: {
        ...season,
        standings: midStandings,
        fixtures: [],
        userDepartedSeasonById: { [soldOvr88.id]: 1 },
      },
      userSquad,
      opponentClub: oppClub,
      opponentRoster: [soldOvr88, ...baseOppRoster.slice(1)],
      competition: 'league',
      round: 12,
    });
    expect(res88?.tag).toBe('revenge');
    expect(res88?.mandatoryLive2D).toBe(true);
    expect(res88?.revengePlayers?.[0]?.playerId).toBe(soldOvr88.id);

    // Record completion once -> re-trigger for the same player in the same season is blocked even after cooldown!
    const recordedPatch = recordCompletedSpotlightMatch(
      { ...season, standings: midStandings, fixtures: [], userDepartedSeasonById: { [soldOvr88.id]: 1 } },
      res88,
    );
    expect(recordedPatch.spotlightLeagueCount).toBe(1);
    expect(recordedPatch.spotlightTotalCount).toBe(1);
    expect(recordedPatch.lastLeagueSpotlightRound).toBe(12);
    expect(recordedPatch.spotlightRevengeTriggeredIds).toContain(soldOvr88.id);

    const repeat88 = evaluateBigMatchSpotlight({
      season: {
        ...season,
        ...recordedPatch,
        standings: midStandings,
        fixtures: [],
        userDepartedSeasonById: { [soldOvr88.id]: 1 },
      },
      userSquad,
      opponentClub: oppClub,
      opponentRoster: [soldOvr88, ...baseOppRoster.slice(1)],
      competition: 'league',
      round: 25,
    });
    expect(repeat88).toBeNull();

    // Classic legend (isLegend === true) even with OVR 86 triggers revenge!
    const soldLegend: Player = {
      ...baseOppRoster[0],
      id: 'sold-classic-legend',
      name: '클래식 전설',
      ovr: 86,
      isLegend: true,
    };
    const resLegend = evaluateBigMatchSpotlight({
      season: {
        ...season,
        standings: midStandings,
        fixtures: [],
        userDepartedSeasonById: { [soldLegend.id]: 1 },
      },
      userSquad,
      opponentClub: oppClub,
      opponentRoster: [soldLegend, ...baseOppRoster.slice(1)],
      competition: 'league',
      round: 16,
    });
    expect(resLegend?.tag).toBe('revenge');
    expect(resLegend?.mandatoryLive2D).toBe(true);
  });

  it('7) v12.20.0 Strong-Opponent-Only Unbeaten Clash: User 10-win streak vs rank 14 / avg OVR 78 returns null; triggers only vs rank <= 5 or avg OVR >= 84', () => {
    const st = buildDraftedCareerState();
    const season = st.season!;
    const userSquad = [...st.starters, ...st.bench];
    const oppClub = season.clubs.find((c) => c.id !== USER_CLUB_ID)!;

    // 10 consecutive wins for user
    const userTenWins: Fixture[] = Array.from({ length: 10 }, (_, idx) => ({
      id: `u-win-${idx + 1}`,
      round: idx + 1,
      homeTeamId: USER_CLUB_ID,
      awayTeamId: 'other-club',
      played: true,
      result: {
        fixtureId: `u-win-${idx + 1}`,
        round: idx + 1,
        homeTeamId: USER_CLUB_ID,
        awayTeamId: 'other-club',
        homeGoals: 3,
        awayGoals: 0,
        homeXg: 2.3,
        awayXg: 0.4,
        homePossession: 60,
        homeShots: 16,
        awayShots: 4,
        homeShotsOnTarget: 8,
        awayShotsOnTarget: 1,
        homeTactic: 'possession',
        awayTactic: 'balanced',
        homeFormation: '4-3-3',
        awayFormation: '4-3-3',
        homeTacticBonus: 0,
        awayTacticBonus: 0,
        events: [],
        playerRatings: [],
        momPlayerId: 'u1',
        momPlayerName: '유저에이스',
        momRating: 8.4,
      },
    }));

    // Weak opponent: rank 14 and starter avg OVR 78 -> MUST return null!
    const weakStandings: StandingRow[] = season.standings.map((r, idx) => ({
      ...r,
      points: 40 - idx * 2,
    }));
    const uI = weakStandings.findIndex((r) => r.teamId === USER_CLUB_ID);
    [weakStandings[0], weakStandings[uI]] = [weakStandings[uI], weakStandings[0]];
    const oI = weakStandings.findIndex((r) => r.teamId === oppClub.id);
    [weakStandings[13], weakStandings[oI]] = [weakStandings[oI], weakStandings[13]];

    const weakRoster: Player[] = Array.from({ length: 11 }, (_, idx) => ({
      ...ACTIVE_PLAYERS[idx],
      id: `weak-${idx}`,
      ovr: 78,
      isLegend: false,
    }));

    const vsWeak = evaluateBigMatchSpotlight({
      season: { ...season, standings: weakStandings, fixtures: userTenWins },
      userSquad,
      opponentClub: { ...oppClub, att: 78, mid: 78, def: 78 },
      opponentRoster: weakRoster,
      competition: 'league',
      round: 11,
    });
    expect(vsWeak).toBeNull();

    // Strong opponent by rank (rank 3, even with modest roster) -> triggers unbeaten_clash!
    const strongRankStandings = [...weakStandings];
    const oI2 = strongRankStandings.findIndex((r) => r.teamId === oppClub.id);
    [strongRankStandings[2], strongRankStandings[oI2]] = [
      strongRankStandings[oI2],
      strongRankStandings[2],
    ];
    const vsRank3 = evaluateBigMatchSpotlight({
      season: { ...season, standings: strongRankStandings, fixtures: userTenWins },
      userSquad,
      opponentClub: { ...oppClub, att: 79, mid: 79, def: 79 },
      opponentRoster: weakRoster,
      competition: 'league',
      round: 11,
    });
    expect(vsRank3?.tag).toBe('unbeaten_clash');
    expect(vsRank3?.mandatoryLive2D).toBe(true);

    // Strong opponent by starter avg OVR 85 (even if sitting 9th in table) -> triggers unbeaten_clash!
    const strongOvrStandings = [...weakStandings];
    const oI3 = strongOvrStandings.findIndex((r) => r.teamId === oppClub.id);
    [strongOvrStandings[8], strongOvrStandings[oI3]] = [
      strongOvrStandings[oI3],
      strongOvrStandings[8],
    ];
    const strongRoster: Player[] = Array.from({ length: 11 }, (_, idx) => ({
      ...ACTIVE_PLAYERS[idx],
      id: `strong-${idx}`,
      ovr: 85,
      isLegend: false,
    }));
    const vsStrongOvr = evaluateBigMatchSpotlight({
      season: { ...season, standings: strongOvrStandings, fixtures: userTenWins },
      userSquad,
      opponentClub: { ...oppClub, att: 85, mid: 85, def: 85 },
      opponentRoster: strongRoster,
      competition: 'league',
      round: 11,
    });
    expect(vsStrongOvr?.tag).toBe('unbeaten_clash');
    expect(vsStrongOvr?.mandatoryLive2D).toBe(true);
  });

  it('8) v12.20.0 League MVP Candidates Duel: triggers at 14R+ when both clubs have MVP TOP 5 (at least one TOP 3), fills mvpDuel & post-match summary, and deduplicates per club', () => {
    const st = buildDraftedCareerState();
    const season = st.season!;
    const userStar = st.starters.find((p): p is Player => p !== null && p.position !== 'GK')!;
    const oppClub = season.clubs.find((c) => c.id !== USER_CLUB_ID)!;
    const oppRoster = season.aiRosters[oppClub.id] ?? ACTIVE_PLAYERS.slice(0, 11);
    const oppStar = oppRoster.find((p) => p.position !== 'GK') ?? oppRoster[0];

    // Standings: User 5th, Opponent 6th (so six_pointer does NOT trigger)
    const standings: StandingRow[] = season.standings.map((r, idx) => ({
      ...r,
      points: 42 - idx * 2,
    }));
    const uI = standings.findIndex((r) => r.teamId === USER_CLUB_ID);
    [standings[4], standings[uI]] = [standings[uI], standings[4]];
    const oI = standings.findIndex((r) => r.teamId === oppClub.id);
    [standings[5], standings[oI]] = [standings[oI], standings[5]];

    const makeMvpStats = (
      p: Player,
      teamId: string,
      teamName: string,
      goals: number,
      assists: number,
      mom: number,
      avgRating: number,
    ): PlayerSeasonStats => ({
      playerId: p.id,
      playerName: p.name,
      teamId,
      teamName,
      teamShortName: teamName.slice(0, 3),
      teamPrimaryColor: '#38bdf8',
      teamSecondaryColor: '#0f172a',
      position: p.position,
      mainPositions: p.mainPositions,
      ovr: p.ovr,
      positionCounts: { [p.mainPositions[0] ?? 'ST']: 15 },
      isUserTeam: teamId === USER_CLUB_ID,
      appearances: 15,
      starts: 15,
      subAppearances: 0,
      minutesPlayed: 1350,
      goals,
      assists,
      cleanSheets: 0,
      momCount: mom,
      ratingSum: Math.round(avgRating * 15 * 100) / 100,
      avgRating,
      xgSum: goals * 0.85,
      isLegend: Boolean(p.isLegend),
    });

    const allPlayerStats: Record<string, PlayerSeasonStats> = {
      [userStar.id]: makeMvpStats(userStar, USER_CLUB_ID, 'FC 유저', 16, 6, 7, 8.2),
      [oppStar.id]: makeMvpStats(oppStar, oppClub.id, oppClub.name, 14, 5, 5, 7.95),
    };

    const duel = evaluateBigMatchSpotlight({
      season: { ...season, standings, fixtures: [], allPlayerStats },
      userSquad: [...st.starters, ...st.bench],
      opponentClub: oppClub,
      opponentRoster: oppRoster,
      competition: 'league',
      round: 16,
    });
    expect(duel?.tag).toBe('mvp_duel');
    expect(duel?.mandatoryLive2D).toBe(true);
    expect(duel?.mvpDuel?.userPlayer.playerId).toBe(userStar.id);
    expect(duel?.mvpDuel?.userPlayer.mvpRank).toBe(1);
    expect(duel?.mvpDuel?.opponentPlayer.playerId).toBe(oppStar.id);
    expect(duel?.mvpDuel?.opponentPlayer.mvpRank).toBe(2);
    expect(duel?.headline).toContain('MVP 맞대결');

    // Post-match summary produces MVP duel verdict line
    const postNote = buildSpotlightPostMatchSummary({
      spotlight: duel,
      gambit: 'none',
      matchResult: {
        fixtureId: 'fx-mvp',
        round: 16,
        homeTeamId: USER_CLUB_ID,
        awayTeamId: oppClub.id,
        homeGoals: 2,
        awayGoals: 1,
        homeXg: 1.9,
        awayXg: 1.1,
        homePossession: 52,
        homeShots: 14,
        awayShots: 9,
        homeShotsOnTarget: 6,
        awayShotsOnTarget: 3,
        homeTactic: 'balanced',
        awayTactic: 'balanced',
        homeFormation: '4-3-3',
        awayFormation: '4-3-3',
        homeTacticBonus: 0,
        awayTacticBonus: 0,
        events: [],
        playerRatings: [
          {
            playerId: userStar.id,
            playerName: userStar.name,
            teamId: USER_CLUB_ID,
            position: userStar.position,
            subPosition: userStar.mainPositions[0] ?? 'ST',
            rating: 8.6,
            goals: 2,
            assists: 0,
            xg: 1.4,
            minutesPlayed: 90,
          },
          {
            playerId: oppStar.id,
            playerName: oppStar.name,
            teamId: oppClub.id,
            position: oppStar.position,
            subPosition: oppStar.mainPositions[0] ?? 'ST',
            rating: 6.7,
            goals: 0,
            assists: 0,
            xg: 0.3,
            minutesPlayed: 90,
          },
        ],
        momPlayerId: userStar.id,
        momPlayerName: userStar.name,
        momRating: 8.6,
      },
    });
    expect(postNote).toContain('보다 나았습니다');

    // Recording completion deduplicates same opponent club for the rest of the season
    const patch = recordCompletedSpotlightMatch(season, duel);
    expect(patch.spotlightMvpDuelTriggeredClubIds).toContain(oppClub.id);
    const repeatDuel = evaluateBigMatchSpotlight({
      season: { ...season, ...patch, standings, fixtures: [], allPlayerStats },
      userSquad: [...st.starters, ...st.bench],
      opponentClub: oppClub,
      opponentRoster: oppRoster,
      competition: 'league',
      round: 28,
    });
    expect(repeatDuel).toBeNull();
  });

  it('9) v12.20.0 Season 6~8 Cap, 3R Cooldown (with 33R+ 1v2 <=3pt bypass), and Cup/UCL Knockout Curation (Finals exempt from total cap 8)', () => {
    const st = buildDraftedCareerState();
    const season = st.season!;
    const userSquad = [...st.starters, ...st.bench];
    const oppClub = season.clubs.find((c) => c.id !== USER_CLUB_ID)!;
    const oppRoster = season.aiRosters[oppClub.id] ?? ACTIVE_PLAYERS.slice(0, 11);

    const top2Standings: StandingRow[] = [...season.standings];
    const uI = top2Standings.findIndex((r) => r.teamId === USER_CLUB_ID);
    [top2Standings[0], top2Standings[uI]] = [top2Standings[uI], top2Standings[0]];
    const oI = top2Standings.findIndex((r) => r.teamId === oppClub.id);
    [top2Standings[1], top2Standings[oI]] = [top2Standings[oI], top2Standings[1]];
    top2Standings[0] = { ...top2Standings[0], points: 72 };
    top2Standings[1] = { ...top2Standings[1], points: 70 };

    // League cap 5 blocks 6th league spotlight
    const cappedLeague = evaluateBigMatchSpotlight({
      season: {
        ...season,
        standings: top2Standings,
        spotlightLeagueCount: 5,
        spotlightTotalCount: 5,
        lastLeagueSpotlightRound: 20,
      },
      userSquad,
      opponentClub: oppClub,
      opponentRoster: oppRoster,
      competition: 'league',
      round: 34,
    });
    expect(cappedLeague).toBeNull();

    // 3R cooldown blocks round 22 when last league spotlight was round 20
    const blockedByCooldown = evaluateBigMatchSpotlight({
      season: {
        ...season,
        standings: top2Standings,
        spotlightLeagueCount: 2,
        spotlightTotalCount: 2,
        lastLeagueSpotlightRound: 20,
      },
      userSquad,
      opponentClub: oppClub,
      opponentRoster: oppRoster,
      competition: 'league',
      round: 22,
    });
    expect(blockedByCooldown).toBeNull();

    // Round 23 (23 - 20 = 3 >= 3) passes cooldown!
    const afterCooldown = evaluateBigMatchSpotlight({
      season: {
        ...season,
        standings: top2Standings,
        spotlightLeagueCount: 2,
        spotlightTotalCount: 2,
        lastLeagueSpotlightRound: 20,
      },
      userSquad,
      opponentClub: oppClub,
      opponentRoster: oppRoster,
      competition: 'league',
      round: 23,
    });
    expect(afterCooldown?.tag).toBe('six_pointer');

    // 33R+ 1st vs 2nd within 3 pts bypasses 3R cooldown!
    const titleDeciderBypass = evaluateBigMatchSpotlight({
      season: {
        ...season,
        standings: top2Standings,
        spotlightLeagueCount: 3,
        spotlightTotalCount: 3,
        lastLeagueSpotlightRound: 33,
      },
      userSquad,
      opponentClub: oppClub,
      opponentRoster: oppRoster,
      competition: 'league',
      round: 34,
    });
    expect(titleDeciderBypass?.tag).toBe('six_pointer');
    expect(titleDeciderBypass?.mandatoryLive2D).toBe(true);

    // UCL R16, QF, and SF Leg 1 are normal matches (null)
    expect(
      evaluateBigMatchSpotlight({
        season,
        userSquad,
        opponentClub: oppClub,
        opponentRoster: oppRoster,
        competition: 'ucl',
        round: 9,
        uclStage: 'r16',
        uclLeg: 2,
      }),
    ).toBeNull();
    expect(
      evaluateBigMatchSpotlight({
        season,
        userSquad,
        opponentClub: oppClub,
        opponentRoster: oppRoster,
        competition: 'ucl',
        round: 11,
        uclStage: 'qf',
        uclLeg: 2,
      }),
    ).toBeNull();
    expect(
      evaluateBigMatchSpotlight({
        season,
        userSquad,
        opponentClub: oppClub,
        opponentRoster: oppRoster,
        competition: 'ucl',
        round: 13,
        uclStage: 'sf',
        uclLeg: 1,
      }),
    ).toBeNull();

    // UCL SF Leg 2 & Cup SF trigger knockout with mandatoryLive2D: true
    const uclSf2 = evaluateBigMatchSpotlight({
      season,
      userSquad,
      opponentClub: oppClub,
      opponentRoster: oppRoster,
      competition: 'ucl',
      round: 14,
      uclStage: 'sf',
      uclLeg: 2,
    });
    expect(uclSf2?.tag).toBe('knockout');
    expect(uclSf2?.mandatoryLive2D).toBe(true);

    const cupSf = evaluateBigMatchSpotlight({
      season,
      userSquad,
      opponentClub: oppClub,
      opponentRoster: oppRoster,
      competition: 'cup',
      round: 28,
      cupStage: 'sf',
    });
    expect(cupSf?.tag).toBe('knockout');
    expect(cupSf?.mandatoryLive2D).toBe(true);

    // Even at total cap 8, Cup Final & UCL Final are ALWAYS guaranteed!
    const cupFinalAtCap = evaluateBigMatchSpotlight({
      season: { ...season, spotlightTotalCount: 8, spotlightLeagueCount: 5 },
      userSquad,
      opponentClub: oppClub,
      opponentRoster: oppRoster,
      competition: 'cup',
      round: 36,
      cupStage: 'final',
    });
    expect(cupFinalAtCap?.tag).toBe('knockout');
    expect(cupFinalAtCap?.mandatoryLive2D).toBe(true);

    const uclFinalAtCap = evaluateBigMatchSpotlight({
      season: { ...season, spotlightTotalCount: 8, spotlightLeagueCount: 5 },
      userSquad,
      opponentClub: oppClub,
      opponentRoster: oppRoster,
      competition: 'ucl',
      round: 15,
      uclStage: 'final',
    });
    expect(uclFinalAtCap?.tag).toBe('knockout');
    expect(uclFinalAtCap?.mandatoryLive2D).toBe(true);
  });

  it('10) v12.20.0 Skip Stop Guard: shouldBlockSkipForSpotlight returns true for solo mandatory 2D spotlights, false for null/story/MP, and batch skip halts before spotlight without simulating it', () => {
    const st = buildDraftedCareerState();
    const season = st.season!;
    const nextFix = season.fixtures.find(
      (f) =>
        f.round === 1 &&
        (f.homeTeamId === USER_CLUB_ID || f.awayTeamId === USER_CLUB_ID),
    )!;
    const r1OppId =
      nextFix.homeTeamId === USER_CLUB_ID
        ? nextFix.awayTeamId
        : nextFix.homeTeamId;
    const r1OppClub = season.clubs.find((c) => c.id === r1OppId)!;
    const r1OppRoster = season.aiRosters[r1OppId] ?? ACTIVE_PLAYERS.slice(0, 11);

    // Make R1 opponent hold a sold OVR 90 player so R1 is immediately a mandatory 2D World-Class Revenge match
    const wcSold: Player = {
      ...r1OppRoster[0],
      id: 'skip-guard-wc-90',
      ovr: 90,
      isLegend: false,
    };
    const spotlightR1 = evaluateBigMatchSpotlight({
      season: {
        ...season,
        userDepartedSeasonById: { [wcSold.id]: 1 },
      },
      userSquad: [...st.starters, ...st.bench],
      opponentClub: r1OppClub,
      opponentRoster: [wcSold, ...r1OppRoster.slice(1)],
      competition: 'league',
      round: 1,
    });
    expect(spotlightR1?.tag).toBe('revenge');
    expect(shouldBlockSkipForSpotlight(spotlightR1)).toBe(true);
    expect(shouldBlockSkipForSpotlight(null)).toBe(false);
    expect(shouldBlockSkipForSpotlight(spotlightR1, { isStoryMode: true })).toBe(false);
    expect(shouldBlockSkipForSpotlight(spotlightR1, { isMultiplayer: true })).toBe(false);

    // Reducer batch skip & single skip with stopAtSpotlight: true MUST halt right before R1 without simulating it!
    const stateBeforeR1Spotlight: GameState = {
      ...st,
      season: {
        ...season,
        userDepartedSeasonById: { [wcSold.id]: 1 },
        aiRosters: {
          ...season.aiRosters,
          [r1OppId]: [wcSold, ...r1OppRoster.slice(1)],
        },
      },
    };
    const afterBlockedSingle = gameReducer(stateBeforeR1Spotlight, {
      type: 'SIMULATE_SINGLE_MATCH_INSTANT',
      payload: { stopAtSpotlight: true },
    });
    expect(afterBlockedSingle.season?.currentRound).toBe(0);

    const afterBlockedFast = gameReducer(stateBeforeR1Spotlight, {
      type: 'SIMULATE_ONE_FAST_ROUND',
      payload: { stopAtTransfer: true, stopAtCup: true, stopAtSpotlight: true },
    });
    expect(afterBlockedFast.season?.currentRound).toBe(0);

    const afterBlockedBatch = gameReducer(stateBeforeR1Spotlight, {
      type: 'SIMULATE_TO_NEXT_TRANSFER',
      payload: { stopAtSpotlight: true },
    });
    expect(afterBlockedBatch.season?.currentRound).toBe(0);
  });
});
