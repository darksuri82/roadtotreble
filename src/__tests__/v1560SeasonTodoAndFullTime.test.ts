import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dismissWhatsNewForVersion, hasWhatsNewEverBeenDismissed } from '../components/common/WhatsNewModal';
import titleSrc from '../components/setup/TitleScreen.tsx?raw';
import broadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import { ALL_PLAYERS } from '../engine/dataLoader';
import { listFullTimeScorers, pickTopRated, resolveFullTimeWord } from '../engine/fullTimeCard';
import { listSeasonTodos, type SeasonTodoInput } from '../engine/seasonTodoEngine';
import { FOCUSED_DEVELOPMENT_MAX_OVR } from '../engine/awakeningEngine';
import type { PlayerConditionMap } from '../types/condition';
import type { MatchEvent, MatchPlayerRating } from '../types/league';

const stars = ALL_PLAYERS.filter((p) => !p.isLegend && p.ovr > FOCUSED_DEVELOPMENT_MAX_OVR).slice(0, 16);
const young = ALL_PLAYERS.find((p) => !p.isLegend && p.ovr <= FOCUSED_DEVELOPMENT_MAX_OVR)!;
const base: SeasonTodoInput = {
  starters: stars.slice(0, 11),
  bench: stars.slice(11, 16),
  conditions: {},
  transferOpen: false,
  focusedCount: 0,
  firstKickoff: false,
  sawTactics: false,
  onMatchTab: true,
};
const ids = (over: Partial<SeasonTodoInput>) => listSeasonTodos({ ...base, ...over }).map((t) => t.id);

describe('v15.6.0 the next things to do', () => {
  it('is empty when nothing is waiting', () => {
    expect(listSeasonTodos(base)).toEqual([]);
  });

  it('puts the eleven before everything else', () => {
    const conditions = { [stars[2].id]: { suspendedMatches: 1 } } as unknown as PlayerConditionMap;
    const holed = [null, ...stars.slice(1, 11)];
    const todos = listSeasonTodos({ ...base, starters: holed, conditions, transferOpen: true, firstKickoff: true });
    expect(todos.map((t) => t.id)).toEqual(['fill_lineup', 'swap_out', 'transfer_window', 'see_tactics']);
    expect(todos[0].label).toBe('선발 빈자리 1곳 채우기');
    expect(todos[1].label).toContain(stars[2].name);
  });

  it('counts the men who cannot play when there is more than one', () => {
    const conditions = { [stars[2].id]: { suspendedMatches: 1 }, [stars[3].id]: { injury: { matchesRemaining: 3, canPlayThrough: false } } } as unknown as PlayerConditionMap;
    expect(listSeasonTodos({ ...base, conditions }).map((t) => t.label)).toEqual(['못 뛰는 선발 2명 바꾸기']);
  });

  it('asks for training only while somebody can still grow and nobody is in the slots', () => {
    const bench = [young, ...stars.slice(12, 16)];
    expect(ids({ bench })).toEqual(['training']);
    expect(ids({ bench, focusedCount: 1 })).toEqual([]);
  });

  it('leads a newcomer from the tactics to his first match, and only him', () => {
    expect(ids({ firstKickoff: true })).toEqual(['see_tactics']);
    expect(ids({ firstKickoff: true, sawTactics: true, onMatchTab: false })).toEqual(['first_match']);
    expect(ids({ firstKickoff: true, sawTactics: true, onMatchTab: true })).toEqual([]);
    expect(ids({ sawTactics: true, onMatchTab: false })).toEqual([]);
  });

  it('counts only the messages that still wait for an answer', () => {
    const inbox = { items: [{ status: 'open' }, { status: 'open' }, { status: 'answered' }] } as unknown as SeasonTodoInput['inbox'];
    expect(listSeasonTodos({ ...base, inbox }).map((t) => t.label)).toEqual(['핸드폰 답장 2건']);
  });
});

describe('v15.6.0 the card at the final whistle', () => {
  const goal = (teamId: string, scorerName: string, minute: number, extra: Partial<MatchEvent> = {}) =>
    ({ type: 'goal', teamId, scorerName, minute, ...extra }) as MatchEvent;

  it('names the result from my side, shoot-outs included', () => {
    expect(resolveFullTimeWord(2, 1, null, 'me')).toBe('승리');
    expect(resolveFullTimeWord(0, 1, null, 'me')).toBe('패배');
    expect(resolveFullTimeWord(1, 1, null, 'me')).toBe('무승부');
    expect(resolveFullTimeWord(1, 1, 'me', 'me')).toBe('승부차기 승리');
    expect(resolveFullTimeWord(1, 1, 'you', 'me')).toBe('승부차기 패배');
  });

  it("puts a man's goals on one line, in the order of the match", () => {
    const events = [
      goal('me', '나', 71, { isPenalty: true }),
      goal('you', '너', 12),
      goal('me', '나', 28),
      goal('me', '또', 45, { addedMinute: 2 }),
      goal('me', '', 80, { isOwnGoal: true, ownGoalPlayerName: '상대' }),
      { type: 'yellow', teamId: 'me', minute: 5 } as unknown as MatchEvent,
    ];
    expect(listFullTimeScorers(events, 'me')).toEqual([
      { name: '나', minutes: "28', 71' (PK)", ownGoal: false },
      { name: '또', minutes: "45+2'", ownGoal: false },
      { name: '상대', minutes: "80'", ownGoal: true },
    ]);
    expect(listFullTimeScorers(events, 'you')).toEqual([{ name: '너', minutes: "12'", ownGoal: false }]);
    expect(listFullTimeScorers([], 'me')).toEqual([]);
  });

  it('takes my best three only', () => {
    const r = (playerId: string, teamId: string, rating: number, goals = 0) => ({ playerId, teamId, rating, goals, assists: 0 }) as MatchPlayerRating;
    const all = [r('a', 'me', 7.1), r('x', 'you', 9.9), r('b', 'me', 8.2), r('c', 'me', 7.1, 1), r('d', 'me', 6)];
    expect(pickTopRated(all, 'me').map((x) => x.playerId)).toEqual(['b', 'c', 'a']);
    expect(all.map((x) => x.playerId)).toEqual(['a', 'x', 'b', 'c', 'd']);
  });

  it('leaves one confirm button, in the bar above', () => {
    expect(broadcastSrc).toContain('<FullTimeCard');
    expect(broadcastSrc.match(/id="commit-live-match-btn"/g)).toHaveLength(1);
  });
});

describe('v15.6.0 the first visit', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('window', {
      localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('a popup closed for any version means he has been here before', () => {
    expect(hasWhatsNewEverBeenDismissed()).toBe(false);
    dismissWhatsNewForVersion('v15.0.0');
    expect(hasWhatsNewEverBeenDismissed()).toBe(true);
  });

  it('the tutorial and the update popup never open together', () => {
    expect(titleSrc).toContain("? 'welcome' : null");
    expect(titleSrc).toContain('() => tutorialMode === null && !whatsNewClosedThisSession');
  });
});
