import { describe, expect, it } from 'vitest';
import {
  ALL_MANAGER_EVENTS,
  assembleManagerEvent,
  pickNextManagerEvent,
  resolveManagerEventChoice,
} from '../data/managerEvents';
import {
  MANAGER_EVENT_ID_GUARDS,
  isManagerEventAllowed,
} from '../data/managerEventGuards';
import {
  collectEligibleManagerEvents,
  detectManagerMoments,
  MOMENT_POPUP_MIN_GAP,
  MOMENT_POPUP_SEASON_CAP,
  pickInboxEvent,
  pickMomentEvent,
  routeManagerEvent,
} from '../engine/managerMomentEngine';
import { createDefaultCondition } from '../engine/conditionEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import { createMatchRng } from '../engine/matchSeed';
import type { ManagerMomentContext } from '../types/managerMoment';
import type { ManagerEventsState, ManagerEventTemplate, PlayerConditionMap } from '../types/condition';
import type { Player } from '../types/player';

function context(over: Partial<ManagerMomentContext> = {}): ManagerMomentContext {
  return {
    competition: 'league', round: 15, totalRounds: 38, leagueSize: 20, outcome: 'D', userGoals: 1, oppGoals: 1,
    userXg: 1.1, decidedOnPenalties: false, comeback: false, wasHome: true, opponentRankGap: 0, userRank: 9,
    pointsBehindLeader: 14, pointsAboveUclLine: -9, pointsAboveDrop: 11, winStreak: 0, lossStreak: 0,
    cleanSheetStreak: 0, unbeatenStreak: 1,
    next: { kind: 'league', opponentName: '리버풀', opponentRank: 12, isHome: true, isLateRound: false },
    isStoryMode: false,
    ...over,
  };
}

const outfield = ACTIVE_PLAYERS.filter((p) => p.position !== 'GK').slice(0, 15);
const keeper = ACTIVE_PLAYERS.find((p) => p.position === 'GK')!;
const starters: Player[] = [keeper, ...outfield.slice(0, 10)];
const bench: Player[] = outfield.slice(10, 15);
const conditions: PlayerConditionMap = Object.fromEntries([...starters, ...bench].map((p) => [p.id, createDefaultCondition()]));
const view = { starters, bench, conditions, ratings: {}, momPlayerId: null, lastMatch: null, userClubId: 'user-club' };

describe('v12.91 only matches that matter stop the season', () => {
  it('an ordinary draw is no moment, a third defeat in a row is', () => {
    expect(detectManagerMoments(context())).toEqual([]);
    expect(detectManagerMoments(context({ outcome: 'L', userGoals: 0, lossStreak: 3 }))).toContain('losing_streak');
    expect(detectManagerMoments(context({ outcome: 'L', userGoals: 0, lossStreak: 2 }))).toEqual([]);
  });

  it('the run-in asks about the table line the club is really near', () => {
    const late = { round: 33 };
    expect(detectManagerMoments(context({ ...late, userRank: 2, pointsBehindLeader: 3 }))).toContain('title_decider');
    expect(detectManagerMoments(context({ ...late, userRank: 17, pointsAboveDrop: 2 }))).toContain('relegation_decider');
    expect(detectManagerMoments(context({ ...late, userRank: 5, pointsAboveUclLine: -2 }))).toContain('ucl_decider');
    expect(detectManagerMoments(context({ ...late }))).toEqual([]);
  });

  it('a UCL league-phase match is not a knockout tie', () => {
    const next = { opponentName: '인테르', opponentRank: 3, isHome: true, isLateRound: false };
    expect(detectManagerMoments(context({ competition: 'ucl', next: { kind: 'ucl_league', ...next } }))).not.toContain('knockout_eve');
    expect(detectManagerMoments(context({ competition: 'ucl', next: { kind: 'ucl_knockout', ...next } }))).toContain('knockout_eve');
    const cupTalk = ALL_MANAGER_EVENTS.filter((e) => e.trigger === 'cup_or_ucl');
    expect(cupTalk.length).toBeGreaterThan(0);
    for (const e of cupTalk) {
      expect(isManagerEventAllowed(e, context({ next: { kind: 'ucl_league', ...next } })), e.id).toBe(false);
    }
  });

  it('keeps a gap between scenes, a season cap, and stays silent in the last round', () => {
    const base = { moments: ['heavy_loss' as const], matchesSincePopup: 9, popupsThisSeason: 0, matchesSinceQuestion: 9, isFinalRound: false, phoneAvailable: true };
    expect(routeManagerEvent(base)).toBe('popup');
    expect(routeManagerEvent({ ...base, matchesSincePopup: MOMENT_POPUP_MIN_GAP - 1 })).toBe('inbox');
    expect(routeManagerEvent({ ...base, popupsThisSeason: MOMENT_POPUP_SEASON_CAP })).toBe('inbox');
    expect(routeManagerEvent({ ...base, isFinalRound: true })).toBe('none');
    // story mode has no phone: an ordinary match there passes in silence
    expect(routeManagerEvent({ ...base, moments: [], phoneAvailable: false })).toBe('none');
  });
});

describe('v12.91 an event never contradicts the match', () => {
  it('every id rule belongs to a real event', () => {
    const ids = new Set(ALL_MANAGER_EVENTS.map((e) => e.id));
    for (const id of Object.keys(MANAGER_EVENT_ID_GUARDS)) expect(ids.has(id), id).toBe(true);
  });

  it('no praise after a defeat, no blame after a win, no away talk before a home match', () => {
    const allowed = (c: ManagerMomentContext) => new Set(ALL_MANAGER_EVENTS.filter((e) => isManagerEventAllowed(e, c)).map((e) => e.id));
    const lost = allowed(context({ outcome: 'L', userGoals: 0, oppGoals: 3, lossStreak: 1, unbeatenStreak: 0 }));
    for (const id of ['pc_pos_04_mf_engine_praise', 'pc_plr_01_mom_superstar', 'pc_team_07_big_win_party']) expect(lost.has(id), id).toBe(false);
    expect(lost.has('lr_team_05_heavy_loss_recovery')).toBe(true);
    const won = allowed(context({ outcome: 'W', userGoals: 5, oppGoals: 3, userXg: 2.8, winStreak: 1 }));
    for (const id of ['pc_pos_03_df_conceded_many', 'pc_team_23_xg_clinical_studio', 'pc_team_13_tactic_predictable']) expect(won.has(id), id).toBe(false);
    const strongHome = allowed(context({ next: { kind: 'league', opponentName: '아스널', opponentRank: 2, isHome: true, isLateRound: false } }));
    for (const id of ['pc_team_16_away_curse', 'lr_team_11_away_bus_rally', 'lr_player_17_away_bus_ace_chat']) expect(strongHome.has(id), id).toBe(false);
  });

  it('title talk waits for the run-in', () => {
    const next = { kind: 'league' as const, opponentName: '아스널', opponentRank: 1, isHome: true, isLateRound: false };
    const early = context({ round: 2, userRank: 2, pointsBehindLeader: 0, next });
    const late = context({ round: 32, userRank: 2, pointsBehindLeader: 3, next });
    const race = ALL_MANAGER_EVENTS.filter((e) => e.trigger === 'title_race');
    expect(race.every((e) => !isManagerEventAllowed(e, early))).toBe(true);
    expect(race.every((e) => isManagerEventAllowed(e, late))).toBe(true);
  });

  it('the player consoled for a mistake is the one who had the worst match', () => {
    const worst = starters[4];
    const ratings = Object.fromEntries(starters.map((p) => [p.id, p.id === worst.id ? 5.4 : 6.9]));
    const found = collectEligibleManagerEvents({
      context: context({ outcome: 'L', userGoals: 0, lossStreak: 3, unbeatenStreak: 0 }),
      view: { ...view, ratings },
      usedEventIds: [],
      seed: 'x',
    }).find((e) => e.templateId === 'lr_plr_10_clutch_mistake_console');
    expect(found?.target?.id).toBe(worst.id);
  });

  it('the same match always picks the same event', () => {
    const args = { context: context({ outcome: 'W', userGoals: 4, oppGoals: 0, winStreak: 1 }), view, usedEventIds: [], seed: 'club|s1|league|r9|m9' };
    const moments = detectManagerMoments(args.context);
    expect(moments).toContain('big_win');
    expect(pickMomentEvent({ ...args, moments })?.templateId).toBe(pickMomentEvent({ ...args, moments })?.templateId);
    expect(pickInboxEvent(args)?.templateId).toBe(pickInboxEvent(args)?.templateId);
  });
});

describe('v12.91 morale stays inside the range of the answer', () => {
  const template = ALL_MANAGER_EVENTS.find((e) => e.id === 'lr_plr_05_bench_unhappy_talk')!;
  const player = bench[0];
  const make = (morale: number) => {
    const map = { ...conditions, [player.id]: { ...conditions[player.id], morale } };
    const event = assembleManagerEvent({
      template, targetPlayer: player, streak: 2, starters, bench, conditionMap: map, teamName: '우리 팀', managerName: '감독', userRank: 5,
    });
    return { map, event };
  };

  it('a safe answer never lifts a player past +3, and the result shows what really moved', () => {
    for (const start of [1, 2, 3, 4]) {
      const { map, event } = make(start);
      const safe = event.choices.filter((c) => c.riskTier === 'safe');
      expect(safe.length).toBeGreaterThan(0);
      for (const c of safe) {
        const res = resolveManagerEventChoice({ event, choiceId: c.id, starters, bench, conditionMap: map, currentTeamMorale: 0, rng: () => 0 });
        const after = res.nextConditionMap[player.id].morale;
        expect(after).toBeLessThanOrEqual(Math.max(3, start));
        const own = res.resolution.outcomes.find((o) => o.label === event.targetPlayerName);
        if (own) expect(Math.abs(own.delta)).toBeLessThanOrEqual(Math.abs(after - start) + 1);
        if (own && after === start && res.resolution.outcomes.length === 1) expect(own.delta).toBe(0);
      }
    }
  });

  it('멀티의 질문도 결과, 순위, 다음 경기와 어긋나지 않는다', () => {
    const lost = context({ outcome: 'L', userGoals: 0, oppGoals: 2, userRank: 15, lossStreak: 1, unbeatenStreak: 0 });
    const eventsState = {
      usedEventIds: [], matchesSinceLastEvent: 99, activeEvent: null, lastResolution: null, teamMorale: 0,
      recentWinStreak: 0, recentLossStreak: 1, recentCleanSheetStreak: 0, recentUnbeatenStreak: 0,
    } as unknown as ManagerEventsState;
    const pick = (seed: string, isAllowed?: (t: ManagerEventTemplate) => boolean) => {
      return pickNextManagerEvent({
        eventsState, starters, bench, conditionMap: conditions, teamName: '우리 팀', managerName: '김',
        nextOpponentName: '리버풀', nextOpponentRank: 12, userRank: 15, isAllowed,
        rng: createMatchRng(seed),
      });
    };
    for (let i = 0; i < 120; i += 1) {
      const event = pick(`mp-${i}`, (t) => isManagerEventAllowed(t, lost));
      const template = ALL_MANAGER_EVENTS.find((t) => t.id === event?.templateId);
      expect(template && isManagerEventAllowed(template, lost), event?.templateId).toBe(true);
    }
  });
});
