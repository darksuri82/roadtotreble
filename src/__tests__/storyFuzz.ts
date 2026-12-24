import type { StoryContext, StoryExPlayer, StoryGoal, StoryMemory, StoryMeeting, StoryPreview, StoryQuote, StoryRivalry } from '../types/storyContext';

/**
 * v13.1.0 made-up but consistent matches for the text-bank tests: the goals are drawn first and every other value is
 * worked out from them, the way storyContextEngine does it. Deterministic for one seed.
 */
export type Rng = () => number;
export function makeRng(seed: number): Rng {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const OURS = ['손흥민', '부카요 사카', '로드리', '미키 판 더 펜', '이강인', '페드리', '마이클 올리세', '데클란 라이스', '주앙 네베스', '김민재'];
const THEIRS = ['엘링 홀란', '콜 파머', '알렉산데르 이삭', '브루노 페르난드스', '라민 야말', '훌리안 알바레스', '모하메드 살라', '도미니크 소보슬라이'];
const EXES = ['가브리엘 제주스', '황희찬', '커티스 존스', '니코 곤살레스', '마르크 카사도', '조던 픽포드'];
const CLUBS: ReadonlyArray<readonly [string, string]> = [
  ['아스널', '미켈 아르테타 감독'],
  ['리버풀', '아르네 슬롯 감독'],
  ['레알 마드리드', '레알 마드리드 감독'],
  ['바이에른 뮌헨', '뱅상 콤파니 감독'],
  ['VfB 슈투트가르트', '제바스티안 회네스 감독'],
  ['파리 생제르맹', '루이스 엔리케 감독'],
  ['PSV', 'PSV 감독'],
  ['셀틱', '셀틱 감독'],
];
const WORDS = ['우승 못 하면 제가 제일 먼저 짐을 쌉니다', '리버풀을 이기면 됩니다. 다른 방법은 없습니다', '트로피 들 사람까지 정해 놨습니다'];
const WHEN = ['이번 시즌', '지난 시즌', '두 시즌 전'] as const;
const POS = ['공격수', '미드필더', '수비수', '골키퍼'] as const;

export function fuzzTools(seed: number) {
  const rng = makeRng(seed);
  const int = (lo: number, hi: number): number => lo + Math.floor(rng() * (hi - lo + 1));
  const chance = (p: number): boolean => rng() < p;
  const one = <T,>(list: readonly T[]): T => list[int(0, list.length - 1)];
  return { rng, int, chance, one };
}
type Tools = ReturnType<typeof fuzzTools>;

function fuzzMeeting({ int, one }: Tools, season: 1 | 2 | 3): StoryMeeting {
  const us = int(0, 4);
  const them = int(0, 4);
  const [stage, comp] = one([
    ['3라운드', 'league'], ['12라운드', 'league'], ['29라운드', 'league'], ['FA컵 8강', 'cup'], ['UCL 16강 2차전', 'ucl'],
  ] as const);
  const won = us > them || (us === them && int(0, 1) === 0);
  return {
    when: WHEN[int(0, season - 1)],
    stage,
    comp,
    score: `${us} - ${them}`,
    result: us > them ? 'W' : us < them ? 'L' : 'D',
    ...(comp !== 'league' ? { settled: won ? ('won' as const) : ('lost' as const) } : {}),
    ...(comp !== 'league' && us === them ? { pens: won ? '5 - 4' : '3 - 4' } : {}),
  };
}

function leagueMeeting(t: Tools, round: number): StoryMeeting {
  const { when, score, result } = fuzzMeeting(t, 1);
  return { when, score, result, stage: `${round}라운드`, comp: 'league' };
}

/** The same day in a season without a defeat */
const unbeatenOne = (m: StoryMeeting): StoryMeeting => (m.result === 'L' ? { ...m, result: 'W', score: m.score!.split(' - ').reverse().join(' - ') } : m);

function fuzzMemory(t: Tools, season: 1 | 2 | 3, opp: string): StoryMemory {
  const { int, one } = t;
  const kind = one([
    'late_win', 'late_loss', 'comeback', 'collapse', 'heavy_win', 'heavy_loss', 'red', 'ko_win', 'ko_loss', 'final_win', 'final_loss', 'hijack', 'betrayal',
  ] as const);
  const when = WHEN[int(0, season - 1)];
  if (kind === 'hijack' || kind === 'betrayal') return { kind, when, player: one(EXES) };
  const win = kind === 'late_win' || kind === 'comeback' || kind === 'heavy_win' || kind === 'ko_win' || kind === 'final_win';
  const loss = kind === 'late_loss' || kind === 'collapse' || kind === 'heavy_loss' || kind === 'ko_loss' || kind === 'final_loss';
  const low = int(kind === 'comeback' || kind === 'collapse' ? 1 : 0, 2);
  const high = low + (kind.startsWith('heavy') ? int(3, 4) : int(1, 2));
  const score = win ? `${high} - ${low}` : loss ? `${low} - ${high}` : `${low} - ${low}`;
  const stage = kind.startsWith('final') ? 'FA컵 결승' : kind.startsWith('ko') ? one(['UCL 16강', 'FA컵 8강', 'UCL 4강']) : one(['7라운드', '22라운드', '34라운드']);
  void opp;
  return {
    kind,
    when,
    stage,
    score,
    ...(kind.startsWith('late') ? { minute: int(85, 90), player: one(OURS) } : {}),
    ...(kind === 'red' ? { minute: int(20, 90), player: one(THEIRS) } : {}),
  };
}

/** Points between the two before kick-off, fitting the places after the match (`places` > 0: we stand above them) */
function fuzzGapBefore(int: Tools['int'], places: number, result: 'W' | 'D' | 'L', close: boolean): number {
  const now = Math.sign(places) * int(0, Math.min(24, Math.abs(places) * 2));
  const before = now - (result === 'W' ? 3 : result === 'L' ? -3 : 0);
  return close ? Math.max(-5, Math.min(5, before)) : before;
}

/** What lay between that day and today; the match itself is not counted */
function fuzzSince(int: Tools['int'], w: number, d: number, l: number): Pick<StoryMemory, 'sinceW' | 'sinceL' | 'met'> {
  const [sinceW, sinceL] = [int(0, Math.max(0, w - 1)), int(0, Math.max(0, l - 1))];
  return { sinceW, sinceL, met: sinceW + sinceL + int(0, d) };
}

function fuzzRivalry(t: Tools, season: 1 | 2 | 3, opp: string, manager: string, last?: 'W' | 'D' | 'L'): StoryRivalry {
  const { int, chance } = t;
  const stage = int(0, 3) as 0 | 1 | 2 | 3;
  const p = Math.max(stage === 3 ? 4 : stage === 2 ? 2 : 1, int(1, season * 3));
  let w = 0;
  let d = 0;
  let l = 0;
  for (let i = 0; i < p; i += 1) {
    const r = i === p - 1 && last ? last : (['W', 'D', 'L'] as const)[int(0, 2)];
    if (r === 'W') w += 1;
    else if (r === 'D') d += 1;
    else l += 1;
  }
  const streak = last === 'W' ? int(1, w) : last === 'L' ? -int(1, l) : 0;
  const memory = stage > 0 && (p > 1 || !last) ? fuzzMemory(t, season, opp) : undefined;
  return {
    clubId: 'x',
    name: opp,
    manager,
    managerKnown: !manager.startsWith(opp),
    stage,
    label: ['', '신경전', '라이벌', '숙적'][stage],
    p,
    w,
    d,
    l,
    gf: w * 2 + d + l,
    ga: l * 2 + d,
    streak,
    duels: { title: chance(0.2) ? 1 : 0, top4: chance(0.2) ? 1 : 0, relegation: 0 },
    koWon: chance(0.2) ? 1 : 0,
    koLost: chance(0.2) ? 1 : 0,
    ...(p > 1 ? { prev: fuzzMeeting(t, season) } : {}),
    ...(memory ? { memory: { ...memory, ...(chance(0.9) ? fuzzSince(int, w, d, l) : {}), ...(memory.kind === 'final_loss' && season > 1 && chance(0.3) ? { cupHome: true as const } : {}) } } : {}),
  };
}

function fuzzEx(t: Tools, season: 1 | 2 | 3, name: string): StoryExPlayer {
  const { int, chance, one } = t;
  const via = one(['sell', 'sell', 'release', 'expire'] as const);
  const leftWhen = WHEN[int(0, season - 1)];
  const positionWord = one(POS);
  const isGk = positionWord === '골키퍼';
  const homegrown = chance(0.25);
  const wonWithUs = chance(0.3);
  const apps = int(5, 90);
  const mood = chance(0.3) ? one(['warm', 'edgy'] as const) : undefined;
  return {
    playerId: `ex-${name}`,
    name,
    positionWord,
    isGk,
    apps,
    goals: isGk ? 0 : int(0, 30),
    assists: isGk ? 0 : int(0, 12),
    seasons: int(1, season),
    via,
    ...(via === 'sell' ? { feeM: int(4, 90) } : {}),
    leftWhen,
    homegrown,
    wonWithUs,
    vsApps: int(0, 4),
    vsGoals: 0,
    ...(mood ? { mood } : {}),
    attitude: mood ? (mood === 'warm' ? 'respect' : 'provoke') : homegrown || wonWithUs ? 'respect' : via !== 'sell' ? 'provoke' : apps >= 20 ? 'respect' : 'provoke',
  };
}

export function fuzzMatch(seed: number): StoryContext {
  const t = fuzzTools(seed);
  const { int, chance, one } = t;
  const season = int(1, 3) as 1 | 2 | 3;
  const comp = one(['league', 'league', 'league', 'league', 'ucl', 'ucl', 'cup'] as const);
  const [opp, manager] = one(CLUBS);
  const size = comp === 'ucl' ? 36 : one([18, 20]);
  const totalRounds = comp === 'ucl' ? 8 : (size - 1) * 2;
  const us = one([0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 4, 5]);
  const them = one([0, 0, 0, 1, 1, 1, 2, 2, 3, 4]);
  const result = us > them ? 'W' : us < them ? 'L' : 'D';
  const minutes = Array.from({ length: us + them }, () => (chance(0.2) ? int(85, 90) : int(2, 84))).sort((a, b) => a - b);
  const sides = [...Array<boolean>(us).fill(true), ...Array<boolean>(them).fill(false)].sort(() => t.rng() - 0.5);
  const scorers = [one(OURS), one(OURS), one(OURS)];
  const exPlayers = chance(0.3) ? [fuzzEx(t, season, one(EXES))] : [];
  const goals: StoryGoal[] = [];
  const oppGoals: StoryGoal[] = [];
  let lead = 0;
  let ledBy = 0;
  let trailedBy = 0;
  let halfLead = 0;
  /** the last goal that broke a level score */
  let breaker: StoryGoal | undefined;
  minutes.forEach((minute, i) => {
    const mine = sides[i];
    const own = chance(0.05);
    const goal: StoryGoal = {
      name: own ? one(mine ? THEIRS : OURS) : mine ? one(scorers) : exPlayers[0] && !exPlayers[0].isGk && chance(0.4) ? exPlayers[0].name : one(THEIRS),
      minute,
      ...(own ? { ownGoal: true as const } : chance(0.12) ? { penalty: true as const } : {}),
    };
    (mine ? goals : oppGoals).push(goal);
    if (lead === 0) breaker = goal;
    lead += mine ? 1 : -1;
    ledBy = Math.max(ledBy, lead);
    trailedBy = Math.max(trailedBy, -lead);
    if (minute <= 45) halfLead = lead;
  });
  const ko =
    comp === 'ucl' && chance(0.5)
      ? (() => {
          const stage = one(['playoff', 'r16', 'qf', 'sf', 'final'] as const);
          const name = { playoff: '플레이오프', r16: '16강', qf: '8강', sf: '4강', final: '결승' }[stage];
          const next = { playoff: '16강', r16: '8강', qf: '4강', sf: '결승', final: '' }[stage];
          const base = { round: `UCL ${name}`, stage, next };
          if (stage === 'final' || chance(0.6)) {
            const leg = stage === 'final' ? (0 as const) : (2 as const);
            const decided = stage === 'final' ? us - them : us - them + int(-1, 1);
            const extraTime = decided === 0 || chance(0.1);
            const won = decided > 0 || (decided === 0 && chance(0.5));
            const pens = decided === 0 ? (won ? '5 - 4' : '2 - 4') : undefined;
            const first = decided - (us - them);
            const aggThem = them + 1;
            return {
              ...base,
              leg,
              state: won ? ('adv' as const) : ('out' as const),
              extraTime,
              ...(leg === 2 ? { agg: `${us + 1 + first} - ${aggThem}` } : {}),
              ...(pens ? { pens } : {}),
            };
          }
          return { ...base, leg: 1 as const, extraTime: false, state: result === 'W' ? ('won1' as const) : result === 'L' ? ('lost1' as const) : ('draw1' as const) };
        })()
      : undefined;
  const isLeague = comp === 'league';
  // two nights that come once a season, from a third stream: the end of the league phase and a league without a defeat
  const corner = fuzzTools(seed + 11_000_027);
  const isLastNight = comp === 'ucl' && !ko && corner.chance(0.25);
  const drawnRound = isLeague ? int(1, totalRounds) : comp === 'ucl' ? int(1, 8) : int(1, 4);
  const isSpotless = isLeague && result !== 'L' && drawnRound >= 15 && corner.chance(0.12);
  const round = isLastNight ? 8 : isSpotless && corner.chance(0.3) ? totalRounds : drawnRound;
  const left = isLeague ? totalRounds - round : ko || comp === 'cup' ? 0 : 8 - round;
  const table: Partial<StoryContext> = {};
  if (!ko && comp !== 'cup') {
    const drawnRank = int(1, size);
    const rank = isLastNight && corner.chance(0.5) ? corner.one([8, 9, 24, 25]) : isSpotless ? corner.int(1, 8) : drawnRank;
    table.rank = rank;
    table.points = Math.max(result === 'W' ? 3 : result === 'D' ? 1 : 0, Math.round(round * (2.4 - (rank / size) * 1.8)));
    table.oppRank = rank === 1 ? int(2, size) : one([rank - 1, Math.min(size, rank + 1), int(1, size)]);
    if (table.oppRank === rank) table.oppRank = rank === size ? rank - 1 : rank + 1;
    // the last place that leads on, sometimes out of reach
    if (comp === 'ucl') table.playoffGap = rank <= 24 ? corner.int(0, 9) : -corner.int(0, left * 3 + 3);
    if (isLeague) {
      table.topGap = rank === 1 ? 0 : int(rank > 4 ? 2 : 0, rank * 3);
      if (rank === 1) table.leadBy = int(0, 12);
      table.top4Gap = rank <= 4 ? int(0, 12) : -int(0, Math.min(rank * 2, 20));
      table.dropGap = rank <= size - 3 ? int(0, 30) : -int(0, 9);
      if (round > 1) table.climbed = int(-3, 3);
      table.title =
        left === 0 ? (rank === 1 ? 'won' : 'gone') : rank === 1 ? ((table.leadBy ?? 0) > left * 3 ? 'won' : 'open') : (table.topGap ?? 0) > left * 3 ? 'gone' : 'open';
    }
  }
  const story: Partial<StoryContext> = {};
  const lastSide = sides[sides.length - 1];
  const lastGoal = lastSide ? goals[goals.length - 1] : oppGoals[oppGoals.length - 1];
  if (result === 'D' && us > 0 && lastGoal.minute >= 85) {
    if (lastSide) {
      if (!lastGoal.ownGoal) story.lateLevel = { name: lastGoal.name, minute: lastGoal.minute };
    } else story.lateLevelled = { minute: lastGoal.minute, ...(lastGoal.ownGoal ? {} : { name: lastGoal.name }) };
  }
  if (result !== 'D') {
    const decider = breaker!;
    if (decider.minute >= 85) {
      if (result === 'W' && !decider.ownGoal) story.late = { name: decider.name, minute: decider.minute };
      if (result === 'L') story.lateLoss = { minute: decider.minute, ...(decider.ownGoal ? {} : { name: decider.name }) };
    }
  }
  const byName = new Map<string, number[]>();
  goals.filter((g) => !g.ownGoal).forEach((g) => byName.set(g.name, [...(byName.get(g.name) ?? []), g.minute]));
  for (const [name, mins] of byName) {
    if (mins.length >= 3) story.hat = { name, goals: mins.length, minutes: mins };
    else if (mins.length === 2 && !story.brace) story.brace = { name, minutes: mins };
  }
  const firstScorer = [...byName.entries()][0];
  if (firstScorer && chance(0.15)) story.firstGoal = { name: firstScorer[0], minute: firstScorer[1][0], age: int(17, 33), homegrown: chance(0.4) };
  for (let i = 1; i < goals.length && !story.quick; i += 1) if (goals[i].minute - goals[i - 1].minute <= 3) story.quick = [goals[i - 1].minute, goals[i].minute];
  const oppOnTarget = them + int(0, 7);
  const ownPast = oppGoals.filter((g) => g.ownGoal).length;
  const saves = Math.max(0, oppOnTarget - (them - ownPast));
  if (saves >= 5) story.keeper = { name: one(['조르지뉴 마르티네스', '얀 좀머', '김승규']), saves, rating: int(66, 95) / 10 };
  if (chance(0.92)) {
    const [name, mins] = firstScorer ?? [one(OURS), []];
    story.hero = { name, rating: int(62, 98) / 10, goals: mins.length, assists: int(0, 2), isGk: false, positionWord: one(['공격수', '미드필더', '수비수']), age: int(17, 36), homegrown: chance(0.2), isMom: result === 'L' ? chance(0.1) : chance(0.75) };
    if (story.keeper && chance(0.4)) story.hero = { ...story.hero, name: story.keeper.name, goals: 0, assists: 0, isGk: true, positionWord: '골키퍼', rating: story.keeper.rating };
  }
  if (chance(0.06)) story.debut = { name: one(['박도윤', '이서준', '마테오 실바']), age: int(16, 20), rating: int(60, 82) / 10 };
  if (result === 'W' && chance(0.2)) story.upset = 'for';
  if (result === 'L' && chance(0.2)) story.upset = 'against';
  const redUs = chance(0.1) ? [{ name: one(OURS), minute: int(20, 90) }] : [];
  const redThem = chance(0.12) ? [{ name: one(THEIRS), minute: int(20, 90) }] : [];
  const ball = int(28, 72);
  const onTarget = us + int(0, 6);
  const run = int(2, 8);
  const runs = { winRun: 0, unbeatenRun: 0, lossRun: 0, winlessRun: 0 };
  if (isLeague && round >= run) {
    if (result === 'W') Object.assign(runs, { winRun: chance(0.6) ? int(2, run) : 0, unbeatenRun: run });
    if (result === 'D') Object.assign(runs, chance(0.5) ? { unbeatenRun: run } : { winlessRun: run });
    if (result === 'L') Object.assign(runs, { lossRun: chance(0.6) ? int(2, run) : 0, winlessRun: run });
    if (runs.winRun === run) runs.unbeatenRun = run;
    if (isSpotless) Object.assign(runs, result === 'W' ? { winRun: corner.int(1, round), unbeatenRun: round } : { winlessRun: corner.int(1, 4), unbeatenRun: round });
  }
  // from a stream of its own as well: tonight a long run of the league season ended
  const turn = fuzzTools(seed + 23_000_009);
  const ended: NonNullable<StoryContext['ended']> = {};
  if (isLeague && !isSpotless && round >= 8 && turn.chance(0.3)) {
    const long = turn.int(2, Math.min(16, round - 1));
    const short = turn.int(2, long);
    if (result === 'W') Object.assign(ended, { winless: long }, turn.chance(0.6) ? { losses: short } : {});
    if (result === 'L') Object.assign(ended, { unbeaten: long }, turn.chance(0.6) ? { wins: short } : {});
    if (result === 'D') Object.assign(ended, turn.chance(0.6) ? { losses: short } : { wins: short });
    Object.assign(runs, { winRun: 0, lossRun: 0, unbeatenRun: 0, winlessRun: 0 });
    if (ended.losses && result === 'D') runs.winlessRun = ended.losses + 1;
    if (ended.wins && result === 'D') runs.unbeatenRun = ended.wins + 1;
  }
  exPlayers.forEach((e) => {
    const scored = oppGoals.filter((g) => !g.ownGoal && g.name === e.name).length;
    e.vsApps += 1;
    e.vsGoals = scored + (e.isGk ? 0 : int(0, 1));
    e.match = { goals: scored, assists: !scored && them > 0 && !e.isGk && chance(0.25) ? 1 : 0, rating: int(58, 90) / 10, minutes: int(12, 90), isMom: false };
  });
  const rivalry = chance(0.75) ? fuzzRivalry(t, season, opp, manager, result) : undefined;
  const nextOpp = one(CLUBS.filter((c) => c[0] !== opp))[0];
  // rare but real corners, drawn from their own stream so the common cases above stay put
  const rare = fuzzTools(seed + 7_000_003);
  const lastOf = lastSide ? goals : oppGoals;
  const lateStory = story.late ?? story.lateLoss ?? story.lateLevel ?? story.lateLevelled;
  if (ko?.extraTime && lastGoal && rare.chance(0.7) && !(result === 'D' && ko.leg === 0)) {
    const minute = rare.int(93, 119);
    if (lateStory && lateStory.minute === lastGoal.minute) lateStory.minute = minute;
    if (story.brace?.name === lastGoal.name && lastSide) story.brace.minutes = [story.brace.minutes[0], minute];
    if (story.hat?.name === lastGoal.name && lastSide) story.hat.minutes = [...story.hat.minutes.slice(0, -1), minute];
    if (story.firstGoal?.minute === lastGoal.minute) story.firstGoal.minute = minute;
    delete story.quick;
    lastOf[lastOf.length - 1].minute = minute;
  }
  const drawnDuel = isLeague && drawnRound >= 10 && chance(0.15) ? one(['title', 'top4', 'relegation'] as const) : undefined;
  const duel = isSpotless && drawnDuel === 'relegation' ? undefined : drawnDuel;
  if (duel === 'title') {
    const isThird = rare.chance(0.4);
    const leads = !isThird && left > 0 && rare.chance(0.5);
    Object.assign(table, {
      rank: leads ? 1 : isThird ? 3 : 2,
      oppRank: leads ? 2 : isThird ? rare.one([1, 2, 4]) : 1,
      points: Math.round(round * 2.1),
      topGap: leads ? 0 : rare.int(0, 5),
      leadBy: leads ? rare.int(0, Math.min(6, left * 3)) : undefined,
      top4Gap: rare.int(6, 14),
      dropGap: rare.int(12, 30),
      climbed: rare.chance(0.6) ? 0 : leads ? 1 : -1,
      title: left > 0 ? 'open' : 'gone',
    });
    if (!leads) delete table.leadBy;
    if (left > 0 && (table.topGap ?? 0) > left * 3) table.title = 'gone';
  }
  // the other two races: both clubs stand around the line they fight for
  if (duel === 'top4') {
    const rank = rare.int(3, 7);
    const top4Gap = rank <= 4 ? rare.int(0, 6) : -rare.int(0, 7);
    Object.assign(table, {
      rank,
      oppRank: rank === 7 || (rank > 3 && rare.chance(0.5)) ? rank - 1 : rank + 1,
      points: Math.round(round * 1.7),
      topGap: rare.int(rank, rank + 15),
      top4Gap,
      dropGap: rare.int(8, 25),
    });
    delete table.leadBy;
    table.title = left === 0 || table.topGap! > left * 3 ? 'gone' : 'open';
  }
  if (duel === 'relegation') {
    const rank = rare.int(size - 6, size);
    Object.assign(table, {
      rank,
      oppRank: rank === size || (rank > size - 6 && rare.chance(0.5)) ? rank - 1 : rank + 1,
      points: Math.round(round * 0.9),
      topGap: rare.int(15, 45),
      top4Gap: -rare.int(10, 30),
      dropGap: rank <= size - 3 ? rare.int(0, 8) : -rare.int(0, 8),
    });
    delete table.leadBy;
    table.title = left === 0 || table.topGap! > left * 3 ? 'gone' : 'open';
  }
  return {
    club: 'FC 유나이티드 드림',
    // from the second season on a manager may still have no name
    manager: season >= 2 && rare.chance(0.3) ? 'FC 유나이티드 드림 감독' : '김도윤 감독',
    leagueId: 'epl',
    leagueName: size === 18 ? '분데스리가' : '프리미어리그',
    ...(chance(0.8) ? { tier: one(['small', 'mid', 'big'] as const) } : {}),
    season,
    comp,
    stage: ko ? `${ko.round}${ko.leg === 0 ? '' : ` ${ko.leg}차전`}` : comp === 'ucl' ? `UCL 리그 페이즈 ${round}차전` : comp === 'cup' ? `FA컵 ${['16강', '8강', '4강', '결승'][round - 1]}` : `${round}라운드`,
    round,
    left,
    opp,
    score: `${us} - ${them}`,
    us,
    them,
    result,
    venue: ko?.leg === 0 || (comp === 'cup' && round === 4) ? 'neutral' : one(['home', 'away'] as const),
    ...(!isLeague && (comp === 'cup' || rare.chance(0.2)) ? { sameLeague: true as const } : {}),
    size,
    ...table,
    ...(isLeague && table.rank !== undefined && table.oppRank !== undefined
      ? { gapBefore: fuzzGapBefore(rare.int, table.oppRank - table.rank, result, duel !== undefined) }
      : {}),
    ...(duel ? { duel } : {}),
    ...(ko ? { ko } : {}),
    ...runs,
    ...(Object.keys(ended).length > 0 ? { ended } : {}),
    goals,
    oppGoals,
    halfLead,
    ledBy,
    trailedBy,
    redUs,
    redThem,
    ball,
    shots: onTarget + int(1, 10),
    oppShots: oppOnTarget + int(1, 10),
    onTarget,
    oppOnTarget,
    ...story,
    ...(isLeague && round > size - 1 && chance(0.7) ? { before: isSpotless ? unbeatenOne(leagueMeeting(t, int(1, size - 1))) : leagueMeeting(t, int(1, size - 1)) } : {}),
    ...(isLeague && left > 0 ? { nextUp: { opp: nextOpp, venue: one(['home', 'away'] as const), rank: int(1, size) } } : {}),
    ...(rivalry ? { rivalry } : {}),
    exPlayers,
    ...(chance(0.12) ? { pledge: one(['calm', 'bold', 'silent'] as const) } : turn.chance(0.06) ? { pressWord: turn.one(WORDS) } : {}),
  };
}

export function fuzzPreview(seed: number): StoryPreview {
  const t = fuzzTools(seed);
  const { int, chance, one } = t;
  const season = int(1, 3) as 1 | 2 | 3;
  const [opp, manager] = one(CLUBS);
  const size = one([18, 20]);
  const total = (size - 1) * 2;
  const round = int(2, total);
  const rank = int(1, size);
  const oppRank = rank === size ? rank - 1 : chance(0.5) ? rank + 1 : rank === 1 ? 2 : int(1, rank - 1);
  const points = Math.round((round - 1) * (2.4 - (rank / size) * 1.8));
  const duel = round >= 10 && chance(0.3) ? one(['title', 'top4', 'relegation'] as const) : undefined;
  return {
    club: 'FC 유나이티드 드림',
    manager: '김도윤 감독',
    leagueName: size === 18 ? '분데스리가' : '프리미어리그',
    ...(chance(0.8) ? { tier: one(['small', 'mid', 'big'] as const) } : {}),
    season,
    round,
    left: total - round,
    opp,
    venue: one(['home', 'away'] as const),
    rank,
    points,
    oppRank,
    oppPoints: Math.max(0, points + (rank < oppRank ? -int(0, 4) : int(0, 4))),
    size,
    ...(duel ? { duel } : {}),
    winRun: chance(0.3) ? int(2, 6) : 0,
    lossRun: 0,
    ...(round > size && chance(0.8) ? { before: leagueMeeting(t, int(1, size - 1)) } : {}),
    ...(chance(0.85) ? { rivalry: fuzzRivalry(t, season, opp, manager, one(['W', 'D', 'L'] as const)) } : {}),
    exPlayers: chance(0.4) ? [fuzzEx(t, season, one(EXES))].map((e) => ({ ...e, vsGoals: e.isGk ? 0 : int(0, e.vsApps) })) : [],
  };
}

export function fuzzQuote(seed: number): StoryQuote {
  const t = fuzzTools(seed);
  const { int, chance, one } = t;
  const channel = one(['rival_manager', 'former_player', 'press'] as const);
  const [opp, manager] = one(CLUBS);
  const topic = one(['win_run', 'slump', 'window', 'rival_eve', 'small_club', 'youth', 'title', 'knockout'] as const);
  const rare = fuzzTools(seed + 7_000_003);
  return {
    club: 'FC 유나이티드 드림',
    manager: '김도윤 감독',
    season: int(1, 3) as 1 | 2 | 3,
    channel,
    stance: channel === 'former_player' ? one(['warm', 'edgy'] as const) : one(['calm', 'bold', 'silent'] as const),
    ...(channel === 'press' && rare.chance(0.3) ? { light: true as const } : {}),
    quote: one(['우리 할 일만 하면 됩니다', '결과로 답하겠습니다', '이번에는 다를 겁니다']),
    who: channel === 'rival_manager' ? manager : channel === 'former_player' ? one(EXES) : '스포츠 데일리',
    ...(channel !== 'press' || topic === 'rival_eve' || topic === 'knockout' ? { opp } : {}),
    ...(channel === 'press' ? { topic } : {}),
    ...(chance(0.8) ? { rank: int(1, 20) } : {}),
  };
}
