import { Diamond, LayoutGrid, List, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getClubManager } from '../../data/aiManagers';
import { FORMATIONS, formatFormationShort } from '../../data/formations';
import {
  evaluateManagerPlayerSynergy,
  MANAGER_TRAITS,
} from '../../data/managerTraits';
import {
  calculateChemistry,
  calculateTeamRatings,
} from '../../engine/chemistryEngine';
import {
  getInjuryTooltip,
  getMoraleLabel,
  getMoraleTier,
  isPlayerActivelyInjured,
} from '../../engine/conditionEngine';
import { optimizeBestLineup } from '../../engine/lineupOptimizer';
import { formatMainPositions } from '../../engine/positionEngine';
import { getPlayerStatById } from '../../engine/standingsEngine';
import { TACTICS } from '../../engine/tacticEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import type { PlayerConditionMap } from '../../types/condition';
import type {
  FormationId,
  ManagerAvatarConfig,
  ManagerTraitId,
  PlayerSlotSynergy,
  StaffCoachId,
} from '../../types/game';
import type { Club, PlayerSeasonStats, TacticId } from '../../types/league';
import {
  getCardTier,
  getClassicEra,
  getClassicEraMeta,
} from '../../types/player';
import type { Player } from '../../types/player';
import { formatManagerTitle } from '../../utils/managerTitle';
import { formatDecimal1 } from '../../utils/numberFormat';
import { CountryFlagSvg } from './CountryFlagSvg';
import { JerseySvg } from './JerseySvg';
import { PitchBoard } from './PitchBoard';
import { PixelManagerAvatar } from './PixelManagerAvatar';
import { PixelStatusIcon } from './PixelStatusIcon';
import { SuspensionChip } from './SuspensionChip';
import { PlayerNameButton } from './PlayerNameButton';

export interface ClubSquadManagerOverride {
  name: string;
  ovr?: number;
  traitId: ManagerTraitId | null;
  avatar?: ManagerAvatarConfig;
}

export interface ClubSquadModalProps {
  club: Club | null;
  roster: Player[];
  starters?: (Player | null)[];
  bench?: (Player | null)[];
  formation?: FormationId;
  tactic?: TacticId;
  managerOverride?: ClubSquadManagerOverride | null;
  /** Hired staff coach of the inspected club. Only pass it for the user's own club. */
  staffCoachId?: StaffCoachId | null;
  defaultViewMode?: 'formation' | 'list';
  statsMap?: Record<string, PlayerSeasonStats>;
  conditionMap?: PlayerConditionMap;
  /** When true (e.g. multiplayer), never read single-player GameContext season overlays on the pitch */
  isolateFromGameContext?: boolean;
  onSelectPlayer: (player: Player) => void;
  onClose: () => void;
}

const POS_ORDER: Record<Player['position'], number> = {
  GK: 0,
  DF: 1,
  MF: 2,
  FW: 3,
};

/**
 * Infers a natural formation from a roster's position distribution when a club
 * lacks explicit formation metadata.
 */
function inferBestFormationFromRoster(roster: Player[]): FormationId {
  const dfCount = roster.filter((p) => p.position === 'DF').length;
  const mfCount = roster.filter((p) => p.position === 'MF').length;
  const fwCount = roster.filter((p) => p.position === 'FW').length;
  if (dfCount <= 3 && mfCount >= 5) return '3-5-2';
  if (dfCount <= 3) return '3-4-3';
  if (fwCount >= 3 && mfCount >= 3) return '4-3-3';
  if (mfCount >= 5) return '4-2-3-1';
  return '4-4-2';
}

/**
 * Resolves a club's formation, 11 starters, and bench players for the compact
 * formation/list squad popup. Preserves saved lineups when supplied and auto-fills
 * all 11 starter slots with zero empty slots for AI clubs without lineup metadata.
 */
export function buildClubSquadLineup(params: {
  club: Club;
  roster: Player[];
  starters?: (Player | null)[];
  bench?: (Player | null)[];
  formation?: FormationId;
  tactic?: TacticId;
  managerTraitId?: ManagerTraitId | null;
}): {
  formation: FormationId;
  tactic: TacticId;
  starters: (Player | null)[];
  bench: (Player | null)[];
  allPlayers: Player[];
} {
  const { club, roster, starters, bench, formation, tactic, managerTraitId } =
    params;

  const explicitFormation =
    formation && FORMATIONS[formation]
      ? formation
      : club.formation && FORMATIONS[club.formation]
        ? club.formation
        : inferBestFormationFromRoster(roster);
  const resolvedTactic: TacticId = tactic ?? club.defaultTactic ?? 'balanced';

  const validSuppliedStarters = (starters ?? []).filter((p): p is Player =>
    Boolean(p),
  );
  if (validSuppliedStarters.length === 11) {
    const starterIds = new Set(validSuppliedStarters.map((p) => p.id));
    const resolvedBench: (Player | null)[] =
      bench && bench.length > 0
        ? bench
        : roster.filter((p) => !starterIds.has(p.id));
    const seen = new Set<string>();
    const allPlayers: Player[] = [];
    for (const p of [...validSuppliedStarters, ...resolvedBench]) {
      if (p && !seen.has(p.id)) {
        seen.add(p.id);
        allPlayers.push(p);
      }
    }
    return {
      formation: explicitFormation,
      tactic: resolvedTactic,
      starters: (starters ?? validSuppliedStarters).slice(0, 11),
      bench: resolvedBench,
      allPlayers,
    };
  }

  // Deduplicate roster pool
  const seen = new Set<string>();
  const deduped: Player[] = [];
  for (const p of roster) {
    if (p && !seen.has(p.id)) {
      seen.add(p.id);
      deduped.push(p);
    }
  }

  if (club.id.startsWith('hist-')) {
    return {
      formation: explicitFormation,
      tactic: resolvedTactic,
      starters: deduped.slice(0, 11),
      bench: deduped.slice(11),
      allPlayers: deduped,
    };
  }

  if (deduped.length === 0) {
    return {
      formation: explicitFormation,
      tactic: resolvedTactic,
      starters: Array.from({ length: 11 }, () => null),
      bench: [],
      allPlayers: [],
    };
  }

  const optimized = optimizeBestLineup(
    deduped.slice(0, 11),
    deduped.slice(11),
    explicitFormation,
    resolvedTactic,
    managerTraitId ?? null,
  );
  const filledStarters = optimized.starters.slice(0, 11);
  const filledBench = optimized.bench.filter((p): p is Player => Boolean(p));

  // Guarantee zero empty starter slots whenever >= 11 players exist
  if (deduped.length >= 11 && filledStarters.some((s) => s === null)) {
    const usedIds = new Set(
      filledStarters.filter((p): p is Player => Boolean(p)).map((p) => p.id),
    );
    const extras = deduped.filter((p) => !usedIds.has(p.id));
    let extraIdx = 0;
    const patched = filledStarters.map((s) => {
      if (s) return s;
      const next = extras[extraIdx++] ?? null;
      if (next) usedIds.add(next.id);
      return next;
    });
    return {
      formation: explicitFormation,
      tactic: resolvedTactic,
      starters: patched,
      bench: deduped.filter((p) => !usedIds.has(p.id)),
      allPlayers: deduped,
    };
  }

  return {
    formation: explicitFormation,
    tactic: resolvedTactic,
    starters: filledStarters,
    bench: filledBench,
    allPlayers: deduped,
  };
}

export function ClubSquadModal({
  club,
  roster,
  starters,
  bench,
  formation,
  tactic,
  managerOverride,
  staffCoachId = null,
  defaultViewMode = 'formation',
  statsMap,
  conditionMap,
  isolateFromGameContext = false,
  onSelectPlayer,
  onClose,
}: ClubSquadModalProps) {
  useBodyScrollLock(Boolean(club));
  const clubKey = club?.id ?? '';
  const [viewModeState, setViewModeState] = useState<{
    clubKey: string;
    mode: 'formation' | 'list';
  }>({ clubKey, mode: defaultViewMode });
  const viewMode =
    viewModeState.clubKey === clubKey ? viewModeState.mode : defaultViewMode;

  useEffect(() => {
    if (!club) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [club, onClose]);

  const resolvedManager = useMemo(() => {
    if (!club) return null;
    if (managerOverride) {
      return {
        name: managerOverride.name,
        ovr: managerOverride.ovr,
        traitId: managerOverride.traitId,
        avatar: managerOverride.avatar,
      };
    }
    const aiMgr = getClubManager(club);
    return aiMgr
      ? {
          name: aiMgr.name,
          ovr: aiMgr.ovr,
          traitId: aiMgr.traitId as ManagerTraitId | null,
          avatar: undefined,
        }
      : null;
  }, [club, managerOverride]);

  const resolvedLineup = useMemo(() => {
    if (!club) return null;
    return buildClubSquadLineup({
      club,
      roster,
      starters,
      bench,
      formation,
      tactic,
      managerTraitId: resolvedManager?.traitId ?? null,
    });
  }, [club, roster, starters, bench, formation, tactic, resolvedManager]);

  const { chemistry, ratings, synergyByPlayerId } = useMemo(() => {
    if (!club || !resolvedLineup || resolvedLineup.allPlayers.length === 0) {
      return {
        chemistry: calculateChemistry('4-3-3', [], 'balanced', null),
        ratings: {
          effectiveAtt: club?.att ?? 0,
          effectiveMid: club?.mid ?? 0,
          effectiveDef: club?.def ?? 0,
        },
        synergyByPlayerId: {} as Record<string, PlayerSlotSynergy>,
      };
    }
    const chem = calculateChemistry(
      resolvedLineup.formation,
      resolvedLineup.starters,
      resolvedLineup.tactic,
      resolvedManager?.traitId ?? null,
      resolvedManager?.ovr,
    );
    const rt = calculateTeamRatings(
      resolvedLineup.formation,
      resolvedLineup.starters,
      chem.total,
      resolvedManager?.traitId ?? null,
      chem.slotSynergies,
      resolvedLineup.tactic,
    );
    const map: Record<string, PlayerSlotSynergy> = {};
    for (const syn of Object.values(chem.slotSynergies)) {
      map[syn.playerId] = syn;
    }
    return {
      chemistry: chem,
      ratings: {
        effectiveAtt: rt.effectiveAtt || club.att,
        effectiveMid: rt.effectiveMid || club.mid,
        effectiveDef: rt.effectiveDef || club.def,
      },
      synergyByPlayerId: map,
    };
  }, [club, resolvedLineup, resolvedManager]);

  if (!club || !resolvedLineup) return null;

  const traitDef = resolvedManager?.traitId
    ? MANAGER_TRAITS[resolvedManager.traitId]
    : null;
  const sortedRoster = [...resolvedLineup.allPlayers].sort(
    (a, b) => POS_ORDER[a.position] - POS_ORDER[b.position] || b.ovr - a.ovr,
  );

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[56] flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="modal-panel flex w-full max-w-lg sm:max-w-xl max-h-[90dvh] flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Compact Header */}
        <div className="modal-header shrink-0 gap-2.5 px-3.5 max-sm:flex-wrap sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5 max-sm:flex-1">
            {resolvedManager?.avatar ? (
              <div className="relative shrink-0">
                <PixelManagerAvatar
                  avatar={resolvedManager.avatar}
                  clubPrimaryColor={club.primaryColor}
                  clubSecondaryColor={club.secondaryColor}
                  size={36}
                />
              </div>
            ) : (
              <JerseySvg
                primaryColor={club.primaryColor}
                secondaryColor={club.secondaryColor}
                pattern={club.pattern}
                label={club.shortName}
                size={36}
              />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="modal-title min-w-0">
                  {club.name}
                </h3>
                {resolvedManager && (
                  <span className="hud-chip">
                    {formatManagerTitle(resolvedManager.name)}
                    {typeof resolvedManager.ovr === 'number'
                      ? ` ${resolvedManager.ovr}`
                      : ''}
                  </span>
                )}
                {traitDef && (
                  <span
                    title={`${traitDef.name} · ${traitDef.effectSummary}`}
                    className="hud-chip"
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: traitDef.badgeColor }}
                    />
                    {traitDef.name}
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] text-slate-400 tabular-nums">
                <span className="whitespace-nowrap font-bold text-slate-300">
                  {formatFormationShort(resolvedLineup.formation)}
                </span>
                <span className="whitespace-nowrap">
                  · {TACTICS[resolvedLineup.tactic]?.shortName ?? resolvedLineup.tactic}
                </span>
                <span className="whitespace-nowrap text-slate-300 tabular-nums">
                  <span className="text-slate-400 max-sm:hidden">· </span>
                  A {formatDecimal1(ratings.effectiveAtt)} / M{' '}
                  {formatDecimal1(ratings.effectiveMid)} / D{' '}
                  {formatDecimal1(ratings.effectiveDef)}
                </span>
                {chemistry.total > 0 && (
                  <span className="whitespace-nowrap font-bold text-emerald-300">
                    <span className="font-normal text-slate-400 max-sm:hidden">· </span>케미 {chemistry.total}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* phones: the close button stays beside the name, the view switch takes the next line */}
          <div className="flex shrink-0 items-center gap-1.5 max-sm:contents">
            <div className="inline-flex rounded-md bg-canvas p-0.5 gap-0.5 max-sm:order-last max-sm:w-full max-sm:[&>button]:flex-1 max-sm:[&>button]:justify-center">
              <button
                type="button"
                onClick={() =>
                  setViewModeState({ clubKey, mode: 'formation' })
                }
                className={`inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded px-2 py-1 text-[11px] font-bold transition-colors duration-150 cursor-pointer ${
                  viewMode === 'formation'
                    ? 'bg-emerald-500/10 text-emerald-200 border border-emerald-500/50'
                    : 'text-slate-400 border border-transparent hover:text-slate-200'
                }`}
              >
                <LayoutGrid className="h-3 w-3" />
                포메이션
              </button>
              <button
                type="button"
                onClick={() => setViewModeState({ clubKey, mode: 'list' })}
                className={`inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded px-2 py-1 text-[11px] font-bold transition-colors duration-150 cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-emerald-500/10 text-emerald-200 border border-emerald-500/50'
                    : 'text-slate-400 border border-transparent hover:text-slate-200'
                }`}
              >
                <List className="h-3 w-3" />
                목록
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="modal-close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-3 sm:p-4 space-y-2.5">
          {viewMode === 'formation' ? (
            <PitchBoard
              formation={resolvedLineup.formation}
              starters={resolvedLineup.starters}
              bench={resolvedLineup.bench}
              chemistry={chemistry}
              managerTraitId={resolvedManager?.traitId ?? null}
              staffCoachId={staffCoachId}
              showStaffCoachBadge={Boolean(staffCoachId)}
              tactic={resolvedLineup.tactic}
              conditionByPlayerId={conditionMap}
              isolateFromGameContext={isolateFromGameContext || !club.isUser}
              onInspectPlayer={onSelectPlayer}
              onSlotClick={(area, index) => {
                const p =
                  area === 'starter'
                    ? resolvedLineup.starters[index]
                    : resolvedLineup.bench[index];
                if (p) onSelectPlayer(p);
              }}
              compact
              showBench
              showChemBreakdown={false}
              showChemLegend
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] text-slate-400">
                <span className="hud-title text-xs tabular-nums">
                  선수 {sortedRoster.length}명
                </span>
                <span className="whitespace-nowrap">이름을 누르면 선수 기록</span>
              </div>

              <div className="divide-y divide-line rounded-lg border border-line bg-canvas overflow-hidden">
                {sortedRoster.map((p) => {
                  const st = getPlayerStatById(statsMap, p.id);
                  const cond = conditionMap?.[p.id];
                  const injured = isPlayerActivelyInjured(cond);
                  const mTier = cond ? getMoraleTier(cond.morale) : 'normal';
                  const syn = synergyByPlayerId[p.id];
                  const mgrSyn = evaluateManagerPlayerSynergy(
                    p,
                    resolvedManager?.traitId ?? null,
                  );
                  const displayOvr = syn ? syn.effectiveOvrWithSynergy : p.ovr;
                  const synBonus = syn?.totalBonus ?? 0;
                  return (
                    <div
                      key={p.id}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-hover/35 transition-colors duration-150"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-10 shrink-0 rounded py-0.5 text-center text-[10px] font-black ${
                            p.position === 'GK'
                              ? 'bg-amber-500/20 text-amber-300'
                              : p.position === 'DF'
                                ? 'bg-sky-500/20 text-sky-300'
                                : p.position === 'MF'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {p.mainPositions[0]}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <CountryFlagSvg
                              code={p.nationalityCode}
                              nationality={p.nationality}
                              size="xs"
                            />
                            <PlayerNameButton
                              onClick={() => onSelectPlayer(p)}
                              className="font-bold text-white"
                            >
                              {p.name}
                            </PlayerNameButton>
                            {mgrSyn.bonus > 0 && (
                              <span
                                title={mgrSyn.reason ?? '감독 궁합'}
                                className="text-[10px] font-bold text-amber-300 leading-none shrink-0"
                              >
                                ★
                              </span>
                            )}
                            {p.isLegend && (() => {
                              const eraMeta = getClassicEraMeta(getClassicEra(p));
                              return (
                                <span
                                  className={`rounded px-1 py-px text-[10px] font-black shrink-0 ${eraMeta.badgeClass}`}
                                  title={eraMeta.fullLabel}
                                >
                                  {eraMeta.shortLabel}
                                </span>
                              );
                            })()}
                            {getCardTier(p) === 'superstar' && (
                              <Diamond className="h-3 w-3 text-cyan-300 shrink-0" />
                            )}
                            <SuspensionChip condition={cond} />
                            {injured && cond?.injury && (
                              <span
                                title={getInjuryTooltip(cond.injury)}
                                className="inline-flex shrink-0 items-center gap-0.5 rounded bg-rose-500/10 border border-rose-400/40 px-1 py-px text-[10px] font-bold tabular-nums text-rose-200 whitespace-nowrap"
                              >
                                <PixelStatusIcon variant="injury" size={11} />
                                {cond.injury.matchesRemaining}경기
                              </span>
                            )}
                            {mTier === 'ecstatic' && (
                              <PixelStatusIcon
                                variant="morale_high"
                                size={12}
                                title={`사기 ${getMoraleLabel(cond!.morale)}`}
                              />
                            )}
                            {mTier === 'frozen' && (
                              <PixelStatusIcon
                                variant="morale_low"
                                size={12}
                                title={`사기 ${getMoraleLabel(cond!.morale)}`}
                              />
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 flex items-center gap-1.5 tabular-nums">
                            <span>
                              {formatMainPositions(p)} · 스태미나 {p.stamina ?? 82}
                            </span>
                          </div>
                          {/* phones: the record goes under the name, so the name keeps the width */}
                          {st && st.appearances > 0 && (
                            <div className="text-[10px] text-slate-400 tabular-nums sm:hidden">
                              {st.appearances}경기 ·{' '}
                              <span className="font-bold text-emerald-300">
                                {p.position === 'GK' || p.position === 'DF'
                                  ? `CS ${st.cleanSheets} · ${st.goals}골`
                                  : `${st.goals}골 ${st.assists}도움`}
                              </span>{' '}
                              · 평점 {st.avgRating.toFixed(2)}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 tabular-nums">
                        {st && st.appearances > 0 && (
                          <div className="text-right text-[11px] mr-1 whitespace-nowrap max-sm:hidden">
                            <div className="font-bold text-emerald-300">
                              {p.position === 'GK' || p.position === 'DF'
                                ? `CS ${st.cleanSheets} · ${st.goals}골`
                                : `${st.goals}골 ${st.assists}도움`}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {st.appearances}경기 · 평점{' '}
                              {st.avgRating.toFixed(2)}
                            </div>
                          </div>
                        )}
                        {synBonus > 0 && (
                          <span
                            title={syn?.reasons.join(' · ')}
                            className="text-[10px] font-black text-emerald-300 whitespace-nowrap"
                          >
                            +{synBonus}
                          </span>
                        )}
                        <span
                          title={
                            syn && synBonus > 0
                              ? `기본 ${p.ovr} → 실효 ${displayOvr} (${syn.reasons.join(' · ')})`
                              : undefined
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-md bg-panel font-display text-sm font-black text-amber-300"
                        >
                          {displayOvr}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
