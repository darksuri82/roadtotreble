import { describe, expect, it } from 'vitest';
import { MATCH_CLOSERS } from '../data/news/closers';
import { CUE_TESTS, fitsMatch } from '../data/news/cues';
import { EUROPE_ARTICLES } from '../data/news/europeArticles';
import { ANALYST_COMMENTS, FAN_COMMENTS, MEME_COMMENTS, RIVAL_COMMENTS } from '../data/news/matchComments';
import { MATCH_POSTS } from '../data/news/matchPosts';
import { NON_WIN_ARTICLES } from '../data/news/nonWinArticles';
import { PREVIEW_ARTICLES } from '../data/news/previewArticles';
import { QUOTE_ARTICLES } from '../data/news/quoteArticles';
import { QUOTE_POSTS } from '../data/news/quotePosts';
import { RIVALRY_ARTICLES } from '../data/news/rivalryArticles';
import { SPECIAL_POSTS } from '../data/news/specialPosts';
import { WIN_ARTICLES } from '../data/news/winArticles';
import { buildRoundFillerStories } from '../engine/newsRoundFillers';
import {
  addCupRelationStory,
  addPhoneQuoteStory,
  COMMUNITY_BANK,
  COMMUNITY_SHELF_SIZE,
  COMMUNITY_SHELVES,
  createInitialNewsFeedState,
  generateRoundNewsFeed,
} from '../engine/newsEngine';
import type { GenerateRoundNewsParams } from '../engine/newsEngine';
import {
  composeMatchComments,
  composeMatchPost,
  composeMatchReport,
  composeQuote,
  composeQuotePost,
  composeRelationStory,
  factsIn,
  numbersIn,
  pastIn,
  pictureOf,
  propsIn,
  repeatsReport,
  StoryDesk,
} from '../engine/storyDeskEngine';
import { confirmIntroductions, introductionsOf, tellSideStory } from '../engine/sideStoryEngine';
import { TACTICS_WARNING_STORIES, YOUTH_ELSEWHERE_STORIES, type YouthElsewhereContext } from '../data/news/sideStories';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { SeasonNewsFeedState, SeasonNewsItem } from '../types/dynasty';
import type { GameState } from '../types/game';
import type { MatchResult, PlayerSeasonStats } from '../types/league';
import type { Player } from '../types/player';
import type { MatchComment, StoryContext, StoryCue, StoryPreview, StoryQuote } from '../types/storyContext';
import { lintSource, lintText, skeletonOf, wrongParticle, type LintKind } from './newsBankLint';
import { fuzzMatch, fuzzPreview, fuzzQuote } from './storyFuzz';

type Line = { text: string; isReply?: boolean };
/** The union of every entry shape in the banks */
interface Entry {
  id: string;
  on?: StoryCue;
  voice?: string;
  headline?: (c: never) => string;
  title?: (c: never) => string;
  body?: (c: never) => string;
  text?: (c: never) => string;
  comments?: (c: never) => Line[];
  fits?: (c: never) => boolean;
}
/** Milliseconds for a test that reads a whole bank: the runner may be busy with others */
const SLOW = 30_000;
const MATCHES = Array.from({ length: 6000 }, (_, i) => fuzzMatch(90_001 + i));
const PREVIEWS = Array.from({ length: 1200 }, (_, i) => fuzzPreview(90_001 + i));
const QUOTES = Array.from({ length: 900 }, (_, i) => fuzzQuote(90_001 + i));

/** The same matches in a season without a defeat, with a win every time in half of them: the made-up runs are shorter */
const SPOTLESS: StoryContext[] = MATCHES.filter(
  (c) =>
    c.comp === 'league' && c.result !== 'L' && c.round >= 15 && (c.round % 5 === 0 || c.left === 0) &&
    ![c.before, c.rivalry?.prev, c.rivalry?.memory].some((past) => past?.when === '이번 시즌'),
).map((c, i) => ({ ...c, unbeatenRun: c.round, winRun: c.result === 'D' ? 0 : i % 2 === 0 ? c.round : 2, lossRun: 0, winlessRun: 0 }));

/** The last league-phase night lost by five or more, in each part of the table: the made-up matches never get there */
const ROUTED: StoryContext[] = MATCHES.filter((c) => c.comp === 'ucl' && !c.ko && c.left === 0 && c.result === 'L' && c.rank !== undefined)
  .slice(0, 60)
  .map(({ rivalry: _rivalry, ...c }, i) => {
    const them = 5 + (i % 6);
    return {
      ...c,
      score: `0 - ${them}`,
      us: 0,
      them,
      goals: [],
      oppGoals: Array.from({ length: them }, (_, n) => ({ name: '하피냐', minute: 7 + n * 8 })),
      halfLead: -5,
      ledBy: 0,
      trailedBy: them,
      onTarget: 2,
      oppOnTarget: them + 3,
      oppShots: them + 9,
      lateLoss: undefined, hat: undefined, brace: undefined, quick: undefined, keeper: undefined, hero: undefined, firstGoal: undefined, debut: undefined,
      upset: undefined, pressWord: undefined, pledge: undefined, redUs: [], redThem: [], exPlayers: [],
    };
  });

const ARTICLES = { WIN_ARTICLES, NON_WIN_ARTICLES, EUROPE_ARTICLES, RIVALRY_ARTICLES, PREVIEW_ARTICLES, QUOTE_ARTICLES };
const POSTS = { MATCH_POSTS, SPECIAL_POSTS, QUOTE_POSTS };
const COMMENTS = { FAN_COMMENTS, RIVAL_COMMENTS, ANALYST_COMMENTS, MEME_COMMENTS };
const BANKS = { ...ARTICLES, ...POSTS, ...COMMENTS, MATCH_CLOSERS } as unknown as Record<string, readonly Entry[]>;

const poolOf = (name: string): ReadonlyArray<StoryContext | StoryPreview | StoryQuote> =>
  name.startsWith('PREVIEW') ? PREVIEWS : name.startsWith('QUOTE') ? QUOTES : [...MATCHES, ...SPOTLESS, ...ROUTED];
const fitsEntry = (e: Entry, c: StoryContext | StoryPreview | StoryQuote): boolean =>
  e.on ? fitsMatch(e as never, c as StoryContext) : !e.fits || e.fits(c as never);

function render(e: Entry, c: unknown): Array<[LintKind, string, boolean]> {
  const x = c as never;
  const out: Array<[LintKind, string, boolean]> = [];
  if (e.headline && e.body) out.push(['headline', e.headline(x), false], ['article', e.body(x), false]);
  if (e.title && e.body) out.push(['title', e.title(x), false], ['post', e.body(x), false]);
  if (e.text) out.push([e.voice ? 'comment' : 'closer', e.text(x), false]);
  for (const line of e.comments?.(x) ?? []) out.push(['comment', line.text, line.isReply === true]);
  return out;
}

describe('v13.1.0 뉴스와 커뮤니티 문구 은행', () => {
  it('기사 300편, 게시글 100편, 댓글 480줄이 넘고 번호가 겹치지 않는다', () => {
    const count = (group: Record<string, readonly unknown[]>) => Object.values(group).reduce((s, b) => s + b.length, 0);
    expect(count(ARTICLES)).toBeGreaterThanOrEqual(300);
    expect(count(POSTS)).toBeGreaterThanOrEqual(100);
    expect(count(COMMENTS)).toBeGreaterThanOrEqual(480);
    const ids = Object.values(BANKS).flatMap((b) => b.map((e) => e.id));
    expect(new Set(ids).size).toBe(ids.length);
    // the save keeps a position in two base-36 digits
    for (const bank of Object.values(BANKS)) expect(bank.length).toBeLessThan(36 * 36);
  });

  it.each(Object.keys(BANKS))('%s: 어떤 경기에 붙어도 숫자와 사실이 맞고 말투가 고르다', (name) => {
    const pool = poolOf(name);
    const issues: string[] = [];
    for (const e of BANKS[name]) {
      let seen = 0;
      for (const c of pool) {
        if (!fitsEntry(e, c)) continue;
        seen += 1;
        for (const [kind, text, isReply] of render(e, c)) {
          if (text.startsWith('ㄴ ') !== isReply && kind === 'comment' && !e.voice) issues.push(`${e.id} reply mark: ${text}`);
          for (const issue of lintText(text, c as never, kind)) issues.push(`${e.id} [${kind}] ${issue.rule}: ${text}`);
        }
        if (seen >= 40) break;
      }
      if (seen === 0) issues.push(`${e.id} is never true`);
    }
    expect(issues.slice(0, 12)).toEqual([]);
  }, SLOW);

  it('한 번도 지지 않은 시즌에는 연승 중이어도 다섯 라운드마다 무패를 말하고, 그 글이 모두 맞다', () => {
    const at = (round: number, left: number, run = round): StoryContext => ({ ...SPOTLESS[0], round, left, unbeatenRun: run, winRun: run });
    expect([at(15, 19), at(20, 14), at(34, 0)].map(CUE_TESTS.unbeaten)).toEqual([true, true, true]);
    expect([at(10, 24), at(16, 18), at(20, 14, 19), at(34, 0, 33)].map(CUE_TESTS.unbeaten)).toEqual([false, false, false, false]);
    const issues: string[] = [];
    const alwaysWon = SPOTLESS.filter((c) => c.winRun === c.round);
    expect(alwaysWon.length).toBeGreaterThan(20);
    for (const [name, bank] of Object.entries(BANKS)) {
      for (const e of name.startsWith('PREVIEW') || name.startsWith('QUOTE') ? [] : bank.filter((x) => x.on === 'unbeaten' && !(x as Partial<MatchComment>).answers)) {
        for (const c of SPOTLESS.filter((x) => fitsEntry(e, x)).slice(0, 60)) {
          for (const [kind, text] of render(e, c)) {
            for (const issue of lintText(text, c as never, kind)) issues.push(`${e.id} ${issue.rule}: ${text}`);
            // no draw to speak of
            if (alwaysWon.includes(c) && c.rank! <= 4 && /비긴 (?:날|경기|것)|비기거나|비겼/.test(text)) issues.push(`${e.id}: ${text}`);
          }
        }
      }
    }
    expect(issues.slice(0, 12)).toEqual([]);
  });

  it('같은 문장에 이름만 바꿔 끼운 항목이 없다', () => {
    const owner = new Map<string, string>();
    const twins: string[] = [];
    for (const [name, bank] of Object.entries(BANKS)) {
      const pool = poolOf(name);
      for (const e of bank) {
        const c = pool.find((x) => fitsEntry(e, x));
        if (!c) continue;
        for (const [, text] of render(e, c)) {
          const bones = skeletonOf(text, c as never).replace(/^ㄴ /, '');
          if (bones.length <= 6) continue;
          const first = owner.get(bones);
          if (first !== undefined && first !== e.id) twins.push(`${first} = ${e.id}: ${text}`);
          else owner.set(bones, e.id);
        }
      }
    }
    expect(twins).toEqual([]);
  });

  it('조사를 이름 뒤에 붙박아 두지 않고, 난수를 쓰지 않는다', () => {
    const files = import.meta.glob('../data/news/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    expect(Object.keys(files).length).toBeGreaterThan(10);
    for (const [file, source] of Object.entries(files)) {
      expect(source.includes('Math.random'), file).toBe(false);
      if (Object.keys(BANKS).some((name) => source.includes(`export const ${name}`))) expect(lintSource(source), file).toEqual([]);
    }
  });

  it('숫자 뒤 조사가 틀린 문장과 스코어 뒤에 붙박은 조사를 잡아낸다', () => {
    for (const bad of ['3-1으로 졌다', '3-1로 이겼고 2-0로 끝났다', '승점 41를 쌓았다', '1-1가 됐다', '슈팅 7가', '0-3는']) {
      expect(wrongParticle(bad), bad).toBeDefined();
    }
    for (const good of ['2-0으로 이겼다', '3-1로 졌다', '4-2로', '1-3으로', '10을', '1-1이 됐다', '0-2가 됐다', '41을', '2-7로', '1-8은', '0-5는']) {
      expect(wrongParticle(good), good).toBeUndefined();
    }
    expect(lintSource('`${now(c)}로 이겼다`')).toHaveLength(1);
    expect(lintSource('`${lastScore(c)}으로 이겼다`')).toHaveLength(1);
    expect(lintSource('`${tight(b.score)}로 이겼다`')).toHaveLength(1);
    expect(lintSource("`${josa(now(c), '으로/로')} 이겼다`")).toEqual([]);
    expect(lintSource("`${josa(c.opp, '과/와')}는 처음`")).toEqual([]);
    expect(lintSource('`${c.opp}과는 처음`')).toEqual([]);
    expect(lintSource('`${times(3)}은`')).toEqual([]);
    expect(lintSource('`${times(3)}는`')).toHaveLength(1);
  });

  it('상대 팬 댓글은 어느 팀 팬인지 알 수 있게 상대 이름을 부른다', () => {
    const nameless = RIVAL_COMMENTS.filter((e) => {
      const c = MATCHES.find((x) => fitsMatch(e, x));
      return c && !e.text(c).includes(c.opp);
    });
    expect(nameless.map((e) => e.id)).toEqual([]);
  });

  it('모든 경기 양상에 쓸 기사가 있다', () => {
    // the report of a cup night comes from the cup templates, so the banks owe that cue nothing
    const covered = new Set([...WIN_ARTICLES, ...NON_WIN_ARTICLES, ...EUROPE_ARTICLES, ...RIVALRY_ARTICLES, ...MATCH_CLOSERS].map((e) => e.on));
    const missing = (Object.keys(CUE_TESTS) as StoryCue[]).filter((cue) => cue !== 'any' && cue !== 'cup_tie' && !covered.has(cue));
    expect(missing).toEqual([]);
  });
});

describe('v13.1.0 한 번 쓴 문장을 기억하는 뉴스 창구', () => {
  it('세 시즌 130경기 동안 같은 기사를 다시 쓰지 않고, 저장했다 불러와도 이어진다', () => {
    const ids: string[] = [];
    let saved: Record<string, string> | undefined;
    for (let i = 0; i < 130; i += 1) {
      const desk = new StoryDesk(saved);
      const report = composeMatchReport(desk, MATCHES[i], `m${i}`);
      const relation = composeRelationStory(desk, MATCHES[i], `m${i}`);
      ids.push(...[report?.id, relation?.id].filter((id): id is string => id !== undefined));
      saved = JSON.parse(JSON.stringify(desk.save() ?? saved ?? {}));
    }
    expect(ids.length).toBeGreaterThan(130);
    expect(new Set(ids).size).toBe(ids.length);
    expect(JSON.stringify(saved).length).toBeLessThan(3_000);
  });

  it('같은 경기는 언제나 같은 기사를 만든다', () => {
    for (let i = 0; i < 40; i += 1) {
      expect(composeMatchReport(new StoryDesk(), MATCHES[i], 'k')).toEqual(composeMatchReport(new StoryDesk(), MATCHES[i], 'k'));
    }
  });

  it('쓸 말이 다 떨어지면 가장 오래전에 쓴 것부터, 충분히 쉰 뒤에만 돌려쓴다', () => {
    const desk = new StoryDesk();
    const lines = ['a', 'b', 'c'];
    const all = () => true;
    const first = lines.map(() => desk.take('t', lines, all, 's', 2));
    expect([...first].sort()).toEqual(lines);
    expect(desk.take('t', lines, all, 's', 2)).toBe(first[0]);
    expect(desk.take('t', lines, all, 's', 3)).toBeNull();
    expect(desk.take('t', lines, all, 's')).toBeNull();
    expect(desk.take('t', lines, () => false, 's', 0)).toBeNull();
    const nothing = new StoryDesk({ t: '00', odd: 4 as unknown as string });
    expect(nothing.save()).toBeNull();
    expect(nothing.isUsed('t', 0)).toBe(true);
  });

  /** Every entry of these banks as read, oldest first; `season` puts that season's mark before them */
  const allRead = (banks: Record<string, readonly unknown[]>, season?: number): Record<string, string> =>
    Object.fromEntries(
      Object.entries(banks).map(([bank, entries]) => [
        bank,
        [...(season ? [36 * 36 - season] : []), ...entries.map((_, i) => i)].map((n) => n.toString(36).padStart(2, '0')).join(''),
      ]),
    );
  const REPORTS = { wa: WIN_ARTICLES, nw: NON_WIN_ARTICLES, eu: EUROPE_ARTICLES };

  it('기사를 다 읽은 구단에는 가장 오래전 기사가 새 상대와 숫자로 돌아오고, 요즘 읽은 문장과 닮은 것은 건너뛴다', () => {
    const lost = MATCHES.filter((c) => c.result === 'L' && c.comp === 'league').slice(0, 60);
    const byId = new Map([...WIN_ARTICLES, ...NON_WIN_ARTICLES, ...EUROPE_ARTICLES].map((e) => [e.id, e]));
    for (const [i, c] of lost.entries()) {
      const deck = allRead(REPORTS, 1);
      const made = composeMatchReport(new StoryDesk(deck, 3), c, `r${i}`);
      expect(made, c.score).not.toBeNull();
      expect(fitsMatch(byId.get(made!.id)!, c)).toBe(true);
      const desk = new StoryDesk(deck, 3);
      desk.recall([made!.headline, byId.get(made!.id)!.body(c)]);
      expect(composeMatchReport(desk, c, `r${i}`)?.id).not.toBe(made!.id);
    }
    // the last ones read stay on the shelf within a season
    const few = { nw: allRead({ nw: NON_WIN_ARTICLES.slice(0, 6) }).nw };
    const again = composeMatchReport(new StoryDesk(few, 1), lost[0], 'few');
    expect(NON_WIN_ARTICLES.slice(0, 6).some((e) => e.id === again?.id)).toBe(false);
  });

  it('게시글은 두 시즌 뒤에만, 오늘 상대나 점수가 제목에 있는 것만 돌아온다', () => {
    const banks = { mp: MATCH_POSTS, sp: SPECIAL_POSTS };
    const some = MATCHES.filter((c) => c.comp === 'league').slice(0, 250);
    let back = 0;
    for (const [i, c] of some.entries()) {
      for (const season of [1, 2]) expect(composeMatchPost(new StoryDesk(allRead(banks, 1), season), c, `b${i}`, i % 2 === 0)).toBeNull();
      expect(composeMatchPost(new StoryDesk(allRead(banks)), c, `b${i}`, true)).toBeNull();
      const post = composeMatchPost(new StoryDesk(allRead(banks, 1), 3), c, `b${i}`, i % 2 === 0);
      if (!post) continue;
      back += 1;
      expect([c.opp, c.score.replace(/ /g, ''), `${c.rank}위`].some((word) => post.title.includes(word)), post.title).toBe(true);
      // a second voice says something new or nothing
      expect(composeMatchPost(new StoryDesk(allRead(banks, 1), 3), c, `b${i}`, true, 'win')).toBeNull();
    }
    expect(back).toBeGreaterThan(some.length / 3);
  });

  it('시즌 표시는 은행마다 한 번만 남고, 언제 읽었는지 알려 준다', () => {
    let deck: Record<string, string> | undefined;
    const lines = Array.from({ length: 9 }, (_, i) => `줄 ${i}`);
    for (const season of [1, 1, 2, 2, 2, 3]) {
      const desk = new StoryDesk(deck, season);
      desk.take('t', lines, () => true, `s${season}`);
      deck = desk.save()!;
    }
    expect(deck!.t).toHaveLength((6 + 3) * 2);
    expect(new StoryDesk(deck, 3).readOf('t').map((r) => [r.seasonsAgo, r.later])).toEqual([[2, 5], [2, 4], [1, 3], [1, 2], [1, 1], [0, 0]]);
    // a deck from before the marks: nobody knows its season, so nothing counts as old
    expect(new StoryDesk({ t: '0001' }, 3).readOf('t').map((r) => r.seasonsAgo)).toEqual([0, 0]);
  });

  it('조건을 단 기사가 아무 경기에나 붙는 기사보다 먼저 나온다', () => {
    const wrong: string[] = [];
    let guarded = 0;
    // a run without a record of its first seasons leaves some entries out
    const recorded = MATCHES.filter((c) => c.rivalry?.since === undefined && !c.exPlayers.some((e) => e.vsUnknown));
    recorded.slice(0, 900).forEach((c, i) => {
      const { id } = composeMatchReport(new StoryDesk(), c, `k${i}`)!;
      const bank = Object.values(REPORTS).find((entries) => entries.some((e) => e.id === id))!;
      const { on, fits } = bank.find((e) => e.id === id)!;
      if (fits) guarded += 1;
      else if (bank.some((e) => e.on === on && e.fits && fitsMatch(e, c))) wrong.push(id);
    });
    expect(guarded).toBeGreaterThan(200);
    expect(wrong).toEqual([]);
    // the first of two matches: no one entry gets every tie
    const firsts = MATCHES.filter((c) => c.ko?.leg === 1).map((c, i) => composeMatchReport(new StoryDesk(), c, `k${i}`)!.id);
    const most = Math.max(...firsts.map((id) => firsts.filter((other) => other === id).length));
    expect(firsts.length).toBeGreaterThan(40);
    expect(most).toBeLessThan(firsts.length / 4);
  });

  it('리그 페이즈 마지막 밤 기사는 어떤 경기였든 최종 순위가 무엇을 뜻하는지 말한다', () => {
    const nights = MATCHES.filter((c) => c.comp === 'ucl' && !c.ko && c.left === 0 && c.rank !== undefined);
    expect(nights.length).toBeGreaterThan(40);
    const meaning = (rank: number): RegExp =>
      rank <= 8 ? /직행|바로 오릅|플레이오프(?:는| 두 경기를| 없이) ?(?:건너|덜|없)/ : rank <= 24 ? /플레이오프/ : /탈락|종료|끝났|여기까지|마칩|모자|나갈 수 없|들지 못|(?:이름|자리)[은는] 없/;
    const silent: string[] = [];
    const read = { ...allRead({ ...REPORTS, cl: MATCH_CLOSERS }, 1) };
    [...nights, ...ROUTED].forEach((c, i) => {
      const relation = { rivalry: `${c.opp}와 다시 만났습니다. 지난 시즌에는 비겼습니다.` }.rivalry;
      // a fresh desk, a page with another story, and a season in which every line was read already
      const made = [
        composeMatchReport(new StoryDesk(), c, `n${i}`),
        composeMatchReport(new StoryDesk(), c, `n${i}`, relation),
        composeMatchReport(new StoryDesk({ eu: read.eu, cl: read.cl }, 1), c, `n${i}`),
        composeMatchReport(new StoryDesk(read, 2), c, `n${i}`),
      ];
      for (const [way, a] of made.entries()) if (!a || !meaning(c.rank!).test(`${a.headline} ${a.body}`)) silent.push(`${way} ${c.rank}: ${a?.headline} ${a?.body}`);
    });
    expect(silent.slice(0, 5)).toEqual([]);
  });

  it('한 번도 지지 않은 시즌은 다섯 라운드마다, 그리고 마지막 라운드에 경기 기사가 말한다', () => {
    const isTold = (c: StoryContext, deck?: Record<string, string>, season = 1): boolean => {
      const made = composeMatchReport(new StoryDesk(deck, season), c, `u${c.round}|${c.score}`)!;
      return /한 번도|진 적이|진 날이|진 경기는 아직|패배는 0|패배 칸|개막부터/.test(`${made.headline} ${made.body}`);
    };
    expect(SPOTLESS.length).toBeGreaterThan(60);
    expect(SPOTLESS.filter((c) => !isTold(c)).map((c) => `${c.round} ${c.score}`)).toEqual([]);
    // every line of it was read last season, its closing line just now
    const closers = [...MATCH_CLOSERS.keys()].sort((a, b) => Number(MATCH_CLOSERS[a].id === 'cl-any-77') - Number(MATCH_CLOSERS[b].id === 'cl-any-77'));
    const read = { ...allRead(REPORTS, 1), cl: closers.map((n) => n.toString(36).padStart(2, '0')).join('') };
    expect(SPOTLESS.filter((c) => !isTold(c, read, 2)).map((c) => `${c.round} ${c.score}`)).toEqual([]);
  });

  it('핸드폰에서 한 말은 같은 질문을 몇 번 받아도 매번 기사가 된다', () => {
    let deck: Record<string, string> | undefined;
    const lost: string[] = [];
    for (let i = 0; i < 400; i += 1) {
      const quote = QUOTES[i];
      const desk = new StoryDesk(deck, 1 + Math.floor(i / 140));
      for (const _ of [0, 1]) if (!composeQuote(desk, quote, `q${i}`)) lost.push(`${quote.channel} ${quote.stance} ${quote.topic ?? ''}`);
      deck = desk.save() ?? deck;
    }
    expect(lost).toEqual([]);
    // the words themselves stand in the article and in the post
    const quote = { ...QUOTES.find((q) => q.channel === 'press' && q.stance === 'calm')!, quote: '우리가 서두를 이유는 하나도 없습니다. 준비한 것을 그대로 보여 드리면 됩니다. 상대가 먼저 나와야 하니까요.' };
    const posts = Array.from({ length: 30 }, (_, i) => {
      const desk = new StoryDesk();
      const article = composeQuote(desk, quote, `q${i}`)!;
      desk.print(article.headline, article.body);
      return composeQuotePost(desk, quote, `q${i}`);
    });
    expect(posts.some((post) => post && `${post.title} ${post.body}`.includes(quote.quote))).toBe(true);
  });

  it('다른 팀 유망주를 다시 만나면 새 이야기를 쓰고, 지면에 실린 적이 있을 때만 소개했다고 말한다', () => {
    const player: YouthElsewhereContext = { player: '아유브 부아디', club: 'LOSC 릴', age: 19, ovr: 80, position: 'MF', comp: 'league', round: 5, bigClub: false, apps: 5, goals: 1, assists: 1, rating: '7.10' };
    const pageOf = (topicKey: string): SeasonNewsItem[] => [{ id: 'x', round: 5, competition: 'league', category: 'media', sourceLabel: '신문', headline: '', body: '', topicKey }];
    const career = (topicKey: string): Array<{ headline: string; at: number; saysSo: boolean }> => {
      let deck: Record<string, string> | undefined;
      return [1, 2, 3].map((season) => {
        const desk = new StoryDesk(deck, season);
        const now = { ...player, age: 18 + season, ovr: 79 + season };
        const met = introductionsOf(desk, player.player);
        const story = tellSideStory(desk, 'yt', now, `y${season}`)!;
        const { at } = introductionsOf(desk, player.player).at(-1)!;
        expect(met.map((intro) => intro.at)).not.toContain(at);
        const other = { ...now, player: `다른 선수 ${season}`, round: 6 };
        tellSideStory(desk, 'yt', other, `z${season}`);
        // the next round looks at the page before it writes its own
        const next = new StoryDesk(JSON.parse(JSON.stringify(desk.save())), season);
        confirmIntroductions(next, pageOf(topicKey));
        deck = next.save() ?? desk.save()!;
        // what stood on no page is as good as never written
        expect(introductionsOf(next, other.player)).toEqual([]);
        expect(next.isUsed('yt', at)).toBe(topicKey === 'youth-p1');
        return { headline: story.headline, at, saysSo: YOUTH_ELSEWHERE_STORIES[at].fits?.(now) === false };
      });
    };
    const read = career('youth-p1');
    expect(new Set(read.map((x) => x.headline)).size).toBe(3);
    expect(read.map((x) => x.saysSo)).toEqual([false, true, true]);
    // bigger news took his place every time: nobody has read about him
    expect(career('table-r5').map((x) => x.saysSo)).toEqual([false, false, false]);
    expect(introductionsOf(new StoryDesk(), '처음 보는 선수')).toEqual([]);
    // the whole bank is read and the one about him is the oldest: he still gets another one
    const first = new StoryDesk(undefined, 1);
    tellSideStory(first, 'yt', player, 'old');
    const [{ at }] = introductionsOf(first, player.player);
    const everyone = YOUTH_ELSEWHERE_STORIES.map((_, i) => i).filter((i) => i !== at);
    const later = new StoryDesk({ ym: first.save()!.ym, yt: [at, ...everyone].map((n) => n.toString(36).padStart(2, '0')).join('') }, 2);
    expect(tellSideStory(later, 'yt', player, 'old')).not.toBeNull();
    expect(introductionsOf(later, player.player).map((intro) => intro.at)[1]).not.toBe(at);
  });

  it('전술 경고는 시즌 첫 글만 이제 시작이라고 말한다', () => {
    const first = TACTICS_WARNING_STORIES.find((e) => e.id === 'ss-tw-1')!;
    for (let i = 0; i < 40; i += 1) {
      const story = tellSideStory(new StoryDesk(), 'tw', { club: '우리', formation: '4-3-3', tactic: '점유율 축구', streak: 5, nth: 2 }, `w${i}`)!;
      expect(story.headline).not.toBe(first.headline({ club: '우리', formation: '4-3-3', tactic: '점유율 축구', streak: 5, nth: 2 }));
    }
  });

  it('기록을 시작하기 전 시즌이 있는 세이브에는 통산 숫자를 말하지 않는다', () => {
    const allTime = /통산|상대 전적|맞대결 \d+경기|\d+번 (만나|붙)|번째 (만남|맞대결)|\d+승 \d+무|처음으로|이긴 적|연승|연패/;
    const about = (withRecord: boolean): string[] =>
      MATCHES.slice(0, 900)
        .filter((c) => c.rivalry && c.rivalry.p >= 3 && c.comp === 'league')
        .flatMap((c, i) => {
          const old: StoryContext = {
            ...c,
            // runs in the table are not the matter here
            winRun: 0,
            unbeatenRun: 0,
            lossRun: 0,
            winlessRun: 0,
            rivalry: { ...c.rivalry!, ...(withRecord ? {} : { since: 2 as const }) },
          };
          const desk = new StoryDesk();
          const made = [composeMatchReport(desk, old, `o${i}`), composeRelationStory(desk, old, `o${i}`)];
          return made.flatMap((a) => (a ? [a.headline, a.body, ...a.comments.map((x) => x.text)] : []));
        })
        .filter((line) => allTime.test(line));
    expect(about(true).length).toBeGreaterThan(40);
    // what is left speaks of the season's table or of one meeting it can name
    expect(about(false).filter((line) => /통산|\d+번 (만나|붙)|번째 (만남|맞대결)|(?<!그 뒤로[^.]*)이긴 적/.test(line))).toEqual([]);
  });
});

/** What the banks hold for one match, by the text it gives */
const spoken = (c: StoryContext): Map<string, MatchComment> =>
  new Map(Object.values(COMMENTS).flatMap((bank) => (bank as readonly MatchComment[]).filter((e) => fitsMatch(e, c)).map((e) => [e.text(c), e] as const)));

describe('v13.1.0 한 라운드 지면에서 같은 말을 되풀이하지 않는다', () => {
  it('마무리 문장은 제목과 본문이 이미 한 말을 다시 하지 않고, 없어지는 일도 드물다', () => {
    expect(numbersIn('세 계단 오른 7위, 스코어 2-0')).toEqual(['3', '7', '2-0']);
    expect(repeatsReport('7위로 세 계단 올랐습니다', '순위표에서 3계단을 올라 7위입니다')).toBe(true);
    const at = { rank: 7, opp: '헐 시티', oppRank: 8, nextUp: { opp: '풀럼', venue: 'home', rank: 12 } } as const;
    const twice: Array<[string, string]> = [
      ['무득점으로 끝났습니다', '점수판은 후반 내내 한 번도 움직이지 않았습니다'],
      ['본머스전은 0-0으로 끝났습니다', '두 팀은 승점을 1점씩 나눠 가졌습니다'],
      ['순위는 7위입니다', '두 팀의 현재 순위는 우리 7위, 헐 시티 15위입니다'],
      ['강등권에 있습니다', '순위표를 아래에서 세면 우리는 세 번째 자리입니다'],
      ['두 경기 중 하나가 끝났을 뿐입니다', '맞대결은 이제 절반이 지났습니다'],
      ['이 1-3을 끝으로 리그 일정이 모두 끝났습니다', '프리미어리그 시즌은 이 경기로 끝났습니다'],
      ['넣은 골은 1, 내준 골은 4입니다', '헐 시티전에서 넣은 골은 통산 1골, 내준 골은 5골입니다'],
      ['결승에는 헐 시티가 갑니다', '결승 자리는 헐 시티에 돌아갔습니다'],
      ['승점은 22점이 됐습니다', '8라운드까지 쌓은 승점은 22점입니다'],
      ['순위가 정해질 때까지 1경기가 남았습니다', '리그 페이즈는 이제 8차전 하나로 끝납니다'],
      ['안방에서 풀럼을 기다립니다', '일정표 다음 칸에는 풀럼전(홈)이 적혀 있습니다'],
      ['이긴 우리는 7위, 진 헐 시티는 8위입니다', '이 라운드가 끝난 순위표에서 헐 시티는 우리 바로 아래 칸에 있습니다'],
      ['공은 헐 시티가 45%를 가졌고 골은 우리가 넣었습니다', '점유율은 45 대 55로 갈렸습니다'],
    ];
    expect(twice.filter(([told, closer]) => !repeatsReport(told, closer, at))).toEqual([]);
    // a rating is no number of points, and where the next opponent stands is news
    expect(repeatsReport('평점 8.1점을 받았습니다', '1점을 챙긴 경기였습니다', at)).toBe(false);
    expect(repeatsReport('순위는 7위입니다', '풀럼은 우리보다 다섯 계단 아래에 있습니다', at)).toBe(false);
    expect(repeatsReport('순위는 7위입니다', '이 라운드가 끝난 순위표에서 헐 시티는 우리 바로 아래 칸에 있습니다', at)).toBe(false);
    const [wins, others, europe] = [WIN_ARTICLES, NON_WIN_ARTICLES, EUROPE_ARTICLES].map((bank) => bank as readonly Entry[]);
    const byId = new Map([...wins, ...others, ...europe].map((e) => [e.id, e]));
    let closed = 0;
    const again: string[] = [];
    const some = MATCHES.slice(0, 800);
    some.forEach((c, i) => {
      const made = composeMatchReport(new StoryDesk(), c, `c${i}`)!;
      const report = byId.get(made.id)!.body!(c as never);
      const closer = made.body.slice(report.length).trim();
      if (!closer) return;
      closed += 1;
      if (repeatsReport(`${made.headline} ${report}`, closer, c)) again.push(`${made.id}: ${made.body}`);
    });
    expect(again).toEqual([]);
    expect(closed / some.length).toBeGreaterThan(0.9);
  });

  it('비기거나 진 경기의 기사가 이겼다고 하거나 얻지 않은 승점을 세지 않는다', () => {
    const wrong: string[] = [];
    let counted = 0;
    // a run of defeats ends with a draw as well as with a win: most made-up matches never get there
    const ended = Array.from({ length: 30_000 }, (_, i) => fuzzMatch(1 + i)).filter((c) => c.ended);
    expect(new Set(ended.map((c) => c.result)).size).toBe(3);
    for (const e of [...WIN_ARTICLES, ...NON_WIN_ARTICLES, ...EUROPE_ARTICLES] as readonly Entry[]) {
      for (const c of [...MATCHES, ...ended].filter((x) => fitsEntry(e, x))) {
        const text = `${e.headline!(c as never)} ${e.body!(c as never)}`;
        const [, from, to] = text.match(/(-?\d+)점에 멈춰 있던 .*?(-?\d+)점이 됐습니다/) ?? [];
        if (from) counted += 1;
        const gain = c.result === 'W' ? 3 : c.result === 'D' ? 1 : 0;
        if (from && Number(to) - Number(from) !== gain) wrong.push(`${e.id} (${c.score}): ${text}`);
        if (c.result !== 'W' && !c.ko && /'승'이 하나|승점 3점을 (챙겼|얻었|가져왔)|승리로 끝났|(을|를) \d+-\d+으?로 (이겼|꺾었|눌렀)습니다/.test(text)) wrong.push(`${e.id} (${c.score}): ${text}`);
      }
    }
    expect([...new Set(wrong)].slice(0, 12)).toEqual([]);
    expect(counted).toBeGreaterThan(20);
  }, SLOW);

  it('같은 지면의 우승 경쟁 기사가 말한 순위와 승점을 경기 기사와 마무리 문장이 다시 말하지 않는다', () => {
    const tops = MATCHES.filter((c) => c.comp === 'league' && c.rank === 1 && (c.climbed ?? 0) > 0 && (c.leadBy ?? 0) >= 1 && c.left >= 1);
    expect(tops.length).toBeGreaterThan(30);
    expect(tops.filter(CUE_TESTS.two_up).length).toBeGreaterThan(5);
    const byId = new Map(Object.values({ WIN_ARTICLES, NON_WIN_ARTICLES, EUROPE_ARTICLES }).flatMap((bank) => (bank as readonly Entry[]).map((e) => [e.id, e] as const)));
    const again: string[] = [];
    let closed = 0;
    tops.forEach((c, i) => {
      const race = `순위표 맨 위가 바뀌었다. 승점 ${c.points}점, 2위와는 단 ${c.leadBy}점 차입니다.`;
      const made = composeMatchReport(new StoryDesk(), c, `o${i}`, race)!;
      const closer = made.body.slice(byId.get(made.id)!.body!(c as never).length).trim();
      if (closer) closed += 1;
      if (closer && repeatsReport(race, closer, c)) again.push(`${made.id}: ${closer}`);
      if (/1위로 올라섰다|올라 1위/.test(made.headline)) again.push(`${made.id}: ${made.headline}`);
    });
    expect(again).toEqual([]);
    expect(closed / tops.length).toBeGreaterThan(0.9);
  });

  it('관계 기사가 먼저 말한 지난 맞대결은 경기 기사와 마무리 문장이 되풀이하지 않는다', () => {
    // a record may well be without a win
    const c0 = MATCHES.find((c) => c.comp === 'league')!;
    expect(pastIn('통산 전적은 1무 5패가 됐습니다', c0)).toEqual(pastIn('맞대결 전적은 1무 5패', c0));
    expect(pastIn('통산 전적은 1무 5패가 됐습니다', c0)).toEqual(['1무5패']);
    expect(pastIn('맞대결은 3패', c0)).toEqual(['3패']);
    expect(factsIn('전적은 1무 5패')).toEqual(['record 1무 5패']);
    const stories = new Map(RIVALRY_ARTICLES.map((e) => [e.id, e]));
    const shared: string[] = [];
    let both = 0;
    MATCHES.filter((c) => c.rivalry?.prev || c.before).slice(0, 900).forEach((c, i) => {
      const desk = new StoryDesk();
      const relation = composeRelationStory(desk, c, `h${i}`);
      if (!relation) return;
      if (!fitsMatch(stories.get(relation.id)!, c)) shared.push(`${relation.id} is not true`);
      const told = `${relation.headline} ${relation.body}`;
      const report = composeMatchReport(desk, c, `h${i}`, told);
      if (!report) return;
      both += 1;
      const past = new Set(pastIn(told, c));
      const again = pastIn(`${report.headline} ${report.body}`, c).filter((fact) => past.has(fact));
      if (again.length > 0) shared.push(`${again}: ${told} // ${report.headline} ${report.body}`);
      // counted once more without the engine's own reader
      const rounds = (t: string) => (t.match(/\d+라운드/g) ?? []).filter((r) => r !== `${c.round}라운드`);
      if (rounds(told).some((r) => rounds(`${report.headline} ${report.body}`).includes(r))) shared.push(`${report.id} ${relation.id}`);
    });
    expect(both).toBeGreaterThan(300);
    expect(shared).toEqual([]);
  });

  it('이번 시즌 첫 맞대결은 기사든 댓글이든 게시글이든 한 지면에서 한 번만 떠올린다', () => {
    const twice: string[] = [];
    let told = 0;
    MATCHES.filter((c) => c.comp === 'league' && c.before && c.nextUp?.opp !== c.opp).slice(0, 700).forEach((c, i) => {
      const desk = new StoryDesk();
      const relation = composeRelationStory(desk, c, `m${i}`);
      const report = composeMatchReport(desk, c, `m${i}`, relation ? `${relation.headline} ${relation.body}` : undefined);
      const post = composeMatchPost(desk, c, `m${i}`, i % 2 === 0);
      const pieces = [relation, report].flatMap((a) => (a ? [`${a.headline} ${a.body}`, ...a.comments.map((x) => x.text)] : []));
      if (post) pieces.push([post.title, post.body, ...post.comments.map((x) => x.text)].join(' '));
      const first = new RegExp(`(?<!\\d)${c.before!.stage}(?:에|엔| \\d)`);
      const about = pieces.filter((text) => first.test(text));
      if (about.length > 0) told += 1;
      if (about.length > 1) twice.push(about.join(' // '));
      // a comment of the page has told it: neither the report nor its closing line does
      const late = new StoryDesk();
      late.print(`${c.before!.stage}에 있었던 일은 아직도 생생하다`);
      const made = composeMatchReport(late, c, `m${i}`);
      if (made && first.test(`${made.headline} ${made.body}`)) twice.push(`${made.id}: ${made.body}`);
      expect(late.grade([`${c.before!.stage}에는 이겼던 상대임`])).toBe(0);
    });
    expect(told).toBeGreaterThan(60);
    expect(twice).toEqual([]);
  });

  it('두 번째 게시글은 앞 글과 같은 선수, 같은 장면을 다루지 않는다', () => {
    const PUPIL: readonly StoryCue[] = ['ex_goal', 'ex_assist', 'ex_wall', 'ex_quiet'];
    const same: string[] = [];
    const seen = new Set<StoryCue>();
    MATCHES.slice(0, 3000).forEach((c, i) => {
      const desk = new StoryDesk();
      const first = composeMatchPost(desk, c, `t${i}`, true);
      const second = first && composeMatchPost(desk, c, `t${i}b`, false, first.on);
      if (!first || !second) return;
      seen.add(first.on);
      const isOne = [...PUPIL, 'keeper', 'brace', 'hat', 'first_goal', 'debut', 'red_us'].includes(first.on);
      if ((isOne && first.on === second.on) || (PUPIL.includes(first.on) && PUPIL.includes(second.on))) same.push(`${first.id} ${second.id}`);
    });
    expect(same).toEqual([]);
    // a run counted in wins and the same run counted without a defeat are one subject
    const RUNS: ReadonlyArray<readonly [StoryCue, StoryCue]> = [['win_run', 'unbeaten'], ['unbeaten', 'win_run'], ['loss_run', 'winless'], ['winless', 'loss_run']];
    for (const [taken, other] of RUNS) {
      const posts = MATCHES.filter(CUE_TESTS[other]).slice(0, 150).map((c, i) => composeMatchPost(new StoryDesk(), c, `r${i}`, i % 2 === 0, taken));
      expect(posts.filter((p) => p?.on === other || p?.on === taken).map((p) => p!.id)).toEqual([]);
    }
    for (const cue of ['ex_goal', 'ex_quiet', 'keeper', 'red_us'] as const) expect(seen).toContain(cue);
  });

  it('같은 문장과 같은 농담은 어느 은행에서 나오든 한 지면에 한 번뿐이다', () => {
    const desk = new StoryDesk();
    desk.print('감독도 사람인데 서운할 수 있지. 나였으면 전화번호 바꿈');
    expect(desk.grade(['감독도 사람인데 서운할 수 있지'])).toBe(0);
    expect(desk.grade(['ㄴ 감독도 사람인데 서운할 수 있지!! ㅋㅋ'])).toBe(0);
    expect(desk.settle([{ text: '감독도 사람인데 서운할 수 있지' }, { text: 'ㄴ 그러게', isReply: true }, { text: '다른 말' }])).toEqual([{ text: '다른 말' }]);
    expect(desk.grade(['서운할 수 있지'])).toBe(2);
    const pairs: Array<[string, string]> = [
      ['반품 센터, 오늘 5건 처리', '택배 5개 왔다'],
      ['[판매] 골대 두 개', '네고 되냐'],
      ['할부도 안 되네', '카드값이 많이 나온다'],
      ['한 골 차는 월세', '전세냐'],
      ['방석은 솜만 남음', '쿠션을 뒤집었다'],
      ['고장 난 시계도 두 번은 맞는다', '이 사람 골에 시계를 맞춘다'],
      ['뷔페에서 샐러드만', '뷔페 접시만 나른 기분'],
    ];
    for (const [a, b] of pairs) expect(propsIn(a).some((prop) => propsIn(b).includes(prop)), `${a} / ${b}`).toBe(true);
    // the same joke without a noun in common
    const twins = [{ id: 'sp-europe-8' }, { id: 'mp-win-11' }];
    const page = new StoryDesk();
    expect(page.take('x', [twins[0]], () => true, 's')).toBe(twins[0]);
    expect(page.take('y', [twins[1]], () => true, 's')).toBeNull();
    // one entry may share a joke with several others
    const shared: Array<[string, string]> = [
      ['cf-winless-2', 'mp-winless-1'],
      ['cf-winless-10', 'mp-winless-1'],
      ['cm-loss-9', 'mp-loss-23'],
      ['cf-heavy_loss-10', 'ca-heavy_loss-5'],
      ['cf-heavy_loss-5', 'mp-heavy_loss-8'],
      ['cf-clean-4', 'ca-clean-3'],
      ['cf-winless-8', 'cm-winless-3'],
      ['ca-winless-2', 'ca-winless-4'],
      ['cf-ko_out-1', 'cm-ko_out-1'],
      ['cf-ex_wall-2', 'sp-exwall-1'],
      ['nw-heavy_loss-11', 'ca-heavy_loss-8'],
      ['ca-europe-4', 'sp-europe-3'],
      ['ca-ko_first-3', 'sp-kofirst-3'],
    ];
    const known = new Set(Object.values(BANKS).flatMap((bank) => bank.map((e) => e.id)));
    for (const [a, b] of shared.flatMap(([x, y]) => [[x, y], [y, x]])) {
      expect(known.has(a), a).toBe(true);
      const both = new StoryDesk();
      both.use('x', [{ id: a }], 0);
      expect(both.isJokeTold({ id: b }), `${a} / ${b}`).toBe(true);
    }
  });

  it('소재 하나는 한 번, 같은 숫자는 댓글 두 개까지만 나온다', () => {
    const props: string[] = [];
    const facts: string[] = [];
    MATCHES.slice(0, 700).forEach((c, i) => {
      const desk = new StoryDesk();
      const page = [composeMatchReport(desk, c, `p${i}`), composeRelationStory(desk, c, `p${i}`)].filter((a) => a !== null);
      const post = composeMatchPost(desk, c, `p${i}`, i % 2 === 0);
      const entries = spoken(c);
      const seen = new Set<string>();
      const pieces: string[][] = page.flatMap((a) => [
        [a.headline, a.body],
        // an answer may take up the prop of the line above it
        ...a.comments.filter((x) => !entries.get(x.text)?.answers).map((x) => [x.text]),
      ]);
      if (post) pieces.push([post.title, post.body, ...post.comments.map((x) => x.text)]);
      for (const piece of pieces) {
        const mine = new Set(piece.flatMap(propsIn));
        for (const prop of mine) if (seen.has(prop)) props.push(`${prop}: ${piece.join(' / ')}`);
        for (const prop of mine) seen.add(prop);
      }
      for (const a of page) {
        const count = new Map<string, number>();
        for (const x of a.comments) for (const f of new Set(factsIn(x.text))) count.set(f, (count.get(f) ?? 0) + 1);
        for (const [f, n] of count) if (n > 2) facts.push(`${a.id} ${f} x${n}`);
      }
    });
    expect(props).toEqual([]);
    expect(facts).toEqual([]);
  });

  it('정해진 댓글에만 답하는 대댓글은 그 댓글 바로 아래에만 붙고, 다섯 골 차 패배는 두 명 이상이 말한다', () => {
    const wrong: string[] = [];
    let answered = 0;
    MATCHES.slice(0, 2000).forEach((c, i) => {
      const entries = spoken(c);
      const said = composeMatchComments(new StoryDesk(), c, c.result === 'L' ? 'loss' : 'any', `a${i}`).map((x) => entries.get(x.text)!);
      said.forEach((e, at) => {
        if (!e.answers) return;
        answered += 1;
        if (at === 0 || !e.answers.includes(said[at - 1].id)) wrong.push(e.id);
      });
      if (c.them - c.us >= 5 && said.filter((e) => e.on === 'heavy_loss').length < 2) wrong.push(`rout ${c.score}`);
    });
    expect(wrong).toEqual([]);
    const listed = Object.values(COMMENTS).flat().some((e) => (e as MatchComment).answers);
    expect(answered > 0).toBe(listed);
  });

  it('아무 댓글에나 붙는 대댓글도 바로 윗줄과 말이 통하는 자리에만 선다', () => {
    const wrong: string[] = [];
    const seen = new Set<string>();
    const cues = ['close_loss', 'ko_through', 'ko_out', 'ex_wall', 'rout', 'score_draw', 'heavy_loss', 'loss', 'win'] as const;
    for (const cue of cues) {
      MATCHES.filter(CUE_TESTS[cue]).slice(0, 260).forEach((c, i) => {
        const entries = spoken(c);
        const said = composeMatchComments(new StoryDesk(), c, cue, `w${i}`).map((x) => entries.get(x.text)!);
        said.forEach((e, at) => {
          if (!e.reply || at === 0) return;
          const above = said[at - 1];
          seen.add(e.id);
          const pair = `${e.id} < ${above.id}: ${above.text(c)}`;
          if (e.id === 'cm-close_loss-6' && ['cf-close_loss-6', 'cf-close_loss-16', 'cf-close_loss-7', 'ca-close_loss-1'].includes(above.id)) wrong.push(pair);
          if (e.id === 'cm-close_loss-6' && above.voice === 'analyst') wrong.push(pair);
          if (e.id === 'cm-ko_through-4' && above.text(c).includes(`${c.ko!.next} 간다`)) wrong.push(pair);
          if (e.id === 'cm-rout-7' && above.voice === 'rival') wrong.push(pair);
          // a visitor answers the hosts, not another visitor
          if (!e.answers && e.voice === 'rival' && above.voice === 'rival') wrong.push(pair);
        });
      });
    }
    expect(wrong).toEqual([]);
    for (const id of ['cm-close_loss-6', 'cm-ko_through-4', 'cm-rout-7', 'cr-loss-6']) expect(seen).toContain(id);
  });

  it('다 읽은 댓글만 남으면 두 개에서 멈추고, 가장 오래전에 읽은 것을 쓴다', () => {
    const c = MATCHES.find((x) => x.comp === 'league' && x.result === 'W' && x.them > 0)!;
    const all = (bank: readonly unknown[]) => bank.map((_, i) => i.toString(36).padStart(2, '0')).join('');
    const read = { cf: all(FAN_COMMENTS), cr: all(RIVAL_COMMENTS), ca: all(ANALYST_COMMENTS), cm: all(MEME_COMMENTS) };
    const said = composeMatchComments(new StoryDesk(read), c, 'win', 'old');
    expect(said).toHaveLength(2);
    const entries = spoken(c);
    for (const { text } of said) {
      const e = entries.get(text)!;
      const bank = Object.values(COMMENTS).find((b) => (b as readonly MatchComment[]).includes(e)) as readonly MatchComment[];
      const older = bank.slice(0, bank.indexOf(e)).filter((o) => !o.reply && fitsMatch(o, c));
      expect(older.every((o) => said.some((x) => x.text === o.text(c)) || propsIn(o.text(c)).length > 0 || factsIn(o.text(c)).length > 0), e.id).toBe(true);
    }
  });

  it('2차전 게시글은 그날 스코어가 아니라 합산 결과를 따른다', () => {
    const cueOf = new Map([...MATCH_POSTS, ...SPECIAL_POSTS].map((p) => [p.id, p.on]));
    const wrong: string[] = [];
    let ties = 0;
    MATCHES.filter((c) => c.ko?.leg === 2).forEach((c, i) => {
      const cue = cueOf.get(composeMatchPost(new StoryDesk(), c, `t${i}`, i % 2 === 0)?.id ?? '');
      if (!cue) return;
      const isOther = (c.ko!.state === 'adv' && c.result !== 'W') || (c.ko!.state === 'out' && c.result !== 'L');
      if (isOther) ties += 1;
      if (isOther ? cue !== 'ko_through' && cue !== 'ko_out' : cue === 'narrow' || cue === 'close_loss') wrong.push(`${c.ko!.state} ${c.result} ${cue}`);
    });
    expect(ties).toBeGreaterThan(20);
    expect(wrong).toEqual([]);
  });
});

describe('v13.1.0 기사 그림은 기사 내용과 맞는다', () => {
  const feedOfCup = (c: StoryContext): SeasonNewsFeedState => ({
    ...createInitialNewsFeedState(),
    items: [
      {
        id: 'cup-f-3-report', round: 3, competition: 'cup', category: 'media', sourceLabel: '신문', topicKey: 'cup-f-3-report', headline: '컵 경기', body: '컵 경기입니다.',
        visualMeta: { kind: 'press_night', leftLabel: c.club, rightLabel: c.opp, scoreText: c.score },
      },
    ],
  });
  const atCup = { round: 3, leagueId: 'epl', fixtureId: 'f-3', userClubColor: '#123456', squad: [] as Player[] } as const;

  it('승부차기로 끝난 컵 경기는 무승부라고 쓰는 관계 기사를 내지 않는다', () => {
    const rivals = MATCHES.filter((c) => c.comp === 'cup' && composeRelationStory(new StoryDesk(), c, 'relation-cup-f-3') !== null);
    const told = rivals.map((story) => ({ story, feed: addCupRelationStory(feedOfCup(story), { ...atCup, desk: new StoryDesk(), story }) }));
    expect(told.filter((t) => t.story.result === 'D').length).toBeGreaterThan(0);
    expect(told.filter((t) => t.story.result === 'D' && t.feed.items.length > 1)).toEqual([]);
    const shown = told.filter((t) => t.feed.items.length > 1);
    expect(shown.length).toBeGreaterThan(0);
    for (const { story, feed } of shown) expect(feed.items.find((it) => it.id === 'relation-cup-f-3')?.visualMeta?.venue).toBe(story.venue);
  });

  it('옛 제자가 골키퍼나 수비수면 우리 골문에 슈팅하는 그림을 쓰지 않는다', () => {
    const wall = MATCHES.filter((c) => CUE_TESTS.ex_wall(c));
    const drawn = wall.map((c, i) => ({ c, picture: pictureOf(c, 'ex_wall', `w${i}`) }));
    const isBack = (name?: string) => (c: StoryContext) => c.exPlayers.some((e) => e.name === name && (e.isGk || e.positionWord === '수비수'));
    expect(drawn.some((d) => d.picture === null)).toBe(true);
    expect(drawn.filter((d) => d.picture && isBack(d.picture.foeName)(d.c))).toEqual([]);
    // no made-up keeper: the picture gets a name only when the match knows one
    expect(drawn.filter((d) => d.picture && d.picture.playerName !== d.c.keeper?.name)).toEqual([]);
  });

  it('경기에서 빛난 선수를 제목에 올린 라이벌 기사에 두 감독이 다투는 그림을 붙이지 않는다', () => {
    let named = 0;
    MATCHES.filter((c) => c.rivalry && c.rivalry.stage > 0 && c.hero).slice(0, 600).forEach((c, i) => {
      for (const e of RIVALRY_ARTICLES.filter((x) => (x.on === 'rival' || x.on === 'heated') && fitsMatch(x, c))) {
        const headline = e.headline(c);
        if (![c.hero!.name, ...c.goals.map((g) => g.name)].some((name) => headline.includes(name))) continue;
        named += 1;
        expect(pictureOf(c, e.on, `n${i}`, headline)?.kind).toBe('derby_flares');
      }
    });
    expect(named).toBeGreaterThan(50);
    const plain = MATCHES.find((c) => c.rivalry?.stage === 1)!;
    expect(Array.from({ length: 12 }, (_, i) => pictureOf(plain, 'heated', `p${i}`, '다시 만난 두 팀')?.kind)).toContain('touchline_feud');
  });

  it('조용했던 옛 제자가 막히는 그림은 우리가 한 골도 내주지 않은 경기의 공격수와 미드필더에게만 쓴다', () => {
    const quiet = MATCHES.filter((c) => CUE_TESTS.ex_quiet(c)).map((c, i) => ({ c, picture: pictureOf(c, 'ex_quiet', `x${i}`) }));
    const drawn = quiet.filter((d) => d.picture !== null);
    expect(drawn.length).toBeGreaterThan(0);
    for (const { c, picture } of drawn) {
      const ex = c.exPlayers.find((e) => e.name === picture!.foeName)!;
      expect([picture!.kind, c.them, ex.isGk]).toEqual(['ex_player_wall', 0, false]);
      expect(ex.positionWord).not.toBe('수비수');
      expect(ex.match!.minutes).toBeGreaterThanOrEqual(45);
    }
  });

  it('전화 답변 기사는 답한 태도와 물어본 신문에 맞는 그림과 제호를 쓴다', () => {
    const seen = new Set<string>();
    for (const [i, quote] of QUOTES.entries()) {
      const feed = addPhoneQuoteStory(createInitialNewsFeedState(), {
        desk: new StoryDesk(), quote: { id: `q${i}`, quote }, round: 5, competition: 'league', leagueId: 'epl', userClubName: quote.club, userClubColor: '#123456',
      });
      const item = feed.items[0];
      if (!item) continue;
      seen.add(`${quote.channel} ${quote.stance}`);
      const kind = quote.channel !== 'rival_manager' ? 'press_night' : quote.stance === 'bold' ? 'touchline_feud' : 'rivalry_tunnel';
      expect(item.visualMeta, `${quote.channel} ${quote.stance}`).toMatchObject({ kind, stance: quote.stance });
      expect(item.visualMeta?.pressName).toBe(quote.channel === 'press' ? quote.who : undefined);
      if (quote.channel === 'press') expect(item.sourceLabel).toBe(`${quote.who} · 감독 인터뷰`);
    }
    for (const want of ['rival_manager calm', 'rival_manager silent', 'rival_manager bold', 'press calm', 'former_player warm']) expect(seen).toContain(want);
  });
});

describe('v13.1.0 우리 팀 득점과 게시판의 기억', () => {
  const USER = 'user-club';
  type Action = Parameters<typeof gameReducer>[1];
  const run = (s: GameState, ...actions: Action[]) => actions.reduce((acc, a) => gameReducer(acc, a), s);
  const state = run(createInitialState(), { type: 'START_DRAFT' }, { type: 'AUTO_COMPLETE_DRAFT' }, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
  const season = state.season!;
  const forwards = [...state.starters, ...state.bench].filter((p): p is Player => p !== null && p.position !== 'GK');
  const [mate, newcomer] = forwards;
  const foes = season.clubs.filter((c) => c.id !== USER);
  const oldClub = foes[0];
  const line = (p: Player, goals: number, clubId = USER): PlayerSeasonStats =>
    ({
      playerId: p.id, playerName: p.name, teamId: clubId, teamName: clubId, teamShortName: 'T', teamPrimaryColor: '#123456', teamSecondaryColor: '#ffffff', isUserTeam: clubId === USER,
      position: p.position, mainPositions: p.mainPositions ?? [], ovr: p.ovr, appearances: 12, starts: 12, subAppearances: 0, minutesPlayed: 1080, goals, assists: 0, xgSum: 1,
      cleanSheets: 0, momCount: 0, ratingSum: 84, avgRating: 7, positionCounts: {}, isLegend: false,
    }) as PlayerSeasonStats;
  // fourteen goals this season, one of them for us
  const winter: PlayerSeasonStats = { ...line(newcomer, 14), clubStints: { [oldClub.id]: line(newcomer, 13, oldClub.id), [USER]: line(newcomer, 1) } as never };
  const allPlayerStats = { [mate.id]: line(mate, 6), [newcomer.id]: winter };

  const paramsOf = (round: number, over: Partial<GenerateRoundNewsParams> = {}): GenerateRoundNewsParams => ({
    prevFeed: undefined, seasonNumber: 1, round, totalRounds: season.totalRounds, competition: 'league', leagueId: 'epl', userClubName: state.userClub!.name,
    userClubPrimaryColor: '#123456', formation: '4-3-3', activeTactic: 'balanced', starters: state.starters, bench: state.bench, clubs: season.clubs, aiRosters: season.aiRosters,
    standings: season.standings.map((r, i) => ({ ...r, played: round, points: 60 + round * (over.seasonNumber ?? 1) - i })), transferWindows: season.transferWindows, completedWindows: [], allPlayerStats, otherLeagues: season.otherLeagues,
    lastUserMatch: {
      fixtureId: `fx${round}`, round, competition: 'league', homeTeamId: USER, awayTeamId: foes[(round + (over.seasonNumber ?? 1) * 5) % foes.length].id, homeGoals: round % 3, awayGoals: 1, homeXg: 1, awayXg: 1, homePossession: 50, homeShots: 10,
      awayShots: 10, homeShotsOnTarget: 5, awayShotsOnTarget: 5, homeTactic: 'balanced', awayTactic: 'balanced', homeFormation: '4-3-3', awayFormation: '4-3-3', homeTacticBonus: 0,
      awayTacticBonus: 0, events: [],
      playerRatings: forwards.slice(0, 10).map((p, i) => ({ playerId: p.id, name: p.name, teamId: USER, position: p.position, rating: 7, goals: 0, assists: 0, isMom: i === 0, minutesPlayed: 90 })),
      momPlayerId: mate.id, momPlayerName: mate.name, momRating: 7,
    } as unknown as MatchResult,
    ...over,
  });

  it('겨울에 온 선수가 예전 팀에서 넣은 골은 우리 팀 득점이 아니다', () => {
    const stories = buildRoundFillerStories('record', {
      round: 20, totalRounds: 38, standings: season.standings, userClubId: USER, userClubName: '우리 팀', allPlayerStats, isAt: () => true,
    }).filter((s) => s !== null);
    const ours = stories.find((s) => /팀 내 득점 1위/.test(s.headline));
    expect(ours?.headline).toContain(mate.name);
    expect(ours?.headline).toContain('6골');

    // nobody is top scorer when he has left, or when two have as many
    const quiet = { round: 20, totalRounds: 38, standings: season.standings, userClubId: USER, userClubName: '우리 팀' };
    for (const input of [{ ...quiet, allPlayerStats, isAt: (id: string) => id !== mate.id }, { ...quiet, allPlayerStats: { ...allPlayerStats, other: line(forwards[2], 6) } }]) {
      expect(buildRoundFillerStories('record', input).some((s) => s && /팀 내 득점 1위/.test(s.headline))).toBe(false);
    }

    const lines: string[] = [];
    for (let round = 14; round <= 38; round += 1) {
      const feed = generateRoundNewsFeed(paramsOf(round));
      for (const it of feed.items) lines.push(it.headline, it.body, it.spoilerTag ?? '', ...(it.comments ?? []).map((x) => x.text));
      for (const p of feed.communityPosts ?? []) lines.push(p.title, p.body, ...p.comments.map((x) => x.text));
    }
    expect(lines.filter((l) => l.includes(newcomer.name) && /팀 내|팀에서|우리 골|팀 득점/.test(l))).toEqual([]);
  });

  it('게시판 글의 자리는 저장된 두 글자에 들어가고 서로 겹치지 않는다', () => {
    const ids = COMMUNITY_SHELVES.flatMap((shelf) => shelf.map((t) => t.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(Math.max(...COMMUNITY_SHELVES.map((shelf) => shelf.length))).toBeLessThanOrEqual(COMMUNITY_SHELF_SIZE);
    // the last three places of the bank mark the seasons
    expect(COMMUNITY_SHELVES.length * COMMUNITY_SHELF_SIZE).toBeLessThan(36 * 36 - 3);
  });

  it('게시판 글은 한 시즌에 두 번 나오지 않고, 다음 시즌에도 같은 제목으로 돌아오지 않는다', () => {
    let deck: Record<string, string> | undefined;
    const titles: string[] = [];
    const ids: string[][] = [];
    for (const seasonNumber of [1, 2, 3]) {
      let feed: SeasonNewsFeedState | undefined;
      const mine: string[] = [];
      for (let round = 1; round <= 38; round += 1) {
        const desk = new StoryDesk(deck);
        const seen = new Set(feed?.communityPosts?.map((p) => p.id));
        feed = generateRoundNewsFeed(paramsOf(round, { seasonNumber, prevFeed: feed, story: { desk, match: null, preview: null, quotes: [] } }));
        deck = desk.save() ?? deck;
        for (const p of feed.communityPosts ?? []) {
          if (seen.has(p.id) || !p.templateId || !COMMUNITY_SHELVES.some((shelf) => shelf.some((t) => t.id === p.templateId))) continue;
          mine.push(p.templateId);
          titles.push(p.title);
        }
      }
      ids.push(mine);
    }
    expect(ids[0].length).toBeGreaterThan(20);
    for (const mine of ids) expect(mine.filter((id, i) => mine.indexOf(id) !== i)).toEqual([]);
    expect(titles.filter((t, i) => titles.indexOf(t) !== i)).toEqual([]);
    expect(deck![COMMUNITY_BANK].length).toBeLessThan(700);
  });
});

describe('v13.1.0 lint rules from the third reading', () => {
  const goal = (name: string, minute: number, ownGoal?: true) => ({ name, minute, ...(ownGoal ? { ownGoal } : {}) });
  const facts = { club: '우리', opp: '첼시', comp: 'league', stage: '20라운드', round: 20, left: 18, size: 20, score: '1 - 3', us: 1, them: 3, result: 'L', goals: [goal('이강인', 30)], oppGoals: [goal('콜 파머', 10), goal('김민재', 48, true), goal('콜 파머', 70)], redUs: [], redThem: [], exPlayers: [] };
  const memory = { kind: 'ko_loss', when: '지난 시즌', stage: 'FA컵 8강', score: '0 - 1', sinceW: 1, sinceL: 0, met: 0 };
  const rivalry = { p: 5, w: 1, d: 0, l: 4, gf: 5, ga: 9, streak: -1, stage: 2, koWon: 0, koLost: 0, duels: { title: 0, top4: 0, relegation: 0 } };
  const isClean = (text: string, more: object = {}, kind: LintKind = 'article') => lintText(text, { ...facts, ...more } as unknown as Partial<StoryContext>, kind).length === 0;

  it.each<[string, string, object, object]>([
    ['승점을 벌려야 할 상대에게 거꾸로 3점을 줬습니다.', 'their place before the match', { gapBefore: -4 }, { gapBefore: 2 }],
    ['승점을 좁혀야 할 상대에게 거꾸로 3점을 줬습니다.', 'their place before the match', { gapBefore: 0 }, { gapBefore: -1 }],
    ['한 번은 갚고 또 빚졌습니다.', 'a defeat since the revenge', { rivalry: { ...rivalry, memory: { ...memory, sinceL: 1 } } }, { rivalry: { ...rivalry, memory } }],
    ['지난 시즌 FA컵 8강에서 만난 뒤로도 승자는 바뀌지 않았습니다.', 'matches in between', { rivalry: { ...rivalry, memory: { ...memory, met: 2 } } }, { rivalry: { ...rivalry, memory } }],
    ['이번 승리로 트로피가 돌아오지는 않습니다.', 'a cup that has come home', { result: 'W', rivalry: { ...rivalry, memory: { ...memory, cupHome: true } } }, { result: 'W', rivalry: { ...rivalry, memory } }],
    ['챔피언스리그로 가는 네 자리를 함께 노리는 팀입니다.', 'the leader', { rank: 5, oppRank: 1 }, { rank: 5, oppRank: 4 }],
    ['순위표에서도 가까이 있는 라이벌입니다.', 'far apart', { rank: 5, oppRank: 12, rivalry }, { rank: 5, oppRank: 6, rivalry }],
    ['우리의 지금 순위는 12위입니다.', 'a final table', { rank: 12, left: 0 }, { rank: 12 }],
    ['우리는 이번 시즌 리그에서 아직 한 번도 지지 않았습니다.', 'a league defeat in September', { result: 'D', score: '0 - 0', us: 0, them: 0, goals: [], oppGoals: [], unbeatenRun: 12 }, { result: 'D', score: '0 - 0', us: 0, them: 0, goals: [], oppGoals: [], unbeatenRun: 20 }],
    ['쫓아가야 할 팀이 열 명이 됐습니다.', 'four goals down', { redUs: [goal('김민재', 80)], score: '0 - 4', us: 0, them: 4, goals: [], oppGoals: [1, 2, 3, 4].map((m) => goal('콜 파머', m)) }, { redUs: [goal('김민재', 80)] }],
  ])('%s is refused for %s', (text, _why, wrong, right) => {
    expect(isClean(text, right)).toBe(true);
    expect(isClean(text, wrong)).toBe(false);
  });

  it('calls all of them all of them', () => {
    expect(isClean('두 팀은 5번 만났고 그중 5번을 첼시가 이겼습니다.')).toBe(false);
    expect(isClean('두 팀은 5번 만났고 그중 4번을 첼시가 이겼습니다.')).toBe(true);
    expect(isClean('두 팀은 5번 만났고 5번 다 첼시가 이겼습니다.')).toBe(true);
  });

  it('counts an own goal for nobody', () => {
    expect(isClean('첼시는 세 골을 넣었습니다.')).toBe(false);
    expect(isClean('첼시는 10분, 48분에 골을 넣었습니다.')).toBe(false);
    expect(isClean('첼시의 골은 10분, 48분에 나왔습니다.')).toBe(false);
    expect(isClean('첼시는 10분, 70분에 골을 넣었습니다.')).toBe(true);
    expect(isClean('실점은 10분, 48분, 70분에 나왔습니다.')).toBe(true);
  });

  it('knows what a first leg asks for, and that only the league is over', () => {
    const first = { comp: 'ucl', stage: 'UCL 16강 1차전', ko: { stage: 'r16', round: 'UCL 16강', next: '8강', leg: 1, state: 'won1', extraTime: false }, result: 'W', score: '3 - 1', us: 3, them: 1, goals: facts.oppGoals.map((g) => goal('이강인', g.minute)), oppGoals: facts.goals };
    expect(isClean('2차전에서는 비기기만 해도 8강입니다.', first)).toBe(false);
    expect(isClean('2차전은 1골 차로 져도 8강입니다.', first)).toBe(true);
    expect(isClean('2차전은 2골 차로 져도 8강입니다.', { ...first })).toBe(false);
    expect(isClean('일정을 모두 마친 팀입니다.', { left: 0 })).toBe(false);
    expect(isClean('리그 일정을 모두 마친 팀입니다.', { left: 0 })).toBe(true);
  });
});

describe('v13.1.0 문장이 말하는 경기 전과 경기 뒤가 모두 맞다', () => {
  const goal = (name: string, minute: number) => ({ name, minute });
  const byId = new Map(Object.values(BANKS).flatMap((bank) => bank.map((e) => [e.id, e] as const)));
  const isTrue = (id: string, c: StoryContext | StoryPreview): boolean => fitsEntry(byId.get(id)!, c);
  /** Headline and body, or the one line of a closer */
  const read = (id: string, c: StoryContext | StoryPreview): string[] =>
    render(byId.get(id)!, c).filter(([kind]) => kind !== 'comment').map(([, text]) => text);
  /** A league match nobody has a story about, with goals that make the score */
  const match = (us: number, them: number, more: Partial<StoryContext> = {}): StoryContext => ({
    ...MATCHES.find((c) => c.comp === 'league')!,
    club: '우리', manager: '김민수 감독', opp: '첼시', stage: '20라운드', round: 20, left: 18, size: 20, venue: 'home',
    score: `${us} - ${them}`, us, them, result: us > them ? 'W' : us < them ? 'L' : 'D',
    rank: 9, oppRank: 8, points: 30, climbed: 0, title: 'gone',
    winRun: 0, unbeatenRun: 0, lossRun: 0, winlessRun: 0,
    goals: Array.from({ length: us }, (_, i) => goal('이강인', 50 + i * 5)),
    oppGoals: Array.from({ length: them }, (_, i) => goal('콜 파머', 52 + i * 5)),
    halfLead: 0, ledBy: Math.max(0, us - them), trailedBy: Math.max(0, them - us),
    late: undefined, lateLoss: undefined, lateLevel: undefined, lateLevelled: undefined, hat: undefined, brace: undefined, quick: undefined, keeper: undefined, hero: undefined,
    firstGoal: undefined, debut: undefined, upset: undefined, before: undefined, duel: undefined, ko: undefined, ended: undefined, nextUp: undefined, rivalry: undefined, pledge: undefined, pressWord: undefined,
    redUs: [], redThem: [], exPlayers: [],
    ...more,
  });
  const rivalry = { manager: '티아구 모타 감독', label: '라이벌', stage: 2, p: 5, w: 2, d: 0, l: 3, gf: 6, ga: 8, streak: 0, koWon: 0, koLost: 0, duels: { title: 0, top4: 0, relegation: 0 } } as unknown as NonNullable<StoryContext['rivalry']>;
  const cupDay = { when: '이번 시즌', stage: 'FA컵 8강', score: '2 - 0', result: 'W', sinceW: 0, sinceL: 0, met: 0 } as const;
  const withRivalry = (more: object): Partial<StoryContext> => ({ rivalry: { ...rivalry, ...more } as StoryContext['rivalry'] });

  it.each<[string, Partial<StoryContext>, Partial<StoryContext>]>([
    ['우리가 이 대진에서 넣은 골은 5골, 내준 골은 7골입니다. 이번 경기가 그 차이를 더 벌렸습니다.', match(0, 2, withRivalry({ gf: 5, ga: 7 })), match(0, 1, withRivalry({ gf: 5, ga: 7 }))],
    ['이번 경기로 골 수에서도 뒤지게 됐습니다.', match(0, 1, withRivalry({ gf: 5, ga: 7 })), match(0, 2, withRivalry({ gf: 5, ga: 7 }))],
    ['뒤지던 전적을 맞췄습니다.', match(1, 1, withRivalry({ w: 2, d: 1, l: 2 })), match(1, 0, withRivalry({ w: 2, d: 1, l: 2 }))],
    ['뒤지던 전적을 맞췄습니다. 첼시와 2승 2패입니다.', match(1, 0, withRivalry({ w: 2, d: 1, l: 2 })), match(1, 0, withRivalry({ p: 4, w: 2, d: 0, l: 2 }))],
    ['떨어뜨렸던 첼시는 아직 우리를 이기지 못했습니다.', match(1, 0, withRivalry({ l: 1 })), match(1, 0, withRivalry({ l: 0 }))],
    ['떨어뜨렸던 첼시는 아직 우리를 이기지 못했습니다.', match(1, 0, withRivalry({ l: 0, koLost: 1 })), match(1, 0, withRivalry({ l: 0 }))],
    ['컵 탈락 뒤로 첼시는 우리를 한 번도 못 이겼습니다.', match(1, 0, withRivalry({ memory: { ...cupDay, kind: 'ko_win', sinceL: 1 } })), match(1, 0, withRivalry({ memory: { ...cupDay, kind: 'ko_win' } }))],
    ['첼시에 할 말이 하나 더 쌓였습니다.', match(0, 1, withRivalry({ p: 1, w: 0, l: 1 })), match(0, 1, withRivalry({ p: 2, w: 0, l: 2 }))],
    ['신경 쓰이던 첼시에 결국 졌습니다.', match(0, 1, withRivalry({ p: 1, w: 0, l: 1 })), match(0, 1, withRivalry({ p: 2, w: 0, l: 2 }))],
    ['컵에서는 웃고 리그에서는 고개를 숙였습니다.', match(1, 0, { before: { when: '이번 시즌', stage: '3라운드', score: '0 - 1', result: 'L' } as StoryContext['before'] }), match(1, 0)],
    ['컵에 이어 리그에서도 막혔습니다.', match(0, 1, { before: { when: '이번 시즌', stage: '3라운드', score: '1 - 0', result: 'W' } as StoryContext['before'] }), match(0, 1)],
    ['지고도 맨 윗자리는 지켰습니다.', match(0, 1, { rank: 1, climbed: 1 }), match(0, 1, { rank: 1, climbed: 0 })],
    ['이강인이 80분에 세 번째 골을 넣었습니다.', match(4, 0, { hat: { name: '이강인', goals: 4, minutes: [50, 55, 60, 65] }, goals: [50, 60, 80, 85].map((m) => goal('이강인', m)) }), match(3, 0, { hat: { name: '이강인', goals: 3, minutes: [50, 60, 80] }, goals: [50, 60, 80].map((m) => goal('이강인', m)) })],
  ])('%s', (text, wrong, right) => {
    expect(lintText(text, right, 'article')).toEqual([]);
    expect(lintText(text, wrong, 'article')).not.toEqual([]);
  });

  it('비긴 경기가 있는 전적은 어느 문장에서든 무승부까지 적는다', () => {
    const drawn = match(1, 0, withRivalry({ w: 2, d: 1, l: 2 }));
    expect(lintText('첼시와는 2승 2패', drawn, 'comment')).not.toEqual([]);
    expect(lintText('첼시와는 2승 1무 2패', drawn, 'comment')).toEqual([]);
    expect(lintText('이번 시즌 첼시와의 리그 맞대결은 2승 2패입니다.', drawn, 'article')).toEqual([]);
    expect(read('rv-rival-8', drawn)[0]).toContain('2승 1무 2패');
    const { score: _score, result: _result, ...ahead } = drawn;
    expect(lintText('첼시와의 전적은 2승 2패입니다.', ahead, 'article')).not.toEqual([]);
    expect(lintText('첼시는 아직 우리를 이겨 본 적이 없다', ahead, 'headline')).not.toEqual([]);
    expect(lintText('첼시는 아직 우리를 이겨 본 적이 없다', { ...ahead, ...withRivalry({ l: 0 }) }, 'headline')).toEqual([]);
    expect(read('rv-rival-8', match(1, 0, withRivalry({ p: 4, w: 2, d: 0, l: 2 })))[0]).toContain('2승 2패');
  });

  it('골 수에서 뒤지던 상대에게 졌을 때만 차이를 더 벌렸다고 쓴다', () => {
    const behind = match(0, 1, withRivalry({ streak: -2, gf: 5, ga: 7 }));
    const turned = match(0, 3, withRivalry({ streak: -2, gf: 5, ga: 7 }));
    expect(read('rv-rival-3', behind)[1]).toContain('차이를 더 벌렸습니다');
    expect(read('rv-rival-3', turned)[1]).toContain('골 수에서도 뒤지게 됐습니다');
  });

  it('우리를 이긴 적이 있는 팀에는 아직 이기지 못했다고 쓰지 않는다', () => {
    const since = { memory: { ...cupDay, kind: 'ko_win', sinceW: 1, met: 1 } };
    expect(read('rv-rival-32', match(1, 0, withRivalry({ ...since, l: 0 })))[0]).toContain('아직 우리를 이기지 못했다');
    for (const lost of [{ l: 2 }, { l: 0, koLost: 1 }]) {
      const [headline] = read('rv-rival-32', match(1, 0, withRivalry({ ...since, ...lost })));
      expect(headline).not.toContain('아직');
      expect(headline).toContain('탈락 뒤로 첼시는 우리를 한 번도 못 이겼다');
    }
  });

  it('첫 만남에는 쌓인 일이 없고, 첫 골이 결승골인 경기는 그렇게 쓴다', () => {
    const met = (us: number, them: number, p: number) => match(us, them, withRivalry({ stage: 1, p, w: us > them ? p : 0, d: us === them ? p : 0, l: us < them ? p : 0 }));
    for (const [id, us, them] of [['rv-heated-30', 0, 1], ['rv-heated-47', 1, 0], ['rv-heated-48', 1, 1], ['rv-heated-49', 0, 1]] as const) {
      expect([isTrue(id, met(us, them, 1)), isTrue(id, met(us, them, 2))], id).toEqual([false, true]);
    }
    expect(read('rv-rival-49', match(0, 1, withRivalry({})))[1]).toContain('골 하나로 승부가 갈렸습니다');
    expect(read('rv-rival-49', match(0, 2, withRivalry({})))[1]).toContain('첫 실점');
    const cupLoss = withRivalry({ stage: 1, memory: { ...cupDay, kind: 'ko_loss', score: '0 - 2', result: 'L' } });
    expect(isTrue('rv-heated-32', match(1, 0, cupLoss))).toBe(true);
    expect(isTrue('rv-heated-32', match(1, 0, { ...cupLoss, before: { when: '이번 시즌', stage: '3라운드', score: '0 - 1', result: 'L' } as StoryContext['before'] }))).toBe(false);
  });

  it('네 골을 넣은 선수를 세 번째 골로만 말하지 않는다', () => {
    const four = match(4, 1, { hat: { name: '이강인', goals: 4, minutes: [50, 55, 60, 65] } });
    const articles = WIN_ARTICLES.filter((e) => e.on === 'hat' && fitsMatch(e, four));
    expect(articles.length).toBeGreaterThan(2);
    for (const e of articles) {
      const text = `${e.headline(four)} ${e.body(four)}`;
      expect(/세 번째 골/.test(text) || (/해트트릭/.test(text) && !/(?:4|네) ?골|50분.*55분.*60분.*65분/.test(text)), text).toBe(false);
    }
    expect(isTrue('wa-hat-7', match(3, 0, { hat: { name: '이강인', goals: 3, minutes: [50, 55, 60] } }))).toBe(true);
  });

  it('한 골 차로 뒤집은 경기만 0점이 될 뻔했고, 4위 싸움 예고는 상대의 진짜 순위를 부른다', () => {
    expect(isTrue('wa-comeback-10', match(2, 1, { trailedBy: 1, goals: [goal('이강인', 60), goal('이강인', 70)], oppGoals: [goal('콜 파머', 10)] }))).toBe(true);
    expect(isTrue('wa-comeback-10', match(4, 1, { trailedBy: 1, oppGoals: [goal('콜 파머', 10)] }))).toBe(false);
    const ahead = PREVIEWS.filter((c) => isTrue('pv-duel-top4-2', c));
    expect(ahead.length).toBeGreaterThan(5);
    for (const c of ahead) {
      const [headline] = read('pv-duel-top4-2', c);
      expect(headline).toContain(c.oppRank === 1 ? '선두' : c.oppRank <= 4 ? `올려다본 ${c.oppRank}위` : '4위 자리를 함께 노리는');
    }
  });

  it('마무리 문장은 강등권 밖까지의 거리를 숫자로 대고, 후반 실점은 우리 팀 이야기로 쓴다', () => {
    const low = MATCHES.filter((c) => isTrue('cl-any-100', c)).slice(0, 20);
    expect(low.length).toBeGreaterThan(0);
    for (const c of low) expect(read('cl-any-100', c)[0]).toContain(`승점 ${-c.dropGap!}점`);
    const late = MATCHES.find((c) => isTrue('cl-loss-24', c))!;
    expect(read('cl-loss-24', late)[0]).toMatch(/후반에만 .+ 골을 내줬습니다/);
  });

  it('다섯 골 차 이상으로 진 리그 페이즈 마지막 밤은 스코어부터 말한다', () => {
    expect(ROUTED.length).toBeGreaterThan(20);
    ROUTED.forEach((c, i) => {
      const made = composeMatchReport(new StoryDesk(), c, `f${i}`)!;
      expect(made.body.split('. ')[0]).toContain(c.score.replace(/ /g, ''));
    });
  });

  it('길었던 리그 기록이 끝난 날은 결과마다 그 이야기를 쓴 기사가 있다', () => {
    const told = (c: StoryContext) => [...WIN_ARTICLES, ...NON_WIN_ARTICLES].filter((e) => e.on === 'run_end' && fitsMatch(e, c));
    const nights = [
      match(1, 0, { ended: { winless: 7 } }),
      match(1, 0, { ended: { winless: 5, losses: 5 } }),
      match(1, 0, { ended: { winless: 19 } }),
      match(1, 1, { ended: { losses: 4 } }),
      match(0, 1, { ended: { unbeaten: 9 } }),
      match(0, 1, { ended: { unbeaten: 19, wins: 6 } }),
      match(0, 1, { ended: { unbeaten: 5, wins: 5 } }),
    ];
    for (const c of nights) {
      const articles = told(c);
      expect(articles.length, `${c.result} ${JSON.stringify(c.ended)}`).toBeGreaterThanOrEqual(2);
      for (const e of articles) {
        for (const [kind, text] of [['headline', e.headline(c)], ['article', e.body(c)]] as const) expect(lintText(text, c, kind), text).toEqual([]);
        expect(`${e.headline(c)} ${e.body(c)}`).toContain('리그');
      }
    }
    // a season without a win so far has no round to go back to, and a first defeat is told as one
    const [firstWin, firstLoss] = [nights[2], nights[5]];
    expect(told(firstWin).some((e) => e.headline(firstWin).includes('첫 승'))).toBe(true);
    expect(told(firstWin).some((e) => e.body(firstWin).includes('마지막 리그 승리'))).toBe(false);
    expect(told(firstLoss).some((e) => e.headline(firstLoss).includes('첫 패배'))).toBe(true);
    expect(told(nights[4]).some((e) => e.headline(nights[4]).includes('첫 패배'))).toBe(false);
  });

  it('기자에게 한 큰소리는 따옴표 안에 그대로, 라이벌이 아닌 상대라도 결과에 맞게 돌아온다', () => {
    const pressWord = '이기면 됩니다. 다른 방법은 없습니다.';
    for (const [us, them, count] of [[2, 0, 2], [0, 2, 2], [1, 1, 1]] as const) {
      const c = match(us, them, { pressWord });
      const articles = RIVALRY_ARTICLES.filter((e) => e.on === 'press_word' && fitsMatch(e, c));
      expect(articles).toHaveLength(count);
      for (const e of articles) {
        expect(e.body(c)).toContain(`“${pressWord}”`);
        expect(lintText(e.body(c), c, 'article'), e.body(c)).toEqual([]);
        expect(lintText(e.headline(c), c, 'headline'), e.headline(c)).toEqual([]);
      }
      expect(articles.some((e) => fitsMatch(e, match(us, them)))).toBe(false);
    }
  });
});
