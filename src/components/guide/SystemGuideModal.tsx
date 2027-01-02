import { GraduationCap, House, X } from 'lucide-react';
import type { RefObject } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FORMATION_LIST } from '../../data/formations';
import { ALL_ACHIEVEMENTS } from '../../data/achievements';
import {
  ERA_BEST_XI_DREAM_TEAMS,
  HISTORICAL_BENCHMARK_TEAMS,
} from '../../data/historicalTeams';
import { MANAGER_TRAIT_LIST } from '../../data/managerTraits';
import { MASTERY_DEFINITIONS } from '../../data/masteryCodex';
import { STORY_SCENARIOS } from '../../data/story/storyRegistry';
import { TOURNEY_CURRENT_CLUB_COUNT, TOURNEY_THEMES } from '../../data/tournamentThemes';
import {
  AI_ACE_MARK_MIN_OVR,
  FOCAL_STREAK_READ_MIN_OVR,
  FOCAL_STREAK_READ_THRESHOLD,
} from '../../engine/aiPlayerTacticsEngine';
import {
  AWAKENING_FOURTH_PLUS_MULT,
  AWAKENING_FULL_SYNERGY_MIN_LINES,
  AWAKENING_MAX_GAIN,
  AWAKENING_MAX_VALID_PER_TEAM,
  AWAKENING_MIN_APPEARANCES,
  AWAKENING_MIN_GAIN,
  AWAKENING_MIN_SEASON_MATCH,
  AWAKENING_OVR_HARD_CAP,
  AWAKENING_PACE_MATCHES,
  AWAKENING_SECOND_COUNT_MULT,
  AWAKENING_SUPERSTAR_MAX_GAIN,
  AWAKENING_SUPERSTAR_OVR_THRESHOLD,
  AWAKENING_SUPERSTAR_RATE_MULT,
  AWAKENING_SEASON_CARRY_CAP,
  AWAKENING_SEASON_CARRY_RATIO,
  AWAKENING_THIRD_COUNT_MULT,
  FOCUSED_DEVELOPMENT_MAX_OVR,
  FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR,
  MAX_FOCUSED_DEVELOPMENT_PLAYERS,
} from '../../engine/awakeningEngine';
import {
  CASH_LEGEND_CHANCE_MAX_BONUS,
  CASH_LEGEND_CHANCE_PER_10M,
  CASH_STAR_GUARD_RELIEF_THRESHOLD_M,
  CASH_TO_TP_OVER_CAP_RATE,
  CASH_TO_TP_RATE,
  CASH_TO_TP_SOFT_CAP_M,
  computePlayerDraftCostM,
  DRAFT_BUDGET_CAP_M,
  FFP_TIER1_CHEM_PENALTY,
  FFP_TIER1_LOSS_MORALE_EXTRA,
  FFP_TIER1_SCORE_PENALTY_PCT,
  FFP_TIER1_WINDOW1_MAX_ATTEMPTS,
  FFP_TIER1_WINDOW2_MAX_ATTEMPTS,
  FFP_TIER1_WINDOW3_MAX_ATTEMPTS,
  FFP_TIER1_WINTER_MAX_ACQUISITIONS,
  FFP_TIER2_CHEM_PENALTY,
  FFP_TIER2_LOSS_MORALE_EXTRA,
  FFP_TIER2_SCORE_PENALTY_PCT,
  FFP_TIER2_WINDOW1_MAX_ATTEMPTS,
  FFP_TIER2_WINDOW2_MAX_ATTEMPTS,
  FFP_TIER2_WINDOW3_MAX_ATTEMPTS,
  FFP_TIER2_WINTER_MAX_LOANS,
  FFP_UCL_SPECIAL_MAX_ATTEMPTS,
  LEGEND_FLAT_DRAFT_COST_M,
  SEASON1_BASE_OPENING_GRANT_M,
  WINTER_MAX_ACQUISITIONS,
  WINTER_MAX_LOANS,
} from '../../engine/budgetEngine';
import {
  ALWAYS_FA_EMERGENCY_FREE_MAX_OVR,
  ALWAYS_FA_EMERGENCY_FREE_MIN_OVR,
  ALWAYS_FA_GENERAL_MAX_OVR,
  ALWAYS_FA_GENERAL_MIN_OVR,
  ALWAYS_FA_RARE_VET_MIN_AGE,
  ALWAYS_FA_VET_MAX_OVR,
  ALWAYS_FA_VET_MIN_OVR,
  FA_DRAMA_MAX_OVR,
  FA_DRAMA_MIN_OVR,
  MAX_ALWAYS_FA_SIGNINGS_PER_SEASON,
} from '../../engine/alwaysFaMarketEngine';
import { SPOTLIGHT_LEAGUE_SEASON_CAP, SPOTLIGHT_TOTAL_SEASON_CAP } from '../../engine/bigMatchSpotlightEngine';
import {
  COUNTER_OFFER_MAX_MARKUP_PCT,
  COUNTER_OFFER_MIN_MARKUP_PCT,
  QUICK_SALE_DISCOUNT_PCT,
  QUICK_SALE_MIN_OVR,
} from '../../engine/cashTransferEngine';
import { CLUB_TIER_ORDER, CLUB_TIER_PROFILES, computeTierLeaguePrizeM } from '../../engine/clubTierEngine';
import { POTM_HOT_STREAK_MATCHES, POTM_HOT_STREAK_OVR_BONUS } from '../../engine/monthlyAwardsEngine';
import { getActiveRenewalRatio, getProgressiveUpkeepRate, OFFSEASON_CASH_CARRY_CAP_M } from '../../engine/offseasonEngine';
import {
  ACADEMY_CROWN_MAX_OVR,
  ACADEMY_CROWN_MIN_OVR,
  ACADEMY_MAX_SLOTS,
  ACADEMY_PROMISING_MAX_OVR,
  ACADEMY_PROMISING_MIN_OVR,
  ACADEMY_STANDARD_MAX_OVR,
  ACADEMY_STANDARD_MIN_OVR,
  YOUTH_MATCH_EXP_MAX_SEASON_OVR_GAIN,
} from '../../engine/youthAcademyEngine';
import {
  COMPLEMENTARY_STYLE_PAIRS,
  ELITE_PAIR_MIN_OVR,
  HOMEGROWN_MENTOR_MIN_AGE,
  HOMEGROWN_MENTOR_MIN_OVR,
  TEAM_CHEMISTRY_LINE_WEIGHTS,
  TEAM_CHEMISTRY_MIN_BONUS,
  TEAM_CHEMISTRY_NEUTRAL_SCORE,
  TEAM_CHEMISTRY_ORG_BONUS_CAP,
} from '../../engine/chemistryEngine';
import { ALL_CLUBS_WITH_LEAGUE, LEGEND_PLAYERS } from '../../engine/dataLoader';
import { ERA_CORRECTION, HISTORICAL_CORRECTION } from '../../engine/mixedTournamentEngine';
import {
  CANDIDATES_PER_REEL,
  DEFAULT_ROULETTE_LEGEND_RATE,
} from '../../engine/draftEngine';
import {
  getModernLeagueRankBonusTable,
  HOF_AUTO_INDUCTION_MIN_SCORE,
  LEAGUE_STRENGTH_BASELINE,
} from '../../engine/legacyEngine';
import { MP_H2H_MAX_POINTS, MP_H2H_PRIOR_MATCHES } from '../../engine/mpLeagueScore';
import { MP_LEAGUE_FORCE_AFTER_MS, MP_LEAGUE_LOCK_MAX_MS, MP_LEAGUE_WAIT_MAX_MS } from '../../types/mpLeague';
import { MP_UCL_LEG2_AUTO_READY_SECONDS } from '../../engine/mpLeaguePopupPolicy';
import {
  MP_LIVE_ORDER_LAST_MINUTE,
  MP_LIVE_ORDER_LEAD_MINUTES,
  MP_LIVE_ORDER_MAX_PER_SIDE,
} from '../../engine/mpTacticsSync';
import {
  STAFF_COACH_CATEGORY_LABELS,
  STAFF_COACH_CHEM_LIFT,
  STAFF_COACH_DEV_AWAKENING_MULT,
  STAFF_COACH_DEV_FOCUSED_TRAINING_MULT,
  STAFF_COACH_DEV_MAX_BASE_OVR,
  STAFF_COACH_DEV_OVR_LIFT,
  STAFF_COACH_LATE_STAMINA_REDUCTION,
  STAFF_COACH_LINE_LIFT,
  STAFF_COACH_LIST,
  STAFF_COACH_MORALE_DEFENSE,
  STAFF_COACH_SUB_COMBINED_CAP,
  STAFF_COACH_SUB_OVR_LIFT,
  STAFF_COACH_TACTIC_MATCHUP_MULT,
  STAFF_COACH_TACTIC_OVR_LIFT,
} from '../../engine/staffCoachEngine';
import { MAX_MATCH_SUBS } from '../../engine/staminaEngine';
import {
  ADVISOR_WINDOW_FROM,
  ADVISOR_WINDOW_TO,
} from '../../engine/liveAssistantAdvisor';
import { LIVE_RATING_MAX, LIVE_RATING_MIN } from '../../engine/liveMatchRatingEngine';
import {
  ENCOURAGE_EFFECT_MINUTES,
  PLAYER_ENCOURAGE_COOLDOWN_MIN,
  PLAYER_ENCOURAGE_MAX,
  TEAM_ENCOURAGE_COOLDOWN_MIN,
  TEAM_ENCOURAGE_MAX,
} from '../../engine/liveMoraleEngine';
import { INTERVENTION_REPORT_MAX, INTERVENTION_WINDOW_MIN } from '../../engine/interventionImpactEngine';
import {
  ROLE_DEV_MAX_ELIGIBLE_AGE,
  ROLE_DEV_MAX_ELIGIBLE_OVR,
  ROLE_DEV_SEASON_STAT_CAP,
  ROLE_MASTERY_MIN_AVG_RATING,
  ROLE_MASTERY_MIN_MATCHES,
} from '../../engine/roleDevelopmentEngine';
import { resolveLiveFocusStaminaMult, STYLE_TRANSITION_WINDOW_SEC_PER_LEVEL } from '../../engine/teamStyleEngine';
import { TACTIC_LIST, TACTICS } from '../../engine/tacticEngine';
import {
  ADAPTATION_HISTORY_WINDOW,
  ADAPTATION_MAX_AI_XG_BONUS,
  ADAPTATION_MAX_POSSESSION_PENALTY,
  ADAPTATION_MAX_USER_XG_PENALTY,
  COACH_ADAPTATION_MITIGATION,
  COUNTER_SEVERITY_FULL,
  COUNTER_SEVERITY_START,
  EXPOSURE_DANGER_THRESHOLD,
  EXPOSURE_WARNING_THRESHOLD,
  SKIP_AUTO_VARIATION_TRIGGER,
} from '../../engine/tacticalAdaptationEngine';
import {
  BOTTLENECK_THRESHOLD,
  DEFENSIVE_FOCAL_STAMINA_MULT,
  FOCAL_POINT_STAMINA_MULT,
  PLAYSTYLE_AFFINITY_BONUS,
  PLAYSTYLE_CONFLICT_PENALTY,
} from '../../engine/playerRoleTacticsEngine';
import {
  ATTEMPTS_PER_WINDOW,
  computeBaseMarketValueM,
  TRANSFER_ROULETTE_LEGEND_RATE,
} from '../../engine/transferEngine';
import {
  GLOBAL_ALL_TIME_TOP_LIMIT,
  GLOBAL_DAILY_TOP_LIMIT,
  GLOBAL_DYNASTY_ALL_TIME_TOP_LIMIT,
  GLOBAL_DYNASTY_WEEKLY_TOP_LIMIT,
  GLOBAL_PAST_DAY_ARCHIVE_LIMIT,
  GLOBAL_WEEKLY_TOP_LIMIT,
} from '../../services/globalRankingService';
import { ModalBodyLock } from '../../hooks/useBodyScrollLock';
import {
  useModalEscape,
  useTabSwipeAndKeys,
} from '../../hooks/useTabSwipeAndKeys';
import {
  MAX_INDIVIDUAL_ROLES,
  MAX_PROTECTED_PLAYERS,
  PLAYER_ROLE_DEFINITIONS,
  PLAYER_ROLE_IDS,
  PROTECTED_STAMINA_OVERRIDE_THRESHOLD,
} from '../../types/tactics';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { AttributeRoutesGuideContent } from './AttributeRoutesGuideContent';
import { GuideClubTierSection } from './GuideClubTierSection';
import {
  buildGuideCounterRows,
  GUIDE_COUNTER_EXPOSURES,
  GUIDE_COUNTER_STREAKS,
} from './guideCounterRows';
import { GuideFold, GuideRule, GuideRules } from './GuideRules';
import { GuideTable } from './GuideTable';
import {
  GUIDE_TAB_LABELS,
  GUIDE_TAB_SECTIONS,
  type GuideTabId,
  openSoloTutorial,
} from './guideNavigation';
import { InjuryMoraleGuideContent } from './InjuryMoraleGuideContent';

const TABS: { id: GuideTabId; num: string; label: string }[] = [
  { id: 'budget', num: '1', label: GUIDE_TAB_LABELS.budget },
  { id: 'tactics', num: '2', label: GUIDE_TAB_LABELS.tactics },
  { id: 'squad', num: '3', label: GUIDE_TAB_LABELS.squad },
  { id: 'transfer', num: '4', label: GUIDE_TAB_LABELS.transfer },
  { id: 'match', num: '5', label: GUIDE_TAB_LABELS.match },
  { id: 'legacy', num: '6', label: GUIDE_TAB_LABELS.legacy },
];

const TAB_SECTIONS = GUIDE_TAB_SECTIONS;

function jumpToGuideSection(sectionId: string): void {
  if (typeof document === 'undefined') return;
  const el = document.getElementById(sectionId);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

const shortTacticName = (name: string): string =>
  TACTIC_LIST.find((t) => t.name === name.split(' (')[0])?.shortName ?? name.split(' (')[0];
const extraStaminaPct = (mult: number): number => Math.round(Math.abs(mult - 1) * 100);
const COUNTER_ROWS = buildGuideCounterRows();

export function SystemGuideContent({
  initialTab = 'budget',
  initialSection,
  scrollContainerRef,
}: {
  initialTab?: GuideTabId;
  /** A `guide-*` anchor of the initial tab: the guide opens scrolled to it (a `?` link's own topic). */
  initialSection?: string;
  scrollContainerRef?: RefObject<HTMLElement | null>;
}) {
  const [tab, setTab] = useState<GuideTabId>(initialTab);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const tabIds = useMemo(() => TABS.map((t) => t.id), []);

  useEffect(() => {
    if (scrollContainerRef?.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [tab, scrollContainerRef]);

  useEffect(() => {
    if (!initialSection) return;
    const raf = window.requestAnimationFrame(() => {
      document.getElementById(initialSection)?.scrollIntoView({ block: 'start' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [initialSection]);

  const swipeHandlers = useTabSwipeAndKeys({
    tabs: tabIds,
    activeTab: tab,
    onChangeTab: setTab,
    isModal: Boolean(scrollContainerRef),
    containerRef: contentRef,
    scrollContainerRef,
  });

  const builderTraits = MANAGER_TRAIT_LIST.filter(
    (t) => t.category === 'builder',
  );
  const specialistTraits = MANAGER_TRAIT_LIST.filter(
    (t) => t.category === 'specialist',
  );

  const baseLegendPct = (DEFAULT_ROULETTE_LEGEND_RATE * 100).toFixed(1);
  const transferLegendPct = (TRANSFER_ROULETTE_LEGEND_RATE * 100).toFixed(1);
  const clubCount = ALL_CLUBS_WITH_LEAGUE.length;
  const classicPoolCount = LEGEND_PLAYERS.length;
  const historicalCount = HISTORICAL_BENCHMARK_TEAMS.length;
  const eraBestXiCount = ERA_BEST_XI_DREAM_TEAMS.length;
  const masteryRewardCount = MASTERY_DEFINITIONS.filter((m) => m.reward).length;
  const leagueRankBonusRows = getModernLeagueRankBonusTable();
  // one source for every club count the guide shows: league clubs, transfer targets (own club excluded), all clubs incl. UCL-only
  const transferClubCount = clubCount - 1;
  const jumpSections = TAB_SECTIONS[tab];

  return (
    <div
      ref={contentRef}
      {...swipeHandlers}
      className="space-y-3.5 break-keep"
    >
      {/* Primary Play-Flow Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-w-0 border-b-2 min-h-9 px-2 py-2.5 text-[11px] transition-colors duration-150 cursor-pointer whitespace-nowrap truncate ${
              tab === t.id
                ? 'border-emerald-500 font-black text-white'
                : 'border-line font-semibold text-slate-400 hover:text-slate-200'
            }`}
          >
            <span className="mr-1 font-mono text-[10px] font-semibold text-emerald-400/90 tabular-nums">
              {t.num}.
            </span>
            {t.label}
          </button>
        ))}
      </div>

      {/* Quick Section Jump Chips */}
      <div className="flex flex-wrap items-center gap-x-3.5 text-[11px]">
        <span className="font-bold text-slate-500 whitespace-nowrap">
          바로가기
        </span>
        {jumpSections.map((sec) => (
          <button
            key={sec.id}
            type="button"
            onClick={() => jumpToGuideSection(sec.id)}
            className="inline-flex min-h-8 items-center font-semibold text-slate-400 hover:text-emerald-200 underline-offset-4 hover:underline transition-colors duration-150 cursor-pointer whitespace-nowrap"
          >
            #{sec.label}
          </button>
        ))}
      </div>

      <div data-swipe-body className="space-y-3.5">
      {/* ===================================================================== */}
      {/* TAB 1: 예산·FFP (Draft, Cost Curve, FFP 1/2, Carry-Over Cash)         */}
      {/* ===================================================================== */}
      {tab === 'budget' && (
        <div className="space-y-3.5 pb-2 text-xs leading-relaxed text-slate-300">
          <GuideClubTierSection />

          {/* 1-1. Roulette Draft & Free Bench */}
          <div
            id="guide-budget-draft"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title hud-title--gold text-[13px]">룰렛 드래프트 (16명)</div>
            <GuideRules>
              <GuideRule name="룰렛">
                한 번 돌리면 {clubCount}구단 중 세 곳이 나오고, 구단마다 후보 {CANDIDATES_PER_REEL}명을 보여 줍니다. 멀티플레이에서
                3~4명이 뽑을 때는 네 곳입니다.
              </GuideRule>
              <GuideRule name="후보 고르는 법">
                평균 OVR 81 이상인 강팀은 무작위로, 그 밖의 구단은 OVR이 높은 선수부터 나옵니다.
              </GuideRule>
              <GuideRule name="실제 소속 그대로">
                선수 소속은 EA SPORTS FC 27 공식 스쿼드를 따릅니다. OVR은 이 게임이 따로 매깁니다.
              </GuideRule>
              <GuideRule name={<span className="text-amber-300">시대별 클래식</span>}>
                60년대부터 10년대까지 스타 {classicPoolCount}명입니다. 드래프트에서 {baseLegendPct}% 확률로 나옵니다.
              </GuideRule>
              <GuideRule name="드래프트가 끝나면">
                벤치 5칸은 포지션 제한이 풀립니다. 선수를 누르거나 끌어서 바꾸고, [빠른 선발]로 한 번에 짭니다.
              </GuideRule>
            </GuideRules>
          </div>

          {/* 1-2. Progressive OVR Cost vs Legend Flat Price */}
          <div
            id="guide-budget-cost"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title text-[13px]">드래프트 몸값과 시장가</div>
            <p className="text-[11px] text-slate-300">
              드래프트에서 치르는 몸값과 이적시장의 시장가는 다릅니다. 클래식 몸값은 OVR과 상관없이 €{LEGEND_FLAT_DRAFT_COST_M}M입니다.
              시장가는 스태미나와 뛸 수 있는 자리 수에 따라 조금 오르내립니다.
            </p>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="font-bold text-white">위 드래프트 몸값</span>
              <span className="font-bold text-sky-300">아래 시장가</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 text-center text-[11px] tabular-nums sm:grid-cols-8">
              {(
                [
                  ...[78, 82, 85, 88, 90, 91, 92].map(
                    (ovr) =>
                      [
                        `OVR ${ovr}`,
                        computePlayerDraftCostM({ ovr, isLegend: false }),
                        `€${computeBaseMarketValueM({ ovr, isLegend: false })}M`,
                        false,
                      ] as const,
                  ),
                  ['클래식', LEGEND_FLAT_DRAFT_COST_M, `€${computeBaseMarketValueM({ ovr: 89, isLegend: true })}M~`, true] as const,
                ]
              ).map(([label, cost, marketValue, isLeg]) => (
                <div
                  key={label}
                  className={`rounded-md px-1.5 py-1.5 ${isLeg ? 'bg-amber-500/10' : 'bg-canvas'}`}
                >
                  <div className={`font-bold whitespace-nowrap ${isLeg ? 'text-amber-200' : 'text-slate-400'}`}>
                    {label}
                  </div>
                  <div className={`font-mono font-black ${isLeg ? 'text-amber-300' : 'text-white'}`}>€{cost}M</div>
                  <div className="font-mono font-bold text-sky-300">{marketValue}</div>
                </div>
              ))}
            </div>
          </div>

          {/* 1-3. FFP 3-Tier Comparison Table */}
          <div
            id="guide-budget-ffp"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title hud-title--crimson text-[13px]">FFP: 드래프트 예산을 넘기면</div>
            <p className="text-[11px] text-slate-300 tabular-nums">
              1단계로 봐주는 폭은 체급마다 다릅니다.{' '}
              {CLUB_TIER_ORDER.map((id) => {
                const p = CLUB_TIER_PROFILES[id];
                return `${p.label} ${Math.round(p.ffpStage1Ratio * 100)}%(€${Math.round(p.draftCapM * (1 + p.ffpStage1Ratio))}M)`;
              }).join(', ')}
              까지가 1단계, 그보다 더 쓰면 2단계입니다.
            </p>
            <GuideTable
              label="FFP 단계별 불이익"
              template="4rem minmax(9rem,1.4fr) 5rem 7rem 5rem"
              columns={[
                { label: '구간' },
                { label: '겨울 영입' },
                { label: '팀 케미' },
                { label: '패배 뒤 사기' },
                { label: '시즌 점수' },
              ]}
              rows={[
                {
                  key: 'free',
                  cells: [
                    <strong className="font-black text-emerald-300">예산 안</strong>,
                    <span className="text-slate-200">
                      {WINTER_MAX_ACQUISITIONS}건 (임대는 {WINTER_MAX_LOANS}건까지)
                    </span>,
                    <span className="text-slate-400">그대로</span>,
                    <span className="text-slate-400">그대로</span>,
                    <span className="text-slate-400">그대로</span>,
                  ],
                },
                {
                  key: 'stage1',
                  cells: [
                    <strong className="font-black text-amber-300">1단계</strong>,
                    <span className="text-slate-200">임대 포함 {FFP_TIER1_WINTER_MAX_ACQUISITIONS}건</span>,
                    <span className="text-amber-200">-{FFP_TIER1_CHEM_PENALTY}</span>,
                    <span className="text-amber-200">{FFP_TIER1_LOSS_MORALE_EXTRA}단계 더 하락</span>,
                    <strong className="text-amber-300">-{FFP_TIER1_SCORE_PENALTY_PCT}%</strong>,
                  ],
                },
                {
                  key: 'stage2',
                  cells: [
                    <strong className="font-black text-rose-300">2단계</strong>,
                    <span className="text-slate-200">임대 {FFP_TIER2_WINTER_MAX_LOANS}건만</span>,
                    <span className="text-rose-200">-{FFP_TIER2_CHEM_PENALTY}</span>,
                    <span className="text-rose-200">{FFP_TIER2_LOSS_MORALE_EXTRA}단계 더 하락</span>,
                    <strong className="text-rose-300">-{FFP_TIER2_SCORE_PENALTY_PCT}%</strong>,
                  ],
                },
              ]}
            />
            <p className="text-[11px] text-slate-400">
              FFP에 걸리면 드래프트 잔액은 넘어오지 않고 개막 지원금만 받습니다. 자유계약(FA)과 수석코치 선임은 그대로 됩니다.
            </p>
            <GuideRules>
              <GuideRule name="멀티 리그 예산">
                <span className="tabular-nums">체급이 없습니다. 모두 €{DRAFT_BUDGET_CAP_M}M으로 뽑고 15%까지가 1단계입니다.</span>
              </GuideRule>
              <GuideRule name="멀티 리그 이적시장">
                <span className="tabular-nums">
                  이적시장이 세 번 열리고 한 번에 {ATTEMPTS_PER_WINDOW}회씩 돌립니다. 1단계는 {FFP_TIER1_WINDOW1_MAX_ATTEMPTS} /{' '}
                  {FFP_TIER1_WINDOW2_MAX_ATTEMPTS} / {FFP_TIER1_WINDOW3_MAX_ATTEMPTS}회, 2단계는 {FFP_TIER2_WINDOW1_MAX_ATTEMPTS} /{' '}
                  {FFP_TIER2_WINDOW2_MAX_ATTEMPTS} / {FFP_TIER2_WINDOW3_MAX_ATTEMPTS}회로 줄고, 챔피언스리그 특별 이적시장은 둘 다{' '}
                  {FFP_UCL_SPECIAL_MAX_ATTEMPTS}회입니다.
                </span>
              </GuideRule>
            </GuideRules>
          </div>

          {/* 1-4. Carry-over Cash */}
          <div
            id="guide-budget-cash"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title text-[13px]">이적 자금</div>
            <GuideRules>
              <GuideRule name="시즌 1 시작 자금">
                체급별 지원금에 드래프트 잔액의 {Math.round(CLUB_TIER_PROFILES.small.draftCarryRate * 100)}%를 더합니다. 멀티 리그는 €
                {SEASON1_BASE_OPENING_GRANT_M}M에 잔액 전부입니다.
              </GuideRule>
              <GuideRule name="겨울과 여름">겨울 이적시장은 15~25% 비싸고, 여름은 제값입니다.</GuideRule>
              <GuideRule name="역제안까지 계산한 자금">
                이적시장의 [내 자금으로 가능]을 켜면 상대가 20% 더 불러도 살 수 있는 선수만 남습니다.
              </GuideRule>
              <GuideRule name="멀티 리그 트레이드">
                남은 돈을 트레이드 점수로 바꿔 보탭니다. €{CASH_TO_TP_SOFT_CAP_M}M까지는 €1M에 {CASH_TO_TP_RATE}점, 그 위로는{' '}
                {CASH_TO_TP_OVER_CAP_RATE}점입니다.
              </GuideRule>
              <GuideRule name="돈을 많이 걸면">
                €{CASH_STAR_GUARD_RELIEF_THRESHOLD_M}M 이상 보태면 우리가 내주는 선수의 OVR이 1 더 낮아도 됩니다. 클래식이 나올 확률은
                €10M마다 {CASH_LEGEND_CHANCE_PER_10M}%p, 최대 {CASH_LEGEND_CHANCE_MAX_BONUS}%p 오릅니다.
              </GuideRule>
            </GuideRules>
          </div>

          {/* 1-7. The short words the screens use */}
          <div id="guide-budget-words" className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5">
            <div className="hud-title hud-title--sky text-[13px]">자주 나오는 줄임말</div>
            <GuideRules>
              <GuideRule name="OVR">선수의 종합 능력입니다. 시너지, 사기, 부상에 따라 오르내립니다.</GuideRule>
              <GuideRule name="공격 · 중원 · 수비">
                지금 선발로 계산한 라인별 전력입니다. 선수 상세와 능력치 표에서는 ATT, MID, DEF로 적습니다. 전 라인은 셋 모두를 뜻합니다.
              </GuideRule>
              <GuideRule name="SHO, PAS, PAC 등">
                선수의 세부 능력치입니다. 뜻은 [경기·컨디션]의 세부 능력치에 모아 두었습니다.
              </GuideRule>
              <GuideRule name="스태미나와 체력">
                스태미나(STA)는 선수가 타고난 지구력이고, 체력은 지금 남은 힘입니다.
              </GuideRule>
              <GuideRule name="케미">선수끼리의 호흡입니다. 구단이나 국적이 같거나 스타일이 맞는 선수를 붙여 세우면 오릅니다.</GuideRule>
              <GuideRule name="FFP">구단 재정 규정입니다. 드래프트 예산을 넘기면 걸립니다.</GuideRule>
              <GuideRule name="FA">소속 팀이 없는 선수입니다. 이적료 대신 계약금을 냅니다.</GuideRule>
              <GuideRule name="UCL">챔피언스리그입니다.</GuideRule>
              <GuideRule name="R">라운드입니다. 7/38R은 38라운드 가운데 7라운드까지 마쳤다는 뜻입니다.</GuideRule>
              <GuideRule name="xG">기대 득점입니다. 만든 기회라면 보통 몇 골이 나는지를 숫자로 적습니다.</GuideRule>
              <GuideRule name="MOM">그 경기 최고의 선수입니다. 평점이 가장 높은 선수가 됩니다.</GuideRule>
            </GuideRules>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: 전술·파훼 (Tactics, Style, Formations, Roles, Exposure, Impact) */}
      {/* ===================================================================== */}
      {tab === 'tactics' && (
        <div className="space-y-3.5 pb-2 text-xs leading-relaxed text-slate-300">
          {/* 2-1. 5 Tactics & 5-Zone Matchup */}
          <div
            id="guide-tactics-5zone"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title hud-title--sky text-[13px]">팀 전술 5종과 상성</div>
            <GuideTable
              label="팀 전술 5종"
              template="4.5rem 4.5rem 4.5rem 4rem 1fr"
              columns={[
                { label: '전술' },
                { label: '강한 상대' },
                { label: '약한 상대' },
                { label: '점유율' },
                { label: '특징', phone: 'line', hideLabelOnPhone: true },
              ]}
              rows={TACTIC_LIST.map((t) => ({
                key: t.id,
                cells: [
                  <strong className="font-black text-white">{t.shortName}</strong>,
                  <span className="text-emerald-300">{shortTacticName(t.strongAgainst)}</span>,
                  <span className="text-rose-300">{shortTacticName(t.weakAgainst)}</span>,
                  <span className="font-mono text-sky-300">
                    {t.possessionMod > 0 ? `+${t.possessionMod}%` : `${t.possessionMod}%`}
                  </span>,
                  <span className="text-slate-400">{t.description}</span>,
                ],
              }))}
            />
            <p className="text-[11px] text-slate-400">
              전술마다 얻는 구역과 내주는 구역이 있어 어느 하나가 늘 이기지는 않습니다. 우리 선수에게 맞는 전술일수록 잘 통합니다.
            </p>
          </div>

          {/* 2-1b. Team style axes & live orders (v12.60) */}
          <div
            id="guide-tactics-team-style"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title hud-title--sky text-[13px]">팀 스타일과 경기 중 지시</div>
            <p className="text-[11px] text-slate-300">
              팀 스타일은 <strong className="text-white">선수 능력치를 바꾸지 않고</strong> 움직임과 체력만 바꿉니다. 느린 수비진이
              라인을 올리면 뒷공간이 열리고, 체력이 약한 팀이 압박하면 후반에 지칩니다.
            </p>
            <GuideTable
              label="팀 스타일"
              template="5rem 1.3fr 1fr"
              columns={[
                { label: '스타일' },
                { label: '달라지는 것', phone: 'line', hideLabelOnPhone: true },
                { label: '대가', phone: 'line' },
              ]}
              rows={(
                [
                  ['패스', '짧게 하면 가까운 동료의 발밑으로, 길게 하면 뒷공간으로 보냅니다.', '짧으면 압박에 뺏기고, 길면 점유율이 내려갑니다.'],
                  ['공격 폭', '넓히면 풀백과 윙어가 터치라인까지 벌립니다.', '넓으면 중앙이, 좁으면 측면이 빕니다.'],
                  ['템포', '빠르면 수비가 자리 잡기 전에 공격합니다.', '체력을 더 쓰고 경기가 열립니다.'],
                  ['라인·압박', '올리면 더 앞에서, 더 많은 인원이 공을 뺏으러 갑니다.', '높으면 뒷공간과 체력, 낮으면 앞에서 뺏는 공이 줄어듭니다.'],
                  ['자유도', '자리를 바꾸고 1대1 돌파를 더 자주 합니다.', '대형이 흐트러지고 개인 기량을 탑니다.'],
                  ['볼 잃은 뒤', `역압박은 한 단계마다 ${STYLE_TRANSITION_WINDOW_SEC_PER_LEVEL}초 더 되찾으러 가고, 재정비는 곧장 내려옵니다.`, '역압박은 체력과 뒷공간을 내줍니다.'],
                  ['마무리', '과감하면 박스 밖에서도 때리고, 만들어 넣으면 옆으로 한 번 더 내줍니다.', '먼 슈팅은 잘 안 들어가고, 한 번 더 내주면 막힙니다.'],
                  ['코너킥', '박스 경합은 문전에 몰리고, 숏 코너는 짧게 풀어 나옵니다.', '그쪽이 늘 뿐, 다른 방식도 섞입니다.'],
                ] as [string, string, string][]
              ).map(([name, effect, price]) => ({
                key: name,
                cells: [
                  <strong className="font-black text-white">{name}</strong>,
                  <span className="text-slate-300">{effect}</span>,
                  <span className="text-amber-300">{price}</span>,
                ],
              }))}
            />
            <p className="text-[11px] text-slate-300">
              2D 중계에서 <strong className="text-emerald-300">경기 중 지시</strong>를 누르면 다음 장면부터 바뀝니다. 다시 누르면
              풀립니다.
            </p>
            <GuideRules>
              <GuideRule name="점유">천천히, 짧게 돌립니다. 체력을 {extraStaminaPct(resolveLiveFocusStaminaMult('hold'))}% 아끼는 대신 공격 기회가 줄어듭니다.</GuideRule>
              <GuideRule name="위 측면 · 아래 측면">그쪽으로 공과 사람을 모읍니다.</GuideRule>
              <GuideRule name="뒷공간">수비 뒤로 바로 찔러 넣습니다. 성공률이 낮고 역습을 맞기 쉽습니다.</GuideRule>
              <GuideRule name="전방 압박">라인을 올려 앞에서 뺏습니다. 체력을 {extraStaminaPct(resolveLiveFocusStaminaMult('press'))}% 더 씁니다.</GuideRule>
            </GuideRules>
          </div>

          {/* 2-2. Formations */}
          <div
            id="guide-tactics-formations"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title text-[13px] tabular-nums">포메이션 {FORMATION_LIST.length}종</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
              {FORMATION_LIST.map((f) => (
                <div key={f.id} className="rounded-md bg-canvas px-2.5 py-2">
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="font-mono font-black text-white">{f.name}</span>
                    <span className="font-semibold text-emerald-300 whitespace-nowrap">{f.shortTag}</span>
                  </div>
                  <div className="mt-0.5 text-slate-400">{f.description}</div>
                </div>
              ))}
            </div>
          </div>

          {/* 2-2B. Player-Centric Tactics (Roles, Focal Point, Matchup, Set-Piece, Subs) */}
          <div
            id="guide-tactics-player-roles"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title hud-title--sky text-[13px] tabular-nums">
              선수 중심 전술 (역할 {PLAYER_ROLE_IDS.length}종)
            </div>
            <GuideRules>
              <GuideRule name={`개별 역할 (최대 ${MAX_INDIVIDUAL_ROLES}명)`}>
                핵심 능력치 65%, 보조 능력치 35%로 S~D 등급을 매깁니다. 핵심이{' '}
                <strong className="text-rose-300">{BOTTLENECK_THRESHOLD}</strong>보다 낮으면 크게 깎이고, 플레이스타일이 맞으면{' '}
                <strong className="text-emerald-300">+{PLAYSTYLE_AFFINITY_BONUS}</strong>, 어긋나면{' '}
                <strong className="text-rose-300">{PLAYSTYLE_CONFLICT_PENALTY}</strong>점입니다.
              </GuideRule>
              <GuideRule name="역할의 대가">
                오버래핑 윙백은 측면을 살리지만 뒤가 빕니다. 홀딩 앵커나 커버링 스토퍼와 함께 쓰면 뒷공간 부담이 60% 줄어듭니다.
              </GuideRule>
              <GuideRule name="전술과의 어울림">
                역할이 팀 전술, 포메이션과 맞으면 이득이고 어긋나면 손해입니다. 새 역할은 75%로 시작해 선발 3경기면 몸에 뱁니다.
              </GuideRule>
              <GuideRule name="역할로 크는 선수">
                {ROLE_DEV_MAX_ELIGIBLE_AGE}세 이하, OVR {ROLE_DEV_MAX_ELIGIBLE_OVR} 이하 선수는 역할을 맡아 뛰면 핵심 능력치가
                오릅니다(한 시즌 최대 +{ROLE_DEV_SEASON_STAT_CAP}). {ROLE_MASTERY_MIN_MATCHES}경기 이상 평균 평점{' '}
                {ROLE_MASTERY_MIN_AVG_RATING.toFixed(2)}을 지키며 활약을 쌓으면 플레이스타일도 하나 얻습니다.
              </GuideRule>
              <GuideRule name="공격 중심축">
                피니시, 플레이메이킹, 측면 크랙 가운데 하나를 한 선수에게 맡깁니다. 공이 그에게 몰리는 대신 체력을{' '}
                {extraStaminaPct(FOCAL_POINT_STAMINA_MULT)}% 더 쓰고, 감독 OVR {AI_ACE_MARK_MIN_OVR} 이상인 팀은 전담 마크를
                붙입니다.
              </GuideRule>
              <GuideRule name="수비 중심축">
                <strong className="text-sky-300">라인 지휘</strong>는 체력을{' '}
                {extraStaminaPct(DEFENSIVE_FOCAL_STAMINA_MULT.line_marshal)}%,{' '}
                <strong className="text-sky-300">방파제</strong>는{' '}
                {extraStaminaPct(DEFENSIVE_FOCAL_STAMINA_MULT.breakwater)}% 더 씁니다. 전담 마크는 받지 않습니다.
              </GuideRule>
              <GuideRule name="읽히는 중심축">
                같은 중심축을 <strong className="text-rose-300">{FOCAL_STREAK_READ_THRESHOLD}경기 연속</strong> 쓰면 감독 OVR{' '}
                {FOCAL_STREAK_READ_MIN_OVR} 이상인 팀이 읽습니다. 효과가 35~65% 줄어듭니다.
              </GuideRule>
              <GuideRule name="키커와 교체">
                PK, 직접 프리킥, 코너킥 키커를 추천 명단에서 고릅니다. 교체는 빈도와 우선순위를 정하고, 빼지 않을 선수를{' '}
                {MAX_PROTECTED_PLAYERS}명까지 잠급니다(체력이 {PROTECTED_STAMINA_OVERRIDE_THRESHOLD}% 밑이면 풀림).
              </GuideRule>
              <GuideRule name="골키퍼 역할">
                <strong className="text-cyan-200">스위퍼 키퍼</strong>는 박스 밖까지 나와 뒷공간을 끊습니다.{' '}
                <strong className="text-indigo-200">라인 샷스토퍼</strong>는 골라인을 지키며 반사 선방을 노립니다.
              </GuideRule>
              <GuideRule name="상대 선수별 역할">
                경기 전 상대 정보에서 상대가 쓸 역할과 중심축을 봅니다. [카운터 설정]을 누르면 맞설 선수와 역할을 바로 고릅니다.
              </GuideRule>
            </GuideRules>
            <div className="grid grid-cols-1 gap-2 text-[11px] sm:grid-cols-2">
              {(
                [
                  [PLAYER_ROLE_DEFINITIONS.false_nine.name, '2선으로 내려와 센터백을 끌어냅니다. 그 틈으로 윙어가 파고듭니다.'],
                  [
                    PLAYER_ROLE_DEFINITIONS.box_to_box.name,
                    `양쪽 박스를 오가며 늦게 뛰어듭니다. 체력을 ${extraStaminaPct(PLAYER_ROLE_DEFINITIONS.box_to_box.staminaMult)}% 더 씁니다.`,
                  ],
                  [PLAYER_ROLE_DEFINITIONS.shadow_striker.name, '공격수 뒤에서 늦게 박스로 들어가 흐른 공을 때립니다.'],
                  [PLAYER_ROLE_DEFINITIONS.tuck_in_fb.name, '반대편 풀백이 올라가면 안으로 좁혀 스리백을 만듭니다.'],
                ] as [string, string][]
              ).map(([name, note]) => (
                <div key={name} className="rounded-md bg-canvas px-2.5 py-2">
                  <div className="font-bold text-sky-200">{name}</div>
                  <div className="mt-0.5 text-slate-400">{note}</div>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-400">
              나머지 역할과 상성은 전술실의 선수 중심 전술에서 [역할·상성 가이드]를 누르면 나옵니다.
            </p>
          </div>

          {/* 2-3. 8-Match Exposure Tempo & Danger-Only Alert */}
          <div
            id="guide-tactics-exposure"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title hud-title--crimson text-[13px]">전술 노출도</div>
            <p className="text-[11px] text-slate-300 tabular-nums">
              최근 {ADAPTATION_HISTORY_WINDOW}경기에 같은 포메이션과 전술을 쓸수록 오릅니다. 둘 중{' '}
              <strong className="text-emerald-300">하나만 바꿔도</strong> 크게 내려가지만, 바로 되돌리면 다시 올라갑니다.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] tabular-nums">
              <div className="rounded-md bg-emerald-500/8 p-2.5">
                <div className="font-black text-emerald-300">낮음 (0~{EXPOSURE_WARNING_THRESHOLD - 1})</div>
                <div className="mt-0.5 text-slate-300">연속 1~4경기. 상대가 거의 눈치채지 못합니다.</div>
              </div>
              <div className="rounded-md bg-amber-500/8 p-2.5">
                <div className="font-black text-amber-300">
                  주의 ({EXPOSURE_WARNING_THRESHOLD}~{EXPOSURE_DANGER_THRESHOLD - 1})
                </div>
                <div className="mt-0.5 text-slate-300">연속 5~7경기. 전술실에 표시가 뜨고 상대가 맞춰 나오기 시작합니다.</div>
              </div>
              <div className="rounded-md bg-rose-500/8 p-2.5">
                <div className="font-black text-rose-300">파훼 경계 ({EXPOSURE_DANGER_THRESHOLD}+)</div>
                <div className="mt-0.5 text-slate-300">
                  연속 {ADAPTATION_HISTORY_WINDOW}경기쯤. 처음 들어설 때 알림 창이 한 번 뜹니다.
                </div>
              </div>
            </div>
            <GuideRules>
              <GuideRule name="전술 분석 코치">
                노출도가 {Math.round(COACH_ADAPTATION_MITIGATION * 100)}% 덜 쌓입니다.
              </GuideRule>
              <GuideRule name="[코치 변주]">
                경기를 건너뛸 때 노출도가 {SKIP_AUTO_VARIATION_TRIGGER} 이상이면 수석코치가 덜 읽힌 전술로 바꾸고 결과 창에 적습니다.
                경기 탭의 전술 줄이나 [연속 스킵] 창에서 [코치 변주 켬]을 누르면 꺼집니다.
              </GuideRule>
            </GuideRules>
          </div>

          {/* 2-4. Tiered Counter Impact */}
          <div
            id="guide-tactics-impact"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title hud-title--crimson text-[13px]">상대가 전술을 읽었을 때</div>
            <p className="text-[11px] text-slate-300 tabular-nums">
              노출도 {COUNTER_SEVERITY_START}부터 타격이 조금씩 커져 {COUNTER_SEVERITY_FULL}에서 가장 큽니다. 전술이 읽힌 경기에는 2D 중계
              스코어보드 위에 <strong className="text-rose-200">파훼 칩</strong>이 뜹니다.
            </p>
            <GuideTable
              label="상대 감독 OVR별 파훼"
              template="6rem 6rem 6rem 1fr"
              columns={[
                { label: '감독 OVR' },
                { label: `${GUIDE_COUNTER_STREAKS[0]}경기 연속` },
                { label: `${GUIDE_COUNTER_STREAKS[1]}경기 연속` },
                { label: `${GUIDE_COUNTER_STREAKS[1]}경기째 전력`, phone: 'line' },
              ]}
              rows={COUNTER_ROWS.map((row, i) => {
                const tone = ['text-slate-300', 'text-amber-200', 'text-rose-200', 'text-rose-300'][i];
                return {
                  key: String(row.ovr),
                  cells: [
                    <strong className={`font-black ${tone}`}>
                      <span className="sm:hidden">감독 OVR </span>
                      {row.ovr}
                    </strong>,
                    <span className={tone}>{row.chances[0]}%</span>,
                    <span className={`font-bold ${tone}`}>{row.chances[1]}%</span>,
                    <span className="text-slate-300">
                      공격 {row.att.toFixed(1)}, 중원 {row.mid.toFixed(1)}, 수비 {row.def.toFixed(1)}
                    </span>,
                  ],
                };
              })}
            />
            <p className="text-[11px] text-slate-400">
              퍼센트는 상대가 전술을 바꿔 나올 확률이고, 노출도는 {GUIDE_COUNTER_STREAKS[0]}경기 연속이면{' '}
              {GUIDE_COUNTER_EXPOSURES[0]}, {GUIDE_COUNTER_STREAKS[1]}경기 연속이면 {GUIDE_COUNTER_EXPOSURES[1]}입니다. 가장 심하게 읽히면 점유율이 {ADAPTATION_MAX_POSSESSION_PENALTY}%, 우리 xG가{' '}
              {ADAPTATION_MAX_USER_XG_PENALTY.toFixed(2)} 내려가고 상대 xG가 {ADAPTATION_MAX_AI_XG_BONUS} 오릅니다. 8경기를 넘기면 더
              커져 14경기 연속이면 1.35배가 됩니다.
            </p>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: 스쿼드·각성 (Position Fit, Chemistry, Managers, Awakening)       */}
      {/* ===================================================================== */}
      {tab === 'squad' && (
        <div className="space-y-3.5 pb-2 text-xs leading-relaxed text-slate-300">
          {/* 3-1. Position Fit */}
          <div
            id="guide-squad-position"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title text-[13px]">포지션 적합도</div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px] tabular-nums">
                <thead className="border-b border-line-strong text-slate-500">
                  <tr>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">어디에 세우면</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">OVR</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">토탈 풋볼 감독</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {(
                    [
                      ['주포지션 (여러 개면 모두)', '0', '0', 'text-emerald-300'],
                      ['부포지션', '-3', '0', 'text-amber-300'],
                      ['같은 라인 (예: CB를 LB로)', '-6', '-1', 'text-orange-300'],
                      ['다른 라인', '-15', '-4', 'text-rose-300'],
                    ] as [string, string, string, string][]
                  ).map(([where, loss, total, tone]) => (
                    <tr key={where}>
                      <td className="px-2.5 py-2 font-bold text-slate-200 whitespace-nowrap">{where}</td>
                      <td className={`px-2.5 py-2 font-mono font-black ${tone}`}>{loss}</td>
                      <td className="px-2.5 py-2 font-mono text-slate-300">{total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-slate-400">토탈 풋볼 감독이라도 골키퍼 자리에는 골키퍼를 세워야 합니다.</p>
          </div>

          {/* 3-2. 4-Color Synergy & Team Chemistry (0~100) */}
          <div
            id="guide-squad-chemistry"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title text-[13px]">시너지와 팀 케미</div>
            <p className="text-[11px] text-slate-300 tabular-nums">
              붙어 선 두 선수가 조건에 맞으면 선이 하나씩 이어집니다. 한 선수에게 2 / 4 / 8선이 모이면 OVR이{' '}
              <strong className="whitespace-nowrap text-emerald-300">+1 / +2 / +3</strong>, 감독 궁합이면 1이 더 오릅니다.
            </p>
            <div>
              <table className="w-full text-left text-[11px] tabular-nums">
                <thead className="border-b border-line-strong text-slate-500">
                  <tr>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">선</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">조건</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">팀 케미 몫</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {(
                    [
                      ['구단', 'bg-emerald-400', '지금 같은 팀이거나 예전에 같은 팀에 있던 사이', TEAM_CHEMISTRY_LINE_WEIGHTS.club],
                      [
                        '성골',
                        'bg-slate-100',
                        `우리 유스 출신이 같은 유스 출신, ${HOMEGROWN_MENTOR_MIN_AGE}세 이상 OVR ${HOMEGROWN_MENTOR_MIN_OVR}+ 선배, 함께 감독 궁합이 맞는 동료와 이웃할 때`,
                        TEAM_CHEMISTRY_LINE_WEIGHTS.homegrown,
                      ],
                      ['국적', 'bg-sky-400', '국적이 같은 선수끼리', TEAM_CHEMISTRY_LINE_WEIGHTS.nation],
                      ['스타일', 'bg-amber-400', `서로 돕는 스타일 ${COMPLEMENTARY_STYLE_PAIRS.length}쌍`, TEAM_CHEMISTRY_LINE_WEIGHTS.style],
                      [`${ELITE_PAIR_MIN_OVR}+`, 'bg-purple-400', `둘 다 기본 OVR ${ELITE_PAIR_MIN_OVR} 이상`, TEAM_CHEMISTRY_LINE_WEIGHTS.elite],
                    ] as [string, string, string, number][]
                  ).map(([name, dot, rule, weight]) => (
                    <tr key={name}>
                      <td className="px-2.5 py-2 font-bold text-slate-100 whitespace-nowrap">
                        <span className={`mr-1.5 inline-block h-2 w-2 rounded-full align-middle ${dot}`} aria-hidden="true" />
                        {name}
                      </td>
                      <td className="px-2.5 py-2 text-slate-300">{rule}</td>
                      <td className="px-2.5 py-2 font-mono text-slate-300">{weight}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <GuideRules>
              <GuideRule name="팀 케미 (0~100)">
                선이 많을수록 오릅니다. {TEAM_CHEMISTRY_NEUTRAL_SCORE}점을 넘으면 팀 전력이 최대 +{TEAM_CHEMISTRY_ORG_BONUS_CAP} 오르고,
                모자라면 최대 {TEAM_CHEMISTRY_MIN_BONUS}까지 내려갑니다.
              </GuideRule>
            </GuideRules>
          </div>

          {/* 3-3. Manager Traits */}
          <div
            id="guide-squad-managers"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title hud-title--gold text-[13px] tabular-nums">감독 특성 {MANAGER_TRAIT_LIST.length}종</div>
            <p className="text-[11px] text-slate-300">
              전술형 감독은 자기 축구에 맞는 선수가 모일수록 강해집니다. 스페셜리스트 감독은 하프타임이나 강팀전처럼 정해진 상황에서
              강해집니다. 전 라인은 공격, 중원, 수비 모두를, xG는 기대 득점을 뜻합니다.
            </p>
            {(
              [
                ['전술형', builderTraits, 'text-sky-300'],
                ['스페셜리스트', specialistTraits, 'text-amber-300'],
              ] as const
            ).map(([label, traits, tone]) => (
              <div key={label}>
                <div className={`text-[11px] font-bold tabular-nums ${tone}`}>
                  {label} {traits.length}종
                </div>
                <div className="grid grid-cols-1 gap-x-5 text-[11px] sm:grid-cols-2">
                  {traits.map((m) => (
                    <div key={m.id} className="border-b border-line py-2">
                      <div className="font-black text-white">{m.name}</div>
                      <div className="mt-0.5 text-slate-400">{m.effectSummary}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* 3-4. Permanent Potential Awakening */}
          <div
            id="guide-squad-awakening"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title hud-title--crimson text-[13px]">훈련장과 영구 각성</div>
            <p className="text-[11px] text-slate-300">
              각성한 선수는 OVR과 세부 능력치가 영구히 오릅니다. 한 시즌에 0~3명쯤이고, 선수마다 한 번뿐입니다.
            </p>
            <GuideRules>
              <GuideRule name="1. 훈련 투입">
                OVR {FOCUSED_DEVELOPMENT_MAX_OVR} 이하 현역을 {MAX_FOCUSED_DEVELOPMENT_PLAYERS}명까지 훈련장에 보냅니다. 경기에 내보내면 숙련도가 쌓입니다.
              </GuideRule>
              <GuideRule name="2. 잠재력 꿈틀">
                숙련도가 100%가 되고 조건까지 맞으면 ⚡꿈틀이 뜹니다. 조건이 모자라면 95%에서 멈춥니다.
              </GuideRule>
              <GuideRule name="3. 각성">
                꿈틀이 온 선수가 강팀 상대 높은 평점, MOM, 연속 공격포인트(수비와 GK는 무실점)를 남기면 각성할 기회가 옵니다. 시너지와 감독 궁합이 좋을수록 잘 되고, 한 번에 최대 68%입니다.
              </GuideRule>
              <GuideRule name="빨리 크는 조건">
                시너지 {AWAKENING_FULL_SYNERGY_MIN_LINES}선 이상, OVR {FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR} 이하, 감독 궁합입니다. 제자리 선발이어야 제 속도로 쌓입니다.
              </GuideRule>
              <GuideRule name="훈련에 안 넣은 선수">
                리그 MVP급으로 활약하면 드물게 각성합니다. 시즌 {AWAKENING_MIN_SEASON_MATCH}경기, 개인 {AWAKENING_MIN_APPEARANCES}경기를
                넘긴 뒤부터입니다.
              </GuideRule>
            </GuideRules>
            <div className="grid grid-cols-3 gap-1.5 text-center text-[11px] tabular-nums">
              <div className="rounded-md bg-emerald-500/8 px-2 py-2">
                <div className="font-bold text-emerald-300">셋 다 맞으면</div>
                <div className="font-mono font-black text-white">{AWAKENING_PACE_MATCHES.full}경기</div>
                <div className="text-slate-400">유스 {AWAKENING_PACE_MATCHES.homegrownFull}</div>
              </div>
              <div className="rounded-md bg-sky-500/8 px-2 py-2">
                <div className="font-bold text-sky-300">둘이 맞으면</div>
                <div className="font-mono font-black text-white">{AWAKENING_PACE_MATCHES.pair}경기</div>
                <div className="text-slate-400">유스 {AWAKENING_PACE_MATCHES.homegrownPair}</div>
              </div>
              <div className="rounded-md bg-canvas px-2 py-2">
                <div className="font-bold text-slate-300">하나 이하면</div>
                <div className="font-mono font-black text-white">120경기 이상</div>
                <div className="text-slate-400">95%에서 멈춤</div>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px] tabular-nums">
                <thead className="border-b border-line-strong text-slate-500">
                  <tr>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">선수 OVR</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">각성하면</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">각성 확률</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {(
                    [
                      ['76 이하', `+6~+${AWAKENING_MAX_GAIN}`, '×2.3', 'text-emerald-300'],
                      ['77~79', `+5~+${AWAKENING_MAX_GAIN}`, '×2.0', 'text-emerald-300'],
                      ['80~81', '+4~+9', '×1.65', 'text-emerald-300'],
                      ['82~83', '+3~+7', '×1.4', 'text-sky-300'],
                      ['84', '+3~+6', '×1.4', 'text-sky-300'],
                      [`85~${AWAKENING_SUPERSTAR_OVR_THRESHOLD - 1}`, `+${AWAKENING_MIN_GAIN}~+4`, '×0.78', 'text-amber-300'],
                      [
                        `${AWAKENING_SUPERSTAR_OVR_THRESHOLD} 이상`,
                        `최대 +${AWAKENING_SUPERSTAR_MAX_GAIN} (OVR ${AWAKENING_OVR_HARD_CAP}까지)`,
                        `×${AWAKENING_SUPERSTAR_RATE_MULT}`,
                        'text-rose-300',
                      ],
                      ['시대별 클래식', '각성 안 함', '-', 'text-slate-500'],
                    ] as [string, string, string, string][]
                  ).map(([band, gain, rate, tone]) => (
                    <tr key={band}>
                      <td className="px-2.5 py-1.5 font-bold text-slate-200 whitespace-nowrap">{band}</td>
                      <td className="px-2.5 py-1.5 font-mono text-slate-100 whitespace-nowrap">{gain}</td>
                      <td className={`px-2.5 py-1.5 font-mono font-bold whitespace-nowrap ${tone}`}>{rate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <GuideRules>
              <GuideRule name="여럿이 각성하면">
                한 시즌에 각성한 선수가 늘수록 다음 각성이 어려워집니다. 2명째 ×{AWAKENING_SECOND_COUNT_MULT}, 3명째 ×
                {AWAKENING_THIRD_COUNT_MULT}, 4명째 ×{AWAKENING_FOURTH_PLUS_MULT}이고 한 시즌에 {AWAKENING_MAX_VALID_PER_TEAM}명까지입니다.
              </GuideRule>
              <GuideRule name="이어지는 게이지">
                시즌이 끝날 때 못 채운 숙련도의 {Math.round(AWAKENING_SEASON_CARRY_RATIO * 100)}%(최대 {AWAKENING_SEASON_CARRY_CAP})가 다음
                시즌으로 넘어갑니다.
              </GuideRule>
              <GuideRule name="드래프트의 포텐↑ 표시">
                후보를 선발 자리에 올려 보면 뜹니다. OVR 84 이하이고 제자리, 감독 궁합, 시너지가 맞는 선수입니다.
              </GuideRule>
              <GuideRule name="[성장 기록]">
                능력치 성장, 스타일 획득, 각성을 선수마다 최근 40건까지 봅니다. 선수 상세 창에도 있습니다.
              </GuideRule>
            </GuideRules>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: 이적·코치 (Transfer Market, Free Agents, Staff Coaches)        */}
      {/* ===================================================================== */}
      {tab === 'transfer' && (
        <div className="space-y-3.5 pb-2 text-xs leading-relaxed text-slate-300">
          {/* 4-1. Transfer Market Rules */}
          <div
            id="guide-transfer-rules"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title hud-title--sky text-[13px]">이적시장이 열리면</div>
            <p className="text-[11px] text-slate-300 tabular-nums">
              시즌 중에는 겨울에 한 번 열립니다(20팀 리그 19R, 18팀 리그 17R). 시즌이 끝나면 여름 이적시장이 열립니다.
            </p>
            <GuideRules>
              <GuideRule name="구단과 협상">
                5대 리그 {transferClubCount}구단의 선수를 삽니다. 상대가 값을 {COUNTER_OFFER_MIN_MARKUP_PCT}~{COUNTER_OFFER_MAX_MARKUP_PCT}%
                올려 부를 수 있고, 판매 불가 선수는 팔지 않습니다.
              </GuideRule>
              <GuideRule name="할인 매물과 임대">
                팀에 불만을 품은 선수는 20~30% 쌉니다. OVR 82~86 선수는 시장가의 12~15%로 6개월 빌립니다(겨울 {WINTER_MAX_LOANS}명까지).
              </GuideRule>
              <GuideRule name="선수 팔기">
                사겠다는 구단이 있어야 팔립니다. 아무도 없으면 OVR {QUICK_SALE_MIN_OVR} 이상 선수를 한 번{' '}
                {QUICK_SALE_DISCOUNT_PCT}% 싸게 넘깁니다. 빅클럽은 가끔 25~40%를 더 부릅니다.
              </GuideRule>
              <GuideRule name={<span className="text-rose-300">하이재킹</span>}>
                영입 직전에 라이벌 구단이 8~15% 더 부르고 끼어듭니다. 일반 선수는 8~12%, 인기 선수는 28~42% 확률입니다. 상대의 역제안을
                받아들이면 끼어들지 않습니다.
              </GuideRule>
              <GuideRule name="인원 맞추기">
                겨울 시장이 열린 동안은 14~18명이면 됩니다. 닫을 때는 16명이고 골키퍼가 한 명 이상이어야 합니다. 돈이 없으면 €0 자유계약으로
                채웁니다.
              </GuideRule>
              <GuideRule name="새로 온 선수">
                시즌 중에 온 선수는 3경기 동안 시너지가 절반이고 OVR이 1 낮습니다. 기록은 구단별로 따로 남습니다.
              </GuideRule>
              <GuideRule name="떠난 선수">
                다음 시즌이 끝날 때까지 FA, 할인 매물, 임대 명단에 나오지 않습니다. 새 구단에 제값을 주면 데려올 수 있습니다.
              </GuideRule>
              <GuideRule name="여름 이적시장">
                임대 선수가 먼저 돌아간 뒤 열립니다. 방금 산 선수는 같은 시장에서 되팔 수 없고, €0 방출만 됩니다.
              </GuideRule>
              <GuideRule name="미리 도는 소문">
                시장이 열리기 4~5라운드 전부터 불만설과 스카우트 기사가 뉴스에 뜹니다. 기사에 나온 선수가 실제로 시장에 나오고,
                여름에는 특집의 [할인 매물]에서 기사에 적힌 할인율로 삽니다.
              </GuideRule>
              <GuideRule name="리그가 끝나면">이적시장 없이 바로 챔피언스리그 본선으로 갑니다.</GuideRule>
              <GuideRule name="멀티 리그">
                이적시장이 세 번 열리고, 룰렛으로 나온 구단과 선수를 맞바꿉니다. 클래식은 {transferLegendPct}% 확률로 나옵니다.
              </GuideRule>
            </GuideRules>

            <div className="hud-title pt-1 text-[13px]">언제든 여는 [FA 영입]</div>
            <p className="text-[11px] text-slate-300 tabular-nums">
              자유계약(FA) 선수는 시즌마다 {MAX_ALWAYS_FA_SIGNINGS_PER_SEASON}명까지 데려옵니다. FFP 2단계여도 됩니다.
            </p>
            <GuideTable
              label="자유계약 선수"
              template="7rem 5rem 8rem 1fr"
              columns={[
                { label: '선수' },
                { label: 'OVR' },
                { label: '계약금' },
                { label: '알아 둘 것', phone: 'line', hideLabelOnPhone: true },
              ]}
              rows={(
                [
                  ['일반', `${ALWAYS_FA_GENERAL_MIN_OVR}~${ALWAYS_FA_GENERAL_MAX_OVR}`, '€2~8M', '늘 몇 명씩 있습니다'],
                  ['긴급', `${ALWAYS_FA_EMERGENCY_FREE_MIN_OVR}~${ALWAYS_FA_EMERGENCY_FREE_MAX_OVR}`, '€0', '1~2명'],
                  ['노장', `${ALWAYS_FA_VET_MIN_OVR}~${ALWAYS_FA_VET_MAX_OVR}`, '€8~11M', `${ALWAYS_FA_RARE_VET_MIN_AGE}세 이상, 2명까지`],
                  ['불화로 나온 스타', `${FA_DRAMA_MIN_OVR}~${FA_DRAMA_MAX_OVR}`, '€16~26M', '뉴스에 먼저 나오고, 사기가 두 단계 낮은 채로 옵니다'],
                  ['방출된 선수', '82 이상', '시장가의 38~44%', '최소 €14M'],
                ] as [string, string, string, string][]
              ).map(([kind, ovr, fee, note]) => ({
                key: kind,
                cells: [
                  <strong className="text-slate-100">{kind}</strong>,
                  <span className="font-mono text-slate-200">{ovr}</span>,
                  <span className="font-mono text-emerald-300">{fee}</span>,
                  <span className="text-slate-400">{note}</span>,
                ],
              }))}
            />
          </div>

          {/* 4-2. Staff Coaches Catalog */}
          <div
            id="guide-transfer-coaches"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title text-[13px] tabular-nums">수석코치 {STAFF_COACH_LIST.length}종</div>
            <p className="text-[11px] text-slate-300">
              겨울 이적시장(20팀 리그 19R, 18팀 리그 17R)에 분야마다 한 명씩 세 명이 추천됩니다. 그중 한 명을 데려오면 시즌이 끝날 때까지 함께
              합니다.
            </p>
            <GuideRules>
              <GuideRule name={<span className="text-sky-200">전술 특화 5종</span>}>
                그 전술을 쓰면 공격, 중원, 수비가 {STAFF_COACH_TACTIC_OVR_LIFT}씩 오릅니다.
              </GuideRule>
              <GuideRule name={<span className="text-emerald-200">라인 강화 3종</span>}>
                맡은 라인이 {STAFF_COACH_LINE_LIFT} 오릅니다.
              </GuideRule>
              <GuideRule name={<span className="text-amber-200">전술 분석</span>}>
                전술 노출도가 {Math.round(COACH_ADAPTATION_MITIGATION * 100)}% 덜 쌓이고, 상성에서 앞설 때 이득이{' '}
                {STAFF_COACH_TACTIC_MATCHUP_MULT}배가 됩니다.
              </GuideRule>
              <GuideRule name={<span className="text-amber-200">라커룸 · 케미</span>}>
                팀 케미가 {STAFF_COACH_CHEM_LIFT} 오르고, 졌을 때 사기 하락을 {STAFF_COACH_MORALE_DEFENSE}단계 막습니다.
              </GuideRule>
              <GuideRule name={<span className="text-amber-200">체력 · 교체</span>}>
                65분부터 체력 소모가 {Math.round(STAFF_COACH_LATE_STAMINA_REDUCTION * 100)}% 줄고, 후반에 들어간 선수의 OVR이{' '}
                {STAFF_COACH_SUB_OVR_LIFT} 오릅니다(교체 카드의 귀재 감독이면 {STAFF_COACH_SUB_COMBINED_CAP}).
              </GuideRule>
              <GuideRule name={<span className="text-amber-200">육성</span>}>
                OVR {STAFF_COACH_DEV_MAX_BASE_OVR} 이하 선수의 OVR이 {STAFF_COACH_DEV_OVR_LIFT} 오르고, 각성 확률이{' '}
                {STAFF_COACH_DEV_AWAKENING_MULT}배, 훈련 속도가 {STAFF_COACH_DEV_FOCUSED_TRAINING_MULT}배가 됩니다.
              </GuideRule>
            </GuideRules>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {STAFF_COACH_LIST.map((coach) => (
                <div key={coach.id} className="rounded-md bg-canvas p-2.5 flex items-center gap-2.5">
                  <div className="flex h-12 w-11 shrink-0 items-center justify-center rounded-md bg-raised overflow-hidden">
                    <PixelManagerAvatar
                      avatar={coach.avatar}
                      clubPrimaryColor={coach.clubPrimaryColor}
                      clubSecondaryColor={coach.clubSecondaryColor}
                      size={36}
                      pose="default"
                    />
                  </div>
                  <div className="min-w-0 flex-1 text-[11px]">
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-black text-white truncate">{coach.name}</span>
                      <span className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">
                        {STAFF_COACH_CATEGORY_LABELS[coach.category]}
                      </span>
                    </div>
                    <div className="mt-0.5 font-bold text-emerald-300">{coach.shortBadge}</div>
                    {coach.tacticId && (
                      <div className="text-[10px] text-sky-300/90">대상: {TACTICS[coach.tacticId]?.shortName}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: 경기·컨디션 (2D Broadcast, Condition/Morale/Injury, Attributes) */}
      {/* ===================================================================== */}
      {tab === 'match' && (
        <div className="space-y-3.5 pb-2 text-xs leading-relaxed text-slate-300">
          {/* 5-1. 2D Broadcast & Live Auto-Progress */}
          <div
            id="guide-match-broadcast"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title hud-title--sky text-[13px]">2D 중계와 자동진행</div>
            <GuideRules>
              <GuideRule name="직접 지휘">
                2D 중계로 보면서 전술과 교체를 바꿉니다. 배속은 1배, 2배, 4배입니다.
              </GuideRule>
              <GuideRule name="부딪치는 장면">
                슛, 태클, 선방, 골에서 화면이 짧게 멈칫합니다. 1배속에서 가장 크고 2배속에서는 약하며, 4배속이거나 기기에서
                [동작 줄이기]를 켜면 멈칫하지 않습니다. 결과에는 영향이 없습니다.
              </GuideRule>
              <GuideRule name="자동진행">
                한 경기를 5초, 7초, 9초로 보여 주고 3초 쉬었다 넘어갑니다. 쉬는 동안 전술을 고치면 다음 경기부터 쓰고, 도중에 2D
                중계로 들어가도 됩니다.
              </GuideRule>
              <GuideRule name="경기 종료">
                이겼는지 졌는지와 골 넣은 선수, MOM, 내 팀에서 평점이 높은 세 명이 나옵니다. [결과 확정]을 눌러야 기록됩니다.
              </GuideRule>
              <GuideRule name="내 전술이 한 일">
                종료 화면의 마지막 줄에서 상대와 견줍니다. 점유율은 원터치 패스, 역습은 수비 뒤를 노린 공격, 압박은 상대 진영에서
                뺏은 공, 측면은 크로스와 컷백과 넓게 벌린 공격을 셉니다. 하프타임에 전술을 바꾸면 바꾼 뒤부터 셉니다.
              </GuideRule>
              <GuideRule name="골 표시">
                선제골, 동점골, 역전골 같은 흐름과 역습, 컷백(골라인 가까이에서 뒤로 내준 공), 흘러나온 공처럼 골이 나온 과정을
                함께 적습니다. 칩슛, 1대1, 헤더처럼 마무리에 이름이 있으면 그 이름이 먼저입니다. 종료 화면의 결승골은 마지막 동점을 깬 골입니다.
              </GuideRule>
              <GuideRule name="순위 변화">
                리그 경기를 건너뛰거나 [즉시 결과 보기]로 끝내면 결과 창에 나옵니다. 끝까지 본 경기는 시즌 화면의 순위 옆에서
                확인합니다.
              </GuideRule>
              <GuideRule name="저절로 멈출 때">컵 경기, 빅매치, 이적시장 앞에서 멈춥니다. 선수가 다쳐도 멈춥니다.</GuideRule>
            </GuideRules>

            <div className="hud-title pt-1 text-[13px]">경기 중에 할 수 있는 일</div>
            <GuideRules>
              <GuideRule name="하프타임">
                45분에 전술을 바꾸고 선수를 교체합니다. 교체는 한 경기에 {MAX_MATCH_SUBS}명, 연장에 가면 한 명 더입니다.
              </GuideRule>
              <GuideRule name="후반 교체">
                아래 선수 카드를 누르면 그 자리에 맞는 벤치 선수가 나옵니다. 한 번 더 누르면 교체합니다.
              </GuideRule>
              <GuideRule name="템포와 지시">
                [잠그기], [균형], [총공세]로 흐름을 바꾸고, 점유나 뒷공간 같은 지시를 하나 겁니다. 진행 중이던 공격은 끝까지 가고 그
                뒤부터 바뀝니다.
              </GuideRule>
              <GuideRule name="1:1 마크">
                상대 에이스에게 한 명을 붙입니다. 에이스가 골과 찬스에 끼는 몫이 최대 74% 줄고, 마크맨은 체력을 32% 더 씁니다.
              </GuideRule>
              <GuideRule name="격려">
                팀은 {TEAM_ENCOURAGE_COOLDOWN_MIN}분 간격으로 {TEAM_ENCOURAGE_MAX}번, 선수는{' '}
                {PLAYER_ENCOURAGE_COOLDOWN_MIN}분 간격으로 {PLAYER_ENCOURAGE_MAX}번까지입니다. 팀 격려는 {ENCOURAGE_EFFECT_MINUTES}분
                이어집니다.
              </GuideRule>
              <GuideRule name="수석코치의 제안">
                {ADVISOR_WINDOW_FROM}~{ADVISOR_WINDOW_TO}분에 지치거나 경고를 받은 선수의 교체를 권합니다. 경기는 멈추지 않고,
                [75분 자동 정지]를 켜면 그때 한 번 멈춥니다.
              </GuideRule>
              <GuideRule name="우리 감독의 능력 등급">
                전술 지휘, 동기 부여, 위기 관리 등급이 높을수록 지시, 격려, 템포가 잘 먹힙니다. 등급은 스쿼드 화면의 [감독·효과]에
                있습니다.
              </GuideRule>
              <GuideRule name="[?]">
                지시마다 얻는 것과 잃는 것을 보여 줍니다. 싱글플레이 경기는 그동안 멈춥니다.
              </GuideRule>
              <GuideRule name="작전 성과">
                경기가 끝나면 흐름을 가장 크게 바꾼 지시와 교체를 {INTERVENTION_REPORT_MAX}개까지 짚어 줍니다. 앞뒤{' '}
                {INTERVENTION_WINDOW_MIN}분의 찬스를 함께 봅니다.
              </GuideRule>
            </GuideRules>

            <div className="border-t border-line">
              <GuideFold title="골, 카드, 연장은 어떻게 정해지나">
                <GuideRules>
                  <GuideRule name="경기장에서 갈리는 결과">
                    싱글플레이 2D 경기의 골, 선방, 카드는 미리 정해져 있지 않습니다. 화면에서 본 그대로 스코어와 기록에 남습니다.
                  </GuideRule>
                  <GuideRule name="공격 횟수">
                    양 팀 전력으로 정해집니다. 앞쪽에서 공을 오래 가질수록 자주 공격하고, 좋은 골키퍼를 만나면 더 많이 두드려야 골이
                    납니다.
                  </GuideRule>
                  <GuideRule name="선수 자신감">
                    골, 도움, 선방으로 자신감이 붙은 선수는 더 자주 때리고 돌파합니다. 실수한 선수는 패스로 풀어 갑니다.
                  </GuideRule>
                  <GuideRule name="중간에 들어오면">
                    문자 중계를 보다 2D로 들어오면 앞의 기록은 남고, 그 뒤부터 경기장에서 갈립니다.
                  </GuideRule>
                  <GuideRule name="중간에 나가면">본 데까지는 그대로 남고, 남은 시간은 계산한 결과만 나옵니다.</GuideRule>
                  <GuideRule name="다시 불러오면">
                    경기 도중 새로고침해도 결과를 새로 뽑지 않습니다. 본 데까지는 그대로 남고, 나머지를 마저 치른 결과가 창으로 나옵니다.
                  </GuideRule>
                  <GuideRule name="연장전도 경기장에서">
                    90분의 점수와 기록에서 이어집니다. 120분에도 같으면 승부차기로 가고, 퇴장당한 선수는 차지 않습니다.
                  </GuideRule>
                  <GuideRule name="경기 평점">
                    실제로 뛴 선발과 교체 선수만 평점과 출전 시간을 받습니다. 평점은 {LIVE_RATING_MIN}~{LIVE_RATING_MAX}입니다.
                  </GuideRule>
                  <GuideRule name="멀티 리그">두 화면이 같은 경기를 보도록 방장의 기록을 함께 봅니다.</GuideRule>
                </GuideRules>
              </GuideFold>

              <GuideFold title="경기 규칙">
                <GuideRules>
                  <GuideRule name="반칙">
                    몸이 닿아야 주심이 휘슬을 붑니다. 페널티킥은 반칙이나 핸드볼이 페널티 박스 안에서 나왔을 때만 줍니다.
                  </GuideRule>
                  <GuideRule name="카드와 퇴장">
                    무모한 태클이나 역습을 끊는 반칙은 경고, 득점 기회를 막으면 레드카드입니다. 퇴장당한 선수는 터치라인 밖으로 걸어 나가고
                    연장까지 돌아오지 않습니다. 그 자리에는 교체 선수를 넣을 수 없습니다. 골키퍼만은 퇴장당해도 골문에 남습니다. 평점은 경고에 0.25,
                    퇴장에 1.1 깎입니다.
                  </GuideRule>
                  <GuideRule name="추가 시간">
                    골, 카드, 교체, VAR이 많을수록 길어집니다. 시간이 다 돼도 위험한 공격은 끝나야 휘슬이 울립니다.
                  </GuideRule>
                  <GuideRule name="오프사이드">
                    패스하는 순간의 위치로 봅니다. 골키퍼나 수비수에게 맞고 나온 공을 오프사이드 위치에 있던 선수가 잡아도 반칙입니다.
                  </GuideRule>
                  <GuideRule name="라인 아웃">공 전체가 라인을 완전히 넘어야 아웃입니다.</GuideRule>
                  <GuideRule name="코너킥">
                    수비수에게 맞고 골라인을 넘은 공에만 줍니다. 공격수들은 니어포스트·파포스트·페널티 스폿으로 나눠 뛰어듭니다.
                  </GuideRule>
                  <GuideRule name="프리킥">상대 선수는 공에서 9.15m 물러납니다. 빠르게 이어 차는 프리킥은 기다리지 않습니다.</GuideRule>
                  <GuideRule name="골키퍼">
                    잡은 공을 6초까지 들고 있습니다. 전술, 스코어, 자기 킥 실력에 따라 짧게 굴려 주거나 길게 찹니다.
                  </GuideRule>
                </GuideRules>
              </GuideFold>

              <GuideFold title="선수는 이렇게 움직입니다">
                <GuideRules>
                  <GuideRule name="빠르기와 몸싸움">
                    속도(PAC)가 높을수록 첫걸음과 전력 질주가 빠릅니다. 어깨싸움과 공중볼은 피지컬(PHY)이 가릅니다.
                  </GuideRule>
                  <GuideRule name="슈팅과 패스">
                    각이 열리면 때리고, 더 좋은 자리에 동료가 있으면 내줍니다. 판단(IQ)이 좋을수록 잘 고릅니다.
                  </GuideRule>
                  <GuideRule name="돌파">
                    수비를 제치면 그 속도로 빠져나가고, 앞이 비면 공을 길게 치고 달립니다. 한 명을 제칠 때마다 다음 수비에게 덤빌 마음은
                    줄어듭니다.
                  </GuideRule>
                  <GuideRule name="압박 벗어나기">
                    수비가 붙으면 발재간으로 벗어납니다. 작고 빠른 선수는 잔 터치로, 힘센 선수는 등으로 버티며 돌아섭니다.
                  </GuideRule>
                  <GuideRule name="골키퍼와 1대1">
                    앞을 막는 수비가 없고 옆에 붙은 수비도 없을 때입니다. 키퍼 앞까지 몰고 가서 구석에 넣거나, 나온 키퍼를 넘겨 띄우거나, 제치고
                    넣습니다. 수비가 바짝 쫓아오면 바로 때립니다.
                  </GuideRule>
                  <GuideRule name="원터치 연계">
                    동료 둘이 공 옆으로 다가와 짧게 주고받다 마지막 패스를 찌릅니다. 점유율 전술이 가장 많이 하고, 역습은 곧장 앞으로 찌릅니다.
                  </GuideRule>
                  <GuideRule name="자유도">
                    올릴수록 앞의 수비에게 개인기로 덤빕니다. 점유율 전술은 패스를, 역습과 측면은 돌파를 더 고릅니다.
                  </GuideRule>
                  <GuideRule name="오버래핑">
                    앞이 막힌 윙어는 공을 지키며 풀백을 기다립니다. 한번 올라간 풀백은 끝까지 달립니다.
                  </GuideRule>
                  <GuideRule name="지친 선수">
                    체력이 떨어지면 걸음이 무거워지고 플레이가 멈출 때 무릎을 짚습니다. 세게 걷어차인 선수는 잠시 절뚝입니다.
                  </GuideRule>
                  <GuideRule name="표정과 세리머니">
                    점수와 시간에 따라 다릅니다. 76분 뒤의 동점골이나 결승골은 무릎으로 미끄러지는 세리머니가 많습니다.
                  </GuideRule>
                  <GuideRule name="수비">
                    제쳐진 수비수는 두 명까지 골문 쪽으로 쫓아옵니다. 한 발 늦은 태클은 반칙이 되기 쉽습니다.
                  </GuideRule>
                  <GuideRule name="중심축을 맡은 선수">
                    피니시는 박스 안 빈틈으로 뛰고, 측면 크랙은 1대1에서 직접 부딪칩니다. 라인 지휘는 수비 라인을 함께 올리고, 방파제는
                    상대 에이스를 먼저 잡습니다.
                  </GuideRule>
                  <GuideRule name="경기 막판">
                    72분부터 지고 있는 팀은 승부를 걸고, 78분부터 앞선 팀은 지키려 합니다.
                  </GuideRule>
                </GuideRules>
              </GuideFold>

              <GuideFold title="화면과 소리">
                <GuideRules>
                  <GuideRule name="화면 고르기">
                    광각 TV, 액션 줌, 전술 바둑알 가운데 고릅니다. [전체화면]은 버튼이나 ESC로 나옵니다.
                  </GuideRule>
                  <GuideRule name="내 팀 찾기">
                    발밑의 밝은 고리와 머리 위 하늘색 ▼가 우리 선수입니다. 이름이 늘 보이는 선수는 역할이나 중심축을 맡았습니다.
                  </GuideRule>
                  <GuideRule name="공의 궤적">
                    금빛은 수비 여럿을 가르는 패스, 은빛은 원터치 패스, 휘는 띠는 감아 찬 슈팅입니다. 하늘색 선은 낮게 깔린 슈팅, 주황 불꽃은 강슛,
                    보라색 점은 무회전, 노란 선은 논스톱 발리, 그림자가 따로 떨어진 흰 점은 칩슛과 긴 전환 패스입니다. 선수 사이에 남는 흰 점선은
                    원터치 연계가 지나간 길입니다.
                  </GuideRule>
                  <GuideRule name="부딪힘 효과">
                    강슛, 선방, 태클에서 화면이 잠깐 멈칫합니다. 배속을 올리면 줄고 4배속에서는 흔들리지 않습니다. 기기에서 동작 줄이기를 켜면 빠집니다.
                  </GuideRule>
                  <GuideRule name="슬로모션">1대1과 큰 찬스에만 짧게 걸립니다. 4배속에는 없습니다.</GuideRule>
                  <GuideRule name="관중">
                    홈 팀 편입니다. 원정 골에는 원정석만 들썩이고, 더비와 결승은 더 시끄럽습니다.
                  </GuideRule>
                  <GuideRule name="경기 소리">
                    중계 화면의 스피커 버튼으로 끄고 켭니다. 아이폰 무음 모드에서는 들리지 않을 수 있습니다.
                  </GuideRule>
                  <GuideRule name="화면 소리">
                    버튼과 창에서 나는 소리는 맨 위 줄의 스피커 버튼으로 끄고 켭니다. 경기 소리와는 따로입니다.
                  </GuideRule>
                </GuideRules>
              </GuideFold>
            </div>
          </div>

          {/* 5-2. Injury, Stamina & Morale (Shared Engine-Synced Module) */}
          <div id="guide-match-condition" className="scroll-mt-2 border-t border-line pt-3.5">
            <InjuryMoraleGuideContent />
          </div>

          {/* 5-3. Sub-Attributes & Attack Routes (Shared Engine-Synced Module) */}
          <div id="guide-match-attributes" className="scroll-mt-2 border-t border-line pt-3.5">
            <AttributeRoutesGuideContent />
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 6: 기록·멀티 (Competitions, Dynasty, HOF, Ranking, Saves, MP)     */}
      {/* ===================================================================== */}
      {tab === 'legacy' && (
        <div className="space-y-3.5 pb-2 text-xs leading-relaxed text-slate-300">
          {/* 6-1. Competitions */}
          <div
            id="guide-legacy-competitions"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title hud-title--gold text-[13px]">리그, 자국 컵, 챔피언스리그</div>
            <GuideRules>
              <GuideRule name={<span className="text-emerald-300">5대 리그</span>}>
                20팀 리그는 38라운드, 18팀 리그는 34라운드입니다. 4위까지 챔피언스리그에 나갑니다.
              </GuideRule>
              <GuideRule name={<span className="text-rose-300">자국 컵</span>}>
                16강부터 결승까지 한 경기로 끝냅니다. 비기면 연장, 그래도 같으면 승부차기입니다.
              </GuideRule>
              <GuideRule name={<span className="text-sky-300">챔피언스리그</span>}>
                36팀이 리그 페이즈 8경기를 치릅니다. 1~8위는 16강으로 바로 가고, 9~24위는 플레이오프를 거칩니다.
              </GuideRule>
              <GuideRule name="토너먼트">
                홈과 원정 두 경기 합산입니다. 합산이 같으면 연장, 그래도 같으면 승부차기입니다. 결승은 한 경기입니다.
              </GuideRule>
            </GuideRules>
          </div>

          {/* 6-2. 3-Season Dynasty Career, 4-Step Offseason & Season Events */}
          <div
            id="guide-legacy-dynasty"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title hud-title--gold text-[13px]">3시즌 왕조와 오프시즌 네 단계</div>
            <p className="text-[11px] text-slate-300">
              시즌 1을 마치면 같은 팀으로 시즌 3까지 이어 갑니다. 시즌 사이마다 아래 네 단계를 밟습니다.
            </p>
            <GuideRules>
              <GuideRule name="1. 나이와 성장">
                모두 한 살 먹습니다. 지난 시즌 성적이 성장, 하락, 은퇴를 가르고, 30대도 잘 뛰면 버팁니다. ⚡꿈틀까지 갔다가 각성하지 못한
                선수는 OVR이 2~3 오릅니다(새 시즌에 30세부터는 확률).
              </GuideRule>
              <GuideRule name="2. 재정과 재계약">
                상금, 관중 수입, 스폰서를 더하고 선수단 유지비를 뺍니다. 계약이 끝난 3~5명은 재계약하거나 보냅니다. 수석코치도 새로
                고릅니다.
              </GuideRule>
              <GuideRule name="3. 유스 아카데미">
                17~19세 유스 {ACADEMY_MAX_SLOTS}명이 있습니다. 시즌 중에도 언제든 €0로 1군에 올립니다.
              </GuideRule>
              <GuideRule name="4. 여름 이적시장">
                제값에 사고팝니다. 11명까지 줄여도 되지만, 닫을 때는 16명에 골키퍼가 한 명 이상이어야 합니다.
              </GuideRule>
              <GuideRule name="시즌 3을 마치면">
                왕조 에필로그와 왕조 명예의 전당이 열립니다. 3년 누적 기록, 부문별 1위, 세 시즌을 모두 뛴 선수, 베스트 11을 봅니다.
              </GuideRule>
              <GuideRule name="기행록">
                왕조 명예의 전당의 [기행록]에 커리어의 장면이 최대 10장 모입니다. 숙적, 최고의 경기, 알짜 영입, 옛 제자처럼 기록이 남은
                장면만 나옵니다.
              </GuideRule>
            </GuideRules>

            <GuideFold title="돈 계산 자세히">
              <GuideRules>
                <GuideRule name="상금">
                  <span className="tabular-nums">
                    리그 우승 €{computeTierLeaguePrizeM(1, 20)}M, 최하위 €{computeTierLeaguePrizeM(20, 20)}M, 자국 컵 우승 €36M,
                    챔피언스리그 우승 €82M입니다.
                  </span>
                </GuideRule>
                <GuideRule name="관중 수입">시즌에 €8~30M입니다. 빅매치, 컵과 챔피언스리그 홈경기, 다득점이 많을수록 늘어납니다.</GuideRule>
                <GuideRule name="유지비">
                  드래프트 몸값의 {Math.round(getProgressiveUpkeepRate(78) * 100)}~{Math.round(getProgressiveUpkeepRate(92) * 100)}%이고 OVR이
                  높을수록 큽니다. 각성으로 오른 몫은 절반, 유스는 OVR 84까지 무료, 85부터 절반입니다.
                </GuideRule>
                <GuideRule name="재계약 비용">
                  시장가의 {Math.round(getActiveRenewalRatio(78) * 100)}~{Math.round(getActiveRenewalRatio(92) * 100)}%입니다. 내 팀에서 각성한 선수는 30% 싸고, 출전에 불만이 있으면 20% 비쌉니다.
                </GuideRule>
                <GuideRule name="선수를 팔 때">
                  수수료 15%를 뗍니다. 계약이 끝나 가는 선수는 구단마다 15~45% 깎아 부릅니다. 데려온 지 한 시즌이 안 된 선수는
                  15%, 싸게 데려온 선수는 20% 낮게 칩니다.
                </GuideRule>
                <GuideRule name="적자">
                  이월 자금에서 먼저 메우고, 모자라면 다음 시즌 수입에서 갚습니다. 다음 시즌으로 넘기는 돈은 €{OFFSEASON_CASH_CARRY_CAP_M}M까지입니다.
                </GuideRule>
              </GuideRules>
            </GuideFold>

            <GuideFold title="유스 자세히">
              <GuideRules>
                <GuideRule name="데뷔 전 OVR">
                  <span className="tabular-nums">
                    보통 {ACADEMY_STANDARD_MIN_OVR}~{ACADEMY_STANDARD_MAX_OVR}, 유망주 {ACADEMY_PROMISING_MIN_OVR}~
                    {ACADEMY_PROMISING_MAX_OVR}, 드문 초신성 {ACADEMY_CROWN_MIN_OVR}~{ACADEMY_CROWN_MAX_OVR}입니다.
                  </span>
                </GuideRule>
                <GuideRule name="잠재력">
                  별점과 추정 범위로만 보입니다. 처음에는 틀릴 때가 있고, 1군에서 12경기쯤 뛰면 정확해집니다.
                </GuideRule>
                <GuideRule name="성장">
                  1군에서 뛸수록 OVR이 오릅니다(한 시즌 최대 +{YOUTH_MATCH_EXP_MAX_SEASON_OVR_GAIN}). 훈련장에서도 30% 빨리 큽니다.
                </GuideRule>
                <GuideRule name="팀 적응">적응 기간이 없고, 유스끼리는 성골 선으로 시너지가 이어집니다.</GuideRule>
                <GuideRule name="매각">시즌 중에 승격한 선수는 그 시즌에 현금으로 팔 수 없습니다.</GuideRule>
                <GuideRule name="각성">각성으로 오른 OVR은 잠재력에 들어가지 않습니다. 각성한 뒤에도 원래 잠재력까지 더 자랍니다.</GuideRule>
              </GuideRules>
            </GuideFold>

            <div className="hud-title pt-1 text-[13px]">시즌 중에 있는 일</div>
            <GuideRules>
              <GuideRule name="지금 할 일">
                시즌 메뉴 아래에 급한 일부터 나옵니다. 첫 경기 준비, 빈 선발 자리, 못 뛰는 선발, 훈련, 핸드폰 답장이 있을 때만 보이고, 누르면 그 화면으로 갑니다.
              </GuideRule>
              <GuideRule name="빅매치">
                컵 4강과 결승, 선두 싸움, 옛 에이스와의 재회 같은 경기는 건너뛸 수 없습니다. 리그에서 {SPOTLIGHT_LEAGUE_SEASON_CAP}번,
                시즌 전체로 {SPOTLIGHT_TOTAL_SEASON_CAP}번까지이고 결승은 따로 셉니다.
              </GuideRule>
              <GuideRule name="매치데이 터널">
                2D 경기 전에 대기실과 터널을 걸어 나갑니다. [항상], [빅매치만], [건너뛰기]에서 고릅니다.
              </GuideRule>
              <GuideRule name="라이벌">
                정해진 라이벌은 없습니다. 극장골, 역전, 대승과 대패, 퇴장, 컵 탈락, 순위가 걸린 맞대결, 이적 갈등이 쌓이면 신경전,
                라이벌, 숙적 순서로 깊어집니다. 전술 화면에 상대 전적과 그 팀에서 뛰는 옛 제자가 나옵니다. 경기력에는 영향이 없습니다.
              </GuideRule>
              <GuideRule name="감독 문자와 팝업">
                질문은 대부분 핸드폰 문자로 옵니다. 팝업은 연패, 역전승, 큰 경기 전날처럼 일이 있을 때만 뜹니다.
              </GuideRule>
              <GuideRule name="사업 제안">
                스폰서나 투자 제안이 문자로 옵니다. 한 시즌에 두 번까지이고, 손익은 시즌이 끝난 뒤
                정산합니다.
              </GuideRule>
              <GuideRule name="이달의 선수와 감독">
                여섯 라운드마다 뽑습니다. 우리 선수가 받으면 {POTM_HOT_STREAK_MATCHES}경기 동안 OVR +{POTM_HOT_STREAK_OVR_BONUS}, 감독이
                받으면 팀 사기 +1입니다.
              </GuideRule>
              <GuideRule name="브리핑과 중간결산">
                개막 전에 팀과 이적 자금, 유스를 짚어 보고, 시즌 절반(20팀 리그 19R, 18팀 리그 17R)에 전반기를 정리합니다.
              </GuideRule>
              <GuideRule name="[실시간 배당]">
                리그 우승과 리그 MVP 배당을 봅니다. 발롱도르 배당은 챔피언스리그 화면에서 봅니다. 지난 라운드를 누르면 그때 순위와
                기록이 나옵니다.
              </GuideRule>
              <GuideRule name="개인상">
                골이나 도움이 같으면 공동 수상입니다. 골든 글러브도 무실점 경기가 같으면 함께 받습니다.
              </GuideRule>
              <GuideRule name="뉴스">
                경기 결과, 이적 소문, 관중 분위기를 다룹니다. 다른 구단끼리의 이적도 실제 명단에 남습니다. 기사와 댓글에 나오는 시간,
                득점자, 순위, 상대 전적은 실제 기록입니다.
              </GuideRule>
              <GuideRule name="🏆 트로피함">
                우승컵과 개인상을 시즌별로 모아 봅니다. 마스터리 도감에서 얻은 장식품과 진열장 색도 여기에 나옵니다.
              </GuideRule>
            </GuideRules>
          </div>

          {/* 6-3. Hall of Fame, Dream Match & League Difficulty */}
          <div
            id="guide-legacy-hof"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title hud-title--gold text-[13px]">명예의 전당과 드림 매치</div>
            <GuideRules>
              <GuideRule name="시즌 점수">
                리그, 컵, 챔피언스리그, 개인상 등 여덟 가지를 더합니다. FFP 1단계는 {FFP_TIER1_SCORE_PENALTY_PCT}%, 2단계는{' '}
                {FFP_TIER2_SCORE_PENALTY_PCT}% 깎입니다.
              </GuideRule>
              <GuideRule name="왕조 점수">세 시즌 점수에 연속 우승, 트레블, 각성 보너스를 더합니다.</GuideRule>
              <GuideRule name="내 명예의 전당">
                {HOF_AUTO_INDUCTION_MIN_SCORE.toLocaleString()}점을 넘긴 시즌은 저절로 들어갑니다. [스몰클럽]을 누르면 스몰클럽 기록만
                모아 봅니다.
              </GuideRule>
              <GuideRule name="드림 매치">
                역대 강팀 {historicalCount}팀, 연도별 베스트 11 {eraBestXiCount}팀, 랭킹에 오른 팀, 예전 내 팀과 겨룹니다.
              </GuideRule>
              <GuideRule name="드림 매치 전술">
                중심축, 개별 역할, 키커, 교체 정책, 팀 스타일, 격려를 시즌과 똑같이 씁니다. 이번 시즌 팀은 시즌의 설정과
                호흡을 가져오고, 다른 팀은 빈 상태로 시작합니다. 다시 붙거나 상대를 바꿔도 설정이 남고, 내 팀을 바꾸면
                새로 시작합니다. 시즌에는 영향을 주지 않고, 능력치와 호흡은 오르지 않습니다.
              </GuideRule>
              <GuideRule name="16강 토너먼트">
                현역 {TOURNEY_CURRENT_CLUB_COUNT}팀과 역대 강팀, 연도별 베스트 11 가운데 15팀이 내 팀과 함께 나옵니다. 중립
                구장 단판 네 경기이고, 비기면 연장과 승부차기로 갑니다. 이번 주 대진은 월요일 0시에 바뀌고 테마{' '}
                {TOURNEY_THEMES.length}가지가 차례로 돌아옵니다. 다른 테마는 언제든 고를 수 있습니다.
              </GuideRule>
              <GuideRule name="토너먼트 전력">
                시대가 다른 팀끼리 맞도록 이 대회에서만 역대 강팀은 공격, 중원, 수비가 {HISTORICAL_CORRECTION}, 연도별 베스트
                11은 {ERA_CORRECTION} 낮습니다. 내 팀의 수치는 그대로이고, 시즌의 부상과 출전 정지는
                적용하지 않습니다.
              </GuideRule>
              <GuideRule name="토너먼트 전술">
                중심축, 개별 역할, 키커, 교체 정책, 팀 스타일, 격려를 시즌과 똑같이 씁니다. 지금 커리어의 팀은 시즌의
                설정과 호흡을 가져오고, 다른 팀은 빈 상태로 시작합니다. 설정은 대회가 끝날 때까지 남고 시즌에는 영향을
                주지 않습니다. 이 대회에서는 능력치와 호흡이 오르지 않습니다.
              </GuideRule>
              <GuideRule name="시드 코드">
                같은 코드에서는 15팀과 자리, 다른 구장의 결과가 같습니다. 내 경기는 실황으로 볼 때와 건너뛸 때 결과가 다를 수
                있습니다.
              </GuideRule>
              <GuideRule name="마스터리 도감">
                목표 {MASTERY_DEFINITIONS.length}가지를 채우면 감독 의상, 잔디 무늬, 트로피함, 장식품{' '}
                {masteryRewardCount}가지가 열립니다. 모두 꾸미기이고 경기력에는 영향이 없습니다.
              </GuideRule>
              <GuideRule name="감독 프로필">리그, 챔피언스리그, 트레블, 왕조 기록이 쌓입니다.</GuideRule>
            </GuideRules>

            <div className="space-y-2 pt-1">
              <div className="text-[11px] font-bold text-emerald-300">강한 리그에서 우승할수록 점수가 큽니다</div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px] tabular-nums max-sm:[&_td]:px-1.5 max-sm:[&_th]:px-1.5">
                  <thead className="border-b border-line-strong text-slate-500">
                    <tr>
                      <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">리그</th>
                      <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">평균 OVR</th>
                      <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">순위 점수</th>
                      <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">우승하면</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {leagueRankBonusRows.map((row) => (
                      <tr key={row.leagueId}>
                        <td className="px-2.5 py-1.5 font-bold text-slate-100 whitespace-nowrap">{row.koreanName}</td>
                        <td className="px-2.5 py-1.5 font-mono text-slate-300">{row.leagueStrengthAvg.toFixed(1)}</td>
                        <td className="px-2.5 py-1.5 font-mono text-slate-300">×{row.factor.toFixed(2)}</td>
                        <td
                          className={`px-2.5 py-1.5 font-mono font-black ${
                            row.deltaFromBase >= 0 ? 'text-emerald-300' : 'text-amber-300'
                          }`}
                        >
                          +{row.firstPlaceBonus.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-slate-400">
                평균 {LEAGUE_STRENGTH_BASELINE.toFixed(0)}이 기준입니다. 역대 강팀은 그 시즌 그 리그의 수준으로 계산합니다.
              </p>
            </div>
          </div>

          {/* 6-4. Global ranking rules */}
          <div
            id="guide-legacy-reset"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title hud-title--gold text-[13px]">글로벌 랭킹</div>
            <p className="text-[11px] text-slate-300">
              <strong className="text-amber-200">스몰클럽</strong>을 고르고{' '}
              <strong className="text-slate-100">5대 리그를 모두 체크</strong>해 시작한 커리어만 오릅니다. 중위권 클럽, 빅클럽, 스토리
              모드 기록은 내 명예의 전당에 남습니다.
            </p>
            <GuideTable
              label="글로벌 랭킹 종류"
              template="6rem 1fr 5rem 5rem 5rem"
              columns={[
                { label: '랭킹' },
                { label: '무엇이 오르나', hideLabelOnPhone: true },
                { label: '일일' },
                { label: '주간' },
                { label: '역대' },
              ]}
              rows={[
                {
                  key: 'season',
                  cells: [
                    <strong className="text-sky-200">단일 시즌</strong>,
                    <span className="text-slate-300">시즌 1 기록</span>,
                    <span className="text-slate-200">{GLOBAL_DAILY_TOP_LIMIT}위까지</span>,
                    <span className="text-slate-200">{GLOBAL_WEEKLY_TOP_LIMIT}위까지</span>,
                    <span className="text-slate-200">{GLOBAL_ALL_TIME_TOP_LIMIT}위까지</span>,
                  ],
                },
                {
                  key: 'dynasty',
                  cells: [
                    <strong className="text-amber-200">왕조</strong>,
                    <span className="text-slate-300">시즌 3까지 마친 기록</span>,
                    <span className="text-slate-500">없음</span>,
                    <span className="text-slate-200">{GLOBAL_DYNASTY_WEEKLY_TOP_LIMIT}위까지</span>,
                    <span className="text-slate-200">{GLOBAL_DYNASTY_ALL_TIME_TOP_LIMIT}위까지</span>,
                  ],
                },
              ]}
            />
            <GuideRules>
              <GuideRule name="올리는 때">시즌을 마친 그날 올려야 합니다(한국 시간 자정까지).</GuideRule>
              <GuideRule name="새로 시작">
                주간 랭킹은 월요일 0시에 비웁니다. 지난 날짜의 일일 랭킹은 {GLOBAL_PAST_DAY_ARCHIVE_LIMIT}위까지 남습니다.
              </GuideRule>
              <GuideRule name="예전 기록">
                체급이 생기기 전 글로벌 기록은 정리했습니다. 내 명예의 전당 기록은 그대로입니다.
              </GuideRule>
            </GuideRules>
          </div>

          {/* 6-4b. Saves, resume, confirm steps & interface sound */}
          <div
            id="guide-legacy-saves"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title hud-title--sky text-[13px]">저장, 이어하기, 화면 소리</div>
            <GuideRules>
              <GuideRule name="이어하기">
                커리어는 저절로 저장됩니다. 맨 위의 집 버튼{' '}
                <House className="inline h-3.5 w-3.5 align-[-2px] text-slate-200" aria-hidden="true" />으로 타이틀 화면에 나가도
                지워지지 않고, [이어하기]로 돌아옵니다.
              </GuideRule>
              <GuideRule name="저장 파일">
                첫 화면 맨 아래에서 저장 파일을 내보내고 불러옵니다. 기기를 바꾸거나 브라우저 기록을 지우기 전에 내보내 두세요.
              </GuideRule>
              <GuideRule name="못 읽은 저장">
                지우지 않고 따로 둡니다. 타이틀 화면에서 파일로 내보냅니다.
              </GuideRule>
              <GuideRule name="두 번 누르기">
                저장 삭제, 새 커리어, 코치 영입은 두 번 눌러야 됩니다. 선수 영입은 이적료와 잔액을 보여 주는 확인 창에서 정합니다.
              </GuideRule>
              <GuideRule name="자동 라인업">
                뛸 수 없는 선수를 빼고 채웁니다. 새로 온 선수는 맞는 빈자리로, 없으면 벤치로 갑니다.
              </GuideRule>
              <GuideRule name="자동 드래프트">
                체급 예산을 넘기지 않게 뽑습니다. [가상] 선수는 명단을 채우려고 만든 선수이고 OVR은 79까지입니다.
              </GuideRule>
              <GuideRule name="화면 소리">맨 위 줄의 스피커 버튼으로 끄고 켭니다.</GuideRule>
            </GuideRules>
          </div>

          {/* 6-4c. History Story Mode */}
          <div
            id="guide-legacy-story"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title hud-title--gold text-[13px] tabular-nums">스토리 모드 {STORY_SCENARIOS.length}편</div>
            <p className="text-[11px] text-slate-300">
              드래프트 없이 그 시절 선수단과 감독으로 바로 시작합니다. 시나리오마다 조건 세 가지가 있고, 하나를 이룰 때마다 별을 받습니다.
            </p>
            <GuideRules>
              <GuideRule name="이적시장">
                겨울에 한 번 열립니다(20팀 리그 19R, 18팀 리그 17R). 같은 리그 구단과 다른 4대 리그 상위 네 팀씩, 그 시절 선수를 사고팝니다.
              </GuideRule>
              <GuideRule name="유스와 FA">
                유스는 언제든 €0로 올리고, 자유계약(FA)은 한 시즌 {MAX_ALWAYS_FA_SIGNINGS_PER_SEASON}명까지 데려옵니다.
              </GuideRule>
              <GuideRule name="챔피언스리그">
                그해 16강 대진부터 시작합니다. 2020-21까지의 대회는 두 경기 합산이 같으면 원정 골이 많은 팀이 올라갑니다.
              </GuideRule>
              <GuideRule name="훈련장">
                핵심 선수가 처음부터 들어가 있습니다. 제자리와 시너지 2선만 맞으면 OVR 85~89도 보통 속도로 자랍니다.
              </GuideRule>
              <GuideRule name="기록">
                일반 커리어와 따로 남습니다. 글로벌 랭킹과 업적 {ALL_ACHIEVEMENTS.length}개에는 들어가지 않습니다.
              </GuideRule>
            </GuideRules>
            <GuideTable
              label="스토리 모드 시나리오"
              template="1fr 6rem 7rem 5rem"
              columns={[
                { label: '시나리오', phone: 'line', hideLabelOnPhone: true },
                { label: '난이도' },
                { label: '챔피언스리그' },
                { label: '이적 자금' },
              ]}
              rows={STORY_SCENARIOS.map((sc) => ({
                key: sc.id,
                cells: [
                  <>
                    <span className="font-bold text-slate-100">
                      {sc.seasonLabel} {sc.clubName}
                    </span>
                    <span className="block text-slate-400">{sc.title}</span>
                  </>,
                  <span className="text-slate-300">{sc.difficulty}</span>,
                  <span className="text-slate-300">{sc.hasUcl ? '16강부터' : '없음'}</span>,
                  <span className="font-mono font-bold text-amber-300">€{sc.cashBudgetM}M</span>,
                ],
              }))}
            />
          </div>

          {/* 6-5. Multiplayer League & 1v1 */}
          <div
            id="guide-legacy-multi"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="hud-title text-[13px]">멀티플레이</div>
            <p className="text-[11px] text-slate-300">
              2~4명이 한 시즌을 함께 보내는 멀티 리그와 1대1 블라인드 대전이 있습니다. 싱글플레이 커리어와는 따로 저장됩니다.
            </p>
            <GuideRules>
              <GuideRule name="함께 뛰는 시즌">
                돌아가며 선수를 뽑고, 이적시장에서 선수를 맞바꿉니다. 친구와의 맞대결은 2배속으로 함께 봅니다.
              </GuideRule>
              <GuideRule name="두 가지 결산">
                친구 순위는 시즌 점수에 맞대결 점수(최대 {MP_H2H_MAX_POINTS.toLocaleString()}점)를 더합니다. 역대 강팀 비교는 시즌
                점수로만 합니다.
              </GuideRule>
              <GuideRule name="맞대결 점수">
                맞대결 수가 적으면 한 판의 무게를 줄입니다. {MP_H2H_PRIOR_MATCHES}경기를 반씩 나눠 가진 셈 치고 계산합니다.
              </GuideRule>
              <GuideRule name="1대1 블라인드 대전">
                서로 선수를 모른 채 뽑습니다. 홈 이점이 없는 중립 경기장에서 뜁니다.
              </GuideRule>
              <GuideRule name="제한 시간">
                전술 편집 {Math.round(MP_LEAGUE_LOCK_MAX_MS.tactics / 60000)}분, 인터뷰 {MP_LEAGUE_LOCK_MAX_MS.interview / 1000}초, 부상
                교체 {MP_LEAGUE_LOCK_MAX_MS.injury / 1000}초입니다. 넘기면 마지막으로 저장한 스쿼드로 뜁니다.
              </GuideRule>
              <GuideRule name="서로 기다릴 때">
                이적시장 {MP_LEAGUE_WAIT_MAX_MS.transfer / 60000}분, 이벤트 {MP_LEAGUE_WAIT_MAX_MS.event / 1000}초, 시즌 결산{' '}
                {MP_LEAGUE_WAIT_MAX_MS.summary / 60000}분, 맞대결 준비 {MP_LEAGUE_WAIT_MAX_MS.h2h_pre / 1000}초, 맞대결 휴식{' '}
                {MP_LEAGUE_WAIT_MAX_MS.h2h_break / 1000}초, 1대1 대전 휴식 {MP_LEAGUE_WAIT_MAX_MS.duel_break / 60000}분까지 기다립니다. 남은
                시간이 화면에 나오고, 다 지나면 지금 설정대로 이어집니다. 멀티 리그 방장은{' '}
                {MP_LEAGUE_FORCE_AFTER_MS / 1000}초가 지나면 [기다리지 않고 진행]을 누를 수 있습니다.
              </GuideRule>
              <GuideRule name="경기 중 지시">
                보낸 지 {MP_LIVE_ORDER_LEAD_MINUTES}분 뒤부터 먹히고, 한 경기에 {MP_LIVE_ORDER_MAX_PER_SIDE}번까지 보냅니다. 전반{' '}
                {MP_LIVE_ORDER_LAST_MINUTE[1] - MP_LIVE_ORDER_LEAD_MINUTES}분, 후반{' '}
                {MP_LIVE_ORDER_LAST_MINUTE[2] - MP_LIVE_ORDER_LEAD_MINUTES}분을 넘긴 지시는 다음 휴식 때 먹힙니다.
              </GuideRule>
              <GuideRule name="선수 전술">
                개별 역할과 키커를 싱글플레이와 똑같이 정합니다. 교체 방식은 직접 보지 않는 경기에만 쓰입니다.
              </GuideRule>
              <GuideRule name="자동진행">
                개막, 선발이 2경기 이상 빠지는 부상, 챔피언스리그 토너먼트의 큰 경기에서만 멈춥니다. 2차전은{' '}
                {MP_UCL_LEG2_AUTO_READY_SECONDS}초 뒤 저절로 준비됩니다.
              </GuideRule>
              <GuideRule name="방장이 끊기면">
                친구 화면에 [방장 연결 대기]가 뜹니다. 방장이 새로고침해도 결과는 같습니다.
              </GuideRule>
            </GuideRules>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

interface SystemGuideModalProps {
  open?: boolean;
  onClose: () => void;
  initialTab?: GuideTabId;
  initialSection?: string;
  onOpenTutorial?: () => void;
}

export function SystemGuideModal({
  open = true,
  onClose,
  initialTab = 'budget',
  initialSection,
  onOpenTutorial,
}: SystemGuideModalProps) {
  const modalPanelRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useModalEscape(onClose, open, modalPanelRef);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <ModalBodyLock active={open} />
      <div
        ref={modalPanelRef}
        role="dialog"
        aria-modal="true"
        aria-label="게임 시스템 가이드북"
        onClick={(e) => e.stopPropagation()}
        className="modal-panel flex w-full max-w-4xl max-h-[90dvh] flex-col overflow-hidden"
      >
        {/* Fixed Header */}
        <div className="modal-header shrink-0">
          <div className="flex items-baseline gap-2.5 min-w-0">
            <h2 className="modal-title">
              시스템 가이드북
            </h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (onOpenTutorial) {
                  onOpenTutorial();
                } else {
                  onClose();
                  openSoloTutorial();
                }
              }}
              className="btn-ghost border-sky-400/40 text-sky-200 hover:bg-sky-500/10 px-2.5 py-1.5 text-[11px]"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              입문 튜토리얼
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="modal-close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Single Scrollable Body */}
        <div
          ref={scrollRef}
          className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5"
        >
          <SystemGuideContent
            key={`${initialTab}:${initialSection ?? ''}`}
            initialTab={initialTab}
            initialSection={initialSection}
            scrollContainerRef={scrollRef}
          />
        </div>
      </div>
    </div>
  );
}
