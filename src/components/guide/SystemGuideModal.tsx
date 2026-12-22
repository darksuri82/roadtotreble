import { ChevronDown, GraduationCap, X } from 'lucide-react';
import type { RefObject } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FORMATION_LIST } from '../../data/formations';
import { ALL_ACHIEVEMENTS } from '../../data/achievements';
import {
  ERA_BEST_XI_DREAM_TEAMS,
  HISTORICAL_BENCHMARK_TEAMS,
} from '../../data/historicalTeams';
import { MANAGER_TRAIT_LIST } from '../../data/managerTraits';
import { STORY_SCENARIOS } from '../../data/story/storyRegistry';
import {
  AI_ACE_MARK_MIN_OVR,
  FOCAL_STREAK_READ_MIN_OVR,
  FOCAL_STREAK_READ_THRESHOLD,
} from '../../engine/aiPlayerTacticsEngine';
import {
  AWAKENING_FOURTH_PLUS_MULT,
  AWAKENING_MAX_GAIN,
  AWAKENING_MIN_APPEARANCES,
  AWAKENING_MIN_GAIN,
  AWAKENING_MIN_SEASON_MATCH,
  AWAKENING_OVR_HARD_CAP,
  AWAKENING_SECOND_COUNT_MULT,
  AWAKENING_SUPERSTAR_MAX_GAIN,
  AWAKENING_SUPERSTAR_OVR_THRESHOLD,
  AWAKENING_SUPERSTAR_RATE_MULT,
  AWAKENING_SEASON_CARRY_CAP,
  AWAKENING_SEASON_CARRY_RATIO,
  AWAKENING_THIRD_COUNT_MULT,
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
  FFP_TIER1_MAX_EXCESS_RATIO,
  FFP_TIER1_MAX_OVERRUN_PCT,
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
import { CLUB_TIER_PROFILES, computeTierLeaguePrizeM } from '../../engine/clubTierEngine';
import {
  COMPLEMENTARY_STYLE_PAIRS,
  ELITE_PAIR_MIN_OVR,
  TEAM_CHEMISTRY_LINE_WEIGHTS,
  TEAM_CHEMISTRY_MAX_RAW_BONUS,
  TEAM_CHEMISTRY_MIN_BONUS,
  TEAM_CHEMISTRY_NEUTRAL_SCORE,
  TEAM_CHEMISTRY_ORG_BONUS_CAP,
  TEAM_CHEMISTRY_SYNERGY_DEDUCT_RATIO,
} from '../../engine/chemistryEngine';
import { ALL_CLUBS_WITH_LEAGUE, LEGEND_PLAYERS } from '../../engine/dataLoader';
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
import { MP_LEAGUE_LOCK_MAX_MS } from '../../types/mpLeague';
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
  STAFF_COACH_DEV_MAX_BASE_OVR,
  STAFF_COACH_DEV_OVR_LIFT,
  STAFF_COACH_LATE_STAMINA_REDUCTION,
  STAFF_COACH_LINE_LIFT,
  STAFF_COACH_LIST,
  STAFF_COACH_SUB_COMBINED_CAP,
  STAFF_COACH_SUB_OVR_LIFT,
  STAFF_COACH_TACTIC_MATCHUP_MULT,
  STAFF_COACH_TACTIC_OVR_LIFT,
} from '../../engine/staffCoachEngine';
import { MAX_MATCH_SUBS } from '../../engine/staminaEngine';
import {
  ADVISOR_COOLDOWN_MIN,
  ADVISOR_PROTECTED_UNLOCK_PCT,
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
  COMMAND_ADAPTATION_SPAN,
  COMMAND_ENCOURAGE_SPAN,
  COMMAND_LATE_CHASE_SPAN,
  COMMAND_RECOVERY_SPAN,
  COMMAND_SWITCH_EFFICIENCY_SPAN,
  LATE_CHASE_EVAL_MINUTE,
} from '../../engine/managerCommandEngine';
import { STYLE_TRANSITION_WINDOW_SEC_PER_LEVEL } from '../../engine/teamStyleEngine';
import { TACTIC_LIST, TACTICS } from '../../engine/tacticEngine';
import {
  ADAPTATION_HISTORY_WINDOW,
  ADAPTATION_MAX_AI_OPP_XG_PENALTY,
  ADAPTATION_MAX_AI_XG_BONUS,
  ADAPTATION_MAX_ATT_PENALTY,
  ADAPTATION_MAX_DEF_PENALTY,
  ADAPTATION_MAX_MATCHUP_OVR_PENALTY,
  ADAPTATION_MAX_MID_PENALTY,
  ADAPTATION_MAX_POSSESSION_PENALTY,
  ADAPTATION_MAX_USER_XG_PENALTY,
  COACH_ADAPTATION_MITIGATION,
  COUNTER_SEVERITY_FULL,
  COUNTER_SEVERITY_START,
  ELITE_AI_COUNTER_OVR_THRESHOLD,
  estimateCounterSwitchChance,
  EXPOSURE_DANGER_THRESHOLD,
  EXPOSURE_WARNING_THRESHOLD,
  SKIP_AUTO_VARIATION_TRIGGER,
} from '../../engine/tacticalAdaptationEngine';
import {
  BOTTLENECK_THRESHOLD,
  PLAYSTYLE_AFFINITY_BONUS,
  PLAYSTYLE_CONFLICT_PENALTY,
} from '../../engine/playerRoleTacticsEngine';
import {
  ATTEMPTS_PER_WINDOW,
  TRANSFER_ROULETTE_LEGEND_RATE,
} from '../../engine/transferEngine';
import { UCL_EXTERNAL_TEAMS } from '../../engine/uclEngine';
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
  PLAYER_ROLE_IDS,
  PROTECTED_STAMINA_OVERRIDE_THRESHOLD,
} from '../../types/tactics';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { AttributeRoutesGuideContent } from './AttributeRoutesGuideContent';
import { GuideClubTierSection } from './GuideClubTierSection';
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


/** v12.63.0: guide rows read the real continuous switch-chance curve (warning 54 → danger 76). */
function counterSwitchRange(ovr: number): string {
  const lo = Math.round(estimateCounterSwitchChance({ exposureScore: 54, aiManagerOvr: ovr }) * 100);
  const hi = Math.round(
    estimateCounterSwitchChance({ exposureScore: 76, aiManagerOvr: ovr, consecutiveExactStreak: 8 }) * 100,
  );
  return `${lo}~${hi}%`;
}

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
  const leagueRankBonusRows = getModernLeagueRankBonusTable();
  const uclExtCount = UCL_EXTERNAL_TEAMS.length;
  // one source for every club count the guide shows: league clubs, transfer targets (own club excluded), all clubs incl. UCL-only
  const transferClubCount = clubCount - 1;
  const totalClubCount = clubCount + uclExtCount;
  const tier1UpperM = Math.floor(
    DRAFT_BUDGET_CAP_M * (1 + FFP_TIER1_MAX_EXCESS_RATIO),
  );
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
            className={`min-w-0 border-b-2 px-2 py-2.5 text-[11.5px] transition-colors duration-150 cursor-pointer whitespace-nowrap truncate ${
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
        <span className="text-[10px] font-bold text-slate-500 whitespace-nowrap">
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="hud-title hud-title--gold text-[13px]">
                3구단 룰렛 드래프트 (16인) &amp; 자유 벤치
              </div>
              <span className="hud-chip border-amber-400/35 bg-amber-500/15 text-amber-300">
                5대 리그 {clubCount}구단 · 구단당 {CANDIDATES_PER_REEL}명
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-[11px]">
              <div className="rounded-md bg-canvas p-2.5">
                <div className="font-bold text-slate-100">룰렛 &amp; 프리뷰</div>
                <div className="mt-1 text-slate-400">
                  매 픽 3구단(멀티 3~4인 시 4구단) 출현 · 빅클럽(평균 81+)은
                  포지션 내 균등 랜덤 추출(중하위권은 OVR 상위순), 카드 3장은
                  OVR순 정렬 표시
                </div>
              </div>
              <div className="rounded-md bg-amber-500/8 p-2.5">
                <div className="font-bold text-amber-300">
                  시대별 클래식 (60s~10s · {classicPoolCount}명)
                </div>
                <div className="mt-1 font-mono text-slate-200 tabular-nums">
                  드래프트 {baseLegendPct}% · 멀티 이적창 {transferLegendPct}% 통합 고정
                </div>
                <div className="mt-0.5 text-[10px] text-slate-400">
                  10s 클래식은 현역과 별도 시대 배지로 공존
                </div>
              </div>
              <div className="rounded-md bg-emerald-500/8 p-2.5">
                <div className="font-bold text-emerald-300">드래프트 후 자유 벤치</div>
                <div className="mt-1 text-slate-400">
                  완료 후 벤치 5칸 포지션 제약 해제 · 누르기/끌기 스왑 &amp;{' '}
                  <strong className="text-white">[빠른 선발]</strong> 지원
                </div>
              </div>
            </div>
            <div className="rounded-md border border-emerald-400/25 bg-emerald-500/8 p-2.5 text-[11px]">
              <div className="font-bold text-emerald-200">역제안까지 계산한 예산</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
                <li>이적 시장의 '내 예산 내'는 기준가가 아니라 상대 구단의 최대 역제안(기준가 +20%)까지 감당할 수 있는 선수만 남깁니다.</li>
                <li>잔액 미리보기는 모두 같은 표기를 씁니다. 예산을 넘으면 '−€32M'처럼 앞에 빼기 부호가 붙습니다.</li>
                <li>겨울 이적 마감창의 영입 · 임대 칸은 상단 카운터와 같은 '사용/한도' 형식입니다.</li>
                <li>창은 Esc로 닫히고, 열린 창 안에서 Tab으로 버튼 사이를 이동합니다.</li>
              </ul>
            </div>
            <div className="rounded-md border border-sky-400/25 bg-sky-500/8 p-2.5 text-[11px]">
              <div className="font-bold text-sky-200">실제 소속 그대로</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
                <li>룰렛에 나오는 선수는 EA SPORTS FC 27 공식 스쿼드의 현재 소속을 따릅니다. 게임에 나오는 {totalClubCount}개 구단(5대 리그 {clubCount} · 챔피언스리그 전용 {uclExtCount}) 밖에서 뛰는 선수는 빠졌습니다.</li>
                <li>선수층이 얇아진 구단은 그 구단에 실제로 있는 선수로 채웠습니다. OVR은 이 게임 자체 기준으로 매깁니다.</li>
                <li>선수 이름은 한국 언론 표기에 맞췄고, 스카우트 노트 · 경력 · 팀 득점원도 현재 소속에 맞춰 바뀝니다.</li>
              </ul>
            </div>
          </div>

          {/* 1-2. Progressive OVR Cost vs Legend Flat Price */}
          <div
            id="guide-budget-cost"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="hud-title text-[13px]">
                예산 소프트 캡 €{DRAFT_BUDGET_CAP_M}M &amp; OVR 누진 몸값
              </div>
              <span className="hud-chip border-amber-400/40 bg-amber-500/15 text-amber-200">
                시대별 클래식 전원 €{LEGEND_FLAT_DRAFT_COST_M}M 균일가
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center text-[10.5px] tabular-nums">
              {(
                [
                  ['OVR 78', computePlayerDraftCostM({ ovr: 78, isLegend: false }), false],
                  ['OVR 82', computePlayerDraftCostM({ ovr: 82, isLegend: false }), false],
                  ['OVR 85', computePlayerDraftCostM({ ovr: 85, isLegend: false }), false],
                  ['OVR 88', computePlayerDraftCostM({ ovr: 88, isLegend: false }), false],
                  ['OVR 90', computePlayerDraftCostM({ ovr: 90, isLegend: false }), false],
                  ['클래식 균일', LEGEND_FLAT_DRAFT_COST_M, true],
                ] as [string, number, boolean][]
              ).map(([label, cost, isLeg]) => (
                <div
                  key={label}
                  className={`rounded-md px-2 py-1.5 ${isLeg ? 'bg-amber-500/10' : 'bg-canvas'}`}
                >
                  <div
                    className={`text-[9.5px] font-bold whitespace-nowrap ${
                      isLeg ? 'text-amber-200' : 'text-slate-400'
                    }`}
                  >
                    {label}
                  </div>
                  <div
                    className={`font-mono font-black ${
                      isLeg ? 'text-amber-300' : 'text-white'
                    }`}
                  >
                    €{cost}M
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-canvas px-3 py-2 text-[11px] tabular-nums">
              <span className="text-slate-300">
                현역 슈퍼스타(90~92):{' '}
                <strong className="text-cyan-300">
                  €{computePlayerDraftCostM({ ovr: 90, isLegend: false })}M / €
                  {computePlayerDraftCostM({ ovr: 91, isLegend: false })}M / €
                  {computePlayerDraftCostM({ ovr: 92, isLegend: false })}M
                </strong>
              </span>
              <span className="text-amber-200/90">
                클래식 1명+알짜 주전은 예산 내 가능 · 다수 수집 시 FFP 압박
              </span>
            </div>
          </div>

          {/* 1-3. FFP 3-Tier Comparison Table */}
          <div
            id="guide-budget-ffp"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="hud-title hud-title--crimson text-[13px]">
                FFP 1·2단계 제재 기준표
              </div>
              <span className="hud-chip border-rose-400/35 bg-rose-500/15 text-rose-200">
                초과 시 개막 재정 감사 팝업 1회 통지
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px] tabular-nums">
                <thead className="border-b border-line-strong text-slate-500">
                  <tr>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">구간</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">지출 기준</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">이적 제한</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">케미 · 사기</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">최종 점수</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  <tr>
                    <td className="px-2.5 py-2 font-black text-emerald-300 whitespace-nowrap">
                      예산 준수
                    </td>
                    <td className="px-2.5 py-2 text-slate-200 whitespace-nowrap">
                      €{DRAFT_BUDGET_CAP_M}M 이하
                    </td>
                    <td className="px-2.5 py-2 text-emerald-200 whitespace-nowrap">
                      겨울 영입 최대 {WINTER_MAX_ACQUISITIONS}건 (임대 최대 {WINTER_MAX_LOANS}건)
                    </td>
                    <td className="px-2.5 py-2 text-slate-300 whitespace-nowrap">
                      페널티 없음 · 개막 지원금 + 드래프트 잔액 이월
                    </td>
                    <td className="px-2.5 py-2 font-bold text-emerald-300 whitespace-nowrap">
                      ×1.00 (0%)
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-2 font-black text-amber-300 whitespace-nowrap">
                      FFP 1단계
                    </td>
                    <td className="px-2.5 py-2 text-slate-200 whitespace-nowrap">
                      +1~{FFP_TIER1_MAX_OVERRUN_PCT}% (€{DRAFT_BUDGET_CAP_M + 1}~{tier1UpperM}M)
                    </td>
                    <td className="px-2.5 py-2 text-amber-200 whitespace-nowrap">
                      겨울 영입(현금+임대) 최대 {FFP_TIER1_WINTER_MAX_ACQUISITIONS}건 제한
                    </td>
                    <td className="px-2.5 py-2 text-amber-200 whitespace-nowrap">
                      케미 -{FFP_TIER1_CHEM_PENALTY} · 패배 사기 -{FFP_TIER1_LOSS_MORALE_EXTRA}
                    </td>
                    <td className="px-2.5 py-2 font-black text-amber-300 whitespace-nowrap">
                      -{FFP_TIER1_SCORE_PENALTY_PCT}% 감점
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-2 font-black text-rose-300 whitespace-nowrap">
                      FFP 2단계
                    </td>
                    <td className="px-2.5 py-2 text-slate-200 whitespace-nowrap">
                      +{FFP_TIER1_MAX_OVERRUN_PCT}% 초과 (€{tier1UpperM + 1}M+)
                    </td>
                    <td className="px-2.5 py-2 font-semibold text-rose-200 whitespace-nowrap">
                      겨울 현금 영입 금지 · 단기 임대 최대 {FFP_TIER2_WINTER_MAX_LOANS}건
                    </td>
                    <td className="px-2.5 py-2 font-semibold text-rose-200 whitespace-nowrap">
                      케미 -{FFP_TIER2_CHEM_PENALTY} · 패배 사기 -{FFP_TIER2_LOSS_MORALE_EXTRA}
                    </td>
                    <td className="px-2.5 py-2 font-black text-rose-300 whitespace-nowrap">
                      -{FFP_TIER2_SCORE_PENALTY_PCT}% 감점
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="text-[10.5px] text-slate-400">
              • 위 표의 금액은 빅클럽 기준입니다. 1단계 허용 폭은 중위권 클럽 +{Math.round(CLUB_TIER_PROFILES.mid.ffpStage1Ratio * 100)}%, 스몰클럽 +{Math.round(CLUB_TIER_PROFILES.small.ffpStage1Ratio * 100)}%입니다.
              <br />
              • FFP 1·2단계는 드래프트 잔여 예산 이월이 <strong className="text-slate-200">€0M</strong>(개막 지원금은 지급)이며,
              반환점 <strong className="text-emerald-300">수석 코치 1명 선임</strong>은 FFP와 무관하게 정상 허용됩니다.
              (멀티리그는 기존 3창 기준: 정상 각 {ATTEMPTS_PER_WINDOW}회 · 1단계 {FFP_TIER1_WINDOW1_MAX_ATTEMPTS}/{FFP_TIER1_WINDOW2_MAX_ATTEMPTS}/{FFP_TIER1_WINDOW3_MAX_ATTEMPTS}회 · 2단계 {FFP_TIER2_WINDOW1_MAX_ATTEMPTS}/{FFP_TIER2_WINDOW2_MAX_ATTEMPTS}/{FFP_TIER2_WINDOW3_MAX_ATTEMPTS}회 · UCL {FFP_UCL_SPECIAL_MAX_ATTEMPTS}회)
            </div>
          </div>

          {/* 1-4. Carry-over Cash */}
          <div
            id="guide-budget-cash"
            className="scroll-mt-2 border-t border-line pt-3.5"
          >
            <div className="hud-title text-[13px] mb-2">
              개막 지원금 + 드래프트 잔액 이월 &amp; 경기 수익
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-[11px] tabular-nums">
              <div className="rounded-md bg-emerald-500/8 p-2.5">
                <div className="font-bold text-emerald-300">시즌 1 개막 자금</div>
                <div className="mt-0.5 text-slate-200">
                  체급별 지원금 + 드래프트 잔액 {Math.round(CLUB_TIER_PROFILES.small.draftCarryRate * 100)}%
                </div>
                <div className="text-[10px] text-slate-400">
                  멀티리그는 기본 €{SEASON1_BASE_OPENING_GRANT_M}M + 잔액 100%
                </div>
              </div>
              <div className="rounded-md bg-sky-500/8 p-2.5">
                <div className="font-bold text-sky-300">현금 영입 · 매각 분리</div>
                <div className="mt-0.5 text-slate-200">
                  선수 맞교환 없음 · 타 구단 {transferClubCount}곳 직접 영입
                </div>
                <div className="text-[10px] text-slate-400">
                  겨울 프리미엄 +15~25% · 여름 오프시즌 정가
                </div>
              </div>
              <div className="rounded-md bg-amber-500/8 p-2.5">
                <div className="font-bold text-amber-300">멀티리그 트레이드 환산</div>
                <div className="mt-0.5 text-slate-200">
                  €{CASH_TO_TP_SOFT_CAP_M}M 이하 €1M=+{CASH_TO_TP_RATE} TP · 초과 +{CASH_TO_TP_OVER_CAP_RATE}
                </div>
                <div className="text-[10px] text-slate-400">
                  스타 가드 €{CASH_STAR_GUARD_RELIEF_THRESHOLD_M}M+ 완화 · 클래식 €10M당 +{CASH_LEGEND_CHANCE_PER_10M}%p(최대 +{CASH_LEGEND_CHANCE_MAX_BONUS}%p)
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: 전술·파훼 (5 Tactics, 9 Formations, 8-Match Adaptation, Impact)*/}
      {/* ===================================================================== */}
      {tab === 'tactics' && (
        <div className="space-y-3.5 pb-2 text-xs leading-relaxed text-slate-300">
          {/* 2-1. 5 Tactics & 5-Zone Matchup */}
          <div
            id="guide-tactics-5zone"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="hud-title hud-title--sky text-[13px]">
                5대 팀 전술 &amp; 5구역 실시간 상성
              </div>
              <span className="hud-chip border-sky-400/35 bg-sky-500/15 text-sky-300">
                중원 · 측면 · 전환 · 박스 · 압박
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px] tabular-nums">
                <thead className="border-b border-line-strong text-slate-500">
                  <tr>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">전술</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">강점 상성</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">약점 상성</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">점유</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">특징</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {TACTIC_LIST.map((t) => (
                    <tr key={t.id}>
                      <td className="px-2.5 py-2 font-black text-white whitespace-nowrap">
                        {t.name}
                      </td>
                      <td className="px-2.5 py-2 text-emerald-300 whitespace-nowrap">
                        {t.strongAgainst}
                      </td>
                      <td className="px-2.5 py-2 text-rose-300 whitespace-nowrap">
                        {t.weakAgainst}
                      </td>
                      <td className="px-2.5 py-2 font-mono text-sky-300 whitespace-nowrap">
                        {t.possessionMod >= 0
                          ? `+${t.possessionMod}%`
                          : `${t.possessionMod}%`}
                      </td>
                      <td className="min-w-[220px] px-2.5 py-2 text-slate-400">{t.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="text-[11px] text-slate-400">
              <strong className="text-emerald-300">상성 순환</strong>: 점유율 &gt; 측면 공략 &gt; 선수비 후역습 &gt; 게겐프레싱 &gt; 점유율. 게겐프레싱은 짧은 빌드업을, 선수비 후역습은 높은 라인 뒤를, 측면 공략은 내려선 블록의 측면을, 점유율은 중원을 쥐고 측면에 기대는 팀을 말립니다. 전술마다 얻는 구역만큼 내주는 구역이 있어 같은 선수단끼리 붙이면 어느 전술도 혼자 이기지 않고, 밸런스는 어느 쪽에도 크게 밀리거나 앞서지 않습니다. 전술 적합도는 평범한 선수단이면 다섯 전술 모두 같은 기준에서 시작하고, 차이는 선수 구성에서만 나옵니다.
            </div>
          </div>

          {/* 2-1b. Team style axes & live orders (v12.60) */}
          <div
            id="guide-tactics-team-style"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="hud-title hud-title--sky text-[13px]">
                팀 스타일 5축 &amp; 경기 중 지시
              </div>
              <span className="hud-chip border-sky-400/35 bg-sky-500/15 text-sky-300">
                패스 · 폭 · 템포 · 라인 · 자유도
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="border-b border-line-strong text-slate-500">
                  <tr>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">축</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">경기장에서 달라지는 것</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">대가</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  <tr>
                    <td className="px-2.5 py-2 font-black text-white whitespace-nowrap">패스</td>
                    <td className="px-2.5 py-2 text-slate-300">짧게: 가까운 동료 · 발밑 연계 / 길게: 전진 거리 · 뒷공간</td>
                    <td className="px-2.5 py-2 text-amber-300">짧게는 압박 속 실수, 길게는 점유 감소</td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-2 font-black text-white whitespace-nowrap">공격 폭</td>
                    <td className="px-2.5 py-2 text-slate-300">풀백 · 윙어가 터치라인까지 벌리고 측면 공이 늘어남</td>
                    <td className="px-2.5 py-2 text-amber-300">넓으면 중앙이 얇고, 좁으면 측면이 빔</td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-2 font-black text-white whitespace-nowrap">템포</td>
                    <td className="px-2.5 py-2 text-slate-300">수비가 정비되기 전에 빠르게 전개</td>
                    <td className="px-2.5 py-2 text-amber-300">체력 소모 · 열린 경기</td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-2 font-black text-white whitespace-nowrap">라인 · 압박</td>
                    <td className="px-2.5 py-2 text-slate-300">수비 블록 높이 · 압박 시작 거리 · 압박 인원</td>
                    <td className="px-2.5 py-2 text-amber-300">높으면 뒷공간 · 체력, 낮으면 높은 곳 탈취 감소</td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-2 font-black text-white whitespace-nowrap">자유도</td>
                    <td className="px-2.5 py-2 text-slate-300">자리 바꾸기 · 1대1 돌파 · 드리블 증가(기본값까지 완만, 최대 단계에서 크게)</td>
                    <td className="px-2.5 py-2 text-amber-300">대형 이탈 · 선수 기량 의존</td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-2 font-black text-white whitespace-nowrap">볼 잃은 뒤</td>
                    <td className="px-2.5 py-2 text-slate-300">역압박: 되찾으러 가는 시간 단계당 +{STYLE_TRANSITION_WINDOW_SEC_PER_LEVEL}초 / 재정비: 곧바로 대형 복귀</td>
                    <td className="px-2.5 py-2 text-amber-300">역압박은 체력 · 뒷공간, 재정비는 높은 곳 탈취 감소</td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-2 font-black text-white whitespace-nowrap">마무리</td>
                    <td className="px-2.5 py-2 text-slate-300">과감한 슈팅: 박스 밖 슈팅 · 빠른 마무리 / 만들어 넣기: 옆 선수에게 한 번 더</td>
                    <td className="px-2.5 py-2 text-amber-300">먼 거리 슈팅은 확률이 낮고, 한 번 더 내주면 막힐 수 있음</td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-2 font-black text-white whitespace-nowrap">코너킥</td>
                    <td className="px-2.5 py-2 text-slate-300">박스 경합: 문전 혼전 · 스크린 / 숏 코너: 2대1 전개 · 박스 밖 발리</td>
                    <td className="px-2.5 py-2 text-amber-300">한쪽으로 기울 뿐 다른 루틴도 계속 섞임</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="text-[11px] text-slate-400">
              모양 5축은 5단계, 세부 지시 3축은 3단계이고 기본 전술마다 자연스러운 기본값이 있습니다(점유율은 짧은 연계 · 숏 코너, 압박은 높은 라인 · 빠른 템포 · 역압박, 역습은 롱볼 · 내려앉기 · 재정비 · 박스 경합, 측면은 넓게). 스타일은{' '}
              <strong className="text-white">선수 능력치를 바꾸지 않고</strong> 움직임 · 선택 · 체력으로만 나타나며, 적합도 점수는 없습니다. 어떤 조합이 통하는지는 스쿼드가 정합니다. 느린 수비진의 높은 라인은 뒷공간을, 체력이 약한 스쿼드의 압박과 빠른 템포는 후반 방전을, 패스 · 판단력이 약한 스쿼드의 짧은 빌드업은 턴오버를 부릅니다. 정말 무리한 조합에만 패널 아래 한 줄 주의가 뜹니다. 상대 구단도 감독 성향과 스쿼드에 맞춘 자기 스타일로 뛰며, 경기 전 전술실에서 두 팀의 스타일 지도를 나란히 볼 수 있습니다.
            </div>
            <div className="text-[11px] text-slate-400">
              <strong className="text-emerald-300">경기 중 지시</strong>: 2D 중계 하단 지시 줄에서 하나를 누르면 다음 장면부터 바뀌고, 다시 누르면 해제됩니다.{' '}
              <strong className="text-slate-200">점유</strong>(템포를 늦추고 짧게 · 체력 <code className="text-sky-300">×0.90</code>) ·{' '}
              <strong className="text-slate-200">위 / 아래 측면</strong>(그쪽으로 공과 사람을 모음) ·{' '}
              <strong className="text-slate-200">뒷공간</strong>(수비 뒤로 넣는 공 · 빠른 전진) ·{' '}
              <strong className="text-slate-200">전방 압박</strong>(라인을 올리고 더 많이 압박 · 체력 <code className="text-sky-300">×1.18</code>). 지시는 남은 경기 계산과 체력에 이어집니다.
            </div>
          </div>

          {/* 2-2. 9 Formations */}
          <div
            id="guide-tactics-formations"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="hud-title text-[13px]">
                {FORMATION_LIST.length}종 포메이션 &amp; 전술 완성도
              </div>
              <span className="hud-chip border-emerald-400/35 bg-emerald-500/15 text-emerald-300">
                빌드업 · 수비 · 전환 3단 변형
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
              {FORMATION_LIST.map((f) => (
                <div
                  key={f.id}
                  className="rounded-md bg-canvas px-2.5 py-2"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono font-black text-white">
                      {f.name}
                    </span>
                    <span className="text-[10px] font-semibold text-emerald-300 whitespace-nowrap">
                      {f.shortTag}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-slate-400">
                    {f.description}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 2-2B. Player-Centric Tactics (Roles, Focal Point, Matchup, Set-Piece, Subs) */}
          <div
            id="guide-tactics-player-roles"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="hud-title hud-title--sky text-[13px] tabular-nums">
                선수 중심 전술 ({PLAYER_ROLE_IDS.length}종 개별 역할 · 중심축 · 세트피스 · 교체 정책)
              </div>
              <span className="hud-chip border-sky-400/35 bg-sky-500/15 text-sky-300 whitespace-nowrap">
                개별 역할 최대 {MAX_INDIVIDUAL_ROLES}명 · 중심축 1명
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-md bg-canvas p-2.5 space-y-1">
                <div className="font-bold text-slate-100">
                  2단계 역할 적합도 (S~D) &amp; 결함 페널티
                </div>
                <div className="text-slate-400">
                  핵심 능력치(65%) + 보조 능력치(35%) + 스타일 친화(
                  <strong className="text-emerald-300">+{PLAYSTYLE_AFFINITY_BONUS}</strong>)·상충(
                  <strong className="text-rose-300">{PLAYSTYLE_CONFLICT_PENALTY}</strong>)으로 평가합니다. 핵심 스탯이{' '}
                  <strong className="text-rose-300">{BOTTLENECK_THRESHOLD} 미만</strong>이면 결함 감점이 적용되어 억지 기용 시 역효과가 납니다.
                </div>
              </div>
              <div className="rounded-md bg-canvas p-2.5 space-y-1">
                <div className="font-bold text-slate-100">
                  IP/OOP 트레이드오프 &amp; 조합 시너지
                </div>
                <div className="text-slate-400">
                  오버래핑 WB(체력 ×1.20)는 측면 화력을 올리지만 뒷공간이 열립니다.{' '}
                  <strong className="text-emerald-300">홀딩 앵커·커버링 CB</strong>를 함께 두면 뒷공간 노출을 60% 상쇄하며, 커버 없는 양측 오버래핑 시 공백 경고가 발생합니다.
                </div>
              </div>
              <div className="rounded-md bg-canvas p-2.5 space-y-1">
                <div className="font-bold text-slate-100">
                  상대 대면 매치업 &amp; 팀 중심축 (공격 3 · 수비 2)
                </div>
                <div className="text-slate-400">
                  경기 전 <strong className="text-slate-200">실제 상대 선발 11명·전술</strong>과 내 개별 역할·팀 중심축을 실시간 대조합니다. 공격 중심축(피니시/플레이메이킹/측면 크랙)은 체력 소모 +15% 및 상대 명장 집중 견제 리스크를 동반합니다. 수비 중심축은 <strong className="text-sky-300">라인 지휘</strong>(수비수 · 수비형 미드필더 · 골키퍼, 체력 +6%)와 <strong className="text-sky-300">방파제</strong>(수비수 · 미드필더, 체력 +12%)이고, 상대의 에이스 전담 마크를 받지 않습니다.
                </div>
                <div className="text-slate-400">
                  2D에서는 능력치가 아니라 선택이 바뀝니다. <strong className="text-sky-300">피니시</strong> 중심축은 박스 안 수비 사이 빈틈 쪽으로 뛰고, 동료는 그가 조금 더 붙어 있어도 마지막 패스를 그에게 넣습니다(공을 뺏기는 장면도 늘어남). <strong className="text-sky-300">측면 크랙</strong>은 측면에서 수비 한 명과 마주 서면 직접 부딪칩니다. 경기 후 전술 리포트의 <strong className="text-slate-200">내 전술 흔적</strong>에 2D로 본 구간의 터치 비율 · 슈팅 · 돌파 · 패스가 숫자로 남습니다.
                </div>
              </div>
              <div className="rounded-md bg-canvas p-2.5 space-y-1">
                <div className="font-bold text-slate-100">
                  세트피스 전담 키커 &amp; 교체 운용 정책
                </div>
                <div className="text-slate-400">
                  <strong className="text-slate-200">PK · 직접 FK · 코너킥</strong> TOP 3 추천 키커를 한 번에 지정합니다. 교체 빈도(보수적/밸런스/적극)·우선순위(체력/승부수/유스)·보호 잠금(최대 {MAX_PROTECTED_PLAYERS}명 · 체력 {PROTECTED_STAMINA_OVERRIDE_THRESHOLD}%↓ 시 자동 해제)으로 경기 후반 운영을 설계합니다.
                </div>
              </div>
              <div className="rounded-md bg-canvas p-2.5 space-y-1">
                <div className="font-bold text-slate-100">
                  전술 · 포메이션 · 역할 3중 공명 &amp; 역할 호흡
                </div>
                <div className="text-slate-400">
                  팀 전술(점유/측면/역습/압박)·포메이션 구조(3백/2미들/3미들/투톱)와 역할이 맞물리면 <strong className="text-emerald-300">공명 우위</strong>가, 어긋나면 대칭 <strong className="text-rose-300">불협화음 페널티</strong>가 작동합니다. 새 역할은 <strong className="text-sky-300">호흡 75% → 3경기 100%</strong>로 숙련되며, 빅매치 중압감을 평점 7.0+로 돌파하면 경험치 +45%를 얻습니다.
                </div>
              </div>
              <div className="rounded-md bg-canvas p-2.5 space-y-1">
                <div className="font-bold text-slate-100">
                  연령 개방형 역할 성장 &amp; 3중 게이트 스타일 해금
                </div>
                <div className="text-slate-400">
                  유망주(21↓)·전성기 도약(22~26세)·늦게 핀 꽃(27~29세 OVR 84↓, 만개 폼 가속)의 역할 핵심 세부능력치가 성장합니다(시즌 +3·단일 +2·통산 +6·비유스 OVR 시즌 +1 상한, OVR 88+/30세+/클래식 제외).{' '}
                  <strong className="text-amber-200">11G+ · 품질 숙련 13.5(유망주 11.25, 6.3↓ -0.5) · 평균 7.10+ · 역할군 임팩트</strong>를 모두 통과해야 스타일 1개(최대 3개 미만)가 해금됩니다.
                </div>
              </div>
              <div className="rounded-md bg-canvas p-2.5 space-y-1">
                <div className="font-bold text-slate-100">
                  GK 개별 역할 2종 (스위퍼 키퍼 · 라인 샷스토퍼)
                </div>
                <div className="text-slate-400">
                  <strong className="text-cyan-200">스위퍼 키퍼</strong>(KIC·POS·IQ, 체력 ×1.04)는 소유 시 박스 앞까지 올라와 뒷공간 스루패스를 먼저 걷어내고 짧은 빌드업 삼각형을 만듭니다.{' '}
                  <strong className="text-indigo-200">라인 샷스토퍼</strong>(REF·DIV·HAN, 체력 ×0.94)는 골라인 근처에서 반사 선방과 안전한 롱 클리어를 맡습니다. 두 역할은 진짜 골키퍼 능력치(+IQ)로 적합도를 매기고 성장합니다.
                </div>
              </div>
              <div className="rounded-md bg-canvas p-2.5 space-y-1">
                <div className="font-bold text-slate-100">
                  새 개별 역할 4종 (폴스 9 · 박스 투 박스 · 섀도 스트라이커 · 턱인 풀백)
                </div>
                <div className="text-slate-400">
                  <strong className="text-sky-200">폴스 9</strong>(PAS·DRI)은 최전방에서 2선으로 내려와 센터백을 끌어내고, 그 틈으로 윙어가 뒷공간을 파고듭니다.{' '}
                  <strong className="text-emerald-200">박스 투 박스</strong>(체력·PAS·DEF, 체력 ×1.18)는 두 박스를 오가며 늦게 쇄도하고 전환 때 복귀합니다.{' '}
                  <strong className="text-amber-200">섀도 스트라이커</strong>(SHO·PAC)는 공격수 뒤에서 늦게 박스로 들어가 세컨볼과 컷백을 마무리합니다.{' '}
                  <strong className="text-indigo-200">턱인 풀백</strong>(DEF·PAC)은 반대편 풀백이 올라가면 센터백 옆으로 좁혀 3백을 만듭니다.{' '}
                  호흡: 폴스 9 + 인사이드 FW · 섀도 ST, 오버래핑 윙백 + 턱인 풀백(비대칭 3백), 레지스타 + 박스 투 박스. 상성: 폴스 9 ▶ 커버링 CB, 볼 위닝 앵커 ▶ 폴스 9 · 섀도 ST, 터치라인 윙어 ▶ 턱인 풀백.
                </div>
              </div>
              <div className="rounded-md bg-canvas p-2.5 space-y-1">
                <div className="font-bold text-slate-100">
                  역할 상성 카운터 · {FOCAL_STREAK_READ_THRESHOLD}연속 중심축 견제 · 전담 마크
                </div>
                <div className="text-slate-400">
                  상대 감독도 선발에 개별 역할·중심축을 운용합니다. <strong className="text-emerald-300">상성 우위</strong> 역할(커버링 CB ▶ 배후 침투 ST, 홀딩 앵커 ▶ 프리롤 10번, 스위퍼 키퍼 ▶ 배후 침투 ST 등)로 맞서면 경기 후 <strong className="text-slate-200">전술 승부처</strong>에 카운터 적중으로 기록됩니다. 같은 중심축을{' '}
                  <strong className="text-rose-300">{FOCAL_STREAK_READ_THRESHOLD}경기 연속</strong> 쓰면 OVR {FOCAL_STREAK_READ_MIN_OVR}+ 감독이 동선을 읽어 중심축 효과가 35~65% 줄고, OVR {AI_ACE_MARK_MIN_OVR}+ 감독은 중심축을 전담 마크합니다(중심축 득점 지분 ↓ · 2옵션 기회 ↑).
                </div>
                <div className="text-slate-400">
                  매치 프리뷰 <strong className="text-slate-200">선수 전술 · 대면 매치업</strong>의 <strong className="text-sky-300">[상대 선수별 역할]</strong> 탭은 상대 감독이 경기에서 실제로 쓰는 역할(GK 포함 최대 3)과 중심축을 선수별로 보여 줍니다.{' '}
                  우리 역할이 이미 상성 우위면 <strong className="text-emerald-300">✓ 카운터 대응 중</strong>, 비어 있으면 <strong className="text-amber-300">⚠ 주의</strong>와 추천 카운터가 표시되고 <strong className="text-white">[카운터 설정]</strong>으로 추천 선수의 역할 선택 창을 바로 엽니다.
                  상대 감독의 역할 효과는 감독 OVR에 따라 0.10~0.24입니다. 1대1 블라인드 편집 중에는 숨겨집니다.
                </div>
              </div>
            </div>
          </div>

          {/* 2-3. 8-Match Exposure Tempo & Danger-Only Alert */}
          <div
            id="guide-tactics-exposure"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="hud-title hud-title--crimson text-[13px]">
                최근 {ADAPTATION_HISTORY_WINDOW}경기 전술 노출도 &amp; 경고 규칙
              </div>
              <span className="hud-chip border-teal-400/35 bg-teal-500/15 text-teal-200">
                전술 분석 코치 -{Math.round(COACH_ADAPTATION_MITIGATION * 100)}% 완화
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] tabular-nums">
              <div className="rounded-md bg-emerald-500/8 p-2.5">
                <div className="font-black text-emerald-300">
                  낮음 (0~{EXPOSURE_WARNING_THRESHOLD - 1})
                </div>
                <div className="text-slate-300 mt-0.5">1~4경기 연속</div>
                <div className="text-[10.5px] text-slate-400 mt-0.5">
                  파훼 없음 · 정상 경기 진행
                </div>
              </div>
              <div className="rounded-md bg-amber-500/8 p-2.5">
                <div className="font-black text-amber-300">
                  주의 ({EXPOSURE_WARNING_THRESHOLD}~{EXPOSURE_DANGER_THRESHOLD - 1})
                </div>
                <div className="text-slate-300 mt-0.5">5~7경기 연속</div>
                <div className="text-[10.5px] text-slate-400 mt-0.5">
                  전술실 배지만 표시(팝업 없음) · 일부 맞춤 대응 시작
                </div>
              </div>
              <div className="rounded-md bg-rose-500/8 p-2.5">
                <div className="font-black text-rose-300">
                  파훼 경계 ({EXPOSURE_DANGER_THRESHOLD}+)
                </div>
                <div className="text-slate-300 mt-0.5">약 {ADAPTATION_HISTORY_WINDOW}경기 연속</div>
                <div className="text-[10.5px] text-slate-400 mt-0.5">
                  스카우팅 팝업 1회 발동 · 변주 해제 후 재진입 시 재무장
                </div>
              </div>
            </div>
            <div className="rounded-md bg-canvas px-3 py-2 text-[11px] text-slate-300">
              포메이션 또는 팀 전술 중 <strong className="text-emerald-300">1가지만 바꿔도</strong> 노출도가
              크게 내려갑니다. 다만 최근 경기 기록은 남아 있어 원래 조합으로 바로 돌아가면 다시 올라갑니다.
            </div>
            <div className="rounded-md border border-sky-400/25 bg-sky-500/8 p-2.5 text-[11px]">
              <div className="font-bold text-sky-200">읽기 쉬운 기록</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
                <li>전술 분석 칼럼은 경고 단계마다 한 번 나오고, 단계가 오르지 않으면 3라운드 동안 쉬어 갑니다.</li>
                <li>
                  팬 게시판 글은 실제 결과를 따릅니다. 무승부에 &apos;꾸역승&apos;, 홈 경기에 &apos;원정 선방&apos;, 한 골 차 승리에 &apos;대승&apos;이
                  붙지 않고, 극장골 기사는 85분 이후 골이 결과를 바꿨을 때만 나옵니다.
                </li>
                <li>구단명 · 선수명 · 스코어 뒤 조사(을/를 · 이/가 · 으로/로)는 이름에 맞춰 붙습니다.</li>
                <li>가이드 · 도움말 수치(엘리트 선 · 갈락티코 · 철학 목표 인원 · 각성 · 구역 xG · FFP)는 게임 설정값을 그대로 읽습니다.</li>
              </ul>
            </div>
          </div>

          {/* 2-4. AI Tiered Counter Impact */}
          <div
            id="guide-tactics-impact"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="hud-title hud-title--crimson text-[13px]">
                상대 감독 등급별 파훼 타격 (전술 변주 필수)
              </div>
              <span className="hud-chip border-rose-400/35 bg-rose-500/15 text-rose-200">
                노출도 {COUNTER_SEVERITY_START}부터 연속 상승 · {COUNTER_SEVERITY_FULL} 최대
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px] tabular-nums">
                <thead className="border-b border-line-strong text-slate-500">
                  <tr>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">상대 감독 등급</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">대응 수준</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">카운터 전술 전환</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">최대 파훼 타격</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  <tr>
                    <td className="px-2.5 py-2 font-bold text-slate-300 whitespace-nowrap">
                      하위권 (OVR ≤79)
                    </td>
                    <td className="px-2.5 py-2 text-slate-400 whitespace-nowrap">제한적</td>
                    <td className="px-2.5 py-2 text-slate-400 whitespace-nowrap">{counterSwitchRange(76)}</td>
                    <td className="px-2.5 py-2 text-slate-400">
                      기본 대응 (최소 30% 반영) · 10경기+ 고정 시 체감 상승
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-2 font-bold text-amber-200 whitespace-nowrap">
                      중상위권 (OVR 80~84)
                    </td>
                    <td className="px-2.5 py-2 text-amber-300 whitespace-nowrap">맞춤 대응</td>
                    <td className="px-2.5 py-2 text-amber-200 whitespace-nowrap">{counterSwitchRange(82)}</td>
                    <td className="px-2.5 py-2 text-slate-300">
                      실효 라인 약 -1.8~-2.6 · 찬스/점유 점진 압박
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-2 font-black text-rose-300 whitespace-nowrap">
                      상위권·명장 (OVR {ELITE_AI_COUNTER_OVR_THRESHOLD}+)
                    </td>
                    <td className="px-2.5 py-2 font-black text-rose-300 whitespace-nowrap">
                      정밀 파훼
                    </td>
                    <td className="px-2.5 py-2 font-semibold text-rose-200 whitespace-nowrap">
                      {counterSwitchRange(88)} (킥오프·전반 18&apos;~28&apos;)
                    </td>
                    <td className="px-2.5 py-2 text-rose-100">
                      실효 A-{ADAPTATION_MAX_ATT_PENALTY} / M-{ADAPTATION_MAX_MID_PENALTY} / D-
                      {ADAPTATION_MAX_DEF_PENALTY} · 상성 -{ADAPTATION_MAX_MATCHUP_OVR_PENALTY} ·
                      점유 -{ADAPTATION_MAX_POSSESSION_PENALTY}% · xG +{ADAPTATION_MAX_AI_XG_BONUS}/-
                      {ADAPTATION_MAX_USER_XG_PENALTY} · 수비억제 {ADAPTATION_MAX_AI_OPP_XG_PENALTY}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="space-y-1 text-[10.5px] text-slate-400">
              <div>
                • <strong className="text-rose-200">장기 고정 가중:</strong> 동일 포메이션·전술을{' '}
                <strong className="text-white">8경기</strong> 넘게 고집하면 파훼 타격이 경기마다 조금씩 커져{' '}
                <strong className="text-white">14경기 연속</strong>에서{' '}
                <strong className="text-rose-300">×1.35</strong>에 이릅니다. 감독 등급 · 노출도 · 고정 기간은 모두 계단 없이 이어지는 곡선입니다.
              </div>
              <div>
                • <strong className="text-emerald-300">코치 자동 변주:</strong> 빠른 진행 · 즉시 결과로 넘기는 경기는 기본 전술의 노출도가{' '}
                <strong className="text-white">{SKIP_AUTO_VARIATION_TRIGGER}</strong> 이상이면 수석코치가 그 경기만 가장 덜 읽힌 전술로 내보냅니다. 전술실에서 다음 경기 전술을 고르면 그대로 두며, 빠른 진행 창의 [코치 변주] 버튼으로 끌 수 있습니다.
              </div>
              <div>
                • 2D 중계에서도 파훼 발동 시 상대의 압박 반경·라인 규율·역습 가속이 즉시 상승하고,
                스코어보드 위 작은 <strong className="text-rose-200">파훼 칩</strong>(누르면 상세)과 경기 리포트에 기록됩니다.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: 스쿼드·각성 (Position Fit, Chemistry/Synergy, 14 Managers, Awakening) */}
      {/* ===================================================================== */}
      {tab === 'squad' && (
        <div className="space-y-3.5 pb-2 text-xs leading-relaxed text-slate-300">
          {/* 3-1. Position Fit */}
          <div
            id="guide-squad-position"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="hud-title text-[13px]">
                복수 주포지션 &amp; 적합도 페널티
              </div>
              <span className="hud-chip border-cyan-400/35 bg-cyan-500/15 text-cyan-300">
                토탈 풋볼 감독 시 0 / -1 / -4 완화
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-nums">
              <div className="rounded-md bg-emerald-500/8 p-2.5">
                <div className="font-black text-emerald-300">주포지션 · 0</div>
                <div className="text-[10.5px] text-slate-400 mt-0.5">
                  복수 주포지션 모두 100%
                </div>
              </div>
              <div className="rounded-md bg-amber-500/8 p-2.5">
                <div className="font-black text-amber-300">부포지션 · -3</div>
                <div className="text-[10.5px] text-slate-400 mt-0.5">
                  호환 쌍 포함 (토탈 0)
                </div>
              </div>
              <div className="rounded-md bg-orange-500/8 p-2.5">
                <div className="font-black text-orange-300">같은 라인 · -6</div>
                <div className="text-[10.5px] text-slate-400 mt-0.5">
                  예: CB→LB (토탈 -1)
                </div>
              </div>
              <div className="rounded-md bg-rose-500/8 p-2.5">
                <div className="font-black text-rose-300">다른 라인 · -15</div>
                <div className="text-[10.5px] text-slate-400 mt-0.5">
                  필드 토탈 -4 (GK 유지)
                </div>
              </div>
            </div>
          </div>

          {/* 3-2. 4-Color Synergy & Team Chemistry (0~100) */}
          <div
            id="guide-squad-chemistry"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="hud-title text-[13px]">
                4색 시너지 연결선 &amp; 팀 케미 (0~100) 구조
              </div>
              <span className="hud-chip border-emerald-400/35 bg-emerald-500/15 text-emerald-300">
                인접 +3 + 감독 ★+1 = 최대 +4
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-nums">
              <div className="rounded-md bg-emerald-500/8 p-2.5">
                <div className="font-bold text-emerald-300"><span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-400 align-middle" aria-hidden="true" />구단·전소속</div>
                <div className="text-[10.5px] text-slate-300 mt-0.5">
                  개인 1선 · 케미 가중 ×{TEAM_CHEMISTRY_LINE_WEIGHTS.club}
                </div>
              </div>
              <div className="rounded-md bg-sky-500/8 p-2.5">
                <div className="font-bold text-sky-300"><span className="mr-1 inline-block h-2 w-2 rounded-full bg-sky-400 align-middle" aria-hidden="true" />같은 국적</div>
                <div className="text-[10.5px] text-slate-300 mt-0.5">
                  개인 1선 · 케미 가중 ×{TEAM_CHEMISTRY_LINE_WEIGHTS.nation.toFixed(1)}
                </div>
              </div>
              <div className="rounded-md bg-amber-500/8 p-2.5">
                <div className="font-bold text-amber-300">
                  <span className="mr-1 inline-block h-2 w-2 rounded-full bg-amber-400 align-middle" aria-hidden="true" />스타일 ({COMPLEMENTARY_STYLE_PAIRS.length}쌍)
                </div>
                <div className="text-[10.5px] text-slate-300 mt-0.5">
                  개인 1선 · 케미 가중 ×{TEAM_CHEMISTRY_LINE_WEIGHTS.style.toFixed(1)}
                </div>
              </div>
              <div className="rounded-md bg-purple-500/8 p-2.5">
                <div className="font-bold text-purple-300">
                  <span className="mr-1 inline-block h-2 w-2 rounded-full bg-purple-400 align-middle" aria-hidden="true" />엘리트 {ELITE_PAIR_MIN_OVR}+
                </div>
                <div className="text-[10.5px] text-slate-300 mt-0.5">
                  개인 1선 · 케미 가중 ×{TEAM_CHEMISTRY_LINE_WEIGHTS.elite}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] tabular-nums">
              <div className="rounded-md bg-canvas px-3 py-2">
                <span className="font-bold text-slate-200">개인 시너지 단계: </span>
                <span className="text-emerald-300 font-mono font-bold">
                  2선 +1 / 4선 +2 / 8선 +3
                </span>
                <span className="text-slate-400"> (+ 감독 궁합 ★+1 별도 합산)</span>
              </div>
              <div className="rounded-md bg-canvas px-3 py-2">
                <span className="font-bold text-slate-200">팀 케미 보정: </span>
                <span className="text-sky-300 font-mono font-bold">
                  {TEAM_CHEMISTRY_NEUTRAL_SCORE}점 기준 ({TEAM_CHEMISTRY_MIN_BONUS}~+
                  {TEAM_CHEMISTRY_MAX_RAW_BONUS})
                </span>
                <span className="text-slate-400">
                  {' '}· 중복 차감(×{TEAM_CHEMISTRY_SYNERGY_DEDUCT_RATIO}) 후 조직력 최대 +
                  {TEAM_CHEMISTRY_ORG_BONUS_CAP}
                </span>
              </div>
            </div>
          </div>

          {/* 3-3. 14 Manager Traits */}
          <div
            id="guide-squad-managers"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="hud-title hud-title--gold text-[13px]">
                {MANAGER_TRAIT_LIST.length}종 감독 특성 도감
              </div>
              <span className="hud-chip border-amber-400/35 bg-amber-500/15 text-amber-200">
                빌드업·전술형 {builderTraits.length}종 · 스페셜리스트 {specialistTraits.length}종
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 text-[11px]">
              {MANAGER_TRAIT_LIST.map((m) => (
                <div
                  key={m.id}
                  className="border-b border-line py-2 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-black text-white">{m.name}</span>
                      <span className={`text-[9.5px] font-semibold whitespace-nowrap ${m.category === 'builder' ? 'text-sky-300' : 'text-amber-300'}`}>
                        {m.category === 'builder' ? '빌드업·전술' : '스페셜리스트'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-slate-400">
                      {m.effectSummary}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 3-4. Permanent Potential Awakening */}
          <div
            id="guide-squad-awakening"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="hud-title hud-title--crimson text-[13px]">
                선수 포텐 폭발 (영구 각성)
              </div>
              <span className="hud-chip border-rose-400/40 bg-rose-500/15 text-rose-200">
                시즌 0~3명 · 시대별 클래식 0%
              </span>
            </div>
            <div className="rounded-md border border-rose-400/25 bg-rose-500/8 p-2.5 text-[11px]">
              <div className="font-bold text-rose-200">한 시즌에 몰리지 않게 · 이어지는 게이지</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
                <li>이번 시즌에 이미 각성한 선수가 늘수록 다음 선수의 집중 육성 속도가 조금씩 느려집니다(1명 뒤 약 56%, 2명 뒤 약 38%).</li>
                <li>시즌이 끝날 때 못 채운 게이지의 {Math.round(AWAKENING_SEASON_CARRY_RATIO * 100)}%(최대 {AWAKENING_SEASON_CARRY_CAP})는 팀에 남은 선수에게 이어집니다. 키우던 선수를 지키면 다음 시즌이 빨라집니다.</li>
              </ul>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-md bg-rose-500/8 p-2.5 space-y-1">
                <div className="font-bold text-rose-200">실제 활약 반영 요소</div>
                <div className="text-[10.5px] text-slate-300">
                  경기 평점(OVR 구간별 6.75~7.4+ 기준 · 8.1+/8.5+ 급상승) · 골/도움/GK·DF 무실점·고평점 ·
                  출전시간(45&apos;+, 풀타임 우대) · 시즌 누적 평점 및 공격포인트/클린시트 비율
                  ({AWAKENING_MIN_SEASON_MATCH}경기·개인 {AWAKENING_MIN_APPEARANCES}출전 이후 · 리그·컵·UCL 전 경기 반영)
                </div>
              </div>
              <div className="rounded-md bg-amber-500/8 p-2.5 space-y-1">
                <div className="font-bold text-amber-200">핵심 3박자 &amp; 기용 완성도</div>
                <div className="text-[10.5px] text-slate-300">
                  <strong className="text-white">① 인접 시너지 4선+(+2↑) · ② OVR 84 이하 · ③ 감독 궁합(★)</strong> 3조건이 대등한 비중으로 반영되며(시너지 2~3선도 급락 없이 완만히 작동),
                  주포지션 적합도(0 우대) · 사기 · 로테이션·부상 관리가 함께 작용합니다.
                </div>
              </div>
            </div>
            <div className="rounded-md bg-canvas px-3 py-2 text-[10.5px] text-slate-300 space-y-1.5">
              <div>
                <strong className="text-teal-300">전용 훈련장 · 집중 육성 (최대 2명 · OVR 89 이하 현역):</strong>{' '}
                리그 <strong className="text-white">[스쿼드/전술]</strong> · UCL <strong className="text-white">[스쿼드]</strong> · 스토리 모드 화면 우측 상단에서 <strong className="text-white">[목록/기록 ↔ 훈련장 ↔ 아카데미 ↔ 성장 기록]</strong> 탭을 전환해
                좌측 포메이션·시너지선을 실시간으로 보며 최대 2명을 훈련장에 보내고, 성골 유스 아카데미를 상시 관리할 수 있습니다.
                <strong className="text-sky-300">[성장 기록]</strong>은 역할 실전 스탯 상승 · 스타일 해금 · 포텐 각성 · 유스/오프시즌 성장을 선수별 최근 40건까지 시간순으로 모아 보여 주며(전체 · 능력치 성장 · 스타일 해금 · 포텐 각성), 선수 상세 창의 [성장 기록]에서도 볼 수 있습니다.
                주포지션 선발 기준으로 <strong className="text-emerald-200">3박자 풀충족 시 일반 약 30~38경기 · 성골 유스 약 24~31경기</strong>,{' '}
                <strong className="text-sky-200">2박자 충족 시 일반 약 66~89경기 · 성골 유스 약 47~65경기</strong>(3박자 대비 2배+ 느림) 내외에서{' '}
                <strong className="text-violet-300">⚡ 잠재력 꿈틀(100%)</strong> 전조를 거쳐 각성에 도달합니다. (1박자 이하는 120~150경기+ 극미량 · 95% 대기, 85~89 고OVR은 난육성)
              </div>
              <div>
                <strong className="text-cyan-300">전조 → 영구 각성 폭발 &amp; 미지정 선수 규칙:</strong>{' '}
                ⚡ 꿈틀 상태에서 <strong className="text-white">강팀전 고평점 · MOM · 연속 공격포인트(수비/GK 무실점·고평점)</strong>를 기록하면 3조건 완성도(시너지 · 감독 궁합 · OVR)에 비례해 영구 각성이 발동합니다. 미지정 선수의 무작위 각성은 억제되나, 리그 MVP급 압도적 시즌 활약 시에는 자력 각성할 수 있습니다(클래식 0%, 시즌 보통 0~3명).
              </div>
              <div>
                <strong className="text-amber-200">드래프트 프리뷰 표기 기준:</strong>{' '}
                미선택 카드에는 미리 노출되지 않으며, 후보를 눌러 <strong className="text-white">선발 슬롯에 프리뷰 배치</strong>했을 때
                OVR 84 이하 원석의 주포지션 적합(0) · 감독 궁합(★) · 인접 시너지(4선+/+2↑)를 실시간 판정해{' '}
                <strong className="text-amber-200">포텐↑</strong> 또는{' '}
                <strong className="text-rose-200">육성</strong>으로 표시됩니다(벤치 프리뷰 시 미표시).
              </div>
              <div>
                <strong className="text-emerald-300">발동 시점:</strong>{' '}
                각성이 성사된 경기 종료 직후(이적시장·코치·부상 알림보다 우선) 즉시 축하 팝업과 함께 영구 반영됩니다. 오른 OVR만큼 세부 능력치도 함께 오르고 이후 경기에서도 그대로 유지됩니다.
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px] tabular-nums">
                <thead className="border-b border-line-strong text-slate-500">
                  <tr>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">대상 등급</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">확률 배율</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">영구 상승폭</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">비고</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  <tr>
                    <td className="px-2.5 py-1.5 font-bold text-emerald-200 whitespace-nowrap">
                      원석·중위권 (≤76 / 77~79 / 80~81 / 82~83 / 84)
                    </td>
                    <td className="px-2.5 py-1.5 text-emerald-300 font-mono whitespace-nowrap">
                      ×2.30 / ×2.00 / ×1.65 / ×1.40
                    </td>
                    <td className="px-2.5 py-1.5 font-mono text-rose-200 whitespace-nowrap">
                      +6~+{AWAKENING_MAX_GAIN} / +5~+{AWAKENING_MAX_GAIN} / +4~+9 / +3~+7 / +3~+6
                    </td>
                    <td className="px-2.5 py-1.5 text-slate-400">
                      79 이하 드물게 +10 · 80~81 최대 +9 · 82~83 최대 +7 · 84 최대 +6 · 시너지 4선+·감독 궁합 함께 충족 시 쾌속
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-1.5 font-bold text-white whitespace-nowrap">
                      상위 주전 (OVR 85~{AWAKENING_SUPERSTAR_OVR_THRESHOLD - 1})
                    </td>
                    <td className="px-2.5 py-1.5 text-sky-300 font-mono whitespace-nowrap">
                      ×0.78
                    </td>
                    <td className="px-2.5 py-1.5 font-mono text-rose-200 whitespace-nowrap">
                      +{AWAKENING_MIN_GAIN}~+4 OVR
                    </td>
                    <td className="px-2.5 py-1.5 text-slate-400">
                      훈련장 투입 가능(난육성 · 매우 느림) · 완만한 성장폭
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-1.5 font-bold text-cyan-200 whitespace-nowrap">
                      최상위 현역 (OVR {AWAKENING_SUPERSTAR_OVR_THRESHOLD}+)
                    </td>
                    <td className="px-2.5 py-1.5 text-amber-300 font-mono whitespace-nowrap">
                      ×{AWAKENING_SUPERSTAR_RATE_MULT} (1/25)
                    </td>
                    <td className="px-2.5 py-1.5 font-mono text-cyan-200 whitespace-nowrap">
                      최대 +{AWAKENING_SUPERSTAR_MAX_GAIN} (상한 {AWAKENING_OVR_HARD_CAP})
                    </td>
                    <td className="px-2.5 py-1.5 text-slate-400">
                      88~89 훈련장 투입 가능(초고난도·극희박) · 인플레 방지 상한 적용
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-1.5 font-bold text-amber-300 whitespace-nowrap">
                      시대별 클래식 (60s~10s)
                    </td>
                    <td className="px-2.5 py-1.5 text-rose-400 font-mono font-bold whitespace-nowrap">
                      0% (제외)
                    </td>
                    <td className="px-2.5 py-1.5 text-slate-500 whitespace-nowrap">-</td>
                    <td className="px-2.5 py-1.5 text-slate-400">
                      시대별 클래식은 각성하지 않음
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-400 tabular-nums">
              <span>
                시즌 누적 감쇠:{' '}
                <strong className="text-slate-200">1명째 ×1.00</strong> →{' '}
                <strong className="text-emerald-200">
                  2명째 ×{AWAKENING_SECOND_COUNT_MULT}
                </strong>{' '}
                →{' '}
                <strong className="text-amber-200">
                  3명째 ×{AWAKENING_THIRD_COUNT_MULT}
                </strong>{' '}
                →{' '}
                <strong className="text-rose-300">
                  4명째+ ×{AWAKENING_FOURTH_PLUS_MULT}
                </strong>
                {' '}(육성 코치는 1~3명째 구간만 가속)
              </span>
              <span>세이브·명예의 전당·일일 랭킹 기록 유지</span>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: 이적·코치 (Transfer Market TP/Needs/Tax + 12 Staff Coaches)    */}
      {/* ===================================================================== */}
      {tab === 'transfer' && (
        <div className="space-y-3.5 pb-2 text-xs leading-relaxed text-slate-300">
          {/* 4-1. Transfer Market Rules */}
          <div
            id="guide-transfer-rules"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="hud-title hud-title--sky text-[13px]">
                현금 중심 이적시장 · 겨울 1회 집중(4대 특집) · 타 구단 {transferClubCount}곳 탐색
              </div>
              <span className="hud-chip border-sky-400/35 bg-sky-500/15 text-sky-300">
                겨울 영입 최대 {WINTER_MAX_ACQUISITIONS}건 · 시장 중 14~18인 유동
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-md bg-canvas p-2.5 space-y-1">
                <div className="font-bold text-white">탭 1 · 마켓 특집 &amp; 스카우트 추천</div>
                <div className="text-slate-300">
                  • 불만·방출 명단 바겐세일 <strong className="text-emerald-300">20~30% 할인</strong> (2~3명 · 초기 사기 -1~-2)
                </div>
                <div className="text-slate-300">
                  • 6개월 단기 임대 <strong className="text-sky-300">OVR 82~86 · 시장가 12~15%</strong> (겨울 최대 {WINTER_MAX_LOANS}명 · 오프시즌 자동 복귀)
                </div>
              </div>
              <div className="rounded-md bg-canvas p-2.5 space-y-1">
                <div className="font-bold text-white">탭 2·3 · 타 구단 {transferClubCount}곳 협상·NFS &amp; 현실적 매각·급매</div>
                <div className="text-slate-300">
                  • 5대 리그 타 구단 {transferClubCount}곳(내 구단 제외) 탐색·구단 협상(<strong className="text-emerald-300">협상 가능</strong>/<strong className="text-amber-300">까다로움</strong>/<strong className="text-rose-300">매우 완강</strong> · 역제안 +8~20% 상한 · 핵심 아이콘 유동 <strong className="text-rose-300">🔒 NFS</strong> &amp; [NFS 제외] 필터)
                </div>
                <div className="text-slate-300">
                  • 실제 구단 수요 기반 매각 오퍼(시장당 1회 타진 · 무응찰 시 <strong className="text-amber-200">OVR 77+ 1회 할인 급매 -30%</strong> 탈출구) · 빅클럽 거액 오퍼(+25~40%) · <strong className="text-slate-200">FA 방출</strong>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10.5px]">
              <div className="rounded-md bg-rose-500/8 px-3 py-2 text-slate-300">
                <strong className="text-rose-300">떠나보낸 선수의 행선지:</strong>{' '}
                방출·재계약 결렬·매각 선수는 실력에 맞는 다른 구단으로 떠나고, <strong className="text-white">그 시즌과 다음 시즌이 끝날 때까지</strong> FA·바겐세일·임대·보스만 명단에 다시 나오지 않습니다(정가 영입은 가능). 5대 리그 모든 구단이 항상 16인 규격을 유지합니다(우리 팀·상대 구단 모두 유일한 GK 보호 잠금).
              </div>
              <div className="rounded-md bg-sky-500/8 px-3 py-2 text-slate-300">
                <strong className="text-sky-300">신규 영입 적응기 &amp; 구단별 스탯 분리:</strong>{' '}
                시즌 중 영입 선수는 <strong className="text-white">3경기</strong> 동안 인접 시너지 절반·실효 OVR -1 적응기를 거치며, 이전 구단과 우리 팀의 스탯·트로피 귀속은 엄격히 분리됩니다.
              </div>
            </div>
            <div className="rounded-md bg-emerald-500/8 px-3 py-2 text-[10.5px] text-slate-300">
              <strong className="text-emerald-300">14~18명 유동 스쿼드 &amp; 파산 방지 안전장치:</strong>{' '}
              시장 진행 중에는 먼저 매각해 자금을 확보(15/16명)하거나 먼저 영입한 뒤 잉여 자원을 정리(17/16명)할 수 있습니다. 시장 마감은 정확히{' '}
              <strong className="text-white">16명 + GK 1명 이상</strong>일 때 가능하며, 15명 이하 상태에서 예산이 부족하면 자유계약(FA) 풀에서{' '}
              <strong className="text-emerald-200">€0 긴급 자유계약 영입</strong> 버튼이 자동 활성화됩니다.
            </div>
            <div className="text-[10.5px] text-slate-400 space-y-1">
              <div>
                • 시즌 중 이적시장은 반환점 <strong className="text-slate-200">겨울 1회(20팀 19R / 18팀 17R)</strong>로 집중 운영되며, 리그 종료 후 UCL 진출 시 별도의 특별 이적시장 없이 <strong className="text-sky-300">곧바로 본선</strong>에 진입합니다.
              </div>
              <div>
                • <strong className="text-rose-300">인기 매물 하이재킹(🔥) &amp; 이중 바가지 원천 차단 · FFP 단순화:</strong> 1차 제안 수락 또는 바겐세일 시 일반 매물 8~12%, 인기 매물(24세↓ 84+ · 86+ · 평점 7.3+ · 바겐세일) 25~42% 확률로 라이벌 구단이 +8~15% 경쟁 입찰을 겁니다(포기 시 속보 발행 · 중복 0%). 단, <strong className="text-emerald-300">구단 역제안을 수락한 영입은 하이재킹 확률 0%</strong>가 보장됩니다. FFP 1단계는 겨울 영입 최대 {FFP_TIER1_WINTER_MAX_ACQUISITIONS}건, 2단계는 현금 영입 금지·단기 임대 최대 {FFP_TIER2_WINTER_MAX_LOANS}건만 허용됩니다.
              </div>
              <div>
                • <strong className="text-sky-300">오프시즌 여름 이적시장 &amp; 4탭 [스쿼드 · 전술] / 당해 시장 재매각 방지:</strong> 6개월 임대 선수가 최우선으로 원소속 구단에 복귀한 뒤, 겨울·여름 모두 4탭 구조(<strong className="text-white">마켓 특집 · 5대 리그 탐색 · 매각/오퍼 · 스쿼드/전술</strong>)로 시장을 나가지 않고도 포메이션·선발/벤치·전술을 즉시 정비할 수 있습니다. 오프시즌 여름 시장에서도 최소 11명까지 현금 매각·방출이 전면 개방되며(마감 전 16명+GK 1명+ 충족 필수), 당해 시장·FA에서 방금 영입한 선수는 시장 마감 전 현금 재매각이 잠금(<strong className="text-amber-300">€0 방출은 허용</strong>)됩니다.
              </div>
              <div>
                • <strong className="text-emerald-300">상시 자유계약(FA) 시장 ([FA 영입]) · 빅클럽 불화 계약 해지 FA &amp; 누르면 열리는 피치 프리뷰:</strong> 정규 리그·UCL·스토리·겨울 FA 풀 전 경로가 단일 규격으로 연동됩니다. 일반 FA는 <strong className="text-slate-100">OVR 72~79(계약금 €2~8M)</strong>, 32세+ 노장 베테랑(최대 1~2명)은 <strong className="text-sky-300">OVR 80~81(€6~12M)</strong>로 제한되며, <strong className="text-emerald-300">€0 무료 영입은 OVR 72~76</strong>만 허용됩니다(시즌당 최대 2명 · FFP 2단계 허용). OVR 82+ 신규 FA는 시즌 중 2~3R 전 뉴스 예고 후 풀리는 <strong className="text-rose-300">라커룸 불화 계약 해지(동시 최대 1명 · OVR 83~86 · 계약금 €16M~€26M · 초기 사기 -2)</strong>만 예외 허용되며, 다른 구단이 내보낸 <strong className="text-amber-300">[최근 방출] OVR 82+ 선수</strong>도 시장가 35~45%(최소 €14M+) 계약금이 적용됩니다. 이적시장·FA 우측 피치는 기본으로 <strong className="text-sky-300">현재 내 원본 포메이션</strong>을 보여 주며, 교체할 내 선수를 누르면 본편과 동일한 시너지선 프리뷰가 활성화됩니다.
              </div>
              <div>
                • <strong className="text-amber-300">이적시장 예고 뉴스:</strong> 겨울 개장 4~5R 전(14~18R / 분데스리가 12~16R)과 시즌 막판 여름 개장 전(33~37R / 29~33R)에 실제 바겐세일 후보·빅클럽 거액 오퍼 대상을 미리 정해 두고, 📰 뉴스·커뮤에 불만·방출설 및 스카우트 파견 기사를 사전 보도합니다.
              </div>
              <div>
                • 멀티리그는 기존 3창 룰렛·패키지 트레이드(클래식 출현율 {transferLegendPct}% · 구단 니즈/가상 교체 프리뷰) 규칙을 별도 유지합니다.
              </div>
            </div>
          </div>

          {/* 4-2. 12 Staff Coaches Catalog */}
          <div
            id="guide-transfer-coaches"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="hud-title text-[13px]">
                반환점 수석 코치 {STAFF_COACH_LIST.length}종 전체 도감
              </div>
              <span className="hud-chip border-emerald-400/35 bg-emerald-500/15 text-emerald-300">
                겨울 이적시장(19R/17R) 분야별 1명씩 3명 추천 → 1명 선임
              </span>
            </div>
            <div className="flex flex-col gap-0.5 text-[10.5px] text-slate-400 tabular-nums">
              <span className="font-semibold text-sky-200">
                전술 특화(5종): 해당 전술 A/M/D +{STAFF_COACH_TACTIC_OVR_LIFT} · 상성 ×{STAFF_COACH_TACTIC_MATCHUP_MULT}
              </span>
              <span className="font-semibold text-emerald-200">
                라인 강화(3종): 전담 라인 +{STAFF_COACH_LINE_LIFT} · 케미 +{STAFF_COACH_CHEM_LIFT}
              </span>
              <span className="font-semibold text-amber-200">
                시스템(4종): 노출 -{Math.round(COACH_ADAPTATION_MITIGATION * 100)}% · 후반 체력 -{Math.round(STAFF_COACH_LATE_STAMINA_REDUCTION * 100)}% · 교체 +{STAFF_COACH_SUB_OVR_LIFT}(합산 상한 {STAFF_COACH_SUB_COMBINED_CAP}) · ≤{STAFF_COACH_DEV_MAX_BASE_OVR} +{STAFF_COACH_DEV_OVR_LIFT}/각성 ×{STAFF_COACH_DEV_AWAKENING_MULT}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {STAFF_COACH_LIST.map((coach) => (
                <div
                  key={coach.id}
                  className="rounded-md bg-canvas p-2.5 flex items-center gap-2.5"
                >
                  <div className="flex h-12 w-11 shrink-0 items-center justify-center rounded-md bg-raised overflow-hidden">
                    <PixelManagerAvatar
                      avatar={coach.avatar}
                      clubPrimaryColor={coach.clubPrimaryColor}
                      clubSecondaryColor={coach.clubSecondaryColor}
                      size={36}
                      pose="default"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-black text-white truncate">
                        {coach.name}
                      </span>
                      <span className="text-[9.5px] font-semibold text-slate-500 whitespace-nowrap">
                        {STAFF_COACH_CATEGORY_LABELS[coach.category]}
                      </span>
                    </div>
                    <div className="text-[10px] font-bold text-emerald-300 mt-0.5">
                      {coach.shortBadge}
                    </div>
                    {coach.tacticId && (
                      <div className="text-[9.5px] text-sky-300/90">
                        대상: {TACTICS[coach.tacticId]?.name}
                      </div>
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
        <div className="space-y-4 pb-2 text-xs leading-relaxed text-slate-300">
          {/* 5-1. 2D Broadcast & Live Auto-Progress */}
          <div
            id="guide-match-broadcast"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="hud-title hud-title--sky text-[13px]">
                2D 리얼리스틱 중계 &amp; 라이브 자동진행
              </div>
              <span className="hud-chip border-sky-400/35 bg-sky-500/15 text-sky-300">
                교체 최대 {MAX_MATCH_SUBS}명 · 1x/2x/4x
              </span>
            </div>
            <div className="rounded-md border border-sky-400/25 bg-sky-500/10 p-2.5 text-[11px]">
              <div className="font-bold text-sky-200">라이브 공격 · 결과 고정</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
                <li>경기 중 전술 · 교체 · 지시를 바꿔도 진행 중인 공격 장면은 마무리까지 갑니다.</li>
                <li>공격을 만드는 빈도는 양 팀 전력에서 나오며, 그 하프에 이미 만든 찬스로는 바뀌지 않습니다. 지시를 바꾸면 남은 시간의 빈도가 바뀝니다.</li>
                <li>생방송 경기는 시작할 때 결과 시드를 저장합니다. 다시 불러와도 같은 결과가 나오며, 결과를 바꾸는 건 하프타임 결정입니다.</li>
              </ul>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
              <div className="rounded-md bg-canvas p-2.5">
                <div className="font-bold text-white">직접 2D 지휘 · 터치라인 개입</div>
                <div className="mt-0.5 text-slate-400">
                  하프타임(45&apos;) 수싸움 · 최대 {MAX_MATCH_SUBS}명 교체 ·{' '}
                  <strong className="text-slate-200">🔒 잠그기 / ⚖️ 균형 / 🔥 총공세</strong> 원탭 전환 및{' '}
                  <strong className="text-amber-300">1:1 밀착 마크</strong>(수비·속도·피지컬·체력·포지션·볼위너/스토퍼 적합도 기반 ★최적/✓추천 표시 · 타깃 최대 -74% 봉쇄 · 담당자 체력 ×1.32) ·{' '}
                  <strong className="text-emerald-300">지시 줄</strong>(점유 · 위/아래 측면 · 뒷공간 · 전방 압박)
                </div>
              </div>
              <div className="rounded-md bg-canvas p-2.5">
                <div className="font-bold text-sky-300">라이브 자동진행</div>
                <div className="mt-0.5 text-slate-400">
                  5·7·9초 템포 · 경기 사이 3초 로딩 대기로 다음 상대 확인 ·
                  일시정지 후 [2D 경기 중계 입장] 난입 및 컵/이적/부상 자동 정지
                </div>
              </div>
              <div className="rounded-md bg-canvas p-2.5">
                <div className="font-bold text-emerald-300">자동진행 중 전술 수정</div>
                <div className="mt-0.5 text-slate-400">
                  경기 사이 3초 대기 중 하단 전술실(또는 [전술 수정])에서 전술·
                  포메이션·선발을 바꾸면 바로 다음 경기에 즉시 반영
                </div>
              </div>
            </div>
            <details className="group rounded-md border border-line bg-canvas/60">
              <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-[11px] font-bold text-slate-200 [&::-webkit-details-marker]:hidden">
                <span>세부 규칙 · 동작 · 연출</span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <div className="space-y-2 border-t border-line p-2.5">
            <div className="rounded-md border border-emerald-400/25 bg-emerald-500/10 p-2.5 text-[11px]">
              <div className="font-bold text-emerald-200">감독 지휘 · 격려와 사기 · 2탭 벤치</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
                <li>
                  <strong className="text-white">지휘 3축</strong>: 감독 특성과 수석코치가 전술 지휘 · 동기 부여 · 위기 관리 등급을 정합니다. 전술 지휘는 집중 지시로 얻는 이득(최대 {Math.round(COMMAND_ADAPTATION_SPAN * 100)}%), 동기 부여는 격려 효과(최대 {Math.round(COMMAND_ENCOURAGE_SPAN * 100)}%)와 사기 회복 속도(최대 {Math.round(COMMAND_RECOVERY_SPAN * 100)}%), 위기 관리는 잠그기 · 총공세로 얻는 이득(최대 {Math.round(COMMAND_SWITCH_EFFICIENCY_SPAN * 100)}%)과 코치가 체력을 지적하는 기준을 바꿉니다. 대가는 누구에게나 같고, 영향이 없는 감독은 예전과 똑같습니다. 리그 · 챔피언스리그 스쿼드 화면의 [감독·효과] 탭이 같은 수치를 보여 줍니다.
                </li>
                <li>
                  <strong className="text-white">선수 사기</strong>: 골 · 도움 · 선방에 오르고 실점 · 큰 찬스 실축 · 자책골 · 경고에 떨어지며, 시간이 지나면 제자리로 돌아옵니다(각성 · 좋음 · 보통 · 위축 · 흔들림). 팀 평균 사기는 남은 시간의 경기 결과에 들어갑니다.
                </li>
                <li>
                  <strong className="text-white">격려</strong>: 격려 · 투지 요구 · 침착 유지는 {ENCOURAGE_EFFECT_MINUTES}분 유지, 경기당 {TEAM_ENCOURAGE_MAX}번 · {TEAM_ENCOURAGE_COOLDOWN_MIN}분 간격이고 2D 경기의 압박 · 템포 · 침착함도 바꿉니다. 개인 격려는 하단 카드에서 경기당 {PLAYER_ENCOURAGE_MAX}번 · {PLAYER_ENCOURAGE_COOLDOWN_MIN}분 간격입니다.
                </li>
                <li>
                  <strong className="text-white">2탭 벤치</strong>: 하단 11인 카드에 실시간 평점({LIVE_RATING_MIN}~{LIVE_RATING_MAX}) · 사기 · 체력이 보이고, 후반 · 연장전에 카드를 누르면 포지션 적합도 순 벤치 후보가 나와 한 번 더 눌러 교체합니다. 연장전에는 교체 1장이 더 생깁니다.
                </li>
                <li>
                  <strong className="text-white">경기 평점</strong>: 두 팀 모두 실제로 뛴 선발과 교체 선수만 평점 · 출전 시간을 받습니다. 교체로 들어온 선수는 들어온 시간부터 셉니다.
                </li>
                <li>
                  <strong className="text-white">코치 제안</strong>: {ADVISOR_WINDOW_FROM}~{ADVISOR_WINDOW_TO}분에 체력 · 경고 · 부진한 공격수 교체를 한 줄로 제안하고 경기는 멈추지 않습니다. 제안은 {ADVISOR_COOLDOWN_MIN}분 간격이고, [무시]한 선수는 체력이 {ADVISOR_PROTECTED_UNLOCK_PCT}% 이하가 될 때까지 다시 제안하지 않습니다. [75&apos; 정지]를 켜 두면 후반 75분에 한 번 멈춥니다.
                </li>
                <li>
                  <strong className="text-white">작전 성과 · 1:1 비교</strong>: 경기 후 리포트의 터치라인 작전 성과는 지시 · 교체 · 격려 가운데 흐름을 가장 크게 바꾼 순간 최대 {INTERVENTION_REPORT_MAX}개를 앞뒤 {INTERVENTION_WINDOW_MIN}분 찬스(우리:상대)와 함께 보여 줍니다. 선수 상세의 [1:1 비교]는 같은 포지션 동료부터 골라 능력치를 겹쳐 봅니다.
                </li>
              </ul>
            </div>
            <div className="rounded-md border border-sky-400/25 bg-sky-500/10 p-2.5 text-[11px]">
              <div className="font-bold text-sky-200">2D 결정력 맞춤 · 선수 자신감 · 지휘 연결</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
                <li>
                  <strong className="text-white">결정력 맞춤</strong>: 경기 결과의 찬스(xG)는 이미 누가 슈팅하고 누가 골문을 지키는지를 담고 있습니다. 2D 경기는 그 찬스를 양 팀 공격진의 슈팅과 상대 키퍼의 선방으로 다시 나눠, 좋은 키퍼를 만나면 더 많이 두드리고 약한 키퍼를 만나면 덜 두드립니다. 한 하프에 담을 수 있는 공격 장면은 두 팀이 더 필요한 만큼 나눠 씁니다.
                </li>
                <li>
                  <strong className="text-white">선수 자신감</strong>: 골 · 도움 · 선방으로 사기가 오른 선수는 2D에서 슈팅과 돌파를 더 자주 고르고, 실축 · 실점으로 흔들린 선수는 패스로 풀어 갑니다. 후반이나 교체 뒤에 다시 시작해도 그때까지의 사기를 이어받습니다.
                </li>
                <li>
                  <strong className="text-white">지휘 연결</strong>: 경기 중 바꾼 개인 역할과 역할 공명 이득은 전술 지휘 등급만큼(최대 {Math.round(COMMAND_ADAPTATION_SPAN * 100)}%) 더 빨리 · 덜 먹힙니다. {LATE_CHASE_EVAL_MINUTE}분 이후 지고 있으면 동기 부여 등급이 추격의 절박함을 최대 {Math.round(COMMAND_LATE_CHASE_SPAN * 100)}% 바꾸며, 대가는 그대로입니다.
                </li>
                <li>
                  <strong className="text-white">중계 기록 · 작전 성과</strong>: 격려 적중 · 총공세 적중 · 잠그기 성공 · 조커 적중처럼 지시가 결과로 이어진 순간을 남기고, 한 골은 한 번만 기록합니다. 경기 후 작전 성과에는 지시 앞뒤 xG와 교체 선수의 골 · 도움이 함께 나옵니다.
                </li>
              </ul>
            </div>
            <div className="rounded-md border border-emerald-400/25 bg-emerald-500/10 p-2.5 text-[11px]">
              <div className="font-bold text-emerald-200">경기 중 전술 콘솔 · 빠른 참고 · 작전 성과 헤드라인</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
                <li>
                  <strong className="text-white">전술 콘솔</strong>: 템포(잠그기 · 균형 · 총공세)는 위 토글, 지시 · 격려 · 마크 · 역할은 아래 탭에서 바꿉니다. PC에서는 해설 옆, 모바일에서는 경기장 아래, 전체 화면에서는 경기장 아래 독에 같은 콘솔이 붙고, 후반에는 독에서 바로 교체할 수 있습니다.
                </li>
                <li>
                  <strong className="text-white">빠른 참고</strong>: 콘솔의 <strong className="text-white">?</strong>를 누르면 지시마다 한 줄 요약과 얻는 것(초록) · 치르는 대가(붉은색) 태그가 나옵니다. PC는 경기장 옆 오른쪽 서랍, 모바일은 아래 시트로 열리고, 여는 동안 싱글 경기는 잠시 멈춥니다(멀티 실시간 대전은 계속 진행).
                </li>
                <li>
                  <strong className="text-white">작전 성과 헤드라인</strong>: 지시를 내린 시간 · 그때의 스코어 · 이후 결과에 따라 한 줄 문장이 달라지고, 찬스 · xG · 이후 골은 아래 작은 태그로 정리됩니다. 같은 경기를 다시 보면 같은 문장이 나옵니다.
                </li>
                <li>
                  <strong className="text-white">스코어 기록</strong>: 하프타임 · 종료 기록 줄의 스코어는 2D 경기장에서 실제로 들어간 골에 맞춥니다.
                </li>
                <li>
                  <strong className="text-white">컵 · 챔피언스리그 리포트</strong>: 컵 대회와 챔피언스리그 경기의 전술 리포트도 그 경기 기록에 남아 직전 경기 · 대진표 · 경기 상세에서 볼 수 있습니다. 세이브에는 리그와 같이 대회마다 최근 경기의 리포트만 남습니다.
                </li>
              </ul>
            </div>
            <div className="rounded-md border border-emerald-400/25 bg-emerald-500/10 p-2.5 text-[11px]">
              <div className="font-bold text-emerald-200">연장전도 경기장에서</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
                <li>
                  <strong className="text-white">연장 전 · 후반</strong>: 91 ~ 105분, 106 ~ 120분의 골 · 선방 · 찬스 · 카드 · 평점도 경기장에서 일어난 대로 정해집니다. 연장 전반은 90분의 점수 · 슈팅 · xG에서, 연장 후반은 105분 기록에서 이어 갑니다.
                </li>
                <li>
                  <strong className="text-white">승부차기</strong>: 경기장의 120분 점수(두 경기 합산 포함)가 같을 때만 갑니다. 차는 순서와 결과는 키커 · 골키퍼 능력으로 정해지고, 퇴장당한 선수는 차지 않습니다.
                </li>
                <li>
                  <strong className="text-white">바로 종료 · 문자 중계</strong>: 연장 중에 바로 종료하면 본 구간은 경기장 결과, 남은 시간은 기존 계산입니다. 문자 중계로 보다가 연장 중에 2D로 들어오면 들어온 뒤부터 경기장에서 정해집니다.
                </li>
                <li>
                  <strong className="text-white">모드</strong>: 싱글 시즌의 리그 · 컵 · 챔피언스리그, 스토리 모드, 드림 매치가 모두 같고, 멀티플레이는 방장 기록을 함께 봅니다.
                </li>
                <li>
                  <strong className="text-white">짧은 구간의 공격</strong>: 한 팀의 최소 공격량이 구간 길이에 비례합니다. 연장처럼 짧은 구간에서 약팀이 평균 팀만큼 공격하지 않습니다.
                </li>
              </ul>
            </div>
            <div className="rounded-md border border-emerald-400/25 bg-emerald-500/10 p-2.5 text-[11px]">
              <div className="font-bold text-emerald-200">결과는 경기장에서 · 중간 합류 · 드림 매치</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
                <li>
                  <strong className="text-white">중간 합류</strong>: 문자 중계에서 2D로 들어오면 들어온 분까지는 본 기록(골 · 카드 · 찬스)이 남고, 그 뒤는 경기장에서 일어난 대로 정해집니다. 2D는 그 시점의 점수 · 슈팅 · xG에서 이어 가고, 경고 · 퇴장은 경기장에서 불린 반칙에서만 나옵니다.
                </li>
                <li>
                  <strong className="text-white">드림 매치</strong>: 전 · 후반의 골 · 선방 · 찬스 · 카드 · 평점이 싱글 경기처럼 경기장에서 정해집니다. 바로 종료하면 본 구간은 경기장 결과, 남은 시간은 기존 계산입니다.
                </li>
                <li>
                  <strong className="text-white">공격 빈도</strong>: 양 팀 선수 · 전술 · 케미 · 감독으로 계산한 전력에서만 나오고, 그 하프에 만든 찬스가 많든 적든 늘거나 줄지 않습니다. 강한 팀은 경기장에서도 패스 · 마무리 · 골키퍼가 좋으므로 빈도는 전력 차이를 일부만 따르고, 공을 앞쪽에서 오래 가진 팀일수록 자주 공격합니다.
                </li>
                <li>
                  <strong className="text-white">그대로인 것</strong>: 멀티플레이는 두 화면이 같은 경기를 보도록 방장 기록을 함께 봅니다. 연장전도 경기장에서 정해집니다.
                </li>
              </ul>
            </div>
            <div className="rounded-md border border-emerald-400/25 bg-emerald-500/10 p-2.5 text-[11px]">
              <div className="font-bold text-emerald-200">실축 동작 52종 · 작은 몸짓 · 오버래핑</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
                <li>
                  <strong className="text-white">실축 동작</strong>: 퍼스트 터치 7 · 드리블 8 · 몸싸움 5 · 슈팅 14 · 패스 8 · 수비 5 · 골키퍼 5종. 거리 · 각도 · 압박 · 몸 방향이 맞을 때만 나오고, 경기 결과에는 영향이 없습니다.
                </li>
                <li>
                  <strong className="text-white">작은 몸짓</strong>: 태클 성공의 주먹, 파울 당한 선수의 찡그림과 항의, 파울한 선수의 펼친 두 손, 골키퍼 손짓 지시, 공 없는 쪽 센터백의 라인 올리기 · 마크 짚기, 동료끼리 엄지 · 박수 · 미안 손짓. 경기당 25번 안팎이고 공을 가진 선수는 하지 않습니다.
                </li>
                <li>
                  <strong className="text-white">오버래핑</strong>: 상대 진영 측면에서 앞이 막힌 윙어는 뒤에서 올라오는 풀백을 보면 공을 잠깐 지켜 겹쳐 뛸 시간을 벌어 줍니다(패스 · 시야가 좋을수록 자주). 겹쳐 뛰지 않는 풀백은 바로 뒤에서 받쳐 줍니다. 한번 시작한 오버래핑은 공보다 앞서거나 윙어가 안으로 파고들어도 끝까지 달립니다.
                </li>
                <li>
                  <strong className="text-white">박스 침투 · 박스 마크</strong>: 측면 깊숙이 공이 있으면 스트라이커가 박스로 들어가고, 수비는 박스 안 침투자를 한 명씩 짝지어 골문 쪽에서 잡습니다.
                </li>
                <li>
                  <strong className="text-white">라인 앞 판단</strong>: 아무도 붙지 않았는데 드리블로 공을 끌고 라인 밖으로 나가지 않습니다. 라인이 가까우면 꺾거나 공을 세웁니다.
                </li>
              </ul>
            </div>
            <div className="rounded-md border border-sky-400/25 bg-sky-500/10 p-2.5 text-[11px]">
              <div className="font-bold text-sky-200">수비 중심축 · 떨림 없는 연출 · 격려 색과 소리</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
                <li>
                  <strong className="text-white">수비 중심축</strong>: <strong className="text-sky-300">라인 지휘</strong>는 수비 라인을 한 줄로 세우고 상대가 패스를 고를 때 함께 올라서며, <strong className="text-sky-300">방파제</strong>는 우리 진영에 들어온 상대 에이스를 골문 쪽에서 먼저 잡습니다. 경기 후 내 전술 흔적에 볼 탈취 · 라인 전진 · 오프사이드 유도 · 상대 슈팅이 남습니다.
                </li>
                <li>
                  <strong className="text-white">흔들림 · 슬로모션</strong>: 큰 충돌의 화면 흔들림은 낮게 한 번 밀리고, 화면 전체가 같이 움직여 선수가 떨지 않습니다. 슬로모션은 위력 있는 슈팅과 그 결과 직후에만 짧게 걸립니다.
                </li>
                <li>
                  <strong className="text-white">발밑 패스</strong>: 달리는 동료의 발밑으로 주는 짧은 패스는 공이 닿을 때 그가 있을 자리로 갑니다.
                </li>
                <li>
                  <strong className="text-white">격려 색 · 소리</strong>: 격려(초록 · 금색) · 투지 요구(호박 · 붉은색) · 침착 유지(하늘색)마다 선수 발밑 고리와 짧은 효과음이 다르고, 개인 격려는 그 선수에게만 퍼집니다. 효과음은 음소거를 따릅니다.
                </li>
                <li>
                  <strong className="text-white">하프타임 코치</strong>: 전반을 2D로 본 경기에서는 경기장에서 실제로 나온 스코어 · xG로 분석합니다.
                </li>
              </ul>
            </div>
            <div className="rounded-md bg-canvas px-3 py-2 text-[11px] text-slate-400 space-y-1.5">
              <div>
                <strong className="text-slate-200">실축형 무상한 경기 지표:</strong> 점유율·기대득점(xG)·슈팅·유효슈팅·득점에는 인위적 상·하한이 없으며, 양 팀 선수 능력치·라인업·전술 상성·경기 흐름에 따라 자연스러운 곡선으로 산출되어 2D 중계와 결과표에 1:1 동기화됩니다.
              </div>
              <div>
                <strong className="text-emerald-300">플레이가 정하는 결과 (싱글 플레이 2D):</strong> 골·선방·블록·빗나감은 미리 정해 두지 않고 경기장에서 일어난 대로 정해지며, 스코어·득점자·도움·슈팅·xG·평점이 그 하프 그대로 경기 결과에 들어갑니다(중간에 즉시 종료하면 남은 시간은 기존 계산, 문자 중계에서 중간에 들어오면 들어온 뒤부터 경기장 결과 · 드림 매치와 연장 전 · 후반도 같음). 팀 전력은 공격을 만드는 횟수(기회의 양)로 반영되고, 공격 모양은 팀 색깔을 따릅니다(점유는 짧은 삼각 패스로 박스 안까지 · 침투 패스 · 컷백 · 이른 크로스 · 안으로 접고 감아 차기 · 뛰어난 드리블러의 단독 돌파). 결정적인 슈팅·1대1·침투 패스·컷백·박스 안 연계·크로스가 시작되면 카메라가 당겨 비추고, 위력 있는 슈팅이 날아가는 순간과 그 결과 직후에만 짧은 <strong className="text-amber-300">슬로우 하이라이트</strong>가 걸리며(1배속 약 <code className="text-sky-300">0.5배</code> · 2배속 약 <code className="text-sky-300">0.7배</code> · 4배속 없음), 결과는 그동안 실제로 갈립니다. 옆으로 <code className="text-sky-300">1.3~2.4m</code> 지나가는 패스에는 가까운 선수가 다리를 뻗거나 슬라이딩으로 몸을 던지고(수비력·IQ가 높을수록 빨리 반응), 빠른 동작에는 짧은 잔상이 남습니다. 골키퍼는 두 장갑 사이로 공을 감싸 잡고 들고 다니며, 코너킥은 수비수에 맞은 공이 골라인을 실제로 넘었을 때만 주어집니다. 멀티플레이는 방장 기록을 모두가 함께 보는 기존 방식을 유지합니다. 승부차기는 경기장의 120분 점수가 같을 때만 열리고, 차는 결과는 키커 · 골키퍼 능력으로 정해집니다.
              </div>
              <div>
                <strong className="text-amber-300">카드 · 추가 시간 · 종료 휘슬:</strong> 싱글 플레이 2D 경기의 경고 · 퇴장은 경기장에서 실제로 불린 반칙에서만 나오며(득점 기회 저지는 퇴장, 무모한 태클 · 역습을 끊는 반칙 · 반복된 반칙은 경고, 두 번째 경고는 퇴장, 퇴장은 후반 55분 이후), 공이 멈췄을 때 꺼내고 그대로 기록 · 타임라인 · 평점(경고 -0.25 · 퇴장 -1.1)에 들어갑니다. 반칙을 당한 선수는 쓰러졌다가 일어나고, 그동안 다른 선수들은 걸음을 늦추며 동료에게 다가가거나 프리킥 자리로 움직입니다. 추가 시간은 그 하프의 골 · 경고 · 반칙 · VAR · 교체 · 페널티킥만큼 붙고(전반 1~6분 · 후반 2~9분), 스코어보드에 <strong className="text-white">+N</strong>, 시계와 기록에 <strong className="text-white">45+2&apos;</strong>처럼 표시됩니다. 시간이 다 돼도 슈팅 · 위험한 공격 · 세트피스 중이면 공이 나가거나 공격이 끊길 때 휘슬이 울립니다.
              </div>
              <div>
                <strong className="text-sky-300">곡선으로 고르는 슈팅 · 연속 돌파 · 옆걸음:</strong> 정해진 각도나 능력치 문턱은 없습니다. 박스 안이나 박스 앞에서 슈팅 각이 <code className="text-sky-300">8°~22°</code> 사이로 열릴수록 슈팅 매력이 매끄럽게 커지고, 마무리 능력 · 판단(IQ) · 성향 · 체력에 따라 매 순간 확률로 때리며, 더 좋은 자리에 빈 동료가 있으면 판단이 좋은 선수일수록 내줍니다. 한 명을 제친 뒤 다음 수비수에게 다시 도전할지는 드리블(82.5 안팎에서 가장 빠르게 늘어나는 곡선) · 성향 · 체력으로 정해지고, 제칠 때마다 의지가 줄어 최고의 드리블러도 한두 명 뒤에 패스나 슈팅을 고르기도 합니다. 옆으로 1~4.2m 지나가는 공에는 옆걸음(초속 4~6m) · 짧은 홉 · 옆으로 발 뻗기로 반응하고, 민첩성과 판단(IQ)이 좋을수록 더 자주 읽습니다. 코너킥은 수비수에 맞고 실제로 골라인을 넘은 공에만 주어집니다.
              </div>
              <div>
                <strong className="text-amber-300">패스 성공률 · 사운드 · 구장 · 카메라:</strong> 패스 성공률은 공이 발을 떠나 동료 · 상대 · 라인 밖 중 어디서 끝나는지로 셉니다(싱글 플레이 2D 오픈 플레이 약 <code className="text-sky-300">77%</code> · 짧은 패스 약 <code className="text-sky-300">89%</code> · 스루패스 · 크로스 50%대). 경기 소리(터치 · 패스 · 슈팅 · 골대 · 선방 · 골망 · 휘슬 · 관중)는 중계 바의 스피커 버튼으로 끄고 켜며, 4배속에서는 큰 장면만 들립니다. 홈 구장마다 잔디 깎는 무늬(줄무늬 · 격자 · 다이아몬드 · 넓은 띠, 결승은 격자)가 다르고, 야간에는 조명탑 네 개의 옅은 그림자가 생깁니다. 골대는 금속 기둥 · 크로스바 · 옆 · 지붕 · 뒷그물이 서 있는 입체로 그려지고 골이 들어가면 뒷그물이 부풉니다. 카메라는 날아가는 패스 · 슈팅의 도착 지점 쪽으로 미리 움직입니다. 소리 · 화면 흔들림 · 카메라는 화면 전용이라 경기 결과에 영향이 없습니다.
              </div>
              <div>
                <strong className="text-emerald-300">닿아야 부는 반칙 · 몸을 던지는 선수:</strong> 반칙은 몸이 실제로 닿을 때만 불립니다. 반칙 종류마다 몸이 닿는 거리(손으로 잡기 · 밀기 약 <code className="text-sky-300">1.05~1.1m</code>, 태클 · 걸기 <code className="text-sky-300">1.25~1.3m</code>, 슬라이딩 <code className="text-sky-300">1.7m</code>)가 있고, 그보다 멀면 수비수가 먼저 달려들어 그 사이에 닿아야만 휘슬이 울립니다. 제쳐진 수비수의 반칙도 제쳐지는 순간에만 시도합니다. 공이 뒤로 넘어가면 수비수는 능력치 · 성향 · 체력에 따라 전력으로 복귀하고, 라인 밖으로 나가려는 공은 끝까지 쫓아가 슬라이딩으로 살리기도 합니다. 골키퍼는 몸을 날려 슈팅을 품에 안는 다이빙 캐치를, 수비수는 낮게 뜬 슈팅 앞에 발을 뻗는 블록을 합니다. 측면 크로스는 파포스트 쪽 빈 동료가 있으면 수비 머리 위로 더 높게 넘겨 줍니다.
              </div>
              <div>
                <strong className="text-sky-300">골킥 · 세트피스 · 오프사이드 · 경기 시간:</strong> 골킥은 노리는 쪽에 맞춰 골 에어리어 안 좌우에 공을 놓고, 골키퍼가 차는 거리만큼 뒤로 물러났다가 도움닫기로 찹니다. 공을 잡은 골키퍼는 여유가 있으면 그 자리에서 공을 한두 번 튀기거나 수비 라인을 올리라고 손짓한 뒤, 박스 안을 걸으며 살피고 전술 · 스코어 · 상대 위치 · 자신의 킥과 판단에 따라 굴려 주기 · 오버암 스로 · 빠른 롱볼 · 사이드 발리 · 내려놓고 빌드업 · 높은 펀트 중 고릅니다. 코너킥과 박스 앞 프리킥은 핵심 선수들이 자리를 잡을 때까지 기다렸다가 차고(오래 기다리면 손짓으로 재촉), 기습 퀵 코너는 드뭅니다. 오프사이드는 VAR 화면에 그려진 선과 같은 좌표로 판정하고(허용 오차 잔디 1픽셀), 슈팅이 골키퍼 · 골대 · 수비수에 맞고 나온 공을 오프사이드 위치에 있던 선수가 잡아도 반칙입니다. 싱글 플레이 2D 경기는 1분이 조금 더 길어져(1배속 하프 약 <code className="text-sky-300">2분</code>) 빌드업과 세트피스에 여유가 생겼습니다.
              </div>
              <div>
                <strong className="text-emerald-300">전술 질서 · 끝까지 붙는 수비 · 이니에스타 탈압박 · 전체화면:</strong> 개인 돌파 · 개인기를 고르는 빈도는 선수 스타일 · 역할 · 포지션 · 팀 전술 · <strong className="text-white">자유도</strong>를 한 번에 읽는 하나의 연속 곡선입니다. 기본 자유도에서는 팀의 패턴과 간격이 먼저이고, 자유도 +1까지는 완만하게, 최대 단계에서만 크게 늘어납니다(개인기 하프당 약 <code className="text-sky-300">2.2회</code> → 최대 자유도 <code className="text-sky-300">4.0회</code>). 드리블 좋은 윙어 · 프리롤 10번이 가장 자주 직접 가지만 부드러운 상한이 있고, 센터백 · 레지스타 · 타깃맨은 거의 시도하지 않으며, 점유율 전술은 패스로 돌아가고 역습 · 측면 전술은 측면 1:1을 더 허용합니다. 성공 여부는 예전처럼 드리블과 수비 능력의 맞대결입니다. 골문을 향한 <strong className="text-white">단독 돌파</strong>에는 이미 제친 수비수 최대 2명이 전력으로 골문 쪽 어깨를 쫓고, 마지막 수비수는 각을 좁히며 물러나다 박스 앞에서 바짝 붙습니다. 추가 속도는 없어 빠른 공격수는 여전히 트인 공간에서 이깁니다. 나란히 달리면 <strong className="text-white">어깨 경합</strong>이 일어나 피지컬이 강한 쪽이 속도와 진로를 지키고(공은 뺏지 않음), 빠르게 달려들다 역동작에 걸린 수비수는 미끄러지며 버티거나 아주 가끔 주저앉거나 앞으로 넘어진 뒤 허둥지둥 일어나 다시 쫓습니다. 압박 없는 땅볼 패스는 더 깔끔하고, 자기 진영 깊은 곳에서 여유 있는 패서는 위험한 패스를 한 번 더 따지지만, 압박 속 무리한 패스의 위험은 그대로입니다. 공이 오는 순간 상대가 달려드는 만큼 원터치 리턴 · 흘려주기 · 2:1 패스가 늘어 빌드업에서도 <strong className="text-white">벵거볼</strong> 연계가 나오고, 압박을 받으면 몸 속임 · 깊게 버티기 · 반대로 치는 첫 터치 · 홉 피벗 트래핑 · 태클 위로 띄우기 · 패스 속임 · 폭발 가속 중 상황에 맞는 동작으로 벗겨 냅니다. 슬로모션은 찬스의 기대 득점에 따라 부드럽게 커져 진짜 큰 찬스에서만 걸립니다. 2D 경기 화면의 <strong className="text-white">전체화면</strong> 버튼으로 크게 보고 버튼이나 ESC로 나오며, 위쪽 한 줄에 스코어 · 배속 · 소리 · 터치라인 지시와 후반 교체·전술 버튼이 모입니다.
              </div>
              <div>
                <strong className="text-sky-300">프리키커 시선 · 키퍼 스텝과 다이빙:</strong> 프리키커는 공 뒤로 물러설 때 뒷걸음질로 골문을 보고, 기다리는 동안과 도움닫기 내내 골문 쪽을 향해 찹니다. 키퍼는 옆으로 오는 슛에 옆걸음으로 따라붙고, 몸 정면 슛에는 자세를 낮춰 기다렸다가 공 높이에 따라 높은 공 잡기 · 가슴 높이 캐치 · 낮은 공 몸 던지기로 막습니다. 다이빙은 공이 닿는 순간 몸이 가장 길게 뻗도록 도약하고, 골라인을 따라 옆으로 누운 채 공 높이만큼 떠올랐다가 착지해 일어납니다. 반응 속도 · 손이 닿는 거리 같은 선방 판정 규칙은 그대로이고 동작만 판정 순간에 맞춰졌습니다.
              </div>
              <div>
                <strong className="text-emerald-300">넓어진 보폭 · 강슛 팔 · 2배속 멈춤 · 굵은 스미어:</strong> 조깅 · 전력 질주 · 치달 · 수비 추격 · 어깨 경합 질주는 허벅지를 앞뒤로 더 크게 휘두르고, 한 걸음 거리도 다리 폭에 맞춰 있어 발이 미끄러지지 않습니다. 공을 몰고 달리는 드리블은 공 터치 간격과 맞물려 있어 그대로입니다. 강슛은 임팩트와 마무리 동작에서 두 팔이 앞뒤로 펼쳐져 몸 밖으로 나오고, 다이빙 캐치는 고개를 들고 팔을 길게 뻗어 장갑이 머리 앞으로 나오며, 무릎 슬라이딩은 정면을 보며 두 팔을 V자로 듭니다. 헤더는 팔을 앞뒤로 벌리고, 라 크로케타는 다리와 반대쪽 팔이 엇갈리며, 탈압박 턴은 회전 쪽 팔을 펼치고 몸을 숙입니다. 크게 펼친 팔은 수평에서 멈춰 아래로 꺾이지 않습니다. <strong className="text-white">2배속 · 4배속</strong>에서는 공에 닿는 핵심 자세를 조금 더 길게 보여 주고 사이 동작을 빨리 넘겨, 빠른 배속에서도 임팩트와 마르세유 턴의 네 방향 자세가 보입니다. 공에 닿는 순간은 모든 배속에서 같습니다. 킥의 <strong className="text-white">스미어 아크</strong>는 약 2배 크고 높은 초승달로 가운데가 두껍고 끝이 가늘며, 개인기 7종(라 크로케타 · 엘라스티코 · 헛다리 · 바디 페인트 · 크루이프 턴 · 알까기 · 솜브레로 플릭)은 터치마다 잔디 튐 · 작은 스미어 · 띄우기 링이, 블록은 공에 맞는 순간 흰색 충격 링과 먼지가, 강슛 · 무회전 슛 · 원터치 발리는 임팩트 순간 아주 짧게 멈춥니다. 모두 화면 전용이라 경기 결과에 영향이 없습니다.
              </div>
              <div>
                <strong className="text-emerald-300">전 동작 실루엣 · 터치 멈춤 · 유니폼 명암:</strong> 개인기 · 볼 마스터리 · 탈압박 턴 · 트래핑 · 흘리기 · 원터치 · 힐패스 · 라보나 · 아웃프런트 · 감아차기 · 강슛 · 발리 · 시저스 · 오버헤드킥 · 슬라이딩 · 블록 · 골키퍼 선방 · 세리머니의 다리 벌림, 상체 기울기, 허리 비틀림, 팔의 앞뒤 흔들림을 동작 계열마다 <code className="text-sky-300">1.1~1.4배</code>로 키웠습니다. 옆에서 볼 때 화면 쪽으로 뻗어 몸에 묻히던 팔은 앞뒤로 펼치고 팔꿈치를 펴 몸 밖으로 나오며, 이미 든 팔은 머리 뒤로 꺾이지 않습니다. 몸싸움 질주는 어깨를 상대 쪽으로 기울이고 가까운 팔로 상대를 막습니다. 조깅 · 치달은 상체와 팔이 커졌고, 헤더 · 발리는 몸을 꺾는 순간이 튀지 않도록 상체 각도를 거의 그대로 두었습니다. 엘라스티코 · 라 크로케타 · 헛다리 · 크루이프 턴 · 바디 페인트 등 <strong className="text-white">개인기 13종</strong>은 발이 공에 닿는 프레임을 잠깐 멈춰 보여 주고 그 사이 동작은 빠르게 넘어가며, 마르세유 턴은 정면 · 옆 · 등 네 방향 자세를 더 오래 보여 줍니다. 트래핑 · 볼 마스터리 · 탈압박 턴 · 흘리기 · 칩 · 슬라이딩 · 블록 · 무릎 슬라이딩 등 <strong className="text-white">37개 동작</strong>도 준비 → 접촉 멈춤 → 회복으로 재생됩니다. 공에 닿는 순간은 모두 예전과 같은 프레임이라 공과 발은 그대로 맞물리고, 1배속 · 2배속 모두 모든 프레임이 순서대로 나옵니다. 상의 · 반바지 · 양말 · 팔다리에는 빛 받는 쪽 1픽셀 밝은 선이 생겨 밝은 면 · 기본 · 그림자 <code className="text-sky-300">3단계</code> 명암으로 보입니다. 모두 화면 전용이라 경기 결과에 영향이 없습니다.
              </div>
              <div>
                <strong className="text-emerald-300">선수 · 감독 도트 리디자인 · 동작 타이밍:</strong> 2D 경기 선수는 같은 칸 안에서 발 위치를 4줄 내려 키가 커지고, 허벅지 · 정강이 · 팔이 길어지고 어깨가 넓어진 운동선수 체형이 되었습니다(S &lt; M &lt; L 키 순서 · 피부 · 헤어 · 수염 · 유니폼은 그대로). 머리는 <code className="text-sky-300">20행</code>으로 한 줄 길어져 광대에서 턱으로 좁아지는 턱선과 목이 보이고, 눈썹 · 콧대 · 입이 진해졌습니다. 헤어는 <strong className="text-white">컬리 하이톱 · 맨번 · 헤어밴드</strong>가 더해져 <code className="text-sky-300">17종</code>이며, 실제 선수 데이터의 헤어는 바꾸지 않고 새로 생성되는 일부 선수에게만 나옵니다. 키 큰 선수의 높은 머리도 등 보이는 각도에서 잘리지 않습니다. 패스 · 슈팅 · 발리 · 헤더 · 연계 패스와 골키퍼의 다이빙 · 캐치 · 펀칭은 준비 자세에서 빠르게 휘두른 뒤 공에 닿는 프레임을 약 <code className="text-sky-300">1.7프레임</code> 길게 보여 주고 회복하며, 공이 발에 닿는 순간과 골키퍼가 공을 잡는 순간은 예전과 같습니다. 스로인 · 일어나기는 예전처럼 고르게 재생됩니다. 전력 질주는 상체를 더 숙이고 팔을 크게 흔들고, 다리가 길어진 만큼 걸음마다 다리 각도를 줄여 발 미끄러짐은 그대로 0입니다. 감독은 여자 감독의 눈을 짙은 갈색 눈동자와 따뜻한 반짝임으로 바꾸고 속눈썹 · 갸름한 턱선 · 어깨 · 허리 · 골반선을 다듬었으며, 남자 감독은 눈매와 턱선을 또렷하게 했습니다. 감독 꾸미기 항목과 4방향 걸음은 모두 그대로이고, 클럽하우스에서 선수와 감독은 같은 바닥선에 섭니다. 모두 화면 전용이라 경기 결과에 영향이 없습니다.
              </div>
              <div>
                <strong className="text-emerald-300">원정 다득점 · 별 조건 재조정:</strong> 스토리 모드의 <strong className="text-white">2021-22 시즌 이전 UCL</strong>(03-04 · 07-08 · 09-10 · 13-14 · 18-19)은 당시 규정대로 두 경기 합산이 같으면 <strong className="text-white">원정 골이 많은 팀</strong>이 올라갑니다. 연장전에 넣은 원정 골도 세고, 합산과 원정 골까지 같을 때만 연장전 · 승부차기로 갑니다. 2차전 중계의 합산 배너에 <code className="text-amber-300">원정 다득점</code> 표시와 원정 골 우위 · 열세가 나오고, 대진표와 경기 상세에는 원정 골로 갈린 경기에 배지가 붙습니다. 싱글 시즌 · 멀티 리그의 UCL은 지금처럼 합산이 같으면 연장전이고, 이 업데이트 전에 시작한 스토리 UCL은 시작할 때의 규정을 그대로 씁니다. 별 조건은 시나리오마다 시즌을 여러 번 시뮬레이션해 다시 맞췄습니다. 시즌을 넘기기만 해도 따이던 별은 누구를 집중 육성하고 어떻게 지휘하느냐가 필요하도록 올렸고(레스터 · 레버쿠젠 ★2 <code className="text-sky-300">3인방 중 2명 각성</code>, 토트넘 ★2 DESK 리그 공격P <code className="text-sky-300">100</code>, 맨유 ★2 박지성 공격P <code className="text-sky-300">20</code>, 인테르 ★2 트리오 <code className="text-sky-300">90</code> · 밀리토 <code className="text-sky-300">28골</code>), 거의 불가능하던 아스널은 ★2 <code className="text-sky-300">3패 이하 리그 우승</code>, ★3 <code className="text-sky-300">무패 우승 또는 리그 · UCL 더블</code>로 바꿨습니다. 난이도 표기는 측정한 우승 확률에 맞춰 인테르 <strong className="text-emerald-300">도전</strong>, 아스널 · 맨유 · 아틀레티코 · 레버쿠젠 <strong className="text-amber-300">어려움</strong>, 레스터 · 토트넘 <strong className="text-rose-300">극한</strong>입니다. 도감 별은 실제로 딴 별 자리에 불이 들어오고(예전 기록은 그대로), 스토리의 빠른 선발은 집중 육성 선수를 주 포지션 칸이 있으면 벤치로 빼지 않습니다. 결산에는 실제 그 시즌의 리그 순위 · 승점과 내 시즌을 나란히 보여 주고, UCL이 없는 시나리오도 시즌 최우수 선수 · 베스트 XI가 나옵니다.
              </div>
              <div>
                <strong className="text-emerald-300">편을 아는 관중 · 휘슬 없는 골킥:</strong> 경기장 관중은 <strong className="text-white">홈 팀 편</strong>입니다. 홈 팀 골에는 함성 뒤 박수와 환호가 이어지고, 원정 팀 골에는 오른쪽 구석 원정석만 환호하며 홈 관중석은 잠시 조용해졌다가 약 <code className="text-sky-300">12초</code>에 걸쳐 돌아옵니다(내 팀이 원정이면 원정석 소리가 더 크고, 결승은 중립 구장이라 양쪽 모두 자기 골에 함성). 홈 팀 슈팅이 빗나가거나 막히면 기회가 컸던 만큼 크게 아쉬워하고, 원정 팀이 놓치면 안도의 한숨이 나옵니다. 홈 팀 선수가 카드를 받거나 오프사이드에 걸리면 야유, 원정 팀이면 환호, 홈 팀 코너킥에는 박수가 나옵니다. 실제 더비 <code className="text-sky-300">16</code>개(맨체스터 · 머지사이드 · 북런던 · 엘 클라시코 · 마드리드 · 밀라노 · 로마 · 레비어더비 · 데어 클라시커 · 르 클라시크 등)와 빅매치 · 결승은 더 크게 울리고 원정 골에는 야유가 뒤따릅니다. <code className="text-amber-300">80분</code> 이후 홈 팀이 한두 골 앞서면 경기를 끝내라는 휘파람, 비기거나 한 골 지면 응원 박수가 약 <code className="text-sky-300">22초</code>마다 나옵니다(1배속). 골킥 · 스로인 · 코너킥에는 휘슬이 울리지 않고, 반칙 · 오프사이드는 짧게, 페널티킥 · 전반 종료는 길게, 경기 종료는 가장 길게 불며 휘슬은 골 함성보다 작습니다. 헤더는 늘 헤더 소리가 납니다. 2배속은 관중 소리 끝이 짧고, 4배속은 골 · 큰 기회 · 야유 같은 큰 장면만 짧게 들립니다. 각성 팝업에도 짧은 효과음이 나옵니다(소리가 켜져 있고 이전에 경기 중계로 소리가 한 번 켜졌을 때). 소리는 화면을 처음 누를 때 켜지고, 다른 탭으로 가면 멈춥니다. 아이폰 무음 모드에서는 들리지 않을 수 있습니다. 소리는 화면 전용이라 경기 결과에 영향이 없습니다.
              </div>
              <div>
                <strong className="text-emerald-300">구단마다 다른 골키퍼 · 잘리지 않는 머리카락:</strong> 땋은 머리 · 묶은 머리 · 레게 머리 · 긴 머리 · 삐죽 머리는 달리거나 몸을 돌릴 때 머리끝이 몸에서 살짝 떨어져도 짧은 틈을 머리카락 색으로 이어 붙여 잘리지 않습니다. 골키퍼는 구단 색에서 고른 6가지(노랑 · 주황 · 분홍 · 보라 · 검정 · 회색) 중 하나를 입고, 장갑 손목도 그 색입니다. 같은 구단은 늘 같은 색이고 잔디색 · 내 팀 표시(하늘색)와는 겹치지 않습니다. 축구화는 내 팀 표시와 같은 하늘색을 빼고 흰색 · 검정 · 장미 · 금색 · 주황 중 양말과 충분히 다른 색으로 선수마다 다르게 신고, 등에는 이름 줄만 있습니다. 노랑 · 흰 유니폼의 가슴 엠블럼은 남색이라 잘 보입니다. 각성 팝업에는 각성한 선수 본인이 무대 조명 아래 등을 보인 역광 실루엣으로 서서히 나타납니다(움직임 줄이기 설정이면 멈춘 한 장면). 휘슬이 분 뒤 걷는 걸음도 화면 속도에 맞춥니다.
              </div>
              <div>
                <strong className="text-emerald-300">개인기 뒤에도 이어지는 질주:</strong> 개인기로 수비를 제친 선수는 더 이상 도착 지점에서 브레이크를 밟지 않습니다. 몸은 자기 최고 속도(속도(PAC) · 체력) 이상으로 움직이지 않고, 마지막 터치는 나아갈 방향으로 한 걸음 더 길게 밀어 두며, 제친 뒤 <code className="text-sky-300">1.4초</code> 동안 빠져나온 속도를 지키다 부드러운 곡선으로 <code className="text-sky-300">90%</code>까지만 내려옵니다(멈췄다 나오는 동작도 최고 속도의 <code className="text-sky-300">72%</code> 이상으로 출발). 같은 볼 마스터리 터치도 <strong className="text-white">잘하는 선수일수록</strong> 공이 더 가깝게 붙고(터치 크기 약 <code className="text-sky-300">0.86~1.14배</code>) 더 빨리 끝나며 수비 반대쪽으로 더 날카롭게 꺾입니다. 어떤 터치를 고를지는 압박 · 수비수 위치 · 속도의 연속 곡선이라 정해진 속도 선이 없습니다. <strong className="text-white">치달</strong>: 앞이 비어 있고(가장 가까운 상대가 약 <code className="text-sky-300">4m</code> 밖에서부터 서서히, <code className="text-sky-300">11m</code> 밖이면 온전히) 그 상대보다 빠른 선수가 전력으로 달릴 때는 공을 최대 <code className="text-sky-300">4.5m</code> 더 길게 치고 달려 나갑니다. 속도 차이 · 빈 공간 · 달리는 속도에 따라 연속으로 길어지고, 수비수가 가까우면 늘 짧게 칩니다.
              </div>
              <div>
                <strong className="text-emerald-300">상시 볼 마스터리 · 압박 탈출:</strong> 공을 가진 선수는 수비수가 가까이 붙을수록(<code className="text-sky-300">1.2m</code>에서 가장 · <code className="text-sky-300">7.5m</code> 밖은 없음) 평소 터치를 마스터리 터치로 바꿉니다. 얼마나 자주인지는 드리블 · 침착성 · 판단(IQ) · 속도를 섞은 기술 점수의 곡선이고(정해진 선 없음), 방식은 네 가지가 선수마다 섞입니다. 작은 체구 · 드리블 · 속도의 <strong className="text-white">자석 터치</strong>(발에 붙는 터치 · 어깨 속임 · 슬라롬 · 슬라이딩 넘기), 강한 몸의 <strong className="text-white">낮은 무게중심</strong>(엉덩이로 버티며 굴리기 · 대각선 폭발), 윙어 · 10번 플레이스타일의 <strong className="text-white">리듬</strong>(발바닥 끌기 · 헛다리), 판단 · 침착성 · 패스가 좋은 미드필더의 <strong className="text-white">압박 탈출</strong>(돌아야 할 각도에 따라 아웃사이드 훅 · 발바닥 피벗 · 회전 턴, 빠르게 달려드는 압박은 공을 세워 흘려보내는 라 파우사)입니다. 터치는 늘 수비수 반대쪽으로 공을 틀고, 1대1을 이긴 좋은 선수는 자기 방식으로 빠져나갑니다. 1대1의 승패 계산은 그대로라 압박하던 선수가 따라와 뺏을 수 있고, 서툰 수비수는 거의 쓰지 않습니다.
              </div>
              <div>
                <strong className="text-amber-300">임팩트 이펙트 · 컷인 감아 차기 · 이중 움직임:</strong> 강슛 · 너클볼 · 발리 · 시저스 · 오버헤드킥은 맞는 순간 충격파가 퍼지고(오버헤드 · 시저스가 가장 크고 세게 찰수록 커짐), 스루패스나 수비수 3명 이상을 지나 <code className="text-sky-300">14m</code> 넘게 전진하는 킬패스는 금빛 궤적, 원터치 패스는 은빛 궤적과 발끝 불꽃, 감아 찬 슈팅은 휘는 리본을 남깁니다. 빠른 컷과 발바닥 턴에는 잔디가 튑니다. 1배속은 전부, 2배속은 핵심만 선명하게, 4배속은 가벼운 4가지만 그리며 경기 계산에는 영향이 없습니다. 안으로 파고드는 성향과 슈팅이 좋은 측면 선수는 하프스페이스의 감아 차기 지점을 더 자주 찾고, 휘는 공은 골키퍼가 한 박자(최대 <code className="text-sky-300">0.1초</code>) 늦게 읽습니다. 측면 크로스 때 박스 안 공격수는 공 쪽으로 나오는 척하다 마커 등 뒤 먼 쪽으로 파고듭니다(판단이 좋은 골잡이일수록 크게).
              </div>
              <div>
                <strong className="text-emerald-300">2D 3단 중계 뷰 (광각 TV ↔ 액션 줌 ↔ 전술 바둑알):</strong> 상단 3단 토글로 <strong className="text-white">광각 TV 중계</strong>(기본 · 1600×780 2.14:1 FIFA 비례 11v11 광각 피치에서 빌드업 대형과 반대편 전환 조망 · 1,775명+ 고유 외형 <code className="text-emerald-300">64×64</code> 고해상 운동선수 체형 SD 도트(1:1 배율 · 픽셀 보간 없음 · 머리 <code className="text-emerald-300">20×20</code> · 따뜻한 4단 피부 6톤 · 턱선/상의·반바지 밑단 구조선 · 3칸 눈과 눈썹의 눈매 5종 &amp; 동작 연동 4종 표정 · 얼굴형 3종 턱선 · 스포츠컷 페이드와 바리깡 까까머리 · 컬리 하이톱 · 맨번 · 헤어밴드를 포함한 헤어 17종 · 턱선을 따라 자라는 실존 선수 수염 161명 · 거리 비례 걸음/킥 스미어) · 전 140종 <code className="text-emerald-300">1076</code>프레임(102종 8프레임 + 30종 6프레임 + 8종 10프레임 · 끝까지 붙는 마지막 수비수의 어깨 부딪힘 · 역동작에 미끄러져 주저앉거나 앞으로 넘어진 뒤 허둥지둥 일어나 다시 쫓기 · 압박을 벗기는 몸 속임·깊게 버티기·반대로 치는 첫 터치·홉 피벗 트래핑·태클 위로 띄우기·패스 속임·폭발 가속 · 상시 볼 마스터리 12동작(자석 터치/어깨 속임/슬라롬/태클 넘기/엉덩이로 버티며 굴리기/대각선 폭발/발바닥 끌기/리듬 헛다리/아웃사이드 훅/발바닥 피벗/라 파우사/회전 턴) · 몸을 날려 품에 안는 다이빙 캐치 · 슈팅 앞에 발을 뻗는 블록 · 오버헤드킥 · 무릎 슬라이딩 세리머니 · 몸이 솟으면 한 박자 늦게 따라오는 머리와 척추 · 반칙 뒤 일어나기 · 통통 튀는 옆걸음 홉 · 옆으로 뻗기 · 짧은 홉 · 옆으로 받아 세우기 · 개인기 14종 전용 몸동작 · 드리블 컷/솔 롤 턴/가슴 트래핑/GK 스위핑 클리어 · 길게 치고 달리기/공 붙인 질주/추격 질주 고속 걸음 3종 · 힐패스/원터치 플릭/흘려주기 페인트/칩 마무리/몸 날린 밀어넣기/헤더 떨궈주기 연계 동작 6종 · 골키퍼 12동작(좌우 스텝/낮은 공 걷어 올리기/가슴 캐치/공중볼 잡기/펀칭/주저앉으며 막기/1대1 몸 펼치기/굴려 던지기/펀트킥) · 침착한 골키퍼 12동작(슈팅 직전 스플릿 스텝/1대1에서 버티기/크로스바 위로 쳐내기/발바닥으로 세워 유인/차는 척 접기/공 들고 일어나기·걷기·뛰기·튕기기/라인 올리라는 손짓/뛰쳐나가기/뒷걸음 추적) · 연계 6동작(노룩 패스/가슴으로 떨궈주기/아웃프런트 스루패스/떠올려 넘기는 스루패스/주고 돌아 뛰기/슈팅 페인트 뒤 컷백) · 어깨를 맞대고 나란히 달리는 추격 · 파울 5종(걸려 넘어지기/밀려 비틀거리기/늦은 태클/유니폼 잡아끌기/두 손 밀치기) · 골키퍼 배급 4종(공 들고 살피기/오버암 스로/사이드 발리/발밑에 내려놓기) · 세트피스 5종(스크린 블록/니어포스트 헤더 떨궈주기/롱스로/벽 점프/두 손 사인) · 첫 터치 6종(안쪽 전환/바깥발 치고 나가기/발바닥 멈춤/허벅지/공중볼 죽이기/머리로 받아 내리기) · 걸음 6종(둘러보며 걷기/템포 걸음/천천히 노리는 드리블/멈췄다 치고 나가기/디딤 후 꺾기/뒷걸음 추적) · 턴 3종 · 트리벨라/라보나/슬라이딩 패스 · 시저스 발리/다이빙 헤더 · 화려한 동작은 드리블 85 이상 기술자만, 75 미만은 발바닥 멈춤·기본 패스 · 새 동작은 처음 쓰일 때만 굽기) 부드러운 보간 애니메이션 &amp; 시선 쿨다운 · 1·2배속 보폭과 걸음 1:1(디딤발이 움직이는 거리만큼 프레임을 보여 주는 걸음 타이밍 · 발 미끄러짐 없음) · 8방향으로 바라보며 걷기·조깅·달리기·전력 질주를 의도에 맞게 고르는 움직임(속도(PAC)가 높을수록 최고 속도와 첫걸음이 빨라 전력 질주에서 확실히 앞서고(힘·몸싸움·공중볼 경합은 피지컬(PHY)이 따로 맡음), 초속 10m가 넘으면 스피드 라인 · 정말 빠른 선수는 잔상 · 골키퍼 선방과 태클은 몸이 실제로 닿는 거리에서만 · 멈출 때 미리 감속 · 크게 틀 때 디딤발 딛고 재가속 · 공을 보며 물러날 땐 초속 약 4m까지 뒷걸음, 더 빠르면 돌아서 뜀 · 빠른 드리블러는 옆걸음으로 따라가지 않고 돌아서 쫓거나 어깨를 맞대고 나란히 달림 · 몸을 숙이고 머리카락이 뒤로 날리는 전력 질주와 발끝에서 튀는 잔디 · PAS 85 이상의 빠른 땅볼 패스는 옅은 꼬리 · 킬패스는 금빛 궤적, 원터치 패스는 은빛 궤적과 발끝 불꽃 · 감아 찬 슈팅은 휘는 리본 · 강슛·발리·오버헤드킥은 충격파) · 필요한 도트부터 굽는 즉시 킥오프(후반은 전반 도트 재사용) · 한 번의 킥 뒤로는 중력·공기 저항·잔디 마찰·회전·바운스만으로 움직이는 공(실제 거리·속도 기준으로 구르며 잔디에서 느려짐 · 땅볼 패스는 전력 질주의 약 두 배 속도 · 발이 닿을 때만 바뀌는 드리블 · 멀어지면 루즈볼 · 발끝 <code className="text-sky-300">0.026</code> 수신 · 8프레임 받는 동작과 <code className="text-sky-300">88~94%</code> 흡수 첫 터치 · 두 걸음마다 한 번 미는 2박자 드리블 · 드리블·패스·슈팅·튕김을 1/60초 단위 하나의 물리로 움직이고 화면 보정 없이 물리 위치 그대로 그리는 공 · 골대 반사 · 몸에 닿으면 굴절 · 튀는 공은 가슴·허벅지로 바로 받고 양 팀 가장 가까운 1~2명이 첫 프레임부터 낙하 지점으로) · <code className="text-sky-300">16×16</code> 8프레임 고대비 공(공중 최대 <code className="text-sky-300">1.38배</code> · 고속/키패스 궤적 점선) · 실루엣 잔상 &amp; <code className="text-amber-300">1x/2x</code> 주요 장면 픽셀 VFX(세이브 별폭발·돌파 속도선·공기 링·골 축포·임팩트 섬광·골대 스파크) · 디딤·임팩트·착지 프레임에 맞춘 동작 이펙트(스프린트 먼지·킥 아크·헤더 충격파·태클 잔디·다이빙 바람 선·몸싸움 스파크) · 헤더·발리·다이빙·세리머니 화면 체공 &amp; 렌더 전용 마이크로 쉐이크 · 햇살 에메랄드 잔디(홈 구장마다 다른 잔디 무늬 4종 · 결승은 야간 조명과 X자 조명 그림자) · 응원 파도/플래시 관중석 · LED 반짝임 · 4프레임 깃발 · 금속 기둥 · 옆 · 지붕 · 뒷그물의 입체 골대와 스프링 골망 · 실명 역할 알약 배지 · 3층 지연 수비 &amp; 박스 3~4인 공간 전개(크로스가 뜨면 니어포스트·파포스트·페널티 스폿으로 뛰어드는 공격수 · 최전방 공격수는 마지막 수비수 어깨에) · 공 위치에 맞춰 라인 간격을 지키는 팀 블록(공을 가지면 수비 라인이 공 뒤로 올라섬 · 바이라인까지 밀린 깊은 블록은 박스 안까지) · 전술별 압박 시작선 · 3단계 역습 · 킷 충돌(무채색·밝은 유니폼 쌍 포함) 원정팀 자동 교체 &amp; 내 팀 밝은 링(어두운 테두리 · 하늘색 유니폼은 금빛)/머리 위 <code className="text-sky-300">7×4</code> 하늘색 ▼(흰 하이라이트)/패스 수신 ▽/역할·중심축 선수는 늘 보이는 이름 알약(우리 팀 남색 바탕·하늘색 막대·금빛 ★ 중심축 / 상대 와인색 바탕·장밋빛 막대·진홍 ◆ 중심축)/<code className="text-sky-300">내 팀</code> 배지 · 양 팀 공 가진 선수 맥박 링과 방향 화살표 · 슈팅·드리블·1대1 돌파·패스를 성공 확률 × 다음 가치 − 실패 비용 한 기준으로 고르는 선수 판단(IQ·침착성 반영 · IQ가 높을수록 공을 받고 더 빨리 결정하고, 볼 수 있는 패스(시야)는 PAS가 맡음 · 리턴 패스·3자 연결도 같은 기준으로 경쟁하고 레지스타·10번·타깃맨에게 돌려주는 패스는 가산) · 동료 상황과 빈 공간을 함께 읽는 관계형 협업 움직임(압박받는 동료에게 받으러 가기 + 수비 끌고 벌리기 · 1대1 드리블러 공간 비워주기 · 압박 나간 동료 뒷공간 커버 · 프리맨 길목 차단 · 교차 침투 마크 1:1 인계 · IQ가 높을수록 빠르고 정확) &amp; 먼저 뛰고 받는 스루패스(최대 <code className="text-sky-300">0.34</code> · 길목 수비수가 실제로 끊음) · 몸이 닿아야 성립하는 선방·블록·패스 차단 · 하이라이트에서도 공에 먼저 닿은 수비수·골키퍼는 지켜보지 않고 처리하러 들어감(상대가 조금 먼저 닿는 루즈볼은 골문 쪽에서 막아서고, 한참 늦으면 자리를 지킴 · 공격수가 먼저 닿는 길로만 가는 마지막 패스 · 한 발 늦은 태클과 다이빙 · 빗맞은 걷어내기 · 손에서 빠진 공 · 키퍼에서 떨어져 공격수 쪽으로 흐르는 리바운드 · 일어나 다시 몸을 던지는 키퍼) · 스루패스 도착 링 &amp; <code className="text-sky-300">0.36~0.50초</code> 50:50 경합 · 깊은 곳의 크로스·슈팅이 굴절돼야 얻는 코너킥/페널티킥(공 가진 선수 · 공 · 반칙 지점이 모두 페널티 박스 안일 때만)/프리킥(실제 반칙 위치) · 프리킥 3단계(직접 프리킥 벽 3~4명이 함께 점프 · 키퍼 시야를 가리는 스크린 · 벽 넘기는 칩 · 짧게 내준 뒤 슈팅 · 크로스 대형 러너 4명 · 전진 빌드업) · 코너킥 루틴 6종(인스윙 골문 앞 밀집 · 니어포스트 헤더 떨궈주기 · 스크린 미끼 · 짧은 2대1 · 박스 밖 발리 · 깃발 옆 키커의 기습 퀵 코너)과 지역·대인·혼합 수비(인스윙은 키퍼가 골라인에) · 감아 차는 크로스 · 공격 진영 전진 스로인과 피지컬 80 이상 전문가의 니어포스트 롱스로 · 세트피스 첫 패스는 끊기지 않는 길로만(막히면 한 번 받으러 나오기를 기다림) · 박스·아크 밖 페널티킥 대형 · 전·후반과 득점 뒤 자기 진영 킥오프(<code className="text-sky-300">0.40~0.55초</code> 뒤 부드러운 첫 패스 · 선수마다 다른 반응과 가속 · 첫 패스 직후엔 하이라이트가 공을 가져가지 않음 · 득점 뒤엔 짧은 화면 전환 · 전·후반 진영 고정) · 스로인·골킥·코너킥 재개(공 전체가 라인을 완전히 넘어야 아웃 · 한 번 넘어간 공은 휘어 들어와도 아웃 · 실제 이탈 위치 · 마지막으로 건드린 팀 기준 · 골킥은 상대가 지시받은 압박(압박 높이 · 맨투맨 · 압박 반경)을 읽어 짧은 빌드업/측면 풀백에게 띄우는 칩/롱킥 공중볼 경합 중 선택 · 코너킥·스로인 키커는 라인 밖 런오프 잔디에서) · 반칙 장면(몸이 닿아야 부는 휘슬 · 늦은 태클/백태클/뒤에서 걸기/하이킥/홀딩/푸싱/진로 방해/몸싸움을 상황(뒤에서 들어왔는지 · 뚫렸는지 · 역습 속도 · 수비력 · 체력)으로 구분 · 얻어낸 페널티킥 일부는 핸드볼 · 1.5~2.5초 쓰러져 있는 피해자와 두 팔 들어 항의하는 반칙 선수 · 진홍 반칙 지점 링과 피해자·반칙 선수 링 · 공 뒤 대각선을 뛰다 반칙 지점으로 달려와 판정하는 주심(두 팀·골키퍼와 겹치지 않는 유니폼) · 1배속 휘슬 순간 짧은 슬로 · 휘슬 동안 카메라가 반칙 지점을 당겨 비춤) · 파울/카드/세트피스 중계 리본(파울 · 피해자 · 반칙 종류 / 얻어낸 프리킥·페널티킥 · 반칙 종류 / 옐로카드·레드카드 · 반칙 선수) &amp; 휘슬·준비 호흡(휘슬 <code className="text-sky-300">0.85~1.05초</code> · 준비 코너킥 <code className="text-sky-300">1.55초</code>/프리킥 <code className="text-sky-300">1.50초</code>/골킥 <code className="text-sky-300">1.05~1.35초</code>/스로인 <code className="text-sky-300">0.95초</code> · 2배속에서도 데드볼은 1.35배속 체감) · FIFA 규칙 11 오프사이드(골키퍼 포함 뒤에서 두 번째 수비수·공·하프라인 중 골문에 가까운 선 · 패스 순간 판정 · 스로인·골킥·코너킥·페널티킥 제외 · 수비 팀 간접 프리킥) &amp; 결승 지역 박빙 판정의 <code className="text-sky-300">1.8~2.2초</code> VAR 판독(진홍 수비 라인·하늘색 공격수 라인 · 기록의 VAR 취소 골은 NO GOAL) · 볼을 가진 동료를 읽고 패스 직전에 뛰어드는 타이밍 침투(IQ·역할·팀 스타일에 따라 한 박자 일찍 나가 라인을 넘기도 함) &amp; <code className="text-sky-300">0.25~0.55초</code> 전 그림으로 판단하는 패서 · 공격수의 라인 착각과 패스 직전 함께 올라서는 오프사이드 트랩 · 오프사이드 위치에서는 천천히 걸어 돌아오는 공격수 · 수비수가 먼저 닿아도 바로 옆에서 공을 다툰 오프사이드 위치 선수는 깃발(규칙 11 상대 방해) · 뒷공간 스위핑·크로스 캐치·1대1 각 좁히기·손 닿는 루즈볼 즉시 캐치(공격수가 붙으면 바로 걷어내기)·경합 공중볼 펀칭의 능동형 골키퍼 · 잡은 공은 손에 들고(최대 6초 · 그동안 태클 불가) 역습 전환(오버암 스로 · 사이드 발리)/차분한 빌드업(굴려 주기 · 발밑에 내려놓고 짧은 패스)/안전한 펀트 중 전술·스코어·키퍼 능력·우리 진영에 남은 상대 수에 맞춰 배급 · 볼 주변 간격(동료는 약 20m 떨어져 패스 길을 열고 압박하지 않는 수비는 약 16m에서 블록 유지) · 전술별 역압박 시간(게겐프레싱 3.0초 · 점유 2.2초 · 역습 0.9초) · 22명이 함께 쓰는 전술 문법(좌우 측면·하프스페이스·중앙 5개 레인 × 깊이 24구역 · 지그재그 대각 배치 · 빈자리는 IQ 순으로 메우기 · 공 쪽 3대2 수적 우위와 반대편 1대1 · 공격 중에도 뒤에 남기는 수비) &amp; 다섯 가지 전술 색깔(점유: 수비형 미드필더가 센터백 사이로 내려오는 빌드업과 안쪽으로 좁히는 풀백 · 게겐프레싱: 가장 높은 라인과 2~3명 동시 압박 · 역습: 촘촘한 블록 속 하프라인에 남겨 두는 공격수 1~2명 · 측면: 최대 폭 3인 측면 로테이션과 반대편 에이스 · 밸런스: 경기 흐름에 따라 기어 변속) · 빌드업 +1(상대 압박 인원보다 한 명 더 뒤에 남고 발 좋은 골키퍼는 그 한 명으로 셈 · 압박이 가운데면 센터백이 넓게, 측면이면 좁게 · 스리백/라 볼피아나/비대칭 풀백/스톤스 피벗 · 짧은 골킥은 두 센터백이 박스 안에서 벌려 받기 · 침착한 센터백이 발바닥으로 공을 세워 상대를 끌어낸 뒤 그 뒤로 · 1대1로 묶이면 짧게 유인한 뒤 내려오는 9번·측면으로 길게) &amp; 압박 탈출 6원리(곡선 압박 뒤의 빈 동료 · 뛰쳐나온 상대가 비운 자리 · 한 줄 건너 3자 연결 · 미드필더가 비운 틈 · 몸을 열고 받아 원터치 · 측면 45도 지원과 뒷공간 · IQ·패스·침착성·조직력이 높을수록 더 자주, 더 빨리) &amp; 두 가지 압박 체계(게겐프레싱은 스위퍼 1명과 9명의 맨투맨 · 뚫리면 공격수가 늦추고 2·3선은 중간 블록으로 복귀 · 지친 마커는 상대를 놓침 / 나머지 전술은 최전방 공격수가 길을 막는 지역 블록 · 갈 곳이 없어진 상대에게 가장 가까운 선수가 달려들고 다음 선수가 뒤를 메움) · 등 뒤 수비를 읽고 반대쪽으로 도는 첫 터치(드리블 80 · IQ 75 이상, 아니면 발바닥으로 세워 뒤로) · 공이 날아오는 동안 미리 읽는 원터치 연계(2~4회 원터치 · 힐패스 · 플릭 · 흘려주기 페인트 · 헤더 떨궈주기 → 발리 · 키퍼 앞 칩 · 몸 날린 밀어넣기 · 가슴으로 떨궈주기 · 아웃프런트·떠올려 넘기는 스루패스 · 노룩 패스 · 마커를 돌아 뛰는 2대1 · 슈팅 대신 더 좋은 자리의 동료에게 한 번 더 · IQ·패스·슈팅·궁합·조직력이 높을수록 자주 · 정해진 장면이 아니라 선수 판단으로 나옴) · 세트피스 중계 와이프·준비 알약·<code className="text-sky-300">9.15m</code> 스프레이 아크 · 자기 골문 앞 압박 시 걷어내기 · 각 없는 자리 슈팅 금지 · 선방/블록/빗나감/골대로 갈리는 슈팅 결과 · <code className="text-amber-300">72분</code> 이후 지고 있는 팀의 승부수와 <code className="text-amber-300">78분</code> 이후 리드 지키기 · 옐로카드·레드카드를 받는 선수가 공 가진 상대에게 직접 달려들어 몸이 닿는 순간 휘슬(그 시간 안에 기회가 없으면 리본만 · 퇴장당한 선수는 터치라인 밖으로 걸어 나가 그 하프의 공·세트피스에서 빠짐) · <code className="text-amber-300">2.35초</code> 골 세리머니 · 패스 오차·첫 터치·몸싸움·골키퍼 캐치·슈팅 정확도는 능력치와 체력이 결정(패스는 대부분 노린 곳 근처로 가고 크게 빗나가는 패스는 드묾 · 약팀도 공을 쉽게 내주지 않고, 자기 진영에서 몰리면 닿는 거리의 앞쪽 동료에게, 없으면 측면으로 길게 걷어냄) · 좌하단 슬림 22인 레이더), <strong className="text-white">액션 줌 뷰</strong>(근접 돌파·슈팅 클로즈업), <strong className="text-white">전체 전술 바둑알 뷰</strong>를 무중단 전환할 수 있으며, <code className="text-sky-300">2x</code>(<code className="text-emerald-300">36Hz</code> 실크 모션) 및 <code className="text-sky-300">4x</code> 초고속 배속에 맞춰 시인성과 부하를 자동 최적화합니다.
              </div>
            </div>
              </div>
            </details>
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
      {/* TAB 6: 명전·멀티 (Competitions, HOF/Global TOP 15, v9.0 Reset, MP)     */}
      {/* ===================================================================== */}
      {tab === 'legacy' && (
        <div className="space-y-3.5 pb-2 text-xs leading-relaxed text-slate-300">
          {/* 6-1. Competitions */}
          <div
            id="guide-legacy-competitions"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2"
          >
            <div className="hud-title hud-title--gold text-[13px]">
              5대 리그 · 자국 컵 · 36팀 UEFA 챔피언스리그
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] tabular-nums">
              <div className="rounded-md bg-canvas p-2.5">
                <div className="font-bold text-emerald-300">5대 리그 (38R / 34R)</div>
                <div className="mt-0.5 text-slate-400">
                  상위 4팀 UCL 진출 · 34R 리그는 환산 승점(경기당 승점×38)으로 공정 평가
                </div>
              </div>
              <div className="rounded-md bg-canvas p-2.5">
                <div className="font-bold text-rose-300">자국 컵대회</div>
                <div className="mt-0.5 text-slate-400">
                  16강→8강→4강→결승 단판 토너먼트 · 연장/PK 지원
                </div>
              </div>
              <div className="rounded-md bg-sky-500/8 p-2.5">
                <div className="font-bold text-sky-300">36팀 UCL (외부 {uclExtCount}팀)</div>
                <div className="mt-0.5 text-slate-400">
                  스위스 8R(1~8위 직행·9~24위 PO) → 홈·원정 토너먼트 · UCL 전용 PK 시각화
                </div>
              </div>
            </div>
          </div>

          {/* 6-2. 3-Season Dynasty Career, 4-Step Offseason & League News */}
          <div
            id="guide-legacy-dynasty"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="hud-title hud-title--gold text-[13px]">
                  3시즌 왕조 커리어 · 4단계 오프시즌 &amp; 리그 뉴스/여론
                </div>
                <span className="hud-chip border-amber-400/35 bg-amber-500/15 text-amber-200">
                  딱 3시즌 완결 · 전력 약화 리스크
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-md bg-canvas p-2.5 space-y-1">
                  <div className="font-bold text-white">1단계 · 에이징·성장·은퇴 &amp; 이적 브리핑</div>
                  <div className="text-slate-300">
                    전 리그 나이 +1 · <strong className="text-emerald-300">전 연령 직전 시즌 성적(평점·출전·공격P·클린시트·중상)</strong>이 성장·하락 방어·은퇴 확률에 직결되며, 30대도 맹활약하면 드물게 +1 반등하고 35세 이상도 기량을 지킬 수 있습니다.
                    직전 시즌 <strong className="text-violet-300">⚡꿈틀</strong> 미각성 원석은 <strong className="text-white">OVR +2~+3 스텝업</strong>이 보장되며(새 시즌 나이 30세부터는 확률: 30~31세 +1~+2 또는 유지, 32세 이상도 <strong className="text-amber-200">늦게 핀 꽃</strong> +1 · 노화 방어 · 은퇴 확률 절반), 유럽 5대 리그 구단들도 자연 성장(+1~+3)과 대형 이적으로 세대교체를 진행하며, 직전 시즌 실전에서 맹활약한 21세 이하 고포텐 유망주만 드물게 <strong className="text-white">폭풍 성장(+4~+6)</strong>합니다. 붉은 불꽃 각성은 우리 팀 선수에게만 생깁니다. 구단 전력은 첫 시즌부터 매 시즌 각 구단의 실제 선발 11명으로 매깁니다.
                  </div>
                </div>
                <div className="rounded-md bg-canvas p-2.5 space-y-1">
                  <div className="font-bold text-white">2단계 · 3대 구단 재정 정산 · 계약 만료(재계약 / FA) · 코치 교체</div>
                  <div className="text-slate-300">
                    <strong className="text-emerald-300">① 현실화된 대회 상금</strong>(리그 우승 €{computeTierLeaguePrizeM(1, 20)}M · 최하위 €{computeTierLeaguePrizeM(20, 20)}M · 컵 우승 €36M · UCL 리그 페이즈 보너스 + 우승 €82M) +{' '}
                    <strong className="text-amber-300">② 티켓·관중 흥행 수익</strong>(€8~30M: 빅매치·컵/UCL 홈·다득점 화력·스타 파워 연동) +{' '}
                    <strong className="text-sky-300">③ 구단 경영·스폰서·투자 이연 정산</strong>을 합산해 직전 시즌 16인 <strong className="text-rose-200">OVR 누진 유지비(16~30% · OVR 85+ 누진, 각성 상승분 50% 감면)</strong>를 정산합니다(이월 상한 €320M). 체급이 있는 커리어는 여기에 <strong className="text-white">기본 스폰서 · 이사회 지원금 · 구단주 유지비 분담</strong>이 더해지고, 적자는 이월 잔금에서 빠진 뒤 모자라면 다음 시즌 수입에서 먼저 갚습니다.
                    클래식 전원 + 즉시전력 영입생·핵심 에이스·출전 불만 백업/베테랑 등 <strong className="text-amber-300">3~5명 계약 만료</strong>: 재계약비는 OVR 누진 시장가치 48~90%(직접 각성 <strong className="text-emerald-300">충성도 -30%</strong>, 출전 불만 <strong className="text-rose-300">+20%</strong>).
                    모든 선수 매각에는 <strong className="text-amber-200">이적 수수료 15%</strong>(실수령 85%)가 정산되며, FA·할인 영입 1시즌 내 재매각 시 <strong className="text-rose-200">단기 감가(-15~20%)</strong>가 적용됩니다. 재계약 전인 계약 만료 선수는 구단마다 값을 깎습니다(매물 제안 <strong className="text-amber-200">15~45%</strong> · 10%는 만료 무시, 빅클럽 20~40% · 25%는 만료에도 거액).
                    FA 방출 선수는 <strong className="text-rose-300">경쟁 빅클럽에 입단</strong>합니다(성골 유스 OVR 84↓ 무료 · 85+ 50% 우대, U21·OVR 80↓·유일 GK 보호). 또한 <strong className="text-amber-200">[선수 판매]</strong>로 원하는 선수를 매물 등록하면 <strong className="text-white">3초 대기 후 0~3건의 현금 러브콜</strong>이 도착하며, <strong className="text-sky-300">수석 코치 3택1 재선임</strong>도 진행합니다.
                  </div>
                </div>
                <div className="rounded-md bg-canvas p-2.5 space-y-1">
                  <div className="font-bold text-white">3단계 · 성골 유스 아카데미 &amp; 스카우트 리포트 (? 유스 가이드)</div>
                  <div className="text-slate-300">
                    시즌 1 개막부터 현 감독 철학 궁합(약 70% · 1~2명+ 확정), 자연 멀티 포지션(약 75% · 2명+ 확정), <strong className="text-sky-200">우리 스쿼드 다수 국적 연동(1~2명)</strong>을 갖춘 17~19세 <strong className="text-white">OVR 74~80</strong> 성골 유스 3명이 대기하며 <strong className="text-emerald-300">시즌 중 언제든 €0 콜업</strong>할 수 있습니다(일반 원석 74~77 · 1군 유망주 76~78 · <strong className="text-amber-300">희귀 초신성 77~80, 기수당 24% 최대 1명 · 극희귀 최대 95 세대급 천재 포함</strong> · 유일 GK 방출 금지).
                    실제 잠재력 수치는 비공개이며 <strong className="text-sky-200">별점(2.5~5.0)·추정 구간·신뢰도</strong> 스카우트 리포트로 표시됩니다(약 20% 과대/과소 착시 포함 · 1군 실전 <strong className="text-white">0~4G 낮음 → 5~11G 보통 → 12G+ 높음</strong>으로 수렴 · 정점 도달 시 안내 배지 전환).
                    성골 유스는 <strong className="text-emerald-300">적응기 0 · 훈련 가속 +30%(3박자 약 24~31경기) · 유지비/재계약 면제(OVR 84↓ 무료 · 85+ 성골 50% 우대)</strong> · 구단 시너지급 <strong className="text-slate-100">성골 유대(플래티넘 백금선)</strong> · <strong className="text-emerald-200">실전 출전 확정 성장(6.5 EXP마다 OVR +1, 시즌 최대 +4, 잠재력 상한 준수)</strong>을 지원하며, <strong className="text-rose-300">영구 각성 상승분은 잠재력 한계치에서 제외(한계 돌파)</strong>되어 각성 후에도 본래 잠재력만큼 추가 성장합니다.
                  </div>
                </div>
                <div className="rounded-md bg-canvas p-2.5 space-y-1">
                  <div className="font-bold text-white">4단계 · 여름 이적시장 (4탭 현금 영입/매각 · [스쿼드 · 전술] · FA)</div>
                  <div className="text-slate-300">
                    겨울 시장과 동일한 4탭 구조(여름 오프시즌 정가 · 최소 11명까지 현금 매각/방출 전면 개방 · 최대 18명 유동 · 마감 시 16명+GK 1명+)로 리빌딩하며, <strong className="text-violet-300">[스쿼드 · 전술]</strong> 탭에서 포메이션·라인업·전술까지 바로 정비하고 개막할 수 있습니다.
                    다른 구단에서 풀린 선수가 모인 <strong className="text-emerald-300">자유계약 FA 풀</strong>(예산 부족 &amp; 15명 이하 시 €0 긴급 FA 자동 활성화)과 <strong className="text-sky-300">타 구단 {transferClubCount}곳 전수 탐색</strong>, 프리시즌 적응기 1경기 완화가 적용됩니다. 내 구단을 떠난 선수는 그 오프시즌과 다음 시즌이 끝날 때까지 FA에 나오지 않으며, 새 소속 구단에서 정가로만 다시 데려올 수 있습니다.
                  </div>
                </div>
              </div>
              <div className="text-[10.5px] text-slate-400">
                • <strong className="text-amber-300">빅매치 스포트라이트 (한 시즌 6~8경기 엄선 · 강제 2D 직접 지휘 · 매치데이 터널 입장 · 솔로 커리어·왕조)</strong>: 리그 최대 5회 · 시즌 전체 8회 상한(자국 컵 결승·UCL 결승 예외 보장) 및 리그 최소 3라운드 쿨다운(33R+ 1위 vs 2위 승점 3점 차 이내 우승 결정전 예외)으로 평범한 경기는 방해 없이 넘어가고, ① <strong className="text-sky-300">토너먼트 빅매치</strong>(자국 컵 4강/결승 · UCL 4강 2차전/결승) ② <strong className="text-rose-300">월드클래스 복수전</strong>(이탈·하이재킹 OVR 88+ 또는 클래식 레전드, 선수당 시즌 1회) ③ <strong className="text-amber-200">우승 결정전</strong>(14R+ 1위 vs 2위 6점 차 이내 · 22R+ 양 팀 TOP 3 선두 5점 차 이내) ④ <strong className="text-violet-300">리그 MVP 후보 맞대결</strong>(14R+, 양 팀 MVP TOP 5 보유 &amp; 최소 1명 TOP 3, 구단당 시즌 1회) ⑤ <strong className="text-emerald-300">강호 무패 저지전</strong>(10R+, 상대 5위 이내 또는 선발 평균 OVR 84+ 강호 한정 · 상대 6연승/8무패 또는 우리 팀 7연승/10무패)에서만 발동합니다. 스포트라이트 경기는 <strong className="text-amber-200">스킵·자동진행이 잠금</strong>되며 연속 스킵 중 도달 시 직전에 자동 정지해 2D 생중계(1x/2x/4x 배속·하프타임·터치라인 실시간 지시)로 직접 지휘하게 됩니다. 또한 솔로 2D 경기 입장 시 <strong className="text-emerald-300">홈·원정·결승 매치데이 대기실 &amp; 스타디움 터널 RPG</strong>를 거쳐 피치로 입장하거나(모드 설정 <strong className="text-white">항상 | 빅매치만 | 건너뛰기</strong> 및 <strong className="text-white">[바로 2D 킥오프]</strong> 한 번에 건너뛰기 지원), UCL 클럽하우스 탭·PC/모바일 기본 확대 추적 카메라(<strong className="text-white">[전체 보기]</strong> 토글)·2배 밀도 배경 타일·자력 부착 야외 드릴까지 함께 즐길 수 있으며 모든 선수 도트·대화창 초상화·유스 초상화·치료실 부상 선수는 경기장과 같은 도트로 실제 선수 기반 고유 외형(신장 S/M/L · 피부톤 · 17종 헤어 · 눈매 · 수염)을 반영합니다.<br />
                • <strong className="text-amber-200">매 6라운드 이달의 선수(POTM) / 이달의 감독(MOTM) &amp; 3경기 핫스트릭</strong>: <strong className="text-white">6·12·18·24·30·36R</strong>(18팀은 30R까지) 직전 6라운드 구간 기록만으로 후보(구간 4G+)를 공정 평가해 시상합니다. 유저 선수 POTM 수상 시 3경기 한정 <strong className="text-amber-300">실효 OVR +1 핫스트릭(피치 골드 POTM 배지)</strong>, MOTM 수상 시 <strong className="text-emerald-300">팀 사기 +1</strong>이 적용되며, 수상 이력은 순위·기록 및 결산 리그 어워드에서 열람할 수 있습니다.<br />
                • <strong className="text-emerald-300">시즌 개막 3탭 브리핑 &amp; 전반기 4탭 중간결산(19R/17R) · 실시간 리그/UCL/발롱도르 배당 타임머신</strong>: 드래프트 직후 최우선으로 열리는 <strong className="text-white">개막 3탭 브리핑</strong>에서 구단·이월 예산·0R 우승 배당·<strong className="text-emerald-200">성골 유스 3인</strong>을 확인하고, 반환점(19R/17R) <strong className="text-white">4탭 전반기 중간결산 스페셜</strong>에서 S~D 총평/팀 지표/4관왕 어워드·배당 타임라인·리그 판도/화제 스토리 3선·겨울 시장 전략 프리뷰를 살펴봅니다. 리그 배당은 전 구단 동일한 <strong className="text-emerald-200">베스트 11 대칭 OVR·진행률 블렌딩</strong>으로 산출되며, <strong className="text-sky-200">UCL 우승 배당</strong>은 34R/38R 경기당 승점(PPG)·득실·우승 여부가 정규화된 <strong className="text-sky-200">자국 리그 성적(60%) + 전력(40%)</strong>을 기준축으로 삼아 라운드 진행과 토너먼트 대진 난이도를 반영합니다. 리그 대시보드 <strong className="text-sky-200">[실시간 배당]</strong>·시즌 결산 <strong className="text-sky-200">[배당 추이]</strong>·챔피언스리그 <strong className="text-sky-200">[실시간 배당]</strong>에서 과거 라운드를 누르면 그 시점의 정확한 순위·승무패·득실 및 통합 개인 기록을 그대로 복기할 수 있습니다.<br />
                • <strong className="text-yellow-300">공동 수상 · 이어지는 배당 그래프</strong>: 득점 · 도움이 같으면 순위가 같고(1 · 1 · 3), 1위가 여럿이면 <strong className="text-white">득점왕 · 도움왕을 공동 수상</strong>합니다. 골든 글러브도 무실점 경기가 가장 많은 골키퍼 모두가 받고, 트로피 진열장 · 뉴스 · 레거시 기록에 <code className="text-yellow-200">공동</code>으로 남습니다(0골은 득점왕 아님 · 발롱도르와 MVP는 점수제라 한 명). 배당 그래프는 상위 목록에서 잠시 빠진 팀 · 선수도 이어서 그리고, 기록이 비어 있는 옛 세이브의 구간은 점선으로 이어 줍니다.<br />
                • <strong className="text-amber-200">시즌 중 구단 경영 · 스폰서 · 투자 팝업(15종 · 고밀도 도트 8씬)</strong>: 싱글/3시즌 왕조 전용으로 기존 기자회견·라커룸 이벤트 비율 일부(약 23%, 시즌당 2~4회)를 대체해 등장하며, 발생한 손익은 <strong className="text-emerald-300">시즌 중 이적 예산에 섞이지 않고 시즌 종료 후 오프시즌 2단계 정산에 일괄 반영</strong>됩니다.<br />
                • <strong className="text-sky-300">홈 구장 흥행 · 팬심 여론 · 이적 떡밥 · 유스 초신성 뉴스</strong>: 연승·다득점·슈퍼스타 활약 시 매진 행렬·암표 폭등 기사가, 연패·빈공이나 과도한 선수단 갈아엎기·원년 핵심 라인 해체 시 팬 이탈 기사가 보도되며, 이적시장 4~5R 전 사전 시드 바겐세일/빅클럽 스카우트 떡밥·아카데미 초신성 급부상·유스 1군 데뷔·6개월 임대·대형 현금 매각도 뉴스·커뮤에 실시간 반영됩니다.<br />
                • 이적창 종료마다 5대 리그 타 구단 간 대형 이적이 실제 로스터와 뉴스에 반영되고, <strong className="text-rose-300">우리 팀 출신 선수의 라이벌행</strong>은 메인 헤드라인으로 보도됩니다(도트 일러스트 13종).<br />
                • 리그·UCL 대시보드와 결산의 황금 <strong className="text-amber-300">🏆 트로피함</strong> 버튼(획득 개수·NEW 배지)에서 개인상 5종 포함 진열장을 시즌별로 열람합니다.<br />
                • 시즌 전환 시 <strong className="text-amber-200">도트 스토리 &amp; 이번 시즌의 수확</strong> 모달로 오프시즌에 진입하며, 시즌 3 완주 후 왕조 아카이브·글로벌 랭킹에서 <strong className="text-slate-200">3년 연대기 스토리 · 트로피 보관함 · 시즌 1|2|3 종료 시점 피치 &amp; 선수단 변화(Diff)</strong>를 그대로 열람합니다.<br />
                • <strong className="text-amber-200">이번 시즌 포텐 각성</strong> 목록에는 그 시즌에 새로 각성한 선수만 표시되고, 이전 시즌 각성 선수는 상승한 능력치·불꽃 테두리를 유지한 채 <strong className="text-slate-200">이전 시즌 각성 보유</strong>로 구분됩니다.<br />
                • 뉴스·커뮤에서 <strong className="text-emerald-300">자국 컵대회</strong>(자이언트 킬링·결승·승부차기)와 <strong className="text-sky-300">우승 레이스</strong>(우승 경쟁팀 맞대결·선두 탈환·매직넘버·최종 라운드) 기사와 팬 반응을 볼 수 있습니다.<br />
                • 시즌 3을 마치면 지난 3년의 결정적 장면을 도트 씬 4~5막으로 돌아보는 <strong className="text-amber-200">🎬 왕조 에필로그</strong>가 열리며, 완주 결산과 아카이브의 <strong className="text-amber-200">🏛️ 왕조 명예의 전당</strong>에서 전 선수(이탈 선수 포함) 3년 누적 기록 장부 · 실전 퍼포먼스 TOP 3 · 4대 개인 기록상(최고 평점 50경기+ 기준) · 3시즌 원클럽맨 프랜차이즈 스타 · 금테 왕조 베스트 XI 포메이션을 열람할 수 있습니다.
              </div>
            </div>

            {/* 6-3. Hall of Fame, Global Single/Dynasty Top 30 & Self Dream Match */}
            <div
              id="guide-legacy-hof"
              className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="hud-title hud-title--gold text-[13px]">
                  명예의 전당 ({historicalCount}팀) · 단일(일일 TOP {GLOBAL_DAILY_TOP_LIMIT} · 주간 TOP {GLOBAL_WEEKLY_TOP_LIMIT} · 역대 TOP {GLOBAL_ALL_TIME_TOP_LIMIT}) · 왕조(주간·역대 TOP {GLOBAL_DYNASTY_ALL_TIME_TOP_LIMIT}) · 연도별 XI ({eraBestXiCount}팀)
                </div>
                <span className="hud-chip border-amber-400/35 bg-amber-500/15 text-amber-200">
                  자동 등재 {HOF_AUTO_INDUCTION_MIN_SCORE.toLocaleString()}+ · S+ 7,200+
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] tabular-nums">
                <div className="rounded-md bg-canvas p-2.5 space-y-1">
                  <div className="font-bold text-white">단일 시즌 스코어 &amp; 3시즌 왕조 스코어</div>
                  <div className="text-slate-300">
                    단일 시즌은 리그 환산·난이도 보정 순위·컵·UCL·영예·언더독·스쿼드·개인상 8항목 합산(FFP 1단계 <strong className="text-amber-300">-{FFP_TIER1_SCORE_PENALTY_PCT}%</strong> · 2단계 <strong className="text-rose-300">-{FFP_TIER2_SCORE_PENALTY_PCT}%</strong>).
                    3시즌 왕조는 <strong className="text-amber-200">3시즌 점수 합산 + 연속 우승/쓰리핏/트레블/각성 왕조 보너스</strong>로 산출됩니다.
                  </div>
                </div>
                <div className="rounded-md bg-sky-500/8 p-2.5 space-y-1">
                  <div className="font-bold text-sky-300">드림 매치 (셀프 매치 포함) &amp; 영구 커리어 프로필</div>
                  <div className="text-slate-300">
                    역대 클럽 {historicalCount}팀·단일(일일/주간/역대) 랭킹·왕조(주간/역대 TOP {GLOBAL_DYNASTY_ALL_TIME_TOP_LIMIT})·연도별 베스트 11 ({eraBestXiCount}팀)뿐 아니라{' '}
                    <strong className="text-amber-300">🏆 내 명전 팀(셀프 드림 매치)</strong>으로 과거 내 명전/왕조 시즌 3 팀과 1대1 대결이 가능하며, 5대 리그 우승·UCL·트레블·왕조 기록이 영구 감독 커리어 프로필에 누적됩니다.
                  </div>
                </div>
              </div>

            {/* 5-League Difficulty Score Calibration Table */}
            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                <span className="font-bold text-emerald-300">
                  5대 리그 난이도별 리그 우승·순위 점수 보정 (기준 평균 {LEAGUE_STRENGTH_BASELINE.toFixed(1)})
                </span>
                <span className="text-[10px] text-slate-400">
                  개인 명전 · 역대 24팀 · 일일·주간·역대 랭킹 일괄 반영
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-center text-[10.5px] tabular-nums">
                {leagueRankBonusRows.map((row) => (
                  <div
                    key={row.leagueId}
                    className="rounded-md bg-canvas px-2 py-1.5"
                  >
                    <div className="font-bold text-white truncate">{row.koreanName}</div>
                    <div className="text-[9.5px] text-slate-400">
                      평균 {row.leagueStrengthAvg.toFixed(2)} · ×{row.factor.toFixed(3)}
                    </div>
                    <div
                      className={`mt-0.5 font-mono font-black ${
                        row.deltaFromBase >= 0 ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      1위 +{row.firstPlaceBonus.toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
              <div className="text-[10.5px] text-slate-400 leading-relaxed">
                • 2026-27 현행 리그 평균 강도(전체 평균 60% + 상위 6팀 40%)에 따라 리그 순위 보너스(1위 기본 1,200)에 난이도 배율이 곱해집니다.
                단, <strong className="text-amber-200">역대 명전 {historicalCount}팀은 현대가 아닌 해당 시즌 당시 리그의 평균 강도</strong>(예: 88-89 세리에 A 81.0 · 14-15 라리가 80.8 · 22-23 EPL 80.8 · 24-25 리그 1 75.8)로 공정 산출되며, 기존 개인 명전·글로벌 랭킹 기록에도 자동 보정됩니다.
              </div>
            </div>
          </div>

          {/* 6-4. Ranking Isolation & Weekly/All-Time Policy */}
          <div
            id="guide-legacy-reset"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-1.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="hud-title hud-title--gold text-[13px]">
                단일 시즌 vs 3시즌 왕조 랭킹 엄격 격리 &amp; 주간 초기화 · 역대 영구 누적
              </div>
              <span className="hud-chip border-amber-400/35 bg-amber-500/15 text-amber-200">
                주간 월 00:00 KST · 역대 영구
              </span>
            </div>
            <div className="text-[10.5px] text-slate-400 space-y-1">
              <div>
                • <strong className="text-sky-200">단일 시즌 랭킹 (시즌 1 전용):</strong> <strong className="text-amber-200">역대 TOP {GLOBAL_ALL_TIME_TOP_LIMIT}(영구 누적)</strong>과 일일 TOP {GLOBAL_DAILY_TOP_LIMIT} · 주간(월~일) TOP {GLOBAL_WEEKLY_TOP_LIMIT} · 지난 날짜 TOP {GLOBAL_PAST_DAY_ARCHIVE_LIMIT} 아카이브는 <strong className="text-white">오직 시즌 1(단판) 기록만 등록</strong>되며 시즌 2~3 기록과 절대 혼합되지 않습니다.
              </div>
              <div>
                • <strong className="text-amber-200">글로벌 왕조 랭킹 (3시즌 완주 전용):</strong> 3시즌을 완주한 커리어는 별도 왕조 테이블에서 <strong className="text-white">주간 왕조 TOP {GLOBAL_DYNASTY_WEEKLY_TOP_LIMIT}(매주 월 00:00 KST 초기화)</strong>과 <strong className="text-amber-200">역대 왕조 TOP {GLOBAL_DYNASTY_ALL_TIME_TOP_LIMIT}(영구 누적)</strong>에 동시 도전합니다.
              </div>
              <div>
                • <strong className="text-rose-300">공정성 기준:</strong> 드래프트 설정(시즌 1)에서 <strong className="text-amber-200">스몰클럽</strong>을 고르고 <strong className="text-slate-200">5대 리그 풀을 모두 체크</strong>한 커리어만 글로벌 단일·왕조 랭킹에 등재됩니다. 중위권·빅클럽·스토리 모드·부분 풀 기록은 내 명예의 전당에 보관됩니다. 체급 규정이 생기기 전에 오른 글로벌 기록은 정리했고, 내 명예의 전당 기록은 그대로입니다. 명예의 전당과 내 왕조 아카이브의 <strong className="text-amber-200">[스몰클럽]</strong>에서 스몰클럽 기록만 모아 볼 수 있습니다.
              </div>
            </div>
          </div>

          {/* 6-4b. Saves, resume & confirm steps (v12.61) */}
          <div
            id="guide-legacy-saves"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-1.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="hud-title hud-title--sky text-[13px]">
                세이브 · 이어하기 · 확인 단계
              </div>
              <span className="hud-chip border-sky-400/35 bg-sky-500/15 text-sky-200">
                자동 저장 · 백업 보관
              </span>
            </div>
            <div className="text-[10.5px] text-slate-400 space-y-1">
              <div>
                • <strong className="text-emerald-300">이어하기:</strong> 커리어는 자동 저장되고, 타이틀 화면에서 구단 · 시즌 · 라운드를 보고 [이어하기]로 돌아갑니다. 상단 [타이틀] 버튼은 커리어를 지우지 않습니다. 새로 시작하려면 [새 시즌 시작]의 덮어쓰기 확인이나 시즌 결산의 [새 커리어 시작](두 번 누르기)을 씁니다.
              </div>
              <div>
                • <strong className="text-amber-200">세이브 보호:</strong> 읽을 수 없는 세이브는 지우지 않고 따로 보관해 타이틀 화면에서 파일로 내보낼 수 있습니다. 화면이 멈추면 다시 시도 · 타이틀로 · 세이브 내보내기를 고르고, 저장 공간이 부족하면 화면 아래 알림에서 바로 내보낼 수 있습니다.
              </div>
              <div>
                • <strong className="text-sky-200">새 선수 배치:</strong> 영입 · 임대 · 유스 콜업 · 트레이드 선수는 같은 포지션 → 비슷한 포지션 → 같은 라인 순서로 빈자리에 들어가고, 맞는 자리가 없으면 벤치로 갑니다. 골키퍼 자리는 항상 골키퍼가 채웁니다.
              </div>
              <div>
                • <strong className="text-sky-200">자동 라인업 · 자동 드래프트:</strong> 자동 라인업은 뛸 수 없는 부상자를 빼고 개별 역할 적합도를 조금 더 봅니다. 자동 드래프트는 남은 슬롯마다 최소 금액을 남겨 드래프트 예산(체급별 €{CLUB_TIER_PROFILES.small.draftCapM}M · €{CLUB_TIER_PROFILES.mid.draftCapM}M · €{CLUB_TIER_PROFILES.big.draftCapM}M)을 넘기지 않습니다. 명단을 채우려고 만든 선수에는 [가상] 표시가 붙고 OVR은 79를 넘지 않습니다.
              </div>
              <div>
                • <strong className="text-rose-300">확인 단계:</strong> 영입 · 임대는 이적료 · 잔액 · 스쿼드 인원을 보여 주는 확인 시트에서 확정하고, 코치 영입 · 스토리 삭제 · 재도전 · 새 커리어 시작은 두 번 눌러야 실행됩니다. 이적시장 팝업의 X와 휴대폰 뒤로가기는 시장을 [이적] 탭으로 접기만 합니다.
              </div>
            </div>
          </div>

          {/* 6-4. History Story Mode (7 Scenarios) */}
          <div
            id="guide-legacy-story"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="hud-title hud-title--gold text-[13px]">
                스토리 모드 ({STORY_SCENARIOS.length}종 시나리오)
              </div>
              <span className="hud-chip border-amber-400/35 bg-amber-500/15 text-amber-300">
                별 도감 ★★★ × 7 (최대 21★)
              </span>
            </div>
            <div className="text-[11px] text-slate-300 space-y-1">
              <div>
                • <strong className="text-white">드래프트 생략 · 즉시 개막:</strong> 실제 그 시절 자국 리그(18~20팀) 로스터와 감독·전술로 즉시 개막하며, <strong className="text-emerald-300">[빠른 선발]과 수동 배치·전술 로테이션</strong>을 모두 지원합니다.
              </div>
              <div>
                • <strong className="text-white">그 시절 겨울 이적시장 (반환점 1회 · 19R / 분데스리가 17R) · 유스 아카데미 · 상시 FA:</strong> 싱글플레이와 동일하게 반환점 겨울 1회 현금 영입·매각 시장을 진행하며(영입 풀은 <strong className="text-amber-200">100% 해당 시즌 자국 리그 전체 + 타 4대 리그 상위 4팀</strong> 실제 로스터), 개막 시 <strong className="text-emerald-300">성골 유스 아카데미 3명(€0 상시 콜업)</strong>과 <strong className="text-sky-300">상시 FA 시장([FA 영입])</strong>도 리그·UCL 전 구간에서 동일하게 이용할 수 있습니다(UCL 특별 시장 없이 리그 종료 후 곧바로 16강 토너먼트 직행).
              </div>
              <div>
                • <strong className="text-white">이어하기 · 빅매치 스킵 정지:</strong> 시즌 중 새로고침하면 진행 중인 스토리 시즌으로 돌아오고, 허브는 저장된 시나리오를 보여 주며 다른 시나리오로 덮어쓰기 전에 한 번 더 묻습니다. 여러 경기 스킵은 시나리오 빅매치 앞에서 멈춥니다. 다시 불러와도 시나리오 능력치는 그대로입니다.
              </div>
              <div>
                • <strong className="text-white">UCL 16강 직행 · 스토리 공명 훈련장 &amp; 커리어 완전 격리:</strong> UCL 진출 5종은 36팀 리그 페이즈 없이 실제 그 해 16강 토너먼트로 직행하며, 개막 시 핵심 육성 선수가 훈련장에 자동 배치되어 <strong className="text-sky-200">주포지션·시너지 2선+</strong>만으로(OVR 85~89 포함) 정상 속도로 ⚡꿈틀·각성이 발동하고 미션 트래커 상단에서 육성·전조·각성 현황을 한눈에 확인할 수 있습니다. 세이브·별 도감·시대 로스터는 일반 드래프트 세이브 · <strong className="text-amber-200">레거시 도전과제 {ALL_ACHIEVEMENTS.length}종 · 일일 글로벌 랭킹 · 2026 뉴스·여론과 완전히 분리</strong>됩니다.
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 text-[10.5px] tabular-nums">
              {STORY_SCENARIOS.map((sc) => (
                <div
                  key={sc.id}
                  className="border-b border-line py-2 space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white truncate">
                      {sc.seasonLabel} {sc.clubName} 《{sc.title}》
                    </span>
                    <span className="font-mono text-[10px] font-bold text-amber-300 whitespace-nowrap">
                      €{sc.cashBudgetM}M
                    </span>
                  </div>
                  <div className="text-slate-400">
                    {sc.leagueLabel} · {sc.cupLabel}
                    {sc.uclLabel ? ` · ${sc.uclLabel}` : ''} · {sc.transferRuleLabel}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 6-5. Multiplayer League & 1v1 */}
          <div
            id="guide-legacy-multi"
            className="scroll-mt-2 border-t border-line pt-3.5 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="hud-title text-[13px]">
                멀티플레이 공유 리그 (2~4인) &amp; 1대1 대결
              </div>
              <span className="hud-chip border-emerald-400/35 bg-emerald-500/15 text-emerald-300">
                맞대결 최대 +{MP_H2H_MAX_POINTS.toLocaleString()}점
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-md bg-canvas p-2.5">
                <div className="font-bold text-white">공유 시즌 · 방장 권위형 · 최신 코어 반영</div>
                <div className="mt-0.5 text-slate-400">
                  균등 순환 룰렛 드래프트 · 대시보드 훈련장 즉시 진입(훈련 2칸 · ⚡꿈틀) · 신규 영입 적응기(리그 3G/UCL 2G) · 이적시장 🔒 NFS 잠금 &amp; 이적생 스탯 구단별 분리 · 전 경기 맞대결 2배속 고정 · 싱글 세이브와 완전 격리
                </div>
              </div>
              <div className="rounded-md bg-canvas p-2.5">
                <div className="font-bold text-white">결산 2종 &amp; 1대1 블라인드 (2배속)</div>
                <div className="mt-0.5 text-slate-400">
                  친구 순위(시즌 점수 + 맞대결 최대 {MP_H2H_MAX_POINTS.toLocaleString()}) ·
                  역대 강팀 비교(시즌 점수 단독) · 1대1 블라인드 드래프트([빠른 선발] · 2배속 동기화 · 경기 전/공개·하프타임·연장 템포 &amp; 1:1 밀착 마크) 별도 지원
                </div>
              </div>
            </div>
            <div className="rounded-md border border-sky-400/25 bg-sky-500/8 p-2.5 text-[11px]">
              <div className="font-bold text-sky-200">멈추지 않는 방 · 공정한 맞대결</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
                <li>
                  전술 편집 {Math.round(MP_LEAGUE_LOCK_MAX_MS.tactics / 60000)}분 · 인터뷰 {MP_LEAGUE_LOCK_MAX_MS.interview / 1000}초 · 부상 교체 {MP_LEAGUE_LOCK_MAX_MS.injury / 1000}초가 지나면 마지막으로 저장한 스쿼드로 진행합니다. 남은 시간은 일시정지 줄에 보입니다.
                </li>
                <li>방장의 진행 결과는 방 · 시즌 · 진행 단계로 정해져, 방장이 새로고침해도 같은 결과가 나옵니다. 방장이 끊기면 친구 화면에 &apos;방장 연결 대기&apos;가 뜹니다.</li>
                <li>1대1 블라인드 대전은 홈 이점 없는 중립 경기장입니다.</li>
                <li>
                  맞대결 점수는 {MP_H2H_PRIOR_MATCHES}경기를 반반 나눈 것처럼 50%로 당겨 계산합니다. 경기 수가 적을수록 결과 하나의 무게가 줄어듭니다.
                </li>
                <li>트레이드 제안은 같은 포지션 맞교환이 먼저 오고, 이미 떠난 선수를 원하는 제안은 사라집니다.</li>
              </ul>
            </div>
            <div className="rounded-md border border-emerald-400/25 bg-emerald-500/8 p-2.5 text-[11px]">
              <div className="font-bold text-emerald-200">개인 역할 · 실시간 지시 · 조용한 자동 진행</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
                <li>
                  1대1 전술실과 멀티리그 스쿼드 편집의 [선수 전술] 탭에서 개인 역할(최대 3명) · 공격 포커스 · 세트피스 키커 · 교체 정책 · 세부 전술을 싱글과 같은 규칙으로 정하며, 자동 진행 · 맞대결 · 연장까지 모든 경기 결과와 2D 경기에 반영됩니다.
                </li>
                <li>
                  경기 중 [지시] 탭의 에이스 마크 · 잠그기 · 총공세 · 집중 지시와 [역할] 탭 변경은 방장이 두 화면이 본 시점 {MP_LIVE_ORDER_LEAD_MINUTES}분 뒤부터 남은 하프를 다시 계산해 반영합니다. 바뀌는 건 보낸 감독 쪽뿐이고, 한 경기에 감독당 {MP_LIVE_ORDER_MAX_PER_SIDE}회까지입니다.
                </li>
                <li>
                  전반 {MP_LIVE_ORDER_LAST_MINUTE[1] - MP_LIVE_ORDER_LEAD_MINUTES}분 · 후반 {MP_LIVE_ORDER_LAST_MINUTE[2] - MP_LIVE_ORDER_LEAD_MINUTES}분 이후에 보낸 지시와 경기 중 새로고침한 화면의 지시는 다음 휴식 때 반영됩니다. 잠시 다른 앱에 갔던 화면의 지시는 그만큼 늦게 반영되고, 계산 중인 후반 지시가 있으면 90분 판정은 잠시 기다립니다.
                </li>
                <li>
                  멀티리그 자동 진행은 선발이 2경기 이상 빠지는 부상 · 개막 · 친구가 아닌 구단과의 챔피언스리그 토너먼트 1차전과 결승에서만 멈춥니다. 나머지(가벼운 부상 · 간파 경고 · 각성 조짐 · 빅매치 · 연패)는 대시보드 칩으로 남고, 챔피언스리그 2차전은 {MP_UCL_LEG2_AUTO_READY_SECONDS}초 뒤 자동 준비됩니다(스쿼드 편집 중에는 멈춤).
                </li>
              </ul>
            </div>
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
            <h2 className="modal-title truncate">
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
