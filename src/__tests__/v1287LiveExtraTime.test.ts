import { describe, expect, it } from 'vitest';
import broadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import dreamSrc from '../components/dream/DreamMatchArena.tsx?raw';
import multiplayerSrc from '../components/multiplayer/MultiplayerArena.tsx?raw';
import { calculateChemistry } from '../engine/chemistryEngine';
import { buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import {
  applyLiveExtraTimeHalf,
  countRecordGoals,
  isInLivePeriod,
  livePeriodMetricsOf,
} from '../engine/liveResolveMerge';
import type { LiveHalfOutcome } from '../engine/liveResolveMerge';
import { settleExtraTimeAfterPlay } from '../engine/matchEngine';
import { createMatchRng } from '../engine/matchSeed';
import { hideShootoutScore, sortRecordEvents } from '../engine/matchScoreLines';
import { createPitchSimState, FIXED_DT, resolveLiveAttackPlanned, resolveLiveXgPaceFloor, stepPitchSim } from '../engine/pitchSimEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { GameState } from '../types/game';
import type { Club, LiveHalftimeState, MatchEvent, MatchResult } from '../types/league';
import type { Player } from '../types/player';

const ev = (minute: number, type: MatchEvent['type'], teamId: string, scorerId?: string, description: string = type): MatchEvent => ({
  minute,
  half: minute <= 45 ? 1 : 2,
  type,
  teamId,
  scorerId,
  scorerName: scorerId,
  description,
});

const metrics = (over: Partial<LiveHalfOutcome['metrics']> = {}): LiveHalfOutcome['metrics'] => ({
  homeShots: 16,
  awayShots: 11,
  homeShotsOnTarget: 7,
  awayShotsOnTarget: 4,
  homeXg: 1.9,
  awayXg: 1.2,
  homePossession: 53,
  ...over,
});

function etResult(): MatchResult {
  const events: MatchEvent[] = [
    ev(30, 'goal', 'H', 'h9'),
    ev(45, 'halftime', 'H', undefined, '전반 종료 (H 1 - 0 A)'),
    ev(77, 'goal', 'A', 'a9'),
    ev(91, 'kickoff', 'H', undefined, '연장전 전반 킥오프'),
    ev(98, 'goal', 'A', 'a10'),
    ev(102, 'save', 'H', 'h1'),
    ev(105, 'halftime', 'H', undefined, '연장 전반 종료 (H 1 - 2 A). 짧은 휴식 후 연장 후반으로 이어집니다.'),
  ];
  return {
    fixtureId: 'f',
    round: 1,
    homeTeamId: 'H',
    awayTeamId: 'A',
    homeGoals: 1,
    awayGoals: 2,
    homeGoals90: 1,
    awayGoals90: 1,
    homeXg: 1.8,
    awayXg: 1.3,
    homePossession: 52,
    homeShots: 15,
    awayShots: 12,
    homeShotsOnTarget: 6,
    awayShotsOnTarget: 5,
    homeTactic: 'balanced',
    awayTactic: 'balanced',
    homeFormation: '4-3-3',
    awayFormation: '4-3-3',
    homeTacticBonus: 0,
    awayTacticBonus: 0,
    extraTime: { homeEtGoals: 0, awayEtGoals: 1, etEvents: events.filter((e) => e.minute > 90), winnerTeamId: 'H' },
    events,
    playerRatings: [],
    momPlayerId: '',
    momPlayerName: '',
    momRating: 7,
  } as MatchResult;
}

const base90 = { homeShots: 14, awayShots: 10, homeShotsOnTarget: 6, awayShotsOnTarget: 4, homeXg: 1.6, awayXg: 1.1, homePossession: 52 };

describe('v12.87 extra time is decided on the pitch', () => {
  it('1) the four periods are told apart (extra time carries half 2, so by minute)', () => {
    expect(isInLivePeriod(ev(30, 'goal', 'H'), 1)).toBe(true);
    expect(isInLivePeriod(ev(77, 'goal', 'H'), 2)).toBe(true);
    expect(isInLivePeriod(ev(98, 'goal', 'H'), 2)).toBe(false);
    expect(isInLivePeriod(ev(98, 'goal', 'H'), 3)).toBe(true);
    expect(isInLivePeriod(ev(105, 'goal', 'H'), 3)).toBe(true);
    expect(isInLivePeriod(ev(106, 'goal', 'H'), 3)).toBe(false);
    expect(isInLivePeriod(ev(112, 'goal', 'H'), 4)).toBe(true);
  });

  it('2) the first half of extra time: the pitch\'s goals replace the record\'s plan, the 105\' line follows', () => {
    const out = applyLiveExtraTimeHalf(
      etResult(),
      { half: 3, upToMinute: 105, events: [ev(101, 'goal', 'H', 'h11'), ev(104, 'goal', 'H', 'h7')], metrics: metrics() },
      base90,
    );
    expect(out.homeGoals).toBe(3);
    expect(out.awayGoals).toBe(1);
    expect(out.homeGoals90).toBe(1);
    expect(out.extraTime?.homeEtGoals).toBe(2);
    expect(out.extraTime?.awayEtGoals).toBe(0);
    // the 98' goal and 102' save were the plan; the 30' and 77' goals of normal time stand
    expect(out.events.filter((e) => e.type === 'goal').map((e) => `${e.minute}:${e.scorerId}`)).toEqual([
      '30:h9',
      '77:a9',
      '101:h11',
      '104:h7',
    ]);
    expect(out.events.some((e) => e.type === 'save')).toBe(false);
    expect(out.events.find((e) => e.minute === 105 && e.type === 'halftime')?.description).toContain('H 3 - 1 A');
    expect(out.extraTime?.etEvents.every((e) => e.minute > 90)).toBe(true);
    expect(out.extraTime?.etEvents.filter((e) => e.type === 'goal')).toHaveLength(2);
    expect(out.homeShots).toBe(16);
    expect(out.homeXg).toBeCloseTo(1.9, 2);
  });

  it('3) an extra-time half left early keeps the engine\'s share of the rest; a 105\' goal is listed before the whistle', () => {
    const out = applyLiveExtraTimeHalf(
      etResult(),
      { half: 3, upToMinute: 99, events: [ev(95, 'goal', 'H', 'h11')], metrics: metrics({ homeShots: 15, homeXg: 1.7 }) },
      base90,
    );
    // the 102' save after the skip is the engine's; the 98' goal before it is gone
    expect(out.events.filter((e) => e.minute > 90 && e.type !== 'kickoff' && e.type !== 'halftime').map((e) => `${e.minute}:${e.type}`)).toEqual([
      '95:goal',
      '102:save',
    ]);
    const sorted = sortRecordEvents([ev(105, 'halftime', 'H'), ev(105, 'goal', 'A', 'late')]);
    expect(sorted.map((e) => e.type)).toEqual(['goal', 'halftime']);
  });

  it('4) the tie is settled from the pitch\'s 120\' score: a winner, or a shoot-out rolled from the men who finished', () => {
    const league = LEAGUES[0];
    const homeRoster = buildAiClubRoster(league.clubs[0], league.id).slice(0, 11) as Player[];
    const awayRoster = buildAiClubRoster(league.clubs[3], league.id, new Set(homeRoster.map((p) => p.id))).slice(0, 11) as Player[];
    const homeClub = { ...league.clubs[0], id: 'H', shortName: 'HOM' } as Club;
    const awayClub = { ...league.clubs[3], id: 'A', shortName: 'AWY' } as Club;
    const sentOff = homeRoster[9];
    const level: MatchResult = {
      ...etResult(),
      homeGoals: 2,
      awayGoals: 2,
      events: [...etResult().events, ev(110, 'red', 'H', sentOff.id), ev(120, 'fulltime', 'A', undefined, '연장전 종료! (stale engine line)')],
    };
    const settle = (r: MatchResult) =>
      settleExtraTimeAfterPlay({ result: r, homeClub, awayClub, homeRoster, awayRoster, rng: createMatchRng('v1287-pens') });
    const shootout = settle(level);
    expect(shootout.extraTime?.penalties).toBeTruthy();
    expect(shootout.extraTime?.winnerTeamId).toBe(shootout.extraTime?.penalties?.winnerTeamId);
    const lines = shootout.events.filter((e) => e.type === 'fulltime' && e.minute >= 120);
    expect(lines).toHaveLength(1);
    expect(lines[0].description).toContain('HOM 2 - 2 AWY');
    expect(lines[0].description).toContain('승부차기');
    // a man sent off in the match takes no kick
    expect(shootout.extraTime?.penalties?.kicks.some((k) => k.kickerName === sentOff.name)).toBe(false);
    // the same seed rolls the same shoot-out (both writes of the dream match agree)
    expect(settle(level).extraTime?.penalties).toEqual(shootout.extraTime?.penalties);
    // a lead after 120' is a win, no shoot-out
    const won = settle({ ...level, homeGoals: 3 });
    expect(won.extraTime?.penalties).toBeUndefined();
    expect(won.extraTime?.winnerTeamId).toBe('H');
    expect(won.events.find((e) => e.type === 'fulltime' && e.minute >= 120)?.description).toContain('HOM 승리');
  });

  it('5) a live extra-time half plays its 14 minutes from the counts it kicked off with', () => {
    const league = LEAGUES[1];
    const home = buildAiClubRoster(league.clubs[0], league.id).slice(0, 11);
    const away = buildAiClubRoster(league.clubs[5], league.id, new Set(home.map((p) => p.id))).slice(0, 11);
    const sim = createPitchSimState({
      seed: 'v1287-et1',
      homeTeamId: 'H',
      awayTeamId: 'A',
      home: { formation: '4-3-3', tactic: 'balanced', starters: home, chemistry: calculateChemistry('4-3-3', home, 'balanced', null), managerTraitId: null, managerOvr: 84, enteredAtMinute: {} },
      away: { formation: '4-3-3', tactic: 'balanced', starters: away, chemistry: calculateChemistry('4-3-3', away, 'balanced', null), managerTraitId: null, managerOvr: 82, enteredAtMinute: {} },
      startMinute: 91,
      endMinute: 105,
      half: 2,
      targetHomePossession: 52,
      homeShotsTarget: 16,
      awayShotsTarget: 11,
      homeShotsOnTargetTarget: 7,
      awayShotsOnTargetTarget: 4,
      homeXgTarget: base90.homeXg + 0.25,
      awayXgTarget: base90.awayXg + 0.18,
      initialLiveMetrics: { ...base90, homeSaves: 3, awaySaves: 5 },
      homeGoalsSoFar: 1,
      awayGoalsSoFar: 1,
      liveResolve: true,
      events: [],
      preHandledKeys: [],
    });
    // the pace is extra time's own (the xG it adds), not the match's
    expect(sim.liveXgPaceHome).toBeCloseTo(0.25, 2);
    // 14 minutes plan about a third of a 45-minute half's attacks at the same rate per minute
    const planned = resolveLiveAttackPlanned(sim, true);
    expect(planned).toBeGreaterThan(0.5);
    expect(planned).toBeLessThan(6);
    let ticks = 0;
    while (!sim.completed && ticks < 60 * 120) {
      stepPitchSim(sim, FIXED_DT);
      ticks += 1;
    }
    expect(sim.completed).toBe(true);
    expect(sim.liveEvents.every((e) => e.event.minute > 91 && e.event.minute <= 105)).toBe(true);
  }, 60_000);

  it('6) solo: a level knockout played to 120\' on the pitch, extra time and the shoot-out from the pitch\'s score', () => {
    let s: GameState = createInitialState();
    s = gameReducer(s, { type: 'START_DRAFT' });
    s = gameReducer(s, { type: 'AUTO_COMPLETE_DRAFT' });
    s = gameReducer(s, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
    s = gameReducer(s, { type: 'START_LIVE_MATCH' });
    let ht = s.season!.liveHalftime as LiveHalftimeState;
    const home = ht.homeTeamId;
    const away = ht.awayTeamId;
    const apply = (outcome: LiveHalfOutcome) => {
      s = gameReducer(s, { type: 'APPLY_LIVE_HALF_OUTCOME', payload: { outcome } });
      ht = s.season!.liveHalftime as LiveHalftimeState;
    };
    apply({ half: 1, upToMinute: 45, events: [], metrics: metrics({ homeShots: 5, awayShots: 4, homeShotsOnTarget: 2, awayShotsOnTarget: 1, homeXg: 0.6, awayXg: 0.4 }) });
    expect(ht.homeGoals + ht.awayGoals).toBe(0);
    const starters = s.starters.filter((p): p is Player => p !== null);
    s = gameReducer(s, { type: 'START_SECOND_HALF_BROADCAST', payload: { secondHalfTactic: ht.userTacticAtKickoff, subPlayerIds: [], firstHalfStarters: starters } });
    ht = s.season!.liveHalftime as LiveHalftimeState;
    apply({ half: 2, upToMinute: 90, events: [ev(60, 'goal', home, 'p-home'), ev(70, 'goal', away, 'p-away')], metrics: metrics({ homeShots: 11, awayShots: 9, homeShotsOnTarget: 5, awayShotsOnTarget: 3, homeXg: 1.3, awayXg: 1.0 }) });
    expect(ht.fullMatchResult?.homeGoals).toBe(1);
    expect(ht.fullMatchResult?.awayGoals).toBe(1);
    // make it a level tie that must be decided
    s = { ...s, season: { ...s.season!, liveHalftime: { ...ht, isKnockoutDecider: true } } };
    s = gameReducer(s, { type: 'START_EXTRA_TIME_BROADCAST', payload: { etTactic: ht.userTacticAtKickoff, firstHalfStarters: starters, halftimeSubIds: [] } });
    ht = s.season!.liveHalftime as LiveHalftimeState;
    expect(ht.phase).toBe('extra_time');
    expect(ht.etBaseMetrics?.at90).toEqual(livePeriodMetricsOf({ ...ht.fullMatchResult!, ...ht.etBaseMetrics!.at90! } as MatchResult));
    expect(ht.etBaseMetrics?.at90?.homeShots).toBe(11);
    apply({ half: 3, upToMinute: 105, events: [ev(99, 'goal', home, 'et-home')], metrics: metrics({ homeShots: 13, awayShots: 10, homeShotsOnTarget: 6, awayShotsOnTarget: 3, homeXg: 1.55, awayXg: 1.1 }) });
    expect(ht.fullMatchResult?.homeGoals).toBe(2);
    expect(ht.etFirstHalfResult?.homeGoals).toBe(2);
    expect(countRecordGoals(ht.etFirstHalfResult!.events, home, away)).toEqual({ home: 2, away: 1 });
    s = gameReducer(s, { type: 'ENTER_ET_HALFTIME_LOCKER' });
    s = gameReducer(s, { type: 'START_ET_SECOND_HALF_BROADCAST', payload: { etTactic: ht.userTacticAtKickoff, firstHalfStarters: starters, halftimeSubIds: [] } });
    ht = s.season!.liveHalftime as LiveHalftimeState;
    expect(ht.phase).toBe('extra_time_2');
    expect(ht.etBaseMetrics?.at105?.homeShots).toBe(13);
    const beforeEt2 = s;
    // level again on the pitch: the shoot-out is rolled from this score
    apply({ half: 4, upToMinute: 120, events: [ev(114, 'goal', away, 'et-away')], metrics: metrics({ homeShots: 14, awayShots: 12, homeShotsOnTarget: 6, awayShotsOnTarget: 5, homeXg: 1.7, awayXg: 1.35 }) });
    const fr = ht.fullMatchResult!;
    expect(fr.homeGoals).toBe(2);
    expect(fr.awayGoals).toBe(2);
    expect(fr.extraTime?.penalties).toBeTruthy();
    expect(fr.extraTime?.winnerTeamId).toBe(fr.extraTime?.penalties?.winnerTeamId);
    expect(fr.events.filter((e) => e.type === 'goal' && e.minute > 105).map((e) => e.scorerId)).toEqual(['et-away']);
    // ...and a pitch that settles it in the second half of extra time needs no shoot-out
    s = beforeEt2;
    apply({ half: 4, upToMinute: 120, events: [], metrics: metrics({ homeShots: 14, awayShots: 11, homeShotsOnTarget: 6, awayShotsOnTarget: 3, homeXg: 1.7, awayXg: 1.2 }) });
    expect(ht.fullMatchResult?.extraTime?.penalties).toBeUndefined();
    expect(ht.fullMatchResult?.extraTime?.winnerTeamId).toBe(home);
    expect(ht.fullMatchResult?.events.find((e) => e.type === 'fulltime' && e.minute >= 120)?.description).toContain('승리');
  }, 120_000);

  it('7) the broadcast and the dream match play extra time live; a friends\' match keeps the shared record but counts on from 90\'', () => {
    expect(broadcastSrc).toContain("((phase === 'extra_time' || phase === 'extra_time_2') && liveEtBase)");
    expect(broadcastSrc).toContain('buildLiveHalfOutcome(LIVE_PERIOD_END_MINUTE[liveResolveHalf]');
    expect(broadcastSrc).toContain('isInLivePeriod(ev, liveResolveHalf)');
    expect(broadcastSrc).toContain('applyLiveExtraTimeHalf(halftime.fullMatchResult, liveOutcome, etBase)');
    expect(dreamSrc).toContain('settleExtraTimeAfterPlay({');
    expect(dreamSrc).toContain('etBaseMetrics: { at90: livePeriodMetricsOf(');
    expect(dreamSrc).toContain('at105: livePeriodMetricsOf(et1Base)');
    // v12.91 the shared record still decides a friends' match; the base only keeps the board from going back
    expect(multiplayerSrc).toContain('etBaseMetrics');
    expect(multiplayerSrc).not.toContain('settleExtraTimeAfterPlay');
  });

  it('9) the text stream: joining 2D during extra time picks up the counts it kicked off with, so it is decided live too', () => {
    let s: GameState = createInitialState();
    s = gameReducer(s, { type: 'START_DRAFT' });
    s = gameReducer(s, { type: 'AUTO_COMPLETE_DRAFT' });
    s = gameReducer(s, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
    s = gameReducer(s, { type: 'START_LIVE_MATCH' });
    let ht = s.season!.liveHalftime as LiveHalftimeState;
    const home = ht.homeTeamId;
    const away = ht.awayTeamId;
    const starters = s.starters.filter((p): p is Player => p !== null);
    s = gameReducer(s, { type: 'APPLY_LIVE_HALF_OUTCOME', payload: { outcome: { half: 1, upToMinute: 45, events: [], metrics: metrics({ homeShots: 5, awayShots: 4, homeShotsOnTarget: 2, awayShotsOnTarget: 1, homeXg: 0.6, awayXg: 0.4 }) } } });
    ht = s.season!.liveHalftime as LiveHalftimeState;
    s = gameReducer(s, { type: 'START_SECOND_HALF_BROADCAST', payload: { secondHalfTactic: ht.userTacticAtKickoff, subPlayerIds: [], firstHalfStarters: starters } });
    s = gameReducer(s, { type: 'APPLY_LIVE_HALF_OUTCOME', payload: { outcome: { half: 2, upToMinute: 90, events: [ev(60, 'goal', home, 'p-home'), ev(70, 'goal', away, 'p-away')], metrics: metrics({ homeShots: 11, awayShots: 9, homeShotsOnTarget: 5, awayShotsOnTarget: 3, homeXg: 1.3, awayXg: 1.0 }) } } });
    ht = s.season!.liveHalftime as LiveHalftimeState;
    const result90 = ht.fullMatchResult!;
    // the stream precomputes both halves of extra time the same way the 2D route plays them in turn
    s = { ...s, season: { ...s.season!, liveHalftime: { ...ht, isKnockoutDecider: true } } };
    s = gameReducer(s, { type: 'START_EXTRA_TIME_BROADCAST', payload: { etTactic: ht.userTacticAtKickoff, firstHalfStarters: starters, halftimeSubIds: [] } });
    s = gameReducer(s, { type: 'START_ET_SECOND_HALF_BROADCAST', payload: { etTactic: ht.userTacticAtKickoff, firstHalfStarters: starters, halftimeSubIds: [] } });
    ht = s.season!.liveHalftime as LiveHalftimeState;
    const streamed: GameState = { ...s, season: { ...s.season!, liveHalftime: { ...ht, streamAutoMode: true, streamResult90: result90 } } };

    const et1Join = gameReducer(streamed, { type: 'ENTER_LIVE_BROADCAST_FROM_STREAM', payload: { minute: 98 } });
    const j1 = et1Join.season!.liveHalftime as LiveHalftimeState;
    expect(j1.phase).toBe('extra_time');
    expect(j1.resumeFromMinute).toBe(98);
    expect(j1.etBaseMetrics?.at90?.homeShots).toBe(11);
    expect(j1.fullMatchResult).toBe(ht.etFirstHalfResult);
    const kept = j1.fullMatchResult!.events.filter((e) => e.type === 'goal' && e.minute > 90 && e.minute <= 98);
    const played = gameReducer(et1Join, {
      type: 'APPLY_LIVE_HALF_OUTCOME',
      payload: { outcome: { half: 3, fromMinute: 98, upToMinute: 105, events: [ev(103, 'goal', away, 'late-away')], metrics: metrics({ homeShots: 13, awayShots: 11, homeShotsOnTarget: 6, awayShotsOnTarget: 4, homeXg: 1.5, awayXg: 1.25 }) } },
    });
    const p1 = (played.season!.liveHalftime as LiveHalftimeState).etFirstHalfResult!;
    const etGoals = p1.events.filter((e) => e.type === 'goal' && e.minute > 90);
    expect(etGoals.filter((e) => e.minute <= 98)).toEqual(kept);
    expect(etGoals.filter((e) => e.minute > 98).map((e) => e.scorerId)).toEqual(['late-away']);

    const et2Join = gameReducer(streamed, { type: 'ENTER_LIVE_BROADCAST_FROM_STREAM', payload: { minute: 110 } });
    const j2 = et2Join.season!.liveHalftime as LiveHalftimeState;
    expect(j2.phase).toBe('extra_time_2');
    expect(j2.etBaseMetrics?.at105).toEqual(livePeriodMetricsOf(ht.etFirstHalfResult!));
  }, 120_000);

  it('10) the 120\' line keeps the shoot-out\'s score to itself until the last kick is shown', () => {
    const line = ev(120, 'fulltime', 'H', undefined, '연장전 종료 (HOM 3 - 3 AWY)! 운명의 승부차기(3-4)로 돌입합니다!');
    const goal = ev(118, 'goal', 'H', 'h9', '골! (3-3)');
    const won = ev(120, 'fulltime', 'H', undefined, '연장전 종료! HOM 3 - 2 AWY (HOM 승리!)');
    expect(hideShootoutScore([goal, line]).map((e) => e.description)).toEqual(['골! (3-3)', '연장전 종료 (HOM 3 - 3 AWY)! 운명의 승부차기로 돌입합니다!']);
    expect(hideShootoutScore([won])[0]).toBe(won);
    expect(broadcastSrc).toContain("phase === 'penalties' && revealedPenKicks < totalPenKicks ? hideShootoutScore(listed) : listed");
  });

  it('8) the least chance volume a side plans follows the minutes a period spans', () => {
    expect(resolveLiveXgPaceFloor(0, 45)).toBeCloseTo(0.2, 6);
    expect(resolveLiveXgPaceFloor(46, 90)).toBeCloseTo((0.2 * 44) / 45, 6);
    expect(resolveLiveXgPaceFloor(91, 105)).toBeCloseTo((0.2 * 14) / 45, 6);
    expect(resolveLiveXgPaceFloor(80, 90)).toBeCloseTo((0.2 * 10) / 45, 6);
    // a weak side's extra-time half keeps its own (small) volume instead of an average side's
    const league = LEAGUES[1];
    const home = buildAiClubRoster(league.clubs[0], league.id).slice(0, 11);
    const away = buildAiClubRoster(league.clubs[5], league.id, new Set(home.map((p) => p.id))).slice(0, 11);
    const sim = createPitchSimState({
      seed: 'v1287-floor',
      homeTeamId: 'H',
      awayTeamId: 'A',
      home: { formation: '4-3-3', tactic: 'balanced', starters: home, chemistry: calculateChemistry('4-3-3', home, 'balanced', null), managerTraitId: null, managerOvr: 84, enteredAtMinute: {} },
      away: { formation: '4-3-3', tactic: 'balanced', starters: away, chemistry: calculateChemistry('4-3-3', away, 'balanced', null), managerTraitId: null, managerOvr: 82, enteredAtMinute: {} },
      startMinute: 91,
      endMinute: 105,
      half: 2,
      targetHomePossession: 50,
      homeShotsTarget: 15,
      awayShotsTarget: 11,
      homeXgTarget: base90.homeXg + 0.25,
      awayXgTarget: base90.awayXg + 0.08,
      initialLiveMetrics: { ...base90, homeSaves: 3, awaySaves: 5 },
      homeGoalsSoFar: 1,
      awayGoalsSoFar: 1,
      liveResolve: true,
      events: [],
      preHandledKeys: [],
    });
    expect(sim.liveXgPaceAway).toBeCloseTo(0.08, 6);
    expect(resolveLiveAttackPlanned(sim, false)).toBeLessThan(resolveLiveAttackPlanned(sim, true) * 0.75);
  });
});
