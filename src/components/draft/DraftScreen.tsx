import { ArrowLeftRight, FastForward, Wand2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { BENCH_SLOTS, FORMATIONS } from '../../data/formations';
import { GALACTICO_MIN_OVR, MANAGER_TRAITS } from '../../data/managerTraits';
import { PLAYSTYLES } from '../../data/playstyles';
import {
  AWAKENING_FULL_SYNERGY_MIN_LINES,
  FOCUSED_DEVELOPMENT_MAX_OVR,
  FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR,
} from '../../engine/awakeningEngine';
import {
  calculateChemistry,
  calculateTeamRatings,
  ELITE_PAIR_MIN_OVR,
  evaluatePairLink,
  HOMEGROWN_MENTOR_MIN_AGE,
  HOMEGROWN_MENTOR_MIN_OVR,
} from '../../engine/chemistryEngine';
import { useGame } from '../../store/GameContext';
import { POSITION_LABELS } from '../../types/player';
import type { Player, SubPosition } from '../../types/player';
import { DraftBudgetBar } from '../common/DraftBudgetBar';
import { InfoHelpButton } from '../common/InfoHelpButton';
import { ManagerFitBadge } from '../common/ManagerFitBadge';
import { PitchBoard } from '../common/PitchBoard';
import type { SlotRef } from '../common/PitchBoard';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { PlayerDetailModal } from '../common/PlayerDetailModal';
import { RouletteReelsView } from './RouletteReelsView';

export function DraftScreen() {
  const {
    state,
    chemistry,
    ratings,
    spinDraftRoulette,
    pickDraftPlayer,
    autoCompleteDraft,
    autoOptimizeLineup,
    swapSquadPositions,
  } = useGame();

  const [selectedSlot, setSelectedSlot] = useState<SlotRef | null>(null);
  const [previewCandidate, setPreviewCandidate] = useState<Player | null>(null);
  const [previewSwaps, setPreviewSwaps] = useState<[SlotRef, SlotRef][]>([]);
  const [inspected, setInspected] = useState<{
    player: Player;
    slotSubPosition?: SubPosition;
    slotIndex?: number;
  } | null>(null);

  const handleSelectPreviewCandidate = (candidate: Player | null) => {
    setPreviewCandidate(candidate);
    setPreviewSwaps([]);
    setSelectedSlot(null);
  };

  const { draft, formation, starters, bench } = state;
  const formationConfig = FORMATIONS[formation];
  const activeTrait = state.manager.traitId
    ? MANAGER_TRAITS[state.manager.traitId]
    : null;

  const isStarterPick = draft.currentSlotType === 'starter';
  const currentSlot = isStarterPick
    ? formationConfig.slots[draft.currentSlotIndex]
    : BENCH_SLOTS[draft.currentSlotIndex];

  const completedCount =
    starters.filter(Boolean).length + bench.filter(Boolean).length;
  const progressPct = Math.round((completedCount / 16) * 100);

  // Build live preview starters & bench + track candidate's moved slot across previewSwaps
  const { displayedStarters, displayedBench, previewCurrentSlot } = useMemo(() => {
    if (!previewCandidate) {
      return {
        displayedStarters: starters,
        displayedBench: bench,
        previewCurrentSlot: null as SlotRef | null,
      };
    }
    const nextStarters = [...starters];
    const nextBench = [...bench];
    if (isStarterPick) {
      nextStarters[draft.currentSlotIndex] = previewCandidate;
    } else {
      nextBench[draft.currentSlotIndex] = previewCandidate;
    }

    let trackedSlot: SlotRef = {
      area: draft.currentSlotType,
      index: draft.currentSlotIndex,
    };

    for (const [from, to] of previewSwaps) {
      const fromVal =
        from.area === 'starter'
          ? nextStarters[from.index]
          : nextBench[from.index];
      const toVal =
        to.area === 'starter' ? nextStarters[to.index] : nextBench[to.index];

      if (from.area === 'starter') nextStarters[from.index] = toVal;
      else nextBench[from.index] = toVal;

      if (to.area === 'starter') nextStarters[to.index] = fromVal;
      else nextBench[to.index] = fromVal;

      if (trackedSlot.area === from.area && trackedSlot.index === from.index) {
        trackedSlot = { ...to };
      } else if (
        trackedSlot.area === to.area &&
        trackedSlot.index === to.index
      ) {
        trackedSlot = { ...from };
      }
    }

    return {
      displayedStarters: nextStarters,
      displayedBench: nextBench,
      previewCurrentSlot: trackedSlot,
    };
  }, [
    previewCandidate,
    isStarterPick,
    starters,
    bench,
    draft.currentSlotType,
    draft.currentSlotIndex,
    previewSwaps,
  ]);

  const displayedChemistry = useMemo(() => {
    if (!previewCandidate) return chemistry;
    return calculateChemistry(
      formation,
      displayedStarters,
      state.defaultTactic,
      state.manager.traitId,
    );
  }, [
    previewCandidate,
    chemistry,
    formation,
    displayedStarters,
    state.defaultTactic,
    state.manager.traitId,
  ]);

  const displayedRatings = useMemo(() => {
    if (!previewCandidate) return ratings;
    return calculateTeamRatings(
      formation,
      displayedStarters.filter((p): p is Player => p !== null),
      displayedChemistry.total,
      state.manager.traitId,
      displayedChemistry.slotSynergies,
      state.defaultTactic,
    );
  }, [
    previewCandidate,
    ratings,
    formation,
    displayedStarters,
    displayedChemistry,
    state.manager.traitId,
    state.defaultTactic,
  ]);

  const previewSlotSynergy =
    previewCandidate && previewCurrentSlot?.area === 'starter'
      ? (displayedChemistry.slotSynergies[previewCurrentSlot.index] ?? null)
      : null;
  const previewTargetSubPosition =
    previewCandidate && previewCurrentSlot
      ? previewCurrentSlot.area === 'starter'
        ? (formationConfig.slots[previewCurrentSlot.index]?.subPosition ??
          currentSlot.subPosition)
        : (BENCH_SLOTS[previewCurrentSlot.index]?.subPosition ??
          currentSlot.subPosition)
      : null;
  const previewSlotArea =
    previewCandidate && previewCurrentSlot ? previewCurrentSlot.area : null;
  const previewChemDelta = previewCandidate
    ? displayedChemistry.total - chemistry.total
    : 0;

  const expectedLinksByPlayerId = useMemo(() => {
    const out: Record<string, number> = {};
    if (!isStarterPick || !draft.hasSpun || draft.reels.length === 0) return out;
    const targetIdx = draft.currentSlotIndex;
    const neighborPlayers: Player[] = [];
    for (const [fromIdx, toIdx] of formationConfig.links) {
      const otherIdx =
        fromIdx === targetIdx ? toIdx : toIdx === targetIdx ? fromIdx : -1;
      if (otherIdx === -1) continue;
      const neighbor = starters[otherIdx];
      if (neighbor) neighborPlayers.push(neighbor);
    }
    if (neighborPlayers.length === 0) return out;
    for (const reel of draft.reels) {
      for (const cand of reel.candidates) {
        let sum = 0;
        for (const neighbor of neighborPlayers) {
          sum += evaluatePairLink(
            cand,
            neighbor,
            state.defaultTactic,
            state.manager.traitId,
          ).score;
        }
        out[cand.id] = sum;
      }
    }
    return out;
  }, [
    isStarterPick,
    draft.hasSpun,
    draft.reels,
    draft.currentSlotIndex,
    formationConfig.links,
    starters,
    state.defaultTactic,
    state.manager.traitId,
  ]);

  const isActiveDraftSlot = (area: 'starter' | 'bench', index: number) =>
    !draft.completed &&
    draft.hasSpun &&
    area === draft.currentSlotType &&
    index === draft.currentSlotIndex;

  const handleSlotClick = (area: 'starter' | 'bench', index: number) => {
    const clickedPlayer =
      area === 'starter' ? displayedStarters[index] : displayedBench[index];

    if (!selectedSlot) {
      if (!clickedPlayer) return;
      setSelectedSlot({ area, index });
      return;
    }

    if (selectedSlot.area === area && selectedSlot.index === index) {
      setSelectedSlot(null);
      return;
    }

    if (previewCandidate) {
      // Live preview-mode swap without committing until user confirms pick!
      setPreviewSwaps((prev) => [...prev, [selectedSlot, { area, index }]]);
      setSelectedSlot(null);
      return;
    }

    if (
      isActiveDraftSlot(selectedSlot.area, selectedSlot.index) ||
      isActiveDraftSlot(area, index)
    ) {
      setSelectedSlot(null);
      return;
    }

    swapSquadPositions(selectedSlot, { area, index });
    setSelectedSlot(null);
  };

  const handleSlotSwap = (from: SlotRef, to: SlotRef) => {
    if (previewCandidate) {
      setPreviewSwaps((prev) => [...prev, [from, to]]);
      setSelectedSlot(null);
      return;
    }
    if (
      isActiveDraftSlot(from.area, from.index) ||
      isActiveDraftSlot(to.area, to.index)
    ) {
      setSelectedSlot(null);
      return;
    }
    swapSquadPositions(from, to);
    setSelectedSlot(null);
  };

  return (
    <div className="mx-auto max-w-6xl px-2.5 sm:px-4 py-2.5 sm:py-5 space-y-2.5 sm:space-y-3.5">
      {/* Compact Manager Strip + ? Help Popovers */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 rounded-lg border border-line bg-panel px-2.5 py-1.5 sm:px-3.5 sm:py-2.5">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="flex h-6 w-5 sm:h-7 sm:w-6 shrink-0 items-center justify-center rounded-md border border-line bg-canvas">
            <PixelManagerAvatar
              avatar={state.manager.avatar}
              clubPrimaryColor={state.userClub.primaryColor}
              clubSecondaryColor={state.userClub.secondaryColor}
              size={18}
            />
          </div>
          <span className="truncate text-[11px] sm:text-xs font-extrabold text-white">
            {state.manager.name}
          </span>
          {state.manager.traitId && (
            <ManagerFitBadge
              traitId={state.manager.traitId}
              starters={displayedStarters}
              baselineStarters={previewCandidate ? state.starters : null}
              tactic={state.defaultTactic}
              formation={formation}
              variant="pill"
              align="left"
            />
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {activeTrait && (
            <InfoHelpButton
              title={`${state.manager.name} · ${activeTrait.name}`}
              label="감독"
              size="xs"
              align="right"
              guideTab="squad"
              guideSection="guide-squad-managers"
            >
              <p className="text-[11px] leading-relaxed text-slate-300 mb-2">
                {activeTrait.draftGuideTip}
              </p>
              <div className="flex flex-wrap gap-1">
                {activeTrait.synergyPlaystyles.map((ps) => (
                  <span
                    key={ps}
                    className="hud-chip border-amber-400/35 bg-amber-500/12 text-amber-200"
                  >
                    {PLAYSTYLES[ps]?.shortName ?? ps}
                  </span>
                ))}
                {activeTrait.id === 'galactico_manager' && (
                  <span className="hud-chip border-cyan-400/40 bg-cyan-500/15 text-cyan-200">
                    OVR {GALACTICO_MIN_OVR}+ · 클래식
                  </span>
                )}
                {activeTrait.id === 'total_football' && (
                  <span className="hud-chip border-sky-400/40 bg-sky-500/15 text-sky-200">
                    3포지션+ 멀티
                  </span>
                )}
                {activeTrait.id === 'super_sub' && (
                  <span className="hud-chip border-pink-400/40 bg-pink-500/15 text-pink-200">
                    스태미나 86+
                  </span>
                )}
              </div>
            </InfoHelpButton>
          )}

          <InfoHelpButton
            title="훈련장과 각성"
            label="각성"
            size="xs"
            align="right"
            guideTab="squad"
            guideSection="guide-squad-awakening"
            items={[
              `훈련장에는 현역 OVR ${FOCUSED_DEVELOPMENT_MAX_OVR} 이하 선수를 두 명까지 보냅니다. OVR이 낮을수록 크게 오르고, ${FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR + 1}부터는 느리고 조건도 까다롭습니다.`,
              `각성까지 가려면 제자리 선발이면서 인접 시너지 ${AWAKENING_FULL_SYNERGY_MIN_LINES}선 이상이거나 감독 궁합이 맞아야 합니다. 둘 다 맞고 OVR ${FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR} 이하면 가장 빠릅니다.`,
              '⚡꿈틀이 뜬 선수가 강팀전 높은 평점, MOM, 연속 공격포인트 가운데 하나를 남기면 각성 기회가 옵니다. 각성하면 OVR이 영구히 오릅니다.',
              '후보를 자리에 놓아 보면 키우기 좋은 선수에 포텐↑ 표시가 붙습니다.',
            ]}
          />

          <InfoHelpButton
            title="시너지와 팀 케미"
            label="시너지"
            size="xs"
            align="right"
            guideTab="squad"
            guideSection="guide-squad-chemistry"
            items={[
              `옆자리 선수와 같은 팀, 같은 국적, 스타일 궁합, 둘 다 OVR ${ELITE_PAIR_MIN_OVR} 이상이면 선이 하나씩 이어집니다.`,
              `우리 유스 출신은 같은 유스 출신, ${HOMEGROWN_MENTOR_MIN_AGE}세 이상 OVR ${HOMEGROWN_MENTOR_MIN_OVR}+ 선배, 함께 감독 궁합이 맞는 동료와 성골 선이 이어집니다.`,
              '한 선수에게 2 / 4 / 8선이 모이면 OVR이 1 / 2 / 3 오릅니다.',
              '★ 감독 궁합이 맞는 선수는 OVR이 1 더 오릅니다.',
              '팀 케미(0~100)는 선이 많을수록 오릅니다. 팀 전력이 최대 0.8 오르고, 모자라면 1.5까지 내려갑니다.',
            ]}
          />
        </div>
      </div>

      {/* Compact Draft Progress Bar */}
      <div className="rounded-lg border border-line bg-panel px-3 py-2 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
            <span className="rounded border border-emerald-500/40 bg-emerald-500/[0.07] px-1.5 py-0.5 text-[11px] sm:text-xs font-bold text-emerald-300 tabular-nums whitespace-nowrap">
              {isStarterPick
                ? `선발 ${draft.currentSlotIndex + 1}/11`
                : `벤치 ${draft.currentSlotIndex + 1}/5`}
            </span>
            <h1 className="min-w-0 truncate text-xs sm:text-base font-extrabold text-white">
              {currentSlot.label} ({POSITION_LABELS[currentSlot.position]})
            </h1>
            <InfoHelpButton
              title="드래프트 조작"
              align="left"
              guideTab="budget"
              guideSection="guide-budget-draft"
              items={[
                '후보를 한 번 누르면 피치에 미리 놓아 봅니다. 한 번 더 누르면 영입합니다.',
                '카드의 N선은 그 자리에서 바로 이어지는 선의 수입니다.',
                '이미 뽑은 선수는 피치와 벤치에서 자리를 바꿔도 됩니다.',
              ]}
            />
          </div>

          <button
            id="auto-draft-btn"
            type="button"
            onClick={() => {
              setPreviewCandidate(null);
              autoCompleteDraft();
            }}
            className="btn-ghost hover:border-emerald-500/50 hover:text-emerald-300 min-h-9 px-2.5 py-1 sm:px-3 sm:py-1.5 text-[11px] sm:text-xs transition-colors duration-150 shrink-0 touch-manipulation"
          >
            <FastForward className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            자동 완성
          </button>
        </div>

        <div className="mt-1.5 sm:mt-2.5">
          <div className="mb-1 flex items-center justify-between text-[10px] sm:text-[11px] tabular-nums">
            <span className="text-slate-400">{completedCount}/16명</span>
            <span className="font-semibold text-emerald-400">{progressPct}%</span>
          </div>
          <div className="h-1 sm:h-1.5 w-full overflow-hidden rounded-full bg-raised">
            <div
              className="h-full w-full origin-left rounded-full bg-emerald-500 transition-transform duration-300"
              style={{ transform: `scaleX(${progressPct / 100})` }}
            />
          </div>
        </div>
      </div>

      {/* Prominent Sticky-Ready Draft Budget Slider right above Roulette & Pitch */}
      <DraftBudgetBar
        players={[...starters, ...bench]}
        previewPlayer={previewCandidate}
        clubTier={state.clubTier}
      />

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 gap-2.5 sm:gap-3.5 lg:grid-cols-12 items-start">
        {/* Right/Top: Roulette & Candidates (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-2 order-1 lg:order-2">
          <div className="min-w-0">
            <RouletteReelsView
              key={`${draft.currentSlotType}-${draft.currentSlotIndex}`}
              hasSpun={draft.hasSpun}
              reels={draft.reels}
              legendRatePercent={2.5}
              targetSubPosition={currentSlot.subPosition}
              managerTraitId={state.manager.traitId}
              allowedLeagueIds={state.draftLeaguePool}
              previewCandidate={previewCandidate}
              onSelectPreviewCandidate={handleSelectPreviewCandidate}
              previewSlotSynergy={previewSlotSynergy}
              previewTargetSubPosition={previewTargetSubPosition}
              previewSlotArea={previewSlotArea}
              previewChemDelta={previewChemDelta}
              expectedLinksByPlayerId={expectedLinksByPlayerId}
              onSpin={() => {
                setPreviewCandidate(null);
                setPreviewSwaps([]);
                setSelectedSlot(null);
                spinDraftRoulette();
              }}
              onPickPlayer={(p) => {
                const swapsToCommit = [...previewSwaps];
                setPreviewCandidate(null);
                setPreviewSwaps([]);
                setSelectedSlot(null);
                pickDraftPlayer(p);
                for (const [from, to] of swapsToCommit) {
                  swapSquadPositions(from, to);
                }
              }}
              pickActionLabel="영입"
            />
          </div>

          {/* Live Team Ratings Strip (reflects previewCandidate in real time) */}
          <div className="grid grid-cols-4 gap-1.5 tabular-nums">
            <div className="rounded-lg border border-line bg-panel p-1.5 sm:py-2 text-center">
              <div className="text-[10px] text-slate-400">ATT</div>
              <div className="font-display text-sm sm:text-base font-bold text-white">
                {displayedRatings.att || '-'}
                {previewCandidate &&
                  displayedRatings.att !== ratings.att &&
                  ratings.att > 0 && (
                    <span
                      className={`ml-0.5 text-[10px] ${
                        displayedRatings.att > ratings.att
                          ? 'text-emerald-300'
                          : 'text-amber-300'
                      }`}
                    >
                      ({displayedRatings.att > ratings.att ? '+' : ''}
                      {displayedRatings.att - ratings.att})
                    </span>
                  )}
              </div>
            </div>
            <div className="rounded-lg border border-line bg-panel p-1.5 sm:py-2 text-center">
              <div className="text-[10px] text-slate-400">MID</div>
              <div className="font-display text-sm sm:text-base font-bold text-white">
                {displayedRatings.mid || '-'}
                {previewCandidate &&
                  displayedRatings.mid !== ratings.mid &&
                  ratings.mid > 0 && (
                    <span
                      className={`ml-0.5 text-[10px] ${
                        displayedRatings.mid > ratings.mid
                          ? 'text-emerald-300'
                          : 'text-amber-300'
                      }`}
                    >
                      ({displayedRatings.mid > ratings.mid ? '+' : ''}
                      {displayedRatings.mid - ratings.mid})
                    </span>
                  )}
              </div>
            </div>
            <div className="rounded-lg border border-line bg-panel p-1.5 sm:py-2 text-center">
              <div className="text-[10px] text-slate-400">DEF</div>
              <div className="font-display text-sm sm:text-base font-bold text-white">
                {displayedRatings.def || '-'}
                {previewCandidate &&
                  displayedRatings.def !== ratings.def &&
                  ratings.def > 0 && (
                    <span
                      className={`ml-0.5 text-[10px] ${
                        displayedRatings.def > ratings.def
                          ? 'text-emerald-300'
                          : 'text-amber-300'
                      }`}
                    >
                      ({displayedRatings.def > ratings.def ? '+' : ''}
                      {displayedRatings.def - ratings.def})
                    </span>
                  )}
              </div>
            </div>
            <div
              className={`rounded-lg border p-1.5 sm:py-2 text-center ${
                previewCandidate
                  ? 'border-emerald-500/40 bg-emerald-500/[0.07]'
                  : 'border-emerald-500/25 bg-panel'
              }`}
            >
              <div className="text-[10px] text-emerald-300 whitespace-nowrap">
                케미 <span className="text-slate-400"><span className="hidden sm:inline">· OVR </span>{displayedChemistry.chemistryOvrBonus >= 0 ? '+' : ''}
                {displayedChemistry.chemistryOvrBonus.toFixed(1)}</span>
              </div>
              <div className="font-display text-sm sm:text-base font-bold text-emerald-300">
                {displayedChemistry.total}
                {previewCandidate && previewChemDelta !== 0 && (
                  <span
                    className={`ml-0.5 text-[10px] ${
                      previewChemDelta > 0 ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    ({previewChemDelta > 0 ? '+' : ''}
                    {previewChemDelta})
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Left: Interactive Live Pitch with Free Swapping & Quick Lineup (5 cols) */}
        <div className="lg:col-span-5 order-2 lg:order-1 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 px-1 text-[11px]">
            <span className="inline-flex min-w-0 items-center gap-1 font-semibold text-slate-300 truncate">
              <ArrowLeftRight className="w-3 h-3 text-emerald-400 shrink-0" />
              {selectedSlot
                ? '바꿀 자리를 누르세요'
                : previewCandidate
                  ? `${previewCandidate.name} 미리보기`
                  : '누르거나 끌어서 자리를 바꿉니다'}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {previewCandidate && previewSwaps.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPreviewSwaps([]);
                    setSelectedSlot(null);
                  }}
                  className="btn-ghost border-sky-400/40 text-sky-200 hover:bg-sky-500/10 min-h-9 px-2.5 py-0.5 text-[11px] transition-colors duration-150"
                >
                  자리 되돌리기
                </button>
              )}
              {selectedSlot && (
                <button
                  type="button"
                  onClick={() => setSelectedSlot(null)}
                  className="min-h-9 px-2 font-bold text-amber-300 underline-offset-2 hover:text-amber-200 hover:underline transition-colors duration-150 cursor-pointer whitespace-nowrap"
                >
                  취소
                </button>
              )}
              {completedCount >= 2 && (
                <button
                  type="button"
                  disabled={draft.hasSpun}
                  onClick={() => {
                    if (draft.hasSpun) return;
                    setPreviewCandidate(null);
                    setPreviewSwaps([]);
                    setSelectedSlot(null);
                    autoOptimizeLineup();
                  }}
                  title={
                    draft.hasSpun
                      ? '지금 후보를 영입한 뒤에 쓸 수 있습니다'
                      : '지금 선수로 가장 강한 선발을 짭니다'
                  }
                  className="btn-ghost border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10 min-h-9 px-2.5 py-0.5 text-[11px] transition-colors duration-150"
                >
                  <Wand2 className="w-3 h-3" />
                  빠른 선발
                </button>
              )}
            </div>
          </div>

          <PitchBoard
            formation={formation}
            starters={displayedStarters}
            bench={displayedBench}
            chemistry={displayedChemistry}
            managerTraitId={state.manager.traitId}
            tactic={state.defaultTactic}
            baselineStarters={previewCandidate ? state.starters : null}
            activeSlot={{
              area: draft.currentSlotType,
              index: draft.currentSlotIndex,
            }}
            previewSlot={previewCurrentSlot}
            selectedSlot={selectedSlot}
            onSlotClick={handleSlotClick}
            onSlotSwap={handleSlotSwap}
            onInspectPlayer={(player, slotSubPosition) =>
              setInspected({ player, slotSubPosition })
            }
            showBench
            draftBenchHints
            showChemBreakdown
            compact
          />
        </div>
      </div>

      {/* Mobile Sticky Confirm Bar when previewing a candidate */}
      {previewCandidate && (
        <div className="lg:hidden sticky bottom-2 z-30 flex items-center justify-between gap-2 rounded-lg border border-emerald-400/60 bg-raised px-3 py-2 shadow-[0_10px_28px_rgba(0,0,0,0.55)]">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-extrabold text-white">
                {previewCandidate.name}
              </span>
              <span className="font-mono text-[11px] font-bold text-amber-300 shrink-0">
                {previewCandidate.ovr}
              </span>
              {previewChemDelta !== 0 && (
                <span
                  className={`font-mono text-[10px] font-bold shrink-0 ${
                    previewChemDelta > 0 ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  케미 {previewChemDelta > 0 ? `+${previewChemDelta}` : previewChemDelta}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleSelectPreviewCandidate(null)}
              className="btn-ghost min-h-[36px] px-3 py-1.5 text-[11px] touch-manipulation"
            >
              취소
            </button>
            <button
              type="button"
              data-sfx="coin"
              onClick={() => {
                const swapsToCommit = [...previewSwaps];
                const picked = previewCandidate;
                setPreviewCandidate(null);
                setPreviewSwaps([]);
                setSelectedSlot(null);
                pickDraftPlayer(picked);
                for (const [from, to] of swapsToCommit) {
                  swapSquadPositions(from, to);
                }
              }}
              className="btn-primary min-h-[36px] px-3.5 py-1.5 text-xs touch-manipulation"
            >
              영입 확정
            </button>
          </div>
        </div>
      )}

      <PlayerDetailModal
        player={inspected?.player ?? null}
        slotSubPosition={inspected?.slotSubPosition}
        slotSynergy={
          inspected?.player
            ? Object.values(displayedChemistry.slotSynergies).find(
                (s) => s.playerId === inspected.player.id,
              ) ?? null
            : null
        }
        managerTraitId={state.manager.traitId}
        onClose={() => setInspected(null)}
      />
    </div>
  );
}
