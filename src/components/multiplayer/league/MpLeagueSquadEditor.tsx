import { ArrowLeftRight, Check, Dumbbell, Wand2, X, Zap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FORMATION_LIST } from '../../../data/formations';
import { MANAGER_TRAITS } from '../../../data/managerTraits';
import {
  isEligibleForFocusedDevelopment,
  MAX_FOCUSED_DEVELOPMENT_PLAYERS,
} from '../../../engine/awakeningEngine';
import { calculateChemistry, calculateTeamRatings } from '../../../engine/chemistryEngine';
import {
  optimizeBestLineup,
  remapStartersForFormation,
} from '../../../engine/lineupOptimizer';
import { TACTIC_LIST } from '../../../engine/tacticEngine';
import {
  evaluateTacticalExposure,
  EXPOSURE_DANGER_THRESHOLD,
  EXPOSURE_WARNING_THRESHOLD,
} from '../../../engine/tacticalAdaptationEngine';
import { useBodyScrollLock } from '../../../hooks/useBodyScrollLock';
import type { PlayerConditionMap } from '../../../types/condition';
import type {
  AwakeningPremonitionRecord,
  FormationId,
  ManagerAvatarConfig,
  ManagerTraitId,
  StaffCoachId,
  TacticalHistoryEntry,
  UserClubProfile,
} from '../../../types/game';
import type { TacticId } from '../../../types/league';
import type { MpSquadInput } from '../../../types/mpLeague';
import type {
  Player,
  PlayerAwakeningRecord,
  SubPosition,
} from '../../../types/player';
import { ManagerTraitBadgeCard } from '../../common/ManagerTraitBadgeCard';
import { PitchBoard } from '../../common/PitchBoard';
import type { SlotRef } from '../../common/PitchBoard';
import { PlayerDetailModal } from '../../common/PlayerDetailModal';
import { StaffCoachBadge } from '../../common/StaffCoachBadge';
import { TrainingGroundTab } from '../../league/TrainingGroundTab';

interface MpLeagueSquadEditorProps {
  squad: MpSquadInput;
  managerTraitId: ManagerTraitId;
  conditions: PlayerConditionMap;
  staffCoachId?: StaffCoachId | null;
  ffpChemPenalty?: number;
  tacticalHistory?: readonly TacticalHistoryEntry[];
  userClub?: UserClubProfile;
  managerName?: string;
  managerAvatar?: ManagerAvatarConfig;
  focusedPlayerIds?: string[];
  awakeningProgressByPlayerId?: Record<string, number>;
  awakeningPremonitions?: Record<string, AwakeningPremonitionRecord>;
  awakenedPlayers?: Record<string, PlayerAwakeningRecord>;
  playerAdaptationMatches?: Record<string, number>;
  initialTab?: 'pitch' | 'training';
  onToggleFocusedPlayer?: (playerId: string) => void;
  onSave: (next: MpSquadInput) => void;
  onClose: () => void;
}

export function MpLeagueSquadEditor({
  squad,
  managerTraitId,
  conditions,
  staffCoachId = null,
  ffpChemPenalty = 0,
  tacticalHistory,
  userClub,
  managerName,
  managerAvatar,
  focusedPlayerIds = [],
  awakeningProgressByPlayerId = {},
  awakeningPremonitions = {},
  awakenedPlayers = {},
  playerAdaptationMatches,
  initialTab = 'pitch',
  onToggleFocusedPlayer,
  onSave,
  onClose,
}: MpLeagueSquadEditorProps) {
  useBodyScrollLock(true);
  const [activeTab, setActiveTab] = useState<'pitch' | 'training'>(initialTab);
  const [formation, setFormation] = useState<FormationId>(squad.formation);
  const [tactic, setTactic] = useState<TacticId>(squad.tactic);
  const [starters, setStarters] = useState<(Player | null)[]>(() => [...squad.starters]);
  const [bench, setBench] = useState<(Player | null)[]>(() => [...squad.bench]);
  const [selected, setSelected] = useState<SlotRef | null>(null);
  const [inspected, setInspected] = useState<{
    player: Player;
    slotSubPosition?: SubPosition;
  } | null>(null);

  // Optimistic local focus list so toggling in TrainingGroundTab feels instant before host rev round-trip
  const [optimisticFocus, setOptimisticFocus] = useState<{
    baseKey: string;
    ids: string[];
  } | null>(null);
  const serverFocusKey = focusedPlayerIds.join('|');
  const effectiveFocusedIds =
    optimisticFocus && optimisticFocus.baseKey === serverFocusKey
      ? optimisticFocus.ids
      : focusedPlayerIds;

  const handleToggleFocus = (pid: string) => {
    if (!onToggleFocusedPlayer) return;
    const current = effectiveFocusedIds;
    let next: string[];
    if (current.includes(pid)) {
      next = current.filter((id) => id !== pid);
    } else {
      if (current.length >= MAX_FOCUSED_DEVELOPMENT_PLAYERS) return;
      const target = [...starters, ...bench].find((p) => p?.id === pid);
      if (!isEligibleForFocusedDevelopment(target, awakenedPlayers)) return;
      next = [...current, pid];
    }
    setOptimisticFocus({ baseKey: serverFocusKey, ids: next });
    onToggleFocusedPlayer(pid);
  };

  const premonitionPlayerIds = useMemo(
    () => Object.keys(awakeningPremonitions),
    [awakeningPremonitions],
  );

  const chemistry = useMemo(
    () =>
      calculateChemistry(formation, starters, tactic, managerTraitId, undefined, {
        staffCoachId,
        ffpChemPenalty,
        adaptationMatches: playerAdaptationMatches,
      }),
    [
      formation,
      starters,
      tactic,
      managerTraitId,
      staffCoachId,
      ffpChemPenalty,
      playerAdaptationMatches,
    ],
  );
  const ratings = useMemo(
    () =>
      calculateTeamRatings(
        formation,
        starters.filter((p): p is Player => p !== null),
        chemistry.total,
        managerTraitId,
        chemistry.slotSynergies,
        tactic,
        staffCoachId,
      ),
    [formation, starters, chemistry, managerTraitId, tactic, staffCoachId],
  );

  const tacticalExposure = useMemo(() => {
    if (!tacticalHistory || tacticalHistory.length === 0) return null;
    return evaluateTacticalExposure({
      history: tacticalHistory,
      formation,
      tactic,
      staffCoachId,
      managerTraitId,
    });
  }, [tacticalHistory, formation, tactic, staffCoachId, managerTraitId]);

  const swap = (from: SlotRef, to: SlotRef) => {
    if (from.area === to.area && from.index === to.index) return;
    const nextS = [...starters];
    const nextB = [...bench];
    const pA = from.area === 'starter' ? nextS[from.index] : nextB[from.index];
    const pB = to.area === 'starter' ? nextS[to.index] : nextB[to.index];
    if (from.area === 'starter') nextS[from.index] = pB;
    else nextB[from.index] = pB;
    if (to.area === 'starter') nextS[to.index] = pA;
    else nextB[to.index] = pA;
    setStarters(nextS);
    setBench(nextB);
  };

  const handleSlotClick = (area: 'starter' | 'bench', index: number) => {
    if (!selected) {
      setSelected({ area, index });
      return;
    }
    if (selected.area === area && selected.index === index) {
      setSelected(null);
      return;
    }
    swap(selected, { area, index });
    setSelected(null);
  };

  const handleSave = () => {
    const cleanS = starters.filter((p): p is Player => p !== null);
    const cleanB = bench.filter((p): p is Player => p !== null);
    if (cleanS.length !== 11 || cleanB.length !== 5) return;
    onSave({ managerTraitId, formation, tactic, starters: cleanS, bench: cleanB });
  };

  const inspectPlayerById = (pid: string) => {
    const foundStarterIdx = starters.findIndex((p) => p?.id === pid);
    if (foundStarterIdx >= 0 && starters[foundStarterIdx]) {
      setInspected({ player: starters[foundStarterIdx]! });
      return;
    }
    const foundBench = bench.find((p) => p?.id === pid);
    if (foundBench) setInspected({ player: foundBench });
  };

  return (
    <div className="modal-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 p-2 sm:p-4">
      <div className="modal-panel flex w-full max-w-3xl max-h-[92dvh] flex-col overflow-hidden rounded-2xl border border-slate-700/85 bg-[#0e141d] shadow-2xl">
        {/* Top Header — matches single-player SquadManagerModal with real-time A / M / D on top right */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-[#0b1018] px-2.5 py-2 sm:px-4 sm:py-2.5">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2 text-xs">
            <span className="text-sm font-extrabold text-white whitespace-nowrap">
              스쿼드 · 전술
            </span>
            <span className="rounded border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-bold text-emerald-300 tabular-nums whitespace-nowrap">
              케미 {chemistry.total} ({chemistry.chemistryOvrBonus >= 0 ? '+' : ''}
              {chemistry.chemistryOvrBonus.toFixed(1)})
            </span>
            <span className="rounded border border-sky-400/30 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-bold text-sky-200 whitespace-nowrap">
              다음 경기부터 적용
            </span>
            {tacticalExposure &&
              tacticalExposure.exposureScore >= EXPOSURE_WARNING_THRESHOLD && (
                <span
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                    tacticalExposure.exposureScore >= EXPOSURE_DANGER_THRESHOLD
                      ? 'border-rose-500/45 bg-rose-500/15 text-rose-200'
                      : 'border-amber-400/40 bg-amber-500/12 text-amber-200'
                  }`}
                >
                  노출 {tacticalExposure.exposureScore}%
                </span>
              )}
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
            <span
              id="mp-squad-line-ovr"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0e141d] px-2 py-1 sm:px-2.5 text-[11px] sm:text-xs font-bold text-slate-300 tabular-nums whitespace-nowrap"
            >
              <Zap className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              A <strong className="text-white">{ratings.effectiveAtt}</strong> / M{' '}
              <strong className="text-white">{ratings.effectiveMid}</strong> / D{' '}
              <strong className="text-white">{ratings.effectiveDef}</strong>
            </span>
            <button
              id="mpl-save-squad-btn"
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 sm:px-3.5 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              저장
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="rounded-lg border border-slate-800 bg-[#111822] p-1.5 text-slate-400 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sub-tab Switcher: Pitch/Tactics vs Training Ground */}
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-slate-800/80 bg-[#0b1018] px-2.5 py-1.5 sm:px-4 min-w-0">
          <button
            type="button"
            onClick={() => setActiveTab('pitch')}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 sm:px-3 py-1 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'pitch'
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                : 'border-slate-800 bg-[#111822] text-slate-400 hover:text-slate-200'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
            피치 · 전술
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('training')}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 sm:px-3 py-1 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'training'
                ? 'border-teal-400/55 bg-teal-500/18 text-teal-200'
                : 'border-slate-800 bg-[#111822] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Dumbbell className="w-3.5 h-3.5 shrink-0" />
            훈련장
            <span className="rounded bg-slate-900/90 px-1 py-px text-[10px] font-black text-teal-300 tabular-nums">
              {effectiveFocusedIds.length}/{MAX_FOCUSED_DEVELOPMENT_PLAYERS}
            </span>
            {premonitionPlayerIds.length > 0 && (
              <span className="rounded bg-violet-500/25 border border-violet-400/50 px-1 py-px text-[9.5px] font-black text-cyan-200">
                ⚡꿈틀
              </span>
            )}
          </button>
        </div>

        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-3 sm:p-4 space-y-3">
          {activeTab === 'training' ? (
            <TrainingGroundTab
              starters={starters}
              bench={bench}
              formation={formation}
              chemistry={chemistry}
              managerTraitId={managerTraitId}
              managerName={managerName}
              managerAvatar={managerAvatar}
              userClub={userClub}
              staffCoachId={staffCoachId}
              focusedPlayerIds={effectiveFocusedIds}
              awakeningProgressByPlayerId={awakeningProgressByPlayerId}
              awakeningPremonitions={awakeningPremonitions}
              awakenedPlayers={awakenedPlayers}
              allPlayerStats={{}}
              currentSeasonNumber={1}
              isMultiplayer
              editLocked={!onToggleFocusedPlayer}
              onToggleFocusedPlayer={handleToggleFocus}
              onInspectPlayer={inspectPlayerById}
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <ManagerTraitBadgeCard
                    traitId={managerTraitId}
                    starters={starters}
                    tactic={tactic}
                    formation={formation}
                    compact
                  />
                </div>
                {staffCoachId && (
                  <StaffCoachBadge
                    coachId={staffCoachId}
                    activeTactic={tactic}
                    compact
                  />
                )}
              </div>

              {/* Formation & Tactic Controls — identical to single-player SquadManagerModal */}
              <div className="rounded-xl border border-slate-800 bg-[#0b1018] p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-400">포메이션</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(null);
                      const opt = optimizeBestLineup(starters, bench, formation, tactic, managerTraitId);
                      setStarters(opt.starters);
                      setBench(opt.bench);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Wand2 className="w-3 h-3" />
                    빠른 선발
                  </button>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
                  {FORMATION_LIST.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setSelected(null);
                        setStarters((prev) =>
                          remapStartersForFormation(prev, formation, f.id, managerTraitId),
                        );
                        setFormation(f.id);
                      }}
                      className={`rounded-lg border py-1.5 px-1 text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer truncate ${
                        formation === f.id
                          ? 'border-sky-400/55 bg-sky-500/18 text-white'
                          : 'border-slate-800 bg-[#111822] text-slate-400 hover:border-slate-600 hover:text-slate-200'
                      }`}
                    >
                      {f.id === '4-4-2-diamond' ? '4-4-2◇' : f.id === '3-5-2-dm' ? '3-5-2 DM' : f.id}
                    </button>
                  ))}
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-semibold text-slate-400">기본 전술</div>
                  <div className="grid grid-cols-5 gap-1">
                    {TACTIC_LIST.map((t) => {
                      const isMgrPreferred =
                        MANAGER_TRAITS[managerTraitId]?.synergyTactic === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          title={isMgrPreferred ? `${t.name} · 감독 추천 전술` : t.name}
                          onClick={() => setTactic(t.id)}
                          className={`min-w-0 rounded-lg border px-0.5 py-1.5 text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer truncate ${
                            tactic === t.id
                              ? 'border-emerald-400/55 bg-emerald-500/18 text-white'
                              : isMgrPreferred
                                ? 'border-slate-700 bg-[#111822] text-slate-200 hover:border-slate-500 hover:text-white'
                                : 'border-slate-800 bg-[#111822] text-slate-400 hover:border-slate-600 hover:text-slate-200'
                          }`}
                        >
                          {isMgrPreferred && (
                            <span className="text-amber-300 mr-0.5">★</span>
                          )}
                          {t.shortName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Pitch Controls Strip — identical to SquadManagerModal */}
              <div className="mx-auto w-full max-w-[520px] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-300">
                    <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    {selected ? '교체할 선수를 클릭하세요' : '클릭·드래그 교환 / 우클릭·ⓘ 상세'}
                  </span>
                  <span className="text-[11px] font-bold text-slate-400 tabular-nums whitespace-nowrap">
                    OVR {Math.round(ratings.ovr)}
                  </span>
                </div>

                <PitchBoard
                  formation={formation}
                  starters={starters}
                  bench={bench}
                  chemistry={chemistry}
                  managerTraitId={managerTraitId}
                  staffCoachId={staffCoachId}
                  tactic={tactic}
                  conditionByPlayerId={conditions}
                  focusedPlayerIds={effectiveFocusedIds}
                  premonitionPlayerIds={premonitionPlayerIds}
                  adaptationMatches={playerAdaptationMatches}
                  isolateFromGameContext
                  selectedSlot={selected}
                  onSlotClick={handleSlotClick}
                  onSlotSwap={swap}
                  onInspectPlayer={(player, slotSubPosition) =>
                    setInspected({ player, slotSubPosition })
                  }
                  showBench
                  showChemBreakdown
                  compact
                />
              </div>
            </>
          )}
        </div>
      </div>

      {inspected && (
        <PlayerDetailModal
          player={inspected.player}
          slotSubPosition={inspected.slotSubPosition}
          slotSynergy={
            Object.values(chemistry.slotSynergies).find(
              (s) => s.playerId === inspected.player.id,
            ) ?? null
          }
          managerTraitId={managerTraitId}
          condition={conditions[inspected.player.id] ?? null}
          ignoreSeasonCondition
          adaptationMatchesRemaining={playerAdaptationMatches?.[inspected.player.id] ?? 0}
          focusedPlayerIdsOverride={effectiveFocusedIds}
          awakeningPremonitionsOverride={awakeningPremonitions}
          awakenedPlayersOverride={awakenedPlayers}
          onToggleFocusedPlayerOverride={onToggleFocusedPlayer ? handleToggleFocus : undefined}
          onClose={() => setInspected(null)}
        />
      )}
    </div>
  );
}
