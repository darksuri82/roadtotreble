import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as cupTemplates from '../data/cupTitleRaceTemplates';
import * as newsTemplates from '../data/newsTemplates';
import type { CommunityPostTemplate } from '../data/newsTemplates';
import { buildSpotlightPostMatchSummary } from '../engine/bigMatchSpotlightEngine';
import { generateRoundNewsFeed } from '../engine/newsEngine';
import type { GenerateRoundNewsParams } from '../engine/newsEngine';
import { generateSoloSeasonTeamStory } from '../engine/teamStoryEngine';
import type { SoloSeasonStoryInput } from '../engine/teamStoryEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { DepartedCorePlayerRecord, SeasonNewsFeedState } from '../types/dynasty';
import type { BigMatchSpotlightInfo, GameState } from '../types/game';
import type { LeagueId, MatchPlayerRating, MatchResult, PlayerSeasonStats } from '../types/league';
import type { Player } from '../types/player';
import type { UclKnockoutTie, UclTournamentState } from '../types/ucl';

const USER = 'user-club';
type Action = Parameters<typeof gameReducer>[1];
const run = (s: GameState, ...actions: Action[]) => actions.reduce((acc, a) => gameReducer(acc, a), s);
const players = (list: readonly (Player | null)[]) => list.filter((p): p is Player => p !== null);
const isPostPool = (v: unknown): v is readonly CommunityPostTemplate[] => Array.isArray(v) && typeof v[0] === 'object';
const EVERY_ID = Object.values(newsTemplates).filter(isPostPool).flat().map((t) => t.id);

let state: GameState;
beforeAll(() => {
  state = run(
    createInitialState(),
    { type: 'START_DRAFT' },
    { type: 'AUTO_COMPLETE_DRAFT' },
    { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } },
  );
});
afterAll(() => vi.restoreAllMocks());

interface Goal { m: number; us?: boolean; route?: string; pk?: boolean }
interface MatchOptions { us?: number; them?: number; home?: boolean; goals?: Goal[]; round?: number; over?: Partial<MatchResult> }

function match(o: MatchOptions = {}): MatchResult {
  const { us = 1, them = 0, home = true } = o;
  const oppId = state.season!.clubs.filter((c) => c.id !== USER).slice(-1)[0].id;
  const hero = players(state.starters).find((p) => p.position === 'FW')!;
  return {
    fixtureId: 'fx', round: o.round ?? 10, competition: 'league',
    homeTeamId: home ? USER : oppId, awayTeamId: home ? oppId : USER,
    homeGoals: home ? us : them, awayGoals: home ? them : us,
    homePossession: 50, homeShotsOnTarget: 4, awayShotsOnTarget: 4,
    homeTactic: 'balanced', awayTactic: 'balanced', homeFormation: '4-3-3', awayFormation: '4-3-3',
    events: (o.goals ?? []).map((g) => ({
      minute: g.m, type: 'goal', teamId: g.us ? USER : oppId, description: '', isPenalty: g.pk, attackRoute: g.route,
    })),
    playerRatings: players(state.starters).map((p) => ({
      playerId: p.id, playerName: p.name, teamId: USER, position: p.position,
      rating: p.id === hero.id ? 7.4 : 6.5, goals: 0, assists: 0, minutesPlayed: 90,
    })),
    momPlayerId: hero.id, momPlayerName: hero.name, momRating: 7.4,
    ...o.over,
  } as unknown as MatchResult;
}

function feedParams(over: Partial<GenerateRoundNewsParams> = {}): GenerateRoundNewsParams {
  const season = state.season!;
  const round = over.round ?? 10;
  return {
    prevFeed: undefined, seasonNumber: 1, round, totalRounds: season.totalRounds, competition: 'league',
    leagueId: season.leagueId, userClubName: state.userClub!.name, userClubPrimaryColor: '#123456',
    formation: '4-3-3', activeTactic: 'balanced', starters: state.starters, bench: state.bench,
    clubs: season.clubs, aiRosters: season.aiRosters,
    standings: season.standings.map((r, i) => ({ ...r, played: round, points: 40 - i })),
    transferWindows: season.transferWindows,
    completedWindows: season.transferWindows.map((w, i) => (w <= round ? i + 1 : 0)).filter((n) => n > 0),
    lastUserMatch: match({ round }), allPlayerStats: season.allPlayerStats, otherLeagues: season.otherLeagues,
    ...over,
  };
}
const feedOf = (over: Partial<GenerateRoundNewsParams> = {}) => generateRoundNewsFeed(feedParams(over));
const linesOf = (feed: SeasonNewsFeedState): string[] => [
  ...feed.items.flatMap((it) => [it.headline, it.body, it.spoilerTag ?? '', ...(it.comments ?? []).map((c) => c.text)]),
  ...(feed.communityPosts ?? []).flatMap((p) => [p.title, p.body, ...p.comments.map((c) => c.text)]),
];
/** The same situation told many times over with a different set of already used posts */
function manyLines(over: Partial<GenerateRoundNewsParams>, times = 24): string[] {
  return Array.from({ length: times }, (_, i) =>
    linesOf(feedOf({ ...over, dynastyUsedTemplateIds: EVERY_ID.filter((__, k) => (k * 7 + i * 13) % 5 < 2) })),
  ).flat();
}
function tableAt(rank: number, played: number, mine: number, leader: number): GenerateRoundNewsParams['standings'] {
  const rows = state.season!.standings;
  const us = rows.find((r) => r.teamId === USER)!;
  const others = rows.filter((r) => r.teamId !== USER);
  return [...others.slice(0, rank - 1), us, ...others.slice(rank - 1)].map((r, i) => ({
    ...r, played, goalsAgainst: played, points: i === 0 ? leader : r.teamId === USER ? mine : i < rank - 1 ? mine + rank - 1 - i : Math.max(0, mine - i),
  }));
}

describe('2-solo-3: the story of the players who left', () => {
  const gone = (id: string, name: string, position: Player['position']): DepartedCorePlayerRecord =>
    ({ playerId: id, name, position, ovr: 88, wasOriginal: true, wasAwakened: false, departureKind: 'trade', round: 1 }) as DepartedCorePlayerRecord;
  const KIMMICH = gone('k', '키미히', 'DF');
  const YILDIZ = gone('y', '일디즈', 'FW');
  const breakdown = (line?: 'DF' | 'CORE') =>
    ({ squadIdentityPenaltyM: -2, dismantledLine: line, homeMatchesPlayed: 5, avgAttendancePct: 90 }) as unknown as GenerateRoundNewsParams['matchdayBreakdown'];

  it('never says a club turned over nobody, and a winger is not a defender', () => {
    const lines = manyLines({ matchdayBreakdown: breakdown('CORE'), departedCorePlayers: [KIMMICH, YILDIZ], seasonTurnoverCount: 0 });
    expect(lines.some((l) => /키미히·일디즈/.test(l))).toBe(true);
    expect(lines.filter((l) => /(?<!\d)0명/.test(l))).toEqual([]);
    expect(lines.filter((l) => /수비 핵심|수비수가 또|공격진 다/.test(l))).toEqual([]);
  });

  it('names only the players of the line the story is about', () => {
    const lines = manyLines({
      // a name no player has: the squad of this test is drawn at random and may hold the real one
      matchdayBreakdown: breakdown('DF'), departedCorePlayers: [KIMMICH, gone('s', '살리바', 'DF'), { ...YILDIZ, name: '떠난공격수' }], seasonTurnoverCount: 0,
    });
    expect(lines.some((l) => /수비수가 또|그 수비진은/.test(l))).toBe(true);
    expect(lines.filter((l) => l.includes('떠난공격수'))).toEqual([]);
  });

  it('tells the same departures once a season, and leaves out a player who came back', () => {
    const tell = (departedCorePlayers: DepartedCorePlayerRecord[], over: Partial<GenerateRoundNewsParams> = {}) => {
      let feed: SeasonNewsFeedState | undefined;
      const told: string[] = [];
      for (let round = 1; round <= 26; round += 1) {
        const seen = new Set(feed?.items.map((it) => it.id));
        feed = feedOf({ round, prevFeed: feed, matchdayBreakdown: breakdown('CORE'), departedCorePlayers, seasonTurnoverCount: 0, ...over });
        told.push(...feed.items.filter((it) => it.topicKey?.startsWith('squad-exodus') && !seen.has(it.id)).map((it) => it.headline));
      }
      return told;
    };
    expect(tell([KIMMICH, YILDIZ])).toHaveLength(1);
    const back = { ...players(state.bench)[0], id: 'y', name: '일디즈' } as Player;
    const told = tell([KIMMICH, YILDIZ], { bench: [...state.bench.slice(1), back] });
    expect(told).toHaveLength(1);
    expect(told[0]).not.toContain('일디즈');
  });
});

describe('2-solo-4: no title talk where there is no title race', () => {
  const TITLE_TALK = /우승 경쟁|우승 레이스|우승 싸움|우승 후보|역전 우승|이런 얘기 해도 되는/;
  it.each([
    { round: 29, rank: 4, mine: 60, leader: 78 },
    { round: 33, rank: 4, mine: 64, leader: 84 },
    { round: 25, rank: 3, mine: 41, leader: 59 },
  ])('round $round, $mine points against $leader', ({ round, rank, mine, leader }) => {
    const lines = manyLines({ round, standings: tableAt(rank, round, mine, leader), lastUserMatch: match({ us: 0, them: 5, round }) });
    expect(lines.filter((l) => TITLE_TALK.test(l))).toEqual([]);
  });
});

describe('2-solo-8: posts say what the match record says', () => {
  const everyMatchPost = [...newsTemplates.LOSS_TEMPLATES, ...newsTemplates.NORMAL_MATCH_TEMPLATES];
  const lossLines = (goals: Goal[], over: Partial<GenerateRoundNewsParams> = {}) =>
    manyLines({ round: 4, lastUserMatch: match({ us: 0, them: goals.length, goals, round: 4 }), ...over }, 40);

  it('a counter, a ball in behind or a cross is named only when a goal came that way', () => {
    const setPieces = lossLines([{ m: 60, pk: true, route: 'penalty_kick' }, { m: 83, route: 'corner_header' }]);
    expect(setPieces.filter((l) => /역습 (처맞|한 번|한 방)|뒷공간 내주|측면에서 올라오는|초반부터 꼬/.test(l))).toEqual([]);
    const counters = lossLines([{ m: 8, route: 'low_block_counter' }, { m: 50, route: 'early_cross' }]);
    expect(counters.some((l) => /역습 (처맞|한 번|한 방)/.test(l))).toBe(true);
  });

  it('season one has no last year to compare with', () => {
    const all = Object.values(newsTemplates).filter(isPostPool).flat();
    expect(everyMatchPost.length).toBeGreaterThan(20);
    const feed = manyLines({ round: 4, matchdayBreakdown: { squadIdentityPenaltyM: 0, homeMatchesPlayed: 3, avgAttendancePct: 55, fanSentiment: 'boycott' } as never });
    expect(feed.filter((l) => /작년|지난 시즌/.test(l))).toEqual([]);
    expect(all.some((t) => t.id === 'tk-slump-3')).toBe(true);
  });

  it('cup and title comments no longer claim a tactic nobody checked', () => {
    // the pools are functions of the match context, so their source is read, not one rendering
    const source = JSON.stringify(cupTemplates, (_, v: unknown) => (typeof v === 'function' ? String(v) : v));
    expect(source.length).toBeGreaterThan(5000);
    expect(source).not.toMatch(/측면만 고집|중원 압박을 한 칸|끝까지 답을 못 찾|아껴둔 카드|교체가 한 박자/);
  });
});

/**
 * Six first seasons are played through and every article and post is held against the match sheet.
 * The checks read the raw match events themselves, not the helper the news engine uses.
 */
describe('2-solo-8, 2-solo-11: six seasons of news agree with the match sheets', () => {
  interface Entry { kind: 'news' | 'post'; id: string; key: string; lines: string[]; comments: string[]; ovrShown?: number }
  interface RoundLog { league: string; round: number; match: MatchResult; entries: Entry[]; rank: number; points: number; leader: number; left: number; scorers: { ours: number; best: number } }
  const logs: RoundLog[] = [];

  function playSeason(leagueId: LeagueId, seed: number): void {
    let n = seed;
    vi.spyOn(Math, 'random').mockImplementation(() => {
      n = (n + 0x6d2b79f5) | 0;
      let t = Math.imul(n ^ (n >>> 15), 1 | n);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    });
    let st = run(
      createInitialState(),
      { type: 'START_DRAFT' },
      { type: 'AUTO_COMPLETE_DRAFT' },
      { type: 'SELECT_LEAGUE', payload: { leagueId } },
      { type: 'REFRESH_ROUND_NEWS' },
    );
    const seen = new Set<string>();
    for (let guard = 0; guard < 160 && st.phase === 'season'; guard += 1) {
      const event = st.season!.managerEvents?.activeEvent;
      if (event) {
        st = run(st, { type: 'RESOLVE_MANAGER_EVENT', payload: { choiceId: event.choices[0].id } }, { type: 'DISMISS_MANAGER_EVENT_RESOLUTION' });
        continue;
      }
      if (st.season!.staffCoach?.pendingSelection) st = run(st, { type: 'SKIP_STAFF_COACH' });
      st = run(st, { type: 'DISMISS_INJURY_ALERTS' }, { type: 'AUTO_OPTIMIZE_LINEUP' });
      if (st.season!.transferMarket.isOpen) {
        st = run(st, { type: 'TRANSFER_CLOSE_WINDOW' });
        continue;
      }
      if (st.season!.currentRound >= st.season!.totalRounds) break;
      const before = st.season!.currentRound;
      st = run(st, { type: 'SIMULATE_SINGLE_MATCH_INSTANT' }, { type: 'REFRESH_ROUND_NEWS' });
      const s = st.season!;
      const feed = s.newsFeed!;
      const entries: Entry[] = [
        ...feed.items.map((it): Entry => ({
          kind: 'news', id: it.id, key: it.topicKey ?? '', comments: (it.comments ?? []).map((c) => c.text),
          lines: [it.headline, it.body, it.spoilerTag ?? '', ...(it.comments ?? []).map((c) => c.text)], ovrShown: it.visualMeta?.playerOvr,
        })),
        ...(feed.communityPosts ?? []).map((p): Entry => ({
          kind: 'post', id: p.id, key: p.topicKey ?? '', comments: [], lines: [p.title, p.body, ...p.comments.map((c) => c.text)],
        })),
      ].filter((e) => !seen.has(e.id));
      entries.forEach((e) => seen.add(e.id));
      // a cup night between two league rounds is judged by the cup rows of the news; here only league rounds
      if (s.currentRound === before || !s.lastUserMatch || s.lastUserMatch.round !== s.currentRound) continue;
      const mine = s.standings.findIndex((r) => r.teamId === USER);
      const squadIds = new Set(players([...st.starters, ...st.bench]).map((p) => p.id));
      const goals = Object.entries(s.allPlayerStats).map(([id, x]) => ({ id, g: x.goals }));
      logs.push({
        league: leagueId, round: s.currentRound, match: s.lastUserMatch, entries, rank: mine + 1,
        points: s.standings[mine].points, leader: s.standings[0].points, left: s.totalRounds - s.standings[mine].played,
        scorers: {
          ours: Math.max(0, ...goals.filter((x) => squadIds.has(x.id)).map((x) => x.g)),
          best: Math.max(0, ...goals.map((x) => x.g)),
        },
      });
    }
  }

  beforeAll(() => {
    const leagues: LeagueId[] = ['epl', 'laliga', 'seriea', 'bundesliga', 'ligue1', 'epl'];
    leagues.forEach((id, i) => playSeason(id, 1000 + i * 77));
    vi.restoreAllMocks();
  }, 240_000);

  const conceded = (m: MatchResult) =>
    m.events.filter((e) => e.type === 'goal' && e.teamId !== USER).sort((a, b) => a.minute - b.minute);
  const letInBy = (m: MatchResult, routes: string[]) =>
    conceded(m).some((e) => !e.isPenalty && !e.isOwnGoal && routes.includes(e.attackRoute ?? ''));
  const goalsOf = (m: MatchResult) => (m.homeTeamId === USER ? [m.homeGoals, m.awayGoals] : [m.awayGoals, m.homeGoals]);
  const rowIn = (m: MatchResult, line: string) =>
    m.playerRatings.find((r) => r.teamId === USER && line.includes(r.playerName));

  /** A line that matches `says` must be backed by `holds` */
  const RULES: { name: string; says: RegExp; holds: (l: RoundLog, line: string, e: Entry) => boolean }[] = [
    { name: 'caught on the counter', says: /역습 (처맞|한 방|한 번)/, holds: (l) => letInBy(l.match, ['low_block_counter', 'gegenpress_steal']) },
    { name: 'in behind', says: /뒷공간 내주/, holds: (l) => letInBy(l.match, ['low_block_counter', 'gegenpress_steal', 'through_ball']) },
    { name: 'crosses', says: /측면에서 올라오는/, holds: (l) => letInBy(l.match, ['early_cross', 'cutback']) },
    { name: 'wrong from the start', says: /초반부터 꼬/, holds: (l) => (conceded(l.match)[0]?.minute ?? 99) <= 20 },
    { name: 'last year', says: /작년|지난 시즌/, holds: () => false },
    { name: 'nobody left', says: /(?<!\d)0명/, holds: () => false },
    { name: 'only down the flank', says: /측면만 고집/, holds: () => false },
    { name: 'a wall', says: /통곡의 벽/, holds: (l) => goalsOf(l.match)[1] <= 1 },
    {
      name: 'a quiet day',
      says: /조용히 1인분/,
      holds: (l, line) => {
        const r = rowIn(l.match, line);
        return !r || (r.goals + r.assists === 0 && l.match.momPlayerId !== r.playerId);
      },
    },
    { name: 'golden boot race', says: /득점왕 .+누가 먹냐/, holds: (l) => l.scorers.best - l.scorers.ours <= 3 },
    { name: 'player of the year', says: /올해 발롱도르 얘기/, holds: (l) => l.rank <= 4 && goalsOf(l.match)[0] >= goalsOf(l.match)[1] },
    { name: 'title talk', says: /우승 경쟁|우승 레이스|우승 싸움/, holds: (l) => l.leader - l.points <= Math.min(12, l.left * 3) },
    { name: 'buy him while he is cheap', says: /몸값 더 오르기 전에/, holds: (_l, _line, e) => (e.ovrShown ?? 0) <= 84 },
    { name: 'the match hero', says: /오늘 MOM은/, holds: (l, line) => line.includes(l.match.momPlayerName) },
    { name: 'a clean sheet', says: /전 무실점, 어디서/, holds: (l) => goalsOf(l.match)[1] === 0 },
  ];

  it('has six full seasons to read', () => {
    expect(new Set(logs.map((l) => l.league)).size).toBe(5);
    expect(logs.length).toBeGreaterThan(180);
  });

  it.each(RULES)('$name', ({ says, holds }) => {
    const wrong = logs.flatMap((l) =>
      l.entries.flatMap((e) =>
        e.lines.filter((line) => says.test(line) && !holds(l, line, e)).map((line) => `${l.league} ${l.round}R ${e.key}: ${line}`),
      ),
    );
    expect(wrong).toEqual([]);
  });

  it('keeps two stories and two posts in every round but the odd one', () => {
    const count = (l: RoundLog, kind: Entry['kind']) => l.entries.filter((e) => e.kind === kind).length;
    const short = logs.filter((l) => count(l, 'news') < 2 || count(l, 'post') < 2);
    expect(logs.filter((l) => count(l, 'news') < 1 || count(l, 'post') < 1)).toEqual([]);
    expect(short.length / logs.length, short.map((l) => `${l.league} ${l.round}R`).join(', ')).toBeLessThanOrEqual(0.05);
  });

  it('does not repeat a comment under the news within five rounds', () => {
    const repeats: string[] = [];
    const last = new Map<string, { round: number; id: string }>();
    logs.forEach((l, i) => {
      if (i > 0 && l.round < logs[i - 1].round) last.clear();
      for (const e of l.entries) {
        for (const text of e.comments) {
          const was = last.get(text);
          if (was && was.id !== e.id && l.round - was.round <= 5) repeats.push(`${l.league} ${was.round}R→${l.round}R ${text}`);
          last.set(text, { round: l.round, id: e.id });
        }
      }
    });
    expect(repeats.length, repeats.join('\n')).toBeLessThanOrEqual(Math.ceil(logs.length * 0.02));
  });
});

describe('2-solo-15, 2-modes-15: Champions League knockout news', () => {
  const leg = (us: number, them: number, over: Partial<MatchResult> = {}) => ({ ...match({ us, them }), competition: 'ucl', round: 9, ...over }) as MatchResult;
  const shootout = (us: number, them: number) =>
    ({ homeEtGoals: 0, awayEtGoals: 0, etEvents: [], winnerTeamId: us > them ? USER : 'x', penalties: { homePenGoals: us, awayPenGoals: them, kicks: [], winnerTeamId: us > them ? USER : 'x' } }) as MatchResult['extraTime'];
  const extra = { homeEtGoals: 1, awayEtGoals: 0, etEvents: [], winnerTeamId: USER } as MatchResult['extraTime'];
  const oppId = () => state.season!.clubs.filter((c) => c.id !== USER).slice(-1)[0].id;
  const tie = (stage: UclKnockoutTie['stage'], legs: MatchResult[], agg: [number, number], winnerId: string | null): UclKnockoutTie =>
    ({ id: `${stage}-0`, stage, tieIndex: 0, teamAId: USER, teamBId: oppId(), leg1: legs[0], leg2: legs[1], aggTeamA: agg[0], aggTeamB: agg[1], winnerId }) as UclKnockoutTie;
  const europe = (stage: string, ties: Partial<Record<string, UclKnockoutTie[]>>) =>
    ({ stage, leaguePhaseRound: 8, ties: { playoff: [], r16: [], qf: [], sf: [], final: [], ...ties }, completed: false, userParticipated: true }) as unknown as UclTournamentState;
  const tell = (ucl: UclTournamentState, lastUserMatch: MatchResult) => feedOf({ competition: 'ucl', round: 14, ucl, lastUserMatch });

  it('says when a tie was settled on penalties, in the headline, the article and the post', () => {
    const second = leg(2, 1, { extraTime: shootout(5, 4) });
    const feed = tell(europe('qf', { qf: [tie('qf', [leg(1, 2), second], [3, 3], USER)] }), second);
    const story = feed.items.find((it) => it.topicKey?.startsWith('ucl-ko-qf'))!;
    expect(story.headline).toContain('합산 3-3, 승부차기 5-4');
    expect(story.body).toContain('승부차기 5-4로 갈렸습니다');
    expect(feed.communityPosts!.find((p) => p.topicKey?.startsWith('post-ucl-ko'))!.title).toContain('승부차기 5-4');
  });

  it('says when extra time was needed, and nothing when it was not', () => {
    const late = leg(3, 1, { extraTime: extra });
    const story = tell(europe('qf', { qf: [tie('qf', [leg(1, 2), late], [4, 3], USER)] }), late).items.find((it) => it.topicKey?.startsWith('ucl-ko'))!;
    expect(story.headline).toContain('(연장)');
    expect(story.body).toContain('연장에서 갈렸습니다');
    const plain = leg(3, 0);
    const text = linesOf(tell(europe('qf', { qf: [tie('qf', [leg(1, 2), plain], [4, 2], USER)] }), plain));
    expect(text.filter((l) => /승부차기|연장/.test(l))).toEqual([]);
  });

  it('a final won on penalties reads as one', () => {
    const final = leg(1, 1, { extraTime: shootout(4, 2) });
    const story = tell(europe('final', { final: [tie('final', [final], [1, 1], USER)] }), final).items.find((it) => it.topicKey?.startsWith('ucl-final-res'))!;
    expect(story.headline).toContain('승부차기 4-2');
    expect(story.body).toContain('비긴 뒤 승부차기 4-2로 이겨 빅이어를');
  });

  it('the semi-final result and the preview of the final come out together', () => {
    const second = leg(2, 0);
    const feed = tell(europe('final', { sf: [tie('sf', [leg(1, 1), second], [3, 1], USER)], final: [tie('final', [], [0, 0], null)] }), second);
    const keys = feed.items.map((it) => it.topicKey ?? '');
    expect(keys.some((k) => k.startsWith('ucl-final-prev'))).toBe(true);
    expect(keys.some((k) => k.startsWith('ucl-ko-sf-l2'))).toBe(true);
    // and neither is told a second time
    const again = generateRoundNewsFeed(feedParams({
      competition: 'ucl', round: 15, prevFeed: feed, lastUserMatch: second,
      ucl: europe('final', { sf: [tie('sf', [leg(1, 1), second], [3, 1], USER)], final: [tie('final', [], [0, 0], null)] }),
    }));
    expect(again.items.filter((it) => /^ucl-(ko|final)/.test(it.topicKey ?? ''))).toHaveLength(2);
  });
});

describe('2-solo-17: the MVP duel is told once', () => {
  it('gives the two ratings without the label', () => {
    const duel = {
      tag: 'mvp_duel',
      mvpDuel: { userPlayer: { playerId: 'a', playerName: '김하나' }, opponentPlayer: { playerId: 'b', playerName: '박둘' } },
    } as unknown as BigMatchSpotlightInfo;
    const rate = (playerId: string, rating: number) => ({ playerId, rating, goals: 0, assists: 0 }) as MatchPlayerRating;
    for (const [a, b] of [[8, 6], [6, 8], [7, 7]]) {
      const note = buildSpotlightPostMatchSummary({ spotlight: duel, matchResult: { playerRatings: [rate('a', a), rate('b', b)] } as MatchResult })!;
      expect(note).not.toMatch(/MVP 맞대결|판정승|열위|우위/);
      expect(note).toMatch(/김하나.*박둘|박둘.*김하나/);
    }
  });
});

describe('2-solo-12, 2-modes-19: the season story', () => {
  const stats = (id: string, name: string, position: string, played: string, rating: number) =>
    ({
      playerId: id, playerName: name, teamId: USER, teamName: 'FC', position, mainPositions: [played], ovr: 86, isUserTeam: true,
      positionCounts: { [played]: 28, CM: played === 'CM' ? 28 : 2 }, appearances: 30, starts: 30, subAppearances: 0, minutesPlayed: 2700,
      goals: 5, assists: 6, cleanSheets: 0, momCount: 3, ratingSum: rating * 30, avgRating: rating, xgSum: 4, isLegend: false,
    }) as unknown as PlayerSeasonStats;
  const row = (id: string, points: number) =>
    ({ teamId: id, teamName: id, shortName: id, isUser: id === USER, played: 34, won: 12, drawn: 8, lost: 14, goalsFor: 46, goalsAgainst: 58, goalDifference: -12, points, form: [] });
  const input = (i: number) =>
    ({
      userClubName: `FC 이야기 ${i}`, managerName: '정감독', managerTraitId: null, managerRating: 84, formation: '4-3-3', tactic: 'balanced',
      leagueName: '분데스리가', clubs: [], standings: Array.from({ length: 18 }, (_, k) => row(k === 8 ? USER : `rival-${k}`, 70 - k * 3)), fixtures: [], totalRounds: 34,
      userMatchHistory: [], userCupMatchHistory: [], userUclMatchHistory: [], cup: null, ucl: null, starters: [], bench: [],
      combinedStatsMap: {
        w: stats('w', '오른쪽이', 'MF', 'RW', 7.8), b: stats('b', '풀백이', 'MF', 'RB', 7.7),
        c: stats('c', '중앙이', 'MF', 'CM', 7.2), d: stats('d', '수비형이', 'MF', 'CDM', 7.1),
      },
      baseAvgOvr: 84, effectiveOvr: 86, chemistry: 80,
    }) as unknown as SoloSeasonStoryInput;
  const sentences = Array.from({ length: 80 }, (_, i) => i).flatMap((i) => {
    const story = generateSoloSeasonTeamStory(input(i));
    return [story.intro, ...story.highlights.map((h) => h.detail)];
  });

  it('the midfield is run by those who played there', () => {
    const middle = sentences.flatMap((t) => t.split(/(?<=\.)\s/)).filter((t) => /중원|허리|뺏은 공/.test(t));
    expect(middle.some((t) => /중앙이|수비형이/.test(t))).toBe(true);
    expect(middle.filter((t) => /오른쪽이|풀백이/.test(t))).toEqual([]);
  });

  it('the season ends once in a story', () => {
    const intros = Array.from({ length: 80 }, (_, i) => generateSoloSeasonTeamStory({ ...input(i), combinedStatsMap: {} }).intro);
    expect(intros.some((t) => t.includes('주로 4-3-3으로 나섰다.'))).toBe(true);
    expect(intros.filter((t) => (t.match(/시즌을 마쳤다/g) ?? []).length > 1)).toEqual([]);
  });
});
