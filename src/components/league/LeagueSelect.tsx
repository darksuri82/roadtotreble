import { ArrowLeftRight, ArrowRight, Zap } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { FORMATION_LIST, formatFormationShort } from '../../data/formations';
import { getBoardTarget } from '../../engine/clubTierEngine';
import { getWeakestClub, LEAGUES } from '../../engine/dataLoader';
import { TACTIC_LIST } from '../../engine/tacticEngine';
import { useTabSwipeAndKeys } from '../../hooks/useTabSwipeAndKeys';
import { useGame } from '../../store/GameContext';
import type { LeagueId } from '../../types/league';
import { formatDecimal1 } from '../../utils/numberFormat';
import { starterAverageOvr } from '../../utils/teamOvr';
import { ActiveProfileChip } from '../common/ActiveProfileChip';
import { JerseySvg } from '../common/JerseySvg';
import { PitchBoard } from '../common/PitchBoard';

export function LeagueSelect() {
  const {
    state,
    chemistry,
    ratings,
    selectLeague,
    changeFormation,
    setDefaultTactic,
    swapSquadPositions,
  } = useGame();

  const [selectedLeague, setSelectedLeague] = useState<LeagueId>('epl');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const leagueIds = useMemo<readonly LeagueId[]>(
    () => LEAGUES.map((l) => l.id),
    [],
  );
  useTabSwipeAndKeys({
    tabs: leagueIds,
    activeTab: selectedLeague,
    onChangeTab: setSelectedLeague,
    swipeEnabled: false,
    containerRef,
  });
  const [swapSelection, setSwapSelection] = useState<{
    area: 'starter' | 'bench';
    index: number;
  } | null>(null);

  const handleSlotClick = (area: 'starter' | 'bench', index: number) => {
    const clickedPlayer =
      area === 'starter' ? state.starters[index] : state.bench[index];
    if (!clickedPlayer) return;

    if (!swapSelection) {
      setSwapSelection({ area, index });
      return;
    }

    if (swapSelection.area === area && swapSelection.index === index) {
      setSwapSelection(null);
      return;
    }

    swapSquadPositions(swapSelection, { area, index });
    setSwapSelection(null);
  };

  return (
    <div ref={containerRef} className="mx-auto max-w-7xl px-4 py-6">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white break-keep">
            어느 리그에서 뛸까요?
          </h1>
          <p className="mt-1 text-sm text-slate-400 break-keep">
            전력이 가장 낮은 구단 자리에 들어갑니다. 4위 안에 들면 챔피언스리그입니다. 포메이션(10종)과 전술, 선발은 여기서 바꿔도 됩니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ActiveProfileChip />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line bg-panel px-3 py-2 text-xs tabular-nums whitespace-nowrap">
          <div>
            <span className="text-slate-400">선발 OVR</span>{' '}
            <strong className="font-display text-base text-white">
              {formatDecimal1(starterAverageOvr(state.starters))}
            </strong>
          </div>
          <div>
            <span className="text-slate-400">ATT</span>{' '}
            <strong className="font-display text-base text-white">
              {formatDecimal1(ratings.effectiveAtt)}
            </strong>
          </div>
          <div>
            <span className="text-slate-400">MID</span>{' '}
            <strong className="font-display text-base text-white">
              {formatDecimal1(ratings.effectiveMid)}
            </strong>
          </div>
          <div>
            <span className="text-slate-400">DEF</span>{' '}
            <strong className="font-display text-base text-white">
              {formatDecimal1(ratings.effectiveDef)}
            </strong>
          </div>
          <span className="h-4 w-px bg-line-strong" />
          <div className="flex items-center gap-1 text-emerald-300">
            <Zap className="w-3.5 h-3.5" />
            <span>케미</span>
            <strong className="font-display text-base">{chemistry.total}</strong>
          </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: 5 Leagues */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          {LEAGUES.map((league) => {
            const weakest = getWeakestClub(league);
            const isSelected = selectedLeague === league.id;
            const avgRating = Math.round(
              league.clubs.reduce((acc, c) => acc + (c.att + c.mid + c.def) / 3, 0) /
                league.clubs.length,
            );
            const top3 = league.clubs.slice(0, 3);

            return (
              <button
                key={league.id}
                type="button"
                onClick={() => setSelectedLeague(league.id)}
                className={`group flex flex-col gap-3 rounded-lg border p-3.5 sm:p-4 text-left transition-colors duration-150 cursor-pointer ${
                  isSelected
                    ? 'border-emerald-400 bg-emerald-500/[0.06]'
                    : 'border-line bg-panel hover:border-line-strong hover:bg-raised'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-stretch gap-3">
                    <span
                      className="w-[3px] shrink-0 rounded-sm"
                      style={{ backgroundColor: league.accentColor }}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <h2 className="text-base font-extrabold text-white whitespace-nowrap">
                          {league.koreanName}
                        </h2>
                        <span className="text-xs font-medium text-slate-500">
                          {league.name} · {league.country}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400 tabular-nums">
                        <span>
                          {league.clubs.length}팀 · {league.totalRounds}R
                        </span>
                        <span>·</span>
                        <span>평균 전력 {avgRating}</span>
                        <span>·</span>
                        <span>
                          겨울 이적시장{' '}
                          {league.totalRounds <= 34 ? '17R' : '19R'}
                        </span>
                        {state.clubTier && (
                          <>
                            <span>·</span>
                            <span>
                              이사회 목표{' '}
                              <strong className="text-amber-200">
                                {getBoardTarget(state.clubTier, league.id).label}
                              </strong>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 text-xs">
                  <div className="min-w-0 text-slate-400 break-keep">
                    <span className="font-semibold text-slate-300">우승 후보:</span>{' '}
                    {top3.map((c) => c.name).join(', ')}
                  </div>
                  <div className="flex items-center gap-2 rounded-md bg-canvas px-2.5 py-1.5">
                    <JerseySvg
                      primaryColor={weakest.primaryColor}
                      secondaryColor={weakest.secondaryColor}
                      pattern={weakest.pattern}
                      size={22}
                    />
                    <span className="text-slate-400">
                      대체 구단:{' '}
                      <strong className="text-slate-200">{weakest.name}</strong>
                    </span>
                  </div>
                </div>
              </button>
            );
          })}

          <div className="sticky bottom-0 z-10 -mx-4 mt-2 flex justify-end border-t border-line bg-canvas px-4 py-3 sm:static sm:mx-0 sm:border-t-0 sm:bg-transparent sm:p-0">
            <button
              id="confirm-league-btn"
              type="button"
              data-sfx="confirm"
              onClick={() => selectLeague(selectedLeague)}
              className="btn-primary whitespace-nowrap w-full sm:w-auto gap-2 px-6 py-3 text-sm"
            >
              <span>
                {LEAGUES.find((l) => l.id === selectedLeague)?.koreanName} 시즌 시작하기
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Right: Pre-Season Formation / Tactic / Squad Tuning */}
        <div className="lg:col-span-5 space-y-3">
          <div className="rounded-lg border border-line bg-panel p-3 space-y-3">
            <div>
              <div className="mb-1.5 text-[11px] font-bold text-slate-400">
                포메이션
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
                {FORMATION_LIST.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => changeFormation(f.id)}
                    className={`min-h-9 rounded-md border px-1 py-1 text-[11px] font-bold cursor-pointer truncate tabular-nums transition-colors duration-150 ${
                      state.formation === f.id
                        ? 'border-sky-400/55 bg-sky-500/12 text-white'
                        : 'bg-canvas text-slate-400 border-line hover:border-line-strong hover:text-slate-200'
                    }`}
                  >
                    {formatFormationShort(f.id)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-bold text-slate-400">
                기본 전술
              </div>
              <div className="grid grid-cols-5 gap-1">
                {TACTIC_LIST.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDefaultTactic(t.id)}
                    className={`min-h-9 rounded-md border px-1 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap transition-colors duration-150 ${
                      state.defaultTactic === t.id
                        ? 'border-emerald-400/60 bg-emerald-500/10 text-white'
                        : 'bg-canvas text-slate-400 border-line hover:border-line-strong hover:text-slate-200'
                    }`}
                  >
                    {t.shortName}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
              <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-400" />
              두 선수를 차례로 누르면 자리가 바뀝니다
            </span>
            {swapSelection && (
              <button
                type="button"
                onClick={() => setSwapSelection(null)}
                className="inline-flex min-h-9 items-center px-2 font-semibold text-amber-300 underline-offset-2 hover:text-amber-200 hover:underline cursor-pointer"
              >
                선택 취소
              </button>
            )}
          </div>

          <PitchBoard
            formation={state.formation}
            starters={state.starters}
            bench={state.bench}
            chemistry={chemistry}
            managerTraitId={state.manager.traitId}
            selectedSlot={swapSelection}
            onSlotClick={handleSlotClick}
            showBench
            showChemBreakdown
            compact
          />
        </div>
      </div>
    </div>
  );
}
