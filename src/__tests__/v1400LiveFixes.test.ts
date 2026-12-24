import { beforeAll, describe, expect, it } from 'vitest';
import trophySrc from '../components/common/PixelTrophySvg.tsx?raw';
import dreamSrc from '../components/dream/DreamMatchArena.tsx?raw';
import broadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import multiplayerSrc from '../components/multiplayer/MultiplayerArena.tsx?raw';
import mpH2hSrc from '../components/multiplayer/league/MpLeagueH2HView.tsx?raw';
import { applyLiveHalfToHalftime, countRecordGoals } from '../engine/liveResolveMerge';
import type { LiveHalfOutcome } from '../engine/liveResolveMerge';
import { resolveLiveEventMinute } from '../engine/pitchLiveResolve';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { GameState } from '../types/game';
import type { LiveHalftimeState, MatchEvent } from '../types/league';
import type { Player } from '../types/player';

const ev = (minute: number, type: MatchEvent['type'], teamId: string, scorerId?: string): MatchEvent => ({
  minute,
  half: minute <= 45 ? 1 : 2,
  type,
  teamId,
  scorerId,
  scorerName: scorerId,
  description: type,
});

const metrics = (over: Partial<LiveHalfOutcome['metrics']> = {}): LiveHalfOutcome['metrics'] => ({
  homeShots: 12,
  awayShots: 9,
  homeShotsOnTarget: 6,
  awayShotsOnTarget: 3,
  homeXg: 1.5,
  awayXg: 1.0,
  homePossession: 53,
  ...over,
});

const liveOf = (s: GameState) => s.season!.liveHalftime as LiveHalftimeState;
const etGoals = (ht: LiveHalftimeState) =>
  ht.fullMatchResult!.events.filter((e) => e.type === 'goal' && e.minute > 90).map((e) => `${e.minute}:${e.scorerId}`);

/** The broadcast's skip handler, from its name to the end of its body. */
const skipHandler = (name: string): string => {
  const start = broadcastSrc.indexOf(`const ${name} = () => {`);
  expect(start).toBeGreaterThan(0);
  return broadcastSrc.slice(start, broadcastSrc.indexOf('\n  };', start));
};

describe('v14.0 skipping to the extra-time break keeps the part that was watched', () => {
  let et1: GameState;
  let home = '';
  let away = '';
  let starters: Player[] = [];

  beforeAll(() => {
    let s: GameState = createInitialState();
    s = gameReducer(s, { type: 'START_DRAFT' });
    s = gameReducer(s, { type: 'AUTO_COMPLETE_DRAFT' });
    s = gameReducer(s, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
    s = gameReducer(s, { type: 'START_LIVE_MATCH' });
    home = liveOf(s).homeTeamId;
    away = liveOf(s).awayTeamId;
    starters = s.starters.filter((p): p is Player => p !== null);
    const tactic = liveOf(s).userTacticAtKickoff;
    const apply = (outcome: LiveHalfOutcome) => {
      s = gameReducer(s, { type: 'APPLY_LIVE_HALF_OUTCOME', payload: { outcome } });
    };
    apply({ half: 1, upToMinute: 45, events: [], metrics: metrics({ homeShots: 5, awayShots: 4, homeShotsOnTarget: 2, awayShotsOnTarget: 1, homeXg: 0.6, awayXg: 0.4 }) });
    s = gameReducer(s, { type: 'START_SECOND_HALF_BROADCAST', payload: { secondHalfTactic: tactic, subPlayerIds: [], firstHalfStarters: starters } });
    apply({ half: 2, upToMinute: 90, events: [ev(60, 'goal', home, 'p-home'), ev(70, 'goal', away, 'p-away')], metrics: metrics({ homeShots: 11, awayShots: 8, homeXg: 1.3, awayXg: 0.9 }) });
    s = { ...s, season: { ...s.season!, liveHalftime: { ...liveOf(s), isKnockoutDecider: true } } };
    s = gameReducer(s, { type: 'START_EXTRA_TIME_BROADCAST', payload: { etTactic: tactic, firstHalfStarters: starters, halftimeSubIds: [] } });
    // the record's own plan for the half: a goal at 94' (inside the watched part) and one at 103' (after it)
    const plan = liveOf(s).fullMatchResult!;
    const planned = {
      ...plan,
      events: [
        ...plan.events.filter((e) => e.minute <= 90 || !['goal', 'save', 'chance', 'var_offside', 'yellow', 'red'].includes(e.type)),
        ev(94, 'goal', away, 'plan-94'),
        ev(103, 'goal', away, 'plan-103'),
      ].sort((a, b) => a.minute - b.minute),
      homeGoals: 1,
      awayGoals: 3,
    };
    et1 = { ...s, season: { ...s.season!, liveHalftime: { ...liveOf(s), fullMatchResult: planned, etFirstHalfResult: planned } } };
  }, 60_000);

  // my man scored at 98' on the pitch, then the half was skipped
  const watched = (): LiveHalfOutcome => ({ half: 3, upToMinute: 98, events: [ev(98, 'goal', home, 'seen-98')], metrics: metrics() });

  it('1) solo: both writes of the one click are read in turn, so the break and the second half start from the watched goal', () => {
    expect(liveOf(et1).phase).toBe('extra_time');
    expect(liveOf(et1).etBaseMetrics?.at90).toBeTruthy();
    // before the fix the break opened on the plan: the goal just seen was gone
    const unfixed = liveOf(gameReducer(et1, { type: 'ENTER_ET_HALFTIME_LOCKER' }));
    expect(etGoals(unfixed)).toEqual(['94:plan-94', '103:plan-103']);

    let s = gameReducer(et1, { type: 'APPLY_LIVE_HALF_OUTCOME', payload: { outcome: watched() } });
    s = gameReducer(s, { type: 'ENTER_ET_HALFTIME_LOCKER' });
    const ht = liveOf(s);
    expect(ht.phase).toBe('extra_time_ht');
    expect(ht.staminaSnapshotMinute).toBe(105);
    // the watched part is the pitch's (its goal stays, the plan's 94' goal never happened); the rest is the plan's
    expect(etGoals(ht)).toEqual(['98:seen-98', '103:plan-103']);
    expect(ht.fullMatchResult).toBe(ht.etFirstHalfResult);
    expect([ht.fullMatchResult!.homeGoals, ht.fullMatchResult!.awayGoals]).toEqual([2, 2]);
    expect(countRecordGoals(ht.fullMatchResult!.events, home, away)).toEqual({ home: 2, away: 2 });
    expect(ht.fullMatchResult!.extraTime?.homeEtGoals).toBe(1);

    s = gameReducer(s, { type: 'START_ET_SECOND_HALF_BROADCAST', payload: { etTactic: ht.userTacticAtKickoff, firstHalfStarters: starters, halftimeSubIds: [] } });
    expect(liveOf(s).phase).toBe('extra_time_2');
    expect(etGoals(liveOf(s)).slice(0, 2)).toEqual(['98:seen-98', '103:plan-103']);
    expect(liveOf(s).etBaseMetrics?.at105?.homeShots).toBe(ht.fullMatchResult!.homeShots);
  });

  it('2) the outcome is written into its own half once, and an older save without the counts is left as it was', () => {
    const ht = liveOf(et1);
    const applied = applyLiveHalfToHalftime(ht, watched());
    expect(etGoals(applied)).toEqual(['98:seen-98', '103:plan-103']);
    // the break has begun: a second write of the same half changes nothing
    const atBreak: LiveHalftimeState = { ...applied, phase: 'extra_time_ht' };
    expect(applyLiveHalfToHalftime(atBreak, watched())).toBe(atBreak);
    const oldSave: LiveHalftimeState = { ...ht, etBaseMetrics: undefined };
    expect(applyLiveHalfToHalftime(oldSave, watched())).toBe(oldSave);
  });

  it('3) a goal is dated one past the clock, so the last moment shown counts as watched', () => {
    // the clock shows 97' while the 98th minute is played: the goal of that minute reads 98'
    const clock = 97.4;
    expect(Math.floor(clock)).toBe(97);
    expect(resolveLiveEventMinute({ matchMinuteFloat: clock, startMinute: 91, endMinute: 105 })).toBe(98);
    // cut at the clock's minute the goal would be dropped again
    expect(etGoals(applyLiveHalfToHalftime(liveOf(et1), { ...watched(), upToMinute: 97 }))).toEqual(['103:plan-103']);
    expect(broadcastSrc).toContain('() => liveHalfEvents.reduce((m, e) => Math.max(m, e.event.minute), minute),');
    // the half-time skip, the instant finish and the extra-time skip all cut there, none at the clock's minute
    expect(broadcastSrc.split('buildLiveHalfOutcome(watchedMinute, liveHalfEvents, activeSimMetrics)')).toHaveLength(4);
    expect(broadcastSrc).not.toContain('buildLiveHalfOutcome(minute,');
  });

  it('4) the skip writes the watched part before the break opens, once a half, as the half-time skip does', () => {
    const et = skipHandler('handleSkipToEtHalftime');
    const ht = skipHandler('handleSkipToHalftime');
    for (const src of [et, ht]) {
      for (const guard of ['liveResolveActive &&', 'applyLiveHalfOutcome &&', 'activeSimMetrics &&', 'liveAppliedSessionRef.current !== simSessionKey', 'liveAppliedSessionRef.current = simSessionKey;']) {
        expect(src).toContain(guard);
      }
    }
    const write = et.indexOf('applyLiveHalfOutcome(buildLiveHalfOutcome(watchedMinute, liveHalfEvents, activeSimMetrics));');
    expect(write).toBeGreaterThan(0);
    expect(write).toBeLessThan(et.indexOf('enterEtHalftimeLocker();'));
    // both buttons (the header's and the phone menu's) press the same handler
    expect(broadcastSrc).toContain('onClick={handleSkipToEtHalftime}');
    expect(broadcastSrc).toContain('run: handleSkipToEtHalftime }');
  });

  it('5) the dream match opens the break on the state just written; the friends\' matches write nothing', () => {
    const start = dreamSrc.indexOf('enterEtHalftimeLocker: () => {');
    const locker = dreamSrc.slice(start, dreamSrc.indexOf('startEtSecondHalfBroadcast:', start));
    // both are updates of the latest state, never of the one this render closed over
    expect(dreamSrc).toContain('setLiveHalftime((prev) => (prev ? applyLiveHalfToHalftime(prev, outcome, settle) : prev));');
    expect(locker).toContain('setLiveHalftime((prev) => {');
    expect(locker).toContain('...prev,');
    expect(locker).not.toContain('liveHalftime.');
    expect(multiplayerSrc).not.toContain('applyLiveHalfOutcome');
    expect(mpH2hSrc).not.toContain('applyLiveHalfOutcome');
  });
});

describe('v14.0 reduced motion stills the trophies instead of hiding them', () => {
  let indexCss = '';
  beforeAll(async () => {
    // (vitest empties a stylesheet import, so the file is read as text)
    const fsModule = 'node:fs';
    const fs: { readFileSync: (path: URL, encoding: string) => string } = await import(/* @vite-ignore */ fsModule);
    indexCss = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  });

  it('6) a floating trophy stands still and stays in the cabinet; the sparkles are still switched off', () => {
    const start = indexCss.indexOf('@media (prefers-reduced-motion: reduce) {\n  .hero-pixel-twinkle');
    const reduced = indexCss.slice(start, indexCss.indexOf('\n}\n', start));
    const rules = [...reduced.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
      selectors: m[1].split(',').map((sel) => sel.trim().split('\n').pop()!.trim()),
      body: m[2],
    }));
    const bodiesOf = (selector: string) => rules.filter((r) => r.selectors.includes(selector)).map((r) => r.body.trim());
    for (const cls of ['.pixel-float', '.pixel-float-delayed', '.pixel-float-slow']) {
      expect(bodiesOf(cls), cls).toEqual(['animation: none;']);
    }
    for (const cls of ['.hero-pixel-twinkle-delayed', '.hero-pixel-twinkle-slow', '.ember-spark-rise', '.legend-shimmer-bar', '.ucl-confetti-piece']) {
      expect(bodiesOf(cls), cls).toEqual(['display: none;']);
    }
    // the float is only a motion on the trophy picture itself: without it the picture is whole
    expect(indexCss).toMatch(/\.pixel-float \{\s*animation: pixelFloat 3\.2s ease-in-out infinite;\s*\}/);
    expect(indexCss.indexOf('.pixel-float {')).toBeLessThan(start);
    expect(trophySrc).toContain("animate ? 'pixel-float' : ''");
  });
});
