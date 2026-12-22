import { beforeAll, describe, expect, it } from 'vitest';
import officeSrc from '../components/club/ClubOfficePanels.tsx?raw';
import { SCENE_META } from '../components/common/PixelEventSceneBanner';
import {
  ALL_MANAGER_EVENTS,
  applyManagerEventVariant,
  assembleManagerEvent,
  getSceneMatchOutcome,
  looksAheadToNextMatch,
  resolveManagerEventChoice,
  resolveManagerEventSceneId,
} from '../data/managerEvents';
import { COMMERCIAL_MANAGER_EVENTS } from '../data/managerEventsCommercial';
import {
  isManagerEventAllowed,
  mentionsNextOpponent,
  resolveManagerEventVariantId,
} from '../data/managerEventGuards';
import {
  buildClubhouseSceneBundle,
  CLUBHOUSE_ZONE_DOORS,
  getZoneAtTile,
} from '../engine/clubhouseMapEngine';
import { carryManagerEventsToNewSeason, createDefaultCondition } from '../engine/conditionEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import {
  collectEligibleManagerEvents,
  detectManagerMoments,
  FACE_TO_FACE_EVENT_IDS,
  formatNextMatchLabel,
  pickInboxEvent,
  pickMomentEvent,
} from '../engine/managerMomentEngine';
import {
  addInboxQuestion,
  addMomentFollowUp,
  buildPhoneMessages,
  buildPhoneThreads,
  createInboxState,
  getInboxAnswerAudience,
  getInboxAttachmentScene,
  getInboxPromptText,
  matchesLeftToAnswer,
  rebuildInboxEvent,
  sanitizeInboxState,
  tickInbox,
} from '../engine/managerPhoneEngine';
import { recordStoryCompletionInCodex } from '../engine/storyModeEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import type {
  ManagerEventSceneId,
  ManagerEventTemplate,
  ManagerEventsState,
  PlayerConditionMap,
} from '../types/condition';
import type { GameState } from '../types/game';
import type { ManagerMomentContext, NextFixtureContext } from '../types/managerMoment';
import type { ManagerInboxItem } from '../types/managerPhone';
import type { Player } from '../types/player';

type GameAction = Parameters<typeof gameReducer>[1];

const LEAGUE_NEXT: NextFixtureContext = {
  kind: 'league', opponentName: '리버풀', opponentRank: 3, isHome: true, isLateRound: false,
};

function context(over: Partial<ManagerMomentContext> = {}): ManagerMomentContext {
  return {
    competition: 'league', round: 20, totalRounds: 38, leagueSize: 20, outcome: 'D', userGoals: 1, oppGoals: 1,
    userXg: 1.1, decidedOnPenalties: false, comeback: false, wasHome: true, opponentRankGap: 0, userRank: 9,
    pointsBehindLeader: 14, leadOverSecond: 0, pointsAboveUclLine: -9, pointsAboveDrop: 11, winStreak: 0, lossStreak: 0,
    cleanSheetStreak: 0, unbeatenStreak: 1, next: LEAGUE_NEXT, isStoryMode: false,
    ...over,
  };
}

const byId = (id: string): ManagerEventTemplate =>
  [...ALL_MANAGER_EVENTS, ...COMMERCIAL_MANAGER_EVENTS].find((e) => e.id === id)!;
const allowed = (id: string, over: Partial<ManagerMomentContext>) => isManagerEventAllowed(byId(id), context(over));

/** Every sentence of an event, in every wording it has. */
function textsOf(t: ManagerEventTemplate): string[] {
  return [undefined, ...(t.variants ?? []).map((v) => v.id)].flatMap((variantId) => {
    const v = applyManagerEventVariant(t, variantId);
    return [
      v.title, v.speakerLabel, v.prompt,
      ...v.choices.flatMap((c) => [
        c.label, c.quote, c.successEffect.reactionText, c.failEffect?.reactionText,
        c.successEffect.newsHeadlineTemplate, c.failEffect?.newsHeadlineTemplate,
      ]),
    ].filter((s): s is string => typeof s === 'string');
  });
}
const countIn = (list: readonly ManagerEventTemplate[], re: RegExp) =>
  list.filter((t) => textsOf(t).some((s) => re.test(s))).map((t) => t.id);

const pick = (position: Player['position'], n: number, skip = 0) =>
  ACTIVE_PLAYERS.filter((p) => p.position === position).slice(skip, skip + n);
const keeper = pick('GK', 1)[0];
const starters: Player[] = [keeper, ...pick('DF', 4), ...pick('MF', 3), ...pick('FW', 3)];
const bench: Player[] = [...pick('GK', 1, 1), ...pick('DF', 1, 4), ...pick('MF', 2, 3), ...pick('FW', 1, 3)];
const conditions: PlayerConditionMap = Object.fromEntries(
  [...starters, ...bench].map((p) => [p.id, createDefaultCondition()]),
);
const squad = { starters, bench, conditionMap: conditions, teamName: '우리 팀', managerName: '감독' };
const view = { starters, bench, conditions, ratings: {}, momPlayerId: null, lastMatch: null, userClubId: 'user-club' };

function assemble(id: string, over: Partial<Parameters<typeof assembleManagerEvent>[0]> = {}) {
  return assembleManagerEvent({
    template: byId(id), streak: 3, ...squad, nextOpponentName: '리버풀', userRank: 2, ...over,
  });
}

function sendText(id: string, target?: Player, round = 6, variantId?: string) {
  return addInboxQuestion(createInboxState(), {
    template: byId(id), variantId, target, streak: 2, opponentName: '본머스', rank: 4, captainName: '주장 이름',
    seasonNumber: 1, round, competition: 'league', matchIndex: round,
  });
}

const cup = (over: Partial<NextFixtureContext>): Partial<ManagerMomentContext> => ({
  competition: 'ucl',
  next: { kind: 'ucl_knockout', opponentName: '첼시', opponentRank: 2, isHome: true, isLateRound: true, ...over },
});

describe('v12.91 the phone reads like a phone', () => {
  const ownWords = ALL_MANAGER_EVENTS.filter((e) => e.category === 'locker_room' && e.targetScope === 'player');

  it("a player's own words come from that player", () => {
    expect(ownWords).toHaveLength(17);
    for (const t of ownWords) {
      const item = sendText(t.id, bench[2]).items[0];
      expect(item, t.id).toMatchObject({ channel: 'player', senderName: bench[2].name });
    }
    const line = ALL_MANAGER_EVENTS.find((e) => e.targetScope === 'position_group' && e.category === 'locker_room')!;
    expect(sendText(line.id).items[0]).toMatchObject({ channel: 'staff', senderName: '수석코치' });
  });

  it('an older save that put them under the coach opens with the right sender', () => {
    const old: ManagerInboxItem = {
      ...sendText('lr_plr_02_poor_rating_hairdryer', starters[5]).items[0], channel: 'staff', senderName: '수석코치',
    };
    const threads = buildPhoneThreads(buildPhoneMessages(undefined, { items: [old], serial: 1, matchesSinceQuestion: 0 }));
    expect(threads).toHaveLength(1);
    expect(threads[0]).toMatchObject({ channel: 'player', senderName: starters[5].name, playerId: starters[5].id });
  });

  it('no stage directions in a text or in the answer, and nothing that needs both in one room', () => {
    for (const t of ALL_MANAGER_EVENTS) {
      const target = t.targetScope === 'player' ? starters[6] : undefined;
      const event = rebuildInboxEvent(sendText(t.id, target).items[0], squad)!;
      for (const words of [event.prompt, ...event.choices.map((c) => c.quote)]) {
        expect(words, t.id).not.toMatch(/^\s*[("]/);
        expect(words, t.id).not.toContain('{');
      }
    }
    for (const id of ['pc_team_24_away_bus_hostile', 'lr_team_05_heavy_loss_recovery', 'lr_plr_06_ace_big_match_talk', 'lr_pos_08_mf_cup_battle']) {
      expect(FACE_TO_FACE_EVENT_IDS.has(id), id).toBe(true);
    }
    const sent = new Set<string>();
    for (let i = 0; i < 80; i += 1) {
      const lost = context({ outcome: 'L', userGoals: 0, oppGoals: 4, lossStreak: 2, wasHome: false, next: { ...LEAGUE_NEXT, isHome: false } });
      const found = pickInboxEvent({ context: lost, view, usedEventIds: [], seed: `s${i}` });
      if (found) sent.add(found.templateId);
    }
    expect(sent.size).toBeGreaterThan(5);
    for (const id of sent) expect(FACE_TO_FACE_EVENT_IDS.has(id), id).toBe(false);
  });

  it('a question about one match closes with the next match, the others keep four', () => {
    const windowOf = (id: string) => matchesLeftToAnswer(sendText(id, starters[6]).items[0], 6);
    for (const t of ALL_MANAGER_EVENTS.filter((e) => mentionsNextOpponent(e) || e.trigger === 'big_match' || e.trigger === 'cup_or_ucl')) {
      expect(windowOf(t.id), t.id).toBe(1);
    }
    expect(windowOf('pc_plr_04_bench_rumor')).toBe(4);
    const open = sendText('pc_pos_05_mf_physical_battle');
    expect(open.items[0].status).toBe('open');
    expect(tickInbox(open, 7).items[0].status).toBe('expired');
    // an older save with the same question still waiting closes it on load
    const old = { items: open.items, serial: 1, matchesSinceQuestion: 0, matchIndex: 8 };
    expect(sanitizeInboxState(old)!.items[0].status).toBe('expired');
  });

  it('shows the words of the text in the list, whom the answer is for, and the picture of a deal', () => {
    const item = sendText('lr_plr_02_poor_rating_hairdryer', starters[5]).items[0];
    expect(getInboxPromptText(item, { teamName: '우리 팀', managerName: '감독' })).toMatch(/^제 평점 봤습니다/);
    expect(getInboxAnswerAudience(sendText('lr_pos_02_fw_selfish_play').items[0])).toBe('공격수들에게');
    expect(getInboxAnswerAudience(item)).toBeUndefined();
    expect(getInboxAttachmentScene(item)).toBeUndefined();
    expect(getInboxAttachmentScene(sendText(COMMERCIAL_MANAGER_EVENTS[0].id).items[0])).toMatch(/^commercial_/);
  });

  it('after an interview the player says he read it, after a talk he says he heard it', () => {
    const lines = { press: new Set<string>(), talk: new Set<string>() };
    for (let i = 0; i < 60; i += 1) {
      for (const [key, id] of [['press', 'pc_plr_01_mom_superstar'], ['talk', 'lr_plr_05_bench_unhappy_talk']] as const) {
        const event = assemble(id, { targetPlayer: bench[2] });
        const resolution = resolveManagerEventChoice({ event, choiceId: event.choices[0].id, starters, bench, conditionMap: conditions, currentTeamMorale: 0, rng: () => 0.1 }).resolution;
        const next = addMomentFollowUp(createInboxState(), {
          event, resolution, captainName: '주장', seasonNumber: 1, round: i, competition: 'league', matchIndex: i,
        });
        lines[key].add(next.items[0].text!);
      }
    }
    expect(lines.press.size).toBeGreaterThanOrEqual(4);
    expect(lines.talk.size).toBeGreaterThanOrEqual(4);
    for (const s of lines.press) expect(s).toMatch(/기사|인터뷰|회견/);
    for (const s of lines.press) expect(lines.talk.has(s)).toBe(false);
    for (const s of [...lines.press, ...lines.talk]) expect(s).not.toMatch(/해주신|보여드리/);
  });
});

describe('v12.91 a scene knows the match it is about', () => {
  it('"out if we lose" waits for a match that really ends the run', () => {
    for (const id of ['lr_team_03_cup_ucl_knockout', 'pc_team_08_ucl_or_cup_pressure']) {
      expect(allowed(id, cup({ leg: 'first' })), id).toBe(false);
      expect(allowed(id, cup({ leg: 'second', aggregateLead: 2 })), id).toBe(false);
      expect(allowed(id, cup({ leg: 'second', aggregateLead: 1 })), id).toBe(false);
      expect(allowed(id, cup({ leg: 'second', aggregateLead: 0 })), id).toBe(true);
      expect(allowed(id, cup({ leg: 'second', aggregateLead: -1 })), id).toBe(true);
      expect(allowed(id, cup({ isFinal: true })), id).toBe(true);
      expect(allowed(id, { next: { ...LEAGUE_NEXT, kind: 'cup' } }), id).toBe(true);
    }
    // a first leg still has something to talk about
    const first = ALL_MANAGER_EVENTS.filter((e) => e.trigger === 'cup_or_ucl' && isManagerEventAllowed(e, context(cup({ leg: 'first' }))));
    expect(first.length).toBeGreaterThan(0);
  });

  it('nobody asks about a title, a place or a drop that is already settled', () => {
    const won = { round: 35, userRank: 1, pointsBehindLeader: 0, leadOverSecond: 15 };
    expect(detectManagerMoments(context(won))).not.toContain('title_decider');
    for (const e of ALL_MANAGER_EVENTS.filter((t) => t.trigger === 'title_race')) {
      expect(isManagerEventAllowed(e, context(won)), e.id).toBe(false);
      expect(isManagerEventAllowed(e, context({ ...won, leadOverSecond: 3 })), e.id).toBe(true);
    }
    expect(detectManagerMoments(context({ ...won, leadOverSecond: 3 }))).toContain('title_decider');
    // one match left, four points behind: over
    expect(detectManagerMoments(context({ round: 37, userRank: 2, pointsBehindLeader: 4 }))).not.toContain('title_decider');
    expect(detectManagerMoments(context({ round: 37, userRank: 17, pointsAboveDrop: 4 }))).not.toContain('relegation_decider');
    expect(detectManagerMoments(context({ round: 37, userRank: 17, pointsAboveDrop: 3 }))).toContain('relegation_decider');
    expect(detectManagerMoments(context({ round: 37, userRank: 5, pointsAboveUclLine: -4 }))).not.toContain('ucl_decider');
  });

  it('no "the season is long" in the last weeks, no head count, no gadgets of a later era', () => {
    expect(countIn(ALL_MANAGER_EVENTS, /시즌은 길|한 경기로 끝나는 시즌/)).toEqual([]);
    expect(countIn(ALL_MANAGER_EVENTS, /열여섯 명|열일곱 명|열여덟 명/)).toEqual([]);
    expect(countIn(ALL_MANAGER_EVENTS, /VAR|단체방/)).toEqual([]);
    const next = { ...LEAGUE_NEXT, isHome: false };
    const story = ALL_MANAGER_EVENTS.filter((e) =>
      [context({ isStoryMode: true, next }), context({ isStoryMode: true, next, outcome: 'W', userGoals: 3, userXg: 2, winStreak: 4 }), context({ isStoryMode: true, next, outcome: 'L', userGoals: 0, oppGoals: 4, userXg: 2, lossStreak: 2 })]
        .some((c) => isManagerEventAllowed(e, c)),
    );
    expect(story.length).toBeGreaterThan(50);
    expect(countIn(story, /xG|댓글|계정|검색|'좋아요'|유튜브|SNS/)).toEqual([]);
  });

  it('praise for running goes to someone who runs', () => {
    const ratings = Object.fromEntries(starters.map((p) => [p.id, 7.5]));
    for (let i = 0; i < 30; i += 1) {
      const found = collectEligibleManagerEvents({
        context: context({ outcome: 'W', userGoals: 2 }), view: { ...view, ratings }, usedEventIds: [], seed: `run${i}`,
      }).find((e) => e.templateId === 'pc_plr_09_workrate_praise');
      expect(['DF', 'MF']).toContain(found?.target?.position);
    }
    // the captain can be the goalkeeper: nothing in his talk is about running the most
    expect(textsOf(byId('lr_plr_11_captain_leadership')).join(' ')).not.toMatch(/제일 많이 뛰/);
  });

  it('one mistake decides a one-goal defeat, not a rout, and the comfort fits any position', () => {
    const id = 'lr_plr_10_clutch_mistake_console';
    expect(allowed(id, { outcome: 'L', userGoals: 0, oppGoals: 1, lossStreak: 2 })).toBe(true);
    expect(allowed(id, { outcome: 'L', userGoals: 0, oppGoals: 4, lossStreak: 2 })).toBe(false);
    expect(textsOf(byId(id)).join(' ')).not.toMatch(/열 명이 못 막/);
    const striker = starters[10];
    expect(resolveManagerEventVariantId(byId(id), context(), striker)).toBe('striker');
    expect(assemble(id, { targetPlayer: striker, variantId: 'striker' }).prompt).not.toBe(assemble(id, { targetPlayer: starters[1] }).prompt);
  });

  it('a scene before a match names that match', () => {
    expect(formatNextMatchLabel({ ...LEAGUE_NEXT, label: 'UCL 16강 2차전', opponentName: '첼시', isHome: false })).toBe('UCL 16강 2차전 첼시전 · 원정');
    expect(formatNextMatchLabel({ ...LEAGUE_NEXT, label: 'UCL 결승', opponentName: '첼시', isFinal: true })).toBe('UCL 결승 첼시전');
    for (const id of ['lr_team_02_big_match_hype', 'lr_team_03_cup_ucl_knockout', 'lr_plr_06_ace_big_match_talk', 'lr_plr_12_ucl_revenge_fire', 'lr_pos_08_mf_cup_battle', 'pc_team_16_away_curse', 'pc_team_24_away_bus_hostile', 'lr_player_17_away_bus_ace_chat']) {
      expect(looksAheadToNextMatch(byId(id)), id).toBe(true);
      const event = assemble(id, { targetPlayer: starters[8], nextMatchLabel: '리그 21R 첼시전 · 원정' });
      expect(event.nextMatchLabel, id).toBe('리그 21R 첼시전 · 원정');
      expect(getSceneMatchOutcome(event), id).toBeUndefined();
    }
    expect(assemble('pc_team_07_big_win_party', { nextMatchLabel: '리그 21R 첼시전 · 원정' }).nextMatchLabel).toBeUndefined();
  });

  it('the leader and the chasers are asked different questions', () => {
    const odds = byId('pc_team_18_media_mindgames');
    const promptAt = (t: ManagerEventTemplate, over: Partial<ManagerMomentContext>) =>
      applyManagerEventVariant(t, resolveManagerEventVariantId(t, context(over))).prompt;
    expect(promptAt(odds, { userRank: 3 })).toContain('꽤 많이 돌려준다');
    expect(promptAt(odds, { userRank: 1 })).not.toContain('꽤 많이 돌려준다');
    expect(promptAt(odds, { userRank: 1 })).toContain('도박사 배당률');
    const losing = byId('pc_team_04_lose_streak_crisis');
    expect(promptAt(losing, { userRank: 1, lossStreak: 2 })).not.toContain('후임 감독');
    expect(promptAt(losing, { userRank: 9, lossStreak: 3 })).not.toContain('후임 감독');
    expect(promptAt(losing, { userRank: 1, lossStreak: 4 })).toContain('후임 감독');
    expect(promptAt(losing, { userRank: 18, lossStreak: 2 })).toContain('후임 감독');
  });

  it('the trip back follows an away match and no training camp', () => {
    const id = 'lr_team_09_midseason_team_dinner';
    expect(textsOf(byId(id)).join(' ')).not.toMatch(/합숙|비행기|구름/);
    expect(allowed(id, { wasHome: true, round: 32 })).toBe(false);
    expect(allowed(id, { wasHome: false, round: 32 })).toBe(true);
    expect(allowed(id, { competition: 'cup', wasHome: false, wasNeutral: true, round: 32 })).toBe(false);
  });
});

describe('v12.91 the picture shows where the words are said', () => {
  it('an interview after the match stays in the mixed zone before a cup tie', () => {
    const after = ALL_MANAGER_EVENTS.filter((e) => /경기 후 인터뷰|믹스트존/.test(e.speakerLabel));
    expect(after.length).toBeGreaterThan(8);
    for (const template of after) {
      expect(resolveManagerEventSceneId({ template, isCupOrUclNext: true }), template.id).toBe('press_mixed_zone');
    }
  });

  it('a press conference is never labelled as a mixed zone', () => {
    for (const template of ALL_MANAGER_EVENTS.filter((e) => /기자회견/.test(e.speakerLabel))) {
      for (const isCupOrUclNext of [false, true]) {
        const { label } = SCENE_META[resolveManagerEventSceneId({ template, isCupOrUclNext })];
        expect(label, template.id).not.toContain('믹스트존');
      }
    }
  });

  it('the board sits in the room only when the text says so', () => {
    expect(resolveManagerEventSceneId({ template: byId('pc_team_21_boardroom_ambition') })).toBe('club_trophy_corridor');
    expect(resolveManagerEventSceneId({ template: byId('lr_team_16_boardroom_target_speech') })).toBe('club_boardroom');
  });

  it('every repainted scene appears in the game', () => {
    const seen = new Set<ManagerEventSceneId>();
    const tired: PlayerConditionMap = Object.fromEntries(
      [...starters, ...bench].map((p) => [p.id, { ...createDefaultCondition(), consecutiveMatchesPlayed: 6, recentGoalDrought: 4, consecutiveBenchMatches: 4 }]),
    );
    const ratings = Object.fromEntries(starters.map((p, i) => [p.id, 5.5 + i * 0.2]));
    const cases: Partial<ManagerMomentContext>[] = [
      { outcome: 'L', userGoals: 0, lossStreak: 3 },
      { outcome: 'L', userGoals: 0, oppGoals: 4, lossStreak: 1 },
      { round: 33, userRank: 2, pointsBehindLeader: 3 },
      { round: 33, userRank: 17, pointsAboveDrop: 2 },
      { round: 33, userRank: 17, pointsAboveDrop: 2, wasHome: false, next: { ...LEAGUE_NEXT, opponentRank: 14 } },
      cup({ leg: 'second', aggregateLead: 0 }),
    ];
    for (const over of cases) {
      const c = context(over);
      const moments = detectManagerMoments(c, { benchedStar: true });
      for (let i = 0; i < 60; i += 1) {
        for (const list of [moments, ['star_benched' as const]]) {
          const found = pickMomentEvent({ context: c, moments: list, view: { ...view, conditions: tired, ratings }, usedEventIds: [], seed: `p${i}` });
          if (found) seen.add(resolveManagerEventSceneId({ template: found.template }));
        }
      }
    }
    // a deal comes as a text, with its picture attached
    for (const t of COMMERCIAL_MANAGER_EVENTS) seen.add(getInboxAttachmentScene(sendText(t.id).items[0])!);
    for (const id of ['training_rainy_ground', 'manager_office', 'locker_defeat_silence', 'press_night_flash', 'commercial_boardroom', 'club_boardroom', 'stadium_tunnel', 'medical_rehab_room'] as const) {
      expect(seen.has(id), id).toBe(true);
    }
  });
});

describe('v12.91 the words themselves', () => {
  it('the manager calls a player by his short name', () => {
    const lamine = { ...starters[8], name: '웨인 루니' };
    for (const t of ALL_MANAGER_EVENTS.filter((e) => e.category === 'locker_room' && e.targetScope === 'player')) {
      const event = assemble(t.id, { targetPlayer: lamine });
      for (const c of event.choices) expect(c.quote, t.id).not.toContain('웨인 루니');
    }
    const shout = assemble('pc_player_13_rainy_hero_comeback', { targetPlayer: lamine }).choices.map((c) => c.quote).join(' ');
    expect(shout).toContain('루니! 감기');
    expect(shout).not.toContain('웨인 루니! 감기');
  });

  it('one joke, one event', () => {
    expect(countIn(ALL_MANAGER_EVENTS, /산책/)).toEqual(['lr_plr_02_poor_rating_hairdryer']);
    expect(countIn(ALL_MANAGER_EVENTS, /훈련 (마지막 )?구호/)).toEqual(['pc_team_10_unbeaten_pressure']);
    const treats = ALL_MANAGER_EVENTS.filter((t) =>
      t.choices.some((c) => /(고기|커피|피자|치킨|음료수|특식|저녁).{0,12}(산다|살게|삽니다|사 줄|쏜다|건다|먹으러)/.test(`${c.label} ${c.quote}`)),
    );
    expect(treats.length).toBeLessThanOrEqual(5);
  });

  it('a sum of money inside a sentence carries no sign', () => {
    for (const t of COMMERCIAL_MANAGER_EVENTS) {
      for (const s of textsOf(t)) expect(s, t.id).not.toMatch(/[-+−]€/);
    }
  });
});

describe('v12.91 events seen before come last', () => {
  const args = {
    context: context({ outcome: 'W', userGoals: 4, oppGoals: 0, winStreak: 1 }), view, usedEventIds: [], moments: ['big_win' as const],
  };

  it('a fresh event wins over one met in an earlier season or another story', () => {
    const pool = new Set<string>();
    for (let i = 0; i < 40; i += 1) pool.add(pickMomentEvent({ ...args, seed: `a${i}` })!.templateId);
    expect(pool.size).toBeGreaterThan(1);
    const [fresh, ...seen] = [...pool];
    for (let i = 0; i < 40; i += 1) {
      expect(pickMomentEvent({ ...args, seed: `a${i}`, seenBeforeIds: seen })!.templateId).toBe(fresh);
    }
    // a rout has few scenes of its own: once they are old, another one that fits a good win steps in
    const instead = pickMomentEvent({ ...args, seed: 'a', seenBeforeIds: [...pool] })!;
    expect(pool.has(instead.templateId)).toBe(false);
    expect(isManagerEventAllowed(byId(instead.templateId), args.context)).toBe(true);
    // all of them old: still an event
    expect(pickMomentEvent({ ...args, seed: 'a', seenBeforeIds: ALL_MANAGER_EVENTS.map((e) => e.id) })).not.toBeNull();
  });

  it('the record moves into the next season and is kept beside the story stars', () => {
    const played = { usedEventIds: ['a', 'b'], seenBeforeIds: ['c'] } as unknown as ManagerEventsState;
    const next = carryManagerEventsToNewSeason(played);
    expect(next.usedEventIds).toEqual([]);
    expect(new Set(next.seenBeforeIds)).toEqual(new Set(['a', 'b', 'c']));
    const { nextCodex } = recordStoryCompletionInCodex({
      codex: { version: 1, records: {}, seenEventIds: ['x'] },
      summary: { scenarioId: '0304_arsenal', starsEarned: 1, items: [] } as unknown as Parameters<typeof recordStoryCompletionInCodex>[0]['summary'],
      bestSummaryText: '',
    });
    expect(nextCodex.seenEventIds).toEqual(['x']);
  });
});

describe('v12.91 the desk and the doors', () => {
  let open: GameState;
  beforeAll(() => {
    const steps: GameAction[] = [
      { type: 'SELECT_CLUB_TIER', payload: { tier: 'small' } },
      { type: 'START_DRAFT' },
      { type: 'AUTO_COMPLETE_DRAFT' },
      { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } },
    ];
    open = steps.reduce((s, a) => gameReducer(s, a), { ...createInitialState(), phase: 'setup' } as GameState);
  });

  it('offers the manager asked for himself do not raise the unread count', () => {
    const unread = (s: GameState) => s.season!.clubBusiness!.events.filter((e) => e.unread).length;
    const before = unread(open);
    const met = gameReducer(open, { type: 'CLUB_BUSINESS', payload: { kind: 'sponsor_meeting' } });
    expect(met.season!.clubBusiness!.events[0].kind).toBe('sponsor_offer');
    expect(met.season!.clubBusiness!.offers.length).toBeGreaterThan(0);
    expect(unread(met)).toBe(before);
    const scouted = gameReducer(open, { type: 'CLUB_BUSINESS', payload: { kind: 'scout', region: 'home' } });
    expect(scouted.season!.clubBusiness!.events[0].kind).toBe('youth_scouted');
    expect(unread(scouted)).toBe(before);
  });

  it('a full academy is said before the trip is paid for', () => {
    const list = officeSrc.slice(officeSrc.indexOf('스카우트 출장 (행동 1회)'));
    expect(list.indexOf('빈자리가 없습니다. 콜업하거나 매각한 뒤 보내세요.')).toBeGreaterThan(0);
    expect(list).toMatch(/if \(academyFull && askedRegion !== r\.id\) \{\s*setAskedRegion\(r\.id\);\s*return;/);
  });

  it('the button under each room leads through the door of that room', () => {
    const bundle = buildClubhouseSceneBundle();
    const doors = [...bundle.indoor.portals, ...bundle.outdoor.portals];
    expect(doors).toHaveLength(4);
    for (const door of doors) {
      const [from, to] = [bundle[door.fromScene], bundle[door.toScene]];
      const zone = getZoneAtTile(from, Math.round(door.centerTx), Math.round(door.centerTy));
      const target = CLUBHOUSE_ZONE_DOORS[zone];
      expect(target.to, zone).toBe(getZoneAtTile(to, door.destTx, door.destTy));
      expect(target.label.startsWith(door.label), zone).toBe(true);
    }
  });
});
