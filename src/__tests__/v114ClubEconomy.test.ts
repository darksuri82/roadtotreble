import { describe, expect, it } from 'vitest';
import {
  ALL_MANAGER_EVENTS,
  COMMERCIAL_EVENT_MAX_PER_SEASON,
  pickNextManagerEvent,
  resolveManagerEventChoice,
} from '../data/managerEvents';
import { COMMERCIAL_MANAGER_EVENTS } from '../data/managerEventsCommercial';
import {
  COMMERCIAL_EVENT_TEMPLATES,
  SQUAD_EXODUS_TEMPLATES,
  TICKET_SELLOUT_TEMPLATES,
  TICKET_SLUMP_TEMPLATES,
} from '../data/newsTemplates';
import { SCENE_META } from '../components/common/PixelEventSceneBanner';
import { createDefaultManagerEventsState } from '../engine/conditionEngine';
import { ACTIVE_PLAYERS, getLeagueById } from '../engine/dataLoader';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { generateRoundNewsFeed } from '../engine/newsEngine';
import {
  computeOffseasonFinanceSummary,
  computeSeasonMatchdayRevenue,
} from '../engine/offseasonEngine';
import { createInitialStandings } from '../engine/standingsEngine';
import {
  compactGameStateForStorage,
  createInitialState,
  gameReducer,
} from '../store/GameContext';
import type { DomesticCupState } from '../types/cup';
import type {
  CommercialNewsCue,
  DepartedCorePlayerRecord,
} from '../types/dynasty';
import type { Club, MatchResult } from '../types/league';
import type { Player } from '../types/player';
import type { UclTournamentState } from '../types/ucl';

const META_TERMS = /(^|[^A-Za-z])AI([^A-Za-z]|$)|봇|컴퓨터/;

function makePlayer(overrides: Partial<Player> & { id: string }): Player {
  const base = ACTIVE_PLAYERS[0];
  return {
    ...base,
    isLegend: false,
    awakening: undefined,
    ...overrides,
  };
}

function makeMatch(params: {
  round: number;
  homeTeamId: string;
  awayTeamId: string;
  homeGoals: number;
  awayGoals: number;
  competition?: 'league' | 'cup' | 'ucl';
  competitionLabel?: string;
}): MatchResult {
  return {
    fixtureId: `m-${params.competition ?? 'league'}-${params.round}-${params.homeTeamId}`,
    round: params.round,
    homeTeamId: params.homeTeamId,
    awayTeamId: params.awayTeamId,
    homeGoals: params.homeGoals,
    awayGoals: params.awayGoals,
    homeXg: params.homeGoals + 0.2,
    awayXg: params.awayGoals + 0.1,
    homePossession: 54,
    homeShots: 14,
    awayShots: 8,
    homeShotsOnTarget: 6,
    awayShotsOnTarget: 3,
    homeTactic: 'gegenpressing',
    awayTactic: 'balanced',
    homeFormation: '4-3-3',
    awayFormation: '4-4-2',
    homeTacticBonus: 0,
    awayTacticBonus: 0,
    events: [],
    playerRatings: [],
    momPlayerId: 'u-p1',
    momPlayerName: 'Ace',
    momRating: 8.1,
    competition: params.competition ?? 'league',
    competitionLabel: params.competitionLabel,
  };
}

describe('v11.4.0 Club Economy · Matchday Revenue · Commercial Events · Fan Exodus News', () => {
  it('1) balances 3 scenarios (Mid-table / League Champ+UCL QF / Treble) without forced wipeout or runaway inflation', () => {
    // Mid-table squad (~€810M draft cost: 16 players avg ~€50.6M -> OVR 84 = €50M)
    const midSquad = Array.from({ length: 16 }, (_, i) =>
      makePlayer({ id: `mid-${i}`, ovr: i < 11 ? 84 : 83 }),
    );
    const cupR16: DomesticCupState = {
      meta: { leagueId: 'epl', id: 'fa', name: 'FA Cup', koreanName: 'FA컵', accentColor: '#ef4444' },
      triggerRounds: [8, 16, 24, 32],
      participantIds: [USER_CLUB_ID],
      currentStage: 'r16',
      pendingStage: null,
      rounds: { r16: [], qf: [], sf: [], final: [] },
      userEliminatedAt: 'r16',
      championTeamId: 'other',
      completed: true,
    };

    const caseA = computeOffseasonFinanceSummary({
      leagueRank: 8,
      leagueSize: 20,
      cup: cupR16,
      ucl: null,
      squad: midSquad,
      carryOverCashM: 15,
      matchdayRevenueM: 15,
      commercialRevenueM: 8,
    });
    expect(caseA.leaguePrizeM).toBe(112);
    expect(caseA.cupPrizeM).toBe(3);
    expect(caseA.netOffseasonCashM).toBeGreaterThanOrEqual(25);
    expect(caseA.totalCashAfterM).toBeGreaterThanOrEqual(40);
    expect(caseA.totalCashAfterM).toBeLessThan(110);

    // Case B: League 1st + Cup SF + UCL QF (5W 2D 1L Top-8)
    const cupSf: DomesticCupState = { ...cupR16, userEliminatedAt: 'sf' };
    const uclQf = {
      userParticipated: true,
      userEliminatedAt: 'qf',
      championTeamId: 'other',
      userLeaguePhaseRank: 6,
      standings: [
        {
          teamId: USER_CLUB_ID,
          teamName: '우리FC',
          shortName: 'OUR',
          primaryColor: '#10b981',
          played: 8,
          won: 5,
          drawn: 2,
          lost: 1,
          goalsFor: 16,
          goalsAgainst: 7,
          goalDifference: 9,
          points: 17,
          isUser: true,
        },
      ],
    } as unknown as UclTournamentState;

    const champSquad = [
      makePlayer({ id: 'cls-1', ovr: 92, isLegend: true }),
      makePlayer({ id: 'ss-1', ovr: 89 }),
      makePlayer({ id: 'ss-2', ovr: 88 }),
      makePlayer({
        id: 'awk-1',
        ovr: 87,
        awakening: {
          originalOvr: 80,
          ovrGain: 7,
          round: 20,
          competition: 'league',
          statDeltas: [],
          awakenedSeasonNumber: 1,
        },
      }),
      ...Array.from({ length: 12 }, (_, i) =>
        makePlayer({ id: `ch-${i}`, ovr: i < 7 ? 84 : 79 }),
      ),
    ];
    const caseB = computeOffseasonFinanceSummary({
      leagueRank: 1,
      leagueSize: 20,
      cup: cupSf,
      ucl: uclQf,
      squad: champSquad,
      carryOverCashM: 15,
      matchdayRevenueM: 24,
      commercialRevenueM: 14,
    });
    expect(caseB.uclLeaguePhaseBonusM).toBe(13); // 5*1.5 + 2*0.75 + 4
    expect(caseB.uclKnockoutPrizeM).toBe(26);
    expect(caseB.uclPrizeM).toBe(39);
    expect(caseB.netOffseasonCashM).toBeGreaterThanOrEqual(45);
    expect(caseB.netOffseasonCashM).toBeLessThanOrEqual(135);

    // Case C: Treble (League 1st + Cup Winner + UCL Winner 7W 1D 0L Top-8)
    const cupWin: DomesticCupState = {
      ...cupR16,
      userEliminatedAt: null,
      championTeamId: USER_CLUB_ID,
    };
    const uclWin = {
      userParticipated: true,
      userEliminatedAt: null,
      championTeamId: USER_CLUB_ID,
      userLeaguePhaseRank: 1,
      standings: [
        {
          teamId: USER_CLUB_ID,
          teamName: '우리FC',
          shortName: 'OUR',
          primaryColor: '#10b981',
          played: 8,
          won: 7,
          drawn: 1,
          lost: 0,
          goalsFor: 22,
          goalsAgainst: 5,
          goalDifference: 17,
          points: 22,
          isUser: true,
        },
      ],
    } as unknown as UclTournamentState;

    const caseC = computeOffseasonFinanceSummary({
      leagueRank: 1,
      leagueSize: 20,
      cup: cupWin,
      ucl: uclWin,
      squad: champSquad,
      carryOverCashM: 15,
      matchdayRevenueM: 30,
      commercialRevenueM: 26,
    });
    expect(caseC.cupPrizeM).toBe(36);
    expect(caseC.uclPrizeM).toBe(97); // 15 (7*1.5+1*0.75+4) + 82
    expect(caseC.totalCashAfterM).toBeGreaterThanOrEqual(150);
    expect(caseC.totalCashAfterM).toBeLessThanOrEqual(260);
  });

  it('2) deducts commercial losses from settlement & carry-over while strictly clamping final cash >= €0M', () => {
    const expensiveSquad = Array.from({ length: 16 }, (_, i) =>
      makePlayer({ id: `exp-${i}`, ovr: 91 }),
    );
    const result = computeOffseasonFinanceSummary({
      leagueRank: 12,
      leagueSize: 20,
      cup: null,
      ucl: null,
      squad: expensiveSquad,
      carryOverCashM: 20,
      matchdayRevenueM: 12,
      commercialRevenueM: -10,
    });
    // Upkeep exceeds prize+matchday, so commercial -10M deducts from carry-over 20M -> 10M
    expect(result.commercialDeficitDeductedFromCarryM).toBe(10);
    expect(result.totalCashAfterM).toBe(10);

    // Extreme commercial loss > carry-over clamps safely at €0M (no negative bankruptcy)
    const floored = computeOffseasonFinanceSummary({
      leagueRank: 15,
      leagueSize: 20,
      cup: null,
      ucl: null,
      squad: expensiveSquad,
      carryOverCashM: 5,
      matchdayRevenueM: 10,
      commercialRevenueM: -18,
    });
    expect(floored.totalCashAfterM).toBe(0);
    expect(floored.netOffseasonCashM).toBe(0);
  });

  it('3) computes matchday revenue accurately and applies squad identity penalty ONLY when genuinely severe', () => {
    const epl = getLeagueById('epl');
    const userClub: Club = {
      ...epl.clubs[0],
      id: USER_CLUB_ID,
      name: '우리FC',
      shortName: 'OUR',
      isUser: true,
    };
    const clubs: Club[] = [userClub, ...epl.clubs.slice(1)];
    const standings = createInitialStandings(clubs);
    const bigOpp = clubs.find((c) => !c.isUser && (c.att + c.mid + c.def) / 3 >= 81) ?? clubs[1];

    const strongMatches: MatchResult[] = [
      makeMatch({ round: 1, homeTeamId: USER_CLUB_ID, awayTeamId: bigOpp.id, homeGoals: 4, awayGoals: 1 }),
      makeMatch({ round: 2, homeTeamId: USER_CLUB_ID, awayTeamId: clubs[2].id, homeGoals: 3, awayGoals: 0 }),
      makeMatch({ round: 3, homeTeamId: USER_CLUB_ID, awayTeamId: clubs[3].id, homeGoals: 3, awayGoals: 1 }),
      makeMatch({ round: 4, homeTeamId: USER_CLUB_ID, awayTeamId: bigOpp.id, homeGoals: 3, awayGoals: 0, competition: 'ucl', competitionLabel: 'UCL 8강 1차전' }),
    ];
    const starSquad = [
      makePlayer({ id: 's1', ovr: 90, position: 'FW' }),
      makePlayer({ id: 's2', ovr: 92, isLegend: true, position: 'MF' }),
      makePlayer({
        id: 's3',
        ovr: 86,
        position: 'DF',
        awakening: {
          originalOvr: 79,
          ovrGain: 7,
          round: 10,
          competition: 'league',
          statDeltas: [],
          awakenedSeasonNumber: 1,
        },
      }),
    ];

    // Normal 2 trades -> ZERO identity penalty!
    const healthy = computeSeasonMatchdayRevenue({
      leagueMatches: strongMatches.slice(0, 3),
      uclMatches: strongMatches.slice(3),
      clubs,
      standings,
      squad: starSquad,
      seasonNumber: 1,
      seasonTurnoverCount: 2,
      departedCorePlayers: [
        {
          playerId: 'one-dep',
          name: '한명',
          position: 'DF',
          ovr: 85,
          wasOriginal: true,
          wasAwakened: false,
          departureKind: 'trade',
          round: 10,
        },
      ],
    });
    expect(healthy.squadIdentityPenaltyM).toBe(0);
    expect(healthy.totalMatchdayRevenueM).toBeGreaterThanOrEqual(22);

    // Severe dismantling of Iron Back-Four (2+ core DF dumped + 6 total churn) -> triggers penalty!
    const dismantledDfs: DepartedCorePlayerRecord[] = [
      { playerId: 'df1', name: '반다이크', position: 'DF', ovr: 89, wasOriginal: true, wasAwakened: false, departureKind: 'trade', round: 10 },
      { playerId: 'df2', name: '살리바', position: 'DF', ovr: 88, wasOriginal: true, wasAwakened: false, departureKind: 'trade', round: 19 },
    ];
    const severe = computeSeasonMatchdayRevenue({
      leagueMatches: strongMatches.slice(0, 3),
      uclMatches: strongMatches.slice(3),
      clubs,
      standings,
      squad: starSquad,
      seasonNumber: 1,
      seasonTurnoverCount: 6,
      departedCorePlayers: dismantledDfs,
    });
    expect(severe.squadIdentityPenaltyM).toBeLessThan(0);
    expect(severe.dismantledLine).toBe('DF');
    expect(severe.totalMatchdayRevenueM).toBeLessThan(healthy.totalMatchdayRevenueM);
  });

  it('4) defines 15 commercial scenarios with valid bespoke scenes, deferred effects, and zero meta terms', () => {
    expect(COMMERCIAL_MANAGER_EVENTS.length).toBe(15);
    const sceneSet = new Set<string>();

    for (const ev of COMMERCIAL_MANAGER_EVENTS) {
      expect(ev.category).toBe('commercial');
      expect(ev.choices).toHaveLength(3);
      expect(ev.sceneIdOverride).toBeTruthy();
      expect(SCENE_META[ev.sceneIdOverride!]).toBeDefined();
      sceneSet.add(ev.sceneIdOverride!);

      const texts = [
        ev.title,
        ev.speakerLabel,
        ev.prompt,
        ...ev.choices.flatMap((c) => [
          c.label,
          c.toneTag,
          c.quote,
          c.previewCashTag ?? '',
          c.successEffect.reactionText,
          c.successEffect.newsHeadlineTemplate ?? '',
          c.failEffect?.reactionText ?? '',
          c.failEffect?.newsHeadlineTemplate ?? '',
        ]),
      ];
      for (const t of texts) {
        expect(META_TERMS.test(t)).toBe(false);
      }
    }
    // At least 6 distinct commercial pixel-art scenes used across the 15 scenarios
    expect(sceneSet.size).toBeGreaterThanOrEqual(6);
    // Commercial events are strictly excluded from ALL_MANAGER_EVENTS (protects MP & legacy callers)
    expect(ALL_MANAGER_EVENTS.some((e) => e.category === 'commercial')).toBe(false);
  });

  it('5) enforces strict mode isolation (Story/MP blocked by default) and seasonal cap on commercial events', () => {
    const squad = ACTIVE_PLAYERS.slice(0, 16);
    const baseState = {
      ...createDefaultManagerEventsState(),
      matchesSinceLastEvent: 4,
    };

    // Default (allowCommercialEvents omitted -> false, as used by Multiplayer & Story Mode)
    for (let i = 0; i < 40; i += 1) {
      const picked = pickNextManagerEvent({
        eventsState: baseState,
        starters: squad.slice(0, 11),
        bench: squad.slice(11),
        conditionMap: {},
        teamName: '우리FC',
        managerName: '홍길동',
        nextOpponentName: '아스널',
        userRank: 3,
        rng: () => 0.01, // low rng would always trigger commercial if allowed
      });
      expect(picked).not.toBeNull();
      expect(picked!.category).not.toBe('commercial');
    }

    // Solo/Dynasty allowed with low rng -> triggers commercial event & resolves with deferred cash metadata
    const comEvent = pickNextManagerEvent({
      eventsState: baseState,
      starters: squad.slice(0, 11),
      bench: squad.slice(11),
      conditionMap: {},
      teamName: '우리FC',
      managerName: '홍길동',
      nextOpponentName: '아스널',
      userRank: 2,
      allowCommercialEvents: true,
      commercialEventsTriggeredCount: 0,
      matchesSinceLastCommercialEvent: 10,
      matchesPlayed: 10,
      rng: () => 0.05,
    });
    expect(comEvent).not.toBeNull();
    expect(comEvent!.category).toBe('commercial');

    const resolved = resolveManagerEventChoice({
      event: comEvent!,
      choiceId: comEvent!.choices[0].id,
      starters: squad.slice(0, 11),
      bench: squad.slice(11),
      conditionMap: {},
      currentTeamMorale: 0,
      rng: () => 0.5,
    });
    expect(resolved.resolution.category).toBe('commercial');
    expect(typeof resolved.resolution.deferredCashDeltaM).toBe('number');

    // Hard cap COMMERCIAL_EVENT_MAX_PER_SEASON (4) blocks further commercial events
    const capped = pickNextManagerEvent({
      eventsState: baseState,
      starters: squad.slice(0, 11),
      bench: squad.slice(11),
      conditionMap: {},
      teamName: '우리FC',
      managerName: '홍길동',
      nextOpponentName: '아스널',
      userRank: 2,
      allowCommercialEvents: true,
      commercialEventsTriggeredCount: COMMERCIAL_EVENT_MAX_PER_SEASON,
      matchesSinceLastCommercialEvent: 12,
      matchesPlayed: 30,
      rng: () => 0.01,
    });
    expect(capped).not.toBeNull();
    expect(capped!.category).not.toBe('commercial');
  });

  it('6) generates commercial, fan-exodus ("철의 포백"), and matchday boom news with zero meta terms', () => {
    const epl = getLeagueById('epl');
    const userClub: Club = {
      ...epl.clubs[0],
      id: USER_CLUB_ID,
      name: '우리FC',
      shortName: 'OUR',
      isUser: true,
    };
    const clubs: Club[] = [userClub, ...epl.clubs.slice(1)];
    const standings = createInitialStandings(clubs);
    const squad = ACTIVE_PLAYERS.slice(0, 16);

    const commercialCue: CommercialNewsCue = {
      id: 'cnews-test-1',
      eventTitle: '유니폼 가슴 메인 스폰서 입찰전',
      chosenLabel: '크립토·베팅 기업 초고액 베팅',
      headline: '[충격] 우리FC 크립토 스폰서 규제 철퇴·지급 불능! 유니폼 교체비까지 적자',
      reactionText: '스폰서가 파산하며 -€6M 손실이 발생했습니다.',
      deferredCashDeltaM: -6,
      ticketRevenueDeltaM: 0,
      tone: 'deficit',
      round: 14,
      competition: 'league',
    };

    const feed = generateRoundNewsFeed({
      seasonNumber: 1,
      round: 14,
      totalRounds: 38,
      competition: 'league',
      leagueId: 'epl',
      userClubName: '우리FC',
      formation: '4-3-3',
      activeTactic: 'gegenpressing',
      starters: squad.slice(0, 11),
      bench: squad.slice(11),
      clubs,
      aiRosters: {},
      standings,
      transferWindows: [10, 19, 28],
      completedWindows: [1],
      lastUserMatch: makeMatch({
        round: 14,
        homeTeamId: USER_CLUB_ID,
        awayTeamId: clubs[1].id,
        homeGoals: 3,
        awayGoals: 0,
      }),
      allPlayerStats: {},
      pendingCommercialNews: [commercialCue],
      seasonTurnoverCount: 6,
      departedCorePlayers: [
        { playerId: 'df1', name: '살리바', position: 'DF', ovr: 88, wasOriginal: true, wasAwakened: false, departureKind: 'trade', round: 10 },
        { playerId: 'df2', name: '반다이크', position: 'DF', ovr: 89, wasOriginal: true, wasAwakened: false, departureKind: 'trade', round: 14 },
      ],
      matchdayBreakdown: {
        baseHomeGateM: 10,
        bigMatchBonusM: 6,
        attackEntertainmentBonusM: 5,
        starPowerBonusM: 5,
        commercialTicketDeltaM: 0,
        squadIdentityPenaltyM: -4,
        squadIdentityPenaltyReason: '수비 핵심 라인 해체 · 팬심 이탈 (-€4M)',
        dismantledLine: 'DF',
        totalMatchdayRevenueM: 22,
        avgAttendancePct: 84,
        homeMatchesPlayed: 7,
        selloutCount: 4,
        currentSelloutStreak: 0,
        goalsPerMatch: 2.3,
        starPowerCount: 2,
        fanSentiment: 'boycott',
      },
    });

    expect(feed.items.some((it) => it.topicKey === `commercial-${commercialCue.id}`)).toBe(true);
    expect(feed.items.some((it) => it.topicKey?.startsWith('squad-exodus-DF'))).toBe(true);

    // Verify all new template banks are strictly free of meta terms
    const sampleCtx = {
      club: '우리FC',
      opp: '아스널',
      score: '3 - 0',
      rank: 1,
      points: 42,
      round: 16,
      mom: '손흥민',
      momRating: '8.7',
      formation: '4-3-3',
      tacticName: '게겐프레싱',
      player: '손흥민',
      playerOvr: 88,
      playerAge: 28,
      playerRating: '8.10',
      goals: 12,
      assists: 7,
      cleanSheets: 6,
      otherClub: '맨시티',
      otherRank: 2,
      otherPlayer: '홀란드',
      otherGoals: 11,
      ovrBefore: 80,
      ovrGain: 7,
      remAdapt: 1,
      nextWinRound: 19,
      streak: 4,
      attendancePct: 98,
      selloutStreak: 5,
      commercialHeadline: '우리FC 스폰서 체결',
      commercialCashDeltaM: 12,
      turnoverCount: 6,
      departedNames: '살리바·반다이크',
    };
    const allNewTemplates = [
      ...TICKET_SELLOUT_TEMPLATES,
      ...TICKET_SLUMP_TEMPLATES,
      ...COMMERCIAL_EVENT_TEMPLATES,
      ...SQUAD_EXODUS_TEMPLATES,
    ];
    for (const tpl of allNewTemplates) {
      const texts = [
        tpl.title(sampleCtx),
        tpl.body(sampleCtx),
        ...tpl.comments(sampleCtx).map((c) => c.text),
      ];
      for (const txt of texts) {
        expect(META_TERMS.test(txt)).toBe(false);
      }
    }
  });

  it('7) RESOLVE_MANAGER_EVENT defers commercial P&L strictly to offseason without touching mid-season transferCashM and persists cleanly', () => {
    const base = createInitialState();
    const starters = ACTIVE_PLAYERS.slice(0, 11);
    const bench = ACTIVE_PLAYERS.slice(11, 16);
    let st = gameReducer(
      { ...base, starters, bench },
      { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } },
    );
    expect(st.season).not.toBeNull();
    const budgetBefore = st.season!.budgetState?.transferCashM ?? 0;

    // Trigger a commercial event with guaranteed positive deferred cash (com_shirt_sponsor choice A = +€10M)
    const shirtEv = COMMERCIAL_MANAGER_EVENTS.find(
      (e) => e.id === 'com_shirt_sponsor',
    )!;
    const prevEvState = st.season!.managerEvents ?? createDefaultManagerEventsState();
    st = {
      ...st,
      season: {
        ...st.season!,
        managerEvents: {
          ...prevEvState,
          activeEvent: {
            templateId: shirtEv.id,
            category: 'commercial',
            sceneId: shirtEv.sceneIdOverride ?? 'commercial_boardroom',
            targetScope: shirtEv.targetScope,
            title: shirtEv.title,
            speakerLabel: shirtEv.speakerLabel,
            contextBadge: '구단 경영 · 스폰서',
            prompt: shirtEv.prompt,
            choices: shirtEv.choices,
          },
        },
      },
    };

    const resolvedState = gameReducer(st, {
      type: 'RESOLVE_MANAGER_EVENT',
      payload: { choiceId: 'a' },
    });

    // CRITICAL INVARIANT: mid-season transferCashM MUST NOT CHANGE!
    expect(resolvedState.season!.budgetState?.transferCashM ?? 0).toBe(budgetBefore);
    // Deferred settlement accumulator MUST record +€7M + decision log + dynasty dedup ID
    expect(resolvedState.season!.pendingCommercialRevenueM).toBe(7);
    expect(resolvedState.season!.commercialDecisionLogs?.length).toBe(1);
    expect(resolvedState.season!.commercialDecisionLogs?.[0].eventTitle).toBe(
      shirtEv.title,
    );
    expect(resolvedState.season!.pendingCommercialNews?.length).toBeGreaterThanOrEqual(
      1,
    );
    expect(resolvedState.dynasty?.usedCommercialEventIds).toContain(
      'com_shirt_sponsor',
    );

    // Compacting for localStorage must retain v11.4.0 fields without loss
    const compacted = compactGameStateForStorage(resolvedState);
    expect(compacted.season?.pendingCommercialRevenueM).toBe(7);
    expect(compacted.season?.commercialDecisionLogs?.length).toBe(1);
    expect(compacted.dynasty?.usedCommercialEventIds).toContain(
      'com_shirt_sponsor',
    );
  });
});
