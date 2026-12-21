import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  UserCog,
  Wand2,
} from 'lucide-react';
import { useState } from 'react';
import { FORMATION_LIST, FORMATIONS, formatFormationShort } from '../../data/formations';
import { evaluatePositionFit } from '../../engine/positionEngine';
import { TACTIC_LIST } from '../../engine/tacticEngine';
import { useGame } from '../../store/GameContext';
import type { Player, SubPosition } from '../../types/player';
import { MAX_INDIVIDUAL_ROLES } from '../../types/tactics';
import { formatDecimal1 } from '../../utils/numberFormat';
import { ManagerTraitBadgeCard } from '../common/ManagerTraitBadgeCard';
import { PitchBoard } from '../common/PitchBoard';
import type { SlotRef } from '../common/PitchBoard';
import { PlayerTacticsPanel } from '../tactics/PlayerTacticsPanel';

interface MarketSquadTacticsTabProps {
  embedded?: boolean;
  onInspectPlayer?: (player: Player, slotSubPosition?: SubPosition) => void;
}

/**
 * In-market [스쿼드 · 전술] tab shared by both Winter Transfer Market (`TransferMarketModal`)
 * and Offseason Summer Transfer Market (`OffseasonWizard` Step 4).
 * Lets the manager switch formations, swap starters/bench (including empty slots), adjust tactics,
 * and verify live OVR & team chemistry without leaving the transfer market.
 */
export function MarketSquadTacticsTab({
  embedded = false,
  onInspectPlayer,
}: MarketSquadTacticsTabProps) {
  const {
    state,
    chemistry,
    ratings,
    changeFormation,
    autoOptimizeLineup,
    setDefaultTactic,
    swapSquadPositions,
    setPlayerIndividualRole,
    setFocalPoint,
    setSetPieceTaker,
    setSubstitutionPolicy,
    resetPlayerTactics,
  } = useGame();

  const [selectedSlot, setSelectedSlot] = useState<SlotRef | null>(null);
  const [playerTacticsOpen, setPlayerTacticsOpen] = useState(false);
  const [rolePickerPlayerId, setRolePickerPlayerId] = useState<string | null>(
    null,
  );

  const activeTactic = state.season?.defaultTactic ?? state.defaultTactic;
  const staffCoachId =
    state.dynasty?.offseason?.selectedStaffCoachId ??
    state.season?.staffCoach?.hiredCoachId ??
    null;
  const adaptationMatches = state.season?.playerAdaptationMatches ?? undefined;

  const totalPlayers =
    state.starters.filter(Boolean).length + state.bench.filter(Boolean).length;
  const gkCount = [...state.starters, ...state.bench].filter(
    (p) => p?.position === 'GK',
  ).length;
  const formationSlots = FORMATIONS[state.formation].slots;

  const handleSlotClick = (area: 'starter' | 'bench', index: number) => {
    const clicked =
      area === 'starter' ? state.starters[index] : state.bench[index];

    if (!selectedSlot) {
      if (!clicked) return;
      setSelectedSlot({ area, index });
      return;
    }

    if (selectedSlot.area === area && selectedSlot.index === index) {
      setSelectedSlot(null);
      return;
    }

    swapSquadPositions(selectedSlot, { area, index });
    setSelectedSlot(null);
  };

  const selectedPlayer = selectedSlot
    ? selectedSlot.area === 'starter'
      ? state.starters[selectedSlot.index]
      : state.bench[selectedSlot.index]
    : null;

  return (
    <div
      className={
        embedded
          ? 'block h-auto max-h-none overflow-visible touch-pan-y lg:flex-1 lg:min-h-0 lg:overflow-y-auto'
          : 'modal-scroll block flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y'
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,52%)_minmax(0,48%)] lg:items-start gap-0">
      {/* Left: Interactive PitchBoard (formation + starters + bench + live synergy lines) */}
      <div className="p-3.5 sm:p-4 pb-6 lg:border-r border-white/[0.07] space-y-2.5 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#0a1019] px-3 py-2 text-[11px]">
          <div className="flex items-center gap-2 min-w-0">
            <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            {selectedPlayer ? (
              <span className="font-bold text-emerald-200 truncate">
                <strong className="text-white">{selectedPlayer.name}</strong> 선택 · 바꿀 자리를 고르세요
              </span>
            ) : (
              <span className="text-slate-300 truncate">
                두 선수를 차례로 선택하거나 드래그해 자리 교체
              </span>
            )}
          </div>
          {selectedSlot && (
            <button
              type="button"
              onClick={() => setSelectedSlot(null)}
              className="rounded border border-white/[0.12] bg-white/[0.04] px-2 py-0.5 text-[10px] font-bold text-slate-300 hover:text-white whitespace-nowrap cursor-pointer"
            >
              선택 해제
            </button>
          )}
        </div>

        <PitchBoard
          formation={state.formation}
          starters={state.starters}
          bench={state.bench}
          chemistry={chemistry}
          managerTraitId={state.manager.traitId}
          tactic={activeTactic}
          playerTactics={state.playerTactics}
          staffCoachId={staffCoachId}
          adaptationMatches={adaptationMatches}
          selectedSlot={selectedSlot}
          onSlotClick={handleSlotClick}
          onSlotSwap={(from, to) => {
            swapSquadPositions(from, to);
            setSelectedSlot(null);
          }}
          onStarterRoleChipClick={(player) => {
            setPlayerTacticsOpen(true);
            setRolePickerPlayerId(player.id);
          }}
          onInspectPlayer={onInspectPlayer}
          compact={false}
          hideTopHeader
          showBench
          showChemBreakdown={false}
          showChemLegend
          showManagerFitStrip
          showStaffCoachBadge={Boolean(staffCoachId)}
        />
      </div>

      {/* Right: Real-Time Team Ratings, Formation Picker, Tactic Selector & Quick Actions */}
      <div className="p-3.5 sm:p-4 pb-6 bg-[#0c131f] space-y-3.5 border-t lg:border-t-0 border-white/[0.07] min-w-0">
        {/* Live Team Strength Strip */}
        <div className="rounded-lg border border-white/[0.08] bg-[#0a1019] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="text-xs font-extrabold text-white whitespace-nowrap">
                실시간 팀 전력 · 케미스트리
              </span>
              <span className="rounded border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-bold text-slate-300 tabular-nums whitespace-nowrap">
                {totalPlayers}명 · GK {gkCount}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                autoOptimizeLineup();
                setSelectedSlot(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/40 bg-emerald-500/[0.14] px-2.5 py-1 text-[11px] font-extrabold text-emerald-100 hover:bg-emerald-500/[0.24] whitespace-nowrap cursor-pointer"
            >
              <Wand2 className="w-3 h-3" />
              빠른 최적 선발
            </button>
          </div>

          <div className="grid grid-cols-5 gap-1.5 text-center tabular-nums">
            <div className="rounded-md border border-emerald-400/25 bg-emerald-500/[0.08] px-1.5 py-1.5">
              <div className="text-[9px] font-bold text-emerald-300/80">선발 OVR</div>
              <div className="mt-0.5 text-sm font-black text-emerald-200 leading-none">
                {formatDecimal1(ratings.rawOvr)}
              </div>
            </div>
            <div className="rounded-md border border-white/[0.07] bg-[#101826] px-1.5 py-1.5">
              <div className="text-[9px] font-bold text-slate-500">ATT</div>
              <div className="mt-0.5 text-sm font-black text-white leading-none">
                {formatDecimal1(ratings.effectiveAtt)}
              </div>
            </div>
            <div className="rounded-md border border-white/[0.07] bg-[#101826] px-1.5 py-1.5">
              <div className="text-[9px] font-bold text-slate-500">MID</div>
              <div className="mt-0.5 text-sm font-black text-white leading-none">
                {formatDecimal1(ratings.effectiveMid)}
              </div>
            </div>
            <div className="rounded-md border border-white/[0.07] bg-[#101826] px-1.5 py-1.5">
              <div className="text-[9px] font-bold text-slate-500">DEF</div>
              <div className="mt-0.5 text-sm font-black text-white leading-none">
                {formatDecimal1(ratings.effectiveDef)}
              </div>
            </div>
            <div className="rounded-md border border-sky-400/25 bg-sky-500/[0.08] px-1.5 py-1.5">
              <div className="text-[9px] font-bold text-sky-300/80">팀 케미</div>
              <div className="mt-0.5 text-sm font-black text-sky-200 leading-none">
                {chemistry.total}
              </div>
            </div>
          </div>
        </div>

        {/* Formation Selector */}
        <div className="rounded-lg border border-white/[0.08] bg-[#0a1019] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-extrabold text-slate-200 whitespace-nowrap">
              포메이션 변경
            </span>
            <span className="text-[10.5px] font-bold text-emerald-300 whitespace-nowrap">
              현재 {formatFormationShort(state.formation)}
            </span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
            {FORMATION_LIST.map((f) => {
              const active = state.formation === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    changeFormation(f.id);
                    setSelectedSlot(null);
                  }}
                  className={`flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-extrabold tabular-nums whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'border-emerald-400/60 bg-emerald-500/[0.16] text-emerald-100'
                      : 'border-white/[0.08] bg-[#101826] text-slate-300 hover:border-white/[0.18] hover:text-white'
                  }`}
                >
                  {active && <Check className="w-3 h-3 text-emerald-300 shrink-0" />}
                  <span>{formatFormationShort(f.id)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Default Tactic Selector */}
        <div className="rounded-lg border border-white/[0.08] bg-[#0a1019] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-extrabold text-slate-200 whitespace-nowrap">
              기본 전술 설정
            </span>
            <span className="text-[10px] text-slate-400 whitespace-nowrap">
              즉시 저장 · 다음 경기 반영
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {TACTIC_LIST.map((t) => {
              const active = activeTactic === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDefaultTactic(t.id)}
                  className={`rounded-md border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-sky-400/60 bg-sky-500/[0.16] text-white'
                      : 'border-white/[0.08] bg-[#101826] text-slate-300 hover:border-white/[0.18] hover:text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-extrabold truncate">
                      {t.shortName}
                    </span>
                    {active && <Check className="w-3 h-3 text-sky-300 shrink-0" />}
                  </div>
                  <div className="mt-0.5 text-[9.5px] text-slate-400 line-clamp-1">
                    {t.description}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Collapsible Player-Centric Tactics (Roles · Focal Point · Set-Piece · Subs) */}
        <div className="rounded-lg border border-line bg-canvas p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <UserCog className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span className="text-[11.5px] font-extrabold text-slate-200 whitespace-nowrap">
                선수 중심 전술
              </span>
              <span className="hud-chip border-sky-400/35 bg-sky-500/12 text-sky-200 tabular-nums whitespace-nowrap">
                역할 {state.playerTactics?.individualRoles.length ?? 0}/{MAX_INDIVIDUAL_ROLES}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPlayerTacticsOpen((prev) => !prev)}
              className="btn-ghost min-h-7 gap-1 px-2 py-0.5 text-[10.5px] border-sky-400/35 text-sky-200 hover:bg-sky-500/10 whitespace-nowrap"
            >
              <span>{playerTacticsOpen ? '접기' : '역할·키커·교체 설정'}</span>
              {playerTacticsOpen ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          </div>
          {playerTacticsOpen && (
            <PlayerTacticsPanel
              playerTactics={state.playerTactics}
              starters={state.starters}
              formation={state.formation}
              activeTactic={activeTactic}
              managerTraitId={state.manager.traitId}
              roleFamiliarity={state.season?.roleFamiliarity}
              externalPickerPlayerId={rolePickerPlayerId}
              onClearExternalPicker={() => setRolePickerPlayerId(null)}
              focusedPlayerIds={state.season?.focusedDevelopmentPlayerIds}
              onSetPlayerIndividualRole={setPlayerIndividualRole}
              onSetFocalPoint={setFocalPoint}
              onSetSetPieceTaker={setSetPieceTaker}
              onSetSubstitutionPolicy={setSubstitutionPolicy}
              onResetPlayerTactics={resetPlayerTactics}
            />
          )}
        </div>

        {/* Manager Trait Card */}
        {state.manager.traitId && (
          <ManagerTraitBadgeCard
            traitId={state.manager.traitId}
            compact
          />
        )}

        {/* Quick Starter Slot Summary */}
        <div className="rounded-lg border border-white/[0.07] bg-[#0a1019] p-3 space-y-1.5">
          <div className="text-[11px] font-extrabold text-slate-300">
            선발 11인 포지션 슬롯 ({state.formation})
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1 text-[10.5px]">
            {formationSlots.map((slot, idx) => {
              const p = state.starters[idx];
              const fit = p
                ? evaluatePositionFit(p, slot.subPosition, state.manager.traitId, slot.alternateSubPositions)
                : null;
              const isSelected =
                selectedSlot?.area === 'starter' && selectedSlot.index === idx;
              return (
                <button
                  key={`${slot.label}-${idx}`}
                  type="button"
                  onClick={() => handleSlotClick('starter', idx)}
                  className={`flex items-center justify-between gap-1 rounded border px-2 py-1 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-emerald-400/70 bg-emerald-500/20 text-white'
                      : 'border-white/[0.06] bg-[#101826] text-slate-300 hover:border-white/[0.15]'
                  }`}
                >
                  <span className="font-extrabold text-slate-400 shrink-0 w-7">
                    {slot.label}
                  </span>
                  <span className="truncate font-semibold flex-1">
                    {p ? p.name : '빈 슬롯'}
                  </span>
                  <span
                    title={fit && fit.penalty < 0 ? `기본 ${p?.ovr} · ${fit.label} ${fit.penalty}` : undefined}
                    className={`font-black tabular-nums shrink-0 ${
                      fit && fit.penalty < 0
                        ? fit.fit === 'secondary'
                          ? 'text-amber-300/90'
                          : 'text-rose-300'
                        : 'text-white'
                    }`}
                  >
                    {fit ? fit.effectiveOvr : '—'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}
