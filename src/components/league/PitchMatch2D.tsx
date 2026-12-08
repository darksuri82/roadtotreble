import { memo, useEffect, useRef, useState } from 'react';
import { getPlayerById } from '../../engine/dataLoader';
import {
  addCameraTrauma,
  computeCameraProjection,
  createPitchCameraState,
  PITCH_WORLD_H,
  PITCH_WORLD_PAD_X,
  PITCH_WORLD_PAD_Y,
  PITCH_WORLD_TURF_H,
  PITCH_WORLD_TURF_W,
  PITCH_WORLD_W,
  pitchNormToWorldNorm,
  resetPitchCamera,
  stepPitchCamera,
} from '../../engine/pitchCameraEngine';
import {
  bakePixelBallStrip,
  drawBakedPixelBall,
  drawBakedPitchSpriteFrame,
  drawPitchFootIndicator,
  PITCH_SPRITE_CELL_H,
  PITCH_SPRITE_CELL_W,
  PITCH_SPRITE_CENTER_X,
  PITCH_SPRITE_FOOT_Y,
  PitchFxPool,
  PitchSpriteSheetCache,
  resolveAgentSpriteFrame,
} from '../../engine/pitchPixelSprites';
import {
  createPitchSimState,
  FIXED_DT,
  MAX_FRAME_DELTA,
  stepPitchSim,
  syncPitchSimConfig,
  syncPitchSimTargetsOnly,
} from '../../engine/pitchSimEngine';
import type {
  PitchFinalTheme,
  PitchFxCueId,
  PitchSimLiveMetrics,
  PitchSimState,
  PitchSimTeamInput,
  PitchSpriteAction,
  SimVec2,
} from '../../engine/pitchSimTypes';
import type { ChemistryResult, FormationId, ManagerTraitId } from '../../types/game';
import type {
  AttackRouteId,
  Club,
  HighlightPatternId,
  LiveTouchlineDirectives,
  MatchEvent,
  TacticId,
} from '../../types/league';
import type { Player } from '../../types/player';
import type { PlayerRoleId, PlayerTacticsConfig } from '../../types/tactics';

export type PitchViewMode = 'wide_tv' | 'action_zoom' | 'tactical';
export const PITCH_VIEW_MODE_STORAGE_KEY = 'rtt_pitch_view_mode';

function isPixelBroadcastMode(mode: PitchViewMode): boolean {
  return mode !== 'tactical';
}

const PLAYER_SPRITE_SCALE_MULT = 1.12;
const PITCH_ROLE_MICRO_LABELS: Record<PlayerRoleId, string> = {
  regista: '레지',
  ball_winner_anchor: '볼위',
  mezzala: '메찰',
  free_roam_10: '프리',
  overlapping_wb: '오버',
  inverted_fb: '인버',
  ball_playing_cb: '빌드',
  covering_stopper: '커버',
  touchline_winger: '윙어',
  inside_forward: '인포',
  target_man: '타겟',
  line_breaker_st: '침투',
};

function loadSavedPitchViewMode(): PitchViewMode {
  if (typeof window === 'undefined') return 'wide_tv';
  try {
    const saved = window.localStorage.getItem(PITCH_VIEW_MODE_STORAGE_KEY);
    if (saved === 'tactical') return 'tactical';
    if (saved === 'action_zoom') return 'action_zoom';
    return 'wide_tv';
  } catch {
    return 'wide_tv';
  }
}

function persistPitchViewMode(mode: PitchViewMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PITCH_VIEW_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export interface DramaticHighlightPayload {
  key: string;
  event: MatchEvent;
  revealed: boolean;
}

/** Legacy compatibility constants (kept for external references) */
export const DRAMATIC_REVEAL_MS = 1150;
export const DRAMATIC_TOTAL_MS = 2050;

export interface PitchMatch2DProps {
  simSessionKey: string;
  simSeed: string;
  homeClub: Club;
  awayClub: Club;
  homeFormation: FormationId;
  awayFormation: FormationId;
  homeTactic: TacticId;
  awayTactic: TacticId;
  homeStarters: (Player | null)[];
  awayStarters: (Player | null)[];
  homeChemistry?: ChemistryResult | null;
  awayChemistry?: ChemistryResult | null;
  homeManagerTraitId?: ManagerTraitId | null;
  awayManagerTraitId?: ManagerTraitId | null;
  homeManagerOvr?: number;
  awayManagerOvr?: number;
  homeEnteredAtMinute?: Record<string, number>;
  awayEnteredAtMinute?: Record<string, number>;
  homeHalftimeAdjusted?: boolean;
  awayHalftimeAdjusted?: boolean;
  homeTacticalCounterSeverity?: number;
  awayTacticalCounterSeverity?: number;
  homeTouchlineDirectives?: LiveTouchlineDirectives;
  awayTouchlineDirectives?: LiveTouchlineDirectives;
  homePlayerTactics?: PlayerTacticsConfig | null;
  awayPlayerTactics?: PlayerTacticsConfig | null;
  homePreMatchGambit?: import('../../types/game').PreMatchGambitId | null;
  awayPreMatchGambit?: import('../../types/game').PreMatchGambitId | null;
  startMinute: number;
  endMinute: number;
  half: 1 | 2;
  phase: 'first_half' | 'halftime' | 'second_half';
  isFullTime: boolean;
  paused?: boolean;
  speed: 1 | 2 | 4;
  homePossession: number;
  homeShots?: number;
  awayShots?: number;
  homeShotsOnTarget?: number;
  awayShotsOnTarget?: number;
  homeXg?: number;
  awayXg?: number;
  initialLiveMetrics?: Partial<PitchSimLiveMetrics>;
  homeGoalsSoFar?: number;
  awayGoalsSoFar?: number;
  isBigMatch?: boolean;
  isKnockoutDecider?: boolean;
  aggHomeBeforeMatch?: number;
  aggAwayBeforeMatch?: number;
  finalTheme?: PitchFinalTheme;
  scheduledEvents: { key: string; event: MatchEvent }[];
  preHandledKeys?: string[];
  onMinuteChange?: (minute: number) => void;
  onEventReveal?: (eventKey: string) => void;
  onHighlightActiveChange?: (active: boolean, activeEventMinute?: number | null) => void;
  onLiveMetricsChange?: (metrics: PitchSimLiveMetrics) => void;
  onHalfComplete?: () => void;
}

const PATTERN_BADGE_LABELS: Record<HighlightPatternId, string> = {
  wing_cross_header: '측면 크로스 & 헤더',
  cutback_finish: '엔드라인 컷백',
  through_ball_1v1: '스루패스 침투',
  cut_inside_curler: '컷인 감아차기',
  corner_kick: '코너킥',
  direct_free_kick: '직접 프리킥',
  high_press_counter: '전방 압박 역습',
  u_buildup_switch: '반대전환 빌드업',
  rebound_finish: '세컨볼 마무리',
  penalty_kick: '페널티킥',
};

const ROUTE_BADGE_LABELS: Partial<Record<AttackRouteId, string>> = {
  solo_dribble: '원맨 드리블 돌파',
  long_range_cannon: '중거리 슈팅',
  tiki_taka_triangle: '삼자 패스 연계',
  low_block_counter: '선수비 후역습',
};

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return [148, 163, 184];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function colorDistance(hexA: string, hexB: string): number {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

function getContrastText(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '#0f172a' : '#f8fafc';
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function resolveDisplayPhaseLabel(sim: PitchSimState): {
  label: string;
  isRoleHighlight: boolean;
} {
  const isHome = sim.tacticalLabelTeamIsHome;
  const teamAgents = isHome ? sim.homeAgents : sim.awayAgents;
  const activeAgent =
    sim.ball.ownerTeamIsHome === isHome && sim.ball.ownerIdx !== null
      ? teamAgents[sim.ball.ownerIdx]
      : sim.lastPasserIsHome === isHome && sim.lastPasserIdx !== null
        ? teamAgents[sim.lastPasserIdx]
        : sim.ball.lastTouchTeamIsHome === isHome && sim.ball.lastTouchIdx !== null
          ? teamAgents[sim.ball.lastTouchIdx]
          : null;

  const dir = sim.director;
  if (dir && dir.isHomeAttack === isHome) {
    const hasRole = (role: string) =>
      teamAgents.some((a) => a.profile.assignedRole === role);
    if (
      (dir.pattern === 'wing_cross_header' || dir.pattern === 'cutback_finish') &&
      hasRole('overlapping_wb')
    ) {
      return { label: '오버래핑 크로스', isRoleHighlight: true };
    }
    if (dir.pattern === 'u_buildup_switch' && hasRole('regista')) {
      return { label: '조율사 반대전환', isRoleHighlight: true };
    }
    if (dir.pattern === 'cut_inside_curler' && hasRole('inside_forward')) {
      return { label: '인사이드 컷인', isRoleHighlight: true };
    }
    if (dir.pattern === 'through_ball_1v1' && hasRole('line_breaker_st')) {
      return { label: '배후 라인 침투', isRoleHighlight: true };
    }
  }

  const role = activeAgent?.profile.assignedRole ?? null;
  if (role === 'regista') {
    if (sim.ball.flightType === 'long_switch' || sim.tacticalLabel === '측면 전환') {
      return { label: '조율사 반대전환', isRoleHighlight: true };
    }
    if (sim.tacticalLabel === '삼자 연계' || sim.tacticalLabel === '후방 빌드업') {
      return { label: '조율사 리턴 전개', isRoleHighlight: true };
    }
  } else if (role === 'overlapping_wb') {
    if (sim.ball.flightType === 'cross' || sim.tacticalLabel === '측면 전환') {
      return { label: '오버래핑 크로스', isRoleHighlight: true };
    }
  } else if (role === 'target_man') {
    if (sim.tacticalLabel === '삼자 연계' || sim.tacticalLabel === '문전 혼전') {
      return { label: '타겟맨 연계', isRoleHighlight: true };
    }
  } else if (role === 'line_breaker_st') {
    if (sim.ball.flightType === 'through_ball' || sim.tacticalLabel === '역습 전환') {
      return { label: '배후 라인 침투', isRoleHighlight: true };
    }
  } else if (role === 'inside_forward' && sim.tacticalLabel === '하프스페이스 침투') {
    return { label: '인사이드 컷인', isRoleHighlight: true };
  } else if (role === 'mezzala' && sim.tacticalLabel === '하프스페이스 침투') {
    return { label: '메찰라 침투', isRoleHighlight: true };
  } else if (role === 'free_roam_10' && sim.tacticalLabel === '삼자 연계') {
    return { label: '프리롤 포켓 전개', isRoleHighlight: true };
  }

  return { label: sim.tacticalLabel, isRoleHighlight: false };
}

export const PitchMatch2D = memo(function PitchMatch2D({
  simSessionKey,
  simSeed,
  homeClub,
  awayClub,
  homeFormation,
  awayFormation,
  homeTactic,
  awayTactic,
  homeStarters,
  awayStarters,
  homeChemistry = null,
  awayChemistry = null,
  homeManagerTraitId = null,
  awayManagerTraitId = null,
  homeManagerOvr = 84,
  awayManagerOvr = 84,
  homeEnteredAtMinute,
  awayEnteredAtMinute,
  homeHalftimeAdjusted = false,
  awayHalftimeAdjusted = false,
  homeTacticalCounterSeverity = 0,
  awayTacticalCounterSeverity = 0,
  homeTouchlineDirectives,
  awayTouchlineDirectives,
  homePlayerTactics,
  awayPlayerTactics,
  homePreMatchGambit,
  awayPreMatchGambit,
  startMinute,
  endMinute,
  half,
  phase,
  isFullTime,
  paused = false,
  speed,
  homePossession,
  homeShots = 0,
  awayShots = 0,
  homeShotsOnTarget,
  awayShotsOnTarget,
  homeXg = 0,
  awayXg = 0,
  initialLiveMetrics,
  homeGoalsSoFar = 0,
  awayGoalsSoFar = 0,
  isBigMatch = false,
  isKnockoutDecider = false,
  aggHomeBeforeMatch = 0,
  aggAwayBeforeMatch = 0,
  finalTheme = 'none',
  scheduledEvents,
  preHandledKeys = [],
  onMinuteChange,
  onEventReveal,
  onHighlightActiveChange,
  onLiveMetricsChange,
  onHalfComplete,
}: PitchMatch2DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<PitchSimState | null>(null);
  const sessionKeyRef = useRef<string | null>(null);
  const accumulatorRef = useRef<number>(0);
  const playerLookupRef = useRef<Map<string, Player>>(new Map());

  const [viewMode, setViewMode] = useState<PitchViewMode>(() =>
    loadSavedPitchViewMode(),
  );
  const handleChangeViewMode = (nextMode: PitchViewMode) => {
    setViewMode(nextMode);
    persistPitchViewMode(nextMode);
  };

  const [phaseBadge, setPhaseBadge] = useState<{
    label: string;
    isHome: boolean;
    isRoleHighlight: boolean;
  }>({ label: '후방 빌드업', isHome: true, isRoleHighlight: false });

  const callbacksRef = useRef({
    onMinuteChange,
    onEventReveal,
    onHighlightActiveChange,
    onLiveMetricsChange,
    onHalfComplete,
  });
  useEffect(() => {
    callbacksRef.current = {
      onMinuteChange,
      onEventReveal,
      onHighlightActiveChange,
      onLiveMetricsChange,
      onHalfComplete,
    };
  }, [
    onMinuteChange,
    onEventReveal,
    onHighlightActiveChange,
    onLiveMetricsChange,
    onHalfComplete,
  ]);

  const wakeRenderRef = useRef<(() => void) | null>(null);

  const livePropsRef = useRef({
    homeClub,
    awayClub,
    phase,
    isFullTime,
    paused,
    speed,
    finalTheme,
    viewMode,
  });
  useEffect(() => {
    livePropsRef.current = {
      homeClub,
      awayClub,
      phase,
      isFullTime,
      paused,
      speed,
      finalTheme,
      viewMode,
    };
    wakeRenderRef.current?.();
  }, [homeClub, awayClub, phase, isFullTime, paused, speed, finalTheme, viewMode]);

  const targetsRef = useRef({
    homePossession,
    homeShots,
    awayShots,
    homeShotsOnTarget,
    awayShotsOnTarget,
    homeXg,
    awayXg,
    initialLiveMetrics,
    homeGoalsSoFar,
    awayGoalsSoFar,
  });
  useEffect(() => {
    targetsRef.current = {
      homePossession,
      homeShots,
      awayShots,
      homeShotsOnTarget,
      awayShotsOnTarget,
      homeXg,
      awayXg,
      initialLiveMetrics,
      homeGoalsSoFar,
      awayGoalsSoFar,
    };
    if (simRef.current && sessionKeyRef.current === simSessionKey) {
      syncPitchSimTargetsOnly(simRef.current, {
        targetHomePossession: homePossession,
        homeShotsTarget: homeShots,
        awayShotsTarget: awayShots,
        homeShotsOnTargetTarget: homeShotsOnTarget,
        awayShotsOnTargetTarget: awayShotsOnTarget,
        homeXgTarget: homeXg,
        awayXgTarget: awayXg,
      });
    }
  }, [
    simSessionKey,
    homePossession,
    homeShots,
    awayShots,
    homeShotsOnTarget,
    awayShotsOnTarget,
    homeXg,
    awayXg,
    initialLiveMetrics,
    homeGoalsSoFar,
    awayGoalsSoFar,
  ]);

  const homeTouchlineSig = `${homeTouchlineDirectives?.tempo ?? 'balanced'}|${homeTouchlineDirectives?.manMark?.markerPlayerId ?? ''}|${homeTouchlineDirectives?.manMark?.targetPlayerId ?? ''}`;
  const awayTouchlineSig = `${awayTouchlineDirectives?.tempo ?? 'balanced'}|${awayTouchlineDirectives?.manMark?.markerPlayerId ?? ''}|${awayTouchlineDirectives?.manMark?.targetPlayerId ?? ''}`;

  // Initialize or hot-sync structural simulation state ONLY when tactical/roster/session props change
  useEffect(() => {
    const homeTeamInput: PitchSimTeamInput = {
      formation: homeFormation,
      tactic: homeTactic,
      starters: homeStarters,
      chemistry: homeChemistry,
      managerTraitId: homeManagerTraitId,
      managerOvr: homeManagerOvr,
      enteredAtMinute: homeEnteredAtMinute,
      halftimeAdjusted: homeHalftimeAdjusted,
      tacticalCounterSeverity: homeTacticalCounterSeverity,
      touchlineDirectives: homeTouchlineDirectives,
      playerTactics: homePlayerTactics,
      preMatchGambit: homePreMatchGambit,
    };
    const awayTeamInput: PitchSimTeamInput = {
      formation: awayFormation,
      tactic: awayTactic,
      starters: awayStarters,
      chemistry: awayChemistry,
      managerTraitId: awayManagerTraitId,
      managerOvr: awayManagerOvr,
      enteredAtMinute: awayEnteredAtMinute,
      halftimeAdjusted: awayHalftimeAdjusted,
      tacticalCounterSeverity: awayTacticalCounterSeverity,
      touchlineDirectives: awayTouchlineDirectives,
      playerTactics: awayPlayerTactics,
      preMatchGambit: awayPreMatchGambit,
    };
    const t = targetsRef.current;

    if (sessionKeyRef.current !== simSessionKey || !simRef.current) {
      sessionKeyRef.current = simSessionKey;
      accumulatorRef.current = 0;
      playerLookupRef.current.clear();
      for (const p of homeStarters) {
        if (p) playerLookupRef.current.set(p.id, p);
      }
      for (const p of awayStarters) {
        if (p) playerLookupRef.current.set(p.id, p);
      }
      simRef.current = createPitchSimState({
        seed: simSeed,
        homeTeamId: homeClub.id,
        awayTeamId: awayClub.id,
        home: homeTeamInput,
        away: awayTeamInput,
        startMinute,
        endMinute,
        half,
        targetHomePossession: t.homePossession,
        homeShotsTarget: t.homeShots,
        awayShotsTarget: t.awayShots,
        homeShotsOnTargetTarget: t.homeShotsOnTarget,
        awayShotsOnTargetTarget: t.awayShotsOnTarget,
        homeXgTarget: t.homeXg,
        awayXgTarget: t.awayXg,
        initialLiveMetrics: t.initialLiveMetrics,
        homeGoalsSoFar: t.homeGoalsSoFar,
        awayGoalsSoFar: t.awayGoalsSoFar,
        isBigMatch: isBigMatch || finalTheme !== 'none',
        isKnockoutDecider,
        aggHomeBeforeMatch,
        aggAwayBeforeMatch,
        events: scheduledEvents,
        preHandledKeys,
      });
    } else {
      for (const p of homeStarters) {
        if (p) playerLookupRef.current.set(p.id, p);
      }
      for (const p of awayStarters) {
        if (p) playerLookupRef.current.set(p.id, p);
      }
      syncPitchSimConfig(simRef.current, {
        home: homeTeamInput,
        away: awayTeamInput,
        targetHomePossession: t.homePossession,
        homeShotsTarget: t.homeShots,
        awayShotsTarget: t.awayShots,
        homeShotsOnTargetTarget: t.homeShotsOnTarget,
        awayShotsOnTargetTarget: t.awayShotsOnTarget,
        homeXgTarget: t.homeXg,
        awayXgTarget: t.awayXg,
        events: scheduledEvents,
      });
    }
    wakeRenderRef.current?.();
  }, [
    simSessionKey,
    simSeed,
    homeClub.id,
    awayClub.id,
    homeFormation,
    awayFormation,
    homeTactic,
    awayTactic,
    homeStarters,
    awayStarters,
    homeChemistry,
    awayChemistry,
    homeManagerTraitId,
    awayManagerTraitId,
    homeManagerOvr,
    awayManagerOvr,
    homeEnteredAtMinute,
    awayEnteredAtMinute,
    homeHalftimeAdjusted,
    awayHalftimeAdjusted,
    homeTacticalCounterSeverity,
    awayTacticalCounterSeverity,
    homeTouchlineSig,
    awayTouchlineSig,
    homeTouchlineDirectives,
    awayTouchlineDirectives,
    homePlayerTactics,
    awayPlayerTactics,
    homePreMatchGambit,
    awayPreMatchGambit,
    startMinute,
    endMinute,
    half,
    isBigMatch,
    isKnockoutDecider,
    aggHomeBeforeMatch,
    aggAwayBeforeMatch,
    finalTheme,
    scheduledEvents,
    preHandledKeys,
  ]);

  // Fixed-Timestep Accumulator Loop + Crisp Tactical 2D Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = container.clientWidth || 640;
    let height = container.clientHeight || 250;
    let currentDpr = Math.min(window.devicePixelRatio || 1, 2);
    let pitchCacheCanvas: HTMLCanvasElement | null = null;
    let pitchCacheKey = '';
    let worldPitchCacheCanvas: HTMLCanvasElement | null = null;
    let worldPitchCacheTheme: PitchFinalTheme | null = null;
    let animId = 0;
    let dirty = true;
    let lastTs = performance.now();

    const spriteCache = new PitchSpriteSheetCache();
    const pixelBallStrip = bakePixelBallStrip();
    const fxPool = new PitchFxPool();
    const cameraState = createPitchCameraState(
      0.5,
      0.5,
      livePropsRef.current.speed,
      livePropsRef.current.viewMode === 'action_zoom' ? 'action_zoom' : 'wide_tv',
    );

    const resolvePlayerObj = (playerId: string): Player | undefined =>
      playerLookupRef.current.get(playerId) ?? getPlayerById(playerId);

    const prevAgentActions: PitchSpriteAction[] = Array.from(
      { length: 22 },
      () => 'idle',
    );
    const prevAgentFxCues: PitchFxCueId[] = Array.from(
      { length: 22 },
      () => 'none',
    );
    const sprintDustTimers = new Float32Array(22);

    interface AfterimageSlot {
      active: boolean;
      entry: ReturnType<PitchSpriteSheetCache['getOrBake']> | null;
      frameIndex: number;
      row: 0 | 1;
      x: number;
      y: number;
      age: number;
      ttl: number;
      tintColor: string;
    }
    const afterimageSlots: AfterimageSlot[] = Array.from({ length: 12 }, () => ({
      active: false,
      entry: null,
      frameIndex: 0,
      row: 0,
      x: 0.5,
      y: 0.5,
      age: 0,
      ttl: 0.26,
      tintColor: '#38bdf8',
    }));
    let afterimageCursor = 0;
    let afterimageSampleTimer = 0;
    let tintScratchCanvas: HTMLCanvasElement | null = null;

    let hitStopRemaining = 0;
    let hitStopCooldown = 0;
    let prevBallZ = 0;
    let oneTwoFlashTimer = 0;
    let oneTwoFlashFrom: SimVec2 = { x: 0.5, y: 0.5 };
    let oneTwoFlashTo: SimVec2 = { x: 0.5, y: 0.5 };
    let prevOneTwoActive = false;
    let prevDuelActive = false;

    let prevBallFxCue: PitchFxCueId = 'none';
    let ballFxTrailTimer = 0;
    let prevShotTraumaSig = '';
    let prevRevealTraumaKey = '';
    let prevTrackedViewMode: PitchViewMode = livePropsRef.current.viewMode;

    interface YSortEntry {
      kind: 'agent' | 'ball';
      isHome: boolean;
      idx: number;
      sortY: number;
      ix: number;
      iy: number;
    }
    const ySortBuffer: YSortEntry[] = Array.from({ length: 23 }, (_, i) =>
      i < 22
        ? {
            kind: 'agent',
            isHome: i < 11,
            idx: i % 11,
            sortY: 0,
            ix: 0,
            iy: 0,
          }
        : {
            kind: 'ball',
            isHome: true,
            idx: 0,
            sortY: 0,
            ix: 0,
            iy: 0,
          },
    );

    let kitSig = '';
    let cachedKitColors = {
      homeFill: '#10b981',
      homeStroke: '#ffffff',
      homeText: '#ffffff',
      awayFill: '#f8fafc',
      awayStroke: '#0f172a',
      awayText: '#0f172a',
    };

    const scheduleFrame = () => {
      if (animId !== 0 || document.hidden) return;
      lastTs = performance.now();
      animId = window.requestAnimationFrame(renderFrame);
    };

    const wakeRender = () => {
      dirty = true;
      scheduleFrame();
    };
    wakeRenderRef.current = wakeRender;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(240, Math.round(rect.width));
      height = Math.max(140, Math.round(rect.height));
      currentDpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * currentDpr);
      canvas.height = Math.round(height * currentDpr);
      pitchCacheKey = '';
      ctx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);
      wakeRender();
    };

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        wakeRender();
      } else if (animId !== 0) {
        window.cancelAnimationFrame(animId);
        animId = 0;
      }
    };

    let activeLoopSession: string | null = null;
    let lastNotifiedMin = -1;
    let lastNotifiedHighlight = false;
    let lastNotifiedHighlightMin: number | null = null;
    let lastCompletedSession: string | null = null;
    let lastBadgeLabel = '후방 빌드업';
    let lastBadgeHome = true;
    let lastMetricsSig = '';
    let lastMetricsEmitMs = 0;
    const emittedReveals = new Set<string>();

    const drawStaticPitchBase = (
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number,
      padX: number,
      padY: number,
      theme: PitchFinalTheme,
    ) => {
      const pw = w - padX * 2;
      const ph = h - padY * 2;

      // Outer surround
      ctx.fillStyle =
        theme === 'ucl_final'
          ? '#081224'
          : theme === 'cup_final'
            ? '#0c1219'
            : '#0a1412';
      ctx.fillRect(0, 0, w, h);

      // Clean mowed grass stripes (16 crisp vertical bands matched to 2.14:1 pitch width)
      const stripeCount = 16;
      const stripeW = pw / stripeCount;
      for (let i = 0; i < stripeCount; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? '#0f3d2b' : '#0d3626';
        ctx.fillRect(padX + i * stripeW, padY, stripeW + 0.5, ph);
      }

      // Subtle tactical third & half-space reference guides (very faint, broadcast analysis feel)
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      for (const tx of [1 / 3, 2 / 3]) {
        ctx.beginPath();
        ctx.moveTo(padX + pw * tx, padY);
        ctx.lineTo(padX + pw * tx, padY + ph);
        ctx.stroke();
      }
      for (const ty of [0.22, 0.78]) {
        ctx.beginPath();
        ctx.moveTo(padX, padY + ph * ty);
        ctx.lineTo(padX + pw, padY + ph * ty);
        ctx.stroke();
      }
      ctx.restore();

      // Main pitch lines
      ctx.strokeStyle =
        theme !== 'none'
          ? 'rgba(248, 250, 252, 0.42)'
          : 'rgba(255, 255, 255, 0.34)';
      ctx.lineWidth = 1.3;
      ctx.strokeRect(padX, padY, pw, ph);

      const midX = padX + pw / 2;
      const midY = padY + ph / 2;
      ctx.beginPath();
      ctx.moveTo(midX, padY);
      ctx.lineTo(midX, padY + ph);
      ctx.stroke();

      // 2.5D broadcast ellipse center circle (FIFA 9.15m radius on 105x68m turf)
      const centerRx = pw * 0.087;
      const centerRy = ph * 0.135;
      ctx.beginPath();
      ctx.ellipse(midX, midY, centerRx, centerRy, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Restrained final center-circle gold hairline
      if (theme !== 'none') {
        ctx.save();
        ctx.strokeStyle =
          theme === 'ucl_final'
            ? 'rgba(251, 191, 36, 0.34)'
            : 'rgba(245, 158, 11, 0.30)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(midX, midY, Math.max(4, centerRx - 3), Math.max(4, centerRy - 2), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = 'rgba(255,255,255,0.52)';
      ctx.beginPath();
      ctx.arc(midX, midY, 2.3, 0, Math.PI * 2);
      ctx.fill();

      // Authentic FIFA 105x68m box ratios (16.5/105, 40.3/68, 5.5/105, 18.3/68)
      const penW = pw * 0.157;
      const penH = ph * 0.593;
      const sixW = pw * 0.052;
      const sixH = ph * 0.269;
      const spotOffset = pw * 0.105;

      ctx.strokeRect(padX, midY - penH / 2, penW, penH);
      ctx.strokeRect(padX, midY - sixH / 2, sixW, sixH);
      ctx.strokeRect(padX + pw - penW, midY - penH / 2, penW, penH);
      ctx.strokeRect(padX + pw - sixW, midY - sixH / 2, sixW, sixH);

      // Penalty spots
      ctx.beginPath();
      ctx.arc(padX + spotOffset, midY, 1.8, 0, Math.PI * 2);
      ctx.arc(padX + pw - spotOffset, midY, 1.8, 0, Math.PI * 2);
      ctx.fill();

      // Penalty arcs (matched 2.5D ellipse radii; acos(5.5 / 9.15) ≈ 0.926 rad)
      const dArcSweep = 0.926;
      ctx.beginPath();
      ctx.ellipse(padX + spotOffset, midY, centerRx, centerRy, 0, -dArcSweep, dArcSweep);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(
        padX + pw - spotOffset,
        midY,
        centerRx,
        centerRy,
        0,
        Math.PI - dArcSweep,
        Math.PI + dArcSweep,
      );
      ctx.stroke();

      // Corner arcs
      const cornerRx = Math.max(5, pw * 0.011);
      const cornerRy = Math.max(5, ph * 0.017);
      ctx.beginPath();
      ctx.ellipse(padX, padY, cornerRx, cornerRy, 0, 0, Math.PI / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(padX + pw, padY, cornerRx, cornerRy, 0, Math.PI / 2, Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(padX, padY + ph, cornerRx, cornerRy, 0, -Math.PI / 2, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(padX + pw, padY + ph, cornerRx, cornerRy, 0, Math.PI, Math.PI * 1.5);
      ctx.stroke();

      // Championship Final restrained gold corner brackets around surround
      if (theme !== 'none') {
        const bracketLen = 14;
        const inset = 4;
        ctx.save();
        ctx.strokeStyle =
          theme === 'ucl_final'
            ? 'rgba(251, 191, 36, 0.68)'
            : 'rgba(245, 158, 11, 0.62)';
        ctx.lineWidth = 1.6;
        // Top-left
        ctx.beginPath();
        ctx.moveTo(inset, inset + bracketLen);
        ctx.lineTo(inset, inset);
        ctx.lineTo(inset + bracketLen, inset);
        // Top-right
        ctx.moveTo(w - inset - bracketLen, inset);
        ctx.lineTo(w - inset, inset);
        ctx.lineTo(w - inset, inset + bracketLen);
        // Bottom-left
        ctx.moveTo(inset, h - inset - bracketLen);
        ctx.lineTo(inset, h - inset);
        ctx.lineTo(inset + bracketLen, h - inset);
        // Bottom-right
        ctx.moveTo(w - inset - bracketLen, h - inset);
        ctx.lineTo(w - inset, h - inset);
        ctx.lineTo(w - inset, h - inset - bracketLen);
        ctx.stroke();
        ctx.restore();
      }

    };

    const drawPitchSurface = (
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number,
      padX: number,
      padY: number,
      goalRipple: { side: 'left' | 'right'; intensity: number } | null,
      theme: PitchFinalTheme,
    ) => {
      const pw = w - padX * 2;
      const ph = h - padY * 2;
      const midY = padY + ph / 2;
      const nextCacheKey = `${w}x${h}@${currentDpr}:${theme}`;

      if (!pitchCacheCanvas || pitchCacheKey !== nextCacheKey) {
        if (!pitchCacheCanvas) {
          pitchCacheCanvas = document.createElement('canvas');
        }
        pitchCacheCanvas.width = Math.round(w * currentDpr);
        pitchCacheCanvas.height = Math.round(h * currentDpr);
        const cacheCtx = pitchCacheCanvas.getContext('2d');
        if (cacheCtx) {
          cacheCtx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);
          drawStaticPitchBase(cacheCtx, w, h, padX, padY, theme);
          pitchCacheKey = nextCacheKey;
        }
      }

      if (pitchCacheCanvas && pitchCacheKey === nextCacheKey) {
        ctx.drawImage(pitchCacheCanvas, 0, 0, w, h);
      } else {
        drawStaticPitchBase(ctx, w, h, padX, padY, theme);
      }

      // Dynamic Goal Nets (only animated when goalRipple fires)
      const goalH = ph * 0.2;
      const goalD = Math.max(7, padX * 0.62);

      const drawGoalNet = (side: 'left' | 'right') => {
        const isRippling = goalRipple && goalRipple.side === side;
        const rippleOffset = isRippling
          ? Math.sin(goalRipple.intensity * Math.PI * 6) * 4 * goalRipple.intensity
          : 0;

        ctx.save();
        ctx.strokeStyle = isRippling
          ? 'rgba(251, 191, 36, 0.95)'
          : 'rgba(255, 255, 255, 0.62)';
        ctx.fillStyle = isRippling
          ? 'rgba(251, 191, 36, 0.22)'
          : 'rgba(255, 255, 255, 0.07)';
        ctx.lineWidth = isRippling ? 2 : 1.3;

        const gx = side === 'left' ? padX - goalD - rippleOffset : padX + pw;
        const gw = goalD + Math.abs(rippleOffset);
        const gy = midY - goalH / 2;

        ctx.fillRect(gx, gy, gw, goalH);
        ctx.strokeRect(gx, gy, gw, goalH);

        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 0.7;
        for (let r = 1; r <= 4; r += 1) {
          const ly = gy + (goalH * r) / 5;
          ctx.beginPath();
          ctx.moveTo(gx, ly);
          ctx.lineTo(gx + gw, ly);
          ctx.stroke();
        }
        ctx.restore();
      };

      drawGoalNet('left');
      drawGoalNet('right');
    };

    const drawPixelEllipseOutline = (
      wctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      color: string,
      thickness = 1,
      shouldPlot?: (px: number, py: number) => boolean,
    ) => {
      wctx.fillStyle = color;
      const steps = Math.max(24, Math.ceil(Math.max(rx, ry) * Math.PI * 2.5));
      const plotted = new Set<number>();
      for (let i = 0; i < steps; i += 1) {
        const theta = (i / steps) * Math.PI * 2;
        const px = Math.round(cx + Math.cos(theta) * rx);
        const py = Math.round(cy + Math.sin(theta) * ry);
        if (shouldPlot && !shouldPlot(px, py)) continue;
        const key = py * 2048 + px;
        if (plotted.has(key)) continue;
        plotted.add(key);
        wctx.fillRect(px, py, thickness, thickness);
      }
    };

    const drawStaticPixelWorldPitch = (
      wctx: CanvasRenderingContext2D,
      theme: PitchFinalTheme,
    ) => {
      wctx.imageSmoothingEnabled = false;
      wctx.fillStyle =
        theme === 'ucl_final'
          ? '#081224'
          : theme === 'cup_final'
            ? '#0c1219'
            : '#0a1512';
      wctx.fillRect(0, 0, PITCH_WORLD_W, PITCH_WORLD_H);

      // Crisp dark stadium apron around turf
      wctx.fillStyle = '#071d16';
      wctx.fillRect(
        PITCH_WORLD_PAD_X - 2,
        PITCH_WORLD_PAD_Y - 2,
        PITCH_WORLD_TURF_W + 4,
        PITCH_WORLD_TURF_H + 4,
      );

      // 16 vertical mowed turf stripes (75px bands across 1200px FIFA turf)
      const stripeCount = 16;
      const stripeW = PITCH_WORLD_TURF_W / stripeCount; // 75
      for (let i = 0; i < stripeCount; i += 1) {
        wctx.fillStyle = i % 2 === 0 ? '#124e35' : '#0e422c';
        wctx.fillRect(
          PITCH_WORLD_PAD_X + i * stripeW,
          PITCH_WORLD_PAD_Y,
          stripeW,
          PITCH_WORLD_TURF_H,
        );
      }

      // Subtle deterministic 2-tone turf pixel blades & penalty box texture
      for (let y = PITCH_WORLD_PAD_Y + 4; y < PITCH_WORLD_PAD_Y + PITCH_WORLD_TURF_H - 3; y += 10) {
        for (let x = PITCH_WORLD_PAD_X + 6; x < PITCH_WORLD_PAD_X + PITCH_WORLD_TURF_W - 4; x += 12) {
          const h = ((x * 37 + y * 17) >>> 0) % 9;
          if (h < 3) {
            wctx.fillStyle = h === 0 ? '#176042' : h === 1 ? '#0b3926' : '#14583b';
            wctx.fillRect(x + (h * 2), y + (h % 2), h === 0 ? 2 : 1, 1);
          }
        }
      }

      // Faint pixel tactical reference thirds/half-spaces
      wctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      for (const tx of [1 / 3, 2 / 3]) {
        const lx = Math.round(PITCH_WORLD_PAD_X + PITCH_WORLD_TURF_W * tx);
        for (let py = PITCH_WORLD_PAD_Y + 4; py < PITCH_WORLD_PAD_Y + PITCH_WORLD_TURF_H - 4; py += 10) {
          wctx.fillRect(lx, py, 1, 4);
        }
      }
      for (const ty of [0.22, 0.78]) {
        const ly = Math.round(PITCH_WORLD_PAD_Y + PITCH_WORLD_TURF_H * ty);
        for (let px = PITCH_WORLD_PAD_X + 4; px < PITCH_WORLD_PAD_X + PITCH_WORLD_TURF_W - 4; px += 10) {
          wctx.fillRect(px, ly, 4, 1);
        }
      }

      const lineColor =
        theme !== 'none'
          ? 'rgba(248, 250, 252, 0.62)'
          : 'rgba(241, 245, 249, 0.54)';
      wctx.fillStyle = lineColor;

      const drawPixelRectOutline = (
        rx: number,
        ry: number,
        rw: number,
        rh: number,
        t = 2,
      ) => {
        wctx.fillRect(rx, ry, rw, t);
        wctx.fillRect(rx, ry + rh - t, rw, t);
        wctx.fillRect(rx, ry, t, rh);
        wctx.fillRect(rx + rw - t, ry, t, rh);
      };

      // Outer pitch lines & halfway line
      drawPixelRectOutline(
        PITCH_WORLD_PAD_X,
        PITCH_WORLD_PAD_Y,
        PITCH_WORLD_TURF_W,
        PITCH_WORLD_TURF_H,
        2,
      );
      const midX = PITCH_WORLD_PAD_X + PITCH_WORLD_TURF_W / 2;
      const midY = PITCH_WORLD_PAD_Y + PITCH_WORLD_TURF_H / 2;
      wctx.fillRect(midX - 1, PITCH_WORLD_PAD_Y, 2, PITCH_WORLD_TURF_H);

      // 2.5D elliptical center circle (FIFA 9.15m radius projected onto 1200x560 turf)
      const centerRx = Math.round(PITCH_WORLD_TURF_W * 0.087); // 104
      const centerRy = Math.round(PITCH_WORLD_TURF_H * 0.135); // 76
      drawPixelEllipseOutline(wctx, midX, midY, centerRx, centerRy, lineColor, 2);
      if (theme !== 'none') {
        drawPixelEllipseOutline(
          wctx,
          midX,
          midY,
          centerRx - 4,
          centerRy - 3,
          theme === 'ucl_final'
            ? 'rgba(251, 191, 36, 0.36)'
            : 'rgba(245, 158, 11, 0.32)',
          1,
        );
      }
      wctx.fillStyle = '#0a2b1d';
      wctx.fillRect(midX - 3, midY - 3, 6, 6);
      wctx.fillStyle = '#f8fafc';
      wctx.fillRect(midX - 2, midY - 2, 4, 4);

      // FIFA 105x68m proportional penalty boxes (16.5/105, 40.3/68) & 6-yard boxes (5.5/105, 18.3/68)
      const penW = Math.round(PITCH_WORLD_TURF_W * 0.157); // 188
      const penH = Math.round(PITCH_WORLD_TURF_H * 0.593); // 332
      const sixW = Math.round(PITCH_WORLD_TURF_W * 0.052); // 62
      const sixH = Math.round(PITCH_WORLD_TURF_H * 0.269); // 151
      const spotOffset = Math.round(PITCH_WORLD_TURF_W * 0.105); // 126
      const leftPenX = PITCH_WORLD_PAD_X;
      const rightPenX = PITCH_WORLD_PAD_X + PITCH_WORLD_TURF_W - penW;
      const penTop = midY - Math.floor(penH / 2);
      const sixTop = midY - Math.floor(sixH / 2);

      drawPixelRectOutline(leftPenX, penTop, penW, penH, 2);
      drawPixelRectOutline(leftPenX, sixTop, sixW, sixH, 2);
      drawPixelRectOutline(rightPenX, penTop, penW, penH, 2);
      drawPixelRectOutline(
        PITCH_WORLD_PAD_X + PITCH_WORLD_TURF_W - sixW,
        sixTop,
        sixW,
        sixH,
        2,
      );

      // Penalty spots & matched 2.5D elliptical D-arcs
      const leftSpotX = PITCH_WORLD_PAD_X + spotOffset;
      const rightSpotX = PITCH_WORLD_PAD_X + PITCH_WORLD_TURF_W - spotOffset;
      wctx.fillStyle = '#0a2b1d';
      wctx.fillRect(leftSpotX - 3, midY - 3, 6, 6);
      wctx.fillRect(rightSpotX - 3, midY - 3, 6, 6);
      wctx.fillStyle = '#f8fafc';
      wctx.fillRect(leftSpotX - 2, midY - 2, 4, 4);
      wctx.fillRect(rightSpotX - 2, midY - 2, 4, 4);
      wctx.fillStyle = lineColor;
      drawPixelEllipseOutline(
        wctx,
        leftSpotX,
        midY,
        centerRx,
        centerRy,
        lineColor,
        2,
        (px) => px >= leftPenX + penW,
      );
      drawPixelEllipseOutline(
        wctx,
        rightSpotX,
        midY,
        centerRx,
        centerRy,
        lineColor,
        2,
        (px) => px <= rightPenX,
      );

      // Elliptical corner arcs
      const cornerRx = 14;
      const cornerRy = 10;
      const x0 = PITCH_WORLD_PAD_X;
      const y0 = PITCH_WORLD_PAD_Y;
      const x1 = PITCH_WORLD_PAD_X + PITCH_WORLD_TURF_W - 1;
      const y1 = PITCH_WORLD_PAD_Y + PITCH_WORLD_TURF_H - 1;
      drawPixelEllipseOutline(
        wctx,
        x0,
        y0,
        cornerRx,
        cornerRy,
        lineColor,
        2,
        (px, py) => px >= x0 && py >= y0,
      );
      drawPixelEllipseOutline(
        wctx,
        x1,
        y0,
        cornerRx,
        cornerRy,
        lineColor,
        2,
        (px, py) => px <= x1 && py >= y0,
      );
      drawPixelEllipseOutline(
        wctx,
        x0,
        y1,
        cornerRx,
        cornerRy,
        lineColor,
        2,
        (px, py) => px >= x0 && py <= y1,
      );
      drawPixelEllipseOutline(
        wctx,
        x1,
        y1,
        cornerRx,
        cornerRy,
        lineColor,
        2,
        (px, py) => px <= x1 && py <= y1,
      );

      // Pixel goalposts (crisp #f8fafc + #141016 shadow)
      const goalTop = midY - 55;
      const goalBot = midY + 55;
      const postPositions = [
        [PITCH_WORLD_PAD_X - 2, goalTop - 2],
        [PITCH_WORLD_PAD_X - 2, goalBot - 1],
        [PITCH_WORLD_PAD_X + PITCH_WORLD_TURF_W - 2, goalTop - 2],
        [PITCH_WORLD_PAD_X + PITCH_WORLD_TURF_W - 2, goalBot - 1],
      ];
      for (const [gx, gy] of postPositions) {
        wctx.fillStyle = '#141016';
        wctx.fillRect(gx - 1, gy - 1, 6, 6);
        wctx.fillStyle = '#f8fafc';
        wctx.fillRect(gx, gy, 4, 4);
      }

      // 4 crisp pixel corner flags
      const corners: ReadonlyArray<[number, number, number]> = [
        [x0, y0, 1],
        [x1, y0, -1],
        [x0, y1, 1],
        [x1, y1, -1],
      ];
      for (const [cxFlag, cyFlag, dirFlag] of corners) {
        wctx.fillStyle = '#141016';
        wctx.fillRect(cxFlag - 1, cyFlag - 7, 3, 8);
        wctx.fillStyle = '#f8fafc';
        wctx.fillRect(cxFlag, cyFlag - 6, 1, 6);
        wctx.fillStyle = theme !== 'none' ? '#fbbf24' : '#ef4444';
        wctx.fillRect(cxFlag + (dirFlag > 0 ? 1 : -4), cyFlag - 6, 4, 2);
        wctx.fillStyle = '#f97316';
        wctx.fillRect(cxFlag + (dirFlag > 0 ? 1 : -3), cyFlag - 4, 3, 1);
      }

      // Championship final restrained gold corner brackets
      if (theme !== 'none') {
        const bracketLen = 18;
        const inset = 6;
        wctx.fillStyle =
          theme === 'ucl_final'
            ? 'rgba(251, 191, 36, 0.72)'
            : 'rgba(245, 158, 11, 0.65)';
        wctx.fillRect(inset, inset, bracketLen, 2);
        wctx.fillRect(inset, inset, 2, bracketLen);
        wctx.fillRect(PITCH_WORLD_W - inset - bracketLen, inset, bracketLen, 2);
        wctx.fillRect(PITCH_WORLD_W - inset - 2, inset, 2, bracketLen);
        wctx.fillRect(inset, PITCH_WORLD_H - inset - 2, bracketLen, 2);
        wctx.fillRect(inset, PITCH_WORLD_H - inset - bracketLen, 2, bracketLen);
        wctx.fillRect(
          PITCH_WORLD_W - inset - bracketLen,
          PITCH_WORLD_H - inset - 2,
          bracketLen,
          2,
        );
        wctx.fillRect(
          PITCH_WORLD_W - inset - 2,
          PITCH_WORLD_H - inset - bracketLen,
          2,
          bracketLen,
        );
      }
    };

    const ensureWorldPitchBuffer = (theme: PitchFinalTheme) => {
      if (!worldPitchCacheCanvas || worldPitchCacheTheme !== theme) {
        if (!worldPitchCacheCanvas) {
          worldPitchCacheCanvas = document.createElement('canvas');
        }
        worldPitchCacheCanvas.width = PITCH_WORLD_W;
        worldPitchCacheCanvas.height = PITCH_WORLD_H;
        const wctx = worldPitchCacheCanvas.getContext('2d');
        if (wctx) {
          drawStaticPixelWorldPitch(wctx, theme);
          worldPitchCacheTheme = theme;
        }
      }
      return worldPitchCacheCanvas;
    };

    const drawPixelGoalNets = (
      pctx: CanvasRenderingContext2D,
      proj: ReturnType<typeof computeCameraProjection>,
      goalRipple: { side: 'left' | 'right'; intensity: number } | null,
    ) => {
      const midY = PITCH_WORLD_PAD_Y + PITCH_WORLD_TURF_H / 2;
      const goalTop = midY - 55;
      const goalH = 110;
      const goalD = 24;

      const renderSide = (side: 'left' | 'right') => {
        const isRippling = Boolean(goalRipple && goalRipple.side === side);
        const rippleInt = isRippling && goalRipple ? goalRipple.intensity : 0;
        const rippleOffset = isRippling
          ? Math.sin(rippleInt * Math.PI * 7) * 6.5 * rippleInt
          : 0;
        const wx =
          side === 'left'
            ? PITCH_WORLD_PAD_X - goalD - Math.max(0, rippleOffset)
            : PITCH_WORLD_PAD_X + PITCH_WORLD_TURF_W;
        const ww = goalD + Math.abs(rippleOffset);
        const topLeft = proj.worldToScreen(wx, goalTop);
        const sx = Math.round(topLeft.x);
        const sy = Math.round(topLeft.y);
        const sw = Math.max(5, Math.round(ww * proj.pixelScale));
        const sh = Math.max(14, Math.round(goalH * proj.pixelScale));

        pctx.save();
        // 3D net recess shading (back depth darker, inside mesh glow when rippling)
        pctx.fillStyle = isRippling
          ? `rgba(251, 191, 36, ${(0.18 + rippleInt * 0.22).toFixed(2)})`
          : 'rgba(15, 23, 42, 0.34)';
        pctx.fillRect(sx, sy, sw, sh);

        const backBandW = Math.max(2, Math.round(sw * 0.35));
        pctx.fillStyle = 'rgba(2, 6, 23, 0.36)';
        pctx.fillRect(side === 'left' ? sx : sx + sw - backBandW, sy + 1, backBandW, sh - 2);

        // White pixel burst flash inside net on goal impact
        if (isRippling && rippleInt > 0.55) {
          const burstAlpha = ((rippleInt - 0.55) / 0.45) * 0.62;
          pctx.fillStyle = `rgba(255, 255, 255, ${burstAlpha.toFixed(2)})`;
          pctx.fillRect(sx + 1, sy + Math.round(sh * 0.22), Math.max(2, sw - 2), Math.round(sh * 0.56));
        }

        // Net lattice mesh
        pctx.fillStyle = isRippling
          ? 'rgba(254, 240, 138, 0.46)'
          : 'rgba(248, 250, 252, 0.22)';
        for (let r = 1; r <= 6; r += 1) {
          const ny = sy + Math.round((sh * r) / 7);
          pctx.fillRect(sx, ny, sw, 1);
        }
        for (let c = 1; c <= 3; c += 1) {
          const nx = sx + Math.round((sw * c) / 4);
          pctx.fillRect(nx, sy, 1, sh);
        }

        // Diagonal support stanchions (top/bottom 3D framing)
        const stanchionT = Math.max(1, Math.round(1.1 * proj.pixelScale));
        pctx.strokeStyle = isRippling ? 'rgba(253, 224, 71, 0.85)' : 'rgba(203, 213, 225, 0.58)';
        pctx.lineWidth = stanchionT;
        pctx.beginPath();
        const frontX = side === 'left' ? sx + sw : sx;
        const backX = side === 'left' ? sx + 1 : sx + sw - 1;
        pctx.moveTo(frontX, sy + 1);
        pctx.lineTo(backX, sy + Math.round(sh * 0.14));
        pctx.moveTo(frontX, sy + sh - 1);
        pctx.lineTo(backX, sy + Math.round(sh * 0.86));
        pctx.stroke();

        // Outer frame & front post crossbar highlight
        const frameT = Math.max(1, Math.round(1.5 * proj.pixelScale));
        pctx.fillStyle = isRippling
          ? 'rgba(251, 191, 36, 0.94)'
          : 'rgba(226, 232, 240, 0.72)';
        pctx.fillRect(sx, sy, sw, frameT);
        pctx.fillRect(sx, sy + sh - frameT, sw, frameT);
        pctx.fillRect(side === 'left' ? sx : sx + sw - frameT, sy, frameT, sh);

        pctx.fillStyle = '#f8fafc';
        pctx.fillRect(
          side === 'left' ? sx + sw - frameT : sx,
          sy,
          frameT,
          sh,
        );
        pctx.restore();
      };

      renderSide('left');
      renderSide('right');
    };

    const drawTacticalRadar = (
      rctx: CanvasRenderingContext2D,
      viewW: number,
      viewH: number,
      sim: PitchSimState,
      proj: ReturnType<typeof computeCameraProjection>,
      alpha: number,
      homeFill: string,
      awayFill: string,
    ) => {
      const isCompact = viewW < 480;
      const radarW = isCompact ? 104 : 148;
      const radarH = isCompact ? 42 : 56;
      const rx = Math.round((viewW - radarW) * 0.5);
      const ry = Math.round(viewH - radarH - 6);
      const pad = isCompact ? 3 : 4;
      const px0 = rx + pad;
      const py0 = ry + pad;
      const pwR = radarW - pad * 2;
      const phR = radarH - pad * 2;

      const bx = lerp(sim.ball.prevX, sim.ball.x, alpha);
      const by = lerp(sim.ball.prevY, sim.ball.y, alpha);
      const ballScreen = proj.pitchToScreen(bx, by);
      const ballNearRadar =
        ballScreen.x >= rx - 24 &&
        ballScreen.x <= rx + radarW + 24 &&
        ballScreen.y >= ry - 20;

      rctx.save();
      rctx.globalAlpha = ballNearRadar ? 0.32 : 0.92;
      rctx.fillStyle = 'rgba(9, 13, 22, 0.58)';
      rctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
      rctx.lineWidth = 1;
      rctx.beginPath();
      rctx.roundRect(rx, ry, radarW, radarH, 5);
      rctx.fill();
      rctx.stroke();

      // Pitch markings
      rctx.strokeStyle = 'rgba(148, 163, 184, 0.30)';
      rctx.lineWidth = 1;
      rctx.strokeRect(px0 + 0.5, py0 + 0.5, pwR - 1, phR - 1);
      rctx.beginPath();
      rctx.moveTo(px0 + pwR * 0.5, py0);
      rctx.lineTo(px0 + pwR * 0.5, py0 + phR);
      rctx.stroke();
      rctx.beginPath();
      rctx.ellipse(
        px0 + pwR * 0.5,
        py0 + phR * 0.5,
        Math.max(4, pwR * 0.087),
        Math.max(3, phR * 0.135),
        0,
        0,
        Math.PI * 2,
      );
      rctx.stroke();

      const penW = pwR * 0.157;
      const penH = phR * 0.593;
      rctx.strokeRect(px0 + 0.5, py0 + (phR - penH) / 2, penW, penH);
      rctx.strokeRect(px0 + pwR - penW - 0.5, py0 + (phR - penH) / 2, penW, penH);

      // TV Camera viewport frame
      const vx = px0 + proj.viewMinPitchX * pwR;
      const vy = py0 + proj.viewMinPitchY * phR;
      const vw = Math.max(4, (proj.viewMaxPitchX - proj.viewMinPitchX) * pwR);
      const vh = Math.max(4, (proj.viewMaxPitchY - proj.viewMinPitchY) * phR);
      rctx.fillStyle = 'rgba(52, 211, 153, 0.08)';
      rctx.strokeStyle = 'rgba(248, 250, 252, 0.58)';
      rctx.lineWidth = 1;
      rctx.fillRect(vx, vy, vw, vh);
      rctx.strokeRect(vx, vy, vw, vh);

      // 22 players
      const dotR = isCompact ? 1.8 : 2.2;
      const drawRadarDot = (
        agents: PitchSimState['homeAgents'],
        teamColor: string,
      ) => {
        for (let i = 0; i < agents.length; i += 1) {
          const a = agents[i];
          const ax = lerp(a.prevX, a.x, alpha);
          const ay = lerp(a.prevY, a.y, alpha);
          const dx = px0 + ax * pwR;
          const dy = py0 + ay * phR;
          rctx.fillStyle = i === 0 ? '#facc15' : teamColor;
          rctx.strokeStyle = '#090d16';
          rctx.lineWidth = 0.8;
          rctx.beginPath();
          rctx.arc(dx, dy, dotR, 0, Math.PI * 2);
          rctx.fill();
          rctx.stroke();
        }
      };
      drawRadarDot(sim.homeAgents, homeFill);
      drawRadarDot(sim.awayAgents, awayFill);

      // Ball dot
      rctx.fillStyle = '#ffffff';
      rctx.strokeStyle = '#090d16';
      rctx.lineWidth = 1;
      rctx.beginPath();
      rctx.arc(px0 + bx * pwR, py0 + by * phR, isCompact ? 2.2 : 2.6, 0, Math.PI * 2);
      rctx.fill();
      rctx.stroke();

      rctx.restore();
    };

    const syncEdgeTrackersToSim = (sim: PitchSimState) => {
      for (let i = 0; i < 11; i += 1) {
        const ha = sim.homeAgents[i];
        const aa = sim.awayAgents[i];
        prevAgentActions[i] = ha.spriteAction;
        prevAgentActions[11 + i] = aa.spriteAction;
        prevAgentFxCues[i] = ha.fxCue;
        prevAgentFxCues[11 + i] = aa.fxCue;
      }
      sprintDustTimers.fill(0);
      for (let s = 0; s < afterimageSlots.length; s += 1) {
        afterimageSlots[s].active = false;
      }
      prevBallZ = sim.ball.z;
      prevOneTwoActive = sim.oneTwoWall.active;
      prevDuelActive = Boolean(sim.activeDuel);
      prevBallFxCue = sim.ball.fxCue;
      prevShotTraumaSig = sim.director
        ? `${sim.director.key}:${sim.director.stage}:${sim.director.shotStyle ?? ''}`
        : '';
      prevRevealTraumaKey =
        sim.director?.stage === 'reveal'
          ? `${sim.director.key}:${sim.director.outcome}`
          : '';
    };

    const processPixelEffectsAndTrauma = (
      sim: PitchSimState,
      stepDt: number,
      curSpeed: 1 | 2 | 4,
    ) => {
      if (curSpeed === 4) {
        fxPool.clear();
        for (let s = 0; s < afterimageSlots.length; s += 1) {
          afterimageSlots[s].active = false;
        }
        cameraState.trauma = 0;
        hitStopRemaining = 0;
        oneTwoFlashTimer = 0;
        syncEdgeTrackersToSim(sim);
        return;
      }

      for (let i = 0; i < 11; i += 1) {
        const hAgent = sim.homeAgents[i];
        const aAgent = sim.awayAgents[i];
        const agentsPair: [typeof hAgent, number] = [hAgent, i];
        const awayPair: [typeof aAgent, number] = [aAgent, 11 + i];

        for (const [ag, flatIdx] of [agentsPair, awayPair] as const) {
          if (ag.spriteAction !== prevAgentActions[flatIdx]) {
            if (ag.spriteAction === 'slide_tackle') {
              fxPool.spawn({
                kind: 'skid_mark',
                x: ag.x,
                y: ag.y,
                angle: ag.heading,
                speedMult: curSpeed,
              });
              fxPool.spawn({
                kind: 'dust_burst',
                x: ag.x,
                y: ag.y,
                angle: ag.heading,
                count: 5,
                speedMult: curSpeed,
              });
              addCameraTrauma(cameraState, 0.26, curSpeed);
            } else if (ag.spriteAction === 'pass_kick' || ag.spriteAction === 'power_kick') {
              fxPool.spawn({
                kind: 'dust_burst',
                x: ag.x,
                y: ag.y,
                angle: ag.facingAngle,
                count: ag.spriteAction === 'power_kick' ? 3 : 2,
                speedMult: curSpeed,
              });
            } else if (ag.spriteAction === 'duel_clash') {
              fxPool.spawn({
                kind: 'duel_spark',
                x: ag.x,
                y: ag.y,
                angle: ag.facingAngle,
                speedMult: curSpeed,
              });
              fxPool.spawn({
                kind: 'dust_burst',
                x: ag.x,
                y: ag.y,
                angle: ag.facingAngle,
                count: 3,
                speedMult: curSpeed,
              });
              addCameraTrauma(cameraState, 0.20, curSpeed);
            }
            prevAgentActions[flatIdx] = ag.spriteAction;
          }

          if (ag.fxCue !== prevAgentFxCues[flatIdx]) {
            if (ag.fxCue !== 'none') {
              fxPool.spawnFromCue(ag.fxCue, {
                x: ag.x,
                y: ag.y,
                angle: ag.facingAngle,
                speedMult: curSpeed,
              });
            }
            prevAgentFxCues[flatIdx] = ag.fxCue;
          }

          // Sprint / dribble grass dust and wrong-footed defender skid burst
          const isFastStride =
            ag.spriteAction === 'sprint' || ag.spriteAction === 'dribble_run';
          if (ag.wrongFootedTimer > 0.25 && ag.wrongFootedTimer <= 0.35) {
            sprintDustTimers[flatIdx] -= stepDt;
            if (sprintDustTimers[flatIdx] <= 0) {
              fxPool.spawn({
                kind: 'skid_mark',
                x: ag.x,
                y: ag.y,
                angle: ag.heading,
                speedMult: curSpeed,
              });
              fxPool.spawn({
                kind: 'dust_burst',
                x: ag.x,
                y: ag.y,
                angle: ag.heading + Math.PI,
                count: 3,
                speedMult: curSpeed,
              });
              sprintDustTimers[flatIdx] = 0.22;
            }
          } else if (isFastStride && Math.hypot(ag.vx, ag.vy) > 0.145) {
            sprintDustTimers[flatIdx] -= stepDt;
            if (sprintDustTimers[flatIdx] <= 0) {
              fxPool.spawn({
                kind: 'dust_burst',
                x: ag.x,
                y: ag.y,
                angle: ag.heading + Math.PI,
                count: 1,
                speedMult: curSpeed,
              });
              sprintDustTimers[flatIdx] = curSpeed === 2 ? 0.42 : 0.26;
            }
          } else if (!isFastStride) {
            sprintDustTimers[flatIdx] = 0;
          }
        }
      }

      // Ball landing bounce turf dust
      if (prevBallZ > 0.06 && sim.ball.z <= 0.015) {
        fxPool.spawn({
          kind: 'dust_burst',
          x: sim.ball.x,
          y: sim.ball.y,
          angle: Math.atan2(sim.ball.vy, sim.ball.vx),
          count: 3,
          speedMult: curSpeed,
        });
      }
      prevBallZ = sim.ball.z;

      // One-two wall pass tactical flash capture
      if (sim.oneTwoWall.active && !prevOneTwoActive) {
        const teamAgs = sim.oneTwoWall.isHome ? sim.homeAgents : sim.awayAgents;
        const passerAg = teamAgs[sim.oneTwoWall.passerIdx];
        const wallAg = teamAgs[sim.oneTwoWall.wallIdx];
        if (passerAg && wallAg) {
          oneTwoFlashFrom = { x: passerAg.x, y: passerAg.y };
          oneTwoFlashTo = { x: wallAg.x, y: wallAg.y };
          oneTwoFlashTimer = 0.52;
        }
      }
      prevOneTwoActive = sim.oneTwoWall.active;

      // Physical duel completion burst
      const curDuelActive = Boolean(sim.activeDuel);
      if (prevDuelActive && !curDuelActive) {
        fxPool.spawn({
          kind: 'duel_spark',
          x: sim.ball.x,
          y: sim.ball.y,
          angle: 0,
          speedMult: curSpeed,
        });
      }
      prevDuelActive = curDuelActive;

      // Silhouette sprite afterimage sampling during 1v1 skills
      afterimageSampleTimer -= stepDt;
      if (afterimageSampleTimer <= 0) {
        const skillMove = sim.activeSkillMove;
        const sampleInterval = curSpeed === 2 ? 0.095 : 0.055;
        let sampledAny = false;
        for (let hi = 0; hi < 22; hi += 1) {
          const isH = hi < 11;
          const idx = hi % 11;
          const ag = (isH ? sim.homeAgents : sim.awayAgents)[idx];
          const isSkillActor =
            (skillMove && skillMove.isHome === isH && skillMove.actorIdx === idx) ||
            ag.spriteAction === 'skill_feint' ||
            ag.spriteAction === 'skill_stepover' ||
            ag.spriteAction === 'skill_spin';
          if (!isSkillActor) continue;
          const teamPrimary = isH ? cachedKitColors.homeFill : cachedKitColors.awayFill;
          const teamSecondary = isH ? cachedKitColors.homeStroke : cachedKitColors.awayStroke;
          const entry = spriteCache.getOrBake({
            playerId: ag.profile.playerId,
            kitPrimary: teamPrimary,
            kitSecondary: teamSecondary,
            isGk: idx === 0,
            player: resolvePlayerObj(ag.profile.playerId),
          });
          const resolved = resolveAgentSpriteFrame(ag, curSpeed);
          const slot = afterimageSlots[afterimageCursor];
          afterimageCursor = (afterimageCursor + 1) % afterimageSlots.length;
          slot.active = true;
          slot.entry = entry;
          slot.frameIndex = resolved.frameIndex;
          slot.row = resolved.row;
          slot.x = ag.x;
          slot.y = ag.y;
          slot.age = 0;
          slot.ttl = 0.26;
          slot.tintColor = ag.spriteAction === 'skill_spin' ? '#fbbf24' : '#38bdf8';
          sampledAny = true;
        }
        afterimageSampleTimer = sampledAny ? sampleInterval : 0.02;
      }

      ballFxTrailTimer = Math.max(0, ballFxTrailTimer - stepDt);
      const ballSpeedAngle = Math.atan2(sim.ball.vy, sim.ball.vx);
      if (sim.ball.fxCue !== prevBallFxCue) {
        if (sim.ball.fxCue !== 'none') {
          fxPool.spawnFromCue(sim.ball.fxCue, {
            x: sim.ball.x,
            y: sim.ball.y,
            z: sim.ball.z,
            angle: ballSpeedAngle,
            speedMult: curSpeed,
          });
          ballFxTrailTimer = 0.065;
          if (
            sim.ball.flightType === 'shot' &&
            (sim.ball.shotStyle === 'power_drive' ||
              sim.ball.shotStyle === 'knuckleball' ||
              sim.ball.shotStyle === 'first_time_volley' ||
              sim.ball.shotStyle === 'power_header')
          ) {
            addCameraTrauma(cameraState, 0.50, curSpeed);
            if (curSpeed === 1 && hitStopCooldown <= 0) {
              hitStopRemaining = 0.038;
              hitStopCooldown = 0.24;
            }
          }
        }
        prevBallFxCue = sim.ball.fxCue;
      } else if (
        sim.ball.fxCue !== 'none' &&
        sim.ball.ownerIdx === null &&
        ballFxTrailTimer <= 0
      ) {
        fxPool.spawnFromCue(sim.ball.fxCue, {
          x: sim.ball.x,
          y: sim.ball.y,
          z: sim.ball.z,
          angle: ballSpeedAngle,
          count: 1,
          speedMult: curSpeed,
        });
        ballFxTrailTimer = 0.065;
      }

      const shotSig = sim.director
        ? `${sim.director.key}:${sim.director.stage}:${sim.director.shotStyle ?? ''}`
        : '';
      if (shotSig !== prevShotTraumaSig) {
        prevShotTraumaSig = shotSig;
        if (
          sim.director?.stage === 'shot_flight' &&
          (sim.director.shotStyle === 'power_drive' ||
            sim.director.shotStyle === 'knuckleball' ||
            sim.director.shotStyle === 'first_time_volley' ||
            sim.director.shotStyle === 'power_header')
        ) {
          addCameraTrauma(cameraState, 0.50, curSpeed);
          fxPool.spawnFromCue('volley_spark', {
            x: sim.ball.x,
            y: sim.ball.y,
            z: sim.ball.z,
            angle: ballSpeedAngle,
            speedMult: curSpeed,
          });
          if (curSpeed === 1 && hitStopCooldown <= 0) {
            hitStopRemaining = 0.038;
            hitStopCooldown = 0.24;
          }
        }
      }

      const revealKey =
        sim.director?.stage === 'reveal'
          ? `${sim.director.key}:${sim.director.outcome}`
          : '';
      if (revealKey && revealKey !== prevRevealTraumaKey) {
        prevRevealTraumaKey = revealKey;
        if (sim.director?.outcome === 'woodwork') {
          addCameraTrauma(cameraState, 0.82, curSpeed);
          if (curSpeed === 1 && hitStopCooldown <= 0) {
            hitStopRemaining = 0.048;
            hitStopCooldown = 0.28;
          }
        } else if (sim.director?.outcome === 'goal') {
          addCameraTrauma(cameraState, 0.95, curSpeed);
          if (curSpeed === 1 && hitStopCooldown <= 0) {
            hitStopRemaining = 0.052;
            hitStopCooldown = 0.30;
          }
        }
      } else if (!revealKey) {
        prevRevealTraumaKey = '';
      }
    };

    const drawDirectorBanners = (
      bctx: CanvasRenderingContext2D,
      viewW: number,
      viewH: number,
      padYTop: number,
      sim: PitchSimState,
      hClub: Club,
      aClub: Club,
      varLinePxX: number | null,
      varLineTopPxY: number,
      varLineBotPxY: number,
    ) => {
      const dirCue = sim.director;
      if (!dirCue) return;
      const patternLabel =
        ROUTE_BADGE_LABELS[dirCue.attackRoute] ||
        PATTERN_BADGE_LABELS[dirCue.pattern];
      const teamShort = dirCue.isHomeAttack ? hClub.shortName : aClub.shortName;

      if (dirCue.stage === 'reveal') {
        const t = Math.min(1, dirCue.stageTimer / Math.max(0.1, dirCue.stageDuration));
        const fadeAlpha = t < 0.82 ? 1 : Math.max(0, (1 - t) / 0.18);

        if (dirCue.outcome === 'goal') {
          bctx.save();
          bctx.globalAlpha = fadeAlpha;
          const bw = Math.min(viewW * 0.80, 320);
          const bh = dirCue.event.assistName ? 58 : 48;
          const bLeft = (viewW - bw) / 2;
          const bTop = (viewH - bh) / 2;

          bctx.fillStyle = 'rgba(11, 16, 24, 0.94)';
          bctx.strokeStyle = '#fbbf24';
          bctx.lineWidth = 1.8;
          bctx.beginPath();
          bctx.roundRect(bLeft, bTop, bw, bh, 10);
          bctx.fill();
          bctx.stroke();

          bctx.fillStyle = '#fbbf24';
          bctx.font = '800 12px system-ui, sans-serif';
          bctx.textAlign = 'center';
          bctx.textBaseline = 'middle';
          bctx.fillText(
            `GOAL · ${teamShort} ${dirCue.event.minute}' (${patternLabel})`,
            viewW / 2,
            bTop + 15,
          );

          bctx.fillStyle = '#ffffff';
          bctx.font = '800 13px system-ui, sans-serif';
          bctx.fillText(
            dirCue.event.scorerName ?? teamShort,
            viewW / 2,
            bTop + (dirCue.event.assistName ? 33 : 34),
          );

          if (dirCue.event.assistName) {
            bctx.fillStyle = '#94a3b8';
            bctx.font = '600 10px system-ui, sans-serif';
            bctx.fillText(`도움: ${dirCue.event.assistName}`, viewW / 2, bTop + 48);
          }
          bctx.restore();
        } else if (dirCue.outcome === 'var_offside') {
          if (t >= 0.25) {
            if (varLinePxX !== null) {
              bctx.save();
              bctx.globalAlpha = fadeAlpha * 0.9;
              bctx.strokeStyle = '#ef4444';
              bctx.lineWidth = 2;
              bctx.setLineDash([6, 4]);
              bctx.beginPath();
              bctx.moveTo(varLinePxX, varLineTopPxY);
              bctx.lineTo(varLinePxX, varLineBotPxY);
              bctx.stroke();
              bctx.restore();
            }

            bctx.save();
            bctx.globalAlpha = fadeAlpha;
            const bw = Math.min(viewW * 0.80, 320);
            const bh = 52;
            const bLeft = (viewW - bw) / 2;
            const bTop = (viewH - bh) / 2;

            bctx.fillStyle = 'rgba(20, 12, 34, 0.95)';
            bctx.strokeStyle = '#c084fc';
            bctx.lineWidth = 1.8;
            bctx.beginPath();
            bctx.roundRect(bLeft, bTop, bw, bh, 10);
            bctx.fill();
            bctx.stroke();

            bctx.fillStyle = '#e9d5ff';
            bctx.font = '800 11px system-ui, sans-serif';
            bctx.textAlign = 'center';
            bctx.textBaseline = 'middle';
            bctx.fillText(
              `VAR 판독 · ${teamShort} ${dirCue.event.minute}'`,
              viewW / 2,
              bTop + 16,
            );
            bctx.fillStyle = '#fb7185';
            bctx.font = '800 12px system-ui, sans-serif';
            bctx.fillText(
              `오프사이드 · ${dirCue.event.scorerName ?? teamShort} 득점 취소`,
              viewW / 2,
              bTop + 36,
            );
            bctx.restore();
          }
        } else {
          const pillText =
            dirCue.outcome === 'save'
              ? dirCue.pattern === 'penalty_kick'
                ? 'PK 슈퍼 세이브'
                : `슈퍼 세이브 · ${patternLabel}`
              : dirCue.outcome === 'woodwork'
                ? `골대 강타 · ${patternLabel}`
                : dirCue.outcome === 'blocked'
                  ? `수비 육탄 블록 · ${patternLabel}`
                  : dirCue.pattern === 'penalty_kick'
                    ? 'PK 실축'
                    : `간발의 빗나감 · ${patternLabel}`;
          const pillBorder =
            dirCue.outcome === 'save'
              ? '#38bdf8'
              : dirCue.outcome === 'woodwork'
                ? '#fb923c'
                : dirCue.outcome === 'blocked'
                  ? '#f59e0b'
                  : '#64748b';
          const pillColor =
            dirCue.outcome === 'save'
              ? '#bae6fd'
              : dirCue.outcome === 'woodwork'
                ? '#fed7aa'
                : dirCue.outcome === 'blocked'
                  ? '#fde68a'
                  : '#cbd5e1';

          bctx.save();
          bctx.globalAlpha = fadeAlpha;
          const bw = Math.min(viewW * 0.78, 270);
          const bh = 26;
          const bLeft = (viewW - bw) / 2;
          const bTop = padYTop + 7;
          bctx.fillStyle = 'rgba(11, 16, 24, 0.90)';
          bctx.strokeStyle = pillBorder;
          bctx.lineWidth = 1.4;
          bctx.beginPath();
          bctx.roundRect(bLeft, bTop, bw, bh, 999);
          bctx.fill();
          bctx.stroke();

          bctx.fillStyle = pillColor;
          bctx.font = '700 11px system-ui, sans-serif';
          bctx.textAlign = 'center';
          bctx.textBaseline = 'middle';
          bctx.fillText(pillText, viewW / 2, bTop + bh / 2 + 0.5);
          bctx.restore();
        }
      } else if (dirCue.stage === 'set_piece_setup' || dirCue.stage === 'shot_flight') {
        bctx.save();
        const bw = Math.min(viewW * 0.76, 250);
        const bh = 24;
        const bLeft = (viewW - bw) / 2;
        const bTop = padYTop + 7;
        bctx.fillStyle = 'rgba(11, 16, 24, 0.88)';
        bctx.strokeStyle =
          dirCue.stage === 'set_piece_setup'
            ? 'rgba(56, 189, 248, 0.72)'
            : 'rgba(251, 191, 36, 0.75)';
        bctx.lineWidth = 1.3;
        bctx.beginPath();
        bctx.roundRect(bLeft, bTop, bw, bh, 999);
        bctx.fill();
        bctx.stroke();

        bctx.fillStyle = dirCue.stage === 'set_piece_setup' ? '#bae6fd' : '#fef08a';
        bctx.font = '700 10.5px system-ui, sans-serif';
        bctx.textAlign = 'center';
        bctx.textBaseline = 'middle';
        bctx.fillText(`${teamShort} · ${patternLabel}`, viewW / 2, bTop + bh / 2 + 0.5);
        bctx.restore();
      }
    };

    const renderFrame = (now: number) => {
      animId = 0;
      const sim = simRef.current;
      if (!sim) {
        return;
      }

      if (activeLoopSession !== sessionKeyRef.current) {
        activeLoopSession = sessionKeyRef.current;
        lastNotifiedMin = -1;
        lastNotifiedHighlight = false;
        lastNotifiedHighlightMin = null;
        lastMetricsSig = '';
        lastMetricsEmitMs = 0;
        emittedReveals.clear();
        for (const preKey of sim.revealedEventKeys) {
          emittedReveals.add(preKey);
        }
        spriteCache.dispose();
        fxPool.clear();
        resetPitchCamera(
          cameraState,
          0.5,
          0.5,
          livePropsRef.current.speed,
          livePropsRef.current.viewMode === 'action_zoom' ? 'action_zoom' : 'wide_tv',
        );
        syncEdgeTrackersToSim(sim);
        dirty = true;
      }

      const rawDelta = Math.max(0, (now - lastTs) / 1000);
      lastTs = now;
      const frameDelta = Math.min(MAX_FRAME_DELTA, rawDelta);

      const {
        homeClub: hClub,
        awayClub: aClub,
        phase: curPhase,
        isFullTime: curFT,
        paused: curPaused,
        speed: curSpeed,
        finalTheme: curFinalTheme,
        viewMode: curViewMode,
      } = livePropsRef.current;

      if (curViewMode !== prevTrackedViewMode) {
        const wasPixel = isPixelBroadcastMode(prevTrackedViewMode);
        const nowPixel = isPixelBroadcastMode(curViewMode);
        prevTrackedViewMode = curViewMode;
        hitStopRemaining = 0;
        if (nowPixel && !wasPixel) {
          const bWorld = pitchNormToWorldNorm(sim.ball.x, sim.ball.y);
          resetPitchCamera(
            cameraState,
            bWorld.x,
            bWorld.y,
            curSpeed,
            curViewMode === 'action_zoom' ? 'action_zoom' : 'wide_tv',
          );
          fxPool.clear();
          syncEdgeTrackersToSim(sim);
        } else if (!nowPixel) {
          fxPool.clear();
          for (let s = 0; s < afterimageSlots.length; s += 1) {
            afterimageSlots[s].active = false;
          }
        }
      }

      if (curSpeed !== 1 || !isPixelBroadcastMode(curViewMode)) {
        hitStopRemaining = 0;
      }

      const isLiveRunning =
        (curPhase === 'first_half' || curPhase === 'second_half') &&
        !curFT &&
        !curPaused;

      if ((!isLiveRunning || sim.completed) && !dirty) {
        return;
      }
      dirty = false;

      if (isLiveRunning) {
        hitStopCooldown = Math.max(0, hitStopCooldown - frameDelta);
        oneTwoFlashTimer = Math.max(0, oneTwoFlashTimer - frameDelta);
        for (let s = 0; s < afterimageSlots.length; s += 1) {
          const slot = afterimageSlots[s];
          if (!slot.active) continue;
          slot.age += frameDelta;
          if (slot.age >= slot.ttl) {
            slot.active = false;
          }
        }
      }

      // Glenn Fiedler Fixed-Timestep Accumulator:
      // 1x / 2x / 4x multiplies ONLY time accumulation -> ZERO skipped physics ticks!
      // 1x skill/shot 0.86x slow-mo and render hit-stop scale only time accumulation without altering FIXED_DT.
      let revealedThisFrame = false;
      const inRenderHitStop =
        isPixelBroadcastMode(curViewMode) && curSpeed === 1 && hitStopRemaining > 0;
      if (isLiveRunning && !sim.completed && inRenderHitStop) {
        hitStopRemaining = Math.max(0, hitStopRemaining - frameDelta);
      } else if (isLiveRunning && !sim.completed) {
        const visualPaceMult =
          isPixelBroadcastMode(curViewMode) &&
          curSpeed === 1 &&
          Boolean(sim.activeSkillMove || sim.director?.stage === 'shot_flight')
            ? 0.86
            : 1.0;
        accumulatorRef.current += frameDelta * curSpeed * visualPaceMult;
        let safetySteps = 0;
        while (accumulatorRef.current >= FIXED_DT && !sim.completed && safetySteps < 20) {
          stepPitchSim(sim, FIXED_DT);
          accumulatorRef.current -= FIXED_DT;
          safetySteps += 1;

          if (isPixelBroadcastMode(curViewMode)) {
            processPixelEffectsAndTrauma(sim, FIXED_DT, curSpeed);
          }

          // Emit exact-frame event reveals (zero spoilers before impact, zero missed reveals)
          if (sim.director && sim.director.revealed && !emittedReveals.has(sim.director.key)) {
            emittedReveals.add(sim.director.key);
            revealedThisFrame = true;
            callbacksRef.current.onEventReveal?.(sim.director.key);
          }
          if (sim.revealedEventKeys.size > emittedReveals.size) {
            for (const rKey of sim.revealedEventKeys) {
              if (!emittedReveals.has(rKey)) {
                emittedReveals.add(rKey);
                revealedThisFrame = true;
                callbacksRef.current.onEventReveal?.(rKey);
              }
            }
          }
        }
        if (sim.completed) {
          accumulatorRef.current = 0;
        }
      }

      // Discrete React notifications (never 60fps!)
      const intMin = Math.min(sim.endMinute, Math.floor(sim.matchMinuteFloat));
      if (intMin !== lastNotifiedMin) {
        lastNotifiedMin = intMin;
        callbacksRef.current.onMinuteChange?.(intMin);
      }

      const highlightActive = Boolean(
        sim.director || (sim.matchMinuteFloat >= sim.endMinute && !sim.completed),
      );
      const activeEventMin = sim.director ? sim.director.event.minute : null;
      if (
        highlightActive !== lastNotifiedHighlight ||
        activeEventMin !== lastNotifiedHighlightMin
      ) {
        lastNotifiedHighlight = highlightActive;
        lastNotifiedHighlightMin = activeEventMin;
        callbacksRef.current.onHighlightActiveChange?.(highlightActive, activeEventMin);
      }

      // Emit real-time 2D-synced match stats only when values change (throttled ≤2Hz, immediate on reveal/completion)
      const lm = sim.liveMetrics;
      const metricsSig = `${lm.homePossession}|${lm.homeShots}|${lm.awayShots}|${lm.homeShotsOnTarget}|${lm.awayShotsOnTarget}|${lm.homeSaves}|${lm.awaySaves}|${lm.homeXg.toFixed(2)}|${lm.awayXg.toFixed(2)}`;
      if (
        metricsSig !== lastMetricsSig &&
        (revealedThisFrame || sim.completed || now - lastMetricsEmitMs >= 450)
      ) {
        lastMetricsSig = metricsSig;
        lastMetricsEmitMs = now;
        callbacksRef.current.onLiveMetricsChange?.({ ...lm });
      }

      const resolvedPhase = resolveDisplayPhaseLabel(sim);
      if (
        resolvedPhase.label !== lastBadgeLabel ||
        sim.tacticalLabelTeamIsHome !== lastBadgeHome
      ) {
        lastBadgeLabel = resolvedPhase.label;
        lastBadgeHome = sim.tacticalLabelTeamIsHome;
        setPhaseBadge({
          label: resolvedPhase.label,
          isHome: sim.tacticalLabelTeamIsHome,
          isRoleHighlight: resolvedPhase.isRoleHighlight,
        });
      }

      if (sim.completed && lastCompletedSession !== sessionKeyRef.current) {
        lastCompletedSession = sessionKeyRef.current;
        callbacksRef.current.onLiveMetricsChange?.({ ...sim.liveMetrics });
        callbacksRef.current.onHalfComplete?.();
      }

      // Interpolation alpha for silky rendering at any display refresh rate
      const alpha = isLiveRunning && !sim.completed
        ? Math.max(0, Math.min(1, accumulatorRef.current / FIXED_DT))
        : 1;

      // Team kit contrast guard (cached per club color signature)
      const nextKitSig = `${hClub.primaryColor}|${hClub.secondaryColor ?? ''}|${aClub.primaryColor}|${aClub.secondaryColor ?? ''}`;
      if (kitSig !== nextKitSig) {
        kitSig = nextKitSig;
        const kitsClash = colorDistance(hClub.primaryColor, aClub.primaryColor) < 85;
        const homeFill = hClub.primaryColor;
        const homeStroke = hClub.secondaryColor || '#ffffff';
        const awayFill = kitsClash
          ? aClub.secondaryColor &&
            colorDistance(hClub.primaryColor, aClub.secondaryColor) > 85
            ? aClub.secondaryColor
            : '#f8fafc'
          : aClub.primaryColor;
        const awayStroke = kitsClash
          ? aClub.primaryColor
          : aClub.secondaryColor || '#0f172a';
        cachedKitColors = {
          homeFill,
          homeStroke,
          homeText: getContrastText(homeFill),
          awayFill,
          awayStroke,
          awayText: getContrastText(awayFill),
        };
      }
      const { homeFill, homeStroke, homeText, awayFill, awayStroke, awayText } =
        cachedKitColors;

      const inShotFlight = sim.director?.stage === 'shot_flight';
      const bx = lerp(sim.ball.prevX, sim.ball.x, alpha);
      const by = lerp(sim.ball.prevY, sim.ball.y, alpha);
      const bz = lerp(sim.ball.prevZ, sim.ball.z, alpha);

      if (isPixelBroadcastMode(curViewMode)) {
        // ====================================================================
        // TV BROADCAST PIXEL VIEW (World Pass + Screen-Space HUD Pass)
        // ====================================================================
        ctx.imageSmoothingEnabled = false;

        if (curSpeed !== 4) {
          fxPool.step(isLiveRunning ? frameDelta : 0);
        }

        const ballWorldTarget = pitchNormToWorldNorm(bx, by);
        let framingPitchX: number | null = null;
        let framingPitchY: number | null = null;
        if (sim.director?.stage === 'set_piece_setup') {
          if (sim.director.setPieceSpot) {
            const spDist = Math.hypot(
              bx - sim.director.setPieceSpot.x,
              by - sim.director.setPieceSpot.y,
            );
            if (spDist > 0.05) {
              framingPitchX = sim.director.setPieceSpot.x;
              framingPitchY = sim.director.setPieceSpot.y;
            } else {
              framingPitchX = sim.director.isHomeAttack ? 0.96 : 0.04;
              framingPitchY = 0.5;
            }
          } else {
            framingPitchX = sim.director.isHomeAttack ? 0.96 : 0.04;
            framingPitchY = 0.5;
          }
        } else if (sim.director?.stage === 'shot_flight') {
          framingPitchX = sim.director.shotEnd.x;
          framingPitchY = sim.director.shotEnd.y;
        }
        const framingWorld =
          framingPitchX !== null && framingPitchY !== null
            ? pitchNormToWorldNorm(framingPitchX, framingPitchY)
            : null;
        const isBoxAction = Boolean(
          sim.activeSkillMove ||
            (sim.director &&
              (sim.director.stage === 'set_piece_setup' ||
                sim.director.stage === 'shot_flight')) ||
            ((sim.ball.x <= 0.18 || sim.ball.x >= 0.82) &&
              sim.ball.y >= 0.18 &&
              sim.ball.y <= 0.82),
        );

        stepPitchCamera(cameraState, {
          targetX: ballWorldTarget.x,
          targetY: ballWorldTarget.y,
          velX: sim.ball.vx * (PITCH_WORLD_TURF_W / PITCH_WORLD_W),
          velY: sim.ball.vy * (PITCH_WORLD_TURF_H / PITCH_WORLD_H),
          frameDelta: isLiveRunning ? frameDelta : 0,
          viewW: width,
          viewH: height,
          speedMult: curSpeed,
          flightType: sim.ball.flightType,
          cameraMode: curViewMode === 'action_zoom' ? 'action_zoom' : 'wide_tv',
          isBoxAction,
          framingAnchorX: framingWorld ? framingWorld.x : null,
          framingAnchorY: framingWorld ? framingWorld.y : null,
        });

        const proj = computeCameraProjection(cameraState, width, height);

        // Pass 1: World Pass (isometric pixel density + integer coordinate snap)
        ctx.fillStyle =
          curFinalTheme === 'ucl_final'
            ? '#081224'
            : curFinalTheme === 'cup_final'
              ? '#0c1219'
              : '#0a1512';
        ctx.fillRect(0, 0, width, height);

        const worldPitchBuf = ensureWorldPitchBuffer(curFinalTheme);
        if (worldPitchBuf) {
          ctx.drawImage(
            worldPitchBuf,
            Math.round(proj.originWorldX),
            Math.round(proj.originWorldY),
            Math.round(PITCH_WORLD_W * proj.pixelScale),
            Math.round(PITCH_WORLD_H * proj.pixelScale),
          );
        }

        drawPixelGoalNets(ctx, proj, sim.goalRipple);

        if (sim.pitchFlashAlpha > 0.01) {
          const tl = proj.pitchToScreen(0, 0);
          const br = proj.pitchToScreen(1, 1);
          ctx.fillStyle = `rgba(251, 191, 36, ${sim.pitchFlashAlpha})`;
          ctx.fillRect(
            Math.round(tl.x),
            Math.round(tl.y),
            Math.round(br.x - tl.x),
            Math.round(br.y - tl.y),
          );
        }

        for (const ind of sim.runIndicators) {
          const p0 = proj.pitchToScreen(ind.from.x, ind.from.y);
          const p1 = proj.pitchToScreen(ind.to.x, ind.to.y);
          const angle = Math.atan2(p1.y - p0.y, p1.x - p0.x);
          ctx.save();
          ctx.strokeStyle = ind.color;
          ctx.globalAlpha = ind.alpha * 0.75;
          ctx.lineWidth = (ind.isThirdMan ? 1.7 : 1.25) * proj.pixelScale;
          ctx.setLineDash([4 * proj.pixelScale, 4 * proj.pixelScale]);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(
            p1.x - Math.cos(angle - 0.5) * 5.5 * proj.pixelScale,
            p1.y - Math.sin(angle - 0.5) * 5.5 * proj.pixelScale,
          );
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(
            p1.x - Math.cos(angle + 0.5) * 5.5 * proj.pixelScale,
            p1.y - Math.sin(angle + 0.5) * 5.5 * proj.pixelScale,
          );
          ctx.stroke();
          ctx.restore();
        }

        if (sim.passArc && sim.passArc.alpha > 0.03) {
          const p0 = proj.pitchToScreen(sim.passArc.p0.x, sim.passArc.p0.y);
          const p1 = proj.pitchToScreen(sim.passArc.p1.x, sim.passArc.p1.y);
          const p2 = proj.pitchToScreen(sim.passArc.p2.x, sim.passArc.p2.y);
          ctx.save();
          ctx.strokeStyle = sim.passArc.color;
          ctx.globalAlpha = sim.passArc.alpha;
          ctx.lineWidth = 1.6 * proj.pixelScale;
          ctx.setLineDash([5 * proj.pixelScale, 4 * proj.pixelScale]);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
          ctx.stroke();
          ctx.restore();
        }

        if (sim.impactRing && sim.impactRing.alpha > 0.02) {
          const ip = proj.pitchToScreen(sim.impactRing.x, sim.impactRing.y);
          ctx.save();
          ctx.strokeStyle = sim.impactRing.color;
          ctx.globalAlpha = sim.impactRing.alpha;
          ctx.lineWidth = 2.0 * proj.pixelScale;
          ctx.beginPath();
          ctx.ellipse(
            Math.round(ip.x),
            Math.round(ip.y),
            (8 + (1 - sim.impactRing.alpha) * 14) * proj.pixelScale,
            (4 + (1 - sim.impactRing.alpha) * 7) * proj.pixelScale,
            0,
            0,
            Math.PI * 2,
          );
          ctx.stroke();
          ctx.restore();
        }

        const drawWorldManMarkLink = (
          markingHome: boolean,
          manMark: { markerPlayerId: string; targetPlayerId: string } | null | undefined,
        ) => {
          if (!manMark) return;
          const markers = markingHome ? sim.homeAgents : sim.awayAgents;
          const targets = markingHome ? sim.awayAgents : sim.homeAgents;
          const mAgent = markers.find(
            (a) => a.profile.playerId === manMark.markerPlayerId,
          );
          const tAgent = targets.find(
            (a) => a.profile.playerId === manMark.targetPlayerId,
          );
          if (!mAgent || !tAgent) return;
          const mp = proj.pitchToScreen(
            lerp(mAgent.prevX, mAgent.x, alpha),
            lerp(mAgent.prevY, mAgent.y, alpha),
          );
          const tp = proj.pitchToScreen(
            lerp(tAgent.prevX, tAgent.x, alpha),
            lerp(tAgent.prevY, tAgent.y, alpha),
          );
          ctx.save();
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.48)';
          ctx.lineWidth = 1.3 * proj.pixelScale;
          ctx.setLineDash([4 * proj.pixelScale, 3 * proj.pixelScale]);
          ctx.beginPath();
          ctx.moveTo(mp.x, mp.y);
          ctx.lineTo(tp.x, tp.y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
          ctx.beginPath();
          ctx.ellipse(
            Math.round(tp.x),
            Math.round(tp.y),
            10 * proj.pixelScale,
            5 * proj.pixelScale,
            0,
            0,
            Math.PI * 2,
          );
          ctx.stroke();
          ctx.restore();
        };
        drawWorldManMarkLink(true, sim.homeDoctrine.manMark);
        drawWorldManMarkLink(false, sim.awayDoctrine.manMark);

        // Emerald 2-on-1 wall-pass tactical link & runner chevron
        if (curSpeed !== 4 && oneTwoFlashTimer > 0) {
          const frac12 = Math.min(1, oneTwoFlashTimer / 0.52);
          const wf0 = proj.pitchToScreen(oneTwoFlashFrom.x, oneTwoFlashFrom.y);
          const wf1 = proj.pitchToScreen(oneTwoFlashTo.x, oneTwoFlashTo.y);
          ctx.save();
          ctx.globalAlpha = frac12 * 0.85;
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = Math.max(1.5, 2.2 * proj.pixelScale);
          ctx.setLineDash([5 * proj.pixelScale, 3 * proj.pixelScale]);
          ctx.beginPath();
          ctx.moveTo(wf0.x, wf0.y);
          ctx.lineTo(wf1.x, wf1.y);
          ctx.stroke();
          if (sim.oneTwoWall.active) {
            const retP = proj.pitchToScreen(
              sim.oneTwoWall.returnTargetX,
              sim.oneTwoWall.returnTargetY,
            );
            const rAng = Math.atan2(retP.y - wf0.y, retP.x - wf0.x);
            ctx.strokeStyle = '#a7f3d0';
            ctx.beginPath();
            ctx.moveTo(wf0.x, wf0.y);
            ctx.lineTo(retP.x, retP.y);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(retP.x, retP.y);
            ctx.lineTo(
              retP.x - Math.cos(rAng - 0.5) * 6 * proj.pixelScale,
              retP.y - Math.sin(rAng - 0.5) * 6 * proj.pixelScale,
            );
            ctx.moveTo(retP.x, retP.y);
            ctx.lineTo(
              retP.x - Math.cos(rAng + 0.5) * 6 * proj.pixelScale,
              retP.y - Math.sin(rAng + 0.5) * 6 * proj.pixelScale,
            );
            ctx.stroke();
          }
          ctx.restore();
        }

        // Golden La Pausa tempo-freeze pulsing ground rings
        if (
          curSpeed !== 4 &&
          sim.laPausaActive &&
          sim.ball.ownerTeamIsHome !== null &&
          sim.ball.ownerIdx !== null
        ) {
          const pCarrier = (sim.ball.ownerTeamIsHome ? sim.homeAgents : sim.awayAgents)[
            sim.ball.ownerIdx
          ];
          if (pCarrier) {
            const pPos = proj.pitchToScreen(
              lerp(pCarrier.prevX, pCarrier.x, alpha),
              lerp(pCarrier.prevY, pCarrier.y, alpha),
            );
            const phaseA = (sim.simTime * 2.1) % 1;
            const phaseB = (phaseA + 0.5) % 1;
            ctx.save();
            for (const ph of [phaseA, phaseB]) {
              const rxGold = (8 + ph * 16) * proj.pixelScale;
              const ryGold = rxGold * 0.48;
              ctx.globalAlpha = (1 - ph) * 0.72;
              ctx.strokeStyle = ph < 0.5 ? '#fde047' : '#f59e0b';
              ctx.lineWidth = Math.max(1.2, 1.8 * proj.pixelScale);
              ctx.beginPath();
              ctx.ellipse(Math.round(pPos.x), Math.round(pPos.y), rxGold, ryGold, 0, 0, Math.PI * 2);
              ctx.stroke();
            }
            ctx.restore();
          }
        }

        // Subtle tactical run arrows ONLY for focal points & explicit role-assigned players
        if (curSpeed !== 4) {
          ctx.save();
          for (const teamAgs of [sim.homeAgents, sim.awayAgents]) {
            for (let ri = 1; ri < teamAgs.length; ri += 1) {
              const ag = teamAgs[ri];
              if (!ag.profile.isFocalPoint && !ag.profile.assignedRole) continue;
              if (
                ag.offBallIntent !== 'overlap_run' &&
                ag.offBallIntent !== 'underlap_run' &&
                ag.offBallIntent !== 'late_box_crash' &&
                ag.offBallIntent !== 'lavolpiana_drop' &&
                ag.offBallIntent !== 'dummy_run'
              ) {
                continue;
              }
              const rDist = Math.hypot(ag.targetX - ag.x, ag.targetY - ag.y);
              if (rDist <= 0.05) continue;
              const ax = lerp(ag.prevX, ag.x, alpha);
              const ay = lerp(ag.prevY, ag.y, alpha);
              const sp0 = proj.pitchToScreen(ax, ay);
              const capT = Math.min(1, 0.14 / rDist);
              const sp1 = proj.pitchToScreen(
                lerp(ax, ag.targetX, capT),
                lerp(ay, ag.targetY, capT),
              );
              const rAng = Math.atan2(sp1.y - sp0.y, sp1.x - sp0.x);
              ctx.globalAlpha = 0.36;
              ctx.strokeStyle = ag.profile.isFocalPoint ? '#fbbf24' : '#38bdf8';
              ctx.lineWidth = Math.max(1, 1.25 * proj.pixelScale);
              ctx.setLineDash([3 * proj.pixelScale, 3 * proj.pixelScale]);
              ctx.beginPath();
              ctx.moveTo(sp0.x, sp0.y);
              ctx.lineTo(sp1.x, sp1.y);
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.beginPath();
              ctx.moveTo(sp1.x, sp1.y);
              ctx.lineTo(
                sp1.x - Math.cos(rAng - 0.52) * 4.5 * proj.pixelScale,
                sp1.y - Math.sin(rAng - 0.52) * 4.5 * proj.pixelScale,
              );
              ctx.moveTo(sp1.x, sp1.y);
              ctx.lineTo(
                sp1.x - Math.cos(rAng + 0.52) * 4.5 * proj.pixelScale,
                sp1.y - Math.sin(rAng + 0.52) * 4.5 * proj.pixelScale,
              );
              ctx.stroke();
            }
          }
          ctx.restore();
        }

        // World-space high-contrast 1v1 skill move VFX
        if (curSpeed !== 4 && sim.activeSkillMove) {
          const sk = sim.activeSkillMove;
          const skActor = (sk.isHome ? sim.homeAgents : sim.awayAgents)[sk.actorIdx];
          if (skActor) {
            const pNow = proj.pitchToScreen(
              lerp(skActor.prevX, skActor.x, alpha),
              lerp(skActor.prevY, skActor.y, alpha),
            );
            const pStart = proj.pitchToScreen(sk.startX, sk.startY);
            ctx.save();
            if (sk.id === 'marseille_turn' || sk.id === 'cruyff_turn') {
              const rot = sk.progress * Math.PI * 3.5;
              const rxV = 12 * proj.pixelScale;
              const ryV = 6 * proj.pixelScale;
              ctx.strokeStyle = '#fbbf24';
              ctx.lineWidth = Math.max(1.5, 2.0 * proj.pixelScale);
              ctx.globalAlpha = 0.88;
              ctx.beginPath();
              ctx.ellipse(pNow.x, pNow.y, rxV, ryV, 0, rot, rot + Math.PI * 1.25);
              ctx.stroke();
              ctx.strokeStyle = '#38bdf8';
              ctx.beginPath();
              ctx.ellipse(pNow.x, pNow.y, rxV * 0.72, ryV * 0.72, 0, rot + Math.PI, rot + Math.PI * 2.15);
              ctx.stroke();
            } else if (sk.id === 'sombrero_flick') {
              ctx.strokeStyle = '#f8fafc';
              ctx.lineWidth = Math.max(1.4, 1.8 * proj.pixelScale);
              ctx.globalAlpha = 0.84;
              const ctrlP = {
                x: (pStart.x + pNow.x) * 0.5,
                y: Math.min(pStart.y, pNow.y) - 20 * proj.pixelScale,
              };
              ctx.beginPath();
              ctx.moveTo(pStart.x, pStart.y);
              ctx.quadraticCurveTo(ctrlP.x, ctrlP.y, pNow.x, pNow.y);
              ctx.stroke();
            } else if (sk.id === 'nutmeg_poke') {
              const skAng = Math.atan2(pNow.y - pStart.y, pNow.x - pStart.x);
              const tipX = pNow.x + Math.cos(skAng) * 18 * proj.pixelScale;
              const tipY = pNow.y + Math.sin(skAng) * 18 * proj.pixelScale;
              ctx.strokeStyle = '#fef08a';
              ctx.lineWidth = Math.max(1.6, 2.4 * proj.pixelScale);
              ctx.globalAlpha = 0.92;
              ctx.beginPath();
              ctx.moveTo(pStart.x, pStart.y);
              ctx.lineTo(tipX, tipY);
              ctx.stroke();
            } else {
              // elastico / phantom_dribble / stepover_burst / body_feint_drop S-ribbon
              const midX = (pStart.x + pNow.x) * 0.5;
              const midY = (pStart.y + pNow.y) * 0.5;
              const bend = sk.lateralSign * 10 * proj.pixelScale;
              ctx.strokeStyle = '#38bdf8';
              ctx.lineWidth = Math.max(1.6, 2.2 * proj.pixelScale);
              ctx.globalAlpha = 0.85;
              ctx.beginPath();
              ctx.moveTo(pStart.x, pStart.y);
              ctx.quadraticCurveTo(midX, midY + bend, pNow.x, pNow.y);
              ctx.stroke();
              ctx.strokeStyle = 'rgba(248, 250, 252, 0.8)';
              ctx.lineWidth = Math.max(1, 1.1 * proj.pixelScale);
              ctx.beginPath();
              ctx.moveTo(pStart.x, pStart.y);
              ctx.quadraticCurveTo(midX, midY - bend * 0.45, pNow.x, pNow.y);
              ctx.stroke();
            }
            ctx.restore();
          }
        }

        // Tinted sprite silhouette afterimage ghosts behind players
        if (curSpeed !== 4) {
          let hasActiveGhost = false;
          for (let gi = 0; gi < afterimageSlots.length; gi += 1) {
            if (afterimageSlots[gi].active && afterimageSlots[gi].entry?.canvas) {
              hasActiveGhost = true;
              break;
            }
          }
          if (hasActiveGhost) {
            if (!tintScratchCanvas) {
              tintScratchCanvas = document.createElement('canvas');
              tintScratchCanvas.width = PITCH_SPRITE_CELL_W;
              tintScratchCanvas.height = PITCH_SPRITE_CELL_H;
            }
            const tctx = tintScratchCanvas.getContext('2d');
            if (tctx) {
              const ghostScale = proj.pixelScale * PLAYER_SPRITE_SCALE_MULT;
              const dw = Math.round(PITCH_SPRITE_CELL_W * ghostScale);
              const dh = Math.round(PITCH_SPRITE_CELL_H * ghostScale);
              ctx.save();
              ctx.imageSmoothingEnabled = false;
              for (let gi = 0; gi < afterimageSlots.length; gi += 1) {
                const slot = afterimageSlots[gi];
                if (!slot.active || !slot.entry?.canvas) continue;
                const lifeFrac = Math.max(0, 1 - slot.age / Math.max(0.01, slot.ttl));
                if (lifeFrac <= 0.02) continue;

                tctx.imageSmoothingEnabled = false;
                tctx.globalCompositeOperation = 'source-over';
                tctx.clearRect(0, 0, PITCH_SPRITE_CELL_W, PITCH_SPRITE_CELL_H);
                tctx.drawImage(
                  slot.entry.canvas as unknown as CanvasImageSource,
                  slot.frameIndex * PITCH_SPRITE_CELL_W,
                  slot.row * PITCH_SPRITE_CELL_H,
                  PITCH_SPRITE_CELL_W,
                  PITCH_SPRITE_CELL_H,
                  0,
                  0,
                  PITCH_SPRITE_CELL_W,
                  PITCH_SPRITE_CELL_H,
                );
                tctx.globalCompositeOperation = 'source-in';
                tctx.fillStyle = slot.tintColor;
                tctx.fillRect(0, 0, PITCH_SPRITE_CELL_W, PITCH_SPRITE_CELL_H);
                tctx.globalCompositeOperation = 'source-over';

                const gp = proj.pitchToScreen(slot.x, slot.y);
                const gdx = Math.round(gp.x - PITCH_SPRITE_CENTER_X * ghostScale);
                const gdy = Math.round(gp.y - PITCH_SPRITE_FOOT_Y * ghostScale);
                ctx.globalAlpha = lifeFrac * (curSpeed === 2 ? 0.28 : 0.46);
                ctx.drawImage(tintScratchCanvas, 0, 0, PITCH_SPRITE_CELL_W, PITCH_SPRITE_CELL_H, gdx, gdy, dw, dh);
              }
              ctx.restore();
            }
          }
        }

        // Y-Sorting (22 players + ground-Y ball ascending)
        for (let i = 0; i < 11; i += 1) {
          const ha = sim.homeAgents[i];
          const hSlot = ySortBuffer[i];
          hSlot.kind = 'agent';
          hSlot.isHome = true;
          hSlot.idx = i;
          hSlot.ix = lerp(ha.prevX, ha.x, alpha);
          hSlot.iy = lerp(ha.prevY, ha.y, alpha);
          hSlot.sortY = hSlot.iy;

          const aa = sim.awayAgents[i];
          const aSlot = ySortBuffer[11 + i];
          aSlot.kind = 'agent';
          aSlot.isHome = false;
          aSlot.idx = i;
          aSlot.ix = lerp(aa.prevX, aa.x, alpha);
          aSlot.iy = lerp(aa.prevY, aa.y, alpha);
          aSlot.sortY = aSlot.iy;
        }
        const ballSlot = ySortBuffer[22];
        ballSlot.kind = 'ball';
        ballSlot.ix = bx;
        ballSlot.iy = by;
        ballSlot.sortY = by;

        ySortBuffer.sort((a, b) => a.sortY - b.sortY);

        let carrierScreenX = -9999;
        let carrierScreenY = -9999;
        if (sim.ball.ownerTeamIsHome !== null && sim.ball.ownerIdx !== null) {
          const cAgents = sim.ball.ownerTeamIsHome ? sim.homeAgents : sim.awayAgents;
          const cAgent = cAgents[sim.ball.ownerIdx];
          if (cAgent) {
            const cp = proj.pitchToScreen(
              lerp(cAgent.prevX, cAgent.x, alpha),
              lerp(cAgent.prevY, cAgent.y, alpha),
            );
            carrierScreenX = cp.x;
            carrierScreenY = cp.y;
          }
        }

        const isCompactView = width < 480;
        const radarW = isCompactView ? 104 : 148;
        const radarH = isCompactView ? 42 : 56;
        const radarReserveH = radarH + 10;
        const drawMiniPlayerTag = (
          label: string,
          fx: number,
          fy: number,
          isFocal: boolean,
        ) => {
          const tx = Math.round(fx);
          const ty = Math.round(fy + Math.max(8, 7.5 * proj.pixelScale));
          const inCenterRadar =
            Math.abs(tx - width * 0.5) < radarW * 0.5 + 16 &&
            ty > height - radarH - 18;
          if (tx < 24 || tx > width - 24 || ty < 22 || ty > height - 16 || inCenterRadar) {
            return;
          }
          ctx.save();
          ctx.font = '700 9px system-ui, sans-serif';
          const shortName = label.length > 9 ? `${label.slice(0, 8)}…` : label;
          const tw = ctx.measureText(shortName).width + 8;
          ctx.fillStyle = isFocal ? 'rgba(18, 14, 6, 0.88)' : 'rgba(9, 13, 22, 0.80)';
          ctx.strokeStyle = isFocal
            ? 'rgba(251, 191, 36, 0.92)'
            : 'rgba(148, 163, 184, 0.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(Math.round(tx - tw / 2), ty, Math.round(tw), 13, 3);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = isFocal ? '#fef08a' : '#f8fafc';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(shortName, tx, ty + 6.5);
          ctx.restore();
        };

        const footRingRadiusPx = Math.max(6, 10.5 * proj.pixelScale);
        const agentSpriteScale = proj.pixelScale * PLAYER_SPRITE_SCALE_MULT;

        for (let sIdx = 0; sIdx < ySortBuffer.length; sIdx += 1) {
          const item = ySortBuffer[sIdx];
          if (item.kind === 'agent') {
            const agent = (item.isHome ? sim.homeAgents : sim.awayAgents)[item.idx];
            const isGk = item.idx === 0;
            const isCarrier =
              sim.ball.ownerTeamIsHome === item.isHome &&
              sim.ball.ownerIdx === item.idx;
            const sp = proj.pitchToScreen(item.ix, item.iy);
            const footX = Math.round(sp.x);
            const footY = Math.round(sp.y);
            const teamPrimary = item.isHome ? homeFill : awayFill;
            const teamSecondary = item.isHome ? homeStroke : awayStroke;

            drawPitchFootIndicator(ctx, {
              x: footX,
              y: footY,
              radiusPx: footRingRadiusPx,
              teamColor: teamPrimary,
              isGk,
              isFocalPoint: agent.profile.isFocalPoint,
              isCarrier,
              facingAngle: agent.facingAngle,
              staminaPct: agent.staminaPct,
              pulsePhase: sim.simTime,
            });

            const entry = spriteCache.getOrBake({
              playerId: agent.profile.playerId,
              kitPrimary: teamPrimary,
              kitSecondary: teamSecondary,
              isGk,
              player: resolvePlayerObj(agent.profile.playerId),
            });
            const resolvedFrame = resolveAgentSpriteFrame(agent, curSpeed);
            drawBakedPitchSpriteFrame(
              ctx,
              entry,
              resolvedFrame.frameIndex,
              resolvedFrame.row,
              footX,
              footY,
              agentSpriteScale,
            );

            // Overhead ★ badge for focal points + compact role pill (strictly role/focal players only)
            const headBadgeY = Math.round(footY - 35 * agentSpriteScale);
            if (
              curSpeed !== 4 &&
              !isGk &&
              (agent.profile.isFocalPoint || agent.profile.assignedRole) &&
              headBadgeY > 12
            ) {
              const showFocalStar = agent.profile.isFocalPoint;
              const roleCode = agent.profile.assignedRole
                ? PITCH_ROLE_MICRO_LABELS[agent.profile.assignedRole]
                : null;
              const badgeText =
                showFocalStar && roleCode
                  ? `★ ${roleCode}`
                  : showFocalStar
                    ? '★'
                    : roleCode ?? '';
              if (badgeText) {
                ctx.save();
                ctx.font = showFocalStar
                  ? '800 9px system-ui, sans-serif'
                  : '700 8.5px system-ui, sans-serif';
                const bw = Math.round(ctx.measureText(badgeText).width + 7);
                const bh = 12;
                const bxBadge = Math.round(footX - bw * 0.5);
                const byBadge = headBadgeY - bh;
                ctx.fillStyle = showFocalStar
                  ? 'rgba(24, 17, 4, 0.86)'
                  : 'rgba(9, 13, 22, 0.78)';
                ctx.strokeStyle = showFocalStar
                  ? 'rgba(251, 191, 36, 0.92)'
                  : 'rgba(56, 189, 248, 0.65)';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.roundRect(bxBadge, byBadge, bw, bh, 3);
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = showFocalStar ? '#fef08a' : '#bae6fd';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(badgeText, footX, byBadge + bh * 0.5 + 0.3);
                ctx.restore();
              }
            }

            if (isCarrier) {
              drawMiniPlayerTag(
                agent.profile.name,
                footX,
                footY,
                agent.profile.isFocalPoint,
              );
            } else if (
              curSpeed !== 4 &&
              !isGk &&
              agent.profile.isFocalPoint &&
              Math.hypot(footX - carrierScreenX, footY - carrierScreenY) >= 56
            ) {
              drawMiniPlayerTag(agent.profile.name, footX, footY, true);
            }
          } else {
            // 2.5D Pixel Football + Style Comet Trail + Detached Ground Shadow
            const bp = proj.pitchToScreen(bx, by);
            const liftPx = bz * 28 * proj.pixelScale;

            if (curSpeed !== 4 && sim.ball.ownerIdx === null && sim.ball.trail.length >= 2) {
              ctx.save();
              const pts = sim.ball.trail;
              const style = sim.ball.shotStyle;

              if (style === 'power_drive' || style === 'low_driven') {
                for (let i = 1; i < pts.length; i += 1) {
                  const prevPt = pts[i - 1];
                  const curPt = pts[i];
                  if (Math.hypot(curPt.x - prevPt.x, curPt.y - prevPt.y) > 0.14) continue;
                  const p0 = proj.pitchToScreen(prevPt.x, prevPt.y);
                  const p1 = proj.pitchToScreen(curPt.x, curPt.y);
                  const y0 = p0.y - prevPt.z * 28 * proj.pixelScale;
                  const y1 = p1.y - curPt.z * 28 * proj.pixelScale;
                  const frac = i / pts.length;
                  ctx.strokeStyle = `rgba(249, 115, 22, ${(frac * 0.78).toFixed(2)})`;
                  ctx.lineWidth = Math.max(1.5, (1.8 + frac * 2.6) * proj.pixelScale);
                  ctx.beginPath();
                  ctx.moveTo(p0.x, y0);
                  ctx.lineTo(p1.x, y1);
                  ctx.stroke();

                  ctx.strokeStyle = `rgba(255, 255, 255, ${(frac * 0.85).toFixed(2)})`;
                  ctx.lineWidth = Math.max(1, frac * 1.6 * proj.pixelScale);
                  ctx.beginPath();
                  ctx.moveTo(p0.x, y0);
                  ctx.lineTo(p1.x, y1);
                  ctx.stroke();
                }
              } else if (style === 'finesse_curler' || style === 'trivela_curler') {
                const primaryRgb = style === 'trivela_curler' ? '251, 191, 36' : '56, 189, 248';
                const secondaryRgb = style === 'trivela_curler' ? '56, 189, 248' : '251, 191, 36';
                for (let i = 1; i < pts.length; i += 1) {
                  const prevPt = pts[i - 1];
                  const curPt = pts[i];
                  if (Math.hypot(curPt.x - prevPt.x, curPt.y - prevPt.y) > 0.14) continue;
                  const p0 = proj.pitchToScreen(prevPt.x, prevPt.y);
                  const p1 = proj.pitchToScreen(curPt.x, curPt.y);
                  const y0 = p0.y - prevPt.z * 28 * proj.pixelScale;
                  const y1 = p1.y - curPt.z * 28 * proj.pixelScale;
                  const frac = i / pts.length;
                  const segAng = Math.atan2(y1 - y0, p1.x - p0.x);
                  const offX = -Math.sin(segAng) * 2.2 * proj.pixelScale;
                  const offY = Math.cos(segAng) * 2.2 * proj.pixelScale;

                  ctx.strokeStyle = `rgba(${primaryRgb}, ${(frac * 0.82).toFixed(2)})`;
                  ctx.lineWidth = Math.max(1.2, (1.4 + frac * 1.6) * proj.pixelScale);
                  ctx.beginPath();
                  ctx.moveTo(p0.x, y0);
                  ctx.lineTo(p1.x, y1);
                  ctx.stroke();

                  ctx.strokeStyle = `rgba(${secondaryRgb}, ${(frac * 0.65).toFixed(2)})`;
                  ctx.lineWidth = Math.max(1, 1.1 * proj.pixelScale);
                  ctx.beginPath();
                  ctx.moveTo(p0.x + offX, y0 + offY);
                  ctx.lineTo(p1.x + offX, y1 + offY);
                  ctx.stroke();
                }
              } else if (style === 'knuckleball') {
                for (let i = 1; i < pts.length; i += 1) {
                  const prevPt = pts[i - 1];
                  const curPt = pts[i];
                  if (Math.hypot(curPt.x - prevPt.x, curPt.y - prevPt.y) > 0.14) continue;
                  const p0 = proj.pitchToScreen(prevPt.x, prevPt.y);
                  const p1 = proj.pitchToScreen(curPt.x, curPt.y);
                  const y0 = p0.y - prevPt.z * 28 * proj.pixelScale;
                  const y1 = p1.y - curPt.z * 28 * proj.pixelScale;
                  const frac = i / pts.length;
                  const j0 = ((i - 1) % 2 === 0 ? 1 : -1) * 2.4 * proj.pixelScale;
                  const j1 = (i % 2 === 0 ? 1 : -1) * 2.4 * proj.pixelScale;
                  ctx.strokeStyle = `rgba(192, 132, 252, ${(frac * 0.85).toFixed(2)})`;
                  ctx.lineWidth = Math.max(1.3, 1.8 * proj.pixelScale);
                  ctx.beginPath();
                  ctx.moveTo(p0.x, y0 + j0);
                  ctx.lineTo(p1.x, y1 + j1);
                  ctx.stroke();
                  ctx.strokeStyle = `rgba(255, 255, 255, ${(frac * 0.72).toFixed(2)})`;
                  ctx.lineWidth = Math.max(1, 1.0 * proj.pixelScale);
                  ctx.stroke();
                }
              } else if (style === 'chip_lob') {
                ctx.strokeStyle = 'rgba(226, 232, 240, 0.78)';
                ctx.lineWidth = Math.max(1.2, 1.6 * proj.pixelScale);
                ctx.setLineDash([4 * proj.pixelScale, 3 * proj.pixelScale]);
                ctx.beginPath();
                let started = false;
                for (let i = 0; i < pts.length; i += 1) {
                  const curPt = pts[i];
                  if (i > 0 && Math.hypot(curPt.x - pts[i - 1].x, curPt.y - pts[i - 1].y) > 0.14) {
                    started = false;
                    continue;
                  }
                  const p = proj.pitchToScreen(curPt.x, curPt.y);
                  const pyLift = p.y - curPt.z * 28 * proj.pixelScale;
                  if (!started) {
                    ctx.moveTo(p.x, pyLift);
                    started = true;
                  } else {
                    ctx.lineTo(p.x, pyLift);
                  }
                }
                ctx.stroke();
                ctx.setLineDash([]);
              } else {
                const isSpecialBurst =
                  style === 'first_time_volley' || style === 'power_header';
                if (isSpecialBurst && sim.ball.flightProgress < 0.25) {
                  const origP = proj.pitchToScreen(sim.ball.originX, sim.ball.originY);
                  const arm = 8 * proj.pixelScale * (1 - sim.ball.flightProgress * 3.5);
                  if (arm > 1) {
                    ctx.strokeStyle = '#fef08a';
                    ctx.lineWidth = Math.max(1.4, 1.8 * proj.pixelScale);
                    ctx.beginPath();
                    ctx.moveTo(origP.x - arm, origP.y);
                    ctx.lineTo(origP.x + arm, origP.y);
                    ctx.moveTo(origP.x, origP.y - arm);
                    ctx.lineTo(origP.x, origP.y + arm);
                    ctx.stroke();
                  }
                }
                const styleTrailRgb = isSpecialBurst
                  ? '253, 224, 71'
                  : inShotFlight
                    ? '254, 240, 138'
                    : '248, 250, 252';
                for (let i = 1; i < pts.length; i += 1) {
                  const prevPt = pts[i - 1];
                  const curPt = pts[i];
                  if (Math.hypot(curPt.x - prevPt.x, curPt.y - prevPt.y) > 0.14) continue;
                  const p1 = proj.pitchToScreen(curPt.x, curPt.y);
                  const frac = i / pts.length;
                  const dotSz = Math.max(
                    1,
                    Math.round((inShotFlight ? 3.2 : 2.1) * frac * proj.pixelScale),
                  );
                  ctx.fillStyle = `rgba(${styleTrailRgb}, ${(frac * (inShotFlight ? 0.65 : 0.30)).toFixed(2)})`;
                  ctx.fillRect(
                    Math.round(p1.x - dotSz * 0.5),
                    Math.round(p1.y - curPt.z * 28 * proj.pixelScale - dotSz * 0.5),
                    dotSz,
                    dotSz,
                  );
                }
              }
              ctx.restore();
            }

            if (sim.activeSkillMove && curSpeed !== 4) {
              const sk = sim.activeSkillMove;
              const pStart = proj.pitchToScreen(sk.ballStartX, sk.ballStartY);
              const pCurr = proj.pitchToScreen(bx, by);
              const pEnd = proj.pitchToScreen(sk.endX, sk.endY);
              ctx.save();
              ctx.strokeStyle =
                sk.id === 'marseille_turn' || sk.id === 'sombrero_flick'
                  ? 'rgba(254, 240, 138, 0.44)'
                  : 'rgba(56, 189, 248, 0.44)';
              ctx.lineWidth = Math.max(1.2, 1.5 * proj.pixelScale);
              ctx.setLineDash([4 * proj.pixelScale, 4 * proj.pixelScale]);
              ctx.beginPath();
              ctx.moveTo(pStart.x, pStart.y);
              ctx.quadraticCurveTo(pCurr.x, pCurr.y - liftPx * 0.5, pEnd.x, pEnd.y);
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.restore();
            }

            // Detached ground shadow (separates clearly as ball z lifts)
            const shadowRx = Math.max(3, Math.round((5.4 - bz * 1.5) * proj.pixelScale));
            const shadowRy = Math.max(1.5, Math.round(shadowRx * 0.46));
            ctx.fillStyle = `rgba(9, 13, 22, ${Math.max(0.12, 0.38 - bz * 0.18).toFixed(2)})`;
            ctx.beginPath();
            ctx.ellipse(
              Math.round(bp.x),
              Math.round(bp.y + 2.5 * proj.pixelScale),
              shadowRx,
              shadowRy,
              0,
              0,
              Math.PI * 2,
            );
            ctx.fill();

            const spinPhase = sim.simTime * (8 + Math.abs(sim.ball.spinZ) * 1.4);
            const ballFrameIdx =
              sim.ball.ownerIdx !== null && Math.hypot(sim.ball.vx, sim.ball.vy) < 0.02
                ? 0
                : Math.floor(spinPhase * 1.8);
            drawBakedPixelBall(
              ctx,
              pixelBallStrip,
              ballFrameIdx,
              bp.x,
              bp.y - liftPx,
              bz,
              proj.pixelScale,
            );
          }
        }

        if (curSpeed !== 4) {
          fxPool.draw(
            ctx,
            (nx, ny, nz) => {
              const p = proj.pitchToScreen(nx, ny);
              return { x: p.x, y: p.y - nz * 28 * proj.pixelScale };
            },
            proj.pixelScale,
          );
        }

        // VAR Offside world-aligned line in World Pass
        let varWorldPxX: number | null = null;
        let varTopPxY = 0;
        let varBotPxY = height;
        if (sim.director?.stage === 'reveal' && sim.director.outcome === 'var_offside') {
          const vpTop = proj.pitchToScreen(sim.director.varOffsideLineX, 0);
          const vpBot = proj.pitchToScreen(sim.director.varOffsideLineX, 1);
          varWorldPxX = vpTop.x;
          varTopPxY = vpTop.y;
          varBotPxY = vpBot.y;
        }

        // Pass 2: Screen-Space HUD Pass (camera-independent)
        if (inShotFlight && curSpeed !== 4) {
          const bpV = proj.pitchToScreen(bx, by);
          const rInner = Math.min(width, height) * 0.25;
          const rOuter = Math.max(width, height) * 0.78;
          const grad = ctx.createRadialGradient(
            bpV.x,
            bpV.y,
            rInner,
            bpV.x,
            bpV.y,
            rOuter,
          );
          grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
          grad.addColorStop(1, 'rgba(2, 6, 23, 0.30)');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, width, height);
        }

        const topBannerPad = Math.max(10, height * 0.05);
        drawDirectorBanners(
          ctx,
          width,
          height,
          topBannerPad,
          sim,
          hClub,
          aClub,
          varWorldPxX,
          varTopPxY,
          varBotPxY,
        );

        // Concise signature callout pill (skipped at 4x or during GOAL/VAR modals)
        const blockingModal =
          sim.director?.stage === 'reveal' &&
          (sim.director.outcome === 'goal' || sim.director.outcome === 'var_offside');
        if (sim.activeCallout && sim.activeCallout.ttl > 0 && curSpeed !== 4 && !blockingModal) {
          const co = sim.activeCallout;
          const fadeInOut = Math.min(1, co.ttl / Math.min(0.25, Math.max(0.05, co.maxTtl)));
          const anchor = proj.pitchToScreen(co.x, co.y);
          ctx.save();
          ctx.globalAlpha = fadeInOut;
          ctx.font = '800 10.5px system-ui, sans-serif';
          const textW = ctx.measureText(co.label).width;
          const pwPill = Math.round(textW + 18);
          const phPill = 20;
          const cxPill = Math.max(
            pwPill / 2 + 8,
            Math.min(width - pwPill / 2 - 8, Math.round(anchor.x)),
          );
          const minTopY = sim.director ? topBannerPad + 36 : 8;
          const maxBotY = height - radarReserveH - phPill - 6;
          const cyPill = Math.max(
            minTopY,
            Math.min(maxBotY, Math.round(anchor.y - Math.max(48, 48 * proj.pixelScale))),
          );
          const borderHex =
            co.fxCue === 'curve_ribbon'
              ? '#38bdf8'
              : co.fxCue === 'knuckle_wake'
                ? '#c084fc'
                : co.fxCue === 'wall_pass_pulse'
                  ? '#34d399'
                  : '#fbbf24';

          ctx.fillStyle = 'rgba(11, 16, 24, 0.88)';
          ctx.strokeStyle = borderHex;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.roundRect(Math.round(cxPill - pwPill / 2), cyPill, pwPill, phPill, 5);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#f8fafc';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(co.label, cxPill, cyPill + phPill / 2 + 0.5);
          ctx.restore();
        }

        // Bottom translucent 22-player tactical radar minimap
        drawTacticalRadar(ctx, width, height, sim, proj, alpha, homeFill, awayFill);
      } else {
        // ====================================================================
        // PRESERVED TACTICAL DISC VIEW (100% unchanged visual path)
        // ====================================================================
        ctx.imageSmoothingEnabled = true;

        const padX = Math.max(14, width * 0.032);
        const padY = Math.max(10, height * 0.05);
        const pw = width - padX * 2;
        const ph = height - padY * 2;
        const toPx = (pt: SimVec2): SimVec2 => ({
          x: padX + pt.x * pw,
          y: padY + pt.y * ph,
        });

        drawPitchSurface(ctx, width, height, padX, padY, sim.goalRipple, curFinalTheme);

        // Subtle vignette only during active shot flight
        if (inShotFlight) {
          const bpV = toPx({ x: bx, y: by });
          const grad = ctx.createRadialGradient(
            bpV.x,
            bpV.y,
            Math.min(pw, ph) * 0.22,
            bpV.x,
            bpV.y,
            Math.max(pw, ph) * 0.78,
          );
          grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
          grad.addColorStop(1, 'rgba(2, 6, 23, 0.30)');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, width, height);
        }

        if (sim.pitchFlashAlpha > 0.01) {
          ctx.fillStyle = `rgba(251, 191, 36, ${sim.pitchFlashAlpha})`;
          ctx.fillRect(padX, padY, pw, ph);
        }

        // Restrained tactical run indicators (Third-Man Run & penetrating sprints)
        for (const ind of sim.runIndicators) {
          const p0 = toPx(ind.from);
          const p1 = toPx(ind.to);
          const angle = Math.atan2(p1.y - p0.y, p1.x - p0.x);
          ctx.save();
          ctx.strokeStyle = ind.color;
          ctx.globalAlpha = ind.alpha * 0.75;
          ctx.lineWidth = ind.isThirdMan ? 1.7 : 1.25;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
          // Minimal arrowhead
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(
            p1.x - Math.cos(angle - 0.5) * 5.5,
            p1.y - Math.sin(angle - 0.5) * 5.5,
          );
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(
            p1.x - Math.cos(angle + 0.5) * 5.5,
            p1.y - Math.sin(angle + 0.5) * 5.5,
          );
          ctx.stroke();
          ctx.restore();
        }

        // Thin pass/shot curve arc guide
        if (sim.passArc && sim.passArc.alpha > 0.03) {
          const p0 = toPx(sim.passArc.p0);
          const p1 = toPx(sim.passArc.p1);
          const p2 = toPx(sim.passArc.p2);
          ctx.save();
          ctx.strokeStyle = sim.passArc.color;
          ctx.globalAlpha = sim.passArc.alpha;
          ctx.lineWidth = 1.8;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
          ctx.stroke();
          ctx.restore();
        }

        if (sim.impactRing && sim.impactRing.alpha > 0.02) {
          const ip = toPx({ x: sim.impactRing.x, y: sim.impactRing.y });
          ctx.save();
          ctx.strokeStyle = sim.impactRing.color;
          ctx.globalAlpha = sim.impactRing.alpha;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(ip.x, ip.y, 9 + (1 - sim.impactRing.alpha) * 16, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        const markerR = Math.max(7.2, Math.min(10.2, width / 68));
        const shirtFont = `700 ${Math.round(markerR * 1.0)}px system-ui, sans-serif`;

        // v10.3.0: Subtle amber man-marking tether & target highlight on 2D pitch
        const drawManMarkLink = (
          markingHome: boolean,
          manMark: { markerPlayerId: string; targetPlayerId: string } | null | undefined,
        ) => {
          if (!manMark) return;
          const markers = markingHome ? sim.homeAgents : sim.awayAgents;
          const targets = markingHome ? sim.awayAgents : sim.homeAgents;
          const mAgent = markers.find(
            (a) => a.profile.playerId === manMark.markerPlayerId,
          );
          const tAgent = targets.find(
            (a) => a.profile.playerId === manMark.targetPlayerId,
          );
          if (!mAgent || !tAgent) return;
          const mp = toPx({
            x: lerp(mAgent.prevX, mAgent.x, alpha),
            y: lerp(mAgent.prevY, mAgent.y, alpha),
          });
          const tp = toPx({
            x: lerp(tAgent.prevX, tAgent.x, alpha),
            y: lerp(tAgent.prevY, tAgent.y, alpha),
          });
          ctx.save();
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.48)';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(mp.x, mp.y);
          ctx.lineTo(tp.x, tp.y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(tp.x, tp.y, markerR + 3.2, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        };
        drawManMarkLink(true, sim.homeDoctrine.manMark);
        drawManMarkLink(false, sim.awayDoctrine.manMark);

        const drawPlayer = (
          agentIdx: number,
          isHome: boolean,
          fill: string,
          stroke: string,
          textColor: string,
        ) => {
          const agent = (isHome ? sim.homeAgents : sim.awayAgents)[agentIdx];
          const ix = lerp(agent.prevX, agent.x, alpha);
          const iy = lerp(agent.prevY, agent.y, alpha);
          const px = toPx({ x: ix, y: iy });
          const isGk = agentIdx === 0;
          const isCarrier =
            sim.ball.ownerTeamIsHome === isHome && sim.ball.ownerIdx === agentIdx;

          // Ground shadow
          ctx.fillStyle = 'rgba(0,0,0,0.34)';
          ctx.beginPath();
          ctx.ellipse(
            px.x,
            px.y + markerR * 0.85,
            markerR * 0.84,
            markerR * 0.38,
            0,
            0,
            Math.PI * 2,
          );
          ctx.fill();

          // Subtle gold ground ring under the offensive focal point's feet
          if (!isGk && agent.profile.isFocalPoint) {
            ctx.save();
            ctx.strokeStyle = isCarrier
              ? 'rgba(251, 191, 36, 0.88)'
              : 'rgba(251, 191, 36, 0.54)';
            ctx.lineWidth = isCarrier ? 1.8 : 1.3;
            ctx.beginPath();
            ctx.ellipse(
              px.x,
              px.y + markerR * 0.72,
              markerR * 1.18,
              markerR * 0.56,
              0,
              0,
              Math.PI * 2,
            );
            ctx.stroke();
            ctx.restore();
          }

          // Subtle carrier highlight ring
          if (isCarrier) {
            ctx.save();
            ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(px.x, px.y, markerR + 3.0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          // Player disc
          ctx.fillStyle = isGk ? '#facc15' : fill;
          ctx.strokeStyle = isGk ? '#0f172a' : stroke;
          ctx.lineWidth = 1.75;
          ctx.beginPath();
          ctx.arc(px.x, px.y, markerR, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Subtle stamina fatigue arc on outfielders below 65%
          if (!isGk && agent.staminaPct < 65) {
            ctx.save();
            ctx.strokeStyle =
              agent.staminaPct < 40
                ? 'rgba(244, 63, 94, 0.9)'
                : agent.staminaPct < 55
                  ? 'rgba(251, 146, 60, 0.85)'
                  : 'rgba(250, 204, 21, 0.78)';
            ctx.lineWidth = 1.6;
            const frac = Math.max(0.15, agent.staminaPct / 100);
            ctx.beginPath();
            ctx.arc(
              px.x,
              px.y,
              markerR + 1.8,
              Math.PI * 0.5 - Math.PI * frac * 0.6,
              Math.PI * 0.5 + Math.PI * frac * 0.6,
            );
            ctx.stroke();
            ctx.restore();
          }

          // Shirt number
          ctx.fillStyle = isGk ? '#0f172a' : textColor;
          ctx.font = shirtFont;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(agentIdx + 1), px.x, px.y + 0.5);
        };

        for (let i = 0; i < 11; i += 1) {
          drawPlayer(i, true, homeFill, homeStroke, homeText);
          drawPlayer(i, false, awayFill, awayStroke, awayText);
        }

        // Single Source of Truth ball coordinates (interpolated cleanly between physics ticks)
        const BALL_Z_LIFT_PX = 9;
        const bp = toPx({ x: bx, y: by });
        const liftOffsetPx = bz * BALL_Z_LIFT_PX;
        const ballRadius = (inShotFlight ? 4.5 : 4.1) * (1 + bz * 0.28);

        // Subtle tapering motion streak ONLY when ball is genuinely in flight (never overlapping white dots!)
        if (sim.ball.ownerIdx === null && sim.ball.trail.length >= 2) {
          ctx.save();
          ctx.lineCap = 'round';
          const pts = sim.ball.trail;
          for (let i = 1; i < pts.length; i += 1) {
            const prevPt = pts[i - 1];
            const curPt = pts[i];
            // Safety discontinuity guard: never draw streak across a scene/set-piece reset
            if (Math.hypot(curPt.x - prevPt.x, curPt.y - prevPt.y) > 0.14) {
              continue;
            }
            const p0 = toPx(prevPt);
            const p1 = toPx(curPt);
            const frac = i / pts.length;
            const tAlpha = frac * (inShotFlight ? 0.34 : 0.18);
            ctx.strokeStyle = inShotFlight
              ? `rgba(254, 240, 138, ${tAlpha})`
              : `rgba(248, 250, 252, ${tAlpha})`;
            ctx.lineWidth = (inShotFlight ? 2.8 : 2.0) * frac;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y - prevPt.z * BALL_Z_LIFT_PX);
            ctx.lineTo(p1.x, p1.y - curPt.z * BALL_Z_LIFT_PX);
            ctx.stroke();
          }
          // Connect last trail sample smoothly to interpolated ball center
          const lastPt = pts[pts.length - 1];
          if (Math.hypot(bx - lastPt.x, by - lastPt.y) <= 0.14) {
            const lp = toPx(lastPt);
            ctx.strokeStyle = inShotFlight
              ? 'rgba(254, 240, 138, 0.36)'
              : 'rgba(248, 250, 252, 0.20)';
            ctx.lineWidth = inShotFlight ? 2.8 : 2.0;
            ctx.beginPath();
            ctx.moveTo(lp.x, lp.y - lastPt.z * BALL_Z_LIFT_PX);
            ctx.lineTo(bp.x, bp.y - liftOffsetPx);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Grounded shadow (distinct soft ellipse below ball so it never reads as a second ball)
        ctx.fillStyle = `rgba(0,0,0,${Math.max(0.12, 0.30 - bz * 0.14)})`;
        ctx.beginPath();
        ctx.ellipse(
          bp.x,
          bp.y + 3.2,
          3.8 + bz * 1.1,
          1.7 + bz * 0.4,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();

        // Strictly ONE crisp football entity
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.arc(bp.x, bp.y - liftOffsetPx, ballRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        const varPxX =
          sim.director?.stage === 'reveal' && sim.director.outcome === 'var_offside'
            ? padX + sim.director.varOffsideLineX * pw
            : null;
        drawDirectorBanners(
          ctx,
          width,
          height,
          padY,
          sim,
          hClub,
          aClub,
          varPxX,
          padY,
          padY + ph,
        );
      }

      if (isLiveRunning && !sim.completed && !document.hidden) {
        animId = window.requestAnimationFrame(renderFrame);
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    scheduleFrame();

    return () => {
      if (animId !== 0) {
        window.cancelAnimationFrame(animId);
        animId = 0;
      }
      wakeRenderRef.current = null;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      ro.disconnect();
      spriteCache.dispose();
      pixelBallStrip.dispose();
      fxPool.clear();
      playerLookupRef.current.clear();
      if (tintScratchCanvas) {
        tintScratchCanvas.width = 0;
        tintScratchCanvas.height = 0;
        tintScratchCanvas = null;
      }
      if (pitchCacheCanvas) {
        pitchCacheCanvas.width = 0;
        pitchCacheCanvas.height = 0;
        pitchCacheCanvas = null;
      }
      if (worldPitchCacheCanvas) {
        worldPitchCacheCanvas.width = 0;
        worldPitchCacheCanvas.height = 0;
        worldPitchCacheCanvas = null;
      }
    };
  }, []);

  const isUclFinal = finalTheme === 'ucl_final';
  const isCupFinal = finalTheme === 'cup_final';
  const isFinal = isUclFinal || isCupFinal;

  return (
    <div
      className={`rounded-lg overflow-hidden border ${
        isUclFinal
          ? 'border-amber-400/55 bg-[#081122] ring-1 ring-amber-400/20 shadow-[0_0_24px_rgba(251,191,36,0.12)]'
          : isCupFinal
            ? 'border-amber-400/45 bg-canvas ring-1 ring-amber-400/15 shadow-[0_0_20px_rgba(245,158,11,0.10)]'
            : 'border-line bg-canvas'
      }`}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 border-b px-2.5 sm:px-3 py-1.5 text-[11px] ${
          isUclFinal
            ? 'border-amber-400/25 bg-gradient-to-r from-[#0b1730] via-[#0e1d3b] to-[#0b1730]'
            : isCupFinal
              ? 'border-amber-400/20 bg-gradient-to-r from-panel via-[#191815] to-panel'
              : 'border-line'
        }`}
      >
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <span
            className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-slate-400/55"
            style={{ backgroundColor: homeClub.primaryColor }}
          />
          <span className="font-bold text-slate-200">{homeClub.shortName}</span>
          <span className="text-slate-600">→</span>
          {isFinal && (
            <span className="rounded border border-amber-400/45 bg-amber-500/15 px-1.5 py-px text-[9.5px] font-black tracking-wider text-amber-200">
              {isUclFinal ? 'UCL FINAL' : 'CUP FINAL'}
            </span>
          )}
        </div>

        {/* Restrained Live Tactical Phase Pill */}
        <div
          className={`flex items-center gap-1.5 rounded-md border px-2 sm:px-2.5 py-0.5 text-[10px] font-bold transition-colors ${
            phaseBadge.isRoleHighlight
              ? 'border-amber-400/45 bg-amber-950/35 text-amber-100'
              : 'border-line-strong bg-panel text-slate-200'
          }`}
        >
          <span
            className="inline-block h-1.5 w-1.5 rounded-full"
            style={{
              backgroundColor: phaseBadge.isHome
                ? homeClub.primaryColor
                : awayClub.primaryColor,
            }}
          />
          <span className="whitespace-nowrap">{phaseBadge.label}</span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <span className="text-slate-600">←</span>
          <span className="font-bold text-slate-200">{awayClub.shortName}</span>
          <span
            className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-slate-400/55"
            style={{ backgroundColor: awayClub.primaryColor }}
          />
        </div>

        {/* 3-Mode Broadcast Camera Toggle */}
        <div
          role="group"
          aria-label="중계 화면 모드 전환"
          className="ml-auto sm:ml-0 flex items-center rounded-md border border-line-strong bg-canvas p-0.5 text-[10px] font-bold shrink-0 gap-0.5"
        >
          <button
            type="button"
            onClick={() => handleChangeViewMode('wide_tv')}
            aria-pressed={viewMode === 'wide_tv'}
            className={`rounded px-1.5 py-0.5 transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'wide_tv'
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/45'
                : 'bg-canvas text-slate-200 border border-slate-700/80 hover:border-slate-500 hover:text-white'
            }`}
          >
            📺 광각 TV
          </button>
          <button
            type="button"
            onClick={() => handleChangeViewMode('action_zoom')}
            aria-pressed={viewMode === 'action_zoom'}
            className={`rounded px-1.5 py-0.5 transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'action_zoom'
                ? 'bg-amber-500/20 text-amber-200 border border-amber-400/45'
                : 'bg-canvas text-slate-200 border border-slate-700/80 hover:border-slate-500 hover:text-white'
            }`}
          >
            🎥 액션 줌
          </button>
          <button
            type="button"
            onClick={() => handleChangeViewMode('tactical')}
            aria-pressed={viewMode === 'tactical'}
            className={`rounded px-1.5 py-0.5 transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'tactical'
                ? 'bg-sky-500/20 text-sky-200 border border-sky-400/45'
                : 'bg-canvas text-slate-200 border border-slate-700/80 hover:border-slate-500 hover:text-white'
            }`}
          >
            ⚪ 전술 바둑알
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className="relative w-full h-[235px] sm:h-[315px] lg:h-[440px] xl:h-[520px] max-h-[62dvh]"
      >
        <canvas
          ref={canvasRef}
          className="block w-full h-full"
          style={isPixelBroadcastMode(viewMode) ? { imageRendering: 'pixelated' } : undefined}
        />
      </div>
    </div>
  );
});
