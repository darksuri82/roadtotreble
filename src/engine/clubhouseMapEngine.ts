import {
  clampMorale,
  createDefaultCondition,
  isPlayerActivelyInjured,
} from './conditionEngine';
import { getYouthScoutReport } from './youthAcademyEngine';
import type {
  ClubhouseDirection,
  ClubhouseDrillBall,
  ClubhouseEncouragementResult,
  ClubhouseMapData,
  ClubhouseNpcBadgeIcon,
  ClubhouseNpcDialogue,
  ClubhouseNpcEntity,
  ClubhouseNpcRoleTag,
  ClubhousePendingInteraction,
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

export const CAMPUS_MAP_WIDTH = 36;
export const CAMPUS_MAP_HEIGHT = 24;
export const CAMPUS_LOGICAL_WIDTH = CAMPUS_MAP_WIDTH * CLUBHOUSE_TILE_SIZE; // 576
export const CAMPUS_LOGICAL_HEIGHT = CAMPUS_MAP_HEIGHT * CLUBHOUSE_TILE_SIZE; // 384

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
      typeof raw.lastEncouragedRound === 'number' && Number.isFinite(raw.lastEncouragedRound)
        ? Math.round(raw.lastEncouragedRound)
        : null,
    lastEncouragedPlayerId:
      typeof raw.lastEncouragedPlayerId === 'string' && raw.lastEncouragedPlayerId.length > 0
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
 * - Academy youth: motivation flag & round usage without inflating hidden caps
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
  const academyPlayer = (season.academyYouth ?? []).find((p) => p.id === playerId);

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

  // Already at max morale (+5): apply mild condition/fatigue relief instead of permanent stat inflation
  const nextCond = { ...prevCond };
  let rewardLabel = '최고 사기 유지 · 컨디션 안정';
  if (nextCond.consecutiveMatchesPlayed > 0) {
    nextCond.consecutiveMatchesPlayed = Math.max(0, nextCond.consecutiveMatchesPlayed - 1);
    rewardLabel = '체력·컨디션 회복 (연전 피로 완화)';
  } else if (
    nextCond.injury &&
    nextCond.injury.matchesRemaining === 0 &&
    nextCond.injury.recoveryMatchesRemaining > 0
  ) {
    nextCond.injury = {
      ...nextCond.injury,
      recoveryMatchesRemaining: Math.max(0, nextCond.injury.recoveryMatchesRemaining - 1),
    };
    rewardLabel = '복귀 컨디션 회복 (-1경기)';
  } else if (nextCond.recentGoalDrought > 0) {
    nextCond.recentGoalDrought = Math.max(0, nextCond.recentGoalDrought - 1);
    rewardLabel = '컨디션 안정 (득점 부담 완화)';
  } else if (nextCond.consecutiveBenchMatches > 0) {
    nextCond.consecutiveBenchMatches = Math.max(0, nextCond.consecutiveBenchMatches - 1);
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

/** Deterministic string hash for stable NPC placement/dialogue per round */
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function tileToPixelCenter(tx: number, ty: number): { x: number; y: number } {
  return {
    x: tx * CLUBHOUSE_TILE_SIZE + CLUBHOUSE_TILE_SIZE / 2,
    y: ty * CLUBHOUSE_TILE_SIZE + CLUBHOUSE_TILE_SIZE - 2,
  };
}

export function pixelToTile(x: number, y: number): GridPoint {
  return {
    tx: Math.max(0, Math.min(CAMPUS_MAP_WIDTH - 1, Math.floor(x / CLUBHOUSE_TILE_SIZE))),
    ty: Math.max(0, Math.min(CAMPUS_MAP_HEIGHT - 1, Math.floor(y / CLUBHOUSE_TILE_SIZE))),
  };
}

let cachedCampusMap: ClubhouseMapData | null = null;

/**
 * Builds the 5-layer seamless 36x24 Campus Map (Office, Locker/Medical, Training Pitch, Youth Academy).
 */
export function buildClubhouseCampusMap(): ClubhouseMapData {
  if (cachedCampusMap) return cachedCampusMap;

  const W = CAMPUS_MAP_WIDTH;
  const H = CAMPUS_MAP_HEIGHT;
  const ground: GroundTileId[][] = Array.from({ length: H }, () =>
    Array.from({ length: W }, () => 'void' as GroundTileId),
  );
  const collision: boolean[][] = Array.from({ length: H }, () =>
    Array.from({ length: W }, () => false),
  );

  const setTile = (tx: number, ty: number, tile: GroundTileId, solid: boolean) => {
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return;
    ground[ty][tx] = tile;
    collision[ty][tx] = solid;
  };

  // 1) Base building interior (ty 0..11)
  for (let ty = 0; ty <= 11; ty += 1) {
    for (let tx = 0; tx < W; tx += 1) {
      if (ty === 0) {
        setTile(tx, ty, 'wall_top', true);
      } else if (tx === 0 || tx === W - 1) {
        setTile(tx, ty, 'wall_top', true);
      } else if (ty === 1) {
        const isWin = tx === 6 || tx === 7 || tx === 10 || tx === 15 || tx === 29 || tx === 33;
        setTile(tx, ty, isWin ? 'wall_window' : 'wall_face', true);
      } else if (ty === 11) {
        setTile(tx, ty, 'wall_face', true);
      } else if (tx < 17) {
        // Manager office oak wood floor + central rug
        const isRug = tx >= 5 && tx <= 11 && ty >= 4 && ty <= 8;
        setTile(tx, ty, isRug ? 'oak_rug' : 'oak_floor', false);
      } else if (tx === 17) {
        // Interior partition between Office & Locker Room
        setTile(tx, ty, 'wall_top', true);
      } else if (tx <= 27) {
        setTile(tx, ty, 'locker_rubber', false);
      } else if (tx === 28) {
        setTile(tx, ty, 'wall_top', true);
      } else {
        setTile(tx, ty, 'medical_tile', false);
      }
    }
  }

  // Wide hallway archway between Office <-> Locker Room (tx=17, ty=5..7)
  for (let ty = 5; ty <= 7; ty += 1) {
    setTile(17, ty, 'corridor_stone', false);
  }
  // Wide medical doorway between Locker <-> Medical (tx=28, ty=5..7)
  for (let ty = 5; ty <= 7; ty += 1) {
    setTile(28, ty, 'corridor_stone', false);
  }
  // Wide south exit doors to outdoor promenade (ty=11)
  for (const tx of [7, 8, 9, 23, 24, 25]) {
    setTile(tx, 11, 'wall_door', false);
  }

  // 2) Outdoor grounds (ty 12..23)
  for (let ty = 12; ty < H; ty += 1) {
    for (let tx = 0; tx < W; tx += 1) {
      if (tx === 0 || tx === W - 1 || ty === H - 1) {
        setTile(tx, ty, ty === H - 1 && tx > 2 && tx < W - 3 && tx % 3 !== 0 ? 'fence_h' : 'hedge', true);
        continue;
      }
      if (ty === 12) {
        setTile(tx, ty, 'gravel_path', false);
        continue;
      }
      if (tx === 19) {
        setTile(tx, ty, 'gravel_path', false);
        continue;
      }
      if (tx <= 18) {
        // Main outdoor training pitch (2-tone mowed stripes + chalk markings)
        const light = Math.floor(tx / 2) % 2 === 0;
        let tile: GroundTileId = light ? 'grass_light' : 'grass_dark';
        if (tx === 3 && ty === 14) tile = 'grass_line_tl';
        else if (tx === 16 && ty === 14) tile = 'grass_line_tr';
        else if (tx === 3 && ty === 21) tile = 'grass_line_bl';
        else if (tx === 16 && ty === 21) tile = 'grass_line_br';
        else if ((ty === 14 || ty === 21) && tx > 3 && tx < 16) tile = 'grass_line_h';
        else if ((tx === 3 || tx === 16) && ty > 14 && ty < 21) tile = 'grass_line_v';
        else if (tx === 9 && ty > 14 && ty < 21) tile = ty === 17 ? 'grass_spot' : 'grass_line_v';
        setTile(tx, ty, tile, false);
      } else {
        // Youth academy training pitch
        const light = Math.floor((tx - 20) / 2) % 2 === 0;
        let tile: GroundTileId = light ? 'academy_light' : 'academy_dark';
        if (tx === 21 && ty === 15) tile = 'grass_line_tl';
        else if (tx === 32 && ty === 15) tile = 'grass_line_tr';
        else if (tx === 21 && ty === 21) tile = 'grass_line_bl';
        else if (tx === 32 && ty === 21) tile = 'grass_line_br';
        else if ((ty === 15 || ty === 21) && tx > 21 && tx < 32) tile = 'grass_line_h';
        else if ((tx === 21 || tx === 32) && ty > 15 && ty < 21) tile = 'grass_line_v';
        setTile(tx, ty, tile, false);
      }
    }
  }

  // 3) Props Layer (with automatic collision stamping)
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
    solidStartRowOffset = 0,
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
      for (let py = ty + solidStartRowOffset; py < ty + hTiles; py += 1) {
        for (let px = tx; px < tx + wTiles; px += 1) {
          if (py >= 0 && py < H && px >= 0 && px < W) {
            collision[py][px] = true;
          }
        }
      }
    }
  };

  // Office props
  addProp('prop_whiteboard', 'tactical_whiteboard', 3, 1, 3, 2, true, 'office');
  addProp('prop_club_banner', 'club_banner', 8, 1, 1, 1, true, 'office');
  addProp('prop_trophy_cabinet', 'trophy_cabinet', 11, 1, 3, 2, true, 'office');
  addProp('prop_bookshelf', 'bookshelf', 1, 3, 2, 2, true, 'office');
  addProp('prop_manager_desk', 'manager_desk', 7, 5, 3, 2, true, 'office');
  addProp('prop_office_plant_1', 'potted_plant', 1, 9, 1, 1, true, 'office');
  addProp('prop_office_plant_2', 'potted_plant', 15, 2, 1, 1, true, 'office');

  // Locker & Medical props
  addProp('prop_locker_1', 'locker_bank', 19, 1, 2, 2, true, 'locker');
  addProp('prop_locker_2', 'locker_bank', 22, 1, 2, 2, true, 'locker');
  addProp('prop_tactics_tv', 'tactics_tv', 25, 1, 2, 1, true, 'locker');
  addProp('prop_water_cooler', 'water_cooler', 18, 3, 1, 1, true, 'locker');
  addProp('prop_locker_bench_1', 'locker_bench', 20, 5, 2, 1, true, 'locker');
  addProp('prop_locker_bench_2', 'locker_bench', 24, 5, 2, 1, true, 'locker');
  addProp('prop_first_aid', 'first_aid_cabinet', 32, 1, 1, 1, true, 'locker');
  addProp('prop_med_bed_1', 'medical_bed', 31, 3, 2, 1, true, 'locker');
  addProp('prop_med_bed_2', 'medical_bed', 31, 7, 2, 1, true, 'locker');
  addProp('prop_med_plant', 'potted_plant', 34, 2, 1, 1, true, 'locker');

  // Promenade & outdoor framing props
  addProp('prop_flood_1', 'floodlight_base', 1, 12, 1, 1, true, 'pitch');
  addProp('prop_flood_2', 'floodlight_base', 18, 12, 1, 1, true, 'pitch');
  addProp('prop_flood_3', 'floodlight_base', 34, 12, 1, 1, true, 'academy');
  addProp('prop_bench_ext_1', 'outdoor_bench', 12, 12, 2, 1, true, 'pitch');
  addProp('prop_bench_ext_2', 'outdoor_bench', 28, 12, 2, 1, true, 'academy');
  addProp('prop_tree_1', 'tree_trunk', 19, 13, 1, 1, true, 'academy');
  addProp('prop_tree_2', 'tree_trunk', 19, 21, 1, 1, true, 'academy');

  // Main Training Pitch props
  addProp('prop_ball_rack_main', 'ball_rack', 3, 13, 1, 1, true, 'pitch');
  addProp('prop_training_cones', 'training_cones', 6, 14, 2, 1, true, 'pitch');
  addProp('prop_goal_main_l', 'mini_goal_left', 2, 16, 1, 3, true, 'pitch');
  addProp('prop_goal_main_r', 'mini_goal_right', 17, 16, 1, 3, true, 'pitch');

  // Youth Academy Pitch props
  addProp('prop_scout_desk', 'scout_desk', 21, 13, 2, 2, true, 'academy');
  addProp('prop_notice_board', 'notice_board', 24, 13, 2, 1, true, 'academy');
  addProp('prop_ball_rack_youth', 'ball_rack', 27, 13, 1, 1, true, 'academy');
  addProp('prop_cones_youth', 'training_cones', 29, 14, 2, 1, true, 'academy');
  addProp('prop_goal_youth_r', 'mini_goal_right', 33, 16, 1, 3, true, 'academy');

  // 4) Overhead Layer (rendered above characters for natural depth)
  const overhead: OverheadPlacement[] = [
    { id: 'ov_arch_office_locker', kind: 'door_arch', tx: 17, ty: 5, wTiles: 1, hTiles: 1, zone: 'office' },
    { id: 'ov_arch_med', kind: 'door_arch', tx: 28, ty: 5, wTiles: 1, hTiles: 1, zone: 'locker' },
    { id: 'ov_door_pitch', kind: 'door_arch', tx: 7, ty: 11, wTiles: 3, hTiles: 1, zone: 'office' },
    { id: 'ov_door_academy', kind: 'door_arch', tx: 23, ty: 11, wTiles: 3, hTiles: 1, zone: 'locker' },
    { id: 'ov_flood_1', kind: 'floodlight_head', tx: 1, ty: 10, wTiles: 1, hTiles: 1, zone: 'pitch' },
    { id: 'ov_flood_2', kind: 'floodlight_head', tx: 18, ty: 10, wTiles: 1, hTiles: 1, zone: 'pitch' },
    { id: 'ov_flood_3', kind: 'floodlight_head', tx: 34, ty: 10, wTiles: 1, hTiles: 1, zone: 'academy' },
    { id: 'ov_tree_1', kind: 'tree_canopy', tx: 18, ty: 11, wTiles: 2, hTiles: 2, zone: 'academy' },
    { id: 'ov_tree_2', kind: 'tree_canopy', tx: 18, ty: 19, wTiles: 2, hTiles: 2, zone: 'academy' },
  ];

  // 5) Interactive Triggers (every interactTx/interactTy is guaranteed walkable)
  const triggers: ClubhouseTrigger[] = [
    {
      id: 'trig_whiteboard',
      kind: 'whiteboard',
      zone: 'office',
      tx: 4,
      ty: 2,
      interactTx: 4,
      interactTy: 3,
      label: '전술 화이트보드',
      subtitle: '포메이션 · 선수 개별 역할 · 전술실 열기',
    },
    {
      id: 'trig_trophy_cabinet',
      kind: 'trophy_cabinet',
      zone: 'office',
      tx: 12,
      ty: 2,
      interactTx: 12,
      interactTy: 3,
      label: '구단 트로피 진열장',
      subtitle: '획득한 우승 트로피 · 레거시 기록 확인',
    },
    {
      id: 'trig_manager_desk',
      kind: 'manager_desk',
      zone: 'office',
      tx: 8,
      ty: 6,
      interactTx: 8,
      interactTy: 7,
      label: '감독 집무실 책상',
      subtitle: '다음 경기 브리핑 · 스쿼드 현황 요약',
    },
    {
      id: 'trig_medical_station',
      kind: 'medical_station',
      zone: 'locker',
      tx: 31,
      ty: 3,
      interactTx: 30,
      interactTy: 4,
      label: '메디컬 리햅 스테이션',
      subtitle: '부상 선수 치료 현황 · 복귀 일정 점검',
    },
    {
      id: 'trig_training_cones',
      kind: 'training_cones',
      zone: 'pitch',
      tx: 6,
      ty: 14,
      interactTx: 6,
      interactTy: 15,
      label: '야외 훈련 코치 콘',
      subtitle: '집중 육성 · 훈련장 바로 열기 (Phase 2 미니 드릴 예정)',
    },
    {
      id: 'trig_scout_desk',
      kind: 'scout_desk',
      zone: 'academy',
      tx: 21,
      ty: 14,
      interactTx: 22,
      interactTy: 15,
      label: '유스 스카우트 데스크',
      subtitle: '성골 유스 원석 점검 · 아카데미 열기',
    },
  ];

  const zones: Record<ClubhouseZoneId, ClubhouseZoneRect> = {
    office: {
      id: 'office',
      name: '감독실 · 전술실',
      shortName: '감독실',
      minTx: 1,
      maxTx: 17,
      minTy: 1,
      maxTy: 11,
      warpTx: 8,
      warpTy: 8,
      isOutdoor: false,
    },
    locker: {
      id: 'locker',
      name: '라커룸 · 메디컬',
      shortName: '라커룸',
      minTx: 18,
      maxTx: 34,
      minTy: 1,
      maxTy: 11,
      warpTx: 22,
      warpTy: 8,
      isOutdoor: false,
    },
    pitch: {
      id: 'pitch',
      name: '야외 훈련장',
      shortName: '훈련장',
      minTx: 1,
      maxTx: 18,
      minTy: 12,
      maxTy: 22,
      warpTx: 8,
      warpTy: 13,
      isOutdoor: true,
    },
    academy: {
      id: 'academy',
      name: '유스 아카데미 구장',
      shortName: '유스 구장',
      minTx: 19,
      maxTx: 34,
      minTy: 12,
      maxTy: 22,
      warpTx: 23,
      warpTy: 15,
      isOutdoor: true,
    },
  };

  const npcSlots: ClubhouseMapData['npcSlots'] = {
    medical: [
      { id: 'med_bed_1', zone: 'locker', tx: 31, ty: 3, dir: 'down', routine: 'medical_rest' },
      { id: 'med_bed_2', zone: 'locker', tx: 31, ty: 7, dir: 'down', routine: 'medical_rest' },
      { id: 'med_chair_3', zone: 'locker', tx: 30, ty: 9, dir: 'left', routine: 'bench_sit' },
    ],
    pitch: [
      {
        id: 'pitch_pass_a1',
        zone: 'pitch',
        tx: 5,
        ty: 17,
        dir: 'right',
        routine: 'pitch_pass',
        partnerSlotId: 'pitch_pass_a2',
      },
      {
        id: 'pitch_pass_a2',
        zone: 'pitch',
        tx: 11,
        ty: 17,
        dir: 'left',
        routine: 'pitch_pass',
        partnerSlotId: 'pitch_pass_a1',
      },
      {
        id: 'pitch_pass_b1',
        zone: 'pitch',
        tx: 7,
        ty: 20,
        dir: 'right',
        routine: 'pitch_pass',
        partnerSlotId: 'pitch_pass_b2',
      },
      {
        id: 'pitch_pass_b2',
        zone: 'pitch',
        tx: 13,
        ty: 20,
        dir: 'left',
        routine: 'pitch_pass',
        partnerSlotId: 'pitch_pass_b1',
      },
      {
        id: 'pitch_drib_1',
        zone: 'pitch',
        tx: 13,
        ty: 15,
        dir: 'down',
        routine: 'pitch_dribble',
        patrolBounds: { minTx: 11, maxTx: 15, minTy: 15, maxTy: 18 },
      },
      {
        id: 'pitch_drib_2',
        zone: 'pitch',
        tx: 5,
        ty: 19,
        dir: 'up',
        routine: 'pitch_dribble',
        patrolBounds: { minTx: 4, maxTx: 7, minTy: 18, maxTy: 20 },
      },
    ],
    locker: [
      { id: 'lock_bench_1', zone: 'locker', tx: 20, ty: 6, dir: 'down', routine: 'bench_sit' },
      { id: 'lock_bench_2', zone: 'locker', tx: 24, ty: 6, dir: 'down', routine: 'bench_sit' },
      {
        id: 'lock_wander_1',
        zone: 'locker',
        tx: 19,
        ty: 4,
        dir: 'down',
        routine: 'locker_wander',
        patrolBounds: { minTx: 18, maxTx: 21, minTy: 3, maxTy: 4 },
      },
      {
        id: 'lock_wander_2',
        zone: 'locker',
        tx: 23,
        ty: 4,
        dir: 'down',
        routine: 'locker_wander',
        patrolBounds: { minTx: 22, maxTx: 26, minTy: 3, maxTy: 4 },
      },
      {
        id: 'lock_wander_3',
        zone: 'locker',
        tx: 26,
        ty: 7,
        dir: 'left',
        routine: 'locker_wander',
        patrolBounds: { minTx: 25, maxTx: 27, minTy: 6, maxTy: 9 },
      },
      {
        id: 'lock_wander_4',
        zone: 'locker',
        tx: 19,
        ty: 9,
        dir: 'right',
        routine: 'locker_wander',
        patrolBounds: { minTx: 18, maxTx: 21, minTy: 8, maxTy: 9 },
      },
    ],
    academy: [
      {
        id: 'acad_pass_1',
        zone: 'academy',
        tx: 23,
        ty: 18,
        dir: 'right',
        routine: 'academy_drill',
        partnerSlotId: 'acad_pass_2',
      },
      {
        id: 'acad_pass_2',
        zone: 'academy',
        tx: 29,
        ty: 18,
        dir: 'left',
        routine: 'academy_drill',
        partnerSlotId: 'acad_pass_1',
      },
      {
        id: 'acad_drib_3',
        zone: 'academy',
        tx: 26,
        ty: 20,
        dir: 'up',
        routine: 'academy_drill',
        patrolBounds: { minTx: 23, maxTx: 30, minTy: 19, maxTy: 20 },
      },
    ],
  };

  cachedCampusMap = {
    width: W,
    height: H,
    tileSize: CLUBHOUSE_TILE_SIZE,
    spawn: { tx: 8, ty: 8 },
    zones,
    layers: {
      ground,
      props,
      overhead,
      collision,
      triggers,
    },
    npcSlots,
  };
  return cachedCampusMap;
}

export function getZoneAtTile(
  map: ClubhouseMapData,
  tx: number,
  ty: number,
): ClubhouseZoneId {
  for (const id of ['office', 'locker', 'pitch', 'academy'] as const) {
    const z = map.zones[id];
    if (tx >= z.minTx && tx <= z.maxTx && ty >= z.minTy && ty <= z.maxTy) {
      return id;
    }
  }
  if (ty <= 11) {
    return tx <= 17 ? 'office' : 'locker';
  }
  return tx <= 18 ? 'pitch' : 'academy';
}

export function isTileWalkable(
  map: ClubhouseMapData,
  tx: number,
  ty: number,
): boolean {
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return false;
  return !map.layers.collision[ty][tx];
}

/** Finds nearest walkable tile around a target tile (useful when clicking a solid prop or NPC). */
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
 * Pure TypeScript, zero DOM dependency.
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

/**
 * Generates contextual Korean dialogue based on REAL player state (role familiarity,
 * focused development, injury remaining matches, recent match rating, bench streak, POTM, youth scout).
 */
export function generateNpcDialogueForPlayer(params: {
  player: Player;
  state: GameState;
  roleTag: ClubhouseNpcRoleTag;
  assignedRoleLabel?: string;
  assignedRoleFamiliarity?: number;
  hasExclamation: boolean;
  isAcademyYouth: boolean;
  morale: number;
  injuryLabel?: string;
  injuryMatchesRemaining?: number;
  consecutiveBenchMatches: number;
  avgRating?: number;
  goals?: number;
  assists?: number;
}): ClubhouseNpcDialogue {
  const {
    player,
    roleTag,
    assignedRoleLabel,
    assignedRoleFamiliarity,
    hasExclamation,
    isAcademyYouth,
    morale,
    injuryLabel,
    injuryMatchesRemaining,
    consecutiveBenchMatches,
    avgRating,
    goals,
    assists,
  } = params;

  const rewardPreview = isAcademyYouth
    ? '유스 사기 고취 · 훈련 집중도 상승'
    : morale < 5
      ? '선택 선수 사기 +1'
      : '체력·컨디션 회복 (피로 완화)';

  if (roleTag === 'injured') {
    const rem = Math.max(1, injuryMatchesRemaining ?? 1);
    return {
      npcId: `npc_${player.id}`,
      playerId: player.id,
      hasExclamation,
      moodTag: `재활 치료 중 (${rem}경기 남음)`,
      headline: `${player.name} · 메디컬 룸`,
      lines: [
        `감독님, ${injuryLabel ?? '부상'} 회복 치료가 순조롭습니다. 아이싱 꾸준히 하고 있어요.`,
        `앞으로 ${rem}경기만 더 재활하면 다시 그라운드로 복귀할 수 있습니다!`,
      ],
      encouragedReply:
        '직접 찾아와 격려해 주셔서 큰 힘이 됩니다! 완벽한 몸 상태로 돌아오겠습니다.',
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
        `감독님! 1군 선배들 훈련하는 걸 보면서 매일 볼 터치를 다듬고 있습니다.`,
        `스카우트 평가(${report.comment})에 걸맞게 언제든 콜업되면 즉시 뛸 준비가 되어 있어요!`,
      ],
      encouragedReply:
        '감독님이 직접 봐주셔서 가슴이 뜁니다! 오늘 슈팅 연습 한 세트 더 하고 들어가겠습니다!',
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
        `이달의 선수 선정 이후 발끝 감각이 최고조입니다! 패스든 슈팅이든 다 들어갈 것 같아요.`,
        `이번 라운드에도 팀 승리를 이끌어 보이겠습니다, 감독님!`,
      ],
      encouragedReply:
        '믿고 맡겨주신 덕분입니다! 다음 경기도 확실하게 터뜨려 보겠습니다!',
      rewardPreview,
    };
  }

  if (roleTag === 'focused' || roleTag === 'role_assigned') {
    const fam = Math.round(assignedRoleFamiliarity ?? ROLE_FAMILIARITY_INITIAL);
    const devProg = player.roleDev?.progress ?? 0;
    const devPct = Math.min(99, Math.round((devProg / 4.5) * 100));
    const roleText = assignedRoleLabel
      ? `'${assignedRoleLabel}' 역할 호흡이 ${fam}%까지 올라왔습니다.`
      : '집중 육성 세션 덕분에 볼 터치와 판단 속도가 부쩍 빨라졌어요.';
    const growthLine =
      devPct > 15
        ? `세부 능력치 특화 성장도 약 ${devPct}%가량 쌓여서 곧 눈에 띄는 변화가 나올 것 같습니다!`
        : '오늘 훈련에서 동료들과 패스 타이밍을 완벽하게 맞춰보겠습니다!';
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
      encouragedReply:
        '감독님의 조언이 딱 머리에 들어왔습니다! 다음 경기에서 바로 증명해 보이겠습니다!',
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
        `최근 ${consecutiveBenchMatches}경기 벤치에서 경기를 지켜보며 몸을 단단히 만들어 뒀습니다.`,
        '언제든 교체든 선발이든 투입해 주시면 경기 흐름을 바꿔놓을 자신 있습니다!',
      ],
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
      moodTag: '사기 침체 · 대화 필요',
      headline: `${player.name} · 라커룸`,
      lines: [
        '솔직히 최근 경기력이 기대에 못 미쳐서 조금 위축돼 있었습니다.',
        '훈련장에서 기본기부터 다시 끌어올려 보겠습니다.',
      ],
      encouragedReply:
        '감독님이 그렇게 말씀해 주시니 마음이 한결 가벼워졌어요. 다음 경기는 달라진 모습 보여드리겠습니다!',
      rewardPreview,
    };
  }

  if ((avgRating ?? 0) >= 7.2 || (goals ?? 0) >= 5 || (assists ?? 0) >= 4) {
    const statBits: string[] = [];
    if ((goals ?? 0) > 0) statBits.push(`${goals}골`);
    if ((assists ?? 0) > 0) statBits.push(`${assists}도움`);
    if ((avgRating ?? 0) > 0) statBits.push(`평점 ${(avgRating ?? 0).toFixed(1)}`);
    return {
      npcId: `npc_${player.id}`,
      playerId: player.id,
      hasExclamation,
      moodTag: '절정 폼 · 팀 핵심',
      headline: `${player.name} · ${roleTag === 'star' ? '에이스' : '주전'}`,
      lines: [
        `올 시즌 감각이 정말 좋습니다(${statBits.join(' · ')}). 동료들과의 호흡도 완벽해요.`,
        '이 흐름 그대로 이어가서 트로피까지 달려가 봅시다!',
      ],
      encouragedReply:
        '감사합니다, 감독님! 라커룸 분위기도 최고라 다음 경기도 자신 있습니다!',
      rewardPreview,
    };
  }

  return {
    npcId: `npc_${player.id}`,
    playerId: player.id,
    hasExclamation,
    moodTag: morale >= 2 ? '사기 좋음' : '정상 컨디션',
    headline: `${player.name} · ${player.mainPositions[0] ?? player.position}`,
    lines: [
      '오늘 훈련 분위기가 아주 좋습니다! 다음 라운드 준비도 차질 없이 진행 중이에요.',
      '감독님 전술 지시대로 경기장에서 100% 수행해 보이겠습니다.',
    ],
    encouragedReply:
      '격려 감사합니다, 감독님! 오늘 훈련 마무리까지 집중해서 해내겠습니다!',
    rewardPreview,
  };
}

/**
 * Dynamically maps the user's ACTUAL squad (injured, focused dev, role-assigned, starters, bench,
 * and academy youth) onto campus slots with 0 duplicate player IDs.
 */
export function buildCampusNpcsFromGameState(
  state: GameState,
  map: ClubhouseMapData = buildClubhouseCampusMap(),
): ClubhouseNpcEntity[] {
  const season = state.season;
  const condMap = season?.playerConditions ?? {};
  const focusedSet = new Set(season?.focusedDevelopmentPlayerIds ?? []);
  const roleByPlayerId = new Map<string, (typeof state.playerTactics extends undefined ? never : NonNullable<typeof state.playerTactics>['individualRoles'][number])>();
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

  const createEntity = (
    player: Player,
    slot: NpcSlotSpec,
    roleTag: ClubhouseNpcRoleTag,
    isAcademyYouth: boolean,
  ): ClubhouseNpcEntity => {
    const cond = condMap[player.id] ?? createDefaultCondition();
    const roleAssign = roleByPlayerId.get(player.id);
    const roleDef = roleAssign ? PLAYER_ROLE_DEFINITIONS[roleAssign.roleId] : undefined;
    const roleFamKey = roleAssign
      ? getRoleFamiliarityKey(player.id, roleAssign.roleId)
      : null;
    const roleFam =
      roleFamKey && season?.roleFamiliarity?.[roleFamKey] !== undefined
        ? season.roleFamiliarity[roleFamKey]
        : ROLE_FAMILIARITY_INITIAL;
    const stat = allStats[player.id];
    const avgRating =
      stat && stat.appearances > 0 ? stat.ratingSum / stat.appearances : undefined;

    const isInjured = !isAcademyYouth && isPlayerActivelyInjured(cond);
    const isFocused = !isAcademyYouth && focusedSet.has(player.id);
    const isPotm = !isAcademyYouth && potmSet.has(player.id);

    const pos =
      slot.routine === 'medical_rest'
        ? {
            x: slot.tx * map.tileSize + map.tileSize,
            y: slot.ty * map.tileSize + map.tileSize - 1,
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
      roleTag,
      assignedRoleLabel: roleDef?.name,
      assignedRoleFamiliarity: roleFam,
      hasExclamation: false,
      isAcademyYouth,
      morale: cond.morale,
      injuryLabel: cond.injury?.name,
      injuryMatchesRemaining: cond.injury?.matchesRemaining,
      consecutiveBenchMatches: cond.consecutiveBenchMatches,
      avgRating,
      goals: stat?.goals,
      assists: stat?.assists,
    });

    return {
      id: `npc_${player.id}`,
      player,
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

  // 1) Injured players -> Medical beds first!
  const injuredPlayers = fullSquad.filter((p) =>
    isPlayerActivelyInjured(condMap[p.id]),
  );
  for (let i = 0; i < injuredPlayers.length && i < map.npcSlots.medical.length; i += 1) {
    const p = injuredPlayers[i];
    if (placedIds.has(p.id)) continue;
    placedIds.add(p.id);
    entities.push(createEntity(p, map.npcSlots.medical[i], 'injured', false));
  }

  // 2) Outdoor training pitch: Focused dev -> Individual role / focal point -> Active starters fill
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
  // Ensure at least 4 players on the outdoor training pitch for lively passing drills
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

  for (let i = 0; i < pitchPriority.length && i < map.npcSlots.pitch.length; i += 1) {
    const entry = pitchPriority[i];
    if (placedIds.has(entry.player.id)) continue;
    placedIds.add(entry.player.id);
    entities.push(createEntity(entry.player, map.npcSlots.pitch[i], entry.tag, false));
  }

  // 3) Locker room: 4~6 remaining starters & rotation bench players
  const lockerCandidates = fullSquad
    .filter((p) => !placedIds.has(p.id))
    .sort((a, b) => {
      const aBench = condMap[a.id]?.consecutiveBenchMatches ?? 0;
      const bBench = condMap[b.id]?.consecutiveBenchMatches ?? 0;
      if (bBench !== aBench) return bBench - aBench;
      return b.ovr - a.ovr;
    });
  const lockerCount = Math.min(map.npcSlots.locker.length, Math.max(4, Math.min(6, lockerCandidates.length)));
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
    entities.push(createEntity(p, map.npcSlots.locker[i], tag, false));
  }

  // 4) Youth Academy pitch: actual season.academyYouth prospects (up to 3)
  const academyList = (season?.academyYouth ?? []).filter(
    (y): y is Player => Boolean(y && !placedIds.has(y.id)),
  );
  for (let i = 0; i < academyList.length && i < map.npcSlots.academy.length; i += 1) {
    const y = academyList[i];
    placedIds.add(y.id);
    entities.push(createEntity(y, map.npcSlots.academy[i], 'academy', true));
  }

  // Link passing partners based on slot specs
  const slotToNpc = new Map<string, ClubhouseNpcEntity>();
  for (const npc of entities) {
    slotToNpc.set(npc.slotId, npc);
  }
  const allSlots = [
    ...map.npcSlots.medical,
    ...map.npcSlots.pitch,
    ...map.npcSlots.locker,
    ...map.npcSlots.academy,
  ];
  for (const s of allSlots) {
    if (!s.partnerSlotId) continue;
    const a = slotToNpc.get(s.id);
    const b = slotToNpc.get(s.partnerSlotId);
    if (a && b) {
      a.partnerNpcId = b.id;
    }
  }

  // 5) Assign 2~3 featured `!` speech bubbles per round (deterministic per round)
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
    // Rotate cleanly every round
    const roundTie = hashStr(`${npc.player.id}:r${currentRound}`) % 29;
    return { npc, score: priority + roundTie };
  });

  scored.sort((a, b) => b.score - a.score);
  const targetCount = Math.min(3, Math.max(2, Math.min(entities.length, 3)));
  for (let i = 0; i < targetCount && i < scored.length; i += 1) {
    const chosen = scored[i].npc;
    chosen.hasExclamation = true;
    chosen.dialogue.hasExclamation = true;
    // 'talk' exclamation takes priority on head icon unless actively injured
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
  const isUclPhase = state.phase === 'ucl' || Boolean(season?.ucl && !season.ucl.completed);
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
        ownerNpcId: npc.id,
        x: npc.x + 6,
        y: npc.y + 2,
        z: 0,
        startX: npc.x,
        startY: npc.y,
        targetX: npc.x + 6,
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
  const map = buildClubhouseCampusMap();
  const npcs = buildCampusNpcsFromGameState(state, map);
  const spawnPx = tileToPixelCenter(map.spawn.tx, map.spawn.ty);
  const zone = getZoneAtTile(map, map.spawn.tx, map.spawn.ty);
  const atm = determineCampusAtmosphere(state);

  return {
    map,
    manager: {
      x: spawnPx.x,
      y: spawnPx.y,
      dir: 'down',
      animPhase: 0,
      isMoving: false,
      stepSfxTimer: 0,
      zone,
      isOutdoorOutfit: map.zones[zone].isOutdoor,
      path: [],
      pathIndex: 0,
      targetRingTile: null,
      targetRingTimer: 0,
      pendingInteraction: null,
    },
    npcs,
    balls: buildInitialDrillBalls(npcs),
    floatingFx: [],
    timeSec: 0,
    weather: atm.weather,
    timeOfDay: atm.timeOfDay,
  };
}

/** Issues an A* path command to a clicked world pixel coordinate (or NPC/trigger). */
export function commandManagerMoveToPixel(
  world: ClubhouseWorld,
  worldX: number,
  worldY: number,
): { startedPath: boolean; instantInteraction: ClubhousePendingInteraction | null } {
  const map = world.map;
  const startTile = pixelToTile(world.manager.x, world.manager.y);

  // 1) Check if user clicked an NPC directly
  let clickedNpc: ClubhouseNpcEntity | null = null;
  let bestNpcDist = 18;
  for (const npc of world.npcs) {
    const dist = Math.hypot(npc.x - worldX, npc.y - 8 - worldY);
    if (dist < bestNpcDist) {
      bestNpcDist = dist;
      clickedNpc = npc;
    }
  }

  if (clickedNpc) {
    const curDist = Math.hypot(clickedNpc.x - world.manager.x, clickedNpc.y - world.manager.y);
    if (curDist <= 28) {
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

  // 2) Check if user clicked near a facility trigger
  const clickTile = pixelToTile(worldX, worldY);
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
    if (dist <= 22) {
      world.manager.path = [];
      world.manager.pendingInteraction = null;
      return {
        startedPath: false,
        instantInteraction: { kind: 'trigger', triggerId: clickedTrigger.id },
      };
    }
    const dest = { tx: clickedTrigger.interactTx, ty: clickedTrigger.interactTy };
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

  // 3) Plain floor A* movement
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

/** 1-click zone warp shortcut (zero walking fatigue!). */
export function warpManagerToZone(
  world: ClubhouseWorld,
  zoneId: ClubhouseZoneId,
): void {
  const z = world.map.zones[zoneId];
  const px = tileToPixelCenter(z.warpTx, z.warpTy);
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
}

export function findNearestInteractable(
  world: ClubhouseWorld,
  maxDistPx = 30,
): ClubhousePendingInteraction | null {
  let best: ClubhousePendingInteraction | null = null;
  let bestDist = maxDistPx;

  for (const npc of world.npcs) {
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
  for (let i = 0; i < 4; i += 1) {
    world.floatingFx.push({
      id: `heart_${npcId}_${world.timeSec}_${i}`,
      kind: 'heart',
      x: npc.x + (i - 1.5) * 4.5,
      y: npc.y - 18 - i * 3,
      life: 1.45 + i * 0.15,
      maxLife: 1.45 + i * 0.15,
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
  const r = 4.2;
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
  moveX: number; // -1..1
  moveY: number; // -1..1
}

export interface StepClubhouseResult {
  arrivedInteraction: ClubhousePendingInteraction | null;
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
  const speed = 74; // crisp RPG walking speed (logical px/s)
  let arrivedInteraction: ClubhousePendingInteraction | null = null;
  let footstepSurface: 'indoor' | 'grass' | 'gravel' | null = null;

  const hasManualInput = Math.abs(input.moveX) > 0.08 || Math.abs(input.moveY) > 0.08;
  let vx = 0;
  let vy = 0;

  if (hasManualInput) {
    // Manual WASD overrides A* path smoothly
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
    if (dist <= 2.4) {
      mgr.x = targetPx.x;
      mgr.y = targetPx.y;
      mgr.pathIndex += 1;
      if (mgr.pathIndex >= mgr.path.length) {
        mgr.path = [];
        mgr.pathIndex = 0;
        if (mgr.pendingInteraction) {
          arrivedInteraction = mgr.pendingInteraction;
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
    // Axis-separated smooth collision sliding
    const nextX = mgr.x + vx * dt;
    if (canFootOccupy(map, nextX, mgr.y)) {
      mgr.x = nextX;
    }
    const nextY = mgr.y + vy * dt;
    if (canFootOccupy(map, mgr.x, nextY)) {
      mgr.y = nextY;
    }
    mgr.animPhase += dt * 7.5;
    mgr.stepSfxTimer -= dt;
    if (mgr.stepSfxTimer <= 0) {
      mgr.stepSfxTimer = 0.28;
      const t = pixelToTile(mgr.x, mgr.y);
      const tileId = map.layers.ground[t.ty]?.[t.tx] ?? 'oak_floor';
      if (
        tileId.startsWith('grass') ||
        tileId.startsWith('academy')
      ) {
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

  const curTile = pixelToTile(mgr.x, mgr.y);
  const newZone = getZoneAtTile(map, curTile.tx, curTile.ty);
  const zoneChanged = newZone !== mgr.zone ? newZone : null;
  if (zoneChanged) {
    mgr.zone = newZone;
    mgr.isOutdoorOutfit = map.zones[newZone].isOutdoor;
  }

  // Update NPC life routines
  const npcById = new Map(world.npcs.map((n) => [n.id, n]));
  for (const npc of world.npcs) {
    if (npc.heartFxTimer > 0) {
      npc.heartFxTimer = Math.max(0, npc.heartFxTimer - dt);
    }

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
      // Subtle ready-stance footwork bounce on the grass
      npc.animPhase += dt * 3.6;
      continue;
    }

    // Wander / Dribble routine within patrolBounds
    if (npc.patrolBounds) {
      const dx = npc.targetX - npc.x;
      const dy = npc.targetY - npc.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 2.2) {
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
        const npcSpeed = npc.routine === 'locker_wander' ? 22 : 38;
        npc.x += (dx / dist) * npcSpeed * dt;
        npc.y += (dy / dist) * npcSpeed * dt;
        npc.dir = directionFromDelta(dx, dy);
        npc.animPhase += dt * (npc.routine === 'locker_wander' ? 4.5 : 7.0);
      }
    }
  }

  // Update training pitch & academy drill footballs!
  for (const ball of world.balls) {
    if (ball.mode === 'pass' && ball.partnerNpcId) {
      ball.progress += dt / ball.duration;
      ball.spinAngle += dt * 11;
      if (ball.progress >= 1) {
        ball.progress = 0;
        // Reverse pass direction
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
      // Crisp parabolic loft arc
      ball.z = Math.sin(t * Math.PI) * 9.5;
    } else if (ball.mode === 'dribble') {
      const owner = npcById.get(ball.ownerNpcId);
      if (owner) {
        const leadX = owner.dir === 'right' ? 7 : owner.dir === 'left' ? -7 : 0;
        const leadY = owner.dir === 'down' ? 5 : owner.dir === 'up' ? -4 : 1;
        ball.x += (owner.x + leadX - ball.x) * Math.min(1, dt * 10);
        ball.y += (owner.y + leadY - ball.y) * Math.min(1, dt * 10);
        ball.z = Math.abs(Math.sin(owner.animPhase * 1.4)) * 2.5;
        ball.spinAngle += dt * 9;
      }
    }
  }

  // Update floating heart / sparkle particles
  for (let i = world.floatingFx.length - 1; i >= 0; i -= 1) {
    const fx = world.floatingFx[i];
    fx.life -= dt;
    fx.y -= dt * 12;
    if (fx.life <= 0) {
      world.floatingFx.splice(i, 1);
    }
  }

  return {
    arrivedInteraction,
    footstepSurface,
    zoneChanged,
  };
}
