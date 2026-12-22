import {
  ArrowRight,
  Calendar,
  Coins,
  GraduationCap,
  Trophy,
  Users,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import {
  evaluateManagerPlayerSynergy,
  MANAGER_TRAITS,
} from '../../data/managerTraits';
import { formatFormationShort } from '../../data/formations';
import {
  AWAKENING_FULL_SYNERGY_MIN_LINES,
  AWAKENING_PACE_MATCHES,
  FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR,
  HOMEGROWN_FOCUSED_DEV_ACCEL_PCT,
} from '../../engine/awakeningEngine';
import { SEASON1_BASE_OPENING_GRANT_M } from '../../engine/budgetEngine';
import { detectWeakSquadPositions } from '../../engine/cashTransferEngine';
import { getBoardTarget, resolveTierProfile } from '../../engine/clubTierEngine';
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
import { formatDecimal1, formatOddsMultiplier, formatOddsPct, formatSignedEuroM, round1 } from '../../utils/numberFormat';
import { CountryFlagSvg } from '../common/CountryFlagSvg';
import { JerseySvg } from '../common/JerseySvg';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { PixelYouthPortraitSvg } from '../common/PixelYouthPortraitSvg';
import { formatManagerTitle } from '../../utils/managerTitle';
import { InfoHelpButton } from '../common/InfoHelpButton';

type KickoffTabId = 'overview' | 'youth' | 'squad';
const KICKOFF_TABS: readonly { id: KickoffTabId; label: string }[] = [
  { id: 'overview', label: '브리핑' },
  { id: 'youth', label: '아카데미 유스' },
  { id: 'squad', label: '스쿼드 · 일정' },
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
  const startCtaRef = useRef<HTMLButtonElement | null>(null);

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
    // Escape never starts the season by itself: it only moves focus to the CTA
    onEscape: () => startCtaRef.current?.focus(),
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

  // only players who joined for this season are "new"; the rest have been in the academy since last year
  const newYouthCount = academyYouth.filter(
    (y) => (y.academyJoinedSeason ?? 1) === seasonNumber,
  ).length;
  const allYouthNew = newYouthCount > 0 && newYouthCount === academyYouth.length;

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
    () => detectWeakSquadPositions(state.starters, state.formation),
    [state.starters, state.formation],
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
  // the list holds the top few plus my club, so a club outside them needs its saved place
  const userListIdx = openingTitleOdds?.entries.findIndex((e) => e.isUser) ?? -1;
  const userExpectedRank =
    userOddsEntry?.oddsRank ?? (userListIdx >= 0 && userListIdx < 5 ? userListIdx + 1 : null);

  const tierProfile = resolveTierProfile(state.clubTier);
  const seasonGoalText = tierProfile
    ? getBoardTarget(tierProfile.id, season.leagueId).label
    : userOddsEntry && userOddsEntry.probabilityPct >= 18
      ? '우승 경쟁'
      : userOddsEntry && userOddsEntry.probabilityPct >= 8
        ? '챔피언스리그 진출 (4위 안)'
        : '상위권 도약';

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
                className="modal-title modal-title--gold text-sm sm:text-base leading-snug"
              >
                {league?.koreanName ?? '유럽 리그'} · 시즌 {seasonNumber} 개막 브리핑
              </h2>
              <p className="mt-0.5 pl-2.5 text-[11px] text-slate-400 leading-snug tabular-nums">
                {state.userClub.name} · {formatManagerTitle(state.manager.name)}
              </p>
            </div>
          </div>

          <span className="hud-chip shrink-0 border-emerald-400/35 bg-emerald-500/[0.10] text-emerald-200 font-display text-[11px] font-black tabular-nums whitespace-nowrap">
            선발 OVR {formatDecimal1(starterAvgOvr)}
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
                className={`relative min-h-10 border-b-2 px-2 py-2.5 text-[11px] sm:text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-emerald-400 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>{t.id === 'youth' && allYouthNew ? '신입 유스' : t.label}</span>
                {t.id === 'youth' && academyYouth.length > 0 && (
                  <span className="ml-1 rounded bg-emerald-500/20 px-1 py-px text-[10px] font-black text-emerald-300 tabular-nums">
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
          data-swipe-body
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
                        {formatFormationShort(state.formation)}
                      </span>
                      <span className="rounded border border-line bg-panel px-1.5 py-px font-semibold text-slate-300">
                        {tacticMeta.shortName}
                      </span>
                      {traitMeta && (
                        <span className="rounded border border-amber-400/35 bg-amber-500/[0.10] px-1.5 py-px font-bold text-amber-200">
                          {traitMeta.name}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      {tierProfile && (
                        <>
                          <strong className="text-white">{tierProfile.label}</strong> ·{' '}
                        </>
                      )}
                      팀 케미 <strong className="text-emerald-300">{chemistry.total}</strong> ·{' '}
                      {tierProfile ? '이사회 목표' : '시즌 목표'}{' '}
                      <strong className="text-amber-200">{seasonGoalText}</strong>
                    </div>
                  </div>
                </div>

                {/* Opening Transfer Budget Breakdown */}
                <div className="rounded-lg border border-emerald-500/30 bg-canvas p-3.5 flex flex-col justify-between gap-2 tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-emerald-300">
                      <Coins className="w-3.5 h-3.5 shrink-0" />
                      개막 이적 자금
                    </span>
                    <span className="font-display text-2xl font-black text-white leading-none">
                      €{totalCashM}M
                    </span>
                  </div>

                  {seasonNumber === 1 ? (
                    <div className="space-y-1 border-t border-line pt-2 text-[11px] text-slate-300">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">개막 지원금</span>
                        <strong className="text-slate-100">{formatSignedEuroM(openingGrantM)}</strong>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">드래프트에서 남긴 돈</span>
                        <strong className="text-emerald-300">{formatSignedEuroM(carryoverM)}</strong>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1 border-t border-line pt-2 text-[11px] text-slate-300">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">지난 시즌에서 이월</span>
                        <strong className="text-emerald-300">€{carryoverM}M</strong>
                      </div>
                      <div className="text-[10px] text-slate-500">
                        시즌 중 리그와 컵 수익이 더해집니다.
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Pre-Season Title Odds TOP 4 & Our Club (0R) */}
              <div className="rounded-lg border border-line bg-canvas p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="hud-title hud-title--gold text-xs sm:text-[13px]">
                    개막 전 우승 배당
                  </h3>
                  {userOddsEntry && (
                    <span className="text-[11px] font-bold text-emerald-300 tabular-nums whitespace-nowrap">
                      내 팀{userExpectedRank ? ` ${userExpectedRank}위` : ''} · {formatOddsMultiplier(userOddsEntry.decimalOdds)} ({formatOddsPct(userOddsEntry.probabilityPct)})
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
                        <span className="text-slate-400">{idx + 1}위</span>
                        {entry.isUser && (
                          <span className="rounded bg-emerald-500/20 px-1 py-px text-[10px] font-black leading-tight text-emerald-200">
                            내 팀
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
                <div className="rounded-lg border border-emerald-500/40 bg-canvas p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <GraduationCap className="w-4 h-4 text-emerald-400 shrink-0" />
                      <h3 className="text-xs sm:text-[13px] font-black text-white truncate">
                        {allYouthNew
                          ? `성골 유스 ${newYouthCount}명 입단 (우리 아카데미 출신)`
                          : newYouthCount > 0
                            ? `아카데미 유스 ${academyYouth.length}명 · 새로 입단 ${newYouthCount}명`
                            : `아카데미 유스 ${academyYouth.length}명`}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('youth')}
                      className="inline-flex min-h-9 items-center gap-1 rounded-md border border-emerald-400/45 bg-emerald-500/[0.14] px-3 py-1 text-[11px] font-extrabold text-emerald-200 hover:bg-emerald-500/[0.22] whitespace-nowrap cursor-pointer"
                    >
                      자세히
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
                          <div className="shrink-0 overflow-hidden rounded border border-line-strong bg-canvas p-0.5">
                            <PixelYouthPortraitSvg
                              playerId={y.id}
                              player={y}
                              nationalityCode={y.nationalityCode}
                              position={y.position}
                              clubPrimaryColor={clubPrimaryColor}
                              clubSecondaryColor={clubSecondaryColor}
                              size={56}
                              className="rounded-[2px]"
                            />
                          </div>
                          <div className="min-w-0 flex-1 tabular-nums">
                            <div className="flex flex-wrap items-center gap-1">
                              <span
                                className={`rounded border px-1 py-px text-[10px] font-black leading-tight whitespace-nowrap ${POS_BADGE_CLASS[y.position]}`}
                              >
                                {posText}
                              </span>
                              <span className="text-[10px] text-slate-400 whitespace-nowrap">
                                {getPlayerAge(y)}세
                              </span>
                              {mgrMatch && (
                                <span className="rounded border border-amber-400/40 bg-amber-500/[0.14] px-1 py-px text-[10px] font-black leading-tight text-amber-200 whitespace-nowrap">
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
                      <strong className="text-emerald-300">스카우트 한마디</strong>{' '}
                      {topYouth.name} ({topYouth.mainPositions[0] ?? topYouth.position}): &ldquo;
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
                  <div className="flex items-center gap-1.5">
                    <h3 className="hud-title text-xs sm:text-[13px]">성골 유스 특전</h3>
                    <InfoHelpButton
                      title="성골 유스 특전"
                      align="left"
                      items={[
                        '영입 선수가 겪는 3경기 적응기가 없습니다.',
                        '1군에서 경험치 6.5를 채울 때마다 OVR +1(한 시즌 최대 +4). 각성과는 따로 셉니다.',
                        `훈련장에서 ${HOMEGROWN_FOCUSED_DEV_ACCEL_PCT}% 빠릅니다. 제자리 선발로 시너지 ${AWAKENING_FULL_SYNERGY_MIN_LINES}선 이상, OVR ${FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR} 이하, 감독 궁합을 다 맞추면 ⚡꿈틀까지 ${AWAKENING_PACE_MATCHES.homegrownFull}경기, 둘이면 ${AWAKENING_PACE_MATCHES.homegrownPair}경기쯤입니다.`,
                        'OVR 84까지는 유지비와 재계약이 무료, 85부터는 절반입니다.',
                        '성골 선은 아카데미 동기, 같은 감독 궁합, 29세 이상 · OVR 86 이상 선배 중 하나만 맞아도 이어집니다.',
                        '잠재력은 추정치입니다. 1군에서 5경기, 12경기를 채우면 범위가 좁아집니다.',
                        `아카데미에 남겨도 ${winterRound}R과 오프시즌에 자랍니다. 드물게 한 번에 +3~+6이 오릅니다.`,
                      ]}
                    />
                  </div>
                  <span className="text-[11px] font-bold text-emerald-300 whitespace-nowrap">
                    콜업은 언제든 무료
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  {[
                    { k: 'adapt', label: '적응기 없음', sub: '바로 제 실력', tone: 'text-emerald-300' },
                    { k: 'train', label: '훈련 30% 빠름', sub: '각성까지', tone: 'text-sky-300' },
                    { k: 'wage', label: '유지비 무료', sub: 'OVR 84까지', tone: 'text-amber-300' },
                    { k: 'bond', label: '성골 선', sub: '유스끼리 시너지', tone: 'text-slate-100' },
                  ].map((perk) => (
                    <div
                      key={perk.k}
                      className="flex min-w-0 items-baseline justify-between gap-1.5 rounded-md bg-panel px-2.5 py-1.5"
                    >
                      <span className={`font-black ${perk.tone}`}>{perk.label}</span>
                      <span className="text-[10px] font-bold text-slate-400 whitespace-nowrap">{perk.sub}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* 3 Scouting Cards with Crisp Pixel Portraits */}
              {academyYouth.length === 0 ? (
                <div className="empty-state">
                  아카데미에 대기 중인 선수 없음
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
                            <div className="shrink-0 overflow-hidden rounded-md border border-line-strong bg-canvas p-0.5">
                              <PixelYouthPortraitSvg
                                playerId={youth.id}
                                player={youth}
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
                                  className={`rounded border px-1.5 py-px text-[10px] font-black leading-tight whitespace-nowrap ${POS_BADGE_CLASS[youth.position]}`}
                                >
                                  {posText}
                                </span>
                                <CountryFlagSvg
                                  code={youth.nationalityCode}
                                  nationality={youth.nationality}
                                  size="xs"
                                />
                                {mgrMatch && (
                                  <span className="rounded border border-amber-400/45 bg-amber-500/[0.14] px-1.5 py-px text-[10px] font-black leading-tight text-amber-200 whitespace-nowrap">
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
                            <div className="mt-0.5 text-[10px] font-bold text-slate-500">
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
                              className="rounded bg-panel px-1 py-1"
                            >
                              <div className="text-[10px] font-bold text-slate-500">
                                {st.label}
                              </div>
                              <div className="text-[11px] font-black text-slate-100">
                                {st.val}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="rounded bg-panel px-2.5 py-1.5 text-[11px] text-slate-300 leading-snug">
                        &ldquo;
                        {youth.academyReportLine ??
                          '유스 팀에서 올라온 기대주입니다.'}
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
                    스쿼드 전력 (선발 {starters.length} · 벤치 {bench.length})
                  </h3>
                  <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                    선발 OVR {formatDecimal1(starterAvgOvr)} · 벤치 OVR {formatDecimal1(benchAvgOvr)}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center tabular-nums">
                  {[
                    { label: '공격 (ATT)', value: formatDecimal1(ratings.effectiveAtt), tone: 'text-rose-200' },
                    { label: '중원 (MID)', value: formatDecimal1(ratings.effectiveMid), tone: 'text-emerald-200' },
                    { label: '수비 (DEF)', value: formatDecimal1(ratings.effectiveDef), tone: 'text-sky-200' },
                    { label: '팀 케미', value: `${chemistry.total} (${totalChemLines}선)`, tone: 'text-amber-200' },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="min-w-0 overflow-hidden rounded-md bg-panel px-2.5 py-2"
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
                  <div className="rounded-md bg-panel p-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[10px] text-slate-400">에이스</div>
                        <div className="font-black text-white truncate">
                          {topAce ? `${topAce.name} (${topAce.mainPositions[0] ?? topAce.position})` : '-'}
                        </div>
                      </div>
                    </div>
                    {topAce && (
                      <span className="font-display text-lg font-black text-amber-200 tabular-nums shrink-0">
                        {topAce.ovr}
                      </span>
                    )}
                  </div>

                  <div className="rounded-md bg-panel p-2.5 flex items-center gap-2">
                    <Users className="w-4 h-4 text-sky-300 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[10px] text-slate-400">약한 자리</div>
                      <div className="font-bold text-slate-200">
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
                    시즌 {seasonNumber} 일정
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                  <div className="rounded-md bg-panel p-2.5 space-y-1">
                    <div className="font-mono text-[10px] font-bold text-emerald-300">
                      시즌 내내
                    </div>
                    <div className="font-black text-white">FA 영입 · 유스 콜업</div>
                    <p className="text-[11px] text-slate-400 leading-snug">
                      FA는 한 시즌 2명까지, 유스는 언제든 무료로 올립니다.
                    </p>
                  </div>

                  <div className="rounded-md bg-panel p-2.5 space-y-1">
                    <div className="font-mono text-[10px] font-bold text-amber-300">
                      {winterRound}R
                    </div>
                    <div className="font-black text-white">중간결산 · 겨울 이적시장</div>
                    <p className="text-[11px] text-slate-400 leading-snug">
                      시즌 중 이적시장은 이때 한 번 열립니다. 수석코치도 이때 뽑습니다.
                    </p>
                  </div>

                  <div className="rounded-md bg-panel p-2.5 space-y-1">
                    <div className="font-mono text-[10px] font-bold text-sky-300">
                      {season.totalRounds}R
                    </div>
                    <div className="font-black text-white">리그 결산 · 챔피언스리그</div>
                    <p className="text-[11px] text-slate-400 leading-snug">
                      4위 안에 들면 곧바로 36팀 챔피언스리그로 갑니다.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Fixed Broadcast Footer CTA */}
        <div className="modal-footer flex items-center justify-end gap-2 shrink-0 sm:px-5">
          <button
            ref={startCtaRef}
            type="button"
            data-sfx="confirm"
            onClick={onStartSeason}
            className="btn-primary min-h-10 px-5 text-xs sm:text-sm font-black whitespace-nowrap shrink-0"
          >
            시즌 시작
          </button>
        </div>
      </div>
    </div>
  );
}
