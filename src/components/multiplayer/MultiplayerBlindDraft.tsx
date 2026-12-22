import {
  ArrowRight,
  Check,
  Dices,
  FastForward,
  Loader2,
  LogOut,
  Wand2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { BENCH_SLOTS, FORMATION_LIST, FORMATIONS, formatFormationShort } from '../../data/formations';
import {
  MANAGER_TRAIT_LIST,
  MANAGER_TRAITS,
} from '../../data/managerTraits';
import { calculateChemistry, calculateTeamRatings } from '../../engine/chemistryEngine';
import {
  DEFAULT_ROULETTE_LEGEND_RATE,
  spinClubRoulette,
} from '../../engine/draftEngine';
import {
  optimizeBestLineup,
  remapStartersForFormation,
} from '../../engine/lineupOptimizer';
import { TACTIC_LIST } from '../../engine/tacticEngine';
import {
  DEFAULT_MP_LEAGUE_POOL,
  loadLocalMpDraft,
  saveLocalMpDraft,
} from '../../services/multiplayerService';
import { describeServiceError } from '../../services/serviceErrorText';
import type {
  DraftState,
  FormationId,
  ManagerTraitId,
} from '../../types/game';
import type { LeagueId, TacticId } from '../../types/league';
import type {
  MpLineupPayload,
  MpRoomPlayerRow,
  MpRoomSnapshot,
} from '../../types/multiplayer';
import type { Player, SubPosition } from '../../types/player';
import { ManagerFitBadge } from '../common/ManagerFitBadge';
import { TwoTapConfirmButton } from '../common/TwoTapConfirmButton';
import { PitchBoard } from '../common/PitchBoard';
import type { SlotRef } from '../common/PitchBoard';
import { PlayerDetailModal } from '../common/PlayerDetailModal';
import { RouletteReelsView } from '../draft/RouletteReelsView';
import { pickUiRandomIndex } from '../../utils/uiRandom';

function findNextOpenSlot(
  starters: (Player | null)[],
  bench: (Player | null)[],
): { currentSlotType: 'starter' | 'bench'; currentSlotIndex: number } | null {
  for (let i = 0; i < 11; i += 1) {
    if (!starters[i]) return { currentSlotType: 'starter', currentSlotIndex: i };
  }
  for (let i = 0; i < 5; i += 1) {
    if (!bench[i]) return { currentSlotType: 'bench', currentSlotIndex: i };
  }
  return null;
}

interface MultiplayerBlindDraftProps {
  snapshot: MpRoomSnapshot;
  playerId: string;
  opponent: MpRoomPlayerRow | null;
  opponentOnline: boolean;
  onProgressUpdate: (progress: number) => void;
  onSubmitCompletedLineup: (payload: MpLineupPayload) => Promise<void>;
  onLeaveRoom: () => void;
}

export function MultiplayerBlindDraft({
  snapshot,
  playerId,
  opponent,
  opponentOnline,
  onProgressUpdate,
  onSubmitCompletedLineup,
  onLeaveRoom,
}: MultiplayerBlindDraftProps) {
  const { room, players } = snapshot;
  const meRow = players.find((p) => p.player_id === playerId) ?? null;
  const draftGeneration = room.settings.draftGeneration ?? 1;
  const draftLeaguePool: LeagueId[] =
    room.settings.draftLeaguePool?.length > 0
      ? room.settings.draftLeaguePool
      : DEFAULT_MP_LEAGUE_POOL;

  // Restore local draft state on refresh so picks and spun reels are never lost or rerolled
  const restored = useMemo(
    () => loadLocalMpDraft(room.code, playerId, draftGeneration),
    [room.code, playerId, draftGeneration],
  );

  const [step, setStep] = useState<'manager' | 'draft'>(() => {
    if (meRow?.draft_completed) return 'draft';
    return restored?.stage ?? 'manager';
  });
  const [managerTraitId, setManagerTraitId] = useState<ManagerTraitId>(
    () =>
      meRow?.lineup_payload?.managerTraitId ??
      restored?.managerTraitId ??
      MANAGER_TRAIT_LIST[0].id,
  );
  const [formation, setFormation] = useState<FormationId>(
    () => meRow?.lineup_payload?.formation ?? restored?.formation ?? '4-3-3',
  );
  const [defaultTactic, setDefaultTactic] = useState<TacticId>(
    () => meRow?.lineup_payload?.defaultTactic ?? restored?.defaultTactic ?? 'possession',
  );
  const [starters, setStarters] = useState<(Player | null)[]>(() => {
    if (meRow?.lineup_payload?.starters?.length === 11) {
      return [...meRow.lineup_payload.starters];
    }
    return restored?.starters?.length === 11
      ? restored.starters
      : Array.from({ length: 11 }, () => null);
  });
  const [bench, setBench] = useState<(Player | null)[]>(() => {
    if (meRow?.lineup_payload?.bench?.length === 5) {
      return [...meRow.lineup_payload.bench];
    }
    return restored?.bench?.length === 5
      ? restored.bench
      : Array.from({ length: 5 }, () => null);
  });

  const [draft, setDraft] = useState<DraftState>(() => {
    const next = findNextOpenSlot(starters, bench);
    if (!next) {
      return {
        currentSlotType: 'bench',
        currentSlotIndex: 4,
        hasSpun: false,
        reels: [],
        completed: true,
      };
    }
    // Restore active spun reels if saved slot is still empty (prevents refresh re-roll exploit)
    if (
      restored?.draft &&
      !restored.draft.completed &&
      restored.draft.hasSpun &&
      Array.isArray(restored.draft.reels) &&
      restored.draft.reels.length > 0
    ) {
      const savedSlotEmpty =
        restored.draft.currentSlotType === 'starter'
          ? starters[restored.draft.currentSlotIndex] === null
          : bench[restored.draft.currentSlotIndex] === null;
      if (savedSlotEmpty) {
        return restored.draft;
      }
    }
    return {
      currentSlotType: next.currentSlotType,
      currentSlotIndex: next.currentSlotIndex,
      hasSpun: false,
      reels: [],
      completed: false,
    };
  });

  const [previewCandidate, setPreviewCandidate] = useState<Player | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<SlotRef | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [inspected, setInspected] = useState<{
    player: Player;
    slotSubPosition?: SubPosition;
  } | null>(null);

  const filledStarters = useMemo(
    () => starters.filter((p): p is Player => p !== null),
    [starters],
  );
  const filledBench = useMemo(
    () => bench.filter((p): p is Player => p !== null),
    [bench],
  );
  const myFilledCount = filledStarters.length + filledBench.length;
  const isCompleted = Boolean(meRow?.draft_completed || (draft.completed && myFilledCount === 16));

  // Persist local private draft state synchronously before paint (including spun reels)
  useLayoutEffect(() => {
    saveLocalMpDraft({
      roomCode: room.code,
      playerId,
      draftGeneration,
      stage: step,
      managerTraitId,
      rerollsRemaining: 0,
      hasSpunManager: true,
      formation,
      defaultTactic,
      starters,
      bench,
      draft,
      completed: isCompleted,
    });
  }, [
    room.code,
    playerId,
    draftGeneration,
    step,
    managerTraitId,
    formation,
    defaultTactic,
    starters,
    bench,
    draft,
    isCompleted,
  ]);

  const baseChemistry = useMemo(
    () => calculateChemistry(formation, starters, defaultTactic, managerTraitId),
    [formation, starters, defaultTactic, managerTraitId],
  );

  // Live temporary placement preview on PitchBoard (exact same UX as single-player!)
  const previewStarters = useMemo(() => {
    if (!previewCandidate || draft.completed || draft.currentSlotType !== 'starter') {
      return starters;
    }
    const copy = [...starters];
    copy[draft.currentSlotIndex] = previewCandidate;
    return copy;
  }, [previewCandidate, draft, starters]);

  const previewBench = useMemo(() => {
    if (!previewCandidate || draft.completed || draft.currentSlotType !== 'bench') {
      return bench;
    }
    const copy = [...bench];
    copy[draft.currentSlotIndex] = previewCandidate;
    return copy;
  }, [previewCandidate, draft, bench]);

  const displayChemistry = useMemo(
    () =>
      calculateChemistry(
        formation,
        previewStarters,
        defaultTactic,
        managerTraitId,
      ),
    [formation, previewStarters, defaultTactic, managerTraitId],
  );

  const previewSlotSynergy = useMemo(() => {
    if (!previewCandidate || draft.completed || draft.currentSlotType !== 'starter') {
      return null;
    }
    return displayChemistry.slotSynergies[draft.currentSlotIndex] ?? null;
  }, [previewCandidate, draft, displayChemistry]);

  const previewChemDelta = useMemo(() => {
    if (!previewCandidate || draft.completed || draft.currentSlotType !== 'starter') {
      return 0;
    }
    return displayChemistry.total - baseChemistry.total;
  }, [previewCandidate, draft, displayChemistry.total, baseChemistry.total]);

  const ratings = useMemo(
    () =>
      calculateTeamRatings(
        formation,
        previewStarters.filter((p): p is Player => p !== null),
        displayChemistry.total,
        managerTraitId,
        displayChemistry.slotSynergies,
        defaultTactic,
      ),
    [formation, previewStarters, displayChemistry, managerTraitId, defaultTactic],
  );

  const [submitError, setSubmitError] = useState<string | null>(null);

  const finalizeAndUploadLineup = useCallback(
    async (
      finalStarters: (Player | null)[],
      finalBench: (Player | null)[],
    ) => {
      const cleanStarters = finalStarters.filter((p): p is Player => p !== null);
      const cleanBench = finalBench.filter((p): p is Player => p !== null);
      if (cleanStarters.length < 11 || cleanBench.length < 5) return;
      setSubmitting(true);
      setSubmitError(null);
      try {
        await onSubmitCompletedLineup({
          managerTraitId,
          formation,
          defaultTactic,
          starters: cleanStarters,
          bench: cleanBench,
          submittedAt: new Date().toISOString(),
        });
      } catch (err) {
        setSubmitError(
          describeServiceError(err, '스쿼드를 보내지 못했습니다. 다시 제출해 주세요.'),
        );
      } finally {
        setSubmitting(false);
      }
    },
    [managerTraitId, formation, defaultTactic, onSubmitCompletedLineup],
  );

  const handleRandomTrait = () => {
    const picked =
      MANAGER_TRAIT_LIST[pickUiRandomIndex(MANAGER_TRAIT_LIST.length)];
    if (picked) setManagerTraitId(picked.id);
  };

  const handleChangeFormation = (nextForm: FormationId) => {
    if (nextForm === formation) return;
    const prevForm = formation;
    setFormation(nextForm);
    setStarters((prev) =>
      remapStartersForFormation(prev, prevForm, nextForm, managerTraitId),
    );
  };

  const handleSpin = () => {
    const formCfg = FORMATIONS[formation];
    const isStarter = draft.currentSlotType === 'starter';
    const slot = isStarter
      ? formCfg.slots[draft.currentSlotIndex]
      : BENCH_SLOTS[draft.currentSlotIndex];
    if (!slot) return;

    // Only exclude MY OWN drafted players — opponent's players remain hidden & duplicates allowed!
    const myPickedIds = new Set<string>();
    for (const p of starters) if (p) myPickedIds.add(p.id);
    for (const p of bench) if (p) myPickedIds.add(p.id);

    const reels = spinClubRoulette(slot.subPosition, slot.position, myPickedIds, {
      legendRate: DEFAULT_ROULETTE_LEGEND_RATE,
      allowedLeagueIds: draftLeaguePool,
    });
    setPreviewCandidate(null);
    setDraft((prev) => ({ ...prev, hasSpun: true, reels }));
  };

  const handlePickPlayer = (player: Player) => {
    const nextStarters = [...starters];
    const nextBench = [...bench];
    if (draft.currentSlotType === 'starter') {
      nextStarters[draft.currentSlotIndex] = player;
    } else {
      nextBench[draft.currentSlotIndex] = player;
    }
    setStarters(nextStarters);
    setBench(nextBench);
    setPreviewCandidate(null);

    const count =
      nextStarters.filter(Boolean).length + nextBench.filter(Boolean).length;
    const nextSlot = findNextOpenSlot(nextStarters, nextBench);

    if (nextSlot) {
      setDraft({
        currentSlotType: nextSlot.currentSlotType,
        currentSlotIndex: nextSlot.currentSlotIndex,
        hasSpun: false,
        reels: [],
        completed: false,
      });
      onProgressUpdate(count);
    } else {
      setDraft({
        currentSlotType: 'bench',
        currentSlotIndex: 4,
        hasSpun: false,
        reels: [],
        completed: true,
      });
      void finalizeAndUploadLineup(nextStarters, nextBench);
    }
  };

  const handleAutoComplete = () => {
    const formCfg = FORMATIONS[formation];
    const nextStarters = [...starters];
    const nextBench = [...bench];
    const myPickedIds = new Set<string>();
    for (const p of nextStarters) if (p) myPickedIds.add(p.id);
    for (const p of nextBench) if (p) myPickedIds.add(p.id);

    for (let i = 0; i < 11; i += 1) {
      if (nextStarters[i]) continue;
      const slot = formCfg.slots[i];
      const reels = spinClubRoulette(slot.subPosition, slot.position, myPickedIds, {
        legendRate: DEFAULT_ROULETTE_LEGEND_RATE,
        allowedLeagueIds: draftLeaguePool,
      });
      const best = reels
        .flatMap((r) => r.candidates)
        .sort((a, b) => b.ovr - a.ovr)[0];
      if (best) {
        nextStarters[i] = best;
        myPickedIds.add(best.id);
      }
    }
    for (let i = 0; i < 5; i += 1) {
      if (nextBench[i]) continue;
      const slot = BENCH_SLOTS[i];
      const reels = spinClubRoulette(slot.subPosition, slot.position, myPickedIds, {
        legendRate: DEFAULT_ROULETTE_LEGEND_RATE,
        allowedLeagueIds: draftLeaguePool,
      });
      const best = reels
        .flatMap((r) => r.candidates)
        .sort((a, b) => b.ovr - a.ovr)[0];
      if (best) {
        nextBench[i] = best;
        myPickedIds.add(best.id);
      }
    }
    setStarters(nextStarters);
    setBench(nextBench);
    setPreviewCandidate(null);
    setDraft({
      currentSlotType: 'bench',
      currentSlotIndex: 4,
      hasSpun: false,
      reels: [],
      completed: true,
    });
    void finalizeAndUploadLineup(nextStarters, nextBench);
  };

  const handleSwapSlots = (from: SlotRef, to: SlotRef) => {
    if (isCompleted) return;
    if (from.area === to.area && from.index === to.index) return;
    if (!draft.completed && draft.hasSpun) {
      const isActive = (loc: SlotRef) =>
        loc.area === draft.currentSlotType && loc.index === draft.currentSlotIndex;
      if (isActive(from) || isActive(to)) return;
    }
    const nextStarters = [...starters];
    const nextBench = [...bench];
    const pA =
      from.area === 'starter'
        ? nextStarters[from.index]
        : nextBench[from.index];
    const pB =
      to.area === 'starter' ? nextStarters[to.index] : nextBench[to.index];
    if (from.area === 'starter') nextStarters[from.index] = pB;
    else nextBench[from.index] = pB;
    if (to.area === 'starter') nextStarters[to.index] = pA;
    else nextBench[to.index] = pA;
    setStarters(nextStarters);
    setBench(nextBench);

    const nextSlot = findNextOpenSlot(nextStarters, nextBench);
    if (nextSlot && !draft.hasSpun) {
      setDraft((prev) => ({
        ...prev,
        currentSlotType: nextSlot.currentSlotType,
        currentSlotIndex: nextSlot.currentSlotIndex,
      }));
    }
  };

  const handleSlotClick = (area: 'starter' | 'bench', index: number) => {
    if (isCompleted) return;
    const clicked = area === 'starter' ? starters[index] : bench[index];
    if (!selectedSlot) {
      if (!clicked) return;
      setSelectedSlot({ area, index });
      return;
    }
    if (selectedSlot.area === area && selectedSlot.index === index) {
      setSelectedSlot(null);
      return;
    }
    handleSwapSlots(selectedSlot, { area, index });
    setSelectedSlot(null);
  };

  // v11.7.2: 1-Click [빠른 선발] with anti-reroll guard (`hasSpun === true` disabled) + immediate cache sync
  const handleQuickLineup = () => {
    if (isCompleted || draft.hasSpun || myFilledCount < 2) return;
    const opt = optimizeBestLineup(
      starters,
      bench,
      formation,
      defaultTactic,
      managerTraitId,
    );
    const nextSlot = findNextOpenSlot(opt.starters, opt.bench);
    const nextDraft: DraftState = nextSlot
      ? {
          ...draft,
          currentSlotType: nextSlot.currentSlotType,
          currentSlotIndex: nextSlot.currentSlotIndex,
        }
      : draft;
    setPreviewCandidate(null);
    setSelectedSlot(null);
    setStarters(opt.starters);
    setBench(opt.bench);
    setDraft(nextDraft);
    saveLocalMpDraft({
      roomCode: room.code,
      playerId,
      draftGeneration,
      stage: step,
      managerTraitId,
      rerollsRemaining: 0,
      hasSpunManager: true,
      formation,
      defaultTactic,
      starters: opt.starters,
      bench: opt.bench,
      draft: nextDraft,
      completed: isCompleted,
    });
  };

  const currentSlot =
    draft.currentSlotType === 'starter'
      ? FORMATIONS[formation].slots[draft.currentSlotIndex]
      : BENCH_SLOTS[draft.currentSlotIndex];

  const oppProgress = opponent?.draft_progress ?? 0;
  const oppDone = Boolean(opponent?.draft_completed);

  return (
    <div className="mx-auto max-w-6xl px-2.5 py-3 sm:px-4 sm:py-5 space-y-3">
      {/* Compact Private Blind Draft Status Bar */}
      <div className="rounded-lg border border-line bg-panel px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="hud-title text-xs whitespace-nowrap">
            블라인드 드래프트
          </span>
          <span className="font-mono text-[11px] font-bold text-slate-500 tabular-nums">
            #{room.code}
          </span>
          <span className="text-xs font-bold text-slate-200 tabular-nums whitespace-nowrap">
            내 진행 {myFilledCount}/16
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Opponent Progress Only (Zero Secret Leakage) */}
          <div className="flex h-8 min-w-0 items-center gap-2 rounded-md bg-canvas px-2.5 text-[11px]">
            {opponentOnline ? (
              <Wifi className="w-3 h-3 text-emerald-400" />
            ) : (
              <WifiOff className="w-3 h-3 text-amber-400" />
            )}
            <span className="font-bold text-slate-300 truncate max-w-[90px]">
              {opponent?.nickname ?? '상대 나감'}
            </span>
            {!opponent ? null : oppDone ? (
              <span className="text-[10px] font-bold text-emerald-300 whitespace-nowrap">
                완료
              </span>
            ) : (
              <span className="font-mono font-bold text-sky-300 tabular-nums">
                {oppProgress}/16
              </span>
            )}
          </div>

          <TwoTapConfirmButton
            onConfirm={onLeaveRoom}
            confirmLabel={
              <>
                <LogOut className="w-3 h-3" />
                한 번 더 눌러 나가기
              </>
            }
            className="btn-ghost h-9 gap-1 px-2.5 text-[11px]"
            idleClassName="text-slate-400 hover:border-rose-500/40 hover:text-rose-300"
          >
            <LogOut className="w-3 h-3" />
            나가기
          </TwoTapConfirmButton>
        </div>
      </div>

      {!opponent && (
        <div className="rounded-md border border-amber-400/40 bg-amber-500/[0.07] px-3.5 py-2 text-xs font-bold text-amber-200 break-keep">
          상대 감독이 방을 나갔습니다. 나가기를 누르고 새 방을 만들어 주세요.
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-STEP A: Private Manager Trait + Initial Formation Selection   */}
      {/* ================================================================= */}
      {step === 'manager' && !isCompleted && (
        <div className="rounded-lg border border-line bg-panel p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="hud-title text-base">
                감독 특성 · 포메이션
              </h2>
            </div>
            <button
              type="button"
              onClick={handleRandomTrait}
              className="btn-ghost min-h-9 px-3 text-xs"
            >
              <Dices className="w-3.5 h-3.5 text-amber-400" />
              랜덤 추천
            </button>
          </div>

          {/* Manager Trait Grid */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {MANAGER_TRAIT_LIST.map((trait) => {
              const active = managerTraitId === trait.id;
              return (
                <button
                  key={trait.id}
                  type="button"
                  onClick={() => setManagerTraitId(trait.id)}
                  className={`min-w-0 rounded-lg border p-3 text-left transition-colors duration-150 cursor-pointer space-y-1 ${
                    active
                      ? 'border-emerald-500/60 bg-emerald-500/[0.07] text-white'
                      : 'border-line text-slate-300 hover:bg-hover'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-extrabold truncate">
                      {trait.name}
                    </span>
                    {active && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                  </div>
                  <div className="text-[10px] text-slate-400 line-clamp-2 leading-snug">
                    {trait.tagline}
                  </div>
                  <div>
                    <span
                      className={`inline-block max-w-full truncate rounded border px-1.5 py-px align-top text-[10px] font-bold tabular-nums whitespace-nowrap ${
                        trait.philosophyTarget > 0
                          ? 'border-amber-400/30 bg-amber-500/10 text-amber-200'
                          : 'border-sky-400/30 bg-sky-500/10 text-sky-200'
                      }`}
                    >
                      {trait.philosophyTarget > 0
                        ? `궁합 ${trait.philosophyTarget}명까지 효과 증가`
                        : '인원 무관'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Initial Formation & Tactic */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-3 border-t border-line">
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-400">포메이션</div>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {FORMATION_LIST.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => handleChangeFormation(f.id)}
                    className={`h-9 min-w-0 rounded-md border px-1 font-mono text-[11px] font-bold tabular-nums transition-colors duration-150 cursor-pointer truncate ${
                      formation === f.id
                        ? 'border-emerald-500/60 bg-emerald-500/[0.07] text-white'
                        : 'border-line text-slate-400 hover:bg-hover hover:text-slate-200'
                    }`}
                  >
                    {f.id === '4-4-2-diamond'
                      ? '4-4-2◇'
                      : f.id === '3-5-2-dm'
                        ? '3-5-2 DM'
                        : f.id}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-400">기본 전술</div>
              <div className="grid grid-cols-5 gap-1.5">
                {TACTIC_LIST.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDefaultTactic(t.id)}
                    className={`h-9 min-w-0 rounded-md border px-1 text-[11px] font-bold transition-colors duration-150 cursor-pointer truncate ${
                      defaultTactic === t.id
                        ? 'border-emerald-500/60 bg-emerald-500/[0.07] text-white'
                        : 'border-line text-slate-400 hover:bg-hover hover:text-slate-200'
                    }`}
                  >
                    {t.shortName}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              id="mp-confirm-manager-btn"
              type="button"
              onClick={() => setStep('draft')}
              className="btn-primary w-full sm:w-auto gap-2 px-6 py-2.5 text-sm"
            >
              선수 드래프트 시작
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-STEP B & C: 16-Pick Blind Draft OR Waiting for Opponent       */}
      {/* ================================================================= */}
      {(step === 'draft' || isCompleted) && (
        <div className="grid grid-cols-1 gap-2.5 sm:gap-3.5 lg:grid-cols-12 items-start">
          {/* Candidates (7 cols) */}
          <div className="lg:col-span-7 space-y-2 order-1 lg:order-2">
            {isCompleted ? (
              <div className="rounded-lg border border-emerald-500/35 bg-panel p-6 text-center space-y-4">
                <div className="mx-auto flex h-8 w-8 items-center justify-center text-emerald-400">
                  {submitting ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : (
                    <Check className="w-6 h-6" />
                  )}
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-extrabold text-white break-keep">
                    {submitting
                      ? '스쿼드를 제출하는 중'
                      : submitError
                        ? '스쿼드가 아직 제출되지 않았습니다'
                        : opponent
                          ? '드래프트 완료 · 상대를 기다리는 중'
                          : '드래프트 완료'}
                  </h3>
                  {opponent && (
                    <div className="text-xs font-semibold text-sky-300 tabular-nums">
                      {opponent.nickname} {oppProgress}/16{opponentOnline ? '' : ' · 연결 끊김'}
                    </div>
                  )}
                </div>
                {opponent && (
                  <div className="mx-auto max-w-xs h-1.5 rounded-full bg-hover overflow-hidden">
                    <div
                      className="h-full rounded-full bg-sky-400 transition-[width] duration-300"
                      style={{ width: `${Math.min(100, (oppProgress / 16) * 100)}%` }}
                    />
                  </div>
                )}
                {submitError && (
                  <div className="mx-auto max-w-sm rounded-md border border-rose-500/40 bg-rose-500/[0.07] px-3 py-2 text-xs text-rose-200 break-keep">
                    {submitError}
                  </div>
                )}
                {!submitting && !meRow?.draft_completed && (
                  <div>
                    <button
                      type="button"
                      onClick={() => void finalizeAndUploadLineup(starters, bench)}
                      className="btn-primary px-4 py-2 text-xs whitespace-nowrap"
                    >
                      스쿼드 다시 제출하기
                    </button>
                  </div>
                )}
                <div className="flex items-center justify-center gap-2 border-t border-line pt-3 text-[11px] text-slate-500 tabular-nums">
                  <span>
                    {MANAGER_TRAITS[managerTraitId]?.name} · {formatFormationShort(formation)} · OVR{' '}
                    {Math.round(ratings.ovr || 0)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-line bg-panel p-2 sm:p-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="hud-chip border-emerald-500/40 text-[11px] text-emerald-300">
                      {draft.currentSlotType === 'starter'
                        ? `선발 ${draft.currentSlotIndex + 1}/11`
                        : `벤치 ${draft.currentSlotIndex + 1}/5`}
                    </span>
                    <span className="font-bold text-white">
                      {currentSlot?.label ?? ''}
                    </span>
                    <ManagerFitBadge
                      traitId={managerTraitId}
                      starters={previewStarters}
                      baselineStarters={previewCandidate ? starters : null}
                      tactic={defaultTactic}
                      formation={formation}
                      variant="pill"
                      align="left"
                    />
                  </div>

                  <TwoTapConfirmButton
                    onConfirm={handleAutoComplete}
                    confirmLabel={
                      <>
                        <FastForward className="w-3 h-3" />
                        남은 {16 - myFilledCount}명 자동으로 채우기
                      </>
                    }
                    armedClassName="border-emerald-400/60 bg-emerald-500/10 text-emerald-200"
                    className="btn-ghost h-9 gap-1 px-2.5 text-[11px]"
                    idleClassName="text-slate-300 hover:border-emerald-400/50 hover:text-emerald-200"
                  >
                    <FastForward className="w-3 h-3" />
                    자동 완성
                  </TwoTapConfirmButton>
                </div>

                <RouletteReelsView
                  hasSpun={draft.hasSpun}
                  reels={draft.reels}
                  legendRatePercent={Number((DEFAULT_ROULETTE_LEGEND_RATE * 100).toFixed(1))}
                  targetSubPosition={currentSlot?.subPosition ?? 'CM'}
                  managerTraitId={managerTraitId}
                  allowedLeagueIds={draftLeaguePool}
                  previewCandidate={previewCandidate}
                  onSelectPreviewCandidate={setPreviewCandidate}
                  previewSlotSynergy={previewSlotSynergy}
                  previewChemDelta={previewChemDelta}
                  onSpin={handleSpin}
                  onPickPlayer={handlePickPlayer}
                  pickActionLabel={currentSlot?.label ?? '영입'}
                />
              </div>
            )}
          </div>

          {/* Pitch (5 cols) */}
          <div className="lg:col-span-5 space-y-1.5 order-2 lg:order-1">
            <PitchBoard
              headerRight={
                <div className="flex items-center gap-1.5">
                  <span className="hud-chip shrink-0 tabular-nums">
                    OVR {Math.round(ratings.ovr || 0)}
                  </span>
                  {!isCompleted && selectedSlot && (
                    <button
                      type="button"
                      onClick={() => setSelectedSlot(null)}
                      className="min-h-9 px-1 text-[11px] font-bold text-amber-300 underline-offset-2 hover:text-amber-200 hover:underline cursor-pointer whitespace-nowrap"
                    >
                      선택 취소
                    </button>
                  )}
                  {!isCompleted && (
                    <button
                      id="mp-blind-quick-lineup-btn"
                      type="button"
                      disabled={draft.hasSpun || myFilledCount < 2}
                      onClick={handleQuickLineup}
                      title={
                        draft.hasSpun
                          ? '이번 룰렛에서 선수를 고른 뒤에 쓸 수 있습니다'
                          : myFilledCount < 2
                            ? '선수가 2명 이상이면 쓸 수 있습니다'
                            : '지금 뽑은 선수로 가장 강한 선발을 짭니다'
                      }
                      className={`inline-flex min-h-9 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold transition-colors duration-150 whitespace-nowrap touch-manipulation ${
                        draft.hasSpun || myFilledCount < 2
                          ? 'border-line text-slate-600 cursor-not-allowed'
                          : 'border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10 cursor-pointer'
                      }`}
                    >
                      <Wand2 className="w-3 h-3" />
                      빠른 선발
                    </button>
                  )}
                </div>
              }
              formation={formation}
              starters={previewStarters}
              bench={previewBench}
              chemistry={displayChemistry}
              managerTraitId={managerTraitId}
              tactic={defaultTactic}
              isolateFromGameContext
              baselineStarters={previewCandidate ? starters : null}
              activeSlot={
                !isCompleted
                  ? {
                      area: draft.currentSlotType,
                      index: draft.currentSlotIndex,
                    }
                  : null
              }
              selectedSlot={selectedSlot}
              onSlotClick={handleSlotClick}
              onSlotSwap={handleSwapSlots}
              onInspectPlayer={(player, slotSubPosition) =>
                setInspected({ player, slotSubPosition })
              }
              showBench
              draftBenchHints={!isCompleted}
              showChemBreakdown
              compact
            />
          </div>
        </div>
      )}

      {inspected && (
        <PlayerDetailModal
          player={inspected.player}
          slotSubPosition={inspected.slotSubPosition}
          managerTraitId={managerTraitId}
          ignoreSeasonCondition
          onClose={() => setInspected(null)}
        />
      )}
    </div>
  );
}
