import {
  ArrowLeftRight,
  BookOpen,
  Coins,
  Compass,
  Crown,
  Eye,
  Flame,
  GraduationCap,
  Layers,
  Radio,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  UserCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { FORMATION_LIST } from '../../data/formations';
import {
  ERA_BEST_XI_DREAM_TEAMS,
  HISTORICAL_BENCHMARK_TEAMS,
} from '../../data/historicalTeams';
import { MANAGER_TRAIT_LIST } from '../../data/managerTraits';
import { STORY_SCENARIOS } from '../../data/story/storyRegistry';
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
  FFP_TIER2_CHEM_PENALTY,
  FFP_TIER2_LOSS_MORALE_EXTRA,
  FFP_TIER2_SCORE_PENALTY_PCT,
  FFP_TIER2_WINDOW1_MAX_ATTEMPTS,
  FFP_TIER2_WINDOW2_MAX_ATTEMPTS,
  FFP_TIER2_WINDOW3_MAX_ATTEMPTS,
  FFP_UCL_SPECIAL_MAX_ATTEMPTS,
  LEGEND_FLAT_DRAFT_COST_M,
} from '../../engine/budgetEngine';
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
  HOF_RESET_NOTICE_TEXT,
  HOF_RULE_ERA_V9,
  LEAGUE_STRENGTH_BASELINE,
} from '../../engine/legacyEngine';
import { MP_H2H_MAX_POINTS } from '../../engine/mpLeagueScore';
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
  ELITE_AI_COUNTER_OVR_THRESHOLD,
  EXPOSURE_DANGER_THRESHOLD,
  EXPOSURE_WARNING_THRESHOLD,
} from '../../engine/tacticalAdaptationEngine';
import {
  ATTEMPTS_PER_WINDOW,
  TRANSFER_ROULETTE_LEGEND_RATE,
} from '../../engine/transferEngine';
import { UCL_EXTERNAL_TEAMS } from '../../engine/uclEngine';
import { ModalBodyLock } from '../../hooks/useBodyScrollLock';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { AttributeRoutesGuideContent } from './AttributeRoutesGuideContent';
import {
  GUIDE_TAB_LABELS,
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

const TAB_SECTIONS: Record<GuideTabId, { id: string; label: string }[]> = {
  budget: [
    { id: 'guide-budget-draft', label: '3구단 룰렛·자유 벤치' },
    { id: 'guide-budget-cost', label: 'OVR 몸값·클래식 균일가' },
    { id: 'guide-budget-ffp', label: 'FFP 1·2단계 제재' },
    { id: 'guide-budget-cash', label: '이월 현금 협상' },
  ],
  tactics: [
    { id: 'guide-tactics-5zone', label: '5대 전술·5구역 상성' },
    { id: 'guide-tactics-formations', label: '10종 포메이션' },
    { id: 'guide-tactics-exposure', label: '8경기 노출도·경고' },
    { id: 'guide-tactics-impact', label: '감독 등급별 파훼 타격' },
  ],
  squad: [
    { id: 'guide-squad-position', label: '포지션 적합도' },
    { id: 'guide-squad-chemistry', label: '4색 시너지·팀 케미' },
    { id: 'guide-squad-managers', label: '14종 감독 특성' },
    { id: 'guide-squad-awakening', label: '영구 포텐 각성' },
  ],
  transfer: [
    { id: 'guide-transfer-rules', label: '트레이드·니즈·통합세' },
    { id: 'guide-transfer-coaches', label: '수석 코치 12종 도감' },
  ],
  match: [
    { id: 'guide-match-broadcast', label: '2D 중계·자동진행' },
    { id: 'guide-match-condition', label: '체력·부상·사기' },
    { id: 'guide-match-attributes', label: '세부 능력치·공격 루트' },
  ],
  legacy: [
    { id: 'guide-legacy-competitions', label: '5대 리그·컵·UCL' },
    { id: 'guide-legacy-dynasty', label: '3시즌 왕조·오프시즌·뉴스' },
    { id: 'guide-legacy-story', label: '스토리 모드 (7종)' },
    { id: 'guide-legacy-hof', label: '명전·주간 왕조·셀프 매치' },
    { id: 'guide-legacy-reset', label: '랭킹 격리·주간 초기화' },
    { id: 'guide-legacy-multi', label: '멀티 리그·1대1' },
  ],
};

function jumpToGuideSection(sectionId: string): void {
  if (typeof document === 'undefined') return;
  const el = document.getElementById(sectionId);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

export function SystemGuideContent({
  initialTab = 'budget',
}: {
  initialTab?: GuideTabId;
}) {
  const [tab, setTab] = useState<GuideTabId>(initialTab);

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
  const tier1UpperM = Math.floor(
    DRAFT_BUDGET_CAP_M * (1 + FFP_TIER1_MAX_EXCESS_RATIO),
  );
  const jumpSections = TAB_SECTIONS[tab];

  return (
    <div className="space-y-3.5 break-keep">
      {/* Primary Play-Flow Tabs */}
      <div className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-6 rounded-xl border border-slate-800 bg-[#0b1018] p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap truncate ${
              tab === t.id
                ? 'bg-slate-800 text-white border-emerald-500/50'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <span className="mr-1 font-mono text-[10px] text-emerald-400/90">
              {t.num}.
            </span>
            {t.label}
          </button>
        ))}
      </div>

      {/* Quick Section Jump Chips */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800/80 bg-[#0a0f17] px-2.5 py-2">
        <span className="text-[10px] font-bold text-slate-500 whitespace-nowrap mr-0.5">
          바로가기
        </span>
        {jumpSections.map((sec) => (
          <button
            key={sec.id}
            type="button"
            onClick={() => jumpToGuideSection(sec.id)}
            className="rounded-md border border-slate-700/80 bg-slate-900/90 px-2 py-1 text-[10.5px] font-semibold text-slate-300 hover:border-emerald-400/50 hover:text-emerald-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            #{sec.label}
          </button>
        ))}
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: 예산·FFP (Draft, Cost Curve, FFP 1/2, Carry-Over Cash)         */}
      {/* ===================================================================== */}
      {tab === 'budget' && (
        <div className="space-y-3.5 pb-2 text-xs leading-relaxed text-slate-300">
          {/* 1-1. Roulette Draft & Free Bench */}
          <div
            id="guide-budget-draft"
            className="scroll-mt-2 rounded-xl border border-slate-800 bg-[#0b1018] p-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-white">
                <Crown className="w-4 h-4 text-amber-400 shrink-0" />
                3구단 룰렛 드래프트 (16인) &amp; 자유 벤치
              </div>
              <span className="rounded bg-amber-500/15 border border-amber-400/35 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300 whitespace-nowrap">
                {clubCount}구단 · 구단당 {CANDIDATES_PER_REEL}명
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-[11px]">
              <div className="rounded-lg border border-slate-800 bg-[#0f1622] p-2.5">
                <div className="font-bold text-slate-100">룰렛 &amp; 프리뷰</div>
                <div className="mt-1 text-slate-400">
                  매 픽 3구단(멀티 3~4인 시 4구단) 출현 · 빅클럽(평균 81+)은
                  포지션 내 균등 랜덤 추출(중하위권은 OVR 상위순), 카드 3장은
                  OVR순 정렬 표시
                </div>
              </div>
              <div className="rounded-lg border border-amber-500/30 bg-amber-950/15 p-2.5">
                <div className="font-bold text-amber-300">
                  시대별 클래식 (60s~10s · {classicPoolCount}명)
                </div>
                <div className="mt-1 font-mono text-slate-200 tabular-nums">
                  드래프트 {baseLegendPct}% · 이적시장 {transferLegendPct}% 통합 고정
                </div>
                <div className="mt-0.5 text-[10px] text-slate-400">
                  10s 클래식은 현역과 별도 시대 배지로 공존
                </div>
              </div>
              <div className="rounded-lg border border-emerald-500/25 bg-emerald-950/15 p-2.5">
                <div className="font-bold text-emerald-300">드래프트 후 자유 벤치</div>
                <div className="mt-1 text-slate-400">
                  완료 후 벤치 5칸 포지션 제약 해제 · 클릭/드래그 스왑 &amp;{' '}
                  <strong className="text-white">[빠른 선발]</strong> 지원
                </div>
              </div>
            </div>
          </div>

          {/* 1-2. Progressive OVR Cost vs Legend Flat Price */}
          <div
            id="guide-budget-cost"
            className="scroll-mt-2 rounded-xl border border-slate-800 bg-[#0b1018] p-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-white">
                <Coins className="w-4 h-4 text-emerald-400 shrink-0" />
                예산 소프트 캡 €{DRAFT_BUDGET_CAP_M}M &amp; OVR 누진 몸값
              </div>
              <span className="rounded bg-amber-500/15 border border-amber-400/40 px-2 py-0.5 font-mono text-[10px] font-black text-amber-200 whitespace-nowrap">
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
                  className={`rounded-lg border px-2 py-1.5 ${
                    isLeg
                      ? 'border-amber-400/55 bg-amber-950/30'
                      : 'border-slate-800 bg-[#0f1622]'
                  }`}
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
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#0f1622] px-3 py-2 text-[11px] tabular-nums">
              <span className="text-slate-300">
                현역 슈퍼스타(90~92):{' '}
                <strong className="text-cyan-300">
                  €{computePlayerDraftCostM({ ovr: 90, isLegend: false })}M / €
                  {computePlayerDraftCostM({ ovr: 91, isLegend: false })}M / €
                  {computePlayerDraftCostM({ ovr: 92, isLegend: false })}M
                </strong>
              </span>
              <span className="text-amber-200/90 font-semibold">
                클래식 1명+알짜 주전은 예산 내 가능 · 다수 수집 시 FFP 압박
              </span>
            </div>
          </div>

          {/* 1-3. FFP 3-Tier Comparison Table */}
          <div
            id="guide-budget-ffp"
            className="scroll-mt-2 rounded-xl border border-slate-800 bg-[#0b1018] p-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-white">
                <Shield className="w-4 h-4 text-rose-400 shrink-0" />
                FFP 1·2단계 제재 기준표
              </div>
              <span className="rounded bg-rose-500/15 border border-rose-400/35 px-2 py-0.5 text-[10px] font-bold text-rose-200 whitespace-nowrap">
                초과 시 개막 재정 감사 팝업 1회 통지
              </span>
            </div>
            <div className="overflow-x-auto rounded-lg border border-slate-800">
              <table className="w-full text-left text-[11px] tabular-nums">
                <thead className="bg-[#111927] text-slate-400">
                  <tr>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">구간</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">지출 기준</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">이적 제한</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">케미 · 사기</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">최종 점수</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 bg-[#0a1019]">
                  <tr>
                    <td className="px-2.5 py-2 font-black text-emerald-300 whitespace-nowrap">
                      예산 준수
                    </td>
                    <td className="px-2.5 py-2 text-slate-200 whitespace-nowrap">
                      €{DRAFT_BUDGET_CAP_M}M 이하
                    </td>
                    <td className="px-2.5 py-2 text-emerald-200 whitespace-nowrap">
                      1·2·3차 각 {ATTEMPTS_PER_WINDOW}회 · UCL {FFP_UCL_SPECIAL_MAX_ATTEMPTS}회
                    </td>
                    <td className="px-2.5 py-2 text-slate-300 whitespace-nowrap">
                      페널티 없음 · 잔액 100% 이월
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
                      1차 {FFP_TIER1_WINDOW1_MAX_ATTEMPTS}회 · 2차 {FFP_TIER1_WINDOW2_MAX_ATTEMPTS}회 · 3차 {FFP_TIER1_WINDOW3_MAX_ATTEMPTS}회 · UCL {FFP_UCL_SPECIAL_MAX_ATTEMPTS}회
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
                    <td className="px-2.5 py-2 font-bold text-rose-200 whitespace-nowrap">
                      1차 동결({FFP_TIER2_WINDOW1_MAX_ATTEMPTS}회) · 2차 {FFP_TIER2_WINDOW2_MAX_ATTEMPTS}회 · 3차 동결({FFP_TIER2_WINDOW3_MAX_ATTEMPTS}회) · UCL {FFP_UCL_SPECIAL_MAX_ATTEMPTS}회
                    </td>
                    <td className="px-2.5 py-2 font-bold text-rose-200 whitespace-nowrap">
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
              • FFP 1·2단계 모두 이월 이적 자금은 <strong className="text-slate-200">€0M</strong>이며,
              <strong className="text-sky-300">UCL 특별 이적시장({FFP_UCL_SPECIAL_MAX_ATTEMPTS}회)</strong> 및
              2차 이적시장 <strong className="text-emerald-300">수석 코치 1명 선임</strong>은 FFP와 무관하게 정상 허용됩니다.
            </div>
          </div>

          {/* 1-4. Carry-over Cash */}
          <div
            id="guide-budget-cash"
            className="scroll-mt-2 rounded-xl border border-slate-800 bg-[#0b1018] p-3.5"
          >
            <div className="flex items-center gap-1.5 font-bold text-white mb-2">
              <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
              잔여 예산 100% 이월 &amp; 이적시장 현금 협상
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-[11px] tabular-nums">
              <div className="rounded-lg border border-emerald-500/25 bg-emerald-950/15 p-2.5">
                <div className="font-bold text-emerald-300">트레이드 TP 환산</div>
                <div className="mt-0.5 text-slate-200">
                  €{CASH_TO_TP_SOFT_CAP_M}M 이하: €1M = +{CASH_TO_TP_RATE} TP
                </div>
                <div className="text-[10px] text-slate-400">
                  초과분 +{CASH_TO_TP_OVER_CAP_RATE} TP · 통합세 면제
                </div>
              </div>
              <div className="rounded-lg border border-sky-500/25 bg-sky-950/15 p-2.5">
                <div className="font-bold text-sky-300">슈퍼스타 가드 완화</div>
                <div className="mt-0.5 text-slate-200">
                  현금 €{CASH_STAR_GUARD_RELIEF_THRESHOLD_M}M+ 추가 시
                </div>
                <div className="text-[10px] text-slate-400">
                  OVR 87+ 핵심 자산(OVR-7) 하한 1 완화
                </div>
              </div>
              <div className="rounded-lg border border-amber-500/25 bg-amber-950/15 p-2.5">
                <div className="font-bold text-amber-300">클래식 FA 협상</div>
                <div className="mt-0.5 text-slate-200">
                  €10M당 +{CASH_LEGEND_CHANCE_PER_10M}%p
                </div>
                <div className="text-[10px] text-slate-400">
                  최대 +{CASH_LEGEND_CHANCE_MAX_BONUS}%p 성사 확률 가산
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
            className="scroll-mt-2 rounded-xl border border-slate-800 bg-[#0b1018] p-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-white">
                <Compass className="w-4 h-4 text-sky-400 shrink-0" />
                5대 팀 전술 &amp; 5구역 실시간 상성
              </div>
              <span className="rounded bg-sky-500/15 border border-sky-400/35 px-2 py-0.5 text-[10px] font-bold text-sky-300 whitespace-nowrap">
                중원 · 측면 · 전환 · 박스 · 압박
              </span>
            </div>
            <div className="overflow-x-auto rounded-lg border border-slate-800">
              <table className="w-full text-left text-[11px] tabular-nums">
                <thead className="bg-[#111927] text-slate-400">
                  <tr>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">전술</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">강점 상성</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">약점 상성</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">점유</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">특징</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 bg-[#0a1019]">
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
                      <td className="px-2.5 py-2 text-slate-400">{t.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 2-2. 9 Formations */}
          <div
            id="guide-tactics-formations"
            className="scroll-mt-2 rounded-xl border border-slate-800 bg-[#0b1018] p-3.5 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-white">
                <Layers className="w-4 h-4 text-emerald-400 shrink-0" />
                {FORMATION_LIST.length}종 포메이션 &amp; 전술 완성도
              </div>
              <span className="rounded bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 text-[10px] font-bold text-emerald-300 whitespace-nowrap">
                빌드업 · 수비 · 전환 3단 변형
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
              {FORMATION_LIST.map((f) => (
                <div
                  key={f.id}
                  className="rounded-lg border border-slate-800 bg-[#0f1622] px-2.5 py-2"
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

          {/* 2-3. 8-Match Exposure Tempo & Danger-Only Alert */}
          <div
            id="guide-tactics-exposure"
            className="scroll-mt-2 rounded-xl border border-slate-800 bg-[#0b1018] p-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-white">
                <Eye className="w-4 h-4 text-rose-400 shrink-0" />
                최근 {ADAPTATION_HISTORY_WINDOW}경기 전술 노출도 &amp; 경고 규칙
              </div>
              <span className="rounded bg-teal-500/15 border border-teal-400/35 px-2 py-0.5 text-[10px] font-bold text-teal-200 whitespace-nowrap">
                전술 분석 코치 -{Math.round(COACH_ADAPTATION_MITIGATION * 100)}% 완화
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] tabular-nums">
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/15 p-2.5">
                <div className="font-black text-emerald-300">
                  낮음 (0~{EXPOSURE_WARNING_THRESHOLD - 1})
                </div>
                <div className="text-slate-300 mt-0.5">1~4경기 연속</div>
                <div className="text-[10.5px] text-slate-400 mt-0.5">
                  파훼 없음 · 정상 경기 진행
                </div>
              </div>
              <div className="rounded-lg border border-amber-400/35 bg-amber-950/15 p-2.5">
                <div className="font-black text-amber-300">
                  주의 ({EXPOSURE_WARNING_THRESHOLD}~{EXPOSURE_DANGER_THRESHOLD - 1})
                </div>
                <div className="text-slate-300 mt-0.5">5~7경기 연속</div>
                <div className="text-[10.5px] text-slate-400 mt-0.5">
                  전술실 배지만 표시(팝업 없음) · 일부 맞춤 대응 시작
                </div>
              </div>
              <div className="rounded-lg border border-rose-500/45 bg-rose-950/20 p-2.5">
                <div className="font-black text-rose-300">
                  파훼 경계 ({EXPOSURE_DANGER_THRESHOLD}+)
                </div>
                <div className="text-slate-300 mt-0.5">약 {ADAPTATION_HISTORY_WINDOW}경기 연속</div>
                <div className="text-[10.5px] text-slate-400 mt-0.5">
                  스카우팅 팝업 1회 발동 · 변주 해제 후 재진입 시 재무장
                </div>
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#0f1622] px-3 py-2 text-[11px] text-slate-300">
              포메이션 또는 팀 전술 중 <strong className="text-emerald-300">1가지만 변주</strong>해도
              노출도가 즉시 완화되어 파훼 타격을 피할 수 있습니다.
            </div>
          </div>

          {/* 2-4. AI Tiered Counter Impact */}
          <div
            id="guide-tactics-impact"
            className="scroll-mt-2 rounded-xl border border-slate-800 bg-[#0b1018] p-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-white">
                <Swords className="w-4 h-4 text-rose-400 shrink-0" />
                상대 감독 등급별 파훼 타격 (전술 변주 필수)
              </div>
              <span className="rounded bg-rose-500/15 border border-rose-400/35 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-200 whitespace-nowrap">
                명장 기준 OVR {ELITE_AI_COUNTER_OVR_THRESHOLD}+
              </span>
            </div>
            <div className="overflow-x-auto rounded-lg border border-slate-800">
              <table className="w-full text-left text-[11px] tabular-nums">
                <thead className="bg-[#111927] text-slate-400">
                  <tr>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">상대 감독 등급</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">대응 수준</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">카운터 전술 전환</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">최대 파훼 타격</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 bg-[#0a1019]">
                  <tr>
                    <td className="px-2.5 py-2 font-bold text-slate-300 whitespace-nowrap">
                      하위권 (OVR ≤79)
                    </td>
                    <td className="px-2.5 py-2 text-slate-400 whitespace-nowrap">제한적</td>
                    <td className="px-2.5 py-2 text-slate-400 whitespace-nowrap">16~48%</td>
                    <td className="px-2.5 py-2 text-slate-400">
                      기본 대응 (최소 30% 반영) · 10경기+ 고정 시 체감 상승
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-2 font-bold text-amber-200 whitespace-nowrap">
                      중상위권 (OVR 80~84)
                    </td>
                    <td className="px-2.5 py-2 text-amber-300 whitespace-nowrap">맞춤 대응</td>
                    <td className="px-2.5 py-2 text-amber-200 whitespace-nowrap">36~82%</td>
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
                    <td className="px-2.5 py-2 font-bold text-rose-200 whitespace-nowrap">
                      78~98% (킥오프·전반 18&apos;~28&apos;)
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
                <strong className="text-white">10경기+ 연속</strong> 고집하면 파훼 타격{' '}
                <strong className="text-amber-300">×1.20</strong>,{' '}
                <strong className="text-white">14경기+ 연속</strong> 고집하면{' '}
                <strong className="text-rose-300">×1.35</strong>로 추가 증폭됩니다.
              </div>
              <div>
                • 2D 중계에서도 파훼 발동 시 상대의 압박 반경·라인 규율·역습 가속이 즉시 상승하고,
                상단 <strong className="text-rose-200">[전술 파훼 발동]</strong> 배너와 경기 리포트에 기록됩니다.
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
            className="scroll-mt-2 rounded-xl border border-slate-800 bg-[#0b1018] p-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-white">
                <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
                복수 주포지션 &amp; 적합도 페널티
              </div>
              <span className="rounded bg-cyan-500/15 border border-cyan-400/35 px-2 py-0.5 text-[10px] font-bold text-cyan-300 whitespace-nowrap">
                토탈 풋볼 감독 시 0 / -1 / -4 완화
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-nums">
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/15 p-2.5">
                <div className="font-black text-emerald-300">주포지션 · 0</div>
                <div className="text-[10.5px] text-slate-400 mt-0.5">
                  복수 주포지션 모두 100%
                </div>
              </div>
              <div className="rounded-lg border border-amber-400/30 bg-amber-950/15 p-2.5">
                <div className="font-black text-amber-300">부포지션 · -3</div>
                <div className="text-[10.5px] text-slate-400 mt-0.5">
                  호환 쌍 포함 (토탈 0)
                </div>
              </div>
              <div className="rounded-lg border border-orange-500/30 bg-orange-950/15 p-2.5">
                <div className="font-black text-orange-300">같은 라인 · -6</div>
                <div className="text-[10.5px] text-slate-400 mt-0.5">
                  예: CB→LB (토탈 -1)
                </div>
              </div>
              <div className="rounded-lg border border-rose-500/30 bg-rose-950/15 p-2.5">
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
            className="scroll-mt-2 rounded-xl border border-slate-800 bg-[#0b1018] p-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-white">
                <Zap className="w-4 h-4 text-emerald-400 shrink-0" />
                4색 시너지 연결선 &amp; 팀 케미 (0~100) 구조
              </div>
              <span className="rounded bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300 whitespace-nowrap">
                인접 +3 + 감독 ★+1 = 최대 +4
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-nums">
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/15 p-2.5">
                <div className="font-bold text-emerald-300">🟢 구단·전소속</div>
                <div className="text-[10.5px] text-slate-300 mt-0.5">
                  개인 1선 · 케미 가중 ×{TEAM_CHEMISTRY_LINE_WEIGHTS.club}
                </div>
              </div>
              <div className="rounded-lg border border-sky-500/30 bg-sky-950/15 p-2.5">
                <div className="font-bold text-sky-300">🔵 같은 국적</div>
                <div className="text-[10.5px] text-slate-300 mt-0.5">
                  개인 1선 · 케미 가중 ×{TEAM_CHEMISTRY_LINE_WEIGHTS.nation.toFixed(1)}
                </div>
              </div>
              <div className="rounded-lg border border-amber-400/30 bg-amber-950/15 p-2.5">
                <div className="font-bold text-amber-300">
                  🟡 스타일 ({COMPLEMENTARY_STYLE_PAIRS.length}쌍)
                </div>
                <div className="text-[10.5px] text-slate-300 mt-0.5">
                  개인 1선 · 케미 가중 ×{TEAM_CHEMISTRY_LINE_WEIGHTS.style.toFixed(1)}
                </div>
              </div>
              <div className="rounded-lg border border-purple-400/30 bg-purple-950/15 p-2.5">
                <div className="font-bold text-purple-300">
                  🟣 엘리트 {ELITE_PAIR_MIN_OVR}+
                </div>
                <div className="text-[10.5px] text-slate-300 mt-0.5">
                  개인 1선 · 케미 가중 ×{TEAM_CHEMISTRY_LINE_WEIGHTS.elite}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] tabular-nums">
              <div className="rounded-lg border border-slate-800 bg-[#0f1622] px-3 py-2">
                <span className="font-bold text-slate-200">개인 시너지 단계: </span>
                <span className="text-emerald-300 font-mono font-bold">
                  2선 +1 / 4선 +2 / 8선 +3
                </span>
                <span className="text-slate-400"> (+ 감독 궁합 ★+1 별도 합산)</span>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0f1622] px-3 py-2">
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
            className="scroll-mt-2 rounded-xl border border-slate-800 bg-[#0b1018] p-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-white">
                <Users className="w-4 h-4 text-amber-400 shrink-0" />
                {MANAGER_TRAIT_LIST.length}종 감독 특성 도감
              </div>
              <span className="rounded bg-amber-500/15 border border-amber-400/35 px-2 py-0.5 text-[10px] font-bold text-amber-200 whitespace-nowrap">
                빌드업·전술형 {builderTraits.length}종 · 스페셜리스트 {specialistTraits.length}종
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              {MANAGER_TRAIT_LIST.map((m) => (
                <div
                  key={m.id}
                  className="rounded-lg border border-slate-800 bg-[#0f1622] px-2.5 py-2 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-black text-white">{m.name}</span>
                      <span
                        className={`rounded px-1.5 py-px text-[9.5px] font-bold whitespace-nowrap ${
                          m.category === 'builder'
                            ? 'bg-sky-500/15 text-sky-300'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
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
            className="scroll-mt-2 rounded-xl border border-rose-500/30 bg-[#120d12] p-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-white">
                <Flame className="w-4 h-4 text-rose-400 shrink-0" />
                선수 포텐 폭발 (영구 각성 · Crimson Ember)
              </div>
              <span className="rounded bg-rose-500/20 border border-rose-400/40 px-2 py-0.5 text-[10px] font-black text-rose-200 whitespace-nowrap">
                시즌 0~3명 · 시대별 클래식 0%
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-lg border border-rose-500/25 bg-[#191116] p-2.5 space-y-1">
                <div className="font-bold text-rose-200">실제 활약 반영 요소</div>
                <div className="text-[10.5px] text-slate-300">
                  경기 평점(OVR 구간별 6.75~7.4+ 기준 · 8.1+/8.5+ 급상승) · 골/도움/GK·DF 무실점·고평점 ·
                  출전시간(45&apos;+, 풀타임 우대) · 시즌 누적 평점 및 공격포인트/클린시트 비율
                  ({AWAKENING_MIN_SEASON_MATCH}경기·개인 {AWAKENING_MIN_APPEARANCES}출전 이후 · 리그·컵·UCL 전 경기 반영)
                </div>
              </div>
              <div className="rounded-lg border border-amber-500/25 bg-[#191511] p-2.5 space-y-1">
                <div className="font-bold text-amber-200">기용 완성도 반영 요소</div>
                <div className="text-[10.5px] text-slate-300">
                  인접 시너지(<strong className="text-white">4선+(+2↑)</strong>부터 완전 공명, 4선 미만 0~3선 큰 감쇠) · 감독 궁합(★ 우대) · 사기(높을수록 상승) ·
                  로테이션·부상 관리(로테이션 시 우대, 부상 강행 시 급감) · 주포지션 적합도(0 우대, 비적합 급감)
                </div>
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#0f1622] px-3 py-2 text-[10.5px] text-slate-300 space-y-1.5">
              <div>
                <strong className="text-teal-300">전용 훈련장 · 집중 육성 (최대 2명 · OVR 89 이하 현역):</strong>{' '}
                리그 <strong className="text-white">[스쿼드/전술]</strong> 및 UCL <strong className="text-white">[스쿼드]</strong> 화면 우측 상단에서 <strong className="text-white">[목록/기록 ↔ 훈련장]</strong> 탭을 전환해
                좌측 포메이션·시너지선을 실시간으로 보며 최대 2명을 훈련장에 보낼 수 있습니다.
                <strong className="text-white"> 주포지션 + 감독 궁합 + 인접 시너지 4선+</strong>을 맞춰 출전시키면 숙련도(0→100%)가 축적되어{' '}
                <strong className="text-violet-300">⚡ 잠재력 꿈틀</strong> 전조가 열립니다. (시너지 4선 미만은 속도와 확률이 크게 낮아지며, 85~89 고OVR 선수는 투입 가능하나 매우 느리고 희박합니다.)
              </div>
              <div>
                <strong className="text-cyan-300">전조 → 영구 각성 폭발 &amp; 미지정 선수 규칙:</strong>{' '}
                ⚡ 꿈틀 상태에서 <strong className="text-white">강팀전 고평점 · MOM · 연속 공격포인트(수비/GK 무실점·고평점)</strong>를 기록하면 조건 완성도(특히 시너지 4선+)에 비례해 영구 각성이 발동합니다. 미지정 선수의 무작위 각성은 억제되나, 리그 MVP급 압도적 시즌 활약 시에는 자력 각성할 수 있습니다(클래식 0%, 시즌 보통 0~3명).
              </div>
              <div>
                <strong className="text-amber-200">드래프트 프리뷰 표기 기준:</strong>{' '}
                미선택 카드에는 미리 노출되지 않으며, 후보를 클릭해 <strong className="text-white">선발 슬롯에 프리뷰 배치</strong>했을 때
                OVR 84 이하 원석의 주포지션 적합(0) · 감독 궁합(★) · 인접 시너지(4선+/+2↑)를 실시간 판정해{' '}
                <strong className="text-amber-200">포텐↑</strong> 또는{' '}
                <strong className="text-rose-200">육성</strong>으로 표시됩니다(벤치 프리뷰 시 미표시).
              </div>
              <div>
                <strong className="text-emerald-300">발동 시점:</strong>{' '}
                각성이 성사된 경기 종료 직후(이적시장·코치·부상 알림보다 우선) 즉시 축하 팝업과 함께 영구 반영됩니다.
              </div>
            </div>
            <div className="overflow-x-auto rounded-lg border border-rose-500/25">
              <table className="w-full text-left text-[11px] tabular-nums">
                <thead className="bg-[#1b1116] text-rose-200/80">
                  <tr>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">대상 등급</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">확률 배율</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">영구 상승폭</th>
                    <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">비고</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rose-500/15 bg-[#110c10]">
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
                      79 이하 드물게 +10 · 80~81 최대 +9 · 82~83 최대 +7 · 저OVR도 시너지 4선+ 필수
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
              <span>정적 DB 무오염 · 세이브·명전·일일 랭킹 영구 보존</span>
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
            className="scroll-mt-2 rounded-xl border border-slate-800 bg-[#0b1018] p-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-white">
                <ArrowLeftRight className="w-4 h-4 text-sky-400 shrink-0" />
                NBA 패키지 트레이드 · 가상 교체 프리뷰 · 구단 니즈
              </div>
              <span className="rounded bg-sky-500/15 border border-sky-400/35 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300 whitespace-nowrap">
                기본 {ATTEMPTS_PER_WINDOW}회/창 · 1:1~3:1 패키지
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-lg border border-slate-800 bg-[#0f1622] p-2.5 space-y-1">
                <div className="font-bold text-white">구단 니즈 &amp; 급매 보정</div>
                <div className="text-slate-300">
                  • 최우선 니즈 <strong className="text-rose-300">🔥 +32% · +8%p</strong> / 보강{' '}
                  <strong className="text-amber-300">✨ +18% · +4%p</strong> / 포화{' '}
                  <strong className="text-slate-400">-25% · -10%p</strong>
                </div>
                <div className="text-slate-300">
                  • 프런트 급매 <strong className="text-emerald-300">🚨 -35% · +12%p</strong> (슈퍼스타 가드 면제)
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0f1622] p-2.5 space-y-1">
                <div className="font-bold text-white">다인 통합세 &amp; 슈퍼스타 가드</div>
                <div className="text-slate-300">
                  • 다인 패키지 2·3번째 선수 가치{' '}
                  <strong className="text-sky-300">100% / 78% / 60%</strong> (상대 니즈 시 +15% 완화)
                </div>
                <div className="text-slate-300">
                  • OVR 87+ 영입 시 대상 OVR-7 핵심 자산 필요 (현금 €
                  {CASH_STAR_GUARD_RELIEF_THRESHOLD_M}M+ 시 1 완화)
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10.5px]">
              <div className="rounded-lg border border-amber-500/25 bg-amber-950/15 px-3 py-2 text-slate-300">
                <strong className="text-amber-300">핵심 에이스 판매 불가 (🔒 NFS):</strong>{' '}
                각 상대 구단 최상위 1~2옵션(OVR 87+)은 기본 협상 불가이며, ① 상대 구단 중하위권 추락, ② 급매물 발동, ③ 우리 팀 리그 선두권/우승 위상일 때만 동급 핵심 주전 패키지로 협상이 개방됩니다.
              </div>
              <div className="rounded-lg border border-sky-500/25 bg-sky-950/15 px-3 py-2 text-slate-300">
                <strong className="text-sky-300">신규 영입 적응기 &amp; 구단별 스탯 분리:</strong>{' '}
                시즌 중 영입 선수는 <strong className="text-white">3경기(UCL창 2경기)</strong> 동안 인접 시너지 절반·실효 OVR -1 적응기를 거치며, 이전 구단과 우리 팀의 스탯·트로피 귀속은 엄격히 분리됩니다.
              </div>
            </div>
            <div className="rounded-lg border border-emerald-500/25 bg-emerald-950/15 px-3 py-2 text-[10.5px] text-slate-300">
              <strong className="text-emerald-300">가상 교체(스왑) 시너지 프리뷰 → 제안 확정:</strong>{' '}
              내 스쿼드 선수와 상대·클래식 선수를 선택하면 즉시 거래가 진행되지 않고, 내 포메이션 피치에 임시 투입된{' '}
              <strong className="text-white">시너지 연결선 · 팀 케미 · 감독 궁합 · 포지션 적합도 · A/M/D·실효 OVR · 현금 잔액 변화(Before → After Δ)</strong>를
              실시간 비교한 뒤 <strong className="text-emerald-200">제안 확정</strong> 버튼으로 최종 요청할 수 있습니다(싱글·멀티리그 공통).
            </div>
            <div className="text-[10.5px] text-slate-400 space-y-1">
              <div>
                • FFP 1단계(1·2·3차 각 {FFP_TIER1_WINDOW1_MAX_ATTEMPTS}회) /
                2단계(1·3차 동결 · 2차 {FFP_TIER2_WINDOW2_MAX_ATTEMPTS}회) 제한이 싱글·멀티리그 동일 적용되며(UCL 특별 {FFP_UCL_SPECIAL_MAX_ATTEMPTS}회 정상),
                로스터 16인·GK 최소 1명 규칙이 항상 유지됩니다.
              </div>
              <div>
                • <strong className="text-rose-300">라이벌 빅클럽 하이재킹(🚨) &amp; 은퇴 예정 잠금:</strong> OVR 84+ 핵심 자원·급매 타깃 협상 시 라이벌 빅클럽이 기습 개입할 수 있으며, 추가 현금(+€15~35M) 맞불로 지켜내거나 철수 시 해당 선수가 실제 라이벌 구단 로스터로 합류합니다(몸값 나이 할인 미적용 · 올 시즌 은퇴 예정 노장은 영입 불가 잠금).
              </div>
              <div>
                • <strong className="text-sky-300">오프시즌 여름 이적시장:</strong> 16명 미만 빈자리가 있을 때는 선수 방출 없이 <strong className="text-white">현금 단독 영입</strong>이 가능하며, 프리시즌 영입생의 적응기는 <strong className="text-white">1경기</strong>로 완화됩니다(자금 부족 시 무료 <strong className="text-slate-200">OVR 73~75 긴급 백업</strong>으로 16인 충원 가능).
              </div>
              <div>
                • 리그 순위가 높을수록 타 구단의 영입 제안 수신 확률·건수가 증가합니다 (1위 최소 2건·2~4위 최소 1건 보장 / 이적시장 룰렛 클래식 출현율 {transferLegendPct}% 고정 · 클래식 FA 기본 성사율 15~30%, 우승 시 최대 34% + 현금 최대 +{CASH_LEGEND_CHANCE_MAX_BONUS}%p).
              </div>
            </div>
          </div>

          {/* 4-2. 12 Staff Coaches Catalog */}
          <div
            id="guide-transfer-coaches"
            className="scroll-mt-2 rounded-xl border border-slate-800 bg-[#0b1018] p-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-white">
                <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                반환점 수석 코치 {STAFF_COACH_LIST.length}종 전체 도감
              </div>
              <span className="rounded bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 text-[10px] font-bold text-emerald-300 whitespace-nowrap">
                2차 이적시장 분야별 1명씩 3명 추천 → 1명 선임
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 text-[10px] tabular-nums">
              <span className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-bold text-sky-200 whitespace-nowrap">
                전술 특화(5종): 해당 전술 A/M/D +{STAFF_COACH_TACTIC_OVR_LIFT} · 상성 ×{STAFF_COACH_TACTIC_MATCHUP_MULT}
              </span>
              <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-bold text-emerald-200 whitespace-nowrap">
                라인 강화(3종): 전담 라인 +{STAFF_COACH_LINE_LIFT} · 케미 +{STAFF_COACH_CHEM_LIFT}
              </span>
              <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-bold text-amber-200 whitespace-nowrap">
                시스템(4종): 노출 -{Math.round(COACH_ADAPTATION_MITIGATION * 100)}% · 후반 체력 -{Math.round(STAFF_COACH_LATE_STAMINA_REDUCTION * 100)}% · 교체 +{STAFF_COACH_SUB_OVR_LIFT}(합산 상한 {STAFF_COACH_SUB_COMBINED_CAP}) · ≤{STAFF_COACH_DEV_MAX_BASE_OVR} +{STAFF_COACH_DEV_OVR_LIFT}/각성 ×{STAFF_COACH_DEV_AWAKENING_MULT}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {STAFF_COACH_LIST.map((coach) => (
                <div
                  key={coach.id}
                  className="rounded-lg border border-slate-800 bg-[#0f1622] p-2.5 flex items-center gap-2.5"
                >
                  <div className="flex h-12 w-11 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#090d13] overflow-hidden">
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
                      <span className="rounded bg-slate-800 px-1.5 py-px text-[9px] font-bold text-slate-300 whitespace-nowrap">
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
            className="scroll-mt-2 rounded-xl border border-slate-800 bg-[#0b1018] p-3.5 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-white">
                <Radio className="w-4 h-4 text-sky-400 shrink-0" />
                2D 리얼리스틱 중계 &amp; 라이브 자동진행
              </div>
              <span className="rounded bg-sky-500/15 border border-sky-400/35 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300 whitespace-nowrap">
                교체 최대 {MAX_MATCH_SUBS}명 · 1x/2x/4x
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
              <div className="rounded-lg border border-slate-800 bg-[#0f1622] p-2.5">
                <div className="font-bold text-white">직접 2D 지휘 · 터치라인 개입</div>
                <div className="mt-0.5 text-slate-400">
                  하프타임(45&apos;) 수싸움 · 최대 {MAX_MATCH_SUBS}명 교체 ·{' '}
                  <strong className="text-slate-200">🔒 잠그기 / ⚖️ 균형 / 🔥 총공세</strong> 원탭 전환 및{' '}
                  <strong className="text-amber-300">1:1 밀착 마크</strong>(수비·피지컬·체력·포지션·볼위너/스토퍼 적합도 기반 ★최적/✓추천 표시 · 타깃 최대 -74% 봉쇄 · 담당자 체력 ×1.32)
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0f1622] p-2.5">
                <div className="font-bold text-sky-300">라이브 자동진행</div>
                <div className="mt-0.5 text-slate-400">
                  5·7·9초 템포 · 경기 사이 3초 로딩 대기로 다음 상대 확인 ·
                  일시정지 후 [2D 경기 중계 입장] 난입 및 컵/이적/부상 자동 정지
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0f1622] p-2.5">
                <div className="font-bold text-emerald-300">자동진행 중 전술 수정</div>
                <div className="mt-0.5 text-slate-400">
                  경기 사이 3초 대기 중 하단 전술실(또는 [전술 수정])에서 전술·
                  포메이션·선발을 바꾸면 바로 다음 경기에 즉시 반영
                </div>
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#0d1421] px-3 py-2 text-[11px] text-slate-400">
              <strong className="text-slate-200">실축형 무상한 경기 지표:</strong> 점유율·기대득점(xG)·슈팅·유효슈팅·득점에는 인위적 상·하한이 없으며, 양 팀 선수 능력치·라인업·전술 상성·경기 흐름에 따라 자연스러운 곡선으로 산출되어 2D 중계와 결과표에 1:1 동기화됩니다.
            </div>
          </div>

          {/* 5-2. Injury, Stamina & Morale (Shared Engine-Synced Module) */}
          <div id="guide-match-condition" className="scroll-mt-2">
            <InjuryMoraleGuideContent />
          </div>

          {/* 5-3. Sub-Attributes & Attack Routes (Shared Engine-Synced Module) */}
          <div id="guide-match-attributes" className="scroll-mt-2">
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
            className="scroll-mt-2 rounded-xl border border-slate-800 bg-[#0b1018] p-3.5 space-y-2"
          >
            <div className="flex items-center gap-1.5 font-bold text-white">
              <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
              5대 리그 · 자국 컵 · 36팀 UEFA 챔피언스리그
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] tabular-nums">
              <div className="rounded-lg border border-slate-800 bg-[#0f1622] p-2.5">
                <div className="font-bold text-emerald-300">5대 리그 (38R / 34R)</div>
                <div className="mt-0.5 text-slate-400">
                  상위 4팀 UCL 진출 · 34R 리그는 환산 승점(PPG×38)으로 공정 평가
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0f1622] p-2.5">
                <div className="font-bold text-rose-300">자국 컵대회</div>
                <div className="mt-0.5 text-slate-400">
                  16강→8강→4강→결승 단판 토너먼트 · 연장/PK 지원
                </div>
              </div>
              <div className="rounded-lg border border-sky-500/30 bg-sky-950/15 p-2.5">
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
            className="scroll-mt-2 rounded-xl border border-amber-500/35 bg-gradient-to-br from-amber-950/15 via-[#0b1018] to-emerald-950/10 p-3.5 space-y-2.5"
          >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-bold text-amber-200">
                  <Crown className="w-4 h-4 text-amber-400 shrink-0" />
                  3시즌 왕조(Dynasty) 커리어 · 4단계 오프시즌 &amp; 리그 뉴스/여론
                </div>
                <span className="rounded bg-amber-500/15 border border-amber-400/35 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200 whitespace-nowrap">
                  딱 3시즌 완결 · 전력 약화 리스크
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg border border-slate-800 bg-[#0f1622] p-2.5 space-y-1">
                  <div className="font-bold text-white">Step 1 · 에이징·성장·은퇴 &amp; 이적 브리핑</div>
                  <div className="text-slate-300">
                    전 리그 나이 +1 · <strong className="text-emerald-300">전 연령 직전 시즌 성적(평점·출전·공격P·클린시트·중상)</strong>이 성장·하락 방어·은퇴 확률에 직결됩니다.
                    직전 시즌 <strong className="text-violet-300">⚡꿈틀</strong> 미각성 원석은 <strong className="text-white">OVR +2~+3 스텝업</strong>이 보장되며, 유럽 5대 리그 구단들도 자연 성장(+1~+3)과 대형 이적으로 세대교체를 진행하며, 직전 시즌 실전에서 맹활약한 21세 이하 고포텐 유망주만 드물게 <strong className="text-white">폭풍 성장(+4~+6)</strong>합니다. 붉은 불꽃 각성은 우리 팀 선수에게만 생깁니다.
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#0f1622] p-2.5 space-y-1">
                  <div className="font-bold text-white">Step 2 · 3대 구단 재정 정산 · 계약 만료(재계약 / FA) · 코치 교체</div>
                  <div className="text-slate-300">
                    <strong className="text-emerald-300">① 상향된 대회 상금</strong>(리그 우승 €218M · 컵 우승 €48M · UCL 리그 페이즈 승/무/순위 보너스 + 우승 €105M) +{' '}
                    <strong className="text-amber-300">② 티켓·관중 흥행 수익</strong>(€10~40M: 빅매치·컵/UCL 홈·다득점 화력·스타 파워 연동, 단 한 시즌 5명+ 과도한 이적 회전이나 원년·핵심 라인 해체 시 팬 이탈 감액) +{' '}
                    <strong className="text-sky-300">③ 구단 경영·스폰서·투자 이연 정산</strong>을 합산해 직전 시즌 16인 유지비(18%, <strong className="text-emerald-300">각성 상승분 50% 감면</strong>)를 정산합니다(적자 시 최종 자금 €0M 하한 보호).
                    클래식 전원 + 즉시전력 영입생·핵심 에이스·출전 불만 백업/베테랑 등 <strong className="text-amber-300">3~5명 계약 만료</strong>: 재계약비는 시장가치 50~65%(직접 각성 <strong className="text-emerald-300">충성도 -30%</strong>, 출전 불만 <strong className="text-rose-300">+20%</strong>).
                    FA 방출 선수는 <strong className="text-rose-300">경쟁 빅클럽에 입단</strong>합니다(유스·U21·OVR 80 이하·유일 GK 면제). 또한 <strong className="text-amber-200">[선수 판매]</strong>로 원하는 선수를 매물 등록하면(몸값·예상 판매가 표 확인) <strong className="text-white">3초 대기 후 0~3건의 현금 러브콜</strong>이 도착하며, <strong className="text-sky-300">수석 코치 3택1 재선임</strong>도 진행합니다.
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#0f1622] p-2.5 space-y-1">
                  <div className="font-bold text-white">Step 3 · 유스 아카데미 &amp; 피치 실시간 프리뷰</div>
                  <div className="text-slate-300">
                    17~18세 성골 유스 3명 중 1명을 <strong className="text-emerald-300">내 포메이션 피치(`PitchBoard`) 시너지·나이</strong>와 나란히 비교하며 콜업(16명 만석 시 피치 직접 클릭으로 방출 선택 · <strong className="text-rose-300">유일 GK 방출 금지</strong>).
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#0f1622] p-2.5 space-y-1">
                  <div className="font-bold text-white">Step 4 · 여름 이적시장 (FA · 스카우팅 · 바이아웃)</div>
                  <div className="text-slate-300">
                    정규 시즌과 동일한 양방향 피치·시너지 프리뷰 이적시장으로 15명 이하 <strong className="text-sky-300">빈자리 현금 단독 영입</strong> → 16명 충족 시 즉시 트레이드 전환(자금 부족 시 무료 <strong className="text-slate-200">OVR 73~75 긴급 백업</strong>).
                    <strong className="text-emerald-300">자유계약 FA</strong>(이적료 €0 · 보스만 대어는 빅클럽 입찰 전쟁), <strong className="text-amber-300">🎯 포지션 스카우팅 €8M</strong>(GK/DF/MF/FW 집중 룰렛), <strong className="text-rose-300">🔥 강등·추락 구단 바이아웃</strong>(협상 100% 통과 · 하이재킹 55~70%)이 추가됩니다.
                  </div>
                </div>
              </div>
              <div className="text-[10.5px] text-slate-400">
                • <strong className="text-amber-200">시즌 중 구단 경영 · 스폰서 · 투자 팝업(15종 · 고밀도 도트 8씬)</strong>: 싱글/3시즌 왕조 전용으로 기존 기자회견·라커룸 이벤트 비율 일부(약 23%, 시즌당 2~4회)를 대체해 등장하며, 발생한 손익은 <strong className="text-emerald-300">시즌 중 이적 예산에 섞이지 않고 시즌 종료 후 오프시즌 Step 2 정산에 일괄 반영</strong>됩니다.<br />
                • <strong className="text-sky-300">홈 구장 흥행 · 팬심 여론 뉴스</strong>: 연승·다득점·슈퍼스타 활약 시 매진 행렬·암표 폭등 기사가, 연패·빈공이나 과도한 선수단 갈아엎기·원년 핵심 라인 해체 시 팬 이탈·빈자리 논란 기사가 뉴스·커뮤에 실시간 보도됩니다.<br />
                • 이적창 종료마다 5대 리그 타 구단 간 대형 이적이 실제 로스터와 뉴스에 반영되고, <strong className="text-rose-300">우리 팀 출신 선수의 라이벌행</strong>은 메인 헤드라인으로 보도됩니다(도트 일러스트 13종).<br />
                • 리그·UCL 대시보드와 결산의 황금 <strong className="text-amber-300">🏆 트로피함</strong> 버튼(획득 개수·NEW 배지)에서 개인상 5종 포함 진열장을 시즌별로 열람합니다.<br />
                • 시즌 전환 시 <strong className="text-amber-200">도트 스토리 &amp; 이번 시즌의 수확</strong> 모달로 오프시즌에 진입하며, 시즌 3 완주 후 왕조 아카이브·글로벌 랭킹에서 <strong className="text-slate-200">3년 연대기 스토리 · 트로피 보관함 · 시즌 1|2|3 종료 시점 피치 &amp; 선수단 변화(Diff)</strong>를 그대로 열람합니다.<br />
                • <strong className="text-amber-200">이번 시즌 포텐 각성</strong> 목록에는 그 시즌에 새로 각성한 선수만 표시되고, 이전 시즌 각성 선수는 상승한 능력치·불꽃 테두리를 유지한 채 <strong className="text-slate-200">이전 시즌 각성 보유</strong>로 구분됩니다.<br />
                • 뉴스·커뮤에서 <strong className="text-emerald-300">자국 컵대회</strong>(자이언트 킬링·결승·승부차기)와 <strong className="text-sky-300">우승 레이스</strong>(우승 경쟁팀 맞대결·선두 탈환·매직넘버·최종 라운드) 기사와 팬 반응을 볼 수 있습니다.<br />
                • 시즌 3을 마치면 지난 3년의 결정적 장면을 도트 씬 4~5막으로 돌아보는 <strong className="text-amber-200">🎬 왕조 에필로그</strong>가 열리며, 왕조 결산과 명예의 전당 왕조 아카이브에서 다시 볼 수 있습니다.
              </div>
            </div>

            {/* 6-3. Hall of Fame, Weekly Dynasty Top 30 & Self Dream Match */}
            <div
              id="guide-legacy-hof"
              className="scroll-mt-2 rounded-xl border border-slate-800 bg-[#0b1018] p-3.5 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-bold text-white">
                  <Crown className="w-4 h-4 text-amber-400 shrink-0" />
                  명예의 전당 ({historicalCount}팀) · 일일 TOP 20 · 주간 TOP 10 · 주간 왕조 TOP 30 · 년도별 XI ({eraBestXiCount}팀)
                </div>
                <span className="rounded bg-amber-500/15 border border-amber-400/35 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200 whitespace-nowrap">
                  자동 등재 {HOF_AUTO_INDUCTION_MIN_SCORE.toLocaleString()}+ · S+ 7,200+
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] tabular-nums">
                <div className="rounded-lg border border-slate-800 bg-[#0f1622] p-2.5 space-y-1">
                  <div className="font-bold text-white">단일 시즌 스코어 &amp; 3시즌 왕조 스코어</div>
                  <div className="text-slate-300">
                    단일 시즌은 리그 환산·난이도 보정 순위·컵·UCL·영예·언더독·스쿼드·개인상 8항목 합산(FFP 1단계 <strong className="text-amber-300">-{FFP_TIER1_SCORE_PENALTY_PCT}%</strong> · 2단계 <strong className="text-rose-300">-{FFP_TIER2_SCORE_PENALTY_PCT}%</strong>).
                    3시즌 왕조는 <strong className="text-amber-200">3시즌 점수 합산 + 연속 우승/쓰리핏/트레블/각성 왕조 보너스</strong>로 산출됩니다.
                  </div>
                </div>
                <div className="rounded-lg border border-sky-500/25 bg-sky-950/15 p-2.5 space-y-1">
                  <div className="font-bold text-sky-300">드림 매치 (셀프 매치 포함) &amp; 영구 커리어 프로필</div>
                  <div className="text-slate-300">
                    역대 클럽 {historicalCount}팀·일일/주간 랭킹·주간 왕조 TOP 30·년도별 베스트 11 ({eraBestXiCount}팀)뿐 아니라{' '}
                    <strong className="text-amber-300">🏆 내 명전 팀(셀프 드림 매치)</strong>으로 과거 내 명전/왕조 시즌 3 팀과 1대1 대결이 가능하며, 5대 리그 우승·UCL·트레블·왕조 기록이 영구 감독 커리어 프로필에 누적됩니다.
                  </div>
                </div>
              </div>

            {/* 5-League Difficulty Score Calibration Table */}
            <div className="rounded-lg border border-emerald-500/25 bg-[#0a1019] p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                <span className="font-bold text-emerald-300">
                  5대 리그 난이도별 리그 우승·순위 점수 보정 (기준 평균 {LEAGUE_STRENGTH_BASELINE.toFixed(1)})
                </span>
                <span className="text-[10px] text-slate-400">
                  개인 명전 · 역대 24팀 · 일일 랭킹 일괄 반영
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-center text-[10.5px] tabular-nums">
                {leagueRankBonusRows.map((row) => (
                  <div
                    key={row.leagueId}
                    className="rounded-md border border-slate-800 bg-[#0f1622] px-2 py-1.5"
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
                단, <strong className="text-amber-200">역대 명전 {historicalCount}팀은 현대가 아닌 해당 시즌 당시 리그의 평균 강도</strong>(예: 88-89 세리에 A 81.0 · 14-15 라리가 80.8 · 22-23 EPL 80.8 · 24-25 리그 1 75.8)로 공정 산출되며, 기존 개인 명전·일일 랭킹 기록에도 자동 보정됩니다.
              </div>
            </div>
          </div>

          {/* 6-4. Ranking Isolation & Weekly Reset Policy */}
          <div
            id="guide-legacy-reset"
            className="scroll-mt-2 rounded-xl border border-amber-500/30 bg-amber-950/12 p-3.5 space-y-1.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-amber-200">
                단일 시즌 vs 3시즌 왕조 랭킹 엄격 격리 &amp; 주간 초기화 기준
              </div>
              <span className="rounded border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200 whitespace-nowrap">
                {HOF_RULE_ERA_V9}+ · 매주 월 00:00 KST
              </span>
            </div>
            <p className="text-[11px] text-slate-300">{HOF_RESET_NOTICE_TEXT}</p>
            <div className="text-[10.5px] text-slate-400 space-y-1">
              <div>
                • <strong className="text-sky-200">단일 시즌 랭킹 (시즌 1 전용):</strong> 일일 TOP 20 · 주간(월~일) TOP 10 · 지난 날짜 TOP 3 아카이브는 <strong className="text-white">오직 시즌 1(단판) 기록만 등록</strong>되며 시즌 2~3 기록과 절대 혼합되지 않습니다.
              </div>
              <div>
                • <strong className="text-amber-200">글로벌 주간 왕조 랭킹 (TOP 30 · 3시즌 완주 전용):</strong> 3시즌을 완주한 커리어는 별도 왕조 테이블에서 <strong className="text-white">매주 월요일 00:00(KST) 초기화 · 주간 TOP 30</strong>으로 경쟁합니다.
              </div>
              <div>
                • <strong className="text-rose-300">공정성 기준:</strong> 드래프트 설정(시즌 1)에서 <strong className="text-slate-200">5대 리그 풀을 모두 체크</strong>한 정상 커리어만 글로벌 단일·왕조 랭킹에 제출할 수 있습니다(스토리 모드·부분 풀은 개인 아카이브 보관 전용).
              </div>
            </div>
          </div>

          {/* 6-4. History Story Mode (7 Scenarios) */}
          <div
            id="guide-legacy-story"
            className="scroll-mt-2 rounded-xl border border-amber-500/30 bg-[#0b1018] p-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-amber-200">
                <BookOpen className="w-4 h-4 text-amber-400 shrink-0" />
                스토리 모드 (History Story Mode · 7종 시나리오)
              </div>
              <span className="rounded bg-amber-500/15 border border-amber-400/35 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300 whitespace-nowrap">
                별 도감 ★★★ × 7 (최대 21★)
              </span>
            </div>
            <div className="text-[11px] text-slate-300 space-y-1">
              <div>
                • <strong className="text-white">드래프트 생략 · 즉시 개막:</strong> 실제 그 시절 자국 리그(18~20팀) 로스터와 감독·전술로 즉시 개막하며, <strong className="text-emerald-300">[빠른 선발]과 수동 배치·전술 로테이션</strong>을 모두 지원합니다.
              </div>
              <div>
                • <strong className="text-white">그 시절 5대 리그 룰렛 이적시장 (시즌 3회 + UCL 직전 1회):</strong> 싱글플레이와 동일하게 시즌 중 3회(10·19·28R / 분데스리가 9·17·25R) + UCL 진출 시 16강 직전 1회(총 4회 · 창당 3회 협상) 3구단 룰렛으로 진행되며, 룰렛 풀은 <strong className="text-amber-200">100% 해당 시즌 자국 리그 전체 + 타 4대 리그 상위 4팀</strong> 실제 로스터로만 구성됩니다.
              </div>
              <div>
                • <strong className="text-white">UCL 16강 직행 · 스토리 공명 훈련장 &amp; 커리어 완전 격리:</strong> UCL 진출 5종은 36팀 리그 페이즈 없이 실제 그 해 16강 토너먼트로 직행하며, 개막 시 핵심 육성 선수가 훈련장에 자동 배치되어 <strong className="text-sky-200">주포지션·시너지 2선+</strong>만으로(OVR 85~89 포함) 정상 속도로 ⚡꿈틀·각성이 발동하고 미션 트래커 상단에서 육성·전조·각성 현황을 한눈에 확인할 수 있습니다. 세이브·별 도감·시대 로스터는 일반 드래프트 세이브 · <strong className="text-amber-200">레거시 도전과제 24종 · 일일 글로벌 랭킹 · 2026 뉴스·여론과 완전히 분리</strong>됩니다.
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[10.5px] tabular-nums">
              {STORY_SCENARIOS.map((sc) => (
                <div
                  key={sc.id}
                  className="rounded-lg border border-slate-800 bg-[#0f1622] px-2.5 py-2 space-y-0.5"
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
            className="scroll-mt-2 rounded-xl border border-slate-800 bg-[#0b1018] p-3.5 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-white">
                <Users className="w-4 h-4 text-emerald-400 shrink-0" />
                멀티플레이 공유 리그 (2~4인) &amp; 1대1 대결
              </div>
              <span className="rounded bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300 whitespace-nowrap">
                맞대결 최대 +{MP_H2H_MAX_POINTS.toLocaleString()}점
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-lg border border-slate-800 bg-[#0f1622] p-2.5">
                <div className="font-bold text-white">공유 시즌 · 방장 권위형 · 최신 코어 반영</div>
                <div className="mt-0.5 text-slate-400">
                  균등 순환 룰렛 드래프트 · 대시보드 훈련장 즉시 진입(`N/2` · ⚡꿈틀) · 신규 영입 적응기(리그 3G/UCL 2G) · 이적시장 🔒 NFS 잠금 &amp; 결산 이적생 구단별 스탯 분리(`clubStints`) · 전 경기 맞대결 2배속 고정 · 싱글 세이브와 완전 격리
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0f1622] p-2.5">
                <div className="font-bold text-white">결산 2종 &amp; 1대1 블라인드 (2배속)</div>
                <div className="mt-0.5 text-slate-400">
                  친구 순위(시즌 점수 + 맞대결 최대 {MP_H2H_MAX_POINTS.toLocaleString()}) ·
                  역대 강팀 비교(시즌 점수 단독) · 1대1 블라인드 드래프트([빠른 선발] · 2배속 동기화 · 경기 전/공개·하프타임·연장 템포 &amp; 1:1 밀착 마크) 별도 지원
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface SystemGuideModalProps {
  open?: boolean;
  onClose: () => void;
  initialTab?: GuideTabId;
  onOpenTutorial?: () => void;
}

export function SystemGuideModal({
  open = true,
  onClose,
  initialTab = 'budget',
  onOpenTutorial,
}: SystemGuideModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/85 p-3 sm:p-4"
      onClick={onClose}
    >
      <ModalBodyLock active={open} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="게임 시스템 가이드북"
        onClick={(e) => e.stopPropagation()}
        className="modal-panel flex w-full max-w-4xl max-h-[90dvh] flex-col overflow-hidden rounded-2xl border border-slate-700/90 bg-[#0e141d] shadow-2xl"
      >
        {/* Fixed Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-[#0b1018] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-emerald-400 shrink-0" />
            <h2 className="text-sm sm:text-base font-black text-white truncate">
              시스템 가이드북
            </h2>
            <span className="hidden sm:inline rounded border border-emerald-500/35 bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300 whitespace-nowrap">
              엔진 상수 100% 동기화
            </span>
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
              className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1.5 text-[11px] font-bold text-sky-200 hover:bg-sky-500/20 transition-colors cursor-pointer whitespace-nowrap"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              입문 튜토리얼
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="가이드 닫기"
              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Single Scrollable Body */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-3.5 sm:p-5">
          <SystemGuideContent key={initialTab} initialTab={initialTab} />
        </div>
      </div>
    </div>
  );
}
