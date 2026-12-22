import type {
  ClubhouseDirection,
  GroundTileId,
  GridPoint,
  OverheadPlacement,
  PropPlacement,
} from './clubhouse';
import type { AiManagerProfile, BigMatchSpotlightInfo } from './game';
import type { Player } from './player';

export type MatchdayWalkinMode = 'all' | 'spotlight_only' | 'off';

export type MatchdayVenueTheme = 'home' | 'away' | 'neutral_final';

export type MatchdayZoneId = 'locker_room' | 'stadium_tunnel';

export type MatchdayTriggerId =
  | 'matchday_whiteboard'
  | 'pitch_exit'
  | 'trophy_plinth';

export type MatchdayNpcRole =
  | 'user_starter'
  | 'opponent_starter'
  | 'opponent_manager';

export interface MatchdayTrigger {
  id: MatchdayTriggerId;
  zone: MatchdayZoneId;
  tx: number;
  ty: number;
  interactTx: number;
  interactTy: number;
  label: string;
  subtitle: string;
}

export interface MatchdayNpcEntity {
  id: string;
  role: MatchdayNpcRole;
  name: string;
  positionLabel: string;
  player: Player | null;
  coachProfile?: AiManagerProfile | null;
  clubPrimary: string;
  clubSecondary: string;
  /** shorts of the kit worn today (a change kit brings its own) */
  clubShorts?: string;
  zone: MatchdayZoneId;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  dir: ClubhouseDirection;
  animPhase: number;
  isSpotlightRival: boolean;
  isMvpDuelTarget: boolean;
  quote: string;
}

export type MatchdayPendingInteraction =
  | { kind: 'trigger'; triggerId: MatchdayTriggerId }
  | { kind: 'npc'; npcId: string };

export interface MatchdayMapData {
  venueTheme: MatchdayVenueTheme;
  width: number;
  height: number;
  tileSize: number;
  spawn: GridPoint;
  lockerPrimary: string;
  lockerSecondary: string;
  tunnelPrimary: string;
  tunnelSecondary: string;
  stadiumBannerTitle: string;
  layers: {
    ground: GroundTileId[][];
    props: PropPlacement[];
    overhead: OverheadPlacement[];
    collision: boolean[][];
    triggers: MatchdayTrigger[];
  };
}

export interface MatchdayContextInfo {
  venueTheme: MatchdayVenueTheme;
  isHome: boolean;
  isFinal: boolean;
  competitionLabel: string;
  roundLabel: string;
  userClubName: string;
  opponentClubName: string;
  opponentShortName: string;
  stadiumTitle: string;
  spotlightTitle: string | null;
  spotlightBadge: string | null;
}

export interface MatchdayManagerActor {
  x: number;
  y: number;
  dir: ClubhouseDirection;
  animPhase: number;
  isMoving: boolean;
  stepSfxTimer: number;
  zone: MatchdayZoneId;
  path: GridPoint[];
  pathIndex: number;
  targetRingTile: GridPoint | null;
  targetRingTimer: number;
  pendingInteraction: MatchdayPendingInteraction | null;
}

export interface MatchdayRoomWorld {
  map: MatchdayMapData;
  context: MatchdayContextInfo;
  manager: MatchdayManagerActor;
  npcs: MatchdayNpcEntity[];
  spotlight: BigMatchSpotlightInfo | null;
  timeSec: number;
}
