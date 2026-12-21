import {
  ArrowDownRight,
  ArrowUpRight,
  Minus,
  Pause,
  Play,
  SkipForward,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { USER_CLUB_ID } from '../../engine/matchEngine';
import { getUserRank } from '../../engine/standingsEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape } from '../../hooks/useTabSwipeAndKeys';
import { useGame } from '../../store/GameContext';
import type { Club, MatchResult } from '../../types/league';

type FastSimSpeed = 'fast' | 'ultra';

const FAST_SIM_INTERVAL_MS: Record<FastSimSpeed, number> = {
  fast: 380,
  ultra: 190,
};

interface UclLeaguePhaseFastSimModalProps {
  open: boolean;
  clubsById: Record<string, Club>;
  onSelectMatch?: (match: MatchResult) => void;
  onFinishAndOpenStandings: () => void;
  onClose: () => void;
}

export function UclLeaguePhaseFastSimModal({
  open,
  clubsById,
  onSelectMatch,
  onFinishAndOpenStandings,
  onClose,
}: UclLeaguePhaseFastSimModalProps) {
  if (!open) return null;
  return (
    <UclLeaguePhaseFastSimModalInner
      clubsById={clubsById}
      onSelectMatch={onSelectMatch}
      onFinishAndOpenStandings={onFinishAndOpenStandings}
      onClose={onClose}
    />
  );
}

function UclLeaguePhaseFastSimModalInner({
  clubsById,
  onSelectMatch,
  onFinishAndOpenStandings,
  onClose,
}: {
  clubsById: Record<string, Club>;
  onSelectMatch?: (match: MatchResult) => void;
  onFinishAndOpenStandings: () => void;
  onClose: () => void;
}) {
  const {
    state,
    activeBlockingModal,
    simulateSingleMatchInstant,
    simulateUclLeaguePhaseToEnd,
  } = useGame();
  const suppressedByModal = activeBlockingModal !== null;
  useBodyScrollLock(!suppressedByModal);

  const season = state.season;
  const ucl = season?.ucl ?? null;

  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<FastSimSpeed>('fast');
  useModalEscape(onClose, !suppressedByModal);

  // Snapshot initial round and rank when fast-sim modal opens
  const [sessionSnap] = useState(() => {
    if (!ucl) {
      return { startRound: 0, startRank: 1, startHistoryLen: 0 };
    }
    const startRank = getUserRank(ucl.standings, USER_CLUB_ID);
    return {
      startRound: ucl.leaguePhaseRound,
      startRank,
      startHistoryLen: season?.userUclMatchHistory.length ?? 0,
    };
  });

  const currentRound = ucl?.leaguePhaseRound ?? 8;
  const currentRank = ucl
    ? (ucl.userLeaguePhaseRank ?? getUserRank(ucl.standings, USER_CLUB_ID))
    : 1;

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
  const isTransferOpen = Boolean(season?.transferMarket.isOpen);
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
    isTransferOpen ||
    hasLiveHalftime;

  const isTargetReached =
    !ucl || ucl.stage !== 'league_phase' || ucl.leaguePhaseRound >= 8;

  // Step 1 round at a time with smooth animation interval, auto-pausing for interviews, injuries, transfers, or 2D live modals
  useEffect(() => {
    if (!ucl || paused || isTargetReached || blockedByPopup) {
      return;
    }

    const timer = window.setTimeout(() => {
      simulateSingleMatchInstant({ deferManagerEvents: true });
    }, FAST_SIM_INTERVAL_MS[speed]);

    return () => window.clearTimeout(timer);
  }, [
    ucl,
    ucl?.leaguePhaseRound,
    paused,
    speed,
    isTargetReached,
    blockedByPopup,
    simulateSingleMatchInstant,
  ]);

  if (!season || !ucl || suppressedByModal) return null;

  const { startRound, startRank, startHistoryLen } = sessionSnap;
  const rankDelta = startRank - currentRank;
  const totalSteps = Math.max(1, 8 - startRound);
  const doneSteps = Math.max(0, Math.min(8, currentRound) - startRound);
  const progressPct = isTargetReached
    ? 100
    : Math.min(100, Math.round((doneSteps / totalSteps) * 100));

  const sessionMatches = season.userUclMatchHistory
    .slice(startHistoryLen)
    .filter((m) => m.round <= 8)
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

  const userRow = ucl.standings.find((r) => r.teamId === USER_CLUB_ID);
  const topStandings = ucl.standings.slice(0, 8);
  const userInTop8 = topStandings.some((r) => r.teamId === USER_CLUB_ID);

  const zoneLabel =
    currentRank <= 8
      ? { text: '16강 직행권', cls: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35' }
      : currentRank <= 24
        ? { text: '플레이오프권', cls: 'text-amber-300 bg-amber-500/15 border-amber-500/35' }
        : { text: '탈락권', cls: 'text-rose-300 bg-rose-500/10 border-rose-500/40' };

  const handleInstantComplete = () => {
    if (blockedByPopup) return;
    simulateUclLeaguePhaseToEnd();
  };

  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      <div className="modal-panel flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden">
        {/* Header */}
        <div className="modal-header shrink-0 flex-wrap gap-y-2 border-b-sky-500/30 bg-ucl sm:px-5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 className="modal-title modal-title--sky">
              UCL 스위스 리그 페이즈(8R) 고속 진행
            </h2>
            <span
              className={`hud-chip ${
                isTargetReached
                  ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
                  : blockedByPopup || paused
                    ? 'border-amber-400/35 bg-amber-500/12 text-amber-200'
                    : 'border-sky-400/35 bg-sky-500/12 text-sky-200'
              }`}
            >
              {isTargetReached
                ? '8R 완료'
                : hasPendingEvent
                  ? '인터뷰 일시정지'
                  : hasPendingInjury
                    ? '부상 알림 일시정지'
                    : paused
                      ? '일시정지'
                      : '고속 진행 중'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!isTargetReached && (
              <>
                <div className="flex items-center rounded-md border border-line p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSpeed('fast')}
                    className={`min-h-7 whitespace-nowrap rounded px-2.5 py-1 font-bold cursor-pointer transition-colors duration-150 ${
                      speed === 'fast'
                        ? 'bg-sky-500/15 text-sky-100'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    빠르게
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpeed('ultra')}
                    className={`min-h-7 whitespace-nowrap rounded px-2.5 py-1 font-bold cursor-pointer transition-colors duration-150 ${
                      speed === 'ultra'
                        ? 'bg-sky-500/15 text-sky-100'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    매우 빠르게
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  className="btn-ghost min-h-8 px-3 py-1.5 text-xs"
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
                  disabled={blockedByPopup}
                  className="btn-ghost min-h-8 border-sky-400/40 px-3 py-1.5 text-xs text-sky-200 hover:bg-sky-500/10"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  즉시 완료
                </button>
              </>
            )}

            {isTargetReached && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onFinishAndOpenStandings}
                  className="btn-ghost min-h-8 border-emerald-500/40 px-3 py-1.5 text-xs text-emerald-200 hover:bg-emerald-500/10"
                >
                  36팀 순위표 보기 →
                </button>
              </div>
            )}
            {/* v12.88 a way out while it runs: closing stops the run where it is (played rounds stay) */}
            <button
              type="button"
              onClick={() => {
                setPaused(true);
                onClose();
              }}
              aria-label="닫기"
              title={isTargetReached ? '닫기' : '진행 멈추고 닫기'}
              className="modal-close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5 space-y-4">
          {/* Progress Bar + Live Rank Strip */}
          <div className="rounded-lg border border-line bg-canvas p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-lg font-bold text-white whitespace-nowrap">
                  리그 페이즈 {Math.min(8, currentRound)}/8R
                </span>
                <span
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${zoneLabel.cls}`}
                >
                  {zoneLabel.text}
                </span>
              </div>
              <span className="font-display text-sm font-bold text-sky-400">
                {progressPct}%
              </span>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-hover">
              <div
                className="h-full rounded-full bg-sky-400 transition-[width] duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="grid grid-cols-3 divide-x divide-line border-t border-line pt-3 tabular-nums">
              <div className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 pr-2 sm:pr-3">
                <div className="min-w-0">
                  <div className="text-[10px] text-slate-500 whitespace-nowrap">현재 순위 (36팀)</div>
                  <div className="font-display text-base sm:text-xl font-bold text-white whitespace-nowrap">
                    {currentRank}위
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-xs font-bold ${
                    rankDelta > 0
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : rankDelta < 0
                        ? 'bg-rose-500/15 text-rose-300'
                        : 'bg-slate-400/7 text-slate-400'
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

              <div className="min-w-0 px-2 sm:px-3">
                <div className="text-[10px] text-slate-500 whitespace-nowrap">승점 / 득실</div>
                <div className="font-display text-base sm:text-xl font-bold text-sky-300 whitespace-nowrap">
                  {userRow?.points ?? 0}점{' '}
                  <span className="text-xs text-slate-400">
                    ({(userRow?.goalDifference ?? 0) >= 0 ? '+' : ''}
                    {userRow?.goalDifference ?? 0})
                  </span>
                </div>
              </div>

              <div className="min-w-0 pl-2 sm:pl-3">
                <div className="text-[10px] text-slate-500 whitespace-nowrap">구간 전적</div>
                <div className="font-display text-base sm:text-xl font-bold text-white whitespace-nowrap">
                  <span className="text-emerald-300">{runWins}승</span>{' '}
                  <span className="text-slate-300">{runDraws}무</span>{' '}
                  <span className="text-rose-300">{runLosses}패</span>
                </div>
              </div>
            </div>
          </div>

          {/* 2-Column Live Feed & Live Top 8 Standings */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            {/* Match Results Feed */}
            <div className="md:col-span-7 rounded-lg border border-line bg-canvas p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="hud-title hud-title--sky">
                  라운드별 경기 결과
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {sessionMatches.length}경기 완료
                </span>
              </div>

              <div className="divide-y divide-line">
                {sessionMatches.length === 0 ? (
                  <div className="empty-state border-0 py-8">
                    <span>시뮬레이션 준비 중...</span>
                    <span className="skeleton-line w-40" />
                    <span className="skeleton-line w-28" />
                  </div>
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
                      <button
                        type="button"
                        key={m.fixtureId}
                        onClick={() => {
                          if (!isTargetReached) return;
                          onSelectMatch?.(m);
                        }}
                        disabled={!isTargetReached || !onSelectMatch}
                        className={`flex w-full items-center justify-between gap-2 px-2 py-2 text-left text-xs tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 ${
                          isTargetReached && onSelectMatch
                            ? 'cursor-pointer hover:bg-hover'
                            : 'cursor-default'
                        } ${
                          idx === 0
                            ? 'bg-sky-500/10'
                            : ''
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
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Live Top 8 Direct R16 Standings + User Row */}
            <div className="md:col-span-5 rounded-lg border border-line bg-canvas p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="hud-title hud-title--gold min-w-0">
                  실시간 16강 직행권 (TOP 8)
                </span>
                <button
                  type="button"
                  disabled={!isTargetReached}
                  onClick={onFinishAndOpenStandings}
                  className="shrink-0 text-[11px] font-bold text-sky-400 hover:text-sky-200 disabled:opacity-40 disabled:pointer-events-none cursor-pointer whitespace-nowrap"
                >
                  36팀 순위표 보기 →
                </button>
              </div>

              <div className="divide-y divide-line text-xs tabular-nums">
                {topStandings.map((row, idx) => (
                  <div
                    key={row.teamId}
                    className={`flex items-center justify-between gap-2 border-l-2 border-l-emerald-400 px-2.5 py-1.5 ${
                      row.isUser
                        ? 'bg-emerald-500/15 font-bold text-emerald-100'
                        : 'text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-4 text-center font-display font-bold text-emerald-400">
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

                {!userInTop8 && userRow && (
                  <>
                    <div className="py-0.5 text-center text-[10px] text-slate-600">
                      ···
                    </div>
                    <div
                      className={`flex items-center justify-between gap-2 border-l-2 bg-emerald-500/15 px-2.5 py-2 font-bold text-emerald-100 ${
                        currentRank <= 24 ? 'border-l-amber-400' : 'border-l-rose-500/70'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-5 text-center font-display font-bold ${
                            currentRank <= 24 ? 'text-amber-300' : 'text-rose-400'
                          }`}
                        >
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

        {/* Footer when complete */}
        {isTargetReached && (
          <div className="modal-footer shrink-0 flex-wrap justify-between sm:px-5">
            <span className="text-xs text-slate-400 break-keep">
              스위스 리그 페이즈 8라운드가 모두 종료되었습니다.
            </span>
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="btn-ghost px-3.5 py-2 text-xs"
              >
                닫기
              </button>
              <button
                id="ucl-fastsim-open-standings-btn"
                type="button"
                onClick={onFinishAndOpenStandings}
                className="btn-primary px-4 py-2 text-xs"
              >
                36팀 순위표 보기 →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
