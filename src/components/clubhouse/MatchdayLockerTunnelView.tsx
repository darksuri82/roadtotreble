import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  Gamepad2,
  Map as MapIcon,
  MessageCircle,
  Play,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
} from 'lucide-react';
import { FORMATIONS } from '../../data/formations';
import {
  CHAR_RENDER_RES,
  buildCharacterSpriteSheet,
  drawCharacterSpriteFrame,
  drawNpcPortraitCanvas,
  getCharacterHeadTopOffset,
  resolveAiManagerAppearance,
  resolveManagerAppearance,
  resolvePlayerNpcAppearance,
  type CharacterSpriteSheet,
} from '../../engine/clubhouseCharacterSprites';
import { resolvePlayerAppearance } from '../../engine/playerAppearanceEngine';
import {
  CLUBHOUSE_TILE_SIZE,
  ProceduralClubhouseAtlas,
  drawClubhouseContactShading,
  drawMatchdayAmbientLighting,
  drawSeamlessLockerClubRug,
  drawSeamlessStadiumTunnelCarpet,
} from '../../engine/clubhousePixelAtlas';
import { clubhouseSfx } from '../../engine/clubhouseSfx';
import {
  MATCHDAY_LOGICAL_HEIGHT,
  MATCHDAY_LOGICAL_WIDTH,
  commandMatchdayManagerMoveToPixel,
  commandMatchdayManagerMoveToTrigger,
  computeMatchdayTriggerTagAnchor,
  createMatchdayRoomWorld,
  findNearestMatchdayInteractable,
  resolveMatchdayKeyAction,
  saveMatchdayWalkinMode,
  stepMatchdayRoomWorld,
} from '../../engine/matchdayRoomEngine';
import {
  RPG_DEFAULT_CAMERA_MODE,
  computeRpgCameraViewport,
  resolveMatchdayFollowViewSize,
  screenToWorld,
  worldToViewportPct,
  type RpgCameraMode,
  type RpgCameraViewport,
} from '../../engine/rpgCameraEngine';
import { buildLiveTrophyCabinet } from '../../engine/trophyCabinetEngine';
import { ModalBodyLock } from '../../hooks/useBodyScrollLock';
import { useGame } from '../../store/GameContext';
import { NAME_TAG_HEIGHT, nameTagWidth, placeNameTags } from '../../utils/nameTagLayout';
import { squadCardNames } from '../../utils/playerShortName';
import type { BigMatchSpotlightInfo, ChemistryResult, FormationId, ManagerTraitId, StaffCoachId, TacticalHistoryEntry } from '../../types/game';
import type { Club, TacticId } from '../../types/league';
import type { Player, SubPosition } from '../../types/player';
import type {
  MatchdayNpcEntity,
  MatchdayPendingInteraction,
  MatchdayRoomWorld,
  MatchdayTriggerId,
  MatchdayWalkinMode,
  MatchdayZoneId,
} from '../../types/matchdayRoom';
import { guardClubKitContrast } from '../common/PixelManagerAvatar';
import {
  PixelTrophySvg,
  getDomesticCupTrophyVariant,
  getLeagueTrophyVariant,
  type PixelTrophyVariant,
} from '../common/PixelTrophySvg';
import type {
  FocalPointMode,
  PlayerRoleId,
  PlayerTacticsConfig,
  RoleFamiliarityMap,
  SubstitutionPolicy,
} from '../../types/tactics';
import type { SetPieceKind } from '../../engine/playerRoleTacticsEngine';
import type { SlotRef } from '../common/PitchBoard';
import type { OpponentPlayerInspectContext } from '../league/OpponentPitchView';
import { MatchDayTacticsRoom } from '../league/MatchDayTacticsRoom';
import { OpponentHistoryLine } from '../league/OpponentHistoryLine';

export interface MatchdayLockerTunnelViewProps {
  opponent: Club;
  opponentRoster: Player[];
  opponentSubtitle?: string;
  isHome: boolean;
  isFinal?: boolean;
  competitionLabel: string;
  roundLabel: string;
  headerAccent?: 'league' | 'cup' | 'ucl';
  firstLegBanner?: {
    stageLabel: string;
    homeName: string;
    awayName: string;
    homeLeg1Goals: number;
    awayLeg1Goals: number;
    isUserHomeLeg2: boolean;
    awayGoalsRule?: boolean;
  } | null;
  spotlight?: BigMatchSpotlightInfo | null;
  walkinMode: MatchdayWalkinMode;
  onWalkinModeChange: (mode: MatchdayWalkinMode) => void;
  onEnterLive2D: () => void;
  onClose: () => void;
  activeTactic: TacticId;
  defaultTactic: TacticId;
  formation: FormationId;
  starters: (Player | null)[];
  bench: (Player | null)[];
  chemistry: ChemistryResult;
  managerTraitId: ManagerTraitId | null;
  tacticalHistory?: readonly TacticalHistoryEntry[];
  staffCoachId?: StaffCoachId | null;
  missionHighlightPlayerIds?: Set<string>;
  playerTactics?: PlayerTacticsConfig | null;
  roleFamiliarity?: RoleFamiliarityMap | null;
  focusedPlayerIds?: readonly string[];
  onSelectTactic: (tactic: TacticId) => void;
  onChangeFormation: (formation: FormationId) => void;
  onSwapSquad: (from: SlotRef, to: SlotRef) => void;
  onAutoOptimize?: () => void;
  onSetPlayerIndividualRole?: (playerId: string, roleId: PlayerRoleId | null) => void;
  onSetFocalPoint?: (focalPoint: { playerId: string; mode: FocalPointMode } | null) => void;
  onSetSetPieceTaker?: (kind: SetPieceKind, playerId: string | null) => void;
  onSetSubstitutionPolicy?: (patch: Partial<SubstitutionPolicy>) => void;
  onResetPlayerTactics?: () => void;
  onInspectPlayer?: (player: Player, slotSubPosition?: SubPosition) => void;
  onClickOpponentPlayerName?: (
    playerId: string,
    context?: OpponentPlayerInspectContext,
  ) => void;
}

interface ProjectedNpcTag {
  id: string;
  name: string;
  role: MatchdayNpcEntity['role'];
  leftPct: number;
  topPct: number;
  visible: boolean;
  isSpotlightRival: boolean;
}

interface ProjectedTriggerTag {
  id: MatchdayTriggerId;
  label: string;
  leftPct: number;
  topPct: number;
  visible: boolean;
  anchorBelow: boolean;
}

// v12.76: projected tags re-render only when a shown field changes (positions kept to 0.01%)
function quantizeTagPct(v: number): number {
  return Math.round(v * 100) / 100;
}

function sameNpcTags(
  a: readonly ProjectedNpcTag[],
  b: readonly ProjectedNpcTag[],
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i];
    const y = b[i];
    if (
      x.id !== y.id ||
      x.name !== y.name ||
      x.role !== y.role ||
      x.visible !== y.visible ||
      x.isSpotlightRival !== y.isSpotlightRival ||
      (x.visible && (x.leftPct !== y.leftPct || x.topPct !== y.topPct))
    ) {
      return false;
    }
  }
  return true;
}

function sameTriggerTags(
  a: readonly ProjectedTriggerTag[],
  b: readonly ProjectedTriggerTag[],
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i];
    const y = b[i];
    if (
      x.id !== y.id ||
      x.label !== y.label ||
      x.visible !== y.visible ||
      x.anchorBelow !== y.anchorBelow ||
      (x.visible && (x.leftPct !== y.leftPct || x.topPct !== y.topPct))
    ) {
      return false;
    }
  }
  return true;
}

const WALKIN_MODES: ReadonlyArray<{ id: MatchdayWalkinMode; label: string }> = [
  { id: 'all', label: '항상' },
  { id: 'spotlight_only', label: '빅매치만' },
  { id: 'off', label: '건너뛰기' },
];

export function MatchdayLockerTunnelView({
  opponent,
  opponentRoster,
  opponentSubtitle,
  isHome,
  isFinal = false,
  competitionLabel,
  roundLabel,
  headerAccent = 'league',
  firstLegBanner = null,
  spotlight = null,
  walkinMode,
  onWalkinModeChange,
  onEnterLive2D,
  onClose,
  activeTactic,
  defaultTactic,
  formation,
  starters,
  bench,
  chemistry,
  managerTraitId,
  tacticalHistory,
  staffCoachId = null,
  missionHighlightPlayerIds,
  playerTactics = null,
  roleFamiliarity = null,
  focusedPlayerIds,
  onSelectTactic,
  onChangeFormation,
  onSwapSquad,
  onAutoOptimize,
  onSetPlayerIndividualRole,
  onSetFocalPoint,
  onSetSetPieceTaker,
  onSetSubstitutionPolicy,
  onResetPlayerTactics,
  onInspectPlayer,
  onClickOpponentPlayerName,
}: MatchdayLockerTunnelViewProps) {
  const { state, setTeamStyleAxis, resetTeamStyle } = useGame();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const portraitCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const atlasRef = useRef<ProceduralClubhouseAtlas | null>(null);
  const npcSheetsRef = useRef<Map<string, CharacterSpriteSheet>>(new Map());
  // v12.76: baked sheets by resolved look, so a room rebuild keeps unchanged players' sheets
  const npcSheetsByLookRef = useRef<Map<string, CharacterSpriteSheet>>(new Map());
  const keysRef = useRef<Set<string>>(new Set());
  const dpadVectorRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const worldRef = useRef<MatchdayRoomWorld | null>(null);
  const enteringPitchRef = useRef<boolean>(false);
  const enterTimerRef = useRef<number | null>(null);

  // v12.40: PC and mobile both open on the follow-zoom camera (desktop 360x192, mobile as tall as the room)
  const [cameraMode, setCameraMode] = useState<RpgCameraMode>(RPG_DEFAULT_CAMERA_MODE);
  const cameraModeRef = useRef<RpgCameraMode>(cameraMode);
  cameraModeRef.current = cameraMode;
  const [followView, setFollowView] = useState(() =>
    resolveMatchdayFollowViewSize(
      typeof window !== 'undefined' ? window.innerWidth : undefined,
      typeof window !== 'undefined' ? window.innerHeight : undefined,
    ),
  );
  const followViewRef = useRef(followView);
  useEffect(() => {
    followViewRef.current = followView;
  }, [followView]);
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onResize = () => {
      const next = resolveMatchdayFollowViewSize(window.innerWidth, window.innerHeight);
      setFollowView((prev) => (prev.viewW === next.viewW && prev.viewH === next.viewH ? prev : next));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  // v12.88 backing store at an even multiple of the world (2x or 4x, so the 2x sprite sheets scale by a
  // whole number) picked from the shown size; a backing larger than the screen is shown smoothed (a
  // pixelated downscale drops rows), one that is upscaled stays pixelated
  const [canvasRender, setCanvasRender] = useState<{ res: number; smooth: boolean }>({
    res: CHAR_RENDER_RES,
    smooth: false,
  });
  const canvasRenderResRef = useRef<number>(CHAR_RENDER_RES);
  useEffect(() => {
    canvasRenderResRef.current = canvasRender.res;
  }, [canvasRender.res]);
  const cameraPosRef = useRef<{ x: number; y: number; snapped: boolean }>({
    x: 0,
    y: 0,
    snapped: false,
  });

  const [showDpad, setShowDpad] = useState<boolean>(false);
  const [sfxMuted, setSfxMuted] = useState<boolean>(() => clubhouseSfx.isMuted());
  const [tacticsOpen, setTacticsOpen] = useState<boolean>(false);
  const [enteringFade, setEnteringFade] = useState<boolean>(false);
  const [currentZone, setCurrentZone] = useState<MatchdayZoneId>('locker_room');
  const [activeBubble, setActiveBubble] = useState<{
    npc: MatchdayNpcEntity;
    text: string;
  } | null>(null);
  const [trophyNoticeOpen, setTrophyNoticeOpen] = useState<boolean>(false);
  const [npcTags, setNpcTags] = useState<ProjectedNpcTag[]>([]);
  const [triggerTags, setTriggerTags] = useState<ProjectedTriggerTag[]>([]);
  const [nearbyPrompt, setNearbyPrompt] = useState<{
    label: string;
    interaction: MatchdayPendingInteraction;
  } | null>(null);

  const paused =
    tacticsOpen || enteringFade || trophyNoticeOpen || Boolean(activeBubble);
  const pausedRef = useRef<boolean>(paused);
  pausedRef.current = paused;

  const userKit = useMemo(
    () =>
      guardClubKitContrast(
        state.userClub.primaryColor,
        state.userClub.secondaryColor,
      ),
    [state.userClub.primaryColor, state.userClub.secondaryColor],
  );
  const oppKit = useMemo(
    () => guardClubKitContrast(opponent.primaryColor, opponent.secondaryColor),
    [opponent.primaryColor, opponent.secondaryColor],
  );

  const formationMagnetCoords = useMemo(() => {
    const slots = FORMATIONS[formation]?.slots ?? [];
    return slots.map((s) => {
      const mx = Math.round(8 + ((100 - s.y) / 100) * 20);
      const my = Math.round(8 + (s.x / 100) * 12);
      return [mx, my] as const;
    });
  }, [formation]);
  const formationMagnetCoordsRef = useRef<
    ReadonlyArray<readonly [number, number]>
  >(formationMagnetCoords);
  formationMagnetCoordsRef.current = formationMagnetCoords;

  const opponentColorsRef = useRef({
    primary: opponent.primaryColor,
    secondary: opponent.secondaryColor,
  });
  opponentColorsRef.current = {
    primary: opponent.primaryColor,
    secondary: opponent.secondaryColor,
  };

  const trophyCount = useMemo(() => buildLiveTrophyCabinet(state).length, [state]);

  const finalTrophyVariant: PixelTrophyVariant = useMemo(() => {
    if (headerAccent === 'ucl') return 'ucl';
    const lid = state.season?.leagueId ?? 'epl';
    return headerAccent === 'cup'
      ? getDomesticCupTrophyVariant(lid)
      : getLeagueTrophyVariant(lid);
  }, [headerAccent, state.season?.leagueId]);

  const managerSheet = useMemo(() => {
    const app = resolveManagerAppearance({
      avatar: state.manager.avatar,
      clubPrimary: state.userClub.primaryColor,
      clubSecondary: state.userClub.secondaryColor,
      isOutdoorTracksuit: false,
    });
    return buildCharacterSpriteSheet(app);
  }, [
    state.manager.avatar,
    state.userClub.primaryColor,
    state.userClub.secondaryColor,
  ]);

  // Keep world updated on squad/tactic edits without resetting manager position or camera
  // v12.76: createMatchdayRoomWorld only reads the squad, its shape and season.playerConditions from
  // the game state, so tactic / style / role edits no longer rebuild the room
  const worldUserClub = state.userClub;
  const worldStarters = state.starters;
  // v12.91 who covers for a man who is out depends on these three
  const worldBench = state.bench;
  const worldFormation = state.formation;
  const worldTraitId = state.manager.traitId;
  const worldPlayerConditions = state.season?.playerConditions;
  useEffect(() => {
    npcSheetsRef.current.clear();
    const prev = worldRef.current;
    const world = createMatchdayRoomWorld({
      state,
      opponentClub: opponent,
      opponentRoster,
      isHome,
      isFinal,
      competitionLabel,
      roundLabel,
      spotlight,
    });
    if (
      prev &&
      prev.context.opponentClubName === world.context.opponentClubName &&
      prev.context.venueTheme === world.context.venueTheme
    ) {
      world.manager = prev.manager;
      world.timeSec = prev.timeSec;
      worldRef.current = world;
      return;
    }
    worldRef.current = world;
    cameraPosRef.current = {
      x: world.manager.x,
      y: world.manager.y,
      snapped: true,
    };
    setCurrentZone('locker_room');
    setActiveBubble(null);
    // v12.76: the world reads `state` only through the world* fields listed below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    worldUserClub,
    worldStarters,
    worldBench,
    worldFormation,
    worldTraitId,
    worldPlayerConditions,
    opponent,
    opponentRoster,
    isHome,
    isFinal,
    competitionLabel,
    roundLabel,
    spotlight,
  ]);

  useEffect(() => {
    return () => {
      if (enterTimerRef.current !== null) {
        window.clearTimeout(enterTimerRef.current);
      }
    };
  }, []);

  const clearMovementAndBlur = useCallback(() => {
    keysRef.current.clear();
    dpadVectorRef.current = { x: 0, y: 0 };
    if (
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement
    ) {
      document.activeElement.blur();
    }
  }, []);

  const openTacticsOverlay = useCallback(() => {
    clearMovementAndBlur();
    clubhouseSfx.playInteract();
    setTacticsOpen(true);
  }, [clearMovementAndBlur]);

  const closeTacticsOverlay = useCallback(() => {
    setTacticsOpen(false);
  }, []);

  const triggerKickoffWalkIn = useCallback(() => {
    if (enteringPitchRef.current) return;
    enteringPitchRef.current = true;
    clearMovementAndBlur();
    clubhouseSfx.playStadiumRoar();
    setTacticsOpen(false);
    setEnteringFade(true);
    enterTimerRef.current = window.setTimeout(() => {
      onEnterLive2D();
    }, 220);
  }, [clearMovementAndBlur, onEnterLive2D]);

  const triggerKickoffRef = useRef(triggerKickoffWalkIn);
  triggerKickoffRef.current = triggerKickoffWalkIn;

  const handleTrigger = useCallback(
    (triggerId: MatchdayTriggerId) => {
      if (triggerId === 'matchday_whiteboard') {
        clearMovementAndBlur();
        clubhouseSfx.playInteract();
        setTacticsOpen(true);
      } else if (triggerId === 'trophy_plinth') {
        clearMovementAndBlur();
        clubhouseSfx.playInteract();
        setTrophyNoticeOpen(true);
      } else if (triggerId === 'pitch_exit') {
        triggerKickoffRef.current();
      }
    },
    [clearMovementAndBlur],
  );

  const handleNpcInteract = useCallback(
    (npc: MatchdayNpcEntity) => {
      clearMovementAndBlur();
      if (npc.role === 'opponent_starter' || npc.role === 'opponent_manager') {
        clubhouseSfx.playRivalTension();
      } else {
        clubhouseSfx.playInteract();
      }
      setActiveBubble({ npc, text: npc.quote });
    },
    [clearMovementAndBlur],
  );

  const handleInteractionRef = useRef({
    onTrigger: handleTrigger,
    onNpc: handleNpcInteract,
  });
  handleInteractionRef.current = {
    onTrigger: handleTrigger,
    onNpc: handleNpcInteract,
  };

  // Portrait sprite paint inside NPC speech modal
  useEffect(() => {
    if (!activeBubble || !portraitCanvasRef.current) return;
    const npc = activeBubble.npc;
    const app =
      npc.role === 'opponent_manager'
        ? resolveAiManagerAppearance({
            name: npc.coachProfile?.name ?? npc.name,
            clubPrimary: npc.clubPrimary,
            clubSecondary: npc.clubSecondary,
          })
        : npc.player
          ? resolvePlayerNpcAppearance({
              player: npc.player,
              clubPrimary: npc.clubPrimary,
              clubSecondary: npc.clubSecondary,
              clubShorts: npc.clubShorts,
              roleTag: npc.isSpotlightRival ? 'star' : 'starter',
              isAcademyYouth: false,
              matchdayKit: true,
            })
          : null;
    if (app) {
      drawNpcPortraitCanvas(portraitCanvasRef.current, app);
    }
  }, [activeBubble]);

  // Keyboard navigation (WASD / Arrows / Space / Enter / E / Escape + Korean IME safe)
  useEffect(() => {
    const isInputFocused = () => {
      const el = document.activeElement;
      if (!el) return false;
      const tag = el.tagName.toLowerCase();
      return (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        (el as HTMLElement).isContentEditable
      );
    };

    const normalizeDirKey = (key: string, code: string): string | null => {
      const k = key.toLowerCase();
      if (k === 'arrowup' || code === 'ArrowUp') return 'arrowup';
      if (k === 'arrowdown' || code === 'ArrowDown') return 'arrowdown';
      if (k === 'arrowleft' || code === 'ArrowLeft') return 'arrowleft';
      if (k === 'arrowright' || code === 'ArrowRight') return 'arrowright';
      if (k === 'w' || code === 'KeyW') return 'w';
      if (k === 'a' || code === 'KeyA') return 'a';
      if (k === 's' || code === 'KeyS') return 's';
      if (k === 'd' || code === 'KeyD') return 'd';
      return null;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isInputFocused()) return;
      const action = resolveMatchdayKeyAction({
        key: e.key,
        code: e.code,
        repeat: e.repeat,
        enteringFade,
        tacticsOpen,
        trophyNoticeOpen,
        hasActiveBubble: Boolean(activeBubble),
      });

      if (action.kind === 'close_trophy_notice') {
        e.preventDefault();
        clubhouseSfx.playInteract();
        setTrophyNoticeOpen(false);
        return;
      }
      if (action.kind === 'close_tactics') {
        e.preventDefault();
        setTacticsOpen(false);
        return;
      }
      if (action.kind === 'confirm_bubble') {
        e.preventDefault();
        clubhouseSfx.playInteract();
        setActiveBubble(null);
        return;
      }
      if (action.kind === 'close_room') {
        e.preventDefault();
        onClose();
        return;
      }
      if (action.kind === 'interact_nearest') {
        const w = worldRef.current;
        if (!w) return;
        const near = findNearestMatchdayInteractable(w);
        if (near) {
          e.preventDefault();
          if (near.kind === 'trigger') {
            handleInteractionRef.current.onTrigger(near.triggerId);
          } else {
            const npc = w.npcs.find((n) => n.id === near.npcId);
            if (npc) handleInteractionRef.current.onNpc(npc);
          }
        }
        return;
      }

      if (pausedRef.current) return;
      const dirKey = normalizeDirKey(e.key, e.code);
      if (dirKey) {
        e.preventDefault();
        keysRef.current.add(dirKey);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const dirKey = normalizeDirKey(e.key, e.code);
      if (dirKey) {
        keysRef.current.delete(dirKey);
      } else {
        keysRef.current.delete(e.key.toLowerCase());
      }
    };
    const onBlur = () => {
      keysRef.current.clear();
      dpadVectorRef.current = { x: 0, y: 0 };
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [activeBubble, enteringFade, onClose, tacticsOpen, trophyNoticeOpen]);

  // Main 60fps simulation + crisp pixel renderer with follow-zoom viewport
  useEffect(() => {
    // v12.76: no frames behind the opaque tactics overlay; closing it restarts (and repaints) the loop
    if (tacticsOpen) return undefined;
    if (!atlasRef.current) {
      atlasRef.current = new ProceduralClubhouseAtlas();
    }
    const ensureNpcSheet = (npc: MatchdayNpcEntity): CharacterSpriteSheet | null => {
      const existing = npcSheetsRef.current.get(npc.id);
      if (existing) return existing;
      const app =
        npc.role === 'opponent_manager'
          ? resolveAiManagerAppearance({
              name: npc.coachProfile?.name ?? npc.name,
              clubPrimary: npc.clubPrimary,
              clubSecondary: npc.clubSecondary,
            })
          : npc.player
            ? resolvePlayerNpcAppearance({
                player: npc.player,
                clubPrimary: npc.clubPrimary,
                clubSecondary: npc.clubSecondary,
                clubShorts: npc.clubShorts,
                roleTag: npc.isSpotlightRival ? 'star' : 'starter',
                isAcademyYouth: false,
                matchdayKit: true,
              })
            : null;
      if (!app) return null;
      // v12.76: the sheet is a pure function of the resolved look, so identical looks share one bake
      const lookKey = JSON.stringify(app);
      const baked =
        npcSheetsByLookRef.current.get(lookKey) ?? buildCharacterSpriteSheet(app);
      if (baked) {
        npcSheetsByLookRef.current.set(lookKey, baked);
        npcSheetsRef.current.set(npc.id, baked);
      }
      return baked;
    };

    let rafId = 0;
    let lastTs = performance.now();
    // v12.76: first frame after a (re)start syncs the tags at once; unchanged tags skip setState
    let tagSyncAccum = 0.06;
    let lastNpcTags: ProjectedNpcTag[] | null = null;
    let lastTriggerTags: ProjectedTriggerTag[] | null = null;
    let lastSyncWorld: MatchdayRoomWorld | null = null;
    let lastSyncVp: RpgCameraViewport | null = null;

    const frame = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;

      const world = worldRef.current;
      const canvas = canvasRef.current;
      const atlas = atlasRef.current;
      if (!world || !canvas || !atlas) {
        rafId = window.requestAnimationFrame(frame);
        return;
      }

      if (!pausedRef.current) {
        let moveX = dpadVectorRef.current.x;
        let moveY = dpadVectorRef.current.y;
        if (keysRef.current.has('arrowleft') || keysRef.current.has('a')) moveX -= 1;
        if (keysRef.current.has('arrowright') || keysRef.current.has('d')) moveX += 1;
        if (keysRef.current.has('arrowup') || keysRef.current.has('w')) moveY -= 1;
        if (keysRef.current.has('arrowdown') || keysRef.current.has('s')) moveY += 1;

        const step = stepMatchdayRoomWorld(world, { moveX, moveY }, dt);
        if (step.footstepSurface === 'tunnel') {
          clubhouseSfx.playTunnelAmbienceStep();
        } else if (step.footstepSurface === 'locker') {
          clubhouseSfx.playStep('indoor');
        }
        if (step.zoneChanged) {
          setCurrentZone(step.zoneChanged);
        }
        if (step.pitchExitTriggered) {
          triggerKickoffRef.current();
        } else if (step.arrivedInteraction) {
          if (step.arrivedInteraction.kind === 'trigger') {
            handleInteractionRef.current.onTrigger(step.arrivedInteraction.triggerId);
          } else {
            const npc = world.npcs.find(
              (n) =>
                step.arrivedInteraction?.kind === 'npc' &&
                n.id === step.arrivedInteraction.npcId,
            );
            if (npc) handleInteractionRef.current.onNpc(npc);
          }
        }
      }

      // Compute follow-zoom / full-map viewport
      const camPos = cameraPosRef.current;
      if (camPos.snapped) {
        camPos.x = world.manager.x;
        camPos.y = world.manager.y;
        camPos.snapped = false;
      } else {
        const alpha = 1 - Math.exp(-10 * Math.max(dt, 0.008));
        camPos.x += (world.manager.x - camPos.x) * alpha;
        camPos.y += (world.manager.y - camPos.y) * alpha;
      }
      const vp: RpgCameraViewport = computeRpgCameraViewport(
        MATCHDAY_LOGICAL_WIDTH,
        MATCHDAY_LOGICAL_HEIGHT,
        followViewRef.current.viewW,
        followViewRef.current.viewH,
        camPos.x,
        camPos.y,
        cameraModeRef.current,
      );

      // Sync projected native-DPI tags (~16Hz)
      // v12.76: while paused the room is frozen, so tags are skipped unless the camera still moves
      tagSyncAccum += dt;
      const tagsFrozen =
        pausedRef.current &&
        lastSyncWorld === world &&
        lastSyncVp !== null &&
        lastSyncVp.camX === vp.camX &&
        lastSyncVp.camY === vp.camY &&
        lastSyncVp.viewW === vp.viewW &&
        lastSyncVp.viewH === vp.viewH;
      if (tagSyncAccum >= 0.06 && !tagsFrozen) {
        tagSyncAccum = 0;
        lastSyncWorld = world;
        lastSyncVp = vp;
        const cardName = squadCardNames(world.npcs.filter((n) => n.player).map((n) => n.name));
        const nextNpcTags: ProjectedNpcTag[] = world.npcs.map((n) => {
          const headOffset = getCharacterHeadTopOffset(
            n.player ? resolvePlayerAppearance(n.player).height : 'M',
          );
          const p = worldToViewportPct(n.x, n.y - headOffset - 4, vp);
          return {
            id: n.id,
            name: n.player ? cardName(n.name) : n.name,
            role: n.role,
            leftPct: quantizeTagPct(p.leftPct),
            topPct: quantizeTagPct(p.topPct),
            visible: p.visible,
            isSpotlightRival: n.isSpotlightRival,
          };
        });
        const nextTriggerTags: ProjectedTriggerTag[] = world.map.layers.triggers.map((t) => {
          const anchor = computeMatchdayTriggerTagAnchor(world.map, t);
          const p = worldToViewportPct(anchor.worldX, anchor.worldY, vp);
          return {
            id: t.id,
            label: t.label,
            leftPct: quantizeTagPct(p.leftPct),
            topPct: quantizeTagPct(p.topPct),
            visible: p.visible,
            anchorBelow: anchor.anchorBelow,
          };
        });
        // Name tags never cover each other, a face or a board button: a blocked one moves up or under the feet
        const tagScaleX = canvas.clientWidth / 100;
        const tagScaleY = canvas.clientHeight / 100;
        const buttonRects = nextTriggerTags
          .filter((t) => t.visible)
          .map((t) => {
            const half = nameTagWidth(t.label, 16) / 2;
            const y = t.topPct * tagScaleY;
            return {
              left: t.leftPct * tagScaleX - half,
              right: t.leftPct * tagScaleX + half,
              top: t.anchorBelow ? y : y - 21,
              bottom: t.anchorBelow ? y + 21 : y,
            };
          });
        const bodyPx = (h: number) => (h / vp.viewH) * 100 * tagScaleY;
        const shownNpcs = nextNpcTags.filter((t) => t.visible);
        const faces = shownNpcs.map((t) => ({
          left: t.leftPct * tagScaleX - bodyPx(7),
          right: t.leftPct * tagScaleX + bodyPx(7),
          top: t.topPct * tagScaleY + bodyPx(4),
          bottom: t.topPct * tagScaleY + bodyPx(18),
        }));
        const tagOffsets = placeNameTags(
          shownNpcs
            .map((t, i) => ({
              id: t.id,
              cx: t.leftPct * tagScaleX,
              top: t.topPct * tagScaleY - NAME_TAG_HEIGHT,
              width: nameTagWidth(`${t.isSpotlightRival ? '★ ' : ''}${t.name}`, 10),
              offsets: [0, bodyPx(40) + NAME_TAG_HEIGHT, -(NAME_TAG_HEIGHT + 1), bodyPx(40) + 2 * NAME_TAG_HEIGHT + 1],
              ownFace: faces[i],
              first: t.isSpotlightRival || t.role === 'opponent_manager',
            }))
            .sort((a, b) => Number(b.first) - Number(a.first)),
          buttonRects,
          faces,
        );
        for (const t of shownNpcs) {
          const move = tagOffsets.get(t.id) ?? null;
          if (move === null) t.visible = false;
          else if (move !== 0) t.topPct = quantizeTagPct(t.topPct + move / tagScaleY);
        }
        if (!lastNpcTags || !sameNpcTags(lastNpcTags, nextNpcTags)) {
          lastNpcTags = nextNpcTags;
          setNpcTags(nextNpcTags);
        }
        if (!lastTriggerTags || !sameTriggerTags(lastTriggerTags, nextTriggerTags)) {
          lastTriggerTags = nextTriggerTags;
          setTriggerTags(nextTriggerTags);
        }
        const near = findNearestMatchdayInteractable(world);
        if (!near) {
          setNearbyPrompt((prev) => (prev ? null : prev));
        } else {
          let label = '';
          if (near.kind === 'trigger') {
            const trig = world.map.layers.triggers.find(
              (t) => t.id === near.triggerId,
            );
            label = trig ? trig.label : '살펴보기';
          } else {
            const npc = world.npcs.find((n) => n.id === near.npcId);
            label = npc ? `${npc.name}에게 말 걸기` : '말 걸기';
          }
          setNearbyPrompt((prev) =>
            prev &&
            prev.label === label &&
            prev.interaction.kind === near.kind
              ? prev
              : { label, interaction: near },
          );
        }
      }

      // Draw crisp pixel world inside active camera viewport
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = window.requestAnimationFrame(frame);
        return;
      }
      // v12.38: 2x backing store (pitch-rig players stay pixel-exact)
      const renderRes = canvasRenderResRef.current;
      ctx.setTransform(renderRes, 0, 0, renderRes, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.translate(-vp.camX, -vp.camY);

      const map = world.map;
      const minTx = Math.max(0, Math.floor(vp.camX / CLUBHOUSE_TILE_SIZE) - 1);
      const maxTx = Math.min(
        map.width - 1,
        Math.ceil((vp.camX + vp.viewW) / CLUBHOUSE_TILE_SIZE) + 1,
      );
      const minTy = Math.max(0, Math.floor(vp.camY / CLUBHOUSE_TILE_SIZE) - 1);
      const maxTy = Math.min(
        map.height - 1,
        Math.ceil((vp.camY + vp.viewH) / CLUBHOUSE_TILE_SIZE) + 1,
      );

      // 1) Ground tiles with venue dual palette
      for (let ty = minTy; ty <= maxTy; ty += 1) {
        for (let tx = minTx; tx <= maxTx; tx += 1) {
          const tileId = map.layers.ground[ty][tx];
          const dx = tx * CLUBHOUSE_TILE_SIZE;
          const dy = ty * CLUBHOUSE_TILE_SIZE;
          let pri = map.lockerPrimary;
          let sec = map.lockerSecondary;
          if (tx >= 20) {
            if (map.venueTheme === 'neutral_final' && ty < 10) {
              pri = map.lockerPrimary;
              sec = map.lockerSecondary;
            } else {
              pri = map.tunnelPrimary;
              sec = map.tunnelSecondary;
            }
          }
          atlas.drawGroundTile(ctx, tileId, dx, dy, tx, ty, pri, sec);
        }
      }

      // 2) Seamless bespoke club crest rug + stadium tunnel walk-out runner + warm architectural spotlights
      drawSeamlessLockerClubRug(
        ctx,
        { minTx: 3, maxTx: 16, minTy: 9, maxTy: 11 },
        map.lockerPrimary,
        map.lockerSecondary,
      );
      drawSeamlessStadiumTunnelCarpet(
        ctx,
        { minTx: 20, maxTx: 35, minTy: 8, maxTy: 11 },
        map.venueTheme,
        map.lockerPrimary,
        map.lockerSecondary,
        map.tunnelPrimary,
        map.tunnelSecondary,
        world.timeSec,
      );
      drawClubhouseContactShading(ctx, map.layers.ground, map.layers.props, minTx, maxTx, minTy, maxTy);
      drawMatchdayAmbientLighting(ctx, {
        lockerPrimary: map.lockerPrimary,
        tunnelPrimary: map.tunnelPrimary,
        venueTheme: map.venueTheme,
        timeSec: world.timeSec,
      });

      // 3) Click target ring
      if (world.manager.targetRingTile && world.manager.targetRingTimer > 0) {
        const rx = (world.manager.targetRingTile.tx + 0.5) * CLUBHOUSE_TILE_SIZE;
        const ry = (world.manager.targetRingTile.ty + 0.5) * CLUBHOUSE_TILE_SIZE;
        ctx.save();
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(Math.round(rx), Math.round(ry), 7, 3.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 4) Y-sorted props + NPCs + Manager
      type Drawable = { footY: number; draw: () => void };
      const drawables: Drawable[] = [];
      const oppPalette = opponentColorsRef.current;

      for (const prop of map.layers.props) {
        const px = prop.tx * CLUBHOUSE_TILE_SIZE;
        const py = prop.ty * CLUBHOUSE_TILE_SIZE;
        drawables.push({
          footY: prop.footY,
          draw: () => {
            const isFinalBanner = prop.kind === 'split_final_banner';
            const isMediaBoard = prop.kind === 'tunnel_media_board';
            const isTrophyPlinth = prop.kind === 'trophy_plinth';
            const pri = isFinalBanner || isTrophyPlinth
              ? map.lockerPrimary
              : isMediaBoard
                ? map.venueTheme === 'away'
                  ? map.tunnelPrimary
                  : map.lockerPrimary
                : prop.tx < 20
                  ? map.lockerPrimary
                  : map.tunnelPrimary;
            const sec = isFinalBanner
              ? map.tunnelPrimary
              : isTrophyPlinth
                ? map.lockerSecondary
                : isMediaBoard
                  ? map.venueTheme === 'away'
                    ? map.tunnelSecondary
                    : map.lockerSecondary
                  : prop.tx < 20
                    ? map.lockerSecondary
                    : map.tunnelSecondary;
            const oppPri = isMediaBoard
              ? map.venueTheme === 'away'
                ? map.lockerPrimary
                : oppPalette.primary
              : oppPalette.primary;
            const oppSec = isMediaBoard
              ? map.venueTheme === 'away'
                ? map.lockerSecondary
                : oppPalette.secondary
              : oppPalette.secondary;

            atlas.drawProp(ctx, prop, px, py, {
              clubPrimary: pri,
              clubSecondary: sec,
              opponentPrimary: oppPri,
              opponentSecondary: oppSec,
              formationMagnetCoords: formationMagnetCoordsRef.current,
              trophyCount,
              trophyStyle: headerAccent,
              isNight: map.venueTheme === 'neutral_final' || headerAccent === 'ucl',
              timeSec: world.timeSec,
            });
          },
        });
      }

      for (const npc of world.npcs) {
        const sheet = ensureNpcSheet(npc);
        drawables.push({
          footY: npc.y,
          draw: () => {
            if (!sheet) return;
            const breath = Math.sin(npc.animPhase) > 0.65 ? 1 : 0;
            if (npc.isSpotlightRival) {
              ctx.save();
              ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
              ctx.lineWidth = 1.25;
              ctx.beginPath();
              ctx.ellipse(
                Math.round(npc.x),
                Math.round(npc.y + 1),
                11,
                4,
                0,
                0,
                Math.PI * 2,
              );
              ctx.stroke();
              ctx.restore();
            }
            drawCharacterSpriteFrame(
              ctx,
              sheet,
              npc.dir,
              0,
              npc.x,
              npc.y - breath,
            );
          },
        });
      }

      drawables.push({
        footY: world.manager.y,
        draw: () => {
          if (!managerSheet) return;
          const m = world.manager;
          const frameIdx = m.isMoving ? Math.floor(m.animPhase) % 4 : 0;
          const bounceY = m.isMoving
            ? Math.round(Math.abs(Math.sin(m.animPhase)) * 2)
            : 0;
          drawCharacterSpriteFrame(
            ctx,
            managerSheet,
            m.dir,
            frameIdx,
            m.x,
            m.y - bounceY,
          );
          const iy = Math.round(
            m.y - getCharacterHeadTopOffset('M') - 3 - bounceY,
          );
          ctx.fillStyle = '#052e16';
          ctx.fillRect(Math.round(m.x - 3), iy - 1, 7, 3);
          ctx.fillStyle = '#34d399';
          ctx.fillRect(Math.round(m.x - 2), iy, 5, 1);
          ctx.fillRect(Math.round(m.x - 1), iy + 1, 3, 1);
          ctx.fillRect(Math.round(m.x), iy + 2, 1, 1);
        },
      });

      drawables.sort((a, b) => a.footY - b.footY);
      for (const d of drawables) {
        d.draw();
      }

      // 5) Overheads
      for (const ov of map.layers.overhead) {
        atlas.drawOverhead(
          ctx,
          ov,
          ov.tx * CLUBHOUSE_TILE_SIZE,
          ov.ty * CLUBHOUSE_TILE_SIZE,
          {
            clubPrimary:
              ov.tx < 20 ? map.lockerPrimary : map.tunnelPrimary,
            clubSecondary:
              ov.tx < 20 ? map.lockerSecondary : map.tunnelSecondary,
            trophyCount,
            isNight: map.venueTheme === 'neutral_final' || headerAccent === 'ucl',
            timeSec: world.timeSec,
          },
        );
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [headerAccent, managerSheet, tacticsOpen, trophyCount]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (pausedRef.current) return;
    const canvas = canvasRef.current;
    const world = worldRef.current;
    if (!canvas || !world) return;
    const rect = canvas.getBoundingClientRect();
    const camPos = cameraPosRef.current;
    const vp = computeRpgCameraViewport(
      MATCHDAY_LOGICAL_WIDTH,
      MATCHDAY_LOGICAL_HEIGHT,
      followView.viewW,
      followView.viewH,
      camPos.x || world.manager.x,
      camPos.y || world.manager.y,
      cameraMode,
    );
    const pt = screenToWorld(e.clientX, e.clientY, rect, vp);
    if (!pt) return;
    commandMatchdayManagerMoveToPixel(world, pt.x, pt.y);
  };

  const handleCameraToggle = () => {
    setCameraMode((prev) => {
      const next: RpgCameraMode =
        prev === 'follow_zoom' ? 'full_map' : 'follow_zoom';
      cameraPosRef.current.snapped = true;
      return next;
    });
  };

  const handleChangeWalkinMode = (mode: MatchdayWalkinMode) => {
    saveMatchdayWalkinMode(mode);
    onWalkinModeChange(mode);
  };

  const handleToggleMute = () => {
    setSfxMuted((prev) => {
      const next = !prev;
      clubhouseSfx.setMuted(next);
      return next;
    });
  };

  const bindDpad = (dx: number, dy: number) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      dpadVectorRef.current = { x: dx, y: dy };
    },
    onPointerUp: () => {
      dpadVectorRef.current = { x: 0, y: 0 };
    },
    onPointerLeave: () => {
      dpadVectorRef.current = { x: 0, y: 0 };
    },
    onPointerCancel: () => {
      dpadVectorRef.current = { x: 0, y: 0 };
    },
  });

  // v12.76: stable props so the memoised tactics room skips the tunnel's own re-renders
  const tacticsTeamStyleControl = useMemo(
    () => ({
      tweaks: state.teamStyle,
      onSetAxis: setTeamStyleAxis,
      onReset: resetTeamStyle,
    }),
    [state.teamStyle, setTeamStyleAxis, resetTeamStyle],
  );
  const tacticsRoomActions = useMemo(
    () => (
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={triggerKickoffWalkIn}
          className="btn-primary flex-1 min-w-[200px] gap-2 px-4 py-3 text-sm cursor-pointer"
        >
          <Play className="h-4 w-4 fill-current" />
          바로 킥오프
        </button>
        <button
          type="button"
          onClick={closeTacticsOverlay}
          className="btn-ghost px-4 py-3 text-xs cursor-pointer whitespace-nowrap"
        >
          대기실로
        </button>
      </div>
    ),
    [triggerKickoffWalkIn, closeTacticsOverlay],
  );

  const canvasWidth =
    cameraMode === 'follow_zoom' ? followView.viewW : MATCHDAY_LOGICAL_WIDTH;
  const canvasHeight =
    cameraMode === 'follow_zoom' ? followView.viewH : MATCHDAY_LOGICAL_HEIGHT;
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => {
      const shownPx = canvas.clientWidth * (window.devicePixelRatio || 1);
      if (shownPx <= 0) return;
      const res = shownPx > canvasWidth * CHAR_RENDER_RES * 1.15 ? CHAR_RENDER_RES * 2 : CHAR_RENDER_RES;
      const smooth = canvasWidth * res > shownPx + 0.5;
      setCanvasRender((prev) => (prev.res === res && prev.smooth === smooth ? prev : { res, smooth }));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [canvasWidth]);

  const venueBadgeLabel = isFinal
    ? '중립 구장'
    : isHome
      ? '홈 대기실'
      : '원정 대기실';

  return (
    <div
      id="matchday-locker-tunnel-overlay"
      data-sfx-scope="off"
      className="fixed inset-0 z-[62] flex flex-col bg-[#05080f] text-slate-100 h-[100dvh] overflow-hidden"
      style={{ wordBreak: 'keep-all' }}
      role="dialog"
      aria-modal="true"
      aria-label="경기 전 대기실과 터널"
    >
      <ModalBodyLock active />

      {/* Top 2px Team-Color Identity Accent Bar */}
      <div
        aria-hidden="true"
        className="h-0.5 w-full shrink-0"
        style={{ backgroundColor: userKit.primary }}
      />

      {/* Top Sticky Action Bar: Always offers 1-click Tactics & Instant 2D Kickoff + Walk-in Mode */}
      <div className="shrink-0 border-b border-line bg-panel px-2.5 sm:px-4 py-2 space-y-1.5">
        {/* v12.88 the close button keeps its own top-right slot; chips and actions wrap beside it */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="rounded border border-sky-400/45 bg-sky-500/15 px-2 py-0.5 text-[10.5px] font-extrabold text-sky-200 whitespace-nowrap">
              {competitionLabel} · {roundLabel}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded border border-emerald-400/40 bg-emerald-500/12 px-2 py-0.5 text-[10.5px] font-bold text-emerald-200 whitespace-nowrap">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full border border-white/40 shrink-0"
                style={{ backgroundColor: userKit.primary }}
              />
              {venueBadgeLabel}
            </span>
            {spotlight && (
              <span className="rounded border border-amber-400/50 bg-amber-500/18 px-2 py-0.5 text-[10.5px] font-black text-amber-200 whitespace-nowrap">
                {spotlight.icon} {spotlight.badgeLabel}
              </span>
            )}
            <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-bold text-slate-300 truncate">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full border border-white/40 shrink-0"
                style={{ backgroundColor: oppKit.primary }}
              />
              <span className="md:hidden">vs {opponent.shortName}</span>
              <span className="hidden md:inline">vs {opponent.name}</span>
            </span>
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <button
              id="matchday-open-tactics-btn"
              type="button"
              onClick={openTacticsOverlay}
              className="btn-ghost min-h-9 gap-1 border-sky-400/45 px-2.5 py-1 text-[11px] font-extrabold text-sky-100 hover:bg-sky-500/15 whitespace-nowrap cursor-pointer"
            >
              <ClipboardList className="h-3.5 w-3.5 text-sky-300 shrink-0" />
              전술실 열기
            </button>
            <button
              id="matchday-instant-kickoff-btn"
              type="button"
              onClick={triggerKickoffWalkIn}
              className="btn-primary min-h-9 gap-1 px-3 py-1 text-[11px] font-black whitespace-nowrap cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-current shrink-0" />
              바로 킥오프
            </button>
            <button
              type="button"
              onClick={handleCameraToggle}
              className="btn-ghost min-h-9 gap-1 px-2 py-1 text-[10.5px] font-bold text-slate-200 whitespace-nowrap cursor-pointer"
              title="지도 전체 보기 · 가까이 보기"
            >
              {cameraMode === 'follow_zoom' ? (
                <>
                  <MapIcon className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                  <span className="hidden sm:inline">전체 보기</span>
                  <span className="sm:hidden">전체</span>
                </>
              ) : (
                <>
                  <ZoomIn className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                  <span className="hidden sm:inline">가까이 보기</span>
                  <span className="sm:hidden">가까이</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowDpad((v) => !v)}
              aria-label="방향 패드 켜기·끄기"
              className={`inline-flex h-9 w-9 items-center justify-center rounded border transition-colors cursor-pointer ${
                showDpad
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                  : 'border-line bg-canvas text-slate-400 hover:text-white'
              }`}
            >
              <Gamepad2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={sfxMuted ? '효과음 켜기' : '효과음 끄기'}
              className="inline-flex h-9 w-9 items-center justify-center rounded border border-line bg-canvas text-slate-300 hover:text-white cursor-pointer"
            >
              {sfxMuted ? (
                <VolumeX className="h-3.5 w-3.5 text-slate-500" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
              )}
            </button>
          </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="modal-close shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Second compact strip: Zone hint + persistent walk-in mode selector */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
          <div className="flex flex-wrap items-center gap-1.5 text-slate-400">
            <span className="font-bold text-slate-200">
              {currentZone === 'locker_room' ? '라커룸 · 선수와 전술 보드' : '터널 · 오른쪽 끝이 그라운드'}
            </span>
            <span className="hidden sm:inline text-slate-500">·</span>
            <span className="hidden sm:inline">
              누르거나 WASD·방향키로 이동
            </span>
          </div>
          <div className="flex items-center gap-1 whitespace-nowrap">
            <span className="text-slate-500 font-semibold hidden sm:inline">
              경기 전 대기실
            </span>
            {WALKIN_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => handleChangeWalkinMode(m.id)}
                aria-pressed={walkinMode === m.id}
                className={`inline-flex min-h-7 items-center rounded border px-2 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap pointer-coarse:min-h-9 ${
                  walkinMode === m.id
                    ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                    : 'border-line bg-canvas text-slate-400 hover:text-slate-200'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Responsive Stage: Full-bleed on mobile follow_zoom, crisp centered map on desktop */}
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-0 sm:p-3 overflow-y-auto">
        <div className="w-full max-w-5xl px-2.5 sm:px-0">
          <div
            className={`relative -mx-2.5 sm:mx-0 overflow-hidden rounded-none sm:rounded-xl border-y sm:border border-line-strong bg-canvas ${
              cameraMode === 'follow_zoom'
                ? followView.isDesktop
                  ? 'aspect-[15/8] min-h-[200px]'
                  : 'min-h-[270px]'
                : 'aspect-[2/1] min-h-[200px]'
            }`}
            style={
              cameraMode === 'follow_zoom' && !followView.isDesktop
                ? { aspectRatio: `${followView.viewW} / ${followView.viewH}` }
                : undefined
            }
          >
            <canvas
              ref={canvasRef}
              width={canvasWidth * canvasRender.res}
              height={canvasHeight * canvasRender.res}
              onPointerDown={handleCanvasPointerDown}
              className="block h-full w-full select-none cursor-pointer touch-none"
              style={{ imageRendering: canvasRender.smooth ? 'auto' : 'pixelated' }}
            />

            {/* Crisp projected trigger badges & NPC nameplates */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              {triggerTags.map(
                (trig) =>
                  trig.visible && (
                    <button
                      key={trig.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (worldRef.current) {
                          commandMatchdayManagerMoveToTrigger(
                            worldRef.current,
                            trig.id,
                          );
                        }
                      }}
                      style={{
                        left: `${trig.leftPct}%`,
                        top: `${trig.topPct}%`,
                      }}
                      className={`hit-40 pointer-events-auto absolute -translate-x-1/2 ${
                        trig.anchorBelow ? 'translate-y-0' : '-translate-y-full'
                      } rounded border px-1.5 py-0.5 text-[11px] font-black leading-4 whitespace-nowrap cursor-pointer ${
                        trig.id === 'pitch_exit'
                          ? 'border-emerald-300/80 bg-[#052e16]/90 text-emerald-200'
                          : trig.id === 'trophy_plinth'
                            ? 'border-amber-300/80 bg-[#251a05]/92 text-amber-200'
                            : 'border-sky-400/75 bg-[#08192c]/90 text-sky-200'
                      }`}
                    >
                      {trig.label}
                    </button>
                  ),
              )}

              {npcTags.map(
                (tag) =>
                  tag.visible && (
                    <div
                      key={tag.id}
                      style={{
                        left: `${tag.leftPct}%`,
                        top: `${tag.topPct}%`,
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-full rounded border px-1 py-px text-[11px] font-bold leading-none whitespace-nowrap ${
                        tag.isSpotlightRival
                          ? 'border-amber-300/80 bg-[#271806]/90 text-amber-200'
                          : tag.role === 'opponent_manager'
                            ? 'border-rose-400/70 bg-[#260b14]/90 text-rose-200'
                            : tag.role === 'opponent_starter'
                              ? 'border-rose-400/50 bg-[#1a0b12]/85 text-slate-200'
                              : 'border-emerald-400/45 bg-[#061c17]/88 text-emerald-100'
                      }`}
                    >
                      {tag.isSpotlightRival ? '★ ' : ''}
                      {tag.name}
                    </div>
                  ),
              )}
            </div>

            {/* Quick Zone / Action Dock Overlay at Bottom Left of Canvas */}
            <div className="pointer-events-auto absolute bottom-2 left-2 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (worldRef.current) {
                    commandMatchdayManagerMoveToTrigger(
                      worldRef.current,
                      'matchday_whiteboard',
                    );
                  }
                }}
                className="inline-flex min-h-7 items-center gap-1 rounded border border-sky-400/55 bg-[#071422]/92 px-2 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-500/20 whitespace-nowrap cursor-pointer pointer-coarse:min-h-9"
              >
                <ClipboardList className="h-3 w-3 shrink-0" />
                전술 보드 앞으로
              </button>
              <button
                type="button"
                onClick={() => {
                  if (worldRef.current) {
                    commandMatchdayManagerMoveToTrigger(
                      worldRef.current,
                      'pitch_exit',
                    );
                  }
                }}
                className="inline-flex min-h-7 items-center gap-1 rounded border border-emerald-400/60 bg-[#052618]/92 px-2 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25 whitespace-nowrap cursor-pointer pointer-coarse:min-h-9"
              >
                그라운드로 나가기
                <ArrowRight className="h-3 w-3 shrink-0" />
              </button>
            </div>

            {/* Bottom-Right RPG Nearby Interact Prompt (Space / Tap) */}
            {nearbyPrompt && !activeBubble && !tacticsOpen && !trophyNoticeOpen && (
              <button
                id="matchday-nearby-prompt-btn"
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const w = worldRef.current;
                  if (!w) return;
                  const inter = nearbyPrompt.interaction;
                  if (inter.kind === 'trigger') {
                    handleTrigger(inter.triggerId);
                  } else {
                    const npc = w.npcs.find((n) => n.id === inter.npcId);
                    if (npc) handleNpcInteract(npc);
                  }
                }}
                className="pointer-events-auto absolute bottom-2 right-2 inline-flex min-h-8 items-center gap-1.5 rounded-md border border-emerald-400/75 bg-[#061812]/95 px-2.5 py-1 text-[10.5px] font-extrabold text-emerald-100 hover:bg-emerald-500/25 whitespace-nowrap cursor-pointer"
              >
                <MessageCircle className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                <span>{nearbyPrompt.label}</span>
                <kbd className="hidden sm:inline-flex items-center rounded bg-black/50 px-1 py-px font-mono text-[10px] font-bold text-emerald-200">
                  Space
                </kbd>
              </button>
            )}
          </div>

          {/* Optional Mobile / On-Screen D-Pad */}
          {showDpad && (
            <div className="mt-2.5 flex items-center justify-center gap-3 touch-none select-none">
              <div className="grid grid-cols-3 gap-1">
                <span />
                <button
                  type="button"
                  {...bindDpad(0, -1)}
                  aria-label="위 이동"
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-line-strong bg-panel text-slate-200 active:bg-emerald-500/25 touch-none cursor-pointer"
                >
                  <ChevronUp className="h-5 w-5" />
                </button>
                <span />
                <button
                  type="button"
                  {...bindDpad(-1, 0)}
                  aria-label="왼쪽 이동"
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-line-strong bg-panel text-slate-200 active:bg-emerald-500/25 touch-none cursor-pointer"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  {...bindDpad(0, 1)}
                  aria-label="아래 이동"
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-line-strong bg-panel text-slate-200 active:bg-emerald-500/25 touch-none cursor-pointer"
                >
                  <ChevronDown className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  {...bindDpad(1, 0)}
                  aria-label="오른쪽 이동"
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-line-strong bg-panel text-slate-200 active:bg-emerald-500/25 touch-none cursor-pointer"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* NPC Speech Bubble Popup */}
      {activeBubble && (() => {
        const npcKit = guardClubKitContrast(
          activeBubble.npc.clubPrimary,
          activeBubble.npc.clubSecondary,
        );
        return (
          <div
            id="matchday-npc-bubble-modal"
            className="modal-backdrop fixed inset-0 z-[63] flex items-end sm:items-center justify-center p-3"
            onClick={() => setActiveBubble(null)}
          >
            <div
              className="modal-panel w-full max-w-md overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                aria-hidden="true"
                className="h-0.5 w-full"
                style={{ backgroundColor: npcKit.primary }}
              />
              <div className="p-3.5 space-y-2.5">
                <div className="flex items-start gap-3">
                  <canvas
                    ref={portraitCanvasRef}
                    width={56}
                    height={56}
                    className="h-14 w-14 shrink-0 rounded-lg border border-line-strong bg-canvas"
                    style={{ imageRendering: 'pixelated' }}
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full border border-white/40 shrink-0"
                        style={{ backgroundColor: npcKit.primary }}
                      />
                      <span className="text-sm font-black text-white">
                        {activeBubble.npc.name}
                      </span>
                      <span className="rounded border border-line bg-canvas px-1.5 py-px text-[10px] font-bold text-slate-300">
                        {activeBubble.npc.positionLabel}
                      </span>
                      {activeBubble.npc.isSpotlightRival && (
                        <span className="rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-px text-[10px] font-extrabold text-amber-200">
                          ★ 주목 선수
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm leading-relaxed text-slate-100 break-keep">
                      “{activeBubble.text}”
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-line/60">
                  <span className="hidden sm:inline font-mono text-[10px] font-semibold text-slate-400">
                    Space 또는 Enter로 넘기기
                  </span>
                  <button
                    id="matchday-bubble-confirm-btn"
                    type="button"
                    data-sfx="none"
                    onClick={() => {
                      clubhouseSfx.playInteract();
                      setActiveBubble(null);
                    }}
                    className="btn-primary ml-auto inline-flex min-h-9 items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold cursor-pointer"
                  >
                    확인
                    <kbd className="hidden sm:inline-flex items-center rounded bg-black/30 px-1 py-px font-mono text-[10px]">
                      Space
                    </kbd>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Final Trophy Plinth Inspection Popup */}
      {trophyNoticeOpen && (
        <div
          className="modal-backdrop fixed inset-0 z-[63] flex items-center justify-center p-3"
          onClick={() => setTrophyNoticeOpen(false)}
        >
          <div
            className="modal-panel w-full max-w-md p-4 space-y-3 border-amber-400/45"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-amber-300 font-black text-sm">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>{competitionLabel} 우승 트로피</span>
            </div>
            <div className="rounded-lg bg-canvas py-4 px-3 flex flex-col items-center gap-2.5">
              <PixelTrophySvg variant={finalTrophyVariant} size={96} animate />
              <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1.5 text-white">
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-white/30 shrink-0"
                    style={{ backgroundColor: userKit.primary }}
                  />
                  {state.userClub.name}
                </span>
                <span className="font-mono text-[10px] text-amber-300/80">
                  VS
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-200">
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-white/30 shrink-0"
                    style={{ backgroundColor: oppKit.primary }}
                  />
                  {opponent.name}
                </span>
              </div>
            </div>
            <p className="text-xs text-slate-200 leading-relaxed break-keep">
              두 팀이 지나갈 터널 한가운데, 우승컵이 놓여 있습니다. 손을 댈 수 있는 건 이긴 팀뿐입니다.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTrophyNoticeOpen(false)}
                className="btn-ghost min-h-9 px-3 py-1.5 text-xs cursor-pointer"
              >
                닫기
                <span className="hidden sm:inline ml-1 font-mono text-[10px] text-slate-400">
                  (Space)
                </span>
              </button>
              <button
                type="button"
                data-sfx="none"
                onClick={() => {
                  setTrophyNoticeOpen(false);
                  triggerKickoffWalkIn();
                }}
                className="btn-primary min-h-9 px-3 py-1.5 text-xs cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current shrink-0" />
                그라운드로 나가기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Embedded MatchDayTacticsRoom Overlay */}
      {tacticsOpen && (
        <div className="fixed inset-0 z-[64] flex flex-col bg-[#05080f] overflow-hidden h-[100dvh]">
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-line bg-panel px-3 py-2">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-xs sm:text-sm font-black text-white">
              <ClipboardList className="h-4 w-4 shrink-0 text-sky-300" />
              <span className="min-w-0 truncate">전술실 · vs {opponent.name}</span>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={triggerKickoffWalkIn}
                className="btn-primary min-h-9 gap-1 px-3 py-1 text-xs cursor-pointer whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                바로 킥오프
              </button>
              <button
                type="button"
                onClick={() => setTacticsOpen(false)}
                className="btn-ghost min-h-9 px-2.5 py-1 text-xs cursor-pointer whitespace-nowrap"
              >
                대기실로
              </button>
            </div>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 sm:p-4 max-w-6xl w-full mx-auto">
            <MatchDayTacticsRoom
              opponent={opponent}
              opponentRoster={opponentRoster}
              opponentHistory={<OpponentHistoryLine opponent={opponent} roster={opponentRoster} />}
              opponentSubtitle={opponentSubtitle}
              isHome={isHome}
              headerBadge={`${competitionLabel} · ${roundLabel}`}
              headerAccent={headerAccent}
              firstLegBanner={firstLegBanner}
              activeTactic={activeTactic}
              defaultTactic={defaultTactic}
              formation={formation}
              starters={starters}
              bench={bench}
              chemistry={chemistry}
              managerTraitId={managerTraitId}
              tacticalHistory={tacticalHistory}
              staffCoachId={staffCoachId}
              conditionByPlayerId={worldPlayerConditions}
              missionHighlightPlayerIds={missionHighlightPlayerIds}
              playerTactics={playerTactics}
              roleFamiliarity={roleFamiliarity}
              focusedPlayerIds={focusedPlayerIds}
              spotlight={spotlight}
              onSelectTactic={onSelectTactic}
              onChangeFormation={onChangeFormation}
              onSwapSquad={onSwapSquad}
              onAutoOptimize={onAutoOptimize}
              onInspectPlayer={onInspectPlayer}
              onClickOpponentPlayerName={onClickOpponentPlayerName}
              onSetPlayerIndividualRole={onSetPlayerIndividualRole}
              onSetFocalPoint={onSetFocalPoint}
              onSetSetPieceTaker={onSetSetPieceTaker}
              onSetSubstitutionPolicy={onSetSubstitutionPolicy}
              onResetPlayerTactics={onResetPlayerTactics}
              teamStyleControl={tacticsTeamStyleControl}
            >
              {tacticsRoomActions}
            </MatchDayTacticsRoom>
          </div>
        </div>
      )}

      {/* 220ms Smooth Stadium Pitch Entrance Fade Curtain */}
      {enteringFade && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#03070e] transition-opacity duration-200 motion-reduce:transition-none"
        >
          <div className="text-center space-y-1.5">
            <div className="text-base sm:text-lg font-black text-emerald-300">
              킥오프
            </div>
            <div className="text-xs text-slate-300 font-bold">
              양 팀이 그라운드로 나갑니다
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
