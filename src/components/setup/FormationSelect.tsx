import { ArrowRight, Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { FORMATION_LIST, FORMATIONS } from '../../data/formations';
import { MANAGER_TRAITS } from '../../data/managerTraits';
import { isTierRankingEligible } from '../../engine/clubTierEngine';
import { LEAGUES } from '../../engine/dataLoader';
import { isFullFiveLeagueDraftPool } from '../../engine/legacyEngine';
import { TACTIC_LIST } from '../../engine/tacticEngine';
import { useSwipeAndArrowKeys } from '../../hooks/useTabSwipeAndKeys';
import { useGame } from '../../store/GameContext';
import type { LeagueId } from '../../types/league';
import { ActiveProfileChip } from '../common/ActiveProfileChip';
import { InfoHelpButton } from '../common/InfoHelpButton';
import { ClubTierPicker } from './ClubTierPicker';

const LEAGUE_POOL_OPTIONS: { id: LeagueId; label: string; clubsCount: number }[] =
  LEAGUES.map((l) => ({
    id: l.id,
    label: `${l.koreanName} (${l.name === 'Premier League' ? 'EPL' : l.name})`,
    clubsCount: l.clubs.length,
  }));

const FORMATIONS_PER_MOBILE_PAGE = 4;
const FORMATION_MOBILE_PAGE_COUNT = Math.ceil(
  FORMATION_LIST.length / FORMATIONS_PER_MOBILE_PAGE,
);

function formatFormationTitle(id: string, compact = false): string {
  if (id === '4-4-2-diamond') return compact ? '4-4-2 다이아' : '4-4-2 다이아몬드';
  if (id === '3-5-2-dm') return '3-5-2 DM';
  return id;
}

export function FormationSelect() {
  const {
    state,
    setDraftLeaguePool,
    changeFormation,
    setDefaultTactic,
    proceedToManagerRoulette,
    selectClubTier,
  } = useGame();

  const formationSectionRef = useRef<HTMLElement | null>(null);
  const [mobilePage, setMobilePage] = useState<number>(() => {
    const idx = FORMATION_LIST.findIndex((f) => f.id === state.formation);
    return idx >= 0 ? Math.floor(idx / FORMATIONS_PER_MOBILE_PAGE) : 0;
  });

  const activeTrait = state.manager.traitId
    ? MANAGER_TRAITS[state.manager.traitId]
    : null;

  const selectedFormation = FORMATIONS[state.formation] ?? FORMATION_LIST[0];
  const selectedLeagues = state.draftLeaguePool;
  const totalSelectedClubs = LEAGUE_POOL_OPTIONS.filter((l) =>
    selectedLeagues.includes(l.id),
  ).reduce((sum, l) => sum + l.clubsCount, 0);
  const hasPool = selectedLeagues.length >= 1;
  const canStart = hasPool && state.clubTier !== undefined;
  // only a small club can enter the global rankings, so the pool rule is shown to small clubs only
  const rankingTier = state.clubTier === undefined || isTierRankingEligible(state.clubTier);

  const visibleMobileFormations = FORMATION_LIST.slice(
    mobilePage * FORMATIONS_PER_MOBILE_PAGE,
    mobilePage * FORMATIONS_PER_MOBILE_PAGE + FORMATIONS_PER_MOBILE_PAGE,
  );

  const stepPrev = useCallback(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 640) {
      setMobilePage((p) => Math.max(0, p - 1));
      return;
    }
    const idx = FORMATION_LIST.findIndex((f) => f.id === state.formation);
    if (idx > 0) {
      const next = FORMATION_LIST[idx - 1];
      changeFormation(next.id);
      setMobilePage(Math.floor((idx - 1) / FORMATIONS_PER_MOBILE_PAGE));
    }
  }, [state.formation, changeFormation]);

  const stepNext = useCallback(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 640) {
      setMobilePage((p) => Math.min(FORMATION_MOBILE_PAGE_COUNT - 1, p + 1));
      return;
    }
    const idx = FORMATION_LIST.findIndex((f) => f.id === state.formation);
    if (idx >= 0 && idx < FORMATION_LIST.length - 1) {
      const next = FORMATION_LIST[idx + 1];
      changeFormation(next.id);
      setMobilePage(Math.floor((idx + 1) / FORMATIONS_PER_MOBILE_PAGE));
    }
  }, [state.formation, changeFormation]);

  const swipeHandlers = useSwipeAndArrowKeys({
    containerRef: formationSectionRef,
    onPrev: stepPrev,
    onNext: stepNext,
  });

  const handleToggleLeague = (id: LeagueId) => {
    if (selectedLeagues.includes(id)) {
      setDraftLeaguePool(selectedLeagues.filter((x) => x !== id));
    } else {
      setDraftLeaguePool([...selectedLeagues, id]);
    }
  };

  const handleNext = () => {
    if (!canStart) return;
    proceedToManagerRoulette();
  };

  return (
    <div className="mx-auto max-w-7xl px-3.5 py-5 sm:px-4 sm:py-7 space-y-5">
      {/* Header + Compact Active Club/Manager Profile Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="hud-eyebrow">STEP 1</p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-white break-keep">
            체급 · 드래프트 풀 · 포메이션 선택
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ActiveProfileChip />
          {activeTrait && (
            <div className="rounded-lg border border-amber-400/40 bg-amber-500/[0.07] px-3 py-1.5 text-xs">
              <div className="flex items-center gap-1.5 font-extrabold text-amber-300 whitespace-nowrap">
                {activeTrait.name}
              </div>
            </div>
          )}
        </div>
      </div>

      <ClubTierPicker value={state.clubTier} onChange={selectClubTier} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Draft League Pool Filter + Default Tactic */}
        <div className="lg:col-span-4 space-y-4">
          {/* Draft & Transfer League Pool Checkboxes */}
          <section className="rounded-lg border border-line bg-panel p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <h2 className="hud-title text-sm truncate">
                  드래프트 선수 풀 리그 선택
                </h2>
                <InfoHelpButton
                  title="드래프트 풀 & 글로벌 랭킹 공정성"
                  align="left"
                  guideTab="legacy"
                  guideSection="guide-legacy-reset"
                  items={[
                    '드래프트 룰렛에 등장할 유럽 리그 범위를 고릅니다 (참가할 리그는 드래프트 후 별도 선택).',
                    '스몰클럽으로 5대 리그 전체(96구단)를 모두 체크해야 단일 시즌(일일 TOP 20·주간 TOP 10)과 3시즌 왕조(주간 TOP 30) 글로벌 랭킹에 등록할 수 있습니다.',
                    '일부 리그만 골라도 개인 명예의 전당과 왕조 아카이브에는 정상 저장됩니다.',
                  ]}
                />
              </div>
              {selectedLeagues.length < LEAGUE_POOL_OPTIONS.length && (
                <button
                  type="button"
                  onClick={() =>
                    setDraftLeaguePool(LEAGUE_POOL_OPTIONS.map((l) => l.id))
                  }
                  className="min-h-[28px] text-[11px] font-bold text-emerald-400 underline-offset-2 hover:text-emerald-300 hover:underline transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
                >
                  전체 선택
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              {LEAGUE_POOL_OPTIONS.map((lg) => {
                const checked = selectedLeagues.includes(lg.id);
                return (
                  <label
                    key={lg.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition-colors cursor-pointer ${
                      checked
                        ? 'border-emerald-500/50 bg-emerald-500/[0.07] text-white'
                        : 'border-line bg-canvas text-slate-400 hover:border-line-strong'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleLeague(lg.id)}
                        className="h-4 w-4 rounded accent-emerald-500 cursor-pointer shrink-0"
                      />
                      <span className="font-bold truncate">{lg.label}</span>
                    </div>
                    <span className="text-[10px] text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                      {lg.clubsCount}구단
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="space-y-2 pt-0.5">
              <div className="flex items-center justify-between text-[11px]">
                {hasPool ? (
                  <span
                    className={`font-semibold tabular-nums ${
                      isFullFiveLeagueDraftPool(selectedLeagues) || !rankingTier
                        ? 'text-emerald-300'
                        : 'text-amber-300'
                    }`}
                  >
                    선택 풀: {selectedLeagues.length}개 리그 · {totalSelectedClubs}구단
                    {isFullFiveLeagueDraftPool(selectedLeagues) &&
                      isTierRankingEligible(state.clubTier) &&
                      ' · 글로벌 랭킹(단일·왕조) 가능'}
                  </span>
                ) : (
                  <span className="text-rose-400 font-bold">
                    최소 1개 이상의 리그를 선택하세요.
                  </span>
                )}
              </div>

              {hasPool && rankingTier && !isFullFiveLeagueDraftPool(selectedLeagues) && (
                <div
                  role="alert"
                  className="rounded-md border border-rose-500/40 bg-rose-500/[0.07] px-3 py-2 text-[11px] font-semibold text-rose-300 leading-relaxed break-keep"
                >
                  ⚠️ 5대 리그 드래프트 풀을 모두 체크하지 않으면 공정성을 위해 개인 명예의 전당·왕조 아카이브만 가능하며,{' '}
                  <span className="text-rose-200 underline underline-offset-2">
                    글로벌 단일·왕조 랭킹 제출은 불가
                  </span>
                  합니다.
                </div>
              )}
            </div>
          </section>

          {/* 5 Default Tactics */}
          <section className="rounded-lg border border-line bg-panel p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <h2 className="hud-title text-sm">
                기본 팀 전술 (5종)
              </h2>
            </div>

            <div className="space-y-2">
              {TACTIC_LIST.map((t) => {
                const isSelected = state.defaultTactic === t.id;
                const isManagerSynergy = activeTrait?.synergyTactic === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDefaultTactic(t.id)}
                    className={`w-full rounded-lg border p-2.5 sm:p-3 text-left transition-colors duration-150 cursor-pointer ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-500/[0.07]'
                        : 'border-line bg-canvas hover:border-line-strong'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-white">
                        {t.name}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {isManagerSynergy && (
                          <span className="hud-chip border-amber-400/40 bg-amber-400/15 text-amber-300">
                            감독 추천
                          </span>
                        )}
                        {isSelected && (
                          <span className="rounded border border-emerald-500/45 px-1.5 py-px text-[10px] font-extrabold text-emerald-300 whitespace-nowrap">
                            선택됨
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-2 text-[10px]">
                      <span className="text-emerald-300">강: {t.strongAgainst}</span>
                      <span className="text-rose-300">약: {t.weakAgainst}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right: 10 Formations Grid (Mobile 2x2 3-page slide / PC multi-column grid) */}
        <section
          ref={formationSectionRef}
          {...swipeHandlers}
          className="lg:col-span-8 flex flex-col justify-between rounded-lg border border-line bg-panel p-4 sm:p-5"
        >
          <div>
            <div className="mb-3 sm:mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="hud-title text-sm sm:text-base truncate">
                  10종 포메이션 선택 (포백 4 · 쓰리백 6)
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="hidden sm:inline text-[11px] text-slate-500 whitespace-nowrap">
                  ←/→ 키 탐색 · 선발 11 + 벤치 5
                </span>
                {/* Mobile Top Compact Pager */}
                <div className="flex sm:hidden items-center gap-1">
                  <button
                    type="button"
                    disabled={mobilePage === 0}
                    onClick={() => setMobilePage((p) => Math.max(0, p - 1))}
                    aria-label="이전 포메이션 페이지"
                    className="btn-ghost h-7 w-7 p-0"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-[34px] text-center font-mono text-[11px] font-bold text-slate-300 tabular-nums">
                    {mobilePage + 1} / {FORMATION_MOBILE_PAGE_COUNT}
                  </span>
                  <button
                    type="button"
                    disabled={mobilePage >= FORMATION_MOBILE_PAGE_COUNT - 1}
                    onClick={() =>
                      setMobilePage((p) =>
                        Math.min(FORMATION_MOBILE_PAGE_COUNT - 1, p + 1),
                      )
                    }
                    aria-label="다음 포메이션 페이지"
                    className="btn-ghost h-7 w-7 p-0"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Mobile: 2x2 Compact Paginated Grid (4 / 4 / 2) */}
            <div className="sm:hidden space-y-2.5">
              <div data-swipe-body className="grid grid-cols-2 gap-2">
                {visibleMobileFormations.map((fmt) => {
                  const isSelected = state.formation === fmt.id;
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => changeFormation(fmt.id)}
                      className={`flex flex-col rounded-lg border p-2 text-left transition-colors duration-150 cursor-pointer min-w-0 ${
                        isSelected
                          ? 'border-emerald-500 bg-emerald-500/[0.08]'
                          : 'border-line bg-canvas hover:border-line-strong'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="min-w-0 font-display text-sm font-bold leading-tight text-white break-keep">
                          {formatFormationTitle(fmt.id, true)}
                        </span>
                        {isSelected && (
                          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-400 text-slate-950 shrink-0">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-semibold text-emerald-300/90 truncate">
                        {fmt.shortTag}
                      </span>

                      <div className="pitch-surface relative mt-1.5 aspect-[4/3.15] w-full overflow-hidden rounded-md border border-emerald-500/20">
                        <svg
                          viewBox="0 0 100 100"
                          className="h-full w-full"
                          aria-hidden="true"
                        >
                          <line
                            x1="6"
                            y1="50"
                            x2="94"
                            y2="50"
                            stroke="rgba(255,255,255,0.15)"
                            strokeWidth="1"
                          />
                          {FORMATIONS[fmt.id].links.map(([a, b]) => (
                            <line
                              key={`${a}-${b}`}
                              x1={fmt.slots[a].x}
                              y1={fmt.slots[a].y}
                              x2={fmt.slots[b].x}
                              y2={fmt.slots[b].y}
                              stroke="rgba(52,211,153,0.28)"
                              strokeWidth="0.9"
                            />
                          ))}
                          {fmt.slots.map((s) => (
                            <g key={s.index}>
                              <circle
                                cx={s.x}
                                cy={s.y}
                                r="4.2"
                                fill={
                                  s.position === 'GK'
                                    ? '#f59e0b'
                                    : isSelected
                                      ? '#10b981'
                                      : '#cbd5e1'
                                }
                              />
                              <text
                                x={s.x}
                                y={s.y + 8.8}
                                textAnchor="middle"
                                fill="rgba(226,232,240,0.85)"
                                fontSize="5.2"
                                fontWeight="700"
                              >
                                {s.label}
                              </text>
                            </g>
                          ))}
                        </svg>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Mobile Bottom Slide Indicator */}
              <div className="flex items-center justify-between gap-2 px-0.5">
                <button
                  type="button"
                  disabled={mobilePage === 0}
                  onClick={() => setMobilePage((p) => Math.max(0, p - 1))}
                  className="btn-ghost h-7 px-2 text-[11px]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  이전
                </button>
                <div className="flex items-center gap-1.5" aria-label="포메이션 페이지">
                  {Array.from({ length: FORMATION_MOBILE_PAGE_COUNT }, (_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setMobilePage(i)}
                      aria-label={`${i + 1}페이지`}
                      aria-current={i === mobilePage ? 'page' : undefined}
                      className={`hit-40 h-1.5 w-5 origin-left rounded-full transition-[transform,background-color] duration-150 cursor-pointer ${
                        i === mobilePage
                          ? 'scale-x-100 bg-emerald-400'
                          : 'scale-x-40 bg-hover hover:bg-slate-500'
                      }`}
                    />
                  ))}
                  <span className="ml-1 font-mono text-[10px] text-slate-500 tabular-nums">
                    스와이프
                  </span>
                </div>
                <button
                  type="button"
                  disabled={mobilePage >= FORMATION_MOBILE_PAGE_COUNT - 1}
                  onClick={() =>
                    setMobilePage((p) =>
                      Math.min(FORMATION_MOBILE_PAGE_COUNT - 1, p + 1),
                    )
                  }
                  className="btn-ghost h-7 px-2 text-[11px]"
                >
                  다음
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Dedicated Compact Selected Formation Summary Bar */}
              <div className="rounded-md border border-emerald-500/35 bg-canvas px-3 py-2 space-y-0.5 break-keep">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-white">
                    {formatFormationTitle(selectedFormation.id)}
                  </span>
                  <span className="text-[10px] font-bold text-emerald-300 whitespace-nowrap">
                    {selectedFormation.shortTag}
                  </span>
                </div>
                <p className="text-[10.5px] leading-snug text-emerald-200/90">
                  + {selectedFormation.strengthSummary}
                </p>
                <p className="text-[10.5px] leading-snug text-rose-300/85">
                  - {selectedFormation.weaknessSummary}
                </p>
              </div>
            </div>

            {/* PC: All 10 Formations At-A-Glance Grid */}
            <div className="hidden sm:grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {FORMATION_LIST.map((fmt) => {
                const isSelected = state.formation === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => {
                      changeFormation(fmt.id);
                      const idx = FORMATION_LIST.findIndex((f) => f.id === fmt.id);
                      if (idx >= 0) {
                        setMobilePage(Math.floor(idx / FORMATIONS_PER_MOBILE_PAGE));
                      }
                    }}
                    className={`flex flex-col rounded-lg border p-3 text-left transition-colors duration-150 cursor-pointer ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-500/[0.07]'
                        : 'border-line bg-canvas hover:border-line-strong'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="min-w-0 truncate">
                        <span className="font-display text-base font-bold text-white">
                          {formatFormationTitle(fmt.id)}
                        </span>
                        <span className="ml-1.5 text-[10px] font-semibold text-emerald-300">
                          {fmt.shortTag}
                        </span>
                      </div>
                      {isSelected && (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 text-slate-950 shrink-0">
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </span>
                      )}
                    </div>

                    {/* Mini Pitch */}
                    <div className="pitch-surface relative my-2 aspect-[4/3.35] w-full overflow-hidden rounded-md border border-emerald-500/20">
                      <svg
                        viewBox="0 0 100 100"
                        className="h-full w-full"
                        aria-hidden="true"
                      >
                        <line
                          x1="6"
                          y1="50"
                          x2="94"
                          y2="50"
                          stroke="rgba(255,255,255,0.15)"
                          strokeWidth="1"
                        />
                        {FORMATIONS[fmt.id].links.map(([a, b]) => (
                          <line
                            key={`${a}-${b}`}
                            x1={fmt.slots[a].x}
                            y1={fmt.slots[a].y}
                            x2={fmt.slots[b].x}
                            y2={fmt.slots[b].y}
                            stroke="rgba(52,211,153,0.28)"
                            strokeWidth="0.9"
                          />
                        ))}
                        {fmt.slots.map((s) => (
                          <g key={s.index}>
                            <circle
                              cx={s.x}
                              cy={s.y}
                              r="4"
                              fill={
                                s.position === 'GK'
                                  ? '#f59e0b'
                                  : isSelected
                                    ? '#10b981'
                                    : '#cbd5e1'
                              }
                            />
                            <text
                              x={s.x}
                              y={s.y + 8.5}
                              textAnchor="middle"
                              fill="rgba(226,232,240,0.85)"
                              fontSize="5"
                              fontWeight="700"
                            >
                              {s.label}
                            </text>
                          </g>
                        ))}
                      </svg>
                    </div>

                    <div className="mt-auto space-y-0.5">
                      <p className="text-[10px] leading-snug text-emerald-200/90 break-keep">
                        + {fmt.strengthSummary}
                      </p>
                      <p className="text-[10px] leading-snug text-rose-300/80 break-keep">
                        - {fmt.weaknessSummary}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="sticky bottom-0 z-10 -mx-4 mt-4 flex flex-col gap-2 border-t border-line bg-panel px-4 py-3 sm:-mx-5 sm:mt-6 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <span className="text-xs text-slate-400 break-keep">
              {!hasPool
                ? '드래프트 선수 풀 리그를 최소 1개 이상 체크하세요.'
                : state.clubTier === undefined
                  ? '구단 체급을 선택하세요.'
                  : `드래프트 풀: ${selectedLeagues.length}개 리그 (${totalSelectedClubs}구단) + 클래식`}
            </span>
            <button
              id="start-draft-btn"
              type="button"
              disabled={!canStart}
              onClick={handleNext}
              className="btn-primary w-full sm:w-auto gap-2 px-6 py-3 text-sm transition-colors duration-150"
            >
              <span className="min-w-0 truncate">다음 단계: 감독 특성 선택 ({state.formation})</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

