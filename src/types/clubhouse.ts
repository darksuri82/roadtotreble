import type { Player } from './player';
import type { PlayerRoleId } from './tactics';

export type ClubhouseZoneId = 'office' | 'locker' | 'pitch' | 'academy';

export type ClubhouseDirection = 'down' | 'up' | 'left' | 'right';

export type ClubhouseWeather = 'clear' | 'rain';

export type ClubhouseTimeOfDay = 'morning' | 'night';

/** Persisted minimal state stored on SeasonState (backward-compatible optional field) */
export interface ClubhouseState {
  lastEncouragedRound: number | null;
  lastEncouragedPlayerId: string | null;
  totalEncouragements: number;
}

export type GroundTileId =
  | 'void'
  | 'wall_top'
  | 'wall_face'
  | 'wall_window'
  | 'wall_door'
  | 'oak_floor'
  | 'oak_rug'
  | 'corridor_stone'
  | 'locker_rubber'
  | 'medical_tile'
  | 'gravel_path'
  | 'grass_light'
  | 'grass_dark'
  | 'grass_line_h'
  | 'grass_line_v'
  | 'grass_line_tl'
  | 'grass_line_tr'
  | 'grass_line_bl'
  | 'grass_line_br'
  | 'grass_spot'
  | 'academy_light'
  | 'academy_dark'
  | 'fence_h'
  | 'hedge';

export type PropKind =
  | 'tactical_whiteboard'
  | 'manager_desk'
  | 'trophy_cabinet'
  | 'bookshelf'
  | 'potted_plant'
  | 'club_banner'
  | 'locker_bank'
  | 'locker_bench'
  | 'tactics_tv'
  | 'water_cooler'
  | 'medical_bed'
  | 'first_aid_cabinet'
  | 'training_cones'
  | 'mini_goal_left'
  | 'mini_goal_right'
  | 'ball_rack'
  | 'floodlight_base'
  | 'tree_trunk'
  | 'scout_desk'
  | 'notice_board'
  | 'outdoor_bench';

export type OverheadKind =
  | 'door_arch'
  | 'tree_canopy'
  | 'floodlight_head'
  | 'building_eave';

export type ClubhouseTriggerKind =
  | 'whiteboard'
  | 'trophy_cabinet'
  | 'manager_desk'
  | 'medical_station'
  | 'training_cones'
  | 'scout_desk';

export interface PropPlacement {
  id: string;
  kind: PropKind;
  /** Top-left tile X */
  tx: number;
  /** Top-left tile Y */
  ty: number;
  wTiles: number;
  hTiles: number;
  /** Pixel foot Y used for Y-sorting against characters */
  footY: number;
  solid: boolean;
  zone: ClubhouseZoneId;
}

export interface OverheadPlacement {
  id: string;
  kind: OverheadKind;
  tx: number;
  ty: number;
  wTiles: number;
  hTiles: number;
  zone: ClubhouseZoneId;
}

export interface ClubhouseTrigger {
  id: string;
  kind: ClubhouseTriggerKind;
  zone: ClubhouseZoneId;
  /** Prop tile center */
  tx: number;
  ty: number;
  /** Guaranteed walkable tile where manager stands to interact */
  interactTx: number;
  interactTy: number;
  label: string;
  subtitle: string;
}

export interface ClubhouseZoneRect {
  id: ClubhouseZoneId;
  name: string;
  shortName: string;
  minTx: number;
  maxTx: number;
  minTy: number;
  maxTy: number;
  warpTx: number;
  warpTy: number;
  isOutdoor: boolean;
}

export interface GridPoint {
  tx: number;
  ty: number;
}

export interface NpcSlotSpec {
  id: string;
  zone: ClubhouseZoneId;
  tx: number;
  ty: number;
  dir: ClubhouseDirection;
  routine: ClubhouseNpcRoutine;
  /** Optional paired slot ID for 2-player passing drills */
  partnerSlotId?: string;
  /** Optional wander / dribble patrol bounds in tiles */
  patrolBounds?: { minTx: number; maxTx: number; minTy: number; maxTy: number };
}

/** 5-layer JSON-friendly map schema (drop-in ready for external tilesets) */
export interface ClubhouseMapData {
  width: number;
  height: number;
  tileSize: number;
  spawn: GridPoint;
  zones: Record<ClubhouseZoneId, ClubhouseZoneRect>;
  layers: {
    ground: GroundTileId[][];
    props: PropPlacement[];
    overhead: OverheadPlacement[];
    collision: boolean[][];
    triggers: ClubhouseTrigger[];
  };
  npcSlots: {
    medical: NpcSlotSpec[];
    pitch: NpcSlotSpec[];
    locker: NpcSlotSpec[];
    academy: NpcSlotSpec[];
  };
}

export interface PropRenderOptions {
  clubPrimary: string;
  clubSecondary: string;
  trophyCount: number;
  formationMagnetCoords?: ReadonlyArray<readonly [number, number]>;
  isNight: boolean;
  timeSec: number;
}

/** Adapter interface enabling future drop-in replacement via public/assets/rpg/tileset.png */
export interface ClubhouseTilesetAdapter {
  readonly sourceKind: 'procedural' | 'png';
  readonly tileSize: number;
  drawGroundTile(
    ctx: CanvasRenderingContext2D,
    tileId: GroundTileId,
    dx: number,
    dy: number,
    tx: number,
    ty: number,
    clubPrimary: string,
    clubSecondary: string,
  ): void;
  drawProp(
    ctx: CanvasRenderingContext2D,
    prop: PropPlacement,
    dx: number,
    dy: number,
    opts: PropRenderOptions,
  ): void;
  drawOverhead(
    ctx: CanvasRenderingContext2D,
    item: OverheadPlacement,
    dx: number,
    dy: number,
    opts: PropRenderOptions,
  ): void;
}

export type ClubhouseNpcRoleTag =
  | 'injured'
  | 'focused'
  | 'role_assigned'
  | 'potm'
  | 'star'
  | 'starter'
  | 'bench'
  | 'academy';

export type ClubhouseNpcRoutine =
  | 'medical_rest'
  | 'bench_sit'
  | 'locker_wander'
  | 'pitch_pass'
  | 'pitch_dribble'
  | 'academy_drill';

export type ClubhouseNpcBadgeIcon = 'talk' | 'focus' | 'injured' | 'star' | null;

export interface ClubhouseNpcDialogue {
  npcId: string;
  playerId: string;
  hasExclamation: boolean;
  moodTag: string;
  headline: string;
  lines: string[];
  encouragedReply: string;
  rewardPreview: string;
}

export interface ClubhouseNpcEntity {
  id: string;
  player: Player;
  zone: ClubhouseZoneId;
  slotId: string;
  /** Pixel position (foot center) */
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  targetX: number;
  targetY: number;
  dir: ClubhouseDirection;
  animPhase: number;
  waitTimer: number;
  routine: ClubhouseNpcRoutine;
  partnerNpcId?: string;
  patrolBounds?: { minTx: number; maxTx: number; minTy: number; maxTy: number };
  roleTag: ClubhouseNpcRoleTag;
  assignedRoleId?: PlayerRoleId;
  assignedRoleLabel?: string;
  badgeIcon: ClubhouseNpcBadgeIcon;
  hasExclamation: boolean;
  isAcademyYouth: boolean;
  isInjured: boolean;
  isFocused: boolean;
  isPotm: boolean;
  morale: number;
  injuryLabel?: string;
  injuryMatchesRemaining?: number;
  visualSeed: number;
  dialogue: ClubhouseNpcDialogue;
  heartFxTimer: number;
}

export interface ClubhouseDrillBall {
  id: string;
  ownerNpcId: string;
  partnerNpcId?: string;
  x: number;
  y: number;
  z: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number; // 0..1
  duration: number;
  mode: 'pass' | 'dribble';
  spinAngle: number;
}

export interface ClubhouseFloatingFx {
  id: string;
  kind: 'heart' | 'sparkle' | 'zzz';
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

export interface ClubhouseManagerActor {
  /** Pixel position (foot center) */
  x: number;
  y: number;
  dir: ClubhouseDirection;
  animPhase: number;
  isMoving: boolean;
  stepSfxTimer: number;
  zone: ClubhouseZoneId;
  isOutdoorOutfit: boolean;
  path: GridPoint[];
  pathIndex: number;
  targetRingTile: GridPoint | null;
  targetRingTimer: number;
  pendingInteraction: ClubhousePendingInteraction | null;
}

export type ClubhousePendingInteraction =
  | { kind: 'trigger'; triggerId: string }
  | { kind: 'npc'; npcId: string };

export interface ClubhouseWorld {
  map: ClubhouseMapData;
  manager: ClubhouseManagerActor;
  npcs: ClubhouseNpcEntity[];
  balls: ClubhouseDrillBall[];
  floatingFx: ClubhouseFloatingFx[];
  timeSec: number;
  weather: ClubhouseWeather;
  timeOfDay: ClubhouseTimeOfDay;
}

export interface ClubhouseEncouragementResult {
  applied: boolean;
  reason?: 'already_used_this_round' | 'no_season' | 'player_not_found';
  rewardType?: 'morale' | 'condition' | 'academy_motivation';
  rewardLabel?: string;
  moraleBefore?: number;
  moraleAfter?: number;
}
