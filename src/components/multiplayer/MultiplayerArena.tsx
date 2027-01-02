import {
  Check,
  Crown,
  Dices,
  Loader2,
  LogOut,
  MessageSquareQuote,
  Play,
  RotateCcw,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { calculateChemistry, calculateTeamRatings } from '../../engine/chemistryEngine';
import {
  optimizeBestLineup,
  optimizeCurrentStartersForFormation,
  remapStartersForFormation,
} from '../../engine/lineupOptimizer';
import {
  simulateExtraTimeFirstHalf,
  simulateExtraTimeSecondHalfAndPenalties,
  simulateFirstHalf,
  simulateSecondHalf,
} from '../../engine/matchEngine';
import type { UserMatchContext } from '../../engine/matchEngine';
import { createMatchRng } from '../../engine/matchSeed';
import {
  applyPlayerTacticsEdit,
  describeTouchlineChange,
  markMpLiveOrderConsumed,
  mpLiveHalfOf,
  MP_LIVE_ORDER_MAX_PER_SIDE,
  mpLiveOrderKey,
  nextMpLiveOrderSeq,
  playerTacticsSignature,
  playMpLiveOrder,
  readMpLiveOrderOutcome,
  readPendingMpLiveOrder,
  resolveMpLiveOrderMinute,
  resolveMpReentryBreak,
  sanitizeMpPlayerTactics,
  sanitizeMpTeamStyle,
} from '../../engine/mpTacticsSync';
import type { PlayerTacticsEdit } from '../../engine/mpTacticsSync';
import {
  appendTouchlineSegment,
  sanitizeTouchlineDirectives,
} from '../../engine/staminaEngine';
import { livePeriodMetricsOf, readHalftimeHint } from '../../engine/liveResolveMerge';
import { setTeamStyleAxisLevel } from '../../engine/teamStyleEngine';
import {
  clearLocalMpDraft,
  clearMyTacticBarrier,
  clearRoomCodeFromUrl,
  createOptimisticSettingsSync,
  createRoom,
  fetchRoomSnapshot,
  getOrCreateMpPlayerId,
  joinRoomByCode,
  leaveRoom,
  loadActiveRoomCode,
  MP_GUEST_TEAM_ID,
  MP_HOST_TEAM_ID,
  publishMatchState,
  resetRoomForSameTeamRematch,
  startBlindDraft,
  submitBlindDraftLineup,
  submitTacticBarrier,
  subscribeToRoom,
  updateDraftProgress,
  updatePlayerProfile,
  updatePlayerReady,
  updatePlayerReadyWithSubmission,
  updateRoomSettings,
  updateRoomStatus,
} from '../../services/multiplayerService';
import type { OptimisticSettingsSyncController } from '../../services/multiplayerService';
import { describeServiceError } from '../../services/serviceErrorText';
import { createPreSeasonLive } from '../../engine/mpLeagueDraft';
import { startMpLeagueRoom } from '../../services/mpLeagueService';
import {
  loadUnsavedMpResult,
  formatMpSeries,
  nextMpSeriesWins,
  storeUnsavedMpResult,
} from '../../services/multiplayerResultSave';
import { useGame } from '../../store/GameContext';
import type {
  FormationId,
  ManagerAvatarConfig,
  ManagerRouletteState,
  ManagerTraitId,
  UserClubProfile,
} from '../../types/game';
import { DEFAULT_MANAGER_AVATAR, DEFAULT_MANAGER_NAME } from '../../types/game';
import type {
  Club,
  Fixture,
  LiveHalftimeState,
  LiveTempoMode,
  LiveTouchlineDirectives,
  LiveTouchlineSegment,
  MatchResult,
  TacticId,
} from '../../types/league';
import {
  isMpFinishedStatus,
  isMpLiveMatchStatus,
  isMpTacticsStatus,
} from '../../types/multiplayer';
import type {
  MpLineupPayload,
  MpMatchPhase,
  MpMatchState,
  MpRoomMode,
  MpRoomRow,
  MpRoomSettings,
  MpRoomSnapshot,
  MpTacticBarrierPhase,
  MpTacticSubmission,
} from '../../types/multiplayer';
import { normalizeMpLeagueSettings } from '../../types/mpLeague';
import type { Player, SubPosition } from '../../types/player';
import type { PlayerTacticsConfig, TeamStyleAxisId, TeamStyleTweaks } from '../../types/tactics';
import { createDefaultPlayerTacticsConfig } from '../../types/tactics';
import { MatchDetailModal } from '../common/MatchDetailModal';
import type { SlotRef } from '../common/PitchBoard';
import { PlayerDetailModal } from '../common/PlayerDetailModal';
import { ScreenSkeleton } from '../common/Skeletons';
import { TwoTapConfirmButton } from '../common/TwoTapConfirmButton';
import { LiveMatchBroadcast } from '../league/LiveMatchBroadcast';
import type { LiveMatchBroadcastOverride } from '../league/LiveMatchBroadcast';
import { MatchDayTacticsRoom } from '../league/MatchDayTacticsRoom';
import { MatchReportPanel } from '../league/MatchReportPanel';
import { MpLeagueRoot } from './league/MpLeagueRoot';
import { useMpReportSave } from './useMpReportSave';
import { MpPostMatchManagerPopup } from './MpPostMatchManagerPopup';
import { LIVE_FOCUS_UI, LiveFocusGlyph } from '../tactics/LiveFocusGlyph';
import { MpTempoLabel } from './MpOpeningOrdersRow';
import { MpWaitCountdown } from './league/MpWaitCountdown';
import { MultiplayerBlindDraft } from './MultiplayerBlindDraft';
import { MP_LEAGUE_WAIT_MAX_MS } from '../../types/mpLeague';
import { MultiplayerLobby } from './MultiplayerLobby';
import { PreKickoffRevealModal } from './PreKickoffRevealModal';
import { useMpLiveSyncLag } from './useMpLiveSyncLag';
import { withDistinctClubNames } from '../../utils/distinctClubNames';
import { formatManagerTitle } from '../../utils/managerTitle';

const EMPTY_PLAYER_TACTICS: PlayerTacticsConfig = createDefaultPlayerTacticsConfig();
/** v12.77 how long a dropped-out guest may keep a break waiting before his unchanged plan is locked */
const MP_ABSENT_BREAK_GRACE_MS = 30_000;
/** v15.4 the same for a guest who is connected but not answering (his own screen sends first) */
const MP_IDLE_BREAK_GRACE_MS = MP_LEAGUE_WAIT_MAX_MS.duel_break + 5_000;
/** v15.4 how soon the host tries a step again that did not reach the server */
const MP_HOST_STEP_RETRY_MS = 2_000;
/** v12.77 a guest screen that already closed the match answers no break: the host locks its plan after this */
const MP_CLOSED_GUEST_BREAK_GRACE_MS = 4_000;
/** v12.77 the longest the host's rematch waits for the guest's report ack */
const MP_REMATCH_ACK_WAIT_MS = 45_000;
/** v12.77 a reloaded screen cannot tell how far behind it is: its 2nd-half orders of a league match close */
const MP_RELOADED_SCREEN_ORDER_NOTE = '재접속 · 후반 지시 마감';

/** "My match report is open": the other manager's rematch waits for this. */
function buildResultAck(match: MpMatchState, isHost: boolean): MpTacticSubmission {
  return {
    phase: 'result_ack',
    barrierKey: `ack:${match.matchId}`,
    formation: isHost ? match.hostFormation : match.guestFormation,
    tactic: isHost ? match.hostTactic : match.guestTactic,
    starters: (isHost ? match.hostStarters : match.guestStarters) ?? [],
    bench: (isHost ? match.hostBench : match.guestBench) ?? [],
    subPlayerIds: [],
    submittedAt: new Date().toISOString(),
  };
}

function buildClubFromLineup(params: {
  id: string;
  profile: UserClubProfile;
  formation: FormationId;
  tactic: TacticId;
  starters: Player[];
  managerTraitId: ManagerTraitId;
  isUser: boolean;
}): Club {
  const { id, profile, formation, tactic, starters, managerTraitId, isUser } = params;
  const chem = calculateChemistry(formation, starters, tactic, managerTraitId);
  const ratings = calculateTeamRatings(
    formation,
    starters,
    chem.total,
    managerTraitId,
    chem.slotSynergies,
    tactic,
  );
  return {
    id,
    name: profile.name || 'FC 드림',
    shortName: profile.shortName || 'DRM',
    primaryColor: profile.primaryColor || '#10b981',
    secondaryColor: profile.secondaryColor || '#f8fafc',
    pattern: profile.pattern || 'solid',
    formation,
    defaultTactic: tactic,
    att: Math.round(ratings.effectiveAtt || ratings.att || 80),
    mid: Math.round(ratings.effectiveMid || ratings.mid || 80),
    def: Math.round(ratings.effectiveDef || ratings.def || 80),
    topScorers: [
      starters[10]?.name ?? starters[9]?.name ?? '에이스',
      starters[9]?.name ?? starters[8]?.name ?? '공격수',
      starters[8]?.name ?? starters[7]?.name ?? '미드필더',
    ],
    isUser,
  };
}

function buildHumanMatchContext(params: {
  clubId: string;
  formation: FormationId;
  tactic: TacticId;
  starters: Player[];
  bench: Player[];
  managerTraitId: ManagerTraitId;
  halftimeAdjusted?: boolean;
  halftimeSubsMade?: number;
  halftimeSubIds?: string[];
  firstHalfStarters?: Player[];
  touchlineDirectives?: LiveTouchlineDirectives;
  touchlineTimeline?: LiveTouchlineSegment[];
  /** v12.77 the manager's individual roles · team style (cleaned by the host; null = none) */
  playerTactics?: PlayerTacticsConfig | null;
  teamStyle?: TeamStyleTweaks | null;
}): UserMatchContext {
  const chem = calculateChemistry(
    params.formation,
    params.starters,
    params.tactic,
    params.managerTraitId,
  );
  const ratings = calculateTeamRatings(
    params.formation,
    params.starters,
    chem.total,
    params.managerTraitId,
    chem.slotSynergies,
    params.tactic,
  );
  return {
    // v12.65: the host's club is always listed first, so the 1v1 is played on neutral ground
    neutralVenue: true,
    userClubId: params.clubId,
    formation: params.formation,
    tactic: params.tactic,
    starters: params.starters,
    bench: params.bench,
    chemistry: chem.total,
    ratings,
    slotSynergies: chem.slotSynergies,
    managerTraitId: params.managerTraitId,
    halftimeAdjusted: params.halftimeAdjusted ?? false,
    halftimeSubsMade: params.halftimeSubsMade ?? 0,
    halftimeSubIds: params.halftimeSubIds ?? [],
    firstHalfStarters: params.firstHalfStarters,
    liveSubs: [],
    allowAutoSubs: false,
    touchlineDirectives: params.touchlineDirectives,
    touchlineTimeline: params.touchlineTimeline,
    playerTactics: params.playerTactics ?? null,
    teamStyle: params.teamStyle ?? null,
    opponentRank: 1,
    competition: 'ucl',
  };
}

/**
 * v12.77 a side's roles for the next half: what the barrier sent (cleaned against its XI and bench), or
 * the ones already in play when the submission carries none (older clients).
 */
function resolveBarrierPlayerTactics(
  sub: Pick<MpTacticSubmission, 'playerTactics'> | null | undefined,
  prev: PlayerTacticsConfig | null | undefined,
  starters: Player[],
  bench: Player[],
): PlayerTacticsConfig | null {
  const raw = sub && sub.playerTactics !== undefined ? sub.playerTactics : prev;
  return sanitizeMpPlayerTactics(raw, starters, bench);
}

function resolveBarrierTeamStyle(
  sub: Pick<MpTacticSubmission, 'teamStyle'> | null | undefined,
  prev: TeamStyleTweaks | null | undefined,
): TeamStyleTweaks | null {
  return sanitizeMpTeamStyle(sub && sub.teamStyle !== undefined ? sub.teamStyle : prev);
}

function diffSubstitutions(
  beforeStarters: Player[],
  afterStarters: Player[],
): { outPlayerName: string; inPlayerName: string; inPlayerId: string }[] {
  const beforeIds = new Set(beforeStarters.map((p) => p.id));
  const afterIds = new Set(afterStarters.map((p) => p.id));
  const outPlayers = beforeStarters.filter((p) => !afterIds.has(p.id));
  const inPlayers = afterStarters.filter((p) => !beforeIds.has(p.id));
  const count = Math.min(outPlayers.length, inPlayers.length);
  const subs: { outPlayerName: string; inPlayerName: string; inPlayerId: string }[] =
    [];
  for (let i = 0; i < count; i += 1) {
    subs.push({
      outPlayerName: outPlayers[i].name,
      inPlayerName: inPlayers[i].name,
      inPlayerId: inPlayers[i].id,
    });
  }
  return subs;
}

function isTimestampOlderOrEqual(
  candidate: string | undefined,
  current: string | undefined,
): boolean {
  if (!candidate || !current) return false;
  if (candidate === current) return true;
  const candMs = Date.parse(candidate);
  const currMs = Date.parse(current);
  if (Number.isNaN(candMs) || Number.isNaN(currMs)) return false;
  return candMs <= currMs;
}

function mergeRoomSnapshot(
  prev: MpRoomSnapshot | null,
  next: MpRoomSnapshot,
  pendingSettings?: MpRoomSettings | null,
): MpRoomSnapshot {
  const effectiveNext: MpRoomSnapshot = pendingSettings
    ? {
        ...next,
        room: {
          ...next.room,
          settings: pendingSettings,
        },
      }
    : next;
  if (!prev) return effectiveNext;
  const keepPrevRoom =
    !pendingSettings &&
    prev.room.id === effectiveNext.room.id &&
    isTimestampOlderOrEqual(effectiveNext.room.updated_at, prev.room.updated_at);
  const prevById = new Map(prev.players.map((p) => [p.id, p]));
  let playersChanged = prev.players.length !== effectiveNext.players.length;
  const mergedPlayers = effectiveNext.players.map((q, i) => {
    const p = prevById.get(q.id);
    if (p && isTimestampOlderOrEqual(q.updated_at, p.updated_at)) {
      if (prev.players[i]?.id !== q.id) playersChanged = true;
      return p;
    }
    playersChanged = true;
    // Even if activity updated on this row, keep the same league_payload reference when rev matches
    if (
      p?.league_payload &&
      q.league_payload &&
      p.league_payload.rev === q.league_payload.rev &&
      p.league_payload.by === q.league_payload.by &&
      p.league_payload.starters.length === q.league_payload.starters.length
    ) {
      return { ...q, league_payload: p.league_payload };
    }
    return q;
  });
  if (keepPrevRoom && !playersChanged) return prev;
  return {
    room: keepPrevRoom ? prev.room : effectiveNext.room,
    players: playersChanged ? mergedPlayers : prev.players,
  };
}

export function MultiplayerArena() {
  const {
    state,
    updateClubProfile,
    updateManagerProfile,
    multiplayerInitialRoomCode,
    closeMultiplayer,
  } = useGame();

  const [playerId] = useState<string>(() => getOrCreateMpPlayerId());
  const [nickname, setNickname] = useState<string>(
    () => state.manager.name || DEFAULT_MANAGER_NAME,
  );
  const [snapshot, setSnapshot] = useState<MpRoomSnapshot | null>(null);
  const [onlinePlayerIds, setOnlinePlayerIds] = useState<string[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<
    'connecting' | 'connected' | 'reconnecting'
  >('connecting');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedReconnectCode, setSavedReconnectCode] = useState<string | null>(() =>
    loadActiveRoomCode(),
  );

  // Local editable squad state for Tactics Room & Live Halftime / ET Locker
  const [myFormation, setMyFormation] = useState<FormationId>('4-3-3');
  const [myTactic, setMyTactic] = useState<TacticId>('possession');
  const [myStarters, setMyStarters] = useState<(Player | null)[]>(
    Array.from({ length: 11 }, () => null),
  );
  const [myBench, setMyBench] = useState<(Player | null)[]>(
    Array.from({ length: 5 }, () => null),
  );
  const [myTouchlineDirectives, setMyTouchlineDirectives] =
    useState<LiveTouchlineDirectives>({ tempo: 'balanced', manMark: null });
  // v12.77 my individual roles · team style (sent with every barrier and mid-half order)
  const [myPlayerTactics, setMyPlayerTactics] = useState<PlayerTacticsConfig | null>(null);
  const myPlayerTacticsRef = useRef<PlayerTacticsConfig | null>(null);
  const [myTeamStyle, setMyTeamStyle] = useState<TeamStyleTweaks | null>(null);
  // v12.77 my last mid-half order (its chip on the broadcast until the host plays it)
  const [myLiveOrder, setMyLiveOrder] = useState<{
    key: string | null;
    matchId: string;
    label: string;
    atMinute: number | null;
    note?: string;
  } | null>(null);
  // v12.77 host only: the minute its own pitch reached (orders are timed ahead of both screens)
  const hostMinuteRef = useRef(0);
  const liveOrderBusyRef = useRef<string | null>(null);
  const [liveOrderRetryTick, setLiveOrderRetryTick] = useState(0);
  const [hostStepRetryTick, setHostStepRetryTick] = useState(0);
  /** v15.4 guest: the break whose time ran out while the host's own plan never came */
  const [stalledBreakKey, setStalledBreakKey] = useState<string | null>(null);
  const [localPhaseOverride, setLocalPhaseOverride] = useState<MpMatchPhase | null>(
    null,
  );
  const [localCommittedMatchId, setLocalCommittedMatchId] = useState<string | null>(
    null,
  );
  const [dismissedPostMatchPopupId, setDismissedPostMatchPopupId] = useState<
    string | null
  >(null);
  const [submittingBarrier, setSubmittingBarrier] = useState<string | null>(null);
  const [detailMatch, setDetailMatch] = useState<MatchResult | null>(null);
  const [inspected, setInspected] = useState<{
    player: Player;
    slotSubPosition?: SubPosition;
  } | null>(null);

  const syncedSquadKeyRef = useRef<string | null>(null);
  const commitMyPlayerTactics = useCallback((next: PlayerTacticsConfig | null) => {
    myPlayerTacticsRef.current = next;
    setMyPlayerTactics(next);
  }, []);
  const lastRemoteMatchPhaseRef = useRef<string | null>(null);
  const transitionGuardRef = useRef<Set<string>>(new Set());
  const {
    pending: reportSavePending,
    failing: reportSaveFailing,
    start: startReportSave,
    stop: stopReportSave,
    retryNow: retryReportSave,
  } = useMpReportSave((snap) =>
    setSnapshot((prev) => (prev && prev.room.id === snap.room.id ? snap : prev)),
  );
  const autoJoinedRef = useRef(false);
  const settingsSyncRef = useRef<OptimisticSettingsSyncController | null>(null);

  const handleNicknameChange = (next: string) => {
    setNickname(next);
    if (next.trim()) {
      updateManagerProfile({ name: next.trim() });
    }
  };

  // Join room handler
  const handleJoinRoom = useCallback(
    async (code: string) => {
      setBusy(true);
      setErrorMsg(null);
      const res = await joinRoomByCode({
        code,
        playerId,
        nickname: nickname.trim() || state.manager.name || DEFAULT_MANAGER_NAME,
        avatar: state.manager.avatar ?? DEFAULT_MANAGER_AVATAR,
        clubProfile: state.userClub,
      });
      setBusy(false);
      if (res.error || !res.data) {
        setErrorMsg(res.error ?? '방에 들어가지 못했습니다. 초대 코드를 확인하고 다시 시도해 주세요.');
        return;
      }
      setSnapshot(res.data);
      setSavedReconnectCode(res.data.room.code);
      // v12.91.1 the page closed before the server had the last result: finish sending it, straight to the report
      const openMatch = res.data.room.match_state;
      const unsaved =
        res.data.room.host_player_id === playerId
          ? loadUnsavedMpResult(res.data.room.id, openMatch?.matchId)
          : null;
      if (unsaved && openMatch?.finalResult && openMatch.phase !== 'finished') {
        setLocalCommittedMatchId(openMatch.matchId);
        startReportSave({
          roomId: res.data.room.id,
          matchId: openMatch.matchId,
          playerId,
          ack: buildResultAck(openMatch, true),
          finished: {
            ...openMatch,
            phase: 'finished',
            seriesWins: unsaved.seriesWins,
            updatedAt: new Date().toISOString(),
          },
        });
      }
      clearRoomCodeFromUrl();
    },
    [playerId, nickname, state.manager.name, state.manager.avatar, state.userClub, startReportSave],
  );

  // Auto-join when opened via invite link (?room=XXXXXX)
  useEffect(() => {
    if (
      multiplayerInitialRoomCode &&
      !snapshot &&
      !autoJoinedRef.current
    ) {
      autoJoinedRef.current = true;
      void handleJoinRoom(multiplayerInitialRoomCode);
    }
  }, [multiplayerInitialRoomCode, snapshot, handleJoinRoom]);

  // Subscribe to Supabase Realtime + Presence when inside a room
  const activeRoomId = snapshot?.room.id ?? null;
  const nicknameRef = useRef(nickname);
  useEffect(() => {
    nicknameRef.current = nickname;
  }, [nickname]);
  useEffect(() => {
    if (!activeRoomId) {
      settingsSyncRef.current?.reset();
      settingsSyncRef.current = null;
      return;
    }
    const syncController = createOptimisticSettingsSync({
      persist: (nextSettings) => updateRoomSettings(activeRoomId, nextSettings),
      onOptimisticApply: (nextSettings) => {
        setSnapshot((prev) =>
          prev && prev.room.id === activeRoomId
            ? {
                ...prev,
                room: {
                  ...prev.room,
                  settings: nextSettings,
                },
              }
            : prev,
        );
      },
      onRollback: (confirmedSettings, errMessage) => {
        setErrorMsg(errMessage);
        setSnapshot((prev) =>
          prev && prev.room.id === activeRoomId
            ? {
                ...prev,
                room: {
                  ...prev.room,
                  settings: confirmedSettings,
                },
              }
            : prev,
        );
      },
      debounceMs: 110,
    });
    settingsSyncRef.current = syncController;

    const unsubscribe = subscribeToRoom({
      roomId: activeRoomId,
      playerId,
      nickname: nicknameRef.current.trim() || DEFAULT_MANAGER_NAME,
      onRoomRowPatch: (nextRoom: MpRoomRow) => {
        const pending = syncController.getPendingSettings();
        setSnapshot((prev) => {
          if (!prev || prev.room.id !== nextRoom.id) return prev;
          if (pending) {
            // Keep newer local optimistic settings until latest serialized write confirms
            return {
              ...prev,
              room: {
                ...nextRoom,
                settings: pending,
              },
            };
          }
          if (isTimestampOlderOrEqual(nextRoom.updated_at, prev.room.updated_at)) {
            return prev;
          }
          return {
            ...prev,
            room: nextRoom,
          };
        });
      },
      onSnapshot: (nextSnap) => {
        // Keep identical references for unchanged rows & preserve pending optimistic settings against stale echoes
        const pending = syncController.getPendingSettings();
        setSnapshot((prev) => mergeRoomSnapshot(prev, nextSnap, pending));
      },
      onPresenceChange: (ids) => {
        setOnlinePlayerIds(ids);
      },
      onConnectionStatus: (status) => {
        setConnectionStatus(status);
      },
    });
    return () => {
      syncController.reset();
      if (settingsSyncRef.current === syncController) {
        settingsSyncRef.current = null;
      }
      unsubscribe();
    };
  }, [activeRoomId, playerId]);

  const room = snapshot?.room ?? null;
  const isHost = Boolean(room && room.host_player_id === playerId);
  const matchRows = useMemo(() => withDistinctClubNames(snapshot?.players ?? []), [snapshot?.players]);
  const hostRow = useMemo(
    () =>
      matchRows.find((p) => p.player_id === room?.host_player_id) ??
      matchRows.find((p) => p.seat === 0) ??
      null,
    [matchRows, room?.host_player_id],
  );
  const guestRow = useMemo(
    () => matchRows.find((p) => p.player_id !== hostRow?.player_id) ?? null,
    [matchRows, hostRow?.player_id],
  );
  const myRow = isHost ? hostRow : guestRow;
  const oppRow = isHost ? guestRow : hostRow;
  const myTeamId = isHost ? MP_HOST_TEAM_ID : MP_GUEST_TEAM_ID;
  const oppTeamId = isHost ? MP_GUEST_TEAM_ID : MP_HOST_TEAM_ID;
  const opponentOnline = Boolean(oppRow && onlinePlayerIds.includes(oppRow.player_id));

  const matchState: MpMatchState | null =
    room?.match_state && room.match_state.matchId ? room.match_state : null;
  const seriesWins = room?.match_state?.seriesWins ?? {
    host: 0,
    guest: 0,
    draws: 0,
  };
  const isMatchFinishedNow = Boolean(
    matchState?.finalResult &&
      (isMpFinishedStatus(room?.status) ||
        matchState.phase === 'finished' ||
        localCommittedMatchId === matchState.matchId),
  );
  const isMatchLiveNow = Boolean(
    room &&
      matchState?.matchId &&
      room.status !== 'lobby' &&
      room.status !== 'drafting' &&
      !isMatchFinishedNow &&
      (isMpLiveMatchStatus(room.status) || matchState.phase !== 'finished'),
  );

  // Sync local editable tactics lineup when entering tactics or reconnecting mid-match
  useEffect(() => {
    if (!room || !myRow) return;
    const matchNum = room.settings.matchNumber ?? 1;
    const draftGen = room.settings.draftGeneration ?? 1;

    if (isMpTacticsStatus(room.status) && !isMatchLiveNow && !isMatchFinishedNow && myRow.lineup_payload) {
      const key = `tactics:${room.id}:${draftGen}:${matchNum}`;
      if (syncedSquadKeyRef.current !== key) {
        syncedSquadKeyRef.current = key;
        const payload = myRow.lineup_payload;
        // v12.77 a reload after locking shows the lineup that was actually locked (not the draft one)
        const lockedSub =
          myRow.tactic_submission?.barrierKey === `pre_match:${draftGen}:${matchNum}` &&
          myRow.tactic_submission.starters?.length === 11
            ? myRow.tactic_submission
            : null;
        const benchSize = Math.max(5, payload.bench.length);
        const nextStarters: (Player | null)[] = lockedSub ? [...lockedSub.starters] : [...payload.starters];
        const nextBench: (Player | null)[] = lockedSub
          ? [
              ...lockedSub.bench,
              ...Array.from({ length: Math.max(0, benchSize - lockedSub.bench.length) }, () => null),
            ]
          : [...payload.bench];
        setMyFormation(lockedSub?.formation ?? payload.formation);
        setMyTactic(lockedSub?.tactic ?? payload.defaultTactic);
        setMyStarters(nextStarters);
        setMyBench(nextBench);
        setMyTouchlineDirectives(
          lockedSub?.touchlineDirectives ?? { tempo: 'balanced', manMark: null },
        );
        commitMyPlayerTactics(
          sanitizeMpPlayerTactics(
            lockedSub && lockedSub.playerTactics !== undefined ? lockedSub.playerTactics : payload.playerTactics,
            nextStarters,
            nextBench,
          ),
        );
        setMyTeamStyle(
          sanitizeMpTeamStyle(
            lockedSub && lockedSub.teamStyle !== undefined ? lockedSub.teamStyle : payload.teamStyle,
          ),
        );
        setMyLiveOrder(null);
        setLocalPhaseOverride(null);
        setLocalCommittedMatchId(null);
        setSubmittingBarrier(null);
      }
    } else if (matchState && (isMatchLiveNow || matchState.phase === 'finished')) {
      // (a reload into a finished match replays it with the lineup that played, not an empty one)
      const key = `live:${matchState.matchId}:${matchState.phase}`;
      if (syncedSquadKeyRef.current !== key) {
        syncedSquadKeyRef.current = key;
        setMyFormation(isHost ? matchState.hostFormation : matchState.guestFormation);
        setMyTactic(isHost ? matchState.hostTactic : matchState.guestTactic);
        setMyStarters([
          ...(isHost ? matchState.hostStarters : matchState.guestStarters),
        ]);
        setMyBench([...(isHost ? matchState.hostBench : matchState.guestBench)]);
        const remoteDir = isHost
          ? matchState.hostTouchlineDirectives
          : matchState.guestTouchlineDirectives;
        setMyTouchlineDirectives(remoteDir ?? { tempo: 'balanced', manMark: null });
        commitMyPlayerTactics(
          (isHost ? matchState.hostPlayerTactics : matchState.guestPlayerTactics) ?? null,
        );
        setMyTeamStyle((isHost ? matchState.hostTeamStyle : matchState.guestTeamStyle) ?? null);
        setMyLiveOrder(null);
      }
    }
  }, [room, myRow, isHost, matchState, isMatchLiveNow, isMatchFinishedNow, commitMyPlayerTactics]);

  const myBarrierKeyNow = myRow?.tactic_submission?.barrierKey ?? null;
  const oppBarrierKeyNow = oppRow?.tactic_submission?.barrierKey ?? null;

  // When Host advances authoritative matchState.phase, clear local phase override so both clients sync!
  useEffect(() => {
    if (!matchState) {
      lastRemoteMatchPhaseRef.current = null;
      return;
    }
    const remoteKey = `${matchState.matchId}:${matchState.phase}`;
    if (lastRemoteMatchPhaseRef.current !== remoteKey) {
      lastRemoteMatchPhaseRef.current = remoteKey;
      // v12.77 the host's "report" click marks the match finished: a screen still playing (penalties,
      // a late goal) keeps its own phase until its own report button
      // (a screen waiting in a locker for a break that will never come — the match ended — leaves it)
      // (a plan for the next break is already in only when this screen comes back late: it opens on that break)
      if (matchState.phase !== 'finished') {
        setLocalPhaseOverride(
          resolveMpReentryBreak(matchState.matchId, matchState.phase, [myBarrierKeyNow, oppBarrierKeyNow]),
        );
      } else {
        setLocalPhaseOverride((prev) =>
          prev === 'halftime' || prev === 'extra_time_break' || prev === 'extra_time_ht' ? null : prev,
        );
      }
      setSubmittingBarrier(null);
    }
  }, [matchState, myBarrierKeyNow, oppBarrierKeyNow]);

  // =========================================================================
  // HOST AUTHORITATIVE ORCHESTRATION EFFECTS (Zero AI Override, 100% Synced)
  // =========================================================================

  // v15.4 a step that did not reach the server is tried again by itself (the guard used to open, but
  // nothing ran the step a second time until some other row changed)
  const settleHostStep = useCallback(
    async (roomId: string, guardKey: string, error: string | null) => {
      if (error) {
        transitionGuardRef.current.delete(guardKey);
        setErrorMsg(error);
        window.setTimeout(() => setHostStepRetryTick((t) => t + 1), MP_HOST_STEP_RETRY_MS);
        return;
      }
      setErrorMsg(null);
      const snap = await fetchRoomSnapshot(roomId);
      if (snap.data) setSnapshot(snap.data);
    },
    [],
  );

  // 1) Both finished blind draft -> advance room to 'tactics' (THE REVEAL!)
  useEffect(() => {
    if (!isHost || !room || room.status !== 'drafting') return;
    if (
      hostRow?.draft_completed &&
      guestRow?.draft_completed &&
      hostRow.lineup_payload &&
      guestRow.lineup_payload
    ) {
      const guardKey = `draft-done:${room.id}:${room.settings.draftGeneration ?? 1}`;
      if (transitionGuardRef.current.has(guardKey)) return;
      transitionGuardRef.current.add(guardKey);
      void (async () => {
        const res = await updateRoomStatus(room.id, 'tactics');
        await settleHostStep(room.id, guardKey, res.error);
      })();
    }
  }, [isHost, room, hostRow, guestRow, hostStepRetryTick, settleHostStep]);

  // 2) Host starts kickoff explicitly from PreKickoffRevealModal once BOTH players confirmed tactics & clicked Ready
  const handleHostKickoffMatch = useCallback(async () => {
    if (!isHost || !room || !isMpTacticsStatus(room.status) || isMatchLiveNow) return;
    if (!hostRow?.lineup_payload || !guestRow?.lineup_payload) return;
    if (!hostRow.is_ready || !guestRow.is_ready) return;

    const matchNumber = room.settings.matchNumber ?? 1;
    const preMatchKey = `pre_match:${room.settings.draftGeneration ?? 1}:${matchNumber}`;
    const hSub = hostRow.tactic_submission;
    const gSub = guestRow.tactic_submission;

    if (
      hSub?.phase !== 'pre_match' ||
      hSub.barrierKey !== preMatchKey ||
      gSub?.phase !== 'pre_match' ||
      gSub.barrierKey !== preMatchKey
    ) {
      return;
    }

    const guardKey = `kickoff:${room.id}:${preMatchKey}`;
    if (transitionGuardRef.current.has(guardKey)) return;
    transitionGuardRef.current.add(guardKey);
    setBusy(true);
    setErrorMsg(null);

    try {
      const hostTrait = hostRow.lineup_payload.managerTraitId;
      const guestTrait = guestRow.lineup_payload.managerTraitId;

      const hostClub = buildClubFromLineup({
        id: MP_HOST_TEAM_ID,
        profile: hostRow.club_profile,
        formation: hSub.formation,
        tactic: hSub.tactic,
        starters: hSub.starters,
        managerTraitId: hostTrait,
        isUser: true,
      });
      const guestClub = buildClubFromLineup({
        id: MP_GUEST_TEAM_ID,
        profile: guestRow.club_profile,
        formation: gSub.formation,
        tactic: gSub.tactic,
        starters: gSub.starters,
        managerTraitId: guestTrait,
        isUser: false,
      });

      const hostTouchline = sanitizeTouchlineDirectives(
        hSub.touchlineDirectives,
        hSub.starters,
        gSub.starters,
      );
      const guestTouchline = sanitizeTouchlineDirectives(
        gSub.touchlineDirectives,
        gSub.starters,
        hSub.starters,
      );
      const hostTimeline = appendTouchlineSegment(
        undefined,
        0,
        hostTouchline,
        hSub.tactic,
        hSub.tactic,
      );
      const guestTimeline = appendTouchlineSegment(
        undefined,
        0,
        guestTouchline,
        gSub.tactic,
        gSub.tactic,
      );

      // v12.77 individual roles · team style travel with the pre-match lock (or the draft payload)
      const hostPlayerTactics = resolveBarrierPlayerTactics(
        hSub,
        hostRow.lineup_payload.playerTactics,
        hSub.starters,
        hSub.bench,
      );
      const guestPlayerTactics = resolveBarrierPlayerTactics(
        gSub,
        guestRow.lineup_payload.playerTactics,
        gSub.starters,
        gSub.bench,
      );
      const hostTeamStyle = resolveBarrierTeamStyle(hSub, hostRow.lineup_payload.teamStyle);
      const guestTeamStyle = resolveBarrierTeamStyle(gSub, guestRow.lineup_payload.teamStyle);

      const hostCtx = buildHumanMatchContext({
        clubId: MP_HOST_TEAM_ID,
        formation: hSub.formation,
        tactic: hSub.tactic,
        starters: hSub.starters,
        bench: hSub.bench,
        managerTraitId: hostTrait,
        touchlineDirectives: hostTouchline,
        touchlineTimeline: hostTimeline,
        playerTactics: hostPlayerTactics,
        teamStyle: hostTeamStyle,
      });
      const guestCtx = buildHumanMatchContext({
        clubId: MP_GUEST_TEAM_ID,
        formation: gSub.formation,
        tactic: gSub.tactic,
        starters: gSub.starters,
        bench: gSub.bench,
        managerTraitId: guestTrait,
        touchlineDirectives: guestTouchline,
        touchlineTimeline: guestTimeline,
        playerTactics: guestPlayerTactics,
        teamStyle: guestTeamStyle,
      });

      const matchId = `mp-${room.code}-m${matchNumber}-${Date.now()}`;
      const fixture: Fixture = {
        id: matchId,
        round: matchNumber,
        homeTeamId: MP_HOST_TEAM_ID,
        awayTeamId: MP_GUEST_TEAM_ID,
        played: false,
      };

      const ht = simulateFirstHalf({
        fixture,
        homeClub: hostClub,
        awayClub: guestClub,
        homeRoster: hSub.starters,
        awayRoster: gSub.starters,
        userContext: hostCtx,
        opponentUserContext: guestCtx,
        // v12.77 a seeded half (no unseeded random): the same match id always plays the same match
        rng: createMatchRng(`${matchId}:h1`),
      });

      const liveHalftime: LiveHalftimeState = {
        ...ht,
        competition: 'ucl',
        competitionLabel: `1대1 블라인드 대전 · #${matchNumber}`,
        isKnockoutDecider: room.settings.knockoutRules,
        phase: 'first_half',
      };

      const nextMatchState: MpMatchState = {
        matchId,
        matchNumber,
        phase: 'first_half',
        hostTeamId: MP_HOST_TEAM_ID,
        guestTeamId: MP_GUEST_TEAM_ID,
        hostFormation: hSub.formation,
        guestFormation: gSub.formation,
        hostTactic: hSub.tactic,
        guestTactic: gSub.tactic,
        hostManagerTraitId: hostTrait,
        guestManagerTraitId: guestTrait,
        hostStarters: hSub.starters,
        hostBench: hSub.bench,
        guestStarters: gSub.starters,
        guestBench: gSub.bench,
        hostFirstHalfStarters: hSub.starters,
        guestFirstHalfStarters: gSub.starters,
        hostHalftimeSubIds: [],
        guestHalftimeSubIds: [],
        hostEtSubIds: [],
        guestEtSubIds: [],
        hostTouchlineDirectives: hostTouchline,
        guestTouchlineDirectives: guestTouchline,
        hostTouchlineTimeline: hostTimeline,
        guestTouchlineTimeline: guestTimeline,
        hostPlayerTactics,
        guestPlayerTactics,
        hostTeamStyle,
        guestTeamStyle,
        appliedLiveOrderKeys: [],
        liveOrderLastSeq: {},
        liveOrderLog: [],
        liveHalftime,
        finalResult: null,
        seriesWins,
        updatedAt: new Date().toISOString(),
      };

      const res = await publishMatchState(room.id, 'live_match', nextMatchState);
      if (res.error) {
        transitionGuardRef.current.delete(guardKey);
        setErrorMsg(res.error);
        return;
      }
      setErrorMsg(null);
      const snap = await fetchRoomSnapshot(room.id);
      if (snap.data) setSnapshot(snap.data);
    } catch (err) {
      transitionGuardRef.current.delete(guardKey);
      setErrorMsg(
        describeServiceError(err, '경기를 시작하지 못했습니다. 킥오프를 다시 눌러 주세요.'),
      );
    } finally {
      setBusy(false);
    }
  }, [isHost, room, hostRow, guestRow, seriesWins, isMatchLiveNow]);

  // 3) Both submitted Halftime tactics -> Host runs simulateSecondHalf with BOTH real human choices!
  useEffect(() => {
    if (!isHost || !room || !isMatchLiveNow || !matchState) return;
    if (matchState.phase !== 'first_half') return;
    if (!hostRow || !guestRow) return;
    // v12.77 a mid-half order being published first (its match state must not be overwritten)
    if (liveOrderBusyRef.current) return;

    const barrierKey = `halftime:${matchState.matchId}`;
    const hSub = hostRow.tactic_submission;
    const gSub = guestRow.tactic_submission;

    if (
      hSub?.phase === 'halftime' &&
      hSub.barrierKey === barrierKey &&
      gSub?.phase === 'halftime' &&
      gSub.barrierKey === barrierKey
    ) {
      const guardKey = `ht-run:${barrierKey}`;
      if (transitionGuardRef.current.has(guardKey)) return;
      transitionGuardRef.current.add(guardKey);

      const hostSubsDiff = diffSubstitutions(
        matchState.hostFirstHalfStarters,
        hSub.starters,
      );
      const guestSubsDiff = diffSubstitutions(
        matchState.guestFirstHalfStarters,
        gSub.starters,
      );

      const hostClub = buildClubFromLineup({
        id: MP_HOST_TEAM_ID,
        profile: hostRow.club_profile,
        formation: hSub.formation,
        tactic: hSub.tactic,
        starters: hSub.starters,
        managerTraitId: matchState.hostManagerTraitId,
        isUser: true,
      });
      const guestClub = buildClubFromLineup({
        id: MP_GUEST_TEAM_ID,
        profile: guestRow.club_profile,
        formation: gSub.formation,
        tactic: gSub.tactic,
        starters: gSub.starters,
        managerTraitId: matchState.guestManagerTraitId,
        isUser: false,
      });

      const hostTouchline = sanitizeTouchlineDirectives(
        hSub.touchlineDirectives ?? matchState.hostTouchlineDirectives,
        hSub.starters,
        gSub.starters,
      );
      const guestTouchline = sanitizeTouchlineDirectives(
        gSub.touchlineDirectives ?? matchState.guestTouchlineDirectives,
        gSub.starters,
        hSub.starters,
      );
      const hostTimeline = appendTouchlineSegment(
        matchState.hostTouchlineTimeline,
        45,
        hostTouchline,
        hSub.tactic,
        matchState.hostTactic,
      );
      const guestTimeline = appendTouchlineSegment(
        matchState.guestTouchlineTimeline,
        45,
        guestTouchline,
        gSub.tactic,
        matchState.guestTactic,
      );

      const hostHtAdjusted =
        hSub.tactic !== matchState.hostTactic ||
        hSub.formation !== matchState.hostFormation ||
        hostSubsDiff.length > 0;
      const guestHtAdjusted =
        gSub.tactic !== matchState.guestTactic ||
        gSub.formation !== matchState.guestFormation ||
        guestSubsDiff.length > 0;

      const hostPlayerTactics = resolveBarrierPlayerTactics(
        hSub,
        matchState.hostPlayerTactics,
        hSub.starters,
        hSub.bench,
      );
      const guestPlayerTactics = resolveBarrierPlayerTactics(
        gSub,
        matchState.guestPlayerTactics,
        gSub.starters,
        gSub.bench,
      );
      const hostTeamStyle = resolveBarrierTeamStyle(hSub, matchState.hostTeamStyle);
      const guestTeamStyle = resolveBarrierTeamStyle(gSub, matchState.guestTeamStyle);

      const hostCtx = buildHumanMatchContext({
        clubId: MP_HOST_TEAM_ID,
        formation: hSub.formation,
        tactic: hSub.tactic,
        starters: hSub.starters,
        bench: hSub.bench,
        managerTraitId: matchState.hostManagerTraitId,
        playerTactics: hostPlayerTactics,
        teamStyle: hostTeamStyle,
        halftimeAdjusted: hostHtAdjusted,
        halftimeSubsMade: hostSubsDiff.length,
        halftimeSubIds: hostSubsDiff.map((s) => s.inPlayerId),
        firstHalfStarters: matchState.hostFirstHalfStarters,
        touchlineDirectives: hostTouchline,
        touchlineTimeline: hostTimeline,
      });
      const guestCtx = buildHumanMatchContext({
        clubId: MP_GUEST_TEAM_ID,
        formation: gSub.formation,
        tactic: gSub.tactic,
        starters: gSub.starters,
        bench: gSub.bench,
        managerTraitId: matchState.guestManagerTraitId,
        playerTactics: guestPlayerTactics,
        teamStyle: guestTeamStyle,
        halftimeAdjusted: guestHtAdjusted,
        halftimeSubsMade: guestSubsDiff.length,
        halftimeSubIds: guestSubsDiff.map((s) => s.inPlayerId),
        firstHalfStarters: matchState.guestFirstHalfStarters,
        touchlineDirectives: guestTouchline,
        touchlineTimeline: guestTimeline,
      });

      const fullResult = simulateSecondHalf({
        halftime: {
          ...matchState.liveHalftime,
          halftimeSubsMade: hostSubsDiff.length,
        },
        homeClub: hostClub,
        awayClub: guestClub,
        homeRoster: hSub.starters,
        awayRoster: gSub.starters,
        userContext: hostCtx,
        opponentUserContext: guestCtx,
        opponentHalftimeSubs: guestSubsDiff.map((s) => ({
          outPlayerName: s.outPlayerName,
          inPlayerName: s.inPlayerName,
        })),
        rng: createMatchRng(`${matchState.matchId}:h2`),
      });

      const labeledResult: MatchResult = {
        ...fullResult,
        competition: 'ucl',
        competitionLabel: matchState.liveHalftime.competitionLabel,
      };

      const nextState: MpMatchState = {
        ...matchState,
        phase: 'second_half',
        hostFormation: hSub.formation,
        guestFormation: gSub.formation,
        hostTactic: hSub.tactic,
        guestTactic: gSub.tactic,
        hostStarters: hSub.starters,
        hostBench: hSub.bench,
        guestStarters: gSub.starters,
        guestBench: gSub.bench,
        hostHalftimeSubIds: hostSubsDiff.map((s) => s.inPlayerId),
        guestHalftimeSubIds: guestSubsDiff.map((s) => s.inPlayerId),
        hostHalftimeAdjusted: hostHtAdjusted,
        guestHalftimeAdjusted: guestHtAdjusted,
        hostTouchlineDirectives: hostTouchline,
        guestTouchlineDirectives: guestTouchline,
        hostTouchlineTimeline: hostTimeline,
        guestTouchlineTimeline: guestTimeline,
        hostPlayerTactics,
        guestPlayerTactics,
        hostTeamStyle,
        guestTeamStyle,
        liveHalftime: {
          ...matchState.liveHalftime,
          phase: 'second_half',
          halftimeSubsMade: hostSubsDiff.length,
          homeTactic: labeledResult.homeTactic,
          awayTactic: labeledResult.awayTactic,
          homeFormation: labeledResult.homeFormation,
          awayFormation: labeledResult.awayFormation,
          fullMatchResult: labeledResult,
        },
        finalResult: labeledResult,
        updatedAt: new Date().toISOString(),
      };

      void (async () => {
        const res = await publishMatchState(room.id, 'live_match', nextState);
        await settleHostStep(room.id, guardKey, res.error);
      })();
    }
  }, [isHost, room, matchState, hostRow, guestRow, isMatchLiveNow, hostStepRetryTick, settleHostStep]);

  // 4) Both submitted Extra Time 1st Half tactics (90' tied under knockoutRules)
  useEffect(() => {
    if (!isHost || !room || !isMatchLiveNow || !matchState) return;
    if (matchState.phase !== 'second_half' || !matchState.liveHalftime.fullMatchResult) {
      return;
    }
    if (!hostRow || !guestRow) return;
    // v12.77 a mid-half order being published first (its match state must not be overwritten)
    if (liveOrderBusyRef.current) return;

    const barrierKey = `extra_time_break:${matchState.matchId}`;
    const hSub = hostRow.tactic_submission;
    const gSub = guestRow.tactic_submission;

    if (
      hSub?.phase === 'extra_time_break' &&
      hSub.barrierKey === barrierKey &&
      gSub?.phase === 'extra_time_break' &&
      gSub.barrierKey === barrierKey
    ) {
      const guardKey = `et1-run:${barrierKey}`;
      if (transitionGuardRef.current.has(guardKey)) return;
      transitionGuardRef.current.add(guardKey);

      const hostEtSubs = diffSubstitutions(matchState.hostStarters, hSub.starters).map(
        (s) => s.inPlayerId,
      );
      const guestEtSubs = diffSubstitutions(matchState.guestStarters, gSub.starters).map(
        (s) => s.inPlayerId,
      );

      const hostClub = buildClubFromLineup({
        id: MP_HOST_TEAM_ID,
        profile: hostRow.club_profile,
        formation: hSub.formation,
        tactic: hSub.tactic,
        starters: hSub.starters,
        managerTraitId: matchState.hostManagerTraitId,
        isUser: true,
      });
      const guestClub = buildClubFromLineup({
        id: MP_GUEST_TEAM_ID,
        profile: guestRow.club_profile,
        formation: gSub.formation,
        tactic: gSub.tactic,
        starters: gSub.starters,
        managerTraitId: matchState.guestManagerTraitId,
        isUser: false,
      });

      const hostTouchline = sanitizeTouchlineDirectives(
        hSub.touchlineDirectives ?? matchState.hostTouchlineDirectives,
        hSub.starters,
        gSub.starters,
      );
      const guestTouchline = sanitizeTouchlineDirectives(
        gSub.touchlineDirectives ?? matchState.guestTouchlineDirectives,
        gSub.starters,
        hSub.starters,
      );
      const hostTimeline = appendTouchlineSegment(
        matchState.hostTouchlineTimeline,
        90,
        hostTouchline,
        hSub.tactic,
        matchState.hostTactic,
      );
      const guestTimeline = appendTouchlineSegment(
        matchState.guestTouchlineTimeline,
        90,
        guestTouchline,
        gSub.tactic,
        matchState.guestTactic,
      );
      // v12.77 roles / team style changed in the extra-time locker (or a late order deferred to it)
      const hostPlayerTactics = resolveBarrierPlayerTactics(
        hSub,
        matchState.hostPlayerTactics,
        hSub.starters,
        hSub.bench,
      );
      const guestPlayerTactics = resolveBarrierPlayerTactics(
        gSub,
        matchState.guestPlayerTactics,
        gSub.starters,
        gSub.bench,
      );
      const hostTeamStyle = resolveBarrierTeamStyle(hSub, matchState.hostTeamStyle);
      const guestTeamStyle = resolveBarrierTeamStyle(gSub, matchState.guestTeamStyle);

      const hostCtx = buildHumanMatchContext({
        clubId: MP_HOST_TEAM_ID,
        formation: hSub.formation,
        tactic: hSub.tactic,
        starters: hSub.starters,
        bench: hSub.bench,
        managerTraitId: matchState.hostManagerTraitId,
        playerTactics: hostPlayerTactics,
        teamStyle: hostTeamStyle,
        halftimeAdjusted: true,
        halftimeSubsMade: matchState.hostHalftimeSubIds.length + hostEtSubs.length,
        halftimeSubIds: matchState.hostHalftimeSubIds,
        firstHalfStarters: matchState.hostFirstHalfStarters,
        touchlineDirectives: hostTouchline,
        touchlineTimeline: hostTimeline,
      });
      const guestCtx = buildHumanMatchContext({
        clubId: MP_GUEST_TEAM_ID,
        formation: gSub.formation,
        tactic: gSub.tactic,
        starters: gSub.starters,
        bench: gSub.bench,
        managerTraitId: matchState.guestManagerTraitId,
        playerTactics: guestPlayerTactics,
        teamStyle: guestTeamStyle,
        halftimeAdjusted: true,
        halftimeSubsMade: matchState.guestHalftimeSubIds.length + guestEtSubs.length,
        halftimeSubIds: matchState.guestHalftimeSubIds,
        firstHalfStarters: matchState.guestFirstHalfStarters,
        touchlineDirectives: guestTouchline,
        touchlineTimeline: guestTimeline,
      });

      const et1Result = simulateExtraTimeFirstHalf({
        baseResult: matchState.liveHalftime.fullMatchResult,
        homeClub: hostClub,
        awayClub: guestClub,
        homeRoster: hSub.starters,
        awayRoster: gSub.starters,
        userContext: hostCtx,
        opponentUserContext: guestCtx,
        extraTimeSubIds: hostEtSubs,
        opponentExtraTimeSubIds: guestEtSubs,
        rng: createMatchRng(`${matchState.matchId}:et1`),
      });

      const nextState: MpMatchState = {
        ...matchState,
        phase: 'extra_time',
        hostFormation: hSub.formation,
        guestFormation: gSub.formation,
        hostTactic: hSub.tactic,
        guestTactic: gSub.tactic,
        hostStarters: hSub.starters,
        hostBench: hSub.bench,
        guestStarters: gSub.starters,
        guestBench: gSub.bench,
        hostEtSubIds: [...matchState.hostEtSubIds, ...hostEtSubs],
        guestEtSubIds: [...matchState.guestEtSubIds, ...guestEtSubs],
        hostPlayerTactics,
        guestPlayerTactics,
        hostTeamStyle,
        guestTeamStyle,
        hostTouchlineDirectives: hostTouchline,
        guestTouchlineDirectives: guestTouchline,
        hostTouchlineTimeline: hostTimeline,
        guestTouchlineTimeline: guestTimeline,
        liveHalftime: {
          ...matchState.liveHalftime,
          phase: 'extra_time',
          homeTactic: et1Result.homeTactic,
          awayTactic: et1Result.awayTactic,
          homeFormation: et1Result.homeFormation,
          awayFormation: et1Result.awayFormation,
          fullMatchResult: et1Result,
          // v12.91 extra time counts on from the board at 90'
          etBaseMetrics: { at90: livePeriodMetricsOf(matchState.liveHalftime.fullMatchResult) },
        },
        finalResult: et1Result,
        updatedAt: new Date().toISOString(),
      };

      void (async () => {
        const res = await publishMatchState(room.id, 'live_match', nextState);
        await settleHostStep(room.id, guardKey, res.error);
      })();
    }
  }, [isHost, room, matchState, hostRow, guestRow, isMatchLiveNow, hostStepRetryTick, settleHostStep]);

  // 5) Both submitted Extra Time 2nd Half tactics (105' ET Halftime) -> computes ET2 + PK!
  useEffect(() => {
    if (!isHost || !room || !isMatchLiveNow || !matchState) return;
    if (matchState.phase !== 'extra_time' || !matchState.liveHalftime.fullMatchResult) {
      return;
    }
    if (!hostRow || !guestRow) return;
    // v12.77 a mid-half order being published first (its match state must not be overwritten)
    if (liveOrderBusyRef.current) return;

    const barrierKey = `extra_time_ht:${matchState.matchId}`;
    const hSub = hostRow.tactic_submission;
    const gSub = guestRow.tactic_submission;

    if (
      hSub?.phase === 'extra_time_ht' &&
      hSub.barrierKey === barrierKey &&
      gSub?.phase === 'extra_time_ht' &&
      gSub.barrierKey === barrierKey
    ) {
      const guardKey = `et2-run:${barrierKey}`;
      if (transitionGuardRef.current.has(guardKey)) return;
      transitionGuardRef.current.add(guardKey);

      const hostEt2Subs = diffSubstitutions(matchState.hostStarters, hSub.starters).map(
        (s) => s.inPlayerId,
      );
      const guestEt2Subs = diffSubstitutions(matchState.guestStarters, gSub.starters).map(
        (s) => s.inPlayerId,
      );
      const allHostEtSubs = [...matchState.hostEtSubIds, ...hostEt2Subs];
      const allGuestEtSubs = [...matchState.guestEtSubIds, ...guestEt2Subs];

      const hostClub = buildClubFromLineup({
        id: MP_HOST_TEAM_ID,
        profile: hostRow.club_profile,
        formation: hSub.formation,
        tactic: hSub.tactic,
        starters: hSub.starters,
        managerTraitId: matchState.hostManagerTraitId,
        isUser: true,
      });
      const guestClub = buildClubFromLineup({
        id: MP_GUEST_TEAM_ID,
        profile: guestRow.club_profile,
        formation: gSub.formation,
        tactic: gSub.tactic,
        starters: gSub.starters,
        managerTraitId: matchState.guestManagerTraitId,
        isUser: false,
      });

      const hostTouchline = sanitizeTouchlineDirectives(
        hSub.touchlineDirectives ?? matchState.hostTouchlineDirectives,
        hSub.starters,
        gSub.starters,
      );
      const guestTouchline = sanitizeTouchlineDirectives(
        gSub.touchlineDirectives ?? matchState.guestTouchlineDirectives,
        gSub.starters,
        hSub.starters,
      );
      const hostTimeline = appendTouchlineSegment(
        matchState.hostTouchlineTimeline,
        105,
        hostTouchline,
        hSub.tactic,
        matchState.hostTactic,
      );
      const guestTimeline = appendTouchlineSegment(
        matchState.guestTouchlineTimeline,
        105,
        guestTouchline,
        gSub.tactic,
        matchState.guestTactic,
      );
      // v12.77 roles / team style changed in the extra-time locker (or a late order deferred to it)
      const hostPlayerTactics = resolveBarrierPlayerTactics(
        hSub,
        matchState.hostPlayerTactics,
        hSub.starters,
        hSub.bench,
      );
      const guestPlayerTactics = resolveBarrierPlayerTactics(
        gSub,
        matchState.guestPlayerTactics,
        gSub.starters,
        gSub.bench,
      );
      const hostTeamStyle = resolveBarrierTeamStyle(hSub, matchState.hostTeamStyle);
      const guestTeamStyle = resolveBarrierTeamStyle(gSub, matchState.guestTeamStyle);

      const hostCtx = buildHumanMatchContext({
        clubId: MP_HOST_TEAM_ID,
        formation: hSub.formation,
        tactic: hSub.tactic,
        starters: hSub.starters,
        bench: hSub.bench,
        managerTraitId: matchState.hostManagerTraitId,
        playerTactics: hostPlayerTactics,
        teamStyle: hostTeamStyle,
        halftimeAdjusted: true,
        halftimeSubsMade: matchState.hostHalftimeSubIds.length + allHostEtSubs.length,
        halftimeSubIds: matchState.hostHalftimeSubIds,
        firstHalfStarters: matchState.hostFirstHalfStarters,
        touchlineDirectives: hostTouchline,
        touchlineTimeline: hostTimeline,
      });
      const guestCtx = buildHumanMatchContext({
        clubId: MP_GUEST_TEAM_ID,
        formation: gSub.formation,
        tactic: gSub.tactic,
        starters: gSub.starters,
        bench: gSub.bench,
        managerTraitId: matchState.guestManagerTraitId,
        playerTactics: guestPlayerTactics,
        teamStyle: guestTeamStyle,
        halftimeAdjusted: true,
        halftimeSubsMade: matchState.guestHalftimeSubIds.length + allGuestEtSubs.length,
        halftimeSubIds: matchState.guestHalftimeSubIds,
        firstHalfStarters: matchState.guestFirstHalfStarters,
        touchlineDirectives: guestTouchline,
        touchlineTimeline: guestTimeline,
      });

      const et2Result = simulateExtraTimeSecondHalfAndPenalties({
        et1Result: matchState.liveHalftime.fullMatchResult,
        homeClub: hostClub,
        awayClub: guestClub,
        homeRoster: hSub.starters,
        awayRoster: gSub.starters,
        userContext: hostCtx,
        opponentUserContext: guestCtx,
        extraTimeSubIds: allHostEtSubs,
        opponentExtraTimeSubIds: allGuestEtSubs,
        rng: createMatchRng(`${matchState.matchId}:et2`),
      });

      const nextState: MpMatchState = {
        ...matchState,
        phase: 'extra_time_2',
        hostFormation: hSub.formation,
        guestFormation: gSub.formation,
        hostTactic: hSub.tactic,
        guestTactic: gSub.tactic,
        hostStarters: hSub.starters,
        hostBench: hSub.bench,
        guestStarters: gSub.starters,
        guestBench: gSub.bench,
        hostEtSubIds: allHostEtSubs,
        guestEtSubIds: allGuestEtSubs,
        hostPlayerTactics,
        guestPlayerTactics,
        hostTeamStyle,
        guestTeamStyle,
        hostTouchlineDirectives: hostTouchline,
        guestTouchlineDirectives: guestTouchline,
        hostTouchlineTimeline: hostTimeline,
        guestTouchlineTimeline: guestTimeline,
        liveHalftime: {
          ...matchState.liveHalftime,
          phase: 'extra_time_2',
          homeTactic: et2Result.homeTactic,
          awayTactic: et2Result.awayTactic,
          homeFormation: et2Result.homeFormation,
          awayFormation: et2Result.awayFormation,
          fullMatchResult: et2Result,
          etBaseMetrics: {
            ...matchState.liveHalftime.etBaseMetrics,
            at105: livePeriodMetricsOf(matchState.liveHalftime.fullMatchResult),
          },
        },
        finalResult: et2Result,
        updatedAt: new Date().toISOString(),
      };

      void (async () => {
        const res = await publishMatchState(room.id, 'live_match', nextState);
        await settleHostStep(room.id, guardKey, res.error);
      })();
    }
  }, [isHost, room, matchState, hostRow, guestRow, isMatchLiveNow, hostStepRetryTick, settleHostStep]);

  // 6) v12.77 mid-half orders (either manager): the host plays the rest of the half again from a few
  // minutes ahead of both screens, with both managers' live contexts, and publishes it (one at a time)
  useEffect(() => {
    if (!isHost || !room || !isMatchLiveNow || !matchState || !hostRow || !guestRow) return;
    if (liveOrderBusyRef.current) return;
    const half = mpLiveHalfOf(matchState.phase);
    if (!half) return;
    const sides = [
      ['host', hostRow],
      ['guest', guestRow],
    ] as const;
    for (const [side, row] of sides) {
      const pending = readPendingMpLiveOrder(row.tactic_submission, matchState);
      if (!pending || !pending.key.startsWith(`live:${matchState.matchId}:${side}:`)) continue;
      const isHostSide = side === 'host';
      const atMinute = resolveMpLiveOrderMinute({
        half,
        requestedMinute: pending.requestedMinute,
        observedMinute: hostMinuteRef.current,
      });
      const hostClub = buildClubFromLineup({
        id: MP_HOST_TEAM_ID,
        profile: hostRow.club_profile,
        formation: matchState.hostFormation,
        tactic: matchState.hostTactic,
        starters: matchState.hostStarters,
        managerTraitId: matchState.hostManagerTraitId,
        isUser: true,
      });
      const guestClub = buildClubFromLineup({
        id: MP_GUEST_TEAM_ID,
        profile: guestRow.club_profile,
        formation: matchState.guestFormation,
        tactic: matchState.guestTactic,
        starters: matchState.guestStarters,
        managerTraitId: matchState.guestManagerTraitId,
        isUser: false,
      });
      const played =
        atMinute === null
          ? null
          : playMpLiveOrder({
              match: matchState,
              side,
              orderKey: pending.key,
              atMinute,
              directives:
                pending.sub.touchlineDirectives ??
                (isHostSide ? matchState.hostTouchlineDirectives : matchState.guestTouchlineDirectives) ?? {
                  tempo: 'balanced',
                  manMark: null,
                },
              playerTactics: pending.sub.playerTactics,
              homeClub: hostClub,
              awayClub: guestClub,
              buildCtx: (ctxSide, extra) => {
                const h = ctxSide === 'host';
                const subIds = half === 2 ? (h ? matchState.hostHalftimeSubIds : matchState.guestHalftimeSubIds) : [];
                return buildHumanMatchContext({
                  clubId: h ? MP_HOST_TEAM_ID : MP_GUEST_TEAM_ID,
                  formation: h ? matchState.hostFormation : matchState.guestFormation,
                  tactic: h ? matchState.hostTactic : matchState.guestTactic,
                  starters: h ? matchState.hostStarters : matchState.guestStarters,
                  bench: h ? matchState.hostBench : matchState.guestBench,
                  managerTraitId: h ? matchState.hostManagerTraitId : matchState.guestManagerTraitId,
                  halftimeAdjusted:
                    half === 2
                      ? Boolean(h ? matchState.hostHalftimeAdjusted : matchState.guestHalftimeAdjusted)
                      : false,
                  halftimeSubsMade: subIds.length,
                  halftimeSubIds: subIds,
                  firstHalfStarters:
                    half === 2 ? (h ? matchState.hostFirstHalfStarters : matchState.guestFirstHalfStarters) : undefined,
                  touchlineDirectives: extra.touchlineDirectives,
                  touchlineTimeline: extra.touchlineTimeline,
                  playerTactics: extra.playerTactics,
                  teamStyle: sanitizeMpTeamStyle(h ? matchState.hostTeamStyle : matchState.guestTeamStyle),
                });
              },
              rng: createMatchRng(`${matchState.matchId}:${pending.key}`),
            });
      const nextState = played ?? markMpLiveOrderConsumed(matchState, pending.key);
      liveOrderBusyRef.current = pending.key;
      void (async () => {
        const res = await publishMatchState(room.id, 'live_match', nextState);
        const snap = res.error ? null : await fetchRoomSnapshot(room.id);
        liveOrderBusyRef.current = null;
        if (res.error) {
          setErrorMsg(res.error);
          window.setTimeout(() => setLiveOrderRetryTick((t) => t + 1), 1500);
          return;
        }
        if (snap?.data) setSnapshot(snap.data);
        else setLiveOrderRetryTick((t) => t + 1);
      })();
      return;
    }
  }, [isHost, room, matchState, hostRow, guestRow, isMatchLiveNow, liveOrderRetryTick]);

  // =========================================================================
  // LOBBY & REMATCH ACTION HANDLERS
  // =========================================================================

  const handleCreateRoom = async (mode: MpRoomMode, settings: MpRoomSettings) => {
    setBusy(true);
    setErrorMsg(null);
    const res = await createRoom({
      playerId,
      nickname: nickname.trim() || state.manager.name || DEFAULT_MANAGER_NAME,
      avatar: state.manager.avatar ?? DEFAULT_MANAGER_AVATAR,
      clubProfile: state.userClub,
      mode,
      settings,
    });
    setBusy(false);
    if (res.error || !res.data) {
      setErrorMsg(res.error ?? '방을 만들지 못했습니다. 다시 눌러 주세요.');
      return;
    }
    setSnapshot(res.data);
    setSavedReconnectCode(res.data.room.code);
  };

  const handleUpdateSettings = (settings: MpRoomSettings) => {
    if (!room) return;
    setErrorMsg(null);
    settingsSyncRef.current?.enqueue(settings, room.settings);
  };

  const handleUpdateCustomProfile = async (payload: {
    nickname: string;
    avatar: ManagerAvatarConfig;
    clubProfile: UserClubProfile;
  }) => {
    setNickname(payload.nickname);
    updateManagerProfile({
      name: payload.nickname,
      avatar: payload.avatar,
    });
    updateClubProfile(payload.clubProfile);
    if (room) {
      const res = await updatePlayerProfile({
        roomId: room.id,
        playerId,
        nickname: payload.nickname,
        avatar: payload.avatar,
        clubProfile: payload.clubProfile,
      });
      if (res.error) {
        setErrorMsg(res.error);
      } else {
        const snap = await fetchRoomSnapshot(room.id);
        if (snap.data) setSnapshot(snap.data);
      }
    }
  };

  const handleToggleReady = async (nextReady: boolean) => {
    if (!room) return;
    setBusy(true);
    const res = await updatePlayerReady(room.id, playerId, nextReady);
    if (res.error) {
      setErrorMsg(res.error);
    } else {
      const snap = await fetchRoomSnapshot(room.id);
      if (snap.data) setSnapshot(snap.data);
    }
    setBusy(false);
  };

  const handleToggleRevealReady = async (
    nextReady: boolean,
    preMatchKey: string,
  ) => {
    if (!room || !myRow?.tactic_submission) return;
    const mySub = myRow.tactic_submission;
    const oppStarters =
      oppRow?.tactic_submission?.barrierKey === preMatchKey
        ? oppRow.tactic_submission.starters
        : oppRow?.lineup_payload?.starters ?? [];
    const safeDirectives = sanitizeTouchlineDirectives(
      myTouchlineDirectives,
      mySub.starters,
      oppStarters,
    );
    setMyTouchlineDirectives(safeDirectives);
    setBusy(true);
    setErrorMsg(null);
    const res = await updatePlayerReadyWithSubmission(room.id, playerId, nextReady, {
      ...mySub,
      touchlineDirectives: safeDirectives,
    });
    if (res.error) {
      setErrorMsg(res.error);
    } else {
      const snap = await fetchRoomSnapshot(room.id);
      if (snap.data) setSnapshot(snap.data);
    }
    setBusy(false);
  };

  const handleStartDraft = async () => {
    if (!room) return;
    setBusy(true);
    setErrorMsg(null);
    const effectiveSettings =
      settingsSyncRef.current?.getPendingSettings() ?? room.settings;
    settingsSyncRef.current?.reset();
    transitionGuardRef.current.clear();
    if (room.mode === 'multi_league') {
      const leagueSettings = normalizeMpLeagueSettings(effectiveSettings.league);
      const nextGeneration = (effectiveSettings.draftGeneration ?? 1) + 1;
      const res = await startMpLeagueRoom({
        roomId: room.id,
        settings: { ...effectiveSettings, league: leagueSettings },
        draftGeneration: nextGeneration,
        live: createPreSeasonLive({
          seasonKey: `s${Date.now().toString(36)}`,
          settings: leagueSettings,
          stage: 'setup',
          draft: null,
          rev: 1,
        }),
      });
      setBusy(false);
      if (res.error) setErrorMsg(res.error);
      else {
        const snap = await fetchRoomSnapshot(room.id);
        if (snap.data) setSnapshot(snap.data);
      }
      return;
    }
    clearLocalMpDraft(room.code, playerId);
    const res = await startBlindDraft(room.id, effectiveSettings);
    setBusy(false);
    if (res.error) setErrorMsg(res.error);
  };

  const handleLeaveRoom = async () => {
    settingsSyncRef.current?.reset();
    stopReportSave();
    storeUnsavedMpResult(null);
    if (room) {
      clearLocalMpDraft(room.code, playerId);
      await leaveRoom(room.id, playerId);
    }
    setSnapshot(null);
    setSavedReconnectCode(null);
    setErrorMsg(null);
    setLocalPhaseOverride(null);
    setLocalCommittedMatchId(null);
    setMyTouchlineDirectives({ tempo: 'balanced', manMark: null });
    syncedSquadKeyRef.current = null;
    transitionGuardRef.current.clear();
  };

  const handleSameTeamRematch = async () => {
    if (!room || !isHost) return;
    setBusy(true);
    transitionGuardRef.current.clear();
    stopReportSave();
    const res = await resetRoomForSameTeamRematch(room.id, room.settings, seriesWins);
    if (res.error) setErrorMsg(res.error);
    setLocalCommittedMatchId(null);
    setLocalPhaseOverride(null);
    setMyTouchlineDirectives({ tempo: 'balanced', manMark: null });
    setBusy(false);
  };

  const handleNewDraftRematch = async () => {
    if (!room || !isHost) return;
    setBusy(true);
    transitionGuardRef.current.clear();
    clearLocalMpDraft(room.code, playerId);
    stopReportSave();
    const res = await startBlindDraft(room.id, room.settings, seriesWins);
    if (res.error) setErrorMsg(res.error);
    setLocalCommittedMatchId(null);
    setLocalPhaseOverride(null);
    setMyTouchlineDirectives({ tempo: 'balanced', manMark: null });
    setBusy(false);
  };

  // =========================================================================
  // LOCAL TACTICS & SQUAD EDITING HELPERS
  // =========================================================================

  const myManagerTraitId: ManagerTraitId =
    myRow?.lineup_payload?.managerTraitId ??
    (isHost ? matchState?.hostManagerTraitId : matchState?.guestManagerTraitId) ??
    'big_game_hunter';

  const myChemistry = useMemo(
    () => calculateChemistry(myFormation, myStarters, myTactic, myManagerTraitId),
    [myFormation, myStarters, myTactic, myManagerTraitId],
  );

  const handleSwapMySquad = useCallback(
    (from: SlotRef, to: SlotRef) => {
      if (from.area === to.area && from.index === to.index) return;
      const nextS = [...myStarters];
      const nextB = [...myBench];
      const pA = from.area === 'starter' ? nextS[from.index] : nextB[from.index];
      const pB = to.area === 'starter' ? nextS[to.index] : nextB[to.index];
      if (from.area === 'starter') nextS[from.index] = pB;
      else nextB[from.index] = pB;
      if (to.area === 'starter') nextS[to.index] = pA;
      else nextB[to.index] = pA;
      setMyStarters(nextS);
      setMyBench(nextB);
      setMyTouchlineDirectives((prev) => {
        if (!prev.manMark) return prev;
        const stillOnPitch = nextS.some(
          (p) => p && p.id === prev.manMark?.markerPlayerId && p.position !== 'GK',
        );
        return stillOnPitch ? prev : { ...prev, manMark: null };
      });
    },
    [myStarters, myBench],
  );

  const handleChangeMyFormation = useCallback(
    (nextForm: FormationId) => {
      if (nextForm === myFormation) return;
      const prevForm = myFormation;
      setMyFormation(nextForm);
      setMyStarters((prev) =>
        remapStartersForFormation(prev, prevForm, nextForm, myManagerTraitId),
      );
    },
    [myFormation, myManagerTraitId],
  );

  const handleAutoOptimizeMySquad = useCallback(() => {
    const opt = optimizeBestLineup(
      myStarters,
      myBench,
      myFormation,
      myTactic,
      myManagerTraitId,
    );
    setMyStarters(opt.starters);
    setMyBench(opt.bench);
  }, [myStarters, myBench, myFormation, myTactic, myManagerTraitId]);

  const handleOptimizeMyHalftimeStarters = useCallback(
    (tacticOverride?: TacticId) => {
      setMyStarters((prev) =>
        optimizeCurrentStartersForFormation(
          prev,
          myFormation,
          tacticOverride ?? myTactic,
          myManagerTraitId,
        ),
      );
    },
    [myFormation, myTactic, myManagerTraitId],
  );

  // v12.77 a guest who drops out at a break does not hold the match forever: after a grace period the host
  // locks the guest's unchanged plan for him (he can still change it if he is back before then)
  const hostBarrierKeyNow = hostRow?.tactic_submission?.barrierKey ?? null;
  const guestBarrierKeyNow = guestRow?.tactic_submission?.barrierKey ?? null;
  const guestPlayerIdNow = guestRow?.player_id ?? null;
  const absentMatchStateRef = useRef<MpMatchState | null>(null);
  useEffect(() => {
    absentMatchStateRef.current = matchState;
  }, [matchState]);
  const absentBreakPhase: MpTacticBarrierPhase | null = useMemo(() => {
    if (!isHost || !matchState || !hostBarrierKeyNow || hostBarrierKeyNow === guestBarrierKeyNow) {
      return null;
    }
    const id = matchState.matchId;
    if (hostBarrierKeyNow === `halftime:${id}`) return 'halftime';
    if (hostBarrierKeyNow === `extra_time_break:${id}`) return 'extra_time_break';
    if (hostBarrierKeyNow === `extra_time_ht:${id}`) return 'extra_time_ht';
    return null;
  }, [isHost, matchState, hostBarrierKeyNow, guestBarrierKeyNow]);
  // v12.77 a guest screen that already closed this match (it called full time on a result a late order then
  // changed) cannot answer the extra-time break either: the host locks its plan after a short wait
  const guestClosedMatch = Boolean(matchState && guestBarrierKeyNow === `ack:${matchState.matchId}`);
  useEffect(() => {
    if (!room || !absentBreakPhase || !guestPlayerIdNow || !hostBarrierKeyNow) return;
    const roomId = room.id;
    const barrierKey = hostBarrierKeyNow;
    const t = window.setTimeout(() => {
      const ms = absentMatchStateRef.current;
      if (!ms || ms.guestStarters.length < 11) return;
      void submitTacticBarrier(roomId, guestPlayerIdNow, {
        phase: absentBreakPhase,
        barrierKey,
        formation: ms.guestFormation,
        tactic: ms.guestTactic,
        starters: ms.guestStarters,
        bench: ms.guestBench,
        subPlayerIds: [],
        touchlineDirectives: ms.guestTouchlineDirectives,
        playerTactics: ms.guestPlayerTactics ?? null,
        teamStyle: ms.guestTeamStyle ?? null,
        submittedAt: new Date().toISOString(),
      });
    }, guestClosedMatch ? MP_CLOSED_GUEST_BREAK_GRACE_MS : opponentOnline ? MP_IDLE_BREAK_GRACE_MS : MP_ABSENT_BREAK_GRACE_MS);
    return () => window.clearTimeout(t);
  }, [room, absentBreakPhase, opponentOnline, guestClosedMatch, guestPlayerIdNow, hostBarrierKeyNow]);

  const submitMyBarrier = useCallback(
    async (
      phase: MpTacticBarrierPhase,
      barrierKey: string,
      tacticToSubmit: TacticId,
      subIds: string[] = [],
      directivesOverride?: LiveTouchlineDirectives,
    ) => {
      if (!room) return;
      const cleanStarters = myStarters.filter((p): p is Player => p !== null);
      const cleanBench = myBench.filter((p): p is Player => p !== null);
      if (cleanStarters.length < 11) return;
      const rawDirectives = directivesOverride ?? myTouchlineDirectives;
      const oppStartersForMark =
        phase === 'pre_match'
          ? []
          : isHost
            ? matchState?.guestStarters ?? []
            : matchState?.hostStarters ?? [];
      // v12.77 the blind pre-match lock keeps the tempo and the focus (a mark needs the reveal)
      const safeDirectives: LiveTouchlineDirectives =
        phase === 'pre_match'
          ? { tempo: rawDirectives.tempo, manMark: null, focus: rawDirectives.focus ?? null }
          : sanitizeTouchlineDirectives(
              rawDirectives,
              cleanStarters,
              oppStartersForMark,
            );
      setErrorMsg(null);
      setSubmittingBarrier(barrierKey);
      const res = await submitTacticBarrier(room.id, playerId, {
        phase,
        barrierKey,
        formation: myFormation,
        tactic: tacticToSubmit,
        starters: cleanStarters,
        bench: cleanBench,
        subPlayerIds: subIds,
        touchlineDirectives: safeDirectives,
        playerTactics: sanitizeMpPlayerTactics(myPlayerTacticsRef.current, cleanStarters, cleanBench),
        teamStyle: myTeamStyle,
        submittedAt: new Date().toISOString(),
      });
      if (res.error) {
        setSubmittingBarrier(null);
        setErrorMsg(res.error);
        return;
      }
      const snap = await fetchRoomSnapshot(room.id);
      if (snap.data) setSnapshot(snap.data);
    },
    [
      room,
      playerId,
      myFormation,
      myStarters,
      myBench,
      myTouchlineDirectives,
      myTeamStyle,
      isHost,
      matchState?.guestStarters,
      matchState?.hostStarters,
    ],
  );

  // v12.77 my roles edits (the tactics room, the locker tab and the in-match role strip)
  const handleEditMyPlayerTactics = useCallback(
    (edit: PlayerTacticsEdit) => {
      commitMyPlayerTactics(
        applyPlayerTacticsEdit(myPlayerTacticsRef.current, edit, myStarters, myBench, {
          includeBench: true,
        }),
      );
    },
    [myStarters, myBench, commitMyPlayerTactics],
  );
  const handleSetMyTeamStyleAxis = useCallback(
    (axis: TeamStyleAxisId, level: number, tactic?: TacticId) => {
      setMyTeamStyle((prev) => sanitizeMpTeamStyle(setTeamStyleAxisLevel(tactic ?? myTactic, prev, axis, level)));
    },
    [myTactic],
  );

  const handleCancelPreMatchBarrier = useCallback(async () => {
    if (!room) return;
    setErrorMsg(null);
    const res = await clearMyTacticBarrier(room.id, playerId);
    if (res.error) {
      setErrorMsg(res.error);
      return;
    }
    setSubmittingBarrier(null);
    const snap = await fetchRoomSnapshot(room.id);
    if (snap.data) setSnapshot(snap.data);
  }, [room, playerId]);

  // =========================================================================
  // SHARED CLUBS & PLAYER LOOKUP FOR BROADCAST & REPORT
  // =========================================================================

  const clubsById = useMemo<Record<string, Club>>(() => {
    const map: Record<string, Club> = {};
    if (!hostRow || !guestRow) return map;
    const hPayload = hostRow.lineup_payload;
    const gPayload = guestRow.lineup_payload;

    const matchNum = room?.settings.matchNumber ?? 1;
    const preMatchKey = `pre_match:${room?.settings.draftGeneration ?? 1}:${matchNum}`;
    const hPreSub =
      hostRow.tactic_submission?.barrierKey === preMatchKey
        ? hostRow.tactic_submission
        : null;
    const gPreSub =
      guestRow.tactic_submission?.barrierKey === preMatchKey
        ? guestRow.tactic_submission
        : null;
    const bothPreLocked = Boolean(hPreSub && gPreSub);

    const hStarters =
      matchState?.hostStarters ??
      (bothPreLocked ? hPreSub?.starters : undefined) ??
      hPayload?.starters ??
      [];
    const gStarters =
      matchState?.guestStarters ??
      (bothPreLocked ? gPreSub?.starters : undefined) ??
      gPayload?.starters ??
      [];
    const hForm =
      matchState?.hostFormation ??
      (bothPreLocked ? hPreSub?.formation : undefined) ??
      hPayload?.formation ??
      '4-3-3';
    const gForm =
      matchState?.guestFormation ??
      (bothPreLocked ? gPreSub?.formation : undefined) ??
      gPayload?.formation ??
      '4-3-3';
    const hTac =
      matchState?.hostTactic ??
      (bothPreLocked ? hPreSub?.tactic : undefined) ??
      hPayload?.defaultTactic ??
      'balanced';
    const gTac =
      matchState?.guestTactic ??
      (bothPreLocked ? gPreSub?.tactic : undefined) ??
      gPayload?.defaultTactic ??
      'balanced';
    const hTrait =
      matchState?.hostManagerTraitId ?? hPayload?.managerTraitId ?? 'big_game_hunter';
    const gTrait =
      matchState?.guestManagerTraitId ?? gPayload?.managerTraitId ?? 'big_game_hunter';

    map[MP_HOST_TEAM_ID] = buildClubFromLineup({
      id: MP_HOST_TEAM_ID,
      profile: hostRow.club_profile,
      formation: hForm,
      tactic: hTac,
      starters: hStarters,
      managerTraitId: hTrait,
      isUser: isHost,
    });
    map[MP_GUEST_TEAM_ID] = buildClubFromLineup({
      id: MP_GUEST_TEAM_ID,
      profile: guestRow.club_profile,
      formation: gForm,
      tactic: gTac,
      starters: gStarters,
      managerTraitId: gTrait,
      isUser: !isHost,
    });
    return map;
  }, [hostRow, guestRow, room?.settings.draftGeneration, room?.settings.matchNumber, matchState, isHost]);

  const allPlayerLookup = useMemo(() => {
    const map = new Map<string, Player>();
    const add = (list?: (Player | null)[]) => {
      if (!list) return;
      for (const p of list) if (p) map.set(p.id, p);
    };
    add(myStarters);
    add(myBench);
    add(hostRow?.lineup_payload?.starters);
    add(hostRow?.lineup_payload?.bench);
    add(guestRow?.lineup_payload?.starters);
    add(guestRow?.lineup_payload?.bench);
    add(matchState?.hostStarters);
    add(matchState?.hostBench);
    add(matchState?.guestStarters);
    add(matchState?.guestBench);
    return map;
  }, [myStarters, myBench, hostRow, guestRow, matchState]);

  // =========================================================================
  // LIVE BROADCAST OVERRIDE ADAPTER (Both Host & Guest!)
  // =========================================================================

  // v12.77 the other manager opening his report first marks the match finished: this screen keeps
  // playing its own broadcast (late goal, penalties) until its own report button (stored as an ack, so
  // a reload after that does not replay the match)
  const myResultAcked = Boolean(
    matchState && myRow?.tactic_submission?.barrierKey === `ack:${matchState.matchId}`,
  );
  const oppResultAcked = Boolean(
    matchState && oppRow?.tactic_submission?.barrierKey === `ack:${matchState.matchId}`,
  );
  // v12.77 a guest whose report ack never arrives (an older client, a lost write) holds the rematch at most
  // this long
  const rematchWaitMatchId =
    isHost &&
    matchState &&
    !oppResultAcked &&
    (localCommittedMatchId === matchState.matchId || myResultAcked)
      ? matchState.matchId
      : null;
  const [rematchWaitExpiredId, setRematchWaitExpiredId] = useState<string | null>(null);
  useEffect(() => {
    if (!rematchWaitMatchId) return;
    const t = window.setTimeout(() => setRematchWaitExpiredId(rematchWaitMatchId), MP_REMATCH_ACK_WAIT_MS);
    return () => window.clearTimeout(t);
  }, [rematchWaitMatchId]);
  const viewingFinishedMatch = Boolean(
    matchState?.finalResult &&
      (matchState.phase === 'finished' || isMpFinishedStatus(room?.status)) &&
      localCommittedMatchId !== matchState.matchId &&
      !myResultAcked &&
      matchState.liveHalftime.phase !== 'first_half',
  );
  const effectiveLivePhase: MpMatchPhase | null = matchState
    ? localPhaseOverride ??
      (viewingFinishedMatch && matchState.phase === 'finished'
        ? (matchState.liveHalftime.phase as MpMatchPhase)
        : matchState.phase)
    : null;

  const liveHalfForTrust = mpLiveHalfOf(effectiveLivePhase);
  const readLiveSyncLag = useMpLiveSyncLag(
    matchState && liveHalfForTrust ? `${matchState.matchId}:${liveHalfForTrust}` : null,
  );

  const currentBarrierKey = useMemo(() => {
    if (!matchState || !effectiveLivePhase) return null;
    if (effectiveLivePhase === 'halftime') return `halftime:${matchState.matchId}`;
    if (effectiveLivePhase === 'extra_time_break') {
      return `extra_time_break:${matchState.matchId}`;
    }
    if (effectiveLivePhase === 'extra_time_ht') {
      return `extra_time_ht:${matchState.matchId}`;
    }
    return null;
  }, [matchState, effectiveLivePhase]);

  const hasSubmittedCurrentLiveBarrier = Boolean(
    currentBarrierKey &&
      (submittingBarrier === currentBarrierKey ||
        myRow?.tactic_submission?.barrierKey === currentBarrierKey),
  );

  // v12.77 a reconnected (or slower) screen may catch up once the other manager is already past this part
  const oppBarrierKey = oppRow?.tactic_submission?.barrierKey ?? null;
  const catchUpAvailable = useMemo(() => {
    if (!matchState || !effectiveLivePhase || !oppBarrierKey) return false;
    const id = matchState.matchId;
    if (oppBarrierKey === `ack:${id}`) {
      return effectiveLivePhase !== 'halftime' &&
        effectiveLivePhase !== 'extra_time_break' &&
        effectiveLivePhase !== 'extra_time_ht';
    }
    if (effectiveLivePhase === 'first_half') return oppBarrierKey === `halftime:${id}`;
    if (effectiveLivePhase === 'second_half') return oppBarrierKey === `extra_time_break:${id}`;
    if (effectiveLivePhase === 'extra_time') return oppBarrierKey === `extra_time_ht:${id}`;
    return false;
  }, [matchState, effectiveLivePhase, oppBarrierKey]);

  // v15.4 a break is counted from the first manager's lock: the other's line-up goes out as it stands
  // when the time is up, and a guest whose host never answers may leave
  const breakWaitSince = useMemo(() => {
    if (!currentBarrierKey) return null;
    const lockedAt = (sub: MpTacticSubmission | null | undefined) =>
      sub?.barrierKey === currentBarrierKey ? Date.parse(sub.submittedAt) : null;
    const mine = lockedAt(myRow?.tactic_submission);
    const theirs = lockedAt(oppRow?.tactic_submission);
    if (mine !== null && theirs !== null) return null;
    return mine ?? theirs;
  }, [currentBarrierKey, myRow?.tactic_submission, oppRow?.tactic_submission]);
  const waitsOnHostBreak = Boolean(!isHost && breakWaitSince !== null && hasSubmittedCurrentLiveBarrier);
  useEffect(() => {
    if (!waitsOnHostBreak || !currentBarrierKey) return;
    const key = currentBarrierKey;
    const t = window.setTimeout(() => setStalledBreakKey(key), MP_IDLE_BREAK_GRACE_MS);
    return () => window.clearTimeout(t);
  }, [waitsOnHostBreak, currentBarrierKey]);
  const hostStalled = waitsOnHostBreak && stalledBreakKey === currentBarrierKey;

  const waitingForOpponentLabel = useMemo(() => {
    if (!hasSubmittedCurrentLiveBarrier || !effectiveLivePhase) return null;
    const oppName = oppRow?.nickname ?? '상대';
    if (effectiveLivePhase === 'halftime') {
      return `${formatManagerTitle(oppName)} 후반 전술을 기다리는 중`;
    }
    if (effectiveLivePhase === 'extra_time_break') {
      return `${formatManagerTitle(oppName)} 연장 전반 전술을 기다리는 중`;
    }
    if (effectiveLivePhase === 'extra_time_ht') {
      return `${formatManagerTitle(oppName)} 연장 후반 전술을 기다리는 중`;
    }
    return null;
  }, [hasSubmittedCurrentLiveBarrier, effectiveLivePhase, oppRow?.nickname]);

  const handleCommitMatch = useCallback(() => {
    if (!room || !matchState?.finalResult) return;
    setLocalCommittedMatchId(matchState.matchId);
    // v12.77 tell the other side this report is open (the host waits for it before a rematch)
    const ackSub = buildResultAck(matchState, isHost);
    // Host records final series tally and marks room status 'finished' ONCE
    let finished: MpMatchState | null = null;
    if (isHost && !isMpFinishedStatus(room.status) && matchState.phase !== 'finished') {
      const guardKey = `finish:${matchState.matchId}`;
      if (!transitionGuardRef.current.has(guardKey)) {
        transitionGuardRef.current.add(guardKey);
        const nextSeries = nextMpSeriesWins(seriesWins, matchState.finalResult);
        storeUnsavedMpResult({ roomId: room.id, matchId: matchState.matchId, seriesWins: nextSeries });
        finished = {
          ...matchState,
          phase: 'finished',
          seriesWins: nextSeries,
          updatedAt: new Date().toISOString(),
        };
      }
    }
    // v12.91.1 both writes are sent until the server has them (the host's rematch waits for the ack)
    startReportSave({ roomId: room.id, matchId: matchState.matchId, playerId, ack: ackSub, finished });
  }, [room, matchState, isHost, seriesWins, playerId, startReportSave]);

  // v12.77 my mid-half order chip (until the host plays it; a too-late one waits for the next break)
  const deferredOrderNote = useCallback(
    (phase: MpMatchPhase | null): { note: string; applies: boolean } => {
      if (phase === 'first_half') return { note: '하프타임에 반영', applies: true };
      if (phase === 'second_half') {
        return room?.settings.knockoutRules
          ? { note: '연장 돌입 시 반영', applies: true }
          : { note: '경기 막바지 · 지시 마감', applies: false };
      }
      if (phase === 'extra_time') return { note: '연장 후반에 반영', applies: true };
      return { note: '경기 막바지 · 지시 마감', applies: false };
    },
    [room?.settings.knockoutRules],
  );
  const myLiveOrderChip = useMemo(() => {
    if (!myLiveOrder || !matchState || myLiveOrder.matchId !== matchState.matchId) return null;
    if (myLiveOrder.key) {
      const outcome = readMpLiveOrderOutcome(matchState, myLiveOrder.key);
      if (outcome === 'played') return null;
      if (outcome === 'deferred') {
        return { label: myLiveOrder.label, atMinute: null, note: deferredOrderNote(matchState.phase).note };
      }
    }
    return { label: myLiveOrder.label, atMinute: myLiveOrder.atMinute, note: myLiveOrder.note };
  }, [myLiveOrder, matchState, deferredOrderNote]);
  // v12.77 an order either manager sent this half that the host has not published yet: the 90' call waits
  const hostLiveSub = hostRow?.tactic_submission ?? null;
  const guestLiveSub = guestRow?.tactic_submission ?? null;
  const liveOrderInFlight = useMemo(() => {
    if (!matchState || matchState.phase !== 'second_half') return false;
    if (myLiveOrder?.key && myLiveOrder.matchId === matchState.matchId) {
      if (readMpLiveOrderOutcome(matchState, myLiveOrder.key) === 'pending') return true;
    }
    return Boolean(
      readPendingMpLiveOrder(hostLiveSub, matchState) || readPendingMpLiveOrder(guestLiveSub, matchState),
    );
  }, [matchState, myLiveOrder, hostLiveSub, guestLiveSub]);
  const liveOrderLogForBroadcast = useMemo(
    () =>
      (matchState?.liveOrderLog ?? []).map((l) => ({
        key: l.key,
        minute: l.minute,
        label: l.label,
        mine: l.side === (isHost ? 'host' : 'guest'),
      })),
    [matchState?.liveOrderLog, isHost],
  );

  const liveOverride: LiveMatchBroadcastOverride | undefined = useMemo(() => {
    if (!room || !matchState || !myRow || !oppRow || !effectiveLivePhase) {
      return undefined;
    }
    if (
      (!isMatchLiveNow && !viewingFinishedMatch) ||
      localCommittedMatchId === matchState.matchId ||
      effectiveLivePhase === 'finished'
    ) {
      return undefined;
    }

    const myTimeline = isHost
      ? matchState.hostTouchlineTimeline
      : matchState.guestTouchlineTimeline;
    const mySanitizedTouchline = sanitizeTouchlineDirectives(
      myTouchlineDirectives,
      myStarters,
      isHost ? matchState.guestStarters : matchState.hostStarters,
    );

    // v12.77 the guest's locker advice is read from his own side (the host's record holds the host's)
    const lh = matchState.liveHalftime;
    const guestHint = !isHost
      ? readHalftimeHint({
          ...lh,
          isUserHome: false,
          userTacticAtKickoff: lh.awayTactic,
          userFormationAtKickoff: lh.awayFormation,
          tacticalHintContext: { ...lh.tacticalHintContext, oppManagerName: oppRow.nickname, oppManagerOvr: 86 },
        })
      : null;
    const adaptedLiveHalftime: LiveHalftimeState = {
      ...matchState.liveHalftime,
      ...(guestHint
        ? {
            tacticalHint: guestHint.hint,
            recommendedTactic: guestHint.recommendedTactic,
            recommendedFormation: guestHint.recommendedFormation,
          }
        : {}),
      isUserHome: isHost,
      userTacticAtKickoff: isHost ? matchState.hostTactic : matchState.guestTactic,
      userFormationAtKickoff: isHost
        ? matchState.hostFormation
        : matchState.guestFormation,
      halftimeSubsMade: isHost
        ? matchState.hostHalftimeSubIds.length
        : matchState.guestHalftimeSubIds.length,
      touchlineDirectives: mySanitizedTouchline,
      touchlineTimeline: myTimeline,
      phase: effectiveLivePhase,
    };

    const myManagerState: ManagerRouletteState = {
      name: myRow.nickname,
      avatar: myRow.avatar_json ?? DEFAULT_MANAGER_AVATAR,
      traitId: myManagerTraitId,
      rerollsRemaining: 0,
      hasSpun: true,
    };

    return {
      state: {
        formation: myFormation,
        defaultTactic: myTactic,
        starters: myStarters,
        bench: myBench,
        manager: myManagerState,
        userClub: myRow.club_profile,
        season: {
          liveHalftime: adaptedLiveHalftime,
          allPlayerStats: {},
        },
      },
      myTeamId,
      simSeed: matchState.matchId,
      homeStartersOverride: matchState.hostStarters,
      awayStartersOverride: matchState.guestStarters,
      opponentRoster: isHost ? matchState.guestStarters : matchState.hostStarters,
      opponentManagerOverride: {
        name: oppRow.nickname,
        ovr: 86,
        traitId: isHost
          ? matchState.guestManagerTraitId
          : matchState.hostManagerTraitId,
        isHuman: true,
      },
      disableInstantFinish: true,
      disableLiveSub: true,
      hidesSubPolicy: true,
      topBarAction:
        breakWaitSince !== null ? (
          <MpWaitCountdown
            key={currentBarrierKey}
            kind="duel_break"
            since={breakWaitSince}
            onBeforeEnd={
              hasSubmittedCurrentLiveBarrier ||
              !currentBarrierKey ||
              (effectiveLivePhase !== 'halftime' &&
                effectiveLivePhase !== 'extra_time_break' &&
                effectiveLivePhase !== 'extra_time_ht')
                ? undefined
                : () => void submitMyBarrier(effectiveLivePhase, currentBarrierKey, myTactic)
            }
          />
        ) : undefined,
      // v12.77 touchline orders work mid-half too (the host plays them a few minutes ahead)
      touchlineLockerOnly: false,
      homeTouchlineDirectivesOverride: matchState.hostTouchlineDirectives,
      awayTouchlineDirectivesOverride: matchState.guestTouchlineDirectives,
      homePlayerTacticsOverride: matchState.hostPlayerTactics ?? null,
      awayPlayerTacticsOverride: matchState.guestPlayerTactics ?? null,
      homeTeamStyleOverride: matchState.hostTeamStyle ?? null,
      awayTeamStyleOverride: matchState.guestTeamStyle ?? null,
      myPlayerTactics,
      onEditPlayerTactics: handleEditMyPlayerTactics,
      liveOrderStatus: { pending: myLiveOrderChip, log: liveOrderLogForBroadcast },
      onMinuteObserved: (m: number) => {
        hostMinuteRef.current = m;
      },
      holdFullTimeDecision: liveOrderInFlight,
      lockSpeed: 2,
      catchUpAvailable,
      waitingForOpponentLabel,
      commitButtonLabel: '경기 리포트 보기 →',
      chemistry: myChemistry,
      changeFormation: handleChangeMyFormation,
      optimizeHalftimeStarters: handleOptimizeMyHalftimeStarters,
      swapSquadPositions: handleSwapMySquad,
      enterHalftimeLocker: () => {
        setLocalPhaseOverride('halftime');
      },
      startSecondHalfBroadcast: ({ secondHalfTactic, subPlayerIds = [] }) => {
        setMyTactic(secondHalfTactic);
        void submitMyBarrier(
          'halftime',
          `halftime:${matchState.matchId}`,
          secondHalfTactic,
          subPlayerIds,
          mySanitizedTouchline,
        );
      },
      applySecondHalfLiveSub: () => {
        // Disabled during synced 1v1 PvP broadcast (subs handled at Halftime & ET Break)
      },
      applyLiveTouchlineDirectives: ({ minute, directives }) => {
        const oppStarters = isHost ? matchState.guestStarters : matchState.hostStarters;
        const safe = sanitizeTouchlineDirectives(directives, myStarters, oppStarters);
        // Locker rooms: kept locally, sent with the barrier
        if (
          effectiveLivePhase === 'halftime' ||
          effectiveLivePhase === 'extra_time_break' ||
          effectiveLivePhase === 'extra_time_ht' ||
          effectiveLivePhase === 'penalties'
        ) {
          setMyTouchlineDirectives(safe);
          return;
        }
        // v12.77 mid-half: a live order the host plays a few minutes ahead of both screens
        const applied = isHost ? matchState.hostTouchlineDirectives : matchState.guestTouchlineDirectives;
        const appliedTactics = isHost ? matchState.hostPlayerTactics : matchState.guestPlayerTactics;
        const rolesChanged =
          playerTacticsSignature(myPlayerTacticsRef.current) !== playerTacticsSignature(appliedTactics);
        const label = describeTouchlineChange(applied, safe, rolesChanged);
        if (!label) {
          setMyTouchlineDirectives(safe);
          setMyLiveOrder(null);
          return;
        }
        if (matchState.phase === 'finished') {
          // (a replay of a match that is over: nothing more to play)
          setMyTouchlineDirectives(safe);
          setMyLiveOrder({ key: null, matchId: matchState.matchId, label, atMinute: null, note: '경기 종료 · 지시 마감' });
          return;
        }
        const half = mpLiveHalfOf(effectiveLivePhase);
        // (timed by where the other manager's screen is: a screen that was in the background plays it
        // later, a reloaded one keeps it for the break)
        const syncLag = readLiveSyncLag();
        // (past the per-match cap an order rides on the next break instead)
        const capReached =
          (matchState.liveOrderLog ?? []).filter((l) => l.side === (isHost ? 'host' : 'guest')).length >=
          MP_LIVE_ORDER_MAX_PER_SIDE;
        const atMinute =
          half && syncLag !== null && !capReached
            ? resolveMpLiveOrderMinute({ half, requestedMinute: minute + syncLag })
            : null;
        if (!half || atMinute === null) {
          const deferred = deferredOrderNote(effectiveLivePhase);
          if (deferred.applies) setMyTouchlineDirectives(safe);
          const note = syncLag === null && half && !deferred.applies ? MP_RELOADED_SCREEN_ORDER_NOTE : deferred.note;
          setMyLiveOrder({ key: null, matchId: matchState.matchId, label, atMinute: null, note });
          return;
        }
        setMyTouchlineDirectives(safe);
        const mySide = isHost ? 'host' : 'guest';
        const key = mpLiveOrderKey(matchState.matchId, mySide, nextMpLiveOrderSeq(matchState, mySide, Date.now()));
        setMyLiveOrder({ key, matchId: matchState.matchId, label, atMinute });
        const cleanStarters = myStarters.filter((p): p is Player => p !== null);
        const cleanBench = myBench.filter((p): p is Player => p !== null);
        void submitTacticBarrier(room.id, playerId, {
          phase: 'live_order',
          barrierKey: key,
          formation: myFormation,
          tactic: myTactic,
          starters: cleanStarters,
          bench: cleanBench,
          subPlayerIds: [],
          touchlineDirectives: safe,
          playerTactics: sanitizeMpPlayerTactics(myPlayerTacticsRef.current, cleanStarters, cleanBench),
          liveOrder: { half, requestedMinute: minute + (syncLag ?? 0) },
          submittedAt: new Date().toISOString(),
        }).then((res) => {
          if (!res.error) return;
          setErrorMsg(res.error);
          setMyLiveOrder((prev) =>
            prev?.key === key ? { ...prev, key: null, atMinute: null, note: deferredOrderNote(effectiveLivePhase).note } : prev,
          );
        });
      },
      enterExtraTimeBreak: () => {
        setLocalPhaseOverride('extra_time_break');
      },
      startExtraTimeBroadcast: (params) => {
        const nextTac = params?.etTactic ?? myTactic;
        setMyTactic(nextTac);
        void submitMyBarrier(
          'extra_time_break',
          `extra_time_break:${matchState.matchId}`,
          nextTac,
          [],
          mySanitizedTouchline,
        );
      },
      enterEtHalftimeLocker: () => {
        setLocalPhaseOverride('extra_time_ht');
      },
      startEtSecondHalfBroadcast: (params) => {
        const nextTac = params?.etTactic ?? myTactic;
        setMyTactic(nextTac);
        void submitMyBarrier(
          'extra_time_ht',
          `extra_time_ht:${matchState.matchId}`,
          nextTac,
          [],
          mySanitizedTouchline,
        );
      },
      enterPenaltyShootout: () => {
        setLocalPhaseOverride('penalties');
      },
      commitLiveMatch: handleCommitMatch,
    };
  }, [
    room,
    matchState,
    myRow,
    oppRow,
    effectiveLivePhase,
    isMatchLiveNow,
    localCommittedMatchId,
    isHost,
    myManagerTraitId,
    myFormation,
    myTactic,
    myStarters,
    myBench,
    myTouchlineDirectives,
    myTeamId,
    waitingForOpponentLabel,
    breakWaitSince,
    currentBarrierKey,
    hasSubmittedCurrentLiveBarrier,
    myChemistry,
    handleChangeMyFormation,
    handleOptimizeMyHalftimeStarters,
    handleSwapMySquad,
    submitMyBarrier,
    handleCommitMatch,
    viewingFinishedMatch,
    myPlayerTactics,
    handleEditMyPlayerTactics,
    myLiveOrderChip,
    liveOrderLogForBroadcast,
    liveOrderInFlight,
    deferredOrderNote,
    readLiveSyncLag,
    playerId,
    catchUpAvailable,
  ]);

  // =========================================================================
  // RENDER BY ROOM STAGE
  // =========================================================================

  // 1) Entry or Lobby
  if (!snapshot || !room || room.status === 'lobby') {
    return (
      <MultiplayerLobby
        playerId={playerId}
        nickname={nickname}
        onChangeNickname={handleNicknameChange}
        avatar={state.manager.avatar ?? DEFAULT_MANAGER_AVATAR}
        clubProfile={state.userClub}
        snapshot={snapshot}
        onlinePlayerIds={onlinePlayerIds}
        connectionStatus={connectionStatus}
        busy={busy}
        errorMsg={errorMsg}
        savedReconnectCode={savedReconnectCode}
        initialJoinCode={multiplayerInitialRoomCode ?? ''}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onUpdateSettings={handleUpdateSettings}
        onUpdateCustomProfile={(payload) => void handleUpdateCustomProfile(payload)}
        onToggleReady={handleToggleReady}
        onStartDraft={handleStartDraft}
        onLeaveRoom={handleLeaveRoom}
        onCloseMultiplayer={closeMultiplayer}
      />
    );
  }

  // v8.0 Multi league (2~4 friends): fully separate screen flow, 1v1 logic below is untouched
  if (room.mode === 'multi_league') {
    return (
      <MpLeagueRoot
        snapshot={snapshot}
        playerId={playerId}
        onlinePlayerIds={onlinePlayerIds}
        connectionStatus={connectionStatus}
        onLeaveRoom={() => {
          // Keep my seat so I can reconnect with the saved room code mid-season
          setSnapshot(null);
          setErrorMsg(null);
        }}
      />
    );
  }

  // 2) Mutually Private Blind Draft
  if (room.status === 'drafting') {
    return (
      <>
        {errorMsg && (
          <div className="mx-auto max-w-6xl px-2.5 pt-3 sm:px-4">
            <div className="rounded-md border border-rose-500/40 bg-rose-500/[0.07] px-3.5 py-2 text-xs font-bold text-rose-200 break-keep">
              {errorMsg}
            </div>
          </div>
        )}
        <MultiplayerBlindDraft
          snapshot={snapshot}
          playerId={playerId}
          opponent={oppRow}
          opponentOnline={opponentOnline}
          onProgressUpdate={(progress) => {
            void updateDraftProgress(room.id, playerId, progress);
          }}
          onSubmitCompletedLineup={async (payload: MpLineupPayload) => {
            const res = await submitBlindDraftLineup(room.id, playerId, payload);
            // v12.77 the draft screen shows the error next to its retry button
            if (res.error) throw new Error(res.error);
            const snap = await fetchRoomSnapshot(room.id);
            if (snap.data) setSnapshot(snap.data);
          }}
          onLeaveRoom={handleLeaveRoom}
        />
      </>
    );
  }

  // 3) Pre-Match Reveal & Tactics Room
  if (
    !isMatchLiveNow &&
    !isMatchFinishedNow &&
    isMpTacticsStatus(room.status) &&
    myRow?.lineup_payload &&
    oppRow?.lineup_payload
  ) {
    const matchNumber = room.settings.matchNumber ?? 1;
    const preMatchKey = `pre_match:${room.settings.draftGeneration ?? 1}:${matchNumber}`;
    const myLocked =
      submittingBarrier === preMatchKey ||
      myRow.tactic_submission?.barrierKey === preMatchKey;
    const oppLocked = oppRow.tactic_submission?.barrierKey === preMatchKey;
    const bothLocked = myLocked && oppLocked;
    const oppClub = clubsById[oppTeamId];
    const displayedOppRoster =
      bothLocked && oppRow.tactic_submission?.starters?.length === 11
        ? oppRow.tactic_submission.starters
        : oppRow.lineup_payload.starters;

    return (
      <div className="mx-auto max-w-6xl px-2.5 py-3 sm:px-4 sm:py-5 space-y-3">
        {/* Top Connection & Reveal Header */}
        <div className="rounded-lg border border-line bg-panel px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="hud-title hud-title--sky text-xs tabular-nums whitespace-nowrap">
              라인업 공개 · 매치 #{matchNumber}
            </span>
            <span className="font-mono text-[11px] font-bold text-slate-500 tabular-nums">#{room.code}</span>
            <span
              className={`hud-chip ${
                opponentOnline
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-400/40 bg-amber-500/15 text-amber-300'
              }`}
            >
              {opponentOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {opponentOnline ? `${oppRow.nickname} 접속 중` : `${oppRow.nickname} 재접속 대기`}
            </span>
            {connectionStatus === 'reconnecting' && (
              <span className="hud-chip border-rose-500/40 bg-rose-500/[0.07] text-rose-200">
                <WifiOff className="w-3 h-3" />내 연결 끊김 · 다시 연결 중
              </span>
            )}
          </div>

          <TwoTapConfirmButton
            onConfirm={() => void handleLeaveRoom()}
            confirmLabel="한 번 더 눌러 나가기"
            className="btn-ghost min-h-9 gap-1 px-2.5 text-[11px]"
            idleClassName="text-slate-400 hover:border-rose-500/40 hover:text-rose-300"
          >
            <LogOut className="w-3 h-3" />
            나가기
          </TwoTapConfirmButton>
        </div>

        {errorMsg && (
          <div className="rounded-md border border-rose-500/40 bg-rose-500/[0.07] px-3.5 py-2 text-xs font-bold text-rose-200 break-keep">
            {errorMsg}
          </div>
        )}

        {oppClub && (
          <MatchDayTacticsRoom
            opponent={oppClub}
            opponentRoster={displayedOppRoster}
            opponentSubtitle={`${formatManagerTitle(oppRow.nickname)}`}
            opponentManagerOverride={{
              name: oppRow.nickname,
              ovr: 86,
              traitId: oppRow.lineup_payload.managerTraitId,
              isHuman: true,
            }}
            isHome={isHost}
            neutralVenue
            headerBadge={`1대1 블라인드 대전 · 매치 #${matchNumber}`}
            headerAccent="ucl"
            activeTactic={myTactic}
            defaultTactic={myRow.lineup_payload.defaultTactic}
            formation={myFormation}
            starters={myStarters}
            bench={myBench}
            chemistry={myChemistry}
            managerTraitId={myManagerTraitId}
            isolateFromGameContext
            hidesSubPolicy
            locked={myLocked}
            playerTactics={myPlayerTactics ?? EMPTY_PLAYER_TACTICS}
            onSetPlayerIndividualRole={(pid, roleId) =>
              handleEditMyPlayerTactics({ kind: 'role', playerId: pid, roleId })
            }
            onSetFocalPoint={(focalPoint) => handleEditMyPlayerTactics({ kind: 'focal', focalPoint })}
            onSetSetPieceTaker={(setPiece, pid) =>
              handleEditMyPlayerTactics({ kind: 'set_piece', setPiece, playerId: pid })
            }
            onSetSubstitutionPolicy={(patch) => handleEditMyPlayerTactics({ kind: 'sub_policy', patch })}
            onResetPlayerTactics={() => handleEditMyPlayerTactics({ kind: 'reset' })}
            teamStyleControl={{
              tweaks: myTeamStyle,
              onSetAxis: handleSetMyTeamStyleAxis,
              onReset: () => setMyTeamStyle(null),
            }}
            blindOpponentStatus={bothLocked ? null : oppLocked ? 'locked' : 'editing'}
            onSelectTactic={setMyTactic}
            onChangeFormation={handleChangeMyFormation}
            onSwapSquad={handleSwapMySquad}
            onAutoOptimize={handleAutoOptimizeMySquad}
            onInspectPlayer={(player, slotSubPosition) =>
              setInspected({ player, slotSubPosition })
            }
            onClickOpponentPlayerName={(pid) => {
              const p = allPlayerLookup.get(pid);
              if (p) setInspected({ player: p });
            }}
          >
            <div className="space-y-2 pt-1">
              {/* Blind Pre-Match Tempo Only (Man-marking unlocks after reveal so opponent lineup stays private) */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-canvas px-2.5 py-1.5">
                <span className="text-[11px] font-bold text-slate-400 whitespace-nowrap">
                  경기 시작 템포
                </span>
                <div className="inline-flex items-center rounded-lg border border-line p-0.5">
                  {(
                    [
                      {
                        id: 'park' as LiveTempoMode,
                        label: '잠그기',
                        activeCls:
                          'bg-sky-500/15 text-sky-200 border border-sky-400/50',
                      },
                      {
                        id: 'balanced' as LiveTempoMode,
                        label: '균형',
                        activeCls:
                          'bg-hover text-white border border-line-strong',
                      },
                      {
                        id: 'all_out' as LiveTempoMode,
                        label: '총공세',
                        activeCls:
                          'bg-rose-500/[0.12] text-rose-200 border border-rose-500/40',
                      },
                    ] as const
                  ).map((opt) => {
                    const active = myTouchlineDirectives.tempo === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={myLocked}
                        onClick={() =>
                          setMyTouchlineDirectives((prev) => ({
                            tempo: opt.id,
                            manMark: null,
                            focus: prev.focus ?? null,
                          }))
                        }
                        className={`min-h-9 rounded-md px-2 py-1 text-[11px] font-bold whitespace-nowrap transition-colors duration-150 ${
                          active
                            ? opt.activeCls
                            : 'border border-transparent text-slate-400 hover:text-slate-200'
                        } ${myLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                      >
                        <MpTempoLabel id={opt.id} label={opt.label} />
                      </button>
                    );
                  })}
                </div>
              </div>
              {/* v12.77 the opening focus (one at a time; the same chip again clears it) */}
              <div className="flex flex-col gap-1.5 rounded-md bg-canvas px-2.5 py-1.5 sm:flex-row sm:items-center">
                <span className="shrink-0 text-[11px] font-bold text-slate-400">시작 지시</span>
                <div className="grid w-full min-w-0 grid-cols-5 gap-1 sm:w-auto sm:flex-1" role="group" aria-label="경기 시작 지시">
                  {LIVE_FOCUS_UI.map((opt) => {
                    const active = myTouchlineDirectives.focus === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.title}
                        aria-pressed={active}
                        disabled={myLocked}
                        onClick={() =>
                          setMyTouchlineDirectives((prev) => ({
                            ...prev,
                            manMark: null,
                            focus: prev.focus === opt.id ? null : opt.id,
                          }))
                        }
                        className={`flex min-h-9 min-w-0 flex-col items-center justify-center gap-0.5 rounded-md border px-0.5 py-1 transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 ${
                          active
                            ? 'border-emerald-400/60 bg-emerald-500/10 text-emerald-200'
                            : 'border-line bg-panel text-slate-400 hover:border-line-strong hover:text-slate-200'
                        } ${myLocked ? '' : 'cursor-pointer'}`}
                      >
                        <LiveFocusGlyph focus={opt.id} dir={isHost ? 1 : -1} />
                        <span className="whitespace-nowrap text-[10.5px] font-bold leading-none">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2 text-xs">
                  <span
                    className={`inline-flex min-w-0 items-center gap-1.5 rounded-md border px-2.5 py-1 font-bold break-keep ${
                      oppLocked
                        ? 'border-emerald-500/40 bg-emerald-500/[0.07] text-emerald-300'
                        : 'border-line text-slate-400'
                    }`}
                  >
                    {oppLocked ? (
                      <Check className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-slate-500" />
                    )}
                    {oppRow.nickname}:{' '}
                    {oppLocked ? '전술 확정' : '전술 수정 중'}
                  </span>
                </div>

                {myLocked ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {!oppLocked && (
                      <button
                        type="button"
                        onClick={() => void handleCancelPreMatchBarrier()}
                        className="btn-ghost hover:border-amber-400/50 hover:text-amber-200 px-3.5 py-2.5 text-xs"
                      >
                        전술 수정
                      </button>
                    )}
                    <div className="inline-flex items-center gap-2 px-1 py-2.5 text-xs font-bold text-sky-200 whitespace-nowrap">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-300" />
                      {bothLocked ? '양 팀 라인업 공개 중' : '상대 전술을 기다리는 중'}
                    </div>
                  </div>
                ) : (
                  <button
                    id="mp-lock-prematch-btn"
                    type="button"
                    onClick={() =>
                      void submitMyBarrier('pre_match', preMatchKey, myTactic, [], {
                        tempo: myTouchlineDirectives.tempo,
                        manMark: null,
                        focus: myTouchlineDirectives.focus ?? null,
                      })
                    }
                    className="btn-primary gap-2 px-6 py-2.5 text-sm"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    전술 확정
                  </button>
                )}
              </div>
            </div>
          </MatchDayTacticsRoom>
        )}

        {bothLocked &&
          hostRow?.tactic_submission?.barrierKey === preMatchKey &&
          guestRow?.tactic_submission?.barrierKey === preMatchKey &&
          hostRow.lineup_payload &&
          guestRow.lineup_payload && (
            <PreKickoffRevealModal
              roomCode={room.code}
              matchNumber={matchNumber}
              isHost={isHost}
              hostRow={hostRow}
              guestRow={guestRow}
              hostSub={hostRow.tactic_submission}
              guestSub={guestRow.tactic_submission}
              hostTraitId={hostRow.lineup_payload.managerTraitId}
              guestTraitId={guestRow.lineup_payload.managerTraitId}
              myTouchlineDirectives={myTouchlineDirectives}
              onChangeMyTouchlineDirectives={setMyTouchlineDirectives}
              busy={busy}
              errorMsg={errorMsg}
              onToggleReady={(nextReady) =>
                void handleToggleRevealReady(nextReady, preMatchKey)
              }
              onHostKickoff={() => void handleHostKickoffMatch()}
              onInspectPlayer={(player, slotSubPosition) =>
                setInspected({ player, slotSubPosition })
              }
              onLeave={() => void handleLeaveRoom()}
            />
          )}

        {inspected && (
          <PlayerDetailModal
            player={inspected.player}
            slotSubPosition={inspected.slotSubPosition}
            managerTraitId={myManagerTraitId}
            ignoreSeasonCondition
            onClose={() => setInspected(null)}
          />
        )}
      </div>
    );
  }

  // 4) Synchronized 2D Live Broadcast
  if (liveOverride) {
    return (
      <div className="relative" data-sfx-scope="off">
        {(connectionStatus === 'reconnecting' || !opponentOnline || hostStalled || errorMsg) && (
          <div className="fixed top-2 left-1/2 z-[96] flex w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-col items-center gap-1">
            {connectionStatus === 'reconnecting' && (
              <div className="flex items-center gap-1.5 whitespace-nowrap rounded-md border border-rose-500/50 bg-canvas px-3.5 py-1 text-[11px] font-bold text-rose-200 shadow-lg">
                <WifiOff className="w-3.5 h-3.5 shrink-0" />내 연결 끊김 · 다시 연결 중
              </div>
            )}
            {(!opponentOnline || hostStalled) && oppRow && (
              <div className="flex items-center gap-1.5 whitespace-nowrap rounded-md border border-amber-400/50 bg-canvas px-3.5 py-1 text-[11px] font-bold text-amber-300 shadow-lg">
                <WifiOff className="w-3.5 h-3.5 shrink-0" />
                {opponentOnline ? (
                  `${oppRow.nickname} 응답 없음`
                ) : (
                  <>
                    {oppRow.nickname} 연결 끊김 ·{' '}
                    {absentBreakPhase ? '30초 뒤 기존 전술로 진행' : '재접속 대기 중'}
                  </>
                )}
                {!isHost && (
                  <TwoTapConfirmButton
                    onConfirm={() => void handleLeaveRoom()}
                    confirmLabel="한 번 더 눌러 나가기"
                    className="ml-1 min-h-9 rounded border px-2.5 text-[11px] font-bold cursor-pointer"
                    idleClassName="border-line text-slate-300"
                  >
                    나가기
                  </TwoTapConfirmButton>
                )}
              </div>
            )}
            {errorMsg && (
              <div className="flex items-center gap-1.5 rounded-md border border-rose-500/50 bg-canvas py-1 pl-3.5 pr-1 text-[11px] font-bold text-rose-200 shadow-lg break-keep">
                {errorMsg}
                <button
                  type="button"
                  onClick={() => setErrorMsg(null)}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded text-slate-400 hover:text-white cursor-pointer"
                  aria-label="오류 안내 닫기"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
        <LiveMatchBroadcast clubsById={clubsById} override={liveOverride} />
      </div>
    );
  }

  // 5) Post-Match Report & Rematch Hub
  const finalResult = matchState?.finalResult ?? null;
  if (finalResult && hostRow && guestRow && myRow && oppRow) {
    const myGoals = isHost ? finalResult.homeGoals : finalResult.awayGoals;
    const oppGoals = isHost ? finalResult.awayGoals : finalResult.homeGoals;
    const outcome = finalResult.extraTime?.penalties
      ? finalResult.extraTime.penalties.winnerTeamId === myTeamId
        ? 'WIN'
        : 'LOSS'
      : myGoals > oppGoals
        ? 'WIN'
        : myGoals < oppGoals
          ? 'LOSS'
          : 'DRAW';

    const currentMatchId = matchState?.matchId ?? 'mp-match-1';
    // v12.77 the host's rematch resets the room: it waits until the guest has opened his report too
    // (or has dropped out), so a guest still watching his broadcast is never cut off
    const rematchReady = oppResultAcked || !opponentOnline || rematchWaitExpiredId === currentMatchId;
    // The host still owes the server this result: no rematch until it is in
    const resultRecorded = matchState?.phase === 'finished';
    const resultUnsaved = isHost && Boolean(reportSavePending?.finished);
    const showPostMatchPopup = dismissedPostMatchPopupId !== currentMatchId;
    const shownSeries = resultRecorded ? seriesWins : nextMpSeriesWins(seriesWins, finalResult);
    const seriesSummaryText = formatMpSeries(shownSeries, hostRow.nickname, guestRow.nickname, isHost);

    return (
      <div className="mx-auto max-w-5xl px-3 py-4 sm:px-5 sm:py-6 space-y-4">
        {showPostMatchPopup && (
          <MpPostMatchManagerPopup
            matchId={currentMatchId}
            outcome={outcome}
            isHost={isHost}
            myRow={myRow}
            oppRow={oppRow}
            myGoals={myGoals}
            oppGoals={oppGoals}
            finalResult={finalResult}
            seriesSummaryText={seriesSummaryText}
            onClose={() => setDismissedPostMatchPopupId(currentMatchId)}
          />
        )}

        {/* Result Banner + Series Scoreboard */}
        <div
          className={`rounded-lg border bg-panel p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 ${
            outcome === 'WIN'
              ? 'border-emerald-500/40'
              : outcome === 'LOSS'
                ? 'border-rose-500/35'
                : 'border-amber-500/35'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="min-w-0 space-y-1">
              <div
                className={`hud-title text-base sm:text-lg ${
                  outcome === 'WIN'
                    ? ''
                    : outcome === 'LOSS'
                      ? 'hud-title--crimson'
                      : 'hud-title--gold'
                }`}
              >
                {outcome === 'WIN'
                  ? '1대1 대전 승리'
                  : outcome === 'LOSS'
                    ? '1대1 대전 패배'
                    : '무승부'}
              </div>
              <div className="pl-2.5 text-xs font-semibold text-slate-400 tabular-nums break-keep">
                {seriesSummaryText}
              </div>
            </div>
          </div>

          {/* Rematch Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDismissedPostMatchPopupId(null)}
              className="btn-ghost px-3 py-2.5 text-xs"
            >
              <MessageSquareQuote className="w-3.5 h-3.5 text-amber-300" />
              감독 한마디 다시 보기
            </button>
            {isHost ? (
              <>
                {!rematchReady && !resultUnsaved && (
                  <span className="inline-flex min-h-9 items-center gap-1.5 px-1 text-[11px] font-bold text-slate-400 whitespace-nowrap">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-500" />
                    {oppRow.nickname} 리포트 확인 중
                  </span>
                )}
                <button
                  id="mp-rematch-draft-btn"
                  type="button"
                  disabled={busy || !rematchReady || resultUnsaved}
                  onClick={handleNewDraftRematch}
                  className="btn-ghost border-amber-400/45 text-amber-200 hover:bg-amber-500/10 px-4 py-2.5 text-xs whitespace-nowrap disabled:opacity-50"
                >
                  <Dices className="w-3.5 h-3.5 text-amber-300" />
                  새로 드래프트
                </button>
                <button
                  id="mp-rematch-same-btn"
                  type="button"
                  disabled={busy || !rematchReady || resultUnsaved}
                  onClick={handleSameTeamRematch}
                  className="btn-primary px-4 py-2.5 text-xs whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  같은 팀으로 재대결
                </button>
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3.5 py-2.5 text-xs font-bold text-slate-400 whitespace-nowrap">
                <Crown className="w-3.5 h-3.5 text-amber-400" />
                {!opponentOnline
                  ? '방장 연결 끊김 · 재접속 대기'
                  : resultRecorded
                    ? '방장이 재대결을 고르는 중'
                    : oppResultAcked
                      ? '방장이 결과를 저장하는 중'
                      : '방장이 아직 경기를 보는 중'}
              </span>
            )}
            <TwoTapConfirmButton
              onConfirm={() => void handleLeaveRoom()}
              confirmLabel="한 번 더 눌러 나가기"
              className="btn-ghost px-3.5 py-2.5 text-xs whitespace-nowrap"
              idleClassName="text-slate-300 hover:border-rose-500/40 hover:text-rose-200"
            >
              <LogOut className="w-3.5 h-3.5" />
              방 나가기
            </TwoTapConfirmButton>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-md border border-rose-500/40 bg-rose-500/[0.07] px-3.5 py-2 text-xs font-bold text-rose-200 break-keep">
            {errorMsg}
          </div>
        )}

        {reportSaveFailing && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-400/40 bg-amber-500/10 px-3.5 py-2 text-xs font-bold text-amber-200"
          >
            <span className="inline-flex min-w-0 items-center gap-1.5 break-keep">
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              {resultUnsaved
                ? '결과를 저장하지 못했습니다. 다시 보내는 중입니다.'
                : '리포트를 연 것을 상대에게 알리지 못했습니다. 다시 보내는 중입니다.'}
            </span>
            <button
              id="mp-resend-result-btn"
              type="button"
              onClick={retryReportSave}
              className="btn-ghost min-h-9 shrink-0 border-amber-400/45 px-3 text-xs text-amber-200"
            >
              다시 보내기
            </button>
          </div>
        )}

        {/* Full Match Report */}
        <MatchReportPanel
          match={finalResult}
          clubsById={clubsById}
          myTeamId={myTeamId}
          onOpenDetail={setDetailMatch}
          onSelectPlayer={(pid) => {
            const p = allPlayerLookup.get(pid);
            if (p) setInspected({ player: p });
          }}
        />

        {detailMatch && (
          <MatchDetailModal
            match={detailMatch}
            clubsById={clubsById}
            myTeamId={myTeamId}
            onClose={() => setDetailMatch(null)}
            onSelectPlayer={(pid) => {
              const p = allPlayerLookup.get(pid);
              if (p) setInspected({ player: p });
            }}
          />
        )}

        {inspected && (
          <PlayerDetailModal
            player={inspected.player}
            slotSubPosition={inspected.slotSubPosition}
            ignoreSeasonCondition
            onClose={() => setInspected(null)}
          />
        )}
      </div>
    );
  }

  // v12.77 the other manager has left the room (his seat is gone): say so instead of a spinner
  if (room && myRow && !oppRow) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center justify-center gap-3 px-4 py-16 text-center">
        <LogOut className="h-6 w-6 text-amber-300" />
        <div className="text-sm font-bold text-slate-200">상대 감독이 방을 나갔습니다</div>
        <div className="text-xs text-slate-400 break-keep">이 방에서는 이어서 할 수 없습니다.</div>
        <button
          type="button"
          onClick={() => void handleLeaveRoom()}
          className="btn-primary px-5 py-2.5 text-xs"
        >
          로비로 돌아가기
        </button>
      </div>
    );
  }

  // Fallback transitional loading state
  return (
    <div>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-3 pt-4 sm:px-5">
        <span className={`text-xs font-bold break-keep ${errorMsg ? 'text-rose-200' : 'text-slate-400'}`}>
          {errorMsg ?? '방을 불러오는 중'}
        </span>
        <button
          type="button"
          onClick={handleLeaveRoom}
          className="btn-ghost min-h-9 px-3 text-xs text-slate-300 hover:text-white"
        >
          <LogOut className="w-3.5 h-3.5" />
          방 나가기
        </button>
      </div>
      <ScreenSkeleton shape="versus" />
    </div>
  );
}
