import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PhoneClubTab } from '../components/phone/PhoneClubTab';
import { PhoneThreadList, PhoneThreadView } from '../components/phone/PhoneMessagesTab';
import newsEngineSrc from '../engine/newsEngine.ts?raw';
import messagesSrc from '../components/phone/PhoneMessagesTab.tsx?raw';
import summarySrc from '../components/league/SeasonSummary.tsx?raw';
import {
  AFTER_REPLY,
  EX_FOLLOW_UPS,
  EX_PLAYER_SCRIPTS,
  PHONE_SCRIPT_CHANNEL,
  PHONE_SCRIPT_TEMPLATES,
  PRESS_OUTLETS,
  PRESS_SCRIPTS,
  RIVAL_FOLLOW_UPS,
  RIVAL_SCENES,
  RIVAL_SCRIPTS,
  type ExAfterCase,
  type ExPhoneCase,
  type PhoneFacts,
  type RivalAfterCase,
  type RivalPhoneCase,
} from '../data/phoneScripts';
import { getClubManager } from '../data/aiManagers';
import { assembleManagerEvent, interpolateEventText, previewChoiceStakes, resolveManagerEventChoice } from '../data/managerEvents';
import {
  addMomentFollowUp,
  buildPhoneMessages,
  buildPhoneThreads,
  carryInboxToNewSeason,
  createInboxState,
  getInboxPromptText,
  INBOX_LIMIT,
  rebuildInboxEvent,
  sanitizeInboxState,
  tickInbox,
} from '../engine/managerPhoneEngine';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { resolveOpponentMatchdayRoster } from '../engine/opponentMatchdayRoster';
import {
  findSenderClub,
  isPhoneStory,
  pickRivalScene,
  pickSpread,
  PLEDGE_STAKES,
  pressTopicOf,
  quoteFromRivalScene,
  recordStoryAnswer,
  sendLastWord,
  sendPhoneStory,
  settlePledge,
  STORY_CHANNEL_CAP,
  STORY_MIN_GAP,
  STORY_SEASON_CAP,
  type PhoneStoryParams,
} from '../engine/narrativePhoneEngine';
import { resolveRivalManager } from '../engine/rivalryEngine';
import { compactGameStateForStorage, createInitialState, gameReducer } from '../store/GameContext';
import type { ActiveManagerEvent, ManagerEventResolution } from '../types/condition';
import type { DynastyCareerState } from '../types/dynasty';
import type { GameState, SeasonState } from '../types/game';
import type { Club, MatchPlayerRating, MatchResult } from '../types/league';
import type { ManagerMomentContext, NextFixtureContext } from '../types/managerMoment';
import type { ManagerInboxItem, ManagerInboxState } from '../types/managerPhone';
import type { Player } from '../types/player';
import type { RivalryClubRecord } from '../types/rivalry';

const screen = vi.hoisted(() => ({ state: null as unknown }));
vi.mock('../store/GameContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../store/GameContext')>()),
  useGame: () => ({ state: screen.state, answerInboxMessage: () => undefined }),
}));

type Action = Parameters<typeof gameReducer>[1];
const NEW_CHANNELS = ['rival_manager', 'former_player', 'press'] as const;
const isNew = (it: ManagerInboxItem) => (NEW_CHANNELS as readonly string[]).includes(it.channel);

/** Every fact the engine can hand over, in the shape it hands them over */
const FACTS: PhoneFacts = {
  foe: '리버풀', next: 'UCL 8강 1차전', agg: 2, ourRank: 2, hisRank: 3, rank: 4, foeRank: 1, gap: 3, left: 5, p: 6, nth: 7, w: 2, l: 3, rec: '2승 1무 3패', ourRec: '3승 1무 2패',
  goals: 14, run: 3, n: 4, pWhen: '지난 시즌', pStage: '12라운드', pScore: '1-2', pOurs: '2-1', mWhen: '이번 시즌', mStage: 'FA 컵 8강', mScore: '0-3', ourScore: '3-0',
  mMin: 88, mMan: '박지후', apps: 41, assists: 7, seasons: 2, gone: '지난여름', fee: 45, vsGoals: 2, who: '정우진', age: 19, score: '2-1', scored: 2, conceded: 3, late: 87,
};
const fill = (text: string, facts: PhoneFacts = FACTS) =>
  interpolateEventText(text, { teamName: 'FC 한강', managerName: '한지민', opponentName: '리버풀', rank: 4, streak: 2, facts });

const QUESTIONS = [...RIVAL_SCRIPTS, ...EX_PLAYER_SCRIPTS, ...PRESS_SCRIPTS];
const FOLLOW_UPS = [...RIVAL_FOLLOW_UPS, ...EX_FOLLOW_UPS];
const allLines = (): string[] => [
  ...QUESTIONS.flatMap((s) => [...s.wordings, ...Object.values(s.replies)]),
  ...FOLLOW_UPS.map((s) => s.text),
  ...Object.values(AFTER_REPLY).flat(),
  ...RIVAL_SCENES.flatMap(({ template: t, openings = [] }) => [t.prompt, ...openings, ...t.choices.flatMap((c) => [c.quote, c.successEffect.reactionText, c.failEffect?.reactionText ?? ''])]),
];

describe('v13.1.0 핸드폰 새 채널: 문구', () => {
  it('채널마다 약속한 만큼 있고 아이디가 겹치지 않는다', () => {
    expect(RIVAL_SCRIPTS.length).toBeGreaterThanOrEqual(24);
    expect(EX_PLAYER_SCRIPTS.length).toBeGreaterThanOrEqual(16);
    expect(PRESS_SCRIPTS.length).toBeGreaterThanOrEqual(18);
    expect(RIVAL_FOLLOW_UPS.length).toBeGreaterThanOrEqual(14);
    expect(EX_FOLLOW_UPS.length).toBeGreaterThanOrEqual(10);
    expect(RIVAL_SCENES.length).toBeLessThanOrEqual(6);
    const ids = [...QUESTIONS, ...FOLLOW_UPS, ...RIVAL_SCENES.map((s) => s.template)].map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const topics = PRESS_SCRIPTS.map((s) => pressTopicOf(s.id));
    expect(topics).not.toContain(undefined);
    for (const topic of new Set(topics)) expect(topics.filter((t) => t === topic).length).toBeGreaterThanOrEqual(2);
    expect(new Set(topics).size).toBe(8);
  });

  it('모든 문장이 빈칸 없이 채워지고 조사가 맞는다', () => {
    // behind a value: a particle the interpolation knows, one that never changes, or a counting word
    const known = /^(?:(?:[을를이가은는과와로]|으로)(?=[\s,.!?…'"]|$)|(?:에|에는|에서|에게|에게는|한테|한테는|부터|까지|까지는|처럼|도|의|짜리|입니다|전|전이|전입니다)(?=[\s,.!?…'"]|$)|분|번|골|개|살|점|위|경기|시즌|연승|연패)/;
    for (const line of allLines()) {
      for (const [, behind] of line.matchAll(/\{\w+\}(?=([가-힣]+[\s,.!?…'"]?))/g)) expect(behind, line).toMatch(known);
      const said = fill(line);
      expect(said, line).not.toMatch(/[{}]|undefined|NaN|을\(를\)|이\(가\)|은\(는\)/);
      expect(said, line).not.toMatch(/—|\bAI\b|봇|컴퓨터|유저|시스템|OVR|준결승|강등|그야말로|짜릿|드라마|증명했다|서사|감독 감독|오래 간다/);
    }
  });

  it('이름이 무엇으로 끝나든 모든 문자와 답장의 조사가 맞는다', () => {
    const vowel = '을|이|은|과|으로|과는|으로는';
    const consonant = '를|가|는|와|로|와는|로는';
    const wrong: Record<string, string> = {
      첼시: vowel, 에버턴: consonant, 리버풀: '를|가|는|와|으로|와는|으로는', '샬케 04': vowel, '하노버 96': consonant, 'FC 201': '를|가|는|와|으로|와는|으로는', PSV: vowel, KFUM: consonant,
    };
    for (const [name, bad] of Object.entries(wrong)) {
      const facts = Object.fromEntries(Object.keys(FACTS).map((k) => [k, name]));
      const isWrong = new RegExp(`${name}(?:${bad})(?=[\\s,.!?…'"]|$)`);
      for (const line of allLines())
        expect(interpolateEventText(line, { teamName: name, managerName: '한지민', opponentName: name, rank: 4, streak: 2, facts }), line).not.toMatch(isWrong);
    }
  });

  it('옛 제자의 경기 뒤 문자는 포지션과 결과를 안다', () => {
    const texts = (over: Partial<ExAfterCase>): string[] => {
      const c: ExAfterCase = { isGk: false, isAttacker: true, goals: 0, assists: 0, result: 'L', conceded: 1, mood: 'edgy', ...over };
      return EX_FOLLOW_UPS.filter((s) => s.fits(c)).map((s) => s.id);
    };
    for (const mood of ['warm', 'edgy', 'none'] as const) {
      // nobody who won is sorry for a goal he did not score, and nobody asks a back for one
      expect(texts({ mood, result: 'W' })).toEqual([`xf_won_${mood}`]);
      for (const result of ['L', 'D'] as const) {
        expect(texts({ mood, result })).toContain(`xf_blank_${mood}`);
        expect(texts({ mood, result, isAttacker: false })).not.toContain(`xf_blank_${mood}`);
      }
      expect(texts({ mood, isGk: true, isAttacker: false, conceded: 3, result: 'W' })).not.toContain('xf_keeper_beaten');
    }
  });

  it('이미 상대로 만난 옛 제자는 처음 만나는 것처럼 쓰지 않는다', () => {
    const ex = { playerId: 'x', name: '박지후', positionWord: '골키퍼', isGk: true, apps: 34, goals: 0, assists: 0, seasons: 1, leftWhen: '이번 시즌 도중', homegrown: true, wonWithUs: false, vsApps: 0, vsGoals: 0, attitude: 'respect' as const };
    const said = (over: Partial<ExPhoneCase['ex']>) =>
      (['sell', 'release', 'expire'] as const).flatMap((via) => {
        const scripts = EX_PLAYER_SCRIPTS.filter((s) => s.fits({ ex: { ...ex, via, ...over }, weAreHome: true, isKnockout: false, isFinal: false }));
        expect(scripts.length, via).toBeGreaterThan(0);
        return scripts;
      });
    const first = /벌써|이번에는 (상대로|맞은편|상대편)|뵙게 됐네요|한 번도 안 들어가/;
    expect(said({}).map((s) => s.id)).toContain('ex_just_left');
    for (const over of [{ vsApps: 1 }, { vsUnknown: true as const }]) {
      expect(said(over).map((s) => s.id)).not.toContain('ex_just_left');
      expect(said(over).flatMap((s) => s.wordings).filter((line) => first.test(line))).toEqual([]);
    }
  });

  it('답장은 문자마다 다르고, 자주 볼 문자는 두 가지로 쓰였다', () => {
    const replies = QUESTIONS.flatMap((s) => Object.values(s.replies));
    expect(new Set(replies).size).toBe(replies.length);
    expect(Math.max(...replies.map((r) => fill(r).length))).toBeLessThanOrEqual(60);
    expect(QUESTIONS.filter((s) => s.wordings.length >= 2).length).toBeGreaterThan(QUESTIONS.length / 2);
    const wordings = QUESTIONS.flatMap((s) => s.wordings);
    expect(new Set(wordings).size).toBe(wordings.length);
  });

  it('경기 결과마다, 어떤 답을 했든 뒤이어 올 말이 있다', () => {
    const stances: RivalAfterCase['stance'][] = ['calm', 'bold', 'silent', 'none'];
    for (const result of ['W', 'D', 'L'] as const)
      for (const stance of stances) {
        const c: RivalAfterCase = { result, stance, margin: result === 'D' ? 0 : 1, goalless: false, isLate: false };
        expect(RIVAL_FOLLOW_UPS.some((s) => s.fits(c)), `${result} ${stance}`).toBe(true);
        // the night went one way and the tie the other: only the tie is worth a text
        for (const tie of ['through', 'out'] as const) {
          if (result === (tie === 'through' ? 'W' : 'L')) continue;
          expect(RIVAL_FOLLOW_UPS.filter((s) => s.fits({ ...c, tie, tieMargin: 1 })).map((s) => s.id)).toEqual([`rf_${tie}`, `rf_${tie}_2`]);
        }
      }
  });

  it('크게 이기고 올라간 감독은 다시 안 만나고 싶다고 하지 않는다', () => {
    const says = (over: Partial<RivalAfterCase>): string[] => {
      const c: RivalAfterCase = { result: 'W', stance: 'bold', margin: 1, goalless: false, isLate: false, tie: 'through', ...over };
      const open = RIVAL_FOLLOW_UPS.filter((s) => s.fits(c));
      const top = Math.max(...open.map((s) => s.weight));
      return open.filter((s) => s.weight === top).map((s) => s.id);
    };
    expect(says({ tieMargin: 0 })).toEqual(['rf_through', 'rf_through_2']);
    expect(says({ tieMargin: 1 })).toEqual(['rf_through', 'rf_through_2']);
    expect(says({ margin: 4, tieMargin: 4 })).toEqual(['rf_through', 'rf_through_answer', 'rf_through_clear', 'rf_through_quiet']);
    // no answer, no thanks for it; a quiet night after a big first leg is no show of strength
    expect(says({ margin: 4, tieMargin: 4, stance: 'none' })).toEqual(['rf_through', 'rf_through_clear', 'rf_through_quiet']);
    expect(says({ result: 'L', tieMargin: 2, stance: 'none' })).toEqual(['rf_through', 'rf_through_quiet']);
    // the first leg is not known: nothing about how close it was
    expect(says({ stance: 'none' })).toEqual(['rf_through']);
  });

  it('장면의 차분한 답은 선발을, 가벼운 답은 처진 선수를 챙긴다', () => {
    const man = (id: string) => ({ id, name: id, position: 'CM' }) as unknown as Player;
    const [starters, bench] = [[man('s1'), man('s2')], [man('b1')]];
    for (const { template: t } of RIVAL_SCENES) {
      const at = (morale: number) => {
        const conditionMap = Object.fromEntries(['s1', 's2', 'b1'].map((id) => [id, { morale, stamina: 90 }])) as never;
        const event = assembleManagerEvent({ template: t, starters, bench, conditionMap, teamName: 'FC 한강', managerName: '한지민', userRank: 4, streak: 2, facts: FACTS });
        return { event, conditionMap };
      };
      const gave = (choiceId: string, morale: number) => {
        const { nextConditionMap: after, resolution } = resolveManagerEventChoice({ ...at(morale), choiceId, starters, bench, currentTeamMorale: 0, rng: () => 0.99 });
        expect(resolution.wasRisky).toBe(false);
        return ['s1', 's2', 'b1'].map((id) => after[id].morale - morale);
      };
      const { event } = at(0);
      const card = (id: string) => previewChoiceStakes(event, event.choices.find((c) => c.id === id)!);
      expect(card('calm'), t.id).toEqual({ win: [{ label: '선발 사기', delta: 2 }], lose: [] });
      expect(card('light').win[0], t.id).toEqual({ label: '팀 사기', delta: 1 });
      expect(gave('calm', 0), t.id).toEqual([2, 2, 0]);
      expect(gave('light', 0), t.id).toEqual([1, 1, 1]);
      expect(gave('light', -3)[2], t.id).toBeGreaterThan(gave('calm', -3)[2]);
    }
  });

  it('어느 문자를 고르든 어느 문장이든 나올 수 있다', () => {
    for (const pool of [2, 3, 4])
      for (const wordings of [2, 3]) {
        const seen = new Set<string>();
        for (let i = 0; i < 400; i += 1) {
          const seed = `FC 한강|s1|league|r${i}|m${i}`;
          const at = pickSpread(pool, `${seed}|script`);
          seen.add(`${at}|${pickSpread(wordings, `${seed}|rv_${'abcd'[at]}`)}`);
        }
        expect(seen.size, `${pool} x ${wordings}`).toBe(pool * wordings);
      }
  });

  it('이미 갚은 일을 아직 안 갚은 일처럼 꺼내지 않는다', () => {
    const c = (memory: RivalPhoneCase['memory'], isPaid?: boolean): RivalPhoneCase => ({
      stage: 2, counted: true, p: 1, w: 0, d: 1, l: 0, goals: 2, run: 0, next: { kind: 'league', isFinal: false }, season: 2, memory,
      ...(isPaid === undefined ? {} : { isPaid }),
    });
    const openOnes = [
      ['late_win', 'rv_late_lost'], ['late_loss', 'rv_late_won'], ['comeback', 'rv_threw_away'], ['collapse', 'rv_turned_us'], ['heavy_win', 'rv_was_thrashed'],
      ['heavy_loss', 'rv_thrashed_us'], ['ko_win', 'rv_was_knocked_out'], ['ko_loss', 'rv_knocked_us_out'], ['final_win', 'rv_lost_final'], ['final_loss', 'rv_won_final'],
    ] as const;
    const sent = (x: RivalPhoneCase) => RIVAL_SCRIPTS.filter((s) => s.fits(x)).map((s) => s.id);
    const scenes = (x: RivalPhoneCase) => RIVAL_SCENES.filter((s) => s.isMemory && s.fits(x)).map((s) => s.template.id);
    for (const [kind, id] of openOnes) {
      const isOurs = kind.endsWith('win') || kind === 'comeback';
      expect(sent(c(kind, false))).toEqual([id]);
      expect(sent(c(kind, true))).toEqual([isOurs ? 'rv_paid_his' : 'rv_paid_ours']);
      // nobody has counted: nobody says so either way
      expect(sent(c(kind))).toEqual([]);
      expect(scenes(c(kind, false)).includes('rs_old_score')).toBe(!isOurs);
      expect([...scenes(c(kind, true)), ...scenes(c(kind))]).toEqual([]);
    }
  });

  it('말을 아끼면 선발만 더 오르고, 카드에 적힌 그대로 선수들에게 간다', () => {
    const man = (id: string) => ({ id, name: id, position: 'CM' }) as unknown as Player;
    const [starters, bench] = [[man('s1'), man('s2')], [man('b1')]];
    const moods = (event: Parameters<typeof previewChoiceStakes>[0], choiceId: string) => {
      const { nextConditionMap: after, resolution } = resolveManagerEventChoice({
        event: event as ActiveManagerEvent, choiceId, starters, bench, conditionMap: {}, currentTeamMorale: 0, rng: () => 0.99,
      });
      return { gave: ['s1', 's2', 'b1'].map((id) => after[id]?.morale ?? 0), wasRisky: resolution.wasRisky };
    };
    for (const t of PHONE_SCRIPT_TEMPLATES) {
      const silent = t.choices.find((c) => c.id === 'silent');
      if (PHONE_SCRIPT_CHANNEL.get(t.id) === 'former_player') {
        expect(silent).toBeUndefined();
        continue;
      }
      const card = (id: string) => previewChoiceStakes(t as never, t.choices.find((c) => c.id === id)!);
      expect(card('calm')).toEqual({ win: [{ label: '팀 사기', delta: 1 }], lose: [] });
      expect(card('silent')).toEqual({ win: [{ label: '선발 사기', delta: 2 }], lose: [] });
      expect(moods(t as never, 'calm')).toEqual({ gave: [1, 1, 1], wasRisky: false });
      expect(moods(t as never, 'silent')).toEqual({ gave: [2, 2, 0], wasRisky: false });
    }
    // and it lifts nobody who is up already: past +2 only a gamble goes
    const quiet = PHONE_SCRIPT_TEMPLATES.find((t) => t.choices.some((c) => c.id === 'silent')) as unknown as ActiveManagerEvent;
    const { nextConditionMap: kept } = resolveManagerEventChoice({
      event: quiet, choiceId: 'silent', starters, bench, currentTeamMorale: 0, rng: () => 0.99,
      conditionMap: { s1: { morale: 1, stamina: 90 }, s2: { morale: 2, stamina: 90 } } as never,
    });
    expect([kept.s1.morale, kept.s2.morale]).toEqual([2, 2]);
  });

  it('기자는 뉴스 탭에 이미 있는 신문 소속이다', () => {
    for (const outlet of Object.values(PRESS_OUTLETS).flat()) expect(newsEngineSrc).toContain(outlet);
  });

  it('화면 문구: 떠난 선수가 아닌 사람에게 떠난 선수라고 하지 않는다', () => {
    expect(messagesSrc).toContain("'기자 질문'");
    expect(messagesSrc).toContain('지금은 답장할 수 없습니다.');
  });

  it('목록은 보낸 사람 이름을 자르지 않고, 자리가 모자라면 구단 이름부터 줄인다', () => {
    const list = messagesSrc.slice(messagesSrc.indexOf('PhoneThreadList'));
    const classOf = (value: string) => list.slice(0, list.indexOf(value)).split('<span').at(-1)!;
    expect(classOf('{t.senderName}')).toMatch(/max-w-full shrink-0/);
    expect(classOf('{clubName}</span>')).toContain('min-w-0');
    expect(classOf('{clubName}</span>')).not.toContain('shrink-0');
  });

  it('마지막 경기 뒤에 온 문자는 결산 화면에서 읽을 수 있다', () => {
    const button = summarySrc.slice(0, summarySrc.indexOf('<PhoneButton')).split('{!isStoryMode &&').at(-1)!;
    expect(button).toContain('state.dynasty');
    expect(button).toContain('countUnreadMessages(season.clubBusiness?.events, season.managerInbox) > 0');
    expect(summarySrc).toContain('<ManagerPhoneSheet');
  });
});

describe('v13.1.0 핸드폰 새 채널: 한 경기씩', () => {
  let base: GameState;
  let season: SeasonState;
  let foe: Club;
  let squad: Player[];
  const names = { teamName: 'FC 한강', managerName: '한지민' };

  beforeAll(() => {
    base = (
      [
        { type: 'START_DRAFT' },
        { type: 'AUTO_COMPLETE_DRAFT' },
        { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } },
      ] as Action[]
    ).reduce((s, a) => gameReducer(s, a), createInitialState());
    season = { ...base.season!, seasonNumber: 1 };
    foe = season.clubs.find((c) => !c.isUser)!;
    squad = [...base.starters, ...base.bench].filter((p): p is Player => p !== null);
  });

  const match = (over: Partial<MatchResult> = {}, oppRows: Partial<MatchPlayerRating>[] = []): MatchResult =>
    ({
      fixtureId: `m-${over.round ?? 10}`, round: 10, competition: 'league', homeTeamId: USER_CLUB_ID, awayTeamId: foe.id, homeGoals: 2, awayGoals: 1,
      halftimeHomeGoals: 1, halftimeAwayGoals: 1, events: [], homePossession: 50, awayPossession: 50, momPlayerId: '', momPlayerName: '',
      playerRatings: oppRows.map((r) => ({ playerId: 'x', playerName: 'x', teamId: foe.id, position: 'FW', rating: 7, goals: 0, assists: 0, minutesPlayed: 90, ...r })),
      ...over,
    }) as unknown as MatchResult;

  const nextMatch = (over: Partial<NextFixtureContext> = {}): NextFixtureContext => ({
    kind: 'league', opponentId: foe.id, opponentName: foe.name, opponentRank: 9, isHome: true, isLateRound: false, label: '11라운드', ...over,
  });

  const params = (over: Partial<PhoneStoryParams> = {}, ctx: Partial<ManagerMomentContext> = {}): PhoneStoryParams => ({
    inbox: { ...createInboxState(), matchesSinceQuestion: 4 },
    season: { ...season, currentRound: 10 },
    dynasty: base.dynasty,
    match: match({ awayTeamId: 'somebody' }),
    competition: 'league',
    round: 10,
    matchIndex: 11,
    outcome: 'W',
    context: {
      competition: 'league', round: 10, totalRounds: 38, leagueSize: 20, outcome: 'W', userGoals: 2, oppGoals: 1, userXg: 1.4, decidedOnPenalties: false,
      comeback: false, wasHome: true, opponentRankGap: null, userRank: 8, pointsBehindLeader: 9, pointsAboveUclLine: -3, pointsAboveDrop: 12, winStreak: 1,
      lossStreak: 0, cleanSheetStreak: 0, unbeatenStreak: 1, next: nextMatch(), isStoryMode: false, ...ctx,
    } as ManagerMomentContext,
    squad,
    isSmallClub: false,
    ...names,
    isQuestionDue: false,
    seed: 's',
    ...over,
  });

  /** A club that beat us in a final: a stage 3 rival */
  const enemy = (over: Partial<RivalryClubRecord> = {}): DynastyCareerState => ({
    ...base.dynasty!,
    rivalries: {
      cursor: { s: 1, league: 0, cup: 0, ucl: 0 },
      clubs: {
        [foe.id]: {
          p: 5, w: 1, d: 1, l: 3, gf: 6, ga: 9, heat: 99, streak: -2,
          moments: [{ k: 'final_loss', s: 1, c: 'cup', r: 32, gf: 0, ga: 1, i: 5 }], seq: 'wdlll',
          ...over,
        } as RivalryClubRecord,
      },
    },
  });
  /** The first seed whose dice let him write */
  const firstText = (over: Partial<PhoneStoryParams>, ctx?: Partial<ManagerMomentContext>) => {
    for (let i = 0; i < 40; i += 1) {
      const sent = sendPhoneStory(params({ ...over, seed: `s${i}` }, ctx));
      if (sent) return sent;
    }
    return null;
  };
  /** Every script this day could bring, one after the other */
  const textsOf = (over: Partial<PhoneStoryParams>, ctx?: Partial<ManagerMomentContext>): ManagerInboxItem[] => {
    const items: ManagerInboxItem[] = [];
    for (;;) {
      const inbox = { ...createInboxState(), matchesSinceQuestion: 4, toldStories: items.map((it) => `${it.templateId}|nobody|0`) };
      const sent = firstText({ ...over, inbox }, ctx);
      if (!sent) return items;
      items.push(sent.items[0]);
    }
  };
  const scriptsOf = (...day: Parameters<typeof textsOf>): string[] => textsOf(...day).map((it) => it.templateId!);
  const cupTie = (over: Partial<NextFixtureContext> = {}) => ({ next: nextMatch({ kind: 'cup', isLateRound: true, label: 'FA 컵 8강', ...over }) });
  const render = (item: ManagerInboxItem) =>
    rebuildInboxEvent(item, { starters: base.starters, bench: base.bench, conditionMap: {}, ...names })!;
  const answer = (inbox: ManagerInboxState, stance: 'calm' | 'bold' | 'silent' | 'warm' | 'edgy', roll = 0.1) => {
    const item = inbox.items[0];
    const { resolution } = resolveManagerEventChoice({
      event: render(item), choiceId: stance, starters: base.starters, bench: base.bench, conditionMap: {}, currentTeamMorale: 0, rng: () => roll,
    } as Parameters<typeof resolveManagerEventChoice>[0]);
    return recordStoryAnswer({ inbox, item, stance, resolution, now: { season: 1, competition: 'league', round: 10 } });
  };

  it('숙적의 감독이 자기 이름으로, 저장된 사실만 가지고 쓴다', () => {
    const inbox = firstText({ dynasty: enemy() })!;
    const [item] = inbox.items;
    expect(item).toMatchObject({ channel: 'rival_manager', clubId: foe.id, status: 'open', senderName: resolveRivalManager(foe).title });
    expect(item.senderName).toBe(`${getClubManager(foe).name} 감독`);
    const event = render(item);
    expect(event.choices.map((c) => c.id)).toEqual(['calm', 'bold', 'silent']);
    for (const text of [event.prompt, ...event.choices.map((c) => c.quote), getInboxPromptText(item, names)]) expect(text).not.toMatch(/[{}]/);
    expect(inbox).toMatchObject({ storyCount: { rival_manager: 1 }, lastStoryAt: 11, matchesSinceQuestion: 0 });
    // the same club does not write twice in a season: only a paper may ask about it
    const again = firstText({ dynasty: enemy(), inbox: { ...inbox, matchesSinceQuestion: 4 }, matchIndex: 20 });
    expect(again?.items[0].channel).toBe('press');
  });

  it('사연이 없는 팀, 다음 경기가 없는 날, 스토리 모드에는 오지 않는다', () => {
    expect(firstText({})).toBeNull();
    expect(firstText({ dynasty: enemy() }, { next: null })).toBeNull();
    expect(firstText({ dynasty: enemy() }, { isStoryMode: true })).toBeNull();
    expect(firstText({ dynasty: null })).toBeNull();
  });

  it('세 경기 안에는 또 오지 않고, 시즌 상한을 넘지 않는다', () => {
    const quiet = { ...createInboxState(), matchesSinceQuestion: 4 };
    expect(firstText({ dynasty: enemy(), inbox: { ...quiet, lastStoryAt: 11 - STORY_MIN_GAP + 1 } })).toBeNull();
    expect(firstText({ dynasty: enemy(), inbox: { ...quiet, lastStoryAt: 11 - STORY_MIN_GAP } })).not.toBeNull();
    expect(firstText({ dynasty: enemy(), inbox: { ...quiet, storyCount: { rival_manager: STORY_CHANNEL_CAP.rival_manager } } })).toBeNull();
    expect(firstText({ dynasty: enemy(), matchIndex: 40, inbox: { ...quiet, storyCount: { rival_manager: 1, former_player: 2, press: 3 } } })).toBeNull();
  });

  it('답하지 않으면 다음 경기 뒤에 벌 없이 지나간다', () => {
    const inbox = firstText({ dynasty: enemy() })!;
    const late = tickInbox(inbox, 12);
    expect(late.items[0].status).toBe('expired');
    expect(late.items[0].outcomes).toBeUndefined();
    expect(late.pledge).toBeUndefined();
  });

  it('올라가는 일이 걸린 말은 그날 스코어가 아니라 누가 올라갔는지로 정산한다', () => {
    const settle = (next: Partial<NextFixtureContext>, over: Partial<MatchResult>, outcome: 'W' | 'D' | 'L') => {
      const { inbox } = answer(firstText({ dynasty: enemy() }, { next: nextMatch({ kind: 'ucl_knockout', label: 'UCL 8강 2차전', ...next }) })!, 'bold');
      const done = settlePledge({ inbox, match: match({ round: 12, competition: 'ucl', ...over }), competition: 'ucl', outcome, seasonNumber: 1, squad, conditions: {}, teamMorale: 0 })!;
      return [done.inbox.items[0].facts?.result, done.teamMorale];
    };
    const second = (lead: number) => ({ leg: 'second' as const, aggregateLead: lead });
    const pens = (winnerTeamId: string) => ({ extraTime: { winnerTeamId, penalties: { winnerTeamId } } }) as unknown as Partial<MatchResult>;
    expect(settle(second(-2), { homeGoals: 1, awayGoals: 0 }, 'W')).toEqual(['1-0 승 · 합계 탈락', -1]);
    expect(settle(second(2), { homeGoals: 0, awayGoals: 1 }, 'L')).toEqual(['0-1 패 · 합계 진출', 2]);
    expect(settle(second(1), { homeGoals: 1, awayGoals: 1 }, 'D')).toEqual(['1-1 무 · 합계 진출', 2]);
    expect(settle(second(-1), { homeGoals: 1, awayGoals: 0, ...pens(foe.id) }, 'L')).toEqual(['1-0 승 · 승부차기 탈락', -1]);
    expect(settle({ leg: 'first' }, { homeGoals: 1, awayGoals: 1 }, 'D')).toEqual(['1-1 무', 0]);
    expect(settle({ kind: 'cup', leg: 'single', label: 'FA 컵 8강' }, { homeGoals: 1, awayGoals: 1, ...pens(USER_CLUB_ID) }, 'W')).toEqual(['1-1 무 · 승부차기 진출', 2]);
    expect(settle({ kind: 'cup', leg: 'single', isFinal: true, label: 'FA 컵 결승' }, { homeGoals: 0, awayGoals: 2 }, 'L')).toEqual(['0-2 패 · 준우승', -1]);
  });

  it('기자에게 한 큰소리는 그 경기까지만 기억하고, 값은 말한 날 이미 치렀다', () => {
    const quiet = { ...createInboxState(), matchesSinceQuestion: 4, storyCount: { rival_manager: STORY_CHANNEL_CAP.rival_manager } };
    const asked = firstText({ inbox: quiet, matchIndex: 40 }, cupTie())!;
    expect(asked.items[0]).toMatchObject({ channel: 'press', clubId: foe.id });
    expect(answer(asked, 'calm').inbox.pledge).toBeUndefined();
    const { inbox, cue } = answer(asked, 'bold');
    expect(inbox.pledge).toEqual({ clubId: foe.id, stance: 'bold', season: 1, press: cue.quote });
    const done = settlePledge({ inbox, match: match({ round: 2, competition: 'cup' }), competition: 'cup', outcome: 'W', seasonNumber: 1, squad, conditions: {}, teamMorale: 1 })!;
    expect(done).toMatchObject({ teamMorale: 1, conditions: {}, inbox: { pledge: { settled: { competition: 'cup', round: 2 } } } });
    expect(done.inbox.items[0].facts?.result).toBeUndefined();
  });

  it('경기 뒤의 한마디는 채널 상한에 막히지 않고, 시즌 마지막 경기 뒤에도 온다', () => {
    const asked = answer(firstText({ dynasty: enemy() })!, 'calm').inbox;
    const after = (storyCount: ManagerInboxState['storyCount'], ctx?: Partial<ManagerMomentContext>, over: Partial<PhoneStoryParams> = {}) =>
      sendPhoneStory(params({ inbox: { ...tickInbox(asked, 12), storyCount }, dynasty: enemy(), match: match({ round: 11 }), round: 11, matchIndex: 12, ...over }, ctx));
    expect(after({ rival_manager: STORY_CHANNEL_CAP.rival_manager })?.items[0]).toMatchObject({ channel: 'rival_manager', status: 'info' });
    expect(after({ rival_manager: 1, former_player: 2, press: 3 })).toBeNull();
    // nothing ahead: what was begun is finished, and nobody asks anything new
    expect(after({ rival_manager: 1 }, { next: null })?.items[0]).toMatchObject({ channel: 'rival_manager', status: 'info' });
    const lastDay = { match: match({ round: season.totalRounds }), round: season.totalRounds };
    expect(after({ rival_manager: 1 }, {}, lastDay)?.items[0].status).toBe('info');
    expect(firstText({ dynasty: enemy(), ...lastDay, match: match({ awayTeamId: 'somebody' }) })).toBeNull();
    // beside a scene there is room for his last word, never for a question
    const day = { match: match({ round: 11 }), round: 11, matchIndex: 12 };
    expect(sendLastWord(params({ inbox: tickInbox(asked, 12), dynasty: enemy(), ...day }))?.items[0]).toMatchObject({ channel: 'rival_manager', status: 'info' });
    expect(Array.from({ length: 40 }, (_, i) => sendLastWord(params({ dynasty: enemy(), seed: `s${i}` }))).filter(Boolean)).toEqual([]);
    // a rival writes only while a place is left for his last word
    const crowded = { ...createInboxState(), matchesSinceQuestion: 4, storyCount: { former_player: 2, press: STORY_SEASON_CAP - 3 } };
    expect(firstText({ dynasty: enemy(), matchIndex: 40, inbox: crowded })?.items[0].channel).not.toBe('rival_manager');
  });

  it('답장 뒤의 반응은 다 읽기 전에 되풀이되지 않는다', () => {
    let inbox: ManagerInboxState = { ...createInboxState(), matchesSinceQuestion: 4 };
    const lines = AFTER_REPLY['rival_manager.calm'];
    const read: string[] = [];
    for (let i = 0; i < lines.length; i += 1) {
      const asked = firstText({ dynasty: enemy(), inbox: { ...inbox, storyCount: {}, lastStoryAt: undefined, toldStories: (inbox.toldStories ?? []).filter((k) => !k.includes('|')) } })!;
      inbox = answer(asked, 'calm').inbox;
      read.push(inbox.items[0].reactionText!);
    }
    expect([...read].sort()).toEqual([...lines].sort());
  });

  it('문자에 적힌 감독과 선수의 구단을 찾는다', () => {
    expect(findSenderClub(season, foe.id)?.name).toBe(foe.name);
    // out of this season's league, still in the catalogue; and nothing breaks without either
    const elsewhere = season.clubs.find((c) => !c.isUser && c.id !== foe.id)!;
    expect(findSenderClub({ ...season, clubs: [] }, elsewhere.id)?.name).toBe(elsewhere.name);
    expect([findSenderClub(null, undefined), findSenderClub(season, 'nobody')]).toEqual([undefined, undefined]);
  });

  it('목록의 지난 시즌 날짜는 짧고, 시즌이 끝난 뒤에는 다음 경기를 약속하지 않는다', () => {
    const inbox = firstText({ dynasty: enemy() })!;
    const old = { ...inbox.items[0], competition: 'ucl' as const, roundLabel: 'UCL 플레이오프' };
    const [thread] = buildPhoneThreads(buildPhoneMessages([], { ...inbox, items: [old] }));
    const draw = (phase: GameState['phase'], over: Partial<SeasonState> = {}) => {
      screen.state = { ...base, clubTier: 'small', phase, season: { ...season, managerInbox: inbox, ...over } };
      return {
        list: (seasonNumber: number) => renderToStaticMarkup(createElement(PhoneThreadList, { threads: [thread], seasonNumber, onOpen: () => undefined })),
        thread: () => renderToStaticMarkup(createElement(PhoneThreadView, { thread, seasonNumber: 2, onBack: () => undefined })),
        club: () => renderToStaticMarkup(createElement(PhoneClubTab)),
      };
    };
    expect(draw('season').list(1)).toContain('>UCL 플레이오프<');
    expect(draw('season').list(2)).toContain('>시즌 1<');
    expect(draw('season').list(2)).not.toContain('UCL 플레이오프<');
    expect(draw('season').thread()).toContain('시즌 1 · UCL 플레이오프');
    expect(draw('season').thread()).toContain('다음 경기 전까지 답장');
    expect(draw('season_end').thread()).not.toMatch(/경기 전까지|경기 안에/);
    // the table is final: nothing left to keep, nothing left to watch
    const ranked = (rank: number) => {
      const own = season.standings.find((r) => r.isUser)!;
      const others = season.standings.filter((r) => !r.isUser);
      const standings = [...others.slice(0, rank - 1), own, ...others.slice(rank - 1)].map((r, i) => ({ ...r, points: 90 - i * 3 }));
      return (currentRound: number) => draw('season_end', { standings, currentRound, clubBusiness: base.season!.clubBusiness ?? ({ reputation: 50, events: [] } as never) }).club();
    };
    const target = Number(/font-display[^>]*>(\d+)위/.exec(ranked(1)(10))![1]);
    expect(ranked(target)(10)).toContain('끝까지 지켜 주세요');
    expect(ranked(target)(season.totalRounds)).toContain('목표 순위 안에서 마쳤습니다');
    expect(ranked(target + 1)(10)).toContain('남은 경기를 지켜보겠습니다');
    expect(ranked(target + 1)(season.totalRounds)).toContain('목표에 조금 모자란 채 끝났습니다');
  });

  it('강하게 받아친 말은 다음 맞대결이 정산하고, 그 감독이 한 번 더 쓴다', () => {
    const asked = firstText({ dynasty: enemy() })!;
    const { inbox, cue } = answer(asked, 'bold');
    expect(inbox.pledge).toEqual({ clubId: foe.id, stance: 'bold', season: 1 });
    expect(cue).toMatchObject({ channel: 'rival_manager', stance: 'bold', clubId: foe.id, clubName: foe.name, who: asked.items[0].senderName });
    expect(cue.quote).toBe(inbox.items[0].chosenQuote);
    const conditions = { [squad[0].id]: { morale: 3 }, [squad[1].id]: { morale: 5 }, [squad[2].id]: { morale: -5 } } as never;
    const settle = (over: Partial<MatchResult>, outcome: 'W' | 'D' | 'L', box = inbox) =>
      settlePledge({ inbox: tickInbox(box, 12), match: match({ round: 11, ...over }), competition: 'league', outcome, seasonNumber: 1, squad, conditions, teamMorale: 1 });
    expect(settle({ awayTeamId: 'somebody' }, 'W')).toBeNull();
    const won = settle({}, 'W')!;
    expect(won.inbox.pledge?.settled).toEqual({ competition: 'league', round: 11 });
    expect(won.teamMorale).toBe(1 + PLEDGE_STAKES.win);
    // a kept word never sets a man on fire, and never cools one who already is
    expect([0, 1, 2, 3].map((i) => won.conditions[squad[i].id].morale)).toEqual([4, 5, -3, 2]);
    expect(won.inbox.items[0]).toMatchObject({ facts: { result: '2-1 승' }, outcomes: [{ label: '팀', delta: 2 }] });
    const lost = settle({ homeGoals: 0 }, 'L')!;
    expect(lost.conditions[squad[3].id].morale).toBe(PLEDGE_STAKES.loss);
    expect(lost.inbox.items[0].outcomes).toEqual([{ label: '팀', delta: -1 }]);
    const drawn = settle({ homeGoals: 1 }, 'D')!;
    expect(drawn.teamMorale).toBe(1);
    expect(drawn.inbox.items[0].outcomes).toEqual(inbox.items[0].outcomes);
    // settled once, and a calm word costs nothing
    expect(settle({}, 'L', won.inbox)).toBeNull();
    expect(settle({}, 'L', answer(asked, 'calm').inbox)!.teamMorale).toBe(1);

    const after = sendPhoneStory(params({ inbox: won.inbox, dynasty: enemy(), match: match({ round: 11 }), round: 11, matchIndex: 12 }))!;
    expect(after.items[0]).toMatchObject({ channel: 'rival_manager', status: 'info', clubId: foe.id, senderName: asked.items[0].senderName });
    expect(after.items[0].text).not.toMatch(/[{}]/);
    expect(after.storyCount?.rival_manager).toBe(2);
  });

  const withPupil = (over: { apps?: number; alumni?: boolean } = {}): Partial<PhoneStoryParams> => {
    const man = season.aiRosters[foe.id].find((p) => p.position === 'FW')!;
    const apps = over.apps ?? 34;
    return {
      dynasty: {
        ...base.dynasty!,
        alumni: over.alumni === false ? {} : { [man.id]: { s: 1, r: 0, via: 'sell', ovr: man.ovr, feeM: 60, to: foe.name } },
        dynastyPlayerLedger: {
          [man.id]: { playerId: man.id, name: man.name, position: 'FW', apps, goals: 12, assists: 4, isHomegrownYouth: false, bySeason: { 1: { apps, goals: 12, assists: 4 } } },
        },
      } as unknown as DynastyCareerState,
    };
  };

  it('옛 제자는 우리 팀에서 뛴 선수만, 진짜 기록으로 쓴다', () => {
    const man = season.aiRosters[foe.id].find((p) => p.position === 'FW')!;
    const inbox = firstText(withPupil())!;
    expect(inbox.items[0]).toMatchObject({ channel: 'former_player', senderName: man.name, playerId: man.id, clubId: foe.id, status: 'open' });
    for (const [key, value] of Object.entries(inbox.items[0].facts ?? {}))
      expect({ foe: foe.name, apps: 34, goals: 12, assists: 4, seasons: 1, fee: 60, vsGoals: 0 }[key] ?? value).toBe(value);
    expect(render(inbox.items[0]).choices.map((c) => c.id)).toEqual(['warm', 'edgy']);
    // only a target, or a man with four matches: nobody's old pupil
    expect(firstText(withPupil({ alumni: false }))).toBeNull();
    expect(firstText(withPupil({ apps: 4 }))).toBeNull();
    // one of ours again
    expect(firstText({ ...withPupil(), squad: [...squad, man] })).toBeNull();

    const { inbox: answered, cue } = answer(inbox, 'edgy');
    expect(answered.exMoods).toEqual({ [man.id]: 'edgy' });
    expect(cue).toMatchObject({ channel: 'former_player', stance: 'edgy', who: man.name, playerId: man.id, clubName: foe.name });
    const scored = match({ round: 11, homeGoals: 0, awayGoals: 1 }, [{ playerId: man.id, playerName: man.name, goals: 1 }]);
    const after = sendPhoneStory(params({ ...withPupil(), inbox: tickInbox(answered, 12), match: scored, round: 11, matchIndex: 12, outcome: 'L' }))!;
    expect(after.items[0]).toMatchObject({ channel: 'former_player', status: 'info', playerId: man.id });
    // once in a run, whatever the season
    const later = { ...carryInboxToNewSeason(answered)!, matchesSinceQuestion: 4 };
    expect(firstText({ ...withPupil(), inbox: later, season: { ...season, seasonNumber: 2, currentRound: 10 } })).toBeNull();
  });

  it('옛 제자는 다음 경기에 나올 만한 선수일 때만 먼저 쓴다', () => {
    const roster = season.aiRosters[foe.id];
    const eleven = (conditions = season.playerConditions) =>
      resolveOpponentMatchdayRoster({ season: { ...season, playerConditions: conditions }, competition: 'league', club: foe, userStarters: squad, userBench: [] }).slice(0, 11).map((p) => p.id);
    const asPupil = (man: Player): Partial<PhoneStoryParams> => ({
      dynasty: {
        ...base.dynasty!,
        alumni: { [man.id]: { s: 1, r: 0, via: 'sell', ovr: man.ovr, feeM: 60, to: foe.name } },
        dynastyPlayerLedger: { [man.id]: { playerId: man.id, name: man.name, position: man.position, apps: 34, goals: 12, assists: 4, bySeason: { 1: { apps: 34, goals: 12, assists: 4 } } } },
      } as unknown as DynastyCareerState,
    });
    const regular = roster.find((p) => p.position === 'FW' && eleven().includes(p.id))!;
    const reserve = roster.find((p) => p.position !== 'GK' && !eleven().includes(p.id))!;
    expect(firstText(asPupil(regular))?.items[0].playerId).toBe(regular.id);
    expect(firstText(asPupil(reserve))).toBeNull();
    // hurt in the round just played: the season does not know it yet, the caller does
    const conditions = {
      ...season.playerConditions,
      [regular.id]: { morale: 0, injury: { severity: 'major', label: '햄스트링', matchesRemaining: 6, totalMatches: 6 }, consecutiveBenchMatches: 0, consecutiveMatchesPlayed: 0, recentGoalDrought: 0 },
    } as unknown as SeasonState['playerConditions'];
    expect(eleven(conditions)).not.toContain(regular.id);
    expect(firstText({ ...asPupil(regular), conditions })).toBeNull();
  });

  it('시즌 막판까지 말이 없던 기자는 다른 채널보다 먼저 묻는다', () => {
    const wins = (rounds: number[]) => rounds.map((round) => match({ round, awayTeamId: 'somebody' }));
    const day = (round: number, over: Partial<PhoneStoryParams> = {}) =>
      ({
        season: { ...season, currentRound: round, userMatchHistory: wins([round - 2, round - 1, round]) },
        round, matchIndex: round + 1, match: match({ round, awayTeamId: 'somebody' }), dynasty: enemy(), isQuestionDue: true, ...over,
      }) satisfies Partial<PhoneStoryParams>;
    const senders = (over: Partial<PhoneStoryParams>) =>
      Array.from({ length: 24 }, (_, i) => sendPhoneStory(params({ ...over, seed: `s${i}` }))?.items[0].channel);
    const late = Math.ceil((season.totalRounds * 2) / 3);
    expect(new Set(senders(day(late)))).toEqual(new Set(['press']));
    // three in a row are no story before that, and one question a season is enough
    expect(senders(day(late - 1))).not.toContain('press');
    expect(senders(day(late, { inbox: { ...createInboxState(), matchesSinceQuestion: 4, storyCount: { press: 1 } } }))).not.toContain('press');
    // the distance between two conversations stays
    expect(new Set(senders(day(late, { inbox: { ...createInboxState(), matchesSinceQuestion: 4, lastStoryAt: late + 2 - STORY_MIN_GAP } })))).toEqual(new Set([undefined]));
  });

  it('바로 앞 경기에서 붙은 상대라면 그 경기를 며칠 전 일로 말한다', () => {
    const played = { moments: [{ k: 'ko_loss', s: 1, c: 'cup', r: 32, gf: 0, ga: 2, i: 5 }], last: { s: 1, c: 'cup', r: 32, gf: 0, ga: 2 } } as unknown as Partial<RivalryClubRecord>;
    const facts = (awayTeamId: string) => textsOf({ dynasty: enemy(played), match: match({ awayTeamId }) }).filter((it) => it.templateId === 'rv_knocked_us_out').map((it) => it.facts?.mWhen);
    expect(facts(foe.id)).toEqual(['며칠 전']);
    expect(facts('somebody')).toEqual(['이번 시즌']);
    // an older night stays an older night, whoever was met last
    const older = { ...played, moments: [{ k: 'ko_loss', s: 1, c: 'cup', r: 32, gf: 0, ga: 2, i: 4 }] } as unknown as Partial<RivalryClubRecord>;
    const said = textsOf({ dynasty: enemy(older), match: match() }).find((it) => it.templateId === 'rv_knocked_us_out');
    expect(said?.facts?.mWhen).toBe('이번 시즌');
    const scene = pickRivalScene(params({ dynasty: enemy(played), match: match({ competition: 'cup' }) }, cupTie()))!;
    expect(scene.facts.mWhen).toBe('며칠 전');
  });

  it('두 경기 합계로 크게 이긴 감독의 한마디는 합계를 안다', () => {
    const said = (lead: number, goals: [number, number]) => {
      const leg = { next: nextMatch({ kind: 'ucl_knockout', leg: 'second', aggregateLead: lead, label: 'UCL 8강 2차전' }) };
      const asked = firstText({ dynasty: enemy() }, leg)!;
      expect(asked.items[0].channel).toBe('rival_manager');
      const day = match({ round: 1002, competition: 'ucl', homeGoals: goals[0], awayGoals: goals[1] });
      const after = { dynasty: enemy({ moments: [{ k: 'ko_loss', s: 1, c: 'ucl', r: 1002, gf: goals[0], ga: goals[1], i: 5 }] }), match: day, competition: 'ucl', matchIndex: 12 } as const;
      const outcome = goals[0] > goals[1] ? 'W' : goals[0] < goals[1] ? 'L' : 'D';
      return new Set(
        Array.from({ length: 30 }, (_, i) => sendLastWord(params({ ...after, inbox: tickInbox(asked, 12), outcome, seed: `s${i}` }))?.toldStories?.at(-1)?.split('|')[0]),
      );
    };
    expect(said(-3, [1, 0])).toEqual(new Set(['rf_through', 'rf_through_quiet']));
    expect(said(0, [0, 1])).toEqual(new Set(['rf_through', 'rf_through_2']));
  });

  it('기자는 연승, 소규모 구단의 상위권 같은 날에만 묻고, 평판은 1까지만 움직인다', () => {
    const wins = [7, 8, 9, 10].map((round) => match({ round, awayTeamId: 'somebody' }));
    const inbox = firstText({ season: { ...season, currentRound: 10, userMatchHistory: wins } })!;
    expect(inbox.items[0]).toMatchObject({ channel: 'press', status: 'open' });
    expect(inbox.items[0].senderName).toMatch(/ 기자$/);
    expect(pressTopicOf(inbox.items[0].templateId)).toBe('win_run');
    const { inbox: done, cue } = answer(inbox, 'bold');
    expect(cue).toMatchObject({ channel: 'press', topic: 'win_run', stance: 'bold' });
    expect(cue.who).not.toContain('기자');
    expect(cue.clubName).toBeUndefined();
    expect(done.pledge).toBeUndefined();
    // a regular question is waiting for this slot
    expect(firstText({ isQuestionDue: true, season: { ...season, currentRound: 10, userMatchHistory: wins } })).toBeNull();
    const small = firstText({ isSmallClub: true }, { userRank: 3 })!;
    expect(pressTopicOf(small.items[0].templateId)).toBe('small_club');
  });

  it('기록이 없는 시즌이 있는 회차에서는 맞대결을 세지 않고, 첫 만남이라고도 하지 않는다', () => {
    const counts = (items: ManagerInboxItem[]) =>
      items.filter((it) => ['p', 'w', 'l', 'goals', 'run', 'rec', 'ourRec'].some((k) => it.facts?.[k] !== undefined)).map((it) => it.templateId);
    const played = { p: 6, w: 1, d: 1, l: 4, gf: 12, ga: 18, streak: -3, moments: [] };
    for (const since of [2, 3] as const) {
      const on = (dynasty: DynastyCareerState): Partial<PhoneStoryParams> => ({
        dynasty: { ...dynasty, rivalries: { ...dynasty.rivalries!, since } },
        season: { ...season, seasonNumber: since, currentRound: 10 },
      });
      const said = [...textsOf(on(enemy(played))), ...textsOf(on(enemy(played)), cupTie())];
      expect(said.map((it) => it.templateId)).toEqual(expect.arrayContaining(['rv_old_foes', 'rv_cup_tie']));
      expect(counts(said)).toEqual([]);
      for (const it of said) expect(getInboxPromptText(it, names), it.templateId).not.toMatch(/\d(번|경기|승|패|무|골|연)/);
      const strangers = { ...base.dynasty!, rivalries: { ...enemy().rivalries!, clubs: {} } };
      expect(scriptsOf(on(strangers), cupTie())).not.toContain('rv_first_meeting');
      const story = params({ ...on(enemy(played)) }, cupTie());
      expect(Object.keys(pickRivalScene(story)?.facts ?? {}).filter((k) => ['p', 'nth', 'goals', 'w', 'l'].includes(k))).toEqual([]);
    }
    // with the whole run on record they do count
    expect(counts(textsOf({ dynasty: enemy(played) }))).toEqual(expect.arrayContaining(['rv_run_his', 'rv_record_up', 'rv_goals', 'pr_eve_numbers']));
    expect(pickRivalScene(params({ dynasty: enemy(played) }, cupTie()))?.facts).toMatchObject({ p: 6, nth: 7, goals: 30 });
    expect(scriptsOf({ dynasty: { ...base.dynasty!, rivalries: { ...enemy().rivalries!, clubs: {} } } }, cupTie())).toContain('rv_first_meeting');
  });

  it('이적 얘기는 그 선수가 아직 그 팀에 있을 때만 꺼낸다', () => {
    const theirs = season.aiRosters[foe.id][3].name;
    const say = (k: 'hijack' | 'betrayal', n: string) => scriptsOf({ dynasty: enemy({ moments: [{ k, s: 1, n }] }) });
    expect(say('betrayal', theirs)).toContain('rv_bought_our_man');
    expect(say('hijack', theirs)).toContain('rv_took_our_target');
    for (const name of [squad[4].name, '떠나고 없는 선수']) {
      expect(say('betrayal', name)).not.toContain('rv_bought_our_man');
      expect(say('hijack', name)).not.toContain('rv_took_our_target');
    }
  });

  it('결승 앞의 문자는 결승 얘기를 하고, 올라간다는 말을 하지 않는다', () => {
    const final = scriptsOf(withPupil(), cupTie({ isFinal: true, label: 'FA 컵 결승' }));
    expect(final).toEqual(expect.arrayContaining(['rv_final', 'ex_final', 'pr_ko_final', 'pr_ko_trophy']));
    for (const id of ['ex_knockout', 'rv_cup_tie', 'pr_ko_cup', 'ex_academy_away']) expect(final).not.toContain(id);
    expect(scriptsOf(withPupil(), cupTie())).toContain('ex_knockout');
  });

  it('리그 연패를 끊을 수 있냐는 질문은 다음이 리그일 때만 나온다', () => {
    const losses = [8, 9, 10].map((round) => match({ round, awayTeamId: 'somebody', homeGoals: 0 }));
    const beaten = { season: { ...season, currentRound: 10, userMatchHistory: losses }, outcome: 'L' as const };
    expect(scriptsOf(beaten)).toContain('pr_slump_fix');
    const beforeCup = scriptsOf(beaten, cupTie({ label: 'FA 컵 16강', isLateRound: false }));
    expect(beforeCup).toContain('pr_slump_words');
    expect(beforeCup).not.toContain('pr_slump_fix');
  });

  it('우승했던 팀에게 작은 구단의 이변이냐고 묻지 않는다', () => {
    const asked = (finalLeagueRank: number) =>
      scriptsOf(
        {
          isSmallClub: true,
          season: { ...season, seasonNumber: 2, currentRound: 10 },
          dynasty: { ...base.dynasty!, seasonSnapshots: [{ seasonNumber: 1, finalLeagueRank, isLeagueChampion: finalLeagueRank === 1 }] } as unknown as DynastyCareerState,
        },
        { userRank: 3 },
      ).filter((id) => pressTopicOf(id) === 'small_club');
    expect(asked(1)).toEqual([]);
    expect(asked(3)).toEqual(['pr_small_keep']);
    expect(asked(12).sort()).toEqual(['pr_small_foretold', 'pr_small_keep']);
  });

  it('이야기를 나눈 뒤의 문자는 다 쓰기 전에는 되풀이되지 않는다', () => {
    let inbox: ManagerInboxState = createInboxState();
    const heard: string[] = [];
    for (let i = 0; i < 9; i += 1) {
      inbox = addMomentFollowUp(i === 5 ? carryInboxToNewSeason(inbox)! : inbox, {
        event: { templateId: 'x', category: 'press_conference', targetScope: 'player', targetPlayerName: '정우진', targetPlayerId: 'p' } as ActiveManagerEvent,
        resolution: { riskSucceeded: true, chosenLabel: 'x', outcomes: [] } as unknown as ManagerEventResolution,
        captainName: null, seasonNumber: 1, round: i, competition: 'league', matchIndex: i,
      });
      heard.push(inbox.items[0].text!);
    }
    const fresh = new Set(heard).size;
    expect(fresh).toBeGreaterThanOrEqual(6);
    expect(new Set(heard.slice(0, fresh)).size).toBe(fresh);
    expect(heard.slice(fresh)).toEqual(heard.slice(0, heard.length - fresh));
    expect(sanitizeInboxState(JSON.parse(JSON.stringify(inbox)))!.toldStories).toEqual(inbox.toldStories);
  });

  it('숙적과 다시 만나는 날의 장면은 사실만 말하고 시즌에 한 번이다', () => {
    const last = { s: 1, c: 'cup', r: 32, gf: 0, ga: 1 } as RivalryClubRecord['last'];
    const story = params({ dynasty: enemy({ last }) });
    const scene = pickRivalScene(story)!;
    expect(scene.template.id).toBe('rs_empty_shelf');
    for (const text of [scene.template.prompt, ...scene.template.choices.map((c) => c.quote)]) {
      expect(fill(text, scene.facts)).not.toMatch(/[{}]/);
    }
    expect(pickRivalScene({ ...story, inbox: { ...story.inbox, toldStories: ['rs_tunnel|x|1'] } })).toBeNull();
    expect(pickRivalScene(params())).toBeNull();
    // the cup has come home since: the shelf is not empty
    const later: PhoneStoryParams = { ...story, season: { ...season, seasonNumber: 3, currentRound: 10 } };
    const won = [{ seasonNumber: 2, cupWon: true, uclWon: false }];
    expect(pickRivalScene(later)!.template.id).toBe('rs_empty_shelf');
    expect(pickRivalScene({ ...later, dynasty: { ...story.dynasty!, seasonSnapshots: won } as unknown as DynastyCareerState })!.template.id).toBe('rs_old_score');
  });

  it('두 번째 시즌부터는 아는 라이벌과 붙는 날이면, 첫 시즌에는 세 번째 만남이면 장면이 열린다', () => {
    const known = { p: 3, w: 1, d: 1, l: 1, gf: 4, ga: 4, streak: 0, heat: 20, moments: [], last: { s: 1, c: 'league', r: 9, gf: 1, ga: 1 } } as unknown as RivalryClubRecord;
    const day = (seasonNumber: 1 | 2 | 3, record: Partial<RivalryClubRecord>, toldStories: string[] = []) =>
      pickRivalScene(params({ dynasty: enemy({ ...known, ...record }), season: { ...season, seasonNumber, currentRound: 10 }, inbox: { ...createInboxState(), toldStories } }));
    // a plain league match, in every season until the scenes for everybody are used up
    const seen: string[] = [];
    for (const s of [2, 3] as const) {
      const scene = day(s, {}, seen.map((id) => `${id}|x|1`))!;
      expect(scene).not.toBeNull();
      seen.push(scene.template.id);
    }
    expect(new Set(seen).size).toBe(2);
    expect(day(2, { heat: 0 })).toBeNull();
    // the first season knows no old enemies: only the man in the tunnel, and only when it is the third time
    expect(day(1, { heat: 0, p: 2, d: 0 })?.template.id).toBe('rs_tunnel');
    expect(day(1, { heat: 0, p: 2, d: 0 })?.facts.nth).toBe(3);
    expect(day(1, { heat: 0, p: 1, d: 0, l: 0 })).toBeNull();
    // plenty of goals: the press may ask for a word too; few of them, and only the tunnel is left
    expect(day(1, { heat: 0 }, ['rs_tunnel|x|0'])?.template.id).toBe('rs_one_word');
    expect(day(1, { heat: 0, gf: 2, ga: 2 }, ['rs_tunnel|x|0'])).toBeNull();
  });

  it('터널의 첫마디는 회차마다 다르고, 어느 쪽이든 사실로 채워진다', () => {
    const third = { p: 2, w: 1, d: 0, l: 1, gf: 2, ga: 2, streak: 0, heat: 0, moments: [] };
    const heard = new Set<string>();
    for (let i = 0; i < 20; i += 1) {
      const { template, facts } = pickRivalScene(params({ dynasty: enemy(third), seed: `run-${i}` }))!;
      expect(template.id).toBe('rs_tunnel');
      expect(fill(template.prompt, facts)).toContain('3번째');
      heard.add(template.prompt);
    }
    expect(heard.size).toBe(2);
  });

  it('회견장의 농담은 농담으로 신문에 간다', () => {
    const told = { ...season, managerInbox: { ...createInboxState(), toldStories: [`rs_one_word|${foe.id}|1`] } };
    const quote = (choiceId: string) =>
      quoteFromRivalScene(told, { templateId: 'rs_one_word', category: 'press_conference' }, choiceId, { chosenQuote: '"일찍들 오세요."' } as ManagerEventResolution, {
        season: 1, competition: 'league', round: 10,
      });
    expect(quote('light')).toMatchObject({ stance: 'calm', light: true, quote: '일찍들 오세요.', clubName: foe.name });
    for (const id of ['calm', 'bold']) expect(quote(id)).not.toHaveProperty('light');
  });

  it('저장을 다녀와도 그대로고, 옛 세이브와 깨진 값도 열린다', () => {
    const { inbox } = answer(firstText({ dynasty: enemy() })!, 'bold');
    const box: ManagerInboxState = { ...inbox, exMoods: { a: 'warm' } };
    expect(sanitizeInboxState(JSON.parse(JSON.stringify(box)))).toEqual(JSON.parse(JSON.stringify(box)));
    const old = { items: [], serial: 3, matchesSinceQuestion: 2 };
    expect(sanitizeInboxState(old)).toMatchObject(old);
    const broken = sanitizeInboxState({ ...box, pledge: 'x', exMoods: { a: 'cold', b: 'edgy' }, toldStories: [1, 'rv|x|1'], storyCount: { press: 'many' } })!;
    expect(broken.pledge).toBeUndefined();
    expect(broken.exMoods).toEqual({ b: 'edgy' });
    expect(broken.toldStories).toEqual(['rv|x|1']);
    const next = carryInboxToNewSeason(box)!;
    expect(next).toMatchObject({ toldStories: box.toldStories, exMoods: { a: 'warm' } });
    expect(next.pledge ?? next.storyCount ?? next.lastStoryAt).toBeUndefined();
  });
});

describe('v13.1.0 핸드폰 새 채널: 한 시즌', () => {
  const texts = new Map<string, ManagerInboxItem>();
  const answered: string[] = [];
  let cueCount = 0;
  let printedAtOnce = 0;
  let deepest = 0;
  let popups = 0;
  let last: GameState;

  beforeAll(() => {
    let a = 77;
    vi.spyOn(Math, 'random').mockImplementation(() => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    });
    let state = createInitialState();
    const go = (...actions: Action[]) => {
      for (const action of actions) {
        const before = state;
        state = gameReducer(state, action);
        const event = state.season?.managerEvents?.activeEvent;
        if (event && event !== before.season?.managerEvents?.activeEvent) popups += 1;
        for (const it of state.season?.managerInbox?.items ?? []) texts.set(it.id, it);
        deepest = Math.max(deepest, state.season?.managerInbox?.items.length ?? 0);
      }
    };
    go({ type: 'START_NEW_CAREER' }, { type: 'SELECT_CLUB_TIER', payload: { tier: 'small' } }, { type: 'START_DRAFT' }, { type: 'AUTO_COMPLETE_DRAFT' }, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
    // two old enemies in the table
    const [one, two] = state.season!.clubs.filter((c) => !c.isUser);
    const feud = { p: 4, w: 2, d: 1, l: 1, gf: 7, ga: 6, heat: 90, streak: 1, moments: [{ k: 'late_win', s: 1, c: 'league', r: 0, gf: 2, ga: 1, m: 88, n: '박지후' }] };
    state = {
      ...state,
      dynasty: {
        ...state.dynasty!,
        rivalries: { cursor: { s: 1, league: 0, cup: 0, ucl: 0 }, clubs: { [one.id]: feud, [two.id]: feud } } as unknown as DynastyCareerState['rivalries'],
      },
    };
    for (let guard = 0; guard < 120 && state.phase === 'season' && state.season!.currentRound < state.season!.totalRounds; guard += 1) {
      const event = state.season!.managerEvents?.activeEvent;
      if (event) go({ type: 'RESOLVE_MANAGER_EVENT', payload: { choiceId: event.choices[1].id } }, { type: 'DISMISS_MANAGER_EVENT_RESOLUTION' });
      if (state.season!.staffCoach?.pendingSelection) go({ type: 'SKIP_STAFF_COACH' });
      for (const it of state.season!.managerInbox?.items ?? []) {
        if (it.status !== 'open' || !isPhoneStory(it) || answered.length % 3 === 2) {
          if (it.status === 'open' && isPhoneStory(it)) answered.push('left alone');
          continue;
        }
        const reputation = state.season!.clubBusiness!.reputation;
        go({ type: 'ANSWER_INBOX_MESSAGE', payload: { itemId: it.id, choiceId: 'bold' } });
        answered.push(it.id);
        // the words are in the papers before the match they are about, or wait for the first round of the season
        const { newsFeed, pendingPhoneNews } = state.season!;
        if (newsFeed?.lastGeneratedKey) {
          expect(newsFeed.items[0].topicKey).toBe(`phone-quote-${it.id}`);
          expect(newsFeed.items[0].round).toBe(state.season!.currentRound);
          expect(pendingPhoneNews ?? []).toEqual([]);
          printedAtOnce += 1;
        } else {
          expect(pendingPhoneNews![0]).toMatchObject({ id: it.id, channel: it.channel });
          expect(pendingPhoneNews!.length).toBeLessThanOrEqual(3);
        }
        cueCount += 1;
        const moved = state.season!.clubBusiness!.reputation - reputation;
        expect(Math.abs(moved)).toBe(it.channel === 'press' ? 1 : 0);
        expect(texts.get(it.id)!.reputationDelta ?? 0).toBe(moved);
      }
      go({ type: 'DISMISS_INJURY_ALERTS' }, { type: 'AUTO_OPTIMIZE_LINEUP' });
      if (state.season!.transferMarket.isOpen) go({ type: 'TRANSFER_CLOSE_WINDOW' });
      const at = `${state.season!.currentRound}|${state.season!.cup?.pendingStage}`;
      go({ type: 'SIMULATE_SINGLE_MATCH_INSTANT' }, { type: 'REFRESH_ROUND_NEWS' });
      if (at === `${state.season!.currentRound}|${state.season!.cup?.pendingStage}`) go({ type: 'SIMULATE_TO_NEXT_TRANSFER' });
    }
    last = state;
  }, 60_000);
  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('드물게 오고, 간격과 상한을 지킨다', () => {
    const news = [...texts.values()].filter(isNew).sort((x, y) => x.matchIndex - y.matchIndex);
    expect(news.length).toBeGreaterThanOrEqual(2);
    expect(news.length).toBeLessThanOrEqual(STORY_SEASON_CAP);
    // a new conversation minds the cap of its channel; the one text after the match only that of the season
    for (const channel of NEW_CHANNELS)
      news.filter((it) => it.channel === channel).forEach((it, i) => expect(it.templateId === undefined || i < STORY_CHANNEL_CAP[channel]).toBe(true));
    const questions = news.filter((it) => it.templateId);
    questions.slice(1).forEach((it, i) => expect(it.matchIndex - questions[i].matchIndex).toBeGreaterThanOrEqual(STORY_MIN_GAP));
    expect(new Set(questions.map((it) => it.templateId)).size).toBe(questions.length);
    // never two questions after one match
    const all = [...texts.values()].filter((it) => it.templateId);
    expect(new Set(all.map((it) => it.matchIndex)).size).toBe(all.length);
    expect(popups).toBeLessThanOrEqual(10);
    expect(deepest).toBeLessThanOrEqual(INBOX_LIMIT);
    expect(cueCount).toBeGreaterThan(0);
    expect(printedAtOnce).toBeGreaterThan(0);
  });

  it('저장본에 그대로 남고 새 시즌에는 신문사로 갈 말이 비어 있다', () => {
    const saved = JSON.parse(JSON.stringify(compactGameStateForStorage(last))) as GameState;
    expect(sanitizeInboxState(saved.season!.managerInbox)).toEqual(JSON.parse(JSON.stringify(last.season!.managerInbox)));
    for (const it of texts.values()) if (it.templateId && PHONE_SCRIPT_CHANNEL.has(it.templateId)) expect(JSON.stringify(it).length).toBeLessThan(700);
  });
});

describe('v13.1.0 핸드폰 새 채널: 세 시즌', () => {
  afterAll(() => {
    vi.restoreAllMocks();
  });

  /** A whole run with one kind of answer: the banks of the papers are used as one-sidedly as they can be */
  const missing = (stance: 'calm' | 'silent'): { answers: number; unprinted: string[]; unquoted: string[] } => {
    let a = 41;
    vi.spyOn(Math, 'random').mockImplementation(() => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    });
    const found = { answers: 0, unprinted: [] as string[], unquoted: [] as string[] };
    let state = createInitialState();
    const go = (...actions: Action[]) => {
      for (const action of actions) state = gameReducer(state, action);
    };
    const size = () => [...state.starters, ...state.bench].filter(Boolean).length;
    go({ type: 'START_NEW_CAREER' }, { type: 'SELECT_CLUB_TIER', payload: { tier: 'mid' } }, { type: 'START_DRAFT' }, { type: 'AUTO_COMPLETE_DRAFT' }, { type: 'SELECT_LEAGUE', payload: { leagueId: 'bundesliga' } });
    for (const seasonNumber of [1, 2, 3]) {
      go({ type: 'REFRESH_ROUND_NEWS' });
      for (let guard = 0; guard < 120 && state.phase === 'season' && state.season!.currentRound < state.season!.totalRounds; guard += 1) {
        const event = state.season!.managerEvents?.activeEvent;
        if (event) go({ type: 'RESOLVE_MANAGER_EVENT', payload: { choiceId: event.choices[1].id } }, { type: 'DISMISS_MANAGER_EVENT_RESOLUTION' });
        if (state.season!.staffCoach?.pendingSelection) go({ type: 'SKIP_STAFF_COACH' });
        for (const it of state.season!.managerInbox?.items ?? []) {
          if (it.status !== 'open' || !isPhoneStory(it)) continue;
          const choiceId = it.channel === 'former_player' ? 'warm' : stance;
          go({ type: 'ANSWER_INBOX_MESSAGE', payload: { itemId: it.id, choiceId } });
          found.answers += 1;
          const at = `시즌 ${seasonNumber} ${it.templateId} ${choiceId}`;
          const top = state.season!.newsFeed?.items[0];
          const quote = state.season!.managerInbox!.items.find((x) => x.id === it.id)!.chosenQuote!;
          if (top?.topicKey !== `phone-quote-${it.id}`) found.unprinted.push(at);
          else if (!`${top.headline} ${top.body}`.includes(quote.replace(/^"|\.?"?$/g, ''))) found.unquoted.push(`${at}: ${top.headline} / ${top.body}`);
        }
        go({ type: 'DISMISS_INJURY_ALERTS' }, { type: 'AUTO_OPTIMIZE_LINEUP' });
        if (state.season!.transferMarket.isOpen) go({ type: 'TRANSFER_CLOSE_WINDOW' });
        const at = `${state.season!.currentRound}|${state.season!.cup?.pendingStage}`;
        go({ type: 'SIMULATE_SINGLE_MATCH_INSTANT' }, { type: 'REFRESH_ROUND_NEWS' });
        if (at === `${state.season!.currentRound}|${state.season!.cup?.pendingStage}`) go({ type: 'SIMULATE_TO_NEXT_TRANSFER' });
      }
      if (seasonNumber === 3) break;
      for (let i = 0; i < 8 && state.phase === 'season'; i += 1) go({ type: 'SKIP_TO_SEASON_END' });
      state = { ...state, phase: 'season_end' };
      go({ type: 'ENTER_DYNASTY_OFFSEASON' }, ...([2, 3, 4] as const).map((step): Action => ({ type: 'OFFSEASON_SET_STEP', payload: { step } })));
      for (let i = 0; i < 12 && size() < 16; i += 1) go({ type: 'OFFSEASON_EMERGENCY_FILL' });
      go({ type: 'START_NEXT_DYNASTY_SEASON' });
      expect(state.season!.seasonNumber).toBe(seasonNumber + 1);
    }
    return found;
  };

  it.each(['calm', 'silent'] as const)('늘 같은 태도로 답해도 모든 답이 바로, 그 말 그대로 신문에 실린다 (%s)', (stance) => {
    const { answers, unprinted, unquoted } = missing(stance);
    expect(answers).toBeGreaterThanOrEqual(5);
    expect(unprinted).toEqual([]);
    expect(unquoted).toEqual([]);
  }, 180_000);
});
