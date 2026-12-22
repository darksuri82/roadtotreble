import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Dices,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GALACTICO_MIN_OVR,
  getPhilosophyTargetSummary,
  MANAGER_TRAIT_LIST,
  MANAGER_TRAITS,
  type ManagerTraitCategory,
} from '../../data/managerTraits';
import { formatFormationShort } from '../../data/formations';
import { PLAYSTYLES } from '../../data/playstyles';
import { TACTICS } from '../../engine/tacticEngine';
import { useSwipeAndArrowKeys } from '../../hooks/useTabSwipeAndKeys';
import { useGame } from '../../store/GameContext';
import { ActiveProfileChip } from '../common/ActiveProfileChip';
import { InfoHelpButton } from '../common/InfoHelpButton';

const TRAITS_PER_MOBILE_PAGE = 6;

export function ManagerRouletteScreen() {
  const {
    state,
    selectManagerTrait,
    spinManagerTrait,
    confirmManagerTrait,
    backToClubSetup,
    setDefaultTactic,
  } = useGame();

  const workspaceRef = useRef<HTMLElement | null>(null);
  const [traitFilter, setTraitFilter] = useState<'all' | ManagerTraitCategory>(
    'all',
  );
  const [mobilePage, setMobilePage] = useState<number>(0);

  const { traitId } = state.manager;
  const activeTrait = traitId ? MANAGER_TRAITS[traitId] : null;
  const builderCount = MANAGER_TRAIT_LIST.filter(
    (t) => t.category === 'builder',
  ).length;
  const specialistCount = MANAGER_TRAIT_LIST.filter(
    (t) => t.category === 'specialist',
  ).length;
  const filteredTraits = useMemo(
    () =>
      traitFilter === 'all'
        ? MANAGER_TRAIT_LIST
        : MANAGER_TRAIT_LIST.filter((t) => t.category === traitFilter),
    [traitFilter],
  );

  const mobilePageCount = Math.max(
    1,
    Math.ceil(filteredTraits.length / TRAITS_PER_MOBILE_PAGE),
  );
  const safeMobilePage = Math.min(mobilePage, mobilePageCount - 1);
  const visibleMobileTraits = filteredTraits.slice(
    safeMobilePage * TRAITS_PER_MOBILE_PAGE,
    safeMobilePage * TRAITS_PER_MOBILE_PAGE + TRAITS_PER_MOBILE_PAGE,
  );

  // Sync mobile slide page when random spin picks a trait outside the current page
  const prevTraitIdRef = useRef(traitId);
  const spinPendingRef = useRef(false);
  useEffect(() => {
    if (prevTraitIdRef.current !== traitId) {
      prevTraitIdRef.current = traitId;
      if (traitId) {
        const idx = filteredTraits.findIndex((t) => t.id === traitId);
        if (idx >= 0) {
          setMobilePage(Math.floor(idx / TRAITS_PER_MOBILE_PAGE));
        }
      }
    }
    if (!spinPendingRef.current || !traitId) return;
    spinPendingRef.current = false;
    // v12.88 a random pick scrolls its card to the middle (clear of the sticky footer) and flashes it once
    const raf = window.requestAnimationFrame(() => {
      const card = Array.from(
        document.querySelectorAll<HTMLElement>(`[data-trait-card="${traitId}"]`),
      ).find((el) => el.offsetParent !== null);
      if (!card) return;
      card.scrollIntoView({ block: 'center', behavior: 'smooth' });
      card.classList.remove('pick-pulse');
      void card.offsetWidth;
      card.classList.add('pick-pulse');
      card.addEventListener('animationend', () => card.classList.remove('pick-pulse'), { once: true });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [traitId, filteredTraits]);

  const handleFilterChange = (next: 'all' | ManagerTraitCategory) => {
    setTraitFilter(next);
    setMobilePage(0);
  };

  const stepPrev = useCallback(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 640) {
      setMobilePage((p) => Math.max(0, p - 1));
      return;
    }
    if (filteredTraits.length === 0) return;
    const idx = filteredTraits.findIndex((t) => t.id === traitId);
    if (idx <= 0) {
      selectManagerTrait(filteredTraits[0].id);
      return;
    }
    selectManagerTrait(filteredTraits[idx - 1].id);
  }, [filteredTraits, traitId, selectManagerTrait]);

  const stepNext = useCallback(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 640) {
      setMobilePage((p) => Math.min(mobilePageCount - 1, p + 1));
      return;
    }
    if (filteredTraits.length === 0) return;
    const idx = filteredTraits.findIndex((t) => t.id === traitId);
    if (idx < 0) {
      selectManagerTrait(filteredTraits[0].id);
      return;
    }
    if (idx < filteredTraits.length - 1) {
      selectManagerTrait(filteredTraits[idx + 1].id);
    }
  }, [filteredTraits, traitId, mobilePageCount, selectManagerTrait]);

  const swipeHandlers = useSwipeAndArrowKeys({
    containerRef: workspaceRef,
    onPrev: stepPrev,
    onNext: stepNext,
  });

  const synergyTacticDef = activeTrait?.synergyTactic
    ? TACTICS[activeTrait.synergyTactic]
    : null;

  return (
    <div className="mx-auto max-w-6xl px-3.5 py-5 sm:px-4 sm:py-7 space-y-5">
      {/* Top Breadcrumb + Compact Active Profile Chip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={backToClubSetup}
            className="btn-ghost min-h-9 px-3 py-1.5 text-xs transition-colors duration-150"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            구단과 포메이션
          </button>
          <span className="hud-chip px-2 py-1 text-[11px]">
            {formatFormationShort(state.formation)} · {TACTICS[state.defaultTactic].shortName}
          </span>
        </div>

        <ActiveProfileChip />
      </div>

      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="hud-eyebrow">STEP 2</p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-white">
            감독 특성
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', `전체 ${MANAGER_TRAIT_LIST.length}`],
              ['builder', `전술형 ${builderCount}`],
              ['specialist', `스페셜리스트 ${specialistCount}`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => handleFilterChange(key)}
              className={`min-h-9 rounded-lg border px-2.5 py-1 text-[11px] font-bold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                traitFilter === key
                  ? 'border-emerald-500/50 bg-emerald-500/[0.07] text-white'
                  : 'border-line bg-canvas text-slate-400 hover:border-line-strong hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
          <button
            id="spin-manager-btn"
            type="button"
            onClick={() => {
              setTraitFilter('all');
              spinPendingRef.current = true;
              spinManagerTrait();
            }}
            className="btn-ghost text-amber-300 hover:border-amber-400/60 hover:bg-amber-500/10 min-h-9 px-3 py-1 text-[11px] transition-colors duration-150"
          >
            <Dices className="h-3.5 w-3.5 shrink-0" />
            랜덤 선택
          </button>
        </div>
      </div>

      {/* Full-Width Direct Selection Workspace for All 14 Manager Traits */}
      <section
        ref={workspaceRef}
        {...swipeHandlers}
        className="rounded-lg border border-line bg-panel p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
          <div className="flex items-center gap-1.5 min-w-0">
            <h2 className="hud-title text-sm truncate">
              하나를 고릅니다
            </h2>
            <InfoHelpButton
              title="감독 특성과 궁합"
              align="left"
              guideTab="squad"
              guideSection="guide-squad-managers"
              items={[
                `전술형 ${builderCount}종은 맞는 선발이 목표 인원에 가까울수록 팀이 강해집니다. 목표는 ${getPhilosophyTargetSummary('builder')}입니다. ★추천 전술을 쓰면 더 오릅니다.`,
                `스페셜리스트 ${specialistCount}종은 하프타임, 교체, 빅매치, 세트피스처럼 정해진 상황에서 강해집니다.`,
                '★ 감독 궁합이 맞는 선수는 OVR이 1 오릅니다. 인접 시너지와 합치면 최대 4입니다.',
                'ATT(A)는 공격, MID(M)는 중원, DEF(D)는 수비, xG는 기대 득점입니다.',
              ]}
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline text-[11px] text-slate-500 whitespace-nowrap">
              ←/→ 키로 넘기기
            </span>
            {activeTrait && (
              <span className="hidden sm:inline text-[11px] font-bold text-emerald-300 whitespace-nowrap">
                {activeTrait.name}
              </span>
            )}
            {/* Mobile Top Compact Pager */}
            {mobilePageCount > 1 && (
              <div className="flex sm:hidden items-center gap-1">
                <button
                  type="button"
                  disabled={safeMobilePage === 0}
                  onClick={() => setMobilePage((p) => Math.max(0, p - 1))}
                  aria-label="이전 감독 특성 페이지"
                  className="btn-ghost h-9 w-9 p-0"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[34px] text-center font-mono text-[11px] font-bold text-slate-300 tabular-nums">
                  {safeMobilePage + 1} / {mobilePageCount}
                </span>
                <button
                  type="button"
                  disabled={safeMobilePage >= mobilePageCount - 1}
                  onClick={() =>
                    setMobilePage((p) => Math.min(mobilePageCount - 1, p + 1))
                  }
                  aria-label="다음 감독 특성 페이지"
                  className="btn-ghost h-9 w-9 p-0"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile: 2x3 Compact Paginated Slide Grid (6 per page -> 3 / 2 / 1 pages) */}
        <div className="sm:hidden space-y-2.5">
          <div data-swipe-body className="grid grid-cols-2 gap-2">
            {visibleMobileTraits.map((t) => {
              const selected = traitId === t.id;
              const synTactic = t.synergyTactic ? TACTICS[t.synergyTactic] : null;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-trait-card={t.id}
                  onClick={() => selectManagerTrait(t.id)}
                  className={`flex flex-col justify-between rounded-lg border p-2.5 text-left transition-colors duration-150 cursor-pointer min-w-0 break-keep ${
                    selected
                      ? 'border-emerald-500 bg-emerald-500/[0.08]'
                      : 'border-line bg-canvas hover:border-line-strong'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="h-5 w-[3px] shrink-0 rounded-sm"
                          style={{ backgroundColor: t.badgeColor }}
                          aria-hidden="true"
                        />
                        <span className="text-[11.5px] font-extrabold text-white leading-tight line-clamp-2 break-keep">
                          {t.name}
                        </span>
                      </div>
                      {selected && (
                        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-400 text-slate-950 shrink-0">
                          <Check className="h-2.5 w-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] leading-snug text-slate-400 line-clamp-2">
                      {t.tagline}
                    </p>
                  </div>
                  <div className="mt-2">
                    {synTactic ? (
                      <span className="hud-chip max-w-full truncate text-[10px] text-sky-300">
                        ★ {synTactic.shortName} · 목표 {t.philosophyTarget}명
                      </span>
                    ) : (
                      <span
                        className={`hud-chip max-w-full truncate text-[10px] ${
                          t.philosophyTarget > 0
                            ? 'border-amber-400/30 bg-amber-500/10 text-amber-200'
                            : 'border-sky-400/30 bg-sky-500/10 text-sky-200'
                        }`}
                      >
                        {t.philosophyTarget > 0
                          ? `목표 ${t.philosophyTarget}명`
                          : '인원 무관'}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {mobilePageCount > 1 && (
            <div className="flex items-center justify-between gap-2 px-0.5">
              <button
                type="button"
                disabled={safeMobilePage === 0}
                onClick={() => setMobilePage((p) => Math.max(0, p - 1))}
                className="btn-ghost h-9 px-3 text-[11px]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                이전
              </button>
              <div className="flex items-center gap-1.5" aria-label="감독 특성 페이지">
                {Array.from({ length: mobilePageCount }, (_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setMobilePage(i)}
                    aria-label={`${i + 1}페이지`}
                    aria-current={i === safeMobilePage ? 'page' : undefined}
                    className={`hit-40 h-1.5 w-5 origin-left rounded-full transition-[transform,background-color] duration-150 cursor-pointer ${
                      i === safeMobilePage
                        ? 'scale-x-100 bg-emerald-400'
                        : 'scale-x-40 bg-hover hover:bg-slate-500'
                    }`}
                  />
                ))}
                <span className="ml-1 font-mono text-[10px] text-slate-500 tabular-nums">
                  {safeMobilePage + 1}/{mobilePageCount}
                </span>
              </div>
              <button
                type="button"
                disabled={safeMobilePage >= mobilePageCount - 1}
                onClick={() =>
                  setMobilePage((p) => Math.min(mobilePageCount - 1, p + 1))
                }
                className="btn-ghost h-9 px-3 text-[11px]"
              >
                다음
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* PC: 2~3 Column Full Card Grid */}
        <div className="hidden sm:grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredTraits.map((t) => {
            const selected = traitId === t.id;
            const synTactic = t.synergyTactic ? TACTICS[t.synergyTactic] : null;
            return (
              <button
                key={t.id}
                type="button"
                data-trait-card={t.id}
                onClick={() => selectManagerTrait(t.id)}
                className={`group relative flex flex-col justify-between rounded-lg border p-3.5 text-left transition-colors duration-150 cursor-pointer break-keep ${
                  selected
                    ? 'border-emerald-500 bg-emerald-500/[0.07]'
                    : 'border-line bg-canvas hover:border-line-strong hover:bg-raised'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-7 w-[3px] shrink-0 rounded-sm"
                        style={{ backgroundColor: t.badgeColor }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-extrabold text-white truncate">
                            {t.name}
                          </span>
                          {selected && (
                            <span className="inline-flex items-center gap-0.5 rounded border border-emerald-500/45 px-1.5 py-px text-[10px] font-extrabold text-emerald-300 whitespace-nowrap shrink-0">
                              <Check className="h-2.5 w-2.5" />
                              선택
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {t.tagline}
                        </div>
                      </div>
                    </div>
                    {synTactic ? (
                      <span className="hud-chip shrink-0 text-sky-300">
                        ★ {synTactic.shortName} · 목표 {t.philosophyTarget}명
                      </span>
                    ) : (
                      <span
                        className={`hud-chip shrink-0 ${t.philosophyTarget > 0 ? 'border-amber-400/30 bg-amber-500/10 text-amber-200' : 'border-sky-400/30 bg-sky-500/10 text-sky-200'}`}
                      >
                        {t.philosophyTarget > 0
                          ? `목표 ${t.philosophyTarget}명`
                          : '인원 무관'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-400">
                    {t.effectSummary}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Trait Footer + Compatible Playstyles + CTA (sticky bottom on mobile) */}
        <div className="sticky bottom-0 z-10 -mx-4 border-t border-line bg-panel px-4 py-3 space-y-2.5 sm:-mx-5 sm:px-5 sm:space-y-3">
          {activeTrait ? (
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span
                    className="h-5 w-[3px] shrink-0 rounded-sm"
                    style={{ backgroundColor: activeTrait.badgeColor }}
                    aria-hidden="true"
                  />
                  <span className="text-sm font-extrabold text-white">
                    {activeTrait.name}
                  </span>
                  {synergyTacticDef &&
                    activeTrait.synergyTactic &&
                    activeTrait.synergyTactic !== state.defaultTactic && (
                      <button
                        type="button"
                        onClick={() =>
                          setDefaultTactic(activeTrait.synergyTactic!)
                        }
                        className="btn-ghost border-amber-400/40 text-amber-200 hover:bg-amber-500/10 min-h-9 px-2.5 py-0.5 text-[11px] transition-colors duration-150"
                      >
                        추천 전술 {synergyTacticDef.shortName} 쓰기
                      </button>
                    )}
                </div>
                <p className="text-[11.5px] sm:text-xs text-slate-300/90 leading-snug break-keep">
                  {activeTrait.effectSummary}
                </p>
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  <span className="text-[10px] font-bold text-amber-300/90 mr-0.5 whitespace-nowrap">
                    ★ 궁합 OVR +1
                  </span>
                  {activeTrait.synergyPlaystyles.map((ps) => (
                    <span
                      key={ps}
                      className="rounded border border-line-strong bg-canvas px-1.5 py-0.5 text-[10px] font-semibold text-slate-200 whitespace-nowrap"
                    >
                      {PLAYSTYLES[ps]?.shortName ?? ps}
                    </span>
                  ))}
                  {activeTrait.id === 'galactico_manager' && (
                    <span className="rounded border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200 whitespace-nowrap">
                      OVR {GALACTICO_MIN_OVR}+ · 클래식
                    </span>
                  )}
                  {activeTrait.id === 'total_football' && (
                    <span className="rounded border border-cyan-400/35 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-200 whitespace-nowrap">
                      3포지션+ 멀티
                    </span>
                  )}
                  {activeTrait.id === 'super_sub' && (
                    <span className="rounded border border-pink-400/35 bg-pink-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-pink-200 whitespace-nowrap">
                      STA 86+
                    </span>
                  )}
                </div>
              </div>

              <button
                id="confirm-manager-btn"
                type="button"
                data-sfx="confirm"
                onClick={confirmManagerTrait}
                className="btn-primary w-full sm:w-auto shrink-0 gap-2 px-6 py-3 text-sm transition-colors duration-150"
              >
                <span>드래프트 시작</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span className="break-keep">
                고르기 어려우면 위의 <strong className="text-amber-300">랜덤 선택</strong>을 누르세요.
              </span>
              <button
                type="button"
                disabled
                className="btn-ghost min-h-9 px-5 py-2.5 text-xs"
              >
                특성을 먼저 고르세요
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

