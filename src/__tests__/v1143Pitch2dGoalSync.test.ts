import { describe, expect, it } from 'vitest';
import {
  createPitchSimState,
  FIXED_DT,
  indexMatchEventsWithStableKeys,
  stepPitchSim,
  syncPitchSimConfig,
} from '../engine/pitchSimEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { MatchEvent } from '../types/league';
import type { Player } from '../types/player';

function makeGoalEvent(overrides: Partial<MatchEvent> = {}): MatchEvent {
  return {
    minute: 60,
    half: 2,
    type: 'goal',
    teamId: 'user-club',
    teamShortName: 'USR',
    teamColor: '#10b981',
    isUserTeam: true,
    scorerId: 'scorer-1',
    scorerName: '테스트 공격수',
    assistId: 'assist-1',
    assistName: '테스트 미드필더',
    highlightPattern: 'through_ball_1v1',
    highlightOutcome: 'goal',
    description: '골!',
    ...overrides,
  };
}

function buildStartedSquad() {
  let s = createInitialState();
  s = gameReducer(s, { type: 'START_DRAFT' });
  s = gameReducer(s, { type: 'AUTO_COMPLETE_DRAFT' });
  s = gameReducer(s, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
  const starters = s.starters.filter((p): p is Player => p !== null);
  const season = s.season!;
  const oppClub = season.clubs.find((c) => !c.isUser)!;
  const oppRoster = season.aiRosters[oppClub.id].slice(0, 11);
  return { s, starters, oppClub, oppRoster };
}

describe('v11.4.3 2D Pitch Simulation Goal Reveal & Scoreboard Sync', () => {
  it('1. keeps goal event keys stable even when a live sub is inserted at the exact same minute before the goal', () => {
    const goal65 = makeGoalEvent({ minute: 65 });
    const before: MatchEvent[] = [
      {
        minute: 46,
        half: 2,
        type: 'kickoff',
        teamId: 'user-club',
        description: '후반 시작',
      },
      goal65,
    ];
    const afterSubAt65: MatchEvent[] = [
      before[0],
      {
        minute: 65,
        half: 2,
        type: 'sub',
        teamId: 'user-club',
        description: '교체',
      },
      goal65,
    ];

    const keyBefore = indexMatchEventsWithStableKeys(before).find(
      (x) => x.ev.type === 'goal',
    )!.key;
    const keyAfter = indexMatchEventsWithStableKeys(afterSubAt65).find(
      (x) => x.ev.type === 'goal',
    )!.key;

    expect(keyAfter).toBe(keyBefore);
  });

  it('2. preserves an active goal highlight across mid-match syncPitchSimConfig when kept, and aborts before reveal if removed (zero phantom GOAL banners)', () => {
    const { starters, oppClub, oppRoster } = buildStartedSquad();
    const goal60 = makeGoalEvent({
      minute: 60,
      scorerId: starters[9]?.id ?? 'scorer-1',
      scorerName: starters[9]?.name ?? '공격수',
    });

    const initialIndexed = indexMatchEventsWithStableKeys([goal60]);
    const homeInput = {
      formation: '4-3-3' as const,
      tactic: 'possession' as const,
      starters,
      managerTraitId: null,
      managerOvr: 82,
    };
    const awayInput = {
      formation: '4-3-3' as const,
      tactic: 'counter' as const,
      starters: oppRoster,
      managerTraitId: null,
      managerOvr: 82,
    };

    // Case A: Goal kept after live sub inserted at 60' -> must reveal with exact key present in updated events
    const simKept = createPitchSimState({
      seed: 'goal-sync-kept',
      homeTeamId: 'user-club',
      awayTeamId: oppClub.id,
      home: homeInput,
      away: awayInput,
      startMinute: 58,
      endMinute: 65,
      half: 2,
      targetHomePossession: 52,
      homeShotsTarget: 10,
      awayShotsTarget: 8,
      homeXgTarget: 1.4,
      awayXgTarget: 0.9,
      homeGoalsSoFar: 0,
      awayGoalsSoFar: 0,
      events: initialIndexed.map(({ key, ev }) => ({ key, event: ev })),
    });

    // Advance until director cue activates (before reveal!)
    for (let i = 0; i < 600 && !simKept.director; i += 1) {
      stepPitchSim(simKept, FIXED_DT);
    }
    expect(simKept.director).not.toBeNull();
    expect(simKept.director!.outcome).toBe('goal');
    expect(simKept.director!.revealed).toBe(false);

    // Hot-sync with a live sub inserted before goal60
    const withSubIndexed = indexMatchEventsWithStableKeys([
      {
        minute: 60,
        half: 2,
        type: 'sub',
        teamId: 'user-club',
        description: '교체',
      },
      goal60,
    ]);
    syncPitchSimConfig(simKept, {
      home: homeInput,
      away: awayInput,
      targetHomePossession: 52,
      homeShotsTarget: 10,
      awayShotsTarget: 8,
      homeXgTarget: 1.4,
      awayXgTarget: 0.9,
      events: withSubIndexed.map(({ key, ev }) => ({ key, event: ev })),
    });

    expect(simKept.director).not.toBeNull();

    // Advance until reveal
    for (let i = 0; i < 1200 && simKept.revealedEventKeys.size === 0; i += 1) {
      stepPitchSim(simKept, FIXED_DT);
    }
    const revealedKeys = Array.from(simKept.revealedEventKeys);
    expect(revealedKeys.length).toBe(1);
    const matchedGoalCount = withSubIndexed.filter(
      ({ ev, key }) => ev.type === 'goal' && revealedKeys.includes(key),
    ).length;
    expect(matchedGoalCount).toBe(1);

    // Case B: If an unrevealed goal is removed from scheduledEvents mid-flight,
    // syncPitchSimConfig must abort the director cue so a phantom GOAL banner NEVER displays.
    const simRemoved = createPitchSimState({
      seed: 'goal-sync-removed',
      homeTeamId: 'user-club',
      awayTeamId: oppClub.id,
      home: homeInput,
      away: awayInput,
      startMinute: 58,
      endMinute: 65,
      half: 2,
      targetHomePossession: 52,
      homeShotsTarget: 10,
      awayShotsTarget: 8,
      homeXgTarget: 1.4,
      awayXgTarget: 0.9,
      homeGoalsSoFar: 0,
      awayGoalsSoFar: 0,
      events: initialIndexed.map(({ key, ev }) => ({ key, event: ev })),
    });
    for (let i = 0; i < 600 && !simRemoved.director; i += 1) {
      stepPitchSim(simRemoved, FIXED_DT);
    }
    expect(simRemoved.director).not.toBeNull();
    expect(simRemoved.director!.revealed).toBe(false);

    syncPitchSimConfig(simRemoved, {
      home: homeInput,
      away: awayInput,
      targetHomePossession: 52,
      homeShotsTarget: 10,
      awayShotsTarget: 8,
      homeXgTarget: 1.4,
      awayXgTarget: 0.9,
      events: [],
    });
    expect(simRemoved.director).toBeNull();
    expect(simRemoved.revealedEventKeys.size).toBe(0);
  });
});
