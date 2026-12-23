import { describe, expect, it } from 'vitest';
import { MATCH_CLOSERS } from '../data/news/closers';
import { CUE_TESTS, fitsMatch, isPlayoffInReach } from '../data/news/cues';
import { EUROPE_ARTICLES } from '../data/news/europeArticles';
import { ANALYST_COMMENTS, FAN_COMMENTS, MEME_COMMENTS, RIVAL_COMMENTS } from '../data/news/matchComments';
import { MATCH_POSTS } from '../data/news/matchPosts';
import { NON_WIN_ARTICLES } from '../data/news/nonWinArticles';
import { RIVALRY_ARTICLES } from '../data/news/rivalryArticles';
import { SPECIAL_POSTS } from '../data/news/specialPosts';
import { WIN_ARTICLES } from '../data/news/winArticles';
import {
  composeMatchComments,
  composeMatchPost,
  composeMatchReport,
  composeRelationStory,
  factsIn,
  pictureOf,
  repeatsReport,
  StoryDesk,
} from '../engine/storyDeskEngine';
import type { MatchComment, StoryContext, StoryCue } from '../types/storyContext';
import { fuzzMatch } from './storyFuzz';

const MATCHES = Array.from({ length: 2500 }, (_, i) => fuzzMatch(i + 1));
const REPORTS = new Map([...WIN_ARTICLES, ...NON_WIN_ARTICLES, ...EUROPE_ARTICLES].map((e) => [e.id, e]));
const COMMENTS: readonly MatchComment[] = [...FAN_COMMENTS, ...RIVAL_COMMENTS, ...ANALYST_COMMENTS, ...MEME_COMMENTS];
const BANKS: Record<string, ReadonlyArray<{ id: string }>> = {
  wa: WIN_ARTICLES,
  nw: NON_WIN_ARTICLES,
  eu: EUROPE_ARTICLES,
  rv: RIVALRY_ARTICLES,
  cl: MATCH_CLOSERS,
  cf: FAN_COMMENTS,
  cr: RIVAL_COMMENTS,
  ca: ANALYST_COMMENTS,
  cm: MEME_COMMENTS,
  mp: MATCH_POSTS,
  sp: SPECIAL_POSTS,
};
const RUNS: readonly StoryCue[] = ['run_end', 'win_run', 'unbeaten', 'loss_run', 'winless'];

/** A desk on which these entries of these banks were read long ago */
const worn = (banks: readonly string[], keep: readonly string[] = []): StoryDesk =>
  new StoryDesk(
    Object.fromEntries(
      banks.map((bank) => [bank, BANKS[bank].flatMap((e, at) => (keep.includes(e.id) ? [] : [at.toString(36).padStart(2, '0')])).join('')]),
    ),
  );

/** The bank entries behind the comments of an article */
const entriesOf = (c: StoryContext, lines: ReadonlyArray<{ text: string }>): MatchComment[] => {
  const texts = new Set(lines.map((line) => line.text));
  return COMMENTS.filter((e) => fitsMatch(e, c) && texts.has(e.text(c)));
};
const isByAFan = (e: MatchComment): boolean => !e.reply && (e.voice === 'fan' || e.voice === 'meme');

interface Page {
  c: StoryContext;
  relation: ReturnType<typeof composeRelationStory>;
  report: NonNullable<ReturnType<typeof composeMatchReport>>;
  post: ReturnType<typeof composeMatchPost>;
}
/** All that stands about one match, in the order the paper writes it */
const pageOf = (c: StoryContext, seed: string, desk = new StoryDesk()): Page => {
  const relation = composeRelationStory(desk, c, seed);
  const report = composeMatchReport(desk, c, seed, relation ? `${relation.headline} ${relation.body}` : undefined)!;
  return { c, relation, report, post: composeMatchPost(desk, c, seed, true) };
};
const linesOf = ({ relation, report, post }: Page): string[] =>
  [relation, report].flatMap((a) => (a ? [`${a.headline} ${a.body}`, ...a.comments.map((x) => x.text)] : [])).concat(post ? [`${post.title} ${post.body}`, ...post.comments.map((x) => x.text)] : []);

describe('v13.1.0 길었던 기록이 끝난 날', () => {
  const ends = MATCHES.filter(CUE_TESTS.run_end);

  it('경기 기사는 그 이야기부터 하고, 마무리 문장은 같은 기록을 다시 세지 않는다', () => {
    for (const result of ['W', 'L', 'D']) expect(ends.filter((c) => c.result === result).length, result).toBeGreaterThan(10);
    const made = ends.map((c, i) => ({ c, report: composeMatchReport(new StoryDesk(), c, `e${i}`)! }));
    expect(made.filter(({ report }) => report.cue !== 'run_end').map(({ report }) => report.id)).toEqual([]);
    const twice = made.filter(({ c, report }) => /무패|무승|연승|연패|내리|경기째|이긴 (?:뒤|것)|지지 않/.test(report.body.slice(REPORTS.get(report.id)!.body(c).length)));
    expect(twice.map(({ report }) => report.body)).toEqual([]);
  });

  it('라이벌로 굳어진 팀이 아니면 두 팀 이야기로 그날을 가리지 않는다', () => {
    const small = (c: StoryContext, i: number): boolean => ['heated', 'ex_quiet'].includes(composeRelationStory(new StoryDesk(), c, `s${i}`)?.cue ?? '');
    expect(ends.filter(small)).toEqual([]);
    expect(ends.map((c) => ({ ...c, ended: undefined })).filter(small).length).toBeGreaterThan(5);
    expect(ends.some((c, i) => composeRelationStory(new StoryDesk(), c, `s${i}`)?.cue === 'rival')).toBe(true);
  });

  it('게시판도 그 이야기를 하고, 기사 밑 팬 댓글은 같은 말을 먼저 하지 않는다', () => {
    const pages = ends.filter((c) => c.left >= 1 && SPECIAL_POSTS.some((e) => e.on === 'run_end' && fitsMatch(e, c))).map((c, i) => pageOf(c, `p${i}`));
    // a page may hold the props of the post already
    const others = pages.filter((page) => page.post?.on !== 'run_end');
    expect(others.length / pages.length).toBeLessThan(0.05);
    const early = pages.filter(({ c, relation, report }) => entriesOf(c, [...(relation?.comments ?? []), ...report.comments]).some((e) => isByAFan(e) && RUNS.includes(e.on)));
    expect(early.map((page) => page.report.comments)).toEqual([]);
    // the second post is about something else, however the run is counted
    const second = ends.map((c, i) => composeMatchPost(new StoryDesk(), c, `q${i}`, false, 'run_end'));
    expect(second.filter((post) => post && RUNS.includes(post.on))).toEqual([]);
    // when the posts are read, a fan under the article tells it
    const read = ends.map((c, i) => ({ c, report: composeMatchReport(worn(['sp', 'mp']), c, `r${i}`)! }));
    expect(read.some(({ c, report }) => entriesOf(c, report.comments).some((e) => isByAFan(e) && e.on === 'run_end'))).toBe(true);
  });
});

describe('v13.1.0 그날 가장 큰 일', () => {
  /** A desk of season 2 that read every report in season 1 */
  const place = (at: number): string => at.toString(36).padStart(2, '0');
  const readBefore = Object.fromEntries(['wa', 'nw', 'eu'].map((bank) => [bank, [36 * 36 - 1, ...BANKS[bank].keys()].map(place).join('')]));
  const nextSeason = (): StoryDesk => new StoryDesk(readBefore, 2);

  it('긴 기록이 끝난 날의 기사는 지난 시즌에 읽은 문장이라도 다시 나온다', () => {
    const ends = MATCHES.filter((c) => CUE_TESTS.run_end(c) && Math.abs(c.us - c.them) < 5);
    const told = ends.filter((c) => composeMatchReport(nextSeason(), c, 'back')?.cue === 'run_end');
    expect(ends.length).toBeGreaterThan(20);
    expect(told.length / ends.length).toBeGreaterThan(0.9);
  });

  it('다섯 골 차 경기를 막판 퇴장이나 점유율로 전하지 않는다', () => {
    const small = MATCHES.filter((c) => c.comp === 'league' && Math.abs(c.us - c.them) >= 5)
      .map((c) => composeMatchReport(nextSeason(), c, 'big'))
      .filter((report) => report && /^(red_us|red_them|win|loss|clean)$/.test(report.cue));
    expect(small.map((report) => report!.headline)).toEqual([]);
  });

  it('유럽에서 24위를 따라잡을 수 없게 된 밤에는 그 소식을 전하고, 올라갈 계단을 세지 않는다', () => {
    const nights = MATCHES.filter((c) => c.comp === 'ucl' && !c.ko && c.left >= 1 && !isPlayoffInReach(c));
    expect(nights.length).toBeGreaterThan(20);
    for (const c of nights) {
      const page = pageOf(c, 'out');
      expect(page.report.id).toBe('eu-europe-49');
      expect(linesOf(page).join(' / ')).not.toMatch(/계단(?:을|이) 더|올라가야|안에만 들면|저 줄 위로/);
    }
    const alive = MATCHES.filter((c) => c.comp === 'ucl' && !c.ko && c.left >= 1 && isPlayoffInReach(c));
    expect(alive.filter((c) => /탈락 확정|닿지 않습니다/.test(linesOf(pageOf(c, 'in')).join(' '))).map((c) => c.score)).toEqual([]);
  });

  it('같은 시간에 두 골이 났으면 득점 시간에도 두 골이라고 적는다', () => {
    const c = MATCHES.find((x) => fitsMatch(REPORTS.get('eu-europe-12')!, x))!;
    const twin = { ...c.oppGoals[0], minute: 6 };
    const night: StoryContext = { ...c, them: 4, us: 0, goals: [], oppGoals: [twin, { ...twin }, { ...twin, minute: 69 }, { ...twin, minute: 71 }] };
    expect(REPORTS.get('eu-europe-12')!.body(night)).toContain('6분(두 골), 69분, 71분');
  });
});

describe('v13.1.0 기자에게 한 큰소리의 결과', () => {
  const word = '홈에서 비길 생각으로 나가는 감독은 여기 없습니다. 이기러 갑니다.';
  const said = (c: StoryContext): StoryContext => ({ ...c, pledge: undefined, pressWord: word });
  const plain = MATCHES.filter((c) => !c.rivalry && !c.ko && c.comp === 'league').slice(0, 120).map(said);
  /** Won and out, lost and through, or a draw that a cup night did not leave a draw */
  const otherWay = MATCHES.filter(
    (c) => (c.ko?.state === 'out' && c.result !== 'L') || (c.ko?.state === 'adv' && c.result !== 'W') || (c.comp === 'cup' && c.result === 'D'),
  ).map(said);

  it('라이벌이 아닌 팀과의 경기라도 큰소리의 결과가 두 팀 기사로 가장 먼저 나온다', () => {
    expect(plain.length).toBeGreaterThan(50);
    plain.forEach((c, i) => {
      const story = composeRelationStory(new StoryDesk(), c, `w${i}`)!;
      expect(story.cue).toBe('press_word');
      expect(story.priority).toBe(102);
      expect(story.body).toContain(word);
      expect(pictureOf(c, story.cue, `w${i}`, story.headline)).toBeNull();
    });
  });

  it('기사에 실린 그 말을 게시글도 옮겨 적을 수 있고, 두 번째 게시글은 다른 이야기를 한다', () => {
    const pages = plain.map((c, i) => pageOf(c, `v${i}`));
    // these two open with his words, and so do the posts
    const opened = pages.filter((page) => ['rv-press_word-1', 'rv-press_word-4'].includes(page.relation?.id ?? ''));
    expect(opened.filter((page) => page.post?.on === 'press_word' && page.post.body.includes(word)).length).toBeGreaterThan(3);
    expect(plain.filter((c, i) => composeMatchPost(new StoryDesk(), c, `x${i}`, true, 'press_word')?.on === 'press_word')).toEqual([]);
  });

  it('이기고도 떨어졌거나 지고도 올라간 날에는 맞았다고도 틀렸다고도 하지 않는다', () => {
    expect(otherWay.filter((c) => c.result === 'W').length).toBeGreaterThan(2);
    expect(otherWay.filter((c) => c.result === 'L').length).toBeGreaterThan(2);
    otherWay.forEach((c, i) => {
      const { relation, report, post } = pageOf(c, `t${i}`);
      expect(relation?.cue).not.toBe('press_word');
      expect(post?.on).not.toBe('press_word');
      expect(entriesOf(c, [...(relation?.comments ?? []), ...report.comments]).filter((e) => e.on === 'press_word')).toEqual([]);
    });
  });
});

describe('v13.1.0 경기 기사의 끝 문장', () => {
  const lastOf = (body: string): string => body.slice(body.lastIndexOf('다. ') + 1).replace(/^\. /, '');
  const AHEAD = ['wa-win_run-5', 'wa-narrow-13', 'wa-two_up-17', 'wa-win-6', 'nw-winless-5', 'nw-heavy_loss-14', 'nw-score_draw-19', 'nw-loss-10', 'nw-goalless-6', 'eu-ko_first-1', 'eu-ko_first-18'];

  it('다음 경기를 내다보며 끝난 기사에 오늘 경기의 숫자를 덧붙이지 않는다', () => {
    const seen = new Set<string>();
    const late: string[] = [];
    for (const id of AHEAD) {
      const entry = REPORTS.get(id)!;
      // everything else has been read, so the paper has only this one left
      MATCHES.filter((c) => fitsMatch(entry, c)).slice(0, 12).forEach((c, i) => {
        const made = composeMatchReport(worn(['wa', 'nw', 'eu'], [id]), c, `a${i}`);
        if (made?.id !== id) return;
        seen.add(id);
        if (!made.body.endsWith(lastOf(entry.body(c)))) late.push(`${id}: ${made.body}`);
      });
    }
    expect(late).toEqual([]);
    expect([...seen].sort()).toEqual([...AHEAD].sort());
  });

  it('그날 꼭 전할 소식은 내다보는 문장 앞에 들어간다', () => {
    const entry = REPORTS.get('wa-win_run-5')!;
    const spotless = MATCHES.filter((c) => fitsMatch(entry, c)).map((c) => ({ ...c, round: 20, left: 18, winRun: 4, unbeatenRun: 20, winlessRun: 0, lossRun: 0, ended: undefined }));
    expect(spotless.length).toBeGreaterThan(3);
    spotless.forEach((c, i) => {
      const { body } = composeMatchReport(worn(['wa', 'nw', 'eu'], ['wa-win_run-5']), c, `n${i}`)!;
      expect(body).toMatch(/무패|진 적|지지 않|진 경기/);
      expect(body.endsWith(lastOf(entry.body(c)))).toBe(true);
    });
  });

  it('연장과 라운드 번호는 한 기사에서 한 번만 말한다', () => {
    expect(repeatsReport('연장전에서 두 번째 골이 나왔습니다', '90분으로는 모자라 연장까지 치른 경기였습니다.')).toBe(true);
    expect(repeatsReport('1-0으로 이긴 13라운드가 그런 경기입니다', '13라운드까지 쌓은 승점은 30점입니다')).toBe(true);
    expect(repeatsReport('1-0으로 이긴 13라운드가 그런 경기입니다', '이런 골은 3라운드 뒤로 처음입니다')).toBe(false);
    expect(repeatsReport('1-0으로 이긴 13라운드가 그런 경기입니다', '90분으로는 모자라 연장까지 치른 경기였습니다.')).toBe(false);
  });

  it('우승 경쟁 기사가 승점과 순위를 말했으면 경기 기사는 그 둘로 된 글을 맨 나중에 고른다', () => {
    const table = ['eu-duel-19', 'eu-duel-20'];
    const duels = MATCHES.filter((c) => table.some((id) => fitsMatch(REPORTS.get(id)!, c)));
    expect(duels.length).toBeGreaterThan(20);
    const race = (c: StoryContext): string => `맞대결을 잡았습니다. 승점 ${c.points}점으로 ${c.rank}위입니다.`;
    const again = duels.flatMap((c, i) => {
      const { headline, body } = composeMatchReport(new StoryDesk(), c, `d${i}`, race(c))!;
      return `${headline} ${body}`.includes(`${c.points}점`) && `${headline} ${body}`.includes(`${c.rank}위`) ? [body] : [];
    });
    expect(again).toEqual([]);
    // nothing else is left: better this than no report
    const only = duels.map((c, i) => composeMatchReport(worn(['wa', 'nw', 'eu'], table), c, `d${i}`, race(c))?.id ?? '');
    expect(only.filter((id) => !table.includes(id))).toEqual([]);
  });
});

describe('v13.1.0 한 지면에서 같은 사실과 같은 농담은 한 번', () => {
  const pages = MATCHES.slice(0, 1500).map((c, i) => pageOf(c, `g${i}`));

  it('한 팬이 말한 첫 골, 선방, 연속 기록을 다른 팬이 다시 말하지 않는다', () => {
    const subjects: ReadonlyArray<readonly StoryCue[]> = [RUNS, ['first_goal'], ['keeper']];
    const again: string[] = [];
    const told = subjects.map(() => 0);
    for (const { c, relation, report, post } of pages) {
      const fans = entriesOf(c, [...(relation?.comments ?? []), ...report.comments]).filter(isByAFan);
      subjects.forEach((cues, i) => {
        const ids = [...fans.filter((e) => cues.includes(e.on)).map((e) => e.id), ...(post && cues.includes(post.on) ? [post.id] : [])];
        if (ids.length > 0) told[i] += 1;
        if (ids.length > 1) again.push(ids.join(' '));
      });
    }
    expect(again).toEqual([]);
    expect(Math.min(...told)).toBeGreaterThan(20);
  });

  it('할 말이 하나뿐이어도 기사 밑 댓글은 두 개 아래로 줄지 않는다', () => {
    MATCHES.filter(CUE_TESTS.winless).slice(0, 60).forEach((c, i) => {
      const desk = worn(['cf', 'cr', 'ca', 'cm']);
      // every line has a number that stands on the page
      desk.isOldNews = () => true;
      expect(composeMatchComments(desk, c, 'winless', `m${i}`)).toHaveLength(2);
    });
    expect(pages.filter((page) => page.report.comments.length < 3)).toEqual([]);
  });

  it('두 팀의 전적과 골 기록은 어떻게 적든 같은 사실로 세고 한 번만 싣는다', () => {
    expect(factsIn('통산으로는 4승 0무 2패')).toEqual(factsIn('통산 4승 2패'));
    expect(factsIn('통산 0승 3무 1패')).toEqual(factsIn('전적은 3무 1패'));
    expect(factsIn('맞대결 전적은 이제 5패입니다')).toEqual(factsIn('0승 0무 5패'));
    expect(factsIn('통산 4승 1무 2패')).not.toEqual(factsIn('통산 4승 2패'));
    const goals = factsIn('트루아 AC전에서 넣은 골은 통산 10골, 내준 골은 2골입니다');
    expect(goals).toHaveLength(2);
    expect(factsIn('득점 10, 실점 2')).toEqual(goals);
    expect(factsIn('넣은 게 10골, 먹은 게 2골')).toEqual(goals);
    const again: string[] = [];
    let counted = 0;
    for (const page of pages) {
      const seen = new Set<string>();
      for (const line of linesOf(page)) {
        const records = [...new Set(factsIn(line).filter((fact) => fact.startsWith('record')))];
        counted += records.length;
        again.push(...records.filter((fact) => seen.has(fact)).map(() => line));
        for (const fact of records) seen.add(fact);
      }
    }
    expect(again).toEqual([]);
    expect(counted).toBeGreaterThan(80);
    // a post on the record waits for a page without it
    const entry = SPECIAL_POSTS.find((e) => e.id === 'sp-rival-13')!;
    const beaten = MATCHES.filter((c) => c.rivalry && fitsMatch(entry, c));
    expect(beaten.length).toBeGreaterThan(3);
    beaten.forEach((c, i) => {
      const { w, d, l } = c.rivalry!;
      const [fresh, told] = [worn(['sp'], [entry.id]), worn(['sp'], [entry.id])];
      told.print(`맞대결 전적은 ${[w && `${w}승`, d && `${d}무`, l && `${l}패`].filter(Boolean).join(' ')}입니다.`);
      expect(composeMatchPost(fresh, c, `b${i}`, true)?.id).toBe(entry.id);
      expect(composeMatchPost(told, c, `b${i}`, true)?.id).not.toBe(entry.id);
    });
  });

  it('지난 시즌의 같은 경기는 어떤 조사가 붙든 한 번만 떠올린다', () => {
    const desk = new StoryDesk();
    desk.print('지난 시즌 15라운드의 칼리아리전은 86분 골로 갈렸습니다.');
    expect(desk.isRemembered('그날을 나는 정확히 안다. 지난 시즌 15라운드, 86분')).toBe(true);
    expect(desk.isRemembered('지난 시즌 16라운드, 86분')).toBe(false);
  });

  it('숫자를 대는 댓글은 지면에 이미 있는 숫자만으로 서지 않는다', () => {
    expect(factsIn('여덟 경기에서 얻은 승점은 4점입니다')).toEqual(factsIn('31위까지 승점 4점').slice(1));
    const again: string[] = [];
    let counted = 0;
    for (const { c, relation, report } of pages) {
      const seen = new Set<string>();
      for (const a of [relation, report]) {
        if (!a) continue;
        for (const fact of factsIn(`${a.headline} ${a.body}`)) seen.add(fact);
        for (const line of a.comments) {
          const facts = factsIn(line.text);
          if (facts.length > 0 && entriesOf(c, [line])[0]?.voice === 'analyst') {
            counted += 1;
            if (facts.every((fact) => seen.has(fact))) again.push(line.text);
          }
          for (const fact of facts) seen.add(fact);
        }
      }
    }
    expect(again).toEqual([]);
    expect(counted).toBeGreaterThan(200);
  });

  it('같은 순간이나 같은 칸을 읽어 주는 글은 어느 은행에 있든 하나만 나온다', () => {
    const pairs: ReadonlyArray<readonly [string, string]> = [
      ['cf-hat-1', 'ca-hat-1'],
      ['wa-hat-1', 'cm-hat-2'],
      ['wa-hat-2', 'mp-hat-1'],
      ['cm-rout-4', 'cf-rout-10'],
      ['cf-rout-10', 'mp-rout-8'],
      ['mp-rout-8', 'mp-rout-10'],
      ['ca-clean-1', 'ca-keeper-2'],
      ['cm-first_goal-1', 'cm-first_goal-2'],
      ['wa-brace-3', 'cf-brace-1'],
      ['nw-heavy_loss-6', 'ca-heavy_loss-9'],
      ['nw-late_loss-1', 'cm-late_loss-2'],
      ['eu-ko_first-18', 'sp-kofirst-3'],
      ['eu-duel-9', 'ca-duel-1'],
      ['rv-exassist-5', 'ca-ex_assist-1'],
    ];
    const open = pairs.filter(([a, b]) => {
      const desk = new StoryDesk();
      const [bank, other] = [BANKS[a.split('-')[0]], BANKS[b.split('-')[0]]];
      desk.use(a.split('-')[0], bank, bank.findIndex((e) => e.id === a));
      return !desk.isJokeTold(other.find((e) => e.id === b));
    });
    expect(open).toEqual([]);
  });
});
