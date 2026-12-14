import { describe, expect, it } from 'vitest';
import {
  applyLiveFirstHalf,
  countRecordGoals,
  mergeLiveHalfEvents,
  rebaseLiveRatings,
} from '../engine/liveResolveMerge';
import type { LiveHalfOutcome } from '../engine/liveResolveMerge';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { LiveHalftimeState, MatchEvent, MatchPlayerRating } from '../types/league';

const goal = (minute: number, teamId: string, scorerId?: string, extra: Partial<MatchEvent> = {}): MatchEvent => ({
  minute,
  half: minute <= 45 ? 1 : 2,
  type: 'goal',
  teamId,
  scorerId,
  scorerName: scorerId,
  description: 'goal',
  ...extra,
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

describe('v12.55 live-resolved match: the 2D match decides the record', () => {
  it('1. the half record takes the pitch goals and drops the engine goals it replaced', () => {
    const engine: MatchEvent[] = [
      goal(12, 'H', 'h9'),
      { minute: 20, half: 1, type: 'yellow', teamId: 'A', description: 'card' },
      goal(40, 'A', 'a9'),
    ];
    const outcome: LiveHalfOutcome = {
      half: 1,
      upToMinute: 45,
      events: [goal(31, 'A', 'a10')],
      metrics: metrics(),
    };
    const merged = mergeLiveHalfEvents(engine, outcome);
    // v12.56 bookings are the pitch's too: the engine's scheduled yellow goes with the engine goals
    expect(merged.map((e) => `${e.minute}:${e.type}`)).toEqual(['31:goal']);
    expect(countRecordGoals(merged, 'H', 'A')).toEqual({ home: 0, away: 1 });
  });

  it('2. a half the user skipped midway keeps the engine record from that minute on', () => {
    const engine: MatchEvent[] = [goal(12, 'H', 'h9'), goal(40, 'A', 'a9')];
    const merged = mergeLiveHalfEvents(engine, {
      half: 1,
      upToMinute: 30,
      events: [goal(25, 'H', 'h7')],
      metrics: metrics(),
    });
    expect(merged.map((e) => `${e.minute}:${e.scorerId}`)).toEqual(['25:h7', '40:a9']);
  });

  it('3. an own goal counts for the side it was scored for', () => {
    const og = goal(33, 'H', undefined, { isOwnGoal: true, ownGoalPlayerId: 'a4' });
    expect(countRecordGoals([og], 'H', 'A')).toEqual({ home: 1, away: 0 });
  });

  it('4. ratings are re-based with the engine formula terms (goal, result, clean sheet)', () => {
    const r = (playerId: string, teamId: string, position: MatchPlayerRating['position'], rating: number): MatchPlayerRating => ({
      playerId,
      playerName: playerId,
      teamId,
      position,
      subPosition: position === 'GK' ? 'GK' : position === 'DF' ? 'CB' : position === 'MF' ? 'CM' : 'ST',
      rating,
      goals: 0,
      assists: 0,
      xg: 0.3,
      minutesPlayed: 90,
    });
    const ratings = [r('h9', 'H', 'FW', 6.6), r('h4', 'H', 'DF', 6.5), r('a9', 'A', 'FW', 7.9)];
    const oldEvents = [goal(40, 'A', 'a9')];
    const newEvents = [goal(70, 'H', 'h9')];
    const out = rebaseLiveRatings({
      ratings,
      oldEvents,
      newEvents,
      homeTeamId: 'H',
      awayTeamId: 'A',
      oldScore: { home: 0, away: 1 },
      newScore: { home: 1, away: 0 },
      oldXg: { home: 1, away: 1 },
      newXg: { home: 1, away: 1 },
    });
    const h9 = out.playerRatings.find((p) => p.playerId === 'h9')!;
    const h4 = out.playerRatings.find((p) => p.playerId === 'h4')!;
    const a9 = out.playerRatings.find((p) => p.playerId === 'a9')!;
    // goal 1.15 + loss -> win (0.45 + 0.4)
    expect(h9.rating).toBeCloseTo(6.6 + 1.15 + 0.85, 1);
    expect(h9.goals).toBe(1);
    // win + clean sheet for a defender
    expect(h4.rating).toBeCloseTo(6.5 + 0.85 + 0.55, 1);
    // lost the goal and the win
    expect(a9.goals).toBe(0);
    expect(a9.rating).toBeCloseTo(7.9 - 1.15 - 0.85, 1);
    expect(out.momPlayerId).toBe('h9');
  });

  it('5. the solo season flow: the live halves become the committed match result', () => {
    let s = createInitialState();
    s = gameReducer(s, { type: 'START_DRAFT' });
    s = gameReducer(s, { type: 'AUTO_COMPLETE_DRAFT' });
    s = gameReducer(s, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
    s = gameReducer(s, { type: 'START_LIVE_MATCH' });
    const ht = s.season?.liveHalftime as LiveHalftimeState;
    expect(ht.phase).toBe('first_half');

    const userTeam = USER_CLUB_ID;
    const oppTeam = ht.isUserHome ? ht.awayTeamId : ht.homeTeamId;
    const scorer = s.starters.find((p) => p && p.position === 'FW') ?? s.starters.find(Boolean);
    expect(scorer).toBeTruthy();

    // first half on the pitch: the user scores twice, the opponent once
    const firstHalf: LiveHalfOutcome = {
      half: 1,
      upToMinute: 45,
      events: [
        goal(14, userTeam, scorer!.id),
        goal(29, oppTeam, undefined, { isOwnGoal: false }),
        goal(41, userTeam, scorer!.id),
      ],
      metrics: metrics(),
    };
    s = gameReducer(s, { type: 'APPLY_LIVE_HALF_OUTCOME', payload: { outcome: firstHalf } });
    const ht1 = s.season?.liveHalftime as LiveHalftimeState;
    const userGoals1 = ht1.isUserHome ? ht1.homeGoals : ht1.awayGoals;
    const oppGoals1 = ht1.isUserHome ? ht1.awayGoals : ht1.homeGoals;
    expect(userGoals1).toBe(2);
    expect(oppGoals1).toBe(1);
    expect(ht1.firstHalfEvents.filter((e) => e.type === 'goal')).toHaveLength(3);

    s = gameReducer(s, { type: 'ENTER_HALFTIME_LOCKER' });
    s = gameReducer(s, {
      type: 'START_SECOND_HALF_BROADCAST',
      payload: { secondHalfTactic: ht1.userTacticAtKickoff },
    });
    const ht2 = s.season?.liveHalftime as LiveHalftimeState;
    expect(ht2.phase).toBe('second_half');
    expect(ht2.fullMatchResult?.halftimeHomeGoals ?? ht2.homeGoals).toBe(ht2.homeGoals);

    // second half on the pitch: nobody scores
    const secondHalf: LiveHalfOutcome = {
      half: 2,
      upToMinute: 90,
      events: [],
      metrics: metrics({ homeShots: 11, awayShots: 8, homeShotsOnTarget: 5, awayShotsOnTarget: 4, homeXg: 1.6, awayXg: 1.0 }),
    };
    s = gameReducer(s, { type: 'APPLY_LIVE_HALF_OUTCOME', payload: { outcome: secondHalf } });
    const full = s.season?.liveHalftime?.fullMatchResult;
    expect(full).toBeTruthy();
    const userFinal = ht2.isUserHome ? full!.homeGoals : full!.awayGoals;
    const oppFinal = ht2.isUserHome ? full!.awayGoals : full!.homeGoals;
    expect(userFinal).toBe(2);
    expect(oppFinal).toBe(1);
    expect(full!.events.filter((e) => e.type === 'goal' && e.half === 2)).toHaveLength(0);
    const scorerRating = full!.playerRatings.find((p) => p.playerId === scorer!.id);
    expect(scorerRating?.goals).toBe(2);

    const round = s.season?.currentRound ?? 0;
    s = gameReducer(s, { type: 'COMMIT_LIVE_MATCH' });
    expect(s.season?.currentRound).toBe(round + 1);
    const committed = s.season?.userMatchHistory.at(-1);
    expect(committed).toBeTruthy();
    const userCommitted = ht2.isUserHome ? committed!.homeGoals : committed!.awayGoals;
    const oppCommitted = ht2.isUserHome ? committed!.awayGoals : committed!.homeGoals;
    expect(userCommitted).toBe(2);
    expect(oppCommitted).toBe(1);
  });

  it('6. the first-half merge keeps the record counts consistent with the goals', () => {
    const ht = {
      homeTeamId: 'H',
      awayTeamId: 'A',
      homeGoals: 3,
      awayGoals: 0,
      homeShots: 9,
      awayShots: 2,
      homeShotsOnTarget: 5,
      awayShotsOnTarget: 1,
      homeXg: 1.8,
      awayXg: 0.2,
      homePossession: 60,
      firstHalfEvents: [goal(5, 'H', 'h9'), goal(20, 'H', 'h9'), goal(44, 'H', 'h10')],
    } as unknown as LiveHalftimeState;
    const out = applyLiveFirstHalf(ht, {
      half: 1,
      upToMinute: 45,
      events: [goal(33, 'A', 'a9')],
      metrics: metrics({ homeShots: 3, awayShots: 0, homeShotsOnTarget: 1, awayShotsOnTarget: 0, homeXg: 0.4, awayXg: 0.1 }),
    });
    expect(out.homeGoals).toBe(0);
    expect(out.awayGoals).toBe(1);
    // a goal is always a shot on target
    expect(out.awayShots).toBeGreaterThanOrEqual(1);
    expect(out.awayShotsOnTarget).toBeGreaterThanOrEqual(1);
    expect(out.homeXg).toBeCloseTo(0.4, 2);
  });
});
