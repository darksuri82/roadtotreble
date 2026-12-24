import type { CabinetThemeId } from './mastery';
import type { Player } from './player';
import type { PlayerRoleId } from './tactics';

export type ClubhouseSceneId = 'indoor' | 'outdoor';

export type ClubhouseZoneId = 'office' | 'locker' | 'pitch' | 'academy';

export type ClubhouseDirection = 'down' | 'up' | 'left' | 'right';

export type ClubhouseWeather = 'clear' | 'rain';

export type ClubhouseTimeOfDay = 'morning' | 'night';

export type ClubhouseDrillKind = 'rondo' | 'target';

export type ClubhouseDrillGrade = 'S' | 'A' | 'B' | 'C';

export interface ClubhouseDrillBestScores {
  rondo: number;
  target: number;
}

/** Persisted minimal state stored on SeasonState (backward-compatible optional field) */
export interface ClubhouseState {
  lastEncouragedRound: number | null;
  lastEncouragedPlayerId: string | null;
  totalEncouragements: number;
  lastDrillRewardRound: number | null;
  drillBestScores: ClubhouseDrillBestScores;
  totalDrillsCompleted: number;
}

export interface ClubhouseDrillRewardSummary {
  applied: boolean;
  reason?: 'cooldown' | 'grade_too_low' | 'no_season';
  drillKind: ClubhouseDrillKind;
  grade: ClubhouseDrillGrade;
  score: number;
  previousBest: number;
  isNewBest: boolean;
  cooldownRemainingAfter: number;
  rewardLines: string[];
  roleFamiliarityGained?: {
    playerId: string;
    playerName: string;
    roleLabel: string;
    delta: number;
    after: number;
  } | null;
  focusedProgressGained?: {
    playerId: string;
    playerName: string;
    delta: number;
    after: number;
  } | null;
  fatigueRelievedPlayerNames?: string[];
  teamMoraleDelta?: number;
}

export type GroundTileId =
  | 'void'
  | 'wall_top'
  | 'wall_face'
  | 'wall_window'
  | 'wall_door'
  | 'exterior_roof'
  | 'exterior_wall'
  | 'exterior_window'
  | 'exterior_door'
  | 'oak_floor'
  | 'oak_rug'
  | 'corridor_stone'
  | 'locker_rubber'
  | 'locker_runner'
  | 'medical_tile'
  | 'glass_partition'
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
  /** halfway line meeting the touchline at the top / bottom */
  | 'grass_line_t_top'
  | 'grass_line_t_bottom'
  /** goal lines on the tile edge next to the goal, so the posts stand on the line */
  | 'grass_goal_v_l'
  | 'grass_goal_tl'
  | 'grass_goal_bl'
  | 'grass_goal_v_r'
  | 'grass_goal_tr'
  | 'grass_goal_br'
  | 'academy_light'
  | 'academy_dark'
  | 'fence_h'
  | 'hedge'
  | 'stadium_wall_upper'
  | 'stadium_wall_lower'
  | 'tunnel_pillar'
  | 'tunnel_floor'
  | 'tunnel_carpet';

export type PropKind =
  | 'tactical_whiteboard'
  | 'manager_desk'
  | 'trophy_cabinet'
  | 'bookshelf'
  | 'lounge_sofa'
  | 'coffee_table'
  | 'potted_plant'
  | 'club_banner'
  | 'locker_bank'
  | 'locker_bench'
  | 'tactics_tv'
  | 'water_cooler'
  | 'medical_bed'
  | 'ice_bath_tub'
  | 'first_aid_cabinet'
  | 'training_cones'
  | 'training_mannequin'
  | 'mini_goal_left'
  | 'mini_goal_right'
  | 'ball_rack'
  | 'floodlight_base'
  | 'tree_trunk'
  | 'scout_desk'
  | 'notice_board'
  | 'outdoor_bench'
  | 'trophy_plinth'
  | 'split_final_banner'
  | 'tunnel_led_pylon'
  | 'tunnel_media_board'
  | 'kit_trunk';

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
  tx: number;
  ty: number;
  wTiles: number;
  hTiles: number;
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
  sceneId: ClubhouseSceneId;
  zone: ClubhouseZoneId;
  tx: number;
  ty: number;
  interactTx: number;
  interactTy: number;
  label: string;
  subtitle: string;
}

export interface ClubhousePortal {
  id: string;
  fromScene: ClubhouseSceneId;
  toScene: ClubhouseSceneId;
  /** Inclusive tile rectangle that triggers transition when stepped on */
  minTx: number;
  maxTx: number;
  minTy: number;
  maxTy: number;
  /** Tile center for signage & A* clicking */
  centerTx: number;
  centerTy: number;
  /** Target spawn tile in destination scene */
  destTx: number;
  destTy: number;
  destDir: ClubhouseDirection;
  label: string;
  arrow: 'down' | 'up';
}

export interface ClubhouseZoneRect {
  id: ClubhouseZoneId;
  sceneId: ClubhouseSceneId;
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
  sceneId: ClubhouseSceneId;
  zone: ClubhouseZoneId;
  tx: number;
  ty: number;
  dir: ClubhouseDirection;
  routine: ClubhouseNpcRoutine;
  partnerSlotId?: string;
  patrolBounds?: { minTx: number; maxTx: number; minTy: number; maxTy: number };
}

/** 5-layer JSON-friendly single-scene map schema (40x20 tiles, 640x320 logical px) */
export interface ClubhouseMapData {
  sceneId: ClubhouseSceneId;
  width: number;
  height: number;
  tileSize: number;
  spawn: GridPoint;
  zones: Record<ClubhouseZoneId, ClubhouseZoneRect>;
  portals: ClubhousePortal[];
  /** Unified woven carpet rectangle (rendered seamlessly without grid seams) */
  carpetRect?: { minTx: number; maxTx: number; minTy: number; maxTy: number };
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

export interface ClubhouseSceneBundle {
  indoor: ClubhouseMapData;
  outdoor: ClubhouseMapData;
  zones: Record<ClubhouseZoneId, ClubhouseZoneRect>;
}

export interface PropRenderOptions {
  clubPrimary: string;
  clubSecondary: string;
  opponentPrimary?: string;
  opponentSecondary?: string;
  trophyCount: number;
  trophyStyle?: 'ucl' | 'cup' | 'league';
  formationMagnetCoords?: ReadonlyArray<readonly [number, number]>;
  isNight: boolean;
  timeSec: number;
  /** v14.0: the look of the office trophy cabinet (mastery codex); left out it is the plain mahogany */
  cabinetTheme?: CabinetThemeId;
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

export interface ClubhouseDialogueChoice {
  id: string;
  /** Manager's reply button text */
  label: string;
  /** Short flavor tone pill e.g. '격려', '농담', '전술 조언', '질문' */
  toneTag: string;
  /** Player's tailored follow-up reaction to this choice */
  replyLines: string[];
}

export interface ClubhouseConversationScript {
  id: string;
  topicTag: string;
  openingLines: string[];
  choices: ClubhouseDialogueChoice[];
}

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
  sceneId: ClubhouseSceneId;
  zone: ClubhouseZoneId;
  slotId: string;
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
  sceneId: ClubhouseSceneId;
  ownerNpcId: string;
  partnerNpcId?: string;
  x: number;
  y: number;
  z: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number;
  duration: number;
  mode: 'pass' | 'dribble';
  spinAngle: number;
}

export interface ClubhouseFloatingFx {
  id: string;
  sceneId: ClubhouseSceneId;
  kind: 'heart' | 'sparkle' | 'zzz';
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

export type ClubhousePendingInteraction =
  | { kind: 'trigger'; triggerId: string }
  | { kind: 'npc'; npcId: string }
  | { kind: 'portal'; portalId: string };

export interface ClubhouseManagerActor {
  sceneId: ClubhouseSceneId;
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
  portalCooldown: number;
}

export interface ClubhouseWorld {
  scenes: ClubhouseSceneBundle;
  /** Active map matching manager.sceneId */
  map: ClubhouseMapData;
  activeScene: ClubhouseSceneId;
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
