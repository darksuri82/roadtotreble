import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PixelDynastyEpilogueSvg } from '../components/dynasty/PixelDynastyEpilogueSvg';
import { DynastyChronicleSection } from '../components/dynasty/chronicle/DynastyChronicleSection';
import sectionSource from '../components/dynasty/chronicle/DynastyChronicleSection.tsx?raw';
import hallSource from '../components/dynasty/DynastyHallOfFameView.tsx?raw';
import modalSource from '../components/dynasty/SeasonBridgeStoryModal.tsx?raw';
import { resolveSeasonBridgeNarrative } from '../components/dynasty/SeasonBridgeStoryModal';
import { calculateChemistry } from '../engine/chemistryEngine';
import {
  buildChronicleCards,
  chronicleRecord,
  collectSeasonBridgeStory,
  collectSeasonChronicleFacts,
  findChronicleStories,
} from '../engine/dynastyChronicleEngine';
import engineSource from '../engine/dynastyChronicleEngine.ts?raw';
import type { ChronicleInput, SeasonBridgeStory } from '../engine/dynastyChronicleEngine';
import summarySource from '../components/league/SeasonSummary.tsx?raw';
import { buildDynastyEpilogueChapters } from '../engine/dynastyEpilogueEngine';
import { compactGameStateForStorage, createInitialState, gameReducer } from '../store/GameContext';
import { buildDynastyHallOfFameEntryFromState } from '../store/dynastyReducerHelpers';
import type { ChronicleCard, ChronicleCardId, ChronicleMatchFact, SeasonChronicleFacts } from '../types/chronicle';
import type { DynastyPlayerCareerRecord, DynastySeasonNumber, DynastySeasonSnapshot } from '../types/dynasty';
import type { GameState } from '../types/game';

const SEEDS = Array.from({ length: 24 }, (_, i) => `run-${i}`);
const BANNED =
  /AI|봇|컴퓨터|OVR|undefined|NaN|null|—|–|그야말로|짜릿|드라마|증명했|서사|투혼|단순한|의 순간|에 대한|를 통해|을 통해|준결승|연패|0회|0개|감독 감독|\s{2,}|\.\.|이\/가|을\/를|은\/는|와\/과|으로\/로/;

/* ------------------------------------------------------------------------------------- built archives */

type Row = readonly [apps: number, goals: number, assists: number, rating: number, cleanSheets?: number];

function career(
  id: string,
  name: string,
  position: 'GK' | 'DF' | 'MF' | 'FW',
  rows: Partial<Record<DynastySeasonNumber, Row>>,
  over: Partial<DynastyPlayerCareerRecord> = {},
): DynastyPlayerCareerRecord {
  const seasons = (Object.keys(rows).map(Number) as DynastySeasonNumber[]).sort();
  const breakdown = seasons.map((season) => {
    const [apps, goals, assists, rating, cleanSheets = 0] = rows[season]!;
    return { season, apps, starts: apps, goals, assists, cleanSheets, ratingSum: rating * apps, ratedApps: apps, avgRating: rating, motm: 0, ovrStart: 70, ovrEnd: 74 };
  });
  const sum = (key: 'apps' | 'goals' | 'assists' | 'cleanSheets' | 'ratingSum') => breakdown.reduce((n, b) => n + b[key], 0);
  return {
    playerId: id, name, position, primaryPosition: 'CM', positions: [], mainPositions: [], nationality: '대한민국', nationalityCode: 'kr',
    isHomegrownYouth: false, ageAtStart: 24, ageAtEnd: 26, seasonsPresent: seasons, joinedSeason: seasons[0], leftBeforeEnd: !seasons.includes(3),
    statusAtEnd: seasons.includes(3) ? 'active' : 'sold', initialOvr: 70, peakOvr: 78, finalOvr: 78, ovrGrowth: 8,
    bySeason: Object.fromEntries(breakdown.map((b) => [b.season, b])),
    apps: sum('apps'), starts: sum('apps'), goals: sum('goals'), assists: sum('assists'), cleanSheets: sum('cleanSheets'), ratingSum: sum('ratingSum'),
    ratedApps: sum('apps'), avgRating: sum('ratingSum') / sum('apps'), motm: 0, seasonBreakdown: breakdown,
    ...over,
  };
}

const page = (s: DynastySeasonNumber, chronicleFacts: SeasonChronicleFacts | undefined, over: Partial<DynastySeasonSnapshot> = {}): DynastySeasonSnapshot =>
  ({
    seasonNumber: s, leagueId: 'epl', leagueKoreanName: '프리미어리그', finalLeagueRank: 9, leaguePoints: 55, leagueTotalRounds: 38, leagueRecord: '15승 10무 13패',
    cupName: 'FA 컵', cupResultLabel: '16강', cupWon: false, uclResultLabel: '미진출', uclWon: false, isLeagueChampion: false, isTreble: false,
    trophies: [], teamAvgOvr: 76, chemistry: 60, seasonScore: { totalScore: 60, grade: 'B' }, awakenedCountThisSeason: 0, topScorerSummary: '', completedAt: '2026-01-01',
    allCompRecord: { played: 41, won: 17, drawn: 10, lost: 14, goalsFor: 50, goalsAgainst: 48 },
    ...(chronicleFacts ? { chronicleFacts } : {}),
    ...over,
  }) as unknown as DynastySeasonSnapshot;

const archive = (pages: DynastySeasonSnapshot[], people: DynastyPlayerCareerRecord[] = [], over: Partial<ChronicleInput> = {}): ChronicleInput => ({
  id: 'run-0', clubName: '한강 FC', managerName: '홍길동', clubTier: 'mid', seasonSnapshots: pages,
  ledger: Object.fromEntries(people.map((p) => [p.playerId, p])), ...over,
});
const three = (facts: Partial<Record<DynastySeasonNumber, SeasonChronicleFacts>>, over: Partial<DynastySeasonSnapshot> = {}) =>
  ([1, 2, 3] as const).map((s) => page(s, facts[s] ?? {}, over));

const cardOf = (input: ChronicleInput, id: ChronicleCardId): ChronicleCard | undefined => buildChronicleCards(input).find((c) => c.id === id);
const wordings = (input: ChronicleInput, id: ChronicleCardId): ChronicleCard[] =>
  SEEDS.flatMap((seed) => {
    const card = cardOf({ ...input, id: seed }, id);
    return card ? [card] : [];
  });
const numbersIn = (text: string): string[] => text.match(/\d+(?:\.\d+)?/g) ?? [];
const textOf = (c: ChronicleCard): string => [c.label, c.headline, c.body, ...c.chips.flatMap((x) => [x.label, x.value])].join(' ');

/** Every wording is told, reads well, and prints no number that is not on the list */
function expectCard(input: ChronicleInput, id: ChronicleCardId, allowed: ReadonlyArray<number | string>, must: readonly string[], minWordings = 4) {
  const cards = wordings(input, id);
  expect(cards.length, `${id} 카드가 없다`).toBe(SEEDS.length);
  const known = new Set([...allowed.flatMap((n) => String(n).split('-')), '3']);
  for (const card of cards) {
    const text = textOf(card);
    expect(text).not.toMatch(BANNED);
    expect(card.body.split(/(?<=[.다]\.?) /).length).toBeLessThanOrEqual(5);
    expect(card.chips.length).toBeGreaterThanOrEqual(2);
    expect(card.chips.length).toBeLessThanOrEqual(4);
    for (const n of numbersIn(text)) expect(known.has(n), `${id}: 근거 없는 수 ${n} / ${text}`).toBe(true);
    for (const m of must) expect(text).toContain(m);
  }
  expect(new Set(cards.map((c) => c.body)).size, `${id} 문구 종류`).toBeGreaterThanOrEqual(minWordings);
  return cards[0];
}

const leagueWin: ChronicleMatchFact = { c: 'league', r: 21, opp: '첼시', oppId: 'epl-che', gf: 3, ga: 2, home: true, hero: '김민수', late: 89, trailed: 2 };
const heavyLoss: ChronicleMatchFact = { c: 'league', r: 8, opp: '아스널', oppId: 'epl-ars', gf: 0, ga: 6, home: false, next: { opp: '풀럼', gf: 2, ga: 1 } };
const other = career('o', '박상우', 'MF', { 1: [38, 2, 3, 6.6], 2: [38, 2, 3, 6.6], 3: [38, 2, 3, 6.6] });
const filler = [other, career('o2', '최준', 'FW', { 1: [30, 4, 1, 6.5], 2: [30, 4, 1, 6.5] }), career('o3', '윤재호', 'DF', { 1: [30, 1, 1, 6.7, 9] })];

describe('v13.1.0 기행록: 카드 12종은 남은 기록으로만 쓴다', () => {
  it('알짜 영입: 이적료와 그 뒤의 기록', () => {
    const man = career('b', '이강산', 'FW', { 2: [40, 18, 6, 7.1], 3: [44, 21, 9, 7.3] });
    const input = archive(three({ 2: { signings: [{ id: 'b', name: '이강산', kind: 'buy', feeM: 12, from: '브렌트포드', ovr: 74, r: 0 }] } }), [man, ...filler]);
    const card = expectCard(input, 'bargain', [2, 12, 84, 39, 15, '7.20', '7.2', '0.3'], ['이강산', '€12M', '84경기', '39골']);
    expect(card.person).toMatchObject({ id: 'b', name: '이강산' });
    // the fee has to be on paper, and a dear man is no bargain
    expect(cardOf(archive(three({ 2: { signings: [{ id: 'b', name: '이강산', kind: 'buy', ovr: 74, r: 0 }] } }), [man, ...filler]), 'bargain')).toBeUndefined();
    expect(cardOf(archive(three({ 2: { signings: [{ id: 'b', name: '이강산', kind: 'buy', feeM: 90, ovr: 74, r: 0 }] } }), [man, ...filler]), 'bargain')).toBeUndefined();
    const free = expectCard(archive(three({ 2: { signings: [{ id: 'b', name: '이강산', kind: 'free', ovr: 74, r: 0 }] } }), [man, ...filler]), 'bargain', [2, 84, 39, 15, '7.20', '7.2'], ['이강산', '39골']);
    expect(textOf(free)).not.toContain('€');
  });

  it('아쉬운 영입: 큰돈과 적은 기록이 함께 있을 때만', () => {
    const man = career('f', '오스만', 'FW', { 2: [9, 1, 0, 6.2] }, { leftBeforeEnd: true, statusAtEnd: 'sold', seasonsPresent: [2] });
    const stayed = career('f', '오스만', 'FW', { 2: [10, 1, 0, 6.2], 3: [8, 0, 1, 6.2] });
    const signings = [{ id: 'f', name: '오스만', kind: 'buy' as const, feeM: 80, from: '릴', ovr: 82, r: 0 }];
    const facts = { 1: { money: { spentM: 0, soldM: 0 } }, 2: { signings, money: { spentM: 80, soldM: 0 } }, 3: { money: { spentM: 0, soldM: 0 } } };
    const card = expectCard(archive(three(facts), [stayed, ...filler]), 'flop', [2, 80, 18, 82, 1, '6.2', '6.20'], ['오스만', '€80M', '18경기']);
    expect(textOf(card)).not.toMatch(/먹튀|실패|망했|최악/);
    // sold after nine matches: his full season is not known, so he is not blamed
    expect(cardOf(archive(three(facts), [man, ...filler]), 'flop')).toBeUndefined();
    const fine = career('f', '오스만', 'FW', { 2: [40, 14, 5, 7.0], 3: [40, 14, 5, 7.0] });
    expect(cardOf(archive(three(facts), [fine, ...filler]), 'flop')).toBeUndefined();
  });

  it('늦은 시간의 해결사: 85분 이후의 골', () => {
    const top = { c: 'league' as const, r: 31, m: 90, opp: '리버풀', gf: 2, ga: 1 };
    const input = archive(three({ 1: { late: [{ id: 'l', name: '한지훈', won: 1, saved: 0, top: { ...top, r: 5, m: 87, opp: '풀럼' } }] }, 2: { late: [{ id: 'l', name: '한지훈', won: 2, saved: 1, top }] }, 3: { late: [] } }), filler);
    expectCard(input, 'late_hero', [85, 1, 2, 4, 31, 90, '2-1'], ['한지훈', '결승골 3개', '동점골 1개', '리버풀']);
    expect(cardOf(archive(three({ 1: { late: [{ id: 'l', name: '한지훈', won: 1, saved: 0 }] } })), 'late_hero')).toBeUndefined();
  });

  it('큰 경기의 골잡이: 강팀, 토너먼트, 결승', () => {
    const man = career('g', '정우람', 'FW', { 1: [40, 9, 2, 7.0], 2: [40, 8, 2, 7.0], 3: [40, 7, 2, 7.0] });
    const big = (goals: number, ko: number, fin?: number) => ({ big: [{ id: 'g', name: '정우람', goals, ko, ...(fin ? { fin } : {}), vs: ['아스널', 2] as [string, number] }] });
    const input = archive(three({ 1: big(5, 2), 2: big(4, 2, 1), 3: big(3, 1) }), [man, ...filler]);
    expectCard(input, 'big_game', [1, 2, 4, 5, 12, 24, 50], ['정우람', '12골'], 3);
    // a fifth of his goals is no big-match man
    const many = career('g', '정우람', 'FW', { 1: [40, 30, 2, 7.0], 2: [40, 30, 2, 7.0], 3: [40, 30, 2, 7.0] });
    expect(cardOf(archive(three({ 1: big(5, 2), 2: big(4, 2), 3: big(3, 1) }), [many, ...filler]), 'big_game')).toBeUndefined();
  });

  const rivalFact = {
    id: 'epl-liv', name: '리버풀', manager: '아르네 슬롯 감독', stage: 3 as const, p: 8, w: 2, d: 1, l: 5, gf: 9, ga: 16, ko: { w: 0, l: 1 },
    moments: [{ s: 2 as const, c: 'cup' as const, r: 3, k: 'ko_loss' as const, gf: 1, ga: 2 }], now: [0, 1, 1] as [number, number, number],
  };
  it('숙적: 전적과 장면, 단계에 맞는 말', () => {
    const input = archive(three({ 3: { rivals: [rivalFact] } }));
    const card = expectCard(input, 'rival', [8, 2, 1, 5, 9, 16, 0, 4, '1-2'], ['리버풀', '2승 1무 5패', '9 · 16', '아르네 슬롯']);
    expect(card.label).toBe('숙적');
    expect(card.rival?.name).toBe('리버풀');
    const words = [1, 2].map((stage) => wordings(archive(three({ 3: { rivals: [{ ...rivalFact, stage: stage as 1 | 2 }] } })), 'rival'));
    expect(words[0][0].label).toBe('신경전');
    expect(words[1][0].label).toBe('라이벌');
    for (const c of words.flat()) expect(textOf(c)).not.toContain('숙적');
    for (const c of words[0]) expect(textOf(c)).not.toContain('라이벌');
  });

  it('옛 제자: 그가 넣은 골, 또는 끝내 막은 골문', () => {
    const base = { id: 'x', name: '강태오', club: '첼시', via: 'sell' as const, feeM: 40, left: 1, mid: true as const, apps: 60, goals: 22, vsP: 4, vsG: 2, vsA: 0 };
    const hit = { c: 'league' as const, r: 27, gf: 1, ga: 3, g: 2 };
    const scored = expectCard(archive(three({ 2: { exes: [{ ...base, hit }] } })), 'ex_player', [1, 2, 4, 27, 40, 60, 22, '1-3'], ['강태오', '27라운드']);
    expect(scored).toMatchObject({ label: '적으로 만난 옛 제자', person: { name: '강태오', away: true } });
    const wall = expectCard(archive(three({ 3: { exes: [{ ...base, vsG: 0 }] } })), 'ex_player', [1, 2, 4, 40, 60, 22, 0], ['강태오']);
    expect(wall.label).toBe('막아 낸 옛 제자');
    expect(cardOf(archive(three({ 3: { exes: [{ ...base, vsP: 1, vsG: 0 }] } })), 'ex_player')).toBeUndefined();
    // the last season does not mention him: nobody can say he never scored
    expect(cardOf(archive(three({ 2: { exes: [{ ...base, vsG: 0 }] } })), 'ex_player')).toBeUndefined();
  });

  it('유스 출신, 끝까지 남은 선수, 무관의 이름', () => {
    const youth = career('y', '서지안', 'MF', { 2: [20, 3, 4, 6.9], 3: [35, 7, 6, 7.1] }, { isHomegrownYouth: true, initialOvr: 68, finalOvr: 77, ovrGrowth: 9 });
    expectCard(archive(three({}), [youth, ...filler.slice(1)]), 'homegrown', [2, 20, 35, 55, 10, 68, 77, 7, 4, 6, '7.0', '7.03', '7.02', 9], ['서지안', '55경기', '10골']);
    const iron = career('i', '문도윤', 'DF', { 1: [41, 1, 0, 6.8, 12], 2: [41, 2, 1, 6.9, 13], 3: [41, 0, 2, 6.9, 11] });
    expectCard(archive(three({}), [iron]), 'one_club', [123, 36, 1, '6.87', '6.9'], ['문도윤', '123경기']);
    const star = career('u', '류하람', 'FW', { 1: [40, 20, 9, 7.4], 2: [40, 22, 8, 7.5] });
    expectCard(archive(three({}), [star, ...filler]), 'uncrowned', [1, 2, 80, 42, 17, 9, '7.45', '7.4', '7.5'], ['류하람', '80경기', '42골']);
    // a lost final is his only if he was still in the squad in May
    const final = (squad?: string[]) => [page(1, {}), page(2, {}, { cupResultLabel: '준우승', ...(squad ? { startersSnapshot: squad.map((id) => ({ id })) as never } : {}) }), page(3, {})];
    for (const squad of [undefined, ['a', 'u']]) {
      const card = cardOf(archive(final(squad), [star, ...filler]), 'uncrowned')!;
      expect(card.scene).toMatchObject({ runnerUp: true, near: true });
      expect(textOf(card)).toContain('준우승');
    }
    const sold = wordings(archive(final(['a', 'b']), [star, ...filler]), 'uncrowned');
    expect(sold).toHaveLength(SEEDS.length);
    for (const card of sold) {
      expect(card.scene?.runnerUp).toBeUndefined();
      expect(card.scene?.near).toBeUndefined();
      expect(textOf(card)).not.toContain('준우승');
    }
    // one trophy in a season he was here and the card is gone
    const cup = [page(1, {}), page(2, {}, { cupWon: true }), page(3, {})];
    expect(cardOf(archive(cup, [star, ...filler]), 'uncrowned')).toBeUndefined();
  });

  it('최고의 경기와 가장 아픈 경기, 작은 구단의 순위', () => {
    const best = expectCard(archive(three({ 1: { best: leagueWin } })), 'classic', [1, 21, 2, 89, '3-2'], ['첼시', '3-2']);
    expect(best.headline).toContain('첼시');
    expectCard(archive(three({ 2: { worst: heavyLoss } })), 'nightmare', [2, 8, 6, '0-6', '2-1', 0], ['아스널', '0-6'], 3);
    const small = three({ 2: { boardTarget: 17, money: { spentM: 30, soldM: 55 } } }, { finalLeagueRank: 17 });
    small[1] = page(2, { boardTarget: 17, money: { spentM: 30, soldM: 55 } }, { finalLeagueRank: 6, leaguePoints: 63 });
    expectCard(archive(small, [], { clubTier: 'small' }), 'small_miracle', [2, 17, 6, 11, 63, 30, 55, 25], ['17위', '6위']);
    for (const clubTier of ['mid', 'big', undefined] as const) expect(cardOf(archive(small, [], { clubTier }), 'small_miracle')).toBeUndefined();
  });

  it('승부차기로 떨어진 경기를 이긴 경기로 쓰지 않는다', () => {
    const lostOnPens: ChronicleMatchFact = { c: 'ucl', r: 12, stage: 'UCL 8강 2차전', opp: '인테르 밀란', oppId: 'ser-int', gf: 2, ga: 1, home: true, pf: 3, pa: 4 };
    for (const c of wordings(archive(three({ 1: { worst: { ...lostOnPens, gf: 0, ga: 5 } } })), 'nightmare')) expect(textOf(c)).toContain('0-5');
    for (const seed of SEEDS) {
      const text = buildChronicleCards({ ...archive(three({ 1: { best: { ...lostOnPens, pf: 4, pa: 3, late: 90 } } })), id: seed }).map(textOf).join(' ');
      expect(text).toContain('4-3');
      expect(text).not.toMatch(BANNED);
    }
  });
});

describe('v13.1.0 기행록: 기록이 모르는 것은 말하지 않는다', () => {
  const all = (input: ChronicleInput, id: ChronicleCardId) => wordings(input, id).map(textOf);
  const rival = { id: 'epl-liv', name: '리버풀', manager: '아르네 슬롯 감독', stage: 3 as const, p: 5, w: 0, d: 2, l: 3, gf: 4, ga: 9, moments: [], now: [0, 1, 1] as [number, number, number] };
  const ex = { id: 'x', name: '강태오', club: '첼시', via: 'sell' as const, feeM: 40, left: 1, mid: true as const, apps: 60, goals: 22, vsP: 4, vsG: 2, vsA: 0 };

  it('시즌 1이 남지 않은 저장에서는 「끝내」도 「3시즌」도 없다', () => {
    const facts = { rivals: [rival] };
    for (const text of all(archive([page(1, undefined), page(2, {}), page(3, facts)]), 'rival')) {
      expect(text).toContain('시즌 2부터');
      expect(text).not.toMatch(/끝내|한 번도|3시즌/);
    }
    for (const text of all(archive(three({ 3: facts })), 'rival')) expect(text).toMatch(/이기지 못했|이겨 보지 못|승리는 끝내|2무 3패/);
    const chapters = SEEDS.flatMap((id) => buildDynastyEpilogueChapters(epilogueInput({ ...archive([page(1, undefined), page(2, {}), page(3, facts)]), id })));
    const told = chapters.filter((c) => c.kicker.endsWith('숙적'));
    expect(told.length).toBeGreaterThan(0);
    for (const c of told) expect(`${c.kicker} ${c.caption}`).not.toMatch(/3시즌/);
  });

  it('승부차기로만 갈린 상대에게 이겼다거나 졌다고 단정하지 않는다', () => {
    const lost = { ...rival, p: 4, w: 2, d: 2, l: 0, ko: { w: 0, l: 1 }, moments: [{ s: 2 as const, k: 'ko_loss' as const, c: 'cup' as const, r: 3, gf: 1, ga: 1, pf: 3, pa: 4 }] };
    for (const text of all(archive(three({ 3: { rivals: [lost] } })), 'rival')) {
      expect(text).not.toMatch(/한 번도 지지 않|끝내 이겨 보지 못했다|진 날은 없/);
      expect(text).toContain('승부차기');
    }
    const won = { ...rival, p: 4, w: 0, d: 2, l: 2, ko: { w: 1, l: 0 }, moments: [{ s: 2 as const, k: 'ko_win' as const, c: 'cup' as const, r: 3, gf: 1, ga: 1, pf: 4, pa: 3 }] };
    for (const text of all(archive(three({ 3: { rivals: [won] } })), 'rival')) expect(text).not.toMatch(/한 번도 이기지|끝내 이겨 보지 못한|이긴 날은 없/);
  });

  it('만난 횟수가 다 남지 않은 옛 제자는 횟수도 무득점도 말하지 않는다', () => {
    const hit = { c: 'league' as const, r: 27, gf: 1, ga: 3, g: 1 };
    const texts = all(archive(three({ 3: { exes: [{ ...ex, open: true, hit }] } })), 'ex_player');
    expect(texts.length).toBe(SEEDS.length);
    for (const text of texts) expect(text).not.toMatch(/4번 만나|4경기|골은 없|무득점/);
    expect(cardOf(archive(three({ 3: { exes: [{ ...ex, open: true, vsG: 0 }] } })), 'ex_player')).toBeUndefined();
    // three assists are no closed door
    for (const c of wordings(archive(three({ 3: { exes: [{ ...ex, vsG: 0, vsA: 3 }] } })), 'ex_player')) expect(c.label).not.toBe('막아 낸 옛 제자');
  });

  it('시즌 2에 온 선수의 기록에 「3시즌 동안」을 붙이지 않는다', () => {
    const man = career('b', '이강산', 'FW', { 2: [40, 18, 6, 7.1], 3: [44, 21, 9, 7.3] });
    const late = { late: [{ id: 'b', name: '이강산', won: 1, saved: 0, top: { c: 'league' as const, r: 9, m: 88, opp: '첼시', gf: 2, ga: 1 } }] };
    const input = archive(three({ 1: { late: [] }, 2: late, 3: late }), [man, ...filler]);
    const texts = [...all(input, 'late_hero'), ...all(input, 'uncrowned')].filter((x) => x.includes('이강산'));
    expect(texts.length).toBeGreaterThan(0);
    for (const text of texts) expect(text).not.toContain('3시즌 동안');
  });

  it('연장에 터진 골은 연장으로 적고, 그림에도 같은 사실을 넘긴다', () => {
    const extra: ChronicleMatchFact = { c: 'cup', r: 2, stage: 'FA 컵 8강', opp: '첼시', oppId: 'epl-che', gf: 2, ga: 1, home: false, hero: '김민수', late: 112 };
    for (const c of wordings(archive(three({ 2: { best: extra } })), 'classic')) {
      expect(textOf(c)).toContain('연장 후반 7분');
      expect(textOf(c)).not.toContain('112');
      expect(c.scene).toEqual({ away: true, minute: 112, score: '2 - 1' });
    }
    expect(cardOf(archive(three({ 2: { worst: heavyLoss } })), 'nightmare')?.scene).toEqual({ away: true, score: '0 - 6', rout: true });
    expect(cardOf(archive(three({ 3: { rivals: [rival] } })), 'rival')?.rival?.manager).toBe('아르네 슬롯');
    const flop = career('f', '오스만', 'FW', { 2: [30, 1, 0, 6.1], 3: [30, 0, 1, 6.1] });
    const signings = [{ id: 'f', name: '오스만', kind: 'buy' as const, feeM: 80, from: '릴', ovr: 82, r: 0 }];
    expect(cardOf(archive(three({ 2: { signings } }), [flop, ...filler]), 'flop')?.scene).toEqual({ worn: true });
    const small = three({ 2: { boardTarget: 17 } }, { finalLeagueRank: 17 });
    small[1] = page(2, { boardTarget: 17 }, { finalLeagueRank: 6, cupWon: true });
    expect(cardOf(archive(small, [], { clubTier: 'small' }), 'small_miracle')?.scene).toEqual({ won: true, beaten: true });
    // a cup in a season the league target was hardly met: no picture of a target left far behind
    small[1] = page(2, { boardTarget: 14 }, { finalLeagueRank: 13, cupWon: true });
    expect(cardOf(archive(small, [], { clubTier: 'small' }), 'small_miracle')?.scene).toEqual({ won: true });
    // a man who hardly ever got on
    const idle = career('g', '벤치맨', 'FW', { 2: [6, 0, 0, 6.3], 3: [5, 0, 0, 6.3] });
    expect(cardOf(archive(three({ 2: { signings: [{ ...signings[0], id: 'g', name: '벤치맨' }] } }), [idle, ...filler]), 'flop')?.scene).toEqual({ bench: true });
  });

  it('결승은 중립 구장에서 그리고, 우승이 없는 팀의 사진에는 트로피가 없다', () => {
    const final: ChronicleMatchFact = { c: 'cup', r: 4, stage: 'FA 컵 결승', opp: '첼시', oppId: 'epl-che', gf: 3, ga: 2, home: false, hero: '김민수', final: true };
    const input = archive(three({ 1: { best: final }, 2: { worst: { ...final, gf: 0, ga: 2, home: true, hero: undefined } } }));
    expect(cardOf(input, 'classic')?.scene).toEqual({ neutral: true, score: '3 - 2' });
    expect(cardOf(input, 'nightmare')?.scene).toEqual({ neutral: true, score: '0 - 2' });
    const top = { c: 'cup' as const, r: 4, stage: 'FA 컵 결승', m: 88, opp: '첼시', gf: 1, ga: 0, away: true as const };
    expect(cardOf(archive(three({ 1: { late: [{ id: 'l', name: '한지훈', won: 2, saved: 0, top }] } })), 'late_hero')?.scene).toEqual({ neutral: true, minute: 88, score: '1 - 0' });

    const iron = career('i', '문도윤', 'DF', { 1: [41, 1, 0, 6.8, 12], 2: [41, 2, 1, 6.9, 13], 3: [41, 0, 2, 6.9, 11] });
    expect(cardOf(archive(three({}), [iron]), 'one_club')?.scene).toEqual({ everpresent: true, changed: true });
    expect(cardOf(archive([page(1, {}), page(2, {}, { cupWon: true }), page(3, {})], [iron]), 'one_club')?.scene).toEqual({ won: true, everpresent: true, changed: true });
  });

  it('숙적: 두 번째 추억은 다른 이야기이고, 같은 일은 한 문장으로 묶는다', () => {
    const base = { ...rival, p: 9, w: 1, d: 1, l: 7 };
    const loss = (s: 1 | 2 | 3, r: number, ga: number) => ({ s, c: 'league' as const, r, k: 'heavy_loss' as const, gf: 0, ga });
    const out = { s: 2 as const, c: 'cup' as const, r: 1, k: 'ko_loss' as const, gf: 0, ga: 1 };
    const told = wordings(archive(three({ 3: { rivals: [{ ...base, ko: { w: 0, l: 1 }, moments: [out, loss(2, 30, 6), loss(3, 5, 5)] }] } })), 'rival');
    expect(told.some((c) => c.body.includes('0-6'))).toBe(true);
    for (const c of told) {
      expect(c.body.match(/크게 졌다/g)?.length ?? 0).toBeLessThanOrEqual(1);
      expect(c.body.match(/거기서 멈췄다/g)?.length ?? 0).toBeLessThanOrEqual(1);
      if (c.body.includes('0-6')) expect(c.body).toContain('0-5');
    }
    // three exits in three years are counted once, not told three times
    const thrice = wordings(archive(three({ 3: { rivals: [{ ...base, ko: { w: 0, l: 3 }, moments: ([1, 2, 3] as const).map((s) => ({ ...out, s })) }] } })), 'rival');
    for (const c of thrice) expect(c.body.match(/막혔다|멈췄다/g)).toHaveLength(1);
    expect(thrice[0].body).toContain('세 번');
  });

  it('숙적: 한 번뿐인 승리는 마지막 승리가 아니고, 결승 패배는 탈락이 아니다', () => {
    const seasons = (now: Array<[number, number, number]>, over: object = {}) => {
      let p = 0, w = 0, d = 0, l = 0;
      return Object.fromEntries(now.map(([a, b, c], i) => {
        p += a + b + c; w += a; d += b; l += c;
        return [i + 1, { rivals: [{ ...rival, p, w, d, l, now: [a, b, c] as [number, number, number], ...over }] }];
      }));
    };
    const once = all(archive(three(seasons([[1, 0, 1], [0, 1, 1], [0, 0, 2]]))), 'rival');
    expect(once.some((x) => x.includes('유일한 승리는 시즌 1에 나왔다'))).toBe(true);
    for (const x of once) expect(x).not.toContain('마지막으로 이긴');
    const twice = all(archive(three(seasons([[1, 0, 2], [1, 0, 2], [0, 0, 2]]))), 'rival');
    expect(twice.some((x) => x.includes('마지막으로 이긴 건 시즌 2의 일이다'))).toBe(true);

    const final = { s: 1 as const, c: 'cup' as const, r: 4, k: 'final_loss' as const, gf: 1, ga: 1, pf: 4, pa: 5 };
    const chips = (ko: object, moments: object[]) => cardOf(archive(three({ 3: { rivals: [{ ...rival, w: 1, ko, moments }] as never } })), 'rival')!.chips.find((x) => x.label === '토너먼트')?.value;
    expect(chips({ w: 0, l: 1 }, [final])).toBe('준우승 1번');
    expect(chips({ w: 1, l: 2 }, [final])).toBe('통과 1번 · 준우승 1번 · 탈락 1번');
    expect(chips({ w: 1, l: 0 }, [{ ...final, k: 'final_win', pf: 5, pa: 4 }])).toBe('우승 1번');
  });

  it('숙적: 승패가 비슷해도 골에서 크게 밀렸으면 팽팽했다고 하지 않는다', () => {
    const bodies = (gf: number, ga: number) =>
      wordings(archive(three({ 3: { rivals: [{ id: 'epl-liv', name: '리버풀', stage: 3, p: 6, w: 2, d: 1, l: 3, gf, ga, moments: [] }] } })), 'rival').map((c) => c.body);
    const lost = bodies(9, 19);
    expect(lost.join(' ')).not.toContain('어느 쪽도 크게 앞서지 못했다');
    expect(lost.some((text) => text.includes('리버풀전 6경기는 2승 1무 3패, 9골을 넣고 19골을 내줬다.'))).toBe(true);
    expect(bodies(9, 11).some((text) => text.includes('어느 쪽도 크게 앞서지 못했다'))).toBe(true);
  });

  it('숙적이 없어도 다른 카드와 에필로그는 남는다', () => {
    const calm = { ...rival, stage: 0 as const };
    const input = archive(three({ 1: { best: leagueWin }, 2: { worst: heavyLoss }, 3: { rivals: [calm] } }), filler);
    expect(cardOf(input, 'rival')).toBeUndefined();
    expect(buildChronicleCards(input).length).toBeGreaterThanOrEqual(2);
    for (const id of SEEDS) {
      const chapters = buildDynastyEpilogueChapters(epilogueInput({ ...input, id }));
      expect(chapters.length).toBeGreaterThanOrEqual(4);
      expect(chapters.some((c) => c.kicker.endsWith('숙적'))).toBe(false);
    }
    // a calm neighbour at the top of the list does not hide the club behind it
    const behind = archive(three({ 3: { rivals: [calm, { ...rival, id: 'epl-ars', name: '아스널', stage: 2 }] } }));
    expect(cardOf(behind, 'rival')?.headline).toBe('아스널');
  });

  it('장면의 순번은 기록에 남지 않고, 순번이 섞인 옛 기록도 똑같이 읽는다', () => {
    const moment = { s: 2 as const, c: 'cup' as const, r: 3, k: 'ko_loss' as const, gf: 1, ga: 2 };
    const read = (m: object) => buildChronicleCards(archive(three({ 3: { rivals: [{ ...rival, moments: [m] as never }] } })));
    expect(read(moment)[0].body).toContain('1-2');
    expect(read({ ...moment, i: 4 })).toEqual(read(moment));
  });

  it('알짜 영입은 평점도 받쳐 주어야 하고, 골이 적은 수비수를 골잡이라 부르지 않는다', () => {
    const signed = (rating: number) => archive(three({ 2: { signings: [{ id: 'b', name: '이강산', kind: 'free', ovr: 70, r: 0 }] } }), [career('b', '이강산', 'MF', { 2: [40, 6, 8, rating], 3: [44, 6, 9, rating] }), ...filler]);
    expect(cardOf(signed(6.4), 'bargain')).toBeUndefined();
    expect(cardOf(signed(6.9), 'bargain')).toBeDefined();

    const big = (goals: number, ko: number) => ({ big: [{ id: 'g', name: '정우람', goals, ko }] });
    const scorer = (position: 'DF' | 'FW') => archive(three({ 1: big(2, 1), 2: big(2, 1) }), [career('g', '정우람', position, { 1: [40, 4, 2, 7.0], 2: [40, 3, 2, 7.0], 3: [40, 3, 2, 7.0] }), ...filler]);
    for (const c of wordings(scorer('DF'), 'big_game')) {
      expect(c.label).toBe('큰 경기에서 넣은 골');
      expect(textOf(c)).not.toMatch(/골잡이|몰리지 않았다|큰 경기만 모아도/);
    }
    expect(cardOf(scorer('FW'), 'big_game')?.label).toBe('큰 경기의 골잡이');
  });

  it('가장 아픈 경기: 스코어 뒤에 골 차를 다시 적지 않고, 2차전은 2차전이라 부른다', () => {
    const night: ChronicleMatchFact = { c: 'ucl', r: 9, stage: 'UCL 16강 1차전', opp: '인테르 밀란', oppId: 'ser-int', gf: 0, ga: 5, home: true, next: { opp: '인테르 밀란', gf: 1, ga: 2 } };
    for (const c of wordings(archive(three({ 2: { worst: night } })), 'nightmare')) {
      expect(textOf(c)).not.toMatch(/골 차|다음 인테르 밀란전/);
      expect(c.body).toContain('2차전도 1-2로 졌다');
      expect(c.chips).toContainEqual({ label: '2차전', value: '1-2' });
    }
    // nothing follows the last match of a season: how the season ended does
    for (const c of wordings(archive(three({ 2: { worst: { ...heavyLoss, next: undefined } } })), 'nightmare')) {
      expect(c.body).toContain('리그는 9위로 마쳤다');
      expect(c.chips.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('가장 아픈 경기: 한 문장에 시즌을 두 번 적지 않고, 넣은 골은 넣었다고 쓴다', () => {
    const close: ChronicleMatchFact = { c: 'ucl', r: 9, stage: 'UCL 플레이오프 2차전', opp: '클럽 브뤼허', oppId: 'bel-bru', gf: 0, ga: 2, home: true };
    const told = (worst: ChronicleMatchFact) => wordings(archive(three({ 1: { worst } })), 'nightmare').map((c) => c.body);
    const all = [...told(close), ...told({ ...close, gf: 2, ga: 7 }), ...told({ ...close, stage: 'FA 컵 8강', c: 'cup', opp: '아스널', oppId: 'epl-ars', home: false })];
    for (const body of all) for (const sentence of body.split(/(?<=다\.) /)) expect(sentence.match(/시즌 1/g)?.length ?? 0, sentence).toBeLessThanOrEqual(1);
    const joined = all.join(' ');
    expect(joined).toContain('시즌 1에 가장 쓰렸던 패배는 UCL 플레이오프 2차전 클럽 브뤼허와의 안방 경기다.');
    expect(joined).toContain('시즌 1에 가장 쓰렸던 패배는 FA 컵 8강 아스널 원정이다.');
    expect(joined).toContain('팀은 2골을 넣었다.');
    expect(joined).not.toContain('넣은 골은 2골');
    expect(engineSource).not.toMatch(/넣은 골은 \$\{[^}]+\}골/);
  });

  it('85분에 넣은 골 앞에 「85분 이후」를 또 적지 않는다', () => {
    const top = { c: 'league' as const, r: 14, m: 85, opp: '풀럼', gf: 2, ga: 1 };
    const cards = wordings(archive(three({ 3: { late: [{ id: 'l', name: '한지훈', won: 2, saved: 1, top }] } })), 'late_hero');
    expect(cards.length).toBe(SEEDS.length);
    for (const c of cards) expect(c.body.match(/85분/g)).toHaveLength(1);
  });

  it('한 경기를 두 카드가 말하지 않고, 자리가 넉넉하면 한 선수가 두 번 나오지 않는다', () => {
    const hit = { c: 'league' as const, r: 8, gf: 0, ga: 4, g: 2 };
    const night = { ...heavyLoss, r: 8, opp: '첼시', oppId: 'epl-che', ga: 4 };
    const input = archive(three({ 2: { worst: night, exes: [{ ...ex, club: '첼시', hit }] }, 3: { worst: { ...heavyLoss, r: 30 }, exes: [{ ...ex, club: '첼시', vsP: 5 }] } }), filler);
    for (const id of SEEDS) {
      const texts = buildChronicleCards({ ...input, id }).map((c) => c.body);
      expect(texts.filter((x) => x.includes('시즌 2 8라운드')).length).toBeLessThanOrEqual(1);
    }
  });
});

describe('v13.1.0 기행록: 오래된 기록과 남의 기록', () => {
  it('칸이 없는 옛 기록은 증명할 수 있는 것만, 빈 기록은 아무것도 말하지 않는다', () => {
    const star = career('u', '류하람', 'FW', { 1: [40, 20, 9, 7.4], 2: [40, 22, 8, 7.5], 3: [40, 22, 8, 7.5] });
    const old = archive([1, 2, 3].map((s) => page(s as DynastySeasonNumber, undefined)), [star, other]);
    const ids = buildChronicleCards(old).map((c) => c.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.every((id) => ['homegrown', 'one_club', 'uncrowned'].includes(id))).toBe(true);
    for (const seasonSnapshots of [undefined, null, [], old.seasonSnapshots]) {
      expect(buildChronicleCards({ id: 'e', clubName: '한강 FC', managerName: '홍길동', seasonSnapshots })).toEqual([]);
    }
  });

  it('망가진 값이 섞여도 멈추지 않고, 그 값을 쓰지 않는다', () => {
    const broken = { best: { opp: 3 }, worst: null, rivals: [{ id: 'a' }, null], exes: 'x', signings: [{ id: 1 }], late: [null], big: [{ id: 'g', name: 'g' }], boardTarget: '1' };
    const input = archive(three({ 1: broken as never, 2: 'text' as never, 3: [] as never }));
    expect(buildChronicleCards(input)).toEqual([]);
    const night = { ...heavyLoss, next: { opp: 5 }, ht: 'x' };
    const nested = { worst: night, rivals: [{ id: 'epl-liv', name: '리버풀', stage: 3, p: 5, w: 1, d: 1, l: 3, gf: 4, ga: 9, moments: [{ s: 2 }, null, 'x'], ko: 'x', now: 'x' }], exes: [{ id: 'x', name: '강태오', hit: 7 }], late: [{ id: 'l', name: '한지훈', won: 2, saved: 0, top: { m: '88' } }] };
    for (const seed of SEEDS) for (const c of buildChronicleCards({ ...archive(three({ 3: nested as never })), id: seed })) expect(textOf(c)).not.toMatch(BANNED);
    expect(() => buildDynastyEpilogueChapters({ ...epilogueInput(input), seasonSnapshots: input.seasonSnapshots as DynastySeasonSnapshot[] })).not.toThrow();
  });
});

function epilogueInput(input: ChronicleInput) {
  return {
    id: input.id, clubName: input.clubName, managerName: input.managerName, leagueKoreanName: '프리미어리그', leagueId: 'epl' as const, formation: '4-3-3' as const,
    seasonSnapshots: [...(input.seasonSnapshots ?? [])], totalTrophies: 0, leagueTitles: 0, cupTitles: 0, uclTitles: 0, trebleCount: 0,
    hasLeagueThreepeat: false, hasUclThreepeat: false, betrayals: [], ledger: input.ledger, clubTier: input.clubTier,
  } as unknown as Parameters<typeof buildDynastyEpilogueChapters>[0];
}

describe('v13.1.0 에필로그와 시즌 브릿지', () => {
  const man = career('b', '이강산', 'FW', { 2: [40, 18, 6, 7.1], 3: [44, 21, 9, 7.3] });
  const rivals = [{ id: 'epl-liv', name: '리버풀', stage: 3 as const, p: 8, w: 2, d: 1, l: 5, gf: 9, ga: 16, moments: [] }];
  const full = archive(
    three({
      1: { best: leagueWin },
      2: { signings: [{ id: 'b', name: '이강산', kind: 'buy', feeM: 12, from: '브렌트포드', ovr: 74, r: 0 }] },
      3: { rivals, exes: [{ id: 'x', name: '강태오', club: '첼시', via: 'sell', left: 1, mid: true, apps: 60, goals: 22, vsP: 4, vsG: 2, vsA: 0, hit: { c: 'league', r: 27, gf: 1, ga: 3, g: 2 } }] },
    }),
    [man, ...filler],
  );

  it('연장에 난 골 위의 전광판은 90+가 아니라 연장의 시계다', () => {
    const night = (best: Partial<ChronicleMatchFact>, over: Partial<DynastySeasonSnapshot> = {}) =>
      SEEDS.flatMap((id) => buildDynastyEpilogueChapters(epilogueInput({ ...archive([page(1, {}), page(2, { best: { ...leagueWin, trailed: undefined, ...best } }, over), page(3, {})], filler), id })))
        .filter((c) => c.sceneId === 'dynasty_late_miracle');
    const clocks = (chapters: ReturnType<typeof night>) => {
      expect(chapters.length).toBeGreaterThan(0);
      return [...new Set(chapters.map((c) => c.scene.overtime))];
    };
    const cup = { c: 'cup' as const, r: 2, stage: 'FA 컵 16강', home: false };
    expect(clocks(night({ ...cup, late: 112 }))).toEqual([120]);
    expect(clocks(night({ ...cup, late: 106 }))).toEqual([120]);
    expect(clocks(night({ ...cup, late: 105 }))).toEqual([105]);
    expect(clocks(night({ ...cup, late: 91 }))).toEqual([105]);
    expect(clocks(night({ late: 90 }))).toEqual([undefined]);
    // the second cup final won in extra time or on penalties: the first one has the cup night
    for (const cupFinalDecidedBy of ['et', 'penalties'] as const) {
      const won = { cupWon: true, cupResultLabel: '우승', epilogueFacts: { cupFinalOpponentName: '첼시', cupFinalScore: '2-1', cupFinalDecidedBy } };
      expect(clocks(SEEDS.flatMap((id) => buildDynastyEpilogueChapters(epilogueInput({ ...archive([page(1, {}, won), page(2, {}, won), page(3, {})], filler), id }))).filter((c) => c.sceneId === 'dynasty_late_miracle'))).toEqual([120]);
    }

    const film = (over: object) => renderToStaticMarkup(createElement(PixelDynastyEpilogueSvg, { sceneId: 'dynasty_late_miracle', dry: true, ...over }));
    const digits = (html: string) => /<g fill="#f59e0b">(.*?)<\/g>/.exec(html)![1];
    const plus = '<rect x="136" y="17" width="2" height="6"></rect>';
    const [normal, first, second] = [film({}), film({ overtime: 105 }), film({ overtime: 120 })];
    expect(normal).toContain('추가시간 골 직후');
    expect(normal).toContain(plus);
    expect(digits(normal).match(/<rect/g)).toHaveLength(9);
    expect(new Set([normal, first, second].map(digits)).size).toBe(3);
    for (const html of [first, second]) {
      expect(html).not.toContain(plus);
      expect(html).not.toContain('추가시간');
      expect(html).toContain('aria-label="연장까지 간 경기에서');
      // three figures of six by ten in the space between the edge of the board and its bars
      for (const [, x, y, w, h] of digits(html).matchAll(/x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"/g)) {
        expect(+x).toBeGreaterThanOrEqual(115);
        expect(+x + +w).toBeLessThanOrEqual(141);
        expect(+y).toBeGreaterThanOrEqual(15);
        expect(+y + +h).toBeLessThanOrEqual(25);
      }
    }
    // the rest of the night is the same picture
    const rest = (html: string) => html.replace(digits(html), '').replace(/aria-label="[^"]*"/, '').replace(plus, '').replace('<rect x="134" y="19" width="6" height="2"></rect>', '');
    expect(rest(first)).toBe(rest(normal));
    expect(rest(second)).toBe(rest(normal));
  });

  it('새 장면은 기행록과 같은 사람, 같은 수를 말하고 4~5장을 지킨다', () => {
    const seen = new Set<string>();
    for (const id of SEEDS) {
      const input = { ...full, id };
      const stories = findChronicleStories(input);
      const chapters = buildDynastyEpilogueChapters(epilogueInput(input));
      expect(chapters.length).toBeGreaterThanOrEqual(4);
      expect(chapters.length).toBeLessThanOrEqual(5);
      for (const ch of chapters) {
        const text = [ch.kicker, ch.title, ch.caption].join(' ');
        expect(text.replace(/OVR/g, '')).not.toMatch(BANNED);
        if (ch.kicker.endsWith('숙적')) {
          seen.add('rival');
          expect(text).toContain('리버풀');
          expect(ch.chips.map((c) => c.value).join(' ')).toContain(chronicleRecord(stories.rival!.fact));
        }
        if (ch.kicker.endsWith('영입')) {
          seen.add('bargain');
          expect(text).toContain(stories.bargain!.rec.name);
          expect(ch.chips.map((c) => c.value).join(' ')).toContain('€12M');
        }
        if (ch.kicker.endsWith('옛 제자')) {
          seen.add('ex');
          expect(text).toContain('강태오');
          expect(text).toContain('1-3');
        }
        if (ch.kicker.endsWith('최고의 경기')) {
          seen.add('match');
          expect(text).toContain('3-2');
        }
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });

  it('그림은 문장과 같은 사실을 받는다: 상대의 두 색, 원정, 비 없는 밤, 개막 전날 밤', () => {
    const chapters = [full, archive(three({ 3: { rivals } }), filler)].flatMap((input) => SEEDS.flatMap((id) => buildDynastyEpilogueChapters(epilogueInput({ ...input, id }))));
    const rivalry = chapters.filter((c) => c.kicker.endsWith('숙적'));
    expect(rivalry.length).toBeGreaterThan(0);
    for (const c of rivalry) expect(c.scene).toMatchObject({ dry: true, mood: 'somber' });
    for (const c of rivalry) expect(c.scene.rivalSecondary).toMatch(/^#/);
    for (const c of chapters) if (!/우승|결승/.test(c.kicker)) expect(`${c.title} ${c.caption}`).not.toMatch(/빗|비가|비에|우산|젖은/);
    const genesis = chapters.filter((c) => c.id.startsWith('dynasty_genesis'));
    expect(genesis.length).toBeGreaterThan(0);
    for (const c of genesis) {
      expect(`${c.title} ${c.caption}`).toMatch(/밤/);
      expect(`${c.title} ${c.caption}`).not.toMatch(/아침|새벽|햇살/);
    }
  });

  it('상대와 스코어를 적은 장에는 비를 뿌리지 않는다: 진 결승에도 상대의 색을 쓴다', () => {
    const lost = { cupFinalOpponentName: '첼시', cupFinalScore: '0-1' };
    const race = { titleRivalName: '리버풀', titleRivalPoints: 80, rivalH2HScores: ['0-1', '0-1'] };
    const input = archive([page(1, {}, { cupResultLabel: '준우승', epilogueFacts: lost }), page(2, {}, { finalLeagueRank: 2, leaguePoints: 78, epilogueFacts: race }), page(3, {})], filler);
    const chapters = SEEDS.flatMap((id) => buildDynastyEpilogueChapters(epilogueInput({ ...input, id })));
    const final = chapters.filter((c) => c.id.startsWith('dynasty_rainy_final_tears'));
    expect(final.length).toBeGreaterThan(0);
    for (const c of final) {
      expect(c.caption).toContain('0-1');
      expect(c.scene.dry).toBe(true);
      expect(c.scene.rivalColor).toMatch(/^#/);
    }
    for (const c of chapters.filter((x) => x.id.startsWith('dynasty_title_clash') && x.caption.includes('0-1'))) {
      expect(c.scene.dry).toBe(true);
      expect(c.caption).toContain('두 번 다 0-1');
    }
  });

  it('우승이 없는 마지막 장은 순위를 있는 그대로 적는다', () => {
    const closing = (ranks: number[]) =>
      SEEDS.map((id) => buildDynastyEpilogueChapters(epilogueInput({ ...archive(ranks.map((finalLeagueRank, i) => page((i + 1) as DynastySeasonNumber, {}, { finalLeagueRank })), filler), id })).at(-1)!.caption);
    for (const text of closing([7, 7, 7])) expect(text).toContain('3시즌 내내 7위');
    for (const text of closing([3, 6, 14])) expect(text).toContain('마지막 시즌은 14위였지만, 가장 높이 오른 자리는 시즌 1의 3위');
    for (const text of closing([9, 8, 5])) expect(text).toContain('마지막 시즌의 리그 5위');
  });

  it('개인상이 놓인 진열장을 마지막 장에서 비었다고 하지 않는다', () => {
    const closing = SEEDS.map((id) => buildDynastyEpilogueChapters(epilogueInput({ ...archive([page(1, {}), page(2, {}), page(3, {})], filler), id })).at(-1)!.caption);
    expect(closing.join(' ')).not.toContain('진열장은 비었');
    expect(closing.some((text) => text.includes('우승컵은 없었지만 약속한 3년은 다 채웠다'))).toBe(true);
  });

  it('떠난 베테랑의 나이는 그가 뛴 시즌에 붙인다', () => {
    const vet = { id: 'v', name: '권혁준', position: 'DF', ovr: 90, age: 34 };
    const mate = { id: 'o', name: '박상우', position: 'MF', ovr: 75, age: 25 };
    const pages = [page(1, {}, { startersSnapshot: [vet, mate] as never }), page(2, {}, { startersSnapshot: [vet, mate] as never }), page(3, {}, { startersSnapshot: [mate] as never })];
    const row: Row = [30, 0, 0, 6.8, 9];
    const people = [career('v', '권혁준', 'DF', { 1: row, 2: row }, { statusAtEnd: 'retired' }), other];
    const captions = SEEDS.flatMap((id) => buildDynastyEpilogueChapters(epilogueInput({ ...archive(pages, people), id })).map((c) => c.caption)).filter((t) => t.includes('권혁준') && t.includes('34세'));
    expect(captions.length).toBeGreaterThan(0);
    for (const text of captions) expect(text).toContain('시즌 2를 34세로 마친');
  });

  it('트로피함은 들어 올린 컵만 센다', () => {
    const won = { cupWon: true, cupResultLabel: '우승' };
    const pages = [page(1, {}, { ...won, finalLeagueRank: 1, isLeagueChampion: true }), page(2, {}, won), page(3, {})];
    const base = epilogueInput(archive(pages, filler));
    const captions = SEEDS.flatMap((id) => buildDynastyEpilogueChapters({ ...base, id, totalTrophies: 3, leagueTitles: 1, cupTitles: 2 }))
      .filter((c) => c.kicker.endsWith('트로피함'))
      .map((c) => c.caption);
    expect(captions.length).toBeGreaterThan(0);
    for (const text of captions) expect(text).not.toMatch(/챔피언스리그|\b0[회개]/);
    expect(captions.some((text) => text.includes('리그 1개, FA 컵 2개'))).toBe(true);
  });

  it('겨울에 판 선수를 오프시즌 작별로 쓰지 않는다', () => {
    const vet = { id: 'v', name: '권혁준', position: 'DF', ovr: 90, age: 35 };
    const mate = { id: 'o', name: '박상우', position: 'MF', ovr: 75, age: 25 };
    const pages = [page(1, {}, { startersSnapshot: [vet, mate] as never }), page(2, {}, { startersSnapshot: [vet, mate] as never }), page(3, {}, { startersSnapshot: [mate] as never })];
    const told = (rec: DynastyPlayerCareerRecord) =>
      SEEDS.map((id) => JSON.stringify(buildDynastyEpilogueChapters(epilogueInput({ ...archive(pages, [rec, other]), id })))).filter((t) => t.includes('오프시즌')).join(' ');
    const rows = { 1: [30, 0, 0, 6.8, 9] as Row, 2: [30, 0, 0, 6.8, 9] as Row };
    expect(told(career('v', '권혁준', 'DF', { ...rows, 3: [15, 0, 0, 6.8, 4] }, { leftBeforeEnd: true, statusAtEnd: 'sold' }))).toBe('');
    const summer = told(career('v', '권혁준', 'DF', rows, { statusAtEnd: 'sold' }));
    expect(summer).toContain('권혁준');
    expect(summer).not.toContain('은퇴');
    expect(told(career('v', '권혁준', 'DF', rows, { statusAtEnd: 'retired' }))).toContain('은퇴');
  });

  const bridge = (story: SeasonBridgeStory | undefined, managerName: string, over: object = {}) =>
    resolveSeasonBridgeNarrative({
      seasonNumber: 1, clubName: '한강 FC', managerName, leagueKoreanName: '프리미어리그', finalLeagueRank: 4, leagueLosses: 9, cupWon: false, uclWon: false,
      isTreble: false, priorLeagueTitles: 0, priorUclTitles: 0, leaguePoints: 66, leagueRecord: '19승 9무 10패', ...over, story,
    });

  it('시즌 브릿지는 숙적, 떠난 선수, 다음 시즌을 사실대로 잇는다', () => {
    const rival = { name: '리버풀', stage: 3 as const, now: [1, 0, 2] as [number, number, number], again: true };
    const leaver = { name: '강태오', club: '첼시', summer: false, replaced: false, apps: 60, made: '22골 5도움' };
    const cases: SeasonBridgeStory[] = [
      { rival, leaver },
      { rival: { ...rival, tie: { stage: 'FA 컵 8강', through: false, final: false } } },
      { rival: { ...rival, now: [3, 0, 0], tie: { stage: 'FA 컵 결승', through: true, final: true } } },
      { rival: { ...rival, now: [1, 0, 1], tie: { stage: 'FA 컵 결승', through: false, final: true } }, leaver: { ...leaver, summer: true } },
      { rival: { ...rival, stage: 1, now: [0, 1, 1], again: false } },
      { rival: { ...rival, stage: 2, now: [2, 0, 0] } },
      { leaver: { ...leaver, club: undefined, made: undefined, blanks: 21 } },
      { leaver: { ...leaver, replaced: true } },
      { rival: { ...rival, now: [1, 1, 0], again: false, tie: { stage: 'UCL 16강', through: true, final: false, pens: true } } },
    ];
    const moods = [{}, { finalLeagueRank: 1 }, { finalLeagueRank: 14 }, { finalLeagueRank: 1, uclWon: true, cupWon: true, isTreble: true }, { finalLeagueRank: 1, priorLeagueTitles: 1, seasonNumber: 2 }];
    for (const story of cases) {
      for (const seed of SEEDS) {
        for (const over of moods) {
          const plain = bridge(undefined, seed, over);
          const n = bridge(story, seed, over);
          expect(n).toMatchObject({ mood: plain.mood, title: plain.title, kicker: plain.kicker });
          // the season comes first, the story after it; with two stories the scene-setting is shortened
          const known = plain.narration.split(/(?<=\.) /);
          const told = n.narration.split(/(?<=\.) /);
          const from = told.findIndex((x) => !known.includes(x));
          const added = told.slice(from).join(' ');
          expect(from).toBeGreaterThan(0);
          expect(told.slice(from).some((x) => known.includes(x))).toBe(false);
          if (!(story.rival && story.leaver)) expect(from).toBe(known.length);
          expect(told.length).toBeLessThanOrEqual(known.length + 4);
          expect(`${added} ${n.nextChapterHook}`.trim()).not.toMatch(BANNED);
          for (const sentence of added.trim().split('. ').filter((t) => t.endsWith('다') || t.endsWith('다.'))) expect(sentence).toMatch(/니다\.?$/);
          if (story.rival) {
            const [w, d, l] = story.rival.now;
            expect(added).toContain('리버풀');
            expect(added).toContain(chronicleRecord({ w, d, l }));
            expect(added.includes('숙적')).toBe(story.rival.stage === 3);
            expect(added.includes('라이벌')).toBe(story.rival.stage === 2);
          }
          if (story.leaver) {
            expect(added).toContain('강태오');
            expect(added).toContain('60경기');
            expect(added).toContain(story.leaver.summer ? '개막 전' : '시즌 도중');
            // an empty seat only when nobody came for him
            if (story.leaver.replaced) expect(`${added} ${n.nextChapterHook}`).not.toMatch(/강태오의 (?:빈)?자리|대신 누가/);
          }
          // two league meetings are promised only for a club of our own league
          if (story.rival && !story.rival.again) expect(n.nextChapterHook).toBe(plain.nextChapterHook);
          else if (story.rival?.again) expect(n.nextChapterHook).toContain('리버풀');
        }
      }
    }
    expect(new Set(SEEDS.map((s) => bridge(cases[0], s).narration)).size).toBeGreaterThanOrEqual(6);
    expect(new Set(SEEDS.map((s) => bridge(cases[0], s).nextChapterHook)).size).toBeGreaterThanOrEqual(3);
  });

  it('떠난 선수의 이름은 이야기에 한 번, 다음 시즌 줄에 많아야 한 번 나온다', () => {
    const rival = { name: '리버풀', stage: 3 as const, now: [1, 0, 2] as [number, number, number], again: true };
    const leaver = { name: '강태오', club: '첼시', summer: false, replaced: false, apps: 60, made: '22골 5도움' };
    const told = (one: SeasonBridgeStory['leaver'], withRival: boolean) => SEEDS.map((seed) => bridge({ ...(withRival ? { rival } : {}), leaver: one }, seed));
    for (const one of [leaver, { ...leaver, summer: true }, { ...leaver, club: undefined, made: undefined, blanks: 21 }, { ...leaver, made: undefined }])
      for (const withRival of [true, false]) {
        const pages = told(one, withRival);
        expect(new Set(pages.map((n) => n.narration)).size).toBeGreaterThan(2);
        for (const n of pages) {
          expect(n.narration.split('강태오'), n.narration).toHaveLength(2);
          expect(n.nextChapterHook.split('강태오').length).toBeLessThanOrEqual(2);
        }
      }
  });

  it('4위 안에 든 시즌은 목표에 모자라도 이대로는 안 된다고 하지 않는다', () => {
    const pages = (finalLeagueRank: number, boardTargetRank: number) => SEEDS.map((runSeed) => bridge(undefined, '한지민', { runSeed, finalLeagueRank, boardTargetRank }));
    const harsh = /이대로는|기대에 못 미친|다른 팀이 되어|핑계|남길 선수보다|팀을 새로/;
    for (const [rank, target] of [[3, 1], [4, 1], [3, 2], [4, 3]]) {
      const near = pages(rank, target);
      expect(new Set(near.map((n) => n.title)).size).toBe(3);
      for (const n of near) {
        expect(n.mood).toBe('rebuild');
        expect(n.kicker).toBe(`리그 ${rank}위 · 이사회 목표 미달`);
        const text = `${n.title} ${n.narration} ${n.nextChapterHook}`;
        expect(text).not.toMatch(harsh);
        expect(text).not.toMatch(BANNED);
      }
    }
    for (const n of pages(5, 1)) expect(n.title).toMatch(harsh);
  });

  it('두 시즌이 비슷하게 끝나도 브릿지의 제목과 이야기는 되풀이되지 않는다', () => {
    // third, then fourth, and the same story in every other mood
    const pairs = [
      [{ finalLeagueRank: 3, leagueLosses: 8 }, { finalLeagueRank: 4, leagueLosses: 9 }],
      [{ finalLeagueRank: 2 }, { finalLeagueRank: 2 }],
      [{ finalLeagueRank: 12 }, { finalLeagueRank: 14 }],
      [{ cupWon: true }, { cupWon: true }],
      [{ uclWon: true }, { uclWon: true }],
    ];
    for (const runSeed of SEEDS)
      for (const [one, two] of pairs) {
        const first = bridge(undefined, '한지민', { ...one, runSeed });
        const second = bridge(undefined, '한지민', { ...two, runSeed, seasonNumber: 2 });
        expect(second.mood).toBe(first.mood);
        expect(second.title).not.toBe(first.title);
        const shape = (text: string) => text.replace(/\d+/g, 'N');
        expect(shape(second.nextChapterHook)).not.toBe(shape(first.nextChapterHook));
        expect(shape(second.narration)).not.toBe(shape(first.narration));
      }
    // careers with the same club and manager name still begin on different pages
    expect(new Set(SEEDS.map((runSeed) => bridge(undefined, '한지민', { runSeed }).title)).size).toBe(3);
    expect(modalSource).toContain('runSeed: state.dynasty?.dynastyRunId');
  });

  it('버튼 id와 다섯 분위기, 화면 규칙은 그대로다', () => {
    expect(modalSource).toContain('bridge-start-offseason-btn');
    for (const mood of ['threepeat_tunnel', 'treble_ucl', 'league_double', 'near_miss', 'rebuild']) expect(modalSource).toContain(`'${mood}'`);
    expect(summarySource).toContain('isStoryMode ? undefined : collectSeasonBridgeStory(');
    expect(sectionSource).toContain('scene={card.scene}');
    expect(sectionSource).toContain('IntersectionObserver');
    // the bleed is the page padding, never the window: the archive opens in a modal
    expect(sectionSource).toContain('max-sm:-mx-4');
    expect(sectionSource).not.toMatch(/50vw|100vw/);
    expect(sectionSource).not.toMatch(/backdrop-blur|zoom:|shadow-\[0_0_|transition-all|Math\.random/);
    expect(engineSource).not.toMatch(/Math\.random|Date\.now/);
    expect(hallSource).toMatch(/기행록/);
  });
});

describe('v13.1.0 기행록: 세 시즌을 실제로 치른다', () => {
  const run = (s: GameState, ...actions: unknown[]) => actions.reduce<GameState>((acc, a) => gameReducer(acc, a as Parameters<typeof gameReducer>[1]), s);
  const squadOf = (s: GameState) => [...s.starters, ...s.bench].flatMap((p) => (p ? [p] : []));
  const bridges: Array<SeasonBridgeStory | undefined> = [];
  let sold: { id: string; name: string } | undefined;
  let end: GameState;
  let entry: NonNullable<ReturnType<typeof buildDynastyHallOfFameEntryFromState>>;
  let input: ChronicleInput;

  beforeAll(() => {
    let a = 20261223;
    vi.spyOn(Math, 'random').mockImplementation(() => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    });
    let st = run(createInitialState(), { type: 'START_DRAFT' }, { type: 'AUTO_COMPLETE_DRAFT' }, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
    for (const s of [1, 2, 3]) {
      for (let i = 0; i < 12 && !st.season!.transferMarket.isOpen; i += 1) st = run(st, { type: 'SIMULATE_TO_NEXT_TRANSFER' });
      if (s === 1) {
        // the best outfield player goes to the strongest other club
        const star = squadOf(st).filter((p) => p.position !== 'GK' && !p.isLegend).sort((x, y) => y.ovr - x.ovr)[0];
        const season = st.season!;
        const buyer = season.clubs.find((c) => c.id === season.standings.filter((r) => season.clubs.some((k) => k.id === r.teamId && !k.isUser))[0].teamId)!;
        st = run(st, { type: 'CASH_SELL_PLAYER', payload: { playerId: star.id, buyingClub: buyer, buyingLeagueId: season.leagueId, cashM: 25 } });
        if (!squadOf(st).some((p) => p.id === star.id)) sold = { id: star.id, name: star.name };
        for (let i = 0; i < 4 && squadOf(st).length < 16; i += 1) st = run(st, { type: 'CASH_SIGN_FREE_AGENT', payload: { emergencyFree: true } });
      }
      st = run(st, { type: 'AUTO_OPTIMIZE_LINEUP' }, { type: 'TRANSFER_CLOSE_WINDOW' }, { type: 'SKIP_TO_SEASON_END' }, { type: 'ENTER_UCL_MODE' });
      if (st.season?.ucl && !st.season.ucl.completed) st = run(st, { type: 'SKIP_UCL_TO_FINAL_SUMMARY' });
      expect(st.phase).toBe('season_end');
      if (s === 3) break;
      bridges.push(collectSeasonBridgeStory({ season: st.season!, dynasty: st.dynasty, squad: squadOf(st), clubTier: st.clubTier }));
      st = run(st, { type: 'ENTER_DYNASTY_OFFSEASON' });
      for (let i = 0; i < 16 && squadOf(st).length < 16; i += 1) st = run(st, { type: 'OFFSEASON_EMERGENCY_FILL' });
      st = run(st, { type: 'START_NEXT_DYNASTY_SEASON' });
      expect(st.season?.seasonNumber).toBe(s + 1);
    }
    end = st;
    entry = buildDynastyHallOfFameEntryFromState({ state: st, chemistry: calculateChemistry(st.formation!, st.starters, st.defaultTactic) })!;
    input = {
      id: entry.id, clubName: entry.userClub.name, managerName: '홍길동', clubTier: entry.clubTier, seasonSnapshots: entry.seasonSnapshots, ledger: entry.dynastyPlayerLedger,
    };
  }, 120_000);
  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('시즌마다 2,000자 안의 기록이 남고, 저장본에도 그대로 실린다', () => {
    const sizes = entry.seasonSnapshots.map((s) => JSON.stringify(s.chronicleFacts ?? {}).length);
    expect(sizes).toHaveLength(3);
    for (const size of sizes) {
      expect(size).toBeGreaterThan(200);
      expect(size).toBeLessThan(2000);
    }
    const bare = JSON.stringify({ ...entry, seasonSnapshots: entry.seasonSnapshots.map((s) => ({ ...s, chronicleFacts: undefined })) }).length;
    expect(JSON.stringify(entry).length - bare).toBeLessThan(6_200);
    // the saved game carries the first two seasons, also in the smallest form
    for (const mode of [{}, { aggressive: true, emergency: true }]) {
      const saved = compactGameStateForStorage(end, mode);
      expect(saved.dynasty!.seasonSnapshots.filter((s) => s.chronicleFacts).length).toBeGreaterThanOrEqual(2);
    }
  });

  it('카드의 전적과 스코어는 저장된 기록과 같다', () => {
    const cards = buildChronicleCards(input);
    expect(cards.length).toBeGreaterThanOrEqual(4);
    expect(cards.length).toBeLessThanOrEqual(10);
    expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
    expect(buildChronicleCards(JSON.parse(JSON.stringify(input)))).toEqual(cards);
    for (const id of SEEDS) for (const c of buildChronicleCards({ ...input, id })) expect(textOf(c)).not.toMatch(BANNED);
    const stories = findChronicleStories(input);
    if (stories.rival) {
      const live = end.dynasty!.rivalries!.clubs[stories.rival.fact.id];
      expect(stories.rival.fact).toMatchObject({ p: live.p, w: live.w, d: live.d, l: live.l, gf: live.gf, ga: live.ga });
    }
    for (const m of [stories.classic, stories.nightmare]) {
      if (!m || m.s !== 3) continue;
      const lists = { league: end.season!.userMatchHistory, cup: end.season!.userCupMatchHistory, ucl: end.season!.userUclMatchHistory };
      const found = (lists[m.f.c] ?? []).some((x) => [`${m.f.gf}-${m.f.ga}`, `${m.f.ga}-${m.f.gf}`].includes(`${x.homeGoals}-${x.awayGoals}`));
      expect(found).toBe(true);
    }
    if (stories.bargain && stories.flop) expect(stories.bargain.rec.playerId).not.toBe(stories.flop.rec.playerId);
  });

  it('숙적 기록에는 안에서만 쓰는 순번이 실리지 않는다', () => {
    const live = Object.values(end.dynasty!.rivalries!.clubs);
    expect(live.some((c) => c.seq || (c.moments ?? []).some((m) => m.i !== undefined))).toBe(true);
    const facts = entry.seasonSnapshots.flatMap((s) => s.chronicleFacts?.rivals ?? []);
    expect(facts.length).toBeGreaterThan(0);
    for (const f of facts) {
      expect(f).not.toHaveProperty('seq');
      for (const m of f.moments ?? []) expect(m).not.toHaveProperty('i');
    }
  });

  it('시즌 1에 떠난 선수가 브릿지에 나오고, 그 선수의 기록은 장부와 같다', () => {
    expect(sold).toBeDefined();
    const [first] = bridges;
    expect(first?.leaver?.name).toBe(sold!.name);
    const rec = end.dynasty!.dynastyPlayerLedger![sold!.id];
    expect(first!.leaver!.summer).toBe(false);
    expect(first!.leaver!.apps).toBe(rec.bySeason[1]!.apps);
    // nothing to say without a dynasty
    expect(collectSeasonBridgeStory({ season: end.season!, dynasty: null, squad: [], clubTier: null })).toBeUndefined();
    expect(collectSeasonChronicleFacts({ season: end.season!, dynasty: null, squad: [], clubTier: null })?.rivals).toBeUndefined();
  });

  it('화면은 카드를 그리고, 남은 것이 없으면 한 줄만 보인다', () => {
    const props = {
      id: entry.id, clubTier: entry.clubTier, clubProfile: entry.userClub, managerName: '홍길동', managerAvatar: end.manager.avatar,
      finalStarters: entry.finalStarters, finalBench: entry.finalBench,
    } as unknown as Parameters<typeof DynastyChronicleSection>[0];
    const html = renderToStaticMarkup(createElement(DynastyChronicleSection, { ...props, seasonSnapshots: entry.seasonSnapshots, ledger: entry.dynastyPlayerLedger }));
    const plain = html.replace(/\u2060/g, '');
    for (const c of buildChronicleCards(input)) expect(plain.includes(c.headline), c.headline).toBe(true);
    expect(html.includes('<svg')).toBe(true);
    const empty = renderToStaticMarkup(createElement(DynastyChronicleSection, { ...props, seasonSnapshots: [], ledger: undefined }));
    expect(empty).toContain('empty-state');
    expect(empty.includes('<svg')).toBe(false);
  });
});
