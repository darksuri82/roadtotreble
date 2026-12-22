import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { FORMATIONS } from '../../data/formations';
import {
  coverUnavailableStarters,
  getInjuryMoralePenalty,
  getInjuryTooltip,
  getMoraleLabel,
  getMoraleTier,
  isPlayerActivelyInjured,
  isPlayerUnavailable,
  recommendBenchReplacements,
  SEVERITY_LABELS,
} from '../../engine/conditionEngine';
import { formatMainPositions } from '../../engine/positionEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import type {
  InjuryAlertItem,
  InjuryAutoReturnEntry,
  PlayerConditionMap,
} from '../../types/condition';
import type {
  ChemistryResult,
  FormationId,
  ManagerTraitId,
  TeamRatings,
} from '../../types/game';
import type { Player, SubPosition } from '../../types/player';
import { josa } from '../../utils/josa';
import { formatDecimal1 } from '../../utils/numberFormat';
import { CountryFlagSvg } from './CountryFlagSvg';
import { PitchBoard, type SlotRef } from './PitchBoard';
import { PixelStatusIcon } from './PixelStatusIcon';

interface InjuryAlertModalProps {
  alerts: InjuryAlertItem[];
  formation: FormationId;
  starters: (Player | null)[];
  bench: (Player | null)[];
  chemistry: ChemistryResult;
  ratings: TeamRatings;
  managerTraitId: ManagerTraitId | null;
  conditionMap?: PlayerConditionMap;
  onSwapSlots: (from: SlotRef, to: SlotRef) => void;
  onConfirmClose: (autoReturnsToAdd: InjuryAutoReturnEntry[]) => void;
}

const SEVERITY_BADGE_CLS: Record<InjuryAlertItem['injury']['severity'], string> = {
  minor: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
  moderate: 'border-orange-400/50 bg-orange-500/20 text-orange-200',
  severe: 'border-rose-500/60 bg-rose-500/25 text-rose-200',
};

const FIT_BADGE_CLS: Record<'main' | 'secondary' | 'out_of_pos' | 'severe', string> = {
  main: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
  secondary: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
  out_of_pos: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
  severe: 'border-line-strong bg-raised/80 text-slate-400',
};

export function InjuryAlertModal({
  alerts,
  formation,
  starters,
  bench,
  chemistry,
  ratings,
  managerTraitId,
  conditionMap,
  onSwapSlots,
  onConfirmClose,
}: InjuryAlertModalProps) {
  useBodyScrollLock(alerts.length > 0);
  const alertBatchKey = alerts.map((a) => `${a.playerId}:${a.injury.id}`).join('|');

  const defaultSelectedStarterSlot = useMemo<SlotRef | null>(() => {
    const firstStarterAlert = alerts.find(
      (a) => a.isStarter && a.starterSlotIndex !== null,
    );
    if (firstStarterAlert && firstStarterAlert.starterSlotIndex !== null) {
      return { area: 'starter', index: firstStarterAlert.starterSlotIndex };
    }
    return null;
  }, [alerts]);

  const [trackedKey, setTrackedKey] = useState(alertBatchKey);
  const [selectedSlot, setSelectedSlot] = useState<SlotRef | null>(
    defaultSelectedStarterSlot,
  );
  // Tracks which bench player IDs were moved up to starters during this modal session
  const [promotedBenchIds, setPromotedBenchIds] = useState<string[]>([]);

  if (trackedKey !== alertBatchKey) {
    setTrackedKey(alertBatchKey);
    setSelectedSlot(defaultSelectedStarterSlot);
    setPromotedBenchIds([]);
  }

  const highlightedPlayerIds = useMemo(
    () => new Set(alerts.map((a) => a.playerId)),
    [alerts],
  );

  const formCfg = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];

  // Determine the target starter slot for evaluating bench position compatibility.
  // Never fall back to slot 0 (GK) when no starter slot is selected or injured.
  const activeTargetSlotIndex = useMemo<number | null>(() => {
    if (selectedSlot?.area === 'starter') {
      return selectedSlot.index;
    }
    for (const a of alerts) {
      const curIdx = starters.findIndex((p) => p?.id === a.playerId);
      if (curIdx !== -1) return curIdx;
    }
    const firstStarterAlert = alerts.find(
      (a) => a.isStarter && a.starterSlotIndex !== null,
    );
    return firstStarterAlert?.starterSlotIndex ?? null;
  }, [selectedSlot, alerts, starters]);

  const targetSlotDef =
    activeTargetSlotIndex !== null ? formCfg.slots[activeTargetSlotIndex] ?? null : null;
  const targetSubPosition: SubPosition | null = targetSlotDef?.subPosition ?? null;
  const targetPosition = targetSlotDef?.position ?? null;

  const benchRecommendations = useMemo(() => {
    if (!targetSubPosition || !targetPosition) return [];
    return recommendBenchReplacements({
      injuredSlotPosition: targetPosition,
      injuredSlotSubPosition: targetSubPosition,
      bench,
      conditionMap,
      managerTraitId,
      includeUnavailable: true,
      // v12.88 a keeper is never offered for an outfield slot (or the reverse); the full bench stays listed below
    }).filter((rec) => !rec.isGkMismatch);
  }, [targetPosition, targetSubPosition, bench, conditionMap, managerTraitId]);

  if (alerts.length === 0) return null;

  const hasSevere = alerts.some((a) => a.injury.severity === 'severe');
  const hasModerate = alerts.some((a) => a.injury.severity === 'moderate');

  // Check if any unavailable (moderate/severe) injured player is still in the starting XI
  const remainingUnavailableStarters = alerts.filter((a) => {
    const stillStarter = starters.some((p) => p?.id === a.playerId);
    const cond = conditionMap?.[a.playerId];
    return stillStarter && isPlayerUnavailable(cond);
  });

  // v12.91 who starts in their place when the window is closed without a change
  const covers =
    remainingUnavailableStarters.length > 0
      ? coverUnavailableStarters({ starters, bench, conditionMap, formation, managerTraitId }).covers
      : [];
  const coveredText = covers
    .filter((c) => c.inPlayer)
    .map((c) => `${c.outPlayer.name} 대신 ${josa(c.inPlayer!.name, '이/가')} 선발로 뜁니다`)
    .join(' · ');
  const uncoveredNames = covers.filter((c) => !c.inPlayer).map((c) => c.outPlayer.name);

  // Check how many injured starters have been subbed out to bench (eligible for auto-return)
  const subbedOutStarterAlerts = alerts.filter(
    (a) =>
      a.isStarter &&
      a.starterSlotIndex !== null &&
      bench.some((p) => p?.id === a.playerId),
  );

  const performSwap = (from: SlotRef, to: SlotRef) => {
    if (from.area === to.area && from.index === to.index) return;
    // Track any bench player promoted into starters for accurate multi-step auto-return reversal
    if (from.area === 'bench' && to.area === 'starter') {
      const benchPlayer = bench[from.index];
      if (benchPlayer) {
        setPromotedBenchIds((prev) =>
          prev.includes(benchPlayer.id) ? prev : [...prev, benchPlayer.id],
        );
      }
    } else if (from.area === 'starter' && to.area === 'bench') {
      const benchPlayer = bench[to.index];
      if (benchPlayer) {
        setPromotedBenchIds((prev) =>
          prev.includes(benchPlayer.id) ? prev : [...prev, benchPlayer.id],
        );
      }
    }
    onSwapSlots(from, to);
  };

  const handlePitchSlotClick = (area: 'starter' | 'bench', index: number) => {
    if (!selectedSlot) {
      setSelectedSlot({ area, index });
      return;
    }
    if (selectedSlot.area === area && selectedSlot.index === index) {
      setSelectedSlot(null);
      return;
    }
    performSwap(selectedSlot, { area, index });
    // After swapping two starters (e.g. moving LW -> ST), keep the newly vacated/injured slot easy to target
    if (selectedSlot.area === 'starter' && area === 'starter') {
      const movedPlayer = starters[selectedSlot.index];
      if (movedPlayer && highlightedPlayerIds.has(movedPlayer.id)) {
        setSelectedSlot({ area: 'starter', index });
        return;
      }
    }
    setSelectedSlot(null);
  };

  const handleBenchQuickSwap = (benchIndex: number) => {
    const targetIdx =
      selectedSlot?.area === 'starter'
        ? selectedSlot.index
        : activeTargetSlotIndex;
    if (targetIdx === null) return;
    const target: SlotRef = { area: 'starter', index: targetIdx };
    performSwap(target, { area: 'bench', index: benchIndex });
    // Advance selection to next unresolved injured starter if multiple injuries exist
    const nextUnresolved = alerts.find((a) => {
      const idx = starters.findIndex((p) => p?.id === a.playerId);
      return idx !== -1 && idx !== target.index;
    });
    if (nextUnresolved) {
      const nextIdx = starters.findIndex((p) => p?.id === nextUnresolved.playerId);
      setSelectedSlot(nextIdx !== -1 ? { area: 'starter', index: nextIdx } : null);
    } else {
      setSelectedSlot(null);
    }
  };

  const handleConfirm = () => {
    const autoReturnsToAdd: InjuryAutoReturnEntry[] = [];
    const usedRepIds = new Set<string>();

    for (const alert of alerts) {
      if (!alert.isStarter || alert.starterSlotIndex === null) continue;
      // Only record auto-return if the injured original starter is now on the bench
      const isNowOnBench = bench.some((p) => p?.id === alert.playerId);
      if (!isNowOnBench) continue;

      // Prefer a newly promoted bench player who is currently in starters
      let repId: string | null = null;
      const promotedInStarters = promotedBenchIds.find(
        (id) => !usedRepIds.has(id) && starters.some((p) => p?.id === id),
      );
      if (promotedInStarters) {
        repId = promotedInStarters;
      } else {
        const currentOccupant = starters[alert.starterSlotIndex];
        if (currentOccupant && currentOccupant.id !== alert.playerId) {
          repId = currentOccupant.id;
        }
      }
      if (repId) usedRepIds.add(repId);

      autoReturnsToAdd.push({
        injuredPlayerId: alert.playerId,
        injuredPlayerName: alert.playerName,
        originalSlotIndex: alert.starterSlotIndex,
        replacementPlayerId: repId,
      });
    }

    onConfirmClose(autoReturnsToAdd);
  };

  return (
    <div className="modal-backdrop fixed inset-0 z-[72] flex items-center justify-center p-2 sm:p-4">
      <div className="modal-panel modal-panel--crimson flex w-full max-w-5xl max-h-[90dvh] flex-col overflow-hidden">
        {/* Header */}
        <div className="modal-header shrink-0 sm:px-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h2
                className={`modal-title tabular-nums ${
                  hasSevere
                    ? 'modal-title--crimson'
                    : hasModerate
                      ? 'before:bg-orange-400'
                      : 'modal-title--gold'
                }`}
              >
                {alerts.length === 1
                  ? '부상 · 교체'
                  : `부상 ${alerts.length}명 · 교체`}
              </h2>
            </div>
            <p className="hidden sm:block mt-0.5 text-[11px] text-slate-400 break-keep">
              {alerts.some((a) => a.isStarter)
                ? '선발끼리 자리를 바꾸거나 벤치 선수를 넣으세요. 다친 선수는 나으면 원래 자리로 돌아옵니다.'
                : '벤치에 있던 선수가 다쳤습니다. 선발은 그대로입니다.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleConfirm}
            aria-label="닫기"
            className="modal-close shrink-0 touch-manipulation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Main 2-column body (Mobile: Pitch top, Diagnosis & Bench below) */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-3 sm:p-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 items-start">
            {/* Left: Interactive Formation PitchBoard */}
            <div className="lg:col-span-6 space-y-1.5 sm:space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] sm:text-xs">
                <span className="inline-flex items-center gap-1 font-bold text-slate-200">
                  <ArrowLeftRight className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  {selectedSlot?.area === 'starter' ? (
                    <span>
                      <strong className="text-emerald-300">
                        {formCfg.slots[selectedSlot.index]?.subPosition}
                      </strong>{' '}
                      선택 · 바꿀 선수를 누르세요
                    </span>
                  ) : (
                    <span>선수를 눌러 교체</span>
                  )}
                </span>
                <span className="text-[10px] sm:text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                  A {formatDecimal1(ratings.effectiveAtt)} / M {formatDecimal1(ratings.effectiveMid)} / D{' '}
                  {formatDecimal1(ratings.effectiveDef)}
                </span>
              </div>

              <PitchBoard
                formation={formation}
                starters={starters}
                bench={bench}
                chemistry={chemistry}
                managerTraitId={managerTraitId}
                selectedSlot={selectedSlot}
                conditionByPlayerId={conditionMap}
                highlightedPlayerIds={highlightedPlayerIds}
                onSlotClick={handlePitchSlotClick}
                onSlotSwap={(from, to) => {
                  performSwap(from, to);
                  setSelectedSlot(null);
                }}
                showBench={false}
                showChemBreakdown={false}
                compact
              />
            </div>

            {/* Right: Injury Diagnosis Cards + Dynamic Bench Replacements */}
            <div className="lg:col-span-6 space-y-2.5 sm:space-y-3.5">
              {/* 1. Injury Diagnosis Summary */}
              <div className="space-y-2">
                {alerts.map((alert) => {
                  const { injury } = alert;
                  const onBenchNow = bench.some((p) => p?.id === alert.playerId);
                  const stillOnPitch = starters.some((p) => p?.id === alert.playerId);
                  const moraleDrop = getInjuryMoralePenalty(injury.severity);

                  return (
                    <div
                      key={`${alert.playerId}-${injury.id}`}
                      className={`rounded-lg border bg-canvas p-3 sm:p-3.5 space-y-2 ${
                        onBenchNow ? 'border-emerald-500/40' : 'border-rose-500/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-extrabold whitespace-nowrap ${SEVERITY_BADGE_CLS[injury.severity]}`}
                            >
                              {SEVERITY_LABELS[injury.severity]}
                            </span>
                            {alert.wasAggravated && (
                              <span className="inline-flex items-center gap-0.5 rounded border border-rose-400/45 bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-bold text-rose-200 whitespace-nowrap">
                                <AlertTriangle className="h-3 w-3" />
                                뛰다가 악화
                              </span>
                            )}
                            <span className="hud-chip border-sky-400/40 bg-sky-500/12 text-sky-200">
                              <PixelStatusIcon variant="morale_low" size={10} />
                              사기 {moraleDrop}
                            </span>
                            {onBenchNow && !alert.isStarter ? (
                              <span className="text-[10px] font-extrabold text-slate-300 whitespace-nowrap">
                                벤치 선수
                              </span>
                            ) : onBenchNow ? (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-emerald-300 whitespace-nowrap">
                                <CheckCircle2 className="h-3 w-3" />
                                벤치로 뺌
                              </span>
                            ) : stillOnPitch && !injury.canPlayThrough ? (
                              <span className="text-[10px] font-extrabold text-rose-300 whitespace-nowrap">
                                교체 필요
                              </span>
                            ) : null}
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                            <CountryFlagSvg
                              code={alert.nationalityCode}
                              nationality={alert.nationality}
                              size="sm"
                            />
                            <span className="min-w-0 break-keep text-sm sm:text-base font-extrabold leading-snug text-white">
                              {alert.playerName}
                            </span>
                            <span className="shrink-0 rounded bg-raised px-1.5 py-0.5 text-[10px] font-bold text-slate-300 whitespace-nowrap">
                              {/* v12.88 the slot the player stands in (matches the pitch), not their listed main position */}
                              {(() => {
                                const slotIdx = starters.findIndex((p) => p?.id === alert.playerId);
                                const idx = slotIdx !== -1 ? slotIdx : alert.starterSlotIndex;
                                return (idx !== null && idx !== undefined
                                  ? formCfg.slots[idx]?.subPosition
                                  : null) ?? alert.mainPosition;
                              })()}
                            </span>
                            <span className="shrink-0 font-display text-xs font-bold text-amber-300 tabular-nums whitespace-nowrap">
                              OVR {alert.ovr}
                            </span>
                          </div>
                        </div>

                        <div className="shrink-0 text-right tabular-nums whitespace-nowrap">
                          <div className="text-[10px] text-rose-300/80">결장</div>
                          <div className="font-display text-base font-black text-rose-300 leading-tight">
                            {injury.matchesRemaining}경기
                          </div>
                        </div>
                      </div>

                      <div className="border-t border-line pt-2 text-[11px] space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="min-w-0 font-bold text-slate-200 break-keep">
                            {injury.name}
                          </span>
                          <span className="shrink-0 text-[10px] font-semibold text-slate-400 whitespace-nowrap">
                            {injury.canPlayThrough
                              ? '뛸 수는 있음'
                              : '출전 불가'}
                          </span>
                        </div>
                        {injury.canPlayThrough ? (
                          <p className="text-[10.5px] text-amber-200/90 leading-relaxed break-keep">
                            {alert.isStarter
                              ? `벤치에서 쉬면 ${injury.matchesRemaining}경기 뒤 회복해 원래 자리로 돌아옵니다. 그대로 뛰면`
                              : `벤치에서 쉬면 ${injury.matchesRemaining}경기 뒤 회복합니다. 뛰면`}{' '}
                            <strong className="text-amber-300">
                              OVR이 {Math.abs(injury.playThroughPenalty)} 떨어지고
                            </strong>{' '}
                            4% 확률로 부상이 커집니다.
                          </p>
                        ) : injury.severity === 'severe' ? (
                          <p className="text-[10.5px] text-rose-200/90 leading-relaxed break-keep">
                            {alert.isStarter
                              ? '오래 쉬어야 하는 큰 부상이라 팀 사기도 1 떨어집니다. 벤치로 빼 두면 나은 뒤 원래 자리로 돌아옵니다.'
                              : `오래 쉬어야 하는 큰 부상이라 팀 사기도 1 떨어집니다. ${injury.matchesRemaining}경기 뒤 회복합니다. 바꿀 선발은 없습니다.`}
                          </p>
                        ) : (
                          <p className="text-[10.5px] text-orange-200/90 leading-relaxed break-keep">
                            {alert.isStarter
                              ? `나을 때까지 뛸 수 없습니다. 벤치로 빼 두면 ${injury.matchesRemaining}경기 뒤 원래 자리로 돌아옵니다.`
                              : `나을 때까지 뛸 수 없습니다. ${injury.matchesRemaining}경기 뒤 회복합니다. 바꿀 선발은 없습니다.`}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 2. Candidate Bench Panel (Dynamic Position Fit for Active Target Slot) */}
              <div className="space-y-2.5 border-t border-line pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="hud-title text-xs">벤치에서 고르기</div>
                  {activeTargetSlotIndex !== null && targetSubPosition ? (
                    <span className="min-w-0 break-keep rounded border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                      교체할 자리: {targetSubPosition} (
                      {starters[activeTargetSlotIndex]?.name ?? '빈자리'})
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">
                      선발 선수를 누르면 적합도가 나옵니다
                    </span>
                  )}
                </div>

                {activeTargetSlotIndex !== null && targetSubPosition ? (
                  benchRecommendations.length > 0 ? (
                    <div className="space-y-1.5">
                      {benchRecommendations.map((rec, idx) => {
                        const cond = conditionMap?.[rec.player.id];
                        const injured = isPlayerActivelyInjured(cond);
                        const mTier = cond ? getMoraleTier(cond.morale) : 'normal';
                        const isTopRecommend = idx === 0 && !rec.isUnavailable;
                        const isNewlyInjuredOnBench = highlightedPlayerIds.has(
                          rec.player.id,
                        );

                        return (
                          <div
                            key={rec.player.id}
                            className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 ${
                              isNewlyInjuredOnBench
                                ? 'border-rose-500/35 bg-rose-950/20'
                                : isTopRecommend
                                  ? 'border-emerald-500/45 bg-raised'
                                  : 'border-line bg-raised'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <CountryFlagSvg
                                code={rec.player.nationalityCode}
                                nationality={rec.player.nationality}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-extrabold text-white break-keep">
                                    {rec.player.name}
                                  </span>
                                  {isTopRecommend && (
                                    <span className="text-[10px] font-black text-emerald-300 whitespace-nowrap">
                                      추천
                                    </span>
                                  )}
                                  <span
                                    className={`rounded border px-1.5 py-px text-[10px] font-bold whitespace-nowrap ${FIT_BADGE_CLS[rec.fit]}`}
                                  >
                                    {rec.fitLabel}
                                  </span>
                                  {injured && cond?.injury && (
                                    <PixelStatusIcon
                                      variant="injury"
                                      size={11}
                                      title={getInjuryTooltip(cond.injury)}
                                    />
                                  )}
                                  {mTier === 'ecstatic' && (
                                    <PixelStatusIcon
                                      variant="morale_high"
                                      size={11}
                                      title={`사기 ${getMoraleLabel(cond!.morale)}`}
                                    />
                                  )}
                                  {mTier === 'frozen' && (
                                    <PixelStatusIcon
                                      variant="morale_low"
                                      size={11}
                                      title={`사기 ${getMoraleLabel(cond!.morale)}`}
                                    />
                                  )}
                                </div>
                                <div className="mt-0.5 text-[10px] text-slate-400 tabular-nums">
                                  {formatMainPositions(rec.player) || rec.player.position} · OVR{' '}
                                  <span className="font-bold text-slate-200">
                                    {rec.player.ovr}
                                  </span>
                                  {!rec.isUnavailable && (
                                    <>
                                      {' '}
                                      → {targetSubPosition}에서{' '}
                                      <strong
                                        className={
                                          rec.positionPenalty === 0
                                            ? 'text-emerald-300'
                                            : rec.positionPenalty >= -3
                                              ? 'text-amber-300'
                                              : 'text-orange-300'
                                        }
                                      >
                                        {rec.effectiveScore}
                                      </strong>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            {rec.isUnavailable ? (
                              <span className="shrink-0 text-[10px] font-bold tabular-nums text-rose-300 whitespace-nowrap">
                                결장 {cond?.injury?.matchesRemaining ?? 0}경기
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleBenchQuickSwap(rec.benchIndex)}
                                className="btn-ghost shrink-0 min-h-9 border-emerald-400/50 px-2.5 py-1.5 text-[11px] text-emerald-200 hover:bg-emerald-500/10"
                              >
                                <ArrowLeftRight className="h-3 w-3" />
                                {targetSubPosition} 투입
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="empty-state">
                      이 자리에 넣을 벤치 선수가 없습니다.
                    </p>
                  )
                ) : (
                  <div className="space-y-1.5">
                    {bench
                      .filter((p): p is Player => p !== null)
                      .map((bp) => {
                        const cond = conditionMap?.[bp.id];
                        const injured = isPlayerActivelyInjured(cond);
                        const unavailable = isPlayerUnavailable(cond);
                        return (
                          <div
                            key={bp.id}
                            className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 ${
                              highlightedPlayerIds.has(bp.id)
                                ? 'border-rose-500/35 bg-rose-950/20'
                                : 'border-line bg-raised'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <CountryFlagSvg
                                code={bp.nationalityCode}
                                nationality={bp.nationality}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="min-w-0 text-xs font-extrabold text-white break-keep">
                                    {bp.name}
                                  </span>
                                  <span className="shrink-0 rounded bg-hover px-1.5 py-px text-[10px] font-bold text-slate-300 whitespace-nowrap">
                                    {formatMainPositions(bp) || bp.position}
                                  </span>
                                  {injured && cond?.injury && (
                                    <PixelStatusIcon
                                      variant="injury"
                                      size={11}
                                      title={getInjuryTooltip(cond.injury)}
                                    />
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-400 tabular-nums">
                                  OVR <span className="font-bold text-slate-200">{bp.ovr}</span>
                                </div>
                              </div>
                            </div>
                            {unavailable && (
                              <span className="shrink-0 text-[10px] font-bold tabular-nums text-rose-300 whitespace-nowrap">
                                결장 {cond?.injury?.matchesRemaining ?? 0}경기
                              </span>
                            )}
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="modal-footer shrink-0 flex-wrap justify-between sm:px-5">
          <div className="text-[11px] min-w-0 break-keep">
            {remainingUnavailableStarters.length > 0 ? (
              <span className="inline-flex items-start gap-1.5 font-bold text-rose-300">
                <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0">
                  못 뛰는 선수가 선발에 있습니다: {remainingUnavailableStarters.map((a) => a.playerName).join(', ')}
                  {coveredText && (
                    <span className="block font-semibold text-amber-200">그대로 닫으면 {coveredText}</span>
                  )}
                  {uncoveredNames.length > 0 && (
                    <span className="block font-semibold text-amber-200">
                      대신 뛸 벤치 선수가 없어 다친 채로 나섭니다: {uncoveredNames.join(', ')}
                    </span>
                  )}
                </span>
              </span>
            ) : subbedOutStarterAlerts.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {subbedOutStarterAlerts.map((a) => a.playerName).join(', ')} · 나으면 원래 자리로 돌아옵니다
              </span>
            ) : (
              <span className="text-slate-400">선발 그대로</span>
            )}
          </div>

          <button
            type="button"
            onClick={handleConfirm}
            className={`ml-auto min-h-9 shrink-0 px-5 py-2 text-xs ${
              remainingUnavailableStarters.length > 0
                ? 'btn-ghost border-amber-400/50 text-amber-200'
                : 'btn-primary'
            }`}
          >
            {remainingUnavailableStarters.length > 0
              ? '교체 없이 닫기'
              : '이 라인업으로 계속'}
          </button>
        </div>
      </div>
    </div>
  );
}
