import { describe, expect, it } from 'vitest';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import {
  applyClubhouseEncouragement,
  applyPortalTransition,
  buildCampusNpcsFromGameState,
  buildClubhouseSceneBundle,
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
import {
  buildClubhouseConversationPool,
  pickDynamicClubhouseConversation,
} from '../engine/clubhouseDialogueEngine';
import { ProceduralClubhouseAtlas } from '../engine/clubhousePixelAtlas';
import {
  CHAR_SPRITE_H,
  CHAR_SPRITE_W,
  resolveManagerAppearance,
  resolvePlayerNpcAppearance,
} from '../engine/clubhouseCharacterSprites';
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

describe('v12.18.0: Clubhouse & Training Campus RPG System — Side-View Walking, Overlap-Free Doorways & Branching Dynamic Conversations', () => {
  it('1) Both 40x20 scenes (indoor & outdoor) pass map integrity, A* pathfinding, and zero indoor doorway overhead clipping', () => {
    const bundle = buildClubhouseSceneBundle();
    const scenes = [bundle.indoor, bundle.outdoor] as const;

    const seenZones = new Set<ClubhouseZoneId>();
    let totalTriggers = 0;

    // Indoor overhead must never place low beams across walkable doorway rows (ty 8..12 or ty 18..19)
    for (const ov of bundle.indoor.layers.overhead) {
      const touchesHallwayDoor = ov.ty >= 8 && ov.ty <= 12;
      const touchesSouthExit = ov.ty >= 18;
      expect(touchesHallwayDoor).toBe(false);
      expect(touchesSouthExit).toBe(false);
    }

    for (const map of scenes) {
      expect(map.width).toBe(CAMPUS_MAP_WIDTH);
      expect(map.height).toBe(CAMPUS_MAP_HEIGHT);
      expect(map.layers.ground.length).toBe(CAMPUS_MAP_HEIGHT);
      expect(map.layers.ground[0].length).toBe(CAMPUS_MAP_WIDTH);
      expect(map.layers.collision.length).toBe(CAMPUS_MAP_HEIGHT);
      expect(isTileWalkable(map, map.spawn.tx, map.spawn.ty)).toBe(true);

      // Every trigger in this scene must be reachable via A* from scene spawn
      for (const trig of map.layers.triggers) {
        totalTriggers += 1;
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
        for (let i = 0; i < path.length; i += 1) {
          expect(isTileWalkable(map, path[i].tx, path[i].ty)).toBe(true);
          if (i > 0) {
            const dist =
              Math.abs(path[i].tx - path[i - 1].tx) +
              Math.abs(path[i].ty - path[i - 1].ty);
            expect(dist).toBe(1);
          }
        }
      }

      // Every room transition portal must be reachable via A* from scene spawn & land on a walkable tile in dest scene
      expect(map.portals.length).toBe(2);
      for (const portal of map.portals) {
        const portalEntry = { tx: portal.minTx, ty: portal.minTy };
        expect(isTileWalkable(map, portalEntry.tx, portalEntry.ty)).toBe(true);
        const path = findGridPath(map, map.spawn, portalEntry);
        expect(path.length).toBeGreaterThan(0);
        const destMap =
          portal.toScene === 'outdoor' ? bundle.outdoor : bundle.indoor;
        expect(isTileWalkable(destMap, portal.destTx, portal.destTy)).toBe(true);
      }
    }

    // All 4 zone warps walkable in their respective scenes
    for (const zId of ['office', 'locker', 'pitch', 'academy'] as const) {
      const z = bundle.zones[zId];
      const map = z.sceneId === 'outdoor' ? bundle.outdoor : bundle.indoor;
      expect(isTileWalkable(map, z.warpTx, z.warpTy)).toBe(true);
      const path = findGridPath(map, map.spawn, { tx: z.warpTx, ty: z.warpTy });
      expect(path.length).toBeGreaterThan(0);
    }

    expect(totalTriggers).toBe(6);
    expect(seenZones.size).toBe(4);
  });

  it('2) Dynamic squad NPC placement & tier/progress-honest branching interactive conversations (no premature growth bragging, non-repeating picks)', () => {
    const base = buildDraftedCareerState();
    const starters = base.starters.filter((p): p is Player => Boolean(p));
    const bench = base.bench.filter((p): p is Player => Boolean(p));
    expect(starters.length).toBe(11);
    expect(bench.length).toBe(5);

    const injuredTarget = starters[2];
    const focusedTarget: Player = {
      ...starters[5],
      ovr: 79,
      roleDev: undefined,
    };
    const roleTarget: Player = {
      ...starters[7],
      isLegend: false,
      classicEra: undefined,
      formerClubs: ['AC 밀란'],
    };
    const nextStarters = base.starters.map((p) => {
      if (p?.id === focusedTarget.id) return focusedTarget;
      if (p?.id === roleTarget.id) return roleTarget;
      return p;
    });
    const benchUnhappy = bench[0];

    // 2A) Verify 0R (pre-season / no growth yet) focused OVR 79 & academy OVR 75 NEVER brag or claim already-grown stats
    const stateAtRound0: GameState = {
      ...base,
      starters: nextStarters,
      season: {
        ...base.season!,
        currentRound: 0,
        focusedDevelopmentPlayerIds: [focusedTarget.id],
      },
    };
    const npcsAtR0 = buildCampusNpcsFromGameState(stateAtRound0);
    const focAtR0 = npcsAtR0.find((n) => n.player.id === focusedTarget.id)!;
    expect(focAtR0).toBeDefined();
    expect(focAtR0.dialogue.lines.join(' ')).not.toContain('부쩍 높아졌습니다');
    const focPoolR0 = buildClubhouseConversationPool({
      npc: focAtR0,
      state: stateAtRound0,
      weather: 'clear',
      timeOfDay: 'morning',
    });
    const focAllTextR0 = focPoolR0
      .flatMap((s) => [...s.openingLines, ...s.choices.flatMap((c) => c.replyLines)])
      .join(' ');
    expect(focAllTextR0).not.toContain('완성도가 부쩍 높아졌습니다');
    expect(focAllTextR0).not.toContain('누구에게도 지지');

    const academyYouthR0 = npcsAtR0.find((n) => n.isAcademyYouth);
    expect(academyYouthR0).toBeDefined();
    const lowOvrYouthNpc = {
      ...academyYouthR0!,
      player: { ...academyYouthR0!.player, ovr: 75 },
    };
    const youthPoolR0 = buildClubhouseConversationPool({
      npc: lowOvrYouthNpc,
      state: stateAtRound0,
      weather: 'clear',
      timeOfDay: 'morning',
    });
    const youthAllTextR0 = youthPoolR0
      .flatMap((s) => [...s.openingLines, ...s.choices.flatMap((c) => c.replyLines)])
      .join(' ');
    expect(youthAllTextR0).not.toContain('누구에게도 지지');
    expect(youthAllTextR0).not.toContain('부쩍 높아졌습니다');

    // 2B) Mid-season rich context (round 7, real stats, former club, injured, role familiarity)
    const stateWithRealContext: GameState = {
      ...base,
      starters: nextStarters,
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
        allPlayerStats: {
          ...base.season?.allPlayerStats,
          [roleTarget.id]: {
            ...base.season!.allPlayerStats[roleTarget.id],
            appearances: 7,
            goals: 3,
            assists: 4,
            cleanSheets: 2,
            momCount: 2,
            ratingSum: 53.9,
          },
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

    // Strictly 0 duplicate player IDs across both indoor & outdoor scenes
    const ids = npcs.map((n) => n.player.id);
    expect(new Set(ids).size).toBe(ids.length);

    // Injured player -> Indoor Medical Bed
    const injNpc = npcs.find((n) => n.player.id === injuredTarget.id);
    expect(injNpc?.sceneId).toBe('indoor');
    expect(injNpc?.zone).toBe('locker');
    expect(injNpc?.routine).toBe('medical_rest');
    expect(injNpc?.badgeIcon).toBe('injured');
    expect(injNpc?.dialogue.lines.join(' ')).toContain('3경기');

    // Focused & Role-assigned -> Outdoor Training Pitch with rich branching conversation pool
    const focNpc = npcs.find((n) => n.player.id === focusedTarget.id);
    const roleNpc = npcs.find((n) => n.player.id === roleTarget.id);
    expect(focNpc?.sceneId).toBe('outdoor');
    expect(focNpc?.zone).toBe('pitch');
    expect(roleNpc?.sceneId).toBe('outdoor');
    expect(roleNpc?.zone).toBe('pitch');
    expect(roleNpc?.dialogue.lines.join(' ')).toContain('85%');

    const rolePool = buildClubhouseConversationPool({
      npc: roleNpc!,
      state: stateWithRealContext,
      weather: 'rain',
      timeOfDay: 'night',
      nextOpponentName: '아스날',
    });
    expect(rolePool.length).toBeGreaterThanOrEqual(10);
    // Every script must provide >= 2 interactive Manager choices with tailored player replyLines
    for (const script of rolePool) {
      expect(script.openingLines.length).toBeGreaterThanOrEqual(1);
      expect(script.choices.length).toBeGreaterThanOrEqual(2);
      for (const ch of script.choices) {
        expect(ch.label.length).toBeGreaterThan(0);
        expect(ch.toneTag.length).toBeGreaterThan(0);
        expect(ch.replyLines.length).toBeGreaterThanOrEqual(1);
      }
    }
    const allRoleText = rolePool
      .flatMap((s) => [s.topicTag, ...s.openingLines])
      .join(' ');
    expect(allRoleText).toContain('AC 밀란');
    expect(allRoleText).toContain('3골');
    expect(allRoleText).toContain('아스날');
    expect(rolePool.some((s) => s.id.startsWith('life_'))).toBe(true);

    // Consecutive talks with incrementing salt & recent history never repeat back-to-back
    const recent: string[] = [];
    const pickedIds: string[] = [];
    for (let i = 0; i < 6; i += 1) {
      const picked = pickDynamicClubhouseConversation({
        npc: roleNpc!,
        state: stateWithRealContext,
        weather: 'clear',
        timeOfDay: 'morning',
        recentScriptIds: recent,
        salt: i,
      });
      pickedIds.push(picked.id);
      recent.push(picked.id);
    }
    expect(new Set(pickedIds).size).toBe(6);

    // Academy youth -> Outdoor Academy Pitch
    const academyYouth = stateWithRealContext.season?.academyYouth ?? [];
    expect(academyYouth.length).toBeGreaterThan(0);
    for (const youth of academyYouth) {
      const yNpc = npcs.find((n) => n.player.id === youth.id);
      expect(yNpc?.sceneId).toBe('outdoor');
      expect(yNpc?.zone).toBe('academy');
      expect(yNpc?.isAcademyYouth).toBe(true);
    }

    // 2~3 featured `!` dialogue bubbles active
    const exclamationCount = npcs.filter((n) => n.hasExclamation).length;
    expect(exclamationCount).toBeGreaterThanOrEqual(2);
    expect(exclamationCount).toBeLessThanOrEqual(3);

    // 28x36 PixelManagerAvatar chibi sprite dimensions & appearance resolvers
    expect(CHAR_SPRITE_W).toBe(28);
    expect(CHAR_SPRITE_H).toBe(36);
    const mgrIndoor = resolveManagerAppearance({
      avatar: stateWithRealContext.manager.avatar,
      clubPrimary: '#dc2626',
      clubSecondary: '#ffffff',
      isOutdoorTracksuit: false,
    });
    const mgrOutdoor = resolveManagerAppearance({
      avatar: stateWithRealContext.manager.avatar,
      clubPrimary: '#dc2626',
      clubSecondary: '#ffffff',
      isOutdoorTracksuit: true,
    });
    expect(mgrOutdoor.avatarConfig.outfit).toMatch(/tracksuit/);
    expect(mgrIndoor.isPlayerKit).toBe(false);

    // Female skirt outfit preserves skirt silhouette indoors & switches to fitted tracksuit outdoors
    const femaleIndoor = resolveManagerAppearance({
      avatar: {
        gender: 'female',
        skinTone: 'light',
        hairStyle: 'long_wave',
        hairColor: 'silver',
        outfit: 'female_knit_skirt',
      },
      clubPrimary: '#dc2626',
      clubSecondary: '#ffffff',
      isOutdoorTracksuit: false,
    });
    const femaleOutdoor = resolveManagerAppearance({
      avatar: {
        gender: 'female',
        skinTone: 'light',
        hairStyle: 'long_wave',
        hairColor: 'silver',
        outfit: 'female_knit_skirt',
      },
      clubPrimary: '#dc2626',
      clubSecondary: '#ffffff',
      isOutdoorTracksuit: true,
    });
    expect(femaleIndoor.isSkirtOrDress).toBe(true);
    expect(femaleOutdoor.isSkirtOrDress).toBe(false);

    const plyApp = resolvePlayerNpcAppearance({
      player: roleTarget,
      clubPrimary: '#dc2626',
      clubSecondary: '#ffffff',
      roleTag: 'role_assigned',
      isAcademyYouth: false,
    });
    expect(plyApp.isPlayerKit).toBe(true);
  });

  it('3) Encouragement 1x-per-round hard cap, auto-reset on next round, and max-morale fatigue relief without stat inflation', () => {
    const base = buildDraftedCareerState();
    const target = base.starters.find((p): p is Player => Boolean(p))!;
    const secondTarget = base.starters.find(
      (p): p is Player => Boolean(p && p.id !== target.id),
    )!;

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

    const first = applyClubhouseEncouragement(st, target.id);
    expect(first.result.applied).toBe(true);
    expect(first.result.rewardType).toBe('morale');
    expect(first.nextState.season?.playerConditions?.[target.id]?.morale).toBe(2);
    expect(first.nextState.season?.clubhouseState?.lastEncouragedRound).toBe(3);
    expect(canEncourageThisRound(first.nextState.season?.clubhouseState, 3)).toBe(
      false,
    );

    const blocked = applyClubhouseEncouragement(first.nextState, secondTarget.id);
    expect(blocked.result.applied).toBe(false);
    expect(blocked.result.reason).toBe('already_used_this_round');
    expect(blocked.nextState.season?.clubhouseState?.totalEncouragements).toBe(1);

    st = {
      ...first.nextState,
      season: {
        ...first.nextState.season!,
        currentRound: 4,
      },
    };
    expect(canEncourageThisRound(st.season?.clubhouseState, 4)).toBe(true);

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
    expect(
      afterNextRound.starters.find((p) => p?.id === secondTarget.id)?.ovr,
    ).toBe(ovrBefore);
  });

  it('4) Legacy save backward compatibility & seamless portal transition indoor <-> outdoor with automatic tracksuit swap', () => {
    expect(normalizeClubhouseState(undefined)).toEqual({
      lastEncouragedRound: null,
      lastEncouragedPlayerId: null,
      totalEncouragements: 0,
      lastDrillRewardRound: null,
      drillBestScores: { rondo: 0, target: 0 },
      totalDrillsCompleted: 0,
    });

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
        lastDrillRewardRound: null,
        drillBestScores: { rondo: 0, target: 0 },
        totalDrillsCompleted: 0,
      });
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
    }

    const atlas = new ProceduralClubhouseAtlas();
    expect(atlas.sourceKind).toBe('procedural');
    expect(atlas.tileSize).toBe(16);

    // Start in Indoor Office -> walk/transition through south portal -> Outdoor Training Pitch!
    const world = createClubhouseWorld(legacyState);
    expect(world.activeScene).toBe('indoor');
    expect(world.manager.zone).toBe('office');
    expect(world.manager.isOutdoorOutfit).toBe(false);

    const exitPortal = world.map.portals.find((p) => p.id === 'portal_to_pitch')!;
    applyPortalTransition(world, exitPortal);
    expect(world.activeScene).toBe('outdoor');
    expect(world.manager.zone).toBe('pitch');
    expect(world.manager.isOutdoorOutfit).toBe(true);

    // Click on outdoor training cones trigger -> A* reaches interaction cleanly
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

    // Warp back to Indoor Locker -> automatically switches back to indoor outfit
    const warpRes = warpManagerToZone(world, 'locker');
    expect(warpRes.sceneChanged).toBe(true);
    expect(world.activeScene).toBe('indoor');
    expect(world.manager.zone).toBe('locker');
    expect(world.manager.isOutdoorOutfit).toBe(false);
  });
});
