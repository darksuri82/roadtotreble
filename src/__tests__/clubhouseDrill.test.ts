import { describe, expect, it } from 'vitest';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import {
  DRILL_DRIBBLE_ATTACH_RADIUS,
  DRILL_DURATION_SECONDS,
  DRILL_HITSTOP_SECONDS,
  TARGET_GOAL_BOTTOM,
  TARGET_GOAL_TOP,
  TARGET_GOAL_X,
  createClubhouseDrillWorld,
  evaluateDrillGrade,
  getDrillComboMultiplier,
  pickDrillParticipants,
  stepClubhouseDrillWorld,
} from '../engine/clubhouseDrillEngine';
import {
  applyClubhouseDrillResult,
  canClaimDrillReward,
  getDrillCooldownRemaining,
  normalizeClubhouseState,
} from '../engine/clubhouseMapEngine';
import {
  createDefaultCondition,
  createDefaultManagerEventsState,
} from '../engine/conditionEngine';
import {
  createInitialState,
  gameReducer,
  loadSavedGameState,
} from '../store/GameContext';
import type { GameState } from '../types/game';
import type { Player } from '../types/player';
import { getRoleFamiliarityKey } from '../types/tactics';

function buildCareerState(): GameState {
  let st = createInitialState();
  st = gameReducer(st, { type: 'START_NEW_CAREER' });
  st = gameReducer(st, { type: 'PROCEED_TO_MANAGER_ROULETTE' });
  st = gameReducer(st, {
    type: 'SELECT_MANAGER_TRAIT',
    payload: { traitId: MANAGER_TRAIT_LIST[0].id },
  });
  st = gameReducer(st, { type: 'CONFIRM_MANAGER_TRAIT' });
  st = gameReducer(st, { type: 'AUTO_COMPLETE_DRAFT' });
  st = gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
  return st;
}

describe('v12.21.0: Clubhouse Phase 2 — 20s Outdoor Mini Drills (Rondo & Target Cross) & 3-Round Cooldown Non-Inflation Rewards', () => {
  it('1) Rondo & Target drill physics, one-touch bonus, interceptions, mannequin blocks, 20s finish & S/A/B/C grade thresholds', () => {
    const state = buildCareerState();

    // 1A) Grade thresholds & combo multiplier bounds
    expect(evaluateDrillGrade('rondo', 1350)).toBe('S');
    expect(evaluateDrillGrade('rondo', 900)).toBe('A');
    expect(evaluateDrillGrade('rondo', 500)).toBe('B');
    expect(evaluateDrillGrade('rondo', 499)).toBe('C');

    expect(evaluateDrillGrade('target', 1200)).toBe('S');
    expect(evaluateDrillGrade('target', 800)).toBe('A');
    expect(evaluateDrillGrade('target', 450)).toBe('B');
    expect(evaluateDrillGrade('target', 449)).toBe('C');

    expect(getDrillComboMultiplier('rondo', 10)).toBe(2.5);
    expect(getDrillComboMultiplier('target', 10)).toBe(2.0);

    // 1B) Rondo: one-touch target pass scores +100 +50 bonus, triggers hitstop & switches target, defender interception resets combo
    const rondo = createClubhouseDrillWorld('rondo', state, 12345);
    expect(rondo.timeRemaining).toBe(DRILL_DURATION_SECONDS);
    expect(rondo.npcs.filter((n) => n.role === 'teammate').length).toBe(4);
    expect(rondo.npcs.filter((n) => n.role === 'defender' && n.active).length).toBe(1);

    const firstTargetId = rondo.activeTargetNpcId!;
    const targetMate = rondo.npcs.find((n) => n.id === firstTargetId)!;
    // Aim directly at active target teammate & kick immediately (within 0.55s -> one-touch perfect!)
    const dirX = targetMate.x - rondo.manager.x;
    const dirY = targetMate.y - rondo.manager.y;
    const len = Math.hypot(dirX, dirY) || 1;
    rondo.manager.facingX = dirX / len;
    rondo.manager.facingY = dirY / len;
    // Move defender out of the direct line for clean pass test
    const def0 = rondo.npcs.find((n) => n.id === 'rondo_def_0')!;
    def0.x = 120;
    def0.y = 210;

    const kickStep = stepClubhouseDrillWorld(
      rondo,
      { moveX: dirX / len, moveY: dirY / len, kickPressed: true },
      0.016,
    );
    expect(kickStep.hitBall).toBe(true);
    expect(rondo.hitstopTimer).toBe(DRILL_HITSTOP_SECONDS);

    let passScored = false;
    let oneTouchGot = false;
    for (let i = 0; i < 60 && !passScored; i += 1) {
      const res = stepClubhouseDrillWorld(
        rondo,
        { moveX: 0, moveY: 0, kickPressed: false },
        0.02,
      );
      if (res.targetHit === 'rondo') {
        passScored = true;
        oneTouchGot = res.oneTouchPerfect;
      }
    }
    expect(passScored).toBe(true);
    expect(oneTouchGot).toBe(true);
    expect(rondo.score).toBe(150); // 100 base + 50 one-touch bonus
    expect(rondo.combo).toBe(1);
    expect(rondo.activeTargetNpcId).not.toBe(firstTargetId);
    expect(rondo.ball.owner).toBe('teammate_return');

    // Defender interception resets combo to 0 and triggers quick respawn
    rondo.hitstopTimer = 0;
    rondo.respawnTimer = 0;
    rondo.ball.x = def0.x + 2;
    rondo.ball.y = def0.y + 2;
    rondo.ball.z = 2;
    rondo.ball.lastKickedAt = -5;
    const interceptRes = stepClubhouseDrillWorld(
      rondo,
      { moveX: 0, moveY: 0, kickPressed: false },
      0.016,
    );
    expect(interceptRes.missedOrBlocked).toBe(true);
    expect(rondo.combo).toBe(0);
    expect(rondo.respawnTimer).toBeGreaterThan(0);

    // Advance past 10s elapsed -> 2nd pressing defender activates
    let phaseEscalated = false;
    for (let i = 0; i < 240; i += 1) {
      const res = stepClubhouseDrillWorld(
        rondo,
        { moveX: 0, moveY: 0, kickPressed: false },
        0.05,
      );
      if (res.phaseEscalated) phaseEscalated = true;
      if (rondo.phase2Activated) break;
    }
    expect(phaseEscalated).toBe(true);
    expect(rondo.npcs.filter((n) => n.role === 'defender' && n.active).length).toBe(2);

    // 1C) Target Cross & Finish: gold corner target (+200), standard goal (+100), mannequin block resets combo, 20s timer ends cleanly
    const target = createClubhouseDrillWorld('target', state, 54321);
    const mq0 = target.mannequins[0];
    // Move mannequin away so shot hits Gold Corner cleanly
    mq0.y = target.targetZones.goldIsTop ? 190 : 96;
    const goldMidY = (target.targetZones.goldTop + target.targetZones.goldBottom) / 2;
    target.ball.x = TARGET_GOAL_X - 40;
    target.ball.y = goldMidY;
    target.ball.z = 4;
    target.ball.vx = 360;
    target.ball.vy = 0;
    target.ball.vz = 15;
    target.ball.owner = 'manager';
    target.ball.shotResolved = false;

    const prevGoldTop = target.targetZones.goldIsTop;
    let goldScored = false;
    for (let i = 0; i < 20 && !goldScored; i += 1) {
      const res = stepClubhouseDrillWorld(
        target,
        { moveX: 0, moveY: 0, kickPressed: false },
        0.02,
      );
      if (res.targetHit === 'gold_goal') {
        goldScored = true;
      }
    }
    expect(goldScored).toBe(true);
    expect(target.score).toBe(200);
    expect(target.combo).toBe(1);
    expect(target.netRipple.intensity).toBeGreaterThan(0.5);
    expect(target.targetZones.goldIsTop).toBe(!prevGoldTop);

    // Standard goal hit with 2x combo progression (combo 2 -> 1.25x -> 125pt)
    target.hitstopTimer = 0;
    target.respawnTimer = 0;
    const normalMidY =
      (target.targetZones.normalTop + target.targetZones.normalBottom) / 2;
    mq0.y = 96;
    target.ball.x = TARGET_GOAL_X - 30;
    target.ball.y = normalMidY;
    target.ball.z = 3;
    target.ball.vx = 360;
    target.ball.vy = 0;
    target.ball.vz = 10;
    target.ball.owner = 'manager';
    target.ball.shotResolved = false;

    let normalScored = false;
    for (let i = 0; i < 20 && !normalScored; i += 1) {
      const res = stepClubhouseDrillWorld(
        target,
        { moveX: 0, moveY: 0, kickPressed: false },
        0.02,
      );
      if (res.targetHit === 'goal') {
        normalScored = true;
      }
    }
    expect(normalScored).toBe(true);
    expect(target.combo).toBe(2);
    expect(target.score).toBe(325); // 200 + round(100 * 1.25)

    // Mannequin block resets combo
    target.hitstopTimer = 0;
    target.respawnTimer = 0;
    target.ball.x = mq0.x - 4;
    target.ball.y = mq0.y;
    target.ball.z = 6;
    target.ball.vx = 320;
    target.ball.vy = 0;
    target.ball.owner = 'manager';
    target.ball.shotResolved = false;
    const blockRes = stepClubhouseDrillWorld(
      target,
      { moveX: 0, moveY: 0, kickPressed: false },
      0.016,
    );
    expect(blockRes.missedOrBlocked).toBe(true);
    expect(target.combo).toBe(0);
    expect(target.stats.mannequinBlocks).toBe(1);

    // Run remaining 20s timer to clean completion
    let finishedEvent = false;
    for (let i = 0; i < 500 && !target.finished; i += 1) {
      const res = stepClubhouseDrillWorld(
        target,
        { moveX: 0, moveY: 0, kickPressed: false },
        0.05,
      );
      if (res.justFinished) finishedEvent = true;
    }
    expect(target.finished).toBe(true);
    expect(finishedEvent).toBe(true);
    expect(target.timeRemaining).toBe(0);
  });

  it('2) Squad participant extraction excludes injured players and prioritizes focused dev & tactical role players', () => {
    const base = buildCareerState();
    const starters = base.starters.filter((p): p is Player => Boolean(p));
    const bench = base.bench.filter((p): p is Player => Boolean(p));

    const injuredPlayer = starters[1];
    const focusedBenchPlayer = bench[0];
    const roleStarterPlayer = starters[6];

    const configured: GameState = {
      ...base,
      playerTactics: {
        individualRoles: [{ playerId: roleStarterPlayer.id, roleId: 'regista' }],
        focalPoint: null,
        setPieceTakers: {
          penaltyPlayerId: null,
          directFkPlayerId: null,
          cornerFkPlayerId: null,
        },
        substitutionPolicy: {
          frequency: 'balanced',
          priority: 'stamina',
          protectedPlayerIds: [],
        },
      },
      season: {
        ...base.season!,
        focusedDevelopmentPlayerIds: [focusedBenchPlayer.id],
        playerConditions: {
          ...base.season!.playerConditions,
          [injuredPlayer.id]: {
            ...createDefaultCondition(),
            injury: {
              id: 'inj_drill_test',
              name: '햄스트링 2도 파열',
              severity: 'moderate',
              matchesRemaining: 5,
              initialMatches: 5,
              canPlayThrough: false,
              playThroughPenalty: 0,
              recoveryMatchesRemaining: 2,
            },
          },
        },
      },
    };

    const picked = pickDrillParticipants(configured);
    expect(picked.length).toBe(5);
    expect(picked.some((p) => p.id === injuredPlayer.id)).toBe(false);
    expect(picked[0].id).toBe(focusedBenchPlayer.id);
    expect(picked[1].id).toBe(roleStarterPlayer.id);
  });

  it('3) 3-round reward cooldown, C-grade non-consumption, S-grade team morale cap & strict ZERO stat/OVR/potentialCap inflation', () => {
    const base = buildCareerState();
    const starters = base.starters.filter((p): p is Player => Boolean(p));
    const rolePlayer = starters[5];
    const focusPlayer: Player = {
      ...starters[6],
      isLegend: false,
      ovr: 81,
      potentialCap: 86,
      awakening: undefined,
      awakeningSpent: false,
    };
    const fatiguedA = starters[3];
    const fatiguedB = starters[4];

    const nextStarters = base.starters.map((p) =>
      p?.id === focusPlayer.id ? focusPlayer : p,
    );
    const roleKey = getRoleFamiliarityKey(rolePlayer.id, 'mezzala');

    const snapshotPlayerStats = (st: GameState) =>
      [...st.starters, ...st.bench]
        .filter((p): p is Player => Boolean(p))
        .map((p) => ({
          id: p.id,
          ovr: p.ovr,
          att: p.att,
          mid: p.mid,
          def: p.def,
          potentialCap: p.potentialCap,
          attrs: p.attrs ? { ...p.attrs } : undefined,
        }));

    let st: GameState = {
      ...base,
      starters: nextStarters,
      playerTactics: {
        individualRoles: [{ playerId: rolePlayer.id, roleId: 'mezzala' }],
        focalPoint: null,
        setPieceTakers: {
          penaltyPlayerId: null,
          directFkPlayerId: null,
          cornerFkPlayerId: null,
        },
        substitutionPolicy: {
          frequency: 'balanced',
          priority: 'stamina',
          protectedPlayerIds: [],
        },
      },
      season: {
        ...base.season!,
        currentRound: 5,
        focusedDevelopmentPlayerIds: [focusPlayer.id],
        awakeningProgressByPlayerId: { [focusPlayer.id]: 40 },
        roleFamiliarity: { [roleKey]: 80 },
        managerEvents: {
          ...createDefaultManagerEventsState(),
          teamMorale: 4,
        },
        playerConditions: {
          ...base.season!.playerConditions,
          [fatiguedA.id]: {
            ...createDefaultCondition(),
            consecutiveMatchesPlayed: 4,
          },
          [fatiguedB.id]: {
            ...createDefaultCondition(),
            consecutiveMatchesPlayed: 3,
          },
        },
      },
    };

    const beforeStats = snapshotPlayerStats(st);
    const participants = [
      rolePlayer.id,
      focusPlayer.id,
      fatiguedA.id,
      fatiguedB.id,
    ];

    // 3A) C grade does NOT consume cooldown (can retry immediately!)
    const cRes = applyClubhouseDrillResult(st, {
      drillKind: 'rondo',
      score: 320,
      grade: 'C',
      participantIds: participants,
    });
    expect(cRes.result.applied).toBe(false);
    expect(cRes.result.reason).toBe('grade_too_low');
    expect(cRes.nextState.season?.clubhouseState?.lastDrillRewardRound).toBeNull();
    expect(cRes.nextState.season?.clubhouseState?.drillBestScores.rondo).toBe(320);
    expect(cRes.nextState.season?.clubhouseState?.totalDrillsCompleted).toBe(1);
    expect(canClaimDrillReward(cRes.nextState.season?.clubhouseState, 5)).toBe(true);

    // 3B) S grade at round 5 claims full bounded S rewards and starts 3-round cooldown
    st = cRes.nextState;
    const sRes = applyClubhouseDrillResult(st, {
      drillKind: 'rondo',
      score: 1480,
      grade: 'S',
      participantIds: participants,
    });
    expect(sRes.result.applied).toBe(true);
    expect(sRes.nextState.season?.clubhouseState?.lastDrillRewardRound).toBe(5);
    expect(sRes.nextState.season?.clubhouseState?.drillBestScores.rondo).toBe(1480);
    expect(sRes.nextState.season?.clubhouseState?.totalDrillsCompleted).toBe(2);
    expect(sRes.nextState.season?.roleFamiliarity?.[roleKey]).toBe(88); // +8%
    expect(
      sRes.nextState.season?.awakeningProgressByPlayerId?.[focusPlayer.id],
    ).toBe(45); // +5%
    expect(
      sRes.nextState.season?.playerConditions?.[fatiguedA.id]
        ?.consecutiveMatchesPlayed,
    ).toBe(3); // -1
    expect(
      sRes.nextState.season?.playerConditions?.[fatiguedB.id]
        ?.consecutiveMatchesPlayed,
    ).toBe(2); // -1
    expect(sRes.nextState.season?.managerEvents?.teamMorale).toBe(5); // 4 -> 5 capped!

    // Verify ZERO OVR/attrs/potentialCap mutation
    expect(snapshotPlayerStats(sRes.nextState)).toEqual(beforeStats);

    // 3C) Rounds 6 & 7 (+1R, +2R): reward strictly blocked, but best score still updates!
    const atRound6: GameState = {
      ...sRes.nextState,
      season: { ...sRes.nextState.season!, currentRound: 6 },
    };
    expect(canClaimDrillReward(atRound6.season?.clubhouseState, 6)).toBe(false);
    expect(getDrillCooldownRemaining(atRound6.season?.clubhouseState, 6)).toBe(2);
    const cd1 = applyClubhouseDrillResult(atRound6, {
      drillKind: 'target',
      score: 1320,
      grade: 'S',
      participantIds: participants,
    });
    expect(cd1.result.applied).toBe(false);
    expect(cd1.result.reason).toBe('cooldown');
    expect(cd1.nextState.season?.clubhouseState?.drillBestScores.target).toBe(1320);
    expect(cd1.nextState.season?.roleFamiliarity?.[roleKey]).toBe(88); // unchanged
    expect(
      cd1.nextState.season?.awakeningProgressByPlayerId?.[focusPlayer.id],
    ).toBe(45); // unchanged

    const atRound7: GameState = {
      ...cd1.nextState,
      season: { ...cd1.nextState.season!, currentRound: 7 },
    };
    expect(canClaimDrillReward(atRound7.season?.clubhouseState, 7)).toBe(false);
    expect(getDrillCooldownRemaining(atRound7.season?.clubhouseState, 7)).toBe(1);

    // 3D) Exactly 3 rounds later (round 8): reward opens again via reducer & respects teamMorale max cap 5
    const atRound8: GameState = {
      ...atRound7,
      season: { ...atRound7.season!, currentRound: 8 },
    };
    expect(canClaimDrillReward(atRound8.season?.clubhouseState, 8)).toBe(true);
    expect(getDrillCooldownRemaining(atRound8.season?.clubhouseState, 8)).toBe(0);

    const afterReducer = gameReducer(atRound8, {
      type: 'COMPLETE_CLUBHOUSE_DRILL',
      payload: {
        drillKind: 'target',
        score: 1400,
        grade: 'S',
        participantIds: participants,
      },
    });
    expect(afterReducer.season?.clubhouseState?.lastDrillRewardRound).toBe(8);
    expect(afterReducer.season?.clubhouseState?.drillBestScores.target).toBe(1400);
    expect(afterReducer.season?.roleFamiliarity?.[roleKey]).toBe(96); // 88 + 8
    expect(
      afterReducer.season?.awakeningProgressByPlayerId?.[focusPlayer.id],
    ).toBe(50); // 45 + 5
    expect(afterReducer.season?.managerEvents?.teamMorale).toBe(5); // stays capped at 5
    expect(snapshotPlayerStats(afterReducer)).toEqual(beforeStats);

    // Encouraging a player must preserve Phase 2 drill fields intact!
    const afterEncourage = gameReducer(afterReducer, {
      type: 'CLUBHOUSE_ENCOURAGE_PLAYER',
      payload: { playerId: rolePlayer.id },
    });
    expect(afterEncourage.season?.clubhouseState?.lastDrillRewardRound).toBe(8);
    expect(afterEncourage.season?.clubhouseState?.drillBestScores).toEqual({
      rondo: 1480,
      target: 1400,
    });
  });

  it('4) Legacy save backward compatibility cleanly normalizes saves missing Phase 2 drill fields', () => {
    // Phase 1 save shape (has encouragement fields, lacks Phase 2 drill fields)
    const phase1Legacy = normalizeClubhouseState({
      lastEncouragedRound: 4,
      lastEncouragedPlayerId: 'p_123',
      totalEncouragements: 3,
    });
    expect(phase1Legacy).toEqual({
      lastEncouragedRound: 4,
      lastEncouragedPlayerId: 'p_123',
      totalEncouragements: 3,
      lastDrillRewardRound: null,
      drillBestScores: { rondo: 0, target: 0 },
      totalDrillsCompleted: 0,
    });

    // Full localStorage hydration test with Phase 1 clubhouseState missing drill fields
    const base = buildCareerState();
    const legacySaved = {
      ...base,
      season: {
        ...base.season!,
        clubhouseState: {
          lastEncouragedRound: 2,
          lastEncouragedPlayerId: 'legacy_player',
          totalEncouragements: 1,
        },
      },
    };

    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => {
        store.clear();
      },
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() {
        return store.size;
      },
    };
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = { localStorage: mockStorage };
    try {
      mockStorage.setItem(
        'football_draft_game_state_v5',
        JSON.stringify(legacySaved),
      );
      const loaded = loadSavedGameState();
      expect(loaded.season?.clubhouseState).toEqual({
        lastEncouragedRound: 2,
        lastEncouragedPlayerId: 'legacy_player',
        totalEncouragements: 1,
        lastDrillRewardRound: null,
        drillBestScores: { rondo: 0, target: 0 },
        totalDrillsCompleted: 0,
      });
      expect(canClaimDrillReward(loaded.season?.clubhouseState, 2)).toBe(true);
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  });

  it('5) v12.22.0 Magnetic ball capture/attach dribble, rondo wide-cone/stationary pass assist, and target smart goal aiming', () => {
    const state = buildCareerState();

    // (a) Magnet capture within 34px & attach within 20px without bouncing away
    const magWorld = createClubhouseDrillWorld('rondo', state, 123);
    magWorld.elapsed = 1.0;
    magWorld.manager.facingX = 1;
    magWorld.manager.facingY = 0;
    magWorld.ball.owner = 'loose';
    magWorld.ball.lastKickedAt = -10;
    magWorld.ball.attachedToManager = false;
    magWorld.ball.receivedByManagerAt = null;
    magWorld.ball.z = 4;
    magWorld.ball.vx = 0;
    magWorld.ball.vy = 0;
    magWorld.ball.x = magWorld.manager.x + 28; // inside 34px magnet zone
    magWorld.ball.y = magWorld.manager.y + 4;

    for (let i = 0; i < 20; i += 1) {
      stepClubhouseDrillWorld(
        magWorld,
        { moveX: 0, moveY: 0, kickPressed: false },
        1 / 60,
      );
    }
    const attachedDist = Math.hypot(
      magWorld.ball.x - magWorld.manager.x,
      magWorld.ball.y - magWorld.manager.y,
    );
    expect(attachedDist).toBeLessThanOrEqual(DRILL_DRIBBLE_ATTACH_RADIUS);
    expect(magWorld.ball.attachedToManager).toBe(true);
    expect(magWorld.ball.receivedByManagerAt).not.toBeNull();

    // While turning/dribbling vertically, ball stays attached at front foot
    for (let i = 0; i < 10; i += 1) {
      stepClubhouseDrillWorld(
        magWorld,
        { moveX: 0, moveY: -1, kickPressed: false },
        1 / 60,
      );
    }
    expect(magWorld.ball.attachedToManager).toBe(true);

    // (b) Rondo wide-cone (~60 deg, dot >= 0.25) and stationary kick auto-aim toward active target
    const rondoWorld = createClubhouseDrillWorld('rondo', state, 456);
    const activeTarget = rondoWorld.npcs.find(
      (n) => n.id === rondoWorld.activeTargetNpcId,
    )!;
    const dxT = activeTarget.x - rondoWorld.manager.x;
    const dyT = activeTarget.y - rondoWorld.manager.y;
    const tLen = Math.hypot(dxT, dyT) || 1;
    const tx = dxT / tLen;
    const ty = dyT / tLen;
    // Rotate target direction by ~57 deg (cos 1.0rad ≈ 0.54 >= 0.25)
    const ang = 1.0;
    rondoWorld.manager.facingX = tx * Math.cos(ang) - ty * Math.sin(ang);
    rondoWorld.manager.facingY = tx * Math.sin(ang) + ty * Math.cos(ang);
    rondoWorld.ball.x = rondoWorld.manager.x + rondoWorld.manager.facingX * 10;
    rondoWorld.ball.y = rondoWorld.manager.y + rondoWorld.manager.facingY * 10;
    rondoWorld.ball.z = 2;

    const kickWide = stepClubhouseDrillWorld(
      rondoWorld,
      { moveX: 0, moveY: 0, kickPressed: true },
      1 / 60,
    );
    expect(kickWide.hitBall).toBe(true);
    const bLen = Math.hypot(rondoWorld.ball.vx, rondoWorld.ball.vy) || 1;
    const bx = rondoWorld.ball.vx / bLen;
    const by = rondoWorld.ball.vy / bLen;
    const toTargetDot = bx * tx + by * ty;
    expect(toTargetDot).toBeGreaterThan(0.9);

    // (c) Target smart goal aiming for up/down inputs, while strict backward facing does not flip forward
    const aimUp = createClubhouseDrillWorld('target', state, 789);
    aimUp.ball.x = aimUp.manager.x + 12;
    aimUp.ball.y = aimUp.manager.y;
    aimUp.ball.z = 4;
    aimUp.ball.vx = 0;
    aimUp.ball.vy = 0;
    const resUp = stepClubhouseDrillWorld(
      aimUp,
      { moveX: 0, moveY: -1, kickPressed: true },
      1 / 60,
    );
    expect(resUp.hitBall).toBe(true);
    expect(aimUp.ball.vx).toBeGreaterThan(0);
    expect(aimUp.ball.vy).toBeLessThan(0);
    const tGoal = (TARGET_GOAL_X + 10 - aimUp.ball.x) / aimUp.ball.vx;
    const predYUp = aimUp.ball.y + aimUp.ball.vy * tGoal;
    expect(predYUp).toBeGreaterThanOrEqual(TARGET_GOAL_TOP);
    expect(predYUp).toBeLessThanOrEqual(TARGET_GOAL_BOTTOM);

    const aimBack = createClubhouseDrillWorld('target', state, 987);
    aimBack.manager.facingX = -1;
    aimBack.manager.facingY = 0;
    aimBack.ball.x = aimBack.manager.x - 12;
    aimBack.ball.y = aimBack.manager.y;
    aimBack.ball.z = 4;
    aimBack.ball.vx = 0;
    aimBack.ball.vy = 0;
    const resBack = stepClubhouseDrillWorld(
      aimBack,
      { moveX: -1, moveY: 0, kickPressed: true },
      1 / 60,
    );
    expect(resBack.hitBall).toBe(true);
    expect(aimBack.ball.vx).toBeLessThan(0);
  });
});
