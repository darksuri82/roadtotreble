import { describe, expect, it } from 'vitest';
import broadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import dreamSrc from '../components/dream/DreamMatchArena.tsx?raw';
import multiplayerSrc from '../components/multiplayer/MultiplayerArena.tsx?raw';
import mpH2hSrc from '../components/multiplayer/league/MpLeagueH2HView.tsx?raw';
import pitchSimEngineSrc from '../engine/pitchSimEngine.ts?raw';
import { calculateChemistry } from '../engine/chemistryEngine';
import { buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import {
  applyLiveFirstHalf,
  applyLiveHalfToHalftime,
  countRecordGoals,
  mergeLiveHalfEvents,
} from '../engine/liveResolveMerge';
import type { LiveHalfOutcome } from '../engine/liveResolveMerge';
import {
  createPitchSimState,
  FIXED_DT,
  LIVE_ATTACK_VOLUME_STRENGTH_EXP,
  resolveLiveAttackPlanned,
  stepPitchSim,
} from '../engine/pitchSimEngine';
import type { PitchSimState } from '../engine/pitchSimTypes';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { LiveHalftimeState, MatchEvent } from '../types/league';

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
  homeShots: 6,
  awayShots: 4,
  homeShotsOnTarget: 3,
  awayShotsOnTarget: 2,
  homeXg: 0.9,
  awayXg: 0.5,
  homePossession: 54,
  ...over,
});

function liveSim(seed: string, opts: { start?: number; end?: number; half?: 1 | 2; homeXg?: number; awayXg?: number; events?: { key: string; event: MatchEvent }[] } = {}): PitchSimState {
  const league = LEAGUES[1];
  const home = buildAiClubRoster(league.clubs[0], league.id).slice(0, 11);
  const away = buildAiClubRoster(league.clubs[5], league.id, new Set(home.map((p) => p.id))).slice(0, 11);
  return createPitchSimState({
    seed,
    homeTeamId: 'H',
    awayTeamId: 'A',
    home: { formation: '4-3-3', tactic: 'balanced', starters: home, chemistry: calculateChemistry('4-3-3', home, 'balanced', null), managerTraitId: null, managerOvr: 84, enteredAtMinute: {} },
    away: { formation: '4-3-3', tactic: 'balanced', starters: away, chemistry: calculateChemistry('4-3-3', away, 'balanced', null), managerTraitId: null, managerOvr: 82, enteredAtMinute: {} },
    startMinute: opts.start ?? 0,
    endMinute: opts.end ?? 45,
    half: opts.half ?? 1,
    targetHomePossession: 55,
    homeShotsTarget: 7,
    awayShotsTarget: 4,
    homeShotsOnTargetTarget: 3,
    awayShotsOnTargetTarget: 2,
    homeXgTarget: opts.homeXg ?? 0.8,
    awayXgTarget: opts.awayXg ?? 0.4,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
    liveResolve: true,
    events: opts.events ?? [],
    preHandledKeys: [],
  });
}

describe('v12.86 a half joined midway is decided on the pitch from the join on', () => {
  it('1) the record stands up to the join minute, the pitch decides the minutes after it', () => {
    const record = [ev(12, 'goal', 'H', 'h9'), ev(20, 'yellow', 'A', 'a4'), ev(31, 'goal', 'A', 'a9'), ev(40, 'yellow', 'H', 'h5')];
    const merged = mergeLiveHalfEvents(record, {
      half: 1,
      upToMinute: 45,
      fromMinute: 28,
      events: [ev(36, 'goal', 'H', 'h10'), ev(27, 'goal', 'A', 'stale')],
      metrics: metrics(),
    });
    // 12' goal and 20' booking were seen in the stream; 31' / 40' were the record's plan and are gone
    expect(merged.map((e) => `${e.minute}:${e.type}:${e.scorerId}`)).toEqual(['12:goal:h9', '20:yellow:a4', '36:goal:h10']);
    expect(countRecordGoals(merged, 'H', 'A')).toEqual({ home: 2, away: 0 });
    // a half watched from its kick-off is as before: the record's live records all go
    const full = mergeLiveHalfEvents(record, { half: 1, upToMinute: 45, events: [ev(36, 'goal', 'H', 'h10')], metrics: metrics() });
    expect(full.map((e) => `${e.minute}:${e.type}`)).toEqual(['36:goal']);
  });

  it('2) the joined first half: score from both parts, counts from the pitch (which started from the record\'s share)', () => {
    const ht = {
      phase: 'first_half',
      homeTeamId: 'H',
      awayTeamId: 'A',
      homeGoals: 2,
      awayGoals: 1,
      homeShots: 10,
      awayShots: 6,
      homeShotsOnTarget: 5,
      awayShotsOnTarget: 3,
      homeXg: 1.4,
      awayXg: 0.7,
      homePossession: 58,
      isUserHome: true,
      firstHalfEvents: [ev(9, 'goal', 'H', 'h9'), ev(33, 'goal', 'H', 'h9'), ev(41, 'goal', 'A', 'a9')],
    } as unknown as LiveHalftimeState;
    const out = applyLiveFirstHalf(ht, {
      half: 1,
      upToMinute: 45,
      fromMinute: 30,
      events: [ev(38, 'goal', 'A', 'a7')],
      metrics: metrics({ homeShots: 8, awayShots: 5, homeShotsOnTarget: 4, awayShotsOnTarget: 2, homeXg: 1.0, awayXg: 0.55 }),
    });
    expect(out.homeGoals).toBe(1);
    expect(out.awayGoals).toBe(1);
    expect(out.firstHalfEvents.filter((e) => e.type === 'goal').map((e) => e.minute)).toEqual([9, 38]);
    expect(out.homeShots).toBe(8);
    expect(out.homeXg).toBeCloseTo(1.0, 2);
  });

  it('3) the stream re-entry: a second half joined at 66\' keeps the record to 66\' and the pitch decides the rest', () => {
    let s = createInitialState();
    s = gameReducer(s, { type: 'START_DRAFT' });
    s = gameReducer(s, { type: 'AUTO_COMPLETE_DRAFT' });
    s = gameReducer(s, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
    s = gameReducer(s, { type: 'START_SOLO_STREAM_MATCH' });
    s = gameReducer(s, { type: 'ENTER_LIVE_BROADCAST_FROM_STREAM', payload: { minute: 66, inPenalties: false } });
    const ht = s.season?.liveHalftime as LiveHalftimeState;
    expect(ht.phase).toBe('second_half');
    const before = ht.fullMatchResult!;
    const kept = countRecordGoals(before.events, ht.homeTeamId, ht.awayTeamId, 66);
    const live: LiveHalfOutcome = {
      half: 2,
      upToMinute: 90,
      fromMinute: 66,
      events: [ev(80, 'goal', ht.awayTeamId, 'late-pitch-goal')],
      metrics: metrics({ homeShots: before.homeShots, awayShots: before.awayShots + 1 }),
    };
    s = gameReducer(s, { type: 'APPLY_LIVE_HALF_OUTCOME', payload: { outcome: live } });
    const after = s.season?.liveHalftime?.fullMatchResult;
    expect(after).toBeTruthy();
    expect(after!.homeGoals).toBe(kept.home);
    expect(after!.awayGoals).toBe(kept.away + 1);
    expect(after!.events.some((e) => e.scorerId === 'late-pitch-goal')).toBe(true);
    // nothing of the record's plan after 66' is left of the live kinds
    expect(after!.events.filter((e) => e.half === 2 && e.minute > 66 && ['goal', 'save', 'chance', 'yellow', 'red', 'var_offside'].includes(e.type)).map((e) => e.scorerId)).toEqual(['late-pitch-goal']);
  });

  it('4) the broadcast plays a joined half live: both halves of a solo match, the record before the join on screen', () => {
    // (v12.87 the extra-time halves joined the condition)
    expect(broadcastSrc).toMatch(/applyLiveHalfOutcome &&\s*\(phase === 'first_half' \|\|\s*phase === 'second_half'/);
    expect(broadcastSrc).toContain('...(liveJoinMinute !== null ? { fromMinute: liveJoinMinute } : {})');
    expect(broadcastSrc).toContain('(liveJoinMinute === null || ev.minute > liveJoinMinute)');
    // the pitch picks the half up from the record's score and its share of the counts before the join
    expect(broadcastSrc).toContain('homeGoalsSoFar={liveResolveActive ? goalsBeforePitch.home : liveHomeGoals}');
    expect(broadcastSrc).toContain('joinedMetrics');
  });

  it('5) a joined live half never plays the record\'s booking: its cards come only from fouls on the pitch', () => {
    const yellowLater = { key: 'rec-yellow-38', event: ev(38, 'yellow', 'A', 'a4') };
    const yellowBefore = { key: 'rec-yellow-20', event: ev(20, 'yellow', 'A', 'a6') };
    const sim = liveSim('v1286-join-card', { start: 30, events: [yellowBefore, yellowLater] });
    expect(sim.scheduledEvents.some((e) => e.event.type === 'yellow')).toBe(false);
    // the booking before the join stands (a second one is a red)
    expect(sim.discipline?.yellows.a6).toBe(1);
    let ticks = 0;
    let scripted = 0;
    while (!sim.completed && ticks < 60 * 200) {
      stepPitchSim(sim, FIXED_DT);
      if (sim.cardFoul && sim.cardFoul.key === yellowLater.key) scripted += 1;
      ticks += 1;
    }
    expect(sim.completed).toBe(true);
    expect(scripted).toBe(0);
    expect(sim.liveEvents.every((e) => e.event.minute > 30)).toBe(true);
  }, 60_000);
});

describe('v12.86 the dream match is decided on the pitch, multiplayer keeps the shared record', () => {
  it('6) the override carries the live half; the dream match wires it, the multiplayer screens do not', () => {
    expect(broadcastSrc).toContain('applyLiveHalfOutcome?: (outcome: LiveHalfOutcome) => void;');
    expect(broadcastSrc).toContain('override ? (override.applyLiveHalfOutcome ?? null) : gameCtx.applyLiveHalfOutcome');
    expect(dreamSrc).toContain('applyLiveHalfOutcome: (outcome) => {');
    expect(dreamSrc).toContain('applyLiveHalfToHalftime(liveHalftime, outcome, settle)');
    // an instant finish commits the half the pitch just played in the same click
    expect(dreamSrc).toContain('applied && applied.base === liveHalftime ? applied.next : liveHalftime');
    expect(multiplayerSrc).not.toContain('applyLiveHalfOutcome');
    expect(mpH2hSrc).not.toContain('applyLiveHalfOutcome');
  });

  it('7) the shared helper writes a half only into the phase it belongs to', () => {
    const ht = {
      phase: 'first_half',
      homeTeamId: 'H',
      awayTeamId: 'A',
      homeGoals: 0,
      awayGoals: 0,
      homeShots: 3,
      awayShots: 3,
      homeShotsOnTarget: 1,
      awayShotsOnTarget: 1,
      homeXg: 0.3,
      awayXg: 0.3,
      homePossession: 50,
      isUserHome: true,
      firstHalfEvents: [],
    } as unknown as LiveHalftimeState;
    const one: LiveHalfOutcome = { half: 1, upToMinute: 45, events: [ev(20, 'goal', 'H', 'h9')], metrics: metrics() };
    expect(applyLiveHalfToHalftime(ht, one).homeGoals).toBe(1);
    expect(applyLiveHalfToHalftime({ ...ht, phase: 'halftime' }, one)).toEqual({ ...ht, phase: 'halftime' });
    const two: LiveHalfOutcome = { half: 2, upToMinute: 90, events: [], metrics: metrics() };
    const noResult = { ...ht, phase: 'second_half' } as LiveHalftimeState;
    expect(applyLiveHalfToHalftime(noResult, two)).toBe(noResult);
  });
});

describe('v12.86 the chance flow is an open loop', () => {
  it('8) the planned attacks follow the plan only: the chances a half has made change nothing', () => {
    const sim = liveSim('v1286-open', { homeXg: 0.8, awayXg: 0.4 });
    const before = resolveLiveAttackPlanned(sim, true);
    sim.liveMetrics.homeXg = 2.4;
    sim.liveAttacksHome = 6;
    expect(resolveLiveAttackPlanned(sim, true)).toBe(before);
    // the chance flow reads no xG of the half's own
    const flow = pitchSimEngineSrc.slice(
      pitchSimEngineSrc.indexOf('function stepLiveChanceFlow('),
      pitchSimEngineSrc.indexOf('function activateLiveAttackCue('),
    );
    expect(flow).not.toMatch(/liveMetrics|homeXg|awayXg|xgSoFar|byVolume/);
    expect(pitchSimEngineSrc).not.toContain('function resolveLiveAttackNeed');
  });

  it('9) a stronger plan means more attacks, but only in part (the pitch\'s players do the rest); a shorter span fewer', () => {
    const weak = liveSim('v1286-vol', { homeXg: 0.4 });
    const strong = liveSim('v1286-vol', { homeXg: 1.6 });
    const ratio = resolveLiveAttackPlanned(strong, true) / resolveLiveAttackPlanned(weak, true);
    const paceRatio = (strong.liveXgPaceHome / (strong.liveConvHome ?? 1)) / (weak.liveXgPaceHome / (weak.liveConvHome ?? 1));
    expect(ratio).toBeGreaterThan(1.5);
    expect(ratio).toBeLessThan(paceRatio);
    expect(ratio).toBeCloseTo(Math.pow(paceRatio, LIVE_ATTACK_VOLUME_STRENGTH_EXP), 5);
    // the same per-minute plan over the last 15 minutes is a third of the half's attacks
    const full = liveSim('v1286-span', { homeXg: 0.9 });
    const late = liveSim('v1286-span', { start: 30, homeXg: 0.3 });
    expect(resolveLiveAttackPlanned(late, true) / resolveLiveAttackPlanned(full, true)).toBeCloseTo(15 / 45, 1);
  });
});
