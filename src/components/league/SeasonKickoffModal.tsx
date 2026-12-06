import {
  ArrowRight,
  Calendar,
  Coins,
  GraduationCap,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import {
  evaluateManagerPlayerSynergy,
  MANAGER_TRAITS,
} from '../../data/managerTraits';
import { SEASON1_BASE_OPENING_GRANT_M } from '../../engine/budgetEngine';
import { detectWeakSquadPositions } from '../../engine/cashTransferEngine';
import { getLeagueById } from '../../engine/dataLoader';
import { getPlayerAge } from '../../engine/dynastyAgingEngine';
import { ensureSeasonOddsHistories } from '../../engine/oddsEngine';
import { TACTICS } from '../../engine/tacticEngine';
import {
  formatYouthAllPositions,
  getYouthScoutReport,
} from '../../engine/youthAcademyEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useTabSwipeAndKeys } from '../../hooks/useTabSwipeAndKeys';
import type {
  ChemistryResult,
  GameState,
  TeamRatings,
} from '../../types/game';
import type { Player, Position } from '../../types/player';
import {
  formatDecimal1,
  formatOddsMultiplier,
  formatOddsPct,
  round1,
} from '../../utils/numberFormat';
import { CountryFlagSvg } from '../common/CountryFlagSvg';
import { JerseySvg } from '../common/JerseySvg';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { PixelYouthPortraitSvg } from '../common/PixelYouthPortraitSvg';

type KickoffTabId = 'overview' | 'youth' | 'squad';
const KICKOFF_TABS: readonly { id: KickoffTabId; label: string }[] = [
  { id: 'overview', label: '1. 개막 브리핑' },
  { id: 'youth', label: '2. 신입 성골 유스' },
  { id: 'squad', label: '3. 스쿼드 · 로드맵' },
];
const TAB_IDS: readonly KickoffTabId[] = ['overview', 'youth', 'squad'];

const POS_BADGE_CLASS: Record<Position, string> = {
  FW: 'border-rose-400/40 bg-rose-500/12 text-rose-200',
  MF: 'border-emerald-400/40 bg-emerald-500/12 text-emerald-200',
  DF: 'border-sky-400/40 bg-sky-500/12 text-sky-200',
  GK: 'border-amber-400/40 bg-amber-500/12 text-amber-200',
};

export interface SeasonKickoffModalProps {
  state: GameState;
  chemistry: ChemistryResult;
  ratings: TeamRatings;
  onStartSeason: () => void;
}

export function SeasonKickoffModal({
  state,
  chemistry,
  ratings,
  onStartSeason,
}: SeasonKickoffModalProps) {
  useBodyScrollLock(true);
  const [activeTab, setActiveTab] = useState<KickoffTabId>('overview');
  const panelRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const swipeHandlers = useTabSwipeAndKeys({
    tabs: TAB_IDS,
    activeTab,
    onChangeTab: (next) => {
      setActiveTab(next);
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
    },
    isModal: true,
    containerRef: panelRef,
    scrollContainerRef: scrollRef,
    onEscape: onStartSeason,
  });

  const season = state.season;
  const league = season ? getLeagueById(season.leagueId) : null;
  const seasonNumber = season?.seasonNumber ?? 1;
  const winterRound = season?.transferWindows?.[0] ?? (season?.totalRounds === 34 ? 17 : 19);

  const starters = useMemo(
    () => state.starters.filter((p): p is Player => p !== null),
    [state.starters],
  );
  const bench = useMemo(
    () => state.bench.filter((p): p is Player => p !== null),
    [state.bench],
  );
  const academyYouth = useMemo(
    () => season?.academyYouth ?? [],
    [season?.academyYouth],
  );

  const starterAvgOvr = useMemo(() => {
    if (starters.length === 0) return 0;
    return round1(starters.reduce((sum, p) => sum + p.ovr, 0) / starters.length);
  }, [starters]);

  const benchAvgOvr = useMemo(() => {
    if (bench.length === 0) return 0;
    return round1(bench.reduce((sum, p) => sum + p.ovr, 0) / bench.length);
  }, [bench]);

  const topAce = useMemo(() => {
    return [...starters].sort((a, b) => b.ovr - a.ovr)[0] ?? null;
  }, [starters]);

  const topYouth = useMemo(() => {
    return [...academyYouth].sort(
      (a, b) =>
        getYouthScoutReport(b).estimatedCenter -
          getYouthScoutReport(a).estimatedCenter || b.ovr - a.ovr,
    )[0] ?? null;
  }, [academyYouth]);

  const weakAnalysis = useMemo(
    () => detectWeakSquadPositions(state.starters, state.bench),
    [state.starters, state.bench],
  );

  const openingTitleOdds = useMemo(() => {
    if (!season) return null;
    const { titleOddsHistory } = ensureSeasonOddsHistories({
      season,
      userStarters: state.starters,
      userBench: state.bench,
    });
    return titleOddsHistory[0] ?? null;
  }, [season, state.starters, state.bench]);

  if (!season) return null;

  const userOddsEntry = openingTitleOdds?.entries.find((e) => e.isUser) ?? null;
  const top4Odds = (openingTitleOdds?.entries ?? []).slice(0, 4);
  const userExpectedRank = openingTitleOdds
    ? Math.max(
        1,
        openingTitleOdds.entries.findIndex((e) => e.isUser) + 1 ||
          openingTitleOdds.entries.length + 1,
      )
    : 5;

  const seasonGoalText =
    userOddsEntry && userOddsEntry.probabilityPct >= 18
      ? '리그 우승 경쟁 · 트레블 도전'
      : userOddsEntry && userOddsEntry.probabilityPct >= 8
        ? 'TOP 4 챔피언스리그 진출권 확보'
        : '상위권 도약 · 다크호스 돌풍';

  const budgetState = season.budgetState;
  const totalCashM = budgetState?.transferCashM ?? 0;
  const openingGrantM =
    seasonNumber === 1
      ? (budgetState?.openingGrantM ?? SEASON1_BASE_OPENING_GRANT_M)
      : 0;
  const carryoverM =
    seasonNumber === 1
      ? (budgetState?.draftBudgetCarryover ?? season.draftBudgetCarryover ?? 0)
      : totalCashM;

  const traitMeta = state.manager.traitId
    ? MANAGER_TRAITS[state.manager.traitId]
    : null;
  const tacticMeta = TACTICS[season.defaultTactic] ?? TACTICS.balanced;
  const totalChemLines =
    chemistry.breakdown.totalLines ??
    chemistry.breakdown.club +
      (chemistry.breakdown.homegrown ?? 0) +
      chemistry.breakdown.nation +
      chemistry.breakdown.tacticStyle +
      chemistry.breakdown.roleBalance;

  const clubPrimaryColor = state.userClub.primaryColor || '#10b981';
  const clubSecondaryColor = state.userClub.secondaryColor || '#f8fafc';

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[86] flex items-center justify-center p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="season-kickoff-modal-title"
    >
      <div
        ref={panelRef}
        {...swipeHandlers}
        className="modal-panel modal-panel--gold flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden break-keep"
      >
        {/* Broadcast Header */}
        <div className="modal-header sm:px-5 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <JerseySvg
              primaryColor={clubPrimaryColor}
              secondaryColor={clubSecondaryColor}
              pattern={state.userClub.pattern}
              label={state.userClub.shortName}
              size={38}
            />
            <div className="min-w-0">
              <h2
                id="season-kickoff-modal-title"
                className="modal-title modal-title--gold text-sm sm:text-base truncate"
              >
                {league?.koreanName ?? '유럽 리그'} · 시즌 {seasonNumber} 개막 브리핑
              </h2>
              <p className="mt-0.5 pl-2.5 text-[11px] text-slate-400 truncate tabular-nums">
                {state.userClub.name} · {state.manager.name} 감독 · 개막 전 최종 점검
              </p>
            </div>
          </div>

          <span className="hud-chip shrink-0 border-emerald-400/35 bg-emerald-500/[0.10] text-emerald-200 font-display text-[11px] font-black tabular-nums whitespace-nowrap">
            OVR {formatDecimal1(starterAvgOvr)}
          </span>
        </div>

        {/* 3-Tab Segment Strip */}
        <div
          role="tablist"
          aria-label="시즌 개막 브리핑 탭"
          className="grid shrink-0 grid-cols-3 border-b border-line bg-canvas/85 px-2 sm:px-4"
        >
          {KICKOFF_TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveTab(t.id);
                  if (scrollRef.current) scrollRef.current.scrollTop = 0;
                }}
                className={`relative border-b-2 px-2 py-2.5 text-[11px] sm:text-xs font-extrabold transition-colors whitespace-nowrap truncate cursor-pointer ${
                  active
                    ? 'border-emerald-400 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>{t.label}</span>
                {t.id === 'youth' && academyYouth.length > 0 && (
                  <span className="ml-1 rounded bg-emerald-500/20 px-1 py-px text-[9.5px] font-black text-emerald-300 tabular-nums">
                    {academyYouth.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Scrollable Tab Body */}
        <div
          ref={scrollRef}
          className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-3.5 sm:p-5 space-y-4"
        >
          {/* ═══════════ TAB 1: 개막 브리핑 (구단 · 예산 · 배당 + 신입 유스 하이라이트) ═══════════ */}
          {activeTab === 'overview' && (
            <div className="space-y-4">
              {/* Club & Manager Broadcast Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-[1.2fr_1fr] gap-3">
                <div className="rounded-lg border border-line bg-canvas p-3.5 flex items-center gap-3">
                  <div className="shrink-0 overflow-hidden rounded-md border border-line-strong bg-panel p-1">
                    <PixelManagerAvatar
                      avatar={state.manager.avatar}
                      clubPrimaryColor={clubPrimaryColor}
                      clubSecondaryColor={clubSecondaryColor}
                      size={52}
                    />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="text-sm font-black text-white truncate">
                      {state.userClub.name}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300 tabular-nums">
                      <span className="rounded border border-line-strong bg-panel px-1.5 py-px font-bold">
                        {state.formation}
                      </span>
                      <span className="rounded border border-line bg-panel px-1.5 py-px font-semibold text-slate-300">
                        {tacticMeta.name}
                      </span>
                      {traitMeta && (
                        <span className="rounded border border-amber-400/35 bg-amber-500/[0.10] px-1.5 py-px font-bold text-amber-200">
                          ★ {traitMeta.name}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      선발 평균 <strong className="text-white">{formatDecimal1(starterAvgOvr)}</strong> · 팀 케미{' '}
                      <strong className="text-emerald-300">{chemistry.total}</strong> · 시즌 목표{' '}
                      <strong className="text-amber-200">{seasonGoalText}</strong>
                    </div>
                  </div>
                </div>

                {/* Opening Transfer Budget Breakdown */}
                <div className="rounded-lg border border-emerald-500/30 bg-canvas p-3.5 flex flex-col justify-between gap-2 tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-emerald-300">
                      <Coins className="w-3.5 h-3.5 shrink-0" />
                      개막 이적 예산
                    </span>
                    <span className="font-display text-2xl font-black text-white leading-none">
                      €{totalCashM}M
                    </span>
                  </div>

                  {seasonNumber === 1 ? (
                    <div className="space-y-1 border-t border-line pt-2 text-[11px] text-slate-300">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">개막 기본 지원금</span>
                        <strong className="text-slate-100">+€{openingGrantM}M</strong>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">드래프트 잔여 예산 이월</span>
                        <strong className="text-emerald-300">+€{carryoverM}M</strong>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1 border-t border-line pt-2 text-[11px] text-slate-300">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">전 시즌 결산 · 이월 잔액</span>
                        <strong className="text-emerald-300">€{carryoverM}M</strong>
                      </div>
                      <div className="text-[10px] text-slate-500">
                        리그·컵 경기 수익이 시즌 중 자동 누적됩니다.
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Pre-Season Title Odds TOP 4 & Our Club (0R) */}
              <div className="rounded-lg border border-line bg-canvas p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="hud-title hud-title--gold text-xs sm:text-[13px]">
                    개막 전 리그 우승 배당 (0R)
                  </h3>
                  {userOddsEntry && (
                    <span className="text-[11px] font-bold text-emerald-300 tabular-nums whitespace-nowrap">
                      우리 구단 예상 {userExpectedRank}순위 · {formatOddsMultiplier(userOddsEntry.decimalOdds)} ({formatOddsPct(userOddsEntry.probabilityPct)})
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 tabular-nums">
                  {top4Odds.map((entry, idx) => (
                    <div
                      key={entry.teamId}
                      className={`min-w-0 overflow-hidden rounded-md border p-2.5 ${
                        entry.isUser
                          ? 'border-emerald-400/55 bg-emerald-500/[0.09]'
                          : 'border-line bg-panel'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
                        <span className="text-slate-400">#{idx + 1}</span>
                        {entry.isUser && (
                          <span className="rounded bg-emerald-500/20 px-1 py-px text-[8.5px] font-black text-emerald-200">
                            MY
                          </span>
                        )}
                      </div>
                      <div className="mt-1 truncate text-xs font-black text-white">
                        {entry.isUser ? state.userClub.name : entry.teamName}
                      </div>
                      <div className="mt-1.5 flex items-baseline justify-between gap-1">
                        <span className="font-display text-base font-black text-amber-200">
                          {formatOddsMultiplier(entry.decimalOdds)}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-400">
                          {formatOddsPct(entry.probabilityPct)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bottom Highlight Strip: New Homegrown Academy Youth (3 Prospects with Pixel Portraits) */}
              {academyYouth.length > 0 && (
                <div className="rounded-lg border border-emerald-500/40 bg-gradient-to-r from-emerald-950/35 via-canvas to-canvas p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <GraduationCap className="w-4 h-4 text-emerald-400 shrink-0" />
                      <h3 className="text-xs sm:text-[13px] font-black text-white truncate">
                        신입 성골 유스 {academyYouth.length}명 아카데미 입단 완료
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('youth')}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-400/45 bg-emerald-500/[0.14] px-2.5 py-1 text-[11px] font-extrabold text-emerald-200 hover:bg-emerald-500/[0.22] whitespace-nowrap cursor-pointer"
                    >
                      유스 자세히 보기
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {academyYouth.map((y) => {
                      const posText = [
                        ...(y.mainPositions ?? []),
                        ...(y.secondaryPositions ?? []),
                      ]
                        .filter((v, idx, arr) => arr.indexOf(v) === idx)
                        .join(' · ') || y.position;
                      const mgrMatch = evaluateManagerPlayerSynergy(
                        y,
                        state.manager.traitId,
                      ).isMatch;
                      return (
                        <button
                          key={y.id}
                          type="button"
                          onClick={() => setActiveTab('youth')}
                          className="flex items-center gap-2.5 rounded-md border border-line bg-panel/90 p-2 text-left hover:border-emerald-400/45 transition-colors cursor-pointer min-w-0"
                        >
                          <div className="shrink-0 overflow-hidden rounded border border-line-strong bg-[#070d18] p-0.5">
                            <PixelYouthPortraitSvg
                              playerId={y.id}
                              nationalityCode={y.nationalityCode}
                              position={y.position}
                              clubPrimaryColor={clubPrimaryColor}
                              clubSecondaryColor={clubSecondaryColor}
                              size={48}
                              className="rounded-[2px]"
                            />
                          </div>
                          <div className="min-w-0 flex-1 tabular-nums">
                            <div className="flex flex-wrap items-center gap-1">
                              <span
                                className={`rounded border px-1 py-px text-[8.5px] font-black whitespace-nowrap ${POS_BADGE_CLASS[y.position]}`}
                              >
                                {posText}
                              </span>
                              <span className="text-[10px] text-slate-400 whitespace-nowrap">
                                {getPlayerAge(y)}세
                              </span>
                              {mgrMatch && (
                                <span className="rounded border border-amber-400/40 bg-amber-500/[0.14] px-1 py-px text-[8.5px] font-black text-amber-200 whitespace-nowrap">
                                  ★ 감독 궁합
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 truncate text-xs font-black text-white">
                              {y.name}
                            </div>
                            <div className="text-[10px] font-bold text-emerald-300 tabular-nums">
                              OVR {y.ovr} · {getYouthScoutReport(y).starsText}{' '}
                              <span className="text-slate-300">
                                {getYouthScoutReport(y).rangeShortLabel}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {topYouth && (
                    <div className="text-[11px] text-slate-300 border-t border-line/70 pt-2 leading-snug">
                      <strong className="text-emerald-300">주목 유망주 스카우팅:</strong>{' '}
                      {topYouth.name} ({topYouth.mainPositions[0] ?? topYouth.position}) — &ldquo;
                      {getYouthScoutReport(topYouth).comment}
                      &rdquo;
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ═══════════ TAB 2: 신입 성골 유스 입단 리포트 (전용 강조 탭) ═══════════ */}
          {activeTab === 'youth' && (
            <div className="space-y-3.5">
              {/* 4 Core Homegrown Perks Banner */}
              <div className="rounded-lg border border-emerald-500/35 bg-canvas p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="hud-title text-xs sm:text-[13px]">
                    성골 유스 아카데미 4대 핵심 특전
                  </h3>
                  <span className="text-[10.5px] font-bold text-emerald-300 whitespace-nowrap">
                    초기 OVR 74~80 · 언제든 €0 무료 콜업
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-md border border-line bg-panel p-2.5">
                    <div className="font-black text-emerald-300">① 즉시 적응 (0경기)</div>
                    <p className="mt-0.5 text-[10.5px] text-slate-400 leading-snug">
                      외부 영입 3경기 적응기 페널티가 완전 면제되며, 1군 실전 5.5 EXP마다 각성과 별개로 OVR +1이 확정 상승합니다(시즌 최대 +4).
                    </p>
                  </div>
                  <div className="rounded-md border border-line bg-panel p-2.5">
                    <div className="font-black text-sky-300">② 훈련 +30% · 빠른 포텐 각성</div>
                    <p className="mt-0.5 text-[10.5px] text-slate-400 leading-snug">
                      훈련장 집중 육성 속도가 일반 대비 +30% 가속되어 3박자 충족 시 약 16~21경기(2박자 약 34~45경기) 만에 ⚡꿈틀 → 영구 각성에 도달합니다.
                    </p>
                  </div>
                  <div className="rounded-md border border-line bg-panel p-2.5">
                    <div className="font-black text-amber-300">③ 유지비 · 재계약 면제 (OVR 84↓ 무료 · 85+ 성골 50% 우대)</div>
                    <p className="mt-0.5 text-[10.5px] text-slate-400 leading-snug">
                      OVR 84 이하 유망주 시절에는 유지비·재계약 완전 면제(€0), OVR 85+ 월드클래스 도약 후에도 성골 50% 우대 할인이 적용됩니다.
                    </p>
                  </div>
                  <div className="rounded-md border border-slate-200/30 bg-panel p-2.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-black text-slate-100">④ 성골 유대 (백금선)</span>
                      <span className="inline-flex items-center gap-1 rounded border border-slate-200/35 bg-canvas px-1.5 py-px text-[9px] font-black text-slate-100 whitespace-nowrap">
                        <span className="h-[2px] w-3 rounded-full bg-[#F1F5F9]" />
                        구단급
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10.5px] text-slate-400 leading-snug">
                      아카데미 동기 · 감독 궁합(★) 동조 · 베테랑 멘토(29세+ &amp; OVR 86+) 중 1개 충족 시 백금선 연결(국적·스타일 중첩).
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2 rounded-md border border-amber-400/25 bg-amber-500/[0.06] px-2.5 py-2 text-[11px] text-amber-100/95 leading-snug">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                  <span>
                    <strong>운용 팁:</strong> 진짜 잠재력은 비공개이며 1군 실전 출전(0→5→12경기)이 쌓일수록 스카우트 추정 범위가 정밀해집니다. 잔류시켜도 반환점({winterRound}R)·오프시즌 자체 성장 및 <strong>초신성 급부상(+3~+6 OVR)</strong>이 발동합니다.
                  </span>
                </div>
              </div>

              {/* 3 Scouting Cards with Crisp Pixel Portraits */}
              {academyYouth.length === 0 ? (
                <div className="empty-state rounded-lg border border-line bg-canvas py-8 text-xs">
                  현재 대기 중인 아카데미 유망주가 없습니다.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {academyYouth.map((youth) => {
                    const posText = formatYouthAllPositions(youth);
                    const scout = getYouthScoutReport(youth);
                    const mgrMatch = evaluateManagerPlayerSynergy(
                      youth,
                      state.manager.traitId,
                    ).isMatch;
                    return (
                    <article
                      key={youth.id}
                      className="rounded-lg border border-line bg-canvas p-3 flex flex-col justify-between gap-2.5"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="shrink-0 overflow-hidden rounded-md border border-line-strong bg-[#070d18] p-0.5">
                              <PixelYouthPortraitSvg
                                playerId={youth.id}
                                nationalityCode={youth.nationalityCode}
                                position={youth.position}
                                clubPrimaryColor={clubPrimaryColor}
                                clubSecondaryColor={clubSecondaryColor}
                                size={56}
                                className="rounded-[3px]"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1">
                                <span
                                  className={`rounded border px-1.5 py-px text-[9px] font-black whitespace-nowrap ${POS_BADGE_CLASS[youth.position]}`}
                                >
                                  {posText}
                                </span>
                                <CountryFlagSvg
                                  code={youth.nationalityCode}
                                  nationality={youth.nationality}
                                  size="xs"
                                />
                                {mgrMatch && (
                                  <span className="rounded border border-amber-400/45 bg-amber-500/[0.14] px-1.5 py-px text-[9px] font-black text-amber-200 whitespace-nowrap">
                                    ★ 감독 궁합
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 text-sm font-black text-white truncate">
                                {youth.name}
                              </div>
                              <div className="text-[10px] text-slate-400 tabular-nums">
                                {getPlayerAge(youth)}세 ·{' '}
                                <span className="text-amber-300 font-bold">
                                  {scout.starsText}
                                </span>{' '}
                                · {scout.badgeText}
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0 tabular-nums">
                            <div className="font-display text-2xl font-black text-white leading-none">
                              {youth.ovr}
                            </div>
                            <div className="mt-0.5 text-[9px] font-bold text-slate-500">
                              OVR
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-4 gap-1 text-center tabular-nums">
                          {[
                            { label: 'ATT', val: youth.att },
                            { label: 'MID', val: youth.mid },
                            { label: 'DEF', val: youth.def },
                            { label: 'STA', val: youth.stamina },
                          ].map((st) => (
                            <div
                              key={st.label}
                              className="rounded border border-line bg-panel px-1 py-1"
                            >
                              <div className="text-[8.5px] font-bold text-slate-500">
                                {st.label}
                              </div>
                              <div className="text-[11px] font-black text-slate-100">
                                {st.val}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="rounded border border-line/70 border-l-2 border-l-emerald-500/60 bg-panel px-2.5 py-1.5 text-[10.5px] text-slate-300 leading-snug">
                        &ldquo;
                        {youth.academyReportLine ??
                          '구단 유스 시스템을 거친 차세대 성골 유망주입니다.'}
                        &rdquo;
                      </div>
                    </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ═══════════ TAB 3: 스쿼드 전력 진단 & 시즌 로드맵 ═══════════ */}
          {activeTab === 'squad' && (
            <div className="space-y-4">
              {/* Line Balance & Chemistry Diagnostics */}
              <div className="rounded-lg border border-line bg-canvas p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="hud-title text-xs sm:text-[13px]">
                    스쿼드 전력 진단 ({starters.length}선발 + {bench.length}벤치)
                  </h3>
                  <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                    선발 {formatDecimal1(starterAvgOvr)} · 벤치 {formatDecimal1(benchAvgOvr)}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center tabular-nums">
                  {[
                    { label: '공격 (ATT)', value: formatDecimal1(ratings.effectiveAtt), tone: 'text-rose-200' },
                    { label: '미드 (MID)', value: formatDecimal1(ratings.effectiveMid), tone: 'text-emerald-200' },
                    { label: '수비 (DEF)', value: formatDecimal1(ratings.effectiveDef), tone: 'text-sky-200' },
                    { label: '팀 케미', value: `${chemistry.total} (${totalChemLines}선)`, tone: 'text-amber-200' },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="min-w-0 overflow-hidden rounded-md border border-line bg-panel px-2.5 py-2"
                    >
                      <div className="truncate text-[10px] font-bold text-slate-400">
                        {item.label}
                      </div>
                      <div className={`mt-1 truncate font-display text-lg font-black ${item.tone}`}>
                        {item.value}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="rounded-md border border-line bg-panel p-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[10px] text-slate-400">핵심 에이스</div>
                        <div className="font-black text-white truncate">
                          {topAce ? `${topAce.name} (${topAce.mainPositions[0] ?? topAce.position})` : '—'}
                        </div>
                      </div>
                    </div>
                    {topAce && (
                      <span className="font-display text-lg font-black text-amber-200 tabular-nums shrink-0">
                        {topAce.ovr}
                      </span>
                    )}
                  </div>

                  <div className="rounded-md border border-line bg-panel p-2.5 flex items-center gap-2">
                    <Users className="w-4 h-4 text-sky-300 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[10px] text-slate-400">보강 권장 라인</div>
                      <div className="font-bold text-slate-200 truncate">
                        {weakAnalysis.summary}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3-Step Season Roadmap Timeline */}
              <div className="rounded-lg border border-line bg-canvas p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-emerald-400 shrink-0" />
                  <h3 className="text-xs sm:text-[13px] font-black text-white">
                    시즌 {seasonNumber} 핵심 로드맵
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                  <div className="rounded-md border border-emerald-500/30 bg-panel p-2.5 space-y-1">
                    <div className="font-mono text-[10px] font-bold text-emerald-300">
                      STEP 01 · 상시 운영
                    </div>
                    <div className="font-black text-white">상시 FA · 유스 €0 콜업</div>
                    <p className="text-[10.5px] text-slate-400 leading-snug">
                      시즌 중 언제든 자유계약(FA) 최대 2명 영입과 성골 유스 €0 무료 콜업이 가능합니다.
                    </p>
                  </div>

                  <div className="rounded-md border border-amber-500/30 bg-panel p-2.5 space-y-1">
                    <div className="font-mono text-[10px] font-bold text-amber-300">
                      STEP 02 · {winterRound}R 반환점
                    </div>
                    <div className="font-black text-white">전반기 중간점검 & 겨울 시장</div>
                    <p className="text-[10.5px] text-slate-400 leading-snug">
                      전반기 성적·배당 추이·아카데미 성장 리포트 확인 후 겨울 1회 집중 이적시장과 수석 코치 영입을 진행합니다.
                    </p>
                  </div>

                  <div className="rounded-md border border-sky-500/30 bg-panel p-2.5 space-y-1">
                    <div className="font-mono text-[10px] font-bold text-sky-300">
                      STEP 03 · {season.totalRounds}R 결산
                    </div>
                    <div className="font-black text-white">리그 결산 & UCL 본선</div>
                    <p className="text-[10.5px] text-slate-400 leading-snug">
                      TOP 4 달성 시 별도 시장 대기 없이 곧바로 36팀 UEFA 챔피언스리그 본선에 직행합니다.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Fixed Broadcast Footer CTA */}
        <div className="modal-footer flex items-center justify-between gap-2 shrink-0 sm:px-5">
          <div className="inline-flex items-center gap-1.5 text-[10.5px] text-slate-400 truncate">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate">
              좌/우 스와이프 · 화살표 키로 브리핑 탭 전환
            </span>
          </div>
          <button
            type="button"
            onClick={onStartSeason}
            className="btn-primary min-h-10 px-5 text-xs sm:text-sm font-black whitespace-nowrap shrink-0"
          >
            시즌 개막하기
          </button>
        </div>
      </div>
    </div>
  );
}
