import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  CloudRain,
  Compass,
  DoorOpen,
  Gamepad2,
  Heart,
  MessageCircle,
  Moon,
  Sun,
  Target,
  Trophy,
  User,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FORMATIONS, formatFormationShort } from '../../data/formations';
import { getPlayerAttributes } from '../../engine/attributeEngine';
import {
  NPC_PORTRAIT_RES,
  buildCharacterSpriteSheet,
  drawCharacterSpriteFrame,
  drawNpcPortraitCanvas,
  drawPixelHeartFx,
  drawRestingInjuredNpc,
  getCharacterHeadTopOffset,
  MANAGER_HEAD_TOP_OFFSET,
  resolveManagerAppearance,
  resolvePlayerNpcAppearance,
  type CharacterSpriteSheet,
  type LayeredCharAppearance,
} from '../../engine/clubhouseCharacterSprites';
import {
  CAMPUS_LOGICAL_HEIGHT,
  CAMPUS_LOGICAL_WIDTH,
  CLUBHOUSE_ZONE_DOORS,
  RPG_DEFAULT_CAMERA_MODE,
  applyPortalTransition,
  buildCampusNpcsFromGameState,
  buildClubhouseSceneBundle,
  canClaimDrillReward,
  canEncourageThisRound,
  commandManagerMoveToPixel,
  computeRpgCameraViewport,
  createClubhouseWorld,
  resolveRpgFollowViewSize,
  determineCampusAtmosphere,
  findNearestInteractable,
  getClubhouseEffectiveRound,
  getDrillCooldownRemaining,
  getPortalLabelWorldY,
  normalizeClubhouseState,
  screenToWorld,
  spawnEncouragementHearts,
  stepClubhouseWorld,
  tileToPixelCenter,
  warpManagerToZone,
  worldToViewportPct,
  type RpgCameraMode,
  type RpgCameraViewport,
} from '../../engine/clubhouseMapEngine';
import {
  CLUBHOUSE_TILE_SIZE,
  ProceduralClubhouseAtlas,
  drawClubhouseContactShading,
  drawClubhouseLampGlows,
  drawClubhouseWindowLight,
  drawOutdoorDaylightGrade,
  drawOutdoorPitchMarkings,
  drawSeamlessExecutiveCarpet,
  drawSeamlessLockerClubRug,
} from '../../engine/clubhousePixelAtlas';
import { pickDynamicClubhouseConversation } from '../../engine/clubhouseDialogueEngine';
import { clubhouseSfx } from '../../engine/clubhouseSfx';
import { getMoraleLabel, getMoraleTier } from '../../engine/conditionEngine';
import { USER_CLUB_ID } from '../../engine/matchEngine';
import { resolveEquippedCabinet, resolveShownRelics } from '../../engine/masteryEngine';
import { getUserRank } from '../../engine/standingsEngine';
import { TACTICS } from '../../engine/tacticEngine';
import { buildLiveTrophyCabinet } from '../../engine/trophyCabinetEngine';
import { getYouthScoutReport } from '../../engine/youthAcademyEngine';
import { ModalBodyLock } from '../../hooks/useBodyScrollLock';
import { useGame } from '../../store/GameContext';
import type { PhoneTarget } from '../phone/ManagerPhoneSheet';
import type {
  ClubhouseConversationScript,
  ClubhouseDrillKind,
  ClubhouseNpcBadgeIcon,
  ClubhouseNpcEntity,
  ClubhousePendingInteraction,
  ClubhousePortal,
  ClubhouseSceneId,
  ClubhouseTrigger,
  ClubhouseWorld,
  ClubhouseZoneId,
} from '../../types/clubhouse';
import {
  MAX_INDIVIDUAL_ROLES,
  PLAYER_ROLE_DEFINITIONS,
  ROLE_FAMILIARITY_INITIAL,
  getRoleFamiliarityKey,
} from '../../types/tactics';
import { formatDecimal1 } from '../../utils/numberFormat';
import { NAME_TAG_HEIGHT, SMALL_FIGURE_PX, nameTagOffsets, nameTagWidth, placeNameTags } from '../../utils/nameTagLayout';
import { squadCardNames } from '../../utils/playerShortName';
import { CountryFlagSvg } from '../common/CountryFlagSvg';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { getRelicLabel } from '../common/cabinetThemes';
import { PixelRelicSvg } from '../common/PixelRelicSvg';
import { PixelTrophySvg } from '../common/PixelTrophySvg';
import { ClubhouseDrillModal } from './ClubhouseDrillModal';
import { useCanvasRenderScale } from './useCanvasRenderScale';

export interface ClubhouseCampusViewProps {
  /** Pause keyboard capture while an external modal sits above the dashboard */
  paused?: boolean;
  nextMatchSummary?: {
    opponentName: string;
    isHome: boolean;
    /** a one-off final: neither home nor away */
    isNeutral?: boolean;
    competitionLabel: string;
    roundLabel: string;
  } | null;
  onOpenTacticsTab: () => void;
  onOpenTrainingTab: () => void;
  onOpenAcademyTab: () => void;
  onOpenMatchTab: () => void;
  onOpenTrophyCabinet: () => void;
  /** tier careers only: the manager's desk and the scout desk lead to the club office */
  onOpenPhone?: (target: PhoneTarget) => void;
  onInspectPlayer?: (playerId: string) => void;
}

type ActiveModalState =
  | {
      kind: 'npc';
      npcId: string;
      script: ClubhouseConversationScript;
      focusedChoiceIndex: number;
      selectedChoiceId: string | null;
      justEncouraged: boolean;
      rewardText?: string;
      showProfile: boolean;
    }
  | { kind: 'trigger'; triggerId: string }
  | null;

interface HtmlOverlayNpcTag {
  id: string;
  name: string;
  pos: string;
  leftPct: number;
  topPct: number;
  badgeTopPct: number;
  badge: ClubhouseNpcBadgeIcon;
  accentHex: string;
  showName: boolean;
  isMedicalRest: boolean;
}

interface HtmlOverlayTriggerTag {
  id: string;
  label: string;
  leftPct: number;
  topPct: number;
}

interface HtmlOverlayPortalTag {
  id: string;
  portal: ClubhousePortal;
  leftPct: number;
  topPct: number;
}

// v12.76: overlay tags re-render only when a shown field changes (positions kept to 0.01%)
function quantizeOverlayPct(v: number): number {
  return Math.round(v * 100) / 100;
}

function sameOverlayNpcTags(
  a: readonly HtmlOverlayNpcTag[],
  b: readonly HtmlOverlayNpcTag[],
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i];
    const y = b[i];
    if (
      x.id !== y.id ||
      x.name !== y.name ||
      x.pos !== y.pos ||
      x.leftPct !== y.leftPct ||
      x.topPct !== y.topPct ||
      x.badgeTopPct !== y.badgeTopPct ||
      x.badge !== y.badge ||
      x.accentHex !== y.accentHex ||
      x.showName !== y.showName ||
      x.isMedicalRest !== y.isMedicalRest
    ) {
      return false;
    }
  }
  return true;
}

function sameOverlayPortalTags(
  a: readonly HtmlOverlayPortalTag[],
  b: readonly HtmlOverlayPortalTag[],
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i];
    const y = b[i];
    if (
      x.id !== y.id ||
      x.portal !== y.portal ||
      x.leftPct !== y.leftPct ||
      x.topPct !== y.topPct
    ) {
      return false;
    }
  }
  return true;
}

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
}

function buildRainDrops(): RainDrop[] {
  const drops: RainDrop[] = [];
  for (let i = 0; i < 72; i += 1) {
    drops.push({
      x: (i * 53) % CAMPUS_LOGICAL_WIDTH,
      y: 64 + ((i * 37) % (CAMPUS_LOGICAL_HEIGHT - 64)),
      len: 4 + (i % 3),
      speed: 145 + (i % 4) * 18,
    });
  }
  return drops;
}

function NpcChibiPortrait({
  appearance,
  size = 'md',
}: {
  appearance: LayeredCharAppearance;
  size?: 'sm' | 'md';
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const w = size === 'sm' ? 42 : 56;
  const h = size === 'sm' ? 48 : 64;
  useEffect(() => {
    if (!ref.current) return;
    drawNpcPortraitCanvas(ref.current, appearance);
  }, [appearance]);

  return (
    <canvas
      ref={ref}
      width={w * NPC_PORTRAIT_RES}
      height={h * NPC_PORTRAIT_RES}
      className="shrink-0 rounded-md border border-line-strong bg-canvas"
      style={{ width: w, height: h }}
    />
  );
}

const ZONE_WARP_BUTTONS: ReadonlyArray<{
  id: ClubhouseZoneId;
  sceneId: ClubhouseSceneId;
  label: string;
}> = [
  { id: 'office', sceneId: 'indoor', label: '감독실·전술실' },
  { id: 'locker', sceneId: 'indoor', label: '라커룸·재활실' },
  { id: 'pitch', sceneId: 'outdoor', label: '야외 훈련장' },
  { id: 'academy', sceneId: 'outdoor', label: '유스 구장' },
];

export function ClubhouseCampusView({
  paused = false,
  nextMatchSummary = null,
  onOpenTacticsTab,
  onOpenTrainingTab,
  onOpenAcademyTab,
  onOpenMatchTab,
  onOpenTrophyCabinet,
  onOpenPhone,
  onInspectPlayer,
}: ClubhouseCampusViewProps) {
  const {
    state,
    legacyState,
    activeTactic,
    chemistry,
    ratings,
    encourageClubhousePlayer,
  } = useGame();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const atlasRef = useRef<ProceduralClubhouseAtlas | null>(null);
  const worldRef = useRef<ClubhouseWorld | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const dpadRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const hoverWorldRef = useRef<{ x: number; y: number } | null>(null);
  const rainRef = useRef<RainDrop[]>(buildRainDrops());
  const transitionTimerRef = useRef<number | null>(null);
  const transitioningRef = useRef<boolean>(false);
  // v12.76: render-loop hold flags + resume hook (set by the main loop effect)
  const loopHoldRef = useRef<{ paused: boolean; offscreen: boolean }>({
    paused: false,
    offscreen: false,
  });
  const kickLoopRef = useRef<(() => void) | null>(null);

  const managerSheetsRef = useRef<{
    key: string;
    indoor: CharacterSpriteSheet | null;
    outdoor: CharacterSpriteSheet | null;
  }>({ key: '', indoor: null, outdoor: null });

  const npcSpritesRef = useRef<
    Map<
      string,
      {
        key: string;
        appearance: LayeredCharAppearance;
        sheet: CharacterSpriteSheet | null;
      }
    >
  >(new Map());

  const [activeScene, setActiveScene] = useState<ClubhouseSceneId>('indoor');
  const [currentZone, setCurrentZone] = useState<ClubhouseZoneId>('office');
  const [fadeOpacity, setFadeOpacity] = useState<number>(0);
  const [activeModal, setActiveModal] = useState<ActiveModalState>(null);
  const activeModalRef = useRef<ActiveModalState>(activeModal);
  activeModalRef.current = activeModal;
  const [activeDrill, setActiveDrill] = useState<ClubhouseDrillKind | null>(null);
  const [nearbyHint, setNearbyHint] = useState<{
    interaction: ClubhousePendingInteraction;
    label: string;
  } | null>(null);
  const [overlayNpcs, setOverlayNpcs] = useState<HtmlOverlayNpcTag[]>([]);
  const [overlayTrigger, setOverlayTrigger] =
    useState<HtmlOverlayTriggerTag | null>(null);
  const [overlayPortals, setOverlayPortals] = useState<HtmlOverlayPortalTag[]>([]);
  const [sfxMuted, setSfxMuted] = useState<boolean>(() =>
    clubhouseSfx.isMuted(),
  );
  const [showDpad, setShowDpad] = useState<boolean>(false);
  // v12.40: PC and mobile both open on the follow-zoom camera (desktop 360x192, mobile 320x240)
  const [cameraMode, setCameraMode] = useState<RpgCameraMode>(RPG_DEFAULT_CAMERA_MODE);
  const cameraModeRef = useRef<RpgCameraMode>(cameraMode);
  cameraModeRef.current = cameraMode;
  const [followView, setFollowView] = useState(() =>
    resolveRpgFollowViewSize(typeof window !== 'undefined' ? window.innerWidth : undefined),
  );
  const followViewRef = useRef(followView);
  useEffect(() => {
    followViewRef.current = followView;
  }, [followView]);
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onResize = () => {
      const next = resolveRpgFollowViewSize(window.innerWidth);
      setFollowView((prev) => (prev.isDesktop === next.isDesktop ? prev : next));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const canvasW = cameraMode === 'follow_zoom' ? followView.viewW : CAMPUS_LOGICAL_WIDTH;
  const canvasH = cameraMode === 'follow_zoom' ? followView.viewH : CAMPUS_LOGICAL_HEIGHT;
  const { scale: canvasRender, resRef: canvasRenderResRef } = useCanvasRenderScale(canvasRef, canvasW);
  const smoothCamTargetRef = useRef<{
    x: number;
    y: number;
    initialized: boolean;
  }>({ x: 160, y: 200, initialized: false });
  const viewportRef = useRef<RpgCameraViewport>(
    computeRpgCameraViewport(
      CAMPUS_LOGICAL_WIDTH,
      CAMPUS_LOGICAL_HEIGHT,
      followView.viewW,
      followView.viewH,
      160,
      200,
      cameraMode,
    ),
  );

  const season = state.season;
  const currentRound = getClubhouseEffectiveRound(state);
  const normalizedClubhouse = useMemo(
    () => normalizeClubhouseState(season?.clubhouseState),
    [season?.clubhouseState],
  );
  const encourageAvailable = canEncourageThisRound(
    normalizedClubhouse,
    currentRound,
  );
  const drillRewardAvailable = canClaimDrillReward(
    normalizedClubhouse,
    currentRound,
  );
  const drillCooldownRemaining = getDrillCooldownRemaining(
    normalizedClubhouse,
    currentRound,
  );
  const liveTrophies = useMemo(() => buildLiveTrophyCabinet(state), [state]);
  const trophyCount = liveTrophies.length;
  const cabinetTheme = resolveEquippedCabinet(legacyState.mastery);
  const shownRelics = resolveShownRelics(legacyState.mastery);
  const atmosphere = useMemo(() => determineCampusAtmosphere(state), [state]);
  const sceneBundle = useMemo(() => buildClubhouseSceneBundle(), []);

  const formationMagnetCoords = useMemo(() => {
    const slots = FORMATIONS[state.formation]?.slots ?? [];
    return slots.map((s) => {
      const mx = Math.round(8 + ((100 - s.y) / 100) * 20);
      const my = Math.round(8 + (s.x / 100) * 12);
      return [mx, my] as const;
    });
  }, [state.formation]);

  const syncedNpcs = useMemo(
    () => buildCampusNpcsFromGameState(state, sceneBundle),
    [state, sceneBundle],
  );

  const syncedNpcsRef = useRef<ClubhouseNpcEntity[]>(syncedNpcs);
  const stateRef = useRef(state);
  const atmosphereRef = useRef(atmosphere);
  const nextOpponentNameRef = useRef<string | null>(
    nextMatchSummary?.opponentName ?? null,
  );
  const npcTalkCountRef = useRef<Map<string, number>>(new Map());
  const recentScriptIdsRef = useRef<string[]>([]);
  const trophyCountRef = useRef<number>(trophyCount);
  const cabinetThemeRef = useRef(cabinetTheme);
  const magnetCoordsRef = useRef(formationMagnetCoords);
  const clubColorsRef = useRef({
    primary: state.userClub.primaryColor,
    secondary: state.userClub.secondaryColor,
  });
  const managerAvatarRef = useRef(state.manager.avatar);

  useEffect(() => {
    syncedNpcsRef.current = syncedNpcs;
    stateRef.current = state;
    atmosphereRef.current = atmosphere;
    nextOpponentNameRef.current = nextMatchSummary?.opponentName ?? null;
    trophyCountRef.current = trophyCount;
    cabinetThemeRef.current = cabinetTheme;
    magnetCoordsRef.current = formationMagnetCoords;
    clubColorsRef.current = {
      primary: state.userClub.primaryColor,
      secondary: state.userClub.secondaryColor,
    };
    managerAvatarRef.current = state.manager.avatar;

    if (!worldRef.current) {
      worldRef.current = createClubhouseWorld(state);
    } else {
      const prevNpcsById = new Map(worldRef.current.npcs.map((n) => [n.id, n]));
      worldRef.current.npcs = syncedNpcs.map((fresh) => {
        const old = prevNpcsById.get(fresh.id);
        if (old && old.slotId === fresh.slotId) {
          return {
            ...fresh,
            x: old.x,
            y: old.y,
            targetX: old.targetX,
            targetY: old.targetY,
            dir: old.dir,
            animPhase: old.animPhase,
            heartFxTimer: old.heartFxTimer,
          };
        }
        return fresh;
      });
      worldRef.current.weather = atmosphere.weather;
      worldRef.current.timeOfDay = atmosphere.timeOfDay;
    }
  }, [
    state,
    syncedNpcs,
    trophyCount,
    cabinetTheme,
    formationMagnetCoords,
    atmosphere,
    nextMatchSummary?.opponentName,
  ]);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  /** Smooth 220ms RPG room-fade transition when moving through portals or switching wings */
  const runSceneFadeTransition = useCallback((onMidpoint: () => void) => {
    if (transitioningRef.current) return;
    transitioningRef.current = true;
    // v12.76: a parked loop runs through the fade so the new room gets drawn
    kickLoopRef.current?.();
    setActiveModal(null);
    setFadeOpacity(1);
    clubhouseSfx.playWarp();
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
    }
    transitionTimerRef.current = window.setTimeout(() => {
      onMidpoint();
      transitionTimerRef.current = window.setTimeout(() => {
        setFadeOpacity(0);
        transitioningRef.current = false;
        transitionTimerRef.current = null;
      }, 60);
    }, 140);
  }, []);

  const triggerPortal = useCallback(
    (portal: ClubhousePortal) => {
      runSceneFadeTransition(() => {
        const world = worldRef.current;
        if (!world) return;
        const nextScene = applyPortalTransition(world, portal);
        smoothCamTargetRef.current.initialized = false;
        setActiveScene(nextScene);
        setCurrentZone(world.manager.zone);
      });
    },
    [runSceneFadeTransition],
  );

  const openInteraction = useCallback(
    (interaction: ClubhousePendingInteraction) => {
      if (interaction.kind === 'portal') {
        const world = worldRef.current;
        const found = world?.map.portals.find(
          (p) => p.id === interaction.portalId,
        );
        if (found) triggerPortal(found);
        return;
      }
      if (interaction.kind === 'npc') {
        const npc = syncedNpcsRef.current.find(
          (n) => n.id === interaction.npcId,
        );
        if (!npc) return;
        if (npc.hasExclamation) {
          clubhouseSfx.playBubblePop();
        } else {
          clubhouseSfx.playInteract();
        }
        const prevTalkCount = npcTalkCountRef.current.get(npc.id) ?? 0;
        npcTalkCountRef.current.set(npc.id, prevTalkCount + 1);
        const script = pickDynamicClubhouseConversation({
          npc,
          state: stateRef.current,
          weather: atmosphereRef.current.weather,
          timeOfDay: atmosphereRef.current.timeOfDay,
          nextOpponentName: nextOpponentNameRef.current,
          recentScriptIds: recentScriptIdsRef.current,
          salt: prevTalkCount,
        });
        recentScriptIdsRef.current = [
          ...recentScriptIdsRef.current.filter((id) => id !== script.id),
          script.id,
        ].slice(-8);
        keysRef.current.clear();
        dpadRef.current = { x: 0, y: 0 };
        if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        setActiveModal({
          kind: 'npc',
          npcId: interaction.npcId,
          script,
          focusedChoiceIndex: 0,
          selectedChoiceId: null,
          justEncouraged: false,
          showProfile: false,
        });
      } else {
        keysRef.current.clear();
        dpadRef.current = { x: 0, y: 0 };
        if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        clubhouseSfx.playInteract();
        setActiveModal({ kind: 'trigger', triggerId: interaction.triggerId });
      }
    },
    [triggerPortal],
  );

  const handleToggleMute = useCallback(() => {
    setSfxMuted((prev) => {
      const next = !prev;
      clubhouseSfx.setMuted(next);
      return next;
    });
  }, []);

  const handleWarpZone = useCallback(
    (zoneId: ClubhouseZoneId) => {
      const world = worldRef.current;
      if (!world) return;
      const targetScene = sceneBundle.zones[zoneId].sceneId;
      if (targetScene !== world.activeScene) {
        runSceneFadeTransition(() => {
          if (!worldRef.current) return;
          const res = warpManagerToZone(worldRef.current, zoneId);
          smoothCamTargetRef.current.initialized = false;
          setActiveScene(res.newScene);
          setCurrentZone(zoneId);
        });
      } else {
        warpManagerToZone(world, zoneId);
        smoothCamTargetRef.current.initialized = false;
        setCurrentZone(zoneId);
        setActiveModal(null);
        clubhouseSfx.playWarp();
      }
    },
    [sceneBundle, runSceneFadeTransition],
  );

  const handleTriggerNearest = useCallback(() => {
    const world = worldRef.current;
    if (!world) return;
    const nearest = findNearestInteractable(world, 38);
    if (nearest) {
      openInteraction(nearest);
    }
  }, [openInteraction]);

  // v12.76: stable close handler for the drill modal (its key listener depends on onClose)
  const handleCloseDrill = useCallback(() => {
    setActiveDrill(null);
  }, []);

  // Keyboard listener (WASD / Arrows / E / Space / Enter / Escape + Full RPG Dialogue Choice Controls)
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
      if (paused || activeDrill !== null || isInputFocused()) return;
      const key = e.key.toLowerCase();
      const code = e.code;
      const isEsc = key === 'escape' || code === 'Escape';
      const isConfirm =
        code === 'Space' ||
        key === ' ' ||
        key === 'spacebar' ||
        code === 'Enter' ||
        code === 'NumpadEnter' ||
        key === 'enter' ||
        code === 'KeyE' ||
        key === 'e';
      const isDown = key === 's' || key === 'arrowdown' || code === 'KeyS' || code === 'ArrowDown';
      const isUp = key === 'w' || key === 'arrowup' || code === 'KeyW' || code === 'ArrowUp';

      if (activeModal) {
        if (isEsc) {
          e.preventDefault();
          setActiveModal(null);
          return;
        }

        if (activeModal.kind === 'npc') {
          const choices = activeModal.script.choices;
          const isChoosing =
            !activeModal.justEncouraged &&
            activeModal.selectedChoiceId === null &&
            choices.length > 0;

          if (isChoosing) {
            if (isDown) {
              e.preventDefault();
              clubhouseSfx.playStep('indoor');
              setActiveModal((prev) =>
                prev && prev.kind === 'npc'
                  ? {
                      ...prev,
                      focusedChoiceIndex:
                        (prev.focusedChoiceIndex + 1) % prev.script.choices.length,
                    }
                  : prev,
              );
              return;
            }
            if (isUp) {
              e.preventDefault();
              clubhouseSfx.playStep('indoor');
              setActiveModal((prev) =>
                prev && prev.kind === 'npc'
                  ? {
                      ...prev,
                      focusedChoiceIndex:
                        (prev.focusedChoiceIndex - 1 + prev.script.choices.length) %
                        prev.script.choices.length,
                    }
                  : prev,
              );
              return;
            }
            if (isConfirm) {
              e.preventDefault();
              if (e.repeat) return;
              const picked =
                choices[activeModal.focusedChoiceIndex] ?? choices[0];
              if (picked) {
                clubhouseSfx.playInteract();
                setActiveModal((prev) =>
                  prev && prev.kind === 'npc'
                    ? { ...prev, selectedChoiceId: picked.id, justEncouraged: false }
                    : prev,
                );
              }
              return;
            }
            const numPick =
              key === '1' || code === 'Digit1'
                ? 1
                : key === '2' || code === 'Digit2'
                  ? 2
                  : key === '3' || code === 'Digit3'
                    ? 3
                    : null;
            if (numPick !== null) {
              const numIdx = numPick - 1;
              const picked = choices[numIdx];
              if (picked) {
                e.preventDefault();
                clubhouseSfx.playInteract();
                setActiveModal((prev) =>
                  prev && prev.kind === 'npc'
                    ? {
                        ...prev,
                        focusedChoiceIndex: numIdx,
                        selectedChoiceId: picked.id,
                        justEncouraged: false,
                      }
                    : prev,
                );
              }
              return;
            }
            return;
          }

          // After reading the player's reaction or encouragement reply, Space/Enter/E closes cleanly!
          if (isConfirm) {
            e.preventDefault();
            if (e.repeat) return;
            setActiveModal(null);
            return;
          }
          return;
        }

        // Facility trigger popup: Space/Enter/E closes cleanly
        if (isConfirm) {
          e.preventDefault();
          if (e.repeat) return;
          setActiveModal(null);
        }
        return;
      }

      const dirKey = normalizeDirKey(e.key, code);
      if (dirKey) {
        e.preventDefault();
        keysRef.current.add(dirKey);
        return;
      }
      if (isConfirm) {
        if (e.repeat) return;
        const world = worldRef.current;
        if (!world) return;
        const nearest = findNearestInteractable(world, 38);
        if (nearest) {
          e.preventDefault();
          openInteraction(nearest);
        }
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
      dpadRef.current = { x: 0, y: 0 };
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [paused, activeModal, activeDrill, openInteraction]);

  // v12.76: the render loop parks while paused, a drill or a dialogue is open, or the canvas is
  // off-screen (the last frame stays up); kickLoopRef resumes it or repaints one still frame
  const loopPaused = paused || activeDrill !== null || activeModal !== null;
  useEffect(() => {
    loopHoldRef.current.paused = loopPaused;
    kickLoopRef.current?.();
  }, [loopPaused, followView, cameraMode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      loopHoldRef.current.offscreen = !entry.isIntersecting;
      if (entry.isIntersecting) kickLoopRef.current?.();
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  // Main animation & rendering loop
  useEffect(() => {
    if (!atlasRef.current) {
      atlasRef.current = new ProceduralClubhouseAtlas();
    }
    if (!worldRef.current) {
      worldRef.current = createClubhouseWorld(state);
    }

    let rafId = 0;
    let lastTs = performance.now();
    let overlayThrottle = 0;
    // v12.76: `running` is false while the loop is parked; unchanged overlays skip setState
    let running = false;
    let disposed = false;
    let lastOverlayNpcs: HtmlOverlayNpcTag[] | null = null;
    let lastOverlayPortals: HtmlOverlayPortalTag[] | null = null;

    const ensureManagerSheets = () => {
      const av = managerAvatarRef.current;
      const cc = clubColorsRef.current;
      const key = `${av.gender}|${av.skinTone}|${av.hairStyle}|${av.hairColor}|${av.outfit}|${cc.primary}|${cc.secondary}`;
      if (managerSheetsRef.current.key !== key) {
        const indoorApp = resolveManagerAppearance({
          avatar: av,
          clubPrimary: cc.primary,
          clubSecondary: cc.secondary,
          isOutdoorTracksuit: false,
        });
        const outdoorApp = resolveManagerAppearance({
          avatar: av,
          clubPrimary: cc.primary,
          clubSecondary: cc.secondary,
          isOutdoorTracksuit: true,
        });
        managerSheetsRef.current = {
          key,
          indoor: buildCharacterSpriteSheet(indoorApp),
          outdoor: buildCharacterSpriteSheet(outdoorApp),
        };
      }
    };

    const getNpcSpriteEntry = (npc: ClubhouseNpcEntity) => {
      const cc = clubColorsRef.current;
      const key = `${npc.player.id}|${npc.roleTag}|${npc.isAcademyYouth ? 1 : 0}|${cc.primary}|${cc.secondary}`;
      const cached = npcSpritesRef.current.get(npc.id);
      if (cached && cached.key === key) return cached;
      const appearance = resolvePlayerNpcAppearance({
        player: npc.player,
        clubPrimary: cc.primary,
        clubSecondary: cc.secondary,
        roleTag: npc.roleTag,
        isAcademyYouth: npc.isAcademyYouth,
      });
      const entry = {
        key,
        appearance,
        sheet: buildCharacterSpriteSheet(appearance),
      };
      npcSpritesRef.current.set(npc.id, entry);
      return entry;
    };

    const drawPixelFootball = (
      ctx: CanvasRenderingContext2D,
      bx: number,
      by: number,
      bz: number,
    ) => {
      const x = Math.round(bx);
      const y = Math.round(by);
      const z = Math.round(bz);
      ctx.fillStyle = 'rgba(8, 20, 12, 0.36)';
      ctx.fillRect(x - 2, y, 5, 2);
      const ly = y - 3 - z;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x - 2, ly - 1, 5, 5);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x - 1, ly, 3, 3);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x, ly + 1, 1, 1);
    };

    const renderFrame = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;

      const world = worldRef.current;
      const canvas = canvasRef.current;
      const atlas = atlasRef.current;
      if (!world || !canvas || !atlas) {
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }

      // Pause movement while RPG popup modal or room fade is active
      let moveX = 0;
      let moveY = 0;
      if (!transitioningRef.current && !activeModalRef.current) {
        moveX = dpadRef.current.x;
        moveY = dpadRef.current.y;
        if (keysRef.current.has('arrowleft') || keysRef.current.has('a'))
          moveX -= 1;
        if (keysRef.current.has('arrowright') || keysRef.current.has('d'))
          moveX += 1;
        if (keysRef.current.has('arrowup') || keysRef.current.has('w'))
          moveY -= 1;
        if (keysRef.current.has('arrowdown') || keysRef.current.has('s'))
          moveY += 1;
      }

      const stepRes = stepClubhouseWorld(world, { moveX, moveY }, dt);
      if (stepRes.footstepSurface) {
        clubhouseSfx.playStep(stepRes.footstepSurface);
      }
      if (stepRes.zoneChanged) {
        setCurrentZone(stepRes.zoneChanged);
      }
      if (stepRes.portalTriggered) {
        triggerPortal(stepRes.portalTriggered);
      } else if (stepRes.arrivedInteraction) {
        openInteraction(stepRes.arrivedInteraction);
      }

      // Smooth follow-zoom camera update (snaps immediately on scene/warp transitions)
      const camTarget = smoothCamTargetRef.current;
      const desiredX = world.manager.x;
      const desiredY = world.manager.y - 8;
      if (!camTarget.initialized) {
        camTarget.x = desiredX;
        camTarget.y = desiredY;
        camTarget.initialized = true;
      } else {
        const camAlpha = 1 - Math.exp(-10 * Math.max(dt, 0.008));
        camTarget.x += (desiredX - camTarget.x) * camAlpha;
        camTarget.y += (desiredY - camTarget.y) * camAlpha;
      }

      const vp = computeRpgCameraViewport(
        CAMPUS_LOGICAL_WIDTH,
        CAMPUS_LOGICAL_HEIGHT,
        followViewRef.current.viewW,
        followViewRef.current.viewH,
        camTarget.x,
        camTarget.y,
        cameraModeRef.current,
      );
      viewportRef.current = vp;

      // v12.76: park after this frame while held (room fades and floating hearts play out first)
      const hold = loopHoldRef.current;
      const parkAfterFrame =
        (hold.paused || hold.offscreen) &&
        !transitioningRef.current &&
        world.floatingFx.length === 0;

      // Sync crisp native-DPI HTML overlays at ~14Hz (zero canvas font blur!)
      overlayThrottle += dt;
      if (overlayThrottle >= 0.07 || parkAfterFrame || lastOverlayNpcs === null) {
        overlayThrottle = 0;
        const mgr = world.manager;
        const activeNpcs = world.npcs.filter(
          (n) => n.sceneId === world.activeScene,
        );
        const nextOverlayNpcs: HtmlOverlayNpcTag[] = [];
        const isDesktopView = followViewRef.current.isDesktop;
        const cardName = squadCardNames(isDesktopView ? [] : world.npcs.map((n) => n.player.name));
        for (const npc of activeNpcs) {
          const distToMgr = Math.hypot(npc.x - mgr.x, npc.y - mgr.y);
          const distToHover = hoverWorldRef.current
            ? Math.hypot(
                npc.x - hoverWorldRef.current.x,
                npc.y - 14 - hoverWorldRef.current.y,
              )
            : 999;
          const isRest = npc.routine === 'medical_rest';
          const accentHex = npc.isInjured
            ? '#f43f5e'
            : npc.isFocused
              ? '#a855f7'
              : npc.isAcademyYouth
                ? '#38bdf8'
                : npc.isPotm
                  ? '#f59e0b'
                  : '#10b981';
          const headOffset = getCharacterHeadTopOffset(
            getNpcSpriteEntry(npc).appearance.heightTier,
          );
          const headY = isRest ? npc.y - 16 : npc.y - headOffset;
          const feetProj = worldToViewportPct(npc.x, npc.y + 4, vp);
          if (!feetProj.visible) continue;
          const badgeProj = worldToViewportPct(
            npc.x,
            Math.max(4, headY - 4),
            vp,
          );
          nextOverlayNpcs.push({
            id: npc.id,
            name: isDesktopView ? npc.player.name : cardName(npc.player.name),
            pos: npc.player.mainPositions[0] ?? npc.player.position,
            leftPct: quantizeOverlayPct(feetProj.leftPct),
            topPct: quantizeOverlayPct(feetProj.topPct),
            badgeTopPct: quantizeOverlayPct(badgeProj.topPct),
            badge: npc.badgeIcon,
            accentHex,
            showName: distToMgr <= 85 || distToHover <= 28,
            isMedicalRest: isRest,
          });
        }
        // Name tags hang under the boots; one that would cover another tag, a door or a person goes lower or over the head
        const pxPerPctX = canvas.clientWidth / 100;
        const pxPerPctY = canvas.clientHeight / 100;
        const worldPx = canvas.clientHeight / vp.viewH;
        const mgrHead = worldToViewportPct(mgr.x, mgr.y - MANAGER_HEAD_TOP_OFFSET, vp);
        const people = [
          ...nextOverlayNpcs.map((tag) => ({
            x: tag.leftPct * pxPerPctX,
            halfWidth: (tag.isMedicalRest ? 15 : 8) * worldPx,
            // the "!" chip over a head must stay readable too
            top: tag.badgeTopPct * pxPerPctY - (tag.badge ? NAME_TAG_HEIGHT : 0),
            chin: tag.badgeTopPct * pxPerPctY + 18 * worldPx,
            boots: tag.topPct * pxPerPctY - 3 * worldPx,
          })),
          // the manager with the cursor over his head
          {
            x: mgrHead.leftPct * pxPerPctX,
            halfWidth: 8 * worldPx,
            top: mgrHead.topPct * pxPerPctY - 5 * worldPx,
            chin: mgrHead.topPct * pxPerPctY + 14 * worldPx,
            boots: mgrHead.topPct * pxPerPctY + MANAGER_HEAD_TOP_OFFSET * worldPx,
          },
        ];
        const faces = people.map((b) => ({ left: b.x - b.halfWidth, right: b.x + b.halfWidth, top: b.top, bottom: b.chin }));
        const bodies = people.map((b) => ({ left: b.x - b.halfWidth, right: b.x + b.halfWidth, top: b.top, bottom: b.boots }));
        const doors = world.map.portals.flatMap((portal) => {
          const at = worldToViewportPct(portal.centerTx * CLUBHOUSE_TILE_SIZE, getPortalLabelWorldY(portal), vp);
          if (!at.visible) return [];
          const cx = at.leftPct * pxPerPctX;
          const cy = at.topPct * pxPerPctY;
          const half = nameTagWidth(`▼ ${portal.label}`, 34) / 2;
          return [{ left: cx - half, right: cx + half, top: cy - 11, bottom: cy + 11 }];
        });
        const inView = (top: number) => top >= 0 && top + NAME_TAG_HEIGHT <= canvas.clientHeight;
        const tagMoves = placeNameTags(
          nextOverlayNpcs.flatMap((tag, i) =>
            tag.showName
              ? [
                  {
                    id: tag.id,
                    cx: tag.leftPct * pxPerPctX,
                    top: tag.topPct * pxPerPctY,
                    width: nameTagWidth(`${tag.pos} ${tag.name}`),
                    // never across his own legs, and never so far that it hangs under the next man
                    offsets: nameTagOffsets(tag.topPct * pxPerPctY, people[i].top).filter(
                      (move) => move === 0 || inView(tag.topPct * pxPerPctY + move),
                    ),
                    ownFace: faces[i],
                  },
                ]
              : [],
          ),
          doors,
          faces,
          bodies,
          getCharacterHeadTopOffset('M') * worldPx < SMALL_FIGURE_PX,
        );
        for (const tag of nextOverlayNpcs) {
          const move = tagMoves.get(tag.id);
          if (move === null) tag.showName = false;
          else if (move) tag.topPct = quantizeOverlayPct(tag.topPct + move / pxPerPctY);
        }
        if (!lastOverlayNpcs || !sameOverlayNpcTags(lastOverlayNpcs, nextOverlayNpcs)) {
          lastOverlayNpcs = nextOverlayNpcs;
          setOverlayNpcs(nextOverlayNpcs);
        }

        // Portal labels projected inside active camera viewport
        const nextOverlayPortals: HtmlOverlayPortalTag[] = [];
        for (const portal of world.map.portals) {
          const pWorldX = portal.centerTx * CLUBHOUSE_TILE_SIZE;
          const pWorldY = getPortalLabelWorldY(portal);
          const pProj = worldToViewportPct(pWorldX, pWorldY, vp);
          if (!pProj.visible) continue;
          nextOverlayPortals.push({
            id: portal.id,
            portal,
            leftPct: quantizeOverlayPct(pProj.leftPct),
            topPct: quantizeOverlayPct(pProj.topPct),
          });
        }
        if (
          !lastOverlayPortals ||
          !sameOverlayPortalTags(lastOverlayPortals, nextOverlayPortals)
        ) {
          lastOverlayPortals = nextOverlayPortals;
          setOverlayPortals(nextOverlayPortals);
        }

        // Nearest trigger crisp HTML tag + idle hint
        let nearTrig: HtmlOverlayTriggerTag | null = null;
        let bestTrigDist = 48;
        for (const trig of world.map.layers.triggers) {
          const ip = tileToPixelCenter(trig.interactTx, trig.interactTy);
          const d = Math.hypot(ip.x - mgr.x, ip.y - mgr.y);
          if (d < bestTrigDist) {
            bestTrigDist = d;
            const tProj = worldToViewportPct(
              trig.tx * 16 + 8,
              Math.max(8, trig.ty * 16 - 6),
              vp,
            );
            if (tProj.visible) {
              nearTrig = {
                id: trig.id,
                label: trig.label,
                leftPct: tProj.leftPct,
                topPct: tProj.topPct,
              };
            }
          }
        }
        setOverlayTrigger((prev) =>
          prev?.id === nearTrig?.id &&
          prev?.leftPct === nearTrig?.leftPct &&
          prev?.topPct === nearTrig?.topPct
            ? prev
            : nearTrig,
        );

        const near = findNearestInteractable(world, 38);
        if (!near) {
          setNearbyHint((prev) => (prev ? null : prev));
        } else {
          let label = '';
          if (near.kind === 'npc') {
            const found = activeNpcs.find((n) => n.id === near.npcId);
            label = found
              ? `${found.player.name} (${found.player.mainPositions[0] ?? found.player.position})`
              : '선수 대화';
          } else if (near.kind === 'trigger') {
            const trig = world.map.layers.triggers.find(
              (t) => t.id === near.triggerId,
            );
            label = trig ? trig.label : '시설 확인';
          }
          setNearbyHint((prev) =>
            prev && prev.interaction.kind === near.kind && prev.label === label
              ? prev
              : { interaction: near, label },
          );
        }
      }

      // Render Pixel Canvas at crisp integer viewport resolution (640x320 or 320x240)
      // the backing store holds 2 to 4 pixels per world pixel, by the size it is shown at
      const renderRes = canvasRenderResRef.current;
      const backW = vp.viewW * renderRes;
      const backH = vp.viewH * renderRes;
      if (canvas.width !== backW) canvas.width = backW;
      if (canvas.height !== backH) canvas.height = backH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }
      ctx.setTransform(renderRes, 0, 0, renderRes, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, vp.viewW, vp.viewH);
      ctx.save();
      ctx.translate(-vp.camX, -vp.camY);

      const cc = clubColorsRef.current;
      const isNight = world.timeOfDay === 'night';
      const propOpts = {
        clubPrimary: cc.primary,
        clubSecondary: cc.secondary,
        trophyCount: trophyCountRef.current,
        cabinetTheme: cabinetThemeRef.current,
        formationMagnetCoords: magnetCoordsRef.current,
        isNight,
        timeSec: world.timeSec,
      };

      // LAYER 1: Ground Tiles (culled to visible viewport bounds)
      const { ground, props, overhead } = world.map.layers;
      const minTx = Math.max(0, Math.floor(vp.camX / CLUBHOUSE_TILE_SIZE));
      const maxTx = Math.min(
        world.map.width - 1,
        Math.ceil((vp.camX + vp.viewW) / CLUBHOUSE_TILE_SIZE),
      );
      const minTy = Math.max(0, Math.floor(vp.camY / CLUBHOUSE_TILE_SIZE));
      const maxTy = Math.min(
        world.map.height - 1,
        Math.ceil((vp.camY + vp.viewH) / CLUBHOUSE_TILE_SIZE),
      );
      for (let ty = minTy; ty <= maxTy; ty += 1) {
        const row = ground[ty];
        for (let tx = minTx; tx <= maxTx; tx += 1) {
          atlas.drawGroundTile(
            ctx,
            row[tx],
            tx * CLUBHOUSE_TILE_SIZE,
            ty * CLUBHOUSE_TILE_SIZE,
            tx,
            ty,
            cc.primary,
            cc.secondary,
          );
        }
      }

      // Seamless executive woven carpet in Indoor Office (ZERO grid tile squares!)
      if (world.map.carpetRect) {
        drawSeamlessExecutiveCarpet(
          ctx,
          world.map.carpetRect,
          cc.primary,
          cc.secondary,
        );
      }

      // Seamless club-crest locker carpet in Indoor Locker Wing
      if (world.activeScene === 'indoor') {
        drawSeamlessLockerClubRug(
          ctx,
          { minTx: 22, maxTx: 30, minTy: 10, maxTy: 12 },
          cc.primary,
          cc.secondary,
        );
      }

      // Clean pixel center circle on Outdoor 1st-team pitch
      if (world.activeScene === 'outdoor') {
        drawOutdoorPitchMarkings(ctx, 10 * 16 + 8, 11 * 16 + 8, 24);
      }

      // v12.40: 2x contact AO / wall lips, diagonal window light pools and desk-lamp glow
      drawClubhouseContactShading(ctx, ground, props, minTx, maxTx, minTy, maxTy);
      if (world.activeScene === 'indoor') {
        drawClubhouseWindowLight(ctx, ground, minTx, maxTx, isNight);
        drawClubhouseLampGlows(ctx, props, isNight);
      }

      // Soft pulsing floor highlight on exit portals
      const portalPulse = 0.22 + (Math.sin(world.timeSec * 4.5) * 0.5 + 0.5) * 0.25;
      ctx.fillStyle = `rgba(52, 211, 153, ${portalPulse.toFixed(2)})`;
      for (const p of world.map.portals) {
        ctx.fillRect(
          p.minTx * 16,
          p.minTy * 16,
          (p.maxTx - p.minTx + 1) * 16,
          (p.maxTy - p.minTy + 1) * 16,
        );
      }

      // A* path breadcrumbs & destination target ring
      if (world.manager.path.length > world.manager.pathIndex) {
        ctx.fillStyle = 'rgba(52, 211, 153, 0.5)';
        for (
          let i = world.manager.pathIndex;
          i < world.manager.path.length;
          i += 1
        ) {
          const pt = world.manager.path[i];
          ctx.fillRect(pt.tx * 16 + 7, pt.ty * 16 + 7, 2, 2);
        }
      }
      if (world.manager.targetRingTile && world.manager.targetRingTimer > 0) {
        const rt = world.manager.targetRingTile;
        const pulse = Math.sin(world.timeSec * 10) * 0.5 + 0.5;
        ctx.save();
        ctx.strokeStyle = `rgba(52, 211, 153, ${(0.45 + pulse * 0.45).toFixed(2)})`;
        ctx.lineWidth = 1;
        const inset = Math.round(2 + (1 - pulse) * 2);
        ctx.strokeRect(
          rt.tx * 16 + inset + 0.5,
          rt.ty * 16 + inset + 0.5,
          16 - inset * 2 - 1,
          16 - inset * 2 - 1,
        );
        ctx.restore();
      }

      // LAYER 2: Y-Sorted Props + 28x34 Chibi Manager + 28x34 Chibi Player NPCs + Balls
      ensureManagerSheets();
      type Drawable = { footY: number; draw: () => void };
      const drawables: Drawable[] = [];

      for (const prop of props) {
        drawables.push({
          footY: prop.footY,
          draw: () => {
            atlas.drawProp(
              ctx,
              prop,
              prop.tx * CLUBHOUSE_TILE_SIZE,
              prop.ty * CLUBHOUSE_TILE_SIZE,
              propOpts,
            );
          },
        });
      }

      const mgr = world.manager;
      const activeMgrSheet = mgr.isOutdoorOutfit
        ? managerSheetsRef.current.outdoor
        : managerSheetsRef.current.indoor;
      drawables.push({
        footY: mgr.y,
        draw: () => {
          if (!activeMgrSheet) return;
          const frameIdx = mgr.isMoving ? Math.floor(mgr.animPhase) % 4 : 0;
          const idleBob =
            !mgr.isMoving && Math.sin(world.timeSec * 3.1) > 0.65 ? -1 : 0;
          drawCharacterSpriteFrame(
            ctx,
            activeMgrSheet,
            mgr.dir,
            frameIdx,
            mgr.x,
            mgr.y + idleBob,
            undefined,
            renderRes,
          );
          // Crisp emerald diamond cursor above manager crown
          const iy = Math.round(
            mgr.y - MANAGER_HEAD_TOP_OFFSET - 3 + idleBob,
          );
          ctx.fillStyle = '#052e16';
          ctx.fillRect(Math.round(mgr.x - 3), iy - 1, 7, 3);
          ctx.fillStyle = '#34d399';
          ctx.fillRect(Math.round(mgr.x - 2), iy, 5, 1);
          ctx.fillRect(Math.round(mgr.x - 1), iy + 1, 3, 1);
          ctx.fillRect(Math.round(mgr.x), iy + 2, 1, 1);
        },
      });

      for (const npc of world.npcs) {
        if (npc.sceneId !== world.activeScene) continue;
        const entry = getNpcSpriteEntry(npc);
        drawables.push({
          footY: npc.y,
          draw: () => {
            if (npc.routine === 'medical_rest') {
              drawRestingInjuredNpc(
                ctx,
                entry.appearance,
                npc.x - 15,
                npc.y - 14,
                world.timeSec,
              );
              return;
            }
            if (!entry.sheet) return;
            const isWalking =
              npc.routine === 'locker_wander' ||
              npc.routine === 'pitch_dribble' ||
              (npc.routine === 'academy_drill' && !npc.partnerNpcId);
            const movingNow =
              isWalking &&
              Math.hypot(npc.targetX - npc.x, npc.targetY - npc.y) > 2.4;
            const frameIdx = movingNow
              ? Math.floor(npc.animPhase) % 4
              : npc.routine === 'pitch_pass' || npc.routine === 'academy_drill'
                ? Math.floor(npc.animPhase) % 2 === 0
                  ? 0
                  : 1
                : 0;
            drawCharacterSpriteFrame(
              ctx,
              entry.sheet,
              npc.dir,
              frameIdx,
              npc.x,
              npc.y,
              undefined,
              renderRes,
            );
          },
        });
      }

      for (const ball of world.balls) {
        if (ball.sceneId !== world.activeScene) continue;
        drawables.push({
          footY: ball.y + 1,
          draw: () => drawPixelFootball(ctx, ball.x, ball.y, ball.z),
        });
      }

      drawables.sort((a, b) => a.footY - b.footY);
      for (const item of drawables) {
        item.draw();
      }

      // LAYER 3: Overhead layer (door arches, tree canopies, floodlight heads)
      for (const ov of overhead) {
        atlas.drawOverhead(
          ctx,
          ov,
          ov.tx * CLUBHOUSE_TILE_SIZE,
          ov.ty * CLUBHOUSE_TILE_SIZE,
          propOpts,
        );
      }

      // LAYER 4: Atmosphere Lighting & Weather
      if (isNight) {
        if (world.activeScene === 'outdoor') {
          ctx.fillStyle = 'rgba(7, 15, 34, 0.34)';
          ctx.fillRect(0, 0, CAMPUS_LOGICAL_WIDTH, CAMPUS_LOGICAL_HEIGHT);
          for (const bx of [24, 328, 614]) {
            const grad = ctx.createRadialGradient(bx, 90, 8, bx, 170, 145);
            grad.addColorStop(0, 'rgba(254, 240, 138, 0.22)');
            grad.addColorStop(0.55, 'rgba(186, 230, 253, 0.08)');
            grad.addColorStop(1, 'rgba(186, 230, 253, 0)');
            ctx.fillStyle = grad;
            ctx.fillRect(Math.max(0, bx - 145), 48, 290, 272);
          }
        } else {
          // Warm evening indoor ambience
          ctx.fillStyle = 'rgba(12, 18, 36, 0.14)';
          ctx.fillRect(0, 0, CAMPUS_LOGICAL_WIDTH, CAMPUS_LOGICAL_HEIGHT);
        }
      } else if (world.activeScene === 'outdoor') {
        drawOutdoorDaylightGrade(ctx, CAMPUS_LOGICAL_WIDTH, CAMPUS_LOGICAL_HEIGHT, false);
      }

      // Outdoor-only crisp rain particles
      if (world.weather === 'rain' && world.activeScene === 'outdoor') {
        ctx.fillStyle = 'rgba(186, 230, 253, 0.45)';
        for (const drop of rainRef.current) {
          drop.y += drop.speed * dt;
          drop.x -= drop.speed * 0.22 * dt;
          if (drop.y >= CAMPUS_LOGICAL_HEIGHT - 4) {
            drop.y = 64 + (drop.y % 16);
          }
          if (drop.x < 0) drop.x += CAMPUS_LOGICAL_WIDTH;
          ctx.fillRect(Math.round(drop.x), Math.round(drop.y), 1, drop.len);
        }
      }

      // Floating pixel hearts
      for (const fx of world.floatingFx) {
        if (fx.sceneId !== world.activeScene) continue;
        if (fx.kind === 'heart') {
          drawPixelHeartFx(ctx, fx.x, fx.y, fx.life / fx.maxLife);
        }
      }

      ctx.restore();
      if (parkAfterFrame) {
        running = false;
        return;
      }
      rafId = window.requestAnimationFrame(renderFrame);
    };

    const kickLoop = () => {
      if (disposed || running) return;
      running = true;
      lastTs = performance.now();
      rafId = window.requestAnimationFrame(renderFrame);
    };
    kickLoopRef.current = kickLoop;

    running = true;
    rafId = window.requestAnimationFrame(renderFrame);
    return () => {
      disposed = true;
      if (kickLoopRef.current === kickLoop) kickLoopRef.current = null;
      window.cancelAnimationFrame(rafId);
    };
  }, [state, openInteraction, triggerPortal]);

  const getWorldCoordsFromPointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return screenToWorld(clientX, clientY, rect, viewportRef.current);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (transitioningRef.current || activeModal) return;
    const pt = getWorldCoordsFromPointer(e.clientX, e.clientY);
    const world = worldRef.current;
    if (!pt || !world) return;
    const res = commandManagerMoveToPixel(world, pt.x, pt.y);
    if (res.instantInteraction) {
      openInteraction(res.instantInteraction);
    } else if (res.startedPath) {
      clubhouseSfx.playStep(world.manager.isOutdoorOutfit ? 'grass' : 'indoor');
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    hoverWorldRef.current = getWorldCoordsFromPointer(e.clientX, e.clientY);
  };

  const handleCanvasMouseLeave = () => {
    hoverWorldRef.current = null;
  };

  // Resolve active modal NPC or Trigger
  const activeNpc: ClubhouseNpcEntity | null = useMemo(() => {
    if (!activeModal || activeModal.kind !== 'npc') return null;
    return syncedNpcs.find((n) => n.id === activeModal.npcId) ?? null;
  }, [activeModal, syncedNpcs]);

  const activeNpcAppearance = useMemo(() => {
    if (!activeNpc) return null;
    return resolvePlayerNpcAppearance({
      player: activeNpc.player,
      clubPrimary: state.userClub.primaryColor,
      clubSecondary: state.userClub.secondaryColor,
      roleTag: activeNpc.roleTag,
      isAcademyYouth: activeNpc.isAcademyYouth,
    });
  }, [activeNpc, state.userClub.primaryColor, state.userClub.secondaryColor]);

  const activeTrigger: ClubhouseTrigger | null = useMemo(() => {
    if (!activeModal || activeModal.kind !== 'trigger') return null;
    const allTriggers = [
      ...sceneBundle.indoor.layers.triggers,
      ...sceneBundle.outdoor.layers.triggers,
    ];
    return allTriggers.find((t) => t.id === activeModal.triggerId) ?? null;
  }, [activeModal, sceneBundle]);

  const handleEncourageActiveNpc = () => {
    if (!activeNpc || !encourageAvailable || activeModal?.kind !== 'npc') return;
    encourageClubhousePlayer(activeNpc.player.id);
    if (worldRef.current) {
      spawnEncouragementHearts(worldRef.current, activeNpc.id);
      // v12.76: hearts keep the parked loop running until they fade out
      kickLoopRef.current?.();
    }
    clubhouseSfx.playEncourageFanfare();
    setActiveModal({
      ...activeModal,
      justEncouraged: true,
      rewardText: activeNpc.dialogue.rewardPreview,
    });
  };

  const handleSelectDialogueChoice = (choiceId: string) => {
    if (activeModal?.kind !== 'npc') return;
    clubhouseSfx.playInteract();
    setActiveModal({
      ...activeModal,
      selectedChoiceId: choiceId,
      justEncouraged: false,
    });
  };

  const zoneLabelMap: Record<ClubhouseZoneId, string> = {
    office: '감독실 · 전술실',
    locker: '라커룸 · 재활실',
    pitch: '야외 훈련장',
    academy: '유스 아카데미 구장',
  };

  const injuredNpcs = useMemo(
    () => syncedNpcs.filter((n) => n.isInjured),
    [syncedNpcs],
  );
  const focusedNpcs = useMemo(
    () => syncedNpcs.filter((n) => n.isFocused || Boolean(n.assignedRoleId)),
    [syncedNpcs],
  );
  const academyProspects = useMemo(
    () => season?.academyYouth ?? [],
    [season?.academyYouth],
  );
  const userRank = season ? getUserRank(season.standings, USER_CLUB_ID) : 1;
  const userStandingRow = season?.standings.find(
    (r) => r.teamId === USER_CLUB_ID,
  );
  const startersById = useMemo(() => {
    const map = new Map<string, (typeof state.starters)[number]>();
    for (const p of [...state.starters, ...state.bench]) {
      if (p) map.set(p.id, p);
    }
    return map;
  }, [state.starters, state.bench]);

  const setDpad = (x: number, y: number) => {
    dpadRef.current = { x, y };
  };

  return (
    <div className="space-y-2">
      {/* Compact Single-Screen Top Campus HUD Bar */}
      <div className="rounded-lg border border-line bg-panel px-2 py-1.5 sm:px-3 sm:py-2 flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 min-w-0">
            {/* on a phone the zone bar below already says where he is */}
            <span className="max-sm:hidden inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/12 px-1.5 sm:px-2 py-0.5 text-[10.5px] sm:text-[11px] font-extrabold text-emerald-200 whitespace-nowrap">
              <Compass className="h-3 w-3 shrink-0 text-emerald-300" />
              <span className="hidden sm:inline">
                {activeScene === 'indoor' ? '본관 실내' : '야외 캠퍼스'} ·{' '}
              </span>
              {zoneLabelMap[currentZone]}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                atmosphere.weather === 'rain' || atmosphere.timeOfDay === 'night'
                  ? 'border-sky-400/35 bg-sky-500/12 text-sky-200'
                  : 'border-amber-400/30 bg-amber-500/10 text-amber-200'
              }`}
            >
              {atmosphere.weather === 'rain' ? (
                <>
                  <CloudRain className="h-3 w-3 shrink-0" />
                  비
                </>
              ) : atmosphere.timeOfDay === 'night' ? (
                <>
                  <Moon className="h-3 w-3 shrink-0" />
                  밤
                </>
              ) : (
                <>
                  <Sun className="h-3 w-3 shrink-0" />
                  낮
                </>
              )}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums whitespace-nowrap ${
                encourageAvailable
                  ? 'border-rose-400/40 bg-rose-500/12 text-rose-200'
                  : 'border-line bg-canvas text-slate-400'
              }`}
            >
              <Heart
                className={`h-3 w-3 shrink-0 ${
                  encourageAvailable
                    ? 'text-rose-400 fill-rose-400'
                    : 'text-slate-500'
                }`}
              />
              {encourageAvailable ? '격려 가능' : '격려 완료'}
            </span>
          </div>

          {/* Camera Zoom Toggle + D-pad + Mute */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              id="clubhouse-camera-toggle-btn"
              onClick={() =>
                setCameraMode((prev) =>
                  prev === 'follow_zoom' ? 'full_map' : 'follow_zoom',
                )
              }
              title={
                cameraMode === 'follow_zoom'
                  ? '지도 전체 보기'
                  : '감독을 따라가며 보기'
              }
              className={`inline-flex h-7 pointer-coarse:h-9 items-center gap-1 rounded border px-2 text-[10.5px] font-extrabold transition-colors cursor-pointer touch-manipulation whitespace-nowrap ${
                cameraMode === 'follow_zoom'
                  ? 'border-sky-400/65 bg-sky-500/16 text-sky-100'
                  : 'border-line bg-canvas text-slate-200 hover:border-line-strong hover:text-white'
              }`}
            >
              {cameraMode === 'follow_zoom' ? '전체 보기' : '가까이 보기'}
            </button>
            <button
              type="button"
              onClick={() => setShowDpad((v) => !v)}
              title="방향 패드 켜기·끄기"
              aria-label="방향 패드 켜기·끄기"
              className={`inline-flex h-7 pointer-coarse:h-9 pointer-coarse:w-9 items-center justify-center gap-1 rounded border px-1.5 text-[10.5px] font-bold transition-colors cursor-pointer touch-manipulation whitespace-nowrap ${
                showDpad
                  ? 'border-emerald-400/60 bg-emerald-500/18 text-emerald-100'
                  : 'border-line bg-canvas text-slate-300 hover:text-white'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5 shrink-0" />
            </button>
            <button
              type="button"
              onClick={handleToggleMute}
              title={sfxMuted ? '효과음 켜기' : '효과음 끄기'}
              aria-label={sfxMuted ? '효과음 켜기' : '효과음 끄기'}
              className="inline-flex h-7 w-7 pointer-coarse:h-9 pointer-coarse:w-9 items-center justify-center rounded border border-line bg-canvas text-slate-300 hover:text-white transition-colors cursor-pointer touch-manipulation"
            >
              {sfxMuted ? (
                <VolumeX className="h-3.5 w-3.5 text-slate-500" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
              )}
            </button>
          </div>
        </div>

        {/* 4-Zone Instant Warp Bar (Compact 4-col on Mobile, Inline on Desktop) */}
        <div className="grid grid-cols-4 sm:flex sm:flex-wrap items-center gap-1">
          {ZONE_WARP_BUTTONS.map((btn) => {
            const active = currentZone === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => handleWarpZone(btn.id)}
                className={`inline-flex h-7 pointer-coarse:h-9 items-center justify-center rounded border px-1 sm:px-2.5 text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer touch-manipulation whitespace-nowrap min-w-0 truncate ${
                  active
                    ? 'border-emerald-400/70 bg-emerald-500/18 text-emerald-100'
                    : 'border-line bg-canvas text-slate-300 hover:border-line-strong hover:text-white'
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Full-Bleed Mobile 4:3 / Desktop 15:8 Follow-Zoom · 2:1 Full-Map Campus Frame */}
      <div className="relative -mx-2.5 sm:mx-0 w-auto sm:w-full rounded-none sm:rounded-lg border-y sm:border border-line-strong bg-[#070c14] overflow-hidden">
        <div
          className={
            cameraMode === 'follow_zoom'
              ? followView.isDesktop
                ? 'relative mx-auto w-full'
                : 'relative mx-auto w-full min-h-[270px]'
              : 'relative mx-auto w-full'
          }
          style={
            cameraMode === 'follow_zoom'
              ? {
                  aspectRatio: `${followView.viewW} / ${followView.viewH}`,
                  maxHeight: 'calc(100dvh - 215px)',
                  maxWidth: `calc((100dvh - 215px) * ${followView.viewW} / ${followView.viewH})`,
                }
              : {
                  aspectRatio: '2 / 1',
                  maxHeight: 'calc(100dvh - 235px)',
                  maxWidth: 'calc((100dvh - 235px) * 2)',
                }
          }
        >
          <canvas
            ref={canvasRef}
            width={canvasW * canvasRender.res}
            height={canvasH * canvasRender.res}
            onClick={handleCanvasClick}
            onMouseMove={handleCanvasMouseMove}
            onMouseLeave={handleCanvasMouseLeave}
            className="block h-full w-full cursor-pointer select-none touch-manipulation"
            style={{ imageRendering: canvasRender.smooth ? 'auto' : 'pixelated' }}
          />

          {/* Razor-Sharp Native-DPI HTML Overlay Layer (ZERO blurred Korean canvas text!) */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {/* Room Transition Portal Signs (Viewport-Projected) */}
            {overlayPortals.map(({ id, portal, leftPct, topPct }) => (
              <button
                key={id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerPortal(portal);
                }}
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                }}
                className="hit-40 pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded border border-emerald-400/65 bg-[#09121e]/92 px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-[11px] font-extrabold text-emerald-200 hover:bg-emerald-500/25 transition-colors cursor-pointer whitespace-nowrap"
              >
                <DoorOpen className="h-2.5 w-2.5 sm:h-3 sm:w-3 shrink-0 text-emerald-300" />
                <span>
                  {portal.arrow === 'down' ? '▼ ' : '▲ '}
                  {portal.label}
                </span>
              </button>
            ))}

            {/* Crisp NPC Status Icons & Native-DPI Korean Nameplates */}
            {overlayNpcs.map((tag) => (
              <div key={tag.id}>
                {tag.badge && (
                  <div
                    style={{
                      left: `${tag.leftPct}%`,
                      top: `${tag.badgeTopPct}%`,
                    }}
                    className={`absolute -translate-x-1/2 -translate-y-full px-1 py-px rounded text-[11px] font-black leading-none ${
                      tag.badge === 'talk'
                        ? 'border border-amber-300/80 bg-amber-400 text-slate-950'
                        : tag.badge === 'focus'
                          ? 'border border-violet-300/80 bg-violet-950/95 text-cyan-200'
                          : tag.badge === 'injured'
                            ? 'border border-rose-400/80 bg-rose-950/95 text-rose-200'
                            : 'border border-amber-400/80 bg-amber-950/95 text-amber-200'
                    }`}
                  >
                    {tag.badge === 'talk'
                      ? '!'
                      : tag.badge === 'focus'
                        ? '⚡'
                        : tag.badge === 'injured'
                          ? '+'
                          : '★'}
                  </div>
                )}

                {tag.showName && (
                  <div
                    style={{
                      left: `${tag.leftPct}%`,
                      top: `${tag.topPct}%`,
                      borderLeftColor: tag.accentHex,
                    }}
                    className="absolute -translate-x-1/2 rounded border border-slate-400/30 border-l-2 bg-canvas/92 px-1.5 py-0.5 text-[11px] font-bold leading-none text-slate-100 whitespace-nowrap"
                  >
                    <span className="mr-1 text-slate-400">
                      {tag.pos}
                    </span>
                    <span>{tag.name}</span>
                  </div>
                )}
              </div>
            ))}

            {/* Crisp Nearby Facility Prompt */}
            {overlayTrigger && !activeModal && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openInteraction({
                    kind: 'trigger',
                    triggerId: overlayTrigger.id,
                  });
                }}
                style={{
                  left: `${overlayTrigger.leftPct}%`,
                  top: `${overlayTrigger.topPct}%`,
                }}
                className="hit-40 pointer-events-auto absolute -translate-x-1/2 -translate-y-full inline-flex items-center gap-1 rounded border border-emerald-400/80 bg-[#071520]/95 px-2 py-0.5 text-[10px] sm:text-[11px] font-extrabold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer whitespace-nowrap"
              >
                <span className="rounded bg-emerald-400 px-1 text-[10px] font-black text-slate-950 pointer-coarse:hidden">
                  E
                </span>
                <span>{overlayTrigger.label}</span>
              </button>
            )}
          </div>

          {/* Smooth Classic RPG Room Transition Black Fade */}
          <div
            className="pointer-events-none absolute inset-0 bg-[#050810] transition-opacity duration-150 motion-reduce:transition-none"
            style={{ opacity: fadeOpacity }}
          />

          {/* Compact Corner Hint (Desktop) */}
          <div className="pointer-events-none hidden sm:pointer-fine:flex items-center gap-1.5 absolute bottom-1.5 right-2 rounded border border-line bg-canvas/85 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
            <span>누르거나 WASD로 이동</span>
            <span className="text-slate-500">|</span>
            <span>E 확인</span>
          </div>
        </div>
      </div>

      {/* Optional Ergonomic Mobile One-Handed D-Pad */}
      {showDpad && (
        <div className="rounded-lg border border-line bg-panel px-3 py-2 flex items-center justify-between gap-3">
          <div className="grid grid-cols-3 gap-1.5 w-[144px] shrink-0 touch-none select-none">
            <div />
            <button
              type="button"
              onPointerDown={() => setDpad(0, -1)}
              onPointerUp={() => setDpad(0, 0)}
              onPointerLeave={() => setDpad(0, 0)}
              onPointerCancel={() => setDpad(0, 0)}
              aria-label="위로 이동"
              className="flex h-11 w-11 items-center justify-center rounded-md border border-line-strong bg-raised text-slate-100 active:bg-emerald-500/25 touch-none select-none"
            >
              <ArrowUp className="h-5 w-5" />
            </button>
            <div />
            <button
              type="button"
              onPointerDown={() => setDpad(-1, 0)}
              onPointerUp={() => setDpad(0, 0)}
              onPointerLeave={() => setDpad(0, 0)}
              onPointerCancel={() => setDpad(0, 0)}
              aria-label="왼쪽 이동"
              className="flex h-11 w-11 items-center justify-center rounded-md border border-line-strong bg-raised text-slate-100 active:bg-emerald-500/25 touch-none select-none"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onPointerDown={() => setDpad(0, 1)}
              onPointerUp={() => setDpad(0, 0)}
              onPointerLeave={() => setDpad(0, 0)}
              onPointerCancel={() => setDpad(0, 0)}
              aria-label="아래로 이동"
              className="flex h-11 w-11 items-center justify-center rounded-md border border-line-strong bg-raised text-slate-100 active:bg-emerald-500/25 touch-none select-none"
            >
              <ArrowDown className="h-5 w-5" />
            </button>
            <button
              type="button"
              onPointerDown={() => setDpad(1, 0)}
              onPointerUp={() => setDpad(0, 0)}
              onPointerLeave={() => setDpad(0, 0)}
              onPointerCancel={() => setDpad(0, 0)}
              aria-label="오른쪽 이동"
              className="flex h-11 w-11 items-center justify-center rounded-md border border-line-strong bg-raised text-slate-100 active:bg-emerald-500/25 touch-none select-none"
            >
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>
          <div className="flex flex-col items-end gap-1.5 min-w-0">
            <span className="text-[11px] text-slate-400 break-keep max-w-full">
              {nearbyHint ? nearbyHint.label : '바닥이나 문을 누르면 이동합니다'}
            </span>
            <button
              type="button"
              disabled={!nearbyHint}
              onClick={handleTriggerNearest}
              className="btn-primary h-10 px-4 text-xs font-extrabold whitespace-nowrap"
            >
              확인 / 대화
            </button>
          </div>
        </div>
      )}

      {/* Slim Single-Line Footer Bar (Proximity Action + Wing Toggle) */}
      <div className="rounded-lg border border-line bg-panel px-2.5 py-1.5 sm:px-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {nearbyHint ? (
            <button
              type="button"
              onClick={handleTriggerNearest}
              className="hit-40 inline-flex items-center gap-1 rounded border border-emerald-400/50 bg-emerald-500/14 px-2 py-0.5 text-[11px] sm:text-xs font-extrabold text-emerald-100 hover:bg-emerald-500/24 cursor-pointer touch-manipulation whitespace-nowrap"
            >
              <span>
                {nearbyHint.label}
              </span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" />
            </button>
          ) : (
            <span className="text-[11px] text-slate-400 break-keep">
              선수나 시설을 눌러 보세요 · 문을 누르면 실내와 야외를 오갑니다
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => handleWarpZone(CLUBHOUSE_ZONE_DOORS[currentZone].to)}
          className="btn-ghost h-7 pointer-coarse:h-9 px-2.5 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap"
        >
          <DoorOpen className="h-3.5 w-3.5 text-emerald-300" />
          {CLUBHOUSE_ZONE_DOORS[currentZone].label}
        </button>
      </div>

      {/* =====================================================================
          CENTERED IN-CLUBHOUSE RPG POPUP MODAL (NEVER SCROLLS OFF-SCREEN!)
         ===================================================================== */}
      {activeModal && (
        <div
          className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
          onClick={() => setActiveModal(null)}
        >
          <ModalBodyLock active />
          <div
            className="modal-panel w-full max-w-lg max-h-[84dvh] flex flex-col overflow-hidden"
            style={{ wordBreak: 'keep-all' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* NPC RPG INTERACTIVE DIALOGUE POPUP */}
            {activeModal.kind === 'npc' && activeNpc && activeNpcAppearance && (() => {
              const { script, selectedChoiceId } = activeModal;
              const selectedChoice =
                script.choices.find((c) => c.id === selectedChoiceId) ?? null;
              const attrs = getPlayerAttributes(activeNpc.player);
              const stat = season?.allPlayerStats?.[activeNpc.player.id];

              return (
                <>
                  <div className="modal-header">
                    <div className="flex items-center gap-2 min-w-0">
                      <CountryFlagSvg
                        code={activeNpc.player.nationalityCode}
                        nationality={activeNpc.player.nationality}
                        size="sm"
                      />
                      <span className="modal-title min-w-0">
                        {activeNpc.player.name}
                      </span>
                      <span className="rounded border border-line-strong bg-raised px-1.5 py-px font-display text-[10.5px] font-extrabold text-slate-200 whitespace-nowrap">
                        {activeNpc.player.mainPositions[0] ??
                          activeNpc.player.position}{' '}
                        · OVR {activeNpc.player.ovr}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      aria-label="닫기"
                      className="modal-close"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
                    <div className="flex items-start gap-3.5">
                      <NpcChibiPortrait appearance={activeNpcAppearance} />
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded border border-sky-400/35 bg-sky-500/12 px-2 py-0.5 text-[10.5px] font-bold text-sky-200">
                            {script.topicTag}
                          </span>
                          {!activeNpc.isAcademyYouth && (
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10.5px] font-bold ${
                                getMoraleTier(activeNpc.morale) === 'ecstatic' ||
                                getMoraleTier(activeNpc.morale) === 'high'
                                  ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-200'
                                  : getMoraleTier(activeNpc.morale) === 'low' ||
                                      getMoraleTier(activeNpc.morale) === 'frozen'
                                    ? 'border-rose-500/40 bg-rose-500/12 text-rose-200'
                                    : 'border-line bg-canvas text-slate-300'
                              }`}
                            >
                              사기 {getMoraleLabel(activeNpc.morale)}
                            </span>
                          )}
                          {activeNpc.assignedRoleLabel && (
                            <span className="rounded border border-amber-400/35 bg-amber-500/12 px-1.5 py-0.5 text-[10.5px] font-bold text-amber-200">
                              역할: {activeNpc.assignedRoleLabel}
                            </span>
                          )}
                        </div>

                        <div className="rounded-md border border-line bg-canvas p-3 space-y-1.5 text-xs sm:text-[13px] leading-relaxed text-slate-100">
                          {activeModal.justEncouraged ? (
                            <>
                              <p className="font-semibold text-emerald-200">
                                “{activeNpc.dialogue.encouragedReply}”
                              </p>
                              <p className="text-[11px] font-bold text-rose-300">
                                격려했습니다 ·{' '}
                                {activeModal.rewardText ??
                                  activeNpc.dialogue.rewardPreview}
                              </p>
                            </>
                          ) : (
                            script.openingLines.map((line, i) => (
                              <p key={i}>“{line}”</p>
                            ))
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Interactive Manager Reply Choices & Branching Player Reaction */}
                    {!activeModal.justEncouraged && !selectedChoice && script.choices.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold text-emerald-300">
                          <span className="inline-flex items-center gap-1.5">
                            <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>뭐라고 답할까요?</span>
                          </span>
                          <span className="hidden sm:inline font-mono text-[10px] font-semibold text-slate-400">
                            W/S · ↑↓ 이동 · Space 확인
                          </span>
                        </div>
                        <div className="flex flex-col gap-1.5">
                          {script.choices.map((choice, idx) => {
                            const isFocused = idx === activeModal.focusedChoiceIndex;
                            return (
                              <button
                                key={choice.id}
                                type="button"
                                onMouseEnter={() =>
                                  setActiveModal((prev) =>
                                    prev && prev.kind === 'npc'
                                      ? { ...prev, focusedChoiceIndex: idx }
                                      : prev,
                                  )
                                }
                                data-sfx="none"
                                onClick={() => handleSelectDialogueChoice(choice.id)}
                                className={`w-full text-left rounded-md border px-3 py-2 transition-colors cursor-pointer touch-manipulation flex items-start gap-2 ${
                                  isFocused
                                    ? 'border-emerald-400/85 bg-emerald-500/16'
                                    : 'border-line-strong bg-raised/70 hover:border-emerald-400/60 hover:bg-emerald-500/10'
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  className={`shrink-0 mt-0.5 w-3 text-[11px] font-black leading-none ${
                                    isFocused ? 'text-emerald-300' : 'text-transparent'
                                  }`}
                                >
                                  ▶
                                </span>
                                <span className="shrink-0 mt-0.5 text-[10.5px] font-extrabold text-emerald-300 whitespace-nowrap">
                                  {choice.toneTag}
                                </span>
                                <span
                                  className={`text-xs sm:text-[12.5px] leading-snug font-medium ${
                                    isFocused ? 'text-white' : 'text-slate-200'
                                  }`}
                                >
                                  “{choice.label}”
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {!activeModal.justEncouraged && selectedChoice && (
                      <div className="space-y-2">
                        {/* Manager's Chosen Reply */}
                        <div className="ml-6 rounded-md border border-emerald-400/40 bg-emerald-500/12 px-3 py-2 text-xs sm:text-[12.5px] leading-relaxed text-emerald-100">
                          <div className="mb-0.5 flex items-center gap-1.5 text-[10px] font-extrabold text-emerald-300">
                            <span>감독</span>
                            <span className="font-semibold text-emerald-300/80">
                              {selectedChoice.toneTag}
                            </span>
                          </div>
                          <p>“{selectedChoice.label}”</p>
                        </div>

                        {/* Player's Tailored Reaction */}
                        <div className="mr-4 rounded-md border border-sky-400/35 bg-sky-500/10 px-3 py-2.5 space-y-1 text-xs sm:text-[13px] leading-relaxed text-slate-100">
                          <div className="text-[10px] font-extrabold text-sky-300">
                            {activeNpc.player.name}의 반응
                          </div>
                          {selectedChoice.replyLines.map((line, i) => (
                            <p key={i} className="font-medium text-white">
                              “{line}”
                            </p>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Inline Expandable Profile Summary (stays right inside Clubhouse!) */}
                    {activeModal.showProfile && (
                      <div className="rounded-md border border-line bg-canvas p-3 space-y-2 text-[11.5px]">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-1.5">
                          <span className="font-bold text-slate-200">
                            {activeNpc.player.nationality} ·{' '}
                            {activeNpc.player.age
                              ? `만 ${activeNpc.player.age}세`
                              : '현역'}
                            {activeNpc.player.formerClubs?.[0]
                              ? ` · 전 구단 ${activeNpc.player.formerClubs[0]}`
                              : activeNpc.player.classicEra
                                ? ` · ${activeNpc.player.classicEra} 클래식`
                                : ''}
                          </span>
                          <span className="font-mono text-slate-400 tabular-nums">
                            공격 {activeNpc.player.att} 중원 {activeNpc.player.mid} 수비{' '}
                            {activeNpc.player.def}
                          </span>
                        </div>
                        {activeNpc.player.position === 'GK' && attrs.gk ? (
                          <div className="grid grid-cols-5 gap-1.5 text-center tabular-nums">
                            {[
                              ['다이빙', attrs.gk.div],
                              ['핸들링', attrs.gk.han],
                              ['반사', attrs.gk.ref],
                              ['킥', attrs.gk.kic],
                              ['위치', attrs.gk.pos],
                            ].map(([lbl, v]) => (
                              <div
                                key={String(lbl)}
                                className="rounded bg-panel py-1"
                              >
                                <div className="text-[10px] text-slate-400">
                                  {lbl}
                                </div>
                                <div className="font-mono font-extrabold text-white">
                                  {v}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="grid grid-cols-4 sm:grid-cols-8 gap-1 text-center tabular-nums">
                            {[
                              ['슈팅', attrs.sho],
                              ['패스', attrs.pas],
                              ['크로스', attrs.cro],
                              ['드리블', attrs.dri],
                              ['공중', attrs.aer],
                              ['수비', attrs.def],
                              ['속도', attrs.pac],
                              ['피지컬', attrs.phy],
                            ].map(([lbl, v]) => (
                              <div
                                key={String(lbl)}
                                className="rounded bg-panel py-1"
                              >
                                <div className="text-[10px] text-slate-400">
                                  {lbl}
                                </div>
                                <div className="font-mono text-[11px] font-extrabold text-white">
                                  {v}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                        {stat && stat.appearances > 0 && (
                          <div className="text-[11px] text-slate-300 tabular-nums">
                            리그 기록: {stat.appearances}경기 · {stat.goals}골{' '}
                            {stat.assists}도움 · 평균 평점{' '}
                            {(stat.ratingSum / stat.appearances).toFixed(1)}
                            {stat.momCount > 0 ? ` · MOM ${stat.momCount}` : ''}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="modal-footer flex-wrap justify-between gap-2 max-sm:grid max-sm:grid-cols-2">
                    <div className="flex flex-wrap items-center gap-1.5 max-sm:contents">
                      {!activeModal.justEncouraged && (
                        <button
                          type="button"
                          disabled={!encourageAvailable}
                          data-sfx="none"
                          onClick={handleEncourageActiveNpc}
                          className="btn-primary inline-flex min-h-9 items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold whitespace-nowrap"
                        >
                          <Heart className="h-3.5 w-3.5 shrink-0" />
                          {encourageAvailable
                            ? `격려하기 (${activeNpc.dialogue.rewardPreview})`
                            : '격려는 라운드에 한 번'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setActiveModal({
                            ...activeModal,
                            showProfile: !activeModal.showProfile,
                          })
                        }
                        className="btn-ghost inline-flex min-h-9 items-center gap-1 px-2.5 py-1 text-xs font-bold whitespace-nowrap"
                      >
                        <User className="h-3.5 w-3.5 text-emerald-300" />
                        {activeModal.showProfile ? '능력치 접기' : '능력치 보기'}
                      </button>
                      {!activeNpc.isAcademyYouth && onInspectPlayer && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveModal(null);
                            onInspectPlayer(activeNpc.player.id);
                          }}
                          className="btn-ghost min-h-9 px-2.5 py-1 text-xs font-bold whitespace-nowrap"
                        >
                          상세 정보
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className={`btn-ghost min-h-9 px-3 py-1 text-xs font-bold whitespace-nowrap ${
                        Boolean(activeModal.justEncouraged) !== (activeNpc.isAcademyYouth || !onInspectPlayer)
                          ? 'max-sm:col-span-2'
                          : ''
                      }`}
                    >
                      닫기
                      {(selectedChoice || activeModal.justEncouraged) && (
                        <span className="hidden sm:inline ml-1 font-mono text-[10px] text-slate-400">
                          (Space)
                        </span>
                      )}
                    </button>
                  </div>
                </>
              );
            })()}

            {/* IN-CLUBHOUSE RICH FACILITY POPUPS (NEVER LEAVES CLUBHOUSE UNLESS DESIRED!) */}
            {activeModal.kind === 'trigger' && activeTrigger && (
              <>
                <div className="modal-header">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="shrink-0 rounded border border-line-strong bg-canvas p-0.5">
                      <PixelManagerAvatar
                        avatar={state.manager.avatar}
                        clubPrimaryColor={state.userClub.primaryColor}
                        clubSecondaryColor={state.userClub.secondaryColor}
                        size={30}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="modal-title">
                        {activeTrigger.label}
                      </div>
                      <div className="text-[10.5px] text-slate-400 break-keep">
                        {zoneLabelMap[activeTrigger.zone]} · {activeTrigger.subtitle}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    aria-label="닫기"
                    className="modal-close"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 text-xs sm:text-[13px] text-slate-200">
                  {/* 1) TACTICAL WHITEBOARD IN-POPUP VIEW */}
                  {activeTrigger.kind === 'whiteboard' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                        <div className="rounded-md border border-line bg-canvas p-2">
                          <div className="text-[10px] text-slate-400">포메이션</div>
                          <div className="font-display text-sm font-black text-emerald-300">
                            {formatFormationShort(state.formation)}
                          </div>
                        </div>
                        <div className="rounded-md border border-line bg-canvas p-2">
                          <div className="text-[10px] text-slate-400">팀 전술</div>
                          <div className="text-sm font-extrabold text-sky-300">
                            {TACTICS[activeTactic].shortName}
                          </div>
                        </div>
                        <div className="rounded-md border border-line bg-canvas p-2">
                          <div className="text-[10px] text-slate-400">조직력</div>
                          <div className="font-display text-sm font-black text-white">
                            {chemistry.total}
                          </div>
                        </div>
                      </div>

                      <div className="rounded-md border border-line bg-canvas p-2.5 flex items-center justify-between text-xs tabular-nums">
                        <span className="text-slate-400 font-semibold">지금 전력</span>
                        <span>
                          공격 <strong className="text-white">{formatDecimal1(ratings.effectiveAtt)}</strong> 중원{' '}
                          <strong className="text-white">{formatDecimal1(ratings.effectiveMid)}</strong> 수비{' '}
                          <strong className="text-white">{formatDecimal1(ratings.effectiveDef)}</strong>
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-[11px] font-bold text-slate-400">
                          맡긴 역할 ({state.playerTactics?.individualRoles.length ?? 0}/{MAX_INDIVIDUAL_ROLES})
                        </div>
                        {(state.playerTactics?.individualRoles.length ?? 0) > 0 ? (
                          <div className="space-y-1">
                            {state.playerTactics!.individualRoles.map((r) => {
                              const p = startersById.get(r.playerId);
                              const def = PLAYER_ROLE_DEFINITIONS[r.roleId];
                              const fam =
                                season?.roleFamiliarity?.[
                                  getRoleFamiliarityKey(r.playerId, r.roleId)
                                ] ?? ROLE_FAMILIARITY_INITIAL;
                              return (
                                <div
                                  key={r.playerId}
                                  className="flex items-center justify-between rounded border border-line bg-canvas px-2.5 py-1.5 text-xs"
                                >
                                  <span className="font-bold text-white">
                                    {p?.name ?? r.playerId}{' '}
                                    <span className="text-sky-300 font-semibold">
                                      · {def.name}
                                    </span>
                                  </span>
                                  <span className="font-mono text-[11px] font-bold text-emerald-300 tabular-nums">
                                    호흡 {Math.round(fam)}%
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="rounded border border-line bg-canvas px-3 py-2 text-[11.5px] text-slate-400">
                            맡긴 역할이 없습니다. 전술 탭에서 정하세요.
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* 2) TROPHY CABINET IN-POPUP VIEW */}
                  {activeTrigger.kind === 'trophy_cabinet' && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between rounded-md border border-amber-400/30 bg-amber-500/10 px-3 py-2">
                        <span className="font-bold text-amber-200">
                          진열장 트로피
                        </span>
                        <span className="font-display text-sm font-black text-amber-300 tabular-nums">
                          {trophyCount}개
                        </span>
                      </div>
                      {trophyCount > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {liveTrophies.map((t) => (
                            <div
                              key={t.id}
                              className="flex items-center gap-2.5 rounded-md border border-line bg-canvas p-2.5"
                            >
                              <PixelTrophySvg variant={t.variant} size={32} />
                              <div className="min-w-0">
                                <div className="text-xs font-extrabold text-amber-200 break-keep">
                                  {t.title}
                                </div>
                                <div className="text-[10.5px] text-slate-400 break-keep">
                                  {t.recordSummary}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="empty-state">
                          진열장이 비어 있습니다. 첫 우승컵을 가져오세요.
                        </div>
                      )}
                      {shownRelics.length > 0 && (
                        <div className="flex items-center gap-2 rounded-md border border-line bg-canvas px-3 py-2">
                          <span className="shrink-0 text-[11px] font-bold text-slate-400">장식품</span>
                          <ul className="flex min-w-0 flex-1 items-end justify-end gap-1.5">
                            {shownRelics.map((id) => (
                              <li key={id} title={getRelicLabel(id)}>
                                <PixelRelicSvg id={id} size={24} />
                                <span className="sr-only">{getRelicLabel(id)}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 3) MANAGER DESK BRIEFING IN-POPUP VIEW */}
                  {activeTrigger.kind === 'manager_desk' && (
                    <div className="space-y-2.5">
                      <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3">
                        <div className="text-[10.5px] font-bold text-emerald-300">
                          다음 경기
                        </div>
                        <div className="mt-1 text-sm font-extrabold text-white">
                          {nextMatchSummary
                            ? `${nextMatchSummary.competitionLabel} ${nextMatchSummary.roundLabel} vs ${nextMatchSummary.opponentName} (${nextMatchSummary.isNeutral ? '중립' : nextMatchSummary.isHome ? '홈' : '원정'})`
                            : '남은 경기 없음 · 시즌 결산'}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 tabular-nums">
                        <div className="rounded-md border border-line bg-canvas p-2.5">
                          <div className="text-[10px] text-slate-400">리그 순위</div>
                          <div className="text-sm font-extrabold text-white">
                            {userRank}위 · {userStandingRow?.points ?? 0}점
                          </div>
                          <div className="text-[10.5px] text-slate-400">
                            {userStandingRow?.won ?? 0}승{' '}
                            {userStandingRow?.drawn ?? 0}무{' '}
                            {userStandingRow?.lost ?? 0}패
                          </div>
                        </div>
                        <div className="rounded-md border border-line bg-canvas p-2.5">
                          <div className="text-[10px] text-slate-400">이적 자금</div>
                          <div className="text-sm font-extrabold text-emerald-300">
                            €{season?.budgetState?.transferCashM ?? 0}M
                          </div>
                          <div className="text-[10.5px] text-slate-400">
                            부상 {injuredNpcs.length}명 · 유스 {academyProspects.length}명
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 4) MEDICAL STATION IN-POPUP VIEW */}
                  {activeTrigger.kind === 'medical_station' && (
                    <div className="space-y-2">
                      {injuredNpcs.length > 0 ? (
                        injuredNpcs.map((n) => (
                          <div
                            key={n.id}
                            className="flex items-center justify-between rounded-md border border-rose-400/35 bg-rose-500/10 px-3 py-2"
                          >
                            <div>
                              <div className="text-xs font-extrabold text-white">
                                {n.player.name}{' '}
                                <span className="text-rose-300">
                                  ({n.player.mainPositions[0] ?? n.player.position})
                                </span>
                              </div>
                              <div className="text-[11px] text-rose-200">
                                {n.injuryLabel ?? '부상 치료 중'}
                              </div>
                            </div>
                            <span className="rounded border border-rose-400/40 bg-rose-950/80 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-200 tabular-nums">
                              복귀까지 {n.injuryMatchesRemaining ?? 1}경기
                            </span>
                          </div>
                        ))
                      ) : (
                        <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-center font-bold text-emerald-200">
                          부상자 없음 · 전원 출전 가능
                        </div>
                      )}
                    </div>
                  )}

                  {/* 5) TRAINING CONES IN-POPUP VIEW (Phase 2: 20s Outdoor Mini Drills + Focus List) */}
                  {activeTrigger.kind === 'training_cones' && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold text-slate-200">
                          야외 20초 훈련
                        </span>
                        <span
                          className={`rounded border px-2 py-0.5 text-[10.5px] font-extrabold whitespace-nowrap tabular-nums ${
                            drillRewardAvailable
                              ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                              : 'border-line bg-canvas text-slate-400'
                          }`}
                        >
                          {drillRewardAvailable
                            ? '보상 받을 수 있음'
                            : `다음 보상까지 ${drillCooldownRemaining}라운드`}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            keysRef.current.clear();
                            setActiveModal(null);
                            setActiveDrill('rondo');
                          }}
                          className="group rounded-md border border-emerald-400/45 bg-canvas hover:bg-emerald-500/12 p-2.5 text-left transition-colors cursor-pointer touch-manipulation flex flex-col justify-between gap-2"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="inline-flex items-center gap-1 text-xs font-extrabold text-white whitespace-nowrap">
                                <Zap className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                                원터치 론도 패스
                              </span>
                              <span className="font-mono text-[10px] font-bold text-emerald-300 tabular-nums whitespace-nowrap">
                                최고 {normalizedClubhouse.drillBestScores.rondo}
                              </span>
                            </div>
                            <p className="text-[10.5px] leading-snug text-slate-400">
                              달려드는 수비를 따돌리고 동료에게 원터치 패스
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-300 group-hover:text-emerald-200 whitespace-nowrap">
                            바로 시작
                            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            keysRef.current.clear();
                            setActiveModal(null);
                            setActiveDrill('target');
                          }}
                          className="group rounded-md border border-amber-400/45 bg-canvas hover:bg-amber-500/12 p-2.5 text-left transition-colors cursor-pointer touch-manipulation flex flex-col justify-between gap-2"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="inline-flex items-center gap-1 text-xs font-extrabold text-white whitespace-nowrap">
                                <Target className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                                크로스 받아 마무리
                              </span>
                              <span className="font-mono text-[10px] font-bold text-amber-300 tabular-nums whitespace-nowrap">
                                최고 {normalizedClubhouse.drillBestScores.target}
                              </span>
                            </div>
                            <p className="text-[10.5px] leading-snug text-slate-400">
                              크로스를 원터치로 골문 구석 금색 표적에 꽂기
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-amber-300 group-hover:text-amber-200 whitespace-nowrap">
                            바로 시작
                            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                          </span>
                        </button>
                      </div>

                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        연습은 얼마든지 할 수 있습니다. 역할 호흡·집중 육성 보상은 B등급부터, 3라운드에 한 번입니다.
                      </p>

                      <div className="space-y-1.5">
                        <div className="text-[11px] font-bold text-slate-400">
                          집중 육성·역할을 맡은 선수 ({focusedNpcs.length}명)
                        </div>
                        {focusedNpcs.length > 0 ? (
                          <div className="space-y-1.5">
                            {focusedNpcs.map((n) => {
                              const prog = Math.min(
                                100,
                                Math.round(((n.player.roleDev?.progress ?? 0) / 4.5) * 100),
                              );
                              return (
                                <div
                                  key={n.id}
                                  className="rounded-md border border-line bg-canvas px-3 py-2 flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <div className="text-xs font-extrabold text-white break-keep">
                                      {n.player.name}{' '}
                                      <span className="text-slate-400 font-mono">
                                        OVR {n.player.ovr}
                                      </span>
                                    </div>
                                    <div className="text-[10.5px] text-sky-300">
                                      {n.isFocused ? '집중 육성' : ''}
                                      {n.isFocused && n.assignedRoleLabel ? ' · ' : ''}
                                      {n.assignedRoleLabel
                                        ? `역할: ${n.assignedRoleLabel}`
                                        : ''}
                                    </div>
                                  </div>
                                  {n.assignedRoleLabel && (
                                    <span className="font-mono text-[10.5px] font-bold text-emerald-300 tabular-nums whitespace-nowrap">
                                      성장 {prog}%
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="rounded-md border border-line bg-canvas p-3 text-xs text-slate-400">
                            아직 없습니다. 훈련장 탭에서 정하세요.
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* 6) YOUTH SCOUT DESK IN-POPUP VIEW */}
                  {activeTrigger.kind === 'scout_desk' && (
                    <div className="space-y-2">
                      {academyProspects.length > 0 ? (
                        academyProspects.map((y) => {
                          const rep = getYouthScoutReport(y);
                          const app = resolvePlayerNpcAppearance({
                            player: y,
                            clubPrimary: state.userClub.primaryColor,
                            clubSecondary: state.userClub.secondaryColor,
                            roleTag: 'academy',
                            isAcademyYouth: true,
                          });
                          return (
                            <div
                              key={y.id}
                              className="flex items-center gap-3 rounded-md border border-line bg-canvas p-2.5"
                            >
                              <NpcChibiPortrait appearance={app} size="sm" />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-xs font-extrabold text-white break-keep">
                                    {y.name}{' '}
                                    <span className="text-sky-300 font-mono">
                                      {y.mainPositions[0] ?? y.position} · OVR {y.ovr}
                                    </span>
                                  </span>
                                  <span className="text-[10.5px] font-bold text-amber-300 whitespace-nowrap">
                                    {rep.starsText}
                                  </span>
                                </div>
                                <div className="text-[10.5px] text-slate-400 break-keep">
                                  {rep.tierLabel} · {rep.comment}
                                </div>
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <div className="empty-state">
                          아카데미가 비어 있습니다. 스카우트를 보내 유망주를 찾아보세요.
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="modal-footer justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {activeTrigger.kind === 'whiteboard' && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveModal(null);
                          onOpenTacticsTab();
                        }}
                        className="btn-ghost min-h-9 px-2.5 py-1 text-xs font-bold whitespace-nowrap"
                      >
                        전술 탭으로
                      </button>
                    )}
                    {activeTrigger.kind === 'trophy_cabinet' && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveModal(null);
                          onOpenTrophyCabinet();
                        }}
                        className="btn-ghost inline-flex min-h-9 items-center gap-1 px-2.5 py-1 text-xs font-bold whitespace-nowrap"
                      >
                        <Trophy className="h-3.5 w-3.5 text-amber-300" />
                        트로피 모두 보기
                      </button>
                    )}
                    {onOpenPhone &&
                      (activeTrigger.kind === 'manager_desk' ||
                        (activeTrigger.kind === 'scout_desk' && Boolean(state.season?.clubBusiness))) && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveModal(null);
                            onOpenPhone(
                              activeTrigger.kind === 'scout_desk' ? { tab: 'desk', desk: 'youth' } : { tab: 'messages' },
                            );
                          }}
                          className="btn-ghost min-h-9 px-2.5 py-1 text-xs font-bold whitespace-nowrap"
                        >
                          {activeTrigger.kind === 'scout_desk' ? '스카우트 · 매각' : '핸드폰'}
                        </button>
                      )}
                    {activeTrigger.kind === 'manager_desk' && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveModal(null);
                          onOpenMatchTab();
                        }}
                        className="btn-ghost min-h-9 px-2.5 py-1 text-xs font-bold whitespace-nowrap"
                      >
                        경기 탭으로
                      </button>
                    )}
                    {activeTrigger.kind === 'training_cones' && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveModal(null);
                          onOpenTrainingTab();
                        }}
                        className="btn-ghost min-h-9 px-2.5 py-1 text-xs font-bold whitespace-nowrap"
                      >
                        훈련장 탭으로
                      </button>
                    )}
                    {activeTrigger.kind === 'scout_desk' && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveModal(null);
                          onOpenAcademyTab();
                        }}
                        className="btn-ghost min-h-9 px-2.5 py-1 text-xs font-bold whitespace-nowrap"
                      >
                        아카데미 탭으로
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="btn-primary min-h-9 px-4 py-1 text-xs font-extrabold whitespace-nowrap"
                  >
                    확인
                    <span className="hidden sm:inline ml-1 font-mono text-[10px] opacity-80">
                      (Space)
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {activeDrill && (
        <ClubhouseDrillModal
          drillKind={activeDrill}
          weather={atmosphere.weather}
          timeOfDay={atmosphere.timeOfDay}
          onClose={handleCloseDrill}
        />
      )}
    </div>
  );
}
