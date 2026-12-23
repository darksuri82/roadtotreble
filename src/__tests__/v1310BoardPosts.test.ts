import { describe, expect, it } from 'vitest';
import { exOf, fitsMatch } from '../data/news/cues';
import { MATCH_POSTS } from '../data/news/matchPosts';
import { QUOTE_ARTICLES } from '../data/news/quoteArticles';
import { QUOTE_POSTS } from '../data/news/quotePosts';
import { RIVALRY_ARTICLES } from '../data/news/rivalryArticles';
import {
  TEAM_TOP_SCORER_STORIES,
  TICKET_BOOM_STORIES,
  YOUTH_ELSEWHERE_STORIES,
  type TicketBoomContext,
  type YouthElsewhereContext,
} from '../data/news/sideStories';
import { SPECIAL_POSTS } from '../data/news/specialPosts';
import { PRESS_SCRIPTS } from '../data/phoneScripts';
import {
  GOLDEN_RACE_TEMPLATES,
  LOSS_TEMPLATES,
  RIVAL_SLUMP_TEMPLATES,
  TACTICS_ALERT_TEMPLATES,
  TICKET_SLUMP_TEMPLATES,
  TITLE_RACE_TEMPLATES,
  UNSUNG_HERO_TEMPLATES,
  WORLD_BIG_TRANSFER_TEMPLATES,
  type CommunityPostTemplate,
  type CommunityTemplateContext,
} from '../data/newsTemplates';
import { rivalryStageOf } from '../engine/rivalryEngine';
import type { StoryContext, StoryCue, StoryMemory, StoryQuote } from '../types/storyContext';
import { josa } from '../utils/josa';
import { fuzzMatch, fuzzQuote } from './storyFuzz';

interface Entry {
  id: string;
  on?: StoryCue;
  fits?: (c: never) => boolean;
  headline?: (c: never) => string;
  title?: (c: never) => string;
  body: (c: never) => string;
  comments?: (c: never) => Array<{ text: string; isReply?: boolean }>;
}
type Story = StoryContext | StoryQuote;

const MATCHES = Array.from({ length: 4000 }, (_, i) => fuzzMatch(50_001 + i));
const QUOTES = Array.from({ length: 900 }, (_, i) => fuzzQuote(50_001 + i));
const MATCH_BANKS = [...MATCH_POSTS, ...SPECIAL_POSTS, ...RIVALRY_ARTICLES] as unknown as readonly Entry[];
const QUOTE_BANKS = [...QUOTE_ARTICLES, ...QUOTE_POSTS] as unknown as readonly Entry[];

const told = (e: Entry, c: Story): string => `${(e.headline ?? e.title)!(c as never)} ${e.body(c as never)}`;
const linesOf = (e: Entry, c: Story): string[] => [
  (e.headline ?? e.title)!(c as never),
  e.body(c as never),
  ...(e.comments?.(c as never) ?? []).map((line) => line.text),
];
const fits = (e: Entry, c: Story): boolean =>
  e.on ? fitsMatch(e as never, c as StoryContext) : !e.fits || e.fits(c as never);

/** Every text of these entries on the stories they fit, as '<id>: <text>' when it says something it must not */
function offences(entries: readonly Entry[], pool: readonly Story[], isWrong: (text: string, c: Story) => boolean, perEntry = 60): string[] {
  const out = new Set<string>();
  for (const e of entries) {
    let seen = 0;
    for (const c of pool) {
      if (seen >= perEntry) break;
      if (!fits(e, c)) continue;
      seen += 1;
      for (const text of linesOf(e, c)) if (isWrong(text, c)) out.add(`${e.id}: ${text}`);
    }
  }
  return [...out];
}

const PAIRS = ['이/가', '은/는', '을/를', '과/와', '으로/로'] as const;
const SCORE_AND_PARTICLE = /(\d+-\d+)(으로|로|은|는|이|가|을|를|과|와)(?=[\s,.])/g;

describe('v13.1.0 게시판 글과 라이벌·옛 제자·감독 발언 기사', () => {
  it('스코어 뒤에 붙는 조사가 맞다', () => {
    const isWrong = (text: string): boolean =>
      [...text.matchAll(SCORE_AND_PARTICLE)].some(([whole, score, particle]) => {
        const pair = PAIRS.find((p) => p.split('/').includes(particle))!;
        return josa(score, pair) !== whole;
      });
    expect(isWrong('0-0로 끝났다')).toBe(true);
    expect(isWrong('2-1로 끝났다')).toBe(false);
    expect(offences(MATCH_BANKS, MATCHES, isWrong)).toEqual([]);
  });

  it('골키퍼였던 옛 제자에게 골이나 도움이 없었다고 말하지 않는다', () => {
    const keepers = Array.from({ length: 24_000 }, (_, i) => fuzzMatch(100_001 + i)).filter(
      (c) => c.exPlayers.length > 0 && exOf(c).isGk,
    );
    expect(keepers.length).toBeGreaterThan(100);
    const about = MATCH_BANKS.filter((e) => e.on === 'ex_quiet' || e.on === 'ex_wall');
    expect(about.filter((e) => keepers.some((c) => fits(e, c))).length).toBeGreaterThanOrEqual(4);
    expect(offences(about, keepers, (text) => /골도 도움도|골과 도움|공격 포인트|무득점|골 칸|골은 없|골이 없다|빈손|못 열었/.test(text))).toEqual([]);
  });

  it('짧게 답한 감독을 답하지 않았다고 말하지 않는다', () => {
    const silent = QUOTES.filter((q) => q.stance === 'silent');
    const isWrong = (text: string): boolean =>
      /답(?:장)?(?:이|은|도)?(?: 거의)? ?(?:없|비었)|읽었다는 표시|아무 말|말(?:을|도)? 안 (?:한|했|하)|무응답|침묵|대답하지 않/.test(text);
    expect(offences(QUOTE_BANKS, silent, isWrong)).toEqual([]);
  });

  it('연승과 연패, 무패와 무승은 리그 기록이라고 밝힌다', () => {
    const runs = MATCH_BANKS.filter((e) => ['win_run', 'unbeaten', 'loss_run', 'winless'].includes(e.on ?? ''));
    expect(runs.length).toBeGreaterThanOrEqual(16);
    const out = runs.flatMap((e) => {
      const c = MATCHES.find((m) => fits(e, m));
      return c && told(e, c).includes('리그') ? [] : [e.id];
    });
    expect(out).toEqual([]);
  });

  it('옛 제자는 언제나 세리머니를 한다: 예의를 지키면 짧게 하고 두 손을 들고, 도발하면 옛 팬들 앞에서 길게 한다', () => {
    const goals = MATCH_BANKS.filter((e) => e.on === 'ex_goal');
    const denies = /세리머니(?:는|를|가)? ?(?:하지 않|안 [하했]|없|참았|생략)|(?:웃지|기뻐하지|좋아하지) 않/;
    expect(offences(goals, MATCHES, (text) => denies.test(text))).toEqual([]);
    const isCalm = (text: string): boolean => /두 손을 들/.test(text);
    const isLoud = (text: string): boolean => /친정 응원석 앞|응원석 앞까지|팬들 (?:앞|눈앞)|한참을 좋아/.test(text);
    const attitude = (c: Story): string => exOf(c as StoryContext).attitude ?? '';
    expect(offences(goals, MATCHES, (text, c) => isCalm(text) && attitude(c) !== 'respect')).toEqual([]);
    expect(offences(goals, MATCHES, (text, c) => isLoud(text) && attitude(c) !== 'provoke')).toEqual([]);
    const branch = (test: (text: string) => boolean): number =>
      goals.filter((e) => MATCHES.some((c) => fits(e, c) && test(told(e, c)))).length;
    expect(branch(isCalm)).toBeGreaterThanOrEqual(5);
    expect(branch(isLoud)).toBeGreaterThanOrEqual(4);
  });

  it('승부차기로 갈린 컵 경기를 비긴 경기로 말하지 않는다', () => {
    const settled = MATCHES.filter((c) => c.comp === 'cup' && c.result === 'D');
    expect(settled.length).toBeGreaterThan(20);
    const posts = [...MATCH_POSTS, ...SPECIAL_POSTS] as unknown as readonly Entry[];
    expect(offences(posts, settled, (text) => /비[겼긴겨]|무승부|승점/.test(text))).toEqual([]);
  });

  it('같은 소품이 여섯 번 넘게 나오지 않고, 돈을 거는 농담이 없다', () => {
    const texts = [...MATCH_BANKS, ...QUOTE_BANKS].flatMap((e) => {
      const pool: readonly Story[] = e.on ? MATCHES : QUOTES;
      const c = pool.find((x) => fits(e, x));
      return c ? [[e.id, linesOf(e, c).join('\n')] as const] : [];
    });
    const props: ReadonlyArray<readonly [string, RegExp]> = [
      ['치킨', /치킨/],
      ['라면', /(?<![가-힣])(?:컵|맨 )?라면/],
      ['단톡방', /단톡|톡방/],
      ['냉장고', /냉장고/],
      ['부장·팀장', /부장|팀장/],
      ['회사·출근', /회사|출근/],
      ['비밀번호', /비밀번호|비번/],
      ['택배', /택배/],
      ['소개팅', /소개팅/],
      ['엄마', /엄마|어머니/],
    ];
    const worn = props.flatMap(([prop, test]) => {
      const ids = texts.filter(([, text]) => test.test(text)).map(([id]) => id);
      return ids.length > 6 ? [`${prop} ${ids.length}: ${ids.join(' ')}`] : [];
    });
    expect(worn).toEqual([]);
    expect(texts.filter(([, text]) => /로또|복권|판돈|도박|토토|베팅|배당|속옷|팬티|(?<![가-힣])내기/.test(text)).map(([id]) => id)).toEqual([]);
  });

  it('먼저 실점했다는 말과 퇴장에 안심했다는 말은 그 경기에서 있었던 일이다', () => {
    const goalsBy = (goals: StoryContext['goals'], minute: number): number => goals.filter((g) => g.minute <= minute).length;
    const nights = (words: string): Array<[string, StoryContext]> =>
      (MATCH_POSTS as unknown as readonly Entry[]).flatMap((e) =>
        MATCHES.filter((c) => fits(e, c) && linesOf(e, c).join(' ').includes(words)).map((c): [string, StoryContext] => [e.id, c]),
      );
    const ids = (list: Array<[string, StoryContext]>): string[] => [...new Set(list.map(([id]) => id))];
    const conceded = nights('먼저 먹');
    expect(conceded.length).toBeGreaterThan(20);
    expect(ids(conceded.filter(([, c]) => c.goals.length > 0 && c.goals[0].minute < c.oppGoals[0].minute))).toEqual([]);
    const relaxed = nights('퇴장 보고 "오늘은 됐다"');
    expect(relaxed.length).toBeGreaterThan(0);
    const wasBehind = ([, c]: [string, StoryContext]): boolean =>
      goalsBy(c.goals, c.redThem[0].minute) < goalsBy(c.oppGoals, c.redThem[0].minute);
    expect(ids(relaxed.filter(wasBehind))).toEqual([]);
  });

  it('커뮤니티 글은 진 시즌에도 넉넉하고, 순위와 득점 기록이 하지 않은 말을 하지 않는다', () => {
    const base: CommunityTemplateContext = {
      club: 'FC 유나이티드 드림', opp: '리버풀', score: '1 - 3', rank: 18, points: 11, round: 18, mom: '손흥민', momRating: '6.9',
      formation: '4-3-3', tacticName: '티키타카', player: '손흥민', playerOvr: 84, playerAge: 24, playerRating: '6.90', goals: 5, assists: 1,
      cleanSheets: 1, otherClub: '올랭피크 리옹', otherRank: 7, otherPlayer: '케인', otherGoals: 8, ovrBefore: 78, ovrGain: 2, remAdapt: 2,
      streak: 1, result: 'L', venue: 'away', goalDiff: -2, ourGoals: 1, oppGoals: 3, scoredAt: [70], concededAt: [20, 55, 80],
      remainingRounds: 20, title: 'open', inEurope: false, rivalScorerKnown: true, topFourGap: 26,
    };
    const open = (bank: readonly CommunityPostTemplate[], c: CommunityTemplateContext): string[] =>
      bank.filter((t) => !t.fits || t.fits(c)).map((t) => t.id);
    expect(open(LOSS_TEMPLATES, base).length).toBeGreaterThanOrEqual(12);
    // our goal came after their second one, so nobody stopped running
    expect(open(LOSS_TEMPLATES, base)).not.toContain('ls-15');
    expect(open(LOSS_TEMPLATES, { ...base, scoredAt: [10] })).toContain('ls-15');
    // the eighteenth is not measured against the fourth
    const late = { ...base, round: 32, remainingRounds: 6 };
    expect(open(TITLE_RACE_TEMPLATES, late)).not.toContain('tr-14');
    expect(open(TITLE_RACE_TEMPLATES, { ...late, rank: 11 })).toContain('tr-14');
    const race = GOLDEN_RACE_TEMPLATES.find((t) => t.id === 'gr-1')!;
    const textOf = (c: CommunityTemplateContext): string => [race.title(c), race.body(c), ...race.comments(c).map((x) => x.text)].join(' ');
    expect(textOf(base)).toContain('쫓아가는 쪽');
    expect(textOf(base)).not.toContain('만만치 않음');
    expect(textOf({ ...base, goals: 9 })).toContain('만만치 않음');
    const all = [...LOSS_TEMPLATES, ...TITLE_RACE_TEMPLATES, ...GOLDEN_RACE_TEMPLATES];
    const said = all.filter((t) => !t.fits || t.fits(base)).flatMap((t) => [t.title(base), t.body(base), ...t.comments(base).map((x) => x.text)].map((text) => `${t.id}: ${text}`));
    expect(said.filter((text) => /누구한테 걸|복권|(?<![가-힣])내기|undefined|NaN|봇/.test(text))).toEqual([]);
  });

  /** A league match against a rival with this memory of him */
  const remembering = (result: 'W' | 'L', memory: Partial<StoryMemory>, stage: 1 | 2 = 2): StoryContext => {
    const c = MATCHES.find((m) => m.comp === 'league' && m.result === result && m.rivalry && m.rivalry.p >= 4 && m.rivalry.koWon + m.rivalry.koLost === 0)!;
    const told: StoryMemory = { kind: 'ko_loss', when: '이번 시즌', stage: 'FA컵 16강', score: '0 - 2', sinceW: 0, sinceL: 0, met: 0, ...memory };
    return { ...c, rivalry: { ...c.rivalry!, stage, memory: told } };
  };
  const special = (id: string): Entry => (SPECIAL_POSTS as unknown as readonly Entry[]).find((e) => e.id === id)!;

  it('기억을 꺼내는 글은 그 뒤에 두 팀이 한 일과 맞는다', () => {
    const [won, lost] = ['W', 'L'] as const;
    // settled once and not reopened since
    for (const [id, result] of [['sp-rival-25', lost], ['sp-rival-26', won]] as const) {
      expect(fits(special(id), remembering(result, { sinceW: 1, sinceL: 0, met: 1 })), id).toBe(true);
      expect(fits(special(id), remembering(result, { sinceW: 1, sinceL: 1, met: 2 })), id).toBe(false);
      expect(fits(special(id), remembering(result, { sinceW: 0, sinceL: 0, met: 0 })), id).toBe(false);
    }
    // 'both times' are all the times
    expect(fits(special('sp-rival-10'), remembering(lost, {}))).toBe(true);
    expect(fits(special('sp-rival-10'), remembering(lost, { sinceL: 1, met: 1 }))).toBe(false);
    // the plaster came off with the first win
    const taken = { kind: 'betrayal', player: '황희찬', stage: undefined, score: undefined } as const;
    expect(fits(special('sp-rival-5'), remembering(won, taken))).toBe(true);
    expect(fits(special('sp-rival-5'), remembering(won, { ...taken, sinceW: 1, met: 1 }))).toBe(false);
    // the league match right after the tie, not the one after that
    for (const [id, kind, stage] of [['sp-heated-9', 'ko_loss', 1], ['sp-rival-23', 'ko_loss', 2], ['sp-heated-10', 'ko_win', 1], ['sp-rival-24', 'ko_win', 2]] as const) {
      expect(fits(special(id), remembering(won, { kind }, stage)), id).toBe(true);
      expect(fits(special(id), remembering(won, { kind, met: 1 }, stage)), id).toBe(false);
    }
  });

  it('이긴 컵 라운드를 올라간 라운드라고 부르지 않는다', () => {
    const nights = ([1, 2] as const).flatMap((stage) => (['W', 'L'] as const).map((r) => remembering(r, { kind: 'ko_win', score: '2 - 0' }, stage)));
    const about = MATCH_BANKS.filter((e) => nights.some((c) => fits(e, c) && linesOf(e, c).some((text) => text.includes('FA컵 16강'))));
    expect(about.length).toBeGreaterThanOrEqual(2);
    expect(offences(about, nights, (text) => /FA컵 16강(?:에|으로|로)? ?(?:올라|진출)/.test(text))).toEqual([]);
  });

  it('거의 진 적 없는 상대를 라이벌이라고 부르냐는 글은 실제로 나올 수 있고, 진 횟수를 맞게 센다', () => {
    const post = special('sp-rival-27');
    const base = remembering('W', { kind: 'late_loss', stage: '7라운드', score: '1 - 2' });
    const record = { p: 5, w: 4, d: 0, l: 1, gf: 9, ga: 5, streak: 1, heat: 40 };
    const stage = rivalryStageOf(record);
    expect(stage).toBeGreaterThanOrEqual(2);
    const after = (r: Partial<typeof record>): StoryContext => ({ ...base, rivalry: { ...base.rivalry!, ...record, stage, ...r } });
    expect(fits(post, after({}))).toBe(true);
    expect(post.title!(after({}) as never)).toContain('5번 붙어서 딱 한 번 진');
    expect(post.title!(after({ l: 0, d: 1 }) as never)).toContain('5번 붙어서 한 번도 안 진');
    expect(fits(post, after({ w: 3, l: 2 }))).toBe(false);
  });

  it('상대가 어디 있는 팀이냐는 말은 처음 만난 날에만 한다', () => {
    const post = special('sp-europe-7');
    const nights = MATCHES.filter((c) => fits(post, c));
    expect(nights.length).toBeGreaterThan(5);
    expect(nights.filter((c) => (c.rivalry?.p ?? 1) > 1)).toEqual([]);
  });

  it('숨은 일꾼을 칭찬하면서 낮은 평점을 적지 않고, 관중 글은 연승을 바라지 않는다', () => {
    const quiet: CommunityTemplateContext = {
      club: 'FC 유나이티드 드림', opp: '리버풀', score: '1 - 1', rank: 9, points: 22, round: 14, mom: '손흥민', momRating: '7.4',
      formation: '4-3-3', tacticName: '티키타카', player: '제라르 마르틴', playerOvr: 80, playerAge: 24, playerRating: '6.00', goals: 0, assists: 4,
      cleanSheets: 1, otherClub: '올랭피크 리옹', otherRank: 7, otherPlayer: '케인', otherGoals: 8, ovrBefore: 78, ovrGain: 2, remAdapt: 2,
      streak: 1, result: 'D', venue: 'home', goalDiff: 0, ourGoals: 1, oppGoals: 1, remainingRounds: 24, playerPosition: 'DF', playerIsGk: false,
      playerApps: 12, playerPlayedLast: true, playerLeadsAssists: true, playerLast: { rating: 6.4, goals: 0, assists: 0, minutes: 90, isMom: false },
    };
    const said = (bank: readonly CommunityPostTemplate[], c: CommunityTemplateContext): string[] =>
      bank.filter((t) => !t.fits || t.fits(c)).flatMap((t) => [t.title(c), t.body(c), ...t.comments(c).map((x) => x.text)].map((text) => `${t.id}: ${text}`));
    for (const played of [true, false]) {
      expect(said(UNSUNG_HERO_TEMPLATES, { ...quiet, playerPlayedLast: played }).filter((text) => text.includes('6.00'))).toEqual([]);
      const fair = said(UNSUNG_HERO_TEMPLATES, { ...quiet, playerPlayedLast: played, playerRating: '6.95' });
      expect(fair.some((text) => text.startsWith(played ? 'uh-6: ' : 'uh-15: '))).toBe(true);
    }
    expect(said(TICKET_SLUMP_TEMPLATES, quiet).filter((text) => text.includes('연승'))).toEqual([]);
    const banks = [...UNSUNG_HERO_TEMPLATES, ...TICKET_SLUMP_TEMPLATES, ...TITLE_RACE_TEMPLATES, ...LOSS_TEMPLATES, ...GOLDEN_RACE_TEMPLATES];
    const every = banks.flatMap((t) => [t.title(quiet), t.body(quiet), ...t.comments(quiet).map((x) => x.text)]);
    expect(every.filter((text) => /골 득실|에 등판에/.test(text))).toEqual([]);
  });

  /** The end of a league match we lost 0-1, seen by the board */
  const beaten: CommunityTemplateContext = {
    club: 'FC 유나이티드 드림', opp: '리버풀', score: '0 - 1', rank: 9, points: 22, round: 14, mom: '손흥민', momRating: '7.4', formation: '4-3-3',
    tacticName: '티키타카', player: '손흥민', playerOvr: 84, playerAge: 24, playerRating: '6.90', goals: 5, assists: 1, cleanSheets: 1,
    otherClub: '올랭피크 리옹', otherRank: 16, otherPlayer: '케인', otherGoals: 8, ovrBefore: 78, ovrGain: 2, remAdapt: 2, streak: 6, result: 'L',
    venue: 'away', goalDiff: -1, ourGoals: 0, oppGoals: 1, scoredAt: [], concededAt: [70], remainingRounds: 24, title: 'open', inEurope: false,
    rivalGap: 12, marketValueM: 60, fromClub: '비야레알', feeM: 40, nextWinRound: 19,
  } as CommunityTemplateContext;
  const boardIds = (bank: readonly CommunityPostTemplate[], c: CommunityTemplateContext): string[] =>
    bank.filter((t) => !t.fits || t.fits(c)).map((t) => t.id);
  const boardLines = (t: CommunityPostTemplate, c: CommunityTemplateContext): string => [t.title(c), t.body(c), ...t.comments(c).map((x) => x.text)].join(' ');

  it('네 골 넘게 먹고 진 날에는 작은 아쉬움만 말하는 글을 쓰지 않는다', () => {
    const rout = { ...beaten, score: '0 - 5', goalDiff: -5, oppGoals: 5, concededAt: [5, 20, 40, 60, 80] };
    const [close, heavy] = [boardIds(LOSS_TEMPLATES, beaten), boardIds(LOSS_TEMPLATES, rout)];
    expect(close).toContain('ls-7');
    for (const id of ['ls-5', 'ls-7', 'ls-8', 'ls-9', 'ls-19', 'ls-20', 'ls-22']) expect(heavy, id).not.toContain(id);
    expect(heavy.length).toBeGreaterThanOrEqual(6);
    const posts = [...MATCH_POSTS, ...SPECIAL_POSTS] as unknown as readonly Entry[];
    for (const id of ['mp-loss-8', 'mp-loss-23', 'sp-runend-3']) {
      const e = posts.find((x) => x.id === id)!;
      const nights = MATCHES.filter((c) => fits(e, c));
      expect(nights.length, id).toBeGreaterThan(0);
      expect(nights.filter((c) => c.them >= 4), id).toEqual([]);
    }
  });

  it('남의 순위를 놀리는 글은 우리가 한참 위에 있고 그 팀에게 진 적이 없을 때만 쓴다', () => {
    const teasing = ['rs-1', 'rs-3', 'rs-7'];
    const open = (c: Partial<CommunityTemplateContext>): string[] => boardIds(RIVAL_SLUMP_TEMPLATES, { ...beaten, ...c }).filter((id) => teasing.includes(id));
    expect(open({})).toEqual(expect.arrayContaining(['rs-3', 'rs-7']));
    expect(open({ rank: 15 })).toEqual([]);
    expect(open({ lostToOther: true })).toEqual([]);
    expect(open({ opp: beaten.otherClub })).toEqual([]);
    expect(boardIds(RIVAL_SLUMP_TEMPLATES, { ...beaten, rank: 18 }).length).toBeGreaterThanOrEqual(3);
  });

  it('시즌 마지막 지면의 커뮤니티 글은 순위와 승점을 되풀이하지 않는다', () => {
    const lastPage: CommunityTemplateContext = { ...beaten, round: 38, points: 53, remainingRounds: 0, title: 'gone' };
    expect(boardIds(TITLE_RACE_TEMPLATES, lastPage)).not.toContain('tr-12');
    expect(boardIds(TITLE_RACE_TEMPLATES, { ...beaten, title: 'open' })).toContain('tr-12');
    for (const id of ['tr-13', 'tr-23']) expect(boardLines(TITLE_RACE_TEMPLATES.find((t) => t.id === id)!, lastPage), id).not.toMatch(/53점|9위/);
  });

  it('작전을 읽혔다는 글은 이긴 날에 쓰지 않고, 이적 글은 없는 소문을 말하지 않는다', () => {
    expect(boardIds(TACTICS_ALERT_TEMPLATES, beaten)).toContain('ta-3');
    expect(boardIds(TACTICS_ALERT_TEMPLATES, { ...beaten, result: 'W', goalDiff: 1, ourGoals: 1, oppGoals: 0 })).not.toContain('ta-3');
    expect(boardLines(WORLD_BIG_TRANSFER_TEMPLATES.find((t) => t.id === 'wbt-2')!, beaten)).toContain('비야레알 팬들은 오늘 유니폼 서랍');
  });

  it('매진을 자랑하는 기사는 매진이 네 번은 되어야 쓴다', () => {
    const boom: TicketBoomContext = { club: 'FC 유나이티드 드림', pct: 94, sellouts: 1, selloutStreak: 1, revenueM: 30, star: '손흥민', remaining: 6, season: 1 };
    const open = (c: TicketBoomContext): string[] => TICKET_BOOM_STORIES.filter((e) => !e.fits || e.fits(c)).map((e) => e.id);
    for (const id of ['ss-tb-1', 'ss-tb-7']) {
      expect(open(boom), id).not.toContain(id);
      expect(open({ ...boom, sellouts: 4 }), id).toContain(id);
    }
    expect(open(boom).length).toBeGreaterThanOrEqual(2);
    const average = TICKET_BOOM_STORIES.find((e) => e.id === 'ss-tb-8')!;
    expect(average.body(boom)).not.toContain('매진도');
    expect(average.body({ ...boom, sellouts: 5 })).toContain('매진도 5번');
  });

  it('시즌 중에 팀을 옮긴 옛 유망주의 기록을 이번 시즌 기록이라고 하지 않는다', () => {
    const boy: YouthElsewhereContext = { player: '파우 쿠바르시', club: '아스널', age: 19, ovr: 84, position: 'DF', comp: 'league', round: 25, bigClub: true, apps: 4, goals: 0, assists: 1, rating: '7.1', moved: true };
    const say = (c: YouthElsewhereContext): string[] =>
      YOUTH_ELSEWHERE_STORIES.filter((e) => !e.fits || e.fits(c)).flatMap((e) => [e.headline(c), e.body(c)].map((text) => `${e.id}: ${text}`));
    const withNumbers = (text: string): boolean => /\d경기|평점|\d골|도움/.test(text);
    for (const comp of ['league', 'ucl'] as const) {
      for (const own of [{ goals: 0, assists: 1 }, { goals: 3, assists: 2, position: 'FW' as const }]) {
        const texts = say({ ...boy, ...own, comp });
        expect(texts.some((text) => text.includes('이적 뒤')), comp).toBe(true);
        expect(texts.filter((text) => withNumbers(text) && /이번 (?:시즌|챔피언스리그)/.test(text)), comp).toEqual([]);
      }
    }
    expect(say({ ...boy, moved: undefined }).some((text) => text.includes('이번 시즌'))).toBe(true);
  });

  it('득점 1위 기사는 상대 팀 회의실에 사진이 붙었다고 지어내지 않는다', () => {
    const c = { player: '손흥민', club: 'FC 유나이티드 드림', goals: 18, apps: 24, rating: '7.6' };
    expect(TEAM_TOP_SCORER_STORIES.find((e) => e.id === 'ss-gd-8')!.body(c as never)).toContain('가장 먼저 나오는 이름이 손흥민입니다');
  });

  it('끝난 연속 기록 글은 리그 기록이라고 말하고, 숫자가 그 기록과 맞는다', () => {
    const posts = (SPECIAL_POSTS as unknown as readonly Entry[]).filter((e) => e.on === 'run_end');
    expect(posts.length).toBeGreaterThanOrEqual(3);
    for (const e of posts) {
      const nights = MATCHES.filter((c) => fits(e, c));
      expect(new Set(nights.map((c) => c.result)).size, e.id).toBe(1);
      for (const c of nights.slice(0, 60)) {
        const text = told(e, c);
        const { winless, losses, unbeaten = 0, wins } = c.ended!;
        const run = c.result === 'W' ? `리그 ${winless}경기를 못 이기다가` : c.result === 'D' ? `리그 ${losses}연패` : unbeaten >= 8 ? `리그 ${unbeaten}경기 무패` : `리그 ${wins}연승`;
        expect(text, e.id).toContain(run);
      }
    }
    expect(new Set(posts.map((e) => MATCHES.find((c) => fits(e, c))!.result)).size).toBe(3);
  });

  it('기자에게 세게 한 말을 옮기는 글은 어떤 말에도 어울리고, 결과가 그 말을 끝내지 않은 밤에는 나오지 않는다', () => {
    const posts = (SPECIAL_POSTS as unknown as readonly Entry[]).filter((e) => e.on === 'press_word');
    const words = PRESS_SCRIPTS.map((s) => s.replies.bold);
    expect(words.length).toBeGreaterThanOrEqual(10);
    const night = (result: 'W' | 'D' | 'L'): StoryContext => ({ ...MATCHES.find((c) => c.comp === 'league' && c.result === result && !c.ko)!, rivalry: undefined, pledge: undefined });
    for (const result of ['W', 'D', 'L'] as const) {
      for (const pressWord of words) {
        const c = { ...night(result), pressWord };
        const open = posts.filter((e) => fits(e, c));
        expect(open.length, result).toBeGreaterThan(0);
        for (const e of open) {
          expect(e.body(c as never), e.id).toContain(`"${pressWord}" `);
          // not every one of these words promises a win
          expect(linesOf(e, c).join(' ').replace(pressWord, ''), e.id).not.toMatch(/그대로|약속|장담|공약|예언|undefined/);
        }
      }
    }
    const tie = { stage: 'qf', round: '8강', leg: 2, next: '4강', agg: '2 - 2', extraTime: false } as const;
    const open = (result: 'W' | 'D' | 'L', more: Partial<StoryContext>): string[] =>
      posts.filter((e) => fits(e, { ...night(result), pressWord: words[0], ...more })).map((e) => e.id);
    expect(open('W', { comp: 'ucl', ko: { ...tie, state: 'out' } })).toEqual([]);
    expect(open('L', { comp: 'ucl', ko: { ...tie, state: 'adv' } })).toEqual([]);
    expect(open('D', { comp: 'ucl', ko: { ...tie, state: 'adv' } })).toEqual([]);
    expect(open('D', { comp: 'cup' })).toEqual([]);
  });
});
