import { CircleDot, Maximize2, Tv, Video, X } from 'lucide-react';
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { resolveAttrPac } from '../../engine/attributeEngine';
import { getPlayerById } from '../../engine/dataLoader';
import {
  computeCameraProjection,
  createPitchCameraState,
  PITCH_WORLD_H,
  PITCH_WORLD_TURF_H,
  PITCH_WORLD_TURF_W,
  PITCH_WORLD_W,
  pitchNormToWorldNorm,
  resetPitchCamera,
  PITCH_BALL_REST_Z,
  resolvePitchBallLiftPx,
  resolveTargetCamScale,
  stepPitchCamera,
  triggerMicroCameraShake,
  type PitchMicroShakeKind,
} from '../../engine/pitchCameraEngine';
import { resolveAgentFootLock, type GaitFootLockShift } from '../../engine/pitchGaitFootLock';
import {
  createPitchMatchEventFeed,
  pollPitchMatchEventFeed,
  primePitchMatchEventFeed,
  type PitchFeedEvent,
} from '../../engine/pitchMatchEventFeed';
import { createContactSoundMemory, pollContactSounds, toneFeedEvents } from '../../engine/pitchContactSound';
import type { PitchContactCue } from '../../engine/pitchContactSound';
import { pitchMatchSfx } from '../../engine/pitchMatchSfx';
import { createCrowdDirector, isPitchDerby, stepCrowdDirector, type CrowdDirectorState } from '../../engine/pitchCrowdDirector';
import {
  resolveRestartBroadcastKind,
  resolveSetPiecePrepLabel,
  resolveSetPieceSprayArcPoints,
  resolveSetPieceVisualPaceMult,
  resolveSetPieceWipeProgress,
  resolveThrowInLocalFrame,
  SET_PIECE_SPRAY_COLOR,
  THROW_IN_RELEASE_FRAME,
  type SetPieceBroadcastKind,
} from '../../engine/pitchRestartEngine';
import { resolveVarReviewTitle, VAR_VERDICT_AT_SEC } from '../../engine/pitchOffsideEngine';
import { resolveComboPath } from '../../engine/pitchMoveLedger';
import { drawComboPath } from './pitchComboPathDraw';
import {
  resolveCelebrationDisplayAction,
  bakePixelBallStrip,
  drawBakedPixelBall,
  releaseHalfStepSpritePool,
  resolvePixelBallRestLiftPx,
  PITCH_BALL_CELL_SIZE,
  PITCH_BALL_FRAME_COUNT,
  PITCH_BALL_HEIGHT_FX_KINDS,
  resolvePixelBallStreakSteps,
  drawBakedPitchSpriteFrame,
  drawBakedPitchSpriteGlovePatch,
  drawBroadcastRibbon,
  drawPitchFootIndicator,
  drawPixelCardFlash,
  formatPitchPlayerShortName,
  isBroadcastBannerCoveredByDirector,
  PITCH_SPRITE_ART_CELL,
  PITCH_SPRITE_ART_SCALE,
  PITCH_SPRITE_CELL_H,
  PITCH_SPRITE_CELL_W,
  PITCH_SPRITE_CENTER_X,
  PITCH_SPRITE_FOOT_Y,
  PITCH_THROW_IN_HOLD_ACTIONS,
  resolvePitchSpriteHeldBallAnchor,
  PITCH_SPRITE_HEAD_TOP_Y,
  PitchFxPool,
  type PitchFxKind,
  PitchSpriteSheetCache,
  isSkillBodyAction,
  BROADCAST_BANNER_HEIGHT,
  CARD_FLASH_H,
  resolveAgentSpriteFrame,
  resolveMotionDrawView,
  createMotionDrawView,
  resolveStruckTimer,
  resolveGaitDrawView,
  resolveGkPrimaryColor,
  collectEnteredActionFrames,
  PITCH_ACTION_KEYFRAME_FX,
  isKeyframeFxCueShownAtSpeed,
  PITCH_KNOCK_ON_AFTERIMAGE_TINT,
  resolveSprintAfterimageKind,
  resolvePassTrailStyle,
  drawPassTrail,
  drawCurlRibbon,
  PITCH_SPRINT_START_FROM_MS,
  PITCH_SPRINT_START_TO_MS,
  PITCH_SPRITE_ACTION_SPECS,
  resolvePitchSpriteHeadLiftPx,
  drawPitchSpriteSource,
  resolvePitchSpriteFrameSource,
  resolvePitchSpriteScreenLift,
  resolvePitchSpriteSoleLiftPx,
  resolveBroadcastBannerAlpha,
  resolveBroadcastBannerVisual,
  resolveCardFlashAlpha,
  resolveCardFlashScale,
  resolveHighlightOutcomeCaption,
  resolveMatchKitColors,
  resolvePitchCoreAxisBadgeStyle,
  resolvePitchRoleBadgeStyle,
  CORE_AXIS_ACCENT,
  OPPONENT_FOCAL_BAR,
  OPPONENT_FOCAL_BORDER,
  OPPONENT_FOCAL_DOT,
  OPPONENT_ROLE_BAR,
  USER_FOCAL_GLYPH,
  resolveShotImpactFxBurst,
  resolveUserCarrierPointerColor,
  resolveUserTeamMarkPalette,
  USER_CARRIER_POINTER_H,
  USER_CARRIER_POINTER_OUTLINE,
  USER_CARRIER_POINTER_OUTLINE_WIDTH,
  USER_CARRIER_POINTER_ROWS,
  USER_CARRIER_POINTER_SHEEN,
  USER_CARRIER_POINTER_W,
  USER_PASS_TARGET_HINT_ROWS,
  OPPONENT_CARRIER_POINTER_CORE,
  OPPONENT_CARRIER_POINTER_FILL,
  OPPONENT_CARRIER_POINTER_ROWS,
  drawPixelInvertedTriangle,
  drawUserTeamMicroPip,
  drawFoulSpotHighlight,
  drawBakedPitchSpriteFrameRolled,
  resolveKeeperDiveRoll,
  resolveKeeperDiveHeightShare,
  resolveKeeperDiveRollPivotScreen,
  resolvePitchSpriteBodyPivot,
  rollPitchSpriteCellPoint,
  PITCH_SPRITE_VIEW_ACTIONS,
  warmSpritePainterWhenIdle,
} from '../../engine/pitchPixelSprites';
import type { BakedPitchSpriteEntry, PitchRenderAssetCache, PitchScreenTrailPoint } from '../../engine/pitchPixelSprites';
import { PITCH_LENGTH_M, PITCH_WIDTH_M } from '../../engine/pitchBallRoll';
import {
  applyStadiumLightingPass,
  drawPixelGoalsBackLayer,
  drawPixelGoalsFrontLayer,
  resolveStadiumMowPattern,
  drawFarStand,
  drawStadiumLiveDetails,
  LED_GOAL_BOARD_SEC,
  drawStadiumWorldShadows,
  PitchStadiumRenderer,
  type StadiumMowPattern,
  type StadiumShadowPlayerInput,
} from '../../engine/pitchStadiumRenderer';
import {
  createPitchSimState,
  FIXED_DT,
  MAX_FRAME_DELTA,
  refineHighlightOutcomeCaption,
  resolveAddedMinuteNow,
  resolveSceneCutAlpha,
  resolveSetPieceDissolveAlpha,
  stepPitchSim,
  syncPitchSimConfig,
  syncPitchSimTargetsOnly,
} from '../../engine/pitchSimEngine';
import { isV13Gesture, V13_ALONG_LINE_BODIES, V13_GROUNDED_SLIDE_BODIES } from '../../engine/pitchMotionV2Timing';
import { findSquadCaptain } from '../../engine/managerMomentEngine';
import { pitchSyncSignature } from '../../engine/pitchSyncSignature';
import { clearBallCarry, createBallCarry, stepBallCarry } from '../../engine/pitchBallCarry';
import type { BallCarryBody } from '../../engine/pitchBallCarry';
import { resolveCrispSpriteScale, resolveFigureSizeMult, resolvePitchBackingDpr, snapToDevicePx } from '../../engine/pitchCrispScale';
import { IMPACT_TONES, type ImpactToneId } from '../../engine/pitchImpactArt';
import {
  BODY_JOLT_SEC,
  bandLine,
  drawBallTrail,
  FINAL_PAPER_EVERY_SEC,
  FINAL_PAPER_SEC,
  planFinalGoalBursts,
  resolveBallPunchScale,
  resolveBallTrailStyle,
  resolveBodyFlashAlpha,
  resolveBodyJoltPx,
  resolveHeadedBallPull,
  resolveImpactHitstopSec,
  resolveImpactHoldGapSec,
  resolveStrikePower,
  resolveWoodworkShakePx,
  TACKLE_CONTACT_M,
  TURF_SCAR_BODIES,
  TurfScarLayer,
  type FinalSkyBurst,
  type ImpactHitstopKind,
  type TrailScreenPoint,
} from '../../engine/pitchImpactFx';
import { mixHex } from '../../engine/clubhousePixelAtlas';
import { extractPitchSideTrace, mergeLivePitchTrace } from '../../engine/liveTacticTrace';
import {
  LIVE_MOMENT_KIND_LABELS,
  LIVE_MOMENT_OUTCOME_LABELS,
  resolveLiveMomentIntensity,
  resolveLiveMomentSlowMoGain,
  resolveLiveMomentStrikeWindow,
  resolveLiveStrikeSlowMoGain,
  LIVE_MOMENT_GAIN_EASE_SEC,
  LIVE_STRIKE_SLOWMO_EASE_SEC,
} from '../../engine/pitchLiveResolve';
import type {
  OffBallIntentId,
  PitchFinalTheme,
  PitchBroadcastBanner,
  PitchFxCueId,
  PitchSimLiveMetrics,
  PitchSimState,
  PitchSimTeamInput,
  PitchSkillMoveId,
  PitchSpriteAction,
  PlayerAgentState,
  SimVec2,
} from '../../engine/pitchSimTypes';
import type { ChemistryResult, FormationId, ManagerTraitId, StaffCoachId } from '../../types/game';
import type {
  AttackRouteId,
  Club,
  HighlightPatternId,
  LivePitchTrace,
  LiveTouchlineDirectives,
  MatchEvent,
  TacticId,
} from '../../types/league';
import type { Player } from '../../types/player';
import { formatMatchEventMinute } from '../../utils/matchMinute';
import type { PlayerTacticsConfig, TeamStyleTweaks } from '../../types/tactics';
import { teamStyleSignature } from '../../engine/teamStyleEngine';
import {
  ENCOURAGE_FX_PALETTE,
  ENCOURAGE_LINE_STAGGER_SEC,
  isEncourageCueFresh,
  resolveEncourageChevron,
  resolveEncourageChipAlpha,
  resolveEncourageDepth,
  resolveEncourageFxDuration,
  resolveEncourageRings,
} from '../../engine/pitchEncourageFx';
import type { PitchEncourageCue, PitchEncourageKind } from '../../engine/pitchEncourageFx';

export type PitchViewMode = 'wide_tv' | 'action_zoom' | 'tactical';
export const PITCH_VIEW_MODE_STORAGE_KEY = 'rtt_pitch_view_mode';

function isPixelBroadcastMode(mode: PitchViewMode): boolean {
  return mode !== 'tactical';
}

/** v13.0 the set-piece pill keeps this far (px) to the side of the taker, and counts him this tall. */
const PREP_PILL_CLEAR = 30;
const PREP_PILL_TAKER_H = 58;

/** v14.2.1 the shadow list has a place for all 22: the one of a man who is not there falls outside the picture */
const ABSENT_SHADOW_X = -9;
/** v12.55 afterimages kept per player, how often one is laid down and how long it fades (render s). */
const AGENT_GHOST_SLOTS = 3;
const AGENT_GHOST_SAMPLE_SEC = 0.045;
const AGENT_GHOST_MAX_AGE_SEC = 0.16;
/** v15.1 below this share of its life nothing of an afterimage can be seen any more. */
const AGENT_GHOST_SPENT_LIFE = 0.02;
// v12.84 `0.36 → 0.22`, and only where the body has clearly moved on: a ghost a few pixels off the
// body read as the sprite itself shivering
const AGENT_GHOST_PEAK_ALPHA = 0.22;
/** v12.84 the least gap (sprite px) between an afterimage and the body for it to be drawn at all. */
const AGENT_GHOST_MIN_SEP_SPRITE_PX = 9;
/** v13.0 a skill / shot callout sits this far (sprite px) over the head it belongs to: the pointer fits between. */
const CALLOUT_HEAD_CLEAR_PX = 16;
/** ... and where there is no room above, this far under his boots / under the name plate at them (px). */
const CALLOUT_UNDER_BOOTS_PX = 8;
const CALLOUT_UNDER_PLATE_PX = 28;
/** Half a head (sprite px): where the head's centre is below its crown. */
const HEAD_MARK_RADIUS_PX = 13;
/** v15.7 the goal banner: two short lines, low enough to leave the pitch in view */
const GOAL_BANNER_H = 38;
/** ... and how far up or down the pitch the scorer gets on his run, as a share of its width. */
const GOAL_RUN_Y = 0.1;
/** Where a man stands in the picture, from the top of his head to his boots. */
interface ScreenSpan {
  x: number;
  top: number;
  bottom: number;
}
/** v12.84 a locomotion facing row shows once it has held this long (s, sim): no A → B → A flicker. */
const AGENT_ROW_SETTLE_SEC = 0.09;
/** v12.84 the least time (s, sim) between two duel sparks on screen (the duel ticks every 0.1s). */
const DUEL_SPARK_FX_MIN_GAP_SEC = 0.32;
/** Bodies that leave an afterimage: the reflex lunge, the slide, the dive, the burst, the trick. */
const AGENT_GHOST_ACTIONS: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'slide_tackle',
  'pass_sliding_save',
  'gk_dive',
  'gk_dive_catch',
  'block_lunge',
  'gk_low_collapse_save',
  'gk_sprint_rush',
  'stop_and_go_burst',
  'knock_on_sprint',
  'diving_tap_in',
  // v12.59 the burst out of a low cut, the spin out of the press, the skip over a tackle
  'mastery_low_burst_cut',
  'escape_spin_turn',
  'mastery_tackle_hurdle',
  // v12.76 the burst away from the press and the sprawl over his own feet
  'escape_burst_accel',
  'slip_sprawl_fall',
  // v12.85 the stretch in at the far post, the hook from behind, the fingertips round the post
  'shot_stretch_slide_finish',
  'recovery_hook_tackle',
  'gk_fingertip_post',
  // v13.0 the second library's dives, slides and full-stretch finishes
  ...V13_ALONG_LINE_BODIES,
  ...V13_GROUNDED_SLIDE_BODIES,
  'shot_diving_volley',
  'shot_diving_header_low',
  'shot_overhead_fall_back',
]);
/** v12.55 a ball in the hands is drawn at this share of its turf size: held, not hovering (12 of its 16 px). */
const HELD_BALL_DRAW_SCALE = 0.75;
/** v13.0 a thrower's ball is fully in his hands from this sim height; on its way up from the turf it eases there. */
const THROWN_BALL_IN_HANDS_Z = 0.12;
/** v15.0 one tackle, one bite (s, sim): the duel's end and the ball changing sides are the same hit. */
const TACKLE_ONCE_SEC = 0.35;
/** v15.0 a pass hit this hard (m/s) is seen to be hit. */
const PITCH_DRIVEN_PASS_MS = 19;
/** v13.0 a stop from this fast (m/s) digs the planted boot into the grass. */
const PITCH_HARD_STOP_SCAR_MS = 5.6;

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

/** v12.55 what a live-resolved half played. */
export interface PitchLiveHalfReport {
  events: { key: string; event: MatchEvent }[];
  metrics: PitchSimLiveMetrics;
  /** v12.82.0 my side's per-player counts of the half (every session of it), for the post-match trace */
  trace?: LivePitchTrace | null;
}

/** v12.76 where the parent portals the fullscreen HUD controls, and how it leaves fullscreen. */
export interface PitchFullscreenHudSlot {
  el: HTMLDivElement;
  /** v12.83 the console dock under the pitch (the touchline orders); null until it has mounted */
  dockEl: HTMLDivElement | null;
  exit: () => void;
}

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
  /** v12.78 the side's hired staff coach (its command bonus reaches the doctrine) */
  homeStaffCoachId?: StaffCoachId | null;
  awayStaffCoachId?: StaffCoachId | null;
  homeEnteredAtMinute?: Record<string, number>;
  awayEnteredAtMinute?: Record<string, number>;
  homeHalftimeAdjusted?: boolean;
  awayHalftimeAdjusted?: boolean;
  homeTacticalCounterSeverity?: number;
  awayTacticalCounterSeverity?: number;
  homeTouchlineDirectives?: LiveTouchlineDirectives;
  /** v12.79 each side's match morale at this half's kick-off (by player id; read once at kick-off) */
  homeMoraleBaseline?: Readonly<Record<string, number>>;
  awayMoraleBaseline?: Readonly<Record<string, number>>;
  awayTouchlineDirectives?: LiveTouchlineDirectives;
  homePlayerTactics?: PlayerTacticsConfig | null;
  awayPlayerTactics?: PlayerTacticsConfig | null;
  /** v12.60.0 team style (세부 전술) offsets from each side's tactic preset (none = the preset) */
  homeTeamStyle?: TeamStyleTweaks | null;
  awayTeamStyle?: TeamStyleTweaks | null;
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
  /** v15.7 who came into this half from behind (a goal that turns it round is called so) */
  trailedSoFar?: { home: boolean; away: boolean };
  isBigMatch?: boolean;
  isKnockoutDecider?: boolean;
  aggHomeBeforeMatch?: number;
  aggAwayBeforeMatch?: number;
  finalTheme?: PitchFinalTheme;
  scheduledEvents: { key: string; event: MatchEvent }[];
  preHandledKeys?: string[];
  onMinuteChange?: (minute: number) => void;
  onEventReveal?: (eventKey: string) => void;
  /** `bigChance`: a chance worth the name is on right now (not every attack the pitch sets up) */
  onHighlightActiveChange?: (active: boolean, activeEventMinute?: number | null, bigChance?: boolean) => void;
  onLiveMetricsChange?: (metrics: PitchSimLiveMetrics) => void;
  /** v12.55 a live-resolved half hands back what it played (its goals / saves / chances and counts). */
  onHalfComplete?: (live?: PitchLiveHalfReport) => void;
  /**
   * v12.55 live-resolved half: nothing about the goals is scheduled - every shot is struck, kept out
   * or put in on the pitch (bookings and substitutions still come from the record).
   */
  liveResolve?: boolean;
  /** v12.55 a goal / save / chance the live-resolved half just produced. */
  onLiveEvent?: (eventKey: string, event: MatchEvent) => void;
  /** v12.56 the added time on the board (0 until it goes up) and the minute of it being played (0 before). */
  onAddedTimeChange?: (announced: number, addedMinute: number) => void;
  /** Which side the user manages (sky aura + double foot ring, carrier pointer, pass hint, 내 팀 badge). */
  userSide?: 'home' | 'away' | null;
  /**
   * v12.76 the compact HUD row under the header in fullscreen: the parent portals its controls (score,
   * speed, sound, directives, subs / tactics) into `el` (so this memoised pitch never re-renders for
   * them). `exit` leaves fullscreen - call it before opening anything outside the pitch (a modal would
   * sit behind the fullscreen layer). Must be stable (a state setter).
   */
  onFullscreenHudSlot?: (slot: PitchFullscreenHudSlot | null) => void;
  /**
   * v12.84 the last touchline order (격려 / 투지 요구 / 침착 유지 or a personal word): a short coloured
   * pulse under the men it reached and a label chip. Render-only, real time (plays while paused too).
   */
  encourageCue?: PitchEncourageCue | null;
  /**
   * v14.0 the grass cut the manager chose from the mastery codex, laid over the ground's own one (null =
   * the ground's own). Render-only: only the base bake reads it, the simulation never does.
   */
  mowOverride?: StadiumMowPattern | null;
  /** v12.38 match-level sprite + ball strips owned by the broadcast so both halves share one bake. */
  renderAssets?: PitchRenderAssetCache | null;
}

const PATTERN_BADGE_LABELS: Record<HighlightPatternId, string> = {
  wing_cross_header: '측면 크로스 헤더',
  cutback_finish: '컷백 마무리',
  through_ball_1v1: '스루패스 침투',
  cut_inside_curler: '컷인 감아차기',
  corner_kick: '코너킥',
  direct_free_kick: '직접 프리킥',
  high_press_counter: '전방 압박 역습',
  u_buildup_switch: '반대 전환 공격',
  rebound_finish: '세컨볼 마무리',
  penalty_kick: '페널티킥',
};

const ROUTE_BADGE_LABELS: Partial<Record<AttackRouteId, string>> = {
  solo_dribble: '단독 드리블 돌파',
  long_range_cannon: '중거리 슛',
  tiki_taka_triangle: '삼각 패스 연계',
  low_block_counter: '선수비 후역습',
};

/** v12.35: the kit actually worn on the pitch (shirt over shorts) next to a club name. */
function HeaderKitSwatch({ shirt, shorts }: { readonly shirt: string; readonly shorts: string }) {
  return (
    <span
      className="shrink-0 inline-flex flex-col overflow-hidden rounded-sm border border-slate-400/55"
      title="경기장 유니폼"
    >
      <span className="block h-[7px] w-2.5" style={{ backgroundColor: shirt }} />
      <span className="block h-[4px] w-2.5" style={{ backgroundColor: shorts }} />
    </span>
  );
}

/** v12.35: sky-cyan badge matching the on-pitch foot ring of the user's side. */
function HeaderUserTeamBadge() {
  return (
    <span className="shrink-0 whitespace-nowrap rounded border border-sky-300/70 bg-sky-500/25 px-1 text-[8px] sm:text-[9px] font-black leading-[13px] text-sky-100">
      내 팀
    </span>
  );
}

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

function getContrastText(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '#0f172a' : '#f8fafc';
}

/** v12.84 the in-page fullscreen's 'ESC' notice holds this long (ms), then fades over the second (~1.3 s). */
const FULLSCREEN_NOTICE_HOLD_MS = 1120;
const FULLSCREEN_NOTICE_FADE_MS = 180;

/** v12.76 the most backing pixels the pitch canvas allocates (a 1080p fullscreen at DPR ~1.5). */
const PITCH_CANVAS_MAX_BACKING_PX = 4_400_000;

// v13.0 the sprite painter's first runs are paid for before a match, while the browser idles
warmSpritePainterWhenIdle();

// v12.50 whistle beat: a short slow-motion ease (1x only) and a push-in on the foul spot
const WHISTLE_SLOWMO_SEC = 0.4;
// v12.84 `0.5 → 0.74`: a whistle is a beat, not a slow-motion
const WHISTLE_SLOWMO_MIN_PACE = 0.74;
const WHISTLE_ZOOM_BOOST = 1.1;

// v12.57 a man beaten: a brief push-in (1x only, render-only) and a soft, cool trail behind him
const TAKE_ON_ZOOM_SEC = 0.46;
const TAKE_ON_ZOOM_PUNCH = 0.06;
/** v15.0 the bodies that meet the ball with the head. */
/** v15.0 a strike strip is drawn from its contact for this long after the ball left; the strip may change this soon after */
const STRUCK_BODY_MAX_SEC = 1.2;
const STRUCK_BODY_SETTLE_SEC = 0.2;
const HEADER_BODIES: ReadonlySet<PitchSpriteAction> = new Set(
  (Object.keys(PITCH_ACTION_KEYFRAME_FX) as PitchSpriteAction[]).filter((a) =>
    PITCH_ACTION_KEYFRAME_FX[a]?.some((cue) => cue.kind === 'header_shock'),
  ),
);
const PITCH_TAKE_ON_AFTERIMAGE_TINT = '#cbd5e1';
/** 0..1: a quick rise over the first fifth, then an ease back out (timer counts down from TAKE_ON_ZOOM_SEC). */
function resolveTakeOnZoomEnvelope(timer: number): number {
  if (timer <= 0) return 0;
  const t = 1 - timer / TAKE_ON_ZOOM_SEC;
  return t < 0.2 ? t / 0.2 : Math.pow(1 - (t - 0.2) / 0.8, 2);
}

// v12.55 a live moment (a big chance as it happens): slow-motion, a push-in and letterbox bars.
// The play decides the outcome; this only changes how fast it is shown (4x skips it).
// v12.84 `0.42 → 0.5` / `0.62 → 0.7`, and only on the strike itself (resolveLiveMomentStrikeWindow)
const LIVE_MOMENT_PACE_1X = 0.5;
const LIVE_MOMENT_PACE_2X = 0.7;
const LIVE_MOMENT_ZOOM_BOOST = 0.14;
const LIVE_MOMENT_LETTERBOX_SHARE = 0.06;

/** `gain` = the eased share of the slow-motion the moment's chance has earned (v12.76). */
function resolveLiveMomentRenderDepth(sim: PitchSimState, speed: number, gain: number): number {
  if (speed === 4 || !sim.liveResolve) return 0;
  return resolveLiveMomentIntensity(sim.liveMoment, sim.simTime) * gain;
}

function resolveLiveMomentPace(sim: PitchSimState, speed: number, gain: number): number {
  const k = resolveLiveMomentRenderDepth(sim, speed, gain);
  if (k <= 0) return 1;
  const floor = speed === 1 ? LIVE_MOMENT_PACE_1X : LIVE_MOMENT_PACE_2X;
  return 1 - (1 - floor) * k;
}

// v12.50 referee kit: the classic black unless it is close to either side's shirt or keeper,
// then yellow / red / pink / cyan (the first that stands clear of all four)
const REFEREE_KIT_CANDIDATES: readonly { shirt: string; trim: string; shorts: string }[] = [
  { shirt: '#151515', trim: '#3f3f46', shorts: '#151515' },
  { shirt: '#facc15', trim: '#151515', shorts: '#151515' },
  { shirt: '#dc2626', trim: '#151515', shorts: '#151515' },
  { shirt: '#ec4899', trim: '#151515', shorts: '#151515' },
  { shirt: '#22d3ee', trim: '#0f172a', shorts: '#0f172a' },
];
const REFEREE_KIT_MIN_RGB_DIST = 120;

function resolveRefereeKit(
  homeFill: string,
  awayFill: string,
): { shirt: string; trim: string; shorts: string } {
  const avoid = [homeFill, awayFill, resolveGkPrimaryColor(homeFill), resolveGkPrimaryColor(awayFill)].map(hexToRgb);
  const clearance = (shirt: string) => {
    const c = hexToRgb(shirt);
    return Math.min(...avoid.map((d) => Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2])));
  };
  let best = REFEREE_KIT_CANDIDATES[0];
  let bestD = -1;
  for (const cand of REFEREE_KIT_CANDIDATES) {
    const d = clearance(cand.shirt);
    if (d >= REFEREE_KIT_MIN_RGB_DIST) return cand;
    if (d > bestD) {
      bestD = d;
      best = cand;
    }
  }
  return best;
}

function resolveWhistleSlowMoPace(sim: PitchSimState, speed: number): number {
  const fh = sim.foulSpotHighlight;
  if (speed !== 1 || !fh || fh.ttl <= 0) return 1;
  const age = fh.maxTtl - fh.ttl;
  if (age >= WHISTLE_SLOWMO_SEC) return 1;
  return WHISTLE_SLOWMO_MIN_PACE + (1 - WHISTLE_SLOWMO_MIN_PACE) * (age / WHISTLE_SLOWMO_SEC);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function resolveDisplayPhaseLabel(sim: PitchSimState): {
  label: string;
  isRoleHighlight: boolean;
} {
  // v12.55 a live moment names the chance, then how it ended
  const moment = sim.liveMoment;
  if (moment) {
    return {
      label: moment.outcome
        ? LIVE_MOMENT_OUTCOME_LABELS[moment.outcome]
        : `슬로모션 · ${LIVE_MOMENT_KIND_LABELS[moment.kind]}`,
      isRoleHighlight: true,
    };
  }
  if (sim.completed) return { label: '종료 휘슬', isRoleHighlight: false };
  // v15.6 while a goal is celebrated the label says so, not the move that led to it
  if (sim.director?.stage === 'reveal' && sim.director.outcome === 'goal' && sim.director.revealed) {
    return { label: LIVE_MOMENT_OUTCOME_LABELS.goal, isRoleHighlight: true };
  }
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

/** v12.88 a sprint after-image takes the runner's own kit colour (lifted a little so dark kits still read),
 * not the user-team cyan on both sides */
const trailTintCache = new Map<string, string>();
function teamTrailTint(primary: string): string {
  let tint = trailTintCache.get(primary);
  if (!tint) {
    // v15.0 paler: a red shirt at a third of its strength over green turf was a brown smudge
    tint = mixHex(primary, '#e2e8f0', 0.66);
    trailTintCache.set(primary, tint);
  }
  return tint;
}

/** v12.88 the TV view's tactical radar: bottom-left corner, ~80% of its old size */
function tacticalRadarRect(viewW: number, viewH: number): { radarW: number; radarH: number; rx: number; ry: number } {
  const isCompact = viewW < 480;
  const radarW = isCompact ? 84 : 120;
  const radarH = isCompact ? 34 : 46;
  return { radarW, radarH, rx: 6, ry: Math.round(viewH - radarH - 6) };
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
  homeStaffCoachId = null,
  awayStaffCoachId = null,
  homeEnteredAtMinute,
  awayEnteredAtMinute,
  homeHalftimeAdjusted = false,
  awayHalftimeAdjusted = false,
  homeTacticalCounterSeverity = 0,
  awayTacticalCounterSeverity = 0,
  homeTouchlineDirectives,
  awayTouchlineDirectives,
  homeMoraleBaseline,
  awayMoraleBaseline,
  homePlayerTactics,
  awayPlayerTactics,
  homeTeamStyle = null,
  awayTeamStyle = null,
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
  trailedSoFar,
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
  liveResolve = false,
  onLiveEvent,
  onAddedTimeChange,
  userSide = null,
  renderAssets = null,
  onFullscreenHudSlot,
  encourageCue = null,
  mowOverride = null,
}: PitchMatch2DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  // v12.76 fullscreen: the element itself on the Fullscreen API, a fixed full-viewport layer where the
  // browser has none (iPhone Safari); ESC / the exit button leave it either way
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [fullscreenMode, setFullscreenMode] = useState<'off' | 'native' | 'fallback'>('off');
  // v12.84 the short 'ESC' notice of the in-page fullscreen: shown, then fading, then gone (the first
  // tap or key clears it at once)
  const [fullscreenNotice, setFullscreenNotice] = useState<'off' | 'in' | 'out'>('off');
  useEffect(() => {
    if (fullscreenNotice === 'off') return;
    const t = window.setTimeout(
      () => setFullscreenNotice(fullscreenNotice === 'in' ? 'out' : 'off'),
      fullscreenNotice === 'in' ? FULLSCREEN_NOTICE_HOLD_MS : FULLSCREEN_NOTICE_FADE_MS,
    );
    return () => window.clearTimeout(t);
  }, [fullscreenNotice]);
  useEffect(() => {
    const onChange = () => {
      const native = rootRef.current !== null && document.fullscreenElement === rootRef.current;
      setFullscreenMode((m) => (native ? 'native' : m === 'native' ? 'off' : m));
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  useEffect(() => {
    if (fullscreenMode !== 'fallback') return;
    const onKey = (e: KeyboardEvent) => {
      setFullscreenNotice('off');
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      setFullscreenMode('off');
    };
    window.addEventListener('keydown', onKey, true);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prevOverflow;
    };
  }, [fullscreenMode]);
  const enterFullscreen = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    // v12.84 a mouse / trackpad screen fills the window in place: the browser's own 'press Esc' bubble
    // (3~4 s, which a page cannot shorten) never shows; our notice goes in 1.3 s or at the first tap
    const finePointer =
      typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches;
    if (finePointer) {
      setFullscreenMode('fallback');
      setFullscreenNotice('in');
      return;
    }
    if (typeof el.requestFullscreen === 'function' && document.fullscreenEnabled !== false) {
      el.requestFullscreen({ navigationUI: 'hide' }).then(
        () => setFullscreenMode('native'),
        () => setFullscreenMode('fallback'),
      );
    } else {
      setFullscreenMode('fallback');
    }
  }, []);
  const exitFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    setFullscreenMode('off');
    setFullscreenNotice('off');
  }, []);
  const isFullscreen = fullscreenMode !== 'off';
  // v12.83 two slots (the HUD row on top, the console dock under the pitch) published as one
  const hudElRef = useRef<HTMLDivElement | null>(null);
  const dockElRef = useRef<HTMLDivElement | null>(null);
  const publishHudSlot = useCallback(() => {
    const el = hudElRef.current;
    onFullscreenHudSlot?.(el ? { el, dockEl: dockElRef.current, exit: exitFullscreen } : null);
  }, [onFullscreenHudSlot, exitFullscreen]);
  const hudSlotRef = useCallback(
    (el: HTMLDivElement | null) => {
      hudElRef.current = el;
      publishHudSlot();
    },
    [publishHudSlot],
  );
  const dockSlotRef = useCallback(
    (el: HTMLDivElement | null) => {
      dockElRef.current = el;
      publishHudSlot();
    },
    [publishHudSlot],
  );
  const renderAssetsRef = useRef<PitchRenderAssetCache | null>(renderAssets);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<PitchSimState | null>(null);
  const sessionKeyRef = useRef<string | null>(null);
  /** v12.62 the last input the sim was synced to (a parent re-render with the same input does nothing) */
  const syncSigRef = useRef<string | null>(null);
  const accumulatorRef = useRef<number>(0);
  // v13.0 who wears the armband on each side (the captain the manager's phone knows)
  const captainIdsRef = useRef<{ home: string | null; away: string | null }>({ home: null, away: null });
  const playerLookupRef = useRef<Map<string, Player>>(new Map());
  /** v12.82.0 my side's counts of earlier sessions of this half (a sub or a skip starts a new one) */
  const traceCarryRef = useRef<LivePitchTrace | null>(null);

  // Header swatches show the kit actually worn on the pitch (same clash-guard result the canvas uses)
  const headerKits = resolveMatchKitColors(
    homeClub.primaryColor,
    homeClub.secondaryColor,
    awayClub.primaryColor,
    awayClub.secondaryColor,
  );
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
    onLiveEvent,
    onAddedTimeChange,
  });
  useEffect(() => {
    callbacksRef.current = {
      onMinuteChange,
      onEventReveal,
      onHighlightActiveChange,
      onLiveMetricsChange,
      onHalfComplete,
      onLiveEvent,
      onAddedTimeChange,
    };
  }, [
    onMinuteChange,
    onEventReveal,
    onHighlightActiveChange,
    onLiveMetricsChange,
    onHalfComplete,
    onLiveEvent,
    onAddedTimeChange,
  ]);

  const wakeRenderRef = useRef<(() => void) | null>(null);

  // v12.84 the touchline order cue reaches the loop through a ref (the loop is never rebuilt for it)
  const encourageCueRef = useRef<PitchEncourageCue | null>(encourageCue);
  useEffect(() => {
    encourageCueRef.current = encourageCue;
    if (encourageCue) wakeRenderRef.current?.();
  }, [encourageCue]);

  const livePropsRef = useRef({
    homeClub,
    awayClub,
    phase,
    isFullTime,
    paused,
    speed,
    finalTheme,
    viewMode,
    userSide,
    mowOverride,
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
      userSide,
      mowOverride,
    };
    wakeRenderRef.current?.();
  }, [homeClub, awayClub, phase, isFullTime, paused, speed, finalTheme, viewMode, userSide, mowOverride]);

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

  const homeTouchlineSig = `${homeTouchlineDirectives?.tempo ?? 'balanced'}|${homeTouchlineDirectives?.manMark?.markerPlayerId ?? ''}|${homeTouchlineDirectives?.manMark?.targetPlayerId ?? ''}|${homeTouchlineDirectives?.focus ?? ''}`;
  const awayTouchlineSig = `${awayTouchlineDirectives?.tempo ?? 'balanced'}|${awayTouchlineDirectives?.manMark?.markerPlayerId ?? ''}|${awayTouchlineDirectives?.manMark?.targetPlayerId ?? ''}|${awayTouchlineDirectives?.focus ?? ''}`;
  const homeStyleSig = teamStyleSignature(homeTactic, homeTeamStyle);
  const awayStyleSig = teamStyleSignature(awayTactic, awayTeamStyle);

  // Initialize or hot-sync structural simulation state ONLY when tactical/roster/session props change
  useEffect(() => {
    const homeTeamInput: PitchSimTeamInput = {
      formation: homeFormation,
      tactic: homeTactic,
      starters: homeStarters,
      chemistry: homeChemistry,
      managerTraitId: homeManagerTraitId,
      managerOvr: homeManagerOvr,
      staffCoachId: homeStaffCoachId,
      enteredAtMinute: homeEnteredAtMinute,
      halftimeAdjusted: homeHalftimeAdjusted,
      tacticalCounterSeverity: homeTacticalCounterSeverity,
      touchlineDirectives: homeTouchlineDirectives,
      playerTactics: homePlayerTactics,
      preMatchGambit: homePreMatchGambit,
      teamStyle: homeTeamStyle,
      moraleBaseline: homeMoraleBaseline,
    };
    const awayTeamInput: PitchSimTeamInput = {
      formation: awayFormation,
      tactic: awayTactic,
      starters: awayStarters,
      chemistry: awayChemistry,
      managerTraitId: awayManagerTraitId,
      managerOvr: awayManagerOvr,
      staffCoachId: awayStaffCoachId,
      enteredAtMinute: awayEnteredAtMinute,
      halftimeAdjusted: awayHalftimeAdjusted,
      tacticalCounterSeverity: awayTacticalCounterSeverity,
      touchlineDirectives: awayTouchlineDirectives,
      playerTactics: awayPlayerTactics,
      preMatchGambit: awayPreMatchGambit,
      teamStyle: awayTeamStyle,
      moraleBaseline: awayMoraleBaseline,
    };
    const t = targetsRef.current;
    const syncSig = pitchSyncSignature(homeTeamInput, awayTeamInput, scheduledEvents);

    if (sessionKeyRef.current !== simSessionKey || !simRef.current) {
      // v12.82.0 a session replaced before its end keeps what my men did in it for the half's trace
      const prevSim = simRef.current;
      const traceSide = livePropsRef.current.userSide;
      if (prevSim && !prevSim.completed && prevSim.liveResolve && traceSide) {
        traceCarryRef.current = mergeLivePitchTrace(
          traceCarryRef.current,
          extractPitchSideTrace(prevSim, traceSide === 'home'),
        );
      }
      sessionKeyRef.current = simSessionKey;
      syncSigRef.current = syncSig;
      accumulatorRef.current = 0;
      playerLookupRef.current.clear();
      for (const p of homeStarters) {
        if (p) playerLookupRef.current.set(p.id, p);
      }
      for (const p of awayStarters) {
        if (p) playerLookupRef.current.set(p.id, p);
      }
      captainIdsRef.current = {
        home: findSquadCaptain(homeStarters)?.id ?? null,
        away: findSquadCaptain(awayStarters)?.id ?? null,
      };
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
        trailedSoFar,
        isBigMatch: isBigMatch || finalTheme !== 'none',
        isKnockoutDecider,
        aggHomeBeforeMatch,
        aggAwayBeforeMatch,
        events: scheduledEvents,
        preHandledKeys,
        liveResolve,
      });
    } else if (syncSigRef.current !== syncSig) {
      syncSigRef.current = syncSig;
      for (const p of homeStarters) {
        if (p) playerLookupRef.current.set(p.id, p);
      }
      for (const p of awayStarters) {
        if (p) playerLookupRef.current.set(p.id, p);
      }
      captainIdsRef.current = {
        home: findSquadCaptain(homeStarters)?.id ?? null,
        away: findSquadCaptain(awayStarters)?.id ?? null,
      };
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
    homeStaffCoachId,
    awayStaffCoachId,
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
    homeMoraleBaseline,
    awayMoraleBaseline,
    homePlayerTactics,
    awayPlayerTactics,
    homeStyleSig,
    awayStyleSig,
    homeTeamStyle,
    awayTeamStyle,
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
    liveResolve,
  ]);

  // Fixed-Timestep Accumulator Loop + Crisp Tactical 2D Renderer
  // (v12.38.1 layout effect: the first frame is drawn before the browser's first paint, so the
  // empty canvas is never shown at kick-off or after the half-time remount)
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = container.clientWidth || 640;
    let height = container.clientHeight || 250;
    let currentDpr = resolvePitchBackingDpr(window.devicePixelRatio, width, height, PITCH_CANVAS_MAX_BACKING_PX);
    // v13.0 device pixels per art pixel of every figure (whole, or a clean half step on dense screens)
    let crispScale = 0;
    let crispScaleKey = '';
    /** v15.0 how much larger than the turf's own scale the figures are drawn (the size of the last picture) */
    let figureToWorld = 1;
    let pitchCacheCanvas: HTMLCanvasElement | null = null;
    let pitchCacheKey = '';
    const stadiumRenderer = new PitchStadiumRenderer();
    let animId = 0;
    let dirty = true;
    let lastTs = performance.now();

    // v12.38 instant start: lazy strips (on-demand frames + kick-off prewarm + a 4ms background baker);
    // a broadcast-owned cache keeps every baked strip across the half-time remount
    const sharedAssets = renderAssetsRef.current;
    const spriteCache = sharedAssets ? sharedAssets.sprites : new PitchSpriteSheetCache({ lazy: true });
    const pixelBallStrip = sharedAssets ? sharedAssets.getBallStrip() : bakePixelBallStrip();
    let essentialPrewarmed = false;
    let bakeAnimId = 0;
    const runBackgroundBake = () => {
      bakeAnimId = 0;
      if (document.hidden) return;
      if (spriteCache.stepBackgroundBake(4) > 0) {
        bakeAnimId = window.requestAnimationFrame(runBackgroundBake);
      }
    };
    const scheduleBackgroundBake = () => {
      if (bakeAnimId === 0 && spriteCache.pendingFrameCount > 0) {
        bakeAnimId = window.requestAnimationFrame(runBackgroundBake);
      }
    };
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
    // v12.85 the motion-library body each man is drawn in (render-only views, reused every frame)
    const fxMotionViews = Array.from({ length: 22 }, createMotionDrawView);
    const drawMotionViews = Array.from({ length: 22 }, createMotionDrawView);
    const refMotionView = createMotionDrawView();
    const footLockScratch: GaitFootLockShift = { x: 0, y: 0 };
    const trailMotionViews = Array.from({ length: 22 }, createMotionDrawView);
    const prevAgentFxCues: PitchFxCueId[] = Array.from(
      { length: 22 },
      () => 'none',
    );
    const prevAgentIntents: OffBallIntentId[] = Array.from(
      { length: 22 },
      () => 'hold_shape',
    );
    const sprintDustTimers = new Float32Array(22);
    // v12.52 seconds left in which a walk / jog bursting into a sprint kicks up push-off dust
    const sprintStartWindows = new Float32Array(22);
    const roleFxCooldowns = new Float32Array(22);
    // v12.55 render-only afterimages: the last few spots of a lunge / dive / burst, fading out
    const agentGhostX = new Float32Array(22 * AGENT_GHOST_SLOTS);
    const agentGhostY = new Float32Array(22 * AGENT_GHOST_SLOTS);
    const agentGhostLift = new Float32Array(22 * AGENT_GHOST_SLOTS);
    const agentGhostFrame = new Int16Array(22 * AGENT_GHOST_SLOTS);
    const agentGhostRow = new Int16Array(22 * AGENT_GHOST_SLOTS);
    // v12.78 the turn of a keeper's dive frame onto his line (0 = upright strip)
    const agentGhostRoll = new Float32Array(22 * AGENT_GHOST_SLOTS);
    const agentGhostRollW = new Float32Array(22 * AGENT_GHOST_SLOTS);
    const agentGhostRollH = new Float32Array(22 * AGENT_GHOST_SLOTS);
    const agentGhostAge = new Float32Array(22 * AGENT_GHOST_SLOTS).fill(AGENT_GHOST_MAX_AGE_SEC);
    const agentGhostSampleT = new Float32Array(22);
    // v12.84 the facing row on screen, a new one waiting to settle, and how long it has held (render-only)
    const agentShownRow = new Int16Array(22).fill(-1);
    const agentPendingRow = new Int16Array(22).fill(-1);
    const agentPendingRowT = new Float32Array(22);
    // v12.38.1 frame-synced action FX trackers (last local frame, once-cue mask, shot struck)
    const prevAgentFxFrames = new Int16Array(22).fill(-1);
    const agentFxOnceMask = new Uint32Array(22);
    const agentShotStruck = new Uint8Array(22);
    // v15.0 the ball that has just left a man: which strip he was in, and where its clock stood
    const struckAt = new Float64Array(22).fill(-1);
    const struckFrom = new Float32Array(22);
    const struckAction: (PitchSpriteAction | null)[] = Array.from({ length: 22 }, () => null);
    const struckViews = Array.from({ length: 22 }, createMotionDrawView);
    let struckShotSeq = -1;
    let struckPassSeq = -1;
    const enteredFxFrames: number[] = [];

    interface AfterimageSlot {
      active: boolean;
      entry: ReturnType<PitchSpriteSheetCache['getOrBake']> | null;
      frameIndex: number;
      row: number;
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
    /** One frame of a body in a single colour (a scratch cell: draw it before asking for the next). */
    const tintBody = (entry: BakedPitchSpriteEntry, frameIndex: number, row: number, color: string): HTMLCanvasElement | null => {
      const src = resolvePitchSpriteFrameSource(entry, frameIndex, row);
      if (!src) return null;
      if (!tintScratchCanvas) {
        tintScratchCanvas = document.createElement('canvas');
        tintScratchCanvas.width = PITCH_SPRITE_ART_CELL;
        tintScratchCanvas.height = PITCH_SPRITE_ART_CELL;
      }
      const tctx = tintScratchCanvas.getContext('2d');
      if (!tctx) return null;
      const cell = PITCH_SPRITE_ART_CELL;
      tctx.imageSmoothingEnabled = (src.scale ?? 1) !== 1;
      tctx.globalCompositeOperation = 'source-over';
      tctx.clearRect(0, 0, cell, cell);
      drawPitchSpriteSource(tctx, src, 0, 0, cell, cell);
      tctx.globalCompositeOperation = 'source-in';
      tctx.fillStyle = color;
      tctx.fillRect(0, 0, cell, cell);
      tctx.globalCompositeOperation = 'source-over';
      return tintScratchCanvas;
    };

    interface SkillGuideTrack {
      active: boolean;
      id: PitchSkillMoveId;
      isHome: boolean;
      startX: number;
      startY: number;
      endX: number;
      endY: number;
      ballStartX: number;
      ballStartY: number;
      lateralSign: -1 | 1;
      progress: number;
      fadeTtl: number;
      maxFadeTtl: number;
      points: { x: number; y: number; z: number }[];
    }
    const skillGuideState: SkillGuideTrack = {
      active: false,
      id: 'marseille_turn',
      isHome: true,
      startX: 0.5,
      startY: 0.5,
      endX: 0.5,
      endY: 0.5,
      ballStartX: 0.5,
      ballStartY: 0.5,
      lateralSign: 1,
      progress: 0,
      fadeTtl: 0,
      maxFadeTtl: 0.45,
      points: [],
    };
    interface MutableShadowPlayerInput {
      nx: number;
      ny: number;
      heightTier: StadiumShadowPlayerInput['heightTier'];
      spriteAction: PitchSpriteAction;
      facingRight: boolean;
      diveSide: number;
      liftPx: number;
      shiftX: number;
      shiftY: number;
    }
    const shadowPlayerBuffer: MutableShadowPlayerInput[] = Array.from(
      { length: 23 },
      () => ({
        nx: 0.5,
        ny: 0.5,
        heightTier: 'M',
        spriteAction: 'idle',
        facingRight: true,
        diveSide: 0,
        liftPx: 0,
        shiftX: 0,
        shiftY: 0,
      }),
    );

    // the same 22 player entries without the referee (a sim restored without one)
    const shadowPlayersOnly: MutableShadowPlayerInput[] = shadowPlayerBuffer.slice(0, 22);

    let renderImpactFlashTimer = 0;
    // v12.45 render-only hitstop (scissors volley / diving header strike): the sim clock simply
    // waits, so the tick sequence (and 1x:2x:4x determinism) is untouched
    let renderHitstopTimer = 0;
    // v13.0 the feel of a hit: seconds since the last hold, the struck frame still ringing, the scars in
    // the turf, a final's bursts waiting to go up (all render-only, fixed size)
    let sinceHitstop = 99;
    let ringingFrame: 'left' | 'right' | null = null;
    let ringingAge = 99;
    const turfScars = new TurfScarLayer();
    const ballTrailPts: TrailScreenPoint[] = [];
    const skyBursts: { at: FinalSkyBurst; wait: number }[] = [];
    /** just under the top of what the camera shows */
    let skyBurstY = 0;
    let finalPaperLeft = -1;
    let finalPaperTick = 0;
    let finalPaperSeq = 0;
    const calmQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    const isCalm = () => calmQuery?.matches === true;
    const holdOnHit = (kind: ImpactHitstopKind, curSpeed: 1 | 2 | 4, paceMs = 0) => {
      if (sinceHitstop < resolveImpactHoldGapSec(kind)) return;
      const hold = resolveImpactHitstopSec(kind, curSpeed, isCalm(), paceMs);
      if (hold <= 0) return;
      renderHitstopTimer = Math.max(renderHitstopTimer, hold);
      sinceHitstop = 0;
    };
    /** One thump of the frame, the way the ball went (none for anyone who asked for less motion). */
    const punchCamera = (kind: PitchMicroShakeKind, curSpeed: 1 | 2 | 4, along?: number) => {
      if (!isCalm()) triggerMicroCameraShake(cameraState, kind, curSpeed, along);
    };
    // v15.0 the bodies that took a hit shiver on the spot (one entry per man, home then away), the ball
    // goes flat and springs back; both run on the picture's clock, so they play on through the hold
    const joltAge = new Float32Array(22).fill(9);
    const joltAmp = new Float32Array(22);
    const joltWhite = new Uint8Array(22);
    let ballPunchAge = 9;
    let ballPunchAngle = 0;
    let ballPunchPower = 0;
    let ballPunchHold = 0;
    /** the last man who had the ball (-1: nobody yet) */
    let lastOwnerFlat = -1;
    const agentAt = (sim: PitchSimState, flat: number) => (flat < 11 ? sim.homeAgents[flat] : sim.awayAgents[flat - 11]);
    const metresApart = (a: SimVec2, b: SimVec2) => Math.hypot((a.x - b.x) * PITCH_LENGTH_M, (a.y - b.y) * PITCH_WIDTH_M);
    const joltBody = (flat: number, amp: number, white: boolean, curSpeed: 1 | 2 | 4) => {
      if (flat < 0 || flat > 21 || curSpeed === 4 || isCalm()) return;
      joltAge[flat] = 0;
      joltAmp[flat] = curSpeed === 2 ? amp * 0.6 : amp;
      joltWhite[flat] = white ? 1 : 0;
    };
    const punchBall = (angle: number, power: number, curSpeed: 1 | 2 | 4) => {
      if (curSpeed === 4 || isCalm()) return;
      ballPunchAge = 0;
      ballPunchAngle = angle;
      ballPunchPower = power;
      ballPunchHold = renderHitstopTimer;
    };
    // the bursts of a contact with the ball wait for the ball to be drawn, and go off exactly where it is
    // (in the keeper's gloves, on the boot, against the net)
    interface BallBurst {
      kind: 'hit_star' | 'strike_grain';
      angle: number;
      tone: ImpactToneId;
      sizeMult: number;
      count: number;
      speedMult: 1 | 2 | 4;
    }
    const ballBursts: BallBurst[] = [];
    let ballDrawnX = 0;
    let ballDrawnY = 0;
    let redrawBall: (() => void) | null = null;
    // a ball being headed is drawn up at the head (how far, 0..1, and the head's height in rig px)
    let headPull = 0;
    let headPullLift = 0;
    const ballCarry = createBallCarry();
    /** how far the carrier's name is let down to clear a ball played toward the lens (css px, eased) */
    let carrierPillDrop = 0;
    const ballCarryView = createMotionDrawView();
    const ballCarryLock = { x: 0, y: 0 };
    const burstOffBall = (
      angle: number,
      tone: ImpactToneId,
      sizeMult: number,
      grains: number,
      curSpeed: 1 | 2 | 4,
    ) => {
      if (curSpeed === 4) return;
      ballBursts.push({ kind: 'hit_star', angle, tone, sizeMult, count: 1, speedMult: curSpeed });
      if (grains > 0) {
        ballBursts.push({ kind: 'strike_grain', angle, tone, sizeMult: 0.8 + sizeMult * 0.3, count: grains, speedMult: curSpeed });
      }
    };
    /** The duel on the ball, kept a tick longer than the sim does: how it ended is felt. */
    let duelCarrier = -1;
    let duelDefender = -1;
    let duelInAir = false;
    let lastTackleAt = -1;
    /** One man takes the ball off another (or takes the man): the tackle bites. */
    const landTackle = (sim: PitchSimState, winner: number, loser: number, curSpeed: 1 | 2 | 4) => {
      const w = agentAt(sim, winner);
      const l = agentAt(sim, loser);
      if (!w || !l || (sim.simTime >= lastTackleAt && sim.simTime - lastTackleAt < TACKLE_ONCE_SEC)) return;
      lastTackleAt = sim.simTime;
      const slide =
        TURF_SCAR_BODIES.has(w.motionVariant ?? w.spriteAction) ||
        TURF_SCAR_BODIES.has(w.spriteAction) ||
        w.spriteAction.startsWith('foul_');
      const angle = Math.atan2(l.y - w.y, l.x - w.x);
      holdOnHit('tackle', curSpeed);
      burstOffBall(angle, 'tackle', slide ? 1.05 : 0.72, slide ? 5 : 3, curSpeed);
      fxPool.spawn({ kind: 'turf_shard', x: sim.ball.x, y: sim.ball.y, angle, count: slide ? 6 : 3, speedMult: curSpeed });
      fxPool.spawn({ kind: 'puff_cloud', x: sim.ball.x, y: sim.ball.y, angle, count: slide ? 4 : 2, speedMult: curSpeed });
      joltBody(loser, slide ? 3 : 2, true, curSpeed);
      if (slide) {
        fxPool.spawn({ kind: 'ground_ring', x: sim.ball.x, y: sim.ball.y, speedMult: curSpeed });
        punchCamera('tackle', curSpeed, angle);
      }
    };
    /** In the net: the burst where the mesh caught it, light thrown back out toward the pitch. */
    const landGoal = (goalX: number, curSpeed: 1 | 2 | 4) => {
      holdOnHit('goal', curSpeed);
      burstOffBall(goalX > 0.5 ? Math.PI : 0, 'net', 1.9, 9, curSpeed);
    };
    /** The ball met a glove: the arc the glove swept, thrown back the way the ball came. */
    const spawnSaveArc = (sim: PitchSimState, x: number, y: number, curSpeed: 1 | 2 | 4) => {
      const back = x > 0.5 ? Math.PI : 0;
      joltBody(x > 0.5 ? 11 : 0, 3, true, curSpeed);
      punchBall(back, 0.9, curSpeed);
      burstOffBall(back, 'save', 1.15, 6, curSpeed);
      fxPool.spawn({ kind: 'save_arc', x, y, z: sim.ball.z, angle: back, speedMult: curSpeed });
    };
    /** Off the frame: sparks back into play, the bar left ringing. */
    const strikeWoodwork = (sim: PitchSimState, x: number, y: number, curSpeed: 1 | 2 | 4) => {
      fxPool.spawn({ kind: 'metal_spark', x, y, z: sim.ball.z, angle: x > 0.5 ? Math.PI : 0, speedMult: curSpeed });
      burstOffBall(x > 0.5 ? Math.PI : 0, 'metal', 1.3, 0, curSpeed);
      ringingFrame = x > 0.5 ? 'right' : 'left';
      ringingAge = 0;
      holdOnHit('woodwork', curSpeed);
    };
    const celebrateFinal = (goalX: number, curSpeed: 1 | 2 | 4) => {
      const theme = livePropsRef.current.finalTheme ?? 'none';
      if (theme === 'none' || curSpeed === 4 || isCalm()) return;
      skyBursts.length = 0;
      for (const b of planFinalGoalBursts(goalX, theme)) skyBursts.push({ at: b, wait: b.delaySec });
    };
    let prevThrowInReleaseMask = 0;
    let prevBallZ = 0;
    let oneTwoFlashTimer = 0;
    // v12.76 the eased share of the slow-motion the live moment's chance has earned
    let liveMomentGain = 0;
    // v12.84 the same share, kept for the strike in flight and its outcome beat only (the pace)
    let liveMomentPaceGain = 0;
    let oneTwoFlashFrom: SimVec2 = { x: 0.5, y: 0.5 };
    let oneTwoFlashTo: SimVec2 = { x: 0.5, y: 0.5 };
    let prevOneTwoActive = false;
    let prevDuelActive = false;

    let prevBallFxCue: PitchFxCueId = 'none';
    // v12.33 edge trackers: shot strike bursts, 50:50 spark ticks, through-ball landing rings
    let prevShotStrikeSeq = 0;
    let prevPassLaunchSeq = 0;
    /** v12.58 playback speed the effects were last stepped at (entering 4x clears the 1x / 2x leftovers once). */
    let lastFxSpeed: 1 | 2 | 4 = 1;
    let prevDuelSparkTicks = 0;
    let lastDuelSparkFxAt = -1;
    // v12.84 the touchline order pulse now showing (real-time age, independent of the match clock)
    let encFx: { kind: PitchEncourageKind; isHome: boolean; playerId?: string; label: string; age: number } | null = null;
    let lastEncSeq = -1;
    /** Draws the order's rings under one man (if the pulse reached him); `u` is one screen pixel unit. */
    const drawEncourageRings = (
      cx: number,
      cy: number,
      baseR: number,
      u: number,
      isHome: boolean,
      playerId: string,
      pitchX: number,
    ) => {
      const fx = encFx;
      if (!fx || fx.isHome !== isHome) return;
      if (fx.kind === 'player' && fx.playerId !== playerId) return;
      const delay = fx.kind === 'player' ? 0 : resolveEncourageDepth(pitchX, isHome) * ENCOURAGE_LINE_STAGGER_SEC * 4;
      const rings = resolveEncourageRings(fx.age, delay, fx.kind);
      if (rings.length === 0) return;
      const pal = ENCOURAGE_FX_PALETTE[fx.kind];
      ctx.save();
      for (let r = 0; r < rings.length; r += 1) {
        const ring = rings[r];
        const rx = baseR * ring.radiusMul;
        const ry = Math.max(2, rx * 0.46);
        // a thin dark underline so the colour reads on the turf (no glow)
        ctx.globalAlpha = ring.alpha * 0.5;
        ctx.strokeStyle = 'rgba(6, 14, 28, 1)';
        ctx.lineWidth = Math.max(1, ring.width * u) + Math.max(1, u) * 1.5;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = ring.alpha;
        ctx.strokeStyle = pal.ring;
        ctx.lineWidth = Math.max(1, ring.width * u);
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        if (r === 0) {
          ctx.globalAlpha = ring.alpha * 0.75;
          ctx.strokeStyle = pal.core;
          ctx.lineWidth = Math.max(1, u) * 1.25;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx * 0.8, ry * 0.8, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    };
    /** The order's label chip, top-left of the pitch (screen space): in quickly, held, out. */
    const drawEncourageChip = (topY: number) => {
      const fx = encFx;
      if (!fx) return;
      const a = resolveEncourageChipAlpha(fx.age, fx.kind);
      if (a <= 0.01) return;
      const pal = ENCOURAGE_FX_PALETTE[fx.kind];
      ctx.save();
      ctx.font = '700 11px system-ui, sans-serif';
      const textW = Math.ceil(ctx.measureText(fx.label).width);
      const h = 20;
      const w = textW + 26;
      const x = Math.round(10 - (1 - a) * 6);
      const y = Math.round(topY);
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(10, 18, 34, 0.9)';
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, h / 2);
      ctx.fill();
      ctx.globalAlpha = a * 0.6;
      ctx.strokeStyle = pal.chip;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.globalAlpha = a;
      ctx.fillStyle = pal.chip;
      ctx.fillRect(x + 8, y + 7, 6, 6);
      ctx.fillStyle = '#e2e8f0';
      ctx.textBaseline = 'middle';
      ctx.fillText(fx.label, x + 19, y + h / 2 + 0.5);
      ctx.restore();
    };
    let prevPassArcRef: PitchSimState['passArc'] = null;
    let ballFxTrailTimer = 0;
    let prevShotTraumaSig = '';
    let prevRevealTraumaKey = '';
    // Crowd excitement (0..1) driving the terrace cheer wave & camera-flash storm (decays ~0.32/s)
    let crowdExcitement = 0;
    // v12.85 the LED boards show the scoring side's colour for a few seconds after a goal
    let ledGoalIsHome = false;
    let ledGoalAt = -1;
    const ledGoalBoard = { color: '', age: 0 };
    // v12.85 name pill text widths (measureText once per name and font, not twice a frame per pill)
    const namePillWidthCache = new Map<string, number>();
    const namePillFocalWidthCache = new Map<string, number>();
    // v12.57 the event feed: sound and the live-play impact effects (read-only on the sim, no RNG)
    const eventFeed = createPitchMatchEventFeed();
    const feedEvents: PitchFeedEvent[] = [];
    let feedSim: PitchSimState | null = null;
    // v12.71 the crowd director: side, score, clock and match context -> reactions and the bed level,
    // counted in match time so 1x / 2x / 4x and the tactical view hear the same crowd
    let crowdDirector: CrowdDirectorState | null = null;
    // v13.0 the slides, shoulders, falls and gloves the feed does not report
    let contactSounds = createContactSoundMemory();
    const contactCues: PitchContactCue[] = [];
    let crowdBed = 0;
    const makeCrowdDirector = (s: PitchSimState) =>
      createCrowdDirector({
        userSide: livePropsRef.current.userSide ?? null,
        bigMatch: s.isBigMatch,
        derby: isPitchDerby(s.homeTeamId, s.awayTeamId),
        neutral: (livePropsRef.current.finalTheme ?? 'none') !== 'none',
        knockoutDecider: s.isKnockoutDecider,
      });
    let sfxActive = false;
    pitchMatchSfx.prepare();
    let takeOnZoomTimer = 0;
    const takeOnTrailTimers = new Float32Array(22);
    let prevBallOwnerSig = '';
    let cometTailTimer = 0;
    let prevTrackedViewMode: PitchViewMode = livePropsRef.current.viewMode;

    interface YSortEntry {
      kind: 'agent' | 'ball' | 'referee';
      isHome: boolean;
      idx: number;
      sortY: number;
      ix: number;
      iy: number;
    }
    let heldBallKeeper: PlayerAgentState | null = null;
    let heldBallThrower: PlayerAgentState | null = null;
    let heldBallScale = HELD_BALL_DRAW_SCALE;
    let heldBallScreen: { x: number; y: number } | null = null;
    let heldBallGrip: {
      entry: BakedPitchSpriteEntry;
      frameIndex: number;
      row: number;
      footX: number;
      footY: number;
      scale: number;
      grips: readonly { readonly x: number; readonly y: number }[];
    } | null = null;
    const ySortBuffer: YSortEntry[] = Array.from({ length: 24 }, (_, i) =>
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
            kind: i === 22 ? 'ball' : 'referee',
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
      homeShorts: '#172030',
      awayFill: '#f8fafc',
      awayStroke: '#0f172a',
      awayText: '#0f172a',
      awayShorts: '#e2e8f0',
    };
    let cachedRefereeKit = REFEREE_KIT_CANDIDATES[0];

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
      // v12.88 layout size, not the painted box: during a modal's scale-in entrance a bounding rect
      // is 98.5% of it, and the canvas stayed resampled (soft pixels) for the whole half
      const rect = container.getBoundingClientRect();
      width = Math.max(240, Math.round(container.clientWidth || rect.width));
      height = Math.max(140, Math.round(container.clientHeight || rect.height));
      // v12.76 a big fullscreen keeps its backing store under PITCH_CANVAS_MAX_BACKING_PX (DPR eases down)
      // v13.0 a dense phone screen gets its own ratio (a 2x canvas on a 3x screen made uneven dots)
      currentDpr = resolvePitchBackingDpr(window.devicePixelRatio, width, height, PITCH_CANVAS_MAX_BACKING_PX);
      canvas.width = Math.round(width * currentDpr);
      canvas.height = Math.round(height * currentDpr);
      pitchCacheKey = '';
      ctx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);
      wakeRender();
    };

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        wakeRender();
        if (essentialPrewarmed) scheduleBackgroundBake();
      } else if (animId !== 0) {
        window.cancelAnimationFrame(animId);
        animId = 0;
      }
    };

    let activeLoopSession: string | null = null;
    let lastNotifiedMin = -1;
    let lastNotifiedHighlight = false;
    let lastNotifiedHighlightMin: number | null = null;
    let lastNotifiedBigChance = false;
    let lastAddedTimeSig = '';
    let lastCompletedSession: string | null = null;
    let lastBadgeLabel = '후방 빌드업';
    let lastBadgeHome = true;
    let lastMetricsSig = '';
    let lastMetricsEmitMs = 0;
    const emittedReveals = new Set<string>();
    let emittedLiveEvents = 0;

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

    const drawSkillTrajectoryGuide = (
      gctx: CanvasRenderingContext2D,
      proj: ReturnType<typeof computeCameraProjection>,
      guide: SkillGuideTrack,
    ) => {
      if (!guide.active || guide.fadeTtl <= 0.01) return;
      const alphaFade = Math.max(0, Math.min(1, guide.fadeTtl / guide.maxFadeTtl));
      const pStart = proj.pitchToScreen(guide.ballStartX, guide.ballStartY);
      const lastPt =
        guide.points.length > 0
          ? guide.points[guide.points.length - 1]
          : { x: guide.endX, y: guide.endY, z: 0 };
      const pCurr = proj.pitchToScreen(lastPt.x, lastPt.y);
      const pEnd = proj.pitchToScreen(guide.endX, guide.endY);

      gctx.save();
      gctx.lineCap = 'round';
      gctx.globalAlpha = alphaFade * 0.72;

      if (
        guide.id === 'marseille_turn' ||
        guide.id === 'cruyff_turn' ||
        guide.id === 'mcgeady_spin' ||
        guide.id === 'berbatov_turn' ||
        guide.id === 'scoop_turn'
      ) {
        const rx = 11 * proj.pixelScale;
        const ry = 5.5 * proj.pixelScale;
        const baseAng = guide.isHome ? 0 : Math.PI;
        const spinArc = baseAng + guide.progress * Math.PI * 2 * guide.lateralSign;
        gctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
        gctx.lineWidth = Math.max(1.2, 1.5 * proj.pixelScale);
        gctx.setLineDash([3 * proj.pixelScale, 2.5 * proj.pixelScale]);
        gctx.beginPath();
        gctx.ellipse(pCurr.x, pCurr.y, rx, ry, 0, spinArc, spinArc + Math.PI * 1.35);
        gctx.stroke();
        gctx.setLineDash([]);
        gctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
        gctx.beginPath();
        gctx.moveTo(pCurr.x, pCurr.y);
        gctx.lineTo(pEnd.x, pEnd.y);
        gctx.stroke();
      } else if (guide.id === 'sombrero_flick') {
        // Ground turf trace + lifted parabolic dotted arc
        gctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
        gctx.lineWidth = Math.max(1, 1.1 * proj.pixelScale);
        gctx.setLineDash([2.5 * proj.pixelScale, 3 * proj.pixelScale]);
        gctx.beginPath();
        gctx.moveTo(pStart.x, pStart.y);
        gctx.lineTo(pEnd.x, pEnd.y);
        gctx.stroke();

        gctx.strokeStyle = 'rgba(253, 224, 71, 0.88)';
        gctx.lineWidth = Math.max(1.3, 1.6 * proj.pixelScale);
        gctx.setLineDash([3 * proj.pixelScale, 3 * proj.pixelScale]);
        gctx.beginPath();
        if (guide.points.length >= 2) {
          for (let i = 0; i < guide.points.length; i += 1) {
            const pt = guide.points[i];
            const sp = proj.pitchToScreen(pt.x, pt.y);
            const syLift = sp.y - resolvePitchBallLiftPx(pt.z) * proj.pixelScale;
            if (i === 0) gctx.moveTo(sp.x, syLift);
            else gctx.lineTo(sp.x, syLift);
          }
        } else {
          gctx.moveTo(pStart.x, pStart.y);
          gctx.quadraticCurveTo(
            (pStart.x + pEnd.x) * 0.5,
            Math.min(pStart.y, pEnd.y) - 19 * proj.pixelScale,
            pEnd.x,
            pEnd.y,
          );
        }
        gctx.stroke();
      } else if (guide.id === 'nutmeg_poke') {
        const ang = Math.atan2(pEnd.y - pStart.y, pEnd.x - pStart.x);
        const tipX = pStart.x + Math.cos(ang) * Math.max(18 * proj.pixelScale, Math.hypot(pEnd.x - pStart.x, pEnd.y - pStart.y));
        const tipY = pStart.y + Math.sin(ang) * Math.max(18 * proj.pixelScale, Math.hypot(pEnd.x - pStart.x, pEnd.y - pStart.y));
        gctx.strokeStyle = 'rgba(253, 224, 71, 0.86)';
        gctx.lineWidth = Math.max(1.3, 1.6 * proj.pixelScale);
        gctx.setLineDash([4 * proj.pixelScale, 2.5 * proj.pixelScale]);
        gctx.beginPath();
        gctx.moveTo(pStart.x, pStart.y);
        gctx.lineTo(tipX, tipY);
        gctx.stroke();
      } else if (guide.id === 'phantom_dribble') {
        gctx.strokeStyle = 'rgba(56, 189, 248, 0.82)';
        gctx.lineWidth = Math.max(1.3, 1.5 * proj.pixelScale);
        gctx.setLineDash([4 * proj.pixelScale, 2.5 * proj.pixelScale]);
        gctx.beginPath();
        const midX = (pStart.x + pEnd.x) * 0.5;
        const latOff = guide.lateralSign * 10 * proj.pixelScale;
        gctx.moveTo(pStart.x, pStart.y);
        gctx.lineTo(midX, pStart.y + latOff);
        gctx.lineTo(pEnd.x, pEnd.y);
        gctx.stroke();
      } else if (guide.id === 'elastico') {
        // S-curve ball whip path
        const dx = pEnd.x - pStart.x;
        const dy = pEnd.y - pStart.y;
        const swing = guide.lateralSign * 11 * proj.pixelScale;
        gctx.strokeStyle = 'rgba(56, 189, 248, 0.84)';
        gctx.lineWidth = Math.max(1.3, 1.6 * proj.pixelScale);
        gctx.beginPath();
        gctx.moveTo(pStart.x, pStart.y);
        gctx.bezierCurveTo(
          pStart.x + dx * 0.35,
          pStart.y - swing,
          pStart.x + dx * 0.65,
          pStart.y + dy + swing * 1.15,
          pEnd.x,
          pEnd.y,
        );
        gctx.stroke();
      } else {
        // stepover_burst / body_feint_drop subtle recorded path + directional tip
        gctx.strokeStyle = 'rgba(56, 189, 248, 0.76)';
        gctx.lineWidth = Math.max(1.2, 1.4 * proj.pixelScale);
        gctx.setLineDash([3 * proj.pixelScale, 2.5 * proj.pixelScale]);
        gctx.beginPath();
        if (guide.points.length >= 2) {
          for (let i = 0; i < guide.points.length; i += 1) {
            const sp = proj.pitchToScreen(guide.points[i].x, guide.points[i].y);
            if (i === 0) gctx.moveTo(sp.x, sp.y);
            else gctx.lineTo(sp.x, sp.y);
          }
        } else {
          const midX = (pStart.x + pEnd.x) * 0.5;
          const midY = (pStart.y + pEnd.y) * 0.5 + guide.lateralSign * 7 * proj.pixelScale;
          gctx.moveTo(pStart.x, pStart.y);
          gctx.quadraticCurveTo(midX, midY, pEnd.x, pEnd.y);
        }
        gctx.stroke();
      }
      gctx.restore();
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
      // v12.88 docked in the bottom-left corner at a smaller size: the old bottom-centre slot sat on the
      // halfway line and hid the players there
      const { radarW, radarH, rx, ry } = tacticalRadarRect(viewW, viewH);
      const pad = isCompact ? 3 : 4;
      const px0 = rx + pad;
      const py0 = ry + pad;
      const pwR = radarW - pad * 2;
      const phR = radarH - pad * 2;

      const bx = lerp(sim.ball.prevX, sim.ball.x, alpha);
      const by = lerp(sim.ball.prevY, sim.ball.y, alpha);
      const ballScreen = proj.pitchToScreen(bx, by);
      // v12.68.0: fade smoothly as the ball approaches the radar (no on/off pop), so bottom-line
      // crosses and throw-ins stay readable behind it.
      const radarGapX = Math.max(rx - ballScreen.x, 0, ballScreen.x - (rx + radarW));
      const radarGapY = Math.max(ry - ballScreen.y, 0, ballScreen.y - (ry + radarH));
      const radarGap = Math.hypot(radarGapX, radarGapY);
      const radarFadeT = Math.min(1, radarGap / (isCompact ? 70 : 96));
      const radarFade = radarFadeT * radarFadeT * (3 - 2 * radarFadeT);

      rctx.save();
      rctx.globalAlpha = 0.28 + 0.64 * radarFade;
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
          if (a.absent) continue;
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

    /** a man slower than this (m/s) stands over the ball */
    const BALL_CARRY_RUN_MS = 0.8;
    /** the ball has left somebody since the last tick: he is drawn at the contact, not winding up to it */
    const noteStrikes = (sim: PitchSimState) => {
      const passSeq = sim.passLaunchSeq ?? 0;
      const isNew = sim.shotStrikeSeq !== struckShotSeq || passSeq !== struckPassSeq;
      const isFirst = struckShotSeq < 0;
      struckShotSeq = sim.shotStrikeSeq;
      struckPassSeq = passSeq;
      if (!isNew || isFirst || sim.ball.lastTouchIdx < 0 || sim.ball.lastTouchIdx > 10) return;
      const flat = (sim.ball.lastTouchTeamIsHome ? 0 : 11) + sim.ball.lastTouchIdx;
      struckAt[flat] = sim.simTime;
      struckAction[flat] = null;
    };

    type DrawnBody = Parameters<typeof resolveAgentSpriteFrame>[0];
    /** the body a man is drawn in, its clock moved on to the contact if the ball has just left him */
    const struckBody = (sim: PitchSimState, flat: number, body: DrawnBody): DrawnBody => {
      if (struckAt[flat] < 0) return body;
      const since = sim.simTime - struckAt[flat];
      if (since < 0 || since > STRUCK_BODY_MAX_SEC || (struckAction[flat] !== body.spriteAction && since > STRUCK_BODY_SETTLE_SEC)) {
        struckAt[flat] = -1;
        return body;
      }
      if (struckAction[flat] !== body.spriteAction) {
        struckAction[flat] = body.spriteAction;
        struckFrom[flat] = body.spriteAnimTimer;
      }
      const timer = resolveStruckTimer(body.spriteAction, body.spriteAnimTimer, struckFrom[flat]);
      if (timer === body.spriteAnimTimer) return body;
      const out = struckViews[flat];
      out.spriteAction = body.spriteAction;
      out.spriteAnimTimer = timer;
      out.facingRight = body.facingRight;
      out.spriteRow = body.spriteRow;
      out.animPhase = body.animPhase;
      out.vx = body.vx ?? 0;
      out.vy = body.vy ?? 0;
      return out;
    };

    const syncEdgeTrackersToSim = (sim: PitchSimState) => {
      for (let i = 0; i < 11; i += 1) {
        const ha = sim.homeAgents[i];
        const aa = sim.awayAgents[i];
        prevAgentActions[i] = ha.spriteAction;
        prevAgentActions[11 + i] = aa.spriteAction;
        prevAgentFxCues[i] = ha.fxCue;
        prevAgentFxCues[11 + i] = aa.fxCue;
        prevAgentIntents[i] = ha.offBallIntent;
        prevAgentIntents[11 + i] = aa.offBallIntent;
      }
      sprintDustTimers.fill(0);
      sprintStartWindows.fill(0);
      roleFxCooldowns.fill(0);
      agentGhostAge.fill(AGENT_GHOST_MAX_AGE_SEC);
      agentShownRow.fill(-1);
      agentPendingRow.fill(-1);
      prevAgentFxFrames.fill(-1);
      agentFxOnceMask.fill(0);
      agentShotStruck.fill(0);
      prevThrowInReleaseMask = 0;
      joltAge.fill(9);
      ballPunchAge = 9;
      ballBursts.length = 0;
      lastOwnerFlat = -1;
      duelCarrier = -1;
      lastTackleAt = -1;
      headPull = 0;
      for (let s = 0; s < afterimageSlots.length; s += 1) {
        afterimageSlots[s].active = false;
      }
      skillGuideState.active = false;
      skillGuideState.points.length = 0;
      prevBallZ = sim.ball.z;
      prevOneTwoActive = sim.oneTwoWall.active;
      prevDuelActive = Boolean(sim.activeDuel);
      prevBallFxCue = sim.ball.fxCue;
      prevShotStrikeSeq = sim.shotStrikeSeq;
      prevPassLaunchSeq = sim.passLaunchSeq ?? 0;
      prevDuelSparkTicks = sim.stats.duelSparkTicks;
      lastDuelSparkFxAt = -1;
      prevPassArcRef = sim.passArc;
      prevShotTraumaSig = sim.director
        ? `${sim.director.key}:${sim.director.stage}:${sim.director.shotStyle ?? ''}`
        : '';
      prevRevealTraumaKey =
        sim.director?.stage === 'reveal'
          ? `${sim.director.key}:${sim.director.outcome}`
          : '';
    };

    // v12.57 the outcome bursts for open play (a scripted scene's reveal draws its own), and the
    // take-on: a soft trail behind the dribbler, grass flicking up, a breath of wind, a brief push-in
    const applyFeedImpactFx = (
      sim: PitchSimState,
      events: readonly PitchFeedEvent[],
      curSpeed: 1 | 2 | 4,
    ) => {
      const scripted =
        sim.director?.stage === 'reveal' || sim.director?.stage === 'shot_flight';
      if (curSpeed === 4) {
        // v12.58 4x is light: the goal flash and the save burst only (no shake, no screen flash)
        if (scripted) return;
        for (const e of events) {
          if (e.kind === 'goal') fxPool.spawn({ kind: 'impact_flash', x: e.x, y: e.y, z: Math.max(0.08, sim.ball.z), speedMult: 4 });
          else if (e.kind === 'save') fxPool.spawn({ kind: 'save_starburst', x: e.x, y: e.y, z: sim.ball.z, speedMult: 4 });
        }
        return;
      }
      for (const e of events) {
        if (e.kind === 'take_on') {
          if (e.actorIdx >= 0 && e.actorIdx < 11) {
            const flat = (e.isHome ? 0 : 11) + e.actorIdx;
            takeOnTrailTimers[flat] = curSpeed === 2 ? 0.22 : 0.34;
            const ag = (e.isHome ? sim.homeAgents : sim.awayAgents)[e.actorIdx];
            const runAngle = ag ? Math.atan2(ag.vy, ag.vx) : 0;
            fxPool.spawn({
              kind: 'turf_spray',
              x: e.x,
              y: e.y,
              angle: runAngle + Math.PI,
              count: e.chain >= 2 ? 4 : 3,
              speedMult: curSpeed,
            });
            fxPool.spawn({
              kind: 'speed_lines',
              x: ag ? ag.x : e.x,
              y: ag ? ag.y : e.y,
              angle: runAngle,
              color: '#e2e8f0',
              sizeMult: 0.8,
              speedMult: curSpeed,
            });
          }
          if (curSpeed === 1) takeOnZoomTimer = TAKE_ON_ZOOM_SEC;
          continue;
        }
        if (scripted) continue;
        if (e.kind === 'goal') {
          crowdExcitement = 1;
          ledGoalIsHome = e.isHome;
          ledGoalAt = sim.simTime;
          fxPool.spawn({ kind: 'goal_confetti', x: e.x, y: e.y, z: Math.max(0.08, sim.ball.z), speedMult: curSpeed });
          landGoal(e.x, curSpeed);
          punchCamera('goal', curSpeed, e.isHome ? 0 : Math.PI);
          renderImpactFlashTimer = 0.06;
          celebrateFinal(e.x > 0.5 ? 1 : 0, curSpeed);
        } else if (e.kind === 'save') {
          crowdExcitement = Math.max(crowdExcitement, 0.8);
          spawnSaveArc(sim, e.x, e.y, curSpeed);
          holdOnHit('save', curSpeed);
          punchCamera('gk_save', curSpeed, e.x > 0.5 ? 0 : Math.PI);
          renderImpactFlashTimer = 0.05;
        } else if (e.kind === 'woodwork') {
          crowdExcitement = Math.max(crowdExcitement, 0.6);
          fxPool.spawn({ kind: 'woodwork_spark', x: e.x, y: e.y, z: sim.ball.z, speedMult: curSpeed });
          fxPool.spawn({ kind: 'impact_flash', x: e.x, y: e.y, z: sim.ball.z, speedMult: curSpeed });
          strikeWoodwork(sim, e.x, e.y, curSpeed);
          punchCamera('woodwork', curSpeed, e.x > 0.5 ? 0 : Math.PI);
          renderImpactFlashTimer = 0.056;
        } else if (e.kind === 'big_chance') {
          crowdExcitement = Math.max(crowdExcitement, 0.5);
        } else if (e.kind === 'steal') {
          const winner = sim.ball.ownerIdx !== null ? (sim.ball.ownerTeamIsHome ? 0 : 11) + sim.ball.ownerIdx : -1;
          if (winner < 0 || winner % 11 === 0 || lastOwnerFlat < 0 || winner < 11 === lastOwnerFlat < 11) continue;
          if (metresApart(agentAt(sim, winner), agentAt(sim, lastOwnerFlat)) <= TACKLE_CONTACT_M) {
            landTackle(sim, winner, lastOwnerFlat, curSpeed);
          }
        } else if (e.kind === 'block') {
          // in the way of a shot: it cracks off him
          const side = e.shooterIsHome ? 11 : 0;
          let man = -1;
          let near = TACKLE_CONTACT_M;
          for (let i = 1; i < 11; i += 1) {
            const d = metresApart(agentAt(sim, side + i), e);
            if (d < near) {
              near = d;
              man = side + i;
            }
          }
          holdOnHit('tackle', curSpeed);
          burstOffBall(Math.atan2(sim.ball.vy, sim.ball.vx), 'touch', 1.05, 5, curSpeed);
          joltBody(man, 3, true, curSpeed);
          punchBall(Math.atan2(sim.ball.vy, sim.ball.vx), 0.7, curSpeed);
        }
      }
    };

    const processPixelEffectsAndTrauma = (
      sim: PitchSimState,
      stepDt: number,
      curSpeed: 1 | 2 | 4,
    ) => {
      if (curSpeed === 4) {
        // v12.58 4x is light, not bare: what was on screen from 1x / 2x goes once, then the strike arc
        // (or the header shock) of each shot is the one effect drawn while play runs at 4x
        if (lastFxSpeed !== 4) fxPool.clear();
        turfScars.clear();
        skyBursts.length = 0;
        lastFxSpeed = 4;
        prevPassLaunchSeq = sim.passLaunchSeq ?? 0;
        if (sim.shotStrikeSeq !== prevShotStrikeSeq) {
          fxPool.spawn({
            kind: sim.ball.shotStyle === 'power_header' ? 'header_shock' : 'kick_arc',
            x: sim.ball.x,
            y: sim.ball.y,
            z: sim.ball.shotStyle === 'power_header' ? sim.ball.z : 0,
            angle: Math.atan2(sim.ball.vy, sim.ball.vx),
            speedMult: 4,
          });
        }
        for (let s = 0; s < afterimageSlots.length; s += 1) {
          afterimageSlots[s].active = false;
        }
        skillGuideState.active = false;
        skillGuideState.points.length = 0;
        cameraState.trauma = 0;
        renderImpactFlashTimer = 0;
        agentGhostAge.fill(AGENT_GHOST_MAX_AGE_SEC);
        prevThrowInReleaseMask = 0;
        oneTwoFlashTimer = 0;
        syncEdgeTrackersToSim(sim);
        headPull = 0;
        return;
      }
      let headedPull = 0;
      let headedLift = headPullLift;
      lastFxSpeed = curSpeed;

      for (let i = 0; i < 11; i += 1) {
        const hAgent = sim.homeAgents[i];
        const aAgent = sim.awayAgents[i];
        const agentsPair: [typeof hAgent, number] = [hAgent, i];
        const awayPair: [typeof aAgent, number] = [aAgent, 11 + i];

        for (const [ag, flatIdx] of [agentsPair, awayPair] as const) {
          // v12.85 the FX follow the body he is drawn in (a motion-library body cues its own key frames)
          const motionView = resolveMotionDrawView(ag, fxMotionViews[flatIdx]);
          const drawnAction = motionView ? motionView.spriteAction : ag.spriteAction;
          const actionChanged = drawnAction !== prevAgentActions[flatIdx];
          if (actionChanged) {
            // v12.38.1: dust / arcs / rings now fire on their key frames (PITCH_ACTION_KEYFRAME_FX)
            // v12.84 the power strike reads through its own pose: no 1~2px hop (it read as a jolt)
            if (drawnAction === 'skill_spin') {
              fxPool.spawn({
                kind: 'spin_arc',
                x: ag.x,
                y: ag.y,
                angle: ag.facingAngle + Math.PI,
                count: 1,
                speedMult: curSpeed,
              });
              fxPool.spawn({
                kind: 'spin_dust',
                x: ag.x,
                y: ag.y,
                angle: ag.facingAngle,
                count: 3,
                speedMult: curSpeed,
              });
              fxPool.spawn({
                kind: 'speed_lines',
                x: ag.x,
                y: ag.y,
                angle: ag.facingAngle,
                speedMult: curSpeed,
              });
            } else if (isSkillBodyAction(drawnAction)) {
              fxPool.spawn({
                kind: 'speed_lines',
                x: ag.x,
                y: ag.y,
                angle: ag.facingAngle,
                speedMult: curSpeed,
              });
            }
            prevAgentFxFrames[flatIdx] = -1;
            agentFxOnceMask[flatIdx] = 0;
            agentShotStruck[flatIdx] = 0;
            prevAgentActions[flatIdx] = drawnAction;
          }

          // v12.38.1 frame-synced action FX: each cue fires as its sprite frame is entered
          const keyFx = PITCH_ACTION_KEYFRAME_FX[drawnAction];
          if (keyFx) {
            // v12.75 the skill mover's cues follow the same move-progress frame his body is drawn on
            const fxSkillMove =
              !motionView && sim.activeSkillMove && sim.activeSkillMove.isHome === flatIdx < 11 && sim.activeSkillMove.actorIdx === i
                ? sim.activeSkillMove
                : null;
            const local = resolveAgentSpriteFrame(struckBody(sim, flatIdx, motionView ?? ag), curSpeed, fxSkillMove).localFrame;
            if (HEADER_BODIES.has(drawnAction)) {
              const pull = resolveHeadedBallPull(metresApart(ag, sim.ball), sim.ball.z);
              if (pull > headedPull) {
                headedPull = pull;
                headedLift = resolvePitchSpriteHeadLiftPx(PITCH_SPRITE_ACTION_SPECS[drawnAction].startFrame + local);
              }
            }
            const prevLocal = prevAgentFxFrames[flatIdx];
            if (local !== prevLocal) {
              const keySpec = PITCH_SPRITE_ACTION_SPECS[drawnAction];
              collectEnteredActionFrames(prevLocal, local, keySpec.frameCount, keySpec.loop, enteredFxFrames);
              prevAgentFxFrames[flatIdx] = local;
              const moveSpeed = Math.hypot(ag.vx * PITCH_LENGTH_M, ag.vy * PITCH_WIDTH_M);
              const cosF = Math.cos(ag.facingAngle);
              const sinF = Math.sin(ag.facingAngle);
              for (let ei = 0; ei < enteredFxFrames.length; ei += 1) {
                const entered = enteredFxFrames[ei];
                for (let ci = 0; ci < keyFx.length; ci += 1) {
                  const cue = keyFx[ci];
                  if (cue.frame !== entered) continue;
                  // v12.54 1x full, 2x restrained (no decorative flourish), 4x none
                  if (!isKeyframeFxCueShownAtSpeed(cue, curSpeed)) continue;
                  // v15.0 a header is only one with the ball at his head
                  if (cue.kind === 'header_shock' && resolveHeadedBallPull(metresApart(ag, sim.ball), sim.ball.z) <= 0) continue;
                  if (cue.hitstopSec !== undefined) holdOnHit(cue.atHead ? 'header' : 'acrobatic', curSpeed);
                  if (cue.skipOnShot && agentShotStruck[flatIdx] !== 0) continue;
                  if (cue.minSpeed !== undefined && moveSpeed < cue.minSpeed) continue;
                  if (cue.once) {
                    const bit = 1 << ci;
                    if ((agentFxOnceMask[flatIdx] & bit) !== 0) continue;
                    agentFxOnceMask[flatIdx] |= bit;
                  }
                  if (cue.kind === 'header_shock') {
                    // off the ball itself: the ring over his head read as a halo
                    burstOffBall(ag.facingAngle, 'header', 0.8, 0, curSpeed);
                    continue;
                  }
                  const ahead = cue.ahead ?? 0;
                  fxPool.spawn({
                    kind: cue.kind,
                    x: ag.x + cosF * ahead,
                    y: ag.y + sinF * ahead,
                    z: cue.atHead
                      ? (resolvePitchSpriteHeadLiftPx(keySpec.startFrame + entered) * figureToWorld) / 28
                      : cue.z ?? 0,
                    angle: ag.facingAngle + (cue.turn ?? 0),
                    count: cue.count,
                    sizeMult: cue.sizeMult,
                    ttl: cue.ttl,
                    color: cue.color,
                    speedMult: curSpeed,
                  });
                }
              }
            }
          }

          if (ag.spriteAction === 'throw_in') {
            const bit = 1 << flatIdx;
            if (
              (prevThrowInReleaseMask & bit) === 0 &&
              resolveThrowInLocalFrame(ag.spriteAnimTimer) >= THROW_IN_RELEASE_FRAME
            ) {
              prevThrowInReleaseMask |= bit;
              fxPool.spawn({
                kind: 'air_ring',
                x: ag.x + Math.cos(ag.facingAngle) * 0.008,
                y: ag.y + Math.sin(ag.facingAngle) * 0.008,
                z: 0.24,
                speedMult: curSpeed,
              });
            }
          } else {
            prevThrowInReleaseMask &= ~(1 << flatIdx);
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

          // Role signature micro-FX (1x/2x active, 4x skipped, 1.8s per-agent cooldown)
          roleFxCooldowns[flatIdx] = Math.max(0, roleFxCooldowns[flatIdx] - stepDt);
          const isOutfield = flatIdx !== 0 && flatIdx !== 11;
          const hasKeeperRole =
            !isOutfield &&
            (ag.profile.assignedRole === 'sweeper_keeper' ||
              ag.profile.assignedRole === 'line_shot_stopper');
          if (
            (isOutfield || hasKeeperRole) &&
            (ag.profile.isFocalPoint || ag.profile.assignedRole) &&
            roleFxCooldowns[flatIdx] <= 0
          ) {
            const enteredRoleIntent =
              ag.offBallIntent !== prevAgentIntents[flatIdx] &&
              (ag.offBallIntent === 'overlap_run' ||
                ag.offBallIntent === 'underlap_run' ||
                ag.offBallIntent === 'late_box_crash' ||
                ag.offBallIntent === 'lavolpiana_drop' ||
                ag.offBallIntent === 'dummy_run');
            const enteredRoleAction =
              actionChanged &&
              (ag.spriteAction === 'pass_kick' ||
                ag.spriteAction === 'power_kick' ||
                ag.spriteAction === 'shield_scan' ||
                ag.spriteAction === 'jockey_defend' ||
                (hasKeeperRole && (ag.spriteAction === 'gk_dive' || ag.spriteAction === 'gk_dive_catch')));
            if (enteredRoleIntent || enteredRoleAction) {
              // v12.47 the opponent's focal point flares crimson, never the user's gold
              const fxUserSide = livePropsRef.current.userSide ?? null;
              const roleStyle = resolvePitchRoleBadgeStyle(
                ag.profile.assignedRole,
                ag.profile.isFocalPoint,
                fxUserSide === null || (fxUserSide === 'home') === flatIdx < 11,
              );
              fxPool.spawn({
                kind: roleStyle.fxKind,
                x: ag.x,
                y: ag.y,
                angle: ag.heading,
                color: roleStyle.accentColor,
                speedMult: curSpeed,
              });
              roleFxCooldowns[flatIdx] = 1.8;
            }
          }
          prevAgentIntents[flatIdx] = ag.offBallIntent;

          // Sprint / dribble grass dust and wrong-footed defender skid burst
          const isFastStride =
            ag.spriteAction === 'sprint' ||
            ag.spriteAction === 'dribble_run' ||
            ag.spriteAction === 'knock_on_sprint' ||
            ag.spriteAction === 'dribble_sprint' ||
            ag.spriteAction === 'chase_sprint' ||
            ag.spriteAction === 'jostle_sprint';
          if (ag.wrongFootedTimer > 0.2 && ag.wrongFootedTimer <= 0.42) {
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
          } else if (!isFastStride) {
            sprintDustTimers[flatIdx] = 0;
          }

          // v12.52 push-off: a walk or jog that bursts into a sprint throws a clean puff of turf behind
          const speedMs = Math.hypot(ag.vx * PITCH_LENGTH_M, ag.vy * PITCH_WIDTH_M);
          // v13.0 the slide tears a mark that stays; a hard stop digs a short one under the planted boot
          const braking = ag.spriteAction === 'decel_plant_cut' && speedMs > PITCH_HARD_STOP_SCAR_MS;
          if ((TURF_SCAR_BODIES.has(drawnAction) && speedMs > 1.4) || braking) {
            turfScars.drag(flatIdx, ag.x, ag.y, !braking);
            if (actionChanged) {
              fxPool.spawn({
                kind: braking ? 'dust_burst' : 'turf_shard',
                x: ag.x,
                y: ag.y,
                angle: Math.atan2(ag.vy, ag.vx),
                count: braking ? 2 : 4,
                speedMult: curSpeed,
              });
            }
          } else {
            turfScars.lift(flatIdx);
          }
          if (speedMs < PITCH_SPRINT_START_FROM_MS) {
            sprintStartWindows[flatIdx] = 0.7;
          } else if (sprintStartWindows[flatIdx] > 0) {
            sprintStartWindows[flatIdx] -= stepDt;
            if (speedMs >= PITCH_SPRINT_START_TO_MS && isFastStride && ag.sprintFactor > 0.7) {
              const pushAngle = Math.atan2(ag.vy, ag.vx);
              fxPool.spawn({
                kind: 'dust_burst',
                x: ag.x - Math.cos(pushAngle) * 0.004,
                y: ag.y - Math.sin(pushAngle) * 0.004,
                angle: pushAngle + Math.PI,
                count: 4,
                speedMult: curSpeed,
              });
              sprintStartWindows[flatIdx] = 0;
            }
          }
        }
      }

      // Ball landing bounce: soft pixel puff cloud + a few turf flecks
      if (prevBallZ > 0.06 && sim.ball.z <= 0.015) {
        fxPool.spawn({
          kind: 'puff_cloud',
          x: sim.ball.x,
          y: sim.ball.y,
          angle: Math.atan2(sim.ball.vy, sim.ball.vx),
          count: 2,
          speedMult: curSpeed,
        });
        fxPool.spawn({
          kind: 'turf_spray',
          x: sim.ball.x,
          y: sim.ball.y,
          angle: Math.atan2(sim.ball.vy, sim.ball.vx),
          count: 3,
          speedMult: curSpeed,
        });
      }
      prevBallZ = sim.ball.z;

      // First-touch foot ring when a new player takes control of the ball
      const ownerSig =
        sim.ball.ownerIdx !== null ? `${sim.ball.ownerTeamIsHome ? 'h' : 'a'}${sim.ball.ownerIdx}` : '';
      if (ownerSig && ownerSig !== prevBallOwnerSig && sim.ball.ownerIdx !== 0) {
        fxPool.spawn({
          kind: 'foot_ring',
          x: sim.ball.x,
          y: sim.ball.y,
          count: 1,
          speedMult: curSpeed,
        });
      }
      prevBallOwnerSig = ownerSig;
      if (sim.ball.ownerIdx !== null) lastOwnerFlat = (sim.ball.ownerTeamIsHome ? 0 : 11) + sim.ball.ownerIdx;

      // Speed-linked comet tail behind a fast unowned ball (length scales with real ball speed)
      const ballSpeedNow = Math.hypot(sim.ball.vx, sim.ball.vy);
      cometTailTimer = Math.max(0, cometTailTimer - stepDt);
      if (sim.ball.ownerIdx === null && ballSpeedNow > 0.32 && cometTailTimer <= 0) {
        fxPool.spawn({
          kind: 'comet_tail',
          x: sim.ball.x,
          y: sim.ball.y,
          z: sim.ball.z,
          angle: Math.atan2(sim.ball.vy, sim.ball.vx),
          count: 1,
          sizeMult: Math.min(2.6, ballSpeedNow / 0.4),
          speedMult: curSpeed,
        });
        cometTailTimer = 0.045;
      }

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
      if (prevDuelActive && !curDuelActive && duelCarrier >= 0) {
        const kept = sim.ball.ownerIdx !== null && (sim.ball.ownerTeamIsHome ? 0 : 11) + sim.ball.ownerIdx === duelCarrier;
        if (duelInAir) {
          joltBody(kept ? duelDefender : duelCarrier, 2, false, curSpeed);
        } else if (kept) {
          // he rode it: the other man bounces off
          const rider = agentAt(sim, duelCarrier);
          const other = agentAt(sim, duelDefender);
          burstOffBall(Math.atan2(other.y - rider.y, other.x - rider.x), 'tackle', 0.6, 0, curSpeed);
          joltBody(duelDefender, 2, true, curSpeed);
        } else {
          landTackle(sim, duelDefender, duelCarrier, curSpeed);
        }
        fxPool.spawn({
          kind: 'duel_spark',
          x: sim.ball.x,
          y: sim.ball.y,
          angle: 0,
          speedMult: curSpeed,
        });
      }
      prevDuelActive = curDuelActive;
      if (sim.activeDuel) {
        const side = sim.activeDuel.carrierIsHome ? 0 : 11;
        duelCarrier = side + sim.activeDuel.carrierIdx;
        duelDefender = 11 - side + sim.activeDuel.defenderIdx;
        duelInAir = sim.activeDuel.aerial === true;
      } else {
        duelCarrier = -1;
      }

      const headEase = 1 - Math.exp(-stepDt / 0.045);
      headPullLift += (headedLift - headPullLift) * (headPull < 0.02 ? 1 : headEase);
      headPull += (headedPull - headPull) * headEase;

      // Unified 52x52 SD sprite silhouette afterimage sampling during skills & explosive breakaways
      afterimageSampleTimer -= stepDt;
      for (let ti = 0; ti < 22; ti += 1) {
        if (takeOnTrailTimers[ti] > 0) takeOnTrailTimers[ti] = Math.max(0, takeOnTrailTimers[ti] - stepDt);
      }
      if (afterimageSampleTimer <= 0) {
        const skillMove = sim.activeSkillMove;
        const sampleInterval = curSpeed === 2 ? 0.085 : 0.052;
        let sampledAny = false;
        for (let hi = 0; hi < 22; hi += 1) {
          const isH = hi < 11;
          const idx = hi % 11;
          const ag = (isH ? sim.homeAgents : sim.awayAgents)[idx];
          const isSkillMoveActor = Boolean(
            skillMove && skillMove.isHome === isH && skillMove.actorIdx === idx,
          );
          const trailView = resolveMotionDrawView(ag, trailMotionViews[hi]);
          const isSkillAction = isSkillBodyAction(ag.spriteAction);
          // v12.52 metres / s: only a genuinely quick runner at full tilt trails a silhouette;
          // v12.54 the knock-on has its own sleek one (PAC 84+ at 11.5 m/s)
          const afterimageKind = resolveSprintAfterimageKind(
            ag.spriteAction,
            Math.hypot(ag.vx * PITCH_LENGTH_M, ag.vy * PITCH_WIDTH_M),
            ag.profile.baseMaxSpeed * 1.1 * PITCH_LENGTH_M,
            resolveAttrPac(ag.profile.attrs),
            ag.sprintFactor,
          );
          const isExplosiveSprint = afterimageKind !== 'none';
          const isKnockOnTrail = afterimageKind === 'knock_on';
          const isTakeOnTrail = takeOnTrailTimers[hi] > 0;
          if (!isSkillMoveActor && !isSkillAction && !isExplosiveSprint && !isTakeOnTrail) continue;

          const teamPrimary = isH ? cachedKitColors.homeFill : cachedKitColors.awayFill;
          const teamSecondary = isH ? cachedKitColors.homeStroke : cachedKitColors.awayStroke;
          const entry = spriteCache.getOrBake({
            playerId: ag.profile.playerId,
            kitPrimary: teamPrimary,
            kitSecondary: teamSecondary,
            kitShorts: isH ? cachedKitColors.homeShorts : cachedKitColors.awayShorts,
            isGk: idx === 0,
            player: resolvePlayerObj(ag.profile.playerId),
            isCaptain: ag.profile.playerId === (isH ? captainIdsRef.current.home : captainIdsRef.current.away),
          });
          const resolved = resolveAgentSpriteFrame(
            trailView ?? ag,
            curSpeed,
            isSkillMoveActor && !trailView ? skillMove : null,
          );
          const slot = afterimageSlots[afterimageCursor];
          afterimageCursor = (afterimageCursor + 1) % afterimageSlots.length;
          slot.active = true;
          slot.entry = entry;
          slot.frameIndex = resolved.frameIndex;
          slot.row = resolved.row;
          slot.x = ag.x;
          slot.y = ag.y;
          slot.age = 0;
          slot.ttl =
            curSpeed === 2
              ? isKnockOnTrail
                ? 0.11
                : isExplosiveSprint
                  ? 0.14
                  : 0.20
              : isKnockOnTrail
                ? 0.16
                : isExplosiveSprint
                  ? 0.20
                  : 0.28;
          slot.tintColor =
            ag.spriteAction === 'skill_spin' || skillMove?.id === 'sombrero_flick'
              ? '#fbbf24'
              : isKnockOnTrail
                ? PITCH_KNOCK_ON_AFTERIMAGE_TINT
                : isTakeOnTrail && !isSkillMoveActor && !isSkillAction
                  ? PITCH_TAKE_ON_AFTERIMAGE_TINT
                  : teamTrailTint(teamPrimary);
          sampledAny = true;
        }
        afterimageSampleTimer = sampledAny ? sampleInterval : 0.02;
      }

      ballFxTrailTimer = Math.max(0, ballFxTrailTimer - stepDt);
      const ballSpeedAngle = Math.atan2(sim.ball.vy, sim.ball.vx);

      // v12.36 shot strike burst: kick arc (volley/header extras + style trail + comet tail) + render-only micro shake
      if (sim.shotStrikeSeq !== prevShotStrikeSeq) {
        prevShotStrikeSeq = sim.shotStrikeSeq;
        // the strike burst already draws this shot's arc / shock: the shooter's key frames skip theirs
        if (sim.ball.lastTouchIdx >= 0 && sim.ball.lastTouchIdx < 11) {
          agentShotStruck[(sim.ball.lastTouchTeamIsHome ? 0 : 11) + sim.ball.lastTouchIdx] = 1;
        }
        const strikerTeam = sim.ball.lastTouchTeamIsHome ? sim.homeAgents : sim.awayAgents;
        const striker =
          sim.ball.lastTouchIdx >= 0 && sim.ball.lastTouchIdx < 11 ? strikerTeam[sim.ball.lastTouchIdx] : null;
        const strikeMs = Math.hypot(sim.ball.vx * PITCH_LENGTH_M, sim.ball.vy * PITCH_WIDTH_M);
        const burst = resolveShotImpactFxBurst(
          sim.ball.shotStyle,
          sim.lastShotAirborne,
          striker?.spriteAction ?? null,
          strikeMs,
        );
        for (const fx of burst) {
          fxPool.spawn({
            kind: fx.kind,
            x: sim.ball.x,
            y: sim.ball.y,
            z: fx.atBallZ ? sim.ball.z : 0,
            angle: ballSpeedAngle,
            color: fx.color,
            count: fx.count,
            sizeMult: fx.sizeMult,
            ttl: fx.ttl,
            speedMult: curSpeed,
          });
        }
        if (
          sim.ball.shotStyle === 'power_drive' ||
          sim.ball.shotStyle === 'knuckleball' ||
          sim.ball.shotStyle === 'first_time_volley' ||
          sim.ball.shotStyle === 'power_header'
        ) {
          punchCamera('power_shot', curSpeed, ballSpeedAngle);
          renderImpactFlashTimer = 0.052;
        }
        // v15.0 every shot is felt (it was the heavy styles alone), a harder one more
        const power = resolveStrikePower(strikeMs);
        const byHead = sim.ball.shotStyle === 'power_header';
        const inAir = sim.ball.shotStyle === 'first_time_volley' || sim.lastShotAirborne;
        if (strikeMs > 13) holdOnHit(byHead ? 'header' : inAir ? 'acrobatic' : 'strike', curSpeed, strikeMs);
        burstOffBall(
          ballSpeedAngle,
          byHead ? 'header' : inAir ? 'acrobatic' : 'strike',
          (inAir ? 1.2 : 0.95) + 0.6 * power,
          0,
          curSpeed,
        );
        if (!byHead && sim.ball.z < 0.12) {
          fxPool.spawn({ kind: 'ground_ring', x: sim.ball.x, y: sim.ball.y, sizeMult: 0.7 + 0.6 * power, speedMult: curSpeed });
        }
        punchBall(ballSpeedAngle, 0.45 + 0.55 * power, curSpeed);
        // v13.0 a ball hit hard (or bent with the outside of the boot) throws grains of light its own way,
        // and off the turf a hard one takes a divot with it
        if (strikeMs > 21 || sim.ball.shotStyle === 'trivela_curler') {
          ballBursts.push({
            kind: 'strike_grain',
            angle: ballSpeedAngle,
            tone: sim.ball.shotStyle === 'trivela_curler' ? 'metal' : byHead ? 'header' : 'strike',
            sizeMult: 1,
            count: strikeMs > 27 ? 7 : 5,
            speedMult: curSpeed,
          });
          if (strikeMs > 25 && sim.ball.z < 0.05) {
            fxPool.spawn({ kind: 'turf_shard', x: sim.ball.x, y: sim.ball.y, angle: ballSpeedAngle, count: 3, speedMult: curSpeed });
          }
        }
      }

      // v12.33 50:50 battle: a spark + turf (or air) puff on each beat of it
      // v12.84 one per beat (DUEL_SPARK_FX_MIN_GAP_SEC apart), not one every 0.1s tick (that strobed)
      if (sim.stats.duelSparkTicks !== prevDuelSparkTicks) {
        prevDuelSparkTicks = sim.stats.duelSparkTicks;
        if (sim.simTime - lastDuelSparkFxAt >= DUEL_SPARK_FX_MIN_GAP_SEC || sim.simTime < lastDuelSparkFxAt) {
          lastDuelSparkFxAt = sim.simTime;
          const aerialDuel = sim.activeDuel?.aerial === true;
          if (!aerialDuel) {
            fxPool.spawn({
              kind: 'duel_spark',
              x: sim.ball.x,
              y: sim.ball.y,
              z: sim.ball.z,
              angle: ballSpeedAngle,
              speedMult: curSpeed,
            });
          }
          burstOffBall(ballSpeedAngle, aerialDuel ? 'header' : 'tackle', 0.5, 0, curSpeed);
          const duel = sim.activeDuel;
          if (duel) {
            joltBody((duel.carrierIsHome ? 0 : 11) + duel.carrierIdx, 1, false, curSpeed);
            joltBody((duel.carrierIsHome ? 11 : 0) + duel.defenderIdx, 1, false, curSpeed);
          }
          fxPool.spawn({
            kind: aerialDuel ? 'puff_cloud' : 'dust_burst',
            x: sim.ball.x,
            y: sim.ball.y,
            angle: ballSpeedAngle,
            count: 2,
            speedMult: curSpeed,
          });
        }
      }

      // v12.59 a pass played first time: a small spark where the boot met it
      const passLaunchSeqNow = sim.passLaunchSeq ?? 0;
      if (passLaunchSeqNow !== prevPassLaunchSeq) {
        prevPassLaunchSeq = passLaunchSeqNow;
        const passMs = Math.hypot(sim.ball.vx * PITCH_LENGTH_M, sim.ball.vy * PITCH_WIDTH_M);
        if (passMs > PITCH_DRIVEN_PASS_MS && sim.ball.ownerIdx === null) {
          burstOffBall(ballSpeedAngle, 'touch', 0.5, 0, curSpeed);
          punchBall(ballSpeedAngle, 0.5, curSpeed);
        }
        if (sim.ball.oneTouchPass && sim.ball.ownerIdx === null) {
          fxPool.spawn({
            kind: 'touch_spark',
            x: sim.ball.x,
            y: sim.ball.y,
            z: sim.ball.z,
            color: sim.ball.killPass ? '#fef9c3' : undefined,
            speedMult: curSpeed,
          });
        }
      }

      // v12.33 through ball: a foot ring pops at the landing spot the moment it is played
      if (sim.passArc !== prevPassArcRef) {
        prevPassArcRef = sim.passArc;
        if (sim.passArc?.targetRing) {
          fxPool.spawn({
            kind: 'foot_ring',
            x: sim.passArc.p2.x,
            y: sim.passArc.p2.y,
            color: '#34d399',
            speedMult: curSpeed,
          });
        }
      }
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
            punchCamera('power_shot', curSpeed, ballSpeedAngle);
            renderImpactFlashTimer = 0.052;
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

      crowdExcitement = Math.max(0, crowdExcitement - stepDt * 0.32);
      turfScars.step(stepDt);
      for (let b = skyBursts.length - 1; b >= 0; b -= 1) {
        const q = skyBursts[b];
        q.wait -= stepDt;
        if (q.wait > 0) continue;
        fxPool.spawn({ kind: 'sky_burst', x: q.at.x, y: skyBurstY, color: q.at.color, speedMult: curSpeed });
        skyBursts.splice(b, 1);
      }
      const shotSig = sim.director
        ? `${sim.director.key}:${sim.director.stage}:${sim.director.shotStyle ?? ''}`
        : '';
      if (shotSig !== prevShotTraumaSig) {
        prevShotTraumaSig = shotSig;
        // Big chance: the whole stadium rises as the shot is struck
        if (sim.director?.stage === 'shot_flight') {
          crowdExcitement = Math.max(crowdExcitement, 0.6);
        }
        if (
          sim.director?.stage === 'shot_flight' &&
          (sim.director.shotStyle === 'power_drive' ||
            sim.director.shotStyle === 'knuckleball' ||
            sim.director.shotStyle === 'first_time_volley' ||
            sim.director.shotStyle === 'power_header')
        ) {
          punchCamera('power_shot', curSpeed, ballSpeedAngle);
          fxPool.spawnFromCue('volley_spark', {
            x: sim.ball.x,
            y: sim.ball.y,
            z: sim.ball.z,
            angle: ballSpeedAngle,
            speedMult: curSpeed,
          });
          renderImpactFlashTimer = 0.052;
        }
      }

      const revealKey =
        sim.director?.stage === 'reveal'
          ? `${sim.director.key}:${sim.director.outcome}`
          : '';
      if (revealKey && revealKey !== prevRevealTraumaKey) {
        prevRevealTraumaKey = revealKey;
        crowdExcitement = Math.max(
          crowdExcitement,
          sim.director?.outcome === 'goal' ? 1 : sim.director?.outcome === 'save' ? 0.8 : 0.6,
        );
        if (sim.director?.outcome === 'goal') {
          ledGoalIsHome = sim.director.isHomeAttack;
          ledGoalAt = sim.simTime;
        }
        if (sim.director?.outcome === 'save') {
          spawnSaveArc(sim, sim.ball.x, sim.ball.y, curSpeed);
          holdOnHit('save', curSpeed);
          punchCamera('gk_save', curSpeed, sim.ball.x > 0.5 ? 0 : Math.PI);
          renderImpactFlashTimer = 0.052;
        } else if (sim.director?.outcome === 'woodwork') {
          fxPool.spawn({
            kind: 'woodwork_spark',
            x: sim.ball.x,
            y: sim.ball.y,
            z: sim.ball.z,
            speedMult: curSpeed,
          });
          fxPool.spawn({
            kind: 'impact_flash',
            x: sim.ball.x,
            y: sim.ball.y,
            z: sim.ball.z,
            speedMult: curSpeed,
          });
          strikeWoodwork(sim, sim.ball.x, sim.ball.y, curSpeed);
          punchCamera('woodwork', curSpeed, sim.ball.x > 0.5 ? 0 : Math.PI);
          renderImpactFlashTimer = 0.056;
        } else if (sim.director?.outcome === 'goal') {
          fxPool.spawn({
            kind: 'goal_confetti',
            x: sim.ball.x,
            y: sim.ball.y,
            z: Math.max(0.08, sim.ball.z),
            speedMult: curSpeed,
          });
          landGoal(sim.ball.x, curSpeed);
          punchCamera('goal', curSpeed, sim.ball.x > 0.5 ? 0 : Math.PI);
          renderImpactFlashTimer = 0.06;
          celebrateFinal(sim.ball.x > 0.5 ? 1 : 0, curSpeed);
        }
      } else if (!revealKey) {
        prevRevealTraumaKey = '';
      }
    };

    // v15.7 where the goal banner lies for the goal on show: settled as it appears, it never jumps
    let goalSlotCue: PitchSimState['director'] = null;
    let goalSlot: 'top' | 'bottom' = 'top';
    /** the scorer now and where his run takes him (he wheels away to the nearer touchline) */
    const scorerPath = (man: PlayerAgentState, at: (x: number, y: number) => ScreenSpan): ScreenSpan[] => {
      const runTo = man.y < 0.5 ? Math.max(0.16, man.y - GOAL_RUN_Y) : Math.min(0.84, man.y + GOAL_RUN_Y);
      return [at(man.x, man.y), at(man.x, runTo)];
    };
    const scorerOf = (sim: PitchSimState) => {
      const cue = sim.director;
      if (!cue || cue.stage !== 'reveal' || cue.outcome !== 'goal') return null;
      return (cue.isHomeAttack ? sim.homeAgents : sim.awayAgents)[cue.scorerIdx] ?? null;
    };

    const drawDirectorBanners = (
      bctx: CanvasRenderingContext2D,
      viewW: number,
      padYTop: number,
      sim: PitchSimState,
      hClub: Club,
      aClub: Club,
      varLinePxX: number | null,
      varLineTopPxY: number,
      varLineBotPxY: number,
      hideSetupPill: boolean,
      bottomLimit: number,
      scorerRun: ScreenSpan[],
    ): { top: number; bottomH: number } => {
      // Returns the bottom Y of the pill drawn in the top slot and the height taken at the bottom (0: free)
      const dirCue = sim.director;
      if (!dirCue) return { top: 0, bottomH: 0 };
      let topSlotBottom = 0;
      let bottomSlotH = 0;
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
          const bh = GOAL_BANNER_H;
          const bLeft = (viewW - bw) / 2;
          // v13.0 up in the top slot: the finish, the net and the celebration stay in view
          // v15.7 ... and at the foot of the picture while the scorer himself is up there
          const bottomTop = bottomLimit - bh;
          if (goalSlotCue !== dirCue) {
            goalSlotCue = dirCue;
            const covers = (top: number) =>
              scorerRun.some((s) => s.bottom > top && s.top < top + bh && s.x > bLeft - 12 && s.x < bLeft + bw + 12);
            goalSlot = covers(padYTop + 7) && !covers(bottomTop) ? 'bottom' : 'top';
          }
          const bTop = goalSlot === 'top' ? padYTop + 7 : bottomTop;
          if (goalSlot === 'top') topSlotBottom = bTop + bh;
          else bottomSlotH = bh + 5;

          bctx.fillStyle = 'rgba(11, 16, 24, 0.94)';
          bctx.strokeStyle = '#fbbf24';
          bctx.lineWidth = 1.8;
          bctx.beginPath();
          bctx.roundRect(bLeft, bTop, bw, bh, 8);
          bctx.fill();
          bctx.stroke();

          bctx.fillStyle = '#fbbf24';
          bctx.font = '800 12px system-ui, sans-serif';
          bctx.textAlign = 'center';
          bctx.textBaseline = 'middle';
          // v15.5 a goal decided on the pitch names what it was (it used to read "컷백 마무리" every time)
          const goalKind = dirCue.goalTag ?? patternLabel;
          bctx.fillText(
            `${dirCue.goalWord ?? '골'} · ${teamShort} ${formatMatchEventMinute(dirCue.event)}${goalKind ? ` · ${goalKind}` : ''}`,
            viewW / 2,
            bTop + 13,
            bw - 16,
          );

          // v15.7 the scorer and the man who set him up share one line
          const scorerFont = '800 13px system-ui, sans-serif';
          const assistFont = '600 11px system-ui, sans-serif';
          const scorerText = dirCue.event.scorerName ?? teamShort;
          const assistText = dirCue.event.assistName ? `도움 ${dirCue.event.assistName}` : '';
          bctx.font = scorerFont;
          const scorerW = bctx.measureText(scorerText).width;
          bctx.font = assistFont;
          const assistW = assistText ? bctx.measureText(assistText).width + 8 : 0;
          const squeeze = Math.min(1, (bw - 16) / (scorerW + assistW));
          const nameLeft = viewW / 2 - ((scorerW + assistW) * squeeze) / 2;
          bctx.textAlign = 'left';
          bctx.fillStyle = '#ffffff';
          bctx.font = scorerFont;
          bctx.fillText(scorerText, nameLeft, bTop + 29, scorerW * squeeze);
          if (assistText) {
            bctx.fillStyle = '#94a3b8';
            bctx.font = assistFont;
            bctx.fillText(assistText, nameLeft + (scorerW + 8) * squeeze, bTop + 29, (assistW - 8) * squeeze);
          }
          bctx.restore();
        } else if (dirCue.outcome === 'var_offside') {
          if (t >= 0.12) {
            if (varLinePxX !== null && !sim.varReview) {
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
            const bTop = padYTop + 7;
            topSlotBottom = bTop + bh;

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
            const varTimer = sim.varReview?.timer ?? dirCue.stageTimer;
            bctx.fillText(
              `${resolveVarReviewTitle(varTimer, true)} · ${teamShort} ${dirCue.event.minute}'`,
              viewW / 2,
              bTop + 16,
            );
            bctx.fillStyle = varTimer >= VAR_VERDICT_AT_SEC ? '#fb7185' : '#cbd5e1';
            bctx.font = '800 12px system-ui, sans-serif';
            bctx.fillText(
              varTimer >= VAR_VERDICT_AT_SEC
                ? `${dirCue.event.scorerName ?? teamShort} 득점 취소`
                : `${dirCue.event.scorerName ?? teamShort} 위치 확인`,
              viewW / 2,
              bTop + 36,
            );
            bctx.restore();
          }
        } else {
          // v12.35: commentary order - the shot first, then what happened to it
          const pillText = refineHighlightOutcomeCaption(
            resolveHighlightOutcomeCaption(
              dirCue.outcome,
              dirCue.pattern,
              dirCue.attackRoute,
              dirCue.shotStyle,
            ),
            dirCue.outcome,
            dirCue.pattern === 'rebound_finish',
          );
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
          topSlotBottom = bTop + bh;
        }
      } else if (
        (dirCue.stage === 'set_piece_setup' && !hideSetupPill) ||
        dirCue.stage === 'shot_flight'
      ) {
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
        // v12.39: a set piece being prepared reads as its prep status (코너킥 준비 · 팀 / 페널티킥 준비 ...)
        const setupKind =
          dirCue.stage === 'set_piece_setup' &&
          (dirCue.pattern === 'corner_kick' ||
            dirCue.pattern === 'direct_free_kick' ||
            dirCue.pattern === 'penalty_kick')
            ? dirCue.pattern
            : null;
        bctx.fillText(
          setupKind
            ? resolveSetPiecePrepLabel({ kind: setupKind, teamName: teamShort })
            : `${teamShort} · ${patternLabel}`,
          viewW / 2,
          bTop + bh / 2 + 0.5,
        );
        bctx.restore();
        topSlotBottom = bTop + bh;
      }
      return { top: topSlotBottom, bottomH: bottomSlotH };
    };

    // v12.39 set-piece broadcast layer (render-only, driven by sim time: the same at 1x / 2x / 4x).
    // Wipe: a short slanted band crossing the screen as a corner / free kick / penalty / long goal kick
    // is set up. Prep pill: the set piece's status while the players set. Focus: a ring on the dead
    // ball and the referee's dotted 9.15m spray arc.
    const resolveDirectorSetPieceKind = (sim: PitchSimState): SetPieceBroadcastKind | null => {
      const d = sim.director;
      if (!d || d.stage !== 'set_piece_setup') return null;
      return d.pattern === 'penalty_kick'
        ? 'penalty_kick'
        : d.pattern === 'corner_kick'
          ? 'corner_kick'
          : d.pattern === 'direct_free_kick'
            ? 'free_kick'
            : null;
    };
    // v12.42 VAR offside review: the frozen picture of the pass - the crimson line through the
    // second-last defender (or the ball), the sky-blue line through the offender, a ring at each
    // pair of feet. 4x shows only the ribbon.
    // v12.58 the line, the rings and the judged coordinates share one screen x (no separate rounding);
    // the ring marks whatever set the line (defender / ball / halfway), and the kicker's spot is shown.
    const drawVarReviewOverlay = (
      vctx: CanvasRenderingContext2D,
      viewW: number,
      viewH: number,
      sim: PitchSimState,
      proj: ReturnType<typeof computeCameraProjection>,
      curSpeed: 1 | 2 | 4,
    ) => {
      const review = sim.varReview;
      if (!review || curSpeed === 4) return;
      const snap = review.snapshot;
      const offX = snap.attackerX[review.offenderIdx];
      const offY = snap.attackerY[review.offenderIdx];
      if (offX === undefined || offY === undefined) return;
      const appear = Math.min(1, review.timer / 0.25);
      const fadeOut = Math.min(1, Math.max(0, (review.duration - review.timer) / 0.3));
      const alpha = appear * fadeOut;
      if (alpha <= 0.01) return;
      vctx.save();
      // Freeze-frame tint
      vctx.globalAlpha = 0.22 * alpha;
      vctx.fillStyle = 'rgb(8, 12, 22)';
      vctx.fillRect(0, 0, viewW, viewH);
      const drawLine = (x: number, color: string, width: number) => {
        const top = proj.pitchToScreen(x, 0);
        const bot = proj.pitchToScreen(x, 1);
        vctx.globalAlpha = 0.92 * alpha;
        vctx.strokeStyle = 'rgba(2, 6, 23, 0.85)';
        vctx.lineWidth = width + 2;
        vctx.beginPath();
        vctx.moveTo(top.x, top.y);
        vctx.lineTo(bot.x, bot.y);
        vctx.stroke();
        vctx.strokeStyle = color;
        vctx.lineWidth = width;
        vctx.beginPath();
        vctx.moveTo(top.x, top.y);
        vctx.lineTo(bot.x, bot.y);
        vctx.stroke();
      };
      const ring = (x: number, y: number, color: string, scale = 1) => {
        const p = proj.pitchToScreen(x, y);
        const r = Math.max(5, 7 * proj.pixelScale) * scale;
        vctx.globalAlpha = 0.95 * alpha;
        vctx.strokeStyle = color;
        vctx.lineWidth = 2;
        vctx.beginPath();
        vctx.ellipse(p.x, p.y, r, r * 0.45, 0, 0, Math.PI * 2);
        vctx.stroke();
        // the judged point itself: a 2 px pip on the line
        vctx.fillStyle = color;
        vctx.fillRect(p.x - 1, p.y - 1, 2, 2);
      };
      drawLine(snap.lineX, '#dc2626', 2);
      if (review.timer >= 0.35) drawLine(offX, '#38bdf8', 2);
      const source = snap.lineSource ?? 'defender';
      if (source === 'ball') ring(snap.ballX, snap.ballY, '#f8fafc', 0.6);
      else if (source === 'defender') ring(snap.defenderLineX, snap.defenderY, '#dc2626');
      // where the ball was played from (the kicker's feet)
      const passerX = snap.attackerX[snap.passerIdx];
      const passerY = snap.attackerY[snap.passerIdx];
      if (source !== 'ball' && passerX !== undefined && passerY !== undefined) {
        ring(passerX, passerY, 'rgba(248, 250, 252, 0.7)', 0.6);
      }
      if (review.timer >= 0.35) ring(offX, offY, '#38bdf8');
      vctx.restore();
    };

    const drawSetPieceWipe = (
      wctx: CanvasRenderingContext2D,
      viewW: number,
      viewH: number,
      sim: PitchSimState,
      homeColor: string,
      awayColor: string,
      curSpeed: 1 | 2 | 4,
    ) => {
      if (curSpeed === 4) return;
      let progress: number | null;
      let teamIsHome: boolean;
      if (sim.director) {
        progress = resolveSetPieceWipeProgress(resolveDirectorSetPieceKind(sim), sim.director.stageTimer);
        teamIsHome = sim.director.isHomeAttack;
      } else {
        const r = sim.restart;
        progress = r ? resolveSetPieceWipeProgress(resolveRestartBroadcastKind(r), r.elapsed ?? 0) : null;
        teamIsHome = r?.teamIsHome ?? true;
      }
      if (progress === null) return;
      const ease = progress < 0.5 ? 2 * progress * progress : 1 - 2 * (1 - progress) * (1 - progress);
      const bandW = Math.max(56, viewW * 0.3);
      const slant = viewH * 0.35;
      const x0 = -bandW + (viewW + bandW + slant) * ease;
      const fade = Math.sin(progress * Math.PI);
      const band = (left: number, w: number) => {
        wctx.beginPath();
        wctx.moveTo(left, 0);
        wctx.lineTo(left + w, 0);
        wctx.lineTo(left + w - slant, viewH);
        wctx.lineTo(left - slant, viewH);
        wctx.closePath();
        wctx.fill();
      };
      // v12.42 navy broadcast wipe with a 2px team-colour leading edge
      wctx.save();
      wctx.globalAlpha = 0.58 * fade;
      wctx.fillStyle = 'rgb(14, 24, 46)';
      band(x0, bandW);
      wctx.globalAlpha = 0.85 * fade;
      wctx.fillStyle = teamIsHome ? homeColor : awayColor;
      band(x0 + bandW, 2);
      wctx.restore();
    };
    const drawSetPiecePrepPill = (
      pctx: CanvasRenderingContext2D,
      viewW: number,
      padYTop: number,
      sim: PitchSimState,
      hClub: Club,
      aClub: Club,
      homeColor: string,
      awayColor: string,
      hideForRibbon: boolean,
      taker: { x: number; y: number } | null,
    ): number => {
      const r = sim.restart;
      if (sim.director || !r || r.quick || r.muted || r.phase === 'release' || hideForRibbon) return 0;
      const label = resolveSetPiecePrepLabel({
        kind: r.kind,
        teamName: r.teamIsHome ? hClub.shortName : aClub.shortName,
        fkTier: r.fkTier,
        goalKickMode: r.goalKickMode,
      });
      const bh = 24;
      const bTop = padYTop + 7;
      pctx.save();
      pctx.font = '700 10.5px system-ui, sans-serif';
      // v13.0 as wide as its words, and off to one side of a taker who stands under it at the far touchline
      const bw = Math.min(viewW * 0.76, Math.max(110, Math.ceil(pctx.measureText(label).width) + 46));
      let bLeft = Math.round((viewW - bw) / 2);
      if (taker && taker.y - PREP_PILL_TAKER_H < bTop + bh && taker.x > bLeft - PREP_PILL_CLEAR && taker.x < bLeft + bw + PREP_PILL_CLEAR) {
        const left = taker.x - PREP_PILL_CLEAR - bw;
        const right = taker.x + PREP_PILL_CLEAR;
        if (left >= 6 || right + bw <= viewW - 6) bLeft = Math.round(left >= 6 ? left : right);
      }
      pctx.fillStyle = 'rgba(11, 16, 24, 0.88)';
      pctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      pctx.lineWidth = 1.3;
      pctx.beginPath();
      pctx.roundRect(bLeft, bTop, bw, bh, 999);
      pctx.fill();
      pctx.stroke();
      // a pulsing team dot: the set piece is being prepared
      pctx.globalAlpha = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(sim.simTime * 6));
      pctx.fillStyle = r.teamIsHome ? homeColor : awayColor;
      pctx.beginPath();
      pctx.arc(bLeft + 13, bTop + bh / 2, 3.2, 0, Math.PI * 2);
      pctx.fill();
      pctx.globalAlpha = 1;
      pctx.fillStyle = '#bae6fd';
      pctx.textAlign = 'center';
      pctx.textBaseline = 'middle';
      pctx.fillText(label, bLeft + bw / 2 + 4, bTop + bh / 2 + 0.5);
      pctx.restore();
      return bTop + bh;
    };
    const drawDeadBallFocus = (
      fctx: CanvasRenderingContext2D,
      sim: PitchSimState,
      project: (x: number, y: number) => { x: number; y: number },
      unit: number,
    ) => {
      type DeadBallFocus = {
        x: number;
        y: number;
        kind: 'corner_kick' | 'free_kick' | 'goal_kick' | 'penalty_kick';
        teamIsHome: boolean;
      };
      let focus: DeadBallFocus | null = null;
      const dKind = resolveDirectorSetPieceKind(sim);
      if (sim.director) {
        if (dKind && dKind !== 'goal_kick_long') {
          focus = { x: sim.ball.x, y: sim.ball.y, kind: dKind, teamIsHome: sim.director.isHomeAttack };
        }
      } else if (sim.restart && sim.restart.phase !== 'release') {
        const r = sim.restart;
        if (r.kind !== 'throw_in') focus = { x: r.spotX, y: r.spotY, kind: r.kind, teamIsHome: r.teamIsHome };
      }
      if (!focus) return;
      const pulse = 0.5 + 0.5 * Math.sin(sim.simTime * 5.2);
      fctx.save();
      const arc = resolveSetPieceSprayArcPoints({
        kind: focus.kind,
        teamIsHome: focus.teamIsHome,
        spotX: focus.x,
        spotY: focus.y,
      });
      if (arc.length > 0) {
        fctx.fillStyle = SET_PIECE_SPRAY_COLOR;
        const dot = Math.max(1.5, 1.3 * unit);
        for (const pt of arc) {
          const sp = project(pt.x, pt.y);
          fctx.fillRect(Math.round(sp.x - dot / 2), Math.round(sp.y - dot / 2), dot, dot);
        }
      }
      const c = project(focus.x, focus.y);
      const rx = (8 + pulse * 1.6) * unit;
      fctx.lineWidth = Math.max(1, 1 * unit);
      fctx.strokeStyle = 'rgba(10, 15, 28, 0.55)';
      fctx.beginPath();
      fctx.ellipse(Math.round(c.x), Math.round(c.y), rx + unit, (rx + unit) * 0.5, 0, 0, Math.PI * 2);
      fctx.stroke();
      fctx.lineWidth = Math.max(1, 1.4 * unit);
      fctx.strokeStyle = `rgba(255, 255, 255, ${(0.55 + pulse * 0.25).toFixed(3)})`;
      fctx.beginPath();
      fctx.ellipse(Math.round(c.x), Math.round(c.y), rx, rx * 0.5, 0, 0, Math.PI * 2);
      fctx.stroke();
      fctx.restore();
    };

    // v12.35 TV ribbon (restart / foul / card): screen-space, one slot per banner instance.
    // Top slot under the score bar by default; it drops to the bottom slot above the radar
    // whenever the ball is (or moves) under the top slot, so it never covers the ball.
    let ribbonSig = '';
    let ribbonPrevTtl = 0;
    let ribbonSlot: 'top' | 'bottom' = 'top';
    const resolveRibbonSig = (banner: PitchBroadcastBanner): string =>
      `${banner.kind}|${banner.title}|${banner.subtitle ?? ''}|${banner.teamIsHome ? 'h' : 'a'}|${banner.maxTtl}`;
    const isRibbonVisible = (sim: PitchSimState): boolean => {
      const banner = sim.broadcastBanner;
      return Boolean(banner && banner.ttl > 0 && !isBroadcastBannerCoveredByDirector(banner.kind));
    };
    const drawBroadcastRibbonHud = (
      rctx: CanvasRenderingContext2D,
      viewW: number,
      sim: PitchSimState,
      hClub: Club,
      aClub: Club,
      homeShirt: string,
      awayShirt: string,
      topSlotY: number,
      bottomSlotY: number,
      ballScreenX: number,
      ballScreenY: number,
      curSpeed: 1 | 2 | 4,
    ) => {
      const banner = sim.broadcastBanner;
      if (!banner || !isRibbonVisible(sim)) {
        ribbonSig = '';
        ribbonPrevTtl = 0;
        return;
      }
      const ribbonH = BROADCAST_BANNER_HEIGHT;
      const ballNearSlot = (slotY: number, margin: number): boolean =>
        ballScreenY >= slotY - margin &&
        ballScreenY <= slotY + ribbonH + margin &&
        Math.abs(ballScreenX - viewW / 2) <= 132;
      const nextSig = resolveRibbonSig(banner);
      if (nextSig !== ribbonSig || banner.ttl > ribbonPrevTtl + 0.05) {
        ribbonSig = nextSig;
        ribbonSlot = ballNearSlot(topSlotY, 26) ? 'bottom' : 'top';
      } else if (ballNearSlot(ribbonSlot === 'top' ? topSlotY : bottomSlotY, 12)) {
        ribbonSlot = ribbonSlot === 'top' ? 'bottom' : 'top';
      }
      ribbonPrevTtl = banner.ttl;
      // 4x: drawn static (no fade, no slide); 1x / 2x: quick fade-in with a short slide
      const fade = curSpeed === 4 ? 1 : resolveBroadcastBannerAlpha(banner.ttl, banner.maxTtl);
      const visual = resolveBroadcastBannerVisual(
        banner,
        banner.teamIsHome ? hClub.shortName : aClub.shortName,
      );
      drawBroadcastRibbon(rctx, {
        visual,
        teamColor: banner.teamIsHome ? homeShirt : awayShirt,
        centerX: viewW / 2,
        top: ribbonSlot === 'top' ? topSlotY : bottomSlotY,
        maxWidth: viewW - 16,
        alpha: fade,
        slideX:
          curSpeed === 4 || banner.maxTtl - banner.ttl > 0.2
            ? 0
            : Math.round((1 - Math.min(1, (banner.maxTtl - banner.ttl) / 0.12)) * -8),
      });
    };

    const renderFrame = (now: number) => {
      animId = 0;
      // v12.38.1: at most 4ms of on-demand sprite baking per drawn frame (stand-in poses past that)
      spriteCache.beginRenderFrame(4);
      const sim = simRef.current;
      if (!sim) {
        return;
      }
      if (feedSim !== sim) {
        feedSim = sim;
        primePitchMatchEventFeed(eventFeed, sim);
        crowdDirector = makeCrowdDirector(sim);
        contactSounds = createContactSoundMemory();
        crowdBed = 0;
      }

      if (activeLoopSession !== sessionKeyRef.current) {
        activeLoopSession = sessionKeyRef.current;
        lastNotifiedMin = -1;
        lastNotifiedHighlight = false;
        lastNotifiedHighlightMin = null;
        lastNotifiedBigChance = false;
        lastAddedTimeSig = '';
        lastMetricsSig = '';
        lastMetricsEmitMs = 0;
        emittedReveals.clear();
        emittedLiveEvents = 0;
        for (const preKey of sim.revealedEventKeys) {
          emittedReveals.add(preKey);
        }
        if (!sharedAssets) spriteCache.dispose();
        essentialPrewarmed = false;
        fxPool.clear();
        resetPitchCamera(
          cameraState,
          0.5,
          0.5,
          livePropsRef.current.speed,
          livePropsRef.current.viewMode === 'action_zoom' ? 'action_zoom' : 'wide_tv',
        );
        syncEdgeTrackersToSim(sim);
        primePitchMatchEventFeed(eventFeed, sim);
        takeOnZoomTimer = 0;
        takeOnTrailTimers.fill(0);
        dirty = true;
      }

      const rawDelta = Math.max(0, (now - lastTs) / 1000);
      lastTs = now;
      const frameDelta = Math.min(MAX_FRAME_DELTA, rawDelta);
      if (encFx) {
        encFx.age += frameDelta;
        if (encFx.age >= resolveEncourageFxDuration(encFx.kind)) encFx = null;
      }

      const {
        homeClub: hClub,
        awayClub: aClub,
        phase: curPhase,
        isFullTime: curFT,
        paused: curPaused,
        speed: curSpeed,
        finalTheme: curFinalTheme,
        viewMode: curViewMode,
        userSide: curUserSide,
        mowOverride: curMowOverride,
      } = livePropsRef.current;

      if (curViewMode !== prevTrackedViewMode) {
        const wasPixel = isPixelBroadcastMode(prevTrackedViewMode);
        const nowPixel = isPixelBroadcastMode(curViewMode);
        prevTrackedViewMode = curViewMode;
        renderImpactFlashTimer = 0;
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

      if (curSpeed === 4 || !isPixelBroadcastMode(curViewMode)) {
        renderImpactFlashTimer = 0;
        agentGhostAge.fill(AGENT_GHOST_MAX_AGE_SEC);
      }

      const isLiveRunning =
        (curPhase === 'first_half' || curPhase === 'second_half') &&
        !curFT &&
        !curPaused;

      const wantSfx = isLiveRunning && !sim.completed;
      if (wantSfx !== sfxActive) {
        sfxActive = wantSfx;
        pitchMatchSfx.setActive(wantSfx);
      }
      pitchMatchSfx.setSpeed(curSpeed);

      // v12.84 a fresh touchline order starts its pulse (a stale one - from before a rebuild - never plays)
      const encCue = encourageCueRef.current;
      if (encCue && encCue.seq !== lastEncSeq) {
        lastEncSeq = encCue.seq;
        if (isEncourageCueFresh(encCue.at, performance.now())) {
          encFx = { kind: encCue.kind, isHome: encCue.isHome, playerId: encCue.playerId, label: encCue.label, age: 0 };
        }
      }

      if ((!isLiveRunning || sim.completed) && !dirty && !encFx) {
        return;
      }
      dirty = false;

      if (isLiveRunning) {
        renderImpactFlashTimer = Math.max(0, renderImpactFlashTimer - frameDelta);
        for (let i = 0; i < 22; i += 1) joltAge[i] = Math.min(9, joltAge[i] + frameDelta);
        ballPunchAge = Math.min(9, ballPunchAge + frameDelta);
        oneTwoFlashTimer = Math.max(0, oneTwoFlashTimer - frameDelta);
        if (skillGuideState.active && !sim.activeSkillMove) {
          skillGuideState.fadeTtl = Math.max(0, skillGuideState.fadeTtl - frameDelta);
          if (skillGuideState.fadeTtl <= 0.005) {
            skillGuideState.active = false;
            skillGuideState.points.length = 0;
          }
        }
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
      // All v12.36 hit-flash / bounce / shake effects live strictly on the render layer.
      let revealedThisFrame = false;
      if (isLiveRunning && !sim.completed) {
        // v12.42: at 2x a dramatic dead ball is felt at ~1.35x (render-only, FIXED_DT untouched)
        // v12.76 normal play (a trick, a shot in flight) runs at real time: only a real big chance slows
        const gainTarget = sim.liveMoment ? resolveLiveMomentSlowMoGain(sim.liveMoment.xg) : 0;
        const gainEase = 1 - Math.exp(-frameDelta / LIVE_MOMENT_GAIN_EASE_SEC);
        liveMomentGain += (gainTarget - liveMomentGain) * gainEase;
        // v12.84 the build-up plays at real time; only the decisive strike slows (eased, never snaps)
        const paceGainTarget = sim.liveMoment
          ? resolveLiveStrikeSlowMoGain(sim.liveMoment.strikeXg ?? 0) *
            resolveLiveMomentStrikeWindow(sim.liveMoment, sim.ball.flightType, sim.simTime)
          : 0;
        liveMomentPaceGain +=
          (paceGainTarget - liveMomentPaceGain) * (1 - Math.exp(-frameDelta / LIVE_STRIKE_SLOWMO_EASE_SEC));
        const momentPace = resolveLiveMomentPace(sim, curSpeed, liveMomentPaceGain);
        const visualPaceMult =
          momentPace *
          resolveSetPieceVisualPaceMult(sim, curSpeed) *
          resolveWhistleSlowMoPace(sim, curSpeed);
        sinceHitstop += frameDelta;
        const hitstopHold = Math.min(frameDelta, renderHitstopTimer);
        renderHitstopTimer -= hitstopHold;
        accumulatorRef.current += (frameDelta - hitstopHold) * curSpeed * visualPaceMult;
        let safetySteps = 0;
        while (accumulatorRef.current >= FIXED_DT && !sim.completed && safetySteps < 20) {
          stepPitchSim(sim, FIXED_DT);
          accumulatorRef.current -= FIXED_DT;
          safetySteps += 1;

          // v12.57 what just happened on the pitch: the sound, and the live-play impact effects
          pollPitchMatchEventFeed(eventFeed, sim, feedEvents);
          if (feedEvents.length > 0) {
            toneFeedEvents(feedEvents, sim);
            pitchMatchSfx.playEvents(feedEvents);
            if (isPixelBroadcastMode(curViewMode)) applyFeedImpactFx(sim, feedEvents, curSpeed);
          }
          pitchMatchSfx.playContacts(pollContactSounds(contactSounds, sim, contactCues));
          if (crowdDirector) {
            const crowd = stepCrowdDirector(
              crowdDirector,
              {
                dt: FIXED_DT,
                minute: sim.matchMinuteFloat,
                homeGoals: sim.homeGoalsLive,
                awayGoals: sim.awayGoalsLive,
                ballX: sim.ball.x,
                homeInPossession: sim.ball.ownerIdx !== null ? sim.ball.ownerTeamIsHome : null,
                speed: curSpeed,
              },
              feedEvents,
            );
            crowdBed = crowd.bed;
            if (crowd.reactions.length > 0) pitchMatchSfx.playCrowd(crowd.reactions);
          }

          if (isPixelBroadcastMode(curViewMode)) {
            noteStrikes(sim);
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
          // v12.55 a live-resolved half reports what the pitch just produced (the goal the moment it is in)
          while (emittedLiveEvents < sim.liveEvents.length) {
            const live = sim.liveEvents[emittedLiveEvents];
            emittedLiveEvents += 1;
            revealedThisFrame = true;
            callbacksRef.current.onLiveEvent?.(live.key, live.event);
          }
        }
        if (sim.completed) {
          accumulatorRef.current = 0;
        }
        takeOnZoomTimer = Math.max(0, takeOnZoomTimer - frameDelta);
        // a scripted moment lifts the murmur - not while the home stands are silent after an away goal
        const crowdStunned = crowdDirector !== null && crowdDirector.stun > 0.3;
        pitchMatchSfx.setCrowdBed(crowdStunned ? crowdBed : Math.max(crowdBed, sim.director ? 0.32 : 0));
      }

      // Discrete React notifications (never 60fps!)
      const intMin = Math.min(sim.endMinute, Math.floor(sim.matchMinuteFloat));
      if (intMin !== lastNotifiedMin) {
        lastNotifiedMin = intMin;
        callbacksRef.current.onMinuteChange?.(intMin);
      }

      // v12.56 the board's added time and the minute of it on the clock (45+N)
      const addedAnnounced = sim.addedTime?.boardShown ? sim.addedTime.announced : 0;
      const addedNow = resolveAddedMinuteNow(sim);
      const addedSig = `${addedAnnounced}|${addedNow}`;
      if (addedSig !== lastAddedTimeSig) {
        lastAddedTimeSig = addedSig;
        callbacksRef.current.onAddedTimeChange?.(addedAnnounced, addedNow);
      }

      // v12.56 added time is open play, not a highlight: only a scene (or the wait for the last one) is
      const highlightActive = Boolean(
        sim.director || (sim.matchMinuteFloat >= sim.endMinute && !sim.completed && addedAnnounced <= 0),
      );
      const activeEventMin = sim.director ? sim.director.event.minute : null;
      const bigChance = Boolean(sim.liveMoment || (sim.director && !sim.director.live && sim.director.stage !== 'reveal'));
      if (
        highlightActive !== lastNotifiedHighlight ||
        bigChance !== lastNotifiedBigChance ||
        activeEventMin !== lastNotifiedHighlightMin
      ) {
        lastNotifiedHighlight = highlightActive;
        lastNotifiedHighlightMin = activeEventMin;
        lastNotifiedBigChance = bigChance;
        callbacksRef.current.onHighlightActiveChange?.(highlightActive, activeEventMin, bigChance);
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
        const traceSide = livePropsRef.current.userSide;
        const trace =
          sim.liveResolve && traceSide
            ? mergeLivePitchTrace(traceCarryRef.current, extractPitchSideTrace(sim, traceSide === 'home'))
            : null;
        traceCarryRef.current = null;
        callbacksRef.current.onHalfComplete?.(
          sim.liveResolve
            ? { events: sim.liveEvents.map((e) => ({ ...e })), metrics: { ...sim.liveMetrics }, trace }
            : undefined,
        );
      }

      // Interpolation alpha for silky rendering at any display refresh rate
      const alpha = isLiveRunning && !sim.completed
        ? Math.max(0, Math.min(1, accumulatorRef.current / FIXED_DT))
        : 1;

      // Team kit contrast guard (cached per club color signature)
      const nextKitSig = `${hClub.primaryColor}|${hClub.secondaryColor ?? ''}|${aClub.primaryColor}|${aClub.secondaryColor ?? ''}`;
      if (kitSig !== nextKitSig) {
        kitSig = nextKitSig;
        // v12.32 Kit Clash Guard: hue distance + both-bright / both-dark clash -> away change kit
        const matchKits = resolveMatchKitColors(
          hClub.primaryColor,
          hClub.secondaryColor,
          aClub.primaryColor,
          aClub.secondaryColor,
        );
        cachedKitColors = {
          homeFill: matchKits.home.primary,
          homeStroke: matchKits.home.secondary,
          homeText: getContrastText(matchKits.home.primary),
          homeShorts: matchKits.home.shorts,
          awayFill: matchKits.away.primary,
          awayStroke: matchKits.away.secondary,
          awayText: getContrastText(matchKits.away.primary),
          awayShorts: matchKits.away.shorts,
        };
        cachedRefereeKit = resolveRefereeKit(matchKits.home.primary, matchKits.away.primary);
      }
      const {
        homeFill,
        homeStroke,
        homeText,
        homeShorts,
        awayFill,
        awayStroke,
        awayText,
        awayShorts,
      } = cachedKitColors;

      const inShotFlight = sim.director?.stage === 'shot_flight';
      const bx = lerp(sim.ball.prevX, sim.ball.x, alpha);
      const by = lerp(sim.ball.prevY, sim.ball.y, alpha);
      const bz = lerp(sim.ball.prevZ, sim.ball.z, alpha);

      if (isPixelBroadcastMode(curViewMode)) {
        // ====================================================================
        // TV BROADCAST PIXEL VIEW (World Pass + Screen-Space HUD Pass)
        // ====================================================================
        ctx.imageSmoothingEnabled = false;

        // v12.58 4x steps / draws its light tier too (the pool only takes the strike / goal / save kinds there)
        fxPool.step(isLiveRunning || finalPaperLeft >= 0 ? frameDelta : 0);

        const ballWorldTarget = pitchNormToWorldNorm(bx, by);
        let framingPitchX: number | null = null;
        let framingPitchY: number | null = null;
        const foulFrame = sim.foulSpotHighlight;
        if (foulFrame && foulFrame.ttl > 0 && sim.whistlePauseTimer > 0) {
          // v12.47 the whistle holds play: the camera frames the foul spot
          framingPitchX = foulFrame.x;
          framingPitchY = foulFrame.y;
        } else if (sim.director?.stage === 'set_piece_setup') {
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
        } else if (
          sim.ball.ownerIdx === null &&
          sim.ball.flightType !== 'loose' &&
          (sim.ball.passTargetIdx !== null || sim.ball.flightType === 'shot')
        ) {
          // v12.57 lead framing: a pass / shot in flight pulls the camera a third of the way toward where
          // it is going, so a long switch's receiver is on screen before the ball gets there (render-only)
          framingPitchX = sim.ball.destX;
          framingPitchY = sim.ball.destY;
        }
        const framingWorld =
          framingPitchX !== null && framingPitchY !== null
            ? pitchNormToWorldNorm(framingPitchX, framingPitchY)
            : null;
        const momentDepth = resolveLiveMomentRenderDepth(sim, curSpeed, liveMomentGain);
        // v12.84 the cinema bars follow the strike's slow-motion only (the build-up is framed by the push-in)
        const strikeDepth = resolveLiveMomentRenderDepth(sim, curSpeed, liveMomentPaceGain);
        const isBoxAction = Boolean(
          momentDepth > 0.2 ||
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
          farStand: true,
          framingAnchorX: framingWorld ? framingWorld.x : null,
          framingAnchorY: framingWorld ? framingWorld.y : null,
          zoomBoost:
            (foulFrame && foulFrame.ttl > 0 && sim.whistlePauseTimer > 0 && curSpeed !== 4
              ? WHISTLE_ZOOM_BOOST
              : 1 + LIVE_MOMENT_ZOOM_BOOST * momentDepth) *
            (1 + TAKE_ON_ZOOM_PUNCH * resolveTakeOnZoomEnvelope(takeOnZoomTimer)),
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

        const worldPitchBuf = stadiumRenderer.ensureBaseCanvas({
          theme: curFinalTheme,
          homeColor: homeFill,
          awayColor: awayFill,
          isBigMatch: sim.isBigMatch,
          mowPattern: curMowOverride ?? resolveStadiumMowPattern(hClub.id, curFinalTheme),
        });
        if (worldPitchBuf) {
          ctx.drawImage(
            worldPitchBuf as unknown as CanvasImageSource,
            Math.round(proj.originWorldX),
            Math.round(proj.originWorldY),
            Math.round(PITCH_WORLD_W * proj.pixelScale),
            Math.round(PITCH_WORLD_H * proj.pixelScale),
          );
        }

        if (proj.originWorldY > 0) {
          drawFarStand(
            ctx,
            proj,
            stadiumRenderer.ensureFarStandCanvas({
              theme: curFinalTheme,
              homeColor: homeFill,
              awayColor: awayFill,
              isBigMatch: sim.isBigMatch,
            }),
            sim.simTime,
            curSpeed === 4 ? 0 : crowdExcitement,
            width,
          );
        }

        const ledGoalAge = ledGoalAt >= 0 ? sim.simTime - ledGoalAt : -1;
        if (ledGoalAge >= 0 && ledGoalAge < LED_GOAL_BOARD_SEC) {
          ledGoalBoard.color = ledGoalIsHome ? homeFill : awayFill;
          ledGoalBoard.age = ledGoalAge;
        } else if (ledGoalAge < 0 || ledGoalAge > LED_GOAL_BOARD_SEC + 1) {
          ledGoalAt = -1;
        }
        drawStadiumLiveDetails(ctx, proj, {
          simTime: sim.simTime,
          theme: curFinalTheme,
          speedMult: curSpeed,
          crowdExcitement,
          homeColor: homeFill,
          awayColor: awayFill,
          isBigMatch: sim.isBigMatch,
          goalBoard: ledGoalAge >= 0 && ledGoalAge < LED_GOAL_BOARD_SEC ? ledGoalBoard : null,
        });

        if (curSpeed !== 4 && sim.activeSkillMove) {
          const sk = sim.activeSkillMove;
          const isNewSkill =
            !skillGuideState.active ||
            skillGuideState.id !== sk.id ||
            Math.abs(skillGuideState.startX - sk.startX) > 0.001 ||
            Math.abs(skillGuideState.startY - sk.startY) > 0.001;
          if (isNewSkill) {
            skillGuideState.active = true;
            skillGuideState.id = sk.id;
            skillGuideState.isHome = sk.isHome;
            skillGuideState.startX = sk.startX;
            skillGuideState.startY = sk.startY;
            skillGuideState.endX = sk.endX;
            skillGuideState.endY = sk.endY;
            skillGuideState.ballStartX = sk.ballStartX;
            skillGuideState.ballStartY = sk.ballStartY;
            skillGuideState.lateralSign = sk.lateralSign;
            skillGuideState.points.length = 0;
            skillGuideState.points.push({ x: sk.ballStartX, y: sk.ballStartY, z: 0 });
          }
          skillGuideState.progress = sk.progress;
          skillGuideState.fadeTtl = skillGuideState.maxFadeTtl;
          const lastSample = skillGuideState.points[skillGuideState.points.length - 1];
          if (
            !lastSample ||
            Math.hypot(bx - lastSample.x, by - lastSample.y) > 0.003 ||
            Math.abs(bz - lastSample.z) > 0.04
          ) {
            if (skillGuideState.points.length < 36) {
              skillGuideState.points.push({ x: bx, y: by, z: bz });
            }
          }
        }

        // v13.0 a final is over: strips of paper come down over the pitch for a few seconds
        if ((curFinalTheme ?? 'none') !== 'none' && sim.half === 2 && sim.addedTime?.finalWhistle === true) {
          if (finalPaperLeft < 0) finalPaperLeft = FINAL_PAPER_SEC;
        }
        if (finalPaperLeft > 0 && curSpeed !== 4 && !isCalm()) {
          finalPaperLeft = Math.max(0, finalPaperLeft - frameDelta);
          finalPaperTick -= frameDelta;
          if (finalPaperTick <= 0) {
            finalPaperTick = FINAL_PAPER_EVERY_SEC;
            finalPaperSeq += 1;
            const span = proj.viewMaxPitchX - proj.viewMinPitchX;
            fxPool.spawn({
              kind: 'final_paper',
              x: proj.viewMinPitchX + span * ((finalPaperSeq * 0.618) % 1),
              y: 0.12 + 0.7 * ((finalPaperSeq * 0.377) % 1),
              z: 0.9,
              color: curFinalTheme === 'ucl_final' ? ['#e2e8f0', '#93c5fd', '#f8fafc'][finalPaperSeq % 3] : ['#fde68a', '#f8fafc', '#fca5a5'][finalPaperSeq % 3],
              speedMult: curSpeed,
            });
          }
        }
        // v13.0 the frame that was struck rings on for half a second
        ringingAge += frameDelta;
        skyBurstY = proj.viewMinPitchY + (proj.viewMaxPitchY - proj.viewMinPitchY) * 0.13;
        const frameShake = ringingFrame
          ? { side: ringingFrame, px: resolveWoodworkShakePx(ringingAge, curSpeed, isCalm()) }
          : null;
        if (curSpeed !== 4) turfScars.draw(ctx, proj.pitchToScreen);
        // v15.5 a one-touch move leaves its way on the grass for a moment
        const comboPath = curSpeed !== 4 ? resolveComboPath(sim) : null;
        if (comboPath) drawComboPath(ctx, proj.pitchToScreen, comboPath, comboPath.isHome ? homeFill : awayFill, proj.pixelScale);
        drawPixelGoalsBackLayer(ctx, proj, sim.goalRipple, frameShake);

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

        // v12.37 set-piece breathing room (render only): the spot is ringed while the whistle
        // goes, then a slim dark pulse bridges the cut to the staged set piece
        if (sim.director && sim.director.stage === 'earn_set_piece' && sim.director.setPieceSpot) {
          const sp = proj.pitchToScreen(sim.director.setPieceSpot.x, sim.director.setPieceSpot.y);
          const beat = (sim.director.stageTimer * 2.2) % 1;
          ctx.save();
          ctx.strokeStyle = '#fde68a';
          ctx.globalAlpha = 0.85 - beat * 0.55;
          ctx.lineWidth = 1.6 * proj.pixelScale;
          ctx.beginPath();
          ctx.ellipse(
            Math.round(sp.x),
            Math.round(sp.y),
            (7 + beat * 9) * proj.pixelScale,
            (3.5 + beat * 4.5) * proj.pixelScale,
            0,
            0,
            Math.PI * 2,
          );
          ctx.stroke();
          ctx.restore();
        }
        const setPieceDissolve = resolveSetPieceDissolveAlpha(sim.director);
        if (setPieceDissolve > 0.01) {
          ctx.fillStyle = `rgba(2, 6, 23, ${(setPieceDissolve * 0.42).toFixed(3)})`;
          ctx.fillRect(0, 0, width, height);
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
          if (sim.passArc.targetRing || Math.hypot(p2.x - p0.x, p2.y - p0.y) > 95 * proj.pixelScale) {
            const dot = Math.max(2, Math.round(2 * proj.pixelScale));
            ctx.fillStyle = sim.passArc.targetRing ? '#67e8f9' : sim.passArc.color;
            ctx.globalAlpha = Math.min(0.9, sim.passArc.alpha + 0.18);
            for (const t of [0.16, 0.34, 0.52, 0.70, 0.86]) {
              const mt = 1 - t;
              const qx = mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x;
              const qy = mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y;
              ctx.fillRect(Math.round(qx - dot * 0.5), Math.round(qy - dot * 0.5), dot, dot);
            }
          }
          if (sim.passArc.targetRing) {
            // v12.33 through-ball landing ring: cyan / emerald pulse until the ball arrives
            const pulse = 0.5 + 0.5 * Math.sin(sim.simTime * 9);
            ctx.setLineDash([]);
            ctx.globalAlpha = Math.min(0.95, sim.passArc.alpha + 0.3);
            ctx.strokeStyle = pulse > 0.5 ? '#22d3ee' : '#34d399';
            ctx.lineWidth = 1.8 * proj.pixelScale;
            ctx.beginPath();
            ctx.ellipse(
              Math.round(p2.x),
              Math.round(p2.y),
              (6 + pulse * 3) * proj.pixelScale,
              (3 + pulse * 1.5) * proj.pixelScale,
              0,
              0,
              Math.PI * 2,
            );
            ctx.stroke();
          }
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
        if (sim.foulSpotHighlight && sim.foulSpotHighlight.ttl > 0) {
          const fh = sim.foulSpotHighlight;
          const victimTeam = fh.victimIsHome ? sim.homeAgents : sim.awayAgents;
          const foulerTeam = fh.victimIsHome ? sim.awayAgents : sim.homeAgents;
          const victimAgent = victimTeam[fh.victimIdx];
          const foulerAgent = foulerTeam[fh.foulerIdx];
          const toAgentScreen = (a: (typeof victimTeam)[number] | undefined) =>
            a ? proj.pitchToScreen(lerp(a.prevX, a.x, alpha), lerp(a.prevY, a.y, alpha)) : null;
          drawFoulSpotHighlight(ctx, {
            spot: proj.pitchToScreen(fh.x, fh.y),
            victim: toAgentScreen(victimAgent),
            fouler: toAgentScreen(foulerAgent),
            pixelScale: proj.pixelScale,
            radiusPx: Math.max(6, 10.5 * proj.pixelScale),
            life: fh.ttl / Math.max(0.01, fh.maxTtl),
            pulsePhase: curSpeed === 4 ? null : sim.simTime,
          });
        }
        drawDeadBallFocus(ctx, sim, (x, y) => proj.pitchToScreen(x, y), proj.pixelScale);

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
          if (!mAgent || !tAgent || mAgent.absent || tAgent.absent) return;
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

        // 1x/2x restrained pixel skill trajectory guide on turf (4x skipped)
        if (curSpeed !== 4) {
          drawSkillTrajectoryGuide(ctx, proj, skillGuideState);
        }

        // Unified 42-deg directional cast shadows + contact AO pass (World Pass)
        const crispKey = `${width}|${currentDpr}|${curViewMode}`;
        if (crispKey !== crispScaleKey) {
          crispScaleKey = crispKey;
          crispScale = 0;
        }
        const artPxAt = (camScale: number) =>
          (camScale * (proj.pixelScale / cameraState.camScale) * resolveFigureSizeMult(width) * currentDpr) / PITCH_SPRITE_ART_SCALE;
        // v15.0 chosen for the view's ordinary zoom, not for the one the camera happens to be at when it opens
        if (crispScale === 0) {
          const mode = curViewMode === 'action_zoom' ? 'action_zoom' : 'wide_tv';
          crispScale = resolveCrispSpriteScale(artPxAt(resolveTargetCamScale(1, undefined, width, height, mode)), currentDpr);
        }
        crispScale = resolveCrispSpriteScale(artPxAt(cameraState.camScale), currentDpr, crispScale);
        const agentSpriteScale = (crispScale * PITCH_SPRITE_ART_SCALE) / currentDpr;
        spriteCache.setDrawnScale(crispScale);
        figureToWorld = agentSpriteScale / proj.pixelScale;
        // v15.1 the ball is drawn on the boots of the man who has it (the match still reads its own place)
        if (curSpeed === 4) {
          clearBallCarry(ballCarry);
        } else {
          const side = sim.ball.ownerTeamIsHome === false ? 11 : 0;
          const carrier = sim.ball.ownerIdx === null || sim.ball.ownerTeamIsHome === null ? -1 : side + sim.ball.ownerIdx;
          const toBody = (flat: number): BallCarryBody | null => {
            const man = agentAt(sim, flat);
            if (man.gkBallInHands || man.absent) return null;
            const view = resolveMotionDrawView(man, ballCarryView, alpha);
            const frame = resolveAgentSpriteFrame(
              struckBody(sim, flat, view ?? man),
              curSpeed,
              view === null && sim.activeSkillMove && flat === (sim.activeSkillMove.isHome ? 0 : 11) + sim.activeSkillMove.actorIdx
                ? sim.activeSkillMove
                : null,
            );
            const lock = resolveAgentFootLock(frame, frame.row, view, man.gaitDress, 1 / figureToWorld, curSpeed, ballCarryLock);
            const toX = PITCH_WORLD_TURF_W / figureToWorld;
            const toY = PITCH_WORLD_TURF_H / figureToWorld;
            return {
              id: flat,
              frameIndex: frame.frameIndex,
              row: frame.row,
              lockX: lock.x,
              lockY: lock.y,
              ballX: (bx - lerp(man.prevX, man.x, alpha)) * toX,
              ballY: (by - lerp(man.prevY, man.y, alpha)) * toY,
              ballZ: bz,
              runX: man.vx * toX,
              runY: man.vy * toY,
              running: Math.hypot(man.vx * PITCH_LENGTH_M, man.vy * PITCH_WIDTH_M) > BALL_CARRY_RUN_MS,
            };
          };
          const last = ballCarry.key >= 0 ? ballCarry.key >> 3 : -1;
          stepBallCarry(
            ballCarry,
            carrier >= 0 ? toBody(carrier) : null,
            isLiveRunning ? frameDelta * curSpeed : 0,
            carrier < 0 && last >= 0 && struckAt[last] >= 0 ? toBody(last) : null,
          );
        }
        const feetOver = ballCarry.key >= 0 ? agentAt(sim, ballCarry.key >> 3) : null;
        const pillDrop = feetOver
          ? Math.max(0, Math.min(14, (by - lerp(feetOver.prevY, feetOver.y, alpha)) * PITCH_WORLD_TURF_H * proj.pixelScale + ballCarry.y * agentSpriteScale - 5))
          : 0;
        carrierPillDrop += (pillDrop - carrierPillDrop) * (1 - Math.exp(-(isLiveRunning ? frameDelta : 0) / 0.22));
        const ballNx = bx + (ballCarry.x * figureToWorld) / PITCH_WORLD_TURF_W;
        const ballNy = by + (ballCarry.y * figureToWorld) / PITCH_WORLD_TURF_H;
        for (let i = 0; i < 11; i += 1) {
          const ha = sim.homeAgents[i];
          const hEntry = spriteCache.getOrBake({
            playerId: ha.profile.playerId,
            kitPrimary: homeFill,
            kitSecondary: homeStroke,
            kitShorts: homeShorts,
            isGk: i === 0,
            player: resolvePlayerObj(ha.profile.playerId),
            isCaptain: ha.profile.playerId === captainIdsRef.current.home,
          });
          const hShadow = shadowPlayerBuffer[i];
          hShadow.nx = ha.absent ? ABSENT_SHADOW_X : lerp(ha.prevX, ha.x, alpha);
          hShadow.ny = lerp(ha.prevY, ha.y, alpha);
          hShadow.heightTier = hEntry.heightTier;
          hShadow.spriteAction = resolveMotionDrawView(ha, drawMotionViews[i])?.spriteAction ?? ha.spriteAction;
          hShadow.facingRight = ha.facingRight;
          hShadow.diveSide = i === 0 ? (ha.gkDiveSide ?? 0) : 0;

          const aa = sim.awayAgents[i];
          const aEntry = spriteCache.getOrBake({
            playerId: aa.profile.playerId,
            kitPrimary: awayFill,
            kitSecondary: awayStroke,
            kitShorts: awayShorts,
            isGk: i === 0,
            player: resolvePlayerObj(aa.profile.playerId),
            isCaptain: aa.profile.playerId === captainIdsRef.current.away,
          });
          const aShadow = shadowPlayerBuffer[11 + i];
          aShadow.nx = aa.absent ? ABSENT_SHADOW_X : lerp(aa.prevX, aa.x, alpha);
          aShadow.ny = lerp(aa.prevY, aa.y, alpha);
          aShadow.heightTier = aEntry.heightTier;
          aShadow.spriteAction = resolveMotionDrawView(aa, drawMotionViews[11 + i])?.spriteAction ?? aa.spriteAction;
          aShadow.facingRight = aa.facingRight;
          aShadow.diveSide = i === 0 ? (aa.gkDiveSide ?? 0) : 0;
        }
        const ref = sim.referee;
        if (ref) {
          const rShadow = shadowPlayerBuffer[22];
          rShadow.nx = lerp(ref.prevX, ref.x, alpha);
          rShadow.ny = lerp(ref.prevY, ref.y, alpha);
          rShadow.heightTier = 'M';
          rShadow.spriteAction = ref.spriteAction;
          rShadow.facingRight = ref.facingRight;
        }
        if (!essentialPrewarmed) {
          // kick-off: only every player's standing frame (keepers: set stance) before the first paint;
          // the stand/jog/sprint cycles and everything else stream in from the 4ms background baker
          essentialPrewarmed = true;
          spriteCache.prewarmEssentialSync(undefined, 0);
          scheduleBackgroundBake();
        }
        drawStadiumWorldShadows(ctx, proj, {
          players: ref ? shadowPlayerBuffer : shadowPlayersOnly,
          ball: { nx: ballNx, ny: ballNy, bz },
          spriteScale: agentSpriteScale,
          speedMult: curSpeed,
          floodlightShadows: stadiumRenderer.isNightProfile(),
        });

        // Tinted 52x52 SD sprite silhouette afterimage ghosts behind players
        if (curSpeed !== 4) {
          let hasActiveGhost = false;
          for (let gi = 0; gi < afterimageSlots.length; gi += 1) {
            if (afterimageSlots[gi].active && afterimageSlots[gi].entry) {
              hasActiveGhost = true;
              break;
            }
          }
          if (hasActiveGhost) {
            {
              const ghostScale = agentSpriteScale;
              const dw = Math.round(PITCH_SPRITE_CELL_W * ghostScale);
              const dh = Math.round(PITCH_SPRITE_CELL_H * ghostScale);
              ctx.save();
              ctx.imageSmoothingEnabled = false;
              for (let gi = 0; gi < afterimageSlots.length; gi += 1) {
                const slot = afterimageSlots[gi];
                if (!slot.active || !slot.entry) continue;
                const lifeFrac = Math.max(0, 1 - slot.age / Math.max(0.01, slot.ttl));
                if (lifeFrac <= 0.02) continue;
                const silhouette = tintBody(slot.entry, slot.frameIndex, slot.row, slot.tintColor);
                if (!silhouette) continue;

                const gp = proj.pitchToScreen(slot.x, slot.y);
                const gdx = Math.round(gp.x - PITCH_SPRITE_CENTER_X * ghostScale);
                const gdy = Math.round(
                  gp.y -
                    (PITCH_SPRITE_FOOT_Y + resolvePitchSpriteScreenLift(slot.frameIndex)) * ghostScale,
                );
                ctx.globalAlpha = lifeFrac * (curSpeed === 2 ? 0.22 : 0.36);
                ctx.drawImage(silhouette, 0, 0, PITCH_SPRITE_ART_CELL, PITCH_SPRITE_ART_CELL, gdx, gdy, dw, dh);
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
        ballSlot.ix = ballNx;
        ballSlot.iy = ballNy;
        ballSlot.sortY = ballNy;
        // v12.55 a ball in the keeper's gloves is drawn in his hands, just after his body
        heldBallScreen = null;
        heldBallGrip = null;
        const holdingKeeper =
          sim.ball.ownerIdx === 0 && sim.ball.ownerTeamIsHome !== null
            ? (sim.ball.ownerTeamIsHome ? sim.homeAgents : sim.awayAgents)[0]
            : null;
        heldBallKeeper =
          holdingKeeper && holdingKeeper.gkBallInHands && holdingKeeper.spriteAction !== 'gk_hold_bounce'
            ? holdingKeeper
            : null;
        if (heldBallKeeper) {
          ballSlot.sortY = lerp(heldBallKeeper.prevY, heldBallKeeper.y, alpha) + 1e-6;
        }
        // v13.0 a throw-in: the ball goes with the taker's hands, above his head and clear of his face
        const throwIn = sim.restart?.kind === 'throw_in' && sim.restart.phase === 'ready' ? sim.restart : null;
        const thrower = throwIn ? (throwIn.teamIsHome ? sim.homeAgents : sim.awayAgents)[throwIn.takerIdx] : null;
        heldBallThrower =
          thrower && PITCH_THROW_IN_HOLD_ACTIONS.has(thrower.motionVariant ?? thrower.spriteAction) && bz > PITCH_BALL_REST_Z
            ? thrower
            : null;
        heldBallScale = HELD_BALL_DRAW_SCALE;
        if (heldBallThrower) {
          ballSlot.sortY = lerp(heldBallThrower.prevY, heldBallThrower.y, alpha) + 1e-6;
        }
        const refSlot = ySortBuffer[23];
        refSlot.kind = 'referee';
        if (ref) {
          refSlot.ix = lerp(ref.prevX, ref.x, alpha);
          refSlot.iy = lerp(ref.prevY, ref.y, alpha);
          refSlot.sortY = refSlot.iy;
        } else {
          refSlot.sortY = Number.POSITIVE_INFINITY;
        }

        ySortBuffer.sort((a, b) => a.sortY - b.sortY);
        // v15.0 dust and rings lie on the turf: the figures stand in them (the bursts are drawn over them, below)
        const fxArtDot = Math.max(1, Math.round((agentSpriteScale / PITCH_SPRITE_ART_SCALE) * currentDpr)) / currentDpr;
        const ballMidPx = resolvePixelBallRestLiftPx(agentSpriteScale);
        const projectFx = (nx: number, ny: number, nz: number, nz0: number, kind: PitchFxKind) => {
          const p = proj.pitchToScreen(nx, ny);
          // v12.57 born at the ball's drawn height; its own little hop keeps the v12.56 scale
          const lift = resolvePitchBallLiftPx(nz0) + (nz - nz0) * 28;
          return {
            x: p.x,
            y: p.y - Math.max(0, lift) * proj.pixelScale - (PITCH_BALL_HEIGHT_FX_KINDS.has(kind) ? ballMidPx : 0),
          };
        };
        fxPool.draw(ctx, projectFx, agentSpriteScale, fxArtDot, 'under');
        redrawBall = null;

        const radarBox = tacticalRadarRect(width, height);
        const radarH = radarBox.radarH;
        const radarReserveH = radarH + 10;
        // v12.32 name pill collision: carrier/focal placed first, others get one Y-offset try then hide
        const placedNamePills: { x: number; y: number; w: number; h: number }[] = [];
        const pendingNamePills: {
          fullName: string;
          fx: number;
          fy: number;
          isCarrier: boolean;
          isFocal: boolean;
          kitColor: string;
          roleStyle: ReturnType<typeof resolvePitchRoleBadgeStyle> | null;
          isUserTeam: boolean | undefined;
        }[] = [];
        // v12.35: one sky-cyan (or gold-white fallback) palette marks every user-team element
        const userMarkPalette =
          curUserSide === null
            ? null
            : resolveUserTeamMarkPalette(curUserSide === 'home' ? homeFill : awayFill);
        const userPointerFill =
          curUserSide === null
            ? null
            : resolveUserCarrierPointerColor(curUserSide === 'home' ? homeFill : awayFill);
        const NAME_PILL_BOX_W = 88;
        const NAME_PILL_BOX_H = 26;
        const namePillBoxOverlaps = (cx: number, top: number): boolean => {
          for (let p = 0; p < placedNamePills.length; p += 1) {
            const existing = placedNamePills[p];
            if (
              Math.abs(cx - existing.x) < NAME_PILL_BOX_W &&
              Math.abs(top - existing.y) < NAME_PILL_BOX_H
            ) {
              return true;
            }
          }
          return false;
        };
        type NamePillOptions = {
          readonly isCarrier: boolean;
          readonly isFocal: boolean;
          readonly kitColor: string;
          readonly roleStyle: ReturnType<typeof resolvePitchRoleBadgeStyle> | null;
          readonly isUserTeam?: boolean;
        };
        type PlacedNamePill = {
          readonly text: string;
          readonly tx: number;
          readonly ty: number;
          readonly options: NamePillOptions;
        };
        const NAME_PILL_FONT = '700 8.5px system-ui, sans-serif';
        const NAME_PILL_FOCAL_FONT = '800 9px system-ui, sans-serif';
        const measureNamePillText = (text: string, focal: boolean): number => {
          const cache = focal ? namePillFocalWidthCache : namePillWidthCache;
          let w = cache.get(text);
          if (w === undefined) {
            if (cache.size > 256) cache.clear();
            ctx.save();
            ctx.font = focal ? NAME_PILL_FOCAL_FONT : NAME_PILL_FONT;
            w = ctx.measureText(text).width;
            ctx.restore();
            cache.set(text, w);
          }
          return w;
        };
        const NAME_PILL_KIT_BAR_W = 3.5;
        // v12.47 user pill = deep navy with the team-mark bar; opponent pill = dark wine with a rose
        // bar (crimson for their focal point)
        const USER_NAME_PILL_FILL = 'rgba(10, 22, 42, 0.88)';
        const OPPONENT_NAME_PILL_FILL = 'rgba(30, 14, 22, 0.86)';
        // v12.39: placement keeps the priority order (carrier, focal, others); painting happens
        // later in reverse so the carrier's pill ends up on top of everything else
        const placeRealNameRolePill = (
          fullName: string,
          fx: number,
          fy: number,
          options: NamePillOptions,
        ): PlacedNamePill | null => {
          const shortName = formatPitchPlayerShortName(fullName, 8);
          if (!shortName) return null;
          const baseText = options.isFocal
            ? `${options.roleStyle?.glyph ?? USER_FOCAL_GLYPH} ${shortName}`
            : shortName;
          const text = options.isCarrier ? `⚽ ${baseText}` : baseText;
          const tx = Math.round(fx);
          let ty = Math.round(fy + Math.max(8, 7.5 * proj.pixelScale));
          const isPriority = options.isCarrier || options.isFocal;

          if (namePillBoxOverlaps(tx, ty)) {
            const offsetTy = ty + 14;
            if (!namePillBoxOverlaps(tx, offsetTy)) {
              ty = offsetTy;
            } else if (!isPriority) {
              return null;
            }
          }

          const inCornerRadar =
            tx < radarBox.rx + radarBox.radarW + 16 &&
            ty > radarBox.ry - 12;
          if (tx < 24 || tx > width - 24 || ty < 22 || ty > height - 16 || inCornerRadar) {
            return null;
          }
          const textW = measureNamePillText(text, options.isFocal === true);
          const hasRoleDot = Boolean(
            !options.isFocal && options.roleStyle && options.roleStyle.category !== 'default',
          );
          const pillW = Math.round(textW + (hasRoleDot ? 15 : 8) + NAME_PILL_KIT_BAR_W);
          placedNamePills.push({ x: tx, y: ty, w: pillW, h: 13 });
          return { text, tx, ty, options };
        };
        const drawRealNameRolePill = (placed: PlacedNamePill) => {
          const { text, tx, ty, options } = placed;
          ctx.save();
          ctx.font = options.isFocal ? NAME_PILL_FOCAL_FONT : NAME_PILL_FONT;
          const hasRoleDot = Boolean(
            !options.isFocal && options.roleStyle && options.roleStyle.category !== 'default',
          );
          const isUserPill = options.isUserTeam === true && userMarkPalette !== null;
          const kitBarW = NAME_PILL_KIT_BAR_W;
          const extraW = (hasRoleDot ? 15 : 8) + kitBarW;
          const pillW = Math.round(measureNamePillText(text, options.isFocal === true) + extraW);
          const pillH = 13;
          const pillX = Math.round(tx - pillW * 0.5);

          const isOpponentPill = options.isUserTeam === false;
          const isOpponentFocal = isOpponentPill && options.isFocal;
          ctx.fillStyle = isUserPill
            ? USER_NAME_PILL_FILL
            : isOpponentPill
              ? OPPONENT_NAME_PILL_FILL
              : options.isFocal
                ? 'rgba(20, 15, 6, 0.84)'
                : options.isCarrier
                  ? 'rgba(9, 13, 22, 0.88)'
                  : 'rgba(9, 13, 22, 0.76)';
          // v12.39: the carrier's pill takes the carrier-highlight colour (user gold / opponent
          // rose) with a heavier border; user team = team-mark border, opponent = calm slate
          ctx.strokeStyle = options.isCarrier
            ? options.isUserTeam === true
              ? userPointerFill ?? '#fde047'
              : options.isUserTeam === false
                ? OPPONENT_CARRIER_POINTER_CORE
                : 'rgba(248, 250, 252, 0.86)'
            : isOpponentFocal
              ? OPPONENT_FOCAL_BORDER
              : options.isFocal
                ? 'rgba(251, 191, 36, 0.90)'
                : isUserPill && userMarkPalette
                  ? userMarkPalette.inner
                  : options.isUserTeam === false
                    ? 'rgba(71, 85, 105, 0.42)'
                    : options.roleStyle && options.roleStyle.category !== 'default'
                      ? options.roleStyle.borderColor
                      : 'rgba(148, 163, 184, 0.42)';
          ctx.lineWidth = options.isCarrier ? 1.8 : isUserPill ? 1.4 : options.isFocal ? 1.15 : 1;
          ctx.beginPath();
          ctx.roundRect(pillX, ty, pillW, pillH, 3);
          ctx.fill();
          ctx.stroke();

          // On-pitch colour bar on the pill's left edge (team at a glance); v12.39: the user's
          // team gets a 3px team-mark strip with a 1px kit-coloured core.
          if (isUserPill && userMarkPalette) {
            ctx.fillStyle = userMarkPalette.inner;
            ctx.fillRect(pillX + 1, ty + 1, kitBarW, pillH - 2);
            ctx.fillStyle = options.kitColor;
            ctx.fillRect(pillX + 2, ty + 3, 1, pillH - 6);
          } else if (isOpponentPill) {
            ctx.fillStyle = isOpponentFocal ? OPPONENT_FOCAL_BAR : OPPONENT_ROLE_BAR;
            ctx.fillRect(pillX + 1, ty + 1, kitBarW, pillH - 2);
          } else {
            ctx.fillStyle = options.kitColor;
            ctx.fillRect(pillX + 1, ty + 1, kitBarW, pillH - 2);
          }

          const midPillY = ty + pillH * 0.5 + 0.3;
          if (hasRoleDot && options.roleStyle) {
            const dxDot = pillX + 6 + kitBarW;
            ctx.fillStyle = options.roleStyle.dotColor;
            ctx.beginPath();
            ctx.moveTo(dxDot, midPillY - 2.4);
            ctx.lineTo(dxDot + 2.4, midPillY);
            ctx.lineTo(dxDot, midPillY + 2.4);
            ctx.lineTo(dxDot - 2.4, midPillY);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = options.isUserTeam === false ? '#cbd5e1' : '#f8fafc';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(text, pillX + 11 + kitBarW, midPillY);
          } else {
            ctx.fillStyle = isOpponentFocal
              ? OPPONENT_FOCAL_DOT
              : options.isFocal
                ? '#fef08a'
                : options.isUserTeam === false
                  ? '#cbd5e1'
                  : '#f8fafc';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(text, tx + kitBarW * 0.5, midPillY);
          }
          ctx.restore();
        };

        // v12.35: large 10x7 pixel inverted triangle (gold, bold navy outline, soft bounce)
        // above the head of the user's ball carrier
        const resolveHeadTopScreenY = (fy: number, headDy: number): number =>
          Math.round(
            fy - (PITCH_SPRITE_FOOT_Y - (PITCH_SPRITE_HEAD_TOP_Y + headDy)) * agentSpriteScale,
          );
        const drawUserCarrierPointer = (
          fx: number,
          fy: number,
          headDx: number,
          headDy: number,
        ) => {
          const u = Math.max(1, Math.round(proj.pixelScale));
          const bob =
            curSpeed === 4 ? 0 : Math.round((0.5 + 0.5 * Math.sin(sim.simTime * 5.2)) * u * 2);
          const tipY = resolveHeadTopScreenY(fy, headDy) - 3 * u - bob;
          const rows = USER_CARRIER_POINTER_ROWS;
          const left =
            Math.round(fx + headDx * agentSpriteScale) -
            Math.floor((USER_CARRIER_POINTER_W * u) / 2);
          const top = tipY - USER_CARRIER_POINTER_H * u;
          const o = USER_CARRIER_POINTER_OUTLINE_WIDTH * u;
          ctx.save();
          // Bold outline: every row grown by the outline width, then the fill on top
          ctx.fillStyle = USER_CARRIER_POINTER_OUTLINE;
          for (let r = 0; r < rows.length; r += 1) {
            const w = rows[r];
            const rowX = left + ((USER_CARRIER_POINTER_W - w) / 2) * u;
            ctx.fillRect(rowX - o, top + r * u - o, w * u + o * 2, u + o * 2);
          }
          ctx.fillStyle = userPointerFill ?? '#fde047';
          for (let r = 0; r < rows.length; r += 1) {
            const w = rows[r];
            const rowX = left + ((USER_CARRIER_POINTER_W - w) / 2) * u;
            ctx.fillRect(rowX, top + r * u, w * u, u);
          }
          // One-row top sheen keeps the marker readable on pale kits and bright turf
          ctx.fillStyle = USER_CARRIER_POINTER_SHEEN;
          ctx.fillRect(left + u, top, (USER_CARRIER_POINTER_W - 2) * u, u);
          ctx.restore();
        };

        // v12.39: smaller static 9x6 white-rose triangle over the opponent's ball carrier
        const drawOpponentCarrierPointer = (
          fx: number,
          fy: number,
          headDx: number,
          headDy: number,
        ) => {
          const u = Math.max(1, Math.round(proj.pixelScale));
          ctx.save();
          drawPixelInvertedTriangle(
            ctx,
            fx + headDx * agentSpriteScale,
            resolveHeadTopScreenY(fy, headDy) - 3 * u,
            u,
            OPPONENT_CARRIER_POINTER_ROWS,
            OPPONENT_CARRIER_POINTER_FILL,
            USER_CARRIER_POINTER_OUTLINE,
            1,
            OPPONENT_CARRIER_POINTER_CORE,
          );
          ctx.restore();
        };

        // v12.35: small hollow triangle over the user-team receiver of a pass in flight
        const drawUserPassTargetHint = (
          fx: number,
          fy: number,
          headDx: number,
          headDy: number,
        ) => {
          const u = Math.max(1, Math.round(proj.pixelScale));
          const rows = USER_PASS_TARGET_HINT_ROWS;
          const cols = rows[0];
          const tipY = resolveHeadTopScreenY(fy, headDy) - 3 * u;
          const left = Math.round(fx + headDx * agentSpriteScale) - Math.floor((cols * u) / 2);
          const top = tipY - rows.length * u;
          ctx.save();
          for (let passIdx = 0; passIdx < 2; passIdx += 1) {
            // pass 0: dark drop outline one pixel lower, pass 1: translucent coloured outline
            const dy = passIdx === 0 ? u : 0;
            ctx.globalAlpha = passIdx === 0 ? 0.5 : 0.82;
            ctx.fillStyle = passIdx === 0 ? USER_CARRIER_POINTER_OUTLINE : userPointerFill ?? '#fde047';
            for (let r = 0; r < rows.length; r += 1) {
              const w = rows[r];
              const rowX = left + ((cols - w) / 2) * u;
              const rowY = top + r * u + dy;
              if (r === 0 || w <= 2) {
                ctx.fillRect(rowX, rowY, w * u, u);
              } else {
                ctx.fillRect(rowX, rowY, u, u);
                ctx.fillRect(rowX + (w - 1) * u, rowY, u, u);
              }
            }
          }
          ctx.restore();
        };

        const footRingRadiusPx = Math.max(6, 10.5 * proj.pixelScale);

        // v13.0 the head (screen) and feet of the man the callout belongs to: the label goes along with him
        let calloutMan: { x: number; headY: number; underY: number } | null = null;
        let userCarrierPointer: { fx: number; fy: number; headDx: number; headDy: number } | null =
          null;
        let userPassTargetHint: { fx: number; fy: number; headDx: number; headDy: number } | null =
          null;
        let opponentCarrierPointer: {
          fx: number;
          fy: number;
          headDx: number;
          headDy: number;
        } | null = null;
        // v12.39: micro pips over every user-team player that is not the carrier / pass target
        const userMicroPips: { x: number; headTopY: number }[] = [];
        let cardFlashAnchor: {
          fx: number;
          fy: number;
          headDx: number;
          headDy: number;
          hasPointer: boolean;
        } | null = null;
        // v12.84 the man a personal word was for: a small gold chevron rises over him
        let encourageAnchor: {
          fx: number;
          fy: number;
          headDx: number;
          headDy: number;
          hasPointer: boolean;
        } | null = null;
        const passInFlight =
          curSpeed !== 4 &&
          sim.ball.ownerIdx === null &&
          sim.ball.flightProgress < 1 &&
          sim.ball.flightType !== 'shot' &&
          sim.ball.passTargetTeamIsHome !== null &&
          sim.ball.passTargetIdx !== null;
        const cardFlash = sim.cardFlash && sim.cardFlash.ttl > 0 ? sim.cardFlash : null;
        for (let sIdx = 0; sIdx < ySortBuffer.length; sIdx += 1) {
          const item = ySortBuffer[sIdx];
          if (item.kind === 'agent') {
            const agent = (item.isHome ? sim.homeAgents : sim.awayAgents)[item.idx];
            if (agent.absent) continue;
            const flatIdx = item.isHome ? item.idx : 11 + item.idx;
            const isGk = item.idx === 0;
            const isCarrier =
              sim.ball.ownerTeamIsHome === item.isHome &&
              sim.ball.ownerIdx === item.idx;
            const sp = proj.pitchToScreen(item.ix, item.iy);
            const footX = snapToDevicePx(sp.x, currentDpr);
            const footY = snapToDevicePx(sp.y, currentDpr);
            const teamPrimary = item.isHome ? homeFill : awayFill;
            const teamSecondary = item.isHome ? homeStroke : awayStroke;
            const isUserTeamAgent =
              curUserSide === null ? undefined : (curUserSide === 'home') === item.isHome;
            const keeperRoleRing =
              isGk &&
              (agent.profile.assignedRole === 'sweeper_keeper' ||
                agent.profile.assignedRole === 'line_shot_stopper');
            // v12.84.0 the defensive core axis (keeper included) keeps a sky ring and name pill
            const coreAxisOn = Boolean(agent.profile.coreAxisMode);
            const roleStyle =
              (!isGk && (agent.profile.isFocalPoint || agent.profile.assignedRole)) || keeperRoleRing
                ? resolvePitchRoleBadgeStyle(
                    agent.profile.assignedRole,
                    agent.profile.isFocalPoint,
                    isUserTeamAgent !== false,
                  )
                : coreAxisOn
                  ? resolvePitchCoreAxisBadgeStyle()
                  : null;
            const roleActivePulse =
              roleFxCooldowns[flatIdx] > 1.2
                ? (roleFxCooldowns[flatIdx] - 1.2) / 0.6
                : 0;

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
              roleRingColor:
                (!isGk || keeperRoleRing) && agent.profile.assignedRole
                  ? roleStyle?.accentColor ?? null
                  : coreAxisOn
                    ? CORE_AXIS_ACCENT
                    : null,
              coreAxisRing: coreAxisOn && !agent.profile.assignedRole,
              roleActivePulse,
              isUserTeam: isUserTeamAgent,
            });
            if (encFx && !agent.sentOff) {
              drawEncourageRings(
                footX,
                footY,
                footRingRadiusPx,
                Math.max(1, Math.round(proj.pixelScale)),
                item.isHome,
                agent.profile.playerId,
                item.ix,
              );
            }

            const entry = spriteCache.getOrBake({
              playerId: agent.profile.playerId,
              kitPrimary: teamPrimary,
              kitSecondary: teamSecondary,
              kitShorts: item.isHome ? homeShorts : awayShorts,
              isGk,
              player: resolvePlayerObj(agent.profile.playerId),
              isCaptain:
                agent.profile.playerId === (item.isHome ? captainIdsRef.current.home : captainIdsRef.current.away),
            });
            const skillMoveForActor =
              sim.activeSkillMove &&
              sim.activeSkillMove.isHome === item.isHome &&
              sim.activeSkillMove.actorIdx === item.idx
                ? sim.activeSkillMove
                : null;
            // v12.57 the scorer's celebration may be drawn as the knee slide (render-only variant)
            const goalDir = sim.director;
            const celebrationAction =
              agent.spriteAction === 'celebrate' && goalDir && goalDir.outcome === 'goal'
                ? resolveCelebrationDisplayAction(
                    agent.spriteAction,
                    goalDir.key,
                    goalDir.isHomeAttack === item.isHome && goalDir.scorerIdx === item.idx,
                    item.idx,
                  )
                : agent.spriteAction;
            // v12.85 ... and any man may be drawn in the motion-library body he was dressed in (render-only)
            const motionDraw =
              celebrationAction === agent.spriteAction || (agent.motionVariant && isV13Gesture(agent.motionVariant))
                ? resolveMotionDrawView(agent, drawMotionViews[flatIdx], alpha)
                : null;
            const resolvedFrame = resolveAgentSpriteFrame(
              struckBody(
                sim,
                flatIdx,
                motionDraw ?? (celebrationAction === agent.spriteAction ? agent : { ...agent, spriteAction: celebrationAction }),
              ),
              curSpeed,
              motionDraw ? null : skillMoveForActor,
            );
            // v12.78 a keeper's dive is laid out along his goal line, toward the side the ball went
            const diveRoll = isGk
              ? resolveKeeperDiveRoll(resolvedFrame.action, resolvedFrame.localFrame, item.isHome, agent.gkDiveSide)
              : null;
            // v12.84 a locomotion facing row that flips and flips back inside a few frames is held:
            // the new row shows once it has settled (a strip of its own - a tackle, a dive - shows at once)
            let viewRow = resolvedFrame.row;
            if (PITCH_SPRITE_VIEW_ACTIONS.has(resolvedFrame.action) && curSpeed !== 4) {
              const shown = agentShownRow[flatIdx];
              if (shown >= 0 && viewRow !== shown) {
                if (agentPendingRow[flatIdx] !== viewRow) {
                  agentPendingRow[flatIdx] = viewRow;
                  agentPendingRowT[flatIdx] = 0;
                }
                agentPendingRowT[flatIdx] += isLiveRunning ? frameDelta * curSpeed : 0;
                if (agentPendingRowT[flatIdx] < AGENT_ROW_SETTLE_SEC) viewRow = shown;
              } else {
                agentPendingRow[flatIdx] = -1;
              }
              agentShownRow[flatIdx] = viewRow;
            } else {
              agentShownRow[flatIdx] = -1;
              agentPendingRow[flatIdx] = -1;
            }
            const drawRow = diveRoll ? diveRoll.row : viewRow;
            // v12.38.1: jump flight frames also rise on screen above the (grounded) foot ring
            const airLiftPx = snapToDevicePx(
              resolvePitchSpriteScreenLift(resolvedFrame.frameIndex) * agentSpriteScale,
              currentDpr,
            );
            // v12.55 afterimages: a reflex lunge / slide / dive / burst / trick leaves its last spots
            // behind for a blink, so the quickness reads at a glance (render-only)
            const ghostBase = flatIdx * AGENT_GHOST_SLOTS;
            const ghostWorthy =
              curSpeed !== 4 &&
              ((agent.reactLungeUntil ?? -1) > sim.simTime ||
                AGENT_GHOST_ACTIONS.has(resolvedFrame.action) ||
                isSkillBodyAction(agent.spriteAction));
            for (let g = 0; g < AGENT_GHOST_SLOTS; g += 1) {
              const gi = ghostBase + g;
              agentGhostAge[gi] = Math.min(AGENT_GHOST_MAX_AGE_SEC, agentGhostAge[gi] + frameDelta);
              const life = 1 - agentGhostAge[gi] / AGENT_GHOST_MAX_AGE_SEC;
              // v15.1 a spent one is really gone: the age is kept in 32 bits, so its life never came down to a true zero
              // and 66 invisible bodies were drawn in every picture
              if (life <= AGENT_GHOST_SPENT_LIFE) continue;
              const gs = proj.pitchToScreen(agentGhostX[gi], agentGhostY[gi]);
              if (
                Math.abs(gs.x - footX) + Math.abs(gs.y - footY) <
                Math.max(4, AGENT_GHOST_MIN_SEP_SPRITE_PX * agentSpriteScale)
              ) {
                continue;
              }
              ctx.save();
              ctx.globalAlpha = AGENT_GHOST_PEAK_ALPHA * life * life;
              const ghostFootX = snapToDevicePx(gs.x, currentDpr);
              const ghostFootY = snapToDevicePx(gs.y - agentGhostLift[gi] * agentSpriteScale, currentDpr);
              if (agentGhostRoll[gi] !== 0) {
                const gPivot = resolvePitchSpriteBodyPivot(entry.appearance, agentGhostFrame[gi], agentGhostRow[gi]);
                drawBakedPitchSpriteFrameRolled(
                  ctx,
                  entry,
                  agentGhostFrame[gi],
                  agentGhostRow[gi],
                  resolveKeeperDiveRollPivotScreen(
                    ghostFootX,
                    ghostFootY,
                    gPivot,
                    agentGhostRollW[gi],
                    agentSpriteScale,
                    Math.round(gs.y),
                    agent.gkDiveZ,
                    proj.pixelScale,
                    agentGhostRollH[gi],
                  ),
                  gPivot,
                  agentGhostRoll[gi],
                  agentSpriteScale,
                  currentDpr,
                );
              } else {
                drawBakedPitchSpriteFrame(
                  ctx,
                  entry,
                  agentGhostFrame[gi],
                  agentGhostRow[gi],
                  ghostFootX,
                  ghostFootY,
                  agentSpriteScale,
                  currentDpr,
                );
              }
              ctx.restore();
            }
            agentGhostSampleT[flatIdx] += frameDelta;
            if (ghostWorthy && agentGhostSampleT[flatIdx] >= AGENT_GHOST_SAMPLE_SEC) {
              agentGhostSampleT[flatIdx] = 0;
              // overwrite the oldest slot with where he is now
              let oldest = ghostBase;
              for (let g = 1; g < AGENT_GHOST_SLOTS; g += 1) {
                if (agentGhostAge[ghostBase + g] > agentGhostAge[oldest]) oldest = ghostBase + g;
              }
              agentGhostX[oldest] = item.ix;
              agentGhostY[oldest] = item.iy;
              agentGhostLift[oldest] = airLiftPx / Math.max(0.001, agentSpriteScale);
              agentGhostFrame[oldest] = resolvedFrame.frameIndex;
              agentGhostRow[oldest] = drawRow;
              agentGhostRoll[oldest] = diveRoll ? diveRoll.angle : 0;
              agentGhostRollW[oldest] = diveRoll ? diveRoll.weight : 0;
              agentGhostRollH[oldest] = diveRoll
                ? resolveKeeperDiveHeightShare(resolvedFrame.action, resolvedFrame.localFrame)
                : 1;
              agentGhostAge[oldest] = 0;
            }
            // v13.0 the planted boot holds its spot on the turf: the figure is set over it, not over the glide
            const lock = diveRoll
              ? null
              : resolveAgentFootLock(
                  resolvedFrame,
                  drawRow,
                  motionDraw,
                  agent.gaitDress,
                  proj.pixelScale / agentSpriteScale,
                  curSpeed,
                  footLockScratch,
                );
            // v15.0 a body that took a hit shivers on the spot, white for the first instants
            const joltX =
              joltAge[flatIdx] < BODY_JOLT_SEC
                ? (resolveBodyJoltPx(joltAge[flatIdx], joltAmp[flatIdx]) * agentSpriteScale) / PITCH_SPRITE_ART_SCALE
                : 0;
            const bodyX = (lock ? snapToDevicePx(sp.x + lock.x * agentSpriteScale, currentDpr) : footX) + joltX;
            // what the next frame's shadow pass needs to know of the figure drawn here
            const ownShadow = shadowPlayerBuffer[flatIdx];
            ownShadow.liftPx = diveRoll
              ? ((resolvePitchBallLiftPx(agent.gkDiveZ ?? 0) * proj.pixelScale) / agentSpriteScale) *
                diveRoll.weight *
                resolveKeeperDiveHeightShare(resolvedFrame.action, resolvedFrame.localFrame)
              : resolvePitchSpriteSoleLiftPx(resolvedFrame.frameIndex);
            ownShadow.shiftX = lock ? lock.x * agentSpriteScale : 0;
            ownShadow.shiftY = lock ? lock.y * agentSpriteScale : 0;
            const drawFootY =
              (lock ? snapToDevicePx(sp.y + lock.y * agentSpriteScale, currentDpr) : footY) - airLiftPx;
            const rollPivot = diveRoll ? resolvePitchSpriteBodyPivot(entry.appearance, resolvedFrame.frameIndex, drawRow) : null;
            const rollPivotScreen =
              diveRoll && rollPivot
                ? resolveKeeperDiveRollPivotScreen(
                    bodyX,
                    drawFootY,
                    rollPivot,
                    diveRoll.weight,
                    agentSpriteScale,
                    footY,
                    agent.gkDiveZ,
                    proj.pixelScale,
                    resolveKeeperDiveHeightShare(resolvedFrame.action, resolvedFrame.localFrame),
                  )
                : null;
            if (diveRoll && rollPivot && rollPivotScreen) {
              drawBakedPitchSpriteFrameRolled(
                ctx,
                entry,
                resolvedFrame.frameIndex,
                drawRow,
                rollPivotScreen,
                rollPivot,
                diveRoll.angle,
                agentSpriteScale,
                currentDpr,
              );
            } else {
              drawBakedPitchSpriteFrame(
                ctx,
                entry,
                resolvedFrame.frameIndex,
                drawRow,
                bodyX,
                drawFootY,
                agentSpriteScale,
                currentDpr,
              );
              const white = joltWhite[flatIdx] === 1 ? resolveBodyFlashAlpha(joltAge[flatIdx]) : 0;
              const lit = white > 0 ? tintBody(entry, resolvedFrame.frameIndex, drawRow, '#ffffff') : null;
              if (lit) {
                const side = PITCH_SPRITE_CELL_W * agentSpriteScale;
                ctx.save();
                // lit up by the hit: the colours burn bright, the dark lines stay (plain white made him a ghost)
                ctx.globalCompositeOperation = 'overlay';
                ctx.globalAlpha = white;
                ctx.imageSmoothingEnabled = false;
                ctx.drawImage(
                  lit,
                  snapToDevicePx(bodyX - PITCH_SPRITE_CENTER_X * agentSpriteScale, currentDpr),
                  snapToDevicePx(drawFootY - PITCH_SPRITE_FOOT_Y * agentSpriteScale, currentDpr),
                  side,
                  side,
                );
                ctx.restore();
              }
            }
            if (heldBallKeeper === agent) {
              // v12.55 the ball sits in the gloves this very frame draws (the rig's own hand joints)
              const hand = resolvePitchSpriteHeldBallAnchor(
                entry.appearance,
                resolvedFrame.frameIndex,
                drawRow,
              );
              if (diveRoll && rollPivot && rollPivotScreen) {
                // v12.78 on the turned dive: the gloves (and the ball in them) turn with the body
                heldBallScreen = rollPitchSpriteCellPoint(hand, rollPivotScreen, rollPivot, diveRoll.angle, agentSpriteScale);
                heldBallGrip = null;
              } else {
                heldBallScreen = {
                  x: bodyX + (hand.x - PITCH_SPRITE_CENTER_X) * agentSpriteScale,
                  y: drawFootY + (hand.y - PITCH_SPRITE_FOOT_Y) * agentSpriteScale,
                };
                heldBallGrip = {
                  entry,
                  frameIndex: resolvedFrame.frameIndex,
                  row: drawRow,
                  footX: bodyX,
                  footY: drawFootY,
                  scale: agentSpriteScale,
                  grips: hand.grips,
                };
              }
            }

            if (heldBallThrower === agent) {
              const hand = resolvePitchSpriteHeldBallAnchor(entry.appearance, resolvedFrame.frameIndex, drawRow);
              const inHands = Math.min(1, (bz - PITCH_BALL_REST_Z) / (THROWN_BALL_IN_HANDS_Z - PITCH_BALL_REST_Z));
              const turfBall = proj.pitchToScreen(bx, by);
              const turfBallY =
                turfBall.y - resolvePitchBallLiftPx(bz) * proj.pixelScale - resolvePixelBallRestLiftPx(agentSpriteScale);
              heldBallScreen = {
                x: lerp(turfBall.x, bodyX + (hand.x - PITCH_SPRITE_CENTER_X) * agentSpriteScale, inHands),
                y: lerp(turfBallY, drawFootY + (hand.y - PITCH_SPRITE_FOOT_Y) * agentSpriteScale, inHands),
              };
              heldBallScale = lerp(1, HELD_BALL_DRAW_SCALE, inHands);
            }

            const hasRoleBadge = Boolean(
              (!isGk && (agent.profile.isFocalPoint || agent.profile.assignedRole)) || coreAxisOn,
            );
            // v12.47 a role / focal player's name pill stays on at every speed (1x / 2x / 4x)
            if (isCarrier || hasRoleBadge) {
              pendingNamePills.push({
                fullName: agent.profile.name,
                fx: footX,
                fy: footY,
                isCarrier,
                isFocal: !isGk && agent.profile.isFocalPoint,
                kitColor: teamPrimary,
                roleStyle,
                isUserTeam: isUserTeamAgent,
              });
            }
            const headDxPx =
              (drawRow & 1) === 1 ? -resolvedFrame.headAnchor.dx : resolvedFrame.headAnchor.dx;
            // v13.0 the marks over a man go with his head: up with a jump, along with a keeper laid out in a dive
            let markX = footX;
            let markY = footY - airLiftPx;
            if (diveRoll && rollPivot && rollPivotScreen) {
              const headTopCell = PITCH_SPRITE_HEAD_TOP_Y + resolvedFrame.headAnchor.dy;
              const head = rollPitchSpriteCellPoint(
                { x: PITCH_SPRITE_CENTER_X + headDxPx, y: headTopCell + HEAD_MARK_RADIUS_PX },
                rollPivotScreen,
                rollPivot,
                diveRoll.angle,
                agentSpriteScale,
              );
              markX = head.x - headDxPx * agentSpriteScale;
              markY = head.y + (PITCH_SPRITE_FOOT_Y - headTopCell - HEAD_MARK_RADIUS_PX) * agentSpriteScale;
            }
            if (sim.activeCallout?.idx === agent.slotIndex && sim.activeCallout.isHome === agent.isHome) {
              calloutMan = {
                x: markX + headDxPx * agentSpriteScale,
                headY: resolveHeadTopScreenY(markY, resolvedFrame.headAnchor.dy),
                // under his boots, and under the name plate the man on the ball wears there
                underY: Math.round(footY + (isCarrier ? CALLOUT_UNDER_PLATE_PX : CALLOUT_UNDER_BOOTS_PX)),
              };
            }
            if (isCarrier && isUserTeamAgent === true) {
              userCarrierPointer = {
                fx: markX,
                fy: markY,
                headDx: headDxPx,
                headDy: resolvedFrame.headAnchor.dy,
              };
            } else if (isCarrier) {
              opponentCarrierPointer = {
                fx: markX,
                fy: markY,
                headDx: headDxPx,
                headDy: resolvedFrame.headAnchor.dy,
              };
            } else if (
              passInFlight &&
              isUserTeamAgent === true &&
              sim.ball.passTargetTeamIsHome === item.isHome &&
              sim.ball.passTargetIdx === item.idx
            ) {
              userPassTargetHint = {
                fx: markX,
                fy: markY,
                headDx: headDxPx,
                headDy: resolvedFrame.headAnchor.dy,
              };
            } else if (isUserTeamAgent === true) {
              userMicroPips.push({
                x: markX + headDxPx * agentSpriteScale,
                headTopY: resolveHeadTopScreenY(markY, resolvedFrame.headAnchor.dy),
              });
            }
            if (cardFlash && cardFlash.isHome === item.isHome && cardFlash.idx === item.idx) {
              cardFlashAnchor = {
                fx: markX,
                fy: markY,
                headDx: headDxPx,
                headDy: resolvedFrame.headAnchor.dy,
                hasPointer: isCarrier,
              };
            }
            if (
              encFx &&
              encFx.kind === 'player' &&
              encFx.isHome === item.isHome &&
              encFx.playerId === agent.profile.playerId
            ) {
              encourageAnchor = {
                fx: markX,
                fy: markY,
                headDx: headDxPx,
                headDy: resolvedFrame.headAnchor.dy,
                hasPointer: isCarrier || userPassTargetHint !== null,
              };
            }
          } else if (item.kind === 'referee') {
            // v12.50 the referee: no foot ring, no name pill, kit kept clear of both sides
            if (ref) {
              const rp = proj.pitchToScreen(item.ix, item.iy);
              const refEntry = spriteCache.getOrBake({
                playerId: 'referee',
                kitPrimary: cachedRefereeKit.shirt,
                kitSecondary: cachedRefereeKit.trim,
                kitShorts: cachedRefereeKit.shorts,
                isGk: false,
              });
              const refView = resolveGaitDrawView(ref, refMotionView, alpha);
              const refFrame = resolveAgentSpriteFrame(refView ?? ref, curSpeed, null);
              const refLock = resolveAgentFootLock(
                refFrame,
                refFrame.row,
                refView,
                ref.gaitDress,
                proj.pixelScale / agentSpriteScale,
                curSpeed,
                footLockScratch,
              );
              shadowPlayerBuffer[22].shiftX = refLock.x * agentSpriteScale;
              shadowPlayerBuffer[22].shiftY = refLock.y * agentSpriteScale;
              drawBakedPitchSpriteFrame(
                ctx,
                refEntry,
                refFrame.frameIndex,
                refFrame.row,
                snapToDevicePx(rp.x + refLock.x * agentSpriteScale, currentDpr),
                snapToDevicePx(rp.y + refLock.y * agentSpriteScale, currentDpr),
                agentSpriteScale,
                currentDpr,
              );
            }
          } else {
            // 2.5D Pixel Football + Style Comet Trail + Detached Ground Shadow
            // v12.39: the ball's bottom pixel rests on the boot line (its centre sits half a ball up)
            // v12.45: a loose ball is drawn exactly where the rigid body is; v15.1 one at a man's feet is drawn on
            // his boots, because the figures are larger than life and its real metres left it well clear of them
            const bp = proj.pitchToScreen(ballNx, ballNy);
            const ballRestPx = resolvePixelBallRestLiftPx(agentSpriteScale);
            const worldLiftPx = resolvePitchBallLiftPx(bz) * proj.pixelScale + ballRestPx;
            const liftPx = worldLiftPx + headPull * Math.max(0, headPullLift * agentSpriteScale - worldLiftPx);

            ballDrawnX = heldBallScreen ? heldBallScreen.x : bp.x;
            ballDrawnY = heldBallScreen ? heldBallScreen.y : bp.y - liftPx;
            if (heldBallScreen) {
              // v12.55 in the keeper's hands: drawn between his gloves, and the near glove over it
              drawBakedPixelBall(
                ctx,
                pixelBallStrip,
                0,
                heldBallScreen.x,
                heldBallScreen.y,
                0,
                agentSpriteScale * heldBallScale,
                currentDpr,
                agentSpriteScale,
              );
              if (heldBallGrip) {
                for (const g of heldBallGrip.grips) {
                  drawBakedPitchSpriteGlovePatch(
                    ctx,
                    heldBallGrip.entry,
                    heldBallGrip.frameIndex,
                    heldBallGrip.row,
                    heldBallGrip.footX,
                    heldBallGrip.footY,
                    heldBallGrip.scale,
                    g.x,
                    g.y,
                    currentDpr,
                  );
                }
              }
            } else {
            if (curSpeed !== 4 && sim.ball.ownerIdx === null && sim.ball.trail.length >= 2) {
              ctx.save();
              const pts = sim.ball.trail;
              const style = sim.ball.shotStyle;

              // v13.0 every kind of strike is told by its own whole-pixel line (the curl keeps its ribbon)
              const trailStyle = resolveBallTrailStyle(
                style,
                sim.ball.flightType,
                Math.hypot((sim.ball.destX - sim.ball.originX) * PITCH_LENGTH_M, (sim.ball.destY - sim.ball.originY) * PITCH_WIDTH_M),
                sim.ball.maxArcZ,
              );
              if (style === 'finesse_curler' || style === 'trivela_curler') {
                // v12.59 the curl ribbon: the bend drawn as a tapered band (a hair at its tail, full width
                // at the ball) leaning to the outside of the swerve; 1x adds the bright inner edge and a
                // few glints along the band, 2x the band and its edge only (crisp)
                const primaryRgb = style === 'trivela_curler' ? '251, 191, 36' : '56, 189, 248';
                const secondaryRgb = style === 'trivela_curler' ? '56, 189, 248' : '251, 191, 36';
                const screenPts: { x: number; y: number }[] = [];
                for (let i = 0; i < pts.length; i += 1) {
                  if (i > 0 && Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) > 0.14) {
                    screenPts.length = 0;
                  }
                  const sp = proj.pitchToScreen(pts[i].x, pts[i].y);
                  screenPts.push({
                    x: sp.x,
                    y: sp.y - resolvePitchBallLiftPx(pts[i].z) * proj.pixelScale - ballRestPx,
                  });
                }
                drawCurlRibbon(ctx, screenPts, primaryRgb, secondaryRgb, proj.pixelScale, curSpeed === 1);
              } else if (trailStyle) {
                ballTrailPts.length = 0;
                for (let i = 0; i < pts.length; i += 1) {
                  const tp = proj.pitchToScreen(pts[i].x, pts[i].y);
                  ballTrailPts.push({
                    x: tp.x,
                    y: tp.y - resolvePitchBallLiftPx(pts[i].z) * proj.pixelScale - ballRestPx,
                    groundY: tp.y,
                    gap: i > 0 && Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) > 0.14,
                  });
                }
                drawBallTrail(ctx, ballTrailPts, trailStyle, agentSpriteScale, sim.simTime);
              } else {
                if (style === 'power_header' && sim.ball.flightProgress < 0.25) {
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
                // v12.54 an elite passer's zip: a thin sky-white streak along the ground path; v12.59 the
                // kill pass a gold-white one with a glint at its head, a first-time pass a short pale one
                // (1x adds the glow and turf flecks; 2x the streak alone; 4x never reaches here)
                const passTrail = style === null ? resolvePassTrailStyle(sim.ball, curSpeed) : null;
                if (passTrail) {
                  const trailPts: PitchScreenTrailPoint[] = [];
                  for (let i = 0; i < pts.length; i += 1) {
                    const sp = proj.pitchToScreen(pts[i].x, pts[i].y);
                    trailPts.push({
                      x: sp.x,
                      y: sp.y - resolvePitchBallLiftPx(pts[i].z) * proj.pixelScale - ballRestPx,
                      groundY: sp.y,
                      gap: i > 0 && Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) > 0.14,
                    });
                  }
                  drawPassTrail(ctx, trailPts, passTrail, proj.pixelScale);
                }
                const styleTrailRgb = style === 'power_header'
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
                    Math.round(p1.y - resolvePitchBallLiftPx(curPt.z) * proj.pixelScale - ballRestPx - dotSz * 0.5),
                    dotSz,
                    dotSz,
                  );
                }
              }
              ctx.restore();
            }

            // Rolling frame follows the distance the ball has really travelled (stops when the ball stops)
            const ballFrameIdx =
              ((Math.floor(sim.ball.ballSpinPhase) % PITCH_BALL_FRAME_COUNT) + PITCH_BALL_FRAME_COUNT) %
              PITCH_BALL_FRAME_COUNT;
            // v12.34: 2-3 step pixel streak behind a fast ball so it never strobes at 2x
            const streakSteps = resolvePixelBallStreakSteps(sim.ball.vx, sim.ball.vy);
            if (streakSteps > 0) {
              const ballSpeed = Math.hypot(sim.ball.vx, sim.ball.vy);
              const stepLen = Math.min(0.016, 0.006 + ballSpeed * 0.012);
              // v15.0 one soft band back along the flight, as wide as the ball at its head (it was two or three
              // see-through balls); a shot has its own comet, and a ball still on the boot leaves none
              const pts = sim.ball.trail;
              let left = stepLen * (streakSteps + 0.6);
              let k = pts.length - 1;
              while (k > 0 && left > 0 && Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y) < 0.1) {
                left -= Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
                k -= 1;
              }
              if (!inShotFlight && ballPunchAge >= ballPunchHold && k >= 0 && left <= 0) {
                const tail = proj.pitchToScreen(pts[k].x, pts[k].y);
                const tailY = tail.y - resolvePitchBallLiftPx(pts[k].z) * proj.pixelScale - ballRestPx;
                const wide = PITCH_BALL_CELL_SIZE * agentSpriteScale * 0.72;
                ctx.fillStyle = 'rgba(248, 250, 252, 0.26)';
                bandLine(ctx, tail.x, tailY, bp.x, bp.y - liftPx, wide * 0.1, wide, fxArtDot);
                ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
                bandLine(ctx, tail.x, tailY, bp.x, bp.y - liftPx, 0, wide * 0.45, fxArtDot);
              }
            }
            // v15.0 a struck ball goes flat on the boot and springs out along its flight
            const punched = resolveBallPunchScale(ballPunchAge, ballPunchHold, ballPunchPower);
            const isPunched = punched.along !== 1 || punched.across !== 1;
            const drawBall = () => {
              if (isPunched) {
                const c2 = Math.cos(ballPunchAngle) ** 2;
                ctx.save();
                ctx.translate(bp.x, bp.y - liftPx);
                ctx.scale(punched.along * c2 + punched.across * (1 - c2), punched.along * (1 - c2) + punched.across * c2);
                ctx.translate(-bp.x, liftPx - bp.y);
              }
              drawBakedPixelBall(ctx, pixelBallStrip, ballFrameIdx, bp.x, bp.y - liftPx, bz, agentSpriteScale, currentDpr, agentSpriteScale);
              if (isPunched) ctx.restore();
            };
            drawBall();
            // ... and while it does, it is seen in front of the burst it makes
            if (isPunched) redrawBall = drawBall;
            }
          }
        }

        if (userMicroPips.length > 0 && userMarkPalette) {
          const pipU = Math.max(1, Math.round(proj.pixelScale));
          for (let k = 0; k < userMicroPips.length; k += 1) {
            const pip = userMicroPips[k];
            drawUserTeamMicroPip(ctx, pip.x, pip.headTopY, pipU, userMarkPalette.inner);
          }
        }
        // Name pills after the sprite pass: placed carrier first, focal next, others by y-order;
        // v12.39: painted in reverse so the carrier's ⚽ pill sits on top
        const placedPills: PlacedNamePill[] = [];
        for (let pass = 0; pass < 3; pass += 1) {
          for (let k = 0; k < pendingNamePills.length; k += 1) {
            const req = pendingNamePills[k];
            const tier = req.isCarrier ? 0 : req.isFocal ? 1 : 2;
            if (tier !== pass) continue;
            const placed = placeRealNameRolePill(req.fullName, req.fx, req.isCarrier ? req.fy + Math.round(carrierPillDrop) : req.fy, req);
            if (placed) placedPills.push(placed);
          }
        }
        for (let k = placedPills.length - 1; k >= 0; k -= 1) {
          drawRealNameRolePill(placedPills[k]);
        }
        if (userPassTargetHint) {
          drawUserPassTargetHint(
            userPassTargetHint.fx,
            userPassTargetHint.fy,
            userPassTargetHint.headDx,
            userPassTargetHint.headDy,
          );
        }
        if (userCarrierPointer) {
          drawUserCarrierPointer(
            userCarrierPointer.fx,
            userCarrierPointer.fy,
            userCarrierPointer.headDx,
            userCarrierPointer.headDy,
          );
        }
        if (opponentCarrierPointer) {
          drawOpponentCarrierPointer(
            opponentCarrierPointer.fx,
            opponentCarrierPointer.fy,
            opponentCarrierPointer.headDx,
            opponentCarrierPointer.headDy,
          );
        }
        if (encFx && encourageAnchor) {
          const chev = resolveEncourageChevron(encFx.age);
          if (chev) {
            const cu = Math.max(1, Math.round(proj.pixelScale));
            const topY =
              resolveHeadTopScreenY(encourageAnchor.fy, encourageAnchor.headDy) -
              (encourageAnchor.hasPointer ? USER_CARRIER_POINTER_H + 6 : 4) * cu -
              Math.round(chev.rise * 5 * cu);
            const cx = Math.round(encourageAnchor.fx + encourageAnchor.headDx * agentSpriteScale);
            const pal = ENCOURAGE_FX_PALETTE.player;
            ctx.save();
            ctx.globalAlpha = chev.alpha;
            // a 7 x 4 pixel up-chevron with a dark outline, the same build as the other pointers
            const cells: [number, number, number][] = [];
            const rows = [1, 3, 5, 7];
            for (let r = 0; r < rows.length; r += 1) {
              const w = rows[r];
              const left = cx - Math.floor((w * cu) / 2);
              const y = topY - (rows.length - r) * cu;
              if (w <= 3) cells.push([left, y, w]);
              else {
                cells.push([left, y, 2]);
                cells.push([left + (w - 2) * cu, y, 2]);
              }
            }
            for (let pass = 0; pass < 2; pass += 1) {
              ctx.fillStyle = pass === 0 ? USER_CARRIER_POINTER_OUTLINE : pal.ring;
              const o = pass === 0 ? cu : 0;
              for (const [x, y, w] of cells) ctx.fillRect(x - o, y - o, w * cu + o * 2, cu + o * 2);
            }
            ctx.restore();
          }
        }
        // v12.35: yellow / red pixel card popping above the booked player's head (world space)
        if (cardFlash && cardFlashAnchor) {
          const cu = Math.max(1, Math.round(proj.pixelScale));
          const cardScale =
            curSpeed === 4 ? 1 : resolveCardFlashScale(cardFlash.ttl, cardFlash.maxTtl);
          const cardBottomY =
            resolveHeadTopScreenY(cardFlashAnchor.fy, cardFlashAnchor.headDy) -
            (cardFlashAnchor.hasPointer ? USER_CARRIER_POINTER_H + 8 : 4) * cu;
          const cardX = Math.round(
            cardFlashAnchor.fx + cardFlashAnchor.headDx * agentSpriteScale,
          );
          const cardAlpha = curSpeed === 4 ? 1 : resolveCardFlashAlpha(cardFlash.ttl);
          // Referee flash: four short rays behind the card while it pops (1x / 2x only)
          const popAge = cardFlash.maxTtl - cardFlash.ttl;
          if (curSpeed !== 4 && popAge < 0.26) {
            const rayLen = Math.round((4 + popAge * 22) * cu);
            const rayMidY = cardBottomY - Math.round((CARD_FLASH_H * cu) / 2);
            ctx.save();
            ctx.globalAlpha = Math.max(0, 1 - popAge / 0.26) * 0.85;
            ctx.fillStyle = '#f8fafc';
            ctx.fillRect(cardX - rayLen - 4 * cu, rayMidY, rayLen, cu);
            ctx.fillRect(cardX + 4 * cu, rayMidY, rayLen, cu);
            ctx.fillRect(cardX, rayMidY - rayLen - 5 * cu, cu, rayLen);
            ctx.restore();
          }
          drawPixelCardFlash(ctx, cardX, cardBottomY, cu, cardFlash.color, cardScale, cardAlpha);
        }

        drawPixelGoalsFrontLayer(ctx, proj, sim.goalRipple, frameShake);

        // v12.48 goal -> kick-off broadcast cut (both sides walk back off camera)
        const goalCutAlpha = resolveSceneCutAlpha(sim.sceneCut);
        if (goalCutAlpha > 0.01) {
          ctx.fillStyle = `rgba(2, 6, 23, ${(goalCutAlpha * 0.94).toFixed(3)})`;
          ctx.fillRect(0, 0, width, height);
        }

        {
          // v13.0 as large as the figures they come off (whose size is snapped to whole pixels)
          if (ballBursts.length > 0) {
            // the ball's place on screen, said as a spot on the turf at no height
            const o = proj.pitchToScreen(0, 0);
            const e = proj.pitchToScreen(1, 1);
            const at = { x: (ballDrawnX - o.x) / (e.x - o.x), y: (ballDrawnY - o.y) / (e.y - o.y) };
            for (const q of ballBursts) {
              fxPool.spawn({ ...at, kind: q.kind, angle: q.angle, count: q.count, sizeMult: q.sizeMult, color: IMPACT_TONES[q.tone].mid, speedMult: q.speedMult });
            }
            ballBursts.length = 0;
          }
          fxPool.draw(ctx, projectFx, agentSpriteScale, fxArtDot, 'over');
          redrawBall?.();
          if (renderImpactFlashTimer > 0 && !isCalm()) {
            ctx.save();
            // v12.84 `0.14 → 0.07`: a soft lift of the light, not a white strobe over the players
            const flashAlpha = Math.min(0.07, (renderImpactFlashTimer / 0.06) * 0.07);
            ctx.fillStyle = `rgba(255, 251, 235, ${flashAlpha.toFixed(3)})`;
            ctx.fillRect(0, 0, width, height);
            ctx.restore();
          }
        }

        applyStadiumLightingPass(
          ctx,
          proj,
          stadiumRenderer.ensureLightmapCanvases({
            theme: curFinalTheme,
            isBigMatch: sim.isBigMatch,
          }),
          curSpeed,
        );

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
          const bpV = proj.pitchToScreen(ballNx, ballNy);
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

        if (strikeDepth > 0.01) {
          // v12.55 slow-motion letterbox (cinema bars slide in with the slow-down)
          const barH = Math.round(height * LIVE_MOMENT_LETTERBOX_SHARE * strikeDepth);
          if (barH > 0) {
            ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
            ctx.fillRect(0, 0, width, barH);
            ctx.fillRect(0, height - barH, width, barH);
          }
        }

        drawVarReviewOverlay(ctx, width, height, sim, proj, curSpeed);
        drawSetPieceWipe(ctx, width, height, sim, homeFill, awayFill, curSpeed);
        const topBannerPad = Math.max(10, height * 0.05);
        const ribbonActive = isRibbonVisible(sim);
        const prepPillBottom = drawSetPiecePrepPill(
          ctx,
          width,
          topBannerPad,
          sim,
          hClub,
          aClub,
          homeFill,
          awayFill,
          ribbonActive,
          sim.restart ? proj.pitchToScreen(sim.restart.spotX, sim.restart.spotY) : null,
        );
        const scorerAgent = scorerOf(sim);
        const directorPill = drawDirectorBanners(
          ctx,
          width,
          topBannerPad,
          sim,
          hClub,
          aClub,
          varWorldPxX,
          varTopPxY,
          varBotPxY,
          ribbonActive,
          height - radarReserveH - 6,
          scorerAgent
            ? scorerPath(scorerAgent, (x, y) => {
                const feet = proj.pitchToScreen(x, y);
                return {
                  x: feet.x,
                  top: feet.y - (PITCH_SPRITE_FOOT_Y - PITCH_SPRITE_HEAD_TOP_Y) * agentSpriteScale,
                  // his name plate lies under his boots
                  bottom: feet.y + CALLOUT_UNDER_PLATE_PX,
                };
              })
            : [],
        );
        if (encFx) drawEncourageChip(topBannerPad);
        const ballHudPos = proj.pitchToScreen(ballNx, ballNy);
        const ballHudY = ballHudPos.y - resolvePitchBallLiftPx(bz) * proj.pixelScale;
        drawBroadcastRibbonHud(
          ctx,
          width,
          sim,
          hClub,
          aClub,
          homeFill,
          awayFill,
          Math.max(directorPill.top, prepPillBottom) > 0
            ? Math.max(directorPill.top, prepPillBottom) + 5
            : topBannerPad + 7,
          height - radarReserveH - BROADCAST_BANNER_HEIGHT - 6 - directorPill.bottomH,
          ballHudPos.x,
          ballHudY,
          curSpeed,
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
          ctx.font = '800 9.5px system-ui, sans-serif';
          const textW = ctx.measureText(co.label).width;
          const pwPill = Math.round(textW + 14);
          const phPill = 17;
          const owner = calloutMan as { x: number; headY: number; underY: number } | null;
          const cxPill = Math.max(
            pwPill / 2 + 8,
            Math.min(width - pwPill / 2 - 8, Math.round(owner?.x ?? anchor.x)),
          );
          // v12.33: the callout never covers the top tactical / director banner band
          const minTopY = topBannerPad + 36;
          const maxBotY = height - radarReserveH - phPill - 6;
          // v13.0 clear of his head and the pointer over it, whatever size he is drawn at
          const overHead = Math.round(
            (owner?.headY ?? anchor.y - (PITCH_SPRITE_FOOT_Y - PITCH_SPRITE_HEAD_TOP_Y) * agentSpriteScale) -
              CALLOUT_HEAD_CLEAR_PX * agentSpriteScale -
              phPill,
          );
          // no room above him at the far touchline: under his boots, never over his face
          const besideHim = owner && overHead < minTopY ? owner.underY : overHead;
          let cyPill = Math.max(minTopY, Math.min(maxBotY, besideHim));
          // v12.35: the callout steps aside (above, else below) rather than cover the ball
          const calloutCoversBall = (topY: number): boolean =>
            Math.abs(ballHudPos.x - cxPill) < pwPill / 2 + 9 &&
            ballHudY > topY - 9 &&
            ballHudY < topY + phPill + 9;
          if (owner && calloutCoversBall(cyPill) && !calloutCoversBall(Math.min(maxBotY, owner.underY))) {
            // v13.0 ... under his boots rather than down over his face
            cyPill = Math.min(maxBotY, owner.underY);
          } else if (calloutCoversBall(cyPill)) {
            const aboveBall = Math.round(ballHudY - phPill - 14);
            const belowBall = Math.round(ballHudY + 14);
            cyPill =
              aboveBall >= minTopY ? aboveBall : Math.min(maxBotY, Math.max(minTopY, belowBall));
          }
          const borderHex =
            co.fxCue === 'curve_ribbon'
              ? '#38bdf8'
              : co.fxCue === 'knuckle_wake'
                ? '#c084fc'
                : co.fxCue === 'wall_pass_pulse'
                  ? '#34d399'
                  : '#fbbf24';

          ctx.fillStyle = 'rgba(11, 16, 24, 0.82)';
          ctx.strokeStyle = borderHex;
          ctx.lineWidth = 1.2;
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

        // v12.37 set-piece breathing room (render only): spot ring on the whistle + dark pulse
        if (sim.director && sim.director.stage === 'earn_set_piece' && sim.director.setPieceSpot) {
          const sp = toPx(sim.director.setPieceSpot);
          const beat = (sim.director.stageTimer * 2.2) % 1;
          ctx.save();
          ctx.strokeStyle = '#fde68a';
          ctx.globalAlpha = 0.85 - beat * 0.55;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 8 + beat * 10, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        const flatSetPieceDissolve = resolveSetPieceDissolveAlpha(sim.director);
        if (flatSetPieceDissolve > 0.01) {
          ctx.fillStyle = `rgba(2, 6, 23, ${(flatSetPieceDissolve * 0.42).toFixed(3)})`;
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
        drawDeadBallFocus(ctx, sim, (x, y) => toPx({ x, y }), 1);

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
          if (!mAgent || !tAgent || mAgent.absent || tAgent.absent) return;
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
          if (agent.absent) return;
          const ix = lerp(agent.prevX, agent.x, alpha);
          const iy = lerp(agent.prevY, agent.y, alpha);
          const px = toPx({ x: ix, y: iy });
          const isGk = agentIdx === 0;
          const isCarrier =
            sim.ball.ownerTeamIsHome === isHome && sim.ball.ownerIdx === agentIdx;
          if (encFx && !agent.sentOff) {
            drawEncourageRings(px.x, px.y + markerR * 0.85, markerR * 1.15, 1, isHome, agent.profile.playerId, ix);
          }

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

          // v12.84.0 a calm sky ground ring under the defensive core axis (keeper included)
          if (agent.profile.coreAxisMode) {
            ctx.save();
            ctx.strokeStyle = 'rgba(125, 211, 252, 0.6)';
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.ellipse(px.x, px.y + markerR * 0.72, markerR * 1.18, markerR * 0.56, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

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
        const discCardFlash = sim.cardFlash && sim.cardFlash.ttl > 0 ? sim.cardFlash : null;
        if (discCardFlash) {
          const booked = (discCardFlash.isHome ? sim.homeAgents : sim.awayAgents)[
            discCardFlash.idx
          ];
          if (booked) {
            const bookedPx = toPx({
              x: lerp(booked.prevX, booked.x, alpha),
              y: lerp(booked.prevY, booked.y, alpha),
            });
            drawPixelCardFlash(
              ctx,
              bookedPx.x,
              bookedPx.y - markerR - 4,
              1,
              discCardFlash.color,
              curSpeed === 4 ? 1 : resolveCardFlashScale(discCardFlash.ttl, discCardFlash.maxTtl),
              curSpeed === 4 ? 1 : resolveCardFlashAlpha(discCardFlash.ttl),
            );
          }
        }
        const discGoalCutAlpha = resolveSceneCutAlpha(sim.sceneCut);
        if (discGoalCutAlpha > 0.01) {
          ctx.fillStyle = `rgba(2, 6, 23, ${(discGoalCutAlpha * 0.94).toFixed(3)})`;
          ctx.fillRect(0, 0, width, height);
        }
        drawSetPieceWipe(ctx, width, height, sim, homeFill, awayFill, curSpeed);
        const discPrepBottom = drawSetPiecePrepPill(
          ctx,
          width,
          padY,
          sim,
          hClub,
          aClub,
          homeFill,
          awayFill,
          isRibbonVisible(sim),
          null,
        );
        if (encFx) drawEncourageChip(padY + 6);
        const discScorer = scorerOf(sim);
        const discPill = drawDirectorBanners(
          ctx,
          width,
          padY,
          sim,
          hClub,
          aClub,
          varPxX,
          padY,
          padY + ph,
          isRibbonVisible(sim),
          height - padY - 8,
          discScorer
            ? scorerPath(discScorer, (x, y) => {
                const at = toPx({ x, y });
                return { x: at.x, top: at.y - markerR, bottom: at.y + markerR };
              })
            : [],
        );
        drawBroadcastRibbonHud(
          ctx,
          width,
          sim,
          hClub,
          aClub,
          homeFill,
          awayFill,
          Math.max(discPill.top, discPrepBottom) > 0
            ? Math.max(discPill.top, discPrepBottom) + 5
            : padY + 7,
          height - padY - BROADCAST_BANNER_HEIGHT - 8 - discPill.bottomH,
          bp.x,
          bp.y - liftOffsetPx,
          curSpeed,
        );
      }

      // v12.84 a touchline pulse keeps the frames coming while the match is paused (the quick panel)
      if (((isLiveRunning && !sim.completed) || encFx) && !document.hidden) {
        animId = window.requestAnimationFrame(renderFrame);
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    // first frame synchronously (stadium, 22 players, ball), then the rAF loop takes over
    if (animId !== 0) {
      window.cancelAnimationFrame(animId);
      animId = 0;
    }
    if (!document.hidden) {
      lastTs = performance.now();
      renderFrame(lastTs);
    }
    scheduleFrame();

    return () => {
      if (animId !== 0) {
        window.cancelAnimationFrame(animId);
        animId = 0;
      }
      wakeRenderRef.current = null;
      pitchMatchSfx.setActive(false);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      ro.disconnect();
      if (bakeAnimId !== 0) {
        window.cancelAnimationFrame(bakeAnimId);
        bakeAnimId = 0;
      }
      if (!sharedAssets) {
        spriteCache.dispose();
        pixelBallStrip.dispose();
      }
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
      stadiumRenderer.dispose();
      releaseHalfStepSpritePool();
    };
  }, []);

  const isUclFinal = finalTheme === 'ucl_final';
  const isCupFinal = finalTheme === 'cup_final';
  const isFinal = isUclFinal || isCupFinal;

  return (
    <div
      ref={rootRef}
      onPointerDown={fullscreenNotice !== 'off' ? () => setFullscreenNotice('off') : undefined}
      className={`overflow-hidden ${
        isFullscreen
          ? `flex flex-col bg-[#060b16] ${fullscreenMode === 'fallback' ? 'fixed inset-0 z-[95] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]' : 'h-full w-full'} `
          : 'rounded-lg '
      }border ${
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
          <HeaderKitSwatch shirt={headerKits.home.primary} shorts={headerKits.home.shorts} />
          <span className={`font-bold ${userSide === 'home' ? 'text-sky-200' : 'text-slate-200'}`}>
            {homeClub.shortName}
          </span>
          {userSide === 'home' && <HeaderUserTeamBadge />}
          <span className="text-slate-600">→</span>
          {isFinal && (
            <span className="rounded border border-amber-400/45 bg-amber-500/15 px-1.5 py-px text-[9.5px] font-black text-amber-200">
              {isUclFinal ? 'UCL 결승' : '컵 결승'}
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
                ? headerKits.home.primary
                : headerKits.away.primary,
            }}
          />
          <span className="whitespace-nowrap">{phaseBadge.label}</span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <span className="text-slate-600">←</span>
          {userSide === 'away' && <HeaderUserTeamBadge />}
          <span className={`font-bold ${userSide === 'away' ? 'text-sky-200' : 'text-slate-200'}`}>
            {awayClub.shortName}
          </span>
          <HeaderKitSwatch shirt={headerKits.away.primary} shorts={headerKits.away.shorts} />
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
            className={`hit-40 inline-flex items-center gap-1 rounded px-1.5 py-0.5 pointer-coarse:min-h-8 transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'wide_tv'
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/45'
                : 'bg-canvas text-slate-200 border border-slate-700/80 hover:border-slate-500 hover:text-white'
            }`}
          >
            <Tv className="h-3 w-3 shrink-0" aria-hidden />
            광각 TV
          </button>
          <button
            type="button"
            onClick={() => handleChangeViewMode('action_zoom')}
            aria-pressed={viewMode === 'action_zoom'}
            className={`hit-40 inline-flex items-center gap-1 rounded px-1.5 py-0.5 pointer-coarse:min-h-8 transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'action_zoom'
                ? 'bg-amber-500/20 text-amber-200 border border-amber-400/45'
                : 'bg-canvas text-slate-200 border border-slate-700/80 hover:border-slate-500 hover:text-white'
            }`}
          >
            <Video className="h-3 w-3 shrink-0" aria-hidden />
            액션 줌
          </button>
          <button
            type="button"
            onClick={() => handleChangeViewMode('tactical')}
            aria-pressed={viewMode === 'tactical'}
            className={`hit-40 inline-flex items-center gap-1 rounded px-1.5 py-0.5 pointer-coarse:min-h-8 transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'tactical'
                ? 'bg-sky-500/20 text-sky-200 border border-sky-400/45'
                : 'bg-canvas text-slate-200 border border-slate-700/80 hover:border-slate-500 hover:text-white'
            }`}
          >
            <CircleDot className="h-3 w-3 shrink-0" aria-hidden />
            전술 바둑알
          </button>
        </div>

        <button
          type="button"
          onClick={isFullscreen ? exitFullscreen : enterFullscreen}
          aria-pressed={isFullscreen}
          aria-label={isFullscreen ? '전체화면 나가기' : '전체화면으로 보기'}
          className={`hit-40 inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 pointer-coarse:min-h-8 text-[10px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
            isFullscreen
              ? 'border-rose-400/45 bg-rose-500/12 text-rose-200 hover:bg-rose-500/20'
              : 'border-line-strong bg-canvas text-slate-200 hover:border-slate-500 hover:text-white'
          }`}
        >
          {isFullscreen ? (
            <>
              <X className="h-3 w-3 shrink-0" aria-hidden />
              나가기
            </>
          ) : (
            <>
              <Maximize2 className="h-3 w-3 shrink-0" aria-hidden />
              전체화면
            </>
          )}
        </button>
      </div>

      {isFullscreen && onFullscreenHudSlot && (
        <div
          ref={hudSlotRef}
          className="flex flex-wrap items-center gap-1.5 border-b border-line bg-[#0a1222] px-2.5 py-1 text-[11px]"
        />
      )}

      <div
        ref={containerRef}
        className={
          isFullscreen
            ? 'relative w-full flex-1 min-h-0'
            : 'relative w-full h-[235px] sm:h-[315px] lg:h-[440px] xl:h-[520px] max-h-[62dvh]'
        }
      >
        <canvas
          ref={canvasRef}
          className="block w-full h-full"
          style={isPixelBroadcastMode(viewMode) ? { imageRendering: 'pixelated' } : undefined}
        />
        {isFullscreen && fullscreenNotice !== 'off' && (
          <div
            role="status"
            className={`fs-notice ${fullscreenNotice === 'out' ? 'fs-notice--out ' : ''}pointer-events-none absolute left-1/2 top-2.5 z-10 flex items-center gap-1.5 rounded-full border border-line-strong bg-[#0a1222]/90 px-2.5 py-1 text-[11px] font-bold text-slate-200`}
          >
            <kbd className="rounded border border-slate-600 bg-canvas px-1 font-mono text-[10px] text-slate-100">ESC</kbd>
            나가기
          </div>
        )}
      </div>

      {isFullscreen && onFullscreenHudSlot && (
        <div ref={dockSlotRef} className="relative shrink-0 border-t border-line bg-[#0a1222]" />
      )}
    </div>
  );
});
