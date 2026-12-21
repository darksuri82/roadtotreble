import {
  ArrowDownRight,
  ArrowUpRight,
  Minus,
  Pause,
  Play,
  SkipForward,
  Square,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  evaluateBigMatchSpotlight,
  shouldBlockSkipForSpotlight,
} from '../../engine/bigMatchSpotlightEngine';
import {
  CUP_STAGE_LABELS,
  didUserWinCup,
  findUserCupMatch,
} from '../../engine/cupEngine';
import { USER_CLUB_ID } from '../../engine/matchEngine';
import { getUserRank } from '../../engine/standingsEngine';
import { getNextTransferWindowRound } from '../../engine/transferEngine';
import { useGame } from '../../store/GameContext';
import { InfoHelpButton } from '../common/InfoHelpButton';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import type { BigMatchSpotlightInfo } from '../../types/game';
import type { Club } from '../../types/league';
import {
  getDomesticCupTrophyVariant,
  PixelTrophySvg,
} from '../common/PixelTrophySvg';

export type FastSimMode = 'unified' | 'to_transfer' | 'to_season_end';

interface FastSimModalProps {
  mode: FastSimMode | null;
  clubsById: Record<string, Club>;
  onClose: () => void;
  /** Called when skip automatically pauses because a transfer window opened. */
  onPausedForTransfer?: () => void;
  /** Called when the user opts to open the Cup Match Preview before entering 2D simulation. */
  onOpenCupPreview?: () => void;
  /** v12.20.0: Called when batch skip halts right before a mandatory 2D Big Match Spotlight. */
  onStoppedForSpotlight?: (spotlight: BigMatchSpotlightInfo) => void;
  /** v12.77: story mode — the round-by-round skip stops on reaching a scenario big match (never forced 2D). */
  onStoppedForStoryBigMatch?: (opponentName: string) => void;
}

type FastSimSpeed = 'fast' | 'ultra';

const FAST_SIM_INTERVAL_MS: Record<FastSimSpeed, number> = {
  fast: 340,
  ultra: 180,
};

export function FastSimModal({
  mode,
  clubsById,
  onClose,
  onPausedForTransfer,
  onOpenCupPreview,
  onStoppedForSpotlight,
  onStoppedForStoryBigMatch,
}: FastSimModalProps) {
  if (!mode) return null;
  return (
    <FastSimModalInner
      key={mode}
      mode={mode}
      clubsById={clubsById}
      onClose={onClose}
      onPausedForTransfer={onPausedForTransfer}
      onOpenCupPreview={onOpenCupPreview}
      onStoppedForSpotlight={onStoppedForSpotlight}
      onStoppedForStoryBigMatch={onStoppedForStoryBigMatch}
    />
  );
}

function FastSimModalInner({
  mode,
  clubsById,
  onClose,
  onPausedForTransfer,
  onOpenCupPreview,
  onStoppedForSpotlight,
  onStoppedForStoryBigMatch,
}: {
  mode: FastSimMode;
  clubsById: Record<string, Club>;
  onClose: () => void;
  onPausedForTransfer?: () => void;
  onOpenCupPreview?: () => void;
  onStoppedForSpotlight?: (spotlight: BigMatchSpotlightInfo) => void;
  onStoppedForStoryBigMatch?: (opponentName: string) => void;
}) {
  const {
    state,
    activeBlockingModal,
    simulateSingleMatchInstant,
    simulateOneFastRound,
    simulateToNextTransfer,
    skipToSeasonEnd,
    setSkipAutoVariation,
  } = useGame();
  const suppressedByModal = activeBlockingModal !== null;
  useBodyScrollLock(!suppressedByModal);

  const season = state.season;
  const autoVariationOn = season?.skipAutoVariation !== false;

  const [paused, setPaused] = useState(false);
  // v12.68.0: the whole-season loop runs in one go, so paint a "processing" label first.
  const [instantBusy, setInstantBusy] = useState(false);
  const [speed, setSpeed] = useState<FastSimSpeed>('fast');

  const stopAtTransfer = mode !== 'to_season_end';

  // Snapshot initial round/rank once on modal open
  const [sessionSnap] = useState(() => {
    if (!season) {
      return { startRound: 0, startRank: 1, targetRound: 38, hasUpcomingTransfer: false };
    }
    const startRank = getUserRank(season.standings, USER_CLUB_ID);
    const nextTransfer = getNextTransferWindowRound(
      season.currentRound,
      season.transferWindows,
      season.transferMarket.completedWindows,
      season.totalRounds,
    );
    return {
      startRound: season.currentRound,
      startRank,
      hasUpcomingTransfer: stopAtTransfer && nextTransfer !== null,
      targetRound:
        stopAtTransfer && nextTransfer !== null
          ? nextTransfer
          : season.totalRounds,
    };
  });

  const currentRank = season
    ? getUserRank(season.standings, USER_CLUB_ID)
    : 1;

  // Detect pending Domestic Cup knockout match for user
  const pendingCupStage = season?.cup?.pendingStage ?? null;
  const pendingCupNode =
    season?.cup && pendingCupStage
      ? findUserCupMatch(season.cup, pendingCupStage, USER_CLUB_ID)
      : null;

  const uncelebratedCupWin = Boolean(
    season?.cup?.completed &&
      didUserWinCup(season.cup, USER_CLUB_ID) &&
      !season.cupChampionCelebrated,
  );

  const hasPendingFfpNotice = Boolean(
    season?.pendingFfpOpeningNotice &&
      season.budgetState &&
      season.budgetState.ffpTier >= 1,
  );
  const hasPendingStaffCoach = Boolean(
    season?.staffCoach?.pendingSelection &&
      season.staffCoach.offeredCoachIds.length > 0,
  );
  const hasPendingAwakening = Boolean(
    season?.pendingAwakeningAlerts && season.pendingAwakeningAlerts.length > 0,
  );
  const hasPendingPremonition = Boolean(
    season?.pendingPremonitionAlerts &&
      season.pendingPremonitionAlerts.length > 0,
  );
  const hasPendingAdaptation = Boolean(
    season?.tacticalAdaptation?.pendingAlert,
  );
  const hasPendingInjury = Boolean(
    season?.pendingInjuryAlerts && season.pendingInjuryAlerts.length > 0,
  );

  const hasPendingEvent = Boolean(
    season?.managerEvents?.activeEvent || season?.managerEvents?.lastResolution,
  );

  const hasLiveHalftime = Boolean(season?.liveHalftime);

  const blockedByPopup =
    suppressedByModal ||
    hasPendingFfpNotice ||
    hasPendingStaffCoach ||
    hasPendingAwakening ||
    hasPendingPremonition ||
    hasPendingAdaptation ||
    hasPendingInjury ||
    hasPendingEvent ||
    hasLiveHalftime;

  const reachedTransferOpen = Boolean(stopAtTransfer && season?.transferMarket.isOpen);

  const isTargetReached = useMemo(() => {
    if (!season) return true;
    if (state.phase === 'season_end') return true;
    if (season.currentRound >= season.totalRounds && !pendingCupNode) return true;
    if (reachedTransferOpen) return true;
    return false;
  }, [reachedTransferOpen, season, state.phase, pendingCupNode]);

  // v12.20.0: Detect whether the very next match (cup or league) is a mandatory Live 2D Big Match Spotlight
  const nextUpcomingSpotlight = useMemo<BigMatchSpotlightInfo | null>(() => {
    if (!season || state.storyMode || isTargetReached) return null;
    const userSquad = [...state.starters, ...state.bench];

    if (pendingCupNode && pendingCupStage) {
      const oppId =
        pendingCupNode.homeTeamId === USER_CLUB_ID
          ? pendingCupNode.awayTeamId
          : pendingCupNode.homeTeamId;
      const oppClub = clubsById[oppId];
      if (!oppClub) return null;
      return evaluateBigMatchSpotlight({
        season,
        dynasty: state.dynasty,
        userSquad,
        opponentClub: oppClub,
        opponentRoster: season.aiRosters[oppId] ?? [],
        competition: 'cup',
        round: season.currentRound,
        cupStage: pendingCupStage,
        isStoryMode: Boolean(state.storyMode),
      });
    }

    const nextRound = season.currentRound + 1;
    if (nextRound > season.totalRounds) return null;
    const nextFix = season.fixtures.find(
      (f) =>
        f.round === nextRound &&
        !f.played &&
        (f.homeTeamId === USER_CLUB_ID || f.awayTeamId === USER_CLUB_ID),
    );
    if (!nextFix) return null;
    const oppId =
      nextFix.homeTeamId === USER_CLUB_ID
        ? nextFix.awayTeamId
        : nextFix.homeTeamId;
    const oppClub = clubsById[oppId];
    if (!oppClub) return null;
    return evaluateBigMatchSpotlight({
      season,
      dynasty: state.dynasty,
      userSquad,
      opponentClub: oppClub,
      opponentRoster: season.aiRosters[oppId] ?? [],
      competition: 'league',
      round: nextRound,
      isStoryMode: Boolean(state.storyMode),
    });
  }, [
    season,
    state.storyMode,
    state.starters,
    state.bench,
    state.dynasty,
    isTargetReached,
    pendingCupNode,
    pendingCupStage,
    clubsById,
  ]);

  const isNextMatchMandatory2D = shouldBlockSkipForSpotlight(
    nextUpcomingSpotlight,
    { isStoryMode: Boolean(state.storyMode) },
  );

  // v12.77 story: arriving at a scenario big match stops the step loop (a skip started right in front of
  // one still plays through it, so the big match can always be skipped on purpose)
  const storyBigMatchStopName = useMemo<string | null>(() => {
    const story = state.storyMode;
    if (!season || !story || isTargetReached || pendingCupNode) return null;
    if (season.currentRound <= sessionSnap.startRound) return null;
    const nextRound = season.currentRound + 1;
    if (nextRound > season.totalRounds) return null;
    const nextFix = season.fixtures.find(
      (f) =>
        f.round === nextRound &&
        !f.played &&
        (f.homeTeamId === USER_CLUB_ID || f.awayTeamId === USER_CLUB_ID),
    );
    if (!nextFix) return null;
    const oppId = nextFix.homeTeamId === USER_CLUB_ID ? nextFix.awayTeamId : nextFix.homeTeamId;
    if (!story.bigMatchClubIds.includes(oppId)) return null;
    return clubsById[oppId]?.name ?? null;
  }, [season, state.storyMode, isTargetReached, pendingCupNode, sessionSnap.startRound, clubsById]);

  useEffect(() => {
    if (!storyBigMatchStopName || blockedByPopup) return;
    const t = window.setTimeout(() => {
      if (onStoppedForStoryBigMatch) onStoppedForStoryBigMatch(storyBigMatchStopName);
      else onClose();
    }, 0);
    return () => window.clearTimeout(t);
  }, [storyBigMatchStopName, blockedByPopup, onStoppedForStoryBigMatch, onClose]);

  // Immediately halt batch skip right before any mandatory Live 2D Big Match Spotlight
  useEffect(() => {
    if (!isNextMatchMandatory2D || !nextUpcomingSpotlight || blockedByPopup) {
      return;
    }
    const t = window.setTimeout(() => {
      if (onStoppedForSpotlight) {
        onStoppedForSpotlight(nextUpcomingSpotlight);
      } else {
        onClose();
      }
    }, 0);
    return () => window.clearTimeout(t);
  }, [
    isNextMatchMandatory2D,
    nextUpcomingSpotlight,
    blockedByPopup,
    onStoppedForSpotlight,
    onClose,
  ]);

  // Auto-handoff into Transfer Market once transfer window opens during unified skip (wait for any open interview/injury modal first)
  useEffect(() => {
    if (!reachedTransferOpen || !onPausedForTransfer || blockedByPopup) return;
    const t = window.setTimeout(() => {
      onPausedForTransfer();
    }, 650);
    return () => window.clearTimeout(t);
  }, [reachedTransferOpen, onPausedForTransfer, blockedByPopup]);

  // Step 1 round at a time with smooth animation interval, auto-pausing for Domestic Cup matches, mandatory 2D spotlights, trophy celebration, events, 2D modals, and user injuries
  useEffect(() => {
    if (
      !season ||
      paused ||
      isTargetReached ||
      isNextMatchMandatory2D ||
      Boolean(storyBigMatchStopName) ||
      Boolean(pendingCupNode) ||
      uncelebratedCupWin ||
      blockedByPopup
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      simulateOneFastRound(stopAtTransfer, true);
    }, FAST_SIM_INTERVAL_MS[speed]);

    return () => window.clearTimeout(timer);
  }, [
    stopAtTransfer,
    season,
    season?.currentRound,
    paused,
    speed,
    isTargetReached,
    isNextMatchMandatory2D,
    storyBigMatchStopName,
    pendingCupNode,
    uncelebratedCupWin,
    blockedByPopup,
    simulateOneFastRound,
  ]);

  if (!season || suppressedByModal) return null;

  const { startRound, startRank, targetRound, hasUpcomingTransfer } = sessionSnap;
  const rankDelta = startRank - currentRank; // positive => climbed up
  const totalSteps = Math.max(1, targetRound - startRound);
  const doneSteps = Math.max(0, season.currentRound - startRound);
  const progressPct = Math.min(100, Math.round((doneSteps / totalSteps) * 100));

  const sessionMatches = season.userMatchHistory
    .filter((m) => m.round > startRound)
    .reverse();

  let runWins = 0;
  let runDraws = 0;
  let runLosses = 0;
  for (const m of sessionMatches) {
    const isHome = m.homeTeamId === USER_CLUB_ID;
    const ug = isHome ? m.homeGoals : m.awayGoals;
    const og = isHome ? m.awayGoals : m.homeGoals;
    if (ug > og) runWins += 1;
    else if (ug === og) runDraws += 1;
    else runLosses += 1;
  }

  const userRow = season.standings.find((r) => r.teamId === USER_CLUB_ID);

  // Show Top 6 + User row (if outside top 6)
  const topStandings = season.standings.slice(0, 6);
  const userInTop6 = topStandings.some((r) => r.teamId === USER_CLUB_ID);

  const pendingCupOpponent = pendingCupNode
    ? clubsById[
        pendingCupNode.homeTeamId === USER_CLUB_ID
          ? pendingCupNode.awayTeamId
          : pendingCupNode.homeTeamId
      ]
    : null;

  const runInstantComplete = () => {
    if (blockedByPopup || isNextMatchMandatory2D) return;
    const remainingTransfer = stopAtTransfer
      ? getNextTransferWindowRound(
          season.currentRound,
          season.transferWindows,
          season.transferMarket.completedWindows,
          season.totalRounds,
        )
      : null;
    if (remainingTransfer !== null) {
      simulateToNextTransfer();
      return;
    }
    skipToSeasonEnd();
  };

  const handleInstantComplete = () => {
    if (instantBusy || blockedByPopup || isNextMatchMandatory2D) return;
    setInstantBusy(true);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        runInstantComplete();
        setInstantBusy(false);
      });
    });
  };

  const handlePlayCupLive = () => {
    if (onOpenCupPreview) {
      onOpenCupPreview();
    } else {
      onClose();
    }
  };

  const handleSkipCupAndContinue = () => {
    if (blockedByPopup || isNextMatchMandatory2D) return;
    simulateSingleMatchInstant();
  };

  const handleStopHere = () => {
    if (instantBusy) return;
    onClose();
  };

  const handleFinishAction = () => {
    if (reachedTransferOpen && onPausedForTransfer) {
      onPausedForTransfer();
      return;
    }
    onClose();
  };

  // v12.88 Escape stops the skip (same as 중단); once finished it acts like the finish button
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || instantBusy) return;
      e.preventDefault();
      if (isTargetReached && reachedTransferOpen && onPausedForTransfer) onPausedForTransfer();
      else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [instantBusy, isTargetReached, reachedTransferOpen, onPausedForTransfer, onClose]);

  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      <div className="modal-panel flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden">
        {/* Header */}
        <div className="modal-header shrink-0 flex-wrap">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 className="modal-title tabular-nums">
              {hasUpcomingTransfer
                ? `연속 스킵 (이적시장 ${targetRound}R 자동 정지)`
                : `연속 스킵 (${season.totalRounds}R까지)`}
            </h2>
            <span
              className={`hud-chip ${
                isTargetReached
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                  : blockedByPopup || pendingCupNode || paused
                    ? 'border-amber-500/40 bg-amber-500/12 text-amber-300'
                    : 'border-sky-400/40 bg-sky-500/12 text-sky-200'
              }`}
            >
              {hasPendingEvent
                ? '인터뷰 일시정지'
                : hasPendingInjury
                  ? '부상 알림 일시정지'
                  : reachedTransferOpen
                    ? '이적시장 자동 일시정지'
                    : isTargetReached
                      ? '도달 완료'
                      : pendingCupNode
                        ? '컵대회 일시정지'
                        : paused
                          ? '일시정지'
                          : '연속 스킵 중'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!isTargetReached && !pendingCupNode && (
              <>
                <div className="flex items-center rounded-lg border border-line bg-canvas p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSpeed('fast')}
                    className={`min-h-7 whitespace-nowrap rounded-md border px-2.5 py-1 font-bold cursor-pointer transition-colors duration-150 ${
                      speed === 'fast'
                        ? 'bg-hover text-white border-emerald-500/50'
                        : 'border-transparent text-slate-400 hover:text-white'
                    }`}
                  >
                    빠르게
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpeed('ultra')}
                    className={`min-h-7 whitespace-nowrap rounded-md border px-2.5 py-1 font-bold cursor-pointer transition-colors duration-150 ${
                      speed === 'ultra'
                        ? 'bg-hover text-white border-emerald-500/50'
                        : 'border-transparent text-slate-400 hover:text-white'
                    }`}
                  >
                    매우 빠르게
                  </button>
                </div>

                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoVariationOn}
                    onClick={() => setSkipAutoVariation(!autoVariationOn)}
                    className={`min-h-8 whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors duration-150 ${
                      autoVariationOn
                        ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-300'
                        : 'border-line bg-canvas text-slate-400 hover:text-white'
                    }`}
                  >
                    코치 변주 {autoVariationOn ? '켬' : '끔'}
                  </button>
                  <InfoHelpButton
                    title="코치 자동 변주"
                    size="xs"
                    guideTab="tactics"
                    items={[
                      '빠른 진행 · 즉시 결과로 넘기는 경기에서 기본 전술의 노출도가 주의 구간에 들어가면, 수석코치가 그 경기만 가장 덜 읽힌 전술로 바꿔 내보냅니다.',
                      '전술실에서 다음 경기 전술을 직접 고른 경기는 그대로 둡니다. 직접 보는 경기에는 적용되지 않습니다.',
                      '끄면 기본 전술을 그대로 반복하므로 상대 감독의 파훼가 쌓입니다.',
                    ]}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  className="btn-ghost min-h-8 px-3 text-xs"
                >
                  {paused ? (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      재개
                    </>
                  ) : (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      일시정지
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleInstantComplete}
                  disabled={blockedByPopup || instantBusy}
                  aria-busy={instantBusy}
                  className="btn-ghost min-h-8 border-emerald-500/40 px-3 text-xs text-emerald-300 hover:bg-emerald-500/10"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  {instantBusy ? '처리 중…' : '즉시 완료'}
                </button>

                {/* v12.88 stop here and go back to the hub (rounds already played stay played) */}
                <button
                  type="button"
                  onClick={handleStopHere}
                  disabled={instantBusy}
                  className="btn-ghost min-h-8 border-rose-500/35 px-3 text-xs text-rose-200 hover:bg-rose-500/10"
                >
                  <Square className="w-3 h-3" />
                  중단
                </button>
              </>
            )}
          </div>
        </div>

        {/* Domestic Cup Knockout Auto-Pause Prompt */}
        {pendingCupNode && pendingCupStage && season.cup && (
          <div className="mx-4 mt-4 shrink-0 rounded-lg border border-amber-400/40 bg-amber-950/25 p-3.5 sm:mx-5 sm:p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-amber-400/30 bg-amber-500/10">
                  <PixelTrophySvg
                    variant={getDomesticCupTrophyVariant(season.leagueId)}
                    size={40}
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-amber-300">
                    🏆 자국 컵대회 토너먼트 도달
                  </div>
                  <p className="mt-0.5 break-keep text-sm font-bold text-white">
                    {season.cup.meta.koreanName} {CUP_STAGE_LABELS[pendingCupStage]} (vs{' '}
                    <span className="text-amber-200">
                      {pendingCupOpponent?.name ?? '상대팀'}
                    </span>
                    ) 경기가 다가왔습니다. 직접 지휘하시겠습니까?
                  </p>
                  <p className="mt-0.5 break-keep text-[11px] text-slate-400">
                    단판 토너먼트 경기입니다. 동점 시 연장전 및 승부차기가 진행됩니다.
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePlayCupLive}
                  className="btn-primary px-4 py-2.5 text-xs"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  프리뷰 후 2D 지휘
                </button>
                <button
                  type="button"
                  onClick={handleSkipCupAndContinue}
                  className="btn-ghost px-4 py-2.5 text-xs"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  이 경기 스킵하고 계속
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5 space-y-4">
          {/* Progress Bar + Live Rank Strip */}
          <div className="rounded-lg border border-line bg-canvas p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-display whitespace-nowrap text-lg font-bold text-white">
                  ROUND {season.currentRound} / {season.totalRounds}
                </span>
                <span className="text-slate-500">
                  (목표: {targetRound}R · {doneSteps}/{totalSteps}경기)
                </span>
              </div>
              <span className="font-display text-sm font-bold text-emerald-400">
                {progressPct}%
              </span>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-hover">
              <div
                className="h-full rounded-full bg-emerald-500 transition-[width] duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="grid grid-cols-3 divide-x divide-line border-t border-line pt-3 tabular-nums">
              <div className="flex flex-wrap items-center justify-between gap-x-1 pr-2 sm:pr-3">
                <div>
                  <div className="whitespace-nowrap text-[10px] text-slate-500">현재 순위</div>
                  <div className="font-display whitespace-nowrap text-base sm:text-xl font-bold text-white">
                    {currentRank}위
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[11px] sm:text-xs font-bold ${
                    rankDelta > 0
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : rankDelta < 0
                        ? 'bg-rose-500/15 text-rose-300'
                        : 'text-slate-500'
                  }`}
                >
                  {rankDelta > 0 ? (
                    <>
                      <ArrowUpRight className="w-3.5 h-3.5" />+{rankDelta}
                    </>
                  ) : rankDelta < 0 ? (
                    <>
                      <ArrowDownRight className="w-3.5 h-3.5" />
                      {rankDelta}
                    </>
                  ) : (
                    <>
                      <Minus className="w-3 h-3" />0
                    </>
                  )}
                </span>
              </div>

              <div className="px-2 sm:px-3">
                <div className="whitespace-nowrap text-[10px] text-slate-500">승점 / 득실</div>
                <div className="font-display whitespace-nowrap text-base sm:text-xl font-bold text-emerald-300">
                  {userRow?.points ?? 0}점{' '}
                  <span className="text-xs text-slate-400">
                    ({(userRow?.goalDifference ?? 0) >= 0 ? '+' : ''}
                    {userRow?.goalDifference ?? 0})
                  </span>
                </div>
              </div>

              <div className="pl-2 sm:pl-3">
                <div className="whitespace-nowrap text-[10px] text-slate-500">구간 전적</div>
                <div className="font-display whitespace-nowrap text-sm sm:text-xl font-bold leading-6 sm:leading-7 text-white">
                  <span className="text-emerald-300">{runWins}승</span>{' '}
                  <span className="text-slate-300">{runDraws}무</span>{' '}
                  <span className="text-rose-300">{runLosses}패</span>
                </div>
              </div>
            </div>
          </div>

          {/* 2-Column Live Feed & Live Top Standings */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            {/* Match Results Feed */}
            <div className="md:col-span-7 rounded-lg border border-line bg-canvas p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="hud-title text-[13px]">
                  라운드별 경기 결과
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {sessionMatches.length}경기 완료
                </span>
              </div>

              <div className="max-h-64 space-y-1.5 overflow-y-auto overscroll-contain touch-pan-y pr-1">
                {sessionMatches.length === 0 ? (
                  <p className="empty-state">
                    시뮬레이션 준비 중...
                  </p>
                ) : (
                  sessionMatches.map((m, idx) => {
                    const isHome = m.homeTeamId === USER_CLUB_ID;
                    const opp =
                      clubsById[isHome ? m.awayTeamId : m.homeTeamId];
                    const ug = isHome ? m.homeGoals : m.awayGoals;
                    const og = isHome ? m.awayGoals : m.homeGoals;
                    const resTag = ug > og ? 'W' : ug < og ? 'L' : 'D';
                    const resCls =
                      resTag === 'W'
                        ? 'bg-emerald-500 text-slate-950'
                        : resTag === 'L'
                          ? 'bg-rose-500 text-white'
                          : 'bg-slate-600 text-white';

                    return (
                      <div
                        key={m.fixtureId}
                        className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs tabular-nums transition-colors duration-150 ${
                          idx === 0
                            ? 'border-emerald-500/40 bg-emerald-500/10'
                            : 'border-transparent bg-raised'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-7 shrink-0 font-display text-[11px] font-bold text-slate-500">
                            {m.round}R
                          </span>
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-black ${resCls}`}
                          >
                            {resTag}
                          </span>
                          <span className="truncate font-semibold text-slate-200">
                            {isHome ? 'vs' : '@'} {opp?.name ?? '상대'}
                          </span>
                        </div>
                        <span className="font-display text-sm font-bold text-white shrink-0">
                          {ug} - {og}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Live Top Standings */}
            <div className="md:col-span-5 rounded-lg border border-line bg-canvas p-3.5 space-y-2">
              <div className="hud-title hud-title--gold text-[13px]">
                실시간 상위권 순위표
              </div>

              <div className="space-y-1 text-xs tabular-nums">
                {topStandings.map((row, idx) => (
                  <div
                    key={row.teamId}
                    className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 ${
                      row.isUser
                        ? 'border-emerald-500/40 bg-emerald-500/12 font-bold text-emerald-200'
                        : 'border-transparent bg-raised text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-4 text-center font-display font-bold ${
                          idx < 4 ? 'text-emerald-400' : 'text-slate-500'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: row.primaryColor }}
                      />
                      <span className="truncate">{row.teamName}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] text-slate-400">
                        {row.goalDifference >= 0 ? '+' : ''}
                        {row.goalDifference}
                      </span>
                      <span className="font-display text-sm font-bold text-white">
                        {row.points}
                      </span>
                    </div>
                  </div>
                ))}

                {!userInTop6 && userRow && (
                  <>
                    <div className="py-0.5 text-center text-[10px] text-slate-600">
                      ···
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-md border border-emerald-500/40 bg-emerald-500/12 px-2.5 py-2 font-bold text-emerald-200">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 text-center font-display font-bold text-emerald-300">
                          {currentRank}
                        </span>
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: userRow.primaryColor }}
                        />
                        <span className="truncate">{userRow.teamName}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] text-emerald-200/80">
                          {userRow.goalDifference >= 0 ? '+' : ''}
                          {userRow.goalDifference}
                        </span>
                        <span className="font-display text-sm font-bold text-white">
                          {userRow.points}
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {isTargetReached && (
          <div className="modal-footer shrink-0">
            <button
              type="button"
              onClick={handleFinishAction}
              className="btn-primary w-full px-5 py-2.5 text-sm sm:w-auto"
            >
              {season.transferMarket.isOpen
                ? '이적시장 입장 →'
                : '확인 및 계속 →'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
