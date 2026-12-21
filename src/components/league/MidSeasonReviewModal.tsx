import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  Coins,
  Dumbbell,
  Flame,
  GraduationCap,
  Newspaper,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { getLeagueById } from '../../engine/dataLoader';
import {
  buildMidSeasonReviewAnalytics,
  type MidSeasonGrade,
} from '../../engine/midSeasonAnalytics';
import { ensureSeasonOddsHistories } from '../../engine/oddsEngine';
import {
  filterFirstHalfAcademyEvents,
  filterFirstHalfYouthMatchEvents,
} from '../../engine/youthAcademyEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import {
  useModalEscape,
  useTabSwipeAndKeys,
} from '../../hooks/useTabSwipeAndKeys';
import type { GameState, StaffCoachId, TeamRatings } from '../../types/game';
import type { TacticId } from '../../types/league';
import type { Player } from '../../types/player';
import {
  formatDecimal1,
  formatDecimal2,
  formatOddsMultiplier,
  formatOddsPct,
} from '../../utils/numberFormat';
import { JerseySvg } from '../common/JerseySvg';
import { LiveOddsGraphPanel } from '../common/LiveOddsGraphPanel';
import { PixelYouthPortraitSvg } from '../common/PixelYouthPortraitSvg';
import {
  StaffCoachCardGrid,
  StaffCoachRulesHelp,
  StaffCoachSkipButton,
  useStaffCoachChoice,
} from '../common/StaffCoachHireModal';
import { josaOf } from '../../utils/josa';

type MidSeasonTabId = 'report' | 'odds' | 'league' | 'winter';

const MID_SEASON_TABS: readonly MidSeasonTabId[] = [
  'report',
  'odds',
  'league',
  'winter',
];

const TAB_META: Array<{ id: MidSeasonTabId; label: string; shortLabel: string }> = [
  { id: 'report', label: '총평 · 팀 리포트', shortLabel: '총평·리포트' },
  { id: 'odds', label: '배당 타임라인', shortLabel: '배당 추이' },
  { id: 'league', label: '리그 판도 · 화제', shortLabel: '리그·화제' },
  { id: 'winter', label: '겨울 시장 프리뷰', shortLabel: '겨울 프리뷰' },
];

const GRADE_STYLE: Record<
  MidSeasonGrade,
  { badge: string; accent: string; border: string }
> = {
  S: {
    badge: 'border-amber-400/60 bg-amber-500/20 text-amber-200',
    accent: 'text-amber-200',
    border: 'border-amber-400/35',
  },
  A: {
    badge: 'border-emerald-400/55 bg-emerald-500/18 text-emerald-200',
    accent: 'text-emerald-200',
    border: 'border-emerald-400/35',
  },
  B: {
    badge: 'border-sky-400/50 bg-sky-500/16 text-sky-200',
    accent: 'text-sky-200',
    border: 'border-sky-400/35',
  },
  C: {
    badge: 'border-orange-400/45 bg-orange-500/15 text-orange-200',
    accent: 'text-orange-200',
    border: 'border-orange-400/35',
  },
  D: {
    badge: 'border-rose-400/50 bg-rose-500/18 text-rose-200',
    accent: 'text-rose-200',
    border: 'border-rose-400/35',
  },
};

export interface MidSeasonStaffCoachStep {
  offeredCoachIds: StaffCoachId[];
  activeTactic: TacticId;
  onHire: (coachId: StaffCoachId) => void;
  onSkip: () => void;
}

export interface MidSeasonReviewModalProps {
  state: GameState;
  ratings: TeamRatings;
  onProceed: () => void;
  /** v12.88: the halfway coach pick is the last step of this modal (one popup fewer at 19R/17R) */
  staffCoach?: MidSeasonStaffCoachStep | null;
}

export function MidSeasonReviewModal({
  state,
  ratings,
  onProceed,
  staffCoach = null,
}: MidSeasonReviewModalProps) {
  useBodyScrollLock(true);
  const [step, setStep] = useState<'review' | 'coach'>('review');
  const isCoachStep = step === 'coach' && staffCoach !== null;
  const coachChoice = useStaffCoachChoice(
    (coachId) => {
      staffCoach?.onHire(coachId);
      onProceed();
    },
    () => {
      staffCoach?.onSkip();
      onProceed();
    },
  );
  // Close/Escape/back on the review moves on to the coach pick (a required choice, as in the standalone modal)
  const closeReview = staffCoach ? () => setStep('coach') : onProceed;
  useModalEscape(closeReview, !isCoachStep);

  const [activeTab, setActiveTab] = useState<MidSeasonTabId>('report');
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const swipeHandlers = useTabSwipeAndKeys({
    tabs: MID_SEASON_TABS,
    activeTab,
    onChangeTab: setActiveTab,
    enabled: !isCoachStep,
    isModal: true,
    containerRef: bodyRef,
  });

  const season = state.season;
  const league = season ? getLeagueById(season.leagueId) : null;

  const { titleOddsHistory, mvpOddsHistory } = useMemo(() => {
    if (!season) {
      return { titleOddsHistory: [], mvpOddsHistory: [] };
    }
    return ensureSeasonOddsHistories({
      season,
      userStarters: state.starters,
      userBench: state.bench,
    });
  }, [season, state.starters, state.bench]);

  const analytics = useMemo(
    () =>
      buildMidSeasonReviewAnalytics({
        state,
        ratings,
        titleOddsHistory,
      }),
    [state, ratings, titleOddsHistory],
  );

  const squadPlayers = useMemo(
    () =>
      [...state.starters, ...state.bench].filter(
        (p): p is Player => p !== null,
      ),
    [state.starters, state.bench],
  );

  if (!season || !analytics) return null;

  const gradeMeta = GRADE_STYLE[analytics.grade];
  const clubPrimaryColor = state.userClub.primaryColor || '#10b981';
  const clubSecondaryColor = state.userClub.secondaryColor || '#f8fafc';

  const focusedIds = season.focusedDevelopmentPlayerIds ?? [];
  const focusedPlayers = focusedIds
    .map((id) => squadPlayers.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p));

  const currentSeasonNumber = season.seasonNumber ?? 1;
  const midseasonAcademyEvents = filterFirstHalfAcademyEvents(
    season.academyGrowthEvents,
    currentSeasonNumber,
  );
  const firstHalfMatchYouthEvents = filterFirstHalfYouthMatchEvents(
    season.youthMatchGrowthEvents,
    currentSeasonNumber,
    season.totalRounds,
  );
  const academyYouth = season.academyYouth ?? [];

  const winterCashM = season.budgetState?.transferCashM ?? 0;
  const openingGrantM = season.budgetState?.openingGrantM ?? 0;
  const draftCarryM = season.budgetState?.draftBudgetCarryover ?? 0;
  const inSeasonRevM = season.budgetState?.inSeasonMatchRevenueM ?? 0;
  const ffpTier = season.budgetState?.ffpTier ?? 0;
  const winterHints =
    season.upcomingTransferHints?.windowType === 'winter'
      ? season.upcomingTransferHints
      : null;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[86] flex items-center justify-center p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="midseason-review-modal-title"
    >
      <div className="modal-panel modal-panel--gold flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden break-keep">
        {/* Broadcast Special Header */}
        <div className="modal-header sm:px-5 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <JerseySvg
              primaryColor={clubPrimaryColor}
              secondaryColor={clubSecondaryColor}
              pattern={state.userClub.pattern}
              label={state.userClub.shortName}
              size={40}
            />
            <div className="min-w-0">
              <h2
                id="midseason-review-modal-title"
                className="modal-title modal-title--gold text-sm sm:text-base truncate"
              >
                {isCoachStep ? '후반기 수석 코치 선임' : '전반기 중간결산'}
                <span className="max-sm:hidden">
                  {isCoachStep ? '' : ' 스페셜'} · {season.currentRound}R 반환점
                </span>
              </h2>
              <p className="mt-0.5 pl-2.5 text-[11px] text-slate-400 truncate tabular-nums">
                {league?.koreanName ?? '유럽 리그'} 시즌 {season.seasonNumber ?? 1} ·{' '}
                {state.userClub.name} ({analytics.userRank}위 · 승점 {analytics.points})
              </p>
            </div>
          </div>

          <span
            className={`shrink-0 rounded-md border px-2.5 py-1 font-display text-lg font-black leading-none tabular-nums whitespace-nowrap ${gradeMeta.badge}`}
          >
            등급 {analytics.grade}
          </span>
          {!isCoachStep && (
            <button
              type="button"
              onClick={closeReview}
              aria-label="닫기"
              className="modal-close shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* 4-Tab Broadcast Navigation Bar */}
        <div
          className={`shrink-0 border-b border-line bg-canvas/70 px-3 sm:px-5 py-2 ${
            isCoachStep ? 'hidden' : ''
          }`}
        >
          <div
            role="tablist"
            aria-label="전반기 중간결산 탭"
            className="grid grid-cols-4 gap-1 rounded-lg border border-line bg-panel p-1"
          >
            {TAB_META.map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(t.id)}
                  className={`min-w-0 rounded-md px-1.5 sm:px-3 py-2 text-[10.5px] sm:text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-hover text-white shadow-[inset_0_-2px_0_var(--color-amber-400)]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className="sm:hidden truncate block">{t.shortLabel}</span>
                  <span className="hidden sm:inline truncate">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Tab Body (Swipe + Arrow Keys Enabled) */}
        <div
          ref={bodyRef}
          {...swipeHandlers}
          className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-3.5 sm:p-5 space-y-4"
        >
          {isCoachStep && staffCoach && (
            <div className="pop-rise space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="hud-title hud-title--gold text-xs sm:text-sm">
                  후반기를 함께할 수석 코치 1명
                </h3>
                <StaffCoachRulesHelp />
              </div>
              <StaffCoachCardGrid
                offeredCoachIds={staffCoach.offeredCoachIds}
                activeTactic={staffCoach.activeTactic}
                armedChoice={coachChoice.armedChoice}
                onPress={coachChoice.pressCoach}
              />
            </div>
          )}
          {/* ========================================================= */}
          {/* TAB 1: 전반기 총평 & 팀 리포트                              */}
          {/* ========================================================= */}
          {!isCoachStep && activeTab === 'report' && (
            <div className="space-y-4">
              {/* 1A. Standings Summary & Manager Review */}
              <div className={`rounded-lg border ${gradeMeta.border} bg-canvas p-3.5 sm:p-4 space-y-3`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
                    <span className="text-xs sm:text-sm font-black text-white">
                      전반기 성적표 &amp; 감독 총평
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-bold tabular-nums">
                    <span className="text-slate-400 whitespace-nowrap">
                      경기당 승점 {formatDecimal2(analytics.ppg)}
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-black whitespace-nowrap ${
                        analytics.boardStatus === 'exceeding'
                          ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                          : analytics.boardStatus === 'on_track'
                            ? 'border-sky-400/45 bg-sky-500/15 text-sky-200'
                            : 'border-rose-400/45 bg-rose-500/15 text-rose-200'
                      }`}
                    >
                      {analytics.boardStatus === 'exceeding'
                        ? '기대 이상'
                        : analytics.boardStatus === 'on_track'
                          ? '목표 순항'
                          : '목표 하회'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center tabular-nums">
                  <div className="rounded-md border border-line bg-panel px-2.5 py-2.5">
                    <div className="text-[10px] font-bold text-slate-400">전반기 순위</div>
                    <div className="mt-0.5 font-display text-xl font-black text-white">
                      {analytics.userRank}위
                      <span className="ml-1 text-[10px] font-semibold text-slate-500">
                        /{analytics.leagueSize}
                      </span>
                    </div>
                  </div>
                  <div className="rounded-md border border-line bg-panel px-2.5 py-2.5">
                    <div className="text-[10px] font-bold text-slate-400">승점</div>
                    <div className="mt-0.5 font-display text-xl font-black text-emerald-300">
                      {analytics.points}pt
                    </div>
                  </div>
                  <div className="rounded-md border border-line bg-panel px-2.5 py-2.5">
                    <div className="text-[10px] font-bold text-slate-400">전적 (승/무/패)</div>
                    <div className="mt-0.5 font-display text-base sm:text-lg font-black text-white">
                      {analytics.won}승 {analytics.drawn}무 {analytics.lost}패
                    </div>
                  </div>
                  <div className="rounded-md border border-line bg-panel px-2.5 py-2.5">
                    <div className="text-[10px] font-bold text-slate-400">득실 (득/실)</div>
                    <div
                      className={`mt-0.5 font-display text-base sm:text-lg font-black ${
                        analytics.goalDiff > 0
                          ? 'text-emerald-300'
                          : analytics.goalDiff < 0
                            ? 'text-rose-300'
                            : 'text-slate-200'
                      }`}
                    >
                      {analytics.goalDiff > 0 ? `+${analytics.goalDiff}` : analytics.goalDiff}{' '}
                      <span className="text-[10.5px] font-semibold text-slate-400">
                        ({analytics.goalsFor}/{analytics.goalsAgainst})
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-md border border-line bg-panel/80 px-3 py-2.5 space-y-1">
                  <div className={`text-xs font-bold ${gradeMeta.accent}`}>
                    {analytics.managerComment}
                  </div>
                  <div className="text-[10.5px] text-slate-400 tabular-nums">
                    구단주 기대치: <strong className="text-slate-200">{analytics.boardTargetLabel}</strong> ·{' '}
                    {analytics.boardStatusText}
                  </div>
                </div>
              </div>

              {/* 1B. First-Half Team Metrics Board */}
              <div className="rounded-lg border border-line bg-canvas p-3.5 sm:p-4 space-y-3">
                <h3 className="hud-title text-xs sm:text-[13px]">전반기 팀 지표 보드</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs tabular-nums">
                  {/* Goals / Conceded per game */}
                  <div className="rounded-md border border-line bg-panel p-2.5 space-y-1">
                    <div className="text-[10px] font-bold text-slate-400">경기당 득점 / 실점</div>
                    <div className="flex items-baseline gap-2">
                      <span className="font-display text-lg font-black text-emerald-300">
                        {formatDecimal2(analytics.goalsPerMatch)}
                      </span>
                      <span className="text-[10px] text-slate-500">득점</span>
                      <span className="text-slate-600">/</span>
                      <span className="font-display text-lg font-black text-rose-300">
                        {formatDecimal2(analytics.concededPerMatch)}
                      </span>
                      <span className="text-[10px] text-slate-500">실점</span>
                    </div>
                  </div>

                  {/* Home vs Away */}
                  <div className="rounded-md border border-line bg-panel p-2.5 space-y-1">
                    <div className="text-[10px] font-bold text-slate-400">홈 vs 원정 성적</div>
                    <div className="text-[11px] font-bold text-slate-200 space-y-0.5">
                      <div className="flex justify-between gap-2">
                        <span className="text-emerald-300">홈</span>
                        <span>
                          {analytics.homeRecord.won}승 {analytics.homeRecord.drawn}무{' '}
                          {analytics.homeRecord.lost}패 ({analytics.homeRecord.points}pt)
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-sky-300">원정</span>
                        <span>
                          {analytics.awayRecord.won}승 {analytics.awayRecord.drawn}무{' '}
                          {analytics.awayRecord.lost}패 ({analytics.awayRecord.points}pt)
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Recent 5 Form */}
                  <div className="rounded-md border border-line bg-panel p-2.5 space-y-1.5">
                    <div className="text-[10px] font-bold text-slate-400">최근 5경기 흐름</div>
                    <div className="flex items-center gap-1">
                      {analytics.recentForm.length > 0 ? (
                        analytics.recentForm.map((res, idx) => (
                          <span
                            key={`f-${idx}`}
                            className={`flex h-6 w-6 items-center justify-center rounded text-[10.5px] font-black ${
                              res === 'W'
                                ? 'bg-emerald-500 text-slate-950'
                                : res === 'D'
                                  ? 'bg-slate-600 text-white'
                                  : 'bg-rose-500 text-white'
                            }`}
                          >
                            {res}
                          </span>
                        ))
                      ) : (
                        <span className="text-[11px] text-slate-500">집계 중</span>
                      )}
                    </div>
                  </div>

                  {/* Streaks & Clean Sheets */}
                  <div className="rounded-md border border-line bg-panel p-2.5 space-y-1">
                    <div className="text-[10px] font-bold text-slate-400">전반기 최장 기록</div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-bold text-slate-200">
                      <span>
                        최장 연승 <strong className="text-amber-300">{analytics.longestWinStreak}</strong>
                      </span>
                      <span>
                        최장 무패 <strong className="text-emerald-300">{analytics.longestUnbeaten}</strong>
                      </span>
                      <span>
                        클린시트 <strong className="text-sky-300">{analytics.cleanSheets}회</strong>
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 1C. First-Half Team Mini-Awards (4 Cards incl. Youth Spotlight with PixelYouthPortraitSvg) */}
              <div className="rounded-lg border border-line bg-canvas p-3.5 sm:p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-amber-300 shrink-0" />
                    <h3 className="text-xs sm:text-[13px] font-black text-white">
                      전반기 팀 내 미니 어워드 · 4개 부문
                    </h3>
                  </div>
                  <span className="text-[10px] text-slate-500 whitespace-nowrap">
                    전반기 리그 기록 기준
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 tabular-nums">
                  {/* Award 1: Team MVP */}
                  <div className="rounded-md border border-amber-400/35 bg-panel p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-1 text-[10px] font-extrabold text-amber-300">
                      <span>전반기 팀 MVP</span>
                      <Flame className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    {analytics.teamAwards.mvp ? (
                      <>
                        <div className="text-sm font-black text-white truncate">
                          {analytics.teamAwards.mvp.playerName}
                        </div>
                        <div className="text-[11px] font-bold text-amber-200">
                          평점 {formatDecimal2(analytics.teamAwards.mvp.avgRating)}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {analytics.teamAwards.mvp.appearances}경기 ·{' '}
                          {analytics.teamAwards.mvp.goals}골 {analytics.teamAwards.mvp.assists}도움 · MOM{' '}
                          {analytics.teamAwards.mvp.momCount}
                        </div>
                      </>
                    ) : (
                      <div className="text-xs text-slate-500">기록 집계 중</div>
                    )}
                  </div>

                  {/* Award 2: Top Scorer */}
                  <div className="rounded-md border border-emerald-400/35 bg-panel p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-1 text-[10px] font-extrabold text-emerald-300">
                      <span>팀 득점왕</span>
                      <Target className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    {analytics.teamAwards.topScorer ? (
                      <>
                        <div className="text-sm font-black text-white truncate">
                          {analytics.teamAwards.topScorer.playerName}
                        </div>
                        <div className="text-[11px] font-bold text-emerald-200">
                          {analytics.teamAwards.topScorer.goals}득점
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {analytics.teamAwards.topScorer.appearances}경기 ·{' '}
                          {analytics.teamAwards.topScorer.assists}도움 · 평점{' '}
                          {formatDecimal2(analytics.teamAwards.topScorer.avgRating)}
                        </div>
                      </>
                    ) : (
                      <div className="text-xs text-slate-500">기록 집계 중</div>
                    )}
                  </div>

                  {/* Award 3: Top Assister */}
                  <div className="rounded-md border border-sky-400/35 bg-panel p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-1 text-[10px] font-extrabold text-sky-300">
                      <span>팀 도움왕</span>
                      <Zap className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    {analytics.teamAwards.topAssister ? (
                      <>
                        <div className="text-sm font-black text-white truncate">
                          {analytics.teamAwards.topAssister.playerName}
                        </div>
                        <div className="text-[11px] font-bold text-sky-200">
                          {analytics.teamAwards.topAssister.assists}도움
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {analytics.teamAwards.topAssister.appearances}경기 ·{' '}
                          {analytics.teamAwards.topAssister.goals}득점 · 평점{' '}
                          {formatDecimal2(analytics.teamAwards.topAssister.avgRating)}
                        </div>
                      </>
                    ) : (
                      <div className="text-xs text-slate-500">기록 집계 중</div>
                    )}
                  </div>

                  {/* Award 4: Spotlight Youth (PixelYouthPortraitSvg!) */}
                  <div
                    className={`rounded-md border p-3 space-y-1.5 ${
                      analytics.teamAwards.spotlightYouth?.isBreakthrough
                        ? 'border-amber-400/55 bg-amber-500/[0.08]'
                        : 'border-emerald-400/35 bg-panel'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px] font-extrabold text-emerald-300">
                      <span>최고 성장 · 주목 유스</span>
                      <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    {analytics.teamAwards.spotlightYouth ? (
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="shrink-0 overflow-hidden rounded border border-line-strong bg-[#070d18] p-0.5">
                          <PixelYouthPortraitSvg
                            playerId={analytics.teamAwards.spotlightYouth.playerId}
                            nationalityCode={analytics.teamAwards.spotlightYouth.nationalityCode}
                            position={analytics.teamAwards.spotlightYouth.position}
                            clubPrimaryColor={clubPrimaryColor}
                            clubSecondaryColor={clubSecondaryColor}
                            isBreakthrough={analytics.teamAwards.spotlightYouth.isBreakthrough}
                            size={48}
                            className="rounded-[2px]"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-black text-white truncate">
                            {analytics.teamAwards.spotlightYouth.playerName}
                          </div>
                          <div className="text-[10px] font-bold text-amber-300 truncate">
                            OVR {analytics.teamAwards.spotlightYouth.ovr} ·{' '}
                            {analytics.teamAwards.spotlightYouth.badgeLabel}
                          </div>
                          <div className="text-[9.5px] text-slate-400 truncate">
                            {analytics.teamAwards.spotlightYouth.subtitle}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-slate-500">아카데미 유망주 확인 중</div>
                    )}
                  </div>
                </div>
              </div>

              {/* 1D. Compact Training Ground & Mid-Season Academy Growth Strip */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="rounded-lg border border-line bg-canvas p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-200">
                      <Dumbbell className="w-3.5 h-3.5 text-emerald-400" />
                      집중 육성 훈련장 ({focusedPlayers.length}/2)
                    </span>
                    <span className="text-[10px] text-slate-500">후반기 각성 가속</span>
                  </div>
                  {focusedPlayers.length === 0 ? (
                    <p className="text-[11px] text-slate-500">
                      훈련장 지정 선수 없음 — 스쿼드 관리에서 최대 2명 집중 육성 가능.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {focusedPlayers.map((p) => (
                        <span
                          key={p.id}
                          className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/[0.08] px-2 py-0.5 text-[11px] font-bold text-emerald-200 tabular-nums"
                        >
                          <span>{p.name}</span>
                          <span className="text-slate-400">OVR {p.ovr}</span>
                          {p.isHomegrownYouth && (
                            <span className="text-[9.5px] text-amber-300">성골 +30%</span>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-lg border border-line bg-canvas p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-200">
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      아카데미 반환점 성장 보고 ({academyYouth.length}/3명 대기)
                    </span>
                    <span className="text-[10px] text-slate-500">€0 상시 콜업</span>
                  </div>
                  {midseasonAcademyEvents.length > 0 ||
                  firstHalfMatchYouthEvents.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 tabular-nums">
                      {firstHalfMatchYouthEvents.slice(0, 3).map((ev) => (
                        <span
                          key={`match-${ev.playerId}-${ev.round}-${ev.newOvr}`}
                          className="inline-flex items-center gap-1 rounded border border-emerald-400/45 bg-emerald-500/12 px-2 py-0.5 text-[10.5px] font-bold text-emerald-100"
                        >
                          <span className="text-[9.5px] text-emerald-300">
                            실전 {ev.round}R
                          </span>
                          <span>{ev.playerName}</span>
                          <span className="font-mono text-emerald-300">
                            {ev.oldOvr}→{ev.newOvr} (+{ev.ovrDelta})
                          </span>
                        </span>
                      ))}
                      {midseasonAcademyEvents.slice(0, 3).map((ev) => (
                        <span
                          key={ev.id}
                          className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10.5px] font-bold ${
                            ev.isBreakthrough
                              ? 'border-amber-400/55 bg-amber-500/15 text-amber-200'
                              : 'border-line bg-panel text-slate-200'
                          }`}
                        >
                          <span>{ev.playerName}</span>
                          <span className="font-mono text-emerald-300">
                            {ev.oldOvr}→{ev.newOvr} (+{ev.ovrDelta})
                          </span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      {academyYouth.length > 0
                        ? `대기 유망주 ${academyYouth.length}명이 아카데미에서 정상 성장 중입니다.`
                        : '대기 중인 유망주가 모두 1군으로 콜업되었습니다.'}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 2: 실시간 배당 타임라인 (LiveOddsGraphPanel 풀사이즈)     */}
          {/* ========================================================= */}
          {!isCoachStep && activeTab === 'odds' && (
            <div className="space-y-3.5">
              {/* Opening -> Halfway Odds Highlight Banner */}
              {analytics.oddsShift && (
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs tabular-nums ${
                    analytics.oddsShift.direction === 'up'
                      ? 'border-emerald-400/45 bg-emerald-500/[0.09] text-emerald-100'
                      : analytics.oddsShift.direction === 'down'
                        ? 'border-rose-400/40 bg-rose-500/[0.08] text-rose-100'
                        : 'border-line bg-canvas text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {analytics.oddsShift.direction === 'down' ? (
                      <TrendingDown className="w-4 h-4 text-rose-300 shrink-0" />
                    ) : (
                      <TrendingUp className="w-4 h-4 text-emerald-300 shrink-0" />
                    )}
                    <span className="font-extrabold">{analytics.oddsShift.headline}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-bold shrink-0">
                    <span className="text-slate-400">
                      개막 {formatOddsMultiplier(analytics.oddsShift.openOdds)} (
                      {formatOddsPct(analytics.oddsShift.openProbPct)})
                    </span>
                    <span className="text-slate-500">→</span>
                    <span className="text-white">
                      현재 {formatOddsMultiplier(analytics.oddsShift.currentOdds)} (
                      {formatOddsPct(analytics.oddsShift.currentProbPct)})
                    </span>
                  </div>
                </div>
              )}

              <div className="rounded-lg border border-line bg-panel/70 p-3.5 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="hud-title hud-title--gold text-xs sm:text-sm">
                    전반기 실시간 배당 타임라인 (0R 개막 → {season.currentRound}R 반환점)
                  </h3>
                  <span className="text-[10.5px] text-slate-400 whitespace-nowrap">
                    라운드 포인트를 누르거나 슬라이더로 당시 순위·기록 복기
                  </span>
                </div>
                <LiveOddsGraphPanel
                  titleHistory={titleOddsHistory}
                  mvpHistory={mvpOddsHistory}
                  totalRounds={season.totalRounds}
                  currentRound={season.currentRound}
                  userClubName={state.userClub.name}
                  compact={false}
                  isModal
                  disableKeyAndSwipe
                />
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 3: 리그 전체 판도 & 흥미 토픽                            */}
          {/* ========================================================= */}
          {!isCoachStep && activeTab === 'league' && (
            <div className="space-y-4">
              {/* 3A. Title Race / Top 4 Cutline / Relegation Battle */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 tabular-nums">
                {/* Title Race */}
                <div className="rounded-lg border border-amber-400/35 bg-canvas p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-black text-amber-300">선두권 우승 경쟁</span>
                    <span className="text-[10px] font-bold text-slate-400 whitespace-nowrap">
                      1·2위 차 {analytics.leagueLandscape.gap1To2}점
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold text-slate-200">
                    {analytics.leagueLandscape.titleSummary}
                  </p>
                  <div className="space-y-1 pt-1 border-t border-line text-[11px]">
                    {analytics.leagueLandscape.titleTop3.map((item) => (
                      <div
                        key={item.row.teamId}
                        className={`flex items-center justify-between gap-2 rounded px-2 py-1 ${
                          item.row.isUser ? 'bg-emerald-500/12 font-black text-white' : 'bg-panel text-slate-300'
                        }`}
                      >
                        <span className="truncate">
                          <span className="mr-1.5 text-slate-500">{item.rank}.</span>
                          {item.clubName}
                        </span>
                        <span className="font-mono font-bold text-amber-200 shrink-0">
                          {item.row.points}pt
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* UCL Top 4 Cutline */}
                <div className="rounded-lg border border-sky-400/35 bg-canvas p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-black text-sky-300">UCL(TOP 4) 컷라인</span>
                    <span className="text-[10px] font-bold text-slate-400 whitespace-nowrap">
                      4·5위 차 {analytics.leagueLandscape.uclCutlineGap}점
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold text-slate-200">
                    {analytics.userRank <= 4
                      ? `우리 팀 TOP 4 안정권 (4위 대비 ${analytics.leagueLandscape.userGapToTop4 >= 0 ? `+${analytics.leagueLandscape.userGapToTop4}` : analytics.leagueLandscape.userGapToTop4}점)`
                      : `우리 팀 4위권까지 승점 ${Math.abs(analytics.leagueLandscape.userGapToTop4)}점 추격 중`}
                  </p>
                  <div className="space-y-1 pt-1 border-t border-line text-[11px]">
                    {analytics.leagueLandscape.uclCutlineRank4 && (
                      <div className="flex items-center justify-between gap-2 rounded bg-panel px-2 py-1 text-slate-200">
                        <span className="truncate">
                          <span className="mr-1.5 text-sky-300 font-bold">4위</span>
                          {analytics.leagueLandscape.uclCutlineRank4.clubName}
                        </span>
                        <span className="font-mono font-bold text-sky-200 shrink-0">
                          {analytics.leagueLandscape.uclCutlineRank4.row.points}pt
                        </span>
                      </div>
                    )}
                    {analytics.leagueLandscape.uclCutlineRank5 && (
                      <div className="flex items-center justify-between gap-2 rounded bg-panel px-2 py-1 text-slate-400">
                        <span className="truncate">
                          <span className="mr-1.5 text-slate-500 font-bold">5위</span>
                          {analytics.leagueLandscape.uclCutlineRank5.clubName}
                        </span>
                        <span className="font-mono font-bold text-slate-300 shrink-0">
                          {analytics.leagueLandscape.uclCutlineRank5.row.points}pt
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Relegation Battle */}
                <div className="rounded-lg border border-rose-400/35 bg-canvas p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-black text-rose-300">강등권 혼전</span>
                    <span className="text-[10px] font-bold text-slate-400 whitespace-nowrap">
                      잔류 경계 {analytics.leagueLandscape.relegationGap}점 차
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold text-slate-200">
                    {analytics.leagueLandscape.relegationSafeRow &&
                    analytics.leagueLandscape.relegationTopRow
                      ? `${analytics.leagueLandscape.relegationSafeRow.rank}위(${analytics.leagueLandscape.relegationSafeRow.row.points}pt)와 ${analytics.leagueLandscape.relegationTopRow.rank}위(${analytics.leagueLandscape.relegationTopRow.row.points}pt) 생존 경쟁`
                      : '하위권 잔류 경쟁 진행 중'}
                  </p>
                  <div className="space-y-1 pt-1 border-t border-line text-[11px]">
                    {analytics.leagueLandscape.relegationZoneRows.slice(0, 3).map((item) => (
                      <div
                        key={item.row.teamId}
                        className={`flex items-center justify-between gap-2 rounded px-2 py-1 ${
                          item.row.isUser ? 'bg-rose-500/20 font-black text-white' : 'bg-panel text-slate-300'
                        }`}
                      >
                        <span className="truncate">
                          <span className="mr-1.5 text-rose-400">{item.rank}.</span>
                          {item.clubName}
                        </span>
                        <span className="font-mono font-bold text-rose-200 shrink-0">
                          {item.row.points}pt
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 3B. League Individual Title Races TOP 3 */}
              <div className="rounded-lg border border-line bg-canvas p-3.5 sm:p-4 space-y-3">
                <h3 className="hud-title hud-title--gold text-xs sm:text-[13px]">
                  리그 개인 타이틀 레이스 TOP 3
                </h3>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 tabular-nums">
                  {[
                    {
                      title: '득점왕 경쟁',
                      list: analytics.leagueLeaders.topScorers,
                      fmt: (s: (typeof analytics.leagueLeaders.topScorers)[number]) =>
                        `${s.goals}골`,
                      accent: 'text-emerald-300',
                    },
                    {
                      title: '도움왕 경쟁',
                      list: analytics.leagueLeaders.topAssisters,
                      fmt: (s: (typeof analytics.leagueLeaders.topAssisters)[number]) =>
                        `${s.assists}도움`,
                      accent: 'text-sky-300',
                    },
                    {
                      title: '평점 1위 경쟁',
                      list: analytics.leagueLeaders.topRatings,
                      fmt: (s: (typeof analytics.leagueLeaders.topRatings)[number]) =>
                        formatDecimal2(s.avgRating),
                      accent: 'text-amber-300',
                    },
                  ].map((col) => (
                    <div
                      key={col.title}
                      className="rounded-md border border-line bg-panel p-2.5 space-y-1.5"
                    >
                      <div className={`text-[11px] font-black ${col.accent}`}>
                        {col.title}
                      </div>
                      <div className="space-y-1">
                        {col.list.map((s, idx) => (
                          <div
                            key={`${col.title}-${s.playerId}`}
                            className={`flex items-center justify-between gap-2 rounded px-2 py-1 text-[11px] ${
                              s.isUserTeam
                                ? 'border border-emerald-400/40 bg-emerald-500/12 font-black text-white'
                                : 'bg-canvas text-slate-300'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-[10px] font-bold text-slate-500 w-3.5 shrink-0">
                                {idx + 1}.
                              </span>
                              <span className="truncate">{s.playerName}</span>
                              <span className="text-[9.5px] text-slate-500 shrink-0">
                                ({s.teamShortName})
                              </span>
                              {s.isUserTeam && (
                                <span className="rounded bg-emerald-500/25 px-1 py-px text-[8px] font-black text-emerald-200 shrink-0">
                                  MY
                                </span>
                              )}
                            </div>
                            <span className={`font-mono font-black shrink-0 ${col.accent}`}>
                              {col.fmt(s)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 3C. 3 Auto-Generated Hot Topic Story Cards */}
              <div className="rounded-lg border border-line bg-canvas p-3.5 sm:p-4 space-y-3">
                <div className="flex items-center gap-1.5">
                  <Newspaper className="w-4 h-4 text-amber-300 shrink-0" />
                  <h3 className="text-xs sm:text-[13px] font-black text-white">
                    전반기 화제의 스토리 3선
                  </h3>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 tabular-nums">
                  {/* Story 1: Biggest Overachiever */}
                  <div className="rounded-md border border-emerald-400/35 bg-panel p-3 space-y-1.5">
                    <div className="text-[10px] font-black text-emerald-300">
                      STORY 01 · 전반기 최대 이변의 팀
                    </div>
                    {analytics.hotStories.biggestOverachiever ? (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-black text-white truncate">
                            {analytics.hotStories.biggestOverachiever.clubName}
                          </span>
                          <span className="rounded border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-black text-emerald-200 whitespace-nowrap">
                            {analytics.hotStories.biggestOverachiever.actualRank}위
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          {analytics.hotStories.biggestOverachiever.summary}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-slate-500">데이터 집계 중</p>
                    )}
                  </div>

                  {/* Story 2: Biggest Underachiever Big Club */}
                  <div className="rounded-md border border-rose-400/35 bg-panel p-3 space-y-1.5">
                    <div className="text-[10px] font-black text-rose-300">
                      STORY 02 · 충격의 부진 빅클럽
                    </div>
                    {analytics.hotStories.biggestUnderachiever ? (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-black text-white truncate">
                            {analytics.hotStories.biggestUnderachiever.clubName}
                          </span>
                          <span className="rounded border border-rose-400/40 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-black text-rose-200 whitespace-nowrap">
                            {analytics.hotStories.biggestUnderachiever.actualRank}위
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          {analytics.hotStories.biggestUnderachiever.summary}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-slate-500">데이터 집계 중</p>
                    )}
                  </div>

                  {/* Story 3: Signature Match */}
                  <div className="rounded-md border border-amber-400/35 bg-panel p-3 space-y-1.5">
                    <div className="text-[10px] font-black text-amber-300">
                      STORY 03 · {analytics.hotStories.signatureMatch?.tag ?? '전반기 최고의 경기'}
                    </div>
                    {analytics.hotStories.signatureMatch ? (
                      <>
                        <div className="text-sm font-black text-white truncate">
                          {analytics.hotStories.signatureMatch.headline}
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          주요 득점: <strong className="text-amber-200">{analytics.hotStories.signatureMatch.scorersText}</strong>
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-slate-500">전반기 경기 기록 집계 중</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 4: 겨울 이적시장 전략 프리뷰                              */}
          {/* ========================================================= */}
          {!isCoachStep && activeTab === 'winter' && (
            <div className="space-y-4">
              {/* 4A. Winter Budget & First-Half Revenue Summary */}
              <div className="rounded-lg border border-emerald-500/35 bg-canvas p-3.5 sm:p-4 space-y-3 tabular-nums">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Coins className="w-4 h-4 text-emerald-400 shrink-0" />
                    <h3 className="text-xs sm:text-sm font-black text-white">
                      겨울 이적시장 예산 &amp; 재정 현황
                    </h3>
                  </div>
                  <span
                    className={`rounded border px-2 py-0.5 text-[10px] font-black whitespace-nowrap ${
                      ffpTier === 0
                        ? 'border-emerald-400/40 bg-emerald-500/12 text-emerald-200'
                        : ffpTier === 1
                          ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                          : 'border-rose-400/50 bg-rose-500/15 text-rose-200'
                    }`}
                  >
                    {ffpTier === 0
                      ? 'FFP 정상 (영입 4건 · 임대 2건)'
                      : ffpTier === 1
                        ? 'FFP 1단계 (영입 2건 제한)'
                        : 'FFP 2단계 (현금 영입 제한 · 임대 1건)'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  <div className="rounded-md border border-emerald-400/35 bg-panel px-2.5 py-2.5">
                    <div className="text-[10px] font-bold text-slate-400">가용 겨울 예산</div>
                    <div className="mt-0.5 font-display text-xl font-black text-emerald-300">
                      €{winterCashM}M
                    </div>
                  </div>
                  <div className="rounded-md border border-line bg-panel px-2.5 py-2.5">
                    <div className="text-[10px] font-bold text-slate-400">전반기 경기 수익</div>
                    <div className="mt-0.5 font-display text-lg font-black text-sky-300">
                      +€{inSeasonRevM}M
                    </div>
                  </div>
                  <div className="rounded-md border border-line bg-panel px-2.5 py-2.5">
                    <div className="text-[10px] font-bold text-slate-400">개막 기본+이월</div>
                    <div className="mt-0.5 font-display text-lg font-black text-slate-200">
                      €{openingGrantM + draftCarryM}M
                    </div>
                  </div>
                  <div className="rounded-md border border-line bg-panel px-2.5 py-2.5">
                    <div className="text-[10px] font-bold text-slate-400">현재 스쿼드</div>
                    <div className="mt-0.5 font-display text-lg font-black text-white">
                      {squadPlayers.length}명
                    </div>
                  </div>
                </div>
              </div>

              {/* 4B. Squad Position Weakness Diagnostics */}
              <div className="rounded-lg border border-line bg-canvas p-3.5 sm:p-4 space-y-3 tabular-nums">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-sky-300 shrink-0" />
                    <h3 className="text-xs sm:text-[13px] font-black text-white">
                      스쿼드 포지션별 전력 진단
                    </h3>
                  </div>
                  {analytics.winterStrategy.priorityPosition && (
                    <span className="rounded border border-amber-400/45 bg-amber-500/12 px-2 py-0.5 text-[10px] font-black text-amber-200 whitespace-nowrap">
                      보강 최우선 추천: {analytics.winterStrategy.priorityPosition.label}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                  {analytics.winterStrategy.positionDiagnostics.map((pos) => (
                    <div
                      key={pos.position}
                      className={`rounded-md border p-2.5 space-y-1 ${
                        pos.status === 'weak'
                          ? 'border-rose-400/45 bg-rose-500/[0.07]'
                          : pos.status === 'strong'
                            ? 'border-emerald-400/35 bg-emerald-500/[0.06]'
                            : 'border-line bg-panel'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[10.5px] font-extrabold">
                        <span className="text-slate-200">{pos.label}</span>
                        <span
                          className={
                            pos.status === 'weak'
                              ? 'text-rose-300'
                              : pos.status === 'strong'
                                ? 'text-emerald-300'
                                : 'text-slate-400'
                          }
                        >
                          {pos.status === 'weak'
                            ? '보강 필요'
                            : pos.status === 'strong'
                              ? '최상'
                              : '안정'}
                        </span>
                      </div>
                      <div className="font-display text-lg font-black text-white">
                        평균 {formatDecimal1(pos.avgStarterOvr)}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        선발 {pos.starterCount} · 총 {pos.totalCount}명
                        {pos.weakestStarterName
                          ? ` · 최저 ${pos.weakestStarterName}(${pos.weakestStarterOvr})`
                          : ''}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 4C. Rumor Briefing Cards (Bargains, Big-Club Mega Offer, FA Drama Fallout Teaser) */}
              <div className="rounded-lg border border-amber-400/35 bg-canvas p-3.5 sm:p-4 space-y-3">
                <div className="flex items-center gap-1.5">
                  <Newspaper className="w-4 h-4 text-amber-300 shrink-0" />
                  <h3 className="text-xs sm:text-[13px] font-black text-white">
                    겨울 이적시장 · FA 떡밥 스카우트 브리핑
                  </h3>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 text-[11px]">
                  {/* Briefing 1: Bargain Dissatisfied Stars */}
                  <div className="rounded-md border border-amber-400/30 bg-panel p-3 space-y-1.5">
                    <div className="font-black text-amber-300">
                      바겐세일 불만 스타 (20~30% 할인)
                    </div>
                    {winterHints && winterHints.seededBargains.length > 0 ? (
                      <ul className="space-y-1.5 text-slate-300">
                        {winterHints.seededBargains.slice(0, 2).map((b) => (
                          <li key={b.playerId} className="leading-snug">
                            <strong className="text-white">{b.playerName}</strong>{' '}
                            <span className="text-slate-400">
                              ({b.clubName} · OVR {b.ovr})
                            </span>
                            <div className="text-[10px] text-amber-200/90">
                              {b.bargainReason}
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-slate-400 leading-relaxed">
                        겨울 이적시장 개장과 동시에 타 구단 불만 스타 2~3명이 할인 매물로 등장합니다.
                      </p>
                    )}
                  </div>

                  {/* Briefing 2: Big-Club Mega Offer */}
                  <div className="rounded-md border border-emerald-400/30 bg-panel p-3 space-y-1.5">
                    <div className="font-black text-emerald-300">
                      빅클럽 거액 오퍼 (+25~40% 프리미엄)
                    </div>
                    {winterHints?.seededMegaOffer ? (
                      <p className="text-slate-300 leading-relaxed">
                        <strong className="text-emerald-200">
                          {winterHints.seededMegaOffer.buyingClubName}
                        </strong>
                        {josaOf(winterHints.seededMegaOffer.buyingClubName, '이/가')} 우리 팀 핵심{' '}
                        <strong className="text-white">
                          {winterHints.seededMegaOffer.targetPlayerName}
                        </strong>
                        (OVR {winterHints.seededMegaOffer.targetOvr})에게 대형 현금 오퍼를 준비 중입니다.
                      </p>
                    ) : (
                      <p className="text-slate-400 leading-relaxed">
                        전반기 맹활약한 핵심 주전에게 해외 빅클럽의 깜짝 거액 오퍼가 도착할 수 있습니다.
                      </p>
                    )}
                  </div>

                  {/* Briefing 3: Big-Club Locker-Room Fallout FA Teaser */}
                  <div className="rounded-md border border-rose-400/30 bg-panel p-3 space-y-1.5">
                    <div className="inline-flex items-center gap-1 font-black text-rose-300">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      라커룸 불화 FA 동향
                    </div>
                    {analytics.winterStrategy.activeDramaHints.length > 0 ? (
                      <ul className="space-y-1.5 text-slate-300">
                        {analytics.winterStrategy.activeDramaHints.slice(0, 2).map((h) => (
                          <li key={h.id} className="leading-snug">
                            <strong className="text-white">{h.playerName}</strong>{' '}
                            <span className="text-slate-400">
                              ({h.originClubName} · OVR {h.ovr})
                            </span>
                            <div className="text-[10px] text-rose-200/90">
                              {h.status === 'released'
                                ? '상시 FA 시장에 이적료 €0로 등장 중!'
                                : '라커룸 갈등 심화 — 계약 해지 임박'}
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : analytics.winterStrategy.hasUpcomingSecondHalfDrama ? (
                      <p className="text-slate-300 leading-relaxed">
                        후반기 중 타 5대 리그 빅클럽 주전의 라커룸 불화 계약 해지 첩보가 감지되었습니다. 뉴스 속보와 상시 FA 시장을 주시하세요.
                      </p>
                    ) : (
                      <p className="text-slate-400 leading-relaxed">
                        상시 FA 시장에서 5~6R 로테이션 및 빅클럽 계약 해지 스타 영입 기회를 수시로 확인할 수 있습니다.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Fixed Broadcast Footer CTA */}
        <div
          className={`modal-footer flex flex-wrap items-center gap-2 sm:px-5 shrink-0 ${
            isCoachStep ? 'justify-between' : 'justify-end'
          }`}
        >
          {isCoachStep ? (
            <>
              <button
                type="button"
                onClick={() => setStep('review')}
                className="btn-ghost inline-flex min-h-10 items-center gap-1.5 px-3 text-xs font-bold whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>결산 다시 보기</span>
              </button>
              <StaffCoachSkipButton
                armed={coachChoice.armedChoice === 'skip'}
                onPress={coachChoice.pressSkip}
              />
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (!staffCoach) {
                  onProceed();
                  return;
                }
                setStep('coach');
                if (bodyRef.current) bodyRef.current.scrollTop = 0;
              }}
              className="btn-primary inline-flex min-h-10 items-center gap-1.5 px-5 text-xs sm:text-sm font-black whitespace-nowrap"
            >
              <span>
                {staffCoach ? '다음 · 후반기 수석 코치 선택' : '겨울 이적시장 · 반환점 일정 진행'}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
