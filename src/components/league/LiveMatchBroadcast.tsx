import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  Check,
  CircleHelp,
  FastForward,
  Flame,
  Lock,
  MoreHorizontal,
  Pause,
  Play,
  Radio,
  Scale,
  SlidersHorizontal,
  Target,
  UserCheck,
  UserCog,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { getClubManager } from '../../data/aiManagers';
import { FORMATION_LIST, FORMATIONS, formatFormationShort } from '../../data/formations';
import { PLAYSTYLES } from '../../data/playstyles';
import { buildAiPlayerTacticsConfig } from '../../engine/aiPlayerTacticsEngine';
import {
  buildAiTeamStyleTweaks,
  resolveTeamStyleStaminaMultFor,
} from '../../engine/teamStyleEngine';
import { calculateChemistry } from '../../engine/chemistryEngine';
import { isPlayerUnavailable } from '../../engine/conditionEngine';
import { buildAiClubRoster } from '../../engine/dataLoader';
import {
  evaluateManMarkSuitability,
  USER_CLUB_ID,
} from '../../engine/matchEngine';
import {
  indexMatchEventsWithStableKeys,
  resolvePitchFinalTheme,
} from '../../engine/pitchSimEngine';
import type { PitchSimLiveMetrics } from '../../engine/pitchSimTypes';
import {
  applyLiveExtraTimeHalf,
  applyLiveSecondHalf,
  countRecordGoals,
  isInLivePeriod,
  LIVE_PERIOD_END_MINUTE,
  LIVE_PERIOD_START_MINUTE,
  readHalftimeHint,
} from '../../engine/liveResolveMerge';
import type { LiveHalfOutcome, LivePeriod } from '../../engine/liveResolveMerge';
import { hideShootoutScore, restampScoreLines, sortRecordEvents } from '../../engine/matchScoreLines';
import { resolveOpponentMatchdayRoster } from '../../engine/opponentMatchdayRoster';
import { readTacticMark } from '../../engine/liveTacticTrace';
import { isLiveResolvedEventType, readTrailed } from '../../engine/pitchLiveResolve';
import { PitchRenderAssetCache, resolveMatchKitColors } from '../../engine/pitchPixelSprites';
import {
  computePlayerStaminaPct,
  getPlayerStaminaStat,
  getStaminaPenalty,
  MAN_MARK_STAMINA_MULT,
  MAX_MATCH_SUBS,
} from '../../engine/staminaEngine';
import {
  buildExtraTimeCoachBriefing,
  buildHalftimeCoachRecommendations,
  TACTIC_LIST,
  TACTICS,
} from '../../engine/tacticEngine';
import { resolveEquippedMow } from '../../engine/masteryEngine';
import { computePitchCounterSeverity } from '../../engine/tacticalAdaptationEngine';
import {
  evaluateTeamTacticalProfile,
  evaluateUnifiedTacticalMatchup,
} from '../../engine/unifiedTacticsEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape } from '../../hooks/useTabSwipeAndKeys';
import { evaluatePositionFit } from '../../engine/positionEngine';
import { useGame } from '../../store/GameContext';
import { keepWatchedHalf, type WatchedHalf } from '../../store/watchedHalf';
import type { PlayerConditionMap } from '../../types/condition';
import type { MasteryMowId } from '../../types/mastery';
import type {
  ChemistryResult,
  FormationId,
  ManagerRouletteState,
  ManagerTraitId,
  StaffCoachId,
  UserClubProfile,
} from '../../types/game';
import type {
  Club,
  LiveEncouragementKind,
  LiveEncouragementRecord,
  LiveFocusId,
  LiveHalftimeState,
  LivePeriodMetrics,
  LiveSubRecord,
  LiveTempoMode,
  LiveTouchlineDirectives,
  MatchEvent,
  PlayerSeasonStats,
  TacticId,
} from '../../types/league';
import type { Player, SubPosition } from '../../types/player';
import { createDefaultPlayerTacticsConfig, MAX_INDIVIDUAL_ROLES, PLAYER_ROLE_DEFINITIONS } from '../../types/tactics';
import type { PlayerRoleId, PlayerTacticsConfig, RoleFamiliarityMap, TeamStyleTweaks } from '../../types/tactics';
import type { PlayerTacticsEdit } from '../../engine/mpTacticsSync';
import { LiveRoleQuickPanel } from '../tactics/LiveRoleQuickPanel';
import { ClubTag } from '../common/ClubTag';
import { FullTimeCard } from './FullTimeCard';
import { InfoHelpButton } from '../common/InfoHelpButton';
import { JerseySvg } from '../common/JerseySvg';
import { PenaltyShootoutVisual } from '../common/PenaltyShootoutVisual';
import { PitchBoard } from '../common/PitchBoard';
import type { SlotRef } from '../common/PitchBoard';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { PlayerDetailModal } from '../common/PlayerDetailModal';
import { TacticsGuideModal } from '../common/TacticsGuideModal';
import { UnifiedTacticsStrip } from '../common/UnifiedTacticsStrip';
import { PlayerTacticsPanel } from '../tactics/PlayerTacticsPanel';
import { LIVE_FOCUS_UI, LiveFocusGlyph } from '../tactics/LiveFocusGlyph';
import { SegmentedTabs } from '../common/SegmentedTabs';
import { LiveTouchlineQuickRef, type QuickRefSection } from './LiveTouchlineQuickRef';
import { TAB_SLIDE_CLASS, type TabSlideDir } from '../../hooks/useDirectionalTab';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { PitchMatch2D } from './PitchMatch2D';
import {
  LiveAssistantBar,
  LiveQuickPlayerPanel,
  LiveStarterStripCards,
} from './LiveStarterStrip';
import type { QuickBenchOption } from './LiveStarterStrip';
import {
  averageLiveMorale,
  canEncourage,
  computeLiveMorale,
  describeEncouragementOrder,
  ENCOURAGE_EFFECT_MINUTES,
  ENCOURAGEMENT_ORDERS,
  PLAYER_ENCOURAGE_COOLDOWN_MIN,
  PLAYER_ENCOURAGE_MAX,
  resolveActiveTeamOrder,
  resolveEncouragementAvailability,
  TEAM_ENCOURAGE_COOLDOWN_MIN,
  TEAM_ENCOURAGE_KINDS,
  TEAM_ENCOURAGE_MAX,
} from '../../engine/liveMoraleEngine';
import { bookedPlayerIds, computeLiveMatchRatings } from '../../engine/liveMatchRatingEngine';
import { rankBenchForSlot, resolveAssistantIdea } from '../../engine/liveAssistantAdvisor';
import { resolveAssistantStaminaFlag, resolveManagerCommandProfile } from '../../engine/managerCommandEngine';
import { pitchMatchSfx } from '../../engine/pitchMatchSfx';
import { ENCOURAGE_SFX } from '../../engine/pitchEncourageFx';
import type { PitchEncourageCue } from '../../engine/pitchEncourageFx';
import type { PitchFullscreenHudSlot, PitchLiveHalfReport } from './PitchMatch2D';
import { formatMatchEventMinute } from '../../utils/matchMinute';
import { isTwoLegTieLevel, resolveTwoLegLeader } from '../../engine/twoLegTieRules';
import { formatManagerTitle } from '../../utils/managerTitle';
import { displayTeamIdForEvent } from '../../utils/matchEventTeam';
import { isNeutralVenueMatch } from '../../utils/matchVenue';

export interface LiveMatchBroadcastOverride {
  state: {
    formation: FormationId;
    defaultTactic: TacticId;
    starters: (Player | null)[];
    bench: (Player | null)[];
    manager: ManagerRouletteState;
    userClub: UserClubProfile;
    season: {
      liveHalftime: LiveHalftimeState | null;
      allPlayerStats?: Record<string, PlayerSeasonStats>;
      playerConditions?: PlayerConditionMap;
      staffCoach?: { hiredCoachId?: StaffCoachId | null } | null;
    };
  };
  myTeamId?: string;
  simSeed?: string;
  isFinalMatch?: boolean;
  myManagerOvr?: number;
  homeStartersOverride?: (Player | null)[];
  awayStartersOverride?: (Player | null)[];
  opponentRoster?: Player[];
  opponentManagerOverride?: {
    name: string;
    ovr: number;
    traitId: ManagerTraitId;
    isHuman?: boolean;
  };
  isSpectator?: boolean;
  spectatorStatus?: {
    homeName: string;
    awayName: string;
    homeLocked: boolean;
    awayLocked: boolean;
  };
  disableInstantFinish?: boolean;
  /**
   * v12.77 synced PvP: the other manager is already waiting at the next break (or has opened his report),
   * so this screen may skip ahead to it (a reconnect does not have to sit through the whole half again)
   */
  catchUpAvailable?: boolean;
  /** v12.77 an extra control in the broadcast bar (the friend-match skip request) — never a floating overlay */
  topBarAction?: ReactNode;
  /** v15.4 1v1: no match is played without being watched, so the sub policy is left out */
  hidesSubPolicy?: boolean;
  disableLiveSub?: boolean;
  /** When true (synced PvP), touchline orders are editable ONLY in locker rooms (halftime/ET) and disabled during live playback */
  touchlineLockerOnly?: boolean;
  homeTouchlineDirectivesOverride?: LiveTouchlineDirectives;
  awayTouchlineDirectivesOverride?: LiveTouchlineDirectives;
  /**
   * v12.77 synced PvP: each side's individual roles / team style as the host played them, so both
   * screens animate the same match (undefined keeps the old "none" behaviour).
   */
  homePlayerTacticsOverride?: PlayerTacticsConfig | null;
  awayPlayerTacticsOverride?: PlayerTacticsConfig | null;
  homeTeamStyleOverride?: TeamStyleTweaks | null;
  awayTeamStyleOverride?: TeamStyleTweaks | null;
  /** v12.77 my own editable roles (locker tab + in-match role strip); edits go to onEditPlayerTactics */
  myPlayerTactics?: PlayerTacticsConfig | null;
  onEditPlayerTactics?: (edit: PlayerTacticsEdit) => void;
  /** v14.1 how well my men know their roles (the locker's role tab) */
  myRoleFamiliarity?: RoleFamiliarityMap | null;
  /**
   * v14.1 one manager against a side the game runs (the tournament): the encouragement tab, the moments in
   * the commentary and the role chips of the locker board work as in the season
   */
  soloControls?: boolean;
  /** v12.77 synced PvP mid-half orders: my pending one, and every played one (both managers) */
  liveOrderStatus?: {
    pending: { label: string; atMinute: number | null; note?: string } | null;
    log: readonly { key: string; minute: number; label: string; mine: boolean }[];
  };
  /** v12.77 the minute this screen's pitch reached (the host times the other manager's orders by it) */
  onMinuteObserved?: (minute: number) => void;
  /**
   * v12.77 synced PvP: a mid-half order is still being played by the host, so the 90' call (extra time
   * or full time) waits for the revised result (at most MP_FULL_TIME_HOLD_MAX_MS)
   */
  holdFullTimeDecision?: boolean;
  /**
   * v12.86 the half the pitch played becomes the record (the dream match). Absent: the record's half is
   * played out as it was decided (multiplayer, spectating).
   */
  applyLiveHalfOutcome?: (outcome: LiveHalfOutcome) => void;
  lockSpeed?: 1 | 2 | 4;
  waitingForOpponentLabel?: string | null;
  commitButtonLabel?: string;
  chemistry: ChemistryResult;
  changeFormation: (formation: FormationId) => void;
  optimizeHalftimeStarters: (tactic?: TacticId) => void;
  swapSquadPositions: (from: SlotRef, to: SlotRef) => void;
  enterHalftimeLocker: () => void;
  startSecondHalfBroadcast: (params: {
    secondHalfTactic: TacticId;
    subPlayerIds?: string[];
    firstHalfStarters?: Player[];
  }) => void;
  applySecondHalfLiveSub: (params: {
    minute: number;
    subs: {
      starterIndex?: number;
      benchIndex?: number;
      outPlayerId?: string;
      inPlayerId?: string;
    }[];
    nextStarters?: (Player | null)[];
    nextBench?: (Player | null)[];
    firstHalfStarters: Player[];
    halftimeSubIds: string[];
  }) => void;
  applyLiveTouchlineDirectives?: (params: {
    minute: number;
    directives: LiveTouchlineDirectives;
    firstHalfStarters?: Player[];
    halftimeSubIds?: string[];
    liveMoraleAverage?: number;
    roleChangeNote?: string;
    roleChange?: { playerId: string; roleId: PlayerRoleId | null };
  }) => void;
  enterExtraTimeBreak: () => void;
  startExtraTimeBroadcast: (params?: {
    etTactic?: TacticId;
    extraSub?: { starterIndex: number; benchIndex: number };
    firstHalfStarters?: Player[];
    halftimeSubIds?: string[];
  }) => void;
  enterEtHalftimeLocker: () => void;
  startEtSecondHalfBroadcast: (params?: {
    etTactic?: TacticId;
    firstHalfStarters?: Player[];
    halftimeSubIds?: string[];
  }) => void;
  enterPenaltyShootout: () => void;
  commitLiveMatch: (secondHalfTactic?: TacticId) => void;
}

interface LiveMatchBroadcastProps {
  clubsById: Record<string, Club>;
  override?: LiveMatchBroadcastOverride;
}

type BroadcastSpeed = 1 | 2 | 4;
/** v12.83 the touchline console's tabs, in screen order */
type LiveConsoleTab = 'orders' | 'encourage' | 'mark' | 'roles';
/** v12.84 each touchline order keeps its own tone: 격려 emerald, 투지 요구 amber, 침착 유지 sky */
const ENCOURAGE_ACTIVE_CLASS: Readonly<Record<'lift' | 'demand' | 'calm', string>> = {
  lift: 'border-emerald-400/60 bg-emerald-500/10 text-emerald-200',
  demand: 'border-amber-400/60 bg-amber-500/10 text-amber-200',
  calm: 'border-sky-400/60 bg-sky-500/10 text-sky-200',
};
const ENCOURAGE_ACK_CLASS: Readonly<Record<'lift' | 'demand' | 'calm', string>> = {
  lift: 'bg-emerald-400/25',
  demand: 'bg-amber-400/25',
  calm: 'bg-sky-400/25',
};
const LIVE_CONSOLE_TAB_ORDER: readonly LiveConsoleTab[] = ['orders', 'encourage', 'mark', 'roles'];
/** v12.83 where the console sits: under the pitch, beside it (1024px+), in the locker room, in the fullscreen dock */
type ConsolePlacement = 'below' | 'side' | 'locker' | 'dock';

// v12.76 the memoised 2D pitch re-rendered on every broadcast render (a new starters array, metrics
// object and touchline fallback each time). These hand back the previous reference while the contents
// are the same (shallow), so its memo holds; a module slot per prop is enough (one live pitch at a time).
const PITCH_PROP_INTERN = new Map<string, unknown>();
function internShallowList<T>(slot: string, next: readonly T[]): T[] {
  const prev = PITCH_PROP_INTERN.get(slot) as T[] | undefined;
  if (prev && prev.length === next.length && prev.every((v, i) => v === next[i])) return prev;
  const copy = next.slice();
  PITCH_PROP_INTERN.set(slot, copy);
  return copy;
}
function internShallowRecord<T extends object>(slot: string, next: T | undefined): T | undefined {
  if (next === undefined) return undefined;
  const prev = PITCH_PROP_INTERN.get(slot) as T | undefined;
  if (prev) {
    const a = prev as Record<string, unknown>;
    const b = next as Record<string, unknown>;
    const ka = Object.keys(a);
    if (ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k])) return prev;
  }
  PITCH_PROP_INTERN.set(slot, next);
  return next;
}
const DEFAULT_TOUCHLINE_DIRECTIVES: LiveTouchlineDirectives = { tempo: 'balanced', manMark: null };
/** v12.77 the longest the 90' call waits for a mid-half order the host is still playing */
const MP_FULL_TIME_HOLD_MAX_MS = 6000;
/** v12.87 the minute each live period's clock kicks off at (a later start is a join from the stream) */
const LIVE_PERIOD_KICKOFF_MINUTE: Readonly<Record<LivePeriod, number>> = { 1: 0, 2: 46, 3: 91, 4: 106 };
const EMPTY_PLAYER_TACTICS: PlayerTacticsConfig = createDefaultPlayerTacticsConfig();
/** v12.76 the opponent side's chemistry for the pitch, recomputed only when its inputs change. */
function internChemistry(slot: string, args: Parameters<typeof calculateChemistry>): ReturnType<typeof calculateChemistry> {
  const prev = PITCH_PROP_INTERN.get(slot) as
    | { args: Parameters<typeof calculateChemistry>; result: ReturnType<typeof calculateChemistry> }
    | undefined;
  if (
    prev &&
    prev.args[0] === args[0] &&
    prev.args[1] === args[1] &&
    prev.args[2] === args[2] &&
    prev.args[3] === args[3] &&
    prev.args[4] === args[4] &&
    prev.args[5]?.userClubName === args[5]?.userClubName
  ) {
    return prev.result;
  }
  const result = calculateChemistry(...args);
  PITCH_PROP_INTERN.set(slot, { args, result });
  return result;
}

/** v12.78 the 75' stop is the manager's own setting (this device). */
const PAUSE75_STORAGE_KEY = 'rtt_broadcast_pause75_v1';
const PAUSE75_MINUTE = 75;
/** v15.6 the other manager's half-time change is news for a quarter of an hour, then the line goes */
const HALFTIME_COUNTER_NOTE_UNTIL = 60;
function readPause75Pref(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(PAUSE75_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}
function writePause75Pref(on: boolean): void {
  try {
    window.localStorage.setItem(PAUSE75_STORAGE_KEY, on ? '1' : '0');
  } catch {
    /* storage unavailable: the toggle still works for this match */
  }
}

/** The real on-pitch kit after the clash guard (shirt over shorts) next to a club name in the HUD. */
function PitchKitDualSwatch({
  shirt,
  shorts,
  title,
}: {
  readonly shirt: string;
  readonly shorts: string;
  readonly title: string;
}) {
  return (
    <span
      className="shrink-0 inline-flex flex-col overflow-hidden rounded-sm border border-slate-900/70"
      title={title}
    >
      <span className="block h-[7px] w-2.5" style={{ backgroundColor: shirt }} />
      <span className="block h-[4px] w-2.5" style={{ backgroundColor: shorts }} />
    </span>
  );
}

/** v12.35: sky-cyan badge, the same tone as the user's foot ring on the pitch. */
function UserTeamBadge() {
  return (
    <span className="shrink-0 whitespace-nowrap rounded border border-sky-300/70 bg-sky-500/25 px-1 text-[11px] font-black leading-[14px] text-sky-100">
      내 팀
    </span>
  );
}

export function shouldRenderLiveMatchBroadcast(
  liveHalftime: LiveHalftimeState | null | undefined,
): liveHalftime is LiveHalftimeState {
  return Boolean(liveHalftime && !liveHalftime.streamAutoMode);
}

const LOCKER_SUB_HELP = [
  '선발끼리는 누르거나 끌어서 자리를 바꿉니다. 교체로 세지 않습니다.',
  '벤치 선수를 넣으면 확인창이 뜨고 교체 1장을 씁니다.',
  '경기가 끝나면 원래 선발로 돌아갑니다.',
];
const LIVE_SUB_HELP = [
  '선발끼리는 누르거나 끌어서 자리를 바꿉니다. 교체로 세지 않습니다.',
  '벤치 선수를 넣으면 교체 1장을 씁니다.',
  '확정하면 경기가 이어집니다.',
  '경기가 끝나면 원래 선발로 돌아갑니다.',
];

export function LiveMatchBroadcast({
  clubsById,
  override,
}: LiveMatchBroadcastProps) {
  const gameCtx = useGame();
  const state = override ? override.state : gameCtx.state;
  const hasSoloControls = !override || Boolean(override.soloControls);
  const chemistry = override ? override.chemistry : gameCtx.chemistry;
  const changeFormation = override
    ? override.changeFormation
    : gameCtx.changeFormation;
  const optimizeHalftimeStarters = override
    ? override.optimizeHalftimeStarters
    : gameCtx.optimizeHalftimeStarters;
  const swapSquadPositions = override
    ? override.swapSquadPositions
    : gameCtx.swapSquadPositions;
  const enterHalftimeLocker = override
    ? override.enterHalftimeLocker
    : gameCtx.enterHalftimeLocker;
  const startSecondHalfBroadcast = override
    ? override.startSecondHalfBroadcast
    : gameCtx.startSecondHalfBroadcast;
  const applySecondHalfLiveSub = override
    ? override.applySecondHalfLiveSub
    : gameCtx.applySecondHalfLiveSub;
  const applyLiveTouchlineDirectives = override
    ? override.applyLiveTouchlineDirectives
    : gameCtx.applyLiveTouchlineDirectives;
  const enterExtraTimeBreak = override
    ? override.enterExtraTimeBreak
    : gameCtx.enterExtraTimeBreak;
  const startExtraTimeBroadcast = override
    ? override.startExtraTimeBroadcast
    : gameCtx.startExtraTimeBroadcast;
  const enterEtHalftimeLocker = override
    ? override.enterEtHalftimeLocker
    : gameCtx.enterEtHalftimeLocker;
  const startEtSecondHalfBroadcast = override
    ? override.startEtSecondHalfBroadcast
    : gameCtx.startEtSecondHalfBroadcast;
  const enterPenaltyShootout = override
    ? override.enterPenaltyShootout
    : gameCtx.enterPenaltyShootout;
  const commitLiveMatch = override
    ? override.commitLiveMatch
    : gameCtx.commitLiveMatch;
  // v12.55 the solo match is decided on the pitch; v12.86 the dream match too (multiplayer / spectator
  // keep the record's: both screens there must play the same match)
  const applyLiveHalfOutcome = override ? (override.applyLiveHalfOutcome ?? null) : gameCtx.applyLiveHalfOutcome;

  const rawHalftime = state.season?.liveHalftime ?? null;
  const halftime = shouldRenderLiveMatchBroadcast(rawHalftime)
    ? rawHalftime
    : null;
  useBodyScrollLock(Boolean(halftime));

  const lockedSpeed = override?.lockSpeed;
  // v12.77 a synced PvP clock (both screens play the same minute) never pauses for a picker
  const syncedPvpClock = Boolean(override && lockedSpeed !== undefined);
  // v12.83 the touchline console's tab (지시 · 격려 · 마크 · 역할) and the way its panel slid in
  const [consoleView, setConsoleView] = useState<{ tab: LiveConsoleTab; dir: TabSlideDir }>({
    tab: 'orders',
    dir: 'fade',
  });
  // v12.83 fullscreen: whether the docked console has its panel up; the quick reference sheet
  const [dockPanelOpen, setDockPanelOpen] = useState(false);
  const [quickRefOpen, setQuickRefOpen] = useState(false);
  // v12.83 from 1024px the console sits beside the pitch (above the commentary) so it is in view
  const isLgViewport = useMediaQuery('(min-width: 1024px)');
  const isPhone = useMediaQuery('(max-width: 639px)');
  const [speed, setSpeed] = useState<BroadcastSpeed>(lockedSpeed ?? 1);
  const [sfxMuted, setSfxMuted] = useState<boolean>(() => pitchMatchSfx.isMuted());
  // v12.84 the last touchline order, handed to the pitch as a render-only pulse (and the button's flash)
  const [encourageCue, setEncourageCue] = useState<PitchEncourageCue | null>(null);
  const effectiveSpeed: BroadcastSpeed = lockedSpeed ?? speed;
  const [simLiveMetricsState, setSimLiveMetricsState] = useState<{
    sessionKey: string;
    metrics: PitchSimLiveMetrics;
  } | null>(null);
  const [minute, setMinute] = useState<number>(0);
  // v12.76 the fullscreen pitch's HUD slot (its controls are portalled in from here)
  const [pitchHudSlot, setPitchHudSlot] = useState<PitchFullscreenHudSlot | null>(null);
  // v12.56 the added time on the board and the minute of it being played (from the pitch)
  const [addedTime, setAddedTime] = useState<{ announced: number; minute: number }>({ announced: 0, minute: 0 });
  // v14.0 a reload in or before extra time opens with the tactic played last, not the one from the kick-off
  const [selectedTactic, setSelectedTactic] = useState<TacticId>(() => {
    const full = halftime?.phase === 'first_half' || halftime?.phase === 'halftime' ? undefined : halftime?.fullMatchResult;
    const played = halftime?.isUserHome ? full?.homeTactic : full?.awayTactic;
    return played ?? halftime?.userTacticAtKickoff ?? state.defaultTactic;
  });
  const [swapPick, setSwapPick] = useState<SlotRef | null>(null);
  const [subbedInIds, setSubbedInIds] = useState<string[]>([]);
  const [confirmedSubRecords, setConfirmedSubRecords] = useState<
    LiveSubRecord[]
  >([]);
  const [pendingHtSubConfirm, setPendingHtSubConfirm] = useState<{
    from: SlotRef;
    to: SlotRef;
    outPlayer: Player;
    inPlayer: Player;
    slotLabel: string;
    slotSubPosition: SubPosition | null;
  } | null>(null);
  const [htNotice, setHtNotice] = useState<string | null>(null);
  const [lockerTab, setLockerTab] = useState<'team' | 'player'>('team');
  const [htRolePickerPlayerId, setHtRolePickerPlayerId] = useState<
    string | null
  >(null);
  const [showTacticsGuide, setShowTacticsGuide] = useState(false);
  const [inspected, setInspected] = useState<{
    player: Player;
    slotSubPosition?: SubPosition;
  } | null>(null);

  // Live 2nd-half pause & manual PitchBoard substitution overlay state
  const [liveSubOpen, setLiveSubOpen] = useState(false);
  const [manMarkPickerOpen, setManMarkPickerOpen] = useState(false);
  const [draftMarkTargetId, setDraftMarkTargetId] = useState<string>('');
  const [draftMarkMarkerId, setDraftMarkMarkerId] = useState<string>('');
  const [liveSubPick, setLiveSubPick] = useState<SlotRef | null>(null);
  const [draftStarters, setDraftStarters] = useState<(Player | null)[]>([]);
  const [draftBench, setDraftBench] = useState<(Player | null)[]>([]);
  const [pendingLiveSubs, setPendingLiveSubs] = useState<
    {
      outPlayerId: string;
      outPlayerName: string;
      inPlayerId: string;
      inPlayerName: string;
      slotIndex: number;
    }[]
  >([]);
  const closeHtSubConfirm = useCallback(() => setPendingHtSubConfirm(null), []);
  // v12.88 the phone header's 진행 menu: open for the phase it was opened in only
  const [headerMorePhase, setHeaderMorePhase] = useState<string | null>(null);
  const headerMoreRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (headerMorePhase === null) return;
    const onPointerDown = (e: PointerEvent) => {
      if (headerMoreRef.current && !headerMoreRef.current.contains(e.target as Node)) setHeaderMorePhase(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHeaderMorePhase(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [headerMorePhase]);
  const closeLiveSubPanel = useCallback(() => {
    setPendingLiveSubs([]);
    setLiveSubPick(null);
    setLiveSubOpen(false);
  }, []);
  // v12.78 the tapped strip card (its quick panel lives for the phase it was opened in)
  const [quickPick, setQuickPick] = useState<{ playerId: string; phase: string } | null>(null);
  // v12.78 the assistant's memory for this fixture (when he last spoke, who the manager kept on)
  const [advisorMemo, setAdvisorMemo] = useState<{
    fixtureId: string;
    lastMinute: number | null;
    protectedIds: string[];
  } | null>(null);
  // v12.78 the 75' stop (setting) and the fixture it was already released for
  const [pause75Enabled, setPause75Enabled] = useState<boolean>(readPause75Pref);
  const [pause75ReleasedFixture, setPause75ReleasedFixture] = useState<string | null>(null);
  // v14.0 the grass cut in use (mastery codex), read once: the ground is never re-laid during a match
  const [mowPref] = useState<MasteryMowId | null>(() => resolveEquippedMow(gameCtx.legacyState.mastery));

  // Penalty Shootout sequential reveal
  const [revealedPenKicks, setRevealedPenKicks] = useState<number>(0);

  // Spoiler-free highlight reveal tracking driven directly by PitchMatch2D Fixed-Timestep engine
  const [highlightActive, setHighlightActive] = useState<boolean>(false);
  const [bigChance, setBigChance] = useState<boolean>(false);
  const activeHighlightMinuteRef = useRef<number | null>(null);
  const [revealedHighlightKeys, setRevealedHighlightKeys] = useState<string[]>([]);
  const [halfCompleted, setHalfCompleted] = useState<boolean>(false);

  // Snapshot 1st-half starters once per fixture so starts vs subAppearances are exact
  const firstHalfStartersRef = useRef<Player[]>([]);
  // v12.68.0: the locker-room scroll position must not carry into the second half
  const broadcastScrollRef = useRef<HTMLDivElement>(null);
  const [counterChipOpen, setCounterChipOpen] = useState(false);
  const lastFixtureIdRef = useRef<string | null>(null);
  // v12.38 one sprite/ball strip bake per match: the pitch unmounts at half-time, the strips stay here
  const [pitchRenderAssets] = useState(() => new PitchRenderAssetCache());
  useEffect(() => () => pitchRenderAssets.dispose(), [pitchRenderAssets]);

  useEffect(() => {
    if (halftime && lastFixtureIdRef.current !== halftime.fixtureId) {
      if (lastFixtureIdRef.current !== null) pitchRenderAssets.dispose();
      lastFixtureIdRef.current = halftime.fixtureId;
      firstHalfStartersRef.current = state.starters.filter(
        (p): p is Player => p !== null,
      );
      setConfirmedSubRecords([]);
    }
  }, [halftime, state.starters, pitchRenderAssets]);

  const phase = halftime?.phase ?? null;

  // Reset clock & reveal state when phase changes across match stages
  useEffect(() => {
    if (!halftime) return;
    const resumeMin = halftime.resumeFromMinute;
    const keysUpTo = (targetMin: number, eventsSource: MatchEvent[]) =>
      indexMatchEventsWithStableKeys(eventsSource)
        .filter(({ ev }) => ev.minute <= targetMin)
        .map(({ key }) => key);

    setHighlightActive(false);
    setBigChance(false);
    activeHighlightMinuteRef.current = null;
    setHalfCompleted(false);

    if (phase === 'first_half') {
      const startM =
        resumeMin !== undefined && resumeMin < 45 ? Math.max(0, resumeMin) : 0;
      setMinute(startM);
      setSubbedInIds([]);
      setConfirmedSubRecords([]);
      setSwapPick(null);
      setPendingHtSubConfirm(null);
      setHtNotice(null);
      setLiveSubOpen(false);
      setLiveSubPick(null);
      setPendingLiveSubs([]);
      setRevealedPenKicks(0);
      setRevealedHighlightKeys(
        startM > 0 ? keysUpTo(startM, halftime.firstHalfEvents) : [],
      );
      setSelectedTactic(halftime.userTacticAtKickoff);
    } else if (phase === 'halftime') {
      setMinute(45);
      setSwapPick(null);
      setPendingHtSubConfirm(null);
      setHtNotice(null);
      setLiveSubOpen(false);
      setRevealedHighlightKeys(keysUpTo(45, halftime.firstHalfEvents));
    } else if (phase === 'second_half') {
      const startM =
        resumeMin !== undefined && resumeMin >= 45 && resumeMin < 90
          ? Math.max(46, resumeMin)
          : 46;
      setMinute(startM);
      setLiveSubOpen(false);
      setLiveSubPick(null);
      setPendingLiveSubs([]);
      const source = halftime.fullMatchResult?.events ?? halftime.firstHalfEvents;
      const preRevealCutoff = startM > 46 ? startM : 45;
      setRevealedHighlightKeys(keysUpTo(preRevealCutoff, source));
      // v12.59.0 the half is played with the tactic chosen at half-time (also after a reload mid-half)
      const playedTactic = halftime.isUserHome
        ? halftime.fullMatchResult?.homeTactic
        : halftime.fullMatchResult?.awayTactic;
      if (playedTactic) setSelectedTactic(playedTactic);
    } else if (phase === 'extra_time_break') {
      setMinute(90);
      setSwapPick(null);
      setPendingHtSubConfirm(null);
      setHtNotice(null);
      setLiveSubOpen(false);
      if (halftime.fullMatchResult) {
        setRevealedHighlightKeys(keysUpTo(90, halftime.fullMatchResult.events));
      }
    } else if (phase === 'extra_time') {
      const startM =
        resumeMin !== undefined && resumeMin >= 90 && resumeMin < 105
          ? Math.max(91, resumeMin)
          : 91;
      setMinute(startM);
      if (halftime.fullMatchResult) {
        setRevealedHighlightKeys(
          keysUpTo(startM > 91 ? startM : 90, halftime.fullMatchResult.events),
        );
      }
    } else if (phase === 'extra_time_ht') {
      setMinute(105);
      setSwapPick(null);
      setPendingHtSubConfirm(null);
      setHtNotice(null);
      setLiveSubOpen(false);
      if (halftime.fullMatchResult) {
        setRevealedHighlightKeys(keysUpTo(105, halftime.fullMatchResult.events));
      }
    } else if (phase === 'extra_time_2') {
      const startM =
        resumeMin !== undefined && resumeMin >= 105
          ? Math.max(106, Math.min(119, resumeMin))
          : 106;
      setMinute(startM);
      if (halftime.fullMatchResult) {
        setRevealedHighlightKeys(
          keysUpTo(startM > 106 ? startM : 105, halftime.fullMatchResult.events),
        );
      }
    } else if (phase === 'penalties') {
      setMinute(120);
      setRevealedPenKicks(0);
      if (halftime.fullMatchResult) {
        setRevealedHighlightKeys(keysUpTo(120, halftime.fullMatchResult.events));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, halftime?.fixtureId, halftime?.resumeFromMinute]);

  const allMatchEvents = useMemo(() => {
    if (!halftime) return [];
    if (
      (phase === 'second_half' ||
        phase === 'extra_time_break' ||
        phase === 'extra_time' ||
        phase === 'extra_time_ht' ||
        phase === 'extra_time_2' ||
        phase === 'penalties') &&
      halftime.fullMatchResult
    ) {
      return halftime.fullMatchResult.events;
    }
    return halftime.firstHalfEvents;
  }, [halftime, phase]);

  const indexedEvents = useMemo(
    () => indexMatchEventsWithStableKeys(allMatchEvents),
    [allMatchEvents],
  );

  const scheduledEventsForPitch = useMemo(
    () =>
      indexedEvents
        .filter(({ ev }) => !(phase === 'first_half' && ev.half === 2))
        .map(({ ev, key }) => ({ key, event: ev })),
    [indexedEvents, phase],
  );

  const phaseClockBounds = useMemo(() => {
    const resumeMin = halftime?.resumeFromMinute;
    if (phase === 'first_half') {
      const startM =
        resumeMin !== undefined && resumeMin < 45 ? Math.max(0, resumeMin) : 0;
      return { startMinute: startM, endMinute: 45, half: 1 as const, preCutoff: startM > 0 ? startM : -1 };
    }
    if (phase === 'second_half') {
      const startM =
        resumeMin !== undefined && resumeMin >= 45 && resumeMin < 90
          ? Math.max(46, resumeMin)
          : 46;
      return { startMinute: startM, endMinute: 90, half: 2 as const, preCutoff: startM > 46 ? startM : 45 };
    }
    if (phase === 'extra_time') {
      const startM =
        resumeMin !== undefined && resumeMin >= 90 && resumeMin < 105
          ? Math.max(91, resumeMin)
          : 91;
      return { startMinute: startM, endMinute: 105, half: 2 as const, preCutoff: startM > 91 ? startM : 90 };
    }
    if (phase === 'extra_time_2') {
      const startM =
        resumeMin !== undefined && resumeMin >= 105
          ? Math.max(106, Math.min(119, resumeMin))
          : 106;
      return { startMinute: startM, endMinute: 120, half: 2 as const, preCutoff: startM > 106 ? startM : 105 };
    }
    return { startMinute: 45, endMinute: 45, half: 1 as const, preCutoff: 45 };
  }, [phase, halftime?.resumeFromMinute]);

  const preHandledKeysForPhase = useMemo(
    () =>
      indexedEvents
        .filter(({ ev }) => ev.minute <= phaseClockBounds.preCutoff)
        .map(({ key }) => key),
    [indexedEvents, phaseClockBounds.preCutoff],
  );

  const simSessionKey = `${halftime?.fixtureId ?? 'none'}:${phase ?? 'none'}:${phaseClockBounds.startMinute}`;

  // v12.55 a half watched on the pitch is played for real: its goals / saves / chances are the pitch's,
  // and they become the match record. v12.86 also a half joined midway from the match stream: the
  // record stands up to the minute it was joined at, the pitch decides the rest. v12.87 the halves of
  // extra time too (from the counts they kicked off with; an older save without them plays it as before).
  const liveEtBase: LivePeriodMetrics | undefined =
    phase === 'extra_time'
      ? halftime?.etBaseMetrics?.at90
      : phase === 'extra_time_2'
        ? halftime?.etBaseMetrics?.at105
        : undefined;
  const liveResolveActive = Boolean(
    applyLiveHalfOutcome &&
      (phase === 'first_half' ||
        phase === 'second_half' ||
        ((phase === 'extra_time' || phase === 'extra_time_2') && liveEtBase)),
  );
  const liveResolveHalf: LivePeriod =
    phase === 'second_half' ? 2 : phase === 'extra_time' ? 3 : phase === 'extra_time_2' ? 4 : 1;
  const liveJoinMinute =
    liveResolveActive && phaseClockBounds.startMinute > LIVE_PERIOD_KICKOFF_MINUTE[liveResolveHalf]
      ? phaseClockBounds.startMinute
      : null;
  const [liveHalfEventsState, setLiveHalfEventsState] = useState<{
    sessionKey: string;
    events: { key: string; event: MatchEvent }[];
  } | null>(null);
  const liveHalfEvents = useMemo(
    () =>
      liveResolveActive && liveHalfEventsState?.sessionKey === simSessionKey
        ? liveHalfEventsState.events
        : [],
    [liveResolveActive, liveHalfEventsState, simSessionKey],
  );
  const liveAppliedSessionRef = useRef<string | null>(null);
  const handleSimLiveEvent = useCallback(
    (eventKey: string, event: MatchEvent) => {
      setLiveHalfEventsState((prev) => {
        const base = prev?.sessionKey === simSessionKey ? prev.events : [];
        if (base.some((e) => e.key === eventKey)) return prev;
        return { sessionKey: simSessionKey, events: [...base, { key: eventKey, event }] };
      });
    },
    [simSessionKey],
  );
  const buildLiveHalfOutcome = useCallback(
    (
      upToMinute: number,
      events: { key: string; event: MatchEvent }[],
      metrics: PitchSimLiveMetrics,
      trace?: PitchLiveHalfReport['trace'],
    ): LiveHalfOutcome => ({
      half: liveResolveHalf,
      upToMinute,
      ...(liveJoinMinute !== null ? { fromMinute: liveJoinMinute } : {}),
      ...(trace ? { trace } : {}),
      events: events.map((e) => e.event),
      metrics: {
        homeShots: metrics.homeShots,
        awayShots: metrics.awayShots,
        homeShotsOnTarget: metrics.homeShotsOnTarget,
        awayShotsOnTarget: metrics.awayShotsOnTarget,
        homeXg: metrics.homeXg,
        awayXg: metrics.awayXg,
        homePossession: metrics.homePossession,
      },
    }),
    [liveResolveHalf, liveJoinMinute],
  );

  // v14.0 a record is dated by the minute under way, one past the clock's, so the last one shown counts as
  // watched when the rest of the period is skipped
  const watchedMinute = useMemo(
    () => liveHalfEvents.reduce((m, e) => Math.max(m, e.event.minute), minute),
    [liveHalfEvents, minute],
  );

  // v15.7 the half as it has been watched so far is put aside at each of its events and when the page goes
  // away, so that a reload or a closed tab keeps what was seen
  const inStory = Boolean(gameCtx.state.storyMode);
  const watchedHalf = useMemo<WatchedHalf | null>(
    () =>
      !override && liveResolveActive && halftime && simLiveMetricsState?.sessionKey === simSessionKey
        ? {
            slot: inStory ? 'story' : 'career',
            fixtureId: halftime.fixtureId,
            seed: halftime.resultSeed,
            outcome: buildLiveHalfOutcome(watchedMinute, liveHalfEvents, simLiveMetricsState.metrics),
          }
        : null,
    [override, liveResolveActive, halftime, simLiveMetricsState, simSessionKey, inStory, buildLiveHalfOutcome, watchedMinute, liveHalfEvents],
  );
  const watchedHalfRef = useRef(watchedHalf);
  useEffect(() => {
    watchedHalfRef.current = watchedHalf;
  }, [watchedHalf]);
  const watchedEventCount = watchedHalf ? liveHalfEvents.length : null;
  useEffect(() => {
    if (watchedEventCount === null) return;
    const keep = () => {
      // a half already taken into the match is not put aside again
      if (watchedHalfRef.current && liveAppliedSessionRef.current !== simSessionKey) keepWatchedHalf(watchedHalfRef.current);
    };
    keep();
    window.addEventListener('pagehide', keep);
    document.addEventListener('visibilitychange', keep);
    return () => {
      window.removeEventListener('pagehide', keep);
      document.removeEventListener('visibilitychange', keep);
    };
  }, [watchedEventCount, simSessionKey]);

  // Callbacks driven by PitchMatch2D's Fixed-Timestep Accumulator (exact 1x/2x/4x parity)
  const minuteObserverRef = useRef<((m: number) => void) | undefined>(undefined);
  useEffect(() => {
    minuteObserverRef.current = override?.onMinuteObserved;
  });
  const handleSimMinuteChange = useCallback((nextMin: number) => {
    setMinute((prev) => (nextMin > prev ? nextMin : prev));
    minuteObserverRef.current?.(nextMin);
  }, []);

  const handleSimAddedTimeChange = useCallback((announced: number, addedMinute: number) => {
    setAddedTime((prev) =>
      prev.announced === announced && prev.minute === addedMinute ? prev : { announced, minute: addedMinute },
    );
  }, []);

  const handleSimEventReveal = useCallback((eventKey: string) => {
    setRevealedHighlightKeys((prev) =>
      prev.includes(eventKey) ? prev : [...prev, eventKey],
    );
  }, []);

  const handleSimHighlightActiveChange = useCallback(
    (active: boolean, activeEventMinute?: number | null, isBigChance?: boolean) => {
      setHighlightActive(active);
      setBigChance(isBigChance === true);
      activeHighlightMinuteRef.current =
        active && typeof activeEventMinute === 'number'
          ? activeEventMinute
          : null;
    },
    [],
  );

  const handleSimLiveMetricsChange = useCallback(
    (metrics: PitchSimLiveMetrics) => {
      setSimLiveMetricsState({ sessionKey: simSessionKey, metrics });
    },
    [simSessionKey],
  );

  const halfCompleteTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (halfCompleteTimerRef.current !== null) {
        window.clearTimeout(halfCompleteTimerRef.current);
      }
    };
  }, [phase, halftime?.fixtureId]);

  // v12.77 synced PvP: the 90' call waits (briefly) for a mid-half order the host is still playing
  const holdFullTimeRef = useRef(false);
  useEffect(() => {
    holdFullTimeRef.current = Boolean(override?.holdFullTimeDecision);
  });
  const heldFullTimeRef = useRef<{ outcome: LiveHalfOutcome | null; since: number } | null>(null);
  const [fullTimeHeldTick, setFullTimeHeldTick] = useState(0);
  const decideSecondHalfEnd = useCallback(
    (liveOutcome: LiveHalfOutcome | null) => {
      if (!halftime) return;
      const fr =
        liveOutcome && halftime.fullMatchResult
          ? applyLiveSecondHalf(halftime.fullMatchResult, liveOutcome, halftime)
          : halftime.fullMatchResult;
      const isTiedKo = Boolean(
        halftime.isKnockoutDecider &&
          fr &&
          isTwoLegTieLevel({
            aggHomeBefore: halftime.aggHomeBeforeMatch,
            aggAwayBefore: halftime.aggAwayBeforeMatch,
            homeGoals: fr.homeGoals90 ?? fr.homeGoals,
            awayGoals: fr.awayGoals90 ?? fr.awayGoals,
            awayGoalsRule: halftime.awayGoalsRule,
          }),
      );
      if (isTiedKo) {
        halfCompleteTimerRef.current = window.setTimeout(() => {
          enterExtraTimeBreak();
        }, 420);
        return;
      }
      setHalfCompleted(true);
    },
    [halftime, enterExtraTimeBreak],
  );
  const holdFullTimeDecision = Boolean(override?.holdFullTimeDecision);
  useEffect(() => {
    const held = heldFullTimeRef.current;
    if (!held) return;
    if (phase !== 'second_half') {
      heldFullTimeRef.current = null;
      return;
    }
    const waitedMs = Date.now() - held.since;
    const delay = holdFullTimeDecision ? Math.max(0, MP_FULL_TIME_HOLD_MAX_MS - waitedMs) : 0;
    const timer = window.setTimeout(() => {
      if (heldFullTimeRef.current !== held) return;
      heldFullTimeRef.current = null;
      decideSecondHalfEnd(held.outcome);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [holdFullTimeDecision, fullTimeHeldTick, phase, decideSecondHalfEnd]);

  const handleSimHalfComplete = useCallback((live?: PitchLiveHalfReport) => {
    if (!halftime) return;
    if (halfCompleteTimerRef.current !== null) {
      window.clearTimeout(halfCompleteTimerRef.current);
    }
    // v12.55 the half the pitch just played becomes the record
    let liveOutcome: LiveHalfOutcome | null = null;
    if (live && liveResolveActive && applyLiveHalfOutcome && liveAppliedSessionRef.current !== simSessionKey) {
      liveAppliedSessionRef.current = simSessionKey;
      liveOutcome = buildLiveHalfOutcome(LIVE_PERIOD_END_MINUTE[liveResolveHalf], live.events, live.metrics, live.trace);
      applyLiveHalfOutcome(liveOutcome);
    }

    if (phase === 'first_half') {
      setMinute(45);
      halfCompleteTimerRef.current = window.setTimeout(() => {
        enterHalftimeLocker();
      }, 360);
      return;
    }

    if (phase === 'second_half') {
      setMinute(90);
      if (holdFullTimeRef.current) {
        // v12.77 decided once the host's revised result is in (see the effect below)
        heldFullTimeRef.current = { outcome: liveOutcome, since: Date.now() };
        setFullTimeHeldTick((t) => t + 1);
        return;
      }
      decideSecondHalfEnd(liveOutcome);
      return;
    }

    if (phase === 'extra_time') {
      setMinute(105);
      halfCompleteTimerRef.current = window.setTimeout(() => {
        enterEtHalftimeLocker();
      }, 380);
      return;
    }

    if (phase === 'extra_time_2') {
      setMinute(120);
      // v12.87 a live extra time goes to the spot when the pitch's 120' score leaves the tie level (the
      // shoot-out itself is rolled when the half is written in)
      const etBase = halftime.etBaseMetrics?.at105;
      const liveEt =
        liveOutcome && halftime.fullMatchResult && etBase
          ? applyLiveExtraTimeHalf(halftime.fullMatchResult, liveOutcome, etBase)
          : null;
      const toPenalties = liveEt
        ? isTwoLegTieLevel({
            aggHomeBefore: halftime.aggHomeBeforeMatch,
            aggAwayBefore: halftime.aggAwayBeforeMatch,
            homeGoals: liveEt.homeGoals,
            awayGoals: liveEt.awayGoals,
            awayGoalsRule: halftime.awayGoalsRule,
          })
        : Boolean(halftime.fullMatchResult?.extraTime?.penalties);
      if (toPenalties) {
        halfCompleteTimerRef.current = window.setTimeout(() => {
          enterPenaltyShootout();
        }, 440);
        return;
      }
      setHalfCompleted(true);
    }
  }, [
    halftime,
    phase,
    enterHalftimeLocker,
    decideSecondHalfEnd,
    enterEtHalftimeLocker,
    enterPenaltyShootout,
    liveResolveActive,
    liveResolveHalf,
    applyLiveHalfOutcome,
    simSessionKey,
    buildLiveHalfOutcome,
  ]);

  // Sequential Penalty Shootout kicker reveal ticker
  const totalPenKicks =
    halftime?.fullMatchResult?.extraTime?.penalties?.kicks.length ?? 0;
  useEffect(() => {
    if (phase !== 'penalties' || totalPenKicks === 0) return;
    if (revealedPenKicks >= totalPenKicks) return;
    const timer = window.setTimeout(() => {
      setRevealedPenKicks((c) => Math.min(totalPenKicks, c + 1));
    }, 680);
    return () => window.clearTimeout(timer);
  }, [phase, revealedPenKicks, totalPenKicks]);

  // Visible events exclude any unrevealed highlight (zero spoilers before ball hits target!)
  const visibleEvents = useMemo(() => {
    const recorded = indexedEvents
        .filter(({ ev, key }) => {
          if (phase === 'first_half' && ev.half === 2) return false;
          // v12.55 a live-resolved half shows the pitch's goals / saves / chances, not the record's
          // (v12.86 a half joined midway keeps the record's up to the minute it was joined at)
          if (
            liveResolveActive &&
            isInLivePeriod(ev, liveResolveHalf) &&
            isLiveResolvedEventType(ev.type) &&
            (liveJoinMinute === null || ev.minute > liveJoinMinute)
          ) {
            return false;
          }
          // v12.56 a booking is listed when the pitch shows it (the foul's card / the next stoppage)
          const isHighlight =
            ev.type === 'goal' ||
            ev.type === 'save' ||
            ev.type === 'chance' ||
            ev.type === 'var_offside' ||
            ev.type === 'yellow' ||
            ev.type === 'red';
          if (isHighlight) {
            if (revealedHighlightKeys.includes(key)) return true;
            if (
              halfCompleted ||
              phase === 'halftime' ||
              phase === 'extra_time_break' ||
              phase === 'extra_time_ht' ||
              phase === 'penalties'
            ) {
              return ev.minute <= minute;
            }
            return false;
          }
          // v12.88 the 45'/90'/105'/120' whistle line waits for the whistle (not the minute: added time
          // is still being played at 45')
          if (ev.type === 'halftime' || ev.type === 'fulltime') {
            if (ev.minute < minute) return true;
            return (
              ev.minute <= minute &&
              (halfCompleted ||
                phase === 'halftime' ||
                phase === 'extra_time_break' ||
                phase === 'extra_time_ht' ||
                phase === 'penalties')
            );
          }
          return ev.minute <= minute;
        })
        .map(({ ev }) => ev);
    // v12.83 the closing lines read the goals the list shows (the scoreboard's), and an added-time goal
    // is listed before the whistle
    const homeId = halftime?.homeTeamId ?? '';
    const awayId = halftime?.awayTeamId ?? '';
    const listed =
      liveHalfEvents.length === 0
        ? restampScoreLines(recorded, homeId, awayId)
        : restampScoreLines(sortRecordEvents([...recorded, ...liveHalfEvents.map((e) => e.event)]), homeId, awayId);
    // v12.87 the 120' line keeps the shoot-out's score to itself until the last kick is shown
    return phase === 'penalties' && revealedPenKicks < totalPenKicks ? hideShootoutScore(listed) : listed;
  }, [
    revealedPenKicks,
    totalPenKicks,
    halftime?.homeTeamId,
    halftime?.awayTeamId,
    indexedEvents,
    phase,
    minute,
    revealedHighlightKeys,
    halfCompleted,
    liveResolveActive,
    liveResolveHalf,
    liveJoinMinute,
    liveHalfEvents,
  ]);

  // v12.77 one edit path for the player tactics (the locker tab and the in-match role strip): single
  // player goes through GameContext, multiplayer through its own handler
  const editPlayerTactics = useCallback(
    (edit: PlayerTacticsEdit) => {
      if (override) {
        override.onEditPlayerTactics?.(edit);
        return;
      }
      if (edit.kind === 'role') gameCtx.setPlayerIndividualRole(edit.playerId, edit.roleId);
      else if (edit.kind === 'focal') gameCtx.setFocalPoint(edit.focalPoint);
      else if (edit.kind === 'set_piece') gameCtx.setSetPieceTaker(edit.setPiece, edit.playerId);
      else if (edit.kind === 'sub_policy') gameCtx.setSubstitutionPolicy(edit.patch);
      else gameCtx.resetPlayerTactics();
    },
    [override, gameCtx],
  );
  // v12.88 Esc closes the bench-sub confirm and the live-sub pause, like every other modal
  useModalEscape(closeHtSubConfirm, pendingHtSubConfirm !== null, undefined, { historyBack: false });
  useModalEscape(closeLiveSubPanel, liveSubOpen && pendingHtSubConfirm === null, undefined, { historyBack: false });
  if (!halftime) return null;

  const home = clubsById[halftime.homeTeamId];
  const away = clubsById[halftime.awayTeamId];
  if (!home || !away) return null;

  // On-pitch shirt colours after the kit clash guard (away may wear a change kit)
  const pitchKits = resolveMatchKitColors(
    home.primaryColor,
    home.secondaryColor,
    away.primaryColor,
    away.secondaryColor,
  );
  const pitchUserSide: 'home' | 'away' | null = home.isUser
    ? 'home'
    : away.isUser
      ? 'away'
      : null;

  const fullResult = halftime.fullMatchResult;
  const needsExtraTimeAt90 = Boolean(
    halftime.isKnockoutDecider &&
      fullResult &&
      isTwoLegTieLevel({
        aggHomeBefore: halftime.aggHomeBeforeMatch,
        aggAwayBefore: halftime.aggAwayBeforeMatch,
        homeGoals: fullResult.homeGoals90 ?? fullResult.homeGoals,
        awayGoals: fullResult.awayGoals90 ?? fullResult.awayGoals,
        awayGoalsRule: halftime.awayGoalsRule,
      }),
  );
  const penaltiesData = fullResult?.extraTime?.penalties ?? null;
  const isPenaltiesDone =
    phase === 'penalties' &&
    penaltiesData !== null &&
    revealedPenKicks >= penaltiesData.kicks.length;
  const isExtraTimeDone =
    phase === 'extra_time_2' &&
    halfCompleted &&
    !highlightActive &&
    !penaltiesData;
  const isSecondHalfDone =
    (phase === 'second_half' &&
      halfCompleted &&
      !highlightActive &&
      !needsExtraTimeAt90) ||
    isExtraTimeDone ||
    isPenaltiesDone;

  // v12.56 in added time the clock reads 45+N; the board's minutes sit beside it until the whistle
  const inPlayingHalf =
    phase === 'first_half' || phase === 'second_half' || phase === 'extra_time' || phase === 'extra_time_2';
  const addedOnClock = inPlayingHalf ? addedTime.minute : 0;
  const addedOnBoard = inPlayingHalf && !halfCompleted ? addedTime.announced : 0;
  const clockLabel = addedOnClock > 0 ? `${minute}+${addedOnClock}'` : `${minute}'`;

  // Live Score derived strictly from revealed goal events up to current clock minute
  const liveHomeGoals = visibleEvents.filter(
    (e) => e.type === 'goal' && e.teamId === home.id,
  ).length;
  const liveAwayGoals = visibleEvents.filter(
    (e) => e.type === 'goal' && e.teamId === away.id,
  ).length;

  // Official half/full-time targets fed to PitchMatch2D (never minute-by-minute interpolated!)
  const isPostFirstHalf =
    phase === 'second_half' ||
    phase === 'extra_time_break' ||
    phase === 'extra_time' ||
    phase === 'extra_time_2' ||
    phase === 'penalties';
  const targetHomePoss =
    isPostFirstHalf && fullResult
      ? fullResult.homePossession
      : halftime.homePossession;
  const targetHomeShots =
    isPostFirstHalf && fullResult ? fullResult.homeShots : halftime.homeShots;
  const targetAwayShots =
    isPostFirstHalf && fullResult ? fullResult.awayShots : halftime.awayShots;
  const targetHomeSot =
    isPostFirstHalf && fullResult
      ? fullResult.homeShotsOnTarget
      : halftime.homeShotsOnTarget;
  const targetAwaySot =
    isPostFirstHalf && fullResult
      ? fullResult.awayShotsOnTarget
      : halftime.awayShotsOnTarget;
  const targetHomeXg =
    isPostFirstHalf && fullResult ? fullResult.homeXg : halftime.homeXg;
  const targetAwayXg =
    isPostFirstHalf && fullResult ? fullResult.awayXg : halftime.awayXg;

  // v12.86 the score a live-decided half is picked up from: the record's goals before the half (and, in a
  // half joined midway, before the join) - not what the list happens to show on the first frame
  const eventsBeforePitch = allMatchEvents.filter(
    (ev) =>
      ev.minute <= phaseClockBounds.preCutoff ||
      (phase !== 'first_half' && (ev.half ?? (ev.minute <= 45 ? 1 : 2)) === 1),
  );
  const goalsBeforePitch = countRecordGoals(eventsBeforePitch, halftime.homeTeamId, halftime.awayTeamId);
  const trailedBeforePitch = readTrailed(
    eventsBeforePitch.filter((ev) => ev.type === 'goal').map((ev) => ev.teamId === halftime.homeTeamId),
  );
  // v12.86 a half joined midway starts from the record's share of the minutes before the join (the
  // stream's counts), so the pitch adds to them and the half's record reads one count. v12.87 each live
  // period goes from its kick-off counts (start) to the record's counts at its end: the first half from
  // nothing to the half-time counts, the second from those to full time, extra time from the counts it
  // kicked off with (`etBaseMetrics`) to the record's.
  const periodStartCounts: LivePeriodMetrics | null =
    liveResolveHalf === 1
      ? null
      : liveResolveHalf === 2
        ? {
            homeShots: halftime.homeShots,
            awayShots: halftime.awayShots,
            homeShotsOnTarget: halftime.homeShotsOnTarget,
            awayShotsOnTarget: halftime.awayShotsOnTarget,
            homeXg: halftime.homeXg,
            awayXg: halftime.awayXg,
            homePossession: halftime.homePossession,
          }
        : (liveEtBase ?? null);
  const periodEndCounts: LivePeriodMetrics =
    liveResolveHalf === 1 || !fullResult
      ? {
          homeShots: halftime.homeShots,
          awayShots: halftime.awayShots,
          homeShotsOnTarget: halftime.homeShotsOnTarget,
          awayShotsOnTarget: halftime.awayShotsOnTarget,
          homeXg: halftime.homeXg,
          awayXg: halftime.awayXg,
          homePossession: halftime.homePossession,
        }
      : {
          homeShots: fullResult.homeShots,
          awayShots: fullResult.awayShots,
          homeShotsOnTarget: fullResult.homeShotsOnTarget,
          awayShotsOnTarget: fullResult.awayShotsOnTarget,
          homeXg: fullResult.homeXg,
          awayXg: fullResult.awayXg,
          homePossession: fullResult.homePossession,
        };
  const joinShare =
    liveJoinMinute === null
      ? 0
      : Math.min(
          1,
          Math.max(
            0,
            (liveJoinMinute - LIVE_PERIOD_START_MINUTE[liveResolveHalf]) /
              (LIVE_PERIOD_END_MINUTE[liveResolveHalf] - LIVE_PERIOD_START_MINUTE[liveResolveHalf]),
          ),
        );
  const joinCount = (key: Exclude<keyof LivePeriodMetrics, 'homePossession'>) => {
    const from = periodStartCounts ? periodStartCounts[key] : 0;
    return from + Math.max(0, periodEndCounts[key] - from) * joinShare;
  };
  const joinedMetrics: Partial<PitchSimLiveMetrics> | undefined =
    liveJoinMinute === null
      ? undefined
      : (() => {
          const hs = Math.max(goalsBeforePitch.home, Math.round(joinCount('homeShots')));
          const as = Math.max(goalsBeforePitch.away, Math.round(joinCount('awayShots')));
          const hsot = Math.min(hs, Math.max(goalsBeforePitch.home, Math.round(joinCount('homeShotsOnTarget'))));
          const asot = Math.min(as, Math.max(goalsBeforePitch.away, Math.round(joinCount('awayShotsOnTarget'))));
          const poss = periodStartCounts
            ? periodStartCounts.homePossession +
              (periodEndCounts.homePossession - periodStartCounts.homePossession) * joinShare
            : halftime.homePossession;
          return {
            homePossession: Math.round(poss),
            homeShots: hs,
            awayShots: as,
            homeShotsOnTarget: hsot,
            awayShotsOnTarget: asot,
            homeSaves: Math.max(0, asot - goalsBeforePitch.away),
            awaySaves: Math.max(0, hsot - goalsBeforePitch.home),
            homeXg: Math.round(joinCount('homeXg') * 100) / 100,
            awayXg: Math.round(joinCount('awayXg') * 100) / 100,
          };
        })();
  const initialMetricsForPhase: Partial<PitchSimLiveMetrics> | undefined = internShallowRecord(
    'initialMetrics',
    joinedMetrics
      ? joinedMetrics
      : liveEtBase
        ? {
            // v12.87 an extra-time half kicks off from the match's counts at 90' / 105' (v12.91 in a friends'
            // match too, whose halves are played off the shared record)
            homePossession: liveEtBase.homePossession,
            homeShots: liveEtBase.homeShots,
            awayShots: liveEtBase.awayShots,
            homeShotsOnTarget: liveEtBase.homeShotsOnTarget,
            awayShotsOnTarget: liveEtBase.awayShotsOnTarget,
            homeSaves: Math.max(0, liveEtBase.awayShotsOnTarget - goalsBeforePitch.away),
            awaySaves: Math.max(0, liveEtBase.homeShotsOnTarget - goalsBeforePitch.home),
            homeXg: liveEtBase.homeXg,
            awayXg: liveEtBase.awayXg,
          }
        : isPostFirstHalf
          ? {
              homePossession: halftime.homePossession,
              homeShots: halftime.homeShots,
              awayShots: halftime.awayShots,
              homeShotsOnTarget: halftime.homeShotsOnTarget,
              awayShotsOnTarget: halftime.awayShotsOnTarget,
              homeSaves: Math.max(0, halftime.awayShotsOnTarget - halftime.awayGoals),
              awaySaves: Math.max(0, halftime.homeShotsOnTarget - halftime.homeGoals),
              homeXg: halftime.homeXg,
              awayXg: halftime.awayXg,
            }
          : undefined,
  );

  const activeSimMetrics =
    simLiveMetricsState?.sessionKey === simSessionKey
      ? simLiveMetricsState.metrics
      : null;
  const useExactOfficialTotals =
    phase === 'halftime' ||
    phase === 'extra_time_break' ||
    phase === 'penalties' ||
    isSecondHalfDone;

  const computeFallbackMetric = (htVal: number, ftVal: number): number => {
    if (phase === 'first_half') {
      return htVal * Math.min(1, minute / 45);
    }
    if (phase === 'halftime') {
      return htVal;
    }
    const secondProgress = Math.max(0, Math.min(1, (minute - 45) / 45));
    return htVal + (ftVal - htVal) * secondProgress;
  };

  const liveHomeXg = useExactOfficialTotals
    ? targetHomeXg
    : activeSimMetrics
      ? activeSimMetrics.homeXg
      : computeFallbackMetric(
          halftime.homeXg,
          fullResult?.homeXg ?? halftime.homeXg,
        );
  const liveAwayXg = useExactOfficialTotals
    ? targetAwayXg
    : activeSimMetrics
      ? activeSimMetrics.awayXg
      : computeFallbackMetric(
          halftime.awayXg,
          fullResult?.awayXg ?? halftime.awayXg,
        );
  const liveHomeShots = useExactOfficialTotals
    ? Math.max(liveHomeGoals, targetHomeShots)
    : activeSimMetrics
      ? Math.max(liveHomeGoals, activeSimMetrics.homeShots)
      : Math.max(
          liveHomeGoals,
          Math.round(
            computeFallbackMetric(
              halftime.homeShots,
              fullResult?.homeShots ?? halftime.homeShots,
            ),
          ),
        );
  const liveAwayShots = useExactOfficialTotals
    ? Math.max(liveAwayGoals, targetAwayShots)
    : activeSimMetrics
      ? Math.max(liveAwayGoals, activeSimMetrics.awayShots)
      : Math.max(
          liveAwayGoals,
          Math.round(
            computeFallbackMetric(
              halftime.awayShots,
              fullResult?.awayShots ?? halftime.awayShots,
            ),
          ),
        );
  const liveHomeSot = Math.min(
    liveHomeShots,
    useExactOfficialTotals
      ? Math.max(liveHomeGoals, targetHomeSot)
      : activeSimMetrics
        ? Math.max(liveHomeGoals, activeSimMetrics.homeShotsOnTarget)
        : Math.max(
            liveHomeGoals,
            Math.round(
              computeFallbackMetric(
                halftime.homeShotsOnTarget,
                fullResult?.homeShotsOnTarget ?? halftime.homeShotsOnTarget,
              ),
            ),
          ),
  );
  const liveAwaySot = Math.min(
    liveAwayShots,
    useExactOfficialTotals
      ? Math.max(liveAwayGoals, targetAwaySot)
      : activeSimMetrics
        ? Math.max(liveAwayGoals, activeSimMetrics.awayShotsOnTarget)
        : Math.max(
            liveAwayGoals,
            Math.round(
              computeFallbackMetric(
                halftime.awayShotsOnTarget,
                fullResult?.awayShotsOnTarget ?? halftime.awayShotsOnTarget,
              ),
            ),
          ),
  );
  const liveHomeSaves = useExactOfficialTotals
    ? Math.max(0, liveAwaySot - liveAwayGoals)
    : activeSimMetrics
      ? activeSimMetrics.homeSaves
      : Math.max(0, liveAwaySot - liveAwayGoals);
  const liveAwaySaves = useExactOfficialTotals
    ? Math.max(0, liveHomeSot - liveHomeGoals)
    : activeSimMetrics
      ? activeSimMetrics.awaySaves
      : Math.max(0, liveHomeSot - liveHomeGoals);

  const liveHomePoss = useExactOfficialTotals
    ? Math.round(targetHomePoss)
    : activeSimMetrics
      ? activeSimMetrics.homePossession
      : minute === 0
        ? 50
        : Math.round(50 + (targetHomePoss - 50) * Math.min(1, minute / 20));

  const myTeamId = override?.myTeamId ?? USER_CLUB_ID;
  const oppClub = halftime.isUserHome ? away : home;
  const oppManager = override?.opponentManagerOverride ?? getClubManager(oppClub);
  const oppTactic = halftime.isUserHome ? halftime.awayTactic : halftime.homeTactic;
  const oppFormation = halftime.isUserHome
    ? halftime.awayFormation
    : halftime.homeFormation;
  const ownedPlayerIds = new Set<string>([
    ...state.starters.filter((p): p is Player => p !== null).map((p) => p.id),
    ...state.bench.filter((p): p is Player => p !== null).map((p) => p.id),
  ]);
  const oppExcludeIds = new Set<string>([
    ...ownedPlayerIds,
    ...(gameCtx.state.season?.departedPlayerIds ?? []),
  ]);
  const storyOppRoster =
    gameCtx.state.storyMode?.uclR16Prepared?.aiRosters?.[oppClub.id] ??
    gameCtx.state.storyMode?.transferPoolClubs.find(
      (c) => c.club.id === oppClub.id,
    )?.roster;
  // v12.91 the match-day eleven the result is worked out with (a season match): the pitch, the marking list
  // and the half-time room name the same men the match room showed
  const seasonOppRoster = override
    ? []
    : resolveOpponentMatchdayRoster({
        season: gameCtx.state.season,
        competition: halftime.competition,
        club: oppClub,
        userStarters: state.starters,
        userBench: state.bench,
      });
  const rawOppRoster =
    override?.opponentRoster ??
    (seasonOppRoster.length > 0 ? seasonOppRoster : null) ??
    (halftime.competition === 'ucl'
      ? (gameCtx.state.season?.ucl?.aiRosters?.[oppClub.id] ??
        gameCtx.state.season?.aiRosters?.[oppClub.id])
      : (gameCtx.state.season?.aiRosters?.[oppClub.id] ??
        gameCtx.state.season?.ucl?.aiRosters?.[oppClub.id])) ??
    storyOppRoster ??
    buildAiClubRoster(
      oppClub,
      gameCtx.state.season?.leagueId ?? 'epl',
      oppExcludeIds,
    );
  const oppRoster = override?.opponentRoster
    ? rawOppRoster
    : rawOppRoster.filter((p) => !ownedPlayerIds.has(p.id));

  const soloPlayerTactics = !override
    ? (gameCtx.state.playerTactics ?? null)
    : (override.myPlayerTactics ?? null);
  // v12.77 the locker role tab and the in-match role strip (multiplayer hands in its own edit path)
  const canEditPlayerTactics = !override?.isSpectator && (!override || Boolean(override.onEditPlayerTactics));
  const lockerRoleConfig: PlayerTacticsConfig | null =
    soloPlayerTactics ?? (override?.onEditPlayerTactics ? EMPTY_PLAYER_TACTICS : null);

  const htUnifiedMatchup = evaluateUnifiedTacticalMatchup(
    {
      starters: state.starters,
      formation: state.formation,
      tactic: selectedTactic,
      managerTraitId: state.manager.traitId,
      managerOvr: 86,
      playerTactics: soloPlayerTactics,
    },
    {
      starters: oppRoster.slice(0, 11),
      formation: oppFormation,
      tactic: oppTactic,
      managerTraitId: oppManager.traitId,
      managerOvr: oppManager.ovr,
    },
  );

  const htTacticFits: Record<TacticId, number> = {
    possession: evaluateTeamTacticalProfile({
      starters: state.starters,
      formation: state.formation,
      tactic: 'possession',
      managerTraitId: state.manager.traitId,
      managerOvr: 86,
      playerTactics: soloPlayerTactics,
    }).tacticalFit,
    gegenpressing: evaluateTeamTacticalProfile({
      starters: state.starters,
      formation: state.formation,
      tactic: 'gegenpressing',
      managerTraitId: state.manager.traitId,
      managerOvr: 86,
      playerTactics: soloPlayerTactics,
    }).tacticalFit,
    counter: evaluateTeamTacticalProfile({
      starters: state.starters,
      formation: state.formation,
      tactic: 'counter',
      managerTraitId: state.manager.traitId,
      managerOvr: 86,
      playerTactics: soloPlayerTactics,
    }).tacticalFit,
    wingplay: evaluateTeamTacticalProfile({
      starters: state.starters,
      formation: state.formation,
      tactic: 'wingplay',
      managerTraitId: state.manager.traitId,
      managerOvr: 86,
      playerTactics: soloPlayerTactics,
    }).tacticalFit,
    balanced: evaluateTeamTacticalProfile({
      starters: state.starters,
      formation: state.formation,
      tactic: 'balanced',
      managerTraitId: state.manager.traitId,
      managerOvr: 86,
      playerTactics: soloPlayerTactics,
    }).tacticalFit,
  };

  const isWizard = state.manager.traitId === 'halftime_wizard';

  const liveHomeFormation = fullResult?.homeFormation ?? halftime.homeFormation;
  const liveAwayFormation = fullResult?.awayFormation ?? halftime.awayFormation;

  const isEtBreakPhase =
    phase === 'extra_time_break' || phase === 'extra_time_ht';
  const isLockerPhase = phase === 'halftime' || isEtBreakPhase;

  const playedSegmentTactic: TacticId =
    phase === 'first_half' || phase === 'halftime'
      ? halftime.userTacticAtKickoff
      : halftime.isUserHome
        ? fullResult?.homeTactic ?? halftime.userTacticAtKickoff
        : fullResult?.awayTactic ?? halftime.userTacticAtKickoff;

  const userActiveTactic: TacticId =
    phase === 'first_half'
      ? halftime.userTacticAtKickoff
      : isLockerPhase
        ? selectedTactic
        : playedSegmentTactic;

  const formationSlots = (FORMATIONS[state.formation] ?? FORMATIONS['4-3-3']).slots;

  // Merge engine-recorded liveSubs + component-confirmed substitutions across Halftime / 2nd Half / Extra Time
  const allMatchSubRecords: LiveSubRecord[] = [];
  const seenSubOutIds = new Set<string>();
  for (const rec of [...(halftime.liveSubs ?? []), ...confirmedSubRecords]) {
    if (!rec.outPlayerId || seenSubOutIds.has(rec.outPlayerId)) continue;
    seenSubOutIds.add(rec.outPlayerId);
    allMatchSubRecords.push(rec);
  }

  // Compute live stamina % for each of the 11 user starters at current clock minute
  const enteredAtMap = new Map<string, number>();
  for (const id of subbedInIds) enteredAtMap.set(id, 45);
  for (const rec of allMatchSubRecords) {
    enteredAtMap.set(rec.inPlayerId, rec.minute);
  }

  const firstHalfStarterIdSet = new Set(
    firstHalfStartersRef.current.map((p) => p.id),
  );
  const subbedOutIdSet = new Set<string>(
    allMatchSubRecords.map((r) => r.outPlayerId),
  );
  // Any 1st-half starter or previously subbed-in player now sitting on state.bench is also permanently subbed out
  for (const bp of state.bench) {
    if (!bp) continue;
    if (firstHalfStarterIdSet.has(bp.id) || enteredAtMap.has(bp.id)) {
      subbedOutIdSet.add(bp.id);
    }
  }

  // v12.91 a bench man who is out injured cannot come on either (he uses up no change)
  const benchBlockedIdSet = new Set<string>(subbedOutIdSet);
  for (const bp of state.bench) {
    if (bp && isPlayerUnavailable(state.season?.playerConditions?.[bp.id])) {
      benchBlockedIdSet.add(bp.id);
    }
  }

  const currentTouchline: LiveTouchlineDirectives =
    halftime.touchlineDirectives ?? DEFAULT_TOUCHLINE_DIRECTIVES;
  const activeTouchlineTimeline = halftime.touchlineTimeline;
  const activeStaminaSnapshot = halftime.staminaSnapshotByPlayerId;
  const activeStaminaSnapshotMinute = halftime.staminaSnapshotMinute;
  const activeStaffCoachId =
    state.season && 'staffCoach' in state.season
      ? (state.season.staffCoach?.hiredCoachId ?? null)
      : null;

  // v12.60.0 the team style's legs ride on every bar (the live focus rides on the timeline)
  // v12.77 multiplayer: my style as the host played it
  const myTeamStyleForMatch: TeamStyleTweaks | null = !override
    ? (gameCtx.state.teamStyle ?? null)
    : ((halftime.isUserHome ? override.homeTeamStyleOverride : override.awayTeamStyleOverride) ?? null);
  const userStyleStaminaMult = resolveTeamStyleStaminaMultFor(
    playedSegmentTactic,
    myTeamStyleForMatch,
  );
  const starterStaminaRows = state.starters.map((player, idx) => {
    const slot = formationSlots[idx];
    if (!player) {
      return {
        index: idx,
        slotLabel: slot?.label ?? `S${idx + 1}`,
        subPosition: slot?.subPosition ?? ('CM' as SubPosition),
        player: null as Player | null,
        staminaPct: 100,
        penalty: getStaminaPenalty(100),
        isFreshSub: false,
      };
    }
    const enterMin = enteredAtMap.get(player.id) ?? 0;
    const minsOnPitch = Math.max(0, minute - enterMin);
    const staminaPct = computePlayerStaminaPct({
      staminaStat: getPlayerStaminaStat(player),
      subPosition: slot?.subPosition ?? 'CM',
      tactic: playedSegmentTactic,
      minutesPlayed: minsOnPitch,
      entryMinute: enterMin,
      currentMinute: minute,
      managerTraitId: state.manager.traitId,
      staffCoachId: activeStaffCoachId,
      tempoMode: currentTouchline.tempo,
      isManMarking: currentTouchline.manMark?.markerPlayerId === player.id,
      playerId: player.id,
      touchlineTimeline: activeTouchlineTimeline,
      frozenStaminaPct: activeStaminaSnapshot?.[player.id],
      frozenAtMinute: activeStaminaSnapshotMinute,
      teamStyleStaminaMult: userStyleStaminaMult,
    });
    return {
      index: idx,
      slotLabel: slot?.label ?? `S${idx + 1}`,
      subPosition: slot?.subPosition ?? ('CM' as SubPosition),
      player,
      staminaPct,
      penalty: getStaminaPenalty(staminaPct),
      isFreshSub: enterMin >= 45,
    };
  });

  const staminaByPlayerId: Record<string, number> = {};
  for (const row of starterStaminaRows) {
    if (row.player) staminaByPlayerId[row.player.id] = row.staminaPct;
  }
  const allBenchCandidates = [
    ...state.bench,
    ...(liveSubOpen ? draftBench : []),
  ];
  for (const bp of allBenchCandidates) {
    if (!bp) continue;
    // Never overwrite live stamina of an active starter temporarily moved to draftBench during liveSubOpen
    if (staminaByPlayerId[bp.id] !== undefined) continue;
    if (subbedOutIdSet.has(bp.id)) {
      const rec = allMatchSubRecords.find((r) => r.outPlayerId === bp.id);
      const enterMin = enteredAtMap.get(bp.id) ?? 0;
      const exitMin = rec?.minute ?? 45;
      const minsPlayed = Math.max(1, exitMin - enterMin);
      staminaByPlayerId[bp.id] = computePlayerStaminaPct({
        staminaStat: getPlayerStaminaStat(bp),
        subPosition: formationSlots[rec?.slotIndex ?? 5]?.subPosition ?? 'CM',
        tactic: playedSegmentTactic,
        minutesPlayed: minsPlayed,
        entryMinute: enterMin,
        currentMinute: exitMin,
        managerTraitId: state.manager.traitId,
        staffCoachId: activeStaffCoachId,
        playerId: bp.id,
        touchlineTimeline: activeTouchlineTimeline,
        frozenStaminaPct: activeStaminaSnapshot?.[bp.id],
        frozenAtMinute: activeStaminaSnapshotMinute,
        teamStyleStaminaMult: userStyleStaminaMult,
      });
    } else {
      staminaByPlayerId[bp.id] = 100;
    }
  }

  const maxSubsAllowed =
    phase === 'extra_time_break' ||
    phase === 'extra_time' ||
    phase === 'extra_time_ht' ||
    phase === 'extra_time_2'
      ? MAX_MATCH_SUBS + 1
      : MAX_MATCH_SUBS;
  const subsUsed = Math.max(
    halftime.halftimeSubsMade,
    allMatchSubRecords.length,
    subbedOutIdSet.size,
  );
  const subsRemaining = Math.max(0, maxSubsAllowed - subsUsed);

  // v12.78 live morale · live rating · bookings of my side (read from what has been shown so far)
  const myCommandProfile = resolveManagerCommandProfile({
    traitId: state.manager.traitId,
    staffCoachId: override ? null : activeStaffCoachId,
  });
  const myOnPitchIds = starterStaminaRows.flatMap((r) => (r.player ? [r.player.id] : []));
  const myKeeperId = starterStaminaRows.find((r) => r.subPosition === 'GK')?.player?.id ?? null;
  const liveMorale = computeLiveMorale({
    events: visibleEvents,
    userTeamId: myTeamId,
    playerIds: myOnPitchIds,
    keeperId: myKeeperId,
    minute,
    encouragements: currentTouchline.encouragements,
    command: myCommandProfile,
  });
  const liveMoraleAvg = averageLiveMorale(liveMorale, myOnPitchIds);
  const liveRatings = computeLiveMatchRatings({
    events: visibleEvents,
    myTeamId,
    minute,
    morale: liveMorale,
    players: starterStaminaRows.flatMap((r) =>
      r.player
        ? [
            {
              id: r.player.id,
              position: r.player.position,
              ovr: r.player.ovr,
              enteredAtMinute: enteredAtMap.get(r.player.id) ?? 0,
              staminaPct: r.staminaPct,
            },
          ]
        : [],
    ),
  });
  // v12.84.0 at the final whistle the strip shows the record's ratings (the MOM line's own numbers)
  const stripRatings: Record<string, number> = { ...liveRatings };
  if (isSecondHalfDone && fullResult) {
    for (const r of fullResult.playerRatings) {
      if (r.teamId === myTeamId) stripRatings[r.playerId] = r.rating;
    }
  }
  const liveBookedIds = bookedPlayerIds(visibleEvents, myTeamId, minute);
  const benchOptionsAll: QuickBenchOption[] = state.bench.flatMap((bp) =>
    bp && !benchBlockedIdSet.has(bp.id) ? [{ player: bp, staminaPct: staminaByPlayerId[bp.id] ?? 100 }] : [],
  );
  const myGoalsLive = halftime.isUserHome ? liveHomeGoals : liveAwayGoals;
  const oppGoalsLive = halftime.isUserHome ? liveAwayGoals : liveHomeGoals;

  const liveAggHomeForBrief = (halftime.aggHomeBeforeMatch ?? 0) + liveHomeGoals;
  const liveAggAwayForBrief = (halftime.aggAwayBeforeMatch ?? 0) + liveAwayGoals;
  // v12.91 in a second leg the coach works for the tie (level on goals: the away goals, when they count)
  const tieEdge = (() => {
    if (halftime.aggHomeBeforeMatch === undefined || halftime.aggAwayBeforeMatch === undefined) return undefined;
    const leader = resolveTwoLegLeader({
      aggHomeBefore: halftime.aggHomeBeforeMatch,
      aggAwayBefore: halftime.aggAwayBeforeMatch,
      homeGoals: liveHomeGoals,
      awayGoals: liveAwayGoals,
      awayGoalsRule: halftime.awayGoalsRule,
    });
    if (leader === null) return 0;
    const margin = Math.max(1, Math.abs(liveAggHomeForBrief - liveAggAwayForBrief));
    return (leader === 'home') === halftime.isUserHome ? margin : -margin;
  })();
  const mySentOffIds = new Set(
    visibleEvents.flatMap((ev) => (ev.type === 'red' && ev.teamId === myTeamId && ev.scorerId ? [ev.scorerId] : [])),
  );
  // v14.2.1 nobody comes on for a man sent off (he can still be moved: the team chooses where it is a man short)
  const putsSentOffManInGoal = (xi: readonly (Player | null)[], a: number, b: number) =>
    (a === 0 || b === 0) && mySentOffIds.has(xi[a + b]?.id ?? '');
  const mySentOffNames = state.starters.flatMap((p) => (p && mySentOffIds.has(p.id) ? [p.name] : [])).join(' · ');

  const extraTimeBriefing = isEtBreakPhase
    ? buildExtraTimeCoachBriefing({
        stage: phase === 'extra_time_break' ? 'before_et1' : 'et_halftime',
        starters: state.starters,
        bench: state.bench,
        formation: state.formation,
        oppTactic,
        userAggGoals: halftime.isUserHome
          ? liveAggHomeForBrief
          : liveAggAwayForBrief,
        oppAggGoals: halftime.isUserHome
          ? liveAggAwayForBrief
          : liveAggHomeForBrief,
        secondLeg: tieEdge === undefined ? undefined : { userGoals: myGoalsLive, oppGoals: oppGoalsLive, edge: tieEdge },
        sentOffIds: mySentOffIds,
        staminaByPlayerId,
        eventsSoFar: visibleEvents,
        disabledBenchIds: benchBlockedIdSet,
        subsRemaining,
        managerTraitId: state.manager.traitId,
      })
    : null;

  // v12.91 read off the board in front of him, from this screen's side (a friend's screen has its own view),
  // with the opposing manager this screen names; an old save without its tactics keeps the stored line
  const halftimeRead =
    phase === 'halftime'
      ? readHalftimeHint({
          ...halftime,
          tacticalHintContext: {
            ...halftime.tacticalHintContext,
            oppManagerName: oppManager.name,
            oppManagerOvr: oppManager.ovr,
          },
        })
      : null;
  const halftimeHintText = halftimeRead?.hint ?? halftime.tacticalHint;
  // the pick belongs to the half-time read: extra time has its own briefing
  const recommendedTactic =
    phase === 'halftime' ? (halftimeRead?.recommendedTactic ?? halftime.recommendedTactic) : null;

  const coachRecommendations = isEtBreakPhase
    ? (extraTimeBriefing?.recommendations ?? [])
    : phase === 'halftime' && subsRemaining > 0
      ? buildHalftimeCoachRecommendations({
          starters: state.starters,
          bench: state.bench,
          formation: state.formation,
          oppTactic,
          userGoals: halftime.isUserHome ? halftime.homeGoals : halftime.awayGoals,
          oppGoals: halftime.isUserHome ? halftime.awayGoals : halftime.homeGoals,
          // (a second leg is read on aggregate, like the coach's line above the cards)
          tieEdge,
          sentOffIds: mySentOffIds,
          staminaByPlayerId,
          firstHalfEvents: halftime.firstHalfEvents,
          disabledBenchIds: benchBlockedIdSet,
          managerTraitId: state.manager.traitId,
          maxRecommendations: 2,
        })
      : [];

  const performHalftimeSwap = (from: SlotRef, to: SlotRef) => {
    if (from.area === 'bench' && to.area === 'bench') return;

    const isBenchSub = from.area !== to.area;
    if (!isBenchSub) {
      // Starter <-> Starter free positional swap (zero substitution count used)
      const pA = state.starters[from.index];
      const pB = state.starters[to.index];
      if (!pA || !pB || putsSentOffManInGoal(state.starters, from.index, to.index)) return;
      swapSquadPositions(from, to);
      setHtNotice(
        `자리 바꿈 ${pA.name} ↔ ${pB.name} · 교체로 세지 않음`,
      );
      return;
    }

    if (subsUsed >= maxSubsAllowed) return;
    const starterIdx = from.area === 'starter' ? from.index : to.index;
    const benchIdx = from.area === 'bench' ? from.index : to.index;
    const outPlayer = state.starters[starterIdx];
    const inPlayer = state.bench[benchIdx];
    if (!outPlayer || !inPlayer || benchBlockedIdSet.has(inPlayer.id) || mySentOffIds.has(outPlayer.id)) return;

    const slotLabel = formationSlots[starterIdx]?.label ?? `#${starterIdx + 1}`;
    setPendingHtSubConfirm({
      from: { area: 'starter', index: starterIdx },
      to: { area: 'bench', index: benchIdx },
      outPlayer,
      inPlayer,
      slotLabel,
      slotSubPosition: formationSlots[starterIdx]?.subPosition ?? null,
    });
  };

  const confirmPendingHalftimeSub = () => {
    if (!pendingHtSubConfirm) return;
    const { from, to, outPlayer, inPlayer } = pendingHtSubConfirm;
    if (subsUsed >= maxSubsAllowed || benchBlockedIdSet.has(inPlayer.id)) {
      setPendingHtSubConfirm(null);
      return;
    }
    const starterIdx = from.area === 'starter' ? from.index : to.index;
    const subMinute =
      phase === 'extra_time_ht'
        ? 105
        : phase === 'extra_time_break'
          ? 90
          : 45;
    setConfirmedSubRecords((prev) => [
      ...prev,
      {
        minute: subMinute,
        outPlayerId: outPlayer.id,
        outPlayerName: outPlayer.name,
        inPlayerId: inPlayer.id,
        inPlayerName: inPlayer.name,
        slotIndex: starterIdx,
      },
    ]);
    if (!subbedInIds.includes(inPlayer.id)) {
      setSubbedInIds((prev) => [...prev, inPlayer.id]);
    }
    swapSquadPositions(from, to);
    setHtNotice(`교체 완료 ${outPlayer.name} → ${inPlayer.name}`);
    setPendingHtSubConfirm(null);
  };

  const isSpectator = Boolean(override?.isSpectator);
  const isLockerLocked = isSpectator || Boolean(override?.waitingForOpponentLabel);

  const handleApplyCoachRecommendation = (
    starterIndex: number,
    benchIndex: number,
  ) => {
    if (isLockerLocked || subsUsed >= maxSubsAllowed) return;
    const outPlayer = state.starters[starterIndex];
    const inPlayer = state.bench[benchIndex];
    if (!outPlayer || !inPlayer || benchBlockedIdSet.has(inPlayer.id) || mySentOffIds.has(outPlayer.id)) return;
    const slotLabel = formationSlots[starterIndex]?.label ?? `#${starterIndex + 1}`;
    setPendingHtSubConfirm({
      from: { area: 'starter', index: starterIndex },
      to: { area: 'bench', index: benchIndex },
      outPlayer,
      inPlayer,
      slotLabel,
      slotSubPosition: formationSlots[starterIndex]?.subPosition ?? null,
    });
  };

  const handleHalftimeQuickBestXi = () => {
    if (isLockerLocked) return;
    setSwapPick(null);
    optimizeHalftimeStarters(selectedTactic);
    setHtNotice(
      `${formatFormationShort(state.formation)}에 맞춰 선발 11명의 자리를 다시 잡았습니다.`,
    );
  };

  const handleSlotClick = (area: 'starter' | 'bench', index: number) => {
    if (isLockerLocked) return;
    const clicked =
      area === 'starter' ? state.starters[index] : state.bench[index];
    if (!clicked) return;
    if (area === 'bench' && benchBlockedIdSet.has(clicked.id)) return;

    if (!swapPick) {
      setSwapPick({ area, index });
      return;
    }
    if (swapPick.area === area && swapPick.index === index) {
      setSwapPick(null);
      return;
    }
    performHalftimeSwap(swapPick, { area, index });
    setSwapPick(null);
  };

  const handleInstantFinish = () => {
    setHighlightActive(false);
    setBigChance(false);
    setLiveSubOpen(false);
    setPendingHtSubConfirm(null);
    // v12.55 the part of the half that was watched stays as the pitch played it
    if (
      liveResolveActive &&
      applyLiveHalfOutcome &&
      activeSimMetrics &&
      liveAppliedSessionRef.current !== simSessionKey
    ) {
      liveAppliedSessionRef.current = simSessionKey;
      applyLiveHalfOutcome(buildLiveHalfOutcome(watchedMinute, liveHalfEvents, activeSimMetrics));
    }
    // v15.7 a match finished early ends on its result window (it used to fall back to the season screen without a word)
    if (!override) {
      gameCtx.setBlockingModalFlags(
        halftime.competition === 'ucl' ? { uclSkipResultOpen: true } : { leagueQuickSkipOpen: true },
      );
    }
    if (phase === 'second_half') {
      setMinute(90);
      commitLiveMatch();
    } else {
      commitLiveMatch(selectedTactic);
    }
  };

  // v12.59.0 skipping to half-time keeps the watched part of the half as the pitch played it (its goals,
  // scorers and assists), exactly as an instant finish does - the rest of the half is the result engine's
  const handleSkipToHalftime = () => {
    setHighlightActive(false);
    setBigChance(false);
    if (
      liveResolveActive &&
      applyLiveHalfOutcome &&
      activeSimMetrics &&
      liveAppliedSessionRef.current !== simSessionKey
    ) {
      liveAppliedSessionRef.current = simSessionKey;
      applyLiveHalfOutcome(buildLiveHalfOutcome(watchedMinute, liveHalfEvents, activeSimMetrics));
    }
    setMinute(45);
    enterHalftimeLocker();
  };

  const handleStartSecondHalf = () => {
    setPendingHtSubConfirm(null);
    setHtNotice(null);
    startSecondHalfBroadcast({
      secondHalfTactic: selectedTactic,
      subPlayerIds: subbedInIds,
      firstHalfStarters: firstHalfStartersRef.current,
    });
    const scrollEl = broadcastScrollRef.current;
    if (scrollEl) scrollEl.scrollTop = 0;
  };

  const handleOpenLiveSub = () => {
    if (phase !== 'second_half' || isSecondHalfDone) return;
    setHighlightActive(false);
    setBigChance(false);
    setPendingLiveSubs([]);
    setLiveSubPick(null);
    setDraftStarters([...state.starters]);
    setDraftBench([...state.bench]);
    setLiveSubOpen(true);
  };

  // Disabled bench IDs inside the 2nd-half pause preview (already subbed off earlier OR in current draft queue)
  const draftDisabledBenchIds = new Set<string>(benchBlockedIdSet);
  for (const s of pendingLiveSubs) {
    draftDisabledBenchIds.add(s.outPlayerId);
  }

  const hasDraftLineupChanges =
    liveSubOpen &&
    draftStarters.some((p, idx) => p?.id !== state.starters[idx]?.id);

  const performDraftLiveSubSwap = (from: SlotRef, to: SlotRef) => {
    if (from.area === to.area && from.index === to.index) return;

    // 1) Starter <-> Starter free positional swap (zero substitution count used!)
    if (from.area === 'starter' && to.area === 'starter') {
      const pA = draftStarters[from.index];
      const pB = draftStarters[to.index];
      if (!pA || !pB || putsSentOffManInGoal(draftStarters, from.index, to.index)) return;
      const nextS = [...draftStarters];
      nextS[from.index] = pB;
      nextS[to.index] = pA;
      setDraftStarters(nextS);
      return;
    }

    // 2) Ignore bench <-> bench swaps
    if (from.area === 'bench' && to.area === 'bench') return;

    // 3) Starter <-> Bench substitution
    const starterIdx = from.area === 'starter' ? from.index : to.index;
    const benchIdx = from.area === 'bench' ? from.index : to.index;
    const outP = draftStarters[starterIdx];
    const inP = draftBench[benchIdx];
    if (!outP || !inP || mySentOffIds.has(outP.id)) return;
    if (draftDisabledBenchIds.has(inP.id)) return;
    if (pendingLiveSubs.length >= subsRemaining) return;
    // Prevent chaining a second bench sub onto a player just brought in during this same pause
    if (pendingLiveSubs.some((s) => s.inPlayerId === outP.id)) return;

    const nextS = [...draftStarters];
    const nextB = [...draftBench];
    nextS[starterIdx] = inP;
    nextB[benchIdx] = outP;
    setDraftStarters(nextS);
    setDraftBench(nextB);
    setPendingLiveSubs((prev) => [
      ...prev,
      {
        outPlayerId: outP.id,
        outPlayerName: outP.name,
        inPlayerId: inP.id,
        inPlayerName: inP.name,
        slotIndex: starterIdx,
      },
    ]);
  };

  const handleDraftSlotClick = (area: 'starter' | 'bench', index: number) => {
    const clicked =
      area === 'starter' ? draftStarters[index] : draftBench[index];
    if (!clicked) return;
    if (area === 'bench' && draftDisabledBenchIds.has(clicked.id)) return;

    if (!liveSubPick) {
      setLiveSubPick({ area, index });
      return;
    }
    if (liveSubPick.area === area && liveSubPick.index === index) {
      setLiveSubPick(null);
      return;
    }
    if (liveSubPick.area === 'bench' && area === 'bench') {
      // Clicking another bench player switches selection cleanly
      setLiveSubPick({ area, index });
      return;
    }
    // Starter <-> Starter OR Starter <-> Bench executes immediately in draft preview
    performDraftLiveSubSwap(liveSubPick, { area, index });
    setLiveSubPick(null);
  };

  const handleRemovePendingSub = (idxToRemove: number) => {
    const target = pendingLiveSubs[idxToRemove];
    if (!target) return;
    const nextS = [...draftStarters];
    const nextB = [...draftBench];
    const inIdx = nextS.findIndex((p) => p?.id === target.inPlayerId);
    const outIdx = nextB.findIndex((p) => p?.id === target.outPlayerId);
    if (inIdx >= 0 && outIdx >= 0) {
      const tmp = nextS[inIdx];
      nextS[inIdx] = nextB[outIdx];
      nextB[outIdx] = tmp;
    }
    setDraftStarters(nextS);
    setDraftBench(nextB);
    setPendingLiveSubs((prev) => prev.filter((_, i) => i !== idxToRemove));
    setLiveSubPick(null);
  };

  /** v12.88 the OVR the player has in that slot (with the off-position penalty), base OVR in brackets when it differs */
  const formatSlotOvr = (player: Player, slotSubPosition: SubPosition | null): string => {
    if (!slotSubPosition) return String(player.ovr);
    const fit = evaluatePositionFit(player, slotSubPosition, state.manager.traitId);
    return fit.effectiveOvr === player.ovr ? String(player.ovr) : `${fit.effectiveOvr} (${player.ovr})`;
  };

  const handleConfirmLiveSubs = () => {
    if (pendingLiveSubs.length === 0 && !hasDraftLineupChanges) {
      setLiveSubOpen(false);
      return;
    }
    const effectiveSubMinute =
      activeHighlightMinuteRef.current !== null
        ? Math.max(minute, activeHighlightMinuteRef.current)
        : minute;
    const newInIds = pendingLiveSubs.map((s) => s.inPlayerId);
    if (newInIds.length > 0) {
      setSubbedInIds((prev) => Array.from(new Set([...prev, ...newInIds])));
      setConfirmedSubRecords((prev) => [
        ...prev,
        ...pendingLiveSubs.map((s) => ({
          minute: effectiveSubMinute,
          outPlayerId: s.outPlayerId,
          outPlayerName: s.outPlayerName,
          inPlayerId: s.inPlayerId,
          inPlayerName: s.inPlayerName,
          slotIndex: s.slotIndex,
        })),
      ]);
    }

    applySecondHalfLiveSub({
      minute: effectiveSubMinute,
      subs: pendingLiveSubs.map((s) => ({
        outPlayerId: s.outPlayerId,
        inPlayerId: s.inPlayerId,
        starterIndex: s.slotIndex,
      })),
      nextStarters: draftStarters,
      nextBench: draftBench,
      firstHalfStarters: firstHalfStartersRef.current,
      halftimeSubIds: subbedInIds,
    });
    setPendingLiveSubs([]);
    setLiveSubPick(null);
    setLiveSubOpen(false);
  };

  // v12.59.0 the chemistry options the team's own chemistry is computed with (coach · FFP · adaptation)
  const userChemOptions = {
    userClubName: state.userClub.name,
    staffCoachId: override ? null : (state.season?.staffCoach?.hiredCoachId ?? null),
    ffpChemPenalty: override ? 0 : (gameCtx.state.season?.budgetState?.chemPenalty ?? 0),
    adaptationMatches: override ? undefined : gameCtx.state.season?.playerAdaptationMatches,
  };
  const draftChemistry = liveSubOpen
    ? calculateChemistry(
        state.formation,
        draftStarters,
        userActiveTactic,
        state.manager.traitId,
        undefined,
        userChemOptions,
      )
    : chemistry;
  // v12.59.0 the locker board rates the tactic being picked for the next half, not the one being left
  const lockerChemistry =
    isLockerPhase && !override && selectedTactic !== playedSegmentTactic
      ? calculateChemistry(
          state.formation,
          state.starters,
          selectedTactic,
          state.manager.traitId,
          undefined,
          userChemOptions,
        )
      : chemistry;

  const allStats = state.season?.allPlayerStats ?? {};
  const competitionTitle =
    halftime.competitionLabel || `${halftime.round}라운드`;
  const isTwoLegSecond =
    halftime.aggHomeBeforeMatch !== undefined &&
    halftime.aggAwayBeforeMatch !== undefined;
  const liveAggHome = (halftime.aggHomeBeforeMatch ?? 0) + liveHomeGoals;
  const liveAggAway = (halftime.aggAwayBeforeMatch ?? 0) + liveAwayGoals;

  const handleStartExtraTime = () => {
    setPendingHtSubConfirm(null);
    setHtNotice(null);
    startExtraTimeBroadcast({
      etTactic: selectedTactic,
      firstHalfStarters: firstHalfStartersRef.current,
      halftimeSubIds: subbedInIds,
    });
  };

  const handleStartEtSecondHalf = () => {
    setPendingHtSubConfirm(null);
    setHtNotice(null);
    startEtSecondHalfBroadcast({
      etTactic: selectedTactic,
      firstHalfStarters: firstHalfStartersRef.current,
      halftimeSubIds: subbedInIds,
    });
  };

  const pitchPhase: 'first_half' | 'halftime' | 'second_half' =
    phase === 'first_half'
      ? 'first_half'
      : isLockerPhase
        ? 'halftime'
        : 'second_half';

  const finalTheme = resolvePitchFinalTheme({
    competition: halftime.competition,
    competitionLabel: halftime.competitionLabel,
    explicitFinal: override?.isFinalMatch,
  });
  const isFinalShowcase = finalTheme !== 'none';
  // v14.0 my own cut lies on my own ground and on a neutral one; two friends' screens keep the same grass
  const mowOverride =
    !syncedPvpClock && (halftime.isUserHome || isNeutralVenueMatch(halftime)) ? mowPref : null;
  const activeSpotlight = !override ? (halftime.spotlightInfo ?? null) : null;
  const isSpotlightMandatoryLive2D = Boolean(activeSpotlight?.mandatoryLive2D);

  // Full 5-layer inputs for deterministic 2D tactical pitch simulation
  const myManagerOvr = override?.myManagerOvr ?? 86;
  const activePreMatchCounter =
    fullResult?.aiPreMatchCounter ?? halftime.aiPreMatchCounter ?? null;
  const preMatchCounterRevealed = Boolean(
    activePreMatchCounter &&
      (phase !== 'first_half' ||
        activePreMatchCounter.timing === 'kickoff' ||
        minute >= activePreMatchCounter.minute),
  );
  const rawHomeTacticLive = fullResult?.homeTactic ?? halftime.homeTactic;
  const rawAwayTacticLive = fullResult?.awayTactic ?? halftime.awayTactic;
  // When an elite opposing manager triggers a mid-1st-half twist, show & simulate the preview tactic until `counterMinute`
  const homeTacticLive: TacticId =
    !halftime.isUserHome &&
    activePreMatchCounter &&
    phase === 'first_half' &&
    !preMatchCounterRevealed
      ? activePreMatchCounter.originalTactic
      : rawHomeTacticLive;
  const awayTacticLive: TacticId =
    halftime.isUserHome &&
    activePreMatchCounter &&
    phase === 'first_half' &&
    !preMatchCounterRevealed
      ? activePreMatchCounter.originalTactic
      : rawAwayTacticLive;
  const aiAdjForPitch =
    phase !== 'first_half'
      ? (fullResult?.aiHalftimeAdjustment ?? halftime.aiHalftimeAdjustment ?? null)
      : null;
  const oppActiveStarters =
    aiAdjForPitch?.updatedStarters && aiAdjForPitch.updatedStarters.length >= 11
      ? aiAdjForPitch.updatedStarters.slice(0, 11)
      : oppRoster.slice(0, 11);

  const homeStartersForPitch: (Player | null)[] = internShallowList(
    'homeStarters',
    override?.homeStartersOverride ?? (halftime.isUserHome ? state.starters : oppActiveStarters),
  );
  const awayStartersForPitch: (Player | null)[] = internShallowList(
    'awayStarters',
    override?.awayStartersOverride ?? (halftime.isUserHome ? oppActiveStarters : state.starters),
  );

  // v10.3.0: Live Touchline Directives (Tempo 3-step switch + 1v1 Ace Man-Marking)
  const canUseTouchline =
    !isSpectator &&
    !isSecondHalfDone &&
    !(isLockerPhase && isLockerLocked) &&
    Boolean(applyLiveTouchlineDirectives);
  const myOnPitchStarters = (
    halftime.isUserHome ? homeStartersForPitch : awayStartersForPitch
  ).filter((p): p is Player => p !== null);
  const oppOnPitchStarters = (
    halftime.isUserHome ? awayStartersForPitch : homeStartersForPitch
  ).filter((p): p is Player => p !== null);

  const markableOppCandidates = [...oppOnPitchStarters]
    .filter((p) => p.position === 'FW' || p.position === 'MF')
    .sort((a, b) => b.ovr - a.ovr);

  const selectedDraftTarget =
    markableOppCandidates.find((p) => p.id === draftMarkTargetId) ??
    markableOppCandidates[0] ??
    null;

  const rankedMarkerCandidates = [...myOnPitchStarters]
    .filter((p) => p.position !== 'GK')
    .map((player) => ({
      player,
      suit: evaluateManMarkSuitability(player, selectedDraftTarget),
    }))
    .sort((a, b) => b.suit.score - a.suit.score || b.player.ovr - a.player.ovr);

  const userMarkerCandidates = rankedMarkerCandidates.map((x) => x.player);
  const selectedDraftMarkerEntry =
    rankedMarkerCandidates.find((x) => x.player.id === draftMarkMarkerId) ??
    rankedMarkerCandidates[0] ??
    null;

  const activeManMark = currentTouchline.manMark ?? null;
  const activeMarkTarget = activeManMark
    ? oppOnPitchStarters.find((p) => p.id === activeManMark.targetPlayerId) ??
      null
    : null;
  const activeMarkMarker = activeManMark
    ? myOnPitchStarters.find((p) => p.id === activeManMark.markerPlayerId) ??
      null
    : null;

  const getEffectiveDirectiveMinute = () =>
    activeHighlightMinuteRef.current !== null
      ? Math.max(minute, activeHighlightMinuteRef.current)
      : minute;

  const handleSetTouchlineTempo = (nextTempo: LiveTempoMode) => {
    if (!canUseTouchline || !applyLiveTouchlineDirectives) return;
    if (currentTouchline.tempo === nextTempo) return;
    applyLiveTouchlineDirectives({
      minute: getEffectiveDirectiveMinute(),
      directives: {
        ...currentTouchline,
        tempo: nextTempo,
        manMark: currentTouchline.manMark ?? null,
        focus: currentTouchline.focus ?? null,
      },
      firstHalfStarters: firstHalfStartersRef.current,
      halftimeSubIds: subbedInIds,
      liveMoraleAverage: liveMoraleAvg,
    });
  };

  const handleOpenManMarkPicker = () => {
    if (!canUseTouchline) return;
    if (manMarkPickerOpen) {
      setManMarkPickerOpen(false);
      return;
    }
    const initTarget = activeMarkTarget ?? markableOppCandidates[0] ?? null;
    setDraftMarkTargetId(initTarget?.id ?? '');
    const bestInitialMarker =
      activeMarkMarker ??
      [...myOnPitchStarters]
        .filter((p) => p.position !== 'GK')
        .sort(
          (a, b) =>
            evaluateManMarkSuitability(b, initTarget).score -
            evaluateManMarkSuitability(a, initTarget).score,
        )[0] ??
      null;
    setDraftMarkMarkerId(bestInitialMarker?.id ?? '');
    setManMarkPickerOpen(true);
  };

  const handleConfirmManMark = () => {
    if (!canUseTouchline || !applyLiveTouchlineDirectives) return;
    if (!draftMarkTargetId || !draftMarkMarkerId) return;
    const tPlayer = markableOppCandidates.find((p) => p.id === draftMarkTargetId);
    const mPlayer = userMarkerCandidates.find((p) => p.id === draftMarkMarkerId);
    if (!tPlayer || !mPlayer) return;
    applyLiveTouchlineDirectives({
      minute: getEffectiveDirectiveMinute(),
      directives: {
        ...currentTouchline,
        tempo: currentTouchline.tempo,
        manMark: {
          markerPlayerId: mPlayer.id,
          markerPlayerName: mPlayer.name,
          targetPlayerId: tPlayer.id,
          targetPlayerName: tPlayer.name,
        },
        focus: currentTouchline.focus ?? null,
      },
      firstHalfStarters: firstHalfStartersRef.current,
      halftimeSubIds: subbedInIds,
      liveMoraleAverage: liveMoraleAvg,
    });
    setManMarkPickerOpen(false);
  };

  const handleClearManMark = () => {
    if (!canUseTouchline || !applyLiveTouchlineDirectives) return;
    applyLiveTouchlineDirectives({
      minute: getEffectiveDirectiveMinute(),
      directives: {
        ...currentTouchline,
        tempo: currentTouchline.tempo,
        manMark: null,
        focus: currentTouchline.focus ?? null,
      },
      firstHalfStarters: firstHalfStartersRef.current,
      halftimeSubIds: subbedInIds,
      liveMoraleAverage: liveMoraleAvg,
    });
    setManMarkPickerOpen(false);
  };

  // v12.60.0 one-click live focus (one at a time; the same chip again clears it)
  const activeFocus: LiveFocusId | null = currentTouchline.focus ?? null;
  const focusDir: 1 | -1 = halftime.isUserHome ? 1 : -1;
  const handleSetLiveFocus = (next: LiveFocusId) => {
    if (!canUseTouchline || !applyLiveTouchlineDirectives) return;
    applyLiveTouchlineDirectives({
      minute: getEffectiveDirectiveMinute(),
      directives: {
        ...currentTouchline,
        tempo: currentTouchline.tempo,
        manMark: currentTouchline.manMark ?? null,
        focus: activeFocus === next ? null : next,
      },
      firstHalfStarters: firstHalfStartersRef.current,
      halftimeSubIds: subbedInIds,
      liveMoraleAverage: liveMoraleAvg,
    });
  };

  // v12.77 mini tactics tab: orders (tempo · mark · focus) and roles, inline under the pitch
  const isLivePlayPhase =
    phase === 'first_half' ||
    phase === 'second_half' ||
    phase === 'extra_time' ||
    phase === 'extra_time_2';
  const showMiniRoleTab = isLivePlayPhase && canEditPlayerTactics;
  const liveOrderStatus = override?.liveOrderStatus ?? null;
  const pendingLiveOrder = liveOrderStatus?.pending ?? null;
  const latestPlayedLiveOrder =
    liveOrderStatus?.log.filter((l) => l.minute <= minute).slice(-1)[0] ?? null;
  const myIndividualRoles = soloPlayerTactics?.individualRoles ?? [];
  const handleQuickAssignRole = (playerId: string, roleId: PlayerRoleId | null) => {
    editPlayerTactics({ kind: 'role', playerId, roleId });
    // the rest of the half is played with the new roles (solo: the record follows; PvP: a live order)
    if (canUseTouchline && applyLiveTouchlineDirectives && isLivePlayPhase) {
      applyLiveTouchlineDirectives({
        minute: getEffectiveDirectiveMinute(),
        directives: {
          ...currentTouchline,
          tempo: currentTouchline.tempo,
          manMark: currentTouchline.manMark ?? null,
          focus: currentTouchline.focus ?? null,
        },
        firstHalfStarters: firstHalfStartersRef.current,
        halftimeSubIds: subbedInIds,
        liveMoraleAverage: liveMoraleAvg,
        roleChange: { playerId, roleId },
        roleChangeNote: (() => {
          const name = state.starters.find((p) => p?.id === playerId)?.name;
          if (!name) return undefined;
          return roleId ? `${name} ${PLAYER_ROLE_DEFINITIONS[roleId].shortName}` : `${name} 역할 해제`;
        })(),
      });
    }
  };

  // v12.78 encouragement (solo: the order rides the touchline directives, resim + hot sync like the others)
  const myEncouragements = currentTouchline.encouragements ?? [];
  const canEncourageUi = hasSoloControls && canUseTouchline && isLivePlayPhase && !isSecondHalfDone;
  const encourageAvail = resolveEncouragementAvailability(myEncouragements, minute);
  const activeTeamOrder = resolveActiveTeamOrder(myEncouragements, minute);
  const activeTeamOrderLeft = activeTeamOrder
    ? Math.max(0, activeTeamOrder.minute + ENCOURAGE_EFFECT_MINUTES - minute)
    : 0;
  const handleEncourage = (kind: LiveEncouragementKind, playerId?: string) => {
    if (!canEncourageUi || !applyLiveTouchlineDirectives) return;
    const atMinute = getEffectiveDirectiveMinute();
    if (!canEncourage(myEncouragements, atMinute, kind)) return;
    const nextEncouragements: LiveEncouragementRecord[] = [
      ...myEncouragements,
      playerId ? { kind, minute: atMinute, playerId } : { kind, minute: atMinute },
    ];
    const nextMorale = computeLiveMorale({
      events: visibleEvents,
      userTeamId: myTeamId,
      playerIds: myOnPitchIds,
      keeperId: myKeeperId,
      minute: atMinute,
      encouragements: nextEncouragements,
      command: myCommandProfile,
    });
    applyLiveTouchlineDirectives({
      minute: atMinute,
      directives: {
        ...currentTouchline,
        tempo: currentTouchline.tempo,
        manMark: currentTouchline.manMark ?? null,
        focus: currentTouchline.focus ?? null,
        encouragements: nextEncouragements,
      },
      firstHalfStarters: firstHalfStartersRef.current,
      halftimeSubIds: subbedInIds,
      liveMoraleAverage: averageLiveMorale(nextMorale, myOnPitchIds),
    });
    // v12.84 the tap is answered at once: a pulse on the pitch, the button's flash and its own sound
    const pickedName = playerId
      ? ([...state.starters, ...state.bench].find((p) => p?.id === playerId)?.name ?? null)
      : null;
    const label = pickedName ? `${pickedName} 격려` : ENCOURAGEMENT_ORDERS[kind].label;
    const at = performance.now();
    setEncourageCue((prev) => ({ seq: (prev?.seq ?? 0) + 1, kind, isHome: halftime.isUserHome, playerId, label, at }));
    pitchMatchSfx.playStinger(ENCOURAGE_SFX[kind]);
  };

  // v12.78 the strip: a tap opens the player's quick panel (auto-pause), a second tap subs / encourages
  // v12.79 extra time too (solo): the rest of that extra-time half is re-played with the change
  const canQuickSub =
    (phase === 'second_half' ||
      (!override && (phase === 'extra_time' || phase === 'extra_time_2') && !halfCompleted)) &&
    !isSecondHalfDone &&
    !override?.disableLiveSub &&
    !isSpectator &&
    subsRemaining > 0 &&
    !liveSubOpen;
  const stripInteractive = (canQuickSub || canEncourageUi) && !liveSubOpen;
  const quickRow =
    stripInteractive && quickPick && quickPick.phase === phase
      ? (starterStaminaRows.find((r) => r.player?.id === quickPick.playerId) ?? null)
      : null;
  const quickOpen = Boolean(quickRow?.player);
  const handlePickStripCard = (playerId: string) => {
    if (!stripInteractive || !phase) return;
    pitchHudSlot?.exit();
    setQuickPick((prev) => (prev?.playerId === playerId && prev.phase === phase ? null : { playerId, phase }));
  };
  const performQuickSub = (slotIndex: number, inPlayer: Player) => {
    if (!canQuickSub) return;
    const outP = state.starters[slotIndex];
    const benchIdx = state.bench.findIndex((p) => p?.id === inPlayer.id);
    if (!outP || benchIdx < 0 || benchBlockedIdSet.has(inPlayer.id) || mySentOffIds.has(outP.id)) return;
    const atMinute = getEffectiveDirectiveMinute();
    const nextStarters = [...state.starters];
    const nextBench = [...state.bench];
    nextStarters[slotIndex] = inPlayer;
    nextBench[benchIdx] = outP;
    setSubbedInIds((prev) => Array.from(new Set([...prev, inPlayer.id])));
    setConfirmedSubRecords((prev) => [
      ...prev,
      {
        minute: atMinute,
        outPlayerId: outP.id,
        outPlayerName: outP.name,
        inPlayerId: inPlayer.id,
        inPlayerName: inPlayer.name,
        slotIndex,
      },
    ]);
    applySecondHalfLiveSub({
      minute: atMinute,
      subs: [{ outPlayerId: outP.id, inPlayerId: inPlayer.id, starterIndex: slotIndex }],
      nextStarters,
      nextBench,
      firstHalfStarters: firstHalfStartersRef.current,
      halftimeSubIds: subbedInIds,
    });
    setQuickPick(null);
  };

  // v12.78 the assistant: one idea at a time between 62' and 82' (never a pause)
  const advisorMemoNow =
    advisorMemo && advisorMemo.fixtureId === halftime.fixtureId
      ? advisorMemo
      : { fixtureId: halftime.fixtureId, lastMinute: null, protectedIds: [] as string[] };
  const advisorIdea =
    canQuickSub && !quickOpen
      ? resolveAssistantIdea({
          minute,
          starters: starterStaminaRows.flatMap((r) =>
            r.player && !mySentOffIds.has(r.player.id)
              ? [
                  {
                    player: r.player,
                    slotIndex: r.index,
                    subPosition: r.subPosition,
                    staminaPct: r.staminaPct,
                    rating: liveRatings[r.player.id] ?? 6.3,
                    morale: liveMorale[r.player.id] ?? 0,
                    booked: liveBookedIds.has(r.player.id),
                  },
                ]
              : [],
          ),
          bench: benchOptionsAll,
          subsRemaining,
          goalDiff: myGoalsLive - oppGoalsLive,
          staminaFlagPct: resolveAssistantStaminaFlag(myCommandProfile),
          lastIdeaMinute: advisorMemoNow.lastMinute,
          protectedIds: new Set(advisorMemoNow.protectedIds),
          managerTraitId: state.manager.traitId,
        })
      : null;
  const handleApplyAdvisorIdea = () => {
    if (!advisorIdea) return;
    setAdvisorMemo({ ...advisorMemoNow, lastMinute: minute });
    performQuickSub(advisorIdea.slotIndex, advisorIdea.inPlayer);
  };
  const handleDismissAdvisorIdea = () => {
    if (!advisorIdea) return;
    setAdvisorMemo({
      ...advisorMemoNow,
      lastMinute: minute,
      protectedIds: Array.from(new Set([...advisorMemoNow.protectedIds, advisorIdea.outPlayer.id])),
    });
  };

  // v12.78 the 75' stop: the broadcast holds at 75' once per match (the manager's own setting)
  const canUsePause75 = lockedSpeed === undefined && !isSpectator && !override?.disableLiveSub;
  const pause75Holding =
    canUsePause75 &&
    pause75Enabled &&
    phase === 'second_half' &&
    !isSecondHalfDone &&
    minute >= PAUSE75_MINUTE &&
    pause75ReleasedFixture !== halftime.fixtureId &&
    !liveSubOpen;
  const togglePause75 = () => {
    const next = !pause75Enabled;
    writePause75Pref(next);
    setPause75Enabled(next);
    // turning it on after 75' does not stop this match
    if (next && phase === 'second_half' && minute >= PAUSE75_MINUTE) setPause75ReleasedFixture(halftime.fixtureId);
  };
  const releasePause75 = () => setPause75ReleasedFixture(halftime.fixtureId);

  // v12.78 manager moments in the commentary (my orders as they landed; display only; v12.79.1 without the
  // grade tag - it never changes within a match and the 감독·효과 tab shows it)
  const managerMoments: { minute: number; text: string }[] = [];
  if (hasSoloControls) {
    const nameOf = (id: string | null | undefined) =>
      id ? ([...state.starters, ...state.bench].find((p) => p?.id === id)?.name ?? null) : null;
    for (const r of myEncouragements) {
      if (r.minute > minute) continue;
      const who = r.kind === 'player' ? nameOf(r.playerId) : null;
      managerMoments.push({
        minute: r.minute,
        text: who ? `${who} 개인 격려` : ENCOURAGEMENT_ORDERS[r.kind].label,
      });
    }
    let prevTempo: LiveTempoMode = 'balanced';
    for (const seg of activeTouchlineTimeline ?? []) {
      if (seg.fromMinute <= minute && seg.tempo !== prevTempo && seg.tempo !== 'balanced') {
        managerMoments.push({
          minute: seg.fromMinute,
          text: seg.tempo === 'park' ? '잠그기' : '총공세',
        });
      }
      prevTempo = seg.tempo;
    }
    // v12.79 the moment an order paid off (display only, read from the visible events)
    const myGoals = visibleEvents.filter((e) => e.type === 'goal' && e.teamId === myTeamId && !e.isOwnGoal);
    const oppGoalIn = (from: number, to: number) =>
      visibleEvents.some((e) => e.type === 'goal' && e.teamId !== myTeamId && e.minute > from && e.minute <= to);
    const landedGoal = (from: number, span: number) =>
      myGoals.find((g) => g.minute > from && g.minute <= from + span) ?? null;
    // one goal is credited to one call (the most specific: the joker who scored or set it up, then the push,
    // then the encouragement), so a goal never stacks several lines in the feed
    const credited = new Set<MatchEvent>();
    const mySubIns = visibleEvents.filter((e) => e.type === 'sub' && e.teamId === myTeamId && e.subInName);
    for (const sub of mySubIns) {
      const g = myGoals.find(
        (x) =>
          !credited.has(x) &&
          x.minute > sub.minute &&
          (x.scorerName === sub.subInName || x.assistName === sub.subInName),
      );
      if (g) {
        credited.add(g);
        managerMoments.push({
          minute: g.minute,
          text: `조커 적중 · ${sub.subInName} ${g.scorerName === sub.subInName ? '득점' : '도움'}`,
        });
      }
    }
    const segs = activeTouchlineTimeline ?? [];
    segs.forEach((seg, i) => {
      if (seg.fromMinute > minute || seg.tempo === 'balanced') return;
      if (i > 0 && segs[i - 1].tempo === seg.tempo) return;
      const until = segs.slice(i + 1).find((x) => x.tempo !== seg.tempo)?.fromMinute ?? Infinity;
      if (seg.tempo === 'all_out') {
        const g = landedGoal(seg.fromMinute, 15);
        if (g && g.minute <= until && !credited.has(g)) {
          credited.add(g);
          managerMoments.push({ minute: g.minute, text: `총공세 적중 · ${g.minute - seg.fromMinute}분 만에 득점` });
        }
      } else if (seg.tempo === 'park') {
        const held = seg.fromMinute + 15;
        if (held <= minute && held <= until && !oppGoalIn(seg.fromMinute, held)) {
          managerMoments.push({ minute: held, text: '잠그기 성공 · 15분 무실점' });
        }
      }
    });
    for (const r of myEncouragements) {
      if (r.minute > minute) continue;
      const g = landedGoal(r.minute, ENCOURAGE_EFFECT_MINUTES);
      if (g && !credited.has(g)) {
        credited.add(g);
        managerMoments.push({ minute: g.minute, text: `격려 적중 · ${g.minute - r.minute}분 만에 득점` });
      }
    }
  }
  type CommentaryItem = { kind: 'event'; ev: MatchEvent } | { kind: 'moment'; minute: number; text: string };
  const commentaryItems: CommentaryItem[] = [
    ...visibleEvents.map((ev, i) => ({ item: { kind: 'event' as const, ev }, minute: ev.minute, order: i })),
    ...managerMoments.map((m, i) => ({
      item: { kind: 'moment' as const, minute: m.minute, text: m.text },
      minute: m.minute,
      order: visibleEvents.length + i,
    })),
  ]
    .sort((a, b) => a.minute - b.minute || a.order - b.order)
    .map((x) => x.item);

  // v12.83 the touchline console: tempo on top, then 지시 · 격려 · 마크 · 역할 as tabs with one panel at
  // a time. Under the pitch on phones, beside it from 1024px, docked under the pitch in fullscreen.
  const consoleTabs: { id: LiveConsoleTab; label: string; badge?: ReactNode; buttonId: string }[] = [
    { id: 'orders', label: '지시', buttonId: 'live-console-tab-orders' },
    ...(canEncourageUi
      ? [
          {
            id: 'encourage' as const,
            label: '격려',
            buttonId: 'live-console-tab-encourage',
            badge: (
              <span className="font-mono text-[11px] tabular-nums text-slate-500">
                {encourageAvail.teamLeft}/{TEAM_ENCOURAGE_MAX}
              </span>
            ),
          },
        ]
      : []),
    {
      id: 'mark',
      label: '마크',
      buttonId: 'live-console-tab-mark',
      badge:
        activeMarkTarget && activeMarkMarker ? (
          <span aria-label="마크 중" className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300" />
        ) : undefined,
    },
    ...(showMiniRoleTab
      ? [
          {
            id: 'roles' as const,
            label: '역할',
            buttonId: 'live-console-tab-roles',
            badge: (
              <span className="font-mono text-[11px] tabular-nums text-sky-300">
                {myIndividualRoles.length}/{MAX_INDIVIDUAL_ROLES}
              </span>
            ),
          },
        ]
      : []),
  ];
  const activeConsoleTab: LiveConsoleTab = consoleTabs.some((t) => t.id === consoleView.tab)
    ? consoleView.tab
    : 'orders';
  const selectConsoleTab = (next: LiveConsoleTab) => {
    if (next !== 'mark' && manMarkPickerOpen) setManMarkPickerOpen(false);
    setConsoleView((prev) => {
      if (prev.tab === next) return prev;
      const from = LIVE_CONSOLE_TAB_ORDER.indexOf(prev.tab);
      const to = LIVE_CONSOLE_TAB_ORDER.indexOf(next);
      return { tab: next, dir: to > from ? 'right' : 'left' };
    });
  };
  // fullscreen dock: the active tab again folds the panel away, another tab opens it on that tab
  const handleDockTab = (next: LiveConsoleTab) => {
    if (dockPanelOpen && next === activeConsoleTab) {
      setDockPanelOpen(false);
      if (manMarkPickerOpen) setManMarkPickerOpen(false);
      return;
    }
    selectConsoleTab(next);
    setDockPanelOpen(true);
  };
  const quickRefSection: QuickRefSection =
    activeConsoleTab === 'orders' ? 'focus' : activeConsoleTab === 'encourage' ? 'encourage' : 'mark';
  const quickRefActiveIds = [
    currentTouchline.tempo,
    ...(activeFocus ? [activeFocus] : []),
    ...(activeMarkTarget && activeMarkMarker ? ['mark'] : []),
  ];
  const tempoTone = currentTouchline.tempo === 'park' ? 'sky' : currentTouchline.tempo === 'all_out' ? 'rose' : 'neutral';
  const tempoItems = [
    {
      id: 'park' as LiveTempoMode,
      label: '잠그기',
      icon: <Lock className="h-3 w-3 shrink-0" />,
      title: '라인을 내려 리드를 지킵니다',
      buttonId: 'live-tempo-park',
    },
    {
      id: 'balanced' as LiveTempoMode,
      label: '균형',
      icon: <Scale className="h-3 w-3 shrink-0" />,
      title: '기본 전술 템포',
      buttonId: 'live-tempo-balanced',
    },
    {
      id: 'all_out' as LiveTempoMode,
      label: '총공세',
      icon: <Flame className="h-3 w-3 shrink-0" />,
      title: '수비 숫자를 줄이고 몰아칩니다',
      buttonId: 'live-tempo-all_out',
    },
  ];

  const renderTouchlineConsole = (placement: ConsolePlacement): ReactNode => {
    if (!canUseTouchline) return null;
    const isDock = placement === 'dock';
    const narrow = placement === 'side';

    const statusChip = pendingLiveOrder ? (
      <span className="hud-chip min-w-0 truncate border-sky-400/40 bg-sky-500/10 text-sky-200" aria-live="polite">
        {pendingLiveOrder.atMinute !== null
          ? `${pendingLiveOrder.atMinute}' 적용`
          : (pendingLiveOrder.note ?? '다음 휴식 때 적용')}{' '}
        · {pendingLiveOrder.label}
      </span>
    ) : latestPlayedLiveOrder ? (
      <span
        className={`hud-chip min-w-0 truncate ${
          latestPlayedLiveOrder.mine
            ? 'border-line-strong text-slate-300'
            : 'border-amber-400/40 bg-amber-500/10 text-amber-200'
        }`}
        aria-live="polite"
      >
        {latestPlayedLiveOrder.minute}' {latestPlayedLiveOrder.mine ? '내 지시' : '상대'} · {latestPlayedLiveOrder.label}
      </span>
    ) : null;

    const tempoControl = (
      <SegmentedTabs
        items={tempoItems}
        value={currentTouchline.tempo}
        onChange={handleSetTouchlineTempo}
        ariaLabel="템포"
        size="sm"
        tone={tempoTone}
        semantics="toggle"
        className={isDock ? 'min-w-0 flex-1 sm:w-[13.5rem] sm:flex-none' : 'min-w-0 flex-1'}
      />
    );

    const quickRefButton = (
      <button
        type="button"
        onClick={() => setQuickRefOpen(true)}
        aria-label="터치라인 빠른 참고"
        title="빠른 참고"
        className="inline-flex h-9 w-9 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-md border border-line-strong bg-panel text-slate-400 transition-colors duration-150 hover:border-emerald-400/45 hover:text-emerald-200 cursor-pointer"
      >
        <CircleHelp className="h-3.5 w-3.5" />
      </button>
    );

    const ordersPanel = (
      <div
        className="grid grid-cols-5 gap-1"
        role="group"
        aria-label="경기 중 지시"
      >
        {LIVE_FOCUS_UI.map((opt) => {
          const isActive = activeFocus === opt.id;
          return (
            <button
              key={opt.id}
              id={`live-focus-${opt.id}`}
              type="button"
              title={opt.title}
              aria-pressed={isActive}
              onClick={() => handleSetLiveFocus(opt.id)}
              className={`flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-md border px-0.5 py-1 transition-colors duration-150 cursor-pointer ${
                isActive
                  ? 'border-emerald-400/60 bg-emerald-500/10 text-emerald-200'
                  : 'border-line bg-panel text-slate-400 hover:border-line-strong hover:text-slate-200'
              }`}
            >
              <LiveFocusGlyph focus={opt.id} dir={focusDir} />
              <span className="max-w-full truncate text-[11px] font-bold leading-none">{opt.label}</span>
            </button>
          );
        })}
      </div>
    );

    const encouragePanel = (
      <div className="flex items-center gap-1.5">
        <div className="grid min-w-0 flex-1 grid-cols-3 gap-1" role="group" aria-label="팀 격려">
          {TEAM_ENCOURAGE_KINDS.map((kind) => {
            const meta = ENCOURAGEMENT_ORDERS[kind];
            const isActive = activeTeamOrder?.kind === kind;
            const ready = encourageAvail.teamLeft > 0 && encourageAvail.teamCooldown === 0;
            return (
              <button
                key={kind}
                id={`live-encourage-${kind}`}
                type="button"
                disabled={!ready}
                aria-pressed={isActive}
                title={`${describeEncouragementOrder(kind)} · ${ENCOURAGE_EFFECT_MINUTES}분`}
                onClick={() => handleEncourage(kind)}
                className={`relative min-h-9 min-w-0 overflow-hidden truncate rounded-md border px-1 text-[11px] font-bold whitespace-nowrap transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed ${
                  isActive
                    ? ENCOURAGE_ACTIVE_CLASS[kind]
                    : ready
                      ? 'border-line bg-panel text-slate-300 hover:border-line-strong hover:text-slate-100'
                      : 'border-line bg-panel text-slate-600'
                }`}
              >
                {meta.label}
                {encourageCue && encourageCue.kind === kind && (
                  <span
                    key={encourageCue.seq}
                    aria-hidden
                    className={`enc-ack pointer-events-none absolute inset-0 ${ENCOURAGE_ACK_CLASS[kind]}`}
                  />
                )}
              </button>
            );
          })}
        </div>
        <span
          className="w-10 shrink-0 text-right text-[11px] font-bold tabular-nums text-slate-500"
          title={`팀 격려 ${TEAM_ENCOURAGE_MAX}회 · ${TEAM_ENCOURAGE_COOLDOWN_MIN}분 간격`}
        >
          {activeTeamOrder ? (
            <span
              className={
                activeTeamOrder.kind === 'demand'
                  ? 'text-amber-300'
                  : activeTeamOrder.kind === 'calm'
                    ? 'text-sky-300'
                    : 'text-emerald-300'
              }
            >
              {activeTeamOrderLeft}'
            </span>
          ) : encourageAvail.teamLeft > 0 && encourageAvail.teamCooldown > 0 ? (
            `${encourageAvail.teamCooldown}'`
          ) : (
            `${encourageAvail.teamLeft}/${TEAM_ENCOURAGE_MAX}`
          )}
        </span>
      </div>
    );

    const markActive = Boolean(activeMarkTarget && activeMarkMarker);
    const markPanel = manMarkPickerOpen ? (
      <div className="space-y-2.5">
          {/* Row 1: Opponent Target Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <label className="flex items-center gap-2 flex-1 min-w-[200px]">
              <span className="text-[11px] font-extrabold text-rose-300 whitespace-nowrap">
                막을 선수
              </span>
              <select
                value={draftMarkTargetId}
                onChange={(e) => setDraftMarkTargetId(e.target.value)}
                className="min-h-9 flex-1 min-w-0 rounded-md border border-line-strong bg-panel px-2.5 py-1.5 text-[11px] font-semibold text-slate-100"
              >
                {markableOppCandidates.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.mainPositions[0] ?? p.position} · OVR {p.ovr} · 공격 {p.att})
                  </option>
                ))}
              </select>
            </label>
            {selectedDraftMarkerEntry && selectedDraftTarget && (
              <div className="flex items-center gap-1.5 whitespace-nowrap text-[11px] tabular-nums">
                <span className="text-slate-400">예상 효과</span>
                <strong className="text-emerald-300">
                  기회 -{selectedDraftMarkerEntry.suit.estimatedTargetSuppressionPct}%
                </strong>
                <span className="text-slate-600">·</span>
                <strong className="text-sky-300">
                  상대 xG -{selectedDraftMarkerEntry.suit.estimatedOppXgSuppress.toFixed(2)}
                </strong>
              </div>
            )}
          </div>

          {/* Row 2: Ranked Marker Candidates with Suitability Badges (DEF / PAC / PHY / STA) */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-extrabold text-emerald-300">
                맡길 선수 · 적합도 순
              </span>
              <span className="text-slate-500">★ 최적 · ✓ 추천</span>
            </div>
            <div className={`grid grid-cols-1 gap-1.5 max-h-40 overflow-y-auto pr-0.5 ${narrow ? '' : 'sm:grid-cols-2'}`}>
              {rankedMarkerCandidates.map(({ player, suit }) => {
                const isSelected = player.id === draftMarkMarkerId;
                const tierBadgeCls =
                  suit.tier === 'optimal'
                    ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-200'
                    : suit.tier === 'good'
                      ? 'border-sky-400/45 bg-sky-500/15 text-sky-200'
                      : suit.tier === 'fair'
                        ? 'border-line text-slate-400'
                        : 'border-rose-500/35 bg-rose-500/10 text-rose-300';
                return (
                  <button
                    key={player.id}
                    type="button"
                    onClick={() => setDraftMarkMarkerId(player.id)}
                    className={`flex items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-left transition-colors duration-150 cursor-pointer ${
                      isSelected
                        ? 'border-amber-400/70 bg-amber-500/12'
                        : 'border-line bg-panel hover:border-line-strong'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex min-w-0 items-center gap-1">
                        <span className="text-[11px] font-bold text-white truncate">
                          {player.name}
                        </span>
                        <span className="rounded bg-slate-400/10 px-1 py-px text-[11px] font-bold text-slate-300 shrink-0">
                          {player.mainPositions[0] ?? player.position}
                        </span>
                        {(suit.tier === 'optimal' || suit.tier === 'good') && (
                          <span
                            className={`rounded border px-1 py-px text-[11px] font-black whitespace-nowrap shrink-0 ${tierBadgeCls}`}
                          >
                            {suit.tier === 'optimal' ? '★ 최적' : '✓ 추천'}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums text-slate-400">
                        <span>
                          수비 <strong className="text-slate-200">{suit.defStat}</strong>
                        </span>
                        <span>
                          속도 <strong className="text-slate-200">{suit.pacStat}</strong>
                        </span>
                        <span>
                          피지컬 <strong className="text-slate-200">{suit.phyStat}</strong>
                        </span>
                        <span>
                          스태미나 <strong className="text-slate-200">{suit.staminaStat}</strong>
                        </span>
                        {suit.reasons.some((r) => r === '볼위너' || r === '스토퍼') && (
                          <span className="text-emerald-300 font-bold">
                            · {suit.reasons.find((r) => r === '볼위너' || r === '스토퍼')}
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded border px-1.5 py-0.5 text-[11px] font-black tabular-nums ${tierBadgeCls}`}
                    >
                      {suit.score}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-line text-[11px]">
            <span className="text-slate-500 tabular-nums">
              맡은 선수 체력 소모 +{Math.round((MAN_MARK_STAMINA_MULT - 1) * 100)}%
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setManMarkPickerOpen(false)}
                className="btn-ghost min-h-9 px-3 text-[11px]"
              >
                취소
              </button>
              {activeManMark && (
                <button
                  type="button"
                  onClick={handleClearManMark}
                  className="btn-ghost min-h-9 px-3 text-[11px]"
                >
                  해제
                </button>
              )}
              <button
                type="button"
                onClick={handleConfirmManMark}
                className="btn-ghost min-h-9 border-amber-400/60 px-3 text-[11px] text-amber-200 hover:bg-amber-500/10"
              >
                전담 마크 적용
              </button>
            </div>
          </div>
        </div>
    ) : (
      <div className="flex min-w-0 items-center gap-1.5">
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${
            markActive ? 'border-amber-400/50 bg-amber-500/10 text-amber-200' : 'border-line bg-panel text-slate-500'
          }`}
        >
          <Target className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          {markActive && activeMarkMarker && activeMarkTarget ? (
            <>
              <div className="truncate text-[11.5px] font-bold text-amber-100">
                {activeMarkMarker.name} → {activeMarkTarget.name}
              </div>
              <div className="text-[11px] text-slate-500">전담 마크 중</div>
            </>
          ) : (
            <div className="truncate text-[11px] font-semibold text-slate-400">상대 에이스 전담 마크</div>
          )}
        </div>
        {markActive && (
          <button type="button" onClick={handleClearManMark} className="btn-ghost min-h-9 sm:min-h-8 shrink-0 px-2.5 text-[11px]">
            해제
          </button>
        )}
        <button
          type="button"
          id="live-mark-open-btn"
          onClick={handleOpenManMarkPicker}
          className="btn-ghost min-h-9 sm:min-h-8 shrink-0 border-amber-400/55 px-2.5 text-[11px] text-amber-200 hover:bg-amber-500/10"
        >
          {markActive ? '변경' : '에이스 마크'}
        </button>
      </div>
    );

    const rolesPanel = (
      <LiveRoleQuickPanel
        starters={state.starters}
        formation={state.formation}
        managerTraitId={state.manager.traitId}
        individualRoles={myIndividualRoles}
        onAssignRole={handleQuickAssignRole}
      />
    );

    const panel =
      activeConsoleTab === 'encourage'
        ? encouragePanel
        : activeConsoleTab === 'mark'
          ? markPanel
          : activeConsoleTab === 'roles'
            ? rolesPanel
            : ordersPanel;

    const quickRef = (
      <LiveTouchlineQuickRef
        open={quickRefOpen}
        onClose={() => setQuickRefOpen(false)}
        initialSection={quickRefSection}
        dir={focusDir}
        activeIds={quickRefActiveIds}
        zClass={isDock ? 'z-[98]' : 'z-[70]'}
      />
    );

    if (isDock) {
      const canDockSub = phase === 'second_half' && !isSecondHalfDone && !override?.disableLiveSub;
      return (
        <div id="live-console-dock">
          {dockPanelOpen && (
            <div
              className="pop-in absolute inset-x-0 bottom-full border-t border-line bg-[#0a1222] px-2.5 pb-2 pt-2 sm:px-3"
              style={{ '--pop-origin': '50% 100%' } as CSSProperties}
            >
              <div className="mx-auto max-h-[46dvh] max-w-3xl overflow-y-auto overscroll-contain">
                <div key={activeConsoleTab} className={TAB_SLIDE_CLASS[consoleView.dir]}>
                  {panel}
                </div>
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1.5 px-2 py-1.5 sm:flex-nowrap sm:px-3">
            <div className="flex w-full min-w-0 items-center gap-1.5 sm:w-auto">
              {tempoControl}
              <div className="sm:hidden">{quickRefButton}</div>
            </div>
            <div
              className="grid w-full auto-cols-fr grid-flow-col gap-1 sm:flex sm:w-auto sm:shrink-0 sm:items-center"
              role="group"
              aria-label="터치라인 메뉴"
            >
              {consoleTabs.map((t) => {
                const on = dockPanelOpen && activeConsoleTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-expanded={on}
                    onClick={() => handleDockTab(t.id)}
                    className={`inline-flex min-h-9 sm:min-h-8 min-w-0 items-center justify-center gap-1 rounded-md border px-2 sm:px-2.5 text-[11px] font-bold whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                      on
                        ? 'border-emerald-400/55 bg-emerald-500/10 text-emerald-100'
                        : 'border-line bg-panel text-slate-300 hover:border-line-strong hover:text-white'
                    }`}
                  >
                    {t.label}
                    {t.badge}
                  </button>
                );
              })}
              {canDockSub && pitchHudSlot && (
                <button
                  type="button"
                  onClick={() => {
                    pitchHudSlot.exit();
                    handleOpenLiveSub();
                  }}
                  className="inline-flex min-h-9 sm:min-h-8 min-w-0 items-center justify-center gap-1 rounded-md border border-sky-400/55 px-2 sm:px-2.5 text-[11px] font-bold whitespace-nowrap text-sky-200 transition-colors duration-150 hover:bg-sky-500/15 cursor-pointer"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
                  교체
                </button>
              )}
            </div>
            {statusChip && <div className="hidden min-w-0 md:flex">{statusChip}</div>}
            <div className="ml-auto hidden shrink-0 sm:block">{quickRefButton}</div>
          </div>
          {quickRef}
        </div>
      );
    }

    return (
      <div
        id="live-touchline-console"
        className={`rounded-lg border border-line bg-canvas px-2 py-1.5 sm:px-2.5 space-y-1.5 ${placement === 'side' ? '' : 'mt-1.5'}`}
      >
        <div className="flex items-center gap-1.5">
          {tempoControl}
          {quickRefButton}
        </div>
        {statusChip && <div className="flex min-w-0">{statusChip}</div>}
        <SegmentedTabs
          items={consoleTabs}
          value={activeConsoleTab}
          onChange={selectConsoleTab}
          ariaLabel="경기 중 전술"
          variant="underline"
          size="sm"
          tone="emerald"
        />
        <div key={activeConsoleTab} className={`pt-0.5 ${TAB_SLIDE_CLASS[consoleView.dir]}`}>
          {panel}
        </div>
        {quickRef}
      </div>
    );
  };


  const homeManagerTraitForPitch = halftime.isUserHome
    ? state.manager.traitId
    : oppManager.traitId;
  const awayManagerTraitForPitch = halftime.isUserHome
    ? oppManager.traitId
    : state.manager.traitId;
  const homeManagerOvrForPitch = halftime.isUserHome
    ? myManagerOvr
    : oppManager.ovr;
  const awayManagerOvrForPitch = halftime.isUserHome
    ? oppManager.ovr
    : myManagerOvr;

  // v12.41.0: the opposing manager fields his own roles / focal point on the 2D pitch too (the
  // same cached deterministic plan the match engine uses; overrides such as MP pass none)
  const oppSideXi = oppActiveStarters.filter((p): p is Player => p !== null);
  const oppSidePitchTactics =
    !override && oppSideXi.length >= 11
      ? buildAiPlayerTacticsConfig({
          starters: oppSideXi,
          formation: halftime.isUserHome ? liveAwayFormation : liveHomeFormation,
          tactic: halftime.isUserHome ? awayTacticLive : homeTacticLive,
          managerOvr: oppManager.ovr,
          managerTraitId: oppManager.traitId ?? null,
        }).config
      : undefined;

  // v12.60.0 team style (세부 전술): the user's own colour, and the opposing club's accent (the same
  // cached deterministic offsets the match engine reads; overrides such as MP pass none)
  const userTeamStyle = myTeamStyleForMatch;
  const oppTeamStyle = !override
    ? buildAiTeamStyleTweaks({
        clubId: oppClub.id,
        tactic: halftime.isUserHome ? awayTacticLive : homeTacticLive,
        manager: oppManager,
        roster: oppRoster.slice(0, 11),
      })
    : ((halftime.isUserHome ? override.awayTeamStyleOverride : override.homeTeamStyleOverride) ?? null);

  const homeChemistryForPitch =
    halftime.isUserHome && !override?.homeStartersOverride
      ? chemistry
      : internChemistry('homeChemistry', [
          liveHomeFormation,
          homeStartersForPitch,
          homeTacticLive,
          homeManagerTraitForPitch,
          undefined,
          { userClubName: halftime.isUserHome ? state.userClub.name : null },
        ]);
  const awayChemistryForPitch =
    !halftime.isUserHome && !override?.awayStartersOverride
      ? chemistry
      : internChemistry('awayChemistry', [
          liveAwayFormation,
          awayStartersForPitch,
          awayTacticLive,
          awayManagerTraitForPitch,
          undefined,
          { userClubName: halftime.isUserHome ? null : state.userClub.name },
        ]);

  // v12.79 each side's match morale as this half kicks off (the record before it); the pitch reads it
  // once at kick-off and plays the rest of the half's morale from its own goals, saves and misses
  const moraleKickoffStart = phaseClockBounds.startMinute;
  const buildKickoffMorale = (
    teamId: string,
    starters: readonly (Player | null)[],
    orders: readonly LiveEncouragementRecord[] | undefined,
    isMine: boolean,
  ): Record<string, number> | undefined => {
    if (moraleKickoffStart <= 0) return undefined;
    const xi = starters.filter((p): p is Player => p !== null);
    if (xi.length === 0) return undefined;
    return computeLiveMorale({
      events: indexedEvents.map(({ ev }) => ev).filter((ev) => ev.minute < moraleKickoffStart),
      userTeamId: teamId,
      playerIds: xi.map((p) => p.id),
      keeperId: xi.find((p) => p.position === 'GK')?.id ?? null,
      minute: moraleKickoffStart - 1,
      encouragements: (orders ?? []).filter((r) => r.minute < moraleKickoffStart),
      command: isMine ? myCommandProfile : null,
    });
  };
  const homeMoraleBaselineForPitch = internShallowRecord(
    'homeMoraleBaseline',
    buildKickoffMorale(home.id, homeStartersForPitch, halftime.isUserHome ? currentTouchline.encouragements : undefined, halftime.isUserHome),
  );
  const awayMoraleBaselineForPitch = internShallowRecord(
    'awayMoraleBaseline',
    buildKickoffMorale(away.id, awayStartersForPitch, halftime.isUserHome ? undefined : currentTouchline.encouragements, !halftime.isUserHome),
  );

  const userEnteredAtRecord: Record<string, number> = {};
  enteredAtMap.forEach((enterMin, pid) => {
    userEnteredAtRecord[pid] = enterMin;
  });
  const oppEnteredAtRecord: Record<string, number> = {};
  if (aiAdjForPitch?.subsMade && aiAdjForPitch.updatedStarters) {
    const subInNames = new Set(aiAdjForPitch.subsMade.map((s) => s.inPlayerName));
    for (const p of aiAdjForPitch.updatedStarters) {
      if (p && subInNames.has(p.name)) {
        oppEnteredAtRecord[p.id] = 45;
      }
    }
  }
  const homeEnteredAtForPitch = halftime.isUserHome
    ? userEnteredAtRecord
    : oppEnteredAtRecord;
  const awayEnteredAtForPitch = halftime.isUserHome
    ? oppEnteredAtRecord
    : userEnteredAtRecord;

  const userHalftimeAdjusted =
    phase !== 'first_half' &&
    Boolean(
      fullResult?.halftimeAdjusted ||
        fullResult?.secondHalfAdjusted ||
        selectedTactic !== halftime.userTacticAtKickoff,
    );
  const aiHalftimeAdjusted =
    phase !== 'first_half' &&
    Boolean(aiAdjForPitch?.changedTactic || aiAdjForPitch?.changedFormation);
  const homeHalftimeAdjustedForPitch = halftime.isUserHome
    ? userHalftimeAdjusted
    : aiHalftimeAdjusted;
  const awayHalftimeAdjustedForPitch = halftime.isUserHome
    ? aiHalftimeAdjusted
    : userHalftimeAdjusted;

  const revealedKicks = penaltiesData
    ? penaltiesData.kicks.slice(0, revealedPenKicks)
    : [];
  const livePenHomeScore =
    revealedKicks[revealedKicks.length - 1]?.homeScoreAfter ?? 0;
  const livePenAwayScore =
    revealedKicks[revealedKicks.length - 1]?.awayScoreAfter ?? 0;

  const modalFrameClass =
    finalTheme === 'ucl_final'
      ? 'modal-panel--gold'
      : finalTheme === 'cup_final'
        ? 'modal-panel--gold'
        : '';
  const showSkipToHalftime =
    phase === 'first_half' && (lockedSpeed === undefined || Boolean(override?.catchUpAvailable));
  const showSkipToEtHalftime =
    phase === 'extra_time' && (lockedSpeed === undefined || Boolean(override?.catchUpAvailable));
  // v14.0 the watched part of the first extra-time half stays as the pitch played it, as at half-time
  const handleSkipToEtHalftime = () => {
    setHighlightActive(false);
    setBigChance(false);
    if (
      liveResolveActive &&
      applyLiveHalfOutcome &&
      activeSimMetrics &&
      liveAppliedSessionRef.current !== simSessionKey
    ) {
      liveAppliedSessionRef.current = simSessionKey;
      applyLiveHalfOutcome(buildLiveHalfOutcome(watchedMinute, liveHalfEvents, activeSimMetrics));
    }
    setMinute(105);
    enterEtHalftimeLocker();
  };
  const showInstantFinish =
    !isSecondHalfDone && phase !== 'penalties' && !override?.disableInstantFinish && !isSpotlightMandatoryLive2D;
  const showPause75Toggle = canUsePause75 && phase === 'second_half' && !isSecondHalfDone && minute < PAUSE75_MINUTE;
  const headerOverflowActions: { id: string; label: string; icon: ReactNode; run: () => void; pressed?: boolean }[] = [
    ...(showPause75Toggle
      ? [{
          id: 'p75',
          label: `${PAUSE75_MINUTE}분 자동 정지`,
          icon: <Pause className="h-3.5 w-3.5" />,
          run: togglePause75,
          pressed: pause75Enabled,
        }]
      : []),
    ...(showSkipToHalftime
      ? [{ id: 'ht', label: lockedSpeed !== undefined ? '하프타임으로 (상대 대기)' : '하프타임으로', icon: <Pause className="h-3.5 w-3.5" />, run: handleSkipToHalftime }]
      : []),
    ...(showSkipToEtHalftime
      ? [{ id: 'etht', label: '연장 하프타임으로', icon: <Pause className="h-3.5 w-3.5" />, run: handleSkipToEtHalftime }]
      : []),
    ...(showInstantFinish
      ? [{ id: 'instant', label: '즉시 결과 보기', icon: <FastForward className="h-3.5 w-3.5" />, run: handleInstantFinish }]
      : []),
  ];
  // while the ball is live the phone header folds every skip action into the menu (speed, sound and the
  // sub button need the row); in a locker room a single skip action stays a plain button
  const foldHeaderActions = headerOverflowActions.length >= (isLivePlayPhase && !isSecondHalfDone ? 1 : 2);
  const foldCls = foldHeaderActions ? ' max-sm:hidden' : '';
  const headerMoreOpen = headerMorePhase === phase && foldHeaderActions;

  const topBarClass =
    finalTheme === 'ucl_final'
      ? 'border-amber-400/30 bg-canvas'
      : finalTheme === 'cup_final'
        ? 'border-amber-400/30 bg-canvas'
        : 'border-line bg-canvas';

  const commitButton = isSecondHalfDone && (
    <button
      id="commit-live-match-btn"
      type="button"
      onClick={() => commitLiveMatch()}
      data-sfx="confirm"
      className={`btn-primary px-4 ${isPhone ? 'min-h-11 w-full text-sm' : 'min-h-9 text-xs'}`}
    >
      {override?.commitButtonLabel ?? '결과 확정 →'}
    </button>
  );

  return (
    // the match plays its own sounds
    <div
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-1.5 sm:p-3"
      data-sfx-scope="off"
    >
      <div
        className={`modal-panel flex max-h-[94dvh] w-full max-w-7xl flex-col overflow-hidden ${modalFrameClass}`}
      >
        {/* Top Broadcast Bar */}
        <div
          className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-2.5 sm:px-3.5 py-1.5 ${topBarClass}`}
        >
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-1.5 py-0.5 text-[11px] font-black tracking-wide ${
                isLockerPhase
                  ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                  : phase === 'penalties' && !isPenaltiesDone
                    ? 'border-purple-400/50 bg-purple-500/15 text-purple-200'
                    : phase === 'penalties'
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                      : liveSubOpen
                      ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                      : isSecondHalfDone
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                        : 'border-rose-500/50 bg-rose-500/15 text-rose-300'
              }`}
            >
              {phase === 'halftime' ? (
                '하프타임'
              ) : phase === 'extra_time_break' ? (
                '연장 준비'
              ) : phase === 'extra_time_ht' ? (
                '연장 하프타임'
              ) : phase === 'penalties' ? (
                isPenaltiesDone ? `경기 종료 · PK ${livePenHomeScore}:${livePenAwayScore}` : '승부차기'
              ) : liveSubOpen ? (
                <>
                  <Pause className="w-3 h-3" />
                  일시정지
                </>
              ) : isSecondHalfDone ? (
                '경기 종료'
              ) : (
                <>
                  <Radio className="w-3 h-3" />
                  LIVE
                </>
              )}
            </span>
            {isFinalShowcase && (
              <span className="whitespace-nowrap rounded border border-amber-400/50 bg-amber-400/15 px-1.5 py-0.5 text-[11px] font-black tracking-wide text-amber-200">
                {finalTheme === 'ucl_final' ? 'UCL 결승' : '컵 결승'}
              </span>
            )}
            {activeSpotlight && !isFinalShowcase && (
              <span className="whitespace-nowrap rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-black text-amber-200">
                {activeSpotlight.icon} {activeSpotlight.badgeLabel}
              </span>
            )}
            <span className="font-display whitespace-nowrap text-sm font-bold text-white tabular-nums">
              {competitionTitle} · {clockLabel}
            </span>
            {/* v12.88 phones read the score from the scoreboard right below: no second copy up here */}
            <span className="inline-flex items-center gap-1 rounded border border-line bg-canvas px-1.5 py-0.5 text-[11px] font-black text-slate-100 tabular-nums whitespace-nowrap max-sm:hidden">
              <span className={home.isUser ? 'text-emerald-300' : 'text-slate-200'}>
                {home.shortName}
              </span>
              <span className="text-white">
                {liveHomeGoals} : {liveAwayGoals}
              </span>
              <span className={away.isUser ? 'text-emerald-300' : 'text-slate-200'}>
                {away.shortName}
              </span>
            </span>
            {/* v12.88 the slot is kept while the ball is live, so the pitch under the header never jumps when it
                lights (v12.91 a phone has no room for it here: it sits on the scoreboard's edge below) */}
            {isLivePlayPhase && !isSecondHalfDone && (
              <span
                aria-hidden={!bigChance}
                className={`hud-chip border-amber-400/45 bg-amber-400/15 text-amber-200 transition-opacity duration-200 max-sm:hidden ${
                  bigChance ? 'opacity-100' : 'opacity-0'
                }`}
              >
                결정적 찬스
              </span>
            )}
          </div>

          {/* Speed Controls + Live Sub + Instant Finish (a phone gives them the row's full width, so [⋯] ends it) */}
          <div className="flex flex-wrap items-center gap-1.5 max-sm:grow">
            {override?.topBarAction}
            {(phase === 'first_half' ||
              phase === 'second_half' ||
              phase === 'extra_time' ||
              phase === 'extra_time_2') &&
              !isSecondHalfDone &&
              (lockedSpeed !== undefined ? (
                <span className={`hud-chip px-2.5 py-1 text-[11px] ${isFinalShowcase ? 'border-amber-400/50 bg-amber-500/12 text-amber-200' : 'border-sky-500/40 bg-sky-500/12 text-sky-200'}`}>
                  {lockedSpeed}x 고정
                </span>
              ) : (
                <div className="flex items-center gap-0.5 rounded-md border border-line-strong bg-panel p-0.5 text-[11px] tabular-nums">
                  {([1, 2, 4] as BroadcastSpeed[]).map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setSpeed(spd)}
                      className={`min-h-9 sm:min-h-8 rounded border px-2.5 py-1 font-bold transition-colors duration-150 cursor-pointer ${
                        speed === spd
                          ? 'border-emerald-400/70 bg-emerald-500/20 text-white'
                          : 'border-transparent text-slate-300 hover:bg-hover hover:text-white'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              ))}

            {showPause75Toggle && (
              <button
                id="live-pause75-toggle"
                type="button"
                onClick={togglePause75}
                aria-pressed={pause75Enabled}
                title={`${PAUSE75_MINUTE}분에 중계를 한 번 멈춥니다`}
                className={`inline-flex min-h-9 sm:min-h-8 shrink-0 items-center gap-1 rounded border px-2 text-[11px] font-bold whitespace-nowrap tabular-nums transition-colors duration-150 cursor-pointer${foldCls} ${
                  pause75Enabled
                    ? 'border-amber-400/60 bg-amber-500/12 text-amber-100'
                    : 'border-line-strong bg-canvas text-slate-400 hover:text-slate-200'
                }`}
              >
                <Pause className="h-3 w-3" />
                {PAUSE75_MINUTE}분 자동 정지
              </button>
            )}

            {(phase === 'first_half' ||
              phase === 'second_half' ||
              phase === 'extra_time' ||
              phase === 'extra_time_2') &&
              !isSecondHalfDone && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !sfxMuted;
                    pitchMatchSfx.setMuted(next);
                    setSfxMuted(next);
                  }}
                  title={sfxMuted ? '중계 사운드 켜기' : '중계 사운드 끄기'}
                  aria-label={sfxMuted ? '중계 사운드 켜기' : '중계 사운드 끄기'}
                  aria-pressed={!sfxMuted}
                  className="inline-flex h-9 w-9 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded border border-line-strong bg-canvas text-slate-300 hover:text-white transition-colors cursor-pointer touch-manipulation"
                >
                  {sfxMuted ? (
                    <VolumeX className="h-3.5 w-3.5 text-slate-500" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
                  )}
                </button>
              )}

            {phase === 'second_half' && !isSecondHalfDone && !override?.disableLiveSub && (
              <button
                type="button"
                onClick={handleOpenLiveSub}
                className="btn-ghost min-h-9 sm:min-h-8 border-sky-400/60 px-2.5 text-xs text-sky-200 hover:bg-sky-500/15 tabular-nums"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span className="max-sm:hidden">
                  {subsRemaining > 0
                    ? `교체 · 위치 (${subsUsed}/${maxSubsAllowed})`
                    : `위치 변경 (${subsUsed}/${maxSubsAllowed})`}
                </span>
                <span className="sm:hidden">
                  {subsRemaining > 0 ? '교체' : '위치'} {subsUsed}/{maxSubsAllowed}
                </span>
              </button>
            )}

            {showSkipToHalftime && (
              <button
                type="button"
                onClick={handleSkipToHalftime}
                className={`btn-ghost min-h-9 sm:min-h-8 px-2.5 text-xs hover:border-amber-400/50 hover:text-amber-200${foldCls}`}
              >
                {lockedSpeed !== undefined ? '상대 대기 중 · 하프타임으로' : '하프타임으로'}
              </button>
            )}

            {showSkipToEtHalftime && (
              <button
                type="button"
                onClick={handleSkipToEtHalftime}
                className={`btn-ghost min-h-9 sm:min-h-8 px-2.5 text-xs hover:border-amber-400/50 hover:text-amber-200${foldCls}`}
              >
                연장 하프타임으로
              </button>
            )}

            {phase === 'penalties' && !isPenaltiesDone && penaltiesData && (lockedSpeed === undefined || override?.catchUpAvailable) && (
              <button
                type="button"
                onClick={() => setRevealedPenKicks(penaltiesData.kicks.length)}
                className="min-h-9 sm:min-h-8 whitespace-nowrap rounded-lg border border-purple-400/50 px-2.5 text-xs font-bold text-purple-200 transition-colors duration-150 hover:bg-purple-500/15 cursor-pointer"
              >
                결과 바로 보기
              </button>
            )}

            {override?.disableInstantFinish &&
              override.catchUpAvailable &&
              !halfCompleted &&
              (phase === 'second_half' || phase === 'extra_time_2') && (
                <button
                  type="button"
                  onClick={() => {
                    setHighlightActive(false);
                    setBigChance(false);
                    handleSimHalfComplete();
                  }}
                  className="btn-ghost min-h-9 sm:min-h-8 px-2.5 text-xs hover:border-amber-400/50 hover:text-amber-200"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  상대 대기 중 · 건너뛰기
                </button>
              )}

            {!isSecondHalfDone &&
              phase !== 'penalties' &&
              !override?.disableInstantFinish &&
              (isSpotlightMandatoryLive2D ? (
                <span
                  id="spotlight-broadcast-2d-lock-chip"
                  title="빅매치는 결과 건너뛰기 없이 직접 지휘합니다"
                  className="hud-chip inline-flex items-center gap-1 border-amber-400/45 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 whitespace-nowrap"
                >
                  <Lock className="h-3 w-3" />
                  빅매치 직접 지휘
                </span>
              ) : (
                <button
                  id="instant-match-result-btn"
                  type="button"
                  onClick={handleInstantFinish}
                  className={`btn-ghost min-h-9 sm:min-h-8 px-2.5 text-xs hover:border-emerald-400/60 hover:text-emerald-300${foldCls}`}
                >
                  <FastForward className="w-3.5 h-3.5" />
                  즉시 결과 보기
                </button>
              ))}

            {/* v12.88 phones fold the skip actions into one menu so the header keeps to two rows */}
            {foldHeaderActions && (
              <div ref={headerMoreRef} className="relative ml-auto sm:hidden">
                <button
                  id="live-header-more-btn"
                  type="button"
                  aria-label="진행 메뉴"
                  aria-expanded={headerMoreOpen}
                  onClick={() => setHeaderMorePhase((p) => (p === phase ? null : phase))}
                  className="inline-flex h-9 w-9 items-center justify-center rounded border border-line-strong bg-canvas text-slate-300 transition-colors duration-150 hover:text-white cursor-pointer touch-manipulation"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
                {headerMoreOpen && (
                  <div className="pop-in absolute right-0 top-full z-[70] mt-1 w-44 space-y-0.5 rounded-lg border border-line-strong bg-panel p-1 shadow-2xl">
                    {headerOverflowActions.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        aria-pressed={a.pressed}
                        onClick={() => {
                          // a toggle keeps the menu open so its new state is seen
                          if (a.pressed === undefined) setHeaderMorePhase(null);
                          a.run();
                        }}
                        className={`flex min-h-9 w-full items-center gap-1.5 rounded px-2.5 text-left text-xs font-bold transition-colors duration-150 hover:bg-raised cursor-pointer ${
                          a.pressed ? 'text-amber-100' : 'text-slate-200 hover:text-white'
                        }`}
                      >
                        {a.icon}
                        <span className="min-w-0 flex-1">{a.label}</span>
                        {a.pressed !== undefined && (
                          <span
                            className={`rounded border px-1 text-[11px] ${
                              a.pressed ? 'border-amber-400/60 bg-amber-500/15 text-amber-100' : 'border-line text-slate-500'
                            }`}
                          >
                            {a.pressed ? '켜짐' : '꺼짐'}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {!isPhone && commitButton}
          </div>
        </div>

        {/* Scrollable Content */}
        <div
          ref={broadcastScrollRef}
          className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-2 sm:p-3 space-y-2"
        >
          {/* Compact Live Scoreboard & Stats Strip */}
          <div className="relative rounded-lg border border-line bg-canvas px-2.5 sm:px-3 py-1.5 space-y-1.5">
            {isLivePlayPhase && !isSecondHalfDone && bigChance && (
              <span className="pointer-events-none absolute -top-2 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded border border-amber-400/60 bg-canvas px-1.5 text-[11px] font-black leading-[14px] text-amber-200 sm:hidden">
                결정적 찬스
              </span>
            )}
            {/* 1-Line Opposing-Manager Pre-Match / 1st-Half Tactical Counter Notification */}
            {(phase === 'first_half' || phase === 'halftime') &&
              activePreMatchCounter &&
              preMatchCounterRevealed && (
                // v12.68.0: a small chip instead of a full-width banner; the full line is in the tooltip
                <div className="flex flex-col items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setCounterChipOpen((v) => !v)}
                    aria-expanded={counterChipOpen}
                    className="inline-flex min-h-8 max-w-full items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/[0.08] px-2 py-0.5 text-[11px] font-bold text-rose-200 cursor-pointer"
                    title={activePreMatchCounter.headline}
                  >
                    <AlertTriangle className="w-3 h-3 shrink-0 text-rose-400" />
                    <span className="truncate">
                      파훼 · {TACTICS[activePreMatchCounter.originalTactic]?.shortName ?? activePreMatchCounter.originalTactic}
                      {' → '}
                      {TACTICS[activePreMatchCounter.appliedTactic]?.shortName ?? activePreMatchCounter.appliedTactic}
                    </span>
                  </button>
                  {counterChipOpen && (
                    <span className="text-center text-[11px] font-semibold text-rose-200/90 break-keep">
                      {activePreMatchCounter.headline}
                    </span>
                  )}
                </div>
              )}

            {/* 1-Line Opposing-Manager Halftime Counter Notification */}
            {phase === 'second_half' && (fullResult?.aiHalftimeAdjustment ?? halftime.aiHalftimeAdjustment) && (
              // it folds away slowly: the pitch under it must not jump while the ball is in play
              <div
                aria-hidden={minute > HALFTIME_COUNTER_NOTE_UNTIL}
                className={`grid transition-[grid-template-rows,opacity,margin] duration-[1600ms] ease-in-out ${
                  minute <= HALFTIME_COUNTER_NOTE_UNTIL ? 'grid-rows-[1fr] opacity-100' : '!mt-0 grid-rows-[0fr] opacity-0'
                }`}
              >
                <div className="min-h-0 overflow-hidden">
                  <div className="flex items-center justify-center rounded-md border border-amber-400/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-200">
                    <span className="break-keep text-center">
                      {(fullResult?.aiHalftimeAdjustment ?? halftime.aiHalftimeAdjustment)!.headline}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-[1fr_auto_1fr] items-center text-center gap-1.5 sm:gap-2">
              <div className="flex items-center justify-end gap-1.5 sm:gap-2.5 text-right min-w-0">
                <div className="min-w-0">
                  <div className="flex items-center justify-end gap-1 min-w-0">
                    {home.isUser && <UserTeamBadge />}
                    {/* the jersey beside it already shows the kit: on a phone the 내 팀 chip needs this room */}
                    <span className={`inline-flex shrink-0 ${home.isUser ? 'max-sm:hidden' : ''}`}>
                      <PitchKitDualSwatch
                        shirt={pitchKits.home.primary}
                        shorts={pitchKits.home.shorts}
                        title="경기장 유니폼"
                      />
                    </span>
                    <span
                      className={`truncate text-[11px] sm:text-sm font-bold ${
                        home.isUser ? 'text-sky-200' : 'text-slate-200'
                      }`}
                      title={home.name}
                    >
                      <span className="sm:hidden">{home.shortName}</span>
                      <span className="max-sm:hidden">{home.name}</span>
                    </span>
                  </div>
                  <div className="truncate text-[11px] text-slate-400">
                    {formatFormationShort(liveHomeFormation)} · {TACTICS[homeTacticLive].shortName}
                  </div>
                </div>
                <JerseySvg
                  primaryColor={pitchKits.home.primary}
                  secondaryColor={pitchKits.home.secondary}
                  pattern={home.pattern}
                  label={home.shortName}
                  size={28}
                />
              </div>

              <div className="flex flex-col items-center">
                <div className="font-display whitespace-nowrap text-xl sm:text-3xl font-bold tracking-wider text-white tabular-nums leading-none">
                  {liveHomeGoals} <span className="text-slate-400">:</span>{' '}
                  {liveAwayGoals}
                </div>
                {/* at a break the chips stack on a phone, so the club codes beside them stay readable */}
                <div
                  className={`mt-0.5 sm:mt-1 flex flex-wrap items-center justify-center gap-1 ${
                    isLivePlayPhase && !isSecondHalfDone ? '' : 'max-sm:max-w-[88px]'
                  }`}
                >
                  <span className="font-display whitespace-nowrap text-[11px] sm:text-xs font-bold text-emerald-400 tabular-nums">
                    {phase === 'halftime'
                      ? "45' 하프타임"
                      : phase === 'extra_time_break'
                        ? "90' 연장"
                        : phase === 'extra_time_ht'
                          ? "105' 하프타임"
                          : phase === 'penalties'
                            ? isPenaltiesDone
                              ? '승부차기 종료'
                              : '승부차기'
                            : isSecondHalfDone
                              ? minute > 90
                                ? "120' 연장 종료"
                                : "90' 종료"
                              : clockLabel}
                  </span>
                  {addedOnBoard > 0 && (
                    <span className="whitespace-nowrap rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-px text-[11px] font-black text-amber-200 tabular-nums">
                      +{addedOnBoard}
                    </span>
                  )}
                  {isTwoLegSecond && (
                    <span className="hud-chip border-sky-400/40 bg-sky-500/20 text-sky-200">
                      합산 {liveAggHome}:{liveAggAway}
                    </span>
                  )}
                  {phase === 'penalties' && (
                    <span className="whitespace-nowrap rounded border border-purple-400/40 bg-purple-500/20 px-1.5 py-px text-[11px] font-black text-purple-200 tabular-nums">
                      PK {livePenHomeScore}:{livePenAwayScore}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-start gap-1.5 sm:gap-2.5 text-left min-w-0">
                <JerseySvg
                  primaryColor={pitchKits.away.primary}
                  secondaryColor={pitchKits.away.secondary}
                  pattern={pitchKits.awaySwitched ? 'solid' : away.pattern}
                  label={away.shortName}
                  size={28}
                />
                <div className="min-w-0">
                  <div className="flex items-center justify-start gap-1 min-w-0">
                    <span
                      className={`truncate text-[11px] sm:text-sm font-bold ${
                        away.isUser ? 'text-sky-200' : 'text-slate-200'
                      }`}
                      title={away.name}
                    >
                      <span className="sm:hidden">{away.shortName}</span>
                      <span className="max-sm:hidden">{away.name}</span>
                    </span>
                    <span className={`inline-flex shrink-0 ${away.isUser ? 'max-sm:hidden' : ''}`}>
                      <PitchKitDualSwatch
                        shirt={pitchKits.away.primary}
                        shorts={pitchKits.away.shorts}
                        title={pitchKits.awaySwitched ? '원정 교체 유니폼' : '경기장 유니폼'}
                      />
                    </span>
                    {away.isUser && <UserTeamBadge />}
                  </div>
                  <div className="truncate text-[11px] text-slate-400">
                    {formatFormationShort(liveAwayFormation)} · {TACTICS[awayTacticLive].shortName}
                  </div>
                </div>
              </div>
            </div>

            {/* Prominent 1st-Leg & Live Aggregate Banner for 2-Legged UCL Ties */}
            {isTwoLegSecond && (() => {
              const userAgg = home.isUser ? liveAggHome : liveAggAway;
              const oppAgg = home.isUser ? liveAggAway : liveAggHome;
              const diff = userAgg - oppAgg;
              // v12.72.0: 원정 다득점 시대(스토리 2021-22 이전 UCL)는 합산 동률에서 원정골을 본다.
              const homeAwayGoals = halftime.aggHomeBeforeMatch ?? 0;
              const awayAwayGoals = liveAwayGoals;
              const awayGoalEdge = halftime.awayGoalsRule
                ? (home.isUser ? homeAwayGoals - awayAwayGoals : awayAwayGoals - homeAwayGoals)
                : 0;
              const edge = diff !== 0 ? diff : awayGoalEdge;
              const statusText =
                diff > 0
                  ? `합산 ${diff}골 앞섬`
                  : diff < 0
                    ? `합산 ${Math.abs(diff)}골 뒤짐`
                    : halftime.awayGoalsRule
                      ? awayGoalEdge > 0
                        ? '합산 동점 · 원정골 앞섬'
                        : awayGoalEdge < 0
                          ? '합산 동점 · 원정골 뒤짐'
                          : '합산·원정골 모두 동점'
                      : '합산 동점';
              const statusCls =
                edge > 0
                  ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                  : edge < 0
                    ? 'border-rose-400/45 bg-rose-500/15 text-rose-200'
                    : 'border-amber-400/45 bg-amber-500/15 text-amber-200';
              return (
                <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-line pt-2 text-[11px] tabular-nums">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="hud-chip">
                      1차전 {halftime.aggHomeBeforeMatch}:{halftime.aggAwayBeforeMatch}
                    </span>
                    {halftime.awayGoalsRule && (
                      <span className="hud-chip font-semibold text-slate-300">원정 다득점</span>
                    )}
                  </div>
                  <span className={`whitespace-nowrap rounded border px-1.5 py-px text-[11px] font-extrabold ${statusCls}`}>
                    {statusText}
                  </span>
                </div>
              );
            })()}

            {/* Match Clock Progress Bar */}
            <div className="relative h-1 w-full rounded-full bg-hover overflow-hidden">
              <div
                className={`h-full rounded-full transition-[width] duration-150 ${
                  minute > 90 ? 'bg-purple-400' : 'bg-emerald-500'
                }`}
                style={{
                  width: `${Math.min(100, (minute / (minute > 90 ? 120 : 90)) * 100)}%`,
                }}
              />
              <div className="absolute left-1/2 top-0 bottom-0 w-px bg-slate-600" />
            </div>

            {/* Compact Live Match Stats (100% synced with 2D sim) */}
            <div className="grid grid-cols-5 divide-x divide-line text-center tabular-nums">
              <div className="flex flex-col sm:flex-row items-center justify-center sm:gap-1.5 px-1 py-0.5 sm:px-2">
                <span className="whitespace-nowrap text-[11px] text-slate-500 leading-tight">점유</span>
                <span className="whitespace-nowrap font-display text-[11px] sm:text-xs font-bold text-white leading-tight">
                  {liveHomePoss}:{100 - liveHomePoss}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center sm:gap-1.5 px-1 py-0.5 sm:px-2">
                <span className="whitespace-nowrap text-[11px] text-slate-500 leading-tight">xG</span>
                <span className="whitespace-nowrap font-display text-[11px] sm:text-xs font-bold text-emerald-300 leading-tight">
                  {liveHomeXg.toFixed(1)}:{liveAwayXg.toFixed(1)}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center sm:gap-1.5 px-1 py-0.5 sm:px-2">
                <span className="whitespace-nowrap text-[11px] text-slate-500 leading-tight">슈팅</span>
                <span className="whitespace-nowrap font-display text-[11px] sm:text-xs font-bold text-white leading-tight">
                  {liveHomeShots}:{liveAwayShots}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center sm:gap-1.5 px-1 py-0.5 sm:px-2">
                <span className="whitespace-nowrap text-[11px] text-slate-500 leading-tight">유효</span>
                <span className="whitespace-nowrap font-display text-[11px] sm:text-xs font-bold text-sky-300 leading-tight">
                  {liveHomeSot}:{liveAwaySot}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center sm:gap-1.5 px-1 py-0.5 sm:px-2">
                <span className="whitespace-nowrap text-[11px] text-slate-500 leading-tight">선방</span>
                <span className="whitespace-nowrap font-display text-[11px] sm:text-xs font-bold text-amber-300 leading-tight">
                  {liveHomeSaves}:{liveAwaySaves}
                </span>
              </div>
            </div>
          </div>

          {/* PENALTY SHOOTOUT INTERACTIVE PANEL */}
          {/* v12.88 every competition's shoot-out is the pixel one (the cup had a plain emoji list) */}
          {phase === 'penalties' && penaltiesData && (
            <PenaltyShootoutVisual
              homeClub={home}
              awayClub={away}
              homeTeamId={home.id}
              awayTeamId={away.id}
              squads={{
                [home.id]: halftime.isUserHome ? state.starters : oppRoster,
                [away.id]: halftime.isUserHome ? oppRoster : state.starters,
              }}
              homeScore={penaltiesData.homePenGoals}
              awayScore={penaltiesData.awayPenGoals}
              kicks={penaltiesData.kicks}
              revealedCount={revealedPenKicks}
              winnerId={penaltiesData.winnerTeamId}
              myClubId={home.isUser ? home.id : away.isUser ? away.id : null}
              inProgress={!isPenaltiesDone}
              variant="broadcast"
              // a friendly or a dream match borrows the UCL knock-out rules, not its name
              title={/^(UCL|챔피언스)/i.test(competitionTitle) ? 'UCL 승부차기' : '승부차기'}
            />
          )}

          {/* v15.6 FULL TIME: how it ended, the scorers, the MOM and my best three */}
          {isSecondHalfDone && fullResult && (
            <FullTimeCard
              homeId={home.id}
              awayId={away.id}
              homeGoals={liveHomeGoals}
              awayGoals={liveAwayGoals}
              myTeamId={myTeamId}
              events={visibleEvents}
              result={fullResult}
              tacticMark={readTacticMark(halftime.liveTrace, halftime.isUserHome ? homeTacticLive : awayTacticLive)}
            />
          )}

          {/* LIVE LAYOUT: Mobile stacks Pitch -> Commentary (one-screen!) -> Compact Stamina; Desktop uses 9+3 columns */}
          {(phase === 'first_half' ||
            phase === 'second_half' ||
            phase === 'extra_time' ||
            phase === 'extra_time_2') && (
            <div className="grid grid-cols-1 gap-1.5 sm:gap-2 lg:grid-cols-12 items-start">
              {/* 1) 2D Pitch */}
              <div className="lg:col-span-9">
                <PitchMatch2D
                  renderAssets={pitchRenderAssets}
                  simSessionKey={simSessionKey}
                  simSeed={override?.simSeed ?? halftime.fixtureId}
                  homeClub={home}
                  awayClub={away}
                  userSide={pitchUserSide}
                  homeFormation={liveHomeFormation}
                  awayFormation={liveAwayFormation}
                  homeTactic={homeTacticLive}
                  awayTactic={awayTacticLive}
                  homeStarters={homeStartersForPitch}
                  awayStarters={awayStartersForPitch}
                  homeChemistry={homeChemistryForPitch}
                  awayChemistry={awayChemistryForPitch}
                  homeManagerTraitId={homeManagerTraitForPitch}
                  awayManagerTraitId={awayManagerTraitForPitch}
                  homeManagerOvr={homeManagerOvrForPitch}
                  awayManagerOvr={awayManagerOvrForPitch}
                  homeStaffCoachId={!override && halftime.isUserHome ? activeStaffCoachId : null}
                  awayStaffCoachId={!override && !halftime.isUserHome ? activeStaffCoachId : null}
                  homeEnteredAtMinute={homeEnteredAtForPitch}
                  awayEnteredAtMinute={awayEnteredAtForPitch}
                  homeHalftimeAdjusted={homeHalftimeAdjustedForPitch}
                  awayHalftimeAdjusted={awayHalftimeAdjustedForPitch}
                  homeTacticalCounterSeverity={
                    halftime.isUserHome && preMatchCounterRevealed && activePreMatchCounter
                      ? computePitchCounterSeverity(
                          activePreMatchCounter.exposureScore,
                          activePreMatchCounter.managerOvr,
                          state.manager.traitId,
                        )
                      : 0
                  }
                  awayTacticalCounterSeverity={
                    !halftime.isUserHome && preMatchCounterRevealed && activePreMatchCounter
                      ? computePitchCounterSeverity(
                          activePreMatchCounter.exposureScore,
                          activePreMatchCounter.managerOvr,
                          state.manager.traitId,
                        )
                      : 0
                  }
                  homeTouchlineDirectives={
                    override?.homeTouchlineDirectivesOverride ??
                    (halftime.isUserHome ? currentTouchline : undefined)
                  }
                  awayTouchlineDirectives={
                    override?.awayTouchlineDirectivesOverride ??
                    (!halftime.isUserHome ? currentTouchline : undefined)
                  }
                  homePlayerTactics={
                    override
                      ? (override.homePlayerTacticsOverride ?? undefined)
                      : halftime.isUserHome && 'playerTactics' in state
                        ? state.playerTactics
                        : !halftime.isUserHome
                          ? oppSidePitchTactics
                          : undefined
                  }
                  awayPlayerTactics={
                    override
                      ? (override.awayPlayerTacticsOverride ?? undefined)
                      : !halftime.isUserHome && 'playerTactics' in state
                        ? state.playerTactics
                        : halftime.isUserHome
                          ? oppSidePitchTactics
                          : undefined
                  }
                  homeMoraleBaseline={homeMoraleBaselineForPitch}
                  awayMoraleBaseline={awayMoraleBaselineForPitch}
                  homeTeamStyle={halftime.isUserHome ? userTeamStyle : oppTeamStyle}
                  awayTeamStyle={halftime.isUserHome ? oppTeamStyle : userTeamStyle}
                  homePreMatchGambit={null}
                  awayPreMatchGambit={null}
                  startMinute={phaseClockBounds.startMinute}
                  endMinute={phaseClockBounds.endMinute}
                  half={phaseClockBounds.half}
                  phase={pitchPhase}
                  isFullTime={isSecondHalfDone}
                  paused={
                    liveSubOpen ||
                    pause75Holding ||
                    ((manMarkPickerOpen || quickOpen || quickRefOpen) && !syncedPvpClock)
                  }
                  speed={effectiveSpeed}
                  homePossession={targetHomePoss}
                  homeShots={targetHomeShots}
                  awayShots={targetAwayShots}
                  homeShotsOnTarget={targetHomeSot}
                  awayShotsOnTarget={targetAwaySot}
                  homeXg={targetHomeXg}
                  awayXg={targetAwayXg}
                  initialLiveMetrics={initialMetricsForPhase}
                  homeGoalsSoFar={liveResolveActive ? goalsBeforePitch.home : liveHomeGoals}
                  awayGoalsSoFar={liveResolveActive ? goalsBeforePitch.away : liveAwayGoals}
                  trailedSoFar={trailedBeforePitch}
                  isBigMatch={Boolean(halftime.isKnockoutDecider || isFinalShowcase)}
                  isKnockoutDecider={Boolean(halftime.isKnockoutDecider)}
                  aggHomeBeforeMatch={halftime.aggHomeBeforeMatch ?? 0}
                  aggAwayBeforeMatch={halftime.aggAwayBeforeMatch ?? 0}
                  finalTheme={finalTheme}
                  scheduledEvents={scheduledEventsForPitch}
                  preHandledKeys={preHandledKeysForPhase}
                  onMinuteChange={handleSimMinuteChange}
                  onEventReveal={handleSimEventReveal}
                  onHighlightActiveChange={handleSimHighlightActiveChange}
                  onLiveMetricsChange={handleSimLiveMetricsChange}
                  onHalfComplete={handleSimHalfComplete}
                  liveResolve={liveResolveActive}
                  onLiveEvent={handleSimLiveEvent}
                  onAddedTimeChange={handleSimAddedTimeChange}
                  onFullscreenHudSlot={setPitchHudSlot}
                  encourageCue={encourageCue}
                  mowOverride={mowOverride}
                />
                {pitchHudSlot &&
                  createPortal(
                    <>
                      <span className="font-display whitespace-nowrap text-sm font-bold text-white tabular-nums">
                        {home.shortName} {liveHomeGoals}
                        <span className="text-slate-500"> : </span>
                        {liveAwayGoals} {away.shortName}
                      </span>
                      <span className="font-display text-[11px] font-bold text-emerald-400 tabular-nums">{minute}'</span>
                      {pause75Holding && (
                        <button
                          type="button"
                          onClick={releasePause75}
                          className="inline-flex min-h-8 items-center gap-1 rounded border border-amber-400/60 bg-amber-500/12 px-2 text-[11px] font-bold whitespace-nowrap text-amber-100 transition-colors duration-150 cursor-pointer"
                        >
                          <Play className="h-3 w-3" />
                          {PAUSE75_MINUTE}' 재개
                        </button>
                      )}
                      {lockedSpeed === undefined && !isSecondHalfDone && (
                        <div className="flex items-center gap-0.5 rounded-md border border-line-strong bg-panel p-0.5 tabular-nums">
                          {([1, 2, 4] as BroadcastSpeed[]).map((spd) => (
                            <button
                              key={spd}
                              type="button"
                              onClick={() => setSpeed(spd)}
                              aria-pressed={speed === spd}
                              className={`min-h-8 rounded border px-2 py-0.5 font-bold transition-colors duration-150 cursor-pointer ${
                                speed === spd
                                  ? 'border-emerald-400/70 bg-emerald-500/20 text-white'
                                  : 'border-transparent text-slate-300 hover:bg-hover hover:text-white'
                              }`}
                            >
                              {spd}x
                            </button>
                          ))}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const next = !sfxMuted;
                          pitchMatchSfx.setMuted(next);
                          setSfxMuted(next);
                        }}
                        aria-label={sfxMuted ? '중계 사운드 켜기' : '중계 사운드 끄기'}
                        aria-pressed={!sfxMuted}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-line-strong bg-canvas text-slate-300 hover:text-white transition-colors cursor-pointer"
                      >
                        {sfxMuted ? (
                          <VolumeX className="h-3.5 w-3.5 text-slate-500" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
                        )}
                      </button>
                      {(!canUseTouchline || override?.touchlineLockerOnly) &&
                        phase === 'second_half' &&
                        !isSecondHalfDone &&
                        !override?.disableLiveSub && (
                          <button
                            type="button"
                            onClick={() => {
                              pitchHudSlot.exit();
                              handleOpenLiveSub();
                            }}
                            className="btn-ghost min-h-8 border-sky-400/60 px-2 text-[11px] text-sky-200 hover:bg-sky-500/15"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                            교체·전술
                          </button>
                        )}
                    </>,
                    pitchHudSlot.el,
                  )}
                {pitchHudSlot?.dockEl &&
                  !override?.touchlineLockerOnly &&
                  canUseTouchline &&
                  createPortal(renderTouchlineConsole('dock'), pitchHudSlot.dockEl)}
                {pause75Holding && (
                  <div
                    id="live-pause75-bar"
                    role="status"
                    className="mt-1.5 flex min-w-0 items-center gap-1.5 rounded-md border border-amber-400/35 bg-panel px-2 py-1"
                  >
                    <Pause className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    <span className="min-w-0 flex-1 truncate text-[11px] font-bold text-amber-100">{PAUSE75_MINUTE}분에 멈췄습니다</span>
                    {!override?.disableLiveSub && subsRemaining > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          releasePause75();
                          handleOpenLiveSub();
                        }}
                        className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md border border-sky-400/50 px-2 text-[11px] font-bold whitespace-nowrap text-sky-100 transition-colors duration-150 hover:bg-sky-500/15 cursor-pointer"
                      >
                        <ArrowLeftRight className="h-3.5 w-3.5" />
                        교체·전술
                      </button>
                    )}
                    <button
                      id="live-pause75-resume-btn"
                      type="button"
                      onClick={releasePause75}
                      className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md border border-line-strong px-2 text-[11px] font-bold whitespace-nowrap text-slate-200 transition-colors duration-150 hover:border-emerald-400/50 hover:text-emerald-200 cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5" />
                      재개
                    </button>
                  </div>
                )}
                {advisorIdea && !pause75Holding && (
                  <div className="mt-1.5">
                    <LiveAssistantBar
                      idea={advisorIdea}
                      onApply={handleApplyAdvisorIdea}
                      onDismiss={handleDismissAdvisorIdea}
                    />
                  </div>
                )}
                {!override?.touchlineLockerOnly && !pitchHudSlot && !isLgViewport && renderTouchlineConsole('below')}
              </div>

              {/* 2) Live Commentary: directly below 2D pitch on mobile, slim right column on desktop (the
                  touchline console above it from 1024px) */}
              <div className="lg:col-span-3 lg:row-span-2 flex min-w-0 flex-col gap-2 sm:gap-3">
              {!override?.touchlineLockerOnly && !pitchHudSlot && isLgViewport && renderTouchlineConsole('side')}
              <div className="rounded-lg border border-line bg-canvas p-2 sm:p-2.5 flex flex-1 min-h-0 flex-col">
                <div className="mb-1.5 flex items-center justify-between text-[11px] sm:text-xs shrink-0">
                  <span className="hud-title">실시간 중계</span>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {visibleEvents.length}건
                  </span>
                </div>
                <div className="max-h-28 sm:max-h-44 lg:max-h-[430px] space-y-1 sm:space-y-1.5 overflow-y-auto overscroll-contain touch-pan-y pr-1 text-[11px] sm:text-xs">
                  {[...commentaryItems].reverse().map((item, idx) => {
                    if (item.kind === 'moment') {
                      return (
                        <div
                          key={`moment-${item.minute}-${idx}`}
                          className="flex items-start gap-1.5 sm:gap-2 rounded-md border border-transparent bg-emerald-500/5 px-2 py-1 sm:px-2.5 sm:py-1.5 text-emerald-200/90"
                        >
                          <span className="min-w-6 sm:min-w-7 shrink-0 font-display text-[11px] font-bold text-slate-400 tabular-nums">
                            {item.minute}'
                          </span>
                          <span className="shrink-0 rounded bg-emerald-500/15 px-1 text-[11px] font-bold text-emerald-200">감독</span>
                          <span className="min-w-0 break-keep leading-snug text-[11px]">{item.text}</span>
                        </div>
                      );
                    }
                    const ev = item.ev;
                    // v12.62 a save line reads as the shooter's chance, so it wears the shooting side's badge
                    // (the record itself keeps the saving side, which the stats count)
                    const evClub = clubsById[displayTeamIdForEvent(ev, halftime.homeTeamId, halftime.awayTeamId)];
                    return (
                      <div
                        key={`${ev.minute}-${ev.type}-${idx}`}
                        className={`flex items-start gap-1.5 sm:gap-2 rounded-md border px-2 py-1 sm:px-2.5 sm:py-1.5 ${
                          ev.type === 'goal'
                            ? ev.teamId === myTeamId
                              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-100 font-semibold'
                              : 'bg-rose-500/10 border-rose-500/25 text-rose-100 font-semibold'
                            : ev.type === 'var_offside'
                              ? 'bg-purple-500/10 border-purple-400/40 text-purple-100 font-semibold'
                              : ev.type === 'save'
                                ? 'border-transparent bg-sky-500/10 text-sky-200'
                                : ev.type === 'yellow'
                                  ? 'border-transparent bg-amber-500/10 text-amber-200'
                                  : ev.type === 'red'
                                    ? 'border-rose-500/40 bg-rose-500/15 text-rose-100 font-semibold'
                                  : ev.type === 'sub'
                                    ? 'border-sky-500/30 bg-sky-950/60 text-sky-200 font-semibold'
                                    : 'border-transparent bg-slate-400/4 text-slate-400'
                        }`}
                      >
                        <span className="min-w-6 sm:min-w-7 shrink-0 font-display text-[11px] font-bold text-slate-400 tabular-nums">
                          {formatMatchEventMinute(ev)}
                        </span>
                        <div className="flex flex-wrap items-center gap-1 min-w-0">
                          {evClub &&
                            ev.type !== 'halftime' &&
                            ev.type !== 'fulltime' &&
                            ev.type !== 'kickoff' && (
                              <ClubTag
                                shortName={evClub.shortName}
                                primaryColor={evClub.primaryColor}
                                isUserTeam={evClub.id === myTeamId}
                              />
                            )}
                          <span className="break-keep leading-snug text-[11px]">
                            {ev.description}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              </div>

              {/* 3) Compact Live Starter Stamina Strip */}
              <div className="lg:col-span-9 rounded-lg border border-line bg-canvas p-1.5 sm:p-2 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                  <span className="hud-title">선발 체력</span>
                  <div className="hidden sm:flex items-center gap-2 text-[11px] tabular-nums text-slate-400">
                    <span>70% 이상 정상</span>
                    <span className="text-yellow-300">55~69% OVR -1.5</span>
                    <span className="text-orange-300">40~54% -3.5</span>
                    <span className="text-rose-400">39% 이하 -6.0</span>
                  </div>
                </div>
                <LiveStarterStripCards
                  rows={starterStaminaRows}
                  ratings={stripRatings}
                  morale={liveMorale}
                  bookedIds={liveBookedIds}
                  markerId={activeManMark?.markerPlayerId ?? null}
                  interactive={stripInteractive}
                  selectedId={quickOpen ? (quickRow?.player?.id ?? null) : null}
                  onPick={handlePickStripCard}
                />
                {quickOpen && quickRow?.player && (
                  <LiveQuickPlayerPanel
                    row={{ ...quickRow, player: quickRow.player }}
                    rating={stripRatings[quickRow.player.id]}
                    moraleValue={liveMorale[quickRow.player.id] ?? 0}
                    managerTraitId={state.manager.traitId}
                    benchOptions={rankBenchForSlot(benchOptionsAll, quickRow.subPosition, state.manager.traitId)}
                    sentOff={mySentOffIds.has(quickRow.player.id)}
                    canSub={canQuickSub}
                    subsLeft={subsRemaining}
                    encourage={
                      canEncourageUi
                        ? {
                            ready: encourageAvail.playerLeft > 0 && encourageAvail.playerCooldown === 0,
                            left: encourageAvail.playerLeft,
                            cooldown: encourageAvail.playerLeft > 0 ? encourageAvail.playerCooldown : 0,
                            title: `${describeEncouragementOrder('player')} · 경기당 ${PLAYER_ENCOURAGE_MAX}회 · ${PLAYER_ENCOURAGE_COOLDOWN_MIN}분 간격`,
                          }
                        : null
                    }
                    onEncourage={() => {
                      const id = quickRow.player?.id;
                      setQuickPick(null);
                      if (id) handleEncourage('player', id);
                    }}
                    onSub={(inPlayer) => performQuickSub(quickRow.index, inPlayer)}
                    onClose={() => setQuickPick(null)}
                  />
                )}
              </div>
            </div>
          )}

          {/* SPECTATOR-ONLY BREAK PANEL (never exposes tactics / formation / substitution controls to spectators) */}
          {isLockerPhase && isSpectator && (
            <div className="mx-auto max-w-xl rounded-lg border border-sky-500/35 bg-canvas p-4 sm:p-6 text-center space-y-4">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold tabular-nums text-sky-200">
                <span className="h-2 w-2 shrink-0 rounded-full bg-sky-400 animate-pulse" />
                {phase === 'halftime'
                  ? '하프타임 · 양 팀 전술 조정 중'
                  : phase === 'extra_time_break'
                    ? '연장 준비 · 양 팀 전술 조정 중'
                    : '연장 하프타임 · 양 팀 전술 조정 중'}
              </div>
              <div className="grid grid-cols-2 divide-x divide-line border-y border-line">
                <div className="min-w-0 p-3 space-y-1">
                  <div className="truncate text-xs font-extrabold text-white">
                    {override?.spectatorStatus?.homeName ?? home.name}
                  </div>
                  <div
                    className={`text-[11px] font-bold ${
                      override?.spectatorStatus?.homeLocked
                        ? 'text-emerald-300'
                        : 'text-amber-300'
                    }`}
                  >
                    {override?.spectatorStatus?.homeLocked ? '전술 확정' : '전술 수정 중'}
                  </div>
                </div>
                <div className="min-w-0 p-3 space-y-1">
                  <div className="truncate text-xs font-extrabold text-white">
                    {override?.spectatorStatus?.awayName ?? away.name}
                  </div>
                  <div
                    className={`text-[11px] font-bold ${
                      override?.spectatorStatus?.awayLocked
                        ? 'text-emerald-300'
                        : 'text-amber-300'
                    }`}
                  >
                    {override?.spectatorStatus?.awayLocked ? '전술 확정' : '전술 수정 중'}
                  </div>
                </div>
              </div>
              {override?.waitingForOpponentLabel && (
                <div className="break-keep text-xs font-semibold text-slate-400">
                  {override.waitingForOpponentLabel}
                </div>
              )}
            </div>
          )}

          {/* UNIFIED LOCKER ROOM PANEL (45' Halftime, 90' Extra Time Break, 105' ET Halftime) */}
          {isLockerPhase && !isSpectator && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="lg:col-span-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-10 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-canvas">
                      <PixelManagerAvatar
                        avatar={state.manager.avatar}
                        clubPrimaryColor={state.userClub.primaryColor}
                        clubSecondaryColor={state.userClub.secondaryColor}
                        size={28}
                      />
                    </div>
                    <div className="min-w-0">
                      <h3 className="break-keep text-sm font-extrabold tabular-nums text-white">
                        {formatManagerTitle(state.manager.name)} ·{' '}
                        {phase === 'halftime'
                          ? '하프타임 라커룸'
                          : phase === 'extra_time_break'
                            ? '연장 앞둔 라커룸'
                            : '연장 하프타임 라커룸'}
                      </h3>
                      <p className="break-keep text-[11px] text-slate-400">
                        {isEtBreakPhase
                          ? '교체 1장 추가(최대 6명) · 전술 수정 · 승부차기 대비'
                          : '전술 수정 · 자리 바꾸기 · 교체'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowTacticsGuide(true)}
                      className="btn-ghost min-h-9 border-sky-500/35 px-2.5 text-[11px] text-sky-200 hover:bg-sky-500/10"
                    >
                      <BookOpen className="w-3 h-3" />
                      전술 도감
                    </button>
                  </div>
                </div>

                {renderTouchlineConsole('locker')}

                {/* Halftime Locker Room Sub-Tab Switcher (Solo mode: Team Tactics & Coach vs Player-Centric Tactics) */}
                {canEditPlayerTactics && lockerRoleConfig && (
                  <div className="grid grid-cols-2 gap-1 rounded-md border border-line bg-canvas p-1 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setLockerTab('team')}
                      className={`inline-flex min-h-9 min-w-0 items-center justify-center gap-1.5 rounded px-2 py-1.5 font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        lockerTab === 'team'
                          ? 'bg-hover text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 shrink-0 text-emerald-300" />
                      <span className="truncate">팀 전술 · 수석코치</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLockerTab('player')}
                      className={`inline-flex min-h-9 min-w-0 items-center justify-center gap-1.5 rounded px-2 py-1.5 font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        lockerTab === 'player'
                          ? 'bg-hover text-sky-100'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <UserCog className="w-3.5 h-3.5 shrink-0 text-sky-300" />
                      <span className="truncate">선수 전술</span>
                      <span className="rounded bg-sky-500/20 px-1.5 py-px font-mono text-[11px] font-black text-sky-200 tabular-nums">
                        {lockerRoleConfig.individualRoles.length}/{MAX_INDIVIDUAL_ROLES}
                      </span>
                    </button>
                  </div>
                )}

                {canEditPlayerTactics && lockerRoleConfig && lockerTab === 'player' ? (
                  <PlayerTacticsPanel
                    playerTactics={lockerRoleConfig}
                    starters={state.starters}
                    bench={state.bench}
                    formation={state.formation}
                    activeTactic={selectedTactic}
                    managerTraitId={state.manager.traitId}
                    locked={isLockerLocked}
                    hidesGrowth={Boolean(override)}
                    hidesSubPolicy={override?.hidesSubPolicy}
                    nextOpponent={{
                      opponent: {
                        ...oppClub,
                        formation: oppFormation,
                        defaultTactic: oppTactic,
                      },
                      opponentRoster: oppRoster,
                      opponentManagerOverride: oppManager,
                      isHome: halftime.isUserHome,
                    }}
                    defaultSection={
                      isEtBreakPhase ? 'focal_setpiece' : 'roles'
                    }
                    externalPickerPlayerId={htRolePickerPlayerId}
                    onClearExternalPicker={() => setHtRolePickerPlayerId(null)}
                    focusedPlayerIds={!override ? gameCtx.state.season?.focusedDevelopmentPlayerIds : undefined}
                    roleFamiliarity={!override ? gameCtx.state.season?.roleFamiliarity : override.myRoleFamiliarity}
                    onSetPlayerIndividualRole={(playerId, roleId) =>
                      editPlayerTactics({ kind: 'role', playerId, roleId })
                    }
                    onSetFocalPoint={(focalPoint) => editPlayerTactics({ kind: 'focal', focalPoint })}
                    onSetSetPieceTaker={(setPiece, playerId) =>
                      editPlayerTactics({ kind: 'set_piece', setPiece, playerId })
                    }
                    onSetSubstitutionPolicy={(patch) => editPlayerTactics({ kind: 'sub_policy', patch })}
                    onResetPlayerTactics={() => editPlayerTactics({ kind: 'reset' })}
                  />
                ) : (
                <>
                {/* Assistant Coach Tactical Analysis + Recommended Subs (HT or ET Briefing) */}
                <div className="rounded-lg border border-amber-500/30 bg-amber-950/15 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1">
                      <span className="hud-title hud-title--gold text-xs">
                        {isEtBreakPhase && extraTimeBriefing
                          ? extraTimeBriefing.headline
                          : '수석코치 전반 분석'}
                      </span>
                      <InfoHelpButton title="라커룸 교체 방법" items={LOCKER_SUB_HELP} />
                    </div>
                    <span
                      className="hud-chip border-amber-400/30 bg-amber-500/15 text-amber-200"
                      title={
                        override?.opponentManagerOverride?.isHuman
                          ? oppManager.name
                          : `${oppManager.name} (OVR ${oppManager.ovr})`
                      }
                    >
                      상대 {TACTICS[oppTactic].shortName} · {formatFormationShort(oppFormation)}
                    </span>
                  </div>

                  {isEtBreakPhase && extraTimeBriefing ? (
                    <div className="space-y-2">
                      <div className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-slate-200">
                        <span className="min-w-0 break-keep">{extraTimeBriefing.summaryLine}</span>
                        <InfoHelpButton title="수석코치 연장 브리핑" items={extraTimeBriefing.adviceLines} />
                      </div>

                      {extraTimeBriefing.exhaustedPlayers.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[11px] font-bold text-rose-300">
                            지친 선수 · 체력
                          </span>
                          {extraTimeBriefing.exhaustedPlayers.map((ep) => (
                            <span
                              key={`exh-${ep.name}`}
                              className="whitespace-nowrap rounded border border-rose-500/35 bg-rose-500/10 px-1.5 py-0.5 text-[11px] font-bold text-rose-200 tabular-nums"
                            >
                              {ep.name} {ep.staminaPct}%
                            </span>
                          ))}
                        </div>
                      )}

                      {extraTimeBriefing.recommendedPkKickers.length > 0 && (
                        <div className="rounded-md border border-purple-500/30 bg-purple-950/20 px-2.5 py-1.5">
                          <div
                            title="결정력과 OVR이 높은 순"
                            className="text-[11px] font-bold text-purple-200 mb-1"
                          >
                            승부차기 키커 추천
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {extraTimeBriefing.recommendedPkKickers.map((k, idx) => (
                              <span
                                key={`pk-rec-${k.name}-${idx}`}
                                className="whitespace-nowrap rounded bg-slate-400/8 px-1.5 py-0.5 text-[11px] text-slate-200 tabular-nums"
                              >
                                <span className="text-purple-300 font-bold mr-1">
                                  {idx + 1}.
                                </span>
                                {k.name}{' '}
                                <span className="text-slate-400">공격 {k.att}</span>
                                {k.onBench && (
                                  <span className="ml-1 rounded border border-line-strong px-1 text-slate-300">벤치</span>
                                )}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="break-keep text-xs leading-relaxed text-slate-300">
                      {halftimeHintText}
                    </p>
                  )}

                  {coachRecommendations.length > 0 ? (
                    <div className="space-y-2 pt-2 border-t border-amber-500/20">
                      {coachRecommendations.map((rec) => {
                        const inStyle = rec.inPlayer.playstyles[0]
                          ? PLAYSTYLES[rec.inPlayer.playstyles[0]]?.shortName
                          : null;
                        return (
                          <div
                            key={rec.id}
                            className="rounded-md bg-panel p-2.5 space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span className="hud-chip border-sky-400/30 bg-sky-500/20 text-sky-200">
                                  {rec.badge}
                                </span>
                                <span className="font-bold text-rose-300 tabular-nums">
                                  <span className="line-through">{rec.outPlayer.name}</span> 체력{' '}
                                  {rec.outStaminaPct}% · OVR {rec.outPlayer.ovr}
                                </span>
                                <span className="text-slate-500">→</span>
                                <span className="font-extrabold text-emerald-300 tabular-nums">
                                  {rec.inPlayer.name} OVR {rec.inPlayer.ovr}
                                </span>
                                {inStyle && (
                                  <span className="hud-chip border-emerald-500/25 bg-emerald-500/10 text-emerald-200">
                                    {inStyle}
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={isLockerLocked || subsRemaining <= 0}
                                onClick={() =>
                                  handleApplyCoachRecommendation(
                                    rec.starterIndex,
                                    rec.benchIndex,
                                  )
                                }
                                className="btn-ghost min-h-9 border-emerald-500/50 px-2.5 text-[11px] text-emerald-300 hover:bg-emerald-500/10"
                              >
                                <UserCheck className="w-3 h-3" />
                                추천 적용
                              </button>
                            </div>
                            <p className="break-keep text-[11px] leading-relaxed text-slate-400">
                              {rec.reason}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="break-keep pt-2 border-t border-amber-500/20 text-[11px] text-slate-400">
                      {subsRemaining <= 0
                        ? `교체 ${maxSubsAllowed}장을 다 썼습니다 · 자리만 바꿀 수 있음`
                        : override?.disableLiveSub && !isEtBreakPhase
                          ? `추천 교체 없음 · ${subsRemaining}장 남음 · 후반에는 교체 불가`
                          : `추천 교체 없음 · ${subsRemaining}장 남음`}
                    </div>
                  )}
                </div>

                {/* Tactic & Formation Controls (Unified v5.0 Engine UI — consistent with Pre-Match) */}
                <div className="rounded-lg border border-line bg-canvas p-3 sm:p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                    <span className="hud-title">
                      {phase === 'halftime'
                        ? '후반전 전술'
                        : phase === 'extra_time_break'
                          ? '연장 전반 전술'
                          : '연장 후반 전술'}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-400 tabular-nums">
                      {isWizard && phase === 'halftime' && (
                        <span className="hud-chip border-amber-400/40 bg-amber-500/15 text-amber-200">
                          지금 바꾸면 효과 1.8배
                        </span>
                      )}
                      {state.manager.traitId === 'super_sub' && (
                        <span className="hud-chip border-pink-400/40 bg-pink-500/15 text-pink-200">
                          후반 조커 OVR +3.0
                        </span>
                      )}
                      {TACTICS[selectedTactic].shortName} · {htTacticFits[selectedTactic]}%
                    </span>
                  </div>

                  {/* Unified 1-Line Fit % + 5-Zone Summary + Interactive ? Help */}
                  <UnifiedTacticsStrip matchup={htUnifiedMatchup} isHalftime />

                  <div className="grid grid-cols-5 gap-1">
                    {TACTIC_LIST.map((t) => {
                      const active = selectedTactic === t.id;
                      const fitPct = htTacticFits[t.id];
                      const isRec = recommendedTactic === t.id;
                      const htLocked = Boolean(override?.waitingForOpponentLabel);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          disabled={htLocked}
                          onClick={() => {
                            if (!htLocked) setSelectedTactic(t.id);
                          }}
                          title={`${t.shortName} (라인업 완성도 ${fitPct}%${isRec ? ' · 수석코치 추천' : ''})`}
                          className={`relative min-h-9 min-w-0 rounded-md border py-1.5 px-1 text-center transition-colors duration-150 ${
                            htLocked ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
                          } ${
                            active
                              ? 'border-emerald-400/60 bg-emerald-500/15 text-white font-extrabold'
                              : isRec
                                ? 'bg-raised text-slate-200 border-amber-400/45 hover:border-amber-400/70 font-bold'
                                : 'bg-raised text-slate-400 border-line hover:border-line-strong hover:text-slate-200 font-bold'
                          }`}
                        >
                          {isRec && (
                            <span aria-hidden="true" className="pointer-events-none absolute right-0 top-0 text-[10px] leading-none text-amber-300">★</span>
                          )}
                          <div className="truncate text-[11px] leading-tight">
                            {t.shortName}
                          </div>
                          <div
                            className={`mt-0.5 truncate text-[11px] font-bold tabular-nums ${
                              active
                                ? 'text-emerald-300'
                                : fitPct >= 84
                                  ? 'text-emerald-400'
                                  : fitPct >= 74
                                    ? 'text-slate-400'
                                    : 'text-rose-400'
                            }`}
                          >
                            {fitPct}%
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-2 border-t border-line space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                      <span className="font-bold text-white">
                        {isEtBreakPhase ? '연장 포메이션' : '후반 포메이션'}
                      </span>
                      <button
                        type="button"
                        disabled={Boolean(override?.waitingForOpponentLabel)}
                        onClick={handleHalftimeQuickBestXi}
                        title="지금 뛰는 11명을 고른 포메이션에 맞춰 다시 세웁니다"
                        className="btn-ghost min-h-9 border-emerald-500/45 px-2.5 text-[11px] text-emerald-300 hover:bg-emerald-500/10"
                      >
                        <Wand2 className="w-3 h-3" />
                        자리 자동 배치
                      </button>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
                      {FORMATION_LIST.map((f) => {
                        const htLocked = Boolean(override?.waitingForOpponentLabel);
                        return (
                          <button
                            key={f.id}
                            type="button"
                            disabled={htLocked}
                            title={f.name}
                            onClick={() => {
                              if (!htLocked) changeFormation(f.id);
                            }}
                            className={`min-h-9 rounded-md border py-1.5 px-1 text-[11px] font-bold tabular-nums truncate transition-colors duration-150 ${
                              htLocked ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
                            } ${
                              state.formation === f.id
                                ? 'border-sky-400/55 bg-sky-500/15 text-white'
                                : 'bg-raised text-slate-400 border-line hover:border-line-strong hover:text-slate-200'
                            }`}
                          >
                            {f.id === '4-4-2-diamond'
                              ? '4-4-2◇'
                              : f.id === '3-5-2-dm'
                                ? '3-5-2 DM'
                                : f.id}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
                </>
                )}

                {htNotice && (
                  <div className="flex items-center justify-between gap-2 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-200">
                    <span className="break-keep">✓ {htNotice}</span>
                    <button
                      type="button"
                      onClick={() => setHtNotice(null)}
                      aria-label="알림 지우기"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="hidden lg:block">
                {override?.waitingForOpponentLabel ? (
                  <div className="flex w-full items-center justify-center gap-2 break-keep rounded-lg border border-sky-500/40 bg-sky-950/35 px-3 py-3 text-sm font-extrabold text-sky-200">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-sky-400 animate-pulse" />
                    {override.waitingForOpponentLabel}
                  </div>
                ) : (
                  <button
                    id={
                      phase === 'halftime'
                        ? 'start-second-half-btn'
                        : phase === 'extra_time_break'
                          ? 'start-extra-time-btn'
                          : 'start-et-second-half-btn'
                    }
                    type="button"
                    onClick={
                      phase === 'halftime'
                        ? handleStartSecondHalf
                        : phase === 'extra_time_break'
                          ? handleStartExtraTime
                          : handleStartEtSecondHalf
                    }
                    className="btn-primary w-full gap-2 py-3 text-sm tabular-nums"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    {phase === 'halftime'
                      ? '후반전 시작'
                      : phase === 'extra_time_break'
                        ? '연장 전반 시작'
                        : '연장 후반 시작'}
                  </button>
                )}
                </div>
              </div>

              <div className="lg:col-span-6 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="hud-title tabular-nums">
                    선수 교체 {subsUsed}/{maxSubsAllowed}
                    {isEtBreakPhase ? ' (연장 +1)' : ''} · 선발끼리는 횟수 제한 없음
                  </span>
                  {swapPick && (
                    <button
                      type="button"
                      onClick={() => setSwapPick(null)}
                      className="tap-pad shrink-0 whitespace-nowrap px-1 font-bold text-amber-300 underline-offset-2 hover:text-amber-200 hover:underline cursor-pointer"
                    >
                      취소
                    </button>
                  )}
                </div>
                {mySentOffNames && (
                  <p className="break-keep text-[11px] font-bold text-rose-300">퇴장 {mySentOffNames} · 교체 불가</p>
                )}
                <PitchBoard
                  formation={state.formation}
                  starters={state.starters}
                  bench={state.bench}
                  chemistry={lockerChemistry}
                  managerTraitId={state.manager.traitId}
                  tactic={override ? state.defaultTactic : selectedTactic}
                  playerTactics={soloPlayerTactics}
                  staffCoachId={override ? (state.season?.staffCoach?.hiredCoachId ?? null) : undefined}
                  conditionByPlayerId={override ? state.season?.playerConditions : undefined}
                  isolateFromGameContext={Boolean(override)}
                  selectedSlot={override?.waitingForOpponentLabel ? null : swapPick}
                  missionHighlightPlayerIds={
                    'storyMode' in state && state.storyMode?.missionKeyPlayerIds?.length
                      ? new Set(state.storyMode.missionKeyPlayerIds)
                      : undefined
                  }
                  staminaByPlayerId={staminaByPlayerId}
                  disabledBenchIds={benchBlockedIdSet}
                  onSlotClick={
                    override?.waitingForOpponentLabel ? undefined : handleSlotClick
                  }
                  onSlotSwap={
                    override?.waitingForOpponentLabel ? undefined : performHalftimeSwap
                  }
                  onStarterRoleChipClick={
                    !hasSoloControls || isLockerLocked
                      ? undefined
                      : (player) => {
                          setSwapPick(null);
                          setLockerTab('player');
                          setHtRolePickerPlayerId(player.id);
                        }
                  }
                  onInspectPlayer={(player, slotSubPosition) =>
                    setInspected({ player, slotSubPosition })
                  }
                  showBench
                  showChemBreakdown={false}
                  compact
                />
              </div>
            </div>
          )}
          {/* v12.88 on a phone the start button stays at the bottom, in thumb reach, over the sub board's cards (z-20) */}
          {isLockerPhase && !isSpectator && (
            <div className="lg:hidden sticky bottom-0 z-40 -mx-1 border-t border-line bg-panel px-1 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
                    {override?.waitingForOpponentLabel ? (
                      <div className="flex w-full items-center justify-center gap-2 break-keep rounded-lg border border-sky-500/40 bg-sky-950/35 px-3 py-3 text-sm font-extrabold text-sky-200">
                        <span className="h-2 w-2 shrink-0 rounded-full bg-sky-400 animate-pulse" />
                        {override.waitingForOpponentLabel}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={
                          phase === 'halftime'
                            ? handleStartSecondHalf
                            : phase === 'extra_time_break'
                              ? handleStartExtraTime
                              : handleStartEtSecondHalf
                        }
                        className="btn-primary w-full gap-2 py-3 text-sm tabular-nums"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        {phase === 'halftime'
                          ? '후반전 시작'
                          : phase === 'extra_time_break'
                            ? '연장 전반 시작'
                            : '연장 후반 시작'}
                      </button>
                    )}
            </div>
          )}

          {/* Commentary fallback for penalties phase */}
          {phase === 'penalties' && (
            <div className="rounded-lg border border-line bg-canvas p-3">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="hud-title">경기 기록</span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {visibleEvents.length}건
                </span>
              </div>
              <div className="max-h-36 space-y-1 overflow-y-auto overscroll-contain touch-pan-y pr-1 text-xs">
                {[...visibleEvents].reverse().map((ev, idx) => {
                  const evClub = clubsById[displayTeamIdForEvent(ev, halftime.homeTeamId, halftime.awayTeamId)];
                  return (
                    <div
                      key={`${ev.minute}-${ev.type}-${idx}`}
                      className="flex items-start gap-2 rounded-md bg-slate-400/5 px-2.5 py-1.5 text-[11px] text-slate-300"
                    >
                      <span className="min-w-7 shrink-0 font-display font-bold text-slate-500 tabular-nums">
                        {formatMatchEventMinute(ev)}
                      </span>
                      {evClub && ev.type !== 'halftime' && ev.type !== 'fulltime' && ev.type !== 'kickoff' && (
                        <ClubTag
                          shortName={evClub.shortName}
                          primaryColor={evClub.primaryColor}
                          isUserTeam={evClub.id === myTeamId}
                        />
                      )}
                      <span className="min-w-0 break-keep">{ev.description}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        {/* v15.7 a phone is read from the top down: the way on is under the thumb */}
        {isPhone && commitButton && <div className="modal-footer">{commitButton}</div>}
      </div>

      {/* Locker Room Bench Substitution Safety Confirmation Modal (HT & ET) */}
      {pendingHtSubConfirm && (
        <div className="modal-backdrop fixed inset-0 z-[65] flex items-center justify-center p-4">
          <div className="modal-panel modal-scroll w-full max-w-md overflow-y-auto p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="min-w-0">
                <h4 className="modal-title modal-title--gold">
                  선수 교체를 확정할까요?
                </h4>
                <p className="mt-2 break-keep text-xs font-semibold tabular-nums text-amber-300/90">
                  빠진 선수는 이 경기에 다시 나오지 못합니다 · 교체 {subsUsed + 1}/{maxSubsAllowed}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="min-w-0 rounded-md border border-rose-500/30 bg-rose-500/5 p-2.5">
                <div className="truncate text-[11px] font-bold text-rose-300">
                  OUT · {pendingHtSubConfirm.slotLabel}
                </div>
                <div className="mt-0.5 font-extrabold text-white truncate">
                  {pendingHtSubConfirm.outPlayer.name}
                </div>
                <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
                  OVR {formatSlotOvr(pendingHtSubConfirm.outPlayer, pendingHtSubConfirm.slotSubPosition)} · 체력{' '}
                  {staminaByPlayerId[pendingHtSubConfirm.outPlayer.id] ?? 75}%
                </div>
              </div>
              <div className="min-w-0 rounded-md border border-emerald-500/30 bg-emerald-500/5 p-2.5">
                <div className="truncate text-[11px] font-bold text-emerald-300">
                  IN · 벤치
                </div>
                <div className="mt-0.5 font-extrabold text-white truncate">
                  {pendingHtSubConfirm.inPlayer.name}
                </div>
                <div className="mt-1 text-[11px] text-emerald-200/90 tabular-nums">
                  OVR {formatSlotOvr(pendingHtSubConfirm.inPlayer, pendingHtSubConfirm.slotSubPosition)} · 체력 100%
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingHtSubConfirm(null)}
                className="btn-ghost px-4 py-2 text-xs"
              >
                취소
              </button>
              <button
                id="confirm-halftime-sub-btn"
                type="button"
                onClick={confirmPendingHalftimeSub}
                className="btn-primary px-4 py-2 text-xs"
              >
                <Check className="w-4 h-4" />
                교체 확정
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live 2nd-Half Substitution Pause Overlay (Full Formation PitchBoard + Live Stamina Bars!) */}
      {liveSubOpen && (
        <div className="modal-backdrop fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-5">
          <div className="modal-panel flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden">
            <div className="modal-header shrink-0">
              <div className="min-w-0">
                <div className="flex min-w-0 items-center gap-1">
                  <h3 className="modal-title modal-title--sky">교체 · 위치 변경</h3>
                  <InfoHelpButton title="교체 · 위치 변경" items={LIVE_SUB_HELP} align="left" />
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <span className="hud-chip border-sky-400/40 bg-sky-500/15 text-sky-200">
                    {minute}&apos; 일시정지
                  </span>
                  <span className="text-[11px] font-semibold tabular-nums text-slate-400">
                    남은 교체 {subsRemaining - pendingLiveSubs.length} / {maxSubsAllowed}
                  </span>
                  {mySentOffNames && (
                    <span className="break-keep text-[11px] font-bold text-rose-300">퇴장 {mySentOffNames} · 교체 불가</span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={closeLiveSubPanel}
                className="modal-close self-start"
                aria-label="닫기"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5 space-y-3">
              {/* Stamina Legend + Auto-restore notice */}
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md bg-canvas px-3 py-2 text-[11px] text-slate-400">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                  <span className="text-emerald-300 font-bold">체력 70% 이상 정상</span>
                  <span className="text-yellow-300">55~69% OVR -1.5</span>
                  <span className="text-orange-300">40~54% -3.5</span>
                  <span className="text-rose-400 font-bold">39% 이하 -6.0</span>
                </div>
              </div>

              {(pendingLiveSubs.length > 0 || hasDraftLineupChanges) && (
                <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/20 p-3 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold tabular-nums text-emerald-300">
                    <span>
                      {pendingLiveSubs.length > 0
                        ? `교체 대기 ${pendingLiveSubs.length}명`
                        : '자리 바꿈 대기 중'}
                    </span>
                    {hasDraftLineupChanges && pendingLiveSubs.length === 0 && (
                      <span className="hud-chip border-sky-400/30 bg-sky-500/20 text-sky-200">
                        교체로 세지 않음
                      </span>
                    )}
                  </div>
                  {pendingLiveSubs.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {pendingLiveSubs.map((sub, idx) => (
                        <span
                          key={`${sub.outPlayerId}-${sub.inPlayerId}`}
                          className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-panel py-0.5 pl-2.5 pr-1 text-xs"
                        >
                          <span className="text-rose-300 line-through">
                            {sub.outPlayerName}
                          </span>
                          <span className="text-slate-500">→</span>
                          <span className="font-bold text-emerald-300">
                            {sub.inPlayerName}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemovePendingSub(idx)}
                            aria-label={`${sub.inPlayerName} 교체 빼기`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded text-slate-500 hover:text-rose-400 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <PitchBoard
                formation={state.formation}
                starters={draftStarters}
                bench={draftBench}
                chemistry={draftChemistry}
                managerTraitId={state.manager.traitId}
                tactic={override ? state.defaultTactic : userActiveTactic}
                staffCoachId={override ? (state.season?.staffCoach?.hiredCoachId ?? null) : undefined}
                conditionByPlayerId={override ? state.season?.playerConditions : undefined}
                isolateFromGameContext={Boolean(override)}
                selectedSlot={liveSubPick}
                missionHighlightPlayerIds={
                  'storyMode' in state && state.storyMode?.missionKeyPlayerIds?.length
                    ? new Set(state.storyMode.missionKeyPlayerIds)
                    : undefined
                }
                staminaByPlayerId={staminaByPlayerId}
                disabledBenchIds={draftDisabledBenchIds}
                onSlotClick={handleDraftSlotClick}
                onSlotSwap={performDraftLiveSubSwap}
                onInspectPlayer={(player, slotSubPosition) =>
                  setInspected({ player, slotSubPosition })
                }
                showBench
                showChemBreakdown={false}
                compact
              />
            </div>

            <div className="modal-footer shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setPendingLiveSubs([]);
                  setLiveSubPick(null);
                  setLiveSubOpen(false);
                }}
                className="btn-ghost px-4 py-2 text-xs"
              >
                취소 · 경기 재개
              </button>
              <button
                type="button"
                disabled={pendingLiveSubs.length === 0 && !hasDraftLineupChanges}
                onClick={handleConfirmLiveSubs}
                className="btn-primary px-4 py-2 text-xs tabular-nums"
              >
                <Check className="w-4 h-4" />
                {pendingLiveSubs.length > 0
                  ? `교체 확정 (${pendingLiveSubs.length}명) · 경기 재개`
                  : '자리 변경 확정 · 경기 재개'}
              </button>
            </div>
          </div>
        </div>
      )}

      <PlayerDetailModal
        player={inspected?.player ?? null}
        slotSubPosition={inspected?.slotSubPosition}
        managerTraitId={state.manager.traitId}
        slotSynergy={
          inspected
            ? (() => {
                const idx = state.starters.findIndex(
                  (p) => p?.id === inspected.player.id,
                );
                return idx >= 0 ? chemistry.slotSynergies?.[idx] ?? null : null;
              })()
            : null
        }
        seasonStats={
          inspected
            ? allStats[inspected.player.id] ??
              allStats[`user::${inspected.player.id}`] ??
              null
            : null
        }
        condition={
          override && inspected
            ? (state.season?.playerConditions?.[inspected.player.id] ?? null)
            : null
        }
        ignoreSeasonCondition={Boolean(override)}
        onClose={() => setInspected(null)}
      />

      <TacticsGuideModal
        open={showTacticsGuide}
        onClose={() => setShowTacticsGuide(false)}
      />
    </div>
  );
}
