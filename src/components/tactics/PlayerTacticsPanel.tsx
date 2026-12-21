import { InfoHelpButton } from '../common/InfoHelpButton';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Target,
  Trash2,
  UserCog,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { getClubManager } from '../../data/aiManagers';
import { FORMATIONS } from '../../data/formations';
import { PLAYSTYLES } from '../../data/playstyles';
import {
  evaluateFocalPointSuitability,
  evaluatePlayerRoleMatchups,
  evaluatePlayerRoleSuitability,
  evaluateRoleCombinationSynergy,
  evaluateSetPieceSuitability,
  evaluateTacticFormationRoleFit,
  getFocalFamiliarityPct,
  getFocalPointStaminaMult,
  getRoleFamiliarityPct,
  type PlayerRoleMatchupReport,
  type SetPieceKind,
} from '../../engine/playerRoleTacticsEngine';
import { getPrimaryPosition } from '../../engine/positionEngine';
import {
  evaluateRoleMasteryProgress,
  getRoleStatProgressSummary,
} from '../../engine/roleDevelopmentEngine';
import { TACTICS } from '../../engine/tacticEngine';
import type { FormationId, ManagerTraitId } from '../../types/game';
import type { Club, TacticId } from '../../types/league';
import type { Player, RoleGrowthBracket, SubPosition } from '../../types/player';
import {
  createDefaultPlayerTacticsConfig,
  isDefensiveFocalMode,
  isKeeperFocalMode,
  isPlayerTacticsCustomized,
  MAX_INDIVIDUAL_ROLES,
  MAX_PROTECTED_PLAYERS,
  PLAYER_ROLE_DEFINITIONS,
  PROTECTED_STAMINA_OVERRIDE_THRESHOLD,
  type FocalPointMode,
  type PlayerRoleId,
  type PlayerTacticsConfig,
  type RoleFamiliarityMap,
  type SubstitutionPolicy,
} from '../../types/tactics';
import {
  ATTR_SHORT_CODE,
  buildMatchupFacingDetail,
  FOCAL_MODE_OPTIONS,
  formatSetPieceStatSummary,
  getGradeBadgeClasses,
  getRankedSetPieceCandidates,
  KEEPER_LINE_MARSHAL_KEY_STATS_TEXT,
  ROLE_CHIP_SHORT_LABELS,
  ROLE_PITCH_CHIP_CLS,
  SET_PIECE_KIND_META,
  SET_PIECE_SCORE_BASIS,
  SUB_FREQUENCY_OPTIONS,
  SUB_PRIORITY_OPTIONS,
} from './playerTacticsUiMeta';
import { PlayerRoleGuideModal } from './PlayerRoleGuideModal';
import { formatPitchPlayerShortName } from '../../utils/playerShortName';
import { RolePickerModal } from './RolePickerModal';

export type PlayerTacticsSectionId = 'roles' | 'focal_setpiece' | 'subs' | 'matchup';

export interface NextOpponentMatchupContext {
  opponent: Club;
  opponentRoster: Player[];
  opponentManagerOverride?: {
    name: string;
    ovr: number;
    traitId: ManagerTraitId;
    isHuman?: boolean;
  };
  isHome?: boolean;
  label?: string;
}

export interface PlayerTacticsPanelProps {
  playerTactics: PlayerTacticsConfig | null | undefined;
  starters: readonly (Player | null)[];
  /** Optional bench list (used at halftime so subbed-out role/focal holders remain visible and clearable) */
  bench?: readonly (Player | null)[];
  formation: FormationId;
  activeTactic: TacticId;
  managerTraitId: ManagerTraitId | null;
  /** Optional v12.14.0 tactical role familiarity map (0..100%) */
  roleFamiliarity?: RoleFamiliarityMap | null;
  locked?: boolean;
  /** Optional upcoming match opponent for Section 4 real-time direct matchup briefing */
  nextOpponent?: NextOpponentMatchupContext | null;
  /** Optional externally triggered player ID to open RolePickerModal (e.g. clicking a pitch starter) */
  externalPickerPlayerId?: string | null;
  onClearExternalPicker?: () => void;
  /** Default sub-tab section */
  defaultSection?: PlayerTacticsSectionId;
  /** Optional focused development player IDs (highlights youth/dev tags in substitution protection) */
  focusedPlayerIds?: readonly string[];
  onSetPlayerIndividualRole: (playerId: string, roleId: PlayerRoleId | null) => void;
  onSetFocalPoint: (focalPoint: { playerId: string; mode: FocalPointMode } | null) => void;
  onSetSetPieceTaker: (kind: SetPieceKind, playerId: string | null) => void;
  onSetSubstitutionPolicy: (patch: Partial<SubstitutionPolicy>) => void;
  onResetPlayerTactics: () => void;
}

interface OutfieldSlotInfo {
  player: Player;
  slotIndex: number;
  slotLabel: string;
  subPosition: SubPosition;
  x: number;
}

function getGrowthBracketBadgeCls(bracket: RoleGrowthBracket): string {
  if (bracket === 'youth') {
    return 'border-emerald-400/40 bg-emerald-500/12 text-emerald-200';
  }
  if (bracket === 'prime_entry') {
    return 'border-sky-400/40 bg-sky-500/12 text-sky-200';
  }
  if (bracket === 'late_bloomer') {
    return 'border-violet-400/40 bg-violet-500/12 text-violet-200';
  }
  return 'border-line bg-panel text-slate-400';
}

function getFamiliarityBadgeCls(pct: number): string {
  if (pct >= 100) return 'border-emerald-400/45 bg-emerald-500/14 text-emerald-200';
  if (pct >= 84) return 'border-sky-400/35 bg-sky-500/12 text-sky-200';
  return 'border-amber-400/35 bg-amber-500/10 text-amber-200';
}

function getVerdictMeta(verdict: 'advantage' | 'even' | 'risk') {
  if (verdict === 'advantage') {
    return {
      dotCls: 'bg-emerald-400',
      badgeCls: 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200',
      cardBorderCls: 'border-emerald-500/35 bg-emerald-950/15',
      label: '우세',
    };
  }
  if (verdict === 'risk') {
    return {
      dotCls: 'bg-rose-400',
      badgeCls: 'border-rose-500/45 bg-rose-500/15 text-rose-200',
      cardBorderCls: 'border-rose-500/40 bg-rose-950/20',
      label: '경계',
    };
  }
  return {
    dotCls: 'bg-amber-400',
    badgeCls: 'border-amber-400/35 bg-amber-500/12 text-amber-200',
    cardBorderCls: 'border-line bg-canvas',
    label: '호각',
  };
}

export function PlayerTacticsPanel({
  playerTactics: rawConfig,
  starters,
  bench = [],
  formation,
  activeTactic,
  managerTraitId,
  roleFamiliarity = null,
  locked = false,
  nextOpponent = null,
  externalPickerPlayerId = null,
  onClearExternalPicker,
  defaultSection = 'roles',
  focusedPlayerIds = [],
  onSetPlayerIndividualRole,
  onSetFocalPoint,
  onSetSetPieceTaker,
  onSetSubstitutionPolicy,
  onResetPlayerTactics,
}: PlayerTacticsPanelProps) {
  const config = rawConfig ?? createDefaultPlayerTacticsConfig();
  const [section, setSection] = useState<PlayerTacticsSectionId>(defaultSection);
  const [localPickerPlayerId, setLocalPickerPlayerId] = useState<string | null>(null);
  const [localPickerOpen, setLocalPickerOpen] = useState(false);
  const [focalPickerOpen, setFocalPickerOpen] = useState(false);
  const [roleGuideOpen, setRoleGuideOpen] = useState(false);
  const [expandedSetPieceAll, setExpandedSetPieceAll] = useState<SetPieceKind | null>(null);

  const pickerOpen = localPickerOpen || Boolean(externalPickerPlayerId);
  const pickerInitialPlayerId = externalPickerPlayerId ?? localPickerPlayerId;

  const openRolePickerFor = (playerId: string | null) => {
    if (locked) return;
    setLocalPickerPlayerId(playerId);
    setLocalPickerOpen(true);
  };

  const closeRolePicker = () => {
    setLocalPickerOpen(false);
    setLocalPickerPlayerId(null);
    onClearExternalPicker?.();
  };

  const formCfg = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];

  const outfieldList = useMemo<OutfieldSlotInfo[]>(() => {
    const res: OutfieldSlotInfo[] = [];
    starters.forEach((p, idx) => {
      if (!p || p.position === 'GK') return;
      const slot = formCfg.slots[idx];
      res.push({
        player: p,
        slotIndex: idx,
        slotLabel: slot?.label ?? p.position,
        subPosition: slot?.subPosition ?? getPrimaryPosition(p),
        x: slot?.x ?? 50,
      });
    });
    return res;
  }, [starters, formCfg.slots]);

  const outfieldById = useMemo(() => {
    const map = new Map<string, OutfieldSlotInfo>();
    for (const item of outfieldList) {
      map.set(item.player.id, item);
    }
    return map;
  }, [outfieldList]);

  // v12.41.0: individual roles also cover the starting GK (GK roles only), listed first.
  const roleEligibleList = useMemo<OutfieldSlotInfo[]>(() => {
    const keepers: OutfieldSlotInfo[] = [];
    starters.forEach((p, idx) => {
      if (!p || p.position !== 'GK') return;
      const slot = formCfg.slots[idx];
      keepers.push({
        player: p,
        slotIndex: idx,
        slotLabel: slot?.label ?? p.position,
        subPosition: slot?.subPosition ?? 'GK',
        x: slot?.x ?? 50,
      });
    });
    return [...keepers, ...outfieldList];
  }, [starters, formCfg.slots, outfieldList]);

  const roleEligibleById = useMemo(() => {
    const map = new Map<string, OutfieldSlotInfo>();
    for (const item of roleEligibleList) {
      map.set(item.player.id, item);
    }
    return map;
  }, [roleEligibleList]);

  const focusedIdSet = useMemo(() => new Set(focusedPlayerIds), [focusedPlayerIds]);

  const synergyReport = useMemo(
    () =>
      evaluateRoleCombinationSynergy(
        config.individualRoles,
        starters,
        formation,
      ),
    [config.individualRoles, starters, formation],
  );

  const tripleFit = useMemo(
    () =>
      evaluateTacticFormationRoleFit({
        starters,
        formation,
        tactic: activeTactic,
        playerTactics: config,
        roleFamiliarity,
      }),
    [starters, formation, activeTactic, config, roleFamiliarity],
  );

  const oppManager = useMemo(() => {
    if (!nextOpponent) return null;
    return (
      nextOpponent.opponentManagerOverride ??
      getClubManager(nextOpponent.opponent)
    );
  }, [nextOpponent]);

  const matchupReport = useMemo<PlayerRoleMatchupReport | null>(() => {
    if (!nextOpponent || !oppManager) return null;
    return evaluatePlayerRoleMatchups(
      {
        starters: [...starters],
        formation,
        tactic: activeTactic,
        managerTraitId,
        managerOvr: 86,
        playerTactics: config,
        roleFamiliarity,
      },
      {
        starters: nextOpponent.opponentRoster.slice(0, 11),
        formation: nextOpponent.opponent.formation,
        tactic: nextOpponent.opponent.defaultTactic,
        managerTraitId: oppManager.traitId,
        managerOvr: oppManager.ovr,
      },
    );
  }, [
    nextOpponent,
    oppManager,
    starters,
    formation,
    activeTactic,
    managerTraitId,
    config,
    roleFamiliarity,
  ]);

  const hasCoverRole = useMemo(
    () =>
      config.individualRoles.some(
        (r) =>
          r.roleId === 'ball_winner_anchor' ||
          r.roleId === 'covering_stopper',
      ),
    [config.individualRoles],
  );

  const setPieceCount =
    (config.setPieceTakers.penaltyPlayerId ? 1 : 0) +
    (config.setPieceTakers.directFkPlayerId ? 1 : 0) +
    (config.setPieceTakers.cornerFkPlayerId ? 1 : 0);

  const customized = isPlayerTacticsCustomized(config);

  const matchupAdvantageCount =
    matchupReport?.playerMatchups.filter((m) => m.verdict === 'advantage').length ?? 0;
  const matchupRiskCount =
    matchupReport?.playerMatchups.filter((m) => m.verdict === 'risk').length ?? 0;

  const setPieceRanked = useMemo(
    () => ({
      penalty: getRankedSetPieceCandidates(starters, formation, 'penalty'),
      directFk: getRankedSetPieceCandidates(starters, formation, 'directFk'),
      cornerFk: getRankedSetPieceCandidates(starters, formation, 'cornerFk'),
    }),
    [starters, formation],
  );

  // v12.84.0 the starting keeper can hold the line commander axis, so he is listed too
  const focalSlotInfo = config.focalPoint
    ? (roleEligibleById.get(config.focalPoint.playerId) ?? null)
    : null;

  const focalSuitability = useMemo(() => {
    if (!config.focalPoint || !focalSlotInfo) return null;
    return evaluateFocalPointSuitability(
      focalSlotInfo.player,
      focalSlotInfo.subPosition,
      config.focalPoint.mode,
      managerTraitId,
    );
  }, [config.focalPoint, focalSlotInfo, managerTraitId]);

  const focalExtraStaminaPct = Math.round(
    (getFocalPointStaminaMult(config.focalPoint?.mode ?? 'finish') - 1) * 100,
  );
  const focalIsDefensive = isDefensiveFocalMode(config.focalPoint?.mode);

  const toggleProtectedPlayer = (playerId: string) => {
    if (locked) return;
    const current = config.substitutionPolicy.protectedPlayerIds;
    if (current.includes(playerId)) {
      onSetSubstitutionPolicy({
        protectedPlayerIds: current.filter((id) => id !== playerId),
      });
    } else if (current.length < MAX_PROTECTED_PLAYERS) {
      onSetSubstitutionPolicy({
        protectedPlayerIds: [...current, playerId],
      });
    }
  };

  return (
    <div className="rounded-lg border border-line bg-panel p-2.5 sm:p-3.5 space-y-3 break-keep">
      {/* Top Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="hud-title text-xs sm:text-[13px] whitespace-nowrap">
            선수 중심 전술
          </span>
          <span className="hud-chip border-sky-400/35 bg-sky-500/12 text-sky-200 tabular-nums whitespace-nowrap">
            역할 {config.individualRoles.length}/{MAX_INDIVIDUAL_ROLES}
          </span>
          {config.focalPoint && (
            <span className="hud-chip border-amber-400/40 bg-amber-500/12 text-amber-200 whitespace-nowrap">
              중심축 활성
            </span>
          )}
          {setPieceCount > 0 && (
            <span className="hud-chip border-emerald-400/35 bg-emerald-500/12 text-emerald-200 tabular-nums whitespace-nowrap">
              키커 {setPieceCount}/3
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRoleGuideOpen(true)}
            className="btn-ghost min-h-7 gap-1 px-2 py-0.5 text-[10.5px] font-bold text-sky-200 hover:border-sky-400/45 whitespace-nowrap"
          >
            📖 역할·상성 가이드
          </button>
          {customized && !locked && (
            <button
              type="button"
              onClick={onResetPlayerTactics}
              className="btn-ghost min-h-7 gap-1 px-2 py-0.5 text-[10.5px] text-slate-400 hover:text-rose-200 hover:border-rose-400/45 whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              초기화
            </button>
          )}
        </div>
      </div>

      {/* 4-Section Clean Sub-Tab Switcher (2x2 on 360px mobile, 4-col on sm+) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 rounded-md border border-line bg-canvas p-1 text-[11px]">
        <button
          type="button"
          onClick={() => setSection('roles')}
          className={`flex min-h-8 min-w-0 items-center justify-center gap-1 rounded px-2 py-1.5 font-bold transition-colors cursor-pointer whitespace-nowrap ${
            section === 'roles'
              ? 'bg-hover text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <UserCog className="w-3.5 h-3.5 shrink-0 text-sky-300" />
          <span className="truncate">개별 역할</span>
          <span className="font-mono text-[10px] text-sky-300 tabular-nums">
            {config.individualRoles.length}/{MAX_INDIVIDUAL_ROLES}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSection('focal_setpiece')}
          className={`flex min-h-8 min-w-0 items-center justify-center gap-1 rounded px-2 py-1.5 font-bold transition-colors cursor-pointer whitespace-nowrap ${
            section === 'focal_setpiece'
              ? 'bg-hover text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Target className="w-3.5 h-3.5 shrink-0 text-amber-300" />
          <span className="truncate">중심축·키커</span>
        </button>

        <button
          type="button"
          onClick={() => setSection('subs')}
          className={`flex min-h-8 min-w-0 items-center justify-center gap-1 rounded px-2 py-1.5 font-bold transition-colors cursor-pointer whitespace-nowrap ${
            section === 'subs'
              ? 'bg-hover text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <RefreshCw className="w-3.5 h-3.5 shrink-0 text-emerald-300" />
          <span className="truncate">교체 정책</span>
          {config.substitutionPolicy.protectedPlayerIds.length > 0 && (
            <span className="font-mono text-[10px] text-emerald-300 tabular-nums">
              🛡️{config.substitutionPolicy.protectedPlayerIds.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSection('matchup')}
          className={`flex min-h-8 min-w-0 items-center justify-center gap-1 rounded px-2 py-1.5 font-bold transition-colors cursor-pointer whitespace-nowrap ${
            section === 'matchup'
              ? 'bg-hover text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Swords className="w-3.5 h-3.5 shrink-0 text-rose-300" />
          <span className="truncate">매치업 브리핑</span>
          {matchupRiskCount > 0 ? (
            <span className="rounded bg-rose-500/20 px-1 text-[9.5px] font-black text-rose-200 tabular-nums">
              경계 {matchupRiskCount}
            </span>
          ) : matchupAdvantageCount > 0 ? (
            <span className="rounded bg-emerald-500/20 px-1 text-[9.5px] font-black text-emerald-200 tabular-nums">
              우세 {matchupAdvantageCount}
            </span>
          ) : null}
        </button>
      </div>

      {/* =================================================================== */}
      {/* SECTION 1: 개별 역할 지시 (최대 3명)                                */}
      {/* =================================================================== */}
      {section === 'roles' && (
        <div className="space-y-2.5">
          {/* 3 Individual Role Slots */}
          <div className="space-y-2">
            {config.individualRoles.map((assign) => {
              const info = roleEligibleById.get(assign.playerId);
              const def = PLAYER_ROLE_DEFINITIONS[assign.roleId];
              if (!info) {
                const benched = bench.find((b) => b?.id === assign.playerId) ?? null;
                if (!benched) return null;
                return (
                  <div
                    key={assign.playerId}
                    className="flex items-center justify-between gap-2 rounded-lg border border-line bg-canvas/70 px-2.5 py-2 text-[11px]"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span className="rounded border border-slate-600/50 bg-panel px-1.5 py-px text-[9.5px] font-bold text-slate-400 whitespace-nowrap">
                        교체 아웃 · 벤치
                      </span>
                      <span className="font-bold text-slate-300 truncate">
                        {benched.name}
                      </span>
                      <span className="rounded border border-line bg-panel px-1.5 py-px text-[9.5px] font-bold text-slate-400 whitespace-nowrap">
                        {def.name}
                      </span>
                    </div>
                    {!locked && (
                      <button
                        type="button"
                        onClick={() =>
                          onSetPlayerIndividualRole(assign.playerId, null)
                        }
                        className="btn-ghost min-h-7 px-2 py-0.5 text-[10px] text-rose-200 border-rose-500/40 whitespace-nowrap"
                      >
                        슬롯 해제
                      </button>
                    )}
                  </div>
                );
              }
              const suit = evaluatePlayerRoleSuitability(
                info.player,
                info.subPosition,
                assign.roleId,
                managerTraitId,
              );
              const staminaPctDelta = Math.round((def.staminaMult - 1) * 100);
              const matchedAffinity = info.player.playstyles.find((ps) =>
                def.affinityPlaystyles.includes(ps),
              );
              const famPct = getRoleFamiliarityPct(
                roleFamiliarity,
                info.player.id,
                assign.roleId,
              );
              const statProg = getRoleStatProgressSummary(
                info.player,
                assign.roleId,
                config.focalPoint?.playerId === info.player.id
                  ? config.focalPoint.mode
                  : null,
              );
              const mastery = evaluateRoleMasteryProgress(info.player, assign.roleId);

              return (
                <div
                  key={assign.playerId}
                  className="rounded-lg border border-line bg-canvas p-2.5 sm:p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded border border-line-strong bg-panel px-1.5 py-px font-mono text-[10px] font-extrabold text-slate-300 whitespace-nowrap">
                          {info.slotLabel}
                        </span>
                        <span className="text-xs font-extrabold text-white truncate max-w-[130px] sm:max-w-none">
                          {info.player.name}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-px text-[10px] font-extrabold whitespace-nowrap ${ROLE_PITCH_CHIP_CLS[def.lineGroup]}`}
                        >
                          {def.name}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-px text-[10px] font-black tabular-nums whitespace-nowrap ${getGradeBadgeClasses(suit.grade)}`}
                        >
                          {suit.grade} · {suit.score}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-px text-[9.5px] font-bold tabular-nums whitespace-nowrap ${getFamiliarityBadgeCls(famPct)}`}
                        >
                          호흡 {famPct}%
                        </span>
                        <span
                          className={`rounded border px-1.5 py-px text-[9.5px] font-bold whitespace-nowrap ${getGrowthBracketBadgeCls(statProg.bracket.bracket)}`}
                        >
                          {statProg.bracket.badgeLabel}
                        </span>
                      </div>

                      {/* Key Stat Highlight Chips + Playstyle + Stamina */}
                      <div className="flex flex-wrap items-center gap-1">
                        {suit.keyStats.map((ks) => (
                          <span
                            key={ks.key}
                            className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-px text-[9.5px] font-bold tabular-nums whitespace-nowrap ${
                              ks.isWeak
                                ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                                : ks.value >= 84
                                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-200'
                                  : 'border-line bg-panel text-slate-300'
                            }`}
                          >
                            {ks.isWeak && (
                              <AlertTriangle className="w-2.5 h-2.5 shrink-0 text-rose-300" />
                            )}
                            {ATTR_SHORT_CODE[ks.key]} {ks.value}
                          </span>
                        ))}
                        {matchedAffinity && (
                          <span className="inline-flex items-center gap-0.5 rounded border border-emerald-400/35 bg-emerald-500/10 px-1.5 py-px text-[9.5px] font-bold text-emerald-200 whitespace-nowrap">
                            <Sparkles className="w-2.5 h-2.5" />
                            {PLAYSTYLES[matchedAffinity]?.shortName ?? matchedAffinity} +5
                          </span>
                        )}
                        {suit.playstyleBonus < 0 && (
                          <span className="rounded border border-rose-500/35 bg-rose-500/10 px-1.5 py-px text-[9.5px] font-bold text-rose-200 whitespace-nowrap">
                            스타일 상충 -3
                          </span>
                        )}
                        {staminaPctDelta !== 0 && (
                          <span
                            className={`rounded border px-1.5 py-px text-[9.5px] font-bold tabular-nums whitespace-nowrap ${
                              staminaPctDelta > 0
                                ? 'border-amber-400/30 bg-amber-500/10 text-amber-200'
                                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            }`}
                          >
                            체력 {staminaPctDelta > 0 ? `+${staminaPctDelta}%` : `${staminaPctDelta}%`}
                          </span>
                        )}
                      </div>
                    </div>

                    {!locked && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openRolePickerFor(assign.playerId)}
                          className="btn-ghost min-h-7 px-2 py-0.5 text-[10px] text-sky-200 border-sky-400/35 hover:bg-sky-500/10 whitespace-nowrap"
                        >
                          변경
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSetPlayerIndividualRole(assign.playerId, null)
                          }
                          aria-label={`${info.player.name} 역할 해제`}
                          className="btn-ghost min-h-7 px-1.5 py-0.5 text-slate-400 hover:text-rose-200 hover:border-rose-400/45"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Role-Specialized Growth & 3-Gate Playstyle Mastery Strip */}
                  <div className="rounded-md border border-line bg-panel/70 px-2 py-1.5 space-y-1 text-[10px] tabular-nums">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-300 truncate">
                        {statProg.cappedReason
                          ? statProg.cappedReason
                          : `${statProg.targetStatsLabel} +1까지 ${statProg.progressPct}%`}
                      </span>
                      <span className="text-[9.5px] text-slate-500 whitespace-nowrap shrink-0">
                        시즌 {statProg.seasonStatGains}/3 · 누적 {statProg.careerStatGains}/6
                      </span>
                    </div>
                    {!statProg.cappedReason && (
                      <div className="h-1 w-full overflow-hidden rounded-full bg-canvas">
                        <div
                          className="h-full rounded-full bg-sky-400 transition-[width]"
                          style={{ width: `${Math.max(4, statProg.progressPct)}%` }}
                        />
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[9.5px] text-slate-400">
                      <span className="font-semibold text-slate-300 whitespace-nowrap">
                        {mastery.targetPlaystyleName} 해금
                      </span>
                      {mastery.eligible ? (
                        <span className="truncate">
                          숙련{' '}
                          <strong className={mastery.gateAPassed ? 'text-emerald-300' : 'text-slate-200'}>
                            {mastery.qualityPoints.toFixed(1)}/{mastery.qualityTarget}
                          </strong>
                          {' · '}
                          평점{' '}
                          <strong className={mastery.gateBPassed ? 'text-emerald-300' : 'text-slate-200'}>
                            {mastery.matches > 0 ? mastery.avgRating.toFixed(2) : '-'}
                          </strong>
                          {' · '}
                          <strong className={mastery.gateCPassed ? 'text-emerald-300' : 'text-slate-200'}>
                            {mastery.impactLabel}
                          </strong>
                          {mastery.matches < mastery.minMatches
                            ? ` (${mastery.matches}/${mastery.minMatches}G)`
                            : ''}
                        </span>
                      ) : (
                        <span className="text-slate-500 whitespace-nowrap">
                          {mastery.alreadyOwned ? '✓ 보유 중' : mastery.blockedReason}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 2-line IP / OOP summary */}
                  <div className="space-y-0.5 border-t border-line pt-1.5 text-[10.5px] leading-snug">
                    <div className="flex items-start gap-1.5">
                      <span className="mt-0.5 shrink-0 rounded bg-emerald-500/15 px-1 py-px font-mono text-[8.5px] font-black text-emerald-300">
                        IP
                      </span>
                      <span className="text-slate-300">{def.ipSummary}</span>
                    </div>
                    <div className="flex items-start gap-1.5">
                      <span className="mt-0.5 shrink-0 rounded bg-amber-500/15 px-1 py-px font-mono text-[8.5px] font-black text-amber-300">
                        OOP
                      </span>
                      <span className="text-slate-400">{def.oopTradeoff}</span>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Add Role Slot CTA when < 3 */}
            {config.individualRoles.length < MAX_INDIVIDUAL_ROLES && (
              <button
                type="button"
                disabled={locked || roleEligibleList.length === 0}
                onClick={() => openRolePickerFor(null)}
                className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-emerald-500/45 bg-canvas px-3 py-2.5 text-xs font-extrabold text-emerald-300 hover:border-emerald-400/75 hover:bg-emerald-500/[0.08] transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  역할 배정 ({config.individualRoles.length}/{MAX_INDIVIDUAL_ROLES})
                </span>
              </button>
            )}
          </div>

          {/* Quick Starter Picker Strip (Click any outfield starter to inspect/assign role) */}
          {!locked && roleEligibleList.length > 0 && (
            <div className="rounded-lg border border-line bg-canvas p-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span className="font-bold text-slate-400">
                  빠른 역할 선택 · 선발 {roleEligibleList.length}인
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {roleEligibleList.map((item) => {
                  const assigned = config.individualRoles.find(
                    (r) => r.playerId === item.player.id,
                  );
                  const roleDef = assigned
                    ? PLAYER_ROLE_DEFINITIONS[assigned.roleId]
                    : null;
                  return (
                    <button
                      key={item.player.id}
                      type="button"
                      onClick={() => openRolePickerFor(item.player.id)}
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-1 text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        roleDef
                          ? ROLE_PITCH_CHIP_CLS[roleDef.lineGroup]
                          : 'border-line bg-panel text-slate-300 hover:border-line-strong hover:text-white'
                      }`}
                    >
                      <span className="font-mono text-[9px] opacity-75">
                        {item.slotLabel}
                      </span>
                      <span className="max-w-[68px] truncate" title={item.player.name}>
                        {formatPitchPlayerShortName(item.player.name, 6)}
                      </span>
                      {roleDef && (
                        <span className="text-[9px] font-black opacity-95">
                          · {ROLE_CHIP_SHORT_LABELS[roleDef.id]}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* v12.14.0: Team Tactic × Formation × Role Triple Resonance / Dissonance Banner */}
          {(config.individualRoles.length > 0 || config.focalPoint !== null) && (
            <div className="rounded-lg border border-line bg-canvas p-2.5 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-[10.5px] font-extrabold text-slate-200 whitespace-nowrap">
                  {TACTICS[activeTactic]?.shortName ?? activeTactic} × {formation} × 역할 3중 공명 진단
                </span>
                <div className="flex items-center gap-1 tabular-nums">
                  <span className="rounded border border-line bg-panel px-1.5 py-px text-[9.5px] font-bold text-slate-300 whitespace-nowrap">
                    평균 호흡 {tripleFit.avgFamiliarityPct}%
                  </span>
                  {tripleFit.xgDelta !== 0 && (
                    <span
                      className={`rounded border px-1.5 py-px font-mono text-[9.5px] font-bold whitespace-nowrap ${
                        tripleFit.xgDelta > 0
                          ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-200'
                          : 'border-rose-500/45 bg-rose-500/12 text-rose-200'
                      }`}
                    >
                      {tripleFit.xgDelta > 0
                        ? `+${tripleFit.xgDelta.toFixed(2)} xG`
                        : `${tripleFit.xgDelta.toFixed(2)} xG`}
                    </span>
                  )}
                </div>
              </div>

              {tripleFit.items.length === 0 ? (
                <div className="text-[10.5px] text-slate-400">
                  {tripleFit.summaryLine} — 팀 전술({TACTICS[activeTactic]?.shortName})과 호응하는 역할을 조합하면 공명 보너스가 발동합니다.
                </div>
              ) : (
                <div className="space-y-1">
                  {tripleFit.resonances.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-950/25 px-2.5 py-1.5 text-[10.5px]"
                    >
                      <CheckCircle2 className="mt-0.5 w-3.5 h-3.5 shrink-0 text-emerald-400" />
                      <div className="min-w-0">
                        <span className="font-extrabold text-emerald-200">
                          {item.label}:
                        </span>{' '}
                        <span className="text-slate-300">{item.detail}</span>
                      </div>
                    </div>
                  ))}
                  {tripleFit.dissonances.map((item) => (
                    <div
                      key={item.id}
                      className={`flex items-start gap-1.5 rounded-md border px-2.5 py-1.5 text-[10.5px] ${
                        item.severity === 'danger'
                          ? 'border-rose-500/45 bg-rose-950/30 text-rose-200'
                          : 'border-amber-400/40 bg-amber-950/25 text-amber-200'
                      }`}
                    >
                      <AlertTriangle className="mt-0.5 w-3.5 h-3.5 shrink-0" />
                      <div className="min-w-0">
                        <span className="font-extrabold">{item.label}:</span>{' '}
                        <span className="opacity-90">{item.detail}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Real-Time Combination Synergy & Space Vacancy Diagnostic Banner */}
          {config.individualRoles.length > 0 && (
            <div className="rounded-lg border border-line bg-canvas p-2.5 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[10.5px] font-extrabold text-slate-300">
                <span>역할 조합 · 공간 진단</span>
                <InfoHelpButton
                  title="역할 조합 · 공간 진단"
                  size="xs"
                  guideTab="tactics"
                  guideSection="guide-tactics-player-roles"
                  items={[
                    '배정된 역할끼리 같은 공간을 겹쳐 쓰거나 비워 두면 경고가 뜹니다.',
                    '상호 보완 역할(예: 오버래핑 WB + 홀딩 앵커, 레지스타 + 배후 ST)을 조합하면 전술 시너지가 발동합니다.',
                  ]}
                />
              </div>
              {synergyReport.synergies.length === 0 &&
              synergyReport.warnings.length === 0 ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-line bg-panel px-2 py-0.5 text-[10.5px] font-bold text-slate-400">
                  <CheckCircle2 className="w-3 h-3 shrink-0 text-slate-500" />
                  공간 충돌 없음
                </span>
              ) : (
                <div className="space-y-1.5">
                  {synergyReport.synergies.map((syn) => (
                    <div
                      key={syn.id}
                      className="flex items-start gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-950/25 px-2.5 py-1.5 text-[10.5px]"
                    >
                      <CheckCircle2 className="mt-0.5 w-3.5 h-3.5 shrink-0 text-emerald-400" />
                      <div className="min-w-0">
                        <span className="font-extrabold text-emerald-200">
                          {syn.label}:
                        </span>{' '}
                        <span className="text-slate-300">{syn.detail}</span>
                      </div>
                    </div>
                  ))}
                  {synergyReport.warnings.map((warn) => (
                    <div
                      key={warn.id}
                      className={`flex items-start gap-1.5 rounded-md border px-2.5 py-1.5 text-[10.5px] ${
                        warn.severity === 'danger'
                          ? 'border-rose-500/45 bg-rose-950/30 text-rose-200'
                          : 'border-amber-400/40 bg-amber-950/25 text-amber-200'
                      }`}
                    >
                      <AlertTriangle className="mt-0.5 w-3.5 h-3.5 shrink-0" />
                      <span className="font-semibold">{warn.detail}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* SECTION 2: 팀 중심축 (공격·수비, 최대 1명) & 세트피스 전담 키커 (PK·FK·코너)  */}
      {/* =================================================================== */}
      {section === 'focal_setpiece' && (
        <div className="space-y-3">
          {/* Card A: Team core axis (attacking or defensive) */}
          <div className="rounded-lg border border-line bg-canvas p-2.5 sm:p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                {focalIsDefensive ? (
                  <Shield className="w-3.5 h-3.5 shrink-0 text-sky-300" />
                ) : (
                  <Crosshair className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                )}
                <span className="text-xs font-extrabold text-white whitespace-nowrap">
                  팀 중심축 (최대 1명)
                </span>
              </div>
              {config.focalPoint && !locked && (
                <button
                  type="button"
                  onClick={() => {
                    onSetFocalPoint(null);
                    setFocalPickerOpen(false);
                  }}
                  className="btn-ghost min-h-7 px-2 py-0.5 text-[10px] text-rose-200 border-rose-500/40 hover:bg-rose-500/10 whitespace-nowrap"
                >
                  중심축 해제
                </button>
              )}
            </div>

            {/* Active Focal Point Card or Picker Trigger */}
            {config.focalPoint && focalSlotInfo && focalSuitability ? (() => {
              const focalFamPct = getFocalFamiliarityPct(
                roleFamiliarity,
                focalSlotInfo.player.id,
                config.focalPoint.mode,
              );
              const focalStatProg = getRoleStatProgressSummary(
                focalSlotInfo.player,
                config.individualRoles.find((r) => r.playerId === focalSlotInfo.player.id)
                  ?.roleId ?? null,
                config.focalPoint.mode,
              );
              return (
              <div
                className={`rounded-md border p-2.5 space-y-2 ${
                  focalIsDefensive ? 'border-sky-400/35 bg-sky-950/15' : 'border-amber-400/40 bg-amber-950/15'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span
                      className={`rounded border px-1.5 py-px font-mono text-[10px] font-black whitespace-nowrap ${
                        focalIsDefensive
                          ? 'border-sky-400/45 bg-sky-500/15 text-sky-200'
                          : 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                      }`}
                    >
                      {focalSlotInfo.slotLabel}
                    </span>
                    <span className="text-xs font-extrabold text-white truncate">
                      {focalSlotInfo.player.name}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-px text-[10px] font-black tabular-nums whitespace-nowrap ${getGradeBadgeClasses(focalSuitability.grade)}`}
                    >
                      {focalSuitability.grade} · {focalSuitability.score}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-px text-[9.5px] font-bold tabular-nums whitespace-nowrap ${getFamiliarityBadgeCls(focalFamPct)}`}
                    >
                      호흡 {focalFamPct}%
                    </span>
                    <span
                      className={`rounded border px-1.5 py-px text-[9.5px] font-bold whitespace-nowrap ${getGrowthBracketBadgeCls(focalStatProg.bracket.bracket)}`}
                    >
                      {focalStatProg.bracket.badgeLabel}
                    </span>
                  </div>
                  {!locked && (
                    <button
                      type="button"
                      onClick={() => setFocalPickerOpen((prev) => !prev)}
                      className="btn-ghost min-h-7 px-2 py-0.5 text-[10px] text-amber-200 border-amber-400/35 whitespace-nowrap"
                    >
                      선수 변경
                    </button>
                  )}
                </div>

                {/* Key Stats */}
                <div className="flex flex-wrap items-center gap-1">
                  {focalSuitability.keyStats.map((ks) => (
                    <span
                      key={ks.key}
                      className={`rounded border px-1.5 py-px text-[9.5px] font-bold tabular-nums whitespace-nowrap ${
                        ks.isWeak
                          ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                          : 'border-emerald-500/40 bg-emerald-500/12 text-emerald-200'
                      }`}
                    >
                      {ATTR_SHORT_CODE[ks.key]} {ks.value}
                    </span>
                  ))}
                  <span className="rounded border border-amber-400/30 bg-amber-500/10 px-1.5 py-px text-[9.5px] font-bold text-amber-200 tabular-nums whitespace-nowrap">
                    체력 소모 +{focalExtraStaminaPct}%
                  </span>
                </div>

                {/* Focal Stat Progress */}
                <div className="rounded border border-line bg-panel/70 px-2 py-1 text-[10px] tabular-nums space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-300 truncate">
                      {focalStatProg.cappedReason
                        ? focalStatProg.cappedReason
                        : `${focalStatProg.targetStatsLabel} +1까지 ${focalStatProg.progressPct}%`}
                    </span>
                    <span className="text-[9.5px] text-slate-500 whitespace-nowrap">
                      시즌 {focalStatProg.seasonStatGains}/3 · 누적 {focalStatProg.careerStatGains}/6
                    </span>
                  </div>
                  {!focalStatProg.cappedReason && (
                    <div className="h-1 w-full overflow-hidden rounded-full bg-canvas">
                      <div
                        className="h-full rounded-full bg-amber-400 transition-[width]"
                        style={{ width: `${Math.max(4, focalStatProg.progressPct)}%` }}
                      />
                    </div>
                  )}
                </div>

                {/* v12.84.0 mode toggle: attacking (3) / defensive (2) core axis */}
                <div className="space-y-1 pt-0.5">
                  {(['attack', 'defense'] as const).map((group) => {
                    const options = FOCAL_MODE_OPTIONS.filter((m) => m.group === group);
                    const GroupIcon = group === 'attack' ? Crosshair : Shield;
                    return (
                      <div key={group} className="flex items-stretch gap-1">
                        <span
                          className={`flex w-6 shrink-0 items-center justify-center rounded-md border border-line bg-panel ${
                            group === 'attack' ? 'text-amber-300/80' : 'text-sky-300/80'
                          }`}
                          title={group === 'attack' ? '공격 중심축' : '수비 중심축'}
                          aria-hidden
                        >
                          <GroupIcon className="h-3 w-3" />
                        </span>
                        <div
                          className={`grid min-w-0 flex-1 gap-1 ${group === 'attack' ? 'grid-cols-3' : 'grid-cols-2'}`}
                        >
                          {options.map((m) => {
                            const active = config.focalPoint?.mode === m.id;
                            const keeperBlocked =
                              focalSlotInfo.player.position === 'GK' && !isKeeperFocalMode(m.id);
                            const statsText =
                              focalSlotInfo.player.position === 'GK' && m.id === 'line_marshal'
                                ? KEEPER_LINE_MARSHAL_KEY_STATS_TEXT
                                : m.keyStatsText;
                            return (
                              <button
                                key={m.id}
                                type="button"
                                disabled={locked || keeperBlocked}
                                title={m.description}
                                onClick={() =>
                                  onSetFocalPoint({
                                    playerId: focalSlotInfo.player.id,
                                    mode: m.id,
                                  })
                                }
                                className={`min-w-0 rounded-md border px-1 sm:px-1.5 py-1.5 text-center transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.97] cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 ${
                                  active
                                    ? m.group === 'attack'
                                      ? 'border-amber-400/65 bg-amber-500/15 text-amber-100'
                                      : 'border-sky-400/60 bg-sky-500/15 text-sky-100'
                                    : 'border-line bg-panel text-slate-400 hover:border-line-strong hover:text-slate-200'
                                }`}
                              >
                                <div className="text-[10px] sm:text-[10.5px] font-extrabold truncate">
                                  <span className="sm:hidden">{m.shortLabel}</span>
                                  <span className="hidden sm:inline">{m.label}</span>
                                </div>
                                <div className="mt-0.5 text-[9px] text-slate-400 truncate">{statsText}</div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className={`text-[10px] leading-snug ${focalIsDefensive ? 'text-sky-200/85' : 'text-amber-200/85'}`}>
                  체력 소모 +{focalExtraStaminaPct}%(역할 중첩 시 최대 +32%) ·{' '}
                  {focalIsDefensive
                    ? '상대 명장(OVR 85+)은 지휘 구역 반대편으로 공격을 돌립니다.'
                    : '상대 명장(OVR 85+)은 집중 마크·더블팀 견제를 가동할 수 있습니다.'}
                </div>
              </div>
              );
            })() : config.focalPoint ? (() => {
              const benchedFocal = bench.find((b) => b?.id === config.focalPoint?.playerId) ?? null;
              return (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-400/35 bg-amber-950/15 px-3 py-2 text-[11px]">
                  <span className="text-amber-200/90">
                    <strong className="text-white">{benchedFocal?.name ?? '기존 중심축'}</strong> 선수가 교체 아웃(벤치) 상태입니다.
                  </span>
                  {!locked && (
                    <button
                      type="button"
                      onClick={() => setFocalPickerOpen((prev) => !prev)}
                      className="btn-ghost min-h-7 gap-1 px-2.5 py-1 text-[10.5px] border-amber-400/45 text-amber-200 hover:bg-amber-500/10 whitespace-nowrap"
                    >
                      선수 변경
                    </button>
                  )}
                </div>
              );
            })() : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed border-line-strong bg-panel px-3 py-2 text-[11px]">
                <span className="text-slate-400">
                  지정 안 함 (팀 전체 균등 배분)
                </span>
                {!locked && (
                  <button
                    type="button"
                    onClick={() => setFocalPickerOpen((prev) => !prev)}
                    className="btn-ghost min-h-7 gap-1 px-2.5 py-1 text-[10.5px] border-amber-400/45 text-amber-200 hover:bg-amber-500/10 whitespace-nowrap"
                  >
                    <Plus className="w-3 h-3" />
                    중심축 지정
                  </button>
                )}
              </div>
            )}

            {/* Starter Picker for Focal Point */}
            {focalPickerOpen && !locked && (
              <div className="rounded-md border border-line-strong bg-panel p-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                  <span className="font-bold">팀 중심축으로 지정할 선발 선수 선택</span>
                  <button
                    type="button"
                    onClick={() => setFocalPickerOpen(false)}
                    className="text-slate-400 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    닫기
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
                  {roleEligibleList.map((item) => {
                    // v12.84.0 the back line and the keeper lead the line, a holder is the breakwater
                    const defaultMode: FocalPointMode =
                      item.player.position === 'GK' ||
                      item.subPosition === 'GK' ||
                      item.subPosition === 'CB' ||
                      item.subPosition === 'LB' ||
                      item.subPosition === 'RB' ||
                      item.subPosition === 'LWB' ||
                      item.subPosition === 'RWB'
                        ? 'line_marshal'
                        : item.subPosition === 'CDM'
                          ? 'breakwater'
                          : item.subPosition === 'ST'
                            ? 'finish'
                            : item.subPosition === 'LW' ||
                                item.subPosition === 'RW' ||
                                item.subPosition === 'LM' ||
                                item.subPosition === 'RM'
                              ? 'iso_crack'
                              : 'playmaking';
                    const modeToUse =
                      config.focalPoint?.playerId === item.player.id ? config.focalPoint.mode : defaultMode;
                    const suit = evaluateFocalPointSuitability(
                      item.player,
                      item.subPosition,
                      modeToUse,
                      managerTraitId,
                    );
                    const isSelected = config.focalPoint?.playerId === item.player.id;
                    return (
                      <button
                        key={item.player.id}
                        type="button"
                        onClick={() => {
                          onSetFocalPoint({
                            playerId: item.player.id,
                            mode:
                              config.focalPoint?.playerId === item.player.id
                                ? config.focalPoint.mode
                                : defaultMode,
                          });
                          setFocalPickerOpen(false);
                        }}
                        className={`flex items-center justify-between gap-1 rounded border px-2 py-1.5 text-left text-[10.5px] transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-amber-400/65 bg-amber-500/15 text-white'
                            : 'border-line bg-canvas text-slate-300 hover:border-line-strong hover:text-white'
                        }`}
                      >
                        <div className="flex items-center gap-1 min-w-0">
                          <span className="font-mono text-[9.5px] text-slate-500 shrink-0">
                            {item.slotLabel}
                          </span>
                          <span className="truncate font-bold">
                            {item.player.name}
                          </span>
                        </div>
                        <span
                          className={`shrink-0 rounded border px-1 py-px text-[9px] font-black tabular-nums ${getGradeBadgeClasses(suit.grade)}`}
                        >
                          {suit.grade}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Card B: Set-Piece Takers (PK · Direct FK · Corner) */}
          <div className="rounded-lg border border-line bg-canvas p-2.5 sm:p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-white whitespace-nowrap">
                세트피스 전담 키커 (PK · FK · 코너킥)
              </span>
              <span className="text-[10px] text-slate-400 whitespace-nowrap">
                TOP 3 추천 한 번에 지정 · 다시 누르면 자동
              </span>
            </div>

            <div className="space-y-2">
              {SET_PIECE_KIND_META.map((meta) => {
                const currentId =
                  meta.kind === 'penalty'
                    ? config.setPieceTakers.penaltyPlayerId
                    : meta.kind === 'directFk'
                      ? config.setPieceTakers.directFkPlayerId
                      : config.setPieceTakers.cornerFkPlayerId;
                const ranked = setPieceRanked[meta.kind];
                const top3 = ranked.slice(0, 3);
                const currentPlayer = currentId
                  ? (outfieldById.get(currentId)?.player ?? null)
                  : null;
                const currentSuit = currentPlayer
                  ? evaluateSetPieceSuitability(currentPlayer, meta.kind)
                  : null;
                const showAll = expandedSetPieceAll === meta.kind;

                return (
                  <div
                    key={meta.kind}
                    className="rounded-md border border-line bg-panel p-2 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[11px] font-extrabold text-slate-100 whitespace-nowrap">
                          {meta.label}
                        </span>
                        {currentPlayer && currentSuit ? (
                          <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/12 px-1.5 py-px text-[10px] font-bold text-emerald-200 whitespace-nowrap tabular-nums">
                            {currentPlayer.name} · {currentSuit.grade} (
                            {formatSetPieceStatSummary(currentPlayer, meta.kind)})
                          </span>
                        ) : (
                          <span className="rounded border border-line bg-canvas px-1.5 py-px text-[10px] font-semibold text-slate-400 whitespace-nowrap">
                            자동 지정 (최적 키커)
                          </span>
                        )}
                      </div>

                      {!locked && (
                        <div className="flex items-center gap-1 shrink-0">
                          {currentId && (
                            <button
                              type="button"
                              onClick={() => onSetSetPieceTaker(meta.kind, null)}
                              className="rounded border border-line bg-canvas px-1.5 py-0.5 text-[9.5px] font-bold text-slate-400 hover:text-white cursor-pointer whitespace-nowrap"
                            >
                              자동
                            </button>
                          )}
                          {ranked.length > 3 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedSetPieceAll((prev) =>
                                  prev === meta.kind ? null : meta.kind,
                                )
                              }
                              className="inline-flex items-center gap-0.5 rounded border border-line bg-canvas px-1.5 py-0.5 text-[9.5px] font-bold text-slate-400 hover:text-slate-200 cursor-pointer whitespace-nowrap"
                            >
                              전체
                              {showAll ? (
                                <ChevronUp className="w-2.5 h-2.5" />
                              ) : (
                                <ChevronDown className="w-2.5 h-2.5" />
                              )}
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Top 3 1-Click Recommendation Chips */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1">
                      {top3.map((cand, rankIdx) => {
                        const isPicked = currentId === cand.player.id;
                        return (
                          <button
                            key={cand.player.id}
                            type="button"
                            disabled={locked}
                            onClick={() =>
                              onSetSetPieceTaker(
                                meta.kind,
                                isPicked ? null : cand.player.id,
                              )
                            }
                            className={`flex items-center justify-between gap-1.5 rounded border px-2 py-1.5 text-left transition-colors cursor-pointer disabled:cursor-not-allowed ${
                              isPicked
                                ? 'border-emerald-400/65 bg-emerald-500/15 text-white'
                                : 'border-line bg-canvas text-slate-300 hover:border-line-strong hover:text-white'
                            }`}
                          >
                            <div className="flex items-center gap-1 min-w-0">
                              <span
                                className={`shrink-0 font-mono text-[9.5px] font-black ${
                                  rankIdx === 0
                                    ? 'text-amber-300'
                                    : 'text-slate-500'
                                }`}
                              >
                                #{rankIdx + 1}
                              </span>
                              <span className="truncate text-[10.5px] font-bold">
                                {cand.player.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0 tabular-nums">
                              <span className="text-[9.5px] font-semibold text-slate-400 whitespace-nowrap">
                                {cand.statSummary}
                              </span>
                              <span
                                title={SET_PIECE_SCORE_BASIS[meta.kind]}
                                className={`rounded border px-1 py-px text-[8.5px] font-black ${getGradeBadgeClasses(cand.suitability.grade)}`}
                              >
                                {cand.suitability.grade} {cand.suitability.score}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Optional Expanded List (All Other Outfield Starters) */}
                    {showAll && !locked && (
                      <div className="pt-1 border-t border-line grid grid-cols-2 sm:grid-cols-3 gap-1">
                        {ranked.slice(3).map((cand) => {
                          const isPicked = currentId === cand.player.id;
                          return (
                            <button
                              key={cand.player.id}
                              type="button"
                              onClick={() => {
                                onSetSetPieceTaker(
                                  meta.kind,
                                  isPicked ? null : cand.player.id,
                                );
                                setExpandedSetPieceAll(null);
                              }}
                              className={`flex items-center justify-between gap-1 rounded border px-2 py-1 text-left text-[10px] transition-colors cursor-pointer ${
                                isPicked
                                  ? 'border-emerald-400/60 bg-emerald-500/15 text-white'
                                  : 'border-line bg-canvas text-slate-400 hover:border-line-strong hover:text-slate-200'
                              }`}
                            >
                              <span className="truncate font-semibold">
                                {cand.player.name}
                              </span>
                              <span
                                title={SET_PIECE_SCORE_BASIS[meta.kind]}
                                className="shrink-0 font-mono text-[9px] tabular-nums"
                              >
                                {cand.statSummary} · {cand.suitability.score}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SECTION 3: 교체 운용 정책 (Substitution Policy)                     */}
      {/* =================================================================== */}
      {section === 'subs' && (
        <div className="space-y-2.5">
          {/* Frequency / Timing 3-Segment */}
          <div className="rounded-lg border border-line bg-canvas p-2.5 sm:p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-white whitespace-nowrap">
                교체 빈도 · 타이밍
              </span>
              <span className="text-[10px] text-slate-400 whitespace-nowrap">
                스킵 · 자동진행 · 후반 교체 기준
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {SUB_FREQUENCY_OPTIONS.map((opt) => {
                const active = config.substitutionPolicy.frequency === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={locked}
                    onClick={() =>
                      onSetSubstitutionPolicy({ frequency: opt.id })
                    }
                    className={`min-w-0 rounded-md border px-1.5 sm:px-2 py-2 text-left transition-colors cursor-pointer disabled:cursor-not-allowed ${
                      active
                        ? 'border-emerald-400/65 bg-emerald-500/12 text-white'
                        : 'border-line bg-panel text-slate-300 hover:border-line-strong hover:text-white'
                    }`}
                  >
                    <div className="text-[10.5px] sm:text-[11px] font-extrabold truncate">
                      {opt.label}
                    </div>
                    <div
                      className={`mt-0.5 flex flex-wrap items-center gap-x-1 font-mono text-[9px] sm:text-[9.5px] font-bold tabular-nums leading-tight ${
                        active ? 'text-emerald-300' : 'text-slate-400'
                      }`}
                    >
                      <span className="whitespace-nowrap">{opt.timing}</span>
                      <span className="hidden sm:inline opacity-60">·</span>
                      <span className="whitespace-nowrap">{opt.count}</span>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="text-[10.5px] text-slate-400">
              {
                SUB_FREQUENCY_OPTIONS.find(
                  (o) => o.id === config.substitutionPolicy.frequency,
                )?.detail
              }
            </div>
          </div>

          {/* Priority 3-Segment */}
          <div className="rounded-lg border border-line bg-canvas p-2.5 sm:p-3 space-y-2">
            <span className="block text-xs font-extrabold text-white">
              교체 우선순위
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {SUB_PRIORITY_OPTIONS.map((opt) => {
                const active = config.substitutionPolicy.priority === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={locked}
                    onClick={() =>
                      onSetSubstitutionPolicy({ priority: opt.id })
                    }
                    className={`min-w-0 rounded-md border px-1 sm:px-2 py-2 text-center transition-colors cursor-pointer disabled:cursor-not-allowed ${
                      active
                        ? 'border-sky-400/65 bg-sky-500/12 text-white'
                        : 'border-line bg-panel text-slate-300 hover:border-line-strong hover:text-white'
                    }`}
                  >
                    <div className="text-[10px] sm:text-[11px] font-extrabold leading-tight truncate">
                      {opt.label}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="text-[10.5px] text-slate-400">
              {
                SUB_PRIORITY_OPTIONS.find(
                  (o) => o.id === config.substitutionPolicy.priority,
                )?.detail
              }
            </div>
          </div>

          {/* Substitution Protection Lock (Max 2) */}
          <div className="rounded-lg border border-line bg-canvas p-2.5 sm:p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 shrink-0 text-emerald-300" />
                <span className="text-xs font-extrabold text-white whitespace-nowrap">
                  교체 보호 잠금 ({config.substitutionPolicy.protectedPlayerIds.length}/
                  {MAX_PROTECTED_PLAYERS})
                </span>
              </div>
              <span className="text-[10px] text-slate-400 tabular-nums whitespace-nowrap">
                체력 {PROTECTED_STAMINA_OVERRIDE_THRESHOLD}%↓ 방전 시 자동 해제
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {outfieldList.map((item) => {
                const isProtected =
                  config.substitutionPolicy.protectedPlayerIds.includes(
                    item.player.id,
                  );
                const maxReached =
                  !isProtected &&
                  config.substitutionPolicy.protectedPlayerIds.length >=
                    MAX_PROTECTED_PLAYERS;
                const isFocused = focusedIdSet.has(item.player.id);
                return (
                  <button
                    key={item.player.id}
                    type="button"
                    disabled={locked || maxReached}
                    onClick={() => toggleProtectedPlayer(item.player.id)}
                    className={`flex items-center justify-between gap-1.5 rounded-md border px-2 py-1.5 text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 ${
                      isProtected
                        ? 'border-emerald-400/60 bg-emerald-500/12 text-white'
                        : 'border-line bg-panel text-slate-300 hover:border-line-strong hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-[9.5px] font-bold text-slate-500 shrink-0">
                        {item.slotLabel}
                      </span>
                      <span className="truncate text-[11px] font-bold">
                        {item.player.name}
                      </span>
                      {isFocused && (
                        <span className="shrink-0 rounded bg-teal-500/20 px-1 text-[8.5px] font-bold text-teal-200">
                          육성
                        </span>
                      )}
                    </div>
                    <span
                      className={`shrink-0 text-[9.5px] font-extrabold whitespace-nowrap tabular-nums ${
                        isProtected ? 'text-emerald-300' : 'text-slate-500'
                      }`}
                    >
                      {isProtected
                        ? `🛡️ 보호 중`
                        : `OVR ${item.player.ovr}`}
                    </span>
                  </button>
                );
              })}
            </div>

            {config.substitutionPolicy.protectedPlayerIds.length > 0 && (
              <div className="text-[10px] text-emerald-300/90">
                🛡️ 보호 중 선수는 자동 교체에서 제외되며, 체력이 {PROTECTED_STAMINA_OVERRIDE_THRESHOLD}% 미만으로 떨어지면 부상 방지를 위해 보호가 자동 해제됩니다.
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SECTION 4: 상대 대면 매치업 실시간 브리핑                            */}
      {/* =================================================================== */}
      {section === 'matchup' && (
        <div className="space-y-2.5">
          {nextOpponent && oppManager && matchupReport ? (
            <>
              {/* Opponent Header Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-canvas px-3 py-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="hud-chip border-rose-400/35 bg-rose-500/12 text-rose-200 whitespace-nowrap">
                    다음 상대
                  </span>
                  <span className="font-extrabold text-white truncate">
                    {nextOpponent.opponent.name}
                  </span>
                  <span className="font-mono text-[10.5px] font-bold text-sky-300 whitespace-nowrap">
                    {nextOpponent.opponent.formation}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="font-bold text-amber-300 whitespace-nowrap">
                    {TACTICS[nextOpponent.opponent.defaultTactic]?.shortName}
                  </span>
                </div>
                <span className="text-[10px] font-bold text-slate-400 tabular-nums whitespace-nowrap">
                  {oppManager.name} (OVR {oppManager.ovr})
                </span>
              </div>

              {matchupReport.playerMatchups.length === 0 ? (
                <div className="rounded-lg border border-dashed border-line-strong bg-canvas p-4 text-center space-y-2">
                  <div className="text-xs font-bold text-slate-200">
                    배정된 개별 역할 또는 팀 중심축이 없습니다
                  </div>
                  <p className="text-[11px] text-slate-400">
                    역할(최대 3명)·중심축 지정 시 {nextOpponent.opponent.name} 선발과 1:1 매치업 표시
                  </p>
                  {!locked && (
                    <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => openRolePickerFor(null)}
                        className="btn-ghost min-h-8 gap-1 border-emerald-500/45 px-3 py-1 text-[11px] text-emerald-200 hover:bg-emerald-500/10"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        개별 역할 배정
                      </button>
                      <button
                        type="button"
                        onClick={() => setSection('focal_setpiece')}
                        className="btn-ghost min-h-8 gap-1 border-amber-400/40 px-3 py-1 text-[11px] text-amber-200 hover:bg-amber-500/10"
                      >
                        <Target className="w-3.5 h-3.5" />
                        중심축 설정
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  {matchupReport.playerMatchups.map((item) => {
                    const info = roleEligibleById.get(item.playerId);
                    if (!info) return null;
                    const vMeta = getVerdictMeta(item.verdict);
                    const facing = buildMatchupFacingDetail({
                      item,
                      myPlayer: info.player,
                      mySlotSub: info.subPosition,
                      mySlotX: info.x,
                      oppStarters: nextOpponent.opponentRoster,
                      oppFormation: nextOpponent.opponent.formation,
                      oppTactic: nextOpponent.opponent.defaultTactic,
                      oppManagerOvr: oppManager.ovr,
                      hasCoverRole,
                    });

                    return (
                      <div
                        key={`${item.kind}-${item.playerId}`}
                        className={`rounded-lg border p-2.5 sm:p-3 space-y-1.5 ${vMeta.cardBorderCls}`}
                      >
                        {/* Top Line: Verdict + Role + Player + Key Stats + Quick Actions */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded border px-1.5 py-px text-[9.5px] font-black whitespace-nowrap ${vMeta.badgeCls}`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${vMeta.dotCls}`}
                                />
                                {vMeta.label}
                              </span>
                              <span className="text-xs font-extrabold text-white">
                                {item.label} {item.playerName}
                              </span>
                              <span className="font-mono text-[10px] font-bold text-slate-300 tabular-nums whitespace-nowrap">
                                ({facing.myStatSummary})
                              </span>
                              <span
                                className={`rounded border px-1 py-px text-[9px] font-black tabular-nums whitespace-nowrap ${getGradeBadgeClasses(item.suitability.grade)}`}
                              >
                                {item.suitability.grade}
                              </span>
                            </div>

                            {/* Facing Opponent Line */}
                            <div className="text-[10.5px] font-semibold text-slate-400">
                              <span className="font-mono font-black text-slate-500 mr-1">
                                vs
                              </span>
                              <span className="text-slate-300">
                                {facing.oppFacingSummary}
                              </span>
                            </div>
                          </div>

                          {!locked && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  if (item.kind === 'role') {
                                    openRolePickerFor(item.playerId);
                                  } else {
                                    setSection('focal_setpiece');
                                  }
                                }}
                                className="btn-ghost min-h-7 px-2 py-0.5 text-[10px] text-sky-200 border-sky-400/35 whitespace-nowrap"
                              >
                                변경
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (item.kind === 'role') {
                                    onSetPlayerIndividualRole(item.playerId, null);
                                  } else {
                                    onSetFocalPoint(null);
                                  }
                                }}
                                className="btn-ghost min-h-7 px-1.5 py-0.5 text-[10px] text-slate-400 hover:text-rose-200 hover:border-rose-400/45 whitespace-nowrap"
                              >
                                해제
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Engine Verdict Comment */}
                        <div className="border-t border-line pt-1.5 text-[11px] font-semibold text-slate-200 leading-snug">
                          → {item.comment}
                        </div>

                        {/* Actionable Manager Hint */}
                        {facing.actionHint && (
                          <div className="text-[10px] font-bold text-amber-300/95">
                            • {facing.actionHint}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Active Combination Warnings Inside Matchup Briefing */}
                  {synergyReport.warnings.map((warn) => (
                    <div
                      key={`brief-${warn.id}`}
                      className={`flex items-start gap-1.5 rounded-md border px-2.5 py-2 text-[10.5px] ${
                        warn.severity === 'danger'
                          ? 'border-rose-500/45 bg-rose-950/30 text-rose-200'
                          : 'border-amber-400/40 bg-amber-950/25 text-amber-200'
                      }`}
                    >
                      <AlertTriangle className="mt-0.5 w-3.5 h-3.5 shrink-0" />
                      <span className="font-semibold">{warn.detail}</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="empty-state">
              다음 상대 확정 후 매치업 표시
            </div>
          )}
        </div>
      )}

      {/* Role Picker Modal */}
      <RolePickerModal
        open={pickerOpen}
        initialPlayerId={pickerInitialPlayerId}
        starters={starters}
        bench={bench}
        formation={formation}
        managerTraitId={managerTraitId}
        individualRoles={config.individualRoles}
        onAssignRole={onSetPlayerIndividualRole}
        onClose={closeRolePicker}
      />
      <PlayerRoleGuideModal open={roleGuideOpen} onClose={() => setRoleGuideOpen(false)} />
    </div>
  );
}
