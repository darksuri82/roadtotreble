import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CUP_COMMENT_POOLS } from '../data/cupTitleRaceTemplates';
import { MATCH_CLOSERS } from '../data/news/closers';
import {
  buildTitleRaceStories,
  computeCupAmbition,
  createUsedTemplateTracker,
  generateCupStageNewsFeed,
  recentLeadScenes,
  withFreshAuthors,
} from '../engine/cupTitleRaceNews';
import {
  addCupRelationStory,
  COMMUNITY_BANK,
  COMMUNITY_SHELF_SIZE,
  COMMUNITY_SHELVES,
  createInitialNewsFeedState,
  generateRoundNewsFeed,
  generateSeasonEndNewsFeed,
} from '../engine/newsEngine';
import type { GenerateRoundNewsParams } from '../engine/newsEngine';
import { buildRoundFillerStories, buildUclFillerStories, ROUND_FILLER_COMMENTS, UCL_FILLER_COMMENTS } from '../engine/newsRoundFillers';
import type { FillerSubject } from '../engine/newsRoundFillers';
import { openRoundStory } from '../engine/roundStoryEngine';
import { CUE_TESTS } from '../data/news/cues';
import { pastIn, repeatsReport, StoryDesk } from '../engine/storyDeskEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { DomesticCupState } from '../types/cup';
import type { CommunityBoardPost, MatchdayRevenueBreakdown, SeasonNewsFeedState, SeasonNewsItem } from '../types/dynasty';
import type { GameState, RecentMarketNewsCue } from '../types/game';
import type { Fixture, MatchResult, PlayerSeasonStats, StandingRow } from '../types/league';
import type { Player } from '../types/player';
import type { StoryContext, StoryPreview } from '../types/storyContext';
import type { UclTournamentState } from '../types/ucl';
import { fuzzMatch, fuzzPreview } from './storyFuzz';

const USER = 'user-club';
type Action = Parameters<typeof gameReducer>[1];
const run = (s: GameState, ...actions: Action[]) => actions.reduce((acc, a) => gameReducer(acc, a), s);
const players = (list: readonly (Player | null)[]) => list.filter((p): p is Player => p !== null);
const roll = (from: number) => () => {
  from = (from + 0x6d2b79f5) | 0;
  let t = Math.imul(from ^ (from >>> 15), 1 | from);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

let state: GameState;
beforeAll(() => {
  vi.spyOn(Math, 'random').mockImplementation(roll(1310));
  state = run(createInitialState(), { type: 'START_DRAFT' }, { type: 'AUTO_COMPLETE_DRAFT' }, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
});
afterAll(() => vi.restoreAllMocks());

const foes = () => state.season!.clubs.filter((c) => c.id !== USER);

function match(us: number, them: number, over: Partial<MatchResult> = {}): MatchResult {
  const hero = players(state.starters).find((p) => p.position === 'FW')!;
  return {
    fixtureId: 'fx', round: 10, competition: 'league', homeTeamId: USER, awayTeamId: foes().slice(-1)[0].id, homeGoals: us, awayGoals: them,
    homePossession: 50, homeShots: 10, awayShots: 10, homeShotsOnTarget: 4, awayShotsOnTarget: 4,
    homeTactic: 'balanced', awayTactic: 'balanced', homeFormation: '4-3-3', awayFormation: '4-3-3', events: [],
    playerRatings: players(state.starters).map((p) => ({
      playerId: p.id, playerName: p.name, teamId: USER, position: p.position, rating: p.id === hero.id ? 7.4 : 6.5, goals: 0, assists: 0, minutesPlayed: 90,
    })),
    momPlayerId: hero.id, momPlayerName: hero.name, momRating: 7.4,
    ...over,
  } as unknown as MatchResult;
}

/** We stand at `rank`, and `points[i]` belongs to the club at place i + 1 */
function tableOf(rank: number, played: number, points: readonly number[]): StandingRow[] {
  const rows = state.season!.standings;
  const others = rows.filter((r) => r.teamId !== USER);
  const order = [...others.slice(0, rank - 1), rows.find((r) => r.teamId === USER)!, ...others.slice(rank - 1)];
  return order.map((r, i) => ({ ...r, played, points: points[i] ?? Math.max(1, points[points.length - 1] - (i + 1 - points.length)) }));
}

function feedOf(over: Partial<GenerateRoundNewsParams> = {}): SeasonNewsFeedState {
  const season = state.season!;
  const round = over.round ?? 10;
  return generateRoundNewsFeed({
    prevFeed: undefined, seasonNumber: 1, round, totalRounds: season.totalRounds, competition: 'league',
    leagueId: season.leagueId, userClubName: state.userClub!.name, userClubPrimaryColor: '#123456',
    formation: '4-3-3', activeTactic: 'balanced', starters: state.starters, bench: state.bench,
    clubs: season.clubs, aiRosters: season.aiRosters,
    standings: season.standings.map((r, i) => ({ ...r, played: round, points: 40 - i })),
    transferWindows: season.transferWindows,
    completedWindows: season.transferWindows.map((w, i) => (w <= round ? i + 1 : 0)).filter((n) => n > 0),
    lastUserMatch: match(1, 0, { round }), allPlayerStats: season.allPlayerStats, otherLeagues: season.otherLeagues,
    ...over,
  });
}

const isReport = (it: SeasonNewsItem) => /-our-(?!relation)/.test(it.id);
/** The page of a made-up league night, written with a desk */
function nightOf(c: StoryContext, desk: StoryDesk, prevFeed?: SeasonNewsFeedState): SeasonNewsFeedState {
  const away = { homeTeamId: foes()[0].id, awayTeamId: USER, homeGoals: c.them, awayGoals: c.us };
  return feedOf({
    prevFeed, round: c.round, seasonNumber: c.season, lastUserMatch: match(c.us, c.them, { round: c.round, ...(c.venue === 'away' ? away : {}) }),
    story: { desk, match: c, preview: null, quotes: [] },
  });
}
const leagueNights = (seeds: number) =>
  Array.from({ length: seeds }, (_, i) => fuzzMatch(i + 1)).filter((c) => c.comp === 'league' && !c.ko && c.round >= 2 && c.round < 34);
const commentsOf = (feed: SeasonNewsFeedState) => [...feed.items, ...(feed.communityPosts ?? [])].map((x) => x.comments ?? []);

describe('v13.1.0 한 번만 알릴 소식', () => {
  it('빅매치 기사는 그날 밤에만 나온다', () => {
    const [foe] = foes().slice(-1);
    const cue: RecentMarketNewsCue = {
      id: `spotlight-league-r10-${foe.id}`, kind: 'big_match_spotlight', round: 10, playerId: 'x', playerName: '김철수', position: 'FW', ovr: 85, clubName: foe.name,
    };
    const isBigMatch = (it: SeasonNewsItem) => it.topicKey === `market-cue-${cue.id}`;
    expect(feedOf({ recentMarketNewsCues: [cue] }).items.some(isBigMatch)).toBe(true);
    // the page of that night had no room for it: the next round does not make up for it
    const nextDay = feedOf({ round: 11, prevFeed: feedOf(), recentMarketNewsCues: [cue] });
    expect(nextDay.items.filter((it) => it.round === 11).length).toBeGreaterThan(0);
    expect(nextDay.items.some(isBigMatch)).toBe(false);
    // a European night of the same number is another match
    expect(feedOf({ recentMarketNewsCues: [{ ...cue, id: `spotlight-ucl-r10-${foe.id}` }] }).items.some((it) => /spotlight/.test(it.topicKey ?? ''))).toBe(false);
  });

  it('유럽 무대에서 떨어진 뒤에는 마지막 경기 기사를 다시 쓰지 않는다', () => {
    const last = match(0, 2, { competition: 'ucl', round: 8 });
    const [a, b] = foes();
    const ucl = (stage: string) =>
      ({
        stage, leaguePhaseRound: 8, completed: false, userParticipated: true, clubs: state.season!.clubs, standings: [], leaguePhaseFixtures: [],
        ties: { playoff: [{ id: 'po-0', stage: 'playoff', tieIndex: 0, teamAId: a.id, teamBId: b.id, aggTeamA: 0, aggTeamB: 0, winnerId: null }], r16: [], qf: [], sf: [], final: [] },
      }) as unknown as UclTournamentState;
    const night = feedOf({ competition: 'ucl', round: 8, lastUserMatch: last, ucl: ucl('league_phase') });
    expect(night.items.filter(isReport)).toHaveLength(1);

    const next = (prevFeed: SeasonNewsFeedState) => feedOf({ competition: 'ucl', round: 9, lastUserMatch: last, ucl: ucl('playoff'), prevFeed }).items.filter((it) => isReport(it) && it.id.includes('-r9-'));
    const isPostOfThatNight = (p: CommunityBoardPost) => p.topicKey === 'match-react-r8';
    expect(night.communityPosts!.some(isPostOfThatNight)).toBe(true);
    const withoutPost = { ...night, communityPosts: night.communityPosts!.filter((p) => !isPostOfThatNight(p)) };
    expect(next(withoutPost)).toEqual([]);
    // only the marker held it back
    expect(next({ ...withoutPost, toldStoryKeys: [] })).toHaveLength(1);
  });

  it('줄 기억이 깨진 저장도 다음 소식을 받는다', () => {
    const prevFeed = { ...feedOf(), recentLineKeys: [7, null, 'x.1', { a: 1 }] as unknown as string[] };
    const feed = feedOf({ round: 11, prevFeed });
    expect(feed.items.some((it) => it.round === 11)).toBe(true);
    expect(feed.recentLineKeys!.every((k) => typeof k === 'string')).toBe(true);
  });
});

describe('v13.1.0 우승 경쟁은 정말 다툴 때만', () => {
  const fixture = (round: number, homeTeamId: string, awayTeamId: string): Fixture => ({ id: `${round}-${homeTeamId}`, round, homeTeamId, awayTeamId, played: false }) as unknown as Fixture;
  const kindsAt = (rank: number, foePlace: number, played: number, points: readonly number[]) => {
    const standings = tableOf(rank, played, points);
    const foe = standings[foePlace - 1].teamId;
    const season = state.season!;
    return buildTitleRaceStories({
      genKey: 't', round: played, totalRounds: 38, userClubName: state.userClub!.name, userClubPrimaryColor: '#123456', clubs: season.clubs, aiRosters: season.aiRosters,
      standings, fixtures: [fixture(played + 1, USER, foe)], lastUserMatch: null, allPlayerStats: {}, squad: players(state.starters), existingItems: [], tracker: createUsedTemplateTracker(),
    }).kinds;
  };

  it('선두와 멀면 2위와 3위의 경기를 우승 경쟁이라 부르지 않는다', () => {
    expect(kindsAt(2, 1, 24, [56, 54, 50, 44])).toContain('six_preview');
    expect(kindsAt(2, 3, 24, [56, 54, 52, 44])).toContain('six_preview');
    expect(kindsAt(2, 3, 24, [70, 52, 51, 44])).not.toContain('six_preview');
    // eleven points behind, and a leader who meets the fourth of the table sixteen points below him
    expect(kindsAt(2, 3, 24, [64, 53, 52, 44])).not.toContain('six_preview');
    expect(kindsAt(1, 4, 24, [60, 58, 57, 44])).not.toContain('six_preview');
    // three rounds are left: eleven points are out of reach
    expect(kindsAt(2, 1, 35, [82, 71, 66, 60])).not.toContain('six_preview');
  });

  it('같은 다음 경기를 한 라운드에 두 번 예고하지 않는다', () => {
    const season = state.season!;
    const preview = (standings: StandingRow[]): StoryPreview & { opponentId: string } => ({
      club: state.userClub!.name, manager: '김도윤 감독', leagueName: '프리미어리그', season: 1, round: 25, left: 13, opp: season.clubs.find((c) => c.id === standings[0].teamId)!.name,
      venue: 'home', rank: 2, points: standings[1].points, oppRank: 1, oppPoints: standings[0].points, size: 20, duel: 'title', winRun: 0, lossRun: 0, exPlayers: [], opponentId: standings[0].teamId,
    });
    const tell = (points: readonly number[]) => {
      const standings = tableOf(2, 24, points);
      const feed = feedOf({
        round: 24, standings, fixtures: [fixture(25, USER, standings[0].teamId)],
        story: { desk: new StoryDesk(), match: null, preview: preview(standings), quotes: [] },
      });
      return feed.items.filter((it) => /story-prev|six_preview/.test(it.topicKey ?? ''));
    };
    expect(tell([56, 54, 50, 44]).map((it) => it.topicKey)).toEqual([expect.stringContaining('six_preview')]);
    // without that story of the title race the desk has it, and its picture is no quarrel
    const [own, ...more] = tell([70, 54, 50, 44]);
    expect(more).toEqual([]);
    expect(own.topicKey).toContain('story-prev');
    expect(['rivalry_tunnel', 'tactical_bigmatch']).toContain(own.visualMeta!.kind);
  });
});

describe('v13.1.0 댓글과 글쓴이', () => {
  const subject = (id: string, over: Partial<FillerSubject> = {}): FillerSubject => ({ id, ...over }) as FillerSubject;
  const lines = (pools: readonly ReadonlyArray<string | false>[]) => pools.flat().filter((x): x is string => x !== false);

  it('득점 순위에 하는 농담이 도움과 무실점, 평점 순위에 붙지 않는다', () => {
    const forGoals = /막기 싫다|꿈에 나오겠다|패스 넣어준 사람|별 달린 공/;
    for (const id of ['keepers', 'assists', 'rating', 'ucl-keepers', 'ucl-assists', 'ucl-rating']) {
      const pools = id.startsWith('ucl') ? UCL_FILLER_COMMENTS['ucl-scorers'](false, false, false, subject(id)) : ROUND_FILLER_COMMENTS.scorers(false, subject(id));
      expect(lines(pools).filter((l) => forGoals.test(l))).toEqual([]);
      for (const pool of pools) expect(pool.filter((l) => l !== false).length).toBeGreaterThanOrEqual(4);
    }
  });

  it('여권 농담은 멀리 떠나는 경기 앞에서만 한다', () => {
    const say = (trip: boolean) => lines(UCL_FILLER_COMMENTS['ucl-next'](false, false, false, subject('ucl-next', { trip }))).some((l) => l.includes('여권'));
    expect(say(true)).toBe(true);
    expect(say(false)).toBe(false);
  });

  it('한 사람이 같은 라운드에 글을 두 번 쓰지 않는다', () => {
    const post = (id: string, author: string): CommunityBoardPost => ({ id, author, comments: [{ author: '지나가던사람', text: 'x', likes: 1 }] }) as unknown as CommunityBoardPost;
    const fresh = withFreshAuthors([post('a', '철수'), post('b', '철수'), post('c', '영희')], [post('z', '영희')]);
    expect(new Set([...fresh.map((p) => p.author), '영희']).size).toBe(4);
    expect(fresh[0].author).toBe('철수');
    expect(fresh.some((p) => p.author === '지나가던사람')).toBe(false);
  });

  it('대댓글은 늘 자기 짝인 댓글 아래에만 붙고, 한 라운드의 글쓴이는 모두 다르다', () => {
    const names = [
      ...state.season!.clubs.map((c) => c.name),
      ...Object.values(state.season!.aiRosters).flat().map((p) => p.name),
      ...players([...state.starters, ...state.bench]).map((p) => p.name),
    ].sort((a, b) => b.length - a.length);
    const bare = (line: string) => names.reduce((text, name) => text.split(name).join('#'), line).replace(/[\d.]+/g, '0').replace(/([#0])(?:이|가|은|는|을|를|과|와|으로|로)(?=\s)/g, '$1');
    const above = new Map<string, Set<string>>();
    const results: [number, number][] = [[0, 1], [2, 1], [1, 1], [0, 3], [3, 0], [0, 0], [1, 2], [4, 1]];
    let feed: SeasonNewsFeedState | undefined;
    for (const seasonNumber of [1, 2, 3]) {
      for (let round = 1; round <= 38; round += 1) {
        const [us, them] = results[(round * 3 + seasonNumber) % results.length];
        feed = feedOf({ prevFeed: round === 1 ? undefined : feed, round, seasonNumber, lastUserMatch: match(us, them, { round }) });
        const authors = feed.communityPosts!.filter((p) => p.round === round).map((p) => p.author);
        expect(new Set(authors).size, `s${seasonNumber} r${round}`).toBe(authors.length);
        for (const talk of commentsOf(feed)) {
          talk.forEach((line, i) => {
            if (!line.isReply && !line.text.startsWith('ㄴ')) return;
            expect(i, line.text).toBeGreaterThan(0);
            above.set(bare(line.text), (above.get(bare(line.text)) ?? new Set()).add(bare(talk[i - 1].text)));
          });
        }
      }
    }
    expect(above.size).toBeGreaterThan(10);
    // a line that answers a chain stands under the answer before it
    expect([...above].filter(([, lineAbove]) => lineAbove.size > 1).map(([answer, lineAbove]) => [answer, ...lineAbove])).toEqual([]);
  });
});

describe('v13.1.0 같은 날 놓친 두 사람', () => {
  it('영입을 가로채인 기사와 글이 서로 다른 말로 나온다', () => {
    const [a, b] = foes();
    const lost = (name: string, clubName: string): RecentMarketNewsCue => ({
      id: `hijack-w-10-${name}`, kind: 'hijack_stolen', round: 10, playerId: name, playerName: name, position: 'MF', ovr: 80, clubName, feeM: 40,
    });
    for (let round = 10; round <= 14; round += 1) {
      const feed = feedOf({ round, recentMarketNewsCues: [lost('이하나', a.name), lost('박두리', b.name)].map((c) => ({ ...c, round, id: c.id.replace('-10-', `-${round}-`) })) });
      const bare = (text: string) => [a.name, b.name, '이하나', '박두리'].reduce((t, name) => t.split(name).join('#'), text);
      const items = feed.items.filter((it) => it.topicKey?.includes('hijack-w-'));
      const posts = (feed.communityPosts ?? []).filter((p) => p.topicKey?.includes('hijack-w-'));
      expect(items).toHaveLength(2);
      for (const it of items) expect(it.headline).toContain('하이재킹');
      for (const read of [(it: SeasonNewsItem) => it.headline, (it: SeasonNewsItem) => it.body.replace(/\(.*?\)/g, ''), (it: SeasonNewsItem) => it.comments![0].text]) {
        expect(new Set(items.map((it) => bare(read(it)))).size).toBe(2);
      }
      expect(new Set(posts.map((p) => bare(p.title))).size).toBe(posts.length);
    }
  });

  it('더 큰 금액을 이미 말한 기사에는 까닭을 덧붙이지 않고, 한 지면에 까닭은 한 번만 나온다', () => {
    const [a, b] = foes();
    const lost = (name: string, clubName: string, round: number): RecentMarketNewsCue => ({
      id: `hijack-w-${round}-${name}`, kind: 'hijack_stolen', round, playerId: name, playerName: name, position: 'MF', ovr: 80, clubName, feeM: 40,
      reason: '중원 보강을 노리는 팀이 12% 높은 금액을 부르며 끼어들었습니다.',
    });
    const told = { bigger: 0, reason: 0 };
    for (let round = 6; round <= 30; round += 1) {
      for (const names of [['이하나'], ['이하나', '박두리']]) {
        const cues = names.map((name, i) => lost(name, [a, b][i].name, round));
        const bodies = feedOf({ round, lastUserMatch: match(1, 0, { round }), recentMarketNewsCues: cues }).items.filter((it) => it.topicKey?.includes('hijack-w-')).map((it) => it.body);
        const why = bodies.filter((body) => body.includes('12% 높은 금액'));
        expect(why.length, bodies.join(' / ')).toBeLessThanOrEqual(1);
        for (const body of bodies) if (body.includes('더 큰 금액')) told.bigger += 1;
        expect(why.filter((body) => body.includes('더 큰 금액'))).toEqual([]);
        told.reason += why.length;
      }
    }
    expect(told.bigger).toBeGreaterThan(5);
    expect(told.reason).toBeGreaterThan(5);
  });
});

describe('v13.1.0 이야기 책상이 쓴 지면', () => {
  it('맞대결 기사와 경기 기사가 지난 만남을 두 번 말하지 않는다', () => {
    const twice: string[] = [];
    let both = 0;
    // one desk for many nights: the entries it likes best are soon used, and the others get their turn
    let desk = new StoryDesk();
    for (const [i, c] of leagueNights(1200).entries()) {
      if (i % 40 === 0) desk = new StoryDesk();
      const feed = nightOf(c, desk);
      const relation = feed.items.find((it) => it.id.endsWith('-our-relation'));
      const report = feed.items.find(isReport);
      if (!relation || !report) continue;
      const told = pastIn(`${relation.headline} ${relation.body}`, c);
      if (told.length === 0) continue;
      both += 1;
      const again = pastIn(`${report.headline} ${report.body}`, c).filter((fact) => told.includes(fact));
      if (again.length > 0) twice.push(`${again} (${relation.templateId}, ${report.templateId})`);
    }
    expect(both).toBeGreaterThan(20);
    expect(twice).toEqual([]);
  }, 30_000);

  it('맞대결 기사의 그림은 진 날 환호하지 않는다', () => {
    const cheers: string[] = [];
    let lost = 0;
    let desk = new StoryDesk();
    for (const [i, c] of leagueNights(500).entries()) {
      if (i % 20 === 0) desk = new StoryDesk();
      const night: StoryContext = i % 3 === 0 ? { ...c, pressWord: '다음 경기는 이깁니다' } : c;
      const relation = nightOf(night, desk).items.find((it) => it.id.endsWith('-our-relation'));
      if (!relation || c.result === 'W') continue;
      lost += 1;
      if (relation.visualMeta?.kind === 'tactical_bigmatch') cheers.push(`${relation.templateId} ${c.score}`);
    }
    expect(lost).toBeGreaterThan(20);
    expect(cheers).toEqual([]);
  }, 30_000);

  it('예고 기사가 다음 상대를 알리는 날에는 경기 기사가 그 이름으로 끝나지 않는다', () => {
    const twice: string[] = [];
    let previews = 0;
    let desk = new StoryDesk();
    for (const [i, c] of leagueNights(500).entries()) {
      if (i % 10 === 0) desk = new StoryDesk();
      const preview = fuzzPreview(i + 1);
      if (preview.opp === c.opp) continue;
      const night: StoryContext = { ...c, nextUp: { opp: preview.opp, venue: preview.venue, rank: preview.oppRank } };
      const feed = feedOf({ round: c.round, seasonNumber: c.season, lastUserMatch: match(c.us, c.them, { round: c.round }), story: { desk, match: night, preview: { ...preview, opponentId: foes()[3].id }, quotes: [] } });
      const report = feed.items.find(isReport);
      if (!report || !feed.items.some((it) => it.topicKey?.startsWith('story-prev-')) || report.headline.includes(preview.opp)) continue;
      previews += 1;
      const sentences = report.body.split('다. ');
      expect(report.body).toMatch(/[.!?]$/);
      if (sentences.length >= 3 && sentences[sentences.length - 1].includes(preview.opp)) twice.push(report.body);
    }
    expect(previews).toBeGreaterThan(20);
    expect(twice).toEqual([]);
  }, 30_000);

  it('이긴 날에는 경기 글이 둘일 때도 있지만 진 날에는 하나뿐이다', () => {
    // the board has read everything else this season: only then a second voice is asked about the match
    const place = (n: number) => n.toString(36).padStart(2, '0');
    const allRead = (season: number) => ({ [COMMUNITY_BANK]: [36 * 36 - season, ...COMMUNITY_SHELVES.flatMap((shelf, s) => shelf.map((_, i) => s * COMMUNITY_SHELF_SIZE + i))].map(place).join('') });
    const count = { W: 0, D: 0, L: 0 };
    const pairs = { W: 0, D: 0, L: 0 };
    for (const c of leagueNights(400)) {
      const feed = nightOf(c, new StoryDesk(allRead(c.season), c.season));
      count[c.result] += 1;
      if (feed.communityPosts!.filter((p) => /^(mp|sp)-/.test(p.templateId ?? '')).length > 1) pairs[c.result] += 1;
    }
    expect(count.L).toBeGreaterThan(20);
    expect(pairs.L).toBe(0);
    expect(pairs.W).toBeGreaterThan(0);
  });
});

describe('v13.1.0 기자에게 한 말이 돌아온 날', () => {
  it('옛 제자 이야기가 아니라 감독의 한마디로 싣고, 라이벌이 아니면 오늘 점수를 적는다', () => {
    const seen = { score: 0, record: 0 };
    for (const c of leagueNights(260).filter((n) => !n.pledge && n.exPlayers.length === 0)) {
      const night: StoryContext = { ...c, pressWord: '이 경기는 우리가 가져옵니다' };
      const item = nightOf(night, new StoryDesk()).items.find((it) => it.id.endsWith('-our-relation'));
      if (!item?.body.includes(night.pressWord!)) continue;
      expect(item.sourceLabel).toMatch(/감독의 한마디$/);
      if (night.rivalry) expect(item.spoilerTag).toContain(`${night.rivalry.w}승 ${night.rivalry.d}무 ${night.rivalry.l}패`);
      else expect(item.spoilerTag).toBe(night.score);
      seen[night.rivalry ? 'record' : 'score'] += 1;
    }
    expect(Math.min(seen.score, seen.record)).toBeGreaterThan(2);
  });
});

describe('v13.1.0 그림에 적힌 글자', () => {
  const nights = () => leagueNights(900);
  /** A page before this one that was led by the press room in the rain */
  const rainyPage = (round: number): SeasonNewsFeedState => {
    const page = feedOf({ round: Math.max(1, round - 1) });
    return { ...page, items: [{ ...page.items[0], visualMeta: { kind: 'crisis_press' } }] };
  };

  it('라이벌전 예고 딱지는 관계에 맞는 말을 쓰고 글자가 겹치지 않는다', () => {
    const badges = new Map<number, Set<string>>();
    for (let seed = 1; seed <= 400; seed += 1) {
      const preview = fuzzPreview(seed);
      const feed = feedOf({
        round: 8, lastUserMatch: match(1, 1, { round: 8 }),
        story: { desk: new StoryDesk(), match: null, preview: { ...preview, opponentId: foes()[3].id }, quotes: [] },
      });
      const badge = feed.items.find((it) => it.topicKey?.startsWith('story-prev-'))?.visualMeta?.badgeText;
      if (!badge?.endsWith('앞둔 주')) continue;
      const stage = preview.rivalry?.stage ?? 0;
      badges.set(stage, (badges.get(stage) ?? new Set()).add(badge));
    }
    expect([...badges.get(1)!]).toEqual(['신경전 앞둔 주']);
    expect([...badges.get(2)!]).toEqual(['라이벌전 앞둔 주']);
    expect([...badges.get(3)!]).toEqual(['숙적전 앞둔 주']);
  });

  it('진 날의 첫 그림도 스코어를 우리 골부터 적는다', () => {
    let theirs = 0;
    for (const c of nights().filter((n) => n.result === 'L')) {
      const lead = nightOf(c, new StoryDesk(), rainyPage(c.round)).items[0];
      const score = lead.visualMeta?.scoreText;
      // the report of the match; a story of the two clubs has another tag
      if (!score || !/ · \d+ - \d+ 패$/.test(lead.spoilerTag ?? '')) continue;
      if (lead.visualMeta!.leftLabel !== state.userClub!.name) theirs += 1;
      expect(lead.spoilerTag, c.score).toContain(score);
    }
    expect(theirs).toBeGreaterThan(10);
  });

  it('골잡이 그림은 그 선수가 넣은 골만큼 공을 그리라고 한다', () => {
    const seen = new Set<number>();
    for (const c of nights()) {
      for (const it of nightOf(c, new StoryDesk(), rainyPage(c.round)).items) {
        const meta = it.visualMeta;
        if (meta?.kind !== 'hattrick_blitz') continue;
        const count = [...c.goals, ...c.oppGoals].filter((goal) => !goal.ownGoal && goal.name === meta.playerName).length;
        if (count === 0) continue;
        expect(meta.goalCount, `${it.headline} ${meta.badgeText}`).toBe(count);
        seen.add(count);
      }
    }
    expect(seen.has(2) && seen.has(3)).toBe(true);
  });

  it('골이 없던 선수는 이긴 날에도 골잡이 그림에 서지 않는다', () => {
    const pictureAt = (us: number, them: number, goals: number) => {
      const night = match(us, them);
      const playerRatings = night.playerRatings.map((r) => (r.playerId === night.momPlayerId ? { ...r, goals } : r));
      return feedOf({ lastUserMatch: { ...night, playerRatings } }).items.find(isReport)!.visualMeta!;
    };
    for (const [us, them] of [[3, 0], [3, 1], [4, 0], [4, 3], [5, 1]]) {
      expect(pictureAt(us, them, 0).kind, `${us}-${them}`).not.toBe('hattrick_blitz');
      expect(pictureAt(us, them, 2), `${us}-${them}`).toMatchObject({ kind: 'hattrick_blitz', goalCount: 2 });
    }
  });

  it('승부차기나 연장에서 갈린 경기의 90분 골을 결승골이라고 적지 않는다', () => {
    const badges = (ko?: Partial<NonNullable<StoryContext['ko']>>) =>
      nights().filter((c) => c.result === 'L' && c.lateLoss?.name).slice(0, 12).map((c) => {
        const tie = ko && { round: 'UCL 플레이오프', stage: 'playoff' as const, leg: 2 as const, state: 'out' as const, extraTime: true, next: '16강', ...ko };
        const lead = nightOf({ ...c, lateLoss: { ...c.lateLoss!, minute: 88 }, ...(tie ? { ko: tie } : {}) }, new StoryDesk()).items[0];
        return lead.visualMeta?.badgeText ?? '';
      });
    expect(badges({ extraTime: false }).filter((b) => b === '88분 결승골').length).toBeGreaterThan(2);
    expect(badges({ pens: '3 - 4', agg: '3 - 3' }).join()).not.toContain('결승골');
    expect(badges({ agg: '3 - 4' }).join()).not.toContain('결승골');
  });

  it('치료실 그림이 남은 기사에는 다친 선수 이야기도 있다', () => {
    const [hurt] = players(state.starters);
    let shown = 0;
    for (const c of nights().filter((n) => n.result === 'L')) {
      const away = { homeTeamId: foes()[0].id, awayTeamId: USER, homeGoals: c.them, awayGoals: c.us };
      const report = feedOf({
        round: c.round, seasonNumber: c.season, lastUserMatch: match(c.us, c.them, { round: c.round, ...(c.venue === 'away' ? away : {}) }), injuredInLastMatch: [hurt.id],
        story: { desk: new StoryDesk(), match: c, preview: null, quotes: [] },
      }).items.find(isReport)!;
      const sentence = `${c.opp}전에서 ${hurt.name}`;
      const isTreatmentRoom = report.visualMeta!.kind === 'medical_injury_blow';
      expect(report.body.includes(sentence), report.visualMeta!.kind).toBe(isTreatmentRoom);
      if (isTreatmentRoom) shown += 1;
    }
    expect(shown).toBeGreaterThan(5);
  });
});

describe('v13.1.0 컵 경기 뒤의 지면', () => {
  const [strong, middle] = [0, 9];
  const cupFeed = (over: { round: number; prevFeed?: SeasonNewsFeedState; stage: 'r16' | 'final'; us?: readonly [number, number]; points?: readonly number[]; rank?: number }) => {
    const [a, b] = [foes()[strong], foes()[middle]];
    const isOurs = over.us !== undefined;
    const [homeGoals, awayGoals] = over.us ?? [2, 1];
    const [homeTeamId, awayTeamId] = isOurs ? [USER, a.id] : [a.id, b.id];
    const id = `fa-cup-${over.stage}-0`;
    const result = match(homeGoals, awayGoals, { fixtureId: id, competition: 'cup', round: over.stage === 'final' ? 4 : 1, homeTeamId, awayTeamId });
    const node = { id, stage: over.stage, matchIndex: 0, homeTeamId, awayTeamId, played: true, result, winnerId: homeGoals > awayGoals ? homeTeamId : awayTeamId };
    const cup = { ...state.season!.cup!, rounds: { r16: [], qf: [], sf: [], final: [], [over.stage]: [node] }, pendingStage: null, completed: over.stage === 'final' } as unknown as DomesticCupState;
    const standings = tableOf(over.rank ?? 6, over.round, over.points ?? Array.from({ length: 20 }, (_, i) => 60 - i * 2));
    return generateCupStageNewsFeed({
      prevFeed: over.prevFeed ?? createInitialNewsFeedState(), seasonNumber: 1, round: over.round, totalRounds: 38, cup,
      userClubName: state.userClub!.name, userClubPrimaryColor: '#123456', clubs: state.season!.clubs, aiRosters: state.season!.aiRosters,
      standings, squad: players(state.starters), allPlayerStats: {},
    });
  };
  const story = (round: number): StoryContext => {
    const base = Array.from({ length: 3000 }, (_, i) => fuzzMatch(i + 1)).find((c) => c.comp === 'cup' && c.result === 'L' && c.rivalry?.stage === 3)!;
    return { ...base, club: state.userClub!.name, opp: foes()[strong].name, round };
  };
  const addStory = (feed: SeasonNewsFeedState, round: number) =>
    addCupRelationStory(feed, { desk: new StoryDesk(), story: story(round), round, leagueId: 'epl', fixtureId: 's1-fa-cup-r16-0', userClubColor: '#123456', squad: players(state.starters) });

  it('맞대결 이야기는 그 경기 기사 옆에만 붙고, 몇 주 뒤 그 팀이 우승해도 다시 나오지 않는다', () => {
    const night = cupFeed({ round: 8, stage: 'r16', us: [0, 1] });
    expect(night.items.filter((it) => it.topicKey?.startsWith('cup-')).length).toBeGreaterThan(0);
    expect(addStory(night, 8).items.some((it) => it.id.startsWith('relation-cup-'))).toBe(true);

    // the club that put us out wins the cup: its story names the same opponent
    const final = cupFeed({ round: 30, prevFeed: { ...night, items: [] }, stage: 'final' });
    expect(final.items.some((it) => it.id.includes('other_champion') && it.round === 30)).toBe(true);
    expect(addStory(final, 30).items.some((it) => it.id.startsWith('relation-cup-'))).toBe(false);
    // a picture with that club on the right-hand side changes nothing
    const turned = { ...final, items: final.items.map((it) => ({ ...it, visualMeta: { ...it.visualMeta!, leftLabel: state.userClub!.name, rightLabel: foes()[strong].name } })) };
    expect(addStory(turned, 30)).toBe(turned);
  });

  it('남의 결승 그림에는 두 팀만 서고 우승팀이 왼쪽에 있다', () => {
    const item = cupFeed({ round: 30, stage: 'final' }).items.find((it) => it.id.includes('other_champion'))!;
    const [a, b] = [foes()[strong], foes()[middle]];
    expect(item.visualMeta).toMatchObject({ leftLabel: a.name, rightLabel: b.name, leftColor: a.primaryColor, rightColor: b.primaryColor, playerName: a.name, venue: 'neutral', scoreText: '2 - 1' });
    expect(item.visualMeta!.kind).not.toBe('crisis_press');
    const cupName = state.season!.cup!.meta.koreanName;
    expect(item.visualMeta!.badgeText).toBe(`${cupName} 우승`);
    // our own lost final is a second place, not a "final second place"
    const lost = cupFeed({ round: 30, stage: 'final', us: [1, 2] }).items.find((it) => it.id.includes('final_loss'))!;
    expect(lost.spoilerTag).toBe(`${cupName} 준우승 · 1 - 2`);
  });

  it('선두와 까마득히 멀면 리그 우승도 다툰다고 쓰지 않고, 남은 승점이 있으면 놓쳤다고도 쓰지 않는다', () => {
    const say = (gap: number, played: number) => {
      const { steps, wonAmbition } = computeCupAmbition({ table: tableOf(3, played, [70, 60, 70 - gap, 40]), totalRounds: 38 });
      expect(new Set(steps).size).toBe(5);
      return [...steps, wonAmbition].join(' ');
    };
    const race = /리그 우승|선두 추격|더블|두 대회/;
    expect(say(3, 28)).toMatch(race);
    const far = say(27, 28);
    expect(far).not.toMatch(race);
    expect(far).toContain('27점');
    expect(say(27, 36)).toMatch(/놓쳤/);
  });

  it('결승에서 진 팀 팬은 이긴 팀이 순위가 낮을 때만 어이없어한다', () => {
    const at = (winnerRank: number, loserRank: number, stage: string) =>
      CUP_COMMENT_POOLS.neutral.rival
        .map((line) => line.text({ cup: 'FA 컵', score: '2 - 1', winner: '아스널', loser: '첼시', winnerRank, loserRank, stage } as Parameters<typeof line.text>[0]))
        .join(' / ');
    expect(at(12, 3, '8강')).toContain('이걸 지냐');
    expect(at(1, 7, '결승')).not.toContain('이걸 지냐');
    expect(at(1, 7, '결승')).toContain('결승 구경');
    expect(at(1, 7, '8강')).not.toMatch(/이걸 지냐|결승 구경/);
  });
});

describe('v13.1.0 관중석 숫자', () => {
  const gate = (over: Partial<MatchdayRevenueBreakdown>): MatchdayRevenueBreakdown => ({
    baseHomeGateM: 10, bigMatchBonusM: 0, attackEntertainmentBonusM: 0, starPowerBonusM: 0, commercialTicketDeltaM: 0, squadIdentityPenaltyM: 0,
    totalMatchdayRevenueM: 15, avgAttendancePct: 99, homeMatchesPlayed: 6, selloutCount: 0, currentSelloutStreak: 0, goalsPerMatch: 1.5, starPowerCount: 0, fanSentiment: 'happy',
    ...over,
  }) as MatchdayRevenueBreakdown;
  const boom = (feed: SeasonNewsFeedState) => feed.items.find((it) => it.topicKey === 'ticket-boom' && feed.lastGeneratedKey === it.id.replace('-ticket-boom', ''));
  const textOf = (it: SeasonNewsItem) => [it.headline, it.body, it.spoilerTag, it.visualMeta?.badgeText, ...(it.comments ?? []).map((c) => c.text)].join(' / ');

  it('한 번 알린 매진 횟수는 줄지 않고, 빈자리가 있던 시즌은 100%가 되지 않는다', () => {
    const first = feedOf({ round: 10, matchdayBreakdown: gate({ selloutCount: 3, avgAttendancePct: 99 }) });
    expect(textOf(boom(first)!)).toContain('매진');
    expect(first.soldOut).toBe(3);
    // three rounds of other news, and the table has made the early matches look emptier
    const between = feedOf({ round: 13, prevFeed: first, matchdayBreakdown: gate({ selloutCount: 1, homeMatchesPlayed: 7 }) });
    expect(boom(between)).toBeUndefined();
    expect(between.soldOut).toBe(3);
    const later = feedOf({ round: 16, prevFeed: between, matchdayBreakdown: gate({ selloutCount: 1, homeMatchesPlayed: 8, avgAttendancePct: 100 }) });
    const text = textOf(boom(later)!);
    expect(text).toMatch(/매진 3회/);
    expect(text).not.toMatch(/매진(?:은|만)? ?1번|100%/);
    expect(later.soldOut).toBe(3);
    // every match sold out: then it may say so
    expect(textOf(boom(feedOf({ round: 10, matchdayBreakdown: gate({ selloutCount: 6, avgAttendancePct: 100 }) }))!)).toContain('100%');
  });

  it('남은 홈경기가 없으면 예상이라고 쓰지 않는다', () => {
    const tag = (over: Partial<GenerateRoundNewsParams>) => {
      const it = boom(feedOf({ matchdayBreakdown: gate({ selloutCount: 2 }), ...over }))!;
      return `${it.spoilerTag} ${it.visualMeta!.badgeText} ${it.body}`;
    };
    const lastDay = { round: 38, lastUserMatch: match(1, 0, { round: 38 }) };
    expect(tag({ round: 20 })).toMatch(/^예상 티켓 수익/);
    expect(tag({ ...lastDay, standings: tableOf(9, 38, [80, 75, 72, 70]) })).not.toMatch(/예상|들어옵니다/);
    // the top four go on to Europe: more home matches are to come
    expect(tag({ ...lastDay, standings: tableOf(2, 38, [80, 75, 72, 70]) })).toMatch(/^예상 티켓 수익/);
  });

  const everyWord = (feed: SeasonNewsFeedState) =>
    [textOf(boom(feed)!), ...feed.communityPosts!.filter((p) => p.topicKey?.startsWith('tk-boom')).map((p) => `${p.title} ${p.body}`)].join(' / ');
  const told = (over: Partial<MatchdayRevenueBreakdown>, round: number, prevFeed?: SeasonNewsFeedState) =>
    feedOf({ round, prevFeed, lastUserMatch: match(1, 0, { round }), matchdayBreakdown: gate(over), story: { desk: new StoryDesk(), match: null, preview: null, quotes: [] } });

  it('매진 한두 번을 표 구하기 전쟁처럼 쓰지 않는다', () => {
    const boast = /매진만|표 구하기/;
    const said = { few: '', many: '' };
    for (let round = 6; round <= 30; round += 1) {
      const lines = (selloutCount: number) => {
        // the headline written in this file, not the one of the bank
        const it = boom(feedOf({ round, lastUserMatch: match(1, 0, { round }), matchdayBreakdown: gate({ selloutCount, homeMatchesPlayed: 14 }) }))!;
        return `${it.headline} ${it.comments!.map((c) => c.text).join(' ')}`;
      };
      said.few += [1, 2, 3].map(lines).join(' / ');
      said.many += lines(4);
    }
    expect(said.few).not.toMatch(boast);
    expect(said.many).toMatch(/매진만 4번/);
  });

  it('매진 횟수가 그사이 치른 홈경기보다 많이 늘면 횟수를 쓰지 않는다', () => {
    const first = told({ selloutCount: 1, homeMatchesPlayed: 8 }, 10);
    expect(first).toMatchObject({ soldOut: 1, soldOutHome: 8 });
    // the table has filled old matches as well: four home matches later, seven more
    const jumpAt = (round: number) => told({ selloutCount: 8, homeMatchesPlayed: 12, currentSelloutStreak: 5 }, round, first);
    const jump = jumpAt(18);
    expect([18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28].map((round) => everyWord(jumpAt(round))).join(' / ')).not.toMatch(/매진 ?\d|매진(?:은|만|도) ?\d|연속 (?:만석|매진)|0번/);
    // nobody has read a new count: the next one is held against the old
    expect(jump).toMatchObject({ soldOut: 1, soldOutHome: 8 });
    expect(everyWord(told({ selloutCount: 5, homeMatchesPlayed: 12, currentSelloutStreak: 4 }, 18, first))).toMatch(/매진/);
    expect(told({ selloutCount: 5, homeMatchesPlayed: 12 }, 18, first)).toMatchObject({ soldOut: 5, soldOutHome: 12 });
    // a save that has only the count tells it as before
    const old = { ...first, soldOutHome: undefined };
    expect(told({ selloutCount: 8, homeMatchesPlayed: 12 }, 18, old)).toMatchObject({ soldOut: 8, soldOutHome: 12 });
  });

  it('시즌이 끝난 뒤의 관중 기록은 한 번만 전한다', () => {
    const europe = (round: number, prevFeed: SeasonNewsFeedState | undefined, userEliminatedAt?: string) =>
      feedOf({
        competition: 'ucl', round, prevFeed, totalRounds: 8, lastUserMatch: match(1, 0, { competition: 'ucl', round: 8 }), matchdayBreakdown: gate({ selloutCount: 5, homeMatchesPlayed: 22 }),
        ucl: { stage: 'r16', leaguePhaseRound: 8, completed: false, userParticipated: true, userEliminatedAt, clubs: state.season!.clubs, standings: [], leaguePhaseFixtures: [], ties: { playoff: [], r16: [], qf: [], sf: [], final: [] } } as unknown as UclTournamentState,
      });
    const last = europe(10, undefined, 'r16');
    expect(boom(last)?.spoilerTag).toMatch(/^티켓 수익/);
    expect(last.gateClosedTold).toBe(true);
    expect(boom(europe(17, last, 'r16'))).toBeUndefined();
    expect(europe(17, last, 'r16').gateClosedTold).toBe(true);
    // without the mark, or with a home night to come, it is news
    expect(boom(europe(17, { ...last, gateClosedTold: undefined }, 'r16'))).toBeDefined();
    expect(boom(europe(17, last))).toBeDefined();
    expect(europe(10, undefined).gateClosedTold).toBeUndefined();
    // the review of the season keeps both marks, a new season begins without them
    const review = generateSeasonEndNewsFeed({
      prevFeed: last, stage: 'league_end', seasonNumber: 1, leagueId: 'epl', leagueKoreanName: '프리미어리그', userClubName: state.userClub!.name, managerName: '김도윤',
      finalLeagueRank: 9, leagueSize: 20, leaguePoints: 50, leagueLosses: 12, teamAvgOvr: 80, cupName: 'FA 컵', cupWon: false, uclParticipated: false, uclWon: false, isTreble: false, isDouble: false,
      starters: state.starters, bench: state.bench, combinedStats: {}, thisSeasonAwakenedIds: [],
    });
    expect(review).toMatchObject({ soldOut: last.soldOut, soldOutHome: 22, gateClosedTold: true });
    expect(Object.keys(createInitialNewsFeedState()).filter((key) => /soldOut|gateClosed/.test(key))).toEqual([]);
  });
});

describe('v13.1.0 사람에 대한 말은 기록과 맞아야 한다', () => {
  const NAME = '한오래';
  const swapIn = (over: Partial<Player>, clubAt = 4) => {
    const club = foes()[clubAt];
    const [first, ...rest] = state.season!.aiRosters[club.id];
    const man = { ...first, id: 'story-man', name: NAME, ...over } as Player;
    return { club, man, aiRosters: { ...state.season!.aiRosters, [club.id]: [man, ...rest] } };
  };

  it('은퇴가 정해진 선수만 은퇴를 알리고, 나머지 노장은 거취를 모른다고 쓴다', () => {
    const others = Object.fromEntries(Object.entries(state.season!.aiRosters).map(([id, roster]) => [id, roster.map((p) => ({ ...p, age: 25, isRetiringThisSeason: false }))]));
    const tell = (isRetiringThisSeason: boolean) => {
      const club = foes()[4];
      const man = { ...state.season!.aiRosters[club.id][0], id: 'story-man', name: NAME, position: 'FW', ovr: 86, age: 38, isRetiringThisSeason } as Player;
      const lines = new Set<string>();
      for (const round of [16, 20, 24, 28]) {
        const it = feedOf({ round, aiRosters: { ...others, [club.id]: [man, ...others[club.id].slice(1)] }, lastUserMatch: match(1, 0, { round }) }).items.find((x) => x.topicKey === 'retire-story-man');
        if (it) lines.add([it.headline, it.body, it.spoilerTag, it.visualMeta!.badgeText, ...it.comments!.map((c) => c.text)].join(' / '));
      }
      expect(lines.size).toBeGreaterThan(1);
      return [...lines];
    };
    const farewell = /끝으로 은퇴|올해까지만|마지막 시즌을|떠납니다|벗겠다|마지막 날|은퇴 예정|은퇴 예고|이제 가는구나|마지막 경기는/;
    for (const text of tell(true)) expect(text).toMatch(farewell);
    for (const text of tell(false)) {
      expect(text).not.toMatch(farewell);
      expect(text).toContain('거취 미정');
    }
  });

  it('어린 수비수나 골키퍼를 상대가 막을 선수라고 쓰지 않는다', () => {
    const said = new Map<string, Set<string>>();
    for (const position of ['GK', 'DF', 'MF', 'FW'] as const) {
      const { aiRosters } = swapIn({ position, ovr: 90, age: 19 });
      const only = Object.fromEntries(Object.entries(aiRosters).map(([id, roster]) => [id, roster.map((p) => (p.name === NAME ? p : { ...p, age: 28 }))]));
      for (let round = 3; round <= 37; round += 1) {
        for (const it of feedOf({ round, aiRosters: only, lastUserMatch: match(1, 0, { round }) }).items) {
          const how = it.id.endsWith('-aiyouth') ? /만나는 팀은 ([^.]+)\./.exec(it.body)?.[1] : undefined;
          if (how) said.set(position, (said.get(position) ?? new Set()).add(how));
        }
      }
    }
    expect([...said.keys()].sort()).toEqual(['DF', 'FW', 'GK', 'MF']);
    for (const position of ['GK', 'DF']) expect([...said.get(position)!].join()).not.toContain('막을');
    for (const position of ['MF', 'FW']) expect([...said.get(position)!].join()).toContain('이 선수를 막을');
  });

  it('얼마 전 칭찬받은 선수를 부진하다거나 못 뛴다고 쓰지 않는다', () => {
    const { club, man, aiRosters } = swapIn({ ovr: 85 });
    const windowRound = state.season!.transferWindows.find((w) => w > 5)!;
    const complaint = /부진|폼 ?(?:이|은|떨|때)|경기력이 예전|출전 시간|못 뛰|더 뛰고|더 많이 뛰|갈라서|뿔났|뛰게|살아나|살아남|안 풀린/;
    const sayAt = (round: number, hintKind: 'unhappy_playtime' | 'slump_fire_sale', over: Partial<GenerateRoundNewsParams>) => {
      const feed = feedOf({
        round, aiRosters, lastUserMatch: match(1, 0, { round }),
        upcomingTransferHints: {
          windowType: 'winter', targetWindowRound: windowRound, publishedHintKeys: [], seededMegaOffer: null,
          seededBargains: [{ playerId: man.id, playerName: NAME, position: man.position, ovr: 85, clubId: club.id, clubName: club.name, leagueId: 'epl', hintKind, discountPct: 24, bargainReason: '', seededAtRound: 1 }],
        },
        ...over,
      });
      const about = [...feed.items, ...(feed.communityPosts ?? [])].filter((x) => x.topicKey?.includes(`hint-bargain-winter-${man.id}`));
      expect(about.length).toBeGreaterThan(0);
      return about.map((x) => ['title' in x ? x.title : x.headline, x.body, ...(x.comments ?? []).map((c) => c.text)].join(' / ')).join(' / ');
    };
    const tell = (...how: [hintKind: 'unhappy_playtime' | 'slump_fire_sale', over: Partial<GenerateRoundNewsParams>]) =>
      [5, 4, 3, 2, 1].map((before) => sayAt(windowRound - before, ...how)).join(' / ');
    const rated = (avgRating: number, appearances = 14) => ({ allPlayerStats: { [man.id]: { playerId: man.id, playerName: NAME, teamId: club.id, teamName: club.name, isUserTeam: false, position: man.position, ovr: 85, appearances, starts: appearances, goals: 1, assists: 1, cleanSheets: 0, avgRating } as PlayerSeasonStats } });
    const page = feedOf({ round: windowRound - 7 });
    const praised = { prevFeed: { ...page, items: [{ ...page.items[0], topicKey: 'youth-x', headline: `${NAME}, 이달의 선수로 뽑혔다` }, ...page.items.slice(1)] } };
    const oneMatch = { allPlayerStats: { [man.id]: { ...rated(5.3).allPlayerStats[man.id], appearances: 1, starts: 1 } } };
    for (const hintKind of ['unhappy_playtime', 'slump_fire_sale'] as const) {
      // what a loaded save has kept of his season says nothing about his form
      expect(tell(hintKind, oneMatch)).not.toMatch(complaint);
      expect(tell(hintKind, {})).not.toMatch(complaint);
      // a man who starts nearly every match may be out of form, but he is not short of matches
      expect(tell(hintKind, rated(6.6, hintKind === 'unhappy_playtime' ? 7 : 14))).toMatch(complaint);
      expect(tell(hintKind, rated(7.3))).not.toMatch(complaint);
      expect(tell(hintKind, praised)).not.toMatch(complaint);
    }
    expect(tell('unhappy_playtime', rated(6.6, windowRound))).not.toMatch(complaint);
  });
});

describe('v13.1.0 우리 팀에서 뛰던 선수', () => {
  const NAME = '한오래';
  const club = () => foes()[4];
  const man = (over: Partial<Player> = {}) => ({ ...state.season!.aiRosters[club().id][0], id: 'story-man', name: NAME, ovr: 84, age: 19, position: 'FW', ...over }) as Player;
  /** He is the only young player of the league */
  const rosters = (p: Player) =>
    Object.fromEntries(Object.entries(state.season!.aiRosters).map(([id, roster]) => [id, (id === club().id ? [p, ...roster.slice(1)] : roster).map((x) => (x.id === p.id ? x : { ...x, age: 28 }))]));
  const story = (isOld: boolean) => ({ desk: new StoryDesk(), match: null, preview: null, quotes: [], wasOurs: (id: string) => isOld && id === 'story-man' });
  const wordsOf = (x: SeasonNewsItem | CommunityBoardPost) => ['title' in x ? x.title : x.headline, x.body, ...(x.comments ?? []).map((c) => c.text)].join(' / ');
  const pagesOf = (isOld: boolean, over: (round: number) => Partial<GenerateRoundNewsParams>) =>
    Array.from({ length: 24 }, (_, i) => i + 6).map((round) => feedOf({ round, lastUserMatch: match(1, 0, { round }), aiRosters: rosters(man()), story: story(isOld), ...over(round) }));

  it('다른 팀의 젊은 선수로 소개하지 않는다', () => {
    // too small a deal for an article of its own
    const arrival = (round: number) => ({
      aiRosters: rosters(man({ ovr: 79 })),
      recentAiTransfers: [{ playerId: 'story-man', playerName: NAME, ovr: 79, age: 19, position: 'FW' as const, fromClubName: foes()[7].name, toClubName: club().name, leagueId: 'epl' as const, feeM: 9, seasonNumber: 1, occurredPhase: 'mid_season' as const, occurredRound: round, round }],
    });
    for (const over of [() => ({}), arrival]) {
      const youth = (isOld: boolean) => pagesOf(isOld, over).flatMap((feed) => feed.items).filter((it) => it.topicKey === 'youth-story-man');
      expect(youth(false).length).toBeGreaterThan(3);
      expect(youth(true)).toEqual([]);
    }
    const inEurope = (isOld: boolean) => feedOf({ competition: 'ucl', round: 5, lastUserMatch: match(1, 0, { competition: 'ucl', round: 5 }), aiRosters: rosters(man()), story: story(isOld) }).items.some((it) => it.topicKey === 'youth-story-man');
    expect([inEurope(false), inEurope(true)]).toEqual([true, false]);
  });

  it('이달의 선수가 되면 우리 유니폼을 입었던 선수라고 알린다', () => {
    const cue = { id: 'potm-r12', kind: 'monthly_potm', round: 12, playerId: 'story-man', playerName: NAME, position: 'FW', ovr: 84, reason: `7~12R 이달의 시상: ${NAME}(팀) 6경기 · 5골 2도움 · 평점 7.92` } as RecentMarketNewsCue;
    const award = (clubName: string, isOld: boolean) =>
      wordsOf(feedOf({ round: 12, lastUserMatch: match(1, 0, { round: 12 }), recentMarketNewsCues: [{ ...cue, clubName }], story: story(isOld) }).items.find((it) => it.topicKey?.includes('potm'))!);
    const memory = `${NAME}는 ${state.userClub!.name} 유니폼을 입었던 선수입니다.`;
    expect(award(club().name, true)).toContain(memory);
    expect(award(club().name, true)).toContain('우리 유니폼 입던 선수가 저기서 상을 받네');
    expect(award(club().name, false)).not.toMatch(/유니폼을 입었던|우리 유니폼 입던/);
    expect(award(state.userClub!.name, true)).not.toMatch(/유니폼을 입었던|우리 유니폼 입던/);
  });

  it('은퇴와 이적 기사에서도 모르는 사람 취급하지 않는다', () => {
    const windowRound = state.season!.transferWindows.find((w) => w > 5)!;
    const veteran = () => ({ aiRosters: rosters(man({ age: 38, isRetiringThisSeason: true })) });
    const undecided = () => ({ aiRosters: rosters(man({ age: 38, isRetiringThisSeason: false })) });
    const move = (round: number) => ({
      recentAiTransfers: [{ playerId: 'story-man', playerName: NAME, ovr: 86, age: 27, position: 'FW' as const, fromClubName: foes()[7].name, toClubName: club().name, leagueId: 'epl' as const, feeM: 60, occurredPhase: 'mid_season' as const, occurredRound: round, round }],
      aiRosters: rosters(man({ age: 27, ovr: 86 })),
    });
    const rumour = () => ({
      upcomingTransferHints: {
        windowType: 'winter' as const, targetWindowRound: windowRound, publishedHintKeys: [], seededMegaOffer: null,
        seededBargains: [{ playerId: 'story-man', playerName: NAME, position: 'FW' as const, ovr: 84, clubId: club().id, clubName: club().name, leagueId: 'epl' as const, hintKind: 'slump_fire_sale' as const, discountPct: 24, bargainReason: '', seededAtRound: 1 }],
      },
    });
    const strange = /다른 팀 선수인데도|다른 팀이지만|우리 팀으로 왔으면 했는데|뛴 경기 두 개만 보고|우리 유니폼 입으면 어디에/g;
    const said = (isOld: boolean) =>
      [1, 2, 3, 4].flatMap((seasonNumber) => [veteran, undecided, move, rumour].flatMap((over) => pagesOf(isOld, (round) => ({ ...over(round), seasonNumber })))).flatMap((feed) => [...feed.items, ...(feed.communityPosts ?? [])]).map(wordsOf).join(' / ').match(strange) ?? [];
    expect(new Set(said(false)).size).toBe(5);
    expect(said(true)).toEqual([]);
  });

  it('시즌 도중 옮긴 선수의 기록은 새 팀에서 뛴 경기만이라고 밝힌다', () => {
    const line = (teamId: string, appearances: number, goals: number) => ({ teamId, teamName: teamId, appearances, starts: appearances, goals, assists: 1, cleanSheets: 0, ratingSum: appearances * 7.1, avgRating: 7.1 });
    const stats = (old: number) => {
      const stints = { [club().id]: line(club().id, 7, 4), ...(old > 0 ? { [foes()[7].id]: line(foes()[7].id, old, 6) } : {}) };
      return { 'story-man': { playerId: 'story-man', playerName: NAME, isUserTeam: false, position: 'FW', ovr: 84, ...line(club().id, 7 + old, 4), clubStints: stints } as unknown as PlayerSeasonStats };
    };
    for (const withDesk of [true, false]) {
      const say = (old: number) =>
        pagesOf(false, () => ({ allPlayerStats: stats(old), ...(withDesk ? {} : { story: undefined }) })).flatMap((feed) => feed.items).filter((it) => it.topicKey === 'youth-story-man' && /7경기|평점/.test(it.body)).map((it) => it.body);
      const [moved, stayed] = [say(12), say(0)];
      expect(moved.length).toBeGreaterThan(2);
      for (const body of moved) expect(body).not.toMatch(/이번 시즌 7경기|시즌 평균 평점/);
      expect(moved.join()).toContain('이적 뒤 7경기');
      expect(stayed.join()).toContain('이번 시즌');
      expect(stayed.join()).not.toContain('이적 뒤');
    }
  });
});

describe('v13.1.0 리그 마지막 날', () => {
  it('우승한 팀의 이름이 지면에 꼭 있고, 다른 팀 유망주 이야기는 그날 나오지 않는다', () => {
    const last = { round: 38, lastUserMatch: match(1, 1, { round: 38 }) };
    const isTable = (it: SeasonNewsItem) => it.id.endsWith('-filler-table');
    const standings = tableOf(8, 38, [90, 85, 80, 70]);
    const quiet = feedOf({ ...last, standings }).items;
    expect(quiet.filter(isTable)).toHaveLength(1);
    expect(quiet.find(isTable)!.body).toContain(standings[0].teamName);
    // the rounds just before leave the table alone, so that two of them are never close together
    const aiRosters = Object.fromEntries(Object.entries(state.season!.aiRosters).map(([id, roster]) => [id, roster.map((p) => ({ ...p, age: 28 }))]));
    const hasTable = (round: number) => feedOf({ round, lastUserMatch: match(1, 1, { round }), standings: tableOf(8, round, [90, 85, 80, 70]), aiRosters }).items.some(isTable);
    expect([34, 35, 36, 37, 38].map(hasTable)).toEqual([true, false, false, false, true]);
    // a youngster of another club is a story for any day but this
    const hasYouth = (round: number) => feedOf({ ...last, round, standings: tableOf(8, round, [90, 85, 80, 70]) }).items.some((it) => it.id.endsWith('-aiyouth'));
    expect([hasYouth(37), hasYouth(38)]).toEqual([true, false]);
    // a full page keeps it, and it never leads over our own match
    const cues = [1, 2, 3].map((n): RecentMarketNewsCue => ({ id: `hijack-w-38-n${n}`, kind: 'hijack_stolen', round: 38, playerId: `n${n}`, playerName: `놓친이${n}`, position: 'MF', ovr: 80, clubName: foes()[n].name, feeM: 40 }));
    const full = feedOf({ ...last, standings, recentMarketNewsCues: cues }).items;
    expect(full).toHaveLength(4);
    expect(full.filter(isReport)).toHaveLength(1);
    expect(full.findIndex(isTable)).toBeGreaterThan(full.findIndex(isReport));
    // a title won on this very day has a story of its own
    const crown = feedOf({ ...last, lastUserMatch: match(2, 0, { round: 38 }), standings: tableOf(1, 38, [90, 89, 60, 58]).map((r) => ({ ...r, form: ['W' as const] })) }).items;
    expect(crown.filter((it) => isTable(it) || /title_clinched|final_day/.test(it.topicKey ?? ''))).toHaveLength(1);
    expect(feedOf({ round: 20, lastUserMatch: match(1, 1, { round: 20 }), recentMarketNewsCues: cues.map((c) => ({ ...c, round: 20 })) }).items.some(isTable)).toBe(false);
  });
});

describe('v13.1.0 우승한 날의 게시판', () => {
  it('우승을 확정한 밤에는 우승 글이 맨 앞에 있고 잘리지 않는다', () => {
    let nights = 0;
    for (let round = 30; round <= 37; round += 1) {
      const left = 38 - round;
      // both won this round: only now is the second out of reach
      const standings = tableOf(1, round, [90, 90 - left * 3 - 1, 60, 58]).map((r) => ({ ...r, form: ['W' as const] }));
      const c = { ...leagueNights(60).find((n) => n.result === 'W')!, round, rank: 1 };
      const feed = feedOf({
        round, standings, lastUserMatch: match(2, 0, { round }), story: { desk: new StoryDesk(), match: c, preview: null, quotes: [] },
        recentMarketNewsCues: [1, 2, 3].map((n) => ({ id: `hijack-w-${round}-n${n}`, kind: 'hijack_stolen', round, playerId: `n${n}`, playerName: `놓친이${n}`, position: 'MF', ovr: 80, clubName: foes()[n].name, feeM: 40 })),
      });
      if (!feed.items.some((it) => it.topicKey?.includes('title_clinched'))) continue;
      nights += 1;
      expect(feed.communityPosts!.filter((p) => p.round === round)[0].topicKey).toBe(`trc-post-crown-r${round}`);
    }
    expect(nights).toBeGreaterThan(3);
  });

  it('우승 경쟁 기사가 말한 순위와 승점 차를 경기 기사가 되풀이하지 않는다', () => {
    const closers = (c: StoryContext) => MATCH_CLOSERS.filter((e) => CUE_TESTS[e.on](c) && (!e.fits || e.fits(c))).map((e) => ({ id: e.id, text: e.text(c) }));
    const again: string[] = [];
    let both = 0;
    for (const c of leagueNights(1500).filter((n) => n.rank !== undefined && n.rank <= 3 && n.round >= 20)) {
      const standings = tableOf(c.rank!, c.round, [64, 62, 60, 48]);
      const rival = standings[c.rank === 1 ? 1 : 0].teamId;
      const feed = feedOf({
        round: c.round, seasonNumber: c.season, standings, lastUserMatch: match(c.us, c.them, { round: c.round, awayTeamId: rival }),
        story: { desk: new StoryDesk(), match: c, preview: null, quotes: [] },
      });
      const race = feed.items.filter((it) => it.topicKey?.startsWith('trc-')).map((it) => `${it.headline} ${it.body}`).join(' ');
      const report = feed.items.find(isReport);
      if (!race || !report) continue;
      const closer = closers(c).find(({ text }) => report.body.endsWith(text));
      if (!closer) continue;
      both += 1;
      if (repeatsReport(race, closer.text, c)) again.push(`${closer.id}: ${closer.text}`);
    }
    expect(both).toBeGreaterThan(20);
    expect(again).toEqual([]);
  });
});

describe('v13.1.0 빈 지면을 채우는 짧은 소식', () => {
  /** The league phase after three rounds: we stand first, `clubs` below us */
  const europe = (clubs: readonly { id: string; name: string }[], fixtures: readonly object[], teams: readonly object[] = []): UclTournamentState => {
    const row = (teamId: string, teamName: string, points: number) => ({ teamId, teamName, played: 3, won: 1, drawn: 1, lost: 1, goalsFor: 4, goalsAgainst: 3, goalDifference: 1, points, primaryColor: '#111111' });
    const others = Array.from({ length: 35 - clubs.length }, (_, i) => row(`eu-${i}`, `유럽 ${i}`, 2));
    return {
      stage: 'league_phase', leaguePhaseRound: 3, completed: false, userParticipated: true, clubs, teams,
      standings: [row(USER, state.userClub!.name, 6), ...clubs.map((c) => row(c.id, c.name, 4)), ...others],
      leaguePhaseFixtures: fixtures, ties: { playoff: [], r16: [], qf: [], sf: [], final: [] },
    } as unknown as UclTournamentState;
  };
  const table = (rank: number, played: number, points: readonly number[], gd?: (place: number) => number) =>
    buildRoundFillerStories('table', {
      round: played, totalRounds: 38, userClubId: USER, userClubName: state.userClub!.name, allPlayerStats: {},
      standings: tableOf(rank, played, points).map((r, i) => ({ ...r, goalDifference: gd ? gd(i + 1) : 10 - i })),
    }).flatMap((s) => (s ? [s] : []));
  const steps = (from: number, by: number) => Array.from({ length: 20 }, (_, i) => from - i * by);

  it('4위까지 몇 점인지는 위쪽 절반에서만 센다', () => {
    const idsAt = (rank: number) => table(rank, 25, steps(50, 1)).map((s) => s.id);
    expect(idsAt(7)).toContain('our-europe');
    expect(idsAt(10)).toContain('our-europe');
    for (const rank of [11, 14, 16, 18, 20]) expect(idsAt(rank)).not.toContain('our-europe');
  });

  it('강등권에서는 잔류권까지 몇 점인지 알린다', () => {
    const zone = (rank: number, points: readonly number[], gd?: (place: number) => number) => table(rank, 25, points, gd).find((s) => s.id === 'our-drop-zone');
    const at = zone(19, steps(50, 2));
    expect(at?.headline).toBe(`${state.userClub!.name}, 잔류권까지 4점`);
    expect(at?.body).toContain('17위');
    const level = steps(50, 2).map((p, i) => (i === 17 ? 50 - 16 * 2 : p));
    expect(zone(18, level)?.headline).toContain('승점은 같다');
    // level on goal difference as well: nothing to explain
    expect(zone(18, level, () => 0)).toBeUndefined();
    expect(zone(17, steps(50, 2))).toBeUndefined();
    // nine points with two matches left are out of reach
    expect(table(19, 36, [...steps(60, 2).slice(0, 17), 24, 17, 10]).some((s) => s.id === 'our-drop-zone')).toBe(false);
  });

  it('상대 이름 발음 농담은 처음 만나는 외국 팀 앞에서만 한다', () => {
    const [near] = foes();
    const far = { ...near, id: 'far-club', name: '외국 팀' };
    const next = (oppId: string, over: { hasMet?: (id: string) => boolean; metNow?: boolean }) => {
      const teams = [{ club: { id: USER }, originLeagueId: 'epl' }, { club: near, originLeagueId: 'epl' }, { club: far, originLeagueId: 'laliga' }];
      const fixtures = [
        { id: 'n', round: 4, homeTeamId: USER, awayTeamId: oppId, played: false },
        ...(over.metNow ? [{ id: 'o', round: 2, homeTeamId: oppId, awayTeamId: USER, played: true, result: match(1, 1) }] : []),
      ];
      const ucl = europe([near, far], fixtures, teams);
      const [story] = buildUclFillerStories('ucl-next', { step: 3, ucl, userClubId: USER, userClubName: state.userClub!.name, uclPlayerStats: {}, hasMet: over.hasMet }).flatMap((s) => (s ? [s] : []));
      const said = UCL_FILLER_COMMENTS['ucl-next'](false, false, false, story).flat().filter((x): x is string => typeof x === 'string');
      return { name: said.some((l) => l.includes('발음')), again: said.some((l) => l.includes('또 저 팀이냐')) };
    };
    const never = () => false;
    expect(next(far.id, { hasMet: never })).toEqual({ name: true, again: false });
    expect(next(far.id, { hasMet: (id) => id === far.id })).toEqual({ name: false, again: false });
    expect(next(far.id, { hasMet: never, metNow: true })).toEqual({ name: false, again: false });
    // an old save cannot tell whom we have met
    expect(next(far.id, {})).toEqual({ name: false, again: false });
    expect(next(near.id, { hasMet: never })).toEqual({ name: false, again: true });
  });

  it('만난 적이 있는 팀인지는 처음부터 적은 기록으로만 안다', () => {
    const [met, unknown] = foes();
    const withRecords = (since?: 1 | 2 | 3) => {
      const dynasty = { ...state.dynasty, rivalries: { clubs: { [met.id]: { p: 2 } }, ...(since ? { since } : {}) } };
      return openRoundStory({ ...state, dynasty } as unknown as GameState, state.season!, { seasonNumber: 1, competition: 'ucl', round: 3, match: null, isWritten: true }).input.hasMet;
    };
    expect([met.id, unknown.id].map((id) => withRecords()!(id))).toEqual([true, false]);
    expect(withRecords(2)).toBeUndefined();
  });

  it('임대가 끝나 돌아간 선수도 우리 유니폼을 입었던 사람이다', () => {
    const dynasty = { ...state.dynasty, alumni: { sold: { s: 1, r: 9, via: 'sell', ovr: 80 } }, dynastyPlayerLedger: { lent: { apps: 7 }, idle: { apps: 0 } } };
    const { wasOurs } = openRoundStory({ ...state, dynasty } as unknown as GameState, state.season!, { seasonNumber: 1, competition: 'league', round: 3, match: null, isWritten: true }).input;
    expect(['sold', 'lent', 'idle', 'stranger'].map((id) => wasOurs!(id))).toEqual([true, true, false, false]);
  });

  it('유럽 득점 1위 그림은 긴 이름 때문에 골 수가 잘리지 않는다', () => {
    const [a] = foes();
    const caption = (playerName: string) => {
      const stats = Object.fromEntries([[a.id, playerName, 4], [USER, '우리공격수', 1]].map(([teamId, name, goals], i) => [`p${i}`, { playerId: `p${i}`, playerName: name, teamId, goals, assists: 0, appearances: 3, avgRating: 7 }]));
      const ucl = europe([a], [{ id: 'n', round: 4, homeTeamId: USER, awayTeamId: a.id, played: false }]);
      const input = { step: 3, ucl, userClubId: USER, userClubName: state.userClub!.name, uclPlayerStats: stats as unknown as Record<string, PlayerSeasonStats> };
      return buildUclFillerStories('ucl-next', input).find((s) => s?.id === 'ucl-next-scorer')!.visual.scoreText!;
    };
    expect(caption('콜 파머')).toBe('콜 파머 4골');
    expect(caption('바르슈 알페르 일마즈')).not.toContain('일마즈');
    expect(caption('바르슈 알페르 일마즈').length).toBeLessThanOrEqual(12);
  });
});

describe('v13.1.0 한 시즌의 지면', () => {
  interface Page { key: string; items: SeasonNewsItem[]; posts: CommunityBoardPost[]; result?: 'W' | 'D' | 'L'; before: SeasonNewsItem[] }
  const pages: Page[] = [];

  beforeAll(() => {
    vi.spyOn(Math, 'random').mockImplementation(roll(103 * 15485863));
    let st = run(
      createInitialState(), { type: 'START_NEW_CAREER' }, { type: 'SELECT_CLUB_TIER', payload: { tier: 'small' } },
      { type: 'START_DRAFT' }, { type: 'AUTO_COMPLETE_DRAFT' }, { type: 'SELECT_LEAGUE', payload: { leagueId: 'bundesliga' } },
    );
    const act = (...actions: Action[]) => {
      for (const action of actions) {
        const before = st.season?.newsFeed;
        st = gameReducer(st, action);
        const feed = st.season?.newsFeed;
        if (!feed || feed === before) continue;
        const old = new Set([...(before?.items ?? []), ...(before?.communityPosts ?? [])].map((x) => x.id));
        const items = feed.items.filter((it) => !old.has(it.id));
        const last = st.season!.lastUserMatch;
        const isTonight = last !== null && last !== undefined && (last.competition ?? 'league') === 'league' && items.some((it) => it.round === last.round && isReport(it));
        const [us, them] = last?.homeTeamId === USER ? [last.homeGoals, last.awayGoals] : [last?.awayGoals ?? 0, last?.homeGoals ?? 0];
        pages.push({
          key: feed.lastGeneratedKey, items, posts: (feed.communityPosts ?? []).filter((p) => !old.has(p.id)), before: before?.items ?? [],
          ...(isTonight ? { result: us > them ? 'W' : us < them ? 'L' : 'D' } : {}),
        });
      }
    };
    act({ type: 'REFRESH_ROUND_NEWS' });
    for (let guard = 0; guard < 160 && st.phase === 'season' && st.season!.currentRound < st.season!.totalRounds; guard += 1) {
      if (st.season!.transferMarket.pendingHijack) act({ type: 'CASH_RESOLVE_HIJACK', payload: { decision: 'fold' } });
      for (let i = 0; i < 6 && st.season!.managerEvents?.activeEvent; i += 1) {
        const { choices } = st.season!.managerEvents.activeEvent;
        act({ type: 'RESOLVE_MANAGER_EVENT', payload: { choiceId: choices[i % choices.length].id } }, { type: 'DISMISS_MANAGER_EVENT_RESOLUTION' });
      }
      if (st.season!.staffCoach?.pendingSelection) act({ type: 'SKIP_STAFF_COACH' });
      act({ type: 'DISMISS_INJURY_ALERTS' }, { type: 'AUTO_OPTIMIZE_LINEUP' });
      if (st.season!.transferMarket.isOpen) {
        act({ type: 'TRANSFER_CLOSE_WINDOW' });
        continue;
      }
      const at = `${st.season!.currentRound}|${st.season!.cup?.pendingStage}`;
      act({ type: 'SIMULATE_SINGLE_MATCH_INSTANT' }, { type: 'REFRESH_ROUND_NEWS' });
      if (at === `${st.season!.currentRound}|${st.season!.cup?.pendingStage}`) act({ type: 'SIMULATE_TO_NEXT_TRANSFER' });
    }
  }, 80_000);

  it('시즌을 끝까지 치렀고 진 경기도 넉넉하다', () => {
    expect(pages.filter((p) => p.result).length).toBeGreaterThan(20);
    expect(pages.filter((p) => p.result === 'L').length).toBeGreaterThan(4);
  });

  it('한 지면에 같은 글쓴이나 같은 댓글이 두 번 나오지 않는다', () => {
    for (const page of pages) {
      const authors = page.posts.map((p) => p.author);
      expect(new Set(authors).size, page.key).toBe(authors.length);
      const talk = [...page.items, ...page.posts].flatMap((x) => (x.comments ?? []).map((c) => c.text));
      expect(talk.filter((t, i) => talk.indexOf(t) !== i), page.key).toEqual([]);
    }
  });

  it('비 오는 기자회견 그림이 세 지면을 내리 이끌지 않는다', () => {
    for (const page of pages.filter((p) => p.items.length > 0)) {
      const scenes = recentLeadScenes([...page.items, ...page.before], 3);
      expect(scenes.length === 3 && scenes.every((kind) => kind === 'crisis_press'), page.key).toBe(false);
    }
  });

  it('짧은 소식은 옆의 경기 기사가 말한 우리 승점을 되풀이하지 않는다', () => {
    const pairs = pages.flatMap(({ key, items }) => {
      const filler = items.find((it) => it.id.includes('-filler-'));
      const told = items.filter(isReport).map((it) => it.body).join(' ').match(/승점은? (\d+)점/g) ?? [];
      return filler ? [{ key, again: told.filter((points) => filler.body.includes(points.replace('은 ', ' '))) }] : [];
    });
    expect(pairs.length).toBeGreaterThan(3);
    expect(pairs.filter(({ again }) => again.length > 0)).toEqual([]);
  });
});
