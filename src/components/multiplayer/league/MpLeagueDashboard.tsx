import {
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Dumbbell,
  FastForward,
  HeartPulse,
  Loader2,
  LogOut,
  Pause,
  Shield,
  Swords,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  evaluateManagerFitDetail,
  MANAGER_TRAITS,
} from '../../../data/managerTraits';
import { formatFormationShort } from '../../../data/formations';
import { MAX_FOCUSED_DEVELOPMENT_PLAYERS } from '../../../engine/awakeningEngine';
import { resolveMpActiveOverlayModal } from '../../../engine/blockingModalGate';
import {
  isMpBigMatch,
  isMpInjuryAlertBlocking,
  isMpLosingStreak,
  MP_UCL_LEG2_AUTO_READY_SECONDS,
  resolveMpUclKoPrepMode,
} from '../../../engine/mpLeaguePopupPolicy';
import {
  buildFfpPenaltyHelpItems,
  formatFfpBadgeSummary,
  isFfpEmbargoWindow,
} from '../../../engine/budgetEngine';
import { calculateChemistry, calculateTeamRatings } from '../../../engine/chemistryEngine';
import { formatMoraleLabel } from '../../../engine/conditionEngine';
import { getLeagueById } from '../../../engine/dataLoader';
import {
  buildMpAwakeningSeenKey,
  hydrateMpSquadWithAwakenings,
} from '../../../engine/mpLeagueEngine';
import {
  evaluateTacticalExposure,
  EXPOSURE_WARNING_THRESHOLD,
} from '../../../engine/tacticalAdaptationEngine';
import { getNextTransferWindowRound } from '../../../engine/transferEngine';
import { UCL_STAGE_LABELS } from '../../../engine/uclEngine';
import { ModalBodyLock } from '../../../hooks/useBodyScrollLock';
import type { DomesticCupState } from '../../../types/cup';
import type { StaffCoachId } from '../../../types/game';
import type { Club, PlayerSeasonStats, StandingRow } from '../../../types/league';
import type {
  MpH2HRecord,
  MpHumanLive,
  MpLeagueHuman,
  MpLeagueLive,
  MpLeagueLockReason,
  MpLiteMatch,
  MpSquadInput,
} from '../../../types/mpLeague';
import {
  getMpLeagueLockRemainingMs,
  MP_LEAGUE_AUTO_MS_OPTIONS,
  MP_LEAGUE_LOCK_LABELS,
} from '../../../types/mpLeague';
import type { MpRoomPlayerRow } from '../../../types/multiplayer';
import type { Player } from '../../../types/player';
import type { UclKnockoutStage } from '../../../types/ucl';
import { resolvePlayerById } from '../../../utils/playerLookup';
import { AwakeningCelebrationModal } from '../../common/AwakeningCelebrationModal';
import { AwakeningPremonitionModal } from '../../common/AwakeningPremonitionModal';
import { ClubSquadModal } from '../../common/ClubSquadModal';
import { FfpOpeningNoticeModal } from '../../common/FfpOpeningNoticeModal';
import { InfoHelpButton } from '../../common/InfoHelpButton';
import { TwoTapConfirmButton } from '../../common/TwoTapConfirmButton';
import { InjuryAlertModal } from '../../common/InjuryAlertModal';
import { ManagerEventModal } from '../../common/ManagerEventModal';
import type { SlotRef } from '../../common/PitchBoard';
import { PixelManagerAvatar } from '../../common/PixelManagerAvatar';
import { PixelTrophySvg } from '../../common/PixelTrophySvg';
import { PlayerDetailModal } from '../../common/PlayerDetailModal';
import { StaffCoachBadge } from '../../common/StaffCoachBadge';
import { StaffCoachHireModal } from '../../common/StaffCoachHireModal';
import { TacticalAdaptationModal } from '../../common/TacticalAdaptationModal';
import { CupBracketView } from '../../league/CupBracketView';
import { LeagueLeadersSideCard } from '../../league/LeagueLeadersSideCard';
import { StandingsTable } from '../../league/StandingsTable';
import {
  UclBracketTree,
  type LiveTieOverlay,
  type UclBracketParticipant,
} from '../../ucl/UclBracketTree';
import { UclLeaguePhaseStandingsModal } from '../../ucl/UclLeaguePhaseStandingsModal';
import { UclMilestoneModal } from '../../ucl/UclMilestoneModal';
import { MpLeagueSeasonSummary } from './MpLeagueSeasonSummary';
import { MpLeagueSquadEditor } from './MpLeagueSquadEditor';
import { MpLeagueTransferModal } from './MpLeagueTransferModal';
import type { MpCounterTradePayload } from './MpLeagueTransferModal';
import {
  hasPlayableTickerMatches,
  isMpTickerPlayed,
  MpLiveTicker,
} from './MpLiveTicker';
import { MpUclMatchPreviewModal } from './MpUclMatchPreviewModal';
import { MpAutoReadyCountdown } from './MpAutoReadyCountdown';
import { MpWaitCountdown } from './MpWaitCountdown';
import { MpUclMulticastBoard } from './MpUclMulticastBoard';
import {
  MpCupChampionPopup,
  SideUclKnockoutCard,
  SideUclStandings,
  uclZoneOf,
} from './MpUclSidePanel';
import { buildUclViewForViewer, reachedUclMilestone } from './mpUclView';
import type { MpUclMilestone } from './mpUclView';
import { areLiveTieOverlaysEqual } from '../../../utils/liveTieOverlayEquality';
import { clubNameBesideManager } from '../../../utils/distinctClubNames';
import { formatManagerTitle } from '../../../utils/managerTitle';
import { describeMatchStage } from '../../../utils/matchStage';
import { LEAGUE_SHORT_LABELS } from '../../../data/leagueShortLabels';

const LEAGUE_LABEL = LEAGUE_SHORT_LABELS;

/** "서연·도윤 감독" — one title for the whole list, never doubled on a nickname that already has it. */
function formatManagerList(names: string[]): string {
  return `${names.map((n) => n.trim().replace(/\s*감독$/, '')).join('·')} 감독`;
}

const UCL_KO_STEPS: { id: UclKnockoutStage; label: string }[] = [
  { id: 'playoff', label: 'PO' },
  { id: 'r16', label: '16강' },
  { id: 'qf', label: '8강' },
  { id: 'sf', label: '4강' },
  { id: 'final', label: '결승' },
];

type DashTab = 'results' | 'cup' | 'ucl' | 'lp_table' | 'domestic';
type MobileSection = 'main' | 'table' | 'leaders';

const SEEN_POPUPS_STORAGE_KEY = 'rtt_mp_seen_popups_v1';

function loadPersistedSeenPopups(): string[] {
  try {
    const raw = window.localStorage.getItem(SEEN_POPUPS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}

/** Popups already displayed for this room/season/player (persisted in localStorage + memory). */
const seenPopups = new Set<string>(loadPersistedSeenPopups());

export function markMpPopupSeen(key: string): void {
  if (seenPopups.has(key)) return;
  seenPopups.add(key);
  try {
    const recent = Array.from(seenPopups).slice(-40);
    window.localStorage.setItem(SEEN_POPUPS_STORAGE_KEY, JSON.stringify(recent));
  } catch {
    // Ignore storage quota/private mode errors
  }
}

export function hasMpPopupBeenSeen(key: string): boolean {
  return seenPopups.has(key);
}

interface MpLeagueDashboardProps {
  roomCode: string;
  live: MpLeagueLive;
  players: MpRoomPlayerRow[];
  playerId: string;
  isHost: boolean;
  onlinePlayerIds: string[];
  connectionStatus: 'connecting' | 'connected' | 'reconnecting';
  mySquad: MpSquadInput | null;
  ackKeys: string[];
  optimisticAcks?: Record<string, string[]>;
  actionBusy: boolean;
  editorOpen: boolean;
  /** v12.77 the squad editor's save is still on its way (the leg-2 auto-ready waits for it) */
  squadSaving?: boolean;
  dismissedResolutionKey: string | null;
  tickerDoneKey: string | null;
  onTickerDoneKey: (key: string) => void;
  hiddenEventKey: string | null;
  activeEventKey: string | null;
  hostMissing: boolean;
  /** v12.77 retries reading the host's saved season */
  onRetryHostLoad?: () => void;
  /** v12.65: guests see a status line while the host's device is away (the room only moves on the host) */
  hostPlayerId?: string;
  errorMsg: string | null;
  tacticSavedNotice?: boolean;
  onOpenEditor: () => void;
  onCloseEditor: () => void;
  onSaveSquad: (next: MpSquadInput) => void;
  onSaveSquadAsync?: (next: MpSquadInput) => Promise<void>;
  onAck: (key: string) => void;
  onEventChoice: (choiceId: string) => void;
  onDismissResolution: (key: string) => void;
  onInjuryAck: () => void;
  onTradeAccept: (offerId: string) => void;
  onTradeReject: (offerId: string) => void;
  onTradeCounter: (payload: MpCounterTradePayload) => void;
  onHireStaffCoach?: (coachId: StaffCoachId) => void;
  onSkipStaffCoach?: () => void;
  onDismissFfpNotice?: () => void;
  onDismissAdaptationAlert?: () => void;
  onDismissAwakeningAlert?: (playerId?: string) => void;
  onDismissPremonitionAlert?: (playerId?: string) => void;
  onToggleFocusedPlayer?: (playerId: string) => void;
  onSetAutoMs: (ms: number) => void;
  onForceResume: () => void;
  /** v15.4 host: play on at a wait step without the friends who have not answered */
  onForceWaitStep?: (flowKey: string) => void;
  onLeaveRoom: () => void;
}

interface LiveViewData {
  standings: StandingRow[];
  cup: DomesticCupState | null;
  uclStandings: StandingRow[];
  byClub: Record<string, MpHumanLive>;
  lastRound: MpLeagueLive['lastRound'];
  cupNews: MpLiteMatch[];
  uclLastScores: MpLiteMatch[];
  topScorers: PlayerSeasonStats[];
  topAssisters: PlayerSeasonStats[];
  uclTopScorers: PlayerSeasonStats[];
  uclTopAssisters: PlayerSeasonStats[];
}

function resultTone(m: MpLiteMatch, clubId: string): string {
  const isHome = m.homeTeamId === clubId;
  const gf = isHome ? m.homeGoals : m.awayGoals;
  const ga = isHome ? m.awayGoals : m.homeGoals;
  const won = m.etWinnerId ? m.etWinnerId === clubId : gf > ga;
  const lost = m.etWinnerId ? m.etWinnerId !== clubId : gf < ga;
  if (won) return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
  if (lost) return 'bg-rose-500/15 text-rose-300 border-rose-500/35';
  return 'bg-hover/40 text-slate-300 border-slate-600/50';
}

const ScoreLine = memo(function ScoreLine({
  m,
  clubsById,
  humanIds,
}: {
  m: MpLiteMatch;
  clubsById: Record<string, Club>;
  humanIds: Set<string>;
}) {
  const home = clubsById[m.homeTeamId];
  const away = clubsById[m.awayTeamId];
  const friendly = humanIds.has(m.homeTeamId) || humanIds.has(m.awayTeamId);
  return (
    <div
      className={`flex items-center justify-between gap-2 rounded-md border px-2 py-1 text-[11px] ${
        m.isH2H
          ? 'border-amber-400/40 bg-amber-500/10'
          : friendly
            ? 'border-emerald-500/30 bg-emerald-500/8'
            : 'border-line bg-canvas'
      }`}
    >
      <span
        className={`flex-1 truncate text-right font-bold ${
          humanIds.has(m.homeTeamId) ? 'text-white' : 'text-slate-400'
        }`}
      >
        {home?.shortName ?? '-'}
      </span>
      <span className="font-mono font-black text-white tabular-nums">
        {m.homeGoals}:{m.awayGoals}
        {m.penalties && <span className="ml-0.5 text-[10px] text-amber-300">PK</span>}
      </span>
      <span
        className={`flex-1 truncate font-bold ${
          humanIds.has(m.awayTeamId) ? 'text-white' : 'text-slate-400'
        }`}
      >
        {away?.shortName ?? '-'}
      </span>
    </div>
  );
});

/** Compact side league table with UCL & relegation cutlines matching original StandingsTable tone. */
interface MpLockNote {
  playerId: string;
  nickname: string;
  reason: MpLeagueLockReason;
  sinceMs: number;
  offline: boolean;
}

/**
 * v12.77: the lock countdown ticks here, not in the whole dashboard (a 1 Hz state in the
 * 2.9k-line dashboard re-rendered every table, card and chip once a second while a lock was held).
 */
const MpLockNotesText = memo(function MpLockNotesText({ notes }: { notes: MpLockNote[] }) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <>
      {notes
        .map((n) => {
          const leftSec = Math.ceil(getMpLeagueLockRemainingMs(n.reason, n.sinceMs, nowMs) / 1000);
          const countdown =
            leftSec > 0
              ? ` · ${Math.floor(leftSec / 60)}:${String(leftSec % 60).padStart(2, '0')}`
              : ' · 곧 진행';
          return `${n.nickname}님 ${MP_LEAGUE_LOCK_LABELS[n.reason]}${countdown}`;
        })
        .join(' · ')}
    </>
  );
});

const SideStandings = memo(function SideStandings({
  standings,
  humans,
  myClubId,
  uclSpots = 4,
  relegationSpots = 3,
}: {
  standings: StandingRow[];
  humans: MpLeagueHuman[];
  myClubId: string | null;
  uclSpots?: number;
  relegationSpots?: number;
}) {
  const humanByClub = new Map(humans.map((h) => [h.clubId, h]));
  const relegationStart = standings.length - relegationSpots;
  return (
    <div className="rounded-lg border border-line bg-panel overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-line px-2.5 py-2 text-[11px]">
        <span className="hud-title whitespace-nowrap">리그 순위표</span>
        <div className="flex items-center gap-2 text-[10px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
            UCL
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
            강등
          </span>
        </div>
      </div>
      <div className="grid grid-cols-[18px_minmax(0,1fr)_20px_18px_18px_18px_24px_24px] items-center gap-0.5 sm:gap-1 border-b border-line px-2 py-1 text-[10px] font-bold text-slate-500">
        <span>#</span>
        <span>구단</span>
        <span className="text-center">경</span>
        <span className="text-center text-emerald-400">승</span>
        <span className="text-center">무</span>
        <span className="text-center text-rose-400">패</span>
        <span className="text-center">득실</span>
        <span className="text-center text-slate-300">승점</span>
      </div>
      {standings.map((r, idx) => {
        const human = humanByClub.get(r.teamId);
        const isMine = r.teamId === myClubId;
        const uclCut = idx === uclSpots - 1;
        const relCut = idx === relegationStart - 1 && relegationSpots > 0;
        return (
          <div
            key={r.teamId}
            className={`grid grid-cols-[18px_minmax(0,1fr)_20px_18px_18px_18px_24px_24px] items-center gap-0.5 sm:gap-1 px-2 py-[3.5px] text-[10px] tabular-nums ${
              isMine
                ? 'bg-emerald-500/12'
                : human
                  ? 'bg-sky-500/8'
                  : ''
            } ${
              uclCut
                ? 'border-b border-sky-400/35'
                : relCut
                  ? 'border-b border-rose-400/35'
                  : 'border-b border-line last:border-b-0'
            }`}
          >
            <span
              className={`font-mono font-bold ${
                idx < uclSpots
                  ? 'text-sky-300'
                  : idx >= relegationStart
                    ? 'text-rose-300/85'
                    : 'text-slate-500'
              }`}
            >
              {idx + 1}
            </span>
            <span className="flex items-center gap-1 min-w-0">
              {human ? (
                <PixelManagerAvatar
                  avatar={human.avatar}
                  clubPrimaryColor={human.profile.primaryColor}
                  clubSecondaryColor={human.profile.secondaryColor}
                  size={14}
                />
              ) : (
                <span
                  className="h-2 w-2 shrink-0 rounded-full ring-1 ring-white/30"
                  style={{ backgroundColor: r.primaryColor }}
                />
              )}
              <span className={`min-w-0 break-keep font-bold leading-tight ${human ? 'text-white' : 'text-slate-300'}`}>
                {r.teamName}
              </span>
              {isMine && (
                <span className="shrink-0 rounded border border-emerald-400/50 px-1 text-[10px] font-black leading-tight text-emerald-300 whitespace-nowrap">
                  내 팀
                </span>
              )}
            </span>
            <span className="text-center text-slate-500">{r.played}</span>
            <span className="text-center font-semibold text-emerald-300/90">{r.won}</span>
            <span className="text-center text-slate-400">{r.drawn}</span>
            <span className="text-center text-rose-300">{r.lost}</span>
            <span className="text-center text-slate-400">
              {r.goalDifference > 0 ? `+${r.goalDifference}` : r.goalDifference}
            </span>
            <span className="text-center font-black text-white">{r.points}</span>
          </div>
        );
      })}
    </div>
  );
});

export function MpLeagueDashboard({
  roomCode,
  live,
  players,
  playerId,
  isHost,
  onlinePlayerIds,
  connectionStatus,
  mySquad: rawMySquad,
  ackKeys,
  optimisticAcks,
  actionBusy,
  editorOpen,
  squadSaving = false,
  dismissedResolutionKey,
  tickerDoneKey,
  onTickerDoneKey,
  hiddenEventKey,
  activeEventKey,
  hostMissing,
  onRetryHostLoad,
  hostPlayerId,
  errorMsg,
  tacticSavedNotice = false,
  onOpenEditor,
  onCloseEditor,
  onSaveSquad,
  onSaveSquadAsync,
  onAck,
  onEventChoice,
  onDismissResolution,
  onInjuryAck,
  onTradeAccept,
  onTradeReject,
  onTradeCounter,
  onHireStaffCoach,
  onSkipStaffCoach,
  onDismissFfpNotice,
  onDismissAdaptationAlert,
  onDismissAwakeningAlert,
  onDismissPremonitionAlert,
  onToggleFocusedPlayer,
  onSetAutoMs,
  onForceResume,
  onForceWaitStep,
  onLeaveRoom,
}: MpLeagueDashboardProps) {
  const [tabChoice, setTabChoice] = useState<DashTab | null>(null);
  const [mobileSection, setMobileSection] = useState<MobileSection>('main');
  const [editorInitialTab, setEditorInitialTab] = useState<'pitch' | 'training'>('pitch');
  const [openCupPopupKey, setOpenCupPopupKey] = useState<string | null>(null);
  const [openLpPopupKey, setOpenLpPopupKey] = useState<string | null>(null);
  const [openMilestoneKey, setOpenMilestoneKey] = useState<string | null>(null);
  const [summaryReviewOpen, setSummaryReviewOpen] = useState(false);
  const [minimizedTransferKey, setMinimizedTransferKey] = useState<string | null>(null);
  const [showPastUclRound, setShowPastUclRound] = useState(false);
  const [dismissedAwakeningKeys, setDismissedAwakeningKeys] = useState<string[]>([]);
  const [dismissedPremonitionKeys, setDismissedPremonitionKeys] = useState<string[]>([]);
  const [dismissedFfpKeys, setDismissedFfpKeys] = useState<string[]>([]);
  const [dismissedAdaptationKeys, setDismissedAdaptationKeys] = useState<string[]>([]);
  // v12.77 notices that wait as chips until the manager opens them
  const [openAdaptationKey, setOpenAdaptationKey] = useState<string | null>(null);
  const [openPremonitionKey, setOpenPremonitionKey] = useState<string | null>(null);
  const [uclPreviewOpenKey, setUclPreviewOpenKey] = useState<string | null>(null);
  const [castLive, setCastLive] = useState<{
    castKey: string;
    overlays: Record<string, LiveTieOverlay>;
    settled: boolean;
  } | null>(null);
  const [inspected, setInspected] = useState<{
    player: Player;
    stats?: PlayerSeasonStats | null;
  } | null>(null);
  const [inspectedHumanClubId, setInspectedHumanClubId] = useState<
    string | null
  >(null);

  const openSquadEditor = useCallback(
    (initialTab: 'pitch' | 'training' = 'pitch') => {
      setEditorInitialTab(initialTab);
      onOpenEditor();
    },
    [onOpenEditor],
  );

  const isUclStage = live.stage === 'ucl' && Boolean(live.ucl);
  const tab: DashTab = useMemo(() => {
    if (isUclStage) {
      if (
        tabChoice === 'results' ||
        tabChoice === 'domestic' ||
        tabChoice === 'ucl' ||
        tabChoice === 'lp_table'
      ) {
        return tabChoice;
      }
      return 'ucl';
    }
    if (tabChoice === 'cup' || tabChoice === 'results') return tabChoice;
    return 'results';
  }, [isUclStage, tabChoice]);

  const leagueMeta = getLeagueById(live.leagueId);
  const matchStageContext = {
    leagueName: leagueMeta.koreanName,
    cup: live.cup,
    uclCompleted: Boolean(live.ucl?.championTeamId),
  };
  const myHuman = live.humans.find((h) => h.playerId === playerId) ?? null;
  const myClubId = myHuman?.clubId ?? null;
  const humanIds = useMemo(() => new Set(live.humans.map((h) => h.clubId)), [live.humans]);
  const friendLabelByClub = useMemo(() => {
    const map: Record<string, string> = {};
    for (const h of live.humans) {
      if (h.clubId !== myClubId) {
        const nick = Array.from(h.nickname.trim()).slice(0, 2).join('');
        map[h.clubId] = nick || h.profile.shortName;
      }
    }
    return map;
  }, [live.humans, myClubId]);

  const clubsById = useMemo<Record<string, Club>>(() => {
    const map: Record<string, Club> = {};
    for (const c of live.ucl?.clubs ?? []) map[c.id] = c;
    for (const c of live.clubs) map[c.id] = c;
    return map;
  }, [live.clubs, live.ucl]);
  const rowByPlayer = (human: MpLeagueHuman) =>
    players.find((p) => p.player_id === human.playerId) ?? null;

  // Deterministic spoiler guard: while the live ticker is actively replaying, show exact pre-round snapshots;
  // the instant FT (or PK end) fires, immediately switch to live standings, cup, UCL, and leaders.
  const tickerKey = live.ticker?.key ?? null;
  const tickerHasPlayable = hasPlayableTickerMatches(live.ticker);
  const tickerPlaying = Boolean(
    tickerHasPlayable && tickerDoneKey !== tickerKey && !isMpTickerPlayed(tickerKey),
  );
  const playingClubIds = useMemo(() => {
    const set = new Set<string>();
    if (!tickerPlaying || !live.ticker) return set;
    for (const m of live.ticker.matches) {
      if (!m.instant) {
        set.add(m.homeTeamId);
        set.add(m.awayTeamId);
      }
    }
    return set;
  }, [tickerPlaying, live.ticker]);

  const view: LiveViewData = tickerPlaying
    ? {
        standings: live.ticker?.prevStandings ?? live.standings,
        cup: live.ticker?.prevCup !== undefined ? live.ticker.prevCup : live.cup,
        uclStandings: live.ticker?.prevUclStandings ?? live.ucl?.standings ?? [],
        byClub: live.byClub,
        lastRound: null,
        cupNews: [],
        uclLastScores: [],
        topScorers: live.ticker?.prevTopScorers ?? live.topScorers,
        topAssisters: live.ticker?.prevTopAssisters ?? live.topAssisters ?? [],
        uclTopScorers: live.ticker?.prevUclTopScorers ?? live.ucl?.topScorers ?? [],
        uclTopAssisters: live.ticker?.prevUclTopAssisters ?? live.ucl?.topAssisters ?? [],
      }
    : {
        standings: live.standings,
        cup: live.cup,
        uclStandings: live.ucl?.standings ?? [],
        byClub: live.byClub,
        lastRound: live.lastRound,
        cupNews: live.cupNews,
        uclLastScores: live.ucl?.lastScores ?? [],
        topScorers: live.topScorers,
        topAssisters: live.topAssisters ?? [],
        uclTopScorers: live.ucl?.topScorers ?? [],
        uclTopAssisters: live.ucl?.topAssisters ?? [],
      };

  const handleTickerDone = useCallback(
    (key: string) => {
      onTickerDoneKey(key);
    },
    [onTickerDoneKey],
  );

  const mine: MpHumanLive | null = myClubId ? live.byClub[myClubId] ?? null : null;

  const mySquad = useMemo(
    () =>
      rawMySquad
        ? hydrateMpSquadWithAwakenings(rawMySquad, mine?.awakenedPlayers)
        : null,
    [rawMySquad, mine?.awakenedPlayers],
  );

  const ffpChemPenalty = mine?.budget?.chemPenalty ?? 0;
  const hiredStaffCoachId = mine?.staffCoach?.hiredCoachId ?? null;

  const chemistry = useMemo(
    () =>
      mySquad
        ? calculateChemistry(
            mySquad.formation,
            mySquad.starters,
            mySquad.tactic,
            mySquad.managerTraitId,
            undefined,
            {
              staffCoachId: hiredStaffCoachId,
              ffpChemPenalty,
              adaptationMatches: mine?.playerAdaptationMatches,
            },
          )
        : null,
    [mySquad, hiredStaffCoachId, ffpChemPenalty, mine?.playerAdaptationMatches],
  );
  const ratings = useMemo(
    () =>
      mySquad && chemistry
        ? calculateTeamRatings(
            mySquad.formation,
            mySquad.starters,
            chemistry.total,
            mySquad.managerTraitId,
            chemistry.slotSynergies,
            mySquad.tactic,
            hiredStaffCoachId,
          )
        : null,
    [mySquad, chemistry, hiredStaffCoachId],
  );

  const myTacticalExposure = useMemo(() => {
    const history = mine?.tacticalAdaptation?.history;
    if (!mySquad || !history || history.length === 0) return null;
    return evaluateTacticalExposure({
      history,
      formation: mySquad.formation,
      tactic: mySquad.tactic,
      staffCoachId: hiredStaffCoachId,
      managerTraitId: mySquad.managerTraitId,
    });
  }, [mine?.tacticalAdaptation?.history, mySquad, hiredStaffCoachId]);

  const publicSquads = useMemo(() => {
    const map: Record<string, MpSquadInput> = {};
    for (const h of live.humans) {
      const fromSummary = live.summary?.squads?.[h.clubId];
      const p = players.find((r) => r.player_id === h.playerId)?.league_payload;
      const baseSquad: MpSquadInput | null =
        p && p.starters?.length === 11
          ? {
              managerTraitId: p.managerTraitId,
              formation: p.formation,
              tactic: p.tactic,
              starters: p.starters,
              bench: p.bench,
            }
          : fromSummary && fromSummary.starters?.length === 11
            ? fromSummary
            : null;
      if (baseSquad) {
        map[h.clubId] = hydrateMpSquadWithAwakenings(
          baseSquad,
          live.byClub[h.clubId]?.awakenedPlayers,
        );
      }
    }
    return map;
  }, [live.humans, live.byClub, live.summary?.squads, players]);

  const previewRosters = live.ucl?.knockoutPreviewRosters;
  const castSquads = useMemo(() => {
    const map: Record<string, readonly Player[]> = { ...previewRosters };
    for (const [clubId, squad] of Object.entries(publicSquads)) map[clubId] = squad.starters;
    return map;
  }, [previewRosters, publicSquads]);

  const h2hByClub = useMemo(() => {
    const map: Record<string, MpH2HRecord> = {};
    for (const h of live.humans) {
      const hl = live.byClub[h.clubId];
      if (hl) map[h.clubId] = hl.h2h;
    }
    return map;
  }, [live.humans, live.byClub]);

  const myRankIdx = myClubId
    ? view.standings.findIndex((r) => r.teamId === myClubId)
    : -1;
  const myRank = myRankIdx === -1 ? 10 : myRankIdx + 1;
  const myStandingRow = myRankIdx === -1 ? null : view.standings[myRankIdx];

  const myUclQualified = Boolean(
    myClubId && live.ucl && live.ucl.humanClubIds.includes(myClubId),
  );
  const myUclRankIdx =
    myClubId && isUclStage
      ? view.uclStandings.findIndex((r) => r.teamId === myClubId)
      : -1;
  const myUclRank = myUclRankIdx === -1 ? null : myUclRankIdx + 1;
  const myUclRow = myUclRankIdx === -1 ? null : view.uclStandings[myUclRankIdx];


  // v12.65: countdown to the room playing on — v12.77 ticks inside <MpLockNotesText> only
  const lockNotes: MpLockNote[] = players
    .filter((p) => {
      const reason = p.activity?.lock?.reason;
      if (!reason) return false;
      // Never spoil or display interview/injury locks while the round scoreboard is still playing
      if (tickerPlaying && (reason === 'interview' || reason === 'injury')) {
        return false;
      }
      return true;
    })
    .map((p) => ({
      playerId: p.player_id,
      nickname: p.nickname,
      reason: p.activity?.lock?.reason ?? 'tactics',
      sinceMs: Date.parse(p.activity?.lock?.since ?? ''),
      offline: !onlinePlayerIds.includes(p.player_id),
    }));
  /** A friend whose connection dropped (known only once my own presence has arrived). */
  const friendOffline = (id: string): boolean =>
    onlinePlayerIds.includes(playerId) && !onlinePlayerIds.includes(id);

  const hasPlayerAck = useCallback(
    (h: MpLeagueHuman, key: string): boolean => {
      if (h.playerId === playerId && ackKeys.includes(key)) return true;
      if (optimisticAcks?.[h.playerId]?.includes(key)) return true;
      return Boolean(rowByPlayer(h)?.activity?.ackKeys?.includes(key));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [playerId, ackKeys, optimisticAcks, players],
  );

  const activeCastKey = live.cast?.key ?? null;
  const castSettled = Boolean(
    activeCastKey && castLive?.castKey === activeCastKey && castLive.settled,
  );
  const activeCastOverlays = useMemo<Record<string, LiveTieOverlay> | undefined>(() => {
    if (!activeCastKey || castLive?.castKey !== activeCastKey) return undefined;
    return castLive.overlays;
  }, [activeCastKey, castLive]);

  const handleCastLiveOverlays = useCallback(
    (overlays: Record<string, LiveTieOverlay>, settled: boolean) => {
      if (!activeCastKey) return;
      setCastLive((prev) =>
        prev &&
        prev.castKey === activeCastKey &&
        prev.settled === settled &&
        areLiveTieOverlaysEqual(prev.overlays, overlays)
          ? prev
          : { castKey: activeCastKey, overlays, settled },
      );
    },
    [activeCastKey],
  );

  const effectiveUclStage =
    tickerPlaying && live.ticker?.prevUclStage
      ? live.ticker.prevUclStage
      : live.cast && !castSettled && live.cast.prevUclStage
        ? live.cast.prevUclStage
        : live.ucl?.stage ?? null;

  const effectiveUclLeg: 1 | 2 =
    tickerPlaying && live.ticker?.prevUclKnockoutLeg
      ? live.ticker.prevUclKnockoutLeg
      : live.cast && !castSettled && live.cast.prevUclKnockoutLeg
        ? live.cast.prevUclKnockoutLeg
        : live.ucl?.knockoutLeg ?? 1;

  const isUclKnockout = Boolean(
    isUclStage &&
      effectiveUclStage &&
      effectiveUclStage !== 'league_phase' &&
      effectiveUclStage !== 'special_transfer',
  );

  const bracketUcl = useMemo(() => {
    if (!live.ucl) return null;
    if (live.cast && !castSettled && live.cast.prevUclTies) {
      return {
        ...live.ucl,
        stage: live.cast.prevUclStage ?? live.ucl.stage,
        knockoutLeg: live.cast.prevUclKnockoutLeg ?? live.ucl.knockoutLeg,
        ties: live.cast.prevUclTies,
        championTeamId: live.cast.prevUclChampionTeamId ?? null,
      };
    }
    return live.ucl;
  }, [live.ucl, live.cast, castSettled]);

  const getClubUclKnockoutStatus = useCallback(
    (clubId: string): { label: string; tone: string } => {
      // v12.88 reads the same spoiler-safe snapshot as the bracket: no 진출/탈락 before the cast settles
      const ucl = bracketUcl;
      if (!ucl || !ucl.humanClubIds.includes(clubId)) {
        return { label: '미진출', tone: 'bg-raised text-slate-400 border-line-strong' };
      }
      if (!tickerPlaying && !live.cast && ucl.championTeamId === clubId) {
        return {
          label: 'UCL 우승',
          tone: 'bg-amber-500/20 text-amber-200 border-amber-400/45',
        };
      }
      const stages: UclKnockoutStage[] = ['final', 'sf', 'qf', 'r16', 'playoff'];
      for (const st of stages) {
        const tie = ucl.ties[st]?.find((t) => t.teamAId === clubId || t.teamBId === clubId);
        if (!tie) continue;
        if (tie.winnerId && tie.winnerId !== clubId) {
          return {
            label: `${UCL_STAGE_LABELS[st]} 탈락`,
            tone: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
          };
        }
        return {
          label: `${UCL_STAGE_LABELS[st]} 진출`,
          tone: 'bg-sky-500/18 text-sky-200 border-sky-400/40',
        };
      }
      const lpIdx = view.uclStandings.findIndex((r) => r.teamId === clubId);
      if (lpIdx >= 24) {
        return {
          label: `리그 ${lpIdx + 1}위 탈락`,
          tone: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
        };
      }
      return {
        label: '토너먼트 대기',
        tone: 'bg-sky-500/15 text-sky-200 border-sky-400/35',
      };
    },
    [bracketUcl, live.cast, tickerPlaying, view.uclStandings],
  );

  const bracketParticipants = useMemo<UclBracketParticipant[]>(
    () =>
      live.humans.map((h) => ({
        clubId: h.clubId,
        nickname: h.nickname,
        isMe: h.clubId === myClubId,
      })),
    [live.humans, myClubId],
  );

  const flow = live.flow;
  const eventHumans =
    !tickerPlaying && flow.kind === 'event'
      ? live.humans.filter((h) => live.byClub[h.clubId]?.event)
      : [];
  const pendingAckNames = (key: string, clubIds?: string[]) =>
    live.humans
      .filter((h) => {
        if (clubIds && !clubIds.includes(h.clubId)) return false;
        return !hasPlayerAck(h, key);
      })
      .map((h) => h.nickname);
  const transferWindowIndex = live.transferWindowIndex ?? 1;
  const transferWaitingHumans =
    !tickerPlaying && flow.kind === 'transfer'
      ? live.humans.filter((h) => {
          const hl = live.byClub[h.clubId];
          if (!hl) return false;
          const hasEmbargo = isFfpEmbargoWindow(hl.budget, transferWindowIndex);
          const hasPendingCoach = Boolean(hl.staffCoach?.pendingSelection);
          if (hl.offers.length === 0 && !hasEmbargo && !hasPendingCoach) return false;
          return !hasPlayerAck(h, flow.key) || hasPendingCoach;
        })
      : [];
  // the others still deciding (the viewer is never listed as someone to wait for)
  const transferWaiting = transferWaitingHumans
    .filter((h) => h.clubId !== myClubId)
    .map((h) => h.nickname);
  const othersInEvent = eventHumans.filter((h) => h.clubId !== myClubId).map((h) => h.nickname);

  let pauseText: string | null = null;
  if (!tickerPlaying && flow.kind === 'event' && eventHumans.length > 0) {
    pauseText =
      othersInEvent.length > 0
        ? `${formatManagerList(othersInEvent)} 인터뷰 답변 중`
        : '내 인터뷰 답변 차례';
  } else if (!tickerPlaying && flow.kind === 'transfer') {
    pauseText =
      transferWaiting.length > 0
        ? `이적시장 · ${formatManagerList(transferWaiting)} 진행 중`
        : transferWaitingHumans.length > 0
          ? '이적시장 · 내 차례'
          : '이적시장 마감 중';
  }
  // v15.4 time left at this step, and the host's way past a friend who does not answer
  const waitSlotFor = (myPartDone: boolean, othersPending: boolean): ReactNode => {
    if (
      flow.kind !== 'event' &&
      flow.kind !== 'transfer' &&
      flow.kind !== 'summary' &&
      flow.kind !== 'consent'
    ) {
      return null;
    }
    const { key } = flow;
    return (
      <MpWaitCountdown
        key={`wait-${key}`}
        kind={flow.kind}
        since={live.waitSince}
        onForce={
          isHost && onForceWaitStep && myPartDone && othersPending
            ? () => onForceWaitStep(key)
            : undefined
        }
      />
    );
  };
  const showLockNotes = pauseText === null && lockNotes.length > 0;
  const canForceResume =
    isHost && flow.kind === 'auto' && lockNotes.length > 0 && lockNotes.every((n) => n.offline);

  const resolutionKey = mine?.resolution
    ? `${mine.resolution.eventTitle}:${mine.resolution.chosenLabel}`
    : null;
  const showResolution = Boolean(resolutionKey && resolutionKey !== dismissedResolutionKey);
  const visibleEvent =
    mine?.event && (!activeEventKey || activeEventKey !== hiddenEventKey)
      ? mine.event
      : null;
  const transferDone = flow.kind === 'transfer' && ackKeys.includes(flow.key);
  const mineFfpEmbargoed = isFfpEmbargoWindow(mine?.budget, transferWindowIndex);
  const transferAvailable =
    flow.kind === 'transfer' &&
    mine !== null &&
    (mine.offers.length > 0 || mineFfpEmbargoed) &&
    mySquad !== null &&
    !tickerPlaying;
  const transferMinimized = flow.kind === 'transfer' && minimizedTransferKey === flow.key;
  const showTransfer = transferAvailable && !transferMinimized;

  // Single-player UCL popups, re-pointed at MY club
  const uclView = useMemo(
    () => (live.ucl ? buildUclViewForViewer(live.ucl, myClubId) : null),
    [live.ucl, myClubId],
  );
  const milestone: MpUclMilestone | null = live.ucl
    ? reachedUclMilestone(live.ucl, myClubId)
    : null;
  const milestoneKey = milestone ? `${roomCode}:${live.seasonKey}:${playerId}:ms:${milestone}` : null;
  // v12.88 the final league-phase table is news only until the knockouts kick off (a device that
  // missed it does not get it in front of a later round's match prep)
  const lpKey =
    live.ucl &&
    live.ucl.leaguePhaseRound >= 8 &&
    !(['playoff', 'r16', 'qf', 'sf', 'final'] as const).some((st) =>
      live.ucl?.ties[st].some((t) => Boolean(t.leg1)),
    )
      ? `${roomCode}:${live.seasonKey}:${playerId}:lp-table`
      : null;
  const popupsAllowed = !live.cast && !tickerPlaying && flow.kind !== 'cast';
  const summaryActive = flow.kind === 'summary' && live.summary !== null;

  // 1-time FFP opening notice guard (prevents re-open on realtime re-broadcast)
  const ffpNoticeKey =
    mine?.pendingFfpOpeningNotice && mine.budget && mine.budget.ffpTier >= 1
      ? `${roomCode}:${live.seasonKey}:${playerId}:ffp-open`
      : null;
  const visibleFfpNotice = Boolean(
    ffpNoticeKey &&
      !dismissedFfpKeys.includes(ffpNoticeKey) &&
      !hasMpPopupBeenSeen(ffpNoticeKey),
  );

  // 1-time Awakening popup guard per (roomCode, seasonKey, clubId, playerId)
  // Prevents duplicate awakening popups on host broadcasts or realtime re-receives for both host and guests.
  const visibleAwakeningEntry = useMemo(() => {
    if (!mine?.pendingAwakeningAlerts?.length || !myClubId) return null;
    for (const alert of mine.pendingAwakeningAlerts) {
      const seenKey = `${roomCode}:${buildMpAwakeningSeenKey(
        live.seasonKey,
        myClubId,
        alert.playerId,
      )}`;
      if (
        dismissedAwakeningKeys.includes(seenKey) ||
        hasMpPopupBeenSeen(seenKey)
      ) {
        continue;
      }
      return { alert, seenKey };
    }
    return null;
  }, [
    mine?.pendingAwakeningAlerts,
    myClubId,
    roomCode,
    live.seasonKey,
    dismissedAwakeningKeys,
  ]);

  // 1-time Premonition popup guard per (roomCode, seasonKey, clubId, playerId)
  const visiblePremonitionEntry = useMemo(() => {
    if (!mine?.pendingPremonitionAlerts?.length || !myClubId) return null;
    for (const alert of mine.pendingPremonitionAlerts) {
      const seenKey = `${roomCode}:${live.seasonKey}:${myClubId}:premonition:${alert.playerId}`;
      if (
        dismissedPremonitionKeys.includes(seenKey) ||
        hasMpPopupBeenSeen(seenKey)
      ) {
        continue;
      }
      return { alert, seenKey };
    }
    return null;
  }, [
    mine?.pendingPremonitionAlerts,
    myClubId,
    roomCode,
    live.seasonKey,
    dismissedPremonitionKeys,
  ]);

  // Optimistic tactical adaptation alert guard
  const pendingAdaptation = mine?.tacticalAdaptation?.pendingAlert ?? null;
  const adaptationAlertKey = pendingAdaptation
    ? `${roomCode}:${live.seasonKey}:${playerId}:adapt:${pendingAdaptation.id}`
    : null;
  const visibleAdaptationEntry =
    pendingAdaptation &&
    adaptationAlertKey &&
    !dismissedAdaptationKeys.includes(adaptationAlertKey)
      ? { alert: pendingAdaptation, key: adaptationAlertKey }
      : null;

  const handleDismissFfp = useCallback(() => {
    if (ffpNoticeKey) {
      markMpPopupSeen(ffpNoticeKey);
      setDismissedFfpKeys((prev) =>
        prev.includes(ffpNoticeKey) ? prev : [...prev, ffpNoticeKey],
      );
    }
    onDismissFfpNotice?.();
  }, [ffpNoticeKey, onDismissFfpNotice]);

  const handleDismissAwakening = useCallback(() => {
    if (!visibleAwakeningEntry) return;
    const { alert, seenKey } = visibleAwakeningEntry;
    markMpPopupSeen(seenKey);
    setDismissedAwakeningKeys((prev) =>
      prev.includes(seenKey) ? prev : [...prev, seenKey],
    );
    onDismissAwakeningAlert?.(alert.playerId);
  }, [visibleAwakeningEntry, onDismissAwakeningAlert]);

  const handleDismissPremonition = useCallback(() => {
    if (!visiblePremonitionEntry) return;
    const { alert, seenKey } = visiblePremonitionEntry;
    markMpPopupSeen(seenKey);
    setDismissedPremonitionKeys((prev) =>
      prev.includes(seenKey) ? prev : [...prev, seenKey],
    );
    onDismissPremonitionAlert?.(alert.playerId);
  }, [visiblePremonitionEntry, onDismissPremonitionAlert]);

  const handleDismissAdaptation = useCallback(() => {
    if (visibleAdaptationEntry) {
      const k = visibleAdaptationEntry.key;
      setDismissedAdaptationKeys((prev) => (prev.includes(k) ? prev : [...prev, k]));
    }
    onDismissAdaptationAlert?.();
  }, [visibleAdaptationEntry, onDismissAdaptationAlert]);

  // Spoiler-free Domestic Cup Champion popup: ONLY triggers once during domestic league stage after live stream finishes
  const cupChampKey =
    live.stage === 'league' && view.cup?.completed && view.cup.championTeamId
      ? `${roomCode}:${live.seasonKey}:${playerId}:cup-champ`
      : null;
  const canTriggerCupChampion = Boolean(
    popupsAllowed &&
      cupChampKey &&
      live.cup?.completed &&
      (live.cup.championTeamId === myClubId || !summaryActive),
  );
  const cupPending = Boolean(
    canTriggerCupChampion && cupChampKey && !hasMpPopupBeenSeen(cupChampKey),
  );
  const showCupChampion = Boolean(openCupPopupKey && live.cup?.completed);

  const canTriggerLpTable = Boolean(
    popupsAllowed &&
      !showCupChampion &&
      !cupPending &&
      lpKey &&
      uclView,
  );
  const lpPending = Boolean(canTriggerLpTable && lpKey && !hasMpPopupBeenSeen(lpKey));
  const showLpTable = Boolean(openLpPopupKey && uclView);

  const canTriggerMilestone = Boolean(
    popupsAllowed &&
      !showCupChampion &&
      !cupPending &&
      !showLpTable &&
      !lpPending &&
      milestoneKey &&
      uclView,
  );
  const milestonePending = Boolean(
    canTriggerMilestone && milestoneKey && !hasMpPopupBeenSeen(milestoneKey),
  );
  const showMilestone = Boolean(openMilestoneKey && uclView && milestone && myHuman);

  // League season summary popup: strictly gated behind activeOverlayModal priority
  const showSummary =
    ((summaryActive && popupsAllowed) || summaryReviewOpen) &&
    live.summary !== null;

  const isUclKnockoutConsent = Boolean(
    isUclStage && isUclKnockout && live.ucl && flow.kind === 'consent',
  );
  // v12.77 only a starter out for 2+ matches stops the screen; lighter knocks wait as a chip
  const hasPendingMineInjury = Boolean(
    mine && isMpInjuryAlertBlocking(mine.alerts) && mySquad && chemistry && ratings,
  );
  const softInjuryCount =
    mine && !hasPendingMineInjury && popupsAllowed ? mine.alerts.length : 0;
  const uclKoPrepMode = isUclKnockoutConsent
    ? resolveMpUclKoPrepMode({ flow, ucl: live.ucl, humans: live.humans, myClubId })
    : null;
  const uclKoFlowKey = isUclKnockoutConsent && flow.kind === 'consent' ? flow.key : null;
  const uclKoAcked = Boolean(uclKoFlowKey && ackKeys.includes(uclKoFlowKey));
  const softAdaptationKey =
    visibleAdaptationEntry && openAdaptationKey !== visibleAdaptationEntry.key
      ? visibleAdaptationEntry.key
      : null;
  const softPremonitionKey =
    visiblePremonitionEntry && openPremonitionKey !== visiblePremonitionEntry.seenKey
      ? visiblePremonitionEntry.seenKey
      : null;
  const myLive = myClubId ? view.byClub[myClubId] : undefined;
  const keyMomentBigMatch = Boolean(
    !isUclStage &&
      myLive &&
      isMpBigMatch({
        nextOpponentId: myLive.nextOpponentId,
        humanClubIds: live.humans.map((h) => h.clubId),
        standingsTeamIds: view.standings.map((r) => r.teamId),
      }),
  );
  const keyMomentLosingStreak = Boolean(
    myLive && myClubId && isMpLosingStreak(myLive.recent, myClubId),
  );
  const hasPendingStaffCoach = Boolean(
    mine &&
      mine.staffCoach?.pendingSelection &&
      mine.staffCoach.offeredCoachIds.length > 0 &&
      mySquad,
  );
  const hasPendingEvent = Boolean(mine && (visibleEvent || showResolution) && myHuman);
  const hasPendingLeagueStartConsent = Boolean(!isUclStage && flow.kind === 'consent');
  const hasPendingUclLpTickerModal = Boolean(
    isUclStage && tickerPlaying && live.ticker && live.ticker.matches.length > 0,
  );

  // Single sequential overlay queue: guarantees at most ONE overlay modal is visible at any time
  const activeOverlayModal = resolveMpActiveOverlayModal({
    hasCast: Boolean(live.cast),
    hasPendingUclLpTickerModal,
    popupsAllowed,
    showCupChampion,
    cupPending,
    showLpTable,
    lpPending,
    showMilestone,
    milestonePending,
    hasVisibleFfpNotice: Boolean(visibleFfpNotice),
    hasVisibleAwakening: Boolean(visibleAwakeningEntry),
    hasVisiblePremonition: Boolean(
      visiblePremonitionEntry && openPremonitionKey === visiblePremonitionEntry.seenKey,
    ),
    hasPendingInjury: hasPendingMineInjury,
    hasPendingEvent,
    hasVisibleAdaptation: Boolean(
      visibleAdaptationEntry && openAdaptationKey === visibleAdaptationEntry.key,
    ),
    hasPendingStaffCoach,
    showTransfer: Boolean(showTransfer && mine && mySquad && flow.kind === 'transfer'),
    showSummary,
    showEditor: Boolean(
      editorOpen && mySquad && !(isUclKnockoutConsent && uclKoPrepMode === 'blocking'),
    ),
    hasPendingLeagueStartConsent,
    showUclPreview: Boolean(
      isUclKnockoutConsent &&
        live.ucl &&
        (uclKoPrepMode === 'blocking' || (uclKoFlowKey && uclPreviewOpenKey === uclKoFlowKey)),
    ),
  });

  // v12.77 a UCL tie against a friend is prepared in the friend-match room itself: ready at once
  useEffect(() => {
    if (uclKoPrepMode !== 'friend_tie' || !uclKoFlowKey || uclKoAcked || !popupsAllowed) return;
    const t = window.setTimeout(() => onAck(uclKoFlowKey), 0);
    return () => window.clearTimeout(t);
  }, [uclKoPrepMode, uclKoFlowKey, uclKoAcked, popupsAllowed, onAck]);
  const handleUclLeg2AutoReady = useCallback(() => {
    if (uclKoFlowKey) onAck(uclKoFlowKey);
  }, [uclKoFlowKey, onAck]);

  // Latch domestic cup champion popup strictly once (persisted in localStorage + memory)
  useEffect(() => {
    if (!canTriggerCupChampion || !cupChampKey || hasMpPopupBeenSeen(cupChampKey)) return;
    const timer = window.setTimeout(() => {
      if (hasMpPopupBeenSeen(cupChampKey)) return;
      markMpPopupSeen(cupChampKey);
      setOpenCupPopupKey(cupChampKey);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [canTriggerCupChampion, cupChampKey]);

  // Latch UCL League Phase final standings popup strictly once
  useEffect(() => {
    if (!canTriggerLpTable || !lpKey || hasMpPopupBeenSeen(lpKey)) return;
    const timer = window.setTimeout(() => {
      if (hasMpPopupBeenSeen(lpKey)) return;
      markMpPopupSeen(lpKey);
      setOpenLpPopupKey(lpKey);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [canTriggerLpTable, lpKey]);

  // Latch UCL milestone popup strictly once
  useEffect(() => {
    if (!canTriggerMilestone || !milestoneKey || hasMpPopupBeenSeen(milestoneKey)) return;
    const timer = window.setTimeout(() => {
      if (hasMpPopupBeenSeen(milestoneKey)) return;
      markMpPopupSeen(milestoneKey);
      setOpenMilestoneKey(milestoneKey);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [canTriggerMilestone, milestoneKey]);
  const isTreble = Boolean(
    myClubId &&
      live.ucl?.championTeamId === myClubId &&
      live.cup?.championTeamId === myClubId &&
      live.standings[0]?.teamId === myClubId,
  );

  const displayRound = tickerPlaying
    ? Math.max(0, live.round - (live.lastRound ? 1 : 0))
    : live.round;
  const displayUclLpRound =
    isUclStage && live.ucl
      ? tickerPlaying && live.ucl.stage === 'league_phase'
        ? Math.max(0, live.ucl.leaguePhaseRound - 1)
        : live.ucl.leaguePhaseRound
      : 0;

  const progressPct = isUclStage
    ? Math.min(100, Math.round((displayUclLpRound / 8) * 100))
    : Math.min(100, Math.round((displayRound / Math.max(1, live.totalRounds)) * 100));

  const nextTransferRound =
    live.stage === 'league' && live.transferWindows
      ? getNextTransferWindowRound(
          live.round,
          live.transferWindows,
          live.completedWindows ?? [],
        )
      : null;

  const handleInjurySwap = (from: SlotRef, to: SlotRef) => {
    if (!mySquad) return;
    const nextS = [...mySquad.starters];
    const nextB = [...mySquad.bench];
    const pA = from.area === 'starter' ? nextS[from.index] : nextB[from.index];
    const pB = to.area === 'starter' ? nextS[to.index] : nextB[to.index];
    if (!pA || !pB) return;
    if (from.area === 'starter') nextS[from.index] = pB;
    else nextB[from.index] = pB;
    if (to.area === 'starter') nextS[to.index] = pA;
    else nextB[to.index] = pA;
    onSaveSquad({ ...mySquad, starters: nextS, bench: nextB });
  };

  const handleInspectLeader = useCallback(
    (entry: PlayerSeasonStats) => {
      const allPlayers = Object.values(publicSquads).flatMap((s) => [
        ...s.starters,
        ...s.bench,
      ]);
      const found =
        allPlayers.find((p) => p.id === entry.playerId) ??
        resolvePlayerById({ playerId: entry.playerId, fallbackStats: entry });
      if (found) setInspected({ player: found, stats: entry });
    },
    [publicSquads],
  );

  const uclKoStageIdx =
    isUclStage && effectiveUclStage
      ? UCL_KO_STEPS.findIndex((s) => s.id === effectiveUclStage)
      : -1;

  const focusedCount = mine?.focusedDevelopmentPlayerIds?.length ?? 0;
  const premonitionCount = mine?.awakeningPremonitions
    ? Object.keys(mine.awakeningPremonitions).length
    : 0;

  return (
    <div className="mx-auto max-w-6xl px-2.5 py-2.5 sm:px-4 sm:py-4 space-y-3 overflow-x-clip">
      {/* Top Status Card — unified dark slate chrome with subtle UCL sky accent */}
      <section
        className={`rounded-lg border p-2.5 sm:p-4 space-y-2.5 ${
          isUclStage ? 'border-sky-500/30 bg-ucl' : 'border-line bg-panel'
        }`}
      >
        <div className="flex flex-col gap-2 sm:gap-3 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0 space-y-1">
            {isUclStage && live.ucl && effectiveUclStage ? (
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="hud-chip sm:text-[11px] font-black border-sky-400/40 bg-sky-500/12 text-sky-200">
                  UEFA CHAMPIONS LEAGUE
                </span>
                <span className="font-display text-[11px] sm:text-xs font-bold text-white tabular-nums whitespace-nowrap">
                  {effectiveUclStage === 'league_phase'
                    ? `리그 페이즈 ${displayUclLpRound}/8R`
                    : effectiveUclStage === 'final'
                      ? '결승'
                      : effectiveUclStage === 'completed'
                        ? '토너먼트 완료'
                        : `${UCL_STAGE_LABELS[effectiveUclStage]} · ${effectiveUclLeg}차전`}
                </span>
                {myClubId && myUclQualified ? (
                  live.ucl.stage === 'league_phase' && myUclRank !== null && myUclRow ? (
                    myUclRow.played === 0 ? (
                      <span className="rounded border border-line bg-raised px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-[11px] font-bold text-slate-300 whitespace-nowrap">
                        리그 페이즈 개막 전
                      </span>
                    ) : (
                    <span
                      className={`rounded border px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-[11px] font-bold tabular-nums whitespace-nowrap ${
                        uclZoneOf(myUclRank).badgeCls
                      }`}
                    >
                      {myUclRank}위 · {myUclRow.points}점 · {uclZoneOf(myUclRank).label}
                    </span>
                    )
                  ) : (
                    (() => {
                      const st = getClubUclKnockoutStatus(myClubId);
                      return (
                        <span
                          className={`rounded border px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-[11px] font-bold whitespace-nowrap ${st.tone}`}
                        >
                          {st.label}
                        </span>
                      );
                    })()
                  )
                ) : (
                  <span className="hud-chip sm:text-[11px]">
                    관전 중
                  </span>
                )}
                <span className="hidden sm:inline font-mono text-[10px] text-slate-500 whitespace-nowrap">#{roomCode}</span>
                <span
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                    connectionStatus === 'connected'
                      ? 'bg-emerald-500/10 text-emerald-300'
                      : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {connectionStatus === 'connected' ? (
                    <Wifi className="w-3 h-3" aria-label="연결됨" />
                  ) : (
                    <>
                      <WifiOff className="w-3 h-3" />
                      {connectionStatus === 'reconnecting' ? '다시 연결 중' : '연결 중'}
                    </>
                  )}
                </span>
                <InfoHelpButton
                  title="멀티 UCL 진행 규칙"
                  align="left"
                  size="xs"
                  guideTab="legacy"
                  guideSection="guide-legacy-multi"
                  items={[
                    '리그 페이즈는 8경기입니다. 1~8위는 16강에 바로 가고, 9~24위는 플레이오프를 치릅니다. 25위부터는 탈락합니다.',
                    '라운드나 1·2차전이 넘어갈 때는 남은 감독이 모두 [준비 완료]를 눌러야 합니다. 탈락한 감독은 관전합니다.',
                    '친구 순위는 시즌 점수에 맞대결 점수(최대 1,500점)를 더합니다.',
                  ]}
                />
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span
                  className="rounded px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-[11px] font-extrabold text-slate-950 whitespace-nowrap"
                  style={{ backgroundColor: leagueMeta.accentColor }}
                >
                  {leagueMeta.koreanName}
                </span>
                <span className="font-display text-[11px] sm:text-xs font-bold text-slate-200 tabular-nums whitespace-nowrap">
                  {displayRound}/{live.totalRounds}R
                </span>
                {myStandingRow && myStandingRow.played === 0 && (
                  <span className="rounded bg-slate-400/10 px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-[11px] font-bold text-slate-300 whitespace-nowrap">
                    개막 전
                  </span>
                )}
                {myStandingRow && myStandingRow.played > 0 && (
                  <span
                    className={`rounded px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-[11px] font-bold tabular-nums whitespace-nowrap ${
                      myRank <= (leagueMeta.uclSpots ?? 4)
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-slate-400/10 text-slate-300'
                    }`}
                  >
                    {myRank}위 · {myStandingRow.points}점 ({myStandingRow.won}승{' '}
                    {myStandingRow.drawn}무 {myStandingRow.lost}패)
                  </span>
                )}
                <span className="hidden sm:inline font-mono text-[10px] text-slate-500 whitespace-nowrap">#{roomCode}</span>
                <span
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                    connectionStatus === 'connected'
                      ? 'bg-emerald-500/10 text-emerald-300'
                      : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {connectionStatus === 'connected' ? (
                    <Wifi className="w-3 h-3" aria-label="연결됨" />
                  ) : (
                    <>
                      <WifiOff className="w-3 h-3" />
                      {connectionStatus === 'reconnecting' ? '다시 연결 중' : '연결 중'}
                    </>
                  )}
                </span>
                <InfoHelpButton
                  title="멀티 리그 진행 규칙"
                  align="left"
                  size="xs"
                  guideTab="legacy"
                  guideSection="guide-legacy-multi"
                  items={[
                    '누군가 전술을 고치거나 인터뷰에 답하거나 부상 선수를 바꾸는 동안에는 모두 기다립니다.',
                    '친구 맞대결은 2D로 함께 봅니다. 네 명이 하는 리그에서는 2차전만 2D이고 1차전은 스코어로 봅니다.',
                    '친구 순위는 시즌 점수에 맞대결 점수(최대 1,500점)를 더합니다.',
                  ]}
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] sm:text-xs text-slate-400 tabular-nums">
              {ratings && (
                <span className="whitespace-nowrap">
                  A <strong className="text-slate-200">{ratings.effectiveAtt}</strong> · M{' '}
                  <strong className="text-slate-200">{ratings.effectiveMid}</strong> · D{' '}
                  <strong className="text-slate-200">{ratings.effectiveDef}</strong>
                </span>
              )}
              {chemistry && (
                <span className="inline-flex items-center gap-0.5 text-emerald-300 font-semibold whitespace-nowrap">
                  <Zap className="w-3 h-3" />
                  {chemistry.total} ({chemistry.chemistryOvrBonus >= 0 ? '+' : ''}
                  {chemistry.chemistryOvrBonus.toFixed(1)})
                </span>
              )}
              {mine && !tickerPlaying && !(live.cast && !castSettled) && (
                <span className="font-semibold text-slate-300 whitespace-nowrap">
                  팀 사기 {formatMoraleLabel(mine.morale)}
                </span>
              )}
              {!isUclStage && nextTransferRound !== null && (
                <span className="inline-flex items-center gap-0.5 text-amber-300/90 whitespace-nowrap">
                  <Calendar className="w-3 h-3" />
                  이적 {nextTransferRound}R
                </span>
              )}
              {mine?.budget && (
                <span className="inline-flex items-center gap-1">
                  <span
                    className={`inline-flex items-center rounded border px-1.5 py-px text-[10px] font-bold break-keep tabular-nums ${
                      mine.budget.ffpTier === 2
                        ? 'border-rose-500/45 bg-rose-500/18 text-rose-200'
                        : mine.budget.ffpTier === 1
                          ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                          : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    }`}
                  >
                    {mine.budget.ffpTier >= 1
                      ? formatFfpBadgeSummary(mine.budget.ffpTier, { multiplayer: true })
                      : `자금 €${mine.budget.transferCashM}M`}
                  </span>
                  {mine.budget.ffpTier >= 1 && (
                    <InfoHelpButton
                      title={
                        mine.budget.ffpTier === 2
                          ? `FFP 2단계 징계 (한도 +${mine.budget.excessPct}%)`
                          : `FFP 1단계 주의 (한도 +${mine.budget.excessPct}%)`
                      }
                      align="right"
                      size="xs"
                      guideTab="budget"
                      guideSection="guide-budget-ffp"
                      items={buildFfpPenaltyHelpItems(mine.budget, { multiplayer: true })}
                    />
                  )}
                </span>
              )}
              {hiredStaffCoachId && mySquad && (
                <StaffCoachBadge
                  coachId={hiredStaffCoachId}
                  activeTactic={mySquad.tactic}
                  compact
                />
              )}
              {myTacticalExposure &&
                myTacticalExposure.exposureScore >= EXPOSURE_WARNING_THRESHOLD && (
                  <span
                    className={`inline-flex items-center rounded border px-1.5 py-px text-[10px] font-bold whitespace-nowrap tabular-nums ${
                      myTacticalExposure.tier === 'danger'
                        ? 'border-rose-500/45 bg-rose-500/18 text-rose-200'
                        : 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                    }`}
                  >
                    전술 노출도 {myTacticalExposure.exposureScore}/100
                    {myTacticalExposure.tier === 'danger' ? ' · 파훼 경계' : ''}
                  </span>
                )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {isHost && (
              <div
                title="라운드 사이 간격"
                className="flex items-center gap-0.5 sm:gap-1 rounded-lg border border-line bg-canvas px-1 sm:px-1.5"
              >
                <FastForward className="w-3 h-3 text-slate-500" />
                {MP_LEAGUE_AUTO_MS_OPTIONS.map((ms) => (
                  <button
                    key={ms}
                    type="button"
                    onClick={() => onSetAutoMs(ms)}
                    className={`min-h-9 rounded px-1.5 sm:px-2 py-1 text-[11px] font-bold tabular-nums cursor-pointer whitespace-nowrap transition-colors duration-150 ${
                      live.autoMs === ms
                        ? isUclStage
                          ? 'bg-sky-500/20 text-sky-200'
                          : 'bg-emerald-500/20 text-emerald-300'
                        : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {ms / 1000}초
                  </button>
                ))}
              </div>
            )}
            {live.summary && !summaryActive && (
              <button
                type="button"
                onClick={() => setSummaryReviewOpen(true)}
                className="min-h-9 btn-ghost gap-1 px-2.5 py-1.5 text-[11px]"
              >
                <ClipboardList className="w-3 h-3 text-slate-400" />
                시즌 정산
              </button>
            )}
            {!isUclKnockoutConsent && (
              <>
                <button
                  id="mpl-open-squad-btn"
                  type="button"
                  disabled={!mySquad}
                  onClick={() => openSquadEditor('pitch')}
                  className={`min-h-9 btn-ghost gap-1 px-2.5 py-1.5 text-[11px] ${isUclStage ? 'border-sky-400/40 text-sky-200 hover:bg-sky-500/10' : 'border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10'}`}
                >
                  <Shield className="w-3 h-3" />
                  스쿼드 · 전술
                </button>
                <button
                  id="mpl-open-training-btn"
                  type="button"
                  disabled={!mySquad}
                  title={`훈련장 집중 육성 (${focusedCount}/${MAX_FOCUSED_DEVELOPMENT_PLAYERS})`}
                  onClick={() => openSquadEditor('training')}
                  className={`min-h-9 inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-extrabold disabled:opacity-40 cursor-pointer whitespace-nowrap tabular-nums ${
                    premonitionCount > 0
                      ? 'border-violet-400/55 bg-violet-500/18 text-cyan-200 hover:bg-violet-500/25'
                      : 'border-teal-500/40 text-teal-200 hover:bg-teal-500/12'
                  }`}
                >
                  <Dumbbell className="w-3 h-3 shrink-0" />
                  <span>
                    {focusedCount}/{MAX_FOCUSED_DEVELOPMENT_PLAYERS}
                  </span>
                  {premonitionCount > 0 && (
                    <span className="rounded bg-violet-500/30 border border-violet-400/55 px-1 py-px text-[10px] font-black text-cyan-200">
                      ⚡꿈틀
                    </span>
                  )}
                </button>
              </>
            )}
            <TwoTapConfirmButton
              onConfirm={onLeaveRoom}
              confirmLabel={
                <>
                  <LogOut className="w-3 h-3" />
                  한 번 더 눌러 나가기
                </>
              }
              className="min-h-9 inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap"
              idleClassName="border-line-strong text-slate-400 hover:border-rose-500/40 hover:text-rose-300"
            >
              <LogOut className="w-3 h-3" aria-hidden />
              <span className="sr-only sm:not-sr-only">나가기</span>
            </TwoTapConfirmButton>
          </div>
        </div>

        {/* Stage-specific progress indicator */}
        {isUclStage && live.ucl ? (
          live.ucl.stage === 'league_phase' ? (
            <div className="relative h-1 sm:h-1.5 w-full rounded-full bg-slate-400/12 overflow-hidden">
              <div
                className="h-full rounded-full bg-sky-400 transition-[width] duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          ) : (
            <div className="grid grid-cols-5 gap-1">
              {UCL_KO_STEPS.map((st, idx) => {
                const isCurrent = live.ucl?.stage === st.id;
                const isDone =
                  live.ucl?.stage === 'completed' ||
                  (uclKoStageIdx >= 0 && idx < uclKoStageIdx);
                return (
                  <div
                    key={st.id}
                    className={`min-w-0 truncate rounded border px-1 py-0.5 text-center text-[10px] font-extrabold ${
                      isCurrent
                        ? 'border-sky-400/60 bg-sky-500/15 text-sky-100'
                        : isDone
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300/80'
                          : 'border-line text-slate-600'
                    }`}
                  >
                    {st.label}
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <div className="relative h-1 sm:h-1.5 w-full rounded-full bg-slate-400/12">
            <div
              className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
              style={{ width: `${progressPct}%` }}
            />
            {live.transferWindows?.map((winRound, i) => {
              const leftPct = (winRound / Math.max(1, live.totalRounds)) * 100;
              const doneWin = live.completedWindows?.includes(i + 1);
              return (
                <div
                  key={winRound}
                  style={{ left: `${leftPct}%` }}
                  title={`${i + 1}차 이적시장 (${winRound}R 뒤)`}
                  className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-2.5 w-2.5 rounded-full border border-slate-950 ${
                    doneWin ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
              );
            })}
          </div>
        )}
      </section>

      {hostMissing ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-950/25 px-3.5 py-2">
          <span className="min-w-0 text-xs font-bold text-rose-200 break-keep">
            이 기기에는 시즌 기록이 없습니다. 시즌을 시작한 기기로 들어와 주세요.
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            {onRetryHostLoad && (
              <button
                type="button"
                onClick={onRetryHostLoad}
                className="btn-ghost min-h-9 px-2.5 text-[11px] border-rose-400/40 text-rose-200 hover:bg-rose-500/10"
              >
                다시 시도
              </button>
            )}
            <button
              type="button"
              onClick={onLeaveRoom}
              className="btn-ghost min-h-9 px-2.5 text-[11px]"
            >
              나가기
            </button>
          </div>
        </div>
      ) : errorMsg ? (
        <div className="rounded-lg border border-rose-500/40 bg-rose-950/25 px-3.5 py-2 text-xs font-bold text-rose-200">
          {errorMsg}
        </div>
      ) : null}

      {!isHost &&
        hostPlayerId &&
        onlinePlayerIds.length > 0 &&
        !onlinePlayerIds.includes(hostPlayerId) && (
        <div className="flex items-center gap-1.5 rounded-lg border border-line-strong bg-raised px-3.5 py-1.5 text-xs font-bold text-slate-300">
          <Pause className="w-3.5 h-3.5 shrink-0 text-slate-400" />
          방장 연결 대기 · 방장이 돌아오면 이어집니다
        </div>
      )}

      {(pauseText || showLockNotes) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/35 bg-amber-500/[0.07] px-3.5 py-1.5">
          <div className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-amber-200 break-keep">
            <Pause className="w-3.5 h-3.5 shrink-0" />
            {pauseText ?? <MpLockNotesText notes={lockNotes} />}
            {pauseText !== null &&
              (flow.kind === 'event'
                ? waitSlotFor(!mine?.event, othersInEvent.length > 0)
                : waitSlotFor(
                    !transferWaitingHumans.some((h) => h.clubId === myClubId),
                    transferWaiting.length > 0,
                  ))}
          </div>
          {transferAvailable && transferMinimized && (
            <button
              type="button"
              onClick={() => setMinimizedTransferKey(null)}
              className="min-h-9 whitespace-nowrap rounded-lg border border-amber-400/45 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 transition-colors duration-150 hover:bg-amber-500/15 cursor-pointer"
            >
              이적시장 열기
            </button>
          )}
          {canForceResume && (
            <button
              type="button"
              onClick={onForceResume}
              className="min-h-9 whitespace-nowrap rounded-lg border border-amber-400/45 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 transition-colors duration-150 hover:bg-amber-500/15 cursor-pointer"
            >
              기다리지 않고 진행
            </button>
          )}
        </div>
      )}

      {tacticSavedNotice && (
        <div className="flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/10 px-3.5 py-1.5 text-xs font-bold text-sky-200 break-keep">
          <Check className="w-3.5 h-3.5 shrink-0 text-sky-300" />
          <span>전술을 저장했습니다. 다음 경기부터 씁니다.</span>
        </div>
      )}

      {/* v12.77 key moments wait here as chips (no popup over the auto loop) */}
      {(softInjuryCount > 0 ||
        softAdaptationKey ||
        softPremonitionKey ||
        ((keyMomentBigMatch || keyMomentLosingStreak) && flow.kind === 'auto' && mySquad)) &&
        !tickerPlaying &&
        !live.cast && (
          <div id="mpl-key-moment-chips" className="flex flex-wrap items-center gap-1.5">
            {keyMomentBigMatch && flow.kind === 'auto' && mySquad && (
              <button
                type="button"
                onClick={() => openSquadEditor('pitch')}
                className="inline-flex min-h-9 items-center gap-1 rounded-md border border-amber-400/45 bg-amber-500/10 px-2.5 text-[11px] font-bold text-amber-200 transition-colors duration-150 hover:bg-amber-500/15 cursor-pointer"
              >
                <Swords className="w-3.5 h-3.5" />
                빅매치 · {clubsById[myLive?.nextOpponentId ?? '']?.shortName ?? '다음 상대'} · 전술
              </button>
            )}
            {keyMomentLosingStreak && flow.kind === 'auto' && mySquad && (
              <button
                type="button"
                onClick={() => openSquadEditor('pitch')}
                className="inline-flex min-h-9 items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/[0.07] px-2.5 text-[11px] font-bold text-rose-200 transition-colors duration-150 hover:bg-rose-500/12 cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5" />
                3연패 · 전술 점검
              </button>
            )}
            {softInjuryCount > 0 && mySquad && (
              <button
                type="button"
                onClick={() => {
                  onInjuryAck();
                  openSquadEditor('pitch');
                }}
                className="inline-flex min-h-9 items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/[0.07] px-2.5 text-[11px] font-bold text-rose-200 transition-colors duration-150 hover:bg-rose-500/12 cursor-pointer"
              >
                <HeartPulse className="w-3.5 h-3.5" />
                부상 {softInjuryCount}명 · 확인
              </button>
            )}
            {softAdaptationKey && (
              <button
                type="button"
                onClick={() => setOpenAdaptationKey(softAdaptationKey)}
                className="inline-flex min-h-9 items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/[0.07] px-2.5 text-[11px] font-bold text-amber-200 transition-colors duration-150 hover:bg-amber-500/12 cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" />
                전술 노출도
              </button>
            )}
            {softPremonitionKey && (
              <button
                type="button"
                onClick={() => setOpenPremonitionKey(softPremonitionKey)}
                className="inline-flex min-h-9 items-center gap-1 rounded-md border border-violet-400/40 bg-violet-500/[0.07] px-2.5 text-[11px] font-bold text-violet-200 transition-colors duration-150 hover:bg-violet-500/12 cursor-pointer"
              >
                ⚡꿈틀
              </button>
            )}
          </div>
        )}

      {/* v12.77 UCL knockout prep that does not stop the screen (2nd legs, friend ties, spectators) */}
      {uclKoFlowKey &&
        uclKoPrepMode &&
        uclKoPrepMode !== 'blocking' &&
        flow.kind === 'consent' &&
        !tickerPlaying &&
        !live.cast &&
        uclPreviewOpenKey !== uclKoFlowKey && (
          <div
            id="mpl-ucl-ko-prep-banner"
            className="rounded-lg border border-sky-500/30 bg-ucl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
          >
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <PixelTrophySvg variant="ucl" size={20} />
              <span className="text-xs font-extrabold text-sky-200 break-keep">{flow.label}</span>
              {uclKoPrepMode === 'auto_leg2' && !uclKoAcked && (
                <MpAutoReadyCountdown
                  // (back from the squad editor the count starts again, so a manager can still look it over)
                  key={`${uclKoFlowKey}:${editorOpen || squadSaving ? 'editing' : 'ready'}`}
                  seconds={MP_UCL_LEG2_AUTO_READY_SECONDS}
                  paused={editorOpen || squadSaving}
                  onExpire={handleUclLeg2AutoReady}
                />
              )}
              {uclKoPrepMode === 'friend_tie' && (
                <span className="hud-chip border-amber-400/45 bg-amber-500/10 text-amber-200">
                  <Swords className="w-3 h-3" />
                  친구 맞대결 · 전술은 맞대결 화면에서
                </span>
              )}
              {(uclKoPrepMode === 'spectate' || uclKoAcked) && (
                <span className="text-[11px] font-bold text-slate-400 break-keep">
                  {(() => {
                    const req =
                      flow.requiredClubIds && flow.requiredClubIds.length > 0
                        ? flow.requiredClubIds
                        : [];
                    const waiting = pendingAckNames(flow.key, req);
                    return waiting.length > 0 ? `${waiting.join(', ')} 준비를 기다리는 중` : '곧 시작';
                  })()}
                </span>
              )}
              {!flow.allEliminated &&
                waitSlotFor(
                  uclKoPrepMode === 'spectate' || uclKoAcked,
                  pendingAckNames(flow.key, flow.requiredClubIds ?? []).length > 0,
                )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setUclPreviewOpenKey(uclKoFlowKey)}
                className="btn-ghost gap-1.5 px-3 py-2 text-xs border-sky-400/40 text-sky-200 hover:bg-sky-500/10"
              >
                <Shield className="w-3.5 h-3.5" />
                {uclKoPrepMode === 'spectate' ? '대진 보기' : '전술실 열기'}
              </button>
              {uclKoPrepMode === 'auto_leg2' && !uclKoAcked && (
                <button
                  id="mpl-consent-btn"
                  type="button"
                  onClick={() => onAck(uclKoFlowKey)}
                  className="btn-primary gap-1.5 px-4 py-2 text-xs"
                >
                  <Check className="w-3.5 h-3.5" />
                  준비 완료
                </button>
              )}
            </div>
          </div>
        )}

      {isUclStage && !isUclKnockout && flow.kind === 'consent' && !tickerPlaying && !live.cast && (() => {
        const allEliminated = Boolean(flow.allEliminated);
        const requiredClubIds =
          flow.requiredClubIds && flow.requiredClubIds.length > 0
            ? flow.requiredClubIds
            : live.humans.map((h) => h.clubId);
        const survivorHumans = allEliminated
          ? []
          : live.humans.filter((h) => requiredClubIds.includes(h.clubId));
        const readyCount = survivorHumans.filter((h) => hasPlayerAck(h, flow.key)).length;
        const iAmRequired = allEliminated
          ? isHost
          : Boolean(myClubId && requiredClubIds.includes(myClubId));
        const iAcked = ackKeys.includes(flow.key);
        const waitingSurvivors = pendingAckNames(flow.key, requiredClubIds);

        return (
          <div className="rounded-lg border border-sky-500/30 bg-ucl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <PixelTrophySvg variant="ucl" size={20} />
              <span className="text-xs font-extrabold text-sky-200">
                {allEliminated ? flow.label : `${flow.label} · 전술 정비`}
              </span>
              {allEliminated ? (
                <span className="rounded-md border border-rose-500/35 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
                  모두 탈락
                </span>
              ) : (
                <>
                  <span className="text-[11px] font-bold text-sky-200 tabular-nums">
                    준비 {readyCount}/{survivorHumans.length}
                  </span>
                  {waitSlotFor(iAcked || !iAmRequired, waitingSurvivors.length > 0)}
                  {survivorHumans.map((h) => {
                    const ok = hasPlayerAck(h, flow.key);
                    return (
                      <span
                        key={h.clubId}
                        className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-bold ${
                          ok
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : 'border-line-strong bg-canvas text-slate-400'
                        }`}
                      >
                        {ok ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          {h.nickname}
                          {!ok && friendOffline(h.playerId) && ' · 연결 끊김'}
                      </span>
                    );
                  })}
                </>
              )}
            </div>

            {allEliminated ? (
              isHost ? (
                <button
                  id="mpl-consent-btn"
                  type="button"
                  disabled={iAcked}
                  onClick={() => onAck(flow.key)}
                  className="btn-primary gap-1.5 px-4 py-2 text-xs"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  {iAcked ? '진행 중' : '남은 토너먼트 진행'}
                </button>
              ) : (
                <span className="text-[11px] font-bold text-slate-400">
                  방장이 진행하면 이어집니다
                </span>
              )
            ) : !iAmRequired ? (
              <span className="rounded-md border border-line px-2.5 py-1 text-[11px] font-bold text-slate-400 break-keep">
                관전 중 · {waitingSurvivors.length > 0 ? `${waitingSurvivors.join(', ')} 준비를 기다리는 중` : '곧 시작'}
              </span>
            ) : iAcked ? (
              <span className="inline-flex flex-wrap items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300">
                <Check className="w-3.5 h-3.5" />
                준비 완료
                {waitingSurvivors.length > 0 && (
                  <span className="text-slate-400 font-semibold">
                    · {waitingSurvivors.join(', ')} 기다리는 중
                  </span>
                )}
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={!mySquad}
                  onClick={() => openSquadEditor('pitch')}
                  className="btn-ghost gap-1.5 px-3 py-2 text-xs border-sky-400/40 text-sky-200 hover:bg-sky-500/10"
                >
                  <Shield className="w-3.5 h-3.5" />
                  전술 수정
                </button>
                <button
                  id="mpl-consent-btn"
                  type="button"
                  onClick={() => onAck(flow.key)}
                  className="btn-primary gap-1.5 px-4 py-2 text-xs"
                >
                  <Check className="w-3.5 h-3.5" />
                  준비 완료
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* Pre-Season Match 1 Readiness Popup Modal (before Round 1 auto-progress starts) */}
      {activeOverlayModal === 'league_start_consent' && flow.kind === 'consent' && (() => {
        const requiredClubIds =
          flow.requiredClubIds && flow.requiredClubIds.length > 0
            ? flow.requiredClubIds
            : live.humans.map((h) => h.clubId);
        const participants = live.humans.filter((h) => requiredClubIds.includes(h.clubId));
        const readyCount = participants.filter((h) => hasPlayerAck(h, flow.key)).length;
        const iAcked = ackKeys.includes(flow.key);
        const waitingList = pendingAckNames(flow.key, requiredClubIds);

        return (
          <div
            id="mp-league-start-consent-modal"
            className="modal-backdrop fixed inset-0 z-[65] flex items-center justify-center p-3 sm:p-4"
          >
            <ModalBodyLock />
            <div className="modal-panel flex w-full max-w-md max-h-[90dvh] flex-col overflow-hidden">
              <div className="modal-header shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <h2 className="modal-title">
                    {flow.label}
                  </h2>
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                  {waitSlotFor(iAcked, waitingList.length > 0)}
                  <span className="hud-chip shrink-0 border-emerald-500/35 bg-emerald-500/10 text-emerald-300">
                    준비 {readyCount}/{participants.length}
                  </span>
                </div>
              </div>

              <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 space-y-3.5">
                <div className="space-y-1.5">
                  {participants.map((h) => {
                    const ok = hasPlayerAck(h, flow.key);
                    const isMe = h.playerId === playerId;
                    return (
                      <div
                        key={h.clubId}
                        className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs ${
                          ok
                            ? 'border-emerald-500/35 bg-emerald-500/[0.07]'
                            : 'border-line bg-canvas'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <PixelManagerAvatar
                            avatar={h.avatar}
                            clubPrimaryColor={h.profile.primaryColor}
                            clubSecondaryColor={h.profile.secondaryColor}
                            size={24}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 truncate font-extrabold text-white">
                              <span className="truncate">{h.nickname}</span>
                              {isMe && (
                                <span className="shrink-0 rounded border border-emerald-400/50 px-1 py-px text-[10px] font-black text-emerald-300 whitespace-nowrap">
                                  내 팀
                                </span>
                              )}
                            </div>
                            <div className="break-keep text-[10px] leading-tight text-slate-400">
                              {clubNameBesideManager(h.profile.name, h.nickname)}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[10px] font-extrabold ${
                            ok ? 'text-emerald-300' : 'text-slate-500'
                          }`}
                        >
                          {ok ? (
                            <>
                              <Check className="h-3 w-3" />
                              준비 완료
                            </>
                          ) : (
                            <>
                              <Loader2 className="h-3 w-3 animate-spin" />
                              {friendOffline(h.playerId) ? '연결 끊김' : '준비 중'}
                            </>
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>

              </div>
              <div className="shrink-0 border-t border-line px-4 py-3">
                {iAcked ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-3 py-2.5 text-xs font-bold text-emerald-200">
                      <Check className="h-3.5 w-3.5" />
                      준비 완료
                      {waitingList.length > 0 && (
                        <span className="text-slate-400 font-semibold">
                          · {waitingList.join(', ')} 기다리는 중
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={!mySquad}
                      onClick={() => openSquadEditor('pitch')}
                      className="btn-ghost w-full gap-1.5 px-3 py-2 text-xs"
                    >
                      <Shield className="w-3.5 h-3.5 text-slate-400" />
                      전술 수정
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      id="mpl-start-tactics-btn"
                      type="button"
                      disabled={!mySquad}
                      onClick={() => openSquadEditor('pitch')}
                      className="btn-ghost gap-1.5 px-3 py-2.5 text-xs border-sky-400/40 text-sky-200 hover:bg-sky-500/10"
                    >
                      <Shield className="w-3.5 h-3.5" />
                      전술 수정
                    </button>
                    <button
                      id="mpl-consent-btn"
                      type="button"
                      onClick={() => onAck(flow.key)}
                      className="btn-primary gap-1.5 px-3 py-2.5 text-xs"
                    >
                      <Check className="w-3.5 h-3.5" />
                      준비 완료
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Centered Popup Modal — UCL Knockout Live Multicast Board */}
      {activeOverlayModal === 'cast' && live.cast && (
        <MpUclMulticastBoard
          cast={live.cast}
          clubsById={clubsById}
          humans={live.humans}
          myClubId={myClubId}
          squads={castSquads}
          bracketTies={
            bracketUcl
              ? Object.values(bracketUcl.ties).flat()
              : undefined
          }
          onLiveOverlays={handleCastLiveOverlays}
        />
      )}

      {/* Live Scoreboard: Centered Popup Modal during UCL League Phase playback; collapsible past results when settled; inline during domestic league */}
      {live.ticker && live.ticker.matches.length > 0 && (
        isUclStage ? (
          activeOverlayModal === 'lp_ticker' ? (
            <div
              id="mp-ucl-lp-cast-modal"
              className="modal-backdrop fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-4"
            >
              <ModalBodyLock />
              <div className="modal-panel flex w-full max-w-3xl max-h-[90dvh] flex-col overflow-hidden">
                <div className="modal-header shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <h2 className="modal-title modal-title--sky tabular-nums">
                      {live.ticker.title}
                    </h2>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-[10px] font-black text-rose-300 whitespace-nowrap">
                    <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
                    LIVE
                  </span>
                </div>
                <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y p-3 sm:p-4">
                  <MpLiveTicker
                    ticker={live.ticker}
                    clubsById={clubsById}
                    humans={live.humans}
                    myClubId={myClubId}
                    durationMs={Math.max(3600, Math.min(8200, live.autoMs - 900))}
                    onDone={handleTickerDone}
                    useUclPkVisual
                    squads={castSquads}
                  />
                </div>
              </div>
            </div>
          ) : !isUclKnockout ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowPastUclRound((prev) => !prev)}
                  className="min-h-9 btn-ghost min-w-0 gap-1.5 px-2.5 py-1.5 text-[11px] border-sky-500/30 text-sky-200 hover:bg-sky-500/10"
                >
                  {showPastUclRound ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                  지난 라운드 결과 · {live.ticker.title}
                </button>
              </div>
              {showPastUclRound && (
                <MpLiveTicker
                  ticker={live.ticker}
                  clubsById={clubsById}
                  humans={live.humans}
                  myClubId={myClubId}
                  durationMs={Math.max(3600, Math.min(8200, live.autoMs - 900))}
                  onDone={handleTickerDone}
                  useUclPkVisual
                  squads={castSquads}
                />
              )}
            </div>
          ) : null
        ) : (
          <MpLiveTicker
            ticker={live.ticker}
            clubsById={clubsById}
            humans={live.humans}
            myClubId={myClubId}
            durationMs={Math.max(3600, Math.min(8200, live.autoMs - 900))}
            onDone={handleTickerDone}
          />
        )
      )}

      {/* Mobile (<lg) Compact Section Switcher — eliminates long vertical scroll between main & sidebar */}
      <div
        className="lg:hidden grid grid-cols-3 border-b border-line"
      >
        {(
          [
            {
              id: 'main' as const,
              label: isUclKnockout ? '토너먼트 대진표' : isUclStage ? 'UCL 진행' : '진행 · 결과',
            },
            {
              id: 'table' as const,
              label: isUclStage
                ? isUclKnockout
                  ? '라운드 요약'
                  : '순위 요약'
                : '리그 순위표',
            },
            {
              id: 'leaders' as const,
              label: isUclStage ? 'UCL 기록' : '득점 · 도움',
            },
          ] as { id: MobileSection; label: string }[]
        ).map((sec) => {
          const active = mobileSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => setMobileSection(sec.id)}
              className={`min-w-0 truncate border-b-2 px-1.5 sm:px-2 py-2 text-[11px] sm:text-xs font-bold transition-colors duration-150 cursor-pointer touch-manipulation ${
                active
                  ? isUclStage ? 'border-sky-400 text-sky-100' : 'border-emerald-400 text-white'
                  : 'border-transparent text-slate-400'
              }`}
            >
              {sec.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 items-start">
        {/* Left Main Column (8 cols on desktop; visible when mobileSection === 'main' on mobile) */}
        <div
          className={`lg:col-span-8 space-y-3 ${
            mobileSection === 'main' ? 'block' : 'hidden lg:block'
          }`}
        >
          {/* Friends strip — displays live UCL standings/knockout status during Phase 2 */}
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {live.humans.map((h) => {
              const hl = view.byClub[h.clubId];
              const online = onlinePlayerIds.includes(h.playerId);
              const isMe = h.playerId === playerId;
              const inUcl = Boolean(isUclStage && live.ucl?.humanClubIds.includes(h.clubId));

              const leagueRankIdx = view.standings.findIndex((r) => r.teamId === h.clubId);
              const leagueRow = leagueRankIdx === -1 ? null : view.standings[leagueRankIdx];
              const uclRankIdx = isUclStage
                ? view.uclStandings.findIndex((r) => r.teamId === h.clubId)
                : -1;
              const uclRow = uclRankIdx === -1 ? null : view.uclStandings[uclRankIdx];

              const nextOpp = hl?.nextOpponentId ? clubsById[hl.nextOpponentId] : null;
              const nextIsFriend = Boolean(
                hl?.nextOpponentId && humanIds.has(hl.nextOpponentId),
              );
              const rawRecent = hl?.recent ?? [];
              const safeRecent =
                tickerPlaying && playingClubIds.has(h.clubId)
                  ? rawRecent.slice(0, Math.max(0, rawRecent.length - 1))
                  : rawRecent;

              const sq = publicSquads[h.clubId] ?? (isMe ? mySquad : null);
              const traitId = sq?.managerTraitId ?? h.managerTraitId;
              const traitDef = traitId ? MANAGER_TRAITS[traitId] : null;
              const fitDetail =
                traitId && sq?.starters?.length
                  ? evaluateManagerFitDetail({
                      traitId,
                      starters: sq.starters,
                      tactic: sq.tactic,
                    })
                  : null;
              const traitFitCount =
                fitDetail && fitDetail.scalingMode === 'progressive'
                  ? `${fitDetail.matchedCount}/${fitDetail.totalSlots}`
                  : null;
              const traitTrigger = fitDetail?.situationalRule?.shortTrigger ?? null;

              return (
                <div
                  key={h.clubId}
                  role="button"
                  tabIndex={0}
                  onClick={() => setInspectedHumanClubId(h.clubId)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setInspectedHumanClubId(h.clubId);
                    }
                  }}
                  title={`${h.nickname} (${clubNameBesideManager(h.profile.name, h.nickname)}) 스쿼드 보기`}
                  className={`min-w-0 rounded-lg border p-2.5 space-y-1.5 cursor-pointer transition-colors duration-150 select-none touch-manipulation ${
                    isMe
                      ? isUclStage
                        ? 'border-sky-400/50 bg-ucl hover:bg-hover'
                        : 'border-emerald-500/45 bg-raised hover:bg-hover'
                      : isUclStage
                        ? 'border-sky-500/20 bg-ucl hover:bg-hover'
                        : 'border-line bg-panel hover:bg-hover'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="relative shrink-0">
                      <PixelManagerAvatar
                        avatar={h.avatar}
                        clubPrimaryColor={h.profile.primaryColor}
                        clubSecondaryColor={h.profile.secondaryColor}
                        size={28}
                      />
                      <span
                        className={`absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full ${
                          online ? 'bg-emerald-400' : 'bg-slate-600'
                          }`}
                          title={online ? '접속 중' : '연결 끊김'}
                          />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 truncate text-[11px] font-extrabold text-white">
                        <span className="truncate">{h.nickname}</span>
                        {isMe && (
                          <span className="shrink-0 rounded border border-emerald-400/50 px-1 text-[10px] font-black text-emerald-300 whitespace-nowrap">
                            내 팀
                          </span>
                        )}
                      </div>
                      <div className="break-keep text-[10px] leading-tight text-slate-400">
                        {clubNameBesideManager(h.profile.name, h.nickname)}
                      </div>
                    </div>
                    <div className="ml-auto text-right shrink-0">
                      {isUclStage && live.ucl ? (
                        inUcl ? (
                          live.ucl.stage === 'league_phase' && uclRankIdx >= 0 ? (
                            <>
                              <div
                                className={`font-mono text-xs font-black tabular-nums ${
                                  (uclRow?.played ?? 0) === 0 ? 'text-slate-400' : uclZoneOf(uclRankIdx + 1).rankCls
                                }`}
                              >
                                {(uclRow?.played ?? 0) === 0 ? '-' : `${uclRankIdx + 1}위`}
                              </div>
                              <div className="text-[10px] font-bold text-slate-400 tabular-nums">
                                {uclRow?.points ?? 0}점
                              </div>
                            </>
                          ) : (
                            <div className="max-w-[4.75rem] text-[10px] font-extrabold leading-tight text-sky-300 break-keep">
                              {getClubUclKnockoutStatus(h.clubId).label.replace(' 토너먼트', '')}
                            </div>
                          )
                        ) : (
                          <div className="text-[10px] font-bold text-slate-500">미진출</div>
                        )
                      ) : (
                        <>
                          <div className="font-mono text-xs font-black text-white tabular-nums">
                            {leagueRankIdx === -1 || (leagueRow?.played ?? 0) === 0 ? '-' : `${leagueRankIdx + 1}위`}
                          </div>
                          <div className="text-[10px] font-bold text-slate-400 tabular-nums">
                            {leagueRow?.points ?? 0}점
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                  {traitDef && (
                    <div title={`${traitDef.name} · ${traitDef.effectSummary}`} className="space-y-0.5 text-[10px]">
                      <div className="flex items-center justify-between gap-1 min-w-0">
                        <span className="inline-flex items-center gap-1 min-w-0 font-bold text-slate-200">
                          <span
                            className="h-1.5 w-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: traitDef.badgeColor }}
                          />
                          <span className="min-w-0 break-keep leading-tight">{traitDef.name}</span>
                          {traitFitCount && (
                            <span className="whitespace-nowrap shrink-0 font-mono text-amber-300 tabular-nums">
                              {traitFitCount}
                            </span>
                          )}
                        </span>
                        {sq?.formation && (
                          <span className="whitespace-nowrap shrink-0 font-mono font-bold text-slate-400">
                            {formatFormationShort(sq.formation)}
                          </span>
                        )}
                      </div>
                      {traitTrigger && (
                        <div className="truncate font-bold text-amber-300/90 tabular-nums">{traitTrigger}</div>
                      )}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold">
                    <span
                      title="친구와 치른 맞대결 전적"
                      className="inline-flex items-center gap-0.5 whitespace-nowrap rounded border border-line bg-canvas px-1.5 py-0.5 text-amber-200 tabular-nums"
                    >
                      <Swords className="w-2.5 h-2.5 text-amber-300" />
                      맞대결 {hl?.h2h.won ?? 0}승 {hl?.h2h.drawn ?? 0}무 {hl?.h2h.lost ?? 0}패
                    </span>
                    {safeRecent.slice(-3).map((m, idx) => {
                      const isHome = m.homeTeamId === h.clubId;
                      return (
                        <span
                          key={`${m.label}-${idx}`}
                          title={m.label}
                          className={`rounded border px-1 py-0.5 tabular-nums ${resultTone(m, h.clubId)}`}
                        >
                          {isHome ? m.homeGoals : m.awayGoals}-{isHome ? m.awayGoals : m.homeGoals}
                        </span>
                      );
                    })}
                  </div>
                  {!isUclStage && nextOpp && live.stage === 'league' && (
                    <div
                      className={`break-keep text-[10px] font-bold ${
                        nextIsFriend ? 'text-amber-300' : 'text-slate-500'
                      }`}
                    >
                      다음 {nextOpp.name}
                    </div>
                  )}
                  {isUclStage && inUcl && live.ucl?.stage === 'league_phase' && uclRankIdx >= 0 && (uclRow?.played ?? 0) > 0 && (
                    <div className="flex items-center justify-between text-[10px]">
                      <span
                        className={`rounded border px-1.5 py-px text-[10px] font-bold ${
                          uclZoneOf(uclRankIdx + 1).badgeCls
                        }`}
                      >
                        {uclZoneOf(uclRankIdx + 1).label}
                      </span>
                      <span className="font-mono text-slate-400 tabular-nums">
                        득실 {(uclRow?.goalDifference ?? 0) >= 0 ? `+${uclRow?.goalDifference ?? 0}` : uclRow?.goalDifference}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Navigation Tabs — tailored per phase */}
          <div
            className="flex max-w-full items-stretch overflow-x-auto border-b border-line"
          >
            {(isUclStage
              ? ([
                  {
                    id: 'ucl',
                    label: isUclKnockout
                      ? 'UCL 토너먼트 대진표'
                      : 'UCL 36팀 순위표',
                  },
                  ...(isUclKnockout
                    ? [{ id: 'lp_table' as const, label: '리그 페이즈 순위' }]
                    : []),
                  { id: 'results', label: '친구 경기 결과' },
                  { id: 'domestic', label: '국내 리그 · 컵' },
                ] as { id: DashTab; label: string }[])
              : ([
                  { id: 'results', label: '라운드 결과' },
                  { id: 'cup', label: live.cup?.meta.koreanName ?? '컵' },
                ] as { id: DashTab; label: string }[])
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTabChoice(t.id)}
                className={`shrink-0 border-b-2 px-3 py-2 text-xs font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                  tab === t.id
                    ? isUclStage ? 'border-sky-400 text-sky-100' : 'border-emerald-400 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'results' && (
            <div className="space-y-2.5">
              {isUclStage && view.uclLastScores.length > 0 && (
                <div className="rounded-lg border border-sky-500/25 bg-ucl p-2.5 space-y-2">
                  <div className="hud-title hud-title--sky text-[11px] text-sky-300">
                    {view.uclLastScores[0].label}
                  </div>
                  <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                    {view.uclLastScores.map((m, idx) => (
                      <ScoreLine key={idx} m={m} clubsById={clubsById} humanIds={humanIds} />
                    ))}
                  </div>
                </div>
              )}
              {!isUclStage && view.cupNews.length > 0 && (
                <div className="rounded-lg border border-line bg-panel p-2.5 space-y-1.5">
                  <div className="hud-title hud-title--gold text-[11px] text-amber-200">
                    {view.cupNews[0].label}
                  </div>
                  <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                    {view.cupNews.map((m, idx) => (
                      <ScoreLine key={idx} m={m} clubsById={clubsById} humanIds={humanIds} />
                    ))}
                  </div>
                </div>
              )}
              {!isUclStage && view.lastRound && (
                <div className="rounded-lg border border-line bg-panel p-2.5 space-y-2">
                  <div className="hud-title hud-title--mono text-[11px] text-slate-200 tabular-nums">
                    {view.lastRound.round}R 결과
                  </div>
                  <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                    {view.lastRound.scores.map((m, idx) => (
                      <ScoreLine key={idx} m={m} clubsById={clubsById} humanIds={humanIds} />
                    ))}
                  </div>
                </div>
              )}
              {isUclStage && view.uclLastScores.length === 0 && (
                <div className="empty-state">
                  라운드가 끝나면 결과가 나옵니다.
                </div>
              )}
            </div>
          )}

          {tab === 'cup' && view.cup && (
            <div className="rounded-lg border border-line bg-panel p-2 overflow-x-auto">
              <CupBracketView cup={view.cup} clubs={live.clubs} leagueId={live.leagueId} />
            </div>
          )}

          {tab === 'domestic' && isUclStage && (
            <div className="space-y-3">
              <SideStandings
                standings={view.standings}
                humans={live.humans}
                myClubId={myClubId}
                uclSpots={leagueMeta.uclSpots}
                relegationSpots={leagueMeta.relegationSpots}
              />
              {view.cup && (
                <div className="rounded-lg border border-line bg-panel p-2 overflow-x-auto">
                  <CupBracketView cup={view.cup} clubs={live.clubs} leagueId={live.leagueId} />
                </div>
              )}
            </div>
          )}

          {tab === 'lp_table' && live.ucl && (
            <StandingsTable
              standings={view.uclStandings}
              clubsById={clubsById}
              uclSpots={8}
              midZoneSpots={24}
              relegationSpots={12}
              title="UCL 리그 페이즈 최종 순위"
              topZoneLabel="1~8위 16강 직행"
              midZoneLabel="9~24위 플레이오프"
              bottomZoneLabel="25~36위 탈락"
              accent="ucl"
            />
          )}

          {tab === 'ucl' && live.ucl && bracketUcl && (
            <div className="space-y-2">
              {!isUclKnockout ? (
                <StandingsTable
                  standings={view.uclStandings}
                  clubsById={clubsById}
                  uclSpots={8}
                  midZoneSpots={24}
                  relegationSpots={12}
                  title={`리그 페이즈 순위 (${displayUclLpRound}/8R)`}
                  topZoneLabel="1~8위 16강 직행"
                  midZoneLabel="9~24위 플레이오프"
                  bottomZoneLabel="25~36위 탈락"
                  accent="ucl"
                />
              ) : (
                <UclBracketTree
                  ucl={bracketUcl}
                  clubsById={clubsById}
                  myClubId={myClubId}
                  participants={bracketParticipants}
                  liveTieOverlays={activeCastOverlays}
                  hideChampion={Boolean(live.cast && !castSettled)}
                />
              )}
            </div>
          )}
        </div>

        {/* Right Side Column (4 cols on desktop; split cleanly into table / leaders on mobile) */}
        <div
          className={`lg:col-span-4 space-y-2.5 ${
            mobileSection === 'main' ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className={mobileSection === 'table' ? 'block' : 'hidden lg:block'}>
            {isUclStage && bracketUcl ? (
              !isUclKnockout ? (
                <SideUclStandings
                  standings={view.uclStandings}
                  humans={live.humans}
                  myClubId={myClubId}
                  round={displayUclLpRound}
                />
              ) : (
                <SideUclKnockoutCard
                  ucl={bracketUcl}
                  clubsById={clubsById}
                  humans={live.humans}
                  myClubId={myClubId}
                  onOpenBracket={() => {
                    setTabChoice('ucl');
                    setMobileSection('main');
                  }}
                />
              )
            ) : (
              <SideStandings
                standings={view.standings}
                humans={live.humans}
                myClubId={myClubId}
                uclSpots={leagueMeta.uclSpots}
                relegationSpots={leagueMeta.relegationSpots}
              />
            )}
          </div>

          <div className={mobileSection === 'leaders' ? 'block' : 'hidden lg:block'}>
            <LeagueLeadersSideCard
              scorers={isUclStage ? view.uclTopScorers : view.topScorers}
              assisters={isUclStage ? view.uclTopAssisters : view.topAssisters}
              myClubId={myClubId}
              friendLabelByClub={friendLabelByClub}
              maxRows={5}
              desktopLayout="stack"
              competitionPrefix={isUclStage ? 'UCL' : undefined}
              accent={isUclStage ? 'ucl' : 'league'}
              onSelectPlayer={handleInspectLeader}
            />
          </div>
        </div>
      </div>

      {activeOverlayModal === 'editor' && mySquad && (
        <MpLeagueSquadEditor
          squad={mySquad}
          managerTraitId={mySquad.managerTraitId}
          staffCoachId={hiredStaffCoachId}
          ffpChemPenalty={ffpChemPenalty}
          tacticalHistory={mine?.tacticalAdaptation?.history}
          conditions={mine?.conditions ?? {}}
          userClub={myHuman?.profile}
          managerName={myHuman?.nickname}
          managerAvatar={myHuman?.avatar}
          focusedPlayerIds={mine?.focusedDevelopmentPlayerIds}
          awakeningProgressByPlayerId={mine?.awakeningProgressByPlayerId}
          awakeningPremonitions={mine?.awakeningPremonitions}
          awakenedPlayers={mine?.awakenedPlayers}
          playerAdaptationMatches={mine?.playerAdaptationMatches}
          initialTab={editorInitialTab}
          onToggleFocusedPlayer={onToggleFocusedPlayer}
          onSave={onSaveSquad}
          onClose={onCloseEditor}
        />
      )}

      {activeOverlayModal === 'ucl_preview' && live.ucl && flow.kind === 'consent' && (() => {
        const allEliminated = Boolean(flow.allEliminated);
        const requiredClubIds =
          flow.requiredClubIds && flow.requiredClubIds.length > 0
            ? flow.requiredClubIds
            : live.humans.map((h) => h.clubId);
        return (
          <MpUclMatchPreviewModal
            key={flow.key}
            ucl={live.ucl}
            leagueId={live.leagueId}
            clubsById={clubsById}
            humans={live.humans}
            publicSquads={publicSquads}
            byClub={live.byClub}
            myClubId={myClubId}
            mySquad={mySquad}
            myConditions={mine?.conditions}
            myStaffCoachId={hiredStaffCoachId}
            myFfpChemPenalty={ffpChemPenalty}
            myTacticalHistory={mine?.tacticalAdaptation?.history}
            isHost={isHost}
            flowKey={flow.key}
            flowLabel={flow.label}
            requiredClubIds={requiredClubIds}
            allEliminated={allEliminated}
            hasPlayerAck={hasPlayerAck}
            iAcked={ackKeys.includes(flow.key)}
            waitingSurvivors={pendingAckNames(flow.key, requiredClubIds)}
            waitSlot={
              allEliminated
                ? null
                : waitSlotFor(
                    ackKeys.includes(flow.key) ||
                      !(myClubId && requiredClubIds.includes(myClubId)),
                    pendingAckNames(flow.key, requiredClubIds).length > 0,
                  )
            }
            onSaveSquad={onSaveSquadAsync ?? onSaveSquad}
            onAck={onAck}
            onInspectPlayer={(player) => setInspected({ player })}
            onClose={uclKoPrepMode === 'blocking' ? undefined : () => setUclPreviewOpenKey(null)}
          />
        );
      })()}

      {activeOverlayModal === 'cup_champ' && live.cup && (
        <MpCupChampionPopup
          key={openCupPopupKey ?? `mp-cup-${live.seasonKey}`}
          cup={live.cup}
          leagueId={live.leagueId}
          clubsById={clubsById}
          humans={live.humans}
          myClubId={myClubId}
          onClose={() => setOpenCupPopupKey(null)}
        />
      )}

      {activeOverlayModal === 'summary' && live.summary && (
        <MpLeagueSeasonSummary
          key={`mp-summary-${live.seasonKey}`}
          leagueLabel={LEAGUE_LABEL[live.leagueId]}
          leagueId={live.leagueId}
          summary={live.summary}
          standings={live.standings}
          humans={live.humans}
          clubsById={clubsById}
          squads={publicSquads}
          byClub={live.byClub}
          myClubId={myClubId}
          cup={live.cup}
          uclEnabled={live.uclEnabled}
          uclHumanClubIds={live.ucl?.humanClubIds ?? []}
          h2hByClub={h2hByClub}
          acked={summaryActive && flow.kind === 'summary' && ackKeys.includes(flow.key)}
          waitingNames={flow.kind === 'summary' ? pendingAckNames(flow.key) : []}
          waitSlot={
            flow.kind === 'summary'
              ? waitSlotFor(ackKeys.includes(flow.key), pendingAckNames(flow.key).length > 0)
              : null
          }
          canContinue={summaryActive}
          onContinue={() => {
            if (flow.kind === 'summary') onAck(flow.key);
          }}
          onClose={summaryActive ? undefined : () => setSummaryReviewOpen(false)}
        />
      )}

      {activeOverlayModal === 'event' && mine && myHuman && (
        <ManagerEventModal
          key={`mp-event-${visibleEvent ? visibleEvent.templateId : (resolutionKey ?? 'res')}`}
          activeEvent={visibleEvent}
          lastResolution={showResolution ? mine.resolution : null}
          managerAvatar={myHuman.avatar}
          managerName={myHuman.nickname}
          userClub={myHuman.profile}
          hasHeadCoach={Boolean(hiredStaffCoachId)}
          waitSlot={visibleEvent && flow.kind === 'event' ? waitSlotFor(false, false) : null}
          onSelectChoice={onEventChoice}
          onDismissResolution={() => {
            if (resolutionKey) onDismissResolution(resolutionKey);
          }}
        />
      )}

      {activeOverlayModal === 'injury' && mine && mySquad && chemistry && ratings && (
        <InjuryAlertModal
          key={`mp-injury-${mine.alerts.map((a) => a.playerId).join(',')}`}
          alerts={mine.alerts}
          formation={mySquad.formation}
          starters={mySquad.starters}
          bench={mySquad.bench}
          chemistry={chemistry}
          ratings={ratings}
          managerTraitId={mySquad.managerTraitId}
          conditionMap={mine.conditions}
          onSwapSlots={handleInjurySwap}
          onConfirmClose={onInjuryAck}
        />
      )}

      {activeOverlayModal === 'staff_coach' &&
        mine?.staffCoach &&
        mySquad && (
          <StaffCoachHireModal
            key={`mp-coach-${mine.staffCoach.offeredCoachIds.join(',')}`}
            offeredCoachIds={mine.staffCoach.offeredCoachIds}
            activeTactic={mySquad.tactic}
            onHire={(coachId) => onHireStaffCoach?.(coachId)}
            onSkip={() => onSkipStaffCoach?.()}
          />
        )}

      {activeOverlayModal === 'transfer' &&
        mine &&
        mySquad &&
        flow.kind === 'transfer' && (
          <MpLeagueTransferModal
            key={`mp-transfer-${flow.key}`}
            windowIndex={live.transferWindowIndex ?? 1}
            offers={mine.offers}
            offerClubs={mine.offerClubs}
            attemptsLeft={mine.attemptsLeft}
            tradeNote={mine.tradeNote}
            myStarters={mySquad.starters}
            myBench={mySquad.bench}
            myFormation={mySquad.formation}
            myTactic={mySquad.tactic}
            managerTraitId={mySquad.managerTraitId}
            managerName={myHuman?.nickname}
            managerAvatar={myHuman?.avatar}
            staffCoachId={hiredStaffCoachId}
            ffpChemPenalty={ffpChemPenalty}
            focusedPlayerIds={mine.focusedDevelopmentPlayerIds}
            awakeningPremonitions={mine.awakeningPremonitions}
            playerAdaptationMatches={mine.playerAdaptationMatches}
            myRank={myRank}
            leagueSize={live.standings.length || 20}
            conditionMap={mine.conditions}
            availableCashM={mine.budget?.transferCashM ?? 0}
            ffpTier={mine.budget?.ffpTier ?? 0}
            busy={actionBusy}
            done={transferDone}
            waitingNames={transferWaiting}
            waitSlot={waitSlotFor(transferDone, transferWaiting.length > 0)}
            onAccept={onTradeAccept}
            onReject={onTradeReject}
            onCounter={onTradeCounter}
            onSaveSquad={onSaveSquad}
            onFinish={() => onAck(flow.key)}
            onMinimize={() => setMinimizedTransferKey(flow.key)}
          />
        )}

      {activeOverlayModal === 'ffp_notice' && mine?.budget && (
        <FfpOpeningNoticeModal
          key={ffpNoticeKey ?? `mp-ffp-${live.seasonKey}`}
          budgetState={mine.budget}
          managerAvatar={myHuman?.avatar}
          managerName={myHuman?.nickname}
          userClub={myHuman?.profile}
          onDismiss={handleDismissFfp}
        />
      )}

      {activeOverlayModal === 'awakening' && visibleAwakeningEntry && (
        <AwakeningCelebrationModal
          key={visibleAwakeningEntry.seenKey}
          alert={visibleAwakeningEntry.alert}
          stageLabel={describeMatchStage(visibleAwakeningEntry.alert, matchStageContext)}
          onDismiss={handleDismissAwakening}
          club={myHuman?.profile}
        />
      )}

      {activeOverlayModal === 'premonition' && visiblePremonitionEntry && (
        <AwakeningPremonitionModal
          key={visiblePremonitionEntry.seenKey}
          alert={visiblePremonitionEntry.alert}
          stageLabel={describeMatchStage(visiblePremonitionEntry.alert, matchStageContext)}
          onDismiss={handleDismissPremonition}
        />
      )}

      {activeOverlayModal === 'adaptation' && visibleAdaptationEntry && (
        <TacticalAdaptationModal
          key={visibleAdaptationEntry.key}
          alert={visibleAdaptationEntry.alert}
          managerAvatar={myHuman?.avatar}
          managerName={myHuman?.nickname}
          userClub={myHuman?.profile}
          onDismiss={handleDismissAdaptation}
          onGoToTactics={() => {
            handleDismissAdaptation();
            openSquadEditor('pitch');
          }}
        />
      )}

      {activeOverlayModal === 'lp_table' && uclView && (
        <UclLeaguePhaseStandingsModal
          key={openLpPopupKey ?? `mp-lp-table-${live.seasonKey}`}
          ucl={uclView.ucl}
          clubsById={uclView.clubsById}
          teamEntryById={uclView.teamEntryById}
          onClose={() => setOpenLpPopupKey(null)}
        />
      )}

      {activeOverlayModal === 'milestone' && uclView && milestone && myHuman && (
        <UclMilestoneModal
          key={openMilestoneKey ?? `mp-milestone-${milestone}`}
          milestone={milestone}
          ucl={uclView.ucl}
          leagueId={live.leagueId}
          userClub={myHuman.profile}
          managerName={myHuman.nickname}
          managerAvatar={myHuman.avatar}
          clubsById={uclView.clubsById}
          uclPlayerStats={uclView.uclPlayerStats}
          isTreble={isTreble}
          onClose={() => setOpenMilestoneKey(null)}
        />
      )}

      {inspectedHumanClubId && (() => {
        const targetHuman = live.humans.find(
          (h) => h.clubId === inspectedHumanClubId,
        );
        const targetClub =
          clubsById[inspectedHumanClubId] ??
          (targetHuman
            ? {
                id: targetHuman.clubId,
                name: targetHuman.profile.name,
                shortName: targetHuman.profile.shortName,
                primaryColor: targetHuman.profile.primaryColor,
                secondaryColor: targetHuman.profile.secondaryColor,
                pattern: targetHuman.profile.pattern,
                att: 80,
                mid: 80,
                def: 80,
                formation: '4-3-3' as const,
                defaultTactic: 'balanced' as const,
                topScorers: ['', '', ''] as [string, string, string],
              }
            : null);
        const targetSquad =
          publicSquads[inspectedHumanClubId] ??
          (inspectedHumanClubId === myClubId ? mySquad : null);
        const roster = targetSquad
          ? [...targetSquad.starters, ...targetSquad.bench]
          : [];
        return (
          <ClubSquadModal
            club={targetClub}
            roster={roster}
            starters={targetSquad?.starters}
            bench={targetSquad?.bench}
            formation={targetSquad?.formation}
            tactic={targetSquad?.tactic}
            managerOverride={
              targetHuman
                ? {
                    name: `${formatManagerTitle(targetHuman.nickname)}`,
                    traitId:
                      targetSquad?.managerTraitId ?? targetHuman.managerTraitId,
                    avatar: targetHuman.avatar,
                  }
                : null
            }
            defaultViewMode="formation"
            conditionMap={
              inspectedHumanClubId === myClubId ? mine?.conditions : undefined
            }
            isolateFromGameContext
            onSelectPlayer={(player) => {
              setInspected({ player, stats: null });
            }}
            onClose={() => setInspectedHumanClubId(null)}
          />
        );
      })()}

      {inspected && (
        <PlayerDetailModal
          player={inspected.player}
          seasonStats={inspected.stats ?? null}
          managerTraitId={mySquad?.managerTraitId}
          condition={mine?.conditions?.[inspected.player.id] ?? null}
          ignoreSeasonCondition
          onClose={() => setInspected(null)}
        />
      )}
    </div>
  );
}
