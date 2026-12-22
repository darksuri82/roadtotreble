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
import { formatDecimal1, formatDecimal2, formatOddsPct, formatSignedEuroM } from '../../utils/numberFormat';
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
  { id: 'report', label: '전반기 총평', shortLabel: '총평' },
  { id: 'odds', label: '우승 배당', shortLabel: '배당' },
  { id: 'league', label: '리그 판도', shortLabel: '리그' },
  { id: 'winter', label: '겨울 이적시장', shortLabel: '겨울 시장' },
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

/** 잔류선과 강등권 승점 차가 이 이하면 '혼전' */
const RELEGATION_TIGHT_GAP = 3;
/** 개막 예상보다 이만큼 내려앉아야 '부진'이라고 부른다 */
const BIG_CLUB_SLUMP_MIN_DROP = 3;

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
  ).filter((ev) => ev.newOvr > ev.oldOvr);
  const firstHalfMatchYouthEvents = filterFirstHalfYouthMatchEvents(
    season.youthMatchGrowthEvents,
    currentSeasonNumber,
    season.totalRounds,
  );
  const academyYouth = season.academyYouth ?? [];

  const firstTeamYouthCount = squadPlayers.filter((p) => p.isHomegrownYouth).length;

  const { leagueLandscape: landscape, hotStories, teamAwards } = analytics;
  const spotlightYouthPlayer = [...squadPlayers, ...academyYouth].find(
    (p) => p.id === teamAwards.spotlightYouth?.playerId,
  );
  // Top-4 line: inside it the lead over 5th place matters, outside it the gap to 4th place
  const leadOver5th = landscape.uclCutlineRank5
    ? analytics.points - landscape.uclCutlineRank5.row.points
    : 0;
  const gapTo4th = Math.max(0, -landscape.userGapToTop4);
  const top4Line =
    analytics.userRank <= 4
      ? leadOver5th > 0
        ? `내 팀 ${analytics.userRank}위 · 5위에 승점 ${leadOver5th}점 앞`
        : `내 팀 ${analytics.userRank}위 · 5위와 승점 같음`
      : gapTo4th > 0
        ? `내 팀 ${analytics.userRank}위 · 4위까지 승점 ${gapTo4th}점`
        : `내 팀 ${analytics.userRank}위 · 4위와 승점 같음`;
  const safeRow = landscape.relegationSafeRow;
  const userInDropZone = analytics.userRank >= landscape.relegationStartRank;
  const relegationTitle =
    landscape.relegationGap <= RELEGATION_TIGHT_GAP ? '강등권 혼전' : '강등권';
  const relegationLine = !safeRow
    ? '아직 순위 기록 없음'
    : userInDropZone
      ? `내 팀 ${analytics.userRank}위 · 잔류선까지 승점 ${Math.max(0, safeRow.row.points - analytics.points)}점`
      : `잔류선은 ${safeRow.rank}위 ${safeRow.clubName} (승점 ${safeRow.row.points})`;
  const overDelta = hotStories.biggestOverachiever?.rankDelta ?? 0;
  const underDelta = hotStories.biggestUnderachiever?.rankDelta ?? 0;
  const overTitle = overDelta > 0 ? '기대를 깬 팀' : '예상대로 가는 팀';
  const underTitle =
    underDelta >= BIG_CLUB_SLUMP_MIN_DROP
      ? '부진한 강팀'
      : underDelta > 0
        ? '기대에 못 미친 강팀'
        : '예상대로 가는 강팀';

  const isStory = Boolean(state.storyMode);
  const winterCashM = season.budgetState?.transferCashM ?? 0;
  const openingGrantM = season.budgetState?.openingGrantM ?? 0;
  const openingBudgetM =
    season.budgetState?.openingCashM ??
    (openingGrantM > 0 ? openingGrantM + (season.budgetState?.draftBudgetCarryover ?? 0) : null);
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
                className="modal-title modal-title--gold text-sm sm:text-base"
              >
                {isCoachStep ? '후반기 수석코치 선임' : '전반기 중간결산'}
                <span className="max-sm:hidden">
                  {' '}· {season.currentRound}R
                </span>
              </h2>
              <p className="mt-0.5 pl-2.5 text-[11px] text-slate-400 tabular-nums">
                {/* phones keep my place only; the league and club are on the screen behind */}
                <span className="whitespace-nowrap sm:hidden">
                  {analytics.userRank}위 · 승점 {analytics.points}
                </span>
                <span className="max-sm:hidden">
                  {state.storyMode
                    ? `${state.storyMode.seasonLabel} ${league?.koreanName ?? '리그'}`
                    : `${league?.koreanName ?? '유럽 리그'} 시즌 ${season.seasonNumber ?? 1}`}{' '}
                  ·{' '}
                  {state.userClub.name} ({analytics.userRank}위 · 승점 {analytics.points})
                </span>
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
                  className={`min-w-0 min-h-9 rounded-md px-1.5 sm:px-3 py-2 text-[11px] sm:text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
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
                  한 명만 고르세요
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
                      전반기 성적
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
                          ? isStory ? '예상대로' : '목표 순위 안'
                          : isStory ? '예상보다 아래' : '목표 미달'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center tabular-nums">
                  <div className="rounded-md bg-panel px-2.5 py-2.5">
                    <div className="text-[10px] font-bold text-slate-400">순위</div>
                    <div className="mt-0.5 font-display text-xl font-black text-white">
                      {analytics.userRank}위
                      <span className="ml-1 text-[10px] font-semibold text-slate-500">
                        /{analytics.leagueSize}
                      </span>
                    </div>
                  </div>
                  <div className="rounded-md bg-panel px-2.5 py-2.5">
                    <div className="text-[10px] font-bold text-slate-400">승점</div>
                    <div className="mt-0.5 font-display text-xl font-black text-emerald-300">
                      {analytics.points}점
                    </div>
                  </div>
                  <div className="rounded-md bg-panel px-2.5 py-2.5">
                    <div className="text-[10px] font-bold text-slate-400">전적</div>
                    <div className="mt-0.5 font-display text-base sm:text-lg font-black text-white">
                      {analytics.won}승 {analytics.drawn}무 {analytics.lost}패
                    </div>
                  </div>
                  <div className="rounded-md bg-panel px-2.5 py-2.5">
                    <div className="text-[10px] font-bold text-slate-400">득실</div>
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
                      <span className="text-[11px] font-semibold text-slate-400">
                        ({analytics.goalsFor}득 {analytics.goalsAgainst}실)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-md bg-panel px-3 py-2.5 space-y-1">
                  <div className={`text-xs font-bold ${gradeMeta.accent}`}>
                    {analytics.managerComment}
                  </div>
                  <div className="text-[11px] text-slate-400 tabular-nums">
                    {isStory ? (
                      <>
                        개막 예상 <strong className="text-slate-200">{analytics.expectedRank}위</strong> · 지금{' '}
                        <strong className="text-slate-200">{analytics.userRank}위</strong>
                      </>
                    ) : (
                      <>
                        이사회 목표 <strong className="text-slate-200">{analytics.boardTargetLabel}</strong> ·{' '}
                        {analytics.boardStatusText}
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* 1B. First-Half Team Metrics Board */}
              <div className="rounded-lg border border-line bg-canvas p-3.5 sm:p-4 space-y-3">
                <h3 className="hud-title text-xs sm:text-[13px]">전반기 기록</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs tabular-nums">
                  {/* Goals / Conceded per game */}
                  <div className="rounded-md bg-panel p-2.5 space-y-1">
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
                  <div className="rounded-md bg-panel p-2.5 space-y-1">
                    <div className="text-[10px] font-bold text-slate-400">홈 · 원정</div>
                    <div className="text-[11px] font-bold text-slate-200 space-y-0.5">
                      <div className="flex justify-between gap-2">
                        <span className="text-emerald-300">홈</span>
                        <span>
                          {analytics.homeRecord.won}승 {analytics.homeRecord.drawn}무{' '}
                          {analytics.homeRecord.lost}패 · 승점 {analytics.homeRecord.points}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-sky-300">원정</span>
                        <span>
                          {analytics.awayRecord.won}승 {analytics.awayRecord.drawn}무{' '}
                          {analytics.awayRecord.lost}패 · 승점 {analytics.awayRecord.points}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Recent 5 Form */}
                  <div className="rounded-md bg-panel p-2.5 space-y-1.5">
                    <div className="text-[10px] font-bold text-slate-400">최근 5경기</div>
                    <div className="flex items-center gap-1">
                      {analytics.recentForm.length > 0 ? (
                        analytics.recentForm.map((res, idx) => (
                          <span
                            key={`f-${idx}`}
                            className={`flex h-6 w-6 items-center justify-center rounded text-[11px] font-black ${
                              res === 'W'
                                ? 'bg-emerald-500 text-slate-950'
                                : res === 'D'
                                  ? 'bg-slate-600 text-white'
                                  : 'bg-rose-600 text-white'
                            }`}
                          >
                            {res === 'W' ? '승' : res === 'D' ? '무' : '패'}
                          </span>
                        ))
                      ) : (
                        <span className="text-[11px] text-slate-500">아직 경기 없음</span>
                      )}
                    </div>
                  </div>

                  {/* Streaks & Clean Sheets */}
                  <div className="rounded-md bg-panel p-2.5 space-y-1">
                    <div className="flex justify-between gap-2 text-[11px] font-bold text-slate-200">
                      <span className="text-slate-400">최다 연승</span>
                      <strong className="text-amber-300">{analytics.longestWinStreak}경기</strong>
                    </div>
                    <div className="flex justify-between gap-2 text-[11px] font-bold text-slate-200">
                      <span className="text-slate-400">최다 연속 무패</span>
                      <strong className="text-emerald-300">{analytics.longestUnbeaten}경기</strong>
                    </div>
                    <div className="flex justify-between gap-2 text-[11px] font-bold text-slate-200">
                      <span className="text-slate-400">무실점 경기</span>
                      <strong className="text-sky-300">{analytics.cleanSheets}회</strong>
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
                      전반기 팀 수상
                    </h3>
                  </div>
                  <span className="text-[10px] text-slate-500 whitespace-nowrap">
                    리그 기록 기준
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 tabular-nums">
                  {/* Award 1: Team MVP */}
                  <div className="rounded-md border border-amber-400/35 bg-panel p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-1 text-[10px] font-extrabold text-amber-300">
                      <span>팀 MVP</span>
                      <Flame className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    {teamAwards.mvp ? (
                      <>
                        <div className="text-sm font-black leading-snug text-white">
                          {teamAwards.mvp.playerName}
                        </div>
                        <div className="text-[11px] font-bold text-amber-200">
                          평점 {formatDecimal2(teamAwards.mvp.avgRating)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {teamAwards.mvp.appearances}경기 ·{' '}
                          {teamAwards.mvp.goals}골 {teamAwards.mvp.assists}도움 · MOM{' '}
                          {teamAwards.mvp.momCount}회
                        </div>
                      </>
                    ) : (
                      <div className="text-xs text-slate-500">출전 기록 없음</div>
                    )}
                  </div>

                  {/* Award 2: Top Scorer */}
                  <div className="rounded-md border border-emerald-400/35 bg-panel p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-1 text-[10px] font-extrabold text-emerald-300">
                      <span>팀 득점왕</span>
                      <Target className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    {teamAwards.topScorer && teamAwards.topScorer.goals > 0 ? (
                      <>
                        <div className="text-sm font-black leading-snug text-white">
                          {teamAwards.topScorer.playerName}
                        </div>
                        <div className="text-[11px] font-bold text-emerald-200">
                          {teamAwards.topScorer.goals}골
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {teamAwards.topScorer.appearances}경기 ·{' '}
                          {teamAwards.topScorer.assists}도움 · 평점{' '}
                          {formatDecimal2(teamAwards.topScorer.avgRating)}
                        </div>
                      </>
                    ) : (
                      <div className="text-xs text-slate-500">아직 골 없음</div>
                    )}
                  </div>

                  {/* Award 3: Top Assister */}
                  <div className="rounded-md border border-sky-400/35 bg-panel p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-1 text-[10px] font-extrabold text-sky-300">
                      <span>팀 도움왕</span>
                      <Zap className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    {teamAwards.topAssister && teamAwards.topAssister.assists > 0 ? (
                      <>
                        <div className="text-sm font-black leading-snug text-white">
                          {teamAwards.topAssister.playerName}
                        </div>
                        <div className="text-[11px] font-bold text-sky-200">
                          {teamAwards.topAssister.assists}도움
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {teamAwards.topAssister.appearances}경기 ·{' '}
                          {teamAwards.topAssister.goals}골 · 평점{' '}
                          {formatDecimal2(teamAwards.topAssister.avgRating)}
                        </div>
                      </>
                    ) : (
                      <div className="text-xs text-slate-500">아직 도움 없음</div>
                    )}
                  </div>

                  {/* Award 4: Spotlight Youth (PixelYouthPortraitSvg!) */}
                  <div
                    className={`rounded-md border p-3 space-y-1.5 ${
                      teamAwards.spotlightYouth?.isBreakthrough
                        ? 'border-amber-400/55 bg-amber-500/[0.08]'
                        : 'border-emerald-400/35 bg-panel'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px] font-extrabold text-emerald-300">
                      <span>눈에 띄는 유스</span>
                      <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    {teamAwards.spotlightYouth ? (
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="shrink-0 overflow-hidden rounded border border-line-strong bg-canvas p-0.5">
                          <PixelYouthPortraitSvg
                            playerId={teamAwards.spotlightYouth.playerId}
                            player={spotlightYouthPlayer}
                            nationalityCode={teamAwards.spotlightYouth.nationalityCode}
                            position={teamAwards.spotlightYouth.position}
                            clubPrimaryColor={clubPrimaryColor}
                            clubSecondaryColor={clubSecondaryColor}
                            isBreakthrough={teamAwards.spotlightYouth.isBreakthrough}
                            size={56}
                            className="rounded-[2px]"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-black text-white">
                            {teamAwards.spotlightYouth.playerName}
                          </div>
                          <div className="text-[10px] font-bold text-amber-300">
                            OVR {teamAwards.spotlightYouth.ovr} ·{' '}
                            {teamAwards.spotlightYouth.badgeLabel}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {teamAwards.spotlightYouth.subtitle}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-slate-500">아직 없음</div>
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
                      훈련장 ({focusedPlayers.length}/2)
                    </span>
                  </div>
                  {focusedPlayers.length === 0 ? (
                    <p className="text-[11px] text-slate-500">
                      훈련장이 비어 있습니다. 전술 탭의 [훈련장]에서 2명까지 보내세요.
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
                            <span className="text-[10px] text-amber-300">성골 30% 빠름</span>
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
                      아카데미 ({academyYouth.length}/3)
                    </span>
                    <span className="text-[10px] text-slate-500">콜업은 언제든 무료</span>
                  </div>
                  {midseasonAcademyEvents.length > 0 ||
                  firstHalfMatchYouthEvents.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 tabular-nums">
                      {firstHalfMatchYouthEvents.slice(0, 3).map((ev) => (
                        <span
                          key={`match-${ev.playerId}-${ev.round}-${ev.newOvr}`}
                          className="inline-flex items-center gap-1 rounded border border-emerald-400/45 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-bold text-emerald-100"
                        >
                          <span className="text-[10px] text-emerald-300">
                            1군 {ev.round}R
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
                          className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-bold ${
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
                        ? `유스 ${academyYouth.length}명이 있습니다. 전반기에 OVR이 오른 선수는 없습니다.`
                        : firstTeamYouthCount > 0
                          ? `아카데미가 비어 있습니다. 1군에 유스 출신 ${firstTeamYouthCount}명이 있습니다.`
                          : '아카데미가 비어 있습니다.'}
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
                      {formatOddsPct(analytics.oddsShift.openProbPct)}
                    </span>
                    <span className="text-slate-500">→</span>
                    <span className="text-white">
                      {formatOddsPct(analytics.oddsShift.currentProbPct)}
                    </span>
                  </div>
                </div>
              )}

              <div className="rounded-lg border border-line bg-panel/70 p-3.5 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="hud-title hud-title--gold text-xs sm:text-sm">
                    개막부터 {season.currentRound}R까지
                  </h3>
                  <span className="text-[11px] text-slate-400 whitespace-nowrap">
                    라운드를 누르면 그때 순위가 나옵니다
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
                    <span className="text-xs font-black text-amber-300">우승 경쟁</span>
                  </div>
                  <p className="text-[11px] font-semibold text-slate-200">
                    {landscape.titleSummary}
                  </p>
                  <div className="space-y-1 pt-1 border-t border-line text-[11px]">
                    {landscape.titleTop3.map((item) => (
                      <div
                        key={item.row.teamId}
                        className={`flex items-center justify-between gap-2 rounded px-2 py-1 ${
                          item.row.isUser ? 'bg-emerald-500/12 font-black text-white' : 'bg-panel text-slate-300'
                        }`}
                      >
                        <span className="break-keep">
                          <span className="mr-1.5 text-slate-500">{item.rank}.</span>
                          {item.clubName}
                        </span>
                        <span className="font-mono font-bold text-amber-200 shrink-0">
                          {item.row.points}점
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* UCL Top 4 Cutline */}
                <div className="rounded-lg border border-sky-400/35 bg-canvas p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-black text-sky-300">{state.storyMode ? '4위 경쟁' : '챔피언스리그권 (4위)'}</span>
                    <span className="text-[10px] font-bold text-slate-400 whitespace-nowrap">
                      4위와 5위 {landscape.uclCutlineGap}점
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold text-slate-200">
                    {top4Line}
                  </p>
                  <div className="space-y-1 pt-1 border-t border-line text-[11px]">
                    {landscape.uclCutlineRank4 && (
                      <div className="flex items-center justify-between gap-2 rounded bg-panel px-2 py-1 text-slate-200">
                        <span className="break-keep">
                          <span className="mr-1.5 text-sky-300 font-bold">4위</span>
                          {landscape.uclCutlineRank4.clubName}
                        </span>
                        <span className="font-mono font-bold text-sky-200 shrink-0">
                          {landscape.uclCutlineRank4.row.points}점
                        </span>
                      </div>
                    )}
                    {landscape.uclCutlineRank5 && (
                      <div className="flex items-center justify-between gap-2 rounded bg-panel px-2 py-1 text-slate-400">
                        <span className="break-keep">
                          <span className="mr-1.5 text-slate-500 font-bold">5위</span>
                          {landscape.uclCutlineRank5.clubName}
                        </span>
                        <span className="font-mono font-bold text-slate-300 shrink-0">
                          {landscape.uclCutlineRank5.row.points}점
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Relegation Battle */}
                <div className="rounded-lg border border-rose-400/35 bg-canvas p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-black text-rose-300">{relegationTitle}</span>
                    <span className="text-[10px] font-bold text-slate-400 whitespace-nowrap">
                      잔류선과 {landscape.relegationGap}점 차
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold text-slate-200">
                    {relegationLine}
                  </p>
                  <div className="space-y-1 pt-1 border-t border-line text-[11px]">
                    {landscape.relegationZoneRows.slice(0, 3).map((item) => (
                      <div
                        key={item.row.teamId}
                        className={`flex items-center justify-between gap-2 rounded px-2 py-1 ${
                          item.row.isUser ? 'bg-rose-500/20 font-black text-white' : 'bg-panel text-slate-300'
                        }`}
                      >
                        <span className="break-keep">
                          <span className="mr-1.5 text-rose-400">{item.rank}.</span>
                          {item.clubName}
                        </span>
                        <span className="font-mono font-bold text-rose-200 shrink-0">
                          {item.row.points}점
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 3B. League Individual Title Races TOP 3 */}
              <div className="rounded-lg border border-line bg-canvas p-3.5 sm:p-4 space-y-3">
                <h3 className="hud-title hud-title--gold text-xs sm:text-[13px]">
                  개인 기록 TOP 3
                </h3>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 tabular-nums">
                  {[
                    {
                      title: '득점',
                      list: analytics.leagueLeaders.topScorers,
                      fmt: (s: (typeof analytics.leagueLeaders.topScorers)[number]) =>
                        `${s.goals}골`,
                      accent: 'text-emerald-300',
                    },
                    {
                      title: '도움',
                      list: analytics.leagueLeaders.topAssisters,
                      fmt: (s: (typeof analytics.leagueLeaders.topAssisters)[number]) =>
                        `${s.assists}도움`,
                      accent: 'text-sky-300',
                    },
                    {
                      title: '평점',
                      list: analytics.leagueLeaders.topRatings,
                      fmt: (s: (typeof analytics.leagueLeaders.topRatings)[number]) =>
                        formatDecimal2(s.avgRating),
                      accent: 'text-amber-300',
                    },
                  ].map((col) => (
                    <div
                      key={col.title}
                      className="rounded-md bg-panel p-2.5 space-y-1.5"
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
                                ? 'bg-emerald-500/12 font-black text-white'
                                : 'bg-canvas text-slate-300'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-[10px] font-bold text-slate-500 w-3.5 shrink-0">
                                {idx + 1}.
                              </span>
                              <span className="break-keep">{s.playerName}</span>
                              <span className="text-[10px] text-slate-500 shrink-0">
                                ({s.teamShortName})
                              </span>
                              {s.isUserTeam && (
                                <span className="rounded bg-emerald-500/25 px-1 py-px text-[10px] font-black leading-tight text-emerald-200 shrink-0 whitespace-nowrap">
                                  내 팀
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
                    전반기 이야깃거리
                  </h3>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 tabular-nums">
                  {/* Story 1: Biggest Overachiever */}
                  <div className="rounded-md border border-emerald-400/35 bg-panel p-3 space-y-1.5">
                    <div className="text-[10px] font-black text-emerald-300">
                      {overTitle}
                    </div>
                    {hotStories.biggestOverachiever ? (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="min-w-0 text-sm font-black leading-snug text-white">
                            {hotStories.biggestOverachiever.clubName}
                          </span>
                          <span className="rounded border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-black text-emerald-200 whitespace-nowrap">
                            {hotStories.biggestOverachiever.actualRank}위
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          {hotStories.biggestOverachiever.summary}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-slate-500">꼽을 팀 없음</p>
                    )}
                  </div>

                  {/* Story 2: Biggest Underachiever Big Club */}
                  <div
                    className={`rounded-md border bg-panel p-3 space-y-1.5 ${
                      underDelta > 0 ? 'border-rose-400/35' : 'border-line'
                    }`}
                  >
                    <div
                      className={`text-[10px] font-black ${
                        underDelta > 0 ? 'text-rose-300' : 'text-slate-300'
                      }`}
                    >
                      {underTitle}
                    </div>
                    {hotStories.biggestUnderachiever ? (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="min-w-0 text-sm font-black leading-snug text-white">
                            {hotStories.biggestUnderachiever.clubName}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-black whitespace-nowrap ${
                              underDelta > 0
                                ? 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                                : 'border-line bg-canvas text-slate-300'
                            }`}
                          >
                            {hotStories.biggestUnderachiever.actualRank}위
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          {hotStories.biggestUnderachiever.summary}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-slate-500">꼽을 팀 없음</p>
                    )}
                  </div>

                  {/* Story 3: Signature Match */}
                  <div className="rounded-md border border-amber-400/35 bg-panel p-3 space-y-1.5">
                    <div className="text-[10px] font-black text-amber-300">
                      {hotStories.signatureMatch?.tag ?? '전반기 최고의 경기'}
                    </div>
                    {hotStories.signatureMatch ? (
                      <>
                        <div className="text-sm font-black leading-snug text-white">
                          {hotStories.signatureMatch.headline}
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          내 팀 득점 <strong className="text-amber-200">{hotStories.signatureMatch.scorersText}</strong>
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-slate-500">꼽을 경기 없음</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 4: 겨울 이적시장 전략 미리보기                              */}
          {/* ========================================================= */}
          {!isCoachStep && activeTab === 'winter' && (
            <div className="space-y-4">
              {/* 4A. Winter Budget & First-Half Revenue Summary */}
              <div className="rounded-lg border border-emerald-500/35 bg-canvas p-3.5 sm:p-4 space-y-3 tabular-nums">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Coins className="w-4 h-4 text-emerald-400 shrink-0" />
                    <h3 className="text-xs sm:text-sm font-black text-white">
                      겨울 이적 자금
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
                      ? `${isStory ? '' : 'FFP 정상 · '}영입 4건, 임대 2건`
                      : ffpTier === 1
                        ? 'FFP 1단계 · 영입 2건까지'
                        : 'FFP 2단계 · 현금 영입 불가, 임대 1건'}
                  </span>
                </div>

                <div
                  className={`grid gap-2 text-center ${
                    openingBudgetM === null ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'
                  }`}
                >
                  <div className="rounded-md bg-panel px-2.5 py-2.5">
                    <div className="text-[10px] font-bold text-slate-400">쓸 수 있는 돈</div>
                    <div className="mt-0.5 font-display text-xl font-black text-emerald-300">
                      €{winterCashM}M
                    </div>
                  </div>
                  <div className="rounded-md bg-panel px-2.5 py-2.5">
                    <div className="text-[10px] font-bold text-slate-400">전반기 경기 수익</div>
                    <div className="mt-0.5 font-display text-lg font-black text-sky-300">
                      {formatSignedEuroM(inSeasonRevM)}
                    </div>
                  </div>
                  {openingBudgetM !== null && (
                    <div className="rounded-md bg-panel px-2.5 py-2.5">
                      <div className="text-[10px] font-bold text-slate-400">개막 자금</div>
                      <div className="mt-0.5 font-display text-lg font-black text-slate-200">
                        €{openingBudgetM}M
                      </div>
                    </div>
                  )}
                  <div className="rounded-md bg-panel px-2.5 py-2.5">
                    <div className="text-[10px] font-bold text-slate-400">스쿼드</div>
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
                      포지션별 전력
                    </h3>
                  </div>
                  {analytics.winterStrategy.priorityPosition && (
                    <span className="rounded border border-amber-400/45 bg-amber-500/12 px-2 py-0.5 text-[10px] font-black text-amber-200 whitespace-nowrap">
                      먼저 보강할 자리: {analytics.winterStrategy.priorityPosition.label}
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
                      <div className="flex items-center justify-between gap-1 text-[11px] font-extrabold">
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
                            ? '약함'
                            : pos.status === 'strong'
                              ? '강함'
                              : '보통'}
                        </span>
                      </div>
                      <div className="font-display text-lg font-black text-white">
                        평균 {formatDecimal1(pos.avgStarterOvr)}
                      </div>
                      <div className="text-[10px] text-slate-400 leading-snug break-keep">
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
                    겨울 이적시장 소문
                  </h3>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 text-[11px]">
                  {/* Briefing 1: Bargain Dissatisfied Stars */}
                  <div className="rounded-md border border-amber-400/30 bg-panel p-3 space-y-1.5">
                    <div className="font-black text-amber-300">
                      할인 매물 예고 (20~30%)
                    </div>
                    {winterHints && winterHints.seededBargains.length > 0 ? (
                      <ul className="space-y-1.5 text-slate-300">
                        {winterHints.seededBargains.map((b) => (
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
                        시장이 열리면 할인 매물 2~3명이 나옵니다.
                      </p>
                    )}
                  </div>

                  {/* Briefing 2: Big-Club Mega Offer */}
                  <div className="rounded-md border border-emerald-400/30 bg-panel p-3 space-y-1.5">
                    <div className="font-black text-emerald-300">
                      빅클럽 제안 (시장가 +25~40%)
                    </div>
                    {winterHints?.seededMegaOffer ? (
                      <p className="text-slate-300 leading-relaxed">
                        <strong className="text-emerald-200">
                          {winterHints.seededMegaOffer.buyingClubName}
                        </strong>
                        {josaOf(winterHints.seededMegaOffer.buyingClubName, '이/가')}{' '}
                        <strong className="text-white">
                          {winterHints.seededMegaOffer.targetPlayerName}
                        </strong>
                        {' '}(OVR {winterHints.seededMegaOffer.targetOvr}) 영입에 큰돈을 준비하고 있습니다.
                      </p>
                    ) : (
                      <p className="text-slate-400 leading-relaxed">
                        전반기에 잘한 주전을 노리는 팀이 나올 수 있습니다.
                      </p>
                    )}
                  </div>

                  {/* Briefing 3: Big-Club Locker-Room Fallout FA Teaser */}
                  <div className="rounded-md border border-rose-400/30 bg-panel p-3 space-y-1.5">
                    <div className="inline-flex items-center gap-1 font-black text-rose-300">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      라커룸 불화설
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
                                ? '계약 해지. FA 시장에서 이적료 €0'
                                : '라커룸 갈등. 곧 계약이 깨질 분위기'}
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : analytics.winterStrategy.hasUpcomingSecondHalfDrama ? (
                      <p className="text-slate-300 leading-relaxed">
                        후반기에 빅클럽 주전 한 명이 계약을 깬다는 소문이 돕니다. FA 시장으로 나올 수 있습니다.
                      </p>
                    ) : (
                      <p className="text-slate-400 leading-relaxed">
                        지금은 조용합니다. FA 시장은 5~6라운드마다 새 얼굴로 바뀝니다.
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
                {staffCoach ? '다음 · 수석코치 고르기' : '결산 마치기'}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
