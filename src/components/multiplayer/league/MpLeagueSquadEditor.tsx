import { ArrowLeftRight, Check, Wand2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { applyPlayerTacticsEdit, playerTacticsSignature, sanitizeMpPlayerTactics, sanitizeMpTeamStyle } from '../../../engine/mpTacticsSync';
import type { PlayerTacticsEdit } from '../../../engine/mpTacticsSync';
import { setTeamStyleAxisLevel } from '../../../engine/teamStyleEngine';
import type { PlayerTacticsConfig, TeamStyleTweaks } from '../../../types/tactics';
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
import { InjuryCoverLine } from '../../common/InjuryCoverLine';
import { PitchBoard } from '../../common/PitchBoard';
import type { SlotRef } from '../../common/PitchBoard';
import { PlayerDetailModal } from '../../common/PlayerDetailModal';
import { StaffCoachBadge } from '../../common/StaffCoachBadge';
import { TrainingGroundTab } from '../../league/TrainingGroundTab';
import { TwoTapConfirmButton } from '../../common/TwoTapConfirmButton';
import { PlayerTacticsPanel } from '../../tactics/PlayerTacticsPanel';
import { TeamStylePanel } from '../../tactics/TeamStylePanel';
import { formatDecimal1 } from '../../../utils/numberFormat';
import { starterAverageOvr } from '../../../utils/teamOvr';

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
  initialTab?: 'pitch' | 'roles' | 'training';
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
  const [activeTab, setActiveTab] = useState<'pitch' | 'roles' | 'training'>(initialTab);
  const [formation, setFormation] = useState<FormationId>(squad.formation);
  const [tactic, setTactic] = useState<TacticId>(squad.tactic);
  const [starters, setStarters] = useState<(Player | null)[]>(() => [...squad.starters]);
  const [bench, setBench] = useState<(Player | null)[]>(() => [...squad.bench]);
  // v12.77 individual roles and team style, saved with the squad (the same rules as single player)
  const [playerTactics, setPlayerTactics] = useState<PlayerTacticsConfig | null>(
    () => squad.playerTactics ?? null,
  );
  const [teamStyle, setTeamStyle] = useState<TeamStyleTweaks | null>(() => squad.teamStyle ?? null);
  const editPlayerTactics = (edit: PlayerTacticsEdit) =>
    setPlayerTactics((prev) =>
      applyPlayerTacticsEdit(prev, edit, starters, bench, { includeBench: true }),
    );
  const roleCount = playerTactics?.individualRoles.length ?? 0;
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
    onSave({
      managerTraitId,
      formation,
      tactic,
      starters: cleanS,
      bench: cleanB,
      playerTactics: sanitizeMpPlayerTactics(playerTactics, cleanS, cleanB, { includeBench: true }),
      teamStyle: sanitizeMpTeamStyle(teamStyle),
    });
  };

  // v12.77 closing with unsaved changes asks once in place
  const idsOf = (list: readonly (Player | null)[]) => list.map((p) => p?.id ?? '').join('|');
  const isDirty =
    formation !== squad.formation ||
    tactic !== squad.tactic ||
    idsOf(starters) !== idsOf(squad.starters) ||
    idsOf(bench) !== idsOf(squad.bench) ||
    playerTacticsSignature(playerTactics) !== playerTacticsSignature(squad.playerTactics) ||
    JSON.stringify(sanitizeMpTeamStyle(teamStyle)) !==
      JSON.stringify(sanitizeMpTeamStyle(squad.teamStyle));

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
    <div className="modal-backdrop fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4">
      <div className="modal-panel flex w-full max-w-3xl max-h-[92dvh] flex-col overflow-hidden">
        {/* Top Header — matches single-player SquadManagerModal with real-time A / M / D on top right */}
        <div className="modal-header shrink-0 flex-wrap gap-2 px-2.5 py-2 sm:px-4 sm:py-2.5">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2 text-xs">
            <span className="modal-title whitespace-nowrap">
              스쿼드 · 전술
            </span>
            <span className="hud-chip text-[11px] border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
              케미 {chemistry.total} ({chemistry.chemistryOvrBonus >= 0 ? '+' : ''}
              {chemistry.chemistryOvrBonus.toFixed(1)})
            </span>
            <span className="text-[10px] font-semibold text-sky-300/80 whitespace-nowrap">
              다음 경기부터 씁니다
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
                  전술 노출도 {tacticalExposure.exposureScore}/100
                </span>
              )}
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
            <span
              id="mp-squad-line-ovr"
              className="inline-flex items-center gap-1 rounded-md border border-line bg-canvas px-2 py-1 sm:px-2.5 text-[11px] sm:text-xs font-bold text-slate-400 tabular-nums whitespace-nowrap"
            >
              A <strong className="text-white">{ratings.effectiveAtt}</strong> / M{' '}
              <strong className="text-white">{ratings.effectiveMid}</strong> / D{' '}
              <strong className="text-white">{ratings.effectiveDef}</strong>
            </span>
            <button
              id="mpl-save-squad-btn"
              type="button"
              onClick={handleSave}
              className="min-h-9 btn-primary gap-1 px-3 sm:px-3.5 py-1.5 text-xs"
            >
              <Check className="w-3.5 h-3.5" />
              저장
            </button>
            {isDirty ? (
              <TwoTapConfirmButton
                onConfirm={onClose}
                confirmLabel={<span className="px-1.5 text-[10px] font-bold whitespace-nowrap">저장 안 함</span>}
                className="modal-close shrink-0"
              >
                <X className="w-4 h-4" aria-label="닫기" />
              </TwoTapConfirmButton>
            ) : (
              <button
                type="button"
                onClick={onClose}
                aria-label="닫기"
                className="modal-close shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Sub-tab Switcher: Pitch/Tactics vs Training Ground */}
        <div className="flex shrink-0 items-stretch gap-1 border-b border-line px-2.5 sm:px-4 min-w-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('pitch')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-2.5 sm:px-3 py-2 text-xs font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
              activeTab === 'pitch'
                ? 'border-emerald-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            피치 · 전술
          </button>
          <button
            id="mpl-squad-roles-tab"
            type="button"
            onClick={() => setActiveTab('roles')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-2.5 sm:px-3 py-2 text-xs font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
              activeTab === 'roles'
                ? 'border-sky-400 text-sky-100'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            선수 전술
            <span className="rounded bg-slate-400/10 px-1 py-px text-[10px] font-bold text-sky-300 tabular-nums">
              {roleCount}/3
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('training')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-2.5 sm:px-3 py-2 text-xs font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
              activeTab === 'training'
                ? 'border-teal-400 text-teal-200'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            훈련장
            <span className="rounded bg-slate-400/10 px-1 py-px text-[10px] font-bold text-teal-300 tabular-nums">
              {effectiveFocusedIds.length}/{MAX_FOCUSED_DEVELOPMENT_PLAYERS}
            </span>
            {premonitionPlayerIds.length > 0 && (
              <span className="rounded bg-violet-500/25 border border-violet-400/50 px-1 py-px text-[10px] font-black text-cyan-200">
                ⚡꿈틀
              </span>
            )}
          </button>
        </div>

        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-3 sm:p-4 space-y-3">
          {activeTab === 'roles' ? (
            <>
              <TeamStylePanel
                tactic={tactic}
                tweaks={teamStyle}
                starters={starters}
                defaultOpen={false}
                onSetAxis={(axis, level) =>
                  setTeamStyle((prev) => setTeamStyleAxisLevel(tactic, prev, axis, level))
                }
                onReset={() => setTeamStyle(null)}
              />
              <PlayerTacticsPanel
                playerTactics={playerTactics}
                starters={starters}
                bench={bench}
                formation={formation}
                activeTactic={tactic}
                managerTraitId={managerTraitId}
                focusedPlayerIds={effectiveFocusedIds}
                hidesGrowth
                onSetPlayerIndividualRole={(playerId, roleId) =>
                  editPlayerTactics({ kind: 'role', playerId, roleId })
                }
                onSetFocalPoint={(focalPoint) => editPlayerTactics({ kind: 'focal', focalPoint })}
                onSetSetPieceTaker={(setPiece, playerId) =>
                  editPlayerTactics({ kind: 'set_piece', setPiece, playerId })
                }
                onSetSubstitutionPolicy={(patch) => editPlayerTactics({ kind: 'sub_policy', patch })}
                onResetPlayerTactics={() => editPlayerTactics({ kind: 'reset' })}
              />
            </>
          ) : activeTab === 'training' ? (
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
                    managerName={managerName}
                    managerAvatar={managerAvatar}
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
              <div className="rounded-lg border border-line bg-canvas p-3 space-y-2.5">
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
                    className="min-h-9 btn-ghost gap-1 px-2.5 py-1.5 text-[11px] border-emerald-500/45 text-emerald-300 hover:bg-emerald-500/10"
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
                      className={`min-h-9 rounded-lg border py-1.5 px-1 text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer truncate ${
                        formation === f.id
                          ? 'border-emerald-400/55 bg-emerald-500/15 text-white'
                          : 'border-line bg-raised text-slate-400 hover:border-line-strong hover:text-slate-200'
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
                          title={isMgrPreferred ? `${t.shortName} · 감독 추천 전술` : t.shortName}
                          onClick={() => setTactic(t.id)}
                          className={`relative min-h-9 min-w-0 rounded-lg border px-0.5 py-1.5 text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer truncate ${
                            tactic === t.id
                              ? 'border-emerald-400/55 bg-emerald-500/15 text-white'
                              : isMgrPreferred
                                ? 'border-line-strong bg-raised text-slate-200 hover:text-white'
                                : 'border-line bg-raised text-slate-400 hover:border-line-strong hover:text-slate-200'
                          }`}
                        >
                          {isMgrPreferred && (
                            <span aria-hidden="true" className="pointer-events-none absolute right-0 top-0 text-[10px] leading-none text-amber-300">★</span>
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
                    {selected ? '바꿀 선수를 누르세요' : '선수를 누르거나 끌어서 자리를 바꿉니다'}
                  </span>
                  <span className="text-[11px] font-bold text-slate-400 tabular-nums whitespace-nowrap">
                    선발 OVR {formatDecimal1(starterAverageOvr(starters))}
                  </span>
                </div>

                <InjuryCoverLine
                  formation={formation}
                  starters={starters}
                  bench={bench}
                  managerTraitId={managerTraitId}
                  conditionMap={conditions}
                />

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
