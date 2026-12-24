import { beforeAll, describe, expect, it } from 'vitest';
import {
  describeExPlayer,
  describeRivalry,
  exPlayersInMatch,
  readMeeting,
  recordDynastyNarrative,
  resolveDuel,
  rivalryStageOf,
  sanitizeAlumni,
  sanitizeNewsDeck,
  sanitizeRivalryState,
  tableBeforeRound,
} from '../engine/rivalryEngine';
import { sanitizePhoneNews } from '../engine/narrativePhoneEngine';
import { CUE_TESTS } from '../data/news/cues';
import { buildStoryContext } from '../engine/storyContextEngine';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { DynastyCareerState, DynastyPlayerCareerRecord } from '../types/dynasty';
import type { GameState, SeasonState } from '../types/game';
import type { MatchEvent, MatchPlayerRating, MatchResult } from '../types/league';
import type { Player } from '../types/player';
import type { AlumniRecord } from '../types/rivalry';

/** One match of ours: goals as [minute, ours?, name] */
type Goal = readonly [number, 'us' | 'them', string];
let seq = 0;

describe('v13.1.0 라이벌 관계와 옛 제자', () => {
  let base: GameState;
  let season: SeasonState;
  let opp: string;
  let other: string;
  const none = new Set<string>();

  beforeAll(() => {
    base = [
      { type: 'START_DRAFT' },
      { type: 'AUTO_COMPLETE_DRAFT' },
      { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } },
    ].reduce((s, a) => gameReducer(s, a as Parameters<typeof gameReducer>[1]), createInitialState());
    season = { ...base.season!, seasonNumber: 1 };
    [opp, other] = season.clubs.filter((c) => !c.isUser).map((c) => c.id);
  });

  const play = (
    round: number,
    goals: readonly Goal[],
    over: Partial<MatchResult> & { reds?: Array<[number, 'us' | 'them', string]>; vs?: string; half?: [number, number]; oppRows?: Partial<MatchPlayerRating>[] } = {},
  ): MatchResult => {
    const { reds = [], vs = opp, half, oppRows = [], ...rest } = over;
    const id = (side: 'us' | 'them') => (side === 'us' ? USER_CLUB_ID : vs);
    const events = [
      ...goals.map(([minute, side, name]) => ({ minute, type: 'goal', teamId: id(side), scorerId: name, scorerName: name })),
      ...reds.map(([minute, side, name]) => ({ minute, type: 'red', teamId: id(side), scorerId: name, scorerName: name })),
    ] as unknown as MatchEvent[];
    const count = (side: 'us' | 'them', upTo = 200) => goals.filter((g) => g[1] === side && g[0] <= upTo).length;
    seq += 1;
    return {
      fixtureId: `f-${seq}`, round, competition: 'league', homeTeamId: USER_CLUB_ID, awayTeamId: vs,
      homeGoals: count('us'), awayGoals: count('them'),
      halftimeHomeGoals: half?.[0] ?? count('us', 45), halftimeAwayGoals: half?.[1] ?? count('them', 45),
      events, homePossession: 50, awayPossession: 50, homeShots: 10, awayShots: 10, homeShotsOnTarget: 5, awayShotsOnTarget: 5,
      momPlayerId: '', momPlayerName: '', momPlayerRating: 7,
      playerRatings: oppRows.map((r) => ({ playerId: 'x', playerName: 'x', teamId: vs, position: 'FW', rating: 7, goals: 0, assists: 0, minutesPlayed: 90, ...r })),
      ...rest,
    } as unknown as MatchResult;
  };
  const after = (dynasty: DynastyCareerState, matches: MatchResult[], more: Partial<SeasonState> = {}, previousSeason: SeasonState | null = null) =>
    recordDynastyNarrative({
      dynasty,
      season: {
        ...season,
        userMatchHistory: matches.filter((m) => m.competition === 'league'),
        userCupMatchHistory: matches.filter((m) => m.competition === 'cup'),
        userUclMatchHistory: matches.filter((m) => m.competition === 'ucl'),
        ...more,
      },
      previousSeason,
      squadIds: none,
    });
  const fresh = (): DynastyCareerState => ({ ...base.dynasty!, rivalries: undefined, alumni: undefined });

  it('맞대결 전적과 연속 기록, 극장골과 역전, 대패를 기억한다', () => {
    const list = [
      play(3, [[10, 'them', '원정수'], [70, 'us', '김도윤'], [88, 'us', '박지후']]),
      play(20, [[5, 'them', 'a'], [30, 'them', 'b'], [60, 'them', 'c']]),
    ];
    const d = after(fresh(), list);
    const rec = d.rivalries!.clubs[opp];
    expect(rec).toMatchObject({ p: 2, w: 1, d: 0, l: 1, gf: 2, ga: 4, streak: -1 });
    expect(rec.moments!.map((m) => m.k)).toEqual(expect.arrayContaining(['late_win', 'comeback', 'heavy_loss']));
    expect(rec.moments!.find((m) => m.k === 'late_win')).toMatchObject({ m: 88, n: '박지후', gf: 2, ga: 1 });
    expect(rivalryStageOf(rec)).toBeGreaterThanOrEqual(1);
  });

  it('같은 경기는 두 번 세지 않고, 시즌이 바뀌어도 쌓인다', () => {
    const first = play(3, [[88, 'us', '박지후']]);
    const once = after(fresh(), [first]);
    expect(after(once, [first])).toBe(once);
    expect(after(once, [first, play(22, [[50, 'us', '김도윤']])]).rivalries!.clubs[opp].p).toBe(2);
    const s2 = recordDynastyNarrative({
      dynasty: once,
      season: { ...season, seasonNumber: 2, userMatchHistory: [play(1, [[89, 'them', '원정수']])], userCupMatchHistory: [], userUclMatchHistory: [] },
      squadIds: none,
    });
    expect(s2.rivalries!.cursor.s).toBe(2);
    expect(s2.rivalries!.clubs[opp]).toMatchObject({ p: 2, w: 1, l: 1, streak: -1 });
  });

  it('한 경기만으로 라이벌이 되지 않고, 되풀이된 승부가 단계를 올린다', () => {
    const side = (r: number, a: 'us' | 'them', b: 'us' | 'them') =>
      play(r, [[10, b, 'a'], [20, b, 'b'], [60, a, 'c'], [70, a, 'd'], [90, a, 'e']], { reds: [[80, 'them', 'z']] });
    const drama = (r: number) => (r % 2 === 1 ? side(r, 'us', 'them') : side(r, 'them', 'us'));
    let d = fresh();
    const seen: number[] = [];
    for (let i = 1; i <= 4; i += 1) {
      d = after(d, Array.from({ length: i }, (_, k) => drama(k + 1)));
      seen.push(rivalryStageOf(d.rivalries!.clubs[opp]));
    }
    expect(seen[0]).toBeLessThan(2);
    expect(seen).toEqual([...seen].sort());
    expect(seen[3]).toBe(3);
    const told = describeRivalry({ dynasty: d, clubId: opp, seasonNumber: 1 })!;
    expect(told).toMatchObject({ stage: 3, label: '숙적', p: 4, w: 2, l: 2 });
  });

  it('만날 때마다 이긴 팀은 라이벌로 부르지 않는다', () => {
    const rout = (r: number) => play(r, [[10, 'us', 'a'], [20, 'us', 'b'], [30, 'us', 'c'], [60, 'us', 'd']]);
    const easy = after(fresh(), [1, 5, 9, 13, 17, 21].map(rout));
    expect(rivalryStageOf(easy.rivalries!.clubs[opp])).toBe(0);
    const close = (r: number) => play(r, [[10, 'them', 'a'], [60, 'us', 'b'], [90, 'us', 'c']]);
    const narrow = after(fresh(), [1, 5, 9, 13, 17, 21].map(close));
    expect(rivalryStageOf(narrow.rivalries!.clubs[opp])).toBe(1);
    const once = after(fresh(), [play(1, [[10, 'them', 'a'], [60, 'us', 'b'], [70, 'us', 'c']])]).rivalries!.clubs[opp];
    expect(once.moments!.map((m) => m.k)).toEqual(['comeback']);
  });

  it('여러 번 이기고 한 번 진 팀은 라이벌까지 올라가지 않는다', () => {
    const heavy = (r: number) => play(r, [[10, 'us', 'a'], [20, 'us', 'b'], [30, 'us', 'c'], [90, 'us', 'd']]);
    const lost = play(9, [[90, 'them', 'z']], { reds: [[50, 'them', 'x'], [60, 'us', 'y']] });
    const mostly = after(fresh(), [heavy(1), heavy(5), lost, heavy(13), heavy(17), heavy(21)]).rivalries!.clubs[opp];
    expect(rivalryStageOf(mostly)).toBe(1);
    expect(rivalryStageOf({ ...mostly, w: 4 })).toBeGreaterThan(1);
    expect(rivalryStageOf({ ...mostly, moments: [...mostly.moments!, { s: 1, k: 'hijack', n: '이서준' }] })).toBeGreaterThan(1);
  });

  it('승부차기로 갈린 밤은 스코어가 아니라 올라간 쪽으로 센다', () => {
    const tie = (r: number, winnerTeamId: string) =>
      play(r, [[10, 'them', 'a'], [60, 'us', 'b']], {
        competition: 'cup',
        extraTime: { penalties: winnerTeamId === USER_CLUB_ID ? { homePenGoals: 5, awayPenGoals: 4 } : { homePenGoals: 3, awayPenGoals: 4 }, winnerTeamId },
      } as unknown as Partial<MatchResult>);
    expect(after(fresh(), [tie(1, opp)]).rivalries!.clubs[opp].seq).toBe('l');
    expect(after(fresh(), [tie(1, USER_CLUB_ID)]).rivalries!.clubs[opp].seq).toBe('w');
    const kept = after(fresh(), [tie(1, opp)]).rivalries!;
    const short = sanitizeRivalryState({ ...kept, clubs: { [opp]: { ...kept.clubs[opp], p: 2, seq: 'W' } } })!;
    expect(short.clubs[opp].seq).toBeUndefined();
    expect(sanitizeRivalryState(kept)!.clubs[opp].seq).toBe('l');
  });

  it('뒤에 치른 컵 경기를 앞 경기의 옛이야기로 꺼내지 않고, 되찾은 우승컵도 안다', () => {
    const league = play(5, [[10, 'us', 'a']]);
    const cupExit = play(1, [[60, 'them', 'b']], { competition: 'cup' });
    const both = after(fresh(), [league, cupExit]);
    const told = describeRivalry({ dynasty: both, clubId: opp, seasonNumber: 1, about: { c: 'league', r: 5 } })!;
    expect(told.prev).toBeUndefined();
    expect(told.memory).toBeUndefined();
    expect(describeRivalry({ dynasty: both, clubId: opp, seasonNumber: 1 })!.memory).toMatchObject({ kind: 'ko_loss', met: 0 });
    const final = after(fresh(), [play(4, [[60, 'them', 'b']], { competition: 'cup', fixtureId: 'cup-final-1' })]);
    const memory = (wonNow?: { cup?: boolean }) => describeRivalry({ dynasty: final, clubId: opp, seasonNumber: 2, wonNow })!.memory;
    expect(memory()).toMatchObject({ kind: 'final_loss' });
    expect(memory()!.cupHome).toBeUndefined();
    expect(memory({ cup: true })!.cupHome).toBe(true);
  });

  it('옛 패배는 그 뒤에 이겼는지까지 기억한다', () => {
    const heavy = play(3, [[10, 'them', 'a'], [20, 'them', 'b'], [60, 'them', 'c']]);
    const win = play(9, [[60, 'us', 'b']]);
    const today = play(20, [[60, 'us', 'b']]);
    const memory = (list: MatchResult[], about?: { c: 'league'; r: number }) =>
      describeRivalry({ dynasty: after(fresh(), list), clubId: opp, seasonNumber: 1, about })!.memory;
    expect(memory([heavy, today], { c: 'league', r: 20 })).toMatchObject({ kind: 'heavy_loss', sinceW: 0, sinceL: 0 });
    expect(memory([heavy, win, today], { c: 'league', r: 20 })).toMatchObject({ kind: 'heavy_loss', sinceW: 1 });
    expect(memory([heavy, today])).toMatchObject({ sinceW: 1 });
    // a stronger memory that has been settled gives way to one that still stands
    const lateLoss = play(5, [[90, 'them', 'a']]);
    const heavyAgain = play(12, [[10, 'them', 'a'], [20, 'them', 'b'], [60, 'them', 'c']]);
    expect(memory([lateLoss, win, heavyAgain])).toMatchObject({ kind: 'heavy_loss', stage: '12라운드' });
    // knocked out by them the last time: that night is the story, whatever happened before
    const cupExit = play(2, [[60, 'them', 'a']], { competition: 'cup', extraTime: undefined });
    expect(memory([lateLoss, cupExit])).toMatchObject({ kind: 'ko_loss' });
    const broken = sanitizeRivalryState({ ...after(fresh(), [heavy, win]).rivalries!, clubs: { [opp]: { ...after(fresh(), [heavy, win]).rivalries!.clubs[opp], seq: 'WWWWX' } } })!;
    expect(broken.clubs[opp].seq).toBeUndefined();
  });

  it('우승 경쟁은 둘 다 아직 우승할 수 있을 때만 말하고, 기록이 빠진 순위표로는 말하지 않는다', () => {
    const row = (teamId: string, points: number) => ({ teamId, points, gd: 0, gf: 0, played: 30 });
    const rest = Array.from({ length: 16 }, (_, i) => row(`x${i}`, 40 - i));
    const duel = (points: [number, number, number], round: number) =>
      resolveDuel({ table: [row('top', points[0]), row(USER_CLUB_ID, points[1]), row(opp, points[2]), ...rest], round, totalRounds: 38, opponentId: opp });
    expect(duel([70, 68, 66], 31)).toBe('title');
    expect(duel([72, 68, 64], 31)).not.toBe('title');
    expect(duel([72, 68, 67], 38)).not.toBe('title');
    const fixture = (round: number, home: string, away: string, score?: [number, number]) => ({
      id: `${round}-${home}`, round, homeTeamId: home, awayTeamId: away, played: Boolean(score),
      ...(score ? { result: { homeGoals: score[0], awayGoals: score[1] } } : {}),
    });
    const whole = [fixture(1, USER_CLUB_ID, 'a', [1, 0]), fixture(1, 'b', 'c', [0, 0]), fixture(2, USER_CLUB_ID, 'b', [1, 0]), fixture(2, 'a', 'c', [2, 0]), fixture(3, USER_CLUB_ID, 'c')] as unknown as SeasonState['fixtures'];
    expect(tableBeforeRound(whole, 3)?.[0]).toMatchObject({ teamId: USER_CLUB_ID, points: 6 });
    expect(tableBeforeRound(whole.filter((f) => f.round > 1), 3)).toBeNull();
    expect(tableBeforeRound(whole.map((f) => (f.id === '1-b' ? fixture(1, 'b', 'c') : f)) as unknown as SeasonState['fixtures'], 3)).toBeNull();
  });

  it('조용한 승부가 이어진 팀은 라이벌이 아니다', () => {
    const d = after(fresh(), [play(2, [[30, 'us', 'a']]), play(21, [[40, 'us', 'a'], [50, 'them', 'b']])]);
    expect(rivalryStageOf(d.rivalries!.clubs[opp])).toBe(0);
  });

  it('가로채기를 당한 팀과 핵심 선수를 데려간 팀이 기억에 남는다', () => {
    const d = after(fresh(), [play(2, [[30, 'us', 'a']])]);
    const clubName = season.clubs.find((c) => c.id === opp)!.name;
    const cue = { id: 'hj1', kind: 'hijack_stolen', playerName: '이서준', clubName } as unknown as NonNullable<SeasonState['recentMarketNewsCues']>[number];
    const list = [play(2, [[30, 'us', 'a']])];
    const stolen = after(d, list, { recentMarketNewsCues: [cue] }, { ...season, recentMarketNewsCues: [] });
    expect(stolen.rivalries!.clubs[opp].moments!.some((m) => m.k === 'hijack' && m.n === '이서준')).toBe(true);
    // the same cue in the next action is not a second one
    const again = after(stolen, list, { recentMarketNewsCues: [cue] }, { ...season, recentMarketNewsCues: [cue] });
    expect(again.rivalries!.clubs[opp].heat).toBe(stolen.rivalries!.clubs[opp].heat);
    const sold = after(d, list, {
      transferLog: [{ id: 't1', seasonNumber: 1, round: 19, direction: 'out', kind: 'sell', playerId: 'star', playerName: '정우진', position: 'FW', ovr: 88, clubName, feeM: 70 }] as unknown as SeasonState['transferLog'],
    });
    expect(sold.rivalries!.clubs[opp].moments!.some((m) => m.k === 'betrayal' && m.n === '정우진')).toBe(true);
    expect(sold.alumni!.star).toMatchObject({ s: 1, r: 19, via: 'sell', feeM: 70, to: clubName });
  });

  const career = (playerId: string, over: Partial<DynastyPlayerCareerRecord> = {}): DynastyPlayerCareerRecord =>
    ({
      playerId, name: '정우진', position: 'FW', apps: 30, goals: 14, assists: 5, isHomegrownYouth: false,
      bySeason: { 1: { apps: 30, goals: 14, assists: 5 } }, ...over,
    }) as unknown as DynastyPlayerCareerRecord;
  const alumnus = (over: Partial<AlumniRecord> = {}): AlumniRecord => ({ s: 1, r: 19, via: 'sell', ovr: 85, feeM: 60, ...over });
  const withEx = (rec: AlumniRecord, ledger: DynastyPlayerCareerRecord): DynastyCareerState => ({
    ...fresh(), alumni: { star: rec }, dynastyPlayerLedger: { star: ledger }, seasonSnapshots: [],
  });

  it('옛 제자의 골은 우리 팀에서 뛴 기록이 있을 때만 이야기가 된다', () => {
    const match = play(25, [[70, 'them', '정우진']], { oppRows: [{ playerId: 'star', playerName: '정우진', goals: 1, rating: 8.1 }, { playerId: 'stranger', playerName: '남', goals: 0 }] });
    const query = { match, seasonNumber: 1, squadIds: none };
    const found = exPlayersInMatch({ ...query, dynasty: withEx(alumnus(), career('star')) });
    expect(found.map((e) => e.playerId)).toEqual(['star']);
    expect(found[0]).toMatchObject({ apps: 30, goals: 14, via: 'sell', feeM: 60, leftWhen: '이번 시즌 도중', match: { goals: 1 } });
    // five matches are the least; a man of ours again, or one who never played for us, is nobody's old pupil
    expect(exPlayersInMatch({ ...query, dynasty: withEx(alumnus(), career('star', { apps: 4 })) })).toEqual([]);
    expect(exPlayersInMatch({ ...query, dynasty: { ...withEx(alumnus(), career('star')), alumni: {} } })).toEqual([]);
    expect(exPlayersInMatch({ ...query, squadIds: new Set(['star']), dynasty: withEx(alumnus(), career('star')) })).toEqual([]);
  });

  it('세리머니를 참는지 도발하는지는 헤어진 사연과 통화로 갈린다', () => {
    const say = (rec: AlumniRecord, led: DynastyPlayerCareerRecord, mood?: 'warm' | 'edgy') =>
      describeExPlayer({ playerId: 'star', dynasty: withEx(rec, led), seasonNumber: 1, mood })!.attitude;
    expect(say(alumnus(), career('star'))).toBe('respect');
    expect(say(alumnus({ via: 'release' }), career('star'))).toBe('provoke');
    expect(say(alumnus({ via: 'release' }), career('star', { isHomegrownYouth: true }))).toBe('respect');
    expect(say(alumnus(), career('star'), 'edgy')).toBe('provoke');
    expect(say(alumnus({ via: 'release' }), career('star'), 'warm')).toBe('respect');
  });

  it('기사에 넘기는 사실은 경기 기록 그대로다', () => {
    const match = play(25, [[12, 'us', '김도윤'], [70, 'them', '정우진'], [89, 'us', '박지후']], {
      oppRows: [{ playerId: 'star', playerName: '정우진', goals: 1 }],
    });
    const d = after(withEx(alumnus(), career('star')), [match]);
    const story = buildStoryContext({
      match, clubName: 'FC 테스트', managerName: '한지민', leagueId: 'epl', seasonNumber: 1, totalRounds: 38, standings: season.standings,
      fixtures: season.fixtures, clubs: season.clubs, squad: [], dynasty: d,
    })!;
    expect(story).toMatchObject({ us: 2, them: 1, score: '2 - 1', result: 'W', late: { name: '박지후', minute: 89 }, venue: 'home', manager: '한지민 감독' });
    expect(story.exPlayers[0]).toMatchObject({ name: '정우진', match: { goals: 1 }, vsGoals: 1 });
    expect(story.rivalry).toMatchObject({ p: 1, w: 1, l: 0 });
    expect(story.hat).toBeUndefined();
    expect(story.goals.map((g) => g.minute)).toEqual([12, 89]);
  });

  it('깨진 세이브 값은 버리고, 다른 팀 기록은 섞이지 않는다', () => {
    expect(sanitizeRivalryState(null)).toBeUndefined();
    expect(sanitizeRivalryState({ clubs: {} })).toBeUndefined();
    const ok = after(fresh(), [play(1, [[20, 'us', 'a']]), play(2, [[20, 'them', 'a']], { vs: other })]).rivalries!;
    expect(sanitizeRivalryState(JSON.parse(JSON.stringify(ok)))).toEqual(JSON.parse(JSON.stringify(ok)));
    expect(Object.keys(sanitizeRivalryState({ ...ok, clubs: { ...ok.clubs, bad: { p: 'x' }, worse: null } })!.clubs).sort()).toEqual([opp, other].sort());
    expect(sanitizeAlumni([1])).toBeUndefined();
    expect(sanitizeAlumni({ a: null, b: { s: 1, r: 0, via: 'sell', ovr: 80 } })).toEqual({ b: { s: 1, r: 0, via: 'sell', ovr: 80 } });
    expect(sanitizeNewsDeck({ wa: '0a01', cf: 3, qt: '<b>' })).toEqual({ wa: '0a01' });
    expect(ok.clubs[opp].w).toBe(1);
    expect(ok.clubs[other].l).toBe(1);
  });

  it('챔피언스리그 결승은 4강 2차전과 라운드 번호가 같아도 결승으로 기억한다', () => {
    const final = play(16, [[88, 'us', '결승골']], { competition: 'ucl', fixtureId: 'ucl-final-x-final', neutralVenue: true });
    const semi = play(16, [[20, 'us', '선제골']], { competition: 'ucl', fixtureId: 'ucl-sf-x-leg2', vs: other });
    const dynasty = after({ ...base.dynasty! }, [semi, final]);
    const met = (clubId: string) => describeRivalry({ dynasty, clubId, seasonNumber: 2 })!.prev!.stage;
    expect(met(opp)).toBe('UCL 결승');
    expect(met(other)).toBe('UCL 4강 2차전');
  });

  it('시즌 도중에 업데이트한 커리어는 어느 시즌부터 센 전적인지 남긴다', () => {
    const match = play(3, [[10, 'us', '가']]);
    const { rivalries: _old, alumni: _gone, ...run } = base.dynasty!;
    const late = after({ ...run } as DynastyCareerState, [match], { seasonNumber: 2 });
    expect(late.rivalries!.since).toBe(2);
    expect(describeRivalry({ dynasty: late, clubId: opp, seasonNumber: 2 })!.since).toBe(2);
    expect(sanitizeRivalryState(JSON.parse(JSON.stringify(late.rivalries)))!.since).toBe(2);
    const fresh = after({ ...run } as DynastyCareerState, [match]);
    expect(fresh.rivalries!.since).toBeUndefined();
    const next = after(fresh, [match], { seasonNumber: 2 });
    expect(next.rivalries!.since).toBeUndefined();
  });

  it('결승골은 마지막으로 균형을 깬 골이다', () => {
    const decider = (goals: readonly Goal[]) => readMeeting(play(9, goals))!.decider?.minute;
    expect(decider([[2, 'them', 'a'], [87, 'them', 'b'], [88, 'us', 'c']])).toBe(2);
    expect(decider([[10, 'us', 'a'], [88, 'us', 'b'], [90, 'them', 'c']])).toBe(10);
    expect(decider([[10, 'us', 'a'], [50, 'them', 'b'], [88, 'us', 'c']])).toBe(88);
    expect(decider([[10, 'us', 'a'], [50, 'them', 'b']])).toBeUndefined();
    const kinds = after(fresh(), [play(9, [[2, 'them', 'a'], [87, 'them', 'b'], [88, 'us', 'c']])]).rivalries!.clubs[opp].moments ?? [];
    expect(kinds.map((m) => m.k)).not.toContain('late_loss');
  });

  it('승부차기로 갈린 토너먼트는 비긴 경기로만 기억하지 않고, 1차전을 옛이야기로 꺼내지 않는다', () => {
    const cup = play(4, [[20, 'us', 'a'], [60, 'them', 'b']], {
      competition: 'cup', fixtureId: 'cup-final-0',
      extraTime: { winnerTeamId: opp, penalties: { homePenGoals: 4, awayPenGoals: 5 } } as unknown as MatchResult['extraTime'],
    });
    const lost = describeRivalry({ dynasty: after(fresh(), [cup]), clubId: opp, seasonNumber: 1, cupName: 'FA컵' })!.prev!;
    expect(lost).toMatchObject({ result: 'D', comp: 'cup', settled: 'lost', pens: '4 - 5' });
    const heat = play(3, [[10, 'them', 'a'], [20, 'them', 'b'], [88, 'us', 'c'], [89, 'us', 'd'], [90, 'us', 'e']]);
    const leg1 = play(9, [[30, 'them', 'a']], { competition: 'ucl', fixtureId: 'ucl-playoff-x-leg1' });
    const leg2 = play(10, [[30, 'us', 'a']], { competition: 'ucl', fixtureId: 'ucl-playoff-x-leg2' });
    const tie = after(fresh(), [heat, leg1, leg2]);
    const about = { c: 'ucl', r: 10 } as const;
    expect(describeRivalry({ dynasty: tie, clubId: opp, seasonNumber: 1, about })!.prev).toBeUndefined();
    expect(describeRivalry({ dynasty: tie, clubId: opp, seasonNumber: 1 })!.prev).toMatchObject({ stage: 'UCL 플레이오프 2차전' });
  });

  it('옛 세이브: 언제 떠났는지, 몇 번 만났는지 아는 만큼만 말한다', () => {
    const former = (departureType: string, departedSeason = 1) =>
      ({ star: { playerId: 'star', playerName: '정우진', departedSeason, departureType, ovrAtDeparture: 85 } }) as unknown as DynastyCareerState['formerUserPlayers'];
    const old = (type: string, more: Partial<SeasonState> = {}, matches: MatchResult[] = [play(25, [[9, 'us', 'a']], { oppRows: [{ playerId: 'star' }] })]) => {
      const d = after({ ...fresh(), formerUserPlayers: former(type), dynastyPlayerLedger: { star: career('star') }, seasonSnapshots: [] }, matches, more);
      return { rec: d.alumni!.star, ex: describeExPlayer({ playerId: 'star', dynasty: d, seasonNumber: more.seasonNumber ?? 1 })! };
    };
    const market = { ...season.transferMarket, tradeHistory: [{ round: 19, sentPlayers: [{ id: 'star' }] }] } as unknown as SeasonState['transferMarket'];
    const logged = old('trade', { transferMarket: market });
    expect(logged.rec).toMatchObject({ s: 1, r: 19 });
    expect(logged.ex.leftWhen).toBe('이번 시즌 도중');
    expect(logged.ex.vsUnknown).toBeUndefined();
    const vague = old('trade', { seasonNumber: 2 });
    expect(vague.rec).toMatchObject({ s: 1, seeded: true });
    expect(vague.ex).toMatchObject({ leftWhen: '지난 시즌', vsUnknown: true });
    expect(old('released', { seasonNumber: 2 }).ex).toMatchObject({ leftWhen: '지난여름' });
    // a match whose line-ups were not kept: he may have been on the other side
    const bare = old('trade', { transferMarket: market }, [play(28, [[9, 'us', 'a']], { oppRows: [] }), play(33, [[9, 'us', 'a']], { oppRows: [{ playerId: 'star' }] })]);
    expect(bare.rec).toMatchObject({ open: true, vs: { p: 1 } });
    expect(bare.ex.vsUnknown).toBe(true);
    expect(old('trade', { transferMarket: market }, [play(12, [[9, 'us', 'a']], { oppRows: [] })]).rec.open).toBeUndefined();
  });

  it('깨진 기억 하나가 커리어를 멈추지 않는다', () => {
    const ok = after(fresh(), [play(1, [[10, 'them', 'a'], [88, 'us', 'b'], [89, 'us', 'c']]), play(20, [[20, 'us', 'a']])]).rivalries!;
    const broken = (over: object) =>
      sanitizeRivalryState(JSON.parse(JSON.stringify({ ...ok, clubs: { [opp]: { ...ok.clubs[opp], ...over } } })))!.clubs[opp];
    const good = ok.clubs[opp].moments!;
    expect(broken({ moments: [null, 5, {}, { s: 1, k: 'nope' }, ...good] }).moments).toEqual(good);
    expect(broken({ moments: [null] }).moments).toBeUndefined();
    expect(broken({ last: 'x', prev: { s: 1 } })).not.toHaveProperty('last');
    expect(broken({ last: 'x', prev: { s: 1 } })).not.toHaveProperty('prev');
    expect(sanitizeAlumni({ a: { s: 1, r: 0, via: 'sell', ovr: 80, vs: 'x', feeM: 'y' } })).toEqual({ a: { s: 1, r: 0, via: 'sell', ovr: 80 } });
    const cue = { id: 'q', season: 1, round: 3, competition: 'league', channel: 'press', stance: 'bold', quote: '이깁니다.', who: '프리미어 데일리' };
    expect(sanitizePhoneNews([null, 5, {}, cue])).toEqual([cue]);
    expect(sanitizePhoneNews([null])).toBeUndefined();
    expect(sanitizePhoneNews('x')).toBeUndefined();
  });

  it('컵 밤이 끼면 다음 상대와 리그 연속 기록을 함부로 말하지 않는다', () => {
    const rounds = [1, 2, 3, 4, 5, 6, 7, 8];
    const played = rounds.map((r) => play(r, [[20, 'us', 'a']]));
    const fixtures = [
      ...played.map((m) => ({ id: `u${m.round}`, round: m.round, homeTeamId: USER_CLUB_ID, awayTeamId: opp, played: true, result: m })),
      { id: 'u9', round: 9, homeTeamId: other, awayTeamId: USER_CLUB_ID, played: false },
    ] as unknown as SeasonState['fixtures'];
    const cup = (after: number) =>
      ({ triggerRounds: [after, 16, 24, 32], rounds: { r16: [{ homeTeamId: USER_CLUB_ID, awayTeamId: other }], qf: [], sf: [], final: [] } }) as unknown as NonNullable<SeasonState['cup']>;
    const lostCup = play(1, [[20, 'them', 'a']], { competition: 'cup' });
    const wonCup = play(1, [[20, 'us', 'a']], { competition: 'cup' });
    const tell = (over: Partial<Parameters<typeof buildStoryContext>[0]>) =>
      buildStoryContext({
        match: played[7], clubName: 'FC 테스트', managerName: '신임 감독', leagueId: 'epl', seasonNumber: 1, totalRounds: 38,
        standings: season.standings, fixtures, clubs: season.clubs, squad: [], dynasty: fresh(), ...over,
      })!;
    expect(tell({})).toMatchObject({ winRun: 8, unbeatenRun: 8, nextUp: { venue: 'away' }, manager: '신임 감독' });
    expect(tell({ cup: cup(8) }).nextUp).toBeUndefined();
    expect(tell({ cup: cup(5), cupHistory: [lostCup] })).toMatchObject({ winRun: 0, unbeatenRun: 0 });
    expect(tell({ cup: cup(5), cupHistory: [wonCup] })).toMatchObject({ winRun: 8, unbeatenRun: 8 });
    expect(tell({ seasonNumber: 2 }).manager).toBe('FC 테스트 감독');
    // an emergency save has lost the first rounds: no run is counted from what is left
    expect(tell({ fixtures: fixtures.filter((f) => f.round > 3) })).toMatchObject({ winRun: 0, unbeatenRun: 0 });
  });

  describe('리그 표에서 읽는 사실', () => {
    /** our league results in order against `other`, tonight's match against `opp` last; `foe`: what the opponent did meanwhile */
    const night = (ours: string, foe = '', cup?: Partial<Parameters<typeof buildStoryContext>[0]>) => {
      const goals = { W: [[20, 'us', 'a']], D: [], L: [[20, 'them', 'a']] } as const;
      const played = [...ours].map((r, i) => play(i + 1, goals[r as 'W' | 'D' | 'L'], i === ours.length - 1 ? {} : { vs: other }));
      const theirs = [...foe].map((r, i) => ({
        id: `t${i}`, round: i + 1, homeTeamId: opp, awayTeamId: 'somebody', played: true,
        result: { homeTeamId: opp, awayTeamId: 'somebody', homeGoals: r === 'W' ? 1 : 0, awayGoals: r === 'L' ? 1 : 0 },
      }));
      const fixtures = [
        ...played.map((m) => ({ id: `u${m.round}`, round: m.round, homeTeamId: USER_CLUB_ID, awayTeamId: m.awayTeamId, played: true, result: m })),
        ...theirs,
      ] as unknown as SeasonState['fixtures'];
      return buildStoryContext({
        match: played[played.length - 1], clubName: 'FC 테스트', managerName: '한지민', leagueId: 'epl', seasonNumber: 1, totalRounds: 38,
        standings: season.standings, fixtures, clubs: season.clubs, squad: Array.from({ length: 11 }, (_, i) => ({ id: `p${i}`, ovr: 99, age: 25 })) as unknown as Player[],
        dynasty: fresh(), ...cup,
      })!;
    };

    it('긴 연패와 무승, 무패가 끝난 날을 안다', () => {
      expect(night('WLLLLLW').ended).toEqual({ losses: 5, winless: 5 });
      expect(night('WLLLLDW').ended).toEqual({ winless: 5 });
      expect(night('WDDWWL').ended).toEqual({ wins: 2, unbeaten: 5 });
      expect(night('LLLLD').ended).toEqual({ losses: 4 });
      expect(night('WLW').ended).toBeUndefined();
      expect(night('WWWW').ended).toBeUndefined();
      expect(CUE_TESTS.run_end(night('WLLLLLW'))).toBe(true);
      expect(CUE_TESTS.run_end(night('WLLLW'))).toBe(false);
      expect(CUE_TESTS.run_end(night('WDDWWDWWL'))).toBe(true);
      expect(CUE_TESTS.run_end(night('WDDWWDWL'))).toBe(false);
    });

    it('승점이 우리만큼 있던 팀에 지면 이변이라고 하지 않는다', () => {
      expect(night('WWWWWWWWL', 'LLLLLLLL').upset).toBe('against');
      expect(night('WWWWWWWWL', 'WWWWWWWW').upset).toBeUndefined();
      expect(night('LLLLLLLLL', 'WLLLLLLL').upset).toBeUndefined();
      // the table says nothing yet in the first weeks
      expect(night('LLL', 'WW').upset).toBe('against');
    });
  });
});
