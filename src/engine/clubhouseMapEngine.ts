import { getPlayerAttributes } from './attributeEngine';
import {
  clampMorale,
  createDefaultCondition,
  isPlayerActivelyInjured,
} from './conditionEngine';
import { getYouthScoutReport } from './youthAcademyEngine';
import type {
  ClubhouseDialogueTopic,
  ClubhouseDirection,
  ClubhouseDrillBall,
  ClubhouseEncouragementResult,
  ClubhouseMapData,
  ClubhouseNpcBadgeIcon,
  ClubhouseNpcDialogue,
  ClubhouseNpcEntity,
  ClubhouseNpcRoleTag,
  ClubhousePendingInteraction,
  ClubhousePortal,
  ClubhouseSceneBundle,
  ClubhouseSceneId,
  ClubhouseState,
  ClubhouseTimeOfDay,
  ClubhouseTrigger,
  ClubhouseWeather,
  ClubhouseWorld,
  ClubhouseZoneId,
  ClubhouseZoneRect,
  GridPoint,
  GroundTileId,
  NpcSlotSpec,
  OverheadPlacement,
  PropPlacement,
} from '../types/clubhouse';
import type { GameState } from '../types/game';
import type { Player } from '../types/player';
import {
  getRoleFamiliarityKey,
  PLAYER_ROLE_DEFINITIONS,
  ROLE_FAMILIARITY_INITIAL,
} from '../types/tactics';
import { CLUBHOUSE_TILE_SIZE } from './clubhousePixelAtlas';

export const CAMPUS_MAP_WIDTH = 40;
export const CAMPUS_MAP_HEIGHT = 20;
export const CAMPUS_LOGICAL_WIDTH = CAMPUS_MAP_WIDTH * CLUBHOUSE_TILE_SIZE; // 640 (2:1 widescreen)
export const CAMPUS_LOGICAL_HEIGHT = CAMPUS_MAP_HEIGHT * CLUBHOUSE_TILE_SIZE; // 320

export const DEFAULT_CLUBHOUSE_STATE: ClubhouseState = {
  lastEncouragedRound: null,
  lastEncouragedPlayerId: null,
  totalEncouragements: 0,
};

/** Safe backward-compatible normalizer for old saves without `clubhouseState`. */
export function normalizeClubhouseState(
  raw?: Partial<ClubhouseState> | null,
): ClubhouseState {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_CLUBHOUSE_STATE };
  }
  return {
    lastEncouragedRound:
      typeof raw.lastEncouragedRound === 'number' &&
      Number.isFinite(raw.lastEncouragedRound)
        ? Math.round(raw.lastEncouragedRound)
        : null,
    lastEncouragedPlayerId:
      typeof raw.lastEncouragedPlayerId === 'string' &&
      raw.lastEncouragedPlayerId.length > 0
        ? raw.lastEncouragedPlayerId
        : null,
    totalEncouragements:
      typeof raw.totalEncouragements === 'number' &&
      Number.isFinite(raw.totalEncouragements) &&
      raw.totalEncouragements >= 0
        ? Math.round(raw.totalEncouragements)
        : 0,
  };
}

export function canEncourageThisRound(
  clubhouseState: Partial<ClubhouseState> | undefined | null,
  currentRound: number,
): boolean {
  const norm = normalizeClubhouseState(clubhouseState);
  return norm.lastEncouragedRound !== currentRound;
}

/**
 * Applies the 1x-per-round 1:1 manager encouragement cleanly without stat inflation.
 * - Morale < 5: +1 morale
 * - Morale === 5: mild fatigue/rust relief (consecutiveMatchesPlayed -1 or recoveryMatchesRemaining -1)
 * - Academy youth: motivation boost & round usage without inflating hidden caps
 */
export function applyClubhouseEncouragement(
  state: GameState,
  playerId: string,
): { nextState: GameState; result: ClubhouseEncouragementResult } {
  const season = state.season;
  if (!season) {
    return { nextState: state, result: { applied: false, reason: 'no_season' } };
  }
  const currentRound = season.currentRound;
  const prevClubhouse = normalizeClubhouseState(season.clubhouseState);
  if (!canEncourageThisRound(prevClubhouse, currentRound)) {
    return {
      nextState: state,
      result: { applied: false, reason: 'already_used_this_round' },
    };
  }

  const allSquad = [...state.starters, ...state.bench].filter(
    (p): p is Player => Boolean(p),
  );
  const squadPlayer = allSquad.find((p) => p.id === playerId);
  const academyPlayer = (season.academyYouth ?? []).find(
    (p) => p.id === playerId,
  );

  if (!squadPlayer && !academyPlayer) {
    return {
      nextState: state,
      result: { applied: false, reason: 'player_not_found' },
    };
  }

  const nextClubhouse: ClubhouseState = {
    lastEncouragedRound: currentRound,
    lastEncouragedPlayerId: playerId,
    totalEncouragements: prevClubhouse.totalEncouragements + 1,
  };

  if (!squadPlayer && academyPlayer) {
    return {
      nextState: {
        ...state,
        season: {
          ...season,
          clubhouseState: nextClubhouse,
        },
      },
      result: {
        applied: true,
        rewardType: 'academy_motivation',
        rewardLabel: '유스 사기 고취 · 훈련 집중도 상승',
      },
    };
  }

  const condMap = { ...season.playerConditions };
  const prevCond = condMap[playerId] ?? createDefaultCondition();
  const moraleBefore = prevCond.morale;

  if (moraleBefore < 5) {
    const moraleAfter = clampMorale(moraleBefore + 1);
    condMap[playerId] = {
      ...prevCond,
      morale: moraleAfter,
    };
    return {
      nextState: {
        ...state,
        season: {
          ...season,
          playerConditions: condMap,
          clubhouseState: nextClubhouse,
        },
      },
      result: {
        applied: true,
        rewardType: 'morale',
        rewardLabel: '사기 +1',
        moraleBefore,
        moraleAfter,
      },
    };
  }

  const nextCond = { ...prevCond };
  let rewardLabel = '최고 사기 유지 · 컨디션 안정';
  if (nextCond.consecutiveMatchesPlayed > 0) {
    nextCond.consecutiveMatchesPlayed = Math.max(
      0,
      nextCond.consecutiveMatchesPlayed - 1,
    );
    rewardLabel = '체력·컨디션 회복 (연전 피로 완화)';
  } else if (
    nextCond.injury &&
    nextCond.injury.matchesRemaining === 0 &&
    nextCond.injury.recoveryMatchesRemaining > 0
  ) {
    nextCond.injury = {
      ...nextCond.injury,
      recoveryMatchesRemaining: Math.max(
        0,
        nextCond.injury.recoveryMatchesRemaining - 1,
      ),
    };
    rewardLabel = '복귀 컨디션 회복 (-1경기)';
  } else if (nextCond.recentGoalDrought > 0) {
    nextCond.recentGoalDrought = Math.max(0, nextCond.recentGoalDrought - 1);
    rewardLabel = '컨디션 안정 (득점 부담 완화)';
  } else if (nextCond.consecutiveBenchMatches > 0) {
    nextCond.consecutiveBenchMatches = Math.max(
      0,
      nextCond.consecutiveBenchMatches - 1,
    );
    rewardLabel = '벤치 컨디션 안정화';
  }
  condMap[playerId] = nextCond;

  return {
    nextState: {
      ...state,
      season: {
        ...season,
        playerConditions: condMap,
        clubhouseState: nextClubhouse,
      },
    },
    result: {
      applied: true,
      rewardType: 'condition',
      rewardLabel,
      moraleBefore,
      moraleAfter: moraleBefore,
    },
  };
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function tileToPixelCenter(
  tx: number,
  ty: number,
): { x: number; y: number } {
  return {
    x: tx * CLUBHOUSE_TILE_SIZE + CLUBHOUSE_TILE_SIZE / 2,
    y: ty * CLUBHOUSE_TILE_SIZE + CLUBHOUSE_TILE_SIZE - 2,
  };
}

export function pixelToTile(x: number, y: number): GridPoint {
  return {
    tx: Math.max(
      0,
      Math.min(CAMPUS_MAP_WIDTH - 1, Math.floor(x / CLUBHOUSE_TILE_SIZE)),
    ),
    ty: Math.max(
      0,
      Math.min(CAMPUS_MAP_HEIGHT - 1, Math.floor(y / CLUBHOUSE_TILE_SIZE)),
    ),
  };
}

let cachedSceneBundle: ClubhouseSceneBundle | null = null;

function createSharedZones(): Record<ClubhouseZoneId, ClubhouseZoneRect> {
  return {
    office: {
      id: 'office',
      sceneId: 'indoor',
      name: '감독실 · 전술실',
      shortName: '감독실',
      minTx: 1,
      maxTx: 20,
      minTy: 1,
      maxTy: 19,
      warpTx: 10,
      warpTy: 13,
      isOutdoor: false,
    },
    locker: {
      id: 'locker',
      sceneId: 'indoor',
      name: '라커룸 · 메디컬',
      shortName: '라커룸',
      minTx: 21,
      maxTx: 38,
      minTy: 1,
      maxTy: 19,
      warpTx: 25,
      warpTy: 12,
      isOutdoor: false,
    },
    pitch: {
      id: 'pitch',
      sceneId: 'outdoor',
      name: '야외 훈련장',
      shortName: '훈련장',
      minTx: 1,
      maxTx: 21,
      minTy: 3,
      maxTy: 18,
      warpTx: 9,
      warpTy: 5,
      isOutdoor: true,
    },
    academy: {
      id: 'academy',
      sceneId: 'outdoor',
      name: '유스 아카데미 구장',
      shortName: '유스 구장',
      minTx: 22,
      maxTx: 38,
      minTy: 3,
      maxTy: 18,
      warpTx: 26,
      warpTy: 5,
      isOutdoor: true,
    },
  };
}

function buildIndoorSceneMap(
  zones: Record<ClubhouseZoneId, ClubhouseZoneRect>,
): ClubhouseMapData {
  const W = CAMPUS_MAP_WIDTH;
  const H = CAMPUS_MAP_HEIGHT;
  const ground: GroundTileId[][] = Array.from({ length: H }, () =>
    Array.from({ length: W }, () => 'void' as GroundTileId),
  );
  const collision: boolean[][] = Array.from({ length: H }, () =>
    Array.from({ length: W }, () => false),
  );

  const setTile = (
    tx: number,
    ty: number,
    tile: GroundTileId,
    solid: boolean,
  ) => {
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return;
    ground[ty][tx] = tile;
    collision[ty][tx] = solid;
  };

  const carpetRect = { minTx: 6, maxTx: 14, minTy: 7, maxTy: 13 };

  for (let ty = 0; ty < H; ty += 1) {
    for (let tx = 0; tx < W; tx += 1) {
      if (ty === 0 || tx === 0 || tx === W - 1) {
        setTile(tx, ty, 'wall_top', true);
      } else if (ty === 1) {
        const isWin =
          tx === 7 ||
          tx === 8 ||
          tx === 15 ||
          tx === 16 ||
          tx === 33 ||
          tx === 36;
        setTile(tx, ty, isWin ? 'wall_window' : 'wall_face', true);
      } else if (ty === H - 1) {
        setTile(tx, ty, 'wall_top', true);
      } else if (tx < 20) {
        const inRug =
          tx >= carpetRect.minTx &&
          tx <= carpetRect.maxTx &&
          ty >= carpetRect.minTy &&
          ty <= carpetRect.maxTy;
        setTile(tx, ty, inRug ? 'oak_rug' : 'oak_floor', false);
      } else if (tx === 20) {
        setTile(tx, ty, 'wall_top', true);
      } else if (tx <= 31) {
        setTile(
          tx,
          ty,
          ty === 11 ? 'locker_runner' : 'locker_rubber',
          false,
        );
      } else if (tx === 32) {
        setTile(tx, ty, 'glass_partition', true);
      } else {
        setTile(tx, ty, 'medical_tile', false);
      }
    }
  }

  // Wide 5-tile stone archway Office <-> Locker Room (tx=20, ty=8..12)
  for (let ty = 8; ty <= 12; ty += 1) {
    setTile(20, ty, 'corridor_stone', false);
  }
  // Wide 5-tile open clinic entry Locker <-> Medical (tx=32, ty=8..12)
  for (let ty = 8; ty <= 12; ty += 1) {
    setTile(32, ty, 'corridor_stone', false);
  }
  // Wide south glass exit portals (ty=18..19) -> Outdoor Training Grounds
  for (const tx of [8, 9, 10, 11, 25, 26, 27, 28]) {
    setTile(tx, 18, 'wall_door', false);
    setTile(tx, 19, 'wall_door', false);
  }

  const props: PropPlacement[] = [];
  const addProp = (
    id: string,
    kind: PropPlacement['kind'],
    tx: number,
    ty: number,
    wTiles: number,
    hTiles: number,
    solid: boolean,
    zone: ClubhouseZoneId,
  ) => {
    props.push({
      id,
      kind,
      tx,
      ty,
      wTiles,
      hTiles,
      footY: (ty + hTiles) * CLUBHOUSE_TILE_SIZE,
      solid,
      zone,
    });
    if (solid) {
      for (let py = ty; py < ty + hTiles; py += 1) {
        for (let px = tx; px < tx + wTiles; px += 1) {
          if (py >= 0 && py < H && px >= 0 && px < W) {
            collision[py][px] = true;
          }
        }
      }
    }
  };

  // Office luxury furnishings
  addProp('prop_whiteboard', 'tactical_whiteboard', 2, 1, 4, 2, true, 'office');
  addProp('prop_trophy_cabinet', 'trophy_cabinet', 10, 1, 4, 2, true, 'office');
  addProp('prop_club_banner', 'club_banner', 18, 1, 1, 1, true, 'office');
  addProp('prop_bookshelf', 'bookshelf', 1, 4, 2, 2, true, 'office');
  addProp('prop_manager_desk', 'manager_desk', 8, 9, 4, 2, true, 'office');
  addProp('prop_lounge_sofa', 'lounge_sofa', 2, 14, 3, 1, true, 'office');
  addProp('prop_coffee_table', 'coffee_table', 2, 16, 2, 1, true, 'office');
  addProp('prop_office_plant_1', 'potted_plant', 1, 17, 1, 1, true, 'office');
  addProp('prop_office_plant_2', 'potted_plant', 18, 3, 1, 1, true, 'office');
  addProp('prop_office_plant_3', 'potted_plant', 18, 17, 1, 1, true, 'office');

  // Locker & Medical furnishings
  addProp('prop_locker_1', 'locker_bank', 22, 1, 3, 2, true, 'locker');
  addProp('prop_locker_2', 'locker_bank', 26, 1, 3, 2, true, 'locker');
  addProp('prop_tactics_tv', 'tactics_tv', 30, 1, 2, 1, true, 'locker');
  addProp('prop_water_cooler', 'water_cooler', 21, 3, 1, 1, true, 'locker');
  addProp('prop_locker_bench_1', 'locker_bench', 22, 8, 3, 1, true, 'locker');
  addProp('prop_locker_bench_2', 'locker_bench', 27, 8, 3, 1, true, 'locker');
  addProp('prop_first_aid', 'first_aid_cabinet', 35, 1, 1, 1, true, 'locker');
  addProp('prop_med_bed_1', 'medical_bed', 35, 4, 2, 1, true, 'locker');
  addProp('prop_ice_bath', 'ice_bath_tub', 35, 9, 2, 1, true, 'locker');
  addProp('prop_med_bed_2', 'medical_bed', 35, 14, 2, 1, true, 'locker');
  addProp('prop_med_plant', 'potted_plant', 38, 2, 1, 1, true, 'locker');

  const overhead: OverheadPlacement[] = [
    { id: 'ov_arch_hall', kind: 'door_arch', tx: 20, ty: 8, wTiles: 1, hTiles: 1, zone: 'office' },
    { id: 'ov_arch_med', kind: 'door_arch', tx: 32, ty: 8, wTiles: 1, hTiles: 1, zone: 'locker' },
    { id: 'ov_exit_pitch', kind: 'door_arch', tx: 8, ty: 18, wTiles: 4, hTiles: 1, zone: 'office' },
    { id: 'ov_exit_acad', kind: 'door_arch', tx: 25, ty: 18, wTiles: 4, hTiles: 1, zone: 'locker' },
  ];

  const triggers: ClubhouseTrigger[] = [
    {
      id: 'trig_whiteboard',
      kind: 'whiteboard',
      sceneId: 'indoor',
      zone: 'office',
      tx: 4,
      ty: 2,
      interactTx: 4,
      interactTy: 4,
      label: '전술 화이트보드',
      subtitle: '포메이션 · 개별 역할 · 조직력 현황',
    },
    {
      id: 'trig_trophy_cabinet',
      kind: 'trophy_cabinet',
      sceneId: 'indoor',
      zone: 'office',
      tx: 12,
      ty: 2,
      interactTx: 12,
      interactTy: 4,
      label: '구단 트로피 진열장',
      subtitle: '획득한 우승 트로피 · 개인 수상 기록',
    },
    {
      id: 'trig_manager_desk',
      kind: 'manager_desk',
      sceneId: 'indoor',
      zone: 'office',
      tx: 10,
      ty: 10,
      interactTx: 10,
      interactTy: 12,
      label: '감독 집무실 책상',
      subtitle: '다음 경기 브리핑 · 구단 현황 요약',
    },
    {
      id: 'trig_medical_station',
      kind: 'medical_station',
      sceneId: 'indoor',
      zone: 'locker',
      tx: 35,
      ty: 4,
      interactTx: 34,
      interactTy: 6,
      label: '메디컬 리햅 스테이션',
      subtitle: '부상자 치료 현황 · 복귀 일정 점검',
    },
  ];

  const portals: ClubhousePortal[] = [
    {
      id: 'portal_to_pitch',
      fromScene: 'indoor',
      toScene: 'outdoor',
      minTx: 8,
      maxTx: 11,
      minTy: 18,
      maxTy: 19,
      centerTx: 9.5,
      centerTy: 18.2,
      destTx: 9,
      destTy: 5,
      destDir: 'down',
      label: '야외 훈련장',
      arrow: 'down',
    },
    {
      id: 'portal_to_academy',
      fromScene: 'indoor',
      toScene: 'outdoor',
      minTx: 25,
      maxTx: 28,
      minTy: 18,
      maxTy: 19,
      centerTx: 26.5,
      centerTy: 18.2,
      destTx: 26,
      destTy: 5,
      destDir: 'down',
      label: '유스 구장',
      arrow: 'down',
    },
  ];

  const npcSlots: ClubhouseMapData['npcSlots'] = {
    medical: [
      { id: 'med_bed_1', sceneId: 'indoor', zone: 'locker', tx: 35, ty: 4, dir: 'down', routine: 'medical_rest' },
      { id: 'med_bed_2', sceneId: 'indoor', zone: 'locker', tx: 35, ty: 14, dir: 'down', routine: 'medical_rest' },
      { id: 'med_chair_3', sceneId: 'indoor', zone: 'locker', tx: 34, ty: 16, dir: 'left', routine: 'bench_sit' },
    ],
    locker: [
      { id: 'lock_bench_1', sceneId: 'indoor', zone: 'locker', tx: 23, ty: 9, dir: 'down', routine: 'bench_sit' },
      { id: 'lock_bench_2', sceneId: 'indoor', zone: 'locker', tx: 28, ty: 9, dir: 'down', routine: 'bench_sit' },
      {
        id: 'lock_wander_1',
        sceneId: 'indoor',
        zone: 'locker',
        tx: 22,
        ty: 5,
        dir: 'down',
        routine: 'locker_wander',
        patrolBounds: { minTx: 21, maxTx: 25, minTy: 4, maxTy: 6 },
      },
      {
        id: 'lock_wander_2',
        sceneId: 'indoor',
        zone: 'locker',
        tx: 28,
        ty: 5,
        dir: 'down',
        routine: 'locker_wander',
        patrolBounds: { minTx: 26, maxTx: 30, minTy: 4, maxTy: 6 },
      },
      {
        id: 'lock_wander_3',
        sceneId: 'indoor',
        zone: 'locker',
        tx: 23,
        ty: 14,
        dir: 'right',
        routine: 'locker_wander',
        patrolBounds: { minTx: 21, maxTx: 25, minTy: 13, maxTy: 15 },
      },
      {
        id: 'lock_wander_4',
        sceneId: 'indoor',
        zone: 'locker',
        tx: 29,
        ty: 14,
        dir: 'left',
        routine: 'locker_wander',
        patrolBounds: { minTx: 27, maxTx: 31, minTy: 13, maxTy: 15 },
      },
    ],
    pitch: [],
    academy: [],
  };

  return {
    sceneId: 'indoor',
    width: W,
    height: H,
    tileSize: CLUBHOUSE_TILE_SIZE,
    spawn: { tx: 10, ty: 13 },
    zones,
    portals,
    carpetRect,
    layers: {
      ground,
      props,
      overhead,
      collision,
      triggers,
    },
    npcSlots,
  };
}

function buildOutdoorSceneMap(
  zones: Record<ClubhouseZoneId, ClubhouseZoneRect>,
): ClubhouseMapData {
  const W = CAMPUS_MAP_WIDTH;
  const H = CAMPUS_MAP_HEIGHT;
  const ground: GroundTileId[][] = Array.from({ length: H }, () =>
    Array.from({ length: W }, () => 'void' as GroundTileId),
  );
  const collision: boolean[][] = Array.from({ length: H }, () =>
    Array.from({ length: W }, () => false),
  );

  const setTile = (
    tx: number,
    ty: number,
    tile: GroundTileId,
    solid: boolean,
  ) => {
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return;
    ground[ty][tx] = tile;
    collision[ty][tx] = solid;
  };

  // 1) North clubhouse south facade (ty 0..3)
  for (let ty = 0; ty <= 3; ty += 1) {
    for (let tx = 0; tx < W; tx += 1) {
      if (ty <= 1) {
        setTile(tx, ty, 'exterior_roof', true);
      } else if (ty === 2) {
        const isWin =
          tx === 4 ||
          tx === 5 ||
          tx === 14 ||
          tx === 15 ||
          tx === 21 ||
          tx === 22 ||
          tx === 32 ||
          tx === 33;
        setTile(tx, ty, isWin ? 'exterior_window' : 'exterior_wall', true);
      } else {
        const isDoor =
          (tx >= 8 && tx <= 11) || (tx >= 25 && tx <= 28);
        setTile(tx, ty, isDoor ? 'exterior_door' : 'exterior_wall', !isDoor);
      }
    }
  }

  // 2) Outdoor training pitches & stone promenade (ty 4..19)
  for (let ty = 4; ty < H; ty += 1) {
    for (let tx = 0; tx < W; tx += 1) {
      if (tx === 0 || tx === W - 1 || ty === H - 1) {
        setTile(
          tx,
          ty,
          ty === H - 1 && tx > 2 && tx < W - 3 && tx % 3 !== 0
            ? 'fence_h'
            : 'hedge',
          true,
        );
        continue;
      }
      if (ty === 4 || tx === 21) {
        setTile(tx, ty, 'gravel_path', false);
        continue;
      }
      if (tx <= 20) {
        const light = Math.floor(tx / 2) % 2 === 0;
        let tile: GroundTileId = light ? 'grass_light' : 'grass_dark';
        if (tx === 3 && ty === 6) tile = 'grass_line_tl';
        else if (tx === 18 && ty === 6) tile = 'grass_line_tr';
        else if (tx === 3 && ty === 17) tile = 'grass_line_bl';
        else if (tx === 18 && ty === 17) tile = 'grass_line_br';
        else if ((ty === 6 || ty === 17) && tx > 3 && tx < 18)
          tile = 'grass_line_h';
        else if ((tx === 3 || tx === 18) && ty > 6 && ty < 17)
          tile = 'grass_line_v';
        else if (tx === 10 && ty > 6 && ty < 17)
          tile = ty === 11 ? 'grass_spot' : 'grass_line_v';
        setTile(tx, ty, tile, false);
      } else {
        const light = Math.floor((tx - 22) / 2) % 2 === 0;
        let tile: GroundTileId = light ? 'academy_light' : 'academy_dark';
        if (tx === 23 && ty === 7) tile = 'grass_line_tl';
        else if (tx === 36 && ty === 7) tile = 'grass_line_tr';
        else if (tx === 23 && ty === 17) tile = 'grass_line_bl';
        else if (tx === 36 && ty === 17) tile = 'grass_line_br';
        else if ((ty === 7 || ty === 17) && tx > 23 && tx < 36)
          tile = 'grass_line_h';
        else if ((tx === 23 || tx === 36) && ty > 7 && ty < 17)
          tile = 'grass_line_v';
        setTile(tx, ty, tile, false);
      }
    }
  }

  const props: PropPlacement[] = [];
  const addProp = (
    id: string,
    kind: PropPlacement['kind'],
    tx: number,
    ty: number,
    wTiles: number,
    hTiles: number,
    solid: boolean,
    zone: ClubhouseZoneId,
  ) => {
    props.push({
      id,
      kind,
      tx,
      ty,
      wTiles,
      hTiles,
      footY: (ty + hTiles) * CLUBHOUSE_TILE_SIZE,
      solid,
      zone,
    });
    if (solid) {
      for (let py = ty; py < ty + hTiles; py += 1) {
        for (let px = tx; px < tx + wTiles; px += 1) {
          if (py >= 0 && py < H && px >= 0 && px < W) {
            collision[py][px] = true;
          }
        }
      }
    }
  };

  // Courtyard & floodlight masts
  addProp('prop_flood_1', 'floodlight_base', 1, 4, 1, 1, true, 'pitch');
  addProp('prop_flood_2', 'floodlight_base', 20, 4, 1, 1, true, 'pitch');
  addProp('prop_flood_3', 'floodlight_base', 38, 4, 1, 1, true, 'academy');
  addProp('prop_bench_ext_1', 'outdoor_bench', 14, 4, 2, 1, true, 'pitch');
  addProp('prop_bench_ext_2', 'outdoor_bench', 31, 4, 2, 1, true, 'academy');
  addProp('prop_tree_1', 'tree_trunk', 21, 5, 1, 1, true, 'academy');
  addProp('prop_tree_2', 'tree_trunk', 21, 17, 1, 1, true, 'academy');

  // Main Training Pitch props
  addProp('prop_ball_rack_main', 'ball_rack', 3, 5, 1, 1, true, 'pitch');
  addProp('prop_training_cones', 'training_cones', 7, 7, 2, 1, true, 'pitch');
  addProp('prop_mannequin_1', 'training_mannequin', 15, 7, 1, 1, true, 'pitch');
  addProp('prop_goal_main_l', 'mini_goal_left', 2, 10, 1, 3, true, 'pitch');
  addProp('prop_goal_main_r', 'mini_goal_right', 19, 10, 1, 3, true, 'pitch');

  // Youth Academy Pitch props (keep tx 25..28 entrance below locker door completely open!)
  addProp('prop_scout_desk', 'scout_desk', 23, 5, 2, 2, true, 'academy');
  addProp('prop_notice_board', 'notice_board', 29, 5, 2, 1, true, 'academy');
  addProp('prop_ball_rack_youth', 'ball_rack', 31, 5, 1, 1, true, 'academy');
  addProp('prop_cones_youth', 'training_cones', 33, 7, 2, 1, true, 'academy');
  addProp('prop_goal_youth_r', 'mini_goal_right', 37, 10, 1, 3, true, 'academy');

  const overhead: OverheadPlacement[] = [
    { id: 'ov_flood_1', kind: 'floodlight_head', tx: 1, ty: 2, wTiles: 1, hTiles: 1, zone: 'pitch' },
    { id: 'ov_flood_2', kind: 'floodlight_head', tx: 20, ty: 2, wTiles: 1, hTiles: 1, zone: 'pitch' },
    { id: 'ov_flood_3', kind: 'floodlight_head', tx: 38, ty: 2, wTiles: 1, hTiles: 1, zone: 'academy' },
    { id: 'ov_tree_1', kind: 'tree_canopy', tx: 20, ty: 3, wTiles: 2, hTiles: 2, zone: 'academy' },
    { id: 'ov_tree_2', kind: 'tree_canopy', tx: 20, ty: 15, wTiles: 2, hTiles: 2, zone: 'academy' },
  ];

  const triggers: ClubhouseTrigger[] = [
    {
      id: 'trig_training_cones',
      kind: 'training_cones',
      sceneId: 'outdoor',
      zone: 'pitch',
      tx: 7,
      ty: 7,
      interactTx: 8,
      interactTy: 8,
      label: '야외 훈련 코치 콘',
      subtitle: '집중 육성 · 역할 훈련 현황 (Phase 2 드릴 예정)',
    },
    {
      id: 'trig_scout_desk',
      kind: 'scout_desk',
      sceneId: 'outdoor',
      zone: 'academy',
      tx: 23,
      ty: 6,
      interactTx: 24,
      interactTy: 8,
      label: '유스 스카우트 데스크',
      subtitle: '성골 유스 원석 리포트 · 육성 현황',
    },
  ];

  const portals: ClubhousePortal[] = [
    {
      id: 'portal_to_office',
      fromScene: 'outdoor',
      toScene: 'indoor',
      minTx: 8,
      maxTx: 11,
      minTy: 3,
      maxTy: 3,
      centerTx: 9.5,
      centerTy: 3.3,
      destTx: 9,
      destTy: 16,
      destDir: 'up',
      label: '본관 감독실',
      arrow: 'up',
    },
    {
      id: 'portal_to_locker',
      fromScene: 'outdoor',
      toScene: 'indoor',
      minTx: 25,
      maxTx: 28,
      minTy: 3,
      maxTy: 3,
      centerTx: 26.5,
      centerTy: 3.3,
      destTx: 26,
      destTy: 16,
      destDir: 'up',
      label: '본관 라커룸',
      arrow: 'up',
    },
  ];

  const npcSlots: ClubhouseMapData['npcSlots'] = {
    medical: [],
    locker: [],
    pitch: [
      {
        id: 'pitch_pass_a1',
        sceneId: 'outdoor',
        zone: 'pitch',
        tx: 6,
        ty: 11,
        dir: 'right',
        routine: 'pitch_pass',
        partnerSlotId: 'pitch_pass_a2',
      },
      {
        id: 'pitch_pass_a2',
        sceneId: 'outdoor',
        zone: 'pitch',
        tx: 14,
        ty: 11,
        dir: 'left',
        routine: 'pitch_pass',
        partnerSlotId: 'pitch_pass_a1',
      },
      {
        id: 'pitch_pass_b1',
        sceneId: 'outdoor',
        zone: 'pitch',
        tx: 7,
        ty: 15,
        dir: 'right',
        routine: 'pitch_pass',
        partnerSlotId: 'pitch_pass_b2',
      },
      {
        id: 'pitch_pass_b2',
        sceneId: 'outdoor',
        zone: 'pitch',
        tx: 15,
        ty: 15,
        dir: 'left',
        routine: 'pitch_pass',
        partnerSlotId: 'pitch_pass_b1',
      },
      {
        id: 'pitch_drib_1',
        sceneId: 'outdoor',
        zone: 'pitch',
        tx: 15,
        ty: 9,
        dir: 'down',
        routine: 'pitch_dribble',
        patrolBounds: { minTx: 13, maxTx: 17, minTy: 8, maxTy: 10 },
      },
      {
        id: 'pitch_drib_2',
        sceneId: 'outdoor',
        zone: 'pitch',
        tx: 5,
        ty: 14,
        dir: 'up',
        routine: 'pitch_dribble',
        patrolBounds: { minTx: 4, maxTx: 7, minTy: 13, maxTy: 16 },
      },
    ],
    academy: [
      {
        id: 'acad_pass_1',
        sceneId: 'outdoor',
        zone: 'academy',
        tx: 26,
        ty: 11,
        dir: 'right',
        routine: 'academy_drill',
        partnerSlotId: 'acad_pass_2',
      },
      {
        id: 'acad_pass_2',
        sceneId: 'outdoor',
        zone: 'academy',
        tx: 33,
        ty: 11,
        dir: 'left',
        routine: 'academy_drill',
        partnerSlotId: 'acad_pass_1',
      },
      {
        id: 'acad_drib_3',
        sceneId: 'outdoor',
        zone: 'academy',
        tx: 29,
        ty: 15,
        dir: 'up',
        routine: 'academy_drill',
        patrolBounds: { minTx: 25, maxTx: 34, minTy: 14, maxTy: 16 },
      },
    ],
  };

  return {
    sceneId: 'outdoor',
    width: W,
    height: H,
    tileSize: CLUBHOUSE_TILE_SIZE,
    spawn: { tx: 9, ty: 5 },
    zones,
    portals,
    layers: {
      ground,
      props,
      overhead,
      collision,
      triggers,
    },
    npcSlots,
  };
}

export function buildClubhouseSceneBundle(): ClubhouseSceneBundle {
  if (cachedSceneBundle) return cachedSceneBundle;
  const zones = createSharedZones();
  cachedSceneBundle = {
    indoor: buildIndoorSceneMap(zones),
    outdoor: buildOutdoorSceneMap(zones),
    zones,
  };
  return cachedSceneBundle;
}

/** Convenience accessor returning the default Indoor scene map */
export function buildClubhouseCampusMap(
  sceneId: ClubhouseSceneId = 'indoor',
): ClubhouseMapData {
  const bundle = buildClubhouseSceneBundle();
  return sceneId === 'outdoor' ? bundle.outdoor : bundle.indoor;
}

export function getZoneAtTile(
  map: ClubhouseMapData,
  tx: number,
  ty: number,
): ClubhouseZoneId {
  for (const id of ['office', 'locker', 'pitch', 'academy'] as const) {
    const z = map.zones[id];
    if (
      z.sceneId === map.sceneId &&
      tx >= z.minTx &&
      tx <= z.maxTx &&
      ty >= z.minTy &&
      ty <= z.maxTy
    ) {
      return id;
    }
  }
  if (map.sceneId === 'indoor') {
    return tx <= 20 ? 'office' : 'locker';
  }
  return tx <= 21 ? 'pitch' : 'academy';
}

export function isTileWalkable(
  map: ClubhouseMapData,
  tx: number,
  ty: number,
): boolean {
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return false;
  return !map.layers.collision[ty][tx];
}

export function findNearestWalkableTile(
  map: ClubhouseMapData,
  target: GridPoint,
  from?: GridPoint,
): GridPoint | null {
  if (isTileWalkable(map, target.tx, target.ty)) return target;
  const dirs = [
    [0, 1],
    [0, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [1, 1],
    [-1, -1],
    [1, -1],
  ];
  for (let radius = 1; radius <= 4; radius += 1) {
    let best: GridPoint | null = null;
    let bestScore = Infinity;
    for (const [dx, dy] of dirs) {
      const nx = target.tx + dx * radius;
      const ny = target.ty + dy * radius;
      if (!isTileWalkable(map, nx, ny)) continue;
      const distFrom = from
        ? Math.abs(nx - from.tx) + Math.abs(ny - from.ty)
        : 0;
      const score = distFrom + (dy > 0 ? -0.2 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = { tx: nx, ty: ny };
      }
    }
    if (best) return best;
  }
  return null;
}

/**
 * 4-directional A* Grid Pathfinding with Manhattan heuristic & straight-line tie-breaking.
 */
export function findGridPath(
  map: ClubhouseMapData,
  start: GridPoint,
  goal: GridPoint,
): GridPoint[] {
  const startPoint = isTileWalkable(map, start.tx, start.ty)
    ? start
    : findNearestWalkableTile(map, start);
  const goalPoint = isTileWalkable(map, goal.tx, goal.ty)
    ? goal
    : findNearestWalkableTile(map, goal, start);

  if (!startPoint || !goalPoint) return [];
  if (startPoint.tx === goalPoint.tx && startPoint.ty === goalPoint.ty) {
    return [goalPoint];
  }

  const keyOf = (tx: number, ty: number) => ty * map.width + tx;
  const startKey = keyOf(startPoint.tx, startPoint.ty);
  const goalKey = keyOf(goalPoint.tx, goalPoint.ty);

  const gScore = new Map<number, number>();
  const fScore = new Map<number, number>();
  const cameFrom = new Map<number, number>();
  const closed = new Set<number>();
  const openSet = new Set<number>([startKey]);

  const heuristic = (tx: number, ty: number) =>
    Math.abs(tx - goalPoint.tx) + Math.abs(ty - goalPoint.ty);

  gScore.set(startKey, 0);
  fScore.set(startKey, heuristic(startPoint.tx, startPoint.ty));

  const neighbors: ReadonlyArray<readonly [number, number]> = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ];

  while (openSet.size > 0) {
    let current = -1;
    let lowestF = Infinity;
    for (const k of openSet) {
      const f = fScore.get(k) ?? Infinity;
      if (f < lowestF) {
        lowestF = f;
        current = k;
      }
    }
    if (current === -1) break;
    if (current === goalKey) {
      const path: GridPoint[] = [];
      let cur: number | undefined = current;
      while (cur !== undefined && cur !== startKey) {
        path.push({ tx: cur % map.width, ty: Math.floor(cur / map.width) });
        cur = cameFrom.get(cur);
      }
      path.reverse();
      return path;
    }

    openSet.delete(current);
    closed.add(current);

    const cx = current % map.width;
    const cy = Math.floor(current / map.width);
    const curG = gScore.get(current) ?? 0;

    for (const [dx, dy] of neighbors) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!isTileWalkable(map, nx, ny)) continue;
      const nk = keyOf(nx, ny);
      if (closed.has(nk)) continue;

      const tentativeG = curG + 1;
      if (tentativeG < (gScore.get(nk) ?? Infinity)) {
        cameFrom.set(nk, current);
        gScore.set(nk, tentativeG);
        fScore.set(nk, tentativeG + heuristic(nx, ny) * 1.001);
        openSet.add(nk);
      }
    }
  }

  return [];
}

// ── Deeply Personalized Multi-Topic NPC Dialogue Generator ──────────────────

const NATION_FLAVOR_MAP: Record<string, string> = {
  BR: '삼바 특유의 리듬감과 창의적인 원터치 플레이로 경기장에 활력을 불어넣고 싶습니다.',
  AR: '아르헨티나 특유의 투지와 근성이라면 어떤 빅매치에서도 절대 밀리지 않습니다.',
  ES: '스페인 축구에서 익힌 짧은 패스 삼각형과 공간 점유 감각을 팀에 녹여내고 있어요.',
  FR: '프랑스 대표팀 스타일의 폭발적인 전환 속도와 피지컬 경합은 언제든 자신 있습니다.',
  GB: '잉글랜드 무대 특유의 높은 템포와 끝까지 뛰는 활동량으로 팬들을 열광시키고 싶어요.',
  IT: '이탈리아식 전술 조직력과 한 발 앞선 수비 위치선정이 제 가장 큰 무기입니다.',
  DE: '독일 축구 특유의 흔들리지 않는 멘탈과 90분 내내 이어지는 압박 강도를 유지하겠습니다.',
  NL: '네덜란드 토탈 풋볼의 유연한 포지션 스위칭이 지금 우리 전술과 아주 잘 맞습니다.',
  PT: '포르투갈 특유의 정교한 테크닉과 날카로운 침투 패스로 상대 수비를 흔들어 보겠습니다.',
  KR: '대한민국 선수 특유의 지치지 않는 활동량과 헌신적인 압박으로 팀에 보탬이 되겠습니다!',
  JP: '정교한 퍼스트 터치와 민첩한 오프더볼 움직임으로 팀 전술의 윤활유 역할을 해내겠습니다.',
  HR: '크로아티아 특유의 노련한 중원 템포 조절과 침착함으로 큰 경기를 지배해 보이겠습니다.',
  BE: '벨기에 황금세대처럼 과감한 전진 패스와 폭발적인 공격 전개로 찬스를 만들겠습니다.',
  UY: '우루과이 특유의 가라 차루아(불굴의 투지)로 마지막 휘슬까지 모든 공에 몸을 던지겠습니다.',
};

function getTopStrengthSummary(player: Player): {
  label: string;
  value: number;
  line: string;
} {
  const attrs = getPlayerAttributes(player);
  if (player.position === 'GK' && attrs.gk) {
    const gkEntries = [
      { key: 'ref', label: '반사신경', val: attrs.gk.ref },
      { key: 'div', label: '다이빙', val: attrs.gk.div },
      { key: 'pos', label: '위치선정', val: attrs.gk.pos },
      { key: 'han', label: '핸들링', val: attrs.gk.han },
      { key: 'kic', label: '후방 킥 빌드업', val: attrs.gk.kic },
    ].sort((a, b) => b.val - a.val);
    const best = gkEntries[0];
    return {
      label: `${best.label} ${best.val}`,
      value: best.val,
      line: `골문 앞 ${best.label}(${best.val}) 감각이 요즘 날이 서 있습니다. 어떤 슈팅이 와도 뒷문을 단단히 잠가 보이겠습니다!`,
    };
  }

  const outfield = [
    {
      label: '슈팅 결정력',
      val: attrs.sho,
      line: `박스 안 슈팅 감각(${attrs.sho})이 물올랐습니다. 찬스가 딱 한 번만 와도 골망을 흔들어 보이겠습니다.`,
    },
    {
      label: '패스 시야',
      val: attrs.pas,
      line: `패스 시야(${attrs.pas})만큼은 누구에게도 지지 않습니다. 상대 수비 라인 사이 빈틈을 정확히 찔러 넣겠습니다.`,
    },
    {
      label: '크로스·킥 정밀도',
      val: attrs.cro,
      line: `측면 크로스와 킥 궤적(${attrs.cro})을 오늘도 집중 점검했습니다. 동료 머리에 정확히 배달해 드리죠!`,
    },
    {
      label: '드리블 돌파',
      val: attrs.dri,
      line: `1대1 드리블 돌파(${attrs.dri})로 상대 수비 밸런스를 무너뜨리는 게 제 장기입니다. 과감하게 흔들어 보겠습니다.`,
    },
    {
      label: '공중볼 장악',
      val: attrs.aer,
      line: `공중볼 경합(${attrs.aer})과 세트피스 타점은 확실히 자신 있습니다. 공격이든 수비든 제공권을 장악하겠습니다.`,
    },
    {
      label: '수비·태클',
      val: attrs.def,
      line: `대인 수비와 차단 타이밍(${attrs.def})에 온 신경을 집중하고 있습니다. 상대 에이스가 숨 쉴 틈도 주지 않겠습니다.`,
    },
    {
      label: '스피드·피지컬',
      val: attrs.phy,
      line: `폭발적인 스피드와 피지컬 경합(${attrs.phy})으로 전환 국면에서 확실한 우위를 만들어 내겠습니다.`,
    },
  ].sort((a, b) => b.val - a.val);
  const top = outfield[0];
  return { label: `${top.label} ${top.val}`, value: top.val, line: top.line };
}

function buildExtraTopicsForPlayer(params: {
  player: Player;
  state: GameState;
  squad: Player[];
  isAcademyYouth: boolean;
  avgRating?: number;
  appearances: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  momCount: number;
}): ClubhouseDialogueTopic[] {
  const {
    player,
    state,
    squad,
    isAcademyYouth,
    avgRating,
    appearances,
    goals,
    assists,
    cleanSheets,
    momCount,
  } = params;

  const topics: ClubhouseDialogueTopic[] = [];
  const mainPos = player.mainPositions[0] ?? player.position;
  const strength = getTopStrengthSummary(player);

  // 1) Position & Top Attribute Mastery
  topics.push({
    topicTag: `포지션 강점 · ${mainPos} (${strength.label})`,
    lines: [
      strength.line,
      `${mainPos} 자리에서 팀 전술에 필요한 움직임을 매 세션마다 세밀하게 다듬고 있습니다.`,
    ],
  });

  // 2) Former Club / Era Classic / Homegrown / Age Lore
  if (player.isLegend && player.classicEra) {
    topics.push({
      topicTag: `${player.classicEra} 클래식 레전드`,
      lines: [
        `${player.classicEra} 시절${player.classicSeasonTag ? `(${player.classicSeasonTag})` : ''} 치열했던 유럽 무대의 기억이 지금도 생생합니다.`,
        `그때 쌓은 빅매치 승부사 기질을 지금 ${state.userClub.name} 라커룸 후배들과 함께 나누고 있어요.`,
      ],
    });
  } else if (player.isHomegrownYouth || isAcademyYouth) {
    topics.push({
      topicTag: `${state.userClub.name} 성골 유스`,
      lines: [
        `${state.userClub.name} 아카데미 엠블럼을 달고 성장한 성골로서 누구보다 이 구단에 자부심이 큽니다!`,
        '베테랑 선배들과 호흡을 맞추며 구단의 새로운 프랜차이즈 스타로 꼭 자리 잡겠습니다.',
      ],
    });
  } else if (player.formerClubs && player.formerClubs.length > 0) {
    const prevClub = player.formerClubs[0];
    topics.push({
      topicTag: `전 구단 커리어 · ${prevClub}`,
      lines: [
        `예전 ${prevClub}에서 뛰며 쌓았던 실전 경험이 지금 우리 팀 전술을 소화하는 데 큰 자산이 되고 있습니다.`,
        `${state.userClub.name}의 라커룸 분위기와 훈련 시스템은 정말 최고 수준이네요!`,
      ],
    });
  } else if (player.club && player.club !== state.userClub.name) {
    topics.push({
      topicTag: `커리어 배경 · ${player.club} 출신`,
      lines: [
        `${player.club}에서 익혔던 경기 템포를 우리 팀 색깔에 맞춰 더 날카롭게 발전시키고 있습니다.`,
        '감독님과 함께 꼭 우승 트로피를 들어 올리고 싶습니다.',
      ],
    });
  }

  // 3) Nationality & Squad Compatriot Chemistry
  const compatriot = squad.find(
    (other) =>
      other.id !== player.id &&
      other.nationalityCode === player.nationalityCode,
  );
  const nationCode = (player.nationalityCode || '').toUpperCase().slice(0, 2);
  const nationEthos =
    NATION_FLAVOR_MAP[nationCode] ??
    `${player.nationality} 대표 선수로서의 자부심을 안고 매 경기 후회 없이 뛰겠습니다.`;
  if (compatriot) {
    topics.push({
      topicTag: `국적 케미 · ${player.nationality} 동포`,
      lines: [
        `같은 ${player.nationality} 출신인 ${compatriot.name}와 훈련장에서 눈빛만 봐도 패스 타이밍이 통합니다!`,
        nationEthos,
      ],
    });
  } else {
    topics.push({
      topicTag: `국적 스타일 · ${player.nationality}`,
      lines: [
        nationEthos,
        '다양한 국적의 동료들과 한 팀으로 뭉쳐 시너지를 만드는 과정이 참 즐겁습니다.',
      ],
    });
  }

  // 4) Season Performance, Awards, Awakening & Premonition
  const hasPremonition = Boolean(
    state.season?.awakeningPremonitions?.[player.id],
  );
  if (player.awakening) {
    topics.push({
      topicTag: `영구 각성 돌파 (OVR +${player.awakening.ovrGain})`,
      lines: [
        `한계를 깨고 각성(OVR +${player.awakening.ovrGain})한 뒤로 경기장 시야가 완전히 달라졌습니다!`,
        '지금 이 기세를 몰아 시즌 끝까지 팀을 정상으로 이끌겠습니다.',
      ],
    });
  } else if (hasPremonition) {
    topics.push({
      topicTag: '잠재력 꿈틀 · 각성 전조',
      lines: [
        '요즘 훈련할 때 발끝 감각이 유난히 날카롭고 몸이 가볍습니다. 무언가 한 단계 깨어날 것 같은 예감이 들어요!',
        '몇 경기만 더 집중해서 쏟아부으면 제 한계를 확실히 넘어설 수 있을 것 같습니다.',
      ],
    });
  } else if (appearances > 0) {
    const statParts: string[] = [`${appearances}경기`];
    if (player.position === 'GK') {
      statParts.push(`무실점 ${cleanSheets}회`);
    } else {
      if (goals > 0) statParts.push(`${goals}골`);
      if (assists > 0) statParts.push(`${assists}도움`);
    }
    if (momCount > 0) statParts.push(`MOM ${momCount}회`);
    if (avgRating && avgRating > 0) statParts.push(`평균 평점 ${avgRating.toFixed(1)}`);

    const formNote =
      (avgRating ?? 6.8) >= 7.2
        ? '최근 폼이 절정이라 공을 잡을 때마다 자신감이 넘칩니다.'
        : (avgRating ?? 6.8) >= 6.7
          ? '꾸준한 경기력을 유지하며 팀 밸런스를 지탱하고 있습니다.'
          : '조금 더 공격적이고 날카로운 임팩트를 남기기 위해 슈팅·패스 훈련에 매진 중입니다.';
    topics.push({
      topicTag: `시즌 기록 · ${statParts.slice(0, 3).join(' ')}`,
      lines: [
        `올 시즌 지금까지 ${statParts.join(' · ')}을 기록 중입니다.`,
        formNote,
      ],
    });
  }

  return topics;
}

export function generateNpcDialogueForPlayer(params: {
  player: Player;
  state: GameState;
  squad: Player[];
  roleTag: ClubhouseNpcRoleTag;
  assignedRoleLabel?: string;
  assignedRoleFamiliarity?: number;
  hasExclamation: boolean;
  isAcademyYouth: boolean;
  morale: number;
  injuryLabel?: string;
  injuryMatchesRemaining?: number;
  consecutiveBenchMatches: number;
  appearances: number;
  avgRating?: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  momCount: number;
}): ClubhouseNpcDialogue {
  const {
    player,
    state,
    squad,
    roleTag,
    assignedRoleLabel,
    assignedRoleFamiliarity,
    hasExclamation,
    isAcademyYouth,
    morale,
    injuryLabel,
    injuryMatchesRemaining,
    consecutiveBenchMatches,
    appearances,
    avgRating,
    goals,
    assists,
    cleanSheets,
    momCount,
  } = params;

  const rewardPreview = isAcademyYouth
    ? '유스 사기 고취 · 훈련 집중도 상승'
    : morale < 5
      ? '선택 선수 사기 +1'
      : '체력·컨디션 회복 (피로 완화)';

  const extraTopics = buildExtraTopicsForPlayer({
    player,
    state,
    squad,
    isAcademyYouth,
    avgRating,
    appearances,
    goals,
    assists,
    cleanSheets,
    momCount,
  });

  const roundSeed = hashStr(
    `${player.id}:dlg:${state.season?.currentRound ?? 0}`,
  );
  const strength = getTopStrengthSummary(player);
  const mainPos = player.mainPositions[0] ?? player.position;

  if (roleTag === 'injured') {
    const rem = Math.max(1, injuryMatchesRemaining ?? 1);
    return {
      npcId: `npc_${player.id}`,
      playerId: player.id,
      hasExclamation,
      moodTag: `재활 치료 중 (${rem}경기 남음)`,
      headline: `${player.name} · 메디컬 룸`,
      lines: [
        `감독님, ${injuryLabel ?? '부상'} 재활 치료가 순조롭게 진행 중입니다. 아이싱과 근력 보강을 꼬박꼬박 하고 있어요.`,
        `앞으로 ${rem}경기만 더 회복하면 다시 ${mainPos} 자리로 돌아가 제 장기인 ${strength.label}을 보여드리겠습니다!`,
      ],
      extraTopics,
      encouragedReply:
        '직접 메디컬 룸까지 찾아와 격려해 주셔서 큰 힘이 됩니다! 완벽한 몸 상태로 복귀하겠습니다.',
      rewardPreview,
    };
  }

  if (isAcademyYouth) {
    const report = getYouthScoutReport(player);
    return {
      npcId: `npc_${player.id}`,
      playerId: player.id,
      hasExclamation,
      moodTag: `성골 유스 · ${report.tierLabel}`,
      headline: `${player.name} · 유스 아카데미`,
      lines: [
        `감독님! ${mainPos} 포지션에서 제 강점인 ${strength.label}을 매일 갈고닦고 있습니다.`,
        `스카우트 리포트("${report.comment}")에 부응할 수 있게 언제든 1군 콜업되면 바로 증명해 보이겠습니다!`,
      ],
      extraTopics,
      encouragedReply:
        '감독님이 유스 구장까지 직접 와서 봐주시니 가슴이 뜁니다! 오늘 마무리 훈련 한 세트 더 하고 가겠습니다!',
      rewardPreview,
    };
  }

  if (roleTag === 'potm') {
    return {
      npcId: `npc_${player.id}`,
      playerId: player.id,
      hasExclamation,
      moodTag: '이달의 선수 (POTM 핫스트릭)',
      headline: `${player.name} · 절정의 컨디션`,
      lines: [
        `이달의 선수(POTM) 수상 이후 발끝 감각이 최고조입니다! ${strength.label}이 경기장에서 그대로 터지고 있어요.`,
        `${appearances > 0 ? `지금까지 ${goals}골 ${assists}도움` : '최근 상승세'} 기세를 이어 다음 라운드도 확실히 승리를 가져오겠습니다!`,
      ],
      extraTopics,
      encouragedReply:
        '믿고 맡겨주신 덕분입니다, 감독님! 핫스트릭 끝까지 팀을 승리로 이끌어 보이겠습니다!',
      rewardPreview,
    };
  }

  if (roleTag === 'focused' || roleTag === 'role_assigned') {
    const fam = Math.round(assignedRoleFamiliarity ?? ROLE_FAMILIARITY_INITIAL);
    const devProg = player.roleDev?.progress ?? 0;
    const devPct = Math.min(99, Math.round((devProg / 4.5) * 100));
    const roleText = assignedRoleLabel
      ? `'${assignedRoleLabel}' 전술 역할 호흡이 ${fam}%까지 올라왔습니다. 제 ${strength.label} 강점이 전술 안에서 살아나는 느낌이에요.`
      : `집중 육성 세션 덕분에 ${mainPos} 포지션에서의 판단 속도와 ${strength.label} 완성도가 부쩍 높아졌습니다.`;
    const growthLine =
      devPct > 15
        ? `역할 특화 세부 성장도 약 ${devPct}%가량 축적되어 곧 눈에 띄는 발전이 나올 것 같습니다!`
        : '오늘 야외 훈련에서도 동료들과 패스 템포와 오프더볼 타이밍을 완벽히 맞추고 있습니다!';
    return {
      npcId: `npc_${player.id}`,
      playerId: player.id,
      hasExclamation,
      moodTag:
        roleTag === 'focused'
          ? '⚡ 집중 육성 중'
          : `전술 역할 · ${assignedRoleLabel ?? '핵심'}`,
      headline: `${player.name} · 야외 훈련 구장`,
      lines: [roleText, growthLine],
      extraTopics,
      encouragedReply:
        '감독님의 원포인트 코칭이 딱 머리에 들어왔습니다! 다음 경기에서 바로 보여드리겠습니다!',
      rewardPreview,
    };
  }

  if (consecutiveBenchMatches >= 2) {
    return {
      npcId: `npc_${player.id}`,
      playerId: player.id,
      hasExclamation,
      moodTag: `최근 ${consecutiveBenchMatches}경기 벤치 대기`,
      headline: `${player.name} · 라커룸`,
      lines: [
        `최근 ${consecutiveBenchMatches}경기 벤치에서 경기를 분석하며 언제든 투입될 몸을 만들어 뒀습니다.`,
        `${mainPos}에서 제 장점인 ${strength.label}을 살려 흐름을 바꿀 준비가 완벽히 되어 있습니다!`,
      ],
      extraTopics,
      encouragedReply:
        '잊지 않고 챙겨주셔서 감사합니다, 감독님. 기회 주실 때 120% 쏟아붓겠습니다!',
      rewardPreview,
    };
  }

  if (morale <= -1) {
    return {
      npcId: `npc_${player.id}`,
      playerId: player.id,
      hasExclamation,
      moodTag: '사기 침체 · 면담 필요',
      headline: `${player.name} · 라커룸`,
      lines: [
        '솔직히 최근 경기력이 제 기준에 못 미쳐서 조금 위축돼 있었습니다.',
        `${player.formerClubs?.[0] ? `예전 ${player.formerClubs[0]}에서 고비를 넘겼던 경험` : '기본기 훈련'}을 되새기며 반드시 반등하겠습니다.`,
      ],
      extraTopics,
      encouragedReply:
        '감독님이 먼저 손을 내밀어 주시니 마음이 한결 가벼워졌습니다. 다음 경기는 달라진 모습 보여드리겠습니다!',
      rewardPreview,
    };
  }

  // Rotate primary greeting across personalized topics so players NEVER sound repetitive!
  const chosenTopic = extraTopics[roundSeed % extraTopics.length];
  return {
    npcId: `npc_${player.id}`,
    playerId: player.id,
    hasExclamation,
    moodTag:
      chosenTopic?.topicTag ?? (morale >= 2 ? '사기 좋음' : `${mainPos} 컨디션 양호`),
    headline: `${player.name} · ${mainPos}`,
    lines: chosenTopic?.lines ?? [
      strength.line,
      '오늘 훈련 분위기가 정말 좋습니다. 다음 라운드도 완벽히 준비하겠습니다!',
    ],
    extraTopics: extraTopics.filter((t) => t !== chosenTopic),
    encouragedReply:
      '직접 격려해 주셔서 감사합니다, 감독님! 오늘 훈련 마무리까지 집중해서 해내겠습니다!',
    rewardPreview,
  };
}

/**
 * Dynamically maps the user's ACTUAL squad across BOTH linked scenes (`indoor` & `outdoor`)
 * with 0 duplicate player IDs and rich real-data dialogues.
 */
export function buildCampusNpcsFromGameState(
  state: GameState,
  bundle: ClubhouseSceneBundle = buildClubhouseSceneBundle(),
): ClubhouseNpcEntity[] {
  const season = state.season;
  const condMap = season?.playerConditions ?? {};
  const focusedSet = new Set(season?.focusedDevelopmentPlayerIds ?? []);
  const roleByPlayerId = new Map<
    string,
    NonNullable<typeof state.playerTactics>['individualRoles'][number]
  >();
  for (const r of state.playerTactics?.individualRoles ?? []) {
    roleByPlayerId.set(r.playerId, r);
  }
  const focalId = state.playerTactics?.focalPoint?.playerId ?? null;
  const potmSet = new Set(
    (season?.monthlyAwards?.activeHotStreaks ?? [])
      .filter((s) => s.matchesRemaining > 0)
      .map((s) => s.playerId),
  );
  const allStats = season?.allPlayerStats ?? {};
  const cupStats = season?.cupPlayerStats ?? {};
  const uclStats = season?.uclPlayerStats ?? {};
  const currentRound = season?.currentRound ?? 0;

  const starters = state.starters.filter((p): p is Player => Boolean(p));
  const bench = state.bench.filter((p): p is Player => Boolean(p));
  const fullSquad: Player[] = [];
  const seenSquadIds = new Set<string>();
  for (const p of [...starters, ...bench]) {
    if (!seenSquadIds.has(p.id)) {
      seenSquadIds.add(p.id);
      fullSquad.push(p);
    }
  }
  const starterIdSet = new Set(starters.map((p) => p.id));

  const placedIds = new Set<string>();
  const entities: ClubhouseNpcEntity[] = [];

  const getCombinedStats = (playerId: string) => {
    const a = allStats[playerId];
    const b = cupStats[playerId];
    const c = uclStats[playerId];
    const appearances =
      (a?.appearances ?? 0) + (b?.appearances ?? 0) + (c?.appearances ?? 0);
    const goals = (a?.goals ?? 0) + (b?.goals ?? 0) + (c?.goals ?? 0);
    const assists = (a?.assists ?? 0) + (b?.assists ?? 0) + (c?.assists ?? 0);
    const cleanSheets =
      (a?.cleanSheets ?? 0) + (b?.cleanSheets ?? 0) + (c?.cleanSheets ?? 0);
    const momCount =
      (a?.momCount ?? 0) + (b?.momCount ?? 0) + (c?.momCount ?? 0);
    const ratingSum =
      (a?.ratingSum ?? 0) + (b?.ratingSum ?? 0) + (c?.ratingSum ?? 0);
    const avgRating = appearances > 0 ? ratingSum / appearances : undefined;
    return { appearances, goals, assists, cleanSheets, momCount, avgRating };
  };

  const createEntity = (
    player: Player,
    slot: NpcSlotSpec,
    roleTag: ClubhouseNpcRoleTag,
    isAcademyYouth: boolean,
  ): ClubhouseNpcEntity => {
    const cond = condMap[player.id] ?? createDefaultCondition();
    const roleAssign = roleByPlayerId.get(player.id);
    const roleDef = roleAssign
      ? PLAYER_ROLE_DEFINITIONS[roleAssign.roleId]
      : undefined;
    const roleFamKey = roleAssign
      ? getRoleFamiliarityKey(player.id, roleAssign.roleId)
      : null;
    const roleFam =
      roleFamKey && season?.roleFamiliarity?.[roleFamKey] !== undefined
        ? season.roleFamiliarity[roleFamKey]
        : ROLE_FAMILIARITY_INITIAL;
    const stats = getCombinedStats(player.id);

    const isInjured = !isAcademyYouth && isPlayerActivelyInjured(cond);
    const isFocused = !isAcademyYouth && focusedSet.has(player.id);
    const isPotm = !isAcademyYouth && potmSet.has(player.id);

    const pos =
      slot.routine === 'medical_rest'
        ? {
            x: slot.tx * CLUBHOUSE_TILE_SIZE + CLUBHOUSE_TILE_SIZE,
            y: slot.ty * CLUBHOUSE_TILE_SIZE + CLUBHOUSE_TILE_SIZE - 1,
          }
        : tileToPixelCenter(slot.tx, slot.ty);

    const badgeIcon: ClubhouseNpcBadgeIcon = isInjured
      ? 'injured'
      : isFocused
        ? 'focus'
        : isPotm || roleTag === 'star'
          ? 'star'
          : null;

    const dialogue = generateNpcDialogueForPlayer({
      player,
      state,
      squad: fullSquad,
      roleTag,
      assignedRoleLabel: roleDef?.name,
      assignedRoleFamiliarity: roleFam,
      hasExclamation: false,
      isAcademyYouth,
      morale: cond.morale,
      injuryLabel: cond.injury?.name,
      injuryMatchesRemaining: cond.injury?.matchesRemaining,
      consecutiveBenchMatches: cond.consecutiveBenchMatches,
      appearances: stats.appearances,
      avgRating: stats.avgRating,
      goals: stats.goals,
      assists: stats.assists,
      cleanSheets: stats.cleanSheets,
      momCount: stats.momCount,
    });

    return {
      id: `npc_${player.id}`,
      player,
      sceneId: slot.sceneId,
      zone: slot.zone,
      slotId: slot.id,
      x: pos.x,
      y: pos.y,
      homeX: pos.x,
      homeY: pos.y,
      targetX: pos.x,
      targetY: pos.y,
      dir: slot.dir,
      animPhase: (hashStr(player.id) % 100) * 0.06,
      waitTimer: 1.0 + (hashStr(player.id) % 25) * 0.1,
      routine: slot.routine,
      patrolBounds: slot.patrolBounds,
      roleTag,
      assignedRoleId: roleAssign?.roleId,
      assignedRoleLabel: roleDef?.shortName,
      badgeIcon,
      hasExclamation: false,
      isAcademyYouth,
      isInjured,
      isFocused,
      isPotm,
      morale: cond.morale,
      injuryLabel: cond.injury?.name,
      injuryMatchesRemaining: cond.injury?.matchesRemaining,
      visualSeed: hashStr(player.id),
      dialogue,
      heartFxTimer: 0,
    };
  };

  // 1) Injured -> Indoor Medical Beds
  const injuredPlayers = fullSquad.filter((p) =>
    isPlayerActivelyInjured(condMap[p.id]),
  );
  const medicalSlots = bundle.indoor.npcSlots.medical;
  for (let i = 0; i < injuredPlayers.length && i < medicalSlots.length; i += 1) {
    const p = injuredPlayers[i];
    if (placedIds.has(p.id)) continue;
    placedIds.add(p.id);
    entities.push(createEntity(p, medicalSlots[i], 'injured', false));
  }

  // 2) Focused / Role-assigned / Active Starters -> Outdoor Training Pitch
  const healthySquad = fullSquad.filter((p) => !placedIds.has(p.id));
  const pitchPriority: { player: Player; tag: ClubhouseNpcRoleTag }[] = [];
  for (const p of healthySquad) {
    if (focusedSet.has(p.id)) {
      pitchPriority.push({ player: p, tag: 'focused' });
    }
  }
  for (const p of healthySquad) {
    if (pitchPriority.some((e) => e.player.id === p.id)) continue;
    if (roleByPlayerId.has(p.id) || p.id === focalId) {
      pitchPriority.push({
        player: p,
        tag: potmSet.has(p.id) ? 'potm' : 'role_assigned',
      });
    }
  }
  const remainingHealthyForPitch = healthySquad
    .filter((p) => !pitchPriority.some((e) => e.player.id === p.id))
    .sort((a, b) => {
      const aStarter = starterIdSet.has(a.id) ? 1 : 0;
      const bStarter = starterIdSet.has(b.id) ? 1 : 0;
      if (aStarter !== bStarter) return bStarter - aStarter;
      return b.ovr - a.ovr;
    });
  for (const p of remainingHealthyForPitch) {
    if (pitchPriority.length >= 4) break;
    pitchPriority.push({
      player: p,
      tag: potmSet.has(p.id) ? 'potm' : p.ovr >= 88 ? 'star' : 'starter',
    });
  }

  const pitchSlots = bundle.outdoor.npcSlots.pitch;
  for (let i = 0; i < pitchPriority.length && i < pitchSlots.length; i += 1) {
    const entry = pitchPriority[i];
    if (placedIds.has(entry.player.id)) continue;
    placedIds.add(entry.player.id);
    entities.push(createEntity(entry.player, pitchSlots[i], entry.tag, false));
  }

  // 3) Locker room (Indoor): 4~6 remaining starters & rotation bench players
  const lockerCandidates = fullSquad
    .filter((p) => !placedIds.has(p.id))
    .sort((a, b) => {
      const aBench = condMap[a.id]?.consecutiveBenchMatches ?? 0;
      const bBench = condMap[b.id]?.consecutiveBenchMatches ?? 0;
      if (bBench !== aBench) return bBench - aBench;
      return b.ovr - a.ovr;
    });
  const lockerSlots = bundle.indoor.npcSlots.locker;
  const lockerCount = Math.min(
    lockerSlots.length,
    Math.max(4, Math.min(6, lockerCandidates.length)),
  );
  for (let i = 0; i < lockerCount && i < lockerCandidates.length; i += 1) {
    const p = lockerCandidates[i];
    if (placedIds.has(p.id)) continue;
    placedIds.add(p.id);
    const tag: ClubhouseNpcRoleTag = potmSet.has(p.id)
      ? 'potm'
      : starterIdSet.has(p.id)
        ? p.ovr >= 88
          ? 'star'
          : 'starter'
        : 'bench';
    entities.push(createEntity(p, lockerSlots[i], tag, false));
  }

  // 4) Youth Academy (Outdoor): actual season.academyYouth prospects
  const academyList = (season?.academyYouth ?? []).filter(
    (y): y is Player => Boolean(y && !placedIds.has(y.id)),
  );
  const academySlots = bundle.outdoor.npcSlots.academy;
  for (let i = 0; i < academyList.length && i < academySlots.length; i += 1) {
    const y = academyList[i];
    placedIds.add(y.id);
    entities.push(createEntity(y, academySlots[i], 'academy', true));
  }

  // Link passing partners
  const slotToNpc = new Map<string, ClubhouseNpcEntity>();
  for (const npc of entities) {
    slotToNpc.set(npc.slotId, npc);
  }
  const allSlots = [
    ...medicalSlots,
    ...lockerSlots,
    ...pitchSlots,
    ...academySlots,
  ];
  for (const s of allSlots) {
    if (!s.partnerSlotId) continue;
    const a = slotToNpc.get(s.id);
    const b = slotToNpc.get(s.partnerSlotId);
    if (a && b) {
      a.partnerNpcId = b.id;
    }
  }

  assignRoundExclamationBubbles(entities, currentRound, condMap);
  return entities;
}

function assignRoundExclamationBubbles(
  entities: ClubhouseNpcEntity[],
  currentRound: number,
  condMap: NonNullable<NonNullable<GameState['season']>['playerConditions']>,
): void {
  if (entities.length === 0) return;

  const scored = entities.map((npc) => {
    const cond = condMap[npc.player.id];
    let priority = 0;
    if (npc.isInjured) priority += 55;
    if (npc.isPotm) priority += 50;
    if (npc.isFocused || npc.assignedRoleId) priority += 42;
    if ((cond?.morale ?? 0) <= -1) priority += 40;
    if ((cond?.consecutiveBenchMatches ?? 0) >= 2) priority += 36;
    if (npc.isAcademyYouth) priority += 24;
    const roundTie = hashStr(`${npc.player.id}:r${currentRound}`) % 29;
    return { npc, score: priority + roundTie };
  });

  scored.sort((a, b) => b.score - a.score);
  const targetCount = Math.min(3, Math.max(2, Math.min(entities.length, 3)));
  for (let i = 0; i < targetCount && i < scored.length; i += 1) {
    const chosen = scored[i].npc;
    chosen.hasExclamation = true;
    chosen.dialogue.hasExclamation = true;
    if (!chosen.isInjured) {
      chosen.badgeIcon = 'talk';
    }
  }
}

export function determineCampusAtmosphere(state: GameState): {
  timeOfDay: ClubhouseTimeOfDay;
  weather: ClubhouseWeather;
} {
  const season = state.season;
  const round = season?.currentRound ?? 0;
  const isCupPending = Boolean(season?.cup?.pendingStage);
  const isUclPhase =
    state.phase === 'ucl' || Boolean(season?.ucl && !season.ucl.completed);
  const timeOfDay: ClubhouseTimeOfDay =
    isCupPending || isUclPhase || (round > 0 && round % 5 === 0)
      ? 'night'
      : 'morning';
  const weatherSeed = hashStr(`${state.userClub.name}:weather:${round}`);
  const weather: ClubhouseWeather = weatherSeed % 100 < 22 ? 'rain' : 'clear';
  return { timeOfDay, weather };
}

function buildInitialDrillBalls(npcs: ClubhouseNpcEntity[]): ClubhouseDrillBall[] {
  const balls: ClubhouseDrillBall[] = [];
  const handledPairs = new Set<string>();
  const npcById = new Map(npcs.map((n) => [n.id, n]));

  for (const npc of npcs) {
    if (
      (npc.routine === 'pitch_pass' || npc.routine === 'academy_drill') &&
      npc.partnerNpcId
    ) {
      const pairKey = [npc.id, npc.partnerNpcId].sort().join('|');
      if (handledPairs.has(pairKey)) continue;
      const partner = npcById.get(npc.partnerNpcId);
      if (!partner) continue;
      handledPairs.add(pairKey);
      balls.push({
        id: `ball_${pairKey}`,
        sceneId: npc.sceneId,
        ownerNpcId: npc.id,
        partnerNpcId: partner.id,
        x: npc.x,
        y: npc.y,
        z: 0,
        startX: npc.x,
        startY: npc.y,
        targetX: partner.x,
        targetY: partner.y,
        progress: (npc.visualSeed % 100) / 100,
        duration: 1.45,
        mode: 'pass',
        spinAngle: 0,
      });
    } else if (
      npc.routine === 'pitch_dribble' ||
      (npc.routine === 'academy_drill' && !npc.partnerNpcId)
    ) {
      balls.push({
        id: `ball_drib_${npc.id}`,
        sceneId: npc.sceneId,
        ownerNpcId: npc.id,
        x: npc.x + 7,
        y: npc.y + 2,
        z: 0,
        startX: npc.x,
        startY: npc.y,
        targetX: npc.x + 7,
        targetY: npc.y + 2,
        progress: 0,
        duration: 1,
        mode: 'dribble',
        spinAngle: 0,
      });
    }
  }
  return balls;
}

export function createClubhouseWorld(state: GameState): ClubhouseWorld {
  const scenes = buildClubhouseSceneBundle();
  const initialMap = scenes.indoor;
  const npcs = buildCampusNpcsFromGameState(state, scenes);
  const spawnPx = tileToPixelCenter(initialMap.spawn.tx, initialMap.spawn.ty);
  const zone = getZoneAtTile(initialMap, initialMap.spawn.tx, initialMap.spawn.ty);
  const atm = determineCampusAtmosphere(state);

  return {
    scenes,
    map: initialMap,
    activeScene: 'indoor',
    manager: {
      sceneId: 'indoor',
      x: spawnPx.x,
      y: spawnPx.y,
      dir: 'down',
      animPhase: 0,
      isMoving: false,
      stepSfxTimer: 0,
      zone,
      isOutdoorOutfit: false,
      path: [],
      pathIndex: 0,
      targetRingTile: null,
      targetRingTimer: 0,
      pendingInteraction: null,
      portalCooldown: 0,
    },
    npcs,
    balls: buildInitialDrillBalls(npcs),
    floatingFx: [],
    timeSec: 0,
    weather: atm.weather,
    timeOfDay: atm.timeOfDay,
  };
}

/** Transitions the active scene cleanly through a portal (`indoor <-> outdoor`). */
export function applyPortalTransition(
  world: ClubhouseWorld,
  portal: ClubhousePortal,
): ClubhouseSceneId {
  const destMap =
    portal.toScene === 'outdoor' ? world.scenes.outdoor : world.scenes.indoor;
  const destPx = tileToPixelCenter(portal.destTx, portal.destTy);
  const destZone = getZoneAtTile(destMap, portal.destTx, portal.destTy);

  world.activeScene = portal.toScene;
  world.map = destMap;
  world.manager.sceneId = portal.toScene;
  world.manager.x = destPx.x;
  world.manager.y = destPx.y;
  world.manager.dir = portal.destDir;
  world.manager.zone = destZone;
  world.manager.isOutdoorOutfit = portal.toScene === 'outdoor';
  world.manager.path = [];
  world.manager.pathIndex = 0;
  world.manager.pendingInteraction = null;
  world.manager.targetRingTile = { tx: portal.destTx, ty: portal.destTy };
  world.manager.targetRingTimer = 0.7;
  world.manager.portalCooldown = 0.45;
  return portal.toScene;
}

/** 1-click zone warp shortcut across both Indoor & Outdoor scenes (returns whether scene changed). */
export function warpManagerToZone(
  world: ClubhouseWorld,
  zoneId: ClubhouseZoneId,
): { sceneChanged: boolean; newScene: ClubhouseSceneId } {
  const z = world.scenes.zones[zoneId];
  const prevScene = world.activeScene;
  const targetMap =
    z.sceneId === 'outdoor' ? world.scenes.outdoor : world.scenes.indoor;
  const px = tileToPixelCenter(z.warpTx, z.warpTy);

  world.activeScene = z.sceneId;
  world.map = targetMap;
  world.manager.sceneId = z.sceneId;
  world.manager.x = px.x;
  world.manager.y = px.y;
  world.manager.zone = zoneId;
  world.manager.isOutdoorOutfit = z.isOutdoor;
  world.manager.dir = 'down';
  world.manager.path = [];
  world.manager.pathIndex = 0;
  world.manager.pendingInteraction = null;
  world.manager.targetRingTile = { tx: z.warpTx, ty: z.warpTy };
  world.manager.targetRingTimer = 0.85;
  world.manager.portalCooldown = 0.35;

  return { sceneChanged: prevScene !== z.sceneId, newScene: z.sceneId };
}

/** Issues an A* path command to a clicked world pixel coordinate (NPC, trigger, portal, or floor). */
export function commandManagerMoveToPixel(
  world: ClubhouseWorld,
  worldX: number,
  worldY: number,
): { startedPath: boolean; instantInteraction: ClubhousePendingInteraction | null } {
  const map = world.map;
  const startTile = pixelToTile(world.manager.x, world.manager.y);

  // 1) Check if user clicked an NPC in the active scene
  let clickedNpc: ClubhouseNpcEntity | null = null;
  let bestNpcDist = 22;
  for (const npc of world.npcs) {
    if (npc.sceneId !== world.activeScene) continue;
    const dist = Math.hypot(npc.x - worldX, npc.y - 12 - worldY);
    if (dist < bestNpcDist) {
      bestNpcDist = dist;
      clickedNpc = npc;
    }
  }

  if (clickedNpc) {
    const curDist = Math.hypot(
      clickedNpc.x - world.manager.x,
      clickedNpc.y - world.manager.y,
    );
    if (curDist <= 34) {
      world.manager.path = [];
      world.manager.pendingInteraction = null;
      world.manager.dir = directionFromDelta(
        clickedNpc.x - world.manager.x,
        clickedNpc.y - world.manager.y,
      );
      return {
        startedPath: false,
        instantInteraction: { kind: 'npc', npcId: clickedNpc.id },
      };
    }
    const npcTile = pixelToTile(clickedNpc.x, clickedNpc.y);
    const dest = findNearestWalkableTile(map, npcTile, startTile);
    if (dest) {
      const path = findGridPath(map, startTile, dest);
      if (path.length > 0) {
        world.manager.path = path;
        world.manager.pathIndex = 0;
        world.manager.targetRingTile = dest;
        world.manager.targetRingTimer = 1.4;
        world.manager.pendingInteraction = { kind: 'npc', npcId: clickedNpc.id };
        return { startedPath: true, instantInteraction: null };
      }
    }
  }

  // 2) Check if user clicked a room portal doorway
  const clickTile = pixelToTile(worldX, worldY);
  for (const portal of map.portals) {
    if (
      clickTile.tx >= portal.minTx - 1 &&
      clickTile.tx <= portal.maxTx + 1 &&
      clickTile.ty >= portal.minTy - 1 &&
      clickTile.ty <= portal.maxTy + 1
    ) {
      const dest = { tx: Math.round(portal.centerTx), ty: portal.minTy };
      const path = findGridPath(map, startTile, dest);
      if (path.length > 0) {
        world.manager.path = path;
        world.manager.pathIndex = 0;
        world.manager.targetRingTile = dest;
        world.manager.targetRingTimer = 1.4;
        world.manager.pendingInteraction = { kind: 'portal', portalId: portal.id };
        return { startedPath: true, instantInteraction: null };
      }
    }
  }

  // 3) Check if user clicked near a facility trigger in the active scene
  let clickedTrigger: ClubhouseTrigger | null = null;
  for (const trig of map.layers.triggers) {
    const d = Math.abs(clickTile.tx - trig.tx) + Math.abs(clickTile.ty - trig.ty);
    if (d <= 2) {
      clickedTrigger = trig;
      break;
    }
  }

  if (clickedTrigger) {
    const interactPx = tileToPixelCenter(
      clickedTrigger.interactTx,
      clickedTrigger.interactTy,
    );
    const dist = Math.hypot(
      interactPx.x - world.manager.x,
      interactPx.y - world.manager.y,
    );
    if (dist <= 26) {
      world.manager.path = [];
      world.manager.pendingInteraction = null;
      return {
        startedPath: false,
        instantInteraction: { kind: 'trigger', triggerId: clickedTrigger.id },
      };
    }
    const dest = {
      tx: clickedTrigger.interactTx,
      ty: clickedTrigger.interactTy,
    };
    const path = findGridPath(map, startTile, dest);
    if (path.length > 0) {
      world.manager.path = path;
      world.manager.pathIndex = 0;
      world.manager.targetRingTile = dest;
      world.manager.targetRingTimer = 1.4;
      world.manager.pendingInteraction = {
        kind: 'trigger',
        triggerId: clickedTrigger.id,
      };
      return { startedPath: true, instantInteraction: null };
    }
  }

  // 4) Plain floor A* movement
  const dest = findNearestWalkableTile(map, clickTile, startTile);
  if (!dest) return { startedPath: false, instantInteraction: null };
  const path = findGridPath(map, startTile, dest);
  if (path.length === 0) return { startedPath: false, instantInteraction: null };
  world.manager.path = path;
  world.manager.pathIndex = 0;
  world.manager.targetRingTile = dest;
  world.manager.targetRingTimer = 1.2;
  world.manager.pendingInteraction = null;
  return { startedPath: true, instantInteraction: null };
}

export function findNearestInteractable(
  world: ClubhouseWorld,
  maxDistPx = 36,
): ClubhousePendingInteraction | null {
  let best: ClubhousePendingInteraction | null = null;
  let bestDist = maxDistPx;

  for (const npc of world.npcs) {
    if (npc.sceneId !== world.activeScene) continue;
    const d = Math.hypot(npc.x - world.manager.x, npc.y - world.manager.y);
    if (d < bestDist) {
      bestDist = d;
      best = { kind: 'npc', npcId: npc.id };
    }
  }
  for (const trig of world.map.layers.triggers) {
    const px = tileToPixelCenter(trig.interactTx, trig.interactTy);
    const d = Math.hypot(px.x - world.manager.x, px.y - world.manager.y);
    if (d < bestDist) {
      bestDist = d;
      best = { kind: 'trigger', triggerId: trig.id };
    }
  }
  return best;
}

export function spawnEncouragementHearts(
  world: ClubhouseWorld,
  npcId: string,
): void {
  const npc = world.npcs.find((n) => n.id === npcId);
  if (!npc) return;
  npc.heartFxTimer = 2.0;
  for (let i = 0; i < 5; i += 1) {
    world.floatingFx.push({
      id: `heart_${npcId}_${world.timeSec}_${i}`,
      sceneId: npc.sceneId,
      kind: 'heart',
      x: npc.x + (i - 2) * 5,
      y: npc.y - 26 - i * 3,
      life: 1.5 + i * 0.14,
      maxLife: 1.5 + i * 0.14,
    });
  }
}

function directionFromDelta(dx: number, dy: number): ClubhouseDirection {
  if (Math.abs(dx) > Math.abs(dy)) {
    return dx >= 0 ? 'right' : 'left';
  }
  return dy >= 0 ? 'down' : 'up';
}

function canFootOccupy(map: ClubhouseMapData, x: number, y: number): boolean {
  const r = 4.4;
  const pts: ReadonlyArray<readonly [number, number]> = [
    [x - r, y - 3],
    [x + r, y - 3],
    [x - r, y + 1],
    [x + r, y + 1],
  ];
  for (const [px, py] of pts) {
    const tx = Math.floor(px / map.tileSize);
    const ty = Math.floor(py / map.tileSize);
    if (!isTileWalkable(map, tx, ty)) return false;
  }
  return true;
}

export interface StepClubhouseInput {
  moveX: number;
  moveY: number;
}

export interface StepClubhouseResult {
  arrivedInteraction: ClubhousePendingInteraction | null;
  portalTriggered: ClubhousePortal | null;
  footstepSurface: 'indoor' | 'grass' | 'gravel' | null;
  zoneChanged: ClubhouseZoneId | null;
}

export function stepClubhouseWorld(
  world: ClubhouseWorld,
  input: StepClubhouseInput,
  dtRaw: number,
): StepClubhouseResult {
  const dt = Math.min(0.05, Math.max(0, dtRaw));
  world.timeSec += dt;

  const mgr = world.manager;
  const map = world.map;
  const speed = 82;
  let arrivedInteraction: ClubhousePendingInteraction | null = null;
  let portalTriggered: ClubhousePortal | null = null;
  let footstepSurface: 'indoor' | 'grass' | 'gravel' | null = null;

  if (mgr.portalCooldown > 0) {
    mgr.portalCooldown = Math.max(0, mgr.portalCooldown - dt);
  }

  const hasManualInput =
    Math.abs(input.moveX) > 0.08 || Math.abs(input.moveY) > 0.08;
  let vx = 0;
  let vy = 0;

  if (hasManualInput) {
    mgr.path = [];
    mgr.pathIndex = 0;
    mgr.pendingInteraction = null;
    const len = Math.hypot(input.moveX, input.moveY) || 1;
    vx = (input.moveX / len) * speed;
    vy = (input.moveY / len) * speed;
  } else if (mgr.path.length > 0 && mgr.pathIndex < mgr.path.length) {
    const nextNode = mgr.path[mgr.pathIndex];
    const targetPx = tileToPixelCenter(nextNode.tx, nextNode.ty);
    const dx = targetPx.x - mgr.x;
    const dy = targetPx.y - mgr.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= 2.6) {
      mgr.x = targetPx.x;
      mgr.y = targetPx.y;
      mgr.pathIndex += 1;
      if (mgr.pathIndex >= mgr.path.length) {
        mgr.path = [];
        mgr.pathIndex = 0;
        if (mgr.pendingInteraction) {
          if (mgr.pendingInteraction.kind === 'portal') {
            const pId = mgr.pendingInteraction.portalId;
            portalTriggered =
              map.portals.find((p) => p.id === pId) ?? null;
          } else {
            arrivedInteraction = mgr.pendingInteraction;
          }
          mgr.pendingInteraction = null;
        }
      }
    } else {
      vx = (dx / dist) * speed;
      vy = (dy / dist) * speed;
    }
  }

  mgr.isMoving = Math.abs(vx) > 0.5 || Math.abs(vy) > 0.5;
  if (mgr.isMoving) {
    mgr.dir = directionFromDelta(vx, vy);
    const nextX = mgr.x + vx * dt;
    if (canFootOccupy(map, nextX, mgr.y)) {
      mgr.x = nextX;
    }
    const nextY = mgr.y + vy * dt;
    if (canFootOccupy(map, mgr.x, nextY)) {
      mgr.y = nextY;
    }
    mgr.animPhase += dt * 7.8;
    mgr.stepSfxTimer -= dt;
    if (mgr.stepSfxTimer <= 0) {
      mgr.stepSfxTimer = 0.27;
      const t = pixelToTile(mgr.x, mgr.y);
      const tileId = map.layers.ground[t.ty]?.[t.tx] ?? 'oak_floor';
      if (tileId.startsWith('grass') || tileId.startsWith('academy')) {
        footstepSurface = 'grass';
      } else if (tileId === 'gravel_path') {
        footstepSurface = 'gravel';
      } else {
        footstepSurface = 'indoor';
      }
    }
  } else {
    mgr.animPhase = 0;
    mgr.stepSfxTimer = 0.05;
  }

  if (mgr.targetRingTimer > 0) {
    mgr.targetRingTimer = Math.max(0, mgr.targetRingTimer - dt);
    if (mgr.targetRingTimer === 0) {
      mgr.targetRingTile = null;
    }
  }

  // Check walk-in room transition portal
  const curTile = pixelToTile(mgr.x, mgr.y);
  if (!portalTriggered && mgr.portalCooldown <= 0) {
    for (const p of map.portals) {
      if (
        curTile.tx >= p.minTx &&
        curTile.tx <= p.maxTx &&
        curTile.ty >= p.minTy &&
        curTile.ty <= p.maxTy
      ) {
        portalTriggered = p;
        break;
      }
    }
  }

  const newZone = getZoneAtTile(map, curTile.tx, curTile.ty);
  const zoneChanged = newZone !== mgr.zone ? newZone : null;
  if (zoneChanged) {
    mgr.zone = newZone;
    mgr.isOutdoorOutfit = world.scenes.zones[newZone].isOutdoor;
  }

  // Update NPCs in active scene
  const npcById = new Map(world.npcs.map((n) => [n.id, n]));
  for (const npc of world.npcs) {
    if (npc.heartFxTimer > 0) {
      npc.heartFxTimer = Math.max(0, npc.heartFxTimer - dt);
    }
    if (npc.sceneId !== world.activeScene) continue;

    if (npc.routine === 'medical_rest' || npc.routine === 'bench_sit') {
      npc.animPhase += dt * 1.4;
      continue;
    }

    if (
      (npc.routine === 'pitch_pass' || npc.routine === 'academy_drill') &&
      npc.partnerNpcId
    ) {
      const partner = npcById.get(npc.partnerNpcId);
      if (partner) {
        npc.dir = directionFromDelta(partner.x - npc.x, partner.y - npc.y);
      }
      npc.animPhase += dt * 3.6;
      continue;
    }

    if (npc.patrolBounds) {
      const dx = npc.targetX - npc.x;
      const dy = npc.targetY - npc.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 2.4) {
        npc.waitTimer -= dt;
        npc.animPhase = 0;
        if (npc.waitTimer <= 0) {
          const b = npc.patrolBounds;
          const seed = hashStr(`${npc.id}:${Math.floor(world.timeSec * 3)}`);
          const spanX = Math.max(1, b.maxTx - b.minTx + 1);
          const spanY = Math.max(1, b.maxTy - b.minTy + 1);
          const tx = b.minTx + (seed % spanX);
          const ty = b.minTy + ((seed >> 4) % spanY);
          if (isTileWalkable(map, tx, ty)) {
            const p = tileToPixelCenter(tx, ty);
            npc.targetX = p.x;
            npc.targetY = p.y;
          }
          npc.waitTimer =
            npc.routine === 'locker_wander' ? 2.4 + (seed % 20) * 0.1 : 0.45;
        }
      } else {
        const npcSpeed = npc.routine === 'locker_wander' ? 24 : 40;
        npc.x += (dx / dist) * npcSpeed * dt;
        npc.y += (dy / dist) * npcSpeed * dt;
        npc.dir = directionFromDelta(dx, dy);
        npc.animPhase += dt * (npc.routine === 'locker_wander' ? 4.5 : 7.0);
      }
    }
  }

  // Update active scene drill footballs
  for (const ball of world.balls) {
    if (ball.sceneId !== world.activeScene) continue;
    if (ball.mode === 'pass' && ball.partnerNpcId) {
      ball.progress += dt / ball.duration;
      ball.spinAngle += dt * 11;
      if (ball.progress >= 1) {
        ball.progress = 0;
        const prevOwner = ball.ownerNpcId;
        ball.ownerNpcId = ball.partnerNpcId;
        ball.partnerNpcId = prevOwner;
        const fromNpc = npcById.get(ball.ownerNpcId);
        const toNpc = npcById.get(ball.partnerNpcId);
        if (fromNpc && toNpc) {
          ball.startX = fromNpc.x;
          ball.startY = fromNpc.y - 2;
          ball.targetX = toNpc.x;
          ball.targetY = toNpc.y - 2;
        }
      }
      const t = ball.progress;
      ball.x = ball.startX + (ball.targetX - ball.startX) * t;
      ball.y = ball.startY + (ball.targetY - ball.startY) * t;
      ball.z = Math.sin(t * Math.PI) * 10;
    } else if (ball.mode === 'dribble') {
      const owner = npcById.get(ball.ownerNpcId);
      if (owner) {
        const leadX = owner.dir === 'right' ? 9 : owner.dir === 'left' ? -9 : 0;
        const leadY = owner.dir === 'down' ? 6 : owner.dir === 'up' ? -5 : 1;
        ball.x += (owner.x + leadX - ball.x) * Math.min(1, dt * 10);
        ball.y += (owner.y + leadY - ball.y) * Math.min(1, dt * 10);
        ball.z = Math.abs(Math.sin(owner.animPhase * 1.4)) * 2.5;
        ball.spinAngle += dt * 9;
      }
    }
  }

  for (let i = world.floatingFx.length - 1; i >= 0; i -= 1) {
    const fx = world.floatingFx[i];
    fx.life -= dt;
    fx.y -= dt * 13;
    if (fx.life <= 0) {
      world.floatingFx.splice(i, 1);
    }
  }

  return {
    arrivedInteraction,
    portalTriggered,
    footstepSurface,
    zoneChanged,
  };
}
