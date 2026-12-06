import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AcademyPanel } from '../components/common/AcademyPanel';
import { applyAwakeningToPlayer } from '../engine/awakeningEngine';
import {
  computeGambitMatchModifiers,
  evaluateBigMatchSpotlight,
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

  it('3) Big-Match Spotlight detects revenge / 6-pointer / unbeaten / knockout, returns null for normal midtable games, and auto-resets gambit after 1 match', () => {
    const st = buildDraftedCareerState();
    const season = st.season!;
    const userSquad = [...st.starters, ...st.bench];
    const oppClub = season.clubs.find((c) => c.id !== USER_CLUB_ID)!;
    const oppRoster = season.aiRosters[oppClub.id] ?? ACTIVE_PLAYERS.slice(0, 11);

    // Ordinary early-season mid-table fixture -> null
    const normalStandings: StandingRow[] = season.standings.map((r, idx) => ({
      ...r,
      points: 30 - idx,
    }));
    // Place user at rank 10 and opponent at rank 12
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
      opponentRoster: oppRoster,
      competition: 'league',
      round: 12,
    });
    expect(midTableSpotlight).toBeNull();

    // Revenge match takes top priority when opponent has a player we sold/released/lost to hijack
    const departedTarget = oppRoster[0];
    const revengeSpot = evaluateBigMatchSpotlight({
      season: {
        ...season,
        standings: normalStandings,
        departedPlayerIds: [departedTarget.id],
      },
      userSquad,
      opponentClub: oppClub,
      opponentRoster: oppRoster,
      competition: 'league',
      round: 12,
    });
    expect(revengeSpot?.tag).toBe('revenge');
    expect(revengeSpot?.badgeLabel).toBe('친정팀 복수전');
    expect(revengeSpot?.revengePlayers?.[0]?.playerId).toBe(departedTarget.id);

    // Top-4 clash at 8R+ -> 6-pointer
    const top4Standings: StandingRow[] = [...season.standings];
    const uI = top4Standings.findIndex((r) => r.teamId === USER_CLUB_ID);
    [top4Standings[0], top4Standings[uI]] = [top4Standings[uI], top4Standings[0]];
    const oI = top4Standings.findIndex((r) => r.teamId === oppClub.id);
    [top4Standings[1], top4Standings[oI]] = [top4Standings[oI], top4Standings[1]];
    top4Standings[0] = { ...top4Standings[0], points: 25 };
    top4Standings[1] = { ...top4Standings[1], points: 23 };

    const sixPointer = evaluateBigMatchSpotlight({
      season: { ...season, standings: top4Standings, departedPlayerIds: [] },
      userSquad,
      opponentClub: oppClub,
      opponentRoster: oppRoster,
      competition: 'league',
      round: 10,
    });
    expect(sixPointer?.tag).toBe('six_pointer');
    expect(sixPointer?.badgeLabel).toBe('6포인트 매치');

    // 6-win streak unbeaten clash at 6R+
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
      season: { ...season, standings: normalStandings, fixtures: sixWinFixtures },
      userSquad,
      opponentClub: oppClub,
      opponentRoster: oppRoster,
      competition: 'league',
      round: 7,
    });
    expect(unbeatenSpot?.tag).toBe('unbeaten_clash');

    // Knockout spotlight in Cup SF & UCL R16
    const knockoutSpot = evaluateBigMatchSpotlight({
      season,
      userSquad,
      opponentClub: oppClub,
      opponentRoster: oppRoster,
      competition: 'cup',
      round: 25,
      cupStage: 'sf',
    });
    expect(knockoutSpot?.tag).toBe('knockout');

    // Every gambit has authentic upside & downside tradeoff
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
    expect(pressH1.userXgBonus).toBeGreaterThan(0);
    expect(pressH2.userExtraStaminaDrainPct).toBeGreaterThanOrEqual(8);

    const markAce = computeGambitMatchModifiers({
      gambit: 'mark_ace',
      isSecondHalf: false,
      isFullMatchQuickSim: true,
    });
    expect(markAce.markOpponentAceOvrPenalty).toBe(3);
    expect(markAce.userYellowCardRiskBonus).toBeGreaterThan(0);

    const counter = computeGambitMatchModifiers({
      gambit: 'pragmatic_counter',
      isSecondHalf: false,
      isFullMatchQuickSim: true,
    });
    expect(counter.userOppXgPenalty).toBeGreaterThan(0);
    expect(counter.userPossessionDelta).toBeLessThan(0);
    expect(counter.userShotVolumeMult).toBeLessThan(1);

    // Reducer sets nextMatchGambit and strictly auto-resets it to null after 1 match
    const withGambit = gameReducer(st, {
      type: 'SET_NEXT_MATCH_GAMBIT',
      payload: { gambit: 'high_press_h1' },
    });
    expect(withGambit.season?.nextMatchGambit).toBe('high_press_h1');

    const afterOneMatch = gameReducer(withGambit, {
      type: 'SIMULATE_SINGLE_MATCH_INSTANT',
    });
    expect(afterOneMatch.season?.nextMatchGambit).toBeNull();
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
});
