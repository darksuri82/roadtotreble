import { describe, expect, it } from 'vitest';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import {
  applyClubhouseEncouragement,
  buildCampusNpcsFromGameState,
  buildClubhouseCampusMap,
  CAMPUS_MAP_HEIGHT,
  CAMPUS_MAP_WIDTH,
  canEncourageThisRound,
  commandManagerMoveToPixel,
  createClubhouseWorld,
  findGridPath,
  isTileWalkable,
  normalizeClubhouseState,
  stepClubhouseWorld,
  tileToPixelCenter,
  warpManagerToZone,
} from '../engine/clubhouseMapEngine';
import { ProceduralClubhouseAtlas } from '../engine/clubhousePixelAtlas';
import { createDefaultCondition } from '../engine/conditionEngine';
import {
  createInitialState,
  gameReducer,
  loadSavedGameState,
} from '../store/GameContext';
import type { ClubhouseZoneId } from '../types/clubhouse';
import type { GameState } from '../types/game';
import type { Player } from '../types/player';
import { getRoleFamiliarityKey } from '../types/tactics';

function buildDraftedCareerState(): GameState {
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

describe('v12.16.0: Clubhouse & Training Campus RPG System — Phase 1', () => {
  it('1) Map integrity & A* pathfinding: all 4 zone warps and all facility triggers are reachable from spawn without crossing solid tiles', () => {
    const map = buildClubhouseCampusMap();
    expect(map.width).toBe(CAMPUS_MAP_WIDTH);
    expect(map.height).toBe(CAMPUS_MAP_HEIGHT);
    expect(map.layers.ground.length).toBe(CAMPUS_MAP_HEIGHT);
    expect(map.layers.ground[0].length).toBe(CAMPUS_MAP_WIDTH);
    expect(map.layers.collision.length).toBe(CAMPUS_MAP_HEIGHT);
    expect(map.layers.triggers.length).toBeGreaterThanOrEqual(6);

    // Spawn tile must be walkable
    expect(isTileWalkable(map, map.spawn.tx, map.spawn.ty)).toBe(true);

    // Every zone warp point must be walkable & reachable from spawn
    const zoneIds: ClubhouseZoneId[] = ['office', 'locker', 'pitch', 'academy'];
    for (const zId of zoneIds) {
      const z = map.zones[zId];
      expect(isTileWalkable(map, z.warpTx, z.warpTy)).toBe(true);
      const path = findGridPath(map, map.spawn, { tx: z.warpTx, ty: z.warpTy });
      expect(path.length).toBeGreaterThan(0);
      for (const node of path) {
        expect(isTileWalkable(map, node.tx, node.ty)).toBe(true);
      }
      const last = path[path.length - 1];
      expect(last.tx).toBe(z.warpTx);
      expect(last.ty).toBe(z.warpTy);
    }

    // Every interactive trigger across all 4 zones must have a walkable interact tile reachable via A*
    const seenZones = new Set<ClubhouseZoneId>();
    for (const trig of map.layers.triggers) {
      seenZones.add(trig.zone);
      expect(isTileWalkable(map, trig.interactTx, trig.interactTy)).toBe(true);
      const path = findGridPath(map, map.spawn, {
        tx: trig.interactTx,
        ty: trig.interactTy,
      });
      expect(path.length).toBeGreaterThan(0);
      const last = path[path.length - 1];
      expect(last.tx).toBe(trig.interactTx);
      expect(last.ty).toBe(trig.interactTy);
      // Every step must be 4-directionally adjacent and walkable
      for (let i = 0; i < path.length; i += 1) {
        const cur = path[i];
        expect(isTileWalkable(map, cur.tx, cur.ty)).toBe(true);
        if (i > 0) {
          const prev = path[i - 1];
          const manhattan = Math.abs(cur.tx - prev.tx) + Math.abs(cur.ty - prev.ty);
          expect(manhattan).toBe(1);
        }
      }
    }
    expect(seenZones.size).toBe(4);
  });

  it('2) Dynamic real-squad NPC placement: injured -> medical bed, focused/role -> outdoor pitch, academy youth -> youth pitch, 0 duplicate IDs', () => {
    const base = buildDraftedCareerState();
    const starters = base.starters.filter((p): p is Player => Boolean(p));
    const bench = base.bench.filter((p): p is Player => Boolean(p));
    expect(starters.length).toBe(11);
    expect(bench.length).toBe(5);

    const injuredTarget = starters[2];
    const focusedTarget = starters[5];
    const roleTarget = starters[7];
    const benchUnhappy = bench[0];

    const stateWithRealContext: GameState = {
      ...base,
      playerTactics: {
        ...(base.playerTactics ?? {
          individualRoles: [],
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
        }),
        individualRoles: [{ playerId: roleTarget.id, roleId: 'regista' }],
      },
      season: {
        ...base.season!,
        currentRound: 7,
        focusedDevelopmentPlayerIds: [focusedTarget.id],
        roleFamiliarity: {
          [getRoleFamiliarityKey(roleTarget.id, 'regista')]: 85,
        },
        playerConditions: {
          ...base.season?.playerConditions,
          [injuredTarget.id]: {
            ...createDefaultCondition(),
            morale: -1,
            injury: {
              id: 'inj_test',
              name: '가벼운 발목 염좌',
              severity: 'minor',
              matchesRemaining: 3,
              initialMatches: 3,
              canPlayThrough: true,
              playThroughPenalty: -3,
              recoveryMatchesRemaining: 0,
            },
          },
          [benchUnhappy.id]: {
            ...createDefaultCondition(),
            morale: 0,
            consecutiveBenchMatches: 4,
          },
        },
      },
    };

    const npcs = buildCampusNpcsFromGameState(stateWithRealContext);
    expect(npcs.length).toBeGreaterThanOrEqual(9);

    // Strictly 0 duplicate player IDs across the entire campus
    const ids = npcs.map((n) => n.player.id);
    expect(new Set(ids).size).toBe(ids.length);

    // Injured player placed on medical bed resting slot
    const injNpc = npcs.find((n) => n.player.id === injuredTarget.id);
    expect(injNpc).toBeDefined();
    expect(injNpc?.zone).toBe('locker');
    expect(injNpc?.routine).toBe('medical_rest');
    expect(injNpc?.badgeIcon).toBe('injured');
    expect(injNpc?.dialogue.lines.join(' ')).toContain('3경기');

    // Focused development & role-assigned players placed on outdoor training pitch
    const focNpc = npcs.find((n) => n.player.id === focusedTarget.id);
    const roleNpc = npcs.find((n) => n.player.id === roleTarget.id);
    expect(focNpc).toBeDefined();
    expect(focNpc?.zone).toBe('pitch');
    expect(roleNpc).toBeDefined();
    expect(roleNpc?.zone).toBe('pitch');
    expect(roleNpc?.dialogue.lines.join(' ')).toContain('85%');

    // Academy youth prospects placed in youth academy zone
    const academyYouth = stateWithRealContext.season?.academyYouth ?? [];
    expect(academyYouth.length).toBeGreaterThan(0);
    for (const youth of academyYouth) {
      const yNpc = npcs.find((n) => n.player.id === youth.id);
      expect(yNpc).toBeDefined();
      expect(yNpc?.zone).toBe('academy');
      expect(yNpc?.isAcademyYouth).toBe(true);
    }

    // 2~3 featured `!` dialogue bubbles active for the round
    const exclamationCount = npcs.filter((n) => n.hasExclamation).length;
    expect(exclamationCount).toBeGreaterThanOrEqual(2);
    expect(exclamationCount).toBeLessThanOrEqual(3);
  });

  it('3) Encouragement 1x-per-round hard cap, auto-reset on next round, and max-morale fatigue relief without stat inflation', () => {
    const base = buildDraftedCareerState();
    const target = base.starters.find((p): p is Player => Boolean(p))!;
    const secondTarget = base.starters.find(
      (p): p is Player => Boolean(p && p.id !== target.id),
    )!;

    // Set initial morale to 1 on Round 3
    let st: GameState = {
      ...base,
      season: {
        ...base.season!,
        currentRound: 3,
        playerConditions: {
          ...base.season?.playerConditions,
          [target.id]: { ...createDefaultCondition(), morale: 1 },
          [secondTarget.id]: {
            ...createDefaultCondition(),
            morale: 5,
            consecutiveMatchesPlayed: 4,
          },
        },
      },
    };

    expect(canEncourageThisRound(st.season?.clubhouseState, 3)).toBe(true);

    // 1st encouragement in Round 3 succeeds (+1 morale)
    const first = applyClubhouseEncouragement(st, target.id);
    expect(first.result.applied).toBe(true);
    expect(first.result.rewardType).toBe('morale');
    expect(first.nextState.season?.playerConditions?.[target.id]?.morale).toBe(2);
    expect(first.nextState.season?.clubhouseState?.lastEncouragedRound).toBe(3);
    expect(first.nextState.season?.clubhouseState?.totalEncouragements).toBe(1);
    expect(canEncourageThisRound(first.nextState.season?.clubhouseState, 3)).toBe(
      false,
    );

    // 2nd encouragement in same Round 3 is strictly blocked!
    const blocked = applyClubhouseEncouragement(first.nextState, secondTarget.id);
    expect(blocked.result.applied).toBe(false);
    expect(blocked.result.reason).toBe('already_used_this_round');
    expect(
      blocked.nextState.season?.playerConditions?.[secondTarget.id]
        ?.consecutiveMatchesPlayed,
    ).toBe(4);
    expect(blocked.nextState.season?.clubhouseState?.totalEncouragements).toBe(1);

    // Advance to Round 4 -> encouragement automatically unlocks!
    st = {
      ...first.nextState,
      season: {
        ...first.nextState.season!,
        currentRound: 4,
      },
    };
    expect(canEncourageThisRound(st.season?.clubhouseState, 4)).toBe(true);

    // Encourage max-morale (+5) player via reducer -> relieves fatigue without exceeding morale 5 or inflating OVR
    const ovrBefore = secondTarget.ovr;
    const afterNextRound = gameReducer(st, {
      type: 'CLUBHOUSE_ENCOURAGE_PLAYER',
      payload: { playerId: secondTarget.id },
    });
    expect(afterNextRound.season?.playerConditions?.[secondTarget.id]?.morale).toBe(5);
    expect(
      afterNextRound.season?.playerConditions?.[secondTarget.id]
        ?.consecutiveMatchesPlayed,
    ).toBe(3);
    expect(afterNextRound.season?.clubhouseState?.lastEncouragedRound).toBe(4);
    expect(afterNextRound.season?.clubhouseState?.totalEncouragements).toBe(2);
    const updatedPlayer = afterNextRound.starters.find(
      (p) => p?.id === secondTarget.id,
    );
    expect(updatedPlayer?.ovr).toBe(ovrBefore);
  });

  it('4) Legacy save backward compatibility: saves lacking clubhouseState load safely with defaults, and manager outfit auto-switches indoors/outdoors', () => {
    expect(normalizeClubhouseState(undefined)).toEqual({
      lastEncouragedRound: null,
      lastEncouragedPlayerId: null,
      totalEncouragements: 0,
    });
    expect(normalizeClubhouseState(null)).toEqual({
      lastEncouragedRound: null,
      lastEncouragedPlayerId: null,
      totalEncouragements: 0,
    });

    // Simulate legacy serialized save without season.clubhouseState
    const legacyState = buildDraftedCareerState();
    const legacyWithoutClubhouse: GameState = {
      ...legacyState,
      season: legacyState.season
        ? { ...legacyState.season, clubhouseState: undefined }
        : null,
    };

    const storageMap = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => storageMap.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storageMap.set(k, v);
      },
      removeItem: (k: string) => {
        storageMap.delete(k);
      },
      clear: () => {
        storageMap.clear();
      },
      key: (i: number) => Array.from(storageMap.keys())[i] ?? null,
      get length() {
        return storageMap.size;
      },
    };
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = { localStorage: mockStorage };
    try {
      mockStorage.setItem(
        'football_draft_game_state_v5',
        JSON.stringify(legacyWithoutClubhouse),
      );
      const loaded = loadSavedGameState();
      expect(loaded.season).not.toBeNull();
      expect(loaded.season?.clubhouseState).toEqual({
        lastEncouragedRound: null,
        lastEncouragedPlayerId: null,
        totalEncouragements: 0,
      });
      expect(
        canEncourageThisRound(
          loaded.season?.clubhouseState,
          loaded.season?.currentRound ?? 0,
        ),
      ).toBe(true);
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
    }

    // Verify outdoor outfit auto-switch + A* click movement + headless atlas safety
    const atlas = new ProceduralClubhouseAtlas();
    expect(atlas.sourceKind).toBe('procedural');
    expect(atlas.tileSize).toBe(16);

    const world = createClubhouseWorld(legacyState);
    expect(world.manager.zone).toBe('office');
    expect(world.manager.isOutdoorOutfit).toBe(false);

    warpManagerToZone(world, 'pitch');
    expect(world.manager.zone).toBe('pitch');
    expect(world.manager.isOutdoorOutfit).toBe(true);

    // Click on training cones trigger -> A* path queued & stepping arrives at interaction
    const conesTrig = world.map.layers.triggers.find(
      (t) => t.kind === 'training_cones',
    )!;
    const conesPx = tileToPixelCenter(conesTrig.tx, conesTrig.ty);
    const cmd = commandManagerMoveToPixel(world, conesPx.x, conesPx.y);
    expect(cmd.startedPath || cmd.instantInteraction !== null).toBe(true);

    let triggered = cmd.instantInteraction;
    for (let step = 0; step < 300 && !triggered; step += 1) {
      const res = stepClubhouseWorld(world, { moveX: 0, moveY: 0 }, 0.04);
      if (res.arrivedInteraction) {
        triggered = res.arrivedInteraction;
      }
    }
    expect(triggered).not.toBeNull();
    expect(triggered?.kind).toBe('trigger');
  });
});
