import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as cupTemplates from '../data/cupTitleRaceTemplates';
import { PRESS_CONFERENCE_EVENTS } from '../data/managerEventsPress';
import {
  NORMAL_MATCH_TEMPLATES,
  TICKET_SELLOUT_TEMPLATES,
  YOUTH_DEBUT_TEMPLATES,
} from '../data/newsTemplates';
import type { CommunityPostTemplate, CommunityTemplateContext } from '../data/newsTemplates';
import { computeCupAmbition } from '../engine/cupTitleRaceNews';
import { generateRoundNewsFeed } from '../engine/newsEngine';
import type { GenerateRoundNewsParams } from '../engine/newsEngine';
import { buildRoundFillerStories, ROUND_FILLER_COMMENTS, ROUND_FILLER_KINDS } from '../engine/newsRoundFillers';
import type { RoundFillerInput } from '../engine/newsRoundFillers';
import { afterCrisisLines } from '../engine/teamStoryEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { SeasonNewsFeedState, SeasonNewsItem } from '../types/dynasty';
import type { AcademyGrowthEvent, GameState, SeededBargainHint } from '../types/game';
import type { Fixture, LeagueId, MatchResult, StandingRow } from '../types/league';
import type { Player } from '../types/player';
import type { UclKnockoutTie, UclTournamentState } from '../types/ucl';
import { goalAssistText, tidyScorerSummary } from '../utils/goalAssistText';
import { josa } from '../utils/josa';

const USER = 'user-club';
type Action = Parameters<typeof gameReducer>[1];
const run = (s: GameState, ...actions: Action[]) => actions.reduce((acc, a) => gameReducer(acc, a), s);
const players = (list: readonly (Player | null)[]) => list.filter((p): p is Player => p !== null);

let state: GameState;
beforeAll(() => {
  state = run(
    createInitialState(),
    { type: 'START_DRAFT' },
    { type: 'AUTO_COMPLETE_DRAFT' },
    { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } },
  );
});
afterEach(() => vi.restoreAllMocks());
afterAll(() => vi.restoreAllMocks());

const oppId = () => state.season!.clubs.filter((c) => c.id !== USER).slice(-1)[0].id;

function match(us: number, them: number, over: Partial<MatchResult> = {}): MatchResult {
  const hero = players(state.starters).find((p) => p.position === 'FW')!;
  return {
    fixtureId: 'fx', round: 10, competition: 'league', homeTeamId: USER, awayTeamId: oppId(), homeGoals: us, awayGoals: them,
    homePossession: 50, homeShotsOnTarget: 4, awayShotsOnTarget: 4,
    homeTactic: 'balanced', awayTactic: 'balanced', homeFormation: '4-3-3', awayFormation: '4-3-3', events: [],
    playerRatings: players(state.starters).map((p) => ({
      playerId: p.id, playerName: p.name, teamId: USER, position: p.position, rating: p.id === hero.id ? 7.4 : 6.5, goals: 0, assists: 0, minutesPlayed: 90,
    })),
    momPlayerId: hero.id, momPlayerName: hero.name, momRating: 7.4,
    ...over,
  } as unknown as MatchResult;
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
const linesOf = (feed: SeasonNewsFeedState): string[] => [
  ...feed.items.flatMap((it) => [it.headline, it.body, it.spoilerTag ?? '', ...(it.comments ?? []).map((c) => c.text)]),
  ...(feed.communityPosts ?? []).flatMap((p) => [p.title, p.body, ...p.comments.map((c) => c.text)]),
];

// ── 3-story-1 ────────────────────────────────────────────────────────────────

describe('3-story-1: the night a tie is lost or drawn but not over', () => {
  const leg = (us: number, them: number) => match(us, them, { competition: 'ucl', round: 9 });
  const tie = (legs: MatchResult[], agg: [number, number], winnerId: string | null): UclKnockoutTie =>
    ({ id: 'qf-0', stage: 'qf', tieIndex: 0, teamAId: USER, teamBId: oppId(), leg1: legs[0], leg2: legs[1], aggTeamA: agg[0], aggTeamB: agg[1], winnerId }) as UclKnockoutTie;
  const tell = (t: UclKnockoutTie, last: MatchResult, seasonNumber = 1, round = 14) =>
    feedOf({
      competition: 'ucl', round, seasonNumber, lastUserMatch: last,
      ucl: { stage: 'qf', leaguePhaseRound: 8, ties: { playoff: [], r16: [], qf: [t], sf: [], final: [] }, completed: false, userParticipated: true } as unknown as UclTournamentState,
    });
  const story = (feed: SeasonNewsFeedState) => feed.items.find((it) => it.topicKey?.startsWith('ucl-ko-qf'))!;
  const post = (feed: SeasonNewsFeedState) => feed.communityPosts!.find((p) => p.topicKey?.startsWith('post-ucl-ko'))!;
  const talk = (feed: SeasonNewsFeedState) => [
    ...story(feed).comments!.map((c) => c.text),
    ...post(feed).comments.map((c) => c.text),
  ];
  const SAD = /여기까지|고생했다|박수 쳐주자|잠이 안 온다|하이라이트는 못 보겠다|세긴 세더라|흐름 넘어가면|축구 얘기 금지|막힐 줄은/;

  it('beaten in the second leg but through on aggregate is told as going through', () => {
    const seen = new Set<string>();
    for (const [us, them, a, b] of [[1, 2, 4, 2], [0, 1, 3, 1], [2, 3, 5, 3], [0, 2, 3, 2]] as const) {
      for (const seasonNumber of [1, 2, 3]) {
        const round = 10 + us + 2 * them;
        const second = leg(us, them);
        const feed = tell(tie([leg(a - us, b - them), second], [a, b], USER), second, seasonNumber, round);
        expect(story(feed).visualMeta!.kind).toBe('ucl_knockout_night');
        expect(story(feed).visualMeta!.isWin).toBe(true);
        expect(story(feed).body).toContain('4강');
        expect(talk(feed).filter((t) => SAD.test(t))).toEqual([]);
        seen.add(story(feed).comments![0].text);
        expect(story(feed).comments![0].text).toMatch(/졌지만|지고도|이겨 둔|졌는데/);
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });

  it('out is still out, and a lost first leg is still a bad night', () => {
    const second = leg(1, 2);
    const out = tell(tie([leg(1, 1), second], [2, 3], oppId()), second);
    expect(story(out).visualMeta!.kind).toBe('crisis_press');
    expect(story(out).visualMeta!.isLoss).toBe(true);
    const first = leg(0, 2);
    const down = tell(tie([first], [0, 2], null), first);
    expect(story(down).visualMeta!.kind).toBe('crisis_press');
    expect(talk(down).some((t) => /4강 간다|올라갔으니/.test(t))).toBe(false);
  });

  it('after a drawn first leg nobody asks for more of the same', () => {
    for (const seasonNumber of [1, 2, 3]) {
      const first = leg(1, 1);
      const texts = talk(tell(tie([first], [1, 1], null), first, seasonNumber));
      expect(texts.filter((t) => /이렇게만 하자|앞서 있으니까|이긴|이겨 놓/.test(t))).toEqual([]);
      expect(texts.some((t) => /비겼|비긴|아무도 모른다|2차전에 다|2차전이 진짜|한 번 더 붙어|잡아야지/.test(t))).toBe(true);
    }
  });
});

// ── 3-story-2 ────────────────────────────────────────────────────────────────

describe('3-story-2: the story of a quiet round', () => {
  const TEAMS = Array.from({ length: 20 }, (_, i) => `t${i + 1}`);
  const table = (points: number[], played: number): StandingRow[] =>
    points.map((p, i) => ({
      teamId: i === 6 ? USER : TEAMS[i], teamName: i === 6 ? '우리 팀' : `${i + 1}번 구단`, shortName: `${i + 1}`, primaryColor: '#111111', secondaryColor: '#222222',
      isUser: i === 6, played, won: Math.floor(p / 3), drawn: p % 3, lost: played - Math.floor(p / 3) - (p % 3),
      goalsFor: 60 - i, goalsAgainst: 20 + i, goalDifference: 40 - 2 * i, points: p, form: ['W', 'D', 'L', 'W', 'W'],
    }));
  const base: RoundFillerInput = {
    round: 25, totalRounds: 38, userClubId: USER, userClubName: '우리 팀', allPlayerStats: {},
    standings: table([60, 58, 50, 45, 44, 43, 41, 38, 36, 35, 33, 32, 30, 29, 28, 26, 25, 24, 20, 12], 25),
  };
  const idsOf = (input: RoundFillerInput) => buildRoundFillerStories('table', input).flatMap((s) => (s ? [s.id] : []));

  it('has at least six different angles, and only the ones the table bears out', () => {
    const ids = idsOf({ ...base, prevUserRank: 9 });
    expect(ids.length).toBeGreaterThanOrEqual(6);
    expect(ids).toEqual(expect.arrayContaining(['lead-close', 'europe', 'drop-line', 'our-move', 'our-gaps', 'goals']));
    expect(ids).not.toContain('lead-level');
    expect(ids).not.toContain('runaway');
    expect(ids).not.toContain('settled');
    const bodies = buildRoundFillerStories('table', { ...base, prevUserRank: 9 }).flatMap((s) => (s ? [s.body] : []));
    expect(new Set(bodies.map((b) => b.split('.')[0])).size).toBe(bodies.length);
    // the numbers come from the table
    const move = buildRoundFillerStories('table', { ...base, prevUserRank: 9 }).find((s) => s?.id === 'our-move')!;
    expect(move.body).toContain('9위에서 7위로 올랐습니다');
    expect(move.body).toContain('바로 위 6위 6번 구단과는 2점 차');
    expect(buildRoundFillerStories('table', { ...base, prevUserRank: 5 }).find((s) => s?.id === 'our-move')!.headline).toContain('내려왔다');
    expect(idsOf({ ...base, prevUserRank: 7 })).not.toContain('our-move');
  });

  it('a title that is settled is not a race any more', () => {
    const ids = idsOf({ ...base, round: 36, standings: table([90, 70, 60, 55, 54, 53, 51, 48, 46, 45, 43, 42, 40, 39, 38, 36, 35, 34, 30, 22], 36) });
    expect(ids).toContain('settled');
    expect(ids).not.toContain('lead');
    expect(ids).not.toContain('runaway');
  });

  it('the last round names the champions and nothing else', () => {
    const last = { ...base, round: 38, standings: table([90, 90, 60, 55, 54, 53, 51, 48, 46, 45, 43, 42, 40, 39, 38, 36, 35, 34, 30, 22], 38) };
    const told = buildRoundFillerStories('table', last).flatMap((s) => (s ? [s] : []));
    expect(told.length).toBeGreaterThanOrEqual(3);
    for (const s of told) {
      expect(`${s.headline} ${s.body}`).toMatch(/우승/);
      expect(`${s.headline} ${s.body}`).toContain('1번 구단');
      expect(s.body).not.toMatch(/남은 경기|다음 라운드/);
    }
    for (const kind of ROUND_FILLER_KINDS) {
      const [a, b] = ROUND_FILLER_COMMENTS[kind](true);
      expect([...a, ...b].filter((t) => t !== false && /다음 라운드|남은 경기|계산기/.test(t))).toEqual([]);
    }
  });

  it('points never look like a score line', () => {
    for (const lead of [[60, 58], [60, 60], [70, 60]]) {
      const input = { ...base, standings: table([...lead, 50, 45, 44, 43, 41, 38, 36, 35, 33, 32, 30, 29, 28, 26, 25, 24, 20, 12], 25) };
      for (const s of buildRoundFillerStories('table', input)) {
        expect(s?.visual.scoreText ?? '').not.toMatch(/\d+\s*[:-]\s*\d+/);
      }
    }
  });

  it('results of other grounds and the next opponent come from the fixtures', () => {
    const fx = (round: number, h: string, a: string, score?: [number, number]): Fixture =>
      ({ id: `${round}-${h}`, round, homeTeamId: h, awayTeamId: a, played: Boolean(score), score }) as Fixture;
    const fixtures = [
      fx(25, 't1', 't2', [4, 3]), fx(25, 't3', USER, [1, 1]), fx(25, 't4', 't5', [0, 1]), fx(25, 't6', 't8', [2, 1]), fx(25, 't9', 't10', [1, 0]),
      fx(7, 't4', USER, [2, 0]), fx(26, USER, 't4'),
    ];
    const roundup = buildRoundFillerStories('roundup', { ...base, fixtures }).flatMap((s) => (s ? [s] : []));
    expect(roundup.find((s) => s.id === 'most-goals')!.headline).toContain('1번 구단 4-3 2번 구단');
    expect(roundup.find((s) => s.id === 'totals')!.body).toContain('모두 14골');
    const next = buildRoundFillerStories('next', { ...base, fixtures }).flatMap((s) => (s ? [s] : []));
    expect(next.find((s) => s.id === 'who')!.body).toContain('26라운드에서 4번 구단과 만납니다. 안방 경기입니다');
    expect(next.find((s) => s.id === 'first-meeting')!.body).toContain('4번 구단에 0-2로 졌습니다');
    expect(buildRoundFillerStories('next', { ...base, fixtures: fixtures.slice(0, 5) })).toEqual([]);
  });
});

// ── 3-story-3 ────────────────────────────────────────────────────────────────

describe('3-story-3: rumours of a cheap player', () => {
  it('five in a row read five different ways, and only two get a post', () => {
    const season = state.season!;
    const window = season.transferWindows[0];
    const club = season.clubs.find((c) => c.id !== USER)!;
    const hints = season.aiRosters[club.id].slice(0, 5).map((p): SeededBargainHint => ({
      playerId: p.id, playerName: p.name, position: p.position, ovr: p.ovr, clubId: club.id, clubName: club.name,
      leagueId: 'epl', hintKind: 'slump_fire_sale', discountPct: 25, bargainReason: '', seededAtRound: 1,
    }));
    let feed: SeasonNewsFeedState | undefined;
    const items = new Map<string, SeasonNewsItem>();
    const posts = new Map<string, { title: string; body: string; comments: string[] }>();
    for (let round = window - 5; round < window; round += 1) {
      feed = feedOf({
        round, prevFeed: feed,
        upcomingTransferHints: { windowType: 'winter', targetWindowRound: window, seededBargains: hints, seededMegaOffer: null, publishedHintKeys: [] },
      });
      feed.items.filter((it) => it.topicKey?.startsWith('hint-bargain')).forEach((it) => items.set(it.topicKey!, it));
      feed.communityPosts!.filter((p) => p.topicKey?.startsWith('hint-bargain')).forEach((p) =>
        posts.set(p.topicKey!, { title: p.title, body: p.body, comments: p.comments.map((c) => c.text) }));
    }
    expect(items.size).toBe(5);
    expect(posts.size).toBe(2);
    const bare = (text: string) => hints.reduce((t, h) => t.split(h.playerName).join('○').split(`${h.ovr}`).join('#'), text).replace(/(○\S*?)(을|를|이|가|은|는|과|와)(?=\s)/g, '○');
    const all = [...items.values()];
    expect(new Set(all.map((it) => bare(it.headline))).size).toBe(5);
    expect(new Set(all.map((it) => bare(it.body))).size).toBe(5);
    expect(new Set(all.map((it) => bare(it.comments![0].text))).size).toBe(5);
    expect(new Set([...posts.values()].map((p) => bare(p.body))).size).toBe(2);
    expect(new Set([...posts.values()].map((p) => bare(p.comments[1]))).size).toBe(2);
  });
});

// ── 3-story-4, 3-story-6: the wording ────────────────────────────────────────

describe('3-story-4, 3-story-6: wording that depends on the number', () => {
  const ctx = (over: Partial<CommunityTemplateContext> = {}): CommunityTemplateContext =>
    ({
      club: '우리 팀', opp: '상대 팀', score: '3 - 1', rank: 1, points: 60, round: 25, remainingRounds: 13, player: '김하나', playerAge: 20, playerOvr: 80,
      playerApps: 10, mom: '박둘', momRating: '7.4', tacticName: '압박 축구', formation: '4-3-3', goals: 3, assists: 0, ...over,
    }) as CommunityTemplateContext;
  const byId = (pool: readonly CommunityPostTemplate[], id: string) => pool.find((t) => t.id === id)!;

  it('the particle after a score follows its last number', () => {
    expect(josa('3 - 1', '이면/면')).toBe('3 - 1이면');
    expect(josa('0 - 0', '이면/면')).toBe('0 - 0이면');
    expect(josa('2 - 2', '이면/면')).toBe('2 - 2면');
    const nm2 = byId(NORMAL_MATCH_TEMPLATES, 'nm-2');
    expect(nm2.title(ctx({ score: '3 - 1' }))).toContain('원정 3 - 1이면');
    expect(nm2.title(ctx({ score: '2 - 2' }))).toContain('원정 2 - 2면');
  });

  it('a zero is left out of a sentence', () => {
    expect([goalAssistText(3, 2), goalAssistText(3, 0), goalAssistText(0, 2)]).toEqual(['3골 2도움', '3골', '2도움']);
    expect(tidyScorerSummary('홀란 (30골 0도움)')).toBe('홀란(30골)');
    expect(tidyScorerSummary('홀란(30골 5도움)')).toBe('홀란(30골 5도움)');
    expect(tidyScorerSummary('-')).toBe('-');
  });

  it('nobody works out the final place once the title is won', () => {
    const nm5 = byId(NORMAL_MATCH_TEMPLATES, 'nm-5');
    expect(nm5.fits!(ctx())).toBe(true);
    expect(nm5.fits!(ctx({ title: 'won' }))).toBe(false);
  });

  it('a man of OVR 85, or past 23, is not written about as a promise', () => {
    const open = (over: Partial<CommunityTemplateContext>) => YOUTH_DEBUT_TEMPLATES.filter((t) => t.fits?.(ctx(over)) ?? true).map((t) => t.id);
    expect(open({ playerOvr: 80, playerAge: 20 })).toEqual(expect.arrayContaining(['yd-2', 'yd-3']));
    for (const star of [{ playerOvr: 85, playerAge: 20 }, { playerOvr: 80, playerAge: 24 }, { playerOvr: 88, playerAge: 22, playerApps: 1 }]) {
      const ids = open(star);
      expect(ids.length).toBeGreaterThan(0);
      expect(ids.filter((id) => ['yd-1', 'yd-2', 'yd-3'].includes(id))).toEqual([]);
    }
  });

  it('a full house in Europe is not told with a league-phase place', () => {
    const boom = byId(TICKET_SELLOUT_TEMPLATES, 'tk-boom-5');
    expect(boom.body(ctx({ inEurope: true, rank: 23 }))).not.toContain('23위');
    expect(boom.body(ctx({ inEurope: false, rank: 3 }))).toContain('3위');
  });

  it('a final without us has no manager of ours', () => {
    const text = JSON.stringify(Object.values(cupTemplates), (_k, v) => (typeof v === 'function' ? String(v) : v));
    expect(text).not.toContain('우리 감독 오늘 선발');
  });

  it('the cup run ends its five articles with five different lines', () => {
    const rows = state.season!.standings;
    const us = rows.find((r) => r.teamId === USER)!;
    const others = rows.filter((r) => r.teamId !== USER);
    const at = (rank: number, mine: number, leader: number, played: number) =>
      [...others.slice(0, rank - 1), us, ...others.slice(rank - 1)].map((r, i) => ({ ...r, played, points: r.teamId === USER ? mine : i === 0 ? leader : Math.max(0, Math.min(mine, leader) - i) }));
    for (const t of [at(1, 60, 60, 25), at(1, 95, 95, 37), at(3, 50, 55, 25), at(4, 50, 80, 36), at(9, 30, 60, 25)]) {
      const { steps } = computeCupAmbition({ table: t, totalRounds: 38 });
      expect(new Set(steps).size).toBe(5);
    }
  });

  it('the matches after a crisis are counted the way people talk', () => {
    expect(afterCrisisLines(1, 0, 0)).toContain('다음 경기는 이겼다.');
    expect(afterCrisisLines(0, 1, 0)).toContain('다음 경기는 비겼다.');
    expect(afterCrisisLines(0, 0, 1)).toContain('다음 경기는 졌다.');
    expect(afterCrisisLines(2, 2, 1)).toContain('이후 5경기에서는 2승 2무 1패였다.');
    expect(afterCrisisLines(3, 0, 0)).toContain('다음 3경기는 모두 이겼다.');
    for (let w = 0; w <= 3; w += 1) for (let d = 0; d <= 3; d += 1) for (let l = 0; l <= 3; l += 1) {
      if (w + d + l === 0) continue;
      for (const line of afterCrisisLines(w, d, l)) expect(line).not.toMatch(/(?<!\d)0(승|무|패)|1경기에서는|승였다|승로/);
    }
  });

  it('in 2003 nobody at the press conference is a data reporter', () => {
    const labels = PRESS_CONFERENCE_EVENTS.map((e) => e.speakerLabel ?? '');
    expect(labels.filter((l) => l.includes('데이터 기자'))).toEqual([]);
    expect(labels.filter((l) => l.includes('기록 담당 기자'))).toHaveLength(1);
  });
});

// ── 3-story-5 ────────────────────────────────────────────────────────────────

describe('3-story-5: growth that did not happen is no news', () => {
  const growth = (oldOvr: number, newOvr: number): AcademyGrowthEvent => ({
    id: `acad-${oldOvr}-${newOvr}`, playerId: 'y1', playerName: '김유스', position: 'MF', season: 1, seasonNumber: 1, phase: 'first_half', checkpoint: 'midseason',
    round: 10, oldOvr, newOvr, ovrDelta: newOvr - oldOvr, isBreakthrough: true, headline: '', reportLine: '',
  });
  it('84 to 84 brings neither an article nor a post, 80 to 84 brings both', () => {
    const flat = feedOf({ academyGrowthEvents: [growth(84, 84)] });
    expect([...flat.items, ...flat.communityPosts!].filter((x) => x.topicKey?.startsWith('academy-bt'))).toEqual([]);
    const real = feedOf({ academyGrowthEvents: [growth(84, 84), growth(80, 84)] });
    expect(real.items.find((x) => x.topicKey?.startsWith('academy-bt'))!.body).toContain('80에서 84로');
    expect(real.communityPosts!.some((x) => x.topicKey?.startsWith('academy-bt'))).toBe(true);
    expect(linesOf(real).filter((l) => /OVR \+0|급성장 \+0|84에서 84/.test(l))).toEqual([]);
  });
});

// ── the count: whole careers, read as the player reads them ──────────────────

/**
 * Three seasons a seed, league and Europe. A line counts as repeated when the same place in the same
 * kind of text (headline, body, comment) says the same within four rounds. "Same" ignores who and how
 * many: club and player names and numbers are blanked out. Before v12.91.0's third review this counted
 * 465 such lines and 97 word-for-word ones over seven careers.
 */
describe('3-story-2, 3-story-3: three seasons without the same line inside four rounds', () => {
  interface Told { season: number; where: 'league' | 'ucl'; kind: 'news' | 'post'; round: number; key: string; headline: string; body: string; comments: string[] }

  function play(seed: number, leagueId: LeagueId, boost: number): { told: Told[]; clubs: Set<string>; people: Set<string>; thin: string[]; rounds: number } {
    const rng = (a: number) => () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    vi.spyOn(Math, 'random').mockImplementation(rng(seed * 15485863));
    const told: Told[] = [];
    const clubs = new Set<string>();
    const people = new Set<string>();
    const seen = new Set<string>();
    const newsPerRound = new Map<string, number>();
    let st = run(createInitialState(), { type: 'START_DRAFT' }, { type: 'AUTO_COMPLETE_DRAFT' }, { type: 'SELECT_LEAGUE', payload: { leagueId } });
    const up = (p: Player | null) => p && { ...p, ovr: Math.min(99, p.ovr + boost), att: Math.min(99, p.att + boost), mid: Math.min(99, p.mid + boost), def: Math.min(99, p.def + boost) };
    if (boost > 0) st = { ...st, starters: st.starters.map(up), bench: st.bench.map(up) };

    const read = () => {
      const s = st.season;
      if (!s?.newsFeed) return;
      const season = s.seasonNumber ?? 1;
      const add = (id: string, t: Omit<Told, 'season' | 'where'>, competition: string) => {
        if (seen.has(`${season}|${id}`)) return;
        seen.add(`${season}|${id}`);
        told.push({ season, where: competition === 'ucl' ? 'ucl' : 'league', ...t });
        if (t.kind === 'news' && competition !== 'ucl') {
          const k = `${season}|${t.round}`;
          newsPerRound.set(k, (newsPerRound.get(k) ?? 0) + 1);
        }
      };
      s.newsFeed.items.forEach((it) =>
        add(it.id, { kind: 'news', round: it.round, key: it.topicKey ?? '', headline: it.headline, body: it.body, comments: (it.comments ?? []).map((c) => c.text) }, it.competition));
      (s.newsFeed.communityPosts ?? []).forEach((p) =>
        add(p.id, { kind: 'post', round: p.round, key: p.topicKey ?? '', headline: p.title, body: p.body, comments: p.comments.map((c) => c.text) }, p.competition));
    };
    const names = () => {
      const s = st.season!;
      if (st.userClub) clubs.add(st.userClub.name);
      [...s.clubs, ...(s.ucl?.clubs ?? []), ...Object.values(s.otherLeagues ?? {}).flatMap((l) => l?.clubs ?? [])].forEach((c) => clubs.add(c.name));
      const rosters = [s.aiRosters, s.ucl?.aiRosters ?? {}, ...Object.values(s.otherLeagues ?? {}).map((l) => l?.aiRosters ?? {})];
      rosters.flatMap((r) => Object.values(r)).flat().forEach((p) => people.add(p.name));
      [...players(st.starters), ...players(st.bench), ...(s.academyYouth ?? [])].forEach((p) => people.add(p.name));
      Object.values(s.allPlayerStats).forEach((x) => people.add(x.playerName));
    };
    const act = (...actions: Action[]) => {
      for (const a of actions) {
        const before = st;
        st = gameReducer(st, a);
        if (before.season?.newsFeed !== st.season?.newsFeed) read();
      }
    };
    const clear = () => {
      for (let i = 0; i < 6; i += 1) {
        const event = st.season?.managerEvents?.activeEvent;
        if (!event) break;
        act({ type: 'RESOLVE_MANAGER_EVENT', payload: { choiceId: event.choices[(i + seed) % event.choices.length].id } }, { type: 'DISMISS_MANAGER_EVENT_RESOLUTION' });
      }
      if (st.season?.staffCoach?.pendingSelection) act({ type: 'SKIP_STAFF_COACH' });
      act({ type: 'DISMISS_INJURY_ALERTS' }, { type: 'AUTO_OPTIMIZE_LINEUP' });
    };

    for (let season = 1; season <= 3; season += 1) {
      act({ type: 'REFRESH_ROUND_NEWS' });
      for (let guard = 0; guard < 160 && st.phase === 'season'; guard += 1) {
        clear();
        if (st.season!.transferMarket.isOpen) {
          act({ type: 'TRANSFER_CLOSE_WINDOW' });
          continue;
        }
        const at = () => `${st.season!.currentRound}|${st.season!.cup?.pendingStage}`;
        const before = at();
        act({ type: 'SIMULATE_SINGLE_MATCH_INSTANT' }, { type: 'REFRESH_ROUND_NEWS' });
        if (before === at() && st.phase === 'season') act({ type: 'SIMULATE_TO_NEXT_TRANSFER' });
        if (st.phase === 'season' && st.season!.currentRound >= st.season!.totalRounds) break;
      }
      names();
      act({ type: 'SKIP_TO_SEASON_END' }, { type: 'REFRESH_ROUND_NEWS' });
      // every career plays in Europe, so the knockout texts are read too
      const rows = [...st.season!.standings];
      const mine = rows.findIndex((r) => r.teamId === USER);
      if (mine > 3) {
        rows.splice(3, 0, ...rows.splice(mine, 1));
        st = { ...st, season: { ...st.season!, standings: rows } };
      }
      act({ type: 'ENTER_UCL_MODE' });
      for (let guard = 0; guard < 60 && st.phase === 'ucl' && !st.season!.ucl?.completed; guard += 1) {
        clear();
        const before = st.season!.ucl;
        act({ type: 'SIMULATE_SINGLE_MATCH_INSTANT' }, { type: 'REFRESH_ROUND_NEWS' });
        if (before === st.season!.ucl) act({ type: 'SIMULATE_UCL_PLAYOFF_BYE' });
      }
      names();
      if (season === 3) break;
      if (st.season!.ucl && !st.season!.ucl.completed) act({ type: 'SIMULATE_UCL_TO_END' });
      st = { ...st, phase: 'season_end' };
      act(
        { type: 'ENTER_DYNASTY_OFFSEASON' },
        ...([2, 3, 4] as const).map((step): Action => ({ type: 'OFFSEASON_SET_STEP', payload: { step } })),
        { type: 'OFFSEASON_EMERGENCY_FILL' },
        { type: 'START_NEXT_DYNASTY_SEASON' },
      );
      expect(st.season!.seasonNumber).toBe(season + 1);
    }
    const total = st.season!.totalRounds;
    const rounds = [...newsPerRound].filter(([k]) => Number(k.split('|')[1]) <= total);
    return { told, clubs, people, thin: rounds.filter(([, n]) => n < 2).map(([k]) => k), rounds: rounds.length };
  }

  /** Lines told again less than four rounds after the last time, word for word or only with other names and numbers */
  function repeats(told: Told[], blank: (t: string) => string): string[] {
    const last = new Map<string, number>();
    const again: string[] = [];
    for (const t of told) {
      const parts = [['headline', t.headline], ['body', t.body], ...t.comments.map((c) => ['comment', c])] as const;
      for (const [part, text] of parts) {
        if (!text) continue;
        const key = [t.season, t.where, t.kind, part, blank(text)].join('|');
        const was = last.get(key);
        if (was !== undefined && t.round > was && t.round - was < 4) again.push(`${was}R→${t.round}R ${key}`);
        last.set(key, t.round);
      }
    }
    return again;
  }

  const CAREERS: [number, LeagueId, number][] = [[1, 'laliga', 0], [5, 'epl', 7], [8, 'bundesliga', 9]];
  it.each(CAREERS)('career %i (%s, +%i)', (seed, leagueId, boost) => {
    const { told, clubs, people, thin, rounds } = play(seed, leagueId, boost);
    expect(rounds).toBeGreaterThan(95);
    expect(new Set(told.filter((t) => t.where === 'ucl').map((t) => t.season)).size).toBeGreaterThanOrEqual(2);

    const names = [...clubs].map((n): [string, string] => [n, '◇']).concat([...people].map((n): [string, string] => [n, '○']))
      .filter(([n]) => n.length > 1).sort((a, b) => b[0].length - a[0].length);
    const memo = new Map<string, string>();
    const blank = (text: string): string => {
      const known = memo.get(text);
      if (known !== undefined) return known;
      let out = text;
      for (const [name, mark] of names) if (out.includes(name)) out = out.split(name).join(mark);
      out = out.replace(/\d+(\.\d+)?/g, '#').replace(/(?<=[◇○#])(은|는|이|가|을|를|과|와|으로|로)(?=\s)/g, '~');
      memo.set(text, out);
      return out;
    };
    const exact = repeats(told, (t) => t);
    const alike = repeats(told, blank);
    expect(exact.length, exact.join('\n')).toBeLessThanOrEqual(1);
    expect(alike.length, alike.join('\n')).toBeLessThanOrEqual(5);

    // the fillers keep their distance, and do not fight for the round with the main story
    const fillers = told.filter((t) => t.kind === 'news' && t.where === 'league' && ROUND_FILLER_KINDS.some((k) => t.key.startsWith(`${k}-r`)));
    // since v13.1.0 the match reports, rivals and old pupils fill most rounds by themselves
    expect(fillers.length).toBeGreaterThan(2);
    for (const kind of ROUND_FILLER_KINDS) {
      const mine = fillers.filter((t) => t.key.startsWith(`${kind}-r`));
      mine.slice(1).forEach((t, i) => {
        if (t.season === mine[i].season) expect(t.round - mine[i].round, `${kind} ${mine[i].round}R→${t.round}R`).toBeGreaterThanOrEqual(4);
      });
    }
    // hardly any round is left with a single story
    expect(thin.length, thin.join(', ')).toBeLessThanOrEqual(1);

    // two posts a window about a cheap player
    for (const season of [1, 2, 3]) {
      const hints = told.filter((t) => t.kind === 'post' && t.season === season && t.key.startsWith('hint-bargain-'));
      for (const window of ['winter', 'summer']) expect(hints.filter((t) => t.key.startsWith(`hint-bargain-${window}`)).length).toBeLessThanOrEqual(2);
    }
    const text = told.flatMap((t) => [t.headline, t.body, ...t.comments]);
    expect(text.filter((t) => /(?<!\d)0골 \d+도움|\d+골 0도움|OVR \+0/.test(t))).toEqual([]);
  }, 60_000);
});
