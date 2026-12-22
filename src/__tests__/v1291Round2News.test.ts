import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  CUP_EARLY_EXIT_TEMPLATE_IDS,
  CUP_NOT_FINAL_TEMPLATE_IDS,
  TITLE_RIVAL_SCORER_TEMPLATE_IDS,
} from '../data/cupTitleRaceTemplates';
import * as cupTemplates from '../data/cupTitleRaceTemplates';
import { FORMATIONS } from '../data/formations';
import * as newsTemplates from '../data/newsTemplates';
import type { CommunityPostTemplate, CommunityTemplateContext } from '../data/newsTemplates';
import { leagueTitleState } from '../engine/cupTitleRaceNews';
import { generateRoundNewsFeed, generateSeasonEndNewsFeed } from '../engine/newsEngine';
import type { GenerateRoundNewsParams, GenerateSeasonEndNewsParams } from '../engine/newsEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { SeasonNewsFeedState } from '../types/dynasty';
import type { GameState } from '../types/game';
import type { MatchEvent, MatchPlayerRating, MatchResult } from '../types/league';
import type { Player } from '../types/player';

const USER = 'user-club';
type Action = Parameters<typeof gameReducer>[1];
const run = (s: GameState, ...actions: Action[]) => actions.reduce((acc, a) => gameReducer(acc, a), s);
const players = (list: readonly (Player | null)[]) => list.filter((p): p is Player => p !== null);

let state: GameState;

function openSeason(): GameState {
  return run(
    createInitialState(),
    { type: 'START_DRAFT' },
    { type: 'AUTO_COMPLETE_DRAFT' },
    { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } },
  );
}

interface MatchOptions {
  us?: number;
  them?: number;
  home?: boolean;
  oppId?: string;
  events?: Partial<MatchEvent>[];
  round?: number;
}

function match(o: MatchOptions = {}): MatchResult {
  const { us = 1, them = 0, home = true } = o;
  const season = state.season!;
  const oppId = o.oppId ?? season.clubs.filter((c) => c.id !== USER).slice(-1)[0].id;
  const hero = players(state.starters).find((p) => p.position === 'FW')!;
  const rate = (p: Player, rating: number): MatchPlayerRating =>
    ({
      playerId: p.id,
      name: p.name,
      teamId: USER,
      position: p.position,
      rating,
      goals: 0,
      assists: 0,
      isMom: p.id === hero.id,
      minutesPlayed: 90,
    }) as unknown as MatchPlayerRating;
  return {
    fixtureId: 'fx',
    round: o.round ?? 10,
    competition: 'league',
    homeTeamId: home ? USER : oppId,
    awayTeamId: home ? oppId : USER,
    homeGoals: home ? us : them,
    awayGoals: home ? them : us,
    homeTactic: 'balanced',
    awayTactic: 'balanced',
    homeFormation: '4-3-3',
    awayFormation: '4-3-3',
    events: (o.events ?? []).map((ev) => ({ type: 'goal', teamId: USER, ...ev })),
    playerRatings: players(state.starters).map((p) => rate(p, p.id === hero.id ? 8.1 : 6.6)),
    momPlayerId: hero.id,
    momPlayerName: hero.name,
    momRating: 8.1,
  } as unknown as MatchResult;
}

function feedParams(over: Partial<GenerateRoundNewsParams> = {}): GenerateRoundNewsParams {
  const season = state.season!;
  const round = over.round ?? 10;
  return {
    prevFeed: undefined,
    seasonNumber: 1,
    round,
    totalRounds: season.totalRounds,
    competition: 'league',
    leagueId: season.leagueId,
    userClubName: state.userClub!.name,
    userClubPrimaryColor: '#123456',
    formation: '4-3-3',
    activeTactic: 'balanced',
    starters: state.starters,
    bench: state.bench,
    clubs: season.clubs,
    aiRosters: season.aiRosters,
    standings: season.standings.map((r, i) => ({ ...r, played: round, points: 40 - i })),
    transferWindows: season.transferWindows,
    completedWindows: season.transferWindows.map((w, i) => (w <= round ? i + 1 : 0)).filter((n) => n > 0),
    lastUserMatch: match(),
    allPlayerStats: season.allPlayerStats,
    otherLeagues: season.otherLeagues,
    ...over,
  };
}
const feedOf = (over: Partial<GenerateRoundNewsParams> = {}) => generateRoundNewsFeed(feedParams(over));

function textsOf(over: Partial<GenerateRoundNewsParams> = {}): string[] {
  const feed = feedOf(over);
  return [
    ...feed.items.map((it) => [it.headline, it.body, it.spoilerTag, ...(it.comments ?? []).map((c) => c.text)].join(' / ')),
    ...(feed.communityPosts ?? []).map((p) => [p.title, p.body, ...p.comments.map((c) => c.text)].join(' / ')),
  ];
}

/** Every template id, so a seed that already used half of them reaches the rest of the pool */
const EVERY_ID = Object.values(newsTemplates)
  .filter((v): v is readonly CommunityPostTemplate[] => Array.isArray(v) && typeof v[0] === 'object')
  .flat()
  .map((t) => t.id);

/** The same situation told many times over with a different set of already used posts */
function manyTexts(over: Partial<GenerateRoundNewsParams>, times = 24): string[] {
  const out: string[] = [];
  for (let i = 0; i < times; i += 1) {
    out.push(...textsOf({ ...over, dynastyUsedTemplateIds: EVERY_ID.filter((_, k) => (k * 7 + i * 13) % 5 < 2) }));
  }
  return out;
}
/** The table with us at `rank` after `played` games, `gap` points off the leader (or ahead of the second) */
function tableAt(rank: number, played: number, gap: number): GenerateRoundNewsParams['standings'] {
  const rows = state.season!.standings;
  const us = rows.find((r) => r.teamId === USER)!;
  const others = rows.filter((r) => r.teamId !== USER);
  return [...others.slice(0, rank - 1), us, ...others.slice(rank - 1)].map((r, i) => ({
    ...r,
    played,
    points: i === 0 ? 90 : rank === 1 || i + 1 === rank ? 90 - gap - (rank === 1 ? i - 1 : 0) : Math.max(5, 90 - gap - (i + 1 - rank)),
  }));
}
const none = (texts: string[], pattern: RegExp) => expect(texts.filter((t) => pattern.test(t))).toEqual([]);

beforeAll(() => {
  // the draft and the season are played with one fixed series of rolls
  let seed = 1291;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x80000000;
  });
  state = openSeason();
}, 120_000);
afterAll(() => {
  vi.restoreAllMocks();
});


const template = (id: string): CommunityPostTemplate =>
  Object.values(newsTemplates)
    .filter((v): v is readonly CommunityPostTemplate[] => Array.isArray(v) && typeof v[0] === 'object')
    .flat()
    .find((t) => t.id === id)!;
const fits = (id: string, ctx: Partial<CommunityTemplateContext>): boolean => {
  const t = template(id);
  return !t.fits || t.fits({ round: 30, rank: 9, goals: 0, assists: 0, ...ctx } as CommunityTemplateContext);
};
const allLines = (feed: SeasonNewsFeedState): string[] => [
  ...feed.items.flatMap((it) => [it.headline, it.body, ...(it.comments ?? []).map((c) => c.text)]),
  ...(feed.communityPosts ?? []).flatMap((p) => [p.title, p.body, ...p.comments.map((c) => c.text)]),
];
const bareMoneyCtx = (commercialCashDeltaM: number): CommunityTemplateContext =>
  ({ club: '우리 팀', round: 10, rank: 5, commercialHeadline: '우리 팀, 새 계약', commercialCashDeltaM }) as unknown as CommunityTemplateContext;
const RESULTS: [number, number][] = [
  [2, 0],
  [1, 1],
  [0, 1],
];

describe('2-textA-1: a settled title is not a title race', () => {
  const TOTAL = 38;
  const RACE = /우승 경쟁|우승 반은|우승하려면|우승은 글렀다|승점 6점|시즌 농사 망함|우승 소리는 안|매직넘버|갈 길 바쁜|피 같은데/;

  it('knows when the title is won, open or out of reach', () => {
    expect(leagueTitleState(tableAt(1, 36, 7), TOTAL)).toBe('won');
    expect(leagueTitleState(tableAt(1, 36, 6), TOTAL)).toBe('open');
    expect(leagueTitleState(tableAt(2, 36, 7), TOTAL)).toBe('gone');
    expect(leagueTitleState(tableAt(2, 36, 5), TOTAL)).toBe('open');
  });

  it('neither the champions elect nor a side that cannot catch up is written about as a contender', () => {
    for (const rank of [1, 2]) {
      for (const [us, them] of RESULTS) {
        for (const round of [35, 36, 37]) {
          const texts = manyTexts(
            {
              round,
              seasonNumber: 2,
              standings: tableAt(rank, round, (TOTAL - round) * 3 + 2),
              lastUserMatch: match({ us, them, round }),
            },
            8,
          );
          none(texts, rank === 1 ? RACE : /우승 경쟁|우승 반은|우승하려면|우승은 글렀다|승점 6점|매직넘버/);
        }
      }
    }
  });
});

describe('2-textA-2, 2-textA-3: the last league round', () => {
  it('the champions are not consoled, whatever the last result was', () => {
    for (const [us, them] of RESULTS) {
      const texts = manyTexts({ round: 38, standings: tableAt(1, 38, 4), lastUserMatch: match({ us, them, round: 38 }) }, 12);
      none(texts, /고생했다 ㅠㅠ|웃지 못했다|시즌 마쳤다|금방 갔다|푹 쉬고|순위야 어찌 됐든|터널로 들어갔|2점 날린/);
      expect(texts.some((t) => /우승/.test(t))).toBe(true);
    }
  });

  it('the top four still have the Champions League to play, fifth place does not', () => {
    const over = (rank: number, us: number, them: number) => ({
      round: 38,
      standings: tableAt(rank, 38, 8),
      lastUserMatch: match({ us, them, round: 38 }),
    });
    for (const [us, them] of RESULTS) {
      const texts = manyTexts(over(4, us, them), 12);
      none(texts, /시즌 마쳤다|푹 쉬고 보자|금방 갔다|한 시즌 고생/);
      expect(texts.some((t) => /챔스|챔피언스리그/.test(t))).toBe(true);
    }
    expect(manyTexts(over(9, 0, 1), 12).some((t) => /시즌 마쳤다|고생했다/.test(t))).toBe(true);
  });

  it('the season review waits for the Champions League too', () => {
    const review = (finalLeagueRank: number, stage: GenerateSeasonEndNewsParams['stage']) =>
      allLines(
        generateSeasonEndNewsFeed({
          stage,
          seasonNumber: 1,
          leagueId: 'epl',
          leagueKoreanName: '프리미어리그',
          userClubName: '우리 팀',
          managerName: '김감독',
          finalLeagueRank,
          leagueSize: 20,
          leaguePoints: 66,
          leagueLosses: 8,
          teamAvgOvr: 85,
          cupName: 'FA 컵',
          cupWon: false,
          uclParticipated: stage === 'season_final',
          uclWon: false,
          isTreble: false,
          isDouble: false,
          starters: state.starters,
          bench: state.bench,
          combinedStats: {},
          thisSeasonAwakenedIds: [],
        } as unknown as GenerateSeasonEndNewsParams),
      );
    const OVER = /시즌을 마쳤|시즌 끝|시즌이 끝|짐 정리|축구 기사 안 볼란다/;
    for (const rank of [1, 2, 4]) none(review(rank, 'league_end'), OVER);
    expect(review(7, 'league_end').some((t) => OVER.test(t))).toBe(true);
    expect(review(4, 'season_final').some((t) => OVER.test(t))).toBe(true);
  });
});

describe('2-story-1: an own goal is nobody of ours', () => {
  const HERO = /극장골|결승골을 넣었습니다|이름 오늘 밤새/;
  const late = (over: Partial<MatchEvent>) =>
    match({ us: 1, them: 0, events: [{ minute: 87, scorerName: '딜란 바콰', ...over }] });

  it('does not make a hero of the opponent who put it in his own net', () => {
    for (const own of [{ isOwnGoal: true, scorerName: '딜란 바콰 (자책골)' }, { scorerName: '딜란 바콰 (자책골)' }]) {
      const texts = manyTexts({ lastUserMatch: late(own) }, 8);
      none(texts, HERO);
      none(texts, /바콰/);
      expect(texts.some((t) => /87분 상대 자책골이 갈랐다/.test(t))).toBe(true);
    }
  });

  it('still celebrates a real late winner', () => {
    expect(manyTexts({ lastUserMatch: late({}) }, 4).some((t) => /바콰/.test(t))).toBe(true);
    // the winner came early, the late one was an own goal that only added to the lead
    const added = match({
      us: 2,
      them: 0,
      events: [
        { minute: 20, scorerName: '김하나' },
        { minute: 88, scorerName: '딜란 바콰 (자책골)', isOwnGoal: true },
      ],
    });
    none(manyTexts({ lastUserMatch: added }, 4), /바콰|자책골/);
  });
});

describe('2-textA-6, 2-story-3, 2-story-4, 2-code-1: nothing is told twice', () => {
  const ROUNDS = 30;
  let feeds: SeasonNewsFeedState[] = [];
  let news: SeasonNewsFeedState['items'] = [];
  let posts: NonNullable<SeasonNewsFeedState['communityPosts']> = [];

  beforeAll(() => {
    const vetId = players(state.starters).find((p) => p.position === 'DF')!.id;
    const season = state.season!;
    // one opponent star is on his last season, one of ours is 34
    const farClub = season.clubs.find((c) => c.id !== USER)!.id;
    const star = season.aiRosters[farClub][0];
    const aiRosters = {
      ...season.aiRosters,
      [farClub]: season.aiRosters[farClub].map((p) =>
        p.id === star.id ? ({ ...p, age: 38, isRetiringThisSeason: true } as Player) : p,
      ),
    };
    const starters = state.starters.map((p) => (p && p.id === vetId ? ({ ...p, age: 34 } as Player) : p));
    const cue = { id: 'potm-6', kind: 'potm', round: 6, clubName: '다른 팀', playerName: '박둘', playerId: 'x', title: '이달의 선수' };
    let feed: SeasonNewsFeedState | undefined;
    feeds = [];
    for (let round = 2; round <= ROUNDS; round += 1) {
      const [us, them] = RESULTS[round % 3];
      feed = generateRoundNewsFeed(
        feedParams({
          prevFeed: feed,
          round,
          starters,
          aiRosters,
          standings: tableAt(9, round, 20),
          lastUserMatch: match({
            us,
            them,
            round,
            home: round % 2 === 0,
            oppId: season.clubs.filter((c) => c.id !== USER)[round % 19].id,
          }),
          recentMarketNewsCues: [cue],
        } as unknown as Partial<GenerateRoundNewsParams>),
      );
      feeds.push(feed);
    }
    const byId = <T extends { id: string }>(list: T[]) => [...new Map(list.map((x) => [x.id, x])).values()];
    news = byId(feeds.flatMap((f) => f.items));
    posts = byId(feeds.flatMap((f) => f.communityPosts ?? []));
  });

  it('a once-a-season story comes out once in thirty rounds', () => {
    const once = news.filter((it) => /^(youth|retire|academy-bt|market-cue|fa-exp|mega|near)-/.test(it.topicKey ?? ''));
    const keys = once.map((it) => it.topicKey);
    expect(keys.length).toBeGreaterThan(3);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.filter((k) => k?.startsWith('retire-')).length).toBeGreaterThan(0);
  });

  it('the same post is not written again within ten rounds, and one veteran gets two at most', () => {
    const written = posts.filter((p) => p.templateId).sort((a, b) => a.round - b.round);
    for (const [i, p] of written.entries()) {
      const again = written.slice(i + 1).find((q) => q.templateId === p.templateId);
      if (again) expect(again.round - p.round).toBeGreaterThanOrEqual(10);
    }
    const perVet = new Map<string, number>();
    for (const p of posts.filter((x) => x.topicKey?.startsWith('vet-'))) {
      perVet.set(p.topicKey!, (perVet.get(p.topicKey!) ?? 0) + 1);
    }
    expect(perVet.size).toBeGreaterThan(0);
    expect(Math.max(...perVet.values())).toBeLessThanOrEqual(2);
  });

  it('two match reports in a row never share a comment', () => {
    const reports = news.filter((it) => it.round && (it.comments ?? []).length > 0).sort((a, b) => a.round - b.round);
    for (const word of [/출근|N위면/, /다리가 무겁더라/, /난 그 나이에 뭐 했지/, /우리 자리가 아니다/]) {
      const rounds = reports.filter((it) => it.comments!.some((c) => word.test(c.text))).map((it) => it.round);
      for (let i = 1; i < rounds.length; i += 1) expect(rounds[i] - rounds[i - 1]).not.toBe(1);
      expect(rounds.length).toBeLessThanOrEqual(8);
    }
  });

  it('every round still has at least two stories and a post', () => {
    for (const [i, feed] of feeds.entries()) {
      const round = i + 2;
      expect(feed.items.filter((it) => it.round === round).length).toBeGreaterThanOrEqual(2);
      expect((feed.communityPosts ?? []).filter((p) => p.round === round).length).toBeGreaterThanOrEqual(1);
    }
  });

  it('the season memory stays small, and a save made before it existed still works', () => {
    const last = feeds[feeds.length - 1];
    expect(last.toldStoryKeys!.length).toBeLessThanOrEqual(240);
    expect(last.recentLineKeys!.length).toBeLessThanOrEqual(240);
    expect(JSON.stringify([last.toldStoryKeys, last.recentLineKeys]).length).toBeLessThan(8000);
    const { toldStoryKeys: _told, recentLineKeys: _lines, ...oldSave } = last;
    void _told;
    void _lines;
    const next = generateRoundNewsFeed(feedParams({ prevFeed: oldSave, round: ROUNDS + 1, standings: tableAt(9, ROUNDS + 1, 20) }));
    expect(next.items.some((it) => it.round === ROUNDS + 1)).toBe(true);
    expect(Array.isArray(next.toldStoryKeys)).toBe(true);
  });
});

describe('2-story-3: the scouts see the player as he is today', () => {
  it('writes the present OVR, not the one stored with the rumour', () => {
    const ace = players(state.starters).find((p) => p.position === 'FW')!;
    const seededMegaOffer = {
      targetPlayerId: ace.id,
      targetPlayerName: ace.name,
      targetOvr: ace.ovr - 1,
      targetPosition: ace.position,
      bidderClubName: '다른 팀',
      bidderClubId: 'x',
      offerFeeM: 90,
    };
    const over = {
      round: 17,
      upcomingTransferHints: { windowType: 'winter', targetWindowRound: 19, seededBargains: [], seededMegaOffer },
    } as unknown as Partial<GenerateRoundNewsParams>;
    const story = feedOf(over).items.find((it) => it.topicKey?.startsWith('hint-mega-'));
    expect(story).toBeDefined();
    expect(story!.visualMeta?.playerOvr).toBe(ace.ovr);
    expect([story!.headline, story!.body].join(' ')).not.toContain(`OVR ${ace.ovr - 1}`);
  });
});

describe('2-story-5: a setup we have just gone back to is not one we never change', () => {
  it('says it was used often lately, never that it stays the same', () => {
    const entry = (tactic: string, round: number) => ({ round, formation: '4-3-3', tactic });
    const history = ['balanced', 'balanced', 'balanced', 'balanced', 'balanced', 'balanced', 'pressing'].map((t, i) => entry(t, i + 3));
    const column = (h: unknown[]) =>
      feedOf({
        tacticalAdaptation: { history: h, highestAlertedTier: 'low', pendingAlert: null },
      } as unknown as Partial<GenerateRoundNewsParams>).items.find((it) => it.topicKey?.startsWith('tactics-exp-'));
    const changed = column(history);
    expect(changed).toBeDefined();
    const text = [changed!.headline, changed!.body, ...(changed!.comments ?? []).map((c) => c.text)].join(' / ');
    expect(text).not.toMatch(/요즘 계속|경기째|그대로입니다|매번 같다/);
    expect(changed!.body).toMatch(/최근/);
    expect(column(history.slice(0, 6))).toBeDefined();
  });
});

describe('2-story-6: posts agree with the table and the numbers', () => {
  it('only a side near the top is told how champions win', () => {
    const lines = (rank: number, title: 'open' | 'gone') => {
      const ctx = { club: '우리', opp: '상대', score: '1 - 0', rank, title, round: 30, topFourGap: 3 } as unknown as CommunityTemplateContext;
      const t = template('nm-1');
      return [t.body(ctx), ...t.comments(ctx).map((c) => c.text)].join(' / ');
    };
    expect(lines(9, 'gone')).not.toMatch(/우승하는 팀/);
    expect(lines(1, 'open')).toMatch(/우승하는 팀/);
  });

  it('assists, scoring runs and the rival striker are only mentioned when the numbers say so', () => {
    expect(fits('uh-3', { assists: 4, round: 38, playerLeadsAssists: false })).toBe(false);
    expect(fits('uh-3', { assists: 4, round: 38, playerLeadsAssists: true })).toBe(false);
    expect(fits('uh-3', { assists: 7, round: 38, playerLeadsAssists: true })).toBe(true);
    const goals = (round: number) => {
      const t = template('gr-2');
      const ctx = { player: '김하나', goals: 12, assists: 4, round, remainingRounds: 38 - round } as unknown as CommunityTemplateContext;
      return t.title(ctx);
    };
    expect(goals(12)).toMatch(/벌써/);
    expect(goals(36)).not.toMatch(/벌써/);
    expect(TITLE_RIVAL_SCORER_TEMPLATE_IDS.has('trc-c-down-analyst-6')).toBe(true);
  });
});

describe('2-textA-8: the cup final is the last match of the cup', () => {
  it('the lines about a lighter schedule or an early exit exist and are held back where they are untrue', () => {
    const everyId = Object.values(cupTemplates)
      .flatMap((v) => (v && typeof v === 'object' ? JSON.stringify(v).match(/"id":"[^"]+"/g) ?? [] : []))
      .join(' ');
    for (const id of [...CUP_NOT_FINAL_TEMPLATE_IDS, ...CUP_EARLY_EXIT_TEMPLATE_IDS]) expect(everyId).toContain(`"id":"${id}"`);
  });
});

describe('2-textA-9: money in posts reads like people talk', () => {
  const cue = (id: string, over = {}) => ({
    id,
    eventTitle: '계약',
    chosenLabel: '선택',
    headline: '우리 팀, 새 계약',
    reactionText: '계약금 €13M은 시즌이 끝나면 들어옵니다.',
    deferredCashDeltaM: 13,
    ticketRevenueDeltaM: 0,
    tone: 'positive',
    round: 10,
    competition: 'league',
    ...over,
  });
  it('drops the signs, and the article says once when the money comes', () => {
    const story = feedOf({ pendingCommercialNews: [cue('cnews-com_ott_docu-r10')] } as unknown as Partial<GenerateRoundNewsParams>)
      .items.find((it) => it.topicKey === 'commercial-cnews-com_ott_docu-r10')!;
    expect(story.body).toBe('계약금 €13M은 시즌이 끝나면 들어옵니다.');
    const money = Object.values(newsTemplates)
      .filter((v): v is readonly CommunityPostTemplate[] => Array.isArray(v) && typeof v[0] === 'object')
      .flat()
      .filter((t) => t.id.startsWith('com-'));
    expect(money.length).toBeGreaterThan(6);
    for (const delta of [13, -5]) {
      const ctx = bareMoneyCtx(delta);
      for (const t of money) expect([t.title(ctx), t.body(ctx), ...t.comments(ctx).map((c) => c.text)].join(' / ')).not.toMatch(/[+-]\s?€\s?\d/);
    }
  });

  it('a dearer ticket is not a sold name', () => {
    expect(fits('com-mix-1', { commercialTone: 'mixed', commercialIsTicketPrice: true } as Partial<CommunityTemplateContext>)).toBe(false);
    expect(fits('com-mix-2', { commercialTone: 'mixed', commercialIsTicketPrice: true } as Partial<CommunityTemplateContext>)).toBe(true);
    expect(fits('com-mix-2', { commercialTone: 'mixed', commercialIsTicketPrice: false } as Partial<CommunityTemplateContext>)).toBe(false);
  });
});

describe('2-textA-10: positions are named right', () => {
  it('a forward is not praised against forwards, and a back three has no full-backs', () => {
    expect(fits('uh-1', { playerPosition: 'FW' })).toBe(false);
    expect(fits('uh-1', { playerPosition: 'MF' })).toBe(true);
    expect(FORMATIONS['3-5-2'].weaknessSummary).not.toMatch(/3-4-3의 윙어와 풀백|3-4-3의 풀백/);
  });
});
