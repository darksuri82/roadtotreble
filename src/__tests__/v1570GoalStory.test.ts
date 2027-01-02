import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import { extractPitchSideTrace, mergeLivePitchTrace, readTacticMark } from '../engine/liveTacticTrace';
import {
  LATE_LEAD_ET_MINUTE,
  LATE_LEAD_MINUTE,
  LIVE_GOAL_ORIGIN_LABELS,
  liveGoalLine,
  liveGoalScoreTail,
  type LiveGoalLineInput,
  type LiveGoalOrigin,
  resolveLiveGoalWord,
} from '../engine/matchLineBank';
import { noteAttackRoute, stepBallWon } from '../engine/pitchBallWon';
import { liveGoalTag, liveGoalWord, readTrailed, resolveLiveGoalOrigin, type LiveGoalCredit } from '../engine/pitchLiveResolve';
import { createPitchSimState, FIXED_DT, stepPitchSim } from '../engine/pitchSimEngine';
import type { PitchSimState } from '../engine/pitchSimTypes';
import { dropCutOffResult, dropWatchedHalf, keepCutOffResult, keepWatchedHalf, readCutOffResult, readWatchedHalf, type WatchedHalf } from '../store/watchedHalf';
import { applyLiveHalfToHalftime } from '../engine/liveResolveMerge';
import type { LiveHalftimeState, TacticId } from '../types/league';
import { CLICHE, wrongParticle } from './newsBankLint';

const pool = ALL_PLAYERS.filter((p) => !p.isLegend).slice(0, 400);
const gk = pool.filter((p) => p.position === 'GK');
const men = pool.filter((p) => p.position !== 'GK');
function newSim(seed: string, tactic: TacticId = 'balanced', over: Partial<Parameters<typeof createPitchSimState>[0]> = {}): PitchSimState {
  const side = (starters: typeof men) => ({
    formation: '4-3-3' as const, tactic, starters, chemistry: calculateChemistry('4-3-3', starters, tactic, null), managerTraitId: null, managerOvr: 84, enteredAtMinute: {},
  });
  return createPitchSimState({
    seed, homeTeamId: 'H', awayTeamId: 'A', home: side([gk[0], ...men.slice(0, 10)]), away: side([gk[1], ...men.slice(10, 20)]), startMinute: 0, endMinute: 45, half: 1,
    targetHomePossession: 50, homeShotsTarget: 7, awayShotsTarget: 6, homeXgTarget: 0.75, awayXgTarget: 0.65, liveResolve: true, events: [], preHandledKeys: [],
    homeGoalsSoFar: 0, awayGoalsSoFar: 0, ...over,
  });
}

describe('v15.7.0 what a goal did to the score', () => {
  it('names each goal by the score before it', () => {
    const word = (mine: number, theirs: number, trailed = false) => resolveLiveGoalWord({ mine, theirs, trailed });
    expect(word(0, 0)).toBe('선제골');
    expect(word(0, 1)).toBe('동점골');
    expect(word(0, 2)).toBe('추격골');
    expect(word(1, 0)).toBe('추가골');
    expect(word(1, 1, true)).toBe('역전골');
    expect(word(1, 1, false)).toBe('앞서는 골'); // he led, was caught, and leads again
  });

  it('knows over the half-time break who came from behind', () => {
    expect(readTrailed([])).toEqual({ home: false, away: false });
    expect(readTrailed([false, true])).toEqual({ home: true, away: false }); // 0-1, 1-1
    expect(readTrailed([false, true, true, false])).toEqual({ home: false, away: true }); // 2-1, 2-2
    const second = newSim('v1570-trail', 'balanced', { homeGoalsSoFar: 1, awayGoalsSoFar: 1, trailedSoFar: { home: true, away: false } });
    expect(liveGoalWord(second, true)).toBe('역전골');
    expect(liveGoalWord(second, false)).toBe('앞서는 골');
  });

  it('reads the score out only after the goals that turn a match', () => {
    const tail = (word: ReturnType<typeof resolveLiveGoalWord>, mine: number, theirs: number, minute: number) => liveGoalScoreTail({ key: 'k', word, mine, theirs, minute });
    expect(tail('동점골', 1, 1, 30)).toContain('1-1');
    expect(tail('역전골', 2, 1, 30)).toContain('2-1');
    expect(tail('선제골', 1, 0, 30)).toBe('');
    expect(tail('선제골', 1, 0, LATE_LEAD_MINUTE)).toContain('1-0');
    expect(tail('추가골', 3, 0, 89)).toBe('');
    expect(tail('선제골', 1, 0, 93)).toBe(''); // extra time has only begun
    expect(tail('선제골', 1, 0, LATE_LEAD_ET_MINUTE)).toContain('1-0');
  });
});

describe('v15.7.0 how a goal came about', () => {
  const scorer = 9;
  const credit = (over: Partial<LiveGoalCredit> = {}) => ({ isHome: true, scorerIdx: scorer, assistIdx: -1, ownGoalIdx: -1, deflected: false, ...over }) as LiveGoalCredit;
  const at = (over: Record<string, unknown>) =>
    ({ simTime: 100, liveTouches: [{ isHome: true, idx: scorer, t: 99.5, kind: 'shot' }], move: null, ballWon: null, restartReleasedAt: null, ...over }) as unknown as PitchSimState;
  const won = (from: string | null, depth: number, t: number) => ({ isHome: true, from, depth, t });
  const move = (passes: object[]) => ({ isHome: true, passes });
  const pass = (x: number, y: number, tx: number, ty: number, flight: string) => ({ idx: 7, firstTime: false, x, y, to: { x: tx, y: ty }, flight });

  it('tells rebounds, set pieces, the press and the counter apart', () => {
    const origin = (over: Record<string, unknown>, c = credit()) => resolveLiveGoalOrigin(at(over), c);
    expect(origin({ liveTouches: [{ isHome: true, idx: 8, t: 98, kind: 'shot' }, { isHome: true, idx: scorer, t: 99.5, kind: 'shot' }] })).toBe('rebound');
    expect(origin({ ballWon: won('corner_kick', 1, 95) })).toBe('corner');
    const taken = (takerIdx: number) => ({ restart: { takerIdx }, simTime: 98 });
    expect(origin({ ballWon: won('free_kick', 0.75, 98), restartReleasedAt: taken(scorer) })).toBe('direct_free_kick');
    // another man took it and it came off a defender: no pass on the ledger, but not his free kick either
    expect(origin({ ballWon: won('free_kick', 0.75, 98), restartReleasedAt: taken(5) })).toBe('free_kick');
    // his own kick, blocked and put in by him after all; and his kick in off the wall
    const touch = (isHome: boolean, idx: number, t: number, kind: string) => ({ isHome, idx, t, kind });
    const blocked = [touch(true, scorer, 98, 'pass'), touch(false, 4, 98.6, 'other'), touch(true, scorer, 99.5, 'shot')];
    expect(origin({ liveTouches: blocked, ballWon: won('free_kick', 0.75, 98), restartReleasedAt: taken(scorer) })).toBe('free_kick');
    expect(origin({ ballWon: won('free_kick', 0.75, 98), restartReleasedAt: taken(scorer) }, credit({ deflected: true }))).toBe('free_kick');
    expect(origin({ ballWon: won('free_kick', 0.2, 98) })).toBeNull(); // from his own half
    expect(origin({ ballWon: won(null, 0.7, 95) })).toBe('press');
    expect(origin({ ballWon: won(null, 0.3, 93) })).toBe('counter');
    expect(origin({ ballWon: won(null, 0.3, 80) })).toBeNull(); // long in the making
    expect(origin({ ballWon: { ...won(null, 0.7, 95), isHome: false } })).toBeNull();
    expect(origin({})).toBeNull();
  });

  it('a free kick put straight in is called one, however it was struck', () => {
    const s = newSim('v1570-fk');
    Object.assign(s, at({ ballWon: won('free_kick', 0.75, 98), restartReleasedAt: { restart: { takerIdx: scorer }, simTime: 98 } }));
    for (const kind of ['chip', 'plain', 'one_on_one'] as const) {
      s.lastLiveFinish = { kind, isHome: true, actorIdx: scorer, at: 99, distM: 24 } as NonNullable<PitchSimState['lastLiveFinish']>;
      expect(liveGoalTag(s, credit())).toBe('직접 프리킥');
      expect(liveGoalLine({ key: kind, scorer: '사카', finish: kind, distM: 24, origin: 'direct_free_kick' })).toContain('프리킥');
    }
  });

  it('the kick-off after a goal is not a ball won in play', () => {
    const s = newSim('v1570-kickoff');
    for (let i = 0; i < 6000 && !s.ballWon?.isHome; i += 1) stepPitchSim(s, FIXED_DT);
    s.ballWon = { isHome: false, t: s.simTime, depth: 0.3, from: null };
    s.kickoffPending = { ...(newSim('v1570-kickoff').kickoffPending!), teamIsHome: true };
    stepPitchSim(s, FIXED_DT);
    expect(s.ballWon).toMatchObject({ isHome: true, from: 'kick_off' });
  });

  it('reads the last ball: pulled back, in from the wing, or in behind', () => {
    const origin = (p: object) => resolveLiveGoalOrigin(at({ move: move([p]) }), credit({ assistIdx: 7 }));
    expect(origin(pass(0.95, 0.2, 0.9, 0.5, 'ground'))).toBe('cutback');
    expect(origin(pass(0.8, 0.08, 0.92, 0.5, 'cross'))).toBe('cross');
    expect(origin(pass(0.8, 0.08, 0.92, 0.5, 'ground'))).toBe('low_cross');
    expect(origin(pass(0.6, 0.5, 0.85, 0.5, 'through_ball'))).toBe('through');
    expect(origin(pass(0.6, 0.5, 0.75, 0.5, 'ground'))).toBeNull();
  });

  it('every way in has its name and its own wordings', () => {
    const origins = Object.keys(LIVE_GOAL_ORIGIN_LABELS) as LiveGoalOrigin[];
    for (const origin of origins) {
      const lines = new Set<string>();
      for (const assist of ['비르츠', undefined]) {
        for (let i = 0; i < 80; i += 1) {
          const input: LiveGoalLineInput = { key: `m${i * 7}:${i}`, scorer: i % 2 ? '손흥민' : '사카', assist, finish: 'plain', origin };
          lines.add(liveGoalLine(input));
        }
      }
      expect(lines.size, origin).toBeGreaterThanOrEqual(4);
      for (const line of lines) {
        expect(line).toContain('골');
        expect(line).not.toMatch(/undefined|NaN|[—–]/);
        expect(line).not.toMatch(CLICHE);
        expect(wrongParticle(line), line).toBeFalsy();
      }
    }
  });
});

describe('v15.7.0 the goals of one half are not told alike', () => {
  const tell = (key: string, scorer: string, assist: string | undefined, told: { line: string; names: (string | undefined)[] }[], over: Partial<LiveGoalLineInput> = {}) =>
    liveGoalLine({ key, scorer, assist, finish: 'plain', origin: 'cross', told, ...over });

  it('skips a wording already used, whoever was in it, until the pool is spent', () => {
    for (let m = 0; m < 20; m += 1) {
      const told: { line: string; names: (string | undefined)[] }[] = [];
      const shapes = new Set<string>();
      for (let g = 0; g < 5; g += 1) {
        const [scorer, assist] = g % 2 ? ['손흥민', '사카'] : ['사카', '비르츠'];
        const line = tell(`m${m}|${g}`, scorer, assist, told);
        told.push({ line: `${line} ${g + 1}-0 동점입니다.`, names: [scorer, assist] });
        shapes.add(line.split(scorer).join('~').split(assist).join('~').replace(/~[이가] /g, '~ '));
      }
      expect(shapes.size).toBe(5);
    }
  });

  it('another number in it does not make it another wording', () => {
    for (let m = 0; m < 20; m += 1) {
      const first = tell(`n${m}`, '사카', undefined, [], { origin: undefined, passes: 6, firstTime: 3 });
      const second = tell(`n${m}`, '손흥민', undefined, [{ line: first, names: ['사카', undefined] }], { origin: undefined, passes: 7, firstTime: 4 });
      expect(second.replace('손흥민', '~').replace(/\d+/g, '#')).not.toBe(first.replace('사카', '~').replace(/\d+/g, '#'));
    }
  });

  it('a header from a corner or a free kick says so', () => {
    for (const origin of ['corner', 'free_kick'] as const) {
      for (let i = 0; i < 12; i += 1) expect(tell(`h${i}`, '사카', '비르츠', [], { finish: 'header', origin })).toContain(LIVE_GOAL_ORIGIN_LABELS[origin]);
    }
  });
});

describe('v15.7.0 what my tactic did', () => {
  it('counts a ball as won once it has been kept, and not the one a restart gave', () => {
    const s = newSim('v1570-won');
    const step = (isHome: boolean, x: number, t: number) => {
      s.ball.ownerIdx = 6;
      s.ball.ownerTeamIsHome = isHome;
      s.ball.x = x;
      s.simTime = t;
      stepBallWon(s);
    };
    s.kickoffPending = null;
    s.restart = null;
    step(false, 0.5, 1); // the first spell of the half began at the kick-off
    step(false, 0.6, 2);
    expect(s.stats.sideMarks).toBeUndefined();
    step(true, 0.7, 3);
    step(true, 0.7, 3.2);
    expect(s.stats.sideMarks?.home.oppHalfWins ?? 0).toBe(0);
    step(true, 0.72, 3.8);
    step(true, 0.75, 5);
    expect(s.stats.sideMarks?.home.oppHalfWins).toBe(1);
    step(false, 0.7, 6); // won back in his own half: no mark
    step(false, 0.7, 7);
    expect(s.stats.sideMarks?.away.oppHalfWins).toBe(0);
  });

  it('puts my count next to theirs over both halves, and says nothing for a balanced side', () => {
    const s = newSim('v1570-marks');
    noteAttackRoute(s, true, 'through_ball');
    noteAttackRoute(s, true, 'early_cross');
    noteAttackRoute(s, true, 'cutback');
    noteAttackRoute(s, false, 'through_ball');
    const half = { ...extractPitchSideTrace(s, true) };
    const whole = mergeLivePitchTrace(half, half)!;
    expect(readTacticMark(whole, 'counter')).toEqual({ label: '뒷공간 공격', mine: 2, theirs: 2 });
    expect(readTacticMark(whole, 'wingplay')).toEqual({ label: '측면 공격', mine: 4, theirs: 0 });
    expect(readTacticMark(whole, 'balanced')).toBeNull();
    expect(readTacticMark(whole, 'gegenpressing')).toBeNull(); // nobody won one
    expect(readTacticMark(null, 'counter')).toBeNull();
  });

  it('a tactic switched at the break is counted from there, and says so', () => {
    const s = newSim('v1570-switch');
    noteAttackRoute(s, true, 'through_ball');
    noteAttackRoute(s, true, 'early_cross');
    const trace = extractPitchSideTrace(s, true);
    const metrics = { homeShots: 3, awayShots: 2, homeShotsOnTarget: 1, awayShotsOnTarget: 1, homeXg: 0.3, awayXg: 0.2, homePossession: 50 };
    const result = (homeTactic: TacticId) => ({ homeTeamId: 'H', awayTeamId: 'A', homeGoals: 0, awayGoals: 0, homeTactic, awayTactic: 'balanced', events: [], playerRatings: [], ...metrics });
    const play = (second: TacticId, firstTrace: typeof trace | null = trace) => {
      const first = { isUserHome: true, phase: 'first_half', homeTeamId: 'H', awayTeamId: 'A', homeTactic: 'counter', awayTactic: 'balanced', firstHalfEvents: [], firstHalfResult: result('counter') } as unknown as LiveHalftimeState;
      const atBreak = applyLiveHalfToHalftime(first, { half: 1, upToMinute: 45, events: [], metrics, trace: firstTrace });
      const on = { ...atBreak, phase: 'second_half', fullMatchResult: result(second) } as unknown as LiveHalftimeState;
      return applyLiveHalfToHalftime(on, { half: 2, upToMinute: 90, events: [], metrics, trace });
    };
    expect(readTacticMark(play('counter').liveTrace, 'counter')).toEqual({ label: '뒷공간 공격', mine: 2, theirs: 0 });
    expect(readTacticMark(play('wingplay').liveTrace, 'wingplay')).toEqual({ label: '후반 측면 공격', mine: 1, theirs: 0 });
    expect(play('wingplay').liveTrace?.byPlayerId).toEqual(play('counter').liveTrace?.byPlayerId);
    expect(play('counter').livePlayedTo).toEqual({ half: 2, minute: 90 });
    // the first half left early has no count: the same tactic is then told from the second half on
    expect(readTacticMark(play('counter', null).liveTrace, 'counter')).toEqual({ label: '후반 뒷공간 공격', mine: 1, theirs: 0 });
  });
});

describe('v15.7.0 the half as it was watched', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('window', {
      localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('comes back for the same match of the same save only', () => {
    const outcome = { half: 1, upToMinute: 31, events: [], metrics: { homeShots: 1 } } as unknown as WatchedHalf['outcome'];
    const match = { fixtureId: 'f8', resultSeed: 's1' };
    keepWatchedHalf({ slot: 'career', fixtureId: 'f8', seed: 's1', outcome });
    expect(readWatchedHalf('career', match)?.upToMinute).toBe(31);
    expect(readWatchedHalf('story', match)).toBeNull();
    expect(readWatchedHalf('career', { ...match, fixtureId: 'f9' })).toBeNull();
    expect(readWatchedHalf('career', { ...match, resultSeed: 's2' })).toBeNull(); // next season's fixture of the same id
    dropWatchedHalf();
    expect(readWatchedHalf('career', match)).toBeNull();
    store.set('rtt_watched_half_v1', '{broken');
    expect(readWatchedHalf('career', match)).toBeNull();
  });

  it('a result not closed yet is still there after another reload', () => {
    const result = { slot: 'career' as const, fixtureId: 'f8', hadMore: true };
    keepCutOffResult(result);
    expect(readCutOffResult()).toEqual(result);
    dropCutOffResult();
    expect(readCutOffResult()).toBeNull();
  });
});
