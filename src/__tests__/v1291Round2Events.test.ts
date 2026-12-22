import { describe, expect, it } from 'vitest';
import seasonDashboardSrc from '../components/league/SeasonDashboard.tsx?raw';
import phoneClubSrc from '../components/phone/PhoneClubTab.tsx?raw';
import cardsSrc from '../components/common/ManagerChoiceCards.tsx?raw';
import {
  ALL_MANAGER_EVENTS,
  applyManagerEventVariant,
  assembleManagerEvent,
  isRightBeforeKickoff,
  previewChoiceStakes,
  resolveManagerEventChoice,
} from '../data/managerEvents';
import { isManagerEventAllowed, resolveManagerEventVariantId } from '../data/managerEventGuards';
import { COMMERCIAL_MANAGER_EVENTS } from '../data/managerEventsCommercial';
import { TITLE_COMMENT_POOLS, TITLE_KIND_TONE, TITLE_POST_TEMPLATES } from '../data/cupTitleRaceTemplates';
import type { TitleRaceContext } from '../data/cupTitleRaceTemplates';
import newsEngineSrc from '../engine/newsEngine.ts?raw';
import { SPONSOR_PERSONALITIES } from '../engine/clubBusinessEngine';
import { createDefaultCondition, formatMoraleLabel } from '../engine/conditionEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import { FACE_TO_FACE_EVENT_IDS, pickInboxEvent, pickMomentEvent } from '../engine/managerMomentEngine';
import { addInboxQuestion, addMomentFollowUp, createInboxState, recordInboxAnswer } from '../engine/managerPhoneEngine';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { ManagerEventTemplate, PlayerConditionMap } from '../types/condition';
import type { GameState } from '../types/game';
import type { ManagerMomentContext, NextFixtureContext } from '../types/managerMoment';
import type { Player } from '../types/player';

const LEAGUE_NEXT: NextFixtureContext = {
  kind: 'league', opponentName: '리버풀', opponentRank: 3, isHome: true, isLateRound: false,
};
const FINAL: NextFixtureContext = {
  kind: 'ucl_knockout', opponentName: '첼시', opponentRank: 2, isHome: true, isLateRound: true, isFinal: true, leg: 'single', label: 'UCL 결승',
};

function context(over: Partial<ManagerMomentContext> = {}): ManagerMomentContext {
  return {
    competition: 'league', round: 20, totalRounds: 38, leagueSize: 20, outcome: 'W', userGoals: 2, oppGoals: 1,
    userXg: 1.1, decidedOnPenalties: false, comeback: false, wasHome: true, opponentRankGap: 0, userRank: 3,
    pointsBehindLeader: 6, leadOverSecond: 0, pointsAboveUclLine: 4, pointsAboveDrop: 21, winStreak: 1, lossStreak: 0,
    cleanSheetStreak: 0, unbeatenStreak: 1, next: LEAGUE_NEXT, isStoryMode: false,
    ...over,
  };
}

const byId = (id: string): ManagerEventTemplate =>
  [...ALL_MANAGER_EVENTS, ...COMMERCIAL_MANAGER_EVENTS].find((e) => e.id === id)!;
const pick = (position: Player['position'], n: number, skip = 0) =>
  ACTIVE_PLAYERS.filter((p) => p.position === position).slice(skip, skip + n);
const starters: Player[] = [...pick('GK', 1), ...pick('DF', 4), ...pick('MF', 3), ...pick('FW', 3)];
const bench: Player[] = [...pick('GK', 1, 1), ...pick('DF', 1, 4), ...pick('MF', 2, 3), ...pick('FW', 1, 3)];
const moraleMap = (morale: (i: number) => number): PlayerConditionMap =>
  Object.fromEntries([...starters, ...bench].map((p, i) => [p.id, { ...createDefaultCondition(), morale: morale(i) }]));
const calm = moraleMap(() => 0);
const view = { starters, bench, conditions: calm, ratings: {}, momPlayerId: null, lastMatch: null, userClubId: 'user-club' };

function assemble(id: string, conditionMap = calm, variantId?: string) {
  const template = byId(id);
  return assembleManagerEvent({
    template, variantId, streak: 3, starters, bench, conditionMap, teamName: '우리 팀', managerName: '감독',
    nextOpponentName: '리버풀', userRank: 2, nextMatchLabel: '리그 21R 리버풀전 · 원정',
    ...(template.targetScope === 'player' ? { targetPlayer: starters[8] } : {}),
  });
}

describe('v12.91 a deal says once when its money comes, and it is the settlement after the season', () => {
  const effects = COMMERCIAL_MANAGER_EVENTS.flatMap((e) =>
    e.choices.flatMap((c) => [c.successEffect, ...(c.failEffect ? [c.failEffect] : [])].map((fx) => ({ at: `${e.id}/${c.id}`, fx }))),
  );

  it('every result with settlement money names that time once and never says it was paid already', () => {
    expect(COMMERCIAL_MANAGER_EVENTS).toHaveLength(15);
    for (const { at, fx } of effects) {
      const cash = fx.deferredCashDeltaM ?? 0;
      const ticket = fx.ticketRevenueDeltaM ?? 0;
      const said = fx.reactionText.match(/시즌이 끝나|시즌이 끝난|시즌 뒤|오프시즌/g) ?? [];
      expect(said, `${at}: ${fx.reactionText}`).toHaveLength(cash === 0 ? 0 : 1);
      if (cash !== 0) expect(fx.reactionText, at).toContain(`€${Math.abs(cash)}M`);
      if (ticket !== 0) expect(fx.reactionText, at).toContain(`€${Math.abs(ticket)}M`);
      expect(fx.reactionText, at).not.toMatch(/€\d+M[^.]*(받았|들어왔|보냈|벌었|썼|물었|돌려줬|사라졌|들었)|제때|제날짜/);
      expect(fx.newsHeadlineTemplate ?? '', at).not.toMatch(/전액 받았다|회수$/);
    }
  });

  it('the phone keeps the ticket money apart from the settlement, as the card showed it', () => {
    const state = addInboxQuestion(createInboxState(), {
      template: byId('com_shirt_sponsor'), streak: 2, opponentName: '본머스', rank: 4, captainName: null,
      seasonNumber: 1, round: 6, competition: 'league', matchIndex: 6,
    });
    const event = assemble('com_shirt_sponsor');
    const { resolution } = resolveManagerEventChoice({ event, choiceId: 'com_shirt_fan', starters, bench, conditionMap: calm, currentTeamMorale: 0 });
    expect(recordInboxAnswer(state, state.items[0].id, resolution).items[0]).toMatchObject({ cashDeltaM: 5, ticketDeltaM: 2 });
  });
});

describe('v12.91 the last season has no summer after it', () => {
  it('no deal is offered in it: the money would come after the last match', () => {
    const offers = (over: Partial<ManagerMomentContext>) => {
      const seen = new Set<string>();
      for (let i = 0; i < 200; i += 1) {
        const found = pickInboxEvent({
          context: context(over), view, usedEventIds: [], seed: `d${i}`,
          commercial: { sentThisSeason: 0, maxPerSeason: 4, matchesSinceLast: 20, excludedIds: [], dynastyUsedIds: [], matchesPlayed: 20 },
        });
        if (found?.template.category === 'commercial') seen.add(found.templateId);
        expect(found).not.toBeNull();
      }
      return seen.size;
    };
    expect(offers({})).toBeGreaterThan(10);
    expect(offers({ isLastSeason: true })).toBe(0);
    // "the next window" is still ahead before the winter one, and gone after it
    const at = (round: number, isLastSeason: boolean) => isManagerEventAllowed(byId('pc_team_05_transfer_rumor'), context({ round, isLastSeason }));
    expect([at(10, true), at(30, true), at(30, false)]).toEqual([true, false, true]);
  });

  it('a third season played out never sends one', () => {
    let state: GameState = createInitialState();
    const go = (action: Parameters<typeof gameReducer>[1]) => { state = gameReducer(state, action); };
    go({ type: 'START_NEW_CAREER' });
    go({ type: 'SELECT_CLUB_TIER', payload: { tier: 'small' } });
    go({ type: 'PROCEED_TO_MANAGER_ROULETTE' });
    go({ type: 'SELECT_MANAGER_TRAIT', payload: { traitId: MANAGER_TRAIT_LIST[0].id } });
    go({ type: 'CONFIRM_MANAGER_TRAIT' });
    go({ type: 'AUTO_COMPLETE_DRAFT' });
    go({ type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
    state = { ...state, season: { ...state.season!, seasonNumber: 3 } };
    for (let i = 0; i < 60 && state.phase === 'season' && state.season!.currentRound < 30; i += 1) {
      const season = state.season!;
      // nothing on the screen holds up the next round
      state = {
        ...state,
        season: {
          ...season,
          transferMarket: { ...season.transferMarket, isOpen: false },
          pendingInjuryAlerts: [], pendingAwakeningAlerts: [], pendingPremonitionAlerts: [],
          tacticalAdaptation: season.tacticalAdaptation ? { ...season.tacticalAdaptation, pendingAlert: null } : season.tacticalAdaptation,
          staffCoach: season.staffCoach ? { ...season.staffCoach, pendingSelection: null } : season.staffCoach,
          managerEvents: season.managerEvents ? { ...season.managerEvents, activeEvent: null, lastResolution: null } : season.managerEvents,
        } as typeof season,
      };
      go({ type: 'AUTO_OPTIMIZE_LINEUP' });
      go({ type: 'SIMULATE_SINGLE_MATCH_INSTANT' });
    }
    const last = state.season!;
    expect(last.currentRound).toBeGreaterThanOrEqual(18);
    expect(last.managerInbox!.items.filter((it) => it.templateId).length).toBeGreaterThan(2);
    expect(last.commercialEventsTriggeredCount ?? 0).toBe(0);
    expect(last.managerInbox!.items.some((it) => it.templateId?.startsWith('com_'))).toBe(false);
  }, 60000);

  it('the title is celebrated without a window, a renewal or a next year to plan', () => {
    const t = {
      club: '우리FC', rival: '리버풀', chaser: '리버풀', ourStar: '간판', ourStarStat: '리그 20골', points: 90, lead: 9, round: 35,
      remaining: 3, clinchTag: '3경기 남기고', score: '2-0', hero: '간판', heroRating: '8.0',
    } as TitleRaceContext;
    const wordsOf = (c: TitleRaceContext) => [
      ...TITLE_POST_TEMPLATES.crown.flatMap((p) => [p.title(c), p.body(c), ...p.comments(c).map((x) => x.text)]),
      ...Object.values(TITLE_COMMENT_POOLS[TITLE_KIND_TONE.title_clinched]).flatMap((pool) => pool.map((x) => x.text(c))),
    ].join(' ');
    expect(wordsOf(t)).toMatch(/이적시장/);
    expect(wordsOf({ ...t, isLastSeason: true })).not.toMatch(/이적시장|재계약|내년|다음 시즌|안 팔면|여름/);
    expect(TITLE_POST_TEMPLATES.crown.map((p) => p.comments({ ...t, isLastSeason: true }).length)).toEqual(TITLE_POST_TEMPLATES.crown.map((p) => p.comments(t).length));
    // the news round tells the race stories which season it is
    expect(newsEngineSrc).toMatch(/buildTitleRaceStories\(\{[^}]*isLastSeason: seasonNumber >= 3/);
  });
});

describe('v12.91 a text after a scene fits the hour of that scene', () => {
  const kickoff = ALL_MANAGER_EVENTS.filter((e) => isRightBeforeKickoff(e));

  it('knows every scene on the way out to the pitch', () => {
    const faceToFace = kickoff.filter((e) => FACE_TO_FACE_EVENT_IDS.has(e.id)).map((e) => e.id).sort();
    expect(faceToFace).toEqual([
      'lr_player_17_away_bus_ace_chat', 'lr_plr_06_ace_big_match_talk', 'lr_plr_12_ucl_revenge_fire', 'lr_pos_08_mf_cup_battle',
      'lr_team_02_big_match_hype', 'lr_team_03_cup_ucl_knockout', 'lr_team_11_away_bus_rally', 'pc_team_24_away_bus_hostile',
    ]);
    expect(isRightBeforeKickoff(byId('lr_team_09_midseason_team_dinner'))).toBe(false);
  });

  it('before a match nobody writes from home, from training or from the next day', () => {
    for (const t of kickoff) {
      const event = assemble(t.id);
      const lines = new Set<string>();
      for (const choice of event.choices) {
        for (const rng of [() => 0, () => 0.999]) {
          const { resolution } = resolveManagerEventChoice({ event, choiceId: choice.id, starters, bench, conditionMap: calm, currentTeamMorale: 0, rng });
          for (let i = 0; i < 40; i += 1) {
            const next = addMomentFollowUp(createInboxState(), {
              event, resolution, captainName: '주장', seasonNumber: 1, round: i, competition: 'league', matchIndex: i,
            });
            lines.add(next.items[0].text!);
          }
        }
      }
      expect(lines.size, t.id).toBeGreaterThanOrEqual(4);
      for (const s of lines) expect(s, t.id).not.toMatch(/집에|집 가|훈련|오후|내일|며칠|하루|자려고|쉬겠|회복조|인터뷰|기사|회견|식당/);
    }
  });
});

describe('v12.91 a final has no next round', () => {
  it('the dressing room before a final talks about the cup, not about going through', () => {
    const c = context({ competition: 'ucl', next: FINAL });
    const t = byId('lr_team_03_cup_ucl_knockout');
    expect(resolveManagerEventVariantId(t, c)).toBe('final');
    expect(resolveManagerEventVariantId(t, context({ next: { ...FINAL, isFinal: false } }))).toBeUndefined();
    for (const next of [FINAL, { ...FINAL, kind: 'cup' as const, label: 'FA컵 결승' }]) {
      const ctx = context({ competition: next.kind === 'cup' ? 'cup' : 'ucl', next });
      for (const e of ALL_MANAGER_EVENTS.filter((x) => isManagerEventAllowed(x, ctx))) {
        const v = applyManagerEventVariant(e, resolveManagerEventVariantId(e, ctx));
        const words = [v.prompt, ...v.choices.flatMap((ch) => [ch.quote, ch.successEffect.reactionText, ch.failEffect?.reactionText ?? ''])].join(' ');
        expect(words, e.id).not.toMatch(/다음 라운드|올라가기만|다음 상대/);
      }
    }
    // the scene that opens carries that wording
    let opened = 0;
    for (let i = 0; i < 200; i += 1) {
      const found = pickMomentEvent({ context: c, moments: ['knockout_eve'], view, usedEventIds: [], seed: `f${i}` });
      if (found?.templateId !== t.id) continue;
      opened += 1;
      expect(found.variantId).toBe('final');
    }
    expect(opened).toBeGreaterThan(0);
    expect(assemble(t.id, calm, 'final').choices[1].quote).toContain('컵만 들고 오자');
  });

  it('no camera phone in a story of 2003', () => {
    const c = context({ isStoryMode: true });
    const story = ALL_MANAGER_EVENTS.filter((e) => isManagerEventAllowed({ id: e.id, trigger: 'any' }, c));
    const texts = story.flatMap((e) => e.choices.flatMap((ch) => [ch.successEffect.reactionText, ch.failEffect?.reactionText ?? '']));
    expect(byId('pc_group_11_df_high_line_risk')).toBeTruthy();
    for (const s of texts) expect(s).not.toMatch(/(휴대폰|핸드폰)으로[^.]*찍/);
  });
});

describe('v12.91 the card and the result speak about the same morale', () => {
  const relief = ALL_MANAGER_EVENTS.flatMap((e) =>
    e.choices.filter((c) => c.successEffect.frozenReliefBonus).map((c) => ({ id: e.id, choiceId: c.id })),
  );

  it('relief for slumped players is on the card when there are any, with the same name', () => {
    expect(relief.length).toBeGreaterThan(10);
    const low = moraleMap((i) => (i < 5 ? -4 : 0));
    for (const { id, choiceId } of relief) {
      const event = assemble(id, low);
      const choice = event.choices.find((c) => c.id === choiceId)!;
      const card = previewChoiceStakes(event, choice).win;
      const { resolution } = resolveManagerEventChoice({ event, choiceId, starters, bench, conditionMap: low, currentTeamMorale: 0, rng: () => 0 });
      expect(card.map((s) => s.label), id).toContain('침체 선수 5명 사기');
      expect(resolution.outcomes.map((o) => `${o.label} 사기`), id).toContain('침체 선수 5명 사기');
      const calmEvent = assemble(id);
      expect(previewChoiceStakes(calmEvent, calmEvent.choices.find((c) => c.id === choiceId)!).win.map((s) => s.label).join(), id).not.toContain('침체');
    }
  });

  it('team, starters and bench have one name on both sides', () => {
    for (const e of [...ALL_MANAGER_EVENTS, ...COMMERCIAL_MANAGER_EVENTS].filter((t) => t.targetScope !== 'player')) {
      const event = assemble(e.id);
      for (const choice of event.choices) {
        const card = previewChoiceStakes(event, choice).win.filter((s) => s.delta !== undefined).map((s) => s.label);
        const { resolution } = resolveManagerEventChoice({ event, choiceId: choice.id, starters, bench, conditionMap: calm, currentTeamMorale: 0, rng: () => 0 });
        expect(resolution.outcomes.map((o) => `${o.label} 사기`).sort(), `${e.id}/${choice.id}`).toEqual(card.sort());
      }
    }
  });

  it('a smaller result says why', () => {
    const template = ALL_MANAGER_EVENTS.find((e) => e.targetScope === 'team' && e.choices.some((c) => (c.failEffect?.teamMoraleDelta ?? 0) <= -2))!;
    const choice = template.choices.find((c) => (c.failEffect?.teamMoraleDelta ?? 0) <= -2)!;
    const run = (map: PlayerConditionMap) =>
      resolveManagerEventChoice({ event: assemble(template.id, map), choiceId: choice.id, starters, bench, conditionMap: map, currentTeamMorale: 0, rng: () => 0.999 }).resolution.outcomes[0];
    expect(run(calm).limit).toBeUndefined();
    const stuck = run(moraleMap((i) => (i % 2 ? -5 : -4)));
    expect(stuck).toMatchObject({ label: '팀', delta: -1, limit: '일부는 이미 바닥' });
    expect(cardsSrc).toContain('o.limit');
  });

  it('team morale is a word and a number in the season header and on the phone', () => {
    expect([-5, -4, -2, 0, 3, 5].map(formatMoraleLabel)).toEqual(['바닥 -5', '저조 -4', '보통 -2', '보통 0', '상승 +3', '최고조 +5']);
    expect(seasonDashboardSrc).toContain('팀 사기 {formatMoraleLabel(teamMorale)}');
    expect(phoneClubSrc).toContain('value={formatMoraleLabel(morale)}');
  });

  it('a sponsor does not refuse in words what the button may win', () => {
    for (const p of Object.values(SPONSOR_PERSONALITIES)) {
      if (p.chance.goal_down > 0) expect(p.hint).not.toMatch(/목표는 깎아주지 않/);
    }
  });
});
