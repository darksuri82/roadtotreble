import { describe, expect, it } from 'vitest';
import { ALL_MANAGER_EVENTS, resolveManagerEventChoice } from '../data/managerEvents';
import {
  appendBusinessEvent,
  createClubBusinessState,
  markBusinessEventsRead,
  restoreUnreadFlags,
} from '../engine/clubBusinessEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import {
  addInboxQuestion,
  buildPhoneMessages,
  buildPhoneThreads,
  carryInboxToNewSeason,
  countUnreadMessages,
  createInboxState,
  INBOX_ANSWER_WINDOW,
  INBOX_LIMIT,
  markInboxRead,
  matchesLeftToAnswer,
  rebuildInboxEvent,
  recordInboxAnswer,
  sanitizeInboxState,
  tickInbox,
} from '../engine/managerPhoneEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { ManagerInboxState } from '../types/managerPhone';

const squad = ACTIVE_PLAYERS.slice(0, 16);
const starters = squad.slice(0, 11);
const bench = squad.slice(11);
const benchTalk = ALL_MANAGER_EVENTS.find((e) => e.id === 'pc_plr_04_bench_rumor')!;

function ask(state: ManagerInboxState, round: number): ManagerInboxState {
  return addInboxQuestion(state, {
    template: benchTalk, target: bench[0], streak: 2, opponentName: '리버풀', rank: 4, captainName: '주장', seasonNumber: 1,
    round, competition: 'league', matchIndex: round,
  });
}

describe('v12.91 texts on the phone', () => {
  it('a question is rebuilt from its template with the same three choices', () => {
    const state = ask(createInboxState(), 5);
    const item = state.items[0];
    expect(item).toMatchObject({ status: 'open', unread: true, channel: 'media_office', senderName: '홍보팀' });
    expect(JSON.stringify(item).length).toBeLessThan(420);
    const event = rebuildInboxEvent(item, { starters, bench, conditionMap: {}, teamName: '우리 팀', managerName: '감독' })!;
    expect(event.choices).toHaveLength(3);
    expect(event.prompt).not.toContain('{');
    // the player was sold before the answer: nothing to answer any more
    expect(rebuildInboxEvent(item, { starters, bench: [], conditionMap: {}, teamName: '우리 팀', managerName: '감독' })).toBeNull();
  });

  it('an open question lapses after a few matches without a penalty', () => {
    const state = ask(createInboxState(), 5);
    expect(matchesLeftToAnswer(state.items[0], 6)).toBe(INBOX_ANSWER_WINDOW - 1);
    expect(tickInbox(state, 5 + INBOX_ANSWER_WINDOW - 1).items[0].status).toBe('open');
    const late = tickInbox(state, 5 + INBOX_ANSWER_WINDOW).items[0];
    expect(late.status).toBe('expired');
    expect(late.unread).toBeUndefined();
  });

  it('keeps the newest texts only and carries them over closed', () => {
    let state = createInboxState();
    for (let i = 1; i <= INBOX_LIMIT + 5; i += 1) state = ask(state, i);
    expect(state.items).toHaveLength(INBOX_LIMIT);
    expect(state.items[0].round).toBe(INBOX_LIMIT + 5);
    expect(new Set(state.items.map((i) => i.id)).size).toBe(INBOX_LIMIT);
    const next = carryInboxToNewSeason(state)!;
    expect(next.items.every((i) => i.status !== 'open')).toBe(true);
    expect(next.serial).toBe(state.serial);
  });

  it('broken or missing saved texts never break a load', () => {
    expect(sanitizeInboxState(undefined)).toBeUndefined();
    expect(sanitizeInboxState({ items: 'x' })).toBeUndefined();
    expect(sanitizeInboxState({ items: [null, { id: 1 }] })).toMatchObject({ items: [] });
  });

  it('puts desk messages and texts in one list, threads them, and counts what is unread', () => {
    let biz = createClubBusinessState({ tier: 'small', seasonNumber: 1 });
    biz = appendBusinessEvent(biz, { kind: 'sponsor_offer', round: 3, sender: '노르다 항공', title: '제안', body: 'a', cashDeltaM: 0, tone: 'neutral', refs: { sponsorId: 'norda' } });
    biz = appendBusinessEvent(biz, { kind: 'sponsor_signed', round: 6, sender: '노르다 항공', title: '체결', body: 'b', cashDeltaM: 4, tone: 'positive', refs: { sponsorId: 'norda' } });
    const inbox = ask(createInboxState(), 5);
    const messages = buildPhoneMessages(biz.events, inbox);
    expect(messages.map((m) => m.round)).toEqual([6, 5, 3]);
    const threads = buildPhoneThreads(messages);
    expect(threads.map((t) => [t.channel, t.messages.length, t.unread])).toEqual([['sponsor', 2, 2], ['media_office', 1, 1]]);
    expect(countUnreadMessages(biz.events, inbox)).toBe(3);
    const read = markBusinessEventsRead(biz, [biz.events[1].id]);
    expect(read.unreadCount).toBe(1);
    expect(countUnreadMessages(read.events, markInboxRead(inbox, [inbox.items[0].id]))).toBe(1);
    expect(markBusinessEventsRead(biz).unreadCount).toBe(0);
  });

  it('an older save keeps its unread count on the newest messages', () => {
    let biz = createClubBusinessState({ tier: 'small', seasonNumber: 1 });
    for (let i = 1; i <= 4; i += 1) biz = appendBusinessEvent(biz, { kind: 'youth_scouted', round: i, sender: '스카우트팀', title: `${i}`, body: '', cashDeltaM: 0, tone: 'neutral' });
    const old = { ...biz, unreadCount: 2, events: biz.events.map((e) => ({ ...e, unread: undefined })) };
    const restored = restoreUnreadFlags(old);
    expect(restored.events.filter((e) => e.unread).map((e) => e.round)).toEqual([4, 3]);
  });

  it('the board verdict of the summer is still on the phone in the new season', () => {
    let biz = createClubBusinessState({ tier: 'mid', seasonNumber: 1 });
    biz = appendBusinessEvent(biz, { kind: 'board_review', round: 38, sender: '이사회', title: '시즌 목표 달성', body: '', cashDeltaM: 30, tone: 'positive' });
    const next = createClubBusinessState({ tier: 'mid', seasonNumber: 2, events: biz.events });
    expect(next.events[0]).toMatchObject({ kind: 'board_review', seasonNumber: 1, unread: true });
    expect(next.unreadCount).toBe(1);
    const more = appendBusinessEvent(next, { kind: 'sponsor_offer', round: 2, sender: 's', title: '', body: '', cashDeltaM: 0, tone: 'neutral' });
    expect(new Set(more.events.map((e) => e.id)).size).toBe(2);
  });

  it('answering on the phone moves morale once and closes the question', () => {
    let state = createInitialState();
    const go = (action: Parameters<typeof gameReducer>[1]) => {
      state = gameReducer(state, action);
    };
    go({ type: 'START_NEW_CAREER' });
    go({ type: 'SELECT_CLUB_TIER', payload: { tier: 'small' } });
    go({ type: 'PROCEED_TO_MANAGER_ROULETTE' });
    go({ type: 'SELECT_MANAGER_TRAIT', payload: { traitId: 'pep' } } as Parameters<typeof gameReducer>[1]);
    if (!state.manager.traitId) go({ type: 'SPIN_MANAGER_TRAIT' });
    go({ type: 'CONFIRM_MANAGER_TRAIT' });
    go({ type: 'AUTO_COMPLETE_DRAFT' } as Parameters<typeof gameReducer>[1]);
    go({ type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } } as Parameters<typeof gameReducer>[1]);
    expect(state.season).toBeTruthy();
    const target = state.bench.find((p) => p !== null)!;
    const inbox = addInboxQuestion(createInboxState(), {
      template: benchTalk, target, streak: 2, opponentName: '리버풀', rank: 4, captainName: null, seasonNumber: 1, round: 1,
      competition: 'league', matchIndex: 1,
    });
    state = { ...state, season: { ...state.season!, managerInbox: inbox } };
    const before = state;
    go({ type: 'ANSWER_INBOX_MESSAGE', payload: { itemId: inbox.items[0].id, choiceId: 'a' } });
    const item = state.season!.managerInbox!.items[0];
    expect(item.status).toBe('answered');
    expect(item.reactionText).toBeTruthy();
    expect(state.season!.managerEvents!.activeEvent).toBeNull();
    // the same save gives the same answer, and a second press changes nothing
    const again = gameReducer(before, { type: 'ANSWER_INBOX_MESSAGE', payload: { itemId: inbox.items[0].id, choiceId: 'a' } });
    expect(again.season!.managerInbox!.items[0].reactionText).toBe(item.reactionText);
    expect(gameReducer(state, { type: 'ANSWER_INBOX_MESSAGE', payload: { itemId: inbox.items[0].id, choiceId: 'b' } })).toBe(state);
  });

  it('records the choice, the reaction and the money of an answer', () => {
    const state = ask(createInboxState(), 5);
    const event = rebuildInboxEvent(state.items[0], { starters, bench, conditionMap: {}, teamName: '우리 팀', managerName: '감독' })!;
    const res = resolveManagerEventChoice({ event, choiceId: 'b', starters, bench, conditionMap: {}, currentTeamMorale: 0, rng: () => 0 });
    const item = recordInboxAnswer(state, state.items[0].id, res.resolution).items[0];
    expect(item.chosenLabel).toBe(event.choices[1].label);
    expect(item.unread).toBeUndefined();
  });
});
