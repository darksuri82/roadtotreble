import { RIVALRY_MATCH_LABEL } from './rivalryEngine';
import { EUROPE_ARTICLES } from '../data/news/europeArticles';
import { MATCH_CLOSERS } from '../data/news/closers';
import { CUE_TESTS, exOf, fitsMatch, isPlayoffInReach, isSpotlessRound, tight } from '../data/news/cues';
import { ANALYST_COMMENTS, FAN_COMMENTS, MEME_COMMENTS, RIVAL_COMMENTS } from '../data/news/matchComments';
import { MATCH_POSTS } from '../data/news/matchPosts';
import { NON_WIN_ARTICLES } from '../data/news/nonWinArticles';
import { PREVIEW_ARTICLES } from '../data/news/previewArticles';
import { QUOTE_ARTICLES } from '../data/news/quoteArticles';
import { QUOTE_POSTS } from '../data/news/quotePosts';
import { RIVALRY_ARTICLES } from '../data/news/rivalryArticles';
import { SPECIAL_POSTS } from '../data/news/specialPosts';
import { WIN_ARTICLES } from '../data/news/winArticles';
import type { CommunityBoardTag, NewsHeroVisualKind } from '../types/dynasty';
import type {
  MatchArticle,
  MatchComment,
  MatchPost,
  StoryContext,
  StoryCue,
  StoryPreview,
  StoryQuote,
  StoryVoice,
} from '../types/storyContext';

/**
 * v13.1.0 the desk that hands out the lines of `src/data/news`. It remembers every line of a run, so a sentence comes
 * back only when nothing unused is true for the match, and then the one used longest ago.
 */
export function deskHash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const POSITION_CHARS = 2;
/** The first use of a bank in a season leaves this mark minus the season's number in its list; no bank is that long */
const SEASON_MARK = 36 ** POSITION_CHARS;
const FIRST_MARK = SEASON_MARK - 9;
/** One or two lines of a bank go into a round, so this is well over ten rounds */
const LINE_REST = 40;
const QUOTE_REST = 8;
/** How many lines are read to find one without yesterday's prop before the first true one is taken */
const PICKY_TRIES = 12;
/** A report that was read may return once this many others of its bank came after it: about half a season */
const REPORT_REST = 10;

/* ------------------------------------------------------------------------------ what a page has told */

/** Things a joke is built around: the second one on a page reads like the same joke again */
const PROPS: ReadonlyArray<readonly [string, string]> = [
  ['치킨', '치킨|통닭|닭다리'],
  ['라면', '라면'],
  ['밥', '밥|반찬|도시락'],
  ['커피', '커피|카페|아메리카노'],
  ['회사', '회사|출근|퇴근|연차|부장|팀장|월급|야근|직장'],
  ['택배', '택배|반품|반송'],
  ['비번', '비밀번호|비번'],
  ['냉장고', '냉장고|냉동실'],
  ['단톡방', '단톡|톡방'],
  ['소개팅', '소개팅|상견례|맞선'],
  ['엄마', '엄마|어머니|어머님'],
  ['아버지', '아버지|아빠'],
  ['할머니', '할머니|할아버지'],
  ['캐리어', '캐리어|여행 가방'],
  ['손톱', '손톱'],
  ['리모컨', '리모컨|건전지'],
  ['심장', '심장|청심환|심박'],
  ['버스', '버스|막차|정류장'],
  ['지하철', '지하철'],
  ['택시', '택시'],
  ['엘리베이터', '엘리베이터'],
  ['소파', '소파'],
  ['이불', '이불'],
  ['계산기', '계산기'],
  ['지갑', '지갑|통장|적금'],
  ['영수증', '영수증|환불'],
  ['편의점', '편의점|삼각김밥'],
  ['술', '맥주|소주|막걸리|안주'],
  ['신발', '신발|양말|슬리퍼|운동화'],
  ['화장실', '화장실'],
  ['알람', '알람|자명종'],
  ['케이크', '케이크'],
  ['강아지', '강아지|고양이'],
  ['산책', '산책|베란다'],
  ['시험', '시험|답안지|숙제|수능'],
  ['면접', '면접|이력서'],
  ['달력', '달력'],
  ['화분', '화분'],
  ['우산', '우산'],
  ['붕어빵', '붕어빵|호두과자|어묵'],
  ['피자', '피자|족발|삼겹살'],
  ['귤', '귤'],
  ['자석', '자석'],
  ['빨래', '빨래|세탁'],
  ['목욕탕', '목욕탕|찜질|사우나'],
  ['조기축구', '조기축구'],
  ['조카', '조카'],
  ['현관', '현관'],
  ['양치', '양치|칫솔'],
  ['와이파이', '와이파이'],
  ['보험', '보험'],
  ['설거지', '설거지'],
  ['분리수거', '분리수거|재활용'],
  ['등산', '등산|하산'],
  ['헬스장', '헬스장|헬스|덤벨'],
  ['중고 거래', '당근|중고|판매|팝니다|네고'],
  ['노래방', '노래방'],
  ['운전면허', '운전면허|주차|내비'],
  ['조별 과제', '조별 과제|팀플'],
  ['치과', '치과'],
  ['이사', '이삿짐|이사'],
  ['캠핑', '캠핑|텐트'],
  ['미용실', '미용실|이발'],
  ['군대', '군대|전역|입대'],
  ['시계', '시계'],
  ['할부', '할부|일시불|카드값'],
  ['월세', '월세|전세'],
  ['뷔페', '뷔페|접시'],
  ['쿠션', '쿠션|방석|베개'],
  ['배터리', '배터리|충전기'],
  ['장갑', '장갑'],
  ['의자', '의자'],
  ['캡처', '캡처|스크린샷'],
  ['이웃집', '옆집|윗집|아랫집'],
  ['경비 아저씨', '경비 아저씨'],
  ['동생', '동생'],
  ['삼촌', '삼촌|고모|사촌'],
  ['낮잠', '낮잠'],
  ['손가락', '손가락|발가락|발톱'],
  ['챔스 노래', '챔스 노래|챔스 음악'],
  ['앞자리', '앞자리'],
  ['포스트잇', '포스트잇'],
  ['형광펜', '형광펜'],
  ['매점', '매점|핫도그|콜라'],
  ['팝콘', '팝콘'],
  ['국밥', '국밥|순댓국|해장국'],
  ['번역기', '번역기'],
  ['시차', '시차'],
  ['매치볼', '매치볼'],
  ['자동완성', '자동완성|검색창'],
  ['이모티콘', '이모티콘'],
  ['배달', '배달'],
  ['병원', '병원|한의원|간호사|혈압'],
  ['선생님', '선생님|교과서'],
  ['표값', '표값'],
  ['찬장', '찬장'],
  ['결재', '결재'],
  ['출석', '출석'],
  ['인주', '인주'],
  ['목도리', '목도리'],
  ['읽힌 전술', '다 읽힘|다 읽는 거|한 번 비틀자|플랜 B'],
  ['풍선', '풍선'],
  ['볼링', '볼링'],
  ['퍼즐', '퍼즐'],
  ['스티커', '스티커'],
  ['안경', '안경'],
  ['전광판', '전광판'],
  ['품절', '품절|재입고'],
  ['자전거', '자전거'],
  ['층간소음', '층간소음'],
];
const PROP_WORDS = new Map(PROPS.flatMap(([prop, words]) => words.split('|').map((word) => [word, prop] as const)));
const PROP_TEST = new RegExp([...PROP_WORDS.keys()].sort((a, b) => b.length - a.length).join('|'), 'g');

export function propsIn(text: string): string[] {
  return (text.match(PROP_TEST) ?? []).map((word) => PROP_WORDS.get(word)!);
}

/** Kinds of numbers a comment quotes; the same number of the same kind is the same fact */
const FACT_KINDS: ReadonlyArray<readonly [string, RegExp]> = [
  ['run', /(\d+)(?:연승|연패|경기째|경기 (?:연속|동안|내내|무패|무승|못|안|만(?=에|의))|번 (?:연속|내리|잇달아))/g],
  ['rank', /(\d+)위/g],
  ['gap', /승점(?:은|이)? ?(?:차(?:는|가|이)? ?)?(\d+)점|(\d+)점 차/g],
  ['shots', /(?:슈팅|슛)[^\d.,!?]{0,8}(\d+)|(\d+)(?:개|번|대)?[^\d.,!?]{0,6}(?:슈팅|슛)/g],
  ['saves', /(?:선방|세이브)[^\d.,!?]{0,4}(\d+)|(\d+)(?:개|번)?[^\d.,!?]{0,10}(?:선방|막|세이브|안겨)/g],
  ['ball', /(\d+)(?:%|퍼센트)/g],
  // the goals of all meetings, ours and theirs
  ['scored', /(?:넣은 (?:골|게)|득점)(?:은|이)?(?: 통산)? (\d+)|(\d+)골(?:을)? 넣고/g],
  ['conceded', /(?:내준 골|먹은 게|실점)(?:은|이)? (\d+)|(\d+)골(?:을)? (?:내줬|먹)/g],
  ['record', /(\d+승 ?(?:\d+무 ?)?\d+패|\d+승 ?\d+무|\d+무 ?\d+패)|전적[은이] (?:이제 )?(\d+[승무패])(?! ?\d)/g],
];
/** '3승 0무 1패' and '3승 1패' are one record: a part nobody names is 0 */
const evenRecord = (record: string): string => (record.match(/\d+[승무패]/g) ?? []).filter((part) => !part.startsWith('0')).join(' ');
/** What two clubs have done to each other so far is told once on a page */
const BETWEEN_CLUBS = /^(?:record|scored|conceded) /;

/** A round of the past that a text goes back to */
const EARLIER = /\d+라운드(?=에|엔|를|의 .{1,14}전|,| \d+-)/g;

export function factsIn(text: string): string[] {
  if (!/\d/.test(text)) return [];
  return FACT_KINDS.flatMap(([kind, test]) =>
    [...text.matchAll(test)].map((m) => `${kind} ${kind === 'record' ? evenRecord(m[1] ?? m[2]) : (m[1] ?? m[2])}`),
  );
}

/** Shorter sentences ('이건 진짜다') may well be said twice */
const SAME_SENTENCE = 12;
const bare = (text: string): string => text.replace(/^ㄴ /, '').replace(/[\s.,!?…~ㅋㅎㅠㅜ"“”']+/g, ' ').trim();

/** What a reader would notice when it stands on a page twice: the whole text and each of its longer sentences */
function sayingsIn(text: string): string[] {
  const parts = text.split(/[.!?…]+\s+/).filter((part) => part.length >= SAME_SENTENCE).map(bare);
  const whole = bare(text);
  return whole === '' || parts.includes(whole) ? parts : [whole, ...parts];
}

/** Entries that make the same joke, or read out the same numbers, without a noun in common */
const SAME_JOKES: ReadonlyArray<readonly string[]> = [
  ['sp-europe-8', 'cf-win-11', 'ca-narrow-2', 'mp-win-11'],
  ['ca-europe-5', 'sp-europe-9'],
  ['cm-late_levelled-3', 'mp-late_levelled-1'],
  ['cf-win-1', 'mp-win-1'],
  ['cf-win-15', 'cr-rout-7', 'mp-win-10'],
  ['cm-two_up-6', 'mp-win-16'],
  ['cf-two_up-2', 'uh-18'],
  ['cm-rout-4', 'cf-rout-10', 'mp-rout-8', 'mp-rout-10'],
  ['cf-rout-2', 'mp-late-5'],
  ['cf-hat-1', 'cm-hat-2', 'mp-hat-1', 'ca-hat-1', 'wa-hat-1', 'wa-hat-2'],
  ['cf-hat-4', 'mp-hat-4'],
  ['cf-win_run-1', 'cf-upset_for-2', 'mp-win_run-1'],
  ['cf-clean-1', 'cm-clean-2', 'mp-clean-3'],
  ['cf-late-2', 'mp-late-3'],
  ['cf-europe-8', 'mp-europe-1'],
  ['cm-goalless-3', 'cf-goalless-14', 'mp-goalless-5'],
  ['cf-goalless-3', 'cm-goalless-2', 'mp-goalless-1'],
  ['cf-goalless-4', 'mp-goalless-2'],
  ['cf-score_draw-12', 'mp-score_draw-2', 'mp-score_draw-10'],
  ['cf-goal_fest-1', 'mp-goal_fest-1'],
  ['cm-late_levelled-1', 'mp-late_levelled-3'],
  ['cf-heavy_loss-2', 'cf-heavy_loss-9', 'cf-heavy_loss-17', 'mp-heavy_loss-1', 'mp-heavy_loss-9'],
  ['cm-loss-16', 'mp-heavy_loss-6'],
  ['cf-loss_run-2', 'mp-loss_run-1'],
  ['cf-loss_run-5', 'mp-loss_run-3'],
  ['cf-loss_run-7', 'mp-late_loss-1'],
  ['cf-winless-2', 'mp-winless-1'],
  ['cf-winless-3', 'mp-winless-5'],
  ['cf-loss-5', 'mp-loss-10'],
  ['ca-loss-12', 'ca-heavy_loss-1', 'mp-loss-17'],
  ['ca-loss-3', 'mp-loss-19'],
  ['cm-loss-9', 'cf-close_loss-7', 'cf-close_loss-16', 'mp-loss-23'],
  ['cm-close_loss-4', 'mp-close_loss-1'],
  ['cm-close_loss-1', 'mp-late_loss-2'],
  ['ls-12', 'ta-2'],
  ['cf-loss-12', 'sp-duel-9'],
  ['cf-heavy_loss-10', 'ca-heavy_loss-5'],
  ['cf-clean-4', 'ca-clean-3'],
  ['cf-winless-8', 'cm-winless-1', 'cm-winless-3'],
  ['cf-winless-10', 'mp-winless-1'],
  ['ca-winless-2', 'ca-winless-4'],
  ['ca-score_draw-1', 'mp-score_draw-7'],
  ['cf-ko_out-1', 'cm-ko_out-1'],
  ['cf-heavy_loss-5', 'mp-heavy_loss-8'],
  ['cf-close_loss-5', 'mp-close_loss-9'],
  ['cf-ex_wall-2', 'sp-exwall-1'],
  ['cr-ex_wall-2', 'cm-ex_wall-2'],
  ['cf-late_levelled-4', 'mp-late_levelled-1'],
  ['cf-thrown-3', 'mp-thrown-2'],
  ['ca-draw-2', 'mp-draw-1'],
  ['ca-draw-3', 'mp-draw-1'],
  ['ca-europe-4', 'cf-europe-19', 'sp-europe-3'],
  ['ca-ko_first-3', 'sp-kofirst-3', 'eu-ko_first-6', 'eu-ko_first-7', 'eu-ko_first-8', 'eu-ko_first-18'],
  ['ca-ko_first-1', 'eu-ko_first-1'],
  ['ca-ko_first-4', 'eu-ko_first-16'],
  ['ca-ko_out-1', 'sp-koout-5'],
  ['ca-ko_out-2', 'eu-ko_out-8'],
  ['ca-europe-2', 'sp-europe-2'],
  ['nw-heavy_loss-10', 'rv-heated-5', 'ca-loss-4'],
  ['nw-heavy_loss-11', 'nw-heavy_loss-15', 'nw-heavy_loss-16', 'ca-heavy_loss-8'],
  ['wa-rout-6', 'ca-rout-8'],
  ['nw-score_draw-14', 'sp-rival-4'],
  ['cf-ex_goal-7', 'sp-exgoal-1'],
  ['ca-ex_goal-1', 'sp-exgoal-1'],
  ['ca-clean-1', 'ca-keeper-2'],
  ['cm-first_goal-1', 'cm-first_goal-2'],
  // the same minutes, one after another
  ['cf-brace-1', 'cr-brace-2', 'mp-brace-1', 'ca-brace-1', 'wa-brace-1', 'wa-brace-2', 'wa-brace-3', 'wa-brace-6', 'wa-brace-7', 'wa-brace-9'],
  ['ca-heavy_loss-3', 'ca-heavy_loss-9', 'nw-heavy_loss-6'],
  ['mp-close_loss-11', 'nw-thrown-2'],
  ['ca-comeback-1', 'mp-comeback-2'],
  ['ca-score_draw-1', 'nw-score_draw-1', 'nw-score_draw-11', 'nw-late_levelled-3'],
  ['ca-late_level-2', 'nw-late_level-3'],
  ['ca-late_levelled-2', 'nw-late_levelled-3'],
  ['mp-goal_fest-3', 'nw-late_levelled-5'],
  ['cf-red_them-1', 'cm-red_them-1', 'cr-red_them-1'],
  // the same column of the match sheet or of the table
  ['ca-heavy_loss-6', 'nw-heavy_loss-5'],
  ['ca-narrow-1', 'ca-narrow-7', 'mp-narrow-4', 'wa-narrow-3'],
  ['ca-score_draw-9', 'mp-score_draw-3'],
  ['ca-rout-6', 'wa-rout-12'],
  ['ca-upset_against-1', 'nw-upset_against-4'],
  ['ca-upset_against-2', 'nw-upset_against-1', 'mp-upset_against-1', 'sp-upsetagainst-3'],
  ['ca-keeper-1', 'nw-keeper-3'],
  ['ca-goalless-2', 'nw-goalless-3'],
  ['mp-goalless-1', 'nw-goalless-2'],
  ['ca-red_us-2', 'nw-red_us-3'],
  ['ca-duel-1', 'eu-duel-9', 'eu-duel-13', 'eu-duel-15'],
  ['ca-loss-3', 'nw-loss-3'],
  ['ca-loss_run-2', 'nw-loss_run-2', 'nw-loss_run-4', 'nw-loss_run-7'],
  ['ca-winless-2', 'nw-winless-1', 'nw-winless-4'],
  ['ca-any-4', 'ca-winless-4', 'nw-draw-7'],
  ['cr-clean-2', 'mp-clean-1'],
  ['ca-ex_assist-1', 'rv-exassist-1', 'rv-exassist-5'],
  // one point that was there, a net nobody touched, a keeper who picks up the ball
  ['ca-late_loss-1', 'cm-late_loss-2', 'mp-late_loss-2', 'nw-late_loss-1'],
  ['ca-late_levelled-1', 'nw-late_levelled-7'],
  ['cf-clean-2', 'mp-clean-3'],
  ['cr-rout-2', 'wa-rout-4'],
  ['ca-loss-8', 'mp-close_loss-9'],
  ['ca-duel-1', 'cr-duel-3'],
];
/** The rows an entry stands in: it may share one joke with this line and another with that one */
const JOKES_OF = new Map<string, number[]>();
for (const [joke, ids] of SAME_JOKES.entries()) for (const id of ids) JOKES_OF.set(id, [...(JOKES_OF.get(id) ?? []), joke]);
const jokesOf = (entry: unknown): readonly number[] => JOKES_OF.get((entry as { id?: string }).id ?? '') ?? [];

/** A run, however it is counted: whoever joked about one has joked about them all */
const RUNS: ReadonlySet<StoryCue> = new Set(['run_end', 'win_run', 'unbeaten', 'loss_run', 'winless']);
/** Every joke about these turns on the same number or the same name: one fan of a page makes it, under an article or in a post */
const TOLD_ONCE: ReadonlyArray<ReadonlySet<StoryCue>> = [RUNS, new Set<StoryCue>(['first_goal']), new Set<StoryCue>(['keeper'])];

/** 0: it cannot stand on this page, 1: true but told lately, 2: nothing against it */
export type LineGrade = 0 | 1 | 2;
type Lines = ReadonlyArray<{ text: string; isReply?: boolean }>;

/**
 * `deck` keeps, per bank, the positions already used, oldest first, two base-36 digits each. The desk itself lives for
 * one round, so it also knows what stands on that round's page.
 */
export class StoryDesk {
  private readonly used = new Map<string, number[]>();
  private touched = false;
  private readonly pageProps = new Set<string>();
  private readonly pageFacts = new Set<string>();
  private readonly lateProps = new Set<string>();
  private readonly pageSayings = new Set<string>();
  private readonly pageJokes = new Set<number>();
  private readonly pageRounds = new Set<string>();
  private readonly pageCues = new Set<StoryCue>();
  private readonly lateTexts: string[] = [];
  readonly season: number | undefined;

  /** Without `season` the desk cannot tell this year's lines from last year's: then none returns for its age */
  constructor(deck?: Readonly<Record<string, string>>, season?: number) {
    this.season = season;
    for (const [bank, text] of Object.entries(deck ?? {})) {
      if (typeof text !== 'string') continue;
      const list: number[] = [];
      for (let i = 0; i + POSITION_CHARS <= text.length; i += POSITION_CHARS) {
        const at = parseInt(text.slice(i, i + POSITION_CHARS), 36);
        if (Number.isInteger(at)) list.push(at);
      }
      this.used.set(bank, list);
    }
  }

  /** the deck as it is saved, or null when nothing was handed out */
  save(): Record<string, string> | null {
    if (!this.touched) return null;
    return Object.fromEntries(
      [...this.used].map(([bank, list]) => [bank, list.map((n) => n.toString(36).padStart(POSITION_CHARS, '0')).join('')]),
    );
  }

  isUsed(bank: string, at: number): boolean {
    return this.used.get(bank)?.includes(at) ?? false;
  }

  /** Positions of a bank by last use, oldest first */
  usedOf(bank: string): readonly number[] {
    return this.used.get(bank) ?? [];
  }

  /**
   * An unused entry that fits. Without one, the one used longest ago, if at least `reuseAfter` others of the bank were
   * used after it; without `reuseAfter` nothing ever comes back. `grade` reads the line against the page; the entries
   * `first` is true for are looked at before the others.
   */
  take<T>(
    bank: string,
    entries: readonly T[],
    fits: (entry: T) => boolean,
    seed: string,
    reuseAfter = Infinity,
    grade?: (entry: T) => LineGrade,
    first?: (entry: T) => boolean,
  ): T | null {
    const list = this.usedOf(bank).filter((at) => at < FIRST_MARK);
    const used = new Set(list);
    const isOpen = (entry: T): boolean => fits(entry) && !this.isJokeTold(entry);
    const fresh: number[] = [];
    entries.forEach((entry, at) => {
      if (!used.has(at) && isOpen(entry)) fresh.push(at);
    });
    const turned = (ats: readonly number[]): number[] => {
      const start = ats.length > 0 ? deskHash(seed) % ats.length : 0;
      return [...ats.slice(start), ...ats.slice(0, start)];
    };
    const queue =
      fresh.length === 0
        ? list.filter((at, i) => list.length - 1 - i >= reuseAfter && at < entries.length && isOpen(entries[at]))
        : first
          ? [...turned(fresh.filter((at) => first(entries[at]))), ...turned(fresh.filter((at) => !first(entries[at])))]
          : turned(fresh);
    let chosen: number | undefined;
    for (const [tries, at] of queue.entries()) {
      const mark = grade ? grade(entries[at]) : 2;
      if (mark === 2) {
        chosen = at;
        break;
      }
      if (mark === 1) chosen ??= at;
      if (chosen !== undefined && tries + 1 >= PICKY_TRIES) break;
    }
    if (chosen === undefined) return null;
    this.use(bank, entries, chosen);
    return entries[chosen];
  }

  /** The used entries of a bank, oldest first: how many seasons ago each was read last and how many came after it */
  readOf(bank: string): Array<{ at: number; seasonsAgo: number; later: number }> {
    const list = this.usedOf(bank);
    const total = list.filter((at) => at < FIRST_MARK).length;
    // a line from before the first mark may be from the season of that mark as well
    let season = SEASON_MARK - (list.find((at) => at >= FIRST_MARK) ?? SEASON_MARK - (this.season ?? 0));
    let seen = 0;
    return list.flatMap((at) => {
      if (at >= FIRST_MARK) {
        season = SEASON_MARK - at;
        return [];
      }
      seen += 1;
      return [{ at, seasonsAgo: this.season === undefined ? 0 : this.season - season, later: total - seen }];
    });
  }

  /** Hands out this entry, whether it was read before or not */
  use<T>(bank: string, entries: readonly T[], at: number): void {
    for (const joke of jokesOf(entries[at])) this.pageJokes.add(joke);
    const mark = this.season === undefined ? undefined : SEASON_MARK - this.season;
    if (mark !== undefined && !this.isUsed(bank, mark)) this.mark(bank, mark);
    this.mark(bank, at);
  }

  isJokeTold(entry: unknown): boolean {
    return jokesOf(entry).some((joke) => this.pageJokes.has(joke));
  }

  /** What was printed in the last rounds: its props rest while there is another line */
  recall(texts: Iterable<string>): void {
    for (const text of texts) {
      this.lateTexts.push(text);
      for (const prop of propsIn(text)) this.lateProps.add(prop);
    }
  }

  /** The texts of the last rounds, for whoever has to tell an old story anew */
  get recalled(): readonly string[] {
    return this.lateTexts;
  }

  /** `texts` stand on this round's page now */
  print(...texts: readonly string[]): void {
    for (const text of texts) {
      for (const prop of propsIn(text)) this.pageProps.add(prop);
      for (const fact of factsIn(text)) this.pageFacts.add(fact);
      for (const saying of sayingsIn(text)) this.pageSayings.add(saying);
      for (const round of text.match(EARLIER) ?? []) this.pageRounds.add(round);
    }
  }

  /** One of its sentences stands on this page already, whoever wrote it */
  isSaid(text: string): boolean {
    return sayingsIn(text).some((saying) => this.pageSayings.has(saying));
  }

  /** It goes back to a round this page has gone back to already: one match of the past is remembered once */
  isRemembered(text: string): boolean {
    return this.pageRounds.size > 0 && (text.match(EARLIER) ?? []).some((round) => this.pageRounds.has(round));
  }

  /** A fan of this page has had his say on `cue` */
  hear(cue: StoryCue): void {
    for (const cues of TOLD_ONCE) if (cues.has(cue)) for (const one of cues) this.pageCues.add(one);
  }

  isHeard(cue: StoryCue): boolean {
    return this.pageCues.has(cue);
  }

  /** A line with these facts counts the meetings of the two clubs once more, or it is all numbers (`isStat`) and each stands here */
  isOldNews(facts: readonly string[], isStat: boolean): boolean {
    if (facts.some((fact) => BETWEEN_CLUBS.test(fact) && this.pageFacts.has(fact))) return true;
    return isStat && facts.length > 0 && facts.every((fact) => this.pageFacts.has(fact));
  }

  /** `shared`: props a line may take up again, because it answers the line that brought them */
  grade(texts: readonly string[], shared: readonly string[] = []): LineGrade {
    if (texts.some((text) => this.isSaid(text) || this.isRemembered(text))) return 0;
    const props = texts.flatMap(propsIn);
    if (props.some((prop) => this.pageProps.has(prop) && !shared.includes(prop))) return 0;
    return props.some((prop) => this.lateProps.has(prop)) || texts.some((t) => factsIn(t).some((f) => this.pageFacts.has(f))) ? 1 : 2;
  }

  /** The comments written with an article, without those (and the answers to them) whose joke is on the page already */
  settle<L extends Lines[number]>(lines: readonly L[]): L[] {
    let isGone = false;
    const kept = lines.filter((line) => {
      isGone =
        (line.isReply === true && isGone) || this.isSaid(line.text) || propsIn(line.text).some((prop) => this.pageProps.has(prop));
      return !isGone;
    });
    this.print(...kept.map((line) => line.text));
    return kept;
  }

  /** Replaces a list that is no bank of entries: its numbers (below 36²) keep their order and may stand twice */
  write(ledger: string, numbers: readonly number[]): void {
    this.used.set(ledger, [...numbers]);
    this.touched = true;
  }

  mark(bank: string, at: number): void {
    this.used.set(bank, [...(this.used.get(bank) ?? []).filter((n) => n !== at), at]);
    this.touched = true;
  }
}

/* ---------------------------------------------------------------------- saves older than the records */

/** What an entry of any bank says */
interface Teller {
  fits?: (c: never) => boolean;
  headline?: (c: never) => string;
  title?: (c: never) => string;
  body?: (c: never) => string;
  text?: (c: never) => string;
}
type Remembered = Pick<StoryContext, 'rivalry' | 'exPlayers'>;

function watch<T extends object>(from: T, keys: ReadonlyArray<keyof T>, onRead: () => void): T {
  const seen = { ...from };
  for (const key of keys) {
    Object.defineProperty(seen, key, {
      enumerable: true,
      get: () => {
        onRead();
        return from[key];
      },
    });
  }
  return seen;
}

/**
 * A run that began before v13.1.0 has no record of its first seasons. The lines that count every meeting with a club,
 * or every match an old pupil played against us, would be wrong there: they are found by what they read.
 */
function countsUnrecorded(entry: Teller, c: Remembered): boolean {
  const { rivalry, exPlayers } = c;
  if (rivalry?.since === undefined && !exPlayers.some((e) => e.vsUnknown)) return false;
  let read = false;
  const note = (): void => {
    read = true;
  };
  const seen = (isText: boolean): never =>
    ({
      ...c,
      ...(rivalry?.since !== undefined
        ? { rivalry: watch(rivalry, ['w', 'd', 'l', 'gf', 'ga', 'streak', 'koWon', 'koLost', 'duels', ...(isText ? (['p'] as const) : [])], note) }
        : {}),
      exPlayers: exPlayers.map((e) => (e.vsUnknown ? watch(e, ['vsApps', 'vsGoals'], note) : e)),
    }) as never;
  entry.fits?.(seen(false));
  const forText = seen(true);
  for (const say of [entry.headline, entry.title, entry.body, entry.text]) say?.(forText);
  return read;
}

const tells = (e: Teller & { on: StoryCue }, c: StoryContext): boolean => fitsMatch(e as never, c) && !countsUnrecorded(e, c);

/* --------------------------------------------------------------------------------------- match articles */

const REPORT_BANKS: ReadonlyArray<readonly [string, readonly MatchArticle[]]> = [
  ['wa', WIN_ARTICLES],
  ['nw', NON_WIN_ARTICLES],
  ['eu', EUROPE_ARTICLES],
];

/** What must be in the report when it happened, the rarest first; the rest is told when none of these fits */
const LEAD_CUES: readonly StoryCue[] = [
  'run_end',
  'ko_through',
  'ko_out',
  'ko_first',
  'hat',
  'late',
  'late_loss',
  'late_level',
  'late_levelled',
  'comeback',
  'thrown',
  'upset_for',
  'upset_against',
  'rout',
  'heavy_loss',
  'red_us',
  'red_them',
  'duel',
];
const BIG_SCORE_CUES: readonly StoryCue[] = ['hat', 'rout', 'heavy_loss'];
const SIDE_CUES: readonly StoryCue[] = [
  'debut',
  'keeper',
  'first_goal',
  'brace',
  'goal_fest',
  'goalless',
  'win_run',
  'unbeaten',
  'loss_run',
  'winless',
  'quick',
  'clean',
  'europe',
  'narrow',
  'two_up',
  'score_draw',
  'close_loss',
];
const PLAIN_CUES: readonly StoryCue[] = ['win', 'draw', 'loss'];

export interface ComposedArticle {
  id: string;
  cue: StoryCue;
  headline: string;
  body: string;
  comments: Array<{ text: string; isReply?: boolean }>;
}

/** It says more about this match than an entry that fits every one of its kind */
export const isGuarded = (entry: { fits?: unknown }): boolean => entry.fits !== undefined;

/** The same round of every run has the same seed: the match itself makes the choice another one */
const matchSeed = (seed: string, c: StoryContext): string => `${seed}|${c.opp}|${c.score}`;

const oddScore = (score: string): string => score.replace(/ /g, '').split('-').sort().join('-');

/**
 * What a text says about the earlier meetings with this club: another round, another score, the run between the two.
 * Two stories of one page never share any of it.
 */
export function pastIn(text: string, c: StoryContext): string[] {
  const today = new Set([c.score, c.ko?.agg, c.ko?.pens].flatMap((score) => (score ? [oddScore(score)] : [])));
  const said = text.replace(/리그 (?:\d+연[승패]|\d+경기)|남은 \d+라운드/g, '');
  const stages = [c.before?.stage, c.rivalry?.prev?.stage, c.rivalry?.memory?.stage];
  return [
    ...stages.flatMap((stage) => (stage && stage !== c.stage && said.includes(stage) ? [stage] : [])),
    ...[...said.matchAll(/(\d+)라운드/g)].flatMap((m) => (c.comp === 'league' && Number(m[1]) === c.round ? [] : [m[0]])),
    ...[...said.matchAll(/\d+ ?- ?\d+/g)].map((m) => oddScore(m[0])).filter((score) => !today.has(score)),
    ...[...said.matchAll(/(\d+)연[승패]|(\d+)(?:경기|번) ?(?:째|연속|내리|잇달아|동안)/g)].map((m) => `run ${m[1] ?? m[2]}`),
    ...[...said.matchAll(/(\d+)(?:번|차례) ?(?:째 )?(?:만나|만남|맞대결|대결|붙)/g)].map((m) => `met ${m[1]}`),
    ...[...said.matchAll(/\d+승(?: ?\d+무)?(?: ?\d+패)?|\d+무(?: ?\d+패)?|\d+패/g)].map((m) => evenRecord(m[0]).replace(/ /g, '')),
    ...(/갚|설욕/.test(said) ? ['paid back'] : []),
    ...(said.match(/지난 시즌|두 시즌 전/g) ?? []),
  ];
}

const sharesPast = (told: ReadonlySet<string>, text: string, c: StoryContext): boolean =>
  told.size > 0 && pastIn(text, c).some((fact) => told.has(fact));

/** Words that carry a sentence, without names of clubs and without numbers */
const carriersOf = (sentence: string, c: StoryContext): string[] =>
  sentence.replaceAll(c.club, ' ').replaceAll(c.opp, ' ').match(/[가-힣]{2,}/g) ?? [];

/** Nearly the same sentence as one of the last rounds, with other names and numbers */
function soundsLikeLately(desk: StoryDesk, text: string, c: StoryContext): boolean {
  const split = (t: string): string[][] => t.split(/[.!?…]+\s+/).map((part) => carriersOf(part, c)).filter((words) => words.length >= 4);
  const mine = split(text);
  return desk.recalled.some((late) =>
    split(late).some((words) => {
      const known = new Set(words);
      return mine.some((own) => own.filter((w) => known.has(w)).length >= Math.min(own.length, known.size) * 0.7);
    }),
  );
}

/** What else the page says about the match, and what that says of earlier meetings */
interface Beside {
  text: string;
  past: ReadonlySet<string>;
}

type Guarded = { on: StoryCue; fits?: (c: StoryContext) => boolean };

/** Nights whose news stands in the report whatever else happened. The entries that have it are not true of `otherwise` */
const OCCASIONS: ReadonlyArray<{
  cues: readonly StoryCue[];
  isTonight: (c: StoryContext) => boolean;
  otherwise: (c: StoryContext) => StoryContext;
  /** its closing line after how many others; 0: every time */
  rest: number;
}> = [
  // the league phase is over: through, in the play-offs or out
  { cues: ['europe'], isTonight: (c) => c.comp === 'ucl' && c.ko === undefined && c.left === 0 && c.rank !== undefined, otherwise: (c) => ({ ...c, left: 1 }), rest: 0 },
  // the last place that leads on is out of reach with matches still to come
  { cues: ['europe'], isTonight: (c) => c.comp === 'ucl' && c.left >= 1 && !isPlayoffInReach(c), otherwise: (c) => ({ ...c, playoffGap: 0 }), rest: 0 },
  // no defeat since the season began
  { cues: ['unbeaten', 'any'], isTonight: isSpotlessRound, otherwise: (c) => ({ ...c, unbeatenRun: c.round - 1 }), rest: LINE_REST },
];

/** Tells of an entry whether it has the news of the night; undefined on any other night */
function occasionOf(c: StoryContext): { has: (e: Guarded) => boolean; rest: number } | undefined {
  const night = OCCASIONS.find(({ isTonight }) => isTonight(c));
  if (!night) return undefined;
  const other = night.otherwise(c);
  return { has: (e) => night.cues.includes(e.on) && e.fits !== undefined && !e.fits(other), rest: night.rest };
}

function takeArticle(
  desk: StoryDesk,
  c: StoryContext,
  cues: readonly StoryCue[],
  seed: string,
  told: Beside,
  isAsked?: (e: Guarded) => boolean,
): MatchArticle | null {
  const isPlaceAgain = placeTest(told.text, c);
  // points and place stand beside it already: a report made of the two is asked after all the others
  const isTableTold = givesTable(told.text, c);
  let isLastCall = !isTableTold;
  const grade = (e: MatchArticle): LineGrade => {
    const texts = [e.headline(c), e.body(c)];
    const text = texts.join(' ');
    if (texts.some((part) => desk.isSaid(part) || desk.isRemembered(part)) || sharesPast(told.past, text, c)) return 0;
    if (desk.isOldNews(factsIn(text), false)) return 0;
    if (!isLastCall && givesTable(text, c)) return 0;
    return isPlaceAgain(text) ? 1 : 2;
  };
  // read before: the one from longest ago, with this opponent and these numbers
  const again = (test: (entry: MatchArticle, use: { seasonsAgo: number; later: number }) => boolean): MatchArticle | null => {
    const read = REPORT_BANKS.flatMap(([bank, entries]) =>
      desk
        .readOf(bank)
        .filter((use) => entries[use.at] && test(entries[use.at], use) && tells(entries[use.at], c))
        .map((use) => ({ ...use, bank, entries, entry: entries[use.at], isLead: LEAD_CUES.includes(entries[use.at].on) })),
    ).sort((a, b) => Number(b.isLead) - Number(a.isLead) || b.seasonsAgo - a.seasonsAgo || b.later - a.later);
    const found = read.find(({ entry }) => grade(entry) > 0 && !soundsLikeLately(desk, `${entry.headline(c)}. ${entry.body(c)}`, c));
    if (!found) return null;
    desk.use(found.bank, found.entries, found.at);
    return found.entry;
  };
  if (isAsked) {
    for (const [bank, entries] of REPORT_BANKS) {
      const found = desk.take(bank, entries, (e) => isAsked(e) && tells(e, c), `${seed}|${bank}`, undefined, grade);
      if (found) return found;
    }
    const found = again((entry, { seasonsAgo }) => seasonsAgo > 0 && isAsked(entry));
    if (found) return found;
  }
  const fresh = (from: readonly StoryCue[] = cues): MatchArticle | null => {
    for (const cue of from) {
      if (!CUE_TESTS[cue](c)) continue;
      const start = deskHash(`${seed}|${cue}`) % REPORT_BANKS.length;
      for (let i = 0; i < REPORT_BANKS.length; i += 1) {
        const [bank, entries] = REPORT_BANKS[(start + i) % REPORT_BANKS.length];
        const found = desk.take(bank, entries, (e) => e.on === cue && tells(e, c), `${seed}|${bank}`, undefined, grade, isGuarded);
        if (found) return found;
      }
      // the end of a long run stays the news of the day, even in words from last season
      if (cue === 'run_end') {
        const back = again((entry, { seasonsAgo }) => seasonsAgo > 0 && entry.on === cue);
        if (back) return back;
      }
    }
    return null;
  };
  // a result people talk about for years is not told by a late red card or by the possession figures
  if (Math.abs(c.us - c.them) >= 5 || (c.hat?.goals ?? 0) >= 4) {
    const big = fresh(cues.slice(0, cues.indexOf('heavy_loss') + 1)) ?? again((entry, { seasonsAgo }) => seasonsAgo > 0 && BIG_SCORE_CUES.includes(entry.on));
    if (big) return big;
  }
  const first = fresh();
  if (first) return first;
  if (isTableTold) {
    isLastCall = true;
    const last = fresh();
    if (last) return last;
  }
  // a long bad run has read them all
  return again((_, { seasonsAgo, later }) => seasonsAgo > 0 || later >= REPORT_REST);
}

/**
 * Kinds of facts, each with all its names: a closing sentence does not take up a kind the report has just told.
 */
const FACT_GROUPS: readonly RegExp[] = [
  /승점|\d점|(?:한|두|세) 점/,
  /무패|무승|연승|연패|잇달아|내리|연속|지지 않|경기 만(?:에|의)|마지막으로 이긴/,
  /점유율|공을 가진 시간|\d+%를 (?:가졌|가지|쥐)|공(?:은|을)[^.]*(?:오래|쥐)/,
  /슈팅|유효|골문 안으로/,
  /선방|골키퍼|막은 (?:공|것)|막아/,
  /무실점/,
  /평점|최우수/,
  /퇴장|열 명|한 명 (?:적은|많은|더|이 모자)|경기장을 떠/,
  /전반|하프타임/,
  /연장|90분으로/,
  /비겼|비긴|비기|무승부|승부는 나지|1점씩|한 점씩/,
  // a level score is a point each
  /(\d+)-\1(?!\d)|1점씩|한 점씩/,
  // nobody scored
  /0-0|골(?:은|이) (?:없|하나도|나오지|터지지|되지)|하나도 골이|골망|무득점|움직이지 않|바뀌지 않/,
  /\d명이 골|명이 골을|득점자만/,
  /넣은 골|내준 골|골을 (?:넣고|내주)/,
  // the tie: its half, its sum, its second match
  /2차전|홈과 원정|합산|합친|합계|한 골(?:이|만)? ?모자|한 골 차|\d골 (?:차|뒤)/,
  /절반|반을 마|반이 지|두 경기 (?:중|가운데)|하나가 끝/,
  /결승에|결승 자리|명단|대진표|오릅니다|올랐|돌아갔|진출|탈락|챔피언/,
  /맞대결|상대 전적|통산|번(?:째)? (?:만나|만남)|지난번|앞선 만남|갚|설욕|이자까지|리그 두 경기/,
  // what is left and what comes next
  /다음|준비할 차례|이어지는 경기|이어져/,
  /남은|남겨|경기(?:가|를|는|에)? ?(?:더 )?(?:남|있)|경기 남|차전 하나/,
  /모두 끝|시즌은 이 경기|시즌이 끝|마지막 (?:리그 )?(?:경기|라운드)|최종|1경기 남/,
  // the races
  /선두|우승|맨 위|맨 윗/,
  /4위|상위 네|5위/,
  /강등권|하위권|아래 세|잔류/,
  /플레이오프|직행|최종 순위|16강에 바로|상위 (?:여덟|24)|\d+개 팀|여덟 팀/,
];
/** Our place in the table, told as a number or in a picture */
const PLACE = /순위|계단|번째 자리|번째에|맨 (?:위|윗|아래)|강등권|하위권|꼴찌|선두 자리/;
const NUMBER_WORDS: Readonly<Record<string, number>> = {
  한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10, 열한: 11, 열두: 12, 열세: 13, 열네: 14,
  열다섯: 15, 열여섯: 16, 열일곱: 17, 열여덟: 18, 열아홉: 19, 스무: 20,
};
const NUMBER_TEST = new RegExp(
  `\\d+-\\d+|\\d+|(?:^|[^가-힣])(${Object.keys(NUMBER_WORDS).sort((x, y) => y.length - x.length).join('|')})(?= ?(?:골|계단|경기|명|번|점|장|차례|시즌|개|자리|팀|칸|배))`,
  'g',
);

/** Every number of a sentence, words too ('세 계단' is 3); a score is one number */
export function numbersIn(text: string): string[] {
  return [...text.matchAll(NUMBER_TEST)].map((m) => (m[1] ? String(NUMBER_WORDS[m[1]]) : m[0]));
}

/** Points of a rating and of an average are no points of the table */
const withoutRatings = (text: string): string => text.replace(/평점(?:은|이)? \d+(?:\.\d+)?점?|\d+\.\d+점씩/g, (m) => (m.startsWith('평점') ? '평점' : ''));

type Named = Pick<StoryContext, 'rank' | 'opp' | 'oppRank' | 'nextUp'>;

const ranksIn = (text: string): string[] => text.match(/\d+위/g) ?? [];
const roundsIn = (text: string): string[] => text.match(/\d+라운드/g) ?? [];

/** Our points and our place, both as numbers */
const givesTable = (text: string, c: Pick<StoryContext, 'rank' | 'points'>): boolean =>
  c.rank !== undefined && ranksIn(text).includes(`${c.rank}위`) && [...text.matchAll(/승점(?:은|이)? ?(\d+)점/g)].some((m) => Number(m[1]) === c.points);

/** Tells of a text whether it gives our place in the table, when `told` has given it already */
function placeTest(told: string, c?: Named): (text: string) => boolean {
  const ours = `${c?.rank ?? 0}위`;
  if (!PLACE.test(told) && !ranksIn(told).includes(ours)) return () => false;
  // both clubs have their place: which of them stands above the other is known as well
  const areBothTold = c?.oppRank !== undefined && ranksIn(told).includes(`${c.oppRank}위`);
  const others = [areBothTold ? undefined : c?.opp, c?.nextUp?.opp];
  // where another club stands is news, as long as ours is not told with it
  return (text) => ranksIn(text).includes(ours) || (PLACE.test(text) && !others.some((club) => club !== undefined && text.includes(club)));
}

/**
 * Tells of a closing sentence whether it says again what `told` has said: the same kind of fact, our place in the
 * table, a club named there as the next one, or only numbers that stand there. `c` says which place and which clubs.
 */
export function closerTest(told: string, c?: Named): (closer: string) => boolean {
  const report = withoutRatings(told);
  const groups = FACT_GROUPS.filter((group) => group.test(report));
  const known = new Set(numbersIn(report));
  const ranksTold = ranksIn(report);
  const isPlaceAgain = placeTest(report, c);
  const next = c?.nextUp && report.includes(c.nextUp.opp) ? c.nextUp.opp : undefined;
  const roundsTold = roundsIn(report);
  return (text) => {
    const closer = withoutRatings(text);
    if (groups.some((group) => group.test(closer)) || isPlaceAgain(closer)) return true;
    if (ranksIn(closer).some((rank) => ranksTold.includes(rank)) || (next !== undefined && closer.includes(next))) return true;
    if (roundsTold.length > 0 && roundsIn(closer).some((round) => roundsTold.includes(round))) return true;
    const numbers = numbersIn(closer);
    return numbers.length > 0 && numbers.every((n) => known.has(n));
  };
}

export const repeatsReport = (told: string, closer: string, c?: Named): boolean => closerTest(told, c)(closer);

const BODY_LIMIT = 230;

/** A sentence about the match to come */
const isAhead = (sentence: string, c: StoryContext): boolean =>
  /다음 (?:라운드|경기|기회|상대)|앞으로 만날|남은 (?:\d+|한|두|세|네|다섯|여섯|일곱) ?경기(?:는|도|의|에서|,| 안)|차전이 끝나면/.test(sentence) ||
  (c.ko?.leg === 1 && /2차전|한 번 더 만/.test(sentence));

/** The report with its closing sentence. `night`: the news it still lacks */
function closeReport(
  desk: StoryDesk,
  c: StoryContext,
  headline: string,
  body: string,
  seed: string,
  told: Beside,
  night?: ReturnType<typeof occasionOf>,
): string {
  const lastAt = body.lastIndexOf('다. ') + 1;
  const last = lastAt > 0 ? lastAt + 2 : 0;
  // after a look at the match to come a number of tonight would read like a number of that match
  const looksAhead = isAhead(body.slice(last), c);
  const isRepeat = closerTest(`${told.text} ${headline} ${body}`, c);
  const news =
    night &&
    desk.take('cl', MATCH_CLOSERS, (e) => night.has(e) && tells(e, c), `${seed}|cl`, night.rest, (e) => (isRepeat(e.text(c)) ? 1 : 2));
  if (news) return looksAhead ? `${body.slice(0, last)}${news.text(c)} ${body.slice(last)}` : `${body} ${news.text(c)}`;
  if (looksAhead) return body;
  const closer = desk.take(
    'cl',
    MATCH_CLOSERS,
    (e) => {
      if (!tells(e, c)) return false;
      const text = e.text(c);
      if (body.length + text.length >= BODY_LIMIT || isRepeat(text) || desk.isOldNews(factsIn(text), false)) return false;
      return !desk.isSaid(text) && !desk.isRemembered(text) && !sharesPast(told.past, text, c);
    },
    `${seed}|cl`,
    LINE_REST,
  );
  return closer ? `${body} ${closer.text(c)}` : body;
}

const COMMENT_BANKS: Readonly<Record<StoryVoice, readonly [string, readonly MatchComment[]]>> = {
  fan: ['cf', FAN_COMMENTS],
  rival: ['cr', RIVAL_COMMENTS],
  analyst: ['ca', ANALYST_COMMENTS],
  meme: ['cm', MEME_COMMENTS],
};
const VOICE_ORDERS: ReadonlyArray<ReadonlyArray<StoryVoice>> = [
  ['fan', 'analyst', 'meme', 'rival'],
  ['meme', 'fan', 'rival', 'analyst'],
  ['fan', 'rival', 'meme', 'fan'],
  ['analyst', 'fan', 'meme', 'rival'],
  ['fan', 'meme', 'analyst', 'fan'],
];

const ALL_VOICES: readonly StoryVoice[] = ['fan', 'meme', 'analyst', 'rival'];
/** From this many goals on a defeat is what the board talks about, whatever the article is about */
const ROUTED_BY = 5;
const ROUTED_LINES = 2;
/** One fact is told by this many comments of an article at most */
const SAME_FACT_LINES = 2;
const FEWEST_COMMENTS = 2;
/** Answers that miss their point, or say it twice, under some lines of their subject */
const ANSWERS_UNDER: Readonly<Record<string, (above: string, by: StoryVoice) => boolean>> = {
  // time and sleep
  'cm-close_loss-6': (above) => /시계|막판|자려고|잠이 안|결말|함성|거의 다 왔/.test(above),
  // it names the next round itself
  'cm-ko_through-4': (above) => above.includes('여권'),
  // a door that stayed shut
  'cm-ex_wall-2': (above) => /비번|초인종/.test(above),
  // what is kept and what is thrown away
  'cf-ko_out-6': (above) => /버리|책자|휴지|여행/.test(above),
  // a mood, and numbers have none
  'cf-score_draw-8': (_above, by) => by !== 'analyst',
  // what we got from them, not what they lost
  'cm-rout-7': (_above, by) => by !== 'rival',
};

/**
 * Three or four voices under an article: the first on its subject, later ones may answer the one above. When all that
 * is true has been read on this run, two lines are enough, and those are the ones read longest ago.
 */
export function composeMatchComments(
  desk: StoryDesk,
  c: StoryContext,
  cue: StoryCue,
  seed: string,
): Array<{ text: string; isReply?: boolean }> {
  const order = VOICE_ORDERS[deskHash(`${seed}|voices`) % VOICE_ORDERS.length];
  const routedFrom = c.them - c.us >= ROUTED_BY ? (cue === 'heavy_loss' ? 0 : 1) : Infinity;
  const count = Math.max(3 + (deskHash(`${seed}|count`) % 2), routedFrom === Infinity ? 0 : routedFrom + ROUTED_LINES);
  const out: Array<{ text: string; isReply?: boolean }> = [];
  const told = new Map<string, number>();
  let above: MatchComment | null = null;

  // the end of a long run gets a post while there is an unread one: the fans under the article leave it the word
  const isPostDue = CUE_TESTS.run_end(c) && c.left > 0 && hasUnreadPost(desk, c, 'run_end');
  let isPicky = true;
  const isHeard = (e: MatchComment): boolean =>
    isPicky && !e.reply && (e.voice === 'fan' || e.voice === 'meme') && (desk.isHeard(e.on) || (isPostDue && RUNS.has(e.on)));

  const answers = (e: MatchComment): boolean => above !== null && e.answers?.includes(above.id) === true;
  const gradeOf = (e: MatchComment): LineGrade => {
    const text = e.text(c);
    const facts = factsIn(text);
    if (isPicky && desk.isOldNews(facts, e.voice === 'analyst')) return 0;
    if (out.some((o) => o.text === text) || facts.some((f) => (told.get(f) ?? 0) >= SAME_FACT_LINES)) return 0;
    return desk.grade([text], answers(e) && above ? propsIn(above.text(c)) : []);
  };
  const say = (voice: StoryVoice, slot: number, test: (e: MatchComment) => boolean, reuseAfter?: number): boolean => {
    const [bank, entries] = COMMENT_BANKS[voice];
    const found = desk.take(bank, entries, (e) => test(e) && !isHeard(e) && tells(e, c), `${seed}|${bank}${slot}`, reuseAfter, gradeOf);
    if (!found) return false;
    const text = found.text(c);
    out.push({ text, ...(found.reply ? { isReply: true } : {}) });
    for (const fact of new Set(factsIn(text))) told.set(fact, (told.get(fact) ?? 0) + 1);
    desk.print(text);
    if (!found.reply && (voice === 'fan' || voice === 'meme')) desk.hear(found.on);
    above = found;
    return true;
  };
  const isRoutLine = (e: MatchComment): boolean => !e.reply && e.on === 'heavy_loss';

  for (let i = 0; i < count; i += 1) {
    const voice = order[i];
    if (i >= routedFrom && i < routedFrom + ROUTED_LINES) {
      const voices = [voice, ...ALL_VOICES.filter((v) => v !== voice)];
      if (voices.some((v) => say(v, i, isRoutLine)) || voices.some((v) => say(v, i, isRoutLine, 0))) continue;
    }
    // an answer picks up the comment above it, or it answers nothing
    const subject = above as MatchComment | null;
    if (subject && !subject.reply && deskHash(`${seed}|reply${i}`) % 5 < 3) {
      const line = subject.text(c);
      const suits = (e: MatchComment): boolean => e.reply === true && (ANSWERS_UNDER[e.id]?.(line, subject.voice) ?? true);
      if (ALL_VOICES.some((v) => say(v, i, (e) => suits(e) && answers(e)))) continue;
      if (say(voice, i, (e) => suits(e) && !e.answers && e.on === subject.on)) continue;
    }
    if (i < 2 && say(voice, i, (e) => !e.reply && e.on === cue)) continue;
    if (say(voice, i, (e) => !e.reply && e.on !== 'any')) continue;
    say(voice, i, (e) => !e.reply);
  }
  for (const [i, voice] of [...order, ...ALL_VOICES].entries()) {
    if (out.length > FEWEST_COMMENTS) break;
    say(voice, count + i, (e) => !e.reply);
  }
  isPicky = false;
  for (const [i, voice] of order.entries()) {
    if (out.length >= FEWEST_COMMENTS) break;
    say(voice, count * 2 + i, (e) => !e.reply, LINE_REST);
  }
  return out;
}

/**
 * The report of a match. `told` is what else the page says about it (the story of the two clubs, the title race): no
 * fact of that stands here again. Null when no line is true, or every true one was read only lately.
 */
export function composeMatchReport(desk: StoryDesk, c: StoryContext, roundSeed: string, told = ''): ComposedArticle | null {
  const seed = matchSeed(roundSeed, c);
  const beside: Beside = { text: told, past: new Set(told ? pastIn(told, c) : []) };
  const night = occasionOf(c);
  // the small stories take turns: which of them leads is a matter of the match, not of their order here
  const sides = [...SIDE_CUES].sort((a, b) => deskHash(`${seed}|${a}`) - deskHash(`${seed}|${b}`));
  const entry = takeArticle(desk, c, [...LEAD_CUES, ...sides, ...PLAIN_CUES], seed, beside, night?.has);
  if (!entry) return null;
  const headline = entry.headline(c);
  const body = closeReport(desk, c, headline, entry.body(c), seed, beside, night?.has(entry) ? undefined : night);
  desk.print(headline, body);
  return { id: entry.id, cue: entry.on, headline, body, comments: composeMatchComments(desk, c, entry.on, seed) };
}

/** A second story about the same match: what lies between the two clubs, or an old pupil on the other side */
export function composeRelationStory(
  desk: StoryDesk,
  c: StoryContext,
  roundSeed: string,
): (ComposedArticle & { priority: number }) | null {
  const seed = matchSeed(roundSeed, c);
  const stage = c.rivalry?.stage ?? 0;
  // the end of a long run is the story of the day: a small one about the other club would only stand in its way
  const isQuietDay = !CUE_TESTS.run_end(c);
  const order: ReadonlyArray<readonly [StoryCue, number, boolean]> = [
    ['pledge', 102, true],
    ['press_word', 102, true],
    ['ex_goal', 101, true],
    ['rival', stage === 3 ? 100 : 93, true],
    ['ex_wall', 90, true],
    ['ex_assist', 88, true],
    // the quieter ones only now and then
    ['heated', 82, isQuietDay && deskHash(`${seed}|heated`) % 5 < 2],
    ['ex_quiet', 80, isQuietDay && deskHash(`${seed}|quiet`) % 2 === 0],
  ];
  for (const [cue, priority, wanted] of order) {
    if (!wanted || !CUE_TESTS[cue](c)) continue;
    const isNews = (e: MatchArticle): LineGrade => ([e.headline(c), e.body(c)].some((text) => desk.isSaid(text)) ? 0 : 2);
    const entry = desk.take('rv', RIVALRY_ARTICLES, (e) => e.on === cue && tells(e, c), `${seed}|rv`, undefined, isNews, isGuarded);
    if (!entry) continue;
    const [headline, body] = [entry.headline(c), entry.body(c)];
    desk.print(headline, body);
    return { id: entry.id, cue, priority, headline, body, comments: composeMatchComments(desk, c, cue, `${seed}|rv`) };
  }
  return null;
}

const HALF_MATCH = 45;

export interface StoryPicture {
  kind: NewsHeroVisualKind;
  playerName?: string;
  foeName?: string;
  attitude?: 'respect' | 'provoke';
  rivalManager?: string;
  badgeText: string;
}

/** One of the players of the match gives the headline its name */
const isAboutAMan = (c: StoryContext, headline: string): boolean =>
  [c.hero, c.hat, c.brace, c.late, c.lateLevel, c.keeper, c.firstGoal, c.debut, ...c.goals].some((man) => man && headline.includes(man.name));

/**
 * The picture that shows what the article is about; null keeps the one the result would get. A `headline` that names
 * one of the players is not about the two managers.
 */
export function pictureOf(c: StoryContext, cue: StoryCue, seed: string, headline = ''): StoryPicture | null {
  const manager = c.rivalry?.managerKnown ? c.rivalry.manager.replace(/ 감독$/, '') : undefined;
  switch (cue) {
    case 'ex_goal': {
      const ex = exOf(c);
      return { kind: 'ex_player_goal', playerName: ex.name, attitude: ex.attitude, badgeText: '옛 제자의 골' };
    }
    case 'ex_wall': {
      const [ex, guard] = [exOf(c), c.keeper?.name];
      // the picture is a shot at our goal: no keeper and no defender takes it
      if (ex.isGk || ex.positionWord === '수비수') return null;
      return { kind: 'ex_player_wall', ...(guard ? { playerName: guard } : {}), foeName: ex.name, badgeText: '친정팀의 벽' };
    }
    case 'ex_quiet': {
      const ex = exOf(c);
      // nobody counts his shots: that our defence stopped him is certain only when nothing went in at all
      const isStopped = !ex.isGk && ex.positionWord !== '수비수' && c.them === 0 && c.oppShots > 0 && (ex.match?.minutes ?? 0) >= HALF_MATCH;
      return isStopped ? { kind: 'ex_player_wall', foeName: ex.name, badgeText: '친정팀의 벽' } : null;
    }
    case 'pledge':
      return { kind: 'touchline_feud', ...(manager ? { rivalManager: manager } : {}), badgeText: '큰소리의 결과' };
    case 'rival':
    case 'heated': {
      const kinds: NewsHeroVisualKind[] = isAboutAMan(c, headline)
        ? ['derby_flares']
        : c.rivalry?.stage === 3 || c.duel === 'title'
          ? ['rivalry_tunnel', 'touchline_feud', 'derby_flares']
          : ['touchline_feud', 'derby_flares'];
      return { kind: kinds[deskHash(`${seed}|scene`) % kinds.length], ...(manager ? { rivalManager: manager } : {}), badgeText: RIVALRY_MATCH_LABEL[c.rivalry?.stage ?? 0] };
    }
    case 'late':
      return { kind: deskHash(`${seed}|scene`) % 3 === 0 ? 'dramatic_comeback' : 'rain_late_goal', playerName: c.late!.name, badgeText: `${c.late!.minute}분 결승골` };
    case 'late_level':
      return { kind: 'rain_late_goal', playerName: c.lateLevel!.name, badgeText: `${c.lateLevel!.minute}분 동점골` };
    case 'hat':
      return { kind: 'hattrick_blitz', playerName: c.hat!.name, badgeText: c.hat!.goals === 3 ? '해트트릭' : `한 경기 ${c.hat!.goals}골` };
    case 'brace':
      return { kind: 'hattrick_blitz', playerName: c.brace!.name, badgeText: '한 경기 두 골' };
    case 'keeper':
      return { kind: 'gk_heroics', playerName: c.keeper!.name, badgeText: `선방 ${c.keeper!.saves}개` };
    case 'debut':
      return { kind: 'youth_debut_tunnel', playerName: c.debut!.name, badgeText: '첫 출전' };
    case 'duel':
      return c.duel === 'title'
        ? { kind: 'rivalry_tunnel', ...(manager ? { rivalManager: manager } : {}), badgeText: '선두 싸움' }
        : null;
    default:
      return null;
  }
}

/* ------------------------------------------------------------------------------------ previews and quotes */

export interface ComposedPreview {
  id: string;
  theme: 'rival' | 'duel' | 'ex';
  priority: number;
  headline: string;
  body: string;
  comments: Array<{ text: string; isReply?: boolean }>;
}

/** An article brings its comments along: one whose jokes are not on the page yet goes first */
export const gradeWith =
  <C>(desk: StoryDesk, ctx: C) =>
  (entry: { headline: (c: C) => string; comments?: (c: C) => Lines }): LineGrade => {
    if (desk.isSaid(entry.headline(ctx))) return 0;
    return desk.grade((entry.comments?.(ctx) ?? []).map((line) => line.text)) === 2 ? 2 : 1;
  };

export function composePreview(desk: StoryDesk, p: StoryPreview, seed: string): ComposedPreview | null {
  const stage = p.rivalry?.stage ?? 0;
  // one tie does not make a rival, but who went out of a cup against whom this season is worth a look ahead
  const metInCup = stage > 0 && p.rivalry?.memory?.when === '이번 시즌' && /^(ko|final)_/.test(p.rivalry.memory.kind);
  if (stage < 2 && !metInCup && !p.duel && p.exPlayers.length === 0) return null;
  const entry = desk.take('pv', PREVIEW_ARTICLES, (e) => (!e.fits || e.fits(p)) && !countsUnrecorded(e, p), `${seed}|pv`, undefined, gradeWith(desk, p));
  if (!entry) return null;
  const theme = stage >= 2 ? 'rival' : p.duel ? 'duel' : p.exPlayers.length > 0 ? 'ex' : 'rival';
  return {
    id: entry.id,
    theme,
    priority: stage === 3 ? 98 : theme === 'ex' ? 92 : 91,
    headline: entry.headline(p),
    body: entry.body(p),
    comments: desk.settle(entry.comments?.(p) ?? []),
  };
}

export function composeQuote(desk: StoryDesk, q: StoryQuote, seed: string): Omit<ComposedPreview, 'theme' | 'priority'> | null {
  const grade = gradeWith(desk, q);
  const ask = (rest: number): (typeof QUOTE_ARTICLES)[number] | null =>
    desk.take('qt', QUOTE_ARTICLES, (e) => !e.fits || e.fits(q), `${seed}|qt`, rest, (e) => (grade(e) === 2 ? 2 : 1));
  // the phone promised it: with no rested article left, the one from longest ago brings the answer to the papers
  const entry = ask(QUOTE_REST) ?? ask(0);
  return entry
    ? { id: entry.id, headline: entry.headline(q), body: entry.body(q), comments: desk.settle(entry.comments?.(q) ?? []) }
    : null;
}

/* ------------------------------------------------------------------------------------------- fan board */

export interface ComposedPost {
  id: string;
  /** what it is about; 'any' for a post about an answer on the phone */
  on: StoryCue;
  boardTag: CommunityBoardTag;
  title: string;
  body: string;
  comments: Array<{ text: string; isReply?: boolean }>;
  hotWeight?: number;
}

const POST_BANKS: ReadonlyArray<readonly [string, readonly MatchPost[]]> = [
  ['sp', SPECIAL_POSTS],
  ['mp', MATCH_POSTS],
];

/** The tie ended the other way than its last match: through without a win, or out without a defeat */
const isOtherWay = (c: StoryContext): boolean =>
  (c.ko?.state === 'adv' && c.result !== 'W') || (c.ko?.state === 'out' && c.result !== 'L') || (c.comp === 'cup' && c.result === 'D');

/** After a second leg the board talks about the tie, not about how close the ninety minutes were */
function fitsTie(on: StoryCue, c: StoryContext): boolean {
  if (isOtherWay(c)) return on === 'ko_through' || on === 'ko_out';
  return c.ko?.leg !== 2 || (on !== 'narrow' && on !== 'close_loss');
}

const hasUnreadPost = (desk: StoryDesk, c: StoryContext, cue: StoryCue): boolean =>
  POST_BANKS.some(([bank, entries]) => entries.some((e, at) => e.on === cue && !desk.isUsed(bank, at) && fitsTie(e.on, c) && tells(e, c)));

/** Cues about one man, one deed or one run: a second fan has nothing to add. All old pupils count as one, and so does a run however it is counted */
const ONE_SUBJECT: ReadonlyArray<ReadonlySet<StoryCue>> = [
  new Set(['ex_goal', 'ex_assist', 'ex_wall', 'ex_quiet']),
  RUNS,
  ...(['keeper', 'brace', 'hat', 'first_goal', 'debut', 'late', 'late_loss', 'late_level', 'late_levelled', 'quick', 'red_us', 'red_them', 'pledge', 'press_word'] as const).map(
    (cue) => new Set<StoryCue>([cue]),
  ),
];
/** Seasons after which a post may be read again: a line of the first season returns in the third */
const POST_REST_SEASONS = 2;

/** An old post from before last season, when nothing unread is true; its title must name one of `today`, or it would read the same */
function retakePost<C, E extends PostTeller<C>>(
  desk: StoryDesk,
  banks: ReadonlyArray<readonly [string, readonly E[]]>,
  fits: (entry: E) => boolean,
  c: C,
  today: readonly string[],
  quoted?: string,
): E | null {
  for (const [bank, entries] of banks) {
    const old = desk.readOf(bank).filter(({ at, seasonsAgo }) => {
      const entry = entries[at];
      if (seasonsAgo < POST_REST_SEASONS || entry === undefined || desk.isJokeTold(entry) || !fits(entry)) return false;
      const title = entry.title(c);
      return today.some((word) => title.includes(word));
    });
    const grade = gradePost(desk, c, quoted);
    const found = old.find(({ at }) => grade(entries[at]) === 2) ?? old.find(({ at }) => grade(entries[at]) === 1);
    if (!found) continue;
    desk.use(bank, entries, found.at);
    return entries[found.at];
  }
  return null;
}

/**
 * A post about the match. `special` first asks for one about a rival, an old pupil, a cup night or a red card. `taken`
 * is what the other post of this page is about: one man or one deed gets one post.
 */
export function composeMatchPost(
  desk: StoryDesk,
  c: StoryContext,
  roundSeed: string,
  special: boolean,
  taken?: StoryCue,
): ComposedPost | null {
  const seed = matchSeed(roundSeed, c);
  const told = ONE_SUBJECT.find((cues) => taken !== undefined && cues.has(taken));
  const fits = (e: MatchPost): boolean => !told?.has(e.on) && fitsTie(e.on, c) && tells(e, c);
  const banks = special ? POST_BANKS : [...POST_BANKS].reverse();
  const grade = gradePost(desk, c, c.pressWord);
  const gradeNew = (e: MatchPost): LineGrade => {
    const mark = grade(e);
    return mark > 0 && desk.isOldNews(factsIn(linesOf(e, c).join(' ')), false) ? 0 : mark;
  };
  const unread = (test: (e: MatchPost) => boolean, by: (e: MatchPost) => LineGrade): MatchPost | null => {
    for (const [bank, entries] of banks) {
      const entry = desk.take(bank, entries, (e) => test(e) && fits(e), `${seed}|${bank}`, undefined, by, isGuarded);
      if (entry) return entry;
    }
    return null;
  };
  const read = (test: (e: MatchPost) => boolean): MatchPost | null =>
    retakePost(desk, banks, (e) => test(e) && fits(e), c, [c.opp, tight(c.score), `${c.rank}위`], c.pressWord);
  const isNew = (e: MatchPost): boolean => !desk.isHeard(e.on);
  const post =
    (CUE_TESTS.run_end(c) ? unread((e) => e.on === 'run_end' && isNew(e), gradeNew) : null) ??
    unread(isNew, gradeNew) ??
    // the second voice of a page is there for something new; the first may say what a comment said before it says nothing
    (taken === undefined ? (read(isNew) ?? unread(() => true, grade) ?? read(() => true)) : null);
  return post && dressPost(desk, post, c);
}

export function composeQuotePost(desk: StoryDesk, q: StoryQuote, seed: string): ComposedPost | null {
  const fits = (e: (typeof QUOTE_POSTS)[number]): boolean => !e.fits || e.fits(q);
  const entry =
    desk.take('qp', QUOTE_POSTS, fits, `${seed}|qp`, undefined, gradePost(desk, q, q.quote)) ??
    retakePost(desk, [['qp', QUOTE_POSTS]], fits, q, [q.opp ?? q.who, q.who], q.quote);
  return entry && dressPost(desk, { ...entry, on: 'any' }, q);
}

interface PostTeller<C> {
  title: (c: C) => string;
  body: (c: C) => string;
  comments: (c: C) => Lines;
}
const linesOf = <C>(post: PostTeller<C>, c: C): string[] => [post.title(c), post.body(c), ...post.comments(c).map((line) => line.text)];

/**
 * A post is one joke from its title to its last comment, so it stands on a page as a whole or not at all. Words it
 * quotes (`quoted`) are in the article about them as well.
 */
export const gradePost =
  <C>(desk: StoryDesk, c: C, quoted?: string) =>
  (post: PostTeller<C>): LineGrade =>
    desk.grade(linesOf(post, c).map((line) => (quoted ? line.replaceAll(quoted, ' ') : line)));

function dressPost<C>(
  desk: StoryDesk,
  entry: PostTeller<C> & { id: string; on: StoryCue; boardTag: CommunityBoardTag; hotWeight?: number },
  c: C,
): ComposedPost {
  desk.print(...linesOf(entry, c));
  desk.hear(entry.on);
  return {
    id: entry.id,
    on: entry.on,
    boardTag: entry.boardTag,
    title: entry.title(c),
    body: entry.body(c),
    comments: [...entry.comments(c)],
    ...(entry.hotWeight ? { hotWeight: entry.hotWeight } : {}),
  };
}
